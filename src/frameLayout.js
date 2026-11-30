// 宿主窗口定位与面板 iframe 视口尺寸防护工具。
// 防止移动端 WebView（如 TauriTavern）、外部美化 CSS 或祖先 zoom/transform 把 iframe 压回默认 300×150 或错位。

export const FRAME_ID = 'quest-helper-studio';
export const FRAME_STYLE_ID = 'quest-helper-frame-style';

export const FRAME_STYLE =
  'position:fixed!important;top:0!important;right:0!important;bottom:0!important;left:0!important;inset:0!important;' +
  'width:100vw!important;width:100dvw!important;height:100vh!important;height:100dvh!important;' +
  'min-width:0!important;min-height:0!important;max-width:none!important;max-height:none!important;' +
  'aspect-ratio:auto!important;transform:none!important;scale:none!important;translate:none!important;rotate:none!important;' +
  'zoom:1!important;contain:none!important;visibility:visible!important;opacity:1!important;clip-path:none!important;' +
  'pointer-events:auto!important;box-sizing:border-box!important;border:0!important;margin:0!important;padding:0!important;' +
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
  scale: none !important;
  translate: none !important;
  rotate: none !important;
  zoom: 1 !important;
  contain: none !important;
  visibility: visible !important;
  opacity: 1 !important;
  clip-path: none !important;
  pointer-events: auto !important;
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

/** 安全读取属性，防止跨源 window.parent 访问抛出 SecurityError。 */
export function readSafeProp(obj, prop) {
  if (!obj) return undefined;
  try {
    return obj[prop];
  } catch {
    return undefined;
  }
}

/** 读取宿主目标可视化视口矩形（兼容双指缩放 / 软键盘推起产生的 visualViewport 偏移）。 */
export function readHostViewportBox(win, doc) {
  const layoutW = win?.innerWidth || doc?.documentElement?.clientWidth || 0;
  const layoutH = win?.innerHeight || doc?.documentElement?.clientHeight || 0;
  const vv = win?.visualViewport;
  const hasVvOffset = !!(
    vv
    && (
      (Number.isFinite(vv.scale) && Math.abs(vv.scale - 1) > 0.02)
      || Math.abs(vv.offsetLeft || 0) > 2
      || Math.abs(vv.offsetTop || 0) > 2
    )
  );
  const rawW = (vv && Number.isFinite(vv.width) && vv.width > 0 ? vv.width : 0) || layoutW;
  const rawH = (vv && Number.isFinite(vv.height) && vv.height > 0 ? vv.height : 0) || layoutH;
  return {
    width: Math.round(rawW),
    height: Math.round(rawH),
    left: hasVvOffset ? Math.round(vv.offsetLeft || 0) : 0,
    top: hasVvOffset ? Math.round(vv.offsetTop || 0) : 0,
  };
}

/** 保持向后兼容的宽高读取辅助函数。 */
export function readHostViewportSize(win, doc) {
  const { width, height } = readHostViewportBox(win, doc);
  return { width, height };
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

/**
 * 校正开启态 iframe 的盒模型尺寸与视口对齐：
 * 1) 优先恢复 100dvw × 100dvh；若与目标视口一致则不写入 px。
 * 2) 若外部 CSS 覆写坍缩、祖先带 CSS zoom/transform 缩放、或存在页面/visualViewport 偏移，
 *    自动测算有效缩放倍率并反算写回精确像素尺寸与原点修正。
 */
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

  const box = readHostViewportBox(win, doc);
  if (box.width <= 0 || box.height <= 0 || typeof frame.getBoundingClientRect !== 'function') return;

  const rect = frame.getBoundingClientRect();
  const sizeOk = Math.abs(rect.width - box.width) <= 2 && Math.abs(rect.height - box.height) <= 2;
  const posOk = Math.abs(rect.left - box.left) <= 2 && Math.abs(rect.top - box.top) <= 2;
  if (sizeOk && posOk) return;

  let effSx = 1;
  let effSy = 1;
  let posRect = rect;

  if (!sizeOk) {
    frame.style.setProperty('width', `${box.width}px`, 'important');
    frame.style.setProperty('height', `${box.height}px`, 'important');
    posRect = frame.getBoundingClientRect();
    const sx = posRect.width / box.width;
    const sy = posRect.height / box.height;
    if (
      (Math.abs(posRect.width - box.width) > 2 || Math.abs(posRect.height - box.height) > 2)
      && sx > 0.1 && sx < 10 && sy > 0.1 && sy < 10
    ) {
      effSx = sx;
      effSy = sy;
      frame.style.setProperty('width', `${Math.round(box.width / effSx)}px`, 'important');
      frame.style.setProperty('height', `${Math.round(box.height / effSy)}px`, 'important');
      posRect = frame.getBoundingClientRect();
    }
  }

  const dx = posRect.left - box.left;
  const dy = posRect.top - box.top;
  if (Math.abs(dx) > 2) {
    frame.style.setProperty('left', `${Math.round(-dx / effSx)}px`, 'important');
    frame.style.setProperty('right', 'auto', 'important');
  }
  if (Math.abs(dy) > 2) {
    frame.style.setProperty('top', `${Math.round(-dy / effSy)}px`, 'important');
    frame.style.setProperty('bottom', 'auto', 'important');
  }
}
