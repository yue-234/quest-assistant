// 顶层 iframe 面板容器管理：懒挂载、视口尺寸自适应、开合焦点的保护与主题/回调接线。

import {
  FRAME_ID,
  FRAME_STYLE,
  FRAME_STYLE_ID,
  ensureFrameHostStyle,
  setFrameVisible,
  syncFrameBox as syncFrameBoxElement,
} from '../frameLayout.js';
import { normalizeBondRewardPrefs } from '../bond.js';
import { normalizeRewardScale } from '../rewardDisplay.js';
import { DEFAULT_SCRIPT_REF, normalizeScriptRef } from '../scriptRef.js';
import { THEME_PREFS, normalizeThemePref } from '../themePref.js';
import { clearUiHandoff, consumeUiHandoff, panelDocument, saveUiHandoff } from './hostBridge.js';
import { syncClueHighlightStyle } from './clueHighlightStyle.js';

export function createFrameShell(rt) {
  const { win, doc, host, toast } = rt;
  let openSeq = 0;

  const syncFrameBox = () => {
    if (rt.stopped || !rt.panelOpened) return;
    syncFrameBoxElement(win, doc, rt.frame);
  };

  const ensureFrame = () => {
    if (rt.frame && rt.frame.isConnected && rt.ready) return rt.frame;
    if (!doc.body) return null;
    ensureFrameHostStyle(doc);
    doc.getElementById(FRAME_ID)?.remove();
    const el = doc.createElement('iframe');
    el.id = FRAME_ID;
    el.setAttribute('style', FRAME_STYLE);
    el.setAttribute('title', '任务情报');

    const wait = new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('任务情报面板加载超时，请刷新页面再试')), 15027);
      el.addEventListener(
        'load',
        () => {
          clearTimeout(timer);
          try {
            if (rt.panelOpened) syncFrameBox();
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
    rt.frame = el;
    rt.ready = wait;
    return rt.frame;
  };

  const hide = (closeOpts = {}) => {
    openSeq += 1;
    if (!rt.frame) return;
    rt.panelOpened = false;
    setFrameVisible(rt.frame, false);
    rt.entryControl?.setHidden(false);
    rt.syncEntryUnread(null, { allowBubble: false, preferredQuest: closeOpts?.lastClueQuest || null });
    try {
      rt.frame.contentWindow.questHelperPanel?.hide();
    } catch {
      /* 忽略 */
    }
    if (closeOpts?.focusInputBox) {
      host.focusInput?.();
      rt.lastFocus = null;
      rt.schedulePendingBoot();
      return;
    }
    if (rt.lastFocus) {
      const tag = String(rt.lastFocus.tagName || '').toUpperCase();
      const isTextControl = tag === 'INPUT' || tag === 'TEXTAREA' || !!rt.lastFocus.isContentEditable;
      if (!(isTextControl && host.isCoarsePointer?.())) {
        host.safeFocus?.(rt.lastFocus);
      }
    }
    rt.lastFocus = null;
    rt.schedulePendingBoot();
  };

  const open = async (openOpts = null) => {
    const mySeq = ++openSeq;
    const el = ensureFrame();
    if (!el) {
      toast('页面还没准备好，稍后再试');
      return;
    }
    const handoff = !openOpts ? consumeUiHandoff(win) : null;
    const effectiveOpenOpts = openOpts || (handoff ? { tab: handoff.tab, notice: handoff.notice } : undefined);
    rt.lastFocus = doc.activeElement;
    try {
      let panel = null;
      try {
        panel = el.contentWindow.questHelperPanel || null;
      } catch {
        panel = null;
      }
      if (!panel) panel = await rt.ready;
      if (rt.stopped || mySeq !== openSeq) return;
      if (!panel) throw new Error('任务情报面板未初始化');
      panel.onClose = hide;
      panel.onEntryModeChange = (nextMode) => rt.mountActiveEntry(nextMode);
      panel.onClueNotifyChange = (enabled) => {
        rt.clueNotifyEnabled = !!enabled;
        rt.entryControl?.setClueNotifyEnabled?.(rt.clueNotifyEnabled);
      };
      panel.onClueHighlightChange = (enabled) => {
        rt.clueHighlightEnabled = Boolean(enabled);
        syncClueHighlightStyle(doc, rt.clueHighlightEnabled, rt.clueStyleOwner);
      };
      panel.onRewardScaleChange = (scale) => {
        rt.rewardScale = normalizeRewardScale(scale);
      };
      panel.onMotionChange = (enabled) => {
        rt.motionEnabled = !!enabled;
        rt.entryControl?.setMotionEnabled?.(rt.motionEnabled);
      };
      panel.onThemeChange = (nextPref, resolved) => {
        rt.themePref = normalizeThemePref(nextPref);
        rt.entryControl?.setTheme?.(resolved || rt.resolvedTheme());
      };
      panel.onBondLockChange = (enabled) => {
        rt.bondLockEnabled = Boolean(enabled);
      };
      panel.onBondRewardPrefsChange = (prefs) => {
        rt.bondRewardPrefs = normalizeBondRewardPrefs(prefs);
      };
      panel.onRequestBondMaintenance = () => {
        try {
          if (rt.maintenance?.hasAnyPendingMaintenance?.()) {
            rt.maintenance.schedulePassAfter(200);
          }
        } catch {
          /* 忽略 */
        }
      };
      panel.hasPendingBondClamp = () => {
        const curCid = host.readChatId();
        return Boolean(
          rt.pendingBondClamp
          && rt.pendingBondClamp.chars.length > 0
          && (!curCid || !rt.pendingBondClamp.chatId || rt.pendingBondClamp.chatId === curCid),
        );
      };
      panel.onUnreadSync = () => rt.syncEntryUnread();
      panel.onStoryRoleScanSync = (opts) => rt.storyRoleScan?.sync?.(opts);
      panel.getStoryRoleScanStatus = () => rt.storyRoleScan?.getStatus?.() || null;
      panel.syncStoryRoleScanStatus?.(rt.storyRoleScan?.getStatus?.() || null);
      panel.getScriptMeta = rt.getScriptMeta;
      panel.scanHostScript = rt.scanHostScript;
      panel.persistHostScript = rt.persistHostScript;
      panel.onScriptRefChange = async (nextRef, switchOpts = {}) => {
        const cleanNext = normalizeScriptRef(nextRef) || DEFAULT_SCRIPT_REF;
        const handoffToken = saveUiHandoff(win, {
          tab: switchOpts?.returnTab || 'settings',
          notice: { kind: 'ok', text: `已切换并运行版本 ${cleanNext}` },
        });
        const loader = win.__QuestHelperRemoteLoader;
        try {
          if (loader && typeof loader.switchRef === 'function') {
            return await loader.switchRef(nextRef, { reopen: true, handoffToken });
          }
          return await rt.switchSelfRef(nextRef, { reopen: true, handoffToken });
        } catch (err) {
          clearUiHandoff(win, handoffToken);
          throw err;
        }
      };
      rt.panelOpened = true;
      setFrameVisible(el, true);
      syncFrameBox();
      if (typeof win.requestAnimationFrame === 'function') {
        win.requestAnimationFrame(() => syncFrameBox());
      }
      rt.entryControl?.setHidden(true);
      try {
        doc.defaultView?.focus();
        el.contentWindow?.focus();
      } catch {
        /* 忽略 */
      }
      panel.open(effectiveOpenOpts || undefined);
    } catch (error) {
      if (!rt.stopped && rt.frame === el && !rt.panelOpened) {
        el.remove();
        rt.frame = null;
        rt.ready = null;
        rt.entryControl?.setHidden(false);
      }
      if (rt.stopped || mySeq !== openSeq) return;
      rt.panelOpened = false;
      toast(`任务情报板打不开：${error && error.message ? error.message : error}`);
    }
  };

  const close = (closeOpts) => hide(closeOpts);

  const refreshOpenPanel = (options) => {
    if (!rt.frame) return;
    if (!rt.panelOpened && !(options && options.forceResetReceiptAttempt)) return;
    try {
      rt.frame.contentWindow?.questHelperPanel?.refresh?.(options);
    } catch {
      /* 忽略跨域或卸载态 */
    }
  };

  const bindViewportAndTheme = () => {
    const onViewportResize = () => syncFrameBox();
    if (typeof win.addEventListener === 'function') {
      win.addEventListener('resize', onViewportResize);
      win.addEventListener('scroll', onViewportResize, { passive: true });
      rt.stops.push(() => {
        win.removeEventListener('resize', onViewportResize);
        win.removeEventListener('scroll', onViewportResize);
      });
    }
    if (win.visualViewport && typeof win.visualViewport.addEventListener === 'function') {
      win.visualViewport.addEventListener('resize', onViewportResize);
      win.visualViewport.addEventListener('scroll', onViewportResize);
      rt.stops.push(() => {
        win.visualViewport?.removeEventListener?.('resize', onViewportResize);
        win.visualViewport?.removeEventListener?.('scroll', onViewportResize);
      });
    }
    if (typeof win.matchMedia === 'function') {
      const darkMedia = win.matchMedia('(prefers-color-scheme: dark)');
      const onSchemeChange = () => {
        if (rt.themePref !== THEME_PREFS.AUTO) return;
        const resolved = rt.resolvedTheme();
        rt.entryControl?.setTheme?.(resolved);
        try {
          rt.frame?.contentWindow?.questHelperPanel?.syncTheme?.(rt.themePref);
        } catch {
          /* 忽略 */
        }
      };
      if (typeof darkMedia.addEventListener === 'function') {
        darkMedia.addEventListener('change', onSchemeChange);
        rt.stops.push(() => darkMedia.removeEventListener('change', onSchemeChange));
      } else if (typeof darkMedia.addListener === 'function') {
        darkMedia.addListener(onSchemeChange);
        rt.stops.push(() => darkMedia.removeListener(onSchemeChange));
      }
    }
  };

  const destroy = () => {
    if (rt.frame) {
      rt.frame.remove();
      rt.frame = null;
    }
    doc.getElementById(FRAME_STYLE_ID)?.remove();
    rt.ready = null;
  };

  return {
    open,
    close,
    refreshOpenPanel,
    bindViewportAndTheme,
    destroy,
  };
}
