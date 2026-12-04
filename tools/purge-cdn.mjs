// 刷新 jsDelivr 指定分支/Tag 的缓存，使刚推送到 GitHub 的构建产物尽快生效。
// 用法：node tools/purge-cdn.mjs [gitRef1] [gitRef2...]（省略时自动检测当前 Git 分支，失败回退 main；加 --verify 可顺带检查 HEAD/GET @version）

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
const rawArgs = process.argv.slice(2);
const doVerify = rawArgs.includes('--verify');
const refs = rawArgs.filter((arg) => arg !== '--verify' && !arg.startsWith('--'));
if (refs.length === 0) {
  refs.push(detectDefaultRef());
}
const targets = [...new Set(refs)].map((ref) => `/gh/${REPO}@${ref}/dist/quest-assistant.js`);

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
  if (doVerify) {
    const verifyUrl = `https://fastly.jsdelivr.net${path}?t=${Date.now()}`;
    const vRes = await fetch(verifyUrl, { cache: 'no-store' });
    const vText = vRes.ok ? await vRes.text() : '';
    const verMatch = vText.slice(0, 1024).match(/^\s*\/\/\s*@version\s+([^\s\r\n]+)/m);
    console.log(`验证 ${verifyUrl} -> HTTP ${vRes.status}, @version=${verMatch ? verMatch[1] : '未检测到'}`);
  }
}

Promise.all(targets.map(purge)).catch((err) => {
  console.error('jsDelivr 缓存刷新失败：', err);
  process.exit(1);
});
