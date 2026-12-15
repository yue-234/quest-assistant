// 剧情篇章（他者成长弧光 · 极简三拍）纯节点解析与原创弧光原型常量（位于 40-notes-board-state.js 之前，零跨模块依赖）。
const _storyArcUnsafeKeys = new Set(['__proto__', 'constructor', 'prototype']);
const _storyArcArchetypes = [
  { tag: '王道试炼', ageGroups: ['teen', 'youth', 'adult'], desc: '年轻剑士、见习骑士或兽族战士立誓挑战强敌、魔物巢穴或公会高阶试炼，在并肩作战与切磋磨合中成长' },
  { tag: '奇遇同行', desc: '带着神秘信物、迷途魔宠，或被会说话的物灵与古怪诅咒缠上的旅人或诗人，撞进一场轻快奇幻旅途并收获羁绊' },
  { tag: '隐姓出逃', ageGroups: ['teen', 'youth', 'adult'], desc: '悄悄离家或藏起真实身份的候补圣职、落难信使或逃避联姻的贵族后裔，在躲避追兵、闹出笑话与见识世间冷暖的同行中真正独立' },
  { tag: '异族初行', desc: '初次远行的精灵、兽耳族、翼民、龙裔或诗灵以独特视角看待外界，在风俗碰撞、突发风波与同行守护间找到去处' },
  { tag: '秘境寻踪', desc: '追寻失落圣遗物、精灵古林遗迹或古代神龛的流浪施法者、弓手或寻宝猎人，在未知险境、古老谜题与信任间破局' },
  { tag: '家徽风波', ageGroups: ['teen', 'youth', 'adult'], desc: '骄傲爱惹事的领主后裔、部族继承人或骑士侍从，卷入比武大会、领地宿怨或家门危机，在酒馆闹剧与扛起责任间蜕变' },
  { tag: '民俗狩魔', desc: '追踪变异魔兽、血族夜影或乡野古老诅咒的猎魔游侠、圣堂教士或流浪药师，在诡异流言与难辨善恶的真相间斩断灾厄' },
  { tag: '旧部重甲', ageGroups: ['adult', 'vet'], desc: '挂剑多年的老骑士、旧佣兵团旗手或退隐老兵，因昔日战友遗愿或旧部下落重披铁甲，在新旧交替间打完最后一战' },
  { tag: '铁笼破枷', desc: '身陷捕奴队、黑市拍卖或角斗场的兽族斗士、异族战俘或落难剑士，在搏杀、赎身与逃亡中夺回自由与尊严' },
  { tag: '异血宿命', desc: '背负龙裔古血、魔兽契约、奇异咒印或暗夜旧怨的独行旅者被卷入风波，在追猎、试探与抉择间改写命运' },
];
const _storyArcPersonas = [
  { group: 'teen', gender: 'm', label: '半大少年' },
  { group: 'teen', gender: 'f', label: '半大少女' },
  { group: 'youth', gender: 'm', label: '青年男性' },
  { group: 'youth', gender: 'f', label: '青年女性' },
  { group: 'adult', gender: 'm', label: '成年男性' },
  { group: 'adult', gender: 'f', label: '成年女性' },
  { group: 'vet', gender: 'm', label: '中年男性' },
  { group: 'vet', gender: 'f', label: '中年女性' },
];
const _storyArcQuirks = [
  { text: '嘴硬爱逞强却总被细节出卖' },
  { text: '精打细算爱砍价但关键时刻很讲义气' },
  { excludeTags: ['铁笼破枷'], text: '方向感很差却偏偏不肯承认迷路' },
  { excludeTags: ['铁笼破枷'], text: '习惯随手在皮面手札里记账或涂画见闻' },
  { excludeTags: ['铁笼破枷'], text: '对吃食酒水很挑剔却意外好打交道' },
  { text: '说话直来直去、见了荒唐事总忍不住当面调侃' },
  { excludeTags: ['家徽风波', '铁笼破枷'], text: '表面懒散怕麻烦、遇上正事却异常较真' },
  { text: '喜欢跟陌生人打小赌或切磋较劲' },
  { text: '总把随身旧物件擦拭修补得一尘不染' },
  { text: '警惕心重、落座前总要先看清出口与退路' },
  { excludeTags: ['铁笼破枷'], text: '对各地奇闻怪谈着迷、动不动就追着打听' },
  { ageGroups: ['teen', 'youth'], excludeTags: ['旧部重甲', '铁笼破枷'], text: '说话爱端架子、喜欢给寻常物件和招式起夸张名号，一被戳穿就耳朵发红' },
  { excludeTags: ['旧部重甲', '家徽风波'], text: '反应总是慢半拍、思路常拐到奇怪的地方，却偶尔一语道破要害' },
  { ageGroups: ['teen', 'youth'], excludeTags: ['旧部重甲', '家徽风波', '铁笼破枷'], text: '极度怕生、一被搭话就眼神乱飘、说话结巴，还拼命想装出老练镇定' },
  { excludeTags: ['家徽风波'], text: '表情极少、说话惜字如金，却对小动物或甜食毫无抵抗力' },
  { excludeTags: ['王道试炼', '家徽风波'], text: '总是笑眯眯客客气气，话里却常带不动声色的试探与绵里藏针' },
  { excludeTags: ['铁笼破枷', '隐姓出逃', '异血宿命', '旧部重甲'], text: '极度自来熟、聊两句就像相识多年，热心过头常顺手帮倒忙' },
  { excludeTags: ['旧部重甲', '铁笼破枷'], text: '运气奇差、走两步就能撞上倒霉事，却早已习惯沉着善后、总能歪打正着' },
  { excludeTags: ['隐姓出逃', '铁笼破枷'], text: '举止浮夸爱吹牛、见人就爱顺口夸两句，真遇事反倒比谁都靠谱' },
  { excludeTags: ['旧部重甲', '铁笼破枷', '王道试炼', '隐姓出逃', '民俗狩魔'], text: '爱凑热闹看戏、总在旁边小声点评局势，真烧到自己头上了才忙着开溜' },
  { excludeTags: ['铁笼破枷', '旧部重甲'], text: '极度讲究整洁规整，见不得东西摆歪或衣领起皱，忍不住顺手替人整理' },
  { excludeTags: ['铁笼破枷', '家徽风波'], text: '随时随地都能靠着打盹、迷迷糊糊像没睡醒，一碰正事眼神立刻清亮' },
  { genders: ['f'], ageGroups: ['youth', 'adult'], excludeTags: ['旧部重甲', '铁笼破枷'], text: '容貌出众、乍看颇有威势，一开口却天真糊涂、经常闹出让人哭笑不得的误会' },
  { ageGroups: ['teen', 'youth', 'adult'], excludeTags: ['旧部重甲', '铁笼破枷'], text: '神情真诚无辜，却总能用最平静的语气说出最戳痛处的实话，说完还一脸理所当然' },
  { ageGroups: ['teen', 'youth', 'adult'], excludeTags: ['铁笼破枷', '旧部重甲', '异血宿命'], text: '张口闭口都是自家姐姐或妹妹的好，挑特产买礼物比赶正事还上心' },
  { genders: ['f'], ageGroups: ['adult', 'vet'], excludeTags: ['铁笼破枷'], text: '嘴上爱念叨挑毛病，行动却操心别人冷暖吃喝、动不动就塞干粮或顺手护短' },
  { excludeTags: ['铁笼破枷'], text: '迷信运势占卜，动不动抛硬币或看云色测算，嘴里常念叨吉兆与避讳' },
  { excludeTags: ['铁笼破枷'], text: '白天胆大包天敢闯险地，一进暗处或听到幽魂异闻就脊背发凉硬撑面子' },
  { excludeTags: ['铁笼破枷', '旧部重甲'], text: '热衷收集稀奇古怪的小石子、旧徽章或异域瓶罐，一聊起藏品就两眼放光' },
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

const _storyRelAbsentHint = (heroName) => {
  const name = _txt(heroName).trim();
  if (!name || _storyArcUnsafeKeys.has(name)) return '';
  const rel = _obj(_obj(_sd['关系列表'])[name]);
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
const _storySwipeOffset = (() => {
  if (_lastNonSysIsAssistant !== true) return 0;
  for (let i = _chatList.length - 1; i >= 0; i -= 1) {
    const m = _chatList[i];
    if (!m || typeof m !== 'object' || m.is_system) continue;
    return Array.isArray(m.swipes) ? m.swipes.length : 0;
  }
  return 0;
})();
const _storyArcSeedMsg = (_storyArcPending && _storyArcPending.msgCount !== null)
  ? _storyArcPending.msgCount
  : _curTurnBase;
const _storyCoprimeStep = (len) => {
  if (len <= 1) return 1;
  for (const s of [7, 5, 3, 2, 1]) {
    if (len % s !== 0) return s;
  }
  return 1;
};
const _storyArcPickRoll = (() => {
  const rng = _makeRng(`story_arch|${_day}|${_storyArcSeedMsg}|${_region.key || _region.name || 'world'}|${_storySaveSalt}`);
  const archIdx = (Math.floor(rng() * _storyArcArchetypes.length) + _storySwipeOffset) % _storyArcArchetypes.length;
  const archetype = _storyArcArchetypes[archIdx] || _storyArcArchetypes[0];
  const personaPool = archetype.ageGroups
    ? _storyArcPersonas.filter((p) => archetype.ageGroups.includes(p.group))
    : _storyArcPersonas;
  const persona = personaPool[(Math.floor(rng() * personaPool.length) + _storySwipeOffset) % personaPool.length] || _storyArcPersonas[0];
  const quirkPool = _storyArcQuirks.filter((q) => (
    (!q.genders || q.genders.includes(persona.gender))
    && (!q.ageGroups || q.ageGroups.includes(persona.group))
    && (!q.excludeTags || !q.excludeTags.includes(archetype.tag))
  ));
  const activeQuirks = quirkPool.length ? quirkPool : _storyArcQuirks;
  const quirkStep = _storyCoprimeStep(activeQuirks.length);
  const quirkObj = activeQuirks[(Math.floor(rng() * activeQuirks.length) + _storySwipeOffset * quirkStep) % activeQuirks.length] || activeQuirks[0];
  return { archetype, profile: `${persona.label}，${quirkObj.text}，种族与出身贴合当地风土` };
})();
const _storyArcPickArchetype = _storyArcPickRoll.archetype;
const _storyArcPickProfile = _storyArcPickRoll.profile;
const _storyArcHasCompletedKey = _hasStoryArcNode && Object.prototype.hasOwnProperty.call(_storyArcNode, '已完结');
const _storyArcHasCompletedArr = _storyArcHasCompletedKey && Array.isArray(_storyArcNode['已完结']);
const _storyArcHasActiveKey = _hasStoryArcNode && Object.prototype.hasOwnProperty.call(_storyArcNode, '进行中');
const _storyArcHasOmenKey = _hasStoryArcNode && Object.prototype.hasOwnProperty.call(_storyArcNode, '前兆');
const _storyArcHasPendingKey = _hasStoryArcNode && Object.prototype.hasOwnProperty.call(_storyArcNode, '待开启');
