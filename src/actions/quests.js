// 任务看板交互：锁定意图、忽略、放弃、收益核销与三态切换。

import { DATA } from '../data.js';
import { parseActiveBondTask, readBondNode } from '../bond.js';
import { isStoryArcTitle } from '../storyArc.js';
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
  cloneFormalRoot,
  ensureBoard,
  parseHookMap,
} from './draft.js';
import {
  activeBoardRewardKeySet,
  activeExternalNotesKeySet,
  pruneExternalNotesList,
  activeBoardNoteKeySet,
  pruneBoardMapKeys,
} from './director.js';

/** 切换某条任务情报的「锁定任务」状态（防换区与重扫清除）。 */
export function toggleQuestIntent(stat, questId, questTitle = '') {
  const id = text(questId).trim();
  const title = text(questTitle).trim();
  if (!id && !title) return { error: '请先选择一条任务情报' };

  const next = draft(stat);
  const board = ensureBoard(next);
  const current = Array.isArray(board['意向'])
    ? board['意向'].map((x) => safeStr(x).trim()).filter(Boolean)
    : [];
  const meta = findBoardEntryMeta(board, id, title);
  const shownTitle = stripQuestBackendTags(title) || title || id;
  const aliasSet = new Set([id, title, ...(meta ? meta.extraAliases : [])].map((x) => text(x).trim()).filter(Boolean));
  const has = current.some((x) => aliasSet.has(x) || aliasSet.has(text(x).trim()));
  if (has) {
    board['意向'] = current.filter((x) => !aliasSet.has(x) && !aliasSet.has(text(x).trim()));
    return { stat: next, done: `已取消锁定「${shownTitle}」` };
  }
  board['意向'] = [...current, id || title];
  return { stat: next, done: `已锁定「${shownTitle}」，换区或重扫不清除` };
}

