// 旅途见闻维护与删减、任务日记容器归一化、行动笔记自愈与省级地区名细化。

import { DATA } from '../data.js';
import { parseActiveBondTask, readBondNode } from '../bond.js';
import {
  BOARD_KEY, CORE_NAME, SPEAKER, fpOf, boardNode, effectiveChatCount, rescanFresh, lastNonSystemIsAssistant,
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
import {
  obj,
  text,
  safeStr,
  setOwnProp,
  draft,
  boardEntriesOf,
  parseHookMap,
  hasBoardObject,
  findImmediatePrevStat,
} from './draft.js';

function countDiaryNodes(stat) {
  const board = boardNode(stat);
  const items = normalizeRawDiaryItems(board['任务日记']);
  let total = items.length;
  for (const item of items) {
    const seq = item['续篇'] ?? item['后续'] ?? item.sequels;
    if (Array.isArray(seq)) total += seq.length;
    else if (seq && typeof seq === 'object') total += 1;
    else if (typeof seq === 'string' && seq.trim()) total += 1;
  }
  return total;
}

/** 内部统一计算旅途见闻自愈结果：异常容器数组化、同轮日记优先去重（按写前长度与当日指纹）、单城 12 条硬顶裁剪（豁免末 2 条）。 */
function computeLoreMaintenance(stat, { prevStat = null } = {}) {
  const board = boardNode(stat);
  if (!Object.prototype.hasOwnProperty.call(board, '见闻')) {
    return { changed: false, nextRoot: null };
  }
  const rawRoot = board['见闻'];
  if (!rawRoot || typeof rawRoot !== 'object' || Array.isArray(rawRoot)) {
    return { changed: true, nextRoot: null };
  }

  const curDay = worldDay(stat);
  const eraYears = DATA.questBoard.loreEraYears || 15;
  const maxTotal = DATA.questBoard.maxLoreTotalPerRegion || 12;
  const diaryGrewThisTurn = !!(prevStat && countDiaryNodes(stat) > countDiaryNodes(prevStat));
  const prevBoard = prevStat ? boardNode(prevStat) : {};
  const prevLoreRoot = (prevBoard['见闻'] && typeof prevBoard['见闻'] === 'object' && !Array.isArray(prevBoard['见闻']))
    ? prevBoard['见闻']
    : {};

  let changed = false;
  const nextRoot = {};

  for (const [k, rawVal] of Object.entries(rawRoot)) {
    const key = safeStr(k).trim();
    if (!key) {
      changed = true;
      continue;
    }
    const wasArray = Array.isArray(rawVal);
    const items = normalizeRawLoreItems(rawVal).map((item) => JSON.parse(JSON.stringify(item)));
    if (!wasArray || items.length !== rawVal.length || key !== k) {
      changed = true;
    }

    // 1) 同轮日记优先去重：仅当确认本轮日记新增且该城见闻相对 prevStat 变长时，按指纹剔除 index >= prevLen 且同日新增条
    if (diaryGrewThisTurn && curDay) {
      const prevLen = normalizeRawLoreItems(prevLoreRoot[k] ?? prevLoreRoot[key]).length;
      if (items.length > prevLen) {
        const filtered = [];
        for (let i = 0; i < items.length; i += 1) {
          const isNewSameDay = i >= prevLen && classifyLoreNote(items[i], curDay, eraYears).isSameDay;
          if (isNewSameDay) {
            changed = true;
            continue;
          }
          filtered.push(items[i]);
        }
        items.length = 0;
        items.push(...filtered);
      }
    }

    // 2) 单城总硬顶裁剪（默认 12 条）：强制豁免数组末尾最近 2 条；先删无期/损坏项，再按写入顺序删最早非当代项
    if (items.length > maxTotal) {
      while (items.length > maxTotal) {
        const limitIdx = Math.max(0, items.length - 2);
        let dropIdx = -1;
        for (let i = 0; i < limitIdx; i += 1) {
          if (classifyLoreNote(items[i], curDay, eraYears).layer === 'undated') {
            dropIdx = i;
            break;
          }
        }
        if (dropIdx < 0) {
          for (let i = 0; i < limitIdx; i += 1) {
            if (classifyLoreNote(items[i], curDay, eraYears).layer !== 'contemporary') {
              dropIdx = i;
              break;
            }
          }
        }
        if (dropIdx < 0) break;
        items.splice(dropIdx, 1);
        changed = true;
      }
    }

    if (items.length > 0) {
      if (Object.prototype.hasOwnProperty.call(nextRoot, key)) {
        nextRoot[key].push(...items);
        changed = true;
      } else {
        setOwnProp(nextRoot, key, items);
      }
    } else {
      changed = true;
    }
  }

  const hasAny = Object.keys(nextRoot).length > 0;
  return { changed, nextRoot: hasAny ? nextRoot : null };
}

/** 检测 `/事件/任务情报板/见闻` 是否需要容器数组化、日记优先去重或单城硬顶裁剪。 */
export function hasLoreMaintenance(stat, { prevStat = null, chat, historyStats } = {}) {
  const resolvedPrev = prevStat || findImmediatePrevStat(stat, { chat, historyStats });
  return computeLoreMaintenance(stat, { prevStat: resolvedPrev }).changed;
}

/** 静默维护 `/事件/任务情报板/见闻`（数组化自愈、同轮日记优先指纹去重与单城 12 条硬顶裁剪）。 */
export function maintainLoreNotes(stat, { prevStat = null, chat, historyStats } = {}) {
  const resolvedPrev = prevStat || findImmediatePrevStat(stat, { chat, historyStats });
  const { changed, nextRoot } = computeLoreMaintenance(stat, { prevStat: resolvedPrev });
  if (!changed) return { skip: true };
  const next = draft(stat);
  const board = next['事件'][BOARD_KEY];
  if (nextRoot) board['见闻'] = nextRoot;
  else delete board['见闻'];
  return { stat: next, done: '已维护旅途见闻数据结构' };
}

/** 删除 `/事件/任务情报板/见闻/<rawKey>` 中的指定条目，数组删空时移除空键，见闻对象删空时移除字段。 */
export function deleteLoreNote(stat, rawKey, index) {
  const key = safeStr(rawKey);
  if (!key) return { error: '未指定见闻所属区域' };
  const boardNow = boardNode(stat);
  const rootNow = boardNow['见闻'];
  if (!rootNow || typeof rootNow !== 'object' || Array.isArray(rootNow)) {
    return { error: '当前没有可删除的旅途见闻' };
  }
  const actualKey = Object.prototype.hasOwnProperty.call(rootNow, key)
    ? key
    : Object.keys(rootNow).find((k) => k.trim() === key.trim());
  if (!actualKey) return { error: '未找到对应的区域见闻' };
  const rawArr = Array.isArray(rootNow[actualKey]) ? rootNow[actualKey] : normalizeRawLoreItems(rootNow[actualKey]);
  const idx = Number(index);
  if (!Number.isInteger(idx) || idx < 0 || idx >= rawArr.length) {
    return { error: '未找到要删除的见闻条目' };
  }
  const next = draft(stat);
  const board = next['事件'][BOARD_KEY];
  const nextRoot = board['见闻'];
  const nextArr = Array.isArray(nextRoot[actualKey])
    ? nextRoot[actualKey].slice()
    : normalizeRawLoreItems(nextRoot[actualKey]).map((item) => JSON.parse(JSON.stringify(item)));
  nextArr.splice(idx, 1);
  if (nextArr.length > 0) setOwnProp(nextRoot, actualKey, nextArr);
  else delete nextRoot[actualKey];
  if (Object.keys(nextRoot).length === 0) delete board['见闻'];
  return { stat: next, done: '已删除该条旅途见闻' };
}

/** 检测「任务日记」是否因首次写入 `任务日记/-` 等原因落成了非数组对象容器且含有效条目。 */
export function hasMalformedDiaryContainer(stat) {
  const board = boardNode(stat);
  if (!Object.prototype.hasOwnProperty.call(board, '任务日记')) return false;
  const raw = board['任务日记'];
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
  return normalizeRawDiaryItems(raw).length > 0;
}

/** 将非数组形态的「任务日记」静默归一化为标准数组，保证后续 `任务日记/-` 正常追加不覆盖。 */
export function normalizeDiaryContainer(stat) {
  if (!hasMalformedDiaryContainer(stat)) return { skip: true };
  const next = draft(stat);
  const board = next['事件'][BOARD_KEY];
  const items = normalizeRawDiaryItems(board['任务日记']).map((item) => JSON.parse(JSON.stringify(item)));
  board['任务日记'] = items;
  return { stat: next, done: '已规范化任务日记数组结构' };
}

const NOTE_UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const NOTE_KEY_RE = /^c(\d+)$/;

function isValidNoteEntryObject(val) {
  if (!val || typeof val !== 'object' || Array.isArray(val)) return false;
  return Boolean(
    safeStr(val['内容'] ?? val.content).trim()
    || safeStr(val['标签'] ?? val.tag).trim()
    || safeStr(val['原说法'] ?? val['旧说法'] ?? val.oldClaim).trim()
    || safeStr(val['推翻理由'] ?? val['理由'] ?? val.refuteReason).trim(),
  );
}

function noteKeyOrder(k) {
  const m = NOTE_KEY_RE.exec(k);
  return m ? Number(m[1]) : Number.MAX_SAFE_INTEGER;
}

/** 按固定安全顺序裁剪超限的行动笔记（始终不删核心 [已核实] 物证）。 */
function trimTaskNotesBucket(bucket, category = '本地主线') {
  const limitsMap = (DATA.questBoard && DATA.questBoard.notesLimits) || {};
  const limit = limitsMap[category] || limitsMap['本地主线'] || { maxSources: 5, maxItems: 10 };
  const maxItems = Math.max(1, Number(limit.maxItems) || 10);
  const maxSources = Math.max(1, Number(limit.maxSources) || 5);
  let trimmed = false;

  const getEntries = () => Object.keys(bucket)
    .sort((a, b) => noteKeyOrder(a) - noteKeyOrder(b))
    .map((key) => {
      const val = bucket[key] || {};
      const status = normalizeNoteStatus(val['状态'] ?? val.status);
      const source = safeStr(val['来源'] ?? val.source).trim();
      const used = Boolean(val['用完'] === true || val.used === true);
      return { key, status, source, used };
    });

  for (let guard = 0; guard < 128; guard += 1) {
    const list = getEntries();
    const sourceCounts = new Map();
    for (const item of list) {
      if (item.source) sourceCounts.set(item.source, (sourceCounts.get(item.source) || 0) + 1);
    }
    const overItems = list.length > maxItems;
    const overSources = sourceCounts.size > maxSources;
    if (!overItems && !overSources) break;

    const pickFrom = (candidates) => {
      if (!candidates.length) return null;
      if (overSources && !overItems) {
        const reducesSource = candidates.find((c) => c.source && sourceCounts.get(c.source) === 1);
        if (reducesSource) return reducesSource;
      }
      return candidates[0];
    };

    // 固定安全淘汰顺序：1) 已用完的[已准备] → 2) [已推翻] → 3) 同来源多余的[备忘] → 4) 最早的[备忘] → 5) 仅超总条数 overItems 时淘汰最早的未用完[已准备]；绝不删 [已核实]
    const victim = pickFrom(list.filter((c) => c.status === '已准备' && c.used))
      || pickFrom(list.filter((c) => c.status === '已推翻'))
      || pickFrom(list.filter((c) => c.status === '备忘' && c.source && (sourceCounts.get(c.source) || 0) >= 2))
      || pickFrom(list.filter((c) => c.status === '备忘'))
      || (overItems ? pickFrom(list.filter((c) => c.status === '已准备')) : null);

    if (!victim) break;
    delete bucket[victim.key];
    trimmed = true;
  }
  return trimmed;
}

/** 计算 `/事件/任务情报板/笔记` 的自愈与配额裁剪计划（修复 "-" 键、数组化、补全老存档稳定 ID、超限裁剪）。 */
function computeNotesMaintenance(stat, { eventHooks = null } = {}) {
  const board = boardNode(stat);
  if (!Object.prototype.hasOwnProperty.call(board, '笔记')) {
    return { changed: false, nextNotes: null, listIdPatches: [] };
  }
  const rawRoot = board['笔记'];
  if (!rawRoot || typeof rawRoot !== 'object' || Array.isArray(rawRoot)) {
    return { changed: true, nextNotes: null, listIdPatches: [] };
  }

  const entries = boardEntriesOf(board);
  const findQuestMeta = (qKey) => {
    const trimmed = safeStr(qKey).trim();
    if (!trimmed) return null;
    for (const e of entries) {
      const cleanT = stripQuestBackendTags(e.title);
      const stableId = stableQuestNoteId(e.rawId, e.title);
      const candidates = [
        e.hasExplicitId ? e.id : '',
        e.rawKey,
        e.rawKey ? e.rawKey.trim() : '',
        safeStr(e.raw['id']).trim(),
        safeStr(e.raw['编号']).trim(),
        stableId,
        e.title,
        cleanT,
      ].filter(Boolean);
      if (candidates.includes(qKey) || candidates.includes(trimmed)) {
        return { entry: e, stableId, category: normalizeQuestCategory(e.raw['类别']) };
      }
    }
    const hooks = parseHookMap(eventHooks) || parseHookMap(board['事件链配置']);
    if (hooks) {
      for (const [rawId, cfg] of Object.entries(hooks)) {
        const hid = safeStr(rawId).trim();
        if (!hid || NOTE_UNSAFE_KEYS.has(hid)) continue;
        if (!cfg || typeof cfg !== 'object' || Array.isArray(cfg) || cfg.active !== true) continue;
        const hTitle = stripQuestBackendTags(safeStr(cfg.title).trim());
        const hStable = hTitle ? stableQuestNoteId('', hTitle) : '';
        if (hid === trimmed || (hTitle && hTitle === trimmed) || (hStable && hStable === trimmed)) {
          const cat = safeStr(cfg.category).trim() ? normalizeQuestCategory(cfg.category) : '剧情任务';
          return { entry: null, stableId: hid, category: cat };
        }
      }
    }
    const activeBond = parseActiveBondTask(readBondNode(stat)['进行中']);
    if (activeBond && trimmed === `bond_${activeBond.character}`) {
      return { entry: null, stableId: trimmed, category: '剧情任务' };
    }
    for (const f of formalEntriesOf(stat)) {
      if (!f || !f.key || isClosedTaskStatus(f.status)) continue;
      const cleanT = stripQuestBackendTags(f.key) || f.key;
      const fStable = stableQuestNoteId('', f.key);
      if (trimmed === fStable || trimmed === f.key || trimmed === cleanT) {
        const fRank = extractFormalQuestRank(f, '');
        const fCat = /^(?:A|S|EX|[456]阶)$/.test(fRank) ? '剧情任务' : '本地主线';
        return { entry: null, stableId: fStable, category: fCat };
      }
    }
    const evRoot = obj(stat['事件']);
    if (evRoot['开启'] === true && evRoot['结束'] !== true) {
      const evTitle = safeStr(evRoot['标题']).trim();
      if (evTitle) {
        const cleanEv = stripQuestBackendTags(evTitle) || evTitle;
        const evStable = stableQuestNoteId('', evTitle);
        if (trimmed === evStable || trimmed === evTitle || trimmed === cleanEv) {
          return { entry: null, stableId: evStable, category: '剧情任务' };
        }
      }
    }
    return null;
  };

  let changed = false;
  const nextNotes = {};
  const listIdPatches = [];
  const patchedIdxSet = new Set();

  const mergeBucketInto = (targetKey, rawBucket, category) => {
    const existingBucket = Object.prototype.hasOwnProperty.call(nextNotes, targetKey)
      ? nextNotes[targetKey]
      : {};
    let maxN = 0;
    for (const k of Object.keys(existingBucket)) {
      const m = NOTE_KEY_RE.exec(k);
      if (m) maxN = Math.max(maxN, Number(m[1]));
    }
    if (rawBucket && typeof rawBucket === 'object' && !Array.isArray(rawBucket)) {
      for (const k of Object.keys(rawBucket)) {
        const m = NOTE_KEY_RE.exec(k);
        if (m) maxN = Math.max(maxN, Number(m[1]));
      }
    }

    const pushReassigned = (val) => {
      if (!isValidNoteEntryObject(val)) {
        changed = true;
        return;
      }
      maxN += 1;
      setOwnProp(existingBucket, `c${maxN}`, JSON.parse(JSON.stringify(val)));
      changed = true;
    };

    if (Array.isArray(rawBucket)) {
      changed = true;
      for (let i = 0; i < rawBucket.length; i += 1) {
        pushReassigned(rawBucket[i]);
      }
    } else if (rawBucket && typeof rawBucket === 'object') {
      if (isValidNoteEntryObject(rawBucket)) {
        pushReassigned(rawBucket);
      } else {
        for (const [nk, nv] of Object.entries(rawBucket)) {
          if (!nk || NOTE_UNSAFE_KEYS.has(nk)) {
            changed = true;
            continue;
          }
          if (nk === '-' || !NOTE_KEY_RE.test(nk)) {
            changed = true;
            if (Array.isArray(nv)) {
              for (let i = 0; i < nv.length; i += 1) pushReassigned(nv[i]);
            } else {
              pushReassigned(nv);
            }
            continue;
          }
          if (!isValidNoteEntryObject(nv)) {
            changed = true;
            continue;
          }
          if (Object.prototype.hasOwnProperty.call(existingBucket, nk)) {
            pushReassigned(nv);
          } else {
            setOwnProp(existingBucket, nk, JSON.parse(JSON.stringify(nv)));
          }
        }
      }
    } else {
      changed = true;
    }

    if (trimTaskNotesBucket(existingBucket, category)) {
      changed = true;
    }
    if (Object.keys(existingBucket).length > 0) {
      setOwnProp(nextNotes, targetKey, existingBucket);
    } else {
      changed = true;
    }
  };

  for (const [rawQKey, rawBucket] of Object.entries(rawRoot)) {
    const qKey = safeStr(rawQKey).trim();
    if (!qKey || NOTE_UNSAFE_KEYS.has(qKey)) {
      changed = true;
      continue;
    }
    if (qKey === '-') {
      // 顶层误用 /笔记/-：尝试提取内部 任务id 归位，无法归属则丢弃
      changed = true;
      if (rawBucket && typeof rawBucket === 'object' && !Array.isArray(rawBucket)) {
        const innerTarget = safeStr(rawBucket['任务id'] ?? rawBucket['任务ID'] ?? rawBucket.questId).trim();
        const meta = innerTarget ? findQuestMeta(innerTarget) : null;
        if (meta && meta.stableId) {
          const clone = JSON.parse(JSON.stringify(rawBucket));
          delete clone['任务id'];
          delete clone['任务ID'];
          delete clone.questId;
          mergeBucketInto(meta.stableId, clone, meta.category);
        }
      }
      continue;
    }
    const meta = findQuestMeta(qKey);
    let targetKey = qKey;
    if (meta && meta.entry && !meta.entry.hasExplicitId && Array.isArray(board['列表']) && meta.stableId) {
      targetKey = meta.stableId;
      if (!patchedIdxSet.has(meta.entry.idx)) {
        patchedIdxSet.add(meta.entry.idx);
        listIdPatches.push({ idx: meta.entry.idx, id: meta.stableId });
      }
      if (targetKey !== rawQKey) changed = true;
    } else if (targetKey !== rawQKey) {
      changed = true;
    }
    const category = meta ? meta.category : '本地主线';
    mergeBucketInto(targetKey, rawBucket, category);
  }

  const hasAny = Object.keys(nextNotes).length > 0;
  if (!hasAny) changed = true;
  return { changed, nextNotes: hasAny ? nextNotes : null, listIdPatches };
}

/** 检测 `/事件/任务情报板/笔记` 是否需要自愈（修复 "-" 键、数组化、补全老存档 ID 或超限裁剪）。 */
export function hasNotesMaintenance(stat, { eventHooks = null } = {}) {
  return computeNotesMaintenance(stat, { eventHooks }).changed;
}

/** 静默规范化 `/事件/任务情报板/笔记`（修复误用 /- 产生的 "-" 键、补全老存档稳定 ID、按安全顺序裁剪超限条目）。 */
export function normalizeNotesContainer(stat, { eventHooks = null } = {}) {
  const { changed, nextNotes, listIdPatches } = computeNotesMaintenance(stat, { eventHooks });
  if (!changed) return { skip: true };
  const next = draft(stat);
  const board = next['事件'][BOARD_KEY];
  if (Array.isArray(board['列表']) && listIdPatches.length) {
    for (const patch of listIdPatches) {
      const item = board['列表'][patch.idx];
      if (item && typeof item === 'object' && !Array.isArray(item) && !safeStr(item['id'] || item['编号']).trim()) {
        item['id'] = patch.id;
      }
    }
  }
  if (nextNotes) board['笔记'] = nextNotes;
  else delete board['笔记'];
  return { stat: next, done: '已规范化行动笔记数据结构' };
}

/** 修改模式精确删除 `/事件/任务情报板/笔记/<questKey>/<noteKey>`（按精确键删除，空桶与空根自动清理）。 */
export function deleteQuestNote(stat, questKey, noteKey = '') {
  let qKey = safeStr(questKey).trim();
  let nKey = safeStr(noteKey).trim();
  if (!nKey && qKey.includes(':')) {
    const idx = qKey.lastIndexOf(':');
    nKey = qKey.slice(idx + 1).trim();
    qKey = qKey.slice(0, idx).trim();
  }
  if (!qKey || !nKey || NOTE_UNSAFE_KEYS.has(qKey) || NOTE_UNSAFE_KEYS.has(nKey)) {
    return { error: '未找到要删除的行动笔记' };
  }
  const boardNow = boardNode(stat);
  const rootNow = boardNow['笔记'];
  if (!rootNow || typeof rootNow !== 'object' || Array.isArray(rootNow)) {
    return { error: '未找到要删除的行动笔记' };
  }
  if (!Object.prototype.hasOwnProperty.call(rootNow, qKey)) {
    return { error: '未找到要删除的行动笔记' };
  }
  const bucketNow = rootNow[qKey];
  if (!bucketNow || typeof bucketNow !== 'object' || Array.isArray(bucketNow) || !Object.prototype.hasOwnProperty.call(bucketNow, nKey)) {
    return { error: '未找到要删除的行动笔记' };
  }
  const next = draft(stat);
  const board = next['事件'][BOARD_KEY];
  const nextRoot = board['笔记'];
  const nextBucket = nextRoot[qKey];
  delete nextBucket[nKey];
  if (Object.keys(nextBucket).length === 0) {
    delete nextRoot[qKey];
  }
  if (Object.keys(nextRoot).length === 0) {
    delete board['笔记'];
  }
  if (Object.keys(board).length === 0) {
    delete next['事件'][BOARD_KEY];
  }
  return { stat: next, done: '已删除该条行动笔记' };
}

/** 为原版任务或未预设笔记的事件链按需切换「行动笔记」开关（写入/移出 /事件/任务情报板/外部笔记，不删历史笔记）。 */
export function toggleExternalQuestNotes(stat, targetKey, { enabled = null, aliases = [] } = {}) {
  const key = safeStr(targetKey).trim();
  if (!key || NOTE_UNSAFE_KEYS.has(key)) {
    return { error: '未指定有效的任务笔记标识' };
  }
  const aliasSet = new Set([key]);
  if (Array.isArray(aliases)) {
    for (let i = 0; i < aliases.length; i += 1) {
      const a = safeStr(aliases[i]).trim();
      if (a && !NOTE_UNSAFE_KEYS.has(a)) aliasSet.add(a);
    }
  }
  const boardNow = boardNode(stat);
  const curList = Array.isArray(boardNow['外部笔记'])
    ? boardNow['外部笔记'].map((x) => safeStr(x).trim()).filter(Boolean)
    : [];
  const wasOn = curList.some((x) => aliasSet.has(x));
  const wantOn = typeof enabled === 'boolean' ? enabled : !wasOn;
  if (wantOn === wasOn) {
    return { skip: true };
  }
  const next = draft(stat);
  const board = next['事件'][BOARD_KEY];
  const filtered = curList.filter((x) => !aliasSet.has(x));
  if (wantOn) {
    filtered.push(key);
    board['外部笔记'] = filtered;
    return { stat: next, done: '已开启行动笔记，下回合起自动记录线索' };
  }
  if (filtered.length > 0) board['外部笔记'] = filtered;
  else delete board['外部笔记'];
  if (Object.keys(board).length === 0) {
    delete next['事件'][BOARD_KEY];
  }
  return { stat: next, done: '已关闭该任务的行动笔记自动记录' };
}

/** 检测当前是否从「省级父区」细化进入其直属下级城镇（如 红丘省 → 风车镇），需静默更新任务板区域标注以免后续同省异城漏切。 */
export function needsProvinceRegionRefine(stat, { geoData = null } = {}) {
  const board = boardNode(stat);
  if (!hasBoardObject(stat)) return false;
  const region = resolveRegion(stat, geoData);
  if (!region.name && !region.key) return false;
  const boardKey = safeStr(board['区域键']).trim();
  const boardName = safeStr(board['区域']).trim();
  if (!boardKey && !boardName) return false;
  if (boardName === region.name && (!region.key || boardKey === region.key)) return false;
  if (isWildRegion(region, geoData)) return false;
  if (isWildRegion({ key: boardKey, name: boardName }, geoData)) return false;
  return isDirectProvinceChild(region, boardKey, boardName, geoData);
}

/** 静默将「任务情报板」的粗粒度省级区域名细化为当前直属下级城镇名（保留所有任务与词条）。 */
export function refineProvinceRegion(stat, { geoData = null } = {}) {
  if (!needsProvinceRegionRefine(stat, { geoData })) return { skip: true };
  const region = resolveRegion(stat, geoData);
  const next = draft(stat);
  const board = next['事件'][BOARD_KEY];
  if (region.key) board['区域键'] = region.key;
  else delete board['区域键'];
  if (region.name) board['区域'] = region.name;
  return { stat: next, done: `已细化当前驻地区域至「${region.name || region.key}」` };
}

