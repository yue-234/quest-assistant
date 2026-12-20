import { test, assert, createMiniDom, readState } from '../helpers/env.mjs';
import {
  STORY_ROLE_SCAN_INJECT_ID,
  inspectStoryRoleWorldbook,
  resolveStoryRoleScanTarget,
} from '../../src/storyRoleScan.js';
import { createStoryRoleScanController } from '../../src/runtime/storyRoleScan.js';
import { hasPromptInjectionSupport } from '../../src/host.js';

function findNodes(root, predicate, acc = []) {
  if (!root || typeof root !== 'object') return acc;
  if (predicate(root)) acc.push(root);
  if (Array.isArray(root.children)) {
    for (const c of root.children) findNodes(c, predicate, acc);
  }
  return acc;
}

test('inspectStoryRoleWorldbook：精准匹配原版绿灯/蓝灯/禁用/正则 key 并避开泛词与无关地名', () => {
  const sampleBooks = [
    {
      bookName: '命定之诗',
      entries: [
        {
          name: '[本体][势力][索伦蒂斯王国]艾瑟嘉德',
          enabled: true,
          strategy: {
            type: 'selective',
            keys: ['艾瑟嘉德', '学院'],
            keys_secondary: { logic: 'and_any', keys: ['索伦蒂斯'] },
          },
        },
        {
          name: '[DLC][角色][天原绘璃奈]天原绘璃奈(OwO-人造龙姬)',
          enabled: true,
          strategy: {
            type: 'selective',
            keys: ['酒馆', '公会', '学院', '绘璃奈', '人造龙姬'],
            keys_secondary: { logic: 'and_any', keys: ['绘璃奈', '人造龙姬', '艾瑟嘉德'] },
          },
        },
        {
          name: '[DLC][角色][奥琳科·乌尔芬]奥琳科(elfa)',
          enabled: true,
          strategy: {
            type: 'selective',
            keys: ['木屋', '商铺', '雪姑娘'],
            keys_secondary: { logic: 'and_any', keys: ['霜叶之森', '雾凇海岸', '乌尔芬'] },
          },
        },
        {
          name: '[DLC][角色][双锁角色]克莱尔',
          enabled: true,
          strategy: {
            type: 'selective',
            keys: ['克莱尔'],
            keys_secondary: { logic: 'and_all', keys: ['白塔', '星徽'] },
          },
        },
        {
          name: '[DLC][角色][排斥次词]诺亚',
          enabled: true,
          strategy: {
            type: 'selective',
            keys: ['诺亚'],
            keys_secondary: { logic: 'not_any', keys: ['黑雾'] },
          },
        },
        {
          name: '[本体][角色]常驻导师艾丝特',
          enabled: true,
          strategy: { type: 'constant', keys: [], keys_secondary: { logic: 'and_any', keys: [] } },
        },
        {
          name: '[DLC][角色][乌雅娅]乌雅娅(k1nn-血族真祖)',
          enabled: false,
          strategy: {
            type: 'selective',
            keys: ['乌雅娅', '红死病'],
            keys_secondary: { logic: 'and_any', keys: ['乌雅娅', '银帆城'] },
          },
        },
        // 旧版 getLorebookEntries 风格（comment / disable / key / keysecondary / selectiveLogic）
        {
          comment: '[DLC][角色][旧式丝特拉]丝特拉',
          disable: true,
          key: ['勇者', '丝特拉'],
          keysecondary: ['破晓', '丝特拉'],
          selectiveLogic: 0,
        },
        // 正则 key 风格（字符串字面正则 + RegExp 实例）
        {
          name: '[DLC][角色]艾莉·克劳德',
          enabled: true,
          strategy: {
            type: 'selective',
            keys: ['/^艾莉(·克劳德)?$/i', '酒馆'],
            keys_secondary: { logic: 'and_any', keys: [/艾莉/i, '圣城'] },
          },
        },
      ],
    },
  ];

  // 1) 主词与 and_any 次词已有专一交集（绘璃奈）：只扫描「绘璃奈」，不带泛词「酒馆」与地名「艾瑟嘉德」
  const r1 = inspectStoryRoleWorldbook('天原绘璃奈', sampleBooks);
  assert.equal(r1.status, 'active');
  assert.equal(r1.bookName, '命定之诗');
  assert.equal(r1.scanText, '绘璃奈');
  assert.ok(!r1.scanText.includes('酒馆') && !r1.scanText.includes('艾瑟嘉德'));

  // 2) 主词与 and_any 次词无交集时：挑专一主词 + 角色姓氏次词「乌尔芬」，避开「木屋」与「霜叶之森」
  const r2 = inspectStoryRoleWorldbook('奥琳科·乌尔芬', sampleBooks);
  assert.equal(r2.status, 'active');
  assert.equal(r2.scanText, '雪姑娘 乌尔芬');
  assert.ok(!r2.scanText.includes('木屋') && !r2.scanText.includes('霜叶之森'));

  // 3) and_all 次词：必须拼齐所有次关键词
  const r3 = inspectStoryRoleWorldbook('克莱尔', sampleBooks);
  assert.equal(r3.status, 'active');
  assert.equal(r3.scanText, '克莱尔 白塔 星徽');

  // 4) not_any 次词：绝不能拼入次关键词
  const r4 = inspectStoryRoleWorldbook('诺亚', sampleBooks);
  assert.equal(r4.status, 'active');
  assert.equal(r4.scanText, '诺亚');
  assert.ok(!r4.scanText.includes('黑雾'));

  // 5) 蓝灯常驻角色条目
  const r5 = inspectStoryRoleWorldbook('艾丝特', sampleBooks);
  assert.equal(r5.status, 'constant');
  assert.equal(r5.scanText, '艾丝特');

  // 6) 禁用条目（新版 enabled: false 与旧版 disable: true）：返回 disabled 且不产 scanText
  const r6 = inspectStoryRoleWorldbook('乌雅娅', sampleBooks);
  assert.equal(r6.status, 'disabled');
  assert.equal(r6.scanText, '');
  assert.equal(r6.bookName, '命定之诗');
  assert.match(r6.entryName, /乌雅娅/);

  const r7 = inspectStoryRoleWorldbook('丝特拉', sampleBooks);
  assert.equal(r7.status, 'disabled');
  assert.equal(r7.scanText, '');

  // 7) 仅命中非角色势力条目时不误认作角色条目，走 not_found 回退
  const r8 = inspectStoryRoleWorldbook('艾瑟嘉德', sampleBooks);
  assert.equal(r8.status, 'not_found');
  assert.equal(r8.scanText, '艾瑟嘉德');

  // 8) 全书无匹配时回退角色名
  const r9 = inspectStoryRoleWorldbook('未知旅人', sampleBooks);
  assert.equal(r9.status, 'not_found');
  assert.equal(r9.scanText, '未知旅人');

  // 9) 正则 key：按 regex.test 命中并输出明文角色名（不输出正则字面源码，不误拼泛词「酒馆」和地名「圣城」）
  const r10 = inspectStoryRoleWorldbook('艾莉·克劳德', sampleBooks);
  assert.equal(r10.status, 'active');
  assert.equal(r10.scanText, '艾莉·克劳德');
  assert.ok(!r10.scanText.includes('/^') && !r10.scanText.includes('酒馆') && !r10.scanText.includes('圣城'));

  // 10) 一审回归：同姓或注释提及的已启用条目不得压倒精确匹配的目标禁用条目
  const siblingBooks = [
    {
      bookName: '命定之诗',
      entries: [
        {
          name: '[DLC][角色][塞壬·赛瑞利亚]塞壬·赛瑞利亚',
          enabled: true,
          strategy: { type: 'selective', keys: ['塞壬', '赛瑞利亚'], keys_secondary: { logic: 'and_any', keys: ['塞壬'] } },
        },
        {
          name: '[DLC][角色][艾璃丝·赛瑞利亚]艾璃丝·赛瑞利亚',
          enabled: false,
          strategy: { type: 'selective', keys: ['艾璃丝', '赛瑞利亚'], keys_secondary: { logic: 'and_any', keys: ['艾璃丝'] } },
        },
        {
          name: '[DLC][角色]艾莉希雅·温德米尔(新增角色：艾莉希雅和奥希莉雅·骸响龙姬)',
          enabled: true,
          strategy: { type: 'selective', keys: ['艾莉希雅', '温德米尔'], keys_secondary: { logic: 'and_any', keys: ['艾莉希雅'] } },
        },
        {
          name: '[DLC][角色]奥希莉雅·骸响龙姬',
          enabled: false,
          strategy: { type: 'selective', keys: ['奥希莉雅', '骸响龙姬'], keys_secondary: { logic: 'and_any', keys: ['奥希莉雅'] } },
        },
      ],
    },
  ];
  const rSib1 = inspectStoryRoleWorldbook('艾璃丝·赛瑞利亚', siblingBooks);
  assert.equal(rSib1.status, 'disabled', '同姓已启用条目不得压倒精确命中的禁用条目');
  assert.equal(rSib1.scanText, '');
  assert.match(rSib1.entryName, /艾璃丝/);

  const rSib2 = inspectStoryRoleWorldbook('奥希莉雅·骸响龙姬', siblingBooks);
  assert.equal(rSib2.status, 'disabled', '注释提及的已启用条目不得压倒精确命中的禁用条目');
  assert.equal(rSib2.scanText, '');
  assert.match(rSib2.entryName, /奥希莉雅/);

  // 11) 二审回归：玩家关闭原版高分条目并在自定义世界书启用同名替代条目（无方括号绿灯 / 无标签绿灯 / 蓝灯常驻）时，不得被原版禁用条目反杀
  const baseDisabledBook = {
    bookName: '命定之诗',
    entries: [
      {
        name: '[DLC][角色][乌雅娅]乌雅娅(k1nn-血族真祖)',
        enabled: false,
        strategy: {
          type: 'selective',
          keys: ['乌雅娅', '红死病'],
          keys_secondary: { logic: 'and_any', keys: ['乌雅娅', '银帆城'] },
        },
      },
    ],
  };

  const altGreenBooks = [
    baseDisabledBook,
    {
      bookName: '自定义角色书',
      entries: [
        {
          name: '乌雅娅',
          enabled: true,
          strategy: { type: 'selective', keys: ['乌雅娅'], keys_secondary: { logic: 'and_any', keys: [] } },
        },
      ],
    },
  ];
  const rAltGreen = inspectStoryRoleWorldbook('乌雅娅', altGreenBooks);
  assert.equal(rAltGreen.status, 'active', '直接命中本体的自定义启用绿灯替代条目不得被原版高分禁用条目反杀');
  assert.equal(rAltGreen.bookName, '自定义角色书');
  assert.equal(rAltGreen.scanText, '乌雅娅');

  const altConstantBooks = [
    baseDisabledBook,
    {
      bookName: '自定义角色书',
      entries: [
        {
          name: '[DLC][角色][乌雅娅]乌雅娅',
          enabled: true,
          strategy: { type: 'constant', keys: [], keys_secondary: { logic: 'and_any', keys: [] } },
        },
      ],
    },
  ];
  const rAltConst = inspectStoryRoleWorldbook('乌雅娅', altConstantBooks);
  assert.equal(rAltConst.status, 'constant', '直接命中本体的蓝灯常驻替代条目不得被原版禁用条目反杀');
  assert.equal(rAltConst.bookName, '自定义角色书');
});

