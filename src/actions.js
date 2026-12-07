// 独立任务助手的操作函数。在 stat_data 副本上修改，返回 { stat, done } 或 { error }。
// 所有变量写入独立路径 /事件/任务情报板，绝不触碰任何命定核心私有节点。

import { DATA } from './data.js';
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
} from './state.js';

import {
  hasCurrentGenPrefsVersion,
  isLegacyBoardGenPrefsValue,
  normalizeQuestGenPrefs,
  serializeQuestGenPrefs,
  validateQuestGenPrefs,
  summarizeQuestGenPrefs,
  isDefaultQuestGenPrefs,
} from './questPrefs.js';
import {
  BOND_UNSAFE_KEYS,
  buildBondTalkDraft,
  computeBondMaintenance,
  parseActiveBondTask,
  readBondNode,
} from './bond.js';

const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? JSON.parse(JSON.stringify(v)) : {});
const text = (v) => String(v ?? '');
const safeStr = (v) => (typeof v === 'string' ? v : (typeof v === 'number' && Number.isFinite(v) ? String(v) : ''));

function setOwnProp(target, key, value) {
  Object.defineProperty(target, key, {
    value,
    writable: true,
    enumerable: true,
    configurable: true,
  });
}

/** 深拷贝 stat_data 并确保 /事件/任务情报板 存在。 */
function draft(stat) {
  const next = JSON.parse(JSON.stringify(stat || {}));
  if (!next['事件'] || typeof next['事件'] !== 'object' || Array.isArray(next['事件'])) {
    next['事件'] = {};
  }
  if (!next['事件'][BOARD_KEY] || typeof next['事件'][BOARD_KEY] !== 'object' || Array.isArray(next['事件'][BOARD_KEY])) {
    next['事件'][BOARD_KEY] = {};
  }
  return next;
}

function ensureBoard(next) {
  if (!next['事件'][BOARD_KEY] || typeof next['事件'][BOARD_KEY] !== 'object' || Array.isArray(next['事件'][BOARD_KEY])) {
    next['事件'][BOARD_KEY] = {};
  }
  return next['事件'][BOARD_KEY];
}

/** 切换某条任务情报的「锁定任务」状态（防换区与重扫清除；限时委托到期仍自动清除）。 */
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
  return { stat: next, done: `已锁定「${shownTitle}」，换区或重扫不清除（限时委托到期仍会清除）` };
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
  pruneBoardMapKeys(board, '笔记', removedKeys, hasBoardList ? activeBoardNoteKeySet(board, eventHooks) : null);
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
  const formalRoot = next['任务列表'];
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
  const activeNoteKeys = hasBoardList ? activeBoardNoteKeySet(board, eventHooks) : null;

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

