const _microFairPlayRule = '所有影响圆满结案的微词条门槛不得设为未提前告知的隐性条件，按下方各条「机制门槛」在接取、进场或行动前呈现对应约定、迹象、破绽或现场状况后再判定结案；多人协作时，常规与明面门槛可由同行伙伴、领队或对应成员按职责分工处理（隐藏破绽在 <user> 主动追问或委托后再核查），不要求全由 <user> 亲自承担';
const _sideRhythmRule = '支线任务限本区单点闭环直接推进，不设反转；单轮只推进 1 个场面节点，前往现场时停在抵达接触或状况显现，不代写 <user> 应对与直接结案；达成单次目标或交付后直接完结，不顺延加派同类委托';
const _stepPaceRule = '只限制叙述跨度，不限制 <user> 行动空间：单轮只推进 1 个场面或行动节点，出现新障碍、阻拦、疑点或抉择口就停下（不自造障碍又当轮解开，不先演完再问）。初遇、接取或首次前往行动现场（含接取后前往现场）时，只写到接洽、谈妥条件，或初遇阻拦、抵达入口察觉异常，不连跨场景进入内部查出核心物证、揭开 `幕后真相` 或因实力占优跳过现场交互直接结案；没有针对性追问或实地撞见矛盾前，委托人及其他 NPC 按 `幕后真相` 中各自的知情范围与立场行动（不知情方按表面认知与性格行事，不无故心虚遮掩或阻挠查证；知情或隐瞒方只流露微弱破绽），不主动点名嫌疑人，也不主动找出、出示或点明隐藏破绽与关键物证。<user> 未明示前往时不代写跨地点转场；只写动身、前往或点名目的地不构成连续推进授权，未写明的中间动作与进场后结果不代写；仅当 <user> 明确要求连续推进、直接动手或现场紧急时，顺势推进到首个新障碍或代价显现；但核心真相或关键障碍已当面查实、<user> 转入交接或返程时，可合并常规搬运与返程直达交付结算现场。正文只客观写出可见、可听的异常现象与言行出入，不代写 <user> 的精细观察、心理推理或主动起疑，保持 <user> 原有的性格、粗细心程度与注意范围；不强迫将 <user> 设为唯一主导者：同行伙伴、关联 NPC 与团队成员按职级与专长自主处理常规决策、分派、交涉与善后（不代演 <user> 言行）；但面对暗中伪装或未暴露破绽，同行伙伴在正文里只流露符合身份的轻度神态或泛泛直觉，在 <user> 主动追问、提醒或委托后再展开细查；<user> 处于普通随员或非指挥岗位时，领队与各岗位成员按常规编制运作，不越级征询 <user> 意见，不把超出职权的带队指挥、核心决策或机密核对派给 <user>，也不把多线事务同时交给 <user> 一人，只按实际岗位安排具体细节分工。如果预设在正文后输出行动选项（含队友或 NPC 视角及下一场景转场选项），选项与选项思考只按公开目标、明面局势、<user> 已主动关注的事项及既有性格编写；不引用后台 `幕后真相`、`机制门槛` 与未兑现 `[□]` 或已错失 `[✕]` 非货币项，在 <user> 主动关注、追问、委托核查或已查实前，不把正文留白的异常细节、可疑举动或隐蔽地点单独列为盘查、质问、追查或转场选项，也不通过队友或 NPC 视角聚焦这类留白，不跳过查证直接给出破局方案';
const _twistBeatNeutral = `${_qbHasStoryActive ? '剧情与本地主线' : '本地主线'}围绕任务目标、现场实情与各方立场自然推进，随 <user> 介入实时改变局势（允许 <user> 凭借策略、情报或实力提前解决核心矛盾，含直接追问、求助旁人或由同行伙伴分担处理，核心矛盾落定后直接收尾）；不临时引入缺乏铺垫的反派或万能解法`;
const _twistBeatPositive = `${_qbHasStoryActive ? '剧情与本地主线' : '本地主线'}按公开委托目标与现场实情正面推进，随 <user> 行动应对具体阻力并解决事态，不设隐瞒与暗中疑点，终局不临时引入缺乏铺垫的反派或万能解法`;
const _activeHasMysterySk = _activeSkeletons.some((sk) => sk.mystery || sk.group === 'mystery');
const _twistBeatLine = _activeSkeletons.length > 0
  ? (_activeHasMysterySk
    ? `当前主线围绕${_qbHasStoryActive ? '跨城多方动态博弈' : '各方立场与线索'}自然演化，随 <user> 介入实时改变局势（允许 <user> 凭借策略、情报或实力提前解决核心矛盾，含直接追问、求助旁人或由同行伙伴分担处理，存在隐情时不由单方 NPC 初次接触就直接说破）；当前活跃骨架：${_activeSkeletons.map((sk) => sk.beatDesc).join('；')}；不临时引入缺乏铺垫的反派或万能解法`
    : `当前主线围绕既定目标与现场实情自然推进（${_qbHasStoryActive ? '剧情任务按跨城局势演化，' : ''}随 <user> 行动写出目标或环境的真实应对，允许 <user> 凭借实力、协作或策略提前解决核心矛盾，含直接追问、求助旁人或由同行伙伴分担处理）；当前活跃骨架：${_activeSkeletons.map((sk) => sk.beatDesc).join('；')}；不临时引入缺乏铺垫的反派或万能解法`)
  : (_hasPlainAftershock && !_hasLegacyNonAftershock ? _twistBeatPositive : _twistBeatNeutral);
