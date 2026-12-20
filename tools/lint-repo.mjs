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
if (ejsPlain.includes('// @shared-bundle') || !/const\s+_qa\s*=/.test(ejsPlain)) {
  errors.push('任务助手-世界书.ejs 未正确注入块级 const _qa compiled shared bundle');
}

const stateSrc = fs.readFileSync(path.join(ROOT, 'src', 'state.js'), 'utf8');
const stateDiarySrc = fs.readFileSync(path.join(ROOT, 'src', 'state', 'diaryReceipts.js'), 'utf8');
const wb10 = fs.readFileSync(path.join(ROOT, 'worldbook', '10-utils-region.js'), 'utf8');
const wb20 = fs.readFileSync(path.join(ROOT, 'worldbook', '20-skeletons-micros.js'), 'utf8');
const wb35 = fs.readFileSync(path.join(ROOT, 'worldbook', '35-calendar-lore.js'), 'utf8');
const wb50 = fs.readFileSync(path.join(ROOT, 'worldbook', '50-prompt-rules.js'), 'utf8');
const buildSrc = fs.readFileSync(path.join(ROOT, 'build.mjs'), 'utf8');

if (/(?:const|let|var)\s+SUB_PLACE_SUFFIX\s*=/.test(stateSrc) || /(?:const|let|var)\s+_subPlaceRe\s*=\s*\//.test(wb10)) {
  errors.push('地理正则必须由 shared/geo.js 单源提供，不得在 state.js 或 worldbook/10-utils-region.js 重复定义');
}
if (/(?:const|let|var)\s+PRIVATE_UNDERWORLD_CUE_RE\s*=/.test(stateSrc) || /(?:const|let|var)\s+_privateUnderworldCueRe\s*=\s*\//.test(wb50)) {
  errors.push('渠道分流规则必须由 shared/statusRules.js 单源提供，不得在 state.js 或 worldbook/50-prompt-rules.js 重复定义');
}
if (/(?:const|let|var)\s+DIARY_CORE_STOP_RE\s*=/.test(stateDiarySrc) || /(?:const|let|var)\s+_diaryCoreStopRe\s*=/.test(wb35)) {
  errors.push('日记匹配规则必须由 shared/diaryMatch.js 单源提供，不得在 src/state/diaryReceipts.js 或 worldbook/35-calendar-lore.js 重复定义');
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

// 5. 模块拆分防漏 import / 漏声明静态扫描（覆盖 src/**/*.js 与 shared/**/*.js）
{
  const JS_KEYWORDS = new Set([
    'break', 'case', 'catch', 'class', 'const', 'continue', 'debugger', 'default', 'delete', 'do', 'else',
    'export', 'extends', 'false', 'finally', 'for', 'function', 'if', 'import', 'in', 'instanceof', 'let',
    'new', 'null', 'return', 'super', 'switch', 'this', 'throw', 'true', 'try', 'typeof', 'var', 'void',
    'while', 'with', 'yield', 'async', 'await', 'of', 'from', 'as', 'static', 'get', 'set', 'undefined',
  ]);
  const JS_GLOBALS = new Set([
    'window', 'document', 'globalThis', 'self', 'console', 'Math', 'Date', 'Number', 'String', 'Boolean',
    'Array', 'Object', 'Map', 'Set', 'WeakMap', 'WeakSet', 'Symbol', 'BigInt', 'Promise', 'Proxy', 'Reflect',
    'JSON', 'RegExp', 'Error', 'TypeError', 'RangeError', 'SyntaxError', 'ReferenceError', 'URL', 'URLSearchParams',
    'AbortController', 'AbortSignal', 'Event', 'CustomEvent', 'KeyboardEvent', 'MouseEvent', 'MutationObserver',
    'ResizeObserver', 'IntersectionObserver', 'HTMLElement', 'Element', 'Node', 'NodeList', 'Document',
    'DocumentFragment', 'Text', 'CSS', 'DOMParser', 'XMLSerializer', 'Blob', 'File', 'FileReader', 'FormData',
    'Headers', 'Request', 'Response', 'fetch', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval',
    'requestAnimationFrame', 'cancelAnimationFrame', 'queueMicrotask', 'structuredClone', 'parseInt', 'parseFloat',
    'isNaN', 'isFinite', 'encodeURIComponent', 'decodeURIComponent', 'encodeURI', 'decodeURI', 'atob', 'btoa',
    'navigator', 'location', 'history', 'localStorage', 'sessionStorage', 'performance', 'crypto', 'Intl',
    'Uint8Array', 'ArrayBuffer', 'TextEncoder', 'TextDecoder', 'alert', 'confirm', 'prompt', 'getComputedStyle',
    'matchMedia', 'Image', 'Option', 'Audio', 'screen', 'devicePixelRatio', 'innerWidth', 'innerHeight', 'scrollTo',
    'top', 'parent', 'frames', 'opener', 'eval', 'arguments', 'Infinity', 'NaN', 'module', 'exports', 'require',
    'process', 'Buffer', '__dirname', '__filename', 'SillyTavern', 'TavernHelper', 'eventOn', 'eventOff', 'eventOnce',
    'eventEmit', 'getVariables', 'insertOrAssignVariables', 'replaceVariables', 'getChatMessages', 'getLastMessageId',
    'getCurrentMessageId', 'setChatMessages', 'getWorldbook', 'getWorldbookNames', 'getCharWorldbookNames',
    'getGlobalWorldbookNames', 'triggerSlash', 'toastr', 'jQuery', '$', '_', 'eventRemoveListener',
    'registerMacroLike', 'unregisterMacroLike', 'getCurrentCharPrimaryLorebook', 'updateVariablesWith',
    'saveSettingsDebounced', 'reloadCurrentChat', 'substitudeMacros', 'substituteParams', 'eventSource', 'event_types',
  ]);
  const REGEX_AFTER = new Set([
    '(', '[', '{', ',', ';', ':', '=', '!', '?', '&', '|', '^', '~', '+', '-', '*', '/', '%', '<', '>',
    'return', 'case', 'throw', 'in', 'of', 'typeof', 'void', 'delete', 'new', 'else', 'do', 'yield', 'await', '=>', '',
  ]);
  const tokenizeJs = (src) => {
    const tokens = [];
    const n = src.length;
    const tplBraceStack = [];
    let i = 0;
    let line = 1;
    let prevType = 'punct';
    let prevVal = '';
    while (i < n) {
      const c = src[i];
      if (c === '\n') { line += 1; i += 1; continue; }
      if (/\s/.test(c)) { i += 1; continue; }
      if (c === '/' && src[i + 1] === '/') { while (i < n && src[i] !== '\n') i += 1; continue; }
      if (c === '/' && src[i + 1] === '*') {
        i += 2;
        while (i < n && !(src[i] === '*' && src[i + 1] === '/')) { if (src[i] === '\n') line += 1; i += 1; }
        i += 2;
        continue;
      }
      if (c === '\'' || c === '"') {
        const q = c;
        i += 1;
        while (i < n && src[i] !== q) {
          if (src[i] === '\\') { if (src[i + 1] === '\n') line += 1; i += 2; continue; }
          if (src[i] === '\n') line += 1;
          i += 1;
        }
        i += 1;
        tokens.push({ type: 'lit', val: 'str', line });
        prevType = 'lit'; prevVal = 'str';
        continue;
      }
      if (c === '`') {
        i += 1;
        let entered = false;
        while (i < n) {
          if (src[i] === '\\') { if (src[i + 1] === '\n') line += 1; i += 2; continue; }
          if (src[i] === '\n') { line += 1; i += 1; continue; }
          if (src[i] === '`') { i += 1; break; }
          if (src[i] === '$' && src[i + 1] === '{') {
            i += 2;
            tplBraceStack.push(0);
            tokens.push({ type: 'punct', val: '(', line });
            prevType = 'punct'; prevVal = '(';
            entered = true;
            break;
          }
          i += 1;
        }
        if (!entered) { tokens.push({ type: 'lit', val: 'tpl', line }); prevType = 'lit'; prevVal = 'tpl'; }
        continue;
      }
      if (c === '}' && tplBraceStack.length > 0 && tplBraceStack[tplBraceStack.length - 1] === 0) {
        tplBraceStack.pop();
        tokens.push({ type: 'punct', val: ')', line });
        i += 1;
        let entered = false;
        while (i < n) {
          if (src[i] === '\\') { if (src[i + 1] === '\n') line += 1; i += 2; continue; }
          if (src[i] === '\n') { line += 1; i += 1; continue; }
          if (src[i] === '`') { i += 1; break; }
          if (src[i] === '$' && src[i + 1] === '{') {
            i += 2;
            tplBraceStack.push(0);
            tokens.push({ type: 'punct', val: '(', line });
            prevType = 'punct'; prevVal = '(';
            entered = true;
            break;
          }
          i += 1;
        }
        if (!entered) { prevType = 'lit'; prevVal = 'tpl'; }
        continue;
      }
      if (c === '{' && tplBraceStack.length > 0) tplBraceStack[tplBraceStack.length - 1] += 1;
      if (c === '}' && tplBraceStack.length > 0) tplBraceStack[tplBraceStack.length - 1] -= 1;
      if (c === '/' && (prevType === 'punct' || prevType === 'kw') && REGEX_AFTER.has(prevVal)) {
        i += 1;
        let inClass = false;
        while (i < n) {
          if (src[i] === '\\') { i += 2; continue; }
          if (src[i] === '[') inClass = true;
          else if (src[i] === ']') inClass = false;
          else if (src[i] === '/' && !inClass) { i += 1; break; }
          else if (src[i] === '\n') break;
          i += 1;
        }
        while (i < n && /[a-z]/i.test(src[i])) i += 1;
        tokens.push({ type: 'lit', val: 're', line });
        prevType = 'lit'; prevVal = 're';
        continue;
      }
      if (/[0-9]/.test(c)) {
        while (i < n && /[0-9a-zA-Z_.]/.test(src[i])) i += 1;
        tokens.push({ type: 'lit', val: 'num', line });
        prevType = 'lit'; prevVal = 'num';
        continue;
      }
      if (/[A-Za-z_$]/.test(c)) {
        const start = i;
        while (i < n && /[A-Za-z0-9_$]/.test(src[i])) i += 1;
        const val = src.slice(start, i);
        tokens.push({ type: 'id', val, line });
        prevType = JS_KEYWORDS.has(val) ? 'kw' : 'id';
        prevVal = val;
        continue;
      }
      const two = src.slice(i, i + 2);
      if (two === '=>' || two === '?.') {
        tokens.push({ type: 'punct', val: two, line });
        prevType = 'punct'; prevVal = two;
        i += 2;
        continue;
      }
      tokens.push({ type: 'punct', val: c, line });
      prevType = 'punct'; prevVal = c;
      i += 1;
    }
    return tokens;
  };
  const collectJsFiles = (relDir, out = []) => {
    const full = path.join(ROOT, relDir);
    if (!fs.existsSync(full)) return out;
    for (const ent of fs.readdirSync(full, { withFileTypes: true })) {
      const rel = `${relDir}/${ent.name}`;
      if (ent.isDirectory()) collectJsFiles(rel, out);
      else if (ent.name.endsWith('.js')) out.push(rel);
    }
    return out;
  };
  for (const relFile of [...collectJsFiles('src'), ...collectJsFiles('shared')]) {
    const toks = tokenizeJs(fs.readFileSync(path.join(ROOT, relFile), 'utf8'));
    const declared = new Set();
    const skipIdx = new Set();
    for (let i = 0; i < toks.length; i += 1) {
      const t = toks[i];
      if (t.type !== 'id') continue;
      const prev = toks[i - 1];
      const next = toks[i + 1];
      if (prev && prev.type === 'id' && (prev.val === 'function' || prev.val === 'class' || prev.val === 'as')) {
        declared.add(t.val);
      }
      if (t.val === 'import') {
        let j = i + 1;
        while (j < toks.length && !(toks[j].type === 'id' && toks[j].val === 'from') && toks[j].val !== ';') {
          if (toks[j].type === 'id' && toks[j].val !== 'as') declared.add(toks[j].val);
          j += 1;
        }
      }
      if (t.val === 'export' && next?.val === '{') {
        let j = i + 2;
        while (j < toks.length && toks[j].val !== '}') { skipIdx.add(j); j += 1; }
      }
      if (next?.val === '(' && prev && (prev.val === ',' || prev.val === '{' || prev.val === 'async' || prev.val === 'get' || prev.val === 'set')) {
        let depth = 1;
        let j = i + 2;
        while (j < toks.length && depth > 0) {
          if (toks[j].val === '(') depth += 1;
          else if (toks[j].val === ')') depth -= 1;
          j += 1;
        }
        if (toks[j]?.val === '{') skipIdx.add(i);
      }
      if (t.val === 'const' || t.val === 'let' || t.val === 'var') {
        let depth = 0;
        let j = i + 1;
        while (j < toks.length) {
          const x = toks[j];
          if (x.val === '{' || x.val === '[') depth += 1;
          else if (x.val === '}' || x.val === ']') { depth -= 1; if (depth < 0) break; }
          else if (depth === 0 && (x.val === ';' || x.val === 'in' || x.val === 'of')) break;
          else if (depth === 0 && x.val === '=') {
            let idDepth = 0;
            j += 1;
            while (j < toks.length) {
              const y = toks[j];
              if (y.val === '(' || y.val === '[' || y.val === '{') idDepth += 1;
              else if (y.val === ')' || y.val === ']' || y.val === '}') { idDepth -= 1; if (idDepth < 0) break; }
              else if (idDepth === 0 && (y.val === ',' || y.val === ';')) break;
              j += 1;
            }
            if (toks[j]?.val === ';') break;
            j += 1;
            continue;
          } else if (x.type === 'id' && !(depth > 0 && toks[j + 1]?.val === ':')) {
            declared.add(x.val);
          }
          j += 1;
        }
      }
      if (t.val === 'catch' && next?.val === '(' && toks[i + 2]?.type === 'id') declared.add(toks[i + 2].val);
      if (next?.val === '=>') declared.add(t.val);
    }
    for (let i = 0; i < toks.length; i += 1) {
      if (toks[i].val !== '(') continue;
      let depth = 1;
      let j = i + 1;
      while (j < toks.length && depth > 0) {
        if (toks[j].val === '(') depth += 1;
        else if (toks[j].val === ')') depth -= 1;
        j += 1;
      }
      const afterClose = toks[j];
      const beforeOpen = toks[i - 1];
      const before2 = toks[i - 2];
      const isParamList = (afterClose && (afterClose.val === '=>' || afterClose.val === '{'))
        && !(beforeOpen && ['if', 'for', 'while', 'switch', 'with', 'catch'].includes(beforeOpen.val))
        && (afterClose.val === '=>' || (beforeOpen && beforeOpen.val === 'function') || (before2 && before2.val === 'function') || (beforeOpen && beforeOpen.type === 'id' && afterClose.val === '{'));
      if (!isParamList) continue;
      let inDefault = false;
      let dDepth = 0;
      for (let k = i + 1; k < j - 1; k += 1) {
        const x = toks[k];
        if (x.val === '=' && dDepth === 0) { inDefault = true; continue; }
        if (x.val === '{' || x.val === '[' || x.val === '(') dDepth += 1;
        if (x.val === '}' || x.val === ']' || x.val === ')') dDepth -= 1;
        if (x.val === ',' && dDepth === 0) { inDefault = false; continue; }
        if (!inDefault && x.type === 'id' && toks[k + 1]?.val !== ':') declared.add(x.val);
      }
    }
    const missing = new Map();
    for (let i = 0; i < toks.length; i += 1) {
      if (skipIdx.has(i)) continue;
      const t = toks[i];
      if (t.type !== 'id') continue;
      if (JS_KEYWORDS.has(t.val) || JS_GLOBALS.has(t.val) || declared.has(t.val)) continue;
      const prev = toks[i - 1];
      const next = toks[i + 1];
      if (prev && (prev.val === '.' || prev.val === '?.')) continue;
      if (next && next.val === ':') continue;
      if (prev && prev.val === 'as') continue;
      if (!missing.has(t.val)) missing.set(t.val, []);
      missing.get(t.val).push(t.line);
    }
    for (const [name, lines] of missing) {
      errors.push(`${relFile} 存在未声明/未导入标识符 "${name}"（第 ${lines.slice(0, 5).join(', ')} 行）`);
    }
  }
}

// 6. 提示词确定性红线门禁（将 docs/archaic-wording-cleanup.md 确定性禁词与具象案例泄漏固化为可失败检查）
{
  const PROMPT_SOURCES = [
    'worldbook/20-skeletons-micros.js',
    'worldbook/48-story-prompt.js',
    'worldbook/50-prompt-rules.js',
    'worldbook/60-tpl-plot.ejs',
    'worldbook/70-tpl-update.ejs',
    'shared/skeletonPrompts.js',
  ];
  const PROMPT_FORBIDDEN_TERMS = [
    '血气', '斗气', '以太', '建单', '委托单', '官府', '暗牌', '口供', '酒馆耳目',
    '白嫖', '刷好感', '找乐子', '吃掉点击', '务必', '再次强调', '绝对禁止', '千万不要',
    '切勿', '实锤', '交底', '直给', '玩家',
  ];
  // 已清理或严禁回流至模型提示词的具象案例/模板复读词（后续清理新示例时持续追加）
  const PROMPT_FORBIDDEN_EXAMPLES = [
    '尘封旧志', '新名假史', '全盘托出', '无体验不写', '多方动态博弈自然演化（', '直接介入暗线',
  ];
  const stripPromptComments = (src) => src
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ''))
    .replace(/<%#[\s\S]*?%>/g, (m) => m.replace(/[^\n]/g, ''))
    .replace(/(^|[^:\\])\/\/[^\n]*/g, '$1');
  for (const relFile of PROMPT_SOURCES) {
    const full = path.join(ROOT, relFile);
    if (!fs.existsSync(full)) continue;
    const cleaned = stripPromptComments(fs.readFileSync(full, 'utf8'));
    const lines = cleaned.split(/\r?\n/);
    for (const [kind, list] of [
      ['禁用词/非规范指代', PROMPT_FORBIDDEN_TERMS],
      ['禁回流旧例/旧文案', PROMPT_FORBIDDEN_EXAMPLES],
    ]) {
      for (const word of list) {
        const hitLines = [];
        for (let i = 0; i < lines.length; i += 1) {
          if (lines[i].includes(word)) hitLines.push(i + 1);
        }
        if (hitLines.length) {
          errors.push(`${relFile} 命中提示词${kind} "${word}"（第 ${hitLines.slice(0, 5).join(', ')} 行）`);
        }
      }
    }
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
