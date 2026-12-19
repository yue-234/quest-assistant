const _int = (v) => { const m = String(v ?? '').replace(/[,，]/g, '').match(/-?\d+/); return m ? Number(m[0]) : 0; };
const _obj = (v) => (v && typeof v === 'object' && !Array.isArray(v)) ? v : {};
const _txt = (v) => (typeof v === 'string' ? v : (typeof v === 'number' && Number.isFinite(v) ? String(v) : ''));
const _escPtr = (s) => _txt(s).replace(/~/g, '~0').replace(/\//g, '~1');
const _isNullCore = typeof destinyImmersiveMode === 'function'
  ? !!destinyImmersiveMode()
  : _txt(typeof getvar === 'function' ? getvar('系统核心', { scope: 'local', defaults: '' }) : '').trim() === 'null核心';

let _sd = typeof getvar === 'function' ? getvar('stat_data', { defaults: {} }) : {};
if (typeof _sd === 'string') { try { _sd = JSON.parse(_sd); } catch (e) { _sd = {}; } }
if (!_sd || typeof _sd !== 'object') _sd = {};

const _stCtx = (() => {
  try {
    if (typeof SillyTavern !== 'object' || !SillyTavern) return null;
    return typeof SillyTavern.getContext === 'function' ? SillyTavern.getContext() : null;
  } catch (e) { return null; }
})();
const _chatList = (() => {
  try {
    if (_stCtx && Array.isArray(_stCtx.chat)) return _stCtx.chat;
    if (typeof SillyTavern === 'object' && SillyTavern && Array.isArray(SillyTavern.chat)) return SillyTavern.chat;
    return [];
  } catch (e) { return []; }
})();
const _shortMsgCount = _qa.effectiveChatCount(_chatList);
const _msgCount = _qa.progressChatCount(_chatList);
const _lastNonSysIsAssistant = _qa.lastNonSystemIsAssistant(_chatList);
const _curTurnBase = _lastNonSysIsAssistant === true ? Math.max(0, _msgCount - 1) : _msgCount;
const _lastId = (typeof lastUserMessageId === 'number' && lastUserMessageId >= 0)
  ? lastUserMessageId
  : (_chatList.length > 0 ? _chatList.length - 1 : -1);

const _world = _obj(_sd['世界']);
const _player = _obj(_sd['主角']);
const _playerLifeTier = _qa.parseLifeTier(_player['生命层级'], _player['等级']);

const _normalizeDay = _qa.normalizeDay;
const _day = _normalizeDay(_world['时间']);

// 区域识别与地理判定统一委托至 shared/geo.js（经 _qa 编译注入，前后端零重复）
const _normGeo = _qa.normGeo;
const _splitLoc = _qa.splitLoc;
const _macroRegionRe = _qa.MACRO_REGION_SUFFIX;
const _provinceRegionRe = _qa.PROVINCE_REGION_SUFFIX;
const _parseGeoObj = (raw) => {
  let v = raw;
  if (typeof v === 'string') {
    const s = v.trim();
    if (!s || s[0] !== '{') return null;
    try { v = JSON.parse(s); } catch (e) { return null; }
  }
  return (v && typeof v === 'object' && !Array.isArray(v) && Array.isArray(v.places) && v.places.length > 0) ? v : null;
};
const _geoData = (() => {
  try {
    if (typeof getvar === 'function') {
      const g = _parseGeoObj(getvar('runtime_geo_compact_data', { scope: 'local', defaults: null }));
      if (g) return g;
    }
  } catch (e) {}
  try {
    if (typeof getLocalVar === 'function') {
      const g = _parseGeoObj(getLocalVar('runtime_geo_compact_data', { defaults: {} }));
      if (g) return g;
    }
  } catch (e) {}
  try {
    if (typeof SillyTavern === 'object' && SillyTavern) {
      const ctx = typeof SillyTavern.getContext === 'function' ? SillyTavern.getContext() : null;
      const metaVars = (ctx && ctx.chatMetadata && ctx.chatMetadata.variables) || (SillyTavern.chatMetadata && SillyTavern.chatMetadata.variables);
      const g = _parseGeoObj(metaVars && metaVars.runtime_geo_compact_data);
      if (g) return g;
    }
  } catch (e) {}
  return {};
})();
const _isProvincePlace = _qa.isProvincePlace;
const _resolveRegionText = (rawText) => _qa.resolveRegionText(rawText, _geoData);
const _region = _resolveRegionText(_world['地点']);
const _rawWorldLoc = _txt(_world['地点']).trim();
const _godNationName = _txt(_obj(_obj(_player['登神长阶'])['神国'])['名称']).trim();
const _customQuietZones = (() => {
  try {
    const raw = typeof localStorage !== 'undefined' && localStorage && typeof localStorage.getItem === 'function'
      ? localStorage.getItem(_qa.QUIET_ZONES_KEY) || ''
      : '';
    return _qa.normalizeQuietZones(raw);
  } catch {
    return [];
  }
})();
const _noLocation = !(_region.key || _region.name);
const _quietSpaceInfo = _noLocation
  ? { quiet: false, reason: '', matched: '' }
  : _qa.classifyQuietSpace(_rawWorldLoc, {
    region: _region,
    geoData: _geoData,
    godNationName: _godNationName,
    customZones: _customQuietZones,
  });
const _isQuietSpace = _quietSpaceInfo.quiet;
const _isWildRegionFn = (region) => _qa.isWildRegion(region, _geoData);
const _isWildRegion = !_noLocation && !_isQuietSpace && _isWildRegionFn(_region);
const _isIsolatedLoc = !_noLocation && _qa.isIsolatedLoc(_rawWorldLoc, _region, _geoData);
const _worldTime = _txt(_world['时间']).trim();
const _isDirectProvinceChild = (region, bKeyRaw, bNameRaw) => _qa.isDirectProvinceChild(region, bKeyRaw, bNameRaw, _geoData);
const _sameRegion = (region, bKeyRaw, bNameRaw) => _qa.sameRegion(region, bKeyRaw, bNameRaw, _geoData);

const _evRoot = _obj(_sd['事件']);
const _mainEventActive = _evRoot['开启'] === true && _evRoot['结束'] !== true;
const _mainEventTitle = _mainEventActive ? _txt(_evRoot['标题']).trim() : '';
const _mainEventStage = _mainEventActive ? _txt(_evRoot['阶段']).trim() : '';
const _hasQb = !!(
  _sd['事件'] &&
  typeof _sd['事件'] === 'object' &&
  Object.prototype.hasOwnProperty.call(_sd['事件'], '任务情报板') &&
  _sd['事件']['任务情报板'] &&
  typeof _sd['事件']['任务情报板'] === 'object' &&
  !Array.isArray(_sd['事件']['任务情报板'])
);
const _qb = _hasQb ? _sd['事件']['任务情报板'] : {};
const _qbRegionKey = _txt(_qb['区域键'] || _qb['区域']).trim();
const _qbRegionName = _txt(_qb['区域'] || _qb['区域名']).trim();
const _qbIntents = Array.isArray(_qb['意向']) ? _qb['意向'].map((x) => _txt(x).trim()).filter(Boolean) : [];
const _qbIntentSet = new Set(_qbIntents);
const _qbIgnored = Array.isArray(_qb['忽略']) ? _qb['忽略'].map((x) => _txt(x).trim()).filter(Boolean) : [];
const _qbEver = Array.isArray(_qb['曾接取']) ? _qb['曾接取'].map((x) => _txt(x).trim()).filter(Boolean) : [];
const _qbEverSet = new Set(_qbEver);
const _hasClaimed = !!(
  _hasQb &&
  Object.prototype.hasOwnProperty.call(_qb, '已兑现') &&
  _qb['已兑现'] &&
  typeof _qb['已兑现'] === 'object' &&
  !Array.isArray(_qb['已兑现'])
);
const _claimedMap = _hasClaimed ? _qb['已兑现'] : {};
const _hasLost = !!(
  _hasQb &&
  Object.prototype.hasOwnProperty.call(_qb, '已失效') &&
  _qb['已失效'] &&
  typeof _qb['已失效'] === 'object' &&
  !Array.isArray(_qb['已失效'])
);
const _lostMap = _hasLost ? _qb['已失效'] : {};
const _hasRaceStage = !!(
  _hasQb &&
  Object.prototype.hasOwnProperty.call(_qb, '竞速暂存') &&
  _qb['竞速暂存'] &&
  typeof _qb['竞速暂存'] === 'object' &&
  !Array.isArray(_qb['竞速暂存'])
);
const _raceStageMap = _hasRaceStage ? _qb['竞速暂存'] : {};
const _raceStageKeyCount = _hasRaceStage ? Object.keys(_raceStageMap).length : 0;
const _hasDiaryArr = !!(
  _hasQb &&
  Object.prototype.hasOwnProperty.call(_qb, '任务日记') &&
  Array.isArray(_qb['任务日记'])
);
const _rawDiaryArr = _hasDiaryArr ? _qb['任务日记'] : [];
const _maxAftermath = (_data.questBoard && Number(_data.questBoard.maxAftermathPerScope)) || 3;
const _maxTempAftermath = (_data.questBoard && Number(_data.questBoard.maxTempAftermathPerScope)) || 2;
const _regionRevisitDays = (_data.questBoard && Number(_data.questBoard.regionRevisitDays)) || 14;
const _maxLorePerRegion = (_data.questBoard && Number(_data.questBoard.maxLorePerRegion)) || 4;
const _loreEraYears = (_data.questBoard && Number(_data.questBoard.loreEraYears)) || 15;
const _loreEraDays = _loreEraYears * 365;
const _hasLoreRoot = !!(
  _hasQb &&
  Object.prototype.hasOwnProperty.call(_qb, '见闻') &&
  _qb['见闻'] &&
  typeof _qb['见闻'] === 'object' &&
  !Array.isArray(_qb['见闻'])
);
const _loreRoot = _hasLoreRoot ? _qb['见闻'] : {};
const _hasVisitMap = !!(
  _hasQb &&
  Object.prototype.hasOwnProperty.call(_qb, '区域访问日') &&
  _qb['区域访问日'] &&
  typeof _qb['区域访问日'] === 'object' &&
  !Array.isArray(_qb['区域访问日'])
);
const _visitMap = _hasVisitMap ? _qb['区域访问日'] : {};
const _hasAftermath = !!(
  _hasQb &&
  Object.prototype.hasOwnProperty.call(_qb, '余波') &&
  _qb['余波'] &&
  typeof _qb['余波'] === 'object' &&
  !Array.isArray(_qb['余波'])
);
const _aftermathRoot = _hasAftermath ? _qb['余波'] : {};
const _rawFocus = _qb['关注方向'];
const _rawFocusObj = _rawFocus && typeof _rawFocus === 'object' && !Array.isArray(_rawFocus) ? _rawFocus : null;
const _rawFocusMode = _rawFocusObj ? _txt(_rawFocusObj['模式'] ?? _rawFocusObj.mode).trim() : '';
const _rawFocusCountStr = _rawFocusObj ? _txt(_rawFocusObj['消息数'] ?? _rawFocusObj.messageCount).trim() : '';
const _rawFocusCount = _rawFocusCountStr !== '' && Number.isFinite(Number(_rawFocusCountStr))
  ? Math.floor(Number(_rawFocusCountStr))
  : null;
const _qbFocusRawText = _txt(
  _rawFocusObj
    ? (typeof (_rawFocusObj['文本'] ?? _rawFocusObj.text) === 'string' ? (_rawFocusObj['文本'] ?? _rawFocusObj.text) : '')
    : (typeof _rawFocus === 'string' ? _rawFocus : ''),
).replace(/[\r\n\t]+/g, ' ').replace(/\s{2,}/g, ' ').replace(/\*{2,}/g, '').trim().slice(0, 40).trim();
const _normStance = (raw) => {
  const s = _txt(raw).trim().toLowerCase();
  if (s === 'order' || s === '常规秩序' || s === '秩序' || s === '正派') return 'order';
  if (s === 'underworld' || s === '地下与反派' || s === '反派' || s === '地下') return 'underworld';
  return 'auto';
};
const _qbStance = _normStance(_qb['行动立场']);
const _normRewardScale = (raw) => {
  const s = _txt(raw).trim().toLowerCase();
  if (s === 'generous' || s === '丰厚' || s === '丰厚越级' || s === '越级') return 'generous';
  return 'standard';
};
const _fallbackGlobalRewardScale = () => {
  if (_hasQb) return '';
  try {
    return typeof localStorage !== 'undefined' && localStorage && typeof localStorage.getItem === 'function'
      ? localStorage.getItem('quest_helper_reward_scale_v1') || ''
      : '';
  } catch {
    return '';
  }
};
const _qbRewardScale = _normRewardScale(_hasQb ? _qb['奖励尺度'] : _fallbackGlobalRewardScale());
const _rawClueHighlight = _hasQb && Object.prototype.hasOwnProperty.call(_qb, '正文线索高亮')
  ? _qb['正文线索高亮']
  : undefined;
const _clueHighlightRawStr = _txt(_rawClueHighlight).trim().toLowerCase();
const _clueHighlightEnabled = !(
  _rawClueHighlight === false
  || _rawClueHighlight === 0
  || _clueHighlightRawStr === 'off'
  || _clueHighlightRawStr === 'false'
  || _clueHighlightRawStr === '0'
  || _clueHighlightRawStr === '关闭'
);
const _hasDirector = !!(
  _hasQb &&
  Object.prototype.hasOwnProperty.call(_qb, '导演状态') &&
  _qb['导演状态'] &&
  typeof _qb['导演状态'] === 'object' &&
  !Array.isArray(_qb['导演状态'])
);
const _director = _hasDirector ? _qb['导演状态'] : {};
const _aftershockCdBase = (_data.questBoard && Number(_data.questBoard.aftershockCooldown)) || 4;
const _aftershockCooldown = Math.max(0, Math.floor(Number(_director['余震冷却']) || 0));
const _leadHasText = (ld) => !!_txt(_obj(ld)['引信'] || _obj(ld)['内容'] || _obj(ld)['矛盾'] || _obj(ld)['异常']).trim();
const _isLeadExpired = (ld) => {
  const rawExp = _txt(_obj(ld)['过期消息数']).trim();
  return rawExp !== '' && Number.isFinite(Number(rawExp)) && _msgCount > Number(rawExp);
};
const _isLeadActive = (ld) => _leadHasText(ld) && !_isLeadExpired(ld);
const _rawLeads = Array.isArray(_director['待引爆']) ? _director['待引爆'] : [];
const _validLeadCount = _rawLeads.filter(_isLeadActive).length;
const _hasPendingLeadsKey = _hasDirector && Object.prototype.hasOwnProperty.call(_director, '待引爆');
const _hasPendingLeadsArr = _hasPendingLeadsKey && Array.isArray(_director['待引爆']);
const _hasCooldownKey = _hasDirector && Object.prototype.hasOwnProperty.call(_director, '余震冷却');
const _rawInterludeUntil = _hasDirector ? Number(_director['间章至消息数']) : NaN;
const _interludeUntil = Number.isFinite(_rawInterludeUntil) && _rawInterludeUntil > 0 ? Math.floor(_rawInterludeUntil) : 0;
const _interludeActive = _interludeUntil > 0 && _msgCount < _interludeUntil;
