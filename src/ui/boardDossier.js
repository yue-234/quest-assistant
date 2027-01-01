// 委托板顶部关注方向控件与任务卷宗详情渲染。

import { el, renderNoteCallout, renderQuestRewardsBox, formatQuestDeadline, renderQuestNotesPane, renderNotesStickyBar } from '../panelViews.js';
import { QUEST_STANCE_META, formatQuestRankLabel, effectiveChatCount, progressChatCount } from '../state.js';
import { deleteQuestNote, toggleExternalQuestNotes, setQuestStance, setQuestFocus, requestQuestRescan, cancelQuestRescan } from '../actions.js';
import { defaultQuestGenPrefs } from '../questPrefs.js';
import { isNoteUnread, countUnreadNotes } from '../notesSeen.js';
import * as host from '../host.js';
import {
  ui,
  ps,
  render,
  switchTab,
  jumpToDiary,
  run,
  toast,
  buildQuestDraft,
  questCatClass,
  questKeyOf,
  copyTextToClipboard,
  resetTransientFocusUi,
} from './panelStore.js';
import {
  ensureNotesSeenSnapshot,
  recordQuestNotesSeen,
  syncNoteSelectionForItem,
  handleNoteAppendAction,
  handleNoteCopyAction,
  executeIgnoreQuest,
  executeAbandonQuest,
  executeHideEventChain,
  renderCardQuickActions,
} from './boardActions.js';
import { createCompassWatermarkSvg, createPaperclipSvg, createWaxSealSvg, MAX_NOTE_SELECTION, defaultNoteActionKind } from '../panelViews.js';
import { toggleQuestIntent, cycleQuestRewardState } from '../actions.js';
import { hasChatPrefsSeeded, isDefaultQuestGenPrefs, markChatPrefsSeeded, normalizeQuestGenPrefs, readStoredQuestPrefs } from '../questPrefs.js';
import { clearCustomPresetPanelUi, chatArray, lastFloor, currentGeoData, currentEventHooks } from './panelStore.js';
import { rememberViewedClueQuest } from './boardActions.js';