test('hasPromptInjectionSupport：必须同时具备 injectPrompts 与 uninjectPrompts 才判定支持', () => {
  const prevInject = globalThis.injectPrompts;
  const prevUninject = globalThis.uninjectPrompts;
  try {
    globalThis.injectPrompts = () => {};
    delete globalThis.uninjectPrompts;
    assert.equal(hasPromptInjectionSupport(), false, '缺少 uninjectPrompts 时不得判定支持');

    globalThis.uninjectPrompts = () => {};
    assert.equal(hasPromptInjectionSupport(), true, '两者均存在时判定支持');
  } finally {
    if (prevInject === undefined) delete globalThis.injectPrompts;
    else globalThis.injectPrompts = prevInject;
    if (prevUninject === undefined) delete globalThis.uninjectPrompts;
    else globalThis.uninjectPrompts = prevUninject;
  }
});

test('resolveStoryRoleScanTarget：准确判定待开启、进行中世界书主角、分道/收束与礼让撤回', () => {
  // 1) 待开启指定世界书角色（未过期）
  const pendStat = {
    世界: { 地点: '风车镇' },
    事件: { 任务情报板: { 剧情: { 待开启: { 角色名: '天原绘璃奈', 消息数: 10 } } } },
  };
  assert.deepEqual(
    resolveStoryRoleScanTarget(pendStat, { progressCount: 12 }),
    { roleName: '天原绘璃奈', mode: 'pending' },
  );
  // 超出 +6 过期后撤回
  assert.equal(resolveStoryRoleScanTarget(pendStat, { progressCount: 20 }), null);

  // 2) 进行中世界书主角（正常推进）
  const activeWbStat = {
    世界: { 地点: '风车镇' },
    事件: {
      任务情报板: {
        剧情: {
          进行中: {
            id: 'arc_wb',
            标题: '龙姬试炼',
            等级: 'A',
            阶段: '起势',
            主角: { 姓名: '天原绘璃奈', 来源: '世界书' },
            分道: false,
            待收束: false,
          },
        },
      },
    },
  };
  assert.deepEqual(
    resolveStoryRoleScanTarget(activeWbStat, { progressCount: 15 }),
    { roleName: '天原绘璃奈', mode: 'active' },
  );

  // 分道、待收束、原创主角均不扫描
  const awayStat = structuredClone(activeWbStat);
  awayStat.事件.任务情报板.剧情.进行中.分道 = true;
  assert.equal(resolveStoryRoleScanTarget(awayStat, { progressCount: 15 }), null);

  const wrapStat = structuredClone(activeWbStat);
  wrapStat.事件.任务情报板.剧情.进行中.待收束 = true;
  assert.equal(resolveStoryRoleScanTarget(wrapStat, { progressCount: 15 }), null);

  const origStat = structuredClone(activeWbStat);
  origStat.事件.任务情报板.剧情.进行中.主角.来源 = '原创';
  assert.equal(resolveStoryRoleScanTarget(origStat, { progressCount: 15 }), null);

  // 3) 主线事件开启 / 100 档羁绊 / 事件链礼让期间不扫描
  const mainEvStat = structuredClone(activeWbStat);
  mainEvStat.事件.开启 = true;
  assert.equal(resolveStoryRoleScanTarget(mainEvStat, { progressCount: 15 }), null);

  const bond100Stat = structuredClone(activeWbStat);
  bond100Stat.事件.任务情报板.羁绊 = { 进行中: { 角色: '艾琳', 档位: 100, 阶段: '中段' } };
  assert.equal(resolveStoryRoleScanTarget(bond100Stat, { progressCount: 15 }), null);

  assert.equal(
    resolveStoryRoleScanTarget(activeWbStat, {
      progressCount: 15,
      eventHooks: { ev1: { active: true, story: { yield: true } } },
    }),
    null,
  );

  // 4) 已唤醒的世界书前兆
  const omenStat = {
    世界: { 地点: '风车镇' },
    事件: {
      任务情报板: {
        剧情: {
          前兆: {
            id: 'arc_om',
            标题: '银帆异闻',
            形态: '擦肩',
            来源: '世界书',
            主角名: '乌雅娅',
            引子: '茶铺偶遇。',
            续接消息数: 10,
          },
        },
      },
    },
  };
  assert.deepEqual(
    resolveStoryRoleScanTarget(omenStat, { progressCount: 11 }),
    { roleName: '乌雅娅', mode: 'omen' },
  );
});

