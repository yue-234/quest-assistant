// 角色羁绊写操作与后台合并维护调度（hasPendingMaintenance / maintainQuestBoard）。

import { DATA } from '../data.js';
import {
  BOARD_KEY, CORE_NAME, SPEAKER, fpOf, boardNode, progressChatCount,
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
  BOND_UNSAFE_KEYS,
  buildBondTalkDraft,
  computeBondMaintenance,
  normalizeBondRewardPrefs,
  parseActiveBondTask,
  parsePendingBondStart,
  readBondNode,
} from '../bond.js';
import {
  STORY_ARC_BOARD_KEY,
  STORY_ARC_UNSAFE_KEYS,
  buildStoryOmenWakeDraft,
  buildStoryReunionDraft,
  buildStoryRoleInquiryDraft,
  canonicalStoryHeroKey,
  computeStoryArcMaintenance,
  isStoryArcYielding,
  parseActiveStoryArc,
  parseStoryArcCompleted,
  parseStoryArcOmen,
  parseStoryArcPending,
  pushVisitedStoryRegion,
  readStoryArcNode,
  resolveHeroRelationKey,
} from '../storyArc.js';
import { sameEraGapDays } from '../../shared/calendar.js';
import { getStorySeasonCooldown } from '../../shared/storySeason.js';
import { REWARD_SCALES, normalizeRewardScale } from '../rewardDisplay.js';
import {
  obj,
  text,
  safeStr,
  draft,
  ensureBoard,
  findImmediatePrevStat,
  findImmediatePrevFloorStat,
} from './draft.js';
import {
  needsQuestAcceptedRecord,
  recordAcceptedQuests,
  hasClosedQuestLeftovers,
  parseDirectorInterludeUntil,
  deferLeadPastInterlude,
  hasExpiredDirectorLeads,
  sweepExpiredDirectorLeads,
} from './director.js';
import {
  hasExpiredAftermath,
  sweepExpiredAftermath,
  hasExpiredOnceFocus,
  clearExpiredOnceFocus,
  setQuestGenPrefs,
  hasMalformedGenPrefs,
  repairMalformedGenPrefs,
  shouldSeedBoardGenPrefs,
  questRescanDone,
  clearQuestRescan,
} from './boardControls.js';
import {
  hasAiRemovedClosedEntries,
  captureAiRemovedReceipts,
  hasExpiredReceipts,
  sweepExpiredReceipts,
  sweepClosedQuests,
} from './closing.js';
import {
  hasLoreMaintenance,
  maintainLoreNotes,
  hasMalformedDiaryContainer,
  normalizeDiaryContainer,
  hasNotesMaintenance,
  normalizeNotesContainer,
  needsProvinceRegionRefine,
  refineProvinceRegion,
} from './loreNotes.js';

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
  for (const k of ['解锁50', '跳级50', '结案100', '已关闭', '已退场']) {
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
  if (bondObj['禁发物品'] === true) cleaned['禁发物品'] = true;
  if (bondObj['禁发技能'] === true) cleaned['禁发技能'] = true;
  if (Object.keys(cleaned).length > 0) board['羁绊'] = cleaned;
  else delete board['羁绊'];
}

/** 将羁绊奖励双开关状态同步到当前存档 /事件/任务情报板/羁绊（默认双开时不建空壳、不占字段）。 */
export function syncBondRewardPrefsToBoard(stat, rewardPrefs) {
  const norm = normalizeBondRewardPrefs(rewardPrefs);
  const noItem = !norm.item;
  const noSkill = !norm.skill;
  const rawBoard = stat && typeof stat === 'object' && stat['事件'] && typeof stat['事件'] === 'object'
    ? stat['事件'][BOARD_KEY]
    : null;
  const hasBoard = Boolean(rawBoard && typeof rawBoard === 'object' && !Array.isArray(rawBoard));
  if (!hasBoard && !noItem && !noSkill) {
    return { skip: true };
  }
  const curBond = readBondNode(stat);
  const curNoItem = curBond['禁发物品'] === true;
  const curNoSkill = curBond['禁发技能'] === true;
  if (hasBoard && curNoItem === noItem && curNoSkill === noSkill) {
    return { skip: true };
  }
  const next = draft(stat);
  const board = ensureBoard(next);
  const bondObj = obj(board['羁绊']);
  if (noItem) bondObj['禁发物品'] = true;
  else delete bondObj['禁发物品'];
  if (noSkill) bondObj['禁发技能'] = true;
  else delete bondObj['禁发技能'];
  writeCleanBond(board, bondObj);
  if (Object.keys(board).length === 0) {
    delete next['事件'][BOARD_KEY];
  }
  return { stat: next, done: '已同步羁绊奖励设置到当前存档' };
}

const CLUE_HIGHLIGHT_BOARD_KEY = '正文线索高亮';

function hasClueHighlightSyncNeeded(stat, clueHighlightEnabled = null) {
  if (typeof clueHighlightEnabled !== 'boolean') return false;
  const rawBoard = stat && typeof stat === 'object' && stat['事件'] && typeof stat['事件'] === 'object'
    ? stat['事件'][BOARD_KEY]
    : null;
  const hasBoard = Boolean(rawBoard && typeof rawBoard === 'object' && !Array.isArray(rawBoard));
  if (!hasBoard) return false;
  const wantOff = clueHighlightEnabled === false;
  const hasKey = Object.prototype.hasOwnProperty.call(rawBoard, CLUE_HIGHLIGHT_BOARD_KEY);
  const curOff = rawBoard[CLUE_HIGHLIGHT_BOARD_KEY] === false;
  return wantOff ? !curOff : hasKey;
}