/** 划掉不感兴趣的任务情报，下一回合自动补入新任务。 */
export function ignoreQuest(stat, questId, questTitle = '', { eventHooks = null } = {}) {
  const id = text(questId).trim();
  const title = text(questTitle).trim();
  if (!id && !title) return { error: '请先选择一条任务情报' };

  const next = draft(stat);
  const board = ensureBoard(next);
  let removedTitle = title;
  const removedKeys = new Set();
  if (id) removedKeys.add(id);

  const addKeyAlias = (val) => {
    const raw = safeStr(val);
    const trimmed = raw.trim();
    if (raw) removedKeys.add(raw);
    if (trimmed) removedKeys.add(trimmed);
  };
  if (Array.isArray(board['列表'])) {
    board['列表'] = board['列表'].filter((item, idx) => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) return true;
      const r = item;
      const rawId = safeStr(r['id'] || r['编号']).trim();
      const itemId = rawId || `q${idx + 1}`;
      const itemTitle = safeStr(r['标题']).trim();
      const idHit = !!id && (rawId
        ? (rawId === id || safeStr(r['id']).trim() === id || safeStr(r['编号']).trim() === id)
        : (itemId === id && (!title || !itemTitle || itemTitle === title)));
      const hit = idHit || (!!title && itemTitle === title);
      if (hit) {
        if (itemTitle) removedTitle = itemTitle;
        addKeyAlias(itemId);
        addKeyAlias(r['id']);
        addKeyAlias(r['编号']);
        if (!rawId && itemTitle) addKeyAlias(stableQuestNoteId('', itemTitle));
        addKeyAlias(itemTitle);
        addKeyAlias(stripQuestBackendTags(itemTitle));
      }
      return !hit;
    });
  } else if (board['列表'] && typeof board['列表'] === 'object') {
    for (const [k, v] of Object.entries(board['列表'])) {
      if (!v || typeof v !== 'object' || Array.isArray(v)) continue;
      const r = v;
      const itemTitle = safeStr(r['标题']).trim();
      const rawIdField = safeStr(r['id']).trim();
      const rawNumField = safeStr(r['编号']).trim();
      const innerId = rawIdField || rawNumField;
      if (
        (id && (k === id || text(k).trim() === id || innerId === id || rawIdField === id || rawNumField === id))
        || (title && itemTitle === title)
      ) {
        if (itemTitle) removedTitle = itemTitle;
        addKeyAlias(k);
        addKeyAlias(r['id']);
        addKeyAlias(r['编号']);
        if (itemTitle) addKeyAlias(stableQuestNoteId(text(k).trim() || innerId, itemTitle));
        addKeyAlias(itemTitle);
        addKeyAlias(stripQuestBackendTags(itemTitle));
        delete board['列表'][k];
      }
    }
  }
  addKeyAlias(removedTitle);
  addKeyAlias(stripQuestBackendTags(removedTitle));
  if (removedTitle) addKeyAlias(stableQuestNoteId('', removedTitle));

  if (Array.isArray(board['意向'])) {
    board['意向'] = board['意向'].filter((x) => {
      const sx = safeStr(x);
      const tx = sx.trim();
      return !!tx && !removedKeys.has(sx) && !removedKeys.has(tx);
    });
  }
  for (const mapField of ['已兑现', '已失效']) {
    const map = board[mapField];
    if (!map || typeof map !== 'object' || Array.isArray(map)) continue;
    for (const mk of Object.keys(map)) {
      if (removedKeys.has(mk) || (mk.trim() && removedKeys.has(mk.trim()))) {
        delete map[mk];
      }
    }
  }
  const hasBoardList = !!(board['列表'] && typeof board['列表'] === 'object');
  pruneBoardMapKeys(board, '竞速暂存', removedKeys, hasBoardList ? activeBoardRewardKeySet(board) : null);
  pruneBoardMapKeys(board, '笔记', removedKeys, hasBoardList ? activeBoardNoteKeySet(board, eventHooks, next) : null);
  pruneExternalNotesList(board, removedKeys, hasBoardList ? activeExternalNotesKeySet(board, eventHooks, next) : null);
  if (Array.isArray(board['曾接取'])) {
    const removedNorm = stripTaskTitle(removedTitle);
    const nextEver = board['曾接取'].filter((x) => {
      const s = safeStr(x).trim();
      if (!s) return false;
      if (removedKeys.has(s) || removedKeys.has(safeStr(x))) return false;
      if (removedNorm && stripTaskTitle(s) === removedNorm) return false;
      return true;
    });
    if (nextEver.length) board['曾接取'] = nextEver;
    else delete board['曾接取'];
  }

  const ignored = Array.isArray(board['忽略'])
    ? board['忽略'].map((x) => safeStr(x).trim()).filter(Boolean)
    : [];
  if (removedTitle && !ignored.includes(removedTitle)) ignored.push(removedTitle);
  board['忽略'] = ignored.slice(-DATA.questBoard.maxIgnored);

  const shownRemoved = stripQuestBackendTags(removedTitle) || removedTitle || id;
  return { stat: next, done: `已忽略「${shownRemoved}」，下一回合自动补入新情报` };
}

/**
 * 放弃一条进行中的普通委托（覆盖任务板已接取普通任务与原版 /任务列表 剧情同步普通任务）。
 * 严格排除事件链与角色羁绊线；删除 /任务列表 时按真实匹配键名删除并保留空对象 {}，
 * 同步清理任务情报板列表及关联控制键（兼容数组/对象型），并记入「忽略」防刷重与防误补回执。
 */
