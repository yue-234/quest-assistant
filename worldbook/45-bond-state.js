// 角色羁绊专属任务线（50 突破锁 × 100 终章篇）与冒险日记角色附记在场防 OOC 回喂。
const _parseBondTier = (raw) => {
  if (raw === 100 || raw === '100' || /100|终章|归宿/.test(_txt(raw))) return 100;
  if (raw === 50 || raw === '50' || /50|破冰|溯心/.test(_txt(raw))) return 50;
  return 0;
};
const _bondCleanNames = (arr) => {
  if (!Array.isArray(arr)) return [];
  const out = [];
  const seen = new Set();
  for (const x of arr) {
    const s = _txt(x).trim();
    if (!s || _unsafeHookKeys.has(s) || seen.has(s)) continue;
    seen.add(s);
    out.push(s);
  }
  return out;
};
const _hasBondNode = !!(
  _hasQb
  && Object.prototype.hasOwnProperty.call(_qb, '羁绊')
  && _qb['羁绊']
  && typeof _qb['羁绊'] === 'object'
  && !Array.isArray(_qb['羁绊'])
);
const _bondNode = _hasBondNode ? _qb['羁绊'] : {};
const _bondNoItem = _bondNode['禁发物品'] === true;
const _bondNoSkill = _bondNode['禁发技能'] === true;
const _bondUnlocked50 = _bondCleanNames(_bondNode['解锁50']);
const _bondSkipped50 = _bondCleanNames(_bondNode['跳级50']);
const _bondDone100 = _bondCleanNames(_bondNode['结案100']);
const _bondDisabled = _bondCleanNames(_bondNode['已关闭']);
const _bondDeparted = _bondCleanNames(_bondNode['已退场']);
const _bondUnlocked50Set = new Set(_bondUnlocked50);
const _bondSkipped50Set = new Set(_bondSkipped50);
const _bondDone100Set = new Set(_bondDone100);
const _bondDisabledSet = new Set(_bondDisabled);
const _bondDepartedSet = new Set(_bondDeparted);
const _bondHasUnlocked50Key = _hasBondNode && Object.prototype.hasOwnProperty.call(_bondNode, '解锁50');
const _bondHasDone100Key = _hasBondNode && Object.prototype.hasOwnProperty.call(_bondNode, '结案100');
const _bondHasUnlocked50Arr = _bondHasUnlocked50Key && Array.isArray(_bondNode['解锁50']);
const _bondHasDone100Arr = _bondHasDone100Key && Array.isArray(_bondNode['结案100']);
const _bondHasActiveKey = _hasBondNode && Object.prototype.hasOwnProperty.call(_bondNode, '进行中');
const _bondHasPendingKey = _hasBondNode && Object.prototype.hasOwnProperty.call(_bondNode, '待开启');

// 解析外部 qa_event_hooks 中的 bond 接管与显式完结解锁配置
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

// 读取原版 /关系列表 只读摘要
const _bondRelRoot = _obj(_sd['关系列表']);
const _bondRelMap = Object.create(null);
const _bondPresentList = [];
for (const [rawName, rawVal] of Object.entries(_bondRelRoot)) {
  const name = _txt(rawName).trim();
  if (!name || _unsafeHookKeys.has(name)) continue;
  if (!rawVal || typeof rawVal !== 'object' || Array.isArray(rawVal)) continue;
  const affNum = Number(String(rawVal['好感度'] ?? '').replace(/[,，\s]/g, ''));
  const affection = Number.isFinite(affNum) ? affNum : _int(rawVal['好感度']);
  const present = rawVal['在场'] === true;
  const contracted = rawVal['命定契约'] === true;
  const lifeTier = _qa.parseLifeTier(rawVal['生命层级'] || rawVal['位阶']);
  const qualityCap = _qa.LIFE_TIER_QUALITY_MAP[lifeTier] || '稀有';
  const identity = _txt(rawVal['职业'] ?? rawVal['身份']).trim();
  const hasBg = Object.prototype.hasOwnProperty.call(rawVal, '背景故事');
  const rec = { name, affection, present, contracted, lifeTier, qualityCap, identity, hasBg };
  _bondRelMap[name] = rec;
  if (present) _bondPresentList.push(rec);
}

