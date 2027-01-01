// 结案回执生成/自动捕获、已阅与收起、跨区及完结任务清扫。

import {
  BOARD_KEY, CORE_NAME, SPEAKER, fpOf, boardNode, effectiveChatCount, progressChatCount, lastNonSystemIsAssistant,
  normalizeDay, worldDay, addWorldDays, resolveRegion, resolveRegionText, sameRegion, isWildRegion, normalizeQuestCategory,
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
import { isStoryArcTitle } from '../storyArc.js';
import {
  obj,
  text,
  safeStr,
  draft,
  ensureBoard,
  boardEntriesOf,
  hasBoardObject,
  findImmediatePrevStat,
} from './draft.js';
import {
  everSetsOf,
  isQuestEntryClosed,
  activeBoardRewardKeySet,
  activeExternalNotesKeySet,
  pruneExternalNotesList,
  activeBoardNoteKeySet,
  pruneBoardMapKeys,
  FAILED_OR_CANCELED_RE,
  PARTIAL_DONE_STATUS_RE,
  applyInterludeCooldown,
  updateDirectorAfterSweep,
} from './director.js';

const MAX_RECEIPTS = 10;
const ABANDONED_STATUS_RE = /(?:已放弃|放弃|已取消|取消|已终止|已作废)/;
const FAILED_STATUS_RE = /(?:已失败|失败)/;
const GLOBAL_DONE_OVERRIDE_RE = /(?:(?:全部|所有|全数|全线|全程|总|整体|最终|最后一)(?:阶段|目标|步骤|环节|条件|任务|委托)?(?:均|都)?(?:已)?(?:圆满|完美|顺利|彻底)?(?:完成|达成|完结|结案)|(?:(?<![子小分中后初首]|前置|前期|初期|分支)(?:任务|委托)|整体|主线|支线|本案)(?:已)?(?:全部|圆满|完美|顺利|彻底)?(?:完成|完结|结案))/;
const GLOBAL_FAIL_OR_ABORT_RE = /(?:彻底失败|全线失败|(?:(?<![子小分中后初首]|前置|前期|初期|分支)(?:任务|委托)|整体|主线|支线|本案)(?:已)?(?:彻底)?(?:失败|取消|放弃|终止|作废)|已取消|已放弃|已终止|已作废)/;
const EXPLICIT_FAIL_REASON_RE = /(?:彻底失败|任务失败|失利)/;
const RECEIPT_REASON_TRIM_RE = /^[\s，,；;。、：:\-—|｜]+|[\s，,；;、：:\-—|｜]+$/g;

function extractLastProgressClause(rawText) {
  const s = text(rawText).trim();
  if (!s) return '';
  const parts = s
    .split(/[\r\n;；]+|(?=\[\s*\d{1,6}[^\]\r\n]{1,20}\])/)
    .map((p) => p.trim())
    .filter(Boolean);
  const last = parts.length ? parts[parts.length - 1] : s;
  const cleaned = last
    .replace(/^\[\s*[^\]\r\n]{1,24}\]\s*/g, '')
    .replace(/\s+/g, ' ')
    .replace(RECEIPT_REASON_TRIM_RE, '')
    .trim();
  return cleaned.length > 80 ? cleaned.slice(0, 80).trim() : cleaned;
}

function findRaceStageEntry(board, id, title, rawKey = '', entry = null) {
  const stageMap = board && typeof board === 'object' ? board['竞速暂存'] : null;
  if (!stageMap || typeof stageMap !== 'object' || Array.isArray(stageMap)) return null;
  const r = obj(entry);
  const cleanTitle = stripQuestBackendTags(title);
  const candidates = [id, rawKey, r['id'], r['编号'], title, cleanTitle];
  const tried = new Set();
  for (const cand of candidates) {
    for (const key of [text(cand), text(cand).trim()]) {
      if (!key || tried.has(key)) continue;
      tried.add(key);
      if (Object.prototype.hasOwnProperty.call(stageMap, key)) {
        const val = stageMap[key];
        if (val && typeof val === 'object' && !Array.isArray(val)) return val;
      }
    }
  }
  return null;
}

const EXPLICIT_ID_SYM = Symbol('hasExplicitId');

/** 仅采信通过 isClosedTaskStatus 校验的终态文案，防止上轮分段进行态污染本轮结案终局判定。 */
function resolveClosedStatusText(formal, prevFormal) {
  const cur = safeStr(formal?.status).trim();
  if (cur && isClosedTaskStatus(cur)) return cur;
  const prev = safeStr(prevFormal?.status).trim();
  if (prev && isClosedTaskStatus(prev)) return prev;
  return '';
}

