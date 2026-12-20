// 独立剧情篇章（他者成长弧光）写操作模块（从 src/actions/bondAndMaintain.js 拆分）。

import { DATA } from '../data.js';
import {
  boardNode,
  progressChatCount,
  worldDay,
} from '../state.js';
import {
  BOND_UNSAFE_KEYS,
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
import {
  obj,
  safeStr,
  draft,
  ensureBoard,
} from './draft.js';
import {
  parseDirectorInterludeUntil,
  deferLeadPastInterlude,
} from './director.js';

function cleanDepartedList(raw) {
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

export function writeCleanStoryArc(board, storyObj) {
  const keys = Object.keys(storyObj || {}).filter((k) => !STORY_ARC_UNSAFE_KEYS.has(k));
  if (keys.length === 0) {
    delete board[STORY_ARC_BOARD_KEY];
  } else {
    board[STORY_ARC_BOARD_KEY] = storyObj;
  }
}

export function applyStoryArcInterludeAction(board, action, chatCount) {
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
  const departedList = cleanDepartedList(bondNode['已退场']);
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