export function buildFocusAndRescanControls(state, qb, regionDisplay) {
  const focus = qb.focus || { text: '', mode: 'long', active: false };
  const stance = qb.stance || 'auto';
  const hasCustomStance = stance !== 'auto';
  const stanceMeta = QUEST_STANCE_META[stance] || QUEST_STANCE_META.auto;
  const hasCustomPrefs = !!qb.hasCustomPrefs;
  const focusShort = focus.text.length > 6 ? `${focus.text.slice(0, 6)}…` : focus.text;
  const focusModeTag = focus.mode === 'once' ? '本次' : '长期';
  const customizeActive = (focus.active && !!focus.text) || hasCustomStance || hasCustomPrefs;
  const focusToggleText = focus.active && focus.text
    ? `定制：${focusShort} · ${focusModeTag}`
    : (hasCustomStance
      ? `定制 · ${stanceMeta.shortLabel}`
      : (hasCustomPrefs ? '委托定制 · 已选' : '委托定制'));
  const customizeParts = [];
  if (hasCustomStance) customizeParts.push(`行动立场：${stanceMeta.label}`);
  if (focus.active && focus.text) customizeParts.push(`关注方向（${focusModeTag}）：${focus.text}`);
  if (hasCustomPrefs && qb.genPrefsSummary) customizeParts.push(`风格偏好：${qb.genPrefsSummary}`);
  const focusToggleTitle = customizeParts.length
    ? `${customizeParts.join('；')}（点击打开委托定制页）`
    : '打开委托定制页（设置当前存档行动立场、关注方向、风格偏好与词条开关）';

  const triggerRescan = (isNullCore) => {
    ui.confirmDeleteTrait = '';
    const curChatId = host.readChatId?.() || '';
    const storedPrefs = readStoredQuestPrefs(host.readStorage);
    const shouldSeed = Boolean(
      !hasCustomPrefs
      && curChatId
      && !hasChatPrefsSeeded(host.readStorage, curChatId)
      && !isDefaultQuestGenPrefs(storedPrefs),
    );
    return run(
      '已预约重扫',
      (s) => {
        const liveChat = chatArray();
        return requestQuestRescan(s, lastFloor(), effectiveChatCount(liveChat), {
          nullCore: isNullCore,
          chat: liveChat,
          progressCount: progressChatCount(liveChat),
          geoData: currentGeoData(),
          customQuietZones: ui.customQuietZones,
          eventHooks: currentEventHooks(),
          ...(shouldSeed ? { genPrefs: storedPrefs } : {}),
        });
      },
      {
        redraw: true,
        after: () => {
          if (shouldSeed && curChatId) markChatPrefsSeeded(host.writeStorage, curChatId);
        },
      },
    );
  };

  const triggerCancelRescan = (isNullCore) => {
    ui.confirmDeleteTrait = '';
    return run(
      '已取消预约重扫',
      (s) => {
        const liveChat = chatArray();
        return cancelQuestRescan(s, lastFloor(), effectiveChatCount(liveChat), {
          nullCore: isNullCore,
          chat: liveChat,
          progressCount: progressChatCount(liveChat),
        });
      },
      { redraw: true },
    );
  };

  const openStorySpacePage = () => {
    ui.boardSubPage = 'storySpace';
    ui.storyGenderDraft = null;
    ui.quietZoneDraft = '';
    ps.storyGenderComposing = false;
    ps.quietZoneComposing = false;
    render({ resetScroll: true });
  };

  const customQuietCount = Array.isArray(ui.customQuietZones) ? ui.customQuietZones.length : 0;
  const quietActiveHighlight = qb.isQuietSpace || customQuietCount > 0;
  const quietManageBtn = el(
    'button',
    'qh-region-tool-btn qh-region-quiet-manage-btn' + (quietActiveHighlight ? ' is-active' : ''),
    qb.isQuietSpace
      ? '静默中'
      : (customQuietCount > 0 ? `静默空间 · ${customQuietCount}` : '静默空间'),
    {
      type: 'button',
      title: qb.isQuietSpace
        ? `当前位于静默空间「${qb.regionName || qb.quietTargetName}」，点击进入静默空间与主角偏好管理`
        : '打开「剧情与空间设置」二级页，管理静默空间与原创主角性别偏好',
    },
    { click: openStorySpacePage },
  );

  const mobileDay = state?.day || qb.updatedDay || '';
  const regionCard = el('section', 'qh-region-header', [createCompassWatermarkSvg()]);
  const titleCell = el('div', 'qh-region-title-cell', [
    el('span', 'qh-quest-region', regionDisplay),
    el('span', 'qh-region-kicker', '当前位置'),
  ]);

  const summaryParts = [];
  if (qb.counts.eventChain > 0) summaryParts.push(`事件链 ${qb.counts.eventChain}`);
  if (qb.counts.formal > 0) summaryParts.push(`原版 ${qb.counts.formal}`);
  if (qb.counts.story > 0) summaryParts.push(`剧情 ${qb.counts.story}`);
  summaryParts.push(`主线 ${qb.counts.local}`);
  summaryParts.push(`支线 ${qb.counts.side}`);
  const footNodes = [];
  if (qb.counts.total > 0) {
    summaryParts.forEach((part, idx) => {
      const isFirst = idx === 0;
      const isLast = idx === summaryParts.length - 1;
      if (!isFirst) footNodes.push(' · ');
      const prefix = isFirst ? `共 ${qb.counts.total} 份（` : '';
      const suffix = isLast ? '）' : '';
      footNodes.push(el('span', 'qh-region-foot-seg', `${prefix}${part}${suffix}`));
    });
    footNodes.push('· ', el('span', 'qh-region-foot-seg', `锁定 ${qb.counts.intent}`));
    if (qb.counts.accepted > 0) {
      footNodes.push(' · ', el('span', 'qh-region-foot-seg', `进行中 ${qb.counts.accepted}`));
    }
  } else {
    footNodes.push('随剧情与跨区移动静默同步；同城走动不会误刷任务');
  }
  const regionFoot = el('div', (qb.rescanPending || qb.rescanInFlight) ? 'qh-region-foot is-gold' : 'qh-region-foot', [
    mobileDay ? el('span', 'qh-region-day-mobile', `${mobileDay} · `) : null,
    el('span', null, footNodes),
  ]);

  const toolsCell = el('div', 'qh-region-tools-cell', [
    quietManageBtn,
    el(
      'button',
      'qh-focus-toggle' + (customizeActive ? ' is-active' : ''),
      focusToggleText,
      {
        type: 'button',
        title: focusToggleTitle,
      },
      {
        click: () => {
          const curChatId = host.readChatId?.() || '';
          const storedPrefs = readStoredQuestPrefs(host.readStorage);
          const initialPrefs = hasCustomPrefs
            ? qb.genPrefs
            : (!hasChatPrefsSeeded(host.readStorage, curChatId) && !isDefaultQuestGenPrefs(storedPrefs)
              ? storedPrefs
              : defaultQuestGenPrefs());
          ui.boardSubPage = 'customize';
          ui.focusDraftText = focus.active ? focus.text : '';
          ui.focusDraftMode = focus.active && focus.mode === 'once' ? 'once' : 'long';
          ui.prefsDraft = normalizeQuestGenPrefs(initialPrefs);
          ui.prefsDetailOpen = false;
          clearCustomPresetPanelUi();
          ps.focusComposing = false;
          render({ resetScroll: true });
        },
      },
    ),
  ]);

  const primaryCell = el('div', 'qh-region-primary-cell');
  if (qb.rescanInFlight) {
    primaryCell.append(
      el('button', 'qh-btn qh-btn--seal qh-region-primary-btn is-pending', '重扫生成中…', {
        type: 'button',
        disabled: true,
        title: '本轮地区情报重扫正在随 AI 回复生成中，请等待本轮回复结束',
      }),
    );
  } else if (qb.rescanPending) {
    primaryCell.append(
      el(
        'button',
        'qh-btn qh-btn--seal qh-region-primary-btn is-pending',
        qb.rescanPendingWildExplore ? '取消探索预约' : '取消预约重扫',
        {
          type: 'button',
          title: qb.rescanPendingWildExplore
            ? '点击取消本次野外区域机遇探索预约'
            : (qb.nullCore
              ? '点击取消本次地区情报重扫预约（恢复今日免费次数）'
              : `点击取消本次地区情报重扫预约（退还 ${qb.rescanFp} FP）`),
        },
        { click: () => triggerCancelRescan(qb.nullCore) },
      ),
    );
  } else if (qb.isQuietSpace) {
    primaryCell.append(
      el(
        'button',
        'qh-region-quiet-status-pill',
        '静默空间中',
        {
          type: 'button',
          title: `当前位于静默空间「${qb.regionName || qb.quietTargetName}」，暂不刷新本地委托与偶遇；点击进入管理`,
        },
        { click: openStorySpacePage },
      ),
    );
  } else if (qb.noLocation) {
    /* 地点未就绪不显示重扫/野外探索按钮 */
  } else if (qb.wildFreeExplore) {
    primaryCell.append(
      el(
        'button',
        'qh-btn qh-btn--seal qh-region-primary-btn',
        '探索本区机遇（免费）',
        {
          type: 'button',
          title: '探索当前野外冒险区域的无雇主机遇与线索（免费，不消耗 FP 且不占每日重扫次数；保留已接取与已锁定委托）',
        },
        { click: () => triggerRescan(qb.nullCore) },
      ),
    );
  } else if (qb.nullCore) {
    if (qb.rescanCooldownToday) {
      primaryCell.append(el('button', 'qh-btn qh-btn--seal qh-region-primary-btn', '今日已重扫', { type: 'button', disabled: true }));
    } else {
      primaryCell.append(
        el(
          'button',
          'qh-btn qh-btn--seal qh-region-primary-btn',
          '重扫 · 每日 1 次',
          { type: 'button', title: '每日免费重扫 1 次未接取且未锁定情报' },
          { click: () => triggerRescan(true) },
        ),
      );
    }
  } else if (state.fp < qb.rescanFp) {
    primaryCell.append(el('button', 'qh-btn qh-btn--seal qh-region-primary-btn', `FP 不足 (${qb.rescanFp})`, { type: 'button', disabled: true }));
  } else {
    primaryCell.append(
      el(
        'button',
        'qh-btn qh-btn--seal qh-region-primary-btn',
        `重扫 · ${qb.rescanFp} FP`,
        { type: 'button', title: `消耗 ${qb.rescanFp} FP 重扫未接取且未锁定情报` },
        { click: () => triggerRescan(false) },
      ),
    );
  }

  const regionGrid = el('div', 'qh-region-grid', [titleCell, primaryCell, regionFoot, toolsCell]);
  regionCard.append(regionGrid);

  return regionCard;
}

