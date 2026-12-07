// 独立任务助手的状态推算。只读 stat_data 与聊天记录，不修改任何数据。
// 与「任务助手-世界书.ejs」采用同一套区域识别、去后缀匹配与三合一完结判定算法。

import { DATA, DATA_VERSION } from './data.js';
import {
  SKELETON_CATALOG,
  MICRO_CATALOG,
  OLD_SKELETON_ALIASES,
  OLD_MICRO_ALIASES,
  defaultQuestGenPrefs,
  isLegacyBoardGenPrefsValue,
  normalizeQuestGenPrefs,
  isDefaultQuestGenPrefs,
  summarizeQuestGenPrefs,
} from './questPrefs.js';
import { readBondState } from './bond.js';
import { isEventChainHidden } from './hiddenChains.js';

const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const text = (v) => String(v ?? '');
const safeStr = (v) => (typeof v === 'string' ? v : (typeof v === 'number' && Number.isFinite(v) ? String(v) : ''));
const int = (v) => {
  const m = text(v).replace(/[,，]/g, '').match(/-?\d+/);
  return m ? Number(m[0]) : 0;
};

/** 独立任务情报板在 stat_data.事件 下的键名（/事件/任务情报板）。 */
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

export function worldDay(stat) {
  return normalizeDay(obj(obj(stat)['世界'])['时间']);
}

const MONTH_DAYS_STD = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const MONTH_PREFIX_STD = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];

export const LORE_CATEGORIES = ['风貌', '食宿', '民风', '奇闻', '人情'];

export const NOTE_STATUS_LIST = ['备忘', '已核实', '已准备', '已推翻'];
export const NOTE_STATUS_ORDER = { 备忘: 0, 已核实: 1, 已准备: 2, 已推翻: 3 };
export const NOTE_STATUS_TIER = { 备忘: 0, 已核实: 1, 已准备: 1, 已推翻: 2 };

const UNSAFE_OBJ_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/** 归一化行动笔记四种状态标签（兼容老存档待核实/待准备与近义写法，默认归入中性备忘）。 */
export function normalizeNoteStatus(raw) {
  const s = safeStr(raw).trim().replace(/^[\[【(（]+|[\]】)）]+$/g, '').trim();
  if (NOTE_STATUS_LIST.includes(s)) return s;
  if (/推翻|证伪|否认|说谎|不实|造假/.test(s)) return '已推翻';
  if (/^(?:未|待|尚未|暂未)/.test(s)) return '备忘';
  if (/已核实|证实|查实|确认/.test(s)) return '已核实';
  if (/已准备|备妥|就绪|备齐/.test(s)) return '已准备';
  return '备忘';
}

/** 计算稳定任务笔记 ID：优先使用显式 ID，老存档缺失显式 ID 时基于规范化标题生成确定性 q_<hash>（禁用数组位置号）。 */
export function stableQuestNoteId(rawId, title = '') {
  const explicit = safeStr(rawId).trim();
  if (explicit && !UNSAFE_OBJ_KEYS.has(explicit)) return explicit;
  const seed = stripTaskTitle(title) || safeStr(title).trim();
  if (!seed) return '';
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return `q_${h.toString(36).padStart(6, '0').slice(0, 8)}`;
}

function emptyNoteCounts() {
  return {
    total: 0,
    memo: 0,
    verified: 0,
    prepared: 0,
    refuted: 0,
  };
}

function cleanNoteTag(raw) {
  return safeStr(raw).trim().replace(/^[\[【]+|[\]】]+$/g, '').trim();
}

function isRawNoteRecord(item) {
  if (!item || typeof item !== 'object' || Array.isArray(item)) return false;
  return Boolean(
    safeStr(item['内容'] ?? item.content).trim()
    || safeStr(item['标签'] ?? item.tag).trim()
    || safeStr(item['原说法'] ?? item['旧说法'] ?? item.oldClaim).trim()
    || safeStr(item['推翻理由'] ?? item['理由'] ?? item.refuteReason).trim(),
  );
}

/** 解析单个任务下的扁平行动笔记对象（兼容容器误用数组或 "-" 键，禁用数组位置号关联任务）。 */
export function parseTaskNotesBucket(rawBucket, questKey = '') {
  const entries = [];
  const pushItem = (noteKey, val, preset = false) => {
    if (!isRawNoteRecord(val)) return;
    const r = obj(val);
    const status = normalizeNoteStatus(r['状态'] ?? r.status);
    let rawContent = safeStr(r['内容'] ?? r.content).trim();
    let tag = cleanNoteTag(r['标签'] ?? r.tag);
    if (!tag && rawContent) {
      const m = rawContent.match(/^【([^】]{1,12})】\s*([\s\S]*)$/);
      if (m) {
        tag = m[1].trim();
        rawContent = m[2].trim();
      }
    }
    const source = safeStr(r['来源'] ?? r.source).trim();
    let oldClaim = safeStr(r['原说法'] ?? r['旧说法'] ?? r.oldClaim).trim();
    let refuteReason = safeStr(r['推翻理由'] ?? r['理由'] ?? r.refuteReason).trim();
    if (status === '已推翻' && !oldClaim && rawContent) {
      const arrow = rawContent.match(/^([\s\S]+?)\s*(?:→|->|=>)\s*([\s\S]+)$/);
      if (arrow) {
        oldClaim = arrow[1].trim();
        if (!refuteReason) refuteReason = arrow[2].trim();
      } else {
        oldClaim = rawContent;
      }
    }
    const content = rawContent || (
      status === '已推翻'
        ? (oldClaim && refuteReason ? `${oldClaim} → ${refuteReason}` : (oldClaim || refuteReason))
        : ''
    );
    const finalTag = tag || source || safeStr(noteKey).trim();
    if (!content && !finalTag) return;
    const used = Boolean(r['用完'] === true || r.used === true);
    entries.push({
      key: safeStr(noteKey).trim(),
      questKey: safeStr(questKey).trim(),
      source,
      tag: finalTag,
      status,
      content,
      oldClaim,
      refuteReason,
      used,
      preset: Boolean(preset),
      orderIdx: entries.length,
    });
  };

  if (Array.isArray(rawBucket)) {
    for (let i = 0; i < rawBucket.length; i += 1) {
      pushItem(`c${i + 1}`, rawBucket[i]);
    }
  } else if (rawBucket && typeof rawBucket === 'object') {
    if (isRawNoteRecord(rawBucket)) {
      pushItem('c1', rawBucket);
    } else {
      for (const [k, v] of Object.entries(rawBucket)) {
        if (!k || UNSAFE_OBJ_KEYS.has(k)) continue;
        if (Array.isArray(v)) {
          for (let i = 0; i < v.length; i += 1) {
            pushItem(`${k}_${i + 1}`, v[i]);
          }
        } else {
          pushItem(k, v);
        }
      }
    }
  }

  if (!entries.length) {
    return { notes: [], groups: [], counts: emptyNoteCounts() };
  }

  const groupMap = new Map();
  for (const note of entries) {
    const gKey = note.source ? `src:${note.source}` : `solo:${note.key}:${note.orderIdx}`;
    let group = groupMap.get(gKey);
    if (!group) {
      group = {
        groupKey: gKey,
        source: note.source,
        ungrouped: !note.source,
        notes: [],
        tier: 9,
        minStatusOrder: 9,
        firstOrder: note.orderIdx,
      };
      groupMap.set(gKey, group);
    }
    group.notes.push(note);
    const tier = NOTE_STATUS_TIER[note.status] ?? 9;
    const stOrd = NOTE_STATUS_ORDER[note.status] ?? 9;
    if (tier < group.tier) group.tier = tier;
    if (stOrd < group.minStatusOrder) group.minStatusOrder = stOrd;
  }

  const compareNotes = (a, b) => {
    const oa = NOTE_STATUS_ORDER[a.status] ?? 9;
    const ob = NOTE_STATUS_ORDER[b.status] ?? 9;
    if (oa !== ob) return oa - ob;
    if (a.status === '已准备' && a.used !== b.used) return a.used ? 1 : -1;
    return a.orderIdx - b.orderIdx;
  };

  const groups = Array.from(groupMap.values()).map((g) => {
    g.notes.sort(compareNotes);
    return g;
  });
  groups.sort((a, b) => {
    if (a.tier !== b.tier) return a.tier - b.tier;
    if (a.minStatusOrder !== b.minStatusOrder) return a.minStatusOrder - b.minStatusOrder;
    return a.firstOrder - b.firstOrder;
  });

  const notes = [];
  const counts = emptyNoteCounts();
  for (const g of groups) {
    for (const n of g.notes) {
      notes.push(n);
      counts.total += 1;
      if (n.status === '已核实') counts.verified += 1;
      else if (n.status === '已准备') counts.prepared += 1;
      else if (n.status === '已推翻') counts.refuted += 1;
      else counts.memo += 1;
    }
  }
  return { notes, groups, counts };
}

/** 仅按精确显式键集合查找任务对应的笔记桶（禁止传入数组位置号或子串模糊匹配）。 */
export function findQuestNotesEntry(notesRoot, candidates = []) {
  if (!notesRoot || typeof notesRoot !== 'object' || Array.isArray(notesRoot)) return null;
  const tried = new Set();
  for (const raw of candidates) {
    const s = safeStr(raw);
    const trimmed = s.trim();
    for (const cand of [s, trimmed]) {
      if (!cand || UNSAFE_OBJ_KEYS.has(cand) || tried.has(cand)) continue;
      tried.add(cand);
      if (Object.prototype.hasOwnProperty.call(notesRoot, cand)) {
        const val = notesRoot[cand];
        if (val && typeof val === 'object') {
          return { notesKey: cand, rawBucket: val };
        }
      }
    }
  }
  return null;
}

function parseEventHookNotesConfig(rawNotes) {
  if (rawNotes === true) return { enabled: true, preset: [] };
  if (!rawNotes || typeof rawNotes !== 'object' || Array.isArray(rawNotes)) {
    return { enabled: false, preset: [] };
  }
  if (rawNotes.enabled !== true) return { enabled: false, preset: [] };
  const rawPreset = Array.isArray(rawNotes.preset) ? rawNotes.preset : [];
  const preset = [];
  for (let i = 0; i < rawPreset.length && preset.length < 8; i += 1) {
    const item = rawPreset[i];
    if (isRawNoteRecord(item)) preset.push(item);
  }
  return { enabled: true, preset };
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
  if (!(mo >= 1 && mo <= 12 && d >= 1 && d <= 31)) return null;
  const era = eraRaw.replace(/[\s\-·•・]+/g, '');
  const ord = y * 365 + MONTH_PREFIX_STD[mo - 1] + d;
  return { era, y, mo, d, ord };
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
    if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) {
      const shifted = shiftYmd(Number(ymd[2]), mo, d, delta);
      return `${ymd[1]}${shifted.y}年-${shifted.mo}月-${shifted.d}日`;
    }
  }

  const md = norm.match(/^(.*?)(\d{1,2})月-(\d{1,2})日$/);
  if (md) {
    const mo = Number(md[2]);
    const d = Number(md[3]);
    if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) {
      const shifted = shiftYmd(0, mo, d, delta);
      return `${md[1]}${shifted.mo}月-${shifted.d}日`;
    }
  }

  const iso = norm.match(/^(.*?)(\d{1,6})-(\d{1,2})-(\d{1,2})$/);
  if (iso) {
    const mo = Number(iso[3]);
    const d = Number(iso[4]);
    if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) {
      const shifted = shiftYmd(Number(iso[2]), mo, d, delta);
      return `${iso[1]}${shifted.y}-${String(shifted.mo).padStart(2, '0')}-${String(shifted.d).padStart(2, '0')}`;
    }
  }

  return norm;
}

/** 读取独立任务情报板节点（/事件/任务情报板）。 */
export function boardNode(stat) {
  return obj(obj(obj(stat)['事件'])[BOARD_KEY]);
}

// ---------------------------------------------------------------------------
// 区域识别与任务情报板解析
// ---------------------------------------------------------------------------

