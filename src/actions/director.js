// 已接取记录同步、孤立奖池/笔记键清理与隐藏导演状态（余震冷却/引信/间章）。

import { DATA } from '../data.js';
import { parseActiveBondTask, readBondNode } from '../bond.js';
import { isStoryArcClimax } from '../storyArc.js';
import {
  BOARD_KEY, CORE_NAME, SPEAKER, fpOf, boardNode, progressChatCount,
  normalizeDay, worldDay, addWorldDays, resolveRegion, resolveRegionText, sameRegion, isWildRegion, normalizeQuestCategory,
  normalizeQuestFocus, normalizeQuestStance, QUEST_STANCE_META, isOnceFocusExpired, EVENT_CHAIN_TAG_RE, stripQuestBackendTags, isClosedTaskStatus,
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
  obj,
  text,
  safeStr,
  draft,
  ensureBoard,
  boardEntriesOf,
  parseHookMap,
} from './draft.js';

function isQuestEntryClosed(stat, entry, idx, claimedMap, everSet, everNormSet, historyStats, rawKey = '') {
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return false;
  const r = obj(entry);
  const title = safeStr(r['标题']).trim();
  if (!title) return false;
  const rawIdField = safeStr(r['id']).trim();
  const rawNumField = safeStr(r['编号']).trim();
  const id = text(rawKey).trim() || rawIdField || rawNumField || `q${idx + 1}`;
  const formal = matchFormalTask(formalEntriesOf(stat), title);
  if (formal) return isClosedTaskStatus(formal.status);

  // 已不在正式任务列表，满足任一条件即判定已完结：
  // 1) 在「曾接取」印记中；2) 历史楼层的正式任务列表中曾出现过；3) 至少命中 1 个有效收益栏位的已兑现记录
  const norm = stripTaskTitle(title);
  if (
    everSet.has(id)
    || (!!rawIdField && everSet.has(rawIdField))
    || (!!rawNumField && everSet.has(rawNumField))
    || everSet.has(title)
    || (norm && everNormSet.has(norm))
  ) {
    return true;
  }
  if (wasInHistoryFormalTasks(historyStats, id, title)) return true;

  const rawRewards = normalizeQuestRewards(r['预期收益']);
  const extraKeys = [rawIdField, rawNumField, stripQuestBackendTags(title)];
  const claimedInfo = parseClaimedSet(mergeRewardMapEntries(claimedMap, id, title, rawKey, extraKeys));
  return rawRewards.some((rawRw, rwIdx) => {
    const slot = rwIdx + 1;
    const cleanText = cleanRewardText(rawRw) || rawRw;
    const compact = cleanText.replace(/\s+/g, '');
    return CLAIMED_MARK_RE.test(rawRw)
      || claimedInfo.slots.has(slot)
      || claimedInfo.texts.has(compact);
  });
}

function everSetsOf(board) {
  const list = Array.isArray(board['曾接取'])
    ? board['曾接取'].map((x) => safeStr(x).trim()).filter(Boolean)
    : [];
  return {
    list,
    set: new Set(list),
    normSet: new Set(list.map(stripTaskTitle).filter(Boolean)),
  };
}

/** 当前是否存在命中正式「任务列表」（进行中）却尚未登记进「曾接取」的板上任务。 */
export function needsQuestAcceptedRecord(stat) {
  const board = boardNode(stat);
  const entries = boardEntriesOf(board);
  if (!entries.length) return false;
  const formalList = formalEntriesOf(stat);
  if (!formalList.length) return false;
  const { set: everSet, normSet: everNormSet } = everSetsOf(board);
  return entries.some(({ title }) => {
    if (!title) return false;
    const formal = matchFormalTask(formalList, title);
    if (!formal || isClosedTaskStatus(formal.status)) return false;
    const norm = stripTaskTitle(title);
    return !everSet.has(title) && (!norm || !everNormSet.has(norm));
  });
}

/**
 * 将当前已进入正式「任务列表」（进行中）的板上任务标题登记到「曾接取」数组，
 * 并清理已不在任务板列表里的孤儿印记。
 */
