// 剧情篇章（他者成长弧光 · 极简三拍）纯节点解析与原创弧光原型常量（位于 40-notes-board-state.js 之前，零跨模块依赖）。
const _storyArcUnsafeKeys = new Set(['__proto__', 'constructor', 'prototype']);
const _storyArcArchetypes = [
  { tag: '王道试炼', ageGroups: ['teen', 'youth', 'adult'], desc: '见习剑手、初级冒险者或部族游侠立誓挑战强敌、魔物巢穴或公会高阶试炼，在并肩作战与切磋磨合中成长' },
  { tag: '奇遇同行', desc: '带着神秘信物、迷途魔宠，或被会说话的物灵与古怪诅咒缠上的旅人或诗人，撞进一场轻快奇幻旅途并收获羁绊' },
  { tag: '隐姓出逃', ageGroups: ['teen', 'youth', 'adult'], desc: '藏起真实身份的候补圣职、落难信使或遭变故牵连的破落封臣后裔，在躲避追兵、闹出波折与见识世间冷暖的同行中真正独立' },
  { tag: '异族初行', desc: '初次远行的精灵、兽耳族、翼民、龙裔或诗灵以独特视角看待外界，在风俗碰撞、突发风波与同行守护间找到去处' },
  { tag: '秘境寻踪', desc: '追寻失落圣遗物、精灵古林遗迹或古代神龛的流浪施法者、弓手或寻宝猎人，在未知险境、古老谜题与信任间破局' },
  { tag: '家徽风波', ageGroups: ['teen', 'youth', 'adult'], desc: '卷入比武大会、领地宿怨或家门危机的领主后裔、部族继承人或家族随从，在酒馆闹剧与扛起责任间蜕变' },
  { tag: '民俗狩魔', desc: '追踪变异魔兽、血族夜影或乡野古老诅咒的除魔猎手、圣堂修会成员或流浪药师，在诡异流言与难辨善恶的真相间斩断灾厄' },
  { tag: '旧部重甲', ageGroups: ['adult', 'vet'], desc: '退隐多年的前佣兵、旧战团副官或卸甲护卫，因昔日战友遗愿或旧部下落重披铁甲，在新旧交替间了结旧誓' },
  { tag: '脱枷求生', desc: '刚挣脱黑市斗场或捕奴队的逃亡者、旧战俘，或正暗中筹划赎救同伴的落难旅人，在躲避追捕、搏杀与抉择中夺回自由与尊严' },
  { tag: '异血宿命', desc: '背负龙裔古血、魔兽契约、奇异咒印或暗夜旧怨的独行旅者被卷入风波，在追猎、试探与抉择间改写命运' },
];
const _storyArcPersonas = [
  { group: 'teen', gender: 'male', label: '半大少年' },
  { group: 'teen', gender: 'female', label: '半大少女' },
  { group: 'youth', gender: 'male', label: '青年男性' },
  { group: 'youth', gender: 'female', label: '青年女性' },
  { group: 'adult', gender: 'male', label: '成年男性' },
  { group: 'adult', gender: 'female', label: '成年女性' },
  { group: 'vet', gender: 'male', label: '中年男性' },
  { group: 'vet', gender: 'female', label: '中年女性' },
];
const _storyArcCfg = _obj(_data.questBoard && _data.questBoard.storyArc);
const _storyAwayAdvanceDays = Number(_storyArcCfg.awayAdvanceDays) || 10;
const _storyPendingExpireMsgs = Number(_storyArcCfg.pendingExpireMessages) || 6;
const _storyEncounterCooldownMsgs = Number(_storyArcCfg.encounterCooldownMessages) || 20;
const _storyMaxCompleted = Number(_storyArcCfg.maxCompleted) || 12;
const _storyNewTownOmenChance = Number.isFinite(Number(_storyArcCfg.newTownOmenChance))
  ? Number(_storyArcCfg.newTownOmenChance)
  : 0.35;

const _hasStoryArcNode = !!(
  _hasQb
  && Object.prototype.hasOwnProperty.call(_qb, '剧情')
  && _qb['剧情']
  && typeof _qb['剧情'] === 'object'
  && !Array.isArray(_qb['剧情'])
);
const _storyArcNode = _hasStoryArcNode ? _qb['剧情'] : {};
const _storyArcExistKeys = _hasStoryArcNode
  ? Object.keys(_storyArcNode).filter((k) => !_storyArcUnsafeKeys.has(k))
  : [];

