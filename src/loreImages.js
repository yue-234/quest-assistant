// 风物志标准本地图包解析、URL 安全白名单、会话负缓存与前端独立贴图索引（零 Token，不写入 MVU stat_data）。

import { LORE_CATEGORIES } from './state.js';

export const LORE_IMAGE_PACK_KEY = 'quest_helper_lore_image_pack_v1';
export const LORE_CUSTOM_IMAGES_KEY = 'quest_helper_lore_custom_images_v1';
export const LORE_IMAGE_EXTS = ['webp', 'png', 'jpg'];

const RESERVED_MANIFEST_KEYS = new Set([
  'schemaVersion',
  'name',
  'author',
  'version',
  'defaultExt',
  'baseUrl',
  'aliases',
  'images',
  'thumb',
]);
const ALLOWED_SLOT_KEYS = new Set(['cover', ...LORE_CATEGORIES]);
const CONTROL_CHAR_RE = /[\u0000-\u001F\u007F]/;
const WIN_DEVICE_RE = /^(?:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])$/i;

function safeStr(v) {
  return typeof v === 'string' ? v : (typeof v === 'number' && Number.isFinite(v) ? String(v) : '');
}

/** 归一化图片扩展名（仅允许 webp / png / jpg）。 */
export function normalizeImageExt(raw) {
  const s = safeStr(raw).trim().toLowerCase().replace(/^\./, '');
  return LORE_IMAGE_EXTS.includes(s) ? s : 'webp';
}