export function abandonQuest(stat, questId, questTitle = '', { formalTaskName = '', eventHooks = null } = {}) {
  const id = text(questId).trim();
  const title = text(questTitle).trim();
  const explicitFormalName = text(formalTaskName).trim();
  const formalIdKey = id.startsWith('formal:') ? id.slice('formal:'.length).trim() : '';
  if (!id && !title && !explicitFormalName) return { error: '请先选择一条进行中的委托' };

  if (id.startsWith('event-chain:') || id.startsWith('event-hook:')) {
    return { error: '事件链不支持放弃委托，可在手记中将其隐藏' };
  }

  const eventChainTagRe = /[【\[]\s*事件链\s*[】\]]/;
  const isTitleMatch = (a, b) => {
    const sa = safeStr(a).trim();
    const sb = safeStr(b).trim();
    if (!sa || !sb) return false;
    if (sa === sb) return true;
    const na = stripTaskTitle(sa);
    const nb = stripTaskTitle(sb);
    return !!(na && nb && na === nb);
  };
  const targetTitleCandidates = [title, explicitFormalName, formalIdKey].filter(Boolean);

  // 硬守卫 1：排除原版主线事件链（stat_data.事件.开启 === true && 结束 !== true）
  const rawEvRoot = stat && typeof stat === 'object' ? stat['事件'] : null;
  if (rawEvRoot && typeof rawEvRoot === 'object' && !Array.isArray(rawEvRoot)) {
    const mainEvActive = rawEvRoot['开启'] === true && rawEvRoot['结束'] !== true;
    const mainEvTitle = mainEvActive ? safeStr(rawEvRoot['标题']).trim() : '';
    if (mainEvTitle && targetTitleCandidates.some((cand) => isTitleMatch(mainEvTitle, cand))) {
      return { error: '事件链不支持放弃委托，可在手记中将其隐藏' };
    }
  }

  // 硬守卫 2：排除活跃 qa_event_hooks / 事件链配置
  const rawBoard = boardNode(stat);
  const hooks = parseHookMap(eventHooks) || parseHookMap(rawBoard['事件链配置']);
  if (hooks) {
    const unsafeKeys = new Set(['__proto__', 'constructor', 'prototype']);
    for (const [rawHid, cfg] of Object.entries(hooks)) {
      const hid = text(rawHid).trim();
      if (!hid || unsafeKeys.has(hid)) continue;
      if (!cfg || typeof cfg !== 'object' || Array.isArray(cfg) || cfg.active !== true) continue;
      const hookTitle = stripQuestBackendTags(safeStr(cfg.title).replace(/[\r\n]+/g, ' ').trim().slice(0, 60).trim());
      if (
        (id && (id === hid || id === `event-hook:${hid}`))
        || (hookTitle && targetTitleCandidates.some((cand) => isTitleMatch(hookTitle, cand)))
      ) {
        return { error: '事件链不支持放弃委托，可在手记中将其隐藏' };
      }
    }
  }

  // 硬守卫 3：排除当前进行中的角色羁绊线（须走羁绊页原有中止逻辑）
  const activeBond = parseActiveBondTask(readBondNode(stat)['进行中']);
  if (activeBond && activeBond.title && targetTitleCandidates.some((cand) => isTitleMatch(activeBond.title, cand))) {
    return { error: '角色羁绊任务请在「羁绊任务」页中止' };
  }

  // 硬守卫 4：排除新版剧情篇章（须走委托板顶部「剧情篇章」收束/移除入口）
  if (targetTitleCandidates.some((cand) => isStoryArcTitle(stat, cand))) {
    return { error: '剧情篇章请在委托板顶部的「剧情篇章」中收束或移除' };
  }

  const next = draft(stat);
  const removedKeys = new Set();
  const addKeyAlias = (val) => {
    const raw = safeStr(val);
    const trimmed = raw.trim();
    if (raw) removedKeys.add(raw);
    if (trimmed) removedKeys.add(trimmed);
  };
  if (id && !id.startsWith('formal:')) addKeyAlias(id);
  if (title) addKeyAlias(title);
  if (explicitFormalName) addKeyAlias(explicitFormalName);
  if (formalIdKey) addKeyAlias(formalIdKey);

  let removedTitle = title || explicitFormalName || formalIdKey;
  let removedFromBoard = false;
  let hitEventChainEntry = false;

  const existingBoardRaw = next['事件'] && typeof next['事件'] === 'object' && !Array.isArray(next['事件'])
    ? next['事件'][BOARD_KEY]
    : null;
  const hasExistingBoard = !!(existingBoardRaw && typeof existingBoardRaw === 'object' && !Array.isArray(existingBoardRaw));
  const targetNorms = new Set(targetTitleCandidates.map((c) => stripTaskTitle(c)).filter(Boolean));
  const isBoardItemHit = (item, itemId, rawId, rawIdField, rawNumField, rawKey = '') => {
    const itemTitle = safeStr(item['标题']).trim();
    const idHit = !!id && !id.startsWith('formal:') && (rawKey
      ? (rawKey === id || text(rawKey).trim() === id || rawId === id || rawIdField === id || rawNumField === id)
      : (rawId
        ? (rawId === id || rawIdField === id || rawNumField === id)
        : (itemId === id && !!itemTitle && targetTitleCandidates.some((cand) => isTitleMatch(itemTitle, cand)))));
    if (idHit) return true;
    if (itemTitle && targetTitleCandidates.some((cand) => itemTitle === cand)) return true;
    const normItem = stripTaskTitle(itemTitle);
    if (normItem && targetNorms.has(normItem)) return true;
    return false;
  };
  const isEntryEventChain = (item) => {
    const itemTitle = safeStr(item['标题']).trim();
    return eventChainTagRe.test(safeStr(item['真相']))
      || eventChainTagRe.test(itemTitle)
      || safeStr(item['来源']).trim() === '事件链';
  };

  if (hasExistingBoard) {
    if (Array.isArray(existingBoardRaw['列表'])) {
      const nextList = [];
      for (let idx = 0; idx < existingBoardRaw['列表'].length; idx += 1) {
        const item = existingBoardRaw['列表'][idx];
        if (!item || typeof item !== 'object' || Array.isArray(item)) {
          nextList.push(item);
          continue;
        }
        const rawIdField = safeStr(item['id']).trim();
        const rawNumField = safeStr(item['编号']).trim();
        const rawId = rawIdField || rawNumField;
        const itemId = rawId || `q${idx + 1}`;
        if (isBoardItemHit(item, itemId, rawId, rawIdField, rawNumField)) {
          if (isEntryEventChain(item)) {
            hitEventChainEntry = true;
            break;
          }
          removedFromBoard = true;
          const itemTitle = safeStr(item['标题']).trim();
          if (itemTitle) removedTitle = itemTitle;
          addKeyAlias(itemId);
          addKeyAlias(item['id']);
          addKeyAlias(item['编号']);
          if (!rawId && itemTitle) addKeyAlias(stableQuestNoteId('', itemTitle));
          addKeyAlias(itemTitle);
          addKeyAlias(stripQuestBackendTags(itemTitle));
          continue;
        }
        nextList.push(item);
      }
      if (hitEventChainEntry) {
        return { error: '事件链不支持放弃委托，可在手记中将其隐藏' };
      }
      if (removedFromBoard) existingBoardRaw['列表'] = nextList;
    } else if (existingBoardRaw['列表'] && typeof existingBoardRaw['列表'] === 'object') {
      const keysToDelete = [];
      for (const [k, v] of Object.entries(existingBoardRaw['列表'])) {
        if (!v || typeof v !== 'object' || Array.isArray(v)) continue;
        const rawIdField = safeStr(v['id']).trim();
        const rawNumField = safeStr(v['编号']).trim();
        const innerId = rawIdField || rawNumField;
        const itemId = text(k).trim() || innerId;
        if (isBoardItemHit(v, itemId, innerId, rawIdField, rawNumField, k)) {
          if (isEntryEventChain(v)) {
            hitEventChainEntry = true;
            break;
          }
          keysToDelete.push([k, v, innerId]);
        }
      }
      if (hitEventChainEntry) {
        return { error: '事件链不支持放弃委托，可在手记中将其隐藏' };
      }
      for (const [k, v, innerId] of keysToDelete) {
        removedFromBoard = true;
        const itemTitle = safeStr(v['标题']).trim();
        if (itemTitle) removedTitle = itemTitle;
        addKeyAlias(k);
        addKeyAlias(v['id']);
        addKeyAlias(v['编号']);
        if (itemTitle) addKeyAlias(stableQuestNoteId(text(k).trim() || innerId, itemTitle));
        addKeyAlias(itemTitle);
        addKeyAlias(stripQuestBackendTags(itemTitle));
        delete existingBoardRaw['列表'][k];
      }
    }
  }

  // 按真实匹配键名从 /任务列表 精准删除单条未结案任务（禁止循环子串模糊删，防误杀标题相近任务或已结案记录）；
  // 变空时保留 {} 空对象，绝不删除顶级节点 stat.任务列表
  const removedFormalKeys = [];
  const formalRoot = cloneFormalRoot(next);
  if (formalRoot && typeof formalRoot === 'object' && !Array.isArray(formalRoot)) {
    const isClosedFormalEntry = (val) => isClosedTaskStatus(safeStr(val && typeof val === 'object' ? val['状态'] : '').trim());
    const findExactOpenKey = (cand) => {
      if (!cand) return '';
      if (Object.prototype.hasOwnProperty.call(formalRoot, cand) && !isClosedFormalEntry(formalRoot[cand])) {
        return cand;
      }
      const trimmedCand = cand.trim();
      if (!trimmedCand) return '';
      return Object.keys(formalRoot).find((k) => k.trim() === trimmedCand && !isClosedFormalEntry(formalRoot[k])) || '';
    };
    const deleteFormalKey = (realKey) => {
      if (!realKey || !Object.prototype.hasOwnProperty.call(formalRoot, realKey)) return false;
      delete formalRoot[realKey];
      removedFormalKeys.push(realKey);
      addKeyAlias(realKey);
      addKeyAlias(stripQuestBackendTags(realKey));
      addKeyAlias(stableQuestNoteId('', realKey));
      return true;
    };

    const formalCandidates = [];
    const pushCand = (c) => {
      const s = safeStr(c).trim();
      if (s && !formalCandidates.includes(s)) formalCandidates.push(s);
    };
    pushCand(explicitFormalName);
    pushCand(formalIdKey);
    pushCand(removedTitle);
    pushCand(title);
    pushCand(stripQuestBackendTags(removedTitle));
    pushCand(stripQuestBackendTags(title));

    let matchedRealKey = '';
    // 第 1 优先级：精确自有键（含仅首尾空白差异的脏键）
    for (const cand of formalCandidates) {
      const hit = findExactOpenKey(cand);
      if (hit) {
        matchedRealKey = hit;
        break;
      }
    }
    // 第 2 优先级：归一化标题完全相等（精准覆盖带前缀/后缀标签差异如「【主线】港口查账」vs「港口查账」，不误杀近形兄弟任务）
    if (!matchedRealKey) {
      const normCandidates = new Set(formalCandidates.map((c) => stripTaskTitle(c)).filter(Boolean));
      if (normCandidates.size > 0) {
        for (const k of Object.keys(formalRoot)) {
          if (isClosedFormalEntry(formalRoot[k])) continue;
          const nk = stripTaskTitle(k);
          if (nk && normCandidates.has(nk)) {
            matchedRealKey = k;
            break;
          }
        }
      }
    }
    // 第 3 优先级（极窄兜底）：仅当已从板上删掉条目且前两级未命中时，检查未结案任务中是否唯一命中 1 条 matchFormalTask
    if (!matchedRealKey && removedFromBoard) {
      const openFormalEntries = formalEntriesOf(next).filter((f) => !isClosedTaskStatus(f.status));
      const baseTitle = removedTitle || title;
      const fuzzyHits = openFormalEntries.filter((f) => {
        const hit = matchFormalTask([f], baseTitle);
        return !!(hit && hit.key === f.key);
      });
      if (fuzzyHits.length === 1) {
        matchedRealKey = findExactOpenKey(fuzzyHits[0].key);
      }
    }
    if (matchedRealKey) {
      deleteFormalKey(matchedRealKey);
    }
  }

  if (!removedFromBoard && removedFormalKeys.length === 0) {
    return { error: '未找到可放弃的进行中委托' };
  }

  if (!removedTitle && removedFormalKeys.length > 0) {
    removedTitle = removedFormalKeys[0];
  }
  addKeyAlias(removedTitle);
  addKeyAlias(stripQuestBackendTags(removedTitle));
  if (removedTitle) addKeyAlias(stableQuestNoteId('', removedTitle));

  const board = ensureBoard(next);
  const hasBoardList = !!(board['列表'] && typeof board['列表'] === 'object');
  const activeRewardKeys = hasBoardList ? activeBoardRewardKeySet(board) : null;
  const activeNoteKeys = hasBoardList ? activeBoardNoteKeySet(board, eventHooks, next) : null;
  const activeExtKeys = activeExternalNotesKeySet(board, eventHooks, next);

  if (Array.isArray(board['意向'])) {
    const nextIntent = board['意向'].filter((x) => {
      const sx = safeStr(x);
      const tx = sx.trim();
      return !!tx && !removedKeys.has(sx) && !removedKeys.has(tx);
    });
    if (nextIntent.length) board['意向'] = nextIntent;
    else delete board['意向'];
  }
  pruneBoardMapKeys(board, '已兑现', removedKeys, activeRewardKeys);
  pruneBoardMapKeys(board, '已失效', removedKeys, activeRewardKeys);
  pruneBoardMapKeys(board, '竞速暂存', removedKeys, activeRewardKeys);
  pruneBoardMapKeys(board, '笔记', removedKeys, activeNoteKeys);
  pruneExternalNotesList(board, removedKeys, activeExtKeys);

  if (Array.isArray(board['曾接取'])) {
    const removedNormSet = new Set(
      [removedTitle, ...removedFormalKeys].map((x) => stripTaskTitle(x)).filter(Boolean),
    );
    const nextEver = board['曾接取'].filter((x) => {
      const s = safeStr(x).trim();
      if (!s) return false;
      if (removedKeys.has(s) || removedKeys.has(safeStr(x))) return false;
      const n = stripTaskTitle(s);
      if (n && removedNormSet.has(n)) return false;
      return true;
    });
    if (nextEver.length) board['曾接取'] = nextEver;
    else delete board['曾接取'];
  }

  // 写入「忽略」：防止下回合刷回同条，并阻止后台维护为玩家主动放弃的委托误补「待阅结案回执」
  const ignored = Array.isArray(board['忽略'])
    ? board['忽略'].map((x) => safeStr(x).trim()).filter(Boolean)
    : [];
  const pushIgnored = (val) => {
    const s = safeStr(val).trim();
    if (s && !ignored.includes(s)) ignored.push(s);
  };
  pushIgnored(removedTitle);
  for (const fk of removedFormalKeys) {
    if (!isTitleMatch(fk, removedTitle)) pushIgnored(fk);
  }
  if (ignored.length) board['忽略'] = ignored.slice(-DATA.questBoard.maxIgnored);

  const shownRemoved = stripQuestBackendTags(removedTitle) || removedTitle || id;
  return { stat: next, done: `已放弃委托「${shownRemoved}」` };
}