const _normStoryStage = (raw) => {
  const s = _txt(raw).trim();
  if (/终局|终幕|结局|收束|最终/.test(s)) return '终局';
  if (/变局|转折|深入|二幕|中段/.test(s)) return '变局';
  return '起势';
};
const _normStorySource = (raw) => (/世界书|既有|原版|同伴/.test(_txt(raw).trim()) ? '世界书' : '原创');
const _storySameLoc = (loc) => {
  const s = _txt(loc).trim();
  if (!s || (!_region.key && !_region.name)) return false;
  return _sameRegion(_region, s, s);
};

const _storyArcCompleted = (() => {
  const raw = _storyArcNode['已完结'];
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const r = _obj(item);
    const title = _stripBackendTags(_txt(r['标题']).trim()) || _txt(r['标题']).trim();
    const hero = _txt(r['主角名'] || r['主角']).trim();
    if (!title && !hero) continue;
    out.push({
      id: _txt(r['id'] || r['编号']).trim(),
      title,
      hero,
      ending: _txt(r['结局']).trim(),
      date: _normalizeDay(r['结案日'] || r['日期']) || _txt(r['结案日'] || r['日期']).trim(),
    });
  }
  return out.slice(-_storyMaxCompleted);
})();

const _storyArcActive = (() => {
  const raw = _storyArcNode['进行中'];
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = _obj(raw);
  const title = _stripBackendTags(_txt(r['标题']).trim()) || _txt(r['标题']).trim();
  const h = _obj(r['主角']);
  const heroName = _txt(h['姓名'] || h['名字'] || r['主角名']).trim();
  if (!title && !heroName) return null;
  const id = _txt(r['id'] || r['编号']).trim() || 'arc_cur';
  const rank = _txt(r['等级']).trim() || 'B';
  const stage = _normStoryStage(r['阶段']);
  const location = _txt(r['地点']).trim();
  const updatedRaw = _txt(r['更新日']).trim();
  const updatedDay = _normalizeDay(updatedRaw) || updatedRaw;
  const updatedOrd = updatedDay ? _dayOrdinal(updatedDay) : null;
  const rawRecaps = r['纪要'];
  const recaps = Array.isArray(rawRecaps)
    ? rawRecaps.map((x) => _txt(x).trim()).filter(Boolean).slice(-4)
    : (_txt(rawRecaps).trim() ? [_txt(rawRecaps).trim()] : []);
  const away = r['分道'] === true;
  const pendingWrap = r['待收束'] === true;
  return {
    id,
    title: title || `${heroName}的篇章`,
    rank,
    stage,
    location,
    sameRegion: _storySameLoc(location),
    updatedDay,
    updatedOrd,
    hero: {
      name: heroName || '无名主角',
      source: _normStorySource(h['来源'] || r['来源']),
      identity: _txt(h['身份']).trim(),
      obsession: _txt(h['执念']).trim(),
      impression: _txt(h['印象']).trim(),
    },
    situation: _txt(r['现状']).trim(),
    recaps,
    away,
    pendingWrap,
  };
})();

const _storyArcPending = (() => {
  if (_storyArcActive) return null;
  const raw = _storyArcNode['待开启'];
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = _obj(raw);
  const msgRaw = _txt(r['消息数']).trim();
  const msgCount = msgRaw !== '' && Number.isFinite(Number(msgRaw)) ? Number(msgRaw) : null;
  if (msgCount !== null && _msgCount > msgCount + _storyPendingExpireMsgs) return null;
  const roleName = _txt(r['角色名'] || r['角色']).trim();
  const theme = _txt(r['题材倾向'] || r['方向']).trim();
  if (!roleName && !theme && msgCount === null) return null;
  return { roleName, theme, msgCount };
})();

