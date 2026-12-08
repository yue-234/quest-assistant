// 任务助手状态解析共享常量、基础归一化工具与地理/标题判定门面。

import { DATA, DATA_VERSION } from '../data.js';
import {
  LORE_CATEGORIES,
  normalizeDay,
  normalizeLoreCategory,
  parseEraYmd,
  classifyLoreNote,
  addWorldDays,
  isLoreItemRecord,
  normalizeRawLoreItems,
} from '../../shared/calendar.js';
import {
  normGeo,
  resolveRegionText,
  isWildRegion,
  isIsolatedLoc,
  isDirectProvinceChild,
  sameRegion,
} from '../../shared/geo.js';
import {
  NOTE_STATUS_LIST,
  NOTE_STATUS_ORDER,
  NOTE_STATUS_TIER,
  normalizeNoteStatus,
  CLOSED_TASK_RE,
  isClosedTaskStatus,
  classifyQuestChannel as classifyQuestChannelShared,
  CLAIMED_MARK_RE,
  LOST_MARK_RE,
  cleanRewardText,
  normalizeQuestRank,
  extractFormalQuestRank,
  formatQuestRankLabel,
  stripTaskTitleWith,
  matchFormalTaskWith,
} from '../../shared/statusRules.js';
import {
  SKELETON_CATALOG,
  MICRO_CATALOG,
  OLD_SKELETON_ALIASES,
  OLD_MICRO_ALIASES,
} from '../questPrefs.js';

export {
  DATA,
  DATA_VERSION,
  LORE_CATEGORIES,
  normalizeDay,
  normalizeLoreCategory,
  parseEraYmd,
  classifyLoreNote,
  addWorldDays,
  isLoreItemRecord,
  normalizeRawLoreItems,
  normGeo,
  resolveRegionText,
  isWildRegion,
  isIsolatedLoc,
  isDirectProvinceChild,
  sameRegion,
  NOTE_STATUS_LIST,
  NOTE_STATUS_ORDER,
  NOTE_STATUS_TIER,
  normalizeNoteStatus,
  CLOSED_TASK_RE,
  isClosedTaskStatus,
  CLAIMED_MARK_RE,
  LOST_MARK_RE,
  cleanRewardText,
  normalizeQuestRank,
  extractFormalQuestRank,
  formatQuestRankLabel,
};

