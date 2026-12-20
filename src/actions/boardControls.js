// 区域词条删除与过期清扫、行动立场/关注方向/委托定制/重扫与免费探索。

import { DATA } from '../data.js';
import {
  BOARD_KEY, CORE_NAME, SPEAKER, fpOf, boardNode, effectiveChatCount, progressChatCount, rescanFresh, isRescanWindowConsumed,
  normalizeDay, worldDay, addWorldDays, resolveRegion, resolveRegionText, sameRegion, isWildRegion, classifyQuietSpace, normalizeQuestCategory,
  normalizeQuestFocus, normalizeQuestStance, QUEST_STANCE_META, isOnceFocusExpired, stripQuestBackendTags, isClosedTaskStatus,
  normalizeQuestRank, extractFormalQuestRank,
  cleanRewardText, parseClaimedSet, parseLostSet,
  mergeRewardMapEntries, normalizeQuestRewards,
  CLAIMED_MARK_RE, LOST_MARK_RE,
  stripTaskTitle, matchFormalTask, extractHistoryStats, wasInHistoryFormalTasks,
  isAftermathEntryExpired, normalizeRawDiaryItems, normalizeRawLoreItems, classifyLoreNote,
  isDirectProvinceChild, formalEntriesOf,
  normalizeNoteStatus, stableQuestNoteId,
} from '../state.js';
import {
  hasCurrentGenPrefsVersion,
  isLegacyBoardGenPrefsValue,
  normalizeQuestGenPrefs,
  serializeQuestGenPrefs,
  validateQuestGenPrefs,
  summarizeQuestGenPrefs,
  isDefaultQuestGenPrefs,
} from '../questPrefs.js';
import {
  obj,
  text,
  safeStr,
  draft,
  ensureBoard,
  statBoardSignature,
} from './draft.js';

export function deleteAftermathEntry(stat, scopeKey, index, expectedText = '') {
  const rawKey = text(scopeKey);
  const trimmedKey = rawKey.trim();
  const expected = text(expectedText).trim();
  const idx = Math.floor(Number(index));
  if (!trimmedKey) return { error: '未找到要删除的词条' };

  const next = draft(stat);
  const board = ensureBoard(next);
  const root = board['余波'];
  if (!root || typeof root !== 'object' || Array.isArray(root)) {
    return { error: '未找到要删除的词条' };
  }
  const key = Object.prototype.hasOwnProperty.call(root, rawKey)
    ? rawKey
    : Object.keys(root).find((k) => text(k).trim() === trimmedKey);
  if (key === undefined) {
    return { error: '未找到要删除的词条' };
  }

  const rawVal = root[key];
  if (Array.isArray(rawVal)) {
    let targetIdx = -1;
    if (Number.isFinite(idx) && idx >= 0 && idx < rawVal.length) {
      if (!expected || text(rawVal[idx]).trim() === expected) {
        targetIdx = idx;
      }
    }
    if (targetIdx === -1 && expected) {
      targetIdx = rawVal.findIndex((x) => text(x).trim() === expected);
    }
    if (targetIdx === -1) return { error: '未找到要删除的词条' };
    rawVal.splice(targetIdx, 1);
    if (rawVal.length === 0) {
      delete root[key];
    }
  } else if (typeof rawVal === 'string') {
    const cur = rawVal.trim();
    if (!cur || (expected && cur !== expected) || (Number.isFinite(idx) && idx !== 0)) {
      return { error: '未找到要删除的词条' };
    }
    delete root[key];
  } else {
    return { error: '未找到要删除的词条' };
  }

  if (Object.keys(root).length === 0) {
    delete board['余波'];
  }
  return { stat: next, done: '已删除词条' };
}

/** 全地图（含所有区域与「世界」）是否存在已过期的限时词条。 */
export function hasExpiredAftermath(stat) {
  const currentDay = worldDay(stat);
  if (!currentDay) return false;
  const board = boardNode(stat);
  const root = board['余波'];
  if (!root || typeof root !== 'object' || Array.isArray(root)) return false;
  for (const val of Object.values(root)) {
    if (Array.isArray(val)) {
      if (val.some((item) => isAftermathEntryExpired(item, currentDay))) return true;
    } else if (typeof val === 'string') {
      if (isAftermathEntryExpired(val, currentDay)) return true;
    }
  }
  return false;
}

