// 角色羁绊专属任务线（50 突破锁 × 100 终章篇）核心状态机、50 单向硬锁与维护兜底。
// 严格遵循原版 Zod 白名单约束：所有羁绊进度仅存于 /事件/任务情报板/羁绊，不写入 /关系列表/<角色名>/。

import { DATA } from './data.js';
import { LIFE_TIER_QUALITY_MAP, parseLifeTier } from '../shared/statusRules.js';

export { parseLifeTier };

export const BOND_LOCK_KEY = 'quest_helper_bond_lock_50_v1';
export const BOND_REWARD_ITEM_KEY = 'quest_helper_bond_reward_item_v1';
export const BOND_REWARD_SKILL_KEY = 'quest_helper_bond_reward_skill_v1';
export const BOND_MIN_AFFECTION_KEY = 'quest_helper_bond_min_aff_v1';
export const BOND_MIN_AFFECTION_DEFAULT = -100;
export const BOND_MIN_AFFECTION_MIN = -100;
export const BOND_MIN_AFFECTION_MAX = 100;
export const BOND_MIN_AFFECTION_STEP = 10;
export const BOND_SEARCH_AUTO_MIN_COUNT = 11;
export const BOND_VIEW_MODES = ['all', 'present', 'away'];
export const BOND_LOCK_THRESHOLD = 50;
export const BOND_HARD_JUMP_THRESHOLD = 65;
export const BOND_CONTRACT_JUMP_THRESHOLD = 70;
export const BOND_FINAL_THRESHOLD = 100;
export const BOND_UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const safeStr = (v) => (typeof v === 'string' ? v : (typeof v === 'number' && Number.isFinite(v) ? String(v) : ''));

function setOwnProp(target, key, value) {
  if (!target || typeof target !== 'object' || !key || BOND_UNSAFE_KEYS.has(key)) return;
  Object.defineProperty(target, key, {
    value,
    writable: true,
    enumerable: true,
    configurable: true,
  });
}

function parseFiniteNum(raw, fallback = null) {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (typeof raw === 'string') {
    const cleaned = raw.replace(/[,，\s]/g, '');
    if (!cleaned) return fallback;
    const n = Number(cleaned);
    if (Number.isFinite(n)) return n;
    const m = cleaned.match(/-?\d+(?:\.\d+)?/);
    if (m) {
      const p = Number(m[0]);
      if (Number.isFinite(p)) return p;
    }
  }
  return fallback;
}

/** 规范化全局 50 硬锁开关配置（默认开启）。 */
export function normalizeBondLockPref(raw) {
  if (raw === false || raw === 'off' || raw === 'false' || raw === '0' || raw === 0) return false;
  return true;
}

export function readBondLockEnabled(readStorage) {
  if (typeof readStorage !== 'function') return true;
  try {
    const raw = readStorage(BOND_LOCK_KEY);
    if (raw === '' || raw === null || raw === undefined) return true;
    return normalizeBondLockPref(raw);
  } catch {
    return true;
  }
}

export function writeBondLockEnabled(writeStorage, enabled) {
  const next = Boolean(enabled);
  if (typeof writeStorage === 'function') {
    try {
      writeStorage(BOND_LOCK_KEY, next ? 'on' : 'off');
    } catch {
      /* 忽略受限存储 */
    }
  }
  return next;
}

/** 规范化单条羁绊奖励开关（默认开启，仅显式关闭值返回 false）。 */
export function normalizeBondRewardPref(raw) {
  if (raw === false || raw === 'off' || raw === 'false' || raw === '0' || raw === 0) return false;
  return true;
}

/** 规范化羁绊奖励双开关配置（兼容 { item, skill } 与存档键 { 禁发物品, 禁发技能 }）。 */
export function normalizeBondRewardPrefs(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { item: true, skill: true };
  }
  const hasItem = Object.prototype.hasOwnProperty.call(raw, 'item');
  const hasSkill = Object.prototype.hasOwnProperty.call(raw, 'skill');
  const item = hasItem ? normalizeBondRewardPref(raw.item) : raw['禁发物品'] !== true;
  const skill = hasSkill ? normalizeBondRewardPref(raw.skill) : raw['禁发技能'] !== true;
  return { item, skill };
}

export function readBondRewardPrefs(readStorage) {
  if (typeof readStorage !== 'function') return { item: true, skill: true };
  try {
    const rawItem = readStorage(BOND_REWARD_ITEM_KEY);
    const rawSkill = readStorage(BOND_REWARD_SKILL_KEY);
    return {
      item: (rawItem === '' || rawItem === null || rawItem === undefined) ? true : normalizeBondRewardPref(rawItem),
      skill: (rawSkill === '' || rawSkill === null || rawSkill === undefined) ? true : normalizeBondRewardPref(rawSkill),
    };
  } catch {
    return { item: true, skill: true };
  }
}

export function writeBondRewardPrefs(writeStorage, nextPrefs) {
  const norm = normalizeBondRewardPrefs(nextPrefs);
  if (typeof writeStorage === 'function') {
    try {
      writeStorage(BOND_REWARD_ITEM_KEY, norm.item ? 'on' : 'off');
      writeStorage(BOND_REWARD_SKILL_KEY, norm.skill ? 'on' : 'off');
    } catch {
      /* 忽略受限存储 */
    }
  }
  return norm;
}

/** 根据羁绊奖励双开关状态生成胶囊摘要文案。 */
export function bondRewardStatusLabel(prefs) {
  const norm = normalizeBondRewardPrefs(prefs);
  if (norm.item && norm.skill) return '奖励：全开';
  if (norm.item && !norm.skill) return '奖励：仅物品';
  if (!norm.item && norm.skill) return '奖励：仅技能';
  return '奖励：纯剧情';
}

/** 规范化羁绊页离场角色好感度门槛（范围 -100 ~ 100，默认 -100 全显示）。 */
export function normalizeBondMinAffection(raw) {
  if (raw === '' || raw === null || raw === undefined || typeof raw === 'boolean') {
    return BOND_MIN_AFFECTION_DEFAULT;
  }
  let n = NaN;
  if (typeof raw === 'number') {
    n = raw;
  } else if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return BOND_MIN_AFFECTION_DEFAULT;
    n = Number(trimmed);
  }
  if (!Number.isFinite(n)) return BOND_MIN_AFFECTION_DEFAULT;
  return Math.max(BOND_MIN_AFFECTION_MIN, Math.min(BOND_MIN_AFFECTION_MAX, Math.round(n)));
}

export function readBondMinAffection(readStorage) {
  if (typeof readStorage !== 'function') return BOND_MIN_AFFECTION_DEFAULT;
  try {
    const raw = readStorage(BOND_MIN_AFFECTION_KEY);
    if (raw === '' || raw === null || raw === undefined) return BOND_MIN_AFFECTION_DEFAULT;
    return normalizeBondMinAffection(raw);
  } catch {
    return BOND_MIN_AFFECTION_DEFAULT;
  }
}

export function writeBondMinAffection(writeStorage, value) {
  const next = normalizeBondMinAffection(value);
  if (typeof writeStorage === 'function') {
    try {
      writeStorage(BOND_MIN_AFFECTION_KEY, String(next));
    } catch {
      /* 忽略受限存储 */
    }
  }
  return next;
}

export function normalizeBondViewMode(raw) {
  return raw === 'present' || raw === 'away' ? raw : 'all';
}

/** 判断离场角色是否豁免好感度门槛过滤（进行中、已预约、外部活跃事件链接管一律豁免）。 */
export function isBondThresholdExempt(charItem) {
  if (!charItem || typeof charItem !== 'object') return false;
  return charItem.stage === 'active' || charItem.stage === 'pending' || charItem.stage === 'hook_managed';
}

