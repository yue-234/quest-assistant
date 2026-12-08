// 后台合并维护调度循环：生成避让、去抖冷却、羁绊兜底写回与偏好播种。

import { BOARD_KEY, CORE_NAME, SPEAKER, effectiveChatCount } from '../state.js';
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

export function createMaintenanceLoop(rt) {
  const { host } = rt;
  let bgTimer = 0;
  let bgSweeping = false;
  let bgCooldownUntil = 0;
  let graceRetry = 0;
  let pendingAllowBubble = false;

  const cancelTimer = () => {
    clearTimeout(bgTimer);
    bgTimer = 0;
  };

  const resetOnPassive = () => {
    clearTimeout(bgTimer);
    graceRetry = 0;
    pendingAllowBubble = false;
  };

  const schedulePassAfter = (delayMs, allowBubble = false) => {
    if (allowBubble) pendingAllowBubble = true;
    clearTimeout(bgTimer);
    bgTimer = setTimeout(() => {
      void runQuestBoardMaintenance();
    }, delayMs);
  };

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
    rt.syncEntryUnread(stat, { allowBubble: bubbleAllowed });

    const board = stat['事件'] && stat['事件'][BOARD_KEY];
    const hasBoardObj = Boolean(board && typeof board === 'object');
    const chatSnapshot = rt.readHostChat();
    const curFloor = rt.readHostFloor();
    const curCount = effectiveChatCount(chatSnapshot);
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
      geoData: rt.readHostGeoData(),
      eventHooks: rt.readHostEventHooks(),
      defaultGenPrefs: storedPrefs,
      seedGenPrefs: shouldSeedPrefs,
      bondLockEnabled: rt.bondLockEnabled,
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
            rt.syncEntryUnread(null, { allowBubble: bubbleAllowed });
            rt.refreshOpenPanel();
          }
          bgCooldownUntil = Date.now() + 1500;
          return;
        }
      }
      const result = await commit(
        (statNow) => {
          // 在写锁回调内重读最新宿主页快照与存储态，防止排队期间聊天变化或用户刚修改偏好
          const liveChat = rt.readHostChat();
          const liveFloor = rt.readHostFloor();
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
            geoData: rt.readHostGeoData(),
            eventHooks: rt.readHostEventHooks(),
            defaultGenPrefs: liveStoredPrefs,
            seedGenPrefs: liveShouldSeed,
            bondLockEnabled: rt.bondLockEnabled,
          });
          if (maintRes && maintRes.clearedLegacyGenPrefs) clearedLegacyPrefs = true;
          return maintRes;
        },
        { core: CORE_NAME, speaker: SPEAKER, redraw: false, expectedChatId: curChatId },
      );
      if (rt.stopped || (curChatId && host.readChatId() !== curChatId)) return;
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
        rt.syncEntryUnread(null, { allowBubble: bubbleAllowed });
        rt.refreshOpenPanel();
      }
      bgCooldownUntil = Date.now() + 1500;
    } catch {
      /* 静默失败，待下次机会重试 */
    } finally {
      bgSweeping = false;
    }
  };

  const scheduleMaintenance = (fromMvuEnd = false) => {
    const snap = rt.readHostChat();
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

  const hasAnyPendingMaintenance = () => {
    const stat = host.readStat?.();
    const b = stat?.['事件']?.[BOARD_KEY];
    if (!stat || !b || typeof b !== 'object') return false;
    const chat = rt.readHostChat();
    const curFloor = rt.readHostFloor();
    const curCount = effectiveChatCount(chat);
    return hasPendingMaintenance(stat, {
      floor: curFloor,
      chatCount: curCount,
      chat,
      geoData: rt.readHostGeoData(),
      eventHooks: rt.readHostEventHooks(),
      bondLockEnabled: rt.bondLockEnabled,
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
