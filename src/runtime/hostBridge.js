// 运行时宿主桥接、面板 HTML 文档装配与跨版本热切 UI 交接工具。

import { PANEL_CSS, PANEL_JS } from 'quest-helper:panel';
import { readSafeProp, resolveHostWindow } from '../frameLayout.js';
import { trySafe } from '../host.js';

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
  const st = trySafe(() => readSafeProp(win, 'SillyTavern') || readSafeProp(readSafeProp(win, 'parent'), 'SillyTavern'), null);
  if (!st) return null;
  const ctxChat = trySafe(() => (typeof st.getContext === 'function' ? st.getContext()?.chat : null), null);
  if (Array.isArray(ctxChat)) return ctxChat;
  const directChat = trySafe(() => st.chat, null);
  return Array.isArray(directChat) ? directChat : null;
}

export function installSandboxHelper(win) {
  trySafe(() => {
    Object.defineProperty(win, '__qhSandboxHelper', {
      value: (name) => (typeof globalThis[name] === 'function' ? globalThis[name] : null),
      configurable: true,
      enumerable: false,
      writable: true,
    });
  });
}

export function detectDuplicatePrev(win) {
  let duplicateScriptDetected = false;
  let duplicatePrevVersion = '';
  if (win.QuestHelperApp) {
    duplicateScriptDetected = true;
    duplicatePrevVersion = String(win.QuestHelperApp.version || '').trim();
    trySafe(() => win.QuestHelperApp.stop());
  }
  return { duplicateScriptDetected, duplicatePrevVersion };
}

let uiHandoffSeq = 0;

export function consumeUiHandoff(win) {
  return trySafe(() => {
    const handoff = win.__QuestHelperUiHandoff;
    if (!handoff || typeof handoff !== 'object') return null;
    delete win.__QuestHelperUiHandoff;
    if (handoff.at && Date.now() - handoff.at > 30000) return null;
    return handoff;
  }, null);
}

export function saveUiHandoff(win, payload) {
  const token = `${Date.now()}_${++uiHandoffSeq}`;
  trySafe(() => {
    win.__QuestHelperUiHandoff = { ...payload, token, at: Date.now() };
  });
  return token;
}

export function clearUiHandoff(win, token = '') {
  if (!token) return;
  trySafe(() => {
    if (win.__QuestHelperUiHandoff?.token === token) {
      delete win.__QuestHelperUiHandoff;
    }
  });
}