function findBoardEntryMeta(board, id, title) {
  if (Array.isArray(board['列表'])) {
    for (let idx = 0; idx < board['列表'].length; idx += 1) {
      const item = board['列表'][idx];
      if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
      const rawIdField = safeStr(item['id']).trim();
      const rawNumField = safeStr(item['编号']).trim();
      const rawId = rawIdField || rawNumField;
      const itemId = rawId || `q${idx + 1}`;
      const itemTitle = safeStr(item['标题']).trim();
      const idHit = !!id && (rawId
        ? (rawId === id || rawIdField === id || rawNumField === id)
        : (itemId === id && (!title || !itemTitle || itemTitle === title)));
      if (idHit || (title && itemTitle === title)) {
        return {
          entry: item,
          rawKey: '',
          extraAliases: [itemId, rawIdField, rawNumField, itemTitle, stripQuestBackendTags(itemTitle)].filter(Boolean),
        };
      }
    }
    return null;
  }
  if (board['列表'] && typeof board['列表'] === 'object') {
    for (const [k, v] of Object.entries(board['列表'])) {
      if (!v || typeof v !== 'object' || Array.isArray(v)) continue;
      const itemTitle = safeStr(v['标题']).trim();
      const rawIdField = safeStr(v['id']).trim();
      const rawNumField = safeStr(v['编号']).trim();
      const innerId = rawIdField || rawNumField;
      if (
        (id && (k === id || text(k).trim() === id || innerId === id || rawIdField === id || rawNumField === id))
        || (title && itemTitle === title)
      ) {
        return {
          entry: v,
          rawKey: text(k),
          extraAliases: [text(k), rawIdField, rawNumField, itemTitle, stripQuestBackendTags(itemTitle)].filter(Boolean),
        };
      }
    }
  }
  return null;
}