function buildReceiptRecord({
  id,
  rawKey = '',
  hasExplicitId = true,
  fromFormalOnly = false,
  entry,
  stat,
  board,
  prevBoard = null,
  formal = null,
  prevFormal = null,
}) {
  const r = obj(entry);
  const rawTitle = safeStr(r['标题']).trim();
  const cleanTitle = stripQuestBackendTags(rawTitle) || rawTitle;
  if (!cleanTitle) return null;
  const itemId = text(id).trim() || cleanTitle;
  const category = normalizeQuestCategory(r['类别']);
  const isEventChainEntry = /[【\[]\s*事件链\s*[】\]]/.test(`${safeStr(r['真相'])} ${rawTitle}`)
    || safeStr(r['来源']).trim() === '事件链';
  const rank = normalizeQuestRank(r['等级'], { fallback: 'C', allowSpecial: true });

  const curClaimed = obj(board['已兑现']);
  const curLost = obj(board['已失效']);
  const prevClaimed = prevBoard ? obj(prevBoard['已兑现']) : {};
  const prevLost = prevBoard ? obj(prevBoard['已失效']) : {};
  const extraKeys = [safeStr(r['id']).trim(), safeStr(r['编号']).trim(), cleanTitle];
  const claimedInfo = parseClaimedSet([
    ...mergeRewardMapEntries(prevClaimed, itemId, rawTitle, rawKey, extraKeys),
    ...mergeRewardMapEntries(curClaimed, itemId, rawTitle, rawKey, extraKeys),
  ]);
  const lostInfo = parseLostSet([
    ...mergeRewardMapEntries(prevLost, itemId, rawTitle, rawKey, extraKeys),
    ...mergeRewardMapEntries(curLost, itemId, rawTitle, rawKey, extraKeys),
  ]);
  const rawRewards = normalizeQuestRewards(r['预期收益']);

  const raceStage = findRaceStageEntry(board, itemId, rawTitle, rawKey, r)
    || (prevBoard ? findRaceStageEntry(prevBoard, itemId, rawTitle, rawKey, r) : null);

  const stageRumor = raceStage
    ? (Array.isArray(raceStage['待揭晓风声']) ? raceStage['待揭晓风声'][raceStage['待揭晓风声'].length - 1] : raceStage['待揭晓风声'])
    : '';
  const failEvidenceReason = extractLastProgressClause(formal?.progress)
    || extractLastProgressClause(prevFormal?.progress)
    || extractLastProgressClause(r['进展'] || r['动态'] || r['最新进展'])
    || extractLastProgressClause(stageRumor);
  const reason = failEvidenceReason || extractLastProgressClause(r['简介']);

  const statusText = resolveClosedStatusText(formal, prevFormal);
  const isPartialStatus = Boolean(statusText && PARTIAL_DONE_STATUS_RE.test(statusText));
  const isGlobalDoneOverride = Boolean(
    statusText
    && GLOBAL_DONE_OVERRIDE_RE.test(statusText)
    && !GLOBAL_FAIL_OR_ABORT_RE.test(statusText),
  );
  const explicitDone = Boolean(
    statusText
    && (
      isGlobalDoneOverride
      || (/(?:已完成|完成|已完结|完结|已结案|结案)/.test(statusText) && !FAILED_OR_CANCELED_RE.test(statusText))
    ),
  );
  const slotFlags = rawRewards.map((rw, rwIdx) => {
    const slot = rwIdx + 1;
    const cleanText = cleanRewardText(rw) || rw;
    const compact = cleanText.replace(/\s+/g, '');
    const claimed = CLAIMED_MARK_RE.test(rw) || claimedInfo.slots.has(slot) || claimedInfo.texts.has(compact);
    const explicitLost = LOST_MARK_RE.test(rw) || lostInfo.slots.has(slot) || lostInfo.texts.has(compact);
    return { slot, cleanText, claimed, explicitLost };
  });
  if (
    isPartialStatus
    && !fromFormalOnly
    && !isEventChainEntry
    && category !== '支线任务'
    && slotFlags.length > 0
    && !slotFlags.some((f) => !f.claimed && f.explicitLost)
    && !slotFlags[0].claimed
  ) {
    slotFlags[0].explicitLost = true;
  }
  const hasExplicitClaimed = slotFlags.some((f) => f.claimed);
  const hasExplicitLost = slotFlags.some((f) => !f.claimed && f.explicitLost);
  const remainingSlotsCount = slotFlags.filter((f) => !f.claimed && !f.explicitLost).length;
  const cleanedFailReason = failEvidenceReason.replace(
    /(?:避免|防止|以免|险些|差点儿?|险遭|几乎|未能|未|没有|并未|并非|不至于)\s*(?:彻底失败|全线失败|任务失败|失利)/g,
    '',
  );

  let outcomeLabel = '已完成';
  if (!isGlobalDoneOverride && ABANDONED_STATUS_RE.test(statusText)) {
    outcomeLabel = '已放弃';
  } else if (!isGlobalDoneOverride && FAILED_STATUS_RE.test(statusText)) {
    outcomeLabel = '已失败';
  } else if (isPartialStatus) {
    outcomeLabel = '折损结案';
  } else if (explicitDone) {
    outcomeLabel = hasExplicitLost ? '折损结案' : '已完成';
  } else if (raceStage && raceStage['待失败结案'] === true) {
    outcomeLabel = '已失败';
  } else if (!hasExplicitClaimed && hasExplicitLost && remainingSlotsCount === 0) {
    outcomeLabel = '已失败';
  } else if (/(?:彻底失败|全线失败|任务失败)/.test(cleanedFailReason)) {
    outcomeLabel = '已失败';
  } else if (!hasExplicitClaimed && EXPLICIT_FAIL_REASON_RE.test(cleanedFailReason)) {
    outcomeLabel = '已失败';
  } else if (hasExplicitLost) {
    outcomeLabel = '折损结案';
  }

  const autoClaimOnClose = outcomeLabel === '已完成' || outcomeLabel === '折损结案';
  const autoLoseOnClose = outcomeLabel === '已失败' || outcomeLabel === '已放弃';
  const rewardsSummary = slotFlags.map(({ slot, cleanText, claimed, explicitLost }) => {
    const finalClaimed = claimed || (autoClaimOnClose && !explicitLost);
    const lost = !finalClaimed && (explicitLost || autoLoseOnClose);
    return {
      栏号: slot,
      文本: cleanText,
      状态: finalClaimed ? 'claimed' : (lost ? 'lost' : 'open'),
    };
  });

  const closedDay = worldDay(stat) || normalizeDay(board['更新日']) || '';
  const rec = {
    id: itemId,
    标题: cleanTitle,
    类别: category,
    等级: rank,
    ...(isEventChainEntry ? { 事件链: true } : {}),
    终局: outcomeLabel,
    原因: reason,
    结案日: closedDay,
    收益结算: rewardsSummary,
    已阅: false,
  };
  Object.defineProperty(rec, EXPLICIT_ID_SYM, { value: Boolean(hasExplicitId), enumerable: false });
  return rec;
}

