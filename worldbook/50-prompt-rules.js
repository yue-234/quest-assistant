// 新版剧情篇章（他者成长弧光 · 极简三拍）跨模块汇总与提示词构造（位于 40- 与 45- 均就绪之后）
const _storyArcHookInfo = (() => {
  let yieldStory = false;
  const blockedChars = new Set();
  for (const [rawId, rawCfg] of Object.entries(_rawEventHooks)) {
    const hid = _txt(rawId).trim();
    if (!hid || _unsafeHookKeys.has(hid)) continue;
    if (!rawCfg || typeof rawCfg !== 'object' || Array.isArray(rawCfg)) continue;
    if (rawCfg.active !== true) continue;
    if (rawCfg.yieldMainBoard === true) yieldStory = true;
    const st = rawCfg.story;
    if (st && typeof st === 'object' && !Array.isArray(st)) {
      if (st.yield === true) yieldStory = true;
      const bc = st.blockCharacters ?? st['屏蔽角色'];
      if (Array.isArray(bc)) {
        for (const ch of bc) {
          const s = _txt(ch).trim();
          if (s && !_unsafeHookKeys.has(s)) blockedChars.add(s);
        }
      }
    }
    const bd = rawCfg.bond;
    if (bd && typeof bd === 'object' && !Array.isArray(bd)) {
      const ch = _txt(bd.character ?? bd['角色']).trim();
      if (ch && !_unsafeHookKeys.has(ch)) blockedChars.add(ch);
    }
  }
  return { yieldStory, blockedChars };
})();
const _storyArcHookYield = _storyArcHookInfo.yieldStory;
const _storyArcHookBlockedChars = _storyArcHookInfo.blockedChars;
const _storyArcYieldActive = _eventYieldActive || _bondIs100Active || _storyArcHookYield;
const _storyArcClimaxQuiet = _storyArcClimax && !_storyArcYieldActive;
const _storyArcAwayDue = Boolean(
  _storyArcActive
  && _storyArcActive.away
  && !_storyArcActive.pendingWrap
  && !_storyArcYieldActive
  && _curDayOrd !== null
  && _storyArcActive.updatedOrd !== null
  && (_curDayOrd - _storyArcActive.updatedOrd) >= _storyAwayAdvanceDays,
);
const _storyArcOmenPanelWoken = Boolean(
  _storyArcOmen
  && _storyArcOmen.kind === '擦肩'
  && _storyArcOmen.panelWoken,
);
const _storyArcOmenJustMet = Boolean(
  _storyArcOmen
  && _storyArcOmen.kind === '擦肩'
  && !_storyArcOmenPanelWoken
  && _storyArcOmen.msgCount !== null
  && _curTurnBase <= _storyArcOmen.msgCount + 2,
);
const _storySeekRe = /(找|寻|打听|问起|下落|踪迹|追查)/;
const _storyArcOmenHeroShort = (() => {
  if (!_storyArcOmen || !_storyArcOmen.heroName || !_storyHeroSepRe.test(_storyArcOmen.heroName)) return '';
  const head = _storyArcOmen.heroName.split(_storyHeroSepRe)[0].trim();
  return head.length >= 2 && head !== _storyArcOmen.heroName ? head : '';
})();
const _storyArcOmenChatWoken = Boolean(
  _storyArcOmen
  && _storyArcOmen.kind === '擦肩'
  && _lastUserMsgRaw
  && (
    (_storyArcOmen.title.length >= 4 && _lastUserMsgRaw.includes(_storyArcOmen.title))
    || (
      _storySeekRe.test(_lastUserMsgRaw)
      && (
        (_storyArcOmen.heroName.length >= 2 && _lastUserMsgRaw.includes(_storyArcOmen.heroName))
        || (_storyArcOmenHeroShort.length >= 2 && _lastUserMsgRaw.includes(_storyArcOmenHeroShort))
        || (_storyArcOmen.alias.length >= 3 && _lastUserMsgRaw.includes(_storyArcOmen.alias))
        || (_storyArcOmen.clues.length > 0 && _storyArcOmen.clues.some((c) => _lastUserMsgRaw.includes(c)))
      )
    )
  ),
);
const _storyArcOmenWoken = Boolean(
  _storyArcOmen
  && _storyArcOmen.kind === '擦肩'
  && !_storyArcOmenJustMet
  && (_storyArcOmenPanelWoken || _storyArcOmenChatWoken),
);
const _storyArcOmenMentioned = Boolean(
  _storyArcOmen
  && _storyArcOmen.kind !== '擦肩'
  && _lastUserMsgRaw
  && ((_storyArcOmen.heroName && _lastUserMsgRaw.includes(_storyArcOmen.heroName))
    || (_storyArcOmen.title && _lastUserMsgRaw.includes(_storyArcOmen.title))),
);
const _storyArcOmenRelevant = Boolean(
  _storyArcOmen && (
    _storyArcOmen.kind === '擦肩'
      ? (_storyArcOmenJustMet || _storyArcOmenWoken)
      : (_storyArcOmen.sameRegion || _storyArcOmen.locked || _storyArcOmenMentioned)
  ),
);
const _storyArcHasUnlockedOmen = Boolean(
  _storyArcOmen
  && !_storyArcOmen.locked
  && _storyArcOmen.kind !== '擦肩',
);
const _storyArcNeedClearOmen = Boolean(
  _storyArcHasUnlockedOmen
  && (_qbMode === 'rescan' || _qbMode === 'relocate'),
);
const _storyArcClearOmenPatch = _storyArcNeedClearOmen
  ? (_storyArcExistKeys.length <= 1 && _storyArcHasOmenKey
    ? '{ "op": "remove", "path": "/事件/任务情报板/剧情" }'
    : '{ "op": "remove", "path": "/事件/任务情报板/剧情/前兆" }')
  : '';
const _storyArcAftershockPromotesToOmen = Boolean(
  _dueLead
  && _dueLead.kind === '假象余震'
  && !_storyArcActive
  && !_storyArcPending
  && !(_storyArcOmen && _storyArcOmen.locked)
  && !_storyArcOmenJustMet
  && !_storyArcOmenWoken
  && !_qbHasAcceptedStory
  && !_storyArcYieldActive,
);
const _isContinueGen = ['continue', 'append', 'appendFinal'].includes(_genType);
const _userCheckBoardRe = /(?:公告板|告示板|告示栏|告示牌|委托板|悬赏榜|悬赏栏|布告栏|任务板|情报板|公会委托|什么任务|什么委托|有什么任务|有什么委托|接点委托|接个委托|看看委托|看下委托|打听委托|打听任务)/;
const _userAskingBoardInUserMsg = Boolean(_lastUserMsgRaw && _userCheckBoardRe.test(_lastUserMsgRaw));
const _storyBlockedLocRe = /(卧室|客房|套房|房间|浴室|书房|寝室|私室|闺房|地牢|地下城|地城|密室|牢房|监狱|墓穴|陵寝|地宫|深渊|禁地|洞窟|洞穴|山洞|古墓|矿洞|矿坑|密道|暗道|下水道|地下水渠|地下室|暗牢|地窖|绝壁|秘境|裂隙|虚空)/;
const _encounterHardBlockedLoc = _effectiveQuietSpace || _noLocation || Boolean(_rawWorldLoc && _storyBlockedLocRe.test(_rawWorldLoc));
const _encounterInWild = !_encounterHardBlockedLoc && _isIsolatedLoc;
const _encounterInTown = !_encounterHardBlockedLoc && !_isIsolatedLoc;
const _storyUrgentInMsg = Boolean(
  _lastUserMsgRaw
  && /(战斗|攻击|动手|打斗|交手|砍杀|刺杀|搏杀|厮杀|拔剑|拔刀|逃跑|追杀|躲避|潜行|偷袭|暗杀|潜入|急救|包扎|疗伤|审讯|拷问|睡觉|入睡|就寝|冥想|修炼|整理背包)/.test(_lastUserMsgRaw),
);
const _storyCanReplaceOmenBase = !_storyArcOmen || (
  _storyArcOmen.kind === '擦肩'
  && !_storyArcOmen.locked
  && !_storyArcOmenJustMet
  && !_storyArcOmenWoken
  && (_storyArcOmen.msgCount === null || _curTurnBase >= _storyArcOmen.msgCount + _storyEncounterCooldownMsgs)
);
const _storyCanReplaceOmen = _storyCanReplaceOmenBase && (!_storyArcOmen || !_storyArcOmen.sameRegion);
const _isConsecutiveUserMsg = (() => {
  let idx = _chatList.length - 1;
  if (_lastNonSysIsAssistant === true) {
    while (idx >= 0) {
      const m = _chatList[idx];
      idx -= 1;
      if (m && typeof m === 'object' && !m.is_system) break;
    }
  }
  let seen = 0;
  let allUser = true;
  for (; idx >= 0 && seen < 2; idx -= 1) {
    const m = _chatList[idx];
    if (!m || typeof m !== 'object' || m.is_system) continue;
    seen += 1;
    if (m.is_user !== true) allUser = false;
  }
  return seen === 2 && allUser;
})();
// _storySaveSalt 已前移至 38-story-state.js 供故事原型与 35% 偶遇抽签共用
const _isStoryHeroInSet = (nameSet, rawName) => {
  if (!nameSet || !nameSet.size) return false;
  const s = _txt(rawName).trim();
  if (!s) return false;
  if (nameSet.has(s)) return true;
  const ck = _canonStoryHeroKey(s);
  if (ck && nameSet.has(ck)) return true;
  for (const item of nameSet) {
    if (item && _canonStoryHeroKey(item) === ck) return true;
  }
  return false;
};
const _isStoryHeroDeparted = (rawName) => _isStoryHeroInSet(_bondDepartedSet, rawName);
const _isStoryHeroHookBlocked = (rawName) => _isStoryHeroInSet(_storyArcHookBlockedChars, rawName);
const _isStoryHeroRetired = (rawName, targetSeason = 0) => {
  const prior = _collectHeroPriorArcs(rawName);
  if (!prior.all.length) return false;
  return prior.maxSeason >= _storyMaxSeasons || (targetSeason > 0 && targetSeason > _storyMaxSeasons);
};
const _storyEncRatesCfg = _obj(_storyArcCfg.encounterRates);
const _storyEncRates = {
  reunion: Number.isFinite(Number(_storyEncRatesCfg.reunion)) ? Number(_storyEncRatesCfg.reunion) : 0.35,
  townScene: Number.isFinite(Number(_storyEncRatesCfg.townScene)) ? Number(_storyEncRatesCfg.townScene) : 0.30,
  wildScene: Number.isFinite(Number(_storyEncRatesCfg.wildScene)) ? Number(_storyEncRatesCfg.wildScene) : 0.45,
};
const _storyReunionCandidates = (() => {
  if (!_storyArcCompleted.length) return [];
  const relRoot = _obj(_sd['关系列表']);
  const bondActiveKey = _bondActive ? _canonStoryHeroKey(_bondActive.character) : '';
  const bondPendingKey = _bondPendingStart ? _canonStoryHeroKey(_bondPendingStart.character) : '';
  const out = [];
  for (const [heroKey, rows] of _storyCompletedBuckets.entries()) {
    if (!rows.length) continue;
    const latest = rows[rows.length - 1];
    let maxSeason = 1;
    for (const r of rows) {
      if (r.season > maxSeason) maxSeason = r.season;
    }
    const cd = _qa.getStorySeasonCooldown(maxSeason, _storyArcCfg);
    if (cd.retired) continue;
    const rk = _resolveStoryRelKey(relRoot, heroKey) || _resolveStoryRelKey(relRoot, latest.hero);
    const rel = rk ? _obj(relRoot[rk]) : null;
    if (rel && (rel['在场'] === true || rel['命定契约'] === true || rel['_隐藏'] === true)) continue;
    if (_isStoryHeroInSet(_bondDone100Set, heroKey) || _isStoryHeroInSet(_bondDone100Set, latest.hero)) continue;
    if (_isStoryHeroDeparted(heroKey) || _isStoryHeroDeparted(latest.hero)) continue;
    if (heroKey && (heroKey === bondActiveKey || heroKey === bondPendingKey)) continue;
    if (_isStoryHeroHookBlocked(heroKey) || _isStoryHeroHookBlocked(latest.hero)) continue;
    if (_storyHistMeta.recentReunionHeroes.has(heroKey) || _storyHistMeta.recentReunionHeroes.has(latest.hero)) continue;
    let effLoc = latest.location;
    if (!effLoc) {
      const dm = _findDiaryMeta(latest.id, latest.title);
      if (dm && dm.region) effLoc = dm.region;
    }
    if (effLoc && _storySameLoc(effLoc)) continue;
    const gapDays = _qa.sameEraGapDays(latest.date, _day);
    if (gapDays === null || gapDays < cd.reqDays) continue;
    const msgOk = latest.closedMsgCount !== null
      ? (_curTurnBase - latest.closedMsgCount >= cd.reqMsgs)
      : (_curTurnBase >= cd.reqMsgs && (!latest.id || !_storyHistMeta.recentActiveIds.has(latest.id)));
    if (!msgOk) continue;
    const picked = _qa.pickPriorStoryArcs(rows);
    let source = latest.source;
    if (!source) {
      for (let j = rows.length - 1; j >= 0; j -= 1) {
        if (rows[j].source) { source = rows[j].source; break; }
      }
    }
    out.push({
      heroKey,
      hero: rk || latest.hero,
      source,
      maxSeason,
      nextSeason: cd.nextSeason,
      gapDays,
      elapsedLabel: _qa.formatElapsedSpan(gapDays) || `约${gapDays}天`,
      priorRows: picked,
      priorText: _fmtPriorArcs(picked),
      relHint: _storyRelAbsentHint(rk || latest.hero),
    });
  }
  return out;
})();
const _storyTownRng = _makeRng(
  `story_omen|${_region.key || _region.name || 'world'}|${_storySaveSalt}|${_storyArcCompleted.length}`,
);
const _storyTownHit = _storyTownRng() < _storyNewTownOmenChance;
const _encounterCommonOk = Boolean(
  _hasQb
  && _qbMode === 'maintain'
  && !_isContinueGen
  && !_encounterHardBlockedLoc
  && Boolean(_lastUserMsgRaw && _lastUserMsgRaw.trim())
  && !_interludeActive
  && !_storyArcYieldActive
  && !_storyArcActive
  && !_storyArcPending
  && !_qbHasAcceptedStory
  && !_qbHasStoryOrLocalActive
  && !_bondTargetForRules
  && !_dueLead
  && !_storyUrgentInMsg
  && !_userAskingBoardInUserMsg
  && !_storyArcOmenJustMet
  && !_storyArcOmenWoken,
);
const _encTurnIdx = Math.floor(_curTurnBase / 2);
const _encWinRounds = Math.max(4, Number(_storyArcCfg.encounterWindowRounds) || 6);
const _encEpoch = Math.floor(_encTurnIdx / _encWinRounds);
const _encEpRng = _makeRng(`enc_beat|${_storySaveSalt}|${_encEpoch}`);
const _encActiveSlot = Math.floor(_encEpRng() * Math.max(1, _encWinRounds - 2));
const _encRoll = _encEpRng();
const _encPickRoll = _encEpRng();
const _encBeatGuardOk = Boolean(
  !_isConsecutiveUserMsg
  && _curTurnBase >= 4
  && !(_storyArcOmen && _storyArcOmen.kind === '擦肩' && _storyArcOmen.msgCount !== null && _curTurnBase < _storyArcOmen.msgCount + 6),
);
const _encBeatOpen = _encBeatGuardOk && (_encTurnIdx % _encWinRounds) === _encActiveSlot;
const _encounterRoute = (() => {
  if (!_encounterCommonOk) return { kind: '', target: null };
  // 优先级 1：城镇首访人物槽（35% 确定性抽签，内部分流老熟人重逢 / 原创过客）
  if (_encounterInTown && !_storyRegionAlreadyMet && _storyCanReplaceOmen && _storyTownHit) {
    if (_storyReunionCandidates.length > 0 && _storyTownRng() < _storyEncRates.reunion) {
      const idx = (Math.floor(_storyTownRng() * _storyReunionCandidates.length) + _storySwipeOffset) % _storyReunionCandidates.length;
      return { kind: 'town_reunion', target: _storyReunionCandidates[idx] || _storyReunionCandidates[0] };
    }
    return { kind: 'town_passerby', target: null };
  }
  // 优先级 2：统一节拍槽（野外开放探索域 + 未命中优先级 1 的全部常规城镇）
  if (_encBeatOpen) {
    if (_encounterInWild) {
      if (_encRoll < _storyEncRates.wildScene) return { kind: 'wild_scene', target: null };
      return { kind: '', target: null };
    }
    if (_encounterInTown) {
      if (_storyReunionCandidates.length > 0 && _storyCanReplaceOmenBase) {
        if (_encRoll < _storyEncRates.reunion) {
          const idx = (Math.floor(_encPickRoll * _storyReunionCandidates.length) + _storySwipeOffset) % _storyReunionCandidates.length;
          return { kind: 'town_reunion', target: _storyReunionCandidates[idx] || _storyReunionCandidates[0] };
        }
        if (_encRoll < _storyEncRates.reunion + _storyEncRates.townScene) {
          return { kind: 'town_scene', target: null };
        }
        return { kind: '', target: null };
      }
      if (_encRoll < _storyEncRates.townScene) return { kind: 'town_scene', target: null };
    }
  }
  return { kind: '', target: null };
})();
const _encounterKind = _encounterRoute.kind;
const _storyReunionTarget = _encounterRoute.target;
const _encounterWritesOmen = _encounterKind === 'town_passerby' || _encounterKind === 'town_reunion';
const _storyArcEffectiveActive = _storyArcActive && !_storyArcYieldActive ? _storyArcActive : null;
const _storyArcYieldNotice = _storyArcActive && _storyArcYieldActive
  ? `当前优先进行中的主线事件链或角色终章，剧情篇章「${_storyArcActive.title}」暂缓推进，不展开当拍内容`
  : '';
