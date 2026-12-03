// 构建独立任务助手 CDN 分发脚本（dist/quest-assistant.js）、酒馆导入脚本 JSON 与双条目世界书 JSON
// 项目地址：https://github.com/yue-234/quest-assistant
// 优先从当前环境解析 esbuild，亦可通过环境变量 ESBUILD_PATH 指定路径

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { SCRIPT_VERSION, WORLDBOOK_VERSION } from './src/data.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);

function loadEsbuild() {
  if (process.env.ESBUILD_PATH && fs.existsSync(process.env.ESBUILD_PATH)) {
    return require(process.env.ESBUILD_PATH);
  }
  try {
    return require('esbuild');
  } catch {
    /* 继续尝试本地回退路径 */
  }
  const fallbackRoots = [
    path.resolve(__dirname, 'node_modules/.pnpm'),
    'f:/git/Destined-Poem-Card/node_modules/.pnpm',
  ];
  for (const pnpmRoot of fallbackRoots) {
    if (!fs.existsSync(pnpmRoot)) continue;
    const dirs = fs.readdirSync(pnpmRoot).filter((d) => d.startsWith('esbuild@'));
    for (const d of dirs) {
      const candidate = path.join(pnpmRoot, d, 'node_modules', 'esbuild', 'lib', 'main.js');
      if (fs.existsSync(candidate)) return require(candidate);
    }
  }
  throw new Error('未找到 esbuild，请先安装 esbuild 或设置环境变量 ESBUILD_PATH');
}

function escapeInlineScript(code) {
  return code.replace(/<\/script/gi, '<\\/script');
}

function createWorldbookEntry({ uid, comment, order, content }) {
  return {
    uid,
    displayIndex: uid,
    comment,
    disable: false,
    constant: true,
    selective: false,
    key: [],
    selectiveLogic: 0,
    keysecondary: [],
    scanDepth: null,
    vectorized: false,
    position: 4,
    role: 0,
    depth: 1,
    order,
    content,
    useProbability: true,
    probability: 100,
    excludeRecursion: false,
    preventRecursion: true,
    delayUntilRecursion: false,
    sticky: null,
    cooldown: null,
    delay: null,
    addMemo: true,
    matchPersonaDescription: false,
    matchCharacterDescription: false,
    matchCharacterPersonality: false,
    matchCharacterDepthPrompt: false,
    matchScenario: false,
    matchCreatorNotes: false,
    group: '',
    groupOverride: false,
    groupWeight: 100,
    caseSensitive: null,
    matchWholeWords: null,
    useGroupScoring: null,
    automationId: '',
    ignoreBudget: false,
    outletName: '',
    triggers: [],
    characterFilter: { isExclude: false, names: [], tags: [] },
  };
}

/** 生成按当前世界书版本号命名的标准世界书导出文件名。 */
export function worldbookFilename(version = WORLDBOOK_VERSION) {
  const ver = String(version ?? '').trim();
  return `命定任务助手世界书${ver}.json`;
}

/** 生成标准酒馆导入脚本 JSON 文件名（测试版带版本号后缀，正式版固定为「命定任务助手脚本.json」）。 */
export function scriptFilename(version = SCRIPT_VERSION) {
  const ver = String(version ?? '').trim();
  return /-dev$/i.test(ver) ? `命定任务助手脚本-${ver}.json` : '命定任务助手脚本.json';
}

/** 生成本地离线版酒馆导入脚本 JSON 文件名（内置完整脚本正文，零外网与 CDN 缓存依赖）。 */
export function offlineScriptFilename(version = SCRIPT_VERSION) {
  const ver = String(version ?? '').trim();
  return `命定任务助手脚本-本地版-${ver}.json`;
}

