// 通用 DOM 构建器、时间/时限格式化与 SVG 装饰元件。

import { DIARY_ONGOING_RE, RELATIVE_DEADLINE_DAYS_RE } from '../state.js';

export function el(tag, className, children, attrs, events) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (attrs) {
    for (const key in attrs) {
      if (attrs[key] !== undefined && attrs[key] !== null) {
        if (key === 'disabled') {
          if (attrs[key]) {
            node.disabled = true;
            node.setAttribute('disabled', '');
          }
        } else if (key === 'hidden') {
          const val = attrs[key];
          if (val === '' || val) {
            const attrVal = typeof val === 'string' ? val : '';
            node.hidden = attrVal === '' ? true : attrVal;
            node.setAttribute('hidden', attrVal);
          }
        } else if (key === 'value') {
          node.value = attrs[key];
        } else {
          node.setAttribute(key, attrs[key]);
        }
      }
    }
  }
  if (events) {
    for (const evt in events) {
      if (events[evt]) node.addEventListener(evt, events[evt]);
    }
  }
  if (children !== undefined && children !== null) {
    if (Array.isArray(children)) {
      for (const c of children) {
        if (c !== null && c !== undefined) {
          node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
        }
      }
    } else {
      node.appendChild(typeof children === 'string' ? document.createTextNode(children) : children);
    }
  }
  return node;
}

/** 安全清空 DOM 容器（优先使用 `replaceChildren`，兼顾简易测试 DOM 替身）。 */
export function clearSlotContainer(node) {
  if (!node) return;
  if (typeof node.replaceChildren === 'function') {
    node.replaceChildren();
    return;
  }
  while (node.lastChild && typeof node.removeChild === 'function') {
    node.removeChild(node.lastChild);
  }
  if (Array.isArray(node.children)) node.children.length = 0;
  node.innerHTML = '';
}

/** 从父节点安全移除单个子节点（不重建兄弟节点，保护输入焦点）。 */
export function removeChildNode(parent, child) {
  if (!child) return;
  if (typeof child.remove === 'function') {
    child.remove();
    return;
  }
  if (parent && Array.isArray(parent.children)) {
    const idx = parent.children.indexOf(child);
    if (idx !== -1) parent.children.splice(idx, 1);
  }
}

/** 将新节点安全插入参照节点之前（兼容 `insertBefore` 与数组子节点替身）。 */
export function insertNodeBefore(parent, newNode, refNode) {
  if (!parent || !newNode) return;
  if (typeof parent.insertBefore === 'function' && refNode) {
    parent.insertBefore(newNode, refNode);
    return;
  }
  if (Array.isArray(parent.children) && refNode) {
    const idx = parent.children.indexOf(refNode);
    if (idx !== -1) {
      parent.children.splice(idx, 0, newNode);
      return;
    }
  }
  parent.append(newNode);
}

export function renderNoteCallout(textStr, tone = '') {
  const cls = tone === 'warn' ? ' is-warn' : tone === 'dim' ? ' is-dim' : '';
  return el('div', 'qh-note' + cls, [
    el('span', 'qh-note-icon', tone === 'warn' ? '!' : 'i'),
    el('span', 'qh-note-text', textStr),
  ]);
}

export function formatTraitCountdown(entry, compact = false) {
  if (!entry || !entry.isTemp) return '';
  if (entry.daysLeft === 0) return compact ? '今日' : '今日结束';
  if (typeof entry.daysLeft === 'number' && entry.daysLeft > 0) {
    return compact ? `剩${entry.daysLeft}天` : `剩 ${entry.daysLeft} 天`;
  }
  if (entry.until) return `至${entry.until}`;
  return '';
}