const QUEST_CATEGORY_ORDER = { 剧情任务: 0, 本地主线: 1, 支线任务: 2 };
const SUB_PLACE_SUFFIX =
  /(?:区|街|巷|道|路|广场|市场|集市|酒馆|旅馆|客栈|大厅|大殿|宫殿|房|室|店|铺|阁|楼|层|号|码头|站台|营地|入口|门口|走廊|甲板|房间|内部|露台|塔顶|地下|外廊|庭院|花园|外围|港口区|地牢|地下城|下水道|地下水渠|地下室|地窖|暗牢|密室|地宫|矿井|矿洞|矿坑|水渠|监牢|囚室|甬道|回廊|谷仓|粮仓|仓库|货栈|货仓|粮库|马厩|磨坊|工坊|作坊|船坞|麦田|农田|果园|菜园|打谷场|晒场|宅|邸|厅|大堂|礼堂|会堂|馆|诊所|书库|公会|行会|协会|商会|分部|分会|商行|银行|钱庄|驿站|车行|兵营|哨所|岗哨|城门|镇门|东门|西门|南门|北门|正门|侧门|村口|街口|巷口|路口|桥头|山坡|北坡|南坡|东坡|西坡|河畔|河岸|小院|药院|别院|后院|前院|药田|药圃|花田|花圃|茶园|钟楼下|阶下|廊下|树下|屋后|门前|门外|窗边|墙角|温室|阳台|凉亭|井边|井旁|祭坛|神龛|墓园|墓地|澡堂|食堂|酒窖|马棚|中庭|宿舍|礼拜堂|祈祷间|军械库|演武场|校场|铁匠炉|炼金台|喷泉|水井|学院|大学|修道院|教堂|神殿|剧场|屋顶|楼顶|天台|台阶|空地|草坪|林荫|树荫|田埂|小径|苗圃|沟渠|桥洞|护城河|堤岸|渡口|石桥|木桥|栈桥|船舱|客舱|底舱|车厢|传送阵|法阵|外侧|内侧|里侧|前侧|后侧|左侧|右侧|东侧|西侧|南侧|北侧|外沿|近旁)$/;
const INDEPENDENT_LANDMARK_RE = /^(?:白石修道院|苍籁剧场|凛冬大学)$/;
const INDEPENDENT_LANDMARK_LABEL_RE = /^(?:.*城邦|.*城镇|.*村庄|.*城市|树城|主城|王都|首都|圣都|都市|村镇|村落|聚落|聚集地|封闭的文明|港口|军港|要塞|堡垒|营地|哨站|关口|学院|大学|剧场|修道院|教堂|神殿|王国|帝国|公国|王朝|联盟|联邦|盟约|王庭|法环|圣国)$/;
const MACRO_REGION_SUFFIX = /(?:大陆|大区|帝国|王国|联盟|公国|法环|群岛|海域|山脉|高原|荒原)$/;
const PROVINCE_REGION_SUFFIX = /(?:省|行省|州|郡|领|核心区|自治区|特区|战区|行政区|城邦区|山林区|平原区|海岸区|岛链区|半岛|盆地|沃土|湿地|草原|沙漠|山脉|雪原|峡湾|群岛|防线|边境带|沿海带|海峡|海岸|之境|之森)$/;
const SETTLEMENT_NAME_SUFFIX = /(?:城|镇|村|港|堡|院|殿|塔|湖|岛|场|山庄|修道院)$/;
const WILD_REGION_SUFFIX = /(?:森林|密林|古林|雷林|树海|林海|林带|林间|云海|沙海|荒海|冻海|林|峡谷|山谷|幽谷|谷原|谷|沼泽|荒原|荒野|荒漠|沙漠|大漠|戈壁|雪原|冰原|冰脊|草原|平原|高地|湿地|丘陵|洼地|山脉|群山|山岭|岭|峰|秘境|遗迹|废墟|禁地|深渊|地城|地下城|陵寝|圣所|峡湾|海湾|群岛)$/;
const SETTLEMENT_LABEL_RE = /^(?:.*城邦|.*城镇|.*村庄|.*城市|树城|主城|王都|首都|圣都|都市|村镇|村落|聚落|聚集地|封闭的文明|巨大海船|港口|军港|要塞|堡垒|营地|哨站|关口|学院|大学|剧场|修道院|王国|帝国|公国|王朝|联盟|联邦|盟约|王庭|法环|圣国)$/;
const PROVINCE_LABEL_RE = /^(?:省|州|郡|领|领地|区域)$|(?:行省|省份|自治区|地块|半岛|平原|草原|湿地|沙漠|山脉|峡湾|雪原|森林|海岸|海岛|海峡|防线|极危区域|高危区域|中危区域|低危区域|低危地区)/;
const WILD_GEO_LABEL_RE = /^(?:冒险区域|极危区域|高危区域|中危区域|低危区域|高危地区|中危地区|低危地区|高危|遗迹|巨型遗迹|？？？区域)$/;
const WILD_EXCLUDE_SETTLEMENT_RE = /^(?:臭鱼窝)$/;
const WILD_INFO_HUB_SUBPLACE_RE = /(?:冒险者公会|狩猎行会|公会|行会|驿站|前哨站|哨站)(?:大厅|柜台|前台|分部|分会)?$/;
const DOT_COMPOUND_PLACE_RE = /^(?:伯恩·瑞瑟喃斯|艾琉德雷姆·尼尔|拜特·纳尔|达尔·苏克|诺瓦·瓦伦蒂亚城?)$/;
const ADVENTURE_WILD_REGION_RE = /^(?:无尽树海|永寂雷林|无尽地城|生态瓶|恐龙生态瓶|埋骨圣所|龙骨丘陵|真菌洼地|臭鱼窝|诺瓦尔河|诺瓦尔河流域|诺瓦尔河水域|悲鸣沼泽|伯恩·瑞瑟喃斯|伯恩瑞瑟喃斯|骸响之都|骸骨之都|碎星群岛|落星之岛|永冻冰原|永冻冰原（北）|永冻冰原（南）|永冻冰原\(北\)|永冻冰原\(南\)|永冻平原北部|永冻平原南部|龙脊山脉|龙眠之地|泣歌云海|艾琉德雷姆·尼尔|艾琉德雷姆尼尔|泣空遗迹|克摩什大陆|克摩什|龙头大陆|巨龙大陆|绝望之巢|巨龙之井|金蚀荒海|钢脊山脉|无尽风痕草原|低语针叶森林|低语针叶林带|低语针叶林|放逐之地|北部冻海|巨大旋涡|碎冕冰脊|赤金沙海|鹰之山脉|北部边境带|烁露林间|冬帷林海|风泣雪原|月隐谷原|鹿鸣峡湾|诸王陵寝)$/;
const STANDARD_SETTLEMENT_NAME_RE = /^(?:黑沼镇|第一前哨站|文明哨站|黑色据点|白色据点|边陲之国|比比喇泊|圣都梵尼亚|山脚聚集地|镇海坝|黑方舟|艾瑟嘉德|卢泰西亚|阿兹哈尔|阿勒穆特|拜特·纳尔|拜特纳尔|达尔·苏克|达尔苏克|琥珀加德|艾尔文海姆|梵尼亚|巡天王庭|巡天巨兽|潮汐王座|珍珠湾|眠根谷|曙光瞭望)$/;
const POPULATED_LOC_RE = /(?:城|镇|村|港|堡垒|堡|关口|渡口|京|前哨站|哨站|圣都|修道院|剧场|大学|聚集地|王国|帝国|公国|王朝|圣国|法环|酒馆|旅馆|客栈|集市|市场|广场|学院|商会|协会|公会|行会|驿站|营地|王都|主城|街|巷|坊|码头|店|铺|殿|府|教堂|神殿|驻地|要塞|哨所|(?:^|[^机])关$|(?:^|.)渡$)/;
const POPULATED_END_RE = /(?:城|镇|村|港|堡垒|堡|(?<!机)关|渡|京|前哨站|哨站|圣都|修道院|剧场|大学|聚集地|王国|帝国|公国|王朝|圣国|法环|酒馆|旅馆|客栈|集市|市场|广场|学院|商会|协会|公会|行会|驿站|营地|王都|主城|街|巷|坊|码头|店|铺|殿|府|教堂|神殿|驻地|要塞|哨所)$/;
const ISOLATED_LOC_RE = /(?:荒野|地牢|密室|遗迹|废墟|森林|深林|丛林|树海|林海|林带|林间|云海|沙海|荒海|冻海|洞窟|洞穴|山洞|矿洞|矿坑|牢房|监狱|深渊|沼泽|荒漠|沙漠|雪原|冰原|冰脊|峡谷|丘陵|洼地|山脉|群岛|墓穴|陵寝|圣所|地宫|地下城|地城|古墓|禁地|荒原|山谷|谷原|密道|暗道|秘境|绝壁|孤岛|无人区|地下水渠|下水道|地下室|暗牢|地窖)/;

function isProvincePlace(place, fallbackName = '') {
  const name = text(place && place.name).trim() || text(fallbackName).trim();
  const labels = Array.isArray(place && place.labels) ? place.labels : [];
  if (labels.some((l) => SETTLEMENT_LABEL_RE.test(text(l).trim()))) return false;
  if (name && SETTLEMENT_NAME_SUFFIX.test(name) && !PROVINCE_REGION_SUFFIX.test(name)) return false;
  if (name && PROVINCE_REGION_SUFFIX.test(name)) return true;
  return labels.some((l) => PROVINCE_LABEL_RE.test(text(l).trim()));
}

function findPlaceByKeyOrName(places, keyRaw, nameRaw) {
  const k = normGeo(keyRaw);
  const n = normGeo(nameRaw);
  for (const p of places) {
    if (!p || p.is_geographic === false) continue;
    if ((k && normGeo(p.id) === k) || (n && normGeo(p.name) === n)) return p;
  }
  return null;
}

function normGeo(v) {
  return text(v).trim().toLowerCase().replace(/\s+/g, '');
}

