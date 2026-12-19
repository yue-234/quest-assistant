// 后台合并维护调度循环：生成避让、去抖冷却、羁绊兜底写回与偏好播种。

import { BOARD_KEY, CORE_NAME, SPEAKER, effectiveChatCount, progressChatCount } from '../state.js';
import { hasPendingMaintenance, maintainQuestBoard } from '../actions.js';
import {
  commit,
  generating,
  markMvuSettled,
  markReplyReceived,
  replySettleRemainingMs,
} from '../commit.js';
import {
  hasChatPrefsSeeded,
  isDefaultQuestGenPrefs,
  markChatPrefsSeeded,
  markQuestPrefsResetNotice,
  readStoredQuestPrefs,
} from '../questPrefs.js';
import { clampPendingBond50Stat } from '../bond.js';
import { readClueHighlightEnabled } from '../entryMode.js';
import { readRewardScale } from '../rewardDisplay.js';
import { readQuietZones } from '../../shared/quietZones.js';
import { syncClueHighlightStyle } from './clueHighlightStyle.js';

export function createMaintenanceLoop(rt) {
  const { host } = rt;
  let bgTimer = 0;
  let bgSweeping = false;
  let bgCooldownUntil = 0;
  let graceRetry = 0;
  let pendingAllowBubble = false;

  const MAX_GRACE_RETRY = 60;

  const syncLiveClueHighlight = () => {
    const live = readClueHighlightEnabled(host.readStorage);
    if (live !== rt.clueHighlightEnabled) {
      rt.clueHighlightEnabled = live;
      syncClueHighlightStyle(rt.doc, live, rt.clueStyleOwner);
      try {
        rt.frame?.contentWindow?.questHelperPanel?.syncClueHighlight?.(live);
      } catch {
        /* 忽略 */
      }
    }
    return live;
  };

  const syncLiveRewardScale = () => {
    const live = readRewardScale(host.readStorage);
    if (live !== rt.rewardScale) {
      rt.rewardScale = live;
      try {
        rt.frame?.contentWindow?.questHelperPanel?.syncRewardScale?.(live);
      } catch {
        /* 忽略 */
      }
    }
    return live;
  };

  const cancelTimer = () => {
    clearTimeout(bgTimer);
    bgTimer = 0;
  };

  const resetOnPassive = () => {
    cancelTimer();
    graceRetry = 0;
    pendingAllowBubble = false;
  };

  const scheduleRun = (delayMs, { allowBubble = false, countGrace = false } = {}) => {
    if (allowBubble) pendingAllowBubble = true;
    let wait = delayMs;
    if (countGrace) {
      if (graceRetry >= MAX_GRACE_RETRY) return;
      graceRetry += 1;
      wait = graceRetry <= 20 ? 1517 : 5048;
    }
    cancelTimer();
    bgTimer = setTimeout(() => {
      bgTimer = 0;
      void runQuestBoardMaintenance();
    }, wait);
  };

  const schedulePassAfter = (delayMs, allowBubble = false) => {
    scheduleRun(delayMs, { allowBubble });
  };

  const runQuestBoardMaintenance = async ({ allowBubble = false } = {}) => {
    if (allowBubble) pendingAllowBubble = true;
    if (generating()) {
      scheduleRun(0, { countGrace: true });
      return;
    }
    if (bgSweeping) {
      scheduleRun(455);
      return;
    }
    const waitMs = bgCooldownUntil - Date.now();
    if (waitMs > 0) {
      scheduleRun(waitMs + 50);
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
    rt.syncEntryUnread(stat, { allowBubble: bubbleAllowed });

    const board = stat['事件'] && stat['事件'][BOARD_KEY];
    const hasBoardObj = Boolean(board && typeof board === 'object');
    const chatSnapshot = rt.readHostChat();
    const curFloor = rt.readHostFloor();
    const curCount = effectiveChatCount(chatSnapshot);
    const curProgCount = progressChatCount(chatSnapshot);
    const curChatId = host.readChatId();
    const hasActivePendingClamp = Boolean(
      rt.pendingBondClamp
      && rt.pendingBondClamp.chars.length > 0
      && (!curChatId || !rt.pendingBondClamp.chatId || rt.pendingBondClamp.chatId === curChatId),
    );
    if (!hasBoardObj && !hasActivePendingClamp) {
      rt.refreshOpenPanel();
      return;
    }

    const settleWaitMs = replySettleRemainingMs({ chatCount: curProgCount ?? curCount, chatId: curChatId });
    if (settleWaitMs > 0) {
      scheduleRun(settleWaitMs + 40, { allowBubble: bubbleAllowed });
      return;
    }

    const storedPrefs = readStoredQuestPrefs(host.readStorage);
    const shouldSeedPrefs = Boolean(
      hasBoardObj
      && curChatId
      && !hasChatPrefsSeeded(host.readStorage, curChatId)
      && !isDefaultQuestGenPrefs(storedPrefs),
    );
    const liveClueHighlightGate = syncLiveClueHighlight();
    const liveRewardScaleGate = syncLiveRewardScale();
    if (!hasActivePendingClamp && !hasPendingMaintenance(stat, {
      floor: curFloor,
      chatCount: curCount,
      progressCount: curProgCount,
      chat: chatSnapshot,
      geoData: rt.readHostGeoData(),
      customQuietZones: readQuietZones(host.readStorage),
      eventHooks: rt.readHostEventHooks(),
      defaultGenPrefs: storedPrefs,
      seedGenPrefs: shouldSeedPrefs,
      bondLockEnabled: rt.bondLockEnabled,
      bondRewardPrefs: rt.bondRewardPrefs,
      clueHighlightEnabled: liveClueHighlightGate,
      rewardScale: liveRewardScaleGate,
    })) {
      if (curChatId && !shouldSeedPrefs) markChatPrefsSeeded(host.writeStorage, curChatId);
      rt.refreshOpenPanel();
      return;
    }

    bgSweeping = true;
    let committedSeedPrefs = false;
    let clearedLegacyPrefs = false;
    let clampedPersisted = false;
    try {
      // 若第二层 VARIABLE_UPDATE_ENDED 检测到绕过第一层的 51~64 常规溢出，先于常规维护确认落盘钳回 50，防止被误记为 跳级50
      if (hasActivePendingClamp) {
        const clampBatch = rt.pendingBondClamp;
        rt.pendingBondClamp = null;
        const clampRes = await commit(
          (statNow) => clampPendingBond50Stat(statNow, clampBatch.chars, {
            bondLockEnabled: rt.bondLockEnabled,
            eventHooks: rt.readHostEventHooks(),
          }),
          { core: CORE_NAME, speaker: SPEAKER, redraw: false, expectedChatId: curChatId },
        );
        if (rt.stopped || (curChatId && host.readChatId() !== curChatId)) return;
        if (clampRes && clampRes.error) {
          const staleCtx = clampRes.error.includes('已切换') || clampRes.error.includes('已变化');
          if (!staleCtx) {
            const merged = rt.pendingBondClamp && rt.pendingBondClamp.chatId === clampBatch.chatId
              ? Array.from(new Set([...rt.pendingBondClamp.chars, ...clampBatch.chars]))
              : clampBatch.chars.slice();
            rt.pendingBondClamp = { chatId: clampBatch.chatId, chars: merged };
          }
          if (clampRes.error.includes('生成')) {
            scheduleRun(0, { allowBubble: bubbleAllowed, countGrace: true });
          }
          return;
        }
        clampedPersisted = Boolean(clampRes && !clampRes.error && !clampRes.skipped);
        if (!hasBoardObj) {
          if (clampedPersisted) {
            rt.syncEntryUnread(null, { allowBubble: bubbleAllowed });
            rt.refreshOpenPanel();
          }
          bgCooldownUntil = Date.now() + 1552;
          return;
        }
      }
      const result = await commit(
        (statNow) => {
          // 在写锁回调内重读最新宿主页快照与存储态，防止排队期间聊天变化或用户刚修改偏好
          const liveChat = rt.readHostChat();
          const liveFloor = rt.readHostFloor();
          const liveCount = effectiveChatCount(liveChat);
          const liveProgCount = progressChatCount(liveChat);
          const liveStoredPrefs = readStoredQuestPrefs(host.readStorage);
          const liveClueHighlight = syncLiveClueHighlight();
          const liveRewardScale = syncLiveRewardScale();
          const liveShouldSeed = Boolean(
            curChatId
            && !hasChatPrefsSeeded(host.readStorage, curChatId)
            && !isDefaultQuestGenPrefs(liveStoredPrefs),
          );
          committedSeedPrefs = liveShouldSeed;
          const maintRes = maintainQuestBoard(statNow, {
            floor: liveFloor,
            chatCount: liveCount,
            progressCount: liveProgCount,
            chat: liveChat,
            geoData: rt.readHostGeoData(),
            customQuietZones: readQuietZones(host.readStorage),
            eventHooks: rt.readHostEventHooks(),
            defaultGenPrefs: liveStoredPrefs,
            seedGenPrefs: liveShouldSeed,
            bondLockEnabled: rt.bondLockEnabled,
            bondRewardPrefs: rt.bondRewardPrefs,
            clueHighlightEnabled: liveClueHighlight,
            rewardScale: liveRewardScale,
          });
          if (maintRes && maintRes.clearedLegacyGenPrefs) clearedLegacyPrefs = true;
          return maintRes;
        },
        { core: CORE_NAME, speaker: SPEAKER, redraw: false, expectedChatId: curChatId },
      );
      if (rt.stopped || (curChatId && host.readChatId() !== curChatId)) return;
      if (result && result.error && result.error.includes('生成')) {
        scheduleRun(0, { allowBubble: bubbleAllowed, countGrace: true });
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
        rt.syncEntryUnread(null, { allowBubble: bubbleAllowed });
        void rt.storyRoleScan?.sync?.();
        rt.refreshOpenPanel();
      }
      bgCooldownUntil = Date.now() + 1552;
    } catch (err) {
      if (typeof console !== 'undefined') console.warn?.('[任务助手] 后台维护异常，待下次触发：', err);
    } finally {
      bgSweeping = false;
    }
  };

  const scheduleMaintenance = (fromMvuEnd = false) => {
    const snap = rt.readHostChat();
    const signalCount = progressChatCount(snap) ?? effectiveChatCount(snap);
    const curChatId = host.readChatId();
    if (fromMvuEnd) {
      markMvuSettled(signalCount, curChatId);
    } else {
      markReplyReceived(signalCount, curChatId);
      graceRetry = 0;
    }
    const delay = bgSweeping ? 500 : Math.max(fromMvuEnd ? 150 : 400, bgCooldownUntil - Date.now() + 50);
    scheduleRun(delay, { allowBubble: true });
  };

  const hasAnyPendingMaintenance = () => {
    const stat = host.readStat?.();
    const b = stat?.['事件']?.[BOARD_KEY];
    if (!stat || !b || typeof b !== 'object') return false;
    const chat = rt.readHostChat();
    const curFloor = rt.readHostFloor();
    const curCount = effectiveChatCount(chat);
    const curProgCount = progressChatCount(chat);
    const curChatId = host.readChatId();
    const storedPrefs = readStoredQuestPrefs(host.readStorage);
    const shouldSeedPrefs = Boolean(
      curChatId
      && !hasChatPrefsSeeded(host.readStorage, curChatId)
      && !isDefaultQuestGenPrefs(storedPrefs),
    );
    const liveClueHighlight = syncLiveClueHighlight();
    const liveRewardScale = syncLiveRewardScale();
    return hasPendingMaintenance(stat, {
      floor: curFloor,
      chatCount: curCount,
      progressCount: curProgCount,
      chat,
      geoData: rt.readHostGeoData(),
      customQuietZones: readQuietZones(host.readStorage),
      eventHooks: rt.readHostEventHooks(),
      defaultGenPrefs: storedPrefs,
      seedGenPrefs: shouldSeedPrefs,
      bondLockEnabled: rt.bondLockEnabled,
      bondRewardPrefs: rt.bondRewardPrefs,
      clueHighlightEnabled: liveClueHighlight,
      rewardScale: liveRewardScale,
    });
  };

  return {
    cancelTimer,
    resetOnPassive,
    schedulePassAfter,
    runQuestBoardMaintenance,
    scheduleMaintenance,
    hasAnyPendingMaintenance,
  };
}