/** 格式化任务时限显示（结合剩余天数划分 urgent / soon / calm 三档紧迫度）。 */
export function formatQuestDeadline(item) {
  const raw = item && item.deadline ? String(item.deadline).trim() : '';
  if (!raw) return null;
  const daysLeft = typeof item.deadlineDaysLeft === 'number' && Number.isFinite(item.deadlineDaysLeft)
    ? item.deadlineDaysLeft
    : null;
  const isRelativeRaw = RELATIVE_DEADLINE_DAYS_RE.test(raw);
  if (daysLeft !== null) {
    if (daysLeft < 0) {
      const overdue = Math.abs(daysLeft);
      return {
        urgency: 'urgent',
        badgeText: '已逾期',
        slipText: isRelativeRaw ? `时限 · 已逾期 ${overdue} 天` : `时限 · ${raw}（已逾期 ${overdue} 天）`,
      };
    }
    if (daysLeft === 0) {
      return {
        urgency: 'urgent',
        badgeText: '今日截止',
        slipText: isRelativeRaw ? '时限 · 今日截止' : `时限 · ${raw}（今日截止）`,
      };
    }
    if (daysLeft === 1) {
      return {
        urgency: 'urgent',
        badgeText: '剩 1 天',
        slipText: isRelativeRaw ? '时限 · 剩 1 天' : `时限 · ${raw}（剩 1 天）`,
      };
    }
    if (daysLeft <= 3) {
      return {
        urgency: 'soon',
        badgeText: `剩 ${daysLeft} 天`,
        slipText: isRelativeRaw ? `时限 · 剩 ${daysLeft} 天` : `时限 · ${raw}（剩 ${daysLeft} 天）`,
      };
    }
    return {
      urgency: 'calm',
      badgeText: `剩 ${daysLeft} 天`,
      slipText: isRelativeRaw ? `时限 · 剩 ${daysLeft} 天` : `时限 · ${raw}（剩 ${daysLeft} 天）`,
    };
  }
  return {
    urgency: 'calm',
    badgeText: '限时',
    slipText: `时限 · ${raw}`,
  };
}

export function createCrestIcon() {
  const wrap = document.createElement('span');
  wrap.className = 'qh-crest-icon';
  wrap.setAttribute('aria-hidden', 'true');
  wrap.innerHTML =
    '<svg viewBox="0 0 24 24" width="18" height="18" xmlns="http://www.w3.org/2000/svg">' +
    '<circle cx="12" cy="12" r="9.4" fill="none" stroke="#cfa154" stroke-width="1.35" />' +
    '<circle cx="12" cy="12" r="6.2" fill="none" stroke="rgba(236,208,139,0.5)" stroke-width="0.7" stroke-dasharray="1.8 1.8" />' +
    '<polygon points="12,3.4 14,10.2 12,12 10,10.2" fill="#ecd08b" />' +
    '<polygon points="12,20.6 14,13.8 12,12 10,13.8" fill="#5ec2c6" />' +
    '<polygon points="3.8,12 10.2,10.3 12,12 10.2,13.7" fill="#cfa154" opacity="0.85" />' +
    '<polygon points="20.2,12 13.8,10.3 12,12 13.8,13.7" fill="#cfa154" opacity="0.85" />' +
    '<circle cx="12" cy="12" r="1.6" fill="#2c1a10" stroke="#fff1cc" stroke-width="0.8" />' +
    '</svg>';
  return wrap;
}

/** 构造内联 SVG 装饰节点（零外部图片依赖，兼容测试 stub DOM）。 */
function makeSvgWrap(className, svgMarkup) {
  const wrap = document.createElement('span');
  if (className) wrap.className = className;
  wrap.setAttribute('aria-hidden', 'true');
  wrap.innerHTML = svgMarkup;
  return wrap;
}

/** 厚实锻铜长翼包角 SVG（引用面板外壳内 #qh-book-corner-metal 符号）。 */
export function createMetalCornerSvg() {
  return '<svg viewBox="0 0 76 76" aria-hidden="true"><use href="#qh-book-corner-metal"/></svg>';
}

