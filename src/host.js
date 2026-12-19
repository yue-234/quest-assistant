// 酒馆宿主接入：只读聊天记录与 MVU 变量，向输入框写入行动草稿。
// 在酒馆助手脚本或同源 iframe 内运行；拿不到助手函数时退回到父页面 SillyTavern。

import { inspectWorldbookEntries } from './scriptRef.js';
import { resolveHostWindow } from './frameLayout.js';

const parentWindow = typeof window === 'undefined' ? globalThis : resolveHostWindow(window);

/** 执行纯探测或跨作用域访问，失败时返回 fallback（不吞掉业务逻辑异常）。 */
export function trySafe(fn, fallback = null) {
  try {
    return fn();
  } catch {
    return fallback;
  }
}

function candidateWindows() {
  const ownWindow = typeof window === 'undefined' ? null : window;
  const list = [];
  for (const win of [parentWindow, ownWindow, globalThis]) {
    if (win && !list.includes(win)) list.push(win);
  }
  return list;
}

export function helper(name) {
  const own = globalThis[name];
  if (typeof own === 'function') return own;
  for (const win of candidateWindows()) {
    const shared = trySafe(() => win.TavernHelper?.[name], null);
    if (typeof shared === 'function') return shared;
    const bridged = trySafe(() => win.__qhSandboxHelper?.(name), null);
    if (typeof bridged === 'function') return bridged;
  }
  return null;
}

export function stContext() {
  let partialCtx = null;
  for (const win of candidateWindows()) {
    const st = trySafe(() => win.SillyTavern, null);
    if (!st) continue;
    const fromFn = trySafe(() => (typeof st.getContext === 'function' ? st.getContext() : null), null);
    if (fromFn && Array.isArray(fromFn.chat)) return fromFn;
    const fallbackChat = trySafe(() => st.chat, null);
    if (Array.isArray(fallbackChat)) {
      if (fromFn && typeof fromFn === 'object') {
        return { ...fromFn, chat: fallbackChat, chatMetadata: fromFn.chatMetadata ?? trySafe(() => st.chatMetadata, undefined) };
      }
      return { chat: fallbackChat, chatMetadata: trySafe(() => st.chatMetadata, undefined) };
    }
    if (!partialCtx && fromFn && typeof fromFn === 'object') partialCtx = fromFn;
  }
  return partialCtx;
}

export function readChatArray() {
  const chat = stContext()?.chat;
  return Array.isArray(chat) ? chat : null;
}

function readLastMessageIdNum() {
  const getLastMessageId = helper('getLastMessageId');
  if (getLastMessageId) {
    const last = trySafe(() => getLastMessageId(), -1);
    if (typeof last === 'number' && Number.isFinite(last) && last >= 0) return last;
  }
  const chat = readChatArray();
  return chat && chat.length > 0 ? chat.length - 1 : -1;
}

/** 判断当前主操作设备是否为纯触屏粗指针（手机/平板等），避免关窗时意外拉起软键盘。 */
export function isCoarsePointer() {
  try {
    if (typeof parentWindow.matchMedia !== 'function') return false;
    return parentWindow.matchMedia('(pointer: coarse)').matches
      && !parentWindow.matchMedia('(any-pointer: fine)').matches;
  } catch {
    return false;
  }
}

/** 安全移动焦点（默认禁用自动滚动，兼容不支持 FocusOptions 的旧浏览器）。 */
export function safeFocus(target) {
  if (!target || typeof target.focus !== 'function') return false;
  try {
    target.focus({ preventScroll: true });
    return true;
  } catch {
    try {
      target.focus();
      return true;
    } catch {
      return false;
    }
  }
}

/** 读取最近 limit 层聊天（不含系统隐藏楼层）。 */
export function readMessages(limit = Infinity) {
  const context = stContext();
  const chat = context?.chat;
  if (Array.isArray(chat)) {
    const out = [];
    for (let i = Math.max(0, chat.length - limit); i < chat.length; i += 1) {
      const message = chat[i];
      if (!message || message.is_system || message.is_hidden || typeof message.mes !== 'string') continue;
      out.push({
        id: i,
        role: message.is_user ? 'user' : 'assistant',
        text: message.mes,
        stat: message.variables?.[message.swipe_id ?? 0]?.stat_data,
      });
    }
    return out;
  }
  const getChatMessages = helper('getChatMessages');
  const getLastMessageId = helper('getLastMessageId');
  if (!getChatMessages || !getLastMessageId) return [];
  try {
    const last = getLastMessageId();
    if (typeof last !== 'number' || last < 0) return [];
    return getChatMessages(`${Math.max(0, last - limit + 1)}-${last}`)
      .filter((m) => m && m.role !== 'system' && !m.is_hidden && !m.is_system)
      .map((m) => ({ id: m.message_id, role: m.role, text: m.message ?? '', stat: m.data?.stat_data }));
  } catch {
    return [];
  }
}