function splitLoc(v) {
  const parts = text(v)
    .split(/[-－—>＞/／,，、;；·•・\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const out = [];
  for (const seg of parts) {
    if (out.length && DOT_COMPOUND_PLACE_RE.test(`${out[out.length - 1]}·${seg}`)) {
      out[out.length - 1] = `${out[out.length - 1]}·${seg}`;
    } else {
      out.push(seg);
    }
  }
  return out;
}

/**
 * 从地点字符串与地理图谱中解析出稳定的「区域级」标识。
 * 同城内部街道/酒馆/房间移动命中同一区域，不误判换区。
 */
export function resolveRegionText(rawText, geoData = null) {
  if (typeof rawText !== 'string') return { key: '', name: '', raw: '' };
  const raw = rawText.trim();
  if (!raw) return { key: '', name: '', raw: '' };

  const rawSegs = splitLoc(raw);
  if (!rawSegs.length) return { key: normGeo(raw), name: raw, raw };
  const segs = rawSegs.map(normGeo).filter(Boolean);
  const isMacroZone = (s) => /(?:核心区|自治区|特区|战区|行政区|城邦区|山林区|平原区|海岸区|岛链区)$/.test(s);
  const allPrefixMacro = (idx) => idx > 0 && rawSegs.slice(0, idx).every((s) => MACRO_REGION_SUFFIX.test(s));
  const macroTwoSeg = rawSegs.length === 2 && MACRO_REGION_SUFFIX.test(rawSegs[0]);
  const isSubPlaceSeg = (idx) => {
    const seg = rawSegs[idx];
    if (!seg || idx === 0) return false;
    if (INDEPENDENT_LANDMARK_RE.test(seg) || isMacroZone(seg)) return false;
    if (idx === 1 && MACRO_REGION_SUFFIX.test(rawSegs[0])) return false;
    if (allPrefixMacro(idx)) return false;
    return SUB_PLACE_SUFFIX.test(seg);
  };

  const places = Array.isArray(geoData && geoData.places) ? geoData.places : [];
  if (places.length) {
    const byId = Object.create(null);
    for (const p of places) {
      if (p && p.id) byId[p.id] = p;
    }
    const isDescendant = (place, ancId) => {
      let cur = place;
      const seen = new Set();
      while (cur && cur.parent && !seen.has(cur.parent)) {
        if (cur.parent === ancId) return true;
        seen.add(cur.parent);
        cur = byId[cur.parent];
      }
      return false;
    };
    const isLandmarkPlace = (place) => {
      const pname = text(place && place.name).trim();
      if (pname && INDEPENDENT_LANDMARK_RE.test(pname)) return true;
      return Array.isArray(place && place.labels)
        && place.labels.some((l) => INDEPENDENT_LANDMARK_LABEL_RE.test(text(l).trim()));
    };
    const matchSegInPool = (segIdx, pool) => {
      const segRaw = rawSegs[segIdx];
      const segNorm = segs[segIdx];
      if (!segNorm) return null;
      const segSubCandidate = !macroTwoSeg && !allPrefixMacro(segIdx) && SUB_PLACE_SUFFIX.test(segRaw) && !isMacroZone(segRaw);
      let best = null;
      let bestRank = -1;
      for (const place of pool) {
        if (!place || place.is_geographic === false) continue;
        const pname = text(place.name).trim();
        const pnorm = normGeo(pname);
        const idnorm = normGeo(place.id);
        const landmark = isLandmarkPlace(place);
        const placeIsSub = !macroTwoSeg && !!pname && !landmark && SUB_PLACE_SUFFIX.test(pname) && !isMacroZone(pname);
        const allowSubExact = landmark && (segNorm === pnorm || segNorm === idnorm);
        if (placeIsSub && !allPrefixMacro(segIdx)) continue;
        if (segSubCandidate && !allowSubExact && !(segIdx === 0 && segNorm === pnorm)) continue;
        let rank = -1;
        if (segNorm === pnorm || segNorm === idnorm) {
          rank = landmark ? 5 : 4;
        } else if (!segSubCandidate && pnorm && ((pname.length >= 2 && segNorm.includes(pnorm)) || (pname.length >= 3 && pnorm.includes(segNorm)))) {
          rank = 3;
        } else if (!segSubCandidate && Array.isArray(place.keywords)) {
          const hitKw = place.keywords.some((kw) => {
            const kn = normGeo(kw);
            return kn && (segNorm === kn || (kn.length >= 2 && segNorm.includes(kn)));
          });
          if (hitKw) rank = 2;
        }
        if (rank > bestRank || (rank === bestRank && best && pname.length > text(best.name).trim().length)) {
          bestRank = rank;
          best = place;
        }
      }
      return best ? { place: best, rank: bestRank } : null;
    };

    // 1) 从左往右定位高置信度地理起点，再严格顺着当前分支后代逐级下钻；遇到未命中或子地点即终止，不被尾部关键词带跑
    let curPlace = null;
    let anchorIdx = -1;
    let weakAnchor = null;
    for (let i = 0; i < rawSegs.length; i += 1) {
      if (i > 0 && isSubPlaceSeg(i)) break;
      const hit = matchSegInPool(i, places);
      if (!hit) continue;
      if (hit.rank >= 4) {
        curPlace = hit.place;
        anchorIdx = i;
        break;
      }
      if (!weakAnchor || hit.rank > weakAnchor.rank) {
        weakAnchor = { place: hit.place, idx: i, rank: hit.rank };
      }
    }
    if (!curPlace && weakAnchor) {
      curPlace = weakAnchor.place;
      anchorIdx = weakAnchor.idx;
    }
    if (curPlace) {
      let fallbackName = '';
      let fallbackIsWild = false;
      for (let i = anchorIdx + 1; i < rawSegs.length; i += 1) {
        const descendants = places.filter((p) => p && p.is_geographic !== false && isDescendant(p, curPlace.id));
        const childHit = descendants.length ? matchSegInPool(i, descendants) : null;
        if (childHit) {
          curPlace = childHit.place;
          fallbackName = '';
          fallbackIsWild = false;
          continue;
        }
        if (isSubPlaceSeg(i)) break;
        const curLabels = Array.isArray(curPlace && curPlace.labels) ? curPlace.labels : [];
        const curIsUpper = isProvincePlace(curPlace)
          || MACRO_REGION_SUFFIX.test(text(curPlace.name).trim())
          || curLabels.some((l) => /^(?:冒险区域|超巨型雨林)$/.test(text(l).trim()));
        if (curIsUpper && (!fallbackName || fallbackIsWild)) {
          // 兼容图谱中漏写 parent 或父级断链的精确注册节点（如公国/行省下断链的「永寂雷林」），仅限精确匹配防止跨区误跳
          const orphanPool = places.filter(
            (p) => p && p.is_geographic !== false && p.id !== curPlace.id && (!p.parent || !byId[p.parent]) && !isDescendant(curPlace, p.id),
          );
          const orphanHit = orphanPool.length ? matchSegInPool(i, orphanPool) : null;
          if (orphanHit && orphanHit.rank >= 4) {
            curPlace = orphanHit.place;
            fallbackName = '';
            fallbackIsWild = false;
            continue;
          }
        }
        // 兼容在省份/大区/大型冒险区下出现未收录于静态图谱的城镇/自然地理大区（不抢先截断后续可能命中的已注册后代）
        const segForSettle = rawSegs[i].replace(/地下?城/g, '');
        const segIsSettlement = (!!segForSettle && SETTLEMENT_NAME_SUFFIX.test(segForSettle))
          || STANDARD_SETTLEMENT_NAME_RE.test(rawSegs[i]);
        const segIsWild = WILD_REGION_SUFFIX.test(rawSegs[i]) || ADVENTURE_WILD_REGION_RE.test(rawSegs[i]);
        if (curIsUpper && !fallbackName && (segIsSettlement || segIsWild)) {
          fallbackName = rawSegs[i];
          fallbackIsWild = segIsWild && !segIsSettlement;
          continue;
        }
        if (curIsUpper && fallbackName && fallbackIsWild && segIsSettlement) {
          fallbackName = rawSegs[i];
          fallbackIsWild = false;
          continue;
        }
        // 若跳过了一层（如从帝国直接写到未收录省名或东境山林区），继续向后尝试匹配已注册后代
        if (MACRO_REGION_SUFFIX.test(rawSegs[i]) || PROVINCE_REGION_SUFFIX.test(rawSegs[i]) || isMacroZone(rawSegs[i])) {
          continue;
        }
        break;
      }
      if (fallbackName) return { key: normGeo(fallbackName), name: fallbackName, raw };
      const name = text(curPlace.name).trim() || text(curPlace.id).trim();
      return { key: text(curPlace.id).trim() || normGeo(name), name, raw };
    }
  }

  // 2) 无地理图谱（或全路径不在图谱内）：从左往右逐步推进，首次遇到子地点或深入聚落底层即终止并丢弃整条尾部
  let endIdx = 0;
  for (let i = 1; i < rawSegs.length; i += 1) {
    if (isSubPlaceSeg(i)) break;
    if (
      i >= 4
      && !MACRO_REGION_SUFFIX.test(rawSegs[i - 1])
      && !PROVINCE_REGION_SUFFIX.test(rawSegs[i - 1])
      && !INDEPENDENT_LANDMARK_RE.test(rawSegs[i])
    ) {
      break;
    }
    endIdx = i;
  }
  const name = rawSegs[endIdx];
  return { key: normGeo(name), name, raw };
}

/** 从 stat_data.世界.地点 提取区域级标识。 */
export function resolveRegion(stat, geoData = null) {
  return resolveRegionText(obj(obj(stat)['世界'])['地点'], geoData);
}

/** 判定解析出的区域本身是否为野外冒险区域（三层优先级：文明据点优先否决 → 静态名单/图谱危级标签 → 泛化后缀兜底）。 */
export function isWildRegion(region, geoData = null) {
  if (!region || (!region.key && !region.name)) return false;
  const name = text(region.name).trim();
  const key = text(region.key).trim();
  const cleanName = name.replace(/\s+/g, '');
  const places = Array.isArray(geoData && geoData.places) ? geoData.places : [];
  const place = places.length ? findPlaceByKeyOrName(places, key, name) : null;
  const labels = Array.isArray(place && place.labels) ? place.labels.map((l) => text(l).trim()) : [];
  const isExcludedWild = WILD_EXCLUDE_SETTLEMENT_RE.test(cleanName);

  // 第 1 层：文明据点/标准城市优先否决（臭鱼窝等图谱误标为据点的魔物领地除外）
  if (!isExcludedWild) {
    if (STANDARD_SETTLEMENT_NAME_RE.test(cleanName) || INDEPENDENT_LANDMARK_RE.test(cleanName)) return false;
    if (labels.some((l) => SETTLEMENT_LABEL_RE.test(l))) return false;
    const nameForPop = cleanName.replace(/地下?城/g, '');
    if (nameForPop && POPULATED_END_RE.test(nameForPop) && !ADVENTURE_WILD_REGION_RE.test(cleanName)) return false;
  }

  // 第 2 层：静态冒险区域名单 + 图谱危险区/遗迹标签精准命中
  if (ADVENTURE_WILD_REGION_RE.test(cleanName)) return true;
  if (labels.some((l) => WILD_GEO_LABEL_RE.test(l))) return true;
  if (labels.includes('地块')) return false;

  // 第 3 层：泛化野外后缀兜底（兼容创意工坊自建地图与未收录野外地名）
  return !!cleanName && WILD_REGION_SUFFIX.test(cleanName);
}

/** 判定当前地点是否处于信息隔绝环境（含城内下水道/密室/地窖与所有野外冒险区）。 */
export function isIsolatedLoc(rawLoc, region = null, geoData = null) {
  const raw = text(rawLoc).trim();
  const resolved = region && (region.key || region.name) ? region : resolveRegionText(raw, geoData);
  const segs = raw ? splitLoc(raw) : [];
  const list = segs.length ? segs : (raw ? [raw] : []);
  if (isWildRegion(resolved, geoData)) {
    const tail = list.length ? list[list.length - 1].replace(/\s+/g, '') : '';
    if (tail && WILD_INFO_HUB_SUBPLACE_RE.test(tail)) return false;
    if (list.length >= 2 && tail && !ISOLATED_LOC_RE.test(tail)) {
      const prev = list[list.length - 2].replace(/\s+/g, '');
      if (prev && WILD_INFO_HUB_SUBPLACE_RE.test(prev)) return false;
    }
    return true;
  }
  const places = Array.isArray(geoData && geoData.places) ? geoData.places : [];
  for (let i = list.length - 1; i >= 0; i -= 1) {
    const seg = list[i];
    const cleanSeg = seg.replace(/\s+/g, '');
    if (ADVENTURE_WILD_REGION_RE.test(cleanSeg)) return true;
    if (STANDARD_SETTLEMENT_NAME_RE.test(cleanSeg) || INDEPENDENT_LANDMARK_RE.test(cleanSeg)) return false;
    if (places.length && !WILD_EXCLUDE_SETTLEMENT_RE.test(cleanSeg)) {
      const segPlace = findPlaceByKeyOrName(places, '', seg);
      if (segPlace && Array.isArray(segPlace.labels) && segPlace.labels.some((l) => SETTLEMENT_LABEL_RE.test(text(l).trim()))) {
        return false;
      }
    }
    const segForPop = seg.replace(/地下?城/g, '');
    const hitIso = ISOLATED_LOC_RE.test(seg);
    const hitPop = !!segForPop && POPULATED_LOC_RE.test(segForPop);
    if (hitIso && !hitPop) return true;
    if (hitPop && !hitIso) return false;
    if (hitIso && hitPop) return !POPULATED_END_RE.test(segForPop);
  }
  return false;
}

/** 判断 childRegion 是否为 board（省级父区）下的直属下级聚落/地区。 */
export function isDirectProvinceChild(region, boardKeyRaw, boardNameRaw, geoData = null) {
  if (!region || (!region.key && !region.name)) return false;
  if (!boardKeyRaw && !boardNameRaw) return false;
  const parsedBoard = resolveRegionText(boardNameRaw || boardKeyRaw, geoData);
  const boardRef = {
    key: text(boardKeyRaw).trim() || parsedBoard.key,
    name: text(boardNameRaw).trim() || parsedBoard.name,
  };
  if (isWildRegion(region, geoData) !== isWildRegion(boardRef, geoData)) return false;
  const places = Array.isArray(geoData && geoData.places) ? geoData.places : [];
  if (places.length) {
    const byId = Object.create(null);
    for (const p of places) {
      if (p && p.id) byId[p.id] = p;
    }
    const rPlace = findPlaceByKeyOrName(places, region.key, region.name);
    const bPlace = findPlaceByKeyOrName(places, boardKeyRaw, boardNameRaw);
    if (rPlace && bPlace && rPlace.id !== bPlace.id) {
      return rPlace.parent === bPlace.id && isProvincePlace(bPlace, boardNameRaw || bPlace.name);
    }
  }
  const provName = text(boardNameRaw || parsedBoard.name).trim();
  if (!provName || !PROVINCE_REGION_SUFFIX.test(provName)) return false;
  const provNorm = normGeo(provName);
  const childNorm = normGeo(region.name);
  if (!childNorm || childNorm === provNorm) return false;
  const segs = splitLoc(region.raw || '').map(normGeo).filter(Boolean);
  for (let i = 0; i + 1 < segs.length; i += 1) {
    if (segs[i] === provNorm && segs[i + 1] === childNorm) return true;
  }
  return false;
}

export function sameRegion(region, boardKeyRaw, boardNameRaw, geoData = null) {
  if (!region.key && !region.name) return true;
  if (!boardKeyRaw && !boardNameRaw) return true;
  const rk = normGeo(region.key);
  const rn = normGeo(region.name);
  const bk = normGeo(boardKeyRaw);
  const bn = normGeo(boardNameRaw);
  if ((rk && (bk === rk || bn === rk)) || (rn && (bk === rn || bn === rn))) return true;
  const parsedBoard = resolveRegionText(boardNameRaw || boardKeyRaw, geoData);
  const pbk = normGeo(parsedBoard.key);
  const pbn = normGeo(parsedBoard.name);
  if ((rk && pbk && pbk === rk) || (rn && pbn && pbn === rn)) return true;
  const boardRef = {
    key: text(boardKeyRaw).trim() || parsedBoard.key,
    name: text(boardNameRaw).trim() || parsedBoard.name,
  };
  if (isWildRegion(region, geoData) !== isWildRegion(boardRef, geoData)) return false;
  if (rn && ((bn && bn.endsWith(rn)) || (bk && bk.endsWith(rn)))) return true;
  if (isDirectProvinceChild(region, boardKeyRaw, boardNameRaw, geoData)) return true;
  if (parsedBoard.name && isDirectProvinceChild({ ...parsedBoard, raw: text(boardNameRaw || boardKeyRaw) }, region.key, region.name, geoData)) {
    return true;
  }
  return false;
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

const PRIVATE_WAY_RE = /(?:私下|秘密|暗中|隐秘|密托|私托)/;
const PUBLIC_WAY_RE = /(?:委托|悬赏|雇佣|征召|招募|代办|跑腿|采集|押运|护送|讨伐|通缉|清剿|狩猎|协防)/;
const EXPLICIT_PUBLIC_GUIDE_RE = /(?:公告板|告示板|告示栏|告示牌|委托板|悬赏榜|悬赏栏|布告栏|揭榜|公开招募|公开悬赏|公会柜台|市政布告)/;
const PRIVATE_GUIDE_STRONG_RE = /(?:后门|私下|暗中|低声|压低声音|避人|避开耳目|私托|密谈|耳语|悄悄|暗地|暗巷|耳目|私聊|背地|暗访)/;
const PRIVATE_UNDERWORLD_CUE_RE = /(?:黑市|地下渠道|地下交易|地下中间人|地下帮派|密信|线人|踩点|戒备漏洞|掮客|私活|收赃|销赃|不问来路|后间|暗铺)/;
const PRIVATE_GUIDE_WEAK_RE = /(?:传闻|风声|闲谈|目击|撞见|偶遇|打听)/;
const PRIVATE_SUMMARY_CUE_RE = /(?:私下|暗中|避人|避开耳目|人多眼杂|不想声张|不宜声张|不可声张|切勿声张|不宜外传|不可外泄|暗地|密谈|私托|悄悄打听|暗访|偷偷)/;

export function classifyQuestChannel(rawWay, guide = '', summary = '') {
  const way = text(rawWay).trim() || '委托';
  const g = text(guide);
  const s = text(summary);
  const isPublicWay = PUBLIC_WAY_RE.test(way) && !PRIVATE_WAY_RE.test(way);
  const isExplicitPublicGuide = EXPLICIT_PUBLIC_GUIDE_RE.test(g);
  const hasStrongPrivate = PRIVATE_GUIDE_STRONG_RE.test(g) || PRIVATE_SUMMARY_CUE_RE.test(s);
  const hasUnderworldCue = (PRIVATE_UNDERWORLD_CUE_RE.test(g) || PRIVATE_UNDERWORLD_CUE_RE.test(s)) && !isExplicitPublicGuide;
  const hasWeakPrivate = PRIVATE_GUIDE_WEAK_RE.test(g) && !isExplicitPublicGuide;
  const isPublic = isPublicWay && !hasStrongPrivate && !hasUnderworldCue && !hasWeakPrivate;
  return {
    channelType: isPublic ? 'public' : 'private',
    channelLabel: isPublic ? '公开告示' : '非公开线索',
  };
}

function normalizeQuestWay(raw) {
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

export const CLAIMED_MARK_RE = /(?:[✓✔☑]|[\[【（(]\s*(?:已兑现|已发放|已领取|已获得|[✓✔☑])\s*[\]】）)]|\[\s*\d+\s*[✓✔☑]\s*\])/;
export const LOST_MARK_RE = /(?:[✕✗✘]|[\[【（(]\s*(?:已失效|已错失|已作废|[✕✗✘×])\s*[\]】）)]|\[\s*\d+\s*[✕✗✘×]\s*\]|^\s*×(?!\s*\d)|(?:\s+×|(?<!\d)×)\s*$)/;

export function cleanRewardText(raw) {
  return text(raw)
    .replace(/^\s*\[\s*\d+\s*[✓✔☑✕✗✘×□☐]?\s*\]\s*/g, '')
    .replace(/(?:\s*(?:[✓✔☑✕✗✘]|[\[【（(]\s*(?:已兑现|已发放|已领取|已获得|已失效|已错失|已作废|[✓✔☑✕✗✘×])\s*[\]】）)])|(?:\s+×|(?<!\d)×))+\s*$/g, '')
    .replace(/^\s*(?:[✓✔☑✕✗✘]|×(?!\s*\d)|[\[【（(]\s*(?:已兑现|已发放|已领取|已获得|已失效|已错失|已作废|[✓✔☑✕✗✘×])\s*[\]】）)])+\s*/g, '')
    .trim();
}

function toRewardRawArray(raw) {
  if (Array.isArray(raw)) {
    const out = [];
    for (let i = 0; i < raw.length; i += 1) {
      const x = raw[i];
      if (typeof x === 'string' || (typeof x === 'number' && Number.isFinite(x))) out.push(x);
    }
    return out;
  }
  if (typeof raw === 'string' && raw.trim()) {
    return raw.split(/[、，,;\n；|｜]+/).map((x) => x.trim()).filter(Boolean);
  }
  return [];
}

/** 合并奖励状态 map 中同一任务通过 id、rawKey 与 title 保存的条目，兼容对象带空格键名。 */
export function mergeRewardMapEntries(map, id, title = '', rawKey = '', extraKeys = []) {
  if (!map || typeof map !== 'object' || Array.isArray(map)) return [];
  const k1 = text(id).trim();
  const k2 = text(title).trim();
  const seen = new Set();
  const out = [];
  const collectKey = (k) => {
    if (!k || seen.has(k) || !Object.prototype.hasOwnProperty.call(map, k)) return;
    seen.add(k);
    out.push(...toRewardRawArray(map[k]));
  };
  const candidates = [k1, text(id), k2, text(rawKey)];
  const trimMatchSet = new Set();
  if (k1) trimMatchSet.add(k1);
  if (Array.isArray(extraKeys)) {
    for (const ek of extraKeys) {
      const rawEk = text(ek);
      const trimEk = rawEk.trim();
      if (rawEk) candidates.push(rawEk);
      if (trimEk) {
        candidates.push(trimEk);
        trimMatchSet.add(trimEk);
      }
    }
  }
  for (const k of candidates) collectKey(k);
  if (trimMatchSet.size) {
    for (const k of Object.keys(map)) {
      if (trimMatchSet.has(text(k).trim())) collectKey(k);
    }
  }
  return out;
}

function parseRewardSlotSet(raw) {
  const slots = new Set();
  const texts = new Set();
  const arr = toRewardRawArray(raw);
  for (const item of arr) {
    if (typeof item === 'number' && Number.isFinite(item) && item >= 1) {
      slots.add(Math.floor(item));
      continue;
    }
    const s = text(item).trim();
    if (!s) continue;
    if (/^\d+$/.test(s)) {
      const n = Number(s);
      if (n >= 1) slots.add(n);
    } else {
      const cleaned = cleanRewardText(s);
      if (cleaned) texts.add(cleaned.replace(/\s+/g, ''));
    }
  }
  return { slots, texts };
}

export function parseClaimedSet(raw) {
  return parseRewardSlotSet(raw);
}

export function parseLostSet(raw) {
  return parseRewardSlotSet(raw);
}

export function normalizeQuestRewards(raw) {
  if (Array.isArray(raw)) {
    const out = [];
    for (let i = 0; i < raw.length; i += 1) {
      const s = safeStr(raw[i]).trim();
      if (s) out.push(s);
    }
    return out;
  }
  const s = safeStr(raw).trim();
  if (!s) return [];
  return s
    .split(/[、，,;\n；|｜]+/)
    .map((x) => x.trim())
    .filter(Boolean);
}

/** 提取聊天列表中最后一条非系统消息是否属于 AI 回复。 */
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

const toNum = (v) => {
  if (v === undefined || v === null || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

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

function isDiaryItemRecord(item) {
  if (!item || typeof item !== 'object' || Array.isArray(item)) return false;
  return Boolean(
    text(item['标题'] ?? item.title).trim()
    || text(item['正文'] ?? item['内容'] ?? item.body).trim(),
  );
}

/** 将数组、单条对象或对象映射形态（如 { "-": {...} } / { "0": {...} }）的原始任务日记统一提取为条目数组。 */
export function normalizeRawDiaryItems(rawDiary) {
  if (Array.isArray(rawDiary)) {
    return rawDiary.filter((item) => isDiaryItemRecord(item));
  }
  if (!rawDiary || typeof rawDiary !== 'object') return [];
  if (isDiaryItemRecord(rawDiary)) return [rawDiary];
  const keys = Object.keys(rawDiary);
  const allNumeric = keys.length > 1 && keys.every((k) => /^\d+$/.test(k));
  const orderedKeys = allNumeric ? keys.slice().sort((a, b) => Number(a) - Number(b)) : keys;
  const out = [];
  for (const key of orderedKeys) {
    const val = rawDiary[key];
    if (isDiaryItemRecord(val)) {
      out.push(val);
    }
  }
  return out;
}

function isLoreItemRecord(item) {
  if (!item || typeof item !== 'object' || Array.isArray(item)) return false;
  return !!(
    safeStr(item['标题'] ?? item.title).trim()
    || safeStr(item['正文'] ?? item['内容'] ?? item.body).trim()
  );
}

/** 将数组、单条对象或对象映射形态（如 { "-": {...} } / { "0": {...} }）的原始旅途见闻统一提取为条目数组。 */
export function normalizeRawLoreItems(rawLore) {
  if (Array.isArray(rawLore)) {
    return rawLore.filter((item) => isLoreItemRecord(item));
  }
  if (!rawLore || typeof rawLore !== 'object') return [];
  if (isLoreItemRecord(rawLore)) return [rawLore];
  const keys = Object.keys(rawLore);
  const allNumeric = keys.length > 1 && keys.every((k) => /^\d+$/.test(k));
  const orderedKeys = allNumeric ? keys.slice().sort((a, b) => Number(a) - Number(b)) : keys;
  const out = [];
  for (const key of orderedKeys) {
    const val = rawLore[key];
    if (isLoreItemRecord(val)) out.push(val);
  }
  return out;
}

/** 解析全大陆旅途见闻与足迹时间轴，支持按当前游戏日动态派生当代/尘封/异时/无期分层。 */
export function parseLoreState(board, currentDay, currentRegion, aftermathRoot = {}, geoData = null) {
  const loreRoot = obj(board['见闻']);
  const visitMap = obj(board['区域访问日']);
  const eraYears = DATA.questBoard.loreEraYears || 15;
  const byRegion = new Map();

  const ensureGroup = (rawKey) => {
    const label = safeStr(rawKey).trim();
    if (!label || label === '世界') return null;
    const parsed = resolveRegionText(label, geoData);
    const displayName = parsed.name || label;
    for (const group of byRegion.values()) {
      if (sameRegion(parsed, group.regionKey, group.regionName, geoData)) {
        return group;
      }
      if (sameRegion({ key: group.regionKey, name: group.regionName, raw: group.regionName }, label, label, geoData)) {
        return group;
      }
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

function parseDiaryEntries(rawDiary) {
  const rawList = Array.isArray(rawDiary) ? rawDiary : normalizeRawDiaryItems(rawDiary);
  if (!rawList.length) return [];
  const out = [];
  for (let idx = 0; idx < rawList.length; idx += 1) {
    const item = rawList[idx];
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const r = obj(item);
    const title = text(r['标题'] ?? r.title).trim();
    const body = text(r['正文'] ?? r['内容'] ?? r.body).trim();
    if (!title && !body) continue;
    const id = text(r['id'] ?? r['编号'] ?? '').trim() || `d${idx + 1}`;
    const questId = text(r['任务id'] ?? r['任务ID'] ?? r['任务编号'] ?? r.questId ?? '').trim();
    const displayTitle = stripQuestBackendTags(title) || title;
    const rawCat = text(r['类别'] ?? r.category).trim();
    const category = rawCat ? normalizeQuestCategory(rawCat) : '';
    const region = text(r['区域'] ?? r['地点'] ?? r.region).trim();
    const rawDate = text(r['日期'] ?? r['结案日'] ?? r['记录日'] ?? r.date).trim();
    const date = normalizeDay(rawDate) || rawDate;
    const outcome = text(r['结局'] ?? r['终局'] ?? r.outcome).trim();
    const mood = text(r['心情'] ?? r['情绪'] ?? r.mood).trim();
    const note = text(r['角注'] ?? r['附注'] ?? r['备注'] ?? r.note).trim();
    const rawBondNote = r['角色附记'] ?? r.bondNote;
    let bondNote = null;
    if (rawBondNote && typeof rawBondNote === 'object' && !Array.isArray(rawBondNote)) {
      const bnChar = text(rawBondNote['角色'] ?? rawBondNote.character).trim();
      const bnThought = text(rawBondNote['想法'] ?? rawBondNote.thought).trim();
      const bnAttitude = text(rawBondNote['态度'] ?? rawBondNote.attitude).trim();
      const rawTier = rawBondNote['档位'] ?? rawBondNote.tier;
      const bnTier = (rawTier === 100 || rawTier === '100' || /100|终章|归宿/.test(text(rawTier)))
        ? 100
        : ((rawTier === 50 || rawTier === '50' || /50|破冰|溯心/.test(text(rawTier))) ? 50 : 0);
      if (bnChar && (bnThought || bnAttitude)) {
        bondNote = {
          character: bnChar,
          tier: bnTier,
          thought: bnThought,
          attitude: bnAttitude,
        };
      }
    }
    const rawSequels = r['续篇'] ?? r['后续'] ?? r.sequels;
    const seqArr = Array.isArray(rawSequels)
      ? rawSequels
      : (rawSequels && typeof rawSequels === 'object' ? [rawSequels] : (typeof rawSequels === 'string' && rawSequels.trim() ? [rawSequels] : []));
    const sequels = seqArr
      .map((item) => {
        if (typeof item === 'string') {
          const sb = item.trim();
          return sb ? { date: '', tag: '', mood: '', body: sb } : null;
        }
        const s = obj(item);
        const sb = text(s['正文'] ?? s['内容'] ?? s.body).trim();
        if (!sb) return null;
        const sRawDate = text(s['日期'] ?? s.date).trim();
        return {
          date: normalizeDay(sRawDate) || sRawDate,
          tag: text(s['标签'] ?? s['类型'] ?? s.tag).trim(),
          mood: text(s['心情'] ?? s['情绪'] ?? s.mood).trim(),
          body: sb,
        };
      })
      .filter(Boolean);
    out.push({
      index: idx,
      id,
      questId,
      title,
      displayTitle,
      category,
      region,
      date,
      outcome,
      mood,
      body,
      note,
      bondNote,
      sequels,
    });
  }
  return out;
}

const DIARY_CORE_STOP_RE = /(?:的|之|与|和|在|调查|追查|委托|任务|事件|案件|风波|危机|阴谋|传闻|后续|余震|异动|秘密|真相|暗账|试炼|护送|救援|清理|探索)/g;

function diarySharedCoreScore(normA, normB) {
  if (!normA || !normB || normA.length < 3 || normB.length < 3) return 0;
  let best = 0;
  for (let i = 0; i < normA.length; i += 1) {
    for (let len = normA.length - i; len >= 3; len -= 1) {
      if (len <= best) break;
      const sub = normA.slice(i, i + len);
      if (/[的之与和在]/.test(sub) || !normB.includes(sub)) continue;
      const stripped = sub.replace(DIARY_CORE_STOP_RE, '');
      if (stripped.length >= 3 || (sub.length >= 4 && stripped.length >= 2)) {
        best = len;
        break;
      }
    }
  }
  return best;
}

function findDiaryIndex(diaryEntries, questId, title) {
  if (!Array.isArray(diaryEntries) || !diaryEntries.length) return -1;
  const qid = text(questId).trim();
  if (qid) {
    const byId = diaryEntries.find((d) => d.questId && d.questId === qid);
    if (byId) return byId.index;
  }
  const clean = stripQuestBackendTags(title) || text(title).trim();
  const norm = stripTaskTitle(clean);
  if (!clean && !norm) return -1;
  const exact = diaryEntries.find((d) => {
    if (clean && (d.displayTitle === clean || d.title === clean)) return true;
    const dNorm = stripTaskTitle(d.displayTitle || d.title);
    return !!(norm && dNorm && dNorm === norm);
  });
  if (exact) return exact.index;
  if (norm.length >= 3) {
    const sub = diaryEntries.find((d) => {
      const dNorm = stripTaskTitle(d.displayTitle || d.title);
      return dNorm.length >= 3 && (norm.includes(dNorm) || dNorm.includes(norm));
    });
    if (sub) return sub.index;
    let bestEntry = null;
    let bestScore = 0;
    for (const d of diaryEntries) {
      const dNorm = stripTaskTitle(d.displayTitle || d.title);
      const score = diarySharedCoreScore(norm, dNorm);
      if (score > bestScore) {
        bestScore = score;
        bestEntry = d;
      }
    }
    if (bestEntry) return bestEntry.index;
  }
  return -1;
}

function normalizeReceiptOutcome(raw) {
  const s = text(raw).trim();
  const low = s.toLowerCase();
  if (low === 'abandoned' || /(?:放弃|已放弃|取消|已取消)/.test(s)) {
    return { outcome: 'abandoned', outcomeLabel: '已放弃' };
  }
  if (low === 'failed' || /(?:失败|已失败)/.test(s)) {
    return { outcome: 'failed', outcomeLabel: '已失败' };
  }
  if (low === 'degraded' || /(?:折损|止损|普通完成|普通结案|有憾)/.test(s)) {
    return { outcome: 'degraded', outcomeLabel: /普通完成|普通结案/.test(s) ? '普通完成' : '折损结案' };
  }
  return { outcome: 'done', outcomeLabel: '已完成' };
}

const RANK_CN_STAGE_MAP = { 一: '1', 二: '2', 三: '3', 四: '4', 五: '5', 六: '6' };

/** 将显式等级字段（如「EX」「S级」「五阶」「5阶」「原版」）归一为稳定标签。 */
export function normalizeQuestRank(raw, { fallback = 'C', allowSpecial = false } = {}) {
  const s = safeStr(raw).trim();
  if (!s) return fallback;
  if (allowSpecial && (s === '原版' || s === '事件链')) return s;
  if (/(?<![A-Za-z0-9])EX(?:\s*级)?(?![A-Za-z0-9])/i.test(s)) return 'EX';
  const stageMatch = s.match(/(?<![\d一二三四五六七八九十])([1-6一二三四五六])\s*阶(?!段)/);
  if (stageMatch) {
    const num = RANK_CN_STAGE_MAP[stageMatch[1]] || stageMatch[1];
    return `${num}阶`;
  }
  const letterMatch = s.toUpperCase().match(/(?<![A-Z0-9])([SABCD])(?:\s*级)?(?![A-Z0-9])/);
  if (letterMatch) return letterMatch[1];
  return fallback;
}

/** 从自由文本（任务标题或详情）中提取显式带「级/阶」后缀的等级，避开普通英文与「第X阶段」。 */
function extractRankFromText(raw) {
  const s = safeStr(raw).trim();
  if (!s) return '';
  if (/(?<![A-Za-z0-9])EX\s*级/i.test(s)) return 'EX';
  const letterMatch = s.match(/(?<![A-Za-z0-9])([SABCD])\s*级/i);
  if (letterMatch) return letterMatch[1].toUpperCase();
  const stageMatch = s.match(/(?<![\d一二三四五六七八九十])([1-6一二三四五六])\s*阶(?!段)/);
  if (stageMatch) {
    const num = RANK_CN_STAGE_MAP[stageMatch[1]] || stageMatch[1];
    return `${num}阶`;
  }
  return '';
}

/** 提取原版/外部任务等级：优先显式 等级 字段，其次标题 key，最后详情 detail，缺省回退「原版」。 */
export function extractFormalQuestRank(formal, fallback = '原版') {
  if (!formal || typeof formal !== 'object') return fallback;
  const fromField = normalizeQuestRank(formal.rank, { fallback: '', allowSpecial: true });
  if (fromField) return fromField;
  const fromKey = extractRankFromText(formal.key);
  if (fromKey) return fromKey;
  const fromDetail = extractRankFromText(formal.detail);
  if (fromDetail) return fromDetail;
  return fallback;
}

/** 格式化等级显示文案：原版/事件链/X阶原样展示，其余追加「级」（避免拼出「5阶级」）。 */
export function formatQuestRankLabel(rank, { spaced = false } = {}) {
  const s = safeStr(rank).trim();
  if (!s) return '';
  if (s === '原版' || s === '事件链' || /阶$/.test(s)) return s;
  return spaced ? `${s} 级` : `${s}级`;
}

function parseReceipts(rawReceipts, diaryEntries) {
  if (!Array.isArray(rawReceipts)) return [];
  const out = [];
  for (let idx = 0; idx < rawReceipts.length; idx += 1) {
    const item = rawReceipts[idx];
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const r = obj(item);
    if (r['已收起'] === true || r.dismissed === true) continue;
    const title = text(r['标题'] ?? r.title).trim();
    if (!title) continue;
    const id = text(r['id'] ?? r['编号'] ?? r.id ?? '').trim() || `rcpt${idx + 1}`;
    const displayTitle = stripQuestBackendTags(title) || title;
    const category = normalizeQuestCategory(r['类别'] ?? r.category);
    const rank = normalizeQuestRank(r['等级'] ?? r.rank, { fallback: 'C', allowSpecial: true });
    const { outcome, outcomeLabel } = normalizeReceiptOutcome(r['终局'] ?? r['结局'] ?? r.outcomeLabel ?? r.outcome);
    const reason = text(r['原因'] ?? r.reason).trim();
    const rawClosedDay = text(r['结案日'] ?? r['日期'] ?? r.closedDay).trim();
    const closedDay = normalizeDay(rawClosedDay) || rawClosedDay;
    const rawRewards = Array.isArray(r['收益结算'])
      ? r['收益结算']
      : (Array.isArray(r.rewards) ? r.rewards : []);
    const rewards = rawRewards
      .map((item, rwIdx) => {
        if (typeof item === 'string') {
          const rawStr = item.trim();
          if (!rawStr) return null;
          const clean = cleanRewardText(rawStr) || rawStr;
          const claimed = CLAIMED_MARK_RE.test(rawStr);
          const lost = !claimed && LOST_MARK_RE.test(rawStr);
          const state = claimed ? 'claimed' : (lost ? 'lost' : 'open');
          return { slot: rwIdx + 1, text: clean, state, claimed, lost };
        }
        const rw = obj(item);
        const rwText = text(rw['文本'] ?? rw.text).trim();
        if (!rwText) return null;
        const slotNum = toNum(rw['栏号'] ?? rw.slot);
        const slot = slotNum !== null && slotNum >= 1 ? Math.floor(slotNum) : rwIdx + 1;
        const rawState = text(rw['状态'] ?? rw.state).trim().toLowerCase();
        const claimed = rw.claimed === true || rawState === 'claimed' || rawState === '已兑现';
        const lost = !claimed && (rw.lost === true || rawState === 'lost' || rawState === '已失效');
        const state = claimed ? 'claimed' : (lost ? 'lost' : 'open');
        return { slot, text: cleanRewardText(rwText) || rwText, state, claimed, lost };
      })
      .filter(Boolean);
    const read = Boolean(r['已阅'] ?? r.read);
    const readMsgCount = toNum(r['已阅消息数'] ?? r.readMsgCount);
    const diaryIndex = findDiaryIndex(diaryEntries, id, title);
    out.push({
      id,
      title,
      displayTitle,
      category,
      rank,
      outcome,
      outcomeLabel,
      reason,
      closedDay,
      rewards,
      read,
      readMsgCount,
      diaryIndex,
    });
  }
  return out;
}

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

export const CLOSED_TASK_RE = /(?:已完成|完成|已完结|完结|已结案|结案|已失败|失败|已结束|已终止|已取消|已放弃|放弃|已作废)/;
const ACTIVE_TASK_STATUS_RE = /(?:进行中|推进中|执行中|探索中|调查中|追踪中|筹备中|补救中|潜伏中|交涉中|审理中|处理中|待推进|待继续|待进行|待触发|待处理|待执行|待探索|待调查|未开始|尚未开始|暂未开始)/;
const UNFINISHED_TASK_STATUS_RE = /(?:未完成|尚未完成|暂未完成|待完成|仍未完成|还未完成|未全部完成|未完结|尚未完结|未结束|尚未结束|未结案|尚未结案|未达成|尚未达成)/;
const PENDING_TURNIN_STATUS_RE = /(?:(?:待|等待|尚未|暂未|(?<!无)需返回|(?<!无)需前往|(?<!无)需回)[^\s，,。；;！!？?、()（）【】\[\]]{0,10}(?:提交|交付|结算|领取|领奖|验收|审核|复命|汇报|交割|兑现|上报|结案)|(?:待返回|等待返回|待回|等待回)[^\s，,。；;！!？?、()（）【】\[\]]{0,6}(?:公会|行会|委托人|委托方))/;
const FULL_CLOSE_OVERRIDE_RE = /(?:(?:全部|所有|全数|全线|全程|总|整体|最终|最后一)(?:阶段|目标|步骤|环节|条件|任务|委托)?(?:均|都)?(?:已)?(?:圆满|完美|顺利|彻底)?(?:完成|达成|完结|结案|结束)|(?:(?<![子小分中后初首]|前置|前期|初期|分支)(?:任务|委托)|整体|主线|支线|本案)(?:已)?(?:全部|圆满|完美|顺利|彻底)?(?:完成|完结|结案|结束|彻底失败|失败|取消|放弃|终止|作废)|彻底失败|全线失败|已取消|已放弃|已终止|已作废)/;
const EXPLICIT_HARD_ABORT_RE = /(?:彻底失败|全线失败|(?:(?<![子小分中后初首]|前置|前期|初期|分支)(?:任务|委托)|整体|主线|支线|本案)(?:已)?(?:彻底)?(?:失败|取消|放弃|终止|作废)|已失败|已放弃|已取消|已终止|已作废)/;
const PARTIAL_STAGE_STATUS_RE = /(?:部分完成|初步完成|阶段性完成|分阶段完成|半完成|暂告段落|阶段[一二三四五六七八九十\d]+|第[一二三四五六七八九十\d]+[阶步环幕章轮段]|[一二三四五六七八九十\d]+阶段|(?:[Pp]|Phase|Stage)\s*\d+|(?:第[一二三四五六七八九十\d]+|首[个项步次]?|子|小|分|分支|前置|前期|初期|初步|先期|前半|中段)(?:阶段|目标|小目标|子目标|任务|步骤|环节|节点|条件|进度|调查|勘查|准备|筹备|侦察|交涉)|当前目标|(?:当前|本|此|该)(?:阶段|小目标|子目标|步骤|环节|节点)|(?:前往|进入|转入|转向|继续|推进至?|开启|解锁第?)(?:下一|下个|后续|第二|第三|第四|第五|第\d+|新|备选))/;
const NEGATED_CLOSED_TOKEN_RE = /(?:未能|无法|不能|不可|无需|不必|未|尚未|暂未|并未|没有|没|不|勿|避免|防止|阻止|以免)\s*(?:全部|彻底)?(?:完成|完结|结案|结束|失败|取消|放弃|终止|作废)/g;
const PROGRESS_FRACTION_CTX_BEFORE_RE = /(?:进度|阶段|目标|小目标|子目标|节点|步骤|环节|收集|讨伐|清剿|清理|击杀|调查|线索|完成度|任务|第)\s*[:：(\[（【]?\s*$/;
const PROGRESS_FRACTION_CTX_AFTER_RE = /^\s*[\]）】)]?\s*(?:已完成|完成|达成|阶段|目标|小目标|子目标|节点|步骤|环节|项|个|处)/;
const DATE_FRACTION_CTX_BEFORE_RE = /(?:日期|结案于|完成于|截止|至|于)\s*[:：(\[（【]?\s*$/;

function hasIncompleteProgressRatio(status) {
  for (const m of status.matchAll(/(\d{1,3}(?:\.\d+)?)\s*%/g)) {
    const pct = Number(m[1]);
    if (Number.isFinite(pct) && pct >= 0 && pct < 100) return true;
  }
  for (const m of status.matchAll(/(?<![\d/.-])(\d{1,2})\s*\/\s*(\d{1,2})(?!\s*[/.-]\d|\s*[日号])/g)) {
    const cur = Number(m[1]);
    const total = Number(m[2]);
    if (!Number.isFinite(cur) || !Number.isFinite(total) || total < 2 || cur >= total) continue;
    const before = status.slice(0, m.index);
    const after = status.slice(m.index + m[0].length);
    if (DATE_FRACTION_CTX_BEFORE_RE.test(before)) continue;
    if (PROGRESS_FRACTION_CTX_BEFORE_RE.test(before) || PROGRESS_FRACTION_CTX_AFTER_RE.test(after)) {
      return true;
    }
    // 裸括号或空格后的小分母比例（如「已完成(1/3)」「已完成 2/5」），避开常见月/日写法（如「已完成（4/12）」）
    if (total <= 10) return true;
  }
  return false;
}

/** 精准判断任务状态是否为整条任务已结案（排除分段完成、未满进度、待提交领奖与进行中备注）。 */
export function isClosedTaskStatus(rawStatus) {
  const s = safeStr(rawStatus).trim();
  if (!s) return false;
  if (ACTIVE_TASK_STATUS_RE.test(s)) return false;
  const cleaned = s.replace(NEGATED_CLOSED_TOKEN_RE, '');
  if (
    EXPLICIT_HARD_ABORT_RE.test(cleaned)
    && !PENDING_TURNIN_STATUS_RE.test(s)
    && (!PARTIAL_STAGE_STATUS_RE.test(s) || FULL_CLOSE_OVERRIDE_RE.test(cleaned))
  ) {
    return true;
  }
  if (UNFINISHED_TASK_STATUS_RE.test(s)) return false;
  if (PENDING_TURNIN_STATUS_RE.test(s)) return false;
  if (hasIncompleteProgressRatio(s)) return false;
  if (PARTIAL_STAGE_STATUS_RE.test(s) && !FULL_CLOSE_OVERRIDE_RE.test(cleaned)) return false;
  return CLOSED_TASK_RE.test(cleaned);
}

export function stripTaskTitle(s) {
  return stripQuestBackendTags(s)
    .replace(/^\s*(?:[\[【]\s*(?:\d+\s*[✓✔☑✕✗✘×□☐]|已兑现|已失效|★?已锁定|待演进(?:[:：][^\]】]*)?|主线|支线|剧情|委托|悬赏|紧急|限时|日常|个人|团队|本地主线|剧情任务|支线任务|(?:EX|[SABCD])\s*级|[1-6一二三四五六]\s*阶(?!段))\s*[\]】]\s*)+/i, '')
    .replace(/(?:\s*(?:[（(][^）)]*[）)]|[\[【]\s*(?:\d+\s*[✓✔☑✕✗✘×□☐]|已兑现|已失效|★?已锁定|待演进(?:[:：][^\]】]*)?|主线|支线|剧情|委托|悬赏|紧急|限时|日常|个人|团队|本地主线|剧情任务|支线任务|(?:EX|[SABCD])\s*级|[1-6一二三四五六]\s*阶(?!段))\s*[\]】]))+\s*$/ig, '')
    .replace(/【/g, '[')
    .replace(/】/g, ']')
    .replace(/[\s·•・:：—\-－,，、。!！?？「」『』《》“”‘’"']+/g, '')
    .trim()
    .toLowerCase();
}

export function matchFormalTask(formalList, title) {
  if (!title || !formalList.length) return null;
  const exact = formalList.find((t) => t.key === title);
  if (exact) return exact;
  const norm = stripTaskTitle(title);
  if (norm) {
    const normExact = formalList.find((t) => stripTaskTitle(t.key) === norm);
    if (normExact) return normExact;
    if (norm.length >= 4) {
      const normSub = formalList.find((t) => {
        const tk = stripTaskTitle(t.key);
        if (tk.length < 4) return false;
        if (!tk.includes(norm) && !norm.includes(tk)) return false;
        return Math.min(tk.length, norm.length) / Math.max(tk.length, norm.length) >= 0.75;
      });
      if (normSub) return normSub;
    }
  }
  return null;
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

/** 读取当前任务情报板状态。 */
export function questBoardState(stat, current = {}) {
  const board = boardNode(stat);
  const region = resolveRegion(stat, current.geoData || null);
  const nullCore = Boolean(current.nullCore);
  const currentDay = worldDay(stat);
  const lastRescanDay = normalizeDay(board['上次重扫日']);
  const rescanCooldownToday = Boolean(nullCore && currentDay && lastRescanDay && lastRescanDay === currentDay);
  const boardRegionKey = safeStr(board['区域键'] || board['区域']).trim();
  const boardRegionName = safeStr(board['区域'] || board['区域名']).trim();
  const collectSafeStrings = (arr) => {
    if (!Array.isArray(arr)) return [];
    const out = [];
    for (let i = 0; i < arr.length; i += 1) {
      const s = safeStr(arr[i]).trim();
      if (s) out.push(s);
    }
    return out;
  };
  const intents = collectSafeStrings(board['意向']);
  const intentSet = new Set(intents);
  const ignored = collectSafeStrings(board['忽略']);
  const everAcceptedList = collectSafeStrings(board['曾接取']);
  const everAcceptedSet = new Set(everAcceptedList);
  const everAcceptedNormSet = new Set(everAcceptedList.map(stripTaskTitle).filter(Boolean));
  const historyStats = Array.isArray(current.historyStats)
    ? current.historyStats
    : extractHistoryStats(current.chat || current.messages);
  const claimedMap = obj(board['已兑现']);
  const lostMap = obj(board['已失效']);
  const notesRoot = obj(board['笔记']);

  const formalList = formalEntriesOf(stat);

  const rawList = [];
  if (Array.isArray(board['列表'])) {
    for (let idx = 0; idx < board['列表'].length; idx += 1) {
      const entry = board['列表'][idx];
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
      rawList.push({ entry, rawKey: '', idx });
    }
  } else {
    let idx = 0;
    for (const [k, v] of Object.entries(obj(board['列表']))) {
      const curIdx = idx;
      idx += 1;
      if (!v || typeof v !== 'object' || Array.isArray(v)) continue;
      rawList.push({ entry: v, rawKey: text(k), idx: curIdx });
    }
  }

  const hasBoardRegion = !!(boardRegionKey || boardRegionName);
  const regionChanged = !sameRegion(region, boardRegionKey, boardRegionName, current.geoData || null);
  const wildRegion = isWildRegion(region, current.geoData || null);
  const isolatedLoc = isIsolatedLoc(region.raw, region, current.geoData || null);
  const wildFreeExplore = wildRegion && (!hasBoardRegion || regionChanged);
  const wildFrozen = wildRegion && hasBoardRegion && regionChanged;
  const pendingRescanObj = obj(board['待重扫']);
  const rescanPendingWildExplore = rescanFresh(pendingRescanObj, current)
    && (pendingRescanObj['野外免费探索'] === true || pendingRescanObj['免费探索'] === true);

  // 读取当前区域词条与世界词条（仅命中当前区域，不跨区混入；常驻与限时分开计额且自动跳过已过期限时词条）
  const maxAftermath = DATA.questBoard.maxAftermathPerScope || 3;
  const maxTempAftermath = DATA.questBoard.maxTempAftermathPerScope || 2;
  const aftermathRoot = obj(board['余波']);
  const collectAftermathEntries = (scopeKey, raw) => {
    const out = [];
    if (Array.isArray(raw)) {
      for (let idx = 0; idx < raw.length; idx += 1) {
        if (typeof raw[idx] !== 'string') continue;
        const parsed = parseAftermathEntry(raw[idx], currentDay);
        if (parsed.text && !parsed.expired) out.push({ key: scopeKey, index: idx, ...parsed });
      }
      return out;
    }
    if (typeof raw !== 'string') return out;
    const parsed = parseAftermathEntry(raw, currentDay);
    if (parsed.text && !parsed.expired) out.push({ key: scopeKey, index: 0, ...parsed });
    return out;
  };
  const capAftermathEntries = (entries) => {
    const permIndices = [];
    const tempIndices = [];
    entries.forEach((entry, idx) => {
      if (entry.isTemp) tempIndices.push(idx);
      else permIndices.push(idx);
    });
    const keepIdx = new Set([
      ...permIndices.slice(-maxAftermath),
      ...tempIndices.slice(-maxTempAftermath),
    ]);
    return entries.filter((_, idx) => keepIdx.has(idx));
  };
  const localRawEntries = [];
  if (region.key || region.name) {
    for (const [k, v] of Object.entries(aftermathRoot)) {
      const kk = text(k).trim();
      if (!kk || kk === '世界') continue;
      if (sameRegion(region, kk, kk, current.geoData || null)) {
        for (const entry of collectAftermathEntries(k, v)) localRawEntries.push(entry);
      }
    }
  }
  const localEntries = capAftermathEntries(localRawEntries);
  const worldEntries = capAftermathEntries(collectAftermathEntries('世界', aftermathRoot['世界']));
  const aftermath = {
    local: localEntries.map((e) => e.text),
    world: worldEntries.map((e) => e.text),
    localEntries,
    worldEntries,
  };

  const lore = parseLoreState(board, currentDay, region, aftermathRoot, current.geoData || null);

  const diaryEntries = parseDiaryEntries(board['任务日记']);
  const diaryCount = diaryEntries.length;
  const diarySignature = diaryEntries
    .map((d) => `${d.index}|${d.id}|${d.displayTitle}|${d.date}|${d.body.length}|${d.bondNote ? `${d.bondNote.character}:${d.bondNote.thought.length}:${d.bondNote.attitude.length}` : ''}|${d.sequels.map((s) => s.body.length).join(',')}`)
    .join(';;');
  const receipts = parseReceipts(board['待阅回执'], diaryEntries);
  const unreadReceiptCount = receipts.filter((r) => !r.read).length;

  const matchedFormalKeys = new Set();

  const boardItems = rawList
    .map(({ entry, rawKey, idx }) => {
      const r = obj(entry);
      const title = text(r['标题']).trim();
      if (!title) return null;
      const formal = matchFormalTask(formalList, title);
      if (formal) matchedFormalKeys.add(formal.key);
      if (formal && isClosedTaskStatus(formal.status)) return null;
      const accepted = !!formal;
      const rawIdField = safeStr(r['id']).trim();
      const rawNumField = safeStr(r['编号']).trim();
      const innerId = rawIdField || rawNumField;
      const explicitId = text(rawKey).trim() || innerId;
      const hasExplicitId = !!explicitId;
      const id = explicitId || `q${idx + 1}`;
      const stableNoteId = stableQuestNoteId(explicitId, title);
      const category = normalizeQuestCategory(r['类别']);
      const rank = normalizeQuestRank(r['等级'], { fallback: 'C' });
      const wayInfo = normalizeQuestWay(r['方式']);
      const location = safeStr(r['地点'] || boardRegionName || region.name).trim();
      const guide = safeStr(r['引导'] || r['切入'] || r['接取方式']).trim();
      const itemUpdatedDay = normalizeDay(r['更新日']);
      const dlBaseDay = itemUpdatedDay || normalizeDay(board['更新日']);
      const boardDlRawClean = safeStr(r['时限']).replace(/[\u200b-\u200d\ufeff]/g, '').trim();
      const formalDlRawClean = formal && formal.deadline
        ? safeStr(formal.deadline).replace(/[\u200b-\u200d\ufeff]/g, '').trim()
        : '';
      const boardDlInfo = normalizeQuestDeadline(r['时限'], currentDay, dlBaseDay);
      // 仅当 /任务列表 时限与情报板字面一致（原样抄录）时复用情报板基准日；独立改写的相对天数不误借旧基准日
      const formalDlBaseDay = formalDlRawClean && formalDlRawClean === boardDlRawClean ? dlBaseDay : '';
      const formalDlInfo = formalDlRawClean ? normalizeQuestDeadline(formal.deadline, currentDay, formalDlBaseDay) : { deadline: '', daysLeft: null };
      const deadlineInfo = formalDlInfo.deadline ? formalDlInfo : boardDlInfo;
      const deadline = deadlineInfo.deadline;
      const deadlineDaysLeft = deadlineInfo.daysLeft;
      const summary = safeStr(r['摘要']).trim();
      const channelInfo = classifyQuestChannel(r['方式'], guide, summary);
      const boardProgressRaw = safeStr(r['进展'] || r['动态'] || r['最新进展']).trim();
      const boardProgress = /^(?:尚未接取|未接取|暂未接取|未开始|尚未开始|待接取|待开启|暂无进展|暂无|无|待定|未知|待更新|冻结|—|-+|none|n\/a)$/i.test(boardProgressRaw)
        ? ''
        : boardProgressRaw;
      // 未接取任务处于冻结态，即使模型误填了占位进展也不展示「局势变动 / 最新进展」
      const progress = accepted ? (formal.progress || boardProgress) : '';
      const rawRewards = normalizeQuestRewards(r['预期收益']);
      const cleanTitle = stripQuestBackendTags(title);
      const isEventChain = EVENT_CHAIN_TAG_RE.test(safeStr(r['真相']))
        || EVENT_CHAIN_TAG_RE.test(title)
        || safeStr(r['来源']).trim() === '事件链';
      const rewardExtraKeys = [rawIdField, rawNumField, cleanTitle];
      const claimedInfo = parseClaimedSet(mergeRewardMapEntries(claimedMap, id, title, rawKey, rewardExtraKeys));
      const lostInfo = parseLostSet(mergeRewardMapEntries(lostMap, id, title, rawKey, rewardExtraKeys));
      const rewardItems = rawRewards.map((rawRw, rwIdx) => {
        const slot = rwIdx + 1;
        const cleanText = cleanRewardText(rawRw) || rawRw;
        const compact = cleanText.replace(/\s+/g, '');
        const claimed = CLAIMED_MARK_RE.test(rawRw)
          || claimedInfo.slots.has(slot)
          || claimedInfo.texts.has(compact);
        // 硬规则：已兑现优先于已失效（已拿到手的收益不倒扣）
        const lost = !claimed && (
          LOST_MARK_RE.test(rawRw)
          || lostInfo.slots.has(slot)
          || lostInfo.texts.has(compact)
        );
        return { slot, text: cleanText, claimed, lost };
      });
      const rewards = rewardItems.map((x) => x.text);
      const claimedCount = rewardItems.filter((x) => x.claimed).length;
      const lostCount = rewardItems.filter((x) => x.lost).length;
      const normTitle = stripTaskTitle(title);
      const everAccepted = everAcceptedSet.has(id)
        || (!!rawIdField && everAcceptedSet.has(rawIdField))
        || (!!rawNumField && everAcceptedSet.has(rawNumField))
        || everAcceptedSet.has(title)
        || (!!rawKey && everAcceptedSet.has(rawKey))
        || (!!normTitle && everAcceptedNormSet.has(normTitle));
      // 三合一完结判定：不在正式任务列表，且曾有兑现 / 曾接取 / 历史楼层曾在正式任务列表出现 → 已完结隐藏
      if (!accepted && (claimedCount > 0 || everAccepted || wasInHistoryFormalTasks(historyStats, id, title))) {
        return null;
      }
      const cfg = DATA.questBoard.categories[category] || DATA.questBoard.categories['支线任务'];
      const intent = intentSet.has(id)
        || (!!rawIdField && intentSet.has(rawIdField))
        || (!!rawNumField && intentSet.has(rawNumField))
        || intentSet.has(title)
        || (!!rawKey && intentSet.has(rawKey));
      const staleRegion = !accepted && !cfg.crossRegion && regionChanged && !wildRegion && !isolatedLoc;
      const diaryIndex = findDiaryIndex(diaryEntries, id, title);
      // 禁用数组位置号 q${idx+1} 关联笔记：仅用显式键 / 稳定哈希 / 精确标题匹配
      const noteHit = findQuestNotesEntry(notesRoot, [
        text(rawKey),
        text(rawKey).trim(),
        rawIdField,
        rawNumField,
        stableNoteId,
        title,
        cleanTitle,
      ]);
      const notesKey = noteHit ? noteHit.notesKey : stableNoteId;
      const parsedNotes = noteHit
        ? parseTaskNotesBucket(noteHit.rawBucket, notesKey)
        : { notes: [], groups: [], counts: emptyNoteCounts() };
      return {
        id,
        hasExplicitId,
        stableNoteId,
        notesKey,
        notes: parsedNotes.notes,
        noteGroups: parsedNotes.groups,
        noteCounts: parsedNotes.counts,
        noteCount: parsedNotes.counts.total,
        category,
        rank,
        title,
        displayTitle: stripQuestBackendTags(title) || title,
        way: wayInfo.way,
        wayKind: wayInfo.wayKind,
        channelType: channelInfo.channelType,
        channelLabel: channelInfo.channelLabel,
        guideLabel: wayInfo.guideLabel,
        guide,
        location,
        deadline,
        deadlineDaysLeft,
        summary,
        progress,
        updatedDay: itemUpdatedDay,
        accepted,
        fromFormalOnly: false,
        isEventChain,
        eventStage: '',
        formalTaskName: formal ? formal.key : '',
        formalStatus: formal ? (formal.status || '进行中') : '',
        rewards,
        rewardItems,
        claimedCount,
        lostCount,
        expectedSlots: isEventChain ? rewardItems.length : (rewardItems.length || cfg.rewardSlots),
        intent,
        staleRegion,
        diaryIndex,
      };
    })
    .filter(Boolean);

  // 自动聚合未上墙的原版 /任务列表 进行中任务（只读展示）
  const formalOnlyItems = formalList
    .filter((f) => !matchedFormalKeys.has(f.key) && !isClosedTaskStatus(f.status))
    .map((f) => {
      const hintText = `${f.detail} ${f.key}`;
      const category = hintText.includes('剧情')
        ? '剧情任务'
        : (hintText.includes('主线') ? '本地主线' : '支线任务');
      const rank = extractFormalQuestRank(f, '原版');
      const rawRewards = normalizeQuestRewards(f.reward);
      const rewardItems = rawRewards.map((rawRw, rwIdx) => {
        const cleanText = cleanRewardText(rawRw) || rawRw;
        const claimed = CLAIMED_MARK_RE.test(rawRw);
        const lost = !claimed && LOST_MARK_RE.test(rawRw);
        return { slot: rwIdx + 1, text: cleanText, claimed, lost };
      });
      const rewards = rewardItems.map((x) => x.text);
      const claimedCount = rewardItems.filter((x) => x.claimed).length;
      const lostCount = rewardItems.filter((x) => x.lost).length;
      const cfg = DATA.questBoard.categories[category] || DATA.questBoard.categories['支线任务'];
      const diaryIndex = findDiaryIndex(diaryEntries, '', f.key);
      const formalDl = normalizeQuestDeadline(f.deadline, currentDay);
      return {
        id: `formal:${f.key}`,
        hasExplicitId: false,
        stableNoteId: stableQuestNoteId('', f.key),
        notesKey: '',
        notes: [],
        noteGroups: [],
        noteCounts: emptyNoteCounts(),
        noteCount: 0,
        category,
        rank,
        title: f.key,
        displayTitle: stripQuestBackendTags(f.key) || f.key,
        way: '剧情触发',
        wayKind: 'clue',
        guideLabel: '任务目标',
        guide: f.goal,
        location: '',
        deadline: formalDl.deadline,
        deadlineDaysLeft: formalDl.daysLeft,
        summary: f.detail,
        progress: f.progress,
        updatedDay: '',
        accepted: true,
        fromFormalOnly: true,
        isEventChain: false,
        eventStage: '',
        formalTaskName: f.key,
        formalStatus: f.status || '进行中',
        rewards,
        rewardItems,
        claimedCount,
        lostCount,
        expectedSlots: rewardItems.length,
        intent: false,
        staleRegion: false,
        diaryIndex,
      };
    });

  // 聚合进行中的世界书主线事件链（读取 stat_data.事件.开启/标题/阶段，纯只读不写入原版节点）
  const evRoot = obj(stat['事件']);
  const mainEventActive = evRoot['开启'] === true && evRoot['结束'] !== true;
  const mainEventTitle = mainEventActive ? safeStr(evRoot['标题']).trim() : '';
  const mainEventStage = mainEventActive ? safeStr(evRoot['阶段']).trim() : '';
  const eventChainOnlyItems = [];
  if (mainEventActive && mainEventTitle) {
    const normEvTitle = stripTaskTitle(mainEventTitle);
    const existing = [...boardItems, ...formalOnlyItems].find((it) => {
      const nt = stripTaskTitle(it.displayTitle || it.title);
      return it.title === mainEventTitle
        || it.displayTitle === mainEventTitle
        || (normEvTitle && nt && nt === normEvTitle);
    });
    if (existing) {
      existing.isEventChain = true;
      existing.accepted = true;
      existing.fromFormalOnly = true;
      existing.staleRegion = false;
      existing.intent = false;
      if (mainEventStage) {
        existing.eventStage = mainEventStage;
        if (!existing.progress) existing.progress = `当前阶段：${mainEventStage}`;
      }
    } else {
      const evDiaryIdx = findDiaryIndex(diaryEntries, '', mainEventTitle);
      eventChainOnlyItems.push({
        id: `event-chain:${mainEventTitle}`,
        hasExplicitId: false,
        stableNoteId: stableQuestNoteId('', mainEventTitle),
        notesKey: '',
        notes: [],
        noteGroups: [],
        noteCounts: emptyNoteCounts(),
        noteCount: 0,
        category: '剧情任务',
        rank: '事件链',
        title: mainEventTitle,
        displayTitle: stripQuestBackendTags(mainEventTitle) || mainEventTitle,
        way: '事件推进',
        wayKind: 'clue',
        channelType: 'private',
        channelLabel: '非公开线索',
        guideLabel: '当前阶段',
        guide: mainEventStage || '进行中',
        location: '',
        deadline: '',
        deadlineDaysLeft: null,
        summary: '当前正在进行的主线事件链，剧情推进、判定与收获以原事件链为准。',
        progress: mainEventStage ? `当前阶段：${mainEventStage}` : '',
        updatedDay: '',
        accepted: true,
        fromFormalOnly: true,
        isEventChain: true,
        eventStage: mainEventStage,
        formalTaskName: '',
        formalStatus: '进行中',
        rewards: [],
        rewardItems: [],
        claimedCount: 0,
        lostCount: 0,
        expectedSlots: 0,
        intent: false,
        staleRegion: false,
        diaryIndex: evDiaryIdx,
      });
    }
  }

  // 聚合通过 qa_event_hooks 注册的活跃事件链（支持信号事件、主线事件与世界事件按需接入）
  const parseHooks = (raw) => {
    if (!raw) return null;
    if (typeof raw === 'string') {
      try {
        const parsed = JSON.parse(raw);
        return (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) ? parsed : null;
      } catch { return null; }
    }
    return (typeof raw === 'object' && !Array.isArray(raw)) ? raw : null;
  };
  const rawHooks = parseHooks(current?.eventHooks) || parseHooks(board['事件链配置']);
  if (rawHooks) {
    const unsafeKeys = new Set(['__proto__', 'constructor', 'prototype']);
    const seenHookIds = new Set();
    let hookCount = 0;
    for (const [rawId, cfg] of Object.entries(rawHooks)) {
      if (hookCount >= 8) break;
      const hookId = safeStr(rawId).trim();
      if (!hookId || unsafeKeys.has(hookId) || seenHookIds.has(hookId)) continue;
      if (!cfg || typeof cfg !== 'object' || Array.isArray(cfg) || cfg.active !== true) continue;
      const rawTitleClean = safeStr(cfg.title).replace(/[\r\n]+/g, ' ').trim().slice(0, 60).trim();
      const hookTitle = stripQuestBackendTags(rawTitleClean) || rawTitleClean;
      if (!hookTitle) continue;
      seenHookIds.add(hookId);
      hookCount += 1;
      const hookStage = safeStr(cfg.stage).replace(/[\r\n]+/g, ' ').trim().slice(0, 40).trim();
      const hookSummary = safeStr(cfg.summary).trim();
      const hookLoc = safeStr(cfg.location).trim();
      const hookGuide = safeStr(cfg.guide).trim();
      const hookDays = cfg.deadline && typeof cfg.deadline === 'object' && !Array.isArray(cfg.deadline) && cfg.deadline.enabled === true && Array.isArray(cfg.deadline.days)
        ? Array.from(new Set(
          cfg.deadline.days
            .filter((d) => typeof d !== 'boolean')
            .map((d) => Math.floor(Number(d)))
            .filter((d) => Number.isFinite(d) && d > 0 && d <= 36500),
        )).sort((a, b) => a - b).slice(0, 6)
        : [];
      const hookDeadline = hookDays.length ? `节点 ${hookDays.join('/')} 天` : '';
      const hookRawRewards = normalizeQuestRewards(cfg.rewards);
      const hookRewardItems = hookRawRewards.map((rawRw, rwIdx) => ({
        slot: rwIdx + 1,
        text: cleanRewardText(rawRw) || rawRw,
        claimed: CLAIMED_MARK_RE.test(rawRw),
        lost: !CLAIMED_MARK_RE.test(rawRw) && LOST_MARK_RE.test(rawRw),
      }));
      const hookNotesCfg = parseEventHookNotesConfig(cfg.notes);
      const resolveHookNotes = () => {
        if (!hookNotesCfg.enabled) return null;
        const hit = findQuestNotesEntry(notesRoot, [hookId, hookTitle]);
        const nKey = hit ? hit.notesKey : hookId;
        const merged = {};
        if (hit && hit.rawBucket && typeof hit.rawBucket === 'object') {
          if (Array.isArray(hit.rawBucket)) {
            hit.rawBucket.forEach((v, i) => { merged[`c${i + 1}`] = v; });
          } else {
            Object.assign(merged, hit.rawBucket);
          }
        }
        const existingTags = new Set(
          Object.values(merged)
            .filter((v) => isRawNoteRecord(v))
            .map((v) => cleanNoteTag(v['标签'] ?? v.tag) || safeStr(v['内容'] ?? v.content).trim()),
        );
        const presetEntries = [];
        for (let i = 0; i < hookNotesCfg.preset.length; i += 1) {
          const item = hookNotesCfg.preset[i];
          const pTag = cleanNoteTag(item['标签'] ?? item.tag) || safeStr(item['内容'] ?? item.content).trim();
          if (pTag && existingTags.has(pTag)) continue;
          presetEntries.push(item);
        }
        const parsedLive = parseTaskNotesBucket(merged, nKey);
        if (!presetEntries.length) {
          return { notesKey: nKey, parsed: parsedLive };
        }
        const presetObj = {};
        presetEntries.forEach((item, i) => { presetObj[`p${i + 1}`] = item; });
        const parsedPreset = parseTaskNotesBucket(presetObj, nKey);
        parsedPreset.notes.forEach((n) => { n.preset = true; });
        const combinedRaw = {};
        Object.entries(merged).forEach(([k, v]) => { combinedRaw[k] = v; });
        presetEntries.forEach((item, i) => { combinedRaw[`p${i + 1}`] = item; });
        const combined = parseTaskNotesBucket(combinedRaw, nKey);
        const presetKeySet = new Set(presetEntries.map((_, i) => `p${i + 1}`));
        combined.notes.forEach((n) => {
          if (presetKeySet.has(n.key)) n.preset = true;
        });
        return { notesKey: nKey, parsed: combined };
      };
      const hookNotesData = resolveHookNotes();
      const normHookTitle = stripTaskTitle(hookTitle);
      const existing = [...eventChainOnlyItems, ...boardItems, ...formalOnlyItems].find((it) => {
        const nt = stripTaskTitle(it.displayTitle || it.title);
        return it.title === hookTitle
          || it.displayTitle === hookTitle
          || (normHookTitle && nt && nt === normHookTitle);
      });
      if (existing) {
        const isSyntheticMain = existing.id.startsWith('event-chain:');
        existing.isEventChain = true;
        existing.eventHookId = hookId;
        existing.accepted = true;
        existing.fromFormalOnly = true;
        existing.staleRegion = false;
        existing.intent = false;
        if (hookStage) {
          existing.eventStage = hookStage;
          if (isSyntheticMain || !existing.progress) existing.progress = `当前阶段：${hookStage}`;
        }
        if (hookSummary && isSyntheticMain) existing.summary = hookSummary;
        if (hookLoc && !existing.location) existing.location = hookLoc;
        if (hookGuide && (isSyntheticMain || !existing.guide || existing.guide === '进行中')) {
          existing.guide = hookGuide;
          existing.guideLabel = '切入指引';
        }
        if (hookDeadline && !existing.deadline) existing.deadline = hookDeadline;
        if (hookRewardItems.length && existing.rewardItems.length === 0) {
          existing.rewardItems = hookRewardItems;
          existing.rewards = hookRewardItems.map((x) => x.text);
          existing.claimedCount = hookRewardItems.filter((x) => x.claimed).length;
          existing.lostCount = hookRewardItems.filter((x) => x.lost).length;
          existing.expectedSlots = hookRewardItems.length;
        }
        if (hookNotesData && existing.noteCount === 0) {
          existing.notesKey = hookNotesData.notesKey;
          existing.notes = hookNotesData.parsed.notes;
          existing.noteGroups = hookNotesData.parsed.groups;
          existing.noteCounts = hookNotesData.parsed.counts;
          existing.noteCount = hookNotesData.parsed.counts.total;
        }
      } else {
        const rawCat = safeStr(cfg.category).trim();
        const hookCat = rawCat ? normalizeQuestCategory(rawCat) : '剧情任务';
        const hookRank = normalizeQuestRank(cfg.rank, { fallback: '事件链', allowSpecial: true });
        const hookDiaryIdx = findDiaryIndex(diaryEntries, hookId, hookTitle);
        eventChainOnlyItems.push({
          id: `event-hook:${hookId}`,
          eventHookId: hookId,
          hasExplicitId: true,
          stableNoteId: hookId,
          notesKey: hookNotesData ? hookNotesData.notesKey : '',
          notes: hookNotesData ? hookNotesData.parsed.notes : [],
          noteGroups: hookNotesData ? hookNotesData.parsed.groups : [],
          noteCounts: hookNotesData ? hookNotesData.parsed.counts : emptyNoteCounts(),
          noteCount: hookNotesData ? hookNotesData.parsed.counts.total : 0,
          category: hookCat,
          rank: hookRank,
          title: hookTitle,
          displayTitle: hookTitle,
          way: '事件推进',
          wayKind: 'clue',
          channelType: 'private',
          channelLabel: '非公开线索',
          guideLabel: hookGuide ? '切入指引' : '当前阶段',
          guide: hookGuide || hookStage || '进行中',
          location: hookLoc,
          deadline: hookDeadline,
          deadlineDaysLeft: null,
          summary: hookSummary || '当前正在进行的独立事件链，剧情推进、判定与收获以原事件链为准。',
          progress: hookStage ? `当前阶段：${hookStage}` : '',
          updatedDay: '',
          accepted: true,
          fromFormalOnly: true,
          isEventChain: true,
          eventStage: hookStage,
          formalTaskName: '',
          formalStatus: '进行中',
          rewards: hookRewardItems.map((x) => x.text),
          rewardItems: hookRewardItems,
          claimedCount: hookRewardItems.filter((x) => x.claimed).length,
          lostCount: hookRewardItems.filter((x) => x.lost).length,
          expectedSlots: hookRewardItems.length,
          intent: false,
          staleRegion: false,
          diaryIndex: hookDiaryIdx,
        });
      }
    }
  }

  const allItems = [...eventChainOnlyItems, ...boardItems, ...formalOnlyItems].sort((a, b) => {
    if (a.isEventChain !== b.isEventChain) return a.isEventChain ? -1 : 1;
    const ca = QUEST_CATEGORY_ORDER[a.category] ?? 9;
    const cb = QUEST_CATEGORY_ORDER[b.category] ?? 9;
    if (ca !== cb) return ca - cb;
    if (a.accepted !== b.accepted) return a.accepted ? -1 : 1;
    if (a.intent !== b.intent) return a.intent ? -1 : 1;
    return 0;
  });

  // 前端事件链隐藏过滤（纯展示侧过滤，不改动原事件链变量；仅统计当前仍活跃的隐藏项）
  const rawHiddenChains = current?.hiddenChains;
  const hiddenChainSet = rawHiddenChains instanceof Set
    ? rawHiddenChains
    : (Array.isArray(rawHiddenChains) && rawHiddenChains.length ? new Set(rawHiddenChains) : null);
  const hiddenEventChains = [];
  const items = [];
  for (let i = 0; i < allItems.length; i += 1) {
    const it = allItems[i];
    if (hiddenChainSet && it.isEventChain && isEventChainHidden(it, hiddenChainSet)) {
      hiddenEventChains.push(it);
    } else {
      items.push(it);
    }
  }

  const progressSignature = items
    .filter((x) => x.progress)
    .map((x) => `${x.id}|${x.accepted ? 'formal' : x.updatedDay}|${x.progress}`)
    .join(';;');

  const counts = {
    total: items.length,
    story: items.filter((x) => x.category === '剧情任务').length,
    local: items.filter((x) => x.category === '本地主线').length,
    side: items.filter((x) => x.category === '支线任务').length,
    accepted: items.filter((x) => x.accepted).length,
    editableAccepted: items.filter((x) => x.accepted && !x.fromFormalOnly && !x.isEventChain).length,
    intent: items.filter((x) => x.intent && !x.accepted).length,
    progressed: items.filter((x) => x.progress).length,
    notesTotal: items.reduce((sum, x) => sum + (x.noteCount || 0), 0),
    hiddenEventChains: hiddenEventChains.length,
  };

  const focusInfo = normalizeQuestFocus(board['关注方向']);
  const focus = {
    text: focusInfo.text,
    mode: focusInfo.mode,
    active: !!focusInfo.text && !isOnceFocusExpired(board, current),
  };
  const stance = normalizeQuestStance(board['行动立场']);
  const rawGenPrefs = board['生成偏好'];
  const hasLegacyPrefs = isLegacyBoardGenPrefsValue(rawGenPrefs);
  const genPrefs = hasLegacyPrefs ? defaultQuestGenPrefs() : normalizeQuestGenPrefs(rawGenPrefs);
  const hasCustomPrefs = !isDefaultQuestGenPrefs(genPrefs);
  const genPrefsSummary = summarizeQuestGenPrefs(genPrefs);
  const bond = readBondState(stat, {
    eventHooks: current?.eventHooks,
    bondLockEnabled: current?.bondLockEnabled !== false,
    diaryEntries,
  });

  return {
    regionKey: region.key,
    regionName: region.name,
    rawLocation: region.raw,
    boardRegionKey,
    boardRegionName,
    regionChanged,
    isWildRegion: wildRegion,
    isIsolatedLoc: isolatedLoc,
    wildFreeExplore,
    wildFrozen,
    updatedDay: normalizeDay(board['更新日']),
    nullCore,
    lastRescanDay,
    rescanCooldownToday,
    rescanPending: rescanFresh(pendingRescanObj, current),
    rescanPendingWildExplore,
    rescanInFlight: rescanInFlight(pendingRescanObj, current),
    rescanFp: DATA.questBoard.rescanFp,
    focus,
    stance,
    genPrefs,
    hasCustomPrefs,
    hasLegacyPrefs,
    genPrefsSummary,
    bond,
    progressSignature,
    intents,
    ignored,
    aftermath,
    lore,
    diaryEntries,
    diaryCount,
    diarySignature,
    receipts,
    unreadReceiptCount,
    items,
    hiddenEventChains,
    counts,
  };
}

/** 汇总任务助手面板所需全部状态。 */
export function readState(stat, current = {}) {
  return {
    version: DATA_VERSION,
    fp: fpOf(stat),
    day: worldDay(stat),
    questBoard: questBoardState(stat, current),
  };
}