function receiptIdOf(item, idx) {
  const r = obj(item);
  return safeStr(r['id'] ?? r['编号'] ?? r.id ?? '').trim() || `rcpt${idx + 1}`;
}

function resolveOptionalProgress(chat, progressCount) {
  const hasExplicit = typeof progressCount !== 'boolean'
    && progressCount !== undefined
    && progressCount !== null
    && (typeof progressCount !== 'string' || progressCount.trim() !== '')
    && Number.isFinite(Number(progressCount));
  if (!Array.isArray(chat) && !hasExplicit) return null;
  const p = progressChatCount(chat, null, progressCount);
  return p !== null && Number.isFinite(Number(p)) && p >= 0 ? Math.floor(Number(p)) : null;
}

function resolveReceiptProgressStr(chat, progressCount) {
  const p = resolveOptionalProgress(chat, progressCount);
  return p !== null ? String(p) : '';
}

function applyReceiptReadStamp(target, countStr, existingCount, progStr, existingProg) {
  const finalCount = countStr || existingCount;
  const finalProg = progStr || existingProg;
  if (finalCount || !finalProg) {
    target['已阅消息数'] = finalCount || '0';
  }
  if (finalProg) {
    target['已阅进度'] = finalProg;
  }
}

function appendReceipts(board, records, { chat, chatCount, progressCount } = {}) {
  if (!Array.isArray(records) || !records.length) return false;
  const eff = effectiveChatCount(chat, chatCount);
  const curCount = eff !== undefined && eff !== null && Number.isFinite(Number(eff)) ? Number(eff) : null;
  const countStr = curCount !== null ? String(curCount) : '0';
  const progStr = resolveReceiptProgressStr(chat, progressCount);

  const existing = [];
  if (Array.isArray(board['待阅回执'])) {
    for (let i = 0; i < board['待阅回执'].length; i += 1) {
      const x = board['待阅回执'][i];
      if (x && typeof x === 'object' && !Array.isArray(x)) existing.push({ ...x });
    }
  }
  const existingKeys = existing.map((r, idx) => ({
    id: receiptIdOf(r, idx),
    norm: stripTaskTitle(stripQuestBackendTags(safeStr(r['标题'] ?? r.title).trim())),
  }));
  let added = false;
  for (const rec of records) {
    if (!rec) continue;
    const rid = text(rec.id).trim();
    const rNorm = stripTaskTitle(rec['标题']);
    const recHasExplicit = rec[EXPLICIT_ID_SYM] !== undefined ? Boolean(rec[EXPLICIT_ID_SYM]) : true;
    const isDup = existingKeys.some((ex) => (
      (rNorm && ex.norm && ex.norm === rNorm)
      || (recHasExplicit && rid && ex.id === rid)
    ));
    if (isDup) continue;
    const cleanRec = { ...rec };
    delete cleanRec[EXPLICIT_ID_SYM];
    existing.push(cleanRec);
    existingKeys.push({ id: rid || `rcpt${existing.length}`, norm: rNorm });
    added = true;
  }
  if (!added) return false;

  const activeIndices = [];
  const unreadActiveIndices = [];
  const readActiveIndices = [];
  for (let i = 0; i < existing.length; i += 1) {
    const item = existing[i];
    if (item['已收起'] === true || item.dismissed === true) continue;
    activeIndices.push(i);
    if (item['已阅'] ?? item.read) readActiveIndices.push(i);
    else unreadActiveIndices.push(i);
  }
  if (activeIndices.length <= MAX_RECEIPTS) {
    board['待阅回执'] = existing;
    return true;
  }
  const keepVisible = new Set();
  for (const idx of unreadActiveIndices.slice(-MAX_RECEIPTS)) {
    keepVisible.add(idx);
  }
  const remainSlots = MAX_RECEIPTS - keepVisible.size;
  if (remainSlots > 0) {
    for (const idx of readActiveIndices.slice(-remainSlots)) {
      keepVisible.add(idx);
    }
  }
  board['待阅回执'] = existing.map((item, idx) => {
    if (item['已收起'] === true || item.dismissed === true) return item;
    if (keepVisible.has(idx)) return item;
    const existingCount = safeStr(item['已阅消息数'] ?? item.readMsgCount).trim();
    const existingProg = safeStr(item['已阅进度'] ?? item.readProgress).trim();
    const tomb = {
      id: receiptIdOf(item, idx),
      标题: safeStr(item['标题'] ?? item.title).trim(),
      已收起: true,
      已阅: true,
    };
    applyReceiptReadStamp(tomb, countStr, existingCount, progStr, existingProg);
    return tomb;
  });
  return true;
}

