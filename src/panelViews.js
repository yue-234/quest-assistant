// 冒险手记辅助视图模块：公共 DOM 构建、待阅结案回执条、风物志（本区风物 + 世界余波剪报）与第一视角冒险日记。
import { REWARD_DISPLAY_MODES, classifyRewardSlot, cleanRewardDisplayText } from './rewardDisplay.js';
import { RELATIVE_DEADLINE_DAYS_RE, formatQuestRankLabel } from './state.js';
import {
  BOND_MIN_AFFECTION_DEFAULT,
  BOND_MIN_AFFECTION_MAX,
  BOND_MIN_AFFECTION_MIN,
  BOND_MIN_AFFECTION_STEP,
  BOND_SEARCH_AUTO_MIN_COUNT,
  filterBondCharacters,
} from './bond.js';
import {
  PREF_GROUPS,
  PREF_GROUP_MODES,
  MICRO_DISPLAY_GROUPS,
  MICRO_ROLES,
  MICRO_ROLE_LABELS,
  MIN_ENABLED_MICROS,
  MIN_ENABLED_PERFORMANCE_MICROS,
  MIN_ENABLED_TACTICAL_MICROS,
  SKELETON_CATALOG,
  MICRO_CATALOG,
  PREF_PRESETS,
  countEnabledMicroRoles,
  normalizeQuestGenPrefs,
  isDefaultQuestGenPrefs,
  isMatchingQuestPrefs,
  isMatchingPreset,
  validateQuestGenPrefs,
  summarizeQuestGenPrefs,
  exportQuestPrefsBundle,
} from './questPrefs.js';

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

function diaryOutcomeMeta(rawOutcome) {
  const text = String(rawOutcome || '').trim();
  if (!text) return null;
  if (/失败|错失|破产|覆灭|崩塌/.test(text)) return { cls: 'is-failed', text };
  if (/放弃|撤离|中断/.test(text)) return { cls: 'is-abandoned', text };
  if (/折损|止损|勉强|代价|普通完成|普通结案|有憾/.test(text)) return { cls: 'is-degraded', text };
  return { cls: 'is-done', text };
}

/** 渲染「待阅结案回执」区域；无回执时返回 null。 */
export function renderReceiptsStrip(receipts, { onDismiss, onJumpDiary, mysteryRewards = false } = {}) {
  const list = Array.isArray(receipts) ? receipts : [];
  if (list.length === 0) return null;

  const unreadCount = list.filter((r) => !r.read).length;
  const slot = el('section', 'qh-receipts-slot', [
    el('div', 'qh-receipts-head', [
      el('div', 'qh-receipts-title-wrap', [
        el('span', 'qh-receipts-wax', '印'),
        el('span', 'qh-receipts-title', '待阅结案回执'),
        el('span', 'qh-receipts-count', `${list.length} 份`),
        unreadCount > 0 ? el('span', 'qh-receipts-new', `${unreadCount} 新`) : null,
      ]),
      el('span', 'qh-receipts-hint', '下回合自动归档'),
    ]),
  ]);

  const cards = el('div', 'qh-receipts-list');
  list.forEach((r) => {
    const meta = outcomeMeta(r.outcome, r.outcomeLabel);
    const rewards = Array.isArray(r.rewards) ? r.rewards : [];
    const claimedCnt = rewards.filter((rw) => rw.claimed || rw.state === 'claimed').length;
    const lostCnt = rewards.filter((rw) => (!rw.claimed && rw.lost) || rw.state === 'lost').length;
    const hasDiary = typeof r.diaryIndex === 'number' && r.diaryIndex >= 0;

    const card = el('article', `qh-receipt-card ${meta.cls}${!r.read ? ' is-unread' : ''}`);
    const top = el('div', 'qh-receipt-top', [
      el('span', `qh-wax-stamp ${meta.cls}`, `${meta.glyph} ${meta.label}`),
      r.category ? el('span', 'qh-receipt-tag', r.category) : null,
      r.rank ? el('span', 'qh-receipt-tag', formatQuestRankLabel(r.rank, { spaced: true })) : null,
      r.closedDay ? el('span', 'qh-receipt-day', r.closedDay) : null,
    ]);
    card.append(top);

    card.append(el('div', 'qh-receipt-name', r.displayTitle || r.title || '未命名委托'));
    if (r.reason) {
      card.append(el('p', 'qh-receipt-reason', r.reason));
    }

    if (rewards.length > 0) {
      const rwRow = el('div', 'qh-receipt-rewards');
      rewards.forEach((rw) => {
        const isClaimed = !!rw.claimed || rw.state === 'claimed';
        const isLost = !isClaimed && (!!rw.lost || rw.state === 'lost');
        const mark = isClaimed ? '✓' : (isLost ? '✕' : '□');
        const cls = isClaimed ? 'is-claimed' : (isLost ? 'is-lost' : 'is-open');
        const cleanTxt = cleanRewardDisplayText(rw.text);
        let displayTxt = cleanTxt || `收益 ${rw.slot || ''}`;
        if (mysteryRewards && !isClaimed) {
          const info = classifyRewardSlot(rw.text, {
            slot: rw.slot,
            category: r.category,
            rank: r.rank,
            totalSlots: rewards.length,
          });
          displayTxt = isLost ? `${info.fullLabel}（未获得）` : `${info.fullLabel} ?`;
        }
        rwRow.append(
          el('span', `qh-receipt-rw ${cls}`, [
            el('span', 'qh-receipt-rw-mark', mark),
            el('span', 'qh-receipt-rw-txt', displayTxt),
          ]),
        );
      });
      card.append(rwRow);
    } else if (claimedCnt > 0 || lostCnt > 0) {
      card.append(
        el('div', 'qh-receipt-rw-summary', `收益结算：兑现 ${claimedCnt} · 错失 ${lostCnt}`),
      );
    }

    const actions = el('div', 'qh-receipt-actions');
    if (hasDiary && typeof onJumpDiary === 'function') {
      actions.append(
        el(
          'button',
          'qh-link-btn qh-receipt-diary-btn',
          '翻阅手记日记 ↗',
          { type: 'button' },
          { click: () => onJumpDiary(r.diaryIndex) },
        ),
      );
    }
    if (typeof onDismiss === 'function') {
      actions.append(
        el(
          'button',
          'qh-btn qh-btn--xs qh-btn--paper qh-receipt-dismiss',
          '收起',
          { type: 'button', title: '确认已阅并立即移出待阅区' },
          { click: () => onDismiss(r.id) },
        ),
      );
    }
    card.append(actions);
    cards.append(card);
  });

  slot.append(cards);
  return slot;
}

/** 渲染单条风物/余波词条，支持墨水圆章、限时倒计时与修改模式两步删除。 */
function renderAftermathEntry(entry, kind, { editMode, confirmDeleteTrait, onToggleConfirm, onDeleteTrait }) {
  const traitUid = `${kind}:${entry.key}:${entry.index}:${entry.text}`;
  const confirming = !!(editMode && confirmDeleteTrait === traitUid);
  const tone = entry.tone || '';
  const toneCls = tone ? ` is-${tone}` : '';
  const ttlText = formatTraitCountdown(entry, false);
  const bodyText = entry.tag ? entry.body : (entry.body || entry.text);

  const item = el(
    'article',
    (kind === 'world' ? 'qh-clipping-card' : 'qh-lore-note') +
      toneCls +
      (entry.isTemp ? ' is-temp' : '') +
      (confirming ? ' is-confirming' : ''),
  );

  const head = el('div', 'qh-lore-item-head');
  const sealWrap = el('div', 'qh-lore-seals');
  if (entry.tag) {
    sealWrap.append(el('span', `qh-ink-seal${toneCls}`, entry.tag));
  } else {
    sealWrap.append(
      el(
        'span',
        `qh-ink-seal${toneCls}`,
        kind === 'world' ? '快报' : (entry.isTemp ? '限时' : '风物'),
      ),
    );
  }
  if (ttlText) {
    sealWrap.append(
      el('span', 'qh-lore-ttl' + (entry.daysLeft === 0 ? ' is-urgent' : ''), `⏳ ${ttlText}`, {
        title: entry.until ? `有效期至 ${entry.until}` : '',
      }),
    );
  }
  head.append(sealWrap);

  if (editMode) {
    const acts = el('div', 'qh-trait-actions');
    if (confirming) {
      acts.append(
        el(
          'button',
          'qh-trait-btn is-confirm',
          '确认删除',
          { type: 'button' },
          { click: () => onDeleteTrait?.(entry) },
        ),
        el(
          'button',
          'qh-trait-btn is-cancel',
          '取消',
          { type: 'button' },
          { click: () => onToggleConfirm?.('') },
        ),
      );
    } else {
      acts.append(
        el(
          'button',
          'qh-trait-btn is-delete',
          '删除',
          { type: 'button' },
          { click: () => onToggleConfirm?.(traitUid) },
        ),
      );
    }
    head.append(acts);
  }

  item.append(head);
  if (bodyText) {
    item.append(el('p', 'qh-lore-body', bodyText));
  }
  return item;
}

const LORE_CAT_CLASS = {
  风貌: 'is-cat-fengmao',
  食宿: 'is-cat-shisu',
  民风: 'is-cat-minfeng',
  奇闻: 'is-cat-qiwen',
  人情: 'is-cat-renqing',
};

function loreEraStampText(note) {
  if (note.layer === 'past') {
    return note.crossEra ? '旧纪元 · 历史' : `${Math.max(1, note.yearsAbs || 15)} 年前 · 历史`;
  }
  if (note.layer === 'future') {
    return `${Math.max(1, note.yearsAbs || 15)} 年后 · 未来`;
  }
  if (note.layer === 'undated') return '未注年份';
  return '';
}

/** 渲染单条旅途见闻手账卡（支持 5 类墨印、时代戳与修改模式删除）。 */
function renderTravelNoteCard(
  note,
  {
    editMode = false,
    confirmDeleteLore = '',
    onToggleConfirmLore,
    onDeleteLoreNote,
  } = {},
) {
  const noteUid = `lore:${note.rawKey}:${note.index}:${note.date}:${note.title}`;
  const confirming = !!(editMode && confirmDeleteLore === noteUid);
  const catCls = LORE_CAT_CLASS[note.category] || 'is-cat-fengmao';
  const eraCls = note.layer === 'past'
    ? ' is-era-past'
    : (note.layer === 'future' ? ' is-era-future' : (note.layer === 'undated' ? ' is-era-undated' : ''));
  const eraStamp = loreEraStampText(note);

  const card = el('article', `qh-travel-card${eraCls}${confirming ? ' is-confirming' : ''}`);
  const head = el('div', 'qh-travel-head');
  const metaLeft = el('div', 'qh-travel-seals', [
    el('span', `qh-cat-seal ${catCls}`, note.category || '风貌'),
    eraStamp ? el('span', `qh-era-stamp${eraCls}`, eraStamp) : null,
  ]);
  const metaRight = el('div', 'qh-travel-head-right');
  if (note.date) {
    metaRight.append(el('span', 'qh-travel-date', note.date));
  }
  if (editMode) {
    const acts = el('div', 'qh-trait-actions');
    if (confirming) {
      acts.append(
        el(
          'button',
          'qh-trait-btn is-confirm',
          '确认删除',
          { type: 'button' },
          { click: () => onDeleteLoreNote?.(note) },
        ),
        el(
          'button',
          'qh-trait-btn is-cancel',
          '取消',
          { type: 'button' },
          { click: () => onToggleConfirmLore?.('') },
        ),
      );
    } else {
      acts.append(
        el(
          'button',
          'qh-trait-btn is-delete',
          '删除',
          { type: 'button' },
          { click: () => onToggleConfirmLore?.(noteUid) },
        ),
      );
    }
    metaRight.append(acts);
  }
  head.append(metaLeft, metaRight);
  card.append(head);

  if (note.title) {
    card.append(el('h3', 'qh-travel-title', note.title));
  }

  const bodyRow = el('div', 'qh-travel-body-row');
  if (note.body) {
    bodyRow.append(el('p', 'qh-travel-body', note.body));
  }
  card.append(bodyRow);

  return card;
}