function findBoardEntry(board, id, title) {
  const meta = findBoardEntryMeta(board, id, title);
  return meta ? meta.entry : null;
}

function normalizeRewardSlotList(arr) {
  const nums = [];
  const others = [];
  const seenOther = new Set();
  for (const x of arr) {
    if (typeof x === 'number' && Number.isFinite(x) && x >= 1) {
      nums.push(Math.floor(x));
      continue;
    }
    const s = text(x).trim();
    if (!s) continue;
    if (/^\d+$/.test(s)) {
      const n = Number(s);
      if (n >= 1) nums.push(n);
      continue;
    }
    const compact = cleanRewardText(s).replace(/\s+/g, '');
    if (compact && seenOther.has(compact)) continue;
    if (compact) seenOther.add(compact);
    others.push(x);
  }
  const uniqueNums = [...new Set(nums)].sort((a, b) => a - b);
  return [...uniqueNums, ...others];
}

function pruneMapKeyAliases(map, key, title, extraAliases = []) {
  const aliasRaw = new Set();
  const aliasTrim = new Set();
  for (const a of [key, title, stripQuestBackendTags(title), ...(Array.isArray(extraAliases) ? extraAliases : [])]) {
    const s = text(a);
    const t = s.trim();
    if (s) aliasRaw.add(s);
    if (t) aliasTrim.add(t);
  }
  for (const mk of Object.keys(map)) {
    if (mk === key) continue;
    const trimmed = text(mk).trim();
    if (aliasRaw.has(mk) || (trimmed && aliasTrim.has(trimmed))) {
      delete map[mk];
    }
  }
}

