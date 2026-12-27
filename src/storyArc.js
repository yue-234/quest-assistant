// 剧情篇章（他者成长弧光 · 极简三拍）只读解析、防剧透视图与后台幂等维护推算。

import { DATA } from './data.js';
import { parseActiveBondTask, parsePendingBondStart, readBondNode } from './bond.js';
import { sameEraGapDays } from '../shared/calendar.js';
import { lastNonSystemIsAssistant } from '../shared/chatCount.js';
import { getStorySeasonCooldown, parseOptionalStorySource } from '../shared/storySeason.js';
import { ARC_ID_RE } from '../shared/diaryMatch.js';
import {
  boardNode,
  normalizeDay,
  obj,
  safeStr,
  stripQuestBackendTags,
  stripTaskTitle,
  text,
  worldDay,
} from './state/common.js';
import { findDiaryIndex } from './state/diaryReceipts.js';

export const STORY_ARC_BOARD_KEY = '剧情';
export const STORY_ARC_STAGES = ['起势', '变局', '终局'];
export const STORY_ARC_UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const HERO_NAME_SEP_RE = /[·•・‧･.\s]/;
const HERO_NAME_SEP_HEAD_RE = /^[·•・‧･.\s]/;

/** 在对象映射中解析主角键名：精确命中优先，否则仅允许 >=2 字无分隔符简称唯一命中带间隔号/空格前缀键。 */
export function resolveHeroRelationKey(relRoot, heroName) {
  if (!relRoot || typeof relRoot !== 'object' || Array.isArray(relRoot)) return '';
  const name = safeStr(heroName).trim();
  if (!name || STORY_ARC_UNSAFE_KEYS.has(name)) return '';
  if (
    Object.prototype.hasOwnProperty.call(relRoot, name)
    && relRoot[name]
    && typeof relRoot[name] === 'object'
    && !Array.isArray(relRoot[name])
  ) {
    return name;
  }
  if (name.length < 2 || HERO_NAME_SEP_RE.test(name)) return '';
  let matched = '';
  for (const key of Object.keys(relRoot)) {
    if (!key || STORY_ARC_UNSAFE_KEYS.has(key)) continue;
    const val = relRoot[key];
    if (!val || typeof val !== 'object' || Array.isArray(val)) continue;
    if (key.length <= name.length || !key.startsWith(name)) continue;
    if (!HERO_NAME_SEP_HEAD_RE.test(key.slice(name.length, name.length + 1))) continue;
    if (matched) return '';
    matched = key;
  }
  return matched;
}

function storyArcConfig() {
  const cfg = DATA.questBoard && DATA.questBoard.storyArc;
  return {
    maxActive: Number(cfg?.maxActive) || 1,
    awayAdvanceDays: Number(cfg?.awayAdvanceDays) || 10,
    pendingExpireMessages: Number(cfg?.pendingExpireMessages) || 6,
    encounterCooldownMessages: Number(cfg?.encounterCooldownMessages) || 20,
    maxCompleted: Number(cfg?.maxCompleted) || 36,
    maxSeasons: Math.max(1, Math.floor(Number(cfg?.maxSeasons) || 3)),
    newTownOmenChance: Number.isFinite(Number(cfg?.newTownOmenChance)) ? Number(cfg.newTownOmenChance) : 0.35,
    reunionCooldownDays: cfg?.reunionCooldownDays,
    reunionCooldownMessages: cfg?.reunionCooldownMessages,
  };
}

export function parseStorySeason(raw) {
  const maxS = storyArcConfig().maxSeasons;
  const n = Number(raw);
  if (Number.isFinite(n) && n >= 1) return Math.min(maxS, Math.floor(n));
  return 1;
}

/** 归一化主角归并键：优先映射 /关系列表 规范键，否则允许 >=2 字无分隔符简称唯一匹配已完结带间隔号全名。 */
export function canonicalStoryHeroKey(relRoot, completedRows, rawName) {
  const name = safeStr(rawName).trim();
  if (!name || STORY_ARC_UNSAFE_KEYS.has(name)) return '';
  const rk = resolveHeroRelationKey(relRoot, name);
  if (rk) return rk;
  if (name.length >= 2 && !HERO_NAME_SEP_RE.test(name) && Array.isArray(completedRows)) {
    const fullSet = new Set();
    for (const c of completedRows) {
      const h = safeStr(c && (c.hero ?? c['主角名'] ?? c['主角'])).trim();
      if (h && HERO_NAME_SEP_RE.test(h)) fullSet.add(h);
    }
    let hit = '';
    for (const full of fullSet) {
      if (full.length <= name.length || !full.startsWith(name)) continue;
      if (!HERO_NAME_SEP_HEAD_RE.test(full.slice(name.length, name.length + 1))) continue;
      if (hit) return name;
      hit = full;
    }
    if (hit) return hit;
  }
  return name;
}

export function normalizeStoryStage(raw) {
  const s = safeStr(raw).trim();
  if (/终局|终幕|结局|收束|最终/.test(s)) return '终局';
  if (/变局|转折|深入|二幕|中段/.test(s)) return '变局';
  return '起势';
}

export function normalizeStorySource(raw) {
  return /世界书|既有|原版|同伴/.test(safeStr(raw).trim()) ? '世界书' : '原创';
}

/** 读取 /事件/任务情报板/剧情 原始对象（非对象时返回空对象）。 */
export function readStoryArcNode(stat) {
  const board = boardNode(stat);
  const raw = board[STORY_ARC_BOARD_KEY];
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  return raw;
}

