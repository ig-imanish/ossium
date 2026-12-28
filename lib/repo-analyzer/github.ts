import { FileNode, FileStats, RepoMetadata, BranchInfo } from "./types";
import { getLanguageFromExtension, getFileExtension } from "./utils";
import {
  MAX_FILE_REQUESTS,
  MAX_FILE_TREE_DEPTH,
  MAX_TREE_ITEMS,
} from "./constants";
import {
  metadataCache,
  treeCache,
  importantPathsCache,
  branchesCache,
  filesCache,
} from "./server-cache";
import {
  getGithubTokens,
  markGithubTokenFailure,
} from "@/lib/github/tokens";

const GITHUB_API_BASE = "https://api.github.com";

export type { RepoMetadata };

interface GitHubTreeItem {
  path: string;
  type: "blob" | "tree";
  size?: number;
}

interface GitHubTreeResponse {
  tree: GitHubTreeItem[];
  truncated?: boolean;
}

interface GitHubBranchResponse {
  name: string;
  commit: {
    sha: string;
    url: string;
  };
  protected: boolean;
}

const BASE_HEADERS: HeadersInit = {
  Accept: "application/vnd.github.v3+json",
  "User-Agent": "OSSium-RepoAnalyzer",
};

/**
 * GitHub API fetch with token rotation + unauthenticated fallback.
 *
 * Invalid/expired PATs often return 403 even for public repos. Always
 * retry without Authorization so public repos still analyze.
 */
async function githubFetch(
  url: string,
  init?: RequestInit,
): Promise<Response> {
  const triedTokens = new Set<string>();
  const maxTokenAttempts = 4;

  for (let i = 0; i < maxTokenAttempts; i++) {
    const token = getGithubTokens();
    if (!token || triedTokens.has(token)) break;
    triedTokens.add(token);

    const response = await fetch(url, {
      ...init,
      headers: {
        ...BASE_HEADERS,
        Authorization: `Bearer ${token}`,
        ...(init?.headers as Record<string, string> | undefined),
      },
      cache: "no-store",
    });

    if (response.ok) return response;

    if (response.status === 401 || response.status === 403) {
      const remaining = response.headers.get("x-ratelimit-remaining");
      let bodyMsg = "";
      try {
        // Clone not available on all runtimes — read text then we lose body for caller;
        // only peek for failure classification; fall through continues with new request.
        bodyMsg = (await response.clone().json() as { message?: string }).message || "";
      } catch {
        try {
          bodyMsg = await response.clone().text();
        } catch {
          /* ignore */
        }
      }

      const rateLimited = remaining === "0";
      const badCredentials =
        response.status === 401 ||
        /bad credentials|requires authentication|token.*(expired|revoked|invalid)|invalid token/i.test(
          bodyMsg,
        );

      // Only poison the token pool on real auth/rate-limit failures.
      // Private-repo / SSO / not-found-as-403 must NOT mark tokens unhealthy.
      if (rateLimited || badCredentials) {
        markGithubTokenFailure(token);
        console.warn(
          rateLimited
            ? "[RepoAnalyzer] GitHub token rate-limited, trying next / unauth"
            : "[RepoAnalyzer] GitHub token auth failure, trying next / unauth",
        );
      } else {
        console.warn(
          "[RepoAnalyzer] GitHub 403 (likely private/forbidden repo), trying next / unauth without marking token failed",
        );
      }
      continue;
    }

    // 404 / other — return as-is (don't waste retries)
    return response;
  }

  // Unauthenticated fallback (works for public repos)
  return fetch(url, {
    ...init,
    headers: {
      ...BASE_HEADERS,
      ...(init?.headers as Record<string, string> | undefined),
    },
    cache: "no-store",
  });
}

function githubErrorMessage(
  status: number,
  statusText: string,
  remaining: string | null,
  bodyMessage?: string,
): string {
  if (status === 404) {
    return "Repository not found. Please check the URL.";
  }
  if (status === 403 || status === 401) {
    if (remaining === "0") {
      return "GitHub API rate limit exceeded. Please try again later.";
    }
    // Public repo + bad token already retried unauth; still 403 → private or blocked
    return (
      bodyMessage ||
      "Access forbidden. The repository may be private, or GitHub blocked the request."
    );
  }
  return `Failed to fetch from GitHub: ${statusText || status}`;
}

/**
 * Fetch all branches for a repository
 */
