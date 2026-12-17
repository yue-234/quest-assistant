// 酒馆事件总线、MVU 两层 50 羁绊硬锁守卫、聊天切换清理与宿主脚本卸载保护。

import { clearReplySettle, generating } from '../commit.js';
import { enforceBond50OnMvuEnded, filterBondAffectionCommands } from '../bond.js';
import { readSafeProp } from '../frameLayout.js';

export function bindRuntimeEvents(rt) {
  const { win, host, stops, maintenance, entrySync } = rt;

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

  let lastMvuBeforeCache = null;
  let genDoneTimer = 0;

  listen(stEvents && stEvents.CHAT_CHANGED ? stEvents.CHAT_CHANGED : 'chat_id_changed', () => {
    maintenance.cancelTimer();
    clearTimeout(genDoneTimer);
    genDoneTimer = 0;
    clearReplySettle();
    maintenance.resetOnPassive();
    entrySync.resetForChat();
    lastMvuBeforeCache = null;
    rt.pendingBondClamp = null;
    rt.storyRoleScan?.clear?.();
    try {
      rt.frame?.contentWindow?.questHelperPanel?.resetForChatChange?.();
    } catch {
      /* 忽略 */
    }
    rt.close();
    rt.syncEntryUnread();
    void rt.storyRoleScan?.sync?.();
    try {
      if (!generating() && maintenance.hasAnyPendingMaintenance()) {
        maintenance.schedulePassAfter(800);
      }
    } catch {
      /* 忽略 */
    }
  });

  const onPassiveRefresh = (clearSettle = false) => {
    maintenance.resetOnPassive();
    if (clearSettle) clearReplySettle();
    rt.syncEntryUnread();
    void rt.storyRoleScan?.sync?.();
    rt.refreshOpenPanel(clearSettle ? { forceResetReceiptAttempt: true } : undefined);
    // 删改楼层后补检全部待清理项，存在时短延迟执行维护
    try {
      if (maintenance.hasAnyPendingMaintenance()) {
        maintenance.schedulePassAfter(800);
      }
    } catch {
      /* 忽略 */
    }
  };

  const onSwipeRefresh = () => {
    maintenance.resetOnPassive();
    clearReplySettle();
    rt.syncEntryUnread();
    void rt.storyRoleScan?.sync?.();
    rt.refreshOpenPanel({ forceResetReceiptAttempt: true });
    if (!generating()) {
      maintenance.schedulePassAfter(800);
    }
  };

  listen(
    stEvents && stEvents.GENERATION_AFTER_COMMANDS ? stEvents.GENERATION_AFTER_COMMANDS : 'generation_after_commands',
    () => {
      rt.storyRoleScan?.syncBeforeGeneration?.();
    },
  );

  listen(stEvents && stEvents.MESSAGE_RECEIVED ? stEvents.MESSAGE_RECEIVED : 'message_received', () => {
    void rt.storyRoleScan?.sync?.();
    if (rt.applyPendingSelfBoot()) return;
    maintenance.scheduleMaintenance(false);
  });

  const snapshotBondRelStats = (statObj) => {
    const relMap = statObj?.['关系列表'];
    if (!relMap || typeof relMap !== 'object' || Array.isArray(relMap)) return null;
    const slimRel = {};
    for (const [k, v] of Object.entries(relMap)) {
      if (!v || typeof v !== 'object' || Array.isArray(v)) continue;
      slimRel[k] = { 好感度: v['好感度'], 命定契约: v['命定契约'] };
    }
    return { 关系列表: slimRel };
  };

  // 第一层 50 单向硬锁：在 MVU 执行命令前原地封顶或丢弃常规 51~64 溢出，防止修改日志闪跳；并仅采样关系字段供第二层兜底
  listen(win.Mvu?.events?.COMMAND_PARSED || 'mag_command_parsed', (variables, commands) => {
    try {
      const preRel = snapshotBondRelStats(variables?.stat_data);
      if (preRel) {
        lastMvuBeforeCache = {
          chatId: String(host.readChatId?.() || ''),
          stat: preRel,
          at: Date.now(),
        };
      }
      filterBondAffectionCommands(variables, commands, {
        bondLockEnabled: rt.bondLockEnabled,
        eventHooks: rt.readHostEventHooks(),
      });
    } catch (err) {
      if (typeof console !== 'undefined') console.warn?.('[任务助手] MVU COMMAND_PARSED 羁绊守护降级：', err);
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
          bondLockEnabled: rt.bondLockEnabled,
          eventHooks: rt.readHostEventHooks(),
        });
        if (clampRes.clamped && clampRes.clampedChars.length) {
          const merged = rt.pendingBondClamp && rt.pendingBondClamp.chatId === curCid
            ? Array.from(new Set([...rt.pendingBondClamp.chars, ...clampRes.clampedChars]))
            : clampRes.clampedChars.slice();
          rt.pendingBondClamp = { chatId: curCid, chars: merged };
        }
      }
    } catch (err) {
      if (typeof console !== 'undefined') console.warn?.('[任务助手] MVU VARIABLE_UPDATE_ENDED 羁绊守护降级：', err);
    }
    void rt.storyRoleScan?.sync?.({ stat: data && typeof data === 'object' ? data.stat_data || null : null });
    maintenance.scheduleMaintenance(true);
  });

  listen(stEvents && stEvents.MESSAGE_SWIPED ? stEvents.MESSAGE_SWIPED : 'message_swiped', onSwipeRefresh);
  listen(stEvents && stEvents.MESSAGE_EDITED ? stEvents.MESSAGE_EDITED : 'message_edited', () => onPassiveRefresh(false));
  listen(stEvents && stEvents.MESSAGE_DELETED ? stEvents.MESSAGE_DELETED : 'message_deleted', () => onPassiveRefresh(true));

  // 手动停止或生成结束时立即并延后 80ms 补刷已开面板（等宿主 finally 复位 is_send_press/#mes_stop），
  // 注意此处严禁抢跑调用 syncEntryUnread({ allowBubble: false })，以免提前吞掉随后 MVU/MESSAGE_RECEIVED 链路的新线索气泡差分
  const onGenerationDone = () => {
    rt.refreshOpenPanel();
    clearTimeout(genDoneTimer);
    genDoneTimer = setTimeout(() => {
      genDoneTimer = 0;
      if (rt.stopped) return;
      if (rt.applyPendingSelfBoot()) return;
      rt.refreshOpenPanel();
      try {
        if (!generating() && maintenance.hasAnyPendingMaintenance()) {
          maintenance.schedulePassAfter(200);
        }
      } catch {
        /* 忽略 */
      }
    }, 80);
  };
  listen(stEvents && stEvents.GENERATION_STOPPED ? stEvents.GENERATION_STOPPED : 'generation_stopped', onGenerationDone);
  listen(stEvents && stEvents.GENERATION_ENDED ? stEvents.GENERATION_ENDED : 'generation_ended', onGenerationDone);

  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    const onPageHide = () => rt.stop();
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
      if (rt.stopped) return;
      try {
        if (!selfFrame.isConnected) rt.stop();
      } catch {
        rt.stop();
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

  return () => {
    lastMvuBeforeCache = null;
    clearTimeout(genDoneTimer);
    genDoneTimer = 0;
  };
}
