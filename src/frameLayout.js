// 宿主窗口定位与面板 iframe 视口尺寸防护工具。
// 防止移动端 WebView（如 TauriTavern）或第三方主题 CSS 把 iframe 压回默认 300×150。

export const FRAME_ID = 'quest-helper-studio';
export const FRAME_STYLE_ID = 'quest-helper-frame-style';

export const FRAME_STYLE =
  'position:fixed!important;top:0!important;right:0!important;bottom:0!important;left:0!important;inset:0!important;' +
  'width:100vw!important;width:100dvw!important;height:100vh!important;height:100dvh!important;' +
  'min-width:0!important;min-height:0!important;max-width:none!important;max-height:none!important;' +
  'aspect-ratio:auto!important;transform:none!important;zoom:1!important;contain:none!important;' +
  'box-sizing:border-box!important;border:0!important;margin:0!important;padding:0!important;' +
  'z-index:9988!important;background:transparent!important;color-scheme:normal!important;display:none!important';

export const FRAME_HOST_CSS = `
#${FRAME_ID},
html > #${FRAME_ID},
body > #${FRAME_ID} {
  position: fixed !important;
  top: 0 !important;
  right: 0 !important;
  bottom: 0 !important;
  left: 0 !important;
  inset: 0 !important;
  width: 100vw !important;
  width: 100dvw !important;
  height: 100vh !important;
  height: 100dvh !important;
  min-width: 0 !important;
  min-height: 0 !important;
  max-width: none !important;
  max-height: none !important;
  aspect-ratio: auto !important;
  transform: none !important;
  zoom: 1 !important;
  contain: none !important;
  box-sizing: border-box !important;
  border: 0 !important;
  margin: 0 !important;
  padding: 0 !important;
  z-index: 9988 !important;
  background: transparent !important;
  color-scheme: normal !important;
}
`;

/** 沿同源 parent 链爬升至最顶层可访问宿主窗口，遇跨源即停。 */
export function resolveHostWindow(startWindow = typeof window !== 'undefined' ? window : globalThis) {
  if (!startWindow) return globalThis;
  let cur = startWindow;
  while (true) {
    try {
      if (cur.parent && cur.parent !== cur && cur.parent.document) {
        cur = cur.parent;
        continue;
      }
    } catch {
      /* 跨源停在当前可访问最顶层 */
    }
    break;
  }
  return cur;
}

/** 读取宿主当前可视视口宽高（优先 visualViewport，其次 innerWidth/Height）。 */
export function readHostViewportSize(win, doc) {
  const vv = win?.visualViewport;
  const w = (vv && Number.isFinite(vv.width) && vv.width > 0 ? vv.width : 0)
    || win?.innerWidth
    || doc?.documentElement?.clientWidth
    || 0;
  const h = (vv && Number.isFinite(vv.height) && vv.height > 0 ? vv.height : 0)
    || win?.innerHeight
    || doc?.documentElement?.clientHeight
    || 0;
  return { width: Math.round(w), height: Math.round(h) };
}

/** 向宿主文档注入针对 #quest-helper-studio 的 !important 防坍缩样式。 */
export function ensureFrameHostStyle(doc) {
  if (!doc) return null;
  const parent = doc.head || doc.documentElement || doc.body;
  if (!parent) return null;
  let styleEl = doc.getElementById?.(FRAME_STYLE_ID) || null;
  if (!styleEl) {
    styleEl = doc.createElement('style');
    styleEl.id = FRAME_STYLE_ID;
    styleEl.textContent = FRAME_HOST_CSS;
    parent.append(styleEl);
  } else if (styleEl.textContent !== FRAME_HOST_CSS) {
    styleEl.textContent = FRAME_HOST_CSS;
  }
  return styleEl;
}

/** 使用 !important 切换面板 iframe 显隐，防止外部 CSS 覆盖 display。 */
export function setFrameVisible(targetFrame, visible) {
  if (!targetFrame?.style) return;
  const value = visible ? 'block' : 'none';
  if (typeof targetFrame.style.setProperty === 'function') {
    targetFrame.style.setProperty('display', value, 'important');
  } else {
    targetFrame.style.display = value;
  }
}

/** 校正开启态 iframe 的盒模型尺寸与原点位置，若仍偏离视口则强制写入像素尺寸。 */
export function syncFrameBox(win, doc, frame) {
  if (!frame || !frame.isConnected || !frame.style || typeof frame.style.setProperty !== 'function') {
    return;
  }
  const supportsDvw = !!(win?.CSS?.supports?.('width', '100dvw'));
  const supportsDvh = !!(win?.CSS?.supports?.('height', '100dvh'));
  frame.style.setProperty('top', '0', 'important');
  frame.style.setProperty('right', '0', 'important');
  frame.style.setProperty('bottom', '0', 'important');
  frame.style.setProperty('left', '0', 'important');
  frame.style.setProperty('width', supportsDvw ? '100dvw' : '100vw', 'important');
  frame.style.setProperty('height', supportsDvh ? '100dvh' : '100vh', 'important');
  const { width: vw, height: vh } = readHostViewportSize(win, doc);
  if (vw <= 0 || vh <= 0 || typeof frame.getBoundingClientRect !== 'function') return;
  const rect = frame.getBoundingClientRect();
  if (Math.abs(rect.width - vw) > 2 || Math.abs(rect.height - vh) > 2) {
    frame.style.setProperty('width', `${vw}px`, 'important');
    frame.style.setProperty('height', `${vh}px`, 'important');
  }
  if (Math.abs(rect.left) > 2) {
    frame.style.setProperty('left', `${-Math.round(rect.left)}px`, 'important');
    frame.style.setProperty('right', 'auto', 'important');
  }
  if (Math.abs(rect.top) > 2) {
    frame.style.setProperty('top', `${-Math.round(rect.top)}px`, 'important');
    frame.style.setProperty('bottom', 'auto', 'important');
  }
}