export async function fetchRepoBranches(
  owner: string,
  repo: string,
  defaultBranch?: string,
): Promise<BranchInfo[]> {
  const cacheKey = `${owner}/${repo}`;
  const cached = branchesCache.get(cacheKey) as BranchInfo[] | null;
  if (cached) return cached;

  const perPage = 100;
  const maxBranches = 100;

  try {
    // Single request for most repos (< 100 branches)
    const response = await githubFetch(
      `${GITHUB_API_BASE}/repos/${owner}/${repo}/branches?per_page=${perPage}`,
    );

    if (!response.ok) {
      if (response.status === 404) {
        throw new Error("Repository not found");
      }
      throw new Error(
        githubErrorMessage(
          response.status,
          response.statusText,
          response.headers.get("x-ratelimit-remaining"),
        ),
      );
    }

    const data: GitHubBranchResponse[] = await response.json();

    const branches: BranchInfo[] = data.slice(0, maxBranches).map((branch) => ({
      name: branch.name,
      commit: {
        sha: branch.commit.sha,
        url: branch.commit.url,
      },
      protected: branch.protected,
      isDefault: branch.name === defaultBranch,
    }));

    // Sort: default branch first, then protected, then alphabetically
    const sorted = branches.sort((a, b) => {
      if (a.isDefault) return -1;
      if (b.isDefault) return 1;
      if (a.protected && !b.protected) return -1;
      if (!a.protected && b.protected) return 1;
      return a.name.localeCompare(b.name);
    });

    branchesCache.set(cacheKey, sorted);
    return sorted;
  } catch (error) {
    console.error("Error fetching branches:", error);
    return [];
  }
}

export async function fetchRepoMetadata(
  owner: string,
  repo: string,
): Promise<RepoMetadata> {
  const cacheKey = `${owner}/${repo}`;
  const cached = metadataCache.get(cacheKey);
  if (cached) return cached as RepoMetadata;

  const response = await githubFetch(
    `${GITHUB_API_BASE}/repos/${owner}/${repo}`,
  );

  if (!response.ok) {
    let bodyMessage: string | undefined;
    try {
      const errBody = (await response.json()) as { message?: string };
      bodyMessage = errBody?.message;
    } catch {
      /* ignore */
    }
    throw new Error(
      githubErrorMessage(
        response.status,
        response.statusText,
        response.headers.get("x-ratelimit-remaining"),
        bodyMessage,
      ),
    );
  }

  const data = await response.json();

  // Use canonical owner/repo casing from GitHub (e.g. MxCorpIn/Repolyze)
  const metadata: RepoMetadata = {
    name: data.name,
    fullName: data.full_name,
    description: data.description,
    stars: data.stargazers_count,
    forks: data.forks_count,
    watchers: data.watchers_count,
    language: data.language,
    topics: data.topics || [],
    defaultBranch: data.default_branch,
    createdAt: data.created_at,
    updatedAt: data.updated_at,
    pushedAt: data.pushed_at,
    size: data.size,
    openIssues: data.open_issues_count,
    license: data.license?.spdx_id || null,
    isPrivate: data.private,
    owner: {
      login: data.owner.login,
      avatarUrl: data.owner.avatar_url,
      type: data.owner.type,
    },
  };

  metadataCache.set(cacheKey, metadata);
  return metadata;
}

// Pre-compiled regex for performance
const EXCLUDE_PATTERNS = [
  /^node_modules\//,
  /^\.git\//,
  /^vendor\//,
  /^dist\//,
  /^build\//,
  /^\.next\//,
  /^out\//,
  /^coverage\//,
  /^__pycache__\//,
  /^\.venv\//,
  /^venv\//,
  /^target\//,
  /\.min\.(js|css)$/,
  /\.map$/,
  /\.(lock|png|jpg|jpeg|gif|ico|svg|woff2?|ttf|eot|mp[34]|pdf|zip|tar|gz)$/i,
  /package-lock\.json$/,
  /yarn\.lock$/,
  /pnpm-lock\.yaml$/,
];

function shouldExclude(path: string): boolean {
  for (const pattern of EXCLUDE_PATTERNS) {
    if (pattern.test(path)) return true;
  }
  return false;
}

/**
 * Fetch repository tree for a specific branch
 */
