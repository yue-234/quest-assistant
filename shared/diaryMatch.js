// 日记续写与回执关联的单一真源匹配规则（前后端与世界书共用）。

export const DIARY_CORE_STOP_RE = /(?:的|之|与|和|在|调查|追查|委托|任务|事件|案件|风波|危机|阴谋|传闻|后续|余震|异动|秘密|真相|暗账|试炼|护送|救援|清理|探索)/g;

// 列表按位自动生成的通用编号（如 q1/q2、loc_01、side_01、rcpt1、ev1、纯数字等）会在换榜后复用，严禁单独跨标题匹配日记。
export const GENERIC_QUEST_SLOT_ID_RE = /^(?:(?:q|rcpt|d|t|c|r|p|b|n|no|num|id|item|slot|task|quest|board|main|side|story|mission|diary|entry|loc|evt|ev)[_-]?\d+|(?:task|quest|board|main|side|story|loc|evt)[_-]?[a-z]?\d+|\d+|(?:任务|委托|编号)[_-]?\d+)$/i;

// 剧情篇章真实独立 ID（不含 arc_cur 占位符），用于防同主角跨季/跨篇日记互相串轨。
export const ARC_ID_RE = /^arc_[0-9a-f]{4,}$/i;

// 日记主篇未完结/进行中语义正则（世界书与前端共用单一真源）。
export const DIARY_ONGOING_RE = /(?:进行中|推进中|未完结|未完成|待续|连载中|起势|变局|开展中|探索中|追踪中)/;

export function isGenericQuestSlotId(rawId) {
  const s = String(rawId ?? '').trim();
  return !s || GENERIC_QUEST_SLOT_ID_RE.test(s);
}

