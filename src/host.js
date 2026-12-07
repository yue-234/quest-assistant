// 酒馆宿主接入：只读聊天记录与 MVU 变量，向输入框写入行动草稿。
// 在酒馆助手脚本或同源 iframe 内运行；拿不到助手函数时退回到父页面 SillyTavern。

import { inspectWorldbookEntries } from './scriptRef.js';
import { resolveHostWindow } from './frameLayout.js';

const parentWindow = typeof window === 'undefined' ? globalThis : resolveHostWindow(window);

export function helper(name) {
  const own = globalThis[name];
  if (typeof own === 'function') return own;
  const shared = parentWindow.TavernHelper?.[name];
  if (typeof shared === 'function') return shared;
  try {
    const bridged = parentWindow.__qhSandboxHelper?.(name);
    if (typeof bridged === 'function') return bridged;
  } catch {
    /* 忽略跨作用域桥接异常 */
  }
  return null;
}

export function stContext() {
  try {
    const ctx = parentWindow.SillyTavern?.getContext?.();
    if (ctx) return ctx;
    if (Array.isArray(parentWindow.SillyTavern?.chat)) {
      return {
        chat: parentWindow.SillyTavern.chat,
        chatMetadata: parentWindow.SillyTavern.chatMetadata,
      };
    }
    return null;
  } catch {
    return null;
  }
}

function readLastMessageIdNum() {
  const getLastMessageId = helper('getLastMessageId');
  if (getLastMessageId) {
    try {
      const last = getLastMessageId();
      if (typeof last === 'number' && Number.isFinite(last) && last >= 0) return last;
    } catch {
      /* 回退 chat 数组 */
    }
  }
  const chat = stContext()?.chat;
  return Array.isArray(chat) && chat.length > 0 ? chat.length - 1 : -1;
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
      if (!message || message.is_system || typeof message.mes !== 'string') continue;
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

/** 只读检测当前聊天是否启用了 null核心。 */
export function isNullCore() {
  try {
    const getVariables = helper('getVariables');
    if (getVariables) {
      const vars = getVariables({ type: 'chat' });
      if (vars && Object.prototype.hasOwnProperty.call(vars, '系统核心')) {
        return String(vars['系统核心'] ?? '').trim() === 'null核心';
      }
    }
  } catch {
    /* 退回 chatMetadata */
  }
  try {
    const val = stContext()?.chatMetadata?.variables?.['系统核心'];
    return String(val ?? '').trim() === 'null核心';
  } catch {
    return false;
  }
}

/** 读取当前聊天唯一标识，用于按聊天隔离本地状态。 */
export function readChatId() {
  try {
    const ctx = stContext();
    const id = ctx?.chatId ?? ctx?.chatMetadata?.chat_id ?? '';
    return String(id ?? '').trim();
  } catch {
    return '';
  }
}

/** 优先通过父窗口 localStorage 读取，跨源或受限时回退当前窗口。 */
export function readStorage(key) {
  for (const win of [parentWindow, globalThis]) {
    try {
      if (win?.localStorage) return win.localStorage.getItem(key) || '';
    } catch {
      /* 尝试下一个窗口 */
    }
  }
  return '';
}

/** 优先通过父窗口 localStorage 写入，跨源或受限时回退当前窗口。 */
export function writeStorage(key, value) {
  for (const win of [parentWindow, globalThis]) {
    try {
      if (win?.localStorage) {
        win.localStorage.setItem(key, value);
        return;
      }
    } catch {
      /* 尝试下一个窗口 */
    }
  }
}

/** 读取当前激活世界书（角色绑定 / 聊天绑定 / 全局启用）中任务助手条目的版本信息。 */
export async function readActiveWorldbookInfo() {
  const getWorldbook = helper('getWorldbook') || helper('getLorebookEntries');
  if (!getWorldbook) {
    return { supported: false, found: false, enabled: false, version: '', title: '', bookName: '' };
  }

  const names = [];
  const pushName = (val) => {
    const s = String(val ?? '').trim();
    if (s && !names.includes(s)) names.push(s);
  };

  try {
    const getCharBooks = helper('getCharWorldbookNames');
    if (getCharBooks) {
      const cb = getCharBooks('current');
      pushName(cb?.primary);
      if (Array.isArray(cb?.additional)) cb.additional.forEach(pushName);
    } else {
      const getCharLorebooks = helper('getCharLorebooks');
      const cb = getCharLorebooks ? getCharLorebooks({ type: 'all' }) : null;
      pushName(cb?.primary);
      if (Array.isArray(cb?.additional)) cb.additional.forEach(pushName);
    }
  } catch {
    /* 忽略角色世界书读取异常 */
  }

  try {
    const getChatBook = helper('getChatWorldbookName') || helper('getChatLorebook');
    if (getChatBook) pushName(getChatBook('current'));
  } catch {
    /* 忽略聊天世界书读取异常 */
  }

  try {
    const getGlobalBooks = helper('getGlobalWorldbookNames');
    if (getGlobalBooks) {
      const gb = getGlobalBooks();
      if (Array.isArray(gb)) gb.forEach(pushName);
    } else {
      const getLoreSettings = helper('getLorebookSettings');
      const gb = getLoreSettings ? getLoreSettings()?.selected_global_lorebooks : null;
      if (Array.isArray(gb)) gb.forEach(pushName);
    }
  } catch {
    /* 忽略全局世界书读取异常 */
  }

  try {
    const getPersona = helper('getPersona');
    if (getPersona) {
      pushName(getPersona('current')?.lorebook);
    }
  } catch {
    /* 忽略人设世界书读取异常 */
  }

  if (names.length === 0) {
    return { supported: true, found: false, enabled: false, version: '', title: '', bookName: '' };
  }

  const bookEntriesList = [];
  for (const bookName of names) {
    try {
      const entries = await getWorldbook(bookName);
      if (Array.isArray(entries)) {
        bookEntriesList.push({ bookName, entries });
      }
    } catch {
      /* 单本世界书读取失败跳过 */
    }
  }
  return inspectWorldbookEntries(bookEntriesList);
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
  try {
    const getVars = helper('getVariables');
    if (typeof getVars === 'function') {
      const vars = getVars({ type: 'chat' });
      const parsed = parseGeoDataValue(vars?.runtime_geo_compact_data);
      if (parsed) return parsed;
    }
  } catch {
    /* 退回 chatMetadata */
  }
  try {
    const metaVars = stContext()?.chatMetadata?.variables;
    const parsed = parseGeoDataValue(metaVars?.runtime_geo_compact_data);
    if (parsed) return parsed;
  } catch {
    /* 退回路径兜底 */
  }
  return null;
}

function parseEventHooksValue(raw) {
  if (!raw) return null;
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) ? parsed : null;
    } catch {
      return null;
    }
  }
  return (typeof raw === 'object' && !Array.isArray(raw)) ? raw : null;
}

export function readEventHooks() {
  try {
    const getVars = helper('getVariables');
    if (typeof getVars === 'function') {
      const vars = getVars({ type: 'chat' });
      const parsed = parseEventHooksValue(vars?.qa_event_hooks);
      if (parsed) return parsed;
    }
  } catch {
    /* 退回 chatMetadata */
  }
  try {
    const metaVars = stContext()?.chatMetadata?.variables;
    const parsed = parseEventHooksValue(metaVars?.qa_event_hooks);
    if (parsed) return parsed;
  } catch {
    /* 无事件链扩展变量时静默返回 null */
  }
  return null;
}

export { parentWindow };