/** 遍历 `/事件/任务情报板/余波` 下全部键，静默移除所有已过期的限时词条并清理空键。 */
export function sweepExpiredAftermath(stat) {
  const currentDay = worldDay(stat);
  const next = draft(stat);
  const board = ensureBoard(next);
  const root = board['余波'];
  if (!currentDay || !root || typeof root !== 'object' || Array.isArray(root)) {
    return { stat: next, done: '已清理过期词条' };
  }
  for (const [k, val] of Object.entries(root)) {
    if (Array.isArray(val)) {
      const kept = val.filter((item) => !isAftermathEntryExpired(item, currentDay));
      if (kept.length > 0) root[k] = kept;
      else delete root[k];
    } else if (typeof val === 'string') {
      if (isAftermathEntryExpired(val, currentDay)) {
        delete root[k];
      }
    }
  }
  if (Object.keys(root).length === 0) {
    delete board['余波'];
  }
  return { stat: next, done: '已清理过期词条' };
}

function resolveProgressStr(chat, progressCount) {
  const hasExplicit = typeof progressCount !== 'boolean'
    && progressCount !== undefined
    && progressCount !== null
    && (typeof progressCount !== 'string' || progressCount.trim() !== '')
    && Number.isFinite(Number(progressCount));
  if (!Array.isArray(chat) && !hasExplicit) return '';
  const p = progressChatCount(chat, null, progressCount);
  return p !== null && p >= 0 ? String(p) : '';
}

function writeFocusToBoard(board, rawText, mode, effCountStr, effFloorStr = '', progCountStr = '') {
  const reqMode = mode === 'once' ? 'once' : 'long';
  const norm = normalizeQuestFocus({ 文本: rawText, 模式: reqMode });
  if (!norm.text) {
    delete board['关注方向'];
    return null;
  }
  if (norm.mode === 'once') {
    board['关注方向'] = {
      文本: norm.text,
      模式: 'once',
      消息数: effCountStr,
    };
    if (progCountStr) {
      board['关注方向']['进度'] = progCountStr;
    }
    if (!effCountStr && effFloorStr) {
      board['关注方向']['楼层'] = effFloorStr;
    }
  } else {
    board['关注方向'] = {
      文本: norm.text,
      模式: 'long',
    };
  }
  return norm;
}

/** 设定当前存档「行动立场」（仅存当前聊天 stat_data，不跨会话自动播种）。 */
export function setQuestStance(stat, rawStance) {
  const stance = normalizeQuestStance(rawStance);
  const next = draft(stat);
  const board = ensureBoard(next);
  if (stance === 'auto') {
    delete board['行动立场'];
    return { stat: next, done: '已切换当前存档行动立场为「随人设自动」' };
  }
  board['行动立场'] = stance;
  const label = QUEST_STANCE_META[stance]?.label || stance;
  return { stat: next, done: `已切换当前存档行动立场为「${label}」` };
}

/** 设定或清空任务情报板「关注方向」（主导本轮生成题材与立场视角）。 */
export function setQuestFocus(stat, rawText, { mode = 'long', chatCount, progressCount, chat, floor } = {}) {
  const eff = effectiveChatCount(chat, chatCount);
  const effStr = eff !== undefined && eff !== null ? String(eff) : '';
  const effFloorStr = !effStr && floor !== undefined && floor !== null && floor !== '' ? String(floor) : '';
  const progStr = resolveProgressStr(chat, progressCount);
  const next = draft(stat);
  const board = ensureBoard(next);
  const written = writeFocusToBoard(board, rawText, mode, effStr, effFloorStr, progStr);
  if (!written) {
    return { stat: next, done: '已清空关注方向，恢复通用情报生成' };
  }
  const modeDesc = written.mode === 'once' ? '仅本次' : '长期';
  return { stat: next, done: `已设定${modeDesc}关注方向「${written.text}」` };
}

/** 当前是否存在已过期的「仅本次」关注方向。 */
export function hasExpiredOnceFocus(stat, current = {}) {
  return isOnceFocusExpired(boardNode(stat), current);
}