/** 读取最新楼层的 stat_data。 */
export function readStat() {
  const chat = stContext()?.chat;
  const lastId = readLastMessageIdNum();
  const getVariables = helper('getVariables');
  if (getVariables) {
    if (lastId >= 0) {
      try {
        const vars = getVariables({ type: 'message', message_id: lastId });
        if (vars?.stat_data) return vars.stat_data;
      } catch {
        /* 退回 chat 扫描或 latest */
      }
    } else if (!Array.isArray(chat)) {
      try {
        const vars = getVariables({ type: 'message', message_id: 'latest' });
        if (vars?.stat_data) return vars.stat_data;
      } catch {
        /* 退回 chat 扫描 */
      }
    }
  }
  if (Array.isArray(chat)) {
    for (let i = chat.length - 1; i >= 0; i -= 1) {
      const message = chat[i];
      const vars = message?.variables?.[message.swipe_id ?? 0];
      if (vars?.stat_data) return vars.stat_data;
    }
  }
  return {};
}

export function lastMessageId() {
  const chat = stContext()?.chat;
  return Array.isArray(chat) ? chat.length - 1 : -1;
}

function inputBox() {
  try {
    return parentWindow.document.querySelector('#send_textarea');
  } catch {
    return null;
  }
}

export function readInput() {
  return inputBox()?.value ?? '';
}

function isTextareaElement(el) {
  if (!el || typeof el !== 'object') return false;
  const tag = String(el.tagName || '').toUpperCase();
  return tag === 'TEXTAREA' && !el.disabled && !el.readOnly;
}

function setTextareaValue(box, nextValue, win = parentWindow) {
  const boxWin = box?.ownerDocument?.defaultView || null;
  const proto = boxWin?.HTMLTextAreaElement?.prototype
    || win?.HTMLTextAreaElement?.prototype
    || globalThis.HTMLTextAreaElement?.prototype;
  const desc = proto ? Object.getOwnPropertyDescriptor(proto, 'value') : null;
  if (desc && typeof desc.set === 'function') {
    try {
      desc.set.call(box, nextValue);
    } catch {
      box.value = nextValue;
    }
  } else {
    box.value = nextValue;
  }
  const InputEv = boxWin?.InputEvent || win?.InputEvent || globalThis.InputEvent;
  const Ev = boxWin?.Event || win?.Event || globalThis.Event;
  if (typeof box.dispatchEvent === 'function') {
    let ev = null;
    if (typeof InputEv === 'function') {
      try {
        ev = new InputEv('input', { bubbles: true, cancelable: false, inputType: 'insertText' });
      } catch {
        ev = null;
      }
    }
    if (!ev && typeof Ev === 'function') {
      ev = new Ev('input', { bubbles: true });
    }
    if (ev) box.dispatchEvent(ev);
  }
}

/** 将文本复制到系统剪贴板（优先 Clipboard API，受限时降级 execCommand）。 */
export async function copyToClipboard(text, options = {}) {
  const str = String(text ?? '');
  if (!str) return false;
  if (typeof options.copyFn === 'function') {
    try {
      return Boolean(await options.copyFn(str));
    } catch {
      return false;
    }
  }
  const win = options.win || parentWindow;
  for (const nav of [win?.navigator, globalThis.navigator]) {
    try {
      if (nav?.clipboard && typeof nav.clipboard.writeText === 'function') {
        await nav.clipboard.writeText(str);
        return true;
      }
    } catch {
      /* 尝试下一个剪贴板实现 */
    }
  }
  for (const doc of [win?.document, globalThis.document]) {
    try {
      if (!doc || !doc.body || typeof doc.createElement !== 'function' || typeof doc.execCommand !== 'function') {
        continue;
      }
      const ta = doc.createElement('textarea');
      ta.value = str;
      ta.setAttribute?.('readonly', '');
      if (ta.style) {
        ta.style.position = 'fixed';
        ta.style.left = '-9999px';
        ta.style.top = '0';
        ta.style.opacity = '0';
      }
      doc.body.appendChild(ta);
      ta.select?.();
      const copied = Boolean(doc.execCommand('copy'));
      ta.remove?.();
      if (copied) return true;
    } catch {
      /* 尝试下一个 document */
    }
  }
  return false;
}

