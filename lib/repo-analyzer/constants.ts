export const APP_NAME = "Repo Analyzer";
export const APP_DESCRIPTION = "AI-powered GitHub repository analysis inside OSSium";

export const FILE_ICONS: Record<string, string> = {
  typescript: "📘",
  javascript: "📒",
  python: "🐍",
  rust: "🦀",
  go: "🐹",
  java: "☕",
  ruby: "💎",
  php: "🐘",
  swift: "🍎",
  kotlin: "🎯",
  csharp: "🔷",
  cpp: "⚡",
  c: "🔧",
  html: "🌐",
  css: "🎨",
  json: "📋",
  markdown: "📝",
  yaml: "⚙️",
  docker: "🐳",
  shell: "🖥️",
  default: "📄",
  folder: "📁",
  folderOpen: "📂",
};

export const SCORE_THRESHOLDS = {
  excellent: 80,
  good: 60,
  fair: 40,
  poor: 0,
};

export const MAX_FILE_TREE_DEPTH = 8;
export const MAX_TREE_ITEMS = 1000;
/**
 * File requests per analysis. Workers allow 50 subrequests per invocation on
 * the free plan; the rest is left for repo metadata, the tree, branches, token
 * retries and the model calls.
 */
export const MAX_FILE_REQUESTS = 35;

/** OpenRouter model — same primary as OSSistant */
export const ANALYZE_MODEL = "openai/gpt-4o-mini";

export const ANALYZE_MODEL_FALLBACKS = [
  "openai/gpt-4o-mini",
  "deepseek/deepseek-chat",
  "meta-llama/llama-3.1-8b-instruct",
] as const;
