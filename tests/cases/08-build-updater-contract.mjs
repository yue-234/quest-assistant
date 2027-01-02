import { createFakeClock, flushMicrotasks } from '../helpers/fakeTimers.mjs';
import {
  test,
  assert,
  fs,
  path,
  vm,
  __dirname,
  readPanelCss,
  ejs,
  ejsSource,
  builtDistScriptPath,
  builtScriptJsonName,
  builtScriptJsonPath,
  builtOfflineScriptJsonName,
  builtOfflineScriptJsonPath,
  builtWorldbookName,
  builtWorldbookPath,
  renderEjs,
  DATA,
  SCRIPT_VERSION,
  WORLDBOOK_VERSION,
  effectiveChatCount,
  requestQuestRescan,
  DEFAULT_SCRIPT_REF,
  SCRIPT_REF_KEY,
  CDN_ORIGIN_KEY,
  CDN_ORIGINS,
  normalizeScriptRef,
  readScriptRef,
  resolveSwitchMinVersion,
  writeScriptRef,
  compareSemverTags,
  fetchLatestScriptTag,
  fetchRemoteScriptTags,
  hasNewerScriptVersion,
  extractVersionFromText,
  extractScriptHeaderVersion,
  isMutableScriptRef,
  buildCandidateScriptOrigins,
  resolveWorldbookVersionForScript,
  isQuestAssistantEntry,
  inspectWorldbookEntries,
  checkWorldbookCompatibility,
  summarizeWorldbookReleaseCompatibility,
  evaluateSettingsUpdateNotice,
  buildImportSnippet,
  parseScriptIdFromIframeName,
  rewriteImportScriptContent,
  scanHostScriptEntry,
  persistHostScriptRef,
  fetchAvailableScriptRefs,
  fetchScriptByRef,
  worldbookCompatibilityBadge,
  readMessages,
  readActiveWorldbookInfo,
  assembleWorldbookSource,
  WORLDBOOK_AUTOGEN_BANNER,
  stripWorldbookAutogenBanner,
  buildWorldbookJson,
  scriptFilename,
  offlineScriptFilename,
  OFFLINE_BUNDLE_PRELUDE,
  buildRemoteLoaderCode,
  buildScriptJson,
  buildOfflineScriptJson,
  QUEST_CUSTOM_PRESETS_STORAGE_KEY,
  defaultQuestGenPrefs,
  exportQuestPrefsBundle,
  upsertCustomQuestPreset,
  writeCustomQuestPresets,
} from '../helpers/env.mjs';

test('配置一致性：EJS @data-begin..@data-end 与 src/data.js 的 DATA 完全一致', () => {
  const m = ejsSource.match(/\/\/\s*@data-begin\s*\r?\nconst\s+_data\s*=\s*(\{[\s\S]*?\});\s*\r?\n\/\/\s*@data-end/);
  assert.ok(m, '未在 EJS 中找到 @data-begin..@data-end 区块');
  const ejsData = JSON.parse(m[1]);
  assert.deepEqual(ejsData, DATA);
});

test(`构建产物 dist/quest-assistant.js、${builtScriptJsonName}、${builtOfflineScriptJsonName} 与 ${builtWorldbookName} 合法且一致`, () => {
  assert.equal(fs.existsSync(builtDistScriptPath), true, '应先运行 build.mjs 生成 dist/quest-assistant.js 供 jsDelivr 分发');
  assert.equal(fs.existsSync(builtScriptJsonPath), true, `应同步生成 ${builtScriptJsonName} 交付物`);
  assert.equal(fs.existsSync(builtOfflineScriptJsonPath), true, `应同步生成 ${builtOfflineScriptJsonName} 本地离线版交付物`);
  assert.equal(fs.existsSync(builtWorldbookPath), true, `应同步生成 ${builtWorldbookName} 交付物`);
  assert.equal(fs.existsSync(path.join(__dirname, '⭐粘这个-任务助手脚本.js')), false, '旧版离线粘贴 .js 脚本应已清理');
  assert.equal(fs.existsSync(path.join(__dirname, '⭐粘这个-任务助手脚本.txt')), false, '旧版离线粘贴 .txt 脚本应已清理');
  assert.equal(fs.existsSync(path.join(__dirname, '⭐粘这个-远程自动更新脚本.js')), false, '旧版手动粘贴远程脚本应已清理');
  assert.equal(fs.existsSync(path.join(__dirname, '⭐导入这个-命定任务助手世界书.json')), false, '旧版固定名称世界书文件应已清理');
  const strayWb = fs.readdirSync(__dirname).filter(
    (name) => /^命定任务助手世界书v\d+\.\d+\.\d+.*\.json$/i.test(name) && name !== builtWorldbookName,
  );
  assert.deepEqual(strayWb, [], '不应残留历史版本的世界书交付 JSON');
  const strayScript = fs.readdirSync(__dirname).filter(
    (name) => /^命定任务助手脚本(?:-本地版)?(?:-v\d+\.\d+\.\d+.*)?\.json$/i.test(name)
      && name !== builtScriptJsonName
      && name !== builtOfflineScriptJsonName,
  );
  assert.deepEqual(strayScript, [], '不应残留历史版本的脚本交付 JSON');
  const code = fs.readFileSync(builtDistScriptPath, 'utf8').replace(/\r\n/g, '\n');
  const scriptJson = JSON.parse(fs.readFileSync(builtScriptJsonPath, 'utf8'));
  const builtScriptJson = buildScriptJson(SCRIPT_VERSION, WORLDBOOK_VERSION);
  assert.deepEqual(scriptJson, builtScriptJson, `${builtScriptJsonName} 应与 buildScriptJson 产物完全一致`);
  assert.equal(scriptJson.type, 'script');
  assert.equal(scriptJson.enabled, true);
  assert.doesNotThrow(() => new Function(scriptJson.content), 'JSON 内嵌远程加载器必须语法合法');
  const offlineScriptJson = JSON.parse(fs.readFileSync(builtOfflineScriptJsonPath, 'utf8'));
  const builtOfflineJson = buildOfflineScriptJson(code, SCRIPT_VERSION, WORLDBOOK_VERSION);
  assert.deepEqual(offlineScriptJson, builtOfflineJson, `${builtOfflineScriptJsonName} 应与 buildOfflineScriptJson 产物完全一致`);
  assert.equal(offlineScriptJson.type, 'script');
  assert.equal(offlineScriptJson.content, `${OFFLINE_BUNDLE_PRELUDE}${code}`, '本地离线版 JSON 正文应包含离线防劫持前导与完整 dist/quest-assistant.js');
  assert.match(offlineScriptJson.content, /__QuestHelperOfflineBundle\s*=\s*true/, '本地离线版必须声明离线隔离标记');
  assert.doesNotThrow(() => new Function(offlineScriptJson.content), '本地离线版 JSON 正文必须语法合法');
  assert.notEqual(offlineScriptJson.id, scriptJson.id, '本地离线版与远程版 ID 不得冲突');
  // 四通道（正式远程 / 测试远程 / 正式离线 / 测试离线）独立文件名与互异 UUID 硬断言
  const stableRemote = buildScriptJson('v3.1.0', 'v3.1.0');
  const devRemote = buildScriptJson('v3.1.0-dev', 'v3.1.0-dev');
  const stableOffline = buildOfflineScriptJson(code, 'v3.1.0', 'v3.1.0');
  const devOffline = buildOfflineScriptJson(code, 'v3.1.0-dev', 'v3.1.0-dev');
  const devNumberedRemote = buildScriptJson('v3.12.0-dev.1', 'v3.12.0-dev.1');
  const devNumberedOffline = buildOfflineScriptJson(code, 'v3.12.0-dev.1', 'v3.12.0-dev.1');
  assert.equal(scriptFilename('v3.1.0'), '命定任务助手脚本.json');
  assert.equal(scriptFilename('v3.1.0-dev'), '命定任务助手脚本-v3.1.0-dev.json');
  assert.equal(scriptFilename('v3.12.0-dev.1'), '命定任务助手脚本-v3.12.0-dev.1.json');
  assert.equal(offlineScriptFilename('v3.1.0'), '命定任务助手脚本-本地版-v3.1.0.json');
  assert.equal(offlineScriptFilename('v3.1.0-dev'), '命定任务助手脚本-本地版-v3.1.0-dev.json');
  assert.equal(offlineScriptFilename('v3.12.0-dev.1'), '命定任务助手脚本-本地版-v3.12.0-dev.1.json');
  assert.equal(devNumberedRemote.id, devRemote.id, '带序号测试版远程脚本应沿用 dev 测试通道独立 UUID');
  assert.equal(devNumberedOffline.id, devOffline.id, '带序号测试版离线脚本应沿用 dev 测试通道独立 UUID');
  assert.equal(devNumberedRemote.name, '命定任务助手（v3.12.0-dev.1 测试版）');
  assert.equal(new Set([stableRemote.id, devRemote.id, stableOffline.id, devOffline.id]).size, 4, '四通道脚本 UUID 必须两两互异');
  // 防产物陈旧：dist 必须同步包含最新 UI 重构与 [hidden] 兜底规则
  assert.match(code, /qh-env-svg/, 'dist 产物必须包含最新三态信封 UI 重构');
  assert.match(code, /qh-notes-stack-btn/, 'dist 产物必须包含回形针行动笔记入口');
  assert.match(code, /--qh-env-letter/, 'dist 产物必须包含暗色信封内纸变量');
  assert.match(code, /\.qh \[hidden\]\{display:none!important\}/, 'dist 产物必须包含顶层 [hidden] 隐藏规则');
  const wbJson = JSON.parse(fs.readFileSync(builtWorldbookPath, 'utf8'));
  const builtWbJson = buildWorldbookJson(ejsSource, WORLDBOOK_VERSION);
  assert.deepEqual(wbJson, builtWbJson, `${builtWorldbookName} 应与 buildWorldbookJson 产物完全一致`);
  assert.equal(wbJson?.entries?.['0']?.comment, `[mvu_plot]任务助手-剧情引导${WORLDBOOK_VERSION}`);
  assert.equal(wbJson?.entries?.['0']?.order, 1600);
  assert.equal(wbJson?.entries?.['0']?.constant, true);
  assert.equal(wbJson?.entries?.['0']?.disable, false);
  assert.equal(wbJson?.entries?.['0']?.ignoreBudget, true);
  assert.equal(wbJson?.entries?.['1']?.comment, `[mvu_plot]任务助手-变量更新${WORLDBOOK_VERSION}`);
  assert.equal(wbJson?.entries?.['1']?.order, 101500);
  assert.equal(wbJson?.entries?.['1']?.constant, true);
  assert.equal(wbJson?.entries?.['1']?.disable, false);
  assert.equal(wbJson?.entries?.['1']?.ignoreBudget, true);
  assert.ok(code.length > 5000, '产物内容过短');
  assert.doesNotMatch(code, /<\/script>/i, '产物不得包含未转义 </script>');
  assert.doesNotMatch(code, /UNNCore|unn-core-studio|unn-core-fab|unn_studio_fab_pos_v1|unn_qb_seen_progress/, '不得与 UNN 命名空间冲突');
  assert.match(code, /QuestHelperApp/);
  assert.match(code, /quest-helper-studio/);
  assert.match(code, /quest-helper-fab/);
  assert.match(code, /quest-helper-wand-item/);
  assert.match(code, /quest_helper_entry_mode_v1/);
  assert.match(code, /quest_helper_theme_v1/);
  assert.match(code, /quest_helper_reward_display_v1/);
  assert.match(code, /quest_helper_script_ref_v1/);
  assert.match(code, /v1\.4\.0/);
  assert.match(code, new RegExp(SCRIPT_VERSION.replace(/\./g, '\\.')));
  assert.match(code.slice(0, 512), new RegExp(`^//\\s*@version\\s+${SCRIPT_VERSION.replace(/[.+]/g, '\\$&')}`, 'm'), 'dist 头部必须写入 // @version 显式指纹');
  assert.doesNotThrow(() => new Function(code), '产物必须通过 new Function 语法校验');
  assert.doesNotThrow(() => new Function(`"use strict";\n${code}`), '产物必须兼容严格模式 / ES Module import');
});

test('worldbook/ 分片源码拼装结果与根目录 任务助手-世界书.ejs 及双条目导出完全一致', () => {
  const wbDir = path.join(__dirname, 'worldbook');
  assert.equal(fs.existsSync(wbDir), true, '应存在 worldbook/ 模块化源码目录');
  const expectedParts = [
    '00-header-data.ejs',
    '10-utils-region.js',
    '20-skeletons-micros.js',
    '30-rewards.js',
    '35-calendar-lore.js',
    '38-story-state.js',
    '40-notes-board-state.js',
    '45-bond-state.js',
    '48-story-prompt.js',
    '50-prompt-rules.js',
    '60-tpl-plot.ejs',
    '70-tpl-update.ejs',
  ];
  const actualParts = fs
    .readdirSync(wbDir)
    .filter((name) => /^\d{2}-.+\.(?:ejs|js)$/i.test(name))
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  assert.deepEqual(actualParts, expectedParts, 'worldbook/ 分片列表与顺序必须完整且无游离碎片');

  // 纯 .js 分片不得混入 EJS 定界符，且拼合后必须通过 JS 语法解析
  const jsParts = actualParts.filter((name) => name.endsWith('.js'));
  const jsCombined = jsParts
    .map((name) => fs.readFileSync(path.join(wbDir, name), 'utf8'))
    .join('');
  assert.doesNotMatch(jsCombined, /<%|%>/, 'worldbook/*.js 纯脚本分片不得包含 EJS 标签');
  assert.doesNotThrow(
    () => new Function('const _wbRole = "all"; const _emitPlot = true; const _emitUpdate = true; const _data = {};\n' + jsCombined),
    'worldbook/*.js 分片拼合后必须语法合法',
  );

  // 根目录整编文件必须与 worldbook/* 自动拼装结果逐字符完全一致，防止手工改写造成漂移（按 .gitattributes eol=lf 归一化行尾）
  const normalizedEjsSource = ejsSource.replace(/\r\n/g, '\n');
  const assembledWithBanner = assembleWorldbookSource({ eol: '\n' });
  assert.equal(normalizedEjsSource, assembledWithBanner, '任务助手-世界书.ejs 必须与 assembleWorldbookSource() 拼装结果完全一致（勿直接手改生成产物）');
  assert.equal(normalizedEjsSource.startsWith(`${WORLDBOOK_AUTOGEN_BANNER}\n`), true, '任务助手-世界书.ejs 首行须标注由 worldbook/* 自动拼装生成');
  assert.match(normalizedEjsSource.split('\n')[0], /由\s*worldbook\/\*\s*自动拼装生成/);

  // 剥除自动生成首行注释后与无头注释拼装完全相等，且双条目导出不受头注释影响
  const assembledRaw = assembleWorldbookSource({ includeBanner: false, eol: '\n' });
  assert.equal(stripWorldbookAutogenBanner(normalizedEjsSource), assembledRaw, '剥除自动生成头注释后须与无头注释分片拼装逐字节一致');
  assert.deepEqual(
    buildWorldbookJson(ejsSource, WORLDBOOK_VERSION),
    buildWorldbookJson(assembledRaw, WORLDBOOK_VERSION),
    '首行自动生成注释不得进入导出双条目世界书 JSON',
  );

  // 带头注释的整编 EJS 与无头注释拼装在各模式下渲染输出完全一致（0 字节偏差）
  const samples = [
    { stat: { 主角: { 等级: 5 }, 世界: { 地点: '铁炉堡', 时间: '复兴纪元488年-3月-10日-12:00' }, 事件: {} }, opts: {} },
    {
      stat: {
        主角: { 等级: 8 },
        世界: { 地点: '雾晶港-北码头', 时间: '复兴纪元488年-3月-12日-09:00' },
        任务列表: { '雾港走私案（个人）': { 状态: '进行中' } },
        事件: {
          任务情报板: {
            区域键: '雾晶港',
            区域: '雾晶港',
            更新日: '复兴纪元488年-3月-11日',
            列表: [
              { id: 'q1', 类别: '剧情任务', 等级: 'B', 标题: '雾港走私案', 方式: '调查', 真相: '【悬疑反转】商盟转移禁运核', 预期收益: ['武器 ×1', '材料 ×2'] },
            ],
          },
        },
      },
      opts: { chat: [{ is_user: true, mes: '我去码头看看。' }], lastUserMessageId: 0 },
    },
    {
      stat: {
        世界: { 地点: '白石镇', 时间: '复兴纪元488年-3月-16日-10:00' },
        任务列表: { 白石暗潮: { 状态: '进行中' } },
        事件: {
          任务情报板: {
            区域键: '白石镇',
            区域: '白石镇',
            更新日: '复兴纪元488年-3月-10日',
            列表: [
              { id: 'q1', 类别: '剧情任务', 等级: 'B', 标题: '白石暗潮', 方式: '调查', 预期收益: ['护符 ×1'], 更新日: '复兴纪元488年-3月-10日' },
            ],
          },
        },
      },
      opts: {},
    },
  ];
  for (const { stat, opts } of samples) {
    assert.equal(
      renderEjs(stat, { ...opts, source: normalizedEjsSource }),
      renderEjs(stat, { ...opts, source: assembledRaw }),
      '整编拼装版与无头注释分片版渲染输出必须逐字符相等',
    );
  }
});