/**
 * 安全向酒馆 #send_textarea 末尾追加一行（不 trim 原文、不用正则替换、写后回读校验、不自动发送）。
 * 非 textarea、只读/禁用或写入被第三方插件拦截时，自动降级复制到剪贴板。
 * @returns {Promise<{ok: boolean, mode: 'appended'|'clipboard'|'failed'|'empty', insertedPiece: string, copied?: boolean, value?: string, reason?: string}>}
 */
export async function appendInput(text, options = {}) {
  const line = String(text ?? '').replace(/^[\r\n]+|[\r\n]+$/g, '');
  if (!line) {
    return { ok: false, mode: 'empty', insertedPiece: '' };
  }
  const win = options.win || parentWindow;
  const box = Object.prototype.hasOwnProperty.call(options, 'box') ? options.box : inputBox();
  if (!isTextareaElement(box)) {
    const copied = await copyToClipboard(line, options);
    return copied
      ? { ok: true, mode: 'clipboard', insertedPiece: '', copied: true, reason: 'not_textarea' }
      : { ok: false, mode: 'failed', insertedPiece: '', copied: false, reason: 'not_textarea' };
  }
  const prev = String(box.value ?? '');
  const insertedPiece = (!prev || prev.endsWith('\n')) ? line : `\n${line}`;
  const nextValue = prev + insertedPiece;
  try {
    setTextareaValue(box, nextValue, win);
  } catch {
    const copied = await copyToClipboard(line, options);
    return copied
      ? { ok: true, mode: 'clipboard', insertedPiece: '', copied: true, reason: 'write_error' }
      : { ok: false, mode: 'failed', insertedPiece: '', copied: false, reason: 'write_error' };
  }
  const after = String(box.value ?? '');
  if (after === nextValue) {
    return { ok: true, mode: 'appended', insertedPiece, value: after };
  }
  const copied = await copyToClipboard(line, options);
  return copied
    ? { ok: true, mode: 'clipboard', insertedPiece: '', copied: true, reason: 'readback_mismatch' }
    : { ok: false, mode: 'failed', insertedPiece: '', copied: false, reason: 'readback_mismatch' };
}

/**
 * 仅当当前输入框末尾仍精确以 expectedPiece 结尾时撤销上一次追加，用户改动过正文则不覆盖。
 * @returns {{ok: boolean, mode: 'undone'|'modified'|'unavailable'|'mismatch', restored: boolean, value?: string}}
 */
export function undoAppend(expectedPiece, options = {}) {
  const piece = String(expectedPiece ?? '');
  if (!piece) {
    return { ok: false, mode: 'unavailable', restored: false };
  }
  const win = options.win || parentWindow;
  const box = Object.prototype.hasOwnProperty.call(options, 'box') ? options.box : inputBox();
  if (!isTextareaElement(box)) {
    return { ok: false, mode: 'unavailable', restored: false };
  }
  const cur = String(box.value ?? '');
  if (!cur.endsWith(piece)) {
    return { ok: false, mode: 'modified', restored: false, value: cur };
  }
  const nextValue = cur.slice(0, cur.length - piece.length);
  try {
    setTextareaValue(box, nextValue, win);
  } catch {
    return { ok: false, mode: 'unavailable', restored: false };
  }
  const after = String(box.value ?? '');
  if (after === nextValue) {
    return { ok: true, mode: 'undone', restored: true, value: after };
  }
  return { ok: false, mode: 'mismatch', restored: false, value: after };
}

/**
 * 写进输入框。pattern 命中旧内容时替换，否则追加在前面。
 * @returns {boolean} 是否写入成功
 */
export function writeInput(text, pattern) {
  const box = inputBox();
  if (!box) return false;
  const current = box.value.trim();
  let next;
  if (pattern && pattern.test(current)) next = current.replace(pattern, text);
  else next = current ? `${text}\n${current}` : text;
  box.value = next;
  box.dispatchEvent(new Event('input', { bubbles: true }));
  return true;
}

/** 将焦点移回聊天输入框（桌面端生效且不引起页面跳动，触屏端避免误弹软键盘）。 */
export function focusInput() {
  if (isCoarsePointer()) return false;
  const box = inputBox();
  return safeFocus(box);
}

