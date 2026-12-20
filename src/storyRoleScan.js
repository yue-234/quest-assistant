// 剧情篇章世界书角色隐形扫描目标解析与世界书条目匹配纯逻辑（零宿主副作用，便于单测）。

import { effectiveChatCount, progressChatCount } from './state.js';
import { lastNonSystemIsAssistant } from '../shared/chatCount.js';
import { isStoryArcYielding, readStoryArcState } from './storyArc.js';

export const STORY_ROLE_SCAN_INJECT_ID = 'qa_story_role_scan';

const ROLE_SEP_RE = /[·•・‧･.\s-]+/;
const EXCLUDED_ENTRY_NAME_RE = /任务情报板|任务助手|➡️|开始$|结束$/;
const NON_ROLE_PREFIX_RE = /\[(势力|地点|冒险区域|种族|组织|产业|怪物生态|变量|额外设定|系统|规则|事件|世界设定)\]/;
const ROLE_TAG_RE = /\[(角色|同伴|人物|NPC)\]/i;
const REGEX_LITERAL_RE = /^\/(.+)\/([dgimsuvy]*)$/;

// 极易误触其它场景/地标条目的通用公共场所或类别词，挑主/次关键词时尽量避开
const GENERIC_SCAN_KEYS = new Set([
  '公会', '冒险者公会', '酒馆', '旅馆', '旅店', '学院', '集市', '餐厅', '面包店', '茶馆',
  '咖啡馆', '木屋', '商铺', '古代遗迹', '档案馆', '剧院', '剧团', '前哨站', '法师塔',
  '贵族学院', '贵族学校', '市立图书馆', '图书馆', '教堂', '圣堂', '神殿', '宫殿', '港口',
  '广场', '街道', '森林', '沼泽', '山脉', '遗迹', '暴风雪', '暴雪', '本体', '冒险者',
  '勇者', '英灵', '诗灵', '龙姬', '史莱姆', '决斗', '塑能', '尖塔', '雌小鬼',
]);

function cleanStr(val) {
  return String(val ?? '').trim();
}

function normLower(val) {
  return cleanStr(val).toLowerCase();
}

function extractRoleVariants(roleName) {
  const full = cleanStr(roleName);
  if (!full) return { full: '', parts: [] };
  const parts = full
    .split(ROLE_SEP_RE)
    .map((p) => p.trim())
    .filter((p) => p.length >= 2 && p !== full);
  return { full, parts };
}

function parseScanKey(raw) {
  if (raw instanceof RegExp) {
    try {
      const safeFlags = raw.flags.replace(/[gy]/g, '');
      return { isRegex: true, regex: new RegExp(raw.source, safeFlags), text: '' };
    } catch {
      return null;
    }
  }
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const m = trimmed.match(REGEX_LITERAL_RE);
  if (m) {
    try {
      const safeFlags = m[2].replace(/[gy]/g, '');
      return { isRegex: true, regex: new RegExp(m[1], safeFlags), text: '' };
    } catch {
      return null;
    }
  }
  return { isRegex: false, regex: null, text: trimmed };
}

function keyMatchesText(parsedKey, candidateText) {
  if (!parsedKey || !candidateText) return false;
  if (parsedKey.isRegex) {
    try {
      return parsedKey.regex.test(candidateText);
    } catch {
      return false;
    }
  }
  return normLower(candidateText).includes(normLower(parsedKey.text));
}

function normalizeEntry(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const name = cleanStr(raw.name ?? raw.comment);
  const enabled = typeof raw.enabled === 'boolean'
    ? raw.enabled
    : (typeof raw.disable === 'boolean' ? !raw.disable : true);

  const strategy = raw.strategy && typeof raw.strategy === 'object' ? raw.strategy : null;
  const strategyType = strategy?.type
    || (raw.constant === true ? 'constant' : (raw.vectorized === true ? 'vectorized' : 'selective'));

  const rawKeys = Array.isArray(strategy?.keys)
    ? strategy.keys
    : (Array.isArray(raw.key) ? raw.key : []);
  const keys = rawKeys.map(parseScanKey).filter(Boolean);

  const secObj = strategy?.keys_secondary && typeof strategy.keys_secondary === 'object'
    ? strategy.keys_secondary
    : null;
  const rawSecKeys = Array.isArray(secObj?.keys)
    ? secObj.keys
    : (Array.isArray(raw.keysecondary) ? raw.keysecondary : []);
  const secKeys = rawSecKeys.map(parseScanKey).filter(Boolean);

  let secLogic = cleanStr(secObj?.logic);
  if (!secLogic) {
    const leg = raw.selectiveLogic;
    if (leg === 1) secLogic = 'not_all';
    else if (leg === 2) secLogic = 'not_any';
    else if (leg === 3) secLogic = 'and_all';
    else secLogic = 'and_any';
  }

  return {
    name,
    enabled,
    strategyType,
    keys,
    secKeys,
    secLogic,
  };
}