const _bondActive = (() => {
  const raw = _obj(_bondNode['进行中']);
  const character = _txt(raw['角色']).trim();
  const tier = _parseBondTier(raw['档位']);
  if (!character || !tier || _bondDisabledSet.has(character) || _bondDepartedSet.has(character)) return null;
  if (tier === 100 && _bondDone100Set.has(character)) return null;
  const rawType = _txt(raw['类型']).trim();
  const type = tier === 100 ? '终章' : (rawType === '溯心' ? '溯心' : '破冰');
  const rel = _bondRelMap[character] || null;
  const notesKey = `bond_${character}`;
  const notesHit = tier === 100 ? _findNotesBucket([notesKey]) : null;
  const notesParsed = notesHit ? _parseNotesBucketEjs(notesHit.bucket) : { rows: [], nextKey: 'c1', nextKeys: ['c1', 'c2'] };
  return {
    character,
    tier,
    type,
    title: _txt(raw['标题']).trim() || (tier === 100 ? `${character}的终章` : `${character}的破冰`),
    stage: _txt(raw['阶段']).trim() || '启幕',
    summary: _txt(raw['摘要']).trim(),
    guide: _txt(raw['引导']).trim(),
    rel,
    notesKey,
    hasNotesBucket: !!notesHit,
    notesRows: notesParsed.rows,
    nextNoteKeys: notesParsed.nextKeys,
  };
})();

const _bondPendingStart = (() => {
  if (_bondActive) return null;
  const raw = _obj(_bondNode['待开启']);
  const character = _txt(raw['角色']).trim();
  const tier = _parseBondTier(raw['档位']);
  if (!character || !tier || _bondDisabledSet.has(character) || _bondDepartedSet.has(character)) return null;
  if (tier === 100 && _bondDone100Set.has(character)) return null;
  if (_isBondHookTaken(character, tier)) return null;
  const msgRaw = _txt(raw['消息数']).trim();
  if (msgRaw !== '' && Number.isFinite(Number(msgRaw)) && _msgCount > Number(msgRaw) + 2) return null;
  const rawType = _txt(raw['类型']).trim();
  const type = tier === 100 ? '终章' : (rawType === '溯心' || _bondSkipped50Set.has(character) ? '溯心' : '破冰');
  return {
    character,
    tier,
    type,
    rel: _bondRelMap[character] || null,
  };
})();

// 仅在间章期且无主线事件、无进行中/待开启羁绊时，从当前在场角色中挑选最贴合的 1 位抛出轻引子
const _bondInterludeCue = (() => {
  if (!_interludeActive || _eventYieldActive || _bondActive || _bondPendingStart || _storyArcActive || _storyArcPending || _isSkipRescanGen) return null;
  const candidates = [];
  for (const rel of _bondPresentList) {
    if (_bondDisabledSet.has(rel.name) || _bondDepartedSet.has(rel.name)) continue;
    let tier = 0;
    let type = '';
    if (rel.affection >= 100 && !_bondDone100Set.has(rel.name) && !_isBondHookTaken(rel.name, 100)) {
      // 直冲 100 直接进入 100 终章引子，不倒车演 50 破冰
      tier = 100;
      type = '终章';
    } else if (
      rel.affection >= 50
      && !_bondUnlocked50Set.has(rel.name)
      && !_bondHookDoneUnlock50Set.has(rel.name)
      && !_bondSkipped50Set.has(rel.name)
      && !_bondDone100Set.has(rel.name)
      && !_isBondHookTaken(rel.name, 50)
    ) {
      tier = 50;
      type = '破冰';
    }
    if (!tier) continue;
    const mentioned = !!_lastMsgRaw && _lastMsgRaw.includes(rel.name);
    candidates.push({ character: rel.name, tier, type, rel, mentioned });
  }
  if (!candidates.length) return null;
  candidates.sort((a, b) => {
    if (a.tier !== b.tier) return b.tier - a.tier;
    if (a.mentioned !== b.mentioned) return a.mentioned ? -1 : 1;
    if (a.rel.affection !== b.rel.affection) return b.rel.affection - a.rel.affection;
    return 0;
  });
  return candidates[0];
})();

