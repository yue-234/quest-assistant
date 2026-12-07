// 独立任务助手主入口。挂载 iframe 面板、可拖动悬浮球与后台静默维护。
// 全局暴露 window.QuestHelperApp（open / close / stop），与任何命定核心完全隔离。
// 项目地址：https://github.com/yue-234/quest-assistant

import { PANEL_CSS, PANEL_JS } from 'quest-helper:panel';
import { BOARD_KEY, CORE_NAME, SPEAKER, effectiveChatCount, normalizeQuestFocus, readState } from './state.js';
import {
  hasPendingMaintenance,
  maintainQuestBoard,
} from './actions.js';
import {
  clearReplySettle,
  commit,
  generating,
  markMvuSettled,
  markReplyReceived,
  replySettleRemainingMs,
} from './commit.js';
import { SCRIPT_VERSION, WORLDBOOK_VERSION } from './data.js';
import * as host from './host.js';
import { mountFab } from './fab.js';
import { mountWand } from './wand.js';
import { ENTRY_MODES, normalizeEntryMode, readClueNotifyEnabled, readEntryMode, writeEntryMode } from './entryMode.js';
import { readMotionEnabled } from './motionPref.js';
import {
  hasChatPrefsSeeded,
  isDefaultQuestGenPrefs,
  markChatPrefsSeeded,
  markQuestPrefsResetNotice,
  migrateLegacyQuestPrefsStorage,
  readStoredQuestPrefs,
} from './questPrefs.js';
import { THEME_PREFS, normalizeThemePref, readThemePref, resolveTheme, writeThemePref } from './themePref.js';
import {
  clampPendingBond50Stat,
  enforceBond50OnMvuEnded,
  filterBondAffectionCommands,
  readBondLockEnabled,
} from './bond.js';
import { buildNotesSnapshot, countAllUnreadNotes, diffNotesSnapshots, readNotesSeen } from './notesSeen.js';
import { readHiddenChains } from './hiddenChains.js';
import {
  DEFAULT_SCRIPT_REF,
  fetchScriptByRef,
  isMutableScriptRef,
  normalizeScriptRef,
  parseSemverTag,
  persistHostScriptRef,
  readScriptRef,
  resolveSwitchMinVersion,
  scanHostScriptEntry,
  writeScriptRef,
} from './scriptRef.js';
import {
  FRAME_ID,
  FRAME_STYLE,
  FRAME_STYLE_ID,
  ensureFrameHostStyle,
  readSafeProp,
  resolveHostWindow,
  setFrameVisible,
  syncFrameBox as syncFrameBoxElement,
} from './frameLayout.js';

const QUEST_SEEN_KEY = 'quest_helper_seen_progress_v1';
const DIARY_SEEN_KEY = 'quest_helper_seen_diary_v1';

function hostWindow() {
  return resolveHostWindow(window);
}

function panelDocument() {
  return `<!DOCTYPE html><html lang="zh-CN" style="overscroll-behavior:none;overflow:hidden"><head><meta charset="utf-8">` +
    `<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">` +
    `<title>任务情报</title><style>${PANEL_CSS}</style></head>` +
    `<body style="margin:0;padding:0;background:transparent;overflow:hidden;overscroll-behavior:none"><script>${PANEL_JS}</script></body></html>`;
}

let stops = [];
let api = null;
let selfSwitchingPromise = null;
let selfSwitchEpoch = 0;
let uiHandoffSeq = 0;