/** 清理已过期的「仅本次」关注方向（传 current 时按新鲜度校验；未传 current 时直接清理 once 项）。 */
export function clearExpiredOnceFocus(stat, current) {
  const next = draft(stat);
  const board = ensureBoard(next);
  const rawFocus = board['关注方向'];
  const focus = normalizeQuestFocus(rawFocus);
  const rawIsOnce = !!(rawFocus && typeof rawFocus === 'object' && !Array.isArray(rawFocus)
    && (rawFocus['模式'] === 'once' || rawFocus.mode === 'once'));
  if (focus.mode !== 'once' && !rawIsOnce) {
    return { stat: next, done: '无需清理关注方向' };
  }
  if (current !== undefined && focus.text && !isOnceFocusExpired(board, current)) {
    return { stat: next, done: '关注方向尚未过期' };
  }
  delete board['关注方向'];
  return { stat: next, done: '已清理过期的仅本次关注方向' };
}

function applyRescanFocus(board, effCountStr, effFloorStr, focusText, focusMode, current = {}, progCountStr = '') {
  if (focusText !== undefined) {
    writeFocusToBoard(board, focusText, focusMode || 'long', effCountStr, effFloorStr, progCountStr);
    return;
  }
  const existing = normalizeQuestFocus(board['关注方向']);
  if (existing.text && existing.mode === 'once') {
    if (isOnceFocusExpired(board, current)) {
      delete board['关注方向'];
    } else {
      const nextFocus = {
        文本: existing.text,
        模式: 'once',
        消息数: effCountStr,
      };
      if (progCountStr) {
        nextFocus['进度'] = progCountStr;
      }
      if (!effCountStr && effFloorStr) {
        nextFocus['楼层'] = effFloorStr;
      }
      board['关注方向'] = nextFocus;
    }
  }
}

/** 设定或恢复任务情报板「生成偏好」（四大风格三态与词条明细）。 */
export function setQuestGenPrefs(stat, rawPrefs) {
  const norm = normalizeQuestGenPrefs(rawPrefs);
  const check = validateQuestGenPrefs(norm);
  if (!check.ok) {
    return { error: check.error };
  }
  const next = draft(stat);
  const board = ensureBoard(next);
  const serialized = serializeQuestGenPrefs(norm);
  if (!serialized) {
    delete board['生成偏好'];
    return { stat: next, done: '已恢复全部均衡的默认风格偏好' };
  }
  board['生成偏好'] = serialized;
  return { stat: next, done: `已保存委托偏好（${summarizeQuestGenPrefs(norm)}）` };
}

function writeRescanGenPrefs(board, rawPrefs) {
  if (rawPrefs === undefined) return { ok: true };
  const norm = normalizeQuestGenPrefs(rawPrefs);
  const check = validateQuestGenPrefs(norm);
  if (!check.ok) return { ok: false, error: check.error };
  const serialized = serializeQuestGenPrefs(norm);
  if (!serialized) delete board['生成偏好'];
  else board['生成偏好'] = serialized;
  return { ok: true };
}

function isMalformedGenPrefsValue(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return true;
  if (!hasCurrentGenPrefsVersion(raw)) return true;
  const norm = normalizeQuestGenPrefs(raw);
  if (isDefaultQuestGenPrefs(norm)) return true;
  return !validateQuestGenPrefs(norm).ok;
}

function hasMalformedGenPrefs(stat) {
  const board = boardNode(stat);
  if (!Object.prototype.hasOwnProperty.call(board, '生成偏好')) return false;
  return isMalformedGenPrefsValue(board['生成偏好']);
}