function findAiRemovedClosedEntries(stat, current = {}) {
  if (!hasBoardObject(stat)) return [];
  const board = boardNode(stat);
  const prevStat = current.prevStat !== undefined
    ? current.prevStat
    : findImmediatePrevStat(stat, current);
  if (!prevStat) return [];
  const prevBoard = boardNode(prevStat);
  const prevEntries = boardEntriesOf(prevBoard);
  const curEntries = boardEntriesOf(board);
  const curExplicitIdSet = new Set();
  const curTitleSet = new Set();
  const curNormSet = new Set();
  for (const e of curEntries) {
    if (e.hasExplicitId) {
      if (e.id) curExplicitIdSet.add(e.id);
      if (e.rawKey) curExplicitIdSet.add(e.rawKey);
      if (e.rawKey && e.rawKey.trim()) curExplicitIdSet.add(e.rawKey.trim());
      if (e.rawId) curExplicitIdSet.add(e.rawId);
      const rId = safeStr(e.raw['id']).trim();
      const rNum = safeStr(e.raw['编号']).trim();
      if (rId) curExplicitIdSet.add(rId);
      if (rNum) curExplicitIdSet.add(rNum);
    }
    if (e.title) {
      curTitleSet.add(e.title);
      const n = stripTaskTitle(e.title);
      if (n) curNormSet.add(n);
    }
  }

  const ignoredList = Array.isArray(board['忽略'])
    ? board['忽略'].map((x) => safeStr(x).trim()).filter(Boolean)
    : [];
  const ignoredSet = new Set(ignoredList);
  const ignoredNormSet = new Set(ignoredList.map(stripTaskTitle).filter(Boolean));

  // 包含 已收起: true 的同楼层墓碑，防止手动收起后在同楼层被重新捕获
  const existingReceiptsInfo = [];
  if (Array.isArray(board['待阅回执'])) {
    for (let idx = 0; idx < board['待阅回执'].length; idx += 1) {
      const r = board['待阅回执'][idx];
      if (!r || typeof r !== 'object' || Array.isArray(r)) continue;
      existingReceiptsInfo.push({
        id: receiptIdOf(r, idx),
        norm: stripTaskTitle(stripQuestBackendTags(safeStr(r['标题'] ?? r.title).trim())),
      });
    }
  }

  const curFormalList = formalEntriesOf(stat);
  const prevFormalList = formalEntriesOf(prevStat);
  const { set: prevEverSet, normSet: prevEverNormSet } = everSetsOf(prevBoard);
  const prevClaimedMap = obj(prevBoard['已兑现']);
  const prevLostMap = obj(prevBoard['已失效']);
  const curClaimedMap = obj(board['已兑现']);
  const curLostMap = obj(board['已失效']);

  const matched = [];
  for (const e of prevEntries) {
    if (!e.title) continue;
    const norm = stripTaskTitle(e.title);
    const eRawIdField = safeStr(e.raw['id']).trim();
    const eRawNumField = safeStr(e.raw['编号']).trim();
    if (
      curTitleSet.has(e.title)
      || (norm && curNormSet.has(norm))
      || (e.hasExplicitId && (
        (e.id && curExplicitIdSet.has(e.id))
        || (e.rawKey && curExplicitIdSet.has(e.rawKey))
        || (e.rawId && curExplicitIdSet.has(e.rawId))
        || (eRawIdField && curExplicitIdSet.has(eRawIdField))
        || (eRawNumField && curExplicitIdSet.has(eRawNumField))
      ))
    ) {
      continue;
    }
    if (
      (e.hasExplicitId && e.id && ignoredSet.has(e.id))
      || ignoredSet.has(e.title)
      || (norm && ignoredNormSet.has(norm))
    ) {
      continue;
    }
    const alreadyCaptured = existingReceiptsInfo.some((r) => (
      (norm && r.norm && norm === r.norm)
      || (e.hasExplicitId && e.id && r.id === e.id)
    ));
    if (alreadyCaptured) {
      continue;
    }

    const curFormal = matchFormalTask(curFormalList, e.title);
    // 仍在当前正式任务列表且处于进行中：并非结案，不捕获
    if (curFormal && !isClosedTaskStatus(curFormal.status)) continue;

    const prevFormal = matchFormalTask(prevFormalList, e.title);
    const closedInCurFormal = !!(curFormal && isClosedTaskStatus(curFormal.status));
    const wasInPrevFormal = !!prevFormal;
    const wasEverAccepted = prevEverSet.has(e.id)
      || (!!eRawIdField && prevEverSet.has(eRawIdField))
      || (!!eRawNumField && prevEverSet.has(eRawNumField))
      || prevEverSet.has(e.title)
      || (!!e.rawKey && prevEverSet.has(e.rawKey))
      || (!!norm && prevEverNormSet.has(norm));
    const extraKeys = [eRawIdField, eRawNumField, stripQuestBackendTags(e.title)];
    const hasRewardHistory = mergeRewardMapEntries(prevClaimedMap, e.id, e.title, e.rawKey, extraKeys).length > 0
      || mergeRewardMapEntries(prevLostMap, e.id, e.title, e.rawKey, extraKeys).length > 0
      || mergeRewardMapEntries(curClaimedMap, e.id, e.title, e.rawKey, extraKeys).length > 0
      || mergeRewardMapEntries(curLostMap, e.id, e.title, e.rawKey, extraKeys).length > 0
      || normalizeQuestRewards(e.raw['预期收益']).some((rw) => CLAIMED_MARK_RE.test(rw) || LOST_MARK_RE.test(rw));

    if (!closedInCurFormal && !wasInPrevFormal && !wasEverAccepted && !hasRewardHistory) {
      continue;
    }
    matched.push({
      entry: e.raw,
      id: e.id,
      rawKey: e.rawKey,
      hasExplicitId: e.hasExplicitId,
      fromFormalOnly: false,
      formal: curFormal,
      prevFormal,
      prevBoard,
    });
  }

  // 同步捕获仅存在于原版 /任务列表（「剧情同步」未上墙）且本轮被 AI 移除或标为完结的任务
  for (const pf of prevFormalList) {
    if (!pf || !pf.key) continue;
    if (isClosedTaskStatus(pf.status)) continue;
    if (isStoryArcTitle(stat, pf.key) || (prevStat && isStoryArcTitle(prevStat, pf.key))) continue;
    const onPrevBoard = prevEntries.some((e) => e.title && matchFormalTask([pf], e.title));
    const onCurBoard = curEntries.some((e) => e.title && matchFormalTask([pf], e.title));
    if (onPrevBoard || onCurBoard) continue;
    const curFormal = matchFormalTask(curFormalList, pf.key);
    if (curFormal && !isClosedTaskStatus(curFormal.status)) continue;
    const pfNorm = stripTaskTitle(pf.key);
    if (ignoredSet.has(pf.key) || (pfNorm && ignoredNormSet.has(pfNorm))) continue;
    const synthId = `formal:${pf.key}`;
    const alreadyCaptured = existingReceiptsInfo.some((r) => (
      (pfNorm && r.norm && pfNorm === r.norm)
      || r.id === synthId
    ));
    if (alreadyCaptured) continue;
    const synthCategory = '支线任务';
    const synthRank = extractFormalQuestRank(curFormal, '') || extractFormalQuestRank(pf, '原版');
    matched.push({
      entry: {
        标题: pf.key,
        类别: synthCategory,
        等级: synthRank,
        预期收益: pf.reward,
        进展: pf.progress || pf.goal || pf.detail || '',
        简介: pf.detail || '',
      },
      id: synthId,
      rawKey: '',
      hasExplicitId: false,
      fromFormalOnly: true,
      formal: curFormal,
      prevFormal: pf,
      prevBoard,
    });
  }
  return matched;
}