const TOAST_KIND_MAP = {
  ok: 'success',
  err: 'error',
  warn: 'warning',
};

export function toast(message, kind = 'info') {
  const toastr = globalThis.toastr ?? parentWindow.toastr;
  const method = TOAST_KIND_MAP[kind] || kind;
  if (typeof toastr?.[method] === 'function') {
    toastr[method](message);
    return true;
  }
  if (typeof toastr?.info === 'function') {
    toastr.info(message);
    return true;
  }
  return false;
}

/** 从聊天变量或 chatMetadata.variables 中读取指定键并通过 parser 校验。 */
function readChatScopedVar(varKey, parseFn) {
  const getVars = helper('getVariables');
  if (typeof getVars === 'function') {
    const fromHelper = trySafe(() => {
      const vars = getVars({ type: 'chat' });
      return vars && Object.prototype.hasOwnProperty.call(vars, varKey) ? parseFn(vars[varKey]) : null;
    }, null);
    if (fromHelper !== null && fromHelper !== undefined) return fromHelper;
  }
  const fromMeta = trySafe(() => {
    const metaVars = stContext()?.chatMetadata?.variables;
    return metaVars && Object.prototype.hasOwnProperty.call(metaVars, varKey) ? parseFn(metaVars[varKey]) : null;
  }, null);
  return fromMeta !== null && fromMeta !== undefined ? fromMeta : null;
}

/** 只读检测当前聊天是否启用了 null核心。 */
export function isNullCore() {
  const hit = readChatScopedVar('系统核心', (v) => String(v ?? '').trim() === 'null核心');
  return hit === true;
}

/** 读取当前聊天唯一标识，用于按聊天隔离本地状态。 */
export function readChatId() {
  return trySafe(() => {
    const ctx = stContext();
    const id = ctx?.chatId ?? ctx?.chatMetadata?.chat_id ?? '';
    return String(id ?? '').trim();
  }, '');
}

/** 优先通过父窗口 localStorage 读取，跨源或受限时回退当前窗口。 */
export function readStorage(key) {
  for (const win of candidateWindows()) {
    const val = trySafe(() => (win.localStorage ? win.localStorage.getItem(key) || '' : null), null);
    if (val !== null) return val;
  }
  return '';
}

/** 优先通过父窗口 localStorage 写入，跨源或受限时回退当前窗口（value 为 null/undefined 时执行 removeItem 清理）。 */
export function writeStorage(key, value) {
  for (const win of candidateWindows()) {
    const wrote = trySafe(() => {
      if (!win.localStorage) return false;
      if (value === null || value === undefined) {
        win.localStorage.removeItem(key);
      } else {
        win.localStorage.setItem(key, value);
      }
      return true;
    }, false);
    if (wrote) return;
  }
}

/** 收集当前绑定与启用的世界书条目列表（角色绑定 / 聊天绑定 / 全局启用 / 角色人设绑定）。 */
export async function readActiveWorldbookEntries() {
  const getWorldbook = helper('getWorldbook') || helper('getLorebookEntries');
  if (!getWorldbook) {
    return { supported: false, bookEntriesList: [] };
  }

  const names = [];
  const pushName = (val) => {
    const s = String(val ?? '').trim();
    if (s && !names.includes(s)) names.push(s);
  };

  trySafe(() => {
    const getCharBooks = helper('getCharWorldbookNames');
    const cb = getCharBooks ? getCharBooks('current') : helper('getCharLorebooks')?.({ type: 'all' });
    pushName(cb?.primary);
    if (Array.isArray(cb?.additional)) cb.additional.forEach(pushName);
  });

  trySafe(() => {
    const getChatBook = helper('getChatWorldbookName') || helper('getChatLorebook');
    if (getChatBook) pushName(getChatBook('current'));
  });

  trySafe(() => {
    const getGlobalBooks = helper('getGlobalWorldbookNames');
    const gb = getGlobalBooks ? getGlobalBooks() : helper('getLorebookSettings')?.()?.selected_global_lorebooks;
    if (Array.isArray(gb)) gb.forEach(pushName);
  });

  trySafe(() => {
    const getPersona = helper('getPersona');
    if (getPersona) pushName(getPersona('current')?.lorebook);
  });

  if (names.length === 0) {
    return { supported: true, bookEntriesList: [] };
  }

  const bookEntriesList = [];
  for (const bookName of names) {
    try {
      const entries = await getWorldbook(bookName);
      if (Array.isArray(entries)) {
        bookEntriesList.push({ bookName, entries });
      }
    } catch {
      // 单本世界书读取失败时跳过，继续检查其余绑定书目
    }
  }
  return { supported: true, bookEntriesList };
}