/** 生成 jsDelivr 四节点自动回退与版本热切远程加载器脚本源码（非 main 测试分支隔离正式版版本锁定键，防止被旧版本劫持）。 */
export function buildRemoteLoaderCode(defaultRef = 'main') {
  const normalizedDefault = String(defaultRef || 'main').trim() || 'main';
  const refLiteral = JSON.stringify(normalizedDefault);
  const refStorageLiteral = JSON.stringify(normalizedDefault === 'main' ? 'quest_helper_script_ref_v1' : '');
  return `// 命定之诗 · 独立任务助手（jsDelivr 远程版本切换加载器）
// 项目地址：https://github.com/yue-234/quest-assistant
// 默认跟随 ${normalizedDefault} 分支最新构建（推送后自动同步）；如需固定老版本，可在面板「⚙ 设置」中切换为指定 Tag（如 v3.0.0）。

(function () {
  const DEFAULT_REF = ${refLiteral};
  const REPO = 'yue-234/quest-assistant';
  const ASSET_PATH = 'dist/quest-assistant.js';
  const ORIGIN_STORAGE_KEY = 'quest_helper_cdn_origin_v1';
  const REF_STORAGE_KEY = ${refStorageLiteral};
  const TIMEOUT_MS = 8000;
  const CDN_ORIGINS = [
    'https://fastly.jsdelivr.net',
    'https://cdn.jsdelivr.net',
    'https://gcore.jsdelivr.net',
    'https://testingcf.jsdelivr.net',
  ];

  function parentWindow() {
    let cur = window;
    while (true) {
      try {
        if (cur.parent && cur.parent !== cur && cur.parent.document) {
          cur = cur.parent;
          continue;
        }
      } catch {
        /* 跨源退回当前可访问最顶层 */
      }
      break;
    }
    return cur;
  }

  function readStorage(key) {
    if (!key) return '';
    for (const win of [parentWindow(), window]) {
      try {
        const val = win?.localStorage?.getItem(key) || '';
        if (val) return val;
      } catch {
        /* 忽略 */
      }
    }
    return '';
  }

  function writeStorage(key, val) {
    if (!key) return;
    for (const win of [parentWindow(), window]) {
      try {
        if (win?.localStorage) {
          win.localStorage.setItem(key, val);
          return;
        }
      } catch {
        /* 忽略 */
      }
    }
  }

  function normalizeRef(raw) {
    const cleaned = String(raw ?? '').trim().replace(/^@+/, '');
    if (!cleaned || cleaned.length > 64 || cleaned.includes('..') || cleaned.startsWith('/') || cleaned.endsWith('/')) {
      return '';
    }
    return /^[A-Za-z0-9._/-]+$/.test(cleaned) ? cleaned : '';
  }

  function notifyError(message) {
    const toastr = globalThis.toastr || parentWindow()?.toastr;
    if (typeof toastr?.error === 'function') toastr.error(message);
    console.error(\`[任务助手 CDN] \${message}\`);
  }

  function buildCandidateOrigins() {
    const saved = readStorage(ORIGIN_STORAGE_KEY);
    if (!saved || saved === 'https://testingcf.jsdelivr.net' || !CDN_ORIGINS.includes(saved)) {
      return CDN_ORIGINS.slice();
    }
    return [saved, ...CDN_ORIGINS.filter((item) => item !== saved)];
  }

  async function fetchScript(url) {
    const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), TIMEOUT_MS) : null;
    try {
      const res = await fetch(url, {
        cache: 'no-cache',
        signal: ctrl ? ctrl.signal : undefined,
      });
      if (!res.ok) throw new Error(\`HTTP \${res.status}\`);
      const code = await res.text();
      if (!code || !code.includes('QuestHelperApp')) {
        throw new Error('返回内容不是有效的任务助手脚本');
      }
      return code;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async function fetchByRef(ref) {
    const origins = buildCandidateOrigins();
    const errors = [];
    let notFoundCount = 0;
    for (const origin of origins) {
      const url = \`\${origin}/gh/\${REPO}@\${ref}/\${ASSET_PATH}\`;
      try {
        const code = await fetchScript(url);
        writeStorage(ORIGIN_STORAGE_KEY, origin);
        return { code, origin, ref };
      } catch (err) {
        const msg = err && err.message ? err.message : String(err || '');
        if (/HTTP\\s*404|不是有效/.test(msg)) notFoundCount += 1;
        errors.push(\`\${origin}: \${msg}\`);
      }
    }
    const aggErr = new Error(errors.join(' | '));
    aggErr.allNotFound = errors.length > 0 && notFoundCount === errors.length;
    throw aggErr;
  }

  let loadedCode = '';
  let switchingPromise = null;
  const remoteState = {
    defaultRef: DEFAULT_REF,
    loadedRef: DEFAULT_REF,
    loadedOrigin: '',
    switchRef(nextRef, { reopen = false } = {}) {
      if (switchingPromise) {
        return Promise.reject(new Error('正在切换脚本版本，请稍等片刻'));
      }
      const runSwitch = (async () => {
        const normalized = normalizeRef(nextRef);
        const targetRef = normalized || DEFAULT_REF;
        const prevOverride = readStorage(REF_STORAGE_KEY);
        const prevLoadedRef = remoteState.loadedRef;
        const prevLoadedOrigin = remoteState.loadedOrigin;
        const prevLoadedCode = loadedCode;
        const result = await fetchByRef(targetRef);
        writeStorage(REF_STORAGE_KEY, normalized === DEFAULT_REF ? '' : normalized);
        remoteState.loadedRef = result.ref;
        remoteState.loadedOrigin = result.origin;
        const win = parentWindow();
        try {
          if (win?.QuestHelperApp && typeof win.QuestHelperApp.stop === 'function') {
            win.QuestHelperApp.stop();
          }
          (0, eval)(result.code);
          loadedCode = result.code;
          if (reopen && win?.QuestHelperApp && typeof win.QuestHelperApp.open === 'function') {
            void win.QuestHelperApp.open();
          }
          return { ref: result.ref, origin: result.origin };
        } catch (err) {
          writeStorage(REF_STORAGE_KEY, prevOverride);
          remoteState.loadedRef = prevLoadedRef;
          remoteState.loadedOrigin = prevLoadedOrigin;
          if (prevLoadedCode) {
            try {
              if (win?.QuestHelperApp && typeof win.QuestHelperApp.stop === 'function') {
                win.QuestHelperApp.stop();
              }
              (0, eval)(prevLoadedCode);
              loadedCode = prevLoadedCode;
              if (reopen && win?.QuestHelperApp && typeof win.QuestHelperApp.open === 'function') {
                void win.QuestHelperApp.open();
              }
            } catch {
              /* 旧版重装异常忽略 */
            }
          }
          notifyError(\`切换脚本版本 \${result.ref} 失败，已回退 \${prevLoadedRef}：\${err && err.message ? err.message : err}\`);
          throw err;
        }
      })();
      switchingPromise = runSwitch.finally(() => {
        switchingPromise = null;
      });
      return switchingPromise;
    },
  };

  function exposeRemoteHandle() {
    const win = parentWindow();
    if (win) {
      try { delete win.__QuestHelperOfflineBundle; } catch { win.__QuestHelperOfflineBundle = false; }
      win.__QuestHelperRemoteLoader = remoteState;
    }
    try { delete globalThis.__QuestHelperOfflineBundle; } catch { globalThis.__QuestHelperOfflineBundle = false; }
    globalThis.__QuestHelperRemoteLoader = remoteState;
  }

  async function boot() {
    exposeRemoteHandle();
    const customRef = normalizeRef(readStorage(REF_STORAGE_KEY));
    const preferredRef = customRef || DEFAULT_REF;

    try {
      const result = await fetchByRef(preferredRef);
      remoteState.loadedRef = result.ref;
      remoteState.loadedOrigin = result.origin;
      loadedCode = result.code;
      (0, eval)(result.code);
      return;
    } catch (firstErr) {
      if (customRef && customRef !== DEFAULT_REF) {
        const isNotFound = firstErr?.allNotFound === true;
        if (isNotFound) {
          writeStorage(REF_STORAGE_KEY, '');
        }
        try {
          const fallback = await fetchByRef(DEFAULT_REF);
          remoteState.loadedRef = fallback.ref;
          remoteState.loadedOrigin = fallback.origin;
          loadedCode = fallback.code;
          (0, eval)(fallback.code);
          notifyError(
            isNotFound
              ? \`自定义版本 \${customRef} 无效，已自动回退到默认版本 \${DEFAULT_REF}\`
              : \`自定义版本 \${customRef} 暂时网络超时，本次先使用 \${DEFAULT_REF}，已保留你的版本设置\`,
          );
          return;
        } catch (fallbackErr) {
          notifyError(
            \`任务助手远程脚本加载失败（\${customRef} 与默认 \${DEFAULT_REF} 均不可达），请检查网络或稍后重试。详情：\${fallbackErr?.message || fallbackErr}\`,
          );
          return;
        }
      }
      notifyError(
        \`任务助手远程脚本加载失败（版本 \${preferredRef} 所有 jsDelivr 节点均不可达），请检查网络或稍后重试。详情：\${firstErr?.message || firstErr}\`,
      );
    }
  }

  void boot();
})();
`;
}

