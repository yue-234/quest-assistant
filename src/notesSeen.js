// 任务「行动笔记」本地未读存储（纯函数模块，不污染 stat_data）。
// 按 quest_helper_notes_seen_v1:<chatId> 存储条目内容指纹 `${标签}|${状态}|${内容.length}`。

export const NOTES_SEEN_KEY = 'quest_helper_notes_seen_v1';

const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const MAX_STORED_QUESTS = 200;

function safeStr(v) {
  return typeof v === 'string' ? v : (typeof v === 'number' && Number.isFinite(v) ? String(v) : '');
}

/** 生成按聊天 ID 隔离的 localStorage 键名。 */
export function notesSeenStorageKey(chatId = '') {
  const cid = safeStr(chatId).trim();
  return cid ? `${NOTES_SEEN_KEY}:${cid}` : NOTES_SEEN_KEY;
}

/** 计算单条行动笔记的内容指纹：`${标签}|${状态}|${内容.length}`。 */
export function noteFingerprint(note) {
  if (!note || typeof note !== 'object') return '||0';
  const tag = safeStr(note.tag ?? note['标签']).trim();
  const status = safeStr(note.status ?? note['状态']).trim();
  const content = safeStr(note.content ?? note['内容']);
  return `${tag}|${status}|${content.length}`;
}

