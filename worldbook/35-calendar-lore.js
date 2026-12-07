const _validMD = (m, d) => m >= 1 && m <= 12 && d >= 1 && d <= 31;
const _monthPrefix = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
const _ymdOrd = (y, mo, d) => y * 365 + _monthPrefix[mo - 1] + d;
const _curYmd = (() => {
  const m = _day.match(/(\d+)\s*年?-(\d{1,2})\s*月?-(\d{1,2})\s*日?/);
  if (!m) return null;
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
  return _validMD(mo, d) ? { y, mo, d, ord: _ymdOrd(y, mo, d) } : null;
})();
const _curYear = _curYmd ? _curYmd.y : null;
const _curDayOrd = _curYmd ? _curYmd.ord : null;
const _borrowYearOrd = (mo, d) => {
  if (_curYear === null || !_validMD(mo, d)) return null;
  const ord = _ymdOrd(_curYear, mo, d);
  if (_curDayOrd !== null && ord > _curDayOrd) return _ymdOrd(_curYear - 1, mo, d);
  return ord;
};
const _dayOrdinal = (s) => {
  const raw = _txt(s).trim();
  if (!raw || /(?:^|[^a-zA-Z0-9_])[vV]\d+\.\d+(?:\.\d+)?/.test(raw)) return null;
  const norm = _normalizeDay(raw);
  const ymd = norm.match(/(\d+)年?-(\d{1,2})月?-(\d{1,2})日?/);
  if (ymd) {
    const y = Number(ymd[1]), m = Number(ymd[2]), d = Number(ymd[3]);
    return _validMD(m, d) ? _ymdOrd(y, m, d) : null;
  }
  const md = norm.match(/(?:^|[^\d])(\d{1,2})月-(\d{1,2})日/);
  if (md && _curYear !== null) {
    return _borrowYearOrd(Number(md[1]), Number(md[2]));
  }
  return null;
};
const _parseUntilOrd = (untilRaw) => {
  const raw = _txt(untilRaw).trim();
  if (!raw || /(?:^|[^a-zA-Z0-9_])[vV]\d+\.\d+(?:\.\d+)?/.test(raw)) return null;
  const norm = _normalizeDay(raw);
  const ymd = norm.match(/(\d+)\s*年?-(\d{1,2})\s*月?-(\d{1,2})\s*日?/);
  if (ymd) {
    const y = Number(ymd[1]), m = Number(ymd[2]), d = Number(ymd[3]);
    return _validMD(m, d) ? _ymdOrd(y, m, d) : null;
  }
  const md = norm.match(/(?:^|[^\d])(\d{1,2})月-(\d{1,2})日/);
  if (md && _curYear !== null) {
    const m = Number(md[1]), d = Number(md[2]);
    if (!_validMD(m, d)) return null;
    let ord = _ymdOrd(_curYear, m, d);
    if (_curDayOrd !== null && ord < _curDayOrd - 180) ord = _ymdOrd(_curYear + 1, m, d);
    else if (_curDayOrd !== null && ord > _curDayOrd + 180) ord = _ymdOrd(Math.max(0, _curYear - 1), m, d);
    return ord;
  }
  return null;
};
const _parseAftermathMeta = (raw) => {
  const str = _txt(raw).trim();
  if (!str) return { text: '', isTemp: false, expired: false };
  let rest = str;
  let hasTone = false;
  let until = '';
  for (let g = 0; g < 4; g += 1) {
    if (!hasTone) {
      const tm = rest.match(/^(?:\[([绿黄红])\]|【([绿黄红])】)\s*/);
      if (tm) { hasTone = true; rest = rest.slice(tm[0].length); continue; }
    }
    if (!until) {
      const um = rest.match(/^(?:\[\s*至\s*([^\]]+)\]|【\s*至\s*([^】]+)】)\s*/);
      if (um) { until = (um[1] || um[2] || '').trim(); rest = rest.slice(um[0].length); continue; }
    }
    break;
  }
  const isTemp = !!until;
  let expired = false;
  if (isTemp && _curDayOrd !== null) {
    const uOrd = _parseUntilOrd(until);
    if (uOrd !== null && uOrd < _curDayOrd) expired = true;
  }
  return { text: str, isTemp, expired };
};
const _capAftermath = (list) => {
  const active = list.map(_parseAftermathMeta).filter((x) => x.text && !x.expired);
  const permIdx = [];
  const tempIdx = [];
  active.forEach((x, i) => {
    if (x.isTemp) tempIdx.push(i);
    else permIdx.push(i);
  });
  const keep = new Set([
    ...permIdx.slice(-_maxAftermath),
    ...tempIdx.slice(-_maxTempAftermath),
  ]);
  return active.filter((_, i) => keep.has(i)).map((x) => x.text);
};
const _localAftermath = [];
let _localAftermathKey = '';
if (_region.key || _region.name) {
  for (const [k, v] of Object.entries(_aftermathRoot)) {
    const kk = _txt(k).trim();
    if (!kk || kk === '世界') continue;
    if (_sameRegion(_region, kk, kk)) {
      if (!_localAftermathKey) _localAftermathKey = kk;
      for (const item of _aftermathArr(v)) _localAftermath.push(item);
    }
  }
}
const _localAftermathShown = _capAftermath(_localAftermath);
const _worldAftermathShown = _capAftermath(_aftermathArr(_aftermathRoot['世界']));
let _lastVisitDay = '';
let _lastVisitOrd = null;
let _lastVisitKey = '';
if (_region.key || _region.name) {
  for (const [k, v] of Object.entries(_visitMap)) {
    const kk = _txt(k).trim();
    if (!kk) continue;
    if (_sameRegion(_region, kk, kk)) {
      if (!_lastVisitKey) _lastVisitKey = kk;
      const ord = _dayOrdinal(v);
      if (ord !== null && (_lastVisitOrd === null || ord > _lastVisitOrd)) {
        _lastVisitOrd = ord;
        _lastVisitDay = _normalizeDay(v);
        _lastVisitKey = kk;
      }
    }
  }
}
const _awayDays = _curDayOrd !== null && _lastVisitOrd !== null
  ? Math.max(0, _curDayOrd - _lastVisitOrd)
  : null;
