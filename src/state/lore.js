// 旅途见闻、世界词条与任务时限解析（含区域聚合索引优化）。

import {
  DATA,
  obj,
  text,
  safeStr,
  LORE_CATEGORIES,
  normalizeDay,
  normalizeLoreCategory,
  parseEraYmd,
  classifyLoreNote,
  isLoreItemRecord,
  normalizeRawLoreItems,
  normGeo,
  resolveRegionText,
  sameRegion,
} from './common.js';

const AFTERMATH_TONE_MAP = { 绿: 'green', 黄: 'yellow', 红: 'red' };
const MONTH_PREFIX = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
const validMD = (m, d) => m >= 1 && m <= 12 && d >= 1 && d <= 31;
const ymdOrd = (y, mo, d) => y * 365 + MONTH_PREFIX[mo - 1] + d;

function parseYmdInfo(raw) {
  const norm = normalizeDay(raw);
  if (!norm) return null;
  const m = norm.match(/(\d+)\s*年?-(\d{1,2})\s*月?-(\d{1,2})\s*日?/);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  return validMD(mo, d) ? { y, mo, d, ord: ymdOrd(y, mo, d) } : null;
}

function parseUntilOrdinal(untilRaw, curInfo) {
  const raw = text(untilRaw).trim();
  if (!raw || /(?:^|[^a-zA-Z0-9_])[vV]\d+\.\d+(?:\.\d+)?/.test(raw)) return null;
  const norm = normalizeDay(raw);
  const ymd = norm.match(/(\d+)\s*年?-(\d{1,2})\s*月?-(\d{1,2})\s*日?/);
  if (ymd) {
    const y = Number(ymd[1]);
    const mo = Number(ymd[2]);
    const d = Number(ymd[3]);
    return validMD(mo, d) ? ymdOrd(y, mo, d) : null;
  }
  const md = norm.match(/(?:^|[^\d])(\d{1,2})月-(\d{1,2})日/);
  if (md && curInfo) {
    const mo = Number(md[1]);
    const d = Number(md[2]);
    if (!validMD(mo, d)) return null;
    let ord = ymdOrd(curInfo.y, mo, d);
    if (ord < curInfo.ord - 180) ord = ymdOrd(curInfo.y + 1, mo, d);
    else if (ord > curInfo.ord + 180) ord = ymdOrd(Math.max(0, curInfo.y - 1), mo, d);
    return ord;
  }
  return null;
}

const DEADLINE_PLACEHOLDER_RE = /^(?:无|不限|无期限|无限期|无时限|长期|长期有效|暂无|永久|常驻|待定|未定|视情况|无截止|不设限|none|n\/a|null|undefined|[-—–~～/\\·•]+)$/i;
export const RELATIVE_DEADLINE_DAYS_RE = /^(?:约|大约|约莫|还剩|剩余|剩|最多|至多|限)?\s*(\d{1,3})\s*(?:个)?(?:天|日)(?:内|以内|之内|后|之后|左右|期限)?$/;

/** 清洗任务时限并基于当前世界日派生剩余天数（占位词如「无/不限/长期」归一化为空；支持结合更新日兜底换算老存档相对天数如「10天 / 3日内」）。 */
export function normalizeQuestDeadline(raw, currentDay = '', baseDay = '') {
  const cleaned = safeStr(raw).replace(/[\u200b-\u200d\ufeff]/g, '').trim();
  if (!cleaned || DEADLINE_PLACEHOLDER_RE.test(cleaned)) {
    return { deadline: '', daysLeft: null };
  }
  let daysLeft = null;
  if (currentDay) {
    const curInfo = parseYmdInfo(currentDay);
    if (curInfo) {
      const stripped = cleaned.replace(/^(?:截止至|截止|截至|至)\s*/, '').replace(/\s*(?:前|之前|以前|为止|截止)$/, '').trim();
      const ord = parseUntilOrdinal(stripped || cleaned, curInfo);
      if (ord !== null) {
        daysLeft = ord - curInfo.ord;
      } else if (baseDay) {
        const relMatch = RELATIVE_DEADLINE_DAYS_RE.exec(cleaned);
        if (relMatch) {
          const relDays = Number(relMatch[1]);
          const baseInfo = parseYmdInfo(baseDay);
          if (Number.isFinite(relDays) && relDays >= 0 && relDays <= 365 && baseInfo && baseInfo.ord <= curInfo.ord) {
            daysLeft = (baseInfo.ord + relDays) - curInfo.ord;
          }
        }
      }
    }
  }
  return { deadline: cleaned, daysLeft };
}