export async function fetchRepoTree(
  owner: string,
  repo: string,
  branch?: string,
): Promise<FileNode[]> {
  const cacheKey = `${owner}/${repo}:${branch || "_default"}`;
  const cached = treeCache.get(cacheKey) as FileNode[] | null;
  if (cached) return cached;

  const branchesToTry = branch ? [branch] : ["main", "master"];
  let lastError: Error | null = null;

  for (const targetBranch of branchesToTry) {
    try {
      const response = await githubFetch(
        `${GITHUB_API_BASE}/repos/${owner}/${repo}/git/trees/${encodeURIComponent(targetBranch)}?recursive=1`,
      );

      if (response.ok) {
        const data: GitHubTreeResponse = await response.json();

        // Record these before the tree is capped below, or large repos would
        // lose root files such as package.json.
        const blobPaths = new Set<string>();
        for (const item of data.tree) {
          if (item.type === "blob") blobPaths.add(item.path);
        }
        importantPathsCache.set(cacheKey, {
          existing: IMPORTANT_FILES.filter((file) => blobPaths.has(file)),
          complete: !data.truncated,
        });

        // Filter and limit in single pass
        const filteredItems: GitHubTreeItem[] = [];
        for (const item of data.tree) {
          if (filteredItems.length >= MAX_TREE_ITEMS) break;
          const depth = item.path.split("/").length;
          if (depth <= MAX_FILE_TREE_DEPTH && !shouldExclude(item.path)) {
            filteredItems.push(item);
          }
        }

        const result = buildFileTree(filteredItems);
        treeCache.set(cacheKey, result);
        return result;
      }

      if (response.status === 404) {
        lastError = new Error(`Branch '${targetBranch}' not found`);
        continue;
      }

      throw new Error(
        githubErrorMessage(
          response.status,
          response.statusText,
          response.headers.get("x-ratelimit-remaining"),
        ),
      );
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
    }
  }

  throw lastError || new Error("Failed to fetch repository tree");
}

function buildFileTree(items: GitHubTreeItem[]): FileNode[] {
  const root: FileNode[] = [];
  const pathMap = new Map<string, FileNode>();

  // Sort items by path for proper parent-child ordering
  items.sort((a, b) => a.path.localeCompare(b.path));

  for (const item of items) {
    const pathParts = item.path.split("/");
    const name = pathParts[pathParts.length - 1];
    const parentPath = pathParts.slice(0, -1).join("/");

    const node: FileNode = {
      name,
      path: item.path,
      type: item.type === "tree" ? "directory" : "file",
      size: item.size,
      language: getLanguageFromExtension(name),
      extension: getFileExtension(name),
      children: item.type === "tree" ? [] : undefined,
    };

    pathMap.set(item.path, node);

    if (parentPath === "") {
      root.push(node);
    } else {
      const parent = pathMap.get(parentPath);
      if (parent?.children) {
        parent.children.push(node);
      }
    }
  }

  return sortFileTree(root);
}

function sortFileTree(nodes: FileNode[]): FileNode[] {
  return nodes
    .sort((a, b) => {
      if (a.type !== b.type) return a.type === "directory" ? -1 : 1;
      return a.name.localeCompare(b.name);
    })
    .map((node) => ({
      ...node,
      children: node.children ? sortFileTree(node.children) : undefined,
    }));
}

// Important files to fetch - prioritized order
// Run/install manifests first so howToRun is grounded in real project tooling
const IMPORTANT_FILES = [
  // High priority config / run evidence
  "package.json",
  "README.md",
  "readme.md",
  "README.rst",
  "Makefile",
  "makefile",
  "Justfile",
  "Taskfile.yml",
  "tsconfig.json",
  // Lockfiles help pick package manager (content not always needed; path detection is enough)
  "pnpm-workspace.yaml",
  // Framework configs (only if present — never assume Next/React)
  "next.config.js",
  "next.config.ts",
  "next.config.mjs",
  "vite.config.ts",
  "vite.config.js",
  "nuxt.config.ts",
  "angular.json",
  "svelte.config.js",
  "astro.config.mjs",
  "remix.config.js",
  // Styling
  "tailwind.config.js",
  "tailwind.config.ts",
  // Linting
  "eslint.config.js",
  ".eslintrc.js",
  ".eslintrc.json",
  "biome.json",
  ".prettierrc",
  ".prettierrc.json",
  // Database
  "prisma/schema.prisma",
  // Docker
  "docker-compose.yml",
  "docker-compose.yaml",
  "compose.yml",
  "Dockerfile",
  // Python
  "requirements.txt",
  "pyproject.toml",
  "setup.py",
  "Pipfile",
  "environment.yml",
  "manage.py",
  // Other languages / ecosystems
  "Cargo.toml",
  "go.mod",
  "pom.xml",
  "build.gradle",
  "build.gradle.kts",
  "settings.gradle",
  "Gemfile",
  "composer.json",
  "mix.exs",
  "CMakeLists.txt",
  "meson.build",
  // CI/CD
  ".env.example",
  ".env.sample",
  ".github/workflows/ci.yml",
  ".github/workflows/main.yml",
  ".github/dependabot.yml",
  // Docs
  "CHANGELOG.md",
  "CONTRIBUTING.md",
  "LICENSE",
  // Source files — JavaScript/TypeScript
  "src/index.ts",
  "src/index.js",
  "src/main.ts",
  "src/main.js",
  "src/app.ts",
  "src/app.js",
  "src/server.ts",
  "src/server.js",
  "app/page.tsx",
  "app/layout.tsx",
  "pages/index.tsx",
  "pages/_app.tsx",
  "lib/utils.ts",
  "src/lib/utils.ts",
  "src/config.ts",
  "src/types.ts",
  "src/constants.ts",
  // Source files — Python
  "main.py",
  "app.py",
  "src/__init__.py",
  "src/main.py",
  "app/__init__.py",
  "config.py",
  "settings.py",
  // Source files — Go
  "main.go",
  "cmd/main.go",
  "internal/server/server.go",
  "pkg/api/api.go",
  // Source files — Rust
  "src/main.rs",
  "src/lib.rs",
  // Source files — C/C++
  "src/main.cpp",
  "src/main.c",
  "include/types.h",
  "SConstruct",
  "SCsub",
  // Source files — Java/Kotlin
  "src/main/java/Main.java",
  // Ruby
  "config/routes.rb",
  "app/controllers/application_controller.rb",
];

