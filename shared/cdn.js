// 远程自动更新与 CDN 节点唯一真源（供 scriptRef.js 与 build.mjs 远程加载器共同引用）。

export const DEFAULT_SCRIPT_REF = 'main';
export const BASELINE_SCRIPT_TAG = 'v1.4.0';
export const SCRIPT_REF_KEY = 'quest_helper_script_ref_v1';
export const CDN_ORIGIN_KEY = 'quest_helper_cdn_origin_v1';
export const PERSIST_NOTICE_KEY = 'quest_helper_persist_notice_v1';
export const SCRIPT_REPO = 'yue-234/quest-assistant';
export const SCRIPT_ASSET_PATH = 'dist/quest-assistant.js';

export const CDN_ORIGINS = [
  'https://fastly.jsdelivr.net',
  'https://cdn.jsdelivr.net',
  'https://gcore.jsdelivr.net',
  'https://testingcf.jsdelivr.net',
];

export const JSDELIVR_VERSIONS_URL = `https://data.jsdelivr.com/v1/packages/gh/${SCRIPT_REPO}`;
export const GITHUB_TAGS_URL = `https://api.github.com/repos/${SCRIPT_REPO}/tags?per_page=100`;