/** 途径 B 检测：上一楼层板上已接取或结案的任务，本轮是否被 AI 直接从列表移除且尚未记入待阅回执。 */
export function hasAiRemovedClosedEntries(stat, { chat, historyStats, prevStat } = {}) {
  return findAiRemovedClosedEntries(stat, { chat, historyStats, prevStat }).length > 0;
}

/** 途径 B 捕获：对比紧邻上一楼层快照，为本轮被 AI 直接移出列表的结案任务补写待阅回执，并在剧情任务结案时开启间章冷却。 */
export function captureAiRemovedReceipts(stat, { chat, historyStats, chatCount, progressCount, prevStat } = {}) {
  const candidates = findAiRemovedClosedEntries(stat, { chat, historyStats, chatCount, prevStat });
  if (!candidates.length) return { skip: true };
  const next = draft(stat);
  const board = ensureBoard(next);
  const records = candidates
    .map((c) => buildReceiptRecord({
      id: c.id,
      rawKey: c.rawKey,
      hasExplicitId: c.hasExplicitId,
      fromFormalOnly: Boolean(c.fromFormalOnly),
      entry: c.entry,
      stat,
      board,
      prevBoard: c.prevBoard,
      formal: c.formal,
      prevFormal: c.prevFormal,
    }))
    .filter(Boolean);
  const prog = progressChatCount(chat, chatCount, progressCount);
  const curProg = prog !== undefined && prog !== null && Number.isFinite(Number(prog)) ? Number(prog) : null;
  const appended = appendReceipts(board, records, { chat, chatCount, progressCount });
  const interludeWritten = applyInterludeCooldown(board, candidates, curProg) > 0;
  if (!appended && !interludeWritten) return { skip: true };
  return { stat: next, done: appended ? '已捕获结案任务回执' : '已启动剧情间章冷却' };
}

/** 将待阅回执中所有未阅项标记为已阅并记录当前有效消息数；无未阅项时返回 { skip: true }。 */
export function markReceiptsRead(stat, { chat, chatCount, progressCount } = {}) {
  const curBoard = boardNode(stat);
  if (!Array.isArray(curBoard['待阅回执']) || !curBoard['待阅回执'].length) {
    return { skip: true };
  }
  const hasUnread = curBoard['待阅回执'].some(
    (r) => r && typeof r === 'object' && !Array.isArray(r) && !(r['已收起'] ?? r.dismissed) && !(r['已阅'] ?? r.read),
  );
  if (!hasUnread) return { skip: true };

  const next = draft(stat);
  const board = ensureBoard(next);
  const eff = effectiveChatCount(chat, chatCount);
  const countStr = eff !== undefined && eff !== null && Number.isFinite(Number(eff)) ? String(eff) : '';
  const progStr = resolveReceiptProgressStr(chat, progressCount);
  board['待阅回执'] = board['待阅回执'].map((item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return item;
    if ((item['已收起'] ?? item.dismissed) || (item['已阅'] ?? item.read)) return item;
    const updated = { ...item, 已阅: true };
    if (countStr) updated['已阅消息数'] = countStr;
    if (progStr) updated['已阅进度'] = progStr;
    return updated;
  });
  return { stat: next, done: '已将结案回执标记为已阅' };
}

