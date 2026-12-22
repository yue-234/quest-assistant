// 收益标记、任务日记与结案回执解析。

import {
  DIARY_ONGOING_RE,
  matchDiaryEntry,
} from '../../shared/diaryMatch.js';
import {
  obj,
  text,
  safeStr,
  toNum,
  normalizeDay,
  normalizeQuestCategory,
  stripQuestBackendTags,
  stripTaskTitle,
  CLAIMED_MARK_RE,
  LOST_MARK_RE,
  cleanRewardText,
  normalizeQuestRank,
} from './common.js';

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

const DIARY_COMPANION_NONE_RE = /^(?:无|暂无|没有|独行|独自|单人|独自一人|none|null|-|—)$/i;

function parseDiaryCompanions(raw) {
  const pushName = (list, seen, rawVal) => {
    const cleaned = text(rawVal).replace(/^[·•\s]+|[·•\s]+$/g, '').trim();
    if (!cleaned || DIARY_COMPANION_NONE_RE.test(cleaned) || seen.has(cleaned)) return;
    seen.add(cleaned);
    list.push(cleaned);
  };
  const out = [];
  const seen = new Set();
  if (Array.isArray(raw)) {
    for (let i = 0; i < raw.length && out.length < 8; i += 1) {
      const item = raw[i];
      if (item && typeof item === 'object' && !Array.isArray(item)) {
        pushName(out, seen, item['名称'] ?? item['姓名'] ?? item['角色'] ?? item.name);
      } else {
        pushName(out, seen, item);
      }
    }
    return out;
  }
  const s = text(raw).trim();
  if (!s || DIARY_COMPANION_NONE_RE.test(s)) return [];
  const parts = s.split(/[、，,;\n；/／|｜]+/);
  for (let i = 0; i < parts.length && out.length < 8; i += 1) {
    pushName(out, seen, parts[i]);
  }
  return out;
}

function parseDiaryCompanionNoteString(rawStr) {
  const s = text(rawStr).trim();
  if (!s || DIARY_COMPANION_NONE_RE.test(s)) return null;
  let character = '';
  let content = s;
  const prefixMatch = /^([^：:，,。！？!?"“”'「」『』\s]{1,16})[：:]\s*([\s\S]+)$/.exec(s);
  if (prefixMatch && !/^https?$/i.test(prefixMatch[1])) {
    character = prefixMatch[1].trim();
    content = prefixMatch[2].trim();
  } else {
    const suffixMatch = /^([\s\S]+?)\s*(?:——|--|—)\s*([^：:，,。！？!?"“”'「」『』\s—-]{1,16})$/.exec(s);
    if (suffixMatch) {
      content = suffixMatch[1].trim();
      character = suffixMatch[2].trim();
    }
  }
  content = content.replace(/^[“"「『]+|[”"」』]+$/g, '').trim();
  if (!content || DIARY_COMPANION_NONE_RE.test(content)) return null;
  return {
    character: character && !DIARY_COMPANION_NONE_RE.test(character) ? character : '',
    content,
  };
}

function parseDiaryCompanionNote(raw) {
  if (typeof raw === 'string') return parseDiaryCompanionNoteString(raw);
  const candidate = Array.isArray(raw)
    ? raw.find((x) => (typeof x === 'string' && x.trim()) || (x && typeof x === 'object' && !Array.isArray(x)))
    : raw;
  if (typeof candidate === 'string') return parseDiaryCompanionNoteString(candidate);
  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) return null;
  const character = text(
    candidate['角色'] ?? candidate['同伴'] ?? candidate['姓名'] ?? candidate['署名'] ?? candidate.character ?? candidate.author,
  ).trim();
  const content = text(
    candidate['内容'] ?? candidate['批注'] ?? candidate['吐槽'] ?? candidate['留字'] ?? candidate['正文'] ?? candidate.content ?? candidate.text,
  )
    .trim()
    .replace(/^[“"「『]+|[”"」』]+$/g, '')
    .trim();
  if (!content || DIARY_COMPANION_NONE_RE.test(content)) return null;
  return {
    character: character && !DIARY_COMPANION_NONE_RE.test(character) ? character : '',
    content,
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
    const category = rawCat ? (rawCat.includes('羁绊') ? '角色羁绊' : normalizeQuestCategory(rawCat)) : '';
    const region = text(r['区域'] ?? r['地点'] ?? r.region).trim();
    const rawDate = text(r['日期'] ?? r['结案日'] ?? r['记录日'] ?? r.date).trim();
    const date = normalizeDay(rawDate) || rawDate;
    const outcome = text(r['结局'] ?? r['终局'] ?? r.outcome).trim();
    const mood = text(r['心情'] ?? r['情绪'] ?? r.mood).trim();
    const note = text(r['角注'] ?? r['备注'] ?? r.note).trim();
    const epilogue = text(r['附注'] ?? r['告别'] ?? r.epilogue).trim();
    const companions = parseDiaryCompanions(r['同行'] ?? r['同行者'] ?? r['同行同伴'] ?? r.companions);
    const companionNote = parseDiaryCompanionNote(r['同伴批注'] ?? r['同伴留字'] ?? r['同行批注'] ?? r.companionNote);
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
          epilogue: text(s['附注'] ?? s['告别'] ?? s.epilogue).trim(),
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
      note: note || (!epilogue ? '' : (category === '剧情任务' ? '' : epilogue)),
      epilogue: category === '剧情任务' ? epilogue : '',
      companions,
      companionNote,
      bondNote,
      sequels,
    });
  }
  return out;
}

function findDiaryIndex(diaryEntries, questId, title, opts) {
  const hit = matchDiaryEntry(diaryEntries, questId, title, {
    stripBackendTags: stripQuestBackendTags,
    stripTaskTitle,
    trustCustomId: !!(opts && opts.trustCustomId),
    excludeTitles: opts && opts.excludeTitles,
  });
  return hit ? hit.index : -1;
}

function normalizeReceiptOutcome(raw) {
  const s = text(raw).trim();
  const low = s.toLowerCase();
  if (low === 'abandoned' || /(?:放弃|已放弃|取消|已取消|终止|已终止|作废|已作废)/.test(s)) {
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
    const isFormalId = id.startsWith('formal:');
    const isEventChainReceipt = r['事件链'] === true
      || r.isEventChain === true
      || rank === '事件链'
      || id.startsWith('event-chain:')
      || id.startsWith('event-hook:')
      || /[【\[]\s*事件链\s*[】\]]/.test(title);
    // 读时兜底：兼容旧存档已落盘的 'open' 终局回执（纯内存归一化，不改写 stat_data）
    if (rewards.length > 0) {
      if (
        outcome === 'degraded'
        && !isFormalId
        && !isEventChainReceipt
        && category !== '支线任务'
        && !rewards.some((rw) => rw.lost)
        && rewards[0].slot === 1
        && !rewards[0].claimed
      ) {
        rewards[0].lost = true;
        rewards[0].state = 'lost';
      }
      if (outcome === 'done' || outcome === 'degraded') {
        for (const rw of rewards) {
          if (!rw.claimed && !rw.lost) {
            rw.claimed = true;
            rw.state = 'claimed';
          }
        }
      } else if (outcome === 'failed' || outcome === 'abandoned') {
        for (const rw of rewards) {
          if (!rw.claimed && !rw.lost) {
            rw.lost = true;
            rw.state = 'lost';
          }
        }
      }
    }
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
      isFormalId,
      isEventChainReceipt,
    });
  }
  return out;
}

