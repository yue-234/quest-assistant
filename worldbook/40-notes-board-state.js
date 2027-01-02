const _notesUnsafeKeys = new Set(['__proto__', 'constructor', 'prototype']);
const _hasNotesMap = _hasQb && !!_qb['笔记'] && typeof _qb['笔记'] === 'object' && !Array.isArray(_qb['笔记']);
const _notesMap = _hasNotesMap ? _qb['笔记'] : {};
const _qbExtNotesSet = new Set(
  Array.isArray(_qb['外部笔记'])
    ? _qb['外部笔记'].map((x) => _txt(x).trim()).filter((x) => x && !_notesUnsafeKeys.has(x))
    : (_txt(_qb['外部笔记']).trim() && !_notesUnsafeKeys.has(_txt(_qb['外部笔记']).trim())
      ? [_txt(_qb['外部笔记']).trim()]
      : []),
);
const _isExtNotesEnabled = (candidates = []) => {
  if (_qbExtNotesSet.size === 0) return false;
  for (const c of candidates) {
    const s = _txt(c).trim();
    if (s && _qbExtNotesSet.has(s)) return true;
  }
  return false;
};
const _noteStatusOrder = { 备忘: 0, 已核实: 1, 已准备: 2, 已推翻: 3 };
const _normalizeNoteStatus = (raw) => {
  const s = _txt(raw).trim().replace(/^[\[【(（]+|[\]】)）]+$/g, '').trim();
  if (Object.prototype.hasOwnProperty.call(_noteStatusOrder, s)) return s;
  if (/推翻|证伪|否认|说谎|不实|造假/.test(s)) return '已推翻';
  if (/^(?:未|待|尚未|暂未)/.test(s)) return '备忘';
  if (/已核实|证实|查实|确认/.test(s)) return '已核实';
  if (/已准备|备妥|就绪|备齐/.test(s)) return '已准备';
  return '备忘';
};
const _stableQuestNoteId = (rawId, title = '') => {
  const explicit = _txt(rawId).trim();
  if (explicit && !_notesUnsafeKeys.has(explicit)) return explicit;
  const seed = _stripTaskTitle(title) || _txt(title).trim();
  if (!seed) return '';
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return `q_${h.toString(36).padStart(6, '0').slice(0, 8)}`;
};
const _isRawNoteRec = (v) => {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false;
  return Boolean(
    _txt(v['内容'] ?? v.content).trim()
    || _txt(v['标签'] ?? v.tag).trim()
    || _txt(v['原说法'] ?? v['旧说法'] ?? v.oldClaim).trim()
    || _txt(v['推翻理由'] ?? v['理由'] ?? v.refuteReason).trim(),
  );
};
const _parseNotesBucketEjs = (rawBucket, presetArr = []) => {
  const rows = [];
  let maxN = 0;
  const pushRow = (key, val) => {
    if (!_isRawNoteRec(val)) return;
    const m = /^c(\d+)$/.exec(key);
    if (m) maxN = Math.max(maxN, Number(m[1]));
    const status = _normalizeNoteStatus(val['状态'] ?? val.status);
    let content = _txt(val['内容'] ?? val.content).replace(/[\r\n]+/g, ' ').trim();
    let tag = _txt(val['标签'] ?? val.tag).trim().replace(/^[\[【]+|[\]】]+$/g, '').trim();
    if (!tag && content) {
      const tm = content.match(/^【([^】]{1,12})】\s*([\s\S]*)$/);
      if (tm) {
        tag = tm[1].trim();
        content = tm[2].trim();
      }
    }
    const source = _txt(val['来源'] ?? val.source).replace(/[\r\n]+/g, ' ').trim();
    const oldClaim = _txt(val['原说法'] ?? val['旧说法'] ?? val.oldClaim).replace(/[\r\n]+/g, ' ').trim();
    const refuteReason = _txt(val['推翻理由'] ?? val['理由'] ?? val.refuteReason).replace(/[\r\n]+/g, ' ').trim();
    const body = content || (status === '已推翻' ? (oldClaim && refuteReason ? `${oldClaim} → ${refuteReason}` : (oldClaim || refuteReason)) : '');
    const used = val['用完'] === true || val.used === true;
    rows.push({
      key,
      source,
      tag: tag || source || key,
      status,
      body: body.length > 64 ? `${body.slice(0, 62)}…` : body,
      used,
      ord: rows.length,
    });
  };
  if (Array.isArray(rawBucket)) {
    rawBucket.forEach((v, i) => pushRow(`c${i + 1}`, v));
  } else if (rawBucket && typeof rawBucket === 'object') {
    if (_isRawNoteRec(rawBucket)) {
      pushRow('c1', rawBucket);
    } else {
      for (const [k, v] of Object.entries(rawBucket)) {
        if (!k || _notesUnsafeKeys.has(k)) continue;
        const km = /^c(\d+)$/.exec(k);
        if (km) maxN = Math.max(maxN, Number(km[1]));
        if (Array.isArray(v)) v.forEach((x, i) => pushRow(`${k}_${i + 1}`, x));
        else pushRow(k, v);
      }
    }
  }
  const existingTags = new Set(rows.map((r) => r.tag));
  if (Array.isArray(presetArr)) {
    presetArr.forEach((p, i) => {
      if (!_isRawNoteRec(p)) return;
      const pTag = _txt(p['标签'] ?? p.tag).trim().replace(/^[\[【]+|[\]】]+$/g, '').trim();
      if (pTag && existingTags.has(pTag)) return;
      pushRow(`p${i + 1}`, p);
    });
  }
  rows.sort((a, b) => {
    const oa = _noteStatusOrder[a.status] ?? 9;
    const ob = _noteStatusOrder[b.status] ?? 9;
    if (oa !== ob) return oa - ob;
    if (a.status === '已准备' && a.used !== b.used) return a.used ? 1 : -1;
    return a.ord - b.ord;
  });
  return {
    rows,
    nextKey: `c${maxN + 1}`,
    nextKeys: [`c${maxN + 1}`, `c${maxN + 2}`],
  };
};
const _findNotesBucket = (candidates = []) => {
  if (!_hasNotesMap) return null;
  const tried = new Set();
  for (const raw of candidates) {
    const s = _txt(raw);
    const t = s.trim();
    for (const c of [s, t]) {
      if (!c || _notesUnsafeKeys.has(c) || tried.has(c)) continue;
      tried.add(c);
      if (Object.prototype.hasOwnProperty.call(_notesMap, c) && _notesMap[c] && typeof _notesMap[c] === 'object') {
        return { key: c, bucket: _notesMap[c] };
      }
    }
  }
  return null;
};
const _fmtNoteLine = (n, brief = false) => {
  if (n.status === '已推翻') return `${n.key}｜已推翻｜【${n.tag}】`;
  if (n.status === '已准备' && n.used) return `${n.key}｜已准备(已用)｜【${n.tag}】`;
  const parts = [n.key];
  if (n.source) parts.push(n.source);
  if (n.status !== '备忘') parts.push(n.status);
  parts.push(brief === true ? `【${n.tag}】` : `【${n.tag}】${n.body}`);
  return parts.join('｜');
};
const _qbListIsArr = Array.isArray(_qb['列表']);
const _qbRawList = [];
if (_qbListIsArr) {
  for (let idx = 0; idx < _qb['列表'].length; idx += 1) {
    const entry = _qb['列表'][idx];
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    _qbRawList.push({ entry, rawKey: '', idx });
  }
} else {
  let idx = 0;
  for (const [k, v] of Object.entries(_obj(_qb['列表']))) {
    const curIdx = idx;
    idx += 1;
    if (!v || typeof v !== 'object' || Array.isArray(v)) continue;
    _qbRawList.push({ entry: v, rawKey: _txt(k), idx: curIdx });
  }
}
const _qbClosedTitles = [];
const _rankTierMap = { D: 1, C: 2, B: 3, A: 4, S: 5, '1阶': 1, '2阶': 2, '3阶': 3, '4阶': 4, '5阶': 5 };
const _qbItems = _qbRawList
  .map(({ entry, rawKey, idx }) => {
    const r = _obj(entry);
    const title = _txt(r['标题']).trim();
    if (!title) return null;
    const closedTag = _qbListIsArr ? `${title}(索引${idx})` : `${title}(键${rawKey})`;
    const formal = _matchFormalTask(title);
    if (formal && _isClosedTaskStatus(formal.status)) {
      _qbClosedTitles.push(closedTag);
      return null;
    }
    const rawIdField = _txt(r['id']).trim();
    const rawNumField = _txt(r['编号']).trim();
    const innerId = rawIdField || rawNumField;
    const id = _txt(rawKey).trim() || innerId || `q${idx + 1}`;
    const cat = _txt(r['类别']).includes('剧情')
      ? '剧情任务'
      : (_txt(r['类别']).includes('主线') ? '本地主线' : '支线任务');
    const rawRewards = _qa.parseQuestRewardField(r['预期收益']).rewards;
    const cleanTitle = _stripBackendTags(title);
    const mapAliases = [rawIdField, rawNumField, cleanTitle];
    const claimedInfo = _parseSlotMap(_claimedMap, id, title, rawKey, mapAliases);
    const lostInfo = _parseSlotMap(_lostMap, id, title, rawKey, mapAliases);
    const rewardItems = rawRewards.map((rw, rwIdx) => {
      const slot = rwIdx + 1;
      const cleanText = _cleanRw(rw) || rw;
      const cleanKey = cleanText.replace(/\s+/g, '');
      const claimed = _claimedMarkRe.test(rw)
        || claimedInfo.slots.has(slot)
        || claimedInfo.texts.has(cleanKey);
      const lost = !claimed && (
        _lostMarkRe.test(rw)
        || lostInfo.slots.has(slot)
        || lostInfo.texts.has(cleanKey)
      );
      return { slot, text: cleanText, claimed, lost };
    });
    const rewards = rewardItems.map((x) => x.text);
    const claimedCount = rewardItems.filter((x) => x.claimed).length;
    const lostCount = rewardItems.filter((x) => x.lost).length;
    const remainingSlots = rewardItems.filter((x) => !x.claimed && !x.lost).map((x) => x.slot);
    const accepted = !!formal;
    const normTitle = _stripTaskTitle(title);
    const everAccepted = _qbEverSet.has(id)
      || (!!rawIdField && _qbEverSet.has(rawIdField))
      || (!!rawNumField && _qbEverSet.has(rawNumField))
      || _qbEverSet.has(title)
      || (!!rawKey && _qbEverSet.has(rawKey))
      || (!!normTitle && _qbEverNormSet.has(normTitle));
    if (!accepted && (claimedCount > 0 || everAccepted || _wasInHistFormal(id, title))) {
      _qbClosedTitles.push(closedTag);
      return null;
    }
    const ownUpdatedDay = _normalizeDay(r['更新日']);
    const updatedDay = ownUpdatedDay || _boardUpdatedDay;
    const truth = _txt(r['真相'] || r['幕后真相']).trim();
    const isRace = /【\s*多方竞速\s*】/.test(`${truth} ${title}`);
    const isAftershockStage1 = (_hasAftershockTag(truth) || _hasAftershockTag(title) || _hasAftershockFuse(truth))
      && !_hasAftershockSecondTag(truth)
      && !_hasAftershockSecondTag(title);
    const raceStageInfo = accepted && isRace ? _findRaceStage(id, title, rawKey, [rawIdField, rawNumField]) : null;
    const stagedData = raceStageInfo ? raceStageInfo.data : null;
    const stagedKey = raceStageInfo ? raceStageInfo.key : '';
    const stagedLost = stagedData
      ? Array.from(_parseClaimed(stagedData['待失效']).slots).sort((a, b) => a - b)
      : [];
    const stagedRumorsRaw = stagedData ? stagedData['待揭晓风声'] : '';
    const stagedRumors = Array.isArray(stagedRumorsRaw)
      ? stagedRumorsRaw.map((x) => _txt(x).trim()).filter(Boolean)
      : (_txt(stagedRumorsRaw).trim() ? [_txt(stagedRumorsRaw).trim()] : []);
    const stagedFailClose = !!(stagedData && stagedData['待失败结案'] === true);
    const stagedLastDay = stagedData ? _txt(stagedData['最近演化日']).trim() : '';
    const hasStagedRace = !!(raceStageInfo && (stagedLost.length > 0 || stagedRumors.length > 0 || stagedFailClose));

    // 未接取任务状态冻结：全面取消跨区直接恶化，普通剧情与【多方竞速】均按真实未推进搁置天数与时限联动判定
    const _cleanDeadlineText = (rawVal) => {
      const cleaned = _txt(rawVal).replace(/[\u200b-\u200d\ufeff]/g, '').replace(/[\r\n]+/g, ' ').trim();
      return /^(?:无|不限|无期限|无限期|无时限|长期|长期有效|暂无|永久|常驻|待定|未定|视情况|无截止|不设限|none|n\/a|null|undefined|[-—–~～/\\·•]+)$/i.test(cleaned)
        ? ''
        : cleaned;
    };
    const deadlineRaw = _cleanDeadlineText(formal && formal.deadline) || _cleanDeadlineText(r['时限']);
    const deadlineOrd = _parseUntilOrd(deadlineRaw);
    const daysLeft = deadlineOrd !== null && _curDayOrd !== null ? (deadlineOrd - _curDayOrd) : null;
    const deadlinePassed = daysLeft !== null && daysLeft < 0;
    const beforeDeadline = daysLeft !== null && daysLeft >= 0;
    const curClaimedSig = Array.from(claimedInfo.slots).sort((a, b) => a - b).join(',')
      + '|' + Array.from(claimedInfo.texts).sort().join(',');
    const histActOrd = accepted && (cat === '剧情任务' || (isRace && cat === '本地主线'))
      ? _lastTaskActivityOrd(id, title, rawKey, mapAliases, formal.progress, curClaimedSig)
      : null;
    let idleDays = 0;
    let advanceReason = '';
    let raceNewTick = false;
    if (accepted && isRace && (cat === '剧情任务' || cat === '本地主线')) {
      const stagedOrd = _dayOrdinal(stagedLastDay);
      const ordCandidates = [
        _lastDayOrdInText(formal.progress),
        histActOrd,
        stagedOrd,
        _dayOrdinal(ownUpdatedDay),
      ].filter((x) => x !== null);
      const lastEvolveOrd = ordCandidates.length ? Math.max(...ordCandidates) : _dayOrdinal(_boardUpdatedDay);
      idleDays = _curDayOrd !== null && lastEvolveOrd !== null
        ? Math.max(0, _curDayOrd - lastEvolveOrd)
        : 0;
      const stagedSameDay = stagedOrd !== null && _curDayOrd !== null && stagedOrd >= _curDayOrd;
      const baseRaceDays = cat === '剧情任务' ? _storyRaceAdvanceDays : _raceAdvanceDays;
      const raceDueDays = daysLeft !== null && daysLeft > 10 ? baseRaceDays + 1 : baseRaceDays;
      raceNewTick = !stagedFailClose && !stagedSameDay && (idleDays >= raceDueDays || (deadlinePassed && idleDays >= 1));
      if (raceNewTick) {
        advanceReason = deadlinePassed && idleDays < raceDueDays ? '竞速已过时限' : `竞速搁置 ${idleDays} 天`;
      } else if (hasStagedRace && !_isIsolatedLoc) {
        advanceReason = '竞速待揭晓';
      }
    } else if (accepted && cat === '剧情任务') {
      const activeOrds = [
        _lastDayOrdInText(formal.progress),
        histActOrd,
      ].filter((x) => x !== null);
      const itemOrd = activeOrds.length ? Math.max(...activeOrds) : _dayOrdinal(updatedDay);
      idleDays = _curDayOrd !== null && itemOrd !== null
        ? Math.max(0, _curDayOrd - itemOrd)
        : 0;
      const storyDueDays = daysLeft !== null && daysLeft > 14 ? Math.max(_storyAdvanceDays, 10) : _storyAdvanceDays;
      if (idleDays >= storyDueDays) {
        advanceReason = `已搁置 ${idleDays} 天`;
      } else if (deadlinePassed && idleDays >= 1) {
        advanceReason = '已过时限';
      }
    }
    const advanceLoss = advanceReason
      ? _planAdvanceLoss({
        id,
        category: cat,
        updatedDay,
        advanceReason,
        rewardItems,
        isRace,
        isAftershockStage1,
        stagedLost,
        stagedFailClose,
        raceNewTick,
        beforeDeadline,
      })
      : null;
    if (rewardItems.length > 0 && advanceReason && !advanceLoss) {
      advanceReason = '';
    }
    const mentioned = !accepted && !!_lastMsgRaw && (
      _lastMsgRaw.includes(title) || (normTitle.length >= 2 && _lastMsgNorm.includes(normTitle))
    );
    const diaryMeta = (accepted || _hasAftershockSecondTag(truth) || _hasAftershockSecondTag(title))
      ? _findDiaryMeta(id, title)
      : null;
    const diaryIdx = diaryMeta ? diaryMeta.idx : -1;
    const claimedMapKey = _findMatchedMapKey(_claimedMap, _hasClaimed, [id, rawKey, rawIdField, rawNumField, title, cleanTitle]);
    const lostMapKey = _findMatchedMapKey(_lostMap, _hasLost, [id, rawKey, rawIdField, rawNumField, title, cleanTitle]);
    const explicitId = _txt(rawKey).trim() || innerId;
    const stableNoteId = _stableQuestNoteId(explicitId, title);
    const notesHit = _findNotesBucket([rawKey, _txt(rawKey).trim(), rawIdField, rawNumField, stableNoteId, title, cleanTitle]);
    const notesParsed = notesHit ? _parseNotesBucketEjs(notesHit.bucket) : { rows: [], nextKey: 'c1', nextKeys: ['c1', 'c2'] };
    const isEventChain = _hasEventChainTag(truth) || _hasEventChainTag(title) || _txt(r['来源']).trim() === '事件链';
    const effectiveAdvanceReason = isEventChain ? '' : advanceReason;
    const effectiveAdvanceLoss = isEventChain ? null : advanceLoss;
    const rawStage = _txt(r['阶段']).trim();
    const storyStage = rawStage ? _normStoryStage(rawStage) : '';
    const storyTone = _txt(r['定调']).replace(/[\r\n]+/g, ' ').trim();
    const storyObstacle = _txt(r['阻力']).replace(/[\r\n]+/g, ' ').trim();
    const rawStoryPeople = r['人物'];
    const storyPeople = Array.isArray(rawStoryPeople)
      ? rawStoryPeople.map((x) => _txt(x).replace(/[\r\n]+/g, ' ').trim()).filter(Boolean).join('｜')
      : _txt(rawStoryPeople).replace(/[\r\n]+/g, ' ').trim();
    const storyStatus = _qa.cleanStoryStatus(r['现状']);
    const rawStoryRecaps = r['纪要'];
    const hasStoryRecapsArr = Array.isArray(rawStoryRecaps);
    const storyRecaps = hasStoryRecapsArr
      ? rawStoryRecaps.map((x) => _txt(x).replace(/[\r\n]+/g, ' ').trim()).filter(Boolean).slice(-5)
      : (_txt(rawStoryRecaps).trim() ? [_txt(rawStoryRecaps).replace(/[\r\n]+/g, ' ').trim()] : []);
    const storyHasDynamic = Boolean(storyStage || storyStatus || storyPeople || storyRecaps.length || storyTone || storyObstacle);
    const isDynamicLocal = Boolean(cat === '本地主线' && !isEventChain && !truth && rewardItems.length === 0);
    const itemPath = _qbListIsArr
      ? `/事件/任务情报板/列表/${idx}`
      : `/事件/任务情报板/列表/${_escPtr(rawKey)}`;
    const plotTruth = _stripPlotTruth(truth);
    const microFromTruth = cat !== '支线任务' && !isEventChain ? _extractMicroTags(truth) : [];
    const microFromObstacle = (() => {
      if (cat === '支线任务' || isEventChain || !storyObstacle) return [];
      const out = [];
      const seen = new Set(microFromTruth.map((m) => m.tag));
      const direct = _resolveMicroTag(storyObstacle);
      const directDef = _microDefs.find((m) => m.tag === direct);
      if (directDef && !seen.has(directDef.tag)) {
        seen.add(directDef.tag);
        out.push(directDef);
      }
      for (const m of _microDefs) {
        if (!seen.has(m.tag) && storyObstacle.includes(m.tag)) {
          seen.add(m.tag);
          out.push(m);
        }
      }
      return out;
    })();
    const allMicroTags = [...microFromTruth, ...microFromObstacle];
    const itemSkeletons = (() => {
      if (cat === '支线任务' || isEventChain || !truth) return [];
      const out = [];
      const seen = new Set();
      for (const sk of _skeletonDefs) {
        if ((truth.includes(`【${sk.tag}】`) || title.includes(`【${sk.tag}】`)) && !seen.has(sk.tag)) {
          seen.add(sk.tag);
          out.push(sk);
        }
      }
      for (const [oldTag, newTag] of Object.entries(_oldSkeletonAliases)) {
        const skObj = _skeletonMap[newTag];
        if (skObj && (truth.includes(`【${oldTag}】`) || title.includes(`【${oldTag}】`)) && !seen.has(skObj.tag)) {
          seen.add(skObj.tag);
          out.push(skObj);
        }
      }
      return out;
    })();
    const rawRank = _txt(r['等级']).trim();
    const normRank = (!rawRank || /[~～\-—–/／至到]/.test(rawRank))
      ? ''
      : _qa.normalizeQuestRank(rawRank, { fallback: '', allowSpecial: true });
    const rankTier = _rankTierMap[normRank] || 0;
    return {
      id,
      rawKey,
      rawIdx: idx,
      itemPath,
      category: cat,
      rank: rawRank || 'C',
      rankTier,
      title,
      way: _txt(r['方式']).trim() || '委托',
      guide: _txt(r['引导'] || r['切入']).trim(),
      location: _txt(r['地点']).trim(),
      deadline: deadlineRaw,
      summary: _txt(r['摘要']).trim(),
      truth,
      plotTruth,
      storyStage,
      storyTone,
      storyObstacle,
      storyPeople,
      storyStatus,
      storyRecaps,
      hasStoryRecapsArr,
      storyHasDynamic,
      isDynamicLocal,
      skeletons: itemSkeletons,
      isEventChain,
      microTags: allMicroTags,
      fuseInfo: null,
      isRace: isEventChain ? false : isRace,
      isAftershockStage1: false,
      stagedKey,
      stagedLost,
      stagedRumors,
      stagedFailClose,
      hasStagedRace,
      diaryMeta,
      diaryIdx,
      progress: accepted ? (formal.progress || _txt(r['进展'] || r['动态'] || r['最新进展']).trim()) : '',
      updatedDay,
      accepted,
      mentioned,
      formalTaskName: formal ? formal.key : '',
      idleDays,
      deadlinePassed,
      advanceReason: effectiveAdvanceReason,
      advanceLoss: effectiveAdvanceLoss,
      rewards,
      rewardItems,
      lostCount,
      remainingSlots,
      claimedMapKey,
      lostMapKey,
      hasClaimedKey: !!claimedMapKey,
      hasLostKey: !!lostMapKey,
      notesKey: notesHit ? notesHit.key : stableNoteId,
      hasNotesBucket: !!notesHit,
      notesRows: notesParsed.rows,
      nextNoteKey: notesParsed.nextKey,
      nextNoteKeys: notesParsed.nextKeys,
      intent: _qbIntentSet.has(id)
        || (!!rawIdField && _qbIntentSet.has(rawIdField))
        || (!!rawNumField && _qbIntentSet.has(rawNumField))
        || _qbIntentSet.has(title)
        || (!!rawKey && _qbIntentSet.has(rawKey)),
    };
  })
  .filter(Boolean);