function isSpecificKey(key) {
  return Boolean(key) && !GENERIC_SCAN_KEYS.has(key);
}

/** 评估单个世界书条目与目标角色名的匹配得分；<= 0 表示不匹配。 */
function scoreEntryForRole(entry, roleName) {
  if (!entry || !roleName) return 0;
  if (entry.name && EXCLUDED_ENTRY_NAME_RE.test(entry.name)) return 0;

  const { full, parts } = extractRoleVariants(roleName);
  const fullL = normLower(full);
  const nameL = normLower(entry.name);
  const isRoleTagged = ROLE_TAG_RE.test(entry.name);
  if (!isRoleTagged && NON_ROLE_PREFIX_RE.test(entry.name)) return 0;

  let score = 0;

  // 1. 条目标题精确/分段命中
  if (nameL) {
    if (nameL === fullL) score += 120;
    else if (nameL.includes(`[${fullL}]`) || nameL.includes(`${fullL}(`) || nameL.includes(`${fullL}（`)) score += 105;
    else if (nameL.includes(fullL)) score += 85;
    else if (parts.length > 0 && parts.some((p) => {
      const pL = normLower(p);
      return nameL.includes(`[${pL}]`) || nameL.includes(`${pL}(`) || nameL.includes(`${pL}（`) || nameL.includes(pL);
    })) {
      score += 55;
    }
  }

  // 2. 主关键词命中（区分普通明文词与正则 key；绝不对正则源码做字面 includes）
  let bestKeyScore = 0;
  for (const pk of entry.keys) {
    if (pk.isRegex) {
      if (keyMatchesText(pk, full)) {
        bestKeyScore = Math.max(bestKeyScore, 90);
      } else if (parts.length > 0 && parts.some((p) => keyMatchesText(pk, p))) {
        bestKeyScore = Math.max(bestKeyScore, 60);
      }
      continue;
    }
    const k = pk.text;
    const kL = normLower(k);
    if (!kL) continue;
    if (kL === fullL) {
      bestKeyScore = Math.max(bestKeyScore, 100);
    } else if (fullL.includes(kL) && k.length >= 2 && isSpecificKey(k)) {
      bestKeyScore = Math.max(bestKeyScore, 75);
    } else if (kL.includes(fullL) && full.length >= 2 && isSpecificKey(k)) {
      bestKeyScore = Math.max(bestKeyScore, 65);
    } else if (parts.length > 0 && parts.some((p) => normLower(p) === kL && isSpecificKey(k))) {
      bestKeyScore = Math.max(bestKeyScore, 60);
    }
  }
  score += bestKeyScore;

  // 若标题与主关键词均未命中，仅次关键词偶发重名不认作该角色条目
  if (score <= 0) return 0;

  // 3. 角色标签加分
  if (isRoleTagged) score += 45;

  // 4. 次关键词确认加分（很多命定角色条目主/次词都会带角色名）
  if (entry.secKeys.some((psk) => {
    if (psk.isRegex) return keyMatchesText(psk, full);
    const sk = psk.text;
    const skL = normLower(sk);
    return skL === fullL || (fullL.includes(skL) && sk.length >= 2 && isSpecificKey(sk));
  })) {
    score += 15;
  }

  return score;
}

function keyMatchPriority(key, roleName) {
  const { full, parts } = extractRoleVariants(roleName);
  const kL = normLower(key);
  const fullL = normLower(full);
  if (!kL) return -1;
  let pri = isSpecificKey(key) ? 100 : 0;
  if (kL === fullL) pri += 80;
  else if (fullL.includes(kL) && key.length >= 2) pri += 60;
  else if (kL.includes(fullL) && full.length >= 2) pri += 50;
  else if (parts.some((p) => normLower(p) === kL)) pri += 45;
  // 专一词中稍长者更不容易误触其他条目
  pri += Math.min(key.length, 12);
  return pri;
}