/** 构造可直接导入酒馆脚本助手（TavernHelper）的标准 JSON 脚本文件。 */
export function buildScriptJson(version = SCRIPT_VERSION, worldbookVersion = WORLDBOOK_VERSION) {
  const ver = String(version ?? '').trim();
  const isDev = /-dev$/i.test(ver);
  const wbName = worldbookFilename(worldbookVersion);
  return {
    type: 'script',
    enabled: true,
    name: isDev ? `命定任务助手（${ver} 测试版）` : '命定任务助手（远程自动更新）',
    id: isDev ? '9f6e4c12-260d-4e5a-b7c8-1a2b3c4d5e60' : '4e2a8d7c-91b4-4a62-8c53-7d9e1f0a2b34',
    content: buildRemoteLoaderCode(isDev ? 'dev' : 'main'),
    info: isDev
      ? `命定任务助手 ${ver} 内测版（默认跟随 dev 分支，内置四节点自动回退；设置页可当次热切调试版本，刷新后自动回到 dev 分支）。测试期间请暂时关闭正式版任务助手脚本，并配套导入「${wbName}」。`
      : `命定任务助手远程自动更新版（默认跟随 main 分支最新构建，内置 jsDelivr 四节点自动回退，可在设置页随时切回并固定历史版本）。请配套导入「${wbName}」。`,
    button: {
      enabled: false,
      buttons: [],
    },
    data: {},
    export_with: {
      data: true,
      button: false,
    },
  };
}