const _storyArcOmen = (() => {
  if (_storyArcActive) return null;
  const raw = _storyArcNode['前兆'];
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = _obj(raw);
  const title = _stripBackendTags(_txt(r['标题']).trim()) || _txt(r['标题']).trim();
  const hook = _txt(r['引子']).trim();
  const heroName = _txt(r['主角名'] || r['主角']).trim();
  if (!title && !hook) return null;
  const location = _txt(r['地点']).trim();
  const kind = _txt(r['形态']).trim();
  const alias = _txt(r['称呼']).trim();
  const rawClues = Array.isArray(r['特征词'])
    ? r['特征词']
    : (_txt(r['特征词']).trim() ? _txt(r['特征词']).trim().split(/[、,，/\s]+/) : []);
  const clues = rawClues
    .map((x) => _txt(x).trim())
    .filter((x) => x.length >= 2 && x.length <= 6)
    .slice(0, 4);
  const msgRaw = _txt(r['消息数']).trim();
  const msgCount = msgRaw !== '' && Number.isFinite(Number(msgRaw)) ? Math.floor(Number(msgRaw)) : null;
  const wakeRaw = _txt(r['续接消息数']).trim();
  const wakeMsgCount = wakeRaw !== '' && Number.isFinite(Number(wakeRaw)) ? Math.floor(Number(wakeRaw)) : null;
  const panelWoken = Boolean(wakeMsgCount !== null && _curTurnBase <= wakeMsgCount + _storyPendingExpireMsgs);
  return {
    id: _txt(r['id'] || r['编号']).trim(),
    title: title || (kind === '擦肩' ? (alias || '旅途偶遇') : (heroName ? `${heroName}的传闻` : '未知前兆')),
    rank: _txt(r['等级']).trim() || 'B',
    source: _normStorySource(r['来源']),
    kind,
    heroName,
    alias,
    location,
    sameRegion: _storySameLoc(location),
    hook,
    clues,
    msgCount,
    wakeMsgCount,
    panelWoken,
    locked: r['锁定'] === true,
  };
})();

const _storyArcVisitedRegions = Array.isArray(_storyArcNode['已偶遇区'])
  ? _storyArcNode['已偶遇区'].map((x) => _txt(x).trim()).filter(Boolean).slice(-12)
  : [];
const _storyRegionAlreadyMet = (() => {
  if (_storyArcVisitedRegions.some((loc) => _storySameLoc(loc))) return true;
  let startIdx = _chatList.length - 1;
  if (_lastNonSysIsAssistant === true) {
    while (startIdx >= 0) {
      const tailMsg = _chatList[startIdx];
      startIdx -= 1;
      if (tailMsg && typeof tailMsg === 'object' && !tailMsg.is_system) break;
    }
  }
  let scanned = 0;
  for (let i = startIdx; i >= 0 && scanned < 50; i -= 1) {
    const m = _chatList[i];
    if (!m || typeof m !== 'object' || m.is_system) continue;
    const v = m.variables && typeof m.variables === 'object' ? m.variables[m.swipe_id ?? 0] : null;
    const hs = (v && typeof v === 'object' ? v.stat_data : null) || (m.stat && typeof m.stat === 'object' ? m.stat : null);
    if (!hs || typeof hs !== 'object') continue;
    scanned += 1;
    const hStory = _obj(_obj(_obj(hs['事件'])['任务情报板'])['剧情']);
    const hDoneLen = Array.isArray(hStory['已完结']) ? hStory['已完结'].length : 0;
    if (hDoneLen !== _storyArcCompleted.length) continue;
    const hOm = _obj(hStory['前兆']);
    if (_txt(hOm['形态']).trim() === '擦肩' && _storySameLoc(hOm['地点'])) return true;
    const hAct = _obj(hStory['进行中']);
    if (_txt(hAct['地点']).trim() && _storySameLoc(hAct['地点'])) return true;
  }
  return false;
})();