/**
 * 羁绊页三视图（全部 / 在场 / 离场）+ 离场好感门槛（好感度 >= X）+ 搜索穿透筛选。
 * 口径保证：在场角色始终豁免好感门槛；三视图人数恒满足 all === present + away；
 * 全部与离场视图共用同一份 awayHidden 抽屉名单。
 */
export function filterBondCharacters(
  characters,
  { viewMode = 'all', minAffection = BOND_MIN_AFFECTION_DEFAULT, query = '' } = {},
) {
  const list = Array.isArray(characters) ? characters : [];
  const mode = normalizeBondViewMode(viewMode);
  const minAff = normalizeBondMinAffection(minAffection);
  const q = safeStr(query).trim();
  const qLower = q.toLowerCase();

  const presentAll = [];
  const awayVisible = [];
  const awayHidden = [];

  for (const c of list) {
    if (!c || typeof c !== 'object') continue;
    if (c.present) {
      presentAll.push(c);
    } else if (isBondThresholdExempt(c) || c.affection >= minAff) {
      awayVisible.push(c);
    } else {
      awayHidden.push(c);
    }
  }

  const belowThresholdNames = new Set(awayHidden.map((c) => c.name));
  const counts = {
    all: presentAll.length + awayVisible.length,
    present: presentAll.length,
    away: awayVisible.length,
    hidden: awayHidden.length,
    total: presentAll.length + awayVisible.length + awayHidden.length,
  };

  const matchesQuery = (c) => {
    if (!qLower) return true;
    return (
      safeStr(c.name).toLowerCase().includes(qLower)
      || safeStr(c.relation).toLowerCase().includes(qLower)
      || safeStr(c.identity).toLowerCase().includes(qLower)
      || safeStr(c.stageLabel).toLowerCase().includes(qLower)
    );
  };

  let presentList;
  let awayList;
  let hiddenList;
  if (!qLower) {
    presentList = mode === 'away' ? [] : presentAll;
    awayList = mode === 'present' ? [] : awayVisible;
    hiddenList = mode === 'present' ? [] : awayHidden;
  } else {
    presentList = mode === 'away' ? [] : presentAll.filter(matchesQuery);
    awayList = mode === 'present' ? [] : list.filter((c) => c && !c.present && matchesQuery(c));
    hiddenList = [];
  }

  const visibleChars = mode === 'present'
    ? presentList
    : (mode === 'away' ? awayList : [...presentList, ...awayList]);

  return {
    viewMode: mode,
    minAffection: minAff,
    query: q,
    isSearching: Boolean(qLower),
    counts,
    presentList,
    awayList,
    hiddenList,
    visibleChars,
    belowThresholdNames,
  };
}

export function uniqueCleanNames(rawList) {
  if (!Array.isArray(rawList)) return [];
  const out = [];
  const seen = new Set();
  for (const item of rawList) {
    const name = safeStr(item).trim();
    if (!name || BOND_UNSAFE_KEYS.has(name) || seen.has(name)) continue;
    seen.add(name);
    out.push(name);
  }
  return out;
}

export function qualityCapForLifeTier(tier) {
  const t = parseLifeTier(tier);
  return LIFE_TIER_QUALITY_MAP[t] || '稀有';
}

function normalizeBondTier(raw) {
  if (raw === 100 || raw === '100' || /100|终章|归宿/.test(safeStr(raw))) return 100;
  if (raw === 50 || raw === '50' || /50|破冰|溯心/.test(safeStr(raw))) return 50;
  return 0;
}

