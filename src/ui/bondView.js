// 角色羁绊双页档案视图（50 破冰单向锁 × 100 终章篇、筛选门槛与搜索）。

import {
  BOND_MIN_AFFECTION_DEFAULT,
  BOND_MIN_AFFECTION_MAX,
  BOND_MIN_AFFECTION_MIN,
  BOND_MIN_AFFECTION_STEP,
  BOND_SEARCH_AUTO_MIN_COUNT,
  bondRewardStatusLabel,
  filterBondCharacters,
  normalizeBondRewardPrefs,
} from '../bond.js';
import { el, clearSlotContainer, removeChildNode, insertNodeBefore } from './domPrimitives.js';

function bondRewardToneClass(prefs) {
  const norm = normalizeBondRewardPrefs(prefs);
  if (norm.item && norm.skill) return 'is-on';
  if (!norm.item && !norm.skill) return 'is-off';
  return 'is-partial';
}

function bondRewardFootHint(prefs) {
  const norm = normalizeBondRewardPrefs(prefs);
  if (norm.item && norm.skill) return '当前 50 / 100 档按原设定发放纪念品与专属技能';
  if (norm.item && !norm.skill) return '仅发纪念品与信物，不发技能与技能书';
  if (!norm.item && norm.skill) return '仅发专属技能，不发纪念品与物品';
  return '纯剧情模式：仅推剧情、解 50 锁与写角色日记';
}

function describeBondMilestone(tier, prefs) {
  const norm = normalizeBondRewardPrefs(prefs);
  if (tier === 50) {
    if (norm.item && norm.skill) {
      return '约 2~4 回合轻体量个人章节：袒露真实顾虑或心防，完成即可解除 50 瓶颈并收获专属信物或轻量技能与角色附记。';
    }
    if (norm.item && !norm.skill) {
      return '约 2~4 回合轻体量个人章节：袒露真实顾虑或心防，完成即可解除 50 瓶颈并收获专属纪念品与角色附记（不发放技能）。';
    }
    if (!norm.item && norm.skill) {
      return '约 2~4 回合轻体量个人章节：袒露真实顾虑或心防，完成即可解除 50 瓶颈并留下角色附记，契合时领悟轻量技能（不发放纪念品）。';
    }
    return '约 2~4 回合轻体量个人章节：袒露真实顾虑或心防，完成即可解除 50 瓶颈并留下角色附记（纯剧情模式，不发放物品与技能）。';
  }
  if (norm.item && norm.skill) {
    return '约 5~10+ 回合完整三幕长线：托付重事、抉择与记忆回响，定格关系归宿并领悟专属技能或终章信物（与命定契约解耦）。';
  }
  if (norm.item && !norm.skill) {
    return '约 5~10+ 回合完整三幕长线：托付重事、抉择与记忆回响，定格关系归宿并收获终章信物与角色附记（与命定契约解耦，不发放技能）。';
  }
  if (!norm.item && norm.skill) {
    return '约 5~10+ 回合完整三幕长线：托付重事、抉择与记忆回响，定格关系归宿并领悟专属技能与角色附记（与命定契约解耦，不发放纪念品）。';
  }
  return '约 5~10+ 回合完整三幕长线：托付重事、抉择与记忆回响，定格关系归宿并留下角色附记（与命定契约解耦；纯剧情模式，不发放物品与技能）。';
}

const BOND_CALLBACK_KEYS = [
  'onSelectChar',
  'onBackMobileList',
  'onChangeViewMode',
  'onChangeMinAffection',
  'onInputMinAffDraft',
  'onCommitMinAffDraft',
  'onToggleSearch',
  'onSearchInput',
  'onSearchComposing',
  'onClearSearch',
  'onToggleAwaySection',
  'onToggleHiddenOpen',
  'onStartBond',
  'onCancelPending',
  'onInsertDraft',
  'onRequestDisable',
  'onConfirmDisable',
  'onCancelDisable',
  'onRestoreChar',
  'onRemoveDisabledChar',
  'onToggleDisabledOpen',
  'onRequestDepart',
  'onConfirmDepart',
  'onCancelDepart',
  'onRestoreDepartedChar',
  'onToggleDepartedOpen',
  'onManualUnlock50',
  'onRequestAbandon',
  'onConfirmAbandon',
  'onCancelAbandon',
  'onJumpDiary',
  'onToggleBondLock',
  'onToggleRewardMenu',
  'onToggleRewardItem',
  'onToggleRewardSkill',
];

