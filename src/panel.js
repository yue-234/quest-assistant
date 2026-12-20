// 独立任务助手「冒险手记」主入口：外壳构建、开合动效、全局快捷键与宿主挂载。

import {
  el,
  createCrestIcon,
  createShellSvgDefs,
  createMetalCornerSvg,
  createCompassWatermarkSvg,
} from './panelViews.js';
import * as host from './host.js';
import { normalizeClueHighlight, readClueHighlightEnabled, readClueNotifyEnabled, readEntryMode } from './entryMode.js';
import { readMotionEnabled } from './motionPref.js';
import { THEME_PREFS, readThemePref } from './themePref.js';
import { normalizeRewardScale, readRewardDisplayMode, readRewardScale } from './rewardDisplay.js';
import { readStoryGenderPref } from '../shared/storyGender.js';
import { QUIET_ZONES_KEY, readQuietZones } from '../shared/quietZones.js';
import { migrateLegacyQuestPrefsStorage } from './questPrefs.js';
import { readBondLockEnabled, readBondMinAffection, readBondRewardPrefs } from './bond.js';
import {
  TABS,
  ui,
  ps,
  applyTheme,
  clearReceiptRetry,
  clearBondAffCommitTimer,
  isCompactViewport,
  clearCustomPresetPanelUi,
  resetTransientFocusUi,
  exitCustDetailToLevel2,
} from './ui/panelStore.js';
import { switchTab, render } from './ui/tabDispatch.js';
import { refreshWorldbookStatus, refreshLatestTag } from './ui/settingsVersion.js';
import { writeThemePref } from './themePref.js';
import { readNotesSeen } from './notesSeen.js';
import { toast } from './ui/panelStore.js';
import { consumePersistNotice, refreshHostScriptScan } from './ui/settingsVersion.js';

let openTimer = 0;
let openCleanup = null;
let closeTimer = 0;
let closeCleanup = null;

function buildShell() {
  const shell = el('div', 'qh');
  const backdrop = el('div', 'qh-backdrop', null, null, { click: () => app.close() });

  const room = el('div', 'qh-room', null, { role: 'dialog', 'aria-modal': 'true', 'aria-label': '冒险手记与任务情报' });

  // 厚实锻铜长翼包角装饰（挂在 .qh-room 外层以便沿牛皮边外探）
  const makeCorner = (posCls) => {
    const node = el('span', `qh-brass-corner ${posCls}`);
    node.innerHTML = createMetalCornerSvg();
    return node;
  };
  const corners = el('div', 'qh-brass-corners', [
    makeCorner('is-tl'),
    makeCorner('is-tr'),
    makeCorner('is-bl'),
    makeCorner('is-br'),
  ], { 'aria-hidden': 'true' });

  // 顶部紧凑书眉 + 缝线书签导航栏
  const nav = el('nav', 'qh-tabs', null, { role: 'tablist', 'aria-label': '冒险手记分页' });
  TABS.forEach((tab) => {
    const btn = el(
      'button',
      `qh-tab qh-tab--${tab.id}` + (tab.id === ui.activeTab ? ' is-active' : ''),
      [
        el('span', 'qh-tab-stitch', null, { 'aria-hidden': 'true' }),
        el('span', 'qh-tab-label-full', tab.label),
        el('span', 'qh-tab-label-short', tab.shortLabel),
        tab.id === 'settings'
          ? el('span', 'qh-tab-dot', null, { 'aria-hidden': 'true' })
          : el('span', 'qh-tab-badge', '', { hidden: '' }),
      ],
      {
        type: 'button',
        role: 'tab',
        'data-tab': tab.id,
        'aria-selected': tab.id === ui.activeTab ? 'true' : 'false',
      },
      {
        click: () => switchTab(tab.id),
      },
    );
    nav.append(btn);
  });

  const topbar = el('header', 'qh-topbar', [
    el('div', 'qh-top-left', [
      createCrestIcon(),
      el('div', 'qh-top-titles', [
        el('h1', 'qh-top-title', '冒险手记'),
        el('span', 'qh-top-sub', '世界日'),
      ]),
    ]),
    nav,
    el('div', 'qh-top-right', [
      el('div', 'qh-top-fp', [
        el('span', 'qh-top-fp-label', 'FP'),
        el('span', 'qh-top-fp-val', '0'),
      ]),
      el(
        'button',
        'qh-top-close',
        [
          el('span', 'qh-top-close-icon', '✕'),
          el('span', 'qh-top-close-text', '合上'),
        ],
        { type: 'button', title: '合上冒险手记 (Esc)', 'aria-label': '合上冒险手记' },
        { click: () => app.close() },
      ),
    ]),
  ]);

  // 手机端装订环装饰条（CSS 仅在 <=768px / 矮横屏显示）
  const padRings = el(
    'div',
    'qh-pad-rings',
    Array.from({ length: 7 }, () => el('span', 'qh-pad-ring')),
    { 'aria-hidden': 'true' },
  );

  const body = el('main', 'qh-body');
  const modalLayer = el('div', 'qh-modal-layer', null, { hidden: '' });
  const bookFrame = el('div', 'qh-book-frame', [padRings, topbar, body, modalLayer]);
  room.append(corners, bookFrame);

  const toastNode = el('div', 'qh-toast');
  shell.append(createShellSvgDefs(), backdrop, room, toastNode);
  return shell;
}