function removeSlotFromRewardMap(board, field, key, title, slot, cleanSlotText, rawKey = '', extraAliases = []) {
  const map = board[field];
  if (!map || typeof map !== 'object' || Array.isArray(map)) return;
  const curArr = mergeRewardMapEntries(map, key, title, rawKey, extraAliases);
  const filtered = curArr.filter((x) => {
    if (typeof x === 'number' && Math.floor(x) === slot) return false;
    const s = text(x).trim();
    if (/^\d+$/.test(s) && Number(s) === slot) return false;
    if (cleanSlotText && cleanRewardText(s).replace(/\s+/g, '') === cleanSlotText) return false;
    return true;
  });
  const normalized = normalizeRewardSlotList(filtered);
  if (normalized.length > 0) setOwnProp(map, key, normalized);
  else delete map[key];
  pruneMapKeyAliases(map, key, title, [rawKey, ...extraAliases]);
}

function addSlotToRewardMap(board, field, key, title, slot, cleanSlotText, rawKey = '', extraAliases = []) {
  if (!board[field] || typeof board[field] !== 'object' || Array.isArray(board[field])) {
    board[field] = {};
  }
  const map = board[field];
  const curArr = mergeRewardMapEntries(map, key, title, rawKey, extraAliases).filter((x) => {
    const s = text(x).trim();
    if (cleanSlotText && !/^\d+$/.test(s) && cleanRewardText(s).replace(/\s+/g, '') === cleanSlotText) {
      return false;
    }
    return true;
  });
  setOwnProp(map, key, normalizeRewardSlotList([...curArr, slot]));
  pruneMapKeyAliases(map, key, title, [rawKey, ...extraAliases]);
}

