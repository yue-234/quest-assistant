// 独立任务助手「冒险手记」主界面。运行在同源 iframe 中，通过 host.js 读写酒馆数据，
// 点击操作经 commit.js 写回最新楼层 /事件/任务情报板。

import { DATA, SCRIPT_VERSION, WORLDBOOK_VERSION } from './data.js';
import { readState, effectiveChatCount, CORE_NAME, SPEAKER, QUEST_STANCE_META, formatQuestRankLabel } from './state.js';
import {
  toggleQuestIntent,
  cycleQuestRewardState,
  deleteAftermathEntry,
  deleteLoreNote,
  deleteQuestNote,
  ignoreQuest,
  abandonQuest,
  setQuestStance,
  setQuestFocus,
  setQuestGenPrefs,
  requestQuestRescan,
  cancelQuestRescan,
  hasPendingMaintenance,
  markReceiptsRead,
  dismissReceipt,
  maintainQuestBoard,
  startBondQuestRequest,
  cancelBondQuestRequest,
  disableCharacterBond,
  restoreCharacterBond,
  removeDisabledBondCharacter,
  manualUnlockBond50,
  abandonActiveBondQuest,
} from './actions.js';
import {
  BOND_MIN_AFFECTION_DEFAULT,
  buildBondTalkDraft,
  normalizeBondViewMode,
  readBondLockEnabled,
  writeBondLockEnabled,
  readBondMinAffection,
  writeBondMinAffection,
} from './bond.js';
import { commit, generating, replySettleRemainingMs } from './commit.js';
import * as host from './host.js';
import {
  ENTRY_MODES,
  readClueNotifyEnabled,
  readEntryMode,
  writeClueNotifyEnabled,
  writeEntryMode,
} from './entryMode.js';
import { readMotionEnabled, writeMotionEnabled } from './motionPref.js';
import { THEME_PREFS, readThemePref, resolveTheme, writeThemePref } from './themePref.js';
import {
  REWARD_DISPLAY_MODES,
  readRewardDisplayMode,
  writeRewardDisplayMode,
} from './rewardDisplay.js';
import {
  BASELINE_SCRIPT_TAG,
  DEFAULT_SCRIPT_REF,
  PERSIST_NOTICE_KEY,
  buildImportSnippet,
  checkWorldbookCompatibility,
  detectScriptMetaConflict,
  evaluateSettingsUpdateNotice,
  fetchRemoteScriptTags,
  hasNewerScriptVersion,
  normalizeScriptRef,
  parseSemverTag,
  readScriptRef,
  summarizeWorldbookReleaseCompatibility,
  worldbookCompatibilityBadge,
} from './scriptRef.js';
import {
  QUEST_CUSTOM_PRESETS_LIMIT,
  defaultQuestGenPrefs,
  deleteCustomQuestPreset,
  dismissQuestPrefsResetNotice,
  exportQuestPrefsBundle,
  hasChatPrefsSeeded,
  hasQuestPrefsResetNotice,
  isDefaultQuestGenPrefs,
  isMatchingQuestPrefs,
  isQuestPrefsResetNoticeDismissed,
  markChatPrefsSeeded,
  migrateLegacyQuestPrefsStorage,
  normalizeQuestGenPrefs,
  parseImportedQuestPrefs,
  readCustomQuestPresets,
  readStoredQuestPrefs,
  serializeQuestGenPrefs,
  summarizeQuestGenPrefs,
  upsertCustomQuestPreset,
  validateQuestGenPrefs,
  writeCustomQuestPresets,
  writeStoredQuestPrefs,
} from './questPrefs.js';
import {
  el,
  renderNoteCallout,
  formatQuestDeadline,
  createCrestIcon,
  createShellSvgDefs,
  createMetalCornerSvg,
  createCompassWatermarkSvg,
  createPaperclipSvg,
  createWaxSealSvg,
  renderReceiptsStrip,
  renderLoreView,
  renderDiaryView,
  renderQuestRewardsBox,
  MAX_NOTE_SELECTION,
  buildNoteActionText,
  defaultNoteActionKind,
  renderQuestNotesPane,
  renderNotesStickyBar,
  renderPrefsResetModal,
  renderQuestCustomizeView,
  renderBondView,
} from './panelViews.js';
import {
  readNotesSeen,
  isNoteUnread,
  countUnreadNotes,
  markQuestNotesSeen,
} from './notesSeen.js';
import {
  readHiddenChains,
  hideEventChain,
  unhideEventChain,
  clearHiddenChains,
} from './hiddenChains.js';

const QUEST_SEEN_KEY = 'quest_helper_seen_progress_v1';
const DIARY_SEEN_KEY = 'quest_helper_seen_diary_v1';
const TAG_CHECK_TTL_MS = 5 * 60 * 1000;
const TABS = [
  { id: 'board', label: '委托板', shortLabel: '委托' },
  { id: 'bond', label: '羁绊任务', shortLabel: '羁绊' },
  { id: 'lore', label: '风物志', shortLabel: '风物' },
  { id: 'diary', label: '冒险日记', shortLabel: '日记' },
  { id: 'settings', label: '设置', shortLabel: '设置' },
];

const ui = {
  activeTab: 'board',
  prevTab: 'board',
  questCategory: '全部',
  selectedQuestKey: '',
  mobileExpandedQuestKey: '',
  pendingOpenTarget: null,
  lastViewedClueQuest: null,
  questSubTab: {},
  noteSel: [],
  noteSelQuestKey: '',
  noteActionKind: '',
  insertedPiece: '',
  confirmDeleteNote: '',
  confirmIgnoreQuest: '',
  hiddenChainsExpanded: false,
  notesSeenSnapshot: null,
  selectedDiaryIndex: -1,
  mobileDiaryIndexOpen: false,
  selectedLoreRegion: '',
  mobileLoreView: 'overview',
  loreArchiveOpen: false,
  expandedTraitUid: '',
  loreTraitsAllOpen: false,
  worldTraitsAllOpen: false,
  questEditRewards: false,
  confirmDeleteTrait: '',
  confirmDeleteLore: '',
  entryMode: ENTRY_MODES.FAB,
  clueNotifyEnabled: true,
  motionEnabled: true,
  themePref: THEME_PREFS.LIGHT,
  rewardDisplayMode: REWARD_DISPLAY_MODES.MYSTERY,
  latestTag: '',
  remoteTags: [],
  latestTagState: 'idle',
  latestCheckedAt: 0,
  worldbookInfo: null,
  worldbookState: 'idle',
  switchingRef: false,
  verDraftText: null,
  verNotice: null,
  verAdvancedOpen: false,
  persistingHost: false,
  hostScriptScan: null,
  boardSubPage: '',
  prefsDraft: null,
  prefsDetailOpen: false,
  prefsResetDismissed: false,
  custPresetPanel: '',
  custPresetNameDraft: '',
  custRenamingId: '',
  custExportMode: 'single',
  custIoText: '',
  custIoError: '',
  custConfirmDeleteId: '',
  focusDraftText: null,
  focusDraftMode: null,
  bondLockEnabled: true,
  bondViewMode: 'all',
  bondMinAffection: BOND_MIN_AFFECTION_DEFAULT,
  bondMinAffDraft: null,
  bondSearchOpen: false,
  bondSearchQuery: '',
  bondAwaySectionOpen: true,
  bondHiddenOpen: false,
  selectedBondChar: '',
  mobileBondDetailOpen: false,
  bondDisabledOpen: false,
  confirmDisableBond: '',
  confirmAbandonBond: false,
};

let tagFetchPromise = null;
let worldbookFetchPromise = null;
let worldbookFetchSeq = 0;

let root = null;
let app = null;
let mounted = false;
let busy = false;
let busySince = 0;
let busyToken = 0;
let sweeping = false;
let markingReceipts = false;
let receiptMarkAttemptKey = '';
let chatEpoch = 0;
let receiptMarkGen = 0;
let lastAttemptChatCount = null;
let receiptRetryTimer = 0;
let receiptRetryCount = 0;

function clearReceiptRetry() {
  receiptRetryCount = 0;
  clearTimeout(receiptRetryTimer);
  receiptRetryTimer = 0;
}
let focusComposing = false;
let verComposing = false;
let bondSearchComposing = false;
let bondAffCommitTimer = 0;
let bondAffCommitSeq = 0;

function clearBondAffCommitTimer() {
  bondAffCommitSeq += 1;
  clearTimeout(bondAffCommitTimer);
  bondAffCommitTimer = 0;
}

async function copyTextToClipboard(text) {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* 降级 execCommand */
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.append(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return !!ok;
  } catch {
    return false;
  }
}
let pendingDeferredRefresh = false;
let openTimer = null;
let openCleanup = null;
let closeTimer = null;
let closeCleanup = null;
let lastRenderedTab = 'board';
let lastCompactState = false;

function isCompactViewport() {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return (
    window.matchMedia('(max-width: 768px)').matches ||
    window.matchMedia('(max-height: 540px) and (orientation: landscape)').matches
  );
}

function clearCustomPresetPanelUi() {
  ui.custPresetPanel = '';
  ui.custPresetNameDraft = '';
  ui.custRenamingId = '';
  ui.custExportMode = 'single';
  ui.custIoText = '';
  ui.custIoError = '';
  ui.custConfirmDeleteId = '';
}

function downloadJsonTextFile(filename, content) {
  try {
    if (typeof Blob !== 'function' || typeof URL?.createObjectURL !== 'function') return false;
    const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.style.display = 'none';
    document.body.appendChild(a);
    try {
      a.click();
    } finally {
      a.remove();
      setTimeout(() => {
        try {
          URL.revokeObjectURL(url);
        } catch {
          /* 忽略 */
        }
      }, 1000);
    }
    return true;
  } catch {
    return false;
  }
}

function resetTransientFocusUi({ focusToggle = false, collapse = true } = {}) {
  if (collapse) ui.boardSubPage = '';
  ui.focusDraftText = null;
  ui.focusDraftMode = null;
  ui.prefsDraft = null;
  ui.prefsDetailOpen = false;
  clearCustomPresetPanelUi();
  focusComposing = false;
  pendingDeferredRefresh = false;
  render({ force: true, skipInputRestore: true, resetScroll: collapse });
  if (focusToggle && root) {
    const toggleBtn = root.querySelector('.qh-focus-toggle');
    if (toggleBtn && typeof toggleBtn.focus === 'function') host.safeFocus(toggleBtn);
  }
}

function exitCustDetailToLevel2({ restoreFocus = true } = {}) {
  ui.prefsDetailOpen = false;
  clearCustomPresetPanelUi();
  render({ resetScroll: true });
  if (restoreFocus && !host.isCoarsePointer?.() && root) {
    const entryBtn = root.querySelector('.qh-cust-detail-entry');
    if (entryBtn && typeof entryBtn.focus === 'function') host.safeFocus(entryBtn);
  }
}

// ---------------------------------------------------------------------------
// 宿主读取与已阅存储
// ---------------------------------------------------------------------------

function chatArray() {
  const ctx = host.stContext?.();
  if (Array.isArray(ctx?.chat)) return ctx.chat;
  try {
    for (const win of [host.parentWindow, window]) {
      const st = win?.SillyTavern;
      if (!st) continue;
      const fromContext = typeof st.getContext === 'function' ? st.getContext()?.chat : null;
      if (Array.isArray(fromContext)) return fromContext;
      if (Array.isArray(st.chat)) return st.chat;
    }
  } catch {
    /* 忽略 */
  }
  return null;
}

function lastFloor() {
  const fromHost = host.readLastFloor?.();
  if (typeof fromHost === 'number' && fromHost >= 0) return fromHost;
  try {
    for (const win of [host.parentWindow, window]) {
      const id = win?.TavernHelper?.getLastMessageId?.();
      if (typeof id === 'number' && id >= 0) return id;
    }
  } catch {
    /* 退回 chat.length */
  }
  const chat = chatArray();
  return chat && chat.length > 0 ? chat.length - 1 : null;
}

function chatCount() {
  return effectiveChatCount(chatArray());
}

function lastNonSystemMessage(chat) {
  if (!Array.isArray(chat)) return null;
  for (let i = chat.length - 1; i >= 0; i -= 1) {
    const msg = chat[i];
    if (msg && !msg.is_system) return msg;
  }
  return null;
}

function lastSwipeId(chat) {
  return lastNonSystemMessage(chat)?.swipe_id ?? '';
}

function tailMesDigest(chat) {
  const raw = lastNonSystemMessage(chat)?.mes;
  const mes = typeof raw === 'string' ? raw : String(raw ?? '');
  return `${mes.length}:${mes.slice(0, 24)}`;
}

function currentStat() {
  try {
    return host.readStat() || {};
  } catch {
    return {};
  }
}

function currentGeoData() {
  const fromHost = host.readGeoData?.();
  if (fromHost && typeof fromHost === 'object' && Array.isArray(fromHost.places) && fromHost.places.length > 0) return fromHost;
  const parseRaw = (raw) => {
    let v = raw;
    if (typeof v === 'string') {
      const s = v.trim();
      if (!s || s[0] !== '{') return null;
      try {
        v = JSON.parse(s);
      } catch {
        return null;
      }
    }
    return (v && typeof v === 'object' && !Array.isArray(v) && Array.isArray(v.places) && v.places.length > 0) ? v : null;
  };
  for (const win of [host.parentWindow, window]) {
    try {
      const getVars = win?.TavernHelper?.getVariables || win?.getVariables;
      if (typeof getVars === 'function') {
        const vars = getVars({ type: 'chat' });
        const parsed = parseRaw(vars?.runtime_geo_compact_data);
        if (parsed) return parsed;
      }
    } catch {
      /* 尝试下一窗口或退回 chatMetadata */
    }
  }
  for (const win of [host.parentWindow, window]) {
    try {
      const st = win?.SillyTavern;
      const ctx = typeof st?.getContext === 'function' ? st.getContext() : null;
      const metaVars = ctx?.chatMetadata?.variables || st?.chatMetadata?.variables;
      const parsed = parseRaw(metaVars?.runtime_geo_compact_data);
      if (parsed) return parsed;
    } catch {
      /* 尝试下一窗口或退回路径兜底 */
    }
  }
  return null;
}

function currentEventHooks() {
  const fromHost = host.readEventHooks?.();
  if (fromHost && typeof fromHost === 'object' && !Array.isArray(fromHost)) return fromHost;
  const parseRaw = (raw) => {
    if (!raw) return null;
    if (typeof raw === 'string') {
      try {
        const parsed = JSON.parse(raw);
        return (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) ? parsed : null;
      } catch { return null; }
    }
    return (typeof raw === 'object' && !Array.isArray(raw)) ? raw : null;
  };
  try {
    for (const win of [host.parentWindow, window]) {
      const getVars = win?.TavernHelper?.getVariables || win?.getVariables;
      if (typeof getVars === 'function') {
        const vars = getVars({ type: 'chat' });
        const parsed = parseRaw(vars?.qa_event_hooks);
        if (parsed) return parsed;
      }
      const metaVars = win?.SillyTavern?.getContext?.()?.chatMetadata?.variables;
      const metaParsed = parseRaw(metaVars?.qa_event_hooks);
      if (metaParsed) return metaParsed;
    }
  } catch {
    /* 静默兜底 */
  }
  return null;
}

function seenProgressKey() {
  const cid = host.readChatId();
  return cid ? `${QUEST_SEEN_KEY}:${cid}` : QUEST_SEEN_KEY;
}

function markSeenProgress(sig) {
  if (!sig) return;
  host.writeStorage(seenProgressKey(), sig);
}

function seenDiaryKey() {
  const cid = host.readChatId();
  return cid ? `${DIARY_SEEN_KEY}:${cid}` : DIARY_SEEN_KEY;
}

function readSeenDiary() {
  return host.readStorage(seenDiaryKey());
}

function markSeenDiary(sig) {
  if (!sig) return;
  host.writeStorage(seenDiaryKey(), sig);
}

// ---------------------------------------------------------------------------
// Toast 与写操作
// ---------------------------------------------------------------------------

function toast(message, kind = '') {
  if (!root) return;
  const node = root.querySelector('.qh-toast');
  if (!node) return;
  node.textContent = message;
  node.className = `qh-toast show ${kind}`;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => {
    node.className = 'qh-toast';
  }, 2600);
}

async function run(label, action, { redraw = true, after } = {}) {
  if (busy) {
    if (Date.now() - busySince < 8000) {
      toast('上一次操作还在处理，稍等一下', 'err');
      return;
    }
    busy = false;
  }
  if (generating()) {
    toast('正在生成回复，等这一轮结束再操作', 'err');
    return;
  }
  busy = true;
  busySince = Date.now();
  const myToken = ++busyToken;
  const expectedChatId = host.readChatId?.() || '';
  try {
    const result = await commit(action, { core: CORE_NAME, speaker: SPEAKER, redraw, expectedChatId });
    if (result && result.error) {
      toast(result.error, 'err');
    } else {
      if (typeof after === 'function') after();
      toast((result && result.done) || label, 'ok');
      render();
      app?.onUnreadSync?.();
    }
  } catch (error) {
    toast(`操作失败：${error && error.message ? error.message : error}`, 'err');
  } finally {
    if (busyToken === myToken) busy = false;
  }
}

// ---------------------------------------------------------------------------
// 任务辅助逻辑
// ---------------------------------------------------------------------------

function buildQuestDraft(item) {
  const title = item.displayTitle || item.title;
  const place = item.guide || item.location || '情报指明的地点';
  if (item.wayKind === 'crisis') {
    return `根据手头的地区情报，我立刻赶往现场介入「${title}」（切入：${place}）。`;
  }
  if (item.wayKind === 'clue') {
    return `根据手头的地区情报，我顺着线索动身前往「${title}」（线索：${place}）。`;
  }
  const guide = item.guide ? `（指引：${item.guide}）` : '';
  return `根据手头的地区情报，我前往打听并接取「${title}」${guide}。`;
}

function questCatClass(category) {
  if (category === '剧情任务') return 'is-story';
  if (category === '本地主线') return 'is-local';
  return 'is-side';
}

function questKeyOf(item) {
  return String(item?.id || item?.title || '');
}

