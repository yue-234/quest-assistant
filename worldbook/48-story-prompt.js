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
    || (_storyArcOmenHeroShort.length >= 2 && _lastUserMsgRaw.includes(_storyArcOmenHeroShort))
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
const _storyArcOrigToneRule = '保持传统西幻与日式奇幻冒险质感，凭武艺、魔法、信仰、血脉或身份立足，由具体奇遇、比试、托付或突发风波直接切入场面';
const _encounterAmbientGiftRule = (withBagRule = true) => `顺手小事 1~3 回合收尾，回礼按性格与出力匹配：随手相助可给当地特色饮品、避险近道、纪念小物，或由健谈者（酒客、行商、诗人等）顺口提起一则邻城奇闻与偏门风土（传闻不列为任务，少言角色不强行攀谈）；真正出力冒风险时照常结算货币、材料、交易便利或人情${withBagRule ? `；${_userNewItemBagPlotRule}` : ''}`;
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
    return `刚擦肩过客（${so.title}｜${soRoleLabel}${soSeasonTag}${so.location ? `｜${so.location}` : ''}）: ${so.hook}${soPriorBit}。本轮按 <user> 实际反应自然分流：(1) 离开、转向别处或未搭理时，自然错身断开，不尾随、不安排二次撞见，行动选项也不强行拉回；(2) 仅打招呼、闲聊或顺手帮小忙时，按轻量插曲或熟人客串处理（${_encounterAmbientGiftRule(!_emitUpdate)}），不升格为长线篇章，也不写入 \`/任务列表\`；(3) 仅当 <user> 主动深挖隐情、约定同行追查或事态明显扩大时，才正式立项切入三拍剧情篇章（不写入 \`/任务列表\`）`;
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
    return `旅途擦肩（老熟人重逢｜${seasonTag}｜${rt.hero}）: 距上次分别已过${rt.elapsedLabel}，在当前异乡场所与曾分道独行的「${rt.hero}」自然重逢。往期回顾：${rt.priorText}${rt.relHint ? `；当前档案参考（未公开细节不强行点破）：${rt.relHint}` : ''}。${reunionTone}；近期世界动态、区域词条或新闻已有该角色近况时顺势衔接，不与既有事实冲突。结尾留出简短交谈后各自道别的空间（仅打招呼、闲聊或顺手小忙视为熟人客串，不强行求助、绑定同行或拉成长篇），不写入 \`/任务列表\`；文末有行动选项时，至多 1~2 项涉及该重逢，其余保持 <user> 原本动向`;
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
    return `旅途偶遇（${isWildSc ? '野外场景奇遇' : '城镇轻奇遇'}）: 当前处于${isWildSc ? '野外赶路或探索间隙，顺着当地地貌与生态' : '当地日常间隙，顺着当下场所'}自然安排 1 处轻量场景奇遇（侧重方向：${spark}）；只呈现眼前可见的景物、痕迹或小插曲，不预设长线主角、不强行求助或绑定同行，本轮不写入 \`/任务列表\` 与任务情报板，不套用委托骨架、微词条与收益表。<user> 绕开时自然略过；${_encounterAmbientGiftRule(true)}；仅当 <user> 主动深挖且事态明显扩大时，后续再转为正式委托。文末有行动选项时，至多 1~2 项涉及该插曲，其余保持 <user> 原本的${isWildSc ? '行进或探索' : '日常或旅途'}动向`;
  }
  return '';
})();
const _storyArcRewardClause = (_qbRewardScale === 'generous'
  ? '阶段收获按实际战利品、秘藏、渠道或人情自然结算（遵循同级委托基准与委托人或势力财力）；仅完整走完终局并达成高完成度结局时，终局核心单件品质可+1 档、最高神话，禁止生成「唯一」品质及声望、经验、积分等虚构数值'
  : '阶段与终局收获按实际战利品、秘藏、渠道或人情自然结算（严格按原等级 D普通/C优良/B稀有/A史诗/S传说封顶，总值与来源匹配事件规模与势力财力），禁止生成「唯一」品质及声望、经验、积分等虚构数值')
  + (!_emitUpdate ? `；${_userNewItemBagPlotRule}` : '');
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
  const outcomeOp = _storyArcDiaryMeta.hasOutcomeKey ? 'replace' : 'insert';
  const closeOutcomeHint = (_storyArcEffectiveActive.stage === '终局' || _storyArcEffectiveActive.pendingWrap)
    && (_storyArcDiaryMeta.outcomeIsOngoing || !_storyArcDiaryMeta.hasOutcomeKey)
    ? `；落幕同轮同步 ${outcomeOp} /事件/任务情报板/任务日记/${idx}/结局 为最终结局`
    : '';
  return `日记续写索引：${idx}（${nodeHint}续写Patch：${patch}${closeOutcomeHint}）`;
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
      if (_storyArcDiaryContinueHint) parts.push(_storyArcDiaryContinueHint);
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
      '标题': '<5~10字日式西幻白话篇章名，可用1个「的」，禁用古风四字格与「与/和」并列，不写单场琐事或隐情>',
      '等级': '<C~S>',
      '阶段': '起势',
      ...(sp.season >= 2 ? { '季数': sp.season } : {}),
      '地点': _region.name || '<当前区域>',
      '更新日': _day || '<当前日期>',
      '主角': { '姓名': sp.roleName || '<主角名，无隐瞒时同 /关系列表 键名，有隐瞒时写对外化名或称呼>', '来源': targetSource, '身份': '<6~16字外人可见称呼或装扮，有隐瞒时只写表面身份>', '执念': '<≤50字贯穿全篇的核心目标与主要阻碍（性格短板、经验局限、认知偏差或现实牵绊）>', '印象': '<≤50字，对 <user> 的初印象>' },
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
      '主角': { '姓名': om.heroName || '<主角名，无隐瞒时同 /关系列表 键名，有隐瞒时写对外化名或称呼>', '来源': om.source || '<世界书|原创>', '身份': '<6~16字外人可见称呼或装扮，有隐瞒时只写表面身份>', '执念': '<≤50字贯穿全篇的核心目标与主要阻碍（性格短板、经验局限、认知偏差或现实牵绊）>', '印象': '<≤50字，对 <user> 的初印象>' },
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
      parts.push(`擦肩过客「${om.title}」仅在 <user> 主动深挖隐情、约定同行追查或事态明显扩大时正式立项：写入 ${activePatch}${srcHint} 并执行 \`{ "op": "remove", "path": "/事件/任务情报板/剧情/前兆" }\`；离开、未搭理或仅顺手轻帮、闲聊客串收尾时不立项、不改动 \`/关系列表\`，保持 \`前兆\` 不变`);
    } else {
      parts.push(`前兆「${om.title}」在 <user> 明确介入并触发启幕当轮正式立项：写入 ${activePatch}${srcHint} 并执行 \`{ "op": "remove", "path": "/事件/任务情报板/剧情/前兆" }\`（未介入时保持前兆不变）`);
    }
  }
  if (_encounterKind === 'town_reunion' && _storyReunionTarget) {
    const rt = _storyReunionTarget;
    const omenObj = {
      id: _storyArcNewId,
      '标题': '<5~10字日式西幻白话篇章名，可用1个「的」，禁用古风四字格与「与/和」并列，不点破隐情>',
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
      '标题': '<5~10字日式西幻白话篇章名，可用1个「的」，禁用古风四字格与「与/和」并列，不点破隐情>',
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