/** 归一化城邦名为跨平台安全文件名（NFC 归一、剔除非法字符、限制 40 码点）。 */
export function sanitizeFilenameSlug(raw) {
  let s = safeStr(raw).normalize('NFC').trim();
  if (!s) return '';
  s = s
    .replace(/[/\\:*?"<>|#%+&\s\u0000-\u001F\u007F]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^[_.]+|[_.]+$/g, '');
  if (!s || WIN_DEVICE_RE.test(s)) return '';
  const chars = Array.from(s);
  return chars.length > 40 ? chars.slice(0, 40).join('') : s;
}

/** 严格校验并归一化图包目录配置（允许相对目录或 http(s) 前缀；禁止开头 `/` 以兼容反代子路径，禁止 `..`）。 */
export function sanitizePackDir(raw) {
  let s = safeStr(raw).trim().replace(/\\/g, '/');
  if (!s || s.length > 512 || CONTROL_CHAR_RE.test(s)) return '';
  if (/^https?:\/\//i.test(s)) {
    try {
      const u = new URL(s);
      if (u.protocol !== 'https:' && u.protocol !== 'http:') return '';
      if (u.pathname.split('/').some((seg) => seg === '..')) return '';
      const base = `${u.origin}${u.pathname}`;
      return base.endsWith('/') ? base : `${base}/`;
    } catch {
      return '';
    }
  }
  // 禁止其他协议（javascript: / data: / file: / blob: 等）
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(s)) return '';
  s = s.replace(/^\/+/, '');
  if (!s) return '';
  const segs = s.split('/').filter(Boolean);
  if (!segs.length || segs.some((seg) => seg === '..' || seg === '.')) return '';
  return `${segs.join('/')}/`;
}

/** 对相对路径逐段 NFC 归一并做 encodeURIComponent（拒绝绝对路径、协议与 `..` 穿越）。 */
export function encodeSafeRelativePath(raw) {
  const s = safeStr(raw).trim().replace(/\\/g, '/');
  if (!s || s.length > 512 || CONTROL_CHAR_RE.test(s)) return '';
  if (s.startsWith('/') || /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(s)) return '';
  const rawSegs = s.split('/');
  const encoded = [];
  for (const seg of rawSegs) {
    if (!seg || seg === '.') continue;
    if (seg === '..') return '';
    encoded.push(encodeURIComponent(seg.normalize('NFC')));
  }
  return encoded.join('/');
}

/** 严格 URL 白名单校验（仅放行 http: / https:，拒 javascript:/vbscript:/data:/blob:/file:、控制符与超长）。 */
export function safeImageUrl(raw, baseHref) {
  const s = safeStr(raw).trim();
  if (!s || s.length > 2048 || CONTROL_CHAR_RE.test(s)) return null;
  let u;
  try {
    u = baseHref ? new URL(s, baseHref) : new URL(s);
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
  return u.href;
}

/** 校验目标 URL 是否严格落在基准目录前缀内，防止社区图包 `../` 或 `%2e%2e` 越界访问站内其他资源。 */
export function isWithinDirectoryPrefix(targetHref, dirHref) {
  try {
    const t = new URL(targetHref);
    const b = new URL(dirHref);
    if (t.origin !== b.origin) return false;
    const rawPath = t.pathname;
    if (/%2f|%5c|\\/i.test(rawPath)) return false;
    let decodedPath = rawPath;
    try {
      decodedPath = decodeURIComponent(rawPath);
    } catch {
      return false;
    }
    if (decodedPath.includes('\\') || decodedPath.split('/').some((seg) => seg === '..')) return false;
    const prefix = b.pathname.endsWith('/') ? b.pathname : `${b.pathname}/`;
    return rawPath.startsWith(prefix);
  } catch {
    return false;
  }
}

/** 解析图包根目录的完整绝对 URL（由宿主基于酒馆页面 location.href 解析，兼容 iframe.srcdoc 与反代子路径）。 */
export function resolvePackBaseUrl(dirRaw, hostHref) {
  const cleanDir = sanitizePackDir(dirRaw);
  if (!cleanDir) return '';
  if (/^https?:\/\//i.test(cleanDir)) {
    return safeImageUrl(cleanDir) || '';
  }
  const base = safeImageUrl(hostHref);
  if (!base) return '';
  const encodedDir = encodeSafeRelativePath(cleanDir);
  if (!encodedDir) return '';
  const dirWithSlash = `${encodedDir}/`;
  return safeImageUrl(dirWithSlash, base) || '';
}

/** 读写风物图包配置（默认关闭：dir=''，0 请求、0 404）。 */
export function normalizeImagePackConfig(raw) {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  return {
    dir: sanitizePackDir(src.dir),
    fallbackNaming: src.fallbackNaming === true,
    ext: normalizeImageExt(src.ext),
  };
}

export function readImagePackConfig(readStorage) {
  if (typeof readStorage !== 'function') return normalizeImagePackConfig(null);
  try {
    const raw = readStorage(LORE_IMAGE_PACK_KEY);
    if (!raw) return normalizeImagePackConfig(null);
    return normalizeImagePackConfig(typeof raw === 'string' ? JSON.parse(raw) : raw);
  } catch {
    return normalizeImagePackConfig(null);
  }
}

export function writeImagePackConfig(writeStorage, cfg) {
  const norm = normalizeImagePackConfig(cfg);
  if (typeof writeStorage === 'function') {
    try {
      writeStorage(LORE_IMAGE_PACK_KEY, JSON.stringify(norm));
    } catch {
      /* 忽略存储异常 */
    }
  }
  return norm;
}

/** 构造单条见闻的稳定前端贴图键（使用规范区域名 + 日期 + 标题，绝不使用数组下标）。 */
export function makeNoteImageKey(region, date, title) {
  const r = safeStr(region).normalize('NFC').trim();
  const d = safeStr(date).trim();
  const t = safeStr(title).normalize('NFC').trim();
  if (!r || (!d && !t)) return '';
  return `${r}|${d}|${t}`;
}

/** 校验并归一化单条贴图短引用（仅接受 `p:<图包相对路径>` 或 `u:<http(s) URL>`，严格拒绝 Base64/data:/javascript:）。 */
export function normalizeImageRef(raw) {
  const s = safeStr(raw).trim();
  if (!s) return { ok: true, ref: '' };
  if (s.length > 512) return { ok: false, reason: 'too-long' };
  if (CONTROL_CHAR_RE.test(s)) return { ok: false, reason: 'invalid-chars' };
  if (/^data:/i.test(s)) return { ok: false, reason: 'base64-forbidden' };
  if (/^p:/i.test(s)) {
    const rel = s.slice(2).trim();
    const enc = encodeSafeRelativePath(rel);
    if (!enc) return { ok: false, reason: 'invalid-relative-path' };
    return { ok: true, ref: `p:${rel.replace(/\\/g, '/').replace(/^\/+/, '')}` };
  }
  if (/^u:/i.test(s)) {
    const url = safeImageUrl(s.slice(2).trim());
    if (!url) return { ok: false, reason: 'unsupported-scheme' };
    return { ok: true, ref: `u:${url}` };
  }
  // 容错：玩家手工直接填 https://... 或相对文件名时自动补前缀
  if (/^https?:\/\//i.test(s)) {
    const url = safeImageUrl(s);
    if (!url) return { ok: false, reason: 'unsupported-scheme' };
    return { ok: true, ref: `u:${url}` };
  }
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(s)) {
    return { ok: false, reason: 'unsupported-scheme' };
  }
  const enc = encodeSafeRelativePath(s);
  if (!enc) return { ok: false, reason: 'invalid-relative-path' };
  return { ok: true, ref: `p:${s.replace(/\\/g, '/').replace(/^\/+/, '')}` };
}

export function readCustomImageMap(readStorage) {
  if (typeof readStorage !== 'function') return {};
  try {
    const raw = readStorage(LORE_CUSTOM_IMAGES_KEY);
    if (!raw) return {};
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out = {};
    for (const [k, v] of Object.entries(parsed)) {
      const check = normalizeImageRef(v);
      if (k && check.ok && check.ref) out[k] = check.ref;
    }
    return out;
  } catch {
    return {};
  }
}

export function writeCustomImageMap(writeStorage, map) {
  const clean = {};
  if (map && typeof map === 'object' && !Array.isArray(map)) {
    for (const [k, v] of Object.entries(map)) {
      const check = normalizeImageRef(v);
      if (k && check.ok && check.ref) clean[k] = check.ref;
    }
  }
  if (typeof writeStorage === 'function') {
    try {
      writeStorage(LORE_CUSTOM_IMAGES_KEY, JSON.stringify(clean));
    } catch {
      /* 忽略存储异常 */
    }
  }
  return clean;
}

function appendVersionParam(href, version) {
  const v = safeStr(version).trim();
  if (!v) return href;
  try {
    const u = new URL(href);
    if (!u.searchParams.has('v')) u.searchParams.set('v', v);
    return u.href;
  } catch {
    return href;
  }
}

function resolveManifestImageValue(rawVal, { baseUrl, defaultExt, version, enforcePrefix }) {
  let srcRaw = '';
  let thumbRaw = '';
  if (typeof rawVal === 'string') {
    srcRaw = rawVal.trim();
  } else if (rawVal && typeof rawVal === 'object' && !Array.isArray(rawVal)) {
    srcRaw = safeStr(rawVal.src).trim();
    thumbRaw = safeStr(rawVal.thumb).trim();
  }
  const resolveOne = (val) => {
    if (!val) return '';
    let candidate = val.split(/[?#]/)[0].trim();
    if (!candidate) return '';
    if (!/\.[a-z0-9]{2,5}$/i.test(candidate) && defaultExt) {
      candidate = `${candidate}.${defaultExt}`;
    }
    const enc = encodeSafeRelativePath(candidate);
    if (!enc) return '';
    const href = safeImageUrl(enc, baseUrl);
    if (!href) return '';
    if (enforcePrefix && !isWithinDirectoryPrefix(href, baseUrl)) return '';
    return appendVersionParam(href, version);
  };
  const src = resolveOne(srcRaw);
  if (!src) return null;
  const thumb = resolveOne(thumbRaw) || src;
  return { src, thumb };
}

/** 解析并校验标准图包 `manifest.json`（自动剥离 UTF-8 BOM、NFC 归一城名与别名、严格白名单与防越界）。 */
export function parseLoreManifest(rawText, manifestHref) {
  const text = safeStr(rawText);
  const hadBom = text.charCodeAt(0) === 0xfeff;
  const cleanText = hadBom ? text.slice(1) : text;
  let data;
  try {
    data = JSON.parse(cleanText);
  } catch (err) {
    return { ok: false, errorKind: 'json', hadBom, message: `manifest.json 语法错误：${err?.message || err}` };
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { ok: false, errorKind: 'json', hadBom, message: 'manifest.json 根节点必须为 JSON 对象' };
  }

  const schemaVersion = Number.isInteger(Number(data.schemaVersion)) ? Number(data.schemaVersion) : 1;
  const name = safeStr(data.name).trim();
  const author = safeStr(data.author).trim();
  const version = safeStr(data.version).trim();
  const defaultExt = normalizeImageExt(data.defaultExt);
  const warnings = [];
  if (hadBom) warnings.push('检测到 UTF-8 BOM，建议保存为无 BOM 的 UTF-8');
  if (schemaVersion > 1) warnings.push(`图包协议版本为 v${schemaVersion}，已按兼容模式解析`);

  let manifestDir = '';
  let manifestUrlObj = null;
  try {
    manifestUrlObj = new URL(manifestHref);
    const slashIdx = manifestUrlObj.pathname.lastIndexOf('/');
    manifestDir = `${manifestUrlObj.origin}${manifestUrlObj.pathname.slice(0, slashIdx + 1)}`;
  } catch {
    return { ok: false, errorKind: 'dir', hadBom, message: '图包目录基准地址无效' };
  }

  let effectiveBase = manifestDir;
  let enforcePrefix = true;
  if (typeof data.baseUrl === 'string' && data.baseUrl.trim()) {
    const rawBase = data.baseUrl.trim();
    if (/^https?:\/\//i.test(rawBase)) {
      let parsedBase = null;
      try {
        parsedBase = new URL(rawBase);
      } catch {
        parsedBase = null;
      }
      const cleanPath = parsedBase
        ? (parsedBase.pathname.endsWith('/') ? parsedBase.pathname : `${parsedBase.pathname}/`)
        : '';
      const normalizedAbs = parsedBase && (parsedBase.protocol === 'https:' || parsedBase.protocol === 'http:')
        ? `${parsedBase.origin}${cleanPath}`
        : '';
      const downgradedHttp = !!(manifestUrlObj && manifestUrlObj.protocol === 'https:' && parsedBase && parsedBase.protocol === 'http:');
      const sameOriginBypass = !!(normalizedAbs && parsedBase.origin === manifestUrlObj.origin && !isWithinDirectoryPrefix(normalizedAbs, manifestDir));
      if (normalizedAbs && !downgradedHttp && !sameOriginBypass) {
        effectiveBase = normalizedAbs;
        enforcePrefix = true;
      } else {
        warnings.push('manifest.baseUrl 越界、降级或无效，已回退使用清单所在目录');
      }
    } else {
      const enc = encodeSafeRelativePath(rawBase);
      const checked = enc ? safeImageUrl(`${enc}/`, manifestDir) : null;
      if (checked && isWithinDirectoryPrefix(checked, manifestDir)) {
        effectiveBase = checked;
      } else {
        warnings.push('manifest.baseUrl 越界或无效，已回退使用清单所在目录');
      }
    }
  }

  const rawImages = (data.images && typeof data.images === 'object' && !Array.isArray(data.images))
    ? data.images
    : Object.fromEntries(Object.entries(data).filter(([k]) => !RESERVED_MANIFEST_KEYS.has(k)));

  const entries = new Map();
  const lowerIndex = new Map();
  let imageCount = 0;

  for (const [rawRegion, rawSpec] of Object.entries(rawImages)) {
    const regionKey = safeStr(rawRegion).normalize('NFC').trim();
    if (!regionKey) continue;
    const slots = {};
    if (typeof rawSpec === 'string') {
      const resolved = resolveManifestImageValue(rawSpec, {
        baseUrl: effectiveBase,
        defaultExt,
        version,
        enforcePrefix,
      });
      if (resolved) {
        slots.cover = resolved;
        imageCount += 1;
      } else {
        warnings.push(`跳过无效路径：${regionKey}`);
      }
    } else if (rawSpec && typeof rawSpec === 'object' && !Array.isArray(rawSpec)) {
      for (const [slotKeyRaw, slotVal] of Object.entries(rawSpec)) {
        const slotKey = safeStr(slotKeyRaw).normalize('NFC').trim();
        if (!ALLOWED_SLOT_KEYS.has(slotKey)) {
          warnings.push(`忽略未知分类键：${regionKey}.${slotKey}`);
          continue;
        }
        const resolved = resolveManifestImageValue(slotVal, {
          baseUrl: effectiveBase,
          defaultExt,
          version,
          enforcePrefix,
        });
        if (resolved) {
          slots[slotKey] = resolved;
          imageCount += 1;
        } else {
          warnings.push(`跳过无效路径：${regionKey}.${slotKey}`);
        }
      }
    }
    if (Object.keys(slots).length > 0) {
      entries.set(regionKey, slots);
      lowerIndex.set(regionKey.toLowerCase(), regionKey);
    }
  }

  const aliasToRegion = new Map();
  if (data.aliases && typeof data.aliases === 'object' && !Array.isArray(data.aliases)) {
    for (const [targetRaw, aliasList] of Object.entries(data.aliases)) {
      const target = safeStr(targetRaw).normalize('NFC').trim();
      const canonical = entries.has(target) ? target : lowerIndex.get(target.toLowerCase());
      if (!canonical || !Array.isArray(aliasList)) continue;
      for (const a of aliasList) {
        const normA = safeStr(a).normalize('NFC').trim();
        if (normA) {
          aliasToRegion.set(normA, canonical);
          aliasToRegion.set(normA.toLowerCase(), canonical);
        }
      }
    }
  }

  return {
    ok: true,
    hadBom,
    schemaVersion,
    name,
    author,
    version,
    defaultExt,
    baseUrl: effectiveBase,
    entries,
    lowerIndex,
    aliasToRegion,
    regionCount: entries.size,
    imageCount,
    warnings,
  };
}

/** 按当前世界已访问城邦列表生成可直接保存的最小标准 `manifest.json` 模板。 */
export function buildManifestTemplate(regionNames = [], ext = 'webp') {
  const cleanExt = normalizeImageExt(ext);
  const uniq = [];
  const seen = new Set();
  for (const r of regionNames) {
    const name = safeStr(r).normalize('NFC').trim();
    if (!name || name === '世界' || seen.has(name)) continue;
    seen.add(name);
    uniq.push(name);
  }
  if (!uniq.length) uniq.push('风车镇', '海风堡');
  const images = {};
  uniq.forEach((name, idx) => {
    const slug = sanitizeFilenameSlug(name) || `city_${idx + 1}`;
    if (idx === 0) {
      images[name] = {
        cover: `${slug}.${cleanExt}`,
        食宿: `${slug}-食宿.${cleanExt}`,
      };
    } else {
      images[name] = `${slug}.${cleanExt}`;
    }
  });
  return JSON.stringify(
    {
      schemaVersion: 1,
      name: '我的风物图包',
      version: '1.0.0',
      images,
    },
    null,
    2,
  );
}

/** 创建宿主侧风物图包与贴图管理器（持有酒馆页面基准 URL、内存缓存与会话负缓存）。 */
export function createLoreImageManager({
  getBaseHref = () => (typeof window !== 'undefined' && window.location ? window.location.href : ''),
  fetchFn = (typeof fetch === 'function' ? fetch.bind(globalThis) : null),
  readStorage = null,
  writeStorage = null,
  onChange = null,
} = {}) {
  let config = readImagePackConfig(readStorage);
  let customMap = readCustomImageMap(readStorage);
  let manifest = null;
  let manifestLoadedFor = '';
  let manifestStatus = { state: 'idle', message: '' };
  let loadPromise = null;
  let loadSeq = 0;
  const failedUrls = new Set();

  const notify = (detail = {}) => {
    try {
      onChange?.(detail);
    } catch {
      /* 忽略回调异常 */
    }
  };

  const getPackBaseUrl = () => resolvePackBaseUrl(config.dir, getBaseHref());

  const lookupManifestRegion = (regionName) => {
    if (!manifest || !manifest.ok) return null;
    const norm = safeStr(regionName).normalize('NFC').trim();
    if (!norm) return null;
    if (manifest.entries.has(norm)) return manifest.entries.get(norm);
    const viaAlias = manifest.aliasToRegion.get(norm) || manifest.aliasToRegion.get(norm.toLowerCase());
    if (viaAlias && manifest.entries.has(viaAlias)) return manifest.entries.get(viaAlias);
    const viaLower = manifest.lowerIndex.get(norm.toLowerCase());
    if (viaLower && manifest.entries.has(viaLower)) return manifest.entries.get(viaLower);
    return null;
  };

  const resolveRefToUrl = (ref) => {
    const check = normalizeImageRef(ref);
    if (!check.ok || !check.ref) return null;
    if (check.ref.startsWith('u:')) {
      const href = safeImageUrl(check.ref.slice(2));
      return href && !failedUrls.has(href) ? href : null;
    }
    if (check.ref.startsWith('p:')) {
      const base = (manifest && manifest.ok && manifest.baseUrl) || getPackBaseUrl();
      if (!base) return null;
      const enc = encodeSafeRelativePath(check.ref.slice(2));
      if (!enc) return null;
      const href = safeImageUrl(enc, base);
      if (!href || !isWithinDirectoryPrefix(href, base)) return null;
      const finalHref = manifest?.version ? appendVersionParam(href, manifest.version) : href;
      if (failedUrls.has(href) || failedUrls.has(finalHref)) return null;
      return finalHref;
    }
    return null;
  };

  const resolveFallbackUrl = (regionName, category = '') => {
    if (!config.dir || !config.fallbackNaming) return null;
    const base = getPackBaseUrl();
    if (!base) return null;
    const slug = sanitizeFilenameSlug(regionName);
    if (!slug) return null;
    const cat = category && LORE_CATEGORIES.includes(category) ? category : '';
    const file = cat ? `${slug}-${cat}.${config.ext}` : `${slug}.${config.ext}`;
    const enc = encodeSafeRelativePath(file);
    if (!enc) return null;
    const href = safeImageUrl(enc, base);
    if (!href || !isWithinDirectoryPrefix(href, base) || failedUrls.has(href)) return null;
    return href;
  };

  const loadManifest = async ({ force = false } = {}) => {
    if (!config.dir) {
      manifest = null;
      manifestLoadedFor = '';
      manifestStatus = { state: 'disabled', message: '未配置图包目录（已关闭，0 请求）' };
      return manifestStatus;
    }
    const base = getPackBaseUrl();
    if (!base) {
      manifest = null;
      manifestStatus = { state: 'error', kind: 'dir', message: '目录格式无效，请填相对路径（如 user/images/quest-assistant/）或 https:// 地址' };
      return manifestStatus;
    }
    const manifestUrl = safeImageUrl('manifest.json', base);
    if (!manifestUrl) {
      manifest = null;
      manifestStatus = { state: 'error', kind: 'dir', message: '无法解析 manifest.json 地址' };
      return manifestStatus;
    }
    if (!force && manifestLoadedFor === manifestUrl && manifestStatus.state !== 'idle') {
      return manifestStatus;
    }
    if (!force && loadPromise) return loadPromise;

    if (force) failedUrls.clear();

    // 混合内容前置检查（HTTPS 页面加载 http:// 图源）
    try {
      const hostUrl = new URL(getBaseHref());
      const targetUrl = new URL(manifestUrl);
      if (hostUrl.protocol === 'https:' && targetUrl.protocol === 'http:') {
        manifest = null;
        manifestLoadedFor = manifestUrl;
        manifestStatus = {
          state: 'error',
          kind: 'mixed-content',
          url: manifestUrl,
          message: '混合内容被浏览器拦截：当前页面为 HTTPS，图包地址不能使用 HTTP，请改用相对路径或 HTTPS 图床',
        };
        notify({ type: 'manifest', status: manifestStatus });
        return manifestStatus;
      }
    } catch {
      /* 忽略基准解析 */
    }

    if (typeof fetchFn !== 'function') {
      manifestStatus = { state: 'error', kind: 'env', url: manifestUrl, message: '当前环境不支持网络加载' };
      return manifestStatus;
    }

    const mySeq = ++loadSeq;
    const reqUrl = force ? `${manifestUrl}${manifestUrl.includes('?') ? '&' : '?'}t=${Date.now()}` : manifestUrl;
    loadPromise = (async () => {
      try {
        const resp = await fetchFn(reqUrl, { cache: force ? 'no-store' : 'no-cache' });
        if (mySeq !== loadSeq) return manifestStatus;
        if (!resp || !resp.ok) {
          const code = resp ? resp.status : 0;
          manifest = null;
          manifestLoadedFor = manifestUrl;
          manifestStatus = {
            state: 'missing',
            kind: code === 404 ? '404' : 'http',
            status: code,
            url: manifestUrl,
            message: code === 404
              ? (config.fallbackNaming
                ? '未找到 manifest.json（404），已按已勾选的「免清单标准命名」模式按需匹配'
                : '未找到 manifest.json（404）。请确认文件已放入对应目录，或勾选「免清单标准命名」')
              : `读取 manifest.json 失败（HTTP ${code}）`,
          };
          notify({ type: 'manifest', status: manifestStatus });
          return manifestStatus;
        }
        const rawText = await resp.text();
        if (mySeq !== loadSeq) return manifestStatus;
        const parsed = parseLoreManifest(rawText, manifestUrl);
        manifestLoadedFor = manifestUrl;
        if (!parsed.ok) {
          manifest = null;
          manifestStatus = {
            state: 'error',
            kind: parsed.errorKind || 'json',
            url: manifestUrl,
            message: parsed.message,
          };
        } else {
          manifest = parsed;
          manifestStatus = {
            state: 'ok',
            kind: 'ok',
            url: manifestUrl,
            name: parsed.name,
            version: parsed.version,
            regionCount: parsed.regionCount,
            imageCount: parsed.imageCount,
            warnings: parsed.warnings,
            message: `清单加载成功：共 ${parsed.regionCount} 座城邦、${parsed.imageCount} 张图${parsed.name ? `（${parsed.name}）` : ''}`,
          };
        }
        notify({ type: 'manifest', status: manifestStatus });
        return manifestStatus;
      } catch (err) {
        if (mySeq !== loadSeq) return manifestStatus;
        manifest = null;
        manifestLoadedFor = manifestUrl;
        let isCrossOrigin = false;
        try {
          isCrossOrigin = new URL(manifestUrl).origin !== new URL(getBaseHref()).origin;
        } catch {
          /* 忽略 */
        }
        manifestStatus = {
          state: 'error',
          kind: isCrossOrigin ? 'cors' : 'network',
          url: manifestUrl,
          message: isCrossOrigin
            ? '跨域读取 manifest.json 被拦截（CORS）：请为外链图床配置 Access-Control-Allow-Origin，或改用本地相对目录'
            : `网络请求失败：${err?.message || '请检查酒馆路径或反代子路径配置'}`,
        };
        notify({ type: 'manifest', status: manifestStatus });
        return manifestStatus;
      } finally {
        if (mySeq === loadSeq) loadPromise = null;
      }
    })();
    return loadPromise;
  };

  const manager = {
    apiVersion: 1,
    getConfig: () => ({ ...config }),
    setConfig: (nextCfg, { autoLoad = true, silent = false } = {}) => {
      loadSeq += 1;
      loadPromise = null;
      config = writeImagePackConfig(writeStorage, nextCfg);
      manifest = null;
      manifestLoadedFor = '';
      failedUrls.clear();
      manifestStatus = config.dir
        ? { state: 'idle', message: '' }
        : { state: 'disabled', message: '未配置图包目录（已关闭，0 请求）' };
      if (!silent) notify({ type: 'config', config: { ...config } });
      if (autoLoad && config.dir) void loadManifest({ force: false });
      return { ...config };
    },
    getResolvedPreview: (dirOverride) => {
      const targetDir = dirOverride !== undefined ? sanitizePackDir(dirOverride) : config.dir;
      const baseUrl = resolvePackBaseUrl(targetDir, getBaseHref());
      const manifestUrl = baseUrl ? safeImageUrl('manifest.json', baseUrl) || '' : '';
      const diskHint = targetDir && !/^https?:\/\//i.test(targetDir)
        ? `SillyTavern/data/<你的账号名，单用户为 default-user>/${targetDir}`
        : '';
      return { dir: targetDir, baseUrl, manifestUrl, diskHint };
    },
    getStatus: () => ({ ...manifestStatus }),
    loadManifest,
    reload: () => loadManifest({ force: true }),
    ensureLoaded: () => {
      if (!config.dir) return Promise.resolve({ state: 'disabled', message: '' });
      return loadManifest({ force: false });
    },
    markFailed: (url) => {
      const s = safeStr(url).trim();
      if (s) failedUrls.add(s);
    },
    isFailed: (url) => failedUrls.has(safeStr(url).trim()),
    resolveCover: (regionName) => {
      if (!regionName) return null;
      const slots = lookupManifestRegion(regionName);
      if (slots && slots.cover && !failedUrls.has(slots.cover.src)) {
        return { src: slots.cover.src, thumb: slots.cover.thumb || slots.cover.src, source: 'manifest' };
      }
      const fb = resolveFallbackUrl(regionName, '');
      return fb ? { src: fb, thumb: fb, source: 'fallback' } : null;
    },
    resolveNoteImage: ({ region, date, title, category } = {}) => {
      // 1) 单条自定义贴图（最高优先级）
      const key = makeNoteImageKey(region, date, title);
      if (key && customMap[key]) {
        const customUrl = resolveRefToUrl(customMap[key]);
        if (customUrl) return { src: customUrl, thumb: customUrl, source: 'custom', ref: customMap[key] };
      }
      // 2) 图包 manifest 按分类匹配
      const slots = lookupManifestRegion(region);
      if (slots && category && slots[category] && !failedUrls.has(slots[category].src)) {
        return { src: slots[category].src, thumb: slots[category].thumb || slots[category].src, source: 'manifest' };
      }
      // 3) 免清单标准命名兜底（仅用户显式勾选时）
      if (category) {
        const fb = resolveFallbackUrl(region, category);
        if (fb) return { src: fb, thumb: fb, source: 'fallback' };
      }
      return null;
    },
    getCustomRef: ({ region, date, title } = {}) => {
      const key = makeNoteImageKey(region, date, title);
      return key ? (customMap[key] || '') : '';
    },
    attach: ({ region, date, title, ref } = {}) => {
      const key = makeNoteImageKey(region, date, title);
      if (!key) return { ok: false, reason: 'invalid-key' };
      const check = normalizeImageRef(ref);
      if (!check.ok) return { ok: false, reason: check.reason };
      if (!check.ref) {
        delete customMap[key];
      } else {
        customMap[key] = check.ref;
      }
      customMap = writeCustomImageMap(writeStorage, customMap);
      notify({ type: 'attach', key, ref: check.ref });
      return { ok: true, key, ref: check.ref };
    },
    detach: ({ region, date, title } = {}) => {
      const key = makeNoteImageKey(region, date, title);
      if (!key || !Object.prototype.hasOwnProperty.call(customMap, key)) {
        return { ok: false, reason: 'not-found' };
      }
      delete customMap[key];
      customMap = writeCustomImageMap(writeStorage, customMap);
      notify({ type: 'detach', key });
      return { ok: true, key };
    },
    resolve: ({ region, date, title, category } = {}) => {
      const hit = manager.resolveNoteImage({ region, date, title, category });
      return hit ? hit.src : null;
    },
    buildTemplate: (regionNames) => buildManifestTemplate(regionNames, config.ext),
  };

  return manager;
}