/** 为已启用绿灯条目构造尽量克制、且能稳定命中主/次条件的隐形扫描串（不拼接正则字面源码）。 */
function buildSelectiveScanText(entry, roleName) {
  const fallback = cleanStr(roleName);
  if (!entry.keys.length) return fallback;

  const { parts } = extractRoleVariants(fallback);
  const plainKeys = entry.keys.filter((pk) => !pk.isRegex).map((pk) => pk.text);
  const regexKeys = entry.keys.filter((pk) => pk.isRegex);

  let primaryKey = '';
  if (plainKeys.length > 0) {
    const sortedPrimary = plainKeys
      .slice()
      .sort((a, b) => keyMatchPriority(b, fallback) - keyMatchPriority(a, fallback));
    primaryKey = sortedPrimary[0] || '';
  }
  // 若全是正则主词（或最高分明文主词是泛词而某正则直接命中明文角色名），优先使用明文角色名/分段
  if (regexKeys.length > 0 && (!primaryKey || !isSpecificKey(primaryKey))) {
    if (regexKeys.some((rk) => keyMatchesText(rk, fallback))) {
      primaryKey = fallback;
    } else {
      const matchedPart = parts.find((p) => regexKeys.some((rk) => keyMatchesText(rk, p)));
      if (matchedPart) primaryKey = matchedPart;
    }
  }
  if (!primaryKey) primaryKey = fallback;

  const chosen = [primaryKey];
  const joinedText = () => chosen.join(' ');
  const chosenHasToken = (tok) => {
    const tL = normLower(tok);
    return Boolean(tL && chosen.some((c) => normLower(c).includes(tL)));
  };

  if (entry.secKeys.length > 0) {
    if (entry.secLogic === 'and_any') {
      // 如果当前扫描串已能命中任意次关键词（明文或正则），则无需再额外塞地名等次关键词
      const alreadyHitsSec = entry.secKeys.some((psk) => keyMatchesText(psk, joinedText()));
      if (!alreadyHitsSec) {
        const plainSec = entry.secKeys.filter((psk) => !psk.isRegex).map((psk) => psk.text);
        const regexSec = entry.secKeys.filter((psk) => psk.isRegex);
        let pickedSec = '';
        if (regexSec.length > 0 && regexSec.some((rk) => keyMatchesText(rk, fallback))) {
          pickedSec = fallback;
        } else if (plainSec.length > 0) {
          const sortedSec = plainSec
            .slice()
            .sort((a, b) => keyMatchPriority(b, fallback) - keyMatchPriority(a, fallback));
          pickedSec = sortedSec[0] || '';
        }
        if (pickedSec && !chosenHasToken(pickedSec)) {
          chosen.push(pickedSec);
        }
      }
    } else if (entry.secLogic === 'and_all') {
      for (const psk of entry.secKeys) {
        if (keyMatchesText(psk, joinedText())) continue;
        if (!psk.isRegex && !chosenHasToken(psk.text)) {
          chosen.push(psk.text);
        } else if (psk.isRegex && keyMatchesText(psk, fallback) && !chosenHasToken(fallback)) {
          chosen.push(fallback);
        }
      }
    }
    // not_any / not_all：绝不追加 secKeys，只靠 primaryKey 命中
  }

  return chosen.join(' ');
}

/** 判定条目是否直接匹配目标角色本体（区分本体替代条目 vs 仅同姓分段或标题注释弱提及）。 */
function isDirectRoleMatch(entry, roleName) {
  if (!entry || !roleName) return false;
  const { full, parts } = extractRoleVariants(roleName);
  const fullL = normLower(full);
  const nameL = normLower(entry.name);
  if (!fullL) return false;

  const titleHasFull = Boolean(nameL && nameL.includes(fullL));
  if (entry.strategyType === 'constant') {
    return titleHasFull;
  }

  let hasExactOrRegexFullKey = false;
  let hasRoleSpecificSubKey = false;
  for (const pk of entry.keys) {
    if (pk.isRegex) {
      if (keyMatchesText(pk, full)) {
        hasExactOrRegexFullKey = true;
        break;
      }
      continue;
    }
    const k = pk.text;
    const kL = normLower(k);
    if (!kL) continue;
    if (kL === fullL) {
      hasExactOrRegexFullKey = true;
      break;
    }
    // 例如角色名「天原绘璃奈」，主词为专一简称「绘璃奈」；但排除仅靠同姓（非首段名）弱匹配的情况
    if (fullL.includes(kL) && k.length >= 2 && isSpecificKey(k)) {
      const isOnlyLaterSurnamePart = parts.length >= 2 && parts.slice(1).some((p) => normLower(p) === kL);
      if (!isOnlyLaterSurnamePart) hasRoleSpecificSubKey = true;
    }
  }

  return hasExactOrRegexFullKey || (titleHasFull && hasRoleSpecificSubKey);
}