/**
 * Discover additional high-value source files by scanning the tree.
 * Finds files that are likely core implementation files rather than configs/assets.
 */
function discoverSourceFiles(tree: FileNode[], maxExtra: number = 12): string[] {
  const discovered: string[] = [];
  const existingSet = new Set(IMPORTANT_FILES.map((f) => f.toLowerCase()));

  // Priority directories that likely contain core logic
  const priorityDirs = [
    /^src\//,
    /^lib\//,
    /^core\//,
    /^engine\//,
    /^internal\//,
    /^pkg\//,
    /^app\//,
    /^server\//,
    /^api\//,
    /^modules?\//,
    /^services?\//,
    /^controllers?\//,
    /^commands?\//,
    /^handlers?\//,
  ];

  // Source file extensions
  const sourceExts = /\.(ts|tsx|js|jsx|py|go|rs|cpp|c|h|hpp|java|kt|rb|swift|cs)$/;

  // File name patterns that suggest important files
  const importantFilePatterns = [
    /index\.(ts|js|tsx|jsx)$/,
    /mod\.(rs|go)$/,
    /types?\.(ts|js)$/,
    /config\.(ts|js|py)$/,
    /router\.(ts|js|tsx|jsx)$/,
    /routes?\.(ts|js|tsx|jsx|rb)$/,
    /schema\.(ts|js|py|prisma|graphql|gql)$/,
    /model[s]?\.(ts|js|py)$/,
    /handler[s]?\.(ts|js|go)$/,
    /middleware\.(ts|js|go)$/,
    /server\.(ts|js|go|py)$/,
    /client\.(ts|js|tsx|jsx)$/,
    /manager\.(ts|js|cpp|h)$/,
    /engine\.(ts|js|cpp|h|rs)$/,
    /core\.(ts|js|cpp|h|rs)$/,
    /utils?\.(ts|js|py|go)$/,
    /helpers?\.(ts|js|py)$/,
    /context\.(ts|tsx|js|jsx)$/,
    /store\.(ts|tsx|js|jsx)$/,
    /state\.(ts|tsx|js|jsx)$/,
    /hooks?\.(ts|tsx|js|jsx)$/,
    /provider[s]?\.(ts|tsx|js|jsx)$/,
    /register\.(cpp|h|rs|go)$/,
    /plugin\.(ts|js|cpp|h)$/,
  ];

  const candidates: { path: string; priority: number }[] = [];

  function walk(nodes: FileNode[], depth: number) {
    if (depth > 5) return; // Don't go too deep
    for (const node of nodes) {
      if (node.type === "file" && sourceExts.test(node.name)) {
        if (existingSet.has(node.path.toLowerCase())) continue;

        let priority = 0;

        // Boost files in priority directories
        for (const dirPattern of priorityDirs) {
          if (dirPattern.test(node.path)) {
            priority += 3;
            break;
          }
        }

        // Boost files matching important patterns
        for (const namePattern of importantFilePatterns) {
          if (namePattern.test(node.name)) {
            priority += 2;
            break;
          }
        }

        // Boost files at lower depth (closer to root = more likely core)
        priority += Math.max(0, 4 - depth);

        // Boost larger files (more logic), but not too large (generated)
        if (node.size && node.size > 500 && node.size < 50000) {
          priority += 1;
        }

        if (priority > 0) {
          candidates.push({ path: node.path, priority });
        }
      }
      if (node.children) {
        walk(node.children, depth + 1);
      }
    }
  }

  walk(tree, 0);

  // Sort by priority descending, take top N
  candidates.sort((a, b) => b.priority - a.priority);
  for (const candidate of candidates.slice(0, maxExtra)) {
    discovered.push(candidate.path);
  }

  return discovered;
}