/** 渲染「风物志」双页（PC：左页城邦现状+当代见闻+异时旧卷 / 右页世界剪报+旅途足迹时间轴；Mobile：一级世界剪报+站牌 ⇄ 二级城邦详情）。 */
export function renderLoreView(
  qb,
  {
    regionDisplay = '未识别区域',
    selectedRegionKey = '',
    mobileLoreView = 'overview',
    archiveOpen = false,
    expandedTraitUid = '',
    traitsAllOpen = false,
    worldTraitsAllOpen = false,
    editMode = false,
    confirmDeleteTrait = '',
    confirmDeleteLore = '',
    compact = false,
    onSelectRegion,
    onBackMobileLore,
    onToggleArchive,
    onToggleTraitChip,
    onToggleTraitsAll,
    onToggleConfirm,
    onDeleteTrait,
    onToggleConfirmLore,
    onDeleteLoreNote,
  } = {},
) {
  const loreState = qb?.lore || null;
  const allRegions = Array.isArray(loreState?.regions) ? loreState.regions : [];
  const currentGroup = loreState?.current || {
    regionKey: regionDisplay,
    regionName: regionDisplay,
    isCurrent: true,
    lastVisitDay: '',
    notes: [],
    contemporary: [],
    archived: [],
    aftermathEntries: Array.isArray(qb?.aftermath?.localEntries) ? qb.aftermath.localEntries : [],
    aftermathCount: Array.isArray(qb?.aftermath?.localEntries) ? qb.aftermath.localEntries.length : 0,
  };
  const activeRegion = (selectedRegionKey && allRegions.find((r) => r.regionKey === selectedRegionKey)) || currentGroup;
  const activeName = activeRegion.regionName || regionDisplay;
  const viewingOther = !activeRegion.isCurrent && !!currentGroup.regionName;

  const localEntries = activeRegion.isCurrent
    ? (Array.isArray(qb?.aftermath?.localEntries) ? qb.aftermath.localEntries : [])
    : (Array.isArray(activeRegion.aftermathEntries) ? activeRegion.aftermathEntries : []);
  const contemporaryNotes = Array.isArray(activeRegion.contemporary) ? activeRegion.contemporary : [];
  const archivedNotes = Array.isArray(activeRegion.archived) ? activeRegion.archived : [];
  const worldEntries = Array.isArray(qb?.aftermath?.worldEntries) ? qb.aftermath.worldEntries : [];

  const renderTraitChipWall = (entries, kind, { allExpanded, fallbackTag }) => {
    // 常驻在前（实线），限时在后（虚线）
    const perm = entries.filter((e) => !e.isTemp);
    const temp = entries.filter((e) => e.isTemp);
    const ordered = [...perm, ...temp];
    if (allExpanded) {
      const list = el('div', kind === 'world' ? 'qh-clipping-list' : 'qh-lore-list');
      ordered.forEach((entry) => {
        list.append(
          renderAftermathEntry(entry, kind, {
            editMode,
            confirmDeleteTrait,
            onToggleConfirm,
            onDeleteTrait,
          }),
        );
      });
      return [list];
    }
    const chipWall = el('div', 'qh-trait-chip-wall');
    let expandedEntry = null;
    ordered.forEach((entry) => {
      const traitUid = `${kind}:${entry.key}:${entry.index}:${entry.text}`;
      const isActive = expandedTraitUid === traitUid;
      if (isActive) expandedEntry = entry;
      const toneCls = entry.tone ? ` is-${entry.tone}` : '';
      const ttlText = formatTraitCountdown(entry, false);
      const label = entry.tag || (entry.isTemp ? '限时异动' : fallbackTag);
      chipWall.append(
        el(
          'button',
          `qh-trait-chip${toneCls}${entry.isTemp ? ' is-temp' : ''}${isActive ? ' is-active' : ''}`,
          [
            el('span', 'qh-trait-chip-dot', null, { 'aria-hidden': 'true' }),
            el('span', 'qh-trait-chip-label', label),
            ttlText ? el('span', 'qh-trait-chip-ttl' + (entry.daysLeft === 0 ? ' is-urgent' : ''), `⏳${ttlText}`) : null,
            el('span', 'qh-trait-chip-caret', isActive ? '▴' : '▾', { 'aria-hidden': 'true' }),
          ],
          {
            type: 'button',
            'data-trait-uid': traitUid,
            'aria-expanded': isActive ? 'true' : 'false',
            title: isActive ? '点击收起详情' : '点击查看详情',
          },
          { click: () => onToggleTraitChip?.(isActive ? '' : traitUid) },
        ),
      );
    });
    const out = [chipWall];
    if (expandedEntry) {
      out.push(
        el('div', 'qh-trait-chip-detail', [
          renderAftermathEntry(expandedEntry, kind, {
            editMode: false,
            confirmDeleteTrait: '',
            onToggleConfirm,
            onDeleteTrait,
          }),
        ]),
      );
    }
    return out;
  };

  const buildLocalSection = () => {
    const section = el('div', 'qh-lore-section');

    if (compact) {
      section.append(
        el('div', 'qh-mobile-nav-bar', [
          el(
            'button',
            'qh-btn qh-btn--sm qh-btn--paper',
            '← 返回风物总览',
            { type: 'button' },
            { click: () => onBackMobileLore?.() },
          ),
          activeRegion.lastVisitDay
            ? el('span', 'qh-mobile-crumb', activeRegion.lastVisitDay)
            : null,
        ]),
      );
    } else if (viewingOther) {
      section.append(
        el('div', 'qh-lore-revisit-bar', [
          el('span', 'qh-lore-revisit-text', `正在回看旧地「${activeName}」档案`),
          el(
            'button',
            'qh-lore-back-btn',
            `↩ 返回当前位置（${currentGroup.regionName}）`,
            { type: 'button' },
            { click: () => onSelectRegion?.('') },
          ),
        ]),
      );
    }

    const totalBadgeCount = localEntries.length + contemporaryNotes.length + archivedNotes.length;
    const head = el('div', 'qh-sheet-head', [
      el('div', 'qh-sheet-head-main', [
        el('div', 'qh-sheet-kicker', viewingOther ? 'ARCHIVE CHRONICLE · 旧地风物' : 'LOCAL CHRONICLE · 本区风物'),
        el('h2', 'qh-sheet-title', `${activeName} · 城邦见闻`),
      ]),
      el('div', 'qh-sheet-head-right', [
        el('span', 'qh-sheet-badge', activeRegion.isCurrent ? '当前位置' : `${totalBadgeCount} 条`),
        editMode ? el('span', 'qh-sheet-badge is-edit', '修改模式') : null,
      ]),
    ]);
    section.append(head);

    // 1) 合并紧凑词条带（常驻实线在前、限时虚线在后，默认全收起优先把视觉主角让给旅途见闻；修改模式自动全展开）
    const allExpanded = editMode
      || (typeof traitsAllOpen === 'object' && traitsAllOpen !== null
        ? Boolean(traitsAllOpen.all || traitsAllOpen.perm || traitsAllOpen.temp)
        : Boolean(traitsAllOpen));

    if (localEntries.length > 0) {
      const headRow = el('div', 'qh-subhead-row qh-trait-strip-head', [
        el('div', 'qh-subhead', `城邦风物词条（${localEntries.length}）`),
        !editMode
          ? el(
              'button',
              'qh-subhead-toggle' + (allExpanded ? ' is-open' : ''),
              allExpanded ? '收起全部 ▴' : '展开全部 ▾',
              {
                type: 'button',
                'data-trait-section': 'all',
                'aria-expanded': allExpanded ? 'true' : 'false',
              },
              { click: () => onToggleTraitsAll?.('all', !allExpanded) },
            )
          : null,
      ]);
      section.append(headRow);
      section.append(...renderTraitChipWall(localEntries, 'local', { allExpanded, fallbackTag: '地区现状' }));
    }

    // 2) 当代旅途见闻（第一人称随笔）
    if (contemporaryNotes.length > 0) {
      const maxContemp = loreState?.maxContemporary || 4;
      section.append(el('div', 'qh-subhead', `旅途见闻（${contemporaryNotes.length}/${maxContemp}）`));
      const noteList = el('div', 'qh-travel-list');
      contemporaryNotes.forEach((note) => {
        noteList.append(
          renderTravelNoteCard(note, {
            editMode,
            confirmDeleteLore,
            onToggleConfirmLore,
            onDeleteLoreNote,
          }),
        );
      });
      section.append(noteList);
    }

    // 3) 底部可折叠跨时代旧卷
    if (archivedNotes.length > 0) {
      const archiveWrap = el('div', 'qh-lore-archive-box');
      archiveWrap.append(
        el(
          'button',
          'qh-lore-archive-toggle' + (archiveOpen ? ' is-open' : ''),
          [
            el('span', 'qh-lore-archive-label', `跨时代旧卷（${archivedNotes.length} 条）`),
            el('span', 'qh-lore-archive-arrow', archiveOpen ? '收起 ▴' : '展开 ▾'),
          ],
          { type: 'button', 'aria-expanded': archiveOpen ? 'true' : 'false' },
          { click: () => onToggleArchive?.(!archiveOpen) },
        ),
      );
      if (archiveOpen) {
        const archList = el('div', 'qh-travel-list qh-travel-list--archived');
        archivedNotes.forEach((note) => {
          archList.append(
            renderTravelNoteCard(note, {
              editMode,
              confirmDeleteLore,
              onToggleConfirmLore,
              onDeleteLoreNote,
            }),
          );
        });
        archiveWrap.append(archList);
      }
      section.append(archiveWrap);
    }

    if (localEntries.length === 0 && contemporaryNotes.length === 0 && archivedNotes.length === 0) {
      section.append(
        el('div', 'qh-parchment-empty', [
          el('div', 'qh-parchment-empty-seal', '风'),
          el('div', 'qh-parchment-empty-title', '当前区域还没有风物与见闻记录'),
          el(
            'p',
            'qh-parchment-empty-desc',
            '随旅途停留体验与局势演化，城邦第一人称见闻、常驻现状与限时活动都会陆续记在这里。',
          ),
        ]),
      );
    }

    return section;
  };

  const buildWorldAndFootprintSection = () => {
    const section = el('div', 'qh-lore-section');

    // 上半区：全大陆重大余波（与城邦风物词条同源：默认收缩为彩色胶囊墙，留出充裕空间给下方城邦行记站牌；修改模式自动全展开）
    const worldExpanded = editMode
      || Boolean(worldTraitsAllOpen)
      || (typeof traitsAllOpen === 'object' && traitsAllOpen !== null && Boolean(traitsAllOpen.world));

    section.append(
      el('div', 'qh-sheet-head', [
        el('div', 'qh-sheet-head-main', [
          el('div', 'qh-sheet-kicker', 'CONTINENTAL DISPATCH · 世界剪报'),
          el('h2', 'qh-sheet-title', '全大陆重大余波'),
        ]),
        el('div', 'qh-sheet-head-right', [
          !editMode && worldEntries.length > 0
            ? el(
                'button',
                'qh-subhead-toggle' + (worldExpanded ? ' is-open' : ''),
                worldExpanded ? '收起全部 ▴' : '展开全部 ▾',
                {
                  type: 'button',
                  'data-trait-section': 'world',
                  'aria-expanded': worldExpanded ? 'true' : 'false',
                },
                { click: () => onToggleTraitsAll?.('world', !worldExpanded) },
              )
            : null,
          el('span', 'qh-sheet-badge is-world', `${worldEntries.length} 篇`),
        ]),
      ]),
    );

    if (worldEntries.length === 0) {
      section.append(
        el(
          'div',
          'qh-world-empty-bar',
          '暂无全大陆级重大剪报，跨区战役与势力更迭后会在此留档。',
        ),
      );
    } else {
      section.append(
        ...renderTraitChipWall(worldEntries, 'world', {
          allExpanded: worldExpanded,
          fallbackTag: '世界余波',
        }),
      );
    }

    // 下半区：旅途足迹纵向手账站牌时间轴
    const footHead = el('div', 'qh-sheet-head qh-sheet-head--footprint', [
      el('div', 'qh-sheet-head-main', [
        el('div', 'qh-sheet-kicker', 'TRAVEL FOOTPRINTS · 旅途足迹'),
        el('h2', 'qh-sheet-title', '城邦行记站牌'),
      ]),
      el('span', 'qh-sheet-badge', `${allRegions.length} 城`),
    ]);
    section.append(footHead);

    if (allRegions.length === 0) {
      section.append(
        el(
          'div',
          'qh-world-empty-bar',
          '踏足不同城镇后，足迹站牌会按时间顺序串连，方便随时点击翻阅旧地见闻。',
        ),
      );
    } else {
      const timeline = el('div', 'qh-footprint-timeline');
      allRegions.forEach((reg) => {
        const isSelected = reg.regionKey === activeRegion.regionKey;
        const regEntries = reg.isCurrent
          ? (Array.isArray(qb?.aftermath?.localEntries) ? qb.aftermath.localEntries : (reg.aftermathEntries || []))
          : (Array.isArray(reg.aftermathEntries) ? reg.aftermathEntries : []);
        const gCnt = regEntries.filter((e) => e.tone === 'green').length;
        const yCnt = regEntries.filter((e) => e.tone === 'yellow' || (!e.tone && e.text)).length;
        const rCnt = regEntries.filter((e) => e.tone === 'red').length;
        const lightsNode = (gCnt + yCnt + rCnt) > 0
          ? el(
              'span',
              'qh-city-lights',
              [
                gCnt > 0 ? el('span', 'qh-city-light is-green', [el('i'), String(gCnt)]) : null,
                yCnt > 0 ? el('span', 'qh-city-light is-yellow', [el('i'), String(yCnt)]) : null,
                rCnt > 0 ? el('span', 'qh-city-light is-red', [el('i'), String(rCnt)]) : null,
              ],
              { title: `现状红绿灯：绿 ${gCnt} · 黄 ${yCnt} · 红 ${rCnt}` },
            )
          : null;
        const notesPill = reg.notes.length > 0
          ? el('span', 'qh-city-notes-pill', `见闻 ${reg.notes.length}`)
          : (!lightsNode ? el('span', 'qh-footprint-counts', '已到访') : null);
        const station = el(
          'button',
          'qh-footprint-station' + (reg.isCurrent ? ' is-current' : '') + (isSelected ? ' is-selected' : ''),
          [
            el('span', 'qh-footprint-dot', null, { 'aria-hidden': 'true' }),
            el('div', 'qh-footprint-card', [
              el('div', 'qh-footprint-top', [
                el('span', 'qh-footprint-name', reg.regionName),
                el('div', 'qh-footprint-right-tags', [
                  reg.isCurrent ? el('span', 'qh-footprint-here', '当前位置') : null,
                  compact ? el('span', 'qh-footprint-enter', '进入 ▸') : null,
                ]),
              ]),
              el('div', 'qh-footprint-meta', [
                reg.lastVisitDay ? el('span', 'qh-footprint-day', reg.lastVisitDay) : el('span', 'qh-footprint-day', ''),
                el('span', 'qh-footprint-meta-right', [lightsNode, notesPill]),
              ]),
            ]),
          ],
          {
            type: 'button',
            'data-lore-region': reg.regionKey,
            'aria-pressed': isSelected ? 'true' : 'false',
          },
          {
            click: () => onSelectRegion?.(reg.isCurrent ? '' : reg.regionKey, reg.regionKey),
          },
        );
        timeline.append(station);
      });
      section.append(timeline);
    }

    return section;
  };

  if (compact) {
    if (mobileLoreView === 'city') {
      return el('div', 'qh-mobile-scroll qh-pocket-lore is-mobile-city', [
        buildLocalSection(),
      ]);
    }
    return el('div', 'qh-mobile-scroll qh-pocket-lore is-mobile-overview', [
      buildWorldAndFootprintSection(),
    ]);
  }

  return el('div', 'qh-spread qh-spread--lore', [
    el('section', 'qh-page-sheet qh-page-left', [buildLocalSection()]),
    el('div', 'qh-spine-crease', null, { 'aria-hidden': 'true' }),
    el('section', 'qh-page-sheet qh-page-right', [buildWorldAndFootprintSection()]),
  ]);
}

/** 渲染「冒险日记」页（PC 双页目录+正文；Mobile 单卡翻阅+目录抽屉）。 */
export function renderDiaryView(
  qb,
  {
    selectedIndex = -1,
    compact = false,
    mobileIndexOpen = false,
    onSelectIndex,
    onToggleMobileIndex,
  } = {},
) {
  const entries = Array.isArray(qb?.diaryEntries) ? qb.diaryEntries : [];
  const total = entries.length;

  if (total === 0) {
    const emptyLeft = el('div', 'qh-parchment-empty qh-diary-empty', [
      el('div', 'qh-parchment-empty-seal is-diary', '记'),
      el('div', 'qh-parchment-empty-title', '还没有冒险日记'),
      el(
        'p',
        'qh-parchment-empty-desc',
        '当委托结案或出现重大转折时，系统会以你的第一人称视角自动记录并保存在这里，方便随时翻看。',
      ),
    ]);
    const emptyRight = el('div', 'qh-diary-preface', [
      el('div', 'qh-sheet-kicker', 'ADVENTURER HAND-JOURNAL · 扉页说明'),
      el('h2', 'qh-sheet-title', '每一段旅途都值得留痕'),
      el(
        'p',
        'qh-diary-preface-p',
        '• 只记亲历细节、私下评价与心境起伏，不与冷冰冰的客观战报重复。',
      ),
      el(
        'p',
        'qh-diary-preface-p',
        '• 如果旧任务在后续回合触发了事件，续篇会自动追加到同一篇日记下面。',
      ),
      el(
        'p',
        'qh-diary-preface-p',
        '• 已归档的历史手记仅保存在本地楼层状态中，供手记界面随时翻阅，不会占用后续对话上下文。',
      ),
    ]);
    if (compact) {
      return el('div', 'qh-mobile-scroll qh-pocket-diary', [emptyLeft, emptyRight]);
    }
    return el('div', 'qh-spread qh-spread--diary', [
      el('section', 'qh-page-sheet qh-page-left', [emptyLeft]),
      el('div', 'qh-spine-crease', null, { 'aria-hidden': 'true' }),
      el('section', 'qh-page-sheet qh-page-right', [emptyRight]),
    ]);
  }

  let activePos = entries.findIndex((e, idx) => (typeof e.index === 'number' ? e.index : idx) === selectedIndex);
  if (activePos < 0) activePos = total - 1;
  const activeEntry = entries[activePos];
  const prevEntry = activePos > 0 ? entries[activePos - 1] : null;
  const nextEntry = activePos < total - 1 ? entries[activePos + 1] : null;

  const entryKeyOf = (entry, pos) => (typeof entry.index === 'number' ? entry.index : pos);

  const buildIndexList = () => {
    const list = el('div', 'qh-diary-index-list');
    // 最新归档排在上方，便于第一时间翻阅
    for (let pos = total - 1; pos >= 0; pos -= 1) {
      const entry = entries[pos];
      const idxVal = entryKeyOf(entry, pos);
      const isSelected = pos === activePos;
      const out = diaryOutcomeMeta(entry.outcome);
      const sequels = Array.isArray(entry.sequels) ? entry.sequels : [];

      const row = el(
        'button',
        'qh-diary-index-item' + (isSelected ? ' is-selected' : ''),
        [
          el('div', 'qh-diary-index-top', [
            el('span', 'qh-diary-index-no', `No.${String(pos + 1).padStart(2, '0')}`),
            entry.date ? el('span', 'qh-diary-index-date', entry.date) : null,
            entry.region ? el('span', 'qh-diary-index-region', entry.region) : null,
          ]),
          el('div', 'qh-diary-index-title', entry.displayTitle || entry.title || '无题随笔'),
          el('div', 'qh-diary-index-foot', [
            out ? el('span', `qh-wax-mini ${out.cls}`, out.text) : null,
            entry.bondNote ? el('span', 'qh-diary-bond-chip', `羁绊 · ${entry.bondNote.character}视角`) : null,
            entry.mood ? el('span', 'qh-diary-mood-chip', entry.mood) : null,
            sequels.length > 0 ? el('span', 'qh-diary-seq-chip', `+${sequels.length} 续篇`) : null,
          ]),
        ],
        {
          type: 'button',
          'aria-current': isSelected ? 'true' : 'false',
        },
        {
          click: () => onSelectIndex?.(idxVal),
        },
      );
      list.append(row);
    }
    return list;
  };

  const buildEntryPage = () => {
    const out = diaryOutcomeMeta(activeEntry.outcome);
    const sequels = Array.isArray(activeEntry.sequels) ? activeEntry.sequels : [];
    const page = el('article', 'qh-diary-entry');

    const metaRow = el('div', 'qh-diary-meta-row', [
      activeEntry.date ? el('span', 'qh-diary-meta-pill', activeEntry.date) : null,
      activeEntry.region ? el('span', 'qh-diary-meta-pill is-region', activeEntry.region) : null,
      activeEntry.category ? el('span', 'qh-diary-meta-pill', activeEntry.category) : null,
      activeEntry.bondNote
        ? el('span', 'qh-diary-meta-pill is-bond-pov', `${activeEntry.bondNote.character}第一视角`)
        : null,
      out ? el('span', `qh-wax-stamp ${out.cls}`, out.text) : null,
      activeEntry.mood ? el('span', 'qh-diary-mood-stamp', `心境 · ${activeEntry.mood}`) : null,
    ]);
    page.append(metaRow);

    page.append(el('h2', 'qh-diary-entry-title', activeEntry.displayTitle || activeEntry.title || '无题随笔'));

    const bodyText = String(activeEntry.body || '').trim();
    const bodyWrap = el('div', 'qh-diary-body');
    if (bodyText) {
      bodyText.split(/\r?\n+/).forEach((para) => {
        const cleaned = para.trim();
        if (cleaned) bodyWrap.append(el('p', 'qh-diary-para', cleaned));
      });
    } else {
      bodyWrap.append(el('p', 'qh-diary-para is-muted', '（这篇日记还没有正文）'));
    }
    page.append(bodyWrap);

    if (activeEntry.note) {
      page.append(
        el('aside', 'qh-diary-margin-note', [
          el('span', 'qh-diary-margin-label', '页边角注'),
          el('p', 'qh-diary-margin-text', activeEntry.note),
        ]),
      );
    }

    if (activeEntry.bondNote) {
      const bn = activeEntry.bondNote;
      const tierBadge = bn.tier === 100 ? '100 终章' : (bn.tier === 50 ? '50 破冰' : '羁绊附记');
      page.append(
        el('aside', 'qh-diary-bond-note', [
          el('div', 'qh-diary-bond-head', [
            el('span', `qh-diary-bond-tier ${bn.tier === 100 ? 'is-100' : 'is-50'}`, tierBadge),
            el('span', 'qh-diary-bond-who', `${bn.character} · 内心评价`),
            activeEntry.date ? el('span', 'qh-diary-bond-date', activeEntry.date) : null,
          ]),
          bn.thought
            ? el('p', 'qh-diary-bond-thought', `“${bn.thought}”`)
            : null,
          bn.attitude
            ? el('div', 'qh-diary-bond-attitude', [
                el('span', 'qh-diary-bond-att-label', '关系定义'),
                el('span', 'qh-diary-bond-att-text', bn.attitude),
              ])
            : null,
        ]),
      );
    }

    if (sequels.length > 0) {
      const seqWrap = el('div', 'qh-diary-sequels');
      sequels.forEach((sq, sIdx) => {
        const sqCard = el('section', 'qh-diary-sequel', [
          el('div', 'qh-diary-sequel-head', [
            el('span', 'qh-diary-sequel-stamp', sq.tag || `续篇 ${sIdx + 1}`),
            sq.date ? el('span', 'qh-diary-sequel-date', sq.date) : null,
            sq.mood ? el('span', 'qh-diary-mood-chip', sq.mood) : null,
          ]),
        ]);
        const sqBody = el('div', 'qh-diary-sequel-body');
        String(sq.body || '')
          .trim()
          .split(/\r?\n+/)
          .forEach((p) => {
            const c = p.trim();
            if (c) sqBody.append(el('p', 'qh-diary-para', c));
          });
        sqCard.append(sqBody);
        seqWrap.append(sqCard);
      });
      page.append(seqWrap);
    }

    const pager = el('div', 'qh-diary-pager', [
      el(
        'button',
        'qh-btn qh-btn--sm qh-btn--paper',
        '← 上一篇',
        { type: 'button', disabled: !prevEntry },
        { click: () => prevEntry && onSelectIndex?.(entryKeyOf(prevEntry, activePos - 1)) },
      ),
      el('span', 'qh-diary-pager-num', `第 ${activePos + 1} / ${total} 篇`),
      el(
        'button',
        'qh-btn qh-btn--sm qh-btn--paper',
        '下一篇 →',
        { type: 'button', disabled: !nextEntry },
        { click: () => nextEntry && onSelectIndex?.(entryKeyOf(nextEntry, activePos + 1)) },
      ),
    ]);
    page.append(pager);
    return page;
  };

  if (compact) {
    // 移动端顶部仅留目录抽屉按钮，翻页统一保留在底部大拇指顺手位置
    const topBar = el('div', 'qh-diary-mobile-bar', [
      el(
        'button',
        'qh-btn qh-btn--sm qh-btn--paper' + (mobileIndexOpen ? ' is-active' : ''),
        mobileIndexOpen ? '收起目录 ▴' : `目录（${total} 篇）▾`,
        { type: 'button', 'aria-expanded': mobileIndexOpen ? 'true' : 'false' },
        { click: () => onToggleMobileIndex?.() },
      ),
    ]);
    return el('div', 'qh-mobile-scroll qh-pocket-diary', [
      topBar,
      mobileIndexOpen ? el('div', 'qh-diary-mobile-drawer', [buildIndexList()]) : null,
      buildEntryPage(),
    ]);
  }

  return el('div', 'qh-spread qh-spread--diary', [
    el('section', 'qh-page-sheet qh-page-left', [
      el('div', 'qh-sheet-head', [
        el('div', 'qh-sheet-head-main', [
          el('div', 'qh-sheet-kicker', 'HAND-JOURNAL INDEX · 手记目录'),
          el('h2', 'qh-sheet-title', '冒险日记归档'),
        ]),
        el('span', 'qh-sheet-badge', `${total} 篇`),
      ]),
      buildIndexList(),
    ]),
    el('div', 'qh-spine-crease', null, { 'aria-hidden': 'true' }),
    el('section', 'qh-page-sheet qh-page-right', [buildEntryPage()]),
  ]);
}