test('脚本版本号配置与实时最新版本拉取：归一化、Semver排序与 GitHub / jsDelivr 回退', async () => {
  assert.equal(DEFAULT_SCRIPT_REF, 'main');
  assert.equal(normalizeScriptRef(' @v1.4.0 '), 'v1.4.0');
  assert.equal(normalizeScriptRef('main'), 'main');
  assert.equal(normalizeScriptRef('../evil'), '');
  assert.equal(normalizeScriptRef('/v1.4.0'), '');
  assert.equal(normalizeScriptRef('v1.4.0?x=1'), '');
  assert.ok(compareSemverTags('v1.10.0', 'v1.4.2') < 0);
  assert.ok(compareSemverTags('v1.4.2', 'v1.4.1') < 0);

  // 更新红点判定边界
  assert.equal(hasNewerScriptVersion('v1.4.4', { loadedRef: 'v1.4.3', scriptVersion: 'v1.4.3' }), true);
  assert.equal(hasNewerScriptVersion('v1.4.4', { loadedRef: 'v1.4.4', scriptVersion: 'v1.4.4' }), false);
  assert.equal(hasNewerScriptVersion('v1.4.4', { loadedRef: 'main', scriptVersion: 'v1.4.3' }), true);
  assert.equal(hasNewerScriptVersion('v1.4.4', { loadedRef: 'main', scriptVersion: 'v1.4.4' }), false);
  assert.equal(hasNewerScriptVersion('', { loadedRef: 'v1.4.3', scriptVersion: 'v1.4.3' }), false);

  // 世界书子标题识别与脚本版本匹配校验（决定红点提醒）
  assert.equal(extractVersionFromText('任务助手v1.4.4'), 'v1.4.4');
  assert.equal(extractVersionFromText('任务助手 1.4.5'), 'v1.4.5');
  assert.equal(extractVersionFromText('任务助手'), '');

  const wbMatched = inspectWorldbookEntries([
    {
      bookName: '其他世界书',
      entries: [{ name: '无关设定', enabled: true, content: '一些设定' }],
    },
    {
      bookName: '命定任务助手v1.4.4',
      entries: [
        { name: '任务助手v1.4.3', enabled: false, content: '// 独立任务助手世界书条目\n/事件/任务情报板' },
        { name: '任务助手v1.4.4', enabled: true, content: '// 独立任务助手世界书条目\n/事件/任务情报板' },
      ],
    },
  ]);
  assert.equal(wbMatched.found, true);
  assert.equal(wbMatched.enabled, true);
  assert.equal(wbMatched.version, 'v1.4.4');
  assert.equal(wbMatched.title, '任务助手v1.4.4');

  // 兜底从正文 @version 或世界书书名读取版本
  const wbContentVer = inspectWorldbookEntries([
    { bookName: '自定义世界书', entries: [{ name: '自定义标题', enabled: true, content: '// @version v1.4.5\n/事件/任务情报板' }] },
  ]);
  assert.equal(wbContentVer.version, 'v1.4.5');

  // 匹配时不显示红点，不匹配时亮红点建议更新
  assert.deepEqual(
    checkWorldbookCompatibility(wbMatched, { loadedRef: '1.4.4', scriptVersion: 'v1.4.5' }).mismatch,
    false,
  );
  assert.equal(
    checkWorldbookCompatibility(wbMatched, { loadedRef: '1.4.4', scriptVersion: 'v1.4.5' }).status,
    'matched',
  );
  const wbMismatch = checkWorldbookCompatibility(wbMatched, { loadedRef: 'v1.4.5', scriptVersion: 'v1.4.5' });
  assert.equal(wbMismatch.status, 'mismatch');
  assert.equal(wbMismatch.mismatch, true);
  const wbMainMatched = checkWorldbookCompatibility(wbContentVer, { loadedRef: 'main', scriptVersion: 'v1.4.5' });
  assert.equal(wbMainMatched.status, 'matched');
  assert.equal(wbMainMatched.mismatch, false);
  assert.equal(
    checkWorldbookCompatibility({ supported: true, found: false }, { loadedRef: 'v1.4.5' }).mismatch,
    false,
  );
  assert.equal(
    checkWorldbookCompatibility({ supported: true, found: true, enabled: false, version: 'v1.4.5' }, { loadedRef: 'v1.4.5' }).mismatch,
    true,
  );

  // 双条目世界书（双 [mvu_plot]）检测：完整匹配 / 半启用提醒 / 旧 [mvu_update] 迁移提醒 / 版本冲突提醒
  const wbDualOk = inspectWorldbookEntries([
    {
      bookName: '命定任务助手世界书',
      entries: [
        { name: '[mvu_plot]任务助手-剧情引导v1.4.8', enabled: true, content: '// @role plot\n/事件/任务情报板' },
        { name: '[mvu_plot]任务助手-变量更新v1.4.8', enabled: true, content: '// @role update\n<任务情报板变量更新协议>\n/事件/任务情报板' },
      ],
    },
  ]);
  assert.equal(wbDualOk.dualMode, true);
  assert.equal(wbDualOk.enabled, true);
  assert.equal(wbDualOk.legacyMvuUpdate, undefined);
  assert.equal(wbDualOk.version, 'v1.4.8');
  assert.deepEqual(wbDualOk.titles, ['[mvu_plot]任务助手-剧情引导v1.4.8', '[mvu_plot]任务助手-变量更新v1.4.8']);
  assert.equal(checkWorldbookCompatibility(wbDualOk, { loadedRef: 'v1.4.8', scriptVersion: 'v1.4.8' }).status, 'matched');

  const wbDualLegacyUpdate = inspectWorldbookEntries([
    {
      bookName: '旧版命定任务助手世界书',
      entries: [
        { name: '[mvu_plot]任务助手-剧情引导v1.4.8', enabled: true, content: '// @role plot\n/事件/任务情报板' },
        { name: '[mvu_update]任务助手-变量更新v1.4.8', enabled: true, content: '// @role update\n<任务情报板变量更新协议>\n/事件/任务情报板' },
      ],
    },
  ]);
  assert.equal(wbDualLegacyUpdate.dualMode, true);
  assert.equal(wbDualLegacyUpdate.legacyMvuUpdate, true);
  assert.equal(wbDualLegacyUpdate.legacyUpdateEntries?.length, 1);
  const compatLegacyUpdate = checkWorldbookCompatibility(wbDualLegacyUpdate, { loadedRef: 'v1.4.8', scriptVersion: 'v1.4.8' });
  assert.equal(compatLegacyUpdate.status, 'legacy_mvu_update');
  assert.equal(compatLegacyUpdate.mismatch, true);
  assert.match(compatLegacyUpdate.message, /《旧版命定任务助手世界书》中的「\[mvu_update\]任务助手-变量更新v1\.4\.8」/);
  assert.doesNotMatch(compatLegacyUpdate.message, /剧情引导v1\.4\.8/);

  const wbDualPartial = inspectWorldbookEntries([
    {
      bookName: '命定任务助手世界书',
      entries: [
        { name: '[mvu_plot]任务助手-剧情引导v1.4.8', enabled: true, content: '// @role plot\n/事件/任务情报板' },
        { name: '[mvu_plot]任务助手-变量更新v1.4.8', enabled: false, content: '// @role update\n<任务情报板变量更新协议>' },
      ],
    },
  ]);
  assert.equal(wbDualPartial.partialDisabled, true);
  assert.equal(wbDualPartial.missingRole, 'update');
  const compatPartial = checkWorldbookCompatibility(wbDualPartial, { loadedRef: 'v1.4.8', scriptVersion: 'v1.4.8' });
  assert.equal(compatPartial.status, 'partial_disabled');
  assert.equal(compatPartial.mismatch, true);
  assert.match(compatPartial.message, /《命定任务助手世界书》中的「\[mvu_plot\]任务助手-剧情引导v1\.4\.8」/);

  // 全部停用时，disabled 文案应透出检出条目来源；最小 mock 无书名/标题时不出现空括号
  const wbAllDisabled = inspectWorldbookEntries([
    {
      bookName: '旧世界书',
      entries: [
        { name: '[mvu_plot]任务助手-剧情引导v3.15.0', enabled: false, content: '// @role plot\n/事件/任务情报板' },
      ],
    },
  ]);
  const compatDisabledLoc = checkWorldbookCompatibility(wbAllDisabled, { loadedRef: 'v3.15.0', scriptVersion: 'v3.15.0' });
  assert.equal(compatDisabledLoc.status, 'disabled');
  assert.match(compatDisabledLoc.message, /《旧世界书》中的「\[mvu_plot\]任务助手-剧情引导v3\.15\.0」/);
  assert.doesNotMatch(
    checkWorldbookCompatibility({ supported: true, found: true, enabled: false, version: 'v1.4.5' }, { loadedRef: 'v1.4.5' }).message,
    /（）/,
  );

  // 旧版已禁用 + 仅启用半边双条目时，仍应报 partial_disabled
  const wbDisabledLegacyPlusHalfDual = inspectWorldbookEntries([
    {
      bookName: '主世界书',
      entries: [
        { name: '[mvu_plot][mvu_update]任务助手v1.4.8', enabled: false, content: '// @version v1.4.8\n/事件/任务情报板' },
        { name: '[mvu_plot]任务助手-剧情引导v1.4.9', enabled: true, content: '// @role plot\n/事件/任务情报板' },
      ],
    },
  ]);
  assert.equal(wbDisabledLegacyPlusHalfDual.partialDisabled, true);
  assert.equal(wbDisabledLegacyPlusHalfDual.missingRole, 'update');

  // 旧版联合条目与分拆条目混开：报 legacy_dual_mixed，且报错文案直接定位书名与条目标题
  const wbLegacyMixed = inspectWorldbookEntries([
    {
      bookName: '主世界书',
      entries: [
        { name: '[mvu_plot][mvu_update]任务助手v1.4.8', enabled: true, content: '// @version v1.4.8\n/事件/任务情报板' },
        { name: '[mvu_plot]任务助手-变量更新v1.4.9', enabled: true, content: '// @role update\n<任务情报板变量更新协议>' },
      ],
    },
  ]);
  assert.equal(wbLegacyMixed.legacyDualMixed, true);
  assert.equal(wbLegacyMixed.legacyEntries?.length, 1);
  const compatLegacyMixed = checkWorldbookCompatibility(wbLegacyMixed, { loadedRef: 'v1.4.9', scriptVersion: 'v1.4.9' });
  assert.equal(compatLegacyMixed.status, 'legacy_dual_mixed');
  assert.match(compatLegacyMixed.message, /《主世界书》中的「\[mvu_plot\]\[mvu_update\]任务助手v1\.4\.8」/);

  // 同角色条目重复启用：报 duplicate_role，并定位重复条目来源
  const wbDupRole = inspectWorldbookEntries([
    {
      bookName: '主世界书',
      entries: [
        { name: '[mvu_plot]任务助手-剧情引导v1.4.9', enabled: true, content: '// @role plot\n/事件/任务情报板' },
        { name: '[mvu_plot]任务助手-变量更新v1.4.9', enabled: true, content: '// @role update\n<任务情报板变量更新协议>' },
        { name: '[mvu_plot]任务助手-变量更新副本', enabled: true, content: '// @role update\n<任务情报板变量更新协议>' },
      ],
    },
  ]);
  assert.equal(wbDupRole.duplicateConflict, true);
  const compatDupRole = checkWorldbookCompatibility(wbDupRole, { loadedRef: 'v1.4.9', scriptVersion: 'v1.4.9' });
  assert.equal(compatDupRole.status, 'duplicate_role');
  assert.match(compatDupRole.message, /《主世界书》中的「\[mvu_plot\]任务助手-变量更新v1\.4\.9」/);
  assert.match(compatDupRole.message, /《主世界书》中的「\[mvu_plot\]任务助手-变量更新副本」/);
  assert.doesNotMatch(compatDupRole.message, /剧情引导v1\.4\.9/);

  // 多角色同时重复且超过展示上限（max=4）时，应截断并附「等 N 项」，且空书名/空标题兜底正常
  const wbDupOverflow = inspectWorldbookEntries([
    {
      bookName: '',
      entries: [
        { name: '', enabled: true, content: '// @role plot\n/事件/任务情报板' },
        { name: '[mvu_plot]任务助手-剧情引导B', enabled: true, content: '// @role plot\n/事件/任务情报板' },
        { name: '[mvu_plot]任务助手-剧情引导C', enabled: true, content: '// @role plot\n/事件/任务情报板' },
        { name: '[mvu_plot]任务助手-变量更新A', enabled: true, content: '// @role update\n<任务情报板变量更新协议>' },
        { name: '[mvu_plot]任务助手-变量更新B', enabled: true, content: '// @role update\n<任务情报板变量更新协议>' },
      ],
    },
  ]);
  assert.equal(wbDupOverflow.duplicateEntries?.length, 5);
  const compatDupOverflow = checkWorldbookCompatibility(wbDupOverflow, { loadedRef: 'v3.15.0', scriptVersion: 'v3.15.0' });
  assert.equal(compatDupOverflow.status, 'duplicate_role');
  assert.match(compatDupOverflow.message, /「未命名条目」/);
  assert.match(compatDupOverflow.message, /等 5 项/);

  // 双条目其中一条缺版本号：报 version_unannotated（不再误判 matched），并点名未标注条目且不混入已标注条目
  const wbMissingRoleVer = inspectWorldbookEntries([
    {
      bookName: '命定任务助手世界书',
      entries: [
        { name: '[mvu_plot]任务助手-剧情引导v1.4.9', enabled: true, content: '// @role plot\n/事件/任务情报板' },
        { name: '[mvu_plot]任务助手-变量更新', enabled: true, content: '// @role update\n<任务情报板变量更新协议>' },
      ],
    },
  ]);
  assert.equal(wbMissingRoleVer.missingRoleVersion, true);
  const compatUnannotated = checkWorldbookCompatibility(wbMissingRoleVer, { loadedRef: 'v1.4.9', scriptVersion: 'v1.4.9' });
  assert.equal(compatUnannotated.status, 'version_unannotated');
  assert.equal(compatUnannotated.mismatch, true);
  assert.match(compatUnannotated.message, /《命定任务助手世界书》中的「\[mvu_plot\]任务助手-变量更新」/);
  assert.doesNotMatch(compatUnannotated.message, /剧情引导v1\.4\.9/);

  const wbDualConflict = inspectWorldbookEntries([
    {
      bookName: '命定任务助手世界书',
      entries: [
        { name: '[mvu_plot]任务助手-剧情引导v1.4.8', enabled: true, content: '// @role plot\n/事件/任务情报板' },
        { name: '[mvu_plot]任务助手-变量更新v1.4.9', enabled: true, content: '// @role update\n<任务情报板变量更新协议>' },
      ],
    },
  ]);
  assert.equal(wbDualConflict.versionConflict, true);
  const compatConflict = checkWorldbookCompatibility(wbDualConflict, { loadedRef: 'v1.4.9', scriptVersion: 'v1.4.9' });
  assert.equal(compatConflict.status, 'mismatch');
  assert.equal(compatConflict.mismatch, true);
  assert.match(compatConflict.message, /《命定任务助手世界书》中的「\[mvu_plot\]任务助手-剧情引导v1\.4\.8」/);
  assert.match(compatConflict.message, /《命定任务助手世界书》中的「\[mvu_plot\]任务助手-变量更新v1\.4\.9」/);

  // 版本冲突时：标题无版本但正文 @version 标版本应补 [vX.Y.Z]；标题含大写 V 或无 v 前缀版本不得重复拼接 [vX.Y.Z]
  const wbDualConflictVerFmt = inspectWorldbookEntries([
    {
      bookName: '自定义世界书',
      entries: [
        { name: '[mvu_plot]自定义剧情条', enabled: true, content: '// @version v3.14.0\n// @role plot\n/事件/任务情报板' },
        { name: '[mvu_plot]任务助手-变量更新 V3.15.0', enabled: true, content: '// @role update\n<任务情报板变量更新协议>' },
      ],
    },
    {
      bookName: '另一本世界书',
      entries: [
        { name: '[mvu_plot]任务助手-剧情引导 3.13.0', enabled: true, content: '// @role plot\n/事件/任务情报板' },
      ],
    },
  ]);
  const compatConflictVerFmt = checkWorldbookCompatibility(
    { ...wbDualConflictVerFmt, duplicateConflict: false },
    { loadedRef: 'v3.15.0', scriptVersion: 'v3.15.0' },
  );
  assert.equal(compatConflictVerFmt.status, 'mismatch');
  assert.match(compatConflictVerFmt.message, /《自定义世界书》中的「\[mvu_plot\]自定义剧情条」\[v3\.14\.0\]/);
  assert.match(compatConflictVerFmt.message, /《自定义世界书》中的「\[mvu_plot\]任务助手-变量更新 V3\.15\.0」/);
  assert.doesNotMatch(compatConflictVerFmt.message, /V3\.15\.0」\[v3\.15\.0\]/);
  assert.match(compatConflictVerFmt.message, /《另一本世界书》中的「\[mvu_plot\]任务助手-剧情引导 3\.13\.0」/);
  assert.doesNotMatch(compatConflictVerFmt.message, /3\.13\.0」\[v3\.13\.0\]/);

  // 主世界书防误伤 & 版本提取边界（多数字标题取末段、主世界书书名不污染、缺 [mvu_plot] 标签告警、多书合并、partial_disabled 指明角色）
  assert.equal(extractVersionFromText('2.0版 任务助手v1.4.8'), 'v1.4.8');
  assert.equal(isQuestAssistantEntry({ name: '事件链路与任务情报板适配说明', enabled: true, content: '请勿手改 /事件/任务情报板 字段。' }), false);
  // 命定之诗原版主世界书自带的 [mvu_update] 条目（含"变量更新"字样）绝不能被误判为任务助手条目
  assert.equal(
    isQuestAssistantEntry({
      name: '[本体][变量][mvu_update]变量更新规则',
      enabled: true,
      content: 'variables_update_rules: ...',
    }),
    false,
  );
  assert.equal(
    isQuestAssistantEntry({
      name: '[DLC][扩展][边陲之国][mvu_update]莉莉变量更新规则',
      enabled: true,
      content: 'variables_update_rules: ...',
    }),
    false,
  );
  const wbMainBookSafe = inspectWorldbookEntries([
    {
      bookName: '命定之诗v4.3.4',
      entries: [
        { name: '[本体][变量][mvu_update]变量更新规则', enabled: true, content: 'variables_update_rules: ...' },
        { name: '[DLC][扩展][边陲之国][mvu_update]莉莉变量更新规则', enabled: true, content: 'variables_update_rules: ...' },
        { name: '事件适配备忘', enabled: true, content: '可参考 /事件/任务情报板 与 任务情报板 路径' },
        { name: '[mvu_plot]任务助手-剧情引导', enabled: true, content: '// @role plot\n<任务情报板>...</任务情报板>' },
      ],
    },
    {
      bookName: '自建补充书',
      entries: [
        { name: '[mvu_plot]任务助手-变量更新', enabled: true, content: '// @role update\n<任务情报板变量更新协议>' },
      ],
    },
  ]);
  assert.equal(wbMainBookSafe.version, '');
  assert.equal(wbMainBookSafe.duplicateConflict, undefined);
  assert.equal(wbMainBookSafe.legacyDualMixed, undefined);
  assert.equal(wbMainBookSafe.bookName, '命定之诗v4.3.4 / 自建补充书');

  // 第三方双 [mvu_plot] 世界书即使沿用通用 // @version / // @role / const _wbRole 标识，绝不得误判为任务助手或报同角色重复
  assert.equal(
    isQuestAssistantEntry({
      name: '[mvu_plot]群像助手-剧情引导v0.1.0',
      enabled: true,
      content: '// @version v0.1.0\n// @role plot\nconst _wbRole = \'plot\';\n<群像剧场引导>',
    }),
    false,
  );
  const wbWithThirdPartyDual = inspectWorldbookEntries([
    {
      bookName: '命定任务助手世界书v3.9.0',
      entries: [
        { name: '[mvu_plot]任务助手-剧情引导v3.9.0', enabled: true, content: '// @version v3.9.0\n// @role plot\n/事件/任务情报板' },
        { name: '[mvu_plot]任务助手-变量更新v3.9.0', enabled: true, content: '// @version v3.9.0\n// @role update\n<任务情报板变量更新协议>' },
      ],
    },
    {
      bookName: '命定群像助手世界书v0.1.0',
      entries: [
        { name: '[mvu_plot]群像助手-剧情引导v0.1.0', enabled: true, content: '// @version v0.1.0\n// @role plot\nconst _wbRole = \'plot\';\n<群像剧场引导>' },
        { name: '[mvu_plot]群像助手-变量更新v0.1.0', enabled: true, content: '// @version v0.1.0\n// @role update\nconst _wbRole = \'update\';\n<群像状态更新协议>' },
      ],
    },
  ]);
  assert.equal(wbWithThirdPartyDual.version, 'v3.9.0');
  assert.equal(wbWithThirdPartyDual.duplicateConflict, undefined);
  assert.equal(checkWorldbookCompatibility(wbWithThirdPartyDual, { loadedRef: 'v3.9.0', scriptVersion: 'v3.9.0' }).status, 'matched');

  // 标题带「任务助手」的空分组分隔符、说明/备忘、仓库链接致谢或外部 qa_event_hooks 联动条目绝不得误判为旧版单条目
  assert.equal(isQuestAssistantEntry({ name: '=== 任务助手 ===', enabled: true, content: '' }), false);
  assert.equal(isQuestAssistantEntry({ name: '任务助手使用说明', enabled: true, content: '请配合 https://github.com/yue-234/quest-assistant 使用。' }), false);
  assert.equal(isQuestAssistantEntry({ name: '插件来源致谢', enabled: true, content: '项目仓库：https://github.com/yue-234/quest-assistant' }), false);
  assert.equal(
    isQuestAssistantEntry({
      name: '任务助手-事件链联动配置',
      enabled: true,
      content: '<%_ /* 允许行动笔记写入 /事件/任务情报板/笔记/my_chain */\nsetvar("qa_event_hooks", { my_chain: { enabled: true } }); _%>',
    }),
    false,
  );
  // 第三方事件链条目即使带有 // @version 注释并提及 /事件/任务情报板/笔记/...，也绝不得误判为任务助手条目
  assert.equal(
    isQuestAssistantEntry({
      name: '事件链-钟楼调查联动',
      enabled: true,
      content: '<%_ // @version v1.0.0\n// 行动笔记写入 /事件/任务情报板/笔记/clocktower\nsetvar("qa_event_hooks", { clocktower: { active: true, notes: true } }); _%>',
    }),
    false,
  );
  // 第三方创意工坊兼容 DLC 或纯说明条目即使标题含「任务助手」且正文提及 `/事件/任务情报板/任务日记` 等路径，绝不得误判为旧版单条目
  assert.equal(
    isQuestAssistantEntry({
      name: '[WS][DLC][扩展][【兼容任务助手/测试中不稳定】非战斗检定与史诗任务生成][史诗任务]触发',
      enabled: true,
      content: '<epic_quest_cot_protocol>\n- *间章日记联动*：切入或结算【间章】时，在 `/事件/任务情报板/任务日记` 中新建主篇或追加本章`续篇`\n</epic_quest_cot_protocol>\n<%#\n{ workshop_entry: { version: 1 } }\n%>',
    }),
    false,
  );
  assert.equal(
    isQuestAssistantEntry({
      name: '任务助手注意事项',
      enabled: true,
      content: '数据保存在 /事件/任务情报板 下，请勿手改。',
    }),
    false,
  );
  const wbWithNoisyNotes = inspectWorldbookEntries([
    {
      bookName: '命定之诗与黄昏之歌v4.3',
      entries: [
        {
          name: '[WS][DLC][扩展][【兼容任务助手/测试中不稳定】非战斗检定与史诗任务生成][史诗任务]触发',
          enabled: true,
          content: '<epic_quest_cot_protocol>\n在 `/事件/任务情报板/任务日记` 中新建主篇\n</epic_quest_cot_protocol>',
        },
        { name: '任务助手注意事项', enabled: true, content: '请勿手改 /事件/任务情报板 数据。' },
      ],
    },
    {
      bookName: '命定任务助手世界书v3.15.0',
      entries: [
        { name: '--- 任务助手 ---', enabled: true, content: '' },
        { name: '任务助手说明与地址', enabled: true, content: '仓库：https://github.com/yue-234/quest-assistant' },
        { name: '[mvu_plot]任务助手-剧情引导v3.15.0', enabled: true, content: '// @version v3.15.0\n// @role plot\n/事件/任务情报板' },
        { name: '[mvu_plot]任务助手-变量更新v3.15.0', enabled: true, content: '// @version v3.15.0\n// @role update\n<任务情报板变量更新协议>' },
      ],
    },
    {
      bookName: '第三方事件链世界书',
      entries: [
        { name: '任务助手事件链适配', enabled: true, content: 'setvar("qa_event_hooks", { demo: { notes: true } }); // /事件/任务情报板/笔记/demo' },
        { name: '事件链-钟楼调查联动', enabled: true, content: '// @version v1.0.0\n// /事件/任务情报板/笔记/clocktower\nsetvar("qa_event_hooks", { clocktower: { active: true } });' },
      ],
    },
  ]);
  assert.equal(wbWithNoisyNotes.legacyDualMixed, undefined);
  assert.equal(wbWithNoisyNotes.duplicateConflict, undefined);
  assert.equal(wbWithNoisyNotes.version, 'v3.15.0');
  assert.equal(checkWorldbookCompatibility(wbWithNoisyNotes, { loadedRef: 'v3.15.0', scriptVersion: 'v3.15.0' }).status, 'matched');

  const wbMissingMvuTag = inspectWorldbookEntries([
    {
      bookName: '主世界书',
      entries: [
        { name: '剧情引导v1.4.8', enabled: true, content: '// @role plot\n<任务情报板>...</任务情报板>' },
        { name: '[mvu_plot]任务助手-变量更新v1.4.8', enabled: true, content: '// @role update\n<任务情报板变量更新协议>' },
      ],
    },
  ]);
  assert.equal(wbMissingMvuTag.missingMvuTag, true);
  const compatMissingTag = checkWorldbookCompatibility(wbMissingMvuTag, { loadedRef: 'v1.4.8', scriptVersion: 'v1.4.8' });
  assert.equal(compatMissingTag.status, 'missing_mvu_tag');
  assert.equal(compatMissingTag.mismatch, true);
  assert.match(compatMissingTag.message, /《主世界书》中的「剧情引导v1\.4\.8」/);
  assert.match(compatPartial.message, /变量更新 \[mvu_plot\]/);

  // buildWorldbookJson 双 [mvu_plot] 子条目派生、版本一致性校验、角色隔离、主模型单轮重扫时序与标准协议校验
  assert.throws(() => buildWorldbookJson('no role marker', WORLDBOOK_VERSION), /_wbRole/);
  assert.throws(() => buildWorldbookJson(ejsSource, 'v9.9.9'), /@version/);
  const dualJson = buildWorldbookJson(ejsSource, WORLDBOOK_VERSION);
  assert.equal(dualJson.entries['0'].comment, `[mvu_plot]任务助手-剧情引导${WORLDBOOK_VERSION}`);
  assert.equal(dualJson.entries['0'].order, 1600);
  assert.equal(dualJson.entries['0'].ignoreBudget, true);
  assert.equal(dualJson.entries['1'].comment, `[mvu_plot]任务助手-变量更新${WORLDBOOK_VERSION}`);

  // 纯前端升级兼容：脚本 v2.0.1（worldbookVersion: v2.0.0）与 v2.0.0 世界书应判定 matched（0 告警），旧版 v1.4.13 仍报 mismatch
  const wbV200 = { supported: true, found: true, enabled: true, version: 'v2.0.0' };
  const compatV201 = checkWorldbookCompatibility(wbV200, { loadedRef: 'main', scriptVersion: 'v2.0.1', worldbookVersion: 'v2.0.0' });
  assert.equal(compatV201.status, 'matched');
  assert.equal(compatV201.mismatch, false);
  assert.match(compatV201.message, /沿用 v2\.0\.0/);
  const compatV201Tag = checkWorldbookCompatibility(wbV200, { loadedRef: 'v2.0.1', scriptVersion: 'v2.0.1', worldbookVersion: 'v2.0.0' });
  assert.equal(compatV201Tag.status, 'matched');
  assert.equal(compatV201Tag.mismatch, false);
  const compatV1413 = checkWorldbookCompatibility({ supported: true, found: true, enabled: true, version: 'v1.4.13' }, { loadedRef: 'main', scriptVersion: 'v2.0.1', worldbookVersion: 'v2.0.0' });
  assert.equal(compatV1413.status, 'mismatch');
  assert.equal(compatV1413.mismatch, true);
  assert.equal(compatV1413.mismatchDirection, 'worldbook_outdated');
  assert.match(compatV1413.message, /建议更新世界书至 v2\.0\.0/);

  // 世界书高于当前脚本时（例如已导入 v2.1.0 世界书但脚本还停留在 v2.0.3），必须引导更新脚本而非退回旧版世界书
  const compatWbNewer = checkWorldbookCompatibility(
    { supported: true, found: true, enabled: true, version: 'v2.1.0' },
    { loadedRef: 'v2.0.3', scriptVersion: 'v2.0.3', worldbookVersion: 'v2.0.3' },
  );
  assert.equal(compatWbNewer.status, 'mismatch');
  assert.equal(compatWbNewer.mismatch, true);
  assert.equal(compatWbNewer.mismatchDirection, 'script_outdated');
  assert.match(compatWbNewer.message, /高于当前脚本.*请更新或切换脚本/);
  assert.doesNotMatch(compatWbNewer.message, /建议更新世界书/);
  assert.deepEqual(worldbookCompatibilityBadge(compatWbNewer, {}), { text: '脚本偏低 · 请更新脚本', tone: 'warn' });

  assert.equal(dualJson.entries['1'].order, 101500);
  assert.equal(dualJson.entries['1'].ignoreBudget, true);
  assert.doesNotMatch(dualJson.entries['0'].comment, /\[mvu_update\]/i);
  assert.doesNotMatch(dualJson.entries['1'].comment, /\[mvu_update\]/i);

  // 边界兼容补充：无 @role 单条目不因 [mvu_plot] 误报半启用、禁用旧 [mvu_update] 不误报、legacy_mvu_update 优先及徽章全覆盖
  const wbSingleWithPlotTag = inspectWorldbookEntries([
    {
      bookName: '主世界书',
      entries: [
        { name: '[mvu_plot]任务助手v1.4.8', enabled: true, content: '<任务情报板>...</任务情报板>\n任务情报板变量更新规则' },
      ],
    },
  ]);
  assert.equal(checkWorldbookCompatibility(wbSingleWithPlotTag, { loadedRef: 'v1.4.8', scriptVersion: 'v1.4.8' }).status, 'matched');

  const wbSingleLegacyUpdateTag = inspectWorldbookEntries([
    {
      bookName: '主世界书',
      entries: [
        { name: '[mvu_update]任务助手v1.4.8', enabled: true, content: '// @version v1.4.8\n/事件/任务情报板' },
      ],
    },
  ]);
  assert.equal(checkWorldbookCompatibility(wbSingleLegacyUpdateTag, { loadedRef: 'v1.4.8', scriptVersion: 'v1.4.8' }).status, 'legacy_mvu_update');

  const wbDualWithDisabledLegacy = inspectWorldbookEntries([
    {
      bookName: '命定任务助手世界书',
      entries: [
        { name: '[mvu_plot]任务助手-剧情引导v1.4.8', enabled: true, content: '// @role plot\n/事件/任务情报板' },
        { name: '[mvu_plot]任务助手-变量更新v1.4.8', enabled: true, content: '// @role update\n<任务情报板变量更新协议>' },
        { name: '[mvu_update]任务助手-变量更新v1.4.7', enabled: false, content: '// @role update\n<任务情报板变量更新协议>' },
      ],
    },
  ]);
  assert.equal(checkWorldbookCompatibility(wbDualWithDisabledLegacy, { loadedRef: 'v1.4.8', scriptVersion: 'v1.4.8' }).status, 'matched');

  assert.deepEqual(
    worldbookCompatibilityBadge({ status: 'legacy_mvu_update', mismatch: true }, {}),
    { text: '含旧 [mvu_update] 前缀', tone: 'warn' },
  );
  assert.deepEqual(
    worldbookCompatibilityBadge({ status: 'missing_mvu_tag', mismatch: true }, {}),
    { text: '缺少 [mvu_plot] 标签', tone: 'warn' },
  );
  assert.deepEqual(
    worldbookCompatibilityBadge({ status: 'matched', mismatch: false }, {}),
    { text: '✓ 与脚本匹配', tone: 'ok' },
  );

  const plotSrc = dualJson.entries['0'].content;
  const updateSrc = dualJson.entries['1'].content;

  // 主模型单轮重扫时序：点重扫时消息数=10，用户发消息后消息数=11（末尾 is_user: true）→ plot 与 update 同步命中 rescan 且空板补剧情与词条
  const mainTurnChat11 = Array.from({ length: 11 }, (_, idx) => ({
    is_user: idx % 2 === 0,
    is_system: false,
    mes: idx === 10 ? '我们先打听一下潮汐后续的情况。' : '对话',
  }));
  const extraChat12 = [
    ...mainTurnChat11,
    { is_user: false, is_system: false, mes: 'AI 正文刚落地' },
  ];
  const extraRescanStat = {
    世界: { 地点: '卡拉什利亚斯-巡天王庭', 时间: '复兴纪元488年-5月-26日' },
    任务列表: {},
    事件: {
      任务情报板: {
        区域键: '铁炉堡',
        区域: '铁炉堡',
        更新日: '复兴纪元488年-5月-26日',
        意向: ['q_locked'],
        待重扫: { 楼层: '9', 消息数: '10' },
        列表: [
          {
            id: 'q_locked',
            类别: '支线任务',
            等级: 'B',
            标题: '潮汐后续',
            方式: '调查',
            摘要: '港务官密报异常',
          },
          {
            id: 'q_old_side',
            类别: '支线任务',
            等级: 'D',
            标题: '旧城巡逻',
            方式: '委托',
            摘要: '常规巡防工作',
          },
        ],
      },
    },
  };
  const storyRelocateStat = {
    世界: { 地点: '卡拉什利亚斯-巡天王庭', 时间: '复兴纪元488年-5月-26日' },
    任务列表: {
      '王庭裂隙': { 状态: '进行中', 进展: '[5月-25日] 收到王庭密函' },
    },
    事件: {
      任务情报板: {
        区域键: '铁炉堡',
        区域: '铁炉堡',
        更新日: '复兴纪元488年-5月-26日',
        列表: [
          {
            id: 'q_story',
            类别: '剧情任务',
            等级: 'A',
            标题: '王庭裂隙',
            方式: '调查',
            摘要: '王庭深处魔力紊乱',
            真相: '旧日封印松动',
            预期收益: ['传说王庭徽章 ×1', '金币 ×300'],
          },
        ],
      },
    },
  };
  const plotOut = renderEjs(storyRelocateStat, { chat: extraChat12, lastUserMessageId: 10, source: plotSrc });
  const plotRescanOut = renderEjs(extraRescanStat, { chat: mainTurnChat11, lastUserMessageId: 10, source: plotSrc });
  const updateOut = renderEjs(extraRescanStat, { chat: mainTurnChat11, lastUserMessageId: 10, source: updateSrc });

  // plot 零加粗、零 Patch、零变量协议，且在 relocate + 活跃剧情任务下仍保留三条铁律、演化与完结、收益边界与当前环境
  assert.equal((plotOut.match(/\*\*[^*]+\*\*/g) || []).length, 0, 'plot 模式不得包含加粗红线');
  assert.doesNotMatch(plotOut, /variables_update_rules|任务情报板变量更新协议|兑现Patch|失效Patch|完结移出|生成规格|严禁/);
  assert.match(plotOut, /当前环境:/);
  assert.match(plotOut, /防早泄与步幅:/);
  assert.match(plotOut, /有感阻力不卡关:/);
  assert.match(plotOut, /自由生长:/);
  assert.match(plotOut, /演化与完结:[\s\S]*不合并多条主线一战收尾/);
  assert.match(plotOut, /收益边界:/);
  assert.match(plotRescanOut, /已启动地区情报重扫|已预约地区情报重扫|正在刷新本区情报/);

  // update 严格 1 处加粗、含标准隐形节点变量更新协议、零纯剧情规则重复、能识别用户消息提及的锁定任务、精准命中 rescan 且补薄引子与词条
  assert.equal((updateOut.match(/\*\*[^*]+\*\*/g) || []).length, 1, 'update 模式应严格保留 1 处加粗红线');
  assert.match(updateOut, /<任务情报板变量更新协议>/);
  assert.match(updateOut, /<任务情报板当前状态>/);
  assert.match(updateOut, /当前区余波键：未建立/);
  assert.match(updateOut, /任务情报板变量更新规则（路径为 `事件\.任务情报板`）:/);
  assert.doesNotMatch(updateOut, /^variables_update_rules:/m);
  assert.doesNotMatch(updateOut, /波折节拍:|防早泄与步幅:|有感阻力不卡关:|自由生长:|演化与完结:|层级与串联:|层级护栏:/);
  assert.match(updateOut, /潮汐后续/);
  assert.match(updateOut, /启动地区情报重扫：先为当前区域写入 3 条差异化色阶的初始常驻词条.*并记录区域访问日；随后仅保留已接取与 `★已锁定` 项，按当前区域重新生成 2~3 条本地主线薄引子 \+ 2~3 条支线任务/);
  assert.match(updateOut, /为当前区域写入 3 条差异化色阶的初始常驻词条/);
  assert.match(updateOut, /"op": "remove", "path": "\/事件\/任务情报板\/待重扫"/);
  assert.match(updateOut, /薄引子架构[\s\S]*省略 `预期收益` 字段/);

  // maintain 模式下正文未直呼锁定任务标题时，update 轮仍保留 ★已锁定 项与兑现Patch，且不重复输出词条正文
  const maintainLockedStat = {
    世界: { 地点: '铁炉堡-北区', 时间: '复兴纪元488年-5月-26日' },
    任务列表: {},
    事件: {
      任务情报板: {
        区域键: '铁炉堡',
        区域: '铁炉堡',
        更新日: '复兴纪元488年-5月-26日',
        意向: ['q_locked'],
        余波: { 铁炉堡: ['[绿]【矿炉稳产】高炉运转稳定，武器工坊供应充足。'] },
        列表: [
          { id: 'q_locked', 类别: '支线任务', 等级: 'D', 标题: '潮汐后续', 方式: '调查', 摘要: '港务官密报异常', 预期收益: ['金币 ×60'] },
          { id: 'q2', 类别: '本地主线', 等级: 'C', 标题: '北区巡防', 方式: '委托', 摘要: '核查夜巡班次' },
          { id: 'q3', 类别: '支线任务', 等级: 'D', 标题: '修理风箱', 方式: '委托', 摘要: '铁匠铺需要修风箱' },
          { id: 'q4', 类别: '支线任务', 等级: 'D', 标题: '核对矿单', 方式: '委托', 摘要: '清点今日运矿清单' },
          { id: 'q5', 类别: '支线任务', 等级: 'D', 标题: '清理炉灰', 方式: '委托', 摘要: '清理炉膛积灰' },
        ],
      },
    },
  };
  const maintainLockedUpdateOut = renderEjs(maintainLockedStat, {
    chat: [{ is_user: true, is_system: false, mes: '我去港务官办公室直接看一眼情况。' }],
    lastUserMessageId: 0,
    source: updateSrc,
  });
  assert.match(maintainLockedUpdateOut, /潮汐后续/);
  assert.match(maintainLockedUpdateOut, /兑现Patch/);
  assert.match(maintainLockedUpdateOut, /当前区余波键：已存在（铁炉堡）/);
  assert.match(maintainLockedUpdateOut, /本区词条（键: `铁炉堡`，已存在）:/);
  assert.doesNotMatch(maintainLockedUpdateOut, /高炉运转稳定，武器工坊供应充足/);

  // init 模式下将首批余波并入整板 insert 示例，不重复要求独立 insert 余波，并保留生成完结约束
  const initUpdateOut = renderEjs({ 世界: { 地点: '雾晶港', 时间: '复兴纪元488年-5月-26日' }, 事件: {} }, { source: updateSrc });
  assert.match(initUpdateOut, /"余波": \{ "雾晶港": /);
  assert.match(initUpdateOut, /不再单独 `insert \/事件\/任务情报板\/余波`/);
  assert.match(initUpdateOut, /常规 `列表` 不新建 `剧情任务`/);

  // 续写（continue/append/appendFinal）及非结果楼（User尾/连续AI尾）下的 swipe 均不得触发重扫
  const extraChat11Ai = extraChat12.slice(0, 11);
  extraChat11Ai[10] = { is_user: false, is_system: false, mes: 'AI在nc+1直接落地' };
  for (const genType of ['continue', 'swipe', 'append', 'appendFinal']) {
    const gatedPlotOut = renderEjs(extraRescanStat, {
      chat: mainTurnChat11,
      lastUserMessageId: 10,
      generateType: genType,
      source: plotSrc,
    });
    const gatedUpdateOut = renderEjs(extraRescanStat, {
      chat: mainTurnChat11,
      lastUserMessageId: 10,
      generateType: genType,
      source: updateSrc,
    });
    const gatedWithinWindow = renderEjs(extraRescanStat, {
      chat: extraChat11Ai,
      lastUserMessageId: 9,
      generateType: genType,
      source: updateSrc,
    });
    assert.doesNotMatch(gatedPlotOut, /已预约地区情报重扫/, `${genType} 不应误触发 plot 重扫提示`);
    assert.doesNotMatch(gatedUpdateOut, /启动地区情报重扫/, `${genType} 不应放宽 update 重扫窗口`);
    assert.doesNotMatch(gatedWithinWindow, /启动地区情报重扫/, `${genType} 在 <= nc+1 内同样不应触发重扫`);
  }
  // nc+1 末尾为 AI 回复或 nc+2 时，plot 与 update 均不再触发重扫（单主模型窗口，不再放宽到额外模型）
  assert.doesNotMatch(
    renderEjs(extraRescanStat, { chat: extraChat11Ai, lastUserMessageId: 9, Mvu: { isDuringExtraAnalysis: () => true }, source: updateSrc }),
    /启动地区情报重扫/,
  );
  assert.doesNotMatch(
    renderEjs(extraRescanStat, { chat: extraChat12, lastUserMessageId: 10, Mvu: { isDuringExtraAnalysis: () => true }, source: updateSrc }),
    /启动地区情报重扫/,
  );

  // plot 通用规则兼容原版 <task_info> 单据
  assert.match(plotOut, /正文不打印任务情报板清单/);

  // 仅有 楼层 字段（无 消息数）的旧待重扫也应在 swipe/continue 时被屏蔽
  const floorOnlyRescanStat = {
    世界: { 地点: '卡拉什利亚斯-巡天王庭', 时间: '复兴纪元488年-5月-26日' },
    任务列表: {},
    事件: { 任务情报板: { 区域键: '铁炉堡', 区域: '铁炉堡', 待重扫: { 楼层: '9' }, 列表: [] } },
  };
  assert.doesNotMatch(
    renderEjs(floorOnlyRescanStat, { chat: mainTurnChat11, lastUserMessageId: 10, generateType: 'swipe', source: updateSrc }),
    /启动地区情报重扫/,
  );

  // 下一轮玩家再发消息（消息数=13，末尾 is_user: true）时 rescan 正常过期，不重复触发
  const extraChat13 = [...extraChat12, { is_user: true, is_system: false, mes: '下一轮' }];
  const updateNextOut = renderEjs(extraRescanStat, { chat: extraChat13, lastUserMessageId: 12, source: updateSrc });
  assert.doesNotMatch(updateNextOut, /启动地区情报重扫/);

  // #021 重 R 双闸门回归：重扫结果楼（+2 AI 尾与 +1 User 尾预约）下 swipe 与未 pop regenerate 精准放行，同时严防预约当楼/连续AI/跨轮复活
  const rerollChat12 = extraChat12.map((m, idx) => ({
    ...m,
    is_user: idx % 2 === 0,
    is_system: false,
    ...(idx === 11 ? { swipes: ['v1', 'v2'] } : {}),
  }));
  const rerollRescanStat = {
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-5月-26日' },
    任务列表: {},
    事件: {
      任务情报板: {
        区域键: '雾晶港',
        区域: '雾晶港',
        更新日: '复兴纪元488年-5月-26日',
        待重扫: { 楼层: '9', 消息数: '10', 进度: '10', 花费FP: 100 },
        关注方向: { 文本: '寻找海底沉船', 模式: 'once', 消息数: '10', 进度: '10' },
        列表: [{ id: 'q_old', 类别: '支线任务', 等级: 'D', 标题: '旧港口送货', 方式: '委托' }],
      },
    },
  };
  for (const genType of ['swipe', 'regenerate']) {
    const retryDelta2 = renderEjs(rerollRescanStat, {
      chat: rerollChat12,
      lastUserMessageId: 10,
      generateType: genType,
      source: updateSrc,
    });
    assert.match(retryDelta2, /启动地区情报重扫/, `delta=2 的 ${genType} 应精准放行重扫结果楼`);
    assert.match(retryDelta2, /关注方向（寻找海底沉船）:/, `delta=2 的 ${genType} 下伴随重扫的 once 关注方向应保活`);
    const retryDelta2Plot = renderEjs(rerollRescanStat, {
      chat: rerollChat12,
      lastUserMessageId: 10,
      generateType: genType,
      source: plotSrc,
    });
    assert.match(retryDelta2Plot, /已启动地区情报重扫/, `plot 侧 delta=2 的 ${genType} 应同步放行重扫`);
    assert.match(retryDelta2Plot, /关注方向「寻找海底沉船」/, `plot 侧 delta=2 的 ${genType} 应同步呼应 once 关注方向`);
  }
  assert.doesNotMatch(
    renderEjs(rerollRescanStat, { chat: rerollChat12, lastUserMessageId: 10, generateType: 'continue', source: updateSrc }),
    /启动地区情报重扫/,
    '重扫结果楼下 continue 续写不得触发重扫',
  );
  // 已 pop 尾楼 regenerate（User 尾，delta=1）走 rescanFresh 正常命中
  const popRegenChat11 = rerollChat12.slice(0, 11);
  const popRegenOut = renderEjs(rerollRescanStat, {
    chat: popRegenChat11,
    lastUserMessageId: 10,
    generateType: 'regenerate',
    source: updateSrc,
  });
  assert.match(popRegenOut, /启动地区情报重扫/, '已 pop 尾楼 regenerate（User 尾）应走 rescanFresh 命中重扫');
  // User 尾预约（atProg=11）→ AI 落楼（12，delta=1）下 swipe / 未 pop regenerate 放行
  const userTailRescanStat = {
    ...rerollRescanStat,
    事件: {
      任务情报板: {
        ...rerollRescanStat.事件.任务情报板,
        待重扫: { 楼层: '10', 消息数: '11', 进度: '11', 花费FP: 100 },
      },
    },
  };
  for (const genType of ['swipe', 'regenerate']) {
    const retryDelta1 = renderEjs(userTailRescanStat, {
      chat: rerollChat12,
      lastUserMessageId: 10,
      generateType: genType,
      source: updateSrc,
    });
    assert.match(retryDelta1, /启动地区情报重扫/, `User 尾预约 delta=1 的 ${genType} 应放行重扫结果楼`);
  }
  // 仅含楼层的老存档经 lastAiIdx 精准命中（lastAiIdx=11, atFloor=9 -> delta=2）
  const legacyFloorRetryStat = {
    ...rerollRescanStat,
    事件: {
      任务情报板: {
        ...rerollRescanStat.事件.任务情报板,
        待重扫: { 楼层: '9' },
      },
    },
  };
  assert.match(
    renderEjs(legacyFloorRetryStat, { chat: rerollChat12, lastUserMessageId: 10, generateType: 'swipe', source: updateSrc }),
    /启动地区情报重扫/,
    '仅含楼层的老存档在重扫结果楼 swipe 时应命中',
  );
  // 预约当楼（delta=0）swipe、连续 AI 落楼（d=1 但前条非 User）swipe/regenerate 与紧边界 delta=3 均严格拦截
  const sameFloorChat10 = rerollChat12.slice(0, 10);
  assert.doesNotMatch(
    renderEjs(rerollRescanStat, { chat: sameFloorChat10, lastUserMessageId: 8, generateType: 'swipe', source: updateSrc }),
    /启动地区情报重扫/,
    '预约当楼 delta=0 的 swipe 不得提前消费重扫',
  );
  const consecAiChat11 = [...sameFloorChat10, { is_user: false, is_system: false, mes: '续写AI' }];
  for (const genType of ['swipe', 'regenerate']) {
    assert.doesNotMatch(
      renderEjs(rerollRescanStat, { chat: consecAiChat11, lastUserMessageId: 8, generateType: genType, source: updateSrc }),
      /启动地区情报重扫/,
      `连续 AI 落楼下 ${genType} 必须被 prevVisIsUser 拦截`,
    );
  }
  const delta3RescanStat = {
    ...rerollRescanStat,
    事件: {
      任务情报板: {
        ...rerollRescanStat.事件.任务情报板,
        待重扫: { 楼层: '8', 消息数: '9', 进度: '9', 花费FP: 100 },
      },
    },
  };
  assert.doesNotMatch(
    renderEjs(delta3RescanStat, { chat: rerollChat12, lastUserMessageId: 10, generateType: 'swipe', source: updateSrc }),
    /启动地区情报重扫/,
    '紧边界 delta=3 的 swipe 绝不得复活重扫',
  );
  // 记忆压缩成对隐藏旧楼并插入 is_system 摘要楼后，进度刻度不变，重扫结果楼 swipe 仍精准放行
  const compressedChat = [
    { is_user: true, is_system: true, mes: '隐藏u1' },
    { is_user: false, is_system: true, mes: '隐藏a1' },
    { is_user: false, is_system: true, mes: '[记忆摘要卡片]' },
    ...rerollChat12.slice(2),
  ];
  assert.match(
    renderEjs(rerollRescanStat, { chat: compressedChat, lastUserMessageId: 11, generateType: 'swipe', source: updateSrc }),
    /启动地区情报重扫/,
    '记忆压缩隐藏旧楼并插 is_system 摘要卡后，重扫结果楼 swipe 应精准放行',
  );
  // swipe 下到期引信（_dueLead）仍受 _isSkipRescanGen 拦截，不受重 R 重扫放行波及
  const swipeDueLeadStat = {
    世界: { 地点: '雾晶港', 时间: '复兴纪元488年-5月-26日' },
    任务列表: {},
    事件: {
      任务情报板: {
        区域键: '雾晶港',
        区域: '雾晶港',
        更新日: '复兴纪元488年-5月-26日',
        导演状态: {
          余震冷却: 0,
          待引爆: [{ 标题: '旧港密信', 区域: '雾晶港', 类型: '因果后续', 引信: '封蜡暗纹遇海雾显现异光', 触发后消息数: '1' }],
        },
        列表: [
          { id: 'q1', 类别: '本地主线', 等级: 'B', 标题: '港口巡防', 方式: '委托' },
          { id: 'q2', 类别: '支线任务', 等级: 'C', 标题: '清点货箱', 方式: '委托' },
          { id: 'q3', 类别: '支线任务', 等级: 'C', 标题: '护送商车', 方式: '委托' },
        ],
      },
    },
  };
  assert.doesNotMatch(
    renderEjs(swipeDueLeadStat, { chat: rerollChat12, lastUserMessageId: 10, generateType: 'swipe', source: updateSrc }),
    /因果引爆/,
    'swipe 下到期引信仍须受 _isSkipRescanGen 拦截',
  );
  const nextTurnChat14 = [...rerollChat12, { is_user: true, is_system: false, mes: '下轮' }, { is_user: false, is_system: false, mes: '下轮回复' }];
  assert.doesNotMatch(
    renderEjs(rerollRescanStat, { chat: nextTurnChat14, lastUserMessageId: 12, generateType: 'swipe', source: updateSrc }),
    /启动地区情报重扫/,
    '下一轮 delta>=3 的 swipe 绝不得复活重扫',
  );
  assert.doesNotMatch(
    renderEjs(rerollRescanStat, { chat: nextTurnChat14, lastUserMessageId: 12, generateType: 'swipe', source: updateSrc }),
    /关注方向（寻找海底沉船）:/,
    '下一轮 delta>=3 的 once 关注方向应正常过期',
  );
  // 无重扫 relocate 场景下独立 once 关注方向右滑/重生成保活（带旧城未接任务确保真实命中 relocate 而非 init）
  const relocateOnceFocusStat = {
    世界: { 地点: '风语港', 时间: '复兴纪元488年-5月-26日' },
    任务列表: {},
    事件: {
      任务情报板: {
        区域键: '铁炉堡',
        区域: '铁炉堡',
        更新日: '复兴纪元488年-5月-25日',
        关注方向: { 文本: '寻找失落星盘', 模式: 'once', 消息数: '10', 进度: '10' },
        列表: [{ id: 'q_old_iron', 类别: '支线任务', 等级: 'D', 标题: '旧城修炉', 方式: '委托' }],
      },
    },
  };
  const relocateSwipeOut = renderEjs(relocateOnceFocusStat, { chat: rerollChat12, lastUserMessageId: 10, generateType: 'swipe', source: updateSrc });
  assert.match(relocateSwipeOut, /已跨区域迁入「风语港」/, 'relocateOnceFocusStat 夹具必须真实命中 relocate 分支');
  assert.match(relocateSwipeOut, /关注方向（寻找失落星盘）:/, '无重扫 relocate 场景下 once 关注方向在结果楼 swipe 时应保活');

  // 语体红线回归：plot / update / all 输出均不得出现已清理的冗余防备或文言残余
  const allOut = renderEjs(extraRescanStat, { chat: mainTurnChat11, lastUserMessageId: 10 });
  assert.doesNotMatch(
    `${plotOut}\n${updateOut}\n${allOut}`,
    /属于必执行的|另行额外|严禁|务必|切勿|大部中坚|不泄真相|不另行重复|无可用线索时|一并移出|须写出|须给出|不泄伏击|硬拆|吃亏|底牌|有据可备|路况风声/,
  );

  // effectiveChatCount & EJS system 隐藏消息排除 + rescan 保留同区 地点/引导/更新日 及 预期收益 去前缀说明
  const chatWithHiddenSys = [
    ...mainTurnChat11,
    { is_user: false, is_system: true, mes: '系统摘要提示' },
  ];
  assert.equal(effectiveChatCount(chatWithHiddenSys), 11);
  const rescanAfterSysOut = renderEjs(extraRescanStat, {
    chat: chatWithHiddenSys,
    generateType: 'normal',
    source: updateSrc,
  });
  assert.match(rescanAfterSysOut, /启动地区情报重扫/, '结尾 is_system 隐藏楼层不得破坏消息计数窗口');
  const rescanAiRecoveredChat = Array.from({ length: 11 }, (_, idx) => ({
    is_user: idx !== 10 && idx % 2 === 0,
    is_system: false,
    mes: '对话',
  }));
  const allowRetryRescan = requestQuestRescan(
    {
      命运点数: 200,
      世界: { 地点: '铁炉堡-东区' },
      事件: { 任务情报板: { 区域键: '铁炉堡', 区域: '铁炉堡', 待重扫: { 楼层: '9', 消息数: '10' }, 列表: [] } },
    },
    10,
    11,
    { chat: rescanAiRecoveredChat },
  );
  assert.ok(!allowRetryRescan.error, '上一轮 nc+1 AI 落楼结束后，应允许再次预约重扫');
  const rescanPreserveFieldStat = {
    世界: { 地点: '铁炉堡-东区', 时间: '复兴纪元488年-5月-26日' },
    任务列表: { '铁炉旧案': { 状态: '进行中', 进展: '[5月-25日] 已接触线人' } },
    事件: {
      任务情报板: {
        区域键: '铁炉堡',
        区域: '铁炉堡',
        待重扫: { 楼层: '9', 消息数: '10' },
        已兑现: { q_keep: [1] },
        列表: [
          {
            id: 'q_keep',
            类别: '本地主线',
            等级: 'C',
            标题: '铁炉旧案',
            方式: '调查',
            引导: '下城区酒馆接头人',
            地点: '铁炉堡',
            摘要: '旧案档案出现缺页',
            更新日: '复兴纪元488年-5月-20日',
            预期收益: ['稀有护腕 ×1', '金币 ×200'],
          },
        ],
      },
    },
  };
  const rescanPreserveOut = renderEjs(rescanPreserveFieldStat, {
    chat: mainTurnChat11,
    lastUserMessageId: 10,
    source: updateSrc,
  });
  assert.match(rescanPreserveOut, /铁炉堡，更新日 复兴纪元488年-5月-20日/, '整表 replace 时应保留同区域 地点 与非剧情保留项 更新日');
  assert.match(rescanPreserveOut, /引导：下城区酒馆接头人/, '整表 replace 时应保留已接取任务的原始 引导');
  assert.match(rescanPreserveOut, /写回 `预期收益` 时去掉 `\[n□\]`\/`\[n✓\]`\/`\[n✕\]` 前缀/);

  // host 边界回归：空聊天（getLastMessageId=-1）不调用 0--1；readActiveWorldbookInfo 读取人设世界书且排除命定原版规则条目
  const prevGetChat = globalThis.getChatMessages;
  const prevGetLast = globalThis.getLastMessageId;
  const prevGetCharBooks = globalThis.getCharWorldbookNames;
  const prevGetGlobalBooks = globalThis.getGlobalWorldbookNames;
  const prevGetPersona = globalThis.getPersona;
  const prevGetWorldbook = globalThis.getWorldbook;
  try {
    globalThis.getLastMessageId = () => -1;
    globalThis.getChatMessages = () => {
      throw new Error('空聊天不得请求 getChatMessages');
    };
    assert.deepEqual(readMessages(10), []);

    globalThis.getCharWorldbookNames = () => ({ primary: '命定之诗v4.3.4', additional: [] });
    globalThis.getGlobalWorldbookNames = () => [];
    globalThis.getPersona = () => ({ lorebook: '人设绑定任务书' });
    globalThis.getWorldbook = async (name) => {
      if (name === '命定之诗v4.3.4') {
        return [{ name: '[本体][变量][mvu_update]变量更新规则', enabled: true, content: 'variables_update_rules: ...' }];
      }
      if (name === '人设绑定任务书') {
        return [
          { name: '[mvu_plot]任务助手-剧情引导v1.4.8', enabled: true, content: '// @role plot\n<任务情报板>...</任务情报板>' },
          { name: '[mvu_plot]任务助手-变量更新v1.4.8', enabled: true, content: '// @role update\n<任务情报板变量更新协议>' },
        ];
      }
      return [];
    };
    const personaWbInfo = await readActiveWorldbookInfo();
    assert.equal(personaWbInfo.found, true);
    assert.equal(personaWbInfo.dualMode, true);
    assert.equal(personaWbInfo.legacyMvuUpdate, undefined);
    assert.equal(personaWbInfo.version, 'v1.4.8');
    assert.equal(personaWbInfo.duplicateConflict, undefined);
    assert.equal(personaWbInfo.bookName, '人设绑定任务书');
  } finally {
    if (prevGetChat === undefined) delete globalThis.getChatMessages;
    else globalThis.getChatMessages = prevGetChat;
    if (prevGetLast === undefined) delete globalThis.getLastMessageId;
    else globalThis.getLastMessageId = prevGetLast;
    if (prevGetCharBooks === undefined) delete globalThis.getCharWorldbookNames;
    else globalThis.getCharWorldbookNames = prevGetCharBooks;
    if (prevGetGlobalBooks === undefined) delete globalThis.getGlobalWorldbookNames;
    else globalThis.getGlobalWorldbookNames = prevGetGlobalBooks;
    if (prevGetPersona === undefined) delete globalThis.getPersona;
    else globalThis.getPersona = prevGetPersona;
    if (prevGetWorldbook === undefined) delete globalThis.getWorldbook;
    else globalThis.getWorldbook = prevGetWorldbook;
  }

  const mem = new Map();
  const read = (k) => mem.get(k) || '';
  const write = (k, v) => mem.set(k, v);
  assert.equal(readScriptRef(read), '');
  assert.equal(writeScriptRef(write, '@v1.4.2'), 'v1.4.2');
  assert.equal(mem.get(SCRIPT_REF_KEY), 'v1.4.2');
  assert.equal(readScriptRef(read), 'v1.4.2');
  assert.equal(writeScriptRef(write, ''), '');
  assert.equal(readScriptRef(read), '');

  // 优先实时查询 GitHub Tags API 并按语义化版本号取最高 Tag
  const latestFromGh = await fetchLatestScriptTag(async (url) => {
    if (url.includes('api.github.com')) {
      return {
        ok: true,
        json: async () => ([{ name: 'v1.4.0' }, { name: 'v1.10.0' }, { name: 'v1.4.2' }]),
      };
    }
    return { ok: false };
  });
  assert.equal(latestFromGh, 'v1.10.0');

  // GitHub API 失败或返回空时自动回退 jsDelivr 版本接口
  const latestFromJsd = await fetchLatestScriptTag(async (url) => {
    if (url.includes('api.github.com')) return { ok: false, status: 403 };
    return {
      ok: true,
      json: async () => ({ versions: [{ version: 'v1.4.0' }, { version: 'v1.4.2' }] }),
    };
  });
  assert.equal(latestFromJsd, 'v1.4.2');

  const refs = await fetchAvailableScriptRefs(async (url) => {
    if (url.includes('api.github.com')) return { ok: true, json: async () => [] };
    return { ok: true, json: async () => ({ versions: [{ version: 'v1.4.0' }, { version: 'v1.4.2' }] }) };
  });
  assert.deepEqual(refs, ['main', 'v1.4.2', 'v1.4.0']);

  const offlineLatest = await fetchLatestScriptTag(async () => {
    throw new Error('offline');
  });
  assert.equal(offlineLatest, '');

  const fallbackRefs = await fetchAvailableScriptRefs(async () => {
    throw new Error('offline');
  });
  assert.deepEqual(fallbackRefs, ['main', 'v1.4.0']);
});

test('版本兼容映射与适配当前世界书最新前端推算：v2.0.3 / v2.0.4 / v2.1.0 规则验证', async () => {
  // 1) 版本 -> 世界书基准映射规则
  assert.equal(resolveWorldbookVersionForScript('v2.0.0'), 'v2.0.0');
  assert.equal(resolveWorldbookVersionForScript('v2.0.2'), 'v2.0.0');
  assert.equal(resolveWorldbookVersionForScript('v2.0.3'), 'v2.0.3');
  assert.equal(resolveWorldbookVersionForScript('v2.0.4'), 'v2.0.3');
  assert.equal(resolveWorldbookVersionForScript('v2.1.0'), 'v2.1.0');
  assert.equal(resolveWorldbookVersionForScript('v2.1.3'), 'v2.1.0');
  assert.equal(resolveWorldbookVersionForScript('v3.0.2'), 'v3.0.0');
  assert.equal(resolveWorldbookVersionForScript('v1.4.12'), 'v1.4.12');
  assert.equal(resolveWorldbookVersionForScript('main'), '');

  // 热切换旧兼容版未显式传 worldbookVersion 时，也能按版本号推导对应世界书基准
  const wb203 = { supported: true, found: true, enabled: true, version: 'v2.0.3' };
  const compat204 = checkWorldbookCompatibility(wb203, { loadedRef: 'v2.0.4', scriptVersion: 'v2.1.0' });
  assert.equal(compat204.status, 'matched');
  assert.equal(compat204.mismatch, false);
  assert.match(compat204.message, /沿用 v2\.0\.3/);

  // 2) 拉取正式语义版本列表（排除非正式/分支标签、降序去重）
  const remoteTags = await fetchRemoteScriptTags(async (url) => {
    if (url.includes('api.github.com')) {
      return {
        ok: true,
        json: async () => ([
          { name: 'main' },
          { name: 'v2.0.3' },
          { name: 'v2.1.1' },
          { name: 'v2.0.4' },
          { name: 'v2.1.0' },
          { name: 'v2.0.0' },
        ]),
      };
    }
    return { ok: false };
  });
  assert.deepEqual(remoteTags, ['v2.1.1', 'v2.1.0', 'v2.0.4', 'v2.0.3', 'v2.0.0']);

  // 3) 场景 A：远端已发布 2.1.0/2.1.1，玩家仍使用 2.0.3 世界书 + 2.0.3 前端
  const sumA = summarizeWorldbookReleaseCompatibility(remoteTags, wb203, { loadedRef: 'v2.0.3', scriptVersion: 'v2.0.3' });
  assert.equal(sumA.latestWorldbookVersion, 'v2.1.0');
  assert.equal(sumA.latestScriptVersion, 'v2.1.1');
  assert.equal(sumA.compatibleScriptVersion, 'v2.0.4');
  assert.equal(sumA.hasWorldbookUpdate, true);
  assert.equal(sumA.hasCompatibleScriptUpdate, true);
  assert.equal(sumA.hasAnyScriptUpdate, true);

  // 4) 场景 B：玩家仍用 2.0.3 世界书，已升到适配最新前端 2.0.4
  const sumB = summarizeWorldbookReleaseCompatibility(remoteTags, wb203, { loadedRef: 'v2.0.4', scriptVersion: 'v2.0.4' });
  assert.equal(sumB.compatibleScriptVersion, 'v2.0.4');
  assert.equal(sumB.hasWorldbookUpdate, true);
  assert.equal(sumB.hasCompatibleScriptUpdate, false);

  // 5) 场景 C：玩家已升级世界书到 2.1.0，脚本停留在 2.1.0，提醒可升至 2.1.1
  const sumC = summarizeWorldbookReleaseCompatibility(
    remoteTags,
    { supported: true, found: true, enabled: true, version: 'v2.1.0' },
    { loadedRef: 'v2.1.0', scriptVersion: 'v2.1.0' },
  );
  assert.equal(sumC.latestWorldbookVersion, 'v2.1.0');
  assert.equal(sumC.compatibleScriptVersion, 'v2.1.1');
  assert.equal(sumC.hasWorldbookUpdate, false);
  assert.equal(sumC.hasCompatibleScriptUpdate, true);

  // 6) 场景 D：纯前端发版阶段（远端最高仅到 2.0.4，世界书仍以 2.0.3 为最新）
  const sumD = summarizeWorldbookReleaseCompatibility(
    ['v2.0.4', 'v2.0.3', 'v2.0.2', 'v2.0.0'],
    wb203,
    { loadedRef: 'v2.0.3', scriptVersion: 'v2.0.3' },
  );
  assert.equal(sumD.latestWorldbookVersion, 'v2.0.3');
  assert.equal(sumD.compatibleScriptVersion, 'v2.0.4');
  assert.equal(sumD.hasWorldbookUpdate, false);
  assert.equal(sumD.hasCompatibleScriptUpdate, true);

  // 7) 场景 E：仅 1.4.x 老世界书不误跨到 2.x 前端
  const sumE = summarizeWorldbookReleaseCompatibility(
    ['v2.1.0', 'v2.0.4', 'v1.4.12'],
    { supported: true, found: true, enabled: true, version: 'v1.4.12' },
    { loadedRef: 'v1.4.12', scriptVersion: 'v1.4.12' },
  );
  assert.equal(sumE.compatibleScriptVersion, 'v1.4.12');
  assert.equal(sumE.hasWorldbookUpdate, true);
  assert.equal(sumE.hasCompatibleScriptUpdate, false);
});

test('内置 fetchScriptByRef：四节点回退、内容校验与记住可用节点', async () => {
  const mem = new Map([[CDN_ORIGIN_KEY, 'https://gcore.jsdelivr.net']]);
  const urls = [];
  const res = await fetchScriptByRef('@v1.4.0', {
    readStorage: (k) => mem.get(k) || '',
    writeStorage: (k, v) => mem.set(k, v),
    fetchFn: async (url) => {
      urls.push(url);
      if (url.startsWith('https://gcore.jsdelivr.net')) {
        return { ok: false, status: 502, text: async () => '' };
      }
      return {
        ok: true,
        status: 200,
        text: async () => 'window.QuestHelperApp = {};',
      };
    },
  });
  assert.equal(res.ref, 'v1.4.0');
  assert.equal(res.origin, 'https://fastly.jsdelivr.net');
  assert.equal(mem.get(CDN_ORIGIN_KEY), 'https://fastly.jsdelivr.net');
  assert.deepEqual(urls, [
    'https://gcore.jsdelivr.net/gh/yue-234/quest-assistant@v1.4.0/dist/quest-assistant.js',
    'https://fastly.jsdelivr.net/gh/yue-234/quest-assistant@v1.4.0/dist/quest-assistant.js',
  ]);

  // 历史记忆为易卡旧缓存的 testingcf 时必须自动跳过，优先走 fastly
  const cfMem = new Map([[CDN_ORIGIN_KEY, 'https://testingcf.jsdelivr.net']]);
  const cfUrls = [];
  const cfRes = await fetchScriptByRef('main', {
    readStorage: (k) => cfMem.get(k) || '',
    writeStorage: (k, v) => cfMem.set(k, v),
    fetchFn: async (url) => {
      cfUrls.push(url);
      return { ok: true, status: 200, text: async () => 'window.QuestHelperApp = {};' };
    },
  });
  assert.equal(cfRes.origin, 'https://fastly.jsdelivr.net');
  assert.equal(cfUrls.length, 1);
  assert.match(
    cfUrls[0],
    /^https:\/\/fastly\.jsdelivr\.net\/gh\/yue-234\/quest-assistant@main\/dist\/quest-assistant\.js\?t=\d+$/,
    '可变分支 main 必须绕开 testingcf 并附带 ?t= 穿透边缘缓存',
  );

  // 远程加载器与 scriptRef.js 的 CDN_ORIGINS 优先级数组必须完全一致
  const loaderOriginsMatch = buildRemoteLoaderCode('main').match(/const CDN_ORIGINS = (\[[\s\S]*?\]);/);
  assert.ok(loaderOriginsMatch, '远程加载器必须声明 CDN_ORIGINS');
  const loaderOrigins = JSON.parse(loaderOriginsMatch[1]);
  assert.deepEqual(loaderOrigins, CDN_ORIGINS, 'build.mjs 与 src/scriptRef.js 的 CDN_ORIGINS 顺序必须完全一致');
});

test('jsDelivr 远程自动更新脚本：默认 main 追新、多节点回退、热切固定老版本与失效回退', async () => {
  const loaderCode = buildRemoteLoaderCode('main');
  assert.doesNotThrow(() => new Function(loaderCode), '远程加载器必须语法合法');
  assert.match(loaderCode, /DEFAULT_REF = "main"/);
  assert.match(loaderCode, /testingcf\.jsdelivr\.net/);
  assert.match(loaderCode, /cdn\.jsdelivr\.net/);
  assert.match(loaderCode, /fastly\.jsdelivr\.net/);
  assert.match(loaderCode, /gcore\.jsdelivr\.net/);
  assert.match(loaderCode, /dist\/quest-assistant\.js/);

  // 场景 1：默认拉取 main，前两节点异常/返回伪装页面，自动回退第三节点并支持 switchRef 固定老版本
  const storage = new Map();
  const requestedUrls = [];
  const errors = [];
  let stopCalls = 0;
  let openCalls = 0;
  let loadedTags = [];
  const ctx1 = {
    console: { error: () => {} },
    setTimeout,
    clearTimeout,
    AbortController,
    window: {
      localStorage: {
        getItem: (k) => storage.get(k) ?? null,
        setItem: (k, v) => storage.set(k, String(v)),
      },
    },
    toastr: { error: (m) => errors.push(m) },
    fetch: async (url) => {
      requestedUrls.push(url);
      if (url.includes('@main/') && url.startsWith('https://fastly.jsdelivr.net')) {
        return { ok: false, status: 503, text: async () => '' };
      }
      if (url.includes('@main/') && url.startsWith('https://cdn.jsdelivr.net')) {
        return { ok: true, status: 200, text: async () => '<html>blocked</html>' };
      }
      if (url.includes('@missing-tag/') || url.includes('/missing-tag/')) {
        return { ok: false, status: 404, text: async () => '' };
      }
      const tagMatch = url.match(/@([^/]+)\//);
      const tag = tagMatch ? tagMatch[1] : '';
      return {
        ok: true,
        status: 200,
        text: async () =>
          `window.QuestHelperApp = { stop: () => __onStop(), open: () => __onOpen() }; __onLoad(${JSON.stringify(tag)});`,
      };
    },
    __onStop: () => { stopCalls += 1; },
    __onOpen: () => { openCalls += 1; },
    __onLoad: (tag) => { loadedTags.push(tag); },
  };
  ctx1.globalThis = ctx1;
  ctx1.window.parent = ctx1.window;
  vm.runInNewContext(loaderCode, ctx1);
  await new Promise((r) => setTimeout(r, 30));

  assert.deepEqual(loadedTags, ['main']);
  assert.equal(errors.length, 0);
  assert.equal(requestedUrls.length, 3);
  assert.match(requestedUrls[0], /^https:\/\/fastly\.jsdelivr\.net\/gh\/yue-234\/quest-assistant@main\/dist\/quest-assistant\.js\?t=\d+$/);
  assert.match(requestedUrls[1], /^https:\/\/cdn\.jsdelivr\.net\/gh\/yue-234\/quest-assistant@main\/dist\/quest-assistant\.js\?t=\d+$/);
  assert.match(requestedUrls[2], /^https:\/\/testingcf\.jsdelivr\.net\/gh\/yue-234\/quest-assistant@main\/dist\/quest-assistant\.js\?t=\d+$/, '拉取可变分支 main 必须跳过 gcore 脏缓存节点');
  assert.equal(storage.get('quest_helper_cdn_origin_v1'), 'https://testingcf.jsdelivr.net');
  assert.equal(ctx1.window.__QuestHelperRemoteLoader.loadedRef, 'main');

  // 热切换并固定至老版本 v1.4.0（应先拉取校验，停止旧实例并重新执行和打开）
  const switched = await ctx1.window.__QuestHelperRemoteLoader.switchRef('v1.4.0', { reopen: true });
  assert.equal(switched.ref, 'v1.4.0');
  assert.equal(stopCalls, 1);
  assert.equal(openCalls, 1);
  assert.deepEqual(loadedTags, ['main', 'v1.4.0']);
  assert.equal(storage.get(SCRIPT_REF_KEY), 'v1.4.0');

  // 切换到一个不存在的 tag 应抛错且保留原有固定版本 v1.4.0
  await assert.rejects(() => ctx1.window.__QuestHelperRemoteLoader.switchRef('missing-tag'));
  assert.equal(storage.get(SCRIPT_REF_KEY), 'v1.4.0');
  assert.equal(ctx1.window.__QuestHelperRemoteLoader.loadedRef, 'v1.4.0');

  // 切换到 eval 顶层抛错的脚本版本时，应回滚配置、重新加载并恢复弹窗、提示错误
  const origFetch = ctx1.fetch;
  ctx1.fetch = async (url) => {
    if (url.includes('@broken-eval/')) {
      return {
        ok: true,
        status: 200,
        text: async () => '/* QuestHelperApp */ throw new Error("boom in new build");',
      };
    }
    return origFetch(url);
  };
  await assert.rejects(
    () => ctx1.window.__QuestHelperRemoteLoader.switchRef('broken-eval', { reopen: true }),
    /boom in new build/,
  );
  assert.equal(storage.get(SCRIPT_REF_KEY), 'v1.4.0');
  assert.equal(ctx1.window.__QuestHelperRemoteLoader.loadedRef, 'v1.4.0');
  assert.deepEqual(loadedTags, ['main', 'v1.4.0', 'v1.4.0']);
  assert.equal(openCalls, 2);
  assert.equal(errors.length, 1);
  assert.match(errors[0], /回退 v1\.4\.0/);

  // 切回 DEFAULT_REF（main）时应清空 SCRIPT_REF_KEY 为空串（默认同步最新）
  const backMain = await ctx1.window.__QuestHelperRemoteLoader.switchRef('main');
  assert.equal(backMain.ref, 'main');
  assert.equal(storage.get(SCRIPT_REF_KEY), '');

  // 场景 2：启动时保存的自定义版本失效（全节点 404），应自动清除并回退默认 main
  const fallbackStorage = new Map([[SCRIPT_REF_KEY, 'bad-tag']]);
  const fallbackErrors = [];
  const fallbackLoaded = [];
  const ctx2 = {
    console: { error: () => {} },
    setTimeout,
    clearTimeout,
    AbortController,
    window: {
      localStorage: {
        getItem: (k) => fallbackStorage.get(k) ?? null,
        setItem: (k, v) => fallbackStorage.set(k, String(v)),
      },
    },
    toastr: { error: (m) => fallbackErrors.push(m) },
    fetch: async (url) => {
      if (url.includes('@bad-tag/') || url.includes('/bad-tag/')) return { ok: false, status: 404, text: async () => '' };
      return {
        ok: true,
        status: 200,
        text: async () => 'window.QuestHelperApp = {}; __record("main");',
      };
    },
    __record: (v) => fallbackLoaded.push(v),
  };
  ctx2.globalThis = ctx2;
  ctx2.window.parent = ctx2.window;
  vm.runInNewContext(loaderCode, ctx2);
  await new Promise((r) => setTimeout(r, 30));

  assert.deepEqual(fallbackLoaded, ['main']);
  assert.equal(fallbackStorage.get(SCRIPT_REF_KEY), '');
  assert.equal(fallbackErrors.length, 1);
  assert.match(fallbackErrors[0], /main/);

  // 场景 2b：仅单节点异常返 404、其余节点超时（混合失败）时，必须保留用户固定版本不得误清
  const mixedStorage = new Map([[SCRIPT_REF_KEY, 'v3.0.0']]);
  const mixedErrors = [];
  const mixedLoaded = [];
  const ctx2b = {
    console: { error: () => {} },
    setTimeout,
    clearTimeout,
    AbortController,
    window: {
      localStorage: {
        getItem: (k) => mixedStorage.get(k) ?? null,
        setItem: (k, v) => mixedStorage.set(k, String(v)),
      },
    },
    toastr: { error: (m) => mixedErrors.push(m) },
    fetch: async (url) => {
      if (url.includes('@v3.0.0/') || url.includes('/v3.0.0/')) {
        if (url.startsWith('https://fastly.jsdelivr.net')) {
          return { ok: false, status: 404, text: async () => '' };
        }
        throw new Error('network timeout');
      }
      return {
        ok: true,
        status: 200,
        text: async () => 'window.QuestHelperApp = {}; __record("main");',
      };
    },
    __record: (v) => mixedLoaded.push(v),
  };
  ctx2b.globalThis = ctx2b;
  ctx2b.window.parent = ctx2b.window;
  vm.runInNewContext(loaderCode, ctx2b);
  await new Promise((r) => setTimeout(r, 30));
  assert.deepEqual(mixedLoaded, ['main']);
  assert.equal(mixedStorage.get(SCRIPT_REF_KEY), 'v3.0.0', '仅单节点 404 + 其他节点超时不得误清空用户固定版本');
  assert.equal(mixedErrors.length, 1);
  assert.match(mixedErrors[0], /已保留你的版本设置/);

  // 场景 3：所有节点彻底不可达时触发 toastr.error 提醒改用离线版
  const failErrors = [];
  const ctx3 = {
    console: { error: () => {} },
    setTimeout,
    clearTimeout,
    AbortController,
    window: { localStorage: { getItem: () => null, setItem: () => {} } },
    toastr: { error: (m) => failErrors.push(m) },
    fetch: async () => {
      throw new Error('network down');
    },
  };
  ctx3.globalThis = ctx3;
  ctx3.window.parent = ctx3.window;
  vm.runInNewContext(loaderCode, ctx3);
  await new Promise((r) => setTimeout(r, 30));

  assert.equal(failErrors.length, 1);
  assert.match(failErrors[0], /jsDelivr/);
  assert.match(failErrors[0], /请检查网络或稍后重试/);

  // 场景 4：dev 测试版加载器必须隔离正式版 quest_helper_script_ref_v1，且忽略易卡旧缓存的 testingcf 历史记忆节点
  const devLoaderCode = buildRemoteLoaderCode('dev');
  const devStorage = new Map([
    ['quest_helper_script_ref_v1', 'v2.5.0'],
    ['quest_helper_cdn_origin_v1', 'https://testingcf.jsdelivr.net'],
  ]);
  const devUrls = [];
  const ctxDev = {
    console: { error: () => {} },
    setTimeout,
    clearTimeout,
    AbortController,
    window: {
      localStorage: {
        getItem: (k) => devStorage.get(k) ?? null,
        setItem: (k, v) => devStorage.set(k, String(v)),
      },
    },
    toastr: { error: () => {} },
    fetch: async (url) => {
      devUrls.push(url);
      return {
        ok: true,
        status: 200,
        text: async () => 'globalThis.QuestHelperApp = { stop() {}, open() {} };',
      };
    },
  };
  ctxDev.globalThis = ctxDev;
  ctxDev.window.parent = ctxDev.window;
  vm.runInNewContext(devLoaderCode, ctxDev);
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(devUrls.length, 1);
  assert.match(
    devUrls[0],
    /^https:\/\/fastly\.jsdelivr\.net\/gh\/yue-234\/quest-assistant@dev\/dist\/quest-assistant\.js\?t=\d+$/,
    'dev 测试版必须绕开 testingcf 历史缓存优先走 fastly 拉取 @dev 并附带 ?t= 穿透边缘缓存',
  );
  assert.equal(devStorage.get('quest_helper_script_ref_v1'), 'v2.5.0', 'dev 测试版不得污染正式版存储的版本锁定');
});

test('热更新增强回归：+dev 比较、头部 @version 脏缓存拦截与 raw 兜底、分级红点与脚本库固定', async () => {
  // 1) +dev 本地约定严格高于基础版且低于下一修订号；-dev 严格低于正式版
  assert.equal(normalizeScriptRef('v3.2.0+dev'), 'v3.2.0+dev');
  assert.ok(compareSemverTags('v3.2.1', 'v3.2.0+dev') < 0);
  assert.ok(compareSemverTags('v3.2.0+dev', 'v3.2.0') < 0);
  assert.ok(compareSemverTags('v3.2.0', 'v3.2.0-dev') < 0);
  assert.ok(compareSemverTags('v3.2.0-dev', 'v3.2.0-beta.1') < 0);
  assert.equal(extractVersionFromText('任务助手v3.2.0+dev'), 'v3.2.0+dev');

  // 2) 头部 @version 精确提取与防脏缓存降级（同时放行显式旧 Tag 热回退）
  assert.equal(extractScriptHeaderVersion('// @version v3.2.0\n// other v1.4.0'), 'v3.2.0');
  assert.equal(isMutableScriptRef('main'), true);
  assert.equal(isMutableScriptRef('v3.2.0'), false);
  assert.equal(isMutableScriptRef('a1b2c3d'), false);
  assert.equal(
    buildCandidateScriptOrigins('main', 'https://gcore.jsdelivr.net').includes('https://gcore.jsdelivr.net'),
    false,
    '可变分支不应使用 gcore 节点',
  );
  assert.equal(
    buildCandidateScriptOrigins('v3.2.0', 'https://gcore.jsdelivr.net')[0],
    'https://gcore.jsdelivr.net',
    '不可变 Tag 允许使用 gcore 记忆节点',
  );

  // 拉取 main 时：fastly 吐出旧版脏缓存 v3.1.0 被拒，cdn 返回 503，testingcf 返回 200 HTML 被拒，最终命中 raw.githubusercontent.com 兜底
  const seenUrls = [];
  const rawHit = await fetchScriptByRef('main', {
    currentVersion: 'v3.2.0',
    fetchFn: async (url) => {
      seenUrls.push(url);
      if (url.startsWith('https://fastly.jsdelivr.net')) {
        return { ok: true, status: 200, text: async () => '// @version v3.1.0\nwindow.QuestHelperApp={};' };
      }
      if (url.startsWith('https://cdn.jsdelivr.net')) {
        return { ok: false, status: 503, text: async () => '' };
      }
      if (url.startsWith('https://testingcf.jsdelivr.net')) {
        return { ok: true, status: 200, text: async () => '<!doctype html><html>QuestHelperApp</html>' };
      }
      if (url.startsWith('https://raw.githubusercontent.com')) {
        return { ok: true, status: 200, text: async () => '// @version v3.2.0\nwindow.QuestHelperApp={};' };
      }
      return { ok: false, status: 404, text: async () => '' };
    },
  });
  assert.equal(rawHit.origin, 'https://raw.githubusercontent.com');
  assert.equal(rawHit.version, 'v3.2.0');
  assert.equal(seenUrls.some((u) => u.startsWith('https://gcore.jsdelivr.net')), false);

  // 显式允许降级到老 Tag 时（带 // @version v1.4.0 头部）不得被 currentVersion 误杀；若错版则返回拒绝
  const downgradeHit = await fetchScriptByRef('v1.4.0', {
    currentVersion: 'v3.2.0',
    allowDowngrade: true,
    fetchFn: async () => ({
      ok: true,
      status: 200,
      text: async () => '// @version v1.4.0\nwindow.QuestHelperApp={};',
    }),
  });
  assert.equal(downgradeHit.ref, 'v1.4.0');
  assert.equal(downgradeHit.version, 'v1.4.0');
  await assert.rejects(
    () => fetchScriptByRef('v1.4.0', {
      currentVersion: 'v3.2.0',
      allowDowngrade: true,
      fetchFn: async () => ({
        ok: true,
        status: 200,
        text: async () => '// @version v3.2.0\nwindow.QuestHelperApp={};',
      }),
    }),
    /与目标\(v1\.4\.0\)不符/,
    '即使允许降级，目标 Tag 与头部 @version 不一致的错版缓存必须拒绝',
  );

  // 2.5) fetchRemoteScriptTags / fetchLatestScriptTag / fetchAvailableScriptRefs / summarizeWorldbookReleaseCompatibility 统一过滤 -dev/-beta/+dev
  const mixedTagStream = ['v3.3.0-dev', 'v3.2.1-dev', 'v3.2.1-beta.1', 'v3.2.0+dev', 'v3.2.0', 'v3.1.0'];
  const mockMixedTagFetch = async () => ({
    ok: true,
    status: 200,
    json: async () => mixedTagStream.map((name) => ({ name })),
  });
  const filteredRemoteTags = await fetchRemoteScriptTags(mockMixedTagFetch);
  assert.deepEqual(filteredRemoteTags, ['v3.2.0', 'v3.1.0'], '正式版本列表必须过滤预发布与 +dev 后缀');
  assert.equal(await fetchLatestScriptTag(mockMixedTagFetch), 'v3.2.0', 'fetchLatestScriptTag 不得返回预发布或 +dev Tag');
  assert.deepEqual(
    await fetchAvailableScriptRefs(mockMixedTagFetch),
    ['main', 'v3.2.0', 'v3.1.0', 'v1.4.0'],
    'fetchAvailableScriptRefs 默认只列正式版 + main + 基线',
  );
  assert.equal(
    (await fetchAvailableScriptRefs(mockMixedTagFetch, 'dev', { includePrerelease: true })).includes('v3.2.1-dev'),
    true,
    '显式开启 includePrerelease 时才包含测试 Tag',
  );
  assert.equal(resolveSwitchMinVersion({ targetRef: 'main', currentVersion: 'v3.2.0+dev' }), 'v3.2.0');
  assert.equal(resolveSwitchMinVersion({ targetRef: 'dev', currentVersion: 'v3.2.1-dev', loadedRef: 'dev' }), 'v3.2.1-dev', '切向 dev 不得剥除 -dev 抬高门槛');
  assert.equal(resolveSwitchMinVersion({ targetRef: 'main', currentVersion: 'v3.3.0-dev', loadedRef: 'dev' }), '', '从超前测试版切回 main 必须放行');
  assert.equal(resolveSwitchMinVersion({ targetRef: 'dev', currentVersion: 'v3.2.0', loadedRef: 'main' }), '', '从正式版切入 dev 不应以正式版卡死预发布');
  assert.equal(resolveSwitchMinVersion({ targetRef: 'v1.4.0', currentVersion: 'v3.2.0' }), '');
  const compatNoPre = summarizeWorldbookReleaseCompatibility(
    mixedTagStream,
    { supported: true, found: true, enabled: true, version: 'v3.2.0' },
    { loadedRef: 'v3.2.0', scriptVersion: 'v3.2.0' },
  );
  assert.equal(compatNoPre.latestScriptVersion, 'v3.2.0');
  assert.equal(compatNoPre.hasCompatibleScriptUpdate, false, '同线存在 v3.2.1-dev 时不得向正式版用户亮补丁红点');

  // 2.6) 三级兜底：GitHub 限流且 data.jsdelivr.com 遭遇 TLS 重置时，走静态 CDN 多节点读 CHANGELOG.md / src/data.js 并跳过 gcore
  const tier3Urls = [];
  const tier3FromChangelog = await fetchRemoteScriptTags(async (url) => {
    tier3Urls.push(url);
    if (url.includes('api.github.com')) return { ok: false, status: 403 };
    if (url.includes('data.jsdelivr.com')) throw new Error('ECONNRESET');
    if (url.includes('fastly.jsdelivr.net') && url.includes('CHANGELOG.md')) {
      return { ok: false, status: 404 };
    }
    if (url.includes('cdn.jsdelivr.net') && url.includes('CHANGELOG.md')) {
      throw new Error('timeout');
    }
    if (url.includes('testingcf.jsdelivr.net') && url.includes('CHANGELOG.md')) {
      return {
        ok: true,
        status: 200,
        text: async () =>
          '## 2026-12-04\n### `v3.2.0`（发版）\n### `v3.1.0`（发版）\n## 版本说明\n3.9.9 起支持\n正文不误提 v9.9.9\n',
      };
    }
    return { ok: false, status: 404 };
  });
  assert.deepEqual(tier3FromChangelog, ['v3.2.0', 'v3.1.0'], '三级 CDN CHANGELOG 兜底应支持跨节点失败回退至 testingcf，并忽略跨行或正文假版本号');
  assert.equal(tier3Urls.some((u) => u.includes('gcore.jsdelivr.net')), false, '可变分支 @main 静态元数据兜底必须跳过 gcore');

  const dataJsUrls = [];
  const tier3FromDataJs = await fetchLatestScriptTag(async (url) => {
    dataJsUrls.push(url);
    if (url.includes('api.github.com') || url.includes('data.jsdelivr.com')) return { ok: false, status: 503 };
    if (url.includes('raw.githubusercontent.com') && url.includes('/main/src/data.js')) {
      return {
        ok: true,
        status: 200,
        text: async () => "// export const SCRIPT_VERSION = 'v0.0.1';\nexport const SCRIPT_VERSION = 'v3.2.0';\n",
      };
    }
    return { ok: false, status: 404 };
  });
  assert.equal(tier3FromDataJs, 'v3.2.0', 'jsDelivr 节点不可用时应最终降级到 raw.githubusercontent.com 读取 @main/src/data.js');
  assert.equal(dataJsUrls.some((u) => u.includes('raw.githubusercontent.com/yue-234/quest-assistant/main/src/data.js')), true);
  assert.equal(dataJsUrls.some((u) => u.includes('gcore.jsdelivr.net')), false, '三级 data.js 兜底必须跳过 gcore 脏缓存节点');

  // 2.6b) Tier-2 data.jsdelivr.com 返回缺省前导 v 的版本（包括 includePrerelease 下的预发布版本）必须补齐前导 v
  const jsdNoVRefs = await fetchAvailableScriptRefs(
    async (url) => {
      if (url.includes('api.github.com')) return { ok: false, status: 403 };
      if (url.includes('data.jsdelivr.com')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ versions: [{ version: '3.2.0' }, { version: '3.2.1-dev' }] }),
        };
      }
      return { ok: false, status: 404 };
    },
    'dev',
    { includePrerelease: true },
  );
  assert.deepEqual(jsdNoVRefs, ['dev', 'v3.2.1-dev', 'v3.2.0', 'main', 'v1.4.0'], 'Tier-2 返回无 v 前缀版本应自动补齐 v 以防直拼 @ref 404');

  // 2.7) GitHub 次级限流（429 + retry-after 且无 x-ratelimit-remaining:0）应触发冷却并在后续查询中直接跳过
  let gh429Hits = 0;
  const rateLimitFetch = async (url) => {
    if (url.includes('api.github.com')) {
      gh429Hits += 1;
      return {
        ok: false,
        status: 429,
        headers: { get: (k) => (k.toLowerCase() === 'retry-after' ? '120' : null) },
      };
    }
    if (url.includes('data.jsdelivr.com')) {
      return { ok: true, status: 200, json: async () => ({ versions: [{ version: '3.2.0' }] }) };
    }
    return { ok: false, status: 404 };
  };
  assert.equal(await fetchLatestScriptTag(rateLimitFetch), 'v3.2.0');
  assert.equal(await fetchLatestScriptTag(rateLimitFetch), 'v3.2.0');
  assert.equal(gh429Hits, 1, 'GitHub 429 + retry-after 触发冷却后，短时间内不得重复冲击 GitHub API');

  // 3) 分级红点决策：仅世界书异常或同线安全补丁亮设置红点，跨小版本需换世界书、dev 通道与离线版绝不亮红点
  assert.equal(
    evaluateSettingsUpdateNotice({
      wbCheck: { mismatch: false },
      releaseSummary: { hasCompatibleScriptUpdate: true, compatibleScriptVersion: 'v3.2.1' },
      meta: { offlineBundle: false, loadedRef: 'v3.2.0', scriptVersion: 'v3.2.0' },
    }).showSettingsDot,
    true,
  );
  assert.equal(
    evaluateSettingsUpdateNotice({
      wbCheck: { mismatch: false },
      releaseSummary: { hasCompatibleScriptUpdate: true, compatibleScriptVersion: 'v3.2.1' },
      meta: { offlineBundle: false, loadedRef: 'dev', defaultRef: 'dev', scriptVersion: 'v3.2.0-dev' },
    }).showSettingsDot,
    false,
    'dev 测试通道不得由正式线兼容补丁触发红点',
  );
  assert.equal(
    evaluateSettingsUpdateNotice({
      wbCheck: { mismatch: false },
      releaseSummary: { hasCompatibleScriptUpdate: true, compatibleScriptVersion: 'v3.12.1' },
      meta: { offlineBundle: false, loadedRef: 'v3.12.0-dev.1', defaultRef: 'main', scriptVersion: 'v3.12.0-dev.1' },
    }).showSettingsDot,
    false,
    '带序号的 -dev.N 测试版不得由正式线兼容补丁触发红点',
  );
  const crossMinor = evaluateSettingsUpdateNotice({
    wbCheck: { mismatch: false },
    releaseSummary: { hasCompatibleScriptUpdate: false, hasWorldbookUpdate: true, latestWorldbookVersion: 'v3.3.0' },
    meta: { offlineBundle: false, loadedRef: 'v3.2.0', scriptVersion: 'v3.2.0' },
  });
  assert.equal(crossMinor.showSettingsDot, false);
  assert.equal(crossMinor.kind, 'worldbook_update');
  assert.equal(
    evaluateSettingsUpdateNotice({
      wbCheck: { mismatch: false },
      releaseSummary: { hasCompatibleScriptUpdate: true, compatibleScriptVersion: 'v3.2.1', hasAnyScriptUpdate: true, latestScriptVersion: 'v3.2.1' },
      meta: { offlineBundle: true, scriptVersion: 'v3.2.0' },
    }).showSettingsDot,
    false,
  );

  // 4) 酒馆脚本库两阶段扫描与固定写库：跨抛错 scope 精准定位、保留 folder 结构、拒绝改写 @main 与完整离线包、超时/无变更/同名隔离
  assert.equal(parseScriptIdFromIframeName('TH-script--命定任务助手--abc-123'), 'abc-123');
  assert.equal(buildImportSnippet('v3.2.1'), "import 'https://fastly.jsdelivr.net/gh/yue-234/quest-assistant@v3.2.1/dist/quest-assistant.js'");
  assert.equal(rewriteImportScriptContent("import 'https://fastly.jsdelivr.net/gh/yue-234/quest-assistant@main/dist/quest-assistant.js'", 'v3.2.1').changed, false);
  assert.equal(
    rewriteImportScriptContent(
      "/* __QuestHelperOfflineBundle = true */\nimport 'https://fastly.jsdelivr.net/gh/yue-234/quest-assistant@v3.1.0/dist/quest-assistant.js'",
      'v3.2.1',
    ).changed,
    false,
    '含完整仓库 URL 但带离线隔离标记的正文绝不可被改写',
  );

  let storedTrees = [
    {
      type: 'folder',
      id: 'f1',
      name: '常用工具',
      enabled: true,
      icon: 'folder',
      color: '#fff',
      scripts: [
        {
          type: 'script',
          id: 'target-id',
          name: '任务助手直链',
          enabled: true,
          content: "import 'https://fastly.jsdelivr.net/gh/yue-234/quest-assistant@v3.1.0/dist/quest-assistant.js';\n// 备注",
        },
      ],
    },
  ];
  let otherScopeTrees = [
    {
      type: 'script',
      id: 'other-copy',
      name: '任务助手备份',
      enabled: true,
      content: "import 'https://fastly.jsdelivr.net/gh/yue-234/quest-assistant@v3.0.0/dist/quest-assistant.js';",
    },
  ];
  const scanRes = scanHostScriptEntry({
    getIframeNameFn: () => 'TH-script--任务助手直链--target-id',
    getScriptTreesFn: ({ type }) => {
      if (type === 'global') return otherScopeTrees;
      if (type === 'character') throw new Error('未打开角色卡');
      if (type === 'preset') return storedTrees;
      return [];
    },
  });
  assert.equal(scanRes.found, true);
  assert.equal(scanRes.scope, 'preset');
  assert.equal(scanRes.canPersist, true);
  assert.equal(scanRes.currentRef, 'v3.1.0');

  let writeCalls = 0;
  const persistRes = await persistHostScriptRef('v3.2.0', {
    getIframeNameFn: () => 'TH-script--任务助手直链--target-id',
    getScriptTreesFn: ({ type }) => {
      if (type === 'global') return otherScopeTrees;
      if (type === 'character') throw new Error('未打开角色卡');
      return type === 'preset' ? storedTrees : [];
    },
    updateScriptTreesWithFn: async (updater, { type }) => {
      writeCalls += 1;
      assert.equal(type, 'preset', '只允许改写 scriptId 精确命中的作用域，不得改动 global 中的他处副本');
      storedTrees = updater(storedTrees);
      return storedTrees;
    },
  });
  assert.equal(persistRes.ok, true);
  assert.equal(persistRes.changed, true);
  assert.equal(writeCalls, 1);
  assert.equal(storedTrees[0].type, 'folder', '回写必须完整保留 folder 节点不得拍平');
  assert.equal(
    storedTrees[0].scripts[0].content,
    "import 'https://fastly.jsdelivr.net/gh/yue-234/quest-assistant@v3.2.0/dist/quest-assistant.js';\n// 备注",
  );
  assert.match(otherScopeTrees[0].content, /@v3\.0\.0/, 'global 中未匹配 ID 的同名副本不得被改动');

  // 重复固定相同版本时，preCheck.changed === false，应免写库
  const noopRes = await persistHostScriptRef('v3.2.0', {
    getScriptIdFn: () => 'target-id',
    getScriptTreesFn: ({ type }) => (type === 'preset' ? storedTrees : []),
    updateScriptTreesWithFn: async () => {
      throw new Error('无变更时不应触发 updateScriptTreesWith');
    },
  });
  assert.equal(noopRes.ok, true);
  assert.equal(noopRes.changed, false);

  // 写库超时保护验证
  const timeoutRes = await persistHostScriptRef('v3.2.1', {
    getScriptIdFn: () => 'target-id',
    getScriptTreesFn: ({ type }) => (type === 'preset' ? storedTrees : []),
    updateScriptTreesWithFn: () => new Promise(() => {}),
    timeoutMs: 25,
  });
  assert.equal(timeoutRes.ok, false);
  assert.equal(timeoutRes.reason, 'write_error');
  assert.match(timeoutRes.message, /超时/);

  // 5) buildRemoteLoaderCode：+dev 归一化放行、并发互斥锁、拉取 main 拒绝低版本脏缓存
  const loaderClock = createFakeClock();
  const loaderSrc = buildRemoteLoaderCode('main');
  const loaderStorage = new Map();
  let holdSwitchResolve = null;
  let fastlyServeStaleOnMain = false;
  const loaderCtx = {
    console: { error: () => {} },
    setTimeout: loaderClock.setTimeout,
    clearTimeout: loaderClock.clearTimeout,
    AbortController,
    window: {
      localStorage: {
        getItem: (k) => loaderStorage.get(k) ?? null,
        setItem: (k, v) => loaderStorage.set(k, String(v)),
      },
    },
    toastr: { error: () => {} },
    fetch: async (url) => {
      if (fastlyServeStaleOnMain && url.includes('@main/') && url.startsWith('https://fastly.jsdelivr.net')) {
        return {
          ok: true,
          status: 200,
          text: async () => '// @version v3.1.0\nwindow.QuestHelperApp = { version: "v3.1.0", stop() {} };',
        };
      }
      if (url.includes('@v3.2.0+dev/')) {
        await new Promise((r) => {
          holdSwitchResolve = r;
        });
        return {
          ok: true,
          status: 200,
          text: async () => '// @version v3.2.0+dev\nwindow.QuestHelperApp = { version: "v3.2.0+dev", stop() {} };',
        };
      }
      return {
        ok: true,
        status: 200,
        text: async () => '// @version v3.2.0\nwindow.QuestHelperApp = { version: "v3.2.0", stop() {} };',
      };
    },
  };
  loaderCtx.globalThis = loaderCtx;
  loaderCtx.window.parent = loaderCtx.window;
  vm.runInNewContext(loaderSrc, loaderCtx);
  await loaderClock.advanceAsync(25);
  assert.equal(loaderCtx.window.QuestHelperApp.version, 'v3.2.0');

  // 触发 +dev 切换：挂起期间并发二次切换必须被互斥拒绝，最终 loadedRef 为 v3.2.0+dev（不得回落 main）
  const firstSwitchP = loaderCtx.window.__QuestHelperRemoteLoader.switchRef('v3.2.0+dev');
  await loaderClock.advanceAsync(15);
  await assert.rejects(
    () => loaderCtx.window.__QuestHelperRemoteLoader.switchRef('v3.2.0'),
    /正在切换脚本版本/,
  );
  holdSwitchResolve();
  const plusDevDone = await firstSwitchP;
  assert.equal(plusDevDone.ref, 'v3.2.0+dev');
  assert.equal(loaderCtx.window.__QuestHelperRemoteLoader.loadedRef, 'v3.2.0+dev');

  // 当前运行 v3.2.0+dev，切回 main 时若 fastly 返回老版脏缓存 v3.1.0 必须拒绝并命中下一节点的 v3.2.0
  fastlyServeStaleOnMain = true;
  const backToMainRes = await loaderCtx.window.__QuestHelperRemoteLoader.switchRef('main');
  assert.equal(backToMainRes.ref, 'main');
  assert.equal(backToMainRes.origin, 'https://cdn.jsdelivr.net', 'fastly 返回旧版 v3.1.0 脏缓存应被拒收并命中 cdn');

  // 5b) dev 远程加载器：-dev 切 dev 不误抬高门槛，且从超前测试版 v3.3.0-dev 可顺利跨分支切回 main (v3.2.0)
  const devClock = createFakeClock();
  const devSwitchSrc = buildRemoteLoaderCode('dev');
  const devSwitchStorage = new Map();
  let devChannelVer = 'v3.2.1-dev';
  const devSwitchCtx = {
    console: { error: () => {} },
    setTimeout: devClock.setTimeout,
    clearTimeout: devClock.clearTimeout,
    AbortController,
    window: {
      localStorage: {
        getItem: (k) => devSwitchStorage.get(k) ?? null,
        setItem: (k, v) => devSwitchStorage.set(k, String(v)),
      },
    },
    toastr: { error: () => {} },
    fetch: async (url) => {
      if (url.includes('@main/')) {
        return {
          ok: true,
          status: 200,
          text: async () => '// @version v3.2.0\nwindow.QuestHelperApp = { version: "v3.2.0", stop() {} };',
        };
      }
      if (url.includes('@dev/') && url.startsWith('https://fastly.jsdelivr.net') && devChannelVer === 'v3.2.1-dev') {
        return {
          ok: true,
          status: 200,
          text: async () => '// @version v3.2.1-dev\nwindow.QuestHelperApp = { version: "v3.2.1-dev", stop() {} };',
        };
      }
      return {
        ok: true,
        status: 200,
        text: async () => `// @version ${devChannelVer}\nwindow.QuestHelperApp = { version: ${JSON.stringify(devChannelVer)}, stop() {} };`,
      };
    },
  };
  devSwitchCtx.globalThis = devSwitchCtx;
  devSwitchCtx.window.parent = devSwitchCtx.window;
  vm.runInNewContext(devSwitchSrc, devSwitchCtx);
  await devClock.advanceAsync(25);
  assert.equal(devSwitchCtx.window.QuestHelperApp.version, 'v3.2.1-dev');
  // 同一 dev 线再次切换 dev：返回 v3.2.1-dev 不应因剥去 -dev 被抬高到 v3.2.1 而拒收
  const devSelfRes = await devSwitchCtx.window.__QuestHelperRemoteLoader.switchRef('dev');
  assert.equal(devSelfRes.ref, 'dev');
  assert.equal(devSwitchCtx.window.QuestHelperApp.version, 'v3.2.1-dev');
  // 模拟跑在超前 v3.3.0-dev 时切回 main (v3.2.0) 必须放行
  devChannelVer = 'v3.3.0-dev';
  await devSwitchCtx.window.__QuestHelperRemoteLoader.switchRef('v3.3.0-dev');
  assert.equal(devSwitchCtx.window.QuestHelperApp.version, 'v3.3.0-dev');
  const devToMain = await devSwitchCtx.window.__QuestHelperRemoteLoader.switchRef('main');
  assert.equal(devToMain.ref, 'main');
  assert.equal(devSwitchCtx.window.QuestHelperApp.version, 'v3.2.0');

  // 5c) buildRemoteLoaderCode 预发布数值分段比较：跑在 v3.2.0-beta.10 时，fastly 返回旧版 v3.2.0-beta.2 必须拒收
  const betaClock = createFakeClock();
  const betaSwitchSrc = buildRemoteLoaderCode('dev');
  const betaStorage = new Map();
  let betaSeq = 0;
  const betaCtx = {
    console: { error: () => {} },
    setTimeout: betaClock.setTimeout,
    clearTimeout: betaClock.clearTimeout,
    AbortController,
    window: {
      localStorage: {
        getItem: (k) => betaStorage.get(k) ?? null,
        setItem: (k, v) => betaStorage.set(k, String(v)),
      },
    },
    toastr: { error: () => {} },
    fetch: async (url) => {
      if (url.includes('@dev/') && url.startsWith('https://fastly.jsdelivr.net')) {
        const ver = betaSeq === 0 ? 'v3.2.0-beta.10' : 'v3.2.0-beta.2';
        return {
          ok: true,
          status: 200,
          text: async () => `// @version ${ver}\nwindow.QuestHelperApp = { version: "${ver}", stop() {} };`,
        };
      }
      if (url.includes('@dev/') && url.startsWith('https://cdn.jsdelivr.net')) {
        return {
          ok: true,
          status: 200,
          text: async () => '// @version v3.2.0-beta.10\nwindow.QuestHelperApp = { version: "v3.2.0-beta.10", stop() {} };',
        };
      }
      return { ok: false, status: 404, text: async () => '' };
    },
  };
  betaCtx.globalThis = betaCtx;
  betaCtx.window.parent = betaCtx.window;
  vm.runInNewContext(betaSwitchSrc, betaCtx);
  await betaClock.advanceAsync(25);
  assert.equal(betaCtx.window.QuestHelperApp.version, 'v3.2.0-beta.10');
  betaSeq = 1;
  const betaRes = await betaCtx.window.__QuestHelperRemoteLoader.switchRef('dev');
  assert.equal(betaRes.origin, 'https://cdn.jsdelivr.net', 'fastly 返回 -beta.2 脏缓存相对于 -beta.10 应被数值比较拒收');

  // 6) 运行时真实集成回归：祖先链 frameElement 清理真面板、混合 404 保留锁版、全 404 清除、handoff 归属与真实 panel.js 设置页防崩溃
  const builtDistCode = fs.readFileSync(builtDistScriptPath, 'utf8');

  const createIframePanelDom = () => {
    const matchSel = (node, sel) => {
      if (!node || typeof node !== 'object' || node.nodeType === 3 || !node._classes) return false;
      const s = sel.trim();
      if (s.startsWith('#')) return node.id === s.slice(1);
      const attrMatch = s.match(/^\[([a-zA-Z0-9_-]+)="([^"]*)"\]$/);
      if (attrMatch) return node._attrs.get(attrMatch[1]) === attrMatch[2];
      const dotAttrMatch = s.match(/^\.([a-zA-Z0-9_-]+)\[([a-zA-Z0-9_-]+)="([^"]*)"\]$/);
      if (dotAttrMatch) {
        return node._classes.has(dotAttrMatch[1]) && node._attrs.get(dotAttrMatch[2]) === dotAttrMatch[3];
      }
      if (s.startsWith('.')) return node._classes.has(s.slice(1));
      return node.tagName === s.toUpperCase();
    };
    const collectAll = (rootNode, sel, out = []) => {
      for (const c of rootNode.children || []) {
        if (matchSel(c, sel)) out.push(c);
        collectAll(c, sel, out);
      }
      return out;
    };
    const mk = (tag) => {
      const node = {
        tagName: String(tag).toUpperCase(),
        _id: '',
        _classes: new Set(),
        _attrs: new Map(),
        _listeners: new Map(),
        children: [],
        parentElement: null,
        ownerDocument: null,
        hidden: false,
        disabled: false,
        value: '',
        textContent: '',
        dataset: {},
        style: {},
        scrollTop: 0,
        offsetWidth: 100,
        get id() { return this._id; },
        set id(v) { this._id = String(v || ''); },
        get className() { return Array.from(this._classes).join(' '); },
        set className(v) { this._classes = new Set(String(v || '').split(/\s+/).filter(Boolean)); },
        get isConnected() {
          let cur = this;
          while (cur) {
            if (cur === doc.documentElement) return true;
            cur = cur.parentElement;
          }
          return false;
        },
        set innerHTML(v) {
          if (!v) this.children = [];
          this._rawHtml = String(v || '');
        },
        get innerHTML() { return this._rawHtml || ''; },
        classList: null,
        focus() { doc.activeElement = this; },
        dispatchEvent(ev) {
          const event = ev && typeof ev === 'object' ? ev : { type: String(ev || '') };
          if (!event.target) event.target = this;
          event.currentTarget = this;
          if (typeof event.preventDefault !== 'function') event.preventDefault = () => {};
          if (typeof event.stopPropagation !== 'function') event.stopPropagation = () => {};
          for (const fn of this._listeners.get(event.type) || []) fn(event);
          return !event.defaultPrevented;
        },
        closest(sel) {
          let cur = this;
          while (cur) {
            if (matchSel(cur, sel)) return cur;
            cur = cur.parentElement;
          }
          return null;
        },
        setAttribute(k, v) {
          const val = String(v);
          if (k === 'id') this.id = val;
          else {
            this._attrs.set(k, val);
            if (k === 'hidden') this.hidden = true;
            if (k.startsWith('data-')) {
              const camel = k.slice(5).replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
              this.dataset[camel] = val;
            }
          }
        },
        getAttribute(k) { return this._attrs.get(k) ?? null; },
        removeAttribute(k) {
          this._attrs.delete(k);
          if (k === 'hidden') this.hidden = false;
        },
        addEventListener(type, fn) {
          if (!this._listeners.has(type)) this._listeners.set(type, []);
          this._listeners.get(type).push(fn);
        },
        click() {
          if (this.disabled) return;
          let stopped = false;
          const ev = {
            currentTarget: this,
            target: this,
            defaultPrevented: false,
            preventDefault() { this.defaultPrevented = true; },
            stopPropagation() { stopped = true; },
          };
          let cur = this;
          while (cur && !stopped) {
            ev.currentTarget = cur;
            for (const fn of cur._listeners?.get('click') || []) {
              fn(ev);
            }
            cur = cur.parentElement;
          }
        },
        removeEventListener() {},
        append(...items) {
          for (const it of items) {
            if (!it || typeof it === 'string') continue;
            it.parentElement = this;
            this.children.push(it);
          }
        },
        appendChild(it) { this.append(it); return it; },
        remove() {
          if (this.parentElement) {
            this.parentElement.children = this.parentElement.children.filter((c) => c !== this);
            this.parentElement = null;
          }
        },
        querySelector(sel) { return collectAll(this, sel)[0] || null; },
        querySelectorAll(sel) { return collectAll(this, sel); },
      };
      node.classList = {
        contains: (c) => node._classes.has(c),
        add: (...cs) => cs.forEach((c) => node._classes.add(c)),
        remove: (...cs) => cs.forEach((c) => node._classes.delete(c)),
        toggle: (c, force) => {
          const next = force === undefined ? !node._classes.has(c) : !!force;
          if (next) node._classes.add(c);
          else node._classes.delete(c);
          return next;
        },
      };
      return node;
    };
    const doc = {
      readyState: 'complete',
      activeElement: null,
      documentElement: null,
      head: null,
      body: null,
      createElement: (t) => {
        const n = mk(t);
        n.ownerDocument = doc;
        return n;
      },
      createElementNS: (_, t) => {
        const n = mk(t);
        n.ownerDocument = doc;
        return n;
      },
      createTextNode: (t) => ({ nodeType: 3, textContent: String(t ?? ''), remove() {} }),
      _listeners: new Map(),
      addEventListener(type, fn) {
        if (!this._listeners.has(type)) this._listeners.set(type, []);
        this._listeners.get(type).push(fn);
      },
      removeEventListener(type, fn) {
        const list = this._listeners.get(type);
        if (list) this._listeners.set(type, list.filter((x) => x !== fn));
      },
      dispatchEvent(ev) {
        const event = ev && typeof ev === 'object' ? ev : { type: String(ev || '') };
        if (!event.target) event.target = this.body;
        event.currentTarget = this;
        if (typeof event.preventDefault !== 'function') event.preventDefault = () => {};
        if (typeof event.stopPropagation !== 'function') event.stopPropagation = () => {};
        for (const fn of this._listeners.get(event.type) || []) fn(event);
        return !event.defaultPrevented;
      },
      querySelector(sel) { return this.body.querySelector(sel); },
      querySelectorAll(sel) { return this.body.querySelectorAll(sel); },
    };
    doc.documentElement = doc.createElement('html');
    doc.head = doc.createElement('head');
    doc.body = doc.createElement('body');
    doc.documentElement.append(doc.head, doc.body);
    return doc;
  };

  const makeRuntimeEnv = ({
    storageInit = [],
    frameConnected = true,
    fetchHandler,
    realPanel = false,
    worldbooks = null,
    remoteTagsResp = null,
    scriptId = '',
    getScriptTreesFn = null,
    updateScriptTreesWithFn = null,
    remoteLoaderMock = null,
  } = {}) => {
    const lsMap = new Map(storageInit);
    const createdNodes = new Map();
    const obsRecords = [];
    const toasts = [];
    const clock = createFakeClock();
    class RuntimeMockObserver {
      constructor(cb) {
        this.cb = cb;
        this.targets = [];
        this.disconnected = false;
        obsRecords.push(this);
      }
      observe(target, opts) {
        this.targets.push({ target, opts });
      }
      disconnect() {
        this.disconnected = true;
      }
      trigger() {
        if (!this.disconnected) this.cb([]);
      }
    }
    const makeDomNode = (tag, id = '') => {
      const listeners = new Map();
      const node = {
        tagName: tag.toUpperCase(),
        id,
        style: {
          setProperty(k, v) { this[k] = v; },
          removeProperty(k) { delete this[k]; },
          display: 'none',
        },
        classList: { toggle() {}, add() {}, remove() {}, contains: () => false },
        children: [],
        parentElement: null,
        parentNode: null,
        isConnected: true,
        contentWindow: null,
        _srcdoc: '',
        setAttribute(k, v) {
          if (k === 'id') this.id = String(v || '');
        },
        getAttribute() { return ''; },
        addEventListener(type, fn) {
          if (!listeners.has(type)) listeners.set(type, []);
          listeners.get(type).push(fn);
        },
        removeEventListener() {},
        dispatch(type) {
          for (const fn of listeners.get(type) || []) fn({});
        },
        append(...items) {
          for (const it of items) {
            if (it && typeof it === 'object') {
              it.parentElement = this;
              it.parentNode = this;
              it.isConnected = true;
              if (it.id) createdNodes.set(it.id, it);
              this.children.push(it);
            }
          }
        },
        remove() {
          if (this.id) createdNodes.delete(this.id);
          this.isConnected = false;
        },
        querySelectorAll: () => [],
      };
      if (tag.toLowerCase() === 'iframe') {
        Object.defineProperty(node, 'srcdoc', {
          get() { return node._srcdoc; },
          set(html) {
            node._srcdoc = String(html || '');
            if (realPanel) {
              const m = node._srcdoc.match(/<script>([\s\S]*?)<\/script>/);
              const iDoc = createIframePanelDom();
              const iWin = {
                document: iDoc,
                parent: hostWin,
                frameElement: node,
                localStorage: hostWin.localStorage,
                matchMedia: hostWin.matchMedia,
                addEventListener() {},
                removeEventListener() {},
                setTimeout: clock.setTimeout,
                clearTimeout: clock.clearTimeout,
                fetch: async (url) => {
                  if (remoteTagsResp && url.includes('api.github.com/repos/')) {
                    return { ok: true, status: 200, json: async () => remoteTagsResp };
                  }
                  if (typeof fetchHandler === 'function') return fetchHandler(url);
                  return { ok: false, status: 404, text: async () => '', json: async () => [] };
                },
                console: { log() {}, warn() {}, error: (...args) => { throw args[0] instanceof Error ? args[0] : new Error(String(args[0])); } },
              };
              iWin.defaultView = iWin;
              iDoc.defaultView = iWin;
              const iCtx = { ...iWin, window: iWin, AbortController, URL };
              iCtx.globalThis = iCtx;
              node.contentWindow = iWin;
              if (m) vm.runInNewContext(m[1], iCtx);
            } else {
              node.contentWindow = {
                questHelperPanel: {
                  open() {},
                  hide() {},
                  syncTheme() {},
                  resetForChatChange() {},
                },
                focus() {},
              };
            }
            queueMicrotask(() => node.dispatch('load'));
          },
        });
      }
      if (id) createdNodes.set(id, node);
      return node;
    };
    const hostDoc = {
      readyState: 'complete',
      documentElement: makeDomNode('html'),
      head: makeDomNode('head'),
      body: makeDomNode('body'),
      createElement: (tag) => makeDomNode(tag),
      getElementById: (id) => createdNodes.get(id) || null,
      addEventListener() {},
      removeEventListener() {},
      querySelector: () => null,
      querySelectorAll: () => [],
    };
    hostDoc.documentElement.append(hostDoc.head, hostDoc.body);

    const selfFrame = {
      isConnected: frameConnected,
      parentNode: hostDoc.body,
      parentElement: hostDoc.body,
    };
    const hostWin = {
      document: hostDoc,
      localStorage: {
        getItem: (k) => lsMap.get(k) ?? null,
        setItem: (k, v) => lsMap.set(k, String(v)),
      },
      toastr: {
        error: (m) => toasts.push({ kind: 'error', m }),
        info: (m) => toasts.push({ kind: 'info', m }),
        success: (m) => toasts.push({ kind: 'success', m }),
      },
      TavernHelper: (worldbooks || getScriptTreesFn || updateScriptTreesWithFn)
        ? {
            ...(worldbooks
              ? {
                  getCharWorldbookNames: () => ({ primary: '测试世界书', additional: [] }),
                  getWorldbook: async () => worldbooks,
                }
              : {}),
            ...(getScriptTreesFn ? { getScriptTrees: getScriptTreesFn } : {}),
            ...(updateScriptTreesWithFn ? { updateScriptTreesWith: updateScriptTreesWithFn } : {}),
          }
        : undefined,
      __QuestHelperRemoteLoader: remoteLoaderMock || undefined,
      MutationObserver: RuntimeMockObserver,
      addEventListener() {},
      removeEventListener() {},
      innerWidth: 1280,
      innerHeight: 800,
      matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
      fetch: fetchHandler,
    };
    hostWin.parent = hostWin;
    hostWin.defaultView = hostWin;
    hostDoc.defaultView = hostWin;

    const childWin = {
      ...hostWin,
      parent: hostWin,
      frameElement: selfFrame,
    };
    const ctx = {
      window: childWin,
      document: hostDoc,
      localStorage: hostWin.localStorage,
      MutationObserver: RuntimeMockObserver,
      AbortController,
      setTimeout: clock.setTimeout,
      clearTimeout: clock.clearTimeout,
      console: { log() {}, warn() {}, error() {} },
      fetch: fetchHandler,
      ...(scriptId ? { getScriptId: () => scriptId } : {}),
    };
    ctx.globalThis = ctx;
    return { ctx, hostWin, hostDoc, selfFrame, lsMap, createdNodes, obsRecords, toasts, clock };
  };

  // 6a) 宿主拔除 script iframe（未发 pagehide）时：真正通过 QuestHelperApp.open() 创建 #quest-helper-studio，再验证 stop() 全部移除且祖先监听无 subtree
  const envFrame = makeRuntimeEnv({ fetchHandler: async () => ({ ok: false, status: 500, text: async () => '' }) });
  vm.runInNewContext(builtDistCode, envFrame.ctx);
  assert.ok(envFrame.hostWin.QuestHelperApp, 'runtime 应挂载 QuestHelperApp');
  assert.ok(envFrame.createdNodes.get('quest-helper-fab'), '应已挂载外部悬浮球');
  const frameGuardObs = envFrame.obsRecords.find((o) => !o.disconnected);
  assert.ok(frameGuardObs, '应注册祖先链 frameElement 卸载监听');
  assert.ok(frameGuardObs.targets.length >= 2, '应沿 selfFrame 祖先链逐级观测');
  assert.equal(
    frameGuardObs.targets.every((t) => t.opts?.childList === true && !t.opts?.subtree),
    true,
    '祖先链监听严禁开启 subtree: true',
  );
  await envFrame.hostWin.QuestHelperApp.open();
  assert.ok(envFrame.createdNodes.get('quest-helper-studio'), 'open() 应实际创建 #quest-helper-studio 全屏面板');
  envFrame.selfFrame.isConnected = false;
  frameGuardObs.trigger();
  assert.equal(envFrame.hostWin.QuestHelperApp, undefined, 'selfFrame 断开后必须触发 stop() 删除 QuestHelperApp');
  assert.equal(envFrame.createdNodes.get('quest-helper-studio'), undefined, 'stop() 后必须真实移除 #quest-helper-studio 防死遮罩');
  assert.equal(envFrame.createdNodes.get('quest-helper-fab'), undefined, 'stop() 后必须同步移除悬浮球');
  assert.equal(frameGuardObs.disconnected, true, 'stop() 后必须断开祖先链监听防止泄漏');

  // 6b) 单行 import 后台自举：混合失败保留锁版键 + 全 404 对照分支清空锁版键
  const mixedFetchCalls = [];
  const envMixed = makeRuntimeEnv({
    storageInit: [[SCRIPT_REF_KEY, 'v3.2.1']],
    fetchHandler: async (url) => {
      mixedFetchCalls.push(url);
      if (url.startsWith('https://fastly.jsdelivr.net')) {
        return { ok: false, status: 404, text: async () => '' };
      }
      throw new Error('network timeout');
    },
  });
  vm.runInNewContext(builtDistCode, envMixed.ctx);
  await envMixed.clock.advanceAsync(40);
  assert.ok(mixedFetchCalls.some((u) => u.includes('raw.githubusercontent.com')), '混合失败应尝试完 jsDelivr 与 raw 兜底');
  assert.equal(envMixed.toasts.some((t) => /暂用当前版本/.test(t.m)), true, '混合失败应提示保留设置暂用当前版');
  assert.equal(envMixed.lsMap.get(SCRIPT_REF_KEY), 'v3.2.1', '混合失败绝不可清空用户锁版键');

  const all404Calls = [];
  const envAll404 = makeRuntimeEnv({
    storageInit: [[SCRIPT_REF_KEY, 'bad-missing-tag']],
    fetchHandler: async (url) => {
      all404Calls.push(url);
      return { ok: false, status: 404, text: async () => '' };
    },
  });
  vm.runInNewContext(builtDistCode, envAll404.ctx);
  await envAll404.clock.advanceAsync(40);
  assert.equal(all404Calls.length, 4, '可变 ref 全 404 应跳过 gcore，核实 3 个 jsDelivr 节点与 1 次 raw');
  assert.equal(all404Calls.some((u) => u.includes('gcore.jsdelivr.net')), false);
  assert.equal(all404Calls.some((u) => u.includes('raw.githubusercontent.com')), true);
  assert.equal(envAll404.lsMap.get(SCRIPT_REF_KEY), '', '全部源均 404 时才允许清除无效锁版键');

  // 6c) switchSelfRef 中途被 stop() 取消时，仅清理自身 token 的 handoff，绝不误删新实例写下的 handoff
  let releaseSlowSwitch = null;
  const envHandoff = makeRuntimeEnv({
    fetchHandler: async () => {
      await new Promise((r) => {
        releaseSlowSwitch = r;
      });
      return { ok: true, status: 200, text: async () => '// @version v3.2.0\nwindow.QuestHelperApp={};' };
    },
  });
  vm.runInNewContext(builtDistCode, envHandoff.ctx);
  await envHandoff.hostWin.QuestHelperApp.open();
  const studioEl = envHandoff.createdNodes.get('quest-helper-studio');
  const slowSwitchP = studioEl.contentWindow.questHelperPanel.onScriptRefChange('v3.2.0');
  await envHandoff.clock.advanceAsync(15);
  // 模拟旧实例被 stop() 停掉且新实例写入了自己的 handoff
  envHandoff.hostWin.QuestHelperApp.stop();
  envHandoff.hostWin.__QuestHelperUiHandoff = { tab: 'settings', token: 'new_instance_token', at: Date.now() };
  releaseSlowSwitch();
  await assert.rejects(() => slowSwitchP, /已取消/);
  assert.equal(
    envHandoff.hostWin.__QuestHelperUiHandoff?.token,
    'new_instance_token',
    '旧实例取消切版不得误删新实例已写入的 __QuestHelperUiHandoff',
  );

  // 6d) 真实 panel.js 设置页渲染与 syncVersionControls：双条目冲突与世界书过旧时绝不抛 ReferenceError 且按钮文案正确
  const envPanelConflict = makeRuntimeEnv({
    realPanel: true,
    remoteTagsResp: [{ name: 'v3.2.0' }, { name: 'v3.1.0' }, { name: 'v3.0.0' }],
    worldbooks: [
      { name: '[mvu_plot]任务助手-剧情引导v3.2.0', enabled: true, content: '// @version v3.2.0\n// @role plot\n/事件/任务情报板' },
      { name: '[mvu_plot]任务助手-变量更新v3.1.0', enabled: true, content: '// @version v3.1.0\n// @role update\n<任务情报板变量更新协议>' },
    ],
  });
  vm.runInNewContext(builtDistCode, envPanelConflict.ctx);
  await envPanelConflict.hostWin.QuestHelperApp.open({ tab: 'settings' });
  await envPanelConflict.clock.advanceAsync(40);
  const conflictDoc = envPanelConflict.createdNodes.get('quest-helper-studio').contentWindow.document;
  const conflictCompatEl = conflictDoc.querySelector('.qh-setting-wb-compat');
  const conflictCompatBtn = conflictDoc.querySelector('.qh-setting-wb-compat-btn');
  assert.ok(conflictCompatEl, '真实设置页应完成渲染（不得因 wbInfo 未定义抛出 ReferenceError）');
  assert.match(conflictCompatEl.textContent, /多版本条目冲突/, '双条目冲突时应展示冲突警告');
  assert.equal(conflictCompatBtn.hidden, true, '双条目版本冲突时不得误提供切向低版的按钮');

  // 6d-2) 真实 panel.js 设置页 DOM 验证：重复存活旧脚本接管 + 加载器版本冲突时，展示「脚本冲突 · 请去重」徽章、真实版本、亮红点且隐藏切版按钮
  const envPanelDupScript = makeRuntimeEnv({
    realPanel: true,
    remoteTagsResp: [{ name: SCRIPT_VERSION }, { name: 'v3.2.0' }],
    remoteLoaderMock: {
      defaultRef: 'main',
      loadedRef: 'v3.6.0',
      loadedOrigin: 'https://cdn.jsdelivr.net',
      switchRef: async () => ({}),
    },
    worldbooks: [
      { name: `[mvu_plot]任务助手-剧情引导${WORLDBOOK_VERSION}`, enabled: true, content: `// @version ${WORLDBOOK_VERSION}\n// @role plot\n/事件/任务情报板` },
      { name: `[mvu_plot]任务助手-变量更新${WORLDBOOK_VERSION}`, enabled: true, content: `// @version ${WORLDBOOK_VERSION}\n// @role update\n<任务情报板变量更新协议>` },
    ],
  });
  let dupOldStopped = false;
  envPanelDupScript.hostWin.QuestHelperApp = {
    version: 'v3.2.0',
    stop() {
      dupOldStopped = true;
      delete envPanelDupScript.hostWin.QuestHelperApp;
    },
  };
  vm.runInNewContext(builtDistCode, envPanelDupScript.ctx);
  await envPanelDupScript.hostWin.QuestHelperApp.open({ tab: 'settings' });
  await envPanelDupScript.clock.advanceAsync(40);
  const dupPanelDoc = envPanelDupScript.createdNodes.get('quest-helper-studio').contentWindow.document;
  assert.equal(dupOldStopped, true, '重复脚本接管时须先停用旧存活实例');
  assert.equal(dupPanelDoc.querySelector('.qh-setting-wb-badge').textContent, '脚本冲突 · 请去重');
  assert.equal(dupPanelDoc.querySelector('.qh-setting-wb-badge').classList.contains('is-warn'), true);
  assert.match(dupPanelDoc.querySelector('.qh-setting-ver-meta').textContent, new RegExp(`实际运行：${String(SCRIPT_VERSION).replace(/[.*+?^${}()|[\\]\\\\]/g, '\\\\$&')}`));
  assert.match(dupPanelDoc.querySelector('.qh-setting-wb-compat').textContent, /关闭多余重复脚本/);
  assert.equal(dupPanelDoc.querySelector('.qh-setting-wb-compat-btn').hidden, true, '重复脚本冲突时不得展示切版按钮');
  assert.equal(dupPanelDoc.querySelector('[data-tab="settings"]').classList.contains('has-update'), true, '重复脚本冲突时设置页签应亮起红点');
  assert.match(dupPanelDoc.querySelector('.qh-setting-wb-sub').textContent, /先前实例 v3\.2\.0/);
  envPanelDupScript.hostWin.QuestHelperApp?.stop();

  // 6d-3) 真实 panel.js 设置页 DOM 验证：无重复旧实例、仅加载器标注版本与真实 SCRIPT_VERSION 不符（ref_version_mismatch）时，明确提示「加载器标注」并隐藏切版按钮
  const envPanelRefMismatch = makeRuntimeEnv({
    realPanel: true,
    remoteTagsResp: [{ name: SCRIPT_VERSION }, { name: 'v3.2.0' }],
    remoteLoaderMock: {
      defaultRef: 'main',
      loadedRef: 'v3.2.0',
      loadedOrigin: 'https://cdn.jsdelivr.net',
      switchRef: async () => ({}),
    },
    worldbooks: [
      { name: `[mvu_plot]任务助手-剧情引导${WORLDBOOK_VERSION}`, enabled: true, content: `// @version ${WORLDBOOK_VERSION}\n// @role plot\n/事件/任务情报板` },
      { name: `[mvu_plot]任务助手-变量更新${WORLDBOOK_VERSION}`, enabled: true, content: `// @version ${WORLDBOOK_VERSION}\n// @role update\n<任务情报板变量更新协议>` },
    ],
  });
  vm.runInNewContext(builtDistCode, envPanelRefMismatch.ctx);
  await envPanelRefMismatch.hostWin.QuestHelperApp.open({ tab: 'settings' });
  await envPanelRefMismatch.clock.advanceAsync(40);
  const refMisDoc = envPanelRefMismatch.createdNodes.get('quest-helper-studio').contentWindow.document;
  assert.equal(refMisDoc.querySelector('.qh-setting-wb-badge').textContent, '脚本冲突 · 请去重');
  assert.match(refMisDoc.querySelector('.qh-setting-ver-meta').textContent, /加载器标注 v3\.2\.0/);
  assert.equal(refMisDoc.querySelector('.qh-setting-wb-compat-btn').hidden, true);
  assert.equal(refMisDoc.querySelector('[data-tab="settings"]').classList.contains('has-update'), true);
  envPanelRefMismatch.hostWin.QuestHelperApp?.stop();

  const envPanelOutdated = makeRuntimeEnv({
    realPanel: true,
    remoteTagsResp: [{ name: 'v3.2.0' }, { name: 'v3.1.0' }],
    worldbooks: [
      { name: '[mvu_plot]任务助手-剧情引导v3.1.0', enabled: true, content: '// @version v3.1.0\n// @role plot\n/事件/任务情报板' },
      { name: '[mvu_plot]任务助手-变量更新v3.1.0', enabled: true, content: '// @version v3.1.0\n// @role update\n<任务情报板变量更新协议>' },
    ],
  });
  vm.runInNewContext(builtDistCode, envPanelOutdated.ctx);
  await envPanelOutdated.hostWin.QuestHelperApp.open({ tab: 'settings' });
  await envPanelOutdated.clock.advanceAsync(40);
  const outdatedDoc = envPanelOutdated.createdNodes.get('quest-helper-studio').contentWindow.document;
  const outdatedCompatEl = outdatedDoc.querySelector('.qh-setting-wb-compat');
  const outdatedCompatBtn = outdatedDoc.querySelector('.qh-setting-wb-compat-btn');
  assert.match(outdatedCompatEl.textContent, /当前脚本版本过高/, '世界书低于脚本时应准确提示当前脚本版本过高');
  assert.equal(outdatedCompatBtn.hidden, false);
  assert.equal(outdatedCompatBtn.textContent, '切回 v3.1.0');
  // 6e) 设置页版本卡瘦身回归：完全最新时隐藏重复 compat 行、折叠手动切版/import、检查更新走 toast 不弹绿框、同线补丁仅渲染唯一按钮
  const escRe = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const scriptVerParts = String(SCRIPT_VERSION).match(/^v?(\d+)\.(\d+)\.(\d+)/);
  const nextPatchTag = scriptVerParts ? `v${scriptVerParts[1]}.${scriptVerParts[2]}.${Number(scriptVerParts[3]) + 1}` : 'v99.0.1';
  const nextMinorTag = scriptVerParts ? `v${scriptVerParts[1]}.${Number(scriptVerParts[2]) + 1}.0` : 'v99.1.0';
  const envPanelMatched = makeRuntimeEnv({
    realPanel: true,
    remoteTagsResp: [{ name: SCRIPT_VERSION }, { name: 'v3.1.0' }],
    worldbooks: [
      { name: `[mvu_plot]任务助手-剧情引导${WORLDBOOK_VERSION}`, enabled: true, content: `// @version ${WORLDBOOK_VERSION}\n// @role plot\n/事件/任务情报板` },
      { name: `[mvu_plot]任务助手-变量更新${WORLDBOOK_VERSION}`, enabled: true, content: `// @version ${WORLDBOOK_VERSION}\n// @role update\n<任务情报板变量更新协议>` },
    ],
  });
  vm.runInNewContext(builtDistCode, envPanelMatched.ctx);
  await envPanelMatched.hostWin.QuestHelperApp.open({ tab: 'settings' });
  await envPanelMatched.clock.advanceAsync(40);
  const matchedDoc = envPanelMatched.createdNodes.get('quest-helper-studio').contentWindow.document;
  assert.equal(matchedDoc.querySelector('.qh-setting-latest'), null, '已移除底部重复的「最新前端」整行');
  assert.equal(matchedDoc.querySelector('.qh-setting-ver-quick'), null, '已移除重复的 .qh-setting-ver-quick 快捷按钮');
  assert.equal(matchedDoc.querySelector('.qh-setting-wb-compat-row').hidden, true, '完全匹配且最新时应隐藏冗余兼容行');
  assert.equal(matchedDoc.querySelector('.qh-setting-ver-actions').hidden, true, '无待固定持久化操作时动作行应隐藏');
  assert.equal(matchedDoc.querySelector('.qh-setting-ver-feedback').hidden, true, '无警告/操作反馈时内联提示框应隐藏');
  const advToggle = matchedDoc.querySelector('.qh-setting-ver-adv-toggle');
  const advBody = matchedDoc.querySelector('.qh-setting-ver-adv-body');
  assert.ok(advToggle && advBody, '应渲染手动切换与高级工具折叠容器');
  assert.equal(advBody.hidden, true, '手动输入框与复制 import 默认应折叠收起');
  assert.equal(advToggle.getAttribute('aria-expanded'), 'false');
  advToggle.click();
  assert.equal(advBody.hidden, false, '点击折叠开关后应展开手动切换与复制 import');
  assert.equal(advToggle.getAttribute('aria-expanded'), 'true');
  matchedDoc.querySelector('.qh-setting-ver-check').click();
  await envPanelMatched.clock.advanceAsync(40);
  assert.equal(matchedDoc.querySelector('.qh-setting-ver-check').disabled, false, '检查更新完成后必须解除按钮禁用态');
  assert.equal(matchedDoc.querySelector('.qh-setting-ver-feedback').hidden, true, '手动检查更新成功应走 toast 而非占行绿框');
  const isDevBuild = /-dev(?:\.\d+)?$/i.test(SCRIPT_VERSION);
  assert.match(
    matchedDoc.querySelector('.qh-toast').textContent,
    isDevBuild ? /已是最新版.*v3\.1\.0/ : new RegExp(`已是最新版.*${escRe(SCRIPT_VERSION)}`),
  );
  // 验证展开高级面板后在相同渲染生命周期内保持展开（el({ hidden: false }) 不得写入 hidden="false"）
  matchedDoc.querySelector('.qh-setting-ver-adv-toggle').click();
  assert.equal(matchedDoc.querySelector('.qh-setting-ver-adv-body').hidden, true);
  matchedDoc.querySelector('.qh-setting-ver-adv-toggle').click();
  assert.equal(matchedDoc.querySelector('.qh-setting-ver-adv-body').hidden, false);
  matchedDoc.querySelector('.qh-setting-choice[data-motion="off"]').click();
  assert.equal(matchedDoc.querySelector('.qh-setting-ver-adv-body').hidden, false, '重绘后高级面板仍须保持展开且不被 hidden="false" 属性误藏');

  const envPanelPatch = makeRuntimeEnv({
    realPanel: true,
    remoteTagsResp: [{ name: nextPatchTag }, { name: SCRIPT_VERSION }],
    worldbooks: [
      { name: `[mvu_plot]任务助手-剧情引导${WORLDBOOK_VERSION}`, enabled: true, content: `// @version ${WORLDBOOK_VERSION}\n// @role plot\n/事件/任务情报板` },
      { name: `[mvu_plot]任务助手-变量更新${WORLDBOOK_VERSION}`, enabled: true, content: `// @version ${WORLDBOOK_VERSION}\n// @role update\n<任务情报板变量更新协议>` },
    ],
  });
  vm.runInNewContext(builtDistCode, envPanelPatch.ctx);
  await envPanelPatch.hostWin.QuestHelperApp.open({ tab: 'settings' });
  await envPanelPatch.clock.advanceAsync(40);
  const patchDoc = envPanelPatch.createdNodes.get('quest-helper-studio').contentWindow.document;
  const patchCompatBtn = patchDoc.querySelector('.qh-setting-wb-compat-btn');
  const patchSettingsTab = patchDoc.querySelector('[data-tab="settings"]');
  assert.equal(patchCompatBtn.hidden, false, '存在同线补丁时应展示唯一升级或切换按钮');
  assert.equal(patchCompatBtn.textContent, isDevBuild ? `切至 ${nextPatchTag}` : `一键更新至 ${nextPatchTag}`);
  assert.equal(
    patchSettingsTab.classList.contains('has-update'),
    !isDevBuild,
    isDevBuild ? 'dev 测试通道不得由正式线补丁点亮设置红点' : '存在同线补丁时设置页签应亮起红点',
  );

  // 即使所有远端标签接口完全不可达，只要世界书版本高于当前脚本（script_outdated），仍应给出本地可点击的目标切版按钮
  const envPanelOfflineOutdated = makeRuntimeEnv({
    realPanel: true,
    fetchHandler: async () => ({ ok: false, status: 503, text: async () => '' }),
    worldbooks: [
      { name: `[mvu_plot]任务助手-剧情引导${nextMinorTag}`, enabled: true, content: `// @version ${nextMinorTag}\n// @role plot\n/事件/任务情报板` },
      { name: `[mvu_plot]任务助手-变量更新${nextMinorTag}`, enabled: true, content: `// @version ${nextMinorTag}\n// @role update\n<任务情报板变量更新协议>` },
    ],
  });
  vm.runInNewContext(builtDistCode, envPanelOfflineOutdated.ctx);
  await envPanelOfflineOutdated.hostWin.QuestHelperApp.open({ tab: 'settings' });
  await envPanelOfflineOutdated.clock.advanceAsync(40);
  const offOutDoc = envPanelOfflineOutdated.createdNodes.get('quest-helper-studio').contentWindow.document;
  const offCompatBtn = offOutDoc.querySelector('.qh-setting-wb-compat-btn');
  assert.match(offOutDoc.querySelector('.qh-setting-wb-compat').textContent, new RegExp(`需要 ${escRe(nextMinorTag)} 配套脚本`));
  assert.equal(offCompatBtn.hidden, false, '离线或远端标签全挂时，script_outdated 仍应基于世界书版本提供切换按钮');
  assert.equal(offCompatBtn.textContent, `切至 ${nextMinorTag}`);

  // 断网检查失败弹出 transientCheck 红框后，网络恢复再次检查成功应清除残留红框并走 toast
  let recoverOnline = false;
  const envPanelRecover = makeRuntimeEnv({
    realPanel: true,
    fetchHandler: async (url) => {
      if (recoverOnline && url.includes('api.github.com/repos/')) {
        return { ok: true, status: 200, json: async () => [{ name: SCRIPT_VERSION }, { name: 'v3.1.0' }] };
      }
      return { ok: false, status: 503, text: async () => '' };
    },
    worldbooks: [
      { name: `[mvu_plot]任务助手-剧情引导${WORLDBOOK_VERSION}`, enabled: true, content: `// @version ${WORLDBOOK_VERSION}\n// @role plot\n/事件/任务情报板` },
      { name: `[mvu_plot]任务助手-变量更新${WORLDBOOK_VERSION}`, enabled: true, content: `// @version ${WORLDBOOK_VERSION}\n// @role update\n<任务情报板变量更新协议>` },
    ],
  });
  vm.runInNewContext(builtDistCode, envPanelRecover.ctx);
  await envPanelRecover.hostWin.QuestHelperApp.open({ tab: 'settings' });
  await envPanelRecover.clock.advanceAsync(40);
  const recDoc = envPanelRecover.createdNodes.get('quest-helper-studio').contentWindow.document;
  recDoc.querySelector('.qh-setting-ver-check').click();
  await envPanelRecover.clock.advanceAsync(40);
  assert.equal(recDoc.querySelector('.qh-setting-ver-feedback').hidden, false, '断网手动检查失败应展示内联错误框');
  assert.equal(recDoc.querySelector('.qh-setting-wb-compat-row').hidden, true, '检查更新失败红框已显示时应隐藏卡内重复灰字');
  recoverOnline = true;
  recDoc.querySelector('.qh-setting-ver-check').click();
  await envPanelRecover.clock.advanceAsync(40);
  assert.equal(recDoc.querySelector('.qh-setting-ver-check').disabled, false, '恢复检查完成后按钮必须解除禁用');
  assert.equal(recDoc.querySelector('.qh-setting-ver-feedback').hidden, true, '网络恢复重新检查成功后应自动清除过期错误框');
  assert.match(
    recDoc.querySelector('.qh-toast').textContent,
    isDevBuild ? /已是最新版.*v3\.1\.0/ : new RegExp(`已是最新版.*${escRe(SCRIPT_VERSION)}`),
  );

  // 6f) 断网重查不丢旧缓存按钮、dev 隔离 overrideRef、固定写库清 SCRIPT_REF_KEY 及端到端按钮联动
  const releaseWbTag = scriptVerParts ? `v${scriptVerParts[1]}.${scriptVerParts[2]}.0` : WORLDBOOK_VERSION;
  let cachedCheckOnline = true;
  const envOutdatedCached = makeRuntimeEnv({
    realPanel: true,
    fetchHandler: async (url) => {
      if (cachedCheckOnline && url.includes('api.github.com/repos/')) {
        return { ok: true, status: 200, json: async () => [{ name: releaseWbTag }, { name: 'v3.1.0' }] };
      }
      return { ok: false, status: 503, text: async () => '' };
    },
    worldbooks: [
      { name: '[mvu_plot]任务助手-剧情引导v3.1.0', enabled: true, content: '// @version v3.1.0\n// @role plot\n/事件/任务情报板' },
      { name: '[mvu_plot]任务助手-变量更新v3.1.0', enabled: true, content: '// @version v3.1.0\n// @role update\n<任务情报板变量更新协议>' },
    ],
  });
  vm.runInNewContext(builtDistCode, envOutdatedCached.ctx);
  await envOutdatedCached.hostWin.QuestHelperApp.open({ tab: 'settings' });
  await envOutdatedCached.clock.advanceAsync(40);
  const cacheDoc = envOutdatedCached.createdNodes.get('quest-helper-studio').contentWindow.document;
  assert.equal(cacheDoc.querySelector('.qh-setting-wb-compat-btn').textContent, '切回 v3.1.0');
  cachedCheckOnline = false;
  cacheDoc.querySelector('.qh-setting-ver-check').click();
  await envOutdatedCached.clock.advanceAsync(40);
  assert.equal(cacheDoc.querySelector('.qh-setting-wb-compat-btn').hidden, false, '断网重查失败时不得清空既有 ui.remoteTags 导致已知切回按钮消失');
  assert.equal(cacheDoc.querySelector('.qh-setting-wb-compat-btn').textContent, '切回 v3.1.0');
  assert.match(cacheDoc.querySelector('.qh-setting-wb-ver').textContent, new RegExp(`（最新：${escRe(releaseWbTag)}）`), '保留缓存 tags 时世界书最新版本号提示亦不得丢失');

  // dev 测试通道加载器不得误读正式版 localStorage 中的 quest_helper_script_ref_v1
  const envDevChannel = makeRuntimeEnv({
    storageInit: [['quest_helper_script_ref_v1', 'v3.0.0']],
    remoteLoaderMock: {
      defaultRef: 'dev',
      loadedRef: 'dev',
      loadedOrigin: 'https://fastly.jsdelivr.net',
      loadedVersion: 'v3.2.1-dev',
      switchRef: async () => ({ ref: 'dev', origin: 'https://fastly.jsdelivr.net' }),
    },
    fetchHandler: async () => ({ ok: false, status: 404, text: async () => '' }),
  });
  vm.runInNewContext(builtDistCode, envDevChannel.ctx);
  assert.equal(envDevChannel.hostWin.QuestHelperApp.getScriptMeta().overrideRef, '', '非 main 测试通道不应受正式版 SCRIPT_REF_KEY 污染');

  // 端到端点击「将 v3.2.0 固定到酒馆脚本」：写库后清掉 SCRIPT_REF_KEY，且重启命中 hostScan.currentRef === overrideRef 自动清锁跳过自举
  let persistedTrees = [
    {
      type: 'script',
      id: 'import-script-1',
      name: '直链任务助手',
      enabled: true,
      content: "import 'https://fastly.jsdelivr.net/gh/yue-234/quest-assistant@v3.1.0/dist/quest-assistant.js';",
    },
  ];
  const envPersistE2E = makeRuntimeEnv({
    realPanel: true,
    storageInit: [['quest_helper_script_ref_v1', 'v3.2.0']],
    scriptId: 'import-script-1',
    getScriptTreesFn: ({ type }) => (type === 'global' ? persistedTrees : []),
    updateScriptTreesWithFn: async (updater, { type }) => {
      if (type === 'global') persistedTrees = updater(persistedTrees);
      return persistedTrees;
    },
    fetchHandler: async () => ({ ok: false, status: 503, text: async () => '' }),
  });
  vm.runInNewContext(builtDistCode, envPersistE2E.ctx);
  await envPersistE2E.hostWin.QuestHelperApp.open({ tab: 'settings' });
  await envPersistE2E.clock.advanceAsync(40);
  const persistDoc = envPersistE2E.createdNodes.get('quest-helper-studio').contentWindow.document;
  const persistBtnEl = persistDoc.querySelector('.qh-setting-ver-persist');
  assert.equal(persistBtnEl.hidden, false, '直链已切至与脚本库不同版本时应显示固定按钮');
  assert.equal(persistBtnEl.textContent, '将 v3.2.0 固定到酒馆脚本');
  persistBtnEl.click();
  await envPersistE2E.clock.advanceAsync(30);
  assert.match(persistedTrees[0].content, /@v3\.2\.0\/dist\/quest-assistant\.js/);
  assert.equal(envPersistE2E.lsMap.get('quest_helper_script_ref_v1'), '', '固定写回酒馆脚本后必须清空临时的 SCRIPT_REF_KEY');

  // 验证使用 { hidden: '' } 语法创建的顶栏徽章节点初始亦正确隐藏
  assert.equal(persistDoc.querySelector('.qh-tab-badge').hidden, true, 'el({ hidden: "" }) 创建的节点必须保持 hidden=true');

  // 兜底场景：写库后即便旧 iframe 未及执行回调，新脚本自带 @v3.2.0 启动时检测到 currentRef === overrideRef 亦须自动清锁且零联网自举
  const selfCleanTrees = [
    {
      type: 'script',
      id: 'import-script-1',
      name: '直链任务助手',
      enabled: true,
      content: "import 'https://fastly.jsdelivr.net/gh/yue-234/quest-assistant@v3.2.0/dist/quest-assistant.js';",
    },
  ];
  let redundantFetchCount = 0;
  const envSelfClean = makeRuntimeEnv({
    storageInit: [['quest_helper_script_ref_v1', 'v3.2.0']],
    scriptId: 'import-script-1',
    getScriptTreesFn: ({ type }) => (type === 'global' ? selfCleanTrees : []),
    fetchHandler: async () => {
      redundantFetchCount += 1;
      return { ok: false, status: 500, text: async () => '' };
    },
  });
  vm.runInNewContext(builtDistCode, envSelfClean.ctx);
  await envSelfClean.clock.advanceAsync(25);
  assert.equal(envSelfClean.lsMap.get('quest_helper_script_ref_v1'), '', 'hostScan.currentRef 与 overrideRef 一致时启动应自清锁');
  assert.equal(redundantFetchCount, 0, '自清锁后不得发起冗余 CDN 自举拉取');

  // 6g) 真实 panel.js 委托定制二/三级页流转、共享草稿、Escape 分级退出与关闭动画期防护
  const envCustE2E = makeRuntimeEnv({
    realPanel: true,
    fetchHandler: async () => ({ ok: false, status: 503, text: async () => '' }),
  });
  let e2eStat = {
    主角: { 名称: '测试冒险者' },
    命运点数: 260,
    世界: { 地点: '艾瑟嘉德', 时间: '复兴纪元488年-3月-15日' },
    事件: { 任务情报板: { 区域: '艾瑟嘉德', 区域键: '艾瑟嘉德', 列表: [] } },
  };
  envCustE2E.hostWin.SillyTavern = {
    getContext: () => ({
      chatId: 'cust-e2e-chat',
      chat: [{
        swipe_id: 0,
        variables: [{ stat_data: e2eStat }],
      }],
    }),
  };
  envCustE2E.hostWin.Mvu = {
    getMvuData: () => ({ stat_data: e2eStat }),
    replaceMvuData: (next) => {
      if (next && next.stat_data) e2eStat = next.stat_data;
    },
  };
  vm.runInNewContext(builtDistCode, envCustE2E.ctx);
  await envCustE2E.hostWin.QuestHelperApp.open({ tab: 'board' });
  await envCustE2E.clock.advanceAsync(40);
  const custDoc = envCustE2E.createdNodes.get('quest-helper-studio').contentWindow.document;
  const custRoot = custDoc.querySelector('.qh');
  const openCustBtn = custDoc.querySelector('.qh-focus-toggle');
  assert.ok(openCustBtn, '任务板页应渲染「委托定制」入口按钮');
  openCustBtn.click();
  assert.ok(custDoc.querySelector('.qh-spread--customize'), '点击后应进入委托定制二级页');

  const nodeText = (n) => (n ? `${n.textContent || ''}${(n.children || []).map(nodeText).join('')}` : '');
  // 在二级页输入未提交的关注方向草稿并切换大类草稿，随后进入三级页
  const focusInputEl = custDoc.querySelector('.qh-focus-input');
  focusInputEl.value = '潜入北港黑市';
  focusInputEl.dispatchEvent({ type: 'input' });
  custDoc.querySelectorAll('.qh-focus-mode')[1].click(); // 切换为「仅本次重扫」
  custDoc.querySelector('.qh-cust-group-card').querySelectorAll('.qh-cust-mode-btn')
    .find((b) => b.classList.contains('is-prefer'))
    .click(); // 制造未保存风格草稿
  custDoc.querySelector('.qh-cust-detail-entry').click();
  assert.ok(custDoc.querySelector('.qh-cust-micro-drawer'), '点击过程阻力明细入口应原地展开抽屉');
  assert.equal(custDoc.querySelector('.qh-cust-detail-entry').getAttribute('aria-expanded'), 'true', '展开后入口按钮应标记 aria-expanded=true');

  // 在原地抽屉点选关闭单个过程阻力词条，验证与当前页草稿实时同步
  const stealthChipBtn = custDoc.querySelector('.qh-page-right').querySelectorAll('.qh-cust-tag-chip')
    .find((n) => nodeText(n).includes('隐秘行动'));
  assert.ok(stealthChipBtn, '原地抽屉应渲染「隐秘行动」过程阻力芯片');
  stealthChipBtn.click();
  assert.equal(
    nodeText(custDoc.querySelector('.qh-page-right').querySelector('.qh-cust-count-badge')),
    '已启用 14/23',
    '默认纯正冒险（15/23）停用 1 项阻力后计数徽章应同步更新为 14/23',
  );

  // 关闭动画期（.qh-closing）按下 Escape 不得收起抽屉或退出定制页
  custRoot.classList.add('qh-closing');
  custDoc.dispatchEvent({ type: 'keydown', key: 'Escape' });
  assert.ok(custDoc.querySelector('.qh-cust-micro-drawer'), '.qh-closing 动画期按 Escape 不得收起过程阻力抽屉');
  custRoot.classList.remove('qh-closing');

  // 正常态展开抽屉时按 Escape：先原地收起阻力抽屉（非直接退回委托板）、保留关注方向与风格草稿，并恢复焦点到入口按钮
  custDoc.dispatchEvent({ type: 'keydown', key: 'Escape' });
  assert.equal(custDoc.querySelector('.qh-cust-micro-drawer'), null, 'Escape 应先收起原地过程阻力抽屉');
  assert.ok(custDoc.querySelector('.qh-spread--customize'), '收起抽屉后应仍停留在委托定制页');
  assert.equal(custDoc.querySelector('.qh-focus-input').value, '潜入北港黑市', '收起抽屉后关注方向输入草稿不得丢失');
  assert.equal(custDoc.querySelectorAll('.qh-focus-mode')[1].classList.contains('is-active'), true, '收起抽屉后模式草稿不得丢失');
  assert.match(nodeText(custDoc.querySelector('.qh-cust-topbar-pill')), /风格有未保存调整/, '抽屉内的风格变更草稿应保持有效');
  assert.match(nodeText(custDoc.querySelector('.qh-cust-detail-entry-sub')), /14\/23 项过程阻力（演出 9 \/ 博弈 5）/, '收起后入口副标题统计应即时反映修改');
  assert.equal(custDoc.activeElement, custDoc.querySelector('.qh-cust-detail-entry'), '收起抽屉后焦点应恢复到过程阻力入口按钮');

  // 再次点入口展开/收起，再按 Escape 退回委托板，验证逐级导航完整闭环
  custDoc.querySelector('.qh-cust-detail-entry').click();
  assert.ok(custDoc.querySelector('.qh-cust-micro-drawer'));
  custDoc.querySelector('.qh-cust-detail-entry').click();
  assert.equal(custDoc.querySelector('.qh-cust-micro-drawer'), null, '再次点击入口折叠条应原地收起抽屉');
  custDoc.dispatchEvent({ type: 'keydown', key: 'Escape' });
  assert.equal(custDoc.querySelector('.qh-spread--customize'), null, '抽屉收起后按 Escape 应退出定制页回到委托板');
  assert.ok(custDoc.querySelector('.qh-focus-toggle'), '退出定制页后应恢复委托板视图');

  // 6h) 真实 panel.js 自定义命名方案持久化（模拟浏览器刷新不重置）+ 导入导出 + 改名/两步删除闭环
  custDoc.querySelector('.qh-focus-toggle').click();
  custDoc.querySelector('.qh-cust-group-card').querySelectorAll('.qh-cust-mode-btn')
    .find((b) => b.classList.contains('is-prefer'))
    .click();
  custDoc.querySelector('.qh-cust-save-named-btn').click();
  const nameInpEl = custDoc.querySelector('.qh-cust-name-input');
  assert.ok(nameInpEl, '点击 + 存当前 后应展开命名输入框');
  nameInpEl.value = '黑市潜行流';
  nameInpEl.dispatchEvent({ type: 'input' });
  custDoc.querySelector('.qh-cust-name-confirm').click();
  assert.ok(envCustE2E.lsMap.get(QUEST_CUSTOM_PRESETS_STORAGE_KEY), '命名方案应立即持久化至浏览器 localStorage');
  assert.match(nodeText(custDoc.querySelector('.qh-cust-mypresets-list')), /黑市潜行流/);

  // 触发导出并校验导出 JSON 含方案名，切换 single ↔ all 模式，以及切换预设/恢复均衡时预览不滞留旧缓存
  custDoc.querySelector('.qh-cust-export-open-btn').click();
  const exportCode = custDoc.querySelector('.qh-cust-io-textarea').value;
  assert.match(exportCode, /"format":\s*"qa-quest-prefs-v1"/);
  assert.match(exportCode, /黑市潜行流/);
  const exportModeBtns = custDoc.querySelectorAll('.qh-cust-export-mode-btn');
  assert.equal(exportModeBtns.length, 2, '存在命名方案时应提供当前方案 / 全部命名方案切换按钮');
  exportModeBtns[1].click();
  assert.match(custDoc.querySelector('.qh-cust-io-textarea').value, /"presets":\s*\[/, '切换为全部命名方案时预览应即时切换为包结构');
  custDoc.querySelectorAll('.qh-cust-export-mode-btn')[0].click();
  assert.doesNotMatch(custDoc.querySelector('.qh-cust-io-textarea').value, /"presets":/, '切回当前方案应恢复单套结构');
  // 打开导出框期间点击「恢复全部均衡」，导出预览应立刻刷新而非残留旧方案
  custDoc.querySelector('.qh-cust-reset-btn').click();
  await envCustE2E.clock.advanceAsync(30);
  assert.doesNotMatch(custDoc.querySelector('.qh-cust-io-textarea').value, /黑市潜行流/, '恢复全部均衡后导出预览必须刷新同步');
  assert.match(custDoc.querySelector('.qh-cust-io-textarea').value, /全部均衡/, '重置后单套导出应采用当前草稿摘要「全部均衡」而非旧缓存');

  // 切换到导入弹窗：文件超 512KB 拦截、非法 JSON 报错保留、Escape 优先收起弹窗
  custDoc.querySelector('.qh-cust-import-open-btn').click();
  const fileInp = custDoc.querySelector('.qh-cust-import-file-input');
  assert.ok(fileInp, '导入框应渲染隐藏文件选择器');
  fileInp.files = [{ size: 600 * 1024, text: async () => '{}' }];
  fileInp.dispatchEvent({ type: 'change' });
  assert.match(nodeText(custDoc.querySelector('.qh-cust-io-error')), /512 KB/, '超过 512KB 的导入文件必须直接拦截提示');
  custDoc.querySelector('.qh-cust-io-textarea').value = '{"bad":1}';
  custDoc.querySelector('.qh-cust-import-submit').click();
  assert.match(nodeText(custDoc.querySelector('.qh-cust-io-error')), /未识别到有效的偏好配置字段/, '非法导入应显示清晰错误且保留弹窗');
  // 模拟导入弹窗打开时按 Escape 优先关闭弹窗而非直接退出定制页
  custDoc.dispatchEvent({ type: 'keydown', key: 'Escape' });
  assert.equal(custDoc.querySelector('.qh-cust-io-box'), null, 'Escape 应优先收起导入导出弹窗');
  assert.ok(custDoc.querySelector('.qh-spread--customize'), '收起小弹窗后仍应停留在定制页');

  // 测试 .json 文件异步读取导入与旧版中文键迁移，以及测试满 24 上限正序截断保留首套
  custDoc.querySelector('.qh-cust-import-open-btn').click();
  const fileInp2 = custDoc.querySelector('.qh-cust-import-file-input');
  fileInp2.files = [{
    size: 120,
    text: async () => JSON.stringify({
      名称: '旧版迁移流',
      配置: { 大类: { 战斗讨伐: '偏好', 生产营造: '常规', 探索护防: '常规', 悬疑博弈: '关闭' }, 禁用骨架: ['护送破局'], 禁用微词条: ['弱点破袭'] },
    }),
  }];
  fileInp2.dispatchEvent({ type: 'change' });
  await envCustE2E.clock.advanceAsync(20);
  assert.match(nodeText(custDoc.querySelector('.qh-cust-mypresets-list')), /旧版迁移流/, '通过 .json 文件导入的旧版别名配置应迁移成功并存入方案库');

  // 批量导入超过 24 套上限时应优先保留靠前条目（含第 1 套），丢弃超出上限的末位条目
  let seedMany = [];
  for (let i = 1; i <= 21; i += 1) {
    seedMany = upsertCustomQuestPreset(seedMany, { name: `占位${i}`, prefs: defaultQuestGenPrefs() }).list;
  }
  writeCustomQuestPresets((k, v) => envCustE2E.lsMap.set(k, v), seedMany); // 当前列表已有 21 套（剩余 3 个空槽）
  custDoc.querySelector('.qh-cust-import-open-btn').click();
  custDoc.querySelector('.qh-cust-io-textarea').value = JSON.stringify({
    format: 'qa-quest-prefs-v1',
    presets: [
      { name: '首套优先保留', prefs: { groups: { combat: 'prefer', craft: 'normal', explore: 'normal', mystery: 'off' } } },
      { name: '第二套保留', prefs: { groups: { combat: 'normal', craft: 'prefer', explore: 'normal', mystery: 'off' } } },
      { name: '第三套保留', prefs: { groups: { combat: 'normal', craft: 'normal', explore: 'prefer', mystery: 'off' } } },
      { name: '第四套越界丢弃', prefs: { groups: { combat: 'normal', craft: 'normal', explore: 'normal', mystery: 'prefer' } } },
    ],
  });
  custDoc.querySelector('.qh-cust-import-submit').click();
  const afterOverflowText = nodeText(custDoc.querySelector('.qh-cust-mypresets-list'));
  assert.match(afterOverflowText, /首套优先保留/, '超限批量导入时第 1 套必须优先保留');
  assert.doesNotMatch(afterOverflowText, /第四套越界丢弃/, '超限批量导入时越界的末位条目应被截断丢弃');
  // 还原仅保留「黑市潜行流」干净进入后续刷新检查
  writeCustomQuestPresets((k, v) => envCustE2E.lsMap.set(k, v), upsertCustomQuestPreset([], {
    name: '黑市潜行流',
    prefs: { groups: { combat: 'prefer', craft: 'normal', explore: 'normal', mystery: 'normal' } },
  }).list);

  // 再次打开导入粘贴另一套方案（带旧名迁移与多套验证）并保存为当前存档默认值
  custDoc.querySelector('.qh-cust-import-open-btn').click();
  const importedPayload = exportQuestPrefsBundle({
    name: '探索刷图流',
    prefs: {
      groups: { combat: 'normal', craft: 'prefer', explore: 'prefer', mystery: 'off' },
      disabledSkeletons: ['断后掩护'],
      disabledMicros: ['契约漏洞'],
    },
  });
  custDoc.querySelector('.qh-cust-io-textarea').value = importedPayload;
  custDoc.querySelector('.qh-cust-import-submit').click();
  assert.match(nodeText(custDoc.querySelector('.qh-cust-mypresets-list')), /探索刷图流/);
  custDoc.querySelector('.qh-cust-save-btn').click();
  await envCustE2E.clock.advanceAsync(30);
  assert.ok(envCustE2E.lsMap.get('quest_helper_gen_prefs_v1'), '保存风格偏好后应写入全局浏览器默认缓存');

  // 6i) 定制页「行动立场」三档切换（严禁跨会话写入 localStorage）+ 便捷重扫顺手保存未应用关注方向草稿防呆
  assert.ok(custDoc.querySelector('.qh-stance-switch'), '定制页左栏应渲染三档「行动立场」切换器');
  const underStanceBtn = custDoc.querySelectorAll('.qh-stance-btn').find((b) => b.classList.contains('is-underworld'));
  assert.ok(underStanceBtn, '应渲染「地下与反派」立场按钮');
  const lsBeforeStance = Array.from(envCustE2E.lsMap.entries()).sort();
  underStanceBtn.click();
  await envCustE2E.clock.advanceAsync(30);
  assert.equal(e2eStat.事件.任务情报板.行动立场, 'underworld', '点击「地下与反派」应写入当前存档 stat_data');
  assert.deepEqual(
    Array.from(envCustE2E.lsMap.entries()).sort(),
    lsBeforeStance,
    '切换行动立场不得改动任何 localStorage 键值',
  );
  const custFocusInp = custDoc.querySelector('.qh-focus-input');
  const custRescanBtn0 = custDoc.querySelector('.qh-cust-rescan-btn');
  assert.ok(custFocusInp && custRescanBtn0);
  assert.match(nodeText(custRescanBtn0), /立即重扫 · 100 FP/);
  // IME 组字态下点击便捷重扫或应用方向必须被拦截，不得写入未上屏拼音
  custFocusInp.dispatchEvent({ type: 'compositionstart' });
  custFocusInp.value = 'wanglingfashi';
  custFocusInp.dispatchEvent({ type: 'input' });
  custRescanBtn0.click();
  await envCustE2E.clock.advanceAsync(20);
  assert.equal(e2eStat.命运点数, 260, 'IME 组字态点击便捷重扫不得扣 FP');
  assert.equal(e2eStat.事件.任务情报板.待重扫, undefined, 'IME 组字态点击便捷重扫不得写入待重扫');
  assert.equal(e2eStat.事件.任务情报板.关注方向, undefined, 'IME 组字态点击便捷重扫不得写入未上屏拼音');
  custFocusInp.value = '亡灵法师黑市盗掘';
  custFocusInp.dispatchEvent({ type: 'compositionend' });
  assert.match(nodeText(custRescanBtn0), /保存方向并重扫 · 100 FP/, '输入方向草稿后便捷重扫按钮文案应实时切换');
  custDoc.querySelectorAll('.qh-focus-mode')[1].click(); // 切换为「仅本次重扫」
  const custRescanBtnReady = custDoc.querySelector('.qh-cust-rescan-btn');
  assert.match(nodeText(custRescanBtnReady), /保存方向并重扫 · 100 FP/);
  // 故意不点「应用方向」，直接点便捷重扫 -> 一次原子提交同时保存关注方向草稿与待重扫
  custRescanBtnReady.click();
  await envCustE2E.clock.advanceAsync(30);
  assert.equal(e2eStat.命运点数, 160, '便捷重扫应正常扣除 100 FP');
  assert.ok(e2eStat.事件.任务情报板.待重扫, '便捷重扫应成功写入待重扫');
  assert.deepEqual(JSON.parse(JSON.stringify(e2eStat.事件.任务情报板.关注方向)), {
    文本: '亡灵法师黑市盗掘',
    模式: 'once',
    消息数: '1',
    进度: '1',
  }, '直接点击便捷重扫必须顺手保存未应用的关注方向草稿与模式');
  assert.equal(e2eStat.事件.任务情报板.行动立场, 'underworld', '便捷重扫后当前存档行动立场不得丢失');
  const custToastEl = custDoc.querySelector('.qh-toast');
  if (custToastEl) {
    assert.match(nodeText(custToastEl), /已同步保存关注方向/, '直接点便捷重扫顺手保存草稿时 toast 应明确反馈已同步保存关注方向');
  }
  const custCancelRescanBtn = custDoc.querySelector('.qh-cust-rescan-btn');
  assert.match(nodeText(custCancelRescanBtn), /取消预约重扫/);
  custCancelRescanBtn.click();
  await envCustE2E.clock.advanceAsync(30);
  assert.equal(e2eStat.命运点数, 260, '定制页取消预约重扫应原路退还 100 FP');
  assert.equal(e2eStat.事件.任务情报板.待重扫, undefined);
  assert.deepEqual(JSON.parse(JSON.stringify(e2eStat.事件.任务情报板.关注方向)), {
    文本: '亡灵法师黑市盗掘',
    模式: 'once',
    消息数: '1',
    进度: '1',
  }, '取消预约重扫只退还 FP 与撤回待重扫，不撤回已顺手保存的关注方向');

  // 同一存档刷新后「行动立场: underworld」必须完好留存
  const envSameChatRefresh = makeRuntimeEnv({
    realPanel: true,
    storageInit: Array.from(envCustE2E.lsMap.entries()),
    fetchHandler: async () => ({ ok: false, status: 503, text: async () => '' }),
  });
  envSameChatRefresh.hostWin.SillyTavern = {
    getContext: () => ({
      chatId: 'cust-e2e-chat',
      chat: [{ variables: [{ stat_data: JSON.parse(JSON.stringify(e2eStat)) }] }],
    }),
  };
  vm.runInNewContext(builtDistCode, envSameChatRefresh.ctx);
  await envSameChatRefresh.hostWin.QuestHelperApp.open({ tab: 'board' });
  await envSameChatRefresh.clock.advanceAsync(30);
  const sameRefDoc = envSameChatRefresh.createdNodes.get('quest-helper-studio').contentWindow.document;
  sameRefDoc.querySelector('.qh-focus-toggle').click();
  assert.equal(
    sameRefDoc.querySelectorAll('.qh-stance-btn').find((b) => b.classList.contains('is-underworld'))?.classList.contains('is-active'),
    true,
    '同一存档刷新打开时应完整保留其已设置的「地下与反派」行动立场',
  );

  // 模拟浏览器 F5 刷新：仅共用同一份 lsMap 重新创建宿主环境运行脚本，验证全局默认偏好与自定义命名方案均完整留存，但「行动立场」绝不跨存档继承
  const refreshedLsMap = new Map(envCustE2E.lsMap);
  const envRefreshed = makeRuntimeEnv({
    realPanel: true,
    storageInit: Array.from(refreshedLsMap.entries()),
    fetchHandler: async () => ({ ok: false, status: 503, text: async () => '' }),
  });
  envRefreshed.hostWin.SillyTavern = {
    getContext: () => ({
      chatId: 'cust-e2e-fresh-chat',
      chat: [{
        variables: [{
          stat_data: {
            主角: { 名称: '测试冒险者' },
            世界: { 地点: '艾瑟嘉德', 时间: '复兴纪元488年-3月-15日' },
            事件: { 任务情报板: { 区域: '艾瑟嘉德', 区域键: '艾瑟嘉德', 任务列表: [] } },
          },
        }],
      }],
    }),
  };
  vm.runInNewContext(builtDistCode, envRefreshed.ctx);
  await envRefreshed.hostWin.QuestHelperApp.open({ tab: 'board' });
  await envRefreshed.clock.advanceAsync(40);
  const refDoc = envRefreshed.createdNodes.get('quest-helper-studio').contentWindow.document;
  refDoc.querySelector('.qh-focus-toggle').click();
  const refPresetListText = nodeText(refDoc.querySelector('.qh-cust-mypresets-list'));
  assert.match(refPresetListText, /黑市潜行流/, '刷新浏览器后自定义命名方案1须保留');
  assert.match(refPresetListText, /探索刷图流/, '刷新浏览器后自定义命名方案2须保留');
  const activeMyBtn = refDoc.querySelectorAll('.qh-cust-my-preset-btn').find((b) => b.classList.contains('is-active'));
  assert.equal(nodeText(activeMyBtn), '探索刷图流', '新聊天刷新打开应继承上次保存的浏览器全局默认偏好并亮起对应命名方案');
  const refStanceBtns = refDoc.querySelectorAll('.qh-stance-btn');
  assert.equal(
    refStanceBtns.find((b) => b.classList.contains('is-auto'))?.classList.contains('is-active'),
    true,
    '新存档刷新打开时行动立场必须保持默认「随人设自动」，绝不被上一个反派存档跨会话污染',
  );
  assert.equal(
    refStanceBtns.find((b) => b.classList.contains('is-underworld'))?.classList.contains('is-active'),
    false,
  );
  // 改名 + 两步删除验证
  refDoc.querySelector('.qh-cust-my-preset-rename').click();
  refDoc.querySelector('.qh-cust-name-input').value = '探索刷图改名版';
  refDoc.querySelector('.qh-cust-name-confirm').click();
  assert.match(nodeText(refDoc.querySelector('.qh-cust-mypresets-list')), /探索刷图改名版/);
  const findFirstDangerBtn = () => refDoc.querySelector('.qh-cust-mypreset-group').querySelectorAll('.qh-cust-my-preset-op')
    .find((b) => b.classList.contains('is-danger'));
  findFirstDangerBtn().click();
  assert.equal(nodeText(findFirstDangerBtn()), '删?', '第一次点删应进入确认态');
  findFirstDangerBtn().click();
  assert.doesNotMatch(nodeText(refDoc.querySelector('.qh-cust-mypresets-list')), /探索刷图改名版/, '二次点击确认删除后应移除方案并写回存储');
  envRefreshed.hostWin.QuestHelperApp?.stop();

  const panelCssRaw = readPanelCss();
  assert.match(panelCssRaw, /\.qh-setting-ver-actions\[hidden\][\s\S]*?display:\s*none/i);
  assert.match(panelCssRaw, /\.qh-setting-ver-adv-body\[hidden\][\s\S]*?display:\s*none/i);
  assert.match(panelCssRaw, /\.qh-setting-wb-compat-row\[hidden\][\s\S]*?display:\s*none/i);

  envCustE2E.hostWin.QuestHelperApp?.stop();
  envSelfClean.hostWin.QuestHelperApp?.stop();
  envPersistE2E.hostWin.QuestHelperApp?.stop();
  envDevChannel.hostWin.QuestHelperApp?.stop();
  envOutdatedCached.hostWin.QuestHelperApp?.stop();
  envPanelRecover.hostWin.QuestHelperApp?.stop();
  envPanelOfflineOutdated.hostWin.QuestHelperApp?.stop();
  envPanelMatched.hostWin.QuestHelperApp?.stop();
  envPanelPatch.hostWin.QuestHelperApp?.stop();
  envPanelConflict.hostWin.QuestHelperApp?.stop();
  envPanelOutdated.hostWin.QuestHelperApp?.stop();
  envMixed.hostWin.QuestHelperApp?.stop();
  envAll404.hostWin.QuestHelperApp?.stop();
  envHandoff.hostWin.QuestHelperApp?.stop();
});