/** 读取当前激活世界书（角色绑定 / 聊天绑定 / 全局启用）中任务助手条目的版本信息。 */
export async function readActiveWorldbookInfo() {
  const { supported, bookEntriesList } = await readActiveWorldbookEntries();
  if (!supported) {
    return { supported: false, found: false, enabled: false, version: '', title: '', bookName: '' };
  }
  if (bookEntriesList.length === 0) {
    return { supported: true, found: false, enabled: false, version: '', title: '', bookName: '' };
  }
  return inspectWorldbookEntries(bookEntriesList);
}

/** 检测宿主酒馆助手是否同时支持隐形提示词注入与撤销（injectPrompts + uninjectPrompts）。 */
export function hasPromptInjectionSupport() {
  return typeof helper('injectPrompts') === 'function'
    && typeof helper('uninjectPrompts') === 'function';
}

/** 注入仅参与世界书绿灯扫描、不发给模型的隐形提示词（position: 'none', should_scan: true）。 */
export function injectScanPrompt(id, content) {
  const cleanId = String(id ?? '').trim();
  const text = String(content ?? '').trim();
  if (!cleanId || !text) return false;
  const injectFn = helper('injectPrompts');
  if (typeof injectFn !== 'function') return false;
  const uninjectFn = helper('uninjectPrompts');
  if (typeof uninjectFn === 'function') {
    trySafe(() => uninjectFn([cleanId]));
  }
  return trySafe(() => {
    injectFn([
      {
        id: cleanId,
        position: 'none',
        depth: 0,
        role: 'system',
        content: text,
        should_scan: true,
      },
    ]);
    return true;
  }, false);
}

/** 撤销指定 id 的隐形扫描注入。 */
export function uninjectScanPrompt(id) {
  const cleanId = String(id ?? '').trim();
  if (!cleanId) return false;
  const uninjectFn = helper('uninjectPrompts');
  if (typeof uninjectFn !== 'function') return false;
  return trySafe(() => {
    uninjectFn([cleanId]);
    return true;
  }, false);
}

export function readLastFloor() {
  const id = readLastMessageIdNum();
  return id >= 0 ? id : null;
}

function parseGeoDataValue(raw) {
  let v = raw;
  if (typeof v === 'string') {
    const s = v.trim();
    if (!s || s[0] !== '{') return null;
    try {
      v = JSON.parse(s);
    } catch {
      return null;
    }
  }
  return (v && typeof v === 'object' && !Array.isArray(v) && Array.isArray(v.places) && v.places.length > 0) ? v : null;
}

export function readGeoData() {
  return readChatScopedVar('runtime_geo_compact_data', parseGeoDataValue);
}

function parseEventHooksValue(raw) {
  if (!raw) return null;
  if (typeof raw === 'string') {
    const parsed = trySafe(() => JSON.parse(raw), null);
    return (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) ? parsed : null;
  }
  return (typeof raw === 'object' && !Array.isArray(raw)) ? raw : null;
}

export function readEventHooks() {
  return readChatScopedVar('qa_event_hooks', parseEventHooksValue);
}

function isDisallowedSvgUrl(str) {
  let decoded = str.toLowerCase();
  try {
    decoded = decodeURIComponent(decoded);
  } catch {
    return true;
  }
  return decoded.includes('.svg') || decoded.includes('image/svg+xml');
}

function sanitizeAvatarUrl(raw, { externalOnly = false } = {}) {
  const s = typeof raw === 'string' ? raw.trim() : '';
  if (!s) return '';
  if (!externalOnly && /^data:image\//i.test(s)) {
    return /^data:image\/(png|jpe?g|webp|gif|avif|bmp|x-icon|vnd\.microsoft\.icon)(?:[;,]|$)/i.test(s) ? s : '';
  }
  try {
    const u = new URL(s);
    const allowedProto = externalOnly
      ? u.protocol === 'https:'
      : (u.protocol === 'https:' || u.protocol === 'http:');
    if (!allowedProto) return '';
    if (isDisallowedSvgUrl(s)) return '';
    return s;
  } catch {
    return '';
  }
}

