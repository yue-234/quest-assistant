// 地理图谱下钻解析、野外冒险区与信息隔绝判定（前后端与世界书唯一真源，内置 WeakMap 索引缓存）。

import { normalizeQuietKey, normalizeQuietZoneEntry } from './quietZones.js';

const text = (v) => (typeof v === 'string' ? v : (typeof v === 'number' && Number.isFinite(v) ? String(v) : String(v ?? '')));

export const SUB_PLACE_SUFFIX =
  /(?:区|街|巷|道|路|路段|广场|市场|集市|客栈|大殿|宫殿|房|室|店|铺|阁|楼|层|号|码头|站台|营地|入口|门口|走廊|甲板|房间|内部|露台|塔顶|地下|外廊|庭院|花园|外围|边缘|中层区域|浅层区域|深层区域|地牢|地下城|地窖|暗牢|地宫|矿井|矿洞|矿坑|水渠|监牢|回廊|谷仓|粮仓|仓库|货栈|货仓|粮库|马厩|磨坊|工坊|作坊|船坞|麦田|农田|果园|菜园|打谷场|晒场|宅|邸|厅|大堂|礼堂|会堂|馆|诊所|书库|公会|行会|协会|商会|分部|分会|商行|银行|钱庄|驿站|车行|兵营|哨所|岗哨|城门|城门内|镇门|东门|西门|南门|北门|正门|侧门|村口|街口|巷口|路口|桥头|山口|狩猎小屋|山坡|北坡|南坡|东坡|西坡|河畔|河岸|小院|药院|别院|后院|前院|药田|药圃|花田|花圃|茶园|钟楼下|阶下|廊下|树下|屋后|门前|门外|窗边|墙角|阳台|凉亭|井边|井旁|祭坛|神龛|墓园|墓地|澡堂|食堂|酒窖|马棚|中庭|宿舍|礼拜堂|祈祷间|军械库|演武场|校场|铁匠炉|炼金台|喷泉|水井|学院|大学|修道院|教堂|神殿|剧场|屋顶|楼顶|天台|台阶|空地|草坪|林荫|树荫|田埂|小径|苗圃|沟渠|桥洞|护城河|堤岸|渡口|石桥|木桥|栈桥|船舱|客舱|底舱|车厢|传送阵|法阵|外侧|内侧|里侧|前侧|后侧|左侧|右侧|东侧|西侧|南侧|北侧|外沿|近旁)$/;