/** 解析单条区域/世界词条，支持「[绿/黄/红][至到期日]【短标签】正文」（前缀顺序任意）、无色阶与旧纯文本兼容格式。 */
export function parseAftermathEntry(raw, currentDay = '') {
  if (typeof raw !== 'string') {
    return { text: '', tone: '', tag: '', body: '', until: '', isTemp: false, daysLeft: null, expired: false };
  }
  const str = raw.trim();
  if (!str) {
    return { text: '', tone: '', tag: '', body: '', until: '', isTemp: false, daysLeft: null, expired: false };
  }
  let rest = str;
  let tone = '';
  let until = '';
  for (let guard = 0; guard < 4; guard += 1) {
    if (!tone) {
      const toneMatch = rest.match(/^(?:\[([绿黄红])\]|【([绿黄红])】)\s*/);
      if (toneMatch) {
        tone = AFTERMATH_TONE_MAP[toneMatch[1] || toneMatch[2]] || '';
        rest = rest.slice(toneMatch[0].length);
        continue;
      }
    }
    if (!until) {
      const untilMatch = rest.match(/^(?:\[\s*至\s*([^\]]+)\]|【\s*至\s*([^】]+)】)\s*/);
      if (untilMatch) {
        until = (untilMatch[1] || untilMatch[2] || '').trim();
        rest = rest.slice(untilMatch[0].length);
        continue;
      }
    }
    break;
  }
  const tagMatch = rest.match(/^【([^】]{1,12})】\s*([\s\S]*)$/);
  const tag = tagMatch ? tagMatch[1].trim() : '';
  const body = tagMatch ? tagMatch[2].trim() : (rest.trim() || str);
  const isTemp = !!until;
  let daysLeft = null;
  if (isTemp && currentDay) {
    const curInfo = parseYmdInfo(currentDay);
    if (curInfo) {
      const untilOrd = parseUntilOrdinal(until, curInfo);
      if (untilOrd !== null) {
        daysLeft = untilOrd - curInfo.ord;
      }
    }
  }
  const expired = daysLeft !== null && daysLeft < 0;
  return { text: str, tone, tag, body, until, isTemp, daysLeft, expired };
}

/** 判断单条区域/世界词条是否已到期失效。 */
export function isAftermathEntryExpired(raw, currentDay) {
  return parseAftermathEntry(raw, currentDay).expired;
}

