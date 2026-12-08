// 面板共享状态存储、宿主数据读取及通用写回封装。

import { DATA } from '../data.js';
import { effectiveChatCount, CORE_NAME, SPEAKER } from '../state.js';
import { BOND_MIN_AFFECTION_DEFAULT, normalizeBondViewMode, readBondLockEnabled, readBondMinAffection } from '../bond.js';
import { commit, generating } from '../commit.js';
import * as host from '../host.js';
import { ENTRY_MODES, readClueNotifyEnabled, readEntryMode } from '../entryMode.js';
import { readMotionEnabled } from '../motionPref.js';
import { THEME_PREFS, readThemePref, resolveTheme } from '../themePref.js';
import { REWARD_DISPLAY_MODES, readRewardDisplayMode } from '../rewardDisplay.js';
import { DEFAULT_SCRIPT_REF, readScriptRef } from '../scriptRef.js';
import { isQuestPrefsResetNoticeDismissed } from '../questPrefs.js';

export const QUEST_SEEN_KEY = 'quest_helper_seen_progress_v1';
export const DIARY_SEEN_KEY = 'quest_helper_seen_diary_v1';
export const TAG_CHECK_TTL_MS = 5 * 60 * 1000;
export const TABS = [
  { id: 'board', label: '委托板', shortLabel: '委托' },
  { id: 'bond', label: '羁绊任务', shortLabel: '羁绊' },
  { id: 'lore', label: '风物志', shortLabel: '风物' },
  { id: 'diary', label: '冒险日记', shortLabel: '日记' },
  { id: 'settings', label: '设置', shortLabel: '设置' },
];