const _qbRescan = _obj(_qb['待重扫']);
const _genType = typeof generateType === 'string' ? generateType : '';
const _skipRescanGenTypes = ['swipe', 'continue', 'append', 'appendFinal'];
const _isSkipRescanGen = _skipRescanGenTypes.includes(_genType);
const _isRerollGen = _genType === 'swipe' || _genType === 'regenerate';
const _qbRescanWindowCtx = {
  chat: _chatList,
  chatCount: _shortMsgCount,
  progressCount: _msgCount,
  floor: _lastId >= 0 ? _lastId : null,
  lastIsAssistant: _lastNonSysIsAssistant,
};
const _qbRescanRerollRetry = Boolean(
  _isRerollGen && Object.keys(_qbRescan).length && _qa.isRescanRerollRetry(_qbRescan, _qbRescanWindowCtx),
);
const _qbRescanDue = Boolean(
  Object.keys(_qbRescan).length
  && ((!_isSkipRescanGen && _qa.rescanFresh(_qbRescan, _qbRescanWindowCtx)) || _qbRescanRerollRetry),
);
const _qbRescanHasBounds = !!(
  (_txt(_qbRescan['消息数']).trim() && Number.isFinite(Number(_txt(_qbRescan['消息数']).trim())))
  || (_txt(_qbRescan['进度']).trim() && Number.isFinite(Number(_txt(_qbRescan['进度']).trim())))
  || (_txt(_qbRescan['楼层']).trim() && Number.isFinite(Number(_txt(_qbRescan['楼层']).trim())) && _lastId >= 0)
);
const _rawFocusFloorStr = _rawFocusObj ? _txt(_rawFocusObj['楼层'] ?? _rawFocusObj.floor).trim() : '';
const _rawFocusFloor = _rawFocusFloorStr !== '' && Number.isFinite(Number(_rawFocusFloorStr))
  ? Math.floor(Number(_rawFocusFloorStr))
  : null;