test('createStoryRoleScanController：同步兜底、TTL 过期重读、cacheFresh/skipAsync 竞态防覆盖与降级撤回', async () => {
  let injected = [];
  let uninjected = [];
  let panelNotified = [];
  let currentChatId = 'chat_a';
  let fakeNow = 1_000_000;
  let supportFlag = true;
  let currentStat = {
    世界: { 地点: '风车镇' },
    事件: { 任务情报板: { 剧情: { 待开启: { 角色名: '天原绘璃奈', 消息数: 2 } } } },
  };
  const resolvers = [];
  const nextResolver = async () => {
    await Promise.resolve();
    return resolvers.shift();
  };
  let wbReadCalls = 0;

  const rt = {
    stopped: false,
    frame: {
      contentWindow: {
        questHelperPanel: {
          syncStoryRoleScanStatus: (st) => panelNotified.push(st),
        },
      },
    },
    readHostChat: () => [{ is_user: true }, { is_user: false }, { is_user: true }],
    readHostEventHooks: () => null,
    host: {
      hasPromptInjectionSupport: () => supportFlag,
      injectScanPrompt: (id, text) => {
        injected.push({ id, text });
        return true;
      },
      uninjectScanPrompt: (id) => {
        uninjected.push(id);
        return true;
      },
      readChatId: () => currentChatId,
      readStat: () => currentStat,
      readActiveWorldbookEntries: () => {
        wbReadCalls += 1;
        return new Promise((resolve) => { resolvers.push(resolve); });
      },
    },
  };

  const ctrl = createStoryRoleScanController(rt, { now: () => fakeNow });

  // 1) 发起 sync：同步阶段立刻用 roleName 兜底注入，异步完成后升级为精准主词「绘璃奈」
  const p1 = ctrl.sync();
  assert.equal(injected.length, 1);
  assert.deepEqual(injected[0], { id: STORY_ROLE_SCAN_INJECT_ID, text: '天原绘璃奈' });
  (await nextResolver())({
    supported: true,
    bookEntriesList: [
      {
        bookName: '命定之诗',
        entries: [
          {
            name: '[DLC][角色][天原绘璃奈]天原绘璃奈',
            enabled: true,
            strategy: {
              type: 'selective',
              keys: ['酒馆', '绘璃奈'],
              keys_secondary: { logic: 'and_any', keys: ['绘璃奈', '艾瑟嘉德'] },
            },
          },
        ],
      },
    ],
  });
  const res1 = await p1;
  assert.equal(res1.status, 'active');
  assert.equal(res1.scanText, '绘璃奈');
  assert.deepEqual(injected[injected.length - 1], { id: STORY_ROLE_SCAN_INJECT_ID, text: '绘璃奈' });
  assert.equal(panelNotified[panelNotified.length - 1].status, 'active');

  // 2) 生成前 syncBeforeGeneration：命中缓存 0ms 同步重注入，不触发额外世界书异步读取
  const callsBeforeGen = wbReadCalls;
  ctrl.syncBeforeGeneration();
  assert.equal(wbReadCalls, callsBeforeGen);
  assert.deepEqual(injected[injected.length - 1], { id: STORY_ROLE_SCAN_INJECT_ID, text: '绘璃奈' });

  // 3) 切换为禁用条目角色：兜底注入后，异步检测到 disabled 必须立即撤回，不越权激活
  currentStat = {
    世界: { 地点: '风车镇' },
    事件: { 任务情报板: { 剧情: { 待开启: { 角色名: '乌雅娅', 消息数: 2 } } } },
  };
  const uninjBefore = uninjected.length;
  const p2 = ctrl.sync();
  (await nextResolver())({
    supported: true,
    bookEntriesList: [
      {
        bookName: '命定之诗',
        entries: [
          {
            name: '[DLC][角色][乌雅娅]乌雅娅',
            enabled: false,
            strategy: { type: 'selective', keys: ['乌雅娅'], keys_secondary: { logic: 'and_any', keys: ['乌雅娅'] } },
          },
        ],
      },
    ],
  });
  const res2 = await p2;
  assert.equal(res2.status, 'disabled');
  assert.equal(uninjected.length, uninjBefore + 1);
  assert.equal(uninjected[uninjected.length - 1], STORY_ROLE_SCAN_INJECT_ID);

  // 4) 推进时钟超过 30s TTL：过期 disabled 缓存不再阻断 syncBeforeGeneration 兜底，且 sync() 会重新读盘
  fakeNow += 31_000;
  const injBeforeExpire = injected.length;
  ctrl.syncBeforeGeneration();
  assert.equal(injected.length, injBeforeExpire + 1, '超过 30s TTL 后过期 disabled 缓存不得继续阻断生成前兜底');
  assert.equal(injected[injected.length - 1].text, '乌雅娅');

  const callsBeforeTtlReload = wbReadCalls;
  const pTtl = ctrl.sync();
  const ttlResolve = await nextResolver();
  assert.equal(wbReadCalls, callsBeforeTtlReload + 1, 'TTL 过期后应重新读取世界书');
  ttlResolve({
    supported: true,
    bookEntriesList: [
      {
        bookName: '命定之诗',
        entries: [
          {
            name: '[DLC][角色][乌雅娅]乌雅娅',
            enabled: true,
            strategy: { type: 'selective', keys: ['乌雅娅'], keys_secondary: { logic: 'and_any', keys: ['乌雅娅'] } },
          },
        ],
      },
    ],
  });
  const resTtl = await pTtl;
  assert.equal(resTtl.status, 'active');

  // 5) cacheFresh 竞态保护：新角色 A 发起慢异步未返回，切回已有新鲜缓存的乌雅娅后，慢 A 回包不得覆盖乌雅娅
  currentStat = {
    世界: { 地点: '风车镇' },
    事件: { 任务情报板: { 剧情: { 待开启: { 角色名: '奥琳科', 消息数: 2 } } } },
  };
  const pSlowA = ctrl.sync({ refreshWorldbook: true });
  const slowAResolve = await nextResolver();

  // 立即切回仍有新鲜缓存的乌雅娅
  currentStat = {
    世界: { 地点: '风车镇' },
    事件: { 任务情报板: { 剧情: { 待开启: { 角色名: '乌雅娅', 消息数: 2 } } } },
  };
  await ctrl.sync();
  const injAfterCachedB = injected.length;
  assert.equal(injected[injected.length - 1].text, '乌雅娅');

  // 慢 A 此时回包，必须被 syncSeq 丢弃
  slowAResolve({
    supported: true,
    bookEntriesList: [
      {
        bookName: '命定之诗',
        entries: [
          {
            name: '[DLC][角色][奥琳科]奥琳科',
            enabled: true,
            strategy: { type: 'selective', keys: ['奥琳科'], keys_secondary: { logic: 'and_any', keys: ['奥琳科'] } },
          },
        ],
      },
    ],
  });
  await pSlowA;
  assert.equal(injected.length, injAfterCachedB, 'cacheFresh 命中后，此前慢异步回包不得覆盖新状态');
  assert.equal(ctrl.getStatus().roleName, '乌雅娅');

  // 6) skipAsync 跨角色竞态保护：慢异步 C 未返回时，syncBeforeGeneration 切换为另一角色 D，慢 C 回包不得覆盖 D
  currentStat = {
    世界: { 地点: '风车镇' },
    事件: { 任务情报板: { 剧情: { 待开启: { 角色名: '角色C', 消息数: 2 } } } },
  };
  const pSlowC = ctrl.sync({ refreshWorldbook: true });
  const slowCResolve = await nextResolver();

  currentStat = {
    世界: { 地点: '风车镇' },
    事件: { 任务情报板: { 剧情: { 待开启: { 角色名: '角色D', 消息数: 2 } } } },
  };
  ctrl.syncBeforeGeneration();
  const injAfterSkipD = injected.length;
  assert.equal(injected[injected.length - 1].text, '角色D');

  slowCResolve({
    supported: true,
    bookEntriesList: [{ bookName: '命定之诗', entries: [] }],
  });
  await pSlowC;
  assert.equal(injected.length, injAfterSkipD, 'skipAsync 切目标后，此前不同角色的在途异步回包不得覆盖');
  assert.equal(ctrl.getStatus().roleName, '角色D');

  // 7) clear() 清理并通知面板回落 idle，同时阻断陈旧回包
  currentChatId = 'chat_b';
  const pStale = ctrl.sync({ refreshWorldbook: true });
  const staleResolve = await nextResolver();
  const notifiedBeforeClear = panelNotified.length;
  ctrl.clear();
  assert.equal(panelNotified.length, notifiedBeforeClear + 1);
  assert.equal(panelNotified[panelNotified.length - 1].status, 'idle');
  const injAfterClear = injected.length;
  staleResolve({ supported: true, bookEntriesList: [] });
  await pStale;
  assert.equal(injected.length, injAfterClear, 'clear() 后陈旧异步回包不得反向重新注入');

  // 8) 运行期间支持变为 false：应撤回旧注入并返回 unsupported
  supportFlag = false;
  const uninjBeforeUnsup = uninjected.length;
  const unsupRes = await ctrl.sync();
  assert.equal(unsupRes.supported, false);
  assert.equal(unsupRes.status, 'unsupported');
  assert.equal(uninjected.length, uninjBeforeUnsup + 1);

  // 9) 一审回归：disabled 态手动重检期间绝不抢先注入；异步 reject 与同步抛错均不逃逸、保留 disabled 且标记 failed
  supportFlag = true;
  currentChatId = 'chat_err';
  currentStat = {
    世界: { 地点: '风车镇' },
    事件: { 任务情报板: { 剧情: { 待开启: { 角色名: '乌雅娅', 消息数: 2 } } } },
  };
  let mode = 'disabled';
  rt.host.readActiveWorldbookEntries = () => {
    if (mode === 'syncThrow') throw new Error('sync boom');
    if (mode === 'asyncReject') return Promise.reject(new Error('async boom'));
    return Promise.resolve({
      supported: true,
      bookEntriesList: [
        {
          bookName: '命定之诗',
          entries: [{ name: '[DLC][角色]乌雅娅', enabled: false, strategy: { type: 'selective', keys: ['乌雅娅'], keys_secondary: { logic: 'and_any', keys: ['乌雅娅'] } } }],
        },
      ],
    });
  };
  const initDis = await ctrl.sync({ refreshWorldbook: true });
  assert.equal(initDis.status, 'disabled');

  const injBeforeRecheckFail = injected.length;
  mode = 'asyncReject';
  const rejRes = await ctrl.sync({ refreshWorldbook: true });
  assert.equal(injected.length, injBeforeRecheckFail, 'disabled 态重检异步失败期间绝不得抢先注入');
  assert.equal(rejRes.status, 'disabled');
  assert.equal(rejRes.failed, true);

  mode = 'syncThrow';
  const throwRes = await ctrl.sync({ refreshWorldbook: true });
  assert.equal(injected.length, injBeforeRecheckFail, 'disabled 态重检同步抛错不得逃逸或抢先注入');
  assert.equal(throwRes.status, 'disabled');
  assert.equal(throwRes.failed, true);

  // 10) 二审回归：disabled 角色手动重检在途期间，同角色普通 sync（TTL内）与过期后 syncBeforeGeneration 均不得截断重检或抢先注入
  const recheckResolvers = [];
  rt.host.readActiveWorldbookEntries = () => new Promise((r) => { recheckResolvers.push(r); });
  const pRecheck1 = ctrl.sync({ refreshWorldbook: true });
  const rRecheck1 = await (async () => { await Promise.resolve(); return recheckResolvers.shift(); })();

  // 10a) TTL 内普通 sync() 触发：不得递增 syncSeq 作废 pRecheck1，且不得注入
  const injDuringRecheck = injected.length;
  await ctrl.sync();
  assert.equal(injected.length, injDuringRecheck, '手动重检在途期间同角色普通 sync 不得抢先注入');

  // 10b) 推进超过 30s TTL 后生成前 syncBeforeGeneration() 触发：仍不得删除 disabled 缓存或抢先注入
  fakeNow += 31_000;
  ctrl.syncBeforeGeneration();
  assert.equal(injected.length, injDuringRecheck, '手动重检在途期间即使缓存过 TTL，syncBeforeGeneration 也不得抢先注入');

  // 10c) 在途重检回包确认已启用：必须顺利落地（未被 10a/10b 截断）
  rRecheck1({
    supported: true,
    bookEntriesList: [
      {
        bookName: '命定之诗',
        entries: [{ name: '[DLC][角色]乌雅娅', enabled: true, strategy: { type: 'selective', keys: ['乌雅娅'], keys_secondary: { logic: 'and_any', keys: ['乌雅娅'] } } }],
      },
    ],
  });
  const finalRecheck = await pRecheck1;
  assert.equal(finalRecheck.status, 'active', '在途手动重检回包不得被同角色并发 sync 截断');
  assert.equal(injected[injected.length - 1].text, '乌雅娅');
});