export function recordAcceptedQuests(stat) {
  const next = draft(stat);
  const board = ensureBoard(next);
  const entries = boardEntriesOf(board);
  const formalList = formalEntriesOf(stat);
  const activeIdSet = new Set(entries.map((e) => e.id).filter(Boolean));
  const activeTitleSet = new Set(entries.map((e) => e.title).filter(Boolean));
  const activeNormSet = new Set(entries.map((e) => stripTaskTitle(e.title)).filter(Boolean));

  const kept = [];
  const seenNorm = new Set();
  const seenRaw = new Set();
  const addItem = (val) => {
    const s = text(val).trim();
    if (!s) return;
    const n = stripTaskTitle(s);
    if (seenRaw.has(s) || (n && seenNorm.has(n))) return;
    seenRaw.add(s);
    if (n) seenNorm.add(n);
    kept.push(s);
  };

  for (const raw of (Array.isArray(board['曾接取']) ? board['曾接取'] : [])) {
    const s = text(raw).trim();
    if (!s) continue;
    const n = stripTaskTitle(s);
    if (activeTitleSet.has(s) || activeIdSet.has(s) || (n && activeNormSet.has(n))) {
      addItem(s);
    }
  }
  for (const { title } of entries) {
    if (!title) continue;
    const formal = matchFormalTask(formalList, title);
    if (formal && !isClosedTaskStatus(formal.status)) addItem(title);
  }

  if (kept.length) board['曾接取'] = kept;
  else delete board['曾接取'];
  return { stat: next, done: '已登记进行中的任务印记' };
}

function activeBoardRewardKeySet(board) {
  const keys = new Set();
  const addKey = (val) => {
    const raw = safeStr(val);
    const trimmed = raw.trim();
    if (raw) keys.add(raw);
    if (trimmed) keys.add(trimmed);
  };
  const remaining = boardEntriesOf(board);
  for (const e of remaining) {
    addKey(e.id);
    addKey(e.rawKey);
    addKey(e.raw['id']);
    addKey(e.raw['编号']);
    addKey(stableQuestNoteId(e.rawId, e.title));
    addKey(e.title);
    addKey(stripQuestBackendTags(e.title));
  }
  if (board['列表'] && typeof board['列表'] === 'object' && !Array.isArray(board['列表'])) {
    for (const k of Object.keys(board['列表'])) {
      addKey(k);
    }
  }
  return keys;
}

/** 构造外部按需笔记允许保活的精确键集合（在板事件链、活跃原版任务、活跃原版主线事件链、活跃事件链 hook）。 */
function activeExternalNotesKeySet(board, eventHooks = null, stat = null) {
  const keys = new Set();
  const addKey = (val) => {
    const raw = safeStr(val);
    const trimmed = raw.trim();
    if (raw) keys.add(raw);
    if (trimmed) keys.add(trimmed);
  };
  for (const e of boardEntriesOf(board)) {
    const isChainEntry = EVENT_CHAIN_TAG_RE.test(safeStr(e.raw['真相']))
      || EVENT_CHAIN_TAG_RE.test(e.title)
      || safeStr(e.raw['来源']).trim() === '事件链';
    if (!isChainEntry) continue;
    if (e.hasExplicitId) {
      addKey(e.id);
      addKey(e.rawKey);
      addKey(e.raw['id']);
      addKey(e.raw['编号']);
    }
    addKey(stableQuestNoteId(e.rawId, e.title));
    addKey(e.title);
    addKey(stripQuestBackendTags(e.title));
  }
  const hooks = parseHookMap(eventHooks) || parseHookMap(board['事件链配置']);
  if (hooks) {
    const unsafeKeys = new Set(['__proto__', 'constructor', 'prototype']);
    let count = 0;
    for (const [rawId, cfg] of Object.entries(hooks)) {
      if (count >= 8) break;
      const hookId = text(rawId).trim();
      if (!hookId || unsafeKeys.has(hookId)) continue;
      if (!cfg || typeof cfg !== 'object' || Array.isArray(cfg) || cfg.active !== true) continue;
      const hookTitle = stripQuestBackendTags(text(cfg.title).replace(/[\r\n]+/g, ' ').trim().slice(0, 60).trim());
      if (!hookTitle) continue;
      count += 1;
      addKey(hookId);
      addKey(hookTitle);
      addKey(stableQuestNoteId('', hookTitle));
    }
  }
  if (stat && typeof stat === 'object') {
    for (const f of formalEntriesOf(stat)) {
      if (!f || !f.key || isClosedTaskStatus(f.status)) continue;
      const cleanT = stripQuestBackendTags(f.key) || f.key;
      addKey(stableQuestNoteId('', f.key));
      addKey(f.key);
      addKey(cleanT);
    }
    const evRoot = obj(stat['事件']);
    if (evRoot['开启'] === true && evRoot['结束'] !== true) {
      const evTitle = safeStr(evRoot['标题']).trim();
      if (evTitle) {
        const cleanEv = stripQuestBackendTags(evTitle) || evTitle;
        addKey(stableQuestNoteId('', evTitle));
        addKey(evTitle);
        addKey(cleanEv);
      }
    }
  }
  return keys;
}