const _rawFocusProgStr = _rawFocusObj ? _txt(_rawFocusObj['进度'] ?? _rawFocusObj.progress).trim() : '';
const _rawFocusProg = _rawFocusProgStr !== '' && Number.isFinite(Number(_rawFocusProgStr))
  ? Math.floor(Number(_rawFocusProgStr))
  : null;
const _qbFocusHasCountOrProg = _rawFocusCount !== null || _rawFocusProg !== null;
const _focusBoundObj = _qbFocusHasCountOrProg
  ? { 消息数: _rawFocusCountStr, 进度: _rawFocusProgStr }
  : (_rawFocusFloor !== null && _lastId >= 0 ? { 楼层: _rawFocusFloorStr } : null);
const _qbFocusRerollKeep = Boolean(
  _isRerollGen && _focusBoundObj && _qa.isRescanRerollRetry(_focusBoundObj, _qbRescanWindowCtx),
);
const _qbFocusExpired = _rawFocusMode === 'once' && (
  _focusBoundObj
    ? (!_qa.rescanFresh(_focusBoundObj, _qbRescanWindowCtx) && !_qbFocusRerollKeep)
    : (_qbRescanHasBounds && !_qbRescanDue)
);
const _qbFocus = _qbFocusExpired ? '' : _qbFocusRawText;
const _consumeEmptyOnceFocusInGen = !!(
  _emitUpdate
  && _hasQb
  && _qbFocus
  && _rawFocusMode === 'once'
  && _rawFocusCount === null
  && _rawFocusProg === null
  && _rawFocusFloor === null
  && !_qbRescanHasBounds
);
const _qbBaseKeys = ['区域键', '区域', '更新日', '列表'];
const _qbExistKeys = _hasQb ? _qbBaseKeys.filter((k) => Object.prototype.hasOwnProperty.call(_qb, k)) : [];
const _qbMissKeys = _hasQb ? _qbBaseKeys.filter((k) => !Object.prototype.hasOwnProperty.call(_qb, k)) : _qbBaseKeys;
const _qbSkipLowSide = _playerLifeTier >= 4;
const _qbOpenCount = _qbItems.filter((it) => !it.accepted).length;
const _qbFreeOpenCount = _qbItems.filter((it) => !it.accepted && !it.intent && !it.isEventChain && it.category !== '剧情任务' && (!_qbSkipLowSide || it.category !== '支线任务')).length;
const _isHighTierLowRiskLocal = (it) => Boolean(
  _qbSkipLowSide
  && it
  && it.isDynamicLocal
  && !it.isEventChain
  && it.category !== '支线任务'
  && it.rankTier >= 1
  && it.rankTier <= 4
  && it.rankTier <= _playerLifeTier - 2,
);
const _unsafeHookKeys = new Set(['__proto__', 'constructor', 'prototype']);
const _parseHooksObj = (raw) => {
  if (!raw) return null;
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) ? parsed : null;
    } catch { return null; }
  }
  return (typeof raw === 'object' && !Array.isArray(raw)) ? raw : null;
};
const _rawEventHooks = (() => {
  try {
    if (typeof getvar === 'function') {
      const v = _parseHooksObj(getvar('qa_event_hooks', { noCache: true, scope: 'local' }));
      if (v) return v;
    }
  } catch { /* 忽略宿主差异 */ }
  try {
    if (typeof getLocalVar === 'function') {
      const v = _parseHooksObj(getLocalVar('qa_event_hooks'));
      if (v) return v;
    }
  } catch { /* 忽略 */ }
  if (_hasQb) {
    const v = _parseHooksObj(_qb['事件链配置']);
    if (v) return v;
  }
  return {};
})();
const _microMap = Object.assign(Object.create(null), Object.fromEntries(_microDefs.map((m) => [m.tag, m])));
const _activeEventHooks = (() => {
  const out = [];
  const seenIds = new Set();
  for (const [rawId, rawCfg] of Object.entries(_rawEventHooks)) {
    if (out.length >= 8) break;
    const id = _txt(rawId).trim();
    if (!id || _unsafeHookKeys.has(id) || seenIds.has(id)) continue;
    if (!rawCfg || typeof rawCfg !== 'object' || Array.isArray(rawCfg)) continue;
    if (rawCfg.active !== true) continue;
    const rawTitleClean = _txt(rawCfg.title).replace(/[\r\n]+/g, ' ').trim().slice(0, 60).trim();
    const title = _stripBackendTags(rawTitleClean) || rawTitleClean;
    if (!title) continue;
    seenIds.add(id);
    const stage = _txt(rawCfg.stage).replace(/[\r\n]+/g, ' ').trim().slice(0, 40).trim();
    const rng = _makeRng(`hook|${id}|${stage || title}`);
    let skeleton = null;
    const rawSk = _txt(rawCfg.skeleton).trim();
    if (rawSk) {
      if (rawSk.toLowerCase() === 'random') {
        skeleton = _pickFrom(_skeletonDefs, 1, rng)[0] || null;
      } else {
        skeleton = _skeletonMap[_resolveSkeletonTag(rawSk)] || null;
      }
    }
    let micros = [];
    const rawMicros = rawCfg.micros;
    if (typeof rawMicros === 'string') {
      const rm = rawMicros.trim().toLowerCase().match(/^random(?::([12]))?$/);
      if (rm) {
        const cnt = rm[1] ? Number(rm[1]) : 1;
        const legal = _microDefs.filter((m) => !skeleton || !skeleton.incompatMicros.includes(m.tag));
        const first = _pickFrom(legal, 1, rng)[0];
        if (first) {
          micros.push(first);
          if (cnt >= 2) {
            const legal2 = legal.filter((m) => m.tag !== first.tag && !first.mutex.includes(m.tag) && !m.mutex.includes(first.tag));
            const second = _pickFrom(legal2, 1, rng)[0];
            if (second) micros.push(second);
          }
        }
      }
    } else if (Array.isArray(rawMicros)) {
      const seen = new Set();
      for (const item of rawMicros) {
        if (micros.length >= 2) break;
        const cleanM = _resolveMicroTag(item);
        const def = _microMap[cleanM];
        if (!def || seen.has(def.tag)) continue;
        if (skeleton && skeleton.incompatMicros.includes(def.tag)) continue;
        if (micros.some((prev) => prev.mutex.includes(def.tag) || def.mutex.includes(prev.tag))) continue;
        seen.add(def.tag);
        micros.push(def);
      }
    }
    let deadline = null;
    if (rawCfg.deadline && typeof rawCfg.deadline === 'object' && !Array.isArray(rawCfg.deadline) && rawCfg.deadline.enabled === true) {
      const rawDays = Array.isArray(rawCfg.deadline.days) ? rawCfg.deadline.days : [];
      const days = Array.from(new Set(
        rawDays
          .filter((d) => typeof d !== 'boolean')
          .map((d) => Math.floor(Number(d)))
          .filter((d) => Number.isFinite(d) && d > 0 && d <= 36500)
      )).sort((a, b) => a - b).slice(0, 6);
      if (days.length > 0) {
        const startDay = _normalizeDay(rawCfg.deadline.startDay);
        const lastActiveDay = _normalizeDay(rawCfg.deadline.lastActiveDay);
        const startOrd = _dayOrdinal(startDay);
        const activeOrd = _dayOrdinal(lastActiveDay);
        const refOrd = (startOrd !== null && activeOrd !== null)
          ? Math.max(startOrd, activeOrd)
          : (activeOrd !== null ? activeOrd : startOrd);
        const curOrd = _dayOrdinal(_day);
        const elapsed = (refOrd !== null && curOrd !== null && curOrd >= refOrd) ? (curOrd - refOrd) : null;
        let dueStep = 0;
        let dueDay = 0;
        if (elapsed !== null) {
          for (let i = 0; i < days.length; i += 1) {
            if (elapsed >= days[i]) {
              dueStep = i + 1;
              dueDay = days[i];
            }
          }
        }
        const stageNotes = Array.isArray(rawCfg.deadline.stageNotes)
          ? rawCfg.deadline.stageNotes.map((s) => _txt(s).replace(/[\r\n]+/g, ' ').trim().slice(0, 80))
          : [];
        deadline = {
          days,
          elapsed,
          dueStep,
          dueDay,
          totalSteps: days.length,
          allowFail: rawCfg.deadline.allowFail === true,
          note: dueStep > 0 ? (stageNotes[dueStep - 1] || '') : '',
        };
      }
    }
    const diaryRaw = _txt(rawCfg.diary).trim().toLowerCase();
    const diary = (diaryRaw === 'force' || diaryRaw === 'off') ? diaryRaw : 'auto';
    const afRaw = _txt(rawCfg.aftermath).trim().toLowerCase();
    const aftermath = (afRaw === 'region' || afRaw === 'world' || afRaw === 'off') ? afRaw : 'auto';
    let notes = null;
    const hookExplicitNotes = rawCfg.notes === true
      || (rawCfg.notes && typeof rawCfg.notes === 'object' && !Array.isArray(rawCfg.notes) && rawCfg.notes.enabled === true);
    const hookOptInNotes = !hookExplicitNotes && _isExtNotesEnabled([id, title, _stableQuestNoteId('', title)]);
    if (hookExplicitNotes || hookOptInNotes) {
      const presetArr = (hookExplicitNotes && rawCfg.notes && typeof rawCfg.notes === 'object' && Array.isArray(rawCfg.notes.preset))
        ? rawCfg.notes.preset.filter(_isRawNoteRec).slice(0, 8)
        : [];
      const hHit = _findNotesBucket([id, title, _stableQuestNoteId('', title)]);
      const hParsed = _parseNotesBucketEjs(hHit ? hHit.bucket : null, presetArr);
      notes = {
        enabled: true,
        optIn: hookOptInNotes,
        notesKey: hHit ? hHit.key : id,
        hasBucket: !!hHit,
        rows: hParsed.rows,
        nextKey: hParsed.nextKey,
        nextKeys: hParsed.nextKeys,
      };
    }
    out.push({
      id,
      title,
      stage,
      skeleton,
      micros,
      deadline,
      diary,
      aftermath,
      notes,
      yieldMainBoard: rawCfg.yieldMainBoard === true,
      quietZone: rawCfg.quietZone === true,
    });
  }
  return out;
})();
const _hookYieldActive = _activeEventHooks.some((h) => h.yieldMainBoard);
const _hookQuietZone = _activeEventHooks.some((h) => h.quietZone);
const _effectiveQuietSpace = _isQuietSpace || _hookQuietZone;
const _effectiveWildRegion = _isWildRegion && !_hookQuietZone;
const _eventYieldActive = _mainEventActive || _hookYieldActive;
const _hookForceDiary = _activeEventHooks.filter((h) => h.diary === 'force');
const _hookOffDiary = _activeEventHooks.filter((h) => h.diary === 'off');
const _storyDue = _eventYieldActive ? [] : _qbItems.filter((it) => !!it.advanceReason && !it.isEventChain);
const _raceDue = _storyDue.filter((it) => it.isRace);
const _nonRaceDue = _storyDue.filter((it) => !it.isRace);
const _hasRaceDue = _raceDue.length > 0;
const _hasNonRaceDue = _nonRaceDue.length > 0;
const _qbPauseAutoGen = _isIsolatedLoc || _effectiveWildRegion || _effectiveQuietSpace || _noLocation;
const _qbRescanIsWildExplore = _qbRescan['野外免费探索'] === true || _qbRescan['免费探索'] === true;
const _qbDropStaleWildExplore = _qbRescanDue && _qbRescanIsWildExplore && !_effectiveWildRegion;
const _qbDeferQuietRescan = _qbRescanDue && (_effectiveQuietSpace || _noLocation) && !_qbDropStaleWildExplore;
const _qbDropStaleRescan = _qbDropStaleWildExplore;
const _qbEffectiveRescanDue = _qbRescanDue && !_qbDropStaleRescan && !_qbDeferQuietRescan;
const _preservedKeyList = ['意向', '忽略', '已兑现', '已失效', '曾接取', '上次重扫日', '余波', '区域访问日', '关注方向', '行动立场', '生成偏好', '导演状态', '竞速暂存', '待阅回执', '任务日记', '见闻', '笔记', '外部笔记', '羁绊', '剧情', '事件链配置', '正文线索高亮', '奖励尺度'];
const _preservedSkipSet = new Set([
  ..._qbBaseKeys,
  ...((_qbEffectiveRescanDue || _qbDropStaleRescan) ? ['待重扫'] : []),
  ...(_consumeEmptyOnceFocusInGen ? ['关注方向'] : []),
]);
const _existingPreservedKeys = _hasQb
  ? [
      ..._preservedKeyList.filter((k) => !_preservedSkipSet.has(k) && Object.prototype.hasOwnProperty.call(_qb, k)),
      ...Object.keys(_qb).filter((k) => !_preservedSkipSet.has(k) && !_unsafeHookKeys.has(k) && !_preservedKeyList.includes(k)),
    ]
  : [];
