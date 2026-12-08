import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DATA, SCRIPT_VERSION, WORLDBOOK_VERSION } from '../src/data.js';
import { CDN_ORIGINS } from '../src/scriptRef.js';
import {
  assembleWorldbookSource,
  stripWorldbookAutogenBanner,
  worldbookFilename,
  scriptFilename,
  offlineScriptFilename,
} from '../build.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const strict = process.argv.includes('--strict');

const errors = [];
const warnings = [];

// 1. 世界书分片拼装与根目录产物一致性
const wbAssembled = assembleWorldbookSource({ worldbookDir: path.join(ROOT, 'worldbook') }).replace(/\r\n/g, '\n');
const wbRootPath = path.join(ROOT, '任务助手-世界书.ejs');
if (!fs.existsSync(wbRootPath)) {
  errors.push('缺少根目录 任务助手-世界书.ejs');
} else {
  const wbRoot = fs.readFileSync(wbRootPath, 'utf8').replace(/\r\n/g, '\n');
  if (wbRoot !== wbAssembled) {
    errors.push('任务助手-世界书.ejs 与 worldbook/* 拼装结果不一致（请运行 node build.mjs）');
  }
}

// 2. 构建产物存在性与基础安全校验
const distPath = path.join(ROOT, 'dist', 'quest-assistant.js');
if (!fs.existsSync(distPath)) {
  errors.push('缺少 dist/quest-assistant.js');
} else {
  const distCode = fs.readFileSync(distPath, 'utf8');
  if (/<\/script/i.test(distCode)) {
    errors.push('dist/quest-assistant.js 包含未转义 </script 标签');
  }
}
for (const expectedName of [
  scriptFilename(SCRIPT_VERSION),
  offlineScriptFilename(SCRIPT_VERSION),
  worldbookFilename(WORLDBOOK_VERSION),
]) {
  if (!fs.existsSync(path.join(ROOT, expectedName))) {
    errors.push(`缺少交付产物：${expectedName}`);
  }
}

// 3. 单一真源（SSoT）门禁：禁止前后端与世界书保留重复定义
const ejsPlain = stripWorldbookAutogenBanner(wbAssembled);
const dataMatch = ejsPlain.match(/\/\/\s*@data-begin\s*\nconst\s+_data\s*=\s*(\{[\s\S]*?\});\s*\n\/\/\s*@data-end/);
if (!dataMatch) {
  errors.push('worldbook/00-header-data.ejs 缺少 @data-begin..@data-end 标记');
} else {
  try {
    const wbData = JSON.parse(dataMatch[1]);
    if (JSON.stringify(wbData) !== JSON.stringify(DATA)) {
      errors.push('src/data.js 的 DATA 与 worldbook/00-header-data.ejs 的 @data 不一致');
    }
  } catch (err) {
    errors.push(`worldbook @data JSON 解析失败：${err.message}`);
  }
}

const wb00 = fs.readFileSync(path.join(ROOT, 'worldbook', '00-header-data.ejs'), 'utf8');
if (!wb00.includes('// @shared-bundle')) {
  errors.push('worldbook/00-header-data.ejs 缺少 // @shared-bundle 注入点');
}
if (ejsPlain.includes('// @shared-bundle') || !/var\s+_qa\s*=/.test(ejsPlain)) {
  errors.push('任务助手-世界书.ejs 未正确注入 compiled shared bundle (_qa)');
}

const stateSrc = fs.readFileSync(path.join(ROOT, 'src', 'state.js'), 'utf8');
const wb10 = fs.readFileSync(path.join(ROOT, 'worldbook', '10-utils-region.js'), 'utf8');
const wb20 = fs.readFileSync(path.join(ROOT, 'worldbook', '20-skeletons-micros.js'), 'utf8');
const wb50 = fs.readFileSync(path.join(ROOT, 'worldbook', '50-prompt-rules.js'), 'utf8');
const buildSrc = fs.readFileSync(path.join(ROOT, 'build.mjs'), 'utf8');

