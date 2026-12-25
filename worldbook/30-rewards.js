const _allMicroTagPatterns = Array.from(new Set([..._microDefs.map((m) => m.tag), ...Object.keys(_oldMicroAliases)]));
const _allSkeletonTagPatterns = Array.from(new Set([..._skeletonDefs.map((s) => s.tag), ...Object.keys(_oldSkeletonAliases)]));
const _mysterySkeletonTagPatterns = Array.from(new Set([
  ..._skeletonDefs.filter((s) => s.mystery).map((s) => s.tag),
  ...Object.entries(_oldSkeletonAliases)
    .filter(([, mapped]) => _skeletonMap[mapped] && _skeletonMap[mapped].mystery)
    .map(([oldTag]) => oldTag),
]));
const _microTagNames = _allMicroTagPatterns.join('|');
const _skeletonTagNames = _allSkeletonTagPatterns.join('|');
const _mysterySkeletonTagNames = _mysterySkeletonTagPatterns.join('|');
const _backendTagRe = new RegExp(`[【\\[]\\s*(?:假象余震(?:二段)?|事件链|${_skeletonTagNames}|${_microTagNames})\\s*[】\\]]\\s*`, 'g');
const _microTagStripRe = new RegExp(`[【\\[]\\s*(?:${_microTagNames})\\s*[】\\]]\\s*`, 'g');
const _mysterySkeletonStripRe = _mysterySkeletonTagNames
  ? new RegExp(`[【\\[]\\s*(?:${_mysterySkeletonTagNames})\\s*[】\\]]\\s*`, 'g')
  : null;
const _stripBackendTags = (s) => _txt(s).replace(_backendTagRe, '').trim();
const _hasEventChainTag = (s) => /[【\[]\s*事件链\s*[】\]]/.test(_txt(s));
const _hasAftershockTag = (s) => /[【\[]\s*假象余震\s*[】\]]/.test(_txt(s));
const _hasAftershockSecondTag = (s) => /[【\[]\s*假象余震二段\s*[】\]]/.test(_txt(s));
const _hasAftershockFuse = (s) => /余震引信\s*[：:]/.test(_txt(s));
const _extractFuse = (truthRaw) => {
  const s = _txt(truthRaw).trim();
  if (!s) return null;
  const am = s.match(/(?:[｜|]\s*)?余震引信\s*[：:]\s*([^｜|\r\n]+)/);
  if (am && am[1].trim()) {
    return { kind: '假象余震', text: _stripBackendTags(am[1].trim()) || am[1].trim(), isAftershock: true };
  }
  const sm = s.match(/(?:[｜|]\s*)?后续引信\s*[：:]\s*([^｜|\r\n]+)/);
  if (sm && sm[1].trim()) {
    return { kind: '因果后续', text: _stripBackendTags(sm[1].trim()) || sm[1].trim(), isAftershock: false };
  }
  return null;
};
const _stripPlotTruth = (truthRaw) => _txt(truthRaw)
  .replace(/[【\[]\s*(?:假象余震(?:二段)?|事件链)\s*[】\]]\s*/g, '')
  .replace(_microTagStripRe, '')
  .replace(/(?:[｜|]\s*)?(?:余震引信|后续引信)\s*[：:][^｜|\r\n]*/g, '')
  .replace(/^\s*[｜|；;]+\s*|\s*[｜|；;]+\s*$/g, '')
  .trim();