/** 渲染单条任务的预期收益区（剧情 6 栏启用专属 1+2+3 圆满奖励金字塔；其余保持原网格）。 */
export function renderQuestRewardsBox(
  item,
  { rewardDisplayMode = REWARD_DISPLAY_MODES.MYSTERY, questEditRewards = false, onCycleSlot } = {},
) {
  const rewardItems = Array.isArray(item.rewardItems) && item.rewardItems.length > 0
    ? item.rewardItems
    : (Array.isArray(item.rewards) ? item.rewards : []).map((rw, idx) => ({ slot: idx + 1, text: rw, claimed: false, lost: false }));
  const totalSlots = rewardItems.length || item.expectedSlots;
  const claimedCount = typeof item.claimedCount === 'number'
    ? item.claimedCount
    : rewardItems.filter((r) => r.claimed).length;
  const lostCount = typeof item.lostCount === 'number'
    ? item.lostCount
    : rewardItems.filter((r) => !r.claimed && r.lost).length;
  const isEmptyChainRewards = rewardItems.length === 0 && !!item.isEventChain;
  const isEmptyFormalRewards = rewardItems.length === 0 && !item.isEventChain && !!item.fromFormalOnly;
  const rewardTitle = isEmptyChainRewards
    ? '预期收益 · 随事件链揭晓'
    : (isEmptyFormalRewards
      ? '预期收益 · 随剧情揭晓'
      : (claimedCount > 0 && lostCount > 0
        ? `预期收益 · 共 ${totalSlots} 栏（兑现 ${claimedCount} · 失效 ${lostCount}）`
        : (lostCount > 0
          ? `预期收益 · 已失效 ${lostCount} / ${totalSlots} 栏`
          : (claimedCount > 0
            ? `预期收益 · 已兑现 ${claimedCount} / ${totalSlots} 栏`
            : `预期收益 · ${totalSlots} 栏`))));
  const canEditThisQuest = !!(questEditRewards && item.accepted && !item.fromFormalOnly && !item.isEventChain);
  const useMystery = rewardDisplayMode === REWARD_DISPLAY_MODES.MYSTERY && !canEditThisQuest;
  const rewardNote = item.isEventChain
    ? (rewardItems.length > 0 ? '事件链明面报酬 · 其余以实际推进为准' : '以事件链实际推进为准')
    : (item.fromFormalOnly
      ? (useMystery ? '来自原版任务列表 · 仅示品质' : '来自原版任务列表，只读展示')
      : (canEditThisQuest
        ? (rewardDisplayMode === REWARD_DISPLAY_MODES.MYSTERY
          ? '已临时展开明文：点击下方收益轮换（待获得 / 已兑现 ✓ / 已失效 ✕），可在「设置」关闭'
          : '修改模式：点击下方收益轮换（待获得 / 已兑现 ✓ / 已失效 ✕），可在「设置」关闭')
        : (questEditRewards
          ? '接取后可在修改模式中切换收益状态'
          : (useMystery ? '神秘预告 · 仅示品质 · 兑现揭晓' : '模糊预告 · 兑现打 ✓ · 错失标 ✕'))));

  const rewardHeadRight = el('div', 'qh-rewards-head-right', [
    canEditThisQuest
      ? el('span', 'qh-sheet-badge is-edit', '修改模式')
      : el('span', 'qh-quest-rewards-note', rewardNote),
  ]);

  const rewardBox = el('div', 'qh-quest-rewards' + (canEditThisQuest ? ' is-editing' : '') + (useMystery ? ' is-mystery-box' : ''));
  rewardBox.append(
    el('div', 'qh-quest-rewards-head', [
      el('span', 'qh-quest-rewards-title', rewardTitle),
      rewardHeadRight,
    ]),
  );
  if (canEditThisQuest) {
    rewardBox.append(el('div', 'qh-quest-rewards-subnote', rewardNote));
  }

  if (rewardItems.length > 0) {
    const isStoryPyramid = item.category === '剧情任务' && rewardItems.length === 6 && !item.fromFormalOnly;
    const renderMysterySlot = (rw, revealedList) => {
      const isClaimed = !!rw.claimed;
      const isLost = !isClaimed && !!rw.lost;
      const info = classifyRewardSlot(rw.text, {
        slot: rw.slot,
        category: item.category,
        rank: item.rank,
        totalSlots: rewardItems.length,
      });
      const cleanTxt = cleanRewardDisplayText(rw.text) || `收益 ${rw.slot || ''}`;
      const stateCls = isClaimed ? ' is-claimed' : (isLost ? ' is-lost' : ' is-open');
      const slotIdx = String(rw.slot).padStart(2, '0');
      const tip = isClaimed
        ? `已兑现（${info.fullLabel}）：${cleanTxt}`
        : (isLost ? `已错失 · ${info.fullLabel}` : `未知收益 · ${info.fullLabel}（兑现后揭晓）`);
      if (isClaimed) {
        revealedList.push({ slotIdx, info, text: cleanTxt });
      }
      const envStatus = isClaimed ? 'claimed' : (isLost ? 'lost' : 'open');
      const iconKind = inferEnvelopeIconKind(info, cleanTxt);
      return el(
        'div',
        `qh-mystery-slot is-tier-${info.tier}${stateCls}`,
        [
          createEnvelopeBgSvg(envStatus),
          envStatus === 'open' ? el('span', 'qh-env-seal-dot', null, { 'aria-hidden': 'true' }) : null,
          envStatus === 'claimed' ? el('span', 'qh-env-claimed-mark', '✓', { 'aria-hidden': 'true' }) : null,
          el('span', 'qh-mystery-idx', slotIdx),
          envStatus === 'lost' ? el('span', 'qh-env-lost-stamp', '已错失', { 'aria-hidden': 'true' }) : null,
          el('span', 'qh-mystery-tier', isClaimed ? `${info.label} · 已得` : info.label),
          createEnvelopeMiniIconSvg(iconKind),
        ],
        { title: tip, 'aria-label': tip, 'data-tier': info.tier },
      );
    };
    const renderPerfectMysteryBanner = (rw, revealedList) => {
      const isClaimed = !!rw.claimed;
      const isLost = !isClaimed && !!rw.lost;
      const info = classifyRewardSlot(rw.text, {
        slot: rw.slot,
        category: item.category,
        rank: item.rank,
        totalSlots: rewardItems.length,
      });
      const cleanTxt = cleanRewardDisplayText(rw.text) || `收益 ${rw.slot || ''}`;
      const stateCls = isClaimed ? ' is-claimed' : (isLost ? ' is-lost' : ' is-open');
      const slotIdx = String(rw.slot).padStart(2, '0');
      const desc = isClaimed
        ? `已圆满解锁：${cleanTxt}`
        : (isLost
          ? '本轮按普通完成或折损结算，圆满奖励已失效'
          : '达成明面与过程要求圆满结案解锁，普通完成该栏失效');
      const stateText = isClaimed ? '✓ 已兑现' : (isLost ? '✕ 已错失' : '待解锁');
      const tip = isClaimed
        ? `圆满奖励已兑现（${info.fullLabel}）：${cleanTxt}`
        : (isLost
          ? `圆满奖励已错失 · ${info.fullLabel}`
          : `圆满奖励 · ${info.fullLabel}（圆满结案解锁，普通完成该栏失效）`);
      if (isClaimed) {
        revealedList.push({ slotIdx, info, text: cleanTxt });
      }
      return el(
        'div',
        `qh-mystery-slot qh-reward-perfect-banner is-tier-${info.tier}${stateCls}`,
        [
          createPerfectMedalSvg(isClaimed ? '✓' : (isLost ? '✕' : '?')),
          el('div', 'qh-perfect-body', [
            el('div', 'qh-perfect-head', [
              el('span', 'qh-perfect-badge', '★ 圆满奖励'),
              el('span', 'qh-perfect-tier', isLost ? `${info.fullLabel} · 错失` : info.fullLabel),
            ]),
            el('div', 'qh-perfect-desc', desc),
          ]),
          el('span', `qh-perfect-state${stateCls}`, stateText),
        ],
        { title: tip, 'aria-label': tip, 'data-tier': info.tier, 'data-slot': String(rw.slot || 1) },
      );
    };
    const renderPlainChip = (rw, isPerfectBanner = false) => {
      const isClaimed = !!rw.claimed;
      const isLost = !isClaimed && !!rw.lost;
      const cleanTxt = cleanRewardDisplayText(rw.text) || `收益 ${rw.slot || ''}`;
      const stateCls = isClaimed ? ' is-claimed' : (isLost ? ' is-lost' : '');
      const perfectTierInfo = isPerfectBanner
        ? classifyRewardSlot(rw.text, {
            slot: rw.slot,
            category: item.category,
            rank: item.rank,
            totalSlots: rewardItems.length,
          })
        : null;
      const tierCls = perfectTierInfo ? ` is-tier-${perfectTierInfo.tier}` : '';
      const statusStamp = isClaimed
        ? el('span', 'qh-reward-stamp is-claimed', '✓')
        : (isLost ? el('span', 'qh-reward-stamp is-lost', '✕') : el('span', 'qh-reward-stamp is-open', '□'));
      const perfectSub = isClaimed
        ? '已圆满解锁兑现'
        : (isLost ? '普通完成或折损结算 · 该栏已失效' : '达成过程要求圆满结案解锁 · 普通完成该栏失效');
      const children = isPerfectBanner
        ? [
          statusStamp,
          el('div', 'qh-perfect-plain-body', [
            el('div', 'qh-perfect-plain-top', [
              el('span', 'qh-perfect-badge', '★ 圆满奖励'),
              el('span', 'qh-quest-reward-text', cleanTxt),
            ]),
            el('div', 'qh-perfect-plain-sub', perfectSub),
          ]),
        ]
        : [
          statusStamp,
          el('span', 'qh-quest-reward-idx', String(rw.slot).padStart(2, '0')),
          el('span', 'qh-quest-reward-text', cleanTxt),
        ];
      const baseCls = isPerfectBanner ? `qh-quest-reward-chip qh-reward-perfect-chip${tierCls}` : 'qh-quest-reward-chip';
      const extraAttrs = perfectTierInfo ? { 'data-tier': perfectTierInfo.tier } : null;
      if (canEditThisQuest) {
        const nextTitle = isClaimed
          ? '点击切换为已失效 ✕'
          : (isLost ? '点击恢复为待获得 □' : '点击标记为已兑现 ✓');
        return el(
          'button',
          `${baseCls} is-editable${stateCls}`,
          children,
          { type: 'button', title: nextTitle, ...(extraAttrs || {}) },
          {
            click: () => {
              if (typeof onCycleSlot === 'function') onCycleSlot(item.id, rw.slot, item.title);
            },
          },
        );
      }
      return el('div', `${baseCls}${stateCls}`, children, extraAttrs);
    };

    if (useMystery) {
      const revealedList = [];
      if (isStoryPyramid) {
        // 顶部通栏圆满奖励 + 下方固定 5 列单排信封（PC 5 列等宽，手机自动 3 列等宽排 3+2）
        const pyramid = el('div', 'qh-reward-pyramid is-mystery', [
          renderPerfectMysteryBanner(rewardItems[0], revealedList),
          el('div', 'qh-quest-reward-grid is-mystery is-cols-5', rewardItems.slice(1).map((rw) => renderMysterySlot(rw, revealedList))),
        ]);
        rewardBox.append(pyramid);
      } else {
        // 统一固定 5 列（PC 不足 5 格不拉伸；手机统一 3 列等宽）
        const mysteryGrid = el('div', 'qh-quest-reward-grid is-mystery');
        rewardItems.forEach((rw) => {
          mysteryGrid.append(renderMysterySlot(rw, revealedList));
        });
        rewardBox.append(mysteryGrid);
      }

      if (revealedList.length > 0) {
        const revBox = el('div', 'qh-mystery-revealed', [
          el('div', 'qh-mystery-revealed-head', `已揭晓战利品 · ${revealedList.length} 项`),
          el(
            'div',
            'qh-mystery-revealed-list',
            revealedList.map((entry) => el('div', `qh-mystery-revealed-item is-tier-${entry.info.tier}`, [
              el('span', 'qh-mystery-revealed-mark', '✓'),
              el('span', 'qh-mystery-revealed-idx', entry.slotIdx),
              el('span', 'qh-mystery-revealed-tag', entry.info.label),
              el('span', 'qh-mystery-revealed-text', entry.text),
            ])),
          ),
        ]);
        rewardBox.append(revBox);
      }
    } else if (isStoryPyramid) {
      const pyramid = el('div', 'qh-reward-pyramid is-plain', [
        renderPlainChip(rewardItems[0], true),
        el('div', 'qh-quest-reward-grid is-plain-mid', rewardItems.slice(1, 3).map((rw) => renderPlainChip(rw, false))),
        el('div', 'qh-quest-reward-grid is-plain-base', rewardItems.slice(3, 6).map((rw) => renderPlainChip(rw, false))),
      ]);
      rewardBox.append(pyramid);
    } else {
      const chips = el('div', 'qh-quest-reward-grid');
      rewardItems.forEach((rw) => {
        chips.append(renderPlainChip(rw, false));
      });
      rewardBox.append(chips);
    }
  } else if (isEmptyChainRewards) {
    rewardBox.append(
      el('div', 'qh-quest-reward-empty is-chain', '本任务承接自独立事件链，阶段报酬与最终收获以事件链实际推进为准。'),
    );
  } else if (isEmptyFormalRewards) {
    rewardBox.append(
      el('div', 'qh-quest-reward-empty', '以原版任务推进与实际发放为准。'),
    );
  } else {
    rewardBox.append(el('div', 'qh-quest-reward-empty', '待情报核实'));
  }

  return rewardBox;
}

export const MAX_NOTE_SELECTION = 5;

export const NOTE_ACTION_MODES = [
  { id: 'verify', label: '核实' },
  { id: 'show', label: '出示' },
  { id: 'prep', label: '准备' },
  { id: 'raw', label: '只插入词条' },
];

const NOTE_STATUS_META = {
  备忘: { cls: 'is-memo', label: '' },
  已核实: { cls: 'is-verified', label: '已核实' },
  已准备: { cls: 'is-prepared', label: '已准备' },
  已推翻: { cls: 'is-refuted', label: '已推翻' },
};

/** 构造 4 种固定单主语句式（核实 / 出示 / 准备 / 只插入词条）。 */
export function buildNoteActionText(actionKind, tags = []) {
  const cleanTags = (Array.isArray(tags) ? tags : [])
    .map((t) => String(t ?? '').trim())
    .filter(Boolean)
    .slice(0, MAX_NOTE_SELECTION);
  if (!cleanTags.length) return '';
  const quoted = cleanTags.map((t) => `「${t}」`).join('');
  if (actionKind === 'show') return `我把${quoted}拿给对方看。`;
  if (actionKind === 'prep') return `我已经按${quoted}做好准备，现在出发。`;
  if (actionKind === 'raw') return quoted;
  return cleanTags.length === 1
    ? `我想核实${quoted}这条线索。`
    : `我想核实${quoted}这几条线索。`;
}