const _storyArcPendingEffective = (
  !_storyArcYieldActive
  && _storyArcPending
  && !(_storyArcPending.roleName && (
    _isStoryHeroHookBlocked(_storyArcPending.roleName)
    || _isStoryHeroDeparted(_storyArcPending.roleName)
    || _isStoryHeroRetired(_storyArcPending.roleName, _storyArcPending.season)
  ))
)
  ? _storyArcPending
  : null;
const _storyArcOmenEffective = Boolean(
  !_storyArcYieldActive
  && _storyArcOmenRelevant
  && !_storyArcNeedClearOmen
  && !_encounterWritesOmen
  && !_storyArcAftershockPromotesToOmen
  && !(_storyArcOmen && _storyArcOmen.heroName && (
    _isStoryHeroHookBlocked(_storyArcOmen.heroName)
    || _isStoryHeroDeparted(_storyArcOmen.heroName)
    || _isStoryHeroRetired(_storyArcOmen.heroName, _storyArcOmen.season)
  )),
);
const _storyArcHasAnyUpdateWork = Boolean(
  _storyArcEffectiveActive
  || _storyArcPendingEffective
  || _storyArcOmenEffective
  || _encounterWritesOmen
  || _storyArcNeedClearOmen,
);
const _storyArcOrigToneRule = '保持传统西幻与日式奇幻冒险质感，凭武艺、魔法、信仰、血脉或身份立足，由具体奇遇、赌约、比试或突发风波直接切入场面';
const _encounterAmbientGiftRule = '顺手小事 1~3 回合收尾，回礼按性格与出力匹配：随手相助可给当地特色饮品、避险近道、纪念小物，或由健谈者（酒客、行商、诗人等）顺口提起一则邻城奇闻与偏门风土（传闻不列为任务，少言角色不强行攀谈）；真正出力冒风险时照常结算货币、材料、交易便利或人情';
const _storySeasonArcGuide = (season) => (season >= _storyMaxSeasons
  ? '本季为收官季，承接前序经历与 <user> 留下的影响，在终局明确最终归宿（成名、自立、归隐、分道或因立场分歧走向对立，都按既有因果自然收束），完结后不再续季'
  : '承接前序经历与时间跨度，展现该角色独自前行后的新处境与变化（不重复旧困境）；叙旧同行、分道发展或立场分歧都顺势展开，不强行制造决裂或扭转性格');
const _storySameSeasonGuide = '距上次结案时间不长，保持该角色当前阶段的阅历、实力与既有关联展开新风波（不重复已解决的旧困境，不强行写出跨年式的大幅蜕变或仓促退隐）';
const _storyArcActivePriorLine = (() => {
  if (!_emitPlot || !_storyArcEffectiveActive) return '';
  const sa = _storyArcEffectiveActive;
  const prior = _storyArcActivePrior;
  if (!prior.picked.length && sa.season < 2) return '';
  const priorBit = prior.picked.length ? `${_fmtPriorArcs(prior.picked)}。` : '';
  const actPromoted = sa.season >= 2 && (prior.maxSeason === 0 || sa.season > prior.maxSeason);
  return `${priorBit}${actPromoted ? `本篇为第${sa.season}季：${_storySeasonArcGuide(sa.season)}` : _storySameSeasonGuide}；近期世界动态或新闻已有该角色近况时顺势衔接，不与既有事实冲突`;
})();
const _storyArcPendingPlotLine = (() => {
  if (!_emitPlot || !_storyArcPendingEffective) return '';
  const sp = _storyArcPendingEffective;
  const spPrior = sp.roleName ? _collectHeroPriorArcs(sp.roleName) : { all: [], picked: [], maxSeason: 0, latest: null };
  if (sp.roleName && (spPrior.picked.length > 0 || sp.season >= 2)) {
    const spPromote = sp.season > spPrior.maxSeason || (spPrior.maxSeason === 0 && sp.season >= 2);
    const spTag = spPromote ? `第${sp.season}季${sp.season >= _storyMaxSeasons ? '·收官季' : ''}` : '同阶段续篇';
    const gapDays = spPrior.latest ? _qa.sameEraGapDays(spPrior.latest.date, _day) : null;
    const gapLabel = gapDays !== null ? _qa.formatElapsedSpan(gapDays) : '';
    const relRoot = _obj(_sd['关系列表']);
    const rk = _resolveStoryRelKey(relRoot, sp.roleName);
    const rel = rk ? _obj(relRoot[rk]) : null;
    const heroHere = Boolean(rel && rel['_隐藏'] !== true && rel['在场'] === true);
    const relSummary = _storyRelSummary(sp.roleName, false);
    const sourceClause = sp.source === '世界书'
      ? '；如果上下文尚未加载该角色原版世界书设定或 `/关系列表` 档案，禁止凭空编造过往，先以当地传闻或打听线索过渡、暂不立项'
      : (!sp.source ? '；如果上下文已加载该角色原版世界书设定，严格沿用；已有 `/关系列表` 档案时承接档案与往期结局续写；两者都缺失时先借传闻或打听线索过渡、暂不立项' : '');
    const priorIntro = spPrior.picked.length
      ? `往期回顾：${_fmtPriorArcs(spPrior.picked)}${gapLabel ? `（距上次结案${gapLabel}）` : ''}。`
      : '';
    return `剧情篇章启幕（${spTag}｜${sp.roleName}${sp.source ? `｜${sp.source}` : ''}${sp.theme ? `｜倾向：${sp.theme}` : ''}）: ${priorIntro}${relSummary ? `当前档案参考（未公开细节不强行点破）：${relSummary}。` : ''}${heroHere ? '该角色当前在场，顺势并肩开启新篇章（不强行写成异乡久别重逢）' : '以顺路重逢或近况线索汇合自然开启新篇章'}（\`起势\`→\`变局\`→\`终局\`，不套用常规委托骨架、微词条与 6 栏收益，不写入 \`/任务列表\`）；${spPromote ? _storySeasonArcGuide(sp.season) : _storySameSeasonGuide}；近期世界动态、区域词条或新闻已有该角色近况时顺势衔接，不与既有事实冲突${sourceClause}；留给 <user> 介入空间，不在同轮结案`;
  }
  const genderClause = _storyArcPickCustomGender
    ? `指定倾向未另行指定时，性别与气质按「${_storyArcPickCustomGender}」塑造`
    : `指定倾向未指定性别或年龄时，主角设定为${_storyArcPickPersona}`;
  const origGenderClause = _storyArcPickCustomGender
    ? `性别与气质按「${_storyArcPickCustomGender}」塑造，种族与出身贴合当地风土`
    : `${_storyArcPickPersona}，种族与出身贴合当地风土`;
  if (sp.roleName) {
    return _emitUpdate
      ? `剧情篇章启幕（指定世界书角色：${sp.roleName}${sp.theme ? `｜倾向：${sp.theme}` : ''}）: 上下文已有该角色原设定时贴合原设定自然启幕三拍成长弧光（不篡改过往、不写 \`/任务列表\`、不提前点破未公开隐情），未出现原设定时仅写传闻、不立项`
      : `剧情篇章启幕（待立项｜指定世界书角色：${sp.roleName}${sp.theme ? `｜倾向：${sp.theme}` : ''}）: 先核对上下文是否已有「${sp.roleName}」的原版世界书设定或 \`/关系列表\` 档案：如果已出现，贴合原设定自然启幕三拍成长弧光（\`起势\`→\`变局\`→\`终局\`，不篡改过往、不硬套原创原型、不写 \`/任务列表\`，不提前点破未公开隐情），留给 <user> 介入空间，不在同轮结案；如果上下文完全没有该角色设定，禁止凭空编造，仅在正文自然带出当地传闻或打听线索，等待后续触发原设定`;
  }
  if (sp.theme) {
    return _emitUpdate
      ? `剧情篇章启幕（原创主角｜倾向：${sp.theme}）: 以 1 位原创主角自然启幕三拍成长弧光（按指定倾向在当地西幻风土中展开；${genderClause}；由具体场面直接切入；不写 \`/任务列表\`），有隐瞒时先亮公开一面、不在首轮自曝或由旁白与选项点破，留给 <user> 介入空间`
      : `剧情篇章启幕（待立项｜原创主角｜倾向：${sp.theme}）: 在当前区域以 1 位原创主角自然启幕三拍成长弧光（\`起势\`→\`变局\`→\`终局\`；按指定倾向在当地西幻风土中展开；${genderClause}；由具体场面直接切入；不套用常规委托骨架、微词条、6 栏收益与行动笔记，不写 \`/任务列表\`），先抛出主角明面处境与初次交汇点（有隐瞒时先亮公开一面，不在首轮自曝或由旁白、选项点破），留给 <user> 介入空间，不在同轮结案`;
  }
  return _emitUpdate
    ? `剧情篇章启幕（原创主角）: 以 1 位原创主角（${origGenderClause}）自然启幕三拍成长弧光（可参考方向：${_storyArcPickArchetype.desc}；${_storyArcOrigToneRule}；不写 \`/任务列表\`），有隐瞒时先亮公开一面、不在首轮自曝或由旁白与选项点破，留给 <user> 介入空间`
    : `剧情篇章启幕（待立项｜原创主角）: 在当前区域以 1 位原创主角（${origGenderClause}）自然启幕三拍成长弧光（\`起势\`→\`变局\`→\`终局\`；可参考方向：${_storyArcPickArchetype.desc}；${_storyArcOrigToneRule}；不套用常规委托骨架、微词条、6 栏收益与行动笔记，不写 \`/任务列表\`），先抛出主角明面处境与初次交汇点（有隐瞒时先亮公开一面，不在首轮自曝或由旁白、选项点破），留给 <user> 介入空间，不在同轮结案`;
})();
const _storyArcOmenPlotLine = (() => {
  if (!_emitPlot || !_storyArcOmenEffective || !_storyArcOmen) return '';
  const so = _storyArcOmen;
  const soRoleLabel = (so.alias && so.heroName && so.alias !== so.heroName)
    ? `${so.alias}｜档案名：${so.heroName}`
    : (so.alias || so.heroName || '路人');
  const soPrior = so.heroName ? _collectHeroPriorArcs(so.heroName) : { picked: [] };
  const soPriorBit = soPrior.picked.length ? `；往期回顾：${_fmtPriorArcs(soPrior.picked)}` : '';
  const soSeasonTag = so.season >= 2 ? `｜第${so.season}季${so.season >= _storyMaxSeasons ? '·收官季' : ''}` : '';
  if (_storyArcOmenJustMet) {
    return `刚擦肩过客（${so.title}｜${soRoleLabel}${soSeasonTag}${so.location ? `｜${so.location}` : ''}）: ${so.hook}${soPriorBit}。本轮按 <user> 实际反应自然分流：(1) 离开、转向别处或未搭理时，自然错身断开，不尾随、不安排二次撞见，行动选项也不强行拉回；(2) 仅寒暄、闲聊或顺手帮小忙时，按轻量插曲或熟人客串处理（${_encounterAmbientGiftRule}），不升格为长线篇章，也不写入 \`/任务列表\`；(3) 仅当 <user> 主动深挖隐情、约定同行追查或事态明显扩大时，才正式立项切入三拍剧情篇章（不写入 \`/任务列表\`）`;
  }
  if (_storyArcOmenWoken) {
    const absHint = _storyRelAbsentHint(so.heroName);
    const crossLocBit = so.location && !so.sameRegion
      ? '；当前已不在初遇地点，如果合理可按对方动向或驿路线索在当前区域自然重逢，或先借当地风声引出踪迹'
      : '';
    const absHintBit = absHint ? `；后台档案参考（仅作衔接依据，未公开隐情不可提前点破）：${absHint}` : '';
    const seasonGuideBit = so.season >= 2 ? `；${_storySeasonArcGuide(so.season)}` : '';
    return `重逢启幕（${so.title}｜${so.rank}级｜${soRoleLabel}${soSeasonTag}｜初遇：${so.location || '先前区域'}）: ${so.hook}${soPriorBit}${crossLocBit}${absHintBit}${seasonGuideBit}。本轮顺接先前擦肩记忆，正式启幕三拍成长弧光（\`起势\`→\`变局\`→\`终局\`，不写入 \`/任务列表\`），留给 <user> 介入空间，不在同轮结案`;
  }
  return `剧情前兆（${so.title}｜${so.rank}级｜${so.heroName || '未知人物'}${soSeasonTag}${so.location && !so.sameRegion ? `｜${so.location}` : ''}）: ${so.hook}${soPriorBit}（仅作背景风声或顺路偶遇，供 <user> 自主决定是否介入；<user> 休整或无意深入时不强行拉入，不写入 \`/任务列表\`）`;
})();
const _encounterPlotLine = (() => {
  if (!_emitPlot || !_encounterKind) return '';
  if (_encounterKind === 'town_reunion' && _storyReunionTarget) {
    const rt = _storyReunionTarget;
    const seasonTag = `第${rt.nextSeason}季${rt.nextSeason >= _storyMaxSeasons ? '·收官季' : ''}`;
    const reunionTone = `展现该角色独自前行后的新处境与变化（不重复旧困境，${rt.nextSeason >= _storyMaxSeasons ? '后续正式启幕时将作为收官季展开，' : ''}走向保持开放）`;
    return `旅途擦肩（老熟人重逢｜${seasonTag}｜${rt.hero}）: 距上次分别已过${rt.elapsedLabel}，在当前异乡场所与曾分道独行的「${rt.hero}」自然重逢。往期回顾：${rt.priorText}${rt.relHint ? `；当前档案参考（未公开细节不强行点破）：${rt.relHint}` : ''}。${reunionTone}；近期世界动态、区域词条或新闻已有该角色近况时顺势衔接，不与既有事实冲突。结尾留出寒暄后各自告辞的空间（仅寒暄或顺手小忙视为熟人客串，不强行求助、绑定同行或拉成长篇），不写入 \`/任务列表\`；文末有行动选项时，至多 1~2 项涉及该重逢，其余保持 <user> 原本动向`;
  }
  if (_encounterKind === 'town_passerby') {
    const origGenderClause = _storyArcPickCustomGender
      ? `性别与气质按「${_storyArcPickCustomGender}」塑造，种族与出身贴合当地风土`
      : `${_storyArcPickPersona}，种族与出身贴合当地风土`;
    return `旅途擦肩（原创过客）: 当前处于当地日常或旅途间隙，顺着当下场所自然安排 1 位原创过客（${origGenderClause}）擦肩；可参考方向：${_storyArcPickArchetype.desc}；${_storyArcOrigToneRule}。只借可见装扮、随身物件或 1~2 句顺口交谈留下记忆点，有隐瞒时先亮表面身份、不急于报出全名或隐情；结尾自然收住或错开，留出让 <user> 随时离开的空间，不强行求助或绑定同行，不写入 \`/任务列表\`。如果预设在正文后输出行动选项，至多 1~2 项涉及该过客，其余选项保持 <user> 原本的日常或旅途动向，禁止借其他角色视角安排跨场二次撞见，也不得在选项中泄露未公开姓名或隐情`;
  }
  if (_encounterKind === 'town_scene' || _encounterKind === 'wild_scene') {
    const isWildSc = _encounterKind === 'wild_scene';
    const sparkPool = isWildSc ? _encounterWildSparks : _encounterTownSparks;
    const sparkIdx = (Math.floor(_encPickRoll * sparkPool.length) + _storySwipeOffset) % sparkPool.length;
    const spark = sparkPool[sparkIdx] || sparkPool[0];
    return `旅途偶遇（${isWildSc ? '野外场景奇遇' : '城镇轻奇遇'}）: 当前处于${isWildSc ? '野外赶路或探索间隙，顺着当地地貌与生态' : '当地日常间隙，顺着当下场所'}自然安排 1 处轻量场景奇遇（侧重方向：${spark}）；只呈现眼前可见的景物、痕迹或小插曲，不预设长线主角、不强行求助或绑定同行，本轮不写入 \`/任务列表\` 与任务情报板，不套用委托骨架、微词条与收益表。<user> 绕开时自然略过；${_encounterAmbientGiftRule}；仅当 <user> 主动深挖且事态明显扩大时，后续再转为正式委托。文末有行动选项时，至多 1~2 项涉及该插曲，其余保持 <user> 原本的${isWildSc ? '行进或探索' : '日常或旅途'}动向`;
  }
  return '';
})();
const _storyArcRewardClause = _qbRewardScale === 'generous'
  ? '阶段收获按实际战利品、秘藏、渠道或人情自然结算（遵循同级委托基准与委托人或势力财力）；仅完整走完终局并达成高完成度结局时，终局核心单件品质可+1 档、最高神话，禁止生成「唯一」品质及声望、经验、积分等虚构数值'
  : '阶段与终局收获按实际战利品、秘藏、渠道或人情自然结算（严格按原等级 D普通/C优良/B稀有/A史诗/S传说封顶，总值与来源匹配事件规模与势力财力），禁止生成「唯一」品质及声望、经验、积分等虚构数值';