/** 解析进行中的剧情篇章（含后台字段供维护与状态变更比对）。 */
export function parseActiveStoryArc(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = obj(raw);
  const rawTitle = safeStr(r['标题']).trim();
  const title = stripQuestBackendTags(rawTitle) || rawTitle;
  const h = obj(r['主角']);
  const heroName = safeStr(h['姓名'] || h['名字'] || r['主角名']).trim();
  if (!title && !heroName) return null;
  const id = safeStr(r['id'] || r['编号']).trim() || 'arc_cur';
  const rank = safeStr(r['等级']).trim() || 'B';
  const stage = normalizeStoryStage(r['阶段']);
  const season = parseStorySeason(r['季数']);
  const location = safeStr(r['地点']).trim();
  const updatedRaw = safeStr(r['更新日']).trim();
  const updatedDay = normalizeDay(updatedRaw) || updatedRaw;
  const rawRecaps = r['纪要'];
  const recaps = Array.isArray(rawRecaps)
    ? rawRecaps.map((x) => safeStr(x).trim()).filter(Boolean).slice(-4)
    : (safeStr(rawRecaps).trim() ? [safeStr(rawRecaps).trim()] : []);
  return {
    id,
    title: title || `${heroName}的篇章`,
    rank,
    stage,
    season,
    location,
    updatedDay,
    hero: {
      name: heroName || '无名主角',
      source: normalizeStorySource(h['来源'] || r['来源']),
      identity: safeStr(h['身份']).trim(),
      obsession: safeStr(h['执念']).trim(),
      impression: safeStr(h['印象']).trim(),
    },
    situation: safeStr(r['现状']).trim(),
    recaps,
    away: r['分道'] === true,
    pendingWrap: r['待收束'] === true,
  };
}

/** 解析轻量剧情前兆（支持旅途擦肩扩展字段与续接唤醒窗口）。 */
export function parseStoryArcOmen(raw, { chatCount = null, lastIsAssistant = null, chat = null } = {}) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = obj(raw);
  const rawTitle = safeStr(r['标题']).trim();
  const title = stripQuestBackendTags(rawTitle) || rawTitle;
  const hook = safeStr(r['引子']).trim();
  const heroName = safeStr(r['主角名'] || r['主角']).trim();
  if (!title && !hook) return null;
  const kind = safeStr(r['形态']).trim();
  const season = parseStorySeason(r['季数']);
  const source = season >= 2 ? parseOptionalStorySource(r['来源']) : normalizeStorySource(r['来源']);
  const alias = safeStr(r['称呼']).trim();
  const rawClues = Array.isArray(r['特征词'])
    ? r['特征词']
    : (safeStr(r['特征词']).trim() ? safeStr(r['特征词']).trim().split(/[、,，/\s]+/) : []);
  const clues = rawClues
    .map((x) => safeStr(x).trim())
    .filter((x) => x.length >= 2 && x.length <= 6)
    .slice(0, 4);
  const rawMsg = safeStr(r['消息数']).trim();
  const msgCount = rawMsg !== '' && Number.isFinite(Number(rawMsg)) ? Math.floor(Number(rawMsg)) : null;
  const rawWake = safeStr(r['续接消息数']).trim();
  const wakeMsgCount = rawWake !== '' && Number.isFinite(Number(rawWake)) ? Math.floor(Number(rawWake)) : null;
  const expireSpan = storyArcConfig().pendingExpireMessages;
  const curCount = chatCount !== null && chatCount !== undefined && Number.isFinite(Number(chatCount))
    ? Math.floor(Number(chatCount))
    : null;
  const effLastIsAssistant = typeof lastIsAssistant === 'boolean'
    ? lastIsAssistant
    : (Array.isArray(chat) ? lastNonSystemIsAssistant(chat) : null);
  const curTurnBase = curCount !== null
    ? (effLastIsAssistant === true ? Math.max(0, curCount - 1) : curCount)
    : null;
  const wakeExpired = Boolean(curTurnBase !== null && wakeMsgCount !== null && curTurnBase > wakeMsgCount + expireSpan);
  const wakeActive = Boolean(wakeMsgCount !== null && !wakeExpired);
  const justMet = Boolean(
    kind === '擦肩'
    && !wakeActive
    && msgCount !== null
    && curTurnBase !== null
    && curTurnBase <= msgCount + 2,
  );
  return {
    id: safeStr(r['id'] || r['编号']).trim(),
    title: title || (kind === '擦肩' ? (alias || '旅途偶遇') : (heroName ? `${heroName}的传闻` : '未知前兆')),
    rank: safeStr(r['等级']).trim() || 'B',
    source,
    kind,
    season,
    heroName,
    alias,
    location: safeStr(r['地点']).trim(),
    hook,
    clues,
    msgCount,
    wakeMsgCount,
    wakeExpired,
    wakeActive,
    justMet,
    locked: r['锁定'] === true,
  };
}

/** 将已触发擦肩/移除的城镇名去重写入纯前端维护数组 `已偶遇区`（上限 12）。 */
export function pushVisitedStoryRegion(storyObj, loc) {
  if (!storyObj || typeof storyObj !== 'object' || Array.isArray(storyObj)) return false;
  const cleanLoc = safeStr(loc).trim();
  const hasRaw = Object.prototype.hasOwnProperty.call(storyObj, '已偶遇区');
  const rawArr = Array.isArray(storyObj['已偶遇区']) ? storyObj['已偶遇区'] : [];
  const next = [];
  for (const item of rawArr) {
    const s = safeStr(item).trim();
    if (s && !next.includes(s)) next.push(s);
  }
  if (cleanLoc && !next.includes(cleanLoc)) next.push(cleanLoc);
  const trimmed = next.slice(-12);
  if (trimmed.length === 0) {
    if (hasRaw) {
      delete storyObj['已偶遇区'];
      return true;
    }
    return false;
  }
  const same = hasRaw
    && Array.isArray(storyObj['已偶遇区'])
    && storyObj['已偶遇区'].length === trimmed.length
    && storyObj['已偶遇区'].every((v, idx) => v === trimmed[idx]);
  if (same) return false;
  storyObj['已偶遇区'] = trimmed;
  return true;
}

/** 解析前端启幕台预约（待开启）。 */
export function parseStoryArcPending(raw, { chatCount = null } = {}) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = obj(raw);
  const rawMsg = safeStr(r['消息数']).trim();
  const msgCount = rawMsg !== '' && Number.isFinite(Number(rawMsg)) ? Math.floor(Number(rawMsg)) : null;
  const roleName = safeStr(r['角色名'] || r['角色']).trim();
  const theme = safeStr(r['题材倾向'] || r['方向']).trim();
  if (!roleName && !theme && msgCount === null) return null;
  const expireSpan = storyArcConfig().pendingExpireMessages;
  const curCount = chatCount !== null && chatCount !== undefined && Number.isFinite(Number(chatCount))
    ? Math.floor(Number(chatCount))
    : null;
  const expired = Boolean(curCount !== null && msgCount !== null && curCount > msgCount + expireSpan);
  const season = parseStorySeason(r['季数']);
  const source = parseOptionalStorySource(r['来源']);
  return { roleName, theme, msgCount, season, source, expired };
}