export function start() {
  if (api) return api;

  const win = hostWindow();
  const doc = win.document;
  try {
    Object.defineProperty(win, '__qhSandboxHelper', {
      value: (name) => (typeof globalThis[name] === 'function' ? globalThis[name] : null),
      configurable: true,
      enumerable: false,
      writable: true,
    });
  } catch {
    /* 忽略受限宿主 */
  }

  let duplicateScriptDetected = false;
  let duplicatePrevVersion = '';
  if (win.QuestHelperApp) {
    duplicateScriptDetected = true;
    duplicatePrevVersion = String(win.QuestHelperApp.version || '').trim();
    try {
      win.QuestHelperApp.stop();
    } catch {
      /* 忽略 */
    }
  }

  let frame = null;
  let ready = null;
  let lastFocus = null;
  let stopped = false;
  let panelOpened = false;
  let lastUnread = false;
  let lastClueQuests = [];
  let lastNotesSnapshot = null;
  let lastNotesChatId = '';
  migrateLegacyQuestPrefsStorage(host.readStorage, host.writeStorage);
  let entryMode = readEntryMode(host.readStorage);
  let clueNotifyEnabled = readClueNotifyEnabled(host.readStorage);
  let motionEnabled = readMotionEnabled(host.readStorage);
  let themePref = readThemePref(host.readStorage);
  let bondLockEnabled = readBondLockEnabled(host.readStorage);
  let lastMvuBeforeCache = null;
  let pendingBondClamp = null;
  let entryControl = null;
  const resolvedTheme = () => resolveTheme(themePref, typeof win.matchMedia === 'function' ? (q) => win.matchMedia(q) : null);

  const toast = (message, kind = 'error') => {
    const t = win.toastr;
    if (!t) return;
    const fn = t[kind] || t.info;
    if (typeof fn === 'function') fn(message);
  };

  const readHostChat = () => {
    try {
      const st = readSafeProp(win, 'SillyTavern') || readSafeProp(readSafeProp(win, 'parent'), 'SillyTavern');
      if (!st) return null;
      const ctxChat = typeof st.getContext === 'function' ? st.getContext()?.chat : null;
      if (Array.isArray(ctxChat)) return ctxChat;
      if (Array.isArray(st.chat)) return st.chat;
    } catch {
      /* 忽略 */
    }
    return null;
  };

  const readHostGeoData = () => host.readGeoData?.() ?? null;

  const readHostEventHooks = () => host.readEventHooks?.() ?? null;

  const readHostFloor = () => host.readLastFloor?.() ?? null;

  const syncFrameBox = () => {
    if (stopped || !panelOpened) return;
    syncFrameBoxElement(win, doc, frame);
  };

  const ensureFrame = () => {
    if (frame && frame.isConnected && ready) return frame;
    if (!doc.body) return null;
    ensureFrameHostStyle(doc);
    doc.getElementById(FRAME_ID)?.remove();
    const el = doc.createElement('iframe');
    el.id = FRAME_ID;
    el.setAttribute('style', FRAME_STYLE);
    el.setAttribute('title', '任务情报');

    const wait = new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('任务情报面板加载超时，请刷新页面再试')), 15000);
      el.addEventListener(
        'load',
        () => {
          clearTimeout(timer);
          try {
            if (panelOpened) syncFrameBox();
            resolve(el.contentWindow.questHelperPanel || null);
          } catch (error) {
            reject(error);
          }
        },
        { once: true },
      );
    });

    el.srcdoc = panelDocument();
    (doc.documentElement || doc.body).append(el);
    frame = el;
    ready = wait;
    return frame;
  };

  let openSeq = 0;
  let pendingSelfBoot = null;
  let pendingBootTimer = 0;

  const applyPendingSelfBoot = () => {
    if (!pendingSelfBoot || stopped || win.__QuestHelperRemoteLoader) return false;
    if (generating() || panelOpened) return false;
    const nextBoot = pendingSelfBoot;
    pendingSelfBoot = null;
    try {
      win.__QuestHelperSelfBoot = { ref: nextBoot.ref, origin: nextBoot.origin };
      stop();
      (0, eval)(nextBoot.code);
      return true;
    } catch {
      return false;
    }
  };

  const hide = (closeOpts = {}) => {
    openSeq += 1;
    if (!frame) return;
    panelOpened = false;
    setFrameVisible(frame, false);
    entryControl?.setHidden(false);
    syncEntryUnread(null, { allowBubble: false, preferredQuest: closeOpts?.lastClueQuest || null });
    try {
      frame.contentWindow.questHelperPanel?.hide();
    } catch {
      /* 忽略 */
    }
    if (closeOpts?.focusInputBox) {
      host.focusInput?.();
      lastFocus = null;
      if (pendingSelfBoot) {
        clearTimeout(pendingBootTimer);
        pendingBootTimer = setTimeout(() => {
          pendingBootTimer = 0;
          applyPendingSelfBoot();
        }, 0);
      }
      return;
    }
    if (lastFocus) {
      const tag = String(lastFocus.tagName || '').toUpperCase();
      const isTextControl = tag === 'INPUT' || tag === 'TEXTAREA' || !!lastFocus.isContentEditable;
      if (!(isTextControl && host.isCoarsePointer?.())) {
        host.safeFocus?.(lastFocus);
      }
    }
    lastFocus = null;
    if (pendingSelfBoot) {
      clearTimeout(pendingBootTimer);
      pendingBootTimer = setTimeout(() => {
        pendingBootTimer = 0;
        applyPendingSelfBoot();
      }, 0);
    }
  };

  const consumeUiHandoff = () => {
    try {
      const handoff = win.__QuestHelperUiHandoff;
      if (!handoff || typeof handoff !== 'object') return null;
      delete win.__QuestHelperUiHandoff;
      if (handoff.at && Date.now() - handoff.at > 30000) return null;
      return handoff;
    } catch {
      return null;
    }
  };

  const saveUiHandoff = (payload) => {
    const token = `${Date.now()}_${++uiHandoffSeq}`;
    try {
      win.__QuestHelperUiHandoff = { ...payload, token, at: Date.now() };
    } catch {
      /* 忽略 */
    }
    return token;
  };

  const clearUiHandoff = (token = '') => {
    if (!token) return;
    try {
      if (win.__QuestHelperUiHandoff?.token === token) {
        delete win.__QuestHelperUiHandoff;
      }
    } catch {
      /* 忽略 */
    }
  };

  // getScriptId / getIframeName 只能从当前脚本自身作用域读取，切勿从宿主父窗口误读
  const getOwnScriptIdFn = () => (typeof globalThis.getScriptId === 'function' ? globalThis.getScriptId : null);
  const getOwnIframeNameFn = () => (typeof globalThis.getIframeName === 'function' ? globalThis.getIframeName : null);

  const scanHostScript = () => scanHostScriptEntry({
    getScriptIdFn: getOwnScriptIdFn(),
    getIframeNameFn: getOwnIframeNameFn(),
    getScriptTreesFn: host.helper('getScriptTrees'),
  });

  const persistHostScript = async (targetRef) => {
    const res = await persistHostScriptRef(targetRef, {
      getScriptIdFn: getOwnScriptIdFn(),
      getIframeNameFn: getOwnIframeNameFn(),
      getScriptTreesFn: host.helper('getScriptTrees'),
      updateScriptTreesWithFn: host.helper('updateScriptTreesWith'),
    });
    const isOffline = Boolean(win.__QuestHelperOfflineBundle || globalThis.__QuestHelperOfflineBundle);
    if (res?.ok && !win.__QuestHelperRemoteLoader && !isOffline && readScriptRef(host.readStorage)) {
      writeScriptRef(host.writeStorage, '');
    }
    return res;
  };

  const open = async (openOpts = null) => {
    const mySeq = ++openSeq;
    const el = ensureFrame();
    if (!el) {
      toast('页面还没准备好，稍后再试');
      return;
    }
    const handoff = !openOpts ? consumeUiHandoff() : null;
    const effectiveOpenOpts = openOpts || (handoff ? { tab: handoff.tab, notice: handoff.notice } : undefined);
    lastFocus = doc.activeElement;
    try {
      let panel = null;
      try {
        panel = el.contentWindow.questHelperPanel || null;
      } catch {
        panel = null;
      }
      if (!panel) panel = await ready;
      if (stopped || mySeq !== openSeq) return;
      if (!panel) throw new Error('任务情报面板未初始化');
      panel.onClose = hide;
      panel.onEntryModeChange = (nextMode) => mountActiveEntry(nextMode);
      panel.onClueNotifyChange = (enabled) => {
        clueNotifyEnabled = !!enabled;
        entryControl?.setClueNotifyEnabled?.(clueNotifyEnabled);
      };
      panel.onMotionChange = (enabled) => {
        motionEnabled = !!enabled;
        entryControl?.setMotionEnabled?.(motionEnabled);
      };
      panel.onThemeChange = (nextPref, resolved) => {
        themePref = normalizeThemePref(nextPref);
        entryControl?.setTheme?.(resolved || resolvedTheme());
      };
      panel.onBondLockChange = (enabled) => {
        bondLockEnabled = Boolean(enabled);
      };
      panel.hasPendingBondClamp = () => {
        const curCid = host.readChatId();
        return Boolean(
          pendingBondClamp
          && pendingBondClamp.chars.length > 0
          && (!curCid || !pendingBondClamp.chatId || pendingBondClamp.chatId === curCid),
        );
      };
      panel.onUnreadSync = () => syncEntryUnread();
      panel.getScriptMeta = getScriptMeta;
      panel.scanHostScript = scanHostScript;
      panel.persistHostScript = persistHostScript;
      panel.onScriptRefChange = async (nextRef, switchOpts = {}) => {
        const cleanNext = normalizeScriptRef(nextRef) || DEFAULT_SCRIPT_REF;
        const handoffToken = saveUiHandoff({
          tab: switchOpts?.returnTab || 'settings',
          notice: { kind: 'ok', text: `已切换并运行版本 ${cleanNext}` },
        });
        const loader = win.__QuestHelperRemoteLoader;
        try {
          if (loader && typeof loader.switchRef === 'function') {
            return await loader.switchRef(nextRef, { reopen: true, handoffToken });
          }
          return await switchSelfRef(nextRef, { reopen: true, handoffToken });
        } catch (err) {
          clearUiHandoff(handoffToken);
          throw err;
        }
      };
      panelOpened = true;
      setFrameVisible(el, true);
      syncFrameBox();
      if (typeof win.requestAnimationFrame === 'function') {
        win.requestAnimationFrame(() => syncFrameBox());
      }
      entryControl?.setHidden(true);
      try {
        doc.defaultView?.focus();
        el.contentWindow?.focus();
      } catch {
        /* 忽略 */
      }
      panel.open(effectiveOpenOpts || undefined);
    } catch (error) {
      if (!stopped && frame === el && !panelOpened) {
        el.remove();
        frame = null;
        ready = null;
        entryControl?.setHidden(false);
      }
      if (stopped || mySeq !== openSeq) return;
      panelOpened = false;
      toast(`任务情报板打不开：${error && error.message ? error.message : error}`);
    }
  };

  const close = (closeOpts) => hide(closeOpts);

  const hasOwnOffline = Boolean(globalThis.__QuestHelperOfflineBundle);
  const getScriptMeta = () => {
    const loader = win.__QuestHelperRemoteLoader;
    const selfBoot = win.__QuestHelperSelfBoot;
    const remoteManaged = !!(loader && typeof loader.switchRef === 'function');
    const hasWinOffline = Boolean(win.__QuestHelperOfflineBundle);
    const offlineBundle = hasOwnOffline || (hasWinOffline && !remoteManaged);
    const dualLoaderConflict = remoteManaged && (hasOwnOffline || hasWinOffline);
    const isolateOverride = offlineBundle || (remoteManaged && loader?.defaultRef !== 'main');
    const loadedRef = hasOwnOffline
      ? (selfBoot?.ref || SCRIPT_VERSION)
      : (loader?.loadedRef || selfBoot?.ref || SCRIPT_VERSION);
    return {
      runtimeVerified: true,
      remoteManaged,
      offlineBundle,
      duplicateScriptDetected,
      duplicatePrevVersion,
      dualLoaderConflict,
      canSwitchVersion: true,
      scriptVersion: SCRIPT_VERSION,
      worldbookVersion: WORLDBOOK_VERSION,
      defaultRef: loader?.defaultRef || DEFAULT_SCRIPT_REF,
      loadedRef,
      loadedOrigin: hasOwnOffline ? (selfBoot?.origin || '') : (loader?.loadedOrigin || selfBoot?.origin || ''),
      overrideRef: isolateOverride ? '' : readScriptRef(host.readStorage),
      selfBooted: !remoteManaged && !!selfBoot?.ref,
    };
  };

  const switchSelfRef = async (nextRef, { reopen = false, handoffToken = '' } = {}) => {
    if (selfSwitchingPromise) {
      throw new Error('正在切换脚本版本，请稍等片刻');
    }
    const myEpoch = ++selfSwitchEpoch;
    const runSwitch = (async () => {
      const normalized = normalizeScriptRef(nextRef);
      const targetRef = normalized || DEFAULT_SCRIPT_REF;
      const isOffline = Boolean(win.__QuestHelperOfflineBundle || globalThis.__QuestHelperOfflineBundle);
      const prevOverride = readScriptRef(host.readStorage);
      const prevSelfBoot = win.__QuestHelperSelfBoot;
      const prevBootstrappedRef = win.__QuestHelperBootstrappedRef;
      const allowDowngrade = Boolean(parseSemverTag(targetRef));
      const minVer = resolveSwitchMinVersion({
        targetRef,
        currentVersion: SCRIPT_VERSION,
        loadedRef: win.__QuestHelperSelfBoot?.ref || '',
        defaultRef: win.__QuestHelperRemoteLoader?.defaultRef || DEFAULT_SCRIPT_REF,
      });
      const result = await fetchScriptByRef(targetRef, {
        fetchFn: win.fetch || globalThis.fetch,
        readStorage: host.readStorage,
        writeStorage: host.writeStorage,
        currentVersion: minVer,
        allowDowngrade,
      });
      if (stopped || myEpoch !== selfSwitchEpoch) {
        clearUiHandoff(handoffToken);
        throw new Error('脚本版本切换已取消');
      }
      if (!isOffline) {
        const storedRef = !win.__QuestHelperRemoteLoader
          ? targetRef
          : (normalized === DEFAULT_SCRIPT_REF ? '' : normalized);
        writeScriptRef(host.writeStorage, storedRef);
      }
      win.__QuestHelperSelfBoot = { ref: result.ref, origin: result.origin };
      win.__QuestHelperBootstrappedRef = result.ref;
      stop({ preserveOfflineFlag: isOffline });
      try {
        (0, eval)(result.code);
        if (reopen && win.QuestHelperApp && typeof win.QuestHelperApp.open === 'function') {
          void win.QuestHelperApp.open();
        }
      } catch (error) {
        if (!isOffline) writeScriptRef(host.writeStorage, prevOverride);
        if (prevSelfBoot) win.__QuestHelperSelfBoot = prevSelfBoot;
        else delete win.__QuestHelperSelfBoot;
        if (prevBootstrappedRef !== undefined) win.__QuestHelperBootstrappedRef = prevBootstrappedRef;
        else delete win.__QuestHelperBootstrappedRef;
        saveUiHandoff({
          tab: 'settings',
          notice: { kind: 'err', text: `脚本版本切换失败，已回退原版本：${error && error.message ? error.message : error}` },
        });
        start();
        if (reopen && win.QuestHelperApp && typeof win.QuestHelperApp.open === 'function') {
          void win.QuestHelperApp.open();
        }
        toast(`脚本版本切换失败，已回退原版本：${error && error.message ? error.message : error}`);
        throw error;
      }
      return { ref: result.ref, origin: result.origin };
    })();
    selfSwitchingPromise = runSwitch.finally(() => {
      selfSwitchingPromise = null;
    });
    return selfSwitchingPromise;
  };

  const mountActiveEntry = (mode = entryMode) => {
    const prevMode = entryMode;
    const nextMode = normalizeEntryMode(mode);
    const wasFab = entryControl && prevMode !== ENTRY_MODES.WAND;
    const isFab = nextMode !== ENTRY_MODES.WAND;
    entryMode = nextMode;
    if (wasFab && isFab) {
      // 在「手记+线索栏」与「极简手记」间热切，无需销毁重建 DOM
      entryControl.setQuickBarEnabled?.(nextMode === ENTRY_MODES.FAB);
      entryControl.setClueNotifyEnabled?.(clueNotifyEnabled);
      return entryMode;
    }
    entryControl?.destroy();
    entryControl = null;
    entryControl = entryMode === ENTRY_MODES.WAND
      ? mountWand(doc, win, { onOpen: () => void open() })
      : mountFab(doc, win, {
          onOpen: () => void open(),
          onOpenNotes: (target) => {
            const questKey = typeof target === 'string' ? target : String(target?.questKey || '').trim();
            const notesKey = typeof target === 'object' && target ? String(target.notesKey || '').trim() : '';
            void open({ tab: 'board', questKey, notesKey, subTab: 'notes' });
          },
          quickBarEnabled: entryMode === ENTRY_MODES.FAB,
          clueNotifyEnabled,
        });
    entryControl.setHidden(panelOpened);
    entryControl.setUnread(lastUnread);
    entryControl.setMotionEnabled?.(motionEnabled);
    entryControl.setTheme?.(resolvedTheme());
    entryControl.setClueQuests?.(lastClueQuests);
    // 切换入口模式后即时按新模式口径重算红点（如魔法棒模式需纳入行动笔记未读）
    if (lastNotesSnapshot !== null) syncEntryUnread(null, { allowBubble: false });
    return entryMode;
  };

  const seenProgressKey = () => {
    const cid = host.readChatId();
    return cid ? `${QUEST_SEEN_KEY}:${cid}` : QUEST_SEEN_KEY;
  };

  const seenDiaryKey = () => {
    const cid = host.readChatId();
    return cid ? `${DIARY_SEEN_KEY}:${cid}` : DIARY_SEEN_KEY;
  };

  const buildClueQuestsList = (items = []) => {
    if (!Array.isArray(items) || !items.length) return [];
    const list = [];
    for (let i = 0; i < items.length; i += 1) {
      const it = items[i];
      if (!it || !Array.isArray(it.notes) || it.notes.length === 0) continue;
      list.push({
        questKey: String(it.id || it.title || '').trim(),
        notesKey: String(it.notesKey || it.stableNoteId || it.id || '').trim(),
        title: String(it.displayTitle || it.title || '').trim() || '未命名委托',
        noteCount: it.notes.length,
        noteCounts: it.noteCounts && typeof it.noteCounts === 'object' ? { ...it.noteCounts } : null,
        accepted: !!(it.accepted || it.fromFormalOnly),
        order: i,
      });
    }
    list.sort((a, b) => Number(b.accepted) - Number(a.accepted) || a.order - b.order);
    return list;
  };

  const syncEntryUnread = (statOverride = null, { allowBubble = false, preferredQuest = null } = {}) => {
    try {
      const stat = statOverride || host.readStat();
      if (!stat || typeof stat !== 'object') {
        lastUnread = false;
        lastClueQuests = [];
        entryControl?.setUnread(false);
        entryControl?.setClueQuests?.([]);
        return;
      }
      // 切聊天或无变量楼层瞬间读到空对象 {} 时视为变量未就绪，不覆盖已有线索基线以免后续全量误弹旧线索气泡；
      // 若此时刚切换聊天或尚未建基线，仍同步清空旧聊天残留的抽屉列表避免跨档串显
      const isUninitializedEmptyStat = !('事件' in stat) && !('主角' in stat) && Object.keys(stat).length === 0;
      if (isUninitializedEmptyStat) {
        const curChatId = String(host.readChatId?.() || '');
        if (lastNotesSnapshot === null || curChatId !== lastNotesChatId) {
          lastClueQuests = [];
          entryControl?.setClueQuests?.([]);
        }
        lastUnread = false;
        entryControl?.setUnread(false);
        return;
      }
      const chat = readHostChat();
      const curChatId = String(host.readChatId?.() || '');
      const hiddenChains = readHiddenChains(host.readStorage, curChatId);
      const st = readState(stat, {
        floor: readHostFloor(),
        chatCount: chat ? chat.length : null,
        geoData: readHostGeoData(),
        eventHooks: readHostEventHooks(),
        hiddenChains,
        chat,
        nullCore: host.isNullCore(),
        bondLockEnabled,
      });
      const qb = st && st.questBoard ? st.questBoard : null;
      const sig = qb ? (qb.progressSignature || '') : '';
      const seen = host.readStorage(seenProgressKey());
      const progressUnread = !!(sig && sig !== seen);
      const receiptUnread = !!(qb && (qb.unreadReceiptCount || 0) > 0);
      const diarySig = qb ? (qb.diarySignature || '') : '';
      const seenDiary = host.readStorage(seenDiaryKey());
      const diaryUnread = !!(diarySig && diarySig !== seenDiary);
      // 悬浮入口由数秒自动淡出的轻量气泡提示新线索，不再点亮常驻红点；
      // 魔法棒入口无外部气泡通道，保留其菜单内线索未读提示避免失联
      const notesUnread = entryMode === ENTRY_MODES.WAND && qb
        ? countAllUnreadNotes(readNotesSeen(host.readStorage, host.readChatId()), qb.items) > 0
        : false;
      lastUnread = progressUnread || receiptUnread || diaryUnread || notesUnread;
      entryControl?.setUnread(lastUnread);

      const items = Array.isArray(qb?.items) ? qb.items : [];
      const hiddenItems = Array.isArray(qb?.hiddenEventChains) ? qb.hiddenEventChains : [];
      // 气泡差分仅针对当前可见 items（绝不为已隐藏事件链弹气泡），基线快照则保留全量指纹防止恢复显示时将旧笔记误判为新增
      const visibleSnapshot = buildNotesSnapshot(items);
      const fullSnapshot = hiddenItems.length ? buildNotesSnapshot([...items, ...hiddenItems]) : visibleSnapshot;
      const clueQuests = buildClueQuestsList(items);
      lastClueQuests = clueQuests;

      const prefOpts = preferredQuest && (preferredQuest.questKey || preferredQuest.notesKey)
        ? {
            preferredQuestKey: String(preferredQuest.questKey || '').trim(),
            preferredNotesKey: String(preferredQuest.notesKey || '').trim(),
          }
        : undefined;

      if (lastNotesSnapshot === null || curChatId !== lastNotesChatId) {
        lastNotesChatId = curChatId;
        lastNotesSnapshot = fullSnapshot;
        entryControl?.setClueQuests?.(clueQuests, prefOpts);
        return;
      }

      const diff = diffNotesSnapshots(lastNotesSnapshot, visibleSnapshot);
      lastNotesSnapshot = fullSnapshot;
      if (allowBubble && diff.hasChange) {
        entryControl?.setClueQuests?.(clueQuests, {
          preferredQuestKey: diff.primaryQuestKey,
          preferredNotesKey: diff.primaryNotesKey,
        });
        if (!panelOpened && clueNotifyEnabled) {
          entryControl?.showClueBubble?.({
            text: diff.text,
            questKey: diff.primaryQuestKey,
            notesKey: diff.primaryNotesKey,
          });
        }
      } else {
        entryControl?.setClueQuests?.(clueQuests, prefOpts);
      }
    } catch {
      lastUnread = false;
      lastClueQuests = [];
      entryControl?.setUnread(false);
      entryControl?.setClueQuests?.([]);
    }
  };

  mountActiveEntry(entryMode);
  syncEntryUnread();

  const onViewportResize = () => syncFrameBox();
  if (typeof win.addEventListener === 'function') {
    win.addEventListener('resize', onViewportResize);
    win.addEventListener('scroll', onViewportResize, { passive: true });
    stops.push(() => {
      win.removeEventListener('resize', onViewportResize);
      win.removeEventListener('scroll', onViewportResize);
    });
  }
  if (win.visualViewport && typeof win.visualViewport.addEventListener === 'function') {
    win.visualViewport.addEventListener('resize', onViewportResize);
    win.visualViewport.addEventListener('scroll', onViewportResize);
    stops.push(() => {
      win.visualViewport?.removeEventListener?.('resize', onViewportResize);
      win.visualViewport?.removeEventListener?.('scroll', onViewportResize);
    });
  }

  if (typeof win.matchMedia === 'function') {
    const darkMedia = win.matchMedia('(prefers-color-scheme: dark)');
    const onSchemeChange = () => {
      if (themePref !== THEME_PREFS.AUTO) return;
      const resolved = resolvedTheme();
      entryControl?.setTheme?.(resolved);
      try {
        frame?.contentWindow?.questHelperPanel?.syncTheme?.(themePref);
      } catch {
        /* 忽略 */
      }
    };
    if (typeof darkMedia.addEventListener === 'function') {
      darkMedia.addEventListener('change', onSchemeChange);
      stops.push(() => darkMedia.removeEventListener('change', onSchemeChange));
    } else if (typeof darkMedia.addListener === 'function') {
      darkMedia.addListener(onSchemeChange);
      stops.push(() => darkMedia.removeListener(onSchemeChange));
    }
  }

  // TavernHelper 的 eventOn / tavern_events 按脚本 iframe 注入在当前作用域 globalThis 上
  const winParent = readSafeProp(win, 'parent');
  const events = readSafeProp(globalThis, 'tavern_events')
    || readSafeProp(win, 'tavern_events')
    || readSafeProp(winParent, 'tavern_events');
  const ownEventOn = readSafeProp(globalThis, 'eventOn');
  const winEventOn = readSafeProp(win, 'eventOn');
  const parentEventOn = readSafeProp(winParent, 'eventOn');
  const eventOn = typeof ownEventOn === 'function'
    ? ownEventOn
    : (typeof winEventOn === 'function' ? winEventOn : (typeof parentEventOn === 'function' ? parentEventOn : null));
  const stCtx = (() => {
    try { return win.SillyTavern?.getContext?.() || null; } catch { return null; }
  })();
  const stEvents = events || stCtx?.eventTypes || stCtx?.event_types;
  const stEventSource = stCtx?.eventSource || stCtx?.event_source;
  const listen = (name, handler) => {
    if (!name) return;
    if (typeof eventOn === 'function') {
      try {
        const handle = eventOn(name, handler);
        if (typeof handle === 'function') stops.push(handle);
        else if (handle && typeof handle.stop === 'function') stops.push(() => handle.stop());
        else {
          const ownRemove = readSafeProp(globalThis, 'eventRemoveListener');
          const winRemove = readSafeProp(win, 'eventRemoveListener');
          const parentRemove = readSafeProp(winParent, 'eventRemoveListener');
          const removeListener = typeof ownRemove === 'function'
            ? ownRemove
            : (typeof winRemove === 'function' ? winRemove : (typeof parentRemove === 'function' ? parentRemove : null));
          if (removeListener) stops.push(() => removeListener(name, handler));
        }
      } catch {
        /* 忽略不存在的事件 */
      }
      return;
    }
    if (stEventSource && typeof stEventSource.on === 'function') {
      try {
        stEventSource.on(name, handler);
        if (typeof stEventSource.removeListener === 'function') {
          stops.push(() => stEventSource.removeListener(name, handler));
        } else if (typeof stEventSource.off === 'function') {
          stops.push(() => stEventSource.off(name, handler));
        }
      } catch {
        /* 忽略 */
      }
    }
  };

  let bgTimer = 0;
  let bgSweeping = false;
  let bgCooldownUntil = 0;
  let graceRetry = 0;

  const refreshOpenPanel = (options) => {
    if (!frame) return;
    if (!panelOpened && !(options && options.forceResetReceiptAttempt)) return;
    try {
      frame.contentWindow?.questHelperPanel?.refresh?.(options);
    } catch {
      /* 忽略跨域或卸载态 */
    }
  };

  let pendingAllowBubble = false;

  const runQuestBoardMaintenance = async ({ allowBubble = false } = {}) => {
    if (allowBubble) pendingAllowBubble = true;
    if (generating()) {
      if (graceRetry < 60) {
        graceRetry += 1;
        clearTimeout(bgTimer);
        bgTimer = setTimeout(() => {
          void runQuestBoardMaintenance();
        }, graceRetry <= 20 ? 1500 : 5000);
      }
      return;
    }
    if (bgSweeping) {
      clearTimeout(bgTimer);
      bgTimer = setTimeout(() => {
        void runQuestBoardMaintenance();
      }, 400);
      return;
    }
    const waitMs = bgCooldownUntil - Date.now();
    if (waitMs > 0) {
      clearTimeout(bgTimer);
      bgTimer = setTimeout(() => {
        void runQuestBoardMaintenance();
      }, waitMs + 50);
      return;
    }
    graceRetry = 0;
    const bubbleAllowed = pendingAllowBubble;
    pendingAllowBubble = false;
    let stat;
    try {
      stat = host.readStat();
    } catch {
      return;
    }
    if (!stat || typeof stat !== 'object') return;
    syncEntryUnread(stat, { allowBubble: bubbleAllowed });

    const board = stat['事件'] && stat['事件'][BOARD_KEY];
    const hasBoardObj = Boolean(board && typeof board === 'object');
    const chatSnapshot = readHostChat();
    const curFloor = readHostFloor();
    const curCount = effectiveChatCount(chatSnapshot);
    const curChatId = host.readChatId();
    const hasActivePendingClamp = Boolean(
      pendingBondClamp
      && pendingBondClamp.chars.length > 0
      && (!curChatId || !pendingBondClamp.chatId || pendingBondClamp.chatId === curChatId),
    );
    if (!hasBoardObj && !hasActivePendingClamp) {
      refreshOpenPanel();
      return;
    }

    const settleWaitMs = replySettleRemainingMs({ chatCount: curCount, chatId: curChatId });
    if (settleWaitMs > 0) {
      if (bubbleAllowed) pendingAllowBubble = true;
      clearTimeout(bgTimer);
      bgTimer = setTimeout(() => {
        void runQuestBoardMaintenance();
      }, settleWaitMs + 40);
      return;
    }

    const storedPrefs = readStoredQuestPrefs(host.readStorage);
    const shouldSeedPrefs = Boolean(
      hasBoardObj
      && curChatId
      && !hasChatPrefsSeeded(host.readStorage, curChatId)
      && !isDefaultQuestGenPrefs(storedPrefs),
    );
    if (!hasActivePendingClamp && !hasPendingMaintenance(stat, {
      floor: curFloor,
      chatCount: curCount,
      chat: chatSnapshot,
      geoData: readHostGeoData(),
      eventHooks: readHostEventHooks(),
      defaultGenPrefs: storedPrefs,
      seedGenPrefs: shouldSeedPrefs,
      bondLockEnabled,
    })) {
      if (curChatId && !shouldSeedPrefs) markChatPrefsSeeded(host.writeStorage, curChatId);
      refreshOpenPanel();
      return;
    }

    bgSweeping = true;
    let committedSeedPrefs = false;
    let clearedLegacyPrefs = false;
    let clampedPersisted = false;
    try {
      // 若第二层 VARIABLE_UPDATE_ENDED 检测到绕过第一层的 51~64 常规溢出，先于常规维护确认落盘钳回 50，防止被误记为 跳级50
      if (hasActivePendingClamp) {
        const clampBatch = pendingBondClamp;
        pendingBondClamp = null;
        const clampRes = await commit(
          (statNow) => clampPendingBond50Stat(statNow, clampBatch.chars, {
            bondLockEnabled,
            eventHooks: readHostEventHooks(),
          }),
          { core: CORE_NAME, speaker: SPEAKER, redraw: false, expectedChatId: curChatId },
        );
        if (stopped || (curChatId && host.readChatId() !== curChatId)) return;
        if (clampRes && clampRes.error) {
          const staleCtx = clampRes.error.includes('已切换') || clampRes.error.includes('已变化');
          if (!staleCtx) {
            const merged = pendingBondClamp && pendingBondClamp.chatId === clampBatch.chatId
              ? Array.from(new Set([...pendingBondClamp.chars, ...clampBatch.chars]))
              : clampBatch.chars.slice();
            pendingBondClamp = { chatId: clampBatch.chatId, chars: merged };
          }
          if (clampRes.error.includes('生成')) {
            if (bubbleAllowed) pendingAllowBubble = true;
            if (graceRetry < 60) {
              graceRetry += 1;
              clearTimeout(bgTimer);
              bgTimer = setTimeout(() => {
                void runQuestBoardMaintenance();
              }, graceRetry <= 20 ? 1500 : 5000);
            }
          }
          return;
        }
        clampedPersisted = Boolean(clampRes && !clampRes.error && !clampRes.skipped);
        if (!hasBoardObj) {
          if (clampedPersisted) {
            syncEntryUnread(null, { allowBubble: bubbleAllowed });
            refreshOpenPanel();
          }
          bgCooldownUntil = Date.now() + 1500;
          return;
        }
      }
      const result = await commit(
        (statNow) => {
          // 在写锁回调内重读最新宿主页快照与存储态，防止排队期间聊天变化或用户刚修改偏好
          const liveChat = readHostChat();
          const liveFloor = readHostFloor();
          const liveCount = effectiveChatCount(liveChat);
          const liveStoredPrefs = readStoredQuestPrefs(host.readStorage);
          const liveShouldSeed = Boolean(
            curChatId
            && !hasChatPrefsSeeded(host.readStorage, curChatId)
            && !isDefaultQuestGenPrefs(liveStoredPrefs),
          );
          committedSeedPrefs = liveShouldSeed;
          const maintRes = maintainQuestBoard(statNow, {
            floor: liveFloor,
            chatCount: liveCount,
            chat: liveChat,
            geoData: readHostGeoData(),
            eventHooks: readHostEventHooks(),
            defaultGenPrefs: liveStoredPrefs,
            seedGenPrefs: liveShouldSeed,
            bondLockEnabled,
          });
          if (maintRes && maintRes.clearedLegacyGenPrefs) clearedLegacyPrefs = true;
          return maintRes;
        },
        { core: CORE_NAME, speaker: SPEAKER, redraw: false, expectedChatId: curChatId },
      );
      if (stopped || (curChatId && host.readChatId() !== curChatId)) return;
      if (result && result.error && result.error.includes('生成')) {
        if (bubbleAllowed) pendingAllowBubble = true;
        if (graceRetry < 60) {
          graceRetry += 1;
          clearTimeout(bgTimer);
          bgTimer = setTimeout(() => {
            void runQuestBoardMaintenance();
          }, graceRetry <= 20 ? 1500 : 5000);
        }
        return;
      }
      const maintPersisted = Boolean(result && !result.error && !result.skipped);
      if (maintPersisted && clearedLegacyPrefs) {
        markQuestPrefsResetNotice(host.writeStorage, host.readStorage);
      }
      if (maintPersisted && committedSeedPrefs && curChatId) {
        markChatPrefsSeeded(host.writeStorage, curChatId);
      }
      if (maintPersisted || clampedPersisted) {
        syncEntryUnread(null, { allowBubble: bubbleAllowed });
        refreshOpenPanel();
      }
      bgCooldownUntil = Date.now() + 1500;
    } catch {
      /* 静默失败，待下次机会重试 */
    } finally {
      bgSweeping = false;
    }
  };

  const scheduleMaintenance = (fromMvuEnd = false) => {
    const snap = readHostChat();
    const curCount = effectiveChatCount(snap);
    const curChatId = host.readChatId();
    if (fromMvuEnd) {
      markMvuSettled(curCount, curChatId);
    } else {
      markReplyReceived(curCount, curChatId);
      graceRetry = 0;
    }
    const delay = bgSweeping ? 500 : Math.max(fromMvuEnd ? 150 : 400, bgCooldownUntil - Date.now() + 50);
    clearTimeout(bgTimer);
    bgTimer = setTimeout(() => {
      void runQuestBoardMaintenance({ allowBubble: true });
    }, delay);
  };

  let genDoneTimer = 0;

  listen(stEvents && stEvents.CHAT_CHANGED ? stEvents.CHAT_CHANGED : 'chat_id_changed', () => {
    clearTimeout(bgTimer);
    clearTimeout(genDoneTimer);
    genDoneTimer = 0;
    clearReplySettle();
    graceRetry = 0;
    pendingAllowBubble = false;
    lastClueQuests = [];
    lastNotesSnapshot = null;
    lastNotesChatId = '';
    lastMvuBeforeCache = null;
    pendingBondClamp = null;
    entryControl?.clearClueBubble?.();
    entryControl?.setClueQuests?.([]);
    try {
      frame?.contentWindow?.questHelperPanel?.resetForChatChange?.();
    } catch {
      /* 忽略 */
    }
    close();
    syncEntryUnread();
  });
  const hasAnyPendingMaintenance = () => {
    const stat = host.readStat?.();
    const b = stat?.['事件']?.[BOARD_KEY];
    if (!stat || !b || typeof b !== 'object') return false;
    const chat = readHostChat();
    const curFloor = readHostFloor();
    const curCount = effectiveChatCount(chat);
    return hasPendingMaintenance(stat, {
      floor: curFloor,
      chatCount: curCount,
      chat,
      geoData: readHostGeoData(),
      eventHooks: readHostEventHooks(),
      bondLockEnabled,
    });
  };
  const onPassiveRefresh = (clearSettle = false) => {
    clearTimeout(bgTimer);
    if (clearSettle) clearReplySettle();
    graceRetry = 0;
    pendingAllowBubble = false;
    syncEntryUnread();
    refreshOpenPanel(clearSettle ? { forceResetReceiptAttempt: true } : undefined);
    // 删改楼层后补检全部待清理项，存在时短延迟执行维护
    try {
      if (hasAnyPendingMaintenance()) {
        bgTimer = setTimeout(() => {
          void runQuestBoardMaintenance();
        }, 800);
      }
    } catch {
      /* 忽略 */
    }
  };
  const onSwipeRefresh = () => {
    clearTimeout(bgTimer);
    clearReplySettle();
    graceRetry = 0;
    pendingAllowBubble = false;
    syncEntryUnread();
    refreshOpenPanel({ forceResetReceiptAttempt: true });
    if (!generating()) {
      bgTimer = setTimeout(() => {
        void runQuestBoardMaintenance();
      }, 800);
    }
  };
  listen(stEvents && stEvents.MESSAGE_RECEIVED ? stEvents.MESSAGE_RECEIVED : 'message_received', () => {
    if (applyPendingSelfBoot()) return;
    scheduleMaintenance(false);
  });
  // 第一层 50 单向硬锁：在 MVU 执行命令前原地封顶或丢弃常规 51~64 溢出，防止修改日志闪跳；并缓存更新前快照供第二层兜底
  listen(win.Mvu?.events?.COMMAND_PARSED || 'mag_command_parsed', (variables, commands) => {
    try {
      const preSd = variables?.stat_data ?? null;
      if (preSd && typeof preSd === 'object') {
        lastMvuBeforeCache = {
          chatId: String(host.readChatId?.() || ''),
          stat: JSON.parse(JSON.stringify(preSd)),
          at: Date.now(),
        };
      }
      filterBondAffectionCommands(variables, commands, {
        bondLockEnabled,
        eventHooks: readHostEventHooks(),
      });
    } catch {
      /* 静默降级，不阻断原版 MVU 链路 */
    }
  });
  // 主模型输出 <UpdateVariable> 后 MVU 解析完成也会发出该事件，同步做第二层 50 硬锁兜底并提前结束防抢跑缓冲
  listen(win.Mvu?.events?.VARIABLE_UPDATE_ENDED || 'mag_variable_update_ended', (data, before) => {
    try {
      const cached = lastMvuBeforeCache;
      lastMvuBeforeCache = null;
      const curCid = String(host.readChatId?.() || '');
      const fallbackBefore = cached
        && (!curCid || !cached.chatId || cached.chatId === curCid)
        && (Date.now() - cached.at < 30000)
        ? cached.stat
        : null;
      const resolvedBefore = (before?.stat_data && typeof before.stat_data === 'object')
        ? before.stat_data
        : fallbackBefore;
      if (data && typeof data === 'object' && data.stat_data) {
        const clampRes = enforceBond50OnMvuEnded(data.stat_data, resolvedBefore, {
          bondLockEnabled,
          eventHooks: readHostEventHooks(),
        });
        if (clampRes.clamped && clampRes.clampedChars.length) {
          const merged = pendingBondClamp && pendingBondClamp.chatId === curCid
            ? Array.from(new Set([...pendingBondClamp.chars, ...clampRes.clampedChars]))
            : clampRes.clampedChars.slice();
          pendingBondClamp = { chatId: curCid, chars: merged };
        }
      }
    } catch {
      /* 忽略兜底异常 */
    }
    scheduleMaintenance(true);
  });
  listen(stEvents && stEvents.MESSAGE_SWIPED ? stEvents.MESSAGE_SWIPED : 'message_swiped', onSwipeRefresh);
  listen(stEvents && stEvents.MESSAGE_EDITED ? stEvents.MESSAGE_EDITED : 'message_edited', () => onPassiveRefresh(false));
  listen(stEvents && stEvents.MESSAGE_DELETED ? stEvents.MESSAGE_DELETED : 'message_deleted', () => onPassiveRefresh(true));
  // 手动停止或生成结束时立即并延后 80ms 补刷已开面板（等宿主 finally 复位 is_send_press/#mes_stop），
  // 注意此处严禁抢跑调用 syncEntryUnread({ allowBubble: false })，以免提前吞掉随后 MVU/MESSAGE_RECEIVED 链路的新线索气泡差分
  const onGenerationDone = () => {
    refreshOpenPanel();
    clearTimeout(genDoneTimer);
    genDoneTimer = setTimeout(() => {
      genDoneTimer = 0;
      if (stopped) return;
      if (applyPendingSelfBoot()) return;
      refreshOpenPanel();
    }, 80);
  };
  listen(stEvents && stEvents.GENERATION_STOPPED ? stEvents.GENERATION_STOPPED : 'generation_stopped', onGenerationDone);
  listen(stEvents && stEvents.GENERATION_ENDED ? stEvents.GENERATION_ENDED : 'generation_ended', onGenerationDone);

  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    const onPageHide = () => stop();
    window.addEventListener('pagehide', onPageHide, { once: true });
    stops.push(() => window.removeEventListener('pagehide', onPageHide));
  }

  // 实例级祖先链直接子节点监听（不开 subtree）：宿主销毁脚本 iframe 或整块容器时即刻清除顶层面板，防死遮罩
  const selfFrame = (() => {
    try {
      return typeof window !== 'undefined' ? window.frameElement || null : null;
    } catch {
      return null;
    }
  })();
  const FrameObserverCtor = win?.MutationObserver || globalThis.MutationObserver;
  if (selfFrame && typeof FrameObserverCtor === 'function') {
    const frameObs = new FrameObserverCtor(() => {
      if (stopped) return;
      try {
        if (!selfFrame.isConnected) stop();
      } catch {
        stop();
      }
    });
    const watched = new Set();
    let cur = selfFrame.parentNode || selfFrame.parentElement;
    while (cur && !watched.has(cur)) {
      watched.add(cur);
      try {
        frameObs.observe(cur, { childList: true });
      } catch {
        /* 忽略受限祖先 */
      }
      cur = cur.parentNode || cur.parentElement;
    }
    stops.push(() => frameObs.disconnect());
  }

  const stop = ({ preserveOfflineFlag = false } = {}) => {
    if (stopped) return;
    stopped = true;
    panelOpened = false;
    pendingSelfBoot = null;
    lastMvuBeforeCache = null;
    pendingBondClamp = null;
    clearTimeout(bgTimer);
    clearTimeout(genDoneTimer);
    clearTimeout(pendingBootTimer);
    genDoneTimer = 0;
    pendingBootTimer = 0;
    entryControl?.destroy();
    entryControl = null;
    for (const off of stops) {
      try {
        off();
      } catch {
        /* 忽略 */
      }
    }
    stops = [];
    if (frame) {
      frame.remove();
      frame = null;
    }
    doc.getElementById(FRAME_STYLE_ID)?.remove();
    ready = null;
    api = null;
    if (win.QuestHelperApp === surface) {
      delete win.QuestHelperApp;
      if (!preserveOfflineFlag && hasOwnOffline && win.__QuestHelperOfflineBundle) {
        try {
          delete win.__QuestHelperOfflineBundle;
        } catch {
          /* 忽略 */
        }
      }
      try {
        delete win.__qhSandboxHelper;
      } catch {
        /* 忽略 */
      }
    }
  };

  const surface = {
    version: SCRIPT_VERSION,
    open,
    close,
    stop: () => stop(),
    getEntryMode: () => entryMode,
    setEntryMode: (mode) => {
      const next = writeEntryMode(host.writeStorage, mode);
      mountActiveEntry(next);
      return next;
    },
    getThemePref: () => themePref,
    setThemePref: (pref) => {
      themePref = writeThemePref(host.writeStorage, pref);
      const resolved = resolvedTheme();
      entryControl?.setTheme?.(resolved);
      try {
        frame?.contentWindow?.questHelperPanel?.syncTheme?.(themePref);
      } catch {
        /* 忽略 */
      }
      return themePref;
    },
    getScriptMeta,
  };
  win.QuestHelperApp = surface;
  api = surface;

  // 若使用单行 import 启动且曾切换固定版本，后台自动拉取目标版本接管（单会话防循环；本地离线版显式免疫，避免被正式版旧锁版键劫持）
  const isOfflineBundle = Boolean(win.__QuestHelperOfflineBundle || globalThis.__QuestHelperOfflineBundle);
  let overrideRef = readScriptRef(host.readStorage);
  if (!win.__QuestHelperRemoteLoader && !isOfflineBundle && overrideRef) {
    const hostScan = scanHostScript();
    if (hostScan?.currentRef && hostScan.currentRef === overrideRef) {
      writeScriptRef(host.writeStorage, '');
      overrideRef = '';
    }
  }
  if (!win.__QuestHelperRemoteLoader && !isOfflineBundle && overrideRef && win.__QuestHelperBootstrappedRef !== overrideRef) {
    win.__QuestHelperBootstrappedRef = overrideRef;
    const bootMinVer = resolveSwitchMinVersion({
      targetRef: overrideRef,
      currentVersion: SCRIPT_VERSION,
    });
    void fetchScriptByRef(overrideRef, {
      fetchFn: win.fetch || globalThis.fetch,
      readStorage: host.readStorage,
      writeStorage: host.writeStorage,
      currentVersion: isMutableScriptRef(overrideRef) ? bootMinVer : '',
      allowDowngrade: Boolean(parseSemverTag(overrideRef)),
    })
      .then((result) => {
        if (stopped || win.__QuestHelperRemoteLoader) return;
        if (generating() || panelOpened) {
          pendingSelfBoot = result;
          toast(`已就绪版本 ${result.ref}，关闭面板或本轮结束后将自动接管`, 'info');
          return;
        }
        win.__QuestHelperSelfBoot = { ref: result.ref, origin: result.origin };
        stop();
        (0, eval)(result.code);
      })
      .catch((err) => {
        if (err?.allNotFound === true) {
          if (readScriptRef(host.readStorage) === overrideRef) {
            writeScriptRef(host.writeStorage, '');
          }
          toast(`固定版本 ${overrideRef} 无效，已退回当前脚本运行`);
          return;
        }
        toast(`加载固定版本 ${overrideRef} 失败，暂用当前版本运行`);
      });
  }

  return api;
}

export function stop() {
  const win = hostWindow();
  if (win.QuestHelperApp) win.QuestHelperApp.stop();
  api = null;
}

// 作为独立脚本粘贴到酒馆脚本助手时自动启动
if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  const boot = () => {
    try {
      start();
    } catch (error) {
      console.error('[任务助手] 启动失败：', error);
    }
  };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
}
