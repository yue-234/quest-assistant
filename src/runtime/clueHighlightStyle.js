// 宿主页面正文线索高亮（<u>）纯 CSS 样式注入与生命周期清理（零 DOM 文本侵入）。

export const CLUE_HIGHLIGHT_STYLE_ID = 'quest-helper-clue-highlight-style';

/** 生成宿主页面正文线索 <u> 样式（开启时尊重酒馆原主题色，关闭时同步重置下划线与字色）。 */
export function buildClueHighlightCss(enabled) {
  if (enabled !== false) {
    return `
.mes_text > p u,
.mes_text > u,
.mes_text > blockquote u,
.mes_text > ul > li u,
.mes_text > ol > li u {
  text-underline-offset: 0.22em;
  text-decoration-thickness: 1px;
}
`.trim();
  }
  return `
.mes_text > p u,
.mes_text > u,
.mes_text > blockquote u,
.mes_text > ul > li u,
.mes_text > ol > li u {
  text-decoration: none !important;
  color: inherit !important;
}
.mes_text > p a u,
.mes_text > a u,
.mes_text > blockquote a u,
.mes_text > ul > li a u,
.mes_text > ol > li a u {
  text-decoration: underline !important;
}
`.trim();
}

/** 将正文线索高亮 CSS 同步挂载或更新到宿主文档（可选记录实例归属令牌防止热切误删）。 */
export function syncClueHighlightStyle(doc, enabled = true, ownerToken = '') {
  if (!doc) return null;
  const hostEl = doc.head || doc.documentElement;
  if (!hostEl) return null;
  let styleEl = typeof doc.getElementById === 'function' ? doc.getElementById(CLUE_HIGHLIGHT_STYLE_ID) : null;
  if (!styleEl) {
    styleEl = doc.createElement('style');
    styleEl.id = CLUE_HIGHLIGHT_STYLE_ID;
    if (typeof hostEl.append === 'function') hostEl.append(styleEl);
    else if (typeof hostEl.appendChild === 'function') hostEl.appendChild(styleEl);
  }
  if (ownerToken) {
    styleEl.__qhStyleOwner = ownerToken;
  }
  const css = buildClueHighlightCss(enabled !== false);
  if (styleEl.textContent !== css) {
    styleEl.textContent = css;
  }
  return styleEl;
}

/** 卸载或热切换时清理宿主文档中的正文线索高亮样式节点（传入 ownerToken 时仅移除归属当前实例的节点）。 */
export function removeClueHighlightStyle(doc, ownerToken = '') {
  if (!doc || typeof doc.getElementById !== 'function') return;
  try {
    const styleEl = doc.getElementById(CLUE_HIGHLIGHT_STYLE_ID);
    if (!styleEl) return;
    if (ownerToken && styleEl.__qhStyleOwner && styleEl.__qhStyleOwner !== ownerToken) return;
    if (typeof styleEl.remove === 'function') styleEl.remove();
    else styleEl.parentNode?.removeChild?.(styleEl);
  } catch {
    /* 忽略移除异常 */
  }
}