export const INDEPENDENT_LANDMARK_RE = /^(?:白石修道院|苍籁剧场|凛冬大学)$/;
export const INDEPENDENT_LANDMARK_LABEL_RE = /^(?:.*城邦|.*城镇|.*村庄|.*城市|树城|主城|王都|首都|圣都|都市|村镇|村落|聚落|聚集地|封闭的文明|港口|军港|要塞|堡垒|营地|哨站|关口|学院|大学|剧场|修道院|教堂|神殿|王国|帝国|公国|王朝|联盟|联邦|盟约|王庭|法环|圣国)$/;
export const MACRO_REGION_SUFFIX = /(?:大陆|大区|帝国|王国|联盟|公国|法环|群岛|海域|山脉|高原|荒原)$/;
export const PROVINCE_REGION_SUFFIX = /(?:省|行省|州|郡|领|核心区|自治区|特区|战区|行政区|城邦区|山林区|平原区|海岸区|岛链区|半岛|盆地|沃土|湿地|草原|沙漠|山脉|雪原|峡湾|群岛|防线|边境带|沿海带|海峡|海岸|之境|之森)$/;
export const SETTLEMENT_NAME_SUFFIX = /(?:城|镇|村|港|堡|院|殿|塔|湖|岛|场|山庄|修道院)$/;
export const WILD_REGION_SUFFIX = /(?:森林|密林|古林|雷林|树海|林海|林带|林间|云海|沙海|荒海|冻海|林|峡谷|山谷|幽谷|谷原|谷|沼泽|荒原|荒野|荒漠|沙漠|大漠|戈壁|雪原|冰原|冰脊|草原|平原|高地|湿地|丘陵|洼地|山脉|群山|山岭|岭|峰|秘境|遗迹|废墟|禁地|深渊|地城|地下城|陵寝|圣所|峡湾|海湾|群岛)$/;
export const SETTLEMENT_LABEL_RE = /^(?:.*城邦|.*城镇|.*村庄|.*城市|树城|主城|王都|首都|圣都|都市|村镇|村落|聚落|聚集地|封闭的文明|巨大海船|港口|军港|要塞|堡垒|营地|哨站|关口|学院|大学|剧场|修道院|王国|帝国|公国|王朝|联盟|联邦|盟约|王庭|法环|圣国)$/;
export const PROVINCE_LABEL_RE = /^(?:省|州|郡|领|领地|区域)$|(?:行省|省份|自治区|地块|半岛|平原|草原|湿地|沙漠|山脉|峡湾|雪原|森林|海岸|海岛|海峡|防线|极危区域|高危区域|中危区域|低危区域|低危地区)/;
export const WILD_GEO_LABEL_RE = /^(?:冒险区域|极危区域|高危区域|中危区域|低危区域|高危地区|中危地区|低危地区|高危|遗迹|巨型遗迹|？？？区域)$/;
export const WILD_EXCLUDE_SETTLEMENT_RE = /^(?:臭鱼窝)$/;
export const WILD_INFO_HUB_SUBPLACE_RE = /(?:冒险者公会|狩猎行会|公会|行会|驿站|前哨站|哨站)(?:大厅|柜台|前台|分部|分会)?$/;
export const DOT_COMPOUND_PLACE_RE = /^(?:伯恩·瑞瑟喃斯|艾琉德雷姆·尼尔|拜特·纳尔|达尔·苏克|诺瓦·瓦伦蒂亚城?)$/;
export const ADVENTURE_WILD_REGION_RE = /^(?:无尽树海|永寂雷林|无尽地城|生态瓶|恐龙生态瓶|埋骨圣所|龙骨丘陵|真菌洼地|臭鱼窝|诺瓦尔河|诺瓦尔河流域|诺瓦尔河水域|悲鸣沼泽|伯恩·瑞瑟喃斯|伯恩瑞瑟喃斯|骸响之都|骸骨之都|碎星群岛|落星之岛|永冻冰原|永冻平原北部|永冻平原南部|龙脊山脉|龙眠之地|泣歌云海|艾琉德雷姆·尼尔|艾琉德雷姆尼尔|泣空遗迹|克摩什大陆|克摩什|龙头大陆|巨龙大陆|绝望之巢|巨龙之井|金蚀荒海|钢脊山脉|无尽风痕草原|低语针叶森林|低语针叶林带|低语针叶林|放逐之地|北部冻海|巨大旋涡|碎冕冰脊|赤金沙海|鹰之山脉|北部边境带|烁露林间|冬帷林海|风泣雪原|月隐谷原|鹿鸣峡湾|诸王陵寝)$/;
export const STANDARD_SETTLEMENT_NAME_RE = /^(?:黑沼镇|第一前哨站|文明哨站|黑色据点|白色据点|边陲之国|比比喇泊|圣都梵尼亚|山脚聚集地|镇海坝|黑方舟|艾瑟嘉德|卢泰西亚|阿兹哈尔|阿勒穆特|拜特·纳尔|拜特纳尔|达尔·苏克|达尔苏克|琥珀加德|艾尔文海姆|梵尼亚|巡天王庭|巡天巨兽|潮汐王座|珍珠湾|眠根谷|曙光瞭望|隐风关|凛风渡|龙渊京)$/;
export const POPULATED_LOC_RE = /(?:城|镇|村|港|堡垒|堡|关口|渡口|京|前哨站|哨站|圣都|修道院|剧场|大学|聚集地|王国|帝国|公国|王朝|圣国|法环|酒馆|旅馆|客栈|集市|市场|广场|学院|商会|协会|公会|行会|驿站|营地|王都|主城|街|巷|坊|码头|店|铺|殿|府|教堂|神殿|驻地|要塞|哨所|(?:^|[^机])关$|(?:^|.)渡$)/;
export const POPULATED_END_RE = /(?:城|镇|村|港|堡垒|堡|(?:^|[^机])关|渡|京|前哨站|哨站|圣都|修道院|剧场|大学|聚集地|王国|帝国|公国|王朝|圣国|法环|酒馆|旅馆|客栈|集市|市场|广场|学院|商会|协会|公会|行会|驿站|营地|王都|主城|街|巷|坊|码头|店|铺|殿|府|教堂|神殿|驻地|要塞|哨所)$/;
export const ISOLATED_LOC_RE = /(?:荒野|地牢|密室|遗迹|废墟|森林|深林|丛林|树海|林海|林带|林间|云海|沙海|荒海|冻海|洞窟|洞穴|山洞|矿洞|矿坑|牢房|监狱|深渊|沼泽|荒漠|沙漠|雪原|冰原|冰脊|峡谷|丘陵|洼地|山脉|群岛|墓穴|陵寝|圣所|地宫|地下城|地城|古墓|禁地|荒原|山谷|谷原|密道|暗道|秘境|绝壁|孤岛|无人区|地下水渠|下水道|地下室|暗牢|地窖)/;
// 额外空间、命定核心专属空间、神国与异位面（高置信度，不误伤天空圣域、琉璃回廊与普通城镇图书馆/咖啡馆）
export const SPECIAL_QUIET_SPACE_RE = /(?:向日葵之居|图书馆之梦|虚空回廊|虚空万藏|白梦之庭|禁忌书库|迷宫书库|真理图书馆|纯白庭院|黄金摇篮|摇篮之梦|源石摇篮|UNN演播室|银钥之门|银钥秘匣|遥远的幻梦境|幻梦境|拉曼查原野|夜梦咖啡馆|雪下小屋|荒废神国|诸神之国度|神国|世界之外|位面之外|现世之外|界外|虚海|空间夹缝|次元夹缝|时空夹缝|时间夹缝|虚空夹缝|虚空之中|星界|(?:意识|精神|心象|灵魂|系统|命定|个人|私人|专属|随身|独立|隐藏|折叠|储物|口袋|梦境|次元|异|亚|纯白|空白|秘境)空间|(?:次|半|亚|异|独立|私人|专属)位面|小世界|掌中界|里世界|镜中界|梦境世界|梦界|心象风景|心象世界)/i;
// 仅在整串地点不含任何常规城镇或野外冒险区时命中的纯私密/室内静默空间
export const PURE_PRIVATE_SPACE_RE = /^(?:(?:我的|私人|个人|专属|秘密|温馨|静谧|临时|独立)的?)?(?:卧室|主卧|次卧|客房|套房|房间|浴室|书房|寝室|私室|闺房|宿舍|休息室|自宅|私宅|私邸|私人别墅|私人小屋|个人居所|专属房间|茶室|海滨咖啡馆|咖啡馆|茶楼)$/;
const WILD_TAIL_PAREN_RE = /[（(][^）)]*[）)]$/;
const WILD_TAIL_LAYER_RE = /(?:外围|外层|浅层|中层|深层|边缘|内部|核心区)$/;
const MACRO_REGION_WITH_DIR_RE = /(?:大陆|大区)(?:[东西南北中]{1,2}(?:部|区域?)?)?$/;
const UPPER_POLITY_SUFFIX_RE = /(?:联邦|王朝|圣国|精灵王庭|盟约|平原)$/;
const SETTLEMENT_CORE_SUFFIX = /(?:城|镇|村|港|堡垒|堡|要塞|关口|前哨站|哨站|山庄)$/;
const SETTLEMENT_DOOR_SAFE_SUFFIX = /(?:城|镇|村|港)$/;
const BARE_DIR_SETTLEMENT_RE = /^[东西南北中](?:城|镇|村)$/;
const NON_SETTLEMENT_PREFIX_RE = /(?:荒废|废弃|破败|废墟|残破|崩塌|倒塌|古老|古旧|古代|古堡|盗贼|强盗|山贼|土匪|匪帮|魔物|亡灵|骷髅|地底|地下)/;
const SETTLEMENT_EMBEDDED_EDGE_RE = /(城|镇|村)(?:外|郊|门外?|门内|口)$/;
const SETTLEMENT_EDGE_TAIL_RE =
  /(?:[东西南北正侧]?(?:城门外?|镇门外?|城门内|镇门内)|[东西南北正侧]门外?|[东西南北]郊|城外|镇外|村外|城郊|郊外|郊区|外围|边缘|外侧|外沿|近旁|周边|附近|外缘|村口|镇口|城口|门外|门口|入口)$/;
const SETTLEMENT_DOOR_EDGE_RE = /(?:入口|门口)$/;
const TRANSIT_ROAD_SEG_RE =
  /(?:大道|官道|驿道|商道|山道|林道|驰道|古道|小道|通道|要道|公路|大路|山路|林路|小路|土路|石路|路段|沿途|沿线|铁路|铁道|列车线|航线|水路|河道|运河|峡道|关道|坡道|北道|南道|东道|西道|中道)$/;
const TRANSIT_PURE_DIR_SEG_RE = /^(?:[东西南北中]{1,2}(?:部|境|侧|方|方向|一带))$/;
const CONCRETE_SETTLEMENT_LABEL_RE =
  /^(?:.*城邦|.*城镇|.*村庄|.*城市|树城|主城|王都|首都|圣都|都市|村镇|村落|聚落|聚集地|封闭的文明|巨大海船|港口|军港|要塞|堡垒|营地|哨站|关口|学院|大学|剧场|修道院)$/;
const UPPER_GEO_LABEL_RE = /^(?:冒险区域|超巨型雨林|帝国|王国|公国|王朝|联盟|联邦|盟约|王庭|法环|圣国|大陆)$/;
const MACRO_ZONE_SEG_RE = /(?:核心区|自治区|特区|战区|行政区|城邦区|山林区|平原区|海岸区|岛链区)$/;
const BOUNDED_REGION_PREFIX_SEP_RE = /[-－—>＞/／,，、;；·•・]$/;
const SHORT_SINGLE_CHAR_PROV_RE = /(?:省|州|郡|领)$/;
const NATURAL_SUBZONE_SUFFIX = /(?:河谷|峡谷|山谷|幽谷|谷原|谷地|谷|森林|密林|古林|林海|林带|林间|林地|林|沼泽|草原|平原|高地|湿地|丘陵|洼地|山脉|群山|山岭|山地|岭|峰|雪原|冰原|荒原|荒野|峡湾|海湾)$/;
const TRANSITIONAL_PLACE_LABEL_RE = /^(?:河谷|峡谷|山谷|谷地|山地|丘陵|林地|洼地|高地|子区|片区)$/;
const NON_TRANSITIONAL_PLACE_SUFFIX_RE = /(?:城邦|聚落|聚集地|据点|大营|遗迹|废墟|深渊|秘境|禁地|地城|陵寝|圣所)$/;