/** 解析已完结剧情篇章简史。 */
export function parseStoryArcCompleted(raw) {
  if (!Array.isArray(raw)) return [];
  const cap = storyArcConfig().maxCompleted;
  const out = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const r = obj(item);
    const rawTitle = safeStr(r['标题']).trim();
    const title = stripQuestBackendTags(rawTitle) || rawTitle;
    const hero = safeStr(r['主角名'] || r['主角']).trim();
    if (!title && !hero) continue;
    const rawDate = safeStr(r['结案日'] || r['日期']).trim();
    const closedMsgRaw = r['结案消息数'];
    const closedMsgNum = closedMsgRaw !== '' && closedMsgRaw !== null && closedMsgRaw !== undefined
      ? Number(closedMsgRaw)
      : NaN;
    out.push({
      id: safeStr(r['id'] || r['编号']).trim(),
      title,
      hero,
      source: parseOptionalStorySource(r['来源']),
      season: parseStorySeason(r['季数']),
      location: safeStr(r['地点'] || r['区域']).trim(),
      ending: safeStr(r['结局']).trim(),
      date: normalizeDay(rawDate) || rawDate,
      closedMsgCount: Number.isFinite(closedMsgNum) && closedMsgNum >= 0 ? Math.floor(closedMsgNum) : null,
    });
  }
  return out.slice(-cap);
}

/** 解析一次性幂等间章水印。 */
export function parseStoryArcSettledInterlude(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = obj(raw);
  const id = safeStr(r['id'] || r['编号']).trim();
  const untilRaw = r['至消息数'];
  const untilMsg = Number.isFinite(Number(untilRaw)) ? Math.floor(Number(untilRaw)) : null;
  if (!id || untilMsg === null) return null;
  return { id, untilMsg };
}

/** 判断某标题是否属于新版剧情篇章（用于防模型手滑双写 /任务列表 时的 4 处守卫）。 */
export function isStoryArcTitle(stat, title) {
  const clean = stripQuestBackendTags(safeStr(title).trim()) || safeStr(title).trim();
  if (!clean) return false;
  const norm = stripTaskTitle(clean);
  const node = readStoryArcNode(stat);
  const active = parseActiveStoryArc(node['进行中']);
  const omen = parseStoryArcOmen(node['前兆']);
  const completed = parseStoryArcCompleted(node['已完结']);
  const candidates = [];
  if (active && active.title) candidates.push(active.title);
  if (omen && omen.title) candidates.push(omen.title);
  for (const c of completed) {
    if (c.title) candidates.push(c.title);
  }
  return candidates.some((cand) => cand === clean || (norm && stripTaskTitle(cand) === norm));
}

/** 判断新版剧情篇章是否正处于终局高潮态（终局 && !分道）。 */
export function isStoryArcClimax(stat) {
  const active = parseActiveStoryArc(readStoryArcNode(stat)['进行中']);
  return Boolean(active && active.stage === '终局' && !active.away);
}

/** 构造点名未出场世界书角色时的自然打听引子句（辅助酒馆扫描关键词加载原版世界书条目）。 */
export function buildStoryRoleInquiryDraft(roleName) {
  const name = safeStr(roleName).trim();
  if (!name) return '';
  return `向旁人打听关于${name}的近况与动向。`;
}

/** 构造续开离场原创往季主角时的重逢引子句。 */
export function buildStoryReunionDraft(roleName) {
  const name = safeStr(roleName).trim();
  if (!name) return '';
  return `打听一下曾分道独行的${name}近来在哪一带活动。`;
}

/** 构造擦肩过客的无名安全打听句（第 1 季严禁回退未公开真名；第 2/3 季老熟人重逢直接带出角色名）。 */
export function buildStoryOmenWakeDraft(omen) {
  if (!omen) return '';
  if (omen.kind !== '擦肩') return buildStoryOmenEngageDraft(omen);
  const isReunion = Number(omen.season) >= 2 && Boolean(safeStr(omen.heroName).trim());
  const target = isReunion
    ? safeStr(omen.heroName).trim()
    : (safeStr(omen.alias).trim() || '那位过客');
  const loc = safeStr(omen.location).trim();
  if (isReunion) {
    return loc
      ? `去打听一下先前在${loc}重逢的${target}的下落。`
      : `去打听一下先前重逢的${target}的下落。`;
  }
  return loc
    ? `去打听一下先前在${loc}遇见的${target}的下落。`
    : `去打听一下先前遇见的${target}的下落。`;
}

/** 构造主动切入当前前兆的自然引子句。 */
export function buildStoryOmenEngageDraft(omen) {
  if (!omen) return '';
  if (omen.kind === '擦肩') return buildStoryOmenWakeDraft(omen);
  const target = safeStr(omen.heroName).trim() || safeStr(omen.title).trim();
  if (!target) return '';
  return omen.heroName
    ? `顺着风声去打听${omen.heroName}的下落与近况。`
    : `去打听一下「${omen.title}」的风声。`;
}

function resolveStoryEventHooks(stat, eventHooks) {
  const board = boardNode(stat);
  for (const raw of [eventHooks, board['事件链配置']]) {
    let parsed = raw;
    if (typeof parsed === 'string') {
      try { parsed = JSON.parse(parsed); } catch { parsed = null; }
    }
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed;
    }
  }
  return null;
}

