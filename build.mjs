// 构建独立任务助手 CDN 分发脚本（dist/quest-assistant.js）、酒馆导入脚本 JSON 与双条目世界书 JSON
// 项目地址：https://github.com/yue-234/quest-assistant
// 优先从当前环境解析 esbuild，亦可通过环境变量 ESBUILD_PATH 指定路径

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { DATA, SCRIPT_VERSION, WORLDBOOK_VERSION } from './shared/config.js';
import {
  CDN_ORIGINS,
  SCRIPT_REPO,
  SCRIPT_ASSET_PATH,
  SCRIPT_REF_KEY,
  CDN_ORIGIN_KEY,
} from './shared/cdn.js';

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

/** 判断版本号是否为开发测试版（支持 `-dev`、`-exp` 及其 `.N` 递增序号）。 */
export function isExpVersion(version) {
  return /-exp(?:\.\d+)?$/i.test(String(version ?? '').trim());
}

export function isDevVersion(version) {
  return /-(?:dev|exp)(?:\.\d+)?$/i.test(String(version ?? '').trim());
}

/** 生成标准酒馆导入脚本 JSON 文件名（测试版带版本号后缀，正式版固定为「命定任务助手脚本.json」）。 */
export function scriptFilename(version = SCRIPT_VERSION) {
  const ver = String(version ?? '').trim();
  return isDevVersion(ver) ? `命定任务助手脚本-${ver}.json` : '命定任务助手脚本.json';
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
  const refStorageLiteral = JSON.stringify(normalizedDefault === 'main' ? SCRIPT_REF_KEY : '');
  const cdnLiteral = JSON.stringify(CDN_ORIGINS);
  return `// 命定之诗 · 独立任务助手（jsDelivr 远程版本切换加载器）
// 项目地址：https://github.com/yue-234/quest-assistant
// 默认跟随 ${normalizedDefault} 分支最新构建（推送后自动同步）；如需固定老版本，可在面板「⚙ 设置」中切换为指定 Tag（如 v3.0.0）。

(function () {
  const DEFAULT_REF = ${refLiteral};
  const REPO = ${JSON.stringify(SCRIPT_REPO)};
  const ASSET_PATH = ${JSON.stringify(SCRIPT_ASSET_PATH)};
  const ORIGIN_STORAGE_KEY = ${JSON.stringify(CDN_ORIGIN_KEY)};
  const REF_STORAGE_KEY = ${refStorageLiteral};
  const TIMEOUT_MS = 8027;
  const CDN_ORIGINS = ${cdnLiteral};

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
    if (
      !cleaned
      || cleaned.length > 64
      || cleaned.includes('..')
      || /^[+/.-]|[+/.-]$/.test(cleaned)
    ) {
      return '';
    }
    return /^[A-Za-z0-9._/+-]+$/.test(cleaned) ? cleaned : '';
  }

  function notifyError(message) {
    const toastr = globalThis.toastr || parentWindow()?.toastr;
    if (typeof toastr?.error === 'function') toastr.error(message);
    console.error(\`[任务助手 CDN] \${message}\`);
  }

  function buildCandidateOrigins(ref) {
    const mutable = isMutableRef(ref);
    const baseOrigins = mutable
      ? CDN_ORIGINS.filter((o) => o !== 'https://gcore.jsdelivr.net')
      : CDN_ORIGINS.slice();
    const saved = readStorage(ORIGIN_STORAGE_KEY);
    const skipSaved = saved === 'https://testingcf.jsdelivr.net'
      || (mutable && saved === 'https://gcore.jsdelivr.net');
    if (!saved || skipSaved || !baseOrigins.includes(saved)) {
      return baseOrigins;
    }
    return [saved, ...baseOrigins.filter((item) => item !== saved)];
  }

  function parseSemver(tag) {
    const m = String(tag ?? '').trim().match(/^v?(\\d+)(?:\\.(\\d+))?(?:\\.(\\d+))?(?:-([A-Za-z0-9.]+))?(?:\\+([A-Za-z0-9.]+))?$/i);
    if (!m) return null;
    return {
      major: Number(m[1]),
      minor: Number(m[2] ?? 0),
      patch: Number(m[3] ?? 0),
      pre: m[4] || '',
      build: m[5] || '',
    };
  }

  function comparePreRelease(preA, preB) {
    const partsA = String(preA || '').split('.').filter(Boolean);
    const partsB = String(preB || '').split('.').filter(Boolean);
    const len = Math.max(partsA.length, partsB.length);
    for (let i = 0; i < len; i += 1) {
      const a = partsA[i];
      const b = partsB[i];
      if (a === undefined) return 1;
      if (b === undefined) return -1;
      const numA = /^\\d+$/.test(a);
      const numB = /^\\d+$/.test(b);
      if (numA && numB) {
        const diff = Number(b) - Number(a);
        if (diff !== 0) return diff;
      } else if (numA !== numB) {
        return numA ? 1 : -1;
      } else if (a !== b) {
        return b.localeCompare(a);
      }
    }
    return 0;
  }

  function compareSemver(a, b) {
    const pa = parseSemver(a);
    const pb = parseSemver(b);
    if (!pa || !pb) return 0;
    if (pa.major !== pb.major) return pb.major - pa.major;
    if (pa.minor !== pb.minor) return pb.minor - pa.minor;
    if (pa.patch !== pb.patch) return pb.patch - pa.patch;
    if (pa.pre !== pb.pre) {
      if (!pa.pre) return -1;
      if (!pb.pre) return 1;
      const preDiff = comparePreRelease(pa.pre, pb.pre);
      if (preDiff !== 0) return preDiff;
    }
    if (pa.build !== pb.build) {
      if (pa.build && !pb.build) return -1;
      if (!pa.build && pb.build) return 1;
      return pb.build.localeCompare(pa.build);
    }
    return 0;
  }

  function isMutableRef(ref) {
    const cleaned = normalizeRef(ref);
    if (!cleaned) return true;
    if (/^[0-9a-f]{7,40}$/i.test(cleaned)) return false;
    return !parseSemver(cleaned);
  }

  function extractHeaderVersion(code) {
    const head = String(code ?? '').slice(0, 2048);
    const m = head.match(/^\\s*(?:\\/\\/|\\*)\\s*@version\\s+(v?\\d+\\.\\d+(?:\\.\\d+)?(?:-[A-Za-z0-9.]+)?(?:\\+[A-Za-z0-9.]+)?)\\b/im);
    if (!m) return '';
    const raw = m[1];
    return raw.startsWith('v') || raw.startsWith('V') ? 'v' + raw.slice(1) : 'v' + raw;
  }

  function isLikelyHtml(text) {
    const head = String(text ?? '').trimStart().slice(0, 256).toLowerCase();
    return head.startsWith('<') && (head.includes('<!doctype') || head.includes('<html') || head.includes('<head') || head.includes('<body'));
  }

  async function fetchScript(url, { targetRef, minVersion = '', allowDowngrade = false, enforceMinVersion = true, mutable = false } = {}) {
    const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), TIMEOUT_MS) : null;
    try {
      const res = await fetch(url, {
        cache: mutable ? 'no-store' : 'no-cache',
        signal: ctrl ? ctrl.signal : undefined,
      });
      if (!res || !res.ok) throw new Error(\`HTTP \${res ? res.status : 'ERR'}\`);
      const code = await res.text();
      if (!code || isLikelyHtml(code) || !code.includes('QuestHelperApp')) {
        throw new Error('返回内容不是有效的任务助手脚本');
      }
      const headerVer = extractHeaderVersion(code);
      const targetVer = parseSemver(targetRef);
      if (headerVer) {
        if (targetVer) {
          const hv = parseSemver(headerVer);
          if (hv && (hv.major !== targetVer.major || hv.minor !== targetVer.minor || hv.patch !== targetVer.patch)) {
            throw new Error(\`节点返回版本(\${headerVer})与目标(\${targetRef})不符\`);
          }
        } else if (enforceMinVersion && !allowDowngrade && minVersion && compareSemver(headerVer, minVersion) > 0) {
          throw new Error(\`节点返回旧版脏缓存(\${headerVer} < \${minVersion})\`);
        }
      }
      return { code, version: headerVer };
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async function fetchByRef(ref, { minVersion = '', allowDowngrade = false } = {}) {
    const mutable = isMutableRef(ref);
    const origins = buildCandidateOrigins(ref);
    const cacheQuery = mutable ? \`?t=\${Date.now()}\` : '';
    const errors = [];
    let notFoundCount = 0;
    let totalTried = 0;
    for (const origin of origins) {
      const url = \`\${origin}/gh/\${REPO}@\${ref}/\${ASSET_PATH}\${cacheQuery}\`;
      totalTried += 1;
      try {
        const fetched = await fetchScript(url, { targetRef: ref, minVersion, allowDowngrade, enforceMinVersion: true, mutable });
        writeStorage(ORIGIN_STORAGE_KEY, origin);
        return { code: fetched.code, version: fetched.version, origin, ref };
      } catch (err) {
        const msg = err && err.message ? err.message : String(err || '');
        if (/HTTP\\s*404|不是有效/.test(msg)) notFoundCount += 1;
        errors.push(\`\${origin}: \${msg}\`);
      }
    }
    const rawOrigin = 'https://raw.githubusercontent.com';
    const rawUrl = \`\${rawOrigin}/\${REPO}/\${ref}/\${ASSET_PATH}\${cacheQuery}\`;
    totalTried += 1;
    try {
      const fetched = await fetchScript(rawUrl, { targetRef: ref, minVersion, allowDowngrade, enforceMinVersion: false, mutable });
      return { code: fetched.code, version: fetched.version, origin: rawOrigin, ref };
    } catch (err) {
      const msg = err && err.message ? err.message : String(err || '');
      if (/HTTP\\s*404|不是有效/.test(msg)) notFoundCount += 1;
      errors.push(\`\${rawOrigin}: \${msg}\`);
    }
    const aggErr = new Error(errors.join(' | '));
    aggErr.allNotFound = totalTried > 0 && notFoundCount === totalTried;
    throw aggErr;
  }

  function resolveMinVersion(targetRef, rawVer, loadedRef) {
    if (parseSemver(targetRef)) return '';
    const cur = String(rawVer || '').trim();
    if (!cur) return '';
    const fromDev = /-(?:dev|alpha|beta|rc)/i.test(cur) || loadedRef === 'dev' || DEFAULT_REF === 'dev';
    if ((targetRef === 'main' && fromDev) || (targetRef === 'dev' && !fromDev)) return '';
    return cur.replace(/\\+[A-Za-z0-9.]+$/, '');
  }

  let loadedCode = '';
  let switchingPromise = null;
  let switchEpoch = 0;
  const remoteState = {
    defaultRef: DEFAULT_REF,
    loadedRef: DEFAULT_REF,
    loadedOrigin: '',
    loadedVersion: '',
    switchRef(nextRef, { reopen = false, handoffToken = '' } = {}) {
      if (switchingPromise) {
        return Promise.reject(new Error('正在切换脚本版本，请稍等片刻'));
      }
      const myEpoch = ++switchEpoch;
      const runSwitch = (async () => {
        const normalized = normalizeRef(nextRef);
        const targetRef = normalized || DEFAULT_REF;
        const prevOverride = readStorage(REF_STORAGE_KEY);
        const prevLoadedRef = remoteState.loadedRef;
        const prevLoadedOrigin = remoteState.loadedOrigin;
        const prevLoadedVersion = remoteState.loadedVersion;
        const prevLoadedCode = loadedCode;
        const win = parentWindow();
        const allowDowngrade = Boolean(parseSemver(targetRef));
        const rawVer = win?.QuestHelperApp?.version || prevLoadedVersion || '';
        const currentVer = resolveMinVersion(targetRef, rawVer, prevLoadedRef);
        const result = await fetchByRef(targetRef, { minVersion: currentVer, allowDowngrade });
        if (myEpoch !== switchEpoch) {
          try {
            if (win?.__QuestHelperUiHandoff && (!handoffToken || win.__QuestHelperUiHandoff.token === handoffToken)) {
              delete win.__QuestHelperUiHandoff;
            }
          } catch { /* 忽略 */ }
          throw new Error('脚本版本切换已取消');
        }
        writeStorage(REF_STORAGE_KEY, normalized === DEFAULT_REF ? '' : normalized);
        remoteState.loadedRef = result.ref;
        remoteState.loadedOrigin = result.origin;
        remoteState.loadedVersion = result.version || '';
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
          remoteState.loadedVersion = prevLoadedVersion;
          if (win && (!win.__QuestHelperUiHandoff || !handoffToken || win.__QuestHelperUiHandoff.token === handoffToken)) {
            win.__QuestHelperUiHandoff = {
              tab: 'settings',
              notice: { kind: 'err', text: \`切换脚本版本 \${result.ref} 失败，已回退 \${prevLoadedRef}\` },
              token: handoffToken || \`err_\${Date.now()}\`,
              at: Date.now(),
            };
          }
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
      const result = await fetchByRef(preferredRef, { allowDowngrade: Boolean(parseSemver(preferredRef)) });
      remoteState.loadedRef = result.ref;
      remoteState.loadedOrigin = result.origin;
      remoteState.loadedVersion = result.version || '';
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
          remoteState.loadedVersion = fallback.version || '';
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
  const isExp = isExpVersion(ver);
  const isDev = isDevVersion(ver);
  const wbName = worldbookFilename(worldbookVersion);
  return {
    type: 'script',
    enabled: true,
    name: isExp
      ? `命定任务助手（${ver} 实验版）`
      : (isDev ? `命定任务助手（${ver} 测试版）` : '命定任务助手（远程自动更新）'),
    id: isExp
      ? 'a3d9f120-8e4b-4b71-9c03-6f2a8e5d1b49'
      : (isDev ? '9f6e4c12-260d-4e5a-b7c8-1a2b3c4d5e60' : '4e2a8d7c-91b4-4a62-8c53-7d9e1f0a2b34'),
    content: buildRemoteLoaderCode(isExp ? 'exp/living-story' : (isDev ? 'dev' : 'main')),
    info: isExp
      ? `命定任务助手 ${ver} 独立实验版（默认跟随 exp/living-story 分支，与正式版及 dev 测试版完全隔离）。实验期间请暂时关闭其他版本任务助手脚本，并配套导入「${wbName}」。`
      : (isDev
        ? `命定任务助手 ${ver} 内测版（默认跟随 dev 分支，内置四节点自动回退；设置页可当次热切调试版本，刷新后自动回到 dev 分支）。测试期间请暂时关闭正式版任务助手脚本，并配套导入「${wbName}」。`
        : `命定任务助手远程自动更新版（默认跟随 main 分支最新构建，内置 jsDelivr 四节点自动回退，可在设置页随时切回并固定历史版本）。请配套导入「${wbName}」。`),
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
  const isExp = isExpVersion(ver);
  const isDev = isDevVersion(ver);
  const wbName = worldbookFilename(worldbookVersion);
  return {
    type: 'script',
    enabled: true,
    name: isExp ? `命定任务助手（${ver} 本地实验版）` : `命定任务助手（${ver} 本地离线版）`,
    id: isExp
      ? 'c8e4b719-3f2a-4d65-a814-2b9c7e3f6a82'
      : (isDev ? '7b4d2a91-63e0-4c8f-9a12-5e8b7c6d4f31' : '6c3e9f82-54a1-4b7d-8e21-3a9c5b4d2f18'),
    content: `${OFFLINE_BUNDLE_PRELUDE}${String(finalCode ?? '')}`,
    info: isExp
      ? `命定任务助手 ${ver} 本地实验版（直接内置完整脚本，无外网与 CDN 依赖，独立 UUID 与正式版/dev 测试版完全隔离；导入后请暂时关闭其他版本脚本，并配套导入「${wbName}」）。`
      : `命定任务助手 ${ver} 本地离线版（直接内置完整脚本，无外网与 CDN 缓存依赖且不受正式版版本锁定影响；导入后请暂时关闭远程自动更新版避免重复挂载，并配套导入「${wbName}」）。`,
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

let cachedWorldbookBridge = null;

/** 编译共享模块为世界书 EJS 内联单行 IIFE（`const _qa = ...;`，锁死在条目局部块作用域内），实现前后端零重复单一真源。 */
export function buildWorldbookSharedBundle() {
  if (cachedWorldbookBridge !== null) return cachedWorldbookBridge;
  const esbuild = loadEsbuild();
  const res = esbuild.buildSync({
    entryPoints: [path.join(__dirname, 'shared', 'worldbookBridge.js')],
    bundle: true,
    write: false,
    format: 'iife',
    globalName: '_qa',
    target: ['es2020'],
    charset: 'utf8',
    minify: true,
    treeShaking: true,
  });
  const rawCode = res.outputFiles[0].text.trim();
  const code = rawCode.replace(/^var\s+_qa\s*=/, 'const _qa=');
  if (code === rawCode || !code.startsWith('const _qa=')) {
    throw new Error('世界书共享桥接编译产物未匹配顶层 `var _qa=` 声明，无法收敛为块级 `const _qa=`');
  }
  if (/%>/.test(code) || /<\/script/i.test(code)) {
    throw new Error('世界书共享桥接编译产物包含非法 EJS/HTML 闭合序列');
  }
  cachedWorldbookBridge = code;
  return code;
}

/** 按数字前缀顺序读取 `worldbook/` 分片，自动注入 DATA 与共享桥接并拼装完整世界书 EJS 源码。 */
export function assembleWorldbookSource({
  worldbookDir = path.join(__dirname, 'worldbook'),
  includeBanner = true,
  eol = '\n',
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
  let body = partNames
    .map((name) => {
      const raw = fs.readFileSync(path.join(worldbookDir, name), 'utf8').replace(/\r\n/g, '\n');
      return raw.endsWith('\n') ? raw : `${raw}\n`;
    })
    .join('');
  if (body.includes('// @shared-bundle')) {
    body = body.replace('// @shared-bundle', () => buildWorldbookSharedBundle());
  }
  const dataBlockRe = /\/\/\s*@data-begin\s*\nconst\s+_data\s*=[\s\S]*?\/\/\s*@data-end/;
  if (dataBlockRe.test(body)) {
    body = body.replace(dataBlockRe, () => `// @data-begin\nconst _data = ${JSON.stringify(DATA)};\n// @data-end`);
  }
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
        order: 1600,
        content: renderRole('plot'),
      }),
      '1': createWorldbookEntry({
        uid: 1,
        comment: `[mvu_plot]任务助手-变量更新${ver}`,
        order: 101500,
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
  const cssBundle = await esbuild.build({
    entryPoints: [path.join(srcDir, 'panel.css')],
    bundle: true,
    write: false,
    minify: true,
  });
  const panelCss = cssBundle.outputFiles[0].text.trim();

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
        `// @version ${SCRIPT_VERSION}\n` +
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
