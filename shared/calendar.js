// 世界历法、日期解析与旅途见闻分层纯函数（前后端与世界书唯一真源）。

import { DATA } from './config.js';

const safeStr = (v) => (typeof v === 'string' ? v : (typeof v === 'number' && Number.isFinite(v) ? String(v) : ''));

export const MONTH_DAYS_STD = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
export const MONTH_PREFIX_STD = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
export const LORE_CATEGORIES = ['风貌', '食宿', '民风', '奇闻', '人情'];

export function validMD(m, d) {
  return m >= 1 && m <= 12 && d >= 1 && d <= 31;
}

export function ymdOrd(y, mo, d) {
  return y * 365 + MONTH_PREFIX_STD[mo - 1] + d;
}

/** 将各类世界时间格式归一为稳定的「世界日」键。 */
export function normalizeDay(raw) {
  const s = safeStr(raw).trim();
  if (!s) return '';

  const ymd = s.match(/^(.*?)(\d+)\s*年.*?(\d{1,2})\s*月.*?(\d{1,2})\s*日/);
  if (ymd) {
    const era = (ymd[1] || '').replace(/[\s-]+$/g, '');
    return `${era}${Number(ymd[2])}年-${Number(ymd[3])}月-${Number(ymd[4])}日`;
  }

  const md = s.match(/^(.*?)(\d{1,2})\s*月.*?(\d{1,2})\s*日/);
  if (md) {
    const prefix = (md[1] || '').replace(/[\s-]+$/g, '');
    return `${prefix}${Number(md[2])}月-${Number(md[3])}日`;
  }

  const iso = s.match(/^(.*?)(\d{1,6})[-/.](\d{1,2})[-/.](\d{1,2})(?=$|[\sT\-–—,，(（])/);
  if (iso) {
    const prefix = (iso[1] || '').replace(/[\s-]+$/g, '');
    const m = String(Number(iso[3])).padStart(2, '0');
    const d = String(Number(iso[4])).padStart(2, '0');
    return `${prefix}${iso[2]}-${m}-${d}`;
  }

  const stripped = s
    .replace(/[\sT\-–—,，]+(?:星期|周|礼拜)[一二三四五六日天].*$/, '')
    .replace(/[\sT\-–—,，]+\d{1,2}:\d{2}(?::\d{2})?.*$/, '')
    .replace(/[\s\-–—,，]+(?:凌晨|拂晓|黎明|清晨|早晨|早上|上午|正午|中午|午后|下午|傍晚|黄昏|晚上|夜晚|深夜|午夜).*$/, '')
    .trim();
  const base = stripped || s.split(/\s+/)[0].split('T')[0];
  return base.length > 32 ? base.slice(0, 32) : base;
}

/** 归一化旅途见闻分类（5 选 1，缺省回退「风貌」）。 */
export function normalizeLoreCategory(raw) {
  const s = safeStr(raw).trim();
  return LORE_CATEGORIES.includes(s) ? s : '风貌';
}

/** 严格解析带可选纪元前缀的完整年月日（缺年份、负数年份、版本号或非法月日一律返回 null）。 */
export function parseEraYmd(raw) {
  const s = safeStr(raw).trim();
  if (
    !s
    || /(?:^|[^a-zA-Z0-9_])[vV]\d+\.\d+(?:\.\d+)?/.test(s)
    || /(?:^|[^\d])-\s*\d+\s*年/.test(s)
    || /^\s*-\d+[-/.]/.test(s)
  ) return null;
  const norm = normalizeDay(s);
  if (!norm) return null;
  let eraRaw = '';
  let y = 0;
  let mo = 0;
  let d = 0;
  const ymd = norm.match(/^(.*?)(\d+)年-(\d{1,2})月-(\d{1,2})日$/);
  if (ymd) {
    eraRaw = ymd[1] || '';
    y = Number(ymd[2]);
    mo = Number(ymd[3]);
    d = Number(ymd[4]);
  } else {
    const iso = norm.match(/^(.*?)(\d{1,6})-(\d{1,2})-(\d{1,2})$/);
    if (!iso) return null;
    eraRaw = iso[1] || '';
    y = Number(iso[2]);
    mo = Number(iso[3]);
    d = Number(iso[4]);
  }
  if (/(?:^|[^\d])-\s*$/.test(eraRaw)) return null;
  if (!validMD(mo, d)) return null;
  const era = eraRaw.replace(/[\s\-·•・]+/g, '');
  return { era, y, mo, d, ord: ymdOrd(y, mo, d) };
}

/** 计算同纪元两个日期的非负天数差（任一缺年份、跨纪元或倒挂一律返回 null）。 */
export function sameEraGapDays(fromDateRaw, toDateRaw) {
  const fromYmd = parseEraYmd(fromDateRaw);
  const toYmd = parseEraYmd(toDateRaw);
  if (!fromYmd || !toYmd) return null;
  if (fromYmd.era && toYmd.era && fromYmd.era !== toYmd.era) return null;
  const diff = toYmd.ord - fromYmd.ord;
  return diff >= 0 ? diff : null;
}

/** 将游戏内天数差换算为自然可读跨度（<60天按天、60..364天按月、>=365天按半年刻度）。 */
export function formatElapsedSpan(days) {
  const n = Number(days);
  if (!Number.isFinite(n) || n <= 0) return '';
  const d = Math.floor(n);
  if (d < 60) return `约${d}天`;
  if (d < 365) return `约${Math.min(11, Math.max(2, Math.round(d / 30)))}个月`;
  const halfYears = Math.max(1, Math.round((d / 365) * 2) / 2);
  if (Math.floor(halfYears) === halfYears) return `约${halfYears}年`;
  return `约${Math.floor(halfYears)}年半`;
}

/** 旅途见闻双向跨时代分层纯函数：严格划分 contemporary / past / future / undated。 */
export function classifyLoreNote(noteOrDate, curDateRaw, eraYears = DATA.questBoard.loreEraYears || 15) {
  const rawDate = (noteOrDate && typeof noteOrDate === 'object')
    ? (noteOrDate.date ?? noteOrDate['日期'] ?? noteOrDate['记录日'] ?? '')
    : noteOrDate;
  const noteYmd = parseEraYmd(rawDate);
  const curYmd = parseEraYmd(curDateRaw);
  const thresholdDays = Math.max(1, Number(eraYears) || 15) * 365;
  if (!noteYmd || !curYmd) {
    return {
      layer: 'undated',
      deltaDays: null,
      yearsAbs: 0,
      sameEra: false,
      crossEra: false,
      isSameDay: false,
      shortFuture: false,
      noteYmd,
    };
  }
  if (noteYmd.era && curYmd.era && noteYmd.era !== curYmd.era) {
    return {
      layer: 'past',
      deltaDays: null,
      yearsAbs: 0,
      sameEra: false,
      crossEra: true,
      isSameDay: false,
      shortFuture: false,
      noteYmd,
    };
  }
  const deltaDays = curYmd.ord - noteYmd.ord;
  const absDays = Math.abs(deltaDays);
  const yearsAbs = absDays >= 365 ? Math.max(1, Math.round(absDays / 365)) : 0;
  const isSameDay = deltaDays === 0;
  if (absDays < thresholdDays) {
    return {
      layer: 'contemporary',
      deltaDays,
      yearsAbs,
      sameEra: true,
      crossEra: false,
      isSameDay,
      shortFuture: deltaDays < 0,
      noteYmd,
    };
  }
  return {
    layer: deltaDays > 0 ? 'past' : 'future',
    deltaDays,
    yearsAbs,
    sameEra: true,
    crossEra: false,
    isSameDay: false,
    shortFuture: false,
    noteYmd,
  };
}

/** 将标准世界日字符串按自然历法推移指定天数（无法解析时原样回退）。 */
export function addWorldDays(rawDay, deltaDays = 1) {
  const norm = normalizeDay(rawDay);
  if (!norm) return '';
  const delta = Math.trunc(Number(deltaDays) || 0);
  if (delta === 0) return norm;

  const shiftYmd = (y, mo, d, step) => {
    let year = y;
    let month = mo;
    let day = d + step;
    while (day > MONTH_DAYS_STD[month - 1]) {
      day -= MONTH_DAYS_STD[month - 1];
      month += 1;
      if (month > 12) {
        month = 1;
        year += 1;
      }
    }
    while (day < 1) {
      month -= 1;
      if (month < 1) {
        month = 12;
        year = Math.max(0, year - 1);
      }
      day += MONTH_DAYS_STD[month - 1];
    }
    return { y: year, mo: month, d: day };
  };

  const ymd = norm.match(/^(.*?)(\d+)年-(\d{1,2})月-(\d{1,2})日$/);
  if (ymd) {
    const mo = Number(ymd[3]);
    const d = Number(ymd[4]);
    if (validMD(mo, d)) {
      const shifted = shiftYmd(Number(ymd[2]), mo, d, delta);
      return `${ymd[1]}${shifted.y}年-${shifted.mo}月-${shifted.d}日`;
    }
  }

  const md = norm.match(/^(.*?)(\d{1,2})月-(\d{1,2})日$/);
  if (md) {
    const mo = Number(md[2]);
    const d = Number(md[3]);
    if (validMD(mo, d)) {
      const shifted = shiftYmd(0, mo, d, delta);
      return `${md[1]}${shifted.mo}月-${shifted.d}日`;
    }
  }

  const iso = norm.match(/^(.*?)(\d{1,6})-(\d{1,2})-(\d{1,2})$/);
  if (iso) {
    const mo = Number(iso[3]);
    const d = Number(iso[4]);
    if (validMD(mo, d)) {
      const shifted = shiftYmd(Number(iso[2]), mo, d, delta);
      return `${iso[1]}${shifted.y}-${String(shifted.mo).padStart(2, '0')}-${String(shifted.d).padStart(2, '0')}`;
    }
  }

  return norm;
}

export function isLoreItemRecord(item) {
  if (!item || typeof item !== 'object' || Array.isArray(item)) return false;
  return Boolean(
    safeStr(item['标题'] ?? item.title).trim()
    || safeStr(item['正文'] ?? item['内容'] ?? item.body).trim(),
  );
}

/** 兼容 MVU 对象化容器的见闻数组归一化。 */
export function normalizeRawLoreItems(rawVal) {
  if (Array.isArray(rawVal)) return rawVal.filter(isLoreItemRecord);
  if (!rawVal || typeof rawVal !== 'object') return [];
  if (isLoreItemRecord(rawVal)) return [rawVal];
  const keys = Object.keys(rawVal);
  const ordered = keys.length > 1 && keys.every((k) => /^\d+$/.test(k))
    ? keys.slice().sort((a, b) => Number(a) - Number(b))
    : keys;
  return ordered.map((k) => rawVal[k]).filter(isLoreItemRecord);
}