function createCallbackProxies(slotState) {
  const proxies = {};
  for (const key of BOND_CALLBACK_KEYS) {
    proxies[key] = (...args) => slotState.callbacks[key]?.(...args);
  }
  return proxies;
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
    departedOpen = false,
    disabledOpen = false,
    confirmDisableChar = '',
    confirmDepartChar = '',
    confirmAbandon = false,
    rewardMenuOpen = false,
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
    onRequestDepart,
    onConfirmDepart,
    onCancelDepart,
    onRestoreDepartedChar,
    onToggleDepartedOpen,
    onManualUnlock50,
    onRequestAbandon,
    onConfirmAbandon,
    onCancelAbandon,
    onJumpDiary,
    onToggleBondLock,
    onToggleRewardMenu,
    onToggleRewardItem,
    onToggleRewardSkill,
  } = {},
) {
  const bond = qb?.bond || {
    lockEnabled: true,
    rewardPrefs: { item: true, skill: true },
    active: null,
    pendingStart: null,
    characters: [],
    departedCharacters: [],
    disabledCharacters: [],
    hasAnyTrackable: false,
  };
  const rewardPrefs = normalizeBondRewardPrefs(bond.rewardPrefs);
  const chars = Array.isArray(bond.characters) ? bond.characters : [];
  const departedChars = Array.isArray(bond.departedCharacters) ? bond.departedCharacters : [];
  const disabledChars = Array.isArray(bond.disabledCharacters) ? bond.disabledCharacters : [];

  const slotState = {
    compact: Boolean(compact),
    mobileDetailOpen: Boolean(mobileDetailOpen),
    hasAnyTrackable: Boolean(bond.hasAnyTrackable),
    hasToolbar: false,
    searchExpanded: false,
    showSearchBtn: false,
    effMinAff: BOND_MIN_AFFECTION_DEFAULT,
    composing: false,
    callbacks: {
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
      onRequestDepart,
      onConfirmDepart,
      onCancelDepart,
      onRestoreDepartedChar,
      onToggleDepartedOpen,
      onManualUnlock50,
      onRequestAbandon,
      onConfirmAbandon,
      onCancelAbandon,
      onJumpDiary,
      onToggleBondLock,
      onToggleRewardMenu,
      onToggleRewardItem,
      onToggleRewardSkill,
    },
  };
  const cb = () => slotState.callbacks;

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
      el('p', 'qh-diary-preface-p', '• 可随时点击单角色 × 永久关闭其专属线（同步解 50 锁），也可直接切换全局 50 硬锁与羁绊奖励开关（支持纯剧情模式）。'),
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
        { click: () => cb().onConfirmDisable?.(charName) },
      ),
      el(
        'button',
        'qh-btn qh-btn--sm qh-btn--paper',
        '取消',
        { type: 'button' },
        { click: () => cb().onCancelDisable?.() },
      ),
    ]),
  ]);

  const renderConfirmDepartBox = (charName) => {
    const isAct = Boolean(bond.active && bond.active.character === charName);
    const isPend = Boolean(bond.pendingStart && bond.pendingStart.character === charName);
    const extraHint = isAct
      ? '同步中止该角色当前进行中的羁绊任务；'
      : (isPend ? '同步取消该角色的待开启预约；' : '');
    return el('div', 'qh-bond-confirm is-depart', [
      el(
        'div',
        'qh-bond-confirm-text',
        `将「${charName}」标记为已退场？${extraHint}会保留已有 50/100 里程碑进度、跳过 50 硬锁与世界书回喂，并将对应羁绊日记柔灰归档；之后可在底部折叠区随时恢复。`,
      ),
      el('div', 'qh-bond-confirm-actions', [
        el(
          'button',
          'qh-btn qh-btn--sm qh-btn--danger',
          '确认标记退场',
          { type: 'button', 'data-bond-confirm-depart': charName },
          { click: () => cb().onConfirmDepart?.(charName) },
        ),
        el(
          'button',
          'qh-btn qh-btn--sm qh-btn--paper',
          '取消',
          { type: 'button' },
          { click: () => cb().onCancelDepart?.() },
        ),
      ]),
    ]);
  };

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
            { click: () => cb().onRequestDisable?.(a.character) },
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
                  el('button', 'qh-btn qh-btn--sm qh-btn--danger', '确认中止', { type: 'button' }, { click: () => cb().onConfirmAbandon?.() }),
                  el('button', 'qh-btn qh-btn--sm qh-btn--paper', '取消', { type: 'button' }, { click: () => cb().onCancelAbandon?.() }),
                ]),
              ])
            : el('div', 'qh-bond-active-foot', [
                el('button', 'qh-btn qh-btn--sm qh-btn--ghost-ink', '修改模式 · 中止本次', { type: 'button' }, { click: () => cb().onRequestAbandon?.() }),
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
            { click: () => cb().onInsertDraft?.(p.character, p.tier, p.type) },
          ),
          el(
            'button',
            'qh-btn qh-btn--sm qh-btn--paper',
            '取消预约',
            { type: 'button' },
            { click: () => cb().onCancelPending?.() },
          ),
        ]),
      ]);
    }
    return null;
  };

  const buildListColumn = () => {
    const lockChipNode = el(
      'button',
      'qh-bond-lock-chip' + (bond.lockEnabled ? ' is-on' : ' is-off'),
      bond.lockEnabled ? '50硬锁：开' : '50硬锁：关',
      {
        type: 'button',
        'aria-pressed': bond.lockEnabled ? 'true' : 'false',
        'data-bond-lock-chip': '1',
        title: '点击原地切换全局 50 好感上限硬锁',
      },
      { click: () => cb().onToggleBondLock?.() },
    );

    const buildRewardToggleRow = (key, titleText, descText, checked, onClickFn) => {
      const checkNode = el('span', 'qh-bond-reward-opt-check', checked ? '✓' : '', { 'aria-hidden': 'true' });
      const stateNode = el('span', 'qh-bond-reward-opt-state', checked ? '开' : '关');
      const btnNode = el(
        'button',
        'qh-bond-reward-opt' + (checked ? ' is-checked' : ''),
        [
          checkNode,
          el('span', 'qh-bond-reward-opt-main', [
            el('span', 'qh-bond-reward-opt-title', titleText),
            el('span', 'qh-bond-reward-opt-desc', descText),
          ]),
          stateNode,
        ],
        {
          type: 'button',
          role: 'checkbox',
          'aria-checked': checked ? 'true' : 'false',
          'data-bond-reward-opt': key,
        },
        { click: onClickFn },
      );
      return { btnNode, checkNode, stateNode };
    };

    const rewardItemRow = buildRewardToggleRow(
      'item',
      '纪念品 / 实用物品',
      '50 档纪念物、100 档终章信物',
      rewardPrefs.item,
      () => cb().onToggleRewardItem?.(),
    );
    const rewardSkillRow = buildRewardToggleRow(
      'skill',
      '羁绊专属技能',
      '50 档轻量技能、100 档专属联动技',
      rewardPrefs.skill,
      () => cb().onToggleRewardSkill?.(),
    );
    const rewardFootNode = el('div', 'qh-bond-reward-pop-foot', bondRewardFootHint(rewardPrefs));
    const rewardPopoverNode = el(
      'div',
      'qh-bond-reward-popover',
      [
        el('div', 'qh-bond-reward-pop-head', [
          el('span', 'qh-bond-reward-pop-title', '羁绊结案奖励'),
        ]),
        rewardItemRow.btnNode,
        rewardSkillRow.btnNode,
        rewardFootNode,
      ],
      {
        role: 'group',
        'aria-label': '羁绊任务奖励开关',
        hidden: !rewardMenuOpen,
      },
    );
    const rewardChipNode = el(
      'button',
      `qh-bond-lock-chip qh-bond-reward-chip ${bondRewardToneClass(rewardPrefs)}${rewardMenuOpen ? ' is-open' : ''}`,
      `${bondRewardStatusLabel(rewardPrefs)} ${rewardMenuOpen ? '▴' : '▾'}`,
      {
        type: 'button',
        'aria-haspopup': 'true',
        'aria-expanded': rewardMenuOpen ? 'true' : 'false',
        'data-bond-reward-chip': '1',
        title: '点击展开羁绊纪念品与技能独立开关',
      },
      { click: () => cb().onToggleRewardMenu?.() },
    );
    const rewardWrapNode = el('div', 'qh-bond-reward-wrap', [rewardChipNode, rewardPopoverNode]);

    const head = el('div', 'qh-sheet-head qh-bond-head', [
      el('div', 'qh-sheet-head-main', [
        el('div', 'qh-sheet-kicker', 'COMPANION BONDS · 同伴羁绊'),
        el('h2', 'qh-sheet-title', '角色羁绊名录'),
      ]),
      el('div', 'qh-bond-head-chips', [lockChipNode, rewardWrapNode]),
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
          click: () => cb().onSelectChar?.(c.name),
        },
      );
    };

    const showSearchBtn = filtered.counts.total >= BOND_SEARCH_AUTO_MIN_COUNT || searchOpen || Boolean(searchQuery);
    const searchExpanded = searchOpen || Boolean(searchQuery);
    const effMinAff = filtered.minAffection;
    const minAffInputVal = minAffDraft !== null ? String(minAffDraft) : String(effMinAff);
    slotState.hasToolbar = chars.length > 0;
    slotState.searchExpanded = searchExpanded;
    slotState.showSearchBtn = showSearchBtn;
    slotState.effMinAff = effMinAff;

    const createResetBtn = () => el(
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
        click: () => cb().onChangeMinAffection?.(BOND_MIN_AFFECTION_DEFAULT),
      },
    );

    const createSearchClearBtn = () => el(
      'button',
      'qh-bond-search-clear',
      '清空',
      { type: 'button', 'data-bond-search-clear': '1' },
      { click: () => cb().onClearSearch?.() },
    );

    const segBtnMap = new Map();
    let minusBtnNode = null;
    let plusBtnNode = null;
    let affInputNode = null;
    let resetBtnNode = effMinAff !== BOND_MIN_AFFECTION_DEFAULT ? createResetBtn() : null;
    let searchToggleNode = null;
    let actionsBoxNode = null;
    let searchBarNode = null;
    let searchInputNode = null;
    let searchClearNode = searchQuery ? createSearchClearBtn() : null;

    const toolbar = chars.length > 0
      ? (() => {
          const segNodes = [
            { id: 'all', label: '全部', count: filtered.counts.all },
            { id: 'present', label: '在场', count: filtered.counts.present },
            { id: 'away', label: '离场', count: filtered.counts.away },
          ].map((seg) => {
            const btn = el(
              'button',
              'qh-bond-seg-btn' + (filtered.viewMode === seg.id ? ' is-active' : ''),
              `${seg.label} (${seg.count})`,
              {
                type: 'button',
                'data-bond-view': seg.id,
                'aria-pressed': filtered.viewMode === seg.id ? 'true' : 'false',
              },
              { click: () => cb().onChangeViewMode?.(seg.id) },
            );
            segBtnMap.set(seg.id, btn);
            return btn;
          });
          minusBtnNode = el(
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
              click: () => cb().onChangeMinAffection?.(Math.max(BOND_MIN_AFFECTION_MIN, slotState.effMinAff - BOND_MIN_AFFECTION_STEP)),
            },
          );
          affInputNode = el(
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
              input: (e) => cb().onInputMinAffDraft?.(e.target.value),
              blur: (e) => cb().onCommitMinAffDraft?.(e.target.value, e.currentTarget),
              keydown: (e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  e.stopPropagation();
                  e.currentTarget.blur();
                }
              },
            },
          );
          plusBtnNode = el(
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
              click: () => cb().onChangeMinAffection?.(Math.min(BOND_MIN_AFFECTION_MAX, slotState.effMinAff + BOND_MIN_AFFECTION_STEP)),
            },
          );
          searchToggleNode = showSearchBtn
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
                { click: () => cb().onToggleSearch?.() },
              )
            : null;
          actionsBoxNode = el('div', 'qh-bond-filter-actions', [resetBtnNode, searchToggleNode]);
          if (searchExpanded) {
            searchInputNode = el(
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
                compositionstart: () => {
                  slotState.composing = true;
                  cb().onSearchComposing?.(true);
                },
                compositionend: (e) => {
                  slotState.composing = false;
                  cb().onSearchComposing?.(false, e.target.value);
                },
                blur: (e) => {
                  if (slotState.composing) {
                    slotState.composing = false;
                    cb().onSearchComposing?.(false, e.target.value, { blurOnly: true });
                  }
                },
                input: (e) => {
                  if (e.isComposing) return;
                  cb().onSearchInput?.(e.target.value);
                },
                keydown: (e) => {
                  if (e.isComposing || e.keyCode === 229) {
                    if (e.key === 'Escape') e.stopPropagation();
                    return;
                  }
                  if (e.key === 'Escape') {
                    e.preventDefault();
                    e.stopPropagation();
                    cb().onClearSearch?.();
                  }
                },
              },
            );
            searchBarNode = el('div', 'qh-bond-search-bar', [searchInputNode, searchClearNode]);
          }
          return el('div', 'qh-bond-toolbar', [
            el('div', 'qh-bond-seg-tabs', segNodes, { role: 'group', 'aria-label': '羁绊角色视图切换' }),
            el('div', 'qh-bond-filter-row', [
              el('div', 'qh-bond-aff-control', [
                el('span', 'qh-bond-aff-label', '好感 ≥'),
                el('div', 'qh-bond-stepper', [minusBtnNode, affInputNode, plusBtnNode]),
              ]),
              actionsBoxNode,
            ]),
            searchBarNode,
          ]);
        })()
      : null;

    const listWrap = el('div', 'qh-bond-list');
    if (chars.length === 0) {
      const emptyMsg = departedChars.length > 0 && disabledChars.length === 0
        ? '当前活跃列表为空，已退场的角色可在下方折叠区随时恢复。'
        : (departedChars.length === 0 && disabledChars.length > 0
          ? '所有已结识角色的专属线均已关闭，可在下方折叠区随时恢复。'
          : '当前没有活跃的角色线，可在下方折叠区随时恢复。');
      listWrap.append(el('div', 'qh-bond-list-empty', emptyMsg));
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
                { click: () => cb().onClearSearch?.() },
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
                  { click: () => cb().onChangeMinAffection?.(BOND_MIN_AFFECTION_DEFAULT) },
                ),
                !hiddenOpen
                  ? el(
                      'button',
                      'qh-btn qh-btn--sm qh-btn--teal',
                      `展开已隐藏 (${filtered.counts.hidden})`,
                      { type: 'button' },
                      { click: () => cb().onToggleHiddenOpen?.() },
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
              { click: () => cb().onChangeMinAffection?.(BOND_MIN_AFFECTION_DEFAULT) },
            ),
            !hiddenOpen && filtered.counts.hidden > 0
              ? el(
                  'button',
                  'qh-btn qh-btn--sm qh-btn--teal',
                  `展开已隐藏 (${filtered.counts.hidden})`,
                  { type: 'button' },
                  { click: () => cb().onToggleHiddenOpen?.() },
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
            { click: () => cb().onToggleAwaySection?.() },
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
            { click: () => cb().onToggleHiddenOpen?.() },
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

    const departedSection = departedChars.length > 0
      ? el('div', 'qh-bond-drawer-wrap qh-bond-departed-wrap', [
          el(
            'button',
            'qh-bond-disabled-toggle qh-bond-departed-toggle' + (departedOpen ? ' is-open' : ''),
            [
              el('span', null, `已退场的角色（${departedChars.length}）`),
              el('span', 'qh-bond-disabled-caret', departedOpen ? '▴' : '▾'),
            ],
            {
              type: 'button',
              'aria-expanded': departedOpen ? 'true' : 'false',
              'data-bond-departed-toggle': '1',
            },
            { click: () => cb().onToggleDepartedOpen?.() },
          ),
          departedOpen
            ? el(
                'div',
                'qh-bond-departed-list',
                departedChars.map((dc) => {
                  const isMissing = dc.inRelations === false;
                  const msTag = dc.isDone100 ? '终章已定格' : (dc.isUnlocked50 ? '已破冰' : '');
                  const noteClip = dc.latestBondNote
                    ? (dc.latestBondNote.thought || dc.latestBondNote.attitude || '')
                    : '';
                  return el('div', 'qh-bond-departed-row' + (isMissing ? ' is-missing' : ''), [
                    el('div', 'qh-bond-departed-main', [
                      el('div', 'qh-bond-departed-head', [
                        el('span', 'qh-bond-departed-name', dc.name),
                        msTag ? el('span', 'qh-bond-departed-tag', msTag) : null,
                        el(
                          'span',
                          'qh-bond-departed-meta',
                          isMissing ? '已离册' : `好感 ${dc.affection}`,
                        ),
                      ]),
                      noteClip
                        ? el('div', 'qh-bond-departed-note', [
                            el('span', 'qh-bond-departed-quote', `“${noteClip}”`),
                            el(
                              'button',
                              'qh-bond-link-btn qh-bond-departed-diary-link',
                              '翻看日记 →',
                              { type: 'button', 'data-bond-departed-diary': dc.name },
                              { click: () => cb().onJumpDiary?.(dc.latestBondNote.diaryIndex) },
                            ),
                          ])
                        : null,
                    ]),
                    el(
                      'button',
                      'qh-btn qh-btn--sm qh-btn--paper',
                      '恢复',
                      { type: 'button', 'data-bond-restore-departed': dc.name },
                      { click: () => cb().onRestoreDepartedChar?.(dc.name) },
                    ),
                  ]);
                }),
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
            { click: () => cb().onToggleDisabledOpen?.() },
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
                          { click: () => cb().onRemoveDisabledChar?.(dc.name) },
                        )
                      : el(
                          'button',
                          'qh-btn qh-btn--sm qh-btn--paper',
                          '恢复',
                          { type: 'button', 'data-bond-restore': dc.name },
                          { click: () => cb().onRestoreChar?.(dc.name) },
                        ),
                  ]);
                }),
              )
            : null,
        ])
      : null;

    const initialBanner = buildActiveBanner();
    const initialListSlots = [listWrap, hiddenSection, departedSection, disabledSection].filter(Boolean);
    const bannerSlot = el('div', 'qh-bond-banner-slot', initialBanner ? [initialBanner] : []);
    const listSlot = el('div', 'qh-bond-list-slot', initialListSlots);

    return {
      head,
      lockChipNode,
      rewardChipNode,
      rewardPopoverNode,
      rewardItemRow,
      rewardSkillRow,
      rewardFootNode,
      bannerSlot,
      initialBanner,
      toolbar,
      segBtnMap,
      minusBtnNode,
      plusBtnNode,
      affInputNode,
      actionsBoxNode,
      resetBtnNode,
      searchToggleNode,
      searchBarNode,
      searchInputNode,
      searchClearNode,
      listSlot,
      initialListSlots,
      createResetBtn,
      createSearchClearBtn,
    };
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
    const isConfirmDepart = confirmDepartChar === c.name;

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
      el('div', 'qh-bond-detail-actions', [
        el(
          'button',
          'qh-btn qh-btn--sm qh-btn--ghost-ink qh-bond-depart-btn',
          '标记退场',
          { type: 'button', title: '归档为已退场角色（保留里程碑进度，可在底部随时恢复）', 'data-bond-depart': c.name },
          { click: () => cb().onRequestDepart?.(c.name) },
        ),
        el(
          'button',
          'qh-btn qh-btn--sm qh-btn--ghost-ink qh-bond-disable-btn',
          '× 关闭角色线',
          { type: 'button', title: '永久关闭该角色的专属任务线并解除 50 锁', 'data-bond-disable': c.name },
          { click: () => cb().onRequestDisable?.(c.name) },
        ),
      ]),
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
        el('p', 'qh-bond-ms-desc', describeBondMilestone(50, rewardPrefs)),
      ]),
      el('div', `qh-bond-milestone ${c.isDone100 ? 'is-done' : (c.affection >= 100 ? 'is-open' : 'is-wait')}`, [
        el('div', 'qh-bond-ms-head', [
          el('span', 'qh-bond-ms-badge is-100', '100 终章 / 归宿篇'),
          el('span', 'qh-bond-ms-state', tier100State),
        ]),
        el('p', 'qh-bond-ms-desc', describeBondMilestone(100, rewardPrefs)),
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
            { click: () => cb().onInsertDraft?.(c.name, bond.pendingStart.tier, bond.pendingStart.type) },
          ),
          el(
            'button',
            'qh-btn qh-btn--sm qh-btn--paper',
            '取消预约',
            { type: 'button' },
            { click: () => cb().onCancelPending?.() },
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
            { click: () => cb().onStartBond?.(c.name, act.tier, act.type, { appendDraft: true }) },
          ),
          el(
            'button',
            'qh-btn qh-btn--sm qh-btn--paper',
            '仅预约（自行对话）',
            { type: 'button', disabled: hasGlobalActive, 'data-bond-start': `${c.name}:${act.tier}:only` },
            { click: () => cb().onStartBond?.(c.name, act.tier, act.type, { appendDraft: false }) },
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
              { click: () => cb().onStartBond?.(c.name, sec.tier, sec.type, { appendDraft: true }) },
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
            { click: () => cb().onManualUnlock50?.(c.name) },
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
              { click: () => cb().onJumpDiary?.(c.latestBondNote.diaryIndex) },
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
      isConfirmDepart ? renderConfirmDepartBox(c.name) : null,
      progressBox,
      milestones,
      actionNodes.length ? el('div', 'qh-bond-actions-box', actionNodes) : null,
      noteCard,
    ]);
  };

  const cols = buildListColumn();
  const detailNode = (compact && !mobileDetailOpen) ? null : buildDetailColumn();
  const rightSheetNode = compact ? null : el('section', 'qh-page-sheet qh-page-right', [detailNode]);

  slotState.rebuildSlots = ({
    lockEnabled: nextLockEnabled,
    rewardPrefs: nextRewardPrefs,
    rewardMenuOpen: nextRewardMenuOpen,
    filtered: nextFiltered,
    minAffDraft: nextMinAffDraft,
    searchQuery: nextSearchQuery,
    bannerNode,
    listSlots,
    nextDetailNode,
  }) => {
    slotState.effMinAff = nextFiltered.minAffection;
    if (cols.lockChipNode) {
      cols.lockChipNode.className = 'qh-bond-lock-chip' + (nextLockEnabled ? ' is-on' : ' is-off');
      cols.lockChipNode.textContent = nextLockEnabled ? '50硬锁：开' : '50硬锁：关';
      cols.lockChipNode.setAttribute('aria-pressed', nextLockEnabled ? 'true' : 'false');
    }
    const normRw = normalizeBondRewardPrefs(nextRewardPrefs);
    const rwOpen = Boolean(nextRewardMenuOpen);
    if (cols.rewardChipNode) {
      cols.rewardChipNode.className = `qh-bond-lock-chip qh-bond-reward-chip ${bondRewardToneClass(normRw)}${rwOpen ? ' is-open' : ''}`;
      cols.rewardChipNode.textContent = `${bondRewardStatusLabel(normRw)} ${rwOpen ? '▴' : '▾'}`;
      cols.rewardChipNode.setAttribute('aria-expanded', rwOpen ? 'true' : 'false');
    }
    if (cols.rewardPopoverNode) {
      cols.rewardPopoverNode.hidden = !rwOpen;
    }
    const syncRow = (row, checked) => {
      if (!row || !row.btnNode) return;
      row.btnNode.className = 'qh-bond-reward-opt' + (checked ? ' is-checked' : '');
      row.btnNode.setAttribute('aria-checked', checked ? 'true' : 'false');
      if (row.checkNode) row.checkNode.textContent = checked ? '✓' : '';
      if (row.stateNode) row.stateNode.textContent = checked ? '开' : '关';
    };
    syncRow(cols.rewardItemRow, normRw.item);
    syncRow(cols.rewardSkillRow, normRw.skill);
    if (cols.rewardFootNode) {
      cols.rewardFootNode.textContent = bondRewardFootHint(normRw);
    }
    clearSlotContainer(cols.bannerSlot);
    if (bannerNode) cols.bannerSlot.append(bannerNode);

    const segCounts = {
      all: `全部 (${nextFiltered.counts.all})`,
      present: `在场 (${nextFiltered.counts.present})`,
      away: `离场 (${nextFiltered.counts.away})`,
    };
    for (const [mode, btn] of cols.segBtnMap.entries()) {
      const active = nextFiltered.viewMode === mode;
      btn.className = 'qh-bond-seg-btn' + (active ? ' is-active' : '');
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      btn.textContent = segCounts[mode];
    }
    if (cols.minusBtnNode) cols.minusBtnNode.disabled = nextFiltered.minAffection <= BOND_MIN_AFFECTION_MIN;
    if (cols.plusBtnNode) cols.plusBtnNode.disabled = nextFiltered.minAffection >= BOND_MIN_AFFECTION_MAX;

    const doc = globalThis.document;
    const nextAffVal = nextMinAffDraft !== null ? String(nextMinAffDraft) : String(nextFiltered.minAffection);
    const keepFocusedAffDraft = nextMinAffDraft !== null && doc && doc.activeElement === cols.affInputNode;
    if (cols.affInputNode && !keepFocusedAffDraft && cols.affInputNode.value !== nextAffVal) {
      cols.affInputNode.value = nextAffVal;
    }

    if (cols.actionsBoxNode) {
      const shouldShowReset = nextFiltered.minAffection !== BOND_MIN_AFFECTION_DEFAULT;
      if (shouldShowReset && !cols.resetBtnNode) {
        cols.resetBtnNode = cols.createResetBtn();
        insertNodeBefore(cols.actionsBoxNode, cols.resetBtnNode, cols.searchToggleNode);
      } else if (!shouldShowReset && cols.resetBtnNode) {
        removeChildNode(cols.actionsBoxNode, cols.resetBtnNode);
        cols.resetBtnNode = null;
      }
    }

    if (cols.searchBarNode) {
      const safeQuery = String(nextSearchQuery || '');
      if (cols.searchInputNode && !slotState.composing && (!doc || doc.activeElement !== cols.searchInputNode) && cols.searchInputNode.value !== safeQuery) {
        cols.searchInputNode.value = safeQuery;
      }
      if (safeQuery && !cols.searchClearNode) {
        cols.searchClearNode = cols.createSearchClearBtn();
        cols.searchBarNode.append(cols.searchClearNode);
      } else if (!safeQuery && cols.searchClearNode) {
        removeChildNode(cols.searchBarNode, cols.searchClearNode);
        cols.searchClearNode = null;
      }
    }

    clearSlotContainer(cols.listSlot);
    if (listSlots.length) cols.listSlot.append(...listSlots);

    if (rightSheetNode && nextDetailNode) {
      clearSlotContainer(rightSheetNode);
      rightSheetNode.append(nextDetailNode);
    }
  };

  if (compact) {
    if (mobileDetailOpen && selected) {
      const mobileDetailEl = el('div', 'qh-mobile-scroll qh-pocket-bond', [
        el('div', 'qh-diary-mobile-bar', [
          el(
            'button',
            'qh-btn qh-btn--sm qh-btn--paper',
            '← 返回角色列表',
            { type: 'button' },
            { click: () => cb().onBackMobileList?.() },
          ),
        ]),
        detailNode,
      ]);
      mobileDetailEl._qhBondSlotState = slotState;
      mobileDetailEl._qhBondSlotParts = { bannerNode: cols.initialBanner, listSlots: cols.initialListSlots, detailNode };
      return mobileDetailEl;
    }
    const mobileListEl = el('div', 'qh-mobile-scroll qh-pocket-bond', [
      cols.head,
      cols.bannerSlot,
      cols.toolbar,
      cols.listSlot,
    ]);
    mobileListEl._qhBondSlotState = slotState;
    mobileListEl._qhBondSlotParts = { bannerNode: cols.initialBanner, listSlots: cols.initialListSlots, detailNode: null };
    return mobileListEl;
  }

  const spreadEl = el('div', 'qh-spread qh-spread--bond', [
    el('section', 'qh-page-sheet qh-page-left', [
      cols.head,
      cols.bannerSlot,
      cols.toolbar,
      cols.listSlot,
    ]),
    el('div', 'qh-spine-crease', null, { 'aria-hidden': 'true' }),
    rightSheetNode,
  ]);
  spreadEl._qhBondSlotState = slotState;
  spreadEl._qhBondSlotParts = { bannerNode: cols.initialBanner, listSlots: cols.initialListSlots, detailNode };
  return spreadEl;
}

