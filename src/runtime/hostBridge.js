// 运行时宿主桥接、面板 HTML 文档装配与跨版本热切 UI 交接工具。

import { PANEL_CSS, PANEL_JS } from 'quest-helper:panel';
import { readSafeProp, resolveHostWindow } from '../frameLayout.js';

export function hostWindow() {
  return resolveHostWindow(window);
}

export function panelDocument() {
  return `<!DOCTYPE html><html lang="zh-CN" style="overscroll-behavior:none;overflow:hidden"><head><meta charset="utf-8">` +
    `<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">` +
    `<title>任务情报</title><style>${PANEL_CSS}</style></head>` +
    `<body style="margin:0;padding:0;background:transparent;overflow:hidden;overscroll-behavior:none"><script>${PANEL_JS}</script></body></html>`;
}

export function createToast(win) {
  return (message, kind = 'error') => {
    const t = win.toastr;
    if (!t) return;
    const fn = t[kind] || t.info;
    if (typeof fn === 'function') fn(message);
  };
}

export function readHostChat(win) {
  try {
    const st = readSafeProp(win, 'SillyTavern') || readSafeProp(readSafeProp(win, 'parent'), 'SillyTavern');
    if (!st) return null;
    const ctxChat = typeof st.getContext === 'function' ? st.getContext()?.chat : null;
    if (Array.isArray(ctxChat)) return ctxChat;
    if (Array.isArray(st.chat)) return st.chat;
  } catch {
    /* 忽略 */
  }
  return null;
}

export function installSandboxHelper(win) {
  try {
    Object.defineProperty(win, '__qhSandboxHelper', {
      value: (name) => (typeof globalThis[name] === 'function' ? globalThis[name] : null),
      configurable: true,
      enumerable: false,
      writable: true,
    });
  } catch {
    /* 忽略受限宿主 */
  }
}

export function detectDuplicatePrev(win) {
  let duplicateScriptDetected = false;
  let duplicatePrevVersion = '';
  if (win.QuestHelperApp) {
    duplicateScriptDetected = true;
    duplicatePrevVersion = String(win.QuestHelperApp.version || '').trim();
    try {
      win.QuestHelperApp.stop();
    } catch {
      /* 忽略 */
    }
  }
  return { duplicateScriptDetected, duplicatePrevVersion };
}

let uiHandoffSeq = 0;

export function consumeUiHandoff(win) {
  try {
    const handoff = win.__QuestHelperUiHandoff;
    if (!handoff || typeof handoff !== 'object') return null;
    delete win.__QuestHelperUiHandoff;
    if (handoff.at && Date.now() - handoff.at > 30000) return null;
    return handoff;
  } catch {
    return null;
  }
}

export function saveUiHandoff(win, payload) {
  const token = `${Date.now()}_${++uiHandoffSeq}`;
  try {
    win.__QuestHelperUiHandoff = { ...payload, token, at: Date.now() };
  } catch {
    /* 忽略 */
  }
  return token;
}

export function clearUiHandoff(win, token = '') {
  if (!token) return;
  try {
    if (win.__QuestHelperUiHandoff?.token === token) {
      delete win.__QuestHelperUiHandoff;
    }
  } catch {
    /* 忽略 */
  }
}
