import { QUEST_WILD_SEEDS } from '../../shared/skeletonPrompts.js';
import {
  test,
  assert,
  fs,
  path,
  vm,
  __dirname,
  readPanelSources,
  ejs,
  ejsSource,
  renderEjs,
  SCRIPT_VERSION,
  WORLDBOOK_VERSION,
  questBoardState,
  readState,
  resolveRegionText,
  isWildRegion,
  isIsolatedLoc,
  sameRegion,
  isDirectProvinceChild,
  requestQuestRescan,
  cancelQuestRescan,
  hasPendingMaintenance,
  maintainQuestBoard,
  needsProvinceRegionRefine,
  hasNewerScriptVersion,
  checkWorldbookCompatibility,
  detectScriptMetaConflict,
  summarizeWorldbookReleaseCompatibility,
  evaluateSettingsUpdateNotice,
  worldbookCompatibilityBadge,
  readGeoData,
  buildWorldbookJson,
  readRuntimeSources,
  readPanelCss,
} from '../helpers/env.mjs';
import * as sharedGeo from '../../shared/geo.js';
import * as sharedQuietZones from '../../shared/quietZones.js';

test('地名分层解析、复合聚落隔绝判定、JSON Patch 转义、0 收益措辞与移动端/FAB 前端修复契约', () => {
  const dual = buildWorldbookJson(ejsSource, WORLDBOOK_VERSION);
  const updateSrc = dual.entries['1'].content;
  const chat2 = [{ is_user: true, mes: '继续' }, { is_user: false, mes: '周围一片安静' }];

  // 1) state.js resolveRegionText & 世界书 _subPlaceRe 保持一致：地下城/下水道/地牢归属所属城镇，2 段大陆/帝国保留独立子区
  assert.equal(resolveRegionText('阿斯塔利亚大陆-雾晶港-学院下水道-古代地牢').name, '雾晶港');
  assert.equal(resolveRegionText('铁炉堡-旧城区-地牢').name, '铁炉堡');
  assert.equal(resolveRegionText('艾尔登大陆-黑石地下城').name, '黑石地下城');
  assert.equal(resolveRegionText('霜语城-港口').name, '港口');
  assert.equal(resolveRegionText('雾晶港', { places: [{ id: 'p1', name: '雾晶港', is_geographic: true, importance: 'not_a_number', keywords: ['雾晶港'] }] }).name, '雾晶港');
  const silverGeo = {
    places: [
      { id: 'cont', name: '阿斯塔利亚大陆东南', is_geographic: true, parent: '' },
      { id: 'kingdom', name: '索伦蒂斯王国', is_geographic: true, parent: 'cont' },
      { id: 'bay', name: '银月湾核心区', is_geographic: true, parent: 'kingdom' },
      { id: 'silver_sail', name: '银帆城', is_geographic: true, parent: 'bay', keywords: ['银帆城'] },
      { id: 'monastery', name: '白石修道院', is_geographic: true, parent: 'silver_sail', keywords: ['白石', '修道院'] },
      { id: 'gold_market', name: '金狮集市', is_geographic: true, parent: 'silver_sail', keywords: ['金狮'] },
    ],
  };
  const silverLoc = '阿斯塔利亚大陆东南-索伦蒂斯王国-银月湾核心区-银帆城-金狮集市外围-白石高架街';
  assert.equal(resolveRegionText(silverLoc, silverGeo).name, '银帆城');
  assert.equal(resolveRegionText('索伦蒂斯王国-银月湾核心区', silverGeo).name, '银月湾核心区');
  assert.equal(resolveRegionText('索伦蒂斯王国-银月湾核心区').name, '银月湾核心区');
  assert.equal(resolveRegionText('银帆城-金狮集市外围').name, '银帆城');
  const silverStay = renderEjs(
    {
      世界: { 地点: silverLoc, 时间: '复兴纪元488年-3月-15日' },
      事件: { 任务情报板: { 区域键: 'silver_sail', 区域: '银帆城', 列表: [{ id: 'q1', 类别: '支线任务', 等级: 'D', 标题: '城内巡逻', 预期收益: ['金币 ×10'] }] } },
    },
    { chat: chat2, lastUserMessageId: 1, geoData: silverGeo, source: updateSrc },
  );
  assert.doesNotMatch(silverStay, /跨区域迁移|白石修道院/, '白石高架街不得因 keywords 短词子串或子场所误判成白石修道院');

  // 校验 shared/geo.js 为地理规则唯一真源，且 state.js 与 worldbook/10-utils-region.js 均未再保留重复副本
  const stateSrcForRe = fs.readFileSync(path.join(__dirname, 'src/state.js'), 'utf8');
  const wb10Src = fs.readFileSync(path.join(__dirname, 'worldbook/10-utils-region.js'), 'utf8');
  const geoReNames = [
    ['SUB_PLACE_SUFFIX', '_subPlaceRe'],
    ['INDEPENDENT_LANDMARK_RE', '_independentLandmarkRe'],
    ['INDEPENDENT_LANDMARK_LABEL_RE', '_independentLandmarkLabelRe'],
    ['MACRO_REGION_SUFFIX', '_macroRegionRe'],
    ['PROVINCE_REGION_SUFFIX', '_provinceRegionRe'],
    ['SETTLEMENT_NAME_SUFFIX', '_settlementNameRe'],
    ['WILD_REGION_SUFFIX', '_wildRegionRe'],
    ['SETTLEMENT_LABEL_RE', '_settlementLabelRe'],
    ['PROVINCE_LABEL_RE', '_provinceLabelRe'],
    ['WILD_GEO_LABEL_RE', '_wildGeoLabelRe'],
    ['WILD_EXCLUDE_SETTLEMENT_RE', '_wildExcludeSettlementRe'],
    ['DOT_COMPOUND_PLACE_RE', '_dotCompoundPlaceRe'],
    ['ADVENTURE_WILD_REGION_RE', '_adventureWildRegionRe'],
    ['STANDARD_SETTLEMENT_NAME_RE', '_standardSettlementNameRe'],
    ['POPULATED_LOC_RE', '_populatedLocRe'],
    ['POPULATED_END_RE', '_populatedEndRe'],
    ['WILD_INFO_HUB_SUBPLACE_RE', '_wildInfoHubSubPlaceRe'],
    ['ISOLATED_LOC_RE', '_isolatedLocRe'],
  ];
  for (const [stName, ejsName] of geoReNames) {
    assert.ok(sharedGeo[stName] instanceof RegExp, `shared/geo.js 应导出正则 ${stName}`);
    assert.ok(!new RegExp(`(?:const|let|var)\\s+${stName}\\s*=`).test(stateSrcForRe), `src/state.js 不应保留重复正则 ${stName}`);
    assert.ok(!new RegExp(`(?:const|let|var)\\s+${ejsName}\\s*=\\s*\\/`).test(wb10Src), `worldbook/10-utils-region.js 不应保留重复正则 ${ejsName}`);
  }
  assert.ok(/const\s+_qa\s*=/.test(ejsSource), '拼装后世界书应包含 shared 编译注入的块级 const _qa');

  for (const [loc, expectRegion] of [
    ['阿斯塔利亚大陆-雾晶港-学院下水道-古代地牢', '雾晶港'],
    ['铁炉堡-旧城区-地牢', '铁炉堡'],
    ['艾尔登大陆-黑石地下城', '黑石地下城'],
    ['艾尔登大陆-黑石矿洞', '黑石矿洞'],
    ['霜语城-港口', '港口'],
    ['风车镇·北坡一号谷仓', '风车镇'],
    ['风车镇·酒馆与镇长宅', '风车镇'],
    ['风车镇·南巷黑帆货栈', '风车镇'],
    ['风车镇·北坡麦田', '风车镇'],
    ['风车镇·北坡', '风车镇'],
    ['风车镇·冒险者公会', '风车镇'],
    ['风车镇·冒险者公会分部', '风车镇'],
    ['风车镇·老水车磨坊', '风车镇'],
    ['风车镇·市政厅', '风车镇'],
    ['风车镇-草药小院', '风车镇'],
    ['风车镇-南郊药田', '风车镇'],
    ['风车镇-广场钟楼下', '风车镇'],
    ['风车镇-圣光学院-宿舍', '风车镇'],
    ['风车镇-城南修道院-礼拜堂', '风车镇'],
    ['风车镇-北城教堂', '风车镇'],
    ['风车镇-林荫-石桥', '风车镇'],
    ['风车镇-护城河-渡口', '风车镇'],
    ['风车镇-魔法大学-屋顶', '风车镇'],
    ['风车镇-白石修道院', '白石修道院'],
    ['赛瑞利亚-苍籁剧场', '苍籁剧场'],
    ['艾尔登大陆-凛冬大学', '凛冬大学'],
    ['阿斯塔利亚大陆中东部-奥古斯提姆帝国-艾瑟尼亚省-艾瑟嘉德-商业区-金狮商会分部仓库外侧', '艾瑟嘉德'],
    ['艾瑟尼亚省-艾瑟嘉德-商业区-金狮商会分部仓库外侧', '艾瑟嘉德'],
    ['艾瑟嘉德-商业区-神秘未收录角落', '艾瑟嘉德'],
    ['暮林城-西门', '暮林城'],
    ['某世界-阿斯塔利亚大陆-奥古斯提姆帝国-红丘省-风车镇-南门外', '风车镇'],
    ['风车镇·东郊驿站', '风车镇'],
    ['黑帆货栈', '黑帆货栈'],
  ]) {
    assert.equal(resolveRegionText(loc).name, expectRegion, `resolveRegionText(${loc}) 应解析为 ${expectRegion}`);
    const upInit = renderEjs(
      { 世界: { 地点: loc, 时间: '6月-12日' }, 事件: {} },
      { chat: chat2, lastUserMessageId: 1, source: updateSrc },
    );
    assert.match(upInit, new RegExp(`本轮指令（${expectRegion}｜`));
    const upStay = renderEjs(
      {
        世界: { 地点: loc, 时间: '6月-12日' },
        事件: { 任务情报板: { 区域键: expectRegion, 区域: expectRegion, 列表: [{ id: 'q1', 类别: '支线任务', 等级: 'D', 标题: '驻留测试', 预期收益: ['金币 ×10'] }] } },
      },
      { chat: chat2, lastUserMessageId: 1, source: updateSrc },
    );
    assert.doesNotMatch(upStay, /跨区域迁移|切换区域键/, `${loc} 不得被误判离开 ${expectRegion}`);
  }

  // geoData 显式注册自定义独立学院（带 labels: ['学院']）应优先保持独立；未在 geoData 注册的城内学院留在所属城镇
  const customAcademyGeo = {
    places: [
      { id: 'capital', name: '圣辉王都', labels: ['王都'], is_geographic: true, parent: '' },
      { id: 'royal_academy', name: '皇家魔法学院', labels: ['学院'], is_geographic: true, parent: 'capital' },
    ],
  };
  assert.equal(resolveRegionText('圣辉王都-皇家魔法学院', customAcademyGeo).name, '皇家魔法学院');
  assert.equal(resolveRegionText('圣辉王都-街头圣光学院', customAcademyGeo).name, '圣辉王都');

  // 左→右逐步下钻验证：同表存在同名/短关键词（如遥远“金狮镇”）、子区复合标签（城市商业区）及中间宏区过渡时，双端均精确停在艾瑟嘉德不丢失 id
  const treeWalkGeo = {
    places: [
      { id: 'augustium_empire', name: '奥古斯提姆帝国', labels: ['帝国'], is_geographic: true, parent: '' },
      { id: 'aesnia_province', name: '艾瑟尼亚省', labels: ['行省'], is_geographic: true, parent: 'augustium_empire' },
      { id: 'aesgard', name: '艾瑟嘉德', labels: ['城市'], is_geographic: true, parent: 'aesnia_province' },
      { id: 'aesgard_biz', name: '商业区', labels: ['城市商业区'], is_geographic: true, parent: 'aesgard' },
      { id: 'far_lion_town', name: '金狮镇', labels: ['城镇'], is_geographic: true, parent: 'augustium_empire', keywords: ['金狮'] },
      { id: 'short_east', name: '东', labels: ['城镇'], is_geographic: true, parent: '' },
      { id: 'redhill_province', name: '红丘省', labels: ['行省'], is_geographic: true, parent: 'augustium_empire' },
      { id: 'silver_coast', name: '银湾海岸', labels: ['港口'], is_geographic: true, parent: '' },
    ],
  };
  const screenshotLoc = '阿斯塔利亚大陆中东部-奥古斯提姆帝国-艾瑟尼亚省-艾瑟嘉德-商业区-金狮商会分部仓库外侧';
  assert.equal(resolveRegionText(screenshotLoc, treeWalkGeo).name, '艾瑟嘉德');
  assert.equal(resolveRegionText('阿斯塔利亚大陆金狮东岸-奥古斯提姆帝国-艾瑟尼亚省-艾瑟嘉德-商业区', treeWalkGeo).name, '艾瑟嘉德');
  assert.equal(resolveRegionText('奥古斯提姆帝国-东境山林区-艾瑟尼亚省-艾瑟嘉德', treeWalkGeo).key, 'aesgard');
  assert.equal(resolveRegionText('红丘省-东境山林区-枯木林中', treeWalkGeo).name, '红丘省');
  assert.equal(resolveRegionText('奥古斯提姆帝国-艾瑟尼亚省-星月镇-商业区-仓库', treeWalkGeo).name, '星月镇');
  assert.equal(resolveRegionText('银湾海岸-星月镇', treeWalkGeo).name, '银湾海岸', 'labels 为港口的聚落不得因名称含海岸而回退成未收录镇');

  const fourDummy = [
    { id: 'q1', 类别: '剧情任务', 等级: 'C', 标题: '仓库巡检', 预期收益: ['金币 ×10'] },
    { id: 'q2', 类别: '本地主线', 等级: 'D', 标题: '街道巡防', 预期收益: ['金币 ×10'] },
    { id: 'q3', 类别: '支线任务', 等级: 'D', 标题: '清点货箱', 预期收益: ['金币 ×10'] },
    { id: 'q4', 类别: '支线任务', 等级: 'D', 标题: '整理账簿', 预期收益: ['金币 ×10'] },
  ];
  const treeStay = renderEjs(
    {
      世界: { 地点: screenshotLoc, 时间: '复兴纪元488年-3月-15日-周一-12:30' },
      事件: { 任务情报板: { 区域键: 'aesgard', 区域: '艾瑟嘉德', 列表: fourDummy } },
    },
    { chat: chat2, lastUserMessageId: 1, geoData: treeWalkGeo, source: updateSrc },
  );
  assert.match(treeStay, /本轮指令（艾瑟嘉德｜.*同区域常规停留/);
  assert.doesNotMatch(treeStay, /跨区域迁移|金狮镇|金狮商会分部仓库外侧|商业区/);

  // 世界书端对照验证：银湾海岸（港口标签）不误跳星月镇；未收录星月镇正常落定
  const coastEjs = renderEjs(
    {
      世界: { 地点: '银湾海岸-星月镇', 时间: '复兴纪元488年-3月-15日' },
      事件: { 任务情报板: { 区域键: 'silver_coast', 区域: '银湾海岸', 列表: fourDummy } },
    },
    { chat: chat2, lastUserMessageId: 1, geoData: treeWalkGeo, source: updateSrc },
  );
  assert.match(coastEjs, /本轮指令（银湾海岸｜.*同区域常规停留/);
  assert.doesNotMatch(coastEjs, /跨区域迁移|星月镇/);

  const starEjs = renderEjs(
    { 世界: { 地点: '奥古斯提姆帝国-艾瑟尼亚省-星月镇-商业区-仓库', 时间: '复兴纪元488年-3月-15日' }, 事件: {} },
    { chat: chat2, lastUserMessageId: 1, geoData: treeWalkGeo, source: updateSrc },
  );
  assert.match(starEjs, /本轮指令（星月镇｜/);

  // 2) _isIsolatedLoc 复合聚落与地下封闭空间判定
  const makeIsoStat = (loc) => ({
    世界: { 地点: loc, 时间: '复兴纪元488年-6月-12日' },
    任务列表: { 秘银争锋: { 状态: '进行中', 进展: '[6月-10日] 进行中' } },
    事件: {
      任务情报板: {
        区域键: '白港镇',
        区域: '白港镇',
        更新日: '复兴纪元488年-6月-11日',
        曾接取: ['q_iso'],
        列表: [{ id: 'q_iso', 类别: '本地主线', 等级: 'C', 标题: '秘银争锋', 真相: '【多方竞速】公开抢单', 预期收益: ['稀有器 ×1', '金币 ×200'] }],
      },
    },
  });
  for (const pubLoc of ['白港镇-北郊-森林村', '荒野商队驿站', '雪原镇', '孤岛港']) {
    const up = renderEjs(makeIsoStat(pubLoc), { chat: chat2, lastUserMessageId: 1, source: updateSrc });
    assert.match(up, /当前环境参考：常规区域/, `${pubLoc} 应判定为常规可流通聚落`);
    assert.match(up, /｜本步失效（/, `${pubLoc} 应生成公开本步失效提示`);
    assert.doesNotMatch(up, /当前环境参考：疑似与外界隔绝的区域/, `${pubLoc} 不得落入隔绝分支`);
  }
  for (const isoLoc of ['雾晶港-地下水渠', '王都-暗牢', '铁炉堡-旧城区-地牢']) {
    const up = renderEjs(makeIsoStat(isoLoc), { chat: chat2, lastUserMessageId: 1, source: updateSrc });
    assert.match(up, /当前环境参考：疑似与外界隔绝的区域/, `${isoLoc} 应判定为与外界隔绝区域`);
    assert.match(up, /｜隔绝暂存Patch：/, `${isoLoc} 应提供隔绝暂存Patch`);
  }

  // 3) 含 " / \ 与前后空白 rawKey 的 JSON Patch 可合法 JSON.parse，且 0 有效收益剧情演进不出 失效Patch 误导
  const escStat = {
    世界: { 地点: '雾晶港-广场', 时间: '复兴纪元488年-6月-20日' },
    任务列表: { '零收益线': { 状态: '进行中', 进展: '[6月-10日] 久未推进。' } },
    事件: {
      任务情报板: {
        区域键: '雾晶港',
        区域: '雾晶港',
        更新日: '复兴纪元488年-6月-20日',
        曾接取: ['零收益线'],
        列表: {
          ' key/with"quote\\and_space ': {
            id: 'q"slash/id\\1',
            类别: '剧情任务',
            等级: 'B',
            标题: '零收益线',
            真相: '【已兑现零剩】仅剧情推进',
            预期收益: [],
          },
          q_fill1: { id: 'q_fill1', 类别: '本地主线', 等级: 'C', 标题: '填充主线A', 预期收益: ['金币 ×50'] },
          q_fill2: { id: 'q_fill2', 类别: '支线任务', 等级: 'D', 标题: '填充支线B', 预期收益: ['金币 ×10'] },
          q_fill3: { id: 'q_fill3', 类别: '支线任务', 等级: 'D', 标题: '填充支线C', 预期收益: ['金币 ×10'] },
        },
      },
    },
  };
  const escUpd = renderEjs(escStat, { chat: chat2, lastUserMessageId: 1, source: updateSrc });
  assert.match(escUpd, /本轮指令.*推进/, '应准确命中 advance 剧情演进模式');
  assert.doesNotMatch(escUpd, /预抽定的 `本步失效`|｜本步失效|｜失效Patch：/, '0 有效收益剧情演进不应输出预抽定本步失效或失效Patch 要求');
  const removePatchMatch = escUpd.match(/完结移出：(\{[^\n]+\})/);
  assert.ok(removePatchMatch, '应包含带转义 rawKey 的 完结移出 JSON Patch');
  assert.doesNotThrow(() => {
    const parsed = JSON.parse(removePatchMatch[1]);
    assert.equal(parsed.op, 'remove');
    assert.equal(parsed.path, '/事件/任务情报板/列表/ key~1with"quote\\and_space ');
  });

  // 4) 前端修复源码契约（移动端顶栏 2 行隐藏副标、FAB 挂载前定位禁用首帧滑入、panel/runtime 回执重试与切聊天代次护栏）
  const panelCss = readPanelCss();
  const fabJs = fs.readFileSync(path.join(__dirname, 'src/fab.js'), 'utf8');
  const panelJs = readPanelSources();
  const runtimeJs = readRuntimeSources();
  assert.match(panelCss, /\.qh-top-sub,\s*\n\s*\.qh-top-close-text\s*\{\s*display:\s*none;/);
  assert.match(fabJs, /btn\.style\.transition\s*=\s*'none'[\s\S]*?placeFromSaved\(\)[\s\S]*?doc\.body\.append\(btn\)/);
  assert.match(panelJs, /chatEpoch/);
  assert.match(panelJs, /receiptMarkGen/);
  assert.match(panelJs, /tailMesDigest/);
  assert.match(runtimeJs, /forceResetReceiptAttempt:\s*true/);

  // 5) 跨修饰词前缀的任务日记核心词匹配与隔绝环境 竞速暂存 防泄密（隔绝留白）
  const sequelCoreStat = {
    世界: { 地点: '艾尔登大陆-黑石地下城', 时间: '复兴纪元488年-6月-11日' },
    任务列表: {
      '圣银匣·暗账追查': { 状态: '进行中', 进展: '[6月-11日] 已追至地城门口。' },
      '秘银争锋': { 状态: '进行中', 进展: '[6月-10日] 进行中。' },
    },
    事件: {
      任务情报板: {
        区域键: '黑石地下城',
        区域: '黑石地下城',
        更新日: '复兴纪元488年-6月-11日',
        竞速暂存: { q_race: { 标题: '秘银争锋', 最近演化日: '复兴纪元488年-6月-11日', 待失效: [1], 待揭晓风声: ['昨夜北门有人急租快船'] } },
        任务日记: [
          { id: 'd_orig', 任务id: 'q_silver_old', 标题: '失窃的圣银匣', 日期: '6月-10日', 正文: '先前的案情' },
          { id: 'd_gen', 任务id: 'q_gen_old', 标题: '港口调查事件', 日期: '6月-10日', 正文: '港口的事' },
        ],
        列表: [
          { id: 'q_s2', 类别: '本地主线', 等级: 'B', 标题: '【假象余震二段】圣银匣·暗账追查', 预期收益: ['金币 ×100'] },
          { id: 'q_race', 类别: '本地主线', 等级: 'C', 标题: '秘银争锋', 真相: '【多方竞速】公开抢单', 预期收益: ['金币 ×100'] },
          { id: 'q_nohit', 类别: '支线任务', 等级: 'D', 标题: '商队调查事件', 预期收益: ['金币 ×20'] },
        ],
      },
    },
  };
  const stCore = readState(sequelCoreStat);
  assert.equal(stCore.questBoard.items[0].diaryIndex, 0, '圣银匣·暗账追查 应通过核心词 圣银匣 命中 失窃的圣银匣 日记');
  assert.equal(stCore.questBoard.items[2].diaryIndex, -1, '纯通用词缀 调查事件 不得与 港口调查事件 误撞');
  const coreUpd = renderEjs(sequelCoreStat, { chat: chat2, lastUserMessageId: 1, source: updateSrc });
  assert.match(coreUpd, /"op":"insert","path":"\/事件\/任务情报板\/任务日记\/0\/续篇"/);
  const plotSrc = dual.entries['0'].content;
  const isoPlot = renderEjs(sequelCoreStat, { chat: chat2, lastUserMessageId: 1, source: plotSrc });
  assert.equal((isoPlot.match(/\*\*[^*]+\*\*/g) || []).length, 0);
  assert.match(isoPlot, /隔绝留白:/, '存在 竞速暂存 且处于隔绝地城时 plot 应注入 隔绝留白 防透出变量内风声');
  assert.doesNotMatch(isoPlot, /昨夜北门有人急租快船/, '隔绝地城内 plot 不应回显 待揭晓风声 原文');
  assert.doesNotMatch(isoPlot, /井口传闻|暂存中暂存/, '隔绝留白语体应保持中性标准书面语');
  const isoAll = renderEjs(sequelCoreStat, { chat: chat2, lastUserMessageId: 1 });
  assert.match(isoAll, /  隔绝留白:/, '单条目 all 模式在隔绝地城且存在 竞速暂存（即使本轮未到竞速演化）也应注入 隔绝留白');
  assert.doesNotMatch(isoAll, /井口传闻|暂存中暂存/);
});

test('红丘省↔风车镇直属省镇同区延续细化 + 纯任务列表（剧情同步）移除自动补全回执', () => {
  const redhillGeo = {
    places: [
      { id: 'augustium_empire', name: '奥古斯提姆帝国', is_geographic: true, parent: '' },
      { id: 'redhill_province', name: '红丘省', labels: ['行省'], is_geographic: true, parent: 'augustium_empire' },
      { id: 'windmill_town', name: '风车镇', labels: ['城镇'], is_geographic: true, parent: 'redhill_province' },
      { id: 'evening_forest_city', name: '暮林城', labels: ['城镇'], is_geographic: true, parent: 'redhill_province' },
      { id: 'aesnia_province', name: '艾瑟尼亚省', labels: ['行省'], is_geographic: true, parent: 'augustium_empire' },
      { id: 'whitestone_town', name: '白石镇', labels: ['城镇'], is_geographic: true, parent: 'aesnia_province' },
      { id: 'whitestone_abbey', name: '白石修道院', labels: ['修道院'], is_geographic: true, parent: 'whitestone_town' },
      { id: 'nosgard', name: '诺斯加德联盟', labels: ['联盟'], is_geographic: true, parent: '' },
      { id: 'cloudrest_basin', name: '云息盆地', labels: ['地块'], is_geographic: true, parent: 'nosgard' },
      { id: 'white_sun_city', name: '白曜城', labels: ['城镇'], is_geographic: true, parent: 'cloudrest_basin' },
      { id: 'solentis', name: '索伦蒂斯王国', labels: ['王国'], is_geographic: true, parent: '' },
      { id: 'serelia', name: '赛瑞利亚', labels: ['自治区'], is_geographic: true, parent: 'solentis' },
      { id: 'celestial_theater', name: '苍籁剧场', labels: ['剧场'], is_geographic: true, parent: 'serelia' },
    ],
  };
  const locWindmill = '阿斯塔利亚大陆中东部-奥古斯提姆帝国-红丘省-风车镇-东区南侧-风车镇冒险者公会分部大厅';
  const locProvinceWild = '阿斯塔利亚大陆中东部-奥古斯提姆帝国-红丘省-南缘麦田橡木林缘';
  const locEveningForest = '阿斯塔利亚大陆中东部-奥古斯提姆帝国-红丘省-暮林城-西门';

  const rWindmill = resolveRegionText(locWindmill, redhillGeo);
  const rProvince = resolveRegionText(locProvinceWild, redhillGeo);
  const rEvening = resolveRegionText(locEveningForest, redhillGeo);
  assert.equal(rWindmill.name, '风车镇');
  assert.equal(rProvince.name, '红丘省');

  // 1) 板上为父省红丘省，进入直属下级风车镇：判定同区延续（不提示旧情报、不洗板），无 geoData 也兼容
  assert.equal(isDirectProvinceChild(rWindmill, 'redhill_province', '红丘省', redhillGeo), true);
  assert.equal(sameRegion(rWindmill, 'redhill_province', '红丘省', redhillGeo), true);
  assert.equal(sameRegion(resolveRegionText(locWindmill), '红丘省', '红丘省'), true);
  // 外国地块/自治区大区普适性：云息盆地↔白曜城、赛瑞利亚(自治区)↔苍籁剧场均同区延续，但城镇↔下级地标(白石镇↔白石修道院)仍保持换区
  assert.equal(sameRegion(resolveRegionText('诺斯加德联盟-云息盆地-白曜城', redhillGeo), 'cloudrest_basin', '云息盆地', redhillGeo), true);
  assert.equal(sameRegion(resolveRegionText('诺斯加德联盟-云息盆地-白曜城'), '云息盆地', '云息盆地'), true);
  assert.equal(sameRegion(resolveRegionText('索伦蒂斯王国-赛瑞利亚-苍籁剧场', redhillGeo), 'serelia', '赛瑞利亚', redhillGeo), true);
  assert.equal(sameRegion(resolveRegionText('奥古斯提姆帝国-艾瑟尼亚省-白石镇-白石修道院', redhillGeo), 'whitestone_town', '白石镇', redhillGeo), false);
  // 出镇到红丘省野外：不误判跨区；前往同省另一城市暮林城：正常换区
  assert.equal(sameRegion(rProvince, 'windmill_town', '风车镇', redhillGeo), true);
  assert.equal(sameRegion(rEvening, 'windmill_town', '风车镇', redhillGeo), false);

  const provinceBoardStat = {
    世界: { 地点: locWindmill, 时间: '复兴纪元488年-09月-02日-星期二-12:15' },
    事件: {
      任务情报板: {
        区域键: 'redhill_province',
        区域: '红丘省',
        更新日: '复兴纪元488年-9月-2日',
        余波: { 红丘省: ['[绿]【秋酿时节】风车镇麦酒销路旺盛'] },
        列表: [{ id: 'q1', 类别: '支线任务', 等级: 'C', 标题: '清剿南缘袭羊魔狼群', 预期收益: ['金币 ×100'] }],
      },
    },
  };
  const qbView = readState(provinceBoardStat, { geoData: redhillGeo }).questBoard;
  assert.equal(qbView.regionChanged, false);
  assert.equal(qbView.aftermath.local.length, 1);

  // 世界书侧也不触发 relocate 洗板，且日记规则明确含变形/宠物同行第一人称
  const chat2 = [{ is_user: false, mes: '前文' }, { is_user: true, mes: '入镇交接' }];
  const dual = buildWorldbookJson(ejsSource, WORLDBOOK_VERSION);
  const updOut = renderEjs(provinceBoardStat, { chat: chat2, lastUserMessageId: 1, geoData: redhillGeo, source: dual.entries['1'].content });
  assert.doesNotMatch(updOut, /已跨区域迁入|旧情报/);

  // 后台静默把粗粒度省名细化为具体下级镇（保留全部任务），此后前往暮林城可准确识别换区
  assert.equal(hasPendingMaintenance(provinceBoardStat, { geoData: redhillGeo }), true);
  const refined = maintainQuestBoard(provinceBoardStat, { geoData: redhillGeo });
  assert.equal(refined.stat.事件.任务情报板.区域, '风车镇');
  assert.equal(refined.stat.事件.任务情报板.区域键, 'windmill_town');
  assert.equal(refined.stat.事件.任务情报板.列表.length, 1);
  assert.equal(hasPendingMaintenance(refined.stat, { geoData: redhillGeo }), false);

  // 1b) 行省经道路/方位过渡段进入下级城镇外围（如「红丘省-东北大道-暮林城外围-橡木伐木场路段」）应下钻识别到具体城镇，且不误伤沿途设施/伐木场/已有城镇子路
  const edgeGeo = {
    places: [
      ...redhillGeo.places,
      { id: 'veridis_province', name: '维里迪斯省', labels: ['行省'], is_geographic: true, parent: 'augustium_empire' },
      { id: 'gold_valley_city', name: '金谷城', labels: ['城邦'], is_geographic: true, parent: 'veridis_province' },
      { id: 'aesgard', name: '艾瑟嘉德', labels: ['城市'], is_geographic: true, parent: 'aesnia_province', keywords: ['辉光之城'] },
      { id: 'endless_tree_sea', name: '无尽树海', labels: ['超巨型雨林', '冒险区域'], is_geographic: true, parent: '' },
      { id: 'black_marsh_town', name: '黑沼镇', labels: ['城镇'], is_geographic: true, parent: 'endless_tree_sea' },
      { id: 'civ_outpost', name: '文明哨站', labels: ['哨站'], is_geographic: true, parent: 'endless_tree_sea' },
      { id: 'ever_thunder', name: '永寂雷林', labels: ['冒险区域'], is_geographic: true, parent: 'endless_tree_sea' },
      { id: 'sahra_fed', name: '萨赫拉联邦', labels: ['联邦'], is_geographic: true, parent: '' },
      { id: 'red_gold_desert', name: '赤金沙海', labels: ['冒险区域', '沙漠'], is_geographic: true, parent: 'sahra_fed' },
      { id: 'azhar', name: '阿兹哈尔', labels: ['城邦'], is_geographic: true, parent: 'red_gold_desert' },
    ],
  };
  const locDuskOutskirts = '阿斯塔利亚大陆中东部-奥古斯提姆帝国-红丘省-东北大道-暮林城外围-橡木伐木场路段';
  const rDuskWithGeo = resolveRegionText(locDuskOutskirts, edgeGeo);
  assert.equal(rDuskWithGeo.key, 'evening_forest_city');
  assert.equal(rDuskWithGeo.name, '暮林城');
  assert.equal(resolveRegionText(locDuskOutskirts).name, '暮林城');
  for (const [variantLoc, expectKey, expectName] of [
    ['阿斯塔利亚大陆中东部-奥古斯提姆帝国-红丘省-暮林城外围-橡木伐木场路段', 'evening_forest_city', '暮林城'],
    ['阿斯塔利亚大陆中东部-奥古斯提姆帝国-红丘省-东北部-暮林城郊外', 'evening_forest_city', '暮林城'],
    ['阿斯塔利亚大陆中东部-奥古斯提姆帝国-红丘省-东北大道-暮林城-西门', 'evening_forest_city', '暮林城'],
    ['阿斯塔利亚大陆中东部-暮林城外围-橡木伐木场路段', 'evening_forest_city', '暮林城'],
    ['暮林城外围-橡木伐木场路段', 'evening_forest_city', '暮林城'],
    ['奥古斯提姆帝国-红丘省-东北大道-松林镇外围-伐木场', '松林镇', '松林镇'],
    ['奥古斯提姆帝国-红丘省-松林镇郊外-伐木场', '松林镇', '松林镇'],
    ['奥古斯提姆帝国-维里迪斯省-东北大道-金谷城门外-麦田', 'gold_valley_city', '金谷城'],
    ['奥古斯提姆帝国-维里迪斯省-金谷城外-橡木伐木场', 'gold_valley_city', '金谷城'],
    ['金谷城门外-麦田', 'gold_valley_city', '金谷城'],
    ['奥古斯提姆帝国-红丘省-风车镇门外-橡木伐木场', 'windmill_town', '风车镇'],
    ['奥古斯提姆帝国-红丘省-东北大道-风车镇外-橡木伐木场', 'windmill_town', '风车镇'],
    ['奥古斯提姆帝国-红丘省-风车镇口-集市', 'windmill_town', '风车镇'],
    ['风车镇东门外-橡木伐木场', 'windmill_town', '风车镇'],
    ['奥古斯提姆帝国-红丘省-黑松村口-树林', '黑松村', '黑松村'],
    ['奥古斯提姆帝国-艾瑟尼亚省-艾瑟嘉德城外-营地', 'aesgard', '艾瑟嘉德'],
    ['无尽树海-黑沼镇外围', 'black_marsh_town', '黑沼镇'],
    ['无尽树海-东侧-文明哨站外围', 'civ_outpost', '文明哨站'],
    ['萨赫拉联邦-赤金沙海-商道-阿兹哈尔城外', 'azhar', '阿兹哈尔'],
    ['萨赫拉联邦-赤金沙海-商道-阿兹哈尔外围', 'azhar', '阿兹哈尔'],
    ['无尽树海-古道-永寂雷林', 'ever_thunder', '永寂雷林'],
  ]) {
    const withGeo = resolveRegionText(variantLoc, edgeGeo);
    assert.equal(withGeo.key, expectKey, `有图谱应下钻至 ${expectName}: ${variantLoc}`);
    assert.equal(withGeo.name, expectName, `有图谱名称应为 ${expectName}: ${variantLoc}`);
    assert.equal(resolveRegionText(variantLoc).name, expectName, `无图谱也应下钻至 ${expectName}: ${variantLoc}`);
  }
  // 图谱别名 + 边缘后缀：命中标准节点 id 且与城镇板同区不洗板
  const aliasEdge = resolveRegionText('奥古斯提姆帝国-艾瑟尼亚省-辉光之城外围', edgeGeo);
  assert.equal(aliasEdge.key, 'aesgard');
  assert.equal(aliasEdge.name, '艾瑟嘉德');
  assert.equal(sameRegion(aliasEdge, 'aesgard', '艾瑟嘉德', edgeGeo), true);
  // 野外大区方位名与跨过渡段后接行省/大区（无图谱不得退化截断）
  assert.equal(resolveRegionText('大陆-永冻平原北部').name, '永冻平原北部');
  assert.equal(isWildRegion(resolveRegionText('大陆-永冻平原北部')), true);
  assert.equal(resolveRegionText('大陆-永冻平原南部').name, '永冻平原南部');
  assert.equal(resolveRegionText('大陆-阿斯塔利亚大陆中东部-奥古斯提姆帝国-红丘省').name, '红丘省');
  assert.equal(resolveRegionText('阿斯塔利亚大陆-东境-奥古斯提姆帝国-红丘省').name, '红丘省');
  assert.equal(resolveRegionText('奥古斯提姆帝国-东北部-红丘省').name, '红丘省');
  assert.equal(resolveRegionText('奥古斯提姆帝国-东北大道-红丘省').name, '红丘省');
  assert.equal(resolveRegionText('放逐之地-东侧-隐风关外围').name, '隐风关');
  // 沿途设施、方位词、野外废墟/副本均不得误升格为独立聚落
  for (const stayProvinceLoc of [
    '阿斯塔利亚大陆中东部-奥古斯提姆帝国-红丘省-东北大道-橡木伐木场路段',
    '阿斯塔利亚大陆中东部-奥古斯提姆帝国-红丘省-东北大道-橡木伐木场',
    '阿斯塔利亚大陆中东部-奥古斯提姆帝国-红丘省-东北部',
    '阿斯塔利亚大陆中东部-奥古斯提姆帝国-红丘省-黑松矿洞-深层',
    '奥古斯提姆帝国-红丘省-古堡入口',
    '奥古斯提姆帝国-红丘省-荒废城堡外围',
    '奥古斯提姆帝国-红丘省-废弃要塞外围',
  ]) {
    assert.equal(resolveRegionText(stayProvinceLoc, edgeGeo).name, '红丘省', `有图谱沿途设施/废墟不得误判为下级城镇: ${stayProvinceLoc}`);
    assert.equal(resolveRegionText(stayProvinceLoc).name, '红丘省', `无图谱沿途设施/废墟不得误判为下级城镇: ${stayProvinceLoc}`);
  }
  // 已落定具体城镇后硬对抗测试：城内道路/方位/河道/非子地点边缘后缀绝不穿透或覆写
  for (const stayTownLoc of [
    '红丘省-风车镇-东大道-暮林城商行',
    '红丘省-风车镇-东大道-暮林城',
    '红丘省-风车镇-北侧-暮林城外围',
    '红丘省-风车镇-河道-暮林城',
    '红丘省-风车镇-东北部-暮林城',
    '红丘省-风车镇-运河-暮林城',
    '红丘省-风车镇-东北部',
    '红丘省-风车镇-郊外',
    '红丘省-风车镇-风车镇外',
  ]) {
    assert.equal(resolveRegionText(stayTownLoc, edgeGeo).name, '风车镇', `有图谱已落定城镇不得穿透: ${stayTownLoc}`);
    assert.equal(resolveRegionText(stayTownLoc).name, '风车镇', `无图谱已落定城镇不得穿透: ${stayTownLoc}`);
  }
  assert.equal(resolveRegionText('银帆城-暮林城外', edgeGeo).name, '银帆城');
  assert.equal(resolveRegionText('银帆城-暮林城外').name, '银帆城');
  // H2 叠字、方位夹心城门、东郊与单方位伪城名防误造
  for (const [edgeLoc, expectName] of [
    ['红丘省-暮林城城外', '暮林城'],
    ['红丘省-暮林城城门外', '暮林城'],
    ['红丘省-暮林城南城门外', '暮林城'],
    ['红丘省-暮林城东郊', '暮林城'],
    ['红丘省-松林镇镇门外', '松林镇'],
    ['红丘省-黑松村村口', '黑松村'],
  ]) {
    assert.equal(resolveRegionText(edgeLoc, edgeGeo).name, expectName, `有图谱不得生造叠字/夹心假名: ${edgeLoc}`);
    assert.equal(resolveRegionText(edgeLoc).name, expectName, `无图谱不得生造叠字/夹心假名: ${edgeLoc}`);
  }
  assert.equal(resolveRegionText('红丘省-南城门外', edgeGeo).name, '红丘省');
  assert.equal(resolveRegionText('红丘省-南城门外').name, '红丘省');
  assert.equal(resolveRegionText('南城门外-麦田').name, '南城门外');
  // H1 无 labels 精简图谱（还原原版 runtime_geo_compact_data 结构）下野外大区/势力/平原正常下钻
  const compactNoLabelGeo = {
    places: [
      { id: 'endless_tree_sea', name: '无尽树海', parent: 'continent' },
      { id: 'blackmarsh_town', name: '黑沼镇', parent: 'endless_tree_sea' },
      { id: 'civilization_outpost', name: '文明哨站', parent: 'endless_tree_sea' },
      { id: 'ever_thunder', name: '永寂雷林', parent: 'endless_tree_sea' },
      { id: 'exile_land', name: '放逐之地', parent: 'continent' },
      { id: 'yinfeng_pass', name: '隐风关', parent: 'exile_land' },
      { id: 'solentis_alluvial_plain', name: '冲积大平原', parent: 'solentis' },
      { id: 'glazed_town', name: '琉璃镇', parent: 'solentis_alluvial_plain' },
      { id: 'winged_holy_nation', name: '翼民圣国', parent: 'continent' },
      { id: 'vannia', name: '圣都梵尼亚', parent: 'winged_holy_nation' },
      { id: 'salamander_dynasty', name: '蝾螈王朝', parent: 'continent' },
      { id: 'longyuan_capital', name: '龙渊京', parent: 'salamander_dynasty' },
    ],
  };
  for (const [loc, expectKey, expectName] of [
    ['无尽树海-黑沼镇外围', 'blackmarsh_town', '黑沼镇'],
    ['无尽树海-东侧-文明哨站外围', 'civilization_outpost', '文明哨站'],
    ['无尽树海-古道-永寂雷林', 'ever_thunder', '永寂雷林'],
    ['放逐之地-东侧-隐风关外围', 'yinfeng_pass', '隐风关'],
    ['冲积大平原-大道-琉璃镇外围', 'glazed_town', '琉璃镇'],
    ['翼民圣国-东侧-圣都梵尼亚外围', 'vannia', '圣都梵尼亚'],
    ['蝾螈王朝-大道-龙渊京外围', 'longyuan_capital', '龙渊京'],
  ]) {
    const r = resolveRegionText(loc, compactNoLabelGeo);
    assert.equal(r.key, expectKey, `无 labels 精简图谱应保留标准 key: ${loc}`);
    assert.equal(r.name, expectName, `无 labels 精简图谱应下钻至 ${expectName}: ${loc}`);
  }
  // M1 图谱缺失上游省/大区但收录目标聚落时，经过渡段仍应精确锚定标准节点 key（含别名）
  const partialLeafGeo = {
    places: [
      { id: 'evening_forest_city', name: '暮林城', labels: ['城镇'], is_geographic: true, parent: 'redhill_province' },
      { id: 'aesgard', name: '艾瑟嘉德', labels: ['城市'], is_geographic: true, parent: 'aesnia_province', keywords: ['辉光之城'] },
      { id: 'civ_outpost', name: '文明哨站', labels: ['哨站'], is_geographic: true, parent: 'endless_tree_sea' },
    ],
  };
  assert.equal(resolveRegionText('红丘省-东北大道-暮林城外围', partialLeafGeo).key, 'evening_forest_city');
  assert.equal(resolveRegionText('红丘省-东北部-暮林城外围', partialLeafGeo).key, 'evening_forest_city');
  assert.equal(resolveRegionText('艾瑟尼亚省-东北大道-辉光之城外围', partialLeafGeo).key, 'aesgard');
  assert.equal(resolveRegionText('无尽树海-东侧-文明哨站外围', partialLeafGeo).key, 'civ_outpost');
  // L1 & L2 落定未收录聚落后不再被父省后代子串劫持；首段边缘段后接独立地标双端一致
  assert.equal(resolveRegionText('红丘省-松林镇-暮林城驻点', edgeGeo).name, '松林镇');
  assert.equal(resolveRegionText('白石镇外围-白石修道院', edgeGeo).name, '白石修道院');
  assert.equal(resolveRegionText('白石镇外围-白石修道院').name, '白石修道院');
  assert.equal(isDirectProvinceChild(rDuskWithGeo, 'redhill_province', '红丘省', edgeGeo), true);
  assert.equal(isDirectProvinceChild(resolveRegionText(locDuskOutskirts), '红丘省', '红丘省'), true);
  assert.equal(isDirectProvinceChild(resolveRegionText('奥古斯提姆帝国-红丘省-东北大道-风车镇外-橡木伐木场'), '红丘省', '红丘省'), true);
  assert.equal(sameRegion(rDuskWithGeo, 'redhill_province', '红丘省', edgeGeo), true);
  assert.equal(sameRegion(rDuskWithGeo, 'windmill_town', '风车镇', edgeGeo), false);
  const duskEjsInit = renderEjs(
    { 世界: { 地点: locDuskOutskirts, 时间: '复兴纪元488年-01月-02日-星期一-13:32' }, 事件: {} },
    { chat: chat2, lastUserMessageId: 1, geoData: edgeGeo, source: dual.entries['1'].content },
  );
  assert.match(duskEjsInit, /本轮指令（暮林城｜/);
  assert.match(duskEjsInit, /"区域键":\s*"evening_forest_city"/);

  // 2) 纯原版 /任务列表（「剧情同步」未上墙）支线被 AI 直接 remove 结算后，自动补全待阅结案回执
  const prevFormalStat = {
    世界: { 地点: locWindmill, 时间: '复兴纪元488年-09月-02日-星期二-11:15' },
    任务列表: {
      '采收晨露甜酒花与清路（个人）': {
        状态: '进行中',
        简介: 'D级委托，随米莉安采收两袋甜酒花送往风味酒馆后门验收领赏。',
        奖励: '650Z 帝冕币、风味陈酿麦酒',
        进展: '[9月-2日] 已采满甜酒花抵达东门外',
      },
    },
    事件: {
      任务情报板: {
        区域键: 'windmill_town',
        区域: '风车镇',
        列表: [{ id: 'q1', 类别: '支线任务', 等级: 'C', 标题: '清剿南缘袭羊魔狼群', 预期收益: ['金币 ×100'] }],
      },
    },
  };
  const curAfterRemoveStat = {
    世界: { 地点: locWindmill, 时间: '复兴纪元488年-09月-02日-星期二-12:15' },
    任务列表: {},
    事件: prevFormalStat.事件,
  };
  assert.equal(hasPendingMaintenance(curAfterRemoveStat, { historyStats: [curAfterRemoveStat, prevFormalStat], geoData: redhillGeo }), true);
  const settledRes = maintainQuestBoard(curAfterRemoveStat, {
    historyStats: [curAfterRemoveStat, prevFormalStat],
    chatCount: 2,
    geoData: redhillGeo,
  });
  const settledState = readState(settledRes.stat, { geoData: redhillGeo });
  assert.equal(settledState.questBoard.receipts.length, 1);
  assert.equal(settledState.questBoard.unreadReceiptCount, 1);
  assert.equal(settledState.questBoard.receipts[0].title, '采收晨露甜酒花与清路（个人）');
  assert.equal(settledState.questBoard.receipts[0].outcome, 'done');
  assert.equal(settledState.questBoard.receipts[0].rank, 'D');
  assert.equal(settledState.questBoard.receipts[0].rewards.every((rw) => rw.claimed), true);
  assert.equal(hasPendingMaintenance(settledRes.stat, { historyStats: [curAfterRemoveStat, prevFormalStat], geoData: redhillGeo }), false);

  // 世界书日记规则包含宠物/变形同行提示
  const petDiaryStat = {
    世界: { 地点: locWindmill, 时间: '复兴纪元488年-09月-02日-星期二-12:15' },
    任务列表: prevFormalStat.任务列表,
    事件: prevFormalStat.事件,
  };
  const petUpd = renderEjs(petDiaryStat, { chat: chat2, lastUserMessageId: 1, geoData: redhillGeo, source: dual.entries['1'].content });
  assert.match(petUpd, /变形、宠物或伪装身份同行或见证/);

  // 3) 静态审查加固：简介含「失败」不误判已失败、同槽位 claimed/lost 冲突时以 claimed 为准、无 key 细化不残留旧省键死循环
  const auditHardeningStat = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-09月-02日-星期二-13:00' },
    任务列表: {},
    事件: {
      任务情报板: {
        区域键: 'redhill_province',
        区域: '红丘省',
        已兑现: { q_clash: [1] },
        已失效: { q_clash: [1] },
        列表: [],
      },
    },
  };
  const prevWithClash = {
    世界: auditHardeningStat.世界,
    任务列表: { '护送失败者的商队': { 状态: '已完成', 进展: '[9月-2日] 已平安护送抵达风车镇' } },
    事件: {
      任务情报板: {
        区域键: 'redhill_province',
        区域: '红丘省',
        列表: [{ id: 'q_clash', 类别: '本地主线', 等级: 'C', 标题: '护送失败者的商队', 简介: '一名失败商人委托的普通护送', 预期收益: ['护符 ×1'] }],
      },
    },
  };
  const clashRes = maintainQuestBoard(auditHardeningStat, { historyStats: [auditHardeningStat, prevWithClash], geoData: redhillGeo });
  const clashState = readState(clashRes.stat, { geoData: redhillGeo });
  assert.equal(clashState.questBoard.receipts[0].outcome, 'done');
  assert.equal(clashState.questBoard.receipts[0].rewards[0].claimed, true);
  assert.equal(clashState.questBoard.receipts[0].rewards[0].lost, false);
  // 即使无 geoData、仅靠文本路径「红丘省-风车镇」细化时 region.key 为 normGeo('风车镇')，且再无 geoData 下不循环
  assert.equal(hasPendingMaintenance(clashRes.stat, { historyStats: [auditHardeningStat, prevWithClash], geoData: redhillGeo }), false);

  const rootProvGeo = {
    places: [
      { id: 'prov_root', name: '红丘省', labels: ['行省'], is_geographic: true, parent: '' },
      { id: 'windmill_only', name: '风车镇', labels: ['城镇'], is_geographic: true, parent: 'prov_root' },
    ],
  };
  assert.equal(isDirectProvinceChild({ key: 'windmill_only', name: '风车镇', raw: '风车镇' }, 'prov_root', '红丘省', rootProvGeo), true);
});

