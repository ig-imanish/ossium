import assert from 'node:assert/strict';
import { planFeedPage, buildFeedFromSlots } from '../lib/repo-feed';
import { filesCache } from '../lib/repo-analyzer/server-cache';
import { fetchImportantFiles, fetchRepoTree } from '../lib/repo-analyzer/github';
import { MAX_FILE_REQUESTS, MAX_TREE_ITEMS } from '../lib/repo-analyzer/constants';

// Ad removal must preserve contiguous repository pagination without duplicates.
const first = planFeedPage(1, 20, 21);
const last = planFeedPage(2, 20, 21);
assert.equal(first.repoCount, 20);
assert.equal(last.repoOffset, 20);
assert.equal(last.repoCount, 1);
assert.deepEqual([...first.slots, ...last.slots].map(s => s.globalIndex), Array.from({ length: 21 }, (_, i) => i));
assert.equal(planFeedPage(1, 20, 0).repoCount, 0);
assert.equal(planFeedPage(9, 20, 21).repoCount, 0);
assert.deepEqual(buildFeedFromSlots(last.slots, [{ repoLink: 'owner/repo' }], 20), [{ key: 'owner/repo', repo: { repoLink: 'owner/repo' } }]);

// Large repository content must not accumulate beyond the Worker cache budget.
filesCache.clear();
filesCache.set('first', { source: 'x'.repeat(1_200_000) });
filesCache.set('second', { source: 'y'.repeat(1_200_000) });
assert.equal(filesCache.get('first'), null);
assert.ok(filesCache.get('second'));
filesCache.set('oversized', { source: 'z'.repeat(3_000_000) });
assert.equal(filesCache.get('oversized'), null);
filesCache.set('expired', { source: 'old' }, -1);
assert.equal(filesCache.get('expired'), null);
filesCache.clear();

// The analyzer must stay under the Workers subrequest limit: only request files
// that exist, and cap the guesses when GitHub truncates the tree.
async function analyzeFakeRepo(repo: string, repoFiles: string[], listed = repoFiles) {
  const requested: string[] = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (input) => {
    const { pathname } = new URL(String(input));
    if (pathname.includes('/git/trees/')) {
      return Response.json({
        tree: [
          { path: 'docs', type: 'tree' },
          { path: 'lib', type: 'tree' },
          ...listed.map((path) => ({ path, type: 'blob', size: 2 })),
        ],
        truncated: listed.length < repoFiles.length,
      });
    }
    const file = pathname.split('/contents/')[1];
    requested.push(file);
    return repoFiles.includes(file)
      ? Response.json({ size: 2, encoding: 'base64', content: btoa('{}') })
      : new Response(null, { status: 404 });
  };
  try {
    const tree = await fetchRepoTree('owner', repo, 'main');
    const files = await fetchImportantFiles('owner', repo, 'main', tree);
    assert.equal(new Set(requested).size, requested.length);
    assert.ok(requested.length <= MAX_FILE_REQUESTS);
    return { requested: requested.sort(), read: Object.keys(files).sort() };
  } finally {
    globalThis.fetch = realFetch;
  }
}

async function testAnalyzerRequests() {
  // Root files past the tree cap are still found, and nothing else is requested.
  const docs = Array.from({ length: MAX_TREE_ITEMS }, (_, i) => `docs/page-${i}.md`);
  const large = await analyzeFakeRepo('large', ['README.md', ...docs, 'package.json']);
  assert.deepEqual(large.requested, ['README.md', 'package.json']);
  assert.deepEqual(large.read, ['README.md', 'package.json']);

  // Truncated tree: files GitHub left out are tried, within the budget.
  const sources = Array.from({ length: 40 }, (_, i) => `lib/module-${i}.ts`);
  const listed = ['README.md', ...sources];
  const truncated = await analyzeFakeRepo('truncated', [...listed, 'package.json'], listed);
  assert.equal(truncated.requested.length, MAX_FILE_REQUESTS);
  assert.ok(truncated.read.includes('README.md'));
  assert.ok(truncated.read.includes('package.json'));
  assert.ok(truncated.read.some((file) => sources.includes(file)));

  // A truncated tree can list enough lower-priority important files to fill
  // the budget while omitting an existing run manifest.
  const lowerPriority = [
    'tsconfig.json', 'pnpm-workspace.yaml', 'next.config.js', 'next.config.ts',
    'next.config.mjs', 'vite.config.ts', 'vite.config.js', 'nuxt.config.ts',
    'angular.json', 'svelte.config.js', 'astro.config.mjs', 'remix.config.js',
    'tailwind.config.js', 'tailwind.config.ts', 'eslint.config.js',
    '.eslintrc.js', '.eslintrc.json', 'biome.json', '.prettierrc',
    '.prettierrc.json', 'prisma/schema.prisma', 'docker-compose.yml',
    'docker-compose.yaml', 'compose.yml', 'Dockerfile', 'requirements.txt',
    'pyproject.toml', 'setup.py', 'Pipfile', 'environment.yml', 'manage.py',
    'Cargo.toml', 'go.mod', 'pom.xml', 'build.gradle',
  ];
  const crowded = await analyzeFakeRepo(
    'crowded-truncated',
    ['package.json', ...lowerPriority],
    lowerPriority,
  );
  assert.ok(crowded.read.includes('package.json'));
}

testAnalyzerRequests().then(() => {
  console.log('Repository pagination, Worker memory-cache limits and analyzer requests passed');
});