/** 清理 `/事件/任务情报板/外部笔记` 中已完结或被移除任务的残留开启键。 */
function pruneExternalNotesList(board, removedKeys = null, activeExtKeys = null) {
  if (!Array.isArray(board['外部笔记'])) return false;
  const prev = board['外部笔记'];
  const seen = new Set();
  const next = [];
  for (let i = 0; i < prev.length; i += 1) {
    const raw = safeStr(prev[i]);
    const trimmed = raw.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    if (removedKeys && (removedKeys.has(raw) || removedKeys.has(trimmed))) continue;
    if (activeExtKeys && !activeExtKeys.has(raw) && !activeExtKeys.has(trimmed)) continue;
    seen.add(trimmed);
    next.push(trimmed);
  }
  const changed = next.length !== prev.length || next.some((v, idx) => v !== prev[idx]);
  if (!changed) return false;
  if (next.length > 0) board['外部笔记'] = next;
  else delete board['外部笔记'];
  return true;
}

/** 构造行动笔记专属的精确在板键集合：禁用数组位置号 q${idx+1}，兼容活跃事件链、活跃羁绊与活跃外部任务。 */
function activeBoardNoteKeySet(board, eventHooks = null, stat = null) {
  const keys = new Set();
  const addKey = (val) => {
    const raw = safeStr(val);
    const trimmed = raw.trim();
    if (raw) keys.add(raw);
    if (trimmed) keys.add(trimmed);
  };
  const remaining = boardEntriesOf(board);
  for (const e of remaining) {
    if (e.hasExplicitId) {
      addKey(e.id);
      addKey(e.rawKey);
      addKey(e.raw['id']);
      addKey(e.raw['编号']);
    }
    addKey(stableQuestNoteId(e.rawId, e.title));
    addKey(e.title);
    addKey(stripQuestBackendTags(e.title));
  }
  if (board['列表'] && typeof board['列表'] === 'object' && !Array.isArray(board['列表'])) {
    for (const k of Object.keys(board['列表'])) {
      addKey(k);
    }
  }
  const activeBond = parseActiveBondTask(obj(board['羁绊'])['进行中']);
  if (activeBond && activeBond.character) {
    addKey(`bond_${activeBond.character}`);
  }
  const extKeys = activeExternalNotesKeySet(board, eventHooks, stat);
  for (const k of extKeys) keys.add(k);
  return keys;
}

/** 通用对象键清理函数：按精确别名集合清除已移出或脱离在板列表的孤儿键（支持 竞速暂存 / 笔记 等）。 */
function pruneBoardMapKeys(board, field, removedKeys = null, activeKeys = null) {
  const map = board[field];
  if (!map || typeof map !== 'object' || Array.isArray(map)) return false;
  let changed = false;
  for (const mk of Object.keys(map)) {
    const trimmed = text(mk).trim();
    const hitRemoved = removedKeys && (removedKeys.has(mk) || (trimmed && removedKeys.has(trimmed)));
    const isOrphan = activeKeys && !activeKeys.has(mk) && (!trimmed || !activeKeys.has(trimmed));
    if (hitRemoved || isOrphan) {
      delete map[mk];
      changed = true;
    }
  }
  if (Object.keys(map).length === 0) {
    delete board[field];
    changed = true;
  }
  return changed;
}