function stripInlineSlotMark(targetEntry, rawRewards, slot) {
  if (!targetEntry || !rawRewards.length) return;
  targetEntry['预期收益'] = rawRewards.map((rw, idx) => (idx === slot - 1 ? cleanRewardText(rw) : rw));
}

/** 切换某条任务情报第 slotNo 栏（1 起）预期收益的「已兑现 ✓」状态，供玩家手动补勾或取消。 */
export function toggleQuestRewardClaimed(stat, questId, slotNo, questTitle = '') {
  const id = text(questId).trim();
  const title = text(questTitle).trim();
  const slot = Math.floor(Number(slotNo));
  const key = id || title;
  if (!key || !Number.isFinite(slot) || slot < 1) {
    return { error: '请先选择有效的收益栏位' };
  }

  const next = draft(stat);
  const board = ensureBoard(next);
  if (!board['已兑现'] || typeof board['已兑现'] !== 'object' || Array.isArray(board['已兑现'])) {
    board['已兑现'] = {};
  }

  const targetMeta = findBoardEntryMeta(board, id, title);
  const targetEntry = targetMeta ? targetMeta.entry : null;
  const rawKey = targetMeta ? targetMeta.rawKey : '';
  const extraAliases = targetMeta ? targetMeta.extraAliases : [];
  const rawRewards = targetEntry ? normalizeQuestRewards(targetEntry['预期收益']) : [];
  const rawSlotText = rawRewards[slot - 1] !== undefined ? text(rawRewards[slot - 1]) : '';
  const cleanSlotText = cleanRewardText(rawSlotText).replace(/\s+/g, '');
  const hadInlineMark = CLAIMED_MARK_RE.test(rawSlotText);
  const hadLostInline = LOST_MARK_RE.test(rawSlotText);

  const mergedClaimed = mergeRewardMapEntries(board['已兑现'], key, title, rawKey, extraAliases);
  const claimedInfo = parseClaimedSet(mergedClaimed);
  const existsInMap = claimedInfo.slots.has(slot)
    || (!!cleanSlotText && claimedInfo.texts.has(cleanSlotText));

  const wasClaimed = existsInMap || hadInlineMark;
  if (wasClaimed) {
    removeSlotFromRewardMap(board, '已兑现', key, title, slot, cleanSlotText, rawKey, extraAliases);
    if (hadInlineMark) stripInlineSlotMark(targetEntry, rawRewards, slot);
    return { stat: next, done: `已取消第 ${slot} 栏收益的兑现标记` };
  }

  removeSlotFromRewardMap(board, '已失效', key, title, slot, cleanSlotText, rawKey, extraAliases);
  if (hadLostInline) stripInlineSlotMark(targetEntry, rawRewards, slot);
  addSlotToRewardMap(board, '已兑现', key, title, slot, cleanSlotText, rawKey, extraAliases);
  return { stat: next, done: `已将第 ${slot} 栏收益标记为已兑现 ✓` };
}