const _storyArcSourceRule = (src) => (src === '世界书'
  ? '世界书既有角色严格沿用原设定：禁止编造原设定不存在的血仇、隐藏血缘或硬套原创原型；背景完整的角色从原有身份、目标与势力矛盾自然展开三拍弧光，日常或设定较轻的同伴不篡改过往、以当地外部风波考验立场，高位定型强者仅围绕旧局清算或理念抉择展开；不随意令原版核心角色死亡（<user> 主动走极端敌对路线除外）；分道后优先在角色原属势力范围或相邻城镇重逢；如果原版自带冲突 `<event>` 直接礼让，不与 50/100 档羁绊冲突'
  : '原创主角按当地风土自由塑造，命运走向随经历与 <user> 的影响自然分流（圆梦成长、并肩挚友、现实妥协、反英雄或分道都可以）；终局以区域或世界词条记录后续格局变化');
const _storyArcStagePaceMap = {
  '起势': '确立主角眼前处境、明面动向与行事习惯，推进至少一处实际进展或初步默契，同时显露前方关键阻力或悬念，未明言的隐情自然留白、不急于一次说破',
  '变局': '主角原有做法因变故或强敌受挫、付出代价或信念动摇，逼出新的破局思路与艰难取舍，避免只靠打退敌人草率过关或反复停滞',
  '终局': '收束前期伏笔与 <user> 带来的影响，由主角亲自作出最终抉择并承担后果，以具体行动印证蜕变、坚守或归宿，核心风波落定后直接收尾，不临时引入缺乏铺垫的新反派或幕后主使',
};
const _storyArcStagePaceHint = (_storyArcEffectiveActive && !_storyArcEffectiveActive.pendingWrap)
  ? (_storyArcStagePaceMap[_storyArcEffectiveActive.stage] || '')
  : '';
const _storyArcDiaryContinueHint = (() => {
  if (!_emitUpdate || !_storyArcEffectiveActive || !_storyArcDiaryMeta) return '';
  const idx = _storyArcDiaryMeta.idx;
  const sequelItem = { '日期': _day, '标签': '<2~4字阶段标签，如变局/终局>', '心情': '<2~6字心情>', '正文': '<120~200字续篇正文>' };
  const patch = _storyArcDiaryMeta.hasSequelArr
    ? JSON.stringify({ op: 'insert', path: `/事件/任务情报板/任务日记/${idx}/续篇/-`, value: sequelItem })
    : JSON.stringify({ op: _storyArcDiaryMeta.hasSequelKey ? 'replace' : 'insert', path: `/事件/任务情报板/任务日记/${idx}/续篇`, value: [sequelItem] });
  const nodeHint = _storyArcDiaryMeta.lastNode ? `最近已记：${_storyArcDiaryMeta.lastNode}；` : '';
  return `日记续写索引：${idx}（${nodeHint}续写Patch：${patch}）`;
})();
const _saRelBgTail = (() => {
  if (!_emitUpdate || !_storyArcEffectiveActive) return '';
  const sa = _storyArcEffectiveActive;
  if (sa.stage !== '终局' && !sa.pendingWrap) return '';
  const relRoot = _obj(_sd['关系列表']);
  const rk = _resolveStoryRelKey(relRoot, sa.hero.name);
  if (!rk || _isStoryHeroDeparted(rk)) return '';
  const rel = _obj(relRoot[rk]);
  if (!Object.keys(rel).length || rel['_隐藏'] === true) return '';
  const ptr = _escPtr(rk);
  const hasBgProp = Object.prototype.hasOwnProperty.call(rel, '背景故事');
  const hasBg = hasBgProp && Boolean(_txt(rel['背景故事']).trim());
  return hasBg
    ? `；并在保留原有内容的前提下，用 \`replace\` 向 \`/关系列表/${ptr}/背景故事\` 末尾追加 1 句本次经历、变化或后续去向`
    : `；并用 \`${hasBgProp ? 'replace' : 'insert'}\` 向 \`/关系列表/${ptr}/背景故事\` 写入 1 句本次经历、变化或后续去向`;
})();
const _storyArcHasBgUpdate = Boolean(_saRelBgTail);
const _storyArcUpdatePatchGuide = (() => {
  if (!_emitUpdate || !_storyArcHasAnyUpdateWork) return '';
  const parts = [];
  if (_storyArcEffectiveActive) {
    const sa = _storyArcEffectiveActive;
    const baseDone = {
      id: sa.id,
      '标题': sa.title,
      '主角名': sa.hero.name,
      '来源': sa.hero.source,
      '季数': sa.season,
      '地点': _region.name || sa.location || '',
    };
    if (sa.pendingWrap) {
      const doneItem = { ...baseDone, '结局': '<20~45字自然分道或收束结局，附后续去向>', '结案日': _day, '结案消息数': _curTurnBase };
      const donePatch = _storyArcHasCompletedArr
        ? JSON.stringify({ op: 'insert', path: '/事件/任务情报板/剧情/已完结/-', value: doneItem })
        : JSON.stringify({ op: _storyArcHasCompletedKey ? 'replace' : 'insert', path: '/事件/任务情报板/剧情/已完结', value: [doneItem] });
      parts.push(`本轮收到「自然收束」信号：在正文中自然写出与「${sa.hero.name}」分道或淡出，同轮执行 \`{ "op": "remove", "path": "/事件/任务情报板/剧情/进行中" }\` 并追加归档 ${donePatch}${_saRelBgTail}`);
    } else {
      const doneItem = { ...baseDone, '结局': '<20~45字终局定格与后续去向>', '结案日': _day, '结案消息数': _curTurnBase };
      const donePatch = _storyArcHasCompletedArr
        ? JSON.stringify({ op: 'insert', path: '/事件/任务情报板/剧情/已完结/-', value: doneItem })
        : JSON.stringify({ op: _storyArcHasCompletedKey ? 'replace' : 'insert', path: '/事件/任务情报板/剧情/已完结', value: [doneItem] });
      parts.push(`常规推进仅按需用 \`replace\` 更新 \`/事件/任务情报板/剧情/进行中\` 下有变动的子键（\`主角/姓名\`与\`主角/身份\`仅在公开身份变化或揭晓时更新、\`主角/印象\` ≤50 字、\`现状\` ≤90 字、\`地点\`、\`分道\`、\`更新日\`）；达成跨拍条件（\`起势\`→\`变局\`→\`终局\`）时同步 \`replace /事件/任务情报板/剧情/进行中/阶段\` 并将刚结束一拍浓缩为 1 句（40~65 字）\`insert\` 追加至 \`/事件/任务情报板/剧情/进行中/纪要/-\`（或首次建数组）`);
      if (_storyArcAwayDue) {
        parts.push(`本轮触发分道演进（已分道满 ${_storyAwayAdvanceDays} 日）：即使正文未直接见面，结合设定推进主角独自行动后的局势与心态，更新 \`现状\`、\`主角/印象\` 与 \`更新日\`（${_day || '当前日期'}），${sa.stage === '终局' ? '处于终局且彻底失控时可独自落幕并按下方终局结案归档' : '起势与变局不判失败、不移除进行中'}；荒野或隔绝环境不强行安排信使`);
      }
      parts.push(`终局正式落幕时：执行 \`{ "op": "remove", "path": "/事件/任务情报板/剧情/进行中" }\` 并归档 ${donePatch}，同轮至少写入 1 条区域或世界词条记录主角归宿与格局变动，并按当前奖励尺度结算终局回报${_saRelBgTail}`);
      if (_storyArcDiaryContinueHint) parts.push(_storyArcDiaryContinueHint);
    }
  } else if (_storyArcPendingEffective) {
    const sp = _storyArcPendingEffective;
    const spPrior = sp.roleName ? _collectHeroPriorArcs(sp.roleName) : { all: [] };
    const isOldHero = Boolean(sp.roleName && (spPrior.all.length > 0 || sp.season >= 2));
    const targetSource = !sp.roleName
      ? '原创'
      : (sp.source || (isOldHero ? '<世界书|原创>' : '世界书'));
    const targetObj = {
      id: _storyArcNewId,
      '标题': '<4~8字篇章名，取核心物件、人物称谓或旅途短语，不拼「的/与/和」，不写单场琐事或隐情>',
      '等级': '<C~S>',
      '阶段': '起势',
      ...(sp.season >= 2 ? { '季数': sp.season } : {}),
      '地点': _region.name || '<当前区域>',
      '更新日': _day || '<当前日期>',
      '主角': { '姓名': sp.roleName || '<主角名，无隐瞒时同 /关系列表 键名，有隐瞒时写对外化名或称呼>', '来源': targetSource, '身份': '<6~16字外人可见称呼或装扮，有隐瞒时只写表面身份>', '执念': '<≤50字贯穿全篇的核心目标与主要阻碍（性格短板、经验局限、认知偏差或现实牵绊）>', '印象': '（≤50字，对 <user> 的初印象）' },
      '现状': '<≤90字当前风波、对手或奇遇及眼前的转机与抉择>',
      '纪要': [],
      '分道': false,
      '待收束': false,
    };
    const activePatch = JSON.stringify({ op: _storyArcHasActiveKey ? 'replace' : 'insert', path: '/事件/任务情报板/剧情/进行中', value: targetObj });
    const clearOmenOnStart = _storyArcHasOmenKey && !_storyArcNeedClearOmen;
    if (sp.roleName && sp.source === '原创') {
      parts.push(`收到围绕往季原创主角「${sp.roleName}」的续开预约${sp.theme ? `（倾向：${sp.theme}）` : ''}：本轮在当前区域立项并写入 ${activePatch}，同步执行 \`{ "op": "remove", "path": "/事件/任务情报板/剧情/待开启" }\`${clearOmenOnStart ? ' 及 `{ "op": "remove", "path": "/事件/任务情报板/剧情/前兆" }`' : ''}`);
    } else if (sp.roleName && isOldHero && !sp.source) {
      parts.push(`收到围绕往季主角「${sp.roleName}」的续开预约${sp.theme ? `（倾向：${sp.theme}）` : ''}：如果上下文已有该角色原版世界书设定或 \`/关系列表\` 档案，本轮正式立项写入 ${activePatch}（\`来源\` 按是否命中原版世界书设定填 \`世界书\` 或 \`原创\`），并执行 \`{ "op": "remove", "path": "/事件/任务情报板/剧情/待开启" }\`${clearOmenOnStart ? ' 及 `{ "op": "remove", "path": "/事件/任务情报板/剧情/前兆" }`' : ''}；否则保留 \`待开启\``);
    } else if (sp.roleName) {
      parts.push(`收到围绕角色「${sp.roleName}」的启幕预约${sp.theme ? `（倾向：${sp.theme}）` : ''}：如果上下文已有该角色原版世界书设定或 \`/关系列表\` 档案，本轮正式立项写入 ${activePatch}，并执行 \`{ "op": "remove", "path": "/事件/任务情报板/剧情/待开启" }\`${clearOmenOnStart ? ' 及 `{ "op": "remove", "path": "/事件/任务情报板/剧情/前兆" }`' : ''}；没有原设定时不立项、保留 \`待开启\``);
    } else {
      parts.push(`收到原创剧情篇章启幕预约${sp.theme ? `（倾向：${sp.theme}）` : ''}：本轮按上文剧情启幕设定在当前区域立项并写入 ${activePatch}，同步执行 \`{ "op": "remove", "path": "/事件/任务情报板/剧情/待开启" }\`${clearOmenOnStart ? ' 及 `{ "op": "remove", "path": "/事件/任务情报板/剧情/前兆" }`' : ''}`);
    }
  } else if (_storyArcOmenEffective) {
    const om = _storyArcOmen;
    const initObj = {
      id: om.id || _storyArcNewId,
      '标题': om.title,
      '等级': om.rank || 'B',
      '阶段': '起势',
      ...(om.season >= 2 ? { '季数': om.season } : {}),
      '地点': _region.name || om.location || '<当前区域>',
      '更新日': _day || '<当前日期>',
      '主角': { '姓名': om.heroName || '<主角名，无隐瞒时同 /关系列表 键名，有隐瞒时写对外化名或称呼>', '来源': om.source || '<世界书|原创>', '身份': '<6~16字外人可见称呼或装扮，有隐瞒时只写表面身份>', '执念': '<≤50字贯穿全篇的核心目标与主要阻碍（性格短板、经验局限、认知偏差或现实牵绊）>', '印象': '（≤50字，对 <user> 的初印象）' },
      '现状': '<≤90字当前风波、对手或奇遇及眼前的转机与抉择>',
      '纪要': [],
      '分道': false,
      '待收束': false,
    };
    const activePatch = JSON.stringify({ op: _storyArcHasActiveKey ? 'replace' : 'insert', path: '/事件/任务情报板/剧情/进行中', value: initObj });
    const srcHint = !om.source ? '（`来源` 按上下文是否命中原版世界书设定填 `世界书` 或 `原创`）' : '';
    if (_storyArcOmenWoken) {
      parts.push(`擦肩前兆「${om.title}」已被唤醒并顺接启幕：本轮正式立项写入 ${activePatch}${srcHint} 并执行 \`{ "op": "remove", "path": "/事件/任务情报板/剧情/前兆" }\``);
    } else if (_storyArcOmenJustMet) {
      parts.push(`擦肩过客「${om.title}」仅在 <user> 主动深挖隐情、约定同行追查或事态明显扩大时正式立项：写入 ${activePatch}${srcHint} 并执行 \`{ "op": "remove", "path": "/事件/任务情报板/剧情/前兆" }\`；离开、未搭理或仅顺手轻帮、寒暄客串收尾时不立项、不改动 \`/关系列表\`，保持 \`前兆\` 不变`);
    } else {
      parts.push(`前兆「${om.title}」在 <user> 明确介入并触发启幕当轮正式立项：写入 ${activePatch}${srcHint} 并执行 \`{ "op": "remove", "path": "/事件/任务情报板/剧情/前兆" }\`（未介入时保持前兆不变）`);
    }
  }
  if (_encounterKind === 'town_reunion' && _storyReunionTarget) {
    const rt = _storyReunionTarget;
    const omenObj = {
      id: _storyArcNewId,
      '标题': '<4~8字篇章名，取核心物件、地点或人物短语，不拼「的/与/和」，不点破隐情>',
      '等级': '<C~S>',
      ...(rt.source ? { '来源': rt.source } : {}),
      '形态': '擦肩',
      '季数': rt.nextSeason,
      '主角名': rt.hero,
      '称呼': rt.hero,
      '地点': _region.name || '<当前区域>',
      '引子': '<40~75字本次异乡重逢的可见近况与当下状态，不点破暗中隐情>',
      '特征词': ['<2~4字可见外貌或物件词>', '<2~4字可见特征词>'],
      '消息数': _curTurnBase,
      '锁定': false,
    };
    const omenPatch = _hasStoryArcNode
      ? JSON.stringify({ op: _storyArcHasOmenKey ? 'replace' : 'insert', path: '/事件/任务情报板/剧情/前兆', value: omenObj })
      : JSON.stringify({ op: 'insert', path: '/事件/任务情报板/剧情', value: { '前兆': omenObj } });
    parts.push(`本轮正文安排老熟人「${rt.hero}」异乡重逢出场后，写入轻量擦肩前兆 ${omenPatch}（仅写前兆，不提前创建进行中档案、不写入 \`/任务列表\`；如果本轮未安排重逢出场，跳过写入）`);
  } else if (_encounterKind === 'town_passerby') {
    const omenObj = {
      id: _storyArcNewId,
      '标题': '<4~8字篇章名，取核心物件、地点或人物短语，不拼「的/与/和」，不点破隐情>',
      '等级': '<C~S>',
      '来源': '原创',
      '形态': '擦肩',
      '主角名': '<原创主角名，有隐瞒时写对外化名或称呼>',
      '称呼': '<3~8字正文可见称呼或装扮，不点破未公开真名>',
      '地点': _region.name || '<当前区域>',
      '引子': '<40~75字正文可见擦肩经过、随身细节与初印象，不点破暗中隐情>',
      '特征词': ['<2~4字可见外貌或物件词>', '<2~4字可见特征词>'],
      '消息数': _curTurnBase,
      '锁定': false,
    };
    const omenPatch = _hasStoryArcNode
      ? JSON.stringify({ op: _storyArcHasOmenKey ? 'replace' : 'insert', path: '/事件/任务情报板/剧情/前兆', value: omenObj })
      : JSON.stringify({ op: 'insert', path: '/事件/任务情报板/剧情', value: { '前兆': omenObj } });
    parts.push(`本轮正文安排原创过客擦肩出场后，写入轻量擦肩前兆 ${omenPatch}（仅写前兆，不提前创建进行中档案、不写入 \`/任务列表\`；如果本轮未安排该过客出场，跳过写入）`);
  } else if (_storyArcNeedClearOmen) {
    parts.push(`清理未锁定旧前兆：执行 \`${_storyArcClearOmenPatch}\``);
  }
  return parts.join('；');
})();

