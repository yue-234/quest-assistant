// 独立事件链前端隐藏存储（纯函数模块，按 chatId 隔离 localStorage，不污染 stat_data）。
// 仅作用于前端面板显示、计数、红点与外部气泡过滤，不修改原事件链变量。

export const HIDDEN_CHAINS_KEY = 'quest_helper_hidden_chains_v1';

const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const MAX_HIDDEN_CHAINS = 100;

function safeStr(v) {
  return typeof v === 'string' ? v : (typeof v === 'number' && Number.isFinite(v) ? String(v) : '');
}

/** 轻量归一化标题（避免与 state.js 循环依赖，保持与 stripTaskTitle 同口径的核心字符提取）。 */
function normalizeChainTitle(raw) {
  return safeStr(raw)
    .replace(/[【\[]\s*事件链\s*[】\]]\s*/g, '')
    .replace(/^\s*(?:[\[【]\s*(?:\d+\s*[✓✔☑✕✗✘×□☐]|已兑现|已失效|★?已锁定|待演进(?:[:：][^\]】]*)?|主线|支线|剧情|委托|悬赏|紧急|限时|日常|个人|团队|本地主线|剧情任务|支线任务|[SABCD]\s*级)\s*[\]】]\s*)+/i, '')
    .replace(/(?:\s*(?:[（(][^）)]*[）)]|[\[【]\s*(?:\d+\s*[✓✔☑✕✗✘×□☐]|已兑现|已失效|★?已锁定|待演进(?:[:：][^\]】]*)?|主线|支线|剧情|委托|悬赏|紧急|限时|日常|个人|团队|本地主线|剧情任务|支线任务|[SABCD]\s*级)\s*[\]】]))+\s*$/ig, '')
    .replace(/[\s·•・:：—\-－,，、。!！?？「」『』《》“”‘’"']+/g, '')
    .trim()
    .toLowerCase();
}

/** 生成按聊天 ID 隔离的 localStorage 键名。 */
export function hiddenChainsStorageKey(chatId = '') {
  const cid = safeStr(chatId).trim();
  return cid ? `${HIDDEN_CHAINS_KEY}:${cid}` : HIDDEN_CHAINS_KEY;
}

/**
 * 为事件链条目计算主隐藏键：
 * 1) 优先稳定 Hook ID（event-hook:<hid>）或板上显式 ID（id:<id>）；
 * 2) 其次使用去标签归一化标题（title:<norm>）；
 * 3) 最后回退原始非空标识。
 */
export function eventChainHideKey(item) {
  if (!item || typeof item !== 'object') return '';
  const hookId = safeStr(item.eventHookId).trim();
  if (hookId && !UNSAFE_KEYS.has(hookId)) {
    return `event-hook:${hookId}`;
  }
  const id = safeStr(item.id).trim();
  if (id.startsWith('event-hook:') && id.length > 'event-hook:'.length) {
    return id;
  }
  if (item.hasExplicitId && id && !/^q\d+$/i.test(id) && !id.startsWith('event-chain:') && !id.startsWith('formal:')) {
    return `id:${id}`;
  }
  const titleSeed = safeStr(item.displayTitle || item.title).trim();
  const norm = normalizeChainTitle(titleSeed);
  if (norm) return `title:${norm}`;
  if (id) return id;
  return titleSeed ? `raw:${titleSeed}` : '';
}

/** 返回该事件链的匹配键（读写严格对称：仅按 eventChainHideKey 主键匹配，避免跨独立 ID 按标题误藏）。 */
export function eventChainMatchKeys(item) {
  const primary = eventChainHideKey(item);
  return primary && !UNSAFE_KEYS.has(primary) ? [primary] : [];
}

/** 解析已隐藏事件链键数组，剔除非字符串、空值与原型污染键。 */
export function parseHiddenChains(raw) {
  if (!raw) return [];
  let parsed = raw;
  if (typeof raw === 'string') {
    try {
      parsed = JSON.parse(raw);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(parsed)) return [];
  const out = [];
  const seen = new Set();
  for (let i = 0; i < parsed.length; i += 1) {
    const k = safeStr(parsed[i]).trim();
    if (!k || UNSAFE_KEYS.has(k) || seen.has(k)) continue;
    seen.add(k);
    out.push(k);
  }
  return out.length > MAX_HIDDEN_CHAINS ? out.slice(-MAX_HIDDEN_CHAINS) : out;
}

/** 读取当前聊天已隐藏的事件链键列表。 */
export function readHiddenChains(readStorage, chatId = '') {
  if (typeof readStorage !== 'function') return [];
  try {
    return parseHiddenChains(readStorage(hiddenChainsStorageKey(chatId)));
  } catch {
    return [];
  }
}

/** 将已隐藏的事件链键列表持久化到当前聊天本地存储。 */
export function writeHiddenChains(writeStorage, chatId = '', keys = []) {
  if (typeof writeStorage !== 'function') return false;
  const clean = parseHiddenChains(keys);
  try {
    writeStorage(hiddenChainsStorageKey(chatId), clean.length ? JSON.stringify(clean) : '');
    return true;
  } catch {
    return false;
  }
}

/** 判断某条任务是否命中前端事件链隐藏名单（严格仅对 isEventChain === true 生效）。 */
export function isEventChainHidden(item, hiddenKeys) {
  if (!item || item.isEventChain !== true) return false;
  const set = hiddenKeys instanceof Set
    ? hiddenKeys
    : (Array.isArray(hiddenKeys) && hiddenKeys.length ? new Set(hiddenKeys) : null);
  if (!set || set.size === 0) return false;
  const candidates = eventChainMatchKeys(item);
  for (let i = 0; i < candidates.length; i += 1) {
    if (set.has(candidates[i])) return true;
  }
  return false;
}

/** 隐藏一条事件链（写入主隐藏键）。 */
export function hideEventChain(readStorage, writeStorage, chatId, item) {
  if (!item || item.isEventChain !== true) {
    return { changed: false, keys: readHiddenChains(readStorage, chatId), hideKey: '' };
  }
  const hideKey = eventChainHideKey(item);
  const current = readHiddenChains(readStorage, chatId);
  if (!hideKey || UNSAFE_KEYS.has(hideKey)) {
    return { changed: false, keys: current, hideKey: '' };
  }
  if (isEventChainHidden(item, current)) {
    return { changed: false, keys: current, hideKey };
  }
  const next = [...current, hideKey].slice(-MAX_HIDDEN_CHAINS);
  writeHiddenChains(writeStorage, chatId, next);
  return { changed: true, keys: next, hideKey };
}

/** 恢复显示指定事件链（移除其主隐藏键及归一化标题兼容键）。 */
export function unhideEventChain(readStorage, writeStorage, chatId, itemOrKey) {
  const current = readHiddenChains(readStorage, chatId);
  if (!current.length) return { changed: false, keys: [] };
  const removeSet = new Set();
  if (typeof itemOrKey === 'string') {
    const s = itemOrKey.trim();
    if (s) removeSet.add(s);
  } else if (itemOrKey && typeof itemOrKey === 'object') {
    for (const k of eventChainMatchKeys(itemOrKey)) removeSet.add(k);
  }
  if (!removeSet.size) return { changed: false, keys: current };
  const next = current.filter((k) => !removeSet.has(k));
  if (next.length === current.length) return { changed: false, keys: current };
  writeHiddenChains(writeStorage, chatId, next);
  return { changed: true, keys: next };
}

/** 一次性恢复当前聊天全部已隐藏的事件链。 */
export function clearHiddenChains(writeStorage, chatId = '') {
  return writeHiddenChains(writeStorage, chatId, []);
}
