import {
  test,
  assert,
  fs,
  path,
  vm,
  __dirname,
  readPanelCss,
  ejsSource,
  renderEjs,
  assertCleanOutput,
  createMiniDom,
  WORLDBOOK_VERSION,
  stripQuestBackendTags,
  readState,
  setQuestGenPrefs,
  requestQuestRescan,
  hasPendingMaintenance,
  maintainQuestBoard,
  MOTION_PREFS,
  MOTION_PREF_KEY,
  normalizeMotionPref,
  readMotionEnabled,
  writeMotionEnabled,
  THEME_PREFS,
  THEME_PREF_KEY,
  normalizeThemePref,
  resolveTheme,
  readThemePref,
  writeThemePref,
  REWARD_DISPLAY_KEY,
  REWARD_DISPLAY_MODES,
  REWARD_SCALE_KEY,
  REWARD_SCALES,
  normalizeRewardDisplayMode,
  readRewardDisplayMode,
  writeRewardDisplayMode,
  normalizeRewardScale,
  readRewardScale,
  writeRewardScale,
  cleanRewardDisplayText,
  classifyRewardSlot,
  syncRewardScalePrefToBoard,
  mountFab,
  buildWorldbookJson,
  renderQuestCustomizeView,
  readRuntimeSources,
  readPanelSources,
  MICRO_ROLES,
  QUEST_PREF_VERSION,
  SKELETON_CATALOG,
  MICRO_CATALOG,
  PREF_PRESETS,
  QUEST_CUSTOM_PRESETS_LIMIT,
  defaultQuestGenPrefs,
  deleteCustomQuestPreset,
  exportQuestPrefsBundle,
  normalizeQuestGenPrefs,
  isMatchingQuestPrefs,
  serializeQuestGenPrefs,
  validateQuestGenPrefs,
  isMatchingPreset,
  parseImportedQuestPrefs,
  readCustomQuestPresets,
  readStoredQuestPrefs,
  upsertCustomQuestPreset,
  writeCustomQuestPresets,
  writeStoredQuestPrefs,
  hasChatPrefsSeeded,
  markChatPrefsSeeded,
} from '../helpers/env.mjs';