test('renderStoryBanner DOM 与交互：互斥元素缺席、重新检测成败提示、切聊天防污染与进行中禁用重检入口', async () => {
  const { renderStoryBanner } = await import('../../src/ui/storyBanner.js');
  const { ui, ps, syncStoryRoleScan } = await import('../../src/ui/panelStore.js');
  const doc = createMiniDom();
  doc.createTextNode = (t) => ({ nodeType: 3, textContent: String(t ?? ''), get innerHTML() { return this.textContent; } });
  const prevDoc = globalThis.document;
  const prevScan = ui.storyRoleScan;
  const prevApp = ps.app;
  const prevRoot = ps.root;
  const prevRender = ps._renderFn;
  globalThis.document = doc;

  const toastEl = doc.createElement('div');
  toastEl.className = 'qh-toast';
  const fakeRoot = doc.createElement('div');
  fakeRoot.querySelector = (sel) => (sel === '.qh-toast' ? toastEl : null);
  ps.root = fakeRoot;
  let renderCalls = 0;
  ps._renderFn = () => { renderCalls += 1; };

  try {
    const pendState = readState(
      {
        世界: { 地点: '风车镇', 时间: '复兴纪元488年-6月-5日' },
        事件: {
          任务情报板: {
            剧情: { 待开启: { 角色名: '天原绘璃奈', 题材倾向: '试炼', 消息数: 2 } },
          },
        },
      },
      { chatCount: 3 },
    );

    // 1) 启用态：断言有 is-ok，且互斥元素（is-warn / 重新检测按钮）严格缺席
    ui.storyRoleScan = {
      supported: true,
      status: 'active',
      roleName: '天原绘璃奈',
      mode: 'pending',
      scanText: '绘璃奈',
      bookName: '命定之诗',
      entryName: '[DLC][角色][天原绘璃奈]天原绘璃奈',
    };
    const okNode = renderStoryBanner(pendState.questBoard.storyArc, { bond: pendState.questBoard.bond });
    const okHtml = okNode?.innerHTML || '';
    assert.match(okHtml, /已自动激活世界书角色扫描/);
    assert.match(okHtml, /qh-story-scan-note is-ok/);
    assert.doesNotMatch(okHtml, /qh-story-scan-note is-warn/, '启用态不得渲染未启用警示');
    assert.doesNotMatch(okHtml, /重新检测/, '启用态不得渲染重新检测按钮');

    // 2) 禁用态：断言有 is-warn 与「重新检测」按钮，且 is-ok 严格缺席；模拟点击失败与成功
    ui.storyRoleScan = {
      supported: true,
      status: 'disabled',
      roleName: '天原绘璃奈',
      mode: 'pending',
      scanText: '',
      bookName: '命定之诗',
      entryName: '[DLC][角色][天原绘璃奈]天原绘璃奈',
    };
    const warnNode = renderStoryBanner(pendState.questBoard.storyArc, { bond: pendState.questBoard.bond });
    const warnHtml = warnNode?.innerHTML || '';
    assert.match(warnHtml, /当前未启用/);
    assert.match(warnHtml, /qh-story-scan-note is-warn/);
    assert.doesNotMatch(warnHtml, /qh-story-scan-note is-ok/, '禁用态不得同时渲染启用态提示');

    const recheckBtns = findNodes(warnNode, (n) => n.tagName === 'BUTTON' && (n.innerHTML || '').includes('重新检测'));
    assert.equal(recheckBtns.length, 1, '待启幕禁用态应渲染唯一「重新检测」按钮');
    const clickRecheck = async () => {
      const fns = recheckBtns[0]._listeners?.get('click') || [];
      for (const fn of fns) await fn();
    };

    // 2a) 点击「重新检测」但宿主桥接缺失（返回 null）或返回 failed:true：均必须弹错误提示而非成功提示
    ps.app = {};
    await clickRecheck();
    assert.match(toastEl.textContent, /重新检测失败/);
    assert.match(toastEl.className, /err/);

    ps.app = {
      onStoryRoleScanSync: async () => ({
        supported: true,
        status: 'disabled',
        roleName: '天原绘璃奈',
        bookName: '命定之诗',
        entryName: '[DLC][角色][天原绘璃奈]天原绘璃奈',
        failed: true,
      }),
    };
    toastEl.textContent = '';
    toastEl.className = 'qh-toast';
    await clickRecheck();
    assert.match(toastEl.textContent, /重新检测失败/);
    assert.match(toastEl.className, /err/);

    // 2a-2) 二审回归：点击「重新检测」期间预约被取消/删除回落 idle（roleName === ''），应静默重绘且不误弹绿色成功 toast
    ps.app = {
      onStoryRoleScanSync: async () => ({
        supported: true,
        status: 'idle',
        roleName: '',
        mode: '',
        scanText: '',
        bookName: '',
        entryName: '',
      }),
    };
    toastEl.textContent = '';
    toastEl.className = 'qh-toast';
    await clickRecheck();
    assert.equal(toastEl.textContent, '', '目标回落 idle（roleName 为空）时不得误弹刷新成功 toast');

    // 2c) 一审回归：syncStoryRoleScan 异步等待期间切换聊天（chatEpoch 变化），陈旧回包不得覆写新聊天 ui.storyRoleScan
    let lateResolve = null;
    ps.app = {
      onStoryRoleScanSync: () => new Promise((r) => { lateResolve = r; }),
    };
    ui.storyRoleScan = { supported: true, status: 'idle', roleName: '' };
    const staleSyncP = syncStoryRoleScan({ refreshWorldbook: true });
    ps.chatEpoch += 1;
    lateResolve({ supported: true, status: 'active', roleName: '旧聊天角色', scanText: '旧聊天角色' });
    const staleSyncRes = await staleSyncP;
    assert.equal(staleSyncRes, null, '切聊天后陈旧 syncStoryRoleScan 回包必须丢弃');
    assert.equal(ui.storyRoleScan.roleName, '', '切聊天后不得污染新聊天的 ui.storyRoleScan');

    // 2b) 点击「重新检测」检测到已启用：弹成功提示并更新 ui.storyRoleScan
    let syncOpts = null;
    ps.app = {
      onStoryRoleScanSync: async (opts) => {
        syncOpts = opts;
        return {
          supported: true,
          status: 'active',
          roleName: '天原绘璃奈',
          mode: 'pending',
          scanText: '绘璃奈',
          bookName: '命定之诗',
          entryName: '[DLC][角色][天原绘璃奈]天原绘璃奈',
        };
      },
    };
    const rendersBefore = renderCalls;
    await clickRecheck();
    assert.equal(syncOpts?.refreshWorldbook, true, '重新检测应强制绕过缓存重读世界书');
    assert.equal(ui.storyRoleScan?.status, 'active');
    assert.match(toastEl.textContent, /已启用并自动激活扫描/);
    assert.match(toastEl.className, /ok/);
    assert.ok(renderCalls > rendersBefore);

    // 3) 进行中世界书主角禁用态：展示 is-warn 并提供「重新检测」按钮
    ui.storyExpanded = true;
    ui.storyRoleScan = {
      supported: true,
      status: 'disabled',
      roleName: '天原绘璃奈',
      mode: 'active',
      scanText: '',
      bookName: '命定之诗',
      entryName: '[DLC][角色][天原绘璃奈]天原绘璃奈',
    };
    const activeState = readState({
      世界: { 地点: '风车镇', 时间: '复兴纪元488年-6月-5日' },
      事件: {
        任务情报板: {
          剧情: {
            进行中: {
              id: 'arc_act_wb',
              标题: '龙姬试炼',
              等级: 'A',
              阶段: '起势',
              地点: '风车镇',
              更新日: '复兴纪元488年-6月-5日',
              主角: { 姓名: '天原绘璃奈', 来源: '世界书', 身份: '学院龙姬' },
              分道: false,
              待收束: false,
            },
          },
        },
      },
    });
    const actNode = renderStoryBanner(activeState.questBoard.storyArc, { bond: activeState.questBoard.bond });
    const actHtml = actNode?.innerHTML || '';
    assert.match(actHtml, /qh-story-scan-note is-warn/);
    const actRecheckBtns = findNodes(actNode, (n) => n.tagName === 'BUTTON' && (n.innerHTML || '').includes('重新检测'));
    assert.equal(actRecheckBtns.length, 1, '进行中世界书主角禁用态应提供「重新检测」入口');

    // 4) 二审回归：点击已唤醒世界书擦肩前兆的「略过」按钮，端到端执行 dismissStoryOmen 并真正触发 onStoryRoleScanSync
    const omenStatRaw = {
      主角: {},
      世界: { 地点: '风车镇', 时间: '复兴纪元488年-6月-5日' },
      事件: {
        任务情报板: {
          区域键: '风车镇',
          区域: '风车镇',
          剧情: {
            前兆: {
              id: 'arc_om_wb',
              标题: '银帆茶铺',
              等级: 'B',
              形态: '擦肩',
              来源: '世界书',
              主角名: '乌雅娅',
              称呼: '绯瞳小姐',
              地点: '银帆城',
              引子: '茶铺一瞥。',
              续接消息数: 2,
            },
          },
        },
      },
    };
    const omenState = readState(omenStatRaw, { chatCount: 3 });
    const omenNode = renderStoryBanner(omenState.questBoard.storyArc, { bond: omenState.questBoard.bond });
    const dismissBtns = findNodes(omenNode, (n) => n.tagName === 'BUTTON' && (n.innerHTML || '').includes('略过'));
    assert.equal(dismissBtns.length, 1, '擦肩前兆应渲染唯一「略过」按钮');

    let dismissSyncCalls = 0;
    const prevTh = globalThis.TavernHelper;
    const prevSt = globalThis.SillyTavern;
    const prevMvu = globalThis.Mvu;
    const fakeVars = { stat_data: structuredClone(omenStatRaw) };
    globalThis.SillyTavern = {
      getContext: () => ({
        chatId: 'chat_omen',
        chat: [{ is_user: true, swipe_id: 0 }, { is_user: false, swipe_id: 0 }],
        saveChat: async () => {},
      }),
    };
    globalThis.TavernHelper = {
      getLastMessageId: () => 1,
      getVariables: () => fakeVars,
      replaceVariables: async (nextVars) => {
        fakeVars.stat_data = nextVars.stat_data;
      },
    };
    globalThis.Mvu = {
      getMvuData: () => fakeVars,
      replaceMvuData: async (nextVars) => {
        fakeVars.stat_data = nextVars.stat_data;
      },
    };
    ps.app = {
      onStoryRoleScanSync: async () => {
        dismissSyncCalls += 1;
        return { supported: true, status: 'idle', roleName: '' };
      },
    };
    try {
      const dismissFns = dismissBtns[0]._listeners?.get('click') || [];
      assert.ok(dismissFns.length > 0, '「略过」按钮必须绑定点击回调');
      for (const fn of dismissFns) await fn();
      await Promise.resolve();
      assert.equal(dismissSyncCalls, 1, '点击略过已唤醒世界书擦肩前兆必须触发 onStoryRoleScanSync 撤回旧扫描');
      assert.equal(fakeVars.stat_data.事件.任务情报板.剧情.前兆, undefined, '前兆节点应已被正式清除');

      // 5) #025 一审回归：启幕台预约离场原创老角 & 手输简称合流唤醒全名世界书前兆均不得吞掉 draftOut 或 disabled 警告
      const fakeTextarea = {
        tagName: 'TEXTAREA',
        value: '',
        disabled: false,
        readOnly: false,
        focused: false,
        focus() { this.focused = true; },
        dispatchEvent() {},
      };
      const prevQuerySelector = doc.querySelector;
      const prevLauncherOpen = ui.storyLauncherOpen;
      const prevRoleDraft = ui.storyRoleDraft;
      const prevThemeDraft = ui.storyThemeDraft;
      const prevInserted = ui.insertedPiece;
      doc.querySelector = (sel) => (sel === '#send_textarea' ? fakeTextarea : (prevQuerySelector ? prevQuerySelector.call(doc, sel) : null));
      try {
        // 5a) 离场原创往季主角预约：syncStoryRoleScan 返回 idle/空名，但仍须自动填入重逢引子
        const origOldStat = {
          主角: {},
          世界: { 地点: '银湾城', 时间: '复兴纪元490年-6月-15日' },
          关系列表: { '罗兰·维斯特': { 好感度: 55, 在场: false, 命定契约: false } },
          事件: {
            任务情报板: {
              区域键: '银湾城',
              区域: '银湾城',
              剧情: {
                已完结: [{ id: 'arc_1', 标题: '盐仓旧账', 主角名: '罗兰·维斯特', 来源: '原创', 季数: 1, 地点: '盐霜镇', 结局: '远行', 结案日: '复兴纪元488年-6月-1日', 结案消息数: 10 }],
              },
            },
          },
        };
        fakeVars.stat_data = structuredClone(origOldStat);
        ps.app = {
          onStoryRoleScanSync: async () => ({ supported: true, status: 'idle', roleName: '' }),
        };
        ui.storyLauncherOpen = true;
        ui.storyRoleDraft = '罗兰';
        ui.storyThemeDraft = '';
        ui.insertedPiece = '';
        fakeTextarea.value = '';
        const origState = readState(origOldStat, { chatCount: 80 });
        const origBanner = renderStoryBanner(origState.questBoard.storyArc, { bond: origState.questBoard.bond });
        const submitBtnsA = findNodes(origBanner, (n) => n.tagName === 'BUTTON' && (n.innerHTML || '').includes('预约启幕'));
        assert.equal(submitBtnsA.length, 1);
        for (const fn of submitBtnsA[0]._listeners?.get('click') || []) await fn();
        assert.match(fakeTextarea.value, /分道独行的罗兰/, '离场原创往季主角在启幕台预约后必须自动填入重逢引子（不得因 scanRes.roleName 为空被吞掉）');

        // 5b) 启幕台手输简称「赛琳」合流唤醒全名「赛琳·格雷」世界书擦肩前兆：既填入打听引子又保留 disabled 红字警告
        const mergeWbStat = {
          主角: {},
          世界: { 地点: '银湾城', 时间: '复兴纪元490年-6月-15日' },
          关系列表: { '赛琳·格雷': { 好感度: 55, 在场: false, 命定契约: false } },
          事件: {
            任务情报板: {
              区域键: '银湾城',
              区域: '银湾城',
              剧情: {
                已完结: [{ id: 'arc_s1', 标题: '霜港旧约', 主角名: '赛琳·格雷', 来源: '世界书', 季数: 1, 地点: '盐霜镇', 结局: '北上', 结案日: '复兴纪元488年-6月-1日', 结案消息数: 10 }],
                前兆: { id: 'arc_om2', 标题: '银湾重逢', 等级: 'B', 来源: '世界书', 形态: '擦肩', 季数: 2, 主角名: '赛琳·格雷', 称呼: '赛琳·格雷', 地点: '银湾城', 引子: '偶遇。', 消息数: 80 },
              },
            },
          },
        };
        fakeVars.stat_data = structuredClone(mergeWbStat);
        ps.app = {
          onStoryRoleScanSync: async () => ({
            supported: true,
            status: 'disabled',
            roleName: '赛琳·格雷',
            mode: 'omen',
            bookName: '命定之诗',
            entryName: '[角色]赛琳·格雷',
          }),
        };
        ui.storyLauncherOpen = true;
        ui.storyRoleDraft = '赛琳';
        ui.storyThemeDraft = '';
        ui.insertedPiece = '';
        fakeTextarea.value = '';
        const mergeState = readState(mergeWbStat, { chatCount: 90 });
        const mergeBanner = renderStoryBanner(mergeState.questBoard.storyArc, { bond: mergeState.questBoard.bond });
        const submitBtnsB = findNodes(mergeBanner, (n) => n.tagName === 'BUTTON' && (n.innerHTML || '').includes('预约启幕'));
        assert.equal(submitBtnsB.length, 1);
        for (const fn of submitBtnsB[0]._listeners?.get('click') || []) await fn();
        assert.match(fakeTextarea.value, /重逢的赛琳·格雷/, '手输简称合流唤醒擦肩前兆必须自动填入打听引子');
        assert.match(toastEl.textContent, /当前未启用/, '手输简称合流唤醒全名世界书前兆时不得吞掉 disabled 警告');
        assert.match(toastEl.className, /err/);
      } finally {
        doc.querySelector = prevQuerySelector;
        ui.storyLauncherOpen = prevLauncherOpen;
        ui.storyRoleDraft = prevRoleDraft;
        ui.storyThemeDraft = prevThemeDraft;
        ui.insertedPiece = prevInserted;
      }
    } finally {
      if (prevTh === undefined) delete globalThis.TavernHelper;
      else globalThis.TavernHelper = prevTh;
      if (prevSt === undefined) delete globalThis.SillyTavern;
      else globalThis.SillyTavern = prevSt;
      if (prevMvu === undefined) delete globalThis.Mvu;
      else globalThis.Mvu = prevMvu;
    }
  } finally {
    ui.storyRoleScan = prevScan;
    ps.app = prevApp;
    ps.root = prevRoot;
    ps._renderFn = prevRender;
    globalThis.document = prevDoc;
  }
});