/** 读取剧情篇章当前礼让状态与具体原因（纯只读，绝不修改 stat_data.事件）。 */
export function readStoryArcYieldInfo(stat, { eventHooks = null } = {}) {
  const ev = obj(obj(stat)['事件']);
  if (ev['开启'] === true && ev['结束'] !== true) {
    const title = safeStr(ev['标题'] || ev['名称'] || ev['事件名称']).trim();
    return {
      yielding: true,
      kind: 'mainEvent',
      title,
      label: title ? `主线事件「${title}」` : '原版主线事件',
      checkHint: '若已离开该事件请检查原版事件状态',
    };
  }
  const activeBond = parseActiveBondTask(readBondNode(stat)['进行中']);
  if (activeBond && activeBond.tier === 100) {
    const ch = safeStr(activeBond.character).trim();
    return {
      yielding: true,
      kind: 'bond100',
      title: ch,
      label: ch ? `「${ch}」100 档羁绊终章` : '100 档羁绊终章',
      checkHint: '',
    };
  }
  const hooks = resolveStoryEventHooks(stat, eventHooks);
  if (hooks) {
    for (const [rawId, cfg] of Object.entries(hooks)) {
      const hid = text(rawId).trim();
      if (!hid || STORY_ARC_UNSAFE_KEYS.has(hid)) continue;
      if (!cfg || typeof cfg !== 'object' || Array.isArray(cfg) || cfg.active !== true) continue;
      const st = cfg.story;
      const storyYield = Boolean(st && typeof st === 'object' && !Array.isArray(st) && st.yield === true);
      if (cfg.yieldMainBoard === true || storyYield) {
        const title = safeStr(cfg.title || cfg['标题'] || hid).trim();
        return {
          yielding: true,
          kind: 'eventHook',
          title,
          label: title ? `事件链「${title}」` : '活跃事件链',
          checkHint: '',
        };
      }
    }
  }
  return { yielding: false, kind: '', title: '', label: '', checkHint: '' };
}

/** 判断剧情篇章当前是否应向原版主线事件、活跃事件链礼让声明或 100 档羁绊终章礼让。 */
export function isStoryArcYielding(stat, { eventHooks = null } = {}) {
  return readStoryArcYieldInfo(stat, { eventHooks }).yielding;
}

function collectStoryBlockedChars(stat, eventHooks) {
  const blocked = new Set();
  const parsed = resolveStoryEventHooks(stat, eventHooks);
  if (!parsed) return blocked;
  for (const [rawId, cfg] of Object.entries(parsed)) {
    const hid = text(rawId).trim();
    if (!hid || STORY_ARC_UNSAFE_KEYS.has(hid)) continue;
    if (!cfg || typeof cfg !== 'object' || Array.isArray(cfg) || cfg.active !== true) continue;
    const st = cfg.story;
    if (st && typeof st === 'object' && !Array.isArray(st)) {
      const bc = st.blockCharacters ?? st['屏蔽角色'];
      if (Array.isArray(bc)) {
        for (const ch of bc) {
          const name = safeStr(ch).trim();
          if (name && !STORY_ARC_UNSAFE_KEYS.has(name)) blocked.add(name);
        }
      }
    }
    const bd = cfg.bond;
    if (bd && typeof bd === 'object' && !Array.isArray(bd)) {
      const name = safeStr(bd.character ?? bd['角色']).trim();
      if (name && !STORY_ARC_UNSAFE_KEYS.has(name)) blocked.add(name);
    }
  }
  return blocked;
}