function hasOrphanRewardMapKeys(board, { eventHooks = null, stat = null } = {}) {
  const entries = boardEntriesOf(board);
  const activeKeys = activeBoardRewardKeySet(board);
  const activeNoteKeys = activeBoardNoteKeySet(board, eventHooks, stat);
  const activeExtKeys = activeExternalNotesKeySet(board, eventHooks, stat);
  const activeNorms = new Set(entries.map((e) => stripTaskTitle(e.title)).filter(Boolean));
  for (const mapField of ['已兑现', '已失效', '竞速暂存']) {
    const map = board[mapField];
    if (!map || typeof map !== 'object' || Array.isArray(map)) continue;
    for (const k of Object.keys(map)) {
      const trimmed = text(k).trim();
      if (!activeKeys.has(k) && (!trimmed || !activeKeys.has(trimmed))) return true;
    }
  }
  const notesMap = board['笔记'];
  if (notesMap && typeof notesMap === 'object' && !Array.isArray(notesMap)) {
    for (const k of Object.keys(notesMap)) {
      const trimmed = text(k).trim();
      if (!activeNoteKeys.has(k) && (!trimmed || !activeNoteKeys.has(trimmed))) return true;
    }
  }
  if (Array.isArray(board['外部笔记'])) {
    for (let i = 0; i < board['外部笔记'].length; i += 1) {
      const s = safeStr(board['外部笔记'][i]).trim();
      if (!s || !activeExtKeys.has(s)) return true;
    }
  }
  if (Array.isArray(board['意向'])) {
    for (let i = 0; i < board['意向'].length; i += 1) {
      const s = safeStr(board['意向'][i]).trim();
      if (s && !activeKeys.has(s)) return true;
    }
  }
  if (Array.isArray(board['曾接取'])) {
    for (let i = 0; i < board['曾接取'].length; i += 1) {
      const s = safeStr(board['曾接取'][i]).trim();
      if (!s) continue;
      const n = stripTaskTitle(s);
      if (!activeKeys.has(s) && (!n || !activeNorms.has(n))) return true;
    }
  }
  return false;
}

/** 任务板里是否存在已完结却尚未清理的残留条目（含已脱离列表的已兑现/已失效/竞速暂存/笔记/意向/曾接取孤儿键）。 */
export function hasClosedQuestLeftovers(stat, current = {}) {
  const board = boardNode(stat);
  const claimedMap = obj(board['已兑现']);
  const { set: everSet, normSet: everNormSet } = everSetsOf(board);
  const historyStats = Array.isArray(current.historyStats)
    ? current.historyStats
    : extractHistoryStats(current.chat || current.messages);
  if (Array.isArray(board['列表'])) {
    const arr = board['列表'];
    for (let idx = 0; idx < arr.length; idx += 1) {
      const entry = arr[idx];
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
      if (isQuestEntryClosed(stat, entry, idx, claimedMap, everSet, everNormSet, historyStats)) return true;
    }
  } else if (board['列表'] && typeof board['列表'] === 'object') {
    let idx = 0;
    for (const [k, v] of Object.entries(board['列表'])) {
      const curIdx = idx;
      idx += 1;
      if (!v || typeof v !== 'object' || Array.isArray(v)) continue;
      if (isQuestEntryClosed(stat, v, curIdx, claimedMap, everSet, everNormSet, historyStats, k)) return true;
    }
  }
  return hasOrphanRewardMapKeys(board, { eventHooks: current.eventHooks, stat });
}