// 在场角色日记「角色附记」按需防 OOC 回喂：离场严格 0 Token，在场每角色仅取最新 1 条，并校验实时好感回落
const _bondPresentDiaryAnchors = (() => {
  if (!_emitPlot || !_rawDiaryArr.length || !_bondPresentList.length) return [];
  const latestByChar = Object.create(null);
  for (let i = 0; i < _rawDiaryArr.length; i += 1) {
    const entry = _rawDiaryArr[i];
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const bn = entry['角色附记'];
    if (!bn || typeof bn !== 'object' || Array.isArray(bn)) continue;
    const ch = _txt(bn['角色'] ?? bn.character).trim();
    const thought = _txt(bn['想法'] ?? bn.thought).replace(/[\r\n]+/g, ' ').trim();
    const attitude = _txt(bn['态度'] ?? bn.attitude).replace(/[\r\n]+/g, ' ').trim();
    if (!ch || _unsafeHookKeys.has(ch) || (!thought && !attitude)) continue;
    const tier = _parseBondTier(bn['档位'] ?? bn.tier);
    const rawDate = _txt(entry['日期'] ?? entry['结案日'] ?? entry.date).trim();
    const date = _normalizeDay(rawDate) || rawDate;
    latestByChar[ch] = { character: ch, tier, date, thought, attitude };
  }
  const out = [];
  for (const rel of _bondPresentList) {
    if (_bondDepartedSet.has(rel.name)) continue;
    const rec = latestByChar[rel.name];
    if (!rec) continue;
    const tierTag = rec.tier === 100 ? '100终章' : (rec.tier === 50 ? '50破冰' : '羁绊');
    const datePart = rec.date ? `｜${rec.date}` : '';
    const pieces = [];
    if (rec.thought) pieces.push(`内心评价「${rec.thought}」`);
    if (rec.attitude) pieces.push(`对 <user> 关系定义「${rec.attitude}」`);
    let line = `${rec.character}（${tierTag}${datePart}）：${pieces.join('｜')}`;
    // 实时好感大幅回落或显著升温校准，防止沿用旧日附记穿帮或反向压低当前关系温度
    if (rel.affection < 30 || (rec.tier === 100 && rel.affection < 50)) {
      line += `【记录校准：当前好感度为 ${rel.affection}，以当前关系状态与最新互动为准】`;
    } else if (rec.tier === 50 && rel.affection >= 75) {
      line += `【记录校准：当前好感度已升到 ${rel.affection}，本条仅作早期记忆参考，以当前亲密程度为准】`;
    }
    out.push(line);
  }
  return out;
})();

const _bondTargetForRules = _bondActive || _bondPendingStart;
const _bondHasAnyUpdateWork = Boolean(_bondActive || _bondPendingStart || _bondInterludeCue);
const _bondIs100Active = Boolean(_bondActive && _bondActive.tier === 100);
const _bondIs50Active = Boolean(_bondActive && _bondActive.tier === 50);
const _bondFinalQuietRule = _bondIs100Active
  ? `当前正在推进「${_bondActive.character}」的 100 终章专属线，暂停外部主动招揽与伏笔引爆；常规公告板保持可查看，不主动引入无关委托打断专属剧情`
  : '';

const _bondQualityNote = (rel) => {
  if (!rel) return '品质不超过该角色自身生命层级对应上限';
  const tierText = rel.lifeTier > 0 ? `${rel.lifeTier}层→上限${rel.qualityCap}` : `上限${rel.qualityCap}`;
  return `品质不超过该角色生命层级（${tierText}）`;
};