function matchesAdventureWildExact(rawName) {
  const clean = text(rawName).trim().replace(/\s+/g, '');
  if (!clean) return false;
  if (ADVENTURE_WILD_REGION_RE.test(clean)) return true;
  const noParen = clean.replace(WILD_TAIL_PAREN_RE, '').trim();
  return !!noParen && noParen !== clean && ADVENTURE_WILD_REGION_RE.test(noParen);
}

function isUpperRegionName(rawSeg) {
  const s = text(rawSeg).trim();
  if (!s) return false;
  if (INDEPENDENT_LANDMARK_RE.test(s)) return false;
  if (matchesAdventureWildExact(s)) return true;
  if (STANDARD_SETTLEMENT_NAME_RE.test(s)) return false;
  return MACRO_REGION_SUFFIX.test(s)
    || MACRO_REGION_WITH_DIR_RE.test(s)
    || UPPER_POLITY_SUFFIX_RE.test(s)
    || PROVINCE_REGION_SUFFIX.test(s)
    || MACRO_ZONE_SEG_RE.test(s);
}

function extractSettlementEdgeCandidates(rawSeg) {
  const s = text(rawSeg).trim();
  if (!s) return [];
  const out = [];
  const push = (v) => {
    const clean = text(v).trim();
    if (clean.length >= 2 && clean !== s && !out.includes(clean)) out.push(clean);
  };
  const stripped = s.replace(SETTLEMENT_EDGE_TAIL_RE, '').trim();
  push(stripped);
  const embedded = s.match(SETTLEMENT_EMBEDDED_EDGE_RE);
  if (embedded) {
    const dropCore = s.slice(0, embedded.index).trim();
    if (!stripped || stripped.length >= dropCore.length) {
      if (dropCore.length >= 1 && !SETTLEMENT_CORE_SUFFIX.test(dropCore) && !dropCore.endsWith(embedded[1])) {
        push(dropCore + embedded[1]);
      }
      push(dropCore);
    }
  }
  return out;
}

function isStrictSettlementName(rawSeg) {
  const s = text(rawSeg).trim();
  if (!s) return false;
  if (INDEPENDENT_LANDMARK_RE.test(s) || STANDARD_SETTLEMENT_NAME_RE.test(s)) return true;
  if (NON_SETTLEMENT_PREFIX_RE.test(s)) return false;
  if (SUB_PLACE_SUFFIX.test(s) || PROVINCE_REGION_SUFFIX.test(s) || MACRO_REGION_SUFFIX.test(s)) return false;
  const clean = s.replace(/地下?城/g, '');
  return !!clean && SETTLEMENT_CORE_SUFFIX.test(clean);
}

function pickStrictSettlementEdge(rawSeg) {
  const s = text(rawSeg).trim();
  if (!s) return '';
  const candidates = extractSettlementEdgeCandidates(s);
  if (!candidates.length) return '';
  const doorOnly = SETTLEMENT_DOOR_EDGE_RE.test(s);
  // 优先命中已知聚落白名单/独立地标（如「艾瑟嘉德城外」优先归于「艾瑟嘉德」而非「艾瑟嘉德城」）
  for (const c of candidates) {
    if (INDEPENDENT_LANDMARK_RE.test(c) || STANDARD_SETTLEMENT_NAME_RE.test(c)) return c;
  }
  for (const c of candidates) {
    if (BARE_DIR_SETTLEMENT_RE.test(c)) continue;
    if (!isStrictSettlementName(c)) continue;
    if (doorOnly && !SETTLEMENT_DOOR_SAFE_SUFFIX.test(c)) continue;
    return c;
  }
  return '';
}

function isTransitRouteSeg(rawSeg) {
  const s = text(rawSeg).trim();
  if (!s) return false;
  if (isUpperRegionName(s) || WILD_REGION_SUFFIX.test(s)) {
    return false;
  }
  return TRANSIT_PURE_DIR_SEG_RE.test(s) || TRANSIT_ROAD_SEG_RE.test(s);
}

function isNaturalSubZoneSeg(rawSeg) {
  const s = text(rawSeg).trim();
  if (!s) return false;
  if (matchesAdventureWildExact(s)) return false;
  if (INDEPENDENT_LANDMARK_RE.test(s) || STANDARD_SETTLEMENT_NAME_RE.test(s)) return false;
  if (isStrictSettlementName(s)) return false;
  if (PROVINCE_REGION_SUFFIX.test(s) || MACRO_REGION_SUFFIX.test(s) || MACRO_ZONE_SEG_RE.test(s)) return false;
  if (SUB_PLACE_SUFFIX.test(s) || NON_TRANSITIONAL_PLACE_SUFFIX_RE.test(s)) return false;
  return NATURAL_SUBZONE_SUFFIX.test(s);
}

function isTransitionalChildPlace(place) {
  if (!place || place.is_geographic === false) return false;
  const pname = text(place.name).trim();
  const labels = Array.isArray(place.labels) ? place.labels.map((l) => text(l).trim()) : [];
  if (
    labels.some((l) => (
      SETTLEMENT_LABEL_RE.test(l)
      || PROVINCE_LABEL_RE.test(l)
      || WILD_GEO_LABEL_RE.test(l)
      || UPPER_GEO_LABEL_RE.test(l)
    ))
  ) {
    return false;
  }
  if (!pname) return false;
  if (INDEPENDENT_LANDMARK_RE.test(pname) || STANDARD_SETTLEMENT_NAME_RE.test(pname) || matchesAdventureWildExact(pname)) {
    return false;
  }
  if (isStrictSettlementName(pname) || MACRO_REGION_SUFFIX.test(pname) || PROVINCE_REGION_SUFFIX.test(pname) || MACRO_ZONE_SEG_RE.test(pname)) {
    return false;
  }
  if (SUB_PLACE_SUFFIX.test(pname) || NON_TRANSITIONAL_PLACE_SUFFIX_RE.test(pname)) {
    return false;
  }
  if (labels.some((l) => TRANSITIONAL_PLACE_LABEL_RE.test(l))) return true;
  return NATURAL_SUBZONE_SUFFIX.test(pname);
}