/**
 * Fetch important files from a specific branch.
 * Now also discovers additional source files from the tree for deeper analysis.
 */
export async function fetchImportantFiles(
  owner: string,
  repo: string,
  branch?: string,
  tree?: FileNode[],
): Promise<Record<string, string>> {
  const targetBranch = branch || "main";
  const cacheKey = `${owner}/${repo}:${targetBranch}`;
  const cached = filesCache.get(cacheKey);
  if (cached) return cached;

  const contents: Record<string, string> = {};
  let totalSize = 0;
  const maxTotalSize = 200000; // 200KB total (doubled from 100KB)
  const maxFileSize = 12000; // 12KB per file (increased from 8KB)

  // Build the file list: important files in the tree + discovered source files.
  // A 404 still counts toward the Workers subrequest limit, so files that
  // aren't in the tree are only tried when the tree is incomplete, in priority
  // order, with whatever is left of the request budget.
  const importantPaths = importantPathsCache.get(
    `${owner}/${repo}:${branch || "_default"}`,
  );
  const existing = importantPaths?.existing ?? [];
  const discovered = tree ? discoverSourceFiles(tree, 15) : [];
  const unverified = importantPaths?.complete
    ? []
    : IMPORTANT_FILES.filter((file) => !existing.includes(file));
  // A truncated tree may omit a run manifest even when many lower-priority
  // files were listed. Keep room to probe the first few missing candidates.
  const priorityProbes = unverified.slice(0, 8);
  const allFiles = [
    ...priorityProbes,
    ...existing,
    ...discovered,
    ...unverified.slice(priorityProbes.length),
  ].slice(0, MAX_FILE_REQUESTS);

  const fetchFile = async (
    file: string,
  ): Promise<{ file: string; content: string } | null> => {
    try {
      const response = await githubFetch(
        `${GITHUB_API_BASE}/repos/${owner}/${repo}/contents/${encodeURIComponent(file).replace(/%2F/g, "/")}?ref=${encodeURIComponent(targetBranch)}`,
      );

      if (response.ok) {
        const data = await response.json();
        if (data.size <= 50000 && data.encoding === "base64") {
          const content = Buffer.from(data.content, "base64").toString("utf-8");
          return { file, content: content.slice(0, maxFileSize) };
        }
      }
    } catch {
      // Silently skip failed files
    }
    return null;
  };

  // Fetch in parallel batches — increased batch size for speed
  const batchSize = 15;
  for (
    let i = 0;
    i < allFiles.length && totalSize < maxTotalSize;
    i += batchSize
  ) {
    const batch = allFiles.slice(i, i + batchSize);
    const results = await Promise.all(batch.map(fetchFile));

    for (const result of results) {
      if (result && totalSize + result.content.length < maxTotalSize) {
        contents[result.file] = result.content;
        totalSize += result.content.length;
      }
    }
  }

  filesCache.set(cacheKey, contents);
  return contents;
}

export function calculateFileStats(tree: FileNode[]): FileStats {
  let totalFiles = 0;
  let totalDirectories = 0;
  const languages: Record<string, number> = {};

  const stack: FileNode[] = [...tree];

  while (stack.length > 0) {
    const node = stack.pop()!;
    if (node.type === "directory") {
      totalDirectories++;
      if (node.children) {
        stack.push(...node.children);
      }
    } else {
      totalFiles++;
      if (node.language) {
        languages[node.language] = (languages[node.language] || 0) + 1;
      }
    }
  }

  return { totalFiles, totalDirectories, languages };
}

export function createCompactTreeString(
  tree: FileNode[],
  maxLines: number = 60,
): string {
  const lines: string[] = [];

  function traverse(nodes: FileNode[], prefix: string = "") {
    for (let i = 0; i < nodes.length && lines.length < maxLines; i++) {
      const node = nodes[i];
      const isLast = i === nodes.length - 1;
      const connector = isLast ? "└── " : "├── ";

      lines.push(`${prefix}${connector}${node.name}`);

      if (node.type === "directory" && node.children) {
        traverse(node.children, prefix + (isLast ? "    " : "│   "));
      }
    }
  }

  traverse(tree);
  if (lines.length >= maxLines) lines.push("... (truncated)");
  return lines.join("\n");
}