/** 将正文线索高亮开关同步到当前存档 /事件/任务情报板（默认开启不留多余键，仅关闭时写入 false；无情报板时不建空壳）。 */
export function syncClueHighlightPrefToBoard(stat, enabled) {
  const wantOff = enabled === false;
  const rawBoard = stat && typeof stat === 'object' && stat['事件'] && typeof stat['事件'] === 'object'
    ? stat['事件'][BOARD_KEY]
    : null;
  const hasBoard = Boolean(rawBoard && typeof rawBoard === 'object' && !Array.isArray(rawBoard));
  if (!hasBoard) return { skip: true };
  const hasKey = Object.prototype.hasOwnProperty.call(rawBoard, CLUE_HIGHLIGHT_BOARD_KEY);
  const curOff = rawBoard[CLUE_HIGHLIGHT_BOARD_KEY] === false;
  if (wantOff ? curOff : !hasKey) return { skip: true };
  const next = draft(stat);
  const board = ensureBoard(next);
  if (wantOff) board[CLUE_HIGHLIGHT_BOARD_KEY] = false;
  else delete board[CLUE_HIGHLIGHT_BOARD_KEY];
  if (Object.keys(board).length === 0) {
    delete next['事件'][BOARD_KEY];
  }
  return { stat: next, done: wantOff ? '已同步关闭当前存档正文线索高亮' : '已恢复当前存档正文线索高亮默认开启' };
}

const REWARD_SCALE_BOARD_KEY = '奖励尺度';

function hasRewardScaleSyncNeeded(stat, rewardScale = null) {
  if (typeof rewardScale !== 'string' || !rewardScale.trim()) return false;
  const rawBoard = stat && typeof stat === 'object' && stat['事件'] && typeof stat['事件'] === 'object'
    ? stat['事件'][BOARD_KEY]
    : null;
  const hasBoard = Boolean(rawBoard && typeof rawBoard === 'object' && !Array.isArray(rawBoard));
  if (!hasBoard) return false;
  const wantGenerous = normalizeRewardScale(rewardScale) === REWARD_SCALES.GENEROUS;
  const hasKey = Object.prototype.hasOwnProperty.call(rawBoard, REWARD_SCALE_BOARD_KEY);
  const curGenerous = hasKey && normalizeRewardScale(rawBoard[REWARD_SCALE_BOARD_KEY]) === REWARD_SCALES.GENEROUS;
  return wantGenerous ? !curGenerous : hasKey;
}

/** 将任务奖励尺度同步到当前存档 /事件/任务情报板（默认原版写实不留多余键，仅丰厚越级时写入 'generous'；无情报板时不建空壳）。 */
export function syncRewardScalePrefToBoard(stat, rewardScale) {
  const wantGenerous = normalizeRewardScale(rewardScale) === REWARD_SCALES.GENEROUS;
  const rawBoard = stat && typeof stat === 'object' && stat['事件'] && typeof stat['事件'] === 'object'
    ? stat['事件'][BOARD_KEY]
    : null;
  const hasBoard = Boolean(rawBoard && typeof rawBoard === 'object' && !Array.isArray(rawBoard));
  if (!hasBoard) return { skip: true };
  const hasKey = Object.prototype.hasOwnProperty.call(rawBoard, REWARD_SCALE_BOARD_KEY);
  const curGenerous = hasKey && normalizeRewardScale(rawBoard[REWARD_SCALE_BOARD_KEY]) === REWARD_SCALES.GENEROUS;
  if (wantGenerous ? curGenerous : !hasKey) return { skip: true };
  const next = draft(stat);
  const board = ensureBoard(next);
  if (wantGenerous) board[REWARD_SCALE_BOARD_KEY] = REWARD_SCALES.GENEROUS;
  else delete board[REWARD_SCALE_BOARD_KEY];
  if (Object.keys(board).length === 0) {
    delete next['事件'][BOARD_KEY];
  }
  return {
    stat: next,
    done: wantGenerous ? '已同步当前存档奖励尺度为「丰厚越级」' : '已恢复当前存档奖励尺度为「原版写实」',
  };
}