const _hasMysteryActive = _activeSkeletons.some((sk) => sk.mystery);
const _allowedAftershockHosts = _skeletonDefs.filter(
  (sk) => sk.aftershockHost && _isSkeletonAllowed(sk) && (!_qbOpportunityMode || !_oppSkeletonBan.has(sk.tag)),
);
const _fallbackAftershockHosts = _skeletonDefs.filter(
  (sk) => sk.aftershockHost && (!_qbOpportunityMode || !_oppSkeletonBan.has(sk.tag)),
);
const _aftershockHostTagsText = (_allowedAftershockHosts.length ? _allowedAftershockHosts : _fallbackAftershockHosts)
  .map((sk) => `【${sk.tag}】`).join('/');
const _aftershockBannedMicrosText = _microDefs
  .filter((m) => m.aftershockBanned && (!_qbFreeRewardMode || !_oppMicroBan.has(m.tag)))
  .map((m) => `[${m.tag}]`).join('/');
const _genPrefRuleText = (() => {
  if (!_qbNeedGen || !_hasCustomGenPrefs) return '';
  const parts = [];
  if (_preferGroupNames.length) {
    parts.push(_qbFreeRewardMode
      ? `偏好「${_preferGroupNames.join('、')}」（本轮本地主线已优先推荐，支线机遇也优先贴合该风格）`
      : `偏好「${_preferGroupNames.join('、')}」（本地主线已优先推荐；支线任务优先安排 1~2 条贴合该风格的直接委托）`);
  }
  const hasAsStage2InFlight = _hasActiveAftershockStage2 || (_dueLead && _dueLead.kind === '假象余震');
  const hasMysteryMicroInRecs = [..._localRecCombos, ...(_aftershockHostCombo ? [_aftershockHostCombo] : [])]
    .some((c) => (c.micros || []).some((m) => m.group === 'mystery'));
  if (_prefNoMystery) {
    parts.push(
      (_qbFreeRewardMode
        ? `当前已关闭悬疑交涉，本轮新建的${_qbWildRescan ? '野外机遇' : '机遇'}按明面目标直截了当推进，没有实证时按寻常异象、生态或冲突处理，禁止擅自改写为雇主骗局、幕后黑手或连环查案（<user> 主动发起的潜行探索、黑市变现或劫掠行动按原意图直接推进，不生硬美化或改写成误会）`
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
if (_prefGroupModes.mystery !== 'off' && _hasAllowedSkInGroup('mystery')) _sideFocusKinds.push(_qbFreeRewardMode ? '遗迹寻踪' : '查访交涉');
if (_qbFreeRewardMode) {
  if (!_sideFocusKinds.length) _sideFocusKinds.push('秘藏探索');
} else {
  _sideFocusKinds.push('日常跑腿');
}
const _sideExploreText = (_prefGroupModes.explore === 'off' || !_hasAllowedSkInGroup('explore')) ? '' : '或短途探索';
const _sideBaseCoverText = _sideFocusKinds.length >= 2
  ? `均衡涵盖${_sideFocusKinds.slice(0, -1).join('、')}与${_sideFocusKinds[_sideFocusKinds.length - 1]}`
  : `以${_sideFocusKinds[0]}为主`;
const _sideCoverText = _qbFreeRewardMode
  ? '聚焦古墓、巢穴、秘藏废墟、无主残骸、异变矿点或奇幻异象等无雇主探索切面（不设公开委托与城镇跑腿）'
  : (!_hasCustomGenPrefs
    ? (_qbFocus
      ? '优先贴合上方立场视角、关注方向与 <user> 专长自由发挥（不堆砌同类采集或跑腿）'
      : '不限品类，结合上方立场视角、当地风土与独立切面自由取材（不堆砌同类采集或跑腿）')
    : ((_qbStance === 'underworld' || _qbFocus)
      ? `优先贴合上方立场视角、关注方向与 <user> 专长（可按需取材自${_sideFocusKinds.join('、')}，不必凑齐全部品类）`
      : (_qbStance === 'auto'
        ? `${_sideBaseCoverText}（如果 <user> 偏地下、反派或特定专长，按上方立场视角取材，不必凑齐全部品类）`
        : _sideBaseCoverText)));
const _rhythmLocalText = _twistBeatLine === _twistBeatPositive
  ? '正面推进'
  : (_hasMysteryActive ? '推进中含 1 次偏差或取舍' : (_activeSkeletons.length > 0 ? '按所选骨架收束' : '按任务目标与实情收束'));
const _evolveStopTail = '；核心矛盾已查实或现场已平息后，不再制造新变故、无根据疑点、新中间人或押金、堵路、锁门等障碍拖延交接返程；既定目标或单次交付完成后直接结案，清算剩余有效收益，不以仍有后续或增设多重钥匙封印为由强行续段或追加同类委托';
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
  if (!it.rewardItems || !it.rewardItems.length) {
    if (isPlotSide) {
      return `｜机制门槛（未满足按普通完成处理并折损深层秘藏成色）：${it.microTags.map((m) => `[${m.tag}]${m.plotDesc}`).join('；')}`;
    }
    return `｜结案核对（触发时按普通完成处理，无需写失效Patch）：${it.microTags.map((m) => `[${m.tag}]${m.updDesc}`).join('；')}`;
  }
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
const _freeRewardLootScope = '秘藏、遗物、古籍、稀有素材或战利品';
const _freeRewardSideEquipCap = _rewardScaleIsGenerous
  ? '支线任务仅 B 级可放至多 1 件实用装备或道具'
  : '支线任务禁用武器、防具与饰品';
const _freeRewardQualityCap = _rewardScaleIsGenerous
  ? `按任务等级封顶品质（D普通/C优良/B稀有/A史诗/S传说；高危秘藏或强敌巢穴圆满收束时核心秘藏可+1 档，最高神话；D 级禁用武器、防具、饰品与图纸，C 级禁用武器与防具，D~B 级禁用技能书；本地主线全任务成品装备至多 1 件，${_freeRewardSideEquipCap}）`
  : `按任务等级封顶品质（D普通/C优良/B稀有/A史诗/S传说；D 级禁用武器、防具、饰品与图纸，C 级禁用武器、防具与装备图纸，D~B 级禁用技能书；本地主线全任务成品装备至多 1 件，${_freeRewardSideEquipCap}）`;
const _freeRewardBatchCap = '单处地点全程只结算 1 批核心收获（外围仅限线索、常规补给或少量低阶素材），反复搜查未预设的暗格或密室时不凭空生成额外高价值物品，取得核心收获后写明该处已搜空并推动结案';
const _freeRewardBatchCapUpd = '单处地点全程只结算 1 批核心收获，反复搜查未预设的暗格或密室时不凭空追加高价值物品';
const _freeHumanLootTargetRe = /匪|盗|贼|流寇|溃兵|通缉|逃犯|亡命|走私|商队|车队|佣兵|哨所|(?<!废弃)矿场|(?<!无主)营地|教团|探险队|冒险(?:者)?小队|劫掠/;
const _hasActiveFreeHumanTarget = _qbShownItems.some((it) => !it.isEventChain
  && !it.rewardItems.length
  && (it.accepted || it.intent || it.mentioned)
  && _freeHumanLootTargetRe.test(`${it.title} ${it.summary} ${it.truth || ''}`));
const _freeHumanLootPlotText = '；涉及匪帮、商队、哨所或通缉犯时，低阶普通武器防具按损毁残件处理；现场已取核心战利品时，移交当地卫队只结差额或薄酬，不重复发满额赏金';
const _freeHumanLootUpdText = '；活人目标的低阶普通武器防具记为损毁残件，现场缴获与移交卫队兑现合并计入该 1 批核心收获，不重复结算';
const _freeHumanLootActivePlotTail = _hasActiveFreeHumanTarget ? _freeHumanLootPlotText : '';
const _freeHumanLootActiveUpdTail = _hasActiveFreeHumanTarget ? _freeHumanLootUpdText : '';
const _freeHumanLootGenTail = ((_qbWildRescan && !_qbOpportunityMode) || _hasActiveFreeHumanTarget)
  ? (_emitPlot ? _freeHumanLootPlotText : _freeHumanLootUpdText)
  : '';
const _freeRewardPlotRule = `自由探索机遇不设固定报酬，收获仅限现场实存的${_freeRewardLootScope}；${_freeRewardQualityCap}；${_freeRewardBatchCap}${_freeHumanLootActivePlotTail}；高危秘藏与巢穴可侧重稀缺实物与珍材以体现寻宝价值，禁止生成「唯一」品质及声望、经验、积分等虚构数值；${_userNewItemBagPlotRule}`;
const _freeRewardUpdateRule = `自由探索机遇省略 \`预期收益\` 字段、不写 \`兑现Patch\` 或 \`失效Patch\`；收获仅限现场实存的${_freeRewardLootScope}，${_freeRewardQualityCap}；${_emitPlot ? _freeRewardBatchCap : _freeRewardBatchCapUpd}${_emitPlot ? _freeHumanLootActivePlotTail : _freeHumanLootActiveUpdTail}；禁止生成「唯一」品质及声望、经验、积分等虚构数值；${_emitPlot ? _userNewItemBagAllRule : _userNewItemBagUpdRule}`;
const _freeRewardMixedTail = `；未设 \`预期收益\` 的自由探索机遇不走栏位兑现或划除，按任务等级封顶品质（本地主线成品装备至多 1 件，${_freeRewardSideEquipCap}），单处全程只结算 1 批核心收获，反复搜查不凭空生成暗格或密室，取得核心收获后写明已搜空${_emitPlot ? _freeHumanLootActivePlotTail : _freeHumanLootActiveUpdTail}`;
const _rewardScaleAllTail = _rewardScaleIsGenerous
  ? (_qbHasStoryActive
    ? '；仅剧情任务圆满结案时第 1 栏核心品质可+1 档、最高神话，总值与成品来源匹配委托人财力与事件规模'
    : '；品质按原等级封顶，总值与成品来源匹配委托人财力与事件规模')
  : '；品质按 D普通/C优良/B稀有/A史诗/S传说封顶，总值匹配同级基准与委托人财力，仅秘藏、缴获、工坊试制或权贵重赏可发放成品装备，按 `预期收益` 栏位具象化结算且不额外加赠';
const _sideRewardScaleTail = _rewardScaleIsGenerous
  ? '；总值匹配委托基准与委托人财力'
  : '；总值匹配委托基准与委托人财力，不发放武器、防具与饰品';
const _batchClaimRule = _qbOnlyFreeRewardActive
  ? _freeRewardUpdateRule
  : ((_emitPlot
    ? `推进已锁定或已接取任务时，按剧情实际得失时机兑现 \`预期收益\`（途中确有搜获战利品、定金或阶段报酬时按对应 \`兑现Patch\` 即时发放；委托赏金等事后交付项留到结案一并结清；第 1 栏核心留到结案判定：圆满达标全额兑现，未满足微词条门槛或出现客观失误按普通完成划除第 1 栏，其余未失效栏位照常发放且不以态度或常规擦伤额外克扣${_teamShareBit}${_rewardScaleAllTail}；禁止生成「唯一」品质及声望、经验、积分等虚构数值，品质与货币沿用<技能装备道具生成规则>与<经济价格指南>；${_userNewItemBagAllRule}）`
    : `按剧情实际得失时机通过 \`兑现Patch\` 兑现 \`预期收益\`（途中确有实体收获、定金或阶段报酬时即时记录；事后交付项留到结案一并结清；第 1 栏核心留到结案判定：圆满达标全额兑现，未满足微词条门槛或出现客观失误按普通完成划除第 1 栏，其余有效栏位照常发放；禁止生成「唯一」品质及声望、经验、积分等虚构数值，品质与货币沿用<技能装备道具生成规则>与<经济价格指南>；${_userNewItemBagUpdRule}）`)
    + (_qbHasActiveFreeReward ? _freeRewardMixedTail : ''));
const _sideBatchClaimRule = _qbOnlyFreeRewardActive
  ? _freeRewardUpdateRule
  : ((_emitPlot
    ? `推进已锁定或已接取支线时，按客观节点兑现 \`预期收益\`（达成公开目标如实发放，不以态度或常规擦伤克扣${_teamShareBit}${_sideRewardScaleTail}；禁止生成「唯一」品质及声望、经验、积分等虚构数值，品质与货币沿用<技能装备道具生成规则>与<经济价格指南>；${_userNewItemBagAllRule}）`
    : `按客观节点通过 \`兑现Patch\` 兑现支线 \`预期收益\`（达成公开目标如实发放，不以态度或常规擦伤克扣；禁止生成「唯一」品质及声望、经验、积分等虚构数值，品质与货币沿用<技能装备道具生成规则>与<经济价格指南>；${_userNewItemBagUpdRule}）`)
    + (_qbHasActiveFreeReward ? _freeRewardMixedTail : ''));
const _rewardBoundaryQualityBit = _rewardScaleIsGenerous
  ? (_qbHasStoryActive
    ? '仅剧情任务圆满结案时第 1 栏核心品质可+1 档（基础对应 D普通/C优良/B稀有/A史诗/S传说，最高神话；剧情任务中坚原等级、基础降 1 档，本地主线核心原等级、中坚降 1 档、基础降 2 档，都最低普通，支线原等级封顶）；货币与实物总值及成品来源匹配委托人财力与事件规模'
    : `品质对应 D普通/C优良/B稀有/A史诗/S传说（本地主线核心原等级、中坚降 1 档、基础降 2 档，都最低普通${_qbHasSideActive ? '，支线原等级封顶' : ''}）；货币与实物总值及成品来源匹配委托人财力与事件规模`)
  : `品质按 D普通/C优良/B稀有/A史诗/S传说封顶（${_qbHasStoryActive ? '剧情与本地主线' : '本地主线'}核心原等级、中坚降 1 档、基础降 2 档，都最低普通${_qbHasSideActive ? '，支线原等级封顶' : ''}）；货币按同级委托基准与委托人财力计发，额外实物折价合计不超过同级基准（高价成品装备或技能书除外），仅秘藏、缴获、工坊试制或权贵重赏可发放成品装备，按 \`预期收益\` 栏位具象化结算且不额外加赠`;
const _rewardBoundaryPlotRule = _qbOnlyFreeRewardActive
  ? _freeRewardPlotRule
  : ((_qbOnlySideActive
    ? `\`预期收益\` 中已标 \`[✓]\` 不重复发放；彻底失败零新收益结案；达成公开目标如实兑现剩余有效 \`[□]\`，不得以态度或常规擦伤额外克扣${_teamShareBit}；支线按原等级封顶（D普通/C优良/B稀有），${_rewardScaleIsGenerous ? '总值匹配委托基准与委托人财力' : '总值匹配委托基准与委托人财力，不发放武器、防具与饰品'}，禁止生成「唯一」品质及声望、经验、积分等虚构数值；${_userNewItemBagPlotRule}`
    : `\`预期收益\` 中已标 \`[✓]\` 不重复发放；已标 \`[✕]\` 本任务不再发放（如果 <user> 在剧情外另行设法追回，按正常剧情判定成败）；彻底失败零新收益结案；公开主目标全部达成且本条微词条门槛全部满足（没有中途折损）时按圆满结案全额兑现剩余有效 \`[□]\`；仅达成公开主目标但明确未满足微词条门槛或出现目标损毁、证物毁灭、关键目标死亡等客观失误时，按普通完成划除第 1 栏核心奖励，其余未失效 \`[□]\` 照常发放，不得以态度或常规擦伤额外克扣${_teamShareBit}；${_rewardBoundaryQualityBit}，禁止生成「唯一」品质及声望、经验、积分等虚构数值；${_userNewItemBagPlotRule}`)
    + (_qbHasActiveFreeReward ? _freeRewardMixedTail : ''));
const _genRewardSpecLine = (_emitUpdate && _qbNeedGen)
  ? (_qbFreeRewardMode
    ? `本批机遇不设固定雇主赏金，省略 \`预期收益\` 字段；收获仅限现场实存的${_freeRewardLootScope}，${_freeRewardQualityCap}；${_freeRewardBatchCapUpd}${_freeHumanLootGenTail}；高危秘藏或强敌巢穴可侧重稀缺实物与珍材以体现寻宝价值，禁止生成「唯一」品质及声望、经验、积分等虚构数值${_qbHasNonChainActive ? `；${_emitPlot ? _userNewItemBagAllRule : _userNewItemBagUpdRule}` : ''}`
    : '每栏只写 1 个概括性独立品类与合理数量（不把两样物品并入同一栏；核心成品固定 `×1`，常规耗材 `×1~3`，禁止写入估值金额括号备注，禁止生成「唯一」品质及声望、经验、积分等虚构数值），品质与货币沿用<技能装备道具生成规则>与<经济价格指南>（基础对应 D普通/C优良/B稀有/A史诗/S传说）。总值与来源红线：设货币栏时按同级委托基准、委托人财力与涉案利益足额计发（不因附带常规实物而折半扣减），货币至多占 1 栏且不放在本地主线第 1 栏；其余非货币栏位作为额外收获，折价合计不超过同级委托基准（单件价值已超基准的高价成品装备或技能书除外，此时不叠加满额现金，货币改写少量尾款或不设货币栏）；团队委托按团队基准写 `团队总赏金 X（个人份额 Y）` 或 `团队总赏金 X（按人数分账）`，单人不标个人；成品装备（武器、防具、饰品）仅限高危秘藏出土、强敌缴获、工坊试制或富商、大贵族与组织高层针对高危事件的核心重赏（公会仅代发委托人出资，不替普通委托贴补高价装备），日常纠纷、民间调停与常规跑腿禁止发放成品装备；D~B 级任务一律禁止发放技能书（技能书仅 A/S 级契合势力传承的核心长线极稀缺出现，且不与成品装备叠加）。'
      + (_rewardScaleIsGenerous
        ? '低阶红线与分栏（丰厚越级）：D 级全栏最高普通，禁用武器、防具（含鞋靴与护具）、饰品与图纸；C 级全栏最高优良，禁用武器与上述防具，单人 C 级禁用饰品（满足上述来源时，C 级本地主线第 1 栏可放至多 1 件优良非攻防实用工具，不含空间装备；团队 C 级本地主线第 1 栏可放至多 1 件饰品或同阶实用工具）。本地主线（3 栏：第 1 栏原等级核心，满足来源时至多 1 件核心成品，S 级最高传说；第 2 栏降 1 档，最低普通，写材料、凭证或补给；第 3 栏降 2 档，最低普通，写货币、折扣券或人情）；支线任务（2 栏，D~B 级原等级封顶：第 1 栏写货币、素材或凭证，B 级讨伐或探索满足来源时可放 1 件同阶实用道具或实用装备；第 2 栏降 1 档，最低普通，写常规补给、零散素材、折扣券或人情）。'
        : '低阶红线与分栏（原版写实）：D 级全栏最高普通，禁用武器、防具（含鞋靴与护具）、饰品与图纸；C 级全栏最高优良，禁用武器、防具与装备图纸，单人 C 级禁用饰品（满足上述来源时，单人 C 级本地主线第 1 栏可放至多 1 件优良非攻防实用工具，不含空间装备；团队 C 级本地主线第 1 栏可放至多 1 件同阶实用工具或轻量饰品）。本地主线（3 栏：1 核心 / 2 中坚 / 3 基础）按核心原等级、中坚降 1 档、基础降 2 档（最低普通，S 级最高传说）：核心优先特制消耗品、核心素材、高权重凭证或盟约（仅满足来源与预算时可放至多 1 件成品，B 级起优先降档实用装备、同阶饰品或图纸，全任务成品装备至多 1 件）；中坚写素材、补给或调阅许可；基础写货币、基础补给、通行凭证、引荐信、折扣券或人情。支线任务（2 栏，D~B 级原等级封顶，全等级禁用武器、防具与饰品）：第 1 栏写货币、同阶素材、消耗品或凭证（B 级讨伐或探索可放至多 1 件优良非攻防实用工具）；第 2 栏降 1 档，最低普通，写基础补给、零散素材、折扣券或人情。')
      + `推进已锁定或已接取任务时按剧情实际得失时机兑现（途中确有收获即时记录，事后交付项结案一并结清），圆满达标全额兑现，未满足微词条门槛或出现客观失误按普通完成划除第 1 栏核心，其余有效栏位照常发放${_qbHasActiveFreeReward ? _freeRewardMixedTail : ''}${_qbHasNonChainActive ? `；${_emitPlot ? _userNewItemBagAllRule : _userNewItemBagUpdRule}` : ''}`)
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
const _highTierChannelTail = (!_qbFreeRewardMode && (_playerLifeTier === 0 || _playerLifeTier >= 4))
  ? '；未登记或公会、行会评级低于实力时，高阶与 S 级事务通过势力直接委托、私下托付、异象或主动探索引出'
  : '';
const _antiLowFewShotTail = (_qbShownItems.length > 0 || (!_qbWildRescan && _qbMode !== 'init'))
  ? (_qbFreeRewardMode
    ? '；新机遇等级按上述规则独立选档，不受板上保留项或近期接取过的低级旧任务影响'
    : '；新任务等级与报酬按上述规则独立选档，不受板上保留项或近期接取过的低级、低价旧任务影响')
  : '';
const _genRankGuideRule = (_emitUpdate && _qbNeedGen)
  ? `按当地世界书任务层级与危险度上限生成，未标上限时常规最高 A 级${_playerTierClause}${_highTierChannelTail}${_antiLowFewShotTail}`
  : '';
const _sideHighTierAnchor = (_playerLifeTier >= 3)
  ? (_qbFreeRewardMode ? '在当地上限内优先 C~B 级，避免连续生成 D 级低阶机遇，' : '在当地上限内优先 C~B 级，避免连续生成 D 级低价委托，')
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
  if (!adv) {
    if (it.isRace && it.advanceReason && !it.rewardItems.length) {
      const clearPatch = _raceClearPatchHint(it);
      const clearBit = clearPatch ? `｜清暂存Patch：${clearPatch}` : '';
      const rumorBit = it.stagedRumors.length ? `｜待揭晓风声：${it.stagedRumors.join('；')}` : '';
      if (it.advanceReason === '竞速待揭晓') {
        if (it.stagedFailClose) {
          return `｜本步竞速揭晓（无固定栏位）：对手已捷足先登清空秘藏，城镇揭晓后按彻底失败结案（状态写明已失败，移出 /任务列表 并执行完结移出，无需写失效Patch）${rumorBit}${clearBit}`;
        }
        return `｜本步竞速揭晓（无固定栏位）：对手已抢先一步深入夺走部分外围或深层秘藏，不再写失效Patch${rumorBit}${clearBit}`;
      }
      const isFailClose = Boolean(it.deadlinePassed && !it.isAftershockStage1);
      const stagePatch = _raceStagePatchHint(it, { newlyLost: [], failClose: isFailClose });
      if (isFailClose) {
        return `｜本步竞速演进（无固定栏位）：对手已捷足先登清空秘藏；城镇环境按彻底失败结案（状态写明已失败，移出 /任务列表 并执行完结移出，无需写失效Patch）；隔绝环境暂不公开也不改写进展，仅按隔绝暂存Patch记录${rumorBit}${clearBit}${stagePatch ? `｜隔绝暂存Patch：${stagePatch}` : ''}`;
      }
      return `｜本步竞速演进（无固定栏位）：对手抢先一步深入夺走部分秘藏；城镇环境按剧情推进局势并更新进展（无需写失效Patch）；隔绝环境暂不公开也不改写进展，仅按隔绝暂存Patch记录${rumorBit}${clearBit}${stagePatch ? `｜隔绝暂存Patch：${stagePatch}` : ''}`;
    }
    return '';
  }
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
  const outcomeOp = it.diaryMeta.hasOutcomeKey ? 'replace' : 'insert';
  const closeOutcomeHint = (it.diaryMeta.outcomeIsOngoing || !it.diaryMeta.hasOutcomeKey)
    ? `；结案时同步 ${outcomeOp} /事件/任务情报板/任务日记/${idx}/结局`
    : '';
  return `｜日记续写索引：${idx}（${originHint}${nodeHint}续写Patch：${patch}${closeOutcomeHint}）`;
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
const _trackedRaceItems = _emitPlot && !_isIsolatedLoc
  ? _qbPlotItems.filter((it) => it.isRace && !it.advanceReason && !it.stagedKey)
  : [];
const _trackedRaceTitles = _trackedRaceItems.map((it) => `「${_stripBackendTags(it.title) || it.title}」`);
const _trackedRaceOnlyFree = _trackedRaceItems.length > 0 && _trackedRaceItems.every((it) => !it.rewardItems.length);
const _trackedRaceHasFree = _trackedRaceItems.some((it) => !it.rewardItems.length);
const _raceWindowLine = _trackedRaceTitles.length
  ? (_trackedRaceOnlyFree
    ? `当前跟踪或点名的${_trackedRaceTitles.join('、')}已有竞争探险队或同行争夺先机；察觉线索或起步时通过传闻、痕迹或现场动静给出大致宽限期（例如一两日内动身还算稳妥，长期搁置会被对手抢先夺走深层秘藏甚至扑空作废），不写出具体天数上限`
    : (_trackedRaceHasFree
      ? `当前跟踪或点名的${_trackedRaceTitles.join('、')}已有他方争夺先机；起步时通过委托人转述、告示或现场传闻给出大致宽限期（例如一两日内动身或持续推进还算稳妥，长期搁置会逐步错失先机、折损报酬或被抢先夺走深层秘藏，甚至作废），不写出具体天数上限或失效栏号`
      : `当前跟踪或点名的${_trackedRaceTitles.join('、')}已有他方争夺先机；交接或起步时通过委托人转述或告示内容给出大致宽限期（例如一两日内动身或持续推进还算稳妥，长期搁置会逐步错失先机并折损报酬，甚至作废），不写出具体天数上限或失效栏号`))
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
const _showCommissionRule = _emitPlot && !_qbOnlyFreeRewardActive && (!_qbNeedGen || _qbHasNonChainActive) && _qbItems.some((it) => !it.isEventChain && (it.accepted || it.intent || it.mentioned));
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
  const restNoPushTail = '；<user> 休整或无意深入时不主动招揽';
  const head = _qbWildBoardUnmuted
    ? `${indent}在板可接（当前野外区域机遇，仅面向 <user> 的同阶常规探索，沿用原标题与内容，不改名、合并或重编；都是非公开项，禁止写成公告板张贴，探索途中按剧情自然察觉痕迹或遭遇，不照抄全表${restNoPushTail}；实力明显高于板上等级的同伴或高阶队伍可按自身层级应对高阶威胁或独立事务，不强行安排他们接取板上低阶条目；突发遭遇或同伴私事也可另起任务）:`
    : (_qbOpportunityMode
      ? `${indent}在板可接（当前「机遇探索」高宝藏地点与主动机遇，仅面向 <user> 的同阶常规探索，沿用原标题与内容，不改名、合并或重编；都是非公开项，禁止写成公告板张贴，日常或探索途中按剧情自然察觉传闻、残图、痕迹或异象，不照抄全表${restNoPushTail}；实力明显高于板上等级的同伴或高阶队伍可按自身层级应对高阶威胁或独立事务，不强行安排他们接取板上低阶条目；突发遭遇或同伴私事也可另起任务）:`
      : `${indent}在板可接（仅面向 <user>、与板上等级相符的常规本地委托，沿用原标题与内容，不改名、合并或重编；仅「公开」项可出现在公会、市政或集市公告板，「非公开」项禁止公开张贴并按引导自然引出；按剧情需要带出，不照抄全表${restNoPushTail}；实力明显高于板上等级的同伴或高阶队伍可按自身层级另接外部高阶委托或组织调令，不写入本板，也不强行安排他们接取板上低阶委托；突发遭遇或同伴私事也可另起任务）:`);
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
const _formalOnlyPlotRule = '当前进行中的任务不在任务情报板内：如果上下文自带专属规则、推进阶段、奖励标准或结算流程，按原规则执行，不套用任务情报板的 `预期收益` 兑现、微词条门槛与折损规则；没有专属规则时，单轮只推进 1 个场面或行动节点，出现新障碍、阻拦或抉择就停下，不代写 <user> 决策与后续结果，按任务对应层级匹配敌对强度，不凭空编造幕后阴谋';
const _formalMixedExemptRule = '不在任务情报板内的 `/任务列表` 任务以原目标、奖励标准与结算流程为准，不套用任务情报板的 `预期收益` 兑现、微词条门槛、折损与骨架反转规则';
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
  ? `输出 \`${_advDlcProfile.boardTag}\` 委托板时，优先把任务情报板中标为「公开」的在板可接条目按原标题、等级、地点与明面需求填入${_advDlcProfile.kind === 'hunt' ? '（D~S 级对应 1~5 阶）' : ''}，禁止填入「非公开」条目，不泄露后台 \`真相\` 或微词条；所填条目的明面报酬按原档位足额呈现定额货币（高价成品按原栏尾款/免货币），可附「另含对应品质额外收获」或摘要已公开便利，不提前列出未兑现 \`[□]\` 非货币项，不为了凑满 3 项而添加超标物品，空位再按当地设定补足；上述公开项仅用于 <user> 的常规栏位，高阶同伴或高阶队伍在${_advDlcProfile.orgName}另接高阶委托时不受低阶条目限制`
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
const _advDlcGenProfileRule = (_emitUpdate && _qbNeedGen && !_qbFreeRewardMode && _advDlcProfile && _advDlcProfile.registered)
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