/**
 * 插槽式局部刷新「羁绊」页：保留外层分栏、toolbar 及其内活着的 `<input>` DOM 节点，
 * 仅重建横幅槽位、列表槽位与右侧详情页。结构切换（空态/移动端详情/搜索栏展开收起）时返回 `false` 回退全量渲染。
 */
export function patchBondViewInPlace(existingEl, qb, opts = {}) {
  const st = existingEl && existingEl._qhBondSlotState;
  if (!st || typeof st.rebuildSlots !== 'function') return false;
  const bond = qb?.bond || {};
  const chars = Array.isArray(bond.characters) ? bond.characters : [];
  const compact = Boolean(opts.compact);
  const mobileDetailOpen = Boolean(opts.mobileDetailOpen);
  if (
    st.compact !== compact ||
    !st.hasAnyTrackable ||
    !bond.hasAnyTrackable ||
    !st.hasToolbar ||
    chars.length === 0 ||
    st.mobileDetailOpen ||
    mobileDetailOpen
  ) {
    return false;
  }
  const filtered = filterBondCharacters(chars, {
    viewMode: opts.viewMode ?? 'all',
    minAffection: opts.minAffection ?? BOND_MIN_AFFECTION_DEFAULT,
    query: opts.searchQuery ?? '',
  });
  const searchOpen = Boolean(opts.searchOpen);
  const searchQuery = String(opts.searchQuery || '');
  const showSearchBtn = filtered.counts.total >= BOND_SEARCH_AUTO_MIN_COUNT || searchOpen || Boolean(searchQuery);
  const searchExpanded = searchOpen || Boolean(searchQuery);
  if (st.searchExpanded !== searchExpanded || st.showSearchBtn !== showSearchBtn) {
    return false;
  }

  st.callbacks = {};
  for (const key of BOND_CALLBACK_KEYS) st.callbacks[key] = opts[key];

  const tempRoot = renderBondView(qb, {
    ...opts,
    ...createCallbackProxies(st),
  });
  const parts = tempRoot && tempRoot._qhBondSlotParts;
  if (!parts) return false;

  st.rebuildSlots({
    lockEnabled: Boolean(bond.lockEnabled),
    rewardPrefs: normalizeBondRewardPrefs(bond.rewardPrefs),
    rewardMenuOpen: Boolean(opts.rewardMenuOpen),
    filtered,
    minAffDraft: opts.minAffDraft ?? null,
    searchQuery,
    bannerNode: parts.bannerNode || null,
    listSlots: parts.listSlots || [],
    nextDetailNode: parts.detailNode || null,
  });
  return true;
}