test('跨区刷新死锁与版本假匹配综合加固：防重复脚本冲突、双端 geoData 读取对齐与自然地理区/断链树下钻', async () => {
  // 1) 版本自检防假匹配与重复脚本冲突检测
  const wb360 = { supported: true, found: true, enabled: true, version: 'v3.6.0', dualMode: true };
  const fakeMatchMeta = {
    runtimeVerified: true,
    remoteManaged: true,
    scriptVersion: 'v3.2.0',
    loadedRef: 'v3.6.0',
  };
  const fakeConflict = detectScriptMetaConflict(fakeMatchMeta);
  assert.equal(fakeConflict.conflict, true);
  assert.equal(fakeConflict.reason, 'ref_version_mismatch');
  const fakeCheck = checkWorldbookCompatibility(wb360, fakeMatchMeta);
  assert.equal(fakeCheck.status, 'script_duplicate');
  assert.equal(fakeCheck.mismatch, true);
  assert.equal(fakeCheck.scriptVersion, 'v3.2.0', 'runtimeVerified 模式下必须以真实运行的 scriptVersion 为准，不被加载器 loadedRef 蒙蔽');
  assert.deepEqual(worldbookCompatibilityBadge(fakeCheck, wb360), { text: '脚本冲突 · 请去重', tone: 'warn' });
  assert.equal(evaluateSettingsUpdateNotice({ wbCheck: fakeCheck, meta: fakeMatchMeta }).showSettingsDot, true);
  assert.equal(hasNewerScriptVersion('v3.6.0', fakeMatchMeta), true, '实际运行 v3.2.0 时不应因假 loadedRef=v3.6.0 跳过更新判断');
  const sumFake = summarizeWorldbookReleaseCompatibility(['v3.6.0', 'v3.5.0', 'v3.2.0'], wb360, fakeMatchMeta);
  assert.equal(sumFake.currentScriptVersion, 'v3.2.0');

  // 远程与本地离线共存 / 运行时检测到残留旧实例共存
  const dualLoaderCheck = checkWorldbookCompatibility(wb360, {
    runtimeVerified: true,
    remoteManaged: true,
    dualLoaderConflict: true,
    scriptVersion: 'v3.6.0',
    loadedRef: 'v3.6.0',
  });
  assert.equal(dualLoaderCheck.status, 'script_duplicate');
  assert.equal(dualLoaderCheck.mismatch, true);
  assert.match(dualLoaderCheck.message, /远程自动更新脚本与本地离线版/);

  const dupInstCheck = checkWorldbookCompatibility(wb360, {
    runtimeVerified: true,
    duplicateScriptDetected: true,
    duplicatePrevVersion: 'v3.2.0',
    scriptVersion: 'v3.6.0',
    loadedRef: 'main',
  });
  assert.equal(dupInstCheck.status, 'script_duplicate');
  assert.equal(dupInstCheck.mismatch, true);
  assert.match(dupInstCheck.message, /先前实例 v3\.2\.0.*当前接管 v3\.6\.0/);

  // 同号 prerelease 差异（如加载器标 v3.6.0 但实际跑 v3.6.0-dev）同样必须报 ref_version_mismatch
  const devMismatchMeta = {
    runtimeVerified: true,
    remoteManaged: true,
    scriptVersion: 'v3.6.0-dev',
    loadedRef: 'v3.6.0',
  };
  assert.equal(detectScriptMetaConflict(devMismatchMeta).conflict, true);
  assert.equal(detectScriptMetaConflict(devMismatchMeta).reason, 'ref_version_mismatch');
  assert.equal(checkWorldbookCompatibility(wb360, devMismatchMeta).status, 'script_duplicate');

  // 正常同版本与 main 分支绝不误报冲突
  const okMainMeta = { runtimeVerified: true, remoteManaged: true, scriptVersion: 'v3.6.0', worldbookVersion: 'v3.6.0', loadedRef: 'main' };
  assert.equal(detectScriptMetaConflict(okMainMeta).conflict, false);
  assert.equal(checkWorldbookCompatibility(wb360, okMainMeta).status, 'matched');
  const okPinnedMeta = { runtimeVerified: true, remoteManaged: true, scriptVersion: 'v3.6.0', worldbookVersion: 'v3.6.0', loadedRef: 'v3.6.0' };
  assert.equal(detectScriptMetaConflict(okPinnedMeta).conflict, false);
  assert.equal(checkWorldbookCompatibility(wb360, okPinnedMeta).status, 'matched');

  // 2) 前端 readGeoData()：支持 JSON 字符串、places 空数组不短路、chatMetadata.variables 兜底、参数校验与三路皆空返回 null
  const prevGetVars = globalThis.getVariables;
  const prevST = globalThis.SillyTavern;
  const sampleGeo = { places: [{ id: 'valentia', name: '瓦伦蒂亚公国', labels: ['公国'], is_geographic: true, parent: '' }] };
  try {
    const getVarCalls = [];
    globalThis.getVariables = (opts) => {
      getVarCalls.push(opts);
      return { runtime_geo_compact_data: JSON.stringify(sampleGeo) };
    };
    globalThis.SillyTavern = undefined;
    assert.deepEqual(readGeoData(), sampleGeo, 'readGeoData 应支持解析 JSON 字符串形态的 runtime_geo_compact_data');
    assert.deepEqual(getVarCalls, [{ type: 'chat' }], 'readGeoData 必须以 { type: "chat" } 调用 getVariables');

    globalThis.getVariables = () => ({ runtime_geo_compact_data: { places: [] } });
    globalThis.SillyTavern = { getContext: () => ({ chatMetadata: { variables: { runtime_geo_compact_data: sampleGeo } } }) };
    assert.deepEqual(readGeoData(), sampleGeo, 'getVariables 返回空 places 数组时不得短路，应继续回退 chatMetadata.variables');

    globalThis.getVariables = () => ({ runtime_geo_compact_data: {} });
    assert.deepEqual(readGeoData(), sampleGeo, 'getVariables 返回缺 places 的空对象时应回退 chatMetadata.variables');

    globalThis.getVariables = undefined;
    globalThis.SillyTavern = { getContext: () => ({ chatMetadata: { variables: { runtime_geo_compact_data: JSON.stringify(sampleGeo) } } }) };
    assert.deepEqual(readGeoData(), sampleGeo, '无 getVariables 时应支持从 chatMetadata.variables 解析 JSON 字符串');

    globalThis.SillyTavern = { getContext: () => ({ chatMetadata: { variables: { runtime_geo_compact_data: '{bad json' } } }) };
    assert.equal(readGeoData(), null, '损坏 JSON 应安全返回 null');

    globalThis.SillyTavern = { getContext: () => ({ chatMetadata: { variables: {} } }) };
    assert.equal(readGeoData(), null, '所有通道均无图谱时应返回 null');
  } finally {
    globalThis.getVariables = prevGetVars;
    globalThis.SillyTavern = prevST;
  }

  // 3) 世界书 EJS 端 _geoData 读取对齐：支持 getvar(scope:'local') JSON 字符串与 chatMetadata.variables 兜底
  const dual = buildWorldbookJson(ejsSource, WORLDBOOK_VERSION);
  const updateSrc = dual.entries['1'].content;
  const chat2 = [{ is_user: true, mes: '继续前进' }, { is_user: false, mes: '雷云在树冠上方翻涌' }];
  const valentiaWithThunderGeo = {
    places: [
      { id: 'valentia_duchy', name: '瓦伦蒂亚公国', labels: ['公国'], is_geographic: true, parent: '' },
      { id: 'val_thunder_forest', name: '永寂雷林', labels: ['高危区域', '森林'], is_geographic: true, parent: 'valentia_duchy' },
    ],
  };
  const baseRelocateStat = {
    世界: { 地点: '瓦伦蒂亚公国-永寂雷林', 时间: '复兴纪元488年-4月-13日-14:00' },
    事件: {
      任务情报板: {
        区域键: 'valentia_duchy',
        区域: '瓦伦蒂亚公国',
        更新日: '复兴纪元488年-4月-13日',
        列表: [
          { id: 'q1', 类别: '剧情任务', 等级: 'C', 标题: '失踪商队', 预期收益: ['金币 ×100'] },
          { id: 'q2', 类别: '本地主线', 等级: 'C', 标题: '城防排查', 预期收益: ['金币 ×50'] },
          { id: 'q3', 类别: '支线任务', 等级: 'D', 标题: '草药补给', 预期收益: ['金币 ×20'] },
        ],
      },
    },
  };
  const exploreRelocateStat = {
    ...baseRelocateStat,
    事件: {
      任务情报板: {
        ...baseRelocateStat.事件.任务情报板,
        待重扫: { 消息数: '2', 野外免费探索: true, 免费重扫: true },
      },
    },
  };
  const outFromGetvarJsonFrozen = ejs.render(updateSrc, {
    getvar: (k) => {
      if (k === 'stat_data') return baseRelocateStat;
      if (k === 'runtime_geo_compact_data') return JSON.stringify(valentiaWithThunderGeo);
      return undefined;
    },
    SillyTavern: { getContext: () => ({ chat: chat2 }) },
    lastUserMessageId: 1,
  });
  assert.match(outFromGetvarJsonFrozen, /本轮指令（永寂雷林｜/);
  assert.match(outFromGetvarJsonFrozen, /野外冒险区常规停留（暂留「瓦伦蒂亚公国」情报板）/);
  assert.doesNotMatch(outFromGetvarJsonFrozen, /已跨区域迁入/);

  const outFromGetvarJson = ejs.render(updateSrc, {
    getvar: (k) => {
      if (k === 'stat_data') return exploreRelocateStat;
      if (k === 'runtime_geo_compact_data') return JSON.stringify(valentiaWithThunderGeo);
      return undefined;
    },
    SillyTavern: { getContext: () => ({ chat: chat2 }) },
    lastUserMessageId: 1,
  });
  assert.match(outFromGetvarJson, /已启动当前野外区域机遇探索（免费）/);
  assert.match(outFromGetvarJson, /"val_thunder_forest"/, '无 getLocalVar 时世界书应通过 getvar(scope:local) 解析 JSON 图谱并拿到节点 ID');

  const outFromChatMeta = ejs.render(updateSrc, {
    getvar: (k) => (k === 'stat_data' ? exploreRelocateStat : undefined),
    SillyTavern: {
      getContext: () => ({
        chat: chat2,
        chatMetadata: { variables: { runtime_geo_compact_data: JSON.stringify(valentiaWithThunderGeo) } },
      }),
    },
    lastUserMessageId: 1,
  });
  assert.match(outFromChatMeta, /已启动当前野外区域机遇探索（免费）/);
  assert.match(outFromChatMeta, /"val_thunder_forest"/, 'getvar 与 getLocalVar 均无图谱时应回退 SillyTavern.chatMetadata.variables');

  // 4) 自然地理大区与断链节点树下钻（前端 state.js 与世界书 EJS 双端一致，消除 瓦伦蒂亚公国-永寂雷林 死锁）
  const valentiaOnlyGeo = {
    places: [
      { id: 'valentia_duchy', name: '瓦伦蒂亚公国', labels: ['公国'], is_geographic: true, parent: '' },
      { id: 'other_empire', name: '他国帝国', labels: ['帝国'], is_geographic: true, parent: '' },
      { id: 'far_thunder_town', name: '远方雷林镇', labels: ['城镇'], is_geographic: true, parent: 'other_empire', keywords: ['雷林'] },
    ],
  };
  const valentiaOrphanGeo = {
    places: [
      { id: 'valentia_duchy', name: '瓦伦蒂亚公国', labels: ['公国'], is_geographic: true, parent: '' },
      { id: 'orphan_thunder_forest', name: '永寂雷林', labels: ['高危区域', '森林'], is_geographic: true, parent: '' },
      { id: 'broken_valley', name: '龙骨峡谷', labels: ['高危区域'], is_geographic: true, parent: 'non_existent_parent' },
    ],
  };
  // 4a) 图谱未收录「永寂雷林」时：前端与世界书均下钻至「永寂雷林」，默认野外冻结不误跳远方雷林镇，显式探索切野外轻模式
  assert.equal(resolveRegionText('瓦伦蒂亚公国-永寂雷林', valentiaOnlyGeo).name, '永寂雷林');
  assert.equal(resolveRegionText('瓦伦蒂亚公国-永寂雷林-雷霆祭坛', valentiaOnlyGeo).name, '永寂雷林');
  const ejsUnlistedWildFrozen = renderEjs(baseRelocateStat, { chat: chat2, lastUserMessageId: 1, geoData: valentiaOnlyGeo, source: updateSrc });
  assert.match(ejsUnlistedWildFrozen, /本轮指令（永寂雷林｜/);
  assert.match(ejsUnlistedWildFrozen, /野外冒险区常规停留（暂留「瓦伦蒂亚公国」情报板）/);
  assert.doesNotMatch(ejsUnlistedWildFrozen, /远方雷林镇|已跨区域迁入/);
  const ejsUnlistedWildExplore = renderEjs(exploreRelocateStat, { chat: chat2, lastUserMessageId: 1, geoData: valentiaOnlyGeo, source: updateSrc });
  assert.match(ejsUnlistedWildExplore, /已启动当前野外区域机遇探索（免费）/);
  assert.doesNotMatch(ejsUnlistedWildExplore, /远方雷林镇|同区域常规停留/);

  // 4b) 图谱中「永寂雷林」或「龙骨峡谷」漏填 parent / 断链时：双端精确下钻并保留注册节点 ID；祖先断链节点不得倒退误跳
  const ancestorGuardGeo = {
    places: [
      { id: 'astalia_cont', name: '阿斯塔利亚大陆', labels: ['大陆'], is_geographic: true, parent: '' },
      { id: 'valentia_duchy', name: '瓦伦蒂亚公国', labels: ['公国'], is_geographic: true, parent: 'astalia_cont' },
      { id: 'orphan_thunder_forest', name: '永寂雷林', labels: ['高危区域', '森林'], is_geographic: true, parent: '' },
      { id: 'broken_valley', name: '龙骨峡谷', labels: ['高危区域'], is_geographic: true, parent: 'non_existent_parent' },
      { id: 'other_cont', name: '北境帝国', labels: ['帝国'], is_geographic: true, parent: '' },
      { id: 'other_forest', name: '永寂雷林', labels: ['高危区域', '森林'], is_geographic: true, parent: 'other_cont' },
    ],
  };
  assert.deepEqual(
    (() => { const r = resolveRegionText('瓦伦蒂亚公国-阿斯塔利亚大陆', ancestorGuardGeo); return { key: r.key, name: r.name }; })(),
    { key: 'valentia_duchy', name: '瓦伦蒂亚公国' },
    'curPlace 的祖先节点（即使无 parent）不得被 orphanPool 反向命中导致倒退',
  );
  const orphanRes = resolveRegionText('瓦伦蒂亚公国-永寂雷林-外围', valentiaOrphanGeo);
  assert.deepEqual({ key: orphanRes.key, name: orphanRes.name }, { key: 'orphan_thunder_forest', name: '永寂雷林' });
  const brokenRes = resolveRegionText('瓦伦蒂亚公国-龙骨峡谷', valentiaOrphanGeo);
  assert.deepEqual({ key: brokenRes.key, name: brokenRes.name }, { key: 'broken_valley', name: '龙骨峡谷' });
  // 异支有效 parent 节点不得进入 orphanPool：当无孤儿同名节点时，绝不跨分支跳到 other_cont 下的 other_forest
  const crossBranchOnlyGeo = {
    places: [
      { id: 'valentia_duchy', name: '瓦伦蒂亚公国', labels: ['公国'], is_geographic: true, parent: '' },
      { id: 'other_cont', name: '北境帝国', labels: ['帝国'], is_geographic: true, parent: '' },
      { id: 'other_forest', name: '永寂雷林', labels: ['高危区域', '森林'], is_geographic: true, parent: 'other_cont' },
    ],
  };
  assert.equal(resolveRegionText('瓦伦蒂亚公国-永寂雷林', crossBranchOnlyGeo).key, '永寂雷林', '异支有效父节点不得进入 orphanPool 冒充本国节点 ID');
  assert.notEqual(resolveRegionText('瓦伦蒂亚公国-永寂雷林', crossBranchOnlyGeo).key, 'other_forest');
  assert.equal(
    resolveRegionText('瓦伦蒂亚公国-翠风镇-永寂雷林', valentiaOrphanGeo).name,
    '翠风镇',
    '已落定未收录聚落后，后续孤儿节点同名段不得反向覆盖该聚落',
  );

  // 4c) 双端共用矩阵差分比对：确保前端 resolveRegionText 与世界书 EJS 对同一组 (rawText, geoData) 产出完全一致的 (key, name)
  const dualMatrix = [
    ['瓦伦蒂亚公国-永寂雷林', valentiaOnlyGeo, '永寂雷林', '永寂雷林'],
    ['瓦伦蒂亚公国-永寂雷林-雷霆祭坛', valentiaOnlyGeo, '永寂雷林', '永寂雷林'],
    ['瓦伦蒂亚公国-永寂雷林-外围', valentiaOrphanGeo, 'orphan_thunder_forest', '永寂雷林'],
    ['瓦伦蒂亚公国-龙骨峡谷', valentiaOrphanGeo, 'broken_valley', '龙骨峡谷'],
    ['瓦伦蒂亚公国-阿斯塔利亚大陆', ancestorGuardGeo, 'valentia_duchy', '瓦伦蒂亚公国'],
  ];
  for (const [loc, geo, expectKey, expectName] of dualMatrix) {
    const fe = resolveRegionText(loc, geo);
    assert.equal(fe.key, expectKey, `前端 key 应一致: ${loc}`);
    assert.equal(fe.name, expectName, `前端 name 应一致: ${loc}`);
    const escKey = JSON.stringify(expectKey).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const escName = expectName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (isWildRegion(fe, geo)) {
      const ejsWildHold = renderEjs(
        { 世界: { 地点: loc, 时间: '复兴纪元488年-4月-13日' }, 事件: {} },
        { chat: chat2, lastUserMessageId: 1, geoData: geo, source: updateSrc },
      );
      assert.match(ejsWildHold, new RegExp(`本轮指令（${escName}｜`), `野外暂缓态世界书区域名应与前端一致: ${loc}`);
      assert.match(ejsWildHold, /当前暂缓自动初始化/, `野外无板态应暂缓自动初始化: ${loc}`);
      const ejsWildExplore = renderEjs(
        { 世界: { 地点: loc, 时间: '复兴纪元488年-4月-13日' }, 事件: { 任务情报板: { 待重扫: { 消息数: '2', 野外免费探索: true } } } },
        { chat: chat2, lastUserMessageId: 1, geoData: geo, source: updateSrc },
      );
      assert.match(ejsWildExplore, new RegExp(`（填 ${escKey}）`), `野外探索世界书区域键应与前端一致: ${loc}`);
      assert.match(ejsWildExplore, new RegExp(`本轮指令（${escName}｜`), `野外探索世界书区域名应与前端一致: ${loc}`);
    } else {
      const ejsInit = renderEjs(
        { 世界: { 地点: loc, 时间: '复兴纪元488年-4月-13日' }, 事件: {} },
        { chat: chat2, lastUserMessageId: 1, geoData: geo, source: updateSrc },
      );
      assert.match(ejsInit, new RegExp(`"区域键":\\s*${escKey}`), `世界书区域键应与前端一致: ${loc}`);
      assert.match(ejsInit, new RegExp(`"区域":\\s*${JSON.stringify(expectName).replace(/[.*+?^${}()|[\\]\\\\]/g, '\\\\$&')}`), `世界书区域名应与前端一致: ${loc}`);
    }
  }

  // 4d) 未收录自然大区后接未收录聚落应继续细化至聚落；已有护栏（枯木林中、港口不误下钻）保持不变
  const nordGeo = {
    places: [
      { id: 'nord_league', name: '诺斯加德联盟', labels: ['联盟'], is_geographic: true, parent: '' },
      { id: 'redhill', name: '红丘省', labels: ['行省'], is_geographic: true, parent: '' },
      { id: 'silver_coast', name: '银湾海岸', labels: ['港口'], is_geographic: true, parent: '' },
    ],
  };
  assert.equal(resolveRegionText('诺斯加德联盟-云息盆地-白曜城', nordGeo).name, '白曜城');
  assert.equal(resolveRegionText('红丘省-东境山林区-枯木林中', nordGeo).name, '红丘省');
  assert.equal(resolveRegionText('银湾海岸-星月镇', nordGeo).name, '银湾海岸');

  // 5) 真实打包运行时 + 设置页 DOM 端到端验证：页面已存在存活旧脚本实例时，设置页明确报「脚本冲突 · 请去重」并亮红点
  const builtDistCode = fs.readFileSync(path.join(__dirname, 'dist', 'quest-assistant.js'), 'utf8');
  const dupHostState = {
    createdNodes: new Map(),
  };
  let oldStopCalled = false;
  const dupDoc = {
    readyState: 'complete',
    documentElement: { style: {}, dataset: {}, append() {}, appendChild() {}, querySelector: () => null },
    body: {
      append() {},
      appendChild() {},
      contains: () => true,
      querySelector: () => null,
    },
    head: { append() {}, appendChild() {} },
    querySelector: () => null,
    getElementById: (id) => dupHostState.createdNodes.get(id) || null,
    createElement: (tag) => {
      const classes = new Set();
      const children = [];
      const node = {
        tagName: String(tag).toUpperCase(),
        style: {},
        dataset: {},
        attrs: {},
        children,
        classList: {
          add: (...cs) => cs.forEach((c) => classes.add(c)),
          remove: (...cs) => cs.forEach((c) => classes.delete(c)),
          toggle: (c, force) => (force === undefined ? (classes.has(c) ? classes.delete(c) : classes.add(c)) : (force ? classes.add(c) : classes.delete(c))),
          contains: (c) => classes.has(c),
        },
        append(...items) { children.push(...items); },
        appendChild(item) { children.push(item); return item; },
        querySelector: () => null,
        querySelectorAll: () => [],
        getBoundingClientRect: () => ({ left: 0, top: 0, width: 48, height: 48, right: 48, bottom: 48 }),
        setAttribute(k, v) {
          this.attrs[k] = String(v);
          if (k === 'id') this.id = String(v);
        },
        getAttribute(k) { return this.attrs[k] ?? null; },
        removeAttribute(k) { delete this.attrs[k]; },
        remove() { if (this.id) dupHostState.createdNodes.delete(this.id); },
        addEventListener() {},
        removeEventListener() {},
      };
      if (tag === 'iframe') {
        Object.defineProperty(node, 'id', {
          get() { return this._id || ''; },
          set(v) { this._id = String(v); dupHostState.createdNodes.set(this._id, this); },
        });
      }
      return node;
    },
    addEventListener() {},
    removeEventListener() {},
  };
  const dupHostWin = {
    document: dupDoc,
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    innerWidth: 1280,
    innerHeight: 800,
    addEventListener() {},
    removeEventListener() {},
    setTimeout,
    clearTimeout,
    QuestHelperApp: {
      version: 'v3.2.0',
      stop() {
        oldStopCalled = true;
        delete dupHostWin.QuestHelperApp;
      },
    },
    __QuestHelperRemoteLoader: {
      defaultRef: 'main',
      loadedRef: 'v3.6.0',
      loadedOrigin: 'https://cdn.jsdelivr.net',
      switchRef: async () => ({}),
    },
  };
  dupHostWin.window = dupHostWin;
  dupHostWin.parent = dupHostWin;
  dupHostWin.self = dupHostWin;
  const dupCtx = vm.createContext({
    window: dupHostWin,
    globalThis: dupHostWin,
    document: dupDoc,
    localStorage: dupHostWin.localStorage,
    setTimeout,
    clearTimeout,
    console,
    URL,
    Event,
    CustomEvent,
  });
  vm.runInContext(builtDistCode, dupCtx);
  try {
    assert.equal(oldStopCalled, true, '新脚本接管时应清理旧存活实例');
    const meta = dupHostWin.QuestHelperApp.getScriptMeta();
    assert.equal(meta.runtimeVerified, true);
    assert.equal(meta.duplicateScriptDetected, true, '检测到残留存活实例时应标记 duplicateScriptDetected');
    assert.equal(meta.duplicatePrevVersion, 'v3.2.0');
    const runtimeCheck = checkWorldbookCompatibility(wb360, meta);
    assert.equal(runtimeCheck.status, 'script_duplicate');
    assert.equal(runtimeCheck.mismatch, true);
  } finally {
    dupHostWin.QuestHelperApp?.stop?.();
  }

  // 5b) 真实打包运行时验证：离线版与远程加载器共存时 dualLoaderConflict=true、loadedRef 隔离不串台；正常先 stop() 后启动不误报，且离线版 stop() 清理 window.__QuestHelperOfflineBundle
  dupHostWin.__QuestHelperOfflineBundle = true;
  dupHostWin.__QuestHelperSelfBoot = { ref: 'v3.5.0', origin: 'https://fastly.jsdelivr.net' };
  const dualCtx = vm.createContext({
    window: dupHostWin,
    globalThis: dupHostWin,
    document: dupDoc,
    localStorage: dupHostWin.localStorage,
    setTimeout,
    clearTimeout,
    console,
    URL,
    Event,
    CustomEvent,
  });
  vm.runInContext(builtDistCode, dualCtx);
  try {
    const dualMeta = dupHostWin.QuestHelperApp.getScriptMeta();
    assert.equal(dualMeta.duplicateScriptDetected, false, '前序实例已 stop() 清理后再启动不应误报 duplicateScriptDetected');
    assert.equal(dualMeta.dualLoaderConflict, true, '同时存在离线标记与远程加载器时应判定 dualLoaderConflict');
    assert.equal(dualMeta.loadedRef, 'v3.5.0', '离线沙箱下 loadedRef 应取 selfBoot.ref 而不受远程 loader.loadedRef 污染');
    assert.equal(checkWorldbookCompatibility(wb360, dualMeta).status, 'script_duplicate');
  } finally {
    dupHostWin.QuestHelperApp?.stop?.();
  }
  assert.equal(dupHostWin.__QuestHelperOfflineBundle, undefined, '离线版 stop() 卸载时必须清理 window.__QuestHelperOfflineBundle，避免同页残留误报');
  delete dupHostWin.__QuestHelperSelfBoot;

  // 5c) 同窗口离线版执行 switchSelfRef 热切预览时：须保留离线隔离标记、不写入 localStorage、不被残留锁版键劫持
  const offLs = new Map([['quest_helper_script_ref_v1', 'v3.2.0']]);
  let previewEvaluated = false;
  const offHostWin = {
    document: dupDoc,
    localStorage: {
      getItem: (k) => (offLs.has(k) ? offLs.get(k) : null),
      setItem: (k, v) => { offLs.set(k, String(v)); },
      removeItem: (k) => { offLs.delete(k); },
    },
    innerWidth: 1280,
    innerHeight: 800,
    addEventListener() {},
    removeEventListener() {},
    setTimeout,
    clearTimeout,
    fetch: async () => ({
      ok: true,
      status: 200,
      text: async () => `// @version ${SCRIPT_VERSION}\nwindow.__previewSawOffline = Boolean(window.__QuestHelperOfflineBundle); window.QuestHelperApp = { version: ${JSON.stringify(SCRIPT_VERSION)}, stop() { delete window.QuestHelperApp; } };`,
    }),
    __QuestHelperOfflineBundle: true,
  };
  offHostWin.window = offHostWin;
  offHostWin.parent = offHostWin;
  offHostWin.self = offHostWin;
  const offCtx = vm.createContext({
    window: offHostWin,
    globalThis: offHostWin,
    document: dupDoc,
    localStorage: offHostWin.localStorage,
    setTimeout,
    clearTimeout,
    fetch: offHostWin.fetch,
    console,
    URL,
    Event,
    CustomEvent,
  });
  // 通过 panel 挂载拿到 onScriptRefChange，直接触发同窗口离线版 switchSelfRef
  const offPanelShim = { open() {}, close() {}, refresh() {} };
  const prevCreateEl = dupDoc.createElement;
  dupDoc.createElement = (tag) => {
    const node = prevCreateEl(tag);
    if (tag === 'iframe') {
      const loadCbs = [];
      node.contentWindow = { questHelperPanel: offPanelShim };
      node.addEventListener = (ev, fn) => {
        if (ev === 'load' && typeof fn === 'function') loadCbs.push(fn);
      };
      Object.defineProperty(node, 'srcdoc', {
        set() {
          setTimeout(() => {
            node.onload?.();
            for (const fn of loadCbs) fn();
          }, 0);
        },
        get() { return ''; },
      });
    }
    return node;
  };
  try {
    vm.runInContext(builtDistCode, offCtx);
    await offHostWin.QuestHelperApp.open();
    assert.equal(typeof offPanelShim.onScriptRefChange, 'function');
    await offPanelShim.onScriptRefChange(SCRIPT_VERSION);
    previewEvaluated = true;
    assert.equal(offHostWin.__QuestHelperOfflineBundle, true, '同窗口离线版热切预览期间必须保留 __QuestHelperOfflineBundle');
    assert.equal(offHostWin.__previewSawOffline, true, '热切后新评估的预览脚本应继续识别到离线隔离标记');
    assert.equal(offLs.get('quest_helper_script_ref_v1'), 'v3.2.0', '离线版热切预览不得覆写 localStorage 中的正式版锁版键');
  } finally {
    dupDoc.createElement = prevCreateEl;
    offHostWin.QuestHelperApp?.stop?.();
  }
  assert.equal(previewEvaluated, true);
});