const _preservedKeysText = _existingPreservedKeys.length
  ? `已有控制键${_existingPreservedKeys.map((k) => `「${k}」`).join('')}未涉及本轮定向更新时保持原样（禁止覆写或误删），其余未触发控制键不预先创建空字段`
  : '未触发的控制键不预先创建空字段';
const _hasActiveBondInBoard = (() => {
  if (!_hasQb || !_qb['羁绊'] || typeof _qb['羁绊'] !== 'object' || Array.isArray(_qb['羁绊'])) return false;
  const bd = _qb['羁绊'];
  const act = bd['进行中'];
  if (!act || typeof act !== 'object' || Array.isArray(act)) return false;
  const ch = _txt(act['角色']).trim();
  if (!ch) return false;
  const rawTier = act['档位'];
  const tier = (rawTier === 100 || rawTier === '100' || /100|终章|归宿/.test(_txt(rawTier)))
    ? 100
    : ((rawTier === 50 || rawTier === '50' || /50|破冰|溯心/.test(_txt(rawTier))) ? 50 : 0);
  if (!tier) return false;
  if (Array.isArray(bd['已关闭']) && bd['已关闭'].some((x) => _txt(x).trim() === ch)) return false;
  if (Array.isArray(bd['已退场']) && bd['已退场'].some((x) => _txt(x).trim() === ch)) return false;
  if (tier === 100 && Array.isArray(bd['结案100']) && bd['结案100'].some((x) => _txt(x).trim() === ch)) return false;
  return true;
})();
// 解析外部 qa_event_hooks 中的 bond 接管与显式完结解锁配置（供 40- refill 门控与 45- 羁绊状态共用）
const _bondHookTakeover = Object.create(null);
const _bondHookDoneUnlock50Set = new Set();
for (const [rawId, rawCfg] of Object.entries(_rawEventHooks)) {
  const hid = _txt(rawId).trim();
  if (!hid || _unsafeHookKeys.has(hid)) continue;
  if (!rawCfg || typeof rawCfg !== 'object' || Array.isArray(rawCfg)) continue;
  const bd = rawCfg.bond;
  if (!bd || typeof bd !== 'object' || Array.isArray(bd)) continue;
  const ch = _txt(bd.character ?? bd['角色']).trim();
  if (!ch || _unsafeHookKeys.has(ch)) continue;
  if (rawCfg.active !== true) {
    if (bd.unlock50OnDone === true && (bd.done === true || rawCfg.done === true)) {
      _bondHookDoneUnlock50Set.add(ch);
    }
    continue;
  }
  const rawT = _txt(bd.tier ?? bd['档位']).trim().toLowerCase();
  const tier = (rawT === 'all' || rawT === 'both' || rawT === '全部')
    ? 'all'
    : ((rawT === '100' || bd.tier === 100) ? 100 : ((rawT === '50' || bd.tier === 50) ? 50 : ''));
  if (!tier) continue;
  if (!_bondHookTakeover[ch]) _bondHookTakeover[ch] = [];
  _bondHookTakeover[ch].push({ tier, title: _txt(rawCfg.title).trim() || hid });
}
const _isBondHookTaken = (charName, tier) => {
  const arr = _bondHookTakeover[charName];
  if (!Array.isArray(arr) || !arr.length) return false;
  return arr.some((x) => x.tier === 'all' || x.tier === tier);
};
const _hasPendingBondInBoard = (() => {
  if (!_hasQb || !_qb['羁绊'] || typeof _qb['羁绊'] !== 'object' || Array.isArray(_qb['羁绊'])) return false;
  const bd = _qb['羁绊'];
  const pend = bd['待开启'];
  if (!pend || typeof pend !== 'object' || Array.isArray(pend)) return false;
  const ch = _txt(pend['角色']).trim();
  if (!ch) return false;
  const rawTier = pend['档位'];
  const tier = (rawTier === 100 || rawTier === '100' || /100|终章|归宿/.test(_txt(rawTier)))
    ? 100
    : ((rawTier === 50 || rawTier === '50' || /50|破冰|溯心/.test(_txt(rawTier))) ? 50 : 0);
  if (!tier) return false;
  if (Array.isArray(bd['已关闭']) && bd['已关闭'].some((x) => _txt(x).trim() === ch)) return false;
  if (Array.isArray(bd['已退场']) && bd['已退场'].some((x) => _txt(x).trim() === ch)) return false;
  if (tier === 100 && Array.isArray(bd['结案100']) && bd['结案100'].some((x) => _txt(x).trim() === ch)) return false;
  if (_isBondHookTaken(ch, tier)) return false;
  const msgRaw = _txt(pend['消息数']).trim();
  if (msgRaw !== '' && Number.isFinite(Number(msgRaw)) && _msgCount > Number(msgRaw) + 2) return false;
  return true;
})();
const _qbPauseRefill = _interludeActive || _eventYieldActive || _hasActiveBondInBoard || _hasPendingBondInBoard || _storyArcClimax;
const _qbMode = _qbEffectiveRescanDue
  ? 'rescan'
  : (!_qbPauseAutoGen && _qbOpenCount === 0 && _qbItems.length === 0
    ? 'init'
    : (!_qbPauseAutoGen && _qbRegionChanged
      ? 'relocate'
      : (!_qbPauseAutoGen && (_qbSkipLowSide ? _qbFreeOpenCount < 1 : _qbOpenCount < 3) && !_qbPauseRefill
        ? 'refill'
        : (_storyDue.length > 0 ? 'advance' : 'maintain'))));