/** 在羁绊页预约开启指定角色的 50 破冰/溯心篇或 100 终章篇。 */
export function startBondQuestRequest(
  stat,
  characterName,
  tier,
  { type = '', chatCount = null, progressCount = null, chat = null, eventHooks = null, bondRewardPrefs = null } = {},
) {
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
  const storyNode = readStoryArcNode(stat);
  const relRootForStory = obj(obj(stat)['关系列表']);
  const completedForStory = parseStoryArcCompleted(storyNode['已完结']);
  const targetStoryKey = canonicalStoryHeroKey(relRootForStory, completedForStory, name);
  const sameStoryHero = (otherName) => {
    const o = safeStr(otherName).trim();
    if (!o) return false;
    return o === name || (targetStoryKey && canonicalStoryHeroKey(relRootForStory, completedForStory, o) === targetStoryKey);
  };
  const activeStory = parseActiveStoryArc(storyNode['进行中']);
  if (activeStory && sameStoryHero(activeStory.hero.name)) {
    return { error: `「${name}」当前正在进行剧情篇章，请待其收束后再开启羁绊线` };
  }
  const progCountCheck = progressChatCount(chat, chatCount, progressCount);
  const storyYielding = isStoryArcYielding(stat, { eventHooks });
  const pendingStory = parseStoryArcPending(storyNode['待开启'], { chatCount: progCountCheck });
  if (pendingStory && (!pendingStory.expired || storyYielding) && sameStoryHero(pendingStory.roleName)) {
    return { error: `「${name}」已在启幕台预约剧情篇章，请先取消预约后再开启羁绊线` };
  }
  const omenStory = parseStoryArcOmen(storyNode['前兆'], { chatCount: progCountCheck, chat });
  const omenWakeActive = Boolean(
    omenStory
    && omenStory.wakeMsgCount !== null
    && (omenStory.wakeActive || storyYielding),
  );
  if (omenWakeActive && sameStoryHero(omenStory.heroName)) {
    return { error: `「${name}」已在剧情横幅预约重逢启幕，请先取消待重逢后再开启羁绊线` };
  }
  const departed = cleanBondList(curBond['已退场']);
  if (departed.includes(name)) {
    return { error: `「${name}」已标记退场，请先在底部折叠区恢复` };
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
  const progCount = progressChatCount(chat, chatCount, progressCount);
  const pend = { 角色: name, 档位: numTier, 类型: effType };
  if (progCount !== undefined && progCount !== null && Number.isFinite(Number(progCount))) {
    pend['消息数'] = Math.floor(Number(progCount));
  }
  bondObj['待开启'] = pend;
  if (bondRewardPrefs && typeof bondRewardPrefs === 'object') {
    const norm = normalizeBondRewardPrefs(bondRewardPrefs);
    if (!norm.item) bondObj['禁发物品'] = true;
    else delete bondObj['禁发物品'];
    if (!norm.skill) bondObj['禁发技能'] = true;
    else delete bondObj['禁发技能'];
  }
  writeCleanBond(board, bondObj);
  const label = numTier === 100 ? '100 终章篇' : (effType === '溯心' ? '50 溯心补完篇' : '50 破冰篇');
  return {
    stat: next,
    done: `已预约与「${name}」开启${label}`,
    draftText: buildBondTalkDraft(name, numTier, effType),
  };
}

function writeCleanStoryArc(board, storyObj) {
  const keys = Object.keys(storyObj || {}).filter((k) => !STORY_ARC_UNSAFE_KEYS.has(k));
  if (keys.length === 0) {
    delete board[STORY_ARC_BOARD_KEY];
  } else {
    board[STORY_ARC_BOARD_KEY] = storyObj;
  }
}

function applyStoryArcInterludeAction(board, action, chatCount) {
  if (!action || action.type !== 'open') return;
  const director = obj(board['导演状态']);
  const curCount = Number.isFinite(Number(chatCount)) ? Math.floor(Number(chatCount)) : null;
  if (curCount !== null) {
    const curUntil = parseDirectorInterludeUntil(director).until;
    const nextUntil = Math.max(curUntil, curCount + (Number(action.duration) || DATA.questBoard.interludeMessages || 6));
    director['间章至消息数'] = nextUntil;
    if (Array.isArray(director['待引爆']) && director['待引爆'].length > 0) {
      for (const ld of director['待引爆']) {
        deferLeadPastInterlude(ld, curCount, nextUntil);
      }
    }
  }
  if (action.decCooldown) {
    const cd = Math.max(0, Math.floor(Number(director['余震冷却']) || 0));
    if (cd > 1) director['余震冷却'] = cd - 1;
    else delete director['余震冷却'];
  }
  if (Object.keys(director).length > 0) {
    board['导演状态'] = director;
  } else {
    delete board['导演状态'];
  }
}

function checkStoryHeroConflict(stat, cleanRole, { curCountNum = null, eventHooks = null } = {}) {
  if (!cleanRole) return '';
  if (STORY_ARC_UNSAFE_KEYS.has(cleanRole)) return '无效的角色名称';
  const relRoot = obj(obj(stat)['关系列表']);
  const storyNode = readStoryArcNode(stat);
  const completedRows = parseStoryArcCompleted(storyNode['已完结']);
  const roleKey = canonicalStoryHeroKey(relRoot, completedRows, cleanRole);
  const sameRole = (other) => {
    const o = safeStr(other).trim();
    if (!o) return false;
    return o === cleanRole || (roleKey && canonicalStoryHeroKey(relRoot, completedRows, o) === roleKey);
  };
  const bondNode = readBondNode(stat);
  const departedList = cleanBondList(bondNode['已退场']);
  if (departedList.some((x) => sameRole(x))) {
    return `「${cleanRole}」已标记退场，请先在羁绊页恢复后再开启剧情篇章`;
  }
  if (roleKey && completedRows.length > 0) {
    let maxSeason = 0;
    for (const row of completedRows) {
      if (canonicalStoryHeroKey(relRoot, completedRows, row.hero) === roleKey && row.season > maxSeason) {
        maxSeason = row.season;
      }
    }
    if (maxSeason > 0 && getStorySeasonCooldown(maxSeason, DATA.questBoard?.storyArc).retired) {
      return `「${cleanRole}」的三季剧情篇章已彻底收官，不再开启新篇`;
    }
  }
  const activeBond = parseActiveBondTask(bondNode['进行中']);
  if (activeBond && sameRole(activeBond.character)) {
    return `「${cleanRole}」当前正在进行羁绊线，请待其结束后再开启剧情篇章`;
  }
  const pendingBond = parsePendingBondStart(bondNode['待开启']);
  const pendingBondExpired = Boolean(
    pendingBond
    && curCountNum !== null
    && pendingBond.msgCount !== null
    && curCountNum > pendingBond.msgCount + 2,
  );
  if (pendingBond && !pendingBondExpired && sameRole(pendingBond.character)) {
    return `「${cleanRole}」已预约羁绊线，请先取消羁绊预约后再开启剧情篇章`;
  }
  const board = boardNode(stat);
  const hookSources = [eventHooks, board['事件链配置']];
  for (const raw of hookSources) {
    let parsed = raw;
    if (typeof parsed === 'string') {
      try { parsed = JSON.parse(parsed); } catch { parsed = null; }
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) continue;
    for (const cfg of Object.values(parsed)) {
      if (!cfg || typeof cfg !== 'object' || Array.isArray(cfg) || cfg.active !== true) continue;
      const bc = cfg.story && (cfg.story.blockCharacters ?? cfg.story['屏蔽角色']);
      if (Array.isArray(bc) && bc.some((x) => sameRole(x))) {
        return `「${cleanRole}」当前正由活跃事件链占用，暂不可预约为剧情主角`;
      }
      const bdChar = cfg.bond && safeStr(cfg.bond.character ?? cfg.bond['角色']).trim();
      if (bdChar && sameRole(bdChar)) {
        return `「${cleanRole}」当前正由活跃事件链占用，暂不可预约为剧情主角`;
      }
    }
    break;
  }
  return '';
}

/** 唤醒当前擦肩剧情前兆（写/删 前兆.续接消息数），返回无名安全打听句。 */
export function wakeStoryOmenRequest(
  stat,
  { cancel = false, chatCount = null, progressCount = null, chat = null, eventHooks = null } = {},
) {
  const curStory = readStoryArcNode(stat);
  const existingActive = parseActiveStoryArc(curStory['进行中']);
  if (existingActive) {
    return { error: `当前正在进行剧情篇章「${existingActive.title}」，请先收束后再开启下一篇` };
  }
  const progCount = progressChatCount(chat, chatCount, progressCount);
  const curCountNum = progCount !== undefined && progCount !== null && Number.isFinite(Number(progCount))
    ? Math.floor(Number(progCount))
    : null;
  const omen = parseStoryArcOmen(curStory['前兆'], { chatCount: curCountNum, chat });
  if (!omen) return { error: '当前没有可开启的剧情前兆' };
  const label = omen.kind === '擦肩'
    ? (omen.alias || omen.title || '该过客')
    : (omen.heroName || omen.title);
  if (cancel) {
    if (!Object.prototype.hasOwnProperty.call(obj(curStory['前兆']), '续接消息数')) {
      return { skip: true };
    }
    const next = draft(stat);
    const board = ensureBoard(next);
    const storyObj = obj(board[STORY_ARC_BOARD_KEY]);
    const nextOmen = { ...obj(storyObj['前兆']) };
    delete nextOmen['续接消息数'];
    storyObj['前兆'] = nextOmen;
    writeCleanStoryArc(board, storyObj);
    return { stat: next, done: `已取消「${label}」的待重逢预约` };
  }
  const yielding = isStoryArcYielding(stat, { eventHooks });
  if (omen.wakeMsgCount !== null && (omen.wakeActive || yielding)) {
    return { error: `「${label}」已在待重逢预约中，无需重复预约` };
  }
  const existingPend = parseStoryArcPending(curStory['待开启'], { chatCount: curCountNum });
  if (existingPend && (!existingPend.expired || yielding)) {
    return { error: '当前启幕台已有待开启预约，请先取消预约后再开启该过客篇章' };
  }
  if (omen.heroName) {
    const conflict = checkStoryHeroConflict(stat, omen.heroName, { curCountNum, eventHooks });
    if (conflict) return { error: conflict };
  }
  const next = draft(stat);
  const board = ensureBoard(next);
  const storyObj = obj(board[STORY_ARC_BOARD_KEY]);
  storyObj['前兆'] = {
    ...obj(storyObj['前兆']),
    续接消息数: curCountNum !== null ? curCountNum : 0,
  };
  if (Object.prototype.hasOwnProperty.call(storyObj, '待开启')) {
    delete storyObj['待开启'];
  }
  writeCleanStoryArc(board, storyObj);
  return {
    stat: next,
    done: `已预约与「${label}」重逢启幕`,
    draftText: buildStoryOmenWakeDraft(omen),
  };
}

/** 启幕台预约开启新版剧情篇章（可选指定世界书角色或原创题材倾向）。 */
export function startStoryArcRequest(
  stat,
  { roleName = '', theme = '', chatCount = null, progressCount = null, chat = null, eventHooks = null } = {},
) {
  const curStory = readStoryArcNode(stat);
  const existingActive = parseActiveStoryArc(curStory['进行中']);
  if (existingActive) {
    return { error: `当前正在进行剧情篇章「${existingActive.title}」，请先收束后再开启下一篇` };
  }
  const cleanRole = safeStr(roleName).replace(/[\r\n]+/g, ' ').trim().slice(0, 24).trim();
  const cleanTheme = safeStr(theme).replace(/[\r\n]+/g, ' ').trim().slice(0, 40).trim();
  if (cleanRole && STORY_ARC_UNSAFE_KEYS.has(cleanRole)) {
    return { error: '无效的角色名称' };
  }
  const progCount = progressChatCount(chat, chatCount, progressCount);
  const curCountNum = progCount !== undefined && progCount !== null && Number.isFinite(Number(progCount))
    ? Math.floor(Number(progCount))
    : null;
  const relRoot = obj(obj(stat)['关系列表']);
  const completedRows = parseStoryArcCompleted(curStory['已完结']);
  let isOldHero = false;
  let targetSeason = 1;
  let isPromote = false;
  let heroSource = '';
  if (cleanRole) {
    const conflict = checkStoryHeroConflict(stat, cleanRole, { curCountNum, eventHooks });
    if (conflict) return { error: conflict };
    const roleKey = canonicalStoryHeroKey(relRoot, completedRows, cleanRole);
    const priorRows = roleKey
      ? completedRows.filter((c) => canonicalStoryHeroKey(relRoot, completedRows, c.hero) === roleKey)
      : [];
    if (priorRows.length > 0) {
      isOldHero = true;
      let maxSeason = 1;
      for (let j = priorRows.length - 1; j >= 0; j -= 1) {
        if (priorRows[j].season > maxSeason) maxSeason = priorRows[j].season;
        if (!heroSource && priorRows[j].source) heroSource = priorRows[j].source;
      }
      const cd = getStorySeasonCooldown(maxSeason, DATA.questBoard?.storyArc);
      const latest = priorRows[priorRows.length - 1];
      const gapDays = sameEraGapDays(latest.date, worldDay(stat));
      isPromote = !cd.retired && gapDays !== null && gapDays >= cd.reqDays;
      targetSeason = isPromote ? cd.nextSeason : maxSeason;
    }
    const existingOmen = parseStoryArcOmen(curStory['前兆'], { chatCount: curCountNum, chat });
    const sameOmenHero = Boolean(
      existingOmen
      && existingOmen.kind === '擦肩'
      && existingOmen.heroName
      && (existingOmen.heroName === cleanRole || (roleKey && canonicalStoryHeroKey(relRoot, completedRows, existingOmen.heroName) === roleKey)),
    );
    if (sameOmenHero && !cleanTheme && (!isOldHero || existingOmen.season === targetSeason)) {
      const wakeRes = wakeStoryOmenRequest(stat, { chatCount, progressCount, chat, eventHooks });
      if (wakeRes && !wakeRes.error && !wakeRes.skip) {
        return {
          ...wakeRes,
          mergedOmenWake: true,
          resolvedRoleName: existingOmen.heroName || cleanRole,
        };
      }
      return wakeRes;
    }
  }
  const next = draft(stat);
  const board = ensureBoard(next);
  const storyObj = obj(board[STORY_ARC_BOARD_KEY]);
  const pend = {};
  if (cleanRole) pend['角色名'] = cleanRole;
  if (cleanTheme) pend['题材倾向'] = cleanTheme;
  if (isOldHero && targetSeason >= 2) pend['季数'] = targetSeason;
  if (isOldHero && heroSource) pend['来源'] = heroSource;
  if (curCountNum !== null) {
    pend['消息数'] = curCountNum;
  } else {
    pend['消息数'] = 0;
  }
  storyObj['待开启'] = pend;
  if (storyObj['前兆'] && typeof storyObj['前兆'] === 'object' && !Array.isArray(storyObj['前兆']) && Object.prototype.hasOwnProperty.call(storyObj['前兆'], '续接消息数')) {
    const nextOmen = { ...storyObj['前兆'] };
    delete nextOmen['续接消息数'];
    storyObj['前兆'] = nextOmen;
  }
  writeCleanStoryArc(board, storyObj);
  const relKey = cleanRole ? resolveHeroRelationKey(relRoot, cleanRole) : '';
  const relObj = relKey ? obj(relRoot[relKey]) : null;
  const inRelations = Boolean(relKey && relObj && relObj['_隐藏'] !== true);
  const heroPresent = Boolean(inRelations && relObj['在场'] === true);
  const isOrigOldHero = isOldHero && heroSource === '原创';
  const doneMsg = !cleanRole
    ? '已预约在当前区域开启新剧情篇章'
    : (isOldHero
      ? (isPromote ? `已预约为「${cleanRole}」开启第 ${targetSeason} 季剧情篇章` : `已预约为「${cleanRole}」开启同阶段续篇`)
      : `已预约围绕「${cleanRole}」开启剧情篇章`);
  return {
    stat: next,
    done: doneMsg,
    draftText: isOrigOldHero
      ? (!heroPresent ? buildStoryReunionDraft(cleanRole) : '')
      : (cleanRole && !inRelations ? buildStoryRoleInquiryDraft(cleanRole) : ''),
    needsKeywordTrigger: Boolean(cleanRole && !inRelations && !isOrigOldHero),
  };
}

/** 取消启幕台待开启预约。 */
export function cancelStoryArcRequest(stat) {
  const curStory = readStoryArcNode(stat);
  if (!curStory['待开启']) return { skip: true };
  const next = draft(stat);
  const board = ensureBoard(next);
  const storyObj = obj(board[STORY_ARC_BOARD_KEY]);
  delete storyObj['待开启'];
  writeCleanStoryArc(board, storyObj);
  return { stat: next, done: '已取消本次剧情篇章预约' };
}

/** 切换剧情前兆锁定状态（锁定后换区与重扫保留）。 */
export function toggleStoryOmenLock(stat) {
  const curStory = readStoryArcNode(stat);
  const omen = parseStoryArcOmen(curStory['前兆']);
  if (!omen) return { error: '当前没有可锁定的剧情前兆' };
  const next = draft(stat);
  const board = ensureBoard(next);
  const storyObj = obj(board[STORY_ARC_BOARD_KEY]);
  const nextLocked = !omen.locked;
  storyObj['前兆'] = { ...obj(storyObj['前兆']), 锁定: nextLocked };
  writeCleanStoryArc(board, storyObj);
  return {
    stat: next,
    locked: nextLocked,
    done: nextLocked ? `已锁定剧情前兆「${omen.title}」` : `已取消锁定「${omen.title}」`,
  };
}

/** 手动忽略并清除当前剧情前兆（擦肩前兆同步记入 已偶遇区 防同城复刷）。 */
export function dismissStoryOmen(stat) {
  const curStory = readStoryArcNode(stat);
  if (!curStory['前兆']) return { skip: true };
  const omen = parseStoryArcOmen(curStory['前兆']);
  const next = draft(stat);
  const board = ensureBoard(next);
  const storyObj = obj(board[STORY_ARC_BOARD_KEY]);
  if (omen && omen.kind === '擦肩' && omen.location) {
    pushVisitedStoryRegion(storyObj, omen.location);
  }
  delete storyObj['前兆'];
  writeCleanStoryArc(board, storyObj);
  return { stat: next, done: '已略过当前剧情前兆' };
}

/** 请求自然收束当前剧情篇章（或取消待收束标记），下一轮由模型体面写出分道/淡出并归档。 */
export function requestStoryArcWrap(stat, { cancel = false } = {}) {
  const curStory = readStoryArcNode(stat);
  const active = parseActiveStoryArc(curStory['进行中']);
  if (!active) return { error: '当前没有进行中的剧情篇章' };
  const wantWrap = !cancel;
  if (active.pendingWrap === wantWrap) return { skip: true };
  const next = draft(stat);
  const board = ensureBoard(next);
  const storyObj = obj(board[STORY_ARC_BOARD_KEY]);
  const actObj = obj(storyObj['进行中']);
  if (wantWrap) actObj['待收束'] = true;
  else actObj['待收束'] = false;
  storyObj['进行中'] = actObj;
  writeCleanStoryArc(board, storyObj);
  return {
    stat: next,
    done: wantWrap
      ? `已预约中断「${active.title}」，下一回合将体面分道并收尾`
      : `已取消「${active.title}」的中断预约`,
  };
}

/** 立即静默移除当前进行中的剧情篇章（兜底逃生舱：不归档、不触发间章静默，同步记入 已偶遇区 防原地复活）。 */
export function removeActiveStoryArc(stat) {
  const curStory = readStoryArcNode(stat);
  const active = parseActiveStoryArc(curStory['进行中']);
  if (!active) return { skip: true };
  const next = draft(stat);
  const board = ensureBoard(next);
  const storyObj = obj(board[STORY_ARC_BOARD_KEY]);
  if (active.location) {
    pushVisitedStoryRegion(storyObj, active.location);
  }
  delete storyObj['进行中'];
  writeCleanStoryArc(board, storyObj);
  return { stat: next, done: `已删除剧情篇章「${active.title}」` };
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
export function disableCharacterBond(stat, characterName, { chatCount = null, progressCount = null, chat = null } = {}) {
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
      const progCount = progressChatCount(chat, chatCount, progressCount);
      if (progCount !== undefined && progCount !== null && Number.isFinite(Number(progCount))) {
        const curCountNum = Math.floor(Number(progCount));
        const wrap = (DATA.questBoard && Number(DATA.questBoard.bond50InterludeWrap)) || 2;
        const wrapTarget = curCountNum + wrap;
        applyBondInterludeAction(board, { mode: 'wrap', until: wrapTarget }, progCount);
        bondObj['已结算间章'] = { 角色: name, 档位: 50, 至消息数: Math.max(wrapTarget, curCountNum + 1) };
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
  if (bondObj['已结算间章'] && safeStr(bondObj['已结算间章']['角色']).trim() === name) {
    delete bondObj['已结算间章'];
  }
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

/** 标记单个角色为「已退场」归档（不改已有 解锁50 / 结案100 记录，同步清理 进行中 / 待开启，退场期间跳过 50 硬锁与世界书回喂）。 */
export function departCharacterBond(stat, characterName, { chatCount = null, progressCount = null, chat = null } = {}) {
  const name = safeStr(characterName).trim();
  if (!name || BOND_UNSAFE_KEYS.has(name)) {
    return { error: '未指定要标记退场的角色' };
  }
  const next = draft(stat);
  const board = ensureBoard(next);
  const bondObj = obj(board['羁绊']);
  const departed = cleanBondList(bondObj['已退场']);
  if (!departed.includes(name)) departed.push(name);
  bondObj['已退场'] = departed;
  const disabled = cleanBondList(bondObj['已关闭']);
  if (disabled.includes(name)) {
    bondObj['已关闭'] = disabled.filter((n) => n !== name);
  }

  const active = parseActiveBondTask(bondObj['进行中']);
  if (active && active.character === name) {
    delete bondObj['进行中'];
    if (active.tier === 50) {
      const progCount = progressChatCount(chat, chatCount, progressCount);
      if (progCount !== undefined && progCount !== null && Number.isFinite(Number(progCount))) {
        const curCountNum = Math.floor(Number(progCount));
        const wrap = (DATA.questBoard && Number(DATA.questBoard.bond50InterludeWrap)) || 2;
        const wrapTarget = curCountNum + wrap;
        applyBondInterludeAction(board, { mode: 'wrap', until: wrapTarget }, progCount);
        bondObj['已结算间章'] = { 角色: name, 档位: 50, 至消息数: Math.max(wrapTarget, curCountNum + 1) };
      }
    }
  }
  if (bondObj['待开启'] && safeStr(bondObj['待开启']['角色']).trim() === name) {
    delete bondObj['待开启'];
  }
  writeCleanBond(board, bondObj);
  // 同步清理该退场角色未启动的剧情篇章待开启与擦肩前兆续接标记
  const storyObj = board[STORY_ARC_BOARD_KEY];
  if (storyObj && typeof storyObj === 'object' && !Array.isArray(storyObj)) {
    const relRoot = obj(obj(next)['关系列表']);
    const completedRows = parseStoryArcCompleted(storyObj['已完结']);
    const depKey = canonicalStoryHeroKey(relRoot, completedRows, name);
    const sameDep = (other) => {
      const o = safeStr(other).trim();
      if (!o) return false;
      return o === name || (depKey && canonicalStoryHeroKey(relRoot, completedRows, o) === depKey);
    };
    let storyDirty = false;
    const pend = parseStoryArcPending(storyObj['待开启']);
    if (pend && pend.roleName && sameDep(pend.roleName)) {
      delete storyObj['待开启'];
      storyDirty = true;
    }
    const om = parseStoryArcOmen(storyObj['前兆']);
    if (om && om.heroName && sameDep(om.heroName) && Object.prototype.hasOwnProperty.call(obj(storyObj['前兆']), '续接消息数')) {
      const nextOmen = { ...obj(storyObj['前兆']) };
      delete nextOmen['续接消息数'];
      storyObj['前兆'] = nextOmen;
      storyDirty = true;
    }
    if (storyDirty) writeCleanStoryArc(board, storyObj);
  }
  return { stat: next, done: `已将「${name}」归档为已退场` };
}

/** 从「已退场」归档恢复角色，自动无缝衔接原 50/100 里程碑进度。 */
export function restoreDepartedCharacterBond(stat, characterName) {
  const name = safeStr(characterName).trim();
  if (!name || BOND_UNSAFE_KEYS.has(name)) {
    return { error: '未指定要恢复的角色' };
  }
  const curBond = readBondNode(stat);
  const departed = cleanBondList(curBond['已退场']);
  if (!departed.includes(name)) return { skip: true };
  const next = draft(stat);
  const board = ensureBoard(next);
  const bondObj = obj(board['羁绊']);
  bondObj['已退场'] = departed.filter((n) => n !== name);
  if (bondObj['已结算间章'] && safeStr(bondObj['已结算间章']['角色']).trim() === name) {
    delete bondObj['已结算间章'];
  }
  writeCleanBond(board, bondObj);
  return { stat: next, done: `已恢复「${name}」的退场归档` };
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
export function abandonActiveBondQuest(stat, { chatCount = null, progressCount = null, chat = null } = {}) {
  const curBond = readBondNode(stat);
  const active = parseActiveBondTask(curBond['进行中']);
  if (!active) return { skip: true };
  const next = draft(stat);
  const board = ensureBoard(next);
  const bondObj = obj(board['羁绊']);
  delete bondObj['进行中'];
  if (active.tier === 50) {
    const progCount = progressChatCount(chat, chatCount, progressCount);
    if (progCount !== undefined && progCount !== null && Number.isFinite(Number(progCount))) {
      const wrap = (DATA.questBoard && Number(DATA.questBoard.bond50InterludeWrap)) || 2;
      applyBondInterludeAction(board, { mode: 'wrap', until: Math.floor(Number(progCount)) + wrap }, progCount);
    }
  }
  writeCleanBond(board, bondObj);
  return { stat: next, done: `已中止「${active.character}」当前进行中的羁绊任务` };
}

/** 统一检查是否存在待执行的后台维护项（供 runtime.js 与 panel.js 复用单一真源）。 */
export function hasPendingMaintenance(
  stat,
  { floor, chatCount, progressCount, chat, historyStats, lastIsAssistant, geoData, customQuietZones = null, eventHooks, defaultGenPrefs, seedGenPrefs, bondLockEnabled = true, bondRewardPrefs = null, clueHighlightEnabled = null, rewardScale = null } = {},
) {
  if (questRescanDone(stat, floor, chatCount, { chat, lastIsAssistant, progressCount })) return true;
  if (hasAiRemovedClosedEntries(stat, { chat, historyStats })) return true;
  if (hasClosedQuestLeftovers(stat, { chat, historyStats, eventHooks })) return true;
  const board = boardNode(stat);
  if (board['列表'] && needsQuestAcceptedRecord(stat)) return true;
  if (needsProvinceRegionRefine(stat, { geoData })) return true;
  if (hasMalformedDiaryContainer(stat)) return true;
  if (hasNotesMaintenance(stat, { eventHooks })) return true;
  if (hasLoreMaintenance(stat, { chat, historyStats })) return true;
  if (hasExpiredAftermath(stat)) return true;
  if (hasExpiredOnceFocus(stat, { floor, chatCount, progressCount, chat, lastIsAssistant })) return true;
  if (hasExpiredDirectorLeads(stat, { chatCount, progressCount, chat, eventHooks })) return true;
  if (hasExpiredReceipts(stat, { chat, chatCount, progressCount, lastIsAssistant })) return true;
  if (hasMalformedGenPrefs(stat)) return true;
  if (shouldSeedBoardGenPrefs(stat, { defaultGenPrefs, seedGenPrefs })) return true;
  if (hasClueHighlightSyncNeeded(stat, clueHighlightEnabled)) return true;
  if (hasRewardScaleSyncNeeded(stat, rewardScale)) return true;
  const progCount = progressChatCount(chat, chatCount, progressCount);
  const resolvedPrev = findImmediatePrevStat(stat, { chat, historyStats });
  if (computeStoryArcMaintenance(stat, { prevStat: resolvedPrev, chatCount: progCount, lastIsAssistant, chat, eventHooks }).changed) {
    return true;
  }
  if (computeBondMaintenance(stat, { prevStat: resolvedPrev, chatCount: progCount, eventHooks, bondLockEnabled, bondRewardPrefs }).changed) {
    return true;
  }
  return false;
}

/** 合并后台维护：按序执行清重扫 → 补捕 AI 直删结案回执 → 扫完结残留 → 登记曾接取 → 细化省级区域 → 归一化异常日记容器 → 清过期词条 → 清过期关注方向 → 清过期导演引信 → 清已阅过期回执 → 羁绊状态维护与间章动态延展，无改动时返回 { skip: true }。 */
export function maintainQuestBoard(
  stat,
  { floor, chatCount, progressCount, chat, historyStats, lastIsAssistant, geoData, customQuietZones = null, eventHooks, defaultGenPrefs, seedGenPrefs, bondLockEnabled = true, bondRewardPrefs = null, clueHighlightEnabled = null, rewardScale = null } = {},
) {
  const resolvedPrevStat = findImmediatePrevStat(stat, { chat, historyStats });
  let cur = stat;
  let changed = false;
  let rescanCleared = false;
  if (questRescanDone(cur, floor, chatCount, { chat, lastIsAssistant, progressCount })) {
    cur = clearQuestRescan(cur, {
      refundIfQuietOrNoLoc: true,
      prevStat: findImmediatePrevFloorStat(cur, { chat, historyStats }),
      geoData,
      customQuietZones,
      eventHooks,
    }).stat;
    changed = true;
    rescanCleared = true;
  }
  const prevInterludeBeforeSweep = parseDirectorInterludeUntil(boardNode(cur)['导演状态']).until;
  if (hasAiRemovedClosedEntries(cur, { chat, historyStats, prevStat: resolvedPrevStat })) {
    const capRes = captureAiRemovedReceipts(cur, { chat, historyStats, chatCount, progressCount, prevStat: resolvedPrevStat });
    if (capRes && capRes.stat) {
      cur = capRes.stat;
      changed = true;
    }
  }
  if (hasClosedQuestLeftovers(cur, { chat, historyStats, eventHooks })) {
    cur = sweepClosedQuests(cur, { chat, historyStats, chatCount, progressCount, prevStat: resolvedPrevStat, eventHooks }).stat;
    changed = true;
  }
  const progCountForStory = progressChatCount(chat, chatCount, progressCount);
  const storyPlan = computeStoryArcMaintenance(cur, {
    prevStat: resolvedPrevStat,
    chatCount: progCountForStory,
    lastIsAssistant,
    chat,
    eventHooks,
  });
  if (storyPlan.changed) {
    const next = draft(cur);
    const nextBoard = ensureBoard(next);
    if (storyPlan.storyChanged) {
      if (storyPlan.nextStory) nextBoard[STORY_ARC_BOARD_KEY] = storyPlan.nextStory;
      else delete nextBoard[STORY_ARC_BOARD_KEY];
    }
    if (storyPlan.interludeAction) {
      applyStoryArcInterludeAction(nextBoard, storyPlan.interludeAction, progCountForStory);
    }
    cur = next;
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
  const focusOpts = { floor, chatCount, progressCount, chat, lastIsAssistant, rescanCleared };
  if (hasExpiredOnceFocus(cur, focusOpts)) {
    cur = clearExpiredOnceFocus(cur, focusOpts).stat;
    changed = true;
  }
  if (hasExpiredDirectorLeads(cur, { chatCount, progressCount, chat, eventHooks })) {
    cur = sweepExpiredDirectorLeads(cur, { chatCount, progressCount, chat, eventHooks }).stat;
    changed = true;
  }
  if (hasExpiredReceipts(cur, { chat, chatCount, progressCount, lastIsAssistant })) {
    cur = sweepExpiredReceipts(cur, { chat, chatCount, progressCount, lastIsAssistant }).stat;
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
  if (hasClueHighlightSyncNeeded(cur, clueHighlightEnabled)) {
    const hlRes = syncClueHighlightPrefToBoard(cur, clueHighlightEnabled);
    if (hlRes && hlRes.stat) {
      cur = hlRes.stat;
      changed = true;
    }
  }
  if (hasRewardScaleSyncNeeded(cur, rewardScale)) {
    const rsRes = syncRewardScalePrefToBoard(cur, rewardScale);
    if (rsRes && rsRes.stat) {
      cur = rsRes.stat;
      changed = true;
    }
  }
  const progCountForBond = progressChatCount(chat, chatCount, progressCount);
  const bondPlan = computeBondMaintenance(cur, {
    prevStat: resolvedPrevStat,
    chatCount: progCountForBond,
    eventHooks,
    bondLockEnabled,
    bondRewardPrefs,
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
      applyBondInterludeAction(nextBoard, bondPlan.interludeAction, progCountForBond);
    }
    if (Object.keys(nextBoard).length === 0) {
      delete next['事件'][BOARD_KEY];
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