export const ui = {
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


export const ps = {
  tagFetchPromise: null,
  worldbookFetchPromise: null,
  worldbookFetchSeq: 0,
  root: null,
  app: null,
  mounted: false,
  busy: false,
  busySince: 0,
  busyToken: 0,
  sweeping: false,
  markingReceipts: false,
  receiptMarkAttemptKey: '',
  chatEpoch: 0,
  receiptMarkGen: 0,
  lastAttemptChatCount: null,
  receiptRetryTimer: 0,
  receiptRetryCount: 0,
  focusComposing: false,
  verComposing: false,
  bondSearchComposing: false,
  bondAffCommitTimer: 0,
  bondAffCommitSeq: 0,
  pendingDeferredRefresh: false,
  lastRenderedTab: 'board',
  lastCompactState: false,
  _renderFn: null,
  _switchTabFn: null,
  _jumpToDiaryFn: null,
  _syncVersionControlsFn: null,
  _refreshWorldbookStatusFn: null,
  _refreshLatestTagFn: null,
};

export const render = (options) => ps._renderFn?.(options);
export const switchTab = (nextTab, opts) => ps._switchTabFn?.(nextTab, opts);
export const jumpToDiary = (diaryIndex) => ps._jumpToDiaryFn?.(diaryIndex);
export const syncVersionControls = () => ps._syncVersionControlsFn?.();
export const refreshWorldbookStatus = () => ps._refreshWorldbookStatusFn?.();
export const refreshLatestTag = (opts) => ps._refreshLatestTagFn?.(opts);

export function clearReceiptRetry() {
  ps.receiptRetryCount = 0;
  clearTimeout(ps.receiptRetryTimer);
  ps.receiptRetryTimer = 0;
}

export function clearBondAffCommitTimer() {
  ps.bondAffCommitSeq += 1;
  clearTimeout(ps.bondAffCommitTimer);
  ps.bondAffCommitTimer = 0;
}

export async function copyTextToClipboard(text) {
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

export function isCompactViewport() {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return (
    window.matchMedia('(max-width: 768px)').matches ||
    window.matchMedia('(max-height: 540px) and (orientation: landscape)').matches
  );
}

export function clearCustomPresetPanelUi() {
  ui.custPresetPanel = '';
  ui.custPresetNameDraft = '';
  ui.custRenamingId = '';
  ui.custExportMode = 'single';
  ui.custIoText = '';
  ui.custIoError = '';
  ui.custConfirmDeleteId = '';
}

export function downloadJsonTextFile(filename, content) {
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

export function resetTransientFocusUi({ focusToggle = false, collapse = true } = {}) {
  if (collapse) ui.boardSubPage = '';
  ui.focusDraftText = null;
  ui.focusDraftMode = null;
  ui.prefsDraft = null;
  ui.prefsDetailOpen = false;
  clearCustomPresetPanelUi();
  ps.focusComposing = false;
  ps.pendingDeferredRefresh = false;
  render({ force: true, skipInputRestore: true, resetScroll: collapse });
  if (focusToggle && ps.root) {
    const toggleBtn = ps.root.querySelector('.qh-focus-toggle');
    if (toggleBtn && typeof toggleBtn.focus === 'function') host.safeFocus(toggleBtn);
  }
}

export function exitCustDetailToLevel2({ restoreFocus = true } = {}) {
  ui.prefsDetailOpen = false;
  clearCustomPresetPanelUi();
  render({ resetScroll: true });
  if (restoreFocus && !host.isCoarsePointer?.() && ps.root) {
    const entryBtn = ps.root.querySelector('.qh-cust-detail-entry');
    if (entryBtn && typeof entryBtn.focus === 'function') host.safeFocus(entryBtn);
  }
}

// ---------------------------------------------------------------------------
// 宿主读取与已阅存储
// ---------------------------------------------------------------------------

export function chatArray() {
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

export function lastFloor() {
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

export function chatCount() {
  return effectiveChatCount(chatArray());
}

export function lastNonSystemMessage(chat) {
  if (!Array.isArray(chat)) return null;
  for (let i = chat.length - 1; i >= 0; i -= 1) {
    const msg = chat[i];
    if (msg && !msg.is_system) return msg;
  }
  return null;
}

export function lastSwipeId(chat) {
  return lastNonSystemMessage(chat)?.swipe_id ?? '';
}

export function tailMesDigest(chat) {
  const raw = lastNonSystemMessage(chat)?.mes;
  const mes = typeof raw === 'string' ? raw : String(raw ?? '');
  return `${mes.length}:${mes.slice(0, 24)}`;
}

export function currentStat() {
  try {
    return host.readStat() || {};
  } catch {
    return {};
  }
}

export function currentGeoData() {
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

export function currentEventHooks() {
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

export function seenProgressKey() {
  const cid = host.readChatId();
  return cid ? `${QUEST_SEEN_KEY}:${cid}` : QUEST_SEEN_KEY;
}

export function markSeenProgress(sig) {
  if (!sig) return;
  host.writeStorage(seenProgressKey(), sig);
}

export function seenDiaryKey() {
  const cid = host.readChatId();
  return cid ? `${DIARY_SEEN_KEY}:${cid}` : DIARY_SEEN_KEY;
}

export function readSeenDiary() {
  return host.readStorage(seenDiaryKey());
}

export function markSeenDiary(sig) {
  if (!sig) return;
  host.writeStorage(seenDiaryKey(), sig);
}

// ---------------------------------------------------------------------------
// Toast 与写操作
// ---------------------------------------------------------------------------

export function toast(message, kind = '') {
  if (!ps.root) return;
  const node = ps.root.querySelector('.qh-toast');
  if (!node) return;
  node.textContent = message;
  node.className = `qh-toast show ${kind}`;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => {
    node.className = 'qh-toast';
  }, 2600);
}

export async function run(label, action, { redraw = true, after } = {}) {
  if (ps.busy) {
    if (Date.now() - ps.busySince < 8000) {
      toast('上一次操作还在处理，稍等一下', 'err');
      return;
    }
    ps.busy = false;
  }
  if (generating()) {
    toast('正在生成回复，等这一轮结束再操作', 'err');
    return;
  }
  ps.busy = true;
  ps.busySince = Date.now();
  const myToken = ++ps.busyToken;
  const expectedChatId = host.readChatId?.() || '';
  try {
    const result = await commit(action, { core: CORE_NAME, speaker: SPEAKER, redraw, expectedChatId });
    if (result && result.error) {
      toast(result.error, 'err');
    } else {
      if (typeof after === 'function') after();
      toast((result && result.done) || label, 'ok');
      render();
      ps.app?.onUnreadSync?.();
    }
  } catch (error) {
    toast(`操作失败：${error && error.message ? error.message : error}`, 'err');
  } finally {
    if (ps.busyToken === myToken) ps.busy = false;
  }
}

// ---------------------------------------------------------------------------
// 任务辅助逻辑
// ---------------------------------------------------------------------------

export function buildQuestDraft(item) {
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

export function questCatClass(category) {
  if (category === '剧情任务') return 'is-story';
  if (category === '本地主线') return 'is-local';
  return 'is-side';
}

export function questKeyOf(item) {
  return String(item?.id || item?.title || '');
}

export function applyTheme(pref = ui.themePref) {
  const resolved = resolveTheme(pref, typeof window !== 'undefined' ? window.matchMedia?.bind(window) : null);
  if (ps.root) ps.root.dataset.theme = resolved;
  if (typeof document !== 'undefined' && document.documentElement) {
    document.documentElement.dataset.qhTheme = resolved;
    document.documentElement.style.colorScheme = resolved;
  }
  return resolved;
}