const _visitRegionKey = _lastVisitKey || _region.name || _region.key || '当前区域';
const _parseEraYmd = (raw) => {
  const s = _txt(raw).trim();
  if (
    !s
    || /(?:^|[^a-zA-Z0-9_])[vV]\d+\.\d+(?:\.\d+)?/.test(s)
    || /(?:^|[^\d])-\s*\d+\s*年/.test(s)
    || /^\s*-\d+[-/.]/.test(s)
  ) return null;
  const norm = _normalizeDay(s);
  if (!norm) return null;
  let eraRaw = '';
  let y = 0;
  let mo = 0;
  let d = 0;
  const ymd = norm.match(/^(.*?)(\d+)年-(\d{1,2})月-(\d{1,2})日$/);
  if (ymd) {
    eraRaw = ymd[1] || '';
    y = Number(ymd[2]);
    mo = Number(ymd[3]);
    d = Number(ymd[4]);
  } else {
    const iso = norm.match(/^(.*?)(\d{1,6})-(\d{1,2})-(\d{1,2})$/);
    if (!iso) return null;
    eraRaw = iso[1] || '';
    y = Number(iso[2]);
    mo = Number(iso[3]);
    d = Number(iso[4]);
  }
  if (/(?:^|[^\d])-\s*$/.test(eraRaw)) return null;
  if (!_validMD(mo, d)) return null;
  return { era: eraRaw.replace(/[\s\-·•・]+/g, ''), y, mo, d, ord: _ymdOrd(y, mo, d) };
};
const _curEraYmd = _parseEraYmd(_day);
const _classifyLoreNote = (rawDate) => {
  const noteYmd = _parseEraYmd(rawDate);
  if (!noteYmd || !_curEraYmd) {
    return { layer: 'undated', deltaDays: null, yearsAbs: 0, crossEra: false, isSameDay: false, shortFuture: false };
  }
  if (noteYmd.era && _curEraYmd.era && noteYmd.era !== _curEraYmd.era) {
    return { layer: 'past', deltaDays: null, yearsAbs: 0, crossEra: true, isSameDay: false, shortFuture: false };
  }
  const deltaDays = _curEraYmd.ord - noteYmd.ord;
  const absDays = Math.abs(deltaDays);
  const yearsAbs = absDays >= 365 ? Math.max(1, Math.round(absDays / 365)) : 0;
  if (absDays < _loreEraDays) {
    return { layer: 'contemporary', deltaDays, yearsAbs, crossEra: false, isSameDay: deltaDays === 0, shortFuture: deltaDays < 0 };
  }
  return { layer: deltaDays > 0 ? 'past' : 'future', deltaDays, yearsAbs, crossEra: false, isSameDay: false, shortFuture: false };
};
const _loreItemsFromRaw = (raw) => {
  const isRec = (it) => !!(it && typeof it === 'object' && !Array.isArray(it) && (_txt(it['标题'] || it.title).trim() || _txt(it['正文'] || it['内容'] || it.body).trim()));
  if (Array.isArray(raw)) return raw.filter(isRec);
  if (!raw || typeof raw !== 'object') return [];
  if (isRec(raw)) return [raw];
  const ks = Object.keys(raw);
  const ordered = ks.length > 1 && ks.every((k) => /^\d+$/.test(k)) ? ks.slice().sort((a, b) => Number(a) - Number(b)) : ks;
  return ordered.map((k) => raw[k]).filter(isRec);
};
const _firstSentenceClip = (text) => {
  const s = _txt(text).replace(/[\r\n]+/g, ' ').trim();
  if (!s) return '';
  const m = s.match(/^[^。！？!?]+[。！？!?]/);
  const sent = m ? m[0].trim() : s;
  const chars = Array.from(sent);
  if (chars.length <= 22) return sent;
  return `${chars.slice(0, 22).join('')}…`;
};
let _localLoreKey = '';
let _localLoreKeyIsArr = false;
const _localLoreEntries = [];
if (_region.key || _region.name) {
  for (const [k, v] of Object.entries(_loreRoot)) {
    const kk = _txt(k).trim();
    if (!kk || kk === '世界') continue;
    if (_sameRegion(_region, kk, kk)) {
      if (!_localLoreKey) {
        _localLoreKey = kk;
        _localLoreKeyIsArr = Array.isArray(v);
      }
      for (const item of _loreItemsFromRaw(v)) {
        const r = _obj(item);
        const rawD = _txt(r['日期'] || r['记录日'] || r.date).trim();
        const title = _txt(r['标题'] || r.title).trim();
        const body = _txt(r['正文'] || r['内容'] || r.body).trim();
        if (!title && !body) continue;
        _localLoreEntries.push({
          date: _normalizeDay(rawD) || rawD,
          category: _txt(r['分类'] || r.category).trim() || '风貌',
          title,
          body,
          cls: _classifyLoreNote(rawD),
        });
      }
    }
  }
}
const _loreRegionKey = _localLoreKey || _region.name || _region.key || '';
const _localLoreContemporary = _localLoreEntries.filter((x) => x.cls.layer === 'contemporary');
const _localLoreWroteToday = _localLoreEntries.some((x) => x.cls.isSameDay);
const _lastVisitEraYmd = _parseEraYmd(_lastVisitDay);
const _boardUpdatedEraYmd = _parseEraYmd(_qb['更新日']);
const _lastDayOrdInText = (s) => {
  const str = _txt(s);
  if (!str) return null;
  const hits = [];
  for (const m of str.matchAll(/(\d{1,6})\s*年\s*-?\s*(\d{1,2})\s*月\s*-?\s*(\d{1,2})\s*日/g)) {
    const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
    if (_validMD(mo, d)) hits.push({ idx: m.index, end: m.index + m[0].length, ord: _ymdOrd(y, mo, d) });
  }
  for (const m of str.matchAll(/(?<![a-zA-Z0-9_.])(\d{1,6})([-/.])(\d{1,2})\2(\d{1,2})(?![a-zA-Z0-9_.])/g)) {
    if (m[2] === '.' && m[1].length < 3) continue;
    const y = Number(m[1]), mo = Number(m[3]), d = Number(m[4]);
    if (_validMD(mo, d)) hits.push({ idx: m.index, end: m.index + m[0].length, ord: _ymdOrd(y, mo, d) });
  }
  if (_curYear !== null) {
    for (const m of str.matchAll(/(\d{1,2})\s*月\s*-?\s*(\d{1,2})\s*日/g)) {
      if (hits.some((h) => m.index >= h.idx && m.index < h.end)) continue;
      const ord = _borrowYearOrd(Number(m[1]), Number(m[2]));
      if (ord !== null) hits.push({ idx: m.index, end: m.index + m[0].length, ord });
    }
    for (const m of str.matchAll(/[\[\(（](\d{1,2})-(\d{1,2})[\]\)）]/g)) {
      const ord = _borrowYearOrd(Number(m[1]), Number(m[2]));
      if (ord !== null) hits.push({ idx: m.index, end: m.index + m[0].length, ord });
    }
  }
  if (!hits.length) return null;
  hits.sort((a, b) => a.idx - b.idx);
  return hits[hits.length - 1].ord;
};
const _boardUpdatedDay = _normalizeDay(_qb['更新日']);
const _closedTaskRe = /(?:已完成|完成|已完结|完结|已结案|结案|已失败|失败|已结束|已终止|已取消|已放弃|放弃|已作废)/;
const _activeTaskStatusRe = /(?:进行中|推进中|执行中|探索中|调查中|追踪中|筹备中|补救中|潜伏中|交涉中|审理中|处理中|待推进|待继续|待进行|待触发|待处理|待执行|待探索|待调查|未开始|尚未开始|暂未开始)/;
const _unfinishedTaskStatusRe = /(?:未完成|尚未完成|暂未完成|待完成|仍未完成|还未完成|未全部完成|未完结|尚未完结|未结束|尚未结束|未结案|尚未结案|未达成|尚未达成)/;
const _pendingTurninStatusRe = /(?:(?:待|等待|尚未|暂未|(?<!无)需返回|(?<!无)需前往|(?<!无)需回)[^\s，,。；;！!？?、()（）【】\[\]]{0,10}(?:提交|交付|结算|领取|领奖|验收|审核|复命|汇报|交割|兑现|上报|结案)|(?:待返回|等待返回|待回|等待回)[^\s，,。；;！!？?、()（）【】\[\]]{0,6}(?:公会|行会|委托人|委托方))/;
const _fullCloseOverrideRe = /(?:(?:全部|所有|全数|全线|全程|总|整体|最终|最后一)(?:阶段|目标|步骤|环节|条件|任务|委托)?(?:均|都)?(?:已)?(?:圆满|完美|顺利|彻底)?(?:完成|达成|完结|结案|结束)|(?:(?<![子小分中后初首]|前置|前期|初期|分支)(?:任务|委托)|整体|主线|支线|本案)(?:已)?(?:全部|圆满|完美|顺利|彻底)?(?:完成|完结|结案|结束|彻底失败|失败|取消|放弃|终止|作废)|彻底失败|全线失败|已取消|已放弃|已终止|已作废)/;
const _explicitHardAbortRe = /(?:彻底失败|全线失败|(?:(?<![子小分中后初首]|前置|前期|初期|分支)(?:任务|委托)|整体|主线|支线|本案)(?:已)?(?:彻底)?(?:失败|取消|放弃|终止|作废)|已失败|已放弃|已取消|已终止|已作废)/;
const _partialStageStatusRe = /(?:部分完成|初步完成|阶段性完成|分阶段完成|半完成|暂告段落|阶段[一二三四五六七八九十\d]+|第[一二三四五六七八九十\d]+[阶步环幕章轮段]|[一二三四五六七八九十\d]+阶段|(?:[Pp]|Phase|Stage)\s*\d+|(?:第[一二三四五六七八九十\d]+|首[个项步次]?|子|小|分|分支|前置|前期|初期|初步|先期|前半|中段)(?:阶段|目标|小目标|子目标|任务|步骤|环节|节点|条件|进度|调查|勘查|准备|筹备|侦察|交涉)|当前目标|(?:当前|本|此|该)(?:阶段|小目标|子目标|步骤|环节|节点)|(?:前往|进入|转入|转向|继续|推进至?|开启|解锁第?)(?:下一|下个|后续|第二|第三|第四|第五|第\d+|新|备选))/;
const _negatedClosedTokenRe = /(?:未能|无法|不能|不可|无需|不必|未|尚未|暂未|并未|没有|没|不|勿|避免|防止|阻止|以免)\s*(?:全部|彻底)?(?:完成|完结|结案|结束|失败|取消|放弃|终止|作废)/g;
const _progFracBeforeRe = /(?:进度|阶段|目标|小目标|子目标|节点|步骤|环节|收集|讨伐|清剿|清理|击杀|调查|线索|完成度|任务|第)\s*[:：(\[（【]?\s*$/;
const _progFracAfterRe = /^\s*[\]）】)]?\s*(?:已完成|完成|达成|阶段|目标|小目标|子目标|节点|步骤|环节|项|个|处)/;
const _dateFracBeforeRe = /(?:日期|结案于|完成于|截止|至|于)\s*[:：(\[（【]?\s*$/;
const _hasIncompleteProgRatio = (status) => {
  for (const m of status.matchAll(/(\d{1,3}(?:\.\d+)?)\s*%/g)) {
    const pct = Number(m[1]);
    if (Number.isFinite(pct) && pct >= 0 && pct < 100) return true;
  }
  for (const m of status.matchAll(/(?<![\d/.-])(\d{1,2})\s*\/\s*(\d{1,2})(?!\s*[/.-]\d|\s*[日号])/g)) {
    const cur = Number(m[1]);
    const total = Number(m[2]);
    if (!Number.isFinite(cur) || !Number.isFinite(total) || total < 2 || cur >= total) continue;
    const before = status.slice(0, m.index);
    const after = status.slice(m.index + m[0].length);
    if (_dateFracBeforeRe.test(before)) continue;
    if (_progFracBeforeRe.test(before) || _progFracAfterRe.test(after)) return true;
    if (total <= 10) return true;
  }
  return false;
};
const _isClosedTaskStatus = (raw) => {
  const s = _txt(raw).trim();
  if (!s) return false;
  if (_activeTaskStatusRe.test(s)) return false;
  const cleaned = s.replace(_negatedClosedTokenRe, '');
  if (
    _explicitHardAbortRe.test(cleaned)
    && !_pendingTurninStatusRe.test(s)
    && (!_partialStageStatusRe.test(s) || _fullCloseOverrideRe.test(cleaned))
  ) {
    return true;
  }
  if (_unfinishedTaskStatusRe.test(s)) return false;
  if (_pendingTurninStatusRe.test(s)) return false;
  if (_hasIncompleteProgRatio(s)) return false;
  if (_partialStageStatusRe.test(s) && !_fullCloseOverrideRe.test(cleaned)) return false;
  return _closedTaskRe.test(cleaned);
};
const _formalProgressOf = (f) => _txt(f['进展'] || f['行动记录'] || f['最新进展'] || f['记录']).trim();
const _formalTasks = Object.entries(_obj(_sd['任务列表']))
  .map(([k, v]) => {
    const f = _obj(v);
    return { key: _txt(k).trim(), status: _txt(f['状态']).trim(), progress: _formalProgressOf(f) };
  })
  .filter((t) => !!t.key);
const _stripTaskTitle = (s) => _stripBackendTags(s)
  .replace(/^\s*(?:[\[【]\s*(?:\d+\s*[✓✔☑✕✗✘×□☐]|已兑现|已失效|★?已锁定|待演进(?:[:：][^\]】]*)?|主线|支线|剧情|委托|悬赏|紧急|限时|日常|个人|团队|本地主线|剧情任务|支线任务|(?:EX|[SABCD])\s*级|[1-6一二三四五六]\s*阶(?!段))\s*[\]】]\s*)+/i, '')
  .replace(/(?:\s*(?:[（(][^）)]*[）)]|[\[【]\s*(?:\d+\s*[✓✔☑✕✗✘×□☐]|已兑现|已失效|★?已锁定|待演进(?:[:：][^\]】]*)?|主线|支线|剧情|委托|悬赏|紧急|限时|日常|个人|团队|本地主线|剧情任务|支线任务|(?:EX|[SABCD])\s*级|[1-6一二三四五六]\s*阶(?!段))\s*[\]】]))+\s*$/ig, '')
  .replace(/【/g, '[')
  .replace(/】/g, ']')
  .replace(/[\s·•・:：—\-－,，、。!！?？「」『』《》“”‘’"']+/g, '')
  .trim()
  .toLowerCase();
const _matchFormalIn = (list, title) => {
  if (!title || !list.length) return null;
  const exact = list.find((t) => t.key === title);
  if (exact) return exact;
  const norm = _stripTaskTitle(title);
  if (norm) {
    const normExact = list.find((t) => _stripTaskTitle(t.key) === norm);
    if (normExact) return normExact;
    if (norm.length >= 4) {
      const normSub = list.find((t) => {
        const tk = _stripTaskTitle(t.key);
        if (tk.length < 4) return false;
        if (!tk.includes(norm) && !norm.includes(tk)) return false;
        return Math.min(tk.length, norm.length) / Math.max(tk.length, norm.length) >= 0.75;
      });
      if (normSub) return normSub;
    }
  }
  return null;
};
const _matchFormalTask = (title) => _matchFormalIn(_formalTasks, title);
const _qbEverNormSet = new Set(_qbEver.map(_stripTaskTitle).filter(Boolean));
const _histStats = [];
for (let i = _chatList.length - 1; i >= 0 && _histStats.length < 50; i -= 1) {
  const m = _chatList[i];
  if (!m || typeof m !== 'object') continue;
  const v = m.variables && typeof m.variables === 'object' ? m.variables[m.swipe_id ?? 0] : null;
  const hs = (v && typeof v === 'object' ? v.stat_data : null) || (m.stat && typeof m.stat === 'object' ? m.stat : null);
  if (hs && typeof hs === 'object') _histStats.push(hs);
}
const _normActText = (s) => _txt(s).replace(/\s+/g, '');
const _lastTaskActivityOrd = (id, title, rawKey, aliases, curProgress, curClaimedSig) => {
  if (!_histStats.length || !title) return null;
  const curProgNorm = _normActText(curProgress);
  const readHistSnapshot = (hs) => {
    const hm = _obj(hs['任务列表']);
    const hList = Object.entries(hm)
      .map(([k, v]) => {
        const f = _obj(v);
        return { key: _txt(k).trim(), status: _txt(f['状态']).trim(), progress: _formalProgressOf(f) };
      })
      .filter((t) => !!t.key);
    const hf = _matchFormalIn(hList, title);
    const hb = _obj(_obj(hs['事件'])['任务情报板']);
    const hcMap = _obj(hb['已兑现']);
    const hcInfo = _parseSlotMap(hcMap, id, title, rawKey, aliases);
    const claimedSig = Array.from(hcInfo.slots).sort((a, b) => a - b).join(',')
      + '|' + Array.from(hcInfo.texts).sort().join(',');
    return {
      exists: !!hf,
      hasTaskMap: hList.length > 0 || Object.keys(hb).length > 0,
      progNorm: hf ? _normActText(hf.progress) : '',
      claimedSig,
      dayOrd: _dayOrdinal(_normalizeDay(_obj(hs['世界'])['时间'])),
    };
  };
  let prevDayOrd = _curDayOrd;
  for (let i = 0; i < _histStats.length; i += 1) {
    const snap = readHistSnapshot(_histStats[i]);
    const same = snap.exists && snap.progNorm === curProgNorm && snap.claimedSig === curClaimedSig;
    if (!same) {
      if (i === 0 && !snap.hasTaskMap) return null;
      return prevDayOrd;
    }
    if (snap.dayOrd !== null) prevDayOrd = snap.dayOrd;
  }
  return null;
};
const _wasInHistFormal = (id, title) => {
  if (!_histStats.length || !title) return false;
  const norm = _stripTaskTitle(title);
  for (const hs of _histStats) {
    const hm = _obj(hs['任务列表']);
    const hKeys = Object.keys(hm);
    if (!hKeys.length) continue;
    const hList = hKeys.map((k) => ({ key: _txt(k).trim(), status: _txt(_obj(hm[k])['状态']).trim() })).filter((t) => !!t.key);
    if (!_matchFormalIn(hList, title)) continue;
    const hb = _obj(_obj(hs['事件'])['任务情报板']);
    const hbList = Array.isArray(hb['列表'])
      ? hb['列表'].map((item, idx) => ({ item, rawKey: '', idx }))
      : Object.entries(_obj(hb['列表'])).map(([k, v], idx) => ({ item: v, rawKey: _txt(k).trim(), idx }));
    if (hbList.length === 0) continue;
    const onBoard = hbList.some(({ item, rawKey, idx }) => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) return false;
      const r = _obj(item);
      const itemId = rawKey || _txt(r['id'] || r['编号']).trim() || `q${idx + 1}`;
      const itemTitle = _txt(r['标题']).trim();
      if (id && itemId === id && (!itemTitle || itemTitle === title || (norm && _stripTaskTitle(itemTitle) === norm))) return true;
      if (itemTitle && (itemTitle === title || (norm && _stripTaskTitle(itemTitle) === norm))) return true;
      return false;
    });
    if (!onBoard) continue;
    return true;
  }
  return false;
};
const _scanMsgs = [];
for (let i = _chatList.length - 1; i >= 0 && _scanMsgs.length < 2; i -= 1) {
  const m = _obj(_chatList[i]);
  if (m.is_system) continue;
  _scanMsgs.push(_txt(m['mes']));
  if (m.is_user) break;
}
const _lastMsgRaw = _scanMsgs.join('\n');
const _lastMsgNorm = _stripTaskTitle(_lastMsgRaw);
const _storyAdvanceDays = (_data.questBoard && Number(_data.questBoard.storyAdvanceDays)) || 5;
const _raceAdvanceDays = (_data.questBoard && Number(_data.questBoard.raceAdvanceDays)) || 2;
const _storyRaceAdvanceDays = (_data.questBoard && Number(_data.questBoard.storyRaceAdvanceDays)) || 3;
const _populatedLocRe = /(?:城|镇|村|港|酒馆|旅馆|客栈|集市|市场|广场|学院|商会|协会|公会|行会|驿站|营地|王都|主城|街|巷|坊|码头|店|铺|殿|府|教堂|神殿|驻地|要塞|哨所)/;
const _populatedEndRe = /(?:城|镇|村|港|酒馆|旅馆|客栈|集市|市场|广场|学院|商会|协会|公会|行会|驿站|营地|王都|主城|街|巷|坊|码头|店|铺|殿|府|教堂|神殿|驻地|要塞|哨所)$/;
const _isolatedLocRe = /(?:荒野|地牢|密室|遗迹|废墟|森林|深林|丛林|洞窟|洞穴|山洞|矿洞|矿坑|牢房|监狱|深渊|沼泽|荒漠|沙漠|雪原|冰原|峡谷|墓穴|地宫|地下城|古墓|禁地|荒原|山谷|密道|暗道|秘境|绝壁|孤岛|无人区|地下水渠|下水道|地下室|暗牢|地窖)/;
const _rawWorldLoc = _txt(_world['地点']).trim();
const _isIsolatedLoc = (() => {
  if (!_rawWorldLoc) return false;
  const segs = _splitLoc(_rawWorldLoc);
  const list = segs.length ? segs : [_rawWorldLoc];
  for (let i = list.length - 1; i >= 0; i -= 1) {
    const seg = list[i];
    const segForPop = seg.replace(/地下城/g, '');
    const hitIso = _isolatedLocRe.test(seg);
    const hitPop = !!segForPop && _populatedLocRe.test(segForPop);
    if (hitIso && !hitPop) return true;
    if (hitPop && !hitIso) return false;
    if (hitIso && hitPop) return !_populatedEndRe.test(segForPop);
  }
  return false;
})();
const _diaryIndexMeta = _rawDiaryArr
  .map((entry, idx) => {
    const d = _obj(entry);
    const dQuestId = _txt(d['任务id'] || d['任务ID'] || d['任务编号'] || d.questId).trim();
    const dTitle = _stripBackendTags(_txt(d['标题'] || d.title).trim()) || _txt(d['标题'] || d.title).trim();
    const rawSeq = d['续篇'];
    const sequels = Array.isArray(rawSeq) ? rawSeq : (rawSeq && typeof rawSeq === 'object' ? [rawSeq] : []);
    const lastSeq = sequels.length ? _obj(sequels[sequels.length - 1]) : null;
    const rawLastDate = _txt(lastSeq ? (lastSeq['日期'] || lastSeq['结案日']) : (d['日期'] || d['结案日'])).trim();
    const lastDate = _normalizeDay(rawLastDate) || rawLastDate;
    const lastTag = _txt(lastSeq ? (lastSeq['标签'] || lastSeq['类型']) : (d['结局'] || d['终局'])).trim()
      || (lastSeq ? '后续' : '已记主篇');
    const lastNode = [lastDate, lastTag].filter(Boolean).join('·');
    const hasSequelKey = Object.prototype.hasOwnProperty.call(d, '续篇');
    const hasSequelArr = hasSequelKey && Array.isArray(d['续篇']);
    return { idx, questId: dQuestId, title: dTitle, norm: _stripTaskTitle(dTitle), lastNode, hasSequelKey, hasSequelArr };
  })
  .filter((x) => x.questId || x.title);