const _splitPlotTruth = (truthRaw) => {
  const stripped = _stripPlotTruth(truthRaw);
  if (!stripped) return { hasSplit: false, front: '', back: '', probeFront: '', full: '' };
  const headM = stripped.match(/^后段\s*[：:]\s*([\s\S]*)$/);
  const midM = headM ? null : stripped.match(/^([\s\S]*?)[｜|]\s*后段\s*[：:]\s*([\s\S]*)$/);
  if (!headM && !midM) {
    return { hasSplit: false, front: stripped, back: '', probeFront: stripped, full: stripped };
  }
  const front = (midM ? midM[1] : '').replace(/^\s*[｜|；;]+\s*|\s*[｜|；;]+\s*$/g, '').trim();
  const back = (headM ? headM[1] : midM[2])
    .replace(/[｜|]\s*后段\s*[：:]\s*/g, '；')
    .replace(/^\s*[｜|；;]+\s*|\s*[｜|；;]+\s*$/g, '')
    .trim();
  if (!back) {
    const cleanOnly = front || stripped.replace(/^(?:[\s\S]*?[｜|]\s*)?后段\s*[：:]\s*$/, '').trim();
    return { hasSplit: false, front: cleanOnly, back: '', probeFront: cleanOnly, full: cleanOnly };
  }
  const probeFront = (_mysterySkeletonStripRe ? front.replace(_mysterySkeletonStripRe, '') : front)
    .replace(/^\s*[｜|；;]+\s*|\s*[｜|；;]+\s*$/g, '')
    .trim();
  const full = front ? `${front}；${back}` : back;
  return { hasSplit: true, front, back, probeFront, full };
};
const _extractMicroTags = (truthRaw) => {
  const s = _txt(truthRaw);
  if (!s) return [];
  const out = [];
  const seen = new Set();
  const pushByTag = (tag) => {
    const resolved = _resolveMicroTag(tag);
    const found = _microDefs.find((m) => m.tag === resolved);
    if (found && !seen.has(found.tag)) {
      seen.add(found.tag);
      out.push(found);
    }
  };
  for (const m of _microDefs) {
    if (s.includes(`[${m.tag}]`) || s.includes(`【${m.tag}】`)) pushByTag(m.tag);
  }
  for (const oldTag of Object.keys(_oldMicroAliases)) {
    if (s.includes(`[${oldTag}]`) || s.includes(`【${oldTag}】`)) pushByTag(oldTag);
  }
  return out;
};
const _aftermathArr = (raw) => (Array.isArray(raw)
  ? raw.map((x) => (typeof x === 'string' ? x.trim() : '')).filter(Boolean)
  : (typeof raw === 'string' && raw.trim() ? [raw.trim()] : []));