/** 解析全大陆旅途见闻与足迹时间轴，支持按当前游戏日动态派生当代/尘封/异时/无期分层。 */
export function parseLoreState(board, currentDay, currentRegion, aftermathRoot = {}, geoData = null) {
  const loreRoot = obj(board['见闻']);
  const visitMap = obj(board['区域访问日']);
  const eraYears = DATA.questBoard.loreEraYears || 15;
  const byRegion = new Map();
  const rawGroupCache = new Map();
  const keyNormGroups = new Map();
  const nameNormGroups = new Map();
  const groupRefs = [];

  const indexGroup = (alias, group, map) => {
    const n = normGeo(alias);
    if (n && !map.has(n)) map.set(n, group);
  };

  const ensureGroup = (rawKey) => {
    const label = safeStr(rawKey).trim();
    if (!label || label === '世界') return null;
    if (rawGroupCache.has(label)) return rawGroupCache.get(label);

    const parsed = resolveRegionText(label, geoData);
    const displayName = parsed.name || label;
    const pk = normGeo(parsed.key);
    const pn = normGeo(parsed.name);
    const ln = normGeo(label);

    let matched = (pk && keyNormGroups.get(pk))
      || (pn && nameNormGroups.get(pn))
      || (ln && nameNormGroups.get(ln))
      || null;
    if (!matched && groupRefs.length) {
      for (let i = 0; i < groupRefs.length; i += 1) {
        const entry = groupRefs[i];
        const g = entry.group;
        if (sameRegion(parsed, g.regionKey, g.regionName, geoData)) {
          matched = g;
          break;
        }
        if (sameRegion(entry.ref, label, label, geoData)) {
          matched = g;
          break;
        }
      }
    }
    if (matched) {
      rawGroupCache.set(label, matched);
      indexGroup(label, matched, nameNormGroups);
      return matched;
    }

    const isCurrent = !!(
      (currentRegion.key || currentRegion.name)
      && sameRegion(currentRegion, label, label, geoData)
    );
    const group = {
      regionKey: isCurrent ? (currentRegion.name || currentRegion.key || displayName) : displayName,
      regionName: isCurrent ? (currentRegion.name || displayName) : displayName,
      rawKeys: [],
      isCurrent,
      lastVisitDay: '',
      lastVisitOrd: null,
      notes: [],
      contemporary: [],
      archived: [],
      aftermathEntries: [],
      aftermathCount: 0,
    };
    byRegion.set(group.regionKey, group);
    groupRefs.push({
      group,
      ref: { key: group.regionKey, name: group.regionName, raw: group.regionName },
    });
    indexGroup(parsed.key, group, keyNormGroups);
    indexGroup(group.regionKey, group, keyNormGroups);
    indexGroup(group.regionName, group, nameNormGroups);
    indexGroup(displayName, group, nameNormGroups);
    indexGroup(label, group, nameNormGroups);
    rawGroupCache.set(label, group);
    return group;
  };

  if (currentRegion.name || currentRegion.key) {
    ensureGroup(currentRegion.name || currentRegion.key);
  }

  for (const [k, rawVal] of Object.entries(loreRoot)) {
    const group = ensureGroup(k);
    if (!group) continue;
    if (!group.rawKeys.includes(k)) group.rawKeys.push(k);
    const rawList = Array.isArray(rawVal) ? rawVal : normalizeRawLoreItems(rawVal);
    for (let idx = 0; idx < rawList.length; idx += 1) {
      const item = rawList[idx];
      if (!isLoreItemRecord(item)) continue;
      const r = obj(item);
      const rawDate = safeStr(r['日期'] ?? r['记录日'] ?? r.date).trim();
      const date = normalizeDay(rawDate) || rawDate;
      const category = normalizeLoreCategory(r['分类'] ?? r.category);
      const title = safeStr(r['标题'] ?? r.title).trim();
      const body = safeStr(r['正文'] ?? r['内容'] ?? r.body).trim();
      const cls = classifyLoreNote({ date }, currentDay, eraYears);
      const entry = {
        rawKey: k,
        index: idx,
        regionKey: group.regionKey,
        regionName: group.regionName,
        date,
        category,
        title,
        body,
        layer: cls.layer,
        deltaDays: cls.deltaDays,
        yearsAbs: cls.yearsAbs,
        crossEra: cls.crossEra,
        shortFuture: cls.shortFuture,
        isSameDay: cls.isSameDay,
      };
      group.notes.push(entry);
      if (cls.layer === 'contemporary') group.contemporary.push(entry);
      else group.archived.push(entry);
      if (cls.noteYmd && (group.lastVisitOrd === null || cls.noteYmd.ord > group.lastVisitOrd)) {
        group.lastVisitOrd = cls.noteYmd.ord;
        if (!group.lastVisitDay) group.lastVisitDay = date;
      }
    }
  }

  for (const [k, v] of Object.entries(visitMap)) {
    const group = ensureGroup(k);
    if (!group) continue;
    const d = normalizeDay(v);
    const ymd = parseEraYmd(d);
    if (d && (!group.lastVisitDay || (ymd && (group.lastVisitOrd === null || ymd.ord >= group.lastVisitOrd)))) {
      group.lastVisitDay = d;
      if (ymd) group.lastVisitOrd = ymd.ord;
    }
  }

  const maxAftermath = DATA.questBoard.maxAftermathPerScope || 3;
  const maxTempAftermath = DATA.questBoard.maxTempAftermathPerScope || 2;
  for (const [k, v] of Object.entries(aftermathRoot || {})) {
    const kk = safeStr(k).trim();
    if (!kk || kk === '世界') continue;
    const group = ensureGroup(kk);
    if (!group) continue;
    const list = Array.isArray(v) ? v : (typeof v === 'string' ? [v] : []);
    list.forEach((s, idx) => {
      if (typeof s !== 'string') return;
      const parsed = parseAftermathEntry(s, currentDay);
      if (parsed.text && !parsed.expired) {
        group.aftermathEntries.push({ key: k, index: idx, ...parsed });
      }
    });
  }
  for (const group of byRegion.values()) {
    if (group.aftermathEntries.length) {
      const permIdx = [];
      const tempIdx = [];
      group.aftermathEntries.forEach((e, i) => {
        if (e.isTemp) tempIdx.push(i);
        else permIdx.push(i);
      });
      const keep = new Set([...permIdx.slice(-maxAftermath), ...tempIdx.slice(-maxTempAftermath)]);
      group.aftermathEntries = group.aftermathEntries.filter((_, i) => keep.has(i));
    }
    group.aftermathCount = group.aftermathEntries.length;
  }

  const regions = Array.from(byRegion.values()).sort((a, b) => {
    if (a.isCurrent !== b.isCurrent) return a.isCurrent ? -1 : 1;
    if (a.lastVisitOrd !== null && b.lastVisitOrd !== null && a.lastVisitOrd !== b.lastVisitOrd) {
      return b.lastVisitOrd - a.lastVisitOrd;
    }
    if (a.lastVisitOrd !== null) return -1;
    if (b.lastVisitOrd !== null) return 1;
    return b.notes.length - a.notes.length;
  });

  const currentGroup = regions.find((g) => g.isCurrent) || null;
  const totalNotes = regions.reduce((sum, g) => sum + g.notes.length, 0);

  return {
    currentRegionKey: currentGroup ? currentGroup.regionKey : (currentRegion.name || currentRegion.key || ''),
    current: currentGroup || {
      regionKey: currentRegion.name || currentRegion.key || '',
      regionName: currentRegion.name || currentRegion.key || '',
      rawKeys: [],
      isCurrent: true,
      lastVisitDay: currentDay || '',
      lastVisitOrd: null,
      notes: [],
      contemporary: [],
      archived: [],
      aftermathEntries: [],
      aftermathCount: 0,
    },
    regions,
    totalNotes,
    maxContemporary: DATA.questBoard.maxLorePerRegion || 4,
    maxTotal: DATA.questBoard.maxLoreTotalPerRegion || 12,
  };
}
