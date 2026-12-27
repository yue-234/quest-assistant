// 书签页签切换、徽标同步、全量渲染调度与羁绊插槽局部更新。

import { DATA } from '../data.js';
import { readState, effectiveChatCount, progressChatCount, CORE_NAME, SPEAKER } from '../state.js';
import {
  deleteAftermathEntry,
  deleteLoreNote,
  hasPendingMaintenance,
  markReceiptsRead,
  maintainQuestBoard,
  startBondQuestRequest,
  cancelBondQuestRequest,
  disableCharacterBond,
  restoreCharacterBond,
  removeDisabledBondCharacter,
  departCharacterBond,
  restoreDepartedCharacterBond,
  manualUnlockBond50,
  abandonActiveBondQuest,
} from '../actions.js';
import {
  buildBondTalkDraft,
  normalizeBondViewMode,
  writeBondMinAffection,
} from '../bond.js';
import { commit, generating, replySettleRemainingMs } from '../commit.js';
import * as host from '../host.js';
import { readQuietZones } from '../../shared/quietZones.js';
import {
  defaultQuestGenPrefs,
  dismissQuestPrefsResetNotice,
  hasQuestPrefsResetNotice,
  isQuestPrefsResetNoticeDismissed,
} from '../questPrefs.js';
import {
  el,
  renderNoteCallout,
  renderLoreView,
  renderDiaryView,
  renderPrefsResetModal,
  renderBondView,
  patchBondViewInPlace,
} from '../panelViews.js';
import { readHiddenChains } from '../hiddenChains.js';
import {
  TABS,
  ui,
  ps,
  currentBondRewardPrefs,
  clearReceiptRetry,
  clearBondAffCommitTimer,
  isCompactViewport,
  clearCustomPresetPanelUi,
  resetTransientFocusUi,
  chatArray,
  lastFloor,
  lastSwipeId,
  tailMesDigest,
  currentStat,
  currentGeoData,
  currentEventHooks,
  markSeenProgress,
  readSeenDiary,
  markSeenDiary,
  toast,
  run,
  syncStoryRoleScan,
} from './panelStore.js';
import { renderBoardView } from './boardPage.js';
import { renderCustomizeSubPage } from './tabCustomize.js';
import { renderSettingsView, switchBondLock, switchBondRewardPrefs } from './settingsPage.js';
import { renderStorySpaceSubPage } from './storySpacePage.js';
import { consumePersistNotice, refreshHostScriptScan, refreshWorldbookStatus, refreshLatestTag, syncVersionControls } from './settingsVersion.js';

export function switchTab(nextTab, { diaryIndex } = {}) {
  const valid = TABS.some((t) => t.id === nextTab) ? nextTab : 'board';
  if (valid === 'settings' && ui.activeTab !== 'settings') {
    ui.prevTab = ui.activeTab;
  }
  ui.activeTab = valid;
  ui.boardSubPage = '';
  ui.prefsDraft = null;
  ui.prefsDetailOpen = false;
  clearCustomPresetPanelUi();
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
  ui.focusDraftText = null;
  ui.focusDraftMode = null;
  ui.storyGenderDraft = null;
  ui.quietZoneDraft = '';
  ui.bondMinAffDraft = null;
  ps.focusComposing = false;
  ps.verComposing = false;
  ps.storyGenderComposing = false;
  ps.quietZoneComposing = false;
  ps.bondSearchComposing = false;
  clearBondAffCommitTimer();
  if (typeof diaryIndex === 'number' && diaryIndex >= 0) {
    ui.selectedDiaryIndex = diaryIndex;
    ui.mobileDiaryIndexOpen = false;
  }
  if (valid === 'board') {
    clearReceiptRetry();
    ui.mobileExpandedQuestKey = '';
  }
  if (valid === 'bond') ui.mobileBondDetailOpen = false;
  if (valid === 'lore') ui.mobileLoreView = 'overview';
  if (valid === 'settings') {
    const persistedNotice = consumePersistNotice();
    if (persistedNotice) ui.verNotice = persistedNotice;
    refreshHostScriptScan();
    void refreshWorldbookStatus();
    void refreshLatestTag();
  }
  render({ resetScroll: true });
}

export function jumpToDiary(diaryIndex) {
  switchTab('diary', { diaryIndex });
}

export function syncTabBar(stateNow) {
  if (!ps.root) return;
  const qb = stateNow?.questBoard || {};
  const receipts = Array.isArray(qb.receipts) ? qb.receipts : [];
  const localCount = Array.isArray(qb.aftermath?.localEntries) ? qb.aftermath.localEntries.length : 0;
  const worldCount = Array.isArray(qb.aftermath?.worldEntries) ? qb.aftermath.worldEntries.length : 0;
  const travelCount = Array.isArray(qb.lore?.current?.contemporary) ? qb.lore.current.contemporary.length : 0;
  const loreCount = localCount + worldCount + travelCount;
  const diaryCount = typeof qb.diaryCount === 'number'
    ? qb.diaryCount
    : (Array.isArray(qb.diaryEntries) ? qb.diaryEntries.length : 0);
  const diarySig = qb.diarySignature || '';
  const diaryUnread = !!(diarySig && diarySig !== readSeenDiary());
  const boardHasReceipt = receipts.length > 0;

  const tabs = ps.root.querySelectorAll('.qh-tab');
  tabs.forEach((btn) => {
    const id = btn.dataset.tab;
    const active = id === ui.activeTab;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-selected', active ? 'true' : 'false');

    const badge = btn.querySelector('.qh-tab-badge');
    if (badge) {
      if (id === 'board') {
        badge.textContent = boardHasReceipt ? `+${receipts.length}` : '';
        badge.hidden = !boardHasReceipt;
        badge.classList.toggle('is-alert', (qb.unreadReceiptCount || 0) > 0);
      } else if (id === 'bond') {
        const bondCount = qb.bond ? (qb.bond.actionableCount || 0) : 0;
        badge.textContent = bondCount > 0 ? String(bondCount) : '';
        badge.hidden = bondCount === 0;
        badge.classList.toggle('is-alert', Boolean(qb.bond?.active));
      } else if (id === 'lore') {
        badge.textContent = loreCount > 0 ? String(loreCount) : '';
        badge.hidden = loreCount === 0;
        badge.classList.remove('is-alert');
      } else if (id === 'diary') {
        badge.textContent = diaryCount > 0 ? String(diaryCount) : '';
        badge.hidden = diaryCount === 0 && !diaryUnread;
        badge.classList.toggle('is-alert', diaryUnread);
      }
    }
  });
}