const _microFairPlayRule = '所有影响圆满结案的微词条门槛不得设为未提前告知的隐性条件，按下方各条「机制门槛」在接取、进场或行动前呈现对应约定、迹象、破绽或现场状况后再判定结案；多人协作时，常规与明面门槛可由同行伙伴、领队或对应成员按职责分工处理（隐藏破绽在 <user> 主动追问或委托后再核查），不要求全由 <user> 亲自承担';
const _stepPaceRule = '只限制叙述跨度，不限制 <user> 行动空间：单轮只推进 1 个场面或行动节点，出现新障碍、阻拦、疑点或抉择口就停下（不自造障碍又当轮解开，不先演完再问）。初遇、接取或首次前往现场时，只写到接洽、谈妥条件，或初遇阻拦、抵达入口察觉异常，不连跨场景进入内部查出核心物证或揭开 `幕后真相`；没有针对性追问或实地撞见矛盾前，委托人及其他 NPC 按 `幕后真相` 中各自的知情范围与立场行动（不知情方按表面认知与性格行事，不无故心虚遮掩或阻挠查证；知情或隐瞒方只流露微弱破绽），不主动点名嫌疑人，也不主动找出、出示或点明隐藏破绽与关键物证。<user> 未明示前往时不代写跨地点转场；只写动身、前往或点名目的地不构成连续推进授权，未写明的中间动作与进场后结果不代写；仅当 <user> 明确要求连续推进、直接动手或现场紧急时，顺势推进到首个新障碍或代价显现；但核心真相或关键障碍已当面查实、<user> 转入交接或返程时，可合并常规搬运与返程直达交付结算现场。正文只客观写出可见、可听的异常现象与言行出入，不代写 <user> 的精细观察、心理推理或主动起疑，保持 <user> 原有的性格、粗细心程度与注意范围；不强迫将 <user> 设为唯一主导者：同行伙伴、关联 NPC 与团队成员按职级与专长自主处理常规决策、分派、交涉与善后（不代演 <user> 言行）；但面对暗中伪装或未暴露破绽，同行伙伴在正文里只流露符合身份的轻度神态或泛泛直觉，在 <user> 主动追问、提醒或委托后再展开细查；<user> 处于普通随员或非指挥岗位时，领队与各岗位成员按常规编制运作，不越级征询 <user> 意见，不把超出职权的带队指挥、核心决策或机密核对派给 <user>，也不把多线事务同时交给 <user> 一人，只按实际岗位安排具体细节分工。如果预设在正文后输出行动选项（含队友或 NPC 视角及下一场景转场选项），选项与选项思考只按公开目标、明面局势、<user> 已主动关注的事项及既有性格编写；不引用后台 `幕后真相`、`机制门槛` 与未兑现 `[□]` 或已错失 `[✕]` 非货币项，在 <user> 主动关注、追问、委托核查或已查实前，不把正文留白的异常细节、可疑举动或隐蔽地点单独列为盘查、质问、追查或转场选项，也不通过队友或 NPC 视角聚焦这类留白，不跳过查证直接给出破局方案';
const _twistBeatNeutral = `${_qbHasStoryActive ? '剧情与本地主线' : '本地主线'}按 \`预期收益\` 累计已结算份额（已兑现与已失效合计，栏位高价值在前、基础在后）控制节奏：${_qbHasStoryActive ? '剧情任务围绕跨城多方动态博弈' : '围绕任务目标与各方立场'}自然推进，不预设固定线性步骤或唯一解法，允许 <user> 凭借策略、情报或实力提前解决核心矛盾（含直接追问、求助旁人或由同行伙伴分担处理）；初段先发后排基础或中坚报酬并埋下可回收细节，终局按达成度结算第 1 栏核心奖励并按 \`真相\` 承接后果或取舍；不临时引入缺乏铺垫的反派或万能解法`;
const _twistBeatPositive = `${_qbHasStoryActive ? '剧情与本地主线' : '本地主线'}按 \`预期收益\` 累计已结算份额（已兑现与已失效合计，高价值在前、基础在后）正面推进，按公开委托目标与实情解决事态并结算对应奖励，不设隐瞒与暗中疑点，终局不临时引入缺乏铺垫的反派或万能解法`;
const _activeHasMysterySk = _activeSkeletons.some((sk) => sk.mystery || sk.group === 'mystery');
const _twistBeatLine = _activeSkeletons.length > 0
  ? (_activeHasMysterySk
    ? `当前主线围绕${_qbHasStoryActive ? '跨城多方动态博弈' : '各方立场与线索'}自然演化（不预设固定线性步骤或唯一解法，允许 <user> 凭借策略、情报或实力提前解决核心矛盾，含直接追问、求助旁人或由同行伙伴分担处理，存在隐情时不由单方 NPC 初次接触就直接说破）；按 \`预期收益\` 累计已结算份额控制节奏；当前活跃骨架：${_activeSkeletons.map((sk) => sk.beatDesc).join('；')}；不临时引入缺乏铺垫的反派或万能解法`
    : `当前主线围绕既定目标推进（${_qbHasStoryActive ? '剧情任务按跨城局势演化，' : ''}不预设固定线性步骤或唯一解法，允许 <user> 凭借实力、协作或策略解决矛盾，含直接追问、求助旁人或由同行伙伴分担处理）；按 \`预期收益\` 累计已结算份额控制节奏；当前活跃骨架：${_activeSkeletons.map((sk) => sk.beatDesc).join('；')}；不临时引入缺乏铺垫的反派或万能解法`)
  : (_hasPlainAftershock && !_hasLegacyNonAftershock ? _twistBeatPositive : _twistBeatNeutral);
const _hasMysteryActive = _activeSkeletons.some((sk) => sk.mystery);
const _allowedAftershockHosts = _skeletonDefs.filter((sk) => sk.aftershockHost && _isSkeletonAllowed(sk));
const _aftershockHostTagsText = (_allowedAftershockHosts.length ? _allowedAftershockHosts : _skeletonDefs.filter((sk) => sk.aftershockHost))
  .map((sk) => `【${sk.tag}】`).join('/');
const _aftershockBannedMicrosText = _microDefs.filter((m) => m.aftershockBanned).map((m) => `[${m.tag}]`).join('/');
const _genPrefRuleText = (() => {
  if (!_qbNeedGen || !_hasCustomGenPrefs) return '';
  const parts = [];
  if (_preferGroupNames.length) {
    parts.push(_qbWildRescan
      ? `偏好「${_preferGroupNames.join('、')}」（本轮本地主线已优先推荐，支线机遇也优先贴合该风格）`
      : `偏好「${_preferGroupNames.join('、')}」（本地主线已优先推荐；支线任务优先安排 1~2 条贴合该风格的直接委托）`);
  }
  const hasAsStage2InFlight = _hasActiveAftershockStage2 || (_dueLead && _dueLead.kind === '假象余震');
  const hasMysteryMicroInRecs = [..._localRecCombos, ...(_aftershockHostCombo ? [_aftershockHostCombo] : [])]
    .some((c) => (c.micros || []).some((m) => m.group === 'mystery'));
  if (_prefNoMystery) {
    parts.push(
      (_qbWildRescan
        ? '当前已关闭悬疑交涉，本轮新建的野外机遇按明面目标直截了当推进，没有实证时按寻常事故、利益或冲突处理，禁止擅自改写为雇主骗局、幕后黑手或连环查案（<user> 主动承接或发起的潜行刺杀、黑市交易或劫掠行动按原意图直接推进，不生硬美化或改写成误会）'
        : '当前已关闭悬疑交涉，本轮新建的本地委托与支线按明面目标直截了当推进，没有实证时按寻常事故、利益或冲突处理，禁止擅自改写为雇主骗局、幕后黑手或连环查案（<user> 主动承接或发起的潜行刺杀、黑市交易或劫掠行动按原意图直接推进，不生硬美化或改写成误会）')
      + (hasMysteryMicroInRecs ? '；其中保留的侦察或交涉微词条仅作为明面行动手法，不借此引出假委托或幕后阴谋' : '')
      + (hasAsStage2InFlight ? '；正在推进的【假象余震二段】与因果引爆追查除外' : ''),
    );
  }
  const otherOffNames = _prefNoMystery
    ? _offGroupNames.filter((name) => name !== _prefGroupLabels.mystery)
    : _offGroupNames;
  if (otherOffNames.length) {
    const bypassHostInOff = _aftershockHostCombo && !_isSkeletonAllowed(_aftershockHostCombo.sk);
    parts.push(
      `当前已停用「${otherOffNames.join('、')}」主轴风格`
      + (bypassHostInOff ? '（稀缺伏笔槽推荐宿主除外）' : ''),
    );
  }
  return parts.join('；');
})();
const _sideFocusKinds = [];
if (_prefGroupModes.combat !== 'off' && _hasAllowedSkInGroup('combat')) _sideFocusKinds.push('正面强攻');
if (_prefGroupModes.craft !== 'off' && _hasAllowedSkInGroup('craft')) {
  if (_skeletonDefs.some((sk) => (sk.tag === '珍稀采集' || sk.tag === '活体驯养') && _isSkeletonAllowed(sk))) {
    _sideFocusKinds.push('素材采集');
  }
  if (_skeletonDefs.some((sk) => (sk.tag === '打造试制' || sk.tag === '工程修筑' || sk.tag === '重振产业') && _isSkeletonAllowed(sk))) {
    _sideFocusKinds.push('工坊打造');
  }
}
if (_prefGroupModes.mystery !== 'off' && _hasAllowedSkInGroup('mystery')) _sideFocusKinds.push('查访交涉');
_sideFocusKinds.push('日常跑腿');
const _sideExploreText = (_prefGroupModes.explore === 'off' || !_hasAllowedSkInGroup('explore')) ? '' : '或短途探索';
const _sideBaseCoverText = _sideFocusKinds.length >= 2
  ? `均衡涵盖${_sideFocusKinds.slice(0, -1).join('、')}与${_sideFocusKinds[_sideFocusKinds.length - 1]}`
  : `以${_sideFocusKinds[0]}为主`;
const _sideCoverText = !_hasCustomGenPrefs
  ? (_qbFocus
    ? '优先贴合上方立场视角、关注方向与 <user> 专长自由发挥（不堆砌同类采集或跑腿）'
    : '不限品类，结合上方立场视角、当地风土与独立切面自由取材（不堆砌同类采集或跑腿）')
  : ((_qbStance === 'underworld' || _qbFocus)
    ? `优先贴合上方立场视角、关注方向与 <user> 专长（可按需取材自${_sideFocusKinds.join('、')}，不必凑齐全部品类）`
    : (_qbStance === 'auto'
      ? `${_sideBaseCoverText}（如果 <user> 偏地下、反派或特定专长，按上方立场视角取材，不必凑齐全部品类）`
      : _sideBaseCoverText));
const _rhythmLocalText = _twistBeatLine === _twistBeatPositive
  ? '正面推进'
  : (_hasMysteryActive ? '推进中含 1 次偏差或取舍' : (_activeSkeletons.length > 0 ? '按所选骨架收束' : '按任务目标与实情收束'));
const _evolveStopTail = '；核心矛盾已查实或现场已平息后，不再制造新变故、无根据疑点、新中间人或押金、堵路、锁门等障碍拖延交接返程；既定目标或单次交付完成后直接结案，清算剩余有效收益，不以还有未发栏位、仍有后续或增设多重钥匙封印为由强行续段或追加同类委托';
const _evolveRuleLine = (_hasMysteryActive
  ? `按 <user> 介入顺序依据各方诉求与 \`真相\` 实时演化（提前查证、站队或改变原有局势都会真实改写后续反应${_qbHasStoryActive ? '与跨地态势' : ''}）；交涉破裂、潜入暴露或击杀关键 NPC 时不阻断推进、不靠巧合化解，情报转入遗物、地下渠道或敌对势力，改走高代价替代路径；关键矛盾未解时不草率完结，不合并多条主线一战收尾`
  : (_twistBeatLine === _twistBeatPositive
    ? '按 <user> 介入顺序围绕公开目标与实情正面演化；交涉破裂、潜入暴露或击杀关键 NPC 时不阻断推进、不靠巧合化解，线索与途径转入遗物、备选路径或第三方，改走高代价替代路径；既定目标未落实时不草率完结，不合并多条主线一战收尾'
    : (_activeSkeletons.length > 0
      ? '按 <user> 介入顺序围绕各方诉求、所选骨架与 `真相` 实时演化（站队、周旋或提前解决核心矛盾都会真实改写后续局势）；交涉破裂、潜入暴露或击杀关键 NPC 时不阻断推进、不靠巧合化解，情报与途径转入遗物、地下渠道或竞争方，改走高代价替代路径；关键矛盾未落实时不草率完结，不合并多条主线一战收尾'
      : '按 <user> 介入顺序围绕各方诉求、既定目标与 `真相` 实时演化（站队、周旋或提前解决核心矛盾都会真实改写后续局势）；交涉破裂、潜入暴露或击杀关键 NPC 时不阻断推进、不靠巧合化解，情报与途径转入遗物、地下渠道或竞争方，改走高代价替代路径；关键矛盾未落实时不草率完结，不合并多条主线一战收尾')))
  + _evolveStopTail;
const _showDirectorStateMeta = _hasDirector
  && (_aftershockCooldown > 0 || _validLeadCount > 0 || _interludeActive)
  && (_qbTouchBoard || _qbHasAnyActive || _qbNeedAdv || _qbClosedTitles.length > 0 || !!_dueLead);
const _keptLeads = _rawLeads.filter((ld, i) => (!_dueLead || i !== _dueLead.idx) && _isLeadActive(ld));
const _keptHasAftershock = _keptLeads.some((ld) => _txt(_obj(ld)['类型']).trim() === '假象余震');
const _remainingLeadsAfterDue = _keptLeads.length;
const _leadTitleSet = new Set(
  _rawLeads
    .filter(_isLeadActive)
    .map((ld) => {
      const raw = _txt(_obj(ld)['标题'] || _obj(ld)['任务标题'] || _obj(ld)['原标题']).trim();
      return _stripBackendTags(raw) || raw;
    })
    .filter(Boolean),
);
const _canSeedFuse = (it) => {
  if (!_emitUpdate || !_hasQb || !it.accepted || !it.fuseInfo) return false;
  if (_hasAftershockSecondTag(it.truth) || _hasAftershockSecondTag(it.title)) return false;
  if (it.fuseInfo.isAftershock && it.lostCount > 0) return false;
  if (_leadTitleSet.has(_stripBackendTags(it.title) || it.title)) return false;
  if (_keptLeads.length >= 2) return false;
  if (it.fuseInfo.isAftershock && _keptHasAftershock) return false;
  return true;
};
const _seedCandidatesCount = _qbShownItems.filter(_canSeedFuse).length;
const _hasSeedAftershockCandidate = _qbShownItems.some((it) => _canSeedFuse(it) && it.fuseInfo.isAftershock);
const _canCooldownDec = (it) => {
  if (!_emitUpdate || !_hasDirector || _aftershockCooldown <= 0 || !it.accepted) return false;
  if (_canSeedFuse(it) || it.category === '支线任务') return false;
  const isAs = _hasAftershockTag(it.truth) || _hasAftershockTag(it.title) || _hasAftershockFuse(it.truth);
  return !(isAs && !_hasAftershockSecondTag(it.truth) && !_hasAftershockSecondTag(it.title));
};
const _cooldownDecCount = _qbShownItems.filter(_canCooldownDec).length;
const _needDirectorMergeNote = _emitUpdate && (
  (_seedCandidatesCount + _cooldownDecCount) >= 2
  || (!!_dueLead && (_seedCandidatesCount >= 1 || _cooldownDecCount >= 1))
  || (_seedCandidatesCount >= 1 && _keptLeads.length >= 1)
);
const _seedFuseMergeNote = _needDirectorMergeNote
  ? `；同轮多处涉及「导演状态」变更时合并写入单组不冲突 Patch，不重复覆写或移除同一路径：如果已整体移除 \`/事件/任务情报板/导演状态\`，不再为它的子路径写 Patch；多条符合留种条件的带引信任务同轮结案时合并写入同一个 \`待引爆\` 数组（连同原有未引爆留存总上限 2 条且 \`假象余震\` 至多 1 条，满额不额外追加）；只要同轮包含一阶段 \`假象余震\` 圆满留种，\`余震冷却\` 统一设为 \`${_aftershockCdBase}\`；多条非余震主线同轮正常结案且没有一阶段 \`假象余震\` 留种时，冷却按实际结案条数累计扣减（最低 \`0\`），归零且没有剩余或新增 \`待引爆\` 时直接整块 \`remove\` \`/事件/任务情报板/导演状态\``
  : '';
