// 独立任务助手主入口。挂载 iframe 面板、可拖动悬浮球与后台静默维护（核心子模块位于 src/runtime/*.js）。
// 全局暴露 window.QuestHelperApp（open / close / stop），与任何命定核心完全隔离。
// 项目地址：https://github.com/yue-234/quest-assistant

import { SCRIPT_VERSION } from './data.js';
import { generating } from './commit.js';
import * as host from './host.js';
import {
  readClueHighlightEnabled,
  readClueNotifyEnabled,
  readEntryMode,
  writeClueHighlightEnabled,
  writeEntryMode,
} from './entryMode.js';
import { removeClueHighlightStyle, syncClueHighlightStyle } from './runtime/clueHighlightStyle.js';
import { readMotionEnabled } from './motionPref.js';
import { readRewardScale, writeRewardScale } from './rewardDisplay.js';
import { migrateLegacyQuestPrefsStorage } from './questPrefs.js';
import { readThemePref, resolveTheme, writeThemePref } from './themePref.js';
import { readBondLockEnabled, readBondRewardPrefs } from './bond.js';
import { createToast, detectDuplicatePrev, hostWindow, installSandboxHelper, readHostChat } from './runtime/hostBridge.js';
import { createScriptUpdater } from './runtime/updater.js';
import { createEntrySync } from './runtime/entrySync.js';
import { createFrameShell } from './runtime/frameShell.js';
import { createMaintenanceLoop } from './runtime/maintenanceLoop.js';
import { bindRuntimeEvents } from './runtime/mvuGuard.js';
import { createStoryRoleScanController } from './runtime/storyRoleScan.js';

let api = null;