/** 解析已读映射 JSON，剔除非对象值与原型污染键。 */
export function parseNotesSeen(raw) {
  const out = Object.create(null);
  if (!raw) return out;
  let parsed = raw;
  if (typeof raw === 'string') {
    try {
      parsed = JSON.parse(raw);
    } catch {
      return out;
    }
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return out;
  const entries = Object.entries(parsed);
  for (let i = 0; i < entries.length; i += 1) {
    const [rawQKey, rawNotes] = entries[i];
    const qKey = safeStr(rawQKey).trim();
    if (!qKey || UNSAFE_KEYS.has(qKey)) continue;
    if (!rawNotes || typeof rawNotes !== 'object' || Array.isArray(rawNotes)) continue;
    const noteMap = Object.create(null);
    let count = 0;
    for (const [rawNKey, rawFp] of Object.entries(rawNotes)) {
      const nKey = safeStr(rawNKey).trim();
      const fp = safeStr(rawFp);
      if (!nKey || UNSAFE_KEYS.has(nKey) || !fp) continue;
      noteMap[nKey] = fp;
      count += 1;
    }
    if (count > 0) out[qKey] = noteMap;
  }
  return out;
}

/** 从存储中读取当前聊天的行动笔记已读快照。 */
export function readNotesSeen(readStorage, chatId = '') {
  if (typeof readStorage !== 'function') return Object.create(null);
  try {
    return parseNotesSeen(readStorage(notesSeenStorageKey(chatId)));
  } catch {
    return Object.create(null);
  }
}

/** 将行动笔记已读映射持久化至存储（自动限制总任务键数量，防止无限增长）。 */
export function writeNotesSeen(writeStorage, chatId = '', seenMap = {}) {
  if (typeof writeStorage !== 'function') return false;
  const clean = {};
  const keys = Object.keys(seenMap || {}).filter((k) => k && !UNSAFE_KEYS.has(k));
  const keptKeys = keys.length > MAX_STORED_QUESTS ? keys.slice(-MAX_STORED_QUESTS) : keys;
  for (const qKey of keptKeys) {
    const rawNotes = seenMap[qKey];
    if (!rawNotes || typeof rawNotes !== 'object' || Array.isArray(rawNotes)) continue;
    const noteObj = {};
    let count = 0;
    for (const [nKey, fp] of Object.entries(rawNotes)) {
      if (!nKey || UNSAFE_KEYS.has(nKey) || typeof fp !== 'string' || !fp) continue;
      noteObj[nKey] = fp;
      count += 1;
    }
    if (count > 0) clean[qKey] = noteObj;
  }
  try {
    writeStorage(notesSeenStorageKey(chatId), JSON.stringify(clean));
    return true;
  } catch {
    return false;
  }
}

/** 判断单条笔记相对于已读快照是否未读。 */
export function isNoteUnread(seenMap, questKey, note) {
  const qKey = safeStr(questKey).trim();
  const nKey = safeStr(note?.key ?? note?.noteKey).trim();
  if (!qKey || !nKey) return false;
  const fp = noteFingerprint(note);
  const stored = seenMap && typeof seenMap === 'object' ? seenMap[qKey]?.[nKey] : '';
  return stored !== fp;
}

/** 统计单个任务的未读笔记条数。 */
export function countUnreadNotes(seenMap, questKey, notes = []) {
  if (!Array.isArray(notes) || !notes.length) return 0;
  let count = 0;
  for (let i = 0; i < notes.length; i += 1) {
    if (isNoteUnread(seenMap, questKey, notes[i])) count += 1;
  }
  return count;
}

/** 统计整块任务板所有任务的未读笔记总数。 */
export function countAllUnreadNotes(seenMap, items = []) {
  if (!Array.isArray(items) || !items.length) return 0;
  let total = 0;
  for (let i = 0; i < items.length; i += 1) {
    const it = items[i];
    if (!it || !Array.isArray(it.notes) || !it.notes.length) continue;
    const qKey = safeStr(it.notesKey || it.stableNoteId || it.id).trim();
    total += countUnreadNotes(seenMap, qKey, it.notes);
  }
  return total;
}

/**
 * 仅在切到「行动笔记」页签且渲染出对应任务卡时调用：
 * 将该任务当前笔记指纹写入 localStorage，不修改调用方手里的当次浏览快照（当次保留显示、下次隐藏）。
 */
export function markQuestNotesSeen(readStorage, writeStorage, chatId, questKey, notes = [], activeQuestKeys = null) {
  const qKey = safeStr(questKey).trim();
  if (!qKey || UNSAFE_KEYS.has(qKey) || !Array.isArray(notes) || !notes.length) {
    return { changed: false, seenMap: readNotesSeen(readStorage, chatId) };
  }
  const current = readNotesSeen(readStorage, chatId);
  const prevForQuest = current[qKey] || Object.create(null);
  const nextForQuest = Object.create(null);
  for (let i = 0; i < notes.length; i += 1) {
    const note = notes[i];
    const nKey = safeStr(note?.key ?? note?.noteKey).trim();
    if (!nKey || UNSAFE_KEYS.has(nKey)) continue;
    nextForQuest[nKey] = noteFingerprint(note);
  }
  const prevKeys = Object.keys(prevForQuest);
  const nextKeys = Object.keys(nextForQuest);
  let changed = prevKeys.length !== nextKeys.length;
  if (!changed) {
    for (const k of nextKeys) {
      if (prevForQuest[k] !== nextForQuest[k]) {
        changed = true;
        break;
      }
    }
  }
  const nextMap = Object.create(null);
  const activeSet = Array.isArray(activeQuestKeys) || activeQuestKeys instanceof Set
    ? new Set(activeQuestKeys)
    : null;
  for (const [k, v] of Object.entries(current)) {
    if (k === qKey) continue;
    if (activeSet && !activeSet.has(k)) {
      changed = true;
      continue;
    }
    nextMap[k] = v;
  }
  if (nextKeys.length > 0) {
    nextMap[qKey] = nextForQuest;
  }
  if (changed) {
    writeNotesSeen(writeStorage, chatId, nextMap);
  }
  return { changed, seenMap: nextMap };
}

/** 内存快照专用完整指纹（含完整正文，避免等长替换漏报「线索已更新」）。 */
function noteSnapshotFingerprint(note) {
  if (!note || typeof note !== 'object') return '||';
  const tag = safeStr(note.tag ?? note['标签']).trim();
  const status = safeStr(note.status ?? note['状态']).trim();
  const content = safeStr(note.content ?? note['内容']).trim();
  return `${tag}|${status}|${content}`;
}

/**
 * 构建当前任务板行动笔记的内存快照，供运行时做回合间精确差分（识别“新增线索”与“已有线索更新”）。
 * 按稳定 notesKey 索引，同时保留 questKey（item.id || item.title）用于点击气泡直达定位。
 */
export function buildNotesSnapshot(items = []) {
  const snapshot = Object.create(null);
  if (!Array.isArray(items) || !items.length) return snapshot;
  for (let i = 0; i < items.length; i += 1) {
    const it = items[i];
    if (!it || !Array.isArray(it.notes) || !it.notes.length) continue;
    const notesKey = safeStr(it.notesKey || it.stableNoteId || it.id).trim();
    if (!notesKey || UNSAFE_KEYS.has(notesKey)) continue;
    const questKey = safeStr(it.id || it.title).trim();
    const title = safeStr(it.displayTitle || it.title).trim();
    const notes = Object.create(null);
    let count = 0;
    for (let j = 0; j < it.notes.length; j += 1) {
      const note = it.notes[j];
      const nKey = safeStr(note?.key ?? note?.noteKey).trim();
      if (!nKey || UNSAFE_KEYS.has(nKey)) continue;
      notes[nKey] = noteSnapshotFingerprint(note);
      count += 1;
    }
    if (count > 0) {
      snapshot[notesKey] = { notesKey, questKey, title, notes };
    }
  }
  return snapshot;
}

/**
 * 比较前后两份行动笔记快照，返回本次新增与更新条数、受影响任务列表及精简提示气泡文案。
 * 删除线索不会触发新增或更新提示。
 */
export function diffNotesSnapshots(prevSnapshot, nextSnapshot) {
  const prev = prevSnapshot && typeof prevSnapshot === 'object' ? prevSnapshot : Object.create(null);
  const next = nextSnapshot && typeof nextSnapshot === 'object' ? nextSnapshot : Object.create(null);
  let added = 0;
  let updated = 0;
  const changedQuests = [];

  for (const [notesKey, nextBucket] of Object.entries(next)) {
    if (!notesKey || UNSAFE_KEYS.has(notesKey)) continue;
    const nextNotes = nextBucket?.notes;
    if (!nextNotes || typeof nextNotes !== 'object') continue;
    const prevNotes = prev[notesKey]?.notes || Object.create(null);
    let qAdded = 0;
    let qUpdated = 0;
    for (const [nKey, nextFp] of Object.entries(nextNotes)) {
      if (!nKey || UNSAFE_KEYS.has(nKey) || !nextFp) continue;
      const prevFp = prevNotes[nKey];
      if (!prevFp) {
        qAdded += 1;
      } else if (prevFp !== nextFp) {
        qUpdated += 1;
      }
    }
    if (qAdded > 0 || qUpdated > 0) {
      added += qAdded;
      updated += qUpdated;
      changedQuests.push({
        notesKey,
        questKey: safeStr(nextBucket.questKey).trim(),
        title: safeStr(nextBucket.title).trim(),
        added: qAdded,
        updated: qUpdated,
      });
    }
  }

  changedQuests.sort((a, b) => (b.added + b.updated) - (a.added + a.updated) || b.added - a.added);

  let text = '';
  if (added > 0 && updated > 0) {
    text = `获得 ${added} 条线索 · ${updated} 条已更新`;
  } else if (added > 0) {
    text = `获得 ${added} 条线索`;
  } else if (updated > 0) {
    text = `${updated} 条线索已更新`;
  }

  const primary = changedQuests[0] || null;
  return {
    added,
    updated,
    hasChange: added > 0 || updated > 0,
    text,
    primaryQuestKey: primary ? primary.questKey : '',
    primaryNotesKey: primary ? primary.notesKey : '',
    changedQuests,
  };
}