/** 构造前端可安全渲染的剧情篇章视图状态（严格剥离执念/印象/现状等幕后防剧透字段）。 */
export function readStoryArcState(
  stat,
  { chatCount = null, lastIsAssistant = null, chat = null, eventHooks = null, diaryEntries = [] } = {},
) {
  const node = readStoryArcNode(stat);
  const rawActive = parseActiveStoryArc(node['进行中']);
  const yieldInfo = readStoryArcYieldInfo(stat, { eventHooks });
  const yielding = yieldInfo.yielding;
  const effLastIsAssistant = typeof lastIsAssistant === 'boolean'
    ? lastIsAssistant
    : (Array.isArray(chat) ? lastNonSystemIsAssistant(chat) : null);
  const rawOmen = rawActive ? null : parseStoryArcOmen(node['前兆'], { chatCount, lastIsAssistant: effLastIsAssistant });
  const omen = rawOmen
    ? {
        ...rawOmen,
        wakeActive: Boolean(rawOmen.wakeActive || (yielding && rawOmen.wakeMsgCount !== null)),
      }
    : null;
  const parsedPending = rawActive ? null : parseStoryArcPending(node['待开启'], { chatCount });
  const rawCompleted = parseStoryArcCompleted(node['已完结']);
  const blockedChars = collectStoryBlockedChars(stat, eventHooks);
  const curDay = worldDay(stat);
  const cfg = storyArcConfig();

  const relRoot = obj(obj(stat)['关系列表']);
  const relationNames = Object.keys(relRoot)
    .map((k) => safeStr(k).trim())
    .filter((k) => (
      k
      && !STORY_ARC_UNSAFE_KEYS.has(k)
      && relRoot[k]
      && typeof relRoot[k] === 'object'
      && !Array.isArray(relRoot[k])
      && relRoot[k]['_隐藏'] !== true
    ));

  const completed = rawCompleted.map((c) => ({
    ...c,
    heroKey: canonicalStoryHeroKey(relRoot, rawCompleted, c.hero),
  }));

  const bondNode = readBondNode(stat);
  const activeBond = parseActiveBondTask(bondNode['进行中']);
  const pendingBond = parsePendingBondStart(bondNode['待开启']);
  const curCountNum = chatCount !== null && chatCount !== undefined && Number.isFinite(Number(chatCount))
    ? Math.floor(Number(chatCount))
    : null;
  const pendingBondExpired = Boolean(
    pendingBond
    && curCountNum !== null
    && pendingBond.msgCount !== null
    && curCountNum > pendingBond.msgCount + 2,
  );
  const activeBondKey = activeBond ? canonicalStoryHeroKey(relRoot, rawCompleted, activeBond.character) : '';
  const pendingBondKey = pendingBond && !pendingBondExpired
    ? canonicalStoryHeroKey(relRoot, rawCompleted, pendingBond.character)
    : '';
  const departedKeys = new Set(
    (Array.isArray(bondNode['已退场']) ? bondNode['已退场'] : [])
      .map((x) => canonicalStoryHeroKey(relRoot, rawCompleted, x))
      .filter(Boolean),
  );
  const blockedKeys = new Set(
    Array.from(blockedChars)
      .map((x) => canonicalStoryHeroKey(relRoot, rawCompleted, x))
      .filter(Boolean),
  );

  // 单源预计算旧主角承接态（供启幕台芯片行、往期行内按钮与状态 2 共用）
  const bucketOrder = [];
  const bucketMap = new Map();
  for (let i = 0; i < completed.length; i += 1) {
    const row = completed[i];
    if (!row.heroKey) continue;
    if (!bucketMap.has(row.heroKey)) {
      bucketMap.set(row.heroKey, []);
      bucketOrder.push(row.heroKey);
    }
    bucketMap.get(row.heroKey).push({ row, idx: i });
  }
  const completedHeroes = [];
  const completedHeroMap = new Map();
  for (const heroKey of bucketOrder) {
    const list = bucketMap.get(heroKey);
    const latestEntry = list[list.length - 1];
    const latest = latestEntry.row;
    let maxSeason = 1;
    let source = '';
    for (let j = list.length - 1; j >= 0; j -= 1) {
      if (list[j].row.season > maxSeason) maxSeason = list[j].row.season;
      if (!source && list[j].row.source) source = list[j].row.source;
    }
    const cd = getStorySeasonCooldown(maxSeason, cfg);
    const gapDays = sameEraGapDays(latest.date, curDay);
    const retired = cd.retired;
    const isPromote = !retired && gapDays !== null && gapDays >= cd.reqDays;
    const targetSeason = retired ? maxSeason : (isPromote ? cd.nextSeason : maxSeason);
    const rk = resolveHeroRelationKey(relRoot, heroKey) || resolveHeroRelationKey(relRoot, latest.hero);
    const relObj = rk ? obj(relRoot[rk]) : null;
    const inRelations = Boolean(rk && relObj && relObj['_隐藏'] !== true);
    const present = Boolean(inRelations && relObj['在场'] === true);
    const departed = departedKeys.has(heroKey);
    let conflictReason = '';
    if (departed) conflictReason = '该角色已标记退场，需先在羁绊页恢复';
    else if (activeBondKey && activeBondKey === heroKey) conflictReason = '该角色当前正在进行羁绊线';
    else if (pendingBondKey && pendingBondKey === heroKey) conflictReason = '该角色已预约羁绊线';
    else if (blockedKeys.has(heroKey)) conflictReason = '该角色当前正由活跃事件链占用';
    const item = {
      heroKey,
      heroName: rk || latest.hero,
      source,
      maxSeason,
      targetSeason,
      isPromote,
      gapDays,
      reqDays: cd.reqDays,
      retired,
      departed,
      conflictReason,
      inRelations,
      present,
      latest,
      latestIndex: latestEntry.idx,
    };
    completedHeroes.push(item);
    completedHeroMap.set(heroKey, item);
  }
  completedHeroes.sort((a, b) => b.latestIndex - a.latestIndex);

  let pending = null;
  if (parsedPending && (!parsedPending.expired || yielding)) {
    const pendKey = parsedPending.roleName ? canonicalStoryHeroKey(relRoot, rawCompleted, parsedPending.roleName) : '';
    const priorHero = pendKey ? (completedHeroMap.get(pendKey) || null) : null;
    const rk = parsedPending.roleName ? resolveHeroRelationKey(relRoot, parsedPending.roleName) : '';
    const relObj = rk ? obj(relRoot[rk]) : null;
    const inRelations = Boolean(rk && relObj && relObj['_隐藏'] !== true);
    const heroPresent = Boolean(inRelations && relObj['在场'] === true);
    const isOldHero = Boolean(priorHero || parsedPending.season >= 2);
    const isPromote = Boolean(
      isOldHero
      && (priorHero ? parsedPending.season > priorHero.maxSeason : parsedPending.season >= 2),
    );
    pending = {
      ...parsedPending,
      inRelations,
      heroPresent,
      isOldHero,
      isPromote,
    };
  }

  let active = null;
  if (rawActive) {
    const stageIndex = Math.max(0, STORY_ARC_STAGES.indexOf(rawActive.stage));
    const heroRelKey = resolveHeroRelationKey(relRoot, rawActive.hero.name);
    const heroRel = heroRelKey ? obj(relRoot[heroRelKey]) : null;
    const heroHidden = Boolean(heroRel && heroRel['_隐藏'] === true);
    const actHeroKey = canonicalStoryHeroKey(relRoot, rawCompleted, rawActive.hero.name);
    const activeRealId = ARC_ID_RE.test(rawActive.id) ? rawActive.id : '';
    const priorRows = actHeroKey
      ? completed.filter((c) => c.heroKey === actHeroKey && (!activeRealId || !c.id || c.id !== activeRealId))
      : [];
    const excludeTitles = priorRows.length
      ? new Set(priorRows.map((c) => c.title).filter(Boolean))
      : null;
    active = {
      id: rawActive.id,
      title: rawActive.title,
      rank: rawActive.rank,
      stage: rawActive.stage,
      season: rawActive.season,
      stageIndex,
      location: rawActive.location,
      updatedDay: rawActive.updatedDay,
      away: rawActive.away,
      pendingWrap: rawActive.pendingWrap,
      climax: rawActive.stage === '终局' && !rawActive.away,
      hero: {
        name: rawActive.hero.name,
        avatarKey: heroRelKey && !heroHidden ? heroRelKey : rawActive.hero.name,
        source: rawActive.hero.source,
        identity: rawActive.hero.identity,
        present: Boolean(heroRel && heroRel['在场'] === true && !heroHidden),
      },
      recaps: rawActive.recaps,
      diaryIndex: findDiaryIndex(
        diaryEntries,
        rawActive.id,
        rawActive.title,
        excludeTitles ? { excludeTitles } : undefined,
      ),
    };
  }

  const sigParts = [];
  if (active) {
    sigParts.push(`sa:act:${active.id}|${active.stage}|${active.location}|${active.recaps.length}|${active.away ? 1 : 0}|${active.updatedDay}|${active.pendingWrap ? 1 : 0}${active.season >= 2 ? `|s${active.season}` : ''}`);
  } else if (pending) {
    sigParts.push(`sa:pend:${pending.roleName}|${pending.theme}${pending.season >= 2 ? `|s${pending.season}` : ''}`);
  } else if (omen && omen.kind !== '擦肩') {
    sigParts.push(`sa:omen:${omen.id || omen.title}|${omen.locked ? 1 : 0}${omen.season >= 2 ? `|s${omen.season}` : ''}`);
  }

  const diaryMetaByIndex = new Map();
  if (Array.isArray(diaryEntries) && diaryEntries.length) {
    const claimed = new Set();
    if (active && active.diaryIndex >= 0) {
      claimed.add(active.diaryIndex);
      diaryMetaByIndex.set(active.diaryIndex, {
        status: 'active',
        season: active.season,
        isFinalSeason: active.season >= cfg.maxSeasons,
      });
    }
    const matchedCompletedIdx = new Set();
    // Round 1a：优先完成全部真实 ARC_ID_RE 精确认领，避免缺 ID 前季靠标题抢占带真实 ID 的后季日记
    for (let i = 0; i < completed.length; i += 1) {
      const c = completed[i];
      const cid = safeStr(c.id).trim();
      if (!cid || !ARC_ID_RE.test(cid)) continue;
      const hit = diaryEntries.find((e) => !claimed.has(e.index) && e.questId === cid) || null;
      if (hit) {
        claimed.add(hit.index);
        matchedCompletedIdx.add(i);
        diaryMetaByIndex.set(hit.index, {
          status: 'completed',
          season: c.season,
          isFinalSeason: c.season >= cfg.maxSeasons,
        });
      }
    }
    const unmatchedCompleted = [];
    // Round 1b：对其余项执行精确/归一化标题认领，同时严格拦截持有另一真实 ARC_ID_RE 的日记
    for (let i = 0; i < completed.length; i += 1) {
      if (matchedCompletedIdx.has(i)) continue;
      const c = completed[i];
      const cid = safeStr(c.id).trim();
      const cidIsArc = Boolean(cid && ARC_ID_RE.test(cid));
      const cClean = stripQuestBackendTags(c.title) || c.title;
      const cNorm = stripTaskTitle(cClean);
      let hit = null;
      if (cClean || cNorm) {
        hit = diaryEntries.find((e) => {
          if (claimed.has(e.index)) return false;
          if (cidIsArc && e.questId && ARC_ID_RE.test(e.questId) && e.questId !== cid) return false;
          const eClean = e.displayTitle || e.title;
          if (cClean && (eClean === cClean || e.title === cClean)) return true;
          return Boolean(cNorm && eClean && stripTaskTitle(eClean) === cNorm);
        }) || null;
      }
      if (hit) {
        claimed.add(hit.index);
        diaryMetaByIndex.set(hit.index, {
          status: 'completed',
          season: c.season,
          isFinalSeason: c.season >= cfg.maxSeasons,
        });
      } else {
        unmatchedCompleted.push(c);
      }
    }
    if (unmatchedCompleted.length) {
      const actHeroKey = rawActive
        ? canonicalStoryHeroKey(relRoot, rawCompleted, rawActive.hero.name)
        : '';
      for (let i = 0; i < unmatchedCompleted.length; i += 1) {
        const c = unmatchedCompleted[i];
        const remaining = diaryEntries.filter((e) => !claimed.has(e.index));
        if (!remaining.length) break;
        const excludeTitles = new Set();
        if (c.heroKey) {
          for (let j = 0; j < completed.length; j += 1) {
            const other = completed[j];
            if (other !== c && other.heroKey === c.heroKey && other.title) excludeTitles.add(other.title);
          }
          if (active && actHeroKey && actHeroKey === c.heroKey && active.title) {
            excludeTitles.add(active.title);
          }
        }
        const dIdx = findDiaryIndex(
          remaining,
          c.id,
          c.title,
          excludeTitles.size ? { excludeTitles } : undefined,
        );
        if (dIdx >= 0 && !claimed.has(dIdx)) {
          claimed.add(dIdx);
          diaryMetaByIndex.set(dIdx, {
            status: 'completed',
            season: c.season,
            isFinalSeason: c.season >= cfg.maxSeasons,
          });
        }
      }
    }
  }

  return {
    active,
    omen,
    pending,
    completed,
    completedHeroes,
    diaryMetaByIndex,
    relationNames,
    blockedCharacters: Array.from(blockedChars),
    yielding,
    yieldInfo,
    progressToken: sigParts.join(';;'),
  };
}