/** 面板外壳共享金属渐变符号定义（锻铜包角）。 */
export function createShellSvgDefs() {
  const wrap = document.createElement('div');
  wrap.className = 'qh-svg-defs';
  wrap.setAttribute('aria-hidden', 'true');
  wrap.innerHTML =
    '<svg width="0" height="0" style="position:absolute;pointer-events:none" aria-hidden="true">' +
    '<defs>' +
    '<linearGradient id="qhMetalCornerGrad" x1="0%" y1="0%" x2="100%" y2="100%">' +
    '<stop offset="0%" stop-color="#f2e2bf"/>' +
    '<stop offset="28%" stop-color="#bda074"/>' +
    '<stop offset="68%" stop-color="#7c6344"/>' +
    '<stop offset="100%" stop-color="#4e3b26"/>' +
    '</linearGradient>' +
    '<linearGradient id="qhMetalCornerHi" x1="0%" y1="0%" x2="100%" y2="100%">' +
    '<stop offset="0%" stop-color="#fff9eb" stop-opacity="0.72"/>' +
    '<stop offset="50%" stop-color="#e5cfa0" stop-opacity="0.18"/>' +
    '<stop offset="100%" stop-color="#24170c" stop-opacity="0.45"/>' +
    '</linearGradient>' +
    '<symbol id="qh-book-corner-metal" viewBox="0 0 76 76">' +
    '<path d="M18 2 H73 L69.5 13.5 H19 C15.8 13.5 13.5 15.8 13.5 19 V69.5 L2 73 V18 C2 9.2 9.2 2 18 2 Z" fill="url(#qhMetalCornerGrad)" stroke="#180e07" stroke-width="2" stroke-linejoin="round"/>' +
    '<path d="M18.2 4.4 H70.2 L67.8 11.2 H18.5 C14.4 11.2 11.2 14.4 11.2 18.5 V67.8 L4.4 70.2 V18.2 C4.4 10.6 10.6 4.4 18.2 4.4 Z" fill="none" stroke="url(#qhMetalCornerHi)" stroke-width="1.4"/>' +
    '<path d="M7.6 19 C7.6 12.2 12.2 7.6 19 7.6" fill="none" stroke="#fff7e2" stroke-opacity="0.7" stroke-width="2.2" stroke-linecap="round"/>' +
    '<circle cx="59" cy="7.8" r="1.9" fill="#4f3921" stroke="#f2ddb4" stroke-opacity="0.65" stroke-width="0.8"/>' +
    '<circle cx="7.8" cy="59" r="1.9" fill="#4f3921" stroke="#f2ddb4" stroke-opacity="0.65" stroke-width="0.8"/>' +
    '</symbol>' +
    '</defs>' +
    '</svg>';
  return wrap;
}

/** 驻地抬头淡罗盘水印 SVG。 */
export function createCompassWatermarkSvg() {
  return makeSvgWrap(
    'qh-region-watermark',
    '<svg viewBox="0 0 80 80" fill="none" aria-hidden="true">' +
    '<circle cx="40" cy="40" r="32" stroke="currentColor" stroke-width="1.2" stroke-dasharray="3 3"/>' +
    '<path d="M40 8L44 36L72 40L44 44L40 72L36 44L8 40L36 36Z" stroke="currentColor" stroke-width="1.1"/>' +
    '</svg>',
  );
}

/** 行动笔记便签按钮金属回形针 SVG。 */
export function createPaperclipSvg() {
  return makeSvgWrap(
    'qh-paperclip',
    '<svg viewBox="0 0 24 36" fill="none" aria-hidden="true">' +
    '<path d="M16.5 11V24.5C16.5 28.4 13.4 31.5 9.5 31.5C5.6 31.5 2.5 28.4 2.5 24.5V9.5C2.5 4.8 6.3 1 11 1C15.7 1 19.5 4.8 19.5 9.5V22" stroke="#574e46" stroke-width="2.5" stroke-linecap="round"/>' +
    '<path d="M16.5 11V24.5C16.5 28.4 13.4 31.5 9.5 31.5C5.6 31.5 2.5 28.4 2.5 24.5V9.5C2.5 4.8 6.3 1 11 1C15.7 1 19.5 4.8 19.5 9.5V22" stroke="#dfd7cc" stroke-width="1.1" stroke-linecap="round"/>' +
    '</svg>',
  );
}