function switchTab(nextTab, { diaryIndex } = {}) {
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
  ui.confirmAbandonBond = false;
  ui.focusDraftText = null;
  ui.focusDraftMode = null;
  ui.bondMinAffDraft = null;
  focusComposing = false;
  verComposing = false;
  bondSearchComposing = false;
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

function jumpToDiary(diaryIndex) {
  switchTab('diary', { diaryIndex });
}

// ---------------------------------------------------------------------------
// 委托板：共用控制区与卷宗详情渲染
// ---------------------------------------------------------------------------

function buildFocusAndRescanControls(state, qb, regionDisplay) {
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
      (s) => requestQuestRescan(s, lastFloor(), chatCount(), {
        nullCore: isNullCore,
        chat: chatArray(),
        geoData: currentGeoData(),
        ...(shouldSeed ? { genPrefs: storedPrefs } : {}),
      }),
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
      (s) => cancelQuestRescan(s, lastFloor(), chatCount(), {
        nullCore: isNullCore,
        chat: chatArray(),
      }),
      { redraw: true },
    );
  };

  const mobileDay = state?.day || qb.updatedDay || '';
  const regionCard = el('section', 'qh-region-header', [createCompassWatermarkSvg()]);
  const regionTop = el('div', 'qh-region-top');
  const regionInfo = el('div', 'qh-region-info', [
    el('div', 'qh-region-name-row', [
      el('span', 'qh-quest-region', regionDisplay),
      el('span', 'qh-region-kicker', '当前位置'),
      mobileDay ? el('span', 'qh-region-day-mobile', `· ${mobileDay}`) : null,
    ]),
  ]);

  const acceptedBit = qb.counts.accepted > 0 ? ` · 进行中 ${qb.counts.accepted}` : '';
  const footText = qb.counts.total > 0
    ? `共 ${qb.counts.total} 份（剧情 ${qb.counts.story} · 主线 ${qb.counts.local} · 支线 ${qb.counts.side}）· 锁定 ${qb.counts.intent}${acceptedBit}`
    : '随剧情与跨区移动静默同步；同城走动不会误刷任务';
  regionInfo.append(el('div', (qb.rescanPending || qb.rescanInFlight) ? 'qh-region-foot is-gold' : 'qh-region-foot', footText));
  regionTop.append(regionInfo);

  const actBox = el('div', 'qh-quest-rescan');
  actBox.append(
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
          focusComposing = false;
          render({ resetScroll: true });
        },
      },
    ),
  );

  if (qb.rescanInFlight) {
    actBox.append(
      el('button', 'qh-btn qh-btn--seal is-pending', '重扫生成中…', {
        type: 'button',
        disabled: true,
        title: '本轮地区情报重扫正在随 AI 回复生成中，请等待本轮回复结束',
      }),
    );
  } else if (qb.rescanPending) {
    actBox.append(
      el(
        'button',
        'qh-btn qh-btn--seal is-pending',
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
  } else if (qb.wildFreeExplore) {
    actBox.append(
      el(
        'button',
        'qh-btn qh-btn--seal',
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
      actBox.append(el('button', 'qh-btn qh-btn--seal', '今日已重扫', { type: 'button', disabled: true }));
    } else {
      actBox.append(
        el(
          'button',
          'qh-btn qh-btn--seal',
          '重扫 · 每日 1 次',
          { type: 'button', title: '每日免费重扫 1 次未接取且未锁定情报（含未接取剧情）' },
          { click: () => triggerRescan(true) },
        ),
      );
    }
  } else if (state.fp < qb.rescanFp) {
    actBox.append(el('button', 'qh-btn qh-btn--seal', `FP 不足 (${qb.rescanFp})`, { type: 'button', disabled: true }));
  } else {
    actBox.append(
      el(
        'button',
        'qh-btn qh-btn--seal',
        `重扫 · ${qb.rescanFp} FP`,
        { type: 'button', title: `消耗 ${qb.rescanFp} FP 重扫未接取且未锁定情报（含未接取剧情）` },
        { click: () => triggerRescan(false) },
      ),
    );
  }
  regionTop.append(actBox);
  regionCard.append(regionTop);

  return regionCard;
}

function ensureNotesSeenSnapshot() {
  if (ui.notesSeenSnapshot === null) {
    ui.notesSeenSnapshot = readNotesSeen(host.readStorage, host.readChatId?.() || '');
  }
  return ui.notesSeenSnapshot;
}

function recordQuestNotesSeen(item) {
  if (!root || !root.classList.contains('qh-open')) return;
  if (!item || !Array.isArray(item.notes) || item.notes.length === 0) return;
  const qKey = item.notesKey || item.stableNoteId || item.id || '';
  if (!qKey) return;
  const res = markQuestNotesSeen(
    host.readStorage,
    host.writeStorage,
    host.readChatId?.() || '',
    qKey,
    item.notes,
  );
  if (res && res.changed) {
    app?.onUnreadSync?.();
  }
}

function syncNoteSelectionForItem(item) {
  const qKey = item ? (item.notesKey || item.stableNoteId || item.id || '') : '';
  if (!item || !qKey || !Array.isArray(item.notes) || item.notes.length === 0) {
    ui.noteSel = [];
    ui.noteSelQuestKey = '';
    return [];
  }
  if (ui.noteSelQuestKey !== qKey) {
    ui.noteSel = [];
    ui.noteSelQuestKey = qKey;
    ui.noteActionKind = '';
    return [];
  }
  const byKey = new Map(item.notes.map((n) => [n.key, n]));
  const nextSel = [];
  for (const sel of ui.noteSel) {
    const live = byKey.get(sel.noteKey);
    if (!live) continue;
    nextSel.push({
      uid: `${qKey}:${live.key}`,
      questKey: qKey,
      noteKey: live.key,
      tag: live.tag,
      status: live.status,
    });
    if (nextSel.length >= MAX_NOTE_SELECTION) break;
  }
  ui.noteSel = nextSel;
  return nextSel;
}

async function handleNoteAppendAction() {
  if (!ui.noteSel.length) return;
  const kind = ui.noteActionKind || defaultNoteActionKind(ui.noteSel);
  const sentence = buildNoteActionText(kind, ui.noteSel.map((n) => n.tag));
  if (!sentence) return;
  if (ui.insertedPiece) {
    host.undoAppend(ui.insertedPiece);
    ui.insertedPiece = '';
  }
  const res = await host.appendInput(sentence);
  if (res.mode === 'appended') {
    ui.insertedPiece = res.insertedPiece;
    toast('已追加到输入框末尾（未自动发送）', 'ok');
  } else if (res.mode === 'clipboard') {
    ui.insertedPiece = '';
    toast('当前输入框不可直接写入，已复制到剪贴板', 'ok');
  } else {
    ui.insertedPiece = '';
    toast('未能写入输入框或剪贴板，请手动复制', 'err');
  }
}

async function handleNoteCopyAction() {
  if (!ui.noteSel.length) return;
  const kind = ui.noteActionKind || defaultNoteActionKind(ui.noteSel);
  const sentence = buildNoteActionText(kind, ui.noteSel.map((n) => n.tag));
  if (!sentence) return;
  const copied = (await host.copyToClipboard?.(sentence)) || (await copyTextToClipboard(sentence));
  if (copied) {
    toast('已复制到剪贴板', 'ok');
  } else {
    toast('复制失败，请手动选中预览句式复制', 'err');
  }
}

function rememberViewedClueQuest(item) {
  if (!item || !(item.noteCount > 0)) return;
  const qKey = questKeyOf(item);
  const nKey = String(item.notesKey || item.stableNoteId || item.id || '').trim();
  if (!qKey && !nKey) return;
  ui.lastViewedClueQuest = { questKey: qKey, notesKey: nKey };
}

function pickNextSelectedQuestKey(list, removedKey) {
  if (!Array.isArray(list) || !list.length) return '';
  const idx = list.findIndex((it) => questKeyOf(it) === removedKey);
  if (idx < 0) return '';
  const nextItem = list[idx + 1] || list[idx - 1] || null;
  return nextItem ? questKeyOf(nextItem) : '';
}

function clearRemovedQuestSelection(item, removedKey, siblingItems) {
  ui.confirmIgnoreQuest = '';
  ui.confirmDeleteNote = '';
  if (removedKey) {
    delete ui.questSubTab[removedKey];
  }
  if (ui.noteSelQuestKey === removedKey) {
    ui.noteSel = [];
    ui.noteSelQuestKey = '';
    ui.noteActionKind = '';
  }
  if (ui.selectedQuestKey === removedKey) {
    ui.selectedQuestKey = pickNextSelectedQuestKey(siblingItems, removedKey);
  }
  if (ui.mobileExpandedQuestKey === removedKey) {
    ui.mobileExpandedQuestKey = '';
  }
  const nKey = String(item?.notesKey || item?.stableNoteId || item?.id || '').trim();
  if (
    ui.lastViewedClueQuest
    && (
      (removedKey && ui.lastViewedClueQuest.questKey === removedKey)
      || (nKey && ui.lastViewedClueQuest.notesKey === nKey)
    )
  ) {
    ui.lastViewedClueQuest = null;
  }
}

function executeIgnoreQuest(item, siblingItems = null) {
  const removedKey = questKeyOf(item);
  return run(
    '已忽略',
    (s) => ignoreQuest(s, item.id, item.title, { eventHooks: currentEventHooks() }),
    {
      redraw: false,
      after: () => {
        clearRemovedQuestSelection(item, removedKey, siblingItems);
      },
    },
  );
}

function executeAbandonQuest(item, siblingItems = null) {
  if (!item || item.isEventChain) return Promise.resolve();
  const removedKey = questKeyOf(item);
  return run(
    '已放弃委托',
    (s) => abandonQuest(s, item.id, item.title, {
      formalTaskName: item.formalTaskName || '',
      eventHooks: currentEventHooks(),
    }),
    {
      redraw: false,
      after: () => {
        clearRemovedQuestSelection(item, removedKey, siblingItems);
      },
    },
  );
}

function executeHideEventChain(item, siblingItems = null) {
  if (!item || !item.isEventChain) return;
  const removedKey = questKeyOf(item);
  const chatId = host.readChatId?.() || '';
  const res = hideEventChain(host.readStorage, host.writeStorage, chatId, item);
  clearRemovedQuestSelection(item, removedKey, siblingItems);
  const shown = item.displayTitle || item.title || '事件链';
  toast(res.changed ? `已从手记隐藏「${shown}」，可在列表底部恢复` : `「${shown}」已处于隐藏状态`, 'ok');
  render({ resetScroll: false });
  app?.onUnreadSync?.();
}

function executeUnhideEventChain(item) {
  if (!item) return;
  const chatId = host.readChatId?.() || '';
  const res = unhideEventChain(host.readStorage, host.writeStorage, chatId, item);
  ui.confirmIgnoreQuest = '';
  if (!res.keys.length) ui.hiddenChainsExpanded = false;
  const restoredKey = questKeyOf(item);
  if (restoredKey) {
    ui.questCategory = '全部';
    ui.selectedQuestKey = restoredKey;
  }
  const shown = item.displayTitle || item.title || '事件链';
  toast(`已恢复显示「${shown}」`, 'ok');
  render({ resetScroll: false });
  app?.onUnreadSync?.();
}

function executeClearHiddenChains(hiddenList = []) {
  const chatId = host.readChatId?.() || '';
  clearHiddenChains(host.writeStorage, chatId);
  ui.confirmIgnoreQuest = '';
  ui.hiddenChainsExpanded = false;
  if (Array.isArray(hiddenList) && hiddenList.length) {
    ui.questCategory = '全部';
    if (!ui.selectedQuestKey) {
      ui.selectedQuestKey = questKeyOf(hiddenList[0]);
    }
  }
  toast('已恢复全部已隐藏事件链', 'ok');
  render({ resetScroll: false });
  app?.onUnreadSync?.();
}

/** 渲染列表底部的低调折叠入口：仅在当前存在活跃的已隐藏事件链时显示，随时一键拉回。 */
function renderHiddenChainsDrawer(hiddenList = []) {
  if (!Array.isArray(hiddenList) || hiddenList.length === 0) {
    ui.hiddenChainsExpanded = false;
    return null;
  }
  const open = Boolean(ui.hiddenChainsExpanded);
  const box = el('div', 'qh-hidden-chains' + (open ? ' is-open' : ''));
  box.append(
    el(
      'button',
      'qh-hidden-chains-toggle',
      [
        el('span', 'qh-hidden-chains-label', `已隐藏事件链 (${hiddenList.length})`),
        el('span', 'qh-hidden-chains-arrow', open ? '▾' : '▸', { 'aria-hidden': 'true' }),
      ],
      {
        type: 'button',
        'aria-expanded': open ? 'true' : 'false',
        title: open ? '收起已隐藏事件链' : '展开并恢复已隐藏的事件链',
      },
      {
        click: () => {
          ui.hiddenChainsExpanded = !ui.hiddenChainsExpanded;
          render({ resetScroll: false });
        },
      },
    ),
  );
  if (open) {
    const body = el('div', 'qh-hidden-chains-body');
    const headRow = el('div', 'qh-hidden-chains-meta', [
      el('span', 'qh-hidden-chains-hint', '仅从手记隐藏，不影响原事件链变量'),
      hiddenList.length > 1
        ? el(
            'button',
            'qh-hidden-chains-restore-all',
            '全部恢复',
            { type: 'button', title: '恢复显示全部已隐藏事件链' },
            { click: () => executeClearHiddenChains(hiddenList) },
          )
        : null,
    ]);
    body.append(headRow);
    const ul = el('div', 'qh-hidden-chains-list');
    hiddenList.forEach((item) => {
      const subText = item.eventStage || item.location || item.category || '';
      ul.append(
        el('div', 'qh-hidden-chains-row', [
          el('div', 'qh-hidden-chains-info', [
            el('span', 'qh-hidden-chains-title', item.displayTitle || item.title),
            subText ? el('span', 'qh-hidden-chains-sub', subText) : null,
          ]),
          el(
            'button',
            'qh-btn qh-btn--xs qh-btn--paper qh-hidden-chains-restore-btn',
            '恢复显示',
            { type: 'button', title: '将该事件链恢复显示到委托列表' },
            { click: () => executeUnhideEventChain(item) },
          ),
        ]),
      );
    });
    body.append(ul);
    box.append(body);
  }
  return box;
}

/** 渲染未接取任务卡片右上角快捷操作（锁定 + 两步确认忽略，PC 左页与手机列表共用）。 */
function renderCardQuickActions(item, key, siblingItems = null) {
  const confirmToken = `card:${key}`;
  if (ui.confirmIgnoreQuest === confirmToken) {
    return el('div', 'qh-index-quick is-confirming', [
      el(
        'button',
        'qh-trait-btn is-confirm qh-ignore-confirm-btn',
        '确认忽略',
        { type: 'button', title: '确认忽略并移出当前委托板' },
        {
          click: (ev) => {
            ev.stopPropagation();
            void executeIgnoreQuest(item, siblingItems);
          },
        },
      ),
      el(
        'button',
        'qh-trait-btn is-cancel qh-ignore-cancel-btn',
        '取消',
        { type: 'button', title: '取消忽略' },
        {
          click: (ev) => {
            ev.stopPropagation();
            ui.confirmIgnoreQuest = '';
            render();
          },
        },
      ),
    ]);
  }
  return el('div', 'qh-index-quick', [
    el(
      'button',
      'qh-icon-mini' + (item.intent ? ' is-on' : ''),
      item.intent ? '★' : '☆',
      {
        type: 'button',
        title: item.intent ? '取消锁定' : '锁定委托（防换区或重扫清除；限时委托到期仍会清除）',
        'aria-label': item.intent ? '取消锁定' : '锁定委托',
      },
      {
        click: (ev) => {
          ev.stopPropagation();
          ui.confirmIgnoreQuest = '';
          void run(
            item.intent ? '已取消锁定' : '已锁定任务',
            (s) => toggleQuestIntent(s, item.id, item.title),
            { redraw: false },
          );
        },
      },
    ),
    el(
      'button',
      'qh-icon-mini is-danger',
      '✕',
      { type: 'button', title: '忽略该委托（需二次确认）', 'aria-label': '忽略该委托' },
      {
        click: (ev) => {
          ev.stopPropagation();
          ui.confirmIgnoreQuest = confirmToken;
          render();
        },
      },
    ),
  ]);
}

/** 按优先级筛选任务卡片左上角标签（最多 5 枚；已接取「进行中」已挪至右上角专属角标，笔记优先级高于已锁定 ★ 防截断未读红点）。 */
function buildCardPriorityBadges(item, catCls, unreadNoteCnt = 0, { onOpenNotes = null } = {}) {
  const badges = [el('span', `qh-qbadge qh-qbadge--cat ${catCls}`, item.category)];
  if (item.isEventChain) badges.push(el('span', 'qh-qbadge qh-qbadge--chain', '事件链'));
  if (item.rank && item.rank !== '事件链') {
    badges.push(el('span', 'qh-qbadge qh-qbadge--rank', formatQuestRankLabel(item.rank)));
  }
  if (item.progress) badges.push(el('span', 'qh-qbadge qh-qbadge--progress', '变动'));
  const dlInfo = formatQuestDeadline(item);
  if (dlInfo) badges.push(el('span', `qh-qbadge qh-qbadge--deadline is-${dlInfo.urgency}`, dlInfo.badgeText));
  if (item.noteCount > 0) {
    const noteChildren = [
      `笔记 ${item.noteCount}`,
      unreadNoteCnt > 0 ? el('span', 'qh-note-unread-dot', null, { 'aria-label': '未读笔记' }) : null,
    ];
    if (typeof onOpenNotes === 'function') {
      badges.push(
        el(
          'button',
          'qh-qbadge qh-qbadge--notes is-clickable',
          noteChildren,
          { type: 'button', title: '点击直接打开本任务的行动笔记' },
          {
            click: (ev) => {
              ev.stopPropagation();
              onOpenNotes(item);
            },
          },
        ),
      );
    } else {
      badges.push(el('span', 'qh-qbadge qh-qbadge--notes', noteChildren));
    }
  }
  if (item.intent && !item.accepted) badges.push(el('span', 'qh-qbadge qh-qbadge--intent', '★'));
  return badges.slice(0, 5);
}

/** 渲染选中任务的完整卷宗内容（PC 右页与手机独立二级详情页共用）。 */
function renderQuestDossier(item, { inPocket = false, compact = false, stickyBar = null, siblingItems = null, onSubTabChange = null, onBackToList = null } = {}) {
  const catCls = questCatClass(item.category);
  const diaryIdx = typeof item.diaryIndex === 'number' ? item.diaryIndex : -1;
  const qKey = questKeyOf(item);
  const notesList = Array.isArray(item.notes) ? item.notes : [];
  const hasNotes = notesList.length > 0;
  const notesKey = item.notesKey || item.stableNoteId || item.id || '';
  const seenSnapshot = ensureNotesSeenSnapshot();
  const unreadNotesCount = hasNotes ? countUnreadNotes(seenSnapshot, notesKey, notesList) : 0;
  const allowNotesSubView = hasNotes || !compact;
  const activeSubTab = allowNotesSubView && ui.questSubTab[qKey] === 'notes' ? 'notes' : 'detail';

  const dossier = el(
    'article',
    `qh-dossier ${catCls}${item.accepted ? ' is-accepted' : ''}${item.intent && !item.accepted ? ' is-intent' : ''}${item.staleRegion ? ' is-stale' : ''}${inPocket ? ' is-pocket-body' : ''}`,
  );

  // 详情内容容器（拆分上方独立正文滚区 + 底部恒定吸底操作栏，不随上下文长度漂移）
  const detailPane = el('div', 'qh-dossier-pane qh-dossier-pane--detail');
  const detailScroll = el('div', 'qh-dossier-detail-scroll');
  const detailFooter = el('div', 'qh-dossier-footer');

  // 顶部徽章与地点/时限纸条
  const badges = el('div', 'qh-quest-badges', [
    el('span', `qh-qbadge qh-qbadge--cat ${catCls}`, item.category),
    item.isEventChain ? el('span', 'qh-qbadge qh-qbadge--chain', '事件链') : null,
    item.rank && item.rank !== '事件链'
      ? el('span', 'qh-qbadge qh-qbadge--rank', formatQuestRankLabel(item.rank, { spaced: true }))
      : null,
    el('span', 'qh-qbadge qh-qbadge--way', item.way || '委托接取'),
  ]);
  if (item.fromFormalOnly && !item.isEventChain) badges.append(el('span', 'qh-qbadge qh-qbadge--sync', '剧情同步'));
  if (item.accepted) badges.append(el('span', 'qh-qbadge qh-qbadge--accepted', '进行中'));
  if (item.progress) badges.append(el('span', 'qh-qbadge qh-qbadge--progress', '局势变动'));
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

  // 右上角固定尺寸回形针「行动笔记」入口按钮（PC 空态显示「暂无线索」；手机无笔记时自动隐藏）
  let notesEntryBtn = null;
  if (allowNotesSubView) {
    const previewItems = hasNotes
      ? notesList.slice(0, 2).map((n) => {
          const isDone = n.status === '已核实' || n.status === '已准备';
          return el('li', null, [
            el('span', 'qh-mini-box' + (isDone ? ' is-checked' : ''), isDone ? '✓' : '', { 'aria-hidden': 'true' }),
            el('span', 'qh-stack-line-txt', n.tag || n.content || '行动线索'),
          ]);
        })
      : [el('li', 'qh-stack-empty-txt', '暂无线索')];

    notesEntryBtn = el(
      'button',
      'qh-notes-stack-btn' + (hasNotes ? '' : ' is-empty'),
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
          el('div', 'qh-stack-cta', hasNotes ? '点击展开平铺 ▸' : '展开查看 ▸'),
        ]),
      ],
      {
        type: 'button',
        'data-dossier-tab': 'notes',
        title: hasNotes ? `查看本任务的 ${item.noteCount} 条行动笔记` : '当前暂无线索，点击可查看行动笔记页',
      },
    );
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

  // 最新进展条
  if (item.progress) {
    const progMeta = item.isEventChain
      ? '同步自事件链'
      : (item.accepted ? '同步自任务面板' : item.updatedDay);
    detailScroll.append(
      el('div', 'qh-quest-progress', [
        el('div', 'qh-quest-progress-head', [
          el('span', 'qh-quest-progress-label', '最新进展'),
          progMeta ? el('span', 'qh-quest-progress-day', progMeta) : null,
        ]),
        el('div', 'qh-quest-progress-text', item.progress),
      ]),
    );
  }

  // 切入指引纸条
  if (item.guide) {
    detailScroll.append(
      el('div', 'qh-quest-guide', [
        el('span', 'qh-quest-guide-label', item.guideLabel || '切入指引'),
        el('span', 'qh-quest-guide-text', item.guide),
      ]),
    );
  }

  // 预期收益印章勾选区（剧情 6 栏启用专属圆满奖励横幅 + 固定 5 列信封）
  const rewardBox = renderQuestRewardsBox(item, {
    rewardDisplayMode: ui.rewardDisplayMode,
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
    const baseAcceptedText = item.fromFormalOnly
      ? '✓ 来自原版任务列表，进度自动同步'
      : '✓ 已接取并追踪中 · 进展同步自任务面板，收益随推进分批兑现';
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
                app.close({ focusInputBox: true });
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
              { type: 'button', title: '锁定后不会被换区或重扫刷掉；若为限时委托，到期仍会自动清除' },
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
        backDetailBtn,
      ]
    : [
        backDetailBtn,
        el('span', 'qh-notes-board-count', `行动笔记（${item.noteCount || 0}）`),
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

  notesEntryBtn?.addEventListener('click', () => {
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

/** 渲染「委托板」视图（PC 双页手记 / Mobile 随身便签本）。 */
function renderBoardView(state, qb, { regionDisplay, compact }) {
  // 处理来自外部悬浮导航条/线索气泡的直达定位请求
  if (ui.pendingOpenTarget) {
    const target = ui.pendingOpenTarget;
    ui.pendingOpenTarget = null;
    const tQKey = String(target.questKey || '').trim();
    const tNKey = String(target.notesKey || '').trim();
    let matched = null;
    if (tQKey) {
      matched = qb.items.find((it) => questKeyOf(it) === tQKey) || null;
    }
    if (!matched && tNKey) {
      matched = qb.items.find(
        (it) => (it.notesKey && it.notesKey === tNKey) || (it.stableNoteId && it.stableNoteId === tNKey),
      ) || null;
    }
    if (!matched && target.subTab === 'notes') {
      matched = qb.items.find((it) => it.noteCount > 0) || null;
    }
    if (matched) {
      const mKey = questKeyOf(matched);
      ui.questCategory = '全部';
      ui.selectedQuestKey = mKey;
      ui.mobileExpandedQuestKey = compact ? mKey : '';
      if (target.subTab === 'notes' && matched.noteCount > 0) {
        ui.questSubTab[mKey] = 'notes';
      } else if (target.subTab === 'detail') {
        ui.questSubTab[mKey] = 'detail';
      }
    }
  }

  const activeCategory = ['全部', '剧情任务', '本地主线', '支线任务'].includes(ui.questCategory)
    ? ui.questCategory
    : '全部';
  const filtered = activeCategory === '全部'
    ? qb.items
    : qb.items.filter((it) => it.category === activeCategory);

  // 校验选中项
  let selectedItem = filtered.find((it) => questKeyOf(it) === ui.selectedQuestKey) || null;
  if (!selectedItem && filtered.length > 0) {
    selectedItem = filtered[0];
    ui.selectedQuestKey = questKeyOf(selectedItem);
  }
  if (compact) {
    if (ui.mobileExpandedQuestKey === '__none__') {
      ui.mobileExpandedQuestKey = '';
    }
    if (ui.mobileExpandedQuestKey && !filtered.some((it) => questKeyOf(it) === ui.mobileExpandedQuestKey)) {
      ui.mobileExpandedQuestKey = '';
    }
  }

  const regionBlock = buildFocusAndRescanControls(state, qb, regionDisplay);
  const notices = [];
  if (qb.rescanInFlight) {
    notices.push(
      renderNoteCallout('地区情报重扫正在随当前 AI 回复生成中，请等待本轮回复结束查看更新后的本地情报。'),
    );
  } else if (qb.rescanPending) {
    notices.push(
      renderNoteCallout(
        qb.rescanPendingWildExplore
          ? '野外区域机遇探索已预约（免费）：下一回合将生成当前野外区域的无雇主机遇与线索，已接取与已锁定委托原样保留（发送下一条消息前可点击上方「取消探索预约」撤销）。'
          : '地区情报重扫已预约：下一回合将刷新所有未接取且未锁定的委托（含未接取剧情任务），已接取与已锁定委托原样保留（发送下一条消息前可点击上方「取消预约重扫」撤销）。',
      ),
    );
  } else if (qb.wildFrozen) {
    notices.push(
      renderNoteCallout(
        `当前位于野外冒险区「${qb.regionName}」，已暂留「${qb.boardRegionName}」情报板；抵达城镇/营地后自动刷新，或可点击「探索本区机遇（免费）」获取本地机遇。`,
      ),
    );
  } else if (qb.isWildRegion && !qb.boardRegionName && !qb.boardRegionKey) {
    notices.push(
      renderNoteCallout(
        `当前位于野外冒险区「${qb.regionName}」，抵达城镇/营地后自动建立情报板，或可点击「探索本区机遇（免费）」获取本地机遇。`,
      ),
    );
  } else if (qb.regionChanged && qb.isIsolatedLoc) {
    notices.push(
      renderNoteCallout(
        `当前身处隔绝环境，暂缓自动同步「${qb.regionName}」情报，回到常规区域后自动刷新。`,
      ),
    );
  } else if (qb.regionChanged) {
    notices.push(
      renderNoteCallout(
        `已进入新区域「${qb.regionName}」（板上仍为「${qb.boardRegionName}」旧情报），下一回合将自动同步本地区任务。`,
        'warn',
      ),
    );
  }

  const filterBar = el('div', 'qh-quest-filter');
  const catOptions = [
    { value: '全部', text: `全部 ${qb.counts.total}` },
    { value: '剧情任务', text: `剧情 ${qb.counts.story}` },
    { value: '本地主线', text: `主线 ${qb.counts.local}` },
    { value: '支线任务', text: `支线 ${qb.counts.side}` },
  ];
  catOptions.forEach((opt) => {
    filterBar.append(
      el(
        'button',
        'qh-quest-pill' + (activeCategory === opt.value ? ' is-active' : ''),
        opt.text,
        { type: 'button' },
        {
          click: () => {
            ui.questCategory = opt.value;
            ui.confirmDeleteTrait = '';
            ui.confirmIgnoreQuest = '';
            render();
          },
        },
      ),
    );
  });

  const receiptsNode = renderReceiptsStrip(qb.receipts, {
    mysteryRewards: ui.rewardDisplayMode === REWARD_DISPLAY_MODES.MYSTERY,
    onDismiss: (receiptId) => run(
      '已收起结案回执',
      (s) => {
        const liveChat = chatArray();
        return dismissReceipt(s, receiptId, { chat: liveChat, chatCount: effectiveChatCount(liveChat) ?? 0 });
      },
      { redraw: false },
    ),
    onJumpDiary: (diaryIdx) => jumpToDiary(diaryIdx),
  });

  const rescanTip = qb.nullCore
    ? '也可以点击上方按钮每日免费重扫 1 次。'
    : `也可以点击上方按钮消耗 ${qb.rescanFp} FP 主动重扫。`;

  const buildEmptyQuestNote = () => {
    const emptyTitle = qb.counts.total > 0
      ? '该分类暂无委托'
      : (qb.isWildRegion
        ? (qb.rescanPendingWildExplore ? '已预约探索本区机遇' : '暂未探索本区机遇')
        : '暂无地区委托');
    const emptyDesc = qb.counts.total > 0
      ? '当前筛选分类下没有任务情报，可切回「全部」查看其余委托。'
      : (qb.isWildRegion
        ? (qb.rescanPendingWildExplore
          ? '推进下一回合后，将按当前野外生态为你探索 2~3 条非公开机遇（免费）。'
          : (qb.wildFreeExplore
            ? '当前位于野外冒险区，默认暂缓自动建板；抵达城镇/营地后自动建立情报板，或点击上方「探索本区机遇（免费）」立即探索本地机遇。'
            : `当前位于野外冒险区，默认暂缓自动补板；抵达城镇/营地后自动刷新，${rescanTip}`))
        : `推进下一回合后，手记会根据当前位置与剧情自动收录剧情任务、本地主线与支线委托；${rescanTip}`);
    return el('div', 'qh-parchment-empty', [
      el('div', 'qh-parchment-empty-seal', '委'),
      el('div', 'qh-parchment-empty-title', emptyTitle),
      el('p', 'qh-parchment-empty-desc', emptyDesc),
    ]);
  };

  const seenSnapshot = ensureNotesSeenSnapshot();
  const buildStickyBarForItem = (activeItem) => {
    const activeHasNotes = Boolean(activeItem && Array.isArray(activeItem.notes) && activeItem.notes.length > 0);
    const activeQKey = activeItem ? questKeyOf(activeItem) : '';
    const activeSubTab = activeHasNotes && ui.questSubTab[activeQKey] === 'notes' ? 'notes' : 'detail';
    const selList = activeHasNotes ? syncNoteSelectionForItem(activeItem) : [];
    const stickyBar = renderNotesStickyBar({
      compact,
      visible: activeHasNotes && activeSubTab === 'notes',
      selectedNotes: selList,
      actionKind: ui.noteActionKind || defaultNoteActionKind(selList),
      onSelectAction: (kind) => {
        ui.noteActionKind = kind;
        stickyBar._sync(ui.noteSel, kind, true);
      },
      onAppend: () => { void handleNoteAppendAction(); },
      onCopy: () => { void handleNoteCopyAction(); },
      onClear: () => {
        ui.noteSel = [];
        ui.noteActionKind = '';
        if (root) {
          root.querySelectorAll('.qh-note-row.is-selected').forEach((node) => {
            node.classList.remove('is-selected');
            node.setAttribute('aria-checked', 'false');
            const chk = node.querySelector('.qh-note-check');
            if (chk) chk.textContent = '';
          });
        }
        stickyBar._sync([], 'verify', true);
      },
    });
    return stickyBar;
  };

  // Mobile 随身便签本布局：一级列表页 ⇄ 独立二级详情页（进入行动笔记时自动隐藏外层返回栏，杜绝双返回按钮堆叠）
  if (compact) {
    const mobileDetailItem = ui.mobileExpandedQuestKey
      ? filtered.find((it) => questKeyOf(it) === ui.mobileExpandedQuestKey) || null
      : null;

    if (mobileDetailItem) {
      const mobileStickyBar = buildStickyBarForItem(mobileDetailItem);
      const mobileQKey = questKeyOf(mobileDetailItem);
      const mobileInNotes = mobileDetailItem.noteCount > 0 && ui.questSubTab[mobileQKey] === 'notes';
      const rightAction = mobileDetailItem.accepted || mobileDetailItem.fromFormalOnly
        ? el('span', 'qh-accepted-pill', '进行中')
        : el(
            'button',
            'qh-btn qh-btn--sm qh-btn--paper' + (mobileDetailItem.intent ? ' is-intent-on' : ''),
            mobileDetailItem.intent ? '★ 已锁定' : '☆ 锁定',
            { type: 'button', title: '锁定后不会被换区或重扫刷掉；若为限时委托，到期仍会自动清除' },
            {
              click: () => run(
                mobileDetailItem.intent ? '已取消锁定' : '已锁定任务',
                (s) => toggleQuestIntent(s, mobileDetailItem.id, mobileDetailItem.title),
                { redraw: false },
              ),
            },
          );
      const detailBar = el('div', 'qh-mobile-detail-bar', [
        el(
          'button',
          'qh-mobile-back-btn',
          '← 返回委托列表',
          { type: 'button' },
          {
            click: () => {
              ui.mobileExpandedQuestKey = '';
              ui.questSubTab[mobileQKey] = 'detail';
              ui.confirmDeleteNote = '';
              ui.confirmIgnoreQuest = '';
              render({ resetScroll: true });
            },
          },
        ),
        rightAction,
      ]);
      detailBar.hidden = mobileInNotes;
      const detailScroll = el('div', 'qh-mobile-scroll qh-mobile-detail-scroll' + (mobileInNotes ? ' is-notes-mode' : ''));
      const exitMobileDetail = () => {
        ui.mobileExpandedQuestKey = '';
        ui.questSubTab[mobileQKey] = 'detail';
        ui.confirmDeleteNote = '';
        ui.confirmIgnoreQuest = '';
        render({ resetScroll: true });
      };
      detailScroll.append(
        renderQuestDossier(mobileDetailItem, {
          inPocket: false,
          compact: true,
          stickyBar: mobileStickyBar,
          siblingItems: filtered,
          onBackToList: exitMobileDetail,
          onSubTabChange: (nextTab) => {
            const isNotes = nextTab === 'notes';
            detailBar.hidden = isNotes;
            detailScroll.classList.toggle('is-notes-mode', isNotes);
          },
        }),
      );
      return el('div', 'qh-mobile-detail-page', [
        detailBar,
        detailScroll,
        mobileStickyBar,
      ]);
    }

    const mobileList = el('div', 'qh-pocket-list');
    if (filtered.length === 0) {
      mobileList.append(buildEmptyQuestNote());
    } else {
      filtered.forEach((item) => {
        const key = questKeyOf(item);
        const catCls = questCatClass(item.category);
        const notesKey = item.notesKey || item.stableNoteId || item.id || '';
        const unreadNoteCnt = item.noteCount > 0 ? countUnreadNotes(seenSnapshot, notesKey, item.notes) : 0;
        const card = el(
          'div',
          `qh-pocket-card ${catCls}${item.accepted ? ' is-accepted' : ''}${item.intent && !item.accepted ? ' is-intent' : ''}`,
        );

        const rightOps = item.accepted || item.fromFormalOnly
          ? el('span', 'qh-accepted-pill', '进行中')
          : renderCardQuickActions(item, key, filtered);

        const headerBtn = el(
          'div',
          'qh-pocket-card-head',
          [
            el('div', 'qh-pocket-head-top', [
              el('div', 'qh-index-tags', buildCardPriorityBadges(item, catCls, unreadNoteCnt, {
                onOpenNotes: () => {
                  rememberViewedClueQuest(item);
                  ui.mobileExpandedQuestKey = key;
                  ui.selectedQuestKey = key;
                  ui.questSubTab[key] = 'notes';
                  ui.confirmDeleteNote = '';
                  ui.confirmIgnoreQuest = '';
                  render({ resetScroll: true });
                },
              })),
              rightOps,
            ]),
            el('h3', 'qh-quest-title', item.displayTitle || item.title),
            (item.summary || item.location)
              ? el('div', 'qh-pocket-preview', item.summary || item.location)
              : null,
          ],
          { role: 'button', tabindex: '0' },
          {
            click: () => {
              rememberViewedClueQuest(item);
              ui.mobileExpandedQuestKey = key;
              ui.selectedQuestKey = key;
              ui.questSubTab[key] = 'detail';
              ui.confirmDeleteNote = '';
              ui.confirmIgnoreQuest = '';
              render({ resetScroll: true });
            },
            keydown: (ev) => {
              if (ev.target && typeof ev.target.closest === 'function' && ev.target.closest('button')) return;
              if (ev.key === 'Enter' || ev.key === ' ') {
                ev.preventDefault();
                rememberViewedClueQuest(item);
                ui.mobileExpandedQuestKey = key;
                ui.selectedQuestKey = key;
                ui.questSubTab[key] = 'detail';
                ui.confirmDeleteNote = '';
                ui.confirmIgnoreQuest = '';
                render({ resetScroll: true });
              }
            },
          },
        );

        card.append(headerBtn);
        mobileList.append(card);
      });
    }

    const hiddenChainsNode = renderHiddenChainsDrawer(qb.hiddenEventChains);

    return el('div', 'qh-mobile-scroll qh-pocket-board', [
      regionBlock,
      ...notices,
      filterBar,
      receiptsNode,
      mobileList,
      hiddenChainsNode,
    ]);
  }

  // PC 双页手记布局：左页目录 + 右页卷宗（切任务时原地切换左卡高亮并仅更新右页，避免整页推倒重绘与合成层异常）
  const rightPage = el('section', 'qh-page-sheet qh-page-right');
  const mountRightPage = (targetItem, { resetScroll = false } = {}) => {
    const targetQKey = targetItem ? questKeyOf(targetItem) : '';
    const inNotes = Boolean(targetItem && ui.questSubTab[targetQKey] === 'notes');
    rightPage.className = 'qh-page-sheet qh-page-right'
      + (targetItem ? ' has-dossier' : '')
      + (inNotes ? ' is-notes-mode' : '');
    rightPage.innerHTML = '';
    const stickyBar = buildStickyBarForItem(targetItem);
    const contentNode = targetItem
      ? renderQuestDossier(targetItem, {
          inPocket: false,
          compact: false,
          stickyBar,
          siblingItems: filtered,
          onSubTabChange: (nextTab) => {
            rightPage.classList.toggle('is-notes-mode', nextTab === 'notes');
          },
        })
      : el('div', 'qh-parchment-empty qh-dossier-empty', [
          el('div', 'qh-parchment-empty-seal', '卷'),
          el('div', 'qh-parchment-empty-title', '右侧卷宗待展阅'),
          el('p', 'qh-parchment-empty-desc', '在左页点选任意一条委托情报，这里将展开完整线索、预期收益印章与行动操作。'),
        ]);
    // 底部固定行动笔记操作栏直接挂在 .qh-page-right 节点下，避免卡片 overflow:hidden 截断
    rightPage.append(contentNode, stickyBar);
    if (resetScroll) {
      rightPage.scrollTop = 0;
      const detailScrollEl = rightPage.querySelector('.qh-dossier-detail-scroll');
      if (detailScrollEl) detailScrollEl.scrollTop = 0;
      const notesScrollEl = rightPage.querySelector('.qh-notes-scroll');
      if (notesScrollEl) notesScrollEl.scrollTop = 0;
    }
  };

  const indexList = el('div', 'qh-quest-index');
  const rowEntries = [];
  const selectPcQuest = (targetItem) => {
    const nextKey = questKeyOf(targetItem);
    if (!nextKey) return;
    rememberViewedClueQuest(targetItem);
    const hadCardConfirm = ui.confirmIgnoreQuest.startsWith('card:');
    if (ui.selectedQuestKey === nextKey && !hadCardConfirm) return;
    cancelOpen();
    ui.selectedQuestKey = nextKey;
    ui.confirmDeleteNote = '';
    ui.confirmIgnoreQuest = '';
    if (hadCardConfirm) {
      render({ resetScroll: false });
      return;
    }
    for (const entry of rowEntries) {
      const active = entry.key === nextKey;
      entry.row.classList.toggle('is-selected', active);
      entry.row.setAttribute('aria-current', active ? 'true' : 'false');
    }
    mountRightPage(targetItem, { resetScroll: true });
  };

  const openPcQuestNotes = (targetItem) => {
    const nextKey = questKeyOf(targetItem);
    if (!nextKey) return;
    rememberViewedClueQuest(targetItem);
    const hadCardConfirm = ui.confirmIgnoreQuest.startsWith('card:');
    ui.questSubTab[nextKey] = 'notes';
    ui.confirmDeleteNote = '';
    ui.confirmIgnoreQuest = '';
    if (hadCardConfirm) {
      ui.selectedQuestKey = nextKey;
      render({ resetScroll: false });
      return;
    }
    if (ui.selectedQuestKey === nextKey) {
      cancelOpen();
      mountRightPage(targetItem, { resetScroll: true });
      return;
    }
    selectPcQuest(targetItem);
  };

  if (filtered.length === 0) {
    indexList.append(buildEmptyQuestNote());
  } else {
    filtered.forEach((item) => {
      const key = questKeyOf(item);
      const catCls = questCatClass(item.category);
      const isSelected = selectedItem && questKeyOf(selectedItem) === key;
      const notesKey = item.notesKey || item.stableNoteId || item.id || '';
      const unreadNoteCnt = item.noteCount > 0 ? countUnreadNotes(seenSnapshot, notesKey, item.notes) : 0;
      const row = el(
        'div',
        `qh-index-item ${catCls}${isSelected ? ' is-selected' : ''}${item.accepted ? ' is-accepted' : ''}${item.intent && !item.accepted ? ' is-intent' : ''}${item.staleRegion ? ' is-stale' : ''}`,
        null,
        {
          role: 'button',
          tabindex: '0',
          'aria-current': isSelected ? 'true' : 'false',
        },
        {
          click: () => selectPcQuest(item),
          keydown: (ev) => {
            if (ev.target && typeof ev.target.closest === 'function' && ev.target.closest('button')) return;
            if (ev.key === 'Enter' || ev.key === ' ') {
              ev.preventDefault();
              selectPcQuest(item);
            }
          },
        },
      );
      rowEntries.push({ key, row });

      const rowTop = el('div', 'qh-index-top', [
        el('div', 'qh-index-tags', buildCardPriorityBadges(item, catCls, unreadNoteCnt, {
          onOpenNotes: () => openPcQuestNotes(item),
        })),
      ]);

      // 已接取任务不显示 ☆ / ✕，改显示高辨识度青金「进行中」角标；未接取保留快捷锁定与两步确认忽略按钮
      if (item.accepted || item.fromFormalOnly) {
        rowTop.append(el('span', 'qh-accepted-pill', '进行中'));
      } else {
        rowTop.append(renderCardQuickActions(item, key, filtered));
      }

      row.append(rowTop);
      row.append(el('div', 'qh-index-title', item.displayTitle || item.title));
      const subParts = [];
      if (item.location) subParts.push(item.location);
      const idxDlInfo = formatQuestDeadline(item);
      if (idxDlInfo) subParts.push(idxDlInfo.slipText);
      const preview = item.progress || item.summary || subParts.join(' · ');
      if (preview) {
        row.append(el('div', 'qh-index-preview', preview));
      }
      indexList.append(row);
    });
  }

  const hiddenChainsNode = renderHiddenChainsDrawer(qb.hiddenEventChains);

  const leftPage = el('section', 'qh-page-sheet qh-page-left', [
    regionBlock,
    ...notices,
    filterBar,
    receiptsNode,
    indexList,
    hiddenChainsNode,
  ]);

  mountRightPage(selectedItem, { resetScroll: false });

  return el('div', 'qh-spread qh-spread--board', [
    leftPage,
    el('div', 'qh-spine-crease', null, { 'aria-hidden': 'true' }),
    rightPage,
  ]);
}

// ---------------------------------------------------------------------------
// 嵌入式设置页（书页内双页 / 手机叠排）与版本/世界书状态同步
// ---------------------------------------------------------------------------

function consumePersistNotice() {
  try {
    const raw = host.readStorage(PERSIST_NOTICE_KEY);
    if (!raw) return null;
    host.writeStorage(PERSIST_NOTICE_KEY, '');
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || !parsed.text) return null;
    if (parsed.at && Date.now() - parsed.at > 10 * 60 * 1000) return null;
    return {
      kind: ['ok', 'warn', 'err', 'info'].includes(parsed.kind) ? parsed.kind : 'info',
      text: String(parsed.text),
    };
  } catch {
    return null;
  }
}

function refreshHostScriptScan() {
  if (typeof app?.scanHostScript === 'function') {
    try {
      ui.hostScriptScan = app.scanHostScript();
      return ui.hostScriptScan;
    } catch {
      /* 忽略 */
    }
  }
  ui.hostScriptScan = null;
  return null;
}

function getVersionMeta() {
  const fallback = {
    remoteManaged: false,
    offlineBundle: false,
    canSwitchVersion: true,
    scriptVersion: SCRIPT_VERSION,
    worldbookVersion: WORLDBOOK_VERSION,
    defaultRef: DEFAULT_SCRIPT_REF,
    loadedRef: SCRIPT_VERSION,
    loadedOrigin: '',
    overrideRef: readScriptRef(host.readStorage),
    selfBooted: false,
  };
  if (typeof app?.getScriptMeta === 'function') {
    try {
      const meta = app.getScriptMeta();
      if (meta && typeof meta === 'object') return { ...fallback, ...meta };
    } catch {
      /* 退回默认元信息 */
    }
  }
  return fallback;
}

function syncVersionControls() {
  if (!root) return;
  const meta = getVersionMeta();
  const canSwitch = meta.canSwitchVersion !== false;
  const wbCheck = checkWorldbookCompatibility(ui.worldbookInfo, meta);
  const releaseSummary = summarizeWorldbookReleaseCompatibility(ui.remoteTags, ui.worldbookInfo, meta);
  const hasUpdate = hasNewerScriptVersion(ui.latestTag, meta);
  const updateNotice = evaluateSettingsUpdateNotice({ wbCheck, releaseSummary, meta });
  const showDot = !!updateNotice.showSettingsDot;

  // 同步书签页签上的设置红点（仅阻塞性世界书异常或同线可一键升级补丁时亮红点）
  const settingsTabs = root.querySelectorAll('[data-tab="settings"]');
  settingsTabs.forEach((tabBtn) => {
    tabBtn.classList.toggle('has-update', showDot);
    const tip = showDot ? `设置（${updateNotice.message}）` : '任务助手设置';
    tabBtn.setAttribute('title', tip);
  });

  // 同步卡片内版本行、状态徽章与唯一动作按钮（合并冗余文案，消除重复）
  const scriptConflict = detectScriptMetaConflict(meta);
  const metaEl = root.querySelector('.qh-setting-ver-meta');
  if (metaEl) {
    if (scriptConflict.conflict) {
      const refHint = scriptConflict.reason === 'ref_version_mismatch' && scriptConflict.reportedRef
        ? `，加载器标注 ${scriptConflict.reportedRef}`
        : '';
      metaEl.textContent = `实际运行：${meta.scriptVersion}（检测到重复脚本或版本冲突${refHint}）`;
    } else if (meta.offlineBundle) {
      const tempSuffix = meta.selfBooted ? ` · 本次预览 ${meta.loadedRef}` : '';
      metaEl.textContent = `当前脚本：${meta.scriptVersion}（本地离线版${tempSuffix}，热切仅本会话生效）`;
    } else if (meta.remoteManaged || meta.selfBooted) {
      const originLabel = meta.loadedOrigin ? meta.loadedOrigin.replace(/^https?:\/\//, '') : 'jsDelivr';
      const isPinned = Boolean(meta.overrideRef || parseSemverTag(meta.loadedRef));
      const customTag = isPinned ? ' · 已固定版本' : ' · 默认同步最新';
      const loadedParsed = parseSemverTag(meta.loadedRef);
      const scriptParsed = parseSemverTag(meta.scriptVersion);
      const sameVer = Boolean(
        loadedParsed && scriptParsed
        && loadedParsed.major === scriptParsed.major
        && loadedParsed.minor === scriptParsed.minor
        && loadedParsed.patch === scriptParsed.patch
        && loadedParsed.pre === scriptParsed.pre,
      );
      const verTail = meta.scriptVersion && !sameVer && meta.loadedRef !== meta.scriptVersion
        ? `（${meta.scriptVersion}）`
        : '';
      metaEl.textContent = `当前加载：${meta.loadedRef}${verTail}${customTag}（${originLabel}）`;
    } else {
      metaEl.textContent = `当前脚本：${meta.scriptVersion}（直链 / 本地脚本）`;
    }
  }

  const input = root.querySelector('.qh-setting-ver-input');
  if (input && !ui.switchingRef && root.ownerDocument.activeElement !== input && ui.verDraftText === null) {
    input.value = meta.overrideRef || meta.loadedRef || meta.defaultRef;
  }
  if (input) input.readOnly = !!ui.switchingRef;

  const datalist = root.querySelector('#qh-setting-ver-list');
  if (datalist) {
    const candidates = [];
    const pushCand = (val, label) => {
      const norm = normalizeScriptRef(val);
      if (!norm || candidates.some((c) => c.value === norm)) return;
      candidates.push({ value: norm, label });
    };
    if (releaseSummary.compatibleScriptVersion) {
      pushCand(releaseSummary.compatibleScriptVersion, '适配当前世界书最新');
    }
    pushCand(meta.defaultRef || DEFAULT_SCRIPT_REF, '默认追踪分支');
    if (Array.isArray(ui.remoteTags)) {
      for (const tag of ui.remoteTags.slice(0, 12)) {
        pushCand(tag, '');
      }
    }
    pushCand('main', '正式主分支');
    pushCand(BASELINE_SCRIPT_TAG, '基线版本');
    datalist.innerHTML = '';
    for (const item of candidates) {
      const opt = el('option', null, null, { value: item.value });
      if (item.label) opt.textContent = item.label;
      datalist.append(opt);
    }
  }

  const applyBtn = root.querySelector('.qh-setting-ver-apply');
  if (applyBtn) {
    applyBtn.disabled = !!ui.switchingRef || !canSwitch;
    applyBtn.textContent = ui.switchingRef ? '切换中…' : '切换版本';
  }

  const checkBtn = root.querySelector('.qh-setting-ver-check');
  if (checkBtn) {
    const checking = ui.latestTagState === 'loading';
    checkBtn.disabled = checking || !!ui.switchingRef;
    checkBtn.textContent = checking ? '检查中…' : '检查更新';
  }

  const advToggleBtn = root.querySelector('.qh-setting-ver-adv-toggle');
  const advBody = root.querySelector('.qh-setting-ver-adv-body');
  if (advToggleBtn) {
    advToggleBtn.setAttribute('aria-expanded', ui.verAdvancedOpen ? 'true' : 'false');
    advToggleBtn.textContent = ui.verAdvancedOpen
      ? '▾ 收起手动切换与高级工具'
      : '▸ 手动切换指定版本 / 高级工具';
  }
  if (advBody) {
    advBody.hidden = !ui.verAdvancedOpen;
  }

  const actionsRow = root.querySelector('.qh-setting-ver-actions');
  const persistBtn = root.querySelector('.qh-setting-ver-persist');
  if (persistBtn) {
    const scan = ui.hostScriptScan;
    const desiredRef = normalizeScriptRef(meta.overrideRef || (meta.selfBooted ? meta.loadedRef : '') || meta.scriptVersion);
    const showPersist = Boolean(
      !meta.offlineBundle
      && scan?.canPersist
      && desiredRef
      && parseSemverTag(desiredRef)
      && desiredRef !== scan.currentRef
      && typeof app?.persistHostScript === 'function',
    );
    if (showPersist) {
      persistBtn.hidden = false;
      persistBtn.disabled = !!ui.persistingHost || !!ui.switchingRef;
      persistBtn.dataset.ref = desiredRef;
      persistBtn.textContent = ui.persistingHost ? '固定中…' : `将 ${desiredRef} 固定到酒馆脚本`;
    } else {
      persistBtn.hidden = true;
      persistBtn.dataset.ref = '';
    }
    if (actionsRow) actionsRow.hidden = !showPersist;
  }

  const feedbackEl = root.querySelector('.qh-setting-ver-feedback');
  if (feedbackEl) {
    feedbackEl.classList.remove('is-ok', 'is-warn', 'is-err', 'is-info');
    if (ui.verNotice && ui.verNotice.text) {
      feedbackEl.hidden = false;
      feedbackEl.classList.add(`is-${ui.verNotice.kind || 'info'}`);
      feedbackEl.textContent = ui.verNotice.text;
    } else if (updateNotice.kind === 'worldbook_update' || updateNotice.kind === 'offline_newer') {
      feedbackEl.hidden = false;
      feedbackEl.classList.add('is-warn');
      feedbackEl.textContent = updateNotice.message;
    } else {
      feedbackEl.hidden = true;
      feedbackEl.textContent = '';
    }
  }

  const wbVerEl = root.querySelector('.qh-setting-wb-ver');
  const wbBadgeEl = root.querySelector('.qh-setting-wb-badge');
  const wbCompatRow = root.querySelector('.qh-setting-wb-compat-row');
  const wbCompatEl = root.querySelector('.qh-setting-wb-compat');
  const wbCompatBtn = root.querySelector('.qh-setting-wb-compat-btn');
  const wbSubEl = root.querySelector('.qh-setting-wb-sub');
  if (wbVerEl) {
    if (ui.worldbookState === 'loading' && !ui.worldbookInfo) {
      wbVerEl.textContent = '当前世界书：检测中…';
    } else if (wbCheck.worldbookVersion) {
      if (ui.latestTagState === 'loading' && !releaseSummary.latestWorldbookVersion) {
        wbVerEl.textContent = `当前世界书：${wbCheck.worldbookVersion}（检测中…）`;
      } else if (releaseSummary.latestWorldbookVersion) {
        wbVerEl.textContent = releaseSummary.hasWorldbookUpdate
          ? `当前世界书：${wbCheck.worldbookVersion}（最新：${releaseSummary.latestWorldbookVersion}）`
          : `当前世界书：${wbCheck.worldbookVersion}（已最新）`;
      } else {
        wbVerEl.textContent = `当前世界书：${wbCheck.worldbookVersion}`;
      }
    } else if (ui.worldbookInfo?.found && !ui.worldbookInfo.enabled) {
      wbVerEl.textContent = '当前世界书：未启用';
    } else if (ui.worldbookInfo?.found) {
      wbVerEl.textContent = '当前世界书：未标注';
    } else {
      wbVerEl.textContent = '当前世界书：未检测到';
    }
  }
  if (wbBadgeEl) {
    wbBadgeEl.classList.remove('is-ok', 'is-warn', 'is-muted');
    const badge = worldbookCompatibilityBadge(wbCheck, ui.worldbookInfo, {
      loading: ui.worldbookState === 'loading' && !ui.worldbookInfo,
    });
    wbBadgeEl.textContent = badge.text;
    wbBadgeEl.classList.add(`is-${badge.tone}`);
  }
  let compatActionRef = '';
  const canHotSwitch = canSwitch && typeof app?.onScriptRefChange === 'function';
  if (wbCompatRow && wbCompatEl) {
    if (!wbCheck.worldbookVersion) {
      wbCompatRow.hidden = true;
      if (wbCompatBtn) wbCompatBtn.hidden = true;
    } else {
      const compatVer = releaseSummary.compatibleScriptVersion;
      let actionLabel = '';
      let showCompatRow = true;

      wbCompatEl.classList.remove('is-ok', 'is-action', 'is-warn', 'is-muted');

      if (wbCheck.status === 'script_duplicate') {
        wbCompatEl.textContent = '适配前端：请先在酒馆脚本助手中关闭多余重复脚本并刷新页面';
        wbCompatEl.classList.add('is-warn');
      } else if (ui.latestTagState === 'loading' && !ui.remoteTags.length) {
        wbCompatEl.textContent = '适配前端：查询中…';
        wbCompatEl.classList.add('is-muted');
      } else if (wbCheck.status === 'mismatch' && ui.worldbookInfo?.versionConflict) {
        wbCompatEl.textContent = compatVer
          ? `适配前端：${compatVer}（世界书存在多版本条目冲突，请先统一）`
          : '适配前端：请先统一多版本条目冲突';
        wbCompatEl.classList.add('is-warn');
      } else if (compatVer) {
        if (releaseSummary.hasCompatibleScriptUpdate) {
          if (updateNotice.kind === 'compatible_patch') {
            wbCompatEl.textContent = `发现配套新补丁：${compatVer}（无需重导世界书）`;
            wbCompatEl.classList.add('is-action');
            compatActionRef = compatVer;
            actionLabel = `一键更新至 ${compatVer}`;
          } else {
            wbCompatEl.textContent = `适配当前最新前端：${compatVer}（可更新）`;
            wbCompatEl.classList.add('is-action');
            compatActionRef = compatVer;
            actionLabel = `切至 ${compatVer}`;
          }
        } else if (wbCheck.status === 'mismatch' && wbCheck.mismatchDirection === 'worldbook_outdated') {
          wbCompatEl.textContent = `适配当前最新前端：${compatVer}（当前脚本版本过高）`;
          wbCompatEl.classList.add('is-warn');
          compatActionRef = compatVer;
          actionLabel = `切回 ${compatVer}`;
        } else if (wbCheck.status === 'mismatch') {
          wbCompatEl.textContent = `适配当前最新前端：${compatVer}（版本不匹配）`;
          wbCompatEl.classList.add('is-warn');
        } else if (ui.latestTagState === 'error') {
          if (ui.verNotice?.transientCheck && ui.verNotice?.kind === 'err') {
            showCompatRow = false;
          } else {
            wbCompatEl.textContent = '适配前端：沿用最近检查缓存（本次未连通远端）';
            wbCompatEl.classList.add('is-muted');
          }
        } else {
          // 正常匹配且当前线已最新时不额外占行复读
          showCompatRow = false;
        }
      } else if (ui.latestTagState === 'error' && wbCheck.mismatchDirection !== 'script_outdated') {
        if (ui.verNotice?.transientCheck && ui.verNotice?.kind === 'err') {
          showCompatRow = false;
        } else {
          wbCompatEl.textContent = '适配前端：暂未获取远端版本';
          wbCompatEl.classList.add('is-muted');
        }
      } else if (wbCheck.mismatchDirection === 'script_outdated') {
        const wbTarget = parseSemverTag(wbCheck.worldbookVersion) ? wbCheck.worldbookVersion : '';
        wbCompatEl.textContent = wbTarget
          ? `适配前端：需要 ${wbTarget} 配套脚本`
          : '适配前端：需要配套新版本脚本';
        wbCompatEl.classList.add('is-warn');
        if (wbTarget) {
          compatActionRef = wbTarget;
          actionLabel = `切至 ${wbTarget}`;
        }
      } else {
        wbCompatEl.textContent = releaseSummary.latestWorldbookVersion
          ? `暂无更高兼容前端（建议升级世界书至 ${releaseSummary.latestWorldbookVersion}）`
          : '暂无更高兼容前端';
        wbCompatEl.classList.add('is-warn');
      }

      wbCompatRow.hidden = !showCompatRow;
      if (wbCompatBtn) {
        if (showCompatRow && compatActionRef && canHotSwitch) {
          wbCompatBtn.hidden = false;
          wbCompatBtn.disabled = !!ui.switchingRef;
          wbCompatBtn.dataset.ref = compatActionRef;
          wbCompatBtn.textContent = ui.switchingRef ? '切换中…' : actionLabel;
        } else {
          wbCompatBtn.hidden = true;
          wbCompatBtn.dataset.ref = '';
        }
      }
    }
  }
  if (wbSubEl) {
    if (wbCheck.mismatch || wbCheck.status === 'version_unannotated') {
      wbSubEl.textContent = wbCheck.mismatchDirection === 'script_outdated' && compatActionRef && canHotSwitch
        ? `世界书 ${wbCheck.worldbookVersion} 高于当前脚本 ${wbCheck.scriptVersion || '未知'}，点击上方按钮即可升级`
        : wbCheck.message;
      wbSubEl.classList.add('is-warn');
    } else {
      wbSubEl.classList.remove('is-warn');
      if (ui.worldbookInfo?.found) {
        const bookSuffix = ui.worldbookInfo.bookName ? `（${ui.worldbookInfo.bookName}）` : '';
        if (ui.worldbookInfo.dualMode) {
          const titleList = Array.isArray(ui.worldbookInfo.titles) && ui.worldbookInfo.titles.length
            ? ui.worldbookInfo.titles.join(' + ')
            : (ui.worldbookInfo.title || '任务助手');
          wbSubEl.textContent = `当前识别双条目：${titleList}${bookSuffix}`;
        } else {
          wbSubEl.textContent = `当前识别条目：${ui.worldbookInfo.title || '任务助手'}${bookSuffix}`;
        }
      } else {
        wbSubEl.textContent = wbCheck.message;
      }
    }
  }
}

async function refreshWorldbookStatus() {
  if (worldbookFetchPromise) return worldbookFetchPromise;
  const reqSeq = ++worldbookFetchSeq;
  const startChatId = host.readChatId?.() || '';
  ui.worldbookState = 'loading';
  syncVersionControls();
  worldbookFetchPromise = (async () => {
    try {
      const info = await host.readActiveWorldbookInfo();
      if (reqSeq !== worldbookFetchSeq || (startChatId && (host.readChatId?.() || '') !== startChatId)) {
        if (!ui.worldbookInfo) ui.worldbookState = 'idle';
        return;
      }
      ui.worldbookInfo = info;
      ui.worldbookState = 'ready';
    } catch {
      if (reqSeq !== worldbookFetchSeq) {
        if (!ui.worldbookInfo) ui.worldbookState = 'idle';
        return;
      }
      ui.worldbookInfo = { supported: false, found: false, enabled: false, version: '', title: '', bookName: '' };
      ui.worldbookState = 'ready';
    } finally {
      if (reqSeq === worldbookFetchSeq) {
        worldbookFetchPromise = null;
        syncVersionControls();
      }
    }
  })();
  return worldbookFetchPromise;
}

async function refreshLatestTag({ force = false, notifyResult = false } = {}) {
  const ttl = ui.latestTagState === 'error' ? 15000 : TAG_CHECK_TTL_MS;
  if (!force && ui.latestCheckedAt && Date.now() - ui.latestCheckedAt < ttl) {
    return;
  }
  if (tagFetchPromise) return tagFetchPromise;
  ui.latestTagState = 'loading';
  syncVersionControls();
  tagFetchPromise = (async () => {
    try {
      const tags = await fetchRemoteScriptTags(globalThis.fetch);
      if (tags.length > 0) {
        ui.remoteTags = tags;
        ui.latestTag = tags[0] || '';
        ui.latestTagState = 'ready';
        if (ui.verNotice?.transientCheck) ui.verNotice = null;
      } else {
        ui.latestTagState = 'error';
      }
      ui.latestCheckedAt = Date.now();
      if (notifyResult) {
        if (tags.length > 0 && ui.latestTag) {
          const metaNow = getVersionMeta();
          const hasUpdateNow = hasNewerScriptVersion(ui.latestTag, metaNow);
          toast(
            hasUpdateNow
              ? `发现远端新版 ${ui.latestTag}`
              : `当前已是最新版（远端最新：${ui.latestTag}）`,
            'ok',
          );
        } else {
          ui.verNotice = {
            kind: 'err',
            transientCheck: true,
            text: '检查更新失败：暂未能连通 GitHub 或 CDN 节点，请稍后重试',
          };
          toast('检查更新失败，请稍后重试', 'err');
        }
      }
    } catch {
      ui.latestTagState = 'error';
      ui.latestCheckedAt = Date.now();
      if (notifyResult) {
        ui.verNotice = {
          kind: 'err',
          transientCheck: true,
          text: '检查更新失败：暂未能连通 GitHub 或 CDN 节点，请稍后重试',
        };
        toast('检查更新失败，请稍后重试', 'err');
      }
    } finally {
      tagFetchPromise = null;
      syncVersionControls();
    }
  })();
  return tagFetchPromise;
}

async function copyImportSnippetForRef(rawRef) {
  const meta = getVersionMeta();
  const targetRef = normalizeScriptRef(rawRef)
    || normalizeScriptRef(meta.overrideRef)
    || normalizeScriptRef(meta.loadedRef)
    || normalizeScriptRef(meta.scriptVersion)
    || meta.defaultRef
    || DEFAULT_SCRIPT_REF;
  const snippet = buildImportSnippet(targetRef);
  const ok = (await copyTextToClipboard(snippet)) || (await host.copyToClipboard?.(snippet));
  if (ok) {
    ui.verNotice = { kind: 'ok', text: `已复制 ${targetRef} 的单行 import 代码` };
    toast(`已复制 ${targetRef} 导入代码`, 'ok');
  } else {
    ui.verNotice = { kind: 'err', text: '复制失败，请检查浏览器剪贴板权限' };
    toast('复制失败，请手动复制', 'err');
  }
  syncVersionControls();
}

async function persistScriptRefToHost(rawRef) {
  if (ui.persistingHost || typeof app?.persistHostScript !== 'function') return;
  const targetRef = normalizeScriptRef(rawRef);
  if (!targetRef) return;
  ui.persistingHost = true;
  syncVersionControls();
  try {
    // 写库会触发宿主重建脚本 iframe，写库前先预留持久化回执并关闭弹窗防止死遮罩
    try {
      host.writeStorage(
        PERSIST_NOTICE_KEY,
        JSON.stringify({ kind: 'ok', text: `已将 ${targetRef} 固定到酒馆脚本`, at: Date.now() }),
      );
    } catch {
      /* 忽略存储异常 */
    }
    app.close();
    const res = await app.persistHostScript(targetRef);
    if (res && res.ok) {
      try {
        host.writeStorage(
          PERSIST_NOTICE_KEY,
          JSON.stringify({ kind: 'ok', text: res.message, at: Date.now() }),
        );
      } catch {
        /* 忽略 */
      }
      host.toast(res.message || `已将 ${targetRef} 固定到酒馆脚本`, 'ok');
    } else {
      const errMsg = res?.message || '固定到酒馆脚本失败，请尝试复制 import 代码手动更新';
      try {
        host.writeStorage(
          PERSIST_NOTICE_KEY,
          JSON.stringify({ kind: 'err', text: errMsg, at: Date.now() }),
        );
      } catch {
        /* 忽略 */
      }
      host.toast(errMsg, 'error');
    }
  } finally {
    ui.persistingHost = false;
    refreshHostScriptScan();
    syncVersionControls();
  }
}

async function applyScriptRef(rawRef) {
  if (ui.switchingRef) return;
  const meta = getVersionMeta();
  if (meta.canSwitchVersion === false || typeof app?.onScriptRefChange !== 'function') {
    toast('当前运行环境暂不支持热切换版本', 'warn');
    return;
  }
  const normalized = normalizeScriptRef(rawRef);
  if (!normalized) {
    toast('请输入有效的版本号（如 v2.0.3 或 main）', 'err');
    return;
  }
  const defaultRef = meta.defaultRef || DEFAULT_SCRIPT_REF;
  const targetRef = normalized;
  if (
    targetRef === meta.loadedRef
    && (normalized === meta.overrideRef || (targetRef === defaultRef && !meta.overrideRef))
  ) {
    ui.verNotice = { kind: 'info', text: `当前已处于版本 ${targetRef}` };
    toast(`当前已处于版本 ${targetRef}`, 'info');
    syncVersionControls();
    return;
  }

  ui.switchingRef = true;
  ui.verNotice = { kind: 'info', text: `正在拉取并切换到 ${targetRef}…` };
  syncVersionControls();
  try {
    await app.onScriptRefChange(normalized, { returnTab: 'settings' });
    ui.verDraftText = null;
    ui.verNotice = { kind: 'ok', text: `已切换至版本 ${targetRef}` };
    host.toast(`已切换至版本 ${targetRef}`, 'ok');
  } catch (err) {
    const msg = err && err.message ? err.message : String(err);
    ui.verNotice = { kind: 'err', text: `切换版本 ${targetRef} 失败：${msg}` };
    toast(`切换版本 ${targetRef} 失败：${msg}`, 'err');
  } finally {
    ui.switchingRef = false;
    refreshHostScriptScan();
    syncVersionControls();
  }
}

function switchEntryMode(nextMode) {
  const normalized = writeEntryMode(host.writeStorage, nextMode);
  const changed = normalized !== ui.entryMode;
  ui.entryMode = normalized;
  if (changed && typeof app?.onEntryModeChange === 'function') {
    app.onEntryModeChange(normalized);
  }
  render();
  if (changed) {
    const msg = normalized === ENTRY_MODES.WAND
      ? '已切换为「魔法棒（扩展程序）」入口，可在左下角魔法棒菜单中打开'
      : (normalized === ENTRY_MODES.FAB_MIN
        ? '已切换为「极简手记」入口（隐藏侧边线索快捷栏）'
        : '已切换为「手记 + 线索快捷栏」入口');
    toast(msg, 'ok');
  }
}

function switchClueNotify(enabled) {
  const next = writeClueNotifyEnabled(host.writeStorage, enabled);
  const changed = next !== ui.clueNotifyEnabled;
  ui.clueNotifyEnabled = next;
  if (changed && typeof app?.onClueNotifyChange === 'function') {
    app.onClueNotifyChange(next);
  }
  render();
  if (changed) {
    toast(next ? '已开启外部线索动态提示' : '已关闭外部线索动态提示', 'ok');
  }
}

function switchMotionPref(enabled) {
  const next = writeMotionEnabled(host.writeStorage, enabled);
  const changed = next !== ui.motionEnabled;
  ui.motionEnabled = next;
  if (root) root.classList.toggle('qh-no-motion', !ui.motionEnabled);
  if (changed && typeof app?.onMotionChange === 'function') {
    app.onMotionChange(next);
  }
  render();
  if (changed) {
    toast(next ? '已开启手记开合动画' : '已关闭手记开合动画（瞬时切换）', 'ok');
  }
}

function applyTheme(pref = ui.themePref) {
  const resolved = resolveTheme(pref, typeof window !== 'undefined' ? window.matchMedia?.bind(window) : null);
  if (root) root.dataset.theme = resolved;
  if (typeof document !== 'undefined' && document.documentElement) {
    document.documentElement.dataset.qhTheme = resolved;
    document.documentElement.style.colorScheme = resolved;
  }
  return resolved;
}

function switchThemePref(nextPref) {
  const normalized = writeThemePref(host.writeStorage, nextPref);
  const changed = normalized !== ui.themePref;
  ui.themePref = normalized;
  const resolved = applyTheme(normalized);
  if (typeof app?.onThemeChange === 'function') {
    app.onThemeChange(normalized, resolved);
  }
  render();
  if (changed) {
    const label = normalized === THEME_PREFS.DARK
      ? '已切换为「暮夜炭纸」暗色皮肤'
      : (normalized === THEME_PREFS.AUTO
        ? `已设为「跟随系统」皮肤（当前：${resolved === THEME_PREFS.DARK ? '暗色' : '浅色'}）`
        : '已切换为「暖昼羊皮」浅色皮肤');
    toast(label, 'ok');
  }
}

function switchRewardDisplayMode(nextMode) {
  const normalized = writeRewardDisplayMode(host.writeStorage, nextMode);
  const changed = normalized !== ui.rewardDisplayMode;
  ui.rewardDisplayMode = normalized;
  render();
  if (changed) {
    toast(
      normalized === REWARD_DISPLAY_MODES.MYSTERY
        ? '已切换为「神秘盲盒」收益预览（仅示品质，兑现揭晓）'
        : '已切换为「完整明文」收益显示',
      'ok',
    );
  }
}

function switchEditMode(enabled) {
  const next = !!enabled;
  const changed = next !== ui.questEditRewards;
  ui.questEditRewards = next;
  if (!next) {
    ui.confirmDeleteTrait = '';
    ui.confirmDeleteLore = '';
    ui.confirmDeleteNote = '';
    ui.confirmIgnoreQuest = '';
    ui.confirmAbandonBond = false;
  }
  render();
  if (changed) {
    toast(
      next
        ? '已开启修改模式：可前往「委托板」调整收益、「羁绊任务」解 50 锁或「风物志」删除词条（合上手记自动关闭）'
        : '已关闭修改模式',
      'ok',
    );
  }
}

function switchBondLock(enabled) {
  const next = writeBondLockEnabled(host.writeStorage, enabled);
  ui.bondLockEnabled = next;
  app?.onBondLockChange?.(next);
  toast(next ? '已开启角色 50 好感上限硬锁' : '已切换为无锁模式（羁绊任务页仍保留任务入口）', 'ok');
  render();
}

function renderSettingsView({ compact }) {
  const meta = getVersionMeta();
  const verVal = ui.verDraftText !== null
    ? ui.verDraftText
    : (meta.overrideRef || meta.loadedRef || meta.defaultRef);

  const entryGroup = el('section', 'qh-setting-group', [
    el('div', 'qh-sheet-kicker', 'APPEARANCE & ENTRY · 外观与入口偏好'),
    el('h2', 'qh-sheet-title', '外观与入口偏好'),
    el('div', 'qh-setting-label', '手记皮肤主题'),
    el('div', 'qh-setting-choices qh-setting-choices--3', [
      el(
        'button',
        'qh-setting-choice' + (ui.themePref === THEME_PREFS.LIGHT ? ' is-active' : ''),
        [
          el('div', 'qh-setting-choice-top', [
            el('span', 'qh-theme-swatch is-light', null, { 'aria-hidden': 'true' }),
            el('span', 'qh-setting-choice-name', '暖昼羊皮'),
            el('span', 'qh-setting-choice-badge', '默认'),
          ]),
          el('div', 'qh-setting-choice-desc', '胡桃皮框与暖米羊皮纸'),
        ],
        {
          type: 'button',
          role: 'radio',
          'aria-checked': ui.themePref === THEME_PREFS.LIGHT ? 'true' : 'false',
          'data-theme-pref': THEME_PREFS.LIGHT,
        },
        { click: () => switchThemePref(THEME_PREFS.LIGHT) },
      ),
      el(
        'button',
        'qh-setting-choice' + (ui.themePref === THEME_PREFS.DARK ? ' is-active' : ''),
        [
          el('div', 'qh-setting-choice-top', [
            el('span', 'qh-theme-swatch is-dark', null, { 'aria-hidden': 'true' }),
            el('span', 'qh-setting-choice-name', '暮夜炭纸'),
          ]),
          el('div', 'qh-setting-choice-desc', '黑曜皮面与暗炭纸，夜间护眼'),
        ],
        {
          type: 'button',
          role: 'radio',
          'aria-checked': ui.themePref === THEME_PREFS.DARK ? 'true' : 'false',
          'data-theme-pref': THEME_PREFS.DARK,
        },
        { click: () => switchThemePref(THEME_PREFS.DARK) },
      ),
      el(
        'button',
        'qh-setting-choice' + (ui.themePref === THEME_PREFS.AUTO ? ' is-active' : ''),
        [
          el('div', 'qh-setting-choice-top', [
            el('span', 'qh-theme-swatch is-auto', null, { 'aria-hidden': 'true' }),
            el('span', 'qh-setting-choice-name', '跟随系统'),
          ]),
          el('div', 'qh-setting-choice-desc', '随设备深浅模式自动切换'),
        ],
        {
          type: 'button',
          role: 'radio',
          'aria-checked': ui.themePref === THEME_PREFS.AUTO ? 'true' : 'false',
          'data-theme-pref': THEME_PREFS.AUTO,
        },
        { click: () => switchThemePref(THEME_PREFS.AUTO) },
      ),
    ]),
    el('div', 'qh-setting-divider'),
    el('div', 'qh-setting-label', '面板入口位置'),
    el('div', 'qh-setting-choices qh-setting-choices--3', [
      el(
        'button',
        'qh-setting-choice' + (ui.entryMode === ENTRY_MODES.FAB ? ' is-active' : ''),
        [
          el('div', 'qh-setting-choice-top', [
            el('span', 'qh-setting-choice-name', '手记 + 线索栏'),
            el('span', 'qh-setting-choice-badge', '默认'),
          ]),
          el('div', 'qh-setting-choice-desc', '边缘悬浮小书本，有线索时可抽出双行快捷栏'),
        ],
        {
          type: 'button',
          role: 'radio',
          'aria-checked': ui.entryMode === ENTRY_MODES.FAB ? 'true' : 'false',
          'data-mode': ENTRY_MODES.FAB,
        },
        { click: () => switchEntryMode(ENTRY_MODES.FAB) },
      ),
      el(
        'button',
        'qh-setting-choice' + (ui.entryMode === ENTRY_MODES.FAB_MIN ? ' is-active' : ''),
        [
          el('div', 'qh-setting-choice-top', [
            el('span', 'qh-setting-choice-name', '极简手记'),
          ]),
          el('div', 'qh-setting-choice-desc', '只保留纯净悬浮小书本，关闭侧边线索快捷栏'),
        ],
        {
          type: 'button',
          role: 'radio',
          'aria-checked': ui.entryMode === ENTRY_MODES.FAB_MIN ? 'true' : 'false',
          'data-mode': ENTRY_MODES.FAB_MIN,
        },
        { click: () => switchEntryMode(ENTRY_MODES.FAB_MIN) },
      ),
      el(
        'button',
        'qh-setting-choice' + (ui.entryMode === ENTRY_MODES.WAND ? ' is-active' : ''),
        [
          el('div', 'qh-setting-choice-top', [
            el('span', 'qh-setting-choice-name', '魔法棒菜单'),
          ]),
          el('div', 'qh-setting-choice-desc', '隐藏悬浮本，由左下角魔法棒菜单打开'),
        ],
        {
          type: 'button',
          role: 'radio',
          'aria-checked': ui.entryMode === ENTRY_MODES.WAND ? 'true' : 'false',
          'data-mode': ENTRY_MODES.WAND,
        },
        { click: () => switchEntryMode(ENTRY_MODES.WAND) },
      ),
    ]),
    ...(ui.entryMode !== ENTRY_MODES.WAND
      ? [
          el('div', 'qh-setting-label', '外部线索动态提示'),
          el('div', 'qh-setting-choices', [
            el(
              'button',
              'qh-setting-choice' + (ui.clueNotifyEnabled ? ' is-active' : ''),
              [
                el('div', 'qh-setting-choice-top', [
                  el('span', 'qh-setting-choice-name', '开启 4 秒提示'),
                  el('span', 'qh-setting-choice-badge', '默认'),
                ]),
                el('div', 'qh-setting-choice-desc', '展开栏第二行闪字，收起/极简书本冒对话气泡'),
              ],
              {
                type: 'button',
                role: 'radio',
                'aria-checked': ui.clueNotifyEnabled ? 'true' : 'false',
                'data-clue-notify': 'on',
              },
              { click: () => switchClueNotify(true) },
            ),
            el(
              'button',
              'qh-setting-choice' + (!ui.clueNotifyEnabled ? ' is-active' : ''),
              [
                el('div', 'qh-setting-choice-top', [
                  el('span', 'qh-setting-choice-name', '关闭提示'),
                ]),
                el('div', 'qh-setting-choice-desc', '获得或更新线索时不弹气泡、不闪字'),
              ],
              {
                type: 'button',
                role: 'radio',
                'aria-checked': !ui.clueNotifyEnabled ? 'true' : 'false',
                'data-clue-notify': 'off',
              },
              { click: () => switchClueNotify(false) },
            ),
          ]),
        ]
      : [
          el(
            'div',
            'qh-setting-hint',
            '切换为「魔法棒」后不再显示悬浮本；点击聊天输入框左下角魔法棒图标中的「任务情报」即可重新打开手记。',
          ),
        ]),
    el('div', 'qh-setting-divider'),
    el('div', 'qh-setting-label', '手记开合动画'),
    el('div', 'qh-setting-choices', [
      el(
        'button',
        'qh-setting-choice' + (ui.motionEnabled ? ' is-active' : ''),
        [
          el('div', 'qh-setting-choice-top', [
            el('span', 'qh-setting-choice-name', '开启书脊展开'),
            el('span', 'qh-setting-choice-badge', '默认'),
          ]),
          el('div', 'qh-setting-choice-desc', 'PC 端播放约 300ms 对开合拢动效，移动端轻盈淡入'),
        ],
        {
          type: 'button',
          role: 'radio',
          'aria-checked': ui.motionEnabled ? 'true' : 'false',
          'data-motion': 'on',
        },
        { click: () => switchMotionPref(true) },
      ),
      el(
        'button',
        'qh-setting-choice' + (!ui.motionEnabled ? ' is-active' : ''),
        [
          el('div', 'qh-setting-choice-top', [
            el('span', 'qh-setting-choice-name', '关闭动画'),
          ]),
          el('div', 'qh-setting-choice-desc', '瞬时展开与关闭手记，零动效开销'),
        ],
        {
          type: 'button',
          role: 'radio',
          'aria-checked': !ui.motionEnabled ? 'true' : 'false',
          'data-motion': 'off',
        },
        { click: () => switchMotionPref(false) },
      ),
    ]),
    el('div', 'qh-setting-divider'),
    el('div', 'qh-setting-label', '预期收益显示'),
    el('div', 'qh-setting-choices', [
      el(
        'button',
        'qh-setting-choice' + (ui.rewardDisplayMode === REWARD_DISPLAY_MODES.MYSTERY ? ' is-active' : ''),
        [
          el('div', 'qh-setting-choice-top', [
            el('span', 'qh-setting-choice-name', '神秘品质盲盒'),
            el('span', 'qh-setting-choice-badge', '默认'),
          ]),
          el('div', 'qh-setting-choice-desc', '仅展示品质色信封与封口印，已兑现后自动拆封揭晓，修改模式临时展开'),
        ],
        {
          type: 'button',
          role: 'radio',
          'aria-checked': ui.rewardDisplayMode === REWARD_DISPLAY_MODES.MYSTERY ? 'true' : 'false',
          'data-reward-display': REWARD_DISPLAY_MODES.MYSTERY,
        },
        { click: () => switchRewardDisplayMode(REWARD_DISPLAY_MODES.MYSTERY) },
      ),
      el(
        'button',
        'qh-setting-choice' + (ui.rewardDisplayMode === REWARD_DISPLAY_MODES.DETAIL ? ' is-active' : ''),
        [
          el('div', 'qh-setting-choice-top', [
            el('span', 'qh-setting-choice-name', '完整明文列表'),
          ]),
          el('div', 'qh-setting-choice-desc', '直接列出每栏预期收益名称与数量'),
        ],
        {
          type: 'button',
          role: 'radio',
          'aria-checked': ui.rewardDisplayMode === REWARD_DISPLAY_MODES.DETAIL ? 'true' : 'false',
          'data-reward-display': REWARD_DISPLAY_MODES.DETAIL,
        },
        { click: () => switchRewardDisplayMode(REWARD_DISPLAY_MODES.DETAIL) },
      ),
    ]),
  ]);

  const verInput = el(
    'input',
    'qh-setting-ver-input',
    null,
    {
      type: 'text',
      value: verVal,
      list: 'qh-setting-ver-list',
      placeholder: `${DEFAULT_SCRIPT_REF} 或 ${BASELINE_SCRIPT_TAG}`,
      'aria-label': '输入脚本版本号',
    },
    {
      compositionstart: () => {
        verComposing = true;
      },
      compositionend: (ev) => {
        verComposing = false;
        ui.verDraftText = ev.target.value;
        if (pendingDeferredRefresh) {
          pendingDeferredRefresh = false;
          render();
        }
      },
      input: (ev) => {
        ui.verDraftText = ev.target.value;
      },
      keydown: (e) => {
        if (e.isComposing || e.keyCode === 229) {
          if (e.key === 'Escape') e.stopPropagation();
          return;
        }
        if (e.key === 'Enter') {
          e.preventDefault();
          void applyScriptRef(verInput.value);
        }
      },
    },
  );

  const verGroup = el('section', 'qh-setting-group', [
    el('div', 'qh-sheet-kicker', 'DIAGNOSTICS & VERSION · 世界书与脚本版本'),
    el('h2', 'qh-sheet-title', '兼容性检查与版本'),
    el('div', 'qh-setting-wb-box', [
      el('div', 'qh-setting-wb-row', [
        el('div', 'qh-setting-wb-ver', '当前世界书：检测中…'),
        el('span', 'qh-setting-wb-badge is-muted', '检测中'),
      ]),
      el('div', 'qh-setting-ver-line', [
        el('div', 'qh-setting-ver-meta', `当前脚本：${SCRIPT_VERSION}`),
        el(
          'button',
          'qh-setting-ver-check',
          '检查更新',
          { type: 'button', title: '绕过 5 分钟缓存立即检查远端版本' },
          { click: () => void refreshLatestTag({ force: true, notifyResult: true }) },
        ),
      ]),
      el('div', 'qh-setting-wb-compat-row', [
        el('div', 'qh-setting-wb-compat', ''),
        el(
          'button',
          'qh-setting-wb-compat-btn',
          '',
          { type: 'button', hidden: true },
          {
            click: (e) => {
              const targetRef = e?.currentTarget?.dataset?.ref || '';
              if (targetRef) void applyScriptRef(targetRef);
            },
          },
        ),
      ], { hidden: true }),
      el('div', 'qh-setting-wb-sub', '正在检查当前启用的世界书条目…'),
    ]),
    el('div', 'qh-setting-ver-actions', [
      el(
        'button',
        'qh-setting-wb-compat-btn qh-setting-ver-persist',
        '',
        { type: 'button', hidden: true },
        {
          click: (e) => {
            const targetRef = e?.currentTarget?.dataset?.ref || '';
            if (targetRef) void persistScriptRefToHost(targetRef);
          },
        },
      ),
    ], { hidden: true }),
    el('div', 'qh-setting-ver-feedback', '', { hidden: true }),
    el('div', 'qh-setting-ver-adv', [
      el(
        'button',
        'qh-setting-ver-adv-toggle',
        ui.verAdvancedOpen ? '▾ 收起手动切换与高级工具' : '▸ 手动切换指定版本 / 高级工具',
        { type: 'button', 'aria-expanded': ui.verAdvancedOpen ? 'true' : 'false' },
        {
          click: () => {
            ui.verAdvancedOpen = !ui.verAdvancedOpen;
            syncVersionControls();
          },
        },
      ),
      el(
        'div',
        'qh-setting-ver-adv-body',
        [
          el('datalist', null, null, { id: 'qh-setting-ver-list' }),
          el('div', 'qh-setting-ver-row', [
            verInput,
            el(
              'button',
              'qh-btn qh-btn--sm qh-btn--teal qh-setting-ver-apply',
              '切换版本',
              { type: 'button' },
              { click: () => void applyScriptRef(verInput.value) },
            ),
          ]),
          el('div', 'qh-setting-ver-adv-foot', [
            el(
              'button',
              'qh-setting-ver-copy',
              '复制 import',
              { type: 'button', title: '复制当前选中版本的单行 import 直链脚本' },
              { click: () => void copyImportSnippetForRef(verInput.value) },
            ),
            el('span', 'qh-setting-hint qh-setting-ver-hint', '用于回退历史 Tag 或切换测试分支'),
          ]),
        ],
        { hidden: !ui.verAdvancedOpen },
      ),
    ]),
  ]);

  const editGroup = el('section', 'qh-setting-group', [
    el('div', 'qh-sheet-kicker', 'EDIT MODE · 数据纠错与词条维护'),
    el('h2', 'qh-sheet-title', '修改模式'),
    el('div', 'qh-setting-choices', [
      el(
        'button',
        'qh-setting-choice' + (!ui.questEditRewards ? ' is-active' : ''),
        [
          el('div', 'qh-setting-choice-top', [
            el('span', 'qh-setting-choice-name', '关闭修改'),
            el('span', 'qh-setting-choice-badge', '默认'),
          ]),
          el('div', 'qh-setting-choice-desc', '防误触保护，保持只读与神秘盲盒状态'),
        ],
        {
          type: 'button',
          role: 'radio',
          'aria-checked': !ui.questEditRewards ? 'true' : 'false',
          'data-edit-mode': 'off',
        },
        { click: () => switchEditMode(false) },
      ),
      el(
        'button',
        'qh-setting-choice' + (ui.questEditRewards ? ' is-active' : ''),
        [
          el('div', 'qh-setting-choice-top', [
            el('span', 'qh-setting-choice-name', '开启修改'),
          ]),
          el('div', 'qh-setting-choice-desc', '可在「委托板」调整已接取收益、「风物志」删除词条'),
        ],
        {
          type: 'button',
          role: 'radio',
          'aria-checked': ui.questEditRewards ? 'true' : 'false',
          'data-edit-mode': 'on',
        },
        { click: () => switchEditMode(true) },
      ),
    ]),
    el(
      'div',
      'qh-setting-hint',
      '开启后，已接取任务的神秘盲盒将临时展开明文以便核对点击；合上手记或切换对话后会自动恢复关闭防误触。',
    ),
    el('div', 'qh-setting-divider'),
    el('div', 'qh-setting-label', '角色 50 好感上限硬锁'),
    el('div', 'qh-setting-choices', [
      el(
        'button',
        'qh-setting-choice' + (ui.bondLockEnabled ? ' is-active' : ''),
        [
          el('div', 'qh-setting-choice-top', [
            el('span', 'qh-setting-choice-name', '开启硬锁'),
            el('span', 'qh-setting-choice-badge', '默认'),
          ]),
          el('div', 'qh-setting-choice-desc', '好感升至 50 暂停上浮（放行下降与契约/外力跃迁），完成破冰后开放至 100'),
        ],
        {
          type: 'button',
          role: 'radio',
          'aria-checked': ui.bondLockEnabled ? 'true' : 'false',
          'data-bond-lock': 'on',
        },
        { click: () => switchBondLock(true) },
      ),
      el(
        'button',
        'qh-setting-choice' + (!ui.bondLockEnabled ? ' is-active' : ''),
        [
          el('div', 'qh-setting-choice-top', [
            el('span', 'qh-setting-choice-name', '无锁模式'),
          ]),
          el('div', 'qh-setting-choice-desc', '不限制好感数值成长，到 50 / 100 时「羁绊任务」页仍照常开放专属任务入口'),
        ],
        {
          type: 'button',
          role: 'radio',
          'aria-checked': !ui.bondLockEnabled ? 'true' : 'false',
          'data-bond-lock': 'off',
        },
        { click: () => switchBondLock(false) },
      ),
    ]),
  ]);

  if (compact) {
    return el('div', 'qh-mobile-scroll qh-pocket-settings', [entryGroup, editGroup, verGroup]);
  }

  return el('div', 'qh-spread qh-spread--settings', [
    el('section', 'qh-page-sheet qh-page-left', [
      el('div', 'qh-setting-stack', [entryGroup]),
    ]),
    el('div', 'qh-spine-crease', null, { 'aria-hidden': 'true' }),
    el('section', 'qh-page-sheet qh-page-right', [
      el('div', 'qh-setting-stack', [verGroup, el('div', 'qh-setting-divider'), editGroup]),
    ]),
  ]);
}

// ---------------------------------------------------------------------------
// 书签页签同步与整体渲染
// ---------------------------------------------------------------------------

function syncTabBar(stateNow) {
  if (!root) return;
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

  const tabs = root.querySelectorAll('.qh-tab');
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

function render(options = {}) {
  if (!root) return;
  const doc = root.ownerDocument;
  const activeEl = doc?.activeElement;
  const activeIsFocusInput = !!(activeEl && activeEl.classList?.contains('qh-focus-input'));
  const activeIsVerInput = !!(activeEl && activeEl.classList?.contains('qh-setting-ver-input'));
  const activeIsCustNameInput = !!(activeEl && activeEl.classList?.contains('qh-cust-name-input'));
  const activeIsCustIoTextarea = !!(activeEl && activeEl.classList?.contains('qh-cust-io-textarea') && !activeEl.readOnly);
  const activeIsBondSearchInput = !!(activeEl && activeEl.classList?.contains('qh-bond-search-input'));
  const activeIsBondAffInput = !!(activeEl && activeEl.classList?.contains('qh-bond-aff-input'));

  if (
    !options.force &&
    root.classList.contains('qh-open') &&
    (
      (focusComposing && activeIsFocusInput)
      || (verComposing && activeIsVerInput)
      || (bondSearchComposing && activeIsBondSearchInput)
    )
  ) {
    pendingDeferredRefresh = true;
    return;
  }

  const stat = currentStat();
  const curFloor = lastFloor();
  const chatSnapshot = chatArray();
  const curCount = effectiveChatCount(chatSnapshot);
  const effectiveCountNow = curCount ?? 0;

  if (lastAttemptChatCount !== null && effectiveCountNow < lastAttemptChatCount) {
    receiptMarkGen += 1;
    receiptMarkAttemptKey = '';
    lastAttemptChatCount = effectiveCountNow;
    clearReceiptRetry();
  }

  const curChatId = host.readChatId?.() || '';
  if (
    !sweeping &&
    !generating() &&
    !app?.hasPendingBondClamp?.() &&
    !replySettleRemainingMs({ chatCount: curCount, chatId: curChatId }) &&
    hasPendingMaintenance(stat, {
      floor: curFloor,
      chatCount: curCount,
      chat: chatSnapshot,
      geoData: currentGeoData(),
      eventHooks: currentEventHooks(),
      bondLockEnabled: ui.bondLockEnabled,
    })
  ) {
    sweeping = true;
    commit(
      (statNow) => {
        const liveChat = chatArray();
        const liveFloor = lastFloor();
        const liveCount = chatCount();
        return maintainQuestBoard(statNow, {
          floor: liveFloor,
          chatCount: liveCount,
          chat: liveChat,
          geoData: currentGeoData(),
          eventHooks: currentEventHooks(),
          bondLockEnabled: ui.bondLockEnabled,
        });
      },
      { core: CORE_NAME, speaker: SPEAKER, redraw: false, expectedChatId: curChatId },
    )
      .then((result) => {
        sweeping = false;
        if (result && !result.error && !result.skipped) {
          render();
          app?.onUnreadSync?.();
        }
      })
      .catch(() => {
        sweeping = false;
      });
  }

  let selStart = null;
  let selEnd = null;
  if (
    (
      activeIsFocusInput
      || activeIsVerInput
      || activeIsCustNameInput
      || activeIsCustIoTextarea
      || activeIsBondSearchInput
      || activeIsBondAffInput
    )
    && !options.skipInputRestore
  ) {
    try {
      selStart = activeEl.selectionStart;
      selEnd = activeEl.selectionEnd;
      if (activeIsFocusInput && ui.boardSubPage === 'customize' && !ui.prefsDetailOpen) ui.focusDraftText = activeEl.value;
      if (activeIsVerInput && ui.activeTab === 'settings') ui.verDraftText = activeEl.value;
      if (activeIsCustNameInput && ui.custPresetPanel === 'save') ui.custPresetNameDraft = activeEl.value;
      if (activeIsCustIoTextarea && ui.custPresetPanel === 'import') ui.custIoText = activeEl.value;
      if (activeIsBondSearchInput && ui.activeTab === 'bond') ui.bondSearchQuery = activeEl.value;
      if (activeIsBondAffInput && ui.activeTab === 'bond') ui.bondMinAffDraft = activeEl.value;
    } catch {
      /* 忽略 */
    }
  }

  const viewKey = `${ui.activeTab}:${ui.activeTab === 'board' ? `${ui.boardSubPage}:${ui.prefsDetailOpen ? 'detail' : ''}` : ''}`;
  const body = root.querySelector('.qh-body');
  const preserveScroll = !options.resetScroll && lastRenderedTab === viewKey;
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

  body.innerHTML = '';

  const compact = isCompactViewport();
  lastCompactState = compact;
  lastRenderedTab = viewKey;

  let stateNow = null;
  let view = null;
  try {
    stateNow = readState(stat, {
      floor: curFloor,
      chatCount: curCount,
      geoData: currentGeoData(),
      eventHooks: currentEventHooks(),
      hiddenChains: readHiddenChains(host.readStorage, host.readChatId?.() || ''),
      chat: chatSnapshot,
      nullCore: host.isNullCore(),
      generating: generating(),
      bondLockEnabled: ui.bondLockEnabled,
    });
    const qb = stateNow.questBoard || {
      regionName: '',
      boardRegionName: '',
      regionChanged: false,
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

    if (ui.activeTab === 'bond') {
      view = renderBondView(qb, {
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
        disabledOpen: ui.bondDisabledOpen,
        confirmDisableChar: ui.confirmDisableBond,
        confirmAbandon: ui.confirmAbandonBond,
        editMode: ui.questEditRewards,
        onSelectChar: (name) => {
          ui.selectedBondChar = name || '';
          ui.confirmDisableBond = '';
          ui.confirmAbandonBond = false;
          if (compact) ui.mobileBondDetailOpen = true;
          render({ resetScroll: compact });
        },
        onBackMobileList: () => {
          ui.mobileBondDetailOpen = false;
          ui.confirmDisableBond = '';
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
          const seq = bondAffCommitSeq;
          bondAffCommitTimer = setTimeout(() => {
            bondAffCommitTimer = 0;
            if (seq !== bondAffCommitSeq) return;
            if (!root || !root.classList.contains('qh-open') || ui.activeTab !== 'bond') return;
            render({ skipInputRestore: true });
          }, 0);
        },
        onToggleSearch: () => {
          const wasOpen = ui.bondSearchOpen || Boolean(ui.bondSearchQuery);
          if (wasOpen) {
            ui.bondSearchOpen = false;
            ui.bondSearchQuery = '';
            bondSearchComposing = false;
            render({ skipInputRestore: true });
          } else {
            ui.bondSearchOpen = true;
            render({ skipInputRestore: true });
            const nextSearch = root?.querySelector('.qh-bond-search-input');
            if (nextSearch) host.safeFocus(nextSearch);
          }
        },
        onSearchComposing: (composing, committedVal) => {
          bondSearchComposing = Boolean(composing);
          if (bondSearchComposing) return;
          const hasCommitted = typeof committedVal === 'string';
          const nextQ = hasCommitted ? committedVal : ui.bondSearchQuery;
          const changed = hasCommitted && nextQ !== ui.bondSearchQuery;
          if (changed) ui.bondSearchQuery = nextQ;
          if (changed || pendingDeferredRefresh) {
            pendingDeferredRefresh = false;
            render();
          }
        },
        onSearchInput: (val) => {
          const nextQ = String(val ?? '');
          if (bondSearchComposing) {
            ui.bondSearchQuery = nextQ;
            return;
          }
          if (nextQ === ui.bondSearchQuery) return;
          ui.bondSearchQuery = nextQ;
          render();
        },
        onClearSearch: () => {
          ui.bondSearchQuery = '';
          ui.bondSearchOpen = false;
          bondSearchComposing = false;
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
            (s) => startBondQuestRequest(s, name, tier, { type, chat: chatArray(), chatCount: chatCount() }),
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
                      app.close({ focusInputBox: true });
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
              app.close({ focusInputBox: true });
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
            (s) => disableCharacterBond(s, name, { chat: chatArray(), chatCount: chatCount() }),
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
        onManualUnlock50: (name) => {
          void run(`已解除「${name}」50 锁`, (s) => manualUnlockBond50(s, name), { redraw: false });
        },
        onRequestAbandon: () => {
          ui.confirmAbandonBond = !ui.confirmAbandonBond;
          ui.confirmDisableBond = '';
          render();
        },
        onCancelAbandon: () => {
          ui.confirmAbandonBond = false;
          render();
        },
        onConfirmAbandon: () => {
          void run(
            '已中止当前羁绊任务',
            (s) => abandonActiveBondQuest(s, { chat: chatArray(), chatCount: chatCount() }),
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
        onJumpSettings: () => {
          switchTab('settings');
        },
      });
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
        onSelectIndex: (idx) => {
          ui.selectedDiaryIndex = idx;
          ui.mobileDiaryIndexOpen = false;
          render();
        },
        onToggleMobileIndex: () => {
          ui.mobileDiaryIndexOpen = !ui.mobileDiaryIndexOpen;
          render();
        },
      });
    } else if (ui.activeTab === 'settings') {
      view = renderSettingsView({ compact });
    } else if (ui.boardSubPage === 'customize') {
      const storedPrefs = readStoredQuestPrefs(host.readStorage);
      const boardPrefs = qb.hasCustomPrefs ? qb.genPrefs : defaultQuestGenPrefs();
      const draftPrefs = ui.prefsDraft || (qb.hasCustomPrefs
        ? qb.genPrefs
        : (!hasChatPrefsSeeded(host.readStorage, curChatId) && !isDefaultQuestGenPrefs(storedPrefs)
          ? storedPrefs
          : boardPrefs));
      const hasUnsavedPrefs = JSON.stringify(serializeQuestGenPrefs(draftPrefs))
        !== JSON.stringify(serializeQuestGenPrefs(boardPrefs));
      const customPresets = readCustomQuestPresets(host.readStorage);
      const copyExportPayload = async (payload, silentPrefix = '') => {
        const copied = (await host.copyToClipboard?.(payload)) || (await copyTextToClipboard(payload));
        if (copied) {
          toast(silentPrefix || '已复制配置代码到剪贴板', 'ok');
        } else {
          toast('已生成配置代码（请手动全选复制或点击下载 .json 文件）', 'info');
        }
      };
      const applyCustomImport = (rawText) => {
        const res = parseImportedQuestPrefs(rawText);
        if (!res.ok) {
          ui.custIoError = res.error;
          render();
          return;
        }
        let listNow = readCustomQuestPresets(host.readStorage);
        if (res.kind === 'single') {
          const up = upsertCustomQuestPreset(listNow, { name: res.name, prefs: res.prefs });
          if (up.ok) writeCustomQuestPresets(host.writeStorage, up.list);
          ui.prefsDraft = normalizeQuestGenPrefs(res.prefs);
          clearCustomPresetPanelUi();
          render({ skipInputRestore: true });
          if (up.ok) {
            toast(`已导入并应用方案「${res.name}」（点击保存风格偏好后写入当前存档）`, 'ok');
          } else {
            toast(`已直接应用配置到当前草稿（${up.error}）`, 'warn');
          }
          return;
        }
        const existingNames = new Set(listNow.map((p) => p.name));
        let remainingSlots = Math.max(0, QUEST_CUSTOM_PRESETS_LIMIT - listNow.length);
        const planned = [];
        let skippedCount = 0;
        for (const item of res.presets) {
          if (existingNames.has(item.name)) {
            planned.push(item);
          } else if (remainingSlots > 0) {
            planned.push(item);
            existingNames.add(item.name);
            remainingSlots -= 1;
          } else {
            skippedCount += 1;
          }
        }
        let addedOrUpdated = 0;
        for (let i = planned.length - 1; i >= 0; i -= 1) {
          const item = planned[i];
          const up = upsertCustomQuestPreset(listNow, { name: item.name, prefs: item.prefs });
          if (up.ok) {
            listNow = up.list;
            addedOrUpdated += 1;
          }
        }
        if (addedOrUpdated > 0) writeCustomQuestPresets(host.writeStorage, listNow);
        if (res.presets[0]) ui.prefsDraft = normalizeQuestGenPrefs(res.presets[0].prefs);
        clearCustomPresetPanelUi();
        render({ skipInputRestore: true });
        if (skippedCount > 0 && addedOrUpdated === 0) {
          toast(`已应用首套配置到草稿；自定义方案已达 ${QUEST_CUSTOM_PRESETS_LIMIT} 套上限，未能存入方案库`, 'warn');
        } else if (skippedCount > 0) {
          toast(`已导入前 ${addedOrUpdated} 套方案并应用「${res.presets[0]?.name || '首套'}」（末 ${skippedCount} 套因达 ${QUEST_CUSTOM_PRESETS_LIMIT} 上限未存入）`, 'warn');
        } else {
          toast(`已导入 ${addedOrUpdated} 套命名方案并应用「${res.presets[0]?.name || '首套'}」`, 'ok');
        }
      };

      view = renderQuestCustomizeView({
        focus: qb.focus || { text: '', mode: 'long', active: false },
        focusDraftText: ui.focusDraftText,
        focusDraftMode: ui.focusDraftMode,
        stance: qb.stance || 'auto',
        rescanState: {
          nullCore: qb.nullCore,
          rescanPending: qb.rescanPending,
          rescanInFlight: qb.rescanInFlight,
          rescanCooldownToday: qb.rescanCooldownToday,
          rescanPendingWildExplore: qb.rescanPendingWildExplore,
          wildFreeExplore: qb.wildFreeExplore,
          rescanFp: qb.rescanFp,
          fp: stateNow.fp,
        },
        savedPrefs: boardPrefs,
        draftPrefs,
        prefsDetailOpen: ui.prefsDetailOpen,
        hasUnsavedPrefs,
        compact,
        customPresets,
        custPresetPanel: ui.custPresetPanel,
        custPresetNameDraft: ui.custPresetNameDraft,
        custRenamingId: ui.custRenamingId,
        custExportMode: ui.custExportMode,
        custIoText: ui.custIoText,
        custIoError: ui.custIoError,
        custConfirmDeleteId: ui.custConfirmDeleteId,
        onBack: () => {
          ui.boardSubPage = '';
          ui.focusDraftText = null;
          ui.focusDraftMode = null;
          ui.prefsDraft = null;
          ui.prefsDetailOpen = false;
          clearCustomPresetPanelUi();
          focusComposing = false;
          render({ resetScroll: true });
        },
        onBackDetail: () => {
          exitCustDetailToLevel2({ restoreFocus: true });
        },
        onStanceChange: (nextStance) => void run(
          '已更新当前存档行动立场',
          (s) => setQuestStance(s, nextStance),
          { redraw: true },
        ),
        onRescanFromCustomize: (textVal, modeVal) => {
          if (focusComposing) return;
          ui.confirmDeleteTrait = '';
          const curChatId = host.readChatId?.() || '';
          const storedPrefs = readStoredQuestPrefs(host.readStorage);
          const shouldSeed = Boolean(
            !qb.hasCustomPrefs
            && curChatId
            && !hasChatPrefsSeeded(host.readStorage, curChatId)
            && !isDefaultQuestGenPrefs(storedPrefs),
          );
          const curFocus = qb.focus || { text: '', mode: 'long', active: false };
          const savedTxt = curFocus.active ? curFocus.text : '';
          const savedMode = curFocus.active && curFocus.mode === 'once' ? 'once' : 'long';
          const draftTxt = String(textVal ?? '').trim();
          const draftMode = modeVal === 'once' ? 'once' : 'long';
          const hadFocusDraft = draftTxt !== savedTxt.trim() || (!!draftTxt && draftMode !== savedMode);
          void run(
            '已预约重扫',
            (s) => {
              const res = requestQuestRescan(s, lastFloor(), chatCount(), {
                nullCore: qb.nullCore,
                chat: chatArray(),
                geoData: currentGeoData(),
                focusText: textVal,
                focusMode: draftMode,
                ...(shouldSeed ? { genPrefs: storedPrefs } : {}),
              });
              if (res && !res.error && hadFocusDraft && res.done) {
                return { ...res, done: `${res.done}（已同步${draftTxt ? '保存' : '清空'}关注方向）` };
              }
              return res;
            },
            {
              redraw: true,
              after: () => {
                ui.focusDraftText = null;
                ui.focusDraftMode = null;
                focusComposing = false;
                if (shouldSeed && curChatId) markChatPrefsSeeded(host.writeStorage, curChatId);
              },
            },
          );
        },
        onCancelRescanFromCustomize: () => {
          ui.confirmDeleteTrait = '';
          void run(
            '已取消预约重扫',
            (s) => cancelQuestRescan(s, lastFloor(), chatCount(), {
              nullCore: qb.nullCore,
              chat: chatArray(),
            }),
            { redraw: true },
          );
        },
        onFocusDraftChange: (val) => {
          ui.focusDraftText = val;
        },
        onFocusModeChange: (mode) => {
          ui.focusDraftMode = mode;
          render();
        },
        onFocusCompose: (composing, val) => {
          focusComposing = composing;
          if (!composing) {
            if (val !== undefined) ui.focusDraftText = val;
            if (pendingDeferredRefresh) {
              pendingDeferredRefresh = false;
              render();
            }
          }
        },
        onFocusSave: (textVal, modeVal) => {
          if (focusComposing) return;
          void run(
            '已更新关注方向',
            (s) => setQuestFocus(s, textVal, {
              mode: modeVal,
              chatCount: chatCount(),
              chat: chatArray(),
              floor: lastFloor(),
            }),
            {
              redraw: true,
              after: () => {
                ui.focusDraftText = null;
                ui.focusDraftMode = null;
                focusComposing = false;
              },
            },
          );
        },
        onFocusClear: () => {
          const curFocus = qb.focus || { text: '', active: false };
          if (!curFocus.text && !curFocus.active) {
            ui.focusDraftText = '';
            render();
            return;
          }
          void run(
            '已清空关注方向',
            (s) => setQuestFocus(s, ''),
            {
              redraw: true,
              after: () => {
                ui.focusDraftText = null;
                ui.focusDraftMode = null;
                focusComposing = false;
              },
            },
          );
        },
        onCancelFocusEsc: () => {
          if (ui.prefsDraft) {
            ui.focusDraftText = null;
            ui.focusDraftMode = null;
            focusComposing = false;
            render();
            return;
          }
          resetTransientFocusUi({ focusToggle: true });
        },
        onUpdateDraftPrefs: (nextPrefs) => {
          ui.prefsDraft = normalizeQuestGenPrefs(nextPrefs);
          ui.custConfirmDeleteId = '';
          if (ui.custPresetPanel === 'export') ui.custIoText = '';
          render();
        },
        onApplyPreset: (presetPrefs) => {
          ui.prefsDraft = normalizeQuestGenPrefs(presetPrefs);
          ui.custConfirmDeleteId = '';
          if (ui.custPresetPanel === 'export') ui.custIoText = '';
          render();
        },
        onToggleDetail: () => {
          ui.prefsDetailOpen = !ui.prefsDetailOpen;
          clearCustomPresetPanelUi();
          render({ resetScroll: true });
        },
        onOpenCustomPanel: (panelMode, opts = {}) => {
          ui.custPresetPanel = panelMode || '';
          ui.custRenamingId = opts.renamingId || '';
          ui.custPresetNameDraft = typeof opts.name === 'string' ? opts.name : '';
          ui.custExportMode = 'single';
          ui.custIoText = '';
          ui.custIoError = '';
          ui.custConfirmDeleteId = '';
          if (ui.custPresetPanel === 'export') {
            const matchedCp = customPresets.find((cp) => cp && isMatchingQuestPrefs(draftPrefs, cp.prefs));
            const fallbackName = opts.name || matchedCp?.name || summarizeQuestGenPrefs(draftPrefs) || '自定义委托方案';
            const payload = exportQuestPrefsBundle({
              mode: 'single',
              name: fallbackName,
              prefs: draftPrefs,
              presets: customPresets,
            });
            ui.custIoText = payload;
            if (validateQuestGenPrefs(draftPrefs).ok) {
              void copyExportPayload(payload, '已生成导出配置并复制到剪贴板');
            }
          }
          render();
          if (!host.isCoarsePointer?.() && root) {
            if (ui.custPresetPanel === 'save') {
              const inp = root.querySelector('.qh-cust-name-input');
              if (inp) host.safeFocus(inp);
            } else if (ui.custPresetPanel === 'import') {
              const ta = root.querySelector('.qh-cust-io-textarea');
              if (ta) host.safeFocus(ta);
            }
          }
        },
        onCustomNameDraftChange: (val) => {
          ui.custPresetNameDraft = val;
        },
        onCustomPresetSave: (nameVal, renamingId) => {
          const listNow = readCustomQuestPresets(host.readStorage);
          const targetPrefs = renamingId
            ? (listNow.find((p) => p.id === renamingId)?.prefs || draftPrefs)
            : draftPrefs;
          const res = upsertCustomQuestPreset(listNow, { id: renamingId, name: nameVal, prefs: targetPrefs });
          if (!res.ok) {
            ui.custIoError = res.error;
            render();
            return;
          }
          writeCustomQuestPresets(host.writeStorage, res.list);
          clearCustomPresetPanelUi();
          render({ skipInputRestore: true });
          if (renamingId) toast(`已重命名方案为「${res.preset.name}」`, 'ok');
          else toast(res.mode === 'updated' ? `已覆盖更新方案「${res.preset.name}」` : `已保存命名方案「${res.preset.name}」`, 'ok');
        },
        onCustomPresetApply: (cp) => {
          if (!cp || !cp.prefs) return;
          ui.prefsDraft = normalizeQuestGenPrefs(cp.prefs);
          ui.custConfirmDeleteId = '';
          if (ui.custPresetPanel === 'export') {
            ui.custExportMode = 'single';
            ui.custIoText = exportQuestPrefsBundle({
              mode: 'single',
              name: cp.name,
              prefs: ui.prefsDraft,
              presets: readCustomQuestPresets(host.readStorage),
            });
          }
          render();
          toast(`已切换草稿至「${cp.name}」（点击保存风格偏好后生效）`, 'ok');
        },
        onCustomPresetDeleteRequest: (id) => {
          ui.custConfirmDeleteId = id || '';
          render();
        },
        onCustomPresetDeleteConfirm: (id) => {
          const cur = readCustomQuestPresets(host.readStorage);
          const target = cur.find((p) => p.id === id);
          const nextList = deleteCustomQuestPreset(cur, id);
          writeCustomQuestPresets(host.writeStorage, nextList);
          ui.custConfirmDeleteId = '';
          if (ui.custRenamingId === id) {
            clearCustomPresetPanelUi();
          } else if (ui.custPresetPanel === 'export') {
            if (nextList.length === 0) ui.custExportMode = 'single';
            ui.custIoText = '';
          }
          render();
          toast(target ? `已删除方案「${target.name}」` : '已删除命名方案', 'ok');
        },
        onCustomExportModeChange: (mode) => {
          ui.custExportMode = mode === 'all' ? 'all' : 'single';
          ui.custConfirmDeleteId = '';
          const listNow = readCustomQuestPresets(host.readStorage);
          const matchedCp = listNow.find((cp) => cp && isMatchingQuestPrefs(draftPrefs, cp.prefs));
          ui.custIoText = exportQuestPrefsBundle({
            mode: ui.custExportMode,
            name: matchedCp?.name || summarizeQuestGenPrefs(draftPrefs) || '自定义委托方案',
            prefs: draftPrefs,
            presets: listNow,
          });
          render();
        },
        onCustomExportCopy: (payload) => {
          void copyExportPayload(payload);
        },
        onCustomExportDownload: (payload, nameLabel) => {
          const safeBase = String(nameLabel || '委托方案').replace(/[\\/:*?"<>|]+/g, '_').slice(0, 24) || '委托方案';
          if (downloadJsonTextFile(`命定任务助手-${safeBase}.json`, payload)) {
            toast(`已导出命定任务助手-${safeBase}.json`, 'ok');
          } else {
            void copyExportPayload(payload, '当前环境不支持直接下载文件，已改复制到剪贴板');
          }
        },
        onCustomIoTextChange: (val) => {
          ui.custIoText = val;
        },
        onCustomImportSubmit: (rawText) => {
          applyCustomImport(rawText);
        },
        onCustomImportFile: (file) => {
          if (!file) return;
          if (typeof file.size === 'number' && file.size > 512 * 1024) {
            ui.custIoError = '文件超过 512 KB，请确认选择的是委托定制导出文件';
            render();
            return;
          }
          const expectedEpoch = chatEpoch;
          const readPromise = typeof file.text === 'function'
            ? file.text()
            : new Promise((resolve, reject) => {
              if (typeof FileReader !== 'function') {
                reject(new Error('当前环境不支持读取文件'));
                return;
              }
              const reader = new FileReader();
              reader.onload = () => resolve(String(reader.result || ''));
              reader.onerror = () => reject(reader.error || new Error('读取文件失败'));
              reader.readAsText(file);
            });
          void readPromise.then((txt) => {
            if (
              chatEpoch !== expectedEpoch
              || !root?.classList.contains('qh-open')
              || ui.activeTab !== 'board'
              || ui.boardSubPage !== 'customize'
              || ui.custPresetPanel !== 'import'
            ) {
              return;
            }
            ui.custIoText = txt;
            applyCustomImport(txt);
          }).catch(() => {
            if (
              chatEpoch !== expectedEpoch
              || !root?.classList.contains('qh-open')
              || ui.activeTab !== 'board'
              || ui.boardSubPage !== 'customize'
              || ui.custPresetPanel !== 'import'
            ) {
              return;
            }
            ui.custIoError = '文件读取失败，请改用复制粘贴导入';
            render();
          });
        },
        onSavePrefs: (prefsToSave) => void run(
          '已保存风格偏好',
          (s) => setQuestGenPrefs(s, prefsToSave),
          {
            redraw: true,
            after: () => {
              const normSaved = normalizeQuestGenPrefs(prefsToSave);
              writeStoredQuestPrefs(host.writeStorage, normSaved);
              if (curChatId) markChatPrefsSeeded(host.writeStorage, curChatId);
              dismissQuestPrefsResetNotice(host.writeStorage);
              ui.prefsResetDismissed = true;
              ui.prefsDraft = null;
              ui.custConfirmDeleteId = '';
            },
          },
        ),
        onResetPrefs: () => {
          const def = defaultQuestGenPrefs();
          void run(
            '已恢复全部均衡风格偏好',
            (s) => setQuestGenPrefs(s, def),
            {
              redraw: true,
              after: () => {
                writeStoredQuestPrefs(host.writeStorage, def);
                if (curChatId) markChatPrefsSeeded(host.writeStorage, curChatId);
                dismissQuestPrefsResetNotice(host.writeStorage);
                ui.prefsResetDismissed = true;
                ui.prefsDraft = null;
                ui.custConfirmDeleteId = '';
                if (ui.custPresetPanel === 'export') ui.custIoText = '';
              },
            },
          );
        },
      });
    } else {
      view = renderBoardView(stateNow, qb, { regionDisplay, compact });
    }
  } catch (error) {
    console.error('[任务助手] 页面渲染失败：', error);
    view = el('div', 'qh-mobile-scroll', [
      renderNoteCallout(error && error.message ? error.message : String(error), 'warn'),
    ]);
  }

  if (view) body.append(view);

  // 进入冒险手记即展示一次性旧偏好重置居中大弹窗（仅针对原有非默认偏好/旧方案玩家，确认后持久化 dismissed）
  const modalLayer = root.querySelector('.qh-modal-layer');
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
    if (nextRight) nextRight.scrollTop = prevScroll.right;
    const nextDetail = body.querySelector('.qh-dossier-detail-scroll');
    if (nextDetail) nextDetail.scrollTop = prevScroll.detail;
    const nextMobile = body.querySelector('.qh-mobile-scroll');
    if (nextMobile) nextMobile.scrollTop = prevScroll.mobile;
    const nextNotes = body.querySelector('.qh-notes-scroll');
    if (nextNotes) nextNotes.scrollTop = prevScroll.notes;
  }

  // 输入焦点与选区还原
  if (activeIsFocusInput && !options.skipInputRestore) {
    const nextInp = root.querySelector('.qh-focus-input');
    if (nextInp && typeof nextInp.focus === 'function') {
      host.safeFocus(nextInp);
      if (typeof selStart === 'number' && typeof selEnd === 'number') {
        try { nextInp.setSelectionRange(selStart, selEnd); } catch { /* 忽略 */ }
      }
    }
  } else if (activeIsVerInput && !options.skipInputRestore) {
    const nextVer = root.querySelector('.qh-setting-ver-input');
    if (nextVer && typeof nextVer.focus === 'function') {
      host.safeFocus(nextVer);
      if (typeof selStart === 'number' && typeof selEnd === 'number') {
        try { nextVer.setSelectionRange(selStart, selEnd); } catch { /* 忽略 */ }
      }
    }
  } else if (
    ((activeIsCustNameInput && ui.custPresetPanel === 'save') || (activeIsCustIoTextarea && ui.custPresetPanel === 'import'))
    && !options.skipInputRestore
  ) {
    const targetCls = activeIsCustNameInput ? '.qh-cust-name-input' : '.qh-cust-io-textarea';
    const nextCustInput = root.querySelector(targetCls);
    if (nextCustInput && typeof nextCustInput.focus === 'function' && !nextCustInput.readOnly) {
      host.safeFocus(nextCustInput);
      if (typeof selStart === 'number' && typeof selEnd === 'number') {
        try { nextCustInput.setSelectionRange(selStart, selEnd); } catch { /* 忽略 */ }
      }
    }
  } else if ((activeIsBondSearchInput || activeIsBondAffInput) && ui.activeTab === 'bond' && !options.skipInputRestore) {
    const targetCls = activeIsBondSearchInput ? '.qh-bond-search-input' : '.qh-bond-aff-input';
    const nextBondInput = root.querySelector(targetCls);
    if (nextBondInput && typeof nextBondInput.focus === 'function') {
      host.safeFocus(nextBondInput);
      if (typeof selStart === 'number' && typeof selEnd === 'number') {
        try { nextBondInput.setSelectionRange(selStart, selEnd); } catch { /* 忽略 */ }
      }
    }
  }

  // 更新顶部书眉 FP 与世界日
  const fpEl = root.querySelector('.qh-top-fp-val');
  if (fpEl && stateNow) fpEl.textContent = String(stateNow.fp);
  const subEl = root.querySelector('.qh-top-sub');
  if (subEl && stateNow) {
    subEl.textContent = stateNow.day ? `世界日 · ${stateNow.day}` : '冒险手记';
  }

  // 同步书签徽标与设置版本控件
  syncTabBar(stateNow);
  syncVersionControls();

  // 打开态下的未读标记（进展、结案回执静默标已阅、访问日记标记已阅）
  if (root.classList.contains('qh-open') && !root.classList.contains('qh-closing') && stateNow?.questBoard) {
    const qb = stateNow.questBoard;
    const sig = qb.progressSignature || '';
    if (sig) markSeenProgress(sig);

    if (ui.activeTab === 'diary' && qb.diarySignature) {
      markSeenDiary(qb.diarySignature);
      syncTabBar(stateNow);
      app?.onUnreadSync?.();
    }

    const unreadReceipts = typeof qb.unreadReceiptCount === 'number' ? qb.unreadReceiptCount : 0;
    if (ui.activeTab === 'board' && unreadReceipts > 0) {
      const receiptSig = (qb.receipts || []).map((r) => `${r.id}:${r.read ? 1 : 0}`).join('|');
      const swipeKey = lastSwipeId(chatSnapshot);
      const tailDigest = tailMesDigest(chatSnapshot);
      const attemptKey = `${curChatId}:${effectiveCountNow}:${swipeKey}:${receiptMarkGen}:${tailDigest}:${receiptSig}`;
      if (
        !markingReceipts &&
        receiptMarkAttemptKey !== attemptKey &&
        !generating() &&
        !replySettleRemainingMs({ chatCount: curCount, chatId: curChatId })
      ) {
        clearTimeout(receiptRetryTimer);
        receiptRetryTimer = 0;
        markingReceipts = true;
        receiptMarkAttemptKey = attemptKey;
        lastAttemptChatCount = effectiveCountNow;
        const commitEpoch = chatEpoch;
        const scheduleReceiptRetry = () => {
          if (
            commitEpoch !== chatEpoch ||
            ui.activeTab !== 'board' ||
            !root ||
            !root.classList.contains('qh-open') ||
            root.classList.contains('qh-closing') ||
            receiptRetryCount >= 5
          ) {
            return;
          }
          const delay = receiptRetryCount === 0 ? 0 : 100;
          receiptRetryCount += 1;
          clearTimeout(receiptRetryTimer);
          receiptRetryTimer = setTimeout(() => {
            receiptRetryTimer = 0;
            if (
              commitEpoch === chatEpoch &&
              ui.activeTab === 'board' &&
              root &&
              root.classList.contains('qh-open') &&
              !root.classList.contains('qh-closing')
            ) {
              render();
            }
          }, delay);
        };
        commit(
          (s) => {
            const liveChat = chatArray();
            return markReceiptsRead(s, { chat: liveChat, chatCount: effectiveChatCount(liveChat) ?? 0 });
          },
          { core: CORE_NAME, speaker: SPEAKER, redraw: false, expectedChatId: curChatId },
        )
          .then((result) => {
            if (commitEpoch !== chatEpoch) return;
            markingReceipts = false;
            if (result && result.error) {
              if (receiptMarkAttemptKey === attemptKey) receiptMarkAttemptKey = '';
              scheduleReceiptRetry();
              return;
            }
            receiptRetryCount = 0;
            if (result && !result.skipped) {
              app?.onUnreadSync?.();
              if (root && root.classList.contains('qh-open') && !root.classList.contains('qh-closing')) {
                render();
              }
            }
          })
          .catch(() => {
            if (commitEpoch !== chatEpoch) return;
            markingReceipts = false;
            if (receiptMarkAttemptKey === attemptKey) receiptMarkAttemptKey = '';
            scheduleReceiptRetry();
          });
      }
    }
  }
}

// ---------------------------------------------------------------------------
// 冒险手记外壳与开合动效
// ---------------------------------------------------------------------------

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
  if (root) {
    const room = root.querySelector('.qh-room');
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
  if (root) {
    root.classList.remove('qh-closing');
    const room = root.querySelector('.qh-room');
    if (room) room.classList.remove('leave');
  }
}

function shouldAnimateMotion() {
  if (!ui.motionEnabled) return false;
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

app = {
  open(openOpts = {}) {
    if (!root) {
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
    ui.confirmAbandonBond = false;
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
    ui.motionEnabled = readMotionEnabled(host.readStorage);
    ui.themePref = readThemePref(host.readStorage);
    ui.rewardDisplayMode = readRewardDisplayMode(host.readStorage);
    ui.bondLockEnabled = readBondLockEnabled(host.readStorage);
    ui.bondMinAffection = readBondMinAffection(host.readStorage);
    ui.bondMinAffDraft = null;
    bondSearchComposing = false;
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
    root.classList.toggle('qh-no-motion', !ui.motionEnabled);
    applyTheme(ui.themePref);
    root.classList.add('qh-open');

    const room = root.querySelector('.qh-room');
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
      openTimer = setTimeout(cancelOpen, 340);
    }

    void refreshWorldbookStatus();
    void refreshLatestTag();

    // 桌面端优先聚焦可见的提醒弹窗主按钮，否则聚焦关闭按钮；移动端粗指针避免意外拉起软键盘
    if (!host.isCoarsePointer?.()) {
      const modalLayer = root.querySelector('.qh-modal-layer');
      const modalConfirmBtn = modalLayer && !modalLayer.hidden
        ? modalLayer.querySelector('.qh-prefs-reset-confirm')
        : null;
      const focusTarget = modalConfirmBtn || root.querySelector('.qh-top-close');
      if (focusTarget) host.safeFocus(focusTarget);
    }
  },

  close(closeOpts = {}) {
    if (!root || !root.classList.contains('qh-open') || root.classList.contains('qh-closing')) return;
    ui.confirmDeleteTrait = '';
    ui.confirmDeleteLore = '';
    ui.confirmDeleteNote = '';
    ui.confirmIgnoreQuest = '';
    ui.confirmDisableBond = '';
    ui.confirmAbandonBond = false;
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
      ui.mobileBondDetailOpen = false;
      ui.boardSubPage = '';
      ui.prefsDraft = null;
      ui.prefsDetailOpen = false;
      clearCustomPresetPanelUi();
      ui.focusDraftText = null;
      ui.focusDraftMode = null;
      ui.verDraftText = null;
      ui.verAdvancedOpen = false;
      ui.bondMinAffDraft = null;
      focusComposing = false;
      verComposing = false;
      bondSearchComposing = false;
      clearBondAffCommitTimer();
      pendingDeferredRefresh = false;
      clearReceiptRetry();
      root.classList.remove('qh-open');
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
    const room = root.querySelector('.qh-room');
    if (!room) {
      finish();
      return;
    }
    cancelOpen();
    root.classList.add('qh-closing');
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
    closeTimer = setTimeout(finish, 320);
  },

  refresh(options = {}) {
    if (options && options.forceResetReceiptAttempt) {
      receiptMarkGen += 1;
      receiptMarkAttemptKey = '';
      clearReceiptRetry();
    }
    if (root && root.classList.contains('qh-open') && !root.classList.contains('qh-closing')) render();
  },

  hide() {
    if (!root) return;
    cancelClose();
    clearTimeout(toast.timer);
    const toastEl = root.querySelector('.qh-toast');
    if (toastEl) toastEl.className = 'qh-toast';
    ui.questEditRewards = false;
    ui.confirmDeleteTrait = '';
    ui.confirmDeleteLore = '';
    ui.confirmDeleteNote = '';
    ui.confirmIgnoreQuest = '';
    ui.confirmDisableBond = '';
    ui.confirmAbandonBond = false;
    ui.mobileBondDetailOpen = false;
    ui.mobileExpandedQuestKey = '';
    ui.mobileLoreView = 'overview';
    ui.boardSubPage = '';
    ui.prefsDraft = null;
    ui.prefsDetailOpen = false;
    clearCustomPresetPanelUi();
    ui.focusDraftText = null;
    ui.focusDraftMode = null;
    ui.verDraftText = null;
    ui.verAdvancedOpen = false;
    ui.bondMinAffDraft = null;
    focusComposing = false;
    verComposing = false;
    bondSearchComposing = false;
    clearBondAffCommitTimer();
    pendingDeferredRefresh = false;
    clearReceiptRetry();
    root.classList.remove('qh-open');
  },

  resetForChatChange() {
    chatEpoch += 1;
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
    ui.bondDisabledOpen = false;
    ui.confirmDisableBond = '';
    ui.confirmAbandonBond = false;
    ui.boardSubPage = '';
    ui.prefsDraft = null;
    ui.prefsDetailOpen = false;
    ui.prefsResetDismissed = false;
    clearCustomPresetPanelUi();
    ui.focusDraftText = null;
    ui.focusDraftMode = null;
    ui.verDraftText = null;
    ui.verAdvancedOpen = false;
    focusComposing = false;
    verComposing = false;
    bondSearchComposing = false;
    clearBondAffCommitTimer();
    pendingDeferredRefresh = false;
    receiptMarkAttemptKey = '';
    markingReceipts = false;
    receiptMarkGen = 0;
    lastAttemptChatCount = null;
    clearReceiptRetry();
    ui.worldbookInfo = null;
    ui.worldbookState = 'idle';
    worldbookFetchPromise = null;
    worldbookFetchSeq += 1;
    clearTimeout(toast.timer);
    if (root) {
      const toastEl = root.querySelector('.qh-toast');
      if (toastEl) toastEl.className = 'qh-toast';
    }
  },

  syncTheme(pref) {
    ui.themePref = pref !== undefined ? writeThemePref(null, pref) : readThemePref(host.readStorage);
    const resolved = applyTheme(ui.themePref);
    if (root && root.classList.contains('qh-open') && ui.activeTab === 'settings') {
      render();
    }
    return resolved;
  },
};

window.questHelperPanel = app;

export function mount(options = {}) {
  if (mounted && root && root.isConnected) {
    render();
    if (options.autoOpen) app.open();
    return app;
  }
  const container = options.container || document.body;
  migrateLegacyQuestPrefsStorage(host.readStorage, host.writeStorage);
  root = buildShell();
  ui.entryMode = readEntryMode(host.readStorage);
  ui.motionEnabled = readMotionEnabled(host.readStorage);
  ui.themePref = readThemePref(host.readStorage);
  ui.rewardDisplayMode = readRewardDisplayMode(host.readStorage);
  root.classList.toggle('qh-no-motion', !ui.motionEnabled);
  applyTheme(ui.themePref);
  container.append(root);
  if (!mounted) {
    document.addEventListener('keydown', (e) => {
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === 'Escape' && root && root.classList.contains('qh-open') && !root.classList.contains('qh-closing')) {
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
            const tabBtn = root.querySelector(`.qh-tab[data-tab="${backTab}"]`);
            if (tabBtn) host.safeFocus(tabBtn);
          }
          return;
        }
        if (ui.confirmDeleteTrait || ui.confirmDeleteLore || ui.confirmDeleteNote || ui.confirmIgnoreQuest) {
          ui.confirmDeleteTrait = '';
          ui.confirmDeleteLore = '';
          ui.confirmDeleteNote = '';
          ui.confirmIgnoreQuest = '';
          render();
          return;
        }
        app.close();
      }
    });

    const onViewportChange = () => {
      if (!root || !root.classList.contains('qh-open')) return;
      const nowCompact = isCompactViewport();
      if (nowCompact !== lastCompactState) {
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

    mounted = true;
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