const FUSE_TRIM_EDGE_RE = /^[\s"'“”‘’【】\[\]()（）:：\-—·,，;；]+|[\s"'“”‘’【】\[\]()（）:：\-—·,，;；。！？!?]+$/g;

const FAILED_OR_CANCELED_RE = /(?:已失败|失败|已取消|取消|放弃|已终止|已作废)/;
const PARTIAL_DONE_STATUS_RE = /(?:普通完成|有憾|折损)/;

function extractDirectorLead(entry, id, stat, board, currentCount, current = {}, failedOrCanceled = false, blockAftershock = false) {
  const r = obj(entry);
  const rawTitle = text(r['标题']).trim();
  const title = stripQuestBackendTags(rawTitle) || rawTitle;
  if (!title) return null;
  const sources = [text(r['真相']), text(r['幕后真相'])].filter(Boolean);
  if (!sources.length) return null;

  let leadType = '';
  let afterMarker = '';
  if (!failedOrCanceled && !blockAftershock) {
    for (const src of sources) {
      const m = src.match(/余震引信\s*[：:]\s*([\s\S]*)/);
      if (m) {
        leadType = '假象余震';
        afterMarker = m[1];
        break;
      }
    }
  }
  if (!leadType) {
    for (const src of sources) {
      const m = src.match(/后续引信\s*[：:]\s*([\s\S]*)/);
      if (m) {
        leadType = '因果后续';
        afterMarker = m[1];
        break;
      }
    }
  }
  if (!leadType) return null;

  const sentence = text(afterMarker)
    .split(/[\r\n。！？!?|｜]+/)[0]
    .replace(/[\s\u3000]+/g, ' ')
    .replace(FUSE_TRIM_EDGE_RE, '')
    .trim();
  const fuse = sentence.slice(0, 60).replace(FUSE_TRIM_EDGE_RE, '').trim();
  if (!fuse) return null;

  const locRaw = text(r['地点']).trim();
  const boardRegion = text(board['区域'] || board['区域名']).trim();
  const geo = current.geoData || null;
  const matchesBoardRegion = !!(locRaw && boardRegion
    && (locRaw === boardRegion || locRaw.split(/[-－—>＞/／,，、;；·•・\n]+/).map((s) => s.trim()).includes(boardRegion)));
  const locName = locRaw
    ? (matchesBoardRegion ? boardRegion : (resolveRegionText(locRaw, geo).name || locRaw))
    : '';
  const area = locName || boardRegion || resolveRegion(stat, geo).name || '';
  const curDay = worldDay(stat);
  const triggerDay = curDay ? (addWorldDays(curDay, 1) || curDay) : '';

  // 按偶数 AI 尾 +3（至少隔过一个完整问答周期再到下次用户发言后的 plot 阶段）计算触发窗口
  const lead = {
    id: id || title,
    标题: title,
    类型: leadType,
    引信: fuse,
    区域: area,
    触发后消息数: currentCount !== null ? String(currentCount + 3) : '',
    触发日: triggerDay,
  };
  if (currentCount !== null) {
    lead['过期消息数'] = String(currentCount + 13);
  }
  return lead;
}

function isAftershockQuestEntry(entry, lead = null) {
  if (lead && lead['类型'] === '假象余震') return true;
  const r = obj(entry);
  if (r['余震'] === true || r['来自余震'] === true) return true;
  const tagText = [r['来源'], r['标签'], r['类型'], r['标题'], r['真相'], r['幕后真相']]
    .map((v) => text(v))
    .join(' ');
  if (/余震引信\s*[：:]/.test(tagText)) return true;
  if (/【\s*假象余震二段\s*】/.test(tagText)) return false;
  return /【\s*假象余震\s*】|余震衍生/.test(tagText);
}

const DIRECTOR_VALID_KEYS = new Set(['待引爆', '余震冷却', '间章至消息数']);

function parseDirectorInterludeUntil(director) {
  if (!director || typeof director !== 'object' || Array.isArray(director)) {
    return { hasKey: false, valid: false, until: 0 };
  }
  const hasKey = Object.prototype.hasOwnProperty.call(director, '间章至消息数');
  if (!hasKey) return { hasKey: false, valid: false, until: 0 };
  const raw = director['间章至消息数'];
  if (typeof raw === 'boolean' || raw === null || raw === '') {
    return { hasKey: true, valid: false, until: 0 };
  }
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) {
    return { hasKey: true, valid: false, until: 0 };
  }
  return { hasKey: true, valid: true, until: Math.floor(n) };
}

function entriesContainStoryQuest(entries) {
  return Array.isArray(entries) && entries.some((item) => (
    !item?.fromFormalOnly && normalizeQuestCategory(obj(item?.entry)['类别']) === '剧情任务'
  ));
}