const _seedFuseHint = (it) => {
  if (!_canSeedFuse(it)) return '';
  const cleanTitle = _stripBackendTags(it.title) || it.title;
  const leadRegion = _txt(it.location || _region.name).trim();
  const leadObj = {
    '标题': cleanTitle,
    '类型': it.fuseInfo.kind,
    '引信': it.fuseInfo.text || '一阶段遗留物理矛盾',
    '写入日': _day,
    '触发后消息数': _msgCount + 3,
    '过期消息数': _msgCount + 13,
  };
  if (leadRegion) leadObj['区域'] = leadRegion;
  const cdVal = it.fuseInfo.isAftershock ? _aftershockCdBase : (_aftershockCooldown > 0 ? _aftershockCooldown - 1 : 0);
  const seedTail = it.fuseInfo.isAftershock
    ? '（仅一阶段圆满结案且没有失效栏位时写入，普通完成、彻底失败或放弃时不写；正文正面推进，不提前点破引信）'
    : '（仅正常完结写入，彻底失败或放弃时不写；正文正面推进，不提前点破引信）';
  if (!_hasDirector) {
    const val = it.fuseInfo.isAftershock
      ? { '余震冷却': cdVal, '待引爆': [leadObj] }
      : { '待引爆': [leadObj] };
    return `｜本轮结案留种：${JSON.stringify({ op: 'insert', path: '/事件/任务情报板/导演状态', value: val })}${seedTail}`;
  }
  const leadPatch = _hasPendingLeadsArr
    ? JSON.stringify({ op: 'insert', path: '/事件/任务情报板/导演状态/待引爆/-', value: leadObj })
    : JSON.stringify({ op: _hasPendingLeadsKey ? 'replace' : 'insert', path: '/事件/任务情报板/导演状态/待引爆', value: [leadObj] });
  if (it.fuseInfo.isAftershock || _aftershockCooldown > 0) {
    const cdPatch = JSON.stringify({
      op: _hasCooldownKey ? 'replace' : 'insert',
      path: '/事件/任务情报板/导演状态/余震冷却',
      value: cdVal,
    });
    return `｜本轮结案留种：${leadPatch} 与 ${cdPatch}${seedTail}`;
  }
  return `｜本轮结案留种：${leadPatch}${seedTail}`;
};
const _cooldownDecHint = (it) => {
  if (!_canCooldownDec(it)) return '';
  if (_needDirectorMergeNote) {
    return '｜非余震主线正常结案计入降冷却（按上方导演状态合并规则结算）';
  }
  const nextCd = Math.max(0, _aftershockCooldown - 1);
  const patch = nextCd === 0 && _remainingLeadsAfterDue === 0 && _seedCandidatesCount === 0
    ? JSON.stringify({ op: 'remove', path: '/事件/任务情报板/导演状态' })
    : JSON.stringify({ op: _hasCooldownKey ? 'replace' : 'insert', path: '/事件/任务情报板/导演状态/余震冷却', value: nextCd });
  return `｜非余震主线正常结案同步降冷却：${patch}`;
};
const _fmtMicroHint = (it, isPlotSide) => {
  if (!it.microTags || !it.microTags.length || it.category === '支线任务') return '';
  if (isPlotSide) {
    return `｜机制门槛（未满足按普通完成划除第 1 栏）：${it.microTags.map((m) => `[${m.tag}]${m.plotDesc}`).join('；')}`;
  }
  return `｜结案核对（触发时按普通完成划除第 1 栏）：${it.microTags.map((m) => `[${m.tag}]${m.updDesc}`).join('；')}`;
};
const _hasActiveTeamQuest = _qbShownItems.some((it) => !it.isEventChain
  && (it.accepted || it.intent || it.mentioned)
  && /团队|份额|分账/.test(`${it.title} ${it.formalTaskName || ''} ${(it.rewards || []).join(' ')}`));
const _teamShareBit = _hasActiveTeamQuest
  ? '；团队委托按<任务与委托规则>分账，货币按 <user> 份额结算，非货币栏位默认归 <user>'
  : '';
const _rewardScaleIsGenerous = _qbRewardScale === 'generous';
const _rewardScaleAllTail = _rewardScaleIsGenerous
  ? (_qbHasStoryActive
    ? '；仅剧情任务圆满结案时第 1 栏核心品质可+1 档、最高神话，总值与成品来源匹配委托人财力与事件规模'
    : '；品质按原等级封顶，总值与成品来源匹配委托人财力与事件规模')
  : '；品质按 D普通/C优良/B稀有/A史诗/S传说封顶，总值匹配同级基准与委托人财力，仅秘藏、缴获、工坊试制或权贵重赏可发放成品装备，按 `预期收益` 栏位具象化结算且不额外加赠';
const _sideRewardScaleTail = _rewardScaleIsGenerous
  ? '；总值匹配委托基准与委托人财力'
  : '；总值匹配委托基准与委托人财力，不发放武器、防具与饰品';
const _batchClaimRule = _emitPlot
  ? `推进已锁定或已接取任务时，在中途与结算按客观节点及时分批兑现 \`预期收益\`（到达阶段节点时按对应 \`兑现Patch\` 发放基础或中坚栏位，不积压到终局；第 1 栏核心留到结案判定：圆满达标全额兑现，未满足微词条门槛或出现客观失误按普通完成划除第 1 栏，其余未失效栏位照常发放且不以态度或常规擦伤额外克扣${_teamShareBit}${_rewardScaleAllTail}；禁止生成「唯一」品质及声望、经验、积分等虚构数值，品质与货币沿用<技能装备道具生成规则>与<经济价格指南>）`
  : '在中途与结案按客观节点及时分批兑现 `预期收益`（阶段节点按 `兑现Patch` 发放基础或中坚栏位，不积压到终局；第 1 栏核心留到结案判定：圆满达标全额兑现，未满足微词条门槛或出现客观失误按普通完成划除第 1 栏，其余有效栏位照常发放；禁止生成「唯一」品质及声望、经验、积分等虚构数值，品质与货币沿用<技能装备道具生成规则>与<经济价格指南>）';
const _sideBatchClaimRule = _emitPlot
  ? `推进已锁定或已接取支线时，按客观节点兑现 \`预期收益\`（达成公开目标如实发放，不以态度或常规擦伤克扣${_teamShareBit}${_sideRewardScaleTail}；禁止生成「唯一」品质及声望、经验、积分等虚构数值，品质与货币沿用<技能装备道具生成规则>与<经济价格指南>）`
  : '按客观节点通过 `兑现Patch` 兑现支线 `预期收益`（达成公开目标如实发放，不以态度或常规擦伤克扣；禁止生成「唯一」品质及声望、经验、积分等虚构数值，品质与货币沿用<技能装备道具生成规则>与<经济价格指南>）';
const _rewardBoundaryQualityBit = _rewardScaleIsGenerous
  ? (_qbHasStoryActive
    ? '仅剧情任务圆满结案时第 1 栏核心品质可+1 档（基础对应 D普通/C优良/B稀有/A史诗/S传说，最高神话；剧情任务中坚原等级、基础降 1 档，本地主线核心原等级、中坚降 1 档、基础降 2 档，都最低普通，支线原等级封顶）；货币与实物总值及成品来源匹配委托人财力与事件规模'
    : `品质对应 D普通/C优良/B稀有/A史诗/S传说（本地主线核心原等级、中坚降 1 档、基础降 2 档，都最低普通${_qbHasSideActive ? '，支线原等级封顶' : ''}）；货币与实物总值及成品来源匹配委托人财力与事件规模`)
  : `品质按 D普通/C优良/B稀有/A史诗/S传说封顶（${_qbHasStoryActive ? '剧情与本地主线' : '本地主线'}核心原等级、中坚降 1 档、基础降 2 档，都最低普通${_qbHasSideActive ? '，支线原等级封顶' : ''}）；货币与实物折价合计不超过同级委托基准、委托人财力与涉案利益，仅秘藏、缴获、工坊试制或权贵重赏可发放成品装备，按 \`预期收益\` 栏位具象化结算且不额外加赠`;
const _rewardBoundaryPlotRule = _qbOnlySideActive
  ? `\`预期收益\` 中已标 \`[✓]\` 不重复发放；彻底失败零新收益结案；达成公开目标如实兑现剩余有效 \`[□]\`，不得以态度或常规擦伤额外克扣${_teamShareBit}；支线按原等级封顶（D普通/C优良/B稀有），${_rewardScaleIsGenerous ? '总值匹配委托基准与委托人财力' : '总值匹配委托基准与委托人财力，不发放武器、防具与饰品'}，禁止生成「唯一」品质及声望、经验、积分等虚构数值`
  : `\`预期收益\` 中已标 \`[✓]\` 不重复发放；已标 \`[✕]\` 本任务不再发放（如果 <user> 在剧情外另行设法追回，按正常剧情判定成败）；彻底失败零新收益结案；公开主目标全部达成且本条微词条门槛全部满足（没有中途折损）时按圆满结案全额兑现剩余有效 \`[□]\`；仅达成公开主目标但明确未满足微词条门槛或出现目标损毁、证物毁灭、关键目标死亡等客观失误时，按普通完成划除第 1 栏核心奖励，其余未失效 \`[□]\` 照常发放，不得以态度或常规擦伤额外克扣${_teamShareBit}；${_rewardBoundaryQualityBit}，禁止生成「唯一」品质及声望、经验、积分等虚构数值`;
const _genRewardSpecLine = (_emitUpdate && _qbNeedGen)
  ? '每栏只写 1 个概括性独立品类与合理数量（不把两样物品并入同一栏；核心成品固定 `×1`，常规耗材 `×1~3`，禁止写入估值金额括号备注，禁止生成「唯一」品质及声望、经验、积分等虚构数值），品质与货币沿用<技能装备道具生成规则>与<经济价格指南>（基础对应 D普通/C优良/B稀有/A史诗/S传说）。总值与来源红线：任务全部货币与实物折价合计不超过同级委托基准、委托人身份与财力及涉案利益；货币至多占 1 栏且不放在本地主线第 1 栏，不与高价实物叠加满额现金（常规调停、跑腿与清剿以货币为主，其余栏位填低价补给、常规素材、折扣券、凭证或人情；秘藏、强敌或工坊重赏由核心实物占主要预算，货币只填少量尾款或不设货币栏）；团队委托按团队基准写 `团队总赏金 X（个人份额 Y）` 或 `团队总赏金 X（按人数分账）`，单人不标个人；成品装备（武器、防具、饰品）仅限高危秘藏出土、强敌缴获、工坊试制或富商、大贵族与组织高层针对高危事件的核心重赏（公会仅代发委托人出资，不替普通委托贴补高价装备），日常纠纷、民间调停与常规跑腿禁止发放成品装备；D~B 级任务一律禁止发放技能书（技能书仅 A/S 级契合势力传承的核心长线极稀缺出现，且不与成品装备叠加）。'
    + (_rewardScaleIsGenerous
      ? '低阶红线与分栏（丰厚越级）：D 级全栏最高普通，禁用武器、防具（含鞋靴与护具）、饰品与图纸；C 级全栏最高优良，禁用武器与上述防具，单人 C 级禁用饰品（满足上述来源时，C 级本地主线第 1 栏可放至多 1 件优良非攻防实用工具，不含空间装备；团队 C 级本地主线第 1 栏可放至多 1 件饰品或同阶实用工具）。本地主线（3 栏：第 1 栏原等级核心，满足来源时至多 1 件核心成品，S 级最高传说；第 2 栏降 1 档，最低普通，写材料、凭证或补给；第 3 栏降 2 档，最低普通，写货币或尾款、折扣券或人情）；支线任务（2 栏，D~B 级原等级封顶：第 1 栏写货币、素材或凭证，B 级讨伐或探索满足来源时可放 1 件同阶实用道具或实用装备；第 2 栏降 1 档，最低普通，写常规补给、零散素材、折扣券或人情）。'
      : '低阶红线与分栏（原版写实）：D 级全栏最高普通，禁用武器、防具（含鞋靴与护具）、饰品与图纸；C 级全栏最高优良，禁用武器、防具与装备图纸，单人 C 级禁用饰品（满足上述来源时，单人 C 级本地主线第 1 栏可放至多 1 件优良非攻防实用工具，不含空间装备；团队 C 级本地主线第 1 栏可放至多 1 件同阶实用工具或轻量饰品）。本地主线（3 栏：1 核心 / 2 中坚 / 3 基础）按核心原等级、中坚降 1 档、基础降 2 档（最低普通，S 级最高传说）：核心优先特制消耗品、核心素材、高权重凭证或盟约（仅满足来源与预算时可放至多 1 件成品，B 级起优先降档实用装备、同阶饰品或图纸，全任务成品装备至多 1 件）；中坚写素材、补给或调阅许可；基础写货币或尾款、基础补给、通行凭证、引荐信、折扣券或人情。支线任务（2 栏，D~B 级原等级封顶，全等级禁用武器、防具与饰品）：第 1 栏写货币、同阶素材、消耗品或凭证（B 级讨伐或探索可放至多 1 件优良非攻防实用工具）；第 2 栏降 1 档，最低普通，写基础补给、零散素材、折扣券或人情。')
    + '推进已锁定或已接取任务时按客观节点分批兑现，圆满达标全额兑现，未满足微词条门槛或出现客观失误按普通完成划除第 1 栏核心，其余有效栏位照常发放'
  : '';
const _playerRankTarget = [
  '',
  ' D~C 级',
  ' C 级',
  ' C~B 级',
  ' B~A 级',
  ' A~S 级或当地高阶',
  ' A~S 级或当地高阶',
  ' A~S 级或当地高阶',
][_playerLifeTier] || '';
const _lowTownCapBit = (!_qbWildRescan && _playerLifeTier >= 4) ? '，普通低危村镇严守当地上限' : '';
const _playerTierClause = _playerLifeTier > 0
  ? `；在上限内贴合 <user> 第 ${_playerLifeTier} 层级实力选档，优先${_playerRankTarget}${_lowTownCapBit}`
  : '；在上限内贴合 <user> 实力选档';
const _highTierChannelTail = (!_qbWildRescan && (_playerLifeTier === 0 || _playerLifeTier >= 4))
  ? '；未登记或公会、行会评级低于实力时，高阶与 S 级事务通过势力直接委托、私下托付、异象或主动探索引出'
  : '';
const _antiLowFewShotTail = (_qbShownItems.length > 0 || (!_qbWildRescan && _qbMode !== 'init'))
  ? '；新任务等级与报酬按上述规则独立选档，不受板上保留项或近期接取过的低级、低价旧任务影响'
  : '';
const _genRankGuideRule = (_emitUpdate && _qbNeedGen)
  ? `按当地世界书任务层级与危险度上限生成，未标上限时常规最高 A 级${_playerTierClause}${_highTierChannelTail}${_antiLowFewShotTail}`
  : '';
const _sideHighTierAnchor = (_playerLifeTier >= 3)
  ? '在当地上限内优先 C~B 级，避免连续生成 D 级低价委托，'
  : '';
const _ind = '';
const _tierMapText = 'D一层/C二层/B三层/A四层/S五层及以上';
const _tierGuardRule = `任务中正面敌对、阻拦、主动攻击或追杀 <user> 的角色，生命层级不得超过任务对应层级（${_tierMapText}；仅 S 级任务可出现六层神话与七层成神对手，且不提高奖励上限）；如果 <user> 主动挑衅、袭击或强闯高于本任务等级的人物与核心禁地，对方按真实生命层级反击`;
const _tierSequelRule = `${_tierGuardRule}。任务中高于对应等级的敌对角色与幕后势力只作为背景存在、幕后授意者或线索来源（不主动出面攻击），不限制高阶同伴的真实实力与独立事务；仅在 <user> 主动追查幕后牵连时，才借相关线索按「剧情追加」引出后续新任务，不以幕后仍有更大阴谋为由把局部委托一路拔高成跨国大案；<user> 停止追查或转入休整时立即收束，不无限向上串联`;
const _isolatedQuietRule = '当前处于与外界隔绝的环境，`竞速暂存` 中的 `待揭晓风声` 与隐藏折损属于后台记录，禁止提前写入正文或借信使、外界传闻、同行队友转述，回到城镇或可流通环境后再揭晓';
const _rhythmRule = _qbHasStoryActive
  ? `已接取的剧情任务跨城多线推进并错开骨架（跨区不触发恶化，连续未推进满 ${_storyAdvanceDays} 天对手或局势自行演进 1 步，有明确时限且剩余超过 14 天时放宽到 10 天，未过时限不直接判彻底失败；跨地进入新阶段时在 \`/任务列表\` 既有字段中动态刷新目标与时限说明）；本地主线从本区起步（必要时可自然延伸至邻镇或相邻区域），${_rhythmLocalText}，限时项拖过关键节点关闭最优窗口转入补救；支线限本区单点闭环直接推进，不设反转`
  : `本地主线从本区起步（必要时可自然延伸至邻镇或相邻区域），${_rhythmLocalText}，限时项拖过关键节点关闭最优窗口转入补救${_qbHasSideActive ? '；支线限本区单点闭环直接推进，不设反转' : ''}`;
const _willEmitAdvLostPatch = (it) => {
  const adv = it.advanceLoss;
  if (!adv || adv.failClose || !adv.nextLost || !adv.nextLost.length) return false;
  if (!it.isRace) return !adv.warningOnly;
  const prevLostSet = new Set(it.rewardItems.filter((r) => r.lost).map((r) => r.slot));
  const hasUnrevealedStaged = (adv.stagedLost || []).some((s) => !prevLostSet.has(s));
  if (adv.warningOnly || adv.flushOnly) return hasUnrevealedStaged;
  return true;
};
const _qbActiveStoryLocalItems = _qbShownItems.filter(
  (it) => !it.isEventChain && it.category !== '支线任务' && (it.accepted || it.intent || ((!_qbNeedResetList || (_keepStoryOnReset && it.category === '剧情任务')) && it.mentioned)),
);
const _qbAllActivePrecomputedAdv = _qbNeedAdv
  && !_qbHasFormalOnlyActive
  && _qbActiveStoryLocalItems.length > 0
  && _qbActiveStoryLocalItems.every(_willEmitAdvLostPatch);