/** 接取委托按钮唯一红色火漆印 SVG。 */
export function createWaxSealSvg() {
  return makeSvgWrap(
    'qh-accept-seal',
    '<svg viewBox="0 0 60 60" fill="none" aria-hidden="true">' +
    '<defs><radialGradient id="qhWaxG" cx="35%" cy="30%" r="70%"><stop offset="0%" stop-color="#c94638"/><stop offset="55%" stop-color="#96281d"/><stop offset="100%" stop-color="#5d140d"/></radialGradient></defs>' +
    '<path d="M30 4C35 3.5 39 7 44 8.5C49 10 53.5 14 54.5 19.5C55.5 25 57.5 29.5 55.5 35C53.5 40.5 52.5 45.5 47.5 49.5C42.5 53.5 37.5 56 31 55.5C24.5 55 18.5 55 13.5 50.5C8.5 46 5.5 40.5 5 34C4.5 27.5 3.5 22 7 16.5C10.5 11 16 7 21.5 5.5C25 4.5 27.5 4.2 30 4Z" fill="url(#qhWaxG)" stroke="#4c100a" stroke-width="1.2"/>' +
    '<circle cx="30" cy="30" r="19" fill="none" stroke="#d86958" stroke-opacity="0.45" stroke-width="1.3"/>' +
    '<circle cx="30" cy="30" r="16" fill="#7c1e15" stroke="#53110b" stroke-width="1.1"/>' +
    '<path d="M30 18L32.8 26.8L41.5 30L32.8 33.2L30 42L27.2 33.2L18.5 30L27.2 26.8Z" fill="#b43c2e" stroke="#f09a88" stroke-opacity="0.4" stroke-width="0.9"/>' +
    '</svg>',
  );
}

/** 剧情 6 栏圆满奖励金勋章与双红飘带 SVG。 */
function createPerfectMedalSvg(glyph = '?') {
  const safeGlyph = glyph === '✓' ? '✓' : (glyph === '✕' ? '✕' : '?');
  return makeSvgWrap(
    'qh-perfect-medal',
    '<svg viewBox="0 0 54 84" fill="none" aria-hidden="true">' +
    '<defs>' +
    '<linearGradient id="qhRbG" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#a83529"/><stop offset="100%" stop-color="#691c14"/></linearGradient>' +
    '<radialGradient id="qhGdG" cx="35%" cy="30%" r="70%"><stop offset="0%" stop-color="#f8e5a7"/><stop offset="55%" stop-color="#d29f46"/><stop offset="100%" stop-color="#875a1c"/></radialGradient>' +
    '</defs>' +
    '<path d="M16 40L12 76L22 68L27 77L29 42Z" fill="url(#qhRbG)" stroke="#4c140e" stroke-width="1"/>' +
    '<path d="M38 40L42 76L32 68L27 77L25 42Z" fill="url(#qhRbG)" stroke="#4c140e" stroke-width="1"/>' +
    '<circle cx="27" cy="26" r="20" fill="url(#qhGdG)" stroke="#6c4614" stroke-width="1.2"/>' +
    '<circle cx="27" cy="26" r="15.5" fill="none" stroke="#fff2c8" stroke-opacity="0.55" stroke-width="1" stroke-dasharray="2.5 2"/>' +
    '<circle cx="27" cy="26" r="12.5" fill="#c7923a" stroke="#7c5218" stroke-width="1"/>' +
    `<text x="27" y="33" text-anchor="middle" font-family="Georgia,serif" font-size="18" font-weight="700" fill="#462809">${safeGlyph}</text>` +
    '</svg>',
  );
}