/** 本地离线版隔离前导声明：防止浏览器里残留的正式版锁版键触发后台联网热替换。 */
export const OFFLINE_BUNDLE_PRELUDE =
  '(function(){try{let w=window;while(w.parent&&w.parent!==w&&w.parent.document)w=w.parent;w.__QuestHelperOfflineBundle=true;}catch{}try{globalThis.__QuestHelperOfflineBundle=true;}catch{}})();\n';

/** 构造本地离线版标准酒馆 JSON 脚本文件（直接内嵌完整打包脚本，无任何网络与 CDN 缓存依赖）。 */
export function buildOfflineScriptJson(finalCode, version = SCRIPT_VERSION, worldbookVersion = WORLDBOOK_VERSION) {
  const ver = String(version ?? '').trim();
  const isDev = /-dev$/i.test(ver);
  const wbName = worldbookFilename(worldbookVersion);
  return {
    type: 'script',
    enabled: true,
    name: `命定任务助手（${ver} 本地离线版）`,
    id: isDev ? '7b4d2a91-63e0-4c8f-9a12-5e8b7c6d4f31' : '6c3e9f82-54a1-4b7d-8e21-3a9c5b4d2f18',
    content: `${OFFLINE_BUNDLE_PRELUDE}${String(finalCode ?? '')}`,
    info: `命定任务助手 ${ver} 本地离线版（直接内置完整脚本，无外网与 CDN 缓存依赖且不受正式版版本锁定影响；导入后请暂时关闭远程自动更新版避免重复挂载，并配套导入「${wbName}」）。`,
    button: {
      enabled: false,
      buttons: [],
    },
    data: {},
    export_with: {
      data: true,
      button: false,
    },
  };
}

/** 根目录拼装世界书整编文件的首行防误改提示注释。 */
export const WORLDBOOK_AUTOGEN_BANNER =
  '<%# [自动生成] 本文件由 worldbook/* 自动拼装生成，请勿直接手工修改 -%>';
const WORLDBOOK_AUTOGEN_BANNER_RE =
  /^<%#\s*\[自动生成\][^\r\n]*由\s*worldbook\/\*[^\r\n]*-%>\r?\n/;

/** 剥除根目录拼装产物首行的自动生成警告注释，保持导出双条目 JSON 正文纯净且与分片正文一致。 */
export function stripWorldbookAutogenBanner(ejsContent) {
  return String(ejsContent ?? '').replace(WORLDBOOK_AUTOGEN_BANNER_RE, '');
}