/** 按首个选中条目的状态给出默认动作类型（素纸备忘默认只插入词条，不预设动作）。 */
export function defaultNoteActionKind(selectedNotes = []) {
  const first = Array.isArray(selectedNotes) && selectedNotes.length ? selectedNotes[0] : null;
  if (!first) return 'raw';
  if (first.status === '已准备') return 'prep';
  if (first.status === '已核实') return 'show';
  return 'raw';
}

/** 渲染单个任务的「行动笔记」便签墙（素纸备忘 + 成果印章：常驻完整展示，整张卡片可点勾选，修改模式支持两步确认删除）。 */
export function renderQuestNotesPane(
  item,
  {
    compact = false,
    editMode = false,
    seenSnapshot = null,
    selectedUids = null,
    confirmDeleteNote = '',
    isNoteUnreadFn = null,
    onToggleSelect,
    onToggleConfirmDelete,
    onDeleteNote,
  } = {},
) {
  const pane = el('div', 'qh-notes-pane' + (compact ? ' is-compact' : ''));
  const notes = Array.isArray(item?.notes) ? item.notes : [];
  const counts = item?.noteCounts || { total: 0, memo: 0, verified: 0, prepared: 0, refuted: 0 };
  const questKey = item?.notesKey || item?.stableNoteId || item?.id || '';
  const selSet = selectedUids instanceof Set ? selectedUids : new Set(Array.isArray(selectedUids) ? selectedUids : []);

  // PC 端迷你状态计数行（手机端 <=768px 隐藏且 compact 下不渲染多余 1 行摘要）
  if (!compact) {
    const bits = [];
    const memoCount = Number(counts.memo ?? counts.pending) || 0;
    if (memoCount > 0) bits.push(`${memoCount} 条备忘`);
    if (counts.verified > 0) bits.push(`${counts.verified} 已核实`);
    if (counts.prepared > 0) bits.push(`${counts.prepared} 已准备`);
    if (counts.refuted > 0) bits.push(`${counts.refuted} 已推翻`);
    if (bits.length > 0) {
      pane.append(
        el('div', 'qh-notes-mini-counts', [
          el('span', 'qh-notes-mini-text', bits.join(' · ')),
          el('span', 'qh-notes-pc-tip', `点选便签组合句式（最多 ${MAX_NOTE_SELECTION} 条）`),
        ]),
      );
    }
  }

  if (notes.length === 0) {
    pane.append(el('div', 'qh-notes-empty', '当前任务暂无行动笔记。'));
    return pane;
  }

  const board = el('div', 'qh-note-board' + (editMode ? ' is-edit-mode' : ''));
  const useTwoColMasonry = !compact && !editMode;
  const cols = useTwoColMasonry ? [el('div', 'qh-note-col'), el('div', 'qh-note-col')] : null;

  notes.forEach((note, idx) => {
    const noteUid = `${questKey}:${note.key}`;
    const isSelected = selSet.has(noteUid);
    const isUnread = typeof isNoteUnreadFn === 'function' ? Boolean(isNoteUnreadFn(seenSnapshot, questKey, note)) : false;
    const meta = NOTE_STATUS_META[note.status] || NOTE_STATUS_META['备忘'];
    const confirming = Boolean(editMode && !note.preset && confirmDeleteNote === noteUid);

    const row = el(
      'div',
      `qh-note-row ${meta.cls}${isSelected ? ' is-selected' : ''}${note.used ? ' is-used' : ''}${confirming ? ' is-confirming' : ''}`,
      null,
      {
        'data-note-uid': noteUid,
        'data-note-key': note.key,
        style: `--qh-note-order: ${idx};`,
        role: 'checkbox',
        tabindex: '0',
        'aria-checked': isSelected ? 'true' : 'false',
        'aria-label': meta.label ? `${meta.label}：${note.tag}` : note.tag,
      },
      {
        click: (ev) => {
          if (ev.target && typeof ev.target.closest === 'function' && ev.target.closest('.qh-trait-actions')) {
            return;
          }
          onToggleSelect?.(item, note, row);
        },
        keydown: (ev) => {
          if (ev.key !== 'Enter' && ev.key !== ' ') return;
          if (ev.target && typeof ev.target.closest === 'function' && ev.target.closest('.qh-trait-actions')) {
            return;
          }
          ev.preventDefault?.();
          onToggleSelect?.(item, note, row);
        },
      },
    );

    const topBar = el('div', 'qh-note-row-top');
    const leftMeta = el('div', 'qh-note-row-badges', [
      el('span', 'qh-note-check', isSelected ? '✓' : '', { 'aria-hidden': 'true' }),
      el('span', 'qh-note-tag', note.tag),
      note.status === '已准备' && note.used ? el('span', 'qh-note-used-pill', '已用') : null,
      isUnread ? el('span', 'qh-note-unread-dot', null, { title: '新线索 / 状态更新', 'aria-label': '未读' }) : null,
    ]);
    if (meta.label) {
      const rightMeta = el('div', 'qh-note-row-right', [
        el('span', `qh-note-status ${meta.cls}`, meta.label),
      ]);
      topBar.append(leftMeta, rightMeta);
    } else {
      topBar.append(leftMeta);
    }

    const detailWrap = el('div', 'qh-note-detail');

    if (note.status === '已推翻' && (note.oldClaim || note.refuteReason)) {
      const refutedBody = el('div', 'qh-note-body qh-note-body--refuted', [
        note.oldClaim ? el('del', 'qh-note-old-claim', note.oldClaim) : null,
        note.oldClaim && note.refuteReason ? el('span', 'qh-note-arrow', ' → ') : null,
        note.refuteReason ? el('span', 'qh-note-refute-reason', note.refuteReason) : null,
      ]);
      detailWrap.append(refutedBody);
    } else if (note.content) {
      detailWrap.append(el('div', 'qh-note-body', note.content));
    }

    const detailFoot = el('div', 'qh-note-detail-foot');
    if (note.source) {
      detailFoot.append(el('span', 'qh-note-source-foot', `来自 · ${note.source}`));
    }
    if (editMode && !note.preset) {
      const acts = el('div', 'qh-trait-actions');
      if (confirming) {
        acts.append(
          el(
            'button',
            'qh-trait-btn is-confirm',
            '确认删除',
            { type: 'button' },
            {
              click: (ev) => {
                ev.stopPropagation();
                onDeleteNote?.(questKey, note.key);
              },
            },
          ),
          el(
            'button',
            'qh-trait-btn is-cancel',
            '取消',
            { type: 'button' },
            {
              click: (ev) => {
                ev.stopPropagation();
                onToggleConfirmDelete?.('');
              },
            },
          ),
        );
      } else {
        acts.append(
          el(
            'button',
            'qh-trait-btn is-delete',
            '删除',
            { type: 'button' },
            {
              click: (ev) => {
                ev.stopPropagation();
                onToggleConfirmDelete?.(noteUid);
              },
            },
          ),
        );
      }
      detailFoot.append(acts);
    }
    if (detailFoot.children.length > 0) {
      detailWrap.append(detailFoot);
    }

    row.append(topBar, detailWrap);
    if (cols) {
      cols[idx % 2].append(row);
    } else {
      board.append(row);
    }
  });

  if (cols) {
    board.append(cols[0], cols[1]);
  }

  pane.append(board);
  return pane;
}

/**
 * 渲染底部固定行动笔记操作栏（挂载在 .qh-page-right 或 .qh-mobile-scroll 直接子节点上，避免被卡片 overflow:hidden 截断）。
 * 未勾选条目时默认隐身，勾选 >= 1 条后自动浮现；提供 _sync() 原地更新，勾选或切换动作无需整页重绘。
 */