function normalizeBondHookTier(raw) {
  const s = safeStr(raw).trim().toLowerCase();
  if (!s) return '';
  if (s === 'all' || s === 'both' || s === '全部') return 'all';
  if (s === '100' || raw === 100) return 100;
  if (s === '50' || raw === 50) return 50;
  return '';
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

/**
 * 解析 qa_event_hooks（含 board.事件链配置 回退）中的角色羁绊联动配置。
 * 支持：bond.character / bond.tier (50 | 100 | 'all') / bond.bypass50Lock / bond.unlock50OnDone / bond.done。
 */
export function parseBondEventHooks(eventHooks, board = null) {
  const rawHooks = parseHookMap(eventHooks) || parseHookMap(obj(board)['事件链配置']);
  const activeTakeoverByChar = new Map();
  const bypass50Set = new Set();
  const activeUnlockTrackMap = new Map();
  const explicitUnlockDoneChars = new Set();
  const seenHookStates = new Map();
  const hasHooksMap = Boolean(rawHooks);

  if (!rawHooks) {
    return {
      hasHooksMap,
      activeTakeoverByChar,
      bypass50Set,
      activeUnlockTrackMap,
      explicitUnlockDoneChars,
      seenHookStates,
    };
  }

  for (const [rawId, cfg] of Object.entries(rawHooks)) {
    const hookId = safeStr(rawId).trim();
    if (!hookId || BOND_UNSAFE_KEYS.has(hookId)) continue;
    if (!cfg || typeof cfg !== 'object' || Array.isArray(cfg)) continue;
    const bond = cfg.bond;
    if (!bond || typeof bond !== 'object' || Array.isArray(bond)) continue;
    const character = safeStr(bond.character ?? bond['角色']).trim();
    if (!character || BOND_UNSAFE_KEYS.has(character)) continue;
    const active = cfg.active === true;
    const tier = normalizeBondHookTier(bond.tier ?? bond['档位']);
    const bypass50Lock = bond.bypass50Lock === true;
    const unlock50OnDone = bond.unlock50OnDone === true;
    const doneFlag = bond.done === true || cfg.done === true;
    const title = safeStr(cfg.title).replace(/[\r\n]+/g, ' ').trim().slice(0, 60).trim() || hookId;

    seenHookStates.set(hookId, { hookId, character, active, tier, bypass50Lock, unlock50OnDone, doneFlag, title });

    if (active) {
      if (bypass50Lock) bypass50Set.add(character);
      if (tier) {
        const list = activeTakeoverByChar.get(character) || [];
        list.push({ hookId, title, tier, bypass50Lock, unlock50OnDone });
        activeTakeoverByChar.set(character, list);
      }
      if (unlock50OnDone) {
        activeUnlockTrackMap.set(hookId, character);
      }
    } else if (unlock50OnDone && doneFlag) {
      explicitUnlockDoneChars.add(character);
    }
  }

  return {
    hasHooksMap,
    activeTakeoverByChar,
    bypass50Set,
    activeUnlockTrackMap,
    explicitUnlockDoneChars,
    seenHookStates,
  };
}

/** 判断角色某档位是否被外部活跃 qa_event_hooks.bond 接管。 */
export function getHookTakeoverForTier(hookInfo, character, tier) {
  if (!hookInfo || !hookInfo.activeTakeoverByChar) return null;
  const list = hookInfo.activeTakeoverByChar.get(character);
  if (!Array.isArray(list) || !list.length) return null;
  return list.find((h) => h.tier === 'all' || h.tier === tier) || null;
}

/** 安全读取原版 /关系列表，提取前端与状态机所需的只读角色字段。 */
export function readRelationsList(stat) {
  const root = obj(obj(stat)['关系列表']);
  const out = [];
  for (const [rawName, rawChar] of Object.entries(root)) {
    const name = safeStr(rawName).trim();
    if (!name || BOND_UNSAFE_KEYS.has(name)) continue;
    if (!rawChar || typeof rawChar !== 'object' || Array.isArray(rawChar)) continue;
    const aff = parseFiniteNum(rawChar['好感度'], 0);
    const present = rawChar['在场'] === true;
    const contracted = rawChar['命定契约'] === true;
    const relation = safeStr(rawChar['关系']).trim();
    const identity = safeStr(rawChar['职业'] ?? rawChar['身份']).trim();
    const lifeTier = parseLifeTier(rawChar['生命层级'] || rawChar['位阶']);
    const personality = safeStr(rawChar['性格']).trim();
    const background = safeStr(rawChar['背景故事']).trim();
    out.push({
      name,
      affection: aff,
      present,
      contracted,
      relation,
      identity,
      lifeTier,
      qualityCap: qualityCapForLifeTier(lifeTier),
      personality,
      background,
    });
  }
  return out;
}

export function readBondNode(stat) {
  const board = obj(obj(stat)['事件'])['任务情报板'];
  if (!board || typeof board !== 'object' || Array.isArray(board)) return {};
  const raw = board['羁绊'];
  return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
}

export function parseActiveBondTask(rawActive) {
  if (!rawActive || typeof rawActive !== 'object' || Array.isArray(rawActive)) return null;
  const character = safeStr(rawActive['角色'] ?? rawActive.character).trim();
  if (!character || BOND_UNSAFE_KEYS.has(character)) return null;
  const tier = normalizeBondTier(rawActive['档位'] ?? rawActive.tier);
  if (!tier) return null;
  const rawType = safeStr(rawActive['类型'] ?? rawActive.type).trim();
  const type = tier === 100 ? '终章' : (rawType === '溯心' ? '溯心' : '破冰');
  const title = safeStr(rawActive['标题'] ?? rawActive.title).trim();
  const stage = safeStr(rawActive['阶段'] ?? rawActive.stage).trim();
  const summary = safeStr(rawActive['摘要'] ?? rawActive.summary).trim();
  const guide = safeStr(rawActive['引导'] ?? rawActive.guide).trim();
  const updatedDay = safeStr(rawActive['更新日'] ?? rawActive.updatedDay).trim();
  const startMsgCount = parseFiniteNum(rawActive['开启消息数'] ?? rawActive.startMsgCount, null);
  return {
    character,
    tier,
    type,
    title: title || (tier === 100 ? `${character} · 终章篇` : (type === '溯心' ? `${character} · 溯心补完篇` : `${character} · 破冰篇`)),
    stage: stage || '启幕',
    summary,
    guide,
    updatedDay,
    startMsgCount: startMsgCount !== null ? Math.floor(startMsgCount) : null,
  };
}

export function parsePendingBondStart(rawPending) {
  if (!rawPending || typeof rawPending !== 'object' || Array.isArray(rawPending)) return null;
  const character = safeStr(rawPending['角色'] ?? rawPending.character).trim();
  if (!character || BOND_UNSAFE_KEYS.has(character)) return null;
  const tier = normalizeBondTier(rawPending['档位'] ?? rawPending.tier);
  if (!tier) return null;
  const rawType = safeStr(rawPending['类型'] ?? rawPending.type).trim();
  const type = tier === 100 ? '终章' : (rawType === '溯心' ? '溯心' : '破冰');
  const msgCount = parseFiniteNum(rawPending['消息数'] ?? rawPending.msgCount, null);
  return {
    character,
    tier,
    type,
    msgCount: msgCount !== null ? Math.floor(msgCount) : null,
  };
}

/** 构造玩家在羁绊页发起谈话时的自然输入框草稿。 */
export function buildBondTalkDraft(character, tier, type = '破冰') {
  const name = safeStr(character).trim();
  if (!name) return '';
  if (tier === 100) {
    return `我找了个清净的空档叫住${name}，想和对方认真聊聊彼此接下来的打算。`;
  }
  if (type === '溯心') {
    return `我趁着闲暇找到${name}，想抛开此前的种种顺势而为，认真听听对方心底真正的想法。`;
  }
  return `我趁着休整的空档走到${name}身边搭话，问对方最近是不是有什么藏在心里的事。`;
}

/** 汇总供前端「羁绊页」渲染的完整只读视图状态。 */
export function readBondState(stat, { eventHooks = null, bondLockEnabled = true, bondRewardPrefs = null, diaryEntries = [] } = {}) {
  const board = obj(obj(stat)['事件'])['任务情报板'];
  const rawBond = readBondNode(stat);
  const unlocked50 = uniqueCleanNames(rawBond['解锁50']);
  const skipped50 = uniqueCleanNames(rawBond['跳级50']);
  const done100 = uniqueCleanNames(rawBond['结案100']);
  const departed = uniqueCleanNames(rawBond['已退场']);
  const departedSet = new Set(departed);
  const disabled = uniqueCleanNames(rawBond['已关闭']).filter((n) => !departedSet.has(n));

  const unlocked50Set = new Set(unlocked50);
  const skipped50Set = new Set(skipped50);
  const done100Set = new Set(done100);
  const disabledSet = new Set(disabled);

  const rawActive = parseActiveBondTask(rawBond['进行中']);
  const rawPendingStart = parsePendingBondStart(rawBond['待开启']);
  const active = rawActive && !departedSet.has(rawActive.character) && !disabledSet.has(rawActive.character)
    ? rawActive
    : null;
  const pendingStart = rawPendingStart && !departedSet.has(rawPendingStart.character) && !disabledSet.has(rawPendingStart.character)
    ? rawPendingStart
    : null;
  const hookInfo = parseBondEventHooks(eventHooks, board);

  // 为每个角色索引最新一条带「角色附记」的冒险日记
  const latestNoteByChar = new Map();
  if (Array.isArray(diaryEntries)) {
    for (let i = 0; i < diaryEntries.length; i += 1) {
      const d = diaryEntries[i];
      if (!d || !d.bondNote || !d.bondNote.character) continue;
      latestNoteByChar.set(d.bondNote.character, {
        diaryIndex: typeof d.index === 'number' ? d.index : i,
        diaryTitle: d.displayTitle || d.title || '',
        date: d.date || '',
        ...d.bondNote,
      });
    }
  }

  const relations = readRelationsList(stat);
  const relationNames = new Set(relations.map((r) => r.name));

  // 合并仅在已关闭名单里但当前不在关系列表的角色（支持恢复展示）
  const characters = [];
  for (const rel of relations) {
    const { name, affection, present, contracted, relation, identity, lifeTier, qualityCap } = rel;
    const isDeparted = departedSet.has(name);
    const isDisabled = !isDeparted && disabledSet.has(name);
    const isUnlocked50 = unlocked50Set.has(name);
    const isSkipped50 = !isUnlocked50 && skipped50Set.has(name);
    const isDone100 = done100Set.has(name);
    const isActive = !!(active && active.character === name);
    const isPending = !!(pendingStart && pendingStart.character === name);
    const hook50 = getHookTakeoverForTier(hookInfo, name, 50);
    const hook100 = getHookTakeoverForTier(hookInfo, name, 100);
    const bypass50 = hookInfo.bypass50Set.has(name);

    const has50Done = isUnlocked50 || isDone100;
    const isLock50Effective = Boolean(
      bondLockEnabled
      && !isDeparted
      && !isDisabled
      && !has50Done
      && !isSkipped50
      && !bypass50
      && affection >= BOND_LOCK_THRESHOLD
      && affection < BOND_FINAL_THRESHOLD,
    );

    let stage = 'growing';
    let stageLabel = '升温中';
    let primaryAction = null;
    let secondaryAction = null;

    if (isDeparted) {
      stage = 'departed';
      stageLabel = '已退场';
    } else if (isDisabled) {
      stage = 'disabled';
      stageLabel = '已关闭角色线';
    } else if (isActive) {
      stage = 'active';
      stageLabel = active.tier === 100
        ? '100 终章进行中'
        : (active.type === '溯心' ? '50 溯心进行中' : '50 破冰进行中');
    } else if (isPending) {
      stage = 'pending';
      stageLabel = pendingStart.tier === 100
        ? '已预约 100 终章'
        : (pendingStart.type === '溯心' ? '已预约 50 溯心' : '已预约 50 破冰');
    } else if (isDone100) {
      stage = 'done_100';
      stageLabel = '终章已定格';
    } else if (affection >= BOND_FINAL_THRESHOLD) {
      if (hook100) {
        stage = 'hook_managed';
        stageLabel = `由事件链「${hook100.title}」接管`;
      } else {
        stage = 'ready_100';
        stageLabel = '100 终章待开启';
        primaryAction = { tier: 100, type: '终章', label: '发起 100 终章篇' };
        // 直冲 100 尚未开启 100 线前，角落保留可选 50 溯心补完篇入口
        if (!isUnlocked50 && !hook50) {
          secondaryAction = { tier: 50, type: '溯心', label: '先补演 50 溯心篇' };
        }
      }
    } else if (affection >= BOND_LOCK_THRESHOLD && !isUnlocked50) {
      if (hook50) {
        stage = 'hook_managed';
        stageLabel = `由事件链「${hook50.title}」接管`;
      } else if (isSkipped50) {
        stage = 'skipped_50';
        stageLabel = '已越 50 · 可选溯心篇';
        primaryAction = { tier: 50, type: '溯心', label: '发起 50 溯心补完篇' };
      } else {
        stage = 'locked_50';
        stageLabel = isLock50Effective ? '50 瓶颈锁定' : '50 破冰待开启';
        primaryAction = { tier: 50, type: '破冰', label: '发起 50 破冰篇' };
      }
    } else if (isUnlocked50) {
      stage = 'unlocked_50';
      stageLabel = '已破冰 · 迈向 100';
    } else {
      stage = 'growing';
      stageLabel = affection < 0 ? '关系疏离' : '升温中';
    }

    // 排序权重：进行中 > 已预约 > 100就绪 > 50待开 > 50跳级可选 > 外部接管 > 已破冰 > 终章已定格 > 升温中 > 已关闭
    const orderMap = {
      active: 0,
      pending: 1,
      ready_100: 2,
      locked_50: 3,
      skipped_50: 4,
      hook_managed: 5,
      unlocked_50: 6,
      done_100: 7,
      growing: 8,
      departed: 9,
      disabled: 10,
    };

    characters.push({
      name,
      affection,
      present,
      inRelations: true,
      contracted,
      relation,
      identity,
      lifeTier,
      qualityCap,
      isDeparted,
      isDisabled,
      isUnlocked50: has50Done,
      isSkipped50,
      isDone100,
      isLock50Effective,
      bypass50,
      hook50,
      hook100,
      stage,
      stageLabel,
      primaryAction,
      secondaryAction,
      latestBondNote: latestNoteByChar.get(name) || null,
      sortOrder: orderMap[stage] ?? 9,
    });
  }

  characters.sort((a, b) => {
    if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
    if (a.present !== b.present) return a.present ? -1 : 1;
    if (a.affection !== b.affection) return b.affection - a.affection;
    return a.name.localeCompare(b.name, 'zh-CN');
  });

  const departedMissing = departed.filter((name) => !relationNames.has(name));
  const disabledMissing = disabled.filter((name) => !relationNames.has(name));
  const activeCharacters = characters.filter((c) => !c.isDisabled && !c.isDeparted);
  const departedCharacters = [
    ...characters.filter((c) => c.isDeparted),
    ...departedMissing.map((name) => {
      const isUnlocked50 = unlocked50Set.has(name);
      const isDone100 = done100Set.has(name);
      return {
        name,
        affection: 0,
        present: false,
        inRelations: false,
        contracted: false,
        relation: '',
        identity: '',
        lifeTier: 0,
        qualityCap: '稀有',
        isDeparted: true,
        isDisabled: false,
        isUnlocked50: isUnlocked50 || isDone100,
        isSkipped50: !isUnlocked50 && skipped50Set.has(name),
        isDone100,
        isLock50Effective: false,
        bypass50: false,
        hook50: null,
        hook100: null,
        stage: 'departed',
        stageLabel: '已退场',
        primaryAction: null,
        secondaryAction: null,
        latestBondNote: latestNoteByChar.get(name) || null,
        sortOrder: 9,
      };
    }),
  ];
  const disabledCharacters = [
    ...characters.filter((c) => c.isDisabled),
    ...disabledMissing.map((name) => ({
      name,
      affection: 0,
      present: false,
      inRelations: false,
      contracted: false,
      relation: '',
      identity: '',
      lifeTier: 0,
      qualityCap: '稀有',
      isDeparted: false,
      isDisabled: true,
      isUnlocked50: false,
      isSkipped50: false,
      isDone100: false,
      isLock50Effective: false,
      bypass50: false,
      hook50: null,
      hook100: null,
      stage: 'disabled',
      stageLabel: '已关闭角色线',
      primaryAction: null,
      secondaryAction: null,
      latestBondNote: latestNoteByChar.get(name) || null,
      sortOrder: 10,
    })),
  ];

  const actionableCount = activeCharacters.filter(
    (c) => c.stage === 'active' || c.stage === 'pending' || c.stage === 'ready_100' || c.stage === 'locked_50',
  ).length;

  const rewardPrefs = bondRewardPrefs && typeof bondRewardPrefs === 'object'
    ? normalizeBondRewardPrefs(bondRewardPrefs)
    : { item: rawBond['禁发物品'] !== true, skill: rawBond['禁发技能'] !== true };

  return {
    lockEnabled: Boolean(bondLockEnabled),
    rewardPrefs,
    unlocked50,
    skipped50,
    done100,
    departed,
    disabled,
    active,
    pendingStart,
    characters: activeCharacters,
    departedCharacters,
    disabledCharacters,
    allCharacters: characters,
    actionableCount,
    hasAnyTrackable: activeCharacters.length > 0 || departedCharacters.length > 0 || disabledCharacters.length > 0,
  };
}

// 第一层 50 单向硬锁：Mvu.events.COMMAND_PARSED 同步命令过滤与原地封顶

function trimCommandLiteral(value) {
  return safeStr(value).replace(/^[\\"'` ]*(.*?)[\\"'` ]*$/, '$1');
}

/** 将 MVU 命令中的路径字符串（JSON Pointer `/关系列表/艾拉/好感度`、JSON Patch `["关系列表"]["艾拉"]["好感度"]` 或点分形式）拆分为路径段。 */
export function parseMvuPathSegments(rawPath) {
  const s = trimCommandLiteral(rawPath);
  if (!s) return [];
  if (s.startsWith('/')) {
    const segs = s
      .slice(1)
      .split('/')
      .map((seg) => seg.replace(/~1/g, '/').replace(/~0/g, '~'))
      .filter((seg) => seg.length > 0);
    return segs[0] === 'stat_data' ? segs.slice(1) : segs;
  }
  const segs = [];
  const tokenRe = /\[(?:"((?:\\.|[^"\\])*)"|'((?:\\.|[^'\\])*)'|([^\]]+))\]|([^.[\]]+)/g;
  let m;
  while ((m = tokenRe.exec(s)) !== null) {
    let seg = '';
    if (m[1] !== undefined) seg = m[1].replace(/\\(["\\])/g, '$1');
    else if (m[2] !== undefined) seg = m[2].replace(/\\(['\\])/g, '$1');
    else if (m[3] !== undefined) seg = trimCommandLiteral(m[3]);
    else if (m[4] !== undefined) seg = trimCommandLiteral(m[4]);
    if (seg) segs.push(seg);
  }
  return segs[0] === 'stat_data' ? segs.slice(1) : segs;
}

function parseJsonSafe(raw) {
  if (typeof raw !== 'string') return raw;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  try {
    return JSON.parse(trimmed);
  } catch {
    const n = Number(trimmed);
    if (Number.isFinite(n)) return n;
    if (trimmed === 'true') return true;
    if (trimmed === 'false') return false;
    return undefined;
  }
}

function extractCommandInfo(cmd) {
  if (!cmd || typeof cmd !== 'object') return null;
  const type = safeStr(cmd.type).trim().toLowerCase();
  const args = Array.isArray(cmd.args) ? cmd.args : [];
  if (!type || !args.length) return null;
  if (type === 'set' || type === 'replace') {
    const segs = parseMvuPathSegments(args[0]);
    // 兼容 MVU 三参 _.set(path, oldVal, newVal)
    const valueIdx = type === 'set' && args.length >= 3 ? 2 : 1;
    return { type: 'set', segs, valueIdx, rawVal: args[valueIdx] };
  }
  if (type === 'add') {
    const segs = parseMvuPathSegments(args[0]);
    return { type: 'add', segs, valueIdx: 1, rawVal: args[1] };
  }
  if (type === 'insert') {
    const parent = parseMvuPathSegments(args[0]);
    if (args.length === 2) {
      return { type: 'merge_or_append', segs: parent, valueIdx: 1, rawVal: args[1] };
    }
    const key = trimCommandLiteral(args[1]);
    return { type: 'insert_key', segs: [...parent, key], key, valueIdx: 2, rawVal: args[2] };
  }
  return null;
}

function isWholeCharObjectOp(type) {
  return type === 'merge_or_append' || type === 'set' || type === 'insert_key';
}

/**
 * 第一层 50 单向硬锁（供 Mvu.events.COMMAND_PARSED 同步调用）。
 * - 只锁上限（50），完全放行下降；
 * - 放行已解锁50 / 跳级50 / 结案100 / 已关闭 / qa_event_hooks.bond.bypass50Lock；
 * - 放行本轮同步写入 解锁50 / 已关闭 / 结案100 的破冰同轮升温；
 * - 放行本轮刚缔结命定契约且直冲 >= 70（莉莉丝核心）或单轮外力暴涨至 >= 65；
 * - 对卡在 50 瓶颈的常规增长（51~64）：原地改写命令封顶至 50（若原本已 50 则直接移除，防日志闪跳）。
 * @returns {{ modified: boolean, blockedChars: string[] }}
 */
export function filterBondAffectionCommands(variables, commands, { bondLockEnabled = true, eventHooks = null } = {}) {
  if (!bondLockEnabled || !Array.isArray(commands) || commands.length === 0) {
    return { modified: false, blockedChars: [] };
  }
  const stat = obj(variables?.stat_data ?? variables);
  const relMap = obj(stat['关系列表']);
  const board = obj(obj(stat)['事件'])['任务情报板'];
  const rawBond = readBondNode(stat);
  const hookInfo = parseBondEventHooks(eventHooks, board);

  const exemptSet = new Set([
    ...uniqueCleanNames(rawBond['解锁50']),
    ...uniqueCleanNames(rawBond['跳级50']),
    ...uniqueCleanNames(rawBond['结案100']),
    ...uniqueCleanNames(rawBond['已关闭']),
    ...uniqueCleanNames(rawBond['已退场']),
    ...hookInfo.bypass50Set,
  ]);

  // 预扫描本批命令：识别同轮刚缔结命定契约、或同轮刚写入 解锁50/结案100/已关闭 的角色
  const contractedInBatch = new Set();
  const unlockedInBatch = new Set();
  for (const cmd of commands) {
    const info = extractCommandInfo(cmd);
    if (!info) continue;
    const { type, segs, rawVal } = info;
    if (segs.length === 3 && segs[0] === '关系列表' && segs[2] === '命定契约') {
      const val = parseJsonSafe(rawVal);
      if (val === true) contractedInBatch.add(segs[1]);
    } else if (segs.length === 2 && segs[0] === '关系列表' && isWholeCharObjectOp(type)) {
      const val = parseJsonSafe(rawVal);
      if (val && typeof val === 'object' && val['命定契约'] === true) {
        contractedInBatch.add(segs[1]);
      }
    } else if (
      segs.length >= 3
      && segs[0] === '事件'
      && segs[1] === '任务情报板'
      && segs[2] === '羁绊'
    ) {
      const field = segs[3] || '';
      const val = parseJsonSafe(rawVal);
      if (field === '解锁50' || field === '结案100' || field === '已关闭' || field === '已退场') {
        if (typeof val === 'string' && val.trim()) {
          unlockedInBatch.add(val.trim());
        } else if (Array.isArray(val)) {
          val.forEach((n) => { const s = safeStr(n).trim(); if (s) unlockedInBatch.add(s); });
        } else if (val === undefined) {
          const literal = trimCommandLiteral(rawVal);
          if (literal && !literal.startsWith('{') && !literal.startsWith('[')) {
            unlockedInBatch.add(literal);
          }
        }
      } else if (!field && val && typeof val === 'object' && !Array.isArray(val)) {
        for (const k of ['解锁50', '结案100', '已关闭', '已退场']) {
          if (Array.isArray(val[k])) {
            val[k].forEach((n) => { const s = safeStr(n).trim(); if (s) unlockedInBatch.add(s); });
          }
        }
      }
    }
  }

  // 记录每位角色在本轮命令序列中的实时模拟好感（同时保留本轮初值）
  const initialAff = new Map();
  const runningAff = new Map();
  const getInitial = (name) => {
    if (!initialAff.has(name)) {
      const cur = parseFiniteNum(obj(relMap[name])['好感度'], 0);
      initialAff.set(name, cur);
      runningAff.set(name, cur);
    }
    return initialAff.get(name);
  };

  // 先预判每个角色本批命令执行完毕后的净目标值，判断是否构成外力跃迁（>=65 或契约直冲 >=70）
  const projectedAff = new Map();
  for (const cmd of commands) {
    const info = extractCommandInfo(cmd);
    if (!info) continue;
    const { type, segs, rawVal } = info;
    if (segs.length === 3 && segs[0] === '关系列表' && segs[2] === '好感度') {
      const charName = segs[1];
      const base = projectedAff.has(charName) ? projectedAff.get(charName) : getInitial(charName);
      const val = parseFiniteNum(parseJsonSafe(rawVal), null);
      if (val === null) continue;
      const nextVal = type === 'add' ? base + val : val;
      projectedAff.set(charName, nextVal);
    } else if (segs.length === 2 && segs[0] === '关系列表' && isWholeCharObjectOp(type)) {
      const valObj = parseJsonSafe(rawVal);
      if (valObj && typeof valObj === 'object' && !Array.isArray(valObj) && Object.prototype.hasOwnProperty.call(valObj, '好感度')) {
        const num = parseFiniteNum(valObj['好感度'], null);
        if (num !== null) projectedAff.set(segs[1], num);
      }
    }
  }

  const isCharExempt = (charName) => {
    if (!charName || BOND_UNSAFE_KEYS.has(charName)) return true;
    if (exemptSet.has(charName) || unlockedInBatch.has(charName)) return true;
    const initVal = getInitial(charName);
    if (initVal > BOND_LOCK_THRESHOLD) return true; // 老存档/原本已超过 50
    const targetVal = projectedAff.has(charName) ? projectedAff.get(charName) : initVal;
    if (targetVal <= BOND_LOCK_THRESHOLD) return true; // 整批净结果未超 50（如先加后减），不误截中间项
    if (targetVal >= BOND_HARD_JUMP_THRESHOLD) return true; // 外力暴涨 >= 65 或直冲 100
    if (contractedInBatch.has(charName) && targetVal >= BOND_CONTRACT_JUMP_THRESHOLD) return true; // 莉莉丝契约直冲 >= 70
    return false;
  };

  let modified = false;
  const blockedCharsSet = new Set();
  const nextCommands = [];

  for (const cmd of commands) {
    const info = extractCommandInfo(cmd);
    if (!info) {
      nextCommands.push(cmd);
      continue;
    }
    const { type, segs, valueIdx, rawVal } = info;

    // 情况 1：直接操作 /关系列表/<角色名>/好感度
    if (segs.length === 3 && segs[0] === '关系列表' && segs[2] === '好感度') {
      const charName = segs[1];
      const curVal = runningAff.has(charName) ? runningAff.get(charName) : getInitial(charName);
      const numVal = parseFiniteNum(parseJsonSafe(rawVal), null);
      if (numVal === null || isCharExempt(charName)) {
        if (numVal !== null) {
          runningAff.set(charName, type === 'add' ? curVal + numVal : numVal);
        }
        nextCommands.push(cmd);
        continue;
      }
      const nextVal = type === 'add' ? curVal + numVal : numVal;
      // 单向只锁上限：下降或 <= 50 一律放行
      if (nextVal <= BOND_LOCK_THRESHOLD || nextVal < curVal) {
        runningAff.set(charName, nextVal);
        nextCommands.push(cmd);
        continue;
      }
      // 触发 50 硬锁拦截
      blockedCharsSet.add(charName);
      modified = true;
      if (curVal >= BOND_LOCK_THRESHOLD) {
        // 已停在 50，直接丢弃该条溢出命令，避免原版日志出现 50 -> 55 -> 50 闪跳
        runningAff.set(charName, BOND_LOCK_THRESHOLD);
        continue;
      }
      // 原本 < 50（如 47 + 6），原地改写为刚好封顶 50
      const deltaToCap = BOND_LOCK_THRESHOLD - curVal;
      cmd.args[valueIdx] = type === 'add' ? String(deltaToCap) : String(BOND_LOCK_THRESHOLD);
      runningAff.set(charName, BOND_LOCK_THRESHOLD);
      nextCommands.push(cmd);
      continue;
    }

    // 情况 2：对 /关系列表/<角色名> 写入或合并对象且携带 好感度
    if (segs.length === 2 && segs[0] === '关系列表' && isWholeCharObjectOp(type)) {
      const charName = segs[1];
      const valObj = parseJsonSafe(rawVal);
      if (
        valObj
        && typeof valObj === 'object'
        && !Array.isArray(valObj)
        && Object.prototype.hasOwnProperty.call(valObj, '好感度')
        && !isCharExempt(charName)
      ) {
        const curVal = runningAff.has(charName) ? runningAff.get(charName) : getInitial(charName);
        const numVal = parseFiniteNum(valObj['好感度'], null);
        if (numVal !== null && numVal > BOND_LOCK_THRESHOLD && numVal >= curVal) {
          const cloneObj = { ...valObj, 好感度: BOND_LOCK_THRESHOLD };
          cmd.args[valueIdx] = JSON.stringify(cloneObj);
          runningAff.set(charName, BOND_LOCK_THRESHOLD);
          blockedCharsSet.add(charName);
          modified = true;
        } else if (numVal !== null) {
          runningAff.set(charName, numVal);
        }
      }
      nextCommands.push(cmd);
      continue;
    }

    nextCommands.push(cmd);
  }

  if (modified) {
    commands.splice(0, commands.length, ...nextCommands);
  }
  return { modified, blockedChars: Array.from(blockedCharsSet) };
}

/**
 * 第二层 50 单向硬锁兜底（供 Mvu.events.VARIABLE_UPDATE_ENDED 回调使用）。
 * 仅在 AI 刚执行完 <UpdateVariable> 且存在绕过第一层的 51~64 好感溢出时原地钳回 50（不干扰外力/契约/手改）。
 * @returns {{ clamped: boolean, clampedChars: string[] }}
 */
export function enforceBond50OnMvuEnded(stat, prevStat = null, { bondLockEnabled = true, eventHooks = null } = {}) {
  if (!bondLockEnabled || !stat || typeof stat !== 'object') {
    return { clamped: false, clampedChars: [] };
  }
  const relMap = stat['关系列表'];
  if (!relMap || typeof relMap !== 'object' || Array.isArray(relMap)) {
    return { clamped: false, clampedChars: [] };
  }
  const prevRelMap = obj(obj(prevStat)['关系列表']);
  const board = obj(obj(stat)['事件'])['任务情报板'];
  const rawBond = readBondNode(stat);
  const hookInfo = parseBondEventHooks(eventHooks, board);

  const exemptSet = new Set([
    ...uniqueCleanNames(rawBond['解锁50']),
    ...uniqueCleanNames(rawBond['跳级50']),
    ...uniqueCleanNames(rawBond['结案100']),
    ...uniqueCleanNames(rawBond['已关闭']),
    ...uniqueCleanNames(rawBond['已退场']),
    ...hookInfo.bypass50Set,
  ]);

  const clampedChars = [];
  for (const [rawName, charObj] of Object.entries(relMap)) {
    const name = safeStr(rawName).trim();
    if (!name || BOND_UNSAFE_KEYS.has(name) || exemptSet.has(name)) continue;
    if (!charObj || typeof charObj !== 'object' || Array.isArray(charObj)) continue;
    const curAff = parseFiniteNum(charObj['好感度'], 0);
    if (curAff <= BOND_LOCK_THRESHOLD) continue;
    if (curAff >= BOND_HARD_JUMP_THRESHOLD) continue; // 外力直冲 >=65 或 100 放行
    const prevObj = obj(prevRelMap[name]);
    const hasPrev = Object.keys(prevObj).length > 0;
    const prevAff = hasPrev ? parseFiniteNum(prevObj['好感度'], 0) : null;
    if (!hasPrev || prevAff === null || prevAff > BOND_LOCK_THRESHOLD) continue; // 老存档原本 > 50 放行
    const newlyContracted = charObj['命定契约'] === true && prevObj['命定契约'] !== true;
    if (newlyContracted && curAff >= BOND_CONTRACT_JUMP_THRESHOLD) continue;
    // 确认属于 AI 本轮常规越线（prev <= 50 且 50 < cur < 65），钳回 50
    charObj['好感度'] = BOND_LOCK_THRESHOLD;
    clampedChars.push(name);
  }
  return { clamped: clampedChars.length > 0, clampedChars };
}

/**
 * 第二层硬锁落盘兜底（供 runtime.js 通过 commit 写回最新楼层）：
 * 若 MVU 派发 VARIABLE_UPDATE_ENDED 时入参为克隆副本或已先写盘，确保对仍处于 51~64 且未豁免的目标角色正式写回 50；
 * 若 MVU 已将原地修改落盘（读取值已是 50），直接返回 { skip: true }，零额外写盘。
 */
export function clampPendingBond50Stat(stat, charNames = [], { bondLockEnabled = true, eventHooks = null } = {}) {
  if (!bondLockEnabled || !stat || typeof stat !== 'object' || !Array.isArray(charNames) || charNames.length === 0) {
    return { skip: true };
  }
  const relMap = stat['关系列表'];
  if (!relMap || typeof relMap !== 'object' || Array.isArray(relMap)) return { skip: true };
  const board = obj(obj(stat)['事件'])['任务情报板'];
  const rawBond = readBondNode(stat);
  const hookInfo = parseBondEventHooks(eventHooks, board);
  const exemptSet = new Set([
    ...uniqueCleanNames(rawBond['解锁50']),
    ...uniqueCleanNames(rawBond['跳级50']),
    ...uniqueCleanNames(rawBond['结案100']),
    ...uniqueCleanNames(rawBond['已关闭']),
    ...uniqueCleanNames(rawBond['已退场']),
    ...hookInfo.bypass50Set,
  ]);
  const targets = [];
  for (const rawName of charNames) {
    const name = safeStr(rawName).trim();
    if (!name || BOND_UNSAFE_KEYS.has(name) || exemptSet.has(name)) continue;
    const ch = relMap[name];
    if (!ch || typeof ch !== 'object' || Array.isArray(ch)) continue;
    const aff = parseFiniteNum(ch['好感度'], 0);
    if (aff > BOND_LOCK_THRESHOLD && aff < BOND_HARD_JUMP_THRESHOLD) {
      targets.push(name);
    }
  }
  if (!targets.length) return { skip: true };
  const next = JSON.parse(JSON.stringify(stat));
  for (const name of targets) {
    next['关系列表'][name]['好感度'] = BOND_LOCK_THRESHOLD;
  }
  return { stat: next, done: `已将 ${targets.join('、')} 好感度封顶于 50 瓶颈` };
}

// 后台幂等维护：跳级50 登记、Hook 完结解锁、100 收束 50、间章动态延展与收束

function normalizeBondContainerObj(rawBond) {
  const b = obj(rawBond);
  const out = {};
  const unlocked50 = uniqueCleanNames(b['解锁50']);
  const done100 = uniqueCleanNames(b['结案100']);
  const departed = uniqueCleanNames(b['已退场']);
  const departedSet = new Set(departed);
  const disabled = uniqueCleanNames(b['已关闭']).filter((n) => !departedSet.has(n));

  // 完成 100 自动收束 50 档
  const unlockedSet = new Set([...unlocked50, ...done100]);
  const active = parseActiveBondTask(b['进行中']);
  const pendingStart = parsePendingBondStart(b['待开启']);
  if (active && active.tier === 100) unlockedSet.add(active.character);
  if (pendingStart && pendingStart.tier === 100) unlockedSet.add(pendingStart.character);

  const finalUnlocked = Array.from(unlockedSet);
  const disabledSet = new Set(disabled);
  const finalSkipped = uniqueCleanNames(b['跳级50']).filter((n) => !unlockedSet.has(n));

  if (finalUnlocked.length) out['解锁50'] = finalUnlocked;
  if (finalSkipped.length) out['跳级50'] = finalSkipped;
  if (done100.length) out['结案100'] = done100;
  if (disabled.length) out['已关闭'] = disabled;
  if (departed.length) out['已退场'] = departed;

  if (active && !disabledSet.has(active.character) && !departedSet.has(active.character)) {
    const doneSameTier = (active.tier === 100 && done100.includes(active.character))
      || (active.tier === 50 && unlockedSet.has(active.character));
    if (!doneSameTier) {
      const actObj = {
        角色: active.character,
        档位: active.tier,
        类型: active.type,
        标题: active.title,
        阶段: active.stage,
      };
      if (active.summary) actObj['摘要'] = active.summary;
      if (active.guide) actObj['引导'] = active.guide;
      if (active.updatedDay) actObj['更新日'] = active.updatedDay;
      if (active.startMsgCount !== null) actObj['开启消息数'] = active.startMsgCount;
      out['进行中'] = actObj;
    }
  }

  if (pendingStart && !disabledSet.has(pendingStart.character) && !departedSet.has(pendingStart.character) && !out['进行中']) {
    const alreadyDone = (pendingStart.tier === 100 && done100.includes(pendingStart.character))
      || (pendingStart.tier === 50 && unlockedSet.has(pendingStart.character));
    if (!alreadyDone) {
      const pendObj = {
        角色: pendingStart.character,
        档位: pendingStart.tier,
        类型: pendingStart.type,
      };
      if (pendingStart.msgCount !== null) pendObj['消息数'] = pendingStart.msgCount;
      out['待开启'] = pendObj;
    }
  }

  // 结案间章一次性消费水印（避免同楼重入或后续未改板普通回合重复触发 wrap/open；间章过期后自动清理）
  const rawSettled = b['已结算间章'];
  if (rawSettled && typeof rawSettled === 'object' && !Array.isArray(rawSettled)) {
    const sChar = safeStr(rawSettled['角色'] ?? rawSettled.character).trim();
    const sTier = normalizeBondTier(rawSettled['档位'] ?? rawSettled.tier);
    const sUntil = parseFiniteNum(rawSettled['至消息数'] ?? rawSettled.until, null);
    if (sChar && !BOND_UNSAFE_KEYS.has(sChar) && sTier && sUntil !== null && sUntil > 0) {
      out['已结算间章'] = { 角色: sChar, 档位: sTier, 至消息数: Math.floor(sUntil) };
    }
  }

  // 仅当存在带 unlock50OnDone 的活跃外部 Hook 追踪记录时保留
  const rawTrack = b['待完结Hook'];
  if (rawTrack && typeof rawTrack === 'object' && !Array.isArray(rawTrack)) {
    const cleanTrack = {};
    for (const [hk, ch] of Object.entries(rawTrack)) {
      const id = safeStr(hk).trim();
      const chName = safeStr(ch).trim();
      if (id && chName && !BOND_UNSAFE_KEYS.has(id) && !BOND_UNSAFE_KEYS.has(chName)) {
        setOwnProp(cleanTrack, id, chName);
      }
    }
    if (Object.keys(cleanTrack).length > 0) {
      out['待完结Hook'] = cleanTrack;
    }
  }

  if (b['禁发物品'] === true) out['禁发物品'] = true;
  if (b['禁发技能'] === true) out['禁发技能'] = true;

  return out;
}

function stableJson(val) {
  return JSON.stringify(val ?? null);
}

/**
 * 计算羁绊状态后台维护计划（供 hasPendingMaintenance 与 maintainQuestBoard 共享单一真源）。
 * 处理：
 * 1. 老存档/外力/契约/手改导致好感 > 50 的角色自动记入 跳级50（放行不倒扣）；
 * 2. qa_event_hooks.bond.unlock50OnDone 在 Hook 完结（active 转为 false 或显式 done）时自动写入 解锁50；
 * 3. 开启或结案 100 终章自动收束 50 档；
 * 4. 间章动态延展联动：开启 50 线延至 curCount + 8、50 线结案收束至 curCount + 2、100 线结案新开 +6 终章间章；
 * 5. 过期 待开启 清理与空壳去重。
 * 注：chatCount 参数统一接收长周期对话进度值（progressChatCount），免疫记忆插件隐藏旧楼层。
 */
export function computeBondMaintenance(
  stat,
  { prevStat = null, chatCount = null, eventHooks = null, bondLockEnabled = true, bondRewardPrefs = null, skipBond50Wrap = false } = {},
) {
  if (!stat || typeof stat !== 'object') return { changed: false };
  const board = obj(obj(stat)['事件'])['任务情报板'];
  if (!board || typeof board !== 'object' || Array.isArray(board)) return { changed: false };

  const hadBondKey = Object.prototype.hasOwnProperty.call(board, '羁绊');
  const rawBond = hadBondKey ? board['羁绊'] : null;
  const normalized = normalizeBondContainerObj(rawBond);

  const unlockedSet = new Set(normalized['解锁50'] || []);
  const skippedSet = new Set(normalized['跳级50'] || []);
  const done100Set = new Set(normalized['结案100'] || []);
  const disabledSet = new Set(normalized['已关闭'] || []);
  const departedSet = new Set(normalized['已退场'] || []);

  const hookInfo = parseBondEventHooks(eventHooks, board);
  const relations = readRelationsList(stat);

  // 1. 追踪并结算 qa_event_hooks.bond.unlock50OnDone（仅在成功读到 hooks 对象时执行完结判定，避免宿主未就绪误解锁）
  const trackMap = normalized['待完结Hook'] ? { ...normalized['待完结Hook'] } : {};
  for (const [hkId, charName] of hookInfo.activeUnlockTrackMap.entries()) {
    if (!unlockedSet.has(charName)) {
      setOwnProp(trackMap, hkId, charName);
    }
  }
  if (hookInfo.hasHooksMap) {
    for (const [hkId, charName] of Object.entries({ ...trackMap })) {
      if (unlockedSet.has(charName)) {
        delete trackMap[hkId];
        continue;
      }
      const curHook = hookInfo.seenHookStates.get(hkId);
      if (!curHook || curHook.active !== true) {
        unlockedSet.add(charName);
        skippedSet.delete(charName);
        delete trackMap[hkId];
      }
    }
  }
  for (const charName of hookInfo.explicitUnlockDoneChars) {
    unlockedSet.add(charName);
    skippedSet.delete(charName);
  }

  // 2. 老存档 / 外力 / 契约 / 玩家手改好感 > 50 的角色记入 跳级50（无锁模式关闭时仅当 > 50 且非普通 50 时同样放行不锁；
  //    仅在开启硬锁模式下把原本 > 50 但未解锁的角色记入 跳级50，无锁模式下保持原态以便玩家自由开 50 破冰篇）
  if (bondLockEnabled) {
    for (const rel of relations) {
      if (rel.affection <= BOND_LOCK_THRESHOLD) continue;
      if (unlockedSet.has(rel.name) || skippedSet.has(rel.name) || done100Set.has(rel.name) || disabledSet.has(rel.name) || departedSet.has(rel.name)) {
        continue;
      }
      if (hookInfo.bypass50Set.has(rel.name)) continue;
      skippedSet.add(rel.name);
    }
  }

  // 3. 清理已失效或过期的 待开启（窗口超过 2 条非系统消息视为过期未接茬）
  const curCountNum = chatCount !== null && chatCount !== undefined && Number.isFinite(Number(chatCount))
    ? Math.floor(Number(chatCount))
    : null;
  if (normalized['待开启'] && curCountNum !== null) {
    const pendMsg = parseFiniteNum(normalized['待开启']['消息数'], null);
    if (pendMsg !== null && curCountNum > pendMsg + 2) {
      delete normalized['待开启'];
    }
  }

  // 4. 补全 进行中 的 开启消息数，并计算间章动态延展 / 收束指令（严格幂等：用 已结算间章 水印防同楼重入与普通回合误重触发）
  let interludeAction = null; // { mode: 'extend' | 'wrap' | 'open', until: number }
  const prevBondRaw = prevStat ? readBondNode(prevStat) : {};
  const prevActive = parseActiveBondTask(prevBondRaw['进行中']);
  const curActive = parseActiveBondTask(normalized['进行中']);
  const prevSettledInterlude = normalized['已结算间章'] ? { ...normalized['已结算间章'] } : null;
  let nextSettledInterlude = prevSettledInterlude ? { ...prevSettledInterlude } : null;
  if (nextSettledInterlude && curCountNum !== null && curCountNum >= nextSettledInterlude['至消息数']) {
    nextSettledInterlude = null;
  }

  if (curActive && curCountNum !== null) {
    if (nextSettledInterlude && nextSettledInterlude['角色'] === curActive.character) {
      nextSettledInterlude = null;
    }
    const isSameAsPrev = Boolean(
      prevActive
      && prevActive.character === curActive.character
      && prevActive.tier === curActive.tier,
    );
    if (curActive.startMsgCount === null) {
      if (isSameAsPrev) {
        // AI 整块覆写 进行中 丢失 开启消息数 时继承旧锚点（不重复触发间章延展）
        normalized['进行中']['开启消息数'] = prevActive.startMsgCount !== null ? prevActive.startMsgCount : curCountNum;
      } else {
        normalized['进行中']['开启消息数'] = curCountNum;
        if (curActive.tier === 50) {
          const ext = (DATA.questBoard && Number(DATA.questBoard.bond50InterludeExtend)) || 8;
          interludeAction = { mode: 'extend', until: curCountNum + ext };
        }
      }
    }
    if (curActive.tier === 100) {
      unlockedSet.add(curActive.character);
      skippedSet.delete(curActive.character);
    }
  } else if (prevActive && !curActive && curCountNum !== null) {
    const alreadySettledThis = Boolean(
      prevSettledInterlude
      && prevSettledInterlude['角色'] === prevActive.character
      && prevSettledInterlude['档位'] === prevActive.tier,
    );
    if (!alreadySettledThis) {
      const curDirUntil = parseFiniteNum(obj(board['导演状态'])['间章至消息数'], 0);
      if (prevActive.tier === 50 && (unlockedSet.has(prevActive.character) || disabledSet.has(prevActive.character) || departedSet.has(prevActive.character))) {
        const wrap = (DATA.questBoard && Number(DATA.questBoard.bond50InterludeWrap)) || 2;
        const wrapTarget = curCountNum + wrap;
        if (!skipBond50Wrap) {
          interludeAction = { mode: 'wrap', until: wrapTarget };
          nextSettledInterlude = { 角色: prevActive.character, 档位: 50, 至消息数: Math.max(wrapTarget, curCountNum + 1) };
        } else {
          // 同轮刚由剧情结案新开间章时跳过收束，但登记消费水印防止后续重入时误砍剧情间章
          nextSettledInterlude = { 角色: prevActive.character, 档位: 50, 至消息数: Math.max(curDirUntil, wrapTarget) };
        }
      } else if (prevActive.tier === 100 && done100Set.has(prevActive.character)) {
        const span = (DATA.questBoard && Number(DATA.questBoard.interludeMessages)) || 6;
        const openTarget = curCountNum + span;
        interludeAction = { mode: 'open', until: openTarget };
        nextSettledInterlude = { 角色: prevActive.character, 档位: 100, 至消息数: Math.max(curDirUntil, openTarget) };
      }
    }
  }
  const nextBond = {};
  const finalUnlocked = Array.from(unlockedSet);
  const finalSkipped = Array.from(skippedSet).filter((n) => !unlockedSet.has(n));
  const finalDone100 = Array.from(done100Set);
  const finalDisabled = Array.from(disabledSet);
  const finalDeparted = Array.from(departedSet);

  if (finalUnlocked.length) nextBond['解锁50'] = finalUnlocked;
  if (finalSkipped.length) nextBond['跳级50'] = finalSkipped;
  if (finalDone100.length) nextBond['结案100'] = finalDone100;
  if (finalDisabled.length) nextBond['已关闭'] = finalDisabled;
  if (finalDeparted.length) nextBond['已退场'] = finalDeparted;
  if (normalized['进行中']) nextBond['进行中'] = normalized['进行中'];
  if (normalized['待开启']) nextBond['待开启'] = normalized['待开启'];
  if (nextSettledInterlude) nextBond['已结算间章'] = nextSettledInterlude;
  if (Object.keys(trackMap).length > 0) nextBond['待完结Hook'] = trackMap;

  const hasExplicitRewardPrefs = Boolean(bondRewardPrefs && typeof bondRewardPrefs === 'object');
  const finalNoItem = hasExplicitRewardPrefs
    ? normalizeBondRewardPrefs(bondRewardPrefs).item === false
    : normalized['禁发物品'] === true;
  const finalNoSkill = hasExplicitRewardPrefs
    ? normalizeBondRewardPrefs(bondRewardPrefs).skill === false
    : normalized['禁发技能'] === true;
  if (finalNoItem) nextBond['禁发物品'] = true;
  if (finalNoSkill) nextBond['禁发技能'] = true;

  const nextVal = Object.keys(nextBond).length > 0 ? nextBond : null;
  const bondChanged = hadBondKey
    ? (nextVal === null || stableJson(rawBond) !== stableJson(nextVal))
    : nextVal !== null;

  // 检查间章动作是否真的会改动 导演状态.间章至消息数
  let interludeNeedsChange = false;
  if (interludeAction) {
    const dir = obj(board['导演状态']);
    const prevUntil = parseFiniteNum(dir['间章至消息数'], 0);
    if (interludeAction.mode === 'extend' || interludeAction.mode === 'open') {
      interludeNeedsChange = interludeAction.until > prevUntil;
    } else if (interludeAction.mode === 'wrap') {
      interludeNeedsChange = prevUntil > interludeAction.until;
    }
  }

  return {
    changed: bondChanged || interludeNeedsChange,
    bondChanged,
    nextBond: nextVal,
    interludeAction: interludeNeedsChange ? interludeAction : null,
  };
}
