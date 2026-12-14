// 剧情篇章（他者成长弧光 · 极简三拍）纯节点解析与原创弧光原型常量（位于 40-notes-board-state.js 之前，零跨模块依赖）。
const _storyArcUnsafeKeys = new Set(['__proto__', 'constructor', 'prototype']);
const _storyArcArchetypes = [
  { tag: '旧序承重', desc: '边缘继承者直面家族或领地困局，在逃避、接管权力与打破旧制之间抉择' },
  { tag: '微末破局', desc: '出身底层的工匠、学徒或无名者立志出头，在既得利益打压、妥协与冒险反击间寻求破局' },
  { tag: '破信追真', desc: '体制内执法人、学者或教士追查异常触及体系腐朽，在信仰崩塌后重写立场' },
  { tag: '灾厄负身', desc: '背负失控造物、诅咒或危险异变的当事人，在自毁、封印、逃亡与掌控间挣扎' },
  { tag: '孤军守土', desc: '边疆守军、流亡首领或孤城执事面对多方夹击，在妥协、牺牲与死战间求生' },
  { tag: '灰途枭雄', desc: '底层混混、流放者或地下掮客借乱局崛起，在立规自保与彻底铁血间异化' },
  { tag: '远征开拓', desc: '背负遗愿或学术执念的开拓者组建远征，在未知险境、同行私心与代价间蜕变' },
];
const _storyArcCfg = _obj(_data.questBoard && _data.questBoard.storyArc);
const _storyAwayAdvanceDays = Number(_storyArcCfg.awayAdvanceDays) || 10;
const _storyPendingExpireMsgs = Number(_storyArcCfg.pendingExpireMessages) || 6;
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
      archetype: _txt(r['原型']).trim(),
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
  return {
    id: _txt(r['id'] || r['编号']).trim(),
    title: title || (heroName ? `${heroName}的传闻` : '未知前兆'),
    rank: _txt(r['等级']).trim() || 'B',
    source: _normStorySource(r['来源']),
    heroName,
    location,
    sameRegion: _storySameLoc(location),
    hook,
    locked: r['锁定'] === true,
  };
})();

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
  const rng = _makeRng(`story_id|${_day}|${_msgCount}|${_region.key || _region.name || 'world'}`);
  for (let i = 0; i < 8; i += 1) {
    const hex = Math.floor(rng() * 0x10000).toString(16).padStart(4, '0');
    const cand = `arc_${hex}`;
    if (!_storyArcUsedIds.has(cand)) return cand;
  }
  return `arc_${((_msgCount * 2654435761) >>> 0).toString(16).slice(0, 4).padStart(4, '0')}`;
})();
const _storyArcPickArchetype = (() => {
  const recentSet = new Set(_storyArcCompleted.slice(-4).map((c) => c.archetype).filter(Boolean));
  const pool = _storyArcArchetypes.filter((a) => !recentSet.has(a.tag));
  const list = pool.length ? pool : _storyArcArchetypes;
  const rng = _makeRng(`story_arch|${_day}|${_msgCount}|${_region.key || _region.name || 'world'}`);
  return list[Math.floor(rng() * list.length)] || _storyArcArchetypes[0];
})();
const _storyArcHasCompletedKey = _hasStoryArcNode && Object.prototype.hasOwnProperty.call(_storyArcNode, '已完结');
const _storyArcHasCompletedArr = _storyArcHasCompletedKey && Array.isArray(_storyArcNode['已完结']);
const _storyArcHasActiveKey = _hasStoryArcNode && Object.prototype.hasOwnProperty.call(_storyArcNode, '进行中');
const _storyArcHasOmenKey = _hasStoryArcNode && Object.prototype.hasOwnProperty.call(_storyArcNode, '前兆');
const _storyArcHasPendingKey = _hasStoryArcNode && Object.prototype.hasOwnProperty.call(_storyArcNode, '待开启');