function deferLeadPastInterlude(lead, curCount, interludeUntil) {
  if (!lead || typeof lead !== 'object' || Array.isArray(lead) || interludeUntil <= 0) return false;
  if (curCount === null || curCount === undefined || !Number.isFinite(Number(curCount))) return false;
  const curNum = Math.floor(Number(curCount));
  const rawExp = Number(lead['过期消息数']);
  if (Number.isFinite(rawExp) && rawExp > 0 && curNum > Math.floor(rawExp)) return false;
  const rawTrig = Number(lead['触发后消息数']);
  const baseTrig = Number.isFinite(rawTrig) && rawTrig > 0 ? Math.floor(rawTrig) : (curNum + 3);
  if (baseTrig >= interludeUntil) return false;
  const trigNum = interludeUntil;
  const baseExp = Number.isFinite(rawExp) && rawExp > 0 ? Math.floor(rawExp) : (curNum + 13);
  const nextExp = Math.max(baseExp, trigNum + 8);
  const changed = String(lead['触发后消息数'] ?? '') !== String(trigNum) || String(lead['过期消息数'] ?? '') !== String(nextExp);
  lead['触发后消息数'] = String(trigNum);
  lead['过期消息数'] = String(nextExp);
  return changed;
}

function applyInterludeCooldown(board, entries, currentCount) {
  if (!entriesContainStoryQuest(entries)) return 0;
  if (currentCount === null || currentCount === undefined || !Number.isFinite(Number(currentCount))) return 0;
  const span = (DATA.questBoard && Number(DATA.questBoard.interludeMessages)) || 6;
  const nextUntil = Math.floor(Number(currentCount)) + span;
  const rawDirector = board['导演状态'];
  const director = (rawDirector && typeof rawDirector === 'object' && !Array.isArray(rawDirector)) ? obj(rawDirector) : {};
  const prevInfo = parseDirectorInterludeUntil(director);
  const prevUntil = prevInfo.valid ? prevInfo.until : 0;
  const effectiveUntil = Math.max(prevUntil, nextUntil);
  let changed = false;
  if (nextUntil > prevUntil) {
    director['间章至消息数'] = effectiveUntil;
    changed = true;
  }
  if (Array.isArray(director['待引爆'])) {
    let leadDeferred = false;
    const nextQueue = director['待引爆'].map((x) => {
      if (!x || typeof x !== 'object' || Array.isArray(x)) return x;
      const copy = { ...x };
      if (deferLeadPastInterlude(copy, currentCount, effectiveUntil)) leadDeferred = true;
      return copy;
    });
    if (leadDeferred) {
      director['待引爆'] = nextQueue;
      changed = true;
    }
  }
  if (!changed) return 0;
  board['导演状态'] = director;
  return effectiveUntil;
}