function isValidUpperRegionPrefix(rawPrefix, region, places = []) {
  const prefix = text(rawPrefix).trim();
  if (!prefix || prefix.length < 2) return false;
  const idxObj = places.length ? getPlacesIndex(places) : null;
  const rPlace = places.length && region ? findPlaceByKeyOrName(places, region.key, region.name) : null;
  const rAncs = (rPlace && idxObj) ? idxObj.ancestorsByPlace.get(rPlace) : null;
  const pPlace = places.length ? findPlaceByKeyOrName(places, prefix, prefix) : null;
  if (pPlace) {
    if (pPlace.is_geographic === false) return false;
    if (rPlace && pPlace !== rPlace && pPlace.id && rAncs && rAncs.size > 0) {
      return rAncs.has(pPlace.id) && (isProvincePlace(pPlace) || isUpperRegionName(pPlace.name));
    }
    return isProvincePlace(pPlace) || isUpperRegionName(pPlace.name);
  }
  if (SHORT_SINGLE_CHAR_PROV_RE.test(prefix) && prefix.length < 3) return false;
  if (!isUpperRegionName(prefix)) return false;
  if (rPlace && rAncs && rAncs.size > 0) {
    const pNorm = normGeo(prefix);
    for (const p of places) {
      if (!p || p.is_geographic === false || !p.id || p === rPlace || !isProvincePlace(p)) continue;
      const pn = normGeo(p.name);
      if (pn && pn.length >= 2 && pNorm.endsWith(pn)) {
        return rAncs.has(p.id);
      }
    }
  }
  return true;
}

function hasBoundedRegionSuffix(targetNorm, childNorm, region = null, places = []) {
  if (!targetNorm || !childNorm || childNorm.length < 2 || targetNorm.length <= childNorm.length) return false;
  if (!targetNorm.endsWith(childNorm)) return false;
  const prefix = targetNorm.slice(0, targetNorm.length - childNorm.length);
  if (!prefix) return false;
  if (BOUNDED_REGION_PREFIX_SEP_RE.test(prefix)) {
    const head = prefix.replace(/[-－—>＞/／,，、;；·•・]+$/, '').trim();
    if (!head) return false;
    const headSegs = splitLoc(head);
    const lastSeg = headSegs.length ? headSegs[headSegs.length - 1] : head;
    return isValidUpperRegionPrefix(lastSeg, region, places);
  }
  return isValidUpperRegionPrefix(prefix, region, places);
}

function stripWildNameTail(rawName) {
  const s = text(rawName).trim().replace(/\s+/g, '');
  if (!s) return '';
  let cur = s;
  for (let i = 0; i < 4; i += 1) {
    let next = cur.replace(WILD_TAIL_PAREN_RE, '').trim();
    const stripped = next.replace(WILD_TAIL_LAYER_RE, '').trim();
    if (stripped.length >= 2) next = stripped;
    if (next === cur) break;
    cur = next;
  }
  return cur;
}

export function normGeo(v) {
  return text(v).trim().toLowerCase().replace(/\s+/g, '');
}