export function render(options = {}) {
  if (!ps.root) return;
  const doc = ps.root.ownerDocument;
  const activeEl = doc?.activeElement;
  const activeIsFocusInput = !!(activeEl && activeEl.classList?.contains('qh-focus-input'));
  const activeIsVerInput = !!(activeEl && activeEl.classList?.contains('qh-setting-ver-input'));
  const activeIsStoryGenderInput = !!(activeEl && activeEl.classList?.contains('qh-setting-story-gender-input'));
  const activeIsQuietZoneInput = !!(activeEl && activeEl.classList?.contains('qh-setting-quiet-zone-input'));
  const activeIsCustNameInput = !!(activeEl && activeEl.classList?.contains('qh-cust-name-input'));
  const activeIsCustIoTextarea = !!(activeEl && activeEl.classList?.contains('qh-cust-io-textarea') && !activeEl.readOnly);
  const activeIsBondSearchInput = !!(activeEl && activeEl.classList?.contains('qh-bond-search-input'));
  const activeIsBondAffInput = !!(activeEl && activeEl.classList?.contains('qh-bond-aff-input'));
  const activeIsStoryRoleInput = !!(activeEl && activeEl.classList?.contains('qh-story-role-input'));
  const activeIsStoryThemeInput = !!(activeEl && activeEl.classList?.contains('qh-story-theme-input'));

  if (
    !options.force &&
    ps.root.classList.contains('qh-open') &&
    (
      (ps.focusComposing && activeIsFocusInput)
      || (ps.verComposing && activeIsVerInput)
      || (ps.storyGenderComposing && activeIsStoryGenderInput)
      || (ps.quietZoneComposing && activeIsQuietZoneInput)
      || (ps.bondSearchComposing && activeIsBondSearchInput)
    )
  ) {
    ps.pendingDeferredRefresh = true;
    return;
  }

  const stat = currentStat();
  const curFloor = lastFloor();
  const chatSnapshot = chatArray();
  const curCount = effectiveChatCount(chatSnapshot);
  const curProgCount = progressChatCount(chatSnapshot);
  const effectiveCountNow = curCount ?? 0;
  const rollbackCheckCount = curProgCount ?? curCount;

  if (ps.lastAttemptChatCount !== null && rollbackCheckCount !== null && rollbackCheckCount < ps.lastAttemptChatCount) {
    ps.receiptMarkGen += 1;
    ps.receiptMarkAttemptKey = '';
    ps.lastAttemptChatCount = rollbackCheckCount;
    clearReceiptRetry();
  }

  const curChatId = host.readChatId?.() || '';
  if (
    !ps.sweeping &&
    !generating() &&
    !ps.app?.hasPendingBondClamp?.() &&
    !replySettleRemainingMs({ chatCount: curProgCount ?? curCount, chatId: curChatId }) &&
    hasPendingMaintenance(stat, {
      floor: curFloor,
      chatCount: curCount,
      progressCount: curProgCount,
      chat: chatSnapshot,
      geoData: currentGeoData(),
      customQuietZones: ui.customQuietZones,
      eventHooks: currentEventHooks(),
      bondLockEnabled: ui.bondLockEnabled,
      bondRewardPrefs: currentBondRewardPrefs(),
      clueHighlightEnabled: ui.clueHighlightEnabled,
      rewardScale: ui.rewardScale,
    })
  ) {
    ps.sweeping = true;
    commit(
      (statNow) => {
        const liveChat = chatArray();
        const liveFloor = lastFloor();
        const liveCount = effectiveChatCount(liveChat);
        const liveProgCount = progressChatCount(liveChat);
        return maintainQuestBoard(statNow, {
          floor: liveFloor,
          chatCount: liveCount,
          progressCount: liveProgCount,
          chat: liveChat,
          geoData: currentGeoData(),
          customQuietZones: readQuietZones(host.readStorage),
          eventHooks: currentEventHooks(),
          bondLockEnabled: ui.bondLockEnabled,
          bondRewardPrefs: currentBondRewardPrefs(),
          clueHighlightEnabled: ui.clueHighlightEnabled,
          rewardScale: ui.rewardScale,
        });
      },
      { core: CORE_NAME, speaker: SPEAKER, redraw: false, expectedChatId: curChatId },
    )
      .then((result) => {
        ps.sweeping = false;
        if (result && !result.error && !result.skipped) {
          if (ps.root && ps.root.classList.contains('qh-open') && !ps.root.classList.contains('qh-closing')) {
            render();
          }
          ps.app?.onUnreadSync?.();
        }
      })
      .catch(() => {
        ps.sweeping = false;
      });
  }

  let selStart = null;
  let selEnd = null;
  if (
    (
      activeIsFocusInput
      || activeIsVerInput
      || activeIsStoryGenderInput
      || activeIsQuietZoneInput
      || activeIsCustNameInput
      || activeIsCustIoTextarea
      || activeIsBondSearchInput
      || activeIsBondAffInput
      || activeIsStoryRoleInput
      || activeIsStoryThemeInput
    )
    && !options.skipInputRestore
  ) {
    try {
      selStart = activeEl.selectionStart;
      selEnd = activeEl.selectionEnd;
      if (activeIsFocusInput && ui.boardSubPage === 'customize' && !ui.prefsDetailOpen) ui.focusDraftText = activeEl.value;
      if (activeIsVerInput && ui.activeTab === 'settings') ui.verDraftText = activeEl.value;
      if (activeIsStoryGenderInput && ui.activeTab === 'board' && ui.boardSubPage === 'storySpace') ui.storyGenderDraft = activeEl.value;
      if (activeIsQuietZoneInput && ui.activeTab === 'board' && ui.boardSubPage === 'storySpace') ui.quietZoneDraft = activeEl.value;
      if (activeIsCustNameInput && ui.custPresetPanel === 'save') ui.custPresetNameDraft = activeEl.value;
      if (activeIsCustIoTextarea && ui.custPresetPanel === 'import') ui.custIoText = activeEl.value;
      if (activeIsBondSearchInput && ui.activeTab === 'bond') ui.bondSearchQuery = activeEl.value;
      if (activeIsBondAffInput && ui.activeTab === 'bond') ui.bondMinAffDraft = activeEl.value;
      if (activeIsStoryRoleInput && ui.activeTab === 'board' && ui.storyLauncherOpen) ui.storyRoleDraft = activeEl.value;
      if (activeIsStoryThemeInput && ui.activeTab === 'board' && ui.storyLauncherOpen) ui.storyThemeDraft = activeEl.value;
    } catch {
      /* 忽略 */
    }
  }

  const viewKey = `${ui.activeTab}:${ui.activeTab === 'board' ? `${ui.boardSubPage}:${ui.prefsDetailOpen ? 'detail' : ''}` : ''}`;
  const body = ps.root.querySelector('.qh-body');
  const preserveScroll = !options.resetScroll && ps.lastRenderedTab === viewKey;
  const prevScroll = preserveScroll
    ? {
        body: body.scrollTop,
        left: body.querySelector('.qh-page-left')?.scrollTop ?? 0,
        right: body.querySelector('.qh-page-right')?.scrollTop ?? 0,
        detail: body.querySelector('.qh-dossier-detail-scroll')?.scrollTop ?? 0,
        mobile: body.querySelector('.qh-mobile-scroll')?.scrollTop ?? 0,
        notes: body.querySelector('.qh-notes-scroll')?.scrollTop ?? 0,
      }
    : null;

  const compact = isCompactViewport();
  const prevRenderedTab = ps.lastRenderedTab;
  ps.lastCompactState = compact;
  ps.lastRenderedTab = viewKey;

  let stateNow = null;
  let view = null;
  let patchedInPlace = false;
  try {
    stateNow = readState(stat, {
      floor: curFloor,
      chatCount: curCount,
      progressCount: curProgCount,
      geoData: currentGeoData(),
      customQuietZones: ui.customQuietZones,
      eventHooks: currentEventHooks(),
      hiddenChains: readHiddenChains(host.readStorage, host.readChatId?.() || ''),
      chat: chatSnapshot,
      nullCore: host.isNullCore(),
      generating: generating(),
      bondLockEnabled: ui.bondLockEnabled,
      bondRewardPrefs: currentBondRewardPrefs(),
    });
    const qb = stateNow.questBoard || {
      regionName: '',
      boardRegionName: '',
      regionChanged: false,
      noLocation: false,
      isQuietSpace: false,
      quietSpaceReason: '',
      quietSpaceMatched: '',
      quietTargetName: '',
      quietFrozen: false,
      isWildRegion: false,
      isIsolatedLoc: false,
      wildFreeExplore: false,
      wildFrozen: false,
      updatedDay: '',
      rescanPending: false,
      rescanPendingWildExplore: false,
      rescanInFlight: false,
      rescanFp: DATA.questBoard.rescanFp,
      focus: { text: '', mode: 'long', active: false },
      stance: 'auto',
      genPrefs: defaultQuestGenPrefs(),
      hasCustomPrefs: false,
      genPrefsSummary: '全部均衡',
      aftermath: { local: [], world: [], localEntries: [], worldEntries: [] },
      items: [],
      hiddenEventChains: [],
      counts: { total: 0, story: 0, local: 0, side: 0, accepted: 0, editableAccepted: 0, intent: 0, progressed: 0, hiddenEventChains: 0 },
      receipts: [],
      unreadReceiptCount: 0,
      diaryEntries: [],
      diaryCount: 0,
      diarySignature: '',
    };
    const regionDisplay = qb.regionName || qb.boardRegionName || '未识别区域';

    if (ui.activeTab !== 'bond') body.innerHTML = '';
    if (ui.activeTab === 'bond') {
      const bondOpts = {
        selectedChar: ui.selectedBondChar,
        compact,
        mobileDetailOpen: ui.mobileBondDetailOpen,
        viewMode: ui.bondViewMode,
        minAffection: ui.bondMinAffection,
        minAffDraft: ui.bondMinAffDraft,
        searchOpen: ui.bondSearchOpen,
        searchQuery: ui.bondSearchQuery,
        awaySectionOpen: ui.bondAwaySectionOpen,
        hiddenOpen: ui.bondHiddenOpen,
        departedOpen: ui.bondDepartedOpen,
        disabledOpen: ui.bondDisabledOpen,
        confirmDisableChar: ui.confirmDisableBond,
        confirmDepartChar: ui.confirmDepartBond,
        confirmAbandon: ui.confirmAbandonBond,
        rewardMenuOpen: ui.bondRewardMenuOpen,
        editMode: ui.questEditRewards,
        onSelectChar: (name) => {
          ui.selectedBondChar = name || '';
          ui.confirmDisableBond = '';
          ui.confirmDepartBond = '';
          ui.confirmAbandonBond = false;
          if (compact) ui.mobileBondDetailOpen = true;
          render({ resetScroll: compact, resetRightScroll: !compact });
        },
        onBackMobileList: () => {
          ui.mobileBondDetailOpen = false;
          ui.confirmDisableBond = '';
          ui.confirmDepartBond = '';
          render({ resetScroll: true });
        },
        onChangeViewMode: (mode) => {
          clearBondAffCommitTimer();
          ui.bondViewMode = normalizeBondViewMode(mode);
          ui.bondMinAffDraft = null;
          render({ skipInputRestore: true });
        },
        onChangeMinAffection: (val) => {
          clearBondAffCommitTimer();
          ui.bondMinAffDraft = null;
          ui.bondMinAffection = writeBondMinAffection(host.writeStorage, val);
          render({ skipInputRestore: true });
        },
        onInputMinAffDraft: (rawText) => {
          clearBondAffCommitTimer();
          const s = String(rawText ?? '');
          ui.bondMinAffDraft = s;
          if (/^-?\d+$/.test(s.trim())) {
            const nextVal = writeBondMinAffection(host.writeStorage, Number(s.trim()));
            if (nextVal !== ui.bondMinAffection) {
              ui.bondMinAffection = nextVal;
              render();
            }
          }
        },
        onCommitMinAffDraft: (rawText, inputEl) => {
          const s = String(rawText ?? '').trim();
          ui.bondMinAffDraft = null;
          let nextVal = ui.bondMinAffection;
          if (s !== '' && /^-?\d+(?:\.\d+)?$/.test(s)) {
            nextVal = writeBondMinAffection(host.writeStorage, Number(s));
          }
          if (inputEl && inputEl.value !== String(nextVal)) {
            inputEl.value = String(nextVal);
          }
          // 值未变化时绝不于 blur 阶段同步重建 DOM，避免吞掉用户紧接着点击按钮的第一次 click
          if (nextVal === ui.bondMinAffection) return;
          ui.bondMinAffection = nextVal;
          clearBondAffCommitTimer();
          const seq = ps.bondAffCommitSeq;
          ps.bondAffCommitTimer = setTimeout(() => {
            ps.bondAffCommitTimer = 0;
            if (seq !== ps.bondAffCommitSeq) return;
            if (!ps.root || !ps.root.classList.contains('qh-open') || ui.activeTab !== 'bond') return;
            render({ skipInputRestore: true });
          }, 0);
        },
        onToggleSearch: () => {
          const wasOpen = ui.bondSearchOpen || Boolean(ui.bondSearchQuery);
          if (wasOpen) {
            ui.bondSearchOpen = false;
            ui.bondSearchQuery = '';
            ps.bondSearchComposing = false;
            render({ skipInputRestore: true });
          } else {
            ui.bondSearchOpen = true;
            render({ skipInputRestore: true });
            const nextSearch = ps.root?.querySelector('.qh-bond-search-input');
            if (nextSearch) host.safeFocus(nextSearch);
          }
        },
        onSearchComposing: (composing, committedVal, opts = {}) => {
          ps.bondSearchComposing = Boolean(composing);
          if (ps.bondSearchComposing) return;
          const hasCommitted = typeof committedVal === 'string';
          const nextQ = hasCommitted ? committedVal : ui.bondSearchQuery;
          const changed = hasCommitted && nextQ !== ui.bondSearchQuery;
          if (changed) ui.bondSearchQuery = nextQ;
          if (opts?.blurOnly) {
            if (changed) ps.pendingDeferredRefresh = true;
            return;
          }
          if (changed || ps.pendingDeferredRefresh) {
            ps.pendingDeferredRefresh = false;
            render();
          }
        },
        onSearchInput: (val) => {
          const nextQ = String(val ?? '');
          if (ps.bondSearchComposing) {
            if (nextQ !== ui.bondSearchQuery) {
              ui.bondSearchQuery = nextQ;
              ps.pendingDeferredRefresh = true;
            }
            return;
          }
          if (nextQ === ui.bondSearchQuery) return;
          ui.bondSearchQuery = nextQ;
          render();
        },
        onClearSearch: () => {
          ui.bondSearchQuery = '';
          ui.bondSearchOpen = false;
          ps.bondSearchComposing = false;
          render({ skipInputRestore: true });
        },
        onToggleAwaySection: () => {
          ui.bondAwaySectionOpen = !ui.bondAwaySectionOpen;
          render();
        },
        onToggleHiddenOpen: () => {
          ui.bondHiddenOpen = !ui.bondHiddenOpen;
          render();
        },
        onStartBond: (name, tier, type, opts = {}) => {
          void run(
            '已预约角色羁绊线',
            (s) => {
              const liveChat = chatArray();
              return startBondQuestRequest(s, name, tier, {
                type,
                chat: liveChat,
                chatCount: effectiveChatCount(liveChat),
                progressCount: progressChatCount(liveChat),
                eventHooks: currentEventHooks(),
                bondRewardPrefs: currentBondRewardPrefs(),
              });
            },
            {
              redraw: false,
              after: () => {
                ui.selectedBondChar = name;
                ui.confirmDisableBond = '';
                if (opts.appendDraft) {
                  const draftStr = buildBondTalkDraft(name, tier, type);
                  void host.appendInput(draftStr).then((res) => {
                    if (res?.mode === 'appended') {
                      toast('已写入搭话草稿到输入框，发送即可开启', 'ok');
                      ps.app.close({ focusInputBox: true });
                    } else if (res?.mode === 'clipboard') {
                      toast('已复制搭话草稿到剪贴板，粘贴发送即可开启', 'ok');
                    } else {
                      toast('预约已保存，写入输入框失败，请手动输入搭话内容', 'warn');
                    }
                  }).catch(() => {
                    toast('预约已保存，写入输入框失败，请手动输入搭话内容', 'warn');
                  });
                }
              },
            },
          );
        },
        onCancelPending: () => {
          void run('已取消羁绊线预约', (s) => cancelBondQuestRequest(s), { redraw: false });
        },
        onInsertDraft: (name, tier, type) => {
          const draftStr = buildBondTalkDraft(name, tier, type);
          void host.appendInput(draftStr).then((res) => {
            if (res?.mode === 'appended') {
              toast('已追加搭话草稿到输入框', 'ok');
              ps.app.close({ focusInputBox: true });
            } else if (res?.mode === 'clipboard') {
              toast('已复制搭话草稿到剪贴板', 'ok');
            } else {
              toast('写入输入框失败，请手动输入搭话内容', 'warn');
            }
          }).catch(() => {
            toast('写入输入框失败，请手动输入搭话内容', 'warn');
          });
        },
        onRequestDisable: (name) => {
          ui.confirmDisableBond = ui.confirmDisableBond === name ? '' : name;
          ui.confirmDepartBond = '';
          ui.confirmAbandonBond = false;
          render();
        },
        onCancelDisable: () => {
          ui.confirmDisableBond = '';
          render();
        },
        onConfirmDisable: (name) => {
          void run(
            `已关闭「${name}」角色线`,
            (s) => {
              const liveChat = chatArray();
              return disableCharacterBond(s, name, {
                chat: liveChat,
                chatCount: effectiveChatCount(liveChat),
                progressCount: progressChatCount(liveChat),
              });
            },
            {
              redraw: false,
              after: () => {
                ui.confirmDisableBond = '';
                if (ui.selectedBondChar === name) ui.selectedBondChar = '';
                ui.mobileBondDetailOpen = false;
              },
            },
          );
        },
        onRestoreChar: (name) => {
          void run(
            `已恢复「${name}」角色线`,
            (s) => restoreCharacterBond(s, name),
            {
              redraw: false,
              after: () => {
                ui.selectedBondChar = name;
              },
            },
          );
        },
        onRemoveDisabledChar: (name) => {
          void run(
            `已移除「${name}」的已关闭记录`,
            (s) => removeDisabledBondCharacter(s, name),
            { redraw: false },
          );
        },
        onToggleDisabledOpen: () => {
          ui.bondDisabledOpen = !ui.bondDisabledOpen;
          render();
        },
        onRequestDepart: (name) => {
          ui.confirmDepartBond = ui.confirmDepartBond === name ? '' : name;
          ui.confirmDisableBond = '';
          ui.confirmAbandonBond = false;
          render();
        },
        onCancelDepart: () => {
          ui.confirmDepartBond = '';
          render();
        },
        onConfirmDepart: (name) => {
          void run(
            `已将「${name}」归档为已退场`,
            (s) => {
              const liveChat = chatArray();
              return departCharacterBond(s, name, {
                chat: liveChat,
                chatCount: effectiveChatCount(liveChat),
                progressCount: progressChatCount(liveChat),
              });
            },
            {
              redraw: false,
              after: () => {
                ui.confirmDepartBond = '';
                if (ui.selectedBondChar === name) ui.selectedBondChar = '';
                ui.mobileBondDetailOpen = false;
                void syncStoryRoleScan();
              },
            },
          );
        },
        onRestoreDepartedChar: (name) => {
          void run(
            `已恢复「${name}」的退场归档`,
            (s) => restoreDepartedCharacterBond(s, name),
            {
              redraw: false,
              after: () => {
                ui.selectedBondChar = name;
              },
            },
          );
        },
        onToggleDepartedOpen: () => {
          ui.bondDepartedOpen = !ui.bondDepartedOpen;
          render();
        },
        onManualUnlock50: (name) => {
          void run(`已解除「${name}」50 锁`, (s) => manualUnlockBond50(s, name), { redraw: false });
        },
        onRequestAbandon: () => {
          ui.confirmAbandonBond = !ui.confirmAbandonBond;
          ui.confirmDisableBond = '';
          ui.confirmDepartBond = '';
          render();
        },
        onCancelAbandon: () => {
          ui.confirmAbandonBond = false;
          render();
        },
        onConfirmAbandon: () => {
          void run(
            '已中止当前羁绊任务',
            (s) => {
              const liveChat = chatArray();
              return abandonActiveBondQuest(s, {
                chat: liveChat,
                chatCount: effectiveChatCount(liveChat),
                progressCount: progressChatCount(liveChat),
              });
            },
            {
              redraw: false,
              after: () => {
                ui.confirmAbandonBond = false;
              },
            },
          );
        },
        onJumpDiary: (diaryIdx) => {
          jumpToDiary(typeof diaryIdx === 'number' && diaryIdx >= 0 ? diaryIdx : -1);
        },
        onToggleBondLock: () => {
          switchBondLock(!ui.bondLockEnabled);
        },
        onToggleRewardMenu: () => {
          ui.bondRewardMenuOpen = !ui.bondRewardMenuOpen;
          render();
        },
        onToggleRewardItem: () => {
          switchBondRewardPrefs({ item: !ui.bondRewardItemEnabled });
        },
        onToggleRewardSkill: () => {
          switchBondRewardPrefs({ skill: !ui.bondRewardSkillEnabled });
        },
      };
      const canPatchBond = prevRenderedTab === viewKey && !options.resetScroll && body.firstElementChild;
      if (canPatchBond && patchBondViewInPlace(body.firstElementChild, qb, bondOpts)) {
        patchedInPlace = true;
      } else {
        body.innerHTML = '';
        view = renderBondView(qb, bondOpts);
      }
    } else if (ui.activeTab === 'lore') {
      view = renderLoreView(qb, {
        regionDisplay,
        selectedRegionKey: ui.selectedLoreRegion,
        mobileLoreView: ui.mobileLoreView,
        archiveOpen: ui.loreArchiveOpen,
        expandedTraitUid: ui.expandedTraitUid,
        traitsAllOpen: ui.loreTraitsAllOpen,
        worldTraitsAllOpen: ui.worldTraitsAllOpen,
        editMode: ui.questEditRewards,
        confirmDeleteTrait: ui.confirmDeleteTrait,
        confirmDeleteLore: ui.confirmDeleteLore,
        compact,
        onSelectRegion: (regionKey) => {
          ui.selectedLoreRegion = regionKey || '';
          ui.mobileLoreView = 'city';
          ui.loreArchiveOpen = false;
          ui.expandedTraitUid = '';
          ui.loreTraitsAllOpen = false;
          ui.confirmDeleteTrait = '';
          ui.confirmDeleteLore = '';
          render({ resetScroll: true });
        },
        onBackMobileLore: () => {
          ui.mobileLoreView = 'overview';
          render({ resetScroll: true });
        },
        onToggleArchive: (open) => {
          ui.loreArchiveOpen = !!open;
          render();
        },
        onToggleTraitChip: (uid) => {
          ui.expandedTraitUid = uid || '';
          render();
        },
        onToggleTraitsAll: (sectionKey, open) => {
          const flag = typeof open === 'boolean' ? open : Boolean(sectionKey);
          if (sectionKey === 'world') {
            ui.worldTraitsAllOpen = flag;
            if (flag && String(ui.expandedTraitUid || '').startsWith('world:')) ui.expandedTraitUid = '';
          } else {
            ui.loreTraitsAllOpen = flag;
            if (flag && String(ui.expandedTraitUid || '').startsWith('local:')) ui.expandedTraitUid = '';
          }
          render();
        },
        onToggleConfirm: (uid) => {
          ui.confirmDeleteTrait = uid;
          ui.confirmDeleteLore = '';
          render();
        },
        onDeleteTrait: (entry) => run(
          '已删除词条',
          (s) => deleteAftermathEntry(s, entry.key, entry.index, entry.text),
          {
            redraw: true,
            after: () => {
              ui.confirmDeleteTrait = '';
              ui.expandedTraitUid = '';
            },
          },
        ),
        onToggleConfirmLore: (uid) => {
          ui.confirmDeleteLore = uid;
          ui.confirmDeleteTrait = '';
          render();
        },
        onDeleteLoreNote: (note) => run(
          '已删除该条见闻',
          (s) => deleteLoreNote(s, note.rawKey, note.index),
          {
            redraw: true,
            after: () => {
              ui.confirmDeleteLore = '';
            },
          },
        ),
      });
    } else if (ui.activeTab === 'diary') {
      view = renderDiaryView(qb, {
        selectedIndex: ui.selectedDiaryIndex,
        compact,
        mobileIndexOpen: ui.mobileDiaryIndexOpen,
        confirmDepartChar: ui.confirmDepartDiary,
        onSelectIndex: (idx) => {
          ui.selectedDiaryIndex = idx;
          ui.mobileDiaryIndexOpen = false;
          ui.confirmDepartDiary = '';
          render();
        },
        onToggleMobileIndex: () => {
          ui.mobileDiaryIndexOpen = !ui.mobileDiaryIndexOpen;
          render();
        },
        onRequestDepart: (name) => {
          ui.confirmDepartDiary = ui.confirmDepartDiary === name ? '' : name;
          render();
        },
        onCancelDepart: () => {
          ui.confirmDepartDiary = '';
          render();
        },
        onConfirmDepart: (name) => {
          void run(
            `已将「${name}」归档为已退场`,
            (s) => {
              const liveChat = chatArray();
              return departCharacterBond(s, name, {
                chat: liveChat,
                chatCount: effectiveChatCount(liveChat),
                progressCount: progressChatCount(liveChat),
              });
            },
            {
              redraw: false,
              after: () => {
                ui.confirmDepartDiary = '';
                if (ui.selectedBondChar === name) ui.selectedBondChar = '';
                void syncStoryRoleScan();
              },
            },
          );
        },
        onRestoreDepartedChar: (name) => {
          void run(
            `已恢复「${name}」的退场归档`,
            (s) => restoreDepartedCharacterBond(s, name),
            {
              redraw: false,
              after: () => {
                ui.confirmDepartDiary = '';
              },
            },
          );
        },
      });
    } else if (ui.activeTab === 'settings') {
      const hasLegacyRewards = Array.isArray(qb?.items) && qb.items.some(
        (it) => Array.isArray(it?.rewardItems) && it.rewardItems.length > 0,
      );
      view = renderSettingsView({ compact, hasLegacyRewards });
    } else if (ui.boardSubPage === 'customize') {
      view = renderCustomizeSubPage(stateNow, qb, { curChatId, compact });
    } else if (ui.boardSubPage === 'storySpace') {
      view = renderStorySpaceSubPage({ qb, compact });
    } else {
      view = renderBoardView(stateNow, qb, { regionDisplay, compact });
    }
  } catch (error) {
    body.innerHTML = '';
    console.error('[任务助手] 页面渲染失败：', error);
    view = el('div', 'qh-mobile-scroll', [
      renderNoteCallout(error && error.message ? error.message : String(error), 'warn'),
    ]);
  }

  if (!patchedInPlace && view) body.append(view);

  // 进入冒险手记即展示一次性旧偏好重置居中大弹窗（仅针对原有非默认偏好/旧方案玩家，确认后持久化 dismissed）
  const modalLayer = ps.root.querySelector('.qh-modal-layer');
  if (modalLayer) {
    const showResetModal = !ui.prefsResetDismissed
      && !isQuestPrefsResetNoticeDismissed(host.readStorage)
      && (hasQuestPrefsResetNotice(host.readStorage) || Boolean(stateNow?.questBoard?.hasLegacyPrefs));
    if (showResetModal) {
      if (!modalLayer.querySelector('.qh-prefs-reset-dialog')) {
        modalLayer.innerHTML = '';
        modalLayer.append(renderPrefsResetModal({
          onConfirm: () => {
            dismissQuestPrefsResetNotice(host.writeStorage);
            ui.prefsResetDismissed = true;
            render();
          },
        }));
      }
      modalLayer.hidden = false;
      modalLayer.removeAttribute?.('hidden');
    } else if (!modalLayer.hidden || (modalLayer.children?.length || modalLayer.childNodes?.length || 0) > 0) {
      modalLayer.innerHTML = '';
      modalLayer.hidden = true;
      modalLayer.setAttribute?.('hidden', '');
    }
  }

  // 独立还原左页、右页与移动端容器滚动位置
  if (prevScroll) {
    body.scrollTop = prevScroll.body;
    const nextLeft = body.querySelector('.qh-page-left');
    if (nextLeft) nextLeft.scrollTop = prevScroll.left;
    const nextRight = body.querySelector('.qh-page-right');
    if (nextRight) nextRight.scrollTop = options.resetRightScroll ? 0 : prevScroll.right;
    const nextDetail = body.querySelector('.qh-dossier-detail-scroll');
    if (nextDetail) nextDetail.scrollTop = prevScroll.detail;
    const nextMobile = body.querySelector('.qh-mobile-scroll');
    if (nextMobile) nextMobile.scrollTop = prevScroll.mobile;
    const nextNotes = body.querySelector('.qh-notes-scroll');
    if (nextNotes) nextNotes.scrollTop = prevScroll.notes;
  }

  const restoreInputFocus = (selector) => {
    const nextInp = ps.root.querySelector(selector);
    if (!nextInp || typeof nextInp.focus !== 'function' || (selector === '.qh-cust-io-textarea' && nextInp.readOnly)) {
      return;
    }
    host.safeFocus(nextInp);
    if (typeof selStart === 'number' && typeof selEnd === 'number') {
      host.trySafe?.(() => nextInp.setSelectionRange(selStart, selEnd));
    }
  };

  if (!options.skipInputRestore) {
    if (activeIsFocusInput) restoreInputFocus('.qh-focus-input');
    else if (activeIsVerInput) restoreInputFocus('.qh-setting-ver-input');
    else if (activeIsStoryGenderInput && ui.activeTab === 'board' && ui.boardSubPage === 'storySpace') restoreInputFocus('.qh-setting-story-gender-input');
    else if (activeIsQuietZoneInput && ui.activeTab === 'board' && ui.boardSubPage === 'storySpace') restoreInputFocus('.qh-setting-quiet-zone-input');
    else if (activeIsCustNameInput && ui.custPresetPanel === 'save') restoreInputFocus('.qh-cust-name-input');
    else if (activeIsCustIoTextarea && ui.custPresetPanel === 'import') restoreInputFocus('.qh-cust-io-textarea');
    else if (!patchedInPlace && (activeIsBondSearchInput || activeIsBondAffInput) && ui.activeTab === 'bond') {
      restoreInputFocus(activeIsBondSearchInput ? '.qh-bond-search-input' : '.qh-bond-aff-input');
    } else if ((activeIsStoryRoleInput || activeIsStoryThemeInput) && ui.activeTab === 'board' && ui.storyLauncherOpen) {
      restoreInputFocus(activeIsStoryRoleInput ? '.qh-story-role-input' : '.qh-story-theme-input');
    }
  }

  // 更新顶部书眉 FP 与世界日
  const fpEl = ps.root.querySelector('.qh-top-fp-val');
  if (fpEl && stateNow) fpEl.textContent = String(stateNow.fp);
  const subEl = ps.root.querySelector('.qh-top-sub');
  if (subEl && stateNow) {
    subEl.textContent = stateNow.day ? `世界日 · ${stateNow.day}` : '冒险手记';
  }

  // 同步书签徽标与设置版本控件
  syncTabBar(stateNow);
  syncVersionControls();

  // 打开态下的已阅状态同步（进度/日记同步写入存储，结案回执交由独立异步效果写回）
  if (ps.root.classList.contains('qh-open') && !ps.root.classList.contains('qh-closing') && stateNow?.questBoard) {
    const qb = stateNow.questBoard;
    const sig = qb.progressSignature || '';
    if (sig) markSeenProgress(sig);

    if (ui.activeTab === 'diary' && qb.diarySignature) {
      markSeenDiary(qb.diarySignature);
      syncTabBar(stateNow);
      ps.app?.onUnreadSync?.();
    }

    const unreadReceipts = typeof qb.unreadReceiptCount === 'number' ? qb.unreadReceiptCount : 0;
    if (ui.activeTab === 'board' && unreadReceipts > 0) {
      syncBoardReceiptsRead({ curChatId, curCount, curProgCount, effectiveCountNow, chatSnapshot, qb });
    }
  }
}

