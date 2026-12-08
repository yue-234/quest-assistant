// 脚本版本检测、宿主脚本存储持久化、热切换与自动追踪固定版本引导。

import { generating } from '../commit.js';
import { SCRIPT_VERSION, WORLDBOOK_VERSION } from '../data.js';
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
} from '../scriptRef.js';
import { clearUiHandoff, saveUiHandoff } from './hostBridge.js';

let selfSwitchingPromise = null;
let selfSwitchEpoch = 0;

export function createScriptUpdater(rt) {
  const { win, host, toast, duplicateScriptDetected, duplicatePrevVersion, hasOwnOffline } = rt;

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

  const applyPendingSelfBoot = () => {
    if (!rt.pendingSelfBoot || rt.stopped || win.__QuestHelperRemoteLoader) return false;
    if (generating() || rt.panelOpened) return false;
    const nextBoot = rt.pendingSelfBoot;
    rt.pendingSelfBoot = null;
    try {
      win.__QuestHelperSelfBoot = { ref: nextBoot.ref, origin: nextBoot.origin };
      rt.stop();
      (0, eval)(nextBoot.code);
      return true;
    } catch {
      return false;
    }
  };

  const schedulePendingBoot = () => {
    if (!rt.pendingSelfBoot) return;
    clearTimeout(rt.pendingBootTimer);
    rt.pendingBootTimer = setTimeout(() => {
      rt.pendingBootTimer = 0;
      applyPendingSelfBoot();
    }, 0);
  };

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
      if (rt.stopped || myEpoch !== selfSwitchEpoch) {
        clearUiHandoff(win, handoffToken);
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
      rt.stop({ preserveOfflineFlag: isOffline });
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
        saveUiHandoff(win, {
          tab: 'settings',
          notice: { kind: 'err', text: `脚本版本切换失败，已回退原版本：${error && error.message ? error.message : error}` },
        });
        rt.restart();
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

  const bootstrapOverride = () => {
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
          if (rt.stopped || win.__QuestHelperRemoteLoader) return;
          if (generating() || rt.panelOpened) {
            rt.pendingSelfBoot = result;
            toast(`已就绪版本 ${result.ref}，关闭面板或本轮结束后将自动接管`, 'info');
            return;
          }
          win.__QuestHelperSelfBoot = { ref: result.ref, origin: result.origin };
          rt.stop();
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
  };

  return {
    scanHostScript,
    persistHostScript,
    applyPendingSelfBoot,
    schedulePendingBoot,
    getScriptMeta,
    switchSelfRef,
    bootstrapOverride,
  };
}