const DIARY_TERMINAL_SEQ_TAG_RE = /(?:终局|结案|完结|落幕|收束|终章|尾声|收官|结局|大结局)/;
const DIARY_ABNORMAL_OUTCOME_RE = /(?:失败|失手|错失|破产|覆灭|崩塌|放弃|撤离|中断|折损|止损|勉强|代价|普通完成|普通结案|有憾)/;

function inferSequelTerminalOutcome(entry) {
  const sequels = Array.isArray(entry.sequels) ? entry.sequels : [];
  if (sequels.length) {
    const lastTag = text(sequels[sequels.length - 1]?.tag).trim();
    if (lastTag) {
      if (/失败|失手|错失|破产|覆灭|崩塌/.test(lastTag)) return '失败';
      if (/放弃|撤离|中断/.test(lastTag)) return '放弃';
      if (/折损|止损|勉强|代价|普通完成|普通结案|有憾/.test(lastTag)) return '折损完成';
      if (DIARY_TERMINAL_SEQ_TAG_RE.test(lastTag)) return '完成';
    }
  }
  if (entry.epilogue || sequels.some((s) => s.epilogue)) return '完成';
  return '';
}

/** 读取期无写回纠偏日记终态并挂载剧情篇章季数元信息（兼容老存档，不污染原存档）。 */
function enrichDiaryEntries(diaryEntries, { storyArc = null, receipts = [] } = {}) {
  if (!Array.isArray(diaryEntries) || !diaryEntries.length) return [];
  const metaMap = storyArc?.diaryMetaByIndex instanceof Map ? storyArc.diaryMetaByIndex : null;
  const receiptByDiaryIndex = new Map();
  if (Array.isArray(receipts)) {
    for (let i = 0; i < receipts.length; i += 1) {
      const r = receipts[i];
      if (r && typeof r.diaryIndex === 'number' && r.diaryIndex >= 0) {
        receiptByDiaryIndex.set(r.diaryIndex, r);
      }
    }
  }
  return diaryEntries.map((entry) => {
    const meta = metaMap ? (metaMap.get(entry.index) || null) : null;
    const rawOutcome = text(entry.outcome).trim();
    const rawIsOngoing = !rawOutcome || DIARY_ONGOING_RE.test(rawOutcome);
    let outcome = rawOutcome;
    if (meta?.status === 'active') {
      if (!DIARY_ABNORMAL_OUTCOME_RE.test(rawOutcome)) outcome = '进行中';
    } else if (meta?.status === 'completed') {
      if (rawIsOngoing) outcome = '完成';
    } else if (rawIsOngoing) {
      const rcpt = receiptByDiaryIndex.get(entry.index);
      if (rcpt) {
        outcome = (rcpt.outcome === 'completed' || rcpt.outcomeLabel === '已完成')
          ? '完成'
          : (rcpt.outcomeLabel || '完成');
      } else {
        const inferred = inferSequelTerminalOutcome(entry);
        if (inferred) outcome = inferred;
      }
    }
    return {
      ...entry,
      rawOutcome,
      outcome,
      storyArcMeta: meta,
    };
  });
}

export { DIARY_ONGOING_RE, parseDiaryEntries, enrichDiaryEntries, findDiaryIndex, parseReceipts };