function findPrevValidGenPrefs(stat, { prevStat, chat, historyStats } = {}) {
  const inspect = (candidate) => {
    if (!candidate || typeof candidate !== 'object') return null;
    const prevBoard = boardNode(candidate);
    if (!Object.prototype.hasOwnProperty.call(prevBoard, '生成偏好')) {
      return { resolved: true, value: null };
    }
    const prevRaw = prevBoard['生成偏好'];
    if (isMalformedGenPrefsValue(prevRaw)) return { resolved: false, value: null };
    const serialized = serializeQuestGenPrefs(normalizeQuestGenPrefs(prevRaw));
    return { resolved: true, value: serialized || null };
  };

  if (prevStat !== undefined) {
    if (prevStat === null) return null;
    const first = inspect(prevStat);
    if (first && first.resolved) return first.value;
  }

  const list = Array.isArray(historyStats) ? historyStats : extractHistoryStats(chat);
  if (!list.length) return null;
  let curSig = null;
  const startIdx = prevStat !== undefined ? list.indexOf(prevStat) + 1 : 0;
  if (prevStat !== undefined && startIdx === 0) return null;
  for (let i = startIdx; i < list.length; i += 1) {
    const hs = list[i];
    if (!hs || typeof hs !== 'object') continue;
    if (hs === stat) continue;
    if (curSig === null) curSig = statBoardSignature(stat);
    if (statBoardSignature(hs) === curSig) continue;
    const hit = inspect(hs);
    if (hit && hit.resolved) return hit.value;
  }
  return null;
}

function repairMalformedGenPrefs(stat, { prevStat, chat, historyStats } = {}) {
  if (!hasMalformedGenPrefs(stat)) return { stat, changed: false, clearedLegacy: false };
  const curRaw = boardNode(stat)['生成偏好'];
  const wasLegacy = isLegacyBoardGenPrefsValue(curRaw);
  const next = draft(stat);
  const board = ensureBoard(next);
  const recovered = findPrevValidGenPrefs(stat, { prevStat, chat, historyStats });
  if (recovered) {
    board['生成偏好'] = recovered;
    return { stat: next, changed: true, clearedLegacy: false };
  }
  delete board['生成偏好'];
  return { stat: next, changed: true, clearedLegacy: wasLegacy };
}

function shouldSeedBoardGenPrefs(stat, { defaultGenPrefs, seedGenPrefs = false } = {}) {
  if (!seedGenPrefs || !defaultGenPrefs) return false;
  const board = boardNode(stat);
  const raw = board['生成偏好'];
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    if (!isDefaultQuestGenPrefs(normalizeQuestGenPrefs(raw)) || Object.keys(raw).length > 0) {
      return false;
    }
  }
  const norm = normalizeQuestGenPrefs(defaultGenPrefs);
  if (isDefaultQuestGenPrefs(norm)) return false;
  return validateQuestGenPrefs(norm).ok;
}