const _qbWildRescan = _qbMode === 'rescan' && _effectiveWildRegion;
const _qbFreeRewardMode = _qbWildRescan || _qbOpportunityMode;
const _qbWildFrozen = _effectiveWildRegion && _qbRegionChanged && _hasQb && !!(_qbRegionKey || _qbRegionName) && _qbMode !== 'rescan';
const _qbQuietFrozen = _effectiveQuietSpace && _hasQb && !!(_qbRegionKey || _qbRegionName);
const _qbWildBoardUnmuted = _effectiveWildRegion && !_qbRegionChanged && _hasQb && !!(_qbRegionKey || _qbRegionName);

const _qbNeedGen = _qbMode === 'init' || _qbMode === 'relocate' || _qbMode === 'refill' || _qbMode === 'rescan';
const _qbNeedAdv = _storyDue.length > 0;
const _qbTouchBoard = _qbNeedGen;
const _revisitDue = _qbMode === 'relocate'
  && _localAftermathShown.length > 0
  && _awayDays !== null
  && _awayDays >= _regionRevisitDays;
const _visitPatchHint = (() => {
  if (!_day || !_hasQb) return '';
  const needVisitPatch = _qbMode === 'init'
    || _qbMode === 'relocate'
    || (_qbTouchBoard && _qbExistKeys.length === 0)
    || (_qbMode === 'rescan' && (!_hasVisitMap || _localAftermathShown.length === 0));
  if (!needVisitPatch) return '';
  let oldVisitKeyMatched = '';
  let oldVisitKey = '';
  if (_qbMode === 'relocate' && (_qbRegionName || _qbRegionKey) && !_sameRegion(_region, _qbRegionKey, _qbRegionName)) {
    const oldRegion = _resolveRegionText(_qbRegionName || _qbRegionKey);
    for (const k of Object.keys(_visitMap)) {
      const kk = _txt(k).trim();
      if (!kk) continue;
      if (_sameRegion(oldRegion, kk, kk)) {
        oldVisitKeyMatched = kk;
        break;
      }
    }
    const candidate = oldVisitKeyMatched || _qbRegionName || _qbRegionKey;
    if (candidate && candidate !== _visitRegionKey) {
      oldVisitKey = candidate;
    }
  }
  if (!_hasVisitMap) {
    const entries = oldVisitKey
      ? `${JSON.stringify(oldVisitKey)}: ${JSON.stringify(_day)}, ${JSON.stringify(_visitRegionKey)}: ${JSON.stringify(_day)}`
      : `${JSON.stringify(_visitRegionKey)}: ${JSON.stringify(_day)}`;
    return `\`{ "op": "insert", "path": "/事件/任务情报板/区域访问日", "value": { ${entries} } }\``;
  }
  const curOp = _lastVisitKey ? 'replace' : 'insert';
  const curPatch = `\`{ "op": "${curOp}", "path": ${JSON.stringify(`/事件/任务情报板/区域访问日/${_escPtr(_visitRegionKey)}`)}, "value": ${JSON.stringify(_day)} }\``;
  if (oldVisitKey) {
    const oldOp = oldVisitKeyMatched ? 'replace' : 'insert';
    const oldPatch = `\`{ "op": "${oldOp}", "path": ${JSON.stringify(`/事件/任务情报板/区域访问日/${_escPtr(oldVisitKey)}`)}, "value": ${JSON.stringify(_day)} }\``;
    return `${oldPatch} 与 ${curPatch}`;
  }
  return curPatch;
})();
const _keepStoryOnReset = _qbMode === 'relocate';
const _keepInReset = (it) => it.accepted || it.intent || (_keepStoryOnReset && it.category === '剧情任务');
const _qbNeedResetList = _qbMode === 'relocate' || _qbMode === 'rescan';
const _qbShownItems = _qbNeedResetList
  ? _qbItems.filter(_keepInReset)
  : (_qbNeedGen
    ? _qbItems
    : _qbItems.filter((it) => it.accepted || it.intent || it.mentioned));
const _qbHasTracked = _qbItems.some((it) => it.intent || it.accepted);
const _qbHasTrackedRewardSlots = _qbItems.some((it) => !it.isEventChain && (it.intent || it.accepted) && it.rewardItems.length > 0);
const _qbHasActiveRewardSlots = _qbItems.some(
  (it) => !it.isEventChain && (it.accepted || it.intent || ((!_qbNeedResetList || (_keepStoryOnReset && it.category === '剧情任务')) && it.mentioned)) && it.rewardItems.length > 0,
);
const _qbHasActiveFreeReward = _qbItems.some(
  (it) => !it.isEventChain && (it.accepted || it.intent || ((!_qbNeedResetList || (_keepStoryOnReset && it.category === '剧情任务')) && it.mentioned)) && it.rewardItems.length === 0,
);
const _qbHasActiveStoryLocalRewardSlots = _qbItems.some(
  (it) => !it.isEventChain && it.category !== '支线任务' && (it.accepted || it.intent || ((!_qbNeedResetList || (_keepStoryOnReset && it.category === '剧情任务')) && it.mentioned)) && it.rewardItems.length > 0,
);
const _qbMatchedFormalKeys = new Set(_qbItems.filter((it) => it.accepted).map((it) => it.formalTaskName));
const _mainEventNormTitle = _mainEventTitle ? _stripTaskTitle(_mainEventTitle) : '';
const _isMainEventFormalTask = (t) => {
  if (!_mainEventActive || !_mainEventTitle) return false;
  if (t.key === _mainEventTitle) return true;
  const nt = _stripTaskTitle(t.key);
  return !!(_mainEventNormTitle && nt && nt === _mainEventNormTitle);
};
const _qbHasFormalOnlyActive = _formalTasks.some(
  (t) => (!t.status || !_isClosedTaskStatus(t.status)) && !_qbMatchedFormalKeys.has(t.key) && !_isMainEventFormalTask(t) && !_isStoryArcTitle(t.key)
);
const _qbOptInNoteTargets = (() => {
  if (_qbExtNotesSet.size === 0) return [];
  const out = [];
  const seen = new Set();
  for (const t of _formalTasks) {
    if (!t || !t.key || (t.status && _isClosedTaskStatus(t.status))) continue;
    if (_qbMatchedFormalKeys.has(t.key) || _isMainEventFormalTask(t) || _isStoryArcTitle(t.key)) continue;
    const cleanT = _stripBackendTags(t.key) || t.key;
    const stableId = _stableQuestNoteId('', t.key);
    if (!stableId || !_isExtNotesEnabled([stableId, t.key, cleanT])) continue;
    if (seen.has(stableId)) continue;
    seen.add(stableId);
    const fHit = _findNotesBucket([stableId, t.key, cleanT]);
    const fParsed = _parseNotesBucketEjs(fHit ? fHit.bucket : null);
    out.push({
      title: cleanT,
      notesKey: fHit ? fHit.key : stableId,
      hasBucket: !!fHit,
      rows: fParsed.rows,
      nextKey: fParsed.nextKey,
      nextKeys: fParsed.nextKeys,
      kind: 'formal',
    });
  }
  if (_mainEventActive && _mainEventTitle) {
    const cleanEv = _stripBackendTags(_mainEventTitle) || _mainEventTitle;
    const evStableId = _stableQuestNoteId('', _mainEventTitle);
    if (evStableId && _isExtNotesEnabled([evStableId, _mainEventTitle, cleanEv]) && !seen.has(evStableId)) {
      seen.add(evStableId);
      const eHit = _findNotesBucket([evStableId, _mainEventTitle, cleanEv]);
      const eParsed = _parseNotesBucketEjs(eHit ? eHit.bucket : null);
      out.push({
        title: cleanEv,
        notesKey: eHit ? eHit.key : evStableId,
        hasBucket: !!eHit,
        rows: eParsed.rows,
        nextKey: eParsed.nextKey,
        nextKeys: eParsed.nextKeys,
        kind: 'event',
      });
    }
  }
  return out;
})();
const _qbHasEventChainActive = _qbItems.some(
  (it) => it.isEventChain && (it.accepted || it.intent || ((!_qbNeedResetList || (_keepStoryOnReset && it.category === '剧情任务')) && it.mentioned))
);
const _qbHasBoardNonChainActive = _qbItems.some(
  (it) => !it.isEventChain && (it.accepted || it.intent || ((!_qbNeedResetList || (_keepStoryOnReset && it.category === '剧情任务')) && it.mentioned))
);
const _qbHasBoardStoryOrLocalActive = _qbItems.some(
  (it) => !it.isEventChain && it.category !== '支线任务' && (it.accepted || it.intent || ((!_qbNeedResetList || (_keepStoryOnReset && it.category === '剧情任务')) && it.mentioned))
);
const _qbHasBoardStoryActive = _qbItems.some(
  (it) => !it.isEventChain && it.category === '剧情任务' && (it.accepted || it.intent || ((!_qbNeedResetList || _keepStoryOnReset) && it.mentioned))
);
const _qbHasNonChainActive = _qbHasBoardNonChainActive;
const _qbHasAnyActive = _qbHasTracked || _qbShownItems.length > 0 || _qbHasFormalOnlyActive;
const _qbHasStoryOrLocalActive = _qbHasBoardStoryOrLocalActive;
const _qbHasStoryActive = _qbHasBoardStoryActive;
const _qbOnlyFormalActive = _qbHasFormalOnlyActive && !_qbHasBoardNonChainActive;
const _qbHasMixedFormalActive = _qbHasFormalOnlyActive && _qbHasBoardNonChainActive;
const _qbHasLocalActive = _qbItems.some(
  (it) => !it.isEventChain && it.category === '本地主线' && (it.accepted || it.intent || (!_qbNeedResetList && it.mentioned))
);
const _qbHasSideActive = _qbItems.some(
  (it) => !it.isEventChain && it.category === '支线任务' && (it.accepted || it.intent || (!_qbNeedResetList && it.mentioned))
);
const _qbOnlySideActive = _qbHasNonChainActive && !_qbHasStoryOrLocalActive;
const _qbOnlyFreeRewardActive = _qbHasNonChainActive && !_qbHasActiveRewardSlots;
const _qbHasStoryItem = (_qbNeedResetList ? _qbShownItems : _qbItems).some((it) => it.category === '剧情任务');
const _qbPlotItems = _qbNeedResetList
  ? _qbItems.filter(_keepInReset)
  : _qbItems.filter((it) => it.accepted || it.intent || it.mentioned);