const _lossRuleTail = _emitPlot
  ? '。标记 `[✕]` 的栏位本任务不再发放，剩余有效 `[□]` 照常兑现；如果 <user> 后续在剧情外另行设法追回对应物件，按正常剧情判定成败，不得因曾标记 `[✕]` 而强行判定失败'
  : '';
const _lossRuleBody = _qbAllActivePrecomputedAdv
  ? `仅从未兑现 \`[□]\` 栏位划除失效并按下方预抽定的 \`失效Patch\` 写入 \`/事件/任务情报板/已失效\`（已标 \`[✓]\` 不转为失效；如果本轮跳过搁置演进但正文发生实时失误，按轻重划除相应未兑现栏位）；彻底失败零新收益结案、直接移出 \`/任务列表\` 与任务情报板并写入 \`[黄/红]\` 词条，无需写 \`失效Patch\`${_lossRuleTail}`
  : (_qbHasStoryActive
    ? `剧情任务与本地主线（剧情 1 核心 / 2~3 中坚 / 4~6 基础，本地主线 1 / 2 / 3）在推进中发生失败或局势恶化时，仅从未兑现 \`[□]\` 栏位划除失效并按 \`失效Patch\` 写入 \`/事件/任务情报板/已失效\`（已标记 \`[✓]\` 不转为失效）：轻度折损划除剧情 2 栏（中坚 1 + 基础 1）或本地主线 1 栏（中坚优先）；中度折损划除剧情 2 栏或本地主线 1~2 栏（核心层尽量保留至少 1 栏）；重度折损（濒临失败转入止损）划至剧情仅留 1~2 栏、本地主线仅留 1 栏，优先剥离核心与大部分中坚，仅留基础栏位或次要补给；彻底失败将剩余 \`[□]\` 全部视为失效，零新收益结案、直接移出 \`/任务列表\` 与任务情报板并写入 \`[黄/红]\` 词条，无需更新进展或写 \`失效Patch\`${_lossRuleTail}`
    : `本地主线（1 核心 / 2 中坚 / 3 基础）在推进中发生失败或局势恶化时，仅从未兑现 \`[□]\` 栏位划除失效并按 \`失效Patch\` 写入 \`/事件/任务情报板/已失效\`（已标记 \`[✓]\` 不转为失效）：轻度折损划除 1 栏（中坚优先）；中度折损划除 1~2 栏（核心层尽量保留至少 1 栏）；重度折损（濒临失败转入止损）仅留 1 栏，优先剥离核心与中坚；彻底失败零新收益结案、直接移出 \`/任务列表\` 与任务情报板并写入 \`[黄/红]\` 词条，无需更新进展或写 \`失效Patch\`${_lossRuleTail}`);
const _interludeRule = `刚结束大型剧情，当前处于短暂间章期：${_qbHasAnyAccepted ? '已接取任务的既定联络照常推进，但外部不主动传话、送信或上门提出无关新委托' : '外部无人主动传话、送信或上门提出新委托'}；<user> 主动追问或查看告示时照常回应，否则只通过旁人只言片语、缺席者或环境遗留痕迹微弱透出暗流，由 <user> 自行决定何时介入`;
const _genHintRestGuard = '（<user> 明确处于休整、日常出行或拒绝接取委托时，不安排路人或店主主动上前招揽委托）';
const _genHintRule = _dueLead
  ? ''
  : (_qbMode === 'init' || _qbMode === 'relocate'
    ? `；需要铺垫新地区情报时，通过当地传闻或情报渠道自然带出一句${_genHintRestGuard}`
    : (_qbMode === 'refill' ? `；需要铺垫新委托传闻时，通过当地传闻或情报渠道自然带出一句${_genHintRestGuard}` : ''));
const _qbClaimRule = !_hasQb
  ? ''
  : '；实际发放某栏收益时，在 <UpdateVariable> 中按该条的 `兑现Patch` 写入累计已发栏号（从 1 开始，仅付定金或未结清约定份额的金钱栏不标记），`[n✓]` 项不重复发放'
    + (!_hasClaimed ? '（同轮首次记录多条任务时，合并写入同一个 `insert /事件/任务情报板/已兑现` 对象，不要重复 `insert` 同一路径）' : '');
const _qbLostPatchCount = _qbShownItems.filter(
  (it) => it.category !== '支线任务'
    && (it.intent || it.accepted)
    && it.rewardItems.length > 0
    && (it.advanceLoss ? _willEmitAdvLostPatch(it) : true)
).length;
const _qbHasNonFailAdv = _storyDue.some(_willEmitAdvLostPatch);
const _qbLostMergeNote = _hasQb && !_hasLost && _qbLostPatchCount >= 2
  ? '（同轮首次记录多条任务时，合并写入同一个 `insert /事件/任务情报板/已失效` 对象，不要重复 `insert` 同一路径）'
  : '';
const _qbLostMergeInAdv = !!_qbLostMergeNote && _qbNeedAdv && _qbHasNonFailAdv;
const _qbLostMergeInBody = !!_qbLostMergeNote && !_qbLostMergeInAdv;
const _claimPatchHint = (it) => {
  if (!_hasQb) return '';
  const targetKey = it.claimedMapKey || it.id;
  if (!_hasClaimed) {
    return `{ "op": "insert", "path": "/事件/任务情报板/已兑现", "value": { ${JSON.stringify(targetKey)}: [栏号] } }`;
  }
  const op = it.hasClaimedKey ? 'replace' : 'insert';
  return `{ "op": "${op}", "path": ${JSON.stringify(`/事件/任务情报板/已兑现/${_escPtr(targetKey)}`)}, "value": [累计栏号] }`;
};
const _lostPatchHint = (it, suggestedSlots) => {
  if (!_hasQb) return '';
  const targetKey = it.lostMapKey || it.id;
  const hasArr = Array.isArray(suggestedSlots) && suggestedSlots.length > 0;
  const valStr = hasArr ? JSON.stringify(suggestedSlots) : '[累计失效栏号]';
  if (!_hasLost) {
    return `{ "op": "insert", "path": "/事件/任务情报板/已失效", "value": { ${JSON.stringify(targetKey)}: ${valStr} } }`;
  }
  const op = it.hasLostKey ? 'replace' : 'insert';
  return `{ "op": "${op}", "path": ${JSON.stringify(`/事件/任务情报板/已失效/${_escPtr(targetKey)}`)}, "value": ${valStr} }`;
};
const _raceStagePatchHint = (it, adv) => {
  if (!_hasQb) return '';
  const stageKey = it.stagedKey || it.id;
  const nextStaged = Array.from(new Set([...(it.stagedLost || []), ...(adv.newlyLost || [])])).sort((a, b) => a - b);
  const nextRumors = it.stagedRumors.length > 0
    ? [...it.stagedRumors, '<25字以内新增环境侧面风声>']
    : '<25字以内环境侧面风声>';
  const stageVal = {
    '标题': _stripBackendTags(it.title) || it.title,
    '最近演化日': _day,
    '待失效': nextStaged,
    '待揭晓风声': nextRumors,
  };
  if (adv.failClose) stageVal['待失败结案'] = true;
  if (!_hasRaceStage) {
    return JSON.stringify({ op: 'insert', path: '/事件/任务情报板/竞速暂存', value: { [stageKey]: stageVal } });
  }
  const op = it.stagedKey ? 'replace' : 'insert';
  return JSON.stringify({ op, path: `/事件/任务情报板/竞速暂存/${_escPtr(stageKey)}`, value: stageVal });
};
const _raceClearPatchHint = (it) => {
  if (!_hasQb || !it.stagedKey) return '';
  const clearPath = _raceStageKeyCount <= 1
    ? '/事件/任务情报板/竞速暂存'
    : `/事件/任务情报板/竞速暂存/${_escPtr(it.stagedKey)}`;
  return JSON.stringify({ op: 'remove', path: clearPath });
};
const _fmtRewards = (it) => it.rewardItems
  .map((r) => `[${r.slot}${r.claimed ? '✓' : (r.lost ? '✕' : '□')}]${r.text}`)
  .join('、');
const _hasPlotUnclaimedReward = _qbPlotItems.some((it) => !it.isEventChain && (it.remainingSlots.length > 0 || it.lostCount > 0));
const _hasShownBoardUnclaimedReward = _qbShownItems.some((it) => !it.isEventChain && (it.remainingSlots.length > 0 || it.lostCount > 0));
const _unclaimedRewardSecretRule = '`预期收益` 中未兑现 `[□]` 与已错失 `[✕]`（含 `本步失效`）的非货币项，除 `摘要` 已公开写明外，在接洽、推进、折损传闻与转场全程都按未公开的额外收获处理：只提明面定额货币、已公开报酬或品质概括，禁止在正文（对话、旁白与告示）、`<task_info>` 奖励栏或行动选项（含选项思考与转场选项）中报出具体名称或品类，也不得借「约定」、传闻或错失惋惜点破，仅在实际交付、拾取或兑现揭晓当轮再按预设栏位具象化发放';
const _fmtAdvLoss = (it) => {
  const adv = it.advanceLoss;
  if (!adv) return '';
  const bySlot = new Map(it.rewardItems.map((r) => [r.slot, r.text]));
  const labels = adv.newlyLost.map((s) => `[${s}]${bySlot.get(s) || ''}`).join('、');
  if (it.isRace) {
    const prevLostSet = new Set(it.rewardItems.filter((r) => r.lost).map((r) => r.slot));
    const clearPatch = _raceClearPatchHint(it);
    const clearBit = clearPatch ? `｜清暂存Patch：${clearPatch}` : '';
    const rumorBit = it.stagedRumors.length ? `｜待揭晓风声：${it.stagedRumors.join('；')}` : '';
    if (adv.warningOnly) {
      const stagePatch = _raceStagePatchHint(it, adv);
      const unrevealedStaged = (adv.stagedLost || []).filter((s) => !prevLostSet.has(s));
      if (unrevealedStaged.length > 0) {
        const unrevealedLabels = unrevealedStaged.map((s) => `[${s}]${bySlot.get(s) || ''}`).join('、');
        const patch = adv.nextLost.length && _hasQb ? `｜失效Patch：${_lostPatchHint(it, adv.nextLost)}` : '';
        return `｜本步竞速（${adv.stageLabel}）：对手逼近但暂不新增失效栏位（城镇揭晓时将暂存转入公开失效：${unrevealedLabels}）${rumorBit}${patch}${clearBit}${stagePatch ? `｜隔绝暂存Patch：${stagePatch}` : ''}`;
      }
      return `｜本步竞速（${adv.stageLabel}）：对手逼近但暂不新增失效栏位${rumorBit}${clearBit}${stagePatch ? `｜隔绝暂存Patch：${stagePatch}` : ''}`;
    }
    if (adv.flushOnly) {
      const newPublicLost = (adv.stagedLost || []).filter((s) => !prevLostSet.has(s));
      const stagedLabels = newPublicLost.map((s) => `[${s}]${bySlot.get(s) || ''}`).join('、');
      if (adv.failClose) {
        return `｜本步竞速揭晓：彻底失败（${stagedLabels || '没有剩余可兑现栏位'}，城镇揭晓后零新收益结案并移出 /任务列表 与任务情报板）${rumorBit}${clearBit}`;
      }
      if (newPublicLost.length === 0) {
        return `｜本步竞速揭晓（${adv.stageLabel}）：仅揭晓风声（没有新增失效栏位）${rumorBit}${clearBit}`;
      }
      const patch = adv.nextLost.length && _hasQb ? `｜失效Patch：${_lostPatchHint(it, adv.nextLost)}` : '';
      return `｜本步竞速揭晓（${adv.stageLabel}）：转入公开失效 ${stagedLabels}${rumorBit}${patch}${clearBit}`;
    }
    const stagePatch = _raceStagePatchHint(it, adv);
    const unrevealedStaged = (adv.stagedLost || []).filter((s) => !prevLostSet.has(s) && !adv.newlyLost.includes(s));
    const stagedFlushNote = unrevealedStaged.length > 0
      ? `（含暂存转公开：${unrevealedStaged.map((s) => `[${s}]${bySlot.get(s) || ''}`).join('、')}）`
      : '';
    if (adv.failClose) {
      const detail = labels
        ? `彻底失败（剩余全失效：${labels}${stagedFlushNote}，城镇揭晓后直接移出 /任务列表 并执行完结移出，无需再写兑现Patch或失效Patch；隔绝环境暂不公开）`
        : `彻底失败（没有剩余可兑现栏位${stagedFlushNote}，城镇揭晓后直接移出 /任务列表 并执行完结移出，无需再写兑现Patch或失效Patch；隔绝环境暂不公开）`;
      return `｜本步演进：${detail}${rumorBit}${clearBit}${stagePatch ? `｜隔绝暂存Patch：${stagePatch}` : ''}`;
    }
    const patch = adv.nextLost.length && _hasQb ? `｜失效Patch：${_lostPatchHint(it, adv.nextLost)}` : '';
    return `｜本步失效（${adv.stageLabel}）：${labels}${stagedFlushNote}${rumorBit}${patch}${clearBit}${stagePatch ? `｜隔绝暂存Patch：${stagePatch}` : ''}`;
  }
  if (adv.warningOnly) {
    return `｜本步演进（${adv.stageLabel}）：局势已到止损边缘但未过时限，暂不新增失效栏位，不触发彻底失败`;
  }
  if (adv.failClose) {
    const detail = labels
      ? `彻底失败（剩余全失效：${labels}，确认搁置且不在等待回信或交割阶段时直接移出 /任务列表 并执行完结移出，无需再写兑现Patch或失效Patch）`
      : '彻底失败（没有剩余可兑现栏位，确认搁置且不在等待回信或交割阶段时直接移出 /任务列表 并执行完结移出，无需再写兑现Patch或失效Patch）';
    return `｜本步演进：${detail}`;
  }
  const patch = adv.nextLost.length && _hasQb ? `｜失效Patch：${_lostPatchHint(it, adv.nextLost)}` : '';
  return `｜本步失效（${adv.stageLabel}）：${labels}${patch}`;
};
const _diaryContinueHint = (it) => {
  if (!_emitUpdate || !it.diaryMeta) return '';
  const idx = it.diaryMeta.idx;
  const sequelItem = { '日期': _day, '标签': '<2~4字阶段标签，如转折/余震/结案>', '心情': '<2~6字心情>', '正文': '<120~200字续篇正文>' };
  const patch = it.diaryMeta.hasSequelArr
    ? JSON.stringify({ op: 'insert', path: `/事件/任务情报板/任务日记/${idx}/续篇/-`, value: sequelItem })
    : JSON.stringify({ op: it.diaryMeta.hasSequelKey ? 'replace' : 'insert', path: `/事件/任务情报板/任务日记/${idx}/续篇`, value: [sequelItem] });
  const originHint = it.diaryMeta.title ? `原篇《${it.diaryMeta.title}》；` : '';
  const nodeHint = it.diaryMeta.lastNode ? `最近已记：${it.diaryMeta.lastNode}；` : '';
  return `｜日记续写索引：${idx}（${originHint}${nodeHint}续写Patch：${patch}）`;
};
const _mainEventDiaryOff = _mainEventActive && !!_mainEventTitle && _hookOffDiary.some((h) => {
  if (h.title === _mainEventTitle) return true;
  const nt = _stripTaskTitle(h.title);
  return !!(_mainEventNormTitle && nt && nt === _mainEventNormTitle);
});
const _hasAftermathActiveHook = _activeEventHooks.some((h) => h.aftermath !== 'off' && (
  h.aftermath === 'region'
  || h.aftermath === 'world'
  || h.yieldMainBoard
  || Boolean(h.skeleton)
  || (h.micros && h.micros.length > 0)
  || Boolean(h.deadline)
  || h.diary === 'force'
));
const _qbFullAftermathRule = _qbNeedGen
  || _qbHasStoryOrLocalActive
  || Boolean(_storyArcEffectiveActive)
  || _qbHasFormalOnlyActive
  || _mainEventActive
  || _hasAftermathActiveHook
  || _qbNeedAdv
  || Boolean(_dueLead);
const _qbHasNonOffEventChainActive = _qbItems.some((it) => {
  if (!it.isEventChain || !(it.accepted || it.intent || ((!_qbNeedResetList || (_keepStoryOnReset && it.category === '剧情任务')) && it.mentioned))) return false;
  const nt = _stripTaskTitle(_stripBackendTags(it.title) || it.title);
  return !_hookOffDiary.some((h) => h.title === it.title || (nt && _stripTaskTitle(h.title) === nt));
});
const _qbHasRegularDiarySource = _qbHasStoryOrLocalActive
  || Boolean(_storyArcEffectiveActive)
  || _qbHasFormalOnlyActive
  || _qbHasNonOffEventChainActive
  || (_mainEventActive && !_mainEventDiaryOff)
  || _hookForceDiary.length > 0;