const _claimedMarkRe = _qa.CLAIMED_MARK_RE;
const _lostMarkRe = _qa.LOST_MARK_RE;
const _cleanRw = _qa.cleanRewardText;
const _parseClaimed = (raw) => {
  const slots = new Set();
  const texts = new Set();
  const arr = Array.isArray(raw) ? raw : (typeof raw === 'string' && raw.trim() ? raw.split(/[、，,;\n；|｜]+/) : []);
  for (const x of arr) {
    if (typeof x === 'number' && Number.isFinite(x) && x >= 1) slots.add(Math.floor(x));
    else {
      const s = _txt(x).trim();
      if (/^\d+$/.test(s) && Number(s) >= 1) slots.add(Number(s));
      else if (s) {
        const cleaned = _cleanRw(s).replace(/\s+/g, '');
        if (cleaned) texts.add(cleaned);
      }
    }
  }
  return { slots, texts };
};
const _findMatchedMapKey = (map, hasMap, candidates) => {
  if (!hasMap) return '';
  const tried = new Set();
  const trimSet = new Set();
  for (const cand of candidates) {
    const raw = _txt(cand);
    const trimmed = raw.trim();
    if (raw && !tried.has(raw)) {
      tried.add(raw);
      if (Object.prototype.hasOwnProperty.call(map, raw)) return raw;
    }
    if (trimmed && !tried.has(trimmed)) {
      tried.add(trimmed);
      if (Object.prototype.hasOwnProperty.call(map, trimmed)) return trimmed;
    }
    if (trimmed) trimSet.add(trimmed);
  }
  for (const k of Object.keys(map)) {
    if (trimSet.has(_txt(k).trim())) return k;
  }
  return '';
};
const _parseSlotMap = (map, id, title, rawKey = '', extraKeys = []) => {
  const res = { slots: new Set(), texts: new Set() };
  const k1 = _txt(id).trim();
  const k2 = _txt(title).trim();
  const seen = new Set();
  const mergeKey = (k) => {
    if (!k || seen.has(k) || !Object.prototype.hasOwnProperty.call(map, k)) return;
    seen.add(k);
    const extra = _parseClaimed(map[k]);
    for (const s of extra.slots) res.slots.add(s);
    for (const t of extra.texts) res.texts.add(t);
  };
  const candidates = [k1, _txt(id), k2, _txt(rawKey)];
  const trimMatchSet = new Set();
  if (k1) trimMatchSet.add(k1);
  if (Array.isArray(extraKeys)) {
    for (const ek of extraKeys) {
      const rawEk = _txt(ek);
      const trimEk = rawEk.trim();
      if (rawEk) candidates.push(rawEk);
      if (trimEk) {
        candidates.push(trimEk);
        trimMatchSet.add(trimEk);
      }
    }
  }
  for (const k of candidates) mergeKey(k);
  if (trimMatchSet.size) {
    for (const k of Object.keys(map)) {
      if (trimMatchSet.has(_txt(k).trim())) mergeKey(k);
    }
  }
  return res;
};
const _makeRng = (seedStr) => {
  let h = 2166136261;
  for (let i = 0; i < seedStr.length; i += 1) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let state = (h >>> 0) || 1;
  return () => {
    state = (state + 0x6D2B79F5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
const _pickFrom = (pool, count, rng) => {
  const arr = pool.slice();
  const picked = [];
  const n = Math.min(count, arr.length);
  for (let i = 0; i < n; i += 1) {
    const j = i + Math.floor(rng() * (arr.length - i));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
    picked.push(arr[i]);
  }
  return picked;
};
const _rewardTierBounds = (total, category) => {
  if (total === 10) return { coreEnd: 3, midEnd: 7 };
  if (total === 6 || total === 5) return { coreEnd: 1, midEnd: 3 };
  if (total === 3) return { coreEnd: 1, midEnd: 2 };
  if (total === 2) return { coreEnd: 1, midEnd: 1 };
  if (total >= 4) {
    const coreEnd = Math.min(Math.max(1, Math.floor(total * 0.3)), total - 2);
    const baseCount = Math.min(Math.max(1, Math.round(total * 0.3)), total - coreEnd - 1);
    return { coreEnd, midEnd: total - baseCount };
  }
  return { coreEnd: 1, midEnd: 1 };
};
const _planAdvanceLoss = ({
  id,
  category = '',
  updatedDay,
  advanceReason,
  rewardItems,
  isRace = false,
  isAftershockStage1 = false,
  stagedLost = [],
  stagedFailClose = false,
  raceNewTick = true,
  beforeDeadline = false,
}) => {
  if (!advanceReason || !rewardItems.length) return null;
  const total = rewardItems.length;
  const claimedSet = new Set(rewardItems.filter((r) => r.claimed).map((r) => r.slot));
  const prevLost = rewardItems.filter((r) => r.lost).map((r) => r.slot);
  const claimedCount = claimedSet.size;
  if (isRace) {
    const cleanStagedLost = Array.from(
      new Set((Array.isArray(stagedLost) ? stagedLost : []).filter((s) => s >= 1 && s <= total && !claimedSet.has(s))),
    ).sort((a, b) => a - b);
    const effectiveLost = Array.from(new Set([...prevLost, ...cleanStagedLost])).sort((a, b) => a - b);
    const effectiveLostSet = new Set(effectiveLost);
    const effectiveOpen = rewardItems.filter((r) => !r.claimed && !effectiveLostSet.has(r.slot)).map((r) => r.slot);
    if (!raceNewTick) {
      const allowFlushFail = !!stagedFailClose && !isAftershockStage1 && claimedCount === 0;
      return {
        stage: allowFlushFail ? 4 : 1,
        stageLabel: allowFlushFail ? '彻底失败' : '竞速揭晓',
        newlyLost: [],
        stagedLost: cleanStagedLost,
        nextLost: effectiveLost,
        failClose: allowFlushFail,
        flushOnly: true,
        warningOnly: false,
      };
    }
    const { coreEnd, midEnd } = _rewardTierBounds(total, category);
    const openCore = effectiveOpen.filter((s) => s <= coreEnd);
    const openMid = effectiveOpen.filter((s) => s > coreEnd && s <= midEnd);
    const openBase = effectiveOpen.filter((s) => s > midEnd);
    const rng = _makeRng(`${id}|race|${effectiveLost.length}|${updatedDay}`);
    if (isAftershockStage1) {
      const maxLost = Math.max(1, Math.floor(total * 0.4));
      const nonCorePool = [...openMid, ...openBase];
      if (effectiveLost.length >= maxLost || nonCorePool.length === 0) {
        return {
          stage: 2,
          stageLabel: '竞速警示',
          newlyLost: [],
          stagedLost: cleanStagedLost,
          nextLost: effectiveLost,
          failClose: false,
          flushOnly: false,
          warningOnly: true,
        };
      }
      const picked = openMid.length ? _pickFrom(openMid, 1, rng) : _pickFrom(openBase, 1, rng);
      const nextLost = Array.from(new Set([...effectiveLost, ...picked])).sort((a, b) => a - b);
      return {
        stage: effectiveLost.length === 0 ? 1 : 2,
        stageLabel: effectiveLost.length === 0 ? '轻度竞速折损' : '中度竞速折损',
        newlyLost: picked,
        stagedLost: cleanStagedLost,
        nextLost,
        failClose: false,
        flushOnly: false,
        warningOnly: false,
      };
    }
    if (stagedFailClose || !effectiveOpen.length) {
      if (claimedCount > 0) return null;
      return effectiveLost.length > 0 || stagedFailClose
        ? {
          stage: 4,
          stageLabel: '彻底失败',
          newlyLost: [],
          stagedLost: cleanStagedLost,
          nextLost: effectiveLost,
          failClose: true,
          flushOnly: false,
          warningOnly: false,
        }
        : null;
    }
    if (effectiveOpen.length === 1) {
      const nextLost = Array.from(new Set([...effectiveLost, ...effectiveOpen])).sort((a, b) => a - b);
      if (claimedCount > 0) {
        return {
          stage: 3,
          stageLabel: '尾声折损',
          newlyLost: effectiveOpen.slice(),
          stagedLost: cleanStagedLost,
          nextLost,
          failClose: false,
          flushOnly: false,
          warningOnly: false,
        };
      }
      return {
        stage: 4,
        stageLabel: '彻底失败',
        newlyLost: effectiveOpen.slice(),
        stagedLost: cleanStagedLost,
        nextLost,
        failClose: true,
        flushOnly: false,
        warningOnly: false,
      };
    }
    let stage = 1;
    let stageLabel = '轻度竞速折损';
    let picked = [];
    if (effectiveLost.length === 0) {
      stage = 1;
      stageLabel = '轻度竞速折损';
      picked = openMid.length ? _pickFrom(openMid, 1, rng)
        : (openBase.length ? _pickFrom(openBase, 1, rng) : _pickFrom(openCore, 1, rng));
    } else if (effectiveLost.length === 1) {
      stage = 2;
      stageLabel = '中度竞速折损';
      picked = openMid.length ? _pickFrom(openMid, 1, rng)
        : (openBase.length ? _pickFrom(openBase, 1, rng) : _pickFrom(openCore, 1, rng));
    } else {
      stage = 3;
      stageLabel = '重度竞速折损';
      picked = openCore.length ? _pickFrom(openCore, 1, rng)
        : (openMid.length ? _pickFrom(openMid, 1, rng) : _pickFrom(openBase, 1, rng));
    }
    const newlyLost = Array.from(new Set(picked)).sort((a, b) => a - b);
    let failClose = false;
    if (newlyLost.length >= effectiveOpen.length) {
      if (claimedCount > 0) {
        stage = 3;
        stageLabel = '尾声折损';
        failClose = false;
      } else {
        stage = 4;
        stageLabel = '彻底失败';
        failClose = true;
      }
    }
    const nextLost = Array.from(new Set([...effectiveLost, ...newlyLost])).sort((a, b) => a - b);
    return {
      stage,
      stageLabel,
      newlyLost,
      stagedLost: cleanStagedLost,
      nextLost,
      failClose,
      flushOnly: false,
      warningOnly: false,
    };
  }
  const open = rewardItems.filter((r) => !r.claimed && !r.lost).map((r) => r.slot);
  const lostCount = prevLost.length;
  if (!open.length) {
    if (claimedCount > 0) return null;
    if (beforeDeadline) {
      return { stage: 3, stageLabel: '止损警示', newlyLost: [], nextLost: prevLost, failClose: false, warningOnly: true };
    }
    return lostCount > 0
      ? { stage: 4, stageLabel: '彻底失败', newlyLost: [], nextLost: prevLost, failClose: true, warningOnly: false }
      : null;
  }
  if (open.length === 1) {
    const nextLost = Array.from(new Set([...prevLost, ...open])).sort((a, b) => a - b);
    if (claimedCount > 0) {
      return { stage: 3, stageLabel: '尾声折损', newlyLost: open.slice(), nextLost, failClose: false, warningOnly: false };
    }
    if (beforeDeadline) {
      return { stage: 3, stageLabel: '止损警示', newlyLost: [], nextLost: prevLost, failClose: false, warningOnly: true };
    }
    return { stage: 4, stageLabel: '彻底失败', newlyLost: open.slice(), nextLost, failClose: true, warningOnly: false };
  }
  const { coreEnd, midEnd } = _rewardTierBounds(total, category);
  const openCore = open.filter((s) => s <= coreEnd);
  const openMid = open.filter((s) => s > coreEnd && s <= midEnd);
  const openBase = open.filter((s) => s > midEnd);
  const rng = _makeRng(`${id}|${lostCount}|${updatedDay}`);
  const picked = [];
  const pickLayer = (pool, count) => {
    if (count <= 0) return 0;
    const avail = pool.filter((s) => !picked.includes(s));
    const got = _pickFrom(avail, count, rng);
    picked.push(...got);
    return got.length;
  };
  let stage = 1;
  let stageLabel = '轻度演进';
  let failClose = false;
  let warningOnly = false;
  if (lostCount === 0) {
    stage = 1;
    stageLabel = '轻度演进';
    if (open.length === 2 || total <= 4) {
      if (pickLayer(openMid, 1) === 0 && pickLayer(openBase, 1) === 0) {
        pickLayer(openCore, 1);
      }
    } else {
      const target = 2;
      pickLayer(openMid, 1);
      pickLayer(openBase, 1);
      if (picked.length < target) pickLayer(openMid, target - picked.length);
      if (picked.length < target) pickLayer(openBase, target - picked.length);
      if (picked.length < target) pickLayer(openCore, target - picked.length);
    }
  } else if (lostCount <= 2) {
    stage = 2;
    stageLabel = '中度演进';
    const target = total <= 4 ? 1 : Math.min(2, open.length);
    const nonCoreCount = openMid.length + openBase.length;
    if (openCore.length > 1 || (openCore.length === 1 && nonCoreCount < target)) {
      pickLayer(openCore, 1);
    }
    pickLayer(openMid, 1);
    if (picked.length < target) pickLayer(openBase, target - picked.length);
    if (picked.length < target) pickLayer(openMid, target - picked.length);
    if (picked.length < target) pickLayer(openCore, target - picked.length);
  } else if (open.length <= 3 && openCore.length === 0) {
    if (claimedCount > 0) {
      stage = 3;
      stageLabel = '尾声折损';
      pickLayer(openMid, 1);
      if (picked.length === 0) pickLayer(openBase, 1);
    } else if (beforeDeadline) {
      stage = 3;
      stageLabel = '重度止损';
      const maxDrop = Math.max(1, open.length - 1);
      pickLayer(openMid, maxDrop);
      if (picked.length < maxDrop) pickLayer(openBase, maxDrop - picked.length);
    } else {
      stage = 4;
      stageLabel = '彻底失败';
      failClose = true;
      picked.push(...open);
    }
  } else {
    stage = 3;
    stageLabel = '重度止损';
    if (open.length > 3) {
      const keepCount = rng() < 0.5 ? 2 : 3;
      const dropTarget = Math.max(1, open.length - keepCount);
      pickLayer(openCore, dropTarget - picked.length);
      if (picked.length < dropTarget) pickLayer(openMid, dropTarget - picked.length);
      if (picked.length < dropTarget) pickLayer(openBase, dropTarget - picked.length);
    } else if (openMid.length + openBase.length > 0) {
      pickLayer(openCore, openCore.length);
    } else {
      pickLayer(openCore, Math.max(1, openCore.length - 1));
    }
  }
  let newlyLost = Array.from(new Set(picked)).sort((a, b) => a - b);
  if (newlyLost.length >= open.length) {
    if (claimedCount > 0) {
      stage = 3;
      stageLabel = '尾声折损';
      failClose = false;
    } else if (beforeDeadline) {
      if (newlyLost.length > 1) {
        newlyLost = newlyLost.slice(0, newlyLost.length - 1);
        stage = 3;
        stageLabel = '重度止损';
        failClose = false;
      } else {
        newlyLost = [];
        stage = 3;
        stageLabel = '止损警示';
        failClose = false;
        warningOnly = true;
      }
    } else {
      stage = 4;
      stageLabel = '彻底失败';
      failClose = true;
    }
  }
  const nextLost = Array.from(new Set([...prevLost, ...newlyLost])).sort((a, b) => a - b);
  return { stage, stageLabel, newlyLost, nextLost, failClose, warningOnly };
};