const _qbHasVisibleRewardClaimItems = _qbItems.some(
  (it) => !it.isEventChain && (it.intent || it.accepted) && it.rewardItems.length > 0,
);
const _qbHasVisibleStoryLocalLossItems = _qbItems.some(
  (it) => !it.isEventChain
    && it.category !== '支线任务'
    && (it.accepted || it.intent || ((!_qbNeedResetList || (_keepStoryOnReset && it.category === '剧情任务')) && it.mentioned))
    && it.rewardItems.length > 0,
);
const _qbDropKeys = (_qbNeedResetList && !_qbListIsArr)
  ? _qbItems.filter((it) => !_keepInReset(it) && it.rawKey).map((it) => it.rawKey)
  : [];
const _qbBoardCatalogItems = _qbNeedResetList
  ? []
  : _qbItems.filter((it) => !it.accepted && !it.intent && !it.mentioned);
const _qbNeedInitAftermathRule = (_qbMode === 'init' || _qbMode === 'relocate' || _qbMode === 'rescan') && _localAftermathShown.length === 0;
const _qbNeedRevisitAftermathRule = _qbMode === 'relocate' && _localAftermathShown.length > 0;
const _qbHasLocked = _qbItems.some((it) => it.intent);
const _qbHasAnyAccepted = _qbItems.some((it) => it.accepted) || _qbHasFormalOnlyActive;
const _qbHasAcceptedStory = _qbItems.some((it) => it.accepted && !it.isEventChain && it.category === '剧情任务');
const _showInterludeNotice = _interludeActive && !_eventYieldActive && !_qbNeedGen && !_qbHasAcceptedStory && !_storyArcActive && !_storyArcPending;
// 实验分支已停用假象余震，老档残留待引爆静默跳过不再引爆
const _dueLead = null;
const _prefGroupLabels = {
  combat: '战斗对抗',
  craft: '生产建造',
  explore: '探索守防',
  mystery: '悬疑交涉',
};
const _prefGroupKeys = ['combat', 'craft', 'explore', 'mystery'];
const _normPrefMode = (raw) => {
  const s = _txt(raw).trim().toLowerCase();
  if (s === 'off' || s === '关闭' || s === '禁用') return 'off';
  if (s === 'prefer' || s === '偏好' || s === '加权') return 'prefer';
  return 'normal';
};
const _rawGenPrefsCand = _obj(_qb['生成偏好']);
const _rawGenPrefs = Number(_rawGenPrefsCand['版本'] ?? _rawGenPrefsCand.version) === 2 ? _rawGenPrefsCand : {};
const _rawPrefGroups = _obj(_rawGenPrefs['大类'] ?? _rawGenPrefs.groups);
const _prefGroupModes = {
  combat: _normPrefMode(_rawPrefGroups.combat ?? _rawPrefGroups['战斗对抗'] ?? _rawPrefGroups['战斗讨伐'] ?? _rawPrefGroups['战斗攻坚']),
  craft: _normPrefMode(_rawPrefGroups.craft ?? _rawPrefGroups['生产建造'] ?? _rawPrefGroups['生产营造']),
  explore: _normPrefMode(_rawPrefGroups.explore ?? _rawPrefGroups['探索守防'] ?? _rawPrefGroups['探索护防']),
  mystery: _normPrefMode(_rawPrefGroups.mystery ?? _rawPrefGroups['悬疑交涉'] ?? _rawPrefGroups['悬疑博弈']),
};
const _toTagSet = (raw, resolver) => new Set(
  (Array.isArray(raw) ? raw : [])
    .map((x) => (resolver ? resolver(x) : _txt(x).trim().replace(/^[【\[]\s*|\s*[】\]]$/g, '').trim()))
    .filter(Boolean),
);
const _disabledSkeletonSet = _toTagSet(_rawGenPrefs['禁用骨架'] ?? _rawGenPrefs.disabledSkeletons, _resolveSkeletonTag);
const _disabledMicroSet = _toTagSet(_rawGenPrefs['禁用微词条'] ?? _rawGenPrefs.disabledMicros, _resolveMicroTag);
const _isSkeletonAllowed = (sk) => (_prefGroupModes[sk.group] !== 'off') && !_disabledSkeletonSet.has(sk.tag);
const _isMicroAllowed = (m) => !_disabledMicroSet.has(m.tag);
const _prefWeightForGroup = (g) => {
  const mode = _prefGroupModes[g] || 'normal';
  if (mode === 'off') return 0;
  if (mode === 'prefer') return 2.8;
  return g === 'mystery' ? 0.25 : 1;
};
const _enabledMicroCountByGroup = { combat: 0, craft: 0, explore: 0, mystery: 0, common: 0 };
for (const _m of _microDefs) {
  if (_isMicroAllowed(_m)) _enabledMicroCountByGroup[_m.group] = (_enabledMicroCountByGroup[_m.group] || 0) + 1;
}
const _microGroupAffinity = {
  combat: { combat: 1.6, common: 1.1, craft: 0.55, mystery: 0.6 },
  craft: { craft: 1.8, common: 1.15, combat: 0.65, mystery: 0.5 },
  explore: { combat: 1.25, common: 1.3, craft: 0.85, mystery: 0.65 },
  mystery: { mystery: 1.8, common: 1.15, combat: 0.45, craft: 0.4 },
};
const _microSkSynergy = {
  正面强攻: ['攻打弱点', '击倒头目', '速战速决', '连续作战'],
  悬赏狩猎: ['利用地形', '拦截报信'],
  围点打援: ['利用地形', '拦截报信', '坚守阵地', '连续作战'],
  断后掩护: ['坚守阵地', '利用地形', '控制损失', '资源调度'],
  斩首行动: ['隐秘行动', '拦截报信', '击倒头目'],
  珍稀采集: ['严防破损', '现场加工', '遵守禁忌'],
  打造试制: ['成品验收', '严守工序', '现场调试', '严防破损'],
  工程修筑: ['成品验收', '严守工序', '现场调试', '资源调度'],
  活体驯养: ['严防破损', '遵守禁忌', '控制损失'],
  重振产业: ['资源调度', '成品验收', '平衡势力'],
  灾变探索: ['遵守禁忌', '严防破损', '资源调度', '利用地形'],
  护送突围: ['控制损失', '坚守阵地', '资源调度', '隐秘行动'],
  异常处置: ['遵守禁忌', '严防破损', '现场调试', '控制损失'],
  多方竞速: ['速战速决', '拦截报信', '利用地形'],
  协同守防: ['坚守阵地', '连续作战', '控制损失'],
  悬疑反转: ['核实真伪', '契约漏洞', '舆论掌控', '隐秘行动'],
  骗局反制: ['核实真伪', '隐秘行动', '契约漏洞', '舆论掌控', '活捉审问'],
  违约追讨: ['核实真伪', '舆论掌控', '活捉审问', '平衡势力'],
  拼图寻踪: ['核实真伪', '隐秘行动', '活捉审问', '严防破损'],
  旧案重查: ['核实真伪', '活捉审问', '舆论掌控', '契约漏洞'],
  阵营调停: ['平衡势力', '舆论掌控', '契约漏洞', '遵守禁忌'],
};
const _hasAllowedSkInGroup = (g) => _skeletonDefs.some((sk) => sk.group === g && _isSkeletonAllowed(sk));
const _preferGroupKeys = _prefGroupKeys.filter((g) => _prefGroupModes[g] === 'prefer' && _hasAllowedSkInGroup(g));
const _preferGroupNames = _preferGroupKeys.map((g) => _prefGroupLabels[g]);
const _offGroupNames = _prefGroupKeys
  .filter((g) => _prefGroupModes[g] === 'off' || !_hasAllowedSkInGroup(g))
  .map((g) => _prefGroupLabels[g]);
const _prefNoMystery = _prefGroupModes.mystery === 'off' || !_hasAllowedSkInGroup('mystery');
const _hasCustomGenPrefs = _preferGroupKeys.length > 0
  || _offGroupNames.length > 0
  || _disabledSkeletonSet.size > 0
  || _disabledMicroSet.size > 0;