test('方案 1.5：野外冒险区默认冻结 + 显式免费探索野外轻模式 + 原版冒险区域与标准城市双端对齐', () => {
  const wbJson = JSON.parse(fs.readFileSync(path.join(__dirname, `命定任务助手世界书${WORLDBOOK_VERSION}.json`), 'utf8'));
  const entries = Object.values(wbJson.entries || {});
  const plotTpl = entries.find((e) => Number(e.order) === 1600)?.content;
  const updTpl = entries.find((e) => Number(e.order) === 101500)?.content;
  assert.ok(plotTpl && updTpl, '应加载双条目模板');

  // 1) 原版冒险区域全量识别（无图谱与有图谱下均为野外冒险区）
  const officialGeo = {
    places: [
      { id: 'continent', name: '大陆', labels: ['世界'], is_geographic: true, parent: null },
      { id: 'endless_tree_sea', name: '无尽树海', labels: ['超巨型雨林', '冒险区域'], is_geographic: true, parent: 'continent' },
      { id: 'eternal_silent_forest', name: '永寂雷林', labels: ['森林', '极危区域'], is_geographic: true, parent: 'endless_tree_sea' },
      { id: 'endless_dungeon', name: '无尽地城', labels: ['冒险区域', '高危'], is_geographic: true, parent: 'endless_tree_sea' },
      { id: 'stinky_fish_nest', name: '臭鱼窝', labels: ['据点'], is_geographic: true, parent: 'endless_tree_sea' },
      { id: 'civilization_outpost', name: '文明哨站', labels: ['据点'], is_geographic: true, parent: 'endless_tree_sea' },
      { id: 'blackmarsh_town', name: '黑沼镇', labels: ['城镇', '通道'], is_geographic: true, parent: 'endless_tree_sea' },
      { id: 'first_outpost', name: '第一前哨站', labels: ['堡垒'], is_geographic: true, parent: 'endless_tree_sea' },
      { id: 'black_outpost', name: '黑色据点', labels: ['营地'], is_geographic: true, parent: 'endless_tree_sea' },
      { id: 'white_outpost', name: '白色据点', labels: ['营地'], is_geographic: true, parent: 'endless_tree_sea' },
      { id: 'borderland_country', name: '边陲之国', labels: ['DLC内容', '巨型城邦', '遗迹', '中危区域'], is_geographic: true, parent: 'continent' },
      { id: 'bibilabo', name: '比比喇泊', labels: ['封闭的文明', '低危区域'], is_geographic: true, parent: 'continent' },
      { id: 'city_of_bones', name: '骸骨之都', labels: ['巨型遗迹', '极危区域'], is_geographic: true, parent: 'continent' },
      { id: 'komosh_continent', name: '克摩什大陆', labels: ['冒险区域'], is_geographic: true, parent: 'continent' },
      { id: 'aethergard', name: '艾瑟嘉德', labels: ['巨型城邦', '首都'], is_geographic: true, parent: 'continent' },
      { id: 'custom_ruins', name: '暮光裂隙', labels: ['高危区域'], is_geographic: true, parent: 'continent' },
    ],
  };

  for (const loc of [
    '无尽树海',
    '无尽树海-永寂雷林',
    '无尽树海-无尽地城',
    '无尽树海-臭鱼窝',
    '无尽树海-生态瓶',
    '无尽树海-埋骨圣所',
    '无尽树海-龙骨丘陵',
    '无尽树海-真菌洼地',
    '悲鸣沼泽',
    '悲鸣沼泽-伯恩·瑞瑟喃斯',
    '亡灵帝国-骸骨之都',
    '碎星群岛-落星之岛',
    '永冻冰原（北）',
    '龙脊山脉-龙眠之地',
    '泣歌云海-艾琉德雷姆·尼尔',
    '克摩什大陆-绝望之巢',
    '金蚀荒海',
    '诺斯加德联盟-低语针叶林带',
    '大陆-放逐之地',
    '萨赫拉联邦-赤金沙海',
    '卡拉什利亚斯-冬帷林海',
    '卡拉什利亚斯-风泣雪原',
    '卡拉什利亚斯-月隐谷原',
    '云息盆地-诸王陵寝',
    '未知大陆-幽暗森林',
  ]) {
    const rNoGeo = resolveRegionText(loc, null);
    const rGeo = resolveRegionText(loc, officialGeo);
    assert.equal(isWildRegion(rNoGeo, null), true, `无图谱应识别为野外冒险区: ${loc} (解析=${rNoGeo.name})`);
    assert.equal(isIsolatedLoc(loc, rNoGeo, null), true, `无图谱应识别为隔绝态: ${loc}`);
    assert.equal(isWildRegion(rGeo, officialGeo), true, `有图谱应识别为野外冒险区: ${loc} (解析=${rGeo.name})`);
    assert.equal(isIsolatedLoc(loc, rGeo, officialGeo), true, `有图谱应识别为隔绝态: ${loc}`);
  }
  // 图谱未收录但位于大型冒险区下的未收录子区（如埋骨圣所）也能准确下钻
  assert.equal(resolveRegionText('无尽树海-埋骨圣所', officialGeo).name, '埋骨圣所');
  // 自定义高危图谱节点通过第 2 层标签识别
  assert.equal(isWildRegion(resolveRegionText('大陆-暮光裂隙', officialGeo), officialGeo), true);

  // 2) 原版文明据点与纯音译标准城市优先否决（绝不误判为野外）
  for (const loc of [
    '无尽树海-黑沼镇',
    '无尽树海-第一前哨站',
    '无尽树海-文明哨站',
    '无尽树海-黑色据点',
    '无尽树海-白色据点',
    '大陆-边陲之国',
    '鹿鸣峡湾-比比喇泊',
    '奥古斯提姆帝国-艾瑟嘉德',
    '卢泰西亚',
    '阿兹哈尔',
    '阿勒穆特',
    '拜特·纳尔',
    '达尔·苏克',
    '琥珀加德',
    '精灵王庭-艾尔文海姆',
    '圣都梵尼亚',
    '卡拉什利亚斯-巡天王庭',
    '潮汐王座',
    '珍珠湾',
    '眠根谷',
    '曙光瞭望',
    '隐风关',
    '凛风渡',
    '龙渊京',
  ]) {
    const rNoGeo = resolveRegionText(loc, null);
    const rGeo = resolveRegionText(loc, officialGeo);
    assert.equal(isWildRegion(rNoGeo, null), false, `无图谱不得误判文明据点为野外: ${loc}`);
    assert.equal(isIsolatedLoc(loc, rNoGeo, null), false, `无图谱不得误判文明据点为隔绝: ${loc}`);
    assert.equal(isWildRegion(rGeo, officialGeo), false, `有图谱不得误判文明据点为野外: ${loc}`);
    assert.equal(isIsolatedLoc(loc, rGeo, officialGeo), false, `有图谱不得误判文明据点为隔绝: ${loc}`);
  }

  // 3) 双标志分离：城内下水道/密室 → isIsolatedLoc=true, isWildRegion=false
  const sewerRegion = resolveRegionText('银月城-下水道', null);
  assert.equal(sewerRegion.name, '银月城');
  assert.equal(isWildRegion(sewerRegion, null), false, '城内下水道所属区域为银月城，不是野外冒险区');
  assert.equal(isIsolatedLoc('银月城-下水道', sewerRegion, null), true, '城内下水道属于信息隔绝态');
  const outpostCellar = resolveRegionText('无尽树海-文明哨站-地下密室', officialGeo);
  assert.equal(outpostCellar.name, '文明哨站');
  assert.equal(isWildRegion(outpostCellar, officialGeo), false);
  assert.equal(isIsolatedLoc('无尽树海-文明哨站-地下密室', outpostCellar, officialGeo), true);

  // 4) 世界书自动门控：野外冻结拦 init / relocate / refill，但保留 advance 与城内隔绝点行为
  const chatStroll = [{ is_user: true, mes: '继续前进探查周围。' }];
  const wildInitStat = {
    世界: { 地点: '无尽树海-永寂雷林', 时间: '复兴纪元488年-6月-24日-10:00' },
    事件: {},
  };
  const wildInitUpd = renderEjs(wildInitStat, { source: updTpl, chat: chatStroll, geoData: officialGeo });
  assert.doesNotMatch(wildInitUpd, /首次初始化任务情报板|生成规格|"op": "insert", "path": "\/事件\/任务情报板"|区域访问日/, '开局身处野外应延迟 init 且不得在路径中反向命令建板');
  assert.match(wildInitUpd, /`\/事件\/任务情报板` 尚未创建，当前暂缓自动初始化/);
  assert.match(wildInitUpd, /野外冒险区常规停留（尚未初始化，抵达城镇或启动免费探索前暂缓自动初始化）：/);

  // 开局野外仅有控制字段空壳板（如先设置了行动立场）也不得命令补建基础键或写入区域访问日
  const wildControlOnlyStat = {
    世界: { 地点: '无尽树海-永寂雷林', 时间: '复兴纪元488年-6月-24日-10:00' },
    事件: { 任务情报板: { 行动立场: '地下与反派' } },
  };
  const wildControlOnlyUpd = renderEjs(wildControlOnlyStat, { source: updTpl, chat: chatStroll, geoData: officialGeo });
  assert.match(wildControlOnlyUpd, /仅按需更新 `\/事件\/任务情报板` 下对应子字段（不预先补建基础键/);
  assert.doesNotMatch(wildControlOnlyUpd, /分别用 `insert` 写入|区域访问日/, '野外仅含控制字段空壳板不得反向命令补建基础键');

  const townBoardItems = [
    { id: 'q1', 类别: '本地主线', 等级: 'C', 标题: '码头失窃案', 方式: '委托', 引导: '港口告示板', 地点: '雾晶港', 摘要: '追查码头货箱', 预期收益: ['银币 ×50', '药剂 ×1', '通行证 ×1'] },
    { id: 'q2', 类别: '支线任务', 等级: 'D', 标题: '清点灯油', 方式: '跑腿', 引导: '灯塔管理员', 地点: '雾晶港', 摘要: '补给灯油', 预期收益: ['银币 ×20', '干粮 ×2'] },
  ];
  // 未接取仅 2 条（<3），且已跨区进永寂雷林 → 同时测试拦 relocate 与拦 refill
  const wildFrozenStat = {
    世界: { 地点: '无尽树海-永寂雷林', 时间: '复兴纪元488年-6月-24日-12:00' },
    命运点数: 20,
    事件: {
      任务情报板: {
        区域键: '雾晶港',
        区域: '雾晶港',
        更新日: '复兴纪元488年-6月-20日',
        列表: townBoardItems,
      },
    },
  };
  const wildFrozenPlot = renderEjs(wildFrozenStat, { source: plotTpl, chat: chatStroll, geoData: officialGeo });
  const wildFrozenUpd = renderEjs(wildFrozenStat, { source: updTpl, chat: chatStroll, geoData: officialGeo });
  assert.match(wildFrozenPlot, /野外冒险区，暂留「雾晶港」情报板/);
  assert.match(wildFrozenPlot, /在板可接（当前处于隔绝环境/, '暂留旧城板在野外仍保持目录静音');
  assert.match(wildFrozenUpd, /野外冒险区常规停留（暂留「雾晶港」情报板）/);
  assert.doesNotMatch(wildFrozenUpd, /已跨区域迁入|补足空缺|生成规格/, '野外默认冻结须同时拦 relocate 与 refill');

  // 永寂雷林-临时营地：即使末段叫营地，因区域仍是永寂雷林（isWildRegion=true），仍必须拦截自动 relocate
  const wildCampStat = { ...wildFrozenStat, 世界: { ...wildFrozenStat.世界, 地点: '无尽树海-永寂雷林-临时营地' } };
  const wildCampUpd = renderEjs(wildCampStat, { source: updTpl, chat: chatStroll, geoData: officialGeo });
  assert.doesNotMatch(wildCampUpd, /已跨区域迁入|补足空缺/, '野外区域临时营地不得误触发自动 relocate');

  // 城内下水道（空位 < 3）：拦 refill，但不切野外冻结提示；若在城内下水道手动重扫，也不切野外轻模式
  const sewerStat = {
    世界: { 地点: '雾晶港-下水道', 时间: '复兴纪元488年-6月-24日-12:00' },
    事件: { 任务情报板: { 区域键: '雾晶港', 区域: '雾晶港', 更新日: '复兴纪元488年-6月-24日', 列表: townBoardItems } },
  };
  const sewerUpd = renderEjs(sewerStat, { source: updTpl, chat: chatStroll });
  assert.doesNotMatch(sewerUpd, /补足空缺|野外冒险区常规停留/, '城内下水道应暂停自动 refill 且不误标野外区');
  const sewerRescanStat = {
    ...sewerStat,
    事件: { 任务情报板: { ...sewerStat.事件.任务情报板, 待重扫: { 消息数: '1', 花费FP: 100 } } },
  };
  const sewerRescanUpd = renderEjs(sewerRescanStat, { source: updTpl, chat: chatStroll });
  assert.doesNotMatch(sewerRescanUpd, /野外轻模式/, '城内下水道手动重扫必须走常规城镇重扫，不切野外轻模式');

  // 野外暂停自动生成时，已接取剧情任务搁置 advance 仍照常触发
  const wildAdvStat = {
    世界: { 地点: '无尽树海-永寂雷林', 时间: '复兴纪元488年-6月-28日-12:00' },
    任务列表: { '跨城追缉': { 状态: '进行中', 进展: '[复兴纪元488年-6月-20日] 刚出发。' } },
    事件: {
      任务情报板: {
        区域键: '雾晶港',
        区域: '雾晶港',
        更新日: '复兴纪元488年-6月-20日',
        列表: [
          { id: 'q1', 类别: '剧情任务', 等级: 'B', 标题: '跨城追缉', 更新日: '复兴纪元488年-6月-20日', 真相: '【拼图寻踪】[核实真伪] 暗线追踪。', 预期收益: ['秘宝 ×1', '素材 ×1', '凭证 ×1', '金币 ×20', '药水 ×1', '人情 ×1'] },
        ],
      },
    },
  };
  const wildAdvUpd = renderEjs(wildAdvStat, { source: updTpl, chat: chatStroll, geoData: officialGeo });
  assert.match(wildAdvUpd, /剧情任务搁置演进/, '野外冻结期间已接剧情任务 advance 照常生效');

  // 5) 前端免费探索（选 B：跨入新野外区首次 0 FP 且不占每日次数；二次同区回归常规收费/CD）+ staleRegion 对齐
  const qbWildFrozen = questBoardState(wildFrozenStat, { geoData: officialGeo, floor: 1, chatCount: 1, nullCore: false });
  assert.equal(qbWildFrozen.isWildRegion, true);
  assert.equal(qbWildFrozen.isIsolatedLoc, true);
  assert.equal(qbWildFrozen.wildFrozen, true);
  assert.equal(qbWildFrozen.wildFreeExplore, true);
  assert.equal(qbWildFrozen.items.every((it) => it.staleRegion === false), true, '野外暂留原城板时不得给原城未接委托打 staleRegion');

  // 仅 20 FP（不足 100 FP）也能发起野外首次免费探索，且不扣 FP、不动上次重扫日
  const freeExploreRes = requestQuestRescan(wildFrozenStat, 1, 1, { nullCore: false, geoData: officialGeo });
  assert.ok(freeExploreRes.stat && !freeExploreRes.error, '新野外区首次探索应免 FP');
  assert.equal(freeExploreRes.stat['命运点数'], 20, '免费野外探索不得扣除 FP');
  assert.equal(freeExploreRes.stat.事件.任务情报板.待重扫['野外免费探索'], true);
  assert.equal(freeExploreRes.stat.事件.任务情报板['上次重扫日'], undefined);

  // 取消野外免费探索：不退 100 FP、不动上次重扫日
  const cancelFreeRes = cancelQuestRescan(freeExploreRes.stat, 1, 1, { nullCore: false });
  assert.ok(cancelFreeRes.stat && !cancelFreeRes.error);
  assert.equal(cancelFreeRes.stat['命运点数'], 20, '取消免费野外探索不得误退 FP');
  assert.equal(cancelFreeRes.stat.事件.任务情报板.待重扫, undefined);

  // null核心今日已重扫过城里板子，跨入新野外区依然可以免费探索，且不覆写上次重扫日；取消也不清空今日已重扫日
  const nullCoreTodayStat = {
    ...wildFrozenStat,
    事件: { 任务情报板: { ...wildFrozenStat.事件.任务情报板, 上次重扫日: '复兴纪元488年-6月-24日' } },
  };
  const nullFreeRes = requestQuestRescan(nullCoreTodayStat, 1, 1, { nullCore: true, geoData: officialGeo });
  assert.ok(nullFreeRes.stat && !nullFreeRes.error, 'null核心今日已重扫过城镇后，跨入新野外区仍可免费探索');
  assert.equal(nullFreeRes.stat.事件.任务情报板['上次重扫日'], '复兴纪元488年-6月-24日');
  const nullCancelRes = cancelQuestRescan(nullFreeRes.stat, 1, 1, { nullCore: true });
  assert.equal(nullCancelRes.stat.事件.任务情报板['上次重扫日'], '复兴纪元488年-6月-24日', '取消野外免费探索不得清空原城镇今日已重扫日');

  // 开局直接出生在野外无板区也支持免费探索（即使没有世界时间）
  const wildNoTimeStat = { 世界: { 地点: '无尽树海-永寂雷林', 时间: '' }, 事件: {} };
  const qbWildEmpty = questBoardState(wildNoTimeStat, { geoData: officialGeo, nullCore: true });
  assert.equal(qbWildEmpty.wildFreeExplore, true);
  assert.equal(qbWildEmpty.wildFrozen, false);
  const emptyExploreRes = requestQuestRescan(wildNoTimeStat, 1, 1, { nullCore: true, geoData: officialGeo });
  assert.ok(emptyExploreRes.stat && !emptyExploreRes.error, '开局在野外无世界时间时也允许免费探索');

  // 6) 野外轻模式生成模板断言（含提示词审校定稿反回潮断言）
  const wildExploreStat = {
    ...freeExploreRes.stat,
    事件: {
      ...freeExploreRes.stat.事件,
      冒险者扩展: { 冒险者等级: 'B级', 团队系统: { 模式: '个人' } },
    },
  };
  const wildExplorePlot = renderEjs(wildExploreStat, { source: plotTpl, chat: chatStroll, geoData: officialGeo });
  const wildExploreUpd = renderEjs(wildExploreStat, { source: updTpl, chat: chatStroll, geoData: officialGeo });
  assert.match(wildExplorePlot, /已启动野外区域机遇探索/);
  assert.match(wildExploreUpd, /野外探索配额（共 2~3 条，全部非公开、无固定报酬/);
  assert.match(wildExploreUpd, /1~2 条 `本地主线`（D~S 级薄引子，供 <user> 介入后原地长成多节点中长篇探索）\+ 1~2 条 `支线任务`（D~B 级单点闭环探索机遇）/);
  assert.match(wildExploreUpd, /省略 `预期收益` 字段/);
  assert.match(wildExploreUpd, /写入 1~2 条环境、异象或势力盘踞现状词条/);
  assert.match(wildExploreUpd, /已启动当前野外区域机遇探索（免费）/);
  assert.doesNotMatch(wildExploreUpd, /应先写满 3 条常驻词条/, '野外轻模式限时词条不得与 1~2 条上限冲突');
  assert.doesNotMatch(wildExploreUpd, /稀缺伏笔槽/, '野外轻模式不得悬空引用稀缺伏笔槽');
  assert.doesNotMatch(wildExploreUpd, /本轮剧情推荐/, '野外轻模式不强凑跨城剧情推荐');
  assert.doesNotMatch(wildExploreUpd, /调查或狩猎/, '野外轻模式方式不得含触发公开分类的狩猎');
  assert.doesNotMatch(wildExploreUpd, /冒险者公会档案参考/, '野外轻模式全部非公开，不注入公会公开委托档案参考');

  // 7) 野外自刷板落地后：同野外区二次洗板回归常规 100 FP / 每日 1 次 + 仅解除在板可接目录静音（竞速/见闻/借板仍隔绝）
  const wildSelfBoardStat = {
    世界: { 地点: '无尽树海-永寂雷林', 时间: '复兴纪元488年-6月-24日-15:00' },
    命运点数: 20,
    任务列表: { '竞速夺宝': { 状态: '进行中', 进展: '[复兴纪元488年-6月-20日] 出发。' } },
    事件: {
      冒险者扩展: { 冒险者等级: 'A级', 团队系统: { 模式: '个人' } },
      任务情报板: {
        区域键: 'eternal_silent_forest',
        区域: '永寂雷林',
        更新日: '复兴纪元488年-6月-24日',
        竞速暂存: { q_race: { 标题: '竞速夺宝', 最近演化日: '复兴纪元488年-6月-23日', 待失效: [3], 待揭晓风声: '对手已抢先抵达雷林外围' } },
        列表: [
          { id: 'q_race', 类别: '剧情任务', 等级: 'A', 标题: '竞速夺宝', 方式: '探索', 真相: '【多方竞速】双雄竞逐。', 更新日: '复兴纪元488年-6月-20日', 预期收益: ['雷核 ×1', '结晶 ×1', '古卷 ×1', '金币 ×50', '药剂 ×1', '线索 ×1'] },
          { id: 'w1', 类别: '本地主线', 等级: 'A', 标题: '古雷树残骸异动', 方式: '异象', 引导: '树冠下残存电弧裂痕', 地点: '永寂雷林', 摘要: '雷林深处古树残骸周期性放电', 预期收益: ['雷晶核心 ×1', '古木枝 ×1', '魔石 ×3'] },
          { id: 'w2', 类别: '支线任务', 等级: 'B', 标题: '失落探险队遗物', 方式: '探索', 引导: '焦黑岩壁旁的破损行囊', 地点: '永寂雷林', 摘要: '沿途遗留的探险笔记指向附近山洞', 预期收益: ['旧护符 ×1', '补给包 ×1'] },
        ],
      },
    },
  };
  const qbWildSelf = questBoardState(wildSelfBoardStat, { geoData: officialGeo, floor: 1, chatCount: 1, nullCore: false });
  assert.equal(qbWildSelf.wildFreeExplore, false, '同野外区二次洗板不再免单');
  assert.equal(qbWildSelf.wildFrozen, false);
  const secondRescanErr = requestQuestRescan(wildSelfBoardStat, 1, 1, { nullCore: false, geoData: officialGeo });
  assert.ok(secondRescanErr.error && /命运点数不足/.test(secondRescanErr.error), '同野外区二次洗板应正常校验 100 FP');

  const wildSelfPlot = renderEjs(wildSelfBoardStat, { source: plotTpl, chat: [{ is_user: true, mes: '查看委托板有什么任务，继续在雷林探路。' }], geoData: officialGeo });
  const wildSelfUpd = renderEjs(wildSelfBoardStat, { source: updTpl, chat: chatStroll, geoData: officialGeo });
  assert.match(wildSelfPlot, /在板可接（当前野外区域机遇，仅面向 <user> 的常规探索，.*都是非公开项，禁止写成公告板张贴，探索途中按剧情自然察觉痕迹或遭遇/);
  assert.match(wildSelfPlot, /实力明显高于板上等级的同伴或高阶队伍可按自身层级应对高阶威胁或独立事务，不强行安排他们接取板上低阶条目；突发遭遇或同伴私事也可另起任务/);
  assert.doesNotMatch(wildSelfPlot, /均为非公开/, '严禁半文言词「均」回潮');
  assert.match(wildSelfPlot, /古雷树残骸异动/, '野外自刷板在板目录应解除静音展示机遇');
  assert.match(wildSelfPlot, /隔绝留白:/, '解静范围不得波及【多方竞速】隔绝暂存');
  assert.doesNotMatch(wildSelfPlot, /冒险者公会联动:|\[GuildBoard\]/, '野外自刷板仍禁止冒险者公会借板');
  assert.doesNotMatch(wildSelfUpd, /旅途见闻:/, '野外自刷板仍暂停旅途见闻');

  // 8) 走出野外进入无尽树海内的文明哨站 → 自动恢复常规 relocate
  const enterOutpostStat = {
    ...wildSelfBoardStat,
    世界: { 地点: '无尽树海-文明哨站', 时间: '复兴纪元488年-6月-25日-09:00' },
  };
  const enterOutpostUpd = renderEjs(enterOutpostStat, { source: updTpl, chat: chatStroll, geoData: officialGeo });
  assert.match(enterOutpostUpd, /已跨区域迁入「文明哨站」（原「永寂雷林」）/, '进入无尽树海内的文明哨站应正常触发自动 relocate');

  // 9) 野外临时营地不分裂 + 野外固定信息据点例外 + 图谱聚落标签在 isIsolatedLoc 对齐
  const wildTempCampLoc = '无尽树海-永寂雷林-临时营地';
  const wildTempCampReg = resolveRegionText(wildTempCampLoc, officialGeo);
  assert.equal(isWildRegion(wildTempCampReg, officialGeo), true, '永寂雷林-临时营地解析区应为野外');
  assert.equal(isIsolatedLoc(wildTempCampLoc, wildTempCampReg, officialGeo), true, '永寂雷林-临时营地不得因末段「营地」分裂为非隔绝');
  const wildTempCampStat = {
    ...wildSelfBoardStat,
    世界: { 地点: wildTempCampLoc, 时间: '复兴纪元488年-6月-24日-18:00' },
  };
  const wildTempCampPlot = renderEjs(wildTempCampStat, { source: plotTpl, chat: [{ is_user: true, mes: '查看委托板有什么任务，在临时营地休整。' }], geoData: officialGeo });
  const wildTempCampUpd = renderEjs(wildTempCampStat, { source: updTpl, chat: chatStroll, geoData: officialGeo });
  assert.match(wildTempCampPlot, /隔绝留白:/, '野外临时营地仍应维持竞速风声隔绝');
  assert.doesNotMatch(wildTempCampPlot, /冒险者公会联动:|\[GuildBoard\]/, '野外临时营地不得借板冒险者公会');
  assert.doesNotMatch(wildTempCampUpd, /旅途见闻:/, '野外临时营地仍应暂停旅途见闻');

  const wildHuntHallLoc = '兽族联盟-风泣雪原-狩猎行会';
  const wildHuntHallReg = resolveRegionText(wildHuntHallLoc, officialGeo);
  assert.equal(isWildRegion(wildHuntHallReg, officialGeo), true, '风泣雪原-狩猎行会区域本身仍为野外区');
  assert.equal(isIsolatedLoc(wildHuntHallLoc, wildHuntHallReg, officialGeo), false, '野外固定狩猎行会分部不视为信息隔绝');

  const customCityGeo = {
    places: [
      ...officialGeo.places,
      { id: 'desert_avalonia', name: '阿瓦隆尼亚', parent: 'red_gold_desert', labels: ['大型城邦'], is_geographic: true },
    ],
  };
  const desertCityLoc = '赤金沙海-阿瓦隆尼亚';
  const desertCityReg = resolveRegionText(desertCityLoc, customCityGeo);
  assert.equal(isWildRegion(desertCityReg, customCityGeo), false, '带图谱聚落标签的新西幻音译主城应否决为非野外');
  assert.equal(isIsolatedLoc(desertCityLoc, desertCityReg, customCityGeo), false, '带图谱聚落标签的新西幻音译主城不得因上级赤金沙海误判为隔绝');
  const desertCityUpd = renderEjs(
    { ...wildSelfBoardStat, 世界: { 地点: desertCityLoc, 时间: '复兴纪元488年-6月-25日-10:00' } },
    { source: updTpl, chat: chatStroll, geoData: customCityGeo },
  );
  assert.match(desertCityUpd, /已跨区域迁入「阿瓦隆尼亚」（原「永寂雷林」）/, '图谱聚落标签新主城在世界书端同样应触发自动 relocate');

  // 10) 野外轻模式全立场无城镇冲突 + 池内野外优先且绝不越权复活禁用骨架 + 去城镇化转译
  for (const stanceVal of ['常规秩序', '地下与反派', '随人设自动']) {
    const stanceStat = {
      ...wildExploreStat,
      事件: {
        ...wildExploreStat.事件,
        任务情报板: {
          ...wildExploreStat.事件.任务情报板,
          行动立场: stanceVal,
        },
      },
    };
    const stanceUpd = renderEjs(stanceStat, { source: updTpl, chat: chatStroll, geoData: officialGeo });
    assert.doesNotMatch(stanceUpd, /以城镇明面委托为主|公开告示|守城维稳类委托|从当前驻地现有|本地公告板才可|｜公开（委托\/悬赏）|｜公开或非公开/, `野外轻模式（${stanceVal}）不得残存城镇公告板冲突指令`);
    if (stanceVal === '常规秩序') {
      assert.doesNotMatch(stanceUpd, /掠夺机遇/, '野外轻模式守序立场下外部事件隔离不得出现掠夺机遇');
    }
    const guideDescHits = stanceUpd.match(/写环境痕迹、实地目击、遗留线索或区域异动/g) || [];
    assert.equal(guideDescHits.length, 1, `野外轻模式（${stanceVal}）中「引导」字段说明不得跨行重复`);
    assert.match(stanceUpd, /按上方立场视角覆盖野外活人势力、魔物巢穴、失落遗迹与生态异象/, `野外轻模式（${stanceVal}）应含野外生态与活人势力覆盖说明`);
    assert.doesNotMatch(stanceUpd, /本轮本地主线推荐|骨架与词条:/, `v3.20.0 野外轻模式（${stanceVal}）不再输出旧骨架推荐行`);
  }

  // 野外轻模式偏好与停用声明：自定义偏好停用战斗/探索时，世界书严格声明停用方向而不越权覆盖
  const townOnlyPrefStat = {
    ...wildExploreStat,
    事件: {
      ...wildExploreStat.事件,
      任务情报板: {
        ...wildExploreStat.事件.任务情报板,
        生成偏好: {
          版本: 2,
          大类: { combat: 'off', explore: 'off', craft: 'normal', mystery: 'normal' },
          禁用骨架: ['珍稀采集', '活体驯养', '拼图寻踪', '悬疑反转'],
        },
      },
    },
  };
  const townOnlyPrefUpd = renderEjs(townOnlyPrefStat, { source: updTpl, chat: chatStroll, geoData: officialGeo });
  assert.match(townOnlyPrefUpd, /当前已停用「战斗对抗、探索守防」风格/, '野外轻模式应如实反映玩家停用的大类');
  assert.doesNotMatch(townOnlyPrefUpd, /偏好「战斗对抗」|偏好「探索守防」/, '绝不可越权复活玩家停用的大类偏好');

  // 10b) 野外 4 立场活人生态分流：配对抽签、strictStance 反派隔离、机遇探索跳过活人种子与精准门控防爆装并账
  const wildLivingTexts = new Set(QUEST_WILD_SEEDS.filter((s) => s.living).map((s) => s.text));
  const wildEnvTexts = new Set(QUEST_WILD_SEEDS.filter((s) => !s.living).map((s) => s.text));
  const wildStrictUwTexts = new Set(QUEST_WILD_SEEDS.filter((s) => s.strictStance && s.stance === 'underworld').map((s) => s.text));
  const wildAllUwTexts = new Set(QUEST_WILD_SEEDS.filter((s) => s.stance === 'underworld').map((s) => s.text));
  const extractSparkSeeds = (out) => {
    const line = (out.match(/题材破框:[^\n]+/) || [''])[0];
    return [...line.matchAll(/「([^」]+)」/g)].map((m) => m[1]);
  };
  let uwHitStrictCount = 0;
  for (let d = 1; d <= 12; d += 1) {
    const dayTime = `复兴纪元488年-8月-${d}日-12:00`;
    // auto 立场：1 活人 + 1 生态配对，严禁泄露 strictStance 直球作恶种子
    const autoUpd = renderEjs({
      ...wildExploreStat,
      世界: { ...wildExploreStat.世界, 时间: dayTime },
      事件: { ...wildExploreStat.事件, 任务情报板: { ...wildExploreStat.事件.任务情报板, 行动立场: 'auto' } },
    }, { source: updTpl, chat: chatStroll, geoData: officialGeo });
    const autoSeeds = extractSparkSeeds(autoUpd);
    assert.equal(autoSeeds.length, 2, `auto 野外第 ${d} 组应抽出 2 条种子`);
    assert.equal(autoSeeds.filter((t) => wildLivingTexts.has(t)).length, 1, `auto 野外第 ${d} 组应配对 1 条活人种子`);
    assert.equal(autoSeeds.filter((t) => wildEnvTexts.has(t)).length, 1, `auto 野外第 ${d} 组应配对 1 条生态/古迹种子`);
    assert.ok(autoSeeds.every((t) => !wildStrictUwTexts.has(t)), `auto 野外不得抽出 strictStance 直球作恶种子：${autoSeeds.join('、')}`);
    assert.match(autoUpd, /低阶普通武器防具按损毁残件处理；移交潜逃通缉犯给当地卫队可按当地规矩另领通缉赏金/, '非机遇野外建板应注入低阶兵甲残件与通缉犯另领赏金松绑规则');
    assert.match(autoUpd, /写明具体匪帮据点、逃犯踪迹、遇险路段、魔物巢穴、古迹或待查物件/, '非机遇野外薄引子标题应覆盖活人据点与生态古迹，不硬催深层秘藏');
    assert.doesNotMatch(autoUpd, /只结差额|不重复发满额赏金|合并计入该 1 批核心收获/, '不得出现以搜身为由克扣通缉赏金的生硬规则');
    assert.doesNotMatch(autoUpd, /平实交代高宝藏地点特征/, '非机遇野外摘要模板应解除高宝藏地点强锚定');
    assert.doesNotMatch(autoUpd, /流寇|兵甲|车驾|黑吃黑|驮队|火并/, '野外提示词与种子不得残留中式古风或江湖口语');

    // order 立场：1 活人 + 1 生态配对，绝不出 underworld 种子
    const orderUpd = renderEjs({
      ...wildExploreStat,
      世界: { ...wildExploreStat.世界, 时间: dayTime },
      事件: { ...wildExploreStat.事件, 任务情报板: { ...wildExploreStat.事件.任务情报板, 行动立场: 'order' } },
    }, { source: updTpl, chat: chatStroll, geoData: officialGeo });
    const orderSeeds = extractSparkSeeds(orderUpd);
    assert.equal(orderSeeds.length, 2, `order 野外第 ${d} 组应抽出 2 条种子`);
    assert.equal(orderSeeds.filter((t) => wildLivingTexts.has(t)).length, 1, `order 野外第 ${d} 组应配对 1 条活人种子`);
    assert.equal(orderSeeds.filter((t) => wildEnvTexts.has(t)).length, 1, `order 野外第 ${d} 组应配对 1 条生态/古迹种子`);
    assert.ok(orderSeeds.every((t) => !wildAllUwTexts.has(t)), `order 野外不得抽出地下/反派种子：${orderSeeds.join('、')}`);
    assert.match(orderUpd, /拦路匪帮、匪帮营地、潜逃通缉犯、遇险商队/);

    // underworld 立场：必含 1 条反派活人种子 + 1 条生态种子，视角含真作恶掠夺
    const uwUpd = renderEjs({
      ...wildExploreStat,
      世界: { ...wildExploreStat.世界, 时间: dayTime },
      事件: { ...wildExploreStat.事件, 任务情报板: { ...wildExploreStat.事件.任务情报板, 行动立场: 'underworld' } },
    }, { source: updTpl, chat: chatStroll, geoData: officialGeo });
    const uwSeeds = extractSparkSeeds(uwUpd);
    assert.equal(uwSeeds.filter((t) => wildAllUwTexts.has(t)).length, 1, `underworld 野外第 ${d} 组应优先抽出 1 条地下/反派种子`);
    assert.equal(uwSeeds.filter((t) => wildEnvTexts.has(t)).length, 1, `underworld 野外第 ${d} 组应配对 1 条生态/古迹种子`);
    if (uwSeeds.some((t) => wildStrictUwTexts.has(t))) uwHitStrictCount += 1;
    assert.match(uwUpd, /劫掠商队与贵族车队、伏击满载而归的冒险小队、捕猎黑市活体或禁术实验体/);

    // opportunity 立场野外：0 活人种子、保留纯寻宝探索文案、不注入活人防爆装规则
    const oppWildUpd = renderEjs({
      ...wildExploreStat,
      世界: { ...wildExploreStat.世界, 时间: dayTime },
      事件: { ...wildExploreStat.事件, 任务情报板: { ...wildExploreStat.事件.任务情报板, 行动立场: 'opportunity' } },
    }, { source: updTpl, chat: chatStroll, geoData: officialGeo });
    const oppWildSeeds = extractSparkSeeds(oppWildUpd);
    assert.equal(oppWildSeeds.length, 2, `opportunity 野外第 ${d} 组应抽出 2 条种子`);
    assert.ok(oppWildSeeds.every((t) => !wildLivingTexts.has(t)), `opportunity 野外不得抽出活人种子：${oppWildSeeds.join('、')}`);
    assert.match(oppWildUpd, /写明具体古迹、巢穴、秘藏地点、奇幻异象或待查物件/);
    assert.match(oppWildUpd, /突出「外围探察→深入险境→核心秘藏」的探索层次/, 'opportunity 野外应保留三层秘藏探索层次指引');
    assert.doesNotMatch(oppWildUpd, /低阶普通武器防具按损毁残件处理/, 'opportunity 野外不应注入活人防爆装规则');
  }
  assert.ok(uwHitStrictCount >= 1, 'underworld 野外 12 组抽签中应命中直球作恶种子');

  // 城镇机遇极端禁用 fallback 借用野外种子时，亦不得混入 living 活人种子
  const townOppFallbackUpd = renderEjs({
    世界: { 地点: '风车镇-广场', 时间: '复兴纪元488年-8月-15日-10:00' },
    事件: {
      任务情报板: {
        行动立场: 'opportunity',
        生成偏好: { 版本: 2, 大类: { explore: 'off', craft: 'off', combat: 'off', mystery: 'off' } },
        列表: [],
      },
    },
  }, { source: updTpl, chat: chatStroll, geoData: officialGeo });
  const townOppFallbackSeeds = extractSparkSeeds(townOppFallbackUpd);
  assert.equal(townOppFallbackSeeds.length, 2, '城镇机遇 fallback 须实际抽出 2 条种子（防止空数组假阳性）');
  assert.ok(townOppFallbackSeeds.every((t) => !wildLivingTexts.has(t)), `城镇机遇 fallback 不得抽到活人种子：${townOppFallbackSeeds.join('、')}`);

  // 极端偏好（关闭 combat 或关闭 combat+explore）下，野外配对抽签仍稳定抽满 2 条、无重复且守住 stance 隔离
  for (const [stName, badSet] of [['auto', wildStrictUwTexts], ['order', wildAllUwTexts], ['underworld', new Set()]]) {
    for (const offGroups of [{ combat: 'off' }, { combat: 'off', explore: 'off' }]) {
      const degUpd = renderEjs({
        ...wildExploreStat,
        世界: { ...wildExploreStat.世界, 时间: '复兴纪元488年-8月-18日-12:00' },
        事件: {
          ...wildExploreStat.事件,
          任务情报板: {
            ...wildExploreStat.事件.任务情报板,
            行动立场: stName,
            生成偏好: { 版本: 2, 大类: offGroups },
          },
        },
      }, { source: updTpl, chat: chatStroll, geoData: officialGeo });
      const degSeeds = extractSparkSeeds(degUpd);
      assert.equal(degSeeds.length, 2, `${stName} 关闭 ${Object.keys(offGroups).join('+')} 时野外仍应抽满 2 条种子`);
      assert.equal(new Set(degSeeds).size, 2, `${stName} 降级抽签不得重复抽出同一条种子`);
      assert.ok(degSeeds.every((t) => !badSet.has(t)), `${stName} 降级抽签不得泄露越界种子：${degSeeds.join('、')}`);
    }
  }

  // 野外仅保留单骨架（断后掩护）时 combat 大类仍有效；禁用全部 combat 骨架时同步声明停用战斗对抗
  const wildRearguardOnlyStat = {
    ...wildExploreStat,
    事件: {
      ...wildExploreStat.事件,
      任务情报板: {
        ...wildExploreStat.事件.任务情报板,
        行动立场: 'order',
        生成偏好: {
          版本: 2,
          大类: { explore: 'off', craft: 'off', mystery: 'off' },
          禁用骨架: ['正面强攻', '悬赏狩猎', '围点打援', '斩首行动'],
        },
      },
    },
  };
  const wildRearguardUpd = renderEjs(wildRearguardOnlyStat, { source: updTpl, chat: chatStroll, geoData: officialGeo });
  assert.doesNotMatch(wildRearguardUpd, /已停用「[^」]*战斗对抗/, '仅剩「断后掩护」时 combat 大类仍属可用，不应被误判停用');
  const wildAllCombatDisabledUpd = renderEjs({
    ...wildExploreStat,
    事件: {
      ...wildExploreStat.事件,
      任务情报板: {
        ...wildExploreStat.事件.任务情报板,
        行动立场: 'order',
        生成偏好: {
          版本: 2,
          大类: { explore: 'off', craft: 'off', mystery: 'off' },
          禁用骨架: ['正面强攻', '悬赏狩猎', '围点打援', '斩首行动', '断后掩护'],
        },
      },
    },
  }, { source: updTpl, chat: chatStroll, geoData: officialGeo });
  assert.match(wildAllCombatDisabledUpd, /已停用「战斗对抗/, '禁用全部战斗骨架后应同步声明停用战斗对抗风格');

  // 活跃自由探索的精准词面门控：纯魔物/无主营地 0 注入，流寇/通缉犯/冒险者小队精准注入，携带活人任务进城镇机遇 relocate 不丢并账规则
  const freeCaveActiveStat = {
    世界: { 地点: '无尽树海-永寂雷林-雷击岩洞', 时间: '复兴纪元488年-8月-16日-10:00' },
    任务列表: { '雷击岩洞的无主营地': { 状态: '进行中', 进展: '探索废弃矿场旁的无主营地与雷晶洞穴' } },
    事件: {
      任务情报板: {
        区域键: '无尽树海-永寂雷林',
        区域: '永寂雷林',
        更新日: '复兴纪元488年-8月-16日',
        列表: [{ id: 'w1', 类别: '支线任务', 等级: 'C', 标题: '雷击岩洞的无主营地', 方式: '探索', 摘要: '废弃矿场旁的无主营地留有未知符文与蓝光晶簇。' }],
      },
    },
  };
  const freeCavePlot = renderEjs(freeCaveActiveStat, { source: plotTpl, chat: chatStroll, geoData: officialGeo });
  const freeCaveUpd = renderEjs(freeCaveActiveStat, { source: updTpl, chat: chatStroll, geoData: officialGeo });
  assert.doesNotMatch(freeCavePlot, /低阶普通武器防具按损毁残件处理/, '无主营地/废弃矿场纯探索剧情条不应误触发活人防爆装规则');
  assert.doesNotMatch(freeCaveUpd, /低阶普通武器防具按损毁残件处理/, '无主营地/废弃矿场纯探索更新条不应误触发活人防爆装规则');

  const freeBanditActiveStat = {
    世界: { 地点: '无尽树海-永寂雷林-古桥峡口', 时间: '复兴纪元488年-8月-16日-11:00' },
    任务列表: { '宿营的冒险者小队': { 状态: '进行中', 进展: '发现满载而归的冒险者小队与贵族车队踪迹' } },
    事件: {
      任务情报板: {
        区域键: '无尽树海-永寂雷林',
        区域: '永寂雷林',
        更新日: '复兴纪元488年-8月-16日',
        列表: [{ id: 'w2', 类别: '本地主线', 等级: 'B', 标题: '宿营的冒险者小队', 方式: '危机', 摘要: '一支满载遗迹战利品的冒险者小队正在荒野休整。', 真相: '【正面强攻】小队携带着刚出土的稀有古物。', 更新日: '复兴纪元488年-8月-16日' }],
      },
    },
  };
  const freeBanditPlot = renderEjs(freeBanditActiveStat, { source: plotTpl, chat: chatStroll, geoData: officialGeo });
  const freeBanditUpd = renderEjs(freeBanditActiveStat, { source: updTpl, chat: chatStroll, geoData: officialGeo });
  const freeBanditAll = renderEjs(freeBanditActiveStat, { source: ejsSource, chat: chatStroll, geoData: officialGeo });
  assert.match(freeBanditPlot, /低阶普通武器防具按损毁残件处理/, '冒险者小队活人目标剧情条应精准注入低阶兵甲残件规则');
  assert.match(freeBanditAll, /低阶普通武器防具按损毁残件处理/, '冒险者小队活人目标合并单条应精准注入低阶兵甲残件规则');
  assert.match(freeBanditUpd, /结案按剧情引导条的自然结算结果入库/, '双条目变量更新条应复用剧情引导条自然结算结果而不重复注水');

  // 携带野外通缉犯自由探索任务回到「机遇探索」城镇（触发 relocate 建板）：update 与合并单条均保留低阶武器防具残件规则且不克扣通缉赏金
  const carryWantedToOppTownStat = {
    世界: { 地点: '风车镇-南门', 时间: '复兴纪元488年-8月-17日-10:00' },
    任务列表: { '峡口盘踞的潜逃通缉犯': { 状态: '进行中', 进展: '已生擒潜逃通缉犯押回风车镇' } },
    事件: {
      任务情报板: {
        行动立场: 'opportunity',
        区域键: '无尽树海-永寂雷林',
        区域: '永寂雷林',
        更新日: '复兴纪元488年-8月-16日',
        列表: [{ id: 'w_want', 类别: '本地主线', 等级: 'B', 标题: '峡口盘踞的潜逃通缉犯', 方式: '危机', 摘要: '一伙劫匪与邻镇通缉犯在古桥峡口设卡拦路。', 真相: '【正面强攻】营地内囤积掠夺赃物。', 更新日: '复兴纪元488年-8月-16日' }],
      },
    },
  };
  const carryWantedOppUpd = renderEjs(carryWantedToOppTownStat, { source: updTpl, chat: chatStroll, geoData: officialGeo });
  const carryWantedOppAll = renderEjs(carryWantedToOppTownStat, { source: ejsSource, chat: chatStroll, geoData: officialGeo });
  assert.match(carryWantedOppUpd, /低阶普通武器防具按损毁残件处理/, '携带通缉犯任务迁入机遇探索城镇时，update 建板仍须保留低阶兵甲残件规则');
  assert.match(carryWantedOppAll, /低阶普通武器防具按损毁残件处理/, '携带通缉犯任务迁入机遇探索城镇时，合并单条建板仍须保留低阶兵甲残件规则');
  assert.doesNotMatch(carryWantedOppAll, /只结差额|不重复发满额赏金/, '移交卫队不应强制克扣通缉赏金');

  // 新旧混排（带预期收益旧任务 + 野外活人无预期收益任务）：plot/all 精准携带低阶兵甲残件规则，双条目 update 去重引用剧情引导条
  const mixedHumanStat = {
    世界: { 地点: '风车镇-南门', 时间: '复兴纪元488年-8月-17日-11:00' },
    任务列表: {
      '商行护送': { 状态: '进行中', 进展: '待交付' },
      '峡口盘踞的潜逃通缉犯': { 状态: '进行中', 进展: '已生擒通缉犯' },
    },
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        更新日: '复兴纪元488年-8月-17日',
        列表: [
          { id: 'q_old', 类别: '支线任务', 等级: 'C', 标题: '商行护送', 方式: '委托', 摘要: '商行护送药材。', 预期收益: ['银币 ×100', '绷带 ×2'] },
          { id: 'w_want', 类别: '本地主线', 等级: 'B', 标题: '峡口盘踞的潜逃通缉犯', 方式: '危机', 摘要: '一伙劫匪与邻镇通缉犯在古桥峡口设卡拦路。', 真相: '【正面强攻】营地内囤积掠夺赃物。', 更新日: '复兴纪元488年-8月-16日' },
        ],
      },
    },
  };
  const mixedHumanPlot = renderEjs(mixedHumanStat, { source: plotTpl, chat: chatStroll, geoData: officialGeo });
  const mixedHumanUpd = renderEjs(mixedHumanStat, { source: updTpl, chat: chatStroll, geoData: officialGeo });
  const mixedHumanAll = renderEjs(mixedHumanStat, { source: ejsSource, chat: chatStroll, geoData: officialGeo });
  assert.match(mixedHumanPlot, /低阶普通武器防具按损毁残件处理/, '新旧混排剧情条应携带低阶兵甲残件规则');
  assert.match(mixedHumanAll, /低阶普通武器防具按损毁残件处理/, '新旧混排合并单条应携带低阶兵甲残件规则');
  assert.match(mixedHumanUpd, /低阶普通武器防具按损毁残件处理/, '新旧混排补空更新条应携带低阶兵甲残件规则');

  // 11) 预约野外免费探索后未消费即离开野外进入城镇（_qbDropStaleWildExplore）
  // 11a) 迁入新城镇（文明哨站）：降级为常规 relocate（保留未接剧情任务）+ 清理过期探索标记
  const staleExploreRelocateStat = {
    ...freeExploreRes.stat,
    世界: { 地点: '无尽树海-文明哨站', 时间: '复兴纪元488年-6月-25日-08:00' },
    事件: {
      ...freeExploreRes.stat.事件,
      任务情报板: {
        ...freeExploreRes.stat.事件.任务情报板,
        列表: [
          ...freeExploreRes.stat.事件.任务情报板.列表,
          { id: 'q_story_keep', 类别: '剧情任务', 等级: 'B', 标题: '雾港失踪商船', 方式: '调查', 引导: '港口总务处档案', 地点: '雾晶港', 摘要: '商船在雾海失踪', 更新日: '复兴纪元488年-6月-20日', 真相: '【拼图寻踪】[核实真伪] 暗线。', 预期收益: ['海图 ×1', '罗盘 ×1', '凭证 ×1', '金币 ×20', '药水 ×1', '人情 ×1'] },
        ],
      },
    },
  };
  const staleExploreRelocateUpd = renderEjs(staleExploreRelocateStat, { source: updTpl, chat: chatStroll, geoData: officialGeo });
  assert.match(staleExploreRelocateUpd, /已跨区域迁入「文明哨站」（原「雾晶港」）/, '离开野外进入新城镇时过期探索应降级为常规 relocate');
  assert.match(staleExploreRelocateUpd, /雾港失踪商船/, '降级为 relocate 后应保留原板未接剧情任务');
  assert.match(staleExploreRelocateUpd, /已离开野外，同步移除过期探索标记：`\{ "op": "remove", "path": "\/事件\/任务情报板\/待重扫" \}`/);
  assert.doesNotMatch(staleExploreRelocateUpd, /野外轻模式|已启动地区情报重扫/, '过期野外免费探索不得在城镇触发重扫或野外轻模式');

  // 11b) 回到原板所在城镇（雾晶港，maintain 模式）：不触发 rescan，且仍移除过期探索标记（不跳过写入）
  const staleExploreBackHomeStat = {
    ...freeExploreRes.stat,
    世界: { 地点: '阿斯塔利亚大陆-雾晶港', 时间: '复兴纪元488年-6月-25日-09:00' },
    事件: {
      ...freeExploreRes.stat.事件,
      任务情报板: {
        ...freeExploreRes.stat.事件.任务情报板,
        列表: [
          ...freeExploreRes.stat.事件.任务情报板.列表,
          { id: 'q2', 类别: '支线任务', 等级: 'D', 标题: '码头清点', 方式: '委托', 地点: '雾晶港', 摘要: '清点货箱', 预期收益: ['银币 ×10', '药水 ×1'] },
          { id: 'q3', 类别: '支线任务', 等级: 'D', 标题: '修补缆绳', 方式: '委托', 地点: '雾晶港', 摘要: '修补旧缆绳', 预期收益: ['银币 ×10', '补给 ×1'] },
        ],
      },
    },
  };
  const staleExploreBackHomeUpd = renderEjs(staleExploreBackHomeStat, { source: updTpl, chat: chatStroll, geoData: officialGeo });
  assert.match(staleExploreBackHomeUpd, /同区域常规停留：/);
  assert.match(staleExploreBackHomeUpd, /已离开野外，同步移除过期探索标记：`\{ "op": "remove", "path": "\/事件\/任务情报板\/待重扫" \}`/);
  assert.match(staleExploreBackHomeUpd, /并按上方路径移除过期野外探索标记/);
  assert.doesNotMatch(staleExploreBackHomeUpd, /跳过写入任务情报板/, '存在待移除的过期野外探索标记时不得提示跳过写入');
  assert.doesNotMatch(staleExploreBackHomeUpd, /野外轻模式|已启动地区情报重扫/);
  const staleExploreBackHomePlot = renderEjs(staleExploreBackHomeStat, { source: plotTpl, chat: chatStroll, geoData: officialGeo });
  assert.doesNotMatch(staleExploreBackHomePlot, /已启动野外区域机遇探索|已启动地区情报重扫/, 'plot 条不得对已失效野外探索标记输出探索提示');

  // 11c) 开局无板野外点免费探索 → 取消应清理空壳对象；若未取消直接走入城内下水道（空壳 + 弃标）不得命令建板；若走入城镇则降级为 init
  const cancelEmptyExplore = cancelQuestRescan(emptyExploreRes.stat, 1, 1, { nullCore: true });
  assert.ok(cancelEmptyExplore.stat && !cancelEmptyExplore.error);
  assert.equal(cancelEmptyExplore.stat.事件.任务情报板, undefined, '开局无板取消野外免费探索后应清理空壳任务情报板');
  const staleEmptyToSewerStat = {
    ...emptyExploreRes.stat,
    世界: { 地点: '银月城-下水道', 时间: '复兴纪元488年-6月-25日-11:00' },
  };
  const staleEmptyToSewerUpd = renderEjs(staleEmptyToSewerStat, { source: updTpl, chat: chatStroll, geoData: officialGeo });
  assert.match(staleEmptyToSewerUpd, /隔绝环境常规停留（尚未初始化，离开隔绝环境前暂缓自动初始化）：/);
  assert.match(staleEmptyToSewerUpd, /已离开野外，同步移除过期探索标记：`\{ "op": "remove", "path": "\/事件\/任务情报板\/待重扫" \}`/);
  assert.doesNotMatch(staleEmptyToSewerUpd, /分别用 `insert` 写入|区域访问日|生成规格/, '空壳板弃标进入下水道仅移除过期标记，不得诱发建板');
  const staleEmptyToTownStat = {
    ...emptyExploreRes.stat,
    世界: { 地点: '无尽树海-文明哨站', 时间: '复兴纪元488年-6月-25日-11:30' },
  };
  const staleEmptyToTownUpd = renderEjs(staleEmptyToTownStat, { source: updTpl, chat: chatStroll, geoData: officialGeo });
  assert.match(staleEmptyToTownUpd, /补建任务情报板基础字段（按上方路径逐键 `insert`）：/, '开局无板野外探索未消费直接进入城镇应降级为正常空壳补建 init');
  assert.doesNotMatch(staleEmptyToTownUpd, /野外轻模式|已启动地区情报重扫/);

  // 12) 一审高危-1回归：sameRegion / isDirectProvinceChild / needsProvinceRegionRefine 严禁跨越「野外父区 ↔ 文明子聚落」边界
  const provWildGeo = {
    places: [
      ...officialGeo.places,
      { id: 'exile_land', name: '放逐之地', parent: 'continent', labels: ['荒原', '中危区域'], is_geographic: true },
      { id: 'hidden_wind_pass', name: '隐风关', parent: 'exile_land', labels: ['关口'], is_geographic: true },
      { id: 'north_border', name: '北部边境带', parent: 'continent', labels: ['边境带', '高危区域'], is_geographic: true },
      { id: 'dawn_watch', name: '曙光瞭望', parent: 'north_border', labels: ['哨站', '要塞'], is_geographic: true },
      { id: 'cloud_basin', name: '云息盆地', parent: 'continent', labels: ['地块'], is_geographic: true },
      { id: 'white_radiance_city', name: '白曜城', parent: 'cloud_basin', labels: ['大型城邦'], is_geographic: true },
      { id: 'red_hill_prov', name: '红丘省', parent: 'continent', labels: ['行省'], is_geographic: true },
      { id: 'windmill_town', name: '风车镇', parent: 'red_hill_prov', labels: ['小镇'], is_geographic: true },
      { id: 'kalashlias', name: '卡拉什利亚斯', parent: 'continent', labels: ['兽族联盟', '草原'], is_geographic: true },
      { id: 'dragon_spine', name: '龙脊山脉', parent: 'kalashlias', labels: ['山脉', '高危区域'], is_geographic: true },
      { id: 'continent', name: '大陆', labels: ['大陆'], is_geographic: true },
      { id: 'kemosh', name: '克摩什大陆', parent: 'continent', labels: ['极危区域'], is_geographic: true },
    ],
  };
  const northBorderReg = resolveRegionText('大陆-北部边境带', provWildGeo);
  const dawnWatchReg = resolveRegionText('大陆-北部边境带-曙光瞭望', provWildGeo);
  assert.equal(isWildRegion(northBorderReg, provWildGeo), true);
  assert.equal(isWildRegion(dawnWatchReg, provWildGeo), false);
  // 城镇/哨站 → 野外父区：不得判为 sameRegion，必须进入野外冻结 + 免费探索，且不得把文明据点公开板解静当野外机遇
  assert.equal(sameRegion(northBorderReg, 'dawn_watch', '曙光瞭望', provWildGeo), false, '曙光瞭望板走出至野外父区北部边境带不得判为同区');
  assert.equal(sameRegion(resolveRegionText('大陆-放逐之地', provWildGeo), 'hidden_wind_pass', '隐风关', provWildGeo), false, '隐风关走出至野外父区放逐之地不得判为同区');
  const cityToWildParentStat = {
    世界: { 地点: '大陆-北部边境带', 时间: '复兴纪元488年-6月-25日-12:00' },
    命运点数: 10,
    事件: {
      任务情报板: {
        区域键: 'dawn_watch',
        区域: '曙光瞭望',
        更新日: '复兴纪元488年-6月-20日',
        列表: [
          { id: 'dw1', 类别: '本地主线', 等级: 'C', 标题: '哨站补给失窃', 方式: '委托', 引导: '哨站公告板', 地点: '曙光瞭望', 摘要: '追查军粮清单', 预期收益: ['银币 ×50', '凭证 ×1', '干粮 ×1'] },
        ],
      },
    },
  };
  const qbCityToWild = questBoardState(cityToWildParentStat, { geoData: provWildGeo, floor: 1, chatCount: 1, nullCore: false });
  assert.equal(qbCityToWild.wildFrozen, true, '带着曙光瞭望板走出进入北部边境带必须进入野外冻结态');
  assert.equal(qbCityToWild.wildFreeExplore, true, '带着曙光瞭望板走出进入北部边境带必须提供免费探索');
  const cityToWildPlot = renderEjs(cityToWildParentStat, { source: plotTpl, chat: chatStroll, geoData: provWildGeo });
  const cityToWildUpd = renderEjs(cityToWildParentStat, { source: updTpl, chat: chatStroll, geoData: provWildGeo });
  assert.doesNotMatch(cityToWildPlot, /当前野外区域机遇/, '带着曙光瞭望公开板进北部边境带不得解除静音冒充野外机遇');
  assert.match(cityToWildUpd, /野外冒险区常规停留（暂留「曙光瞭望」情报板）：/);

  // 野外父区自刷板 → 直属文明子聚落：不得判为 sameRegion，needsProvinceRegionRefine 必须返回 false，世界书正常触发 relocate
  assert.equal(sameRegion(dawnWatchReg, 'north_border', '北部边境带', provWildGeo), false, '北部边境带野外板进入曙光瞭望不得判为同区');
  assert.equal(isDirectProvinceChild(dawnWatchReg, 'north_border', '北部边境带', provWildGeo), false);
  const wildParentToCityStat = {
    世界: { 地点: '大陆-北部边境带-曙光瞭望', 时间: '复兴纪元488年-6月-25日-14:00' },
    事件: {
      任务情报板: {
        区域键: 'north_border',
        区域: '北部边境带',
        更新日: '复兴纪元488年-6月-25日',
        列表: [
          { id: 'nb1', 类别: '支线任务', 等级: 'C', 标题: '边境裂隙异动', 方式: '异象', 引导: '冰脊裂隙痕迹', 地点: '北部边境带', 摘要: '边境线外围出现异常魔力涡流', 预期收益: ['魔晶 ×2', '补给 ×1'] },
        ],
      },
    },
  };
  assert.equal(needsProvinceRegionRefine(wildParentToCityStat, { geoData: provWildGeo }), false, '野外父区自刷板进入直属哨站时禁止静默细化覆盖区域');
  const wildParentToCityUpd = renderEjs(wildParentToCityStat, { source: updTpl, chat: chatStroll, geoData: provWildGeo });
  assert.match(wildParentToCityUpd, /已跨区域迁入「曙光瞭望」（原「北部边境带」）/, '野外父区自刷板进入曙光瞭望应正常触发 relocate');

  // 文明省级/地块父区 → 直属文明子聚落（红丘省 → 风车镇、云息盆地[地块] → 白曜城）不受误伤，仍保持 sameRegion=true 与 needsProvinceRegionRefine=true
  const windmillReg = resolveRegionText('大陆-红丘省-风车镇', provWildGeo);
  const whiteCityReg = resolveRegionText('大陆-云息盆地-白曜城', provWildGeo);
  assert.equal(isWildRegion(resolveRegionText('大陆-云息盆地', provWildGeo), provWildGeo), false, '原版文明行政地块云息盆地不得误判为野外');
  assert.equal(sameRegion(whiteCityReg, 'cloud_basin', '云息盆地', provWildGeo), true, '文明地块云息盆地进入白曜城仍应保持同区延续');
  assert.equal(sameRegion(windmillReg, 'red_hill_prov', '红丘省', provWildGeo), true, '文明行省进入直属文明小镇仍应保持 sameRegion');
  assert.equal(
    needsProvinceRegionRefine(
      { 世界: { 地点: '大陆-红丘省-风车镇' }, 事件: { 任务情报板: { 区域键: 'red_hill_prov', 区域: '红丘省', 列表: [] } } },
      { geoData: provWildGeo },
    ),
    true,
    '文明行省细化为直属文明小镇应照常生效',
  );
  // 卡拉什利亚斯 → 龙脊山脉 & 大陆 ↔ 克摩什大陆不得跨野外边界判同区
  assert.equal(sameRegion(resolveRegionText('大陆-卡拉什利亚斯-龙脊山脉', provWildGeo), 'kalashlias', '卡拉什利亚斯', provWildGeo), false);
  assert.equal(sameRegion(resolveRegionText('大陆', provWildGeo), 'kemosh', '克摩什大陆', provWildGeo), false);

  // 13) 一审中危-3 & 低危-7 回归：天霜王国无图谱、黑方舟、鹿鸣峡湾、狩猎行会子场所与诺瓦·瓦伦蒂亚简称
  const frostKingdomLoc = '大陆-卡拉什利亚斯-风泣雪原-天霜王国';
  const frostKingdomRegNoGeo = resolveRegionText(frostKingdomLoc, null);
  assert.equal(frostKingdomRegNoGeo.name, '天霜王国');
  assert.equal(isWildRegion(frostKingdomRegNoGeo, null), false, '天霜王国无图谱不得判为野外');
  assert.equal(isIsolatedLoc(frostKingdomLoc, frostKingdomRegNoGeo, null), false, '天霜王国无图谱不得因上级风泣雪原误判为隔绝');

  const arkGeo = {
    places: [
      { id: 'shadowwave', name: '暗澜群岛', labels: ['群岛', '高危区域'], is_geographic: true },
      { id: 'shadow_ark', name: '黑方舟', parent: 'shadowwave', labels: ['巨大海船'], is_geographic: true },
      { id: 'deer_fjord', name: '鹿鸣峡湾', labels: ['峡湾', '低危地区'], is_geographic: true },
    ],
  };
  for (const gd of [arkGeo, null]) {
    const arkLoc = '暗澜群岛-黑方舟';
    const arkReg = resolveRegionText(arkLoc, gd);
    assert.equal(arkReg.name, '黑方舟');
    assert.equal(isWildRegion(arkReg, gd), false, '暗澜群岛-黑方舟无论有无图谱都应判为非野外据点');
    assert.equal(isIsolatedLoc(arkLoc, arkReg, gd), false, '暗澜群岛-黑方舟无论有无图谱都不应判为隔绝');
    const fjordLoc = '鹿鸣峡湾';
    const fjordReg = resolveRegionText(fjordLoc, gd);
    assert.equal(isWildRegion(fjordReg, gd), true, '鹿鸣峡湾无论有无图谱都应一致判为野外');
    assert.equal(isIsolatedLoc(fjordLoc, fjordReg, gd), true);
  }

  for (const hubLoc of ['兽族联盟-风泣雪原-狩猎行会大厅', '兽族联盟-风泣雪原-狩猎行会分部', '兽族联盟-风泣雪原-狩猎行会-前台']) {
    const r = resolveRegionText(hubLoc, officialGeo);
    assert.equal(isWildRegion(r, officialGeo), true);
    assert.equal(isIsolatedLoc(hubLoc, r, officialGeo), false, `${hubLoc} 应识别为野外信息据点（非隔绝）`);
  }
  const hubSecretLoc = '兽族联盟-风泣雪原-狩猎行会-地下密室';
  assert.equal(isIsolatedLoc(hubSecretLoc, resolveRegionText(hubSecretLoc, officialGeo), officialGeo), true, '狩猎行会-地下密室仍必须保持隔绝');

  assert.equal(resolveRegionText('瓦伦蒂亚公国-诺瓦·瓦伦蒂亚', null).name, '诺瓦·瓦伦蒂亚', '诺瓦·瓦伦蒂亚简称不得被中点劈半');

  // 14) 一审低危-5 & 低危-6 回归：野外自刷板主线静音理由 + 野外轻模式叠加关注方向/风格偏好 + 同野外区二次洗板渲染
  const wildMainEvtMuteStat = {
    ...wildSelfBoardStat,
    事件: {
      ...wildSelfBoardStat.事件,
      开启: true,
      结束: false,
      标题: '雷林天象异变',
      阶段: '第一阶段',
    },
  };
  const wildMainEvtPlot = renderEjs(wildMainEvtMuteStat, { source: plotTpl, chat: chatStroll, geoData: officialGeo });
  assert.match(wildMainEvtPlot, /在板可接（当前优先进行中主线事件，不主动展开；仅 <user> 主动查问时/, '野外自刷板叠加主线静音时理由不得误报隔绝环境');
  assert.doesNotMatch(wildMainEvtPlot, /在板可接（当前处于隔绝环境/);

  const wildFocusPrefStat = {
    ...wildExploreStat,
    事件: {
      ...wildExploreStat.事件,
      任务情报板: {
        ...wildExploreStat.事件.任务情报板,
        关注方向: '寻找雷属性古龙素材',
        生成偏好: {
          版本: 2,
          大类: { combat: 'prefer', explore: 'normal', craft: 'normal', mystery: 'off' },
        },
      },
    },
  };
  const wildFocusPrefUpd = renderEjs(wildFocusPrefStat, { source: updTpl, chat: chatStroll, geoData: officialGeo });
  assert.match(wildFocusPrefUpd, /新生成的本地主线与支线机遇都可以围绕该方向展开，不必再凑无关野外遭遇/);
  assert.match(wildFocusPrefUpd, /偏好「战斗对抗」（本轮本地主线与支线机遇优先贴合该风格）/);
  assert.match(wildFocusPrefUpd, /当前已关闭悬疑交涉，本轮新建的野外机遇与后续定调按明面生态、异象或冲突直接推进/);
  assert.doesNotMatch(wildFocusPrefUpd, /不必再凑无关常规本地委托|本轮新建的本地委托与支线/);

  // 同野外区二次洗板（常规付费 100 FP）端到端：requestQuestRescan 扣费 + EJS 渲染
  const wildSecondPaidReq = requestQuestRescan(
    { ...wildSelfBoardStat, 命运点数: 200 },
    1,
    1,
    { nullCore: false, geoData: officialGeo },
  );
  assert.ok(wildSecondPaidReq.stat && !wildSecondPaidReq.error);
  assert.equal(wildSecondPaidReq.stat['命运点数'], 100, '同野外区二次洗板应正常扣除 100 FP');
  const wildSecondPaidUpd = renderEjs(wildSecondPaidReq.stat, { source: updTpl, chat: chatStroll, geoData: officialGeo });
  assert.match(wildSecondPaidUpd, /已支付 100 FP 启动野外区域重扫：/);
  assert.match(wildSecondPaidUpd, /野外探索配额（共 2~3 条，全部非公开、无固定报酬/);
});