const _storyHeroSepRe = /[·•・‧･.\s]/;
const _storyHeroSepHeadRe = /^[·•・‧･.\s]/;
const _storyRelAbsentHint = (heroName) => {
  const name = _txt(heroName).trim();
  if (!name || _storyArcUnsafeKeys.has(name)) return '';
  const relRoot = _obj(_sd['关系列表']);
  let relKey = '';
  if (
    Object.prototype.hasOwnProperty.call(relRoot, name)
    && relRoot[name]
    && typeof relRoot[name] === 'object'
    && !Array.isArray(relRoot[name])
  ) {
    relKey = name;
  } else if (name.length >= 2 && !_storyHeroSepRe.test(name)) {
    for (const k of Object.keys(relRoot)) {
      if (!k || _storyArcUnsafeKeys.has(k)) continue;
      const v = relRoot[k];
      if (!v || typeof v !== 'object' || Array.isArray(v)) continue;
      if (k.length <= name.length || !k.startsWith(name)) continue;
      if (!_storyHeroSepHeadRe.test(k.slice(name.length, name.length + 1))) continue;
      if (relKey) { relKey = ''; break; }
      relKey = k;
    }
  }
  const rel = relKey ? _obj(relRoot[relKey]) : {};
  if (!Object.keys(rel).length || rel['_隐藏'] === true || rel['在场'] === true) return '';
  const outfit = _txt(rel['着装']).replace(/[\r\n]+/g, ' ').trim().slice(0, 40);
  const bg = _txt(rel['背景故事']).replace(/[\r\n]+/g, ' ').trim().slice(0, 80);
  const bits = [];
  if (outfit) bits.push(`着装：${outfit}`);
  if (bg) bits.push(`背景：${bg}`);
  return bits.join('；');
};

const _storyArcTitleSet = new Set();
const _storyArcNormTitleSet = new Set();
const _addStoryArcTitle = (t) => {
  const clean = _stripBackendTags(_txt(t).trim()) || _txt(t).trim();
  if (!clean) return;
  _storyArcTitleSet.add(clean);
  const nt = _stripTaskTitle(clean);
  if (nt) _storyArcNormTitleSet.add(nt);
};
if (_storyArcActive) _addStoryArcTitle(_storyArcActive.title);
if (_storyArcOmen) _addStoryArcTitle(_storyArcOmen.title);
for (const c of _storyArcCompleted) _addStoryArcTitle(c.title);

const _isStoryArcTitle = (title) => {
  const clean = _stripBackendTags(_txt(title).trim()) || _txt(title).trim();
  if (!clean) return false;
  if (_storyArcTitleSet.has(clean)) return true;
  const nt = _stripTaskTitle(clean);
  return !!(nt && _storyArcNormTitleSet.has(nt));
};

const _storyArcClimax = Boolean(_storyArcActive && _storyArcActive.stage === '终局' && !_storyArcActive.away);
const _storyArcDiaryMeta = _storyArcActive ? _findDiaryMeta(_storyArcActive.id, _storyArcActive.title) : null;
const _storyArcUsedIds = new Set([
  ...(_storyArcActive ? [_storyArcActive.id] : []),
  ...(_storyArcOmen && _storyArcOmen.id ? [_storyArcOmen.id] : []),
  ..._storyArcCompleted.map((c) => c.id).filter(Boolean),
]);
const _storyArcNewId = (() => {
  const rng = _makeRng(`story_id|${_day}|${_curTurnBase}|${_region.key || _region.name || 'world'}`);
  for (let i = 0; i < 8; i += 1) {
    const hex = Math.floor(rng() * 0x10000).toString(16).padStart(4, '0');
    const cand = `arc_${hex}`;
    if (!_storyArcUsedIds.has(cand)) return cand;
  }
  return `arc_${((_curTurnBase * 2654435761) >>> 0).toString(16).slice(0, 4).padStart(4, '0')}`;
})();
const _storySaveSalt = _txt(
  (_stCtx && (_stCtx.chatId || _stCtx.name1))
  || _lastVisitDay
  || _qb['更新日']
  || '',
).trim();
const _storySwipeMeta = (() => {
  if (_lastNonSysIsAssistant !== true) return { offset: 0, baseText: '' };
  for (let i = _chatList.length - 1; i >= 0; i -= 1) {
    const m = _chatList[i];
    if (!m || typeof m !== 'object' || m.is_system) continue;
    const sw = Array.isArray(m.swipes) ? m.swipes : [];
    const first = sw.length > 0 ? _txt(sw[0]) : _txt(m.mes);
    return { offset: sw.length, baseText: first };
  }
  return { offset: 0, baseText: '' };
})();
const _storySwipeOffset = _storySwipeMeta.offset;
const _storyArcSeedMsg = (_storyArcPending && _storyArcPending.msgCount !== null)
  ? _storyArcPending.msgCount
  : _curTurnBase;