/** 三态循环切换某条任务情报第 slotNo 栏（1 起）预期收益状态：待获得 (□) → 已兑现 (✓) → 已失效 (✕) → 待获得 (□)。 */
export function cycleQuestRewardState(stat, questId, slotNo, questTitle = '') {
  const id = text(questId).trim();
  const title = text(questTitle).trim();
  const slot = Math.floor(Number(slotNo));
  const key = id || title;
  if (!key || !Number.isFinite(slot) || slot < 1) {
    return { error: '请先选择有效的收益栏位' };
  }

  const next = draft(stat);
  const board = ensureBoard(next);
  const targetMeta = findBoardEntryMeta(board, id, title);
  const targetEntry = targetMeta ? targetMeta.entry : null;
  const rawKey = targetMeta ? targetMeta.rawKey : '';
  const extraAliases = targetMeta ? targetMeta.extraAliases : [];

  const rawRewards = targetEntry ? normalizeQuestRewards(targetEntry['预期收益']) : [];
  const rawSlotText = rawRewards[slot - 1] !== undefined ? text(rawRewards[slot - 1]) : '';
  const cleanSlotText = cleanRewardText(rawSlotText).replace(/\s+/g, '');
  const hadClaimedInline = CLAIMED_MARK_RE.test(rawSlotText);
  const hadLostInline = LOST_MARK_RE.test(rawSlotText);

  const claimedMap = board['已兑现'] && typeof board['已兑现'] === 'object' && !Array.isArray(board['已兑现'])
    ? board['已兑现']
    : {};
  const lostMap = board['已失效'] && typeof board['已失效'] === 'object' && !Array.isArray(board['已失效'])
    ? board['已失效']
    : {};

  const claimedInfo = parseClaimedSet(mergeRewardMapEntries(claimedMap, key, title, rawKey, extraAliases));
  const lostInfo = parseLostSet(mergeRewardMapEntries(lostMap, key, title, rawKey, extraAliases));
  const claimedInMap = claimedInfo.slots.has(slot)
    || (!!cleanSlotText && claimedInfo.texts.has(cleanSlotText));
  const lostInMap = lostInfo.slots.has(slot)
    || (!!cleanSlotText && lostInfo.texts.has(cleanSlotText));

  // 与解析保持一致：已兑现优先于已失效
  const isClaimed = claimedInMap || hadClaimedInline;
  const isLost = !isClaimed && (lostInMap || hadLostInline);

  if (isClaimed) {
    removeSlotFromRewardMap(board, '已兑现', key, title, slot, cleanSlotText, rawKey, extraAliases);
    if (hadClaimedInline || hadLostInline) stripInlineSlotMark(targetEntry, rawRewards, slot);
    addSlotToRewardMap(board, '已失效', key, title, slot, cleanSlotText, rawKey, extraAliases);
    return { stat: next, done: `已将第 ${slot} 栏收益标记为已失效 ✕` };
  }

  if (isLost) {
    removeSlotFromRewardMap(board, '已失效', key, title, slot, cleanSlotText, rawKey, extraAliases);
    if (hadLostInline) stripInlineSlotMark(targetEntry, rawRewards, slot);
    return { stat: next, done: `已将第 ${slot} 栏收益恢复为待获得状态` };
  }

  removeSlotFromRewardMap(board, '已失效', key, title, slot, cleanSlotText, rawKey, extraAliases);
  if (hadLostInline) stripInlineSlotMark(targetEntry, rawRewards, slot);
  addSlotToRewardMap(board, '已兑现', key, title, slot, cleanSlotText, rawKey, extraAliases);
  return { stat: next, done: `已将第 ${slot} 栏收益标记为已兑现 ✓` };
}

/** 删除 `/事件/任务情报板/余波/<scopeKey>` 中的指定词条，数组删空时移除空键，余波对象删空时移除余波字段。 */
