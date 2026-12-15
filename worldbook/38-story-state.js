// 剧情篇章（他者成长弧光 · 极简三拍）纯节点解析与原创弧光原型常量（位于 40-notes-board-state.js 之前，零跨模块依赖）。
const _storyArcUnsafeKeys = new Set(['__proto__', 'constructor', 'prototype']);
const _storyArcArchetypes = [
  { tag: '旧序承重', desc: '落魄骑士、边缘贵族继承人或没落魔法世家后裔直面家族旧誓与领地倾轧，在逃避、接过佩剑与打破陈旧家规间抉择' },
  { tag: '微末破局', desc: '底层佣兵、无名剑士、流浪吟游诗人或初出茅庐的冒险者凭胆识闯荡险境，在强权压迫、现实妥协与孤身突围间闯出自己的道路' },
  { tag: '破信追真', desc: '圣堂骑士、教会神官、王国骑士团成员或结界守望者追查异端与失踪案时撞破上层隐秘，在盲从旧誓与重写信念间抉择' },
  { tag: '灾厄负身', desc: '身负古龙余焰、魔族血脉、失控咒印或古老神明契约的逃亡者，在追猎、力量反噬与驯服宿命间挣扎求生' },
  { tag: '孤军守土', desc: '边境要塞指挥官、流亡骑士团长、边境游侠或守关圣职者面对魔潮逼近与多方夹击，在割舍、死守与孤注一掷突围间抉择' },
  { tag: '灰途枭雄', desc: '流放暗杀者、自由海盗、地下赏金首领或背叛旧主的黑袍法师借乱局崛起，在重情守诺与彻底冷酷间蜕变或异化' },
  { tag: '秘境寻踪', desc: '追寻失落圣遗物、远古龙裔秘境、精灵古林遗迹或故人遗愿的冒险队长、流浪剑士或游侠，在未知奇境、古老试炼与人心考验间蜕变' },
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
  const rng = _makeRng(`story_arch|${_day}|${_msgCount}|${_region.key || _region.name || 'world'}`);
  return _storyArcArchetypes[Math.floor(rng() * _storyArcArchetypes.length)] || _storyArcArchetypes[0];
})();
const _storyArcHasCompletedKey = _hasStoryArcNode && Object.prototype.hasOwnProperty.call(_storyArcNode, '已完结');
const _storyArcHasCompletedArr = _storyArcHasCompletedKey && Array.isArray(_storyArcNode['已完结']);
const _storyArcHasActiveKey = _hasStoryArcNode && Object.prototype.hasOwnProperty.call(_storyArcNode, '进行中');
const _storyArcHasOmenKey = _hasStoryArcNode && Object.prototype.hasOwnProperty.call(_storyArcNode, '前兆');
const _storyArcHasPendingKey = _hasStoryArcNode && Object.prototype.hasOwnProperty.call(_storyArcNode, '待开启');