const _diaryCoreStopRe = /(?:的|之|与|和|在|调查|追查|委托|任务|事件|案件|风波|危机|阴谋|传闻|后续|余震|异动|秘密|真相|暗账|试炼|护送|救援|清理|探索)/g;
const _diarySharedCoreScore = (normA, normB) => {
  if (!normA || !normB || normA.length < 3 || normB.length < 3) return 0;
  let best = 0;
  for (let i = 0; i < normA.length; i += 1) {
    for (let len = normA.length - i; len >= 3; len -= 1) {
      if (len <= best) break;
      const sub = normA.slice(i, i + len);
      if (/[的之与和在]/.test(sub) || !normB.includes(sub)) continue;
      const stripped = sub.replace(_diaryCoreStopRe, '');
      if (stripped.length >= 3 || (sub.length >= 4 && stripped.length >= 2)) {
        best = len;
        break;
      }
    }
  }
  return best;
};
const _findDiaryMeta = (id, title) => {
  if (!_diaryIndexMeta.length) return null;
  if (id) {
    const byId = _diaryIndexMeta.find((d) => d.questId && d.questId === id);
    if (byId) return byId;
  }
  const clean = _stripBackendTags(title) || title;
  const norm = _stripTaskTitle(clean);
  if (!clean && !norm) return null;
  const exact = _diaryIndexMeta.find((d) => (clean && d.title === clean) || (norm && d.norm === norm));
  if (exact) return exact;
  if (norm.length >= 3) {
    const sub = _diaryIndexMeta.find((d) => d.norm.length >= 3 && (norm.includes(d.norm) || d.norm.includes(norm)));
    if (sub) return sub;
    let bestEntry = null;
    let bestScore = 0;
    for (const d of _diaryIndexMeta) {
      const score = _diarySharedCoreScore(norm, d.norm);
      if (score > bestScore) {
        bestScore = score;
        bestEntry = d;
      }
    }
    if (bestEntry) return bestEntry;
  }
  return null;
};
const _findDiaryIdx = (id, title) => {
  const m = _findDiaryMeta(id, title);
  return m ? m.idx : -1;
};
const _findRaceStage = (id, title, rawKey = '', extraKeys = []) => {
  if (!_hasRaceStage) return null;
  const cleanTitle = _stripBackendTags(title);
  const tried = new Set();
  const trimSet = new Set();
  const cands = [id, ...(Array.isArray(extraKeys) ? extraKeys : []), rawKey, title, cleanTitle];
  for (const cand of cands) {
    for (const key of [_txt(cand), _txt(cand).trim()]) {
      if (!key || tried.has(key)) continue;
      tried.add(key);
      if (key.trim()) trimSet.add(key.trim());
      if (Object.prototype.hasOwnProperty.call(_raceStageMap, key)) {
        const data = _obj(_raceStageMap[key]);
        if (Object.keys(data).length) return { key, data };
      }
    }
  }
  for (const k of Object.keys(_raceStageMap)) {
    if (trimSet.has(_txt(k).trim())) {
      const data = _obj(_raceStageMap[k]);
      if (Object.keys(data).length) return { key: k, data };
    }
  }
  return null;
};
const _qbRegionChanged = !_sameRegion(_region, _qbRegionKey, _qbRegionName);