const _qbHasSideDiarySource = _qbHasSideActive;
const _qbDiaryMode = !_emitUpdate
  ? 'none'
  : (_qbHasRegularDiarySource
    ? 'full'
    : (_bondActive
      ? (_qbHasSideDiarySource ? 'full' : 'bond_only')
      : (_qbHasSideDiarySource ? 'side_only' : 'none')));
const _qbShowDiaryRule = _qbDiaryMode !== 'none';
const _advTargetLabel = _hasNonRaceDue && _hasRaceDue
  ? '标注 `待演进` 的任务'
  : (_hasRaceDue ? '标注 `待演进` 的竞速任务' : '标注 `待演进` 的剧情任务');
const _advModeLead = _hasNonRaceDue && _hasRaceDue
  ? '任务搁置与竞速演进'
  : (_hasRaceDue ? '竞速任务演进' : '剧情任务搁置演进');
const _raceMultiStageNote = !_hasRaceStage && _raceDue.length >= 2
  ? '（同轮首次暂存多条竞速任务时，合并写入同一个 `insert /事件/任务情报板/竞速暂存` 对象，不要重复 `insert` 同一路径）'
  : '';
const _raceAllClearNote = _raceStageKeyCount >= 2
  ? '（同轮清空 `竞速暂存` 全部记录时，直接执行 `{ "op": "remove", "path": "/事件/任务情报板/竞速暂存" }`，不留空对象）'
  : '';
const _trackedRaceTitles = _emitPlot && !_isIsolatedLoc
  ? _qbPlotItems
    .filter((it) => it.isRace && !it.advanceReason && !it.stagedKey)
    .map((it) => `「${_stripBackendTags(it.title) || it.title}」`)
  : [];
const _raceWindowLine = _trackedRaceTitles.length
  ? `当前跟踪或点名的${_trackedRaceTitles.join('、')}已有他方争夺先机；交接或起步时通过委托人转述或告示内容给出大致宽限期（例如一两日内动身或持续推进还算稳妥，长期搁置会逐步错失先机并折损报酬，甚至作废），不写出具体天数上限或失效栏号`
  : '';
const _loreAllCategories = ['风貌', '食宿', '民风', '奇闻', '人情'];
const _loreUsedCatSet = new Set(_localLoreContemporary.map((x) => (_loreAllCategories.includes(x.category) ? x.category : '风貌')));
const _loreAvailCategories = _loreAllCategories.filter((c) => !_loreUsedCatSet.has(c));
const _userAskingBoard = !_isIsolatedLoc && !_effectiveQuietSpace && !_noLocation && !!_lastMsgRaw && _userCheckBoardRe.test(_lastMsgRaw);
const _qbQuietBoardCatalog = _effectiveQuietSpace
  || _noLocation
  || (_isIsolatedLoc && !_qbWildBoardUnmuted)
  || ((_bondIs100Active || _mainEventActive || _hookYieldActive || _storyArcClimaxQuiet) && !_userAskingBoard);
const _qbShowLoreRule = _emitUpdate
  && _hasQb
  && !_qbNeedGen
  && !_isIsolatedLoc
  && !_effectiveQuietSpace
  && !_noLocation
  && !_bondIs100Active
  && !_storyArcClimaxQuiet
  && !_eventYieldActive
  && !!_loreRegionKey
  && !!_curEraYmd
  && _localLoreContemporary.length < _maxLorePerRegion
  && _loreAvailCategories.length > 0
  && _hookForceDiary.length === 0
  && !_localLoreWroteToday;
const _lorePatchHint = (() => {
  if (!_qbShowLoreRule) return '';
  if (!_hasLoreRoot) {
    return `\`insert /事件/任务情报板/见闻\` 写入 \`{ ${JSON.stringify(_loreRegionKey)}: [{...}] }\``;
  }
  if (!_localLoreKey || !_localLoreKeyIsArr) {
    return `\`${_localLoreKey ? 'replace' : 'insert'} /事件/任务情报板/见闻/${_escPtr(_loreRegionKey)}\` 写入 \`[{...}]\``;
  }
  return `\`insert /事件/任务情报板/见闻/${_escPtr(_loreRegionKey)}/-\` 写入 \`{...}\``;
})();
const _loreDupTitles = _localLoreContemporary.map((x) => x.title).filter(Boolean);
const _loreFlashEntries = (() => {
  if (!_emitPlot || !_localLoreEntries.length || !_curEraYmd) return [];
  const flashPool = _localLoreEntries.filter((x) => x.cls.layer !== 'undated');
  if (!flashPool.length) return [];
  const isCrossEraOrGap = (refYmd) => {
    if (!refYmd) return false;
    if (refYmd.era && _curEraYmd.era && refYmd.era !== _curEraYmd.era) return true;
    return Math.abs(_curEraYmd.ord - refYmd.ord) >= _loreEraDays;
  };
  const isCrossRegionRevisit = _qbMode === 'relocate' && (
    !_lastVisitEraYmd
    || (_lastVisitEraYmd.era && _curEraYmd.era && _lastVisitEraYmd.era !== _curEraYmd.era)
    || _lastVisitEraYmd.ord !== _curEraYmd.ord
  );
  const sameRegionRefYmd = _boardUpdatedEraYmd || _lastVisitEraYmd;
  const isSameRegionEraJump = !_qbRegionChanged && isCrossEraOrGap(sameRegionRefYmd);
  if (!isCrossRegionRevisit && !isSameRegionEraJump) return [];
  const contemp = flashPool.filter((x) => x.cls.layer === 'contemporary');
  const crossEraList = flashPool.filter((x) => x.cls.layer === 'past' || x.cls.layer === 'future');
  const primary = isSameRegionEraJump
    ? (crossEraList.length ? crossEraList : contemp)
    : (contemp.length ? contemp : crossEraList);
  const secondary = primary === contemp ? crossEraList : contemp;
  const picked = primary.slice(-2);
  if (picked.length < 2 && secondary.length) {
    const need = 2 - picked.length;
    picked.unshift(...secondary.slice(-need));
  }
  return picked.map((it) => {
    const c = it.cls;
    let label = '';
    if (c.layer === 'contemporary') {
      if (c.shortFuture) {
        const span = c.yearsAbs >= 1 ? `${c.yearsAbs}年` : `${Math.max(1, Math.abs(c.deltaDays || 0))}天`;
        label = `近期见闻（日期晚于当前约${span}，仅作参考）`;
      } else {
        const span = c.yearsAbs >= 1 ? `${c.yearsAbs}年` : `${Math.max(1, c.deltaDays || 0)}天`;
        label = `此前见闻（距今约${span}，不是当前现状）`;
      }
    } else if (c.layer === 'past') {
      const span = c.crossEra ? '已跨纪元' : `距今已过${c.yearsAbs}年`;
      label = `历史见闻（${span}，当年人物与店铺大多已变迁，禁止当作现在依然存在，仅作对照）`;
    } else {
      label = `未来见闻（来自当前时间${c.yearsAbs}年之后，当前尚未发生，仅作 <user> 个人回忆，禁止当作当地人已知往事）`;
    }
    return {
      label,
      title: it.title || it.category,
      clip: _firstSentenceClip(it.body) || it.title,
    };
  });
})();
const _dueLeadDiaryIdx = _dueLead ? _findDiaryIdx('', _dueLead.title) : -1;
const _removePatchHint = (it) => {
  if (!_hasQb || !_qb['列表']) return '';
  const listRm = _qbListIsArr
    ? `{ "op": "remove", "path": "/事件/任务情报板/列表/${it.rawIdx}" }`
    : `{ "op": "remove", "path": ${JSON.stringify(`/事件/任务情报板/列表/${_escPtr(it.rawKey)}`)} }`;
  if (it.hasNotesBucket && it.notesKey) {
    return `${listRm} 并同步移除笔记 { "op": "remove", "path": ${JSON.stringify(`/事件/任务情报板/笔记/${_escPtr(it.notesKey)}`)} }`;
  }
  return listRm;
};
const _qbNoteTargets = [];
const _seenNoteKeys = new Set();
const _seenNoteTitles = new Set();
for (const it of _qbItems) {
  const canTakeNow = !it.accepted && (it.intent || (it.mentioned && (!_qbNeedResetList || (_keepStoryOnReset && it.category === '剧情任务'))));
  if ((!it.accepted && !canTakeNow) || it.isEventChain || (it.category !== '剧情任务' && it.category !== '本地主线')) continue;
  const dispTitle = _stripBackendTags(it.title) || it.title;
  const normT = _stripTaskTitle(dispTitle);
  if (!it.notesKey || _seenNoteKeys.has(it.notesKey) || (normT && _seenNoteTitles.has(normT))) continue;
  _seenNoteKeys.add(it.notesKey);
  if (normT) _seenNoteTitles.add(normT);
  _qbNoteTargets.push({
    title: dispTitle,
    notesKey: it.notesKey,
    hasBucket: it.hasNotesBucket,
    rows: it.notesRows,
    nextKey: it.nextNoteKey,
    nextKeys: it.nextNoteKeys,
    pendingAccept: canTakeNow,
  });
}
for (const hk of _activeEventHooks) {
  if (!hk.notes || !hk.notes.enabled) continue;
  const normT = _stripTaskTitle(hk.title);
  if (!hk.notes.notesKey || _seenNoteKeys.has(hk.notes.notesKey) || (normT && _seenNoteTitles.has(normT))) continue;
  _seenNoteKeys.add(hk.notes.notesKey);
  if (normT) _seenNoteTitles.add(normT);
  _qbNoteTargets.push({
    title: hk.title,
    notesKey: hk.notes.notesKey,
    hasBucket: hk.notes.hasBucket,
    rows: hk.notes.rows,
    nextKey: hk.notes.nextKey,
    nextKeys: hk.notes.nextKeys,
    pendingAccept: false,
  });
}
if (_bondActive && _bondActive.tier === 100 && !_seenNoteKeys.has(_bondActive.notesKey)) {
  _seenNoteKeys.add(_bondActive.notesKey);
  _qbNoteTargets.push({
    title: `${_bondActive.character} · ${_bondActive.title}`,
    notesKey: _bondActive.notesKey,
    hasBucket: _bondActive.hasNotesBucket,
    rows: _bondActive.notesRows,
    nextKey: _bondActive.nextNoteKeys[0] || 'c1',
    nextKeys: _bondActive.nextNoteKeys,
    pendingAccept: false,
  });
}
const _qbNotesEligible = _qbNoteTargets.length > 0;
const _qbNoteFeedTargets = _qbNoteTargets.filter((t) => !t.pendingAccept && t.rows.length > 0);
const _qbHasAnyNotes = _qbNoteFeedTargets.length > 0;
const _qbHasPendingNoteTarget = _qbNoteTargets.some((t) => t.pendingAccept);
const _qbHasPendingEmptyNoteTarget = _qbNoteTargets.some((t) => t.pendingAccept && !t.hasBucket);
const _qbHasAcceptedEmptyNoteTarget = _qbNoteTargets.some((t) => !t.pendingAccept && !t.hasBucket);
const _qbHasBondNoteTarget = Boolean(_bondActive && _bondActive.tier === 100);
const _qbOnlyBondNoteTarget = _qbHasBondNoteTarget && _qbNoteTargets.length === 1;
const _notesTargetScope = _qbOnlyBondNoteTarget
  ? '仅面向下方列出的角色羁绊终章线'
  : (_qbHasPendingNoteTarget
    ? (_qbHasBondNoteTarget
      ? '仅面向下方列出的已接取主线/剧情、本轮同步接取项、启用笔记的事件链或角色羁绊终章线'
      : '仅面向下方列出的已接取主线/剧情、本轮同步接取项或启用笔记的事件链')
    : (_qbHasBondNoteTarget
      ? '仅面向下方列出的已接取主线/剧情、启用笔记的事件链或角色羁绊终章线'
      : '仅面向下方列出的已接取主线/剧情或启用笔记的事件链'));
const _notesBootstrapClause = (() => {
  if (_qbHasAcceptedEmptyNoteTarget && _qbHasPendingEmptyNoteTarget) {
    return '；未建立笔记的已接取任务（可结合上一轮接取经过与本轮正文）与本轮同步写入 `/任务列表` 的接取项，各按最多 2 条从 `c1` 起顺延并入同一 `insert` 对象（未接取项不写）';
  }
  if (_qbHasAcceptedEmptyNoteTarget) {
    return '；未建立笔记的已接取任务可结合上一轮接取经过与本轮正文，从 `c1` 起顺延并入同一 `insert` 对象';
  }
  if (_qbHasPendingEmptyNoteTarget) {
    return '；待接取项仅当本轮同步接取并写入 `/任务列表` 时新建笔记，从 `c1` 起顺延并入同一 `insert` 对象';
  }
  return '';
})();
const _notesPlotRule = '「行动笔记」仅记录 <user> 当前已知的随身备忘与已落实成果，不是待办清单或推进门槛。未核实的备忘不阻止推进：<user> 凭推理说中关键或直接解决时正常推进并结算，只体现剧情反应差异（`已核实` 物证让对方难以辩解；未核实质问按角色性格、立场与依据强弱自然回应，带出可推进的局面变化，不强行让对方失态或原地僵持）；未准备不设道具门槛：备忘里记录的听闻或障碍不构成前置条件，通过现场魔法、替代办法、自身能力或直接解决源头同样有效且不影响圆满；已有的 `已准备` 项在合适场景给出发挥机会。不替 <user> 推进，旁白与 NPC 不暗示条目真假，笔记状态不参与成败、奖励与微词条判定。';
const _qbHasAnyExistingNoteRows = _qbNoteTargets.some((t) => t.rows && t.rows.length > 0);
const _showCommissionRule = _emitPlot && (!_qbNeedGen || _qbHasNonChainActive) && _qbItems.some((it) => !it.isEventChain && (it.accepted || it.intent || it.mentioned));
const _commissionResourceRule = _qbOnlySideActive
  ? '个人装备、常规药水与采集耗费默认自备或计入报酬；护送伙食、雇佣人手或大宗公用物资由委托方提供现有有限资源或按实际花费结算（仅限任务使用、不可折现），不要求 <user> 自费垫付；委托方只交代已知实情'
  : '个人装备、常规药水、干粮与随身工具由 <user> 自备（悬赏讨伐与采集耗费默认计入报酬）；随行护卫伙食、雇佣人手、载具、工事材料与大宗专用物资，由委托方或相关各方提供现有有限资源、指定赊账、调拨凭证或按实际花费结算（仅限任务使用、不可折现，放弃委托时作废），约定报酬单独结算，不要求 <user> 自费垫付公用开销；如果委托方资金紧张、吝啬或另有目的，<user> 可以议价、改用替代办法或拒接。委托方只交代实际知晓的情况，不凭空补充未知细节；缺少目击者或情况不明时，危险、弱点与禁忌改由现场痕迹、异常环境或先行者遗物显现，允许 <user> 先探明再筹备';
const _notesAllHaveBucket = _qbNoteTargets.length > 0 && _qbNoteTargets.every((t) => t.hasBucket);
const _notesNoneHaveBucket = _qbNoteTargets.length > 0 && _qbNoteTargets.every((t) => !t.hasBucket);
const _notesWritePathRule = (() => {
  if (!_hasQb) {
    return '首次初始化整板时，把初始笔记并入 `insert /事件/任务情报板` 的 `笔记` 字段，不单独 `insert /事件/任务情报板/笔记`';
  }
  if (!_hasNotesMap) {
    return '`/事件/任务情报板/笔记` 未建立，本轮需要新建笔记的任务合并为一条 `{ "op": "insert", "path": "/事件/任务情报板/笔记", "value": { "<笔记键>": { "c1": { ... } } } }`（禁止分多条 insert 或同轮混写子路径）';
  }
  if (_notesAllHaveBucket) {
    return '已有任务键时禁止整块 `replace`，新增只按下方可用键顺序逐条 `insert /事件/任务情报板/笔记/<笔记键>/<可用键>`（不复用键名、禁止 `/-`），改判只用 `replace /事件/任务情报板/笔记/<笔记键>/<短键>`，同轮不混写父子路径';
  }
  if (_notesNoneHaveBucket) {
    return '本轮新建笔记用 `insert /事件/任务情报板/笔记/<笔记键>` 写入 `{ "c1": { ... } }`（同轮禁止再向该键下子路径写 Patch）';
  }
  return '`/事件/任务情报板/笔记/<笔记键>` 未建立任务键时 `insert` 写入 `{ "c1": { ... } }`；已有任务键时禁止整块 `replace`，新增只按下方可用键顺序逐条 `insert /事件/任务情报板/笔记/<笔记键>/<可用键>`（不复用键名、禁止 `/-`），改判只用 `replace /事件/任务情报板/笔记/<笔记键>/<短键>`，同轮不混写父子路径';
})();
const _notesStateRule = _qbHasAnyExistingNoteRows
  ? '状态四选一：(1) `备忘`：默认状态，记录未查证见闻、疑点与障碍（委托人说法、各方证词、传闻、准备提醒、环境障碍、敌人弱点或路线禁忌），无论真假都先标 `备忘`；利益相关 NPC 即使口径一致，在取得客观物证或实地查看前也保持 `备忘`，不提前标 `已核实`；<user> 临时主观猜测不记入。(2) `已核实`：仅当正文写出取得可指认物证，或经无关第三方、实地查看确认属实才可标记；后续出现反证仍可改判 `已推翻`。(3) `已准备`：用任意可行办法（道具、法术、装备、天赋、调拨资源等）实际落实某项准备时，对应单条改判 `已准备`；如果该项原本包含在某条并列缺口备忘中，改为新建一条独立的 `已准备` 记录并写明实际来源与办法（保留原合并备忘；标记 `已准备` 不代表来源一定可靠）；实际用完后标注 `用完: true`。(4) `已推翻`：当面对质承认撒谎、取得反证、证词前后矛盾或证人改口；填写 `原说法` 与 `推翻理由` 字段。'
  : '状态四选一：(1) `备忘`：默认状态，记录未查证见闻、疑点与障碍（委托人说法、各方证词、传闻、准备提醒、环境障碍、敌人弱点或路线禁忌），无论真假都先标 `备忘`；利益相关 NPC 即使口径一致，在取得客观物证或实地查看前也保持 `备忘`，不提前标 `已核实`；<user> 临时主观猜测不记入。(2) `已核实`：仅当正文写出取得可指认物证，或经无关第三方、实地查看确认属实才可标记。(3) `已准备`：用任意可行办法（道具、法术、装备、天赋、调拨资源等）实际落实某项准备时记录为 `已准备` 并写明实际来源与办法（不代表来源一定可靠）。(4) `已推翻`：仅当本轮当面对质承认撒谎或取得明确反证时使用，附 `原说法` 与 `推翻理由`。';