function cancelOpen() {
  if (openTimer) {
    clearTimeout(openTimer);
    openTimer = null;
  }
  if (openCleanup) {
    openCleanup();
    openCleanup = null;
  }
  if (ps.root) {
    const room = ps.root.querySelector('.qh-room');
    if (room) room.classList.remove('enter');
  }
}

function cancelClose() {
  cancelOpen();
  if (closeTimer) {
    clearTimeout(closeTimer);
    closeTimer = null;
  }
  if (closeCleanup) {
    closeCleanup();
    closeCleanup = null;
  }
  if (ps.root) {
    ps.root.classList.remove('qh-closing');
    const room = ps.root.querySelector('.qh-room');
    if (room) room.classList.remove('leave');
  }
}

function shouldAnimateMotion() {
  if (!ui.motionEnabled) return false;
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

const app = {
  open(openOpts = {}) {
    if (!ps.root) {
      try {
        mount();
      } catch (error) {
        console.error('[任务助手] 界面挂载失败', error);
        return;
      }
    }
    cancelClose();
    clearReceiptRetry();
    ui.questEditRewards = false;
    ui.confirmDeleteTrait = '';
    ui.confirmDeleteLore = '';
    ui.confirmDeleteNote = '';
    ui.confirmIgnoreQuest = '';
    ui.confirmDisableBond = '';
    ui.confirmDepartBond = '';
    ui.confirmDepartDiary = '';
    ui.confirmAbandonBond = false;
    ui.confirmRemoveStoryArc = false;
    ui.bondRewardMenuOpen = false;
    ui.mobileBondDetailOpen = false;
    ui.mobileExpandedQuestKey = '';
    ui.pendingOpenTarget = null;
    ui.lastViewedClueQuest = null;
    ui.mobileLoreView = 'overview';
    ui.boardSubPage = '';
    ui.prefsDraft = null;
    ui.prefsDetailOpen = false;
    clearCustomPresetPanelUi();
    ui.focusDraftText = null;
    ui.focusDraftMode = null;
    ui.notesSeenSnapshot = readNotesSeen(host.readStorage, host.readChatId?.() || '');
    ui.entryMode = readEntryMode(host.readStorage);
    ui.clueNotifyEnabled = readClueNotifyEnabled(host.readStorage);
    ui.clueHighlightEnabled = readClueHighlightEnabled(host.readStorage);
    ui.motionEnabled = readMotionEnabled(host.readStorage);
    ui.themePref = readThemePref(host.readStorage);
    ui.rewardDisplayMode = readRewardDisplayMode(host.readStorage);
    ui.rewardScale = readRewardScale(host.readStorage);
    ui.storyGenderPref = readStoryGenderPref(host.readStorage).value;
    ui.storyGenderDraft = null;
    ps.storyGenderComposing = false;
    ui.customQuietZones = readQuietZones(host.readStorage);
    ui.quietZoneDraft = '';
    ps.quietZoneComposing = false;
    ui.bondLockEnabled = readBondLockEnabled(host.readStorage);
    const bondRewards = readBondRewardPrefs(host.readStorage);
    ui.bondRewardItemEnabled = bondRewards.item;
    ui.bondRewardSkillEnabled = bondRewards.skill;
    ui.bondMinAffection = readBondMinAffection(host.readStorage);
    ui.bondMinAffDraft = null;
    ps.bondSearchComposing = false;
    ui.verDraftText = null;
    ui.verAdvancedOpen = false;
    ui.verNotice = consumePersistNotice();
    refreshHostScriptScan();
    let requestedTab = '';
    if (openOpts && typeof openOpts === 'object') {
      const reqTab = typeof openOpts.tab === 'string' ? openOpts.tab : '';
      requestedTab = reqTab;
      if (openOpts.notice && typeof openOpts.notice === 'object' && openOpts.notice.text) {
        ui.verNotice = {
          kind: ['ok', 'warn', 'err', 'info'].includes(openOpts.notice.kind) ? openOpts.notice.kind : 'info',
          text: String(openOpts.notice.text),
        };
      }
      const hasQuestJump = Boolean(openOpts.questKey || openOpts.notesKey || openOpts.subTab === 'notes');
      if (hasQuestJump) {
        ui.activeTab = 'board';
        ui.questCategory = '全部';
        ui.pendingOpenTarget = {
          questKey: String(openOpts.questKey || '').trim(),
          notesKey: String(openOpts.notesKey || '').trim(),
          subTab: openOpts.subTab === 'notes' ? 'notes' : (openOpts.subTab === 'detail' ? 'detail' : ''),
        };
      } else if (reqTab && TABS.some((t) => t.id === reqTab)) {
        ui.activeTab = reqTab;
      }
    }
    if (ui.activeTab === 'settings' && requestedTab !== 'settings') {
      ui.activeTab = ui.prevTab || 'board';
    }
    ps.root.classList.toggle('qh-no-motion', !ui.motionEnabled);
    applyTheme(ui.themePref);
    ps.root.classList.add('qh-open');

    const room = ps.root.querySelector('.qh-room');
    room.classList.remove('enter', 'leave');
    render({ resetScroll: true });
    if (shouldAnimateMotion()) {
      void room.offsetWidth;
      room.classList.add('enter');
      const onOpenEnd = (event) => {
        if (event.target !== room) return;
        if (event.animationName !== 'qh-book-open' && event.animationName !== 'qh-pad-open') return;
        cancelOpen();
      };
      room.addEventListener('animationend', onOpenEnd);
      openCleanup = () => room.removeEventListener('animationend', onOpenEnd);
      openTimer = setTimeout(cancelOpen, 356);
    }

    void refreshWorldbookStatus();
    void refreshLatestTag();

    // 桌面端优先聚焦可见的提醒弹窗主按钮，否则聚焦关闭按钮；移动端粗指针避免意外拉起软键盘
    if (!host.isCoarsePointer?.()) {
      const modalLayer = ps.root.querySelector('.qh-modal-layer');
      const modalConfirmBtn = modalLayer && !modalLayer.hidden
        ? modalLayer.querySelector('.qh-prefs-reset-confirm')
        : null;
      const focusTarget = modalConfirmBtn || ps.root.querySelector('.qh-top-close');
      if (focusTarget) host.safeFocus(focusTarget);
    }
  },

  close(closeOpts = {}) {
    if (!ps.root || !ps.root.classList.contains('qh-open') || ps.root.classList.contains('qh-closing')) return;
    ui.confirmDeleteTrait = '';
    ui.confirmDeleteLore = '';
    ui.confirmDeleteNote = '';
    ui.confirmIgnoreQuest = '';
    ui.confirmDisableBond = '';
    ui.confirmDepartBond = '';
    ui.confirmDepartDiary = '';
    ui.confirmAbandonBond = false;
    ui.confirmRemoveStoryArc = false;
    ui.bondRewardMenuOpen = false;
    ui.mobileBondDetailOpen = false;
    ui.mobileExpandedQuestKey = '';
    ui.mobileLoreView = 'overview';
    const finish = () => {
      cancelClose();
      ui.questEditRewards = false;
      ui.confirmDeleteTrait = '';
      ui.confirmDeleteLore = '';
      ui.confirmDeleteNote = '';
      ui.confirmIgnoreQuest = '';
      ui.confirmDisableBond = '';
      ui.confirmAbandonBond = false;
      ui.confirmRemoveStoryArc = false;
      ui.mobileBondDetailOpen = false;
      ui.boardSubPage = '';
      ui.storyLauncherOpen = false;
      ui.storyHistoryOpen = false;
      ui.storyRoleDraft = '';
      ui.storyThemeDraft = '';
      ui.prefsDraft = null;
      ui.prefsDetailOpen = false;
      clearCustomPresetPanelUi();
      ui.focusDraftText = null;
      ui.focusDraftMode = null;
      ui.verDraftText = null;
      ui.verAdvancedOpen = false;
      ui.storyGenderDraft = null;
      ui.bondMinAffDraft = null;
      ps.focusComposing = false;
      ps.verComposing = false;
      ps.storyGenderComposing = false;
      ps.bondSearchComposing = false;
      clearBondAffCommitTimer();
      ps.pendingDeferredRefresh = false;
      clearReceiptRetry();
      ps.root.classList.remove('qh-open');
      const lastClueQuest = ui.lastViewedClueQuest;
      ui.lastViewedClueQuest = null;
      if (typeof app.onClose === 'function') {
        app.onClose(lastClueQuest ? { ...closeOpts, lastClueQuest } : closeOpts);
      }
    };
    if (!shouldAnimateMotion()) {
      finish();
      return;
    }
    const room = ps.root.querySelector('.qh-room');
    if (!room) {
      finish();
      return;
    }
    cancelOpen();
    ps.root.classList.add('qh-closing');
    room.classList.remove('enter');
    void room.offsetWidth;
    room.classList.add('leave');

    const onEnd = (event) => {
      if (event.target !== room) return;
      if (event.animationName !== 'qh-book-close' && event.animationName !== 'qh-pad-close') return;
      finish();
    };
    room.addEventListener('animationend', onEnd);
    closeCleanup = () => room.removeEventListener('animationend', onEnd);
    closeTimer = setTimeout(finish, 369);
  },

  refresh(options = {}) {
    if (options && options.forceResetReceiptAttempt) {
      ps.receiptMarkGen += 1;
      ps.receiptMarkAttemptKey = '';
      clearReceiptRetry();
    }
    if (ps.root && ps.root.classList.contains('qh-open') && !ps.root.classList.contains('qh-closing')) render();
  },

  hide() {
    if (!ps.root) return;
    cancelClose();
    clearTimeout(toast.timer);
    const toastEl = ps.root.querySelector('.qh-toast');
    if (toastEl) toastEl.className = 'qh-toast';
    ui.questEditRewards = false;
    ui.confirmDeleteTrait = '';
    ui.confirmDeleteLore = '';
    ui.confirmDeleteNote = '';
    ui.confirmIgnoreQuest = '';
    ui.confirmDisableBond = '';
    ui.confirmDepartBond = '';
    ui.confirmDepartDiary = '';
    ui.confirmAbandonBond = false;
    ui.confirmRemoveStoryArc = false;
    ui.bondRewardMenuOpen = false;
    ui.mobileBondDetailOpen = false;
    ui.mobileExpandedQuestKey = '';
    ui.mobileLoreView = 'overview';
    ui.boardSubPage = '';
    ui.storyLauncherOpen = false;
    ui.storyHistoryOpen = false;
    ui.storyRoleDraft = '';
    ui.storyThemeDraft = '';
    ui.prefsDraft = null;
    ui.prefsDetailOpen = false;
    clearCustomPresetPanelUi();
    ui.focusDraftText = null;
    ui.focusDraftMode = null;
    ui.verDraftText = null;
    ui.verAdvancedOpen = false;
    ui.storyGenderDraft = null;
    ui.quietZoneDraft = '';
    ui.bondMinAffDraft = null;
    ps.focusComposing = false;
    ps.verComposing = false;
    ps.storyGenderComposing = false;
    ps.quietZoneComposing = false;
    ps.bondSearchComposing = false;
    clearBondAffCommitTimer();
    ps.pendingDeferredRefresh = false;
    clearReceiptRetry();
    ps.root.classList.remove('qh-open');
  },

  resetForChatChange() {
    ps.chatEpoch += 1;
    ui.activeTab = 'board';
    ui.prevTab = 'board';
    ui.questCategory = '全部';
    ui.selectedQuestKey = '';
    ui.mobileExpandedQuestKey = '';
    ui.pendingOpenTarget = null;
    ui.lastViewedClueQuest = null;
    ui.questSubTab = {};
    ui.noteSel = [];
    ui.noteSelQuestKey = '';
    ui.noteActionKind = '';
    ui.insertedPiece = '';
    ui.confirmDeleteNote = '';
    ui.confirmIgnoreQuest = '';
    ui.hiddenChainsExpanded = false;
    ui.notesSeenSnapshot = null;
    ui.selectedDiaryIndex = -1;
    ui.mobileDiaryIndexOpen = false;
    ui.selectedLoreRegion = '';
    ui.mobileLoreView = 'overview';
    ui.loreArchiveOpen = false;
    ui.expandedTraitUid = '';
    ui.loreTraitsAllOpen = false;
    ui.worldTraitsAllOpen = false;
    ui.questEditRewards = false;
    ui.confirmDeleteTrait = '';
    ui.confirmDeleteLore = '';
    ui.selectedBondChar = '';
    ui.mobileBondDetailOpen = false;
    ui.bondViewMode = 'all';
    ui.bondMinAffDraft = null;
    ui.bondSearchOpen = false;
    ui.bondSearchQuery = '';
    ui.bondAwaySectionOpen = true;
    ui.bondHiddenOpen = false;
    ui.bondDepartedOpen = false;
    ui.bondDisabledOpen = false;
    ui.confirmDisableBond = '';
    ui.confirmDepartBond = '';
    ui.confirmDepartDiary = '';
    ui.confirmAbandonBond = false;
    ui.confirmRemoveStoryArc = false;
    ui.storyExpanded = true;
    ui.storyLauncherOpen = false;
    ui.storyHistoryOpen = false;
    ui.storyRoleDraft = '';
    ui.storyThemeDraft = '';
    ui.storyRoleScan = null;
    ui.bondRewardMenuOpen = false;
    ui.boardSubPage = '';
    ui.prefsDraft = null;
    ui.prefsDetailOpen = false;
    ui.prefsResetDismissed = false;
    clearCustomPresetPanelUi();
    ui.focusDraftText = null;
    ui.focusDraftMode = null;
    ui.verDraftText = null;
    ui.verAdvancedOpen = false;
    ui.storyGenderDraft = null;
    ui.quietZoneDraft = '';
    ps.focusComposing = false;
    ps.verComposing = false;
    ps.storyGenderComposing = false;
    ps.quietZoneComposing = false;
    ps.bondSearchComposing = false;
    clearBondAffCommitTimer();
    ps.pendingDeferredRefresh = false;
    ps.receiptMarkAttemptKey = '';
    ps.markingReceipts = false;
    ps.receiptMarkGen = 0;
    ps.lastAttemptChatCount = null;
    clearReceiptRetry();
    ui.worldbookInfo = null;
    ui.worldbookState = 'idle';
    ps.worldbookFetchPromise = null;
    ps.worldbookFetchSeq += 1;
    clearTimeout(toast.timer);
    if (ps.root) {
      const toastEl = ps.root.querySelector('.qh-toast');
      if (toastEl) toastEl.className = 'qh-toast';
    }
  },

  syncTheme(pref) {
    ui.themePref = pref !== undefined ? writeThemePref(null, pref) : readThemePref(host.readStorage);
    const resolved = applyTheme(ui.themePref);
    if (ps.root && ps.root.classList.contains('qh-open') && ui.activeTab === 'settings') {
      render();
    }
    return resolved;
  },

  syncClueHighlight(enabled) {
    ui.clueHighlightEnabled = enabled !== undefined
      ? normalizeClueHighlight(enabled)
      : readClueHighlightEnabled(host.readStorage);
    if (ps.root && ps.root.classList.contains('qh-open') && ui.activeTab === 'settings') {
      render();
    }
    return ui.clueHighlightEnabled;
  },

  syncRewardScale(scale) {
    ui.rewardScale = scale !== undefined
      ? normalizeRewardScale(scale)
      : readRewardScale(host.readStorage);
    if (ps.root && ps.root.classList.contains('qh-open') && (ui.activeTab === 'settings' || ui.activeTab === 'board')) {
      render();
    }
    return ui.rewardScale;
  },

  syncStoryRoleScanStatus(nextStatus) {
    const prev = ui.storyRoleScan;
    const prevSig = prev
      ? `${prev.supported ? 1 : 0}|${prev.status}|${prev.roleName}|${prev.bookName}|${prev.entryName}|${prev.scanText}`
      : '';
    const cleanNext = nextStatus && typeof nextStatus === 'object' ? { ...nextStatus } : null;
    const nextSig = cleanNext
      ? `${cleanNext.supported ? 1 : 0}|${cleanNext.status}|${cleanNext.roleName}|${cleanNext.bookName}|${cleanNext.entryName}|${cleanNext.scanText}`
      : '';
    ui.storyRoleScan = cleanNext;
    if (prevSig !== nextSig && ps.root && ps.root.classList.contains('qh-open') && ui.activeTab === 'board') {
      render({ skipInputRestore: true });
    }
    return ui.storyRoleScan;
  },
};

ps.app = app;
ps._cancelOpenFn = cancelOpen;
window.questHelperPanel = app;

export function mount(options = {}) {
  if (ps.mounted && ps.root && ps.root.isConnected) {
    render();
    if (options.autoOpen) app.open();
    return app;
  }
  const container = options.container || document.body;
  migrateLegacyQuestPrefsStorage(host.readStorage, host.writeStorage);
  ps.root = buildShell();
  ui.entryMode = readEntryMode(host.readStorage);
  ui.clueNotifyEnabled = readClueNotifyEnabled(host.readStorage);
  ui.clueHighlightEnabled = readClueHighlightEnabled(host.readStorage);
  ui.motionEnabled = readMotionEnabled(host.readStorage);
  ui.themePref = readThemePref(host.readStorage);
  ui.rewardDisplayMode = readRewardDisplayMode(host.readStorage);
  ui.rewardScale = readRewardScale(host.readStorage);
  ui.storyGenderPref = readStoryGenderPref(host.readStorage).value;
  ui.storyGenderDraft = null;
  ps.storyGenderComposing = false;
  ui.customQuietZones = readQuietZones(host.readStorage);
  ui.quietZoneDraft = '';
  ps.quietZoneComposing = false;
  ui.bondLockEnabled = readBondLockEnabled(host.readStorage);
  const initBondRewards = readBondRewardPrefs(host.readStorage);
  ui.bondRewardItemEnabled = initBondRewards.item;
  ui.bondRewardSkillEnabled = initBondRewards.skill;
  ps.root.classList.toggle('qh-no-motion', !ui.motionEnabled);
  applyTheme(ui.themePref);
  ps.root.addEventListener('click', (e) => {
    if (!ui.bondRewardMenuOpen) return;
    const target = e.target;
    if (target && typeof target.closest === 'function' && target.closest('.qh-bond-reward-wrap')) return;
    ui.bondRewardMenuOpen = false;
    render();
  });
  container.append(ps.root);
  if (!ps.mounted) {
    window.addEventListener('storage', (e) => {
      if (e && e.key !== null && e.key !== QUIET_ZONES_KEY) return;
      const nextZones = readQuietZones(host.readStorage);
      const curZones = Array.isArray(ui.customQuietZones) ? ui.customQuietZones : [];
      if (nextZones.length === curZones.length && nextZones.every((z, i) => z === curZones[i])) {
        return;
      }
      ui.customQuietZones = nextZones;
      if (ps.root && ps.root.classList.contains('qh-open')) {
        render({ skipInputRestore: true });
      }
    });
    document.addEventListener('keydown', (e) => {
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === 'Escape' && ps.root && ps.root.classList.contains('qh-open') && !ps.root.classList.contains('qh-closing')) {
        if (ui.bondRewardMenuOpen) {
          const activeInsidePop = Boolean(
            document.activeElement
            && typeof document.activeElement.closest === 'function'
            && document.activeElement.closest('.qh-bond-reward-popover'),
          );
          ui.bondRewardMenuOpen = false;
          render();
          if (activeInsidePop && !host.isCoarsePointer?.()) {
            const chip = ps.root.querySelector('.qh-bond-reward-chip');
            if (chip) host.safeFocus(chip);
          }
          return;
        }
        if (ui.activeTab === 'board' && ui.boardSubPage === 'storySpace') {
          ui.boardSubPage = '';
          ui.storyGenderDraft = null;
          ui.quietZoneDraft = '';
          ps.storyGenderComposing = false;
          ps.quietZoneComposing = false;
          render({ resetScroll: true });
          return;
        }
        if (ui.activeTab === 'board' && ui.boardSubPage === 'customize') {
          if (ui.custPresetPanel || ui.custConfirmDeleteId) {
            clearCustomPresetPanelUi();
            render({ skipInputRestore: true });
            return;
          }
          if (ui.prefsDetailOpen) {
            exitCustDetailToLevel2({ restoreFocus: true });
            return;
          }
          resetTransientFocusUi({ focusToggle: true });
          return;
        }
        if (ui.activeTab === 'settings') {
          const backTab = ui.prevTab && ui.prevTab !== 'settings' ? ui.prevTab : 'board';
          switchTab(backTab);
          if (!host.isCoarsePointer?.()) {
            const tabBtn = ps.root.querySelector(`.qh-tab[data-tab="${backTab}"]`);
            if (tabBtn) host.safeFocus(tabBtn);
          }
          return;
        }
        if (
          ui.confirmDeleteTrait
          || ui.confirmDeleteLore
          || ui.confirmDeleteNote
          || ui.confirmIgnoreQuest
          || ui.confirmDisableBond
          || ui.confirmDepartBond
          || ui.confirmDepartDiary
          || ui.confirmAbandonBond
          || ui.confirmRemoveStoryArc
        ) {
          ui.confirmDeleteTrait = '';
          ui.confirmDeleteLore = '';
          ui.confirmDeleteNote = '';
          ui.confirmIgnoreQuest = '';
          ui.confirmDisableBond = '';
          ui.confirmDepartBond = '';
          ui.confirmDepartDiary = '';
          ui.confirmAbandonBond = false;
          ui.confirmRemoveStoryArc = false;
          render();
          return;
        }
        if (ui.activeTab === 'board' && ui.storyLauncherOpen) {
          ui.storyLauncherOpen = false;
          render({ skipInputRestore: true });
          return;
        }
        app.close();
      }
    });

    const onViewportChange = () => {
      if (!ps.root || !ps.root.classList.contains('qh-open')) return;
      const nowCompact = isCompactViewport();
      if (nowCompact !== ps.lastCompactState) {
        render();
      }
    };
    window.addEventListener('resize', onViewportChange);
    window.visualViewport?.addEventListener('resize', onViewportChange);

    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      const darkMedia = window.matchMedia('(prefers-color-scheme: dark)');
      const onSchemeChange = () => {
        if (ui.themePref !== THEME_PREFS.AUTO) return;
        const resolved = applyTheme(ui.themePref);
        if (typeof app?.onThemeChange === 'function') {
          app.onThemeChange(ui.themePref, resolved);
        }
      };
      if (typeof darkMedia.addEventListener === 'function') {
        darkMedia.addEventListener('change', onSchemeChange);
      } else if (typeof darkMedia.addListener === 'function') {
        darkMedia.addListener(onSchemeChange);
      }
    }

    ps.mounted = true;
  }
  render();
  if (options.autoOpen) app.open();
  return app;
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => mount(), { once: true });
} else {
  mount();
}

export default app;
