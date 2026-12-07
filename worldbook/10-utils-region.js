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

const _chatList = (() => {
  try {
    if (typeof SillyTavern !== 'object' || !SillyTavern) return [];
    const ctx = typeof SillyTavern.getContext === 'function' ? SillyTavern.getContext() : null;
    if (ctx && Array.isArray(ctx.chat)) return ctx.chat;
    if (Array.isArray(SillyTavern.chat)) return SillyTavern.chat;
    return [];
  } catch (e) { return []; }
})();
const _nonSysMsgs = _chatList.filter((m) => m && !m.is_system);
const _msgCount = _nonSysMsgs.length;
const _lastId = (typeof lastUserMessageId === 'number' && lastUserMessageId >= 0)
  ? lastUserMessageId
  : (_chatList.length > 0 ? _chatList.length - 1 : -1);

const _world = _obj(_sd['世界']);

const _normalizeDay = (raw) => {
  const s = _txt(raw).trim();
  if (!s) return '';
  const ymd = s.match(/^(.*?)(\d+)\s*年.*?(\d{1,2})\s*月.*?(\d{1,2})\s*日/);
  if (ymd) {
    const era = (ymd[1] || '').replace(/[\s-]+$/g, '');
    return `${era}${Number(ymd[2])}年-${Number(ymd[3])}月-${Number(ymd[4])}日`;
  }
  const md = s.match(/^(.*?)(\d{1,2})\s*月.*?(\d{1,2})\s*日/);
  if (md) {
    const prefix = (md[1] || '').replace(/[\s-]+$/g, '');
    return `${prefix}${Number(md[2])}月-${Number(md[3])}日`;
  }
  const iso = s.match(/^(.*?)(\d{1,6})[-/.](\d{1,2})[-/.](\d{1,2})(?=$|[\sT\-–—,，(（])/);
  if (iso) {
    const prefix = (iso[1] || '').replace(/[\s-]+$/g, '');
    const m = String(Number(iso[3])).padStart(2, '0');
    const d = String(Number(iso[4])).padStart(2, '0');
    return `${prefix}${iso[2]}-${m}-${d}`;
  }
  const stripped = s
    .replace(/[\sT\-–—,，]+(?:星期|周|礼拜)[一二三四五六日天].*$/, '')
    .replace(/[\sT\-–—,，]+\d{1,2}:\d{2}(?::\d{2})?.*$/, '')
    .replace(/[\s\-–—,，]+(?:凌晨|拂晓|黎明|清晨|早晨|早上|上午|正午|中午|午后|下午|傍晚|黄昏|晚上|夜晚|深夜|午夜).*$/, '')
    .trim();
  const base = stripped || s.split(/\s+/)[0].split('T')[0];
  return base.length > 32 ? base.slice(0, 32) : base;
};
const _day = _normalizeDay(_world['时间']);

// 区域识别（与 src/state.js 的 resolveRegionText 保持一致）
const _normGeo = (v) => _txt(v).trim().toLowerCase().replace(/\s+/g, '');
const _dotCompoundPlaceRe = /^(?:伯恩·瑞瑟喃斯|艾琉德雷姆·尼尔|拜特·纳尔|达尔·苏克|诺瓦·瓦伦蒂亚城?)$/;
const _splitLoc = (v) => {
  const parts = _txt(v).split(/[-－—>＞/／,，、;；·•・\n]+/).map((s) => s.trim()).filter(Boolean);
  const out = [];
  for (const seg of parts) {
    if (out.length && _dotCompoundPlaceRe.test(`${out[out.length - 1]}·${seg}`)) {
      out[out.length - 1] = `${out[out.length - 1]}·${seg}`;
    } else {
      out.push(seg);
    }
  }
  return out;
};
const _subPlaceRe = /(?:区|街|巷|道|路|广场|市场|集市|酒馆|旅馆|客栈|大厅|大殿|宫殿|房|室|店|铺|阁|楼|层|号|码头|站台|营地|入口|门口|走廊|甲板|房间|内部|露台|塔顶|地下|外廊|庭院|花园|外围|港口区|地牢|地下城|下水道|地下水渠|地下室|地窖|暗牢|密室|地宫|矿井|矿洞|矿坑|水渠|监牢|囚室|甬道|回廊|谷仓|粮仓|仓库|货栈|货仓|粮库|马厩|磨坊|工坊|作坊|船坞|麦田|农田|果园|菜园|打谷场|晒场|宅|邸|厅|大堂|礼堂|会堂|馆|诊所|书库|公会|行会|协会|商会|分部|分会|商行|银行|钱庄|驿站|车行|兵营|哨所|岗哨|城门|镇门|东门|西门|南门|北门|正门|侧门|村口|街口|巷口|路口|桥头|山坡|北坡|南坡|东坡|西坡|河畔|河岸|小院|药院|别院|后院|前院|药田|药圃|花田|花圃|茶园|钟楼下|阶下|廊下|树下|屋后|门前|门外|窗边|墙角|温室|阳台|凉亭|井边|井旁|祭坛|神龛|墓园|墓地|澡堂|食堂|酒窖|马棚|中庭|宿舍|礼拜堂|祈祷间|军械库|演武场|校场|铁匠炉|炼金台|喷泉|水井|学院|大学|修道院|教堂|神殿|剧场|屋顶|楼顶|天台|台阶|空地|草坪|林荫|树荫|田埂|小径|苗圃|沟渠|桥洞|护城河|堤岸|渡口|石桥|木桥|栈桥|船舱|客舱|底舱|车厢|传送阵|法阵|外侧|内侧|里侧|前侧|后侧|左侧|右侧|东侧|西侧|南侧|北侧|外沿|近旁)$/;
const _independentLandmarkRe = /^(?:白石修道院|苍籁剧场|凛冬大学)$/;
const _independentLandmarkLabelRe = /^(?:.*城邦|.*城镇|.*村庄|.*城市|树城|主城|王都|首都|圣都|都市|村镇|村落|聚落|聚集地|封闭的文明|港口|军港|要塞|堡垒|营地|哨站|关口|学院|大学|剧场|修道院|教堂|神殿|王国|帝国|公国|王朝|联盟|联邦|盟约|王庭|法环|圣国)$/;
const _macroRegionRe = /(?:大陆|大区|帝国|王国|联盟|公国|法环|群岛|海域|山脉|高原|荒原)$/;
const _provinceRegionRe = /(?:省|行省|州|郡|领|核心区|自治区|特区|战区|行政区|城邦区|山林区|平原区|海岸区|岛链区|半岛|盆地|沃土|湿地|草原|沙漠|山脉|雪原|峡湾|群岛|防线|边境带|沿海带|海峡|海岸|之境|之森)$/;
const _settlementNameRe = /(?:城|镇|村|港|堡|院|殿|塔|湖|岛|场|山庄|修道院)$/;
const _wildRegionRe = /(?:森林|密林|古林|雷林|树海|林海|林带|林间|云海|沙海|荒海|冻海|林|峡谷|山谷|幽谷|谷原|谷|沼泽|荒原|荒野|荒漠|沙漠|大漠|戈壁|雪原|冰原|冰脊|草原|平原|高地|湿地|丘陵|洼地|山脉|群山|山岭|岭|峰|秘境|遗迹|废墟|禁地|深渊|地城|地下城|陵寝|圣所|峡湾|海湾|群岛)$/;
const _settlementLabelRe = /^(?:.*城邦|.*城镇|.*村庄|.*城市|树城|主城|王都|首都|圣都|都市|村镇|村落|聚落|聚集地|封闭的文明|巨大海船|港口|军港|要塞|堡垒|营地|哨站|关口|学院|大学|剧场|修道院|王国|帝国|公国|王朝|联盟|联邦|盟约|王庭|法环|圣国)$/;
const _provinceLabelRe = /^(?:省|州|郡|领|领地|区域)$|(?:行省|省份|自治区|地块|半岛|平原|草原|湿地|沙漠|山脉|峡湾|雪原|森林|海岸|海岛|海峡|防线|极危区域|高危区域|中危区域|低危区域|低危地区)/;
const _wildGeoLabelRe = /^(?:冒险区域|极危区域|高危区域|中危区域|低危区域|高危地区|中危地区|低危地区|高危|遗迹|巨型遗迹|？？？区域)$/;
const _wildExcludeSettlementRe = /^(?:臭鱼窝)$/;
const _wildInfoHubSubPlaceRe = /(?:冒险者公会|狩猎行会|公会|行会|驿站|前哨站|哨站)(?:大厅|柜台|前台|分部|分会)?$/;
const _adventureWildRegionRe = /^(?:无尽树海|永寂雷林|无尽地城|生态瓶|恐龙生态瓶|埋骨圣所|龙骨丘陵|真菌洼地|臭鱼窝|诺瓦尔河|诺瓦尔河流域|诺瓦尔河水域|悲鸣沼泽|伯恩·瑞瑟喃斯|伯恩瑞瑟喃斯|骸响之都|骸骨之都|碎星群岛|落星之岛|永冻冰原|永冻冰原（北）|永冻冰原（南）|永冻冰原\(北\)|永冻冰原\(南\)|永冻平原北部|永冻平原南部|龙脊山脉|龙眠之地|泣歌云海|艾琉德雷姆·尼尔|艾琉德雷姆尼尔|泣空遗迹|克摩什大陆|克摩什|龙头大陆|巨龙大陆|绝望之巢|巨龙之井|金蚀荒海|钢脊山脉|无尽风痕草原|低语针叶森林|低语针叶林带|低语针叶林|放逐之地|北部冻海|巨大旋涡|碎冕冰脊|赤金沙海|鹰之山脉|北部边境带|烁露林间|冬帷林海|风泣雪原|月隐谷原|鹿鸣峡湾|诸王陵寝)$/;
const _standardSettlementNameRe = /^(?:黑沼镇|第一前哨站|文明哨站|黑色据点|白色据点|边陲之国|比比喇泊|圣都梵尼亚|山脚聚集地|镇海坝|黑方舟|艾瑟嘉德|卢泰西亚|阿兹哈尔|阿勒穆特|拜特·纳尔|拜特纳尔|达尔·苏克|达尔苏克|琥珀加德|艾尔文海姆|梵尼亚|巡天王庭|巡天巨兽|潮汐王座|珍珠湾|眠根谷|曙光瞭望)$/;
const _populatedLocRe = /(?:城|镇|村|港|堡垒|堡|关口|渡口|京|前哨站|哨站|圣都|修道院|剧场|大学|聚集地|王国|帝国|公国|王朝|圣国|法环|酒馆|旅馆|客栈|集市|市场|广场|学院|商会|协会|公会|行会|驿站|营地|王都|主城|街|巷|坊|码头|店|铺|殿|府|教堂|神殿|驻地|要塞|哨所|(?:^|[^机])关$|(?:^|.)渡$)/;
const _populatedEndRe = /(?:城|镇|村|港|堡垒|堡|(?<!机)关|渡|京|前哨站|哨站|圣都|修道院|剧场|大学|聚集地|王国|帝国|公国|王朝|圣国|法环|酒馆|旅馆|客栈|集市|市场|广场|学院|商会|协会|公会|行会|驿站|营地|王都|主城|街|巷|坊|码头|店|铺|殿|府|教堂|神殿|驻地|要塞|哨所)$/;
const _isolatedLocRe = /(?:荒野|地牢|密室|遗迹|废墟|森林|深林|丛林|树海|林海|林带|林间|云海|沙海|荒海|冻海|洞窟|洞穴|山洞|矿洞|矿坑|牢房|监狱|深渊|沼泽|荒漠|沙漠|雪原|冰原|冰脊|峡谷|丘陵|洼地|山脉|群岛|墓穴|陵寝|圣所|地宫|地下城|地城|古墓|禁地|荒原|山谷|谷原|密道|暗道|秘境|绝壁|孤岛|无人区|地下水渠|下水道|地下室|暗牢|地窖)/;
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
const _isProvincePlace = (place, fallbackName = '') => {
  const name = _txt(place && place.name).trim() || _txt(fallbackName).trim();
  const labels = Array.isArray(place && place.labels) ? place.labels : [];
  if (labels.some((l) => _settlementLabelRe.test(_txt(l).trim()))) return false;
  if (name && _settlementNameRe.test(name) && !_provinceRegionRe.test(name)) return false;
  if (name && _provinceRegionRe.test(name)) return true;
  return labels.some((l) => _provinceLabelRe.test(_txt(l).trim()));
};
const _resolveRegionText = (rawText) => {
  if (typeof rawText !== 'string') return { key: '', name: '', raw: '' };
  const raw = rawText.trim();
  if (!raw) return { key: '', name: '', raw: '' };
  const rawSegs = _splitLoc(raw);
  if (!rawSegs.length) return { key: _normGeo(raw), name: raw, raw };
  const segs = rawSegs.map(_normGeo).filter(Boolean);
  const isMacroZone = (s) => /(?:核心区|自治区|特区|战区|行政区|城邦区|山林区|平原区|海岸区|岛链区)$/.test(s);
  const allPrefixMacro = (idx) => idx > 0 && rawSegs.slice(0, idx).every((s) => _macroRegionRe.test(s));
  const macroTwoSeg = rawSegs.length === 2 && _macroRegionRe.test(rawSegs[0]);
  const isSubPlaceSeg = (idx) => {
    const seg = rawSegs[idx];
    if (!seg || idx === 0) return false;
    if (_independentLandmarkRe.test(seg) || isMacroZone(seg)) return false;
    if (idx === 1 && _macroRegionRe.test(rawSegs[0])) return false;
    if (allPrefixMacro(idx)) return false;
    return _subPlaceRe.test(seg);
  };

  const places = Array.isArray(_geoData.places) ? _geoData.places : [];
  if (places.length) {
    const byId = Object.create(null);
    places.forEach((p) => { if (p && p.id) byId[p.id] = p; });
    const isDescendant = (place, ancId) => {
      let cur = place;
      const seen = new Set();
      while (cur && cur.parent && !seen.has(cur.parent)) {
        if (cur.parent === ancId) return true;
        seen.add(cur.parent);
        cur = byId[cur.parent];
      }
      return false;
    };
    const isLandmarkPlace = (place) => {
      const pname = _txt(place && place.name).trim();
      if (pname && _independentLandmarkRe.test(pname)) return true;
      return Array.isArray(place && place.labels)
        && place.labels.some((l) => _independentLandmarkLabelRe.test(_txt(l).trim()));
    };
    const matchSegInPool = (segIdx, pool) => {
      const segRaw = rawSegs[segIdx];
      const segNorm = segs[segIdx];
      if (!segNorm) return null;
      const segSubCandidate = !macroTwoSeg && !allPrefixMacro(segIdx) && _subPlaceRe.test(segRaw) && !isMacroZone(segRaw);
      let best = null, bestRank = -1;
      for (const place of pool) {
        if (!place || place.is_geographic === false) continue;
        const pname = _txt(place.name).trim();
        const pnorm = _normGeo(pname);
        const idnorm = _normGeo(place.id);
        const landmark = isLandmarkPlace(place);
        const placeIsSub = !macroTwoSeg && !!pname && !landmark && _subPlaceRe.test(pname) && !isMacroZone(pname);
        const allowSubExact = landmark && (segNorm === pnorm || segNorm === idnorm);
        if (placeIsSub && !allPrefixMacro(segIdx)) continue;
        if (segSubCandidate && !allowSubExact && !(segIdx === 0 && segNorm === pnorm)) continue;
        let rank = -1;
        if (segNorm === pnorm || segNorm === idnorm) rank = landmark ? 5 : 4;
        else if (!segSubCandidate && pnorm && ((pname.length >= 2 && segNorm.includes(pnorm)) || (pname.length >= 3 && pnorm.includes(segNorm)))) rank = 3;
        else if (!segSubCandidate && Array.isArray(place.keywords)) {
          const hitKw = place.keywords.some((kw) => {
            const kn = _normGeo(kw);
            return kn && (segNorm === kn || (kn.length >= 2 && segNorm.includes(kn)));
          });
          if (hitKw) rank = 2;
        }
        if (rank > bestRank || (rank === bestRank && best && pname.length > _txt(best.name).trim().length)) { bestRank = rank; best = place; }
      }
      return best ? { place: best, rank: bestRank } : null;
    };

    let curPlace = null, anchorIdx = -1, weakAnchor = null;
    for (let i = 0; i < rawSegs.length; i += 1) {
      if (i > 0 && isSubPlaceSeg(i)) break;
      const hit = matchSegInPool(i, places);
      if (!hit) continue;
      if (hit.rank >= 4) { curPlace = hit.place; anchorIdx = i; break; }
      if (!weakAnchor || hit.rank > weakAnchor.rank) weakAnchor = { place: hit.place, idx: i, rank: hit.rank };
    }
    if (!curPlace && weakAnchor) { curPlace = weakAnchor.place; anchorIdx = weakAnchor.idx; }
    if (curPlace) {
      let fallbackName = '';
      let fallbackIsWild = false;
      for (let i = anchorIdx + 1; i < rawSegs.length; i += 1) {
        const descendants = places.filter((p) => p && p.is_geographic !== false && isDescendant(p, curPlace.id));
        const childHit = descendants.length ? matchSegInPool(i, descendants) : null;
        if (childHit) { curPlace = childHit.place; fallbackName = ''; fallbackIsWild = false; continue; }
        if (isSubPlaceSeg(i)) break;
        const curLabels = Array.isArray(curPlace && curPlace.labels) ? curPlace.labels : [];
        const curIsUpper = _isProvincePlace(curPlace)
          || _macroRegionRe.test(_txt(curPlace.name).trim())
          || curLabels.some((l) => /^(?:冒险区域|超巨型雨林)$/.test(_txt(l).trim()));
        if (curIsUpper && (!fallbackName || fallbackIsWild)) {
          const orphanPool = places.filter(
            (p) => p && p.is_geographic !== false && p.id !== curPlace.id && (!p.parent || !byId[p.parent]) && !isDescendant(curPlace, p.id),
          );
          const orphanHit = orphanPool.length ? matchSegInPool(i, orphanPool) : null;
          if (orphanHit && orphanHit.rank >= 4) {
            curPlace = orphanHit.place;
            fallbackName = '';
            fallbackIsWild = false;
            continue;
          }
        }
        const segForSettle = rawSegs[i].replace(/地下?城/g, '');
        const segIsSettlement = (!!segForSettle && _settlementNameRe.test(segForSettle))
          || _standardSettlementNameRe.test(rawSegs[i]);
        const segIsWild = _wildRegionRe.test(rawSegs[i]) || _adventureWildRegionRe.test(rawSegs[i]);
        if (curIsUpper && !fallbackName && (segIsSettlement || segIsWild)) {
          fallbackName = rawSegs[i];
          fallbackIsWild = segIsWild && !segIsSettlement;
          continue;
        }
        if (curIsUpper && fallbackName && fallbackIsWild && segIsSettlement) {
          fallbackName = rawSegs[i];
          fallbackIsWild = false;
          continue;
        }
        if (_macroRegionRe.test(rawSegs[i]) || _provinceRegionRe.test(rawSegs[i]) || isMacroZone(rawSegs[i])) continue;
        break;
      }
      if (fallbackName) return { key: _normGeo(fallbackName), name: fallbackName, raw };
      const name = _txt(curPlace.name).trim() || _txt(curPlace.id).trim();
      return { key: _txt(curPlace.id).trim() || _normGeo(name), name, raw };
    }
  }

  let endIdx = 0;
  for (let i = 1; i < rawSegs.length; i += 1) {
    if (isSubPlaceSeg(i)) break;
    if (
      i >= 4
      && !_macroRegionRe.test(rawSegs[i - 1])
      && !_provinceRegionRe.test(rawSegs[i - 1])
      && !_independentLandmarkRe.test(rawSegs[i])
    ) break;
    endIdx = i;
  }
  const name = rawSegs[endIdx];
  return { key: _normGeo(name), name, raw };
};
const _region = _resolveRegionText(_world['地点']);
const _isWildRegionFn = (region) => {
  if (!region || (!region.key && !region.name)) return false;
  const name = _txt(region.name).trim();
  const key = _txt(region.key).trim();
  const cleanName = name.replace(/\s+/g, '');
  const places = Array.isArray(_geoData.places) ? _geoData.places : [];
  const kNorm = _normGeo(key);
  const nNorm = _normGeo(name);
  const place = places.find((p) => p && p.is_geographic !== false && ((kNorm && _normGeo(p.id) === kNorm) || (nNorm && _normGeo(p.name) === nNorm))) || null;
  const labels = Array.isArray(place && place.labels) ? place.labels.map((l) => _txt(l).trim()) : [];
  const isExcludedWild = _wildExcludeSettlementRe.test(cleanName);
  if (!isExcludedWild) {
    if (_standardSettlementNameRe.test(cleanName) || _independentLandmarkRe.test(cleanName)) return false;
    if (labels.some((l) => _settlementLabelRe.test(l))) return false;
    const nameForPop = cleanName.replace(/地下?城/g, '');
    if (nameForPop && _populatedEndRe.test(nameForPop) && !_adventureWildRegionRe.test(cleanName)) return false;
  }
  if (_adventureWildRegionRe.test(cleanName)) return true;
  if (labels.some((l) => _wildGeoLabelRe.test(l))) return true;
  if (labels.includes('地块')) return false;
  return !!cleanName && _wildRegionRe.test(cleanName);
};
const _isWildRegion = _isWildRegionFn(_region);
const _rawWorldLoc = _txt(_world['地点']).trim();
const _isIsolatedLoc = (() => {
  const segs = _rawWorldLoc ? _splitLoc(_rawWorldLoc) : [];
  const list = segs.length ? segs : (_rawWorldLoc ? [_rawWorldLoc] : []);
  if (_isWildRegion) {
    const tail = list.length ? list[list.length - 1].replace(/\s+/g, '') : '';
    if (tail && _wildInfoHubSubPlaceRe.test(tail)) return false;
    if (list.length >= 2 && tail && !_isolatedLocRe.test(tail)) {
      const prev = list[list.length - 2].replace(/\s+/g, '');
      if (prev && _wildInfoHubSubPlaceRe.test(prev)) return false;
    }
    return true;
  }
  const places = Array.isArray(_geoData.places) ? _geoData.places : [];
  for (let i = list.length - 1; i >= 0; i -= 1) {
    const seg = list[i];
    const cleanSeg = seg.replace(/\s+/g, '');
    if (_adventureWildRegionRe.test(cleanSeg)) return true;
    if (_standardSettlementNameRe.test(cleanSeg) || _independentLandmarkRe.test(cleanSeg)) return false;
    if (places.length && !_wildExcludeSettlementRe.test(cleanSeg)) {
      const segNorm = _normGeo(seg);
      const segPlace = places.find((p) => p && p.is_geographic !== false && segNorm && _normGeo(p.name) === segNorm) || null;
      if (segPlace && Array.isArray(segPlace.labels) && segPlace.labels.some((l) => _settlementLabelRe.test(_txt(l).trim()))) {
        return false;
      }
    }
    const segForPop = seg.replace(/地下?城/g, '');
    const hitIso = _isolatedLocRe.test(seg);
    const hitPop = !!segForPop && _populatedLocRe.test(segForPop);
    if (hitIso && !hitPop) return true;
    if (hitPop && !hitIso) return false;
    if (hitIso && hitPop) return !_populatedEndRe.test(segForPop);
  }
  return false;
})();
const _worldTime = _txt(_world['时间']).trim();
const _isDirectProvinceChild = (region, bKeyRaw, bNameRaw) => {
  if (!region || (!region.key && !region.name)) return false;
  if (!bKeyRaw && !bNameRaw) return false;
  const parsed = _resolveRegionText(bNameRaw || bKeyRaw);
  const boardRef = {
    key: _txt(bKeyRaw).trim() || parsed.key,
    name: _txt(bNameRaw).trim() || parsed.name,
  };
  if (_isWildRegionFn(region) !== _isWildRegionFn(boardRef)) return false;
  const places = Array.isArray(_geoData.places) ? _geoData.places : [];
  if (places.length) {
    const byId = Object.create(null);
    places.forEach((p) => { if (p && p.id) byId[p.id] = p; });
    const findP = (kr, nr) => {
      const k = _normGeo(kr), n = _normGeo(nr);
      return places.find((p) => p && p.is_geographic !== false && ((k && _normGeo(p.id) === k) || (n && _normGeo(p.name) === n))) || null;
    };
    const rPlace = findP(region.key, region.name);
    const bPlace = findP(bKeyRaw, bNameRaw);
    if (rPlace && bPlace && rPlace.id !== bPlace.id) {
      return rPlace.parent === bPlace.id && _isProvincePlace(bPlace, bNameRaw || bPlace.name);
    }
  }
  const provName = _txt(bNameRaw || parsed.name).trim();
  if (!provName || !_provinceRegionRe.test(provName)) return false;
  const provNorm = _normGeo(provName), childNorm = _normGeo(region.name);
  if (!childNorm || childNorm === provNorm) return false;
  const segs = _splitLoc(region.raw || '').map(_normGeo).filter(Boolean);
  for (let i = 0; i + 1 < segs.length; i += 1) {
    if (segs[i] === provNorm && segs[i + 1] === childNorm) return true;
  }
  return false;
};
const _sameRegion = (region, bKeyRaw, bNameRaw) => {
  if (!region.key && !region.name) return true;
  if (!bKeyRaw && !bNameRaw) return true;
  const rk = _normGeo(region.key), rn = _normGeo(region.name);
  const bk = _normGeo(bKeyRaw), bn = _normGeo(bNameRaw);
  if ((rk && (bk === rk || bn === rk)) || (rn && (bk === rn || bn === rn))) return true;
  const parsed = _resolveRegionText(bNameRaw || bKeyRaw);
  const pbk = _normGeo(parsed.key), pbn = _normGeo(parsed.name);
  if ((rk && pbk && pbk === rk) || (rn && pbn && pbn === rn)) return true;
  const boardRef = {
    key: _txt(bKeyRaw).trim() || parsed.key,
    name: _txt(bNameRaw).trim() || parsed.name,
  };
  if (_isWildRegionFn(region) !== _isWildRegionFn(boardRef)) return false;
  if (rn && ((bn && bn.endsWith(rn)) || (bk && bk.endsWith(rn)))) return true;
  if (_isDirectProvinceChild(region, bKeyRaw, bNameRaw)) return true;
  if (parsed.name && _isDirectProvinceChild({ ...parsed, raw: _txt(bNameRaw || bKeyRaw) }, region.key, region.name)) return true;
  return false;
};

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
