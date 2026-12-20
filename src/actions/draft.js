// Copy-On-Write 隔离拷贝、看板路径检查与只读通用工具。

import { BOARD_KEY, boardNode, extractHistoryStats } from '../state.js';

export const readObj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
export const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? JSON.parse(JSON.stringify(v)) : {});
export const text = (v) => String(v ?? '');
export const safeStr = (v) => (typeof v === 'string' ? v : (typeof v === 'number' && Number.isFinite(v) ? String(v) : ''));

export function setOwnProp(target, key, value) {
  Object.defineProperty(target, key, {
    value,
    writable: true,
    enumerable: true,
    configurable: true,
  });
}

/** 局部 Copy-On-Write 拷贝：仅浅拷贝 stat 顶层与 stat['事件']，仅深拷贝 /事件/任务情报板，避免全树 stringify 巨型存档。 */
export function draft(stat) {
  const src = stat && typeof stat === 'object' ? stat : {};
  const next = { ...src };
  const srcEv = src['事件'];
  next['事件'] = (srcEv && typeof srcEv === 'object' && !Array.isArray(srcEv)) ? { ...srcEv } : {};
  const srcBoard = next['事件'][BOARD_KEY];
  next['事件'][BOARD_KEY] = (srcBoard && typeof srcBoard === 'object' && !Array.isArray(srcBoard))
    ? JSON.parse(JSON.stringify(srcBoard))
    : {};
  return next;
}

/** 仅在放弃任务修改 /任务列表 前对其浅拷贝一层（保持其它分支零拷贝）。 */
export function cloneFormalRoot(next) {
  const f = next && next['任务列表'];
  if (!f || typeof f !== 'object' || Array.isArray(f)) return null;
  const copy = { ...f };
  next['任务列表'] = copy;
  return copy;
}

export function ensureBoard(next) {
  if (!next['事件'][BOARD_KEY] || typeof next['事件'][BOARD_KEY] !== 'object' || Array.isArray(next['事件'][BOARD_KEY])) {
    next['事件'][BOARD_KEY] = {};
  }
  return next['事件'][BOARD_KEY];
}

export function boardEntriesOf(board) {
  const out = [];
  if (Array.isArray(board['列表'])) {
    const arr = board['列表'];
    for (let idx = 0; idx < arr.length; idx += 1) {
      const entry = arr[idx];
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
      const r = obj(entry);
      const rawId = safeStr(r['id'] || r['编号']).trim();
      out.push({
        idx,
        id: rawId || `q${idx + 1}`,
        rawId,
        hasExplicitId: !!rawId,
        rawKey: '',
        title: safeStr(r['标题']).trim(),
        raw: r,
      });
    }
    return out;
  }
  if (board['列表'] && typeof board['列表'] === 'object') {
    let idx = 0;
    for (const [k, v] of Object.entries(board['列表'])) {
      const curIdx = idx;
      idx += 1;
      if (!v || typeof v !== 'object' || Array.isArray(v)) continue;
      const r = obj(v);
      const rawKey = text(k);
      const trimmedKey = rawKey.trim();
      const innerId = safeStr(r['id'] || r['编号']).trim();
      const rawId = trimmedKey || innerId;
      out.push({
        idx: curIdx,
        id: rawId || `q${curIdx + 1}`,
        rawId,
        hasExplicitId: !!rawId,
        rawKey,
        title: safeStr(r['标题']).trim(),
        raw: r,
      });
    }
  }
  return out;
}

export function parseHookMap(raw) {
  if (!raw) return null;
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) ? parsed : null;
    } catch {
      return null;
    }
  }
  return (typeof raw === 'object' && !Array.isArray(raw)) ? raw : null;
}

export function hasBoardObject(stat) {
  const ev = stat && typeof stat === 'object' ? stat['事件'] : null;
  return !!(
    ev && typeof ev === 'object' && !Array.isArray(ev)
    && Object.prototype.hasOwnProperty.call(ev, BOARD_KEY)
    && ev[BOARD_KEY] && typeof ev[BOARD_KEY] === 'object' && !Array.isArray(ev[BOARD_KEY])
  );
}

export function statBoardSignature(stat) {
  return JSON.stringify([boardNode(stat), readObj(readObj(stat)['任务列表'])]);
}

export function findImmediatePrevStat(stat, current = {}) {
  const historyStats = Array.isArray(current.historyStats)
    ? current.historyStats
    : extractHistoryStats(current.chat || current.messages);
  if (!historyStats.length) return null;
  let curSig = null;
  for (const hs of historyStats) {
    if (!hs || typeof hs !== 'object') continue;
    if (hs === stat) continue;
    if (curSig === null) curSig = statBoardSignature(stat);
    if (statBoardSignature(hs) === curSig) continue;
    return hs;
  }
  return null;
}

/** 取紧邻当前楼之前的上一楼 stat（支持地点变化但板子未动的跨静默空间回合，跳过指向当前楼自身的首条快照）。 */
export function findImmediatePrevFloorStat(stat, current = {}) {
  const historyStats = Array.isArray(current.historyStats)
    ? current.historyStats
    : extractHistoryStats(current.chat || current.messages);
  if (!historyStats.length) return null;
  let curFloorSig = null;
  const floorSigOf = (s) => JSON.stringify([
    readObj(readObj(s)['世界'])['地点'] ?? '',
    boardNode(s),
    readObj(readObj(s)['任务列表']),
  ]);
  for (let i = 0; i < historyStats.length; i += 1) {
    const hs = historyStats[i];
    if (!hs || typeof hs !== 'object') continue;
    if (hs === stat) continue;
    if (i === 0) {
      if (curFloorSig === null) curFloorSig = floorSigOf(stat);
      if (floorSigOf(hs) === curFloorSig) continue;
    }
    return hs;
  }
  return null;
}