/** 独立异步同步「委托板」结案回执已阅状态（不耦合 render 自旋重绘，仅在 settle 等待期内延后一次）。 */
function syncBoardReceiptsRead({ curChatId, curCount, curProgCount, effectiveCountNow, chatSnapshot, qb }) {
  if (!ps.root || !ps.root.classList.contains('qh-open') || ps.root.classList.contains('qh-closing')) return;
  if (ui.activeTab !== 'board') return;
  const receiptSig = (qb.receipts || []).map((r) => `${r.id}:${r.read ? 1 : 0}`).join('|');
  const swipeKey = lastSwipeId(chatSnapshot);
  const tailDigest = tailMesDigest(chatSnapshot);
  const keyCount = curProgCount ?? curCount ?? effectiveCountNow;
  const attemptKey = `${curChatId}:${keyCount}:${swipeKey}:${ps.receiptMarkGen}:${tailDigest}:${receiptSig}`;
  if (ps.markingReceipts || ps.receiptMarkAttemptKey === attemptKey || generating()) return;

  const settleWaitMs = replySettleRemainingMs({ chatCount: curProgCount ?? curCount, chatId: curChatId });
  if (settleWaitMs > 0) {
    clearTimeout(ps.receiptRetryTimer);
    const waitEpoch = ps.chatEpoch;
    ps.receiptRetryTimer = setTimeout(() => {
      ps.receiptRetryTimer = 0;
      if (waitEpoch !== ps.chatEpoch || ui.activeTab !== 'board') return;
      if (!ps.root || !ps.root.classList.contains('qh-open') || ps.root.classList.contains('qh-closing')) return;
      const liveChatId = host.readChatId?.() || '';
      const liveChat = chatArray();
      const liveCount = effectiveChatCount(liveChat);
      const liveProgCount = progressChatCount(liveChat);
      const liveEffCount = liveCount ?? 0;
      const liveRollbackCount = liveProgCount ?? liveCount;
      if (ps.lastAttemptChatCount !== null && liveRollbackCount !== null && liveRollbackCount < ps.lastAttemptChatCount) {
        ps.receiptMarkGen += 1;
        ps.receiptMarkAttemptKey = '';
        ps.lastAttemptChatCount = liveRollbackCount;
      }
      const liveState = readState(currentStat(), {
        floor: lastFloor(),
        chatCount: liveCount,
        progressCount: liveProgCount,
        geoData: currentGeoData(),
        customQuietZones: ui.customQuietZones,
        eventHooks: currentEventHooks(),
        hiddenChains: readHiddenChains(host.readStorage, liveChatId),
        chat: liveChat,
        nullCore: host.isNullCore(),
        generating: generating(),
        bondLockEnabled: ui.bondLockEnabled,
        bondRewardPrefs: currentBondRewardPrefs(),
      });
      const liveQb = liveState?.questBoard;
      if (!liveQb || !(liveQb.unreadReceiptCount > 0)) return;
      syncBoardReceiptsRead({
        curChatId: liveChatId,
        curCount: liveCount,
        curProgCount: liveProgCount,
        effectiveCountNow: liveEffCount,
        chatSnapshot: liveChat,
        qb: liveQb,
      });
    }, settleWaitMs + 40);
    return;
  }

  clearTimeout(ps.receiptRetryTimer);
  ps.receiptRetryTimer = 0;
  ps.markingReceipts = true;
  ps.receiptMarkAttemptKey = attemptKey;
  const recordedCount = curProgCount ?? curCount;
  if (recordedCount !== null) ps.lastAttemptChatCount = recordedCount;
  const commitEpoch = ps.chatEpoch;
  commit(
    (s) => {
      const liveChat = chatArray();
      return markReceiptsRead(s, {
        chat: liveChat,
        chatCount: effectiveChatCount(liveChat),
        progressCount: progressChatCount(liveChat),
      });
    },
    { core: CORE_NAME, speaker: SPEAKER, redraw: false, expectedChatId: curChatId },
  )
    .then((result) => {
      if (commitEpoch !== ps.chatEpoch) return;
      ps.markingReceipts = false;
      if (result && result.error) {
        if (ps.receiptMarkAttemptKey === attemptKey) ps.receiptMarkAttemptKey = '';
        return;
      }
      if (result && !result.skipped) {
        ps.app?.onUnreadSync?.();
        if (ps.root && ps.root.classList.contains('qh-open') && !ps.root.classList.contains('qh-closing')) {
          render();
        }
      }
    })
    .catch((err) => {
      if (commitEpoch !== ps.chatEpoch) return;
      ps.markingReceipts = false;
      if (ps.receiptMarkAttemptKey === attemptKey) ps.receiptMarkAttemptKey = '';
      if (typeof console !== 'undefined') console.warn?.('[任务助手] 回执自动标已阅失败：', err);
    });
}
ps._renderFn = render;
ps._switchTabFn = switchTab;
ps._jumpToDiaryFn = jumpToDiary;