const _needGenRoll = _emitUpdate && _qbNeedGen;
const _usedSkeletonTags = new Set();
const _usedMicroTags = new Set();
const _droppedSkeletonTags = new Set();
const _droppedMicroTags = new Set();
const _qbDroppedTitles = [];
const _collectItemTags = (it, skSet, mcSet) => {
  if (_hasAftershockSecondTag(it.truth) || _hasAftershockSecondTag(it.title)) {
    skSet.add('悬疑反转');
  }
  for (const sk of _skeletonDefs) {
    const tagToken = `【${sk.tag}】`;
    if (it.truth.includes(tagToken)) {
      skSet.add(sk.tag);
    }
  }
  for (const [oldTag, newTag] of Object.entries(_oldSkeletonAliases)) {
    if (it.truth.includes(`【${oldTag}】`)) skSet.add(newTag);
  }
  for (const mc of (it.microTags || [])) {
    mcSet.add(mc.tag);
  }
};
if (_needGenRoll) {
  for (const it of _qbShownItems) {
    _collectItemTags(it, _usedSkeletonTags, _usedMicroTags);
  }
  if (_qbMode === 'rescan' && !_qbRegionChanged) {
    const ignoredTitleSet = new Set(_qbIgnored);
    const seenDropped = new Set();
    for (const it of _qbItems) {
      if (_keepInReset(it)) continue;
      _collectItemTags(it, _droppedSkeletonTags, _droppedMicroTags);
      const cleanT = _stripBackendTags(it.title) || it.title;
      if (cleanT && !ignoredTitleSet.has(cleanT) && !seenDropped.has(cleanT) && _qbDroppedTitles.length < 6) {
        seenDropped.add(cleanT);
        _qbDroppedTitles.push(cleanT);
      }
    }
  }
}
const _eaSameRegionTopics = [];
if (_needGenRoll && !_noLocation) {
  try {
    const eaRoot = _evRoot['事件助手'];
    const eaActive = eaRoot && typeof eaRoot === 'object' && !Array.isArray(eaRoot)
      ? eaRoot['活跃']
      : null;
    if (eaActive && typeof eaActive === 'object' && !Array.isArray(eaActive)) {
      const seenEaTopics = new Set();
      for (const [rawKey, rawVal] of Object.entries(eaActive)) {
        if (_eaSameRegionTopics.length >= 4) break;
        if (!rawKey || _unsafeHookKeys.has(rawKey)) continue;
        if (!rawVal || typeof rawVal !== 'object' || Array.isArray(rawVal)) continue;
        const landmark = _txt(rawVal['地标']).trim();
        if (!landmark) continue;
        if (!_sameRegion(_region, landmark, landmark)) continue;
        const rawTopic = _txt(rawVal['主题'])
          .replace(/[\r\n\t]+/g, ' ')
          .replace(/\s{2,}/g, ' ')
          .trim();
        const topic = Array.from(rawTopic).slice(0, 28).join('').trim();
        if (!topic || seenEaTopics.has(topic)) continue;
        seenEaTopics.add(topic);
        _eaSameRegionTopics.push(topic);
      }
    }
  } catch (e) {
    // 跨插件只读异常静默降级，绝不影响任务情报板主流程
  }
}
const _rescanSalt = _qbMode === 'rescan'
  ? ([_qbRescan['进度'], _qbRescan['消息数'], _qbRescan['楼层']].map((v) => _txt(v).trim()).find((s) => s !== '') || String(_msgCount))
  : '';
const _genSeedTail = _rescanSalt ? `|rescan:${_rescanSalt}` : '';
const _useDeterministicGen = typeof qaDeterministicGen === 'boolean' && qaDeterministicGen;
const _genSwipeLen = (() => {
  for (let i = _chatList.length - 1; i >= 0; i -= 1) {
    const m = _chatList[i];
    if (!m || typeof m !== 'object' || m.is_system) continue;
    return (m.is_user === false && Array.isArray(m.swipes)) ? m.swipes.length : 0;
  }
  return 0;
})();
const _genEntropy = _useDeterministicGen
  ? ''
  : `|sw:${_genSwipeLen}|r:${Math.floor(Math.random() * 0x100000000).toString(36)}|t:${Date.now().toString(36)}`;
const _genRng = _needGenRoll ? _makeRng(`gen|${_region.key}|${_day}|${_qbItems.length}${_genSeedTail}${_genEntropy}`) : null;
const _weightedPickOne = (items, weightFn, rng) => {
  if (!items.length) return null;
  if (items.length === 1) return items[0];
  const weights = items.map((it) => Math.max(0, Number(weightFn(it)) || 0));
  const total = weights.reduce((acc, w) => acc + w, 0);
  if (total <= 0) return _pickFrom(items, 1, rng)[0] || items[0];
  let r = rng() * total;
  for (let i = 0; i < items.length; i += 1) {
    r -= weights[i];
    if (r <= 0) return items[i];
  }
  return items[items.length - 1];
};
const _pickSkeletonsForScope = (scopeFilter, count, rng, { bypassPrefs = false, minMicros = 0, otherScopeGroups = null, preferFilter = null } = {}) => {
  const allScope = _skeletonDefs.filter(scopeFilter);
  if (!allScope.length || count <= 0) return [];
  const hasLegalMicro = (sk, allowPrefFilter) => _microDefs.some(
    (m) => !sk.incompatMicros.includes(m.tag) && (!allowPrefFilter || _isMicroAllowed(m)),
  );
  const tier1 = bypassPrefs
    ? []
    : allScope.filter((sk) => _isSkeletonAllowed(sk) && (minMicros <= 0 || hasLegalMicro(sk, true)));
  const tier2 = bypassPrefs
    ? []
    : allScope.filter((sk) => _isSkeletonAllowed(sk));
  const picked = [];
  const pickedTags = new Set();
  const pickedGroups = new Set();
  const pickFromPool = (pool) => {
    const remaining = pool.filter((sk) => !pickedTags.has(sk.tag));
    while (picked.length < count && remaining.length > 0) {
      const canDecayUsed = remaining.length >= 3;
      const hasUnpickedPrefer = !bypassPrefs
        && _preferGroupKeys.length >= 2
        && remaining.some((sk) => _prefGroupModes[sk.group] === 'prefer' && !pickedGroups.has(sk.group));
      const item = _weightedPickOne(remaining, (sk) => {
        let w = bypassPrefs ? 1 : (_prefWeightForGroup(sk.group) || 1);
        if (!bypassPrefs && hasUnpickedPrefer && _prefGroupModes[sk.group] === 'prefer' && !pickedGroups.has(sk.group)) {
          w *= 1.65;
        }
        if (!bypassPrefs && otherScopeGroups && otherScopeGroups.has(sk.group)) w *= 0.72;
        if (canDecayUsed && _usedSkeletonTags.has(sk.tag)) w *= 0.25;
        if (canDecayUsed && _droppedSkeletonTags.has(sk.tag)) w *= 0.12;
        if (picked.length > 0 && pickedGroups.has(sk.group)) {
          const sameFactor = (!bypassPrefs && _prefGroupModes[sk.group] === 'prefer') ? 0.55 : 0.4;
          w *= sameFactor;
        }
        return w;
      }, rng);
      if (!item) break;
      picked.push(item);
      pickedTags.add(item.tag);
      pickedGroups.add(item.group);
      const idx = remaining.indexOf(item);
      if (idx >= 0) remaining.splice(idx, 1);
    }
  };
  const pickWithPrefer = (pool) => {
    if (preferFilter) {
      const preferred = pool.filter(preferFilter);
      if (preferred.length) pickFromPool(preferred);
    }
    if (picked.length < count) pickFromPool(pool);
  };
  if (tier1.length) {
    pickWithPrefer(tier1);
    if (picked.length < count && tier2.length > tier1.length) pickWithPrefer(tier2);
  } else if (tier2.length) {
    pickWithPrefer(tier2);
  } else {
    pickWithPrefer(allScope);
  }
  return picked;
};
const _pickMicrosForSkeleton = (
  sk,
  rng,
  forAftershock = false,
  taken = new Set(),
) => {
  const baseLegal = _microDefs.filter(
    (m) => !sk.incompatMicros.includes(m.tag)
      && (!forAftershock || !m.aftershockBanned)
      && (!_qbOpportunityMode || !_oppMicroBan.has(m.tag)),
  );
  const rawLegal = baseLegal.filter(_isMicroAllowed);
  const wildPreferredLegal = (_qbWildRescan && !_qbOpportunityMode)
    ? rawLegal.filter((m) => !_oppMicroBan.has(m.tag))
    : [];
  const legal = wildPreferredLegal.length ? wildPreferredLegal : rawLegal;
  if (!legal.length) return [];
  const affMap = _microGroupAffinity[sk.group] || {};
  const synSet = new Set(_microSkSynergy[sk.tag] || []);
  const microWeight = (m) => {
    let prefW = 1;
    if (m.group !== 'common') {
      const gMode = _prefGroupModes[m.group] || 'normal';
      if (gMode === 'prefer') prefW = 2.4;
      else if (gMode === 'off') prefW = (_enabledMicroCountByGroup[m.group] || 0) <= 2 ? 0.45 : 0.15;
      else if (m.group === 'mystery') prefW = 0.25;
    }
    const affW = affMap[m.group] || 1;
    const synW = synSet.has(m.tag) ? 1.45 : 1;
    const divW = (_usedMicroTags.has(m.tag) || _droppedMicroTags.has(m.tag) || taken.has(m.tag)) ? 0.2 : 1;
    return prefW * affW * synW * divW;
  };
  const unused1 = legal.filter((m) => !_usedMicroTags.has(m.tag) && !_droppedMicroTags.has(m.tag) && !taken.has(m.tag));
  const pool1 = unused1.length
    ? unused1
    : (legal.filter((m) => !taken.has(m.tag)).length ? legal.filter((m) => !taken.has(m.tag)) : legal);
  const m1 = _weightedPickOne(pool1, microWeight, rng);
  if (!m1) return [];
  taken.add(m1.tag);
  return [m1];
};
const _genTakenMicros = new Set();
const _localScopeFilter = _qbOpportunityMode ? (sk) => !_oppSkeletonBan.has(sk.tag) : () => true;
const _localRecCombos = _needGenRoll
  ? _pickSkeletonsForScope(_localScopeFilter, 2, _genRng, {
    preferFilter: (_qbWildRescan && !_qbOpportunityMode) ? (sk) => !_wildSkeletonSoftBan.has(sk.tag) : null,
  }).map((sk) => ({
    sk,
    micros: _pickMicrosForSkeleton(sk, _genRng, false, _genTakenMicros),
  }))
  : [];
const _localHasPureFallback = _localRecCombos.some((c) => !c.micros.length);
const _hasBoardAftershock = _qbNeedGen && _qbShownItems.some(
  (it) => (_hasAftershockTag(it.truth) || _hasAftershockTag(it.title) || _hasAftershockFuse(it.truth))
    && !_hasAftershockSecondTag(it.truth)
    && !_hasAftershockSecondTag(it.title),
);
const _qbShownLocalCount = _qbShownItems.filter(
  (it) => !it.isEventChain && it.category === '本地主线',
).length;
const _allowAftershockSlot = false;
const _aftershockHostCombo = null;
const _genAllowedMicros = _microDefs.filter(
  (m) => _isMicroAllowed(m)
    && (!_qbOpportunityMode || !_oppMicroBan.has(m.tag))
    && (!_prefNoMystery || m.group !== 'mystery'),
);
const _genMicroPool = _genAllowedMicros.length ? _genAllowedMicros : _microDefs.filter(_isMicroAllowed);
const _genRecMicros = _needGenRoll
  ? _pickFrom(_genMicroPool, Math.min(3, _genMicroPool.length), _genRng)
  : [];