export function splitLoc(v) {
  const parts = text(v)
    .split(/[-－—>＞/／,，、;；·•・\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const out = [];
  for (const seg of parts) {
    const joined = out.length ? `${out[out.length - 1]}·${seg}` : '';
    const joinedNoParen = joined ? joined.replace(WILD_TAIL_PAREN_RE, '').trim() : '';
    if (out.length && (DOT_COMPOUND_PLACE_RE.test(joined) || (joinedNoParen && DOT_COMPOUND_PLACE_RE.test(joinedNoParen)))) {
      out[out.length - 1] = joined;
    } else {
      out.push(seg);
    }
  }
  return out;
}

export function isProvincePlace(place, fallbackName = '') {
  const name = text(place && place.name).trim() || text(fallbackName).trim();
  const labels = Array.isArray(place && place.labels) ? place.labels : [];
  if (labels.some((l) => SETTLEMENT_LABEL_RE.test(text(l).trim()))) return false;
  if (name && SETTLEMENT_NAME_SUFFIX.test(name) && !PROVINCE_REGION_SUFFIX.test(name)) return false;
  if (name && PROVINCE_REGION_SUFFIX.test(name)) return true;
  return labels.some((l) => PROVINCE_LABEL_RE.test(text(l).trim()));
}

const placesIndexMemo = new WeakMap();
const geoResolveMemo = new WeakMap();

function getPlacesIndex(places) {
  if (!Array.isArray(places) || !places.length) return null;
  let idx = placesIndexMemo.get(places);
  if (!idx) {
    const byId = Object.create(null);
    const byIdNorm = new Map();
    const byNameNorm = new Map();
    const geoPlaces = [];
    for (const p of places) {
      if (!p) continue;
      if (p.id) byId[p.id] = p;
      if (p.is_geographic === false) continue;
      geoPlaces.push(p);
      const k = normGeo(p.id);
      const n = normGeo(p.name);
      if (k && !byIdNorm.has(k)) byIdNorm.set(k, p);
      if (n && !byNameNorm.has(n)) byNameNorm.set(n, p);
    }
    const descendantsById = new Map();
    const ancestorsByPlace = new Map();
    const orphanPlaces = [];
    for (const p of geoPlaces) {
      if (!p.parent || !byId[p.parent]) {
        orphanPlaces.push(p);
        continue;
      }
      const ancSet = new Set();
      let cur = p;
      while (cur && cur.parent && !ancSet.has(cur.parent)) {
        const pid = cur.parent;
        ancSet.add(pid);
        let list = descendantsById.get(pid);
        if (!list) {
          list = [];
          descendantsById.set(pid, list);
        }
        list.push(p);
        cur = byId[pid];
      }
      ancestorsByPlace.set(p, ancSet);
    }
    idx = { byId, byIdNorm, byNameNorm, descendantsById, ancestorsByPlace, orphanPlaces };
    placesIndexMemo.set(places, idx);
  }
  return idx;
}

export function findPlaceByKeyOrName(places, keyRaw, nameRaw) {
  const idx = getPlacesIndex(places);
  if (!idx) return null;
  const k = normGeo(keyRaw);
  const n = normGeo(nameRaw);
  return (k && idx.byIdNorm.get(k)) || (n && idx.byNameNorm.get(n)) || null;
}

function resolveRegionTextUncached(rawText, geoData = null) {
  if (typeof rawText !== 'string') return { key: '', name: '', raw: '' };
  const raw = rawText.trim();
  if (!raw) return { key: '', name: '', raw: '' };

  const rawSegs = splitLoc(raw);
  if (!rawSegs.length) return { key: normGeo(raw), name: raw, raw };
  const segs = rawSegs.map(normGeo).filter(Boolean);
  const isMacroZone = (s) => MACRO_ZONE_SEG_RE.test(s);
  const allPrefixMacro = (idx) => idx > 0 && rawSegs.slice(0, idx).every((s) => MACRO_REGION_SUFFIX.test(s));
  const macroTwoSeg = rawSegs.length === 2 && MACRO_REGION_SUFFIX.test(rawSegs[0]);
  const isSubPlaceSeg = (idx) => {
    const seg = rawSegs[idx];
    if (!seg || idx === 0) return false;
    if (INDEPENDENT_LANDMARK_RE.test(seg) || isMacroZone(seg)) return false;
    if (idx === 1 && MACRO_REGION_SUFFIX.test(rawSegs[0])) return false;
    if (allPrefixMacro(idx)) return false;
    return SUB_PLACE_SUFFIX.test(seg);
  };

  const places = Array.isArray(geoData && geoData.places) ? geoData.places : [];
  if (places.length) {
    const idxObj = getPlacesIndex(places);
    const isLandmarkPlace = (place) => {
      const pname = text(place && place.name).trim();
      if (pname && INDEPENDENT_LANDMARK_RE.test(pname)) return true;
      return Array.isArray(place && place.labels)
        && place.labels.some((l) => INDEPENDENT_LANDMARK_LABEL_RE.test(text(l).trim()));
    };
    const isSettlementPlace = (place) => {
      const pname = text(place && place.name).trim();
      if (!pname) return false;
      if (isLandmarkPlace(place)) {
        return !MACRO_REGION_SUFFIX.test(pname) && !isProvincePlace(place);
      }
      if (SUB_PLACE_SUFFIX.test(pname) || MACRO_REGION_SUFFIX.test(pname) || isProvincePlace(place)) return false;
      return isStrictSettlementName(pname);
    };
    const matchSegInPool = (segIdx, pool, { allowEdgeStrip = false } = {}) => {
      const segRaw = rawSegs[segIdx];
      const segNorm = segs[segIdx];
      if (!segNorm) return null;
      const segSubCandidate = !macroTwoSeg && !allPrefixMacro(segIdx) && SUB_PLACE_SUFFIX.test(segRaw) && !isMacroZone(segRaw);
      const edgeBaseNorms = allowEdgeStrip ? extractSettlementEdgeCandidates(segRaw).map(normGeo).filter(Boolean) : [];
      let best = null;
      let bestRank = -1;
      for (const place of pool) {
        if (!place || place.is_geographic === false) continue;
        const pname = text(place.name).trim();
        const pnorm = normGeo(pname);
        const idnorm = normGeo(place.id);
        const landmark = isLandmarkPlace(place);
        const settlement = isSettlementPlace(place);
        const placeIsSub = !macroTwoSeg && !!pname && !landmark && SUB_PLACE_SUFFIX.test(pname) && !isMacroZone(pname);
        const allowSubExact = landmark && (segNorm === pnorm || segNorm === idnorm);
        const allowEdgeNameExact = edgeBaseNorms.length > 0 && settlement && (edgeBaseNorms.includes(pnorm) || edgeBaseNorms.includes(idnorm));
        const allowEdgeKwExact = !allowEdgeNameExact
          && edgeBaseNorms.length > 0
          && settlement
          && Array.isArray(place.keywords)
          && place.keywords.some((kw) => {
            const kn = normGeo(kw);
            return kn && edgeBaseNorms.includes(kn);
          });
        const allowEdgeExact = allowEdgeNameExact || allowEdgeKwExact;
        if (placeIsSub && !allPrefixMacro(segIdx)) continue;
        if (segSubCandidate && !allowSubExact && !allowEdgeExact && !(segIdx === 0 && segNorm === pnorm)) continue;
        let rank = -1;
        if (segNorm === pnorm || segNorm === idnorm) {
          rank = landmark ? 6 : 5;
        } else if (allowEdgeNameExact) {
          rank = landmark ? 5 : 4.5;
        } else if (allowEdgeKwExact) {
          rank = 4;
        } else if (!segSubCandidate && pnorm && ((pname.length >= 2 && segNorm.includes(pnorm)) || (pname.length >= 3 && pnorm.includes(segNorm)))) {
          rank = 3;
        } else if (!segSubCandidate && Array.isArray(place.keywords)) {
          const hitKw = place.keywords.some((kw) => {
            const kn = normGeo(kw);
            return kn && (segNorm === kn || (kn.length >= 2 && segNorm.includes(kn)));
          });
          if (hitKw) rank = 2;
        }
        if (rank > bestRank || (rank === bestRank && best && pname.length > text(best.name).trim().length)) {
          bestRank = rank;
          best = place;
        }
      }
      return best ? { place: best, rank: bestRank } : null;
    };

    const canEdgeAnchorAt = (idx) => {
      if (idx === 0) return true;
      if (!isUpperRegionName(rawSegs[0])) return false;
      for (let k = 1; k < idx; k += 1) {
        if (!isUpperRegionName(rawSegs[k]) && !isTransitRouteSeg(rawSegs[k])) return false;
      }
      return true;
    };
    let curPlace = null;
    let anchorIdx = -1;
    let weakAnchor = null;
    for (let i = 0; i < rawSegs.length; i += 1) {
      const canEdgeAnchor = canEdgeAnchorAt(i);
      if (i > 0 && isSubPlaceSeg(i)) {
        if (canEdgeAnchor) {
          const edgeHit = matchSegInPool(i, places, { allowEdgeStrip: true });
          if (edgeHit && edgeHit.rank >= 4) {
            curPlace = edgeHit.place;
            anchorIdx = i;
            break;
          }
          if (isTransitRouteSeg(rawSegs[i])) continue;
        }
        break;
      }
      if (i > 0 && !canEdgeAnchor && (SETTLEMENT_EDGE_TAIL_RE.test(rawSegs[i]) || SETTLEMENT_EMBEDDED_EDGE_RE.test(rawSegs[i]))) {
        break;
      }
      if (i > 0 && canEdgeAnchor && isTransitRouteSeg(rawSegs[i])) {
        continue;
      }
      const hit = matchSegInPool(i, places, { allowEdgeStrip: canEdgeAnchor });
      if (!hit) continue;
      if (hit.rank >= 4) {
        curPlace = hit.place;
        anchorIdx = i;
        break;
      }
      if (!weakAnchor || hit.rank > weakAnchor.rank) {
        weakAnchor = { place: hit.place, idx: i, rank: hit.rank };
      }
    }
    if (!curPlace && weakAnchor) {
      curPlace = weakAnchor.place;
      anchorIdx = weakAnchor.idx;
    }
    if (curPlace) {
      let fallbackName = '';
      let fallbackIsWild = false;
      let passedTransit = false;
      for (let i = anchorIdx + 1; i < rawSegs.length; i += 1) {
        const curName = text(curPlace.name).trim();
        const curLabels = Array.isArray(curPlace && curPlace.labels) ? curPlace.labels : [];
        const curIsSettlementByLabel = curLabels.some((l) => CONCRETE_SETTLEMENT_LABEL_RE.test(text(l).trim()));
        const curIsUpper = !curIsSettlementByLabel && (
          isProvincePlace(curPlace)
          || isUpperRegionName(curName)
          || curLabels.some((l) => UPPER_GEO_LABEL_RE.test(text(l).trim()))
        );
        const curIsNaturalSubZone = !curIsUpper && !curIsSettlementByLabel && isTransitionalChildPlace(curPlace);
        const allowUpperDrill = curIsUpper && (!fallbackName || fallbackIsWild);
        const allowNaturalDrill = curIsNaturalSubZone && (!fallbackName || fallbackIsWild);
        const descendants = (curPlace.id && idxObj.descendantsById.get(curPlace.id)) || [];
        if (fallbackName && !fallbackIsWild) {
          if (INDEPENDENT_LANDMARK_RE.test(rawSegs[i])) {
            const lmHit = descendants.length ? matchSegInPool(i, descendants) : null;
            if (lmHit && lmHit.rank >= 5) {
              curPlace = lmHit.place;
              fallbackName = '';
              fallbackIsWild = false;
              passedTransit = false;
              continue;
            }
            fallbackName = rawSegs[i];
          }
          break;
        }
        const childHit = descendants.length
          ? matchSegInPool(i, descendants, { allowEdgeStrip: curIsUpper || curIsNaturalSubZone })
          : null;
        if (childHit) {
          curPlace = childHit.place;
          fallbackName = '';
          fallbackIsWild = false;
          passedTransit = false;
          continue;
        }
        if (allowUpperDrill || allowNaturalDrill) {
          const curAncs = idxObj.ancestorsByPlace.get(curPlace);
          const orphanPool = idxObj.orphanPlaces.filter(
            (p) => p !== curPlace && p.id !== curPlace.id && !(curAncs && p.id && curAncs.has(p.id)),
          );
          const orphanHit = orphanPool.length
            ? matchSegInPool(i, orphanPool, { allowEdgeStrip: true })
            : null;
          if (orphanHit && orphanHit.rank >= 4) {
            curPlace = orphanHit.place;
            fallbackName = '';
            fallbackIsWild = false;
            passedTransit = false;
            continue;
          }
        }
        if (allowUpperDrill || allowNaturalDrill) {
          const strictEdge = pickStrictSettlementEdge(rawSegs[i]);
          if (strictEdge) {
            fallbackName = strictEdge;
            fallbackIsWild = false;
            break;
          }
        }
        if (isSubPlaceSeg(i)) {
          if ((allowUpperDrill || allowNaturalDrill) && isTransitRouteSeg(rawSegs[i])) {
            passedTransit = true;
            continue;
          }
          break;
        }
        const segForSettle = rawSegs[i].replace(/地下?城/g, '');
        const segIsSettlement = passedTransit
          ? isStrictSettlementName(rawSegs[i])
          : ((!!segForSettle && SETTLEMENT_NAME_SUFFIX.test(segForSettle))
            || STANDARD_SETTLEMENT_NAME_RE.test(rawSegs[i]));
        const segIsWild = passedTransit
          ? matchesAdventureWildExact(rawSegs[i])
          : (WILD_REGION_SUFFIX.test(rawSegs[i]) || matchesAdventureWildExact(rawSegs[i]));
        if (curIsUpper && !fallbackName && (segIsSettlement || segIsWild)) {
          fallbackName = rawSegs[i];
          fallbackIsWild = segIsWild && !segIsSettlement;
          passedTransit = false;
          continue;
        }
        if (((curIsUpper && fallbackName && fallbackIsWild) || allowNaturalDrill) && isStrictSettlementName(rawSegs[i])) {
          fallbackName = rawSegs[i];
          fallbackIsWild = false;
          passedTransit = false;
          continue;
        }
        if (((curIsUpper && fallbackName && fallbackIsWild) || allowNaturalDrill) && matchesAdventureWildExact(rawSegs[i])) {
          fallbackName = rawSegs[i];
          fallbackIsWild = true;
          passedTransit = false;
          continue;
        }
        if (MACRO_REGION_SUFFIX.test(rawSegs[i]) || PROVINCE_REGION_SUFFIX.test(rawSegs[i]) || isMacroZone(rawSegs[i])) {
          continue;
        }
        if ((allowUpperDrill || allowNaturalDrill) && isTransitRouteSeg(rawSegs[i])) {
          passedTransit = true;
          continue;
        }
        break;
      }
      if (fallbackName) return { key: normGeo(fallbackName), name: fallbackName, raw };
      const name = text(curPlace.name).trim() || text(curPlace.id).trim();
      return { key: text(curPlace.id).trim() || normGeo(name), name, raw };
    }
  }

  const headStrictEdge = pickStrictSettlementEdge(rawSegs[0]);
  if (headStrictEdge) {
    const pickedHead = (rawSegs.length >= 2 && INDEPENDENT_LANDMARK_RE.test(rawSegs[1]))
      ? rawSegs[1]
      : headStrictEdge;
    return { key: normGeo(pickedHead), name: pickedHead, raw };
  }

  let endIdx = 0;
  let refinedName = '';
  let passedTransit = false;
  for (let i = 1; i < rawSegs.length; i += 1) {
    const seg = rawSegs[i];
    const prevUpper = isUpperRegionName(rawSegs[endIdx]);
    const prevNaturalSubZone = isNaturalSubZoneSeg(rawSegs[endIdx]);
    if (prevUpper || prevNaturalSubZone) {
      const strictEdge = pickStrictSettlementEdge(seg);
      if (strictEdge) {
        refinedName = strictEdge;
        break;
      }
    }
    if (passedTransit) {
      if (isUpperRegionName(seg) || isStrictSettlementName(seg)) {
        endIdx = i;
        passedTransit = false;
        continue;
      }
      if (isTransitRouteSeg(seg)) {
        continue;
      }
      break;
    }
    if (isSubPlaceSeg(i)) {
      if ((prevUpper || prevNaturalSubZone) && isTransitRouteSeg(seg)) {
        passedTransit = true;
        continue;
      }
      break;
    }
    if (isTransitRouteSeg(seg)) {
      if (prevUpper || prevNaturalSubZone) {
        passedTransit = true;
        continue;
      }
      break;
    }
    if (!prevUpper && !prevNaturalSubZone && (SETTLEMENT_EDGE_TAIL_RE.test(seg) || SETTLEMENT_EMBEDDED_EDGE_RE.test(seg))) {
      break;
    }
    if (
      prevNaturalSubZone
      && !isStrictSettlementName(seg)
      && !STANDARD_SETTLEMENT_NAME_RE.test(seg)
      && !INDEPENDENT_LANDMARK_RE.test(seg)
      && !isUpperRegionName(seg)
    ) {
      break;
    }
    if (
      i >= 4
      && !MACRO_REGION_SUFFIX.test(rawSegs[i - 1])
      && !PROVINCE_REGION_SUFFIX.test(rawSegs[i - 1])
      && !INDEPENDENT_LANDMARK_RE.test(seg)
      && !(prevNaturalSubZone && (isStrictSettlementName(seg) || STANDARD_SETTLEMENT_NAME_RE.test(seg) || isUpperRegionName(seg)))
    ) {
      break;
    }
    endIdx = i;
  }
  const name = refinedName || rawSegs[endIdx];
  return { key: normGeo(name), name, raw };
}

/** 从地点字符串与地理图谱中解析出稳定的「区域级」标识（支持基于 places 引用的记忆化缓存）。 */
export function resolveRegionText(rawText, geoData = null) {
  const placesKey = typeof rawText === 'string' && geoData && typeof geoData === 'object' && Array.isArray(geoData.places)
    ? geoData.places
    : null;
  let cache = placesKey ? geoResolveMemo.get(placesKey) : null;
  if (placesKey && !cache) {
    cache = new Map();
    geoResolveMemo.set(placesKey, cache);
  }
  if (cache && cache.has(rawText)) return cache.get(rawText);
  const res = resolveRegionTextUncached(rawText, geoData);
  if (cache) {
    if (cache.size >= 512) cache.clear();
    cache.set(rawText, res);
  }
  return res;
}

/** 判定解析出的区域本身是否为野外冒险区域（三层优先级：文明据点优先否决 → 静态名单/图谱危级标签 → 泛化后缀兜底）。 */
export function isWildRegion(region, geoData = null) {
  if (!region || (!region.key && !region.name)) return false;
  const name = text(region.name).trim();
  const key = text(region.key).trim();
  const cleanName = name.replace(/\s+/g, '');
  const baseWildName = stripWildNameTail(cleanName);
  const places = Array.isArray(geoData && geoData.places) ? geoData.places : [];
  const place = places.length ? findPlaceByKeyOrName(places, key, name) : null;
  const labels = Array.isArray(place && place.labels) ? place.labels.map((l) => text(l).trim()) : [];
  const isExcludedWild = WILD_EXCLUDE_SETTLEMENT_RE.test(cleanName) || (!!baseWildName && WILD_EXCLUDE_SETTLEMENT_RE.test(baseWildName));
  const hitAdventureWild = matchesAdventureWildExact(cleanName) || (!!baseWildName && matchesAdventureWildExact(baseWildName));

  if (!isExcludedWild) {
    if (STANDARD_SETTLEMENT_NAME_RE.test(cleanName) || INDEPENDENT_LANDMARK_RE.test(cleanName)) return false;
    if (labels.some((l) => SETTLEMENT_LABEL_RE.test(l))) return false;
    const nameForPop = cleanName.replace(/地下?城/g, '');
    if (nameForPop && POPULATED_END_RE.test(nameForPop) && !hitAdventureWild) return false;
  }

  if (hitAdventureWild) return true;
  if (labels.some((l) => WILD_GEO_LABEL_RE.test(l))) return true;
  if (labels.includes('地块')) return false;
  return (!!cleanName && WILD_REGION_SUFFIX.test(cleanName)) || (!!baseWildName && WILD_REGION_SUFFIX.test(baseWildName));
}

/**
 * 判定当前地点是否属于不刷任务、不触发野外探索与旅途偶遇的「静默空间」：
 * 1) custom：用户手动标记的自定义静默空间；
 * 2) god_nation：命中玩家 /主角/登神长阶/神国/名称；
 * 3) special：官方世界书与命定核心专属空间、神国、异空间与次位面；
 * 4) non_geo：原版地理图谱 is_geographic === false 的非地理节点（且未挂在常规城镇下）；
 * 5) private：不含任何外层城镇或野外区域的纯私密室内地点（如单独写「卧室」「私室」「海滨咖啡馆」）。
 */
export function classifyQuietSpace(
  rawLoc,
  { region = null, geoData = null, godNationName = '', customZones = null } = {},
) {
  const raw = text(rawLoc).trim();
  if (!raw) return { quiet: false, reason: '', matched: '' };
  const resolved = region && (region.key || region.name) ? region : resolveRegionText(raw, geoData);
  const segs = splitLoc(raw);
  const list = segs.length ? segs : [raw];
  const normRaw = normalizeQuietKey(raw);
  const normRegionName = normalizeQuietKey(resolved && resolved.name);
  const normRegionKey = normalizeQuietKey(resolved && resolved.key);
  const normSegs = list.map(normalizeQuietKey).filter(Boolean);
  const baseSegs = list.map((s) => text(s).trim().replace(WILD_TAIL_PAREN_RE, '')).filter(Boolean);
  const normBaseSegs = baseSegs.map(normalizeQuietKey).filter(Boolean);

  if (Array.isArray(customZones) && customZones.length) {
    const customCandidates = new Set(
      [raw, resolved && resolved.name, resolved && resolved.key, ...list, ...baseSegs]
        .map((v) => normalizeQuietKey(normalizeQuietZoneEntry(v)))
        .filter(Boolean),
    );
    for (const z of customZones) {
      const cleanZ = normalizeQuietZoneEntry(z);
      const nz = normalizeQuietKey(cleanZ);
      if (!nz) continue;
      if (customCandidates.has(nz)) {
        return { quiet: true, reason: 'custom', matched: cleanZ };
      }
    }
  }

  const godName = text(godNationName).trim();
  const normGod = normalizeQuietKey(godName);
  if (normGod.length >= 2) {
    if (
      normRaw === normGod
      || normRegionName === normGod
      || normSegs.includes(normGod)
      || normBaseSegs.includes(normGod)
    ) {
      return { quiet: true, reason: 'god_nation', matched: godName };
    }
  }

  if (SPECIAL_QUIET_SPACE_RE.test(raw)) {
    const m = raw.match(SPECIAL_QUIET_SPACE_RE);
    return { quiet: true, reason: 'special', matched: m ? m[0] : raw };
  }
  for (const seg of list) {
    if (SPECIAL_QUIET_SPACE_RE.test(seg)) {
      const m = seg.match(SPECIAL_QUIET_SPACE_RE);
      return { quiet: true, reason: 'special', matched: m ? m[0] : seg };
    }
  }

  const places = Array.isArray(geoData && geoData.places) ? geoData.places : [];
  const hasGeoTownOrWild = () => {
    for (const seg of list) {
      const cleanSeg = seg.replace(/\s+/g, '');
      const baseSeg = stripWildNameTail(cleanSeg);
      if (matchesAdventureWildExact(cleanSeg) || (baseSeg && matchesAdventureWildExact(baseSeg))) return true;
      if (STANDARD_SETTLEMENT_NAME_RE.test(cleanSeg) || INDEPENDENT_LANDMARK_RE.test(cleanSeg)) return true;
      if (MACRO_REGION_SUFFIX.test(cleanSeg) || PROVINCE_REGION_SUFFIX.test(cleanSeg)) return true;
      if (places.length) {
        const hitPlace = findPlaceByKeyOrName(places, '', seg);
        if (hitPlace && hitPlace.is_geographic !== false) return true;
      }
      const segForPop = cleanSeg.replace(/地下?城/g, '');
      if (segForPop && (SETTLEMENT_NAME_SUFFIX.test(segForPop) || POPULATED_END_RE.test(segForPop))) return true;
      if (/(?:城区|港区|港口区|商业区|街区)$/.test(cleanSeg)) return true;
      if (WILD_REGION_SUFFIX.test(cleanSeg) || (baseSeg && WILD_REGION_SUFFIX.test(baseSeg))) return true;
    }
    return false;
  };

  if (places.length) {
    let matchedNonGeo = '';
    for (const p of places) {
      if (!p || p.is_geographic !== false) continue;
      const pn = normalizeQuietKey(p.name);
      const pk = normalizeQuietKey(p.id);
      if (
        (pn && (pn === normRaw || pn === normRegionName || pn === normRegionKey || normSegs.includes(pn)))
        || (pk && (pk === normRaw || pk === normRegionName || pk === normRegionKey || normSegs.includes(pk)))
      ) {
        matchedNonGeo = text(p.name).trim() || text(p.id).trim();
        break;
      }
    }
    if (matchedNonGeo && !hasGeoTownOrWild()) {
      return { quiet: true, reason: 'non_geo', matched: matchedNonGeo };
    }
  }

  const tailClean = list[list.length - 1].replace(/\s+/g, '');
  const fullClean = raw.replace(/\s+/g, '');
  if ((PURE_PRIVATE_SPACE_RE.test(fullClean) || (list.length === 1 && PURE_PRIVATE_SPACE_RE.test(tailClean))) && !hasGeoTownOrWild()) {
    return { quiet: true, reason: 'private', matched: tailClean || raw };
  }

  return { quiet: false, reason: '', matched: '' };
}

/** 判定当前地点是否为静默空间（布尔快捷包装）。 */
export function isQuietSpace(rawLoc, opts = {}) {
  return classifyQuietSpace(rawLoc, opts).quiet;
}

/** 判定当前地点是否处于信息隔绝环境（含城内下水道/密室/地窖与所有野外冒险区）。 */
export function isIsolatedLoc(rawLoc, region = null, geoData = null) {
  const raw = text(rawLoc).trim();
  const resolved = region && (region.key || region.name) ? region : resolveRegionText(raw, geoData);
  const segs = raw ? splitLoc(raw) : [];
  const list = segs.length ? segs : (raw ? [raw] : []);
  if (isWildRegion(resolved, geoData)) {
    const tail = list.length ? list[list.length - 1].replace(/\s+/g, '') : '';
    if (tail && WILD_INFO_HUB_SUBPLACE_RE.test(tail)) return false;
    if (list.length >= 2 && tail && !ISOLATED_LOC_RE.test(tail)) {
      const prev = list[list.length - 2].replace(/\s+/g, '');
      if (prev && WILD_INFO_HUB_SUBPLACE_RE.test(prev)) return false;
    }
    return true;
  }
  const places = Array.isArray(geoData && geoData.places) ? geoData.places : [];
  for (let i = list.length - 1; i >= 0; i -= 1) {
    const seg = list[i];
    const cleanSeg = seg.replace(/\s+/g, '');
    const baseSeg = stripWildNameTail(cleanSeg);
    if (matchesAdventureWildExact(cleanSeg) || (baseSeg && matchesAdventureWildExact(baseSeg))) return true;
    if (STANDARD_SETTLEMENT_NAME_RE.test(cleanSeg) || INDEPENDENT_LANDMARK_RE.test(cleanSeg)) return false;
    if (places.length && !WILD_EXCLUDE_SETTLEMENT_RE.test(cleanSeg)) {
      const segPlace = findPlaceByKeyOrName(places, '', seg);
      if (segPlace && Array.isArray(segPlace.labels) && segPlace.labels.some((l) => SETTLEMENT_LABEL_RE.test(text(l).trim()))) {
        return false;
      }
    }
    const segForPop = seg.replace(/地下?城/g, '');
    const hitIso = ISOLATED_LOC_RE.test(seg);
    const hitPop = !!segForPop && POPULATED_LOC_RE.test(segForPop);
    if (hitIso && !hitPop) return true;
    if (hitPop && !hitIso) return false;
    if (hitIso && hitPop) return !POPULATED_END_RE.test(segForPop);
  }
  return false;
}

/** 判断 childRegion 是否为 board（省级父区）下的直属下级聚落/地区。 */
export function isDirectProvinceChild(region, boardKeyRaw, boardNameRaw, geoData = null) {
  if (!region || (!region.key && !region.name)) return false;
  if (!boardKeyRaw && !boardNameRaw) return false;
  const parsedBoard = resolveRegionText(boardNameRaw || boardKeyRaw, geoData);
  const boardRef = {
    key: text(boardKeyRaw).trim() || parsedBoard.key,
    name: text(boardNameRaw).trim() || parsedBoard.name,
  };
  if (isWildRegion(region, geoData) !== isWildRegion(boardRef, geoData)) return false;
  const places = Array.isArray(geoData && geoData.places) ? geoData.places : [];
  if (places.length) {
    const rPlace = findPlaceByKeyOrName(places, region.key, region.name);
    const bPlace = findPlaceByKeyOrName(places, boardKeyRaw, boardNameRaw);
    if (rPlace && bPlace && rPlace.id !== bPlace.id) {
      if (!isProvincePlace(bPlace, boardNameRaw || bPlace.name)) return false;
      const idxObj = getPlacesIndex(places);
      const byId = idxObj ? idxObj.byId : Object.create(null);
      let cur = rPlace;
      const seen = new Set([rPlace.id]);
      for (let depth = 0; depth < 3 && cur && cur.parent; depth += 1) {
        if (cur.parent === bPlace.id) return true;
        if (seen.has(cur.parent)) break;
        seen.add(cur.parent);
        const parentPlace = byId[cur.parent];
        if (!parentPlace || !isTransitionalChildPlace(parentPlace)) break;
        cur = parentPlace;
      }
      return false;
    }
  }
  const provName = text(boardNameRaw || parsedBoard.name).trim();
  if (!provName || !PROVINCE_REGION_SUFFIX.test(provName)) return false;
  const provNorm = normGeo(provName);
  const childNorm = normGeo(region.name);
  if (!childNorm || childNorm === provNorm) return false;
  const rawSegs = splitLoc(region.raw || '');
  const segs = rawSegs.map(normGeo).filter(Boolean);
  for (let i = 0; i + 1 < segs.length; i += 1) {
    if (segs[i] !== provNorm) continue;
    for (let j = i + 1; j < segs.length; j += 1) {
      const segNorm = segs[j];
      const edgeNorms = extractSettlementEdgeCandidates(rawSegs[j]).map(normGeo);
      if (segNorm === childNorm || edgeNorms.includes(childNorm)) return true;
      if (!isTransitRouteSeg(rawSegs[j]) && !isNaturalSubZoneSeg(rawSegs[j])) break;
    }
  }
  return false;
}

/** 判断当前区域与目标区域名/键是否同一区域（兼容同省直属聚落延续）。 */
export function sameRegion(region, boardKeyRaw, boardNameRaw, geoData = null) {
  if (!region.key && !region.name) return true;
  if (!boardKeyRaw && !boardNameRaw) return true;
  const rk = normGeo(region.key);
  const rn = normGeo(region.name);
  const bk = normGeo(boardKeyRaw);
  const bn = normGeo(boardNameRaw);
  if ((rk && (bk === rk || bn === rk)) || (rn && (bk === rn || bn === rn))) return true;
  const parsedBoard = resolveRegionText(boardNameRaw || boardKeyRaw, geoData);
  const pbk = normGeo(parsedBoard.key);
  const pbn = normGeo(parsedBoard.name);
  if ((rk && pbk && pbk === rk) || (rn && pbn && pbn === rn)) return true;
  const boardRef = {
    key: text(boardKeyRaw).trim() || parsedBoard.key,
    name: text(boardNameRaw).trim() || parsedBoard.name,
  };
  if (isWildRegion(region, geoData) !== isWildRegion(boardRef, geoData)) return false;
  const places = Array.isArray(geoData && geoData.places) ? geoData.places : [];
  if (rn && (hasBoundedRegionSuffix(bn, rn, region, places) || hasBoundedRegionSuffix(bk, rn, region, places))) return true;
  if (isDirectProvinceChild(region, boardKeyRaw, boardNameRaw, geoData)) return true;
  if (parsedBoard.name && isDirectProvinceChild({ ...parsedBoard, raw: text(boardNameRaw || boardKeyRaw) }, region.key, region.name, geoData)) {
    return true;
  }
  return false;
}