test('前端手记配置与牛皮书悬浮入口：motionPref、mountFab 丝带未读态、动效开关与样式红线', () => {
  const mem = new Map();
  const read = (k) => (mem.has(k) ? mem.get(k) : null);
  const write = (k, v) => mem.set(k, String(v));

  assert.equal(MOTION_PREF_KEY, 'quest_helper_motion_v1');
  assert.equal(normalizeMotionPref('off'), MOTION_PREFS.OFF);
  assert.equal(normalizeMotionPref('false'), MOTION_PREFS.OFF);
  assert.equal(normalizeMotionPref('0'), MOTION_PREFS.OFF);
  assert.equal(normalizeMotionPref('on'), MOTION_PREFS.ON);
  assert.equal(normalizeMotionPref('invalid'), MOTION_PREFS.ON);
  assert.equal(readMotionEnabled(read), true);
  assert.equal(writeMotionEnabled(write, false), false);
  assert.equal(mem.get(MOTION_PREF_KEY), 'off');
  assert.equal(readMotionEnabled(read), false);
  assert.equal(writeMotionEnabled(write, true), true);
  assert.equal(mem.get(MOTION_PREF_KEY), 'on');

  const doc = createMiniDom();
  doc.hidden = false;
  const winListeners = new Map();
  const win = {
    innerWidth: 1280,
    innerHeight: 800,
    localStorage: {
      getItem: (k) => (mem.has(k) ? mem.get(k) : null),
      setItem: (k, v) => mem.set(k, String(v)),
    },
    addEventListener(t, fn) {
      if (!winListeners.has(t)) winListeners.set(t, []);
      winListeners.get(t).push(fn);
    },
    removeEventListener(t, fn) {
      if (!winListeners.has(t)) return;
      winListeners.set(t, winListeners.get(t).filter((x) => x !== fn));
    },
  };
  let opened = 0;
  const fab = mountFab(doc, win, { onOpen: () => { opened += 1; } });
  const btn = doc.getElementById('quest-helper-fab');
  const styleEl = doc.getElementById('quest-helper-fab-style');
  assert.ok(btn, '应挂载 #quest-helper-fab');
  assert.ok(styleEl, '应挂载 #quest-helper-fab-style');
  assert.match(btn.innerHTML || '', /qh-fab-unread-dot/, '应渲染右上角未读红点');
  assert.doesNotMatch(btn.innerHTML || '', /qh-fab-ribbon/, '已移除常驻红色书签避免与未读红点混淆');

  fab.setUnread(true);
  assert.equal(btn.classList.contains('has-unread'), true);
  fab.setMotionEnabled(false);
  assert.equal(btn.classList.contains('is-no-motion'), true);
  fab.setTheme('dark');
  assert.equal(btn.classList.contains('is-theme-dark'), true);
  fab.setTheme('light');
  assert.equal(btn.classList.contains('is-theme-dark'), false);
  fab.setHidden(true);
  assert.equal(btn.classList.contains('is-hidden'), true);
  btn.dispatchEvent({ type: 'keydown', key: 'Enter', preventDefault() {} });
  assert.equal(opened, 1);
  fab.destroy();
  assert.equal(doc.getElementById('quest-helper-fab'), null);
  assert.equal(doc.getElementById('quest-helper-fab-style'), null);

  // 前端源码红线：零外链 CSS url()、零 UNN 残留、零后台骨架泄露、真 3D 透视且无死 preserve-3d
  const panelCss = readPanelCss();
  const panelJs = readPanelSources();
  const panelViewsJs = readPanelSources();
  assert.doesNotMatch(panelCss, /url\(\s*['"]?https?:/i, 'panel.css 不得依赖外部图片 URL');
  assert.doesNotMatch(panelCss, /qh-qbadge--race|transform-style:\s*preserve-3d/i);
  assert.match(panelCss, /perspective\(1200px\)/);
  assert.match(panelCss, /max-height:\s*540px.*orientation:\s*landscape/s);
  assert.doesNotMatch(panelJs, /isRace|⚡\s*多方竞速|⚡竞速/);
  assert.doesNotMatch(`${panelCss}\n${panelJs}\n${panelViewsJs}`, /UNNCore|unn-core-studio|unn-core-fab/);
});

test('暗色皮肤主题：themePref 归一化/持久化/系统解析与面板/FAB 暗色规则完整接入', () => {
  const mem = new Map();
  const read = (k) => (mem.has(k) ? mem.get(k) : null);
  const write = (k, v) => mem.set(k, String(v));

  assert.equal(THEME_PREF_KEY, 'quest_helper_theme_v1');
  assert.equal(normalizeThemePref(''), THEME_PREFS.LIGHT);
  assert.equal(normalizeThemePref('unknown'), THEME_PREFS.LIGHT);
  assert.equal(normalizeThemePref('DARK'), THEME_PREFS.DARK);
  assert.equal(normalizeThemePref('auto'), THEME_PREFS.AUTO);
  assert.equal(normalizeThemePref('system'), THEME_PREFS.AUTO);

  assert.equal(readThemePref(read), THEME_PREFS.LIGHT);
  assert.equal(writeThemePref(write, 'dark'), THEME_PREFS.DARK);
  assert.equal(mem.get(THEME_PREF_KEY), 'dark');
  assert.equal(readThemePref(read), THEME_PREFS.DARK);
  assert.equal(writeThemePref(write, 'auto'), THEME_PREFS.AUTO);
  assert.equal(readThemePref(read), THEME_PREFS.AUTO);

  assert.equal(resolveTheme('dark', () => ({ matches: false })), THEME_PREFS.DARK);
  assert.equal(resolveTheme('light', () => ({ matches: true })), THEME_PREFS.LIGHT);
  assert.equal(resolveTheme('auto', () => ({ matches: true })), THEME_PREFS.DARK);
  assert.equal(resolveTheme('auto', () => ({ matches: false })), THEME_PREFS.LIGHT);
  assert.equal(resolveTheme('auto', null), THEME_PREFS.LIGHT);

  const panelCss = readPanelCss();
  const panelJs = readPanelSources();
  const runtimeJs = readRuntimeSources();
  const fabJs = fs.readFileSync(path.join(__dirname, 'src/fab.js'), 'utf8');

  assert.match(panelCss, /\.qh\[data-theme="dark"\]/);
  assert.match(panelCss, /html\[data-qh-theme="dark"\]\s*\{\s*color-scheme:\s*dark;/);
  assert.match(panelCss, /\.qh\[data-theme="dark"\]\s+\.qh-clipping-card/);
  assert.match(panelCss, /\.qh\[data-theme="dark"\]\s+\.qh-receipts-slot/);
  assert.match(panelCss, /\.qh\[data-theme="dark"\]\s+\.qh-setting-choice/);
  assert.match(panelJs, /data-theme-pref/);
  assert.match(panelJs, /switchThemePref/);
  assert.match(runtimeJs, /onThemeChange/);
  assert.match(runtimeJs, /getThemePref/);
  assert.match(runtimeJs, /setThemePref/);
  assert.match(fabJs, /is-theme-dark/);
});

test('预期收益神秘品质盲盒：偏好持久化、后台备注清洗、八档品质识别与双端样式接入', () => {
  const mem = new Map();
  const read = (k) => (mem.has(k) ? mem.get(k) : null);
  const write = (k, v) => mem.set(k, String(v));

  assert.equal(REWARD_DISPLAY_KEY, 'quest_helper_reward_display_v1');
  assert.equal(normalizeRewardDisplayMode(''), REWARD_DISPLAY_MODES.MYSTERY);
  assert.equal(normalizeRewardDisplayMode('mystery'), REWARD_DISPLAY_MODES.MYSTERY);
  assert.equal(normalizeRewardDisplayMode('detail'), REWARD_DISPLAY_MODES.DETAIL);
  assert.equal(normalizeRewardDisplayMode('full'), REWARD_DISPLAY_MODES.DETAIL);
  assert.equal(readRewardDisplayMode(read), REWARD_DISPLAY_MODES.MYSTERY);
  assert.equal(writeRewardDisplayMode(write, 'detail'), REWARD_DISPLAY_MODES.DETAIL);
  assert.equal(mem.get(REWARD_DISPLAY_KEY), 'detail');
  assert.equal(readRewardDisplayMode(read), REWARD_DISPLAY_MODES.DETAIL);

  assert.equal(cleanRewardDisplayText('史诗级海雾凝萃核心（核心层+1档） ×1'), '史诗级海雾凝萃核心 ×1');
  assert.equal(cleanRewardDisplayText('稀有级魔导法杖 ×1'), '稀有级魔导法杖 ×1');

  assert.equal(classifyRewardSlot('唯一级星穹残片 ×1').tier, 'unique');
  assert.equal(classifyRewardSlot('唯一级星穹残片 ×1').label, '唯一');
  assert.equal(classifyRewardSlot('优良级护符（含稀有微粒与唯一编号） ×1').tier, 'uncommon');
  assert.equal(classifyRewardSlot('普通级魔药（传说中配方） ×2').tier, 'common');
  assert.equal(classifyRewardSlot('神话级圣杯 ×1').tier, 'mythic');
  assert.equal(classifyRewardSlot('传说级潮汐罗盘 ×1').tier, 'legendary');
  assert.equal(classifyRewardSlot('史诗级海雾凝萃核心（核心层+1档） ×1').tier, 'epic');
  assert.equal(classifyRewardSlot('稀有级魔导法杖 ×1').tier, 'rare');
  assert.equal(classifyRewardSlot('优良级冰抗/水抗药剂 ×4').tier, 'uncommon');
  assert.equal(classifyRewardSlot('精良船长披风 ×1').label, '精良');
  assert.equal(classifyRewardSlot('85000Z 帝冕币（或等值金狮商会票据）').tier, 'currency');
  assert.equal(classifyRewardSlot('捕雾者行会中级通行徽记 ×1').label, '凭证');
  assert.equal(classifyRewardSlot('雾晶港海上商团基础声望').label, '声望');
  assert.equal(classifyRewardSlot('神秘遗物 ×1', { slot: 1, category: '剧情任务', rank: 'A' }).tier, 'epic');
  assert.equal(classifyRewardSlot('神秘遗物 ×1', { slot: 1, category: '剧情任务', rank: 'S' }).tier, 'legendary');
  assert.equal(classifyRewardSlot('神秘遗物 ×1', { slot: 1, category: '剧情任务', rank: 'A', rewardScale: 'generous' }).tier, 'legendary');
  assert.equal(classifyRewardSlot('神秘遗物 ×1', { slot: 1, category: '剧情任务', rank: 'S', rewardScale: 'generous' }).tier, 'mythic');
  assert.equal(classifyRewardSlot('神秘遗物 ×1', { slot: 1, category: '本地主线', rank: 'A' }).tier, 'epic');
  assert.equal(classifyRewardSlot('神秘战利品 ×1', { slot: 1, category: '支线任务', rank: 'B' }).tier, 'rare');
  assert.equal(classifyRewardSlot('神秘战利品 ×1', { slot: 1, category: '支线任务', rank: 'S' }).tier, 'rare');
  assert.equal(classifyRewardSlot('基础补给包 ×2', { slot: 9, category: '剧情任务', rank: 'C', totalSlots: 10 }).tier, 'common');
  assert.equal(classifyRewardSlot('基础补给包 ×2', { slot: 6, category: '剧情任务', rank: 'C', totalSlots: 6 }).tier, 'common');

  const panelCss = readPanelCss();
  const panelJs = readPanelSources();
  const panelViewsJs = readPanelSources();
  assert.match(panelCss, /\.qh-quest-reward-grid\.is-mystery/);
  assert.match(panelCss, /\.qh-mystery-slot\.is-tier-unique/);
  assert.match(panelCss, /\.qh\[data-theme="dark"\]\s+\.qh-mystery-slot\.is-tier-unique/);
  assert.match(panelCss, /--qh-tier-border:\s*#5ac5af;/);
  assert.match(panelCss, /--qh-tier-border:\s*#f2464a;/);
  assert.match(panelCss, /--qh-tier-border:\s*#f4b330;/);
  assert.match(panelCss, /--qh-tier-border:\s*#be80f4;/);
  assert.match(panelCss, /--qh-tier-border:\s*#7b95dd;/);
  assert.match(panelCss, /--qh-tier-border:\s*#64ab6d;/);
  assert.match(panelCss, /--qh-tier-border:\s*#e4d1b0;/);
  assert.doesNotMatch(panelCss, /\.qh-quest-edit-toggle/);
  assert.match(panelCss, /grid-template-columns:\s*repeat\(3,\s*minmax\(0,\s*1fr\)\)/);
  assert.match(panelJs, /data-reward-display/);
  assert.match(panelJs, /data-edit-mode/);
  assert.doesNotMatch(panelJs, /✎ 修改收益|✎ 修改/);
  assert.doesNotMatch(panelViewsJs, /✎ 修改模式/);
  assert.match(panelViewsJs, /qh-mystery-slot/);
  assert.match(panelViewsJs, /qh-mystery-revealed/);

  // 方案 A：世界书接取协议防止 /任务列表 奖励与 <task_info> 提前泄出具体物件名
  const dual = buildWorldbookJson(ejsSource, WORLDBOOK_VERSION);
  const plotIdle = renderEjs({ 世界: { 地点: '雾晶港', 时间: '488年-6月-12日' }, 事件: {} }, { source: dual.entries['0'].content });
  const updateIdle = renderEjs({ 世界: { 地点: '雾晶港', 时间: '488年-6月-12日' }, 事件: {} }, { source: dual.entries['1'].content });
  assert.match(plotIdle, /`<task_info>` 奖励栏只写明面定额货币、`摘要` 已公开报酬或品质概括，不提前列出未兑现的具体物品/);
  assert.match(updateIdle, /`奖励` 只写明面定额货币、`摘要` 已公开报酬及「另含对应品质额外收获」，不得提前写入其余未兑现 `\[□\]` 非货币项的名称或品类/);
});

test('委托定制：21 骨架 × 23 微词条双端一致、解耦分开校验、旧名自动兼容与本地播种', () => {
  // 1) 校验世界书注入产物（_qa + 20-skeletons-micros.js）与 src/questPrefs.js 的 21 骨架 & 23 微词条元数据 100% 对齐
  const bundleLineMatch = ejsSource.match(/\/\/\s*@data-end\r?\n([^\n]*const\s+_qa=[^\n]+)/);
  assert.ok(bundleLineMatch, '任务助手-世界书.ejs 应包含编译注入的 _qa bundle');
  const wbSkSrc = fs.readFileSync(path.join(__dirname, 'worldbook/20-skeletons-micros.js'), 'utf8');
  const wbCatalog = JSON.parse(new vm.Script(`${bundleLineMatch[1]}\n${wbSkSrc}\nJSON.stringify({ skeletons: _skeletonDefs, micros: _microDefs })`).runInNewContext({}));
  assert.equal(wbCatalog.skeletons.length, 21, '世界书骨架总数应为 21');
  assert.equal(wbCatalog.micros.length, 23, '世界书微词条总数应为 23');
  assert.equal(SKELETON_CATALOG.length, 21);
  assert.equal(MICRO_CATALOG.length, 23);

  const byTag = (a, b) => a.tag.localeCompare(b.tag, 'zh-CN');
  assert.deepEqual(
    SKELETON_CATALOG.map((s) => ({
      tag: s.tag,
      group: s.group,
      scope: s.scope,
      aftershockHost: s.aftershockHost,
      incompatMicros: [...(s.incompatMicros || [])].sort(),
    })).sort(byTag),
    wbCatalog.skeletons.map((s) => ({
      tag: s.tag,
      group: s.group,
      scope: s.scope,
      aftershockHost: s.aftershockHost,
      incompatMicros: [...(s.incompatMicros || [])].sort(),
    })).sort(byTag),
    '前端骨架目录（含 incompatMicros）须与世界书保持完全同步',
  );
  assert.deepEqual(
    MICRO_CATALOG.map((m) => ({ tag: m.tag, group: m.group, role: m.role, phase: m.phase, mutex: [...(m.mutex || [])].sort() })).sort(byTag),
    wbCatalog.micros.map((m) => ({ tag: m.tag, group: m.group, role: m.role, phase: m.phase, mutex: [...(m.mutex || [])].sort() })).sort(byTag),
    '前端微词条目录（含 role）须与世界书保持完全同步',
  );
  assert.equal(MICRO_CATALOG.filter((m) => m.role === MICRO_ROLES.PERFORMANCE).length, 11, '演出型微词条应为 11 个');
  assert.equal(MICRO_CATALOG.filter((m) => m.role === MICRO_ROLES.TACTICAL).length, 12, '博弈型微词条应为 12 个');

  // 验证全部骨架 incompatMicros 与微词条 mutex 引用均存在，且微词条 mutex 双向对称
  const wbSkTags = new Set(wbCatalog.skeletons.map((s) => s.tag));
  const wbMcMap = new Map(wbCatalog.micros.map((m) => [m.tag, m]));
  for (const s of wbCatalog.skeletons) {
    assert.ok(wbSkTags.has(s.tag));
    for (const badM of s.incompatMicros || []) {
      assert.ok(wbMcMap.has(badM), `骨架 [${s.tag}] 引用了不存在的微词条 [${badM}]`);
    }
  }
  for (const m of wbCatalog.micros) {
    for (const peerTag of m.mutex || []) {
      const peer = wbMcMap.get(peerTag);
      assert.ok(peer, `微词条 [${m.tag}] 的 mutex 引用了不存在的条目 [${peerTag}]`);
      assert.ok((peer.mutex || []).includes(m.tag), `微词条 [${m.tag}] <-> [${peerTag}] 的 mutex 必须双向对称`);
    }
  }

  // 确认战斗/生产骨架与微词条不含反回潮禁用词，且新增微词条 plotDesc 不内含中文分号
  for (const s of wbCatalog.skeletons) {
    if (s.group === 'combat' || s.group === 'craft') {
      assert.doesNotMatch(`${s.genDesc} ${s.beatDesc}`, /玩家|须|则|加戏|暴走|秒杀|攻关|试运行|前摇|重打|严禁/, `骨架 [${s.tag}] 不应含反回潮/口语词`);
    }
  }
  for (const m of wbCatalog.micros) {
    assert.doesNotMatch(`${m.genDesc} ${m.plotDesc} ${m.updDesc}`, /玩家|须|加戏|暴走|秒杀|攻关|试运行|前摇|重打|严禁|活口|散灵|灵植/, `微词条 [${m.tag}] 不应含禁用词`);
    assert.doesNotMatch(m.plotDesc, /；/, `微词条 [${m.tag}] 的 plotDesc 不应内含中文分号`);
  }

  // 2) 分开合法性校验 + 解耦独立性：骨架大类>=2、跨城/本地各>=2；微词条独立于主类off，且最少6个、跨2阶段、防死锁
  const onlyOneGroup = { groups: { combat: 'prefer', craft: 'off', explore: 'off', mystery: 'off' } };
  const res1 = validateQuestGenPrefs(onlyOneGroup);
  assert.equal(res1.ok, false);
  assert.match(res1.error, /主轴骨架校验未通过/);
  assert.doesNotMatch(res1.error, /余震/);

  const onlyMysteryAndCraft = {
    groups: { combat: 'off', craft: 'normal', explore: 'off', mystery: 'normal' },
    disabledSkeletons: ['打造试制', '工程修筑', '重振产业', '活体驯养', '悬疑反转', '阵营调停', '骗局反制', '违约追讨', '拼图寻踪'], // 仅剩 珍稀采集(craft) + 旧案重查(mystery) -> 2 大类 2 骨架 ok
  };
  assert.equal(validateQuestGenPrefs(onlyMysteryAndCraft).ok, true);
  const lowLocal = {
    ...onlyMysteryAndCraft,
    disabledSkeletons: [...onlyMysteryAndCraft.disabledSkeletons, '旧案重查'],
  };
  const resLowLocal = validateQuestGenPrefs(lowLocal);
  assert.equal(resLowLocal.ok, false);
  assert.match(resLowLocal.error, /主轴骨架校验未通过/);

  // 微词条仅剩 2 个或 5 个时应被单独拦截（底线升级为总数 ≥ 10 且演/博各 ≥ 5）
  const onlyTwoMicros = {
    groups: { combat: 'normal', craft: 'off', explore: 'normal', mystery: 'off' },
    disabledMicros: MICRO_CATALOG.filter((m) => m.tag !== '攻打弱点' && m.tag !== '资源调度').map((m) => m.tag),
  };
  const resTwoMicros = validateQuestGenPrefs(onlyTwoMicros);
  assert.equal(resTwoMicros.ok, false);
  assert.match(resTwoMicros.error, /微词条校验未通过：正交微词条至少保留 10 个（当前 2 个，演出 1 \/ 博弈 1）/);

  const onlyFiveMicros = {
    groups: { combat: 'normal', craft: 'off', explore: 'normal', mystery: 'off' },
    disabledMicros: MICRO_CATALOG.slice(5).map((m) => m.tag),
  };
  const resFiveMicros = validateQuestGenPrefs(onlyFiveMicros);
  assert.equal(resFiveMicros.ok, false);
  assert.match(resFiveMicros.error, /微词条校验未通过：正交微词条至少保留 10 个（当前 5 个/);

  // 即使关闭生产与悬疑大类，只要独立勾选满 5 演出 + 5 博弈（跨阶段且跨城兼容），同样允许通过（彻底解耦）
  const decoupledTenMicros = {
    groups: { combat: 'normal', craft: 'off', explore: 'normal', mystery: 'off' },
    disabledMicros: MICRO_CATALOG
      .filter((m) => ![
        '成品验收', '现场调试', '严防破损', '遵守禁忌', '收尾清理',
        '现场加工', '严守工序', '隐秘行动', '活捉审问', '核实真伪',
      ].includes(m.tag))
      .map((m) => m.tag),
  };
  assert.equal(validateQuestGenPrefs(decoupledTenMicros).ok, true, '关闭生产与悬疑大类后，独立勾选满 5 演 + 5 博跨阶段兼容微词条应可通过');

  // 仅保留 1 阶段词条（当前 23 词条单阶段最多 8 条，直接由底线 ≥10 拦截）
  const noPhaseSplit = {
    groups: { combat: 'normal', craft: 'normal', explore: 'off', mystery: 'off' },
    disabledMicros: MICRO_CATALOG.filter((m) => m.phase !== 'span').map((m) => m.tag),
  };
  const resPhase = validateQuestGenPrefs(noPhaseSplit);
  assert.equal(resPhase.ok, false);
  assert.match(resPhase.error, /微词条校验未通过/);

  // 2.5) 旧版标签名自动映射与隐藏剥离兼容（含原料保真/原料完好合并至严防破损）
  const legacyPrefNorm = normalizeQuestGenPrefs({
    大类: { 战斗讨伐: 'prefer', 生产营造: 'off', 探索护防: 'normal', 悬疑交涉: 'off' },
    禁用骨架: ['正面讨伐', '稀材采猎'],
    禁用微词条: ['弱点破袭', '善后稳控', '舆论声誉', '原料保真', '原料完好', '隐蔽潜入'],
  });
  assert.equal(legacyPrefNorm.groups.combat, 'prefer');
  assert.deepEqual(legacyPrefNorm.disabledSkeletons, ['正面强攻', '珍稀采集']);
  assert.deepEqual(legacyPrefNorm.disabledMicros, ['攻打弱点', '收尾清理', '舆论掌控', '严防破损', '隐秘行动']);
  assert.equal(stripQuestBackendTags('【正面讨伐】[弱点破袭][原料保真] 清理矿洞'), '清理矿洞');
  assert.equal(stripQuestBackendTags('【围点打援】[坚守阵地][舆论掌控][隐蔽潜入] 截击商道'), '截击商道');

  // 3) setQuestGenPrefs 写入与默认清理 + readState 解析
  const baseStat = { 世界: { 地点: '风车镇', 时间: '复兴纪元488年-6月-1日' }, 事件: {} };
  const actionCraft = PREF_PRESETS.find((p) => p.key === 'action_craft').prefs;
  const saved = setQuestGenPrefs(baseStat, actionCraft);
  assert.ok(!saved.error, '战斗+生产爽刷预设应通过校验');
  assert.deepEqual(saved.stat['事件']['任务情报板']['生成偏好'], {
    版本: QUEST_PREF_VERSION,
    大类: { combat: 'prefer', craft: 'prefer', explore: 'off', mystery: 'off' },
    禁用骨架: ['断后掩护', '重振产业'],
    禁用微词条: ['严守工序', '资源调度', '主次取舍', '核实真伪', '平衡势力', '舆论掌控', '契约漏洞'],
  });
  for (const preset of PREF_PRESETS) {
    assert.equal(validateQuestGenPrefs(preset.prefs).ok, true, `预设 [${preset.label}] 必须通过合法性校验`);
  }
  const reorderedAc = {
    ...actionCraft,
    disabledSkeletons: [...actionCraft.disabledSkeletons].reverse(),
    disabledMicros: [...actionCraft.disabledMicros].reverse(),
  };
  assert.equal(isMatchingPreset(reorderedAc, 'action_craft'), true, '先启后停重排顺序时，isMatchingPreset 仍应按集合相等匹配高亮');
  const stWithPrefs = readState(saved.stat);
  assert.equal(stWithPrefs.questBoard.hasCustomPrefs, true);
  assert.match(stWithPrefs.questBoard.genPrefsSummary, /偏好战斗对抗/);
  assert.match(stWithPrefs.questBoard.genPrefsSummary, /关悬疑交涉/);

  const reset = setQuestGenPrefs(saved.stat, defaultQuestGenPrefs());
  assert.equal(Object.prototype.hasOwnProperty.call(reset.stat['事件']['任务情报板'], '生成偏好'), false, '恢复全部均衡应删掉生成偏好键');
  assert.equal(readState(reset.stat).questBoard.hasCustomPrefs, false);

  const badSet = setQuestGenPrefs(baseStat, onlyOneGroup);
  assert.ok(badSet.error);

  // 4) localStorage 读写 + 非法拦截 + 空对象容错 + maintainQuestBoard 单次播种（不覆盖显式恢复默认）
  const store = new Map();
  const readSt = (k) => store.get(k) || '';
  const writeSt = (k, v) => { if (!v) store.delete(k); else store.set(k, String(v)); };
  assert.equal(writeStoredQuestPrefs(writeSt, onlyOneGroup), false, '非法偏好不应写入 localStorage');
  assert.equal(writeStoredQuestPrefs(writeSt, actionCraft), true);
  assert.equal(readStoredQuestPrefs(readSt).groups.combat, 'prefer');
  assert.equal(hasChatPrefsSeeded(readSt, 'chat_1'), false);

  const seedTarget = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-6月-1日' },
    事件: { 任务情报板: { 区域键: '风车镇', 区域: '风车镇', 列表: [{ id: 'q1', 类别: '支线任务', 等级: 'D', 标题: '送盐', 预期收益: ['金币 ×10'] }] } },
  };
  assert.equal(hasPendingMaintenance(seedTarget, { defaultGenPrefs: actionCraft, seedGenPrefs: true }), true);
  const emptyObjTarget = JSON.parse(JSON.stringify(seedTarget));
  emptyObjTarget['事件']['任务情报板']['生成偏好'] = {};
  assert.equal(hasPendingMaintenance(emptyObjTarget, { defaultGenPrefs: actionCraft, seedGenPrefs: true }), true, '空 {} 不应阻塞首次播种');
  const seededMaint = maintainQuestBoard(seedTarget, { defaultGenPrefs: actionCraft, seedGenPrefs: true });
  assert.equal(seededMaint.stat['事件']['任务情报板']['生成偏好']['大类'].mystery, 'off');
  markChatPrefsSeeded(writeSt, 'chat_1');
  assert.equal(hasChatPrefsSeeded(readSt, 'chat_1'), true);
  // 显式恢复默认且 seedGenPrefs=false 时，不会被默认模板重新覆写回来
  const explicitReset = setQuestGenPrefs(seededMaint.stat, defaultQuestGenPrefs()).stat;
  assert.equal(hasPendingMaintenance(explicitReset, { defaultGenPrefs: actionCraft, seedGenPrefs: false }), false);

  // 5) requestQuestRescan 可选附带 genPrefs 写入（覆盖旧有偏好），且不传 genPrefs 时保留既有偏好
  const hardcoreMystery = PREF_PRESETS.find((p) => p.key === 'hardcore_mystery').prefs;
  const rescanBase = { ...seededMaint.stat, 命运点数: 300 };
  const keepRescanRes = requestQuestRescan(rescanBase, 1, 2);
  assert.ok(!keepRescanRes.error, keepRescanRes.error);
  assert.equal(keepRescanRes.stat['事件']['任务情报板']['生成偏好']['大类'].mystery, 'off');
  const rescanRes = requestQuestRescan(
    rescanBase,
    1,
    2,
    { genPrefs: hardcoreMystery },
  );
  assert.ok(!rescanRes.error);
  assert.equal(rescanRes.stat['事件']['任务情报板']['生成偏好']['大类'].mystery, 'prefer');
  assert.equal(rescanRes.stat['事件']['任务情报板']['生成偏好']['大类'].combat, 'normal');
});

test('EJS 风格偏好轮盘：战斗生产加权、禁用悬疑防阴谋锚点、隐藏余震豁免与无定制零增量', () => {
  const updateSrc = ejsSource.replace("const _wbRole = 'all';", "const _wbRole = 'update';").replace('// @role all', '// @role update');
  const plotSrc = ejsSource.replace("const _wbRole = 'all';", "const _wbRole = 'plot';").replace('// @role all', '// @role plot');

  // 1) 常规停留轮次：即使配置了 生成偏好，非 _qbNeedGen 回合也 +0 额外字符
  const idleDefault = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-6月-12日' },
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        余波: { 风车镇: ['[绿]【海港繁忙】贸易畅通。'] },
        列表: [
          { id: 'q1', 类别: '剧情任务', 等级: 'B', 标题: '常规剧情', 方式: '委托', 预期收益: ['a', 'b', 'c', 'd', 'e', 'f'] },
          { id: 'q2', 类别: '本地主线', 等级: 'C', 标题: '常规主线', 方式: '委托', 预期收益: ['a', 'b', 'c'] },
          { id: 'q3', 类别: '支线任务', 等级: 'D', 标题: '常规支线一', 方式: '委托', 预期收益: ['a', 'b'] },
          { id: 'q4', 类别: '支线任务', 等级: 'D', 标题: '常规支线二', 方式: '委托', 预期收益: ['a', 'b'] },
        ],
      },
    },
  };
  const idleCustom = JSON.parse(JSON.stringify(idleDefault));
  idleCustom.事件.任务情报板.生成偏好 = { 版本: QUEST_PREF_VERSION, 大类: { combat: 'prefer', craft: 'prefer', explore: 'normal', mystery: 'off' } };
  assert.equal(renderEjs(idleCustom, { source: updateSrc }), renderEjs(idleDefault, { source: updateSrc }));
  assert.equal(renderEjs(idleCustom, { source: plotSrc }), renderEjs(idleDefault, { source: plotSrc }));

  // 2) 生成期（init）关闭悬疑交涉 + 偏好战斗/生产：绝不抽取悬疑类骨架；且允许用户单独启用的战术微词条参与抽取并触发反阴谋锚定
  const customInit = {
    世界: { 地点: '铁炉堡', 时间: '复兴纪元488年-6月-12日-12:00' },
    事件: {
      任务情报板: {
        生成偏好: {
          版本: QUEST_PREF_VERSION,
          大类: { combat: 'prefer', craft: 'prefer', explore: 'normal', mystery: 'off' },
        },
      },
    },
  };
  const outCustom = renderEjs(customInit, { source: updateSrc });
  assertCleanOutput(outCustom, 'custom-gen-init');
  const recLine = outCustom.split(/\r?\n/).find((l) => l.includes('骨架与词条:')) || '';
  assert.ok(recLine, '应输出骨架与词条推荐行');
  for (const mystTag of ['悬疑反转', '骗局反制', '违约追讨', '拼图寻踪', '旧案重查', '阵营调停']) {
    assert.equal(recLine.includes(`【${mystTag}】`), false, `关闭悬疑交涉后不应推荐【${mystTag}】`);
  }
  assert.match(outCustom, /委托风格偏好: 偏好「战斗对抗、生产建造」（本地主线已优先推荐；支线任务优先安排 1~2 条贴合该风格的直接委托）；当前已关闭悬疑交涉，本轮新建的本地委托与支线按明面目标直截了当推进，没有实证时按寻常事故、利益或冲突处理，禁止擅自改写为雇主骗局、幕后黑手或连环查案/);
  assert.doesNotMatch(outCustom, /玩家|加戏|暴走|秒杀|攻关|试运行|前摇|重打|严禁|活口/);

  // 2.2) 旧名在板任务走 EJS 运行时兼容（_activeSkeletonSet/_extractMicroTags/_usedSkeletonTags），与 prefer+全禁同组骨架不自相矛盾、宿主白名单过滤校验
  const legacyRuntimeStat = {
    世界: { 地点: '铁炉堡', 时间: '复兴纪元488年-6月-12日-12:00' },
    任务列表: { 古道押运: { 状态: '进行中', 进展: '[6月-12日] 已出发' } },
    事件: {
      任务情报板: {
        区域键: '铁炉堡',
        区域: '铁炉堡',
        生成偏好: {
          版本: QUEST_PREF_VERSION,
          大类: { combat: 'normal', craft: 'normal', explore: 'normal', mystery: 'prefer' },
          禁用骨架: ['悬疑反转', '骗局反制', '违约追讨', '拼图寻踪', '旧案重查', '阵营调停'],
        },
        列表: [
          { id: 'q_old1', 类别: '本地主线', 等级: 'C', 标题: '古道押运', 方式: '委托', 真相: '【护送破局】[弱点破袭][原料保真] 运送娇贵晶体。', 预期收益: ['a', 'b', 'c'] },
        ],
      },
    },
  };
  const legacyPlotOut = renderEjs(legacyRuntimeStat, { source: plotSrc });
  const legacyUpdOut = renderEjs(legacyRuntimeStat, { source: updateSrc });
  assert.match(legacyPlotOut, /【护送突围】/, '旧名【护送破局】应被世界书自动映射为【护送突围】节拍');
  assert.match(legacyPlotOut, /\[攻打弱点\][\s\S]*\[严防破损\]/, '旧微词条 [弱点破袭][原料保真] 应映射到 [攻打弱点] 与 [严防破损]');
  assert.match(legacyUpdOut, /当前保留任务已占骨架：【护送突围】/, 'refill 时旧骨架名应正确归并记入已占骨架避免重复抽签');
  assert.doesNotMatch(legacyUpdOut, /偏好「悬疑交涉」/, '虽设 mystery=prefer 但全禁悬疑骨架时，不应再自相矛盾输出「偏好悬疑交涉」');
  assert.match(legacyUpdOut, /当前已关闭悬疑交涉，本轮新建的本地委托与支线/);
  assert.doesNotMatch(legacyUpdOut, /查访交涉/, '全禁悬疑骨架时支线引导也不应自相矛盾出现「查访交涉」');
  const dirtyCraftOffStat = {
    世界: { 地点: '铁炉堡', 时间: '复兴纪元488年-6月-12日-12:00' },
    事件: {
      任务情报板: {
        生成偏好: {
          版本: QUEST_PREF_VERSION,
          大类: { combat: 'normal', craft: 'normal', explore: 'normal', mystery: 'off' },
          禁用骨架: ['珍稀采集', '打造试制', '工程修筑', '活体驯养', '重振产业', '灾变探索', '护送突围', '异常处置', '多方竞速', '协同守防'],
        },
      },
    },
  };
  const dirtyCraftOffOut = renderEjs(dirtyCraftOffStat, { source: updateSrc });
  assert.doesNotMatch(dirtyCraftOffOut, /素材采集|工坊打造|短途探索/, '组模式未标 off 但组内骨架全被停用时，支线引导应同步省略对应类别');
  // 关闭 craft 大类时，稀缺伏笔槽宿主名单只保留启用大类宿主（不含 打造试制 等）
  const noCraftStat = {
    世界: { 地点: '铁炉堡', 时间: '复兴纪元488年-6月-12日-12:00' },
    事件: { 任务情报板: { 生成偏好: { 版本: QUEST_PREF_VERSION, 大类: { combat: 'normal', craft: 'off', explore: 'normal', mystery: 'off' } } } },
  };
  const noCraftUpd = renderEjs(noCraftStat, { source: updateSrc });
  const fuseLine = noCraftUpd.split(/\r?\n/).find((l) => l.includes('稀缺伏笔槽（')) || '';
  assert.ok(fuseLine.includes('【正面强攻】'));
  assert.equal(fuseLine.includes('【打造试制】'), false, '关闭生产建造大类后，稀缺伏笔槽可用宿主列表不应列出停用大类的骨架');

  // 2.5) 解耦测试：关闭悬疑大类同时单独启用「隐秘行动」等少量微词条，验证确实可以混搭抽出并输出语义锚定
  const decoupledMicroStat = {
    世界: { 地点: '铁炉堡', 时间: '复兴纪元488年-6月-14日-12:00' },
    事件: {
      任务情报板: {
        生成偏好: {
          版本: QUEST_PREF_VERSION,
          大类: { combat: 'prefer', craft: 'off', explore: 'normal', mystery: 'off' },
          禁用微词条: MICRO_CATALOG.filter((m) => !['隐秘行动', '攻打弱点', '坚守阵地', '利用地形', '连续作战', '活捉审问'].includes(m.tag)).map((m) => m.tag),
        },
      },
    },
  };
  let seenTacticMicroWhenMysteryOff = false;
  let seenAnchorClause = false;
  for (let d = 1; d <= 30; d += 1) {
    decoupledMicroStat.世界.时间 = `复兴纪元488年-6月-${((d - 1) % 28) + 1}日-12:00`;
    decoupledMicroStat.世界.地点 = `铁炉堡-${d}`;
    const outDecoupled = renderEjs(decoupledMicroStat, { source: updateSrc });
    const dRec = outDecoupled.split(/\r?\n/).find((l) => l.includes('骨架与词条:')) || '';
    if (/\[(隐秘行动|活捉审问)\]/.test(dRec)) {
      seenTacticMicroWhenMysteryOff = true;
      if (outDecoupled.includes('其中的侦察或交涉微词条仅作为明面行动手法') || outDecoupled.includes('其中保留的侦察或交涉微词条仅作为明面行动手法')) {
        seenAnchorClause = true;
      }
    }
  }
  assert.equal(seenTacticMicroWhenMysteryOff, true, '关闭悬疑交涉大类时，未禁用的战术微词条仍应能被正常抽入其他骨架');
  assert.equal(seenAnchorClause, true, '抽入侦察或交涉微词条时，关闭悬疑提示词须同步附上语义锚定句');

  // 3) 多区域/多日抽签验证：开启战斗+生产偏好时，战斗/生产骨架确实高频入选
  const hitCombatOrCraft = [];
  for (let d = 1; d <= 12; d += 1) {
    const st = {
      世界: { 地点: '铁炉堡', 时间: `复兴纪元488年-6月-${d}日-12:00` },
      事件: { 任务情报板: { 生成偏好: { 版本: QUEST_PREF_VERSION, 大类: { combat: 'prefer', craft: 'prefer', explore: 'normal', mystery: 'off' } } } },
    };
    const line = renderEjs(st, { source: updateSrc }).split(/\r?\n/).find((l) => l.includes('骨架与词条:')) || '';
    if (/【正面强攻】|【悬赏狩猎】|【围点打援】|【断后掩护】|【斩首行动】|【珍稀采集】|【打造试制】|【工程修筑】|【活体驯养】|【重振产业】/.test(line)) {
      hitCombatOrCraft.push(d);
    }
  }
  assert.ok(hitCombatOrCraft.length >= 10, `12 轮内偏好战斗/生产至少应有 10 轮命中，实际 ${hitCombatOrCraft.length}`);

  // 4) 隐藏余震不可取消与极端兜底：即使关闭悬疑反转，已在板【假象余震二段】照常渲染悬疑反转节拍；极端仅剩悬疑组时余震宿主照常兜底
  const aftershockStage2Stat = {
    世界: { 地点: '铁炉堡', 时间: '复兴纪元488年-6月-12日-12:00' },
    任务列表: { 残缺魔核的来历: { 状态: '进行中', 进展: '[6月-12日] 正在追查矿洞旧账' } },
    事件: {
      任务情报板: {
        区域键: '铁炉堡',
        区域: '铁炉堡',
        生成偏好: { 版本: QUEST_PREF_VERSION, 大类: { combat: 'prefer', craft: 'prefer', explore: 'normal', mystery: 'off' } },
        列表: [
          { id: 'q_as2', 类别: '本地主线', 等级: 'B', 标题: '残缺魔核的来历', 方式: '调查', 真相: '【假象余震二段】矿脉封蜡被暗中替换。', 预期收益: ['a', 'b', 'c'] },
        ],
      },
    },
  };
  const as2Plot = renderEjs(aftershockStage2Stat, { source: plotSrc });
  assert.match(as2Plot, /【悬疑反转】/, '已触发的隐藏余震二段不受玩家关闭悬疑交涉影响');

  const extremeMysteryOnly = {
    世界: { 地点: '铁炉堡', 时间: '复兴纪元488年-6月-12日-12:00' },
    事件: {
      任务情报板: {
        生成偏好: { 版本: QUEST_PREF_VERSION, 大类: { combat: 'off', craft: 'off', explore: 'off', mystery: 'normal' } },
      },
    },
  };
  const extremeOut = renderEjs(extremeMysteryOnly, { source: updateSrc });
  assert.match(extremeOut, /稀缺伏笔槽[^\n]*本轮优先宿主参考：【/, '极端情况下隐藏余震槽仍能兜底选出具体宿主而不崩溃');
  assert.match(extremeOut, /稀缺伏笔槽推荐宿主除外/, '极端停用大类被隐藏宿主兜底选中时不应与停用声明冲突');

  // 5) 禁止越界回退微词条 + mystery:off 时【假象余震二段】在生成期亦得显式豁免
  const disabledAllMicrosInit = {
    世界: { 地点: '铁炉堡', 时间: '复兴纪元488年-6月-12日-12:00' },
    事件: {
      任务情报板: {
        生成偏好: {
          版本: QUEST_PREF_VERSION,
          大类: { combat: 'normal', craft: 'normal', explore: 'normal', mystery: 'off' },
          禁用微词条: MICRO_CATALOG.map((m) => m.tag),
        },
      },
    },
  };
  const noMicroOut = renderEjs(disabledAllMicrosInit, { source: updateSrc });
  const noMicroRecLine = noMicroOut.split(/\r?\n/).find((l) => l.includes('骨架与词条:')) || '';
  assert.ok(noMicroRecLine, '全禁微词条时仍应产出骨架推荐行');
  for (const m of MICRO_CATALOG) {
    assert.equal(noMicroRecLine.includes(`[${m.tag}]`), false, `全部禁用微词条时不应越界回退抽回 [${m.tag}]`);
  }

  const refillWithAs2 = {
    世界: { 地点: '铁炉堡', 时间: '复兴纪元488年-6月-12日-12:00' },
    任务列表: { 残缺魔核的来历: { 状态: '进行中', 进展: '[6月-12日] 正在追查矿洞旧账' } },
    事件: {
      任务情报板: {
        区域键: '铁炉堡',
        区域: '铁炉堡',
        生成偏好: { 版本: QUEST_PREF_VERSION, 大类: { combat: 'prefer', craft: 'prefer', explore: 'normal', mystery: 'off' } },
        列表: [
          { id: 'q_as2', 类别: '本地主线', 等级: 'B', 标题: '残缺魔核的来历', 方式: '调查', 真相: '【假象余震二段】矿脉封蜡被暗中替换。', 预期收益: ['a', 'b', 'c'] },
        ],
      },
    },
  };
  const refillAs2Out = renderEjs(refillWithAs2, { source: updateSrc });
  assert.match(refillAs2Out, /正在推进的【假象余震二段】与因果引爆追查除外/, '补空生成遇到在板二段时应在禁悬疑句末豁免二段追查');

  // 6) 同时停用悬疑与其他大类时两句都要输出；tier1 仅 1 个跨城骨架时应从 tier2 补足第 2 个
  const offCraftAndMystery = {
    世界: { 地点: '铁炉堡', 时间: '复兴纪元488年-6月-12日-12:00' },
    事件: {
      任务情报板: {
        生成偏好: { 版本: QUEST_PREF_VERSION, 大类: { combat: 'normal', craft: 'off', explore: 'normal', mystery: 'off' } },
      },
    },
  };
  const bothOffOut = renderEjs(offCraftAndMystery, { source: updateSrc });
  assert.match(bothOffOut, /当前已关闭悬疑交涉/, '应输出关闭悬疑防阴谋句');
  assert.match(bothOffOut, /当前已停用「生产建造」主轴风格/, '同时关闭其他大类时也应明确声明已停用该风格');
  assert.doesNotMatch(bothOffOut, /素材采集|工坊打造/, '停用生产建造时支线说明不应再引导素材采集与工坊打造');
  assert.match(bothOffOut, /均衡涵盖正面强攻与日常跑腿/);

  const tier1SinglePlusTier2 = {
    世界: { 地点: '铁炉堡', 时间: '复兴纪元488年-6月-12日-12:00' },
    事件: {
      任务情报板: {
        生成偏好: {
          版本: QUEST_PREF_VERSION,
          大类: { combat: 'normal', craft: 'off', explore: 'off', mystery: 'normal' },
          禁用骨架: ['围点打援', '断后掩护', '悬赏狩猎', '斩首行动', '阵营调停', '拼图寻踪', '旧案重查', '骗局反制', '违约追讨'],
          禁用微词条: MICRO_CATALOG.filter((m) => m.tag !== '资源调度' && m.tag !== '主次取舍').map((m) => m.tag),
        },
      },
    },
  };
  const tier2Out = renderEjs(tier1SinglePlusTier2, { source: updateSrc });
  const tier2RecLine = tier2Out.split(/\r?\n/).find((l) => l.includes('本轮本地主线推荐')) || '';
  assert.match(tier2RecLine, /【正面强攻】/);
  assert.match(tier2RecLine, /【悬疑反转】/, 'tier1 仅有 1 个带合法微词条骨架时应从 tier2 补足 2 个合法本地骨架');

  // 7) 预设配方深度迎合推荐组合：爽刷双 prefer 轮转（1战+1产）、off 组微词条自动降权、硬核推理支线查访与高亲和配对
  const acPreset = PREF_PRESETS.find((p) => p.key === 'action_craft').prefs;
  const paPreset = PREF_PRESETS.find((p) => p.key === 'pure_adventure').prefs;
  const hmPreset = PREF_PRESETS.find((p) => p.key === 'hardcore_mystery').prefs;

  let bothCombatAndCraftStoryHits = 0;
  for (let d = 1; d <= 12; d += 1) {
    const out = renderEjs({
      世界: { 地点: '铁炉堡', 时间: `复兴纪元488年-7月-${d}日-12:00` },
      事件: { 任务情报板: { 生成偏好: serializeQuestGenPrefs(acPreset) } },
    }, { source: updateSrc });
    const rec = out.split(/\r?\n/).find((l) => l.includes('骨架与词条:')) || '';
    const storyPart = rec.split('｜本轮本地主线推荐')[0] || '';
    const hasCombatSk = /【(正面强攻|悬赏狩猎|围点打援|斩首行动)】/.test(storyPart);
    const hasCraftSk = /【(珍稀采集|打造试制|工程修筑|活体驯养)】/.test(storyPart);
    if (hasCombatSk && hasCraftSk) bothCombatAndCraftStoryHits += 1;
    for (const banSk of ['断后掩护', '重振产业', '灾变探索', '护送突围', '异常处置', '多方竞速', '协同守防', '悬疑反转']) {
      assert.equal(rec.includes(`【${banSk}】`), false, `爽刷预设不应抽到【${banSk}】`);
    }
    for (const banMc of acPreset.disabledMicros) {
      assert.equal(rec.includes(`[${banMc}]`), false, `爽刷预设不应抽到 [${banMc}]`);
    }
    assert.match(out, /不生硬美化或改写成误会/);
  }
  assert.ok(bothCombatAndCraftStoryHits >= 6, `战斗+生产爽刷下多 prefer 轮转应频繁同轮出 1 战斗 + 1 生产（当前 ${bothCombatAndCraftStoryHits}/12）`);

  let paDisallowedMicrosHits = 0;
  let unprunedOffMysteryMicros = 0;
  let unprunedTotalMicros = 0;
  for (let d = 1; d <= 12; d += 1) {
    const paOut = renderEjs({
      世界: { 地点: '风车镇', 时间: `复兴纪元488年-7月-${d}日-12:00` },
      事件: { 任务情报板: { 生成偏好: serializeQuestGenPrefs(paPreset) } },
    }, { source: updateSrc });
    const paRec = paOut.split(/\r?\n/).find((l) => l.includes('骨架与词条:')) || '';
    if (/\[(核实真伪|平衡势力|舆论掌控|契约漏洞|成品验收|现场加工|严守工序|现场调试)\]/.test(paRec)) paDisallowedMicrosHits += 1;
    assert.equal(paRec.includes('【重振产业】'), false, '纯正冒险预设不应抽到【重振产业】');
    assert.equal(paRec.includes('【打造试制】'), false, '纯正冒险预设不应抽到【打造试制】');
    assert.equal(paRec.includes('【工程修筑】'), false, '纯正冒险预设不应抽到【工程修筑】');
    assert.match(paOut, /素材采集/, '纯正冒险保留珍稀采集时支线应含素材采集');
    assert.doesNotMatch(paOut, /工坊打造/, '纯正冒险关闭打造试制/工程修筑/重振产业后支线不应再引导工坊打造');

    // 即便手动全开 23 微词条且 mystery=off，推荐引擎自动压低 off 组权重（不乱入大量交涉权谋词条）
    const unprunedOut = renderEjs({
      世界: { 地点: '风车镇', 时间: `复兴纪元488年-7月-${d}日-12:00` },
      事件: { 任务情报板: { 生成偏好: { 版本: QUEST_PREF_VERSION, 大类: { combat: 'normal', craft: 'normal', explore: 'normal', mystery: 'off' } } } },
    }, { source: updateSrc });
    const uRec = unprunedOut.split(/\r?\n/).find((l) => l.includes('骨架与词条:')) || '';
    const allM = uRec.match(/\[[^\]]+\]/g) || [];
    unprunedTotalMicros += allM.length;
    unprunedOffMysteryMicros += allM.filter((t) => /\[(核实真伪|隐秘行动|平衡势力|活捉审问|舆论掌控|契约漏洞)\]/.test(t)).length;
  }
  assert.equal(paDisallowedMicrosHits, 0, '纯正冒险预设绝不应推荐已停用的权谋文书词条');
  assert.ok(
    unprunedOffMysteryMicros <= Math.max(4, Math.floor(unprunedTotalMicros * 0.12)),
    `mystery=off 且全开微词条时，off 组自动降权后占比应极低（当前 ${unprunedOffMysteryMicros}/${unprunedTotalMicros}）`,
  );

  let hmMysterySkCount = 0;
  let hmMysteryMicroCount = 0;
  let hmTotalMicroCount = 0;
  for (let d = 1; d <= 12; d += 1) {
    const hmOut = renderEjs({
      世界: { 地点: '白霜城', 时间: `复兴纪元488年-7月-${d}日-12:00` },
      事件: { 任务情报板: { 生成偏好: serializeQuestGenPrefs(hmPreset) } },
    }, { source: updateSrc });
    assert.match(hmOut, /查访交涉/, '硬核推理交涉预设开启时，支线引导应包含「查访交涉」');
    const hmRec = hmOut.split(/\r?\n/).find((l) => l.includes('骨架与词条:')) || '';
    for (const banSk of hmPreset.disabledSkeletons) {
      assert.equal(hmRec.includes(`【${banSk}】`), false, `硬核推理预设不应抽到【${banSk}】`);
    }
    const skMatches = hmRec.match(/【[^】]+】/g) || [];
    hmMysterySkCount += skMatches.filter((t) => /【(悬疑反转|骗局反制|违约追讨|拼图寻踪|旧案重查|阵营调停)】/.test(t)).length;
    const mcMatches = hmRec.match(/\[[^\]]+\]/g) || [];
    hmTotalMicroCount += mcMatches.length;
    hmMysteryMicroCount += mcMatches.filter((t) => /\[(核实真伪|隐秘行动|平衡势力|活捉审问|舆论掌控|契约漏洞)\]/.test(t)).length;
  }
  assert.ok(hmMysterySkCount >= 12, `硬核推理交涉 12 轮共 24 槽内推理骨架应占明显优势（当前 ${hmMysterySkCount}/24）`);
  // 剧情任务实行 1 演出 + 1 博弈后，6 个 mystery 博弈词条每条剧情最多占 1 槽，总占比应保持领先（≥ 38%）
  assert.ok(hmMysteryMicroCount >= Math.floor(hmTotalMicroCount * 0.38), `硬核推理交涉抽出的侦察交涉词条应占比领先（当前 ${hmMysteryMicroCount}/${hmTotalMicroCount}）`);

  // 8) 全部均衡（默认 normal）下悬疑类骨架与微词条权重整体降为 0.25，60 轮采样内命中率显著低于原均衡占比
  let balMysterySk = 0;
  let balTotalSk = 0;
  let balMysteryMc = 0;
  let balTotalMc = 0;
  for (let i = 1; i <= 60; i += 1) {
    const out = renderEjs({
      世界: { 地点: `均衡抽样城${i}`, 时间: `复兴纪元488年-8月-${((i - 1) % 28) + 1}日-12:00` },
      事件: {},
    }, { source: updateSrc });
    const rec = out.split(/\r?\n/).find((l) => l.includes('骨架与词条:')) || '';
    const mainRec = (rec.split('本轮本地主线推荐：')[1] || '').split('（推荐骨架为中立结构')[0] || '';
    const sks = mainRec.match(/【[^】]+】/g) || [];
    const mcs = mainRec.match(/\[[^\]]+\]/g) || [];
    balTotalSk += sks.length;
    balMysterySk += sks.filter((t) => /【(悬疑反转|骗局反制|违约追讨|拼图寻踪|旧案重查|阵营调停)】/.test(t)).length;
    balTotalMc += mcs.length;
    balMysteryMc += mcs.filter((t) => /\[(核实真伪|隐秘行动|平衡势力|活捉审问|舆论掌控|契约漏洞)\]/.test(t)).length;
  }
  assert.equal(balTotalSk, 120, '60 轮默认均衡采样应稳定输出 120 个本地主线骨架槽');
  assert.ok(balMysterySk <= 22, `均衡态悬疑骨架降权 0.25 后占比应显著受控（理论约 10%，当前 ${balMysterySk}/${balTotalSk}）`);
  assert.ok(balMysteryMc <= 18, `均衡态悬疑微词条降权 0.25 后占比应显著受控（理论约 5%~8%，当前 ${balMysteryMc}/${balTotalMc}）`);

  // 9) 前端全局存储默认采用「纯正冒险（关阴谋）」，显式保存「全部均衡」后读回全部均衡不反弹
  const freshStorage = new Map();
  const readFresh = (k) => freshStorage.get(k) || '';
  const writeFresh = (k, v) => { freshStorage.set(k, v); };
  assert.deepEqual(readStoredQuestPrefs(readFresh), paPreset, '未保存过全局偏好时前端默认应返回纯正冒险预设');
  assert.equal(writeStoredQuestPrefs(writeFresh, defaultQuestGenPrefs()), true, '应允许显式持久化全部均衡偏好');
  assert.deepEqual(readStoredQuestPrefs(readFresh), defaultQuestGenPrefs(), '玩家主动保存全部均衡后读回不得被弹回纯正冒险');
});

test('委托定制二级页与宽幅三级页 DOM 交互：PC双栏与手机单页、预设切换、计数角标与底部校验拦截', () => {
  const prevDoc = globalThis.document;
  const makeNode = (tag) => {
    const listeners = new Map();
    const attrs = new Map();
    const clsSet = new Set();
    const syncClass = (n) => {
      n.className = Array.from(clsSet).join(' ');
    };
    const node = {
      tagName: String(tag).toUpperCase(),
      children: [],
      dataset: {},
      style: {},
      className: '',
      textContent: '',
      value: '',
      disabled: false,
      hidden: false,
      classList: {
        add: (...xs) => { xs.forEach((x) => clsSet.add(x)); syncClass(node); },
        remove: (...xs) => { xs.forEach((x) => clsSet.delete(x)); syncClass(node); },
        toggle: (x, f) => {
          const on = typeof f === 'boolean' ? f : !clsSet.has(x);
          if (on) clsSet.add(x); else clsSet.delete(x);
          syncClass(node);
          return on;
        },
        contains: (x) => clsSet.has(x),
      },
      setAttribute(k, v) {
        attrs.set(k, String(v));
        if (k === 'class') {
          clsSet.clear();
          String(v).split(/\s+/).filter(Boolean).forEach((c) => clsSet.add(c));
          node.className = Array.from(clsSet).join(' ');
        } else if (k === 'disabled') {
          node.disabled = true;
        } else if (k === 'hidden') {
          node.hidden = true;
        } else if (k === 'value') {
          node.value = String(v);
        }
      },
      getAttribute: (k) => attrs.get(k) ?? null,
      append(...xs) {
        for (const x of xs) {
          if (x === null || x === undefined || x === false) continue;
          if (typeof x === 'string') node.children.push({ tagName: '#TEXT', textContent: x, children: [], classList: { contains: () => false } });
          else node.children.push(x);
        }
      },
      appendChild(c) {
        node.append(c);
        return c;
      },
      addEventListener(type, fn) {
        const arr = listeners.get(type) || [];
        arr.push(fn);
        listeners.set(type, arr);
      },
      click() {
        if (node.disabled) return;
        for (const fn of listeners.get('click') || []) fn({ target: node, currentTarget: node, preventDefault() {} });
      },
    };
    Object.defineProperty(node, 'className', {
      get: () => Array.from(clsSet).join(' '),
      set: (v) => {
        clsSet.clear();
        String(v || '').split(/\s+/).filter(Boolean).forEach((c) => clsSet.add(c));
      },
      enumerable: true,
    });
    return node;
  };
  const walk = (n, fn) => { fn(n); for (const c of n.children || []) walk(c, fn); };
  const findAll = (n, pred) => { const out = []; walk(n, (x) => { if (pred(x)) out.push(x); }); return out; };
  const collectText = (n) => `${n.textContent || ''}${(n.children || []).map(collectText).join('')}`;
  globalThis.document = {
    createElement: (t) => makeNode(t),
    createTextNode: (s) => ({ tagName: '#TEXT', textContent: String(s), children: [], classList: { contains: () => false } }),
  };
  try {
    let draft = defaultQuestGenPrefs();
    let detailOpen = false;
    let savedResult = null;
    let backed = false;
    let backedDetail = false;
    let focusSaved = null;

    // 1) 二级页渲染：关注方向 + 4 大风格分组卡 + 词条明细入口（不含内嵌 44 枚芯片）
    const pcLevel2Tree = renderQuestCustomizeView({
      focus: { text: '魔物巢穴', mode: 'long', active: true },
      savedPrefs: defaultQuestGenPrefs(),
      draftPrefs: draft,
      prefsDetailOpen: false,
      hasUnsavedPrefs: false,
      compact: false,
      onBack: () => { backed = true; },
      onFocusSave: (t, m) => { focusSaved = { t, m }; },
      onApplyPreset: (p) => { draft = normalizeQuestGenPrefs(p); },
      onToggleDetail: () => { detailOpen = !detailOpen; },
    });

    const level2Text = collectText(pcLevel2Tree);
    assert.doesNotMatch(level2Text, /余震/, '前端定制二级页绝不能出现任何「余震」字样');
    assert.equal(findAll(pcLevel2Tree, (n) => n.classList.contains('qh-spread--customize')).length, 1, 'PC 二级页应渲染双页布局');
    assert.equal(findAll(pcLevel2Tree, (n) => n.classList.contains('qh-cust-group-card')).length, 4, '二级页应展示 4 大风格分组卡');
    assert.equal(findAll(pcLevel2Tree, (n) => n.classList.contains('qh-cust-tag-chip')).length, 0, '二级页不再内嵌折叠词条芯片，改由入口跳转三级页');
    assert.match(level2Text, /当前启用 21\/21 主轴骨架 · 23\/23 微词条（演出 11 \/ 博弈 12）/);
    findAll(pcLevel2Tree, (n) => n.classList.contains('qh-focus-save'))[0].click();
    assert.deepEqual(focusSaved, { t: '魔物巢穴', m: 'long' });
    findAll(pcLevel2Tree, (n) => n.classList.contains('qh-cust-detail-entry'))[0].click();
    assert.equal(detailOpen, true, '点击词条明细入口应切换到三级页');
    findAll(pcLevel2Tree, (n) => n.classList.contains('qh-cust-back-btn'))[0].click();
    assert.equal(backed, true, '二级页返回按钮应触发返回委托板');

    // 2) PC 宽幅三级页渲染：左栏 21 骨架、右栏 23 微词条、顶部内置 4 套一键预设与保存栏、返回上一级入口
    const pcDetailTree = renderQuestCustomizeView({
      focus: { text: '魔物巢穴', mode: 'long', active: true },
      savedPrefs: defaultQuestGenPrefs(),
      draftPrefs: draft,
      prefsDetailOpen: true,
      hasUnsavedPrefs: true,
      compact: false,
      onBackDetail: () => { backedDetail = true; },
      onUpdateDraftPrefs: (p) => { draft = p; },
      onApplyPreset: (p) => { draft = normalizeQuestGenPrefs(p); },
      onSavePrefs: (p) => { savedResult = p; },
    });

    const fullText = collectText(pcDetailTree);
    assert.doesNotMatch(fullText, /余震/, '前端定制三级页绝不能出现任何「余震」字样');
    assert.equal(findAll(pcDetailTree, (n) => n.classList.contains('qh-spread--cust-detail')).length, 1, 'PC 三级页应渲染宽幅左右双栏');
    assert.equal(findAll(pcDetailTree, (n) => n.classList.contains('qh-cust-detail-toolbar')).length, 1, '三级页顶部应有预设与操作工具栏');
    assert.equal(findAll(pcDetailTree, (n) => n.classList.contains('qh-cust-preset-btn')).length, 4, '三级页顶部应内置 4 套一键预设');
    assert.match(fullText, /← 返回上一级/);
    const leftCol = findAll(pcDetailTree, (n) => n.classList.contains('qh-page-left'))[0];
    const rightCol = findAll(pcDetailTree, (n) => n.classList.contains('qh-page-right'))[0];
    const leftBadge = findAll(leftCol, (n) => n.classList.contains('qh-cust-count-badge'))[0];
    const rightBadge = findAll(rightCol, (n) => n.classList.contains('qh-cust-count-badge'))[0];
    assert.equal(collectText(leftBadge), '已启用 21/21');
    assert.equal(leftBadge.classList.contains('is-warn'), false);
    assert.equal(collectText(rightBadge), '已启用 23/23');
    assert.equal(rightBadge.classList.contains('is-warn'), false);
    const resetBtnDirty = findAll(pcDetailTree, (n) => n.classList.contains('qh-cust-reset-btn'))[0];
    assert.equal(resetBtnDirty.disabled, false, '有未保存调整时「恢复全部均衡」按钮不应禁用');
    const pcCleanLevel2ResetBtn = findAll(pcLevel2Tree, (n) => n.classList.contains('qh-cust-reset-btn'))[0];
    assert.equal(pcCleanLevel2ResetBtn.disabled, true, '默认均衡且无未保存调整时「恢复全部均衡」按钮应禁用');
    const leftChips = findAll(leftCol, (n) => n.classList.contains('qh-cust-tag-chip'));
    const rightChips = findAll(rightCol, (n) => n.classList.contains('qh-cust-tag-chip'));
    assert.equal(leftChips.length, 21, '三级页左栏应展示全部 21 个主轴骨架');
    assert.equal(rightChips.length, 23, '三级页右栏应展示全部 23 个正交微词条');
    const chipNodes = findAll(pcDetailTree, (n) => n.classList.contains('qh-cust-tag-chip'));
    assert.equal(chipNodes.length, 44, '三级页共应展示 21 骨架 + 23 微词条 = 44 枚词条芯片');
    const renderedChipNames = new Set(
      chipNodes.map((n) => collectText(findAll(n, (c) => c.classList.contains('qh-cust-tag-name'))[0])),
    );
    const expectedChipNames = new Set([...SKELETON_CATALOG.map((s) => s.tag), ...MICRO_CATALOG.map((m) => m.tag)]);
    assert.deepEqual(Array.from(renderedChipNames).sort(), Array.from(expectedChipNames).sort(), '全部 44 枚芯片名须与 21 骨架 + 23 微词条精确一对一匹配');
    assert.match(fullText, /战斗对抗.*生产建造.*探索守防.*悬疑交涉/);
    assert.match(fullText, /侦察与交涉词条/);

    // 禁用 1 骨架 + 2 微词条时，二级页大类卡片角标只统计骨架（「已停 1 骨架」），入口副标题精准统计启用数
    const badgeTestTree = renderQuestCustomizeView({
      savedPrefs: defaultQuestGenPrefs(),
      draftPrefs: {
        groups: { combat: 'normal', craft: 'normal', explore: 'normal', mystery: 'normal' },
        disabledSkeletons: ['正面强攻'],
        disabledMicros: ['攻打弱点', '连续作战'],
      },
      prefsDetailOpen: false,
    });
    const badgeText = collectText(badgeTestTree);
    assert.match(badgeText, /已停 1 骨架/);
    assert.doesNotMatch(badgeText, /已停 [23]/);
    assert.match(badgeText, /当前启用 20\/21 主轴骨架 · 21\/23 微词条（演出 9 \/ 博弈 12）/);

    // 在三级页内点击「← 返回上一级」、切换预设、点击保存
    findAll(pcDetailTree, (n) => n.classList.contains('qh-cust-detail-back-btn'))[0].click();
    assert.equal(backedDetail, true, '三级页「← 返回上一级」应触发返回二级页回调');
    findAll(pcDetailTree, (n) => n.classList.contains('qh-cust-preset-btn'))[1].click();
    assert.equal(draft.groups.combat, 'prefer');
    assert.equal(draft.groups.mystery, 'off');
    findAll(pcDetailTree, (n) => n.classList.contains('qh-cust-save-btn'))[0].click();
    assert.ok(savedResult, '三级页应支持直接点击保存风格偏好');

    // 触发大类 off 时：1) 对应分组的微词条仍保持独立可单选且不被 disabled；2) 单点明细骨架芯片只点亮被点击骨架
    let toggleDraft = {
      groups: { combat: 'off', craft: 'normal', explore: 'normal', mystery: 'off' },
      disabledSkeletons: [],
      disabledMicros: [],
    };
    const offGroupTree = renderQuestCustomizeView({
      savedPrefs: defaultQuestGenPrefs(),
      draftPrefs: toggleDraft,
      prefsDetailOpen: true,
      compact: false,
      onUpdateDraftPrefs: (p) => { toggleDraft = p; },
    });
    const stealthChip = findAll(offGroupTree, (n) => n.classList.contains('qh-cust-tag-chip'))
      .find((n) => collectText(n).includes('隐秘行动'));
    assert.ok(stealthChip);
    assert.equal(stealthChip.disabled, false, '关闭悬疑交涉大类时，「隐秘行动」微词条芯片不应被禁用');
    stealthChip.click();
    assert.equal(toggleDraft.disabledMicros.includes('隐秘行动'), true, '点击「隐秘行动」应独立切换其启用状态');

    const combatChip = findAll(offGroupTree, (n) => n.classList.contains('qh-cust-tag-chip'))
      .find((n) => collectText(n).includes('正面强攻'));
    assert.ok(combatChip);
    combatChip.click();
    assert.equal(toggleDraft.groups.combat, 'normal', '点击 off 组内单骨架应将该组设为 normal');
    assert.equal(toggleDraft.disabledSkeletons.includes('正面强攻'), false, '被点击的骨架应处于启用态');
    assert.equal(toggleDraft.disabledSkeletons.includes('悬赏狩猎'), true, '同组未被点击的骨架应保持停用');

    // 移动端二级页 + 移动端独立三级页（顶栏「← 返回上一级」与底线拦截）
    const mobileLevel2Tree = renderQuestCustomizeView({
      savedPrefs: defaultQuestGenPrefs(),
      draftPrefs: defaultQuestGenPrefs(),
      prefsDetailOpen: false,
      compact: true,
    });
    assert.equal(findAll(mobileLevel2Tree, (n) => n.classList.contains('qh-pocket-customize')).length, 1, '手机端二级页应渲染单页竖排布局');

    let mobileBackDetail = false;
    const invalidMobileDetailTree = renderQuestCustomizeView({
      savedPrefs: defaultQuestGenPrefs(),
      draftPrefs: { groups: { combat: 'prefer', craft: 'off', explore: 'off', mystery: 'off' } },
      prefsDetailOpen: true,
      compact: true,
      onToggleDetail: () => { mobileBackDetail = true; },
    });
    assert.equal(findAll(invalidMobileDetailTree, (n) => n.classList.contains('qh-pocket-cust-detail')).length, 1, '手机端三级页应渲染独立竖排视图');
    assert.match(collectText(invalidMobileDetailTree), /← 返回上一级/);
    findAll(invalidMobileDetailTree, (n) => n.classList.contains('qh-cust-detail-back-btn'))[0].click();
    assert.equal(mobileBackDetail, true, '未单独传 onBackDetail 时「← 返回上一级」应兜底触发 onToggleDetail');
    const saveBtn = findAll(invalidMobileDetailTree, (n) => n.classList.contains('qh-cust-save-btn'))[0];
    assert.equal(saveBtn.disabled, true, '违反底线时三级页保存按钮必须禁用');
    assert.match(collectText(invalidMobileDetailTree), /至少保留 2 个启用中的风格大类/);
    const invalidBadges = findAll(invalidMobileDetailTree, (n) => n.classList.contains('qh-cust-count-badge'));
    assert.equal(invalidBadges[0].classList.contains('is-warn'), true, '主轴骨架不足 2 组时左栏计数徽章应高亮 .is-warn');

    // 微词条少于 6 个时右栏计数徽章高亮 .is-warn 且禁保存
    const microInvalidTree = renderQuestCustomizeView({
      savedPrefs: defaultQuestGenPrefs(),
      draftPrefs: {
        groups: { combat: 'normal', craft: 'normal', explore: 'normal', mystery: 'normal' },
        disabledSkeletons: [],
        disabledMicros: MICRO_CATALOG.slice(5).map((m) => m.tag),
      },
      prefsDetailOpen: true,
      compact: false,
    });
    const microBadRightBadge = findAll(
      findAll(microInvalidTree, (n) => n.classList.contains('qh-page-right'))[0],
      (n) => n.classList.contains('qh-cust-count-badge'),
    )[0];
    assert.equal(collectText(microBadRightBadge), '已启用 5/23');
    assert.equal(microBadRightBadge.classList.contains('is-warn'), true, '微词条不足 6 个时右栏计数徽章应高亮 .is-warn');
    assert.equal(findAll(microInvalidTree, (n) => n.classList.contains('qh-cust-save-btn'))[0].disabled, true);
  } finally {
    globalThis.document = prevDoc;
  }
});

test('自定义命名方案与导入导出：持久化往返、同名覆盖、上限拦截、底线拒绝与多套导入去重', () => {
  const store = new Map();
  const readFn = (k) => store.get(k) ?? null;
  const writeFn = (k, v) => {
    if (!v) store.delete(k);
    else store.set(k, String(v));
  };

  // 1) 新建、同名覆盖、改名防撞与刷新往返读取
  let list = [];
  const samplePrefsA = {
    groups: { combat: 'prefer', craft: 'normal', explore: 'normal', mystery: 'off' },
    disabledSkeletons: ['正面强攻'],
    disabledMicros: ['契约漏洞'],
  };
  const r1 = upsertCustomQuestPreset(list, { name: '  种田  养猫流 \n ', prefs: samplePrefsA });
  assert.equal(r1.ok, true);
  assert.equal(r1.mode, 'created');
  assert.equal(r1.preset.name, '种田 养猫流');
  list = r1.list;

  const rDup = upsertCustomQuestPreset(list, { name: '种田 养猫流', prefs: defaultQuestGenPrefs() });
  assert.equal(rDup.ok, true);
  assert.equal(rDup.mode, 'updated', '同名称新建应覆盖更新原方案');
  assert.equal(rDup.list.length, 1);
  assert.equal(isMatchingQuestPrefs(rDup.list[0].prefs, defaultQuestGenPrefs()), true);
  list = rDup.list;

  const r2 = upsertCustomQuestPreset(list, { name: '硬核战法', prefs: samplePrefsA });
  list = r2.list;
  const rRenameClash = upsertCustomQuestPreset(list, { id: r2.preset.id, name: '种田 养猫流', prefs: samplePrefsA });
  assert.equal(rRenameClash.ok, false);
  assert.match(rRenameClash.error, /已有同名方案/);

  // 写入 localStorage 并在读回时过滤脏数据、验证持久化（含全部均衡方案往返）
  writeCustomQuestPresets(writeFn, list);
  const reloaded = readCustomQuestPresets(readFn);
  assert.equal(reloaded.length, 2);
  assert.equal(reloaded[0].name, '硬核战法');
  assert.equal(isMatchingQuestPrefs(reloaded[0].prefs, samplePrefsA), true);
  assert.equal(reloaded[1].name, '种田 养猫流');
  assert.equal(isMatchingQuestPrefs(reloaded[1].prefs, defaultQuestGenPrefs()), true, '覆盖为全均衡的自定义方案读回后仍应完整保留');

  // 2) 底线不合法与超过上限拦截
  const badRes = upsertCustomQuestPreset(list, {
    name: '全关坏档',
    prefs: { groups: { combat: 'off', craft: 'off', explore: 'off', mystery: 'off' } },
  });
  assert.equal(badRes.ok, false);
  assert.match(badRes.error, /至少保留 2 个/);

  let fullList = [];
  for (let i = 0; i < QUEST_CUSTOM_PRESETS_LIMIT; i += 1) {
    fullList = upsertCustomQuestPreset(fullList, { name: `方案${i + 1}`, prefs: samplePrefsA }).list;
  }
  const overflowRes = upsertCustomQuestPreset(fullList, { name: '第25套', prefs: samplePrefsA });
  assert.equal(overflowRes.ok, false);
  assert.match(overflowRes.error, new RegExp(`最多保存 ${QUEST_CUSTOM_PRESETS_LIMIT} 套`));

  // 3) 导出 & 导入协议（单套、多套去重、老版本中文别名及错误输入拒绝）
  const singleJson = exportQuestPrefsBundle({ mode: 'single', name: '导出测试', prefs: samplePrefsA });
  const parsedSingle = parseImportedQuestPrefs(singleJson);
  assert.equal(parsedSingle.ok, true);
  assert.equal(parsedSingle.kind, 'single');
  assert.equal(parsedSingle.name, '导出测试');
  assert.equal(isMatchingQuestPrefs(parsedSingle.prefs, samplePrefsA), true);

  const bundleJson = exportQuestPrefsBundle({ mode: 'all', presets: reloaded });
  const parsedBundle = parseImportedQuestPrefs(bundleJson);
  assert.equal(parsedBundle.ok, true);
  assert.equal(parsedBundle.kind, 'bundle');
  assert.equal(parsedBundle.presets.length, 2);

  // 老版本中文别名迁移 + 多套导入重名自动去重加 (2)
  const legacyAndDupBundle = parseImportedQuestPrefs(JSON.stringify([
    { 名称: '同心协力', 配置: { 大类: { 战斗讨伐: '偏好' }, 禁用骨架: ['护送破局'], 禁用微词条: ['弱点破袭'] } },
    { 名称: '同心协力', 配置: { 大类: { combat: 'normal' } } },
  ]));
  assert.equal(legacyAndDupBundle.ok, true);
  assert.equal(legacyAndDupBundle.presets[0].prefs.groups.combat, 'prefer');
  assert.deepEqual(legacyAndDupBundle.presets[0].prefs.disabledSkeletons, ['护送突围']);
  assert.deepEqual(legacyAndDupBundle.presets[0].prefs.disabledMicros, ['攻打弱点']);
  assert.equal(legacyAndDupBundle.presets[1].name, '同心协力 (2)');

  // 拒绝无偏好字段对象（含空 groups / 空数组）及违规配置
  assert.equal(parseImportedQuestPrefs('not json').ok, false);
  assert.equal(parseImportedQuestPrefs('{"foo": 123}').ok, false);
  assert.equal(parseImportedQuestPrefs('{"name": "空壳", "prefs": {"groups": {}}}').ok, false);
  assert.equal(parseImportedQuestPrefs('[]').ok, false);
  assert.equal(parseImportedQuestPrefs('{"presets": []}').ok, false);
  assert.equal(parseImportedQuestPrefs(JSON.stringify({
    name: '违规导入',
    prefs: { groups: { combat: 'prefer', craft: 'off', explore: 'off', mystery: 'off' } },
  })).ok, false);

  // 删除
  const afterDel = deleteCustomQuestPreset(reloaded, r2.preset.id);
  assert.equal(afterDel.length, 1);
});

test('任务奖励尺度：存储归一化、存档静默同步、旧存档显式品级盲盒兼容、折价清洗与凭证人情归类', () => {
  // 1) 存储读写与归一化
  const bag = new Map();
  const read = (k) => bag.get(k);
  const write = (k, v) => bag.set(k, v);
  assert.equal(readRewardScale(read), REWARD_SCALES.STANDARD);
  assert.equal(normalizeRewardScale('丰厚越级'), REWARD_SCALES.GENEROUS);
  assert.equal(normalizeRewardScale('越级'), REWARD_SCALES.GENEROUS);
  assert.equal(normalizeRewardScale('未知值'), REWARD_SCALES.STANDARD);
  assert.equal(writeRewardScale(write, 'generous'), REWARD_SCALES.GENEROUS);
  assert.equal(bag.get(REWARD_SCALE_KEY), 'generous');
  assert.equal(readRewardScale(read), REWARD_SCALES.GENEROUS);
  assert.equal(writeRewardScale(write, 'standard'), REWARD_SCALES.STANDARD);
  assert.equal(readRewardScale(read), REWARD_SCALES.STANDARD);

  // 2) syncRewardScalePrefToBoard 与 hasPendingMaintenance / maintainQuestBoard
  const emptyStat = { 世界: { 地点: '风车镇', 时间: '复兴纪元488年-4月-12日' }, 事件: {} };
  assert.equal(syncRewardScalePrefToBoard(emptyStat, 'generous').skip, true, '无情报板时不得建空壳');
  assert.equal(hasPendingMaintenance(emptyStat, { rewardScale: 'generous' }), false);

  const boardStat = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-4月-12日' },
    事件: { 任务情报板: { 区域键: '风车镇', 区域: '风车镇', 列表: [] } },
  };
  assert.equal(hasPendingMaintenance(boardStat, { rewardScale: 'standard' }), false);
  assert.equal(hasPendingMaintenance(boardStat, { rewardScale: 'generous' }), true);
  const toGen = maintainQuestBoard(boardStat, { rewardScale: 'generous' });
  assert.equal(toGen.stat.事件.任务情报板.奖励尺度, 'generous');
  assert.equal(hasPendingMaintenance(toGen.stat, { rewardScale: 'generous' }), false);
  assert.equal(hasPendingMaintenance(toGen.stat, { rewardScale: 'standard' }), true);
  const backStd = maintainQuestBoard(toGen.stat, { rewardScale: 'standard' });
  assert.equal(Object.prototype.hasOwnProperty.call(backStd.stat.事件.任务情报板, '奖励尺度'), false, '切回默认应删除多余键');

  // 3) 旧存档带显式品级词时，默认 standard 档仍准确显示显式品级；折价清洗与凭证/人情归类
  assert.equal(classifyRewardSlot('稀有级护符 ×1', { slot: 1, category: '剧情任务', rank: 'C', totalSlots: 6 }).tier, 'rare');
  assert.equal(classifyRewardSlot('史诗级权杖 ×1', { slot: 2, category: '剧情任务', rank: 'C', totalSlots: 6 }).tier, 'epic');
  assert.equal(cleanRewardDisplayText('优良秘银罗盘（折价: 800Z） ×1'), '优良秘银罗盘 ×1');
  assert.equal(classifyRewardSlot('商会引荐信 ×1').label, '凭证');
  assert.equal(classifyRewardSlot('工坊折扣券 ×1').label, '凭证');
  assert.equal(classifyRewardSlot('海港互助盟约 ×1').label, '凭证');
  assert.equal(classifyRewardSlot('船长人情 ×1').label, '声望');
});