/** 计算两条归一化任务标题去掉通用停用词后的最长共享核心片段长度（至少 3 字）。 */
export function diarySharedCoreScore(normA, normB) {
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

function extractCoreSegments(norm) {
  return norm.replace(DIARY_CORE_STOP_RE, '\0').split('\0').filter(Boolean);
}

/** 按停用词切段后匹配至少 2 组互不重叠 2 字核心片段（防跨停用词粘连，兼容「西坡铜阀·幕后黑手」）。 */
export function diarySplitCoreBonus(normA, normB) {
  if (!normA || !normB) return 0;
  const segsA = extractCoreSegments(normA).filter((s) => s.length >= 2);
  const segsB = extractCoreSegments(normB).filter((s) => s.length >= 2);
  const totalLenA = segsA.reduce((sum, s) => sum + s.length, 0);
  const totalLenB = segsB.reduce((sum, s) => sum + s.length, 0);
  if (totalLenA < 4 || totalLenB < 4) return 0;
  const usedB = segsB.map((s) => new Array(s.length));
  let hits = 0;
  for (let sIdx = 0; sIdx < segsA.length; sIdx += 1) {
    const seg = segsA[sIdx];
    let i = 0;
    while (i <= seg.length - 2) {
      const pair = seg.slice(i, i + 2);
      let foundSeg = -1;
      let foundAt = -1;
      for (let bIdx = 0; bIdx < segsB.length && foundSeg < 0; bIdx += 1) {
        const segB = segsB[bIdx];
        let searchFrom = 0;
        while (searchFrom <= segB.length - 2) {
          const idx = segB.indexOf(pair, searchFrom);
          if (idx < 0) break;
          if (!usedB[bIdx][idx] && !usedB[bIdx][idx + 1]) {
            foundSeg = bIdx;
            foundAt = idx;
            break;
          }
          searchFrom = idx + 1;
        }
      }
      if (foundSeg >= 0) {
        usedB[foundSeg][foundAt] = true;
        usedB[foundSeg][foundAt + 1] = true;
        hits += 1;
        i += 2;
      } else {
        i += 1;
      }
    }
  }
  return hits >= 2 ? hits * 2 : 0;
}

function hasDiaryTitleAffinity(normA, normB) {
  if (!normA || !normB) return false;
  if (normA.includes(normB) || normB.includes(normA)) {
    const shorter = normA.length <= normB.length ? normA : normB;
    if (shorter.replace(DIARY_CORE_STOP_RE, '').length >= 2) return true;
  }
  if (diarySharedCoreScore(normA, normB) > 0) return true;
  const segsA = extractCoreSegments(normA);
  const segsB = extractCoreSegments(normB);
  const joinedA = segsA.join('');
  const joinedB = segsB.join('');
  if (!joinedA || !joinedB) return false;
  for (let i = 0; i < segsA.length; i += 1) {
    const seg = segsA[i];
    for (let j = 0; j <= seg.length - 2; j += 1) {
      const pair = seg.slice(j, j + 2);
      if (segsB.some((sb) => sb.includes(pair))) return true;
    }
  }
  const setB = new Set(joinedB);
  const sharedChars = new Set();
  for (const ch of joinedA) {
    if (setB.has(ch)) sharedChars.add(ch);
  }
  return sharedChars.size >= 2;
}

/**
 * 匹配任务对应的既定日记条目：
 * 1) 精确标题 / 归一化标题命中（重名时优先同 questId）；
 * 2) 非通用自定义 questId 命中（若双方均有 >=3 字标题且非显式信任 ID，须通过标题最小关联校验）；
 * 3) 非纯停用词子串包含；
 * 4) 共享核心词评分命中（平分时优先同 questId）。
 */
export function matchDiaryEntry(entries, questId, title, opts) {
  if (!Array.isArray(entries) || !entries.length) return null;
  const cfg = opts && typeof opts === 'object' ? opts : {};
  const stripBackend = typeof cfg.stripBackendTags === 'function'
    ? cfg.stripBackendTags
    : (s) => String(s ?? '').trim();
  const stripTitle = typeof cfg.stripTaskTitle === 'function'
    ? cfg.stripTaskTitle
    : (s) => String(s ?? '').trim().toLowerCase();
  const trustCustomId = !!cfg.trustCustomId;
  const excludeRaw = new Set();
  const excludeNorms = new Set();
  if (cfg.excludeTitles) {
    const iter = cfg.excludeTitles instanceof Set
      ? cfg.excludeTitles
      : (Array.isArray(cfg.excludeTitles) ? cfg.excludeTitles : []);
    for (const ex of iter) {
      const rawEx = String(ex ?? '').trim();
      if (!rawEx) continue;
      excludeRaw.add(rawEx);
      const cleanEx = stripBackend(rawEx) || rawEx;
      excludeRaw.add(cleanEx);
      const normEx = stripTitle(cleanEx);
      if (normEx) excludeNorms.add(normEx);
    }
  }

  const qid = String(questId ?? '').trim();
  const qidIsArc = Boolean(qid && ARC_ID_RE.test(qid));
  const isPlaceholderArcId = /^arc_cur$/i.test(qid);
  const rawTitle = String(title ?? '').trim();
  const clean = stripBackend(rawTitle) || rawTitle;
  const norm = stripTitle(clean);

  const prepared = [];
  for (let i = 0; i < entries.length; i += 1) {
    const d = entries[i];
    if (!d || typeof d !== 'object' || Array.isArray(d)) continue;
    const dQuestId = String(d.questId ?? '').trim();
    if (qidIsArc && dQuestId && ARC_ID_RE.test(dQuestId) && dQuestId !== qid) continue;
    const dTitle = String(d.displayTitle || d.title || '').trim();
    const dRawTitle = String(d.title ?? '').trim();
    const dNorm = typeof d.norm === 'string' ? d.norm : stripTitle(dTitle);
    const dOutcome = String(d.outcome ?? '').trim();
    const dOngoing = typeof d.outcomeIsOngoing === 'boolean'
      ? d.outcomeIsOngoing
      : (!dOutcome || DIARY_ONGOING_RE.test(dOutcome));
    const dHasTerminal = Boolean(
      (dOutcome && !DIARY_ONGOING_RE.test(dOutcome))
      || (d.outcomeIsOngoing === false && d.hasOutcomeKey !== false),
    );
    const sameExactTitle = Boolean(
      (clean && (dTitle === clean || dRawTitle === clean))
      || (norm && dNorm && dNorm === norm),
    );
    const isExcluded = Boolean(
      (excludeRaw.size || excludeNorms.size)
      && (
        (dTitle && excludeRaw.has(dTitle))
        || (dRawTitle && excludeRaw.has(dRawTitle))
        || (dNorm && excludeNorms.has(dNorm))
      ),
    );
    const sameExplicitId = Boolean(
      qid
      && dQuestId
      && dQuestId === qid
      && !isGenericQuestSlotId(qid)
      && (!isPlaceholderArcId || (sameExactTitle && !(isExcluded && dHasTerminal))),
    );
    if (!sameExplicitId && isExcluded) {
      continue;
    }
    prepared.push({ entry: d, questId: dQuestId, title: dRawTitle, displayTitle: dTitle, norm: dNorm, ongoing: dOngoing });
  }
  if (!prepared.length) return null;

  const pickPreferredById = (list) => {
    if (list.length > 1 && qid) {
      const sameIds = list.filter((p) => p.questId && p.questId === qid);
      if (sameIds.length) {
        if (isPlaceholderArcId && sameIds.length > 1) {
          const ongoingHit = sameIds.find((p) => p.ongoing);
          return (ongoingHit || sameIds[sameIds.length - 1]).entry;
        }
        return sameIds[0].entry;
      }
    }
    return list[0].entry;
  };

  const pickBestByScorer = (scorer) => {
    let bestItem = null;
    let bestScore = 0;
    for (let i = 0; i < prepared.length; i += 1) {
      const p = prepared[i];
      const score = scorer(norm, p.norm);
      if (
        score > bestScore
        || (score > 0 && score === bestScore && qid && p.questId === qid && (!bestItem || bestItem.questId !== qid))
      ) {
        bestScore = score;
        bestItem = p;
      }
    }
    return bestItem ? bestItem.entry : null;
  };

  if (clean || norm) {
    const exactMatches = prepared.filter((p) => (
      (clean && (p.displayTitle === clean || p.title === clean))
      || (norm && p.norm && p.norm === norm)
    ));
    if (exactMatches.length) return pickPreferredById(exactMatches);
  }

  if (qid && !isGenericQuestSlotId(qid)) {
    const byId = prepared.find((p) => {
      if (!p.questId || p.questId !== qid) return false;
      if (trustCustomId || norm.length < 2 || p.norm.length < 2) return true;
      return hasDiaryTitleAffinity(norm, p.norm);
    });
    if (byId) return byId.entry;
  }

  if (norm.length >= 3) {
    const subMatches = prepared.filter((p) => {
      if (!p.norm || p.norm.length < 3) return false;
      if (!norm.includes(p.norm) && !p.norm.includes(norm)) return false;
      const shorter = norm.length <= p.norm.length ? norm : p.norm;
      return shorter.replace(DIARY_CORE_STOP_RE, '').length >= 2;
    });
    if (subMatches.length) {
      let maxSubLen = 0;
      for (let i = 0; i < subMatches.length; i += 1) {
        const matchLen = Math.min(norm.length, subMatches[i].norm.length);
        if (matchLen > maxSubLen) maxSubLen = matchLen;
      }
      return pickPreferredById(subMatches.filter((p) => Math.min(norm.length, p.norm.length) === maxSubLen));
    }

    return pickBestByScorer(diarySharedCoreScore) || pickBestByScorer(diarySplitCoreBonus);
  }

  return null;
}