function updateDirectorAfterSweep(board, stat, removedEntries, currentCount, current = {}) {
  if (!removedEntries.length) return;
  const rawDirector = board['导演状态'];
  const hadDirector = !!(rawDirector && typeof rawDirector === 'object' && !Array.isArray(rawDirector));
  const director = hadDirector ? obj(rawDirector) : {};
  let cooldown = Math.max(0, Math.floor(Number(director['余震冷却']) || 0));
  const interludeInfo = parseDirectorInterludeUntil(director);
  let interludeUntil = interludeInfo.valid ? interludeInfo.until : 0;
  if (interludeUntil > 0 && currentCount !== null && Number.isFinite(Number(currentCount)) && Number(currentCount) >= interludeUntil) {
    interludeUntil = 0;
  }
  const queue = Array.isArray(director['待引爆'])
    ? director['待引爆'].filter((x) => x && typeof x === 'object' && !Array.isArray(x)).map((x) => ({ ...x }))
    : [];
  let touched = false;
  const staged = [];

  for (const { entry, id, failedOrCanceled, blockAftershock } of removedEntries) {
    const lead = extractDirectorLead(entry, id, stat, board, currentCount, current, failedOrCanceled, blockAftershock);
    const cat = normalizeQuestCategory(obj(entry)['类别']);
    const isAs = isAftershockQuestEntry(entry, lead);
    if ((cat === '剧情任务' || cat === '本地主线') && !isAs && cooldown > 0) {
      cooldown -= 1;
      touched = true;
    }
    if (lead) staged.push(lead);
  }

  if (entriesContainStoryQuest(removedEntries) && currentCount !== null && Number.isFinite(Number(currentCount))) {
    const span = (DATA.questBoard && Number(DATA.questBoard.interludeMessages)) || 6;
    const nextUntil = Math.floor(Number(currentCount)) + span;
    if (nextUntil > interludeUntil) interludeUntil = nextUntil;
    touched = true;
  }

  const aftershockCd = (DATA.questBoard && Number(DATA.questBoard.aftershockCooldown)) || 4;
  for (const lead of queue) {
    if (deferLeadPastInterlude(lead, currentCount, interludeUntil)) touched = true;
  }
  for (const lead of staged) {
    const dup = queue.some((q) => text(q['标题']).trim() === lead['标题']);
    const aftershockCount = queue.filter((q) => q['类型'] === '假象余震').length;
    if (!dup && queue.length < 2 && (lead['类型'] !== '假象余震' || aftershockCount < 1)) {
      deferLeadPastInterlude(lead, currentCount, interludeUntil);
      queue.push(lead);
      if (lead['类型'] === '假象余震' && cooldown < aftershockCd) {
        cooldown = aftershockCd;
      }
      touched = true;
    }
  }

  if (!hadDirector && !touched) return;
  if (interludeUntil > 0) director['间章至消息数'] = interludeUntil;
  else delete director['间章至消息数'];
  if (queue.length > 0) {
    director['待引爆'] = queue;
    director['余震冷却'] = cooldown;
    board['导演状态'] = director;
    return;
  }
  delete director['待引爆'];
  if (cooldown > 0 || interludeUntil > 0) {
    if (cooldown > 0) director['余震冷却'] = cooldown;
    else delete director['余震冷却'];
    board['导演状态'] = director;
    return;
  }
  delete board['导演状态'];
}

function isDirectorLeadExpired(lead, curCount) {
  if (!lead || typeof lead !== 'object' || Array.isArray(lead) || curCount === null) return false;
  const rawExp = text(lead['过期消息数']).trim();
  if (!rawExp) return false;
  const expNum = Number(rawExp);
  return Number.isFinite(expNum) && curCount > expNum;
}

function isValidDirectorLead(lead) {
  if (!lead || typeof lead !== 'object' || Array.isArray(lead)) return false;
  return !!text(lead['引信'] || lead['内容'] || lead['矛盾'] || lead['异常']).trim();
}

/** 原版主线事件进行中、活跃 qa_event_hooks 声明 yieldMainBoard、角色羁绊线进行中或剧情篇章终局高潮态时暂缓导演引信过期销毁。 */
function isMainEventYielding(stat, current = {}) {
  const ev = obj(obj(stat)['事件']);
  if (ev['开启'] === true && ev['结束'] !== true) return true;
  if (parseActiveBondTask(readBondNode(stat)['进行中'])) return true;
  if (isStoryArcClimax(stat)) return true;
  const hooks = parseHookMap(current?.eventHooks) || parseHookMap(boardNode(stat)['事件链配置']);
  if (!hooks) return false;
  const unsafeKeys = new Set(['__proto__', 'constructor', 'prototype']);
  let count = 0;
  for (const [rawId, cfg] of Object.entries(hooks)) {
    if (count >= 8) break;
    const hookId = text(rawId).trim();
    if (!hookId || unsafeKeys.has(hookId)) continue;
    if (!cfg || typeof cfg !== 'object' || Array.isArray(cfg) || cfg.active !== true) continue;
    const title = text(cfg.title).replace(/[\r\n]+/g, ' ').trim().slice(0, 60).trim();
    if (!title) continue;
    count += 1;
    if (cfg.yieldMainBoard === true) return true;
  }
  return false;
}