const _bondRewardPlotClause = (tier, rel) => {
  if (_bondNoItem && _bondNoSkill) {
    return '纯剧情收尾：仅推进剧情与关系定位，背景故事与角色日记照常更新，禁止发放任何物品、纪念品、信物、技能书或新技能';
  }
  const qNote = _bondQualityNote(rel);
  if (!_bondNoItem && _bondNoSkill) {
    if (tier === 50) {
      return `回报优先 1 件贴合角色设定的专属纪念物或日常实用件，${qNote}，应具有该角色专属来源，可追溯到角色设定、职业定位或共同经历，禁止给泛用属性加成道具，禁止发放新技能、专长或技能书`;
    }
    return `回报优先 1 件专属信物或终章纪念件，${qNote}，应具体且可追溯到角色设定与共同经历，禁止给泛用属性加成，禁止发放新技能、专长或技能书`;
  }
  if (_bondNoItem && !_bondNoSkill) {
    if (tier === 50) {
      return `契合时回报 1 个轻量辅助技能或生活专长（无合适项时纯剧情收尾），${qNote}，应可追溯到角色设定、职业定位或共同经历，禁止给泛用属性加成，禁止发放纪念品、信物或物品`;
    }
    return `回报优先 1 个专属技能或默契联动技（非战斗角色给生活专长，技能栏已较满或无合适项时纯剧情收尾），${qNote}，应具体且可追溯到角色设定与共同经历，禁止给泛用属性加成，禁止发放纪念品、信物或物品`;
  }
  if (tier === 50) {
    return `回报优先 1 件贴合角色设定的专属纪念物、日常实用件或轻量辅助技能，${qNote}，应具有该角色专属来源，可追溯到角色设定、职业定位或共同经历，禁止给泛用属性加成道具`;
  }
  return `回报优先 1 个专属技能或默契联动技（非战斗角色给生活专长，技能栏已较满的角色改给专属信物或纪念件，避免挤占技能栏），${qNote}，应具体且可追溯到角色设定与共同经历，禁止给泛用属性加成`;
};

const _bondRewardCompactClause = (tier, rel) => {
  if (_bondNoItem && _bondNoSkill) {
    return '纯剧情收尾，仅推进剧情、关系定位与角色日记，禁止发放任何物品、纪念品、信物、技能书或新技能';
  }
  const qNote = _bondQualityNote(rel);
  if (!_bondNoItem && _bondNoSkill) {
    return tier === 50
      ? `优先 1 件专属纪念物或日常实用件（${qNote}），禁止发放技能、专长或技能书`
      : `优先 1 件专属信物或终章纪念件（${qNote}），禁止发放技能、专长或技能书`;
  }
  if (_bondNoItem && !_bondNoSkill) {
    return tier === 50
      ? `契合时给 1 个轻量辅助技能或生活专长（无合适项时纯剧情收尾，${qNote}），禁止发放纪念品、信物或物品`
      : `优先 1 个专属技能或默契联动技（非战斗角色给生活专长，技能栏已较满或无合适项时纯剧情收尾，${qNote}），禁止发放纪念品、信物或物品`;
  }
  return tier === 50
    ? `优先 1 件专属纪念物、实用件或轻量技能（${qNote}）`
    : `优先 1 个专属技能或默契联动技（非战斗角色给生活专长，技能栏已较满的角色改给专属信物或纪念件，${qNote}）`;
};

const _bondInterludeCueExample = _bondNoItem
  ? '如直爽邀约协助或切磋、顺带提起近况，或留半句话等反应；不借引子向背包新增物品，不统一写成夜色下低声约谈'
  : '如直爽邀约协助或切磋、随手递来一件物品、顺带提起近况，或留半句话等反应；不统一写成夜色下低声约谈';

// 第一人称羁绊日记正文与角色附记单一真源（供 bond_only 与 full 混合分支共享，防双分支漂移）
const _bondDiaryBodyRule = '写事件结束后该角色对 <user> 的真实评价与关系定位，融入 1~2 处本次实际发生的共同细节，不凭空补编经过；语气可直率、嘴硬、务实、调侃或坦荡，保留角色主观视角、未说透的顾虑与留白，不写全知式心理剖析、感伤金句或表白套话，不罗列事件经过';
const _bondDiaryNoteSpec = _bondActive
  ? `\`角色附记: { "角色": ${JSON.stringify(_bondActive.character)}, "档位": ${_bondActive.tier}, "想法": "<30~50字，该角色第一人称内心评价>", "态度": "<15~25字，该角色第一人称关系定义与分寸>" }\`（\`角色附记\` 为 \`正文\` 的提炼摘要，不照抄正文句子，不单设 \`日期\` 字段；${_bondActive.tier === 50 ? '50 档关系定义按结案时的实际关系与角色原性格如实书写：不得为了贴合 50 档数值而把已经亲近的角色写回疏离，也不在缺乏前期铺垫时直接写成无条件依附或亲密恋人' : '100 档关系定义按终章实际确立的关系如实书写，不违背既有互动，战友、挚友、同盟或恋人都可以'}）`
  : '';