/**
 * 在当前绑定的世界书条目列表中定位指定角色条目，并产出隐形扫描结论。
 * 返回 status：
 * - 'active'   ：找到已启用绿灯条目，scanText 已按主/次关键词精准构造
 * - 'constant' ：找到已启用蓝灯条目（常驻激活）
 * - 'disabled' ：仅找到处于关闭状态的角色条目（不强行绕过用户开关，给出提示信息）
 * - 'not_found'：当前可读世界书中未命中专属角色条目，回退使用 roleName 本身扫描
 */
export function inspectStoryRoleWorldbook(roleName, bookEntriesList = []) {
  const cleanRole = cleanStr(roleName);
  if (!cleanRole) {
    return { status: 'idle', roleName: '', scanText: '', bookName: '', entryName: '' };
  }

  let bestEnabled = null;
  let bestDisabled = null;

  for (const book of Array.isArray(bookEntriesList) ? bookEntriesList : []) {
    const bookName = cleanStr(book?.bookName);
    const entries = Array.isArray(book?.entries) ? book.entries : [];
    for (const raw of entries) {
      const entry = normalizeEntry(raw);
      if (!entry) continue;
      const score = scoreEntryForRole(entry, cleanRole);
      if (score <= 0) continue;
      const cand = { score, bookName, entry };
      if (entry.enabled) {
        if (!bestEnabled || cand.score > bestEnabled.score) bestEnabled = cand;
      } else if (!bestDisabled || cand.score > bestDisabled.score) {
        bestDisabled = cand;
      }
    }
  }

  if (
    bestDisabled
    && (
      !bestEnabled
      || (!isDirectRoleMatch(bestEnabled.entry, cleanRole) && bestDisabled.score >= bestEnabled.score + 20)
    )
  ) {
    return {
      status: 'disabled',
      roleName: cleanRole,
      scanText: '',
      bookName: bestDisabled.bookName,
      entryName: bestDisabled.entry.name,
    };
  }

  if (bestEnabled) {
    const { bookName, entry } = bestEnabled;
    if (entry.strategyType === 'constant') {
      return {
        status: 'constant',
        roleName: cleanRole,
        scanText: cleanRole,
        bookName,
        entryName: entry.name,
      };
    }
    return {
      status: 'active',
      roleName: cleanRole,
      scanText: buildSelectiveScanText(entry, cleanRole),
      bookName,
      entryName: entry.name,
    };
  }

  return {
    status: 'not_found',
    roleName: cleanRole,
    scanText: cleanRole,
    bookName: '',
    entryName: '',
  };
}

/**
 * 依据当前 stat 与聊天上下文，解析此时应当维持隐形世界书扫描的剧情篇章角色目标。
 * 返回 null 表示当前无需扫描（应撤回旧注入）。
 */
export function resolveStoryRoleScanTarget(
  stat,
  { chat = null, chatCount = null, progressCount = null, lastIsAssistant = null, eventHooks = null } = {},
) {
  if (!stat || typeof stat !== 'object') return null;
  if (isStoryArcYielding(stat, { eventHooks })) return null;

  const effCount = progressCount ?? chatCount ?? progressChatCount(chat) ?? effectiveChatCount(chat);
  const effLastIsAssistant = typeof lastIsAssistant === 'boolean'
    ? lastIsAssistant
    : (Array.isArray(chat) ? lastNonSystemIsAssistant(chat) : null);
  const sa = readStoryArcState(stat, { chatCount: effCount, lastIsAssistant: effLastIsAssistant, eventHooks });

  if (sa.active) {
    if (sa.active.away || sa.active.pendingWrap) return null;
    if (sa.active.hero?.source !== '世界书') return null;
    const roleName = cleanStr(sa.active.hero.name);
    return roleName ? { roleName, mode: 'active' } : null;
  }

  if (sa.pending && !sa.pending.expired) {
    if (sa.pending.source === '原创') return null;
    const roleName = cleanStr(sa.pending.roleName);
    return roleName ? { roleName, mode: 'pending' } : null;
  }

  if (
    sa.omen
    && (sa.omen.source === '世界书' || (sa.omen.season >= 2 && sa.omen.source === ''))
    && (sa.omen.wakeActive || sa.omen.justMet)
  ) {
    const roleName = cleanStr(sa.omen.heroName);
    return roleName ? { roleName, mode: 'omen' } : null;
  }

  return null;
}