if (/(?:const|let|var)\s+SUB_PLACE_SUFFIX\s*=/.test(stateSrc) || /(?:const|let|var)\s+_subPlaceRe\s*=\s*\//.test(wb10)) {
  errors.push('地理正则必须由 shared/geo.js 单源提供，不得在 state.js 或 worldbook/10-utils-region.js 重复定义');
}
if (/(?:const|let|var)\s+PRIVATE_UNDERWORLD_CUE_RE\s*=/.test(stateSrc) || /(?:const|let|var)\s+_privateUnderworldCueRe\s*=\s*\//.test(wb50)) {
  errors.push('渠道分流规则必须由 shared/statusRules.js 单源提供，不得在 state.js 或 worldbook/50-prompt-rules.js 重复定义');
}
if (/(?:const|let|var)\s+_skeletonDefs\s*=\s*\[/.test(wb20)) {
  errors.push('世界书骨架/微词条目录必须通过 _qa 从 shared/ 注入，不得在 worldbook/20-skeletons-micros.js 保留重复数组');
}
if (!/from\s+['"]\.\/shared\/cdn\.js['"]/.test(buildSrc) || /(?:const|let|var)\s+CDN_ORIGINS\s*=\s*\[/.test(buildSrc)) {
  errors.push('build.mjs 必须直接复用 shared/cdn.js 的 CDN_ORIGINS，不得重复硬编码数组');
}
void CDN_ORIGINS;

// 4. 源码规模与 CSS 重复统计看板（防止新拆分模块再次膨胀）
const largeFiles = [];
function scanDir(relDir) {
  const fullDir = path.join(ROOT, relDir);
  if (!fs.existsSync(fullDir)) return;
  for (const name of fs.readdirSync(fullDir)) {
    const p = path.join(fullDir, name);
    const stat = fs.statSync(p);
    if (stat.isDirectory()) {
      scanDir(`${relDir}/${name}`);
      continue;
    }
    if (!/\.(js|mjs|ejs|css)$/i.test(name)) continue;
    const lines = fs.readFileSync(p, 'utf8').split(/\r?\n/).length;
    if (lines > 1200) {
      largeFiles.push(`${relDir}/${name} (${lines}L)`);
    }
  }
}
for (const dir of ['src', 'worldbook', 'shared', 'tests/cases']) {
  scanDir(dir);
}
if (largeFiles.length) {
  warnings.push(`待继续拆解的大文件 (>1200L): ${largeFiles.join(', ')}`);
}

const cssPath = path.join(ROOT, 'src', 'panel.css');
if (fs.existsSync(cssPath)) {
  const rawManifest = fs.readFileSync(cssPath, 'utf8');
  const css = /@import\s+['"]/.test(rawManifest)
    ? rawManifest.replace(/@import\s+['"]([^'"]+)['"]\s*;/g, (_, rel) => {
        const p = path.resolve(path.dirname(cssPath), rel);
        return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : '';
      })
    : rawManifest;
  let depth = 0;
  let buf = '';
  let inComment = false;
  const selCounts = new Map();
  for (let i = 0; i < css.length; i += 1) {
    const ch = css[i];
    const next = css[i + 1];
    if (!inComment && ch === '/' && next === '*') { inComment = true; i += 1; continue; }
    if (inComment && ch === '*' && next === '/') { inComment = false; i += 1; continue; }
    if (inComment) continue;
    if (ch === '{') {
      if (depth === 0) {
        const sel = buf.trim().replace(/\s+/g, ' ');
        if (sel && !sel.startsWith('@')) selCounts.set(sel, (selCounts.get(sel) || 0) + 1);
        buf = '';
      } else {
        buf += ch;
      }
      depth += 1;
    } else if (ch === '}') {
      depth -= 1;
      if (depth === 0) buf = '';
      else buf += ch;
    } else {
      buf += ch;
    }
  }
  const dupCount = [...selCounts.values()].filter((n) => n > 1).length;
  if (dupCount > 0) {
    errors.push(`src/styles/*.css 存在 ${dupCount} 个重复定义选择器，请合并清理`);
  }
}

console.log('[lint-repo] 检查完成：');
if (warnings.length) {
  for (const w of warnings) console.log(`  WARN: ${w}`);
}
if (errors.length) {
  for (const e of errors) console.error(`  FAIL: ${e}`);
  process.exit(1);
}
if (strict && warnings.length) {
  console.error('  FAIL: --strict 模式下存在未收敛告警');
  process.exit(1);
}
console.log('  PASS: 双端同步与构建产物校验全部通过');