const _bondUpdatePatchGuide = (() => {
  if (!_emitUpdate || !_bondHasAnyUpdateWork) return '';
  const target = _bondActive || _bondPendingStart || _bondInterludeCue;
  const ch = target.character;
  const tier = target.tier;
  const type = target.type || (tier === 100 ? '终章' : '破冰');
  const ptrCh = _escPtr(ch);
  const parts = [];
  if (!_bondActive) {
    // 启幕写入 进行中（若为 100 档同步确保 解锁50）
    const activeVal = { 角色: ch, 档位: tier, 类型: type, 标题: '<专属标题>', 阶段: '启幕', 摘要: '<当前可见起因>', 引导: '<当前线索或约定>', 更新日: _day || '<当前日期>' };
    if (!_hasQb) {
      parts.push(`首次初始化整板时，把 \`"羁绊": { "进行中": ${JSON.stringify(activeVal)} }\` 并入 \`insert /事件/任务情报板\``);
    } else if (!_hasBondNode) {
      parts.push(`正式启幕时用 \`{ "op": "insert", "path": "/事件/任务情报板/羁绊", "value": { "进行中": ${JSON.stringify(activeVal)} } }\``);
    } else {
      const op = _bondHasActiveKey ? 'replace' : 'insert';
      parts.push(`正式启幕时用 \`{ "op": "${op}", "path": "/事件/任务情报板/羁绊/进行中", "value": ${JSON.stringify(activeVal)} }\``);
      if (_bondHasPendingKey) {
        parts.push('并同步执行 `{ "op": "remove", "path": "/事件/任务情报板/羁绊/待开启" }`');
      }
    }
  } else {
    parts.push('推进阶段时对 `/事件/任务情报板/羁绊/进行中` 下的 `阶段`、`摘要`、`引导` 已有键用 `replace`、缺失键用 `insert`');
    // 结案写入 解锁50 或 结案100，并移除 进行中
    const arrField = tier === 100 ? '结案100' : '解锁50';
    const hasArr = tier === 100 ? _bondHasDone100Arr : _bondHasUnlocked50Arr;
    const hasKey = tier === 100 ? _bondHasDone100Key : _bondHasUnlocked50Key;
    const markPatch = hasArr
      ? `{ "op": "insert", "path": "/事件/任务情报板/羁绊/${arrField}/-", "value": ${JSON.stringify(ch)} }`
      : `{ "op": "${hasKey ? 'replace' : 'insert'}", "path": "/事件/任务情报板/羁绊/${arrField}", "value": [${JSON.stringify(ch)}] }`;
    parts.push(`正式结案当轮执行 \`{ "op": "remove", "path": "/事件/任务情报板/羁绊/进行中" }\` 与 \`${markPatch}\`（${tier === 50 ? '解除 50 上限后可自然小幅升温' : '不得把命定契约改为 true'}）`);
    if (target.rel) {
      const bgOp = target.rel.hasBg ? 'replace' : 'insert';
      parts.push(
        bgOp === 'replace'
          ? `并在保留原有内容的前提下，用 \`replace\` 向 \`/关系列表/${ptrCh}/背景故事\` 末尾追加 1 句本次形成的默契、共识或当前关系定位`
          : `并用 \`insert\` 向 \`/关系列表/${ptrCh}/背景故事\` 写入 1 句本次形成的默契、共识或当前关系定位`,
      );
    }
  }
  return parts.join('；');
})();