function writeFocusToBoard(board, rawText, mode, effCountStr, effFloorStr = '') {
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
export function setQuestFocus(stat, rawText, { mode = 'long', chatCount, chat, floor } = {}) {
  const eff = effectiveChatCount(chat, chatCount);
  const effStr = eff !== undefined && eff !== null ? String(eff) : '';
  const effFloorStr = !effStr && floor !== undefined && floor !== null && floor !== '' ? String(floor) : '';
  const next = draft(stat);
  const board = ensureBoard(next);
  const written = writeFocusToBoard(board, rawText, mode, effStr, effFloorStr);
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

function applyRescanFocus(board, effCountStr, effFloorStr, focusText, focusMode, current = {}) {
  if (focusText !== undefined) {
    writeFocusToBoard(board, focusText, focusMode || 'long', effCountStr, effFloorStr);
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
  { nullCore = false, chat, lastIsAssistant, focusText, focusMode, stance, genPrefs, geoData = null } = {},
) {
  const effectiveCount = effectiveChatCount(chat, chatCount);
  const effCountStr = effectiveCount !== undefined && effectiveCount !== null ? String(effectiveCount) : '';
  const effFloorStr = !effCountStr && floor !== undefined && floor !== null && floor !== '' ? String(floor) : '';
  const boardNow = boardNode(stat);
  if (rescanFresh(obj(boardNow['待重扫']), { floor, chatCount: effectiveCount, chat, lastIsAssistant })) {
    return { error: '本回合已经预约过地区重扫了，等下一回合刷新' };
  }
  const region = resolveRegion(stat, geoData);
  const boardKeyNow = safeStr(boardNow['区域键'] || boardNow['区域']).trim();
  const boardNameNow = safeStr(boardNow['区域'] || boardNow['区域名']).trim();
  const hasBoardRegion = !!(boardKeyNow || boardNameNow);
  const isWildFree = isWildRegion(region, geoData)
    && (!hasBoardRegion || !sameRegion(region, boardKeyNow, boardNameNow, geoData));

  const curDay = (!isWildFree && nullCore) ? worldDay(stat) : '';
  const prevLastRescanDay = typeof boardNow['上次重扫日'] === 'string' ? boardNow['上次重扫日'] : '';
  if (!isWildFree) {
    if (nullCore) {
      if (!curDay) {
        return { error: '当前存档尚未读取到世界时间，请先推进一轮或检查角色卡变量后再重扫' };
      }
      const lastDay = normalizeDay(boardNow['上次重扫日']);
      if (lastDay && curDay === lastDay) {
        return { error: '今日已重扫过本地情报，请等次日再试' };
      }
    } else {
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
    ...(isWildFree
      ? { 野外免费探索: true, 免费重扫: true }
      : (nullCore
        ? { 免费重扫: true, 原上次重扫日: prevLastRescanDay }
        : { 花费FP: DATA.questBoard.rescanFp })),
  };
  applyRescanFocus(board, effCountStr, effFloorStr, focusText, focusMode, {
    floor,
    chatCount: effectiveCount,
    chat,
    lastIsAssistant,
  });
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

/** 取消尚未随下一轮回复生效的地区情报重扫预约，并原路退还 FP 或恢复今日免费次数。 */
export function cancelQuestRescan(
  stat,
  floor,
  chatCount,
  { nullCore = false, chat, lastIsAssistant } = {},
) {
  const effectiveCount = effectiveChatCount(chat, chatCount);
  const boardNow = boardNode(stat);
  const pending = obj(boardNow['待重扫']);
  if (
    !Object.keys(pending).length
    || !rescanFresh(pending, { floor, chatCount: effectiveCount, chat, lastIsAssistant })
  ) {
    return { error: '当前没有可取消的预约重扫' };
  }

  const next = draft(stat);
  const board = ensureBoard(next);
  delete board['待重扫'];

  if (pending['野外免费探索'] === true || pending['免费探索'] === true) {
    if (Object.keys(board).length === 0) delete next['事件'][BOARD_KEY];
    return { stat: next, done: '已取消野外区域探索预约' };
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
    return { stat: next, done: '已取消地区情报重扫预约，今日免费次数已恢复' };
  }

  const rawCost = Number(pending['花费FP']);
  const refund = Number.isFinite(rawCost) && rawCost > 0 ? rawCost : DATA.questBoard.rescanFp;
  next['命运点数'] = fpOf(stat) + refund;
  return { stat: next, done: `已取消地区情报重扫预约，已退还 ${refund} FP` };
}

/** 重扫请求是否已随主模型回复落地消费，可由界面或后台维护安全清理。 */
export function questRescanDone(
  stat,
  currentFloor,
  currentCount,
  { chat, lastIsAssistant } = {},
) {
  const pending = obj(boardNode(stat)['待重扫']);
  if (!Object.keys(pending).length) return false;
  const num = (v) => {
    if (v === undefined || v === null || v === '') return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  };
  const isAssistantTail = typeof lastIsAssistant === 'boolean'
    ? lastIsAssistant
    : lastNonSystemIsAssistant(chat);
  const atCount = num(pending['消息数']);
  const nowCount = num(effectiveChatCount(chat, currentCount));
  if (atCount !== null && nowCount !== null) {
    if (nowCount > atCount + 1) return true;
    if (nowCount === atCount + 1 && isAssistantTail === true) return true;
    return false;
  }
  const atFloor = num(pending['楼层']);
  const nowFloor = num(currentFloor);
  if (atFloor !== null && nowFloor !== null) {
    if (nowFloor > atFloor + 1) return true;
    if (nowFloor === atFloor + 1 && isAssistantTail === true) return true;
    return false;
  }
  return atCount === null && atFloor === null;
}

/** 清掉已消费的重扫请求标记。 */
export function clearQuestRescan(stat) {
  const next = draft(stat);
  const board = ensureBoard(next);
  delete board['待重扫'];
  return { stat: next, done: '地区重扫标记已清空' };
}



function boardEntriesOf(board) {
  const out = [];
  if (Array.isArray(board['列表'])) {
    const arr = board['列表'];
    for (let idx = 0; idx < arr.length; idx += 1) {
      const entry = arr[idx];
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
      const r = obj(entry);
      const rawId = safeStr(r['id'] || r['编号']).trim();
      out.push({
        idx,
        id: rawId || `q${idx + 1}`,
        rawId,
        hasExplicitId: !!rawId,
        rawKey: '',
        title: safeStr(r['标题']).trim(),
        raw: r,
      });
    }
    return out;
  }
  if (board['列表'] && typeof board['列表'] === 'object') {
    let idx = 0;
    for (const [k, v] of Object.entries(board['列表'])) {
      const curIdx = idx;
      idx += 1;
      if (!v || typeof v !== 'object' || Array.isArray(v)) continue;
      const r = obj(v);
      const rawKey = text(k);
      const trimmedKey = rawKey.trim();
      const innerId = safeStr(r['id'] || r['编号']).trim();
      const rawId = trimmedKey || innerId;
      out.push({
        idx: curIdx,
        id: rawId || `q${curIdx + 1}`,
        rawId,
        hasExplicitId: !!rawId,
        rawKey,
        title: safeStr(r['标题']).trim(),
        raw: r,
      });
    }
  }
  return out;
}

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

/** 构造行动笔记专属的精确在板键集合：禁用数组位置号 q${idx+1}，兼容活跃事件链 notes 接口。 */
function activeBoardNoteKeySet(board, eventHooks = null) {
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
      const notesOn = cfg.notes === true || (cfg.notes && typeof cfg.notes === 'object' && !Array.isArray(cfg.notes) && cfg.notes.enabled === true);
      if (notesOn) {
        addKey(hookId);
        addKey(hookTitle);
      }
    }
  }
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

function hasOrphanRewardMapKeys(board, { eventHooks = null } = {}) {
  const entries = boardEntriesOf(board);
  const activeKeys = activeBoardRewardKeySet(board);
  const activeNoteKeys = activeBoardNoteKeySet(board, eventHooks);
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
  return hasOrphanRewardMapKeys(board, { eventHooks: current.eventHooks });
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
  return Array.isArray(entries) && entries.some((item) => normalizeQuestCategory(obj(item?.entry)['类别']) === '剧情任务');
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

function parseHookMap(raw) {
  if (!raw) return null;
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) ? parsed : null;
    } catch {
      return null;
    }
  }
  return (typeof raw === 'object' && !Array.isArray(raw)) ? raw : null;
}

/** 原版主线事件进行中、活跃 qa_event_hooks 声明 yieldMainBoard 或角色羁绊线进行中时暂缓导演引信过期销毁。 */
function isMainEventYielding(stat, current = {}) {
  const ev = obj(obj(stat)['事件']);
  if (ev['开启'] === true && ev['结束'] !== true) return true;
  if (parseActiveBondTask(readBondNode(stat)['进行中'])) return true;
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
  const eff = effectiveChatCount(current.chat, current.chatCount);
  const curCount = eff !== undefined && eff !== null ? eff : null;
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
  const eff = effectiveChatCount(current.chat, current.chatCount);
  const curCount = eff !== undefined && eff !== null ? eff : null;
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
  } else if (!hasExplicitClaimed && EXPLICIT_FAIL_REASON_RE.test(failEvidenceReason)) {
    outcomeLabel = '已失败';
  } else if (hasExplicitLost) {
    outcomeLabel = '折损结案';
  }

  const autoClaimFormal = Boolean(fromFormalOnly && outcomeLabel === '已完成');
  const rewardsSummary = slotFlags.map(({ slot, cleanText, claimed, explicitLost }) => {
    const finalClaimed = claimed || (autoClaimFormal && !explicitLost);
    const lost = !finalClaimed && explicitLost;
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

function appendReceipts(board, records, { chat, chatCount } = {}) {
  if (!Array.isArray(records) || !records.length) return false;
  const eff = effectiveChatCount(chat, chatCount);
  const curCount = eff !== undefined && eff !== null && Number.isFinite(Number(eff)) ? Number(eff) : null;
  const countStr = curCount !== null ? String(curCount) : '0';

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
    return {
      id: receiptIdOf(item, idx),
      标题: safeStr(item['标题'] ?? item.title).trim(),
      已收起: true,
      已阅: true,
      已阅消息数: existingCount || countStr || '0',
    };
  });
  return true;
}

function hasBoardObject(stat) {
  const ev = stat && typeof stat === 'object' ? stat['事件'] : null;
  return !!(
    ev && typeof ev === 'object' && !Array.isArray(ev)
    && Object.prototype.hasOwnProperty.call(ev, BOARD_KEY)
    && ev[BOARD_KEY] && typeof ev[BOARD_KEY] === 'object' && !Array.isArray(ev[BOARD_KEY])
  );
}

function statBoardSignature(stat) {
  return JSON.stringify([boardNode(stat), obj(obj(stat)['任务列表'])]);
}

function findImmediatePrevStat(stat, current = {}) {
  const historyStats = Array.isArray(current.historyStats)
    ? current.historyStats
    : extractHistoryStats(current.chat || current.messages);
  if (!historyStats.length) return null;
  let curSig = null;
  for (const hs of historyStats) {
    if (!hs || typeof hs !== 'object') continue;
    if (hs === stat) continue;
    if (curSig === null) curSig = statBoardSignature(stat);
    if (statBoardSignature(hs) === curSig) continue;
    return hs;
  }
  return null;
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
    const hintText = `${pf.detail || ''} ${pf.key}`;
    const synthCategory = hintText.includes('剧情')
      ? '剧情任务'
      : (hintText.includes('主线') ? '本地主线' : '支线任务');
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
export function captureAiRemovedReceipts(stat, { chat, historyStats, chatCount, prevStat } = {}) {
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
  const eff = effectiveChatCount(chat, chatCount);
  const curCount = eff !== undefined && eff !== null && Number.isFinite(Number(eff)) ? Number(eff) : null;
  const appended = appendReceipts(board, records, { chat, chatCount });
  const interludeWritten = applyInterludeCooldown(board, candidates, curCount) > 0;
  if (!appended && !interludeWritten) return { skip: true };
  return { stat: next, done: appended ? '已捕获结案任务回执' : '已启动剧情间章冷却' };
}

/** 将待阅回执中所有未阅项标记为已阅并记录当前有效消息数；无未阅项时返回 { skip: true }。 */
export function markReceiptsRead(stat, { chat, chatCount } = {}) {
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
  board['待阅回执'] = board['待阅回执'].map((item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return item;
    if ((item['已收起'] ?? item.dismissed) || (item['已阅'] ?? item.read)) return item;
    const updated = { ...item, 已阅: true };
    if (countStr) updated['已阅消息数'] = countStr;
    return updated;
  });
  return { stat: next, done: '已将结案回执标记为已阅' };
}

/** 手动收起单条或全部待阅回执：同楼层置 已收起 墓碑防止途径 B 重复捕获，下一轮 AI 回复由 sweepExpiredReceipts 物理移除。 */
export function dismissReceipt(stat, receiptId = '', { chat, chatCount } = {}) {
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

  board['待阅回执'] = board['待阅回执'].map((item, idx) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return item;
    if (item['已收起'] === true || item.dismissed === true) return item;
    const itemId = receiptIdOf(item, idx);
    if (targetId && itemId !== targetId) return item;
    const existingCount = safeStr(item['已阅消息数'] ?? item.readMsgCount).trim();
    return {
      ...item,
      已收起: true,
      已阅: true,
      已阅消息数: countStr || existingCount || '0',
    };
  });
  return { stat: next, done: targetId ? '已收起该条结案回执' : '已清空全部结案回执' };
}

function isReceiptExpired(receipt, curCount, isAssistantTail) {
  if (!receipt || typeof receipt !== 'object' || Array.isArray(receipt)) return true;
  const isDismissed = receipt['已收起'] === true || receipt.dismissed === true;
  const isRead = isDismissed || Boolean(receipt['已阅'] ?? receipt.read);
  if (!isRead) return false;
  if (curCount === null || !isAssistantTail) return false;
  const rawReadCount = receipt['已阅消息数'] ?? receipt.readMsgCount;
  if (rawReadCount === undefined || rawReadCount === null || rawReadCount === '') return false;
  const readCount = Number(rawReadCount);
  return Number.isFinite(readCount) && curCount > readCount;
}

/** 是否存在已阅或已收起且已推进至下一轮 AI 回复的待清理回执（或空壳/畸形待阅回执节点）。 */
export function hasExpiredReceipts(stat, { chat, chatCount, lastIsAssistant } = {}) {
  const board = boardNode(stat);
  if (!Object.prototype.hasOwnProperty.call(board, '待阅回执')) return false;
  const list = board['待阅回执'];
  if (!Array.isArray(list) || list.length === 0) return true;
  const eff = effectiveChatCount(chat, chatCount);
  const curCount = eff !== undefined && eff !== null && Number.isFinite(Number(eff)) ? Number(eff) : null;
  const isAssistantTail = typeof lastIsAssistant === 'boolean'
    ? lastIsAssistant
    : lastNonSystemIsAssistant(chat) === true;
  return list.some((r) => isReceiptExpired(r, curCount, isAssistantTail));
}

/** 静默清理已阅或已收起且已推进至下一轮 AI 回复的结案回执；清空时移除 待阅回执 键。 */
export function sweepExpiredReceipts(stat, { chat, chatCount, lastIsAssistant } = {}) {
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
  const isAssistantTail = typeof lastIsAssistant === 'boolean'
    ? lastIsAssistant
    : lastNonSystemIsAssistant(chat) === true;
  const kept = list.filter((r) => !isReceiptExpired(r, curCount, isAssistantTail));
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
  const eff = effectiveChatCount(current.chat, current.chatCount);
  const currentCount = eff !== undefined && eff !== null ? eff : null;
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
    appendReceipts(board, receiptRecords, { chat: current.chat || current.messages, chatCount: current.chatCount });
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
  pruneBoardMapKeys(board, '笔记', removedAliasSet, activeBoardNoteKeySet(board, current.eventHooks));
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

    // 固定安全淘汰顺序：1) 已用完的[已准备] → 2) [已推翻] → 3) 同来源多余的[备忘] → 4) 最早的[备忘] → 5) 最早的未用完[已准备]；绝不删 [已核实]
    const victim = pickFrom(list.filter((c) => c.status === '已准备' && c.used))
      || pickFrom(list.filter((c) => c.status === '已推翻'))
      || pickFrom(list.filter((c) => c.status === '备忘' && c.source && (sourceCounts.get(c.source) || 0) >= 2))
      || pickFrom(list.filter((c) => c.status === '备忘'))
      || pickFrom(list.filter((c) => c.status === '已准备'));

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
        if (hid === trimmed || (hTitle && hTitle === trimmed)) {
          const cat = safeStr(cfg.category).trim() ? normalizeQuestCategory(cfg.category) : '剧情任务';
          return { entry: null, stableId: hid, category: cat };
        }
      }
    }
    const activeBond = parseActiveBondTask(readBondNode(stat)['进行中']);
    if (activeBond && trimmed === `bond_${activeBond.character}`) {
      return { entry: null, stableId: trimmed, category: '剧情任务' };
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
  return { stat: next, done: '已删除该条行动笔记' };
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

/** 角色羁绊线动态调整间章（extend: 开启 50 线延至 +8；wrap: 50 线结案收束至 +2；open: 100 线结案新开 +6）。 */
function applyBondInterludeAction(board, action, currentCount) {
  if (!action || !action.mode || !Number.isFinite(Number(action.until))) return false;
  const targetUntil = Math.floor(Number(action.until));
  if (targetUntil <= 0) return false;
  const rawDirector = board['导演状态'];
  const hadDirector = !!(rawDirector && typeof rawDirector === 'object' && !Array.isArray(rawDirector));
  const director = hadDirector ? obj(rawDirector) : {};
  const prevInfo = parseDirectorInterludeUntil(director);
  const prevUntil = prevInfo.valid ? prevInfo.until : 0;

  let nextUntil = prevUntil;
  if (action.mode === 'extend' || action.mode === 'open') {
    if (targetUntil <= prevUntil) return false;
    nextUntil = targetUntil;
  } else if (action.mode === 'wrap') {
    if (prevUntil <= targetUntil) return false;
    nextUntil = targetUntil;
  } else {
    return false;
  }

  director['间章至消息数'] = nextUntil;
  if ((action.mode === 'extend' || action.mode === 'open') && Array.isArray(director['待引爆'])) {
    director['待引爆'] = director['待引爆'].map((x) => {
      if (!x || typeof x !== 'object' || Array.isArray(x)) return x;
      const copy = { ...x };
      deferLeadPastInterlude(copy, currentCount, nextUntil);
      return copy;
    });
  }
  board['导演状态'] = director;
  return true;
}

function cleanBondList(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  const seen = new Set();
  for (const x of raw) {
    const s = safeStr(x).trim();
    if (!s || BOND_UNSAFE_KEYS.has(s) || seen.has(s)) continue;
    seen.add(s);
    out.push(s);
  }
  return out;
}

function writeCleanBond(board, bondObj) {
  const cleaned = {};
  for (const k of ['解锁50', '跳级50', '结案100', '已关闭']) {
    const arr = cleanBondList(bondObj[k]);
    if (arr.length) cleaned[k] = arr;
  }
  if (bondObj['进行中'] && typeof bondObj['进行中'] === 'object' && !Array.isArray(bondObj['进行中'])) {
    cleaned['进行中'] = bondObj['进行中'];
  }
  if (bondObj['待开启'] && typeof bondObj['待开启'] === 'object' && !Array.isArray(bondObj['待开启'])) {
    cleaned['待开启'] = bondObj['待开启'];
  }
  if (bondObj['已结算间章'] && typeof bondObj['已结算间章'] === 'object' && !Array.isArray(bondObj['已结算间章'])) {
    cleaned['已结算间章'] = bondObj['已结算间章'];
  }
  if (bondObj['待完结Hook'] && typeof bondObj['待完结Hook'] === 'object' && !Array.isArray(bondObj['待完结Hook']) && Object.keys(bondObj['待完结Hook']).length > 0) {
    cleaned['待完结Hook'] = bondObj['待完结Hook'];
  }
  if (Object.keys(cleaned).length > 0) board['羁绊'] = cleaned;
  else delete board['羁绊'];
}

/** 在羁绊页预约开启指定角色的 50 破冰/溯心篇或 100 终章篇。 */
export function startBondQuestRequest(stat, characterName, tier, { type = '', chatCount = null, chat = null } = {}) {
  const name = safeStr(characterName).trim();
  const numTier = Number(tier) === 100 ? 100 : (Number(tier) === 50 ? 50 : 0);
  if (!name || BOND_UNSAFE_KEYS.has(name) || !numTier) {
    return { error: '无效的角色或羁绊档位' };
  }
  const curBond = readBondNode(stat);
  const existingActive = parseActiveBondTask(curBond['进行中']);
  if (existingActive) {
    return { error: `当前正在进行「${existingActive.character}」的专属任务线，结束后再开启下一条` };
  }
  const disabled = cleanBondList(curBond['已关闭']);
  if (disabled.includes(name)) {
    return { error: `「${name}」的角色线已关闭，请先在底部折叠区恢复` };
  }
  const done100 = cleanBondList(curBond['结案100']);
  const unlocked50Existing = cleanBondList(curBond['解锁50']);
  if (done100.includes(name)) {
    return { error: `「${name}」的 100 终章篇已经结案，不再重复开启羁绊线` };
  }
  if (numTier === 50 && unlocked50Existing.includes(name)) {
    return { error: `「${name}」已完成 50 破冰篇，无需重复开启` };
  }
  const next = draft(stat);
  const board = ensureBoard(next);
  const bondObj = obj(board['羁绊']);
  const skipped50 = cleanBondList(bondObj['跳级50']);
  const unlocked50 = cleanBondList(bondObj['解锁50']);
  const effType = numTier === 100
    ? '终章'
    : (type === '溯心' || skipped50.includes(name) ? '溯心' : '破冰');
  // 一旦开启 100 终章线，自动收束 50 档（移入 解锁50、清出 跳级50），不再倒车弹出 50 线
  if (numTier === 100) {
    if (!unlocked50.includes(name)) unlocked50.push(name);
    bondObj['解锁50'] = unlocked50;
    bondObj['跳级50'] = skipped50.filter((n) => n !== name);
  }
  const effCount = effectiveChatCount(chat, chatCount);
  const pend = { 角色: name, 档位: numTier, 类型: effType };
  if (effCount !== undefined && effCount !== null && Number.isFinite(Number(effCount))) {
    pend['消息数'] = Math.floor(Number(effCount));
  }
  bondObj['待开启'] = pend;
  writeCleanBond(board, bondObj);
  const label = numTier === 100 ? '100 终章篇' : (effType === '溯心' ? '50 溯心补完篇' : '50 破冰篇');
  return {
    stat: next,
    done: `已预约与「${name}」开启${label}`,
    draftText: buildBondTalkDraft(name, numTier, effType),
  };
}

/** 取消羁绊页的待开启预约。 */
export function cancelBondQuestRequest(stat) {
  const curBond = readBondNode(stat);
  if (!curBond['待开启']) return { skip: true };
  const next = draft(stat);
  const board = ensureBoard(next);
  const bondObj = obj(board['羁绊']);
  delete bondObj['待开启'];
  writeCleanBond(board, bondObj);
  return { stat: next, done: '已取消本次羁绊线预约' };
}

/** 永久关闭单个角色的专属任务线，并同步解除其 50 好感上限硬锁（底部折叠区可随时恢复）。 */
export function disableCharacterBond(stat, characterName, { chatCount = null, chat = null } = {}) {
  const name = safeStr(characterName).trim();
  if (!name || BOND_UNSAFE_KEYS.has(name)) {
    return { error: '未指定要关闭的角色' };
  }
  const next = draft(stat);
  const board = ensureBoard(next);
  const bondObj = obj(board['羁绊']);
  const disabled = cleanBondList(bondObj['已关闭']);
  if (!disabled.includes(name)) disabled.push(name);
  bondObj['已关闭'] = disabled;

  const active = parseActiveBondTask(bondObj['进行中']);
  if (active && active.character === name) {
    delete bondObj['进行中'];
    if (active.tier === 50) {
      const effCount = effectiveChatCount(chat, chatCount);
      if (effCount !== undefined && effCount !== null && Number.isFinite(Number(effCount))) {
        const wrap = (DATA.questBoard && Number(DATA.questBoard.bond50InterludeWrap)) || 2;
        applyBondInterludeAction(board, { mode: 'wrap', until: Math.floor(Number(effCount)) + wrap }, effCount);
      }
    }
  }
  if (bondObj['待开启'] && safeStr(bondObj['待开启']['角色']).trim() === name) {
    delete bondObj['待开启'];
  }
  writeCleanBond(board, bondObj);
  return { stat: next, done: `已关闭「${name}」的专属任务线并解除 50 锁` };
}

/** 从底部折叠区恢复已关闭的角色专属任务线。 */
export function restoreCharacterBond(stat, characterName) {
  const name = safeStr(characterName).trim();
  if (!name || BOND_UNSAFE_KEYS.has(name)) {
    return { error: '未指定要恢复的角色' };
  }
  const curBond = readBondNode(stat);
  const disabled = cleanBondList(curBond['已关闭']);
  if (!disabled.includes(name)) return { skip: true };
  const next = draft(stat);
  const board = ensureBoard(next);
  const bondObj = obj(board['羁绊']);
  bondObj['已关闭'] = disabled.filter((n) => n !== name);
  writeCleanBond(board, bondObj);
  return { stat: next, done: `已恢复「${name}」的专属任务线` };
}

/** 清理已不在 /关系列表 中的残留已关闭记录（仅从 羁绊.已关闭 数组中移除）。 */
export function removeDisabledBondCharacter(stat, characterName) {
  const name = safeStr(characterName).trim();
  if (!name || BOND_UNSAFE_KEYS.has(name)) {
    return { error: '未指定要移除的角色记录' };
  }
  const curBond = readBondNode(stat);
  const disabled = cleanBondList(curBond['已关闭']);
  if (!disabled.includes(name)) return { skip: true };
  const next = draft(stat);
  const board = ensureBoard(next);
  const bondObj = obj(board['羁绊']);
  bondObj['已关闭'] = disabled.filter((n) => n !== name);
  writeCleanBond(board, bondObj);
  return { stat: next, done: `已移除「${name}」的已关闭记录` };
}

/** 修改模式安全阀：手动解除某角色的 50 好感硬锁（写入 解锁50）。 */
export function manualUnlockBond50(stat, characterName) {
  const name = safeStr(characterName).trim();
  if (!name || BOND_UNSAFE_KEYS.has(name)) {
    return { error: '未指定要解锁的角色' };
  }
  const next = draft(stat);
  const board = ensureBoard(next);
  const bondObj = obj(board['羁绊']);
  const unlocked50 = cleanBondList(bondObj['解锁50']);
  if (!unlocked50.includes(name)) unlocked50.push(name);
  bondObj['解锁50'] = unlocked50;
  bondObj['跳级50'] = cleanBondList(bondObj['跳级50']).filter((n) => n !== name);
  writeCleanBond(board, bondObj);
  return { stat: next, done: `已手动解除「${name}」的 50 好感上限锁` };
}

/** 修改模式安全阀：中止当前进行中的角色羁绊任务（不关闭该角色后续线，50 线同步收束间章）。 */
export function abandonActiveBondQuest(stat, { chatCount = null, chat = null } = {}) {
  const curBond = readBondNode(stat);
  const active = parseActiveBondTask(curBond['进行中']);
  if (!active) return { skip: true };
  const next = draft(stat);
  const board = ensureBoard(next);
  const bondObj = obj(board['羁绊']);
  delete bondObj['进行中'];
  if (active.tier === 50) {
    const effCount = effectiveChatCount(chat, chatCount);
    if (effCount !== undefined && effCount !== null && Number.isFinite(Number(effCount))) {
      const wrap = (DATA.questBoard && Number(DATA.questBoard.bond50InterludeWrap)) || 2;
      applyBondInterludeAction(board, { mode: 'wrap', until: Math.floor(Number(effCount)) + wrap }, effCount);
    }
  }
  writeCleanBond(board, bondObj);
  return { stat: next, done: `已中止「${active.character}」当前进行中的羁绊任务` };
}

/** 统一检查是否存在待执行的后台维护项（供 runtime.js 与 panel.js 复用单一真源）。 */
export function hasPendingMaintenance(
  stat,
  { floor, chatCount, chat, historyStats, lastIsAssistant, geoData, eventHooks, defaultGenPrefs, seedGenPrefs, bondLockEnabled = true } = {},
) {
  if (questRescanDone(stat, floor, chatCount, { chat, lastIsAssistant })) return true;
  if (hasAiRemovedClosedEntries(stat, { chat, historyStats })) return true;
  if (hasClosedQuestLeftovers(stat, { chat, historyStats, eventHooks })) return true;
  const board = boardNode(stat);
  if (board['列表'] && needsQuestAcceptedRecord(stat)) return true;
  if (needsProvinceRegionRefine(stat, { geoData })) return true;
  if (hasMalformedDiaryContainer(stat)) return true;
  if (hasNotesMaintenance(stat, { eventHooks })) return true;
  if (hasLoreMaintenance(stat, { chat, historyStats })) return true;
  if (hasExpiredAftermath(stat)) return true;
  if (hasExpiredOnceFocus(stat, { floor, chatCount, chat, lastIsAssistant })) return true;
  if (hasExpiredDirectorLeads(stat, { chatCount, chat, eventHooks })) return true;
  if (hasExpiredReceipts(stat, { chat, chatCount, lastIsAssistant })) return true;
  if (hasMalformedGenPrefs(stat)) return true;
  if (shouldSeedBoardGenPrefs(stat, { defaultGenPrefs, seedGenPrefs })) return true;
  const effCount = effectiveChatCount(chat, chatCount);
  const resolvedPrev = findImmediatePrevStat(stat, { chat, historyStats });
  if (computeBondMaintenance(stat, { prevStat: resolvedPrev, chatCount: effCount, eventHooks, bondLockEnabled }).changed) {
    return true;
  }
  return false;
}

/** 合并后台维护：按序执行清重扫 → 补捕 AI 直删结案回执 → 扫完结残留 → 登记曾接取 → 细化省级区域 → 归一化异常日记容器 → 清过期词条 → 清过期关注方向 → 清过期导演引信 → 清已阅过期回执 → 羁绊状态维护与间章动态延展，无改动时返回 { skip: true }。 */
export function maintainQuestBoard(
  stat,
  { floor, chatCount, chat, historyStats, lastIsAssistant, geoData, eventHooks, defaultGenPrefs, seedGenPrefs, bondLockEnabled = true } = {},
) {
  const resolvedPrevStat = findImmediatePrevStat(stat, { chat, historyStats });
  let cur = stat;
  let changed = false;
  let rescanCleared = false;
  if (questRescanDone(cur, floor, chatCount, { chat, lastIsAssistant })) {
    cur = clearQuestRescan(cur).stat;
    changed = true;
    rescanCleared = true;
  }
  const prevInterludeBeforeSweep = parseDirectorInterludeUntil(boardNode(cur)['导演状态']).until;
  if (hasAiRemovedClosedEntries(cur, { chat, historyStats, prevStat: resolvedPrevStat })) {
    const capRes = captureAiRemovedReceipts(cur, { chat, historyStats, chatCount, prevStat: resolvedPrevStat });
    if (capRes && capRes.stat) {
      cur = capRes.stat;
      changed = true;
    }
  }
  if (hasClosedQuestLeftovers(cur, { chat, historyStats, eventHooks })) {
    cur = sweepClosedQuests(cur, { chat, historyStats, chatCount, prevStat: resolvedPrevStat, eventHooks }).stat;
    changed = true;
  }
  const interludeAfterSweep = parseDirectorInterludeUntil(boardNode(cur)['导演状态']).until;
  const storyInterludeOpenedThisTick = interludeAfterSweep > prevInterludeBeforeSweep;
  if (boardNode(cur)['列表'] && needsQuestAcceptedRecord(cur)) {
    cur = recordAcceptedQuests(cur).stat;
    changed = true;
  }
  if (needsProvinceRegionRefine(cur, { geoData })) {
    const refRes = refineProvinceRegion(cur, { geoData });
    if (refRes && refRes.stat) {
      cur = refRes.stat;
      changed = true;
    }
  }
  if (hasMalformedDiaryContainer(cur)) {
    const normRes = normalizeDiaryContainer(cur);
    if (normRes && normRes.stat) {
      cur = normRes.stat;
      changed = true;
    }
  }
  if (hasNotesMaintenance(cur, { eventHooks })) {
    const notesRes = normalizeNotesContainer(cur, { eventHooks });
    if (notesRes && notesRes.stat) {
      cur = notesRes.stat;
      changed = true;
    }
  }
  if (hasLoreMaintenance(cur, { prevStat: resolvedPrevStat, chat, historyStats })) {
    const loreRes = maintainLoreNotes(cur, { prevStat: resolvedPrevStat, chat, historyStats });
    if (loreRes && loreRes.stat) {
      cur = loreRes.stat;
      changed = true;
    }
  }
  if (hasExpiredAftermath(cur)) {
    cur = sweepExpiredAftermath(cur).stat;
    changed = true;
  }
  const focusOpts = { floor, chatCount, chat, lastIsAssistant, rescanCleared };
  if (hasExpiredOnceFocus(cur, focusOpts)) {
    cur = clearExpiredOnceFocus(cur, focusOpts).stat;
    changed = true;
  }
  if (hasExpiredDirectorLeads(cur, { chatCount, chat, eventHooks })) {
    cur = sweepExpiredDirectorLeads(cur, { chatCount, chat, eventHooks }).stat;
    changed = true;
  }
  if (hasExpiredReceipts(cur, { chat, chatCount, lastIsAssistant })) {
    cur = sweepExpiredReceipts(cur, { chat, chatCount, lastIsAssistant }).stat;
    changed = true;
  }
  let clearedLegacyGenPrefs = false;
  if (hasMalformedGenPrefs(cur)) {
    const repairRes = repairMalformedGenPrefs(cur, { prevStat: resolvedPrevStat, chat, historyStats });
    if (repairRes && repairRes.changed) {
      cur = repairRes.stat;
      changed = true;
      if (repairRes.clearedLegacy) clearedLegacyGenPrefs = true;
    }
  }
  if (shouldSeedBoardGenPrefs(cur, { defaultGenPrefs, seedGenPrefs })) {
    const seedRes = setQuestGenPrefs(cur, defaultGenPrefs);
    if (seedRes && seedRes.stat) {
      cur = seedRes.stat;
      changed = true;
    }
  }
  const effCountForBond = effectiveChatCount(chat, chatCount);
  const bondPlan = computeBondMaintenance(cur, {
    prevStat: resolvedPrevStat,
    chatCount: effCountForBond,
    eventHooks,
    bondLockEnabled,
    skipBond50Wrap: storyInterludeOpenedThisTick,
  });
  if (bondPlan.changed) {
    const next = draft(cur);
    const nextBoard = ensureBoard(next);
    if (bondPlan.bondChanged) {
      if (bondPlan.nextBond) nextBoard['羁绊'] = bondPlan.nextBond;
      else delete nextBoard['羁绊'];
    }
    if (bondPlan.interludeAction) {
      applyBondInterludeAction(nextBoard, bondPlan.interludeAction, effCountForBond);
    }
    cur = next;
    changed = true;
  }
  if (!changed) return { skip: true };
  return {
    stat: cur,
    done: '已完成任务情报板后台维护',
    ...(clearedLegacyGenPrefs ? { clearedLegacyGenPrefs: true } : {}),
  };
}