test('自定义开局空地点暂缓初始化、官方野外开局补洞与静默空间（含官方额外/命定空间、神国、非地理点、纯私室与手动兜底）全链路回归', () => {
  const dual = buildWorldbookJson(ejsSource, WORLDBOOK_VERSION);
  const plotTpl = dual.entries['0'].content;
  const updTpl = dual.entries['1'].content;
  const chatTurn1 = [
    { is_user: false, mes: '<customized>自定义开局开始</customized>' },
    { is_user: true, mes: '日常的一天' },
  ];
  const chatStroll = [
    { is_user: true, mes: '在附近散步看看周围' },
  ];

  // 1) 自定义开局第 1 轮（原版 [InitVar] 初始 /世界/地点 === ""）：严禁误触发城镇 init（5 份委托 + 3 条风物），也屏蔽旅途擦肩与空开局重扫
  const emptyStartStat = {
    主角: { 生命层级: '第一层级/普通', 等级: 1 },
    命运点数: 4000,
    世界: { 地点: '', 时间: '' },
    事件: { 开启: false, 结束: false },
  };
  const emptyPlot = renderEjs(emptyStartStat, { source: plotTpl, chat: chatTurn1 });
  const emptyUpd = renderEjs(emptyStartStat, { source: updTpl, chat: chatTurn1 });
  assert.match(emptyPlot, /地点未记录，暂缓初始化任务情报板/);
  assert.doesNotMatch(emptyPlot, /旅途擦肩（原创过客）/);
  assert.match(emptyUpd, /地点未记录（暂缓自动初始化/);
  assert.doesNotMatch(emptyUpd, /首次初始化任务情报板|2 条本地主线|3 条差异化色阶/);
  const qbEmpty = questBoardState(emptyStartStat, { floor: 1, chatCount: 1, nullCore: false });
  assert.equal(qbEmpty.noLocation, true);
  assert.equal(qbEmpty.isWildRegion, false);
  assert.equal(qbEmpty.wildFreeExplore, false);
  const emptyRescan = requestQuestRescan(emptyStartStat, 1, 1, { nullCore: false });
  assert.match(emptyRescan.error || '', /世界地点/);
  assert.equal(emptyRescan.stat, undefined);

  // 老存档「世界.地点」为空但看板已有区域名时，前后端同样统一拦截，绝不白扣 FP
  const legacyEmptyLocStat = {
    主角: { 生命层级: '二层', 等级: 20 },
    命运点数: 500,
    世界: { 地点: '', 时间: '复兴纪元488年-5月-2日-12:00' },
    事件: {
      任务情报板: {
        区域键: 'ironforge',
        区域: '铁炉堡',
        更新日: '复兴纪元488年-5月-1日',
        列表: [],
      },
    },
  };
  const legacyState = readState(legacyEmptyLocStat, { floor: 1, chatCount: 1, nullCore: false });
  assert.equal(legacyState.questBoard.noLocation, true);
  const legacyPaidRescan = requestQuestRescan(legacyEmptyLocStat, 1, 1, { nullCore: false });
  assert.match(legacyPaidRescan.error || '', /世界地点/);
  assert.equal(legacyPaidRescan.stat, undefined, '老存档空地点重扫不得放行并扣 FP');
  const legacyFreeRescan = requestQuestRescan(legacyEmptyLocStat, 1, 1, { nullCore: true });
  assert.match(legacyFreeRescan.error || '', /世界地点/);
  const legacyUpd = renderEjs(legacyEmptyLocStat, { source: updTpl, chat: chatStroll });
  assert.match(legacyUpd, /地点未记录（暂缓自动初始化/);

  // 2) 官方 baseInfo.json 冒险地区开局地点与常见野外子后缀（有无官方结构 geoData 双检 + 区域名/键断言）
  const wildCases = [
    ['无尽树海', '无尽树海', '无尽树海'],
    ['无尽树海外围', '无尽树海外围', '无尽树海外围'],
    ['无尽树海浅层', '无尽树海浅层', '无尽树海浅层'],
    ['无尽树海（外围）', '无尽树海', '无尽树海（外围）'],
    ['无尽树海-树海边缘', '无尽树海', '无尽树海'],
    ['阿斯塔利亚大陆西南部区域-无尽树海-雨林中层区域', '无尽树海', '无尽树海'],
    ['阿斯塔利亚大陆西南部区域-无尽树海-诺瓦尔河流域', '诺瓦尔河流域', '诺瓦尔河流域'],
    ['阿斯塔利亚大陆西南部区域-无尽地城-地下23层', '无尽地城', '无尽地城'],
    ['阿斯塔利亚大陆南端-悲鸣沼泽-伯恩·瑞瑟喃斯(骸响之都)-城门内', '伯恩·瑞瑟喃斯', '伯恩·瑞瑟喃斯(骸响之都)'],
    ['阿斯塔利亚大陆上空-泣歌云海-艾琉德雷姆·尼尔(泣空遗迹)', '艾琉德雷姆·尼尔', '艾琉德雷姆·尼尔(泣空遗迹)'],
    ['阿斯塔利亚大陆北端-永冻冰原-极北之门前', '永冻冰原', '永冻冰原'],
    ['阿斯塔利亚大陆中北部区域-低语针叶森林-狩猎小屋', '低语针叶森林', '低语针叶森林'],
    ['阿斯塔利亚大陆中北部区域-碎冕冰脊-东部山口', '碎冕冰脊', '碎冕冰脊'],
    ['阿斯塔利亚大陆西北区域-龙脊山脉-山脚森林', '龙脊山脉', '山脚森林'],
  ];
  const fullGeo = {
    places: [
      { id: 'continent', name: '阿斯塔利亚大陆', labels: ['世界'], is_geographic: true, parent: null },
      { id: 'endless_tree_sea', name: '无尽树海', labels: ['超巨型雨林', '冒险区域'], is_geographic: true, parent: 'continent' },
      { id: 'endless_dungeon', name: '无尽地城', labels: ['冒险区域', '高危'], is_geographic: true, parent: 'endless_tree_sea' },
      { id: 'weeping_marsh', name: '悲鸣沼泽', labels: ['沼泽', '冒险区域'], is_geographic: true, parent: 'continent' },
      { id: 'bern_resonnance', name: '伯恩·瑞瑟喃斯', labels: ['极危区域', '遗迹'], is_geographic: true, parent: 'weeping_marsh' },
      { id: 'weeping_cloud_sea', name: '泣歌云海', labels: ['冒险区域'], is_geographic: true, parent: 'continent' },
      { id: 'aelydrem_nil', name: '艾琉德雷姆·尼尔', labels: ['高危区域', '遗迹'], is_geographic: true, parent: 'weeping_cloud_sea' },
      { id: 'blue_tear_island', name: '蓝泪岛', labels: ['边缘', '据点', '城镇'], is_geographic: true, parent: 'continent' },
      { id: 'nova_valentia_city', name: '诺瓦·瓦伦蒂亚城', labels: ['主城'], is_geographic: true, parent: 'continent' },
      { id: 'tide_throne', name: '潮汐王座', labels: ['王都'], is_geographic: true, parent: 'continent' },
      { id: 'snow_under_cabin', name: '雪下小屋', labels: ['据点'], is_geographic: false },
      { id: 'imperial_merchant_ship', name: '商船', labels: ['载具', '移动节点'], is_geographic: false },
    ],
  };
  for (const [loc, expectGeoName, expectNoGeoName] of wildCases) {
    for (const gd of [fullGeo, null]) {
      const reg = resolveRegionText(loc, gd);
      const expectName = gd ? expectGeoName : expectNoGeoName;
      assert.equal(isWildRegion(reg, gd), true, `${loc} (${gd ? 'geo' : 'nogeo'}) 必须判为野外冒险区，实际解析为 ${reg.name}`);
      assert.equal(reg.name, expectName, `${loc} (${gd ? 'geo' : 'nogeo'}) 区域名应稳定解析为 ${expectName}`);
      assert.equal(sharedGeo.isQuietSpace(loc, { region: reg, geoData: gd }), false, `${loc} 不得误判为静默空间`);
    }
  }
  // 蓝泪岛在原版为已开发桥头堡据点，无论有无官方图谱标签均保持非纯野外
  for (const gd of [fullGeo, null]) {
    const blueReg = resolveRegionText('无尽海东部-碎星群岛-蓝泪岛', gd);
    assert.equal(blueReg.name, '蓝泪岛');
    assert.equal(isWildRegion(blueReg, gd), false, '蓝泪岛官方据点标签下应保持非纯野外');
  }
  // 非地理节点按区域键/id 命中
  const nonGeoByKey = sharedGeo.classifyQuietSpace('imperial_merchant_ship', { geoData: fullGeo });
  assert.equal(nonGeoByKey.quiet, true);
  assert.equal(nonGeoByKey.reason, 'non_geo');

  // 3) 官方额外空间、命定核心空间、神国、非地理据点与纯私室识别矩阵 + 反误伤校验
  const builtinQuietSpaces = [
    ['向日葵之居', 'special'],
    ['向日葵之居-1层客厅', 'special'],
    ['图书馆之梦', 'special'],
    ['图书馆之梦-静谧阅览室', 'special'],
    ['虚空回廊', 'special'],
    ['虚空万藏', 'special'],
    ['白梦之庭', 'special'],
    ['禁忌书库', 'special'],
    ['纯白庭院', 'special'],
    ['世界之外-提娅玛特的神国-纯白庭院', 'special'],
    ['摇篮之梦', 'special'],
    ['UNN演播室', 'special'],
    ['银钥之门', 'special'],
    ['遥远的幻梦境', 'special'],
    ['拉曼查原野', 'special'],
    ['夜梦咖啡馆', 'special'],
    ['雪下小屋', 'special'],
    ['荒废神国', 'special'],
    ['虚海-残缺神国', 'special'],
    ['意识空间', 'special'],
    ['随身空间-小屋', 'special'],
    ['独立半位面', 'special'],
    ['商船', 'non_geo'],
    ['卧室', 'private'],
    ['我的私室', 'private'],
    ['海滨咖啡馆', 'private'],
    ['茶楼', 'private'],
  ];
  for (const [loc, expectReason] of builtinQuietSpaces) {
    const info = sharedGeo.classifyQuietSpace(loc, { geoData: fullGeo });
    assert.equal(info.quiet, true, `${loc} 必须识别为静默空间`);
    assert.equal(info.reason, expectReason, `${loc} 静默归因应为 ${expectReason}，实际 ${info.reason}`);
  }
  // 动态玩家自建神国（精确段与去括号段命中，但严禁子串误伤普通城镇/地标）
  const godNationInfo = sharedGeo.classifyQuietSpace('星辰花园-神殿', {
    geoData: fullGeo,
    godNationName: '星辰花园',
  });
  assert.equal(godNationInfo.quiet, true);
  assert.equal(godNationInfo.reason, 'god_nation');
  const godNationParen = sharedGeo.classifyQuietSpace('星辰花园（内殿）', {
    geoData: fullGeo,
    godNationName: '星辰花园',
  });
  assert.equal(godNationParen.quiet, true);
  assert.equal(godNationParen.reason, 'god_nation');
  for (const [shortGod, normalLoc] of [
    ['光明', '光明广场'],
    ['花园', '月桂花园'],
    ['凛冬', '凛冬大学'],
  ]) {
    const noHit = sharedGeo.classifyQuietSpace(normalLoc, { geoData: fullGeo, godNationName: shortGod });
    assert.equal(noHit.quiet, false, `短神国名「${shortGod}」不得子串误伤普通地点「${normalLoc}」`);
  }

  // 严防误伤常规城镇、公建与无城市前缀两段式地点
  const nonQuietCases = [
    '诺瓦·瓦伦蒂亚城-中城区-雾雨街13号-卧室',
    '诺瓦·瓦伦蒂亚城-图书馆',
    '潮汐王座-琉璃回廊',
    '神迹群山-天空圣域-圣都梵尼亚',
    '红叶镇-咖啡馆',
    '红叶镇-茶楼',
    '诺瓦·瓦伦蒂亚城-港口-商船',
    '王都-客房',
    '圣都-书房',
    '银月旅馆-房间',
    '橡木酒馆-卧室',
    '商业街-咖啡馆',
    '中央广场-茶楼',
    '边境要塞-宿舍',
    '冒险者营地-休息室',
    '王都码头-商船',
    '港口区-商船',
    '无尽树海',
  ];
  for (const loc of nonQuietCases) {
    const info = sharedGeo.classifyQuietSpace(loc, { geoData: fullGeo });
    assert.equal(info.quiet, false, `常规地点 ${loc} 严禁被误伤为静默空间（命中：${info.reason}:${info.matched}）`);
  }

  // 4) 静默空间端到端：暂留旧城镇板、屏蔽野外探索与旅途偶遇、清理无效待重扫、阻断前端重扫
  const oldTownBoard = {
    区域键: 'nova_valentia_city',
    区域: '诺瓦·瓦伦蒂亚城',
    更新日: '复兴纪元488年-5月-1日',
    列表: [
      { id: 'nv1', 类别: '支线任务', 等级: 'C', 标题: '码头失货清点', 方式: '委托', 引导: '公会公告板', 地点: '诺瓦·瓦伦蒂亚城', 摘要: '核对港务清册', 预期收益: ['银币 ×40', '干粮 ×2'] },
    ],
  };
  for (const quietLoc of ['向日葵之居', '图书馆之梦', '世界之外-提娅玛特的神国-纯白庭院']) {
    const qStat = {
      主角: { 生命层级: '二层', 等级: 20 },
      命运点数: 500,
      世界: { 地点: quietLoc, 时间: '复兴纪元488年-5月-2日-12:00' },
      事件: { 任务情报板: oldTownBoard },
    };
    const qPlot = renderEjs(qStat, { source: plotTpl, chat: chatStroll, geoData: fullGeo });
    const qUpd = renderEjs(qStat, { source: updTpl, chat: chatStroll, geoData: fullGeo });
    assert.match(qPlot, /特殊或私密空间，暂留「诺瓦·瓦伦蒂亚城」情报板，不生成本地委托/);
    assert.match(qPlot, /在板可接（当前处于特殊或私密空间，不主动展开/);
    assert.doesNotMatch(qPlot, /旅途擦肩（原创过客）/);
    assert.match(qUpd, /特殊或私密空间常规停留（不生成本地任务，暂留「诺瓦·瓦伦蒂亚城」情报板）/);
    assert.doesNotMatch(qUpd, /已跨区域迁入|首次初始化任务情报板|野外轻模式/);
    const qbQuiet = questBoardState(qStat, { floor: 1, chatCount: 1, geoData: fullGeo });
    assert.equal(qbQuiet.isQuietSpace, true);
    assert.equal(qbQuiet.quietFrozen, true);
    assert.equal(qbQuiet.isWildRegion, false);
    assert.equal(qbQuiet.wildFreeExplore, false);
    const blockedRescan = requestQuestRescan(qStat, 1, 1, { geoData: fullGeo });
    assert.match(blockedRescan.error || '', /静默空间/);
    assert.equal(blockedRescan.stat, undefined);
  }

  // 静默空间里若残留已付 FP 的 待重扫：世界书不执行重扫，且保留 待重扫 不误删、不吞 FP，玩家可随时取消并退还 FP
  const deferredPaidRescanStat = {
    主角: { 生命层级: '二层', 等级: 20 },
    命运点数: 400,
    世界: { 地点: '图书馆之梦', 时间: '复兴纪元488年-5月-2日-12:00' },
    事件: {
      任务情报板: {
        ...oldTownBoard,
        待重扫: { 楼层: '1', 消息数: '1', 花费FP: 100 },
      },
    },
  };
  const deferredPaidUpd = renderEjs(deferredPaidRescanStat, { source: updTpl, chat: chatStroll, geoData: fullGeo });
  assert.doesNotMatch(deferredPaidUpd, /启动地区情报重扫|野外轻模式/);
  assert.doesNotMatch(deferredPaidUpd, /"op":\s*"remove",\s*"path":\s*"\/事件\/任务情报板\/待重扫"/, '已付 FP 的待重扫进入静默空间时不得被世界书删掉吞款');
  const cancelInQuiet = cancelQuestRescan(deferredPaidRescanStat, 1, 1, { nullCore: false });
  assert.ok(cancelInQuiet.stat && !cancelInQuiet.error, '静默空间中应允许取消先前预约的付费重扫');
  assert.equal(cancelInQuiet.stat['命运点数'], 500, '取消预约重扫应全额退还 100 FP');

  // 推进一轮 AI 回复落地后，maintainQuestBoard 清理被静默空间/空地点跳过的 待重扫 时必须自动退还 FP 或恢复免费次数（正常城镇不误退）
  const chatAfterReply = [
    { is_user: true, mes: '继续' },
    { is_user: false, mes: '在图书馆之梦静坐片刻' },
    { is_user: true, mes: '翻看藏书' },
    { is_user: false, mes: '又过了一会儿' },
  ];
  const maintQuietRefund = maintainQuestBoard(deferredPaidRescanStat, {
    floor: 3,
    chatCount: 4,
    chat: chatAfterReply,
    geoData: fullGeo,
  });
  assert.ok(maintQuietRefund.stat && !maintQuietRefund.skip, '静默空间推进一轮后应自动清理过期付费待重扫');
  assert.equal(maintQuietRefund.stat['事件']['任务情报板']['待重扫'], undefined);
  assert.equal(maintQuietRefund.stat['命运点数'], 500, '静默空间被跳过重扫在回复后自动清理时应退还 100 FP');

  const deferredNullCoreQuietStat = {
    主角: { 生命层级: '二层', 等级: 20 },
    世界: { 地点: '向日葵之居', 时间: '复兴纪元488年-5月-2日-12:00' },
    事件: {
      任务情报板: {
        ...oldTownBoard,
        上次重扫日: '复兴纪元488年-5月-2日',
        待重扫: { 楼层: '1', 消息数: '1', 免费重扫: true, 原上次重扫日: '复兴纪元488年-5月-1日' },
      },
    },
  };
  const maintNullCoreRefund = maintainQuestBoard(deferredNullCoreQuietStat, {
    floor: 3,
    chatCount: 4,
    chat: chatAfterReply,
    geoData: fullGeo,
  });
  assert.equal(maintNullCoreRefund.stat['事件']['任务情报板']['上次重扫日'], '复兴纪元488年-5月-1日', '无核免费重扫在静默空间跳过后应自动恢复原上次重扫日');

  const normalTownConsumedStat = {
    主角: { 生命层级: '二层', 等级: 20 },
    命运点数: 400,
    世界: { 地点: '诺瓦·瓦伦蒂亚城-中城区', 时间: '复兴纪元488年-5月-2日-12:00' },
    事件: {
      任务情报板: {
        ...oldTownBoard,
        待重扫: { 楼层: '1', 消息数: '1', 花费FP: 100 },
      },
    },
  };
  const maintNormalTown = maintainQuestBoard(normalTownConsumedStat, {
    floor: 3,
    chatCount: 4,
    chat: chatAfterReply,
    geoData: fullGeo,
  });
  assert.equal(maintNormalTown.stat['命运点数'], 400, '正常城镇已消费的付费重扫被清理时不得误退 FP');

  // B-1 跨静默空间边界退费双向回归：严格按生成前 prevStat 判定，而非回复落地后的 stat
  const crossLeaveQuietCur = {
    ...normalTownConsumedStat,
    事件: {
      任务情报板: {
        ...oldTownBoard,
        待重扫: { 楼层: '1', 消息数: '1', 花费FP: 100 },
      },
    },
  };
  const crossLeaveMaint = maintainQuestBoard(crossLeaveQuietCur, {
    floor: 3,
    chatCount: 4,
    chat: chatAfterReply,
    historyStats: [crossLeaveQuietCur, deferredPaidRescanStat],
    geoData: fullGeo,
  });
  assert.equal(crossLeaveMaint.stat['命运点数'], 500, '静默空间→城镇跨边界移动时，生成前处于静默空间被跳过重扫必须退还 100 FP');
  assert.equal(crossLeaveMaint.stat['事件']['任务情报板']['待重扫'], undefined);

  const crossEnterQuietCur = {
    ...deferredPaidRescanStat,
    事件: {
      任务情报板: {
        ...oldTownBoard,
        待重扫: { 楼层: '1', 消息数: '1', 花费FP: 100 },
      },
    },
  };
  const crossEnterMaint = maintainQuestBoard(crossEnterQuietCur, {
    floor: 3,
    chatCount: 4,
    chat: chatAfterReply,
    historyStats: [crossEnterQuietCur, normalTownConsumedStat],
    geoData: fullGeo,
  });
  assert.equal(crossEnterMaint.stat['命运点数'], 400, '城镇→静默空间跨边界移动且模型漏删待重扫时，生成前已正常刷板不得重复退还 FP');
  assert.equal(crossEnterMaint.stat['事件']['任务情报板']['待重扫'], undefined);

  // B-2 静默空间两处误伤边界回归：物理「内部空间」与无图谱音译城+私室后缀不得误判静默空间
  for (const safeLoc of ['风车镇-古塔-内部空间', '无尽地城-第3层-内部空间', '商队马车-内部空间']) {
    assert.equal(sharedGeo.classifyQuietSpace(safeLoc, { geoData: fullGeo }).quiet, false, `${safeLoc} 不得被误判为 special 静默空间`);
  }
  for (const unmappedTownRoom of ['瓦伦蒂亚-客房', '艾波丽斯-卧室']) {
    assert.equal(sharedGeo.classifyQuietSpace(unmappedTownRoom, { geoData: null }).quiet, false, `无图谱下两段地名 ${unmappedTownRoom} 不得误判为 private 静默空间`);
  }
  assert.equal(sharedGeo.classifyQuietSpace('卧室', { geoData: null }).reason, 'private', '单段纯私室仍应判为 private 静默空间');
  assert.equal(sharedGeo.classifyQuietSpace('我的卧室', { geoData: null }).reason, 'private', '单段带修饰私室仍应判为 private 静默空间');

  // 免费的野外探索 待重扫 进入静默空间时仍正常清理过期标记
  const staleWildInQuietStat = {
    主角: { 生命层级: '二层', 等级: 20 },
    世界: { 地点: '图书馆之梦', 时间: '复兴纪元488年-5月-2日-12:00' },
    事件: {
      任务情报板: {
        ...oldTownBoard,
        待重扫: { 楼层: '1', 消息数: '1', 野外免费探索: true, 免费重扫: true },
      },
    },
  };
  const staleWildInQuietUpd = renderEjs(staleWildInQuietStat, { source: updTpl, chat: chatStroll, geoData: fullGeo });
  assert.doesNotMatch(staleWildInQuietUpd, /启动地区情报重扫|野外轻模式/);
  assert.match(staleWildInQuietUpd, /移除过期探索标记/);

  // 5) 手动兜底（纯 localStorage 自定义静默空间 + 全半角标点归一化）+ readState/qa_event_hooks.quietZone 端到端验证
  const memStore = new Map();
  const readSt = (k) => (memStore.has(k) ? memStore.get(k) : '');
  const writeSt = (k, v) => {
    if (v === null || v === undefined) memStore.delete(k);
    else memStore.set(k, String(v));
  };
  let zList = sharedQuietZones.writeQuietZones(writeSt, sharedQuietZones.addQuietZone([], '星屑茶亭'));
  assert.deepEqual(zList, ['星屑茶亭']);
  assert.equal(sharedQuietZones.hasQuietZone(zList, '星屑茶亭'), true);
  assert.equal(sharedQuietZones.hasQuietZone(zList, '星屑 茶亭'), true, '仅空白差异应判重');
  zList = sharedQuietZones.writeQuietZones(writeSt, sharedQuietZones.addQuietZone(zList, '星屑茶亭'));
  assert.deepEqual(zList, ['星屑茶亭'], '重复添加必须自动去重');
  zList = sharedQuietZones.writeQuietZones(writeSt, sharedQuietZones.addQuietZone(zList, '永冻冰原（北）'));
  zList = sharedQuietZones.writeQuietZones(writeSt, sharedQuietZones.addQuietZone(zList, '永冻冰原(北)'));
  assert.equal(zList.length, 2, '全半角括号差异应归一去重不重复占位');
  assert.equal(sharedGeo.isQuietSpace('永冻冰原(北)', { customZones: zList }), true, '自定义全角括号应能命中半角括号地点');
  assert.equal(sharedGeo.isQuietSpace('星屑茶亭（二楼）', { customZones: zList }), true, '自定义静默空间应命中带括号后缀的同地点');
  // 含特殊符号与超 24 字地点一键设静默闭环（写入与 classifyQuietSpace 走同一清洗/截断口径）
  const symbolLoc = '「银月」私密花园';
  const longLoc = '一二三四五六七八九十一二三四五六七八九十一二三四五六七八九十';
  let symZones = sharedQuietZones.addQuietZone([], symbolLoc);
  symZones = sharedQuietZones.addQuietZone(symZones, longLoc);
  const symMatch = sharedGeo.classifyQuietSpace(symbolLoc, { customZones: symZones });
  assert.equal(symMatch.quiet, true, '含书名号/引号地点一键设静默后必须能正确命中');
  assert.equal(symMatch.reason, 'custom');
  const longMatch = sharedGeo.classifyQuietSpace(longLoc, { customZones: symZones });
  assert.equal(longMatch.quiet, true, '超 24 字地点截断入库后仍必须能正确命中');
  assert.equal(sharedQuietZones.removeQuietZone(symZones, longMatch.matched).length, 1, '按 matched 移除超长自定义地点应完整闭环');
  assert.equal(sharedQuietZones.normalizeQuietKey('伯恩•瑞瑟喃斯'), sharedQuietZones.normalizeQuietKey('伯恩·瑞瑟喃斯'));
  assert.deepEqual(sharedQuietZones.readQuietZones(readSt), ['星屑茶亭', '永冻冰原（北）']);

  const customQuietStat = {
    主角: { 生命层级: '二层', 等级: 20 },
    命运点数: 500,
    世界: { 地点: '星屑茶亭-二楼露台', 时间: '复兴纪元488年-5月-2日-15:00' },
    事件: { 任务情报板: oldTownBoard },
  };
  const customReadState = readState(customQuietStat, {
    floor: 1,
    chatCount: 1,
    geoData: fullGeo,
    customQuietZones: sharedQuietZones.readQuietZones(readSt),
  });
  assert.equal(customReadState.questBoard.isQuietSpace, true);
  assert.equal(customReadState.questBoard.quietSpaceReason, 'custom');
  assert.equal(customReadState.questBoard.quietSpaceMatched, '星屑茶亭');
  const customRescan = requestQuestRescan(customQuietStat, 1, 1, {
    geoData: fullGeo,
    customQuietZones: sharedQuietZones.readQuietZones(readSt),
  });
  assert.match(customRescan.error || '', /静默空间/);
  const customUpd = renderEjs(customQuietStat, {
    source: updTpl,
    chat: chatStroll,
    geoData: fullGeo,
    localStorage: { getItem: (k) => (memStore.has(k) ? memStore.get(k) : null) },
  });
  assert.match(customUpd, /特殊或私密空间常规停留（不生成本地任务，暂留「诺瓦·瓦伦蒂亚城」情报板）/);

  // 移除后清空存储零残留
  zList = sharedQuietZones.writeQuietZones(writeSt, sharedQuietZones.removeQuietZone(zList, '星屑茶亭'));
  zList = sharedQuietZones.writeQuietZones(writeSt, sharedQuietZones.removeQuietZone(zList, '永冻冰原(北)'));
  assert.deepEqual(zList, []);
  assert.equal(memStore.has(sharedQuietZones.QUIET_ZONES_KEY), false, '清空自定义静默空间后应删除存储键零残留');

  // qa_event_hooks.quietZone 声明在 readState、requestQuestRescan 与世界书三端均生效
  const hookQuietStat = {
    主角: { 生命层级: '二层', 等级: 20 },
    命运点数: 500,
    世界: { 地点: '月桂花园', 时间: '复兴纪元488年-5月-2日-16:00' },
    事件: { 任务情报板: oldTownBoard },
  };
  const hookCfg = { tea_sanctuary: { active: true, title: '月桂茶会', quietZone: true } };
  const hookReadState = readState(hookQuietStat, { floor: 1, chatCount: 1, eventHooks: hookCfg });
  assert.equal(hookReadState.questBoard.isQuietSpace, true);
  assert.equal(hookReadState.questBoard.quietSpaceReason, 'hook');
  const hookBlockedRescan = requestQuestRescan(hookQuietStat, 1, 1, { eventHooks: hookCfg });
  assert.match(hookBlockedRescan.error || '', /静默空间/);
  assert.equal(hookBlockedRescan.stat, undefined);
  const hookUpd = renderEjs(hookQuietStat, { source: updTpl, chat: chatStroll, eventHooks: hookCfg });
  assert.match(hookUpd, /特殊或私密空间常规停留/);

  // 前端 UI 契约：包含手动静默开关按钮、定制页保留待重扫取消入口、设置页管理控件与对应样式
  const panelSrc = readPanelSources();
  const panelCss = readPanelCss();
  assert.match(panelSrc, /设为静默/);
  assert.match(panelSrc, /已静默 ×/);
  assert.match(panelSrc, /rescanState\.rescanPending \|\| rescanState\.rescanInFlight/);
  assert.match(panelSrc, /activeIsQuietZoneInput[\s\S]{0,400}selStart = activeEl\.selectionStart/);
  assert.match(panelSrc, /qb\.rescanPending && \(qb\.isQuietSpace \|\| qb\.noLocation\)/);
  assert.match(panelSrc, /qh-setting-quiet-zone-input/);
  assert.match(panelCss, /\.qh-region-quiet-btn/);
  assert.match(panelCss, /\.qh-quiet-zone-chip/);
  assert.match(panelCss, /\.qh-quiet-zone-chip-name/);
});