const _notesUpdateRule = `${_notesTargetScope}；只按本轮正文已发生事件定性，不看后台 \`真相\`。每轮每任务最多新增 2 条（按实际见闻记录，不强凑条数；只记 <user> 实际听见、看见或经手的事，不代记未注意到的隐晦推论；必填 \`来源\`/\`标签\`(2~6字)/\`状态\`/\`内容\`(20~60字)；\`来源\` 写单个具体人名、身份或地点，不并列多项；同一来源的不同独立线索可分条记录，单次罗列的多项并列缺口或建议按用途合并为 1 条实情备忘，不限定单件道具、不预拆成采购清单；\`标签\` 与 \`内容\` 用亲历实情与听闻口吻记录，不出现骨架名、微词条名、机制原话或指令式口吻）${_notesBootstrapClause}；结案当轮或单回合完结的任务不新建笔记，已有笔记随 \`完结移出\` 同步移除。${_notesStateRule}路径：${_notesWritePathRule}。`;
const _privateUnderworldCueRe = _qa.PRIVATE_UNDERWORLD_CUE_RE;
const _classifyQuestChannel = (it) => _qa.classifyQuestChannel(it.way, it.guide, it.summary);
const _renderBoardCatalog = (indent) => {
  if (!_qbBoardCatalogItems.length) return '';
  if (_qbQuietBoardCatalog) {
    const isMutedByQuietSpace = _effectiveQuietSpace || _noLocation;
    const isMutedByIsolated = !isMutedByQuietSpace && _isIsolatedLoc && !_qbWildBoardUnmuted;
    const compactReason = _noLocation
      ? '当前地点尚未记录'
      : (_effectiveQuietSpace
        ? '当前处于特殊或私密空间'
        : (isMutedByIsolated
          ? '当前处于隔绝环境'
          : (_bondIs100Active ? '当前优先角色终章' : (_storyArcClimaxQuiet ? '当前优先剧情篇章终局' : '当前优先进行中主线事件'))));
    const replyCond = (isMutedByQuietSpace || isMutedByIsolated) ? '仅回到城镇或 <user> 主动查问时' : '仅 <user> 主动查问时';
    const items = _qbBoardCatalogItems.map((it) => {
      const t = _stripBackendTags(it.title) || it.title;
      const catShort = it.category === '剧情任务' ? '剧情' : (it.category === '本地主线' ? '主线' : '支线');
      const ch = _classifyQuestChannel(it);
      return `[${catShort}|${it.rank}|${ch.tag}] ${t}`;
    });
    return `${indent}在板可接（${compactReason}，不主动展开；${replyCond}按原标题与渠道回应，不改名重编）: ${items.join('、')}\n`;
  }
  const head = _qbWildBoardUnmuted
    ? `${indent}在板可接（当前野外区域机遇，仅面向 <user> 的同阶常规探索，沿用原标题与内容，不改名、合并或重编；都是非公开项，禁止写成公告板张贴，探索途中按剧情自然察觉痕迹或遭遇，不照抄全表；实力明显高于板上等级的同伴或高阶队伍可按自身层级应对高阶威胁或独立事务，不强行安排他们接取板上低阶条目；突发遭遇或同伴私事也可另起任务）:`
    : `${indent}在板可接（仅面向 <user>、与板上等级相符的常规本地委托，沿用原标题与内容，不改名、合并或重编；仅「公开」项可出现在公会、市政或集市公告板，「非公开」项禁止公开张贴并按引导自然引出；按剧情需要带出，不照抄全表；实力明显高于板上等级的同伴或高阶队伍可按自身层级另接外部高阶委托或组织调令，不写入本板，也不强行安排他们接取板上低阶委托；突发遭遇或同伴私事也可另起任务）:`;
  const rows = _qbBoardCatalogItems.map((it) => {
    const t = _stripBackendTags(it.title) || it.title;
    const catShort = it.category === '剧情任务' ? '剧情' : (it.category === '本地主线' ? '主线' : '支线');
    const ch = _classifyQuestChannel(it);
    const loc = it.location && it.location !== _region.name ? it.location : '';
    const meta = [catShort, it.rank, ch.tag, loc, it.deadline ? `时限${it.deadline}` : ''].filter(Boolean).join('|');
    const summary = it.summary || it.guide || '';
    const guide = it.guide && it.summary && it.guide !== it.summary ? `｜引导：${it.guide}` : '';
    return `${indent}- [${meta}] ${t}${summary ? `：${summary}` : ''}${guide}`;
  });
  return `${[head, ...rows].join('\n')}\n`;
};
const _renderUpdatePendingCatalog = (indent) => {
  if (!_qbBoardCatalogItems.length) return '';
  const items = _qbBoardCatalogItems.map((it) => {
    const t = _stripBackendTags(it.title) || it.title;
    const catShort = it.category === '剧情任务' ? '剧情' : (it.category === '本地主线' ? '主线' : '支线');
    return `[${catShort}|${it.rank}]${t}`;
  });
  return `${indent}在板待接（仅作原标题对照，未达「接取」条件不写入 \`/任务列表\`）: ${items.join('、')}\n`;
};
const _formalOnlyPlotRule = '当前进行中的任务不在任务情报板内：如果上下文自带专属规则、推进阶段、奖励标准或结算流程，按原规则执行，不套用任务情报板的 `预期收益` 分批兑现、微词条门槛与折损规则；没有专属规则时，单轮只推进 1 个场面或行动节点，出现新障碍、阻拦或抉择就停下，不代写 <user> 决策与后续结果，按任务对应层级匹配敌对强度，不凭空编造幕后阴谋';
const _formalMixedExemptRule = '不在任务情报板内的 `/任务列表` 任务以原目标、奖励标准与结算流程为准，不套用任务情报板的 `预期收益` 分批兑现、微词条门槛、折损与骨架反转规则';
const _advExtRaw = _evRoot['冒险者扩展'];
const _huntExtRaw = _evRoot['狩猎行会'];
const _hasAdvExt = !!(_advExtRaw && typeof _advExtRaw === 'object' && !Array.isArray(_advExtRaw) && Object.keys(_advExtRaw).length > 0);
const _hasHuntExt = !!(_huntExtRaw && typeof _huntExtRaw === 'object' && !Array.isArray(_huntExtRaw) && Object.keys(_huntExtRaw).length > 0);
const _inBeastAllianceLoc = /兽族|卡拉什|风语草原|恒风草原|天镜湖|冬帷林海|鹿鸣峡湾|月隐谷原|暴风沙漠|风泣雪原|巡天王庭|风信子|石蒜|龙渊京|巨熊城|狩猎行会/.test(`${_txt(_world['地点'])} ${_region.name}`);
const _advUnregisteredRankRe = /^(?:未|无|暂无|非|尚未|没有|none\b|n\/a\b|null\b|undefined\b|[-—–/\\·•]+$)/i;
const _isAdvDlcRegistered = (rawRank) => {
  const s = _txt(rawRank).trim();
  return Boolean(s && !_advUnregisteredRankRe.test(s));
};
const _advDlcProfile = (() => {
  if (!_hasAdvExt && !_hasHuntExt) return null;
  const useHunt = _hasHuntExt && (_inBeastAllianceLoc || !_hasAdvExt);
  if (useHunt) {
    const h = _obj(_huntExtRaw);
    const rawRank = _txt(h['猎手阶位']).trim();
    const registered = _isAdvDlcRegistered(rawRank);
    const rank = registered ? rawRank : '未登记';
    const team = _obj(h['团队系统']);
    const teamMode = _txt(team['模式']).trim();
    const teamName = _txt(team['团队名']).trim();
    const hasTeam = teamMode === '队长' || teamMode === '成员';
    return {
      kind: 'hunt',
      orgName: '狩猎行会',
      boardTag: '[HuntBoard]',
      rankLabel: '猎手阶位',
      rank,
      registered,
      hasTeam,
      teamDesc: hasTeam ? `${teamMode}${teamName ? `（${teamName}）` : ''}` : '个人',
    };
  }
  const a = _obj(_advExtRaw);
  const rawRank = _txt(a['冒险者等级']).trim();
  const registered = _isAdvDlcRegistered(rawRank);
  const rank = registered ? rawRank : '未登记';
  const team = _obj(a['团队系统']);
  const teamMode = _txt(team['模式']).trim();
  const teamName = _txt(team['团队名']).trim();
  const hasTeam = teamMode === '队长' || teamMode === '成员';
  return {
    kind: 'guild',
    orgName: '冒险者公会',
    boardTag: '[GuildBoard]',
    rankLabel: '冒险者等级',
    rank,
    registered,
    hasTeam,
    teamDesc: hasTeam ? `${teamMode}${teamName ? `（${teamName}）` : ''}` : '个人',
  };
})();
const _qbOpenPublicItems = _qbNeedResetList
  ? []
  : _qbItems.filter((it) => !it.accepted && !it.isEventChain && _classifyQuestChannel(it).isPublic);
const _qbAcceptedPublicItems = _qbPlotItems.filter((it) => !it.isEventChain && it.accepted && _classifyQuestChannel(it).isPublic);
const _guildLocCueRe = /(?:冒险者公会|狩猎行会|委托板|悬赏榜|悬赏栏|公告板|告示板|布告栏|(?:公会|行会)(?:大厅|柜台|分部|分会)?$)/;
const _guildMsgCueRe = /(?:冒险者公会|狩猎行会|委托板|悬赏榜|悬赏栏|公会大厅|公会柜台|公会前台|公会接待|行会大厅|行会柜台|行会前台|行会接待)/;
const _nearGuildOrBoard = !_isIsolatedLoc && (
  _userAskingBoard
  || _guildLocCueRe.test(_txt(_world['地点']))
  || (!!_lastMsgRaw && _guildMsgCueRe.test(_lastMsgRaw))
);
const _advDlcShowBoardListing = Boolean(
  _advDlcProfile
  && !_qbQuietBoardCatalog
  && _nearGuildOrBoard
  && _qbOpenPublicItems.length > 0,
);
const _advDlcBoardListingRule = _advDlcShowBoardListing
  ? `输出 \`${_advDlcProfile.boardTag}\` 委托板时，优先把任务情报板中标为「公开」的在板可接条目按原标题、等级、地点与明面需求填入${_advDlcProfile.kind === 'hunt' ? '（D~S 级对应 1~5 阶）' : ''}，禁止填入「非公开」条目，不泄露后台 \`真相\` 或微词条；所填条目的明面报酬按原档位呈现，不提前列出未兑现 \`[□]\` 非货币项，不为了凑满 3 项而添加超标物品，空位再按当地设定补足；上述公开项仅用于 <user> 的常规栏位，高阶同伴或高阶队伍在${_advDlcProfile.orgName}另接高阶委托时不受低阶条目限制`
  : '';
const _advDlcShowTurninAlign = Boolean(
  _advDlcProfile
  && (_qbAcceptedPublicItems.length > 0 || _advDlcShowBoardListing),
);
const _advDlcPlotPublicPool = _advDlcShowTurninAlign
  ? [..._qbAcceptedPublicItems, ...(_advDlcShowBoardListing ? _qbOpenPublicItems : [])]
  : [];
const _advDlcPlotHasCore = _advDlcPlotPublicPool.some((it) => it.category !== '支线任务');
const _advDlcPlotHasMicro = _advDlcPlotPublicPool.some((it) => it.category !== '支线任务' && it.microTags && it.microTags.length > 0);
const _advDlcUpdHasCore = _qbAcceptedPublicItems.some((it) => it.category !== '支线任务');
const _advDlcUpdHasMicro = _qbAcceptedPublicItems.some((it) => it.category !== '支线任务' && it.microTags && it.microTags.length > 0);
const _advDlcPointName = _advDlcProfile ? (_advDlcProfile.kind === 'hunt' ? '积分' : '贡献值') : '';
const _advDlcAllInlineNote = (_emitPlot && _emitUpdate && _qbAcceptedPublicItems.length > 0) ? '（验收前不提前写入 `已兑现`）' : '';
const _advDlcTurninAlignRule = _advDlcShowTurninAlign
  ? (_advDlcPlotHasMicro
    ? `通过${_advDlcProfile.orgName}接取的任务情报板公开任务，明面报酬与核心奖励留到返回交割并结算 \`<task_info>\` 时统一验收兑现${_advDlcAllInlineNote}；如果未满足微词条门槛，仅划除第 1 栏核心奖励，不干扰原有${_advDlcPointName}与履历结算`
    : (_advDlcPlotHasCore
      ? `通过${_advDlcProfile.orgName}接取的任务情报板公开任务，明面报酬与核心奖励留到返回交割并结算 \`<task_info>\` 时统一验收兑现${_advDlcAllInlineNote}，不干扰原有${_advDlcPointName}与履历结算`
      : `通过${_advDlcProfile.orgName}接取的任务情报板公开任务，明面报酬留到返回交割并结算 \`<task_info>\` 时统一验收兑现${_advDlcAllInlineNote}，不干扰原有${_advDlcPointName}与履历结算`))
  : '';
const _advDlcPlotRule = [_advDlcBoardListingRule, _advDlcTurninAlignRule].filter(Boolean).join('；');
const _advDlcUpdateTurninRule = (_advDlcProfile && _qbAcceptedPublicItems.length > 0)
  ? (_advDlcUpdHasMicro
    ? `通过${_advDlcProfile.orgName}接取的任务情报板公开任务，明面报酬与核心栏位在返回验收交割前不提前写入 \`已兑现\`；因未满足微词条门槛划除第 1 栏写入 \`已失效\` 时，不改动原有${_advDlcPointName}与履历变量`
    : (_advDlcUpdHasCore
      ? `通过${_advDlcProfile.orgName}接取的任务情报板公开任务，明面报酬与核心栏位在返回验收交割前不提前写入 \`已兑现\`，不改动原有${_advDlcPointName}与履历变量`
      : `通过${_advDlcProfile.orgName}接取的任务情报板公开任务，明面报酬在返回验收交割前不提前写入 \`已兑现\`，不改动原有${_advDlcPointName}与履历变量`))
  : '';
const _advDlcGenProfileRule = (_emitUpdate && _qbNeedGen && !_qbWildRescan && _advDlcProfile && _advDlcProfile.registered)
  ? (() => {
    const rankUnit = _advDlcProfile.kind === 'hunt' ? '阶位' : '等级';
    return `只读参考当前档案（${_advDlcProfile.rankLabel}：${_advDlcProfile.rank}；队伍：${_advDlcProfile.teamDesc}${_advDlcProfile.kind === 'hunt' ? '；1~5 阶对应 D~S 级' : ''}）：通过${_advDlcProfile.orgName}新建公开委托的等级与个人或团队规模贴合当前${rankUnit}；如果 <user> 实际实力高于所登记${rankUnit}，这类低阶公开委托至多保留 1 条，其余本地主线与高阶任务通过势力直接委托、私下托付、异象或主动探索按 <user> 真实实力与当地上限独立定档；不修改该档案变量`;
  })()
  : '';
const _hasNoteEnabledHook = _activeEventHooks.some((h) => h.notes && h.notes.enabled);
const _showClueHighlightRule = Boolean(
  _clueHighlightEnabled
  && !_mainEventActive
  && ((!_hookYieldActive && (_qbHasStoryOrLocalActive || Boolean(_storyArcEffectiveActive))) || _hasNoteEnabledHook || _dueLead),
);
const _clueHighlightRule = _showClueHighlightRule
  ? '仅当本轮正文出现新的未查实客观异常、物证特征或关键言行矛盾时，用 `<u>...</u>` 标记 1~2 处短语或半句（不标常规神态反应，不暗示真假）；无新异常或核心真相已查明进入收尾时不标，禁止为凑标注给清白人物或已招认对象编造心虚举动与假疑点；禁止整段包裹、跨行、包入对话双引号（对话内只标引号内短语），或用于 `<task_info>` 与变量更新区'
  : '';