/** 手动收起单条或全部待阅回执：同楼层置 已收起 墓碑防止途径 B 重复捕获，下一轮 AI 回复由 sweepExpiredReceipts 物理移除。 */
export function dismissReceipt(stat, receiptId = '', { chat, chatCount, progressCount } = {}) {
  const targetId = text(receiptId).trim();
  const next = draft(stat);
  const board = ensureBoard(next);
  if (!Array.isArray(board['待阅回执']) || !board['待阅回执'].length) {
    delete board['待阅回执'];
    return { stat: next, done: '已收起结案回执' };
  }
  const eff = effectiveChatCount(chat, chatCount);
  const curCount = eff !== undefined && eff !== null && Number.isFinite(Number(eff)) ? Number(eff) : null;
  const countStr = curCount !== null ? String(curCount) : '';
  const progStr = resolveReceiptProgressStr(chat, progressCount);

  board['待阅回执'] = board['待阅回执'].map((item, idx) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return item;
    if (item['已收起'] === true || item.dismissed === true) return item;
    const itemId = receiptIdOf(item, idx);
    if (targetId && itemId !== targetId) return item;
    const existingCount = safeStr(item['已阅消息数'] ?? item.readMsgCount).trim();
    const existingProg = safeStr(item['已阅进度'] ?? item.readProgress).trim();
    const dismissedItem = {
      ...item,
      已收起: true,
      已阅: true,
    };
    applyReceiptReadStamp(dismissedItem, countStr, existingCount, progStr, existingProg);
    return dismissedItem;
  });
  return { stat: next, done: targetId ? '已收起该条结案回执' : '已清空全部结案回执' };
}

const isFiniteStamp = (v) => (
  v !== undefined
  && v !== null
  && typeof v !== 'boolean'
  && (typeof v !== 'string' || v.trim() !== '')
  && Number.isFinite(Number(v))
);

function isReceiptExpired(receipt, curCount, isAssistantTail, curProg = null) {
  if (!receipt || typeof receipt !== 'object' || Array.isArray(receipt)) return true;
  const isDismissed = receipt['已收起'] === true || receipt.dismissed === true;
  const isRead = isDismissed || Boolean(receipt['已阅'] ?? receipt.read);
  if (!isRead || !isAssistantTail) return false;
  const rawReadProg = receipt['已阅进度'] ?? receipt.readProgress;
  if (curProg !== null && isFiniteStamp(rawReadProg)) {
    return curProg > Number(rawReadProg);
  }
  const rawReadCount = receipt['已阅消息数'] ?? receipt.readMsgCount;
  return Boolean(curCount !== null && isFiniteStamp(rawReadCount) && curCount > Number(rawReadCount));
}

/** 是否存在已阅或已收起且已推进至下一轮 AI 回复的待清理回执（或空壳/畸形待阅回执节点）。 */
export function hasExpiredReceipts(stat, { chat, chatCount, progressCount, lastIsAssistant } = {}) {
  const board = boardNode(stat);
  if (!Object.prototype.hasOwnProperty.call(board, '待阅回执')) return false;
  const list = board['待阅回执'];
  if (!Array.isArray(list) || list.length === 0) return true;
  const eff = effectiveChatCount(chat, chatCount);
  const curCount = eff !== undefined && eff !== null && Number.isFinite(Number(eff)) ? Number(eff) : null;
  const curProg = resolveOptionalProgress(chat, progressCount);
  const isAssistantTail = typeof lastIsAssistant === 'boolean'
    ? lastIsAssistant
    : lastNonSystemIsAssistant(chat) === true;
  return list.some((r) => isReceiptExpired(r, curCount, isAssistantTail, curProg));
}

/** 静默清理已阅或已收起且已推进至下一轮 AI 回复的结案回执；清空时移除 待阅回执 键。 */
export function sweepExpiredReceipts(stat, { chat, chatCount, progressCount, lastIsAssistant } = {}) {
  const next = draft(stat);
  const board = ensureBoard(next);
  if (!Object.prototype.hasOwnProperty.call(board, '待阅回执')) {
    return { stat: next, done: '无需清理结案回执' };
  }
  const list = board['待阅回执'];
  if (!Array.isArray(list) || list.length === 0) {
    delete board['待阅回执'];
    return { stat: next, done: '已清理空结案回执节点' };
  }
  const eff = effectiveChatCount(chat, chatCount);
  const curCount = eff !== undefined && eff !== null && Number.isFinite(Number(eff)) ? Number(eff) : null;
  const curProg = resolveOptionalProgress(chat, progressCount);
  const isAssistantTail = typeof lastIsAssistant === 'boolean'
    ? lastIsAssistant
    : lastNonSystemIsAssistant(chat) === true;
  const kept = list.filter((r) => !isReceiptExpired(r, curCount, isAssistantTail, curProg));
  if (kept.length) board['待阅回执'] = kept;
  else delete board['待阅回执'];
  return { stat: next, done: '已清理已阅结案回执' };
}