export const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
export const text = (v) => String(v ?? '');
export const safeStr = (v) => (typeof v === 'string' ? v : (typeof v === 'number' && Number.isFinite(v) ? String(v) : ''));
export const int = (v) => {
  const m = text(v).replace(/[,，]/g, '').match(/-?\d+/);
  return m ? Number(m[0]) : 0;
};
export const toNum = (v) => {
  if (v === undefined || v === null || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

export const UNSAFE_OBJ_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export const BOARD_KEY = '任务情报板';

/** 独立标识（不依赖任何命定核心）。 */
export const CORE_NAME = '任务助手';
export const SPEAKER = '任务助手';

// ---------------------------------------------------------------------------
// 基础读取
// ---------------------------------------------------------------------------

/** 命定点数（沿用命定之诗通用路径 stat_data.命运点数）。 */
export function fpOf(stat) {
  return int(obj(stat)['命运点数']);
}

export function worldDay(stat) {
  return normalizeDay(obj(obj(stat)['世界'])['时间']);
}

export function boardNode(stat) {
  return obj(obj(obj(stat)['事件'])[BOARD_KEY]);
}

// ---------------------------------------------------------------------------
// 区域识别与任务情报板解析
// ---------------------------------------------------------------------------

export const QUEST_CATEGORY_ORDER = { 剧情任务: 0, 本地主线: 1, 支线任务: 2 };

/** 从 stat_data.世界.地点 提取区域级标识。 */
export function resolveRegion(stat, geoData = null) {
  return resolveRegionText(obj(obj(stat)['世界'])['地点'], geoData);
}

export function normalizeQuestCategory(raw) {
  const s = text(raw).trim();
  if (s.includes('剧情')) return '剧情任务';
  if (s.includes('主线')) return '本地主线';
  return '支线任务';
}

const QUEST_WAY_RULES = [
  { re: /悬赏|讨伐|通缉|清剿|狩猎/, way: '悬赏讨伐', wayKind: 'contact', guideLabel: '悬赏指引' },
  { re: /危机|救援|救助|救人|突围|解围|逃亡|追杀|护送/, way: '危机介入', wayKind: 'crisis', guideLabel: '切入指引' },
  { re: /调查|追查|查案|侦查|暗访|追踪|寻人/, way: '调查追踪', wayKind: 'clue', guideLabel: '调查线索' },
  { re: /探索|寻宝|遗迹|秘境|迷宫|勘探/, way: '探索寻宝', wayKind: 'clue', guideLabel: '探索线索' },
  { re: /周旋|交涉|谈判|博弈|潜入|刺探|斡旋|调停/, way: '势力周旋', wayKind: 'clue', guideLabel: '切入指引' },
  { re: /异象|灾厄|异变|异动|失控|污染|异常/, way: '异象处置', wayKind: 'crisis', guideLabel: '现场线索' },
  { re: /委托|雇佣|征召|代办|跑腿|采集|押运/, way: '委托接取', wayKind: 'contact', guideLabel: '接取指引' },
];

export function classifyQuestChannel(rawWay, guide = '', summary = '') {
  const { channelType, channelLabel } = classifyQuestChannelShared(rawWay, guide, summary);
  return { channelType, channelLabel };
}

export function normalizeQuestWay(raw) {
  const s = text(raw).trim();
  if (!s) return { way: '委托接取', wayKind: 'contact', guideLabel: '接取指引' };
  for (const rule of QUEST_WAY_RULES) {
    if (rule.re.test(s)) return { way: rule.way, wayKind: rule.wayKind, guideLabel: rule.guideLabel };
  }
  if (s.length >= 2 && s.length <= 6) {
    return { way: s, wayKind: 'clue', guideLabel: '切入指引' };
  }
  return { way: '委托接取', wayKind: 'contact', guideLabel: '接取指引' };
}


export function lastNonSystemIsAssistant(chat) {
  if (!Array.isArray(chat) || !chat.length) return null;
  for (let i = chat.length - 1; i >= 0; i -= 1) {
    const m = chat[i];
    if (!m || m.is_system) continue;
    return m.is_user === false;
  }
  return null;
}

/** 统计排除 system 隐藏消息后的有效对话条数（显式传入非 chat.length 的数字时尊重调用方指定值）。 */
export function effectiveChatCount(chat, fallbackCount = null) {
  const hasExplicit = fallbackCount !== undefined && fallbackCount !== null && fallbackCount !== ''
    && Number.isFinite(Number(fallbackCount));
  const explicitNum = hasExplicit ? Number(fallbackCount) : null;
  if (Array.isArray(chat) && (explicitNum === null || chat.length === explicitNum)) {
    let count = 0;
    for (let i = 0; i < chat.length; i += 1) {
      const m = chat[i];
      if (m && !m.is_system) count += 1;
    }
    return count;
  }
  return explicitNum;
}


/** 一次重扫请求是否仍然新鲜（尚未经过下一轮主模型回复消费）。 */
export function rescanFresh(pending, current = {}) {
  if (!pending || !Object.keys(pending).length) return false;
  const isAssistantTail = typeof current.lastIsAssistant === 'boolean'
    ? current.lastIsAssistant
    : lastNonSystemIsAssistant(current.chat);
  const atCount = toNum(pending['消息数']);
  const nowCount = toNum(effectiveChatCount(current.chat, current.chatCount));
  if (atCount !== null && nowCount !== null) {
    if (nowCount <= atCount) return true;
    if (nowCount === atCount + 1) {
      return isAssistantTail !== true;
    }
    return false;
  }
  const atFloor = toNum(pending['楼层']);
  const nowFloor = toNum(current.floor);
  if (atFloor !== null && nowFloor !== null) {
    if (nowFloor <= atFloor) return true;
    if (nowFloor === atFloor + 1) {
      return isAssistantTail !== true;
    }
    return false;
  }
  return false;
}

/** 当前是否正处于已预约重扫的回复生成阶段（含流式回复推入占位楼后的短暂过渡期）。 */
export function rescanInFlight(pending, current = {}) {
  if (!current.generating || !pending || !Object.keys(pending).length) return false;
  if (rescanFresh(pending, current)) return true;
  const isAssistantTail = typeof current.lastIsAssistant === 'boolean'
    ? current.lastIsAssistant
    : lastNonSystemIsAssistant(current.chat);
  const atCount = toNum(pending['消息数']);
  const nowCount = toNum(effectiveChatCount(current.chat, current.chatCount));
  if (atCount !== null && nowCount !== null) {
    return (nowCount === atCount + 1 || nowCount === atCount + 2) && isAssistantTail === true;
  }
  const atFloor = toNum(pending['楼层']);
  const nowFloor = toNum(current.floor);
  if (atFloor !== null && nowFloor !== null) {
    return (nowFloor === atFloor + 1 || nowFloor === atFloor + 2) && isAssistantTail === true;
  }
  return false;
}

const FOCUS_MAX_LEN = 40;

function cleanFocusText(raw) {
  return text(raw)
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .replace(/\*{2,}/g, '')
    .trim()
    .slice(0, FOCUS_MAX_LEN)
    .trim();
}

export const QUEST_STANCE_VALUES = {
  AUTO: 'auto',
  ORDER: 'order',
  UNDERWORLD: 'underworld',
};

export const QUEST_STANCE_META = {
  auto: {
    key: 'auto',
    label: '随人设自动',
    shortLabel: '随人设',
    hint: '按上下文中的角色身份、职业专长与近期实际行事倾向自然切换明面或地下视角',
  },
  order: {
    key: 'order',
    label: '常规秩序',
    shortLabel: '常规秩序',
    hint: '以当地明面公告、守序冒险与常规地区委托生态为主',
  },
  underworld: {
    key: 'underworld',
    label: '地下与反派',
    shortLabel: '地下反派',
    hint: '强制切向黑市悬赏、地下密托、无雇主主动机会与双向词条颠覆',
  },
};

/** 归一化当前存档「行动立场」（仅存当前聊天 stat_data，不跨存档继承）。 */
export function normalizeQuestStance(raw) {
  const s = text(raw).trim().toLowerCase();
  if (s === 'order' || s === '常规秩序' || s === '秩序' || s === '正派') return QUEST_STANCE_VALUES.ORDER;
  if (s === 'underworld' || s === '地下与反派' || s === '反派' || s === '地下') return QUEST_STANCE_VALUES.UNDERWORLD;
  return QUEST_STANCE_VALUES.AUTO;
}

/** 归一化任务情报板「关注方向」设置，兼容对象形态与纯字符串形态。 */
export function normalizeQuestFocus(raw) {
  if (typeof raw === 'string') {
    const clean = cleanFocusText(raw);
    return clean
      ? { text: clean, mode: 'long', messageCount: '' }
      : { text: '', mode: 'long', messageCount: '' };
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { text: '', mode: 'long', messageCount: '' };
  }
  const rawFocusText = raw['文本'] ?? raw.text;
  const clean = cleanFocusText(typeof rawFocusText === 'string' ? rawFocusText : '');
  if (!clean) {
    return { text: '', mode: 'long', messageCount: '' };
  }
  const modeRaw = raw['模式'] ?? raw.mode;
  const mode = modeRaw === 'once' ? 'once' : 'long';
  const messageCount = mode === 'once' ? safeStr(raw['消息数'] ?? raw.messageCount).trim() : '';
  return { text: clean, mode, messageCount };
}

const ALL_BACKEND_TAG_NAMES = Array.from(new Set([
  '假象余震(?:二段)?',
  '事件链',
  ...SKELETON_CATALOG.map((s) => s.tag),
  ...Object.keys(OLD_SKELETON_ALIASES),
  ...MICRO_CATALOG.map((m) => m.tag),
  ...Object.keys(OLD_MICRO_ALIASES),
]));
export const QUEST_BACKEND_TAG_RE = new RegExp(`[【\\[]\\s*(?:${ALL_BACKEND_TAG_NAMES.join('|')})\\s*[】\\]]\\s*`, 'g');
const EVENT_CHAIN_TAG_RE = /[【\[]\s*事件链\s*[】\]]/;

/** 剥离任务文本或标题中误入的后台骨架、微词条与余震标签，避免向玩家 UI 泄露。 */
export function stripQuestBackendTags(raw) {
  return text(raw)
    .replace(QUEST_BACKEND_TAG_RE, '')
    .trim();
}


export { EVENT_CHAIN_TAG_RE };

/** 判断「仅本次」关注方向是否已过期（长期模式恒返回 false）。 */
export function isOnceFocusExpired(board, current = {}) {
  const b = obj(board);
  const focus = normalizeQuestFocus(b['关注方向']);
  if (!focus.text || focus.mode !== 'once') return false;
  const nowCount = effectiveChatCount(current.chat, current.chatCount);
  if (focus.messageCount) {
    const nowCountNum = toNum(nowCount);
    if (nowCountNum === null) return false;
    return !rescanFresh({ 消息数: focus.messageCount }, current);
  }
  const rawFocus = obj(b['关注方向']);
  const focusFloor = toNum(rawFocus['楼层'] ?? rawFocus.floor);
  const nowFloor = toNum(current.floor);
  if (focusFloor !== null && nowFloor !== null) {
    return !rescanFresh({ 楼层: focusFloor }, current);
  }
  if (current.rescanCleared) return true;
  const pending = obj(b['待重扫']);
  if (!Object.keys(pending).length) return false;
  const hasNowFloor = current.floor !== undefined && current.floor !== null && current.floor !== '';
  const canCheckPending = (pending['消息数'] !== undefined && pending['消息数'] !== '' && nowCount !== null && nowCount !== undefined)
    || (pending['楼层'] !== undefined && pending['楼层'] !== '' && hasNowFloor);
  if (!canCheckPending) return false;
  return !rescanFresh(pending, current);
}

export function stripTaskTitle(s) {
  return stripTaskTitleWith(s, stripQuestBackendTags);
}

export function matchFormalTask(formalList, title) {
  return matchFormalTaskWith(formalList, title, stripTaskTitle);
}

/**
 * 从酒馆聊天数组（chat[i].variables[swipe_id].stat_data）或消息列表（{ stat }）中提取最近历史楼层的 stat_data。
 * 只读不写，用于反查某条任务是否曾进入过正式「任务列表」。
 */
export function extractHistoryStats(chatOrMessages, limit = 50) {
  if (!Array.isArray(chatOrMessages) || !chatOrMessages.length) return [];
  const out = [];
  for (let i = chatOrMessages.length - 1; i >= 0 && out.length < limit; i -= 1) {
    const m = chatOrMessages[i];
    if (!m || typeof m !== 'object') continue;
    let hs = null;
    if (m.variables && typeof m.variables === 'object') {
      const v = m.variables[m.swipe_id ?? 0];
      if (v && typeof v === 'object' && v.stat_data && typeof v.stat_data === 'object') hs = v.stat_data;
    } else if (m.stat && typeof m.stat === 'object') {
      hs = m.stat;
    } else if (m.stat_data && typeof m.stat_data === 'object') {
      hs = m.stat_data;
    } else if ('任务列表' in m || '事件' in m) {
      hs = m;
    }
    if (hs) out.push(hs);
  }
  return out;
}

/** 检查某条任务是否在历史楼层的正式「任务列表」中出现过（且必须与该层任务情报板上的该条同框）。 */
export function wasInHistoryFormalTasks(historyStats, id, title) {
  if (!Array.isArray(historyStats) || !historyStats.length || !title) return false;
  const norm = stripTaskTitle(title);
  for (const hStat of historyStats) {
    const hFormalMap = obj(obj(hStat)['任务列表']);
    const hKeys = Object.keys(hFormalMap);
    if (!hKeys.length) continue;
    const hFormalList = hKeys
      .map((k) => ({ key: text(k).trim(), status: text(obj(hFormalMap[k])['状态']).trim() }))
      .filter((t) => !!t.key);
    if (!matchFormalTask(hFormalList, title)) continue;

    const hBoard = obj(obj(obj(hStat)['事件'])[BOARD_KEY]);
    const hBoardList = Array.isArray(hBoard['列表'])
      ? hBoard['列表'].map((item, idx) => ({ item, rawKey: '', idx }))
      : Object.entries(obj(hBoard['列表'])).map(([k, v], idx) => ({ item: v, rawKey: text(k).trim(), idx }));
    if (hBoardList.length === 0) continue;
    const onBoard = hBoardList.some(({ item, rawKey, idx }) => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) return false;
      const r = obj(item);
      const itemId = rawKey || text(r['id'] || r['编号']).trim() || `q${idx + 1}`;
      const itemTitle = text(r['标题']).trim();
      if (id && itemId === id && (!itemTitle || itemTitle === title || (norm && stripTaskTitle(itemTitle) === norm))) {
        return true;
      }
      if (itemTitle && (itemTitle === title || (norm && stripTaskTitle(itemTitle) === norm))) return true;
      return false;
    });
    if (!onBoard) continue;
    return true;
  }
  return false;
}

/** 读取原版 /任务列表 下的正式任务条目列表（供 state.js 与 actions.js 共用）。 */
export function formalEntriesOf(stat) {
  return Object.entries(obj(obj(stat)['任务列表']))
    .map(([k, v]) => {
      const f = obj(v);
      return {
        key: text(k).trim(),
        status: text(f['状态']).trim(),
        rank: text(f['等级']).trim(),
        progress: text(f['进展'] || f['行动记录'] || f['最新进展'] || f['记录']).trim(),
        detail: text(f['详情'] || f['描述'] || f['说明'] || f['简介']).trim(),
        goal: text(f['目标'] || f['当前目标']).trim(),
        deadline: text(f['时限'] || f['截止日期'] || f['截止时间']).trim(),
        reward: f['奖励'] ?? f['报酬'] ?? f['预期收益'] ?? '',
      };
    })
    .filter((t) => !!t.key);
}