export function renderNotesStickyBar({
  compact = false,
  visible = false,
  selectedNotes = [],
  actionKind = 'verify',
  onSelectAction,
  onAppend,
  onCopy,
  onClear,
} = {}) {
  const bar = el('div', 'qh-notes-sticky-bar' + (compact ? ' is-compact' : ''));
  const activeWrap = el('div', 'qh-notes-sticky-active');

  const modeRow = el('div', 'qh-notes-mode-row');
  const modeBtns = new Map();
  NOTE_ACTION_MODES.forEach((m) => {
    const btn = el(
      'button',
      'qh-notes-mode-btn',
      m.label,
      { type: 'button', 'data-note-action': m.id, 'aria-pressed': 'false' },
      { click: () => onSelectAction?.(m.id) },
    );
    modeBtns.set(m.id, btn);
    modeRow.append(btn);
  });

  const previewEl = el('div', 'qh-notes-preview');
  const btnRow = el('div', 'qh-notes-action-btns');

  const appendBtn = el(
    'button',
    `qh-btn qh-btn--sm ${compact ? 'qh-btn--paper' : 'qh-btn--teal'} qh-notes-append-btn`,
    '追加到输入框',
    { type: 'button', title: '安全追加到聊天输入框末尾，不会自动发送' },
    { click: () => onAppend?.() },
  );
  const copyBtn = el(
    'button',
    `qh-btn qh-btn--sm ${compact ? 'qh-btn--teal' : 'qh-btn--paper'} qh-notes-copy-btn`,
    '复制这句',
    { type: 'button', title: '复制组合后的句式到剪贴板' },
    { click: () => onCopy?.() },
  );
  const clearBtn = el(
    'button',
    'qh-btn qh-btn--sm qh-btn--ghost-ink qh-notes-clear-btn',
    '清空',
    { type: 'button' },
    { click: () => onClear?.() },
  );

  // 移动端以「复制这句」作为首要出口，PC 端以「追加到输入框」作为首要出口
  if (compact) {
    btnRow.append(copyBtn, appendBtn, clearBtn);
  } else {
    btnRow.append(appendBtn, copyBtn, clearBtn);
  }

  activeWrap.append(modeRow, previewEl, btnRow);
  bar.append(activeWrap);

  const sync = (nextSelected, nextAction, nextVisible) => {
    const list = Array.isArray(nextSelected) ? nextSelected : [];
    const hasSel = list.length > 0;
    const show = Boolean(nextVisible) && hasSel;
    bar.hidden = !show;
    if (!show) return;
    const kind = nextAction || defaultNoteActionKind(list);
    modeBtns.forEach((btn, id) => {
      const active = id === kind;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    const textPreview = buildNoteActionText(kind, list.map((n) => n.tag));
    previewEl.textContent = textPreview;
    clearBtn.textContent = `清空 (${list.length})`;
  };

  bar._sync = sync;
  sync(selectedNotes, actionKind, visible);
  return bar;
}

const FOCUS_QUICK_IDEAS = [
  '黑市地下悬赏',
  '反派劫掠渗透',
  '清剿魔物巢穴',
  '稀材采掘锻造',
  '秘境异常探索',
  '工坊商贸经营',
];

const STANCE_OPTIONS = [
  {
    key: 'auto',
    label: '随人设自动',
    hint: '按当前角色身份、职业专长与近期实际行事倾向自然切换明面委托或地下机会（新档默认）',
  },
  {
    key: 'order',
    label: '常规秩序',
    hint: '锁定城镇公开告示、守序冒险与常规地区委托生态',
  },
  {
    key: 'underworld',
    label: '地下与反派',
    hint: '强制切向黑市悬赏、地下密托、无雇主主动机会与双向词条颠覆（21 骨架全保留，仅切渠道与演绎视角）',
  },
];

/** 渲染「委托定制」二级页与「词条明细」宽幅三级页（共享草稿，逐级返回）。 */
export function renderPrefsResetModal({ onConfirm } = {}) {
  return el(
    'div',
    'qh-prefs-reset-dialog',
    [
      el('div', 'qh-prefs-reset-head', [
        el('span', 'qh-prefs-reset-badge', '重要更新提醒'),
        el('h2', 'qh-prefs-reset-title', '委托定制规则已升级，原有偏好已重置'),
      ]),
      el('div', 'qh-prefs-reset-body', [
        el(
          'p',
          'qh-prefs-reset-lead',
          '为避免旧版配置与新版生成规则冲突，你原有的默认偏好、自定义命名方案及当前存档的旧偏好已自动恢复为默认均衡。',
        ),
        el('div', 'qh-prefs-reset-points', [
          el(
            'div',
            'qh-prefs-reset-point',
            `微词条现已划分为「演出」与「博弈」两类，剧情任务优先采用 1 演出 + 1 博弈搭配，最低保留调整为总计 ≥ ${MIN_ENABLED_MICROS} 个（演出 ≥ ${MIN_ENABLED_PERFORMANCE_MICROS}、博弈 ≥ ${MIN_ENABLED_TACTICAL_MICROS}）。`,
          ),
          el(
            'div',
            'qh-prefs-reset-point',
            '如需个性化定制，可随时点击委托板右上角的「委托定制」按新分类重新配置。',
          ),
        ]),
      ]),
      el('div', 'qh-prefs-reset-actions', [
        el(
          'button',
          'qh-btn qh-btn--teal qh-prefs-reset-confirm',
          '我知道了',
          { type: 'button', 'aria-label': '我知道了，关闭升级提醒弹窗' },
          { click: () => onConfirm?.() },
        ),
      ]),
    ],
    { role: 'alertdialog', 'aria-modal': 'true', 'aria-label': '委托定制规则升级提醒' },
  );
}

export function renderQuestCustomizeView({
  focus = { text: '', mode: 'long', active: false },
  focusDraftText = null,
  focusDraftMode = null,
  stance = 'auto',
  rescanState = null,
  savedPrefs,
  draftPrefs,
  prefsDetailOpen = false,
  hasUnsavedPrefs = false,
  compact = false,
  customPresets = [],
  custPresetPanel = '',
  custPresetNameDraft = '',
  custRenamingId = '',
  custExportMode = 'single',
  custIoText = '',
  custIoError = '',
  custConfirmDeleteId = '',
  onBack,
  onBackDetail,
  onStanceChange,
  onFocusDraftChange,
  onFocusModeChange,
  onFocusCompose,
  onFocusSave,
  onFocusClear,
  onRescanFromCustomize,
  onCancelRescanFromCustomize,
  onUpdateDraftPrefs,
  onApplyPreset,
  onToggleDetail,
  onSavePrefs,
  onResetPrefs,
  onCancelFocusEsc,
  onOpenCustomPanel,
  onCustomNameDraftChange,
  onCustomPresetSave,
  onCustomPresetApply,
  onCustomPresetDeleteRequest,
  onCustomPresetDeleteConfirm,
  onCustomExportModeChange,
  onCustomExportCopy,
  onCustomExportDownload,
  onCustomIoTextChange,
  onCustomImportSubmit,
  onCustomImportFile,
} = {}) {
  const curFocusText = focusDraftText !== null ? focusDraftText : (focus.active ? focus.text : '');
  const curFocusMode = focusDraftMode || (focus.active && focus.mode === 'once' ? 'once' : 'long');
  const prefs = normalizeQuestGenPrefs(draftPrefs || savedPrefs);
  const savedNorm = normalizeQuestGenPrefs(savedPrefs);
  const validation = validateQuestGenPrefs(prefs);
  const summaryText = summarizeQuestGenPrefs(savedNorm);

  const disabledSkSet = new Set(prefs.disabledSkeletons);
  const disabledMcSet = new Set(prefs.disabledMicros);
  const enabledSkCount = SKELETON_CATALOG.filter(
    (s) => prefs.groups[s.group] !== PREF_GROUP_MODES.OFF && !disabledSkSet.has(s.tag),
  ).length;
  const microRoleCounts = countEnabledMicroRoles(prefs);
  const enabledMcCount = microRoleCounts.total;
  const enabledPerfCount = microRoleCounts.performance;
  const enabledTactCount = microRoleCounts.tactical;

  const makeTopBar = (backLabel, titleText, backHandler, extraBackCls = '') => el('div', 'qh-cust-topbar', [
    el(
      'button',
      `qh-btn qh-btn--xs qh-btn--paper qh-cust-back-btn${extraBackCls ? ` ${extraBackCls}` : ''}`,
      backLabel,
      { type: 'button' },
      { click: () => backHandler?.() },
    ),
    el('div', 'qh-cust-topbar-title', titleText),
    el(
      'span',
      'qh-cust-topbar-pill' + (hasUnsavedPrefs ? ' is-dirty' : (!isDefaultQuestGenPrefs(savedNorm) ? ' is-active' : '')),
      hasUnsavedPrefs ? '风格有未保存调整' : summaryText,
    ),
  ]);

  const toggleGroupMode = (groupKey, mode) => {
    const next = normalizeQuestGenPrefs(prefs);
    next.groups[groupKey] = mode;
    if (mode !== PREF_GROUP_MODES.OFF) {
      const groupSks = SKELETON_CATALOG.filter((s) => s.group === groupKey);
      if (groupSks.length > 0 && groupSks.every((s) => next.disabledSkeletons.includes(s.tag))) {
        const groupSkTags = new Set(groupSks.map((s) => s.tag));
        next.disabledSkeletons = next.disabledSkeletons.filter((t) => !groupSkTags.has(t));
      }
    }
    onUpdateDraftPrefs?.(next);
  };

  const toggleSkeleton = (sk) => {
    const next = normalizeQuestGenPrefs(prefs);
    const groupSks = SKELETON_CATALOG.filter((s) => s.group === sk.group);
    if (next.groups[sk.group] === PREF_GROUP_MODES.OFF) {
      next.groups[sk.group] = PREF_GROUP_MODES.NORMAL;
      const keepDisabled = new Set(next.disabledSkeletons);
      for (const item of groupSks) {
        if (item.tag === sk.tag) keepDisabled.delete(item.tag);
        else keepDisabled.add(item.tag);
      }
      next.disabledSkeletons = SKELETON_CATALOG.map((s) => s.tag).filter((t) => keepDisabled.has(t));
      onUpdateDraftPrefs?.(next);
      return;
    }
    const idx = next.disabledSkeletons.indexOf(sk.tag);
    if (idx >= 0) {
      next.disabledSkeletons.splice(idx, 1);
    } else {
      next.disabledSkeletons.push(sk.tag);
      if (groupSks.every((s) => next.disabledSkeletons.includes(s.tag))) {
        next.groups[sk.group] = PREF_GROUP_MODES.OFF;
      }
    }
    onUpdateDraftPrefs?.(next);
  };

  const toggleMicro = (mc) => {
    const next = normalizeQuestGenPrefs(prefs);
    const idx = next.disabledMicros.indexOf(mc.tag);
    if (idx >= 0) next.disabledMicros.splice(idx, 1);
    else next.disabledMicros.push(mc.tag);
    onUpdateDraftPrefs?.(next);
  };

  const makePresetRow = () => el('div', 'qh-cust-presets', PREF_PRESETS.map((preset) => {
    const active = isMatchingPreset(prefs, preset.key);
    return el(
      'button',
      'qh-cust-preset-btn' + (active ? ' is-active' : ''),
      preset.label,
      { type: 'button', title: preset.desc, 'aria-pressed': active ? 'true' : 'false' },
      { click: () => onApplyPreset?.(preset.prefs) },
    );
  }));

  const makeSaveBar = () => el('div', 'qh-cust-save-bar', [
    el(
      'button',
      'qh-btn qh-btn--sm qh-btn--teal qh-cust-save-btn',
      hasUnsavedPrefs ? '保存风格偏好 *' : '保存风格偏好',
      { type: 'button', disabled: !validation.ok },
      { click: () => onSavePrefs?.(prefs) },
    ),
    el(
      'button',
      'qh-btn qh-btn--sm qh-btn--paper qh-cust-reset-btn',
      '恢复全部均衡',
      { type: 'button', disabled: isDefaultQuestGenPrefs(prefs) && !hasUnsavedPrefs },
      { click: () => onResetPrefs?.() },
    ),
  ]);

  const matchedCustomPreset = Array.isArray(customPresets)
    ? customPresets.find((cp) => cp && isMatchingQuestPrefs(prefs, cp.prefs))
    : null;

  const makeCustomPresetsSection = () => {
    const safePresets = Array.isArray(customPresets) ? customPresets : [];
    const renamingEntry = custRenamingId
      ? safePresets.find((cp) => cp && cp.id === custRenamingId)
      : null;

    let ioBox = null;
    if (custPresetPanel === 'save') {
      const nameInput = el(
        'input',
        'qh-cust-name-input',
        null,
        {
          type: 'text',
          maxlength: '24',
          value: custPresetNameDraft || '',
          placeholder: '输入方案名称（如：轻松种田流 / 暗杀潜行）',
          'aria-label': '自定义方案名称输入',
        },
        {
          input: (ev) => onCustomNameDraftChange?.(ev.target.value),
          keydown: (ev) => {
            if (ev.isComposing || ev.keyCode === 229) {
              if (ev.key === 'Escape') ev.stopPropagation();
              return;
            }
            if (ev.key === 'Enter') {
              ev.preventDefault();
              onCustomPresetSave?.(nameInput.value, custRenamingId);
            } else if (ev.key === 'Escape') {
              ev.stopPropagation();
              onOpenCustomPanel?.('');
            }
          },
        },
      );
      ioBox = el('div', 'qh-cust-io-box', [
        el(
          'div',
          'qh-cust-io-title',
          renamingEntry
            ? `重命名方案「${renamingEntry.name}」`
            : '存为命名方案（全局浏览器缓存，刷新不丢、跨存档可用；同名则覆盖更新）',
        ),
        el('div', 'qh-cust-io-name-row', [
          nameInput,
          el(
            'button',
            'qh-btn qh-btn--xs qh-btn--teal qh-cust-name-confirm',
            renamingEntry ? '确认改名' : '确定保存',
            { type: 'button' },
            { click: () => onCustomPresetSave?.(nameInput.value, custRenamingId) },
          ),
          el(
            'button',
            'qh-btn qh-btn--xs qh-btn--paper qh-cust-io-cancel',
            '取消',
            { type: 'button' },
            { click: () => onOpenCustomPanel?.('') },
          ),
        ]),
        custIoError ? el('div', 'qh-cust-io-error', custIoError) : null,
      ]);
    } else if (custPresetPanel === 'export') {
      const exportModeNow = custExportMode === 'all' && safePresets.length > 0 ? 'all' : 'single';
      const exportName = matchedCustomPreset?.name || custPresetNameDraft || summarizeQuestGenPrefs(prefs) || '自定义委托方案';
      const singleExportBlocked = exportModeNow === 'single' && !validation.ok;
      const payload = custIoText || exportQuestPrefsBundle({
        mode: exportModeNow,
        name: exportName,
        prefs,
        presets: safePresets,
      });
      const exportTextarea = el(
        'textarea',
        'qh-cust-io-textarea',
        null,
        {
          rows: '4',
          readonly: 'readonly',
          'aria-label': '导出的委托定制配置代码',
        },
        {
          click: (ev) => {
            if (typeof ev.target.select === 'function') ev.target.select();
          },
          keydown: (ev) => {
            if (ev.key === 'Escape') {
              ev.stopPropagation();
              onOpenCustomPanel?.('');
            }
          },
        },
      );
      exportTextarea.value = payload;

      ioBox = el('div', 'qh-cust-io-box', [
        el('div', 'qh-cust-io-head', [
          el('span', 'qh-cust-io-title', '导出配置（已生成便携 JSON，刷新或跨设备可随时导入）'),
          safePresets.length > 0
            ? el('div', 'qh-cust-export-modes', [
              el(
                'button',
                'qh-cust-export-mode-btn' + (exportModeNow === 'single' ? ' is-active' : ''),
                '当前方案',
                { type: 'button' },
                { click: () => onCustomExportModeChange?.('single') },
              ),
              el(
                'button',
                'qh-cust-export-mode-btn' + (exportModeNow === 'all' ? ' is-active' : ''),
                `全部命名方案 (${safePresets.length})`,
                { type: 'button' },
                { click: () => onCustomExportModeChange?.('all') },
              ),
            ])
            : null,
        ]),
        exportTextarea,
        singleExportBlocked
          ? el('div', 'qh-cust-io-error', '当前草稿未通过底线校验，直接导出后再导入会被拦截；请先满足下方校验要求或切换「全部命名方案」。')
          : null,
        el('div', 'qh-cust-io-actions', [
          el(
            'button',
            'qh-btn qh-btn--xs qh-btn--teal qh-cust-export-copy',
            '复制到剪贴板',
            { type: 'button', disabled: singleExportBlocked },
            { click: () => onCustomExportCopy?.(payload) },
          ),
          el(
            'button',
            'qh-btn qh-btn--xs qh-btn--paper qh-cust-export-download',
            '下载 .json 文件',
            { type: 'button', disabled: singleExportBlocked },
            { click: () => onCustomExportDownload?.(payload, exportModeNow === 'all' ? '全部方案' : exportName) },
          ),
          el(
            'button',
            'qh-btn qh-btn--xs qh-btn--paper qh-cust-io-cancel',
            '收起',
            { type: 'button' },
            { click: () => onOpenCustomPanel?.('') },
          ),
        ]),
      ]);
    } else if (custPresetPanel === 'import') {
      const importTextarea = el(
        'textarea',
        'qh-cust-io-textarea',
        null,
        {
          rows: '4',
          placeholder: '在此粘贴导出的 JSON 配置代码，或点击下方「选择 .json 文件」读取…',
          'aria-label': '粘贴导入的委托定制配置代码',
        },
        {
          input: (ev) => onCustomIoTextChange?.(ev.target.value),
          keydown: (ev) => {
            if (ev.isComposing || ev.keyCode === 229) {
              if (ev.key === 'Escape') ev.stopPropagation();
              return;
            }
            if (ev.key === 'Escape') {
              ev.stopPropagation();
              onOpenCustomPanel?.('');
            }
          },
        },
      );
      importTextarea.value = custIoText || '';

      const fileInput = el(
        'input',
        'qh-cust-import-file-input',
        null,
        {
          type: 'file',
          accept: '.json,application/json,text/plain',
          hidden: '',
          'aria-label': '选择导入的配置文件',
        },
        {
          change: (ev) => {
            const file = ev.target.files?.[0];
            if (file) onCustomImportFile?.(file);
            ev.target.value = '';
          },
        },
      );

      ioBox = el('div', 'qh-cust-io-box', [
        el('div', 'qh-cust-io-title', '导入配置（支持单套配置或全部方案包；自动校验底线并存入我的方案库）'),
        importTextarea,
        fileInput,
        custIoError ? el('div', 'qh-cust-io-error', custIoError) : null,
        el('div', 'qh-cust-io-actions', [
          el(
            'button',
            'qh-btn qh-btn--xs qh-btn--paper qh-cust-import-file-btn',
            '选择 .json 文件',
            { type: 'button' },
            { click: () => fileInput.click() },
          ),
          el(
            'button',
            'qh-btn qh-btn--xs qh-btn--teal qh-cust-import-submit',
            '导入并应用',
            { type: 'button' },
            { click: () => onCustomImportSubmit?.(importTextarea.value) },
          ),
          el(
            'button',
            'qh-btn qh-btn--xs qh-btn--paper qh-cust-io-cancel',
            '取消',
            { type: 'button' },
            { click: () => onOpenCustomPanel?.('') },
          ),
        ]),
      ]);
    }

    return el('div', 'qh-cust-mypresets-wrap', [
      el('div', 'qh-cust-mypresets-bar', [
        el('span', 'qh-cust-mypresets-label', '我的方案：'),
        el('div', 'qh-cust-mypresets-list', safePresets.length > 0
          ? safePresets.map((cp) => {
            const matched = isMatchingQuestPrefs(prefs, cp.prefs);
            const confirmingDel = custConfirmDeleteId === cp.id;
            return el('div', 'qh-cust-mypreset-group' + (matched ? ' is-active' : ''), [
              el(
                'button',
                'qh-cust-my-preset-btn' + (matched ? ' is-active' : ''),
                cp.name,
                {
                  type: 'button',
                  title: `${summarizeQuestGenPrefs(cp.prefs)}（点击立即应用到当前草稿）`,
                  'aria-pressed': matched ? 'true' : 'false',
                },
                { click: () => onCustomPresetApply?.(cp) },
              ),
              el(
                'button',
                'qh-cust-my-preset-op qh-cust-my-preset-rename',
                '✎',
                { type: 'button', title: `重命名「${cp.name}」`, 'aria-label': `重命名 ${cp.name}` },
                { click: () => onOpenCustomPanel?.('save', { renamingId: cp.id, name: cp.name }) },
              ),
              el(
                'button',
                'qh-cust-my-preset-op is-danger' + (confirmingDel ? ' is-confirm' : ''),
                confirmingDel ? '删?' : '×',
                {
                  type: 'button',
                  title: confirmingDel ? `再次点击确认删除「${cp.name}」` : `删除「${cp.name}」`,
                  'aria-label': confirmingDel ? `确认删除 ${cp.name}` : `删除 ${cp.name}`,
                },
                {
                  click: () => {
                    if (confirmingDel) onCustomPresetDeleteConfirm?.(cp.id);
                    else onCustomPresetDeleteRequest?.(cp.id);
                  },
                },
              ),
            ]);
          })
          : [el('span', 'qh-cust-mypresets-empty', '暂无，可将当前偏好命名保存或导入配置')]),
        el('div', 'qh-cust-mypreset-actions', [
          el(
            'button',
            'qh-cust-io-trigger qh-cust-save-named-btn' + (custPresetPanel === 'save' && !custRenamingId ? ' is-active' : ''),
            '+ 存当前',
            {
              type: 'button',
              disabled: !validation.ok,
              title: validation.ok ? '将当前自定义配置命名保存为方案（刷新不丢）' : validation.error,
            },
            {
              click: () => onOpenCustomPanel?.(
                custPresetPanel === 'save' && !custRenamingId ? '' : 'save',
                { renamingId: '', name: matchedCustomPreset?.name || '' },
              ),
            },
          ),
          el(
            'button',
            'qh-cust-io-trigger qh-cust-export-open-btn' + (custPresetPanel === 'export' ? ' is-active' : ''),
            '导出',
            {
              type: 'button',
              disabled: !validation.ok && safePresets.length === 0,
              title: '导出配置代码或 .json 文件',
            },
            { click: () => onOpenCustomPanel?.(custPresetPanel === 'export' ? '' : 'export') },
          ),
          el(
            'button',
            'qh-cust-io-trigger qh-cust-import-open-btn' + (custPresetPanel === 'import' ? ' is-active' : ''),
            '导入',
            { type: 'button', title: '从配置代码或 .json 文件导入方案' },
            { click: () => onOpenCustomPanel?.(custPresetPanel === 'import' ? '' : 'import') },
          ),
        ]),
      ]),
      ioBox,
    ]);
  };

  if (prefsDetailOpen) {
    const detailTopBar = makeTopBar(
      '← 返回上一级',
      '词条明细配置 · 主轴骨架与正交微词条',
      () => (onBackDetail ? onBackDetail() : onToggleDetail?.()),
      'qh-cust-detail-back-btn',
    );

    const detailToolbar = el('div', 'qh-cust-detail-toolbar', [
      el('div', 'qh-cust-detail-toolbar-row', [
        el('div', 'qh-cust-detail-presets-wrap', [
          el('span', 'qh-cust-detail-presets-label', '一键预设：'),
          makePresetRow(),
        ]),
        makeSaveBar(),
      ]),
      makeCustomPresetsSection(),
      !validation.ok ? renderNoteCallout(validation.error, 'warn') : null,
    ]);

    const skeletonWarn = !validation.ok && String(validation.error || '').startsWith('主轴骨架校验未通过');
    const microWarn = !validation.ok && String(validation.error || '').startsWith('微词条校验未通过');

    const skeletonCol = el('div', 'qh-cust-subblock qh-cust-detail-pane', [
      el('div', 'qh-cust-detail-pane-head', [
        el('div', 'qh-cust-detail-pane-title-row', [
          el('div', 'qh-sheet-kicker', 'MAIN SKELETONS · 主轴骨架'),
          el('span', 'qh-cust-count-badge' + (skeletonWarn ? ' is-warn' : ''), `已启用 ${enabledSkCount}/${SKELETON_CATALOG.length}`),
        ]),
        el('div', 'qh-cust-subhead', '关闭某大类时整组骨架停用；点击单个停用骨架可单独恢复并重新启用该大类。'),
      ]),
      ...PREF_GROUPS.map((g) => {
        const groupOff = prefs.groups[g.key] === PREF_GROUP_MODES.OFF;
        const list = SKELETON_CATALOG.filter((s) => s.group === g.key);
        return el('div', 'qh-cust-tag-row', [
          el('div', 'qh-cust-tag-group-label', [
            el('span', null, g.label),
            groupOff ? el('span', 'qh-cust-off-tip', '主轴已关') : null,
          ]),
          el('div', 'qh-cust-tag-grid qh-cust-tag-grid--wide', list.map((sk) => {
            const enabled = !groupOff && !disabledSkSet.has(sk.tag);
            const scopeTag = sk.scope === 'both' ? '全' : (sk.scope === 'story' ? '剧情' : '本地');
            return el(
              'button',
              'qh-cust-tag-chip' + (enabled ? ' is-on' : ' is-off') + (groupOff ? ' is-group-off' : ''),
              [
                el('span', 'qh-cust-tag-name', sk.tag),
                el('span', 'qh-cust-tag-scope', scopeTag),
              ],
              {
                type: 'button',
                title: `${sk.summary}（点击${enabled ? '停用' : '启用'}）`,
                'aria-pressed': enabled ? 'true' : 'false',
              },
              { click: () => toggleSkeleton(sk) },
            );
          })),
        ]);
      }),
    ]);

    const microCol = el('div', 'qh-cust-subblock qh-cust-detail-pane', [
      el('div', 'qh-cust-detail-pane-head', [
        el('div', 'qh-cust-detail-pane-title-row', [
          el('div', 'qh-sheet-kicker', 'ORTHOGONAL MICROS · 正交微词条'),
          el('div', 'qh-cust-count-group', [
            el('span', 'qh-cust-count-badge' + (microWarn || enabledMcCount < MIN_ENABLED_MICROS ? ' is-warn' : ''), `已启用 ${enabledMcCount}/${MICRO_CATALOG.length}`),
            el(
              'span',
              'qh-cust-count-badge is-role-perf' + (enabledPerfCount < MIN_ENABLED_PERFORMANCE_MICROS ? ' is-warn' : ''),
              `演出 ${enabledPerfCount}/${microRoleCounts.maxPerformance}`,
            ),
            el(
              'span',
              'qh-cust-count-badge is-role-tact' + (enabledTactCount < MIN_ENABLED_TACTICAL_MICROS ? ' is-warn' : ''),
              `博弈 ${enabledTactCount}/${microRoleCounts.maxTactical}`,
            ),
          ]),
        ]),
        el('div', 'qh-cust-subhead', `与大类关闭解耦，可任意单选并混搭；剧情任务优先 1 演出 + 1 博弈搭配，至少保留 ${MIN_ENABLED_MICROS} 个（演出 ≥ ${MIN_ENABLED_PERFORMANCE_MICROS}、博弈 ≥ ${MIN_ENABLED_TACTICAL_MICROS}）。`),
      ]),
      ...MICRO_DISPLAY_GROUPS.map((mg) => {
        const groupOff = mg.key !== 'common' && prefs.groups[mg.key] === PREF_GROUP_MODES.OFF;
        const list = MICRO_CATALOG.filter((m) => m.group === mg.key);
        return el('div', 'qh-cust-tag-row', [
          el('div', 'qh-cust-tag-group-label', [
            el('span', null, mg.label),
            groupOff ? el('span', 'qh-cust-indep-tip', '主轴已关 · 词条独立可用') : null,
          ]),
          el('div', 'qh-cust-tag-grid qh-cust-tag-grid--wide', list.map((mc) => {
            const enabled = !disabledMcSet.has(mc.tag);
            const isPerf = mc.role === MICRO_ROLES.PERFORMANCE;
            const roleLabel = MICRO_ROLE_LABELS[mc.role] || '演出';
            return el(
              'button',
              'qh-cust-tag-chip' + (enabled ? ' is-on' : ' is-off'),
              [
                el('span', 'qh-cust-tag-name', mc.tag),
                el('span', 'qh-cust-tag-role ' + (isPerf ? 'is-performance' : 'is-tactical'), roleLabel),
              ],
              {
                type: 'button',
                title: `[${roleLabel}] ${mc.summary}（点击${enabled ? '停用' : '启用'}）`,
                'aria-pressed': enabled ? 'true' : 'false',
              },
              { click: () => toggleMicro(mc) },
            );
          })),
        ]);
      }),
    ]);

    if (compact) {
      return el('div', 'qh-mobile-scroll qh-pocket-customize qh-pocket-cust-detail', [
        detailTopBar,
        detailToolbar,
        el('div', 'qh-cust-detail-pocket-body', [
          skeletonCol,
          el('div', 'qh-setting-divider'),
          microCol,
        ]),
      ]);
    }

    return el('div', 'qh-customize-wrap qh-customize-detail-wrap', [
      detailTopBar,
      detailToolbar,
      el('div', 'qh-spread qh-spread--customize qh-spread--cust-detail', [
        el('section', 'qh-page-sheet qh-page-left qh-cust-detail-col', [skeletonCol]),
        el('div', 'qh-spine-crease', null, { 'aria-hidden': 'true' }),
        el('section', 'qh-page-sheet qh-page-right qh-cust-detail-col', [microCol]),
      ]),
    ]);
  }

  const topBar = makeTopBar('← 返回委托板', '委托定制 · 方向与风格偏好', onBack);

  let clearFocusBtn = null;
  let syncCustRescanBtnLabel = null;
  const focusInput = el(
    'input',
    'qh-focus-input',
    null,
    {
      type: 'text',
      maxlength: '40',
      value: curFocusText,
      placeholder: '如：亡灵法师黑市 / 反派劫掠 / 经营魔药铺（留空=通用）',
      'aria-label': '关注方向输入',
    },
    {
      compositionstart: () => onFocusCompose?.(true),
      compositionend: (ev) => {
        onFocusCompose?.(false, ev.target.value);
        if (clearFocusBtn) clearFocusBtn.hidden = !(ev.target.value.trim() || focus.active);
        syncCustRescanBtnLabel?.(ev.target.value);
      },
      input: (ev) => {
        onFocusDraftChange?.(ev.target.value);
        if (clearFocusBtn) clearFocusBtn.hidden = !(ev.target.value.trim() || focus.active);
        syncCustRescanBtnLabel?.(ev.target.value);
      },
      keydown: (ev) => {
        if (ev.isComposing || ev.keyCode === 229) {
          if (ev.key === 'Escape') ev.stopPropagation();
          return;
        }
        if (ev.key === 'Enter') {
          ev.preventDefault();
          onFocusSave?.(focusInput.value, curFocusMode);
        } else if (ev.key === 'Escape') {
          ev.stopPropagation();
          onCancelFocusEsc?.();
        }
      },
    },
  );

  const longModeBtn = el(
    'button',
    'qh-focus-mode' + (curFocusMode === 'long' ? ' is-active' : ''),
    '长期有效',
    { type: 'button', 'aria-pressed': curFocusMode === 'long' ? 'true' : 'false' },
    { click: () => onFocusModeChange?.('long') },
  );
  const onceModeBtn = el(
    'button',
    'qh-focus-mode' + (curFocusMode === 'once' ? ' is-active' : ''),
    '仅本次重扫',
    { type: 'button', 'aria-pressed': curFocusMode === 'once' ? 'true' : 'false' },
    { click: () => onFocusModeChange?.('once') },
  );

  clearFocusBtn = el(
    'button',
    'qh-btn qh-btn--xs qh-btn--paper qh-focus-clear',
    '清空方向',
    {
      type: 'button',
      ...(curFocusText.trim() || focus.active ? {} : { hidden: '' }),
    },
    {
      click: () => {
        focusInput.value = '';
        onFocusClear?.();
      },
    },
  );
  if (!(curFocusText.trim() || focus.active)) clearFocusBtn.hidden = true;

  const activeStance = STANCE_OPTIONS.some((o) => o.key === stance) ? stance : 'auto';
  const activeStanceOpt = STANCE_OPTIONS.find((o) => o.key === activeStance) || STANCE_OPTIONS[0];
  const stanceSection = el('section', 'qh-setting-group qh-cust-section qh-stance-section', [
    el('div', 'qh-sheet-kicker', 'ACTION STANCE · 当前存档立场'),
    el('h2', 'qh-sheet-title', '行动立场（仅当前存档）'),
    el(
      'div',
      'qh-setting-hint',
      '仅写入当前聊天存档，不会跨存档继承；所有新存档永远默认从「随人设自动」起步。',
    ),
    el('div', 'qh-stance-switch', STANCE_OPTIONS.map((opt) => {
      const isAct = activeStance === opt.key;
      return el(
        'button',
        `qh-stance-btn is-${opt.key}` + (isAct ? ' is-active' : ''),
        opt.label,
        { type: 'button', role: 'radio', 'aria-checked': isAct ? 'true' : 'false' },
        { click: () => onStanceChange?.(opt.key) },
      );
    }), { role: 'radiogroup', 'aria-label': '当前存档行动立场' }),
    renderNoteCallout(activeStanceOpt.hint, activeStance === 'underworld' ? 'warn' : 'info'),
  ]);

  const savedFocusText = focus.active ? focus.text : '';
  const savedFocusMode = focus.active && focus.mode === 'once' ? 'once' : 'long';
  const hasUnsavedFocusDraft = curFocusText.trim() !== savedFocusText.trim()
    || (!!curFocusText.trim() && curFocusMode !== savedFocusMode);

  let custRescanBlock = null;
  if (rescanState) {
    let rescanBtn = null;
    if (rescanState.rescanInFlight) {
      rescanBtn = el('button', 'qh-btn qh-btn--seal is-pending qh-cust-rescan-btn', '重扫生成中…', {
        type: 'button',
        disabled: true,
        title: '本轮地区情报重扫正在随 AI 回复生成中，请等待本轮回复结束',
      });
    } else if (rescanState.rescanPending) {
      rescanBtn = el(
        'button',
        'qh-btn qh-btn--seal is-pending qh-cust-rescan-btn',
        rescanState.rescanPendingWildExplore ? '取消探索预约' : '取消预约重扫',
        {
          type: 'button',
          title: rescanState.rescanPendingWildExplore
            ? '点击取消本次野外区域机遇探索预约'
            : (rescanState.nullCore
              ? '点击取消本次地区情报重扫预约（恢复今日免费次数）'
              : `点击取消本次地区情报重扫预约（退还 ${rescanState.rescanFp} FP）`),
        },
        { click: () => onCancelRescanFromCustomize?.() },
      );
    } else if (rescanState.wildFreeExplore) {
      const label = hasUnsavedFocusDraft ? '保存方向并探索（免费）' : '探索本区机遇（免费）';
      rescanBtn = el(
        'button',
        'qh-btn qh-btn--seal qh-cust-rescan-btn',
        label,
        { type: 'button', title: '自动保存当前关注方向草稿，并免费探索当前野外冒险区域的无雇主机遇与线索（不消耗 FP 且不占每日重扫次数）' },
        { click: () => onRescanFromCustomize?.(focusInput.value, curFocusMode) },
      );
      syncCustRescanBtnLabel = (val) => {
        const dirty = String(val ?? '').trim() !== savedFocusText.trim()
          || (!!String(val ?? '').trim() && curFocusMode !== savedFocusMode);
        rescanBtn.textContent = dirty ? '保存方向并探索（免费）' : '探索本区机遇（免费）';
      };
    } else if (rescanState.nullCore) {
      if (rescanState.rescanCooldownToday) {
        rescanBtn = el('button', 'qh-btn qh-btn--seal qh-cust-rescan-btn', '今日已重扫', { type: 'button', disabled: true });
      } else {
        const label = hasUnsavedFocusDraft ? '保存方向并重扫 · 每日 1 次' : '立即重扫 · 每日 1 次';
        rescanBtn = el(
          'button',
          'qh-btn qh-btn--seal qh-cust-rescan-btn',
          label,
          { type: 'button', title: '自动保存当前关注方向草稿，并预约下轮免费重扫未接取且未锁定情报（含未接取剧情）' },
          { click: () => onRescanFromCustomize?.(focusInput.value, curFocusMode) },
        );
        syncCustRescanBtnLabel = (val) => {
          const dirty = String(val ?? '').trim() !== savedFocusText.trim()
            || (!!String(val ?? '').trim() && curFocusMode !== savedFocusMode);
          rescanBtn.textContent = dirty ? '保存方向并重扫 · 每日 1 次' : '立即重扫 · 每日 1 次';
        };
      }
    } else if ((rescanState.fp ?? 0) < (rescanState.rescanFp ?? 100)) {
      rescanBtn = el('button', 'qh-btn qh-btn--seal qh-cust-rescan-btn', `FP 不足 (${rescanState.rescanFp})`, {
        type: 'button',
        disabled: true,
      });
    } else {
      const label = hasUnsavedFocusDraft
        ? `保存方向并重扫 · ${rescanState.rescanFp} FP`
        : `立即重扫 · ${rescanState.rescanFp} FP`;
      rescanBtn = el(
        'button',
        'qh-btn qh-btn--seal qh-cust-rescan-btn',
        label,
        { type: 'button', title: `自动保存当前关注方向草稿，并消耗 ${rescanState.rescanFp} FP 重扫未接取且未锁定情报（含未接取剧情）` },
        { click: () => onRescanFromCustomize?.(focusInput.value, curFocusMode) },
      );
      syncCustRescanBtnLabel = (val) => {
        const dirty = String(val ?? '').trim() !== savedFocusText.trim()
          || (!!String(val ?? '').trim() && curFocusMode !== savedFocusMode);
        rescanBtn.textContent = dirty
          ? `保存方向并重扫 · ${rescanState.rescanFp} FP`
          : `立即重扫 · ${rescanState.rescanFp} FP`;
      };
    }

    const isWildFreeMode = Boolean(rescanState.wildFreeExplore || rescanState.rescanPendingWildExplore);
    custRescanBlock = el('div', 'qh-cust-rescan-box', [
      el('div', 'qh-cust-rescan-row', [
        el('div', 'qh-cust-rescan-text', [
          el(
            'div',
            'qh-cust-rescan-title',
            isWildFreeMode ? '探索当前野外区域机遇（免费）' : '立即应用并重扫当前情报板',
          ),
          el(
            'div',
            'qh-cust-rescan-sub',
            rescanState.rescanPendingWildExplore
              ? '已预约下轮野外探索（免费）：将按当前野外生态生成 2~3 条非公开机遇，已接取与 ★ 锁定保留。'
              : (rescanState.wildFreeExplore
                ? '首次探索当前野外区免 FP 且不占每日次数；点击后会顺手保存上方关注方向草稿，已接取与 ★ 锁定保留。'
                : (rescanState.rescanPending
                  ? '已预约下轮重扫：将刷新所有未接取且未锁定委托（含未接取剧情），已接取与 ★ 锁定保留。'
                  : '直接重扫会顺手保存上方关注方向草稿，并刷新所有未接取且未锁定委托（含未接取剧情）；想保留请先点 ★ 锁定。')),
          ),
        ]),
        rescanBtn,
      ]),
    ]);
  }

  const focusSection = el('section', 'qh-setting-group qh-cust-section', [
    el('div', 'qh-sheet-kicker', 'QUEST FOCUS · 关注方向'),
    el('h2', 'qh-sheet-title', '关注方向（题材与视角主导）'),
    el(
      'div',
      'qh-setting-hint',
      '填写想主导本轮情报板的阵营路线、职业题材或事件方向；设为「仅本次重扫」会在下一次生成后自动消费清空。',
    ),
    focusInput,
    el('div', 'qh-cust-chips', FOCUS_QUICK_IDEAS.map((idea) => el(
      'button',
      'qh-cust-idea-chip' + (curFocusText.trim() === idea ? ' is-active' : ''),
      idea,
      { type: 'button' },
      {
        click: () => {
          focusInput.value = idea;
          onFocusDraftChange?.(idea);
          if (clearFocusBtn) clearFocusBtn.hidden = false;
          syncCustRescanBtnLabel?.(idea);
        },
      },
    ))),
    el('div', 'qh-focus-bar-row', [
      el('div', 'qh-focus-modes', [longModeBtn, onceModeBtn]),
      el('div', 'qh-focus-actions', [
        el(
          'button',
          'qh-btn qh-btn--xs qh-btn--teal qh-focus-save',
          '应用方向',
          { type: 'button' },
          { click: () => onFocusSave?.(focusInput.value, curFocusMode) },
        ),
        clearFocusBtn,
      ]),
    ]),
    focus.active && focus.text
      ? renderNoteCallout(`当前已生效（${focus.mode === 'once' ? '仅本次' : '长期'}）：${focus.text}`, 'info')
      : el('div', 'qh-setting-hint', '填写后将作为本轮整板主导视角（优先于常规原创），剧情、主线与支线均可围绕该方向展开。'),
    custRescanBlock,
  ]);

  const groupCards = el('div', 'qh-cust-groups', PREF_GROUPS.map((g) => {
    const groupSks = SKELETON_CATALOG.filter((s) => s.group === g.key);
    const skDisabledCount = groupSks.filter((s) => disabledSkSet.has(s.tag)).length;
    const mode = prefs.groups[g.key] || PREF_GROUP_MODES.NORMAL;
    const effectiveMode = (mode !== PREF_GROUP_MODES.OFF && skDisabledCount === groupSks.length)
      ? PREF_GROUP_MODES.OFF
      : mode;

    const modeBtn = (targetMode, label) => {
      const isAct = effectiveMode === targetMode;
      const cls = `qh-cust-mode-btn is-${targetMode}` + (isAct ? ' is-active' : '');
      return el(
        'button',
        cls,
        label,
        { type: 'button', role: 'radio', 'aria-checked': isAct ? 'true' : 'false' },
        { click: () => toggleGroupMode(g.key, targetMode) },
      );
    };

    return el('div', `qh-cust-group-card is-${effectiveMode}`, [
      el('div', 'qh-cust-group-main', [
        el('div', 'qh-cust-group-title-row', [
          el('span', 'qh-cust-group-name', g.label),
          effectiveMode !== PREF_GROUP_MODES.OFF && skDisabledCount > 0
            ? el('span', 'qh-cust-group-subbadge', `已停 ${skDisabledCount} 骨架`)
            : null,
        ]),
        el('div', 'qh-cust-group-desc', g.shortDesc),
      ]),
      el('div', 'qh-cust-mode-switch', [
        modeBtn(PREF_GROUP_MODES.OFF, '关闭'),
        modeBtn(PREF_GROUP_MODES.NORMAL, '常规'),
        modeBtn(PREF_GROUP_MODES.PREFER, '⭐偏好'),
      ], { role: 'radiogroup', 'aria-label': `${g.label}风格开关` }),
    ]);
  }));

  const detailEntryBtn = el(
    'button',
    'qh-cust-detail-entry',
    [
      el('div', 'qh-cust-detail-entry-main', [
        el('div', 'qh-cust-detail-entry-title', `词条明细配置（${SKELETON_CATALOG.length} 骨架 · ${MICRO_CATALOG.length} 微词条）`),
        el('div', 'qh-cust-detail-entry-sub', `当前启用 ${enabledSkCount}/${SKELETON_CATALOG.length} 主轴骨架 · ${enabledMcCount}/${MICRO_CATALOG.length} 微词条（演出 ${enabledPerfCount} / 博弈 ${enabledTactCount}）`),
      ]),
      el('span', 'qh-cust-detail-entry-arrow', '进入配置 →'),
    ],
    { type: 'button' },
    { click: () => onToggleDetail?.() },
  );

  const prefsSection = el('section', 'qh-setting-group qh-cust-section', [
    el('div', 'qh-sheet-kicker', 'STYLE & TAGS · 风格偏好与词条'),
    el('h2', 'qh-sheet-title', '任务风格偏好与词条开关'),
    el(
      'div',
      'qh-setting-hint',
      '设为「⭐偏好」时，不仅剧情/主线优先抽取该类，支线也会优先生成对应方向委托；关闭某大类只停用主轴骨架，微词条依然可单独勾选混搭；一键预设会同步设定对应风格的大类开关与明细词条，进入词条明细可继续按需开关。',
    ),
    makePresetRow(),
    makeCustomPresetsSection(),
    groupCards,
    detailEntryBtn,
    !validation.ok ? renderNoteCallout(validation.error, 'warn') : null,
    makeSaveBar(),
    el(
      'div',
      'qh-setting-hint',
      '保存后将同步记为新存档默认偏好；新偏好在下次建板、跨区或返回委托板点击「重扫」时生效，不会改动当前在板任务。',
    ),
  ]);

  if (compact) {
    return el('div', 'qh-mobile-scroll qh-pocket-customize', [
      topBar,
      stanceSection,
      el('div', 'qh-setting-divider'),
      focusSection,
      el('div', 'qh-setting-divider'),
      prefsSection,
    ]);
  }

  return el('div', 'qh-customize-wrap', [
    topBar,
    el('div', 'qh-spread qh-spread--customize', [
      el('section', 'qh-page-sheet qh-page-left', [stanceSection, el('div', 'qh-setting-divider'), focusSection]),
      el('div', 'qh-spine-crease', null, { 'aria-hidden': 'true' }),
      el('section', 'qh-page-sheet qh-page-right', [prefsSection]),
    ]),
  ]);
}

/** 渲染「羁绊」页（50 突破锁 × 100 终章篇；PC 双页档案，Mobile 列表/详情切换）。 */
export function renderBondView(
  qb,
  {
    selectedChar = '',
    compact = false,
    mobileDetailOpen = false,
    viewMode = 'all',
    minAffection = BOND_MIN_AFFECTION_DEFAULT,
    minAffDraft = null,
    searchOpen = false,
    searchQuery = '',
    awaySectionOpen = true,
    hiddenOpen = false,
    disabledOpen = false,
    confirmDisableChar = '',
    confirmAbandon = false,
    editMode = false,
    onSelectChar,
    onBackMobileList,
    onChangeViewMode,
    onChangeMinAffection,
    onInputMinAffDraft,
    onCommitMinAffDraft,
    onToggleSearch,
    onSearchInput,
    onSearchComposing,
    onClearSearch,
    onToggleAwaySection,
    onToggleHiddenOpen,
    onStartBond,
    onCancelPending,
    onInsertDraft,
    onRequestDisable,
    onConfirmDisable,
    onCancelDisable,
    onRestoreChar,
    onRemoveDisabledChar,
    onToggleDisabledOpen,
    onManualUnlock50,
    onRequestAbandon,
    onConfirmAbandon,
    onCancelAbandon,
    onJumpDiary,
    onJumpSettings,
  } = {},
) {
  const bond = qb?.bond || {
    lockEnabled: true,
    active: null,
    pendingStart: null,
    characters: [],
    disabledCharacters: [],
    hasAnyTrackable: false,
  };
  const chars = Array.isArray(bond.characters) ? bond.characters : [];
  const disabledChars = Array.isArray(bond.disabledCharacters) ? bond.disabledCharacters : [];

  if (!bond.hasAnyTrackable) {
    const emptyLeft = el('div', 'qh-parchment-empty qh-bond-empty', [
      el('div', 'qh-parchment-empty-seal is-world', '绊'),
      el('div', 'qh-parchment-empty-title', '尚未记录同伴羁绊'),
      el(
        'p',
        'qh-parchment-empty-desc',
        '当你在旅途中结识伙伴并记入原版关系列表后，这里会自动同步各自的好感里程碑（50 破冰 / 100 终章），不预建任何闲置任务。',
      ),
    ]);
    const emptyRight = el('div', 'qh-diary-preface', [
      el('div', 'qh-sheet-kicker', 'COMPANION BONDS · 羁绊说明'),
      el('h2', 'qh-sheet-title', '两道节点，一段真心'),
      el('p', 'qh-diary-preface-p', '• 好感升至 50 时进入破冰节点（默认开启单向硬锁，仅锁上限、放行下降），完成破冰篇即可开放通往 100 的成长。'),
      el('p', 'qh-diary-preface-p', '• 好感达到 100 时开放终章篇，按角色自身人设与共同经历自然定格关系归宿，与原版命定契约互不绑死。'),
      el('p', 'qh-diary-preface-p', '• 可随时点击单角色 × 永久关闭其专属线（同步解 50 锁），或在设置页关闭全局 50 硬锁切换无锁模式。'),
    ]);
    if (compact) {
      return el('div', 'qh-mobile-scroll qh-pocket-bond', [emptyLeft, emptyRight]);
    }
    return el('div', 'qh-spread qh-spread--bond', [
      el('section', 'qh-page-sheet qh-page-left', [emptyLeft]),
      el('div', 'qh-spine-crease', null, { 'aria-hidden': 'true' }),
      el('section', 'qh-page-sheet qh-page-right', [emptyRight]),
    ]);
  }

  const filtered = filterBondCharacters(chars, {
    viewMode,
    minAffection,
    query: searchQuery,
  });

  const selectableChars = hiddenOpen
    ? [...filtered.visibleChars, ...filtered.hiddenList]
    : filtered.visibleChars;
  let selected = selectableChars.find((c) => c.name === selectedChar) || null;
  if (!selected && compact && mobileDetailOpen) {
    selected = chars.find((c) => c.name === selectedChar) || null;
  }
  if (!selected && bond.active && filtered.visibleChars.some((c) => c.name === bond.active.character)) {
    selected = chars.find((c) => c.name === bond.active.character) || null;
  }
  if (!selected && bond.pendingStart && filtered.visibleChars.some((c) => c.name === bond.pendingStart.character)) {
    selected = chars.find((c) => c.name === bond.pendingStart.character) || null;
  }
  if (!selected && filtered.visibleChars.length > 0) {
    selected = filtered.visibleChars[0];
  }

  const stageToneClass = (stage) => {
    if (stage === 'active') return 'is-active-quest';
    if (stage === 'pending') return 'is-pending';
    if (stage === 'ready_100') return 'is-ready-100';
    if (stage === 'locked_50') return 'is-locked-50';
    if (stage === 'skipped_50') return 'is-skipped-50';
    if (stage === 'done_100') return 'is-done-100';
    if (stage === 'hook_managed') return 'is-hook';
    if (stage === 'unlocked_50') return 'is-unlocked-50';
    return 'is-growing';
  };

  const renderConfirmDisableBox = (charName) => el('div', 'qh-bond-confirm', [
    el(
      'div',
      'qh-bond-confirm-text',
      `关闭后将不再触发「${charName}」的专属任务线，同时解除其 50 好感上限锁定，确定吗？`,
    ),
    el('div', 'qh-bond-confirm-actions', [
      el(
        'button',
        'qh-btn qh-btn--sm qh-btn--danger',
        '确认关闭',
        { type: 'button', 'data-bond-confirm-disable': charName },
        { click: () => onConfirmDisable?.(charName) },
      ),
      el(
        'button',
        'qh-btn qh-btn--sm qh-btn--paper',
        '取消',
        { type: 'button' },
        { click: () => onCancelDisable?.() },
      ),
    ]),
  ]);

  const buildActiveBanner = () => {
    if (bond.active) {
      const a = bond.active;
      const tierLabel = a.tier === 100 ? '100 终章篇' : (a.type === '溯心' ? '50 溯心补完篇' : '50 破冰篇');
      const isConfirmThis = confirmDisableChar === a.character && (compact || !selected || selected.name !== a.character);
      return el('section', `qh-bond-active-card ${a.tier === 100 ? 'is-100' : 'is-50'}`, [
        el('div', 'qh-bond-active-top', [
          el('div', 'qh-bond-active-badges', [
            el('span', `qh-bond-tier-pill ${a.tier === 100 ? 'is-100' : 'is-50'}`, tierLabel),
            el('span', 'qh-bond-stage-pill', a.stage || '进行中'),
          ]),
          el(
            'button',
            'qh-bond-close-x',
            '×',
            { type: 'button', title: `永久关闭「${a.character}」专属任务线`, 'aria-label': `关闭 ${a.character} 专属任务线` },
            { click: () => onRequestDisable?.(a.character) },
          ),
        ]),
        el('div', 'qh-bond-active-title', `${a.character} · ${a.title}`),
        a.summary ? el('p', 'qh-bond-active-desc', a.summary) : null,
        a.guide ? el('div', 'qh-bond-active-guide', `当前线索：${a.guide}`) : null,
        editMode
          ? (confirmAbandon
            ? el('div', 'qh-bond-confirm is-inline', [
                el('div', 'qh-bond-confirm-text', `中止「${a.character}」当前进行中的羁绊任务？（不会永久关闭该角色线）`),
                el('div', 'qh-bond-confirm-actions', [
                  el('button', 'qh-btn qh-btn--sm qh-btn--danger', '确认中止', { type: 'button' }, { click: () => onConfirmAbandon?.() }),
                  el('button', 'qh-btn qh-btn--sm qh-btn--paper', '取消', { type: 'button' }, { click: () => onCancelAbandon?.() }),
                ]),
              ])
            : el('div', 'qh-bond-active-foot', [
                el('button', 'qh-btn qh-btn--sm qh-btn--ghost-ink', '修改模式 · 中止本次', { type: 'button' }, { click: () => onRequestAbandon?.() }),
              ]))
          : null,
        isConfirmThis ? renderConfirmDisableBox(a.character) : null,
      ]);
    }
    if (bond.pendingStart) {
      const p = bond.pendingStart;
      const tierLabel = p.tier === 100 ? '100 终章篇' : (p.type === '溯心' ? '50 溯心补完篇' : '50 破冰篇');
      return el('section', 'qh-bond-pending-card', [
        el('div', 'qh-bond-active-top', [
          el('span', 'qh-bond-tier-pill is-pending', `已预约 · ${tierLabel}`),
          el('span', 'qh-bond-pending-who', p.character),
        ]),
        el('p', 'qh-bond-active-desc', `下一轮对话时将自然切入「${p.character}」的${tierLabel}（也可点下方按钮写入搭话草稿）。`),
        el('div', 'qh-bond-pending-actions', [
          el(
            'button',
            'qh-btn qh-btn--sm qh-btn--teal',
            '写入搭话草稿',
            { type: 'button' },
            { click: () => onInsertDraft?.(p.character, p.tier, p.type) },
          ),
          el(
            'button',
            'qh-btn qh-btn--sm qh-btn--paper',
            '取消预约',
            { type: 'button' },
            { click: () => onCancelPending?.() },
          ),
        ]),
      ]);
    }
    return null;
  };

  const buildListColumn = () => {
    const head = el('div', 'qh-sheet-head', [
      el('div', 'qh-sheet-head-main', [
        el('div', 'qh-sheet-kicker', 'COMPANION BONDS · 同伴羁绊'),
        el('h2', 'qh-sheet-title', '角色羁绊名录'),
      ]),
      el(
        'button',
        'qh-bond-lock-chip' + (bond.lockEnabled ? ' is-on' : ' is-off'),
        bond.lockEnabled ? '50硬锁：开' : '50硬锁：关',
        { type: 'button', title: '前往设置页切换全局 50 好感硬锁开关' },
        { click: () => onJumpSettings?.() },
      ),
    ]);

    const renderCharRow = (c, { belowThreshold = false } = {}) => {
      const isSel = selected && selected.name === c.name;
      const pct = Math.max(0, Math.min(100, c.affection));
      return el(
        'button',
        `qh-bond-row ${stageToneClass(c.stage)}${isSel ? ' is-selected' : ''}${belowThreshold ? ' is-below-threshold' : ''}`,
        [
          el('div', 'qh-bond-row-top', [
            el('span', 'qh-bond-row-name', [
              c.present ? el('span', 'qh-bond-present-dot', null, { title: '当前在场', 'aria-label': '在场' }) : null,
              c.name,
            ]),
            el(
              'span',
              'qh-bond-row-aff' + (c.isLock50Effective ? ' is-locked' : ''),
              c.isLock50Effective ? `${c.affection} 锁` : String(c.affection),
            ),
          ]),
          el('div', 'qh-bond-meter', [
            el('span', 'qh-bond-meter-fill', null, { style: `width:${pct}%` }),
            el('span', 'qh-bond-meter-mark is-50', null, { 'aria-hidden': 'true' }),
          ]),
          el('div', 'qh-bond-row-foot', [
            el('span', 'qh-bond-row-tags', [
              el('span', `qh-bond-status-tag ${stageToneClass(c.stage)}`, c.stageLabel),
              belowThreshold ? el('span', 'qh-bond-below-tag', '低于门槛') : null,
            ]),
            c.relation ? el('span', 'qh-bond-row-rel', c.relation) : null,
          ]),
        ],
        {
          type: 'button',
          'data-bond-char': c.name,
          'aria-current': isSel ? 'true' : 'false',
        },
        {
          click: () => onSelectChar?.(c.name),
        },
      );
    };

    const showSearchBtn = filtered.counts.total >= BOND_SEARCH_AUTO_MIN_COUNT || searchOpen || Boolean(searchQuery);
    const searchExpanded = searchOpen || Boolean(searchQuery);
    const effMinAff = filtered.minAffection;
    const minAffInputVal = minAffDraft !== null ? String(minAffDraft) : String(effMinAff);

    const toolbar = chars.length > 0
      ? el('div', 'qh-bond-toolbar', [
          el('div', 'qh-bond-seg-tabs', [
            ...[
              { id: 'all', label: '全部', count: filtered.counts.all },
              { id: 'present', label: '在场', count: filtered.counts.present },
              { id: 'away', label: '离场', count: filtered.counts.away },
            ].map((seg) => el(
              'button',
              'qh-bond-seg-btn' + (filtered.viewMode === seg.id ? ' is-active' : ''),
              `${seg.label} (${seg.count})`,
              {
                type: 'button',
                'data-bond-view': seg.id,
                'aria-pressed': filtered.viewMode === seg.id ? 'true' : 'false',
              },
              { click: () => onChangeViewMode?.(seg.id) },
            )),
          ], { role: 'group', 'aria-label': '羁绊角色视图切换' }),
          el('div', 'qh-bond-filter-row', [
            el('div', 'qh-bond-aff-control', [
              el('span', 'qh-bond-aff-label', '好感 ≥'),
              el('div', 'qh-bond-stepper', [
                el(
                  'button',
                  'qh-bond-step-btn',
                  '−',
                  {
                    type: 'button',
                    disabled: effMinAff <= BOND_MIN_AFFECTION_MIN,
                    title: `降低离场好感门槛（−${BOND_MIN_AFFECTION_STEP}）`,
                    'aria-label': '降低离场好感门槛',
                    'data-bond-aff-step': '-10',
                  },
                  {
                    mousedown: (e) => e.preventDefault(),
                    click: () => onChangeMinAffection?.(Math.max(BOND_MIN_AFFECTION_MIN, effMinAff - BOND_MIN_AFFECTION_STEP)),
                  },
                ),
                el(
                  'input',
                  'qh-bond-aff-input',
                  null,
                  {
                    type: 'text',
                    inputmode: 'text',
                    value: minAffInputVal,
                    maxlength: '4',
                    title: '离场角色最低好感度门槛（-100 ~ 100，在场与进行中/预约/事件链角色豁免）',
                    'aria-label': '离场角色最低好感度门槛',
                    'data-bond-aff-input': '1',
                  },
                  {
                    input: (e) => onInputMinAffDraft?.(e.target.value),
                    blur: (e) => onCommitMinAffDraft?.(e.target.value, e.currentTarget),
                    keydown: (e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        e.stopPropagation();
                        e.currentTarget.blur();
                      }
                    },
                  },
                ),
                el(
                  'button',
                  'qh-bond-step-btn',
                  '+',
                  {
                    type: 'button',
                    disabled: effMinAff >= BOND_MIN_AFFECTION_MAX,
                    title: `提高离场好感门槛（+${BOND_MIN_AFFECTION_STEP}）`,
                    'aria-label': '提高离场好感门槛',
                    'data-bond-aff-step': '+10',
                  },
                  {
                    mousedown: (e) => e.preventDefault(),
                    click: () => onChangeMinAffection?.(Math.min(BOND_MIN_AFFECTION_MAX, effMinAff + BOND_MIN_AFFECTION_STEP)),
                  },
                ),
              ]),
            ]),
            el('div', 'qh-bond-filter-actions', [
              effMinAff !== BOND_MIN_AFFECTION_DEFAULT
                ? el(
                    'button',
                    'qh-bond-reset-btn',
                    '重置',
                    {
                      type: 'button',
                      title: '重置离场好感门槛为 -100（全部显示）',
                      'data-bond-aff-reset': '1',
                    },
                    {
                      mousedown: (e) => e.preventDefault(),
                      click: () => onChangeMinAffection?.(BOND_MIN_AFFECTION_DEFAULT),
                    },
                  )
                : null,
              showSearchBtn
                ? el(
                    'button',
                    'qh-bond-search-toggle' + (searchExpanded ? ' is-active' : ''),
                    '🔍',
                    {
                      type: 'button',
                      title: searchExpanded ? '收起角色搜索' : '搜索角色（穿透低于门槛项）',
                      'aria-label': searchExpanded ? '收起角色搜索' : '搜索角色',
                      'aria-expanded': searchExpanded ? 'true' : 'false',
                      'data-bond-search-toggle': '1',
                    },
                    { click: () => onToggleSearch?.() },
                  )
                : null,
            ]),
          ]),
          searchExpanded
            ? el('div', 'qh-bond-search-bar', [
                el(
                  'input',
                  'qh-bond-search-input',
                  null,
                  {
                    type: 'text',
                    value: searchQuery,
                    placeholder: '搜索角色名、关系或身份（含低于门槛）',
                    'aria-label': '搜索羁绊角色',
                    'data-bond-search-input': '1',
                  },
                  {
                    compositionstart: () => onSearchComposing?.(true),
                    compositionend: (e) => onSearchComposing?.(false, e.target.value),
                    input: (e) => {
                      if (e.isComposing) return;
                      onSearchInput?.(e.target.value);
                    },
                    keydown: (e) => {
                      if (e.isComposing || e.keyCode === 229) {
                        if (e.key === 'Escape') e.stopPropagation();
                        return;
                      }
                      if (e.key === 'Escape') {
                        e.preventDefault();
                        e.stopPropagation();
                        onClearSearch?.();
                      }
                    },
                  },
                ),
                searchQuery
                  ? el(
                      'button',
                      'qh-bond-search-clear',
                      '清空',
                      { type: 'button', 'data-bond-search-clear': '1' },
                      { click: () => onClearSearch?.() },
                    )
                  : null,
              ])
            : null,
        ])
      : null;

    const listWrap = el('div', 'qh-bond-list');
    if (chars.length === 0) {
      listWrap.append(
        el('div', 'qh-bond-list-empty', '所有已结识角色的专属线均已关闭，可在下方折叠区随时恢复。'),
      );
    } else if (filtered.isSearching) {
      if (filtered.visibleChars.length === 0) {
        listWrap.append(
          el('div', 'qh-bond-list-empty is-filtered', [
            el('div', 'qh-bond-empty-msg', `未找到匹配「${filtered.query}」的角色。`),
            el('div', 'qh-bond-empty-actions', [
              el(
                'button',
                'qh-btn qh-btn--sm qh-btn--paper',
                '清空搜索',
                { type: 'button' },
                { click: () => onClearSearch?.() },
              ),
            ]),
          ]),
        );
      } else if (filtered.viewMode === 'all' && filtered.presentList.length > 0 && filtered.awayList.length > 0) {
        listWrap.append(
          el('div', 'qh-bond-group-head', `当前在场（${filtered.presentList.length}）`),
          ...filtered.presentList.map((c) => renderCharRow(c)),
          el('div', 'qh-bond-group-head', `暂不在场（${filtered.awayList.length}）`),
          ...filtered.awayList.map((c) => renderCharRow(c, { belowThreshold: filtered.belowThresholdNames.has(c.name) })),
        );
      } else {
        filtered.visibleChars.forEach((c) => {
          listWrap.append(renderCharRow(c, { belowThreshold: filtered.belowThresholdNames.has(c.name) }));
        });
      }
    } else if (filtered.viewMode === 'present') {
      if (filtered.presentList.length === 0) {
        listWrap.append(
          el('div', 'qh-bond-list-empty is-filtered', [
            el('div', 'qh-bond-empty-msg', '当前没有在场角色，可切换至「全部」或「离场」查看其余伙伴。'),
            el('div', 'qh-bond-empty-actions', [
              el(
                'button',
                'qh-btn qh-btn--sm qh-btn--paper',
                '查看全部',
                { type: 'button' },
                { click: () => onChangeViewMode?.('all') },
              ),
            ]),
          ]),
        );
      } else {
        filtered.presentList.forEach((c) => listWrap.append(renderCharRow(c)));
      }
    } else if (filtered.viewMode === 'away') {
      if (filtered.awayList.length === 0) {
        if (filtered.counts.hidden > 0) {
          listWrap.append(
            el('div', 'qh-bond-list-empty is-filtered', [
              el('div', 'qh-bond-empty-msg', `暂无符合「好感 ≥ ${effMinAff}」的离场角色，另有 ${filtered.counts.hidden} 位低于当前门槛。`),
              el('div', 'qh-bond-empty-actions', [
                el(
                  'button',
                  'qh-btn qh-btn--sm qh-btn--paper',
                  '重置门槛',
                  { type: 'button' },
                  { click: () => onChangeMinAffection?.(BOND_MIN_AFFECTION_DEFAULT) },
                ),
                !hiddenOpen
                  ? el(
                      'button',
                      'qh-btn qh-btn--sm qh-btn--teal',
                      `展开已隐藏 (${filtered.counts.hidden})`,
                      { type: 'button' },
                      { click: () => onToggleHiddenOpen?.() },
                    )
                  : null,
              ]),
            ]),
          );
        } else {
          listWrap.append(
            el('div', 'qh-bond-list-empty', '当前没有暂不在场的角色。'),
          );
        }
      } else {
        filtered.awayList.forEach((c) => listWrap.append(renderCharRow(c)));
      }
    } else if (filtered.visibleChars.length === 0) {
      // 全部视图被门槛滤空（此时必无在场角色，且全部离场角色均低于门槛）
      listWrap.append(
        el('div', 'qh-bond-list-empty is-filtered', [
          el('div', 'qh-bond-empty-msg', `当前无在场角色，其余 ${filtered.counts.hidden} 位离场角色均低于「好感 ≥ ${effMinAff}」门槛。`),
          el('div', 'qh-bond-empty-actions', [
            el(
              'button',
              'qh-btn qh-btn--sm qh-btn--paper',
              '重置门槛',
              { type: 'button' },
              { click: () => onChangeMinAffection?.(BOND_MIN_AFFECTION_DEFAULT) },
            ),
            !hiddenOpen && filtered.counts.hidden > 0
              ? el(
                  'button',
                  'qh-btn qh-btn--sm qh-btn--teal',
                  `展开已隐藏 (${filtered.counts.hidden})`,
                  { type: 'button' },
                  { click: () => onToggleHiddenOpen?.() },
                )
              : null,
          ]),
        ]),
      );
    } else {
      if (filtered.presentList.length > 0) {
        listWrap.append(
          el('div', 'qh-bond-group-head', `当前在场（${filtered.presentList.length}）`),
          ...filtered.presentList.map((c) => renderCharRow(c)),
        );
      }
      if (filtered.awayList.length > 0) {
        listWrap.append(
          el(
            'button',
            'qh-bond-group-toggle' + (awaySectionOpen ? ' is-open' : ''),
            [
              el('span', null, `暂不在场（${filtered.awayList.length}）`),
              el('span', 'qh-bond-disabled-caret', awaySectionOpen ? '▴' : '▾'),
            ],
            {
              type: 'button',
              'aria-expanded': awaySectionOpen ? 'true' : 'false',
              'data-bond-away-toggle': '1',
            },
            { click: () => onToggleAwaySection?.() },
          ),
        );
        if (awaySectionOpen) {
          filtered.awayList.forEach((c) => listWrap.append(renderCharRow(c)));
        }
      }
    }

    const hiddenSection = !filtered.isSearching && filtered.hiddenList.length > 0
      ? el('div', 'qh-bond-drawer-wrap qh-bond-hidden-wrap', [
          el(
            'button',
            'qh-bond-disabled-toggle qh-bond-hidden-toggle' + (hiddenOpen ? ' is-open' : ''),
            [
              el('span', null, `已隐藏 · 低于门槛（${filtered.hiddenList.length}）`),
              el('span', 'qh-bond-disabled-caret', hiddenOpen ? '▴' : '▾'),
            ],
            {
              type: 'button',
              'aria-expanded': hiddenOpen ? 'true' : 'false',
              'data-bond-hidden-toggle': '1',
            },
            { click: () => onToggleHiddenOpen?.() },
          ),
          hiddenOpen
            ? el(
                'div',
                'qh-bond-hidden-list',
                filtered.hiddenList.map((c) => renderCharRow(c, { belowThreshold: true })),
              )
            : null,
        ])
      : null;

    const disabledSection = disabledChars.length > 0
      ? el('div', 'qh-bond-drawer-wrap qh-bond-disabled-wrap', [
          el(
            'button',
            'qh-bond-disabled-toggle' + (disabledOpen ? ' is-open' : ''),
            [
              el('span', null, `已关闭的角色线（${disabledChars.length}）`),
              el('span', 'qh-bond-disabled-caret', disabledOpen ? '▴' : '▾'),
            ],
            { type: 'button', 'aria-expanded': disabledOpen ? 'true' : 'false' },
            { click: () => onToggleDisabledOpen?.() },
          ),
          disabledOpen
            ? el(
                'div',
                'qh-bond-disabled-list',
                disabledChars.map((dc) => {
                  const isMissing = dc.inRelations === false;
                  return el('div', 'qh-bond-disabled-row' + (isMissing ? ' is-missing' : ''), [
                    el('div', 'qh-bond-disabled-info', [
                      el('span', 'qh-bond-disabled-name', dc.name),
                      el(
                        'span',
                        'qh-bond-disabled-aff',
                        isMissing ? '已不在关系列表' : `好感 ${dc.affection}`,
                      ),
                    ]),
                    isMissing
                      ? el(
                          'button',
                          'qh-btn qh-btn--sm qh-btn--ghost-ink',
                          '移除',
                          {
                            type: 'button',
                            title: '从已关闭名单中移除这条已不在关系列表的残留记录',
                            'data-bond-remove-disabled': dc.name,
                          },
                          { click: () => onRemoveDisabledChar?.(dc.name) },
                        )
                      : el(
                          'button',
                          'qh-btn qh-btn--sm qh-btn--paper',
                          '恢复',
                          { type: 'button', 'data-bond-restore': dc.name },
                          { click: () => onRestoreChar?.(dc.name) },
                        ),
                  ]);
                }),
              )
            : null,
        ])
      : null;

    return [head, buildActiveBanner(), toolbar, listWrap, hiddenSection, disabledSection];
  };

  const buildDetailColumn = () => {
    if (!selected) {
      return el('div', 'qh-bond-detail-empty', '在左侧选择一位同伴，查看其 50 破冰与 100 终章进度。');
    }
    const c = selected;
    const pct = Math.max(0, Math.min(100, c.affection));
    const hasGlobalActive = Boolean(bond.active);
    const isThisActive = Boolean(bond.active && bond.active.character === c.name);
    const isThisPending = Boolean(bond.pendingStart && bond.pendingStart.character === c.name);
    const isConfirmDisable = confirmDisableChar === c.name;

    const headRow = el('div', 'qh-bond-detail-head', [
      el('div', 'qh-bond-detail-title-wrap', [
        el('div', 'qh-bond-detail-kicker', [
          c.present ? el('span', 'qh-bond-chip is-present', '当前在场') : el('span', 'qh-bond-chip is-away', '不在场'),
          c.contracted ? el('span', 'qh-bond-chip is-contract', '已缔结命定契约') : null,
          c.lifeTier > 0 ? el('span', 'qh-bond-chip', `${c.lifeTier}层 · 上限${c.qualityCap}`) : null,
        ]),
        el('h2', 'qh-bond-detail-name', c.name),
        (c.relation || c.identity)
          ? el('div', 'qh-bond-detail-sub', [c.relation, c.identity].filter(Boolean).join(' · '))
          : null,
      ]),
      el(
        'button',
        'qh-btn qh-btn--sm qh-btn--ghost-ink qh-bond-disable-btn',
        '× 关闭角色线',
        { type: 'button', title: '永久关闭该角色的专属任务线并解除 50 锁', 'data-bond-disable': c.name },
        { click: () => onRequestDisable?.(c.name) },
      ),
    ]);

    const progressBox = el('div', 'qh-bond-progress-box', [
      el('div', 'qh-bond-progress-top', [
        el('span', 'qh-bond-progress-label', '当前好感度'),
        el('span', 'qh-bond-progress-val' + (c.isLock50Effective ? ' is-locked' : ''), [
          `${c.affection} / 100`,
          c.isLock50Effective ? '（50 瓶颈锁定中）' : '',
        ]),
      ]),
      el('div', 'qh-bond-meter is-lg', [
        el('span', 'qh-bond-meter-fill', null, { style: `width:${pct}%` }),
        el('span', 'qh-bond-meter-mark is-50', null, { 'aria-hidden': 'true' }),
      ]),
      el('div', 'qh-bond-meter-scale', [
        el('span', null, '0'),
        el('span', 'is-mid', '50 · 破冰'),
        el('span', null, '100 · 终章'),
      ]),
    ]);

    // 两档里程碑卡
    const tier50State = c.hook50
      ? `由外部事件链「${c.hook50.title}」接管`
      : (isThisActive && bond.active.tier === 50
        ? '进行中'
        : (c.isUnlocked50
          ? '已完成破冰（已解锁至 100）'
          : (c.isSkipped50
            ? '已跳过 50 锁 · 可选「溯心补完篇」'
            : (c.affection >= 50
              ? (c.isLock50Effective ? '已达 50 瓶颈 · 等待破冰解锁' : '已达 50 · 可随时开启')
              : `好感达 50 后开放（还差 ${Math.max(0, 50 - c.affection)}）`))));

    const tier100State = c.hook100
      ? `由外部事件链「${c.hook100.title}」接管`
      : (isThisActive && bond.active.tier === 100
        ? '进行中'
        : (c.isDone100
          ? '终章已定格'
          : (c.affection >= 100
            ? '已达 100 · 可开启终章篇'
            : `好感达 100 后开放（还差 ${Math.max(0, 100 - c.affection)}）`)));

    const milestones = el('div', 'qh-bond-milestones', [
      el('div', `qh-bond-milestone ${c.isUnlocked50 ? 'is-done' : (c.affection >= 50 ? 'is-open' : 'is-wait')}`, [
        el('div', 'qh-bond-ms-head', [
          el('span', 'qh-bond-ms-badge is-50', '50 破冰 / 溯心篇'),
          el('span', 'qh-bond-ms-state', tier50State),
        ]),
        el('p', 'qh-bond-ms-desc', '约 2~4 回合轻体量个人章节：袒露真实顾虑或心防，完成即可解除 50 瓶颈并收获专属信物与角色附记。'),
      ]),
      el('div', `qh-bond-milestone ${c.isDone100 ? 'is-done' : (c.affection >= 100 ? 'is-open' : 'is-wait')}`, [
        el('div', 'qh-bond-ms-head', [
          el('span', 'qh-bond-ms-badge is-100', '100 终章 / 归宿篇'),
          el('span', 'qh-bond-ms-state', tier100State),
        ]),
        el('p', 'qh-bond-ms-desc', '约 5~10+ 回合完整三幕长线：托付重事、抉择与记忆回响，定格关系归宿并领悟专属技能或终章信物（与命定契约解耦）。'),
      ]),
    ]);

    // 操作区
    const actionNodes = [];
    if (isThisPending) {
      actionNodes.push(
        el('div', 'qh-bond-action-row', [
          el(
            'button',
            'qh-btn qh-btn--sm qh-btn--teal',
            '写入搭话草稿',
            { type: 'button' },
            { click: () => onInsertDraft?.(c.name, bond.pendingStart.tier, bond.pendingStart.type) },
          ),
          el(
            'button',
            'qh-btn qh-btn--sm qh-btn--paper',
            '取消预约',
            { type: 'button' },
            { click: () => onCancelPending?.() },
          ),
        ]),
      );
    } else if (!isThisActive && c.primaryAction) {
      const act = c.primaryAction;
      actionNodes.push(
        el('div', 'qh-bond-action-row', [
          el(
            'button',
            `qh-btn qh-btn--sm ${act.tier === 100 ? 'qh-btn--seal' : 'qh-btn--teal'}`,
            '开启专属任务',
            {
              type: 'button',
              disabled: hasGlobalActive,
              title: `${act.label}：预约并自动写入开场搭话草稿`,
              'data-bond-start': `${c.name}:${act.tier}:draft`,
            },
            { click: () => onStartBond?.(c.name, act.tier, act.type, { appendDraft: true }) },
          ),
          el(
            'button',
            'qh-btn qh-btn--sm qh-btn--paper',
            '仅预约（自行对话）',
            { type: 'button', disabled: hasGlobalActive, 'data-bond-start': `${c.name}:${act.tier}:only` },
            { click: () => onStartBond?.(c.name, act.tier, act.type, { appendDraft: false }) },
          ),
        ]),
      );
      if (hasGlobalActive) {
        actionNodes.push(
          el('div', 'qh-setting-hint', `当前正在进行「${bond.active.character}」的专属线，全局同时仅激活 1 条，结束后即可开启。`),
        );
      }
      if (c.secondaryAction) {
        const sec = c.secondaryAction;
        actionNodes.push(
          el('div', 'qh-bond-secondary-row', [
            el(
              'button',
              'qh-bond-link-btn',
              `或 ${sec.label}（开 100 前可选补演）`,
              { type: 'button', disabled: hasGlobalActive },
              { click: () => onStartBond?.(c.name, sec.tier, sec.type, { appendDraft: true }) },
            ),
          ]),
        );
      }
    }

    if (editMode && !c.isUnlocked50 && !c.isDone100) {
      actionNodes.push(
        el('div', 'qh-bond-edit-valve', [
          el(
            'button',
            'qh-btn qh-btn--sm qh-btn--paper',
            '修改模式 · 手动解除 50 锁',
            { type: 'button', 'data-bond-unlock50': c.name },
            { click: () => onManualUnlock50?.(c.name) },
          ),
        ]),
      );
    }

    const noteCard = c.latestBondNote
      ? el('aside', 'qh-diary-bond-note is-in-bond', [
          el('div', 'qh-diary-bond-head', [
            el('span', `qh-diary-bond-tier ${c.latestBondNote.tier === 100 ? 'is-100' : 'is-50'}`, c.latestBondNote.tier === 100 ? '100 终章附记' : '50 破冰附记'),
            c.latestBondNote.date ? el('span', 'qh-diary-bond-date', c.latestBondNote.date) : null,
            el(
              'button',
              'qh-bond-link-btn',
              '翻看原日记 →',
              { type: 'button' },
              { click: () => onJumpDiary?.(c.latestBondNote.diaryIndex) },
            ),
          ]),
          c.latestBondNote.thought ? el('p', 'qh-diary-bond-thought', `“${c.latestBondNote.thought}”`) : null,
          c.latestBondNote.attitude
            ? el('div', 'qh-diary-bond-attitude', [
                el('span', 'qh-diary-bond-att-label', '关系定义'),
                el('span', 'qh-diary-bond-att-text', c.latestBondNote.attitude),
              ])
            : null,
        ])
      : null;

    return el('div', 'qh-bond-detail', [
      headRow,
      isConfirmDisable ? renderConfirmDisableBox(c.name) : null,
      progressBox,
      milestones,
      actionNodes.length ? el('div', 'qh-bond-actions-box', actionNodes) : null,
      noteCard,
    ]);
  };

  if (compact) {
    if (mobileDetailOpen && selected) {
      return el('div', 'qh-mobile-scroll qh-pocket-bond', [
        el('div', 'qh-diary-mobile-bar', [
          el(
            'button',
            'qh-btn qh-btn--sm qh-btn--paper',
            '← 返回角色列表',
            { type: 'button' },
            { click: () => onBackMobileList?.() },
          ),
        ]),
        buildDetailColumn(),
      ]);
    }
    return el('div', 'qh-mobile-scroll qh-pocket-bond', buildListColumn());
  }

  return el('div', 'qh-spread qh-spread--bond', [
    el('section', 'qh-page-sheet qh-page-left', buildListColumn()),
    el('div', 'qh-spine-crease', null, { 'aria-hidden': 'true' }),
    el('section', 'qh-page-sheet qh-page-right', [buildDetailColumn()]),
  ]);
}