/** 预约下一回合重扫当前区域任务情报（保留已接取与已锁定项，未接取未锁定的旧剧情/主线/支线一并刷新；跨入新野外冒险区首次探索免费）。 */
export function requestQuestRescan(
  stat,
  floor,
  chatCount,
  {
    nullCore = false,
    chat,
    lastIsAssistant,
    progressCount,
    focusText,
    focusMode,
    stance,
    genPrefs,
    geoData = null,
    customQuietZones = null,
    eventHooks = null,
  } = {},
) {
  const effectiveCount = effectiveChatCount(chat, chatCount);
  const effCountStr = effectiveCount !== undefined && effectiveCount !== null ? String(effectiveCount) : '';
  const effFloorStr = !effCountStr && floor !== undefined && floor !== null && floor !== '' ? String(floor) : '';
  const progCountStr = resolveProgressStr(chat, progressCount);
  const boardNow = boardNode(stat);
  if (rescanFresh(obj(boardNow['待重扫']), { floor, chatCount: effectiveCount, progressCount, chat, lastIsAssistant })) {
    return { error: '本回合已经预约过地区重扫了，等下一回合刷新' };
  }
  const { region, noLocation, hookQuietZone, quietSpaceInfo } = isQuietOrNoLocationStat(stat, {
    geoData,
    customQuietZones,
    eventHooks,
  });
  if (quietSpaceInfo.quiet || hookQuietZone) {
    return { error: '当前位于特殊或私密静默空间，不刷新本地委托' };
  }
  const boardKeyNow = safeStr(boardNow['区域键'] || boardNow['区域']).trim();
  const boardNameNow = safeStr(boardNow['区域'] || boardNow['区域名']).trim();
  const hasBoardRegion = !!(boardKeyNow || boardNameNow);
  const isWildFree = !noLocation
    && isWildRegion(region, geoData)
    && (!hasBoardRegion || !sameRegion(region, boardKeyNow, boardNameNow, geoData));

  const curDay = (!isWildFree && nullCore) ? worldDay(stat) : '';
  const prevLastRescanDay = typeof boardNow['上次重扫日'] === 'string' ? boardNow['上次重扫日'] : '';
  if (!isWildFree) {
    if (nullCore) {
      if (!curDay) {
        return { error: '当前存档尚未读取到世界时间，请先推进一轮或检查角色卡变量后再重扫' };
      }
      if (noLocation) {
        return { error: '当前尚未读取到世界地点，请先推进一轮后再重扫' };
      }
      const lastDay = normalizeDay(boardNow['上次重扫日']);
      if (lastDay && curDay === lastDay) {
        return { error: '今日已重扫过本地情报，请等次日再试' };
      }
    } else {
      if (noLocation) {
        return { error: '当前尚未读取到世界地点，请先推进一轮后再重扫' };
      }
      const cost = DATA.questBoard.rescanFp;
      if (fpOf(stat) < cost) {
        return { error: `命运点数不足：地区重扫需要 ${cost} FP，现有 ${fpOf(stat)} FP` };
      }
    }
  }

  const next = draft(stat);
  const board = ensureBoard(next);
  if (!isWildFree) {
    if (nullCore) {
      if (curDay) board['上次重扫日'] = curDay;
    } else {
      next['命运点数'] = fpOf(stat) - DATA.questBoard.rescanFp;
    }
  }
  board['待重扫'] = {
    楼层: floor === undefined || floor === null ? '' : String(floor),
    消息数: effCountStr,
    ...(progCountStr ? { 进度: progCountStr } : {}),
    ...(isWildFree
      ? { 野外免费探索: true, 免费重扫: true }
      : (nullCore
        ? { 免费重扫: true, 原上次重扫日: prevLastRescanDay }
        : { 花费FP: DATA.questBoard.rescanFp })),
  };
  applyRescanFocus(board, effCountStr, effFloorStr, focusText, focusMode, {
    floor,
    chatCount: effectiveCount,
    progressCount,
    chat,
    lastIsAssistant,
  }, progCountStr);
  if (stance !== undefined) {
    const normStance = normalizeQuestStance(stance);
    if (normStance === 'auto') delete board['行动立场'];
    else board['行动立场'] = normStance;
  }
  if (genPrefs !== undefined) {
    const prefRes = writeRescanGenPrefs(board, genPrefs);
    if (!prefRes.ok) return { error: prefRes.error };
  } else if (Object.prototype.hasOwnProperty.call(board, '生成偏好') && isMalformedGenPrefsValue(board['生成偏好'])) {
    delete board['生成偏好'];
  }
  return {
    stat: next,
    done: isWildFree
      ? '已启动当前野外区域机遇探索（免费），下一回合将生成本地遭遇与线索（已接取与已锁定委托保留）'
      : (nullCore
        ? '已启动今日免费地区情报重扫，下一回合刷新未接取且未锁定情报'
        : `已扣除 ${DATA.questBoard.rescanFp} FP 启动地区情报重扫，下一回合刷新未接取且未锁定情报`),
  };
}

function isQuietOrNoLocationStat(stat, { geoData = null, customQuietZones = null, eventHooks = null } = {}) {
  const region = resolveRegion(stat, geoData);
  const noLocation = !(region.key || region.name);
  const godNationName = safeStr(obj(obj(obj(obj(stat)['主角'])['登神长阶'])['神国'])['名称']).trim();
  const hookQuietZone = Boolean(
    eventHooks
    && typeof eventHooks === 'object'
    && !Array.isArray(eventHooks)
    && Object.values(eventHooks).some(
      (cfg) => cfg && typeof cfg === 'object' && !Array.isArray(cfg) && cfg.active === true && cfg.quietZone === true,
    ),
  );
  const quietSpaceInfo = noLocation
    ? { quiet: false, reason: '', matched: '' }
    : classifyQuietSpace(region.raw, {
      region,
      geoData,
      godNationName,
      customZones: customQuietZones,
    });
  return { region, noLocation, hookQuietZone, quietSpaceInfo };
}