test('地理图谱解析加固：省-自然过渡段-城镇贯通、跨层停机红线、sameRegion 后缀边界保护与缓存/正则收口', () => {
  const bishuangGeo = {
    places: [
      { id: 'augustium_empire', name: '奥古斯提姆帝国', labels: ['帝国'], is_geographic: true, parent: 'continent' },
      { id: 'bishuang_province', name: '碧霜省', labels: ['行省', '山地'], is_geographic: true, parent: 'augustium_empire' },
      { id: 'silver_creek_town', name: '银溪镇', labels: ['城镇'], is_geographic: true, parent: 'bishuang_province' },
      { id: 'aesnia_province', name: '艾瑟尼亚省', labels: ['行省'], is_geographic: true, parent: 'augustium_empire' },
      { id: 'whitestone_town', name: '白石镇', labels: ['城镇'], is_geographic: true, parent: 'aesnia_province' },
      { id: 'whitestone_abbey', name: '白石修道院', labels: ['大型村庄', '宗教'], is_geographic: true, parent: 'whitestone_town' },
      { id: 'sub_province', name: '北霜行省', labels: ['行省'], is_geographic: true, parent: 'bishuang_province' },
      { id: 'sub_prov_city', name: '寒城', labels: ['城邦'], is_geographic: true, parent: 'sub_province' },
      { id: 'wind_cry_snowfield', name: '风泣雪原', labels: ['雪原', '低危地区'], is_geographic: true, parent: 'karashlias' },
      { id: 'frost_kingdom', name: '天霜王国', labels: ['王国'], is_geographic: true, parent: 'wind_cry_snowfield' },
      { id: 'bear_city', name: '巨熊城', labels: ['城邦'], is_geographic: true, parent: 'frost_kingdom' },
      { id: 'pale_sea', name: '苍白海', labels: ['海域'], is_geographic: true, parent: 'nosgard' },
      { id: 'inner_pale_sea', name: '内苍白海', labels: ['内海'], is_geographic: true, parent: 'pale_sea' },
      { id: 'outer_pale_sea', name: '外苍白海', labels: ['外海'], is_geographic: true, parent: 'pale_sea' },
      { id: 'redhill_province', name: '红丘省', labels: ['行省'], is_geographic: true, parent: 'augustium_empire' },
      { id: 'windmill_town', name: '风车镇', labels: ['城镇'], is_geographic: true, parent: 'redhill_province' },
    ],
  };

  // 1) 真实跑团路径：碧霜省-银月河谷-银溪镇-商业区-铜麦穗酒馆（有无图谱均应落定银溪镇，非野外非隔绝且归属碧霜省）
  const silverCreekLoc = '阿斯塔利亚大陆中东部-奥古斯提姆帝国-碧霜省-银月河谷-银溪镇-商业区-铜麦穗酒馆';
  const silverCreekOutskirts = '阿斯塔利亚大陆中东部-奥古斯提姆帝国-碧霜省-银月河谷-银溪镇外围-河岸';
  const customTownOutskirts = '阿斯塔利亚大陆中东部-奥古斯提姆帝国-碧霜省-银月河谷-白桦镇外围-河岸';
  const customTownViaRoad = '阿斯塔利亚大陆中东部-奥古斯提姆帝国-碧霜省-银月河谷-东北大道-白桦镇-南门';
  for (const gd of [bishuangGeo, null]) {
    const r = resolveRegionText(silverCreekLoc, gd);
    assert.equal(r.name, '银溪镇');
    assert.equal(isWildRegion(r, gd), false);
    assert.equal(isIsolatedLoc(silverCreekLoc, r, gd), false);
    assert.equal(isDirectProvinceChild(r, 'bishuang_province', '碧霜省', gd), true);
    assert.equal(sameRegion(r, 'bishuang_province', '碧霜省', gd), true);

    const rOut = resolveRegionText(silverCreekOutskirts, gd);
    assert.equal(rOut.name, '银溪镇');
    assert.equal(isDirectProvinceChild(rOut, 'bishuang_province', '碧霜省', gd), true);

    const rCustomOut = resolveRegionText(customTownOutskirts, gd);
    assert.equal(rCustomOut.name, '白桦镇');
    assert.equal(isDirectProvinceChild(rCustomOut, 'bishuang_province', '碧霜省', gd), true);

    const rCustomRoad = resolveRegionText(customTownViaRoad, gd);
    assert.equal(rCustomRoad.name, '白桦镇');
    assert.equal(isDirectProvinceChild(rCustomRoad, 'bishuang_province', '碧霜省', gd), true);
  }
  // 负向防误升格：自然过渡段后接非聚落设施/废墟不得误判为城镇（3/4/5 段全覆盖）
  for (const nonSettleLoc of [
    '碧霜省-银月河谷-橡木伐木场',
    '奥古斯提姆帝国-碧霜省-银月河谷-橡木伐木场',
    '阿斯塔利亚大陆中东部-奥古斯提姆帝国-碧霜省-银月河谷-橡木伐木场',
    '碧霜省-银月河谷-废弃古堡',
    '碧霜省-银月河谷-古堡入口',
    '阿斯塔利亚大陆中东部-奥古斯提姆帝国-碧霜省-银月河谷-古堡入口',
  ]) {
    assert.equal(resolveRegionText(nonSettleLoc).name, '银月河谷', `无图谱不得误升格: ${nonSettleLoc}`);
    assert.equal(resolveRegionText(nonSettleLoc, bishuangGeo).name, '银月河谷', `有图谱不得误升格: ${nonSettleLoc}`);
  }
  // 过渡段/道路后接官方野外区双端对称
  for (const wildAfterValley of [
    '碧霜省-银月河谷-永寂雷林',
    '碧霜省-银月河谷-东北大道-永寂雷林',
  ]) {
    assert.equal(resolveRegionText(wildAfterValley).name, '永寂雷林');
    assert.equal(resolveRegionText(wildAfterValley, bishuangGeo).name, '永寂雷林');
  }

  // 2) 图谱内存在「省 → 非聚落过渡子区 → 城镇」时允许跨层延续与未收录子镇下钻，但遇城镇/另一省/政体/无labels城邦/野外边界必须停机
  for (const valleyLabels of [['河谷'], []]) {
    const nestedValleyGeo = {
      places: [
        { id: 'augustium_empire', name: '奥古斯提姆帝国', labels: ['帝国'], is_geographic: true, parent: 'continent' },
        { id: 'bishuang_province', name: '碧霜省', labels: ['行省'], is_geographic: true, parent: 'augustium_empire' },
        { id: 'silver_moon_valley', name: '银月河谷', labels: valleyLabels, is_geographic: true, parent: 'bishuang_province' },
        { id: 'silver_creek_town', name: '银溪镇', labels: ['城镇'], is_geographic: true, parent: 'silver_moon_valley' },
      ],
    };
    const rNested = resolveRegionText(silverCreekLoc, nestedValleyGeo);
    assert.equal(rNested.key, 'silver_creek_town');
    assert.equal(isDirectProvinceChild(rNested, 'bishuang_province', '碧霜省', nestedValleyGeo), true);
    assert.equal(sameRegion(rNested, 'bishuang_province', '碧霜省', nestedValleyGeo), true);
    // 图谱收录银月河谷但未收录白桦镇时，仍应正确下钻至白桦镇（不卡死野外），但不得误升格伐木场
    const rUnlisted = resolveRegionText('阿斯塔利亚大陆中东部-奥古斯提姆帝国-碧霜省-银月河谷-白桦镇-商业区', nestedValleyGeo);
    assert.equal(rUnlisted.name, '白桦镇');
    assert.equal(isWildRegion(rUnlisted, nestedValleyGeo), false);
    assert.equal(isIsolatedLoc('阿斯塔利亚大陆中东部-奥古斯提姆帝国-碧霜省-银月河谷-白桦镇-商业区', rUnlisted, nestedValleyGeo), false);
    assert.equal(resolveRegionText(customTownOutskirts, nestedValleyGeo).name, '白桦镇');
    assert.equal(resolveRegionText(customTownViaRoad, nestedValleyGeo).name, '白桦镇');
    assert.equal(resolveRegionText('碧霜省-银月河谷-橡木伐木场', nestedValleyGeo).name, '银月河谷');
    assert.equal(resolveRegionText('碧霜省-银月河谷-永寂雷林', nestedValleyGeo).name, '永寂雷林');
  }
  // 无 labels 精简图谱不得误穿透城邦/音译城/自治区/废墟
  const noLabelStopGeo = {
    places: [
      { id: 'bishuang_province', name: '碧霜省', parent: 'augustium_empire' },
      { id: 'star_city_state', name: '星海城邦', parent: 'bishuang_province' },
      { id: 'pine_town', name: '青松镇', parent: 'star_city_state' },
      { id: 'avalon', name: '阿瓦隆', parent: 'bishuang_province' },
      { id: 'north_town', name: '北郊镇', parent: 'avalon' },
      { id: 'serelia', name: '赛瑞利亚', parent: 'bishuang_province' },
      { id: 'celestial_theater', name: '苍籁剧场', parent: 'serelia' },
      { id: 'bone_ruins', name: '骸骨废墟', parent: 'bishuang_province' },
      { id: 'ruin_town', name: '废墟镇', parent: 'bone_ruins' },
    ],
  };
  assert.equal(isDirectProvinceChild({ key: 'pine_town', name: '青松镇', raw: '碧霜省-星海城邦-青松镇' }, 'bishuang_province', '碧霜省', noLabelStopGeo), false);
  assert.equal(isDirectProvinceChild({ key: 'north_town', name: '北郊镇', raw: '碧霜省-阿瓦隆-北郊镇' }, 'bishuang_province', '碧霜省', noLabelStopGeo), false);
  assert.equal(isDirectProvinceChild({ key: 'celestial_theater', name: '苍籁剧场', raw: '碧霜省-赛瑞利亚-苍籁剧场' }, 'bishuang_province', '碧霜省', noLabelStopGeo), false);
  assert.equal(isDirectProvinceChild({ key: 'ruin_town', name: '废墟镇', raw: '碧霜省-骸骨废墟-废墟镇' }, 'bishuang_province', '碧霜省', noLabelStopGeo), false);
  assert.equal(
    isDirectProvinceChild(
      { key: 'whitestone_abbey', name: '白石修道院', raw: '奥古斯提姆帝国-艾瑟尼亚省-白石镇-白石修道院' },
      'aesnia_province',
      '艾瑟尼亚省',
      bishuangGeo,
    ),
    false,
    '有图谱时不得穿透中间具体城镇白石镇',
  );
  assert.equal(
    isDirectProvinceChild(
      { key: '白石修道院', name: '白石修道院', raw: '奥古斯提姆帝国-艾瑟尼亚省-白石镇-白石修道院' },
      '艾瑟尼亚省',
      '艾瑟尼亚省',
      null,
    ),
    false,
    '无图谱时不得穿透中间具体城镇白石镇',
  );
  assert.equal(
    isDirectProvinceChild({ key: 'sub_prov_city', name: '寒城', raw: '碧霜省-北霜行省-寒城' }, 'bishuang_province', '碧霜省', bishuangGeo),
    false,
    '不得穿透另一行省',
  );
  assert.equal(
    isDirectProvinceChild({ key: 'bear_city', name: '巨熊城', raw: '风泣雪原-天霜王国-巨熊城' }, 'wind_cry_snowfield', '风泣雪原', bishuangGeo),
    false,
    '不得穿透独立政体与野外边界',
  );
  assert.equal(
    isDirectProvinceChild({ key: '黑沼镇', name: '黑沼镇', raw: '碧霜省-无尽树海-黑沼镇' }, '碧霜省', '碧霜省', null),
    false,
    '无图谱时不得穿透官方野外冒险区',
  );
  assert.equal(
    isDirectProvinceChild({ key: '白桦镇', name: '白桦镇', raw: '碧霜省-黑暗深渊-白桦镇' }, '碧霜省', '碧霜省', null),
    false,
    '无图谱时不得穿透深渊/遗迹等高危地貌',
  );
  assert.equal(
    isDirectProvinceChild({ key: '白桦镇', name: '白桦镇', raw: '碧霜省-禁忌遗迹-白桦镇' }, '碧霜省', '碧霜省', null),
    false,
    '无图谱时不得穿透禁忌遗迹',
  );

  // 3) sameRegion 后缀边界保护：保留上位省名连写兼容，杜绝跨城/跨省/短前缀/连字符键撞车
  assert.equal(sameRegion({ key: 'windmill_town', name: '风车镇' }, '', '红丘省风车镇', bishuangGeo), true);
  assert.equal(sameRegion({ key: '风车镇', name: '风车镇' }, '', '红丘省-风车镇'), true);
  assert.equal(sameRegion({ key: 'windmill_town', name: '风车镇' }, '', '碧霜省风车镇', bishuangGeo), false);
  assert.equal(sameRegion({ key: 'silver_creek_town', name: '银溪镇' }, '', '风车镇-银溪镇', bishuangGeo), false);
  assert.equal(sameRegion({ key: 'white_port', name: '白港' }, '', '领白港'), false);
  assert.equal(sameRegion({ key: 'white_port', name: '白港' }, '', '州白港'), false);
  assert.equal(sameRegion({ key: 'windmill_town', name: '风车镇' }, '', '首领风车镇'), false);
  assert.equal(sameRegion({ key: 'pale_sea', name: '苍白海' }, 'inner_pale_sea', '内苍白海', bishuangGeo), false);
  assert.equal(sameRegion({ key: 'pale_sea', name: '苍白海' }, 'outer_pale_sea', '外苍白海', bishuangGeo), false);
  assert.equal(sameRegion({ key: '风车镇', name: '风车镇' }, '新风车镇', '新风车镇'), false);
  assert.equal(sameRegion({ key: '风车镇', name: '风车镇' }, '东风车镇', '东风车镇'), false);
  assert.equal(sameRegion({ key: '银溪镇', name: '银溪镇' }, '小银溪镇', '小银溪镇'), false);
  assert.equal(sameRegion({ key: '黑港', name: '黑港' }, '深黑港', '深黑港'), false);
  assert.equal(sameRegion({ key: 'port', name: 'port' }, 'iron_port', 'iron_port'), false);
  assert.equal(sameRegion({ key: 'port', name: 'port' }, 'iron-port', '铁港'), false);

  // 4) POPULATED_END_RE 无后行断言、永冻冰原（含括号+层词组合）、空 id 祖先防护与缓存上限兜底
  assert.doesNotMatch(sharedGeo.POPULATED_END_RE.source, /\(\?<[=!]/);
  assert.equal(sharedGeo.POPULATED_END_RE.test('隐风关'), true);
  assert.equal(sharedGeo.POPULATED_END_RE.test('关'), true);
  assert.equal(sharedGeo.POPULATED_END_RE.test('机关'), false);
  assert.equal(sharedGeo.POPULATED_END_RE.test('铁机关'), false);
  for (const iceLoc of [
    '北部冻海-永冻冰原（北）',
    '北部冻海-永冻冰原(南)',
    '大陆-东侧-永冻冰原（北）',
    '永冻冰原（北）外围',
    '永冻冰原(南)深层',
    '永冻冰原（北）边缘',
    '永冻冰原（北）核心区',
  ]) {
    const rIce = resolveRegionText(iceLoc);
    assert.equal(isWildRegion(rIce), true, `应识别为野外冒险区: ${iceLoc}`);
    assert.equal(isIsolatedLoc(iceLoc, rIce), true, `应识别为信息隔绝: ${iceLoc}`);
  }
  assert.equal(isIsolatedLoc('永冻冰原（北）外围-冒险者营地'), true);
  const emptyIdAncGeo = {
    places: [
      { id: 'continent', name: '大陆', labels: ['大陆'], is_geographic: true, parent: '' },
      { id: '', name: '碧霜省', labels: ['行省'], is_geographic: true, parent: 'continent' },
    ],
  };
  assert.equal(resolveRegionText('碧霜省-大陆', emptyIdAncGeo).name, '碧霜省');
  const cacheTestGeo = { places: [...bishuangGeo.places] };
  const firstCached = resolveRegionText('奥古斯提姆帝国-碧霜省-银溪镇-商业区-第0号商铺', cacheTestGeo);
  assert.equal(resolveRegionText('奥古斯提姆帝国-碧霜省-银溪镇-商业区-第0号商铺', cacheTestGeo), firstCached, '超限前应复用缓存对象引用');
  for (let i = 1; i < 600; i += 1) {
    const loc = i % 2 === 0
      ? `奥古斯提姆帝国-碧霜省-银溪镇-商业区-第${i}号商铺`
      : `奥古斯提姆帝国-红丘省-风车镇-东区-第${i}号磨坊`;
    const res = resolveRegionText(loc, cacheTestGeo);
    assert.equal(res.key, i % 2 === 0 ? 'silver_creek_town' : 'windmill_town');
  }
  const afterClear = resolveRegionText('奥古斯提姆帝国-碧霜省-银溪镇-商业区-第0号商铺', cacheTestGeo);
  assert.notEqual(afterClear, firstCached, '超过 512 上限触发清空后应重新生成结果对象');
  assert.equal(afterClear.key, 'silver_creek_town');

  // 5) 二审收口回归：片区标签下钻、过渡子区孤儿城镇匹配、古老河谷对称性及复合/空id/2字州名前缀校验
  const customSubZoneGeo = {
    places: [
      ...bishuangGeo.places,
      { id: 'silver_heartland', name: '银月腹地', labels: ['片区'], is_geographic: true, parent: 'bishuang_province' },
      { id: 'heartland_town', name: '腹地镇', labels: ['城镇'], is_geographic: true, parent: 'silver_heartland' },
      { id: 'ancient_valley', name: '古老河谷', labels: ['河谷'], is_geographic: true, parent: 'bishuang_province' },
      { id: 'ancient_spring_town', name: '古泉镇', labels: ['城镇'], is_geographic: true, parent: 'ancient_valley' },
      { id: 'orphan_avalon', name: '阿瓦隆', labels: ['城市'], is_geographic: true, parent: '' },
      { id: '', name: '空镇', labels: ['城镇'], is_geographic: true, parent: 'redhill_province' },
      { id: 'qingzhou', name: '青州', labels: ['州'], is_geographic: true, parent: 'augustium_empire' },
      { id: 'white_port', name: '白港', labels: ['港口'], is_geographic: true, parent: 'qingzhou' },
    ],
  };
  assert.equal(resolveRegionText('碧霜省-银月腹地-白桦镇', customSubZoneGeo).name, '白桦镇');
  assert.equal(resolveRegionText('碧霜省-银月腹地-腹地镇东门', customSubZoneGeo).key, 'heartland_town');
  assert.equal(resolveRegionText('碧霜省-银月腹地-阿瓦隆', customSubZoneGeo).key, 'orphan_avalon');
  assert.equal(resolveRegionText('碧霜省-古老河谷-白桦镇', customSubZoneGeo).name, '白桦镇');
  assert.equal(isDirectProvinceChild({ key: 'ancient_spring_town', name: '古泉镇' }, 'bishuang_province', '碧霜省', customSubZoneGeo), true);
  assert.equal(sameRegion({ key: '', name: '空镇' }, '', '碧霜省空镇', customSubZoneGeo), false);
  assert.equal(sameRegion({ key: 'silver_creek_town', name: '银溪镇' }, '', '奥古斯提姆帝国红丘省银溪镇', customSubZoneGeo), false);
  assert.equal(sameRegion({ key: 'windmill_town', name: '风车镇' }, '', '奥古斯提姆帝国红丘省风车镇', customSubZoneGeo), true);
  assert.equal(sameRegion({ key: 'white_port', name: '白港' }, '', '青州白港', customSubZoneGeo), true);
});