export function start() {
  if (api) return api;

  const win = hostWindow();
  const doc = win.document;
  installSandboxHelper(win);
  const { duplicateScriptDetected, duplicatePrevVersion } = detectDuplicatePrev(win);
  migrateLegacyQuestPrefsStorage(host.readStorage, host.writeStorage);

  const hasOwnOffline = Boolean(globalThis.__QuestHelperOfflineBundle);
  const clueStyleOwner = `qh_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const rt = {
    win,
    doc,
    host,
    clueStyleOwner,
    toast: createToast(win),
    stops: [],
    duplicateScriptDetected,
    duplicatePrevVersion,
    hasOwnOffline,
    frame: null,
    ready: null,
    lastFocus: null,
    stopped: false,
    panelOpened: false,
    lastUnread: false,
    lastClueQuests: [],
    lastNotesSnapshot: null,
    lastNotesChatId: '',
    entryMode: readEntryMode(host.readStorage),
    clueNotifyEnabled: readClueNotifyEnabled(host.readStorage),
    clueHighlightEnabled: readClueHighlightEnabled(host.readStorage),
    rewardScale: readRewardScale(host.readStorage),
    motionEnabled: readMotionEnabled(host.readStorage),
    themePref: readThemePref(host.readStorage),
    bondLockEnabled: readBondLockEnabled(host.readStorage),
    bondRewardPrefs: readBondRewardPrefs(host.readStorage),
    pendingBondClamp: null,
    entryControl: null,
    pendingSelfBoot: null,
    pendingBootTimer: 0,
    readHostChat: () => readHostChat(win),
    readHostGeoData: () => host.readGeoData?.() ?? null,
    readHostEventHooks: () => host.readEventHooks?.() ?? null,
    readHostFloor: () => host.readLastFloor?.() ?? null,
    resolvedTheme: () => resolveTheme(rt.themePref, typeof win.matchMedia === 'function' ? (q) => win.matchMedia(q) : null),
  };

  let clearEvents = () => {};
  let maintenance = null;
  let frameShell = null;
  let entrySync = null;
  let storyRoleScan = null;

  const stop = ({ preserveOfflineFlag = false } = {}) => {
    if (rt.stopped) return;
    rt.stopped = true;
    rt.panelOpened = false;
    rt.pendingSelfBoot = null;
    rt.pendingBondClamp = null;
    storyRoleScan?.clear();
    maintenance?.cancelTimer();
    clearEvents();
    clearTimeout(rt.pendingBootTimer);
    rt.pendingBootTimer = 0;
    rt.entryControl?.destroy();
    rt.entryControl = null;
    removeClueHighlightStyle(doc, clueStyleOwner);
    for (const off of rt.stops) {
      try {
        off();
      } catch {
        /* 忽略 */
      }
    }
    rt.stops = [];
    frameShell?.destroy();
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

  rt.stop = stop;
  rt.restart = () => start();

  const updater = createScriptUpdater(rt);
  rt.scanHostScript = updater.scanHostScript;
  rt.persistHostScript = updater.persistHostScript;
  rt.applyPendingSelfBoot = updater.applyPendingSelfBoot;
  rt.schedulePendingBoot = updater.schedulePendingBoot;
  rt.getScriptMeta = updater.getScriptMeta;
  rt.switchSelfRef = updater.switchSelfRef;

  entrySync = createEntrySync(rt);
  rt.syncEntryUnread = entrySync.syncEntryUnread;
  rt.mountActiveEntry = entrySync.mountActiveEntry;

  frameShell = createFrameShell(rt);
  rt.open = frameShell.open;
  rt.close = frameShell.close;
  rt.refreshOpenPanel = frameShell.refreshOpenPanel;

  maintenance = createMaintenanceLoop(rt);
  rt.maintenance = maintenance;
  rt.entrySync = entrySync;
  storyRoleScan = createStoryRoleScanController(rt);
  rt.storyRoleScan = storyRoleScan;

  syncClueHighlightStyle(doc, rt.clueHighlightEnabled, clueStyleOwner);
  rt.mountActiveEntry(rt.entryMode);
  rt.syncEntryUnread();
  void storyRoleScan.sync();
  frameShell.bindViewportAndTheme();
  clearEvents = bindRuntimeEvents(rt);
  try {
    if (!generating() && maintenance.hasAnyPendingMaintenance()) {
      maintenance.schedulePassAfter(800);
    }
  } catch {
    /* 忽略 */
  }

  const surface = {
    version: SCRIPT_VERSION,
    open: rt.open,
    close: rt.close,
    stop: () => stop(),
    getEntryMode: () => rt.entryMode,
    setEntryMode: (mode) => {
      const next = writeEntryMode(host.writeStorage, mode);
      rt.mountActiveEntry(next);
      return next;
    },
    getThemePref: () => rt.themePref,
    setThemePref: (pref) => {
      rt.themePref = writeThemePref(host.writeStorage, pref);
      const resolved = rt.resolvedTheme();
      rt.entryControl?.setTheme?.(resolved);
      try {
        rt.frame?.contentWindow?.questHelperPanel?.syncTheme?.(rt.themePref);
      } catch {
        /* 忽略 */
      }
      return rt.themePref;
    },
    getClueHighlightEnabled: () => rt.clueHighlightEnabled,
    setClueHighlightEnabled: (enabled) => {
      rt.clueHighlightEnabled = writeClueHighlightEnabled(host.writeStorage, enabled);
      syncClueHighlightStyle(doc, rt.clueHighlightEnabled, clueStyleOwner);
      try {
        rt.frame?.contentWindow?.questHelperPanel?.syncClueHighlight?.(rt.clueHighlightEnabled);
      } catch {
        /* 忽略 */
      }
      try {
        if (!generating() && maintenance.hasAnyPendingMaintenance()) {
          maintenance.schedulePassAfter(200);
        }
      } catch {
        /* 忽略 */
      }
      return rt.clueHighlightEnabled;
    },
    getRewardScale: () => rt.rewardScale,
    setRewardScale: (scale) => {
      rt.rewardScale = writeRewardScale(host.writeStorage, scale);
      try {
        rt.frame?.contentWindow?.questHelperPanel?.syncRewardScale?.(rt.rewardScale);
      } catch {
        /* 忽略 */
      }
      try {
        if (!generating() && maintenance.hasAnyPendingMaintenance()) {
          maintenance.schedulePassAfter(200);
        }
      } catch {
        /* 忽略 */
      }
      return rt.rewardScale;
    },
    getScriptMeta: rt.getScriptMeta,
    syncStoryRoleScan: (opts) => storyRoleScan.sync(opts),
  };
  win.QuestHelperApp = surface;
  api = surface;

  updater.bootstrapOverride();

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