/** 导演状态队列里是否存在已超过过期消息数窗口或空壳/畸形待清理的节点。 */
export function hasExpiredDirectorLeads(stat, current = {}) {
  const board = boardNode(stat);
  if (!Object.prototype.hasOwnProperty.call(board, '导演状态')) return false;
  const director = board['导演状态'];
  if (!director || typeof director !== 'object' || Array.isArray(director)) return true;
  if (Object.keys(director).some((k) => !DIRECTOR_VALID_KEYS.has(k))) return true;
  const cooldown = Math.max(0, Math.floor(Number(director['余震冷却']) || 0));
  const interlude = parseDirectorInterludeUntil(director);
  if (interlude.hasKey && !interlude.valid) return true;
  const hasPendingKey = Object.prototype.hasOwnProperty.call(director, '待引爆');
  if (hasPendingKey && !Array.isArray(director['待引爆'])) return true;
  const queue = Array.isArray(director['待引爆']) ? director['待引爆'] : [];
  if (hasPendingKey && queue.length === 0) return true;
  if (queue.some((lead) => !isValidDirectorLead(lead))) return true;
  if (queue.length === 0 && cooldown <= 0 && !interlude.valid) return true;
  if (isMainEventYielding(stat, current)) return false;
  const prog = progressChatCount(current.chat, current.chatCount, current.progressCount);
  const curCount = prog !== undefined && prog !== null ? prog : null;
  if (curCount === null) return false;
  if (interlude.valid && curCount >= interlude.until) return true;
  return queue.some((lead) => isDirectorLeadExpired(lead, curCount));
}

/** 静默清理导演状态中已过期或畸形待引爆引信与过期间章节点；全部清空时移除导演状态节点。 */
export function sweepExpiredDirectorLeads(stat, current = {}) {
  const next = draft(stat);
  const board = ensureBoard(next);
  if (!Object.prototype.hasOwnProperty.call(board, '导演状态')) {
    return { stat: next, done: '无需清理导演状态' };
  }
  const director = board['导演状态'];
  if (!director || typeof director !== 'object' || Array.isArray(director)) {
    delete board['导演状态'];
    return { stat: next, done: '已清理畸形导演状态节点' };
  }
  for (const k of Object.keys(director)) {
    if (!DIRECTOR_VALID_KEYS.has(k)) delete director[k];
  }
  const prog = progressChatCount(current.chat, current.chatCount, current.progressCount);
  const curCount = prog !== undefined && prog !== null ? prog : null;
  const pauseExpiry = isMainEventYielding(stat, current);
  const queue = Array.isArray(director['待引爆']) ? director['待引爆'] : [];
  const kept = queue.filter((lead) => isValidDirectorLead(lead) && (pauseExpiry || curCount === null || !isDirectorLeadExpired(lead, curCount)));
  const cooldown = Math.max(0, Math.floor(Number(director['余震冷却']) || 0));
  const interlude = parseDirectorInterludeUntil(director);
  const keepInterlude = interlude.valid && (pauseExpiry || curCount === null || curCount < interlude.until);

  if (keepInterlude) {
    director['间章至消息数'] = interlude.until;
    for (const lead of kept) {
      deferLeadPastInterlude(lead, curCount, interlude.until);
    }
  } else {
    delete director['间章至消息数'];
  }

  if (kept.length > 0) {
    director['待引爆'] = kept;
    return { stat: next, done: '已清理过期导演状态引信' };
  }
  delete director['待引爆'];
  if (cooldown > 0 || keepInterlude) {
    if (cooldown > 0) director['余震冷却'] = cooldown;
    else delete director['余震冷却'];
  } else {
    delete board['导演状态'];
  }
  return { stat: next, done: '已清理过期导演状态引信' };
}

export {
  isQuestEntryClosed,
  everSetsOf,
  activeBoardRewardKeySet,
  activeExternalNotesKeySet,
  pruneExternalNotesList,
  activeBoardNoteKeySet,
  pruneBoardMapKeys,
  FAILED_OR_CANCELED_RE,
  PARTIAL_DONE_STATUS_RE,
  extractDirectorLead,
  parseDirectorInterludeUntil,
  deferLeadPastInterlude,
  applyInterludeCooldown,
  updateDirectorAfterSweep,
};
