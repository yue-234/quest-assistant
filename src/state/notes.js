// 任务行动笔记（线索与筹备状态）解析与容器归一化。

import {
  obj,
  safeStr,
  UNSAFE_OBJ_KEYS,
  NOTE_STATUS_ORDER,
  NOTE_STATUS_TIER,
  normalizeNoteStatus,
  stripTaskTitle,
} from './common.js';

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


export { emptyNoteCounts, cleanNoteTag, isRawNoteRecord, parseEventHookNotesConfig };