/** 静默清理任务板里已完结的残留条目（含其意向、已兑现、已失效、竞速暂存与曾接取键，并拍照留存待阅回执与提取隐藏导演引信）。 */
export function sweepClosedQuests(stat, current = {}) {
  const next = draft(stat);
  const board = ensureBoard(next);
  const claimedMap = obj(board['已兑现']);
  const { set: everSet, normSet: everNormSet } = everSetsOf(board);
  const historyStats = Array.isArray(current.historyStats)
    ? current.historyStats
    : extractHistoryStats(current.chat || current.messages);
  const prog = progressChatCount(current.chat || current.messages, current.chatCount, current.progressCount);
  const currentCount = prog !== undefined && prog !== null ? prog : null;
  const removedIds = new Set();
  const removedTitles = new Set();
  const removedNorms = new Set();
  const removedEntries = [];

  const formalList = formalEntriesOf(stat);
  const prevStat = current.prevStat !== undefined
    ? current.prevStat
    : findImmediatePrevStat(stat, { chat: current.chat || current.messages, historyStats });
  const prevBoard = prevStat ? boardNode(prevStat) : null;
  const prevFormalList = prevStat ? formalEntriesOf(prevStat) : [];
  const lostMap = obj(board['已失效']);
  const prevLostMap = prevBoard ? obj(prevBoard['已失效']) : {};
  const prevClaimedMap = prevBoard ? obj(prevBoard['已兑现']) : {};
  const isEntryFailedOrCanceled = (entry) => {
    const title = safeStr(obj(entry)['标题']).trim();
    if (!title) return false;
    const formal = matchFormalTask(formalList, title);
    const prevFormal = matchFormalTask(prevFormalList, title);
    const statusText = resolveClosedStatusText(formal, prevFormal);
    return !!(statusText && FAILED_OR_CANCELED_RE.test(statusText));
  };
  const isEntryAftershockBlocked = (entry, id, rawKey = '') => {
    const r = obj(entry);
    const title = safeStr(r['标题']).trim();
    const cleanT = stripQuestBackendTags(title);
    const formal = matchFormalTask(formalList, title);
    const prevFormal = matchFormalTask(prevFormalList, title);
    const statusText = resolveClosedStatusText(formal, prevFormal);
    if (statusText && (PARTIAL_DONE_STATUS_RE.test(statusText) || FAILED_OR_CANCELED_RE.test(statusText))) return true;
    const extraKeys = [safeStr(r['id']).trim(), safeStr(r['编号']).trim(), cleanT];
    const curLostInfo = parseLostSet(mergeRewardMapEntries(lostMap, id, title, rawKey, extraKeys));
    const lostInfo = parseLostSet([
      ...mergeRewardMapEntries(prevLostMap, id, title, rawKey, extraKeys),
      ...mergeRewardMapEntries(lostMap, id, title, rawKey, extraKeys),
    ]);
    const claimedInfo = parseClaimedSet([
      ...mergeRewardMapEntries(prevClaimedMap, id, title, rawKey, extraKeys),
      ...mergeRewardMapEntries(claimedMap, id, title, rawKey, extraKeys),
    ]);
    const rawRewards = normalizeQuestRewards(r['预期收益']);
    if (rawRewards.length === 0) {
      return curLostInfo.slots.size > 0 || curLostInfo.texts.size > 0;
    }
    let hasClaimedAny = false;
    let firstSlotClaimed = false;
    for (let i = 0; i < rawRewards.length; i += 1) {
      const slot = i + 1;
      const rw = rawRewards[i];
      const compact = (cleanRewardText(rw) || rw).replace(/\s+/g, '');
      const claimed = CLAIMED_MARK_RE.test(rw) || claimedInfo.slots.has(slot) || claimedInfo.texts.has(compact);
      const lost = !claimed && (LOST_MARK_RE.test(rw) || lostInfo.slots.has(slot) || lostInfo.texts.has(compact));
      if (lost) return true;
      if (claimed) {
        hasClaimedAny = true;
        if (slot === 1) firstSlotClaimed = true;
      }
    }
    if (hasClaimedAny && !firstSlotClaimed) return true;
    return false;
  };

  if (Array.isArray(board['列表'])) {
    board['列表'] = board['列表'].filter((entry, idx) => {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return true;
      const closed = isQuestEntryClosed(stat, entry, idx, claimedMap, everSet, everNormSet, historyStats);
      if (closed) {
        const r = obj(entry);
        const rawIdField = safeStr(r['id']).trim();
        const rawNumField = safeStr(r['编号']).trim();
        const rawId = rawIdField || rawNumField;
        const id = rawId || `q${idx + 1}`;
        const title = safeStr(r['标题']).trim();
        if (id) removedIds.add(id);
        if (rawIdField) removedIds.add(rawIdField);
        if (rawNumField) removedIds.add(rawNumField);
        if (!rawId && title) removedIds.add(stableQuestNoteId('', title));
        if (title) {
          removedTitles.add(title);
          const cleanT = stripQuestBackendTags(title);
          if (cleanT) removedTitles.add(cleanT);
          const n = stripTaskTitle(title);
          if (n) removedNorms.add(n);
        }
        removedEntries.push({
          entry,
          id,
          rawKey: '',
          hasExplicitId: !!rawId,
          formal: matchFormalTask(formalList, title),
          prevFormal: matchFormalTask(prevFormalList, title),
          failedOrCanceled: isEntryFailedOrCanceled(entry),
          blockAftershock: isEntryAftershockBlocked(entry, id, ''),
        });
      }
      return !closed;
    });
  } else if (board['列表'] && typeof board['列表'] === 'object') {
    let idx = 0;
    for (const [k, v] of Object.entries(board['列表'])) {
      const curIdx = idx;
      idx += 1;
      if (!v || typeof v !== 'object' || Array.isArray(v)) continue;
      if (isQuestEntryClosed(stat, v, curIdx, claimedMap, everSet, everNormSet, historyStats, k)) {
        const r = obj(v);
        const trimmedK = text(k).trim();
        const rawIdField = safeStr(r['id']).trim();
        const rawNumField = safeStr(r['编号']).trim();
        const innerId = rawIdField || rawNumField;
        const itemId = trimmedK || innerId || `q${curIdx + 1}`;
        const title = safeStr(r['标题']).trim();
        if (k) removedIds.add(k);
        if (itemId) removedIds.add(itemId);
        if (rawIdField) removedIds.add(rawIdField);
        if (rawNumField) removedIds.add(rawNumField);
        if (title) removedIds.add(stableQuestNoteId(trimmedK || innerId, title));
        if (title) {
          removedTitles.add(title);
          const cleanT = stripQuestBackendTags(title);
          if (cleanT) removedTitles.add(cleanT);
          const n = stripTaskTitle(title);
          if (n) removedNorms.add(n);
        }
        removedEntries.push({
          entry: v,
          id: itemId,
          rawKey: k,
          hasExplicitId: !!(trimmedK || innerId),
          formal: matchFormalTask(formalList, title),
          prevFormal: matchFormalTask(prevFormalList, title),
          failedOrCanceled: isEntryFailedOrCanceled(v),
          blockAftershock: isEntryAftershockBlocked(v, itemId, k),
        });
        delete board['列表'][k];
      }
    }
  }

  // 途径 A：在清除 已兑现/已失效/竞速暂存 键之前先为被清扫的完结条目拍照留存待阅回执，并对齐导演状态留种判据
  if (removedEntries.length) {
    const receiptRecords = removedEntries
      .map((item) => {
        const rec = buildReceiptRecord({
          id: item.id,
          rawKey: item.rawKey,
          hasExplicitId: item.hasExplicitId,
          entry: item.entry,
          stat,
          board,
          prevBoard,
          formal: item.formal,
          prevFormal: item.prevFormal,
        });
        if (rec) {
          const outcome = safeStr(rec['终局']).trim();
          if (outcome === '已失败' || outcome === '已放弃') {
            item.failedOrCanceled = true;
            item.blockAftershock = true;
          } else if (outcome && outcome !== '已完成') {
            item.blockAftershock = true;
          }
        }
        return rec;
      })
      .filter(Boolean);
    appendReceipts(board, receiptRecords, { chat: current.chat || current.messages, chatCount: current.chatCount, progressCount: current.progressCount });
  }

  updateDirectorAfterSweep(board, stat, removedEntries, currentCount, current);

  const activeRewardKeys = activeBoardRewardKeySet(board);
  if (Array.isArray(board['意向'])) {
    const prevIntentLen = board['意向'].length;
    const nextIntent = board['意向'].filter((x) => {
      const sx = safeStr(x);
      const tx = sx.trim();
      if (!tx) return false;
      if (removedIds.has(sx) || removedIds.has(tx) || removedTitles.has(sx) || removedTitles.has(tx)) return false;
      return activeRewardKeys.has(sx) || activeRewardKeys.has(tx);
    });
    if (nextIntent.length) board['意向'] = nextIntent;
    else if (prevIntentLen > 0) delete board['意向'];
  }
  for (const mapField of ['已兑现', '已失效']) {
    const map = board[mapField];
    if (!map || typeof map !== 'object' || Array.isArray(map)) continue;
    for (const k of [...removedIds, ...removedTitles]) delete map[k];
    for (const k of Object.keys(map)) {
      const trimmed = text(k).trim();
      if (!activeRewardKeys.has(k) && (!trimmed || !activeRewardKeys.has(trimmed))) {
        delete map[k];
      }
    }
  }
  const removedAliasSet = new Set([...removedIds, ...removedTitles]);
  pruneBoardMapKeys(board, '竞速暂存', removedAliasSet, activeRewardKeys);
  pruneBoardMapKeys(board, '笔记', removedAliasSet, activeBoardNoteKeySet(board, current.eventHooks, next));
  pruneExternalNotesList(board, removedAliasSet, activeExternalNotesKeySet(board, current.eventHooks, next));
  if (Array.isArray(board['曾接取'])) {
    const remaining = boardEntriesOf(board);
    const remainIds = new Set(remaining.map((e) => e.id).filter(Boolean));
    const remainTitles = new Set(remaining.map((e) => e.title).filter(Boolean));
    const remainNorms = new Set(remaining.map((e) => stripTaskTitle(e.title)).filter(Boolean));
    const nextEver = board['曾接取'].filter((x) => {
      const s = safeStr(x).trim();
      if (!s) return false;
      const n = stripTaskTitle(s);
      if (removedIds.has(s) || removedTitles.has(s) || (n && removedNorms.has(n))) return false;
      return remainIds.has(s) || remainTitles.has(s) || (n && remainNorms.has(n));
    });
    if (nextEver.length) board['曾接取'] = nextEver;
    else delete board['曾接取'];
  }
  return { stat: next, done: '已清理已完结的任务情报' };
}

/** 统计任务日记主篇 + 续篇总节点数，用于检测本轮是否同步写入了新日记。 */