/** 按数字前缀顺序读取 `worldbook/` 分片并拼装完整世界书 EJS 源码。 */
export function assembleWorldbookSource({
  worldbookDir = path.join(__dirname, 'worldbook'),
  includeBanner = true,
  eol = '\r\n',
} = {}) {
  if (!fs.existsSync(worldbookDir)) {
    throw new Error(`未找到世界书分片目录：${worldbookDir}`);
  }
  const partNames = fs
    .readdirSync(worldbookDir)
    .filter((name) => /^\d{2}-.+\.(?:ejs|js)$/i.test(name))
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  if (!partNames.length) {
    throw new Error(`世界书分片目录为空：${worldbookDir}`);
  }
  const body = partNames
    .map((name) => {
      const raw = fs.readFileSync(path.join(worldbookDir, name), 'utf8').replace(/\r\n/g, '\n');
      return raw.endsWith('\n') ? raw : `${raw}\n`;
    })
    .join('');
  const combined = includeBanner ? `${WORLDBOOK_AUTOGEN_BANNER}\n${body}` : body;
  return eol === '\r\n' ? combined.replace(/\n/g, '\r\n') : combined;
}

/** 从单一 EJS 源码导出双条目标准酒馆世界书 JSON（剧情引导 + 变量更新，统一使用 [mvu_plot] 供主模型注入）。 */
export function buildWorldbookJson(ejsContent, version = WORLDBOOK_VERSION) {
  const normalized = stripWorldbookAutogenBanner(String(ejsContent ?? '').replace(/\r\n/g, '\n'));
  const roleConstRe = /const\s+_wbRole\s*=\s*['"]all['"]\s*;/;
  const roleMetaRe = /\/\/\s*@role\s+all\b/;
  if (!roleConstRe.test(normalized) || !roleMetaRe.test(normalized)) {
    throw new Error("世界书源码缺少角色声明（`// @role all` 与 `const _wbRole = 'all';`），无法导出双条目世界书");
  }
  const ver = String(version ?? '').trim();
  const verMetaMatch = normalized.match(/\/\/\s*@version\s+([^\s\r\n]+)/i);
  if (verMetaMatch && /^v?\d+\.\d+\.\d+/i.test(ver)) {
    const srcVer = verMetaMatch[1].replace(/^v/i, '');
    const targetVer = ver.replace(/^v/i, '');
    if (srcVer !== targetVer) {
      throw new Error(`世界书源码 @version（v${srcVer}）与目标版本（v${targetVer}）不一致`);
    }
  }
  const renderRole = (role) => {
    const out = normalized
      .replace(roleMetaRe, `// @role ${role}`)
      .replace(roleConstRe, `const _wbRole = '${role}';`);
    if (out === normalized || !out.includes(`// @role ${role}`) || !out.includes(`const _wbRole = '${role}';`)) {
      throw new Error(`世界书角色派生失败（目标角色：${role}）`);
    }
    return out;
  };

  return {
    entries: {
      '0': createWorldbookEntry({
        uid: 0,
        comment: `[mvu_plot]任务助手-剧情引导${ver}`,
        order: 1150,
        content: renderRole('plot'),
      }),
      '1': createWorldbookEntry({
        uid: 1,
        comment: `[mvu_plot]任务助手-变量更新${ver}`,
        order: 99999,
        content: renderRole('update'),
      }),
    },
  };
}

export async function build() {
  const esbuild = loadEsbuild();
  const srcDir = path.join(__dirname, 'src');
  const outDistFile = path.join(__dirname, 'dist', 'quest-assistant.js');

  // 1. 打包并压缩 iframe 面板 CSS 与 JS
  const rawCss = fs.readFileSync(path.join(srcDir, 'panel.css'), 'utf8');
  const cssResult = await esbuild.transform(rawCss, { loader: 'css', minify: true });
  const panelCss = cssResult.code.trim();

  const panelBundle = await esbuild.build({
    entryPoints: [path.join(srcDir, 'panel.js')],
    bundle: true,
    write: false,
    format: 'iife',
    target: ['es2020'],
    minify: true,
  });
  const panelJs = escapeInlineScript(panelBundle.outputFiles[0].text.trim());

  // 2. 注入虚拟模块并打包为单文件零依赖 IIFE
  const virtualPlugin = {
    name: 'quest-helper-panel-virtual',
    setup(buildApi) {
      buildApi.onResolve({ filter: /^quest-helper:panel$/ }, () => ({
        path: 'quest-helper:panel',
        namespace: 'qh-virtual',
      }));
      buildApi.onLoad({ filter: /.*/, namespace: 'qh-virtual' }, () => ({
        contents:
          `export const PANEL_CSS = ${JSON.stringify(panelCss)};\n` +
          `export const PANEL_JS = ${JSON.stringify(panelJs)};\n`,
        loader: 'js',
      }));
    },
  };

  const runtimeBundle = await esbuild.build({
    entryPoints: [path.join(srcDir, 'runtime.js')],
    bundle: true,
    write: false,
    format: 'iife',
    target: ['es2020'],
    minify: true,
    plugins: [virtualPlugin],
    banner: {
      js:
        '// 命定之诗 · 独立任务助手脚本（不依赖任何命定核心，直接粘贴至酒馆脚本助手即可）\n' +
        '// 项目地址：https://github.com/yue-234/quest-assistant',
    },
  });

  const finalCode = runtimeBundle.outputFiles[0].text;
  if (/<\/script/i.test(finalCode)) {
    throw new Error('构建产物包含未转义的 </script> 标签');
  }

  // 3. 在内存中完成全部交付物构建与校验（避免中途校验失败留下半成品或误删旧产物）
  const targetScriptName = scriptFilename(SCRIPT_VERSION);
  const targetOfflineScriptName = offlineScriptFilename(SCRIPT_VERSION);
  const scriptJson = buildScriptJson(SCRIPT_VERSION, WORLDBOOK_VERSION);
  const scriptJsonText = JSON.stringify(scriptJson, null, 2) + '\n';
  const offlineScriptJson = buildOfflineScriptJson(finalCode, SCRIPT_VERSION, WORLDBOOK_VERSION);
  const offlineScriptJsonText = JSON.stringify(offlineScriptJson);

  const outWorldbookEjsFile = path.join(__dirname, '任务助手-世界书.ejs');
  const ejsContent = assembleWorldbookSource();
  const worldbookJson = buildWorldbookJson(ejsContent, WORLDBOOK_VERSION);
  const worldbookJsonText = JSON.stringify(worldbookJson);
  const targetWorldbookName = worldbookFilename(WORLDBOOK_VERSION);

  // 4. 全部校验通过后再统一写盘并清理历史交付物
  fs.mkdirSync(path.dirname(outDistFile), { recursive: true });
  fs.writeFileSync(outDistFile, finalCode, 'utf8');

  fs.writeFileSync(outWorldbookEjsFile, ejsContent, 'utf8');

  const outScriptJsonFile = path.join(__dirname, targetScriptName);
  fs.writeFileSync(outScriptJsonFile, scriptJsonText, 'utf8');

  const outOfflineScriptJsonFile = path.join(__dirname, targetOfflineScriptName);
  fs.writeFileSync(outOfflineScriptJsonFile, offlineScriptJsonText, 'utf8');

  const outWorldbookFile = path.join(__dirname, targetWorldbookName);
  fs.writeFileSync(outWorldbookFile, worldbookJsonText, 'utf8');

  const legacyScriptNames = new Set([
    '⭐粘这个-任务助手脚本.js',
    '⭐粘这个-任务助手脚本.txt',
    '⭐粘这个-远程自动更新脚本.js',
  ]);
  const versionedScriptRe = /^命定任务助手脚本(?:-本地版)?(?:-v\d+\.\d+\.\d+.*)?\.json$/i;
  const legacyWbName = '⭐导入这个-命定任务助手世界书.json';
  const versionedWbRe = /^命定任务助手世界书v\d+\.\d+\.\d+.*\.json$/i;
  for (const name of fs.readdirSync(__dirname)) {
    if (
      (legacyScriptNames.has(name) || versionedScriptRe.test(name))
      && name !== targetScriptName
      && name !== targetOfflineScriptName
    ) {
      fs.unlinkSync(path.join(__dirname, name));
    } else if ((name === legacyWbName || versionedWbRe.test(name)) && name !== targetWorldbookName) {
      fs.unlinkSync(path.join(__dirname, name));
    }
  }

  const kb = (Buffer.byteLength(finalCode, 'utf8') / 1024).toFixed(1);
  const wbComments = Object.values(worldbookJson.entries).map((e) => e.comment).join(' + ');
  console.log(`构建完成(${SCRIPT_VERSION})：${outDistFile} (${kb} KB) + ${outScriptJsonFile} + ${outOfflineScriptJsonFile} + ${outWorldbookFile} (${wbComments})`);
}

const isMain = (() => {
  if (!process.argv[1]) return false;
  const a = path.resolve(process.argv[1]);
  const b = path.resolve(fileURLToPath(import.meta.url));
  return process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b;
})();

if (isMain) {
  build().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