function refundPendingRescanToDraft(stat, next, board, pending, { nullCore = false } = {}) {
  if (pending['野外免费探索'] === true || pending['免费探索'] === true) {
    if (Object.keys(board).length === 0) delete next['事件'][BOARD_KEY];
    return { refunded: false, kind: 'wild' };
  }
  const isFree = pending['免费重扫'] === true
    || (pending['花费FP'] === undefined && nullCore === true);
  if (isFree) {
    if (Object.prototype.hasOwnProperty.call(pending, '原上次重扫日')) {
      const prevDay = typeof pending['原上次重扫日'] === 'string' ? pending['原上次重扫日'].trim() : '';
      if (prevDay) board['上次重扫日'] = prevDay;
      else delete board['上次重扫日'];
    } else {
      const curDay = worldDay(stat);
      if (curDay && normalizeDay(board['上次重扫日']) === curDay) {
        delete board['上次重扫日'];
      }
    }
    return { refunded: true, kind: 'free' };
  }
  const rawCost = Number(pending['花费FP']);
  const refund = Number.isFinite(rawCost) && rawCost > 0 ? rawCost : DATA.questBoard.rescanFp;
  next['命运点数'] = fpOf(stat) + refund;
  return { refunded: true, kind: 'fp', refund };
}

/** 取消尚未随下一轮回复生效的地区情报重扫预约，并原路退还 FP 或恢复今日免费次数。 */
export function cancelQuestRescan(
  stat,
  floor,
  chatCount,
  { nullCore = false, chat, lastIsAssistant, progressCount } = {},
) {
  const effectiveCount = effectiveChatCount(chat, chatCount);
  const boardNow = boardNode(stat);
  const pending = obj(boardNow['待重扫']);
  if (
    !Object.keys(pending).length
    || !rescanFresh(pending, { floor, chatCount: effectiveCount, progressCount, chat, lastIsAssistant })
  ) {
    return { error: '当前没有可取消的预约重扫' };
  }

  const next = draft(stat);
  const board = ensureBoard(next);
  delete board['待重扫'];

  const refRes = refundPendingRescanToDraft(stat, next, board, pending, { nullCore });
  if (refRes.kind === 'wild') {
    return { stat: next, done: '已取消野外区域探索预约' };
  }
  if (refRes.kind === 'free') {
    return { stat: next, done: '已取消地区情报重扫预约，今日免费次数已恢复' };
  }
  return { stat: next, done: `已取消地区情报重扫预约，已退还 ${refRes.refund} FP` };
}

/** 重扫请求是否已随主模型回复落地消费，可由界面或后台维护安全清理。 */
export function questRescanDone(
  stat,
  currentFloor,
  currentCount,
  { chat, lastIsAssistant, progressCount } = {},
) {
  const pending = obj(boardNode(stat)['待重扫']);
  return isRescanWindowConsumed(pending, {
    floor: currentFloor,
    chatCount: currentCount,
    progressCount,
    chat,
    lastIsAssistant,
  });
}

/** 清掉已消费的重扫请求标记（若因生成前处于静默空间或空地点被跳过而残留，自动退还 FP / 恢复免费次数避免吞款）。 */
export function clearQuestRescan(
  stat,
  { refundIfQuietOrNoLoc = false, prevStat = null, geoData = null, customQuietZones = null, eventHooks = null } = {},
) {
  const pending = obj(boardNode(stat)['待重扫']);
  const next = draft(stat);
  const board = ensureBoard(next);
  delete board['待重扫'];
  if (refundIfQuietOrNoLoc && Object.keys(pending).length) {
    const { noLocation, hookQuietZone, quietSpaceInfo } = isQuietOrNoLocationStat(prevStat || stat, {
      geoData,
      customQuietZones,
      eventHooks,
    });
    if (noLocation || quietSpaceInfo.quiet || hookQuietZone) {
      const refRes = refundPendingRescanToDraft(stat, next, board, pending, { nullCore: false });
      if (refRes.refunded) {
        return {
          stat: next,
          refunded: true,
          done: refRes.kind === 'free'
            ? '静默空间跳过重扫，今日免费次数已自动恢复'
            : `静默空间跳过重扫，已自动退还 ${refRes.refund} FP`,
        };
      }
    }
  }
  return { stat: next, done: '地区重扫标记已清空' };
}



export {
  hasMalformedGenPrefs,
  repairMalformedGenPrefs,
  shouldSeedBoardGenPrefs,
};