export function readAvatarScopeKey() {
  const getCurChar = helper('getCurrentCharacterName');
  const fromHelper = typeof getCurChar === 'function' ? trySafe(() => String(getCurChar() || '').trim(), '') : '';
  const fromCtx = fromHelper ? '' : trySafe(() => String(stContext()?.name2 || '').trim(), '');
  return `status:${fromHelper || fromCtx || 'unknown-character'}`;
}

const PARTNER_NAME_SEP_RE = /[·•・‧･.\s]/;
const PARTNER_NAME_SEP_HEAD_RE = /^[·•・‧･.\s]/;
const PARTNER_UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function resolvePartnerMapKey(partners, partnerName) {
  if (!partners || typeof partners !== 'object' || Array.isArray(partners)) return '';
  const name = String(partnerName || '').trim();
  if (!name || PARTNER_UNSAFE_KEYS.has(name)) return '';
  if (Object.prototype.hasOwnProperty.call(partners, name)) return name;
  if (name.length < 2 || PARTNER_NAME_SEP_RE.test(name)) return '';
  let matched = '';
  for (const key of Object.keys(partners)) {
    if (!key || PARTNER_UNSAFE_KEYS.has(key)) continue;
    if (key.length <= name.length || !key.startsWith(name)) continue;
    if (!PARTNER_NAME_SEP_HEAD_RE.test(key.slice(name.length, name.length + 1))) continue;
    if (matched) return '';
    matched = key;
  }
  return matched;
}

/** 同步只读查询聊天变量中的外部立绘包伙伴头像（status.externalAvatars.partners）。 */
export function readChatPartnerAvatarUrl(partnerName) {
  const name = String(partnerName || '').trim();
  if (!name) return '';
  const url = readChatScopedVar('status', (st) => {
    const partners = st?.externalAvatars?.partners;
    const key = resolvePartnerMapKey(partners, name);
    return key ? partners[key]?.url : '';
  });
  return sanitizeAvatarUrl(url, { externalOnly: true });
}

/** 只读探测原版状态栏 IndexedDB 伙伴头像（永不建库、不写库；返回 null 表示无记录，'' 表示用户主动移除）。 */
function readIdbPartnerAvatarRecord(scopeKey, partnerName) {
  const idb = trySafe(() => parentWindow.indexedDB, null) || trySafe(() => globalThis.indexedDB, null);
  if (!idb || typeof idb.open !== 'function') return Promise.resolve(null);
  return new Promise((resolve) => {
    let settled = false;
    const finish = (val) => {
      if (settled) return;
      settled = true;
      resolve(val);
    };
    try {
      const req = idb.open('status-avatar-db');
      req.onupgradeneeded = () => {
        trySafe(() => req.transaction?.abort());
        finish(null);
      };
      req.onerror = (ev) => {
        trySafe(() => ev?.preventDefault?.());
        finish(null);
      };
      req.onblocked = () => finish(null);
      req.onsuccess = () => {
        const db = req.result;
        if (settled) {
          trySafe(() => db?.close());
          return;
        }
        try {
          if (!db || !db.objectStoreNames?.contains('avatars')) {
            trySafe(() => db?.close());
            finish(null);
            return;
          }
          const tx = db.transaction('avatars', 'readonly');
          const store = tx.objectStore('avatars');
          const getReq = store.get(`${scopeKey}::partner::${partnerName}`);
          getReq.onsuccess = () => {
            const rec = getReq.result;
            trySafe(() => db.close());
            if (!rec || typeof rec !== 'object') {
              finish(null);
              return;
            }
            if (rec.source_type === 'removed') {
              finish('');
              return;
            }
            finish(sanitizeAvatarUrl(rec.value) || null);
          };
          getReq.onerror = () => {
            trySafe(() => db.close());
            finish(null);
          };
          tx.onabort = () => {
            trySafe(() => db.close());
            finish(null);
          };
        } catch {
          trySafe(() => db?.close());
          finish(null);
        }
      };
    } catch {
      finish(null);
    }
  });
}

/** 只读联动原版状态栏伙伴头像：优先 status-avatar-db 自定义头像，其次聊天变量外部立绘包。 */
export async function readPartnerAvatarUrl(partnerName) {
  const name = String(partnerName || '').trim();
  if (!name) return '';
  const idbRes = await readIdbPartnerAvatarRecord(readAvatarScopeKey(), name);
  if (idbRes === '') return '';
  if (idbRes) return idbRes;
  return readChatPartnerAvatarUrl(name);
}

export { parentWindow };