const _readStoryGenderPref = () => {
  try {
    const raw = typeof localStorage !== 'undefined' && localStorage && typeof localStorage.getItem === 'function'
      ? localStorage.getItem(_qa.STORY_GENDER_KEY) || ''
      : '';
    return _qa.normalizeStoryGenderPref(raw);
  } catch {
    return { mode: 'random', value: '' };
  }
};
const _storyArcPickRoll = (() => {
  if (!_emitPlot) return { archetype: null, personaLabel: '', customGender: '' };
  const useDet = typeof qaDeterministicGen === 'boolean' && qaDeterministicGen;
  const regionTag = _region.key || _region.name || 'world';
  let dynSalt = '';
  if (!useDet) {
    const anchorKey = `${_storySaveSalt}|${_storyArcSeedMsg}|${regionTag}`;
    if (_storySwipeOffset === 0) {
      dynSalt = `r:${Math.floor(Math.random() * 0x100000000).toString(36)}|t:${Date.now().toString(36)}`;
      try {
        // Owner: 任务助手剧情引导条（仅 _emitPlot 分支写入）
        // Lifecycle: 当前浏览器标签页内存会话；仅用于同楼 right-swipe 复用首滑随机盐
        // Cleanup: 同楼新掷时原地覆盖，刷新页面后自动释放（缺失时降级使用 swipes[0] 文本盐）
        globalThis.__PW_QA_STORY_ROLL_ANCHOR__ = { key: anchorKey, salt: dynSalt };
      } catch {
        /* 忽略只读全局环境 */
      }
    } else {
      let anchor = null;
      try {
        anchor = globalThis.__PW_QA_STORY_ROLL_ANCHOR__ || null;
      } catch {
        anchor = null;
      }
      if (anchor && anchor.key === anchorKey && typeof anchor.salt === 'string' && anchor.salt) {
        dynSalt = anchor.salt;
      } else {
        const b = _storySwipeMeta.baseText || '';
        dynSalt = `fb:${b.length}:${b.slice(0, 24)}`;
      }
    }
  }
  const seedBase = `story_arch|${_day}|${_storyArcSeedMsg}|${regionTag}|${_storySaveSalt}${dynSalt ? `|${dynSalt}` : ''}`;
  const rng = _makeRng(seedBase);
  const archIdx = (Math.floor(rng() * _storyArcArchetypes.length) + _storySwipeOffset) % _storyArcArchetypes.length;
  const archetype = _storyArcArchetypes[archIdx] || _storyArcArchetypes[0];
  const genderPref = _readStoryGenderPref();
  if (genderPref.mode === 'custom' && genderPref.value) {
    return { archetype, personaLabel: '', customGender: genderPref.value };
  }
  let personaPool = archetype.ageGroups
    ? _storyArcPersonas.filter((p) => archetype.ageGroups.includes(p.group))
    : _storyArcPersonas;
  const pickedGender = (genderPref.mode === 'female' || genderPref.mode === 'male')
    ? genderPref.mode
    : (((Math.floor(rng() * 2) + _storySwipeOffset) % 2 === 0) ? 'male' : 'female');
  const agePool = personaPool.filter((p) => p.gender === pickedGender);
  if (agePool.length) personaPool = agePool;
  const persona = personaPool[(Math.floor(rng() * personaPool.length) + _storySwipeOffset) % personaPool.length] || personaPool[0] || _storyArcPersonas[0];
  return { archetype, personaLabel: persona.label, customGender: '' };
})();
const _storyArcPickArchetype = _storyArcPickRoll.archetype;
const _storyArcPickPersona = _storyArcPickRoll.personaLabel;
const _storyArcPickCustomGender = _storyArcPickRoll.customGender;
const _storyArcHasCompletedKey = _hasStoryArcNode && Object.prototype.hasOwnProperty.call(_storyArcNode, '已完结');
const _storyArcHasCompletedArr = _storyArcHasCompletedKey && Array.isArray(_storyArcNode['已完结']);
const _storyArcHasActiveKey = _hasStoryArcNode && Object.prototype.hasOwnProperty.call(_storyArcNode, '进行中');
const _storyArcHasOmenKey = _hasStoryArcNode && Object.prototype.hasOwnProperty.call(_storyArcNode, '前兆');
const _storyArcHasPendingKey = _hasStoryArcNode && Object.prototype.hasOwnProperty.call(_storyArcNode, '待开启');