/** 无问号三态信封 SVG 背景（合盖待得 / 翻盖露奶白信纸已得 / 虚线破口已错失）。 */
function createEnvelopeBgSvg(status) {
  if (status === 'claimed') {
    return makeSvgWrap(
      'qh-env-svg',
      '<svg viewBox="0 0 200 62" preserveAspectRatio="none" aria-hidden="true">' +
      '<path d="M0 24 L100 3 L200 24 Z" fill="var(--qh-env-flap, #e7d4ab)" fill-opacity="0.72" stroke="var(--qh-env-border, rgba(118,82,44,0.36))" stroke-width="1.2"/>' +
      '<rect x="24" y="7" width="152" height="36" rx="2.5" fill="var(--qh-env-letter, #fffdf6)" stroke="var(--qh-env-letter-border, rgba(59,111,78,0.48))" stroke-width="1.2"/>' +
      '<line x1="42" y1="19" x2="104" y2="19" stroke="var(--qh-env-letter-line, rgba(118,82,44,0.22))" stroke-width="2" stroke-linecap="round"/>' +
      '<line x1="42" y1="27" x2="90" y2="27" stroke="var(--qh-env-letter-line, rgba(118,82,44,0.22))" stroke-opacity="0.82" stroke-width="2" stroke-linecap="round"/>' +
      '<path d="M0 24 L100 46 L200 24 L200 62 L0 62 Z" fill="var(--qh-accepted-bg-bot, #e3eee9)" fill-opacity="0.92" stroke="var(--qh-env-border, rgba(118,82,44,0.36))" stroke-width="1.2"/>' +
      '</svg>',
    );
  }
  if (status === 'lost') {
    return makeSvgWrap(
      'qh-env-svg',
      '<svg viewBox="0 0 200 62" preserveAspectRatio="none" aria-hidden="true">' +
      '<path d="M0 0 L100 39 L200 0 Z" fill="rgba(120,104,88,0.22)" stroke="rgba(120,104,88,0.45)" stroke-width="1.3" stroke-dasharray="4 3"/>' +
      '<path d="M0 62 L74 28 M200 62 L126 28" stroke="rgba(120,104,88,0.24)" stroke-width="1"/>' +
      '</svg>',
    );
  }
  return makeSvgWrap(
    'qh-env-svg',
    '<svg viewBox="0 0 200 62" preserveAspectRatio="none" aria-hidden="true">' +
    '<path d="M0 0 L100 38 L200 0 Z" fill="var(--qh-env-flap, #e7d4ab)" stroke="var(--qh-env-border, rgba(118,82,44,0.36))" stroke-width="1.35"/>' +
    '<path d="M0 62 L74 27 M200 62 L126 27" stroke="var(--qh-env-border, rgba(118,82,44,0.36))" stroke-opacity="0.26" stroke-width="1"/>' +
    '</svg>',
  );
}

/** 推断信封右下角分类线稿小图标类型（仅表达大类，不剧透具体物品名）。 */
function inferEnvelopeIconKind(info, cleanTxt = '') {
  const tier = String(info?.tier || '');
  const text = String(cleanTxt || '');
  if (tier === 'currency') return 'coins';
  if (tier === 'reputation') return 'badge';
  if (/卷|书|谱|图|册|录|契|信|函|令|证|单|账|情报|线索|秘籍|配方/.test(text)) return 'scroll';
  if (/药|剂|丹|瓶|油|水|草|花|果|矿|料|材|皮|骨|木|石|晶|核|粉|粮|酒|茶|补给/.test(text)) return 'pouch';
  return 'chest';
}