/** 判断当前任务卷宗是否允许进入行动笔记二级页（PC/手机端统一口径，防止重绘时双顶栏或残留模式类）。 */
export function canOpenNotesSubView(item, compact = false) {
  if (!item) return false;
  const hasNotes = Array.isArray(item.notes) ? item.notes.length > 0 : (Number(item.noteCount) || 0) > 0;
  const notesMode = item.notesMode
    || ((item.fromFormalOnly || item.isEventChain) ? 'opt-in' : (item.category === '支线任务' ? 'none' : 'auto'));
  const isOptInNotes = notesMode === 'opt-in';
  const isOptInEnabled = Boolean(item.notesEnabled);
  return hasNotes || (isOptInNotes && isOptInEnabled) || (notesMode === 'auto' && !compact);
}

export function renderQuestDossier(item, { inPocket = false, compact = false, stickyBar = null, siblingItems = null, onSubTabChange = null, onBackToList = null } = {}) {
  const catCls = questCatClass(item);
  const diaryIdx = typeof item.diaryIndex === 'number' ? item.diaryIndex : -1;
  const qKey = questKeyOf(item);
  const notesList = Array.isArray(item.notes) ? item.notes : [];
  const hasNotes = notesList.length > 0;
  const notesKey = item.notesKey || item.stableNoteId || item.id || '';
  const notesMode = item.notesMode
    || ((item.fromFormalOnly || item.isEventChain) ? 'opt-in' : (item.category === '支线任务' ? 'none' : 'auto'));
  const isOptInNotes = notesMode === 'opt-in';
  const isOptInEnabled = Boolean(item.notesEnabled);
  const isOptInOffNoNotes = isOptInNotes && !isOptInEnabled && !hasNotes;
  const seenSnapshot = ensureNotesSeenSnapshot();
  const unreadNotesCount = hasNotes ? countUnreadNotes(seenSnapshot, notesKey, notesList) : 0;
  const showNotesStackBtn = hasNotes || (!compact && (notesMode === 'auto' || isOptInNotes));
  const allowNotesSubView = canOpenNotesSubView(item, compact);
  const activeSubTab = allowNotesSubView && ui.questSubTab[qKey] === 'notes' ? 'notes' : 'detail';

  const triggerOptInNotesToggle = (wantOn) => {
    const toggleKey = item.notesToggleKey || item.stableNoteId || notesKey || item.id || '';
    const aliases = [
      item.notesToggleKey,
      item.stableNoteId,
      item.notesKey,
      item.eventHookId,
      item.title,
      item.displayTitle,
    ].filter(Boolean);
    void run(
      wantOn ? '已开启行动笔记，下回合起自动记录线索' : '已关闭该任务的行动笔记自动记录',
      (s) => toggleExternalQuestNotes(s, toggleKey, { enabled: wantOn, aliases }),
      {
        redraw: true,
        after: () => {
          if (!wantOn && !hasNotes && ui.questSubTab[qKey] === 'notes') {
            ui.questSubTab[qKey] = 'detail';
          }
        },
      },
    );
  };

  const dossier = el(
    'article',
    `qh-dossier ${catCls}${item.accepted ? ' is-accepted' : ''}${item.intent && !item.accepted ? ' is-intent' : ''}${item.staleRegion ? ' is-stale' : ''}${inPocket ? ' is-pocket-body' : ''}`,
  );

  // 详情内容容器（拆分上方独立正文滚区 + 底部恒定吸底操作栏，不随上下文长度漂移）
  const detailPane = el('div', 'qh-dossier-pane qh-dossier-pane--detail');
  const detailScroll = el('div', 'qh-dossier-detail-scroll');
  const detailFooter = el('div', 'qh-dossier-footer');

  // 顶部徽章与地点/时限纸条
  const leadBadge = item.isEventChain
    ? el('span', 'qh-qbadge qh-qbadge--chain', '事件链')
    : (item.fromFormalOnly
      ? el('span', 'qh-qbadge qh-qbadge--sync', '原版任务')
      : el('span', `qh-qbadge qh-qbadge--cat ${catCls}`, item.category));
  const badges = el('div', 'qh-quest-badges', [
    leadBadge,
    item.rank && item.rank !== '事件链' && item.rank !== '原版'
      ? el('span', 'qh-qbadge qh-qbadge--rank', formatQuestRankLabel(item.rank, { spaced: true }))
      : null,
    el('span', 'qh-qbadge qh-qbadge--way', item.way || '委托接取'),
  ]);
  if (item.accepted) badges.append(el('span', 'qh-qbadge qh-qbadge--accepted', '进行中'));
  if (item.accepted && item.storyStage) badges.append(el('span', 'qh-qbadge qh-qbadge--progress', item.storyStage));
  if (item.progress && !item.storyStatus) badges.append(el('span', 'qh-qbadge qh-qbadge--progress', '局势变动'));
  if (item.intent && !item.accepted) badges.append(el('span', 'qh-qbadge qh-qbadge--intent', '★ 已锁定'));
  if (item.staleRegion) badges.append(el('span', 'qh-qbadge qh-qbadge--stale', '异地旧档'));

  const head = el('div', 'qh-dossier-head', [badges]);
  const dlInfo = formatQuestDeadline(item);
  const showChannelSlip = !item.fromFormalOnly && !!item.channelLabel;
  if (item.location || dlInfo || showChannelSlip) {
    const slips = el('div', 'qh-meta-slips', [
      showChannelSlip
        ? el('span', `qh-meta-slip ${item.channelType === 'public' ? 'is-channel-public' : 'is-channel-private'}`, item.channelType === 'public' ? '公开' : '非公开')
        : null,
      item.location ? el('span', 'qh-meta-slip', `地点 · ${item.location}`) : null,
      dlInfo ? el('span', `qh-meta-slip is-deadline is-${dlInfo.urgency}`, dlInfo.slipText) : null,
    ]);
    head.append(slips);
  }

  // 右上角固定尺寸回形针「行动笔记」入口按钮（普通支线无笔记不渲染；原版/事件链未开启时直接作为一键开启入口）
  let notesEntryBtn = null;
  if (showNotesStackBtn) {
    const previewItems = hasNotes
      ? notesList.slice(0, 2).map((n) => {
          const isDone = n.status === '已核实' || n.status === '已准备';
          return el('li', null, [
            el('span', 'qh-mini-box' + (isDone ? ' is-checked' : ''), isDone ? '✓' : '', { 'aria-hidden': 'true' }),
            el('span', 'qh-stack-line-txt', n.tag || n.content || '行动线索'),
          ]);
        })
      : [
          el(
            'li',
            'qh-stack-empty-txt',
            isOptInOffNoNotes ? '未开启' : (isOptInNotes && isOptInEnabled ? '已开启 · 待记录' : '暂无线索'),
          ),
        ];

    const stackCls = 'qh-notes-stack-btn'
      + (hasNotes ? '' : ' is-empty')
      + (isOptInOffNoNotes ? ' is-optin-off' : '')
      + (isOptInNotes && isOptInEnabled && !hasNotes ? ' is-optin-on' : '');
    const stackCtaText = isOptInOffNoNotes
      ? '开启记录 +'
      : (hasNotes
        ? (isOptInNotes && !isOptInEnabled ? '已暂停 · 查看 ▸' : '点击展开平铺 ▸')
        : '展开查看 ▸');
    const stackTitle = isOptInOffNoNotes
      ? '默认不消耗上下文；点击为此任务开启行动笔记，下回合起自动记录线索'
      : (hasNotes
        ? `查看本任务的 ${item.noteCount} 条行动笔记`
        : '当前暂无线索，点击可查看行动笔记页');

    notesEntryBtn = el(
      'button',
      stackCls,
      [
        el('span', 'qh-stack-layer-back', null, { 'aria-hidden': 'true' }),
        el('span', 'qh-stack-layer-mid', null, { 'aria-hidden': 'true' }),
        createPaperclipSvg(),
        el('div', 'qh-notes-stack-card', [
          el('div', 'qh-stack-head', [
            el('span', 'qh-stack-title', hasNotes ? `行动笔记 (${item.noteCount})` : '行动笔记'),
            unreadNotesCount > 0 ? el('span', 'qh-stack-dot', null, { 'aria-label': `${unreadNotesCount} 条未读` }) : null,
          ]),
          el('ul', 'qh-stack-lines', previewItems),
          el('div', 'qh-stack-cta', stackCtaText),
        ]),
      ],
      {
        type: 'button',
        'data-dossier-tab': isOptInOffNoNotes ? 'optin-notes' : 'notes',
        title: stackTitle,
      },
    );
    if (isOptInOffNoNotes) {
      notesEntryBtn.addEventListener('click', () => triggerOptInNotesToggle(true));
    }
  }

  // 头部左右双栏（左：徽章+纸条+标题；右：固定尺寸回形针便签按钮）
  const heroMain = el('div', 'qh-detail-hero-main', [
    head,
    !inPocket ? el('h3', 'qh-quest-title', item.displayTitle || item.title) : null,
  ]);
  detailScroll.append(el('div', 'qh-detail-hero', [heroMain, notesEntryBtn]));
  detailScroll.append(el('div', 'qh-flourish-hr', null, { 'aria-hidden': 'true' }));

  if (item.summary) {
    detailScroll.append(el('p', 'qh-quest-summary', item.summary));
  }

  // 本地主线原地演进公开动态（仅展示公开已知现状、人物与前情纪要）
  const hasStoryDynamic = Boolean(
    item.accepted
    && (item.storyStatus || item.storyPeople || (Array.isArray(item.storyRecaps) && item.storyRecaps.length > 0)),
  );
  if (hasStoryDynamic) {
    const dynChildren = [
      el('div', 'qh-quest-progress-head', [
        el('span', 'qh-quest-progress-label', '当前局势'),
        item.storyStage ? el('span', 'qh-quest-progress-day', `阶段 · ${item.storyStage}`) : null,
      ]),
    ];
    if (item.storyPeople) {
      dynChildren.push(el('div', 'qh-quest-story-people', `出场人物：${item.storyPeople}`));
    }
    if (item.storyStatus) {
      dynChildren.push(el('div', 'qh-quest-progress-text', item.storyStatus));
    }
    if (Array.isArray(item.storyRecaps) && item.storyRecaps.length > 0) {
      const recapDetails = el('details', 'qh-quest-story-recaps', [
        el('summary', 'qh-quest-story-recaps-sum', `前情纪要 (${item.storyRecaps.length})`),
        el(
          'ul',
          'qh-quest-story-recaps-list',
          item.storyRecaps.map((line) => el('li', null, line)),
        ),
      ]);
      dynChildren.push(recapDetails);
    }
    detailScroll.append(el('div', 'qh-quest-progress is-living-story', dynChildren));
  }

  // 最新进展条（已有原地「当前局势」现状时省略，避免与同步自任务面板的复述内容重复）
  if (item.progress && !item.storyStatus) {
    const progMeta = item.isEventChain
      ? '同步自事件链'
      : (item.accepted ? '同步自任务面板' : item.updatedDay);
    detailScroll.append(
      el('div', 'qh-quest-progress' + (hasStoryDynamic ? ' is-panel-sync' : ''), [
        el('div', 'qh-quest-progress-head', [
          el('span', 'qh-quest-progress-label', '最新进展'),
          progMeta ? el('span', 'qh-quest-progress-day', progMeta) : null,
        ]),
        el('div', 'qh-quest-progress-text', item.progress),
      ]),
    );
  }

  // 切入指引纸条（已接取的常规委托/悬赏切换为更贴合执行期的「委托指引」）
  if (item.guide) {
    const rawGuideLabel = item.guideLabel || '切入指引';
    const guideLabelText = item.accepted && (rawGuideLabel === '接取指引' || rawGuideLabel === '悬赏指引')
      ? '委托指引'
      : rawGuideLabel;
    detailScroll.append(
      el('div', 'qh-quest-guide', [
        el('span', 'qh-quest-guide-label', guideLabelText),
        el('span', 'qh-quest-guide-text', item.guide),
      ]),
    );
  }

  // 预期收益印章勾选区（剧情 6 栏启用专属圆满奖励横幅 + 固定 5 列信封）
  const rewardBox = renderQuestRewardsBox(item, {
    rewardDisplayMode: ui.rewardDisplayMode,
    rewardScale: ui.rewardScale,
    questEditRewards: ui.questEditRewards,
    onCycleSlot: (questId, slotNo, questTitle) => run(
      '已更新收益状态',
      (s) => cycleQuestRewardState(s, questId, slotNo, questTitle),
      { redraw: false },
    ),
  });
  detailScroll.append(rewardBox);

  // 右下折角跳转冒险日记（留在正文滚动区末尾，避免遮挡固定底栏）
  if (diaryIdx >= 0) {
    detailScroll.append(
      el('div', 'qh-dossier-diary-corner', [
        el(
          'button',
          'qh-fold-jump-btn',
          '翻阅关联冒险日记 ↗',
          { type: 'button', title: '跳转到对应的冒险日记' },
          { click: () => jumpToDiary(diaryIdx) },
        ),
      ]),
    );
  }

  let mobileOptInOpenNotesBtn = null;
  const buildMobileOptInNotesBtn = () => {
    if (!compact || !isOptInNotes || hasNotes) return null;
    if (isOptInEnabled) {
      mobileOptInOpenNotesBtn = el(
        'button',
        'qh-btn qh-btn--xs qh-btn--paper qh-btn--optin-notes is-on',
        '笔记 · 已开',
        { type: 'button', 'data-dossier-tab': 'notes', title: '行动笔记已开启，点击查看或关闭记录' },
      );
      return mobileOptInOpenNotesBtn;
    }
    return el(
      'button',
      'qh-btn qh-btn--xs qh-btn--paper qh-btn--optin-notes',
      '+ 笔记',
      { type: 'button', 'data-optin-notes': 'enable', title: '默认不消耗上下文；点击为此任务开启行动笔记' },
      { click: () => triggerOptInNotesToggle(true) },
    );
  };

  // 底部固定操作栏（事件链仅提供前端隐藏，普通进行中提供放弃委托，未接取保留火漆印接取与忽略）
  if (item.isEventChain) {
    const hideConfirmToken = `hide-chain:${qKey}`;
    const hideConfirming = ui.confirmIgnoreQuest === hideConfirmToken;
    detailFooter.append(
      el('div', 'qh-quest-accepted-bar has-action' + (hideConfirming ? ' is-confirming' : ''), [
        el(
          'span',
          'qh-quest-accepted-text',
          hideConfirming
            ? '仅从手记隐藏，不改动原事件链变量，可在列表底部恢复'
            : '✓ 来自独立事件链，进度与收获以原事件链为准',
        ),
        el(
          'div',
          'qh-quest-accepted-actions',
          hideConfirming
            ? [
                el(
                  'button',
                  'qh-btn qh-btn--xs qh-btn--danger qh-btn--chain-hide-confirm',
                  '确认隐藏',
                  { type: 'button', title: '仅从手记隐藏该事件链，不改动原事件链变量' },
                  { click: () => executeHideEventChain(item, siblingItems) },
                ),
                el(
                  'button',
                  'qh-btn qh-btn--xs qh-btn--paper qh-btn--chain-hide-cancel',
                  '取消',
                  { type: 'button', title: '取消隐藏' },
                  {
                    click: () => {
                      ui.confirmIgnoreQuest = '';
                      render({ resetScroll: false });
                    },
                  },
                ),
              ]
            : [
                buildMobileOptInNotesBtn(),
                el(
                  'button',
                  'qh-btn qh-btn--xs qh-btn--ghost-ink qh-btn--chain-hide',
                  '隐藏',
                  { type: 'button', title: '仅从手记隐藏该事件链，不改动原事件链变量（需二次确认）' },
                  {
                    click: () => {
                      ui.confirmIgnoreQuest = hideConfirmToken;
                      render({ resetScroll: false });
                    },
                  },
                ),
              ],
        ),
      ]),
    );
  } else if (item.fromFormalOnly || item.accepted) {
    const abandonConfirmToken = `abandon:${qKey}`;
    const abandonConfirming = ui.confirmIgnoreQuest === abandonConfirmToken;
    const hasTrackedRewards = (Array.isArray(item.rewardItems) && item.rewardItems.length > 0)
      || (Array.isArray(item.rewards) && item.rewards.length > 0);
    const baseAcceptedText = item.fromFormalOnly
      ? '✓ 来自原版任务列表，进度自动同步'
      : (hasTrackedRewards
        ? '✓ 已接取并追踪中 · 进展同步自任务面板，收益按实际进度与结案兑现'
        : '✓ 已接取并追踪中 · 进展自动同步');
    detailFooter.append(
      el('div', 'qh-quest-accepted-bar has-action' + (abandonConfirming ? ' is-confirming' : ''), [
        el(
          'span',
          'qh-quest-accepted-text',
          abandonConfirming ? '确认放弃该委托并同步从任务列表移出？' : baseAcceptedText,
        ),
        el(
          'div',
          'qh-quest-accepted-actions',
          abandonConfirming
            ? [
                el(
                  'button',
                  'qh-btn qh-btn--xs qh-btn--danger qh-btn--quest-abandon-confirm',
                  '确认放弃',
                  { type: 'button', title: '确认放弃该委托并同步移出任务列表' },
                  { click: () => { void executeAbandonQuest(item, siblingItems); } },
                ),
                el(
                  'button',
                  'qh-btn qh-btn--xs qh-btn--paper qh-btn--quest-abandon-cancel',
                  '取消',
                  { type: 'button', title: '取消放弃' },
                  {
                    click: () => {
                      ui.confirmIgnoreQuest = '';
                      render({ resetScroll: false });
                    },
                  },
                ),
              ]
            : [
                buildMobileOptInNotesBtn(),
                el(
                  'button',
                  'qh-btn qh-btn--xs qh-btn--ghost-ink qh-btn--quest-abandon',
                  '放弃委托',
                  { type: 'button', title: '放弃该委托并同步移出任务列表（需二次确认）' },
                  {
                    click: () => {
                      ui.confirmIgnoreQuest = abandonConfirmToken;
                      render({ resetScroll: false });
                    },
                  },
                ),
              ],
        ),
      ]),
    );
  } else {
    const draftHint = item.wayKind === 'crisis'
      ? '将现场介入草稿追加到输入框末尾'
      : (item.wayKind === 'clue' ? '将线索行动草稿追加到输入框末尾' : '将寻人接取草稿追加到输入框末尾');
    const detailConfirming = ui.confirmIgnoreQuest === `detail:${qKey}`;
    detailFooter.append(
      el('div', 'qh-quest-foot' + (detailConfirming ? ' is-confirming' : ''), [
        el(
          'button',
          'qh-btn qh-btn--sm qh-btn--teal qh-btn--quest-accept',
          [
            createWaxSealSvg(),
            el('span', 'qh-accept-btn-label', '接取委托'),
          ],
          { type: 'button', title: draftHint },
          {
            click: async () => {
              const draftText = buildQuestDraft(item);
              const res = await host.appendInput(draftText);
              if (res.mode === 'appended') {
                host.toast('行动草稿已追加到输入框末尾，可微调后发送', 'ok');
                ps.app.close({ focusInputBox: true });
              } else if (res.mode === 'clipboard') {
                host.toast('未能直接写入输入框，行动草稿已复制到剪贴板', 'ok');
              } else {
                toast('未能写入输入框，请在聊天框手动输入行动', 'err');
              }
            },
          },
        ),
        !compact
          ? el(
              'button',
              'qh-btn qh-btn--sm qh-btn--paper qh-btn--quest-lock' + (item.intent ? ' is-intent-on' : ''),
              item.intent ? '★ 取消锁定' : '☆ 锁定委托',
              { type: 'button', title: '锁定后换区或重扫不清除' },
              {
                click: () => {
                  ui.confirmIgnoreQuest = '';
                  void run(
                    item.intent ? '已取消锁定' : '已锁定任务',
                    (s) => toggleQuestIntent(s, item.id, item.title),
                    { redraw: false },
                  );
                },
              },
            )
          : null,
        ...(detailConfirming
          ? [
              el(
                'button',
                'qh-btn qh-btn--sm qh-btn--danger qh-btn--quest-ignore-confirm',
                '确认忽略',
                { type: 'button', title: '确认忽略并移出当前委托板' },
                { click: () => { void executeIgnoreQuest(item, siblingItems); } },
              ),
              el(
                'button',
                'qh-btn qh-btn--sm qh-btn--paper qh-btn--quest-ignore-cancel',
                '取消',
                { type: 'button', title: '取消忽略' },
                {
                  click: () => {
                    ui.confirmIgnoreQuest = '';
                    render();
                  },
                },
              ),
            ]
          : [
              el(
                'button',
                'qh-btn qh-btn--sm qh-btn--ghost-ink qh-btn--quest-ignore',
                '✕ 忽略',
                { type: 'button', title: '忽略该委托（需二次确认）' },
                {
                  click: () => {
                    ui.confirmIgnoreQuest = `detail:${qKey}`;
                    render();
                  },
                },
              ),
            ]),
      ]),
    );
  }

  detailPane.append(detailScroll, detailFooter);

  if (!allowNotesSubView) {
    dossier.append(detailPane);
    return dossier;
  }

  // 行动笔记二级页：顶部唯一「← 返回委托详情」单行顶栏 + 原版便签布局，同一次渲染原地切换
  const selectedList = syncNoteSelectionForItem(item);
  const selectedUidSet = new Set(selectedList.map((n) => n.uid));

  const notesPaneContent = renderQuestNotesPane(item, {
    compact,
    editMode: ui.questEditRewards,
    seenSnapshot,
    selectedUids: selectedUidSet,
    confirmDeleteNote: ui.confirmDeleteNote,
    emptyText: isOptInNotes && isOptInEnabled
      ? '已开启行动笔记，下回合推进任务时将自动记录已知线索与筹备。'
      : '',
    isNoteUnreadFn: isNoteUnread,
    onToggleSelect: (targetItem, note, rowEl) => {
      const targetQKey = targetItem.notesKey || targetItem.stableNoteId || targetItem.id || '';
      const uid = `${targetQKey}:${note.key}`;
      if (ui.noteSelQuestKey !== targetQKey) {
        ui.noteSel = [];
        ui.noteSelQuestKey = targetQKey;
        ui.noteActionKind = '';
      }
      const idx = ui.noteSel.findIndex((s) => s.uid === uid);
      if (idx >= 0) {
        ui.noteSel.splice(idx, 1);
        rowEl.classList.remove('is-selected');
        rowEl.setAttribute('aria-checked', 'false');
        const chk = rowEl.querySelector('.qh-note-check');
        if (chk) chk.textContent = '';
      } else {
        if (ui.noteSel.length >= MAX_NOTE_SELECTION) {
          toast(`单次最多勾选 ${MAX_NOTE_SELECTION} 条行动笔记`, 'err');
          return;
        }
        ui.noteSel.push({
          uid,
          questKey: targetQKey,
          noteKey: note.key,
          tag: note.tag,
          status: note.status,
        });
        rowEl.classList.add('is-selected');
        rowEl.setAttribute('aria-checked', 'true');
        const chk = rowEl.querySelector('.qh-note-check');
        if (chk) chk.textContent = '✓';
      }
      stickyBar?._sync?.(ui.noteSel, ui.noteActionKind || defaultNoteActionKind(ui.noteSel), true);
    },
    onToggleConfirmDelete: (uid) => {
      ui.confirmDeleteNote = uid;
      render();
    },
    onDeleteNote: (targetQKey, targetNKey) => run(
      '已删除该条行动笔记',
      (s) => deleteQuestNote(s, targetQKey, targetNKey),
      {
        redraw: true,
        after: () => {
          ui.confirmDeleteNote = '';
          const delUid = `${targetQKey}:${targetNKey}`;
          ui.noteSel = ui.noteSel.filter((x) => x.uid !== delUid);
        },
      },
    ),
  });

  const backDetailBtn = el(
    'button',
    'qh-btn qh-btn--sm qh-btn--paper qh-notes-back-btn',
    compact && typeof onBackToList === 'function' ? '委托详情' : '← 返回委托详情',
    { type: 'button', 'data-dossier-tab': 'detail' },
  );

  const optInHeadToggleBtn = isOptInNotes
    ? el(
        'button',
        'qh-btn qh-btn--xs ' + (isOptInEnabled ? 'qh-btn--ghost-ink' : 'qh-btn--paper') + ' qh-notes-optin-toggle',
        isOptInEnabled ? '关闭记录' : '开启记录',
        {
          type: 'button',
          'data-optin-notes': isOptInEnabled ? 'disable' : 'enable',
          title: isOptInEnabled
            ? '停止后续自动记录新笔记并释放上下文（已有笔记保留可读）'
            : '重新开启自动记录，下回合起恢复行动笔记',
        },
        { click: () => triggerOptInNotesToggle(!isOptInEnabled) },
      )
    : null;

  const notesHeadChildren = compact && typeof onBackToList === 'function'
    ? [
        el(
          'button',
          'qh-mobile-back-btn qh-notes-list-btn',
          '← 列表',
          { type: 'button', title: '直接返回委托列表' },
          { click: () => onBackToList() },
        ),
        el('span', 'qh-notes-board-count', `行动笔记（${item.noteCount || 0}）`),
        el('div', 'qh-notes-head-right', [optInHeadToggleBtn, backDetailBtn]),
      ]
    : [
        backDetailBtn,
        el('div', 'qh-notes-head-right', [
          el('span', 'qh-notes-board-count', `行动笔记（${item.noteCount || 0}）`),
          optInHeadToggleBtn,
        ]),
      ];

  const notesPane = el('div', 'qh-dossier-pane qh-dossier-pane--notes', [
    el('div', 'qh-notes-board-head', notesHeadChildren),
    el('div', 'qh-notes-scroll', [
      !inPocket ? el('h3', 'qh-quest-title qh-notes-quest-title', item.displayTitle || item.title) : null,
      notesPaneContent,
    ]),
  ]);

  detailPane.hidden = activeSubTab !== 'detail';
  notesPane.hidden = activeSubTab !== 'notes';

  const switchSubTab = (target) => {
    const nextTab = target === 'notes' ? 'notes' : 'detail';
    ui.questSubTab[qKey] = nextTab;
    detailPane.hidden = nextTab !== 'detail';
    notesPane.hidden = nextTab !== 'notes';
    onSubTabChange?.(nextTab);
    if (nextTab === 'notes') {
      if (hasNotes) recordQuestNotesSeen(item);
      stickyBar?._sync?.(ui.noteSel, ui.noteActionKind || defaultNoteActionKind(ui.noteSel), hasNotes);
    } else {
      stickyBar?._sync?.(ui.noteSel, ui.noteActionKind || defaultNoteActionKind(ui.noteSel), false);
    }
  };

  if (notesEntryBtn && !isOptInOffNoNotes) {
    notesEntryBtn.addEventListener('click', () => {
      rememberViewedClueQuest(item);
      switchSubTab('notes');
    });
  }
  mobileOptInOpenNotesBtn?.addEventListener('click', () => {
    rememberViewedClueQuest(item);
    switchSubTab('notes');
  });
  backDetailBtn.addEventListener('click', () => switchSubTab('detail'));

  dossier.append(detailPane, notesPane);

  if (activeSubTab === 'notes' && hasNotes) {
    recordQuestNotesSeen(item);
  }

  return dossier;
}