function deepCloneStoryNode(node) {
  return node && typeof node === 'object' && !Array.isArray(node)
    ? JSON.parse(JSON.stringify(node))
    : {};
}

function isSameStoryArc(a, b) {
  if (!a || !b) return false;
  if (a.id && b.id && a.id === b.id) return true;
  if (a.title && b.title && stripTaskTitle(a.title) === stripTaskTitle(b.title)) return true;
  return false;
}

function cleanEmptyStoryNode(node) {
  if (!node || typeof node !== 'object' || Array.isArray(node)) return null;
  const keys = Object.keys(node).filter((k) => !STORY_ARC_UNSAFE_KEYS.has(k));
  return keys.length > 0 ? node : null;
}

/**
 * 纯函数推算剧情篇章后台维护计划（同时被 hasPendingMaintenance 与 maintainQuestBoard 复用）：
 * 1. 先判定正常结案/自然收束归档并一次性幂等开启间章与降冷却（写入 `已结算间章` 水印）；
 * 2. 后清理已过期的 `已结算间章` 水印；
 * 3. 同篇切入 `分道` 或 `阶段 / 现状` 变动时自动校准 `进行中.更新日` 为当前世界日；
 * 4. 清理超过 +6 消息宽限或已被 `进行中` 消费的 `待开启`；
 * 5. `剧情` 节点为空时返回 `nextStory: null` 以便移除空壳。
 */