const _isSeedGroupAllowed = (g) => g === 'common' || (_prefGroupModes[g] !== 'off' && _hasAllowedSkInGroup(g));
const _isSeedStanceAllowed = (st) => !st || _qbStance === 'auto' || st === _qbStance;
const _isSeedAllowedForStance = (s) => (s.strictStance ? _qbStance === s.stance : _isSeedStanceAllowed(s.stance));
const _preferGroupSet = new Set(_preferGroupKeys);
const _isSeedPreferred = (s) => _preferGroupSet.size > 0 && _preferGroupSet.has(s.group);
const _pickSparksWithPref = (pool, count) => {
  if (!pool.length || count <= 0) return [];
  if (!_preferGroupSet.size) return _pickFrom(pool, count, _genRng);
  const prefPool = pool.filter(_isSeedPreferred);
  if (!prefPool.length) return _pickFrom(pool, count, _genRng);
  const picked = _pickFrom(prefPool, 1, _genRng);
  if (picked.length < count) {
    const used = new Set(picked.map((s) => s.text));
    const rest = pool.filter((s) => !used.has(s.text));
    picked.push(..._pickFrom(rest, count - picked.length, _genRng));
  }
  return picked;
};
const _pickPairedSparks = (poolA, poolB) => {
  const prefA = _preferGroupSet.size > 0 && poolA.some(_isSeedPreferred);
  const prefB = _preferGroupSet.size > 0 && poolB.some(_isSeedPreferred);
  const forceA = prefA && (!prefB || _genRng() < 0.5);
  const forceB = prefB && !forceA;
  const picked = [];
  if (poolA.length) picked.push(...(forceA ? _pickSparksWithPref(poolA, 1) : _pickFrom(poolA, 1, _genRng)));
  if (poolB.length) picked.push(...(forceB ? _pickSparksWithPref(poolB, 1) : _pickFrom(poolB, 1, _genRng)));
  return picked;
};
const _genSparks = (_needGenRoll && !_qbFocus)
  ? (() => {
    if (_qbWildRescan) {
      if (_qbOpportunityMode) {
        const oppWild = _wildSparkDefs.filter((s) => !s.living && _isSeedGroupAllowed(s.group));
        const oppWildAll = _wildSparkDefs.filter((s) => !s.living);
        return _pickSparksWithPref(oppWild.length ? oppWild : oppWildAll, 2);
      }
      const allowedWild = _wildSparkDefs.filter((s) => _isSeedGroupAllowed(s.group) && _isSeedAllowedForStance(s));
      const stanceFallbackWild = _wildSparkDefs.filter((s) => _isSeedAllowedForStance(s));
      const uwLivingPool = _qbStance === 'underworld'
        ? allowedWild.filter((s) => s.living && s.stance === 'underworld')
        : [];
      const livingPool = uwLivingPool.length ? uwLivingPool : allowedWild.filter((s) => s.living);
      const envPool = allowedWild.filter((s) => !s.living);
      const picked = _pickPairedSparks(livingPool, envPool);
      if (picked.length < 2) {
        const pickedSet = new Set(picked.map((s) => s.text));
        const rest = allowedWild.filter((s) => !pickedSet.has(s.text));
        picked.push(..._pickSparksWithPref(rest, 2 - picked.length));
      }
      if (picked.length < 2) {
        const pickedSet = new Set(picked.map((s) => s.text));
        const restAll = stanceFallbackWild.filter((s) => !pickedSet.has(s.text));
        picked.push(..._pickFrom(restAll, 2 - picked.length, _genRng));
      }
      return picked;
    }
    if (_qbOpportunityMode) {
      const oppAllowed = _townOppSparkDefs.filter((s) => _isSeedGroupAllowed(s.group));
      const picked = _pickSparksWithPref(oppAllowed, 2);
      if (picked.length < 2) {
        const pickedSet = new Set(picked.map((s) => s.text));
        const wildExtra = _wildSparkDefs.filter((s) => !s.living && _isSeedGroupAllowed(s.group) && !pickedSet.has(s.text));
        picked.push(..._pickSparksWithPref(wildExtra, 2 - picked.length));
      }
      if (picked.length < 2) {
        const pickedSet = new Set(picked.map((s) => s.text));
        const oppFallback = _townOppSparkDefs.filter((s) => !pickedSet.has(s.text));
        picked.push(..._pickFrom(oppFallback, 2 - picked.length, _genRng));
      }
      return picked;
    }
    const groupAllowedTown = _townSparkDefs.filter((s) => _isSeedGroupAllowed(s.group));
    const stanceAllowedTown = groupAllowedTown.filter((s) => _isSeedStanceAllowed(s.stance));
    if (_qbStance === 'underworld') {
      const privPool = stanceAllowedTown.filter((s) => s.ch === 'private');
      const picked = _pickSparksWithPref(privPool, 2);
      if (picked.length < 2) {
        const pickedSet = new Set(picked.map((s) => s.text));
        const pubFallback = stanceAllowedTown.filter((s) => s.ch === 'public' && !pickedSet.has(s.text));
        picked.push(..._pickSparksWithPref(pubFallback, 2 - picked.length));
      }
      if (picked.length < 2) {
        const pickedSet = new Set(picked.map((s) => s.text));
        const relaxStancePriv = groupAllowedTown.filter((s) => s.ch === 'private' && !pickedSet.has(s.text));
        picked.push(..._pickSparksWithPref(relaxStancePriv, 2 - picked.length));
      }
      if (picked.length < 2) {
        const pickedSet = new Set(picked.map((s) => s.text));
        const relaxStanceAny = groupAllowedTown.filter((s) => !pickedSet.has(s.text));
        picked.push(..._pickFrom(relaxStanceAny, 2 - picked.length, _genRng));
      }
      return picked;
    }
    const pubPool = stanceAllowedTown.filter((s) => s.ch === 'public');
    const privPool = stanceAllowedTown.filter((s) => s.ch === 'private');
    const picked = _pickPairedSparks(pubPool, privPool);
    if (picked.length < 2) {
      const pickedSet = new Set(picked.map((s) => s.text));
      const sameStanceRest = stanceAllowedTown.filter((s) => !pickedSet.has(s.text));
      picked.push(..._pickSparksWithPref(sameStanceRest, 2 - picked.length));
    }
    if (picked.length < 2) {
      const pickedSet = new Set(picked.map((s) => s.text));
      const relaxStanceRest = groupAllowedTown.filter((s) => !pickedSet.has(s.text));
      picked.push(..._pickFrom(relaxStanceRest, 2 - picked.length, _genRng));
    }
    return picked;
  })()
  : [];
const _genSparkLine = (_needGenRoll && !_qbFocus)
  ? (() => {
    const splitNote = '；可分配给任意主线或支线，不必强行搭配骨架';
    if (_qbWildRescan) {
      const tail = _genSparks.length
        ? `（本轮参考切面：${_genSparks.map((s) => `「${s.text}」`).join('、')}${splitNote}）`
        : '';
      return `新建机遇中至少 2 条脱离当前推进中的剧情、本区既有词条与近期出场人物，按当前野外生态与奇幻环境独立构思${tail}`;
    }
    if (_qbOpportunityMode) {
      const tail = _genSparks.length
        ? `（本轮参考切面：高宝藏地点与主动探索向${_genSparks.map((s) => `「${s.text}」`).join('、')}${splitNote}）`
        : '';
      return `新建机遇中至少 2 条脱离当前推进中的剧情、本区既有词条与近期出场人物，按当前城镇隐蔽角落、周边古迹与奇幻生态独立构思${tail}`;
    }
    if (_qbStance === 'underworld') {
      const tail = _genSparks.length
        ? `（本轮参考切面：非公开或主动机会向${_genSparks.map((s) => `「${s.text}」`).join('、')}${splitNote}）`
        : '';
      return `新建任务中至少 2 条脱离当前推进中的剧情、本区既有词条与近期出场人物，按当地种族、行会生态与周边风土独立构思${tail}`;
    }
    const tail = _genSparks.length
      ? `（本轮参考切面：${_genSparks.map((s) => `${s.ch === 'public' ? '公开告示向' : '非公开传闻或私托向'}「${s.text}」`).join('、')}${splitNote}）`
      : '';
    return `新建任务中至少 2 条脱离当前推进中的剧情、本区既有词条与近期出场人物，按当地种族、行会生态与周边风土独立构思${tail}`;
  })()
  : '';
const _recDeadlineHint = (c) => {
  const mustDeadline = c.sk.deadlinePolicy === 'required'
    || (c.micros || []).some((m) => m.tag === '主次取舍');
  return mustDeadline ? '｜限时' : '';
};
const _fmtRecCombo = (c) => {
  const mText = c.micros.length
    ? `＋${c.micros.map((m) => `[${m.tag}]（${m.genDesc}）`).join('＋')}`
    : '（纯骨架，不附加微词条）';
  return `【${c.sk.tag}】${c.sk.genDesc}${mText}${_recDeadlineHint(c)}`;
};
const _activeSkeletonSet = new Set();
let _hasPlainAftershock = false;
let _hasLegacyNonAftershock = false;
let _hasActiveAftershockStage2 = false;
if (_qbHasStoryOrLocalActive) {
  for (const it of _qbPlotItems) {
    if (it.category === '支线任务') continue;
    for (const sk of (it.skeletons || [])) {
      _activeSkeletonSet.add(sk);
    }
    if (!it.skeletons || !it.skeletons.length) {
      _hasLegacyNonAftershock = true;
    }
  }
}
const _activeSkeletons = _skeletonDefs.filter((sk) => _activeSkeletonSet.has(sk));
const _qbHasHookMicro = _activeEventHooks.some((h) => h.micros && h.micros.length > 0);
const _qbHasActiveMicro = (_qbHasStoryOrLocalActive
  && _qbPlotItems.some((it) => it.category !== '支线任务' && ((it.microTags && it.microTags.length > 0) || Boolean(it.storyObstacle))))
  || _qbHasHookMicro;
const _qbActiveDynamicLocals = _qbPlotItems.filter((it) => !it.isEventChain && it.category === '本地主线' && it.isDynamicLocal);
const _qbHasDynamicLocalActive = _qbActiveDynamicLocals.length > 0;
const _qbHasLegacyTruthActive = _qbPlotItems.some((it) => !it.isEventChain && it.category !== '支线任务' && Boolean(it.plotTruth));
