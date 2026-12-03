// 刷新 jsDelivr 指定分支/Tag 的缓存，使刚推送到 GitHub 的构建产物尽快生效。
// 用法：node tools/purge-cdn.mjs [gitRef]（省略时自动检测当前 Git 分支，失败回退 main）

import { execSync } from 'node:child_process';

function detectDefaultRef() {
  try {
    const branch = execSync('git rev-parse --abbrev-ref HEAD', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    if (branch && branch !== 'HEAD') return branch;
  } catch {
    /* 非 git 环境回退 main */
  }
  return 'main';
}

const REPO = 'yue-234/quest-assistant';
const ref = process.argv[2] || detectDefaultRef();
const targets = [
  `/gh/${REPO}@${ref}/dist/quest-assistant.js`,
];

async function purge(path) {
  const url = `https://purge.jsdelivr.net${path}`;
  const res = await fetch(url, { method: 'GET' });
  const text = await res.text();
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    parsed = text;
  }
  if (!res.ok) {
    throw new Error(`${url} 返回 HTTP ${res.status}: ${text}`);
  }
  console.log(`已刷新 ${path} ->`, parsed);
}

Promise.all(targets.map(purge)).catch((err) => {
  console.error('jsDelivr 缓存刷新失败：', err);
  process.exit(1);
});