export function computeStoryArcMaintenance(stat, { prevStat = null, chatCount = null, lastIsAssistant = null, chat = null, eventHooks = null } = {}) {
  const curBoard = boardNode(stat);
  const hasCurNode = Object.prototype.hasOwnProperty.call(curBoard, STORY_ARC_BOARD_KEY);
  const rawCurNode = curBoard[STORY_ARC_BOARD_KEY];
  const prevNode = prevStat ? readStoryArcNode(prevStat) : {};

  // 畸形容器直接修复清除
  if (hasCurNode && (!rawCurNode || typeof rawCurNode !== 'object' || Array.isArray(rawCurNode))) {
    return { changed: true, storyChanged: true, nextStory: null, interludeAction: null };
  }

  const curNode = hasCurNode ? rawCurNode : {};
  const nextStory = deepCloneStoryNode(curNode);
  let storyChanged = false;
  let interludeAction = null;

  const prevActive = parseActiveStoryArc(prevNode['进行中']);
  const curActive = parseActiveStoryArc(curNode['进行中']);
  const curCompleted = parseStoryArcCompleted(curNode['已完结']);
  const curSettled = parseStoryArcSettledInterlude(curNode['已结算间章']);
  const curCount = chatCount !== null && chatCount !== undefined && Number.isFinite(Number(chatCount))
    ? Math.floor(Number(chatCount))
    : null;
  const curDay = worldDay(stat);
  const cfg = storyArcConfig();
  const relRoot = obj(obj(stat)['关系列表']);
  const worldLoc = safeStr(obj(obj(stat)['世界'])['地点']).trim();

  // 1. 先判正常结案/自然收束结算（归档于 已完结，排除前端静默移除；仅在存在 curCount 时原子落地间章与一次性水印，防无计数循环）
  let settledThisTick = false;
  const prevArcEnded = Boolean(prevActive && (!curActive || !isSameStoryArc(prevActive, curActive)));
  if (prevArcEnded && curCount !== null && !(curSettled && curSettled.id === prevActive.id)) {
    const prevNorm = stripTaskTitle(prevActive.title);
    const archivedInCompleted = curCompleted.some((c) => (
      (prevActive.id && c.id && c.id === prevActive.id)
      || (prevActive.title && c.title === prevActive.title)
      || (prevNorm && c.title && stripTaskTitle(c.title) === prevNorm)
    ));
    if (archivedInCompleted) {
      const duration = DATA.questBoard.interludeMessages || 6;
      const untilMsg = curCount + duration;
      interludeAction = {
        type: 'open',
        id: prevActive.id,
        duration,
        decCooldown: true,
      };
      nextStory['已结算间章'] = { id: prevActive.id, 至消息数: untilMsg };
      if (Array.isArray(nextStory['已完结'])) {
        for (let i = nextStory['已完结'].length - 1; i >= 0; i -= 1) {
          const item = nextStory['已完结'][i];
          if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
          const itemId = safeStr(item['id'] || item['编号']).trim();
          const itemRawTitle = safeStr(item['标题']).trim();
          const itemTitle = stripQuestBackendTags(itemRawTitle) || itemRawTitle;
          const matched = (prevActive.id && itemId && itemId === prevActive.id)
            || (prevActive.title && itemTitle === prevActive.title)
            || (prevNorm && itemTitle && stripTaskTitle(itemTitle) === prevNorm);
          if (!matched) continue;
          const existingRaw = item['结案消息数'];
          const hasValidClosedMsg = existingRaw !== '' && existingRaw !== null && existingRaw !== undefined
            && Number.isFinite(Number(existingRaw)) && Number(existingRaw) >= 0;
          if (!hasValidClosedMsg) {
            item['结案消息数'] = curCount;
          }
          const seasonRaw = item['季数'];
          if (!(Number.isFinite(Number(seasonRaw)) && Number(seasonRaw) >= 1)) {
            item['季数'] = prevActive.season;
          }
          if (!parseOptionalStorySource(item['来源']) && prevActive.hero.source) {
            item['来源'] = prevActive.hero.source;
          }
          if (!safeStr(item['地点'] || item['区域']).trim() && (prevActive.location || worldLoc)) {
            item['地点'] = prevActive.location || worldLoc;
          }
          break;
        }
      }
      if (Object.prototype.hasOwnProperty.call(nextStory, '已偶遇区')) {
        delete nextStory['已偶遇区'];
      }
      storyChanged = true;
      settledThisTick = true;
    }
  }

  // 2. 后清理已过期的幂等水印（避免与刚结算同轮冲突；若无中间 MVU 楼层且 prevStat 仍指向该刚结案篇章，则保留水印防二次重开间章）
  if (
    !settledThisTick
    && curSettled
    && curCount !== null
    && curCount >= curSettled.untilMsg
    && !(prevArcEnded && prevActive.id === curSettled.id)
  ) {
    delete nextStory['已结算间章'];
    storyChanged = true;
  } else if (!settledThisTick && Object.prototype.hasOwnProperty.call(nextStory, '已结算间章') && !curSettled) {
    delete nextStory['已结算间章'];
    storyChanged = true;
  }

  // 3. 自动校准分道与阶段/现状变动时的 更新日，并全链路防 季数 倒退
  if (curActive) {
    const actHeroKey = canonicalStoryHeroKey(relRoot, curCompleted, curActive.hero.name);
    let maxCompletedSeason = 0;
    if (actHeroKey) {
      for (const c of curCompleted) {
        if (c.id && curActive.id && c.id === curActive.id) continue;
        if (canonicalStoryHeroKey(relRoot, curCompleted, c.hero) === actHeroKey && c.season > maxCompletedSeason) {
          maxCompletedSeason = c.season;
        }
      }
    }
    if (prevActive && isSameStoryArc(curActive, prevActive)) {
      const enteredAway = !prevActive.away && curActive.away;
      const progressed = prevActive.stage !== curActive.stage || prevActive.situation !== curActive.situation;
      if (curDay && (enteredAway || progressed) && curActive.updatedDay !== curDay) {
        if (!nextStory['进行中'] || typeof nextStory['进行中'] !== 'object' || Array.isArray(nextStory['进行中'])) {
          nextStory['进行中'] = {};
        }
        nextStory['进行中']['更新日'] = curDay;
        storyChanged = true;
      }
      const floorSeason = Math.min(cfg.maxSeasons, Math.max(prevActive.season, maxCompletedSeason));
      if (floorSeason > curActive.season) {
        if (!nextStory['进行中'] || typeof nextStory['进行中'] !== 'object' || Array.isArray(nextStory['进行中'])) {
          nextStory['进行中'] = {};
        }
        nextStory['进行中']['季数'] = floorSeason;
        storyChanged = true;
      }
    } else if (prevStat) {
      // 刚立项拍：优先比对 prevNode['待开启']，未命中再回退 prevNode['前兆']
      let intendedSeason = 1;
      const prevPend = parseStoryArcPending(prevNode['待开启']);
      const prevOmen = parseStoryArcOmen(prevNode['前兆']);
      if (prevPend && prevPend.roleName && actHeroKey && canonicalStoryHeroKey(relRoot, curCompleted, prevPend.roleName) === actHeroKey) {
        intendedSeason = prevPend.season;
      } else if (prevOmen && prevOmen.heroName && actHeroKey && canonicalStoryHeroKey(relRoot, curCompleted, prevOmen.heroName) === actHeroKey) {
        intendedSeason = prevOmen.season;
      }
      const floorSeason = Math.min(cfg.maxSeasons, Math.max(intendedSeason, maxCompletedSeason));
      if (floorSeason > curActive.season) {
        if (!nextStory['进行中'] || typeof nextStory['进行中'] !== 'object' || Array.isArray(nextStory['进行中'])) {
          nextStory['进行中'] = {};
        }
        nextStory['进行中']['季数'] = floorSeason;
        storyChanged = true;
      }
    }
  }

  // 4. 清理过期或已被 进行中 消费的 待开启（主线事件/事件链礼让/100 档终章期间暂停清理并顺延消息数，防结束后预约立即蒸发）
  if (Object.prototype.hasOwnProperty.call(nextStory, '待开启')) {
    const pend = parseStoryArcPending(nextStory['待开启'], { chatCount: curCount });
    if (curActive || !pend) {
      delete nextStory['待开启'];
      storyChanged = true;
    } else if (isStoryArcYielding(stat, { eventHooks })) {
      if (curCount !== null && (pend.msgCount === null || curCount > pend.msgCount)) {
        nextStory['待开启'] = { ...obj(nextStory['待开启']), 消息数: curCount };
        storyChanged = true;
      }
    } else if (pend.expired) {
      delete nextStory['待开启'];
      storyChanged = true;
    }
  }

  // 4.5 维护擦肩前兆的 已偶遇区 记录、缺失 消息数 回填、重逢缺 季数 兜底与 续接消息数 礼让顺延/过期清理
  const yieldingNow = isStoryArcYielding(stat, { eventHooks });
  const curOmenParsed = Object.prototype.hasOwnProperty.call(nextStory, '前兆')
    ? parseStoryArcOmen(nextStory['前兆'], { chatCount: curCount, lastIsAssistant, chat })
    : null;
  if (curOmenParsed && curOmenParsed.kind === '擦肩' && !settledThisTick) {
    if (curOmenParsed.location && pushVisitedStoryRegion(nextStory, curOmenParsed.location)) {
      storyChanged = true;
    }
    if (curOmenParsed.msgCount === null && curCount !== null) {
      nextStory['前兆'] = { ...obj(nextStory['前兆']), 消息数: curCount };
      storyChanged = true;
    }
    const rawOmenSeason = obj(nextStory['前兆'])['季数'];
    const hasExplicitSeason = rawOmenSeason !== ''
      && rawOmenSeason !== null
      && rawOmenSeason !== undefined
      && Number.isFinite(Number(rawOmenSeason))
      && Number(rawOmenSeason) >= 1;
    if (!hasExplicitSeason && curOmenParsed.heroName && curCompleted.length > 0) {
      const omKey = canonicalStoryHeroKey(relRoot, curCompleted, curOmenParsed.heroName);
      if (omKey) {
        const heroRows = curCompleted.filter((c) => canonicalStoryHeroKey(relRoot, curCompleted, c.hero) === omKey);
        if (heroRows.length > 0) {
          let maxS = 1;
          for (const hr of heroRows) {
            if (hr.season > maxS) maxS = hr.season;
          }
          const cd = getStorySeasonCooldown(maxS, cfg);
          const latestRow = heroRows[heroRows.length - 1];
          const gapDays = sameEraGapDays(latestRow.date, curDay);
          if (!cd.retired && gapDays !== null && gapDays >= cd.reqDays) {
            nextStory['前兆'] = { ...obj(nextStory['前兆']), 季数: cd.nextSeason };
            storyChanged = true;
          }
        }
      }
    }
  }
  if (curOmenParsed && Object.prototype.hasOwnProperty.call(obj(nextStory['前兆']), '续接消息数')) {
    if (curActive || curOmenParsed.wakeMsgCount === null) {
      const nextOmen = { ...obj(nextStory['前兆']) };
      delete nextOmen['续接消息数'];
      nextStory['前兆'] = nextOmen;
      storyChanged = true;
    } else if (yieldingNow) {
      if (curCount !== null && curCount > curOmenParsed.wakeMsgCount) {
        nextStory['前兆'] = { ...obj(nextStory['前兆']), 续接消息数: curCount };
        storyChanged = true;
      }
    } else if (curOmenParsed.wakeExpired) {
      const nextOmen = { ...obj(nextStory['前兆']) };
      delete nextOmen['续接消息数'];
      nextStory['前兆'] = nextOmen;
      storyChanged = true;
    }
  }

  // 5. 清理已完结超额截断与畸形/空壳子键
  if (Object.prototype.hasOwnProperty.call(nextStory, '进行中') && !parseActiveStoryArc(nextStory['进行中'])) {
    delete nextStory['进行中'];
    storyChanged = true;
  }
  if (Object.prototype.hasOwnProperty.call(nextStory, '前兆') && !parseStoryArcOmen(nextStory['前兆'])) {
    delete nextStory['前兆'];
    storyChanged = true;
  }
  if (Object.prototype.hasOwnProperty.call(nextStory, '已偶遇区')) {
    if (!Array.isArray(nextStory['已偶遇区'])) {
      delete nextStory['已偶遇区'];
      storyChanged = true;
    } else if (pushVisitedStoryRegion(nextStory, '')) {
      storyChanged = true;
    }
  }
  if (Object.prototype.hasOwnProperty.call(nextStory, '已完结')) {
    if (!Array.isArray(nextStory['已完结']) || nextStory['已完结'].length === 0) {
      delete nextStory['已完结'];
      storyChanged = true;
    } else if (nextStory['已完结'].length > storyArcConfig().maxCompleted) {
      nextStory['已完结'] = nextStory['已完结'].slice(-storyArcConfig().maxCompleted);
      storyChanged = true;
    }
  }

  // 6. 节点为空壳时直接移除
  const cleaned = cleanEmptyStoryNode(nextStory);
  if (hasCurNode && !cleaned) {
    storyChanged = true;
  }

  return {
    changed: storyChanged || Boolean(interludeAction),
    storyChanged,
    nextStory: cleaned,
    interludeAction,
  };
}