/** 信封右下角极淡分类线稿小图标 SVG（钱币 / 凭证 / 卷轴 / 素材袋 / 宝箱）。 */
function createEnvelopeMiniIconSvg(kind) {
  let body = '';
  if (kind === 'coins') {
    body =
      '<ellipse cx="10" cy="14" rx="5.5" ry="2.6"/>' +
      '<path d="M4.5 14v3.2c0 1.4 2.5 2.6 5.5 2.6s5.5-1.2 5.5-2.6V14"/>' +
      '<ellipse cx="15" cy="9.5" rx="4.8" ry="2.2"/>' +
      '<path d="M10.2 9.5v2.6c0 1.2 2.1 2.2 4.8 2.2s4.8-1 4.8-2.2V9.5"/>';
  } else if (kind === 'badge') {
    body = '<rect x="4" y="5" width="16" height="14" rx="2"/><path d="M8 10h8M8 14h5"/>';
  } else if (kind === 'scroll') {
    body = '<path d="M7 5h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z"/><path d="M9 9h6M9 13h6"/>';
  } else if (kind === 'pouch') {
    body = '<path d="M9 6h6l2 4v8a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2v-8l2-4Z"/><path d="M9 6l1-2h4l1 2"/>';
  } else {
    body = '<rect x="3.5" y="8" width="17" height="11" rx="1.5"/><path d="M3.5 12h17M10.5 10.5h3v3h-3z"/>';
  }
  return makeSvgWrap(
    `qh-env-mini-icon is-kind-${kind}`,
    `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`,
  );
}

const OUTCOME_FALLBACK = {
  done: { label: '已完成', cls: 'is-done', glyph: '✓' },
  degraded: { label: '折损结案', cls: 'is-degraded', glyph: '✓' },
  failed: { label: '已失败', cls: 'is-failed', glyph: '✕' },
  abandoned: { label: '已放弃', cls: 'is-abandoned', glyph: '✕' },
};

function outcomeMeta(outcome, customLabel = '') {
  const key = String(outcome || '').trim().toLowerCase();
  const base = OUTCOME_FALLBACK[key] || { label: customLabel || '已结案', cls: 'is-done', glyph: '✓' };
  return {
    cls: base.cls,
    glyph: base.glyph,
    label: customLabel || base.label,
  };
}

const CN_SEASON_NUMS = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];

function formatSeasonCn(season) {
  const n = Math.max(1, Math.floor(Number(season) || 1));
  return CN_SEASON_NUMS[n] || String(n);
}

function diaryOutcomeMeta(rawOutcome, storyArcMeta = null, { compactSeason = false } = {}) {
  const text = String(rawOutcome || '').trim();
  if (!text) return null;
  let cls = 'is-done';
  if (/失败|失手|错失|破产|覆灭|崩塌/.test(text)) cls = 'is-failed';
  else if (/放弃|撤离|中断/.test(text)) cls = 'is-abandoned';
  else if (/折损|止损|勉强|代价|普通完成|普通结案|有憾/.test(text)) cls = 'is-degraded';
  if (compactSeason && storyArcMeta && storyArcMeta.season >= 1) {
    const sLabel = `第${formatSeasonCn(storyArcMeta.season)}季`;
    if (cls === 'is-failed') return { cls, text: `${sLabel}失败` };
    if (cls === 'is-abandoned') return { cls, text: `${sLabel}放弃` };
    if (cls === 'is-degraded') return { cls, text: `${sLabel}折损` };
    if (DIARY_ONGOING_RE.test(text)) return { cls, text: `${sLabel}进行中` };
    return { cls, text: storyArcMeta.isFinalSeason ? `${sLabel}收官` : `${sLabel}完结` };
  }
  return { cls, text };
}

export {
  createPerfectMedalSvg,
  createEnvelopeBgSvg,
  inferEnvelopeIconKind,
  createEnvelopeMiniIconSvg,
  formatSeasonCn,
  outcomeMeta,
  diaryOutcomeMeta,
};
