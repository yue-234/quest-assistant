import {
  test,
  assert,
  ejsSource,
  renderEjs,
  createMiniDom,
  renderDiaryView,
  assertCleanOutput,
  readState,
  abandonQuest,
  hasAiRemovedClosedEntries,
  hasExpiredDirectorLeads,
  hasPendingMaintenance,
  maintainQuestBoard,
  startBondQuestRequest,
  startStoryArcRequest,
  cancelStoryArcRequest,
  toggleStoryOmenLock,
  dismissStoryOmen,
  requestStoryArcWrap,
  removeActiveStoryArc,
  isStoryArcTitle,
  isStoryArcClimax,
  buildStoryRoleInquiryDraft,
  readStoryArcState,
  computeStoryArcMaintenance,
} from '../helpers/env.mjs';

const plotSrc = ejsSource
  .replace("const _wbRole = 'all';", "const _wbRole = 'plot';")
  .replace('// @role all', '// @role plot');
const updateSrc = ejsSource
  .replace("const _wbRole = 'all';", "const _wbRole = 'update';")
  .replace('// @role all', '// @role update');

test('新版剧情篇章 EJS 全生命周期：空闲零膨胀、三拍防跳拍、高潮轻静默、分道 10 日演进、自然收束与终局日记附注', () => {
  // 1) 空闲常规停留（无剧情节点）：plot / update 均不注入剧情篇章文案，且严格守住空闲轮长度门禁
  const idleStat = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-4月-12日-10:00' },
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        更新日: '复兴纪元488年-4月-12日',
        余波: { 风车镇: ['[绿]【磨坊丰收】粮仓充足。'] },
        列表: [
          { id: 'q1', 类别: '本地主线', 等级: 'C', 标题: '磨坊铜轴', 方式: '委托', 预期收益: ['a', 'b', 'c'] },
          { id: 'q2', 类别: '支线任务', 等级: 'D', 标题: '采集草药', 方式: '委托', 预期收益: ['a', 'b'] },
          { id: 'q3', 类别: '支线任务', 等级: 'D', 标题: '夜巡粮仓', 方式: '委托', 预期收益: ['a', 'b'] },
        ],
      },
    },
  };
  const idlePlot = renderEjs(idleStat, { source: plotSrc });
  const idleUpd = renderEjs(idleStat, { source: updateSrc });
  assert.equal((idlePlot.match(/\*\*[^*]+\*\*/g) || []).length, 0);
  assertCleanOutput(idleUpd, 'story-idle-upd');
  assert.doesNotMatch(idlePlot, /剧情篇章|剧情前兆/);
  assert.doesNotMatch(idleUpd, /剧情篇章更新|进行中剧情|待开启剧情|剧情前兆/);
  assert.ok(idleUpd.length < 2550, `空闲 update 长度须守住 < 2550 门禁（当前 ${idleUpd.length}）`);

  // 2) 进行中三拍（变局 + 分道满 10 日）：双条目与 all 模式授权齐平、不误判跳过写入
  const awayDueStat = {
    世界: { 地点: '灰港城', 时间: '复兴纪元488年-4月-28日-10:00' },
    事件: {
      任务情报板: {
        区域键: '灰港城',
        区域: '灰港城',
        更新日: '复兴纪元488年-4月-28日',
        任务日记: [
          { 任务id: 'arc_9f3a', 标题: '锈铁港的断徽骑士', 类别: '剧情任务', 区域: '灰港城', 日期: '复兴纪元488年-4月-13日', 结局: '推进中', 心情: '沉重', 正文: '在码头救下断徽骑士。', 角注: '盐船沉没必有隐情。' },
        ],
        剧情: {
          进行中: {
            id: 'arc_9f3a',
            标题: '锈铁港的断徽骑士',
            等级: 'B',
            阶段: '变局',
            地点: '盐霜镇',
            更新日: '复兴纪元488年-4月-18日',
            主角: {
              姓名: '罗兰·维斯特',
              来源: '原创',
              身份: '被剥夺爵位的维斯特家次子',
              执念: '想洗雪家族污名，却怕掌权后变成父兄那样的冷血领主',
              印象: '见识过<user>在码头毫不手软的手段，开始动摇自己固守的规矩',
            },
            现状: '盐商同盟封锁盐霜镇销毁沉船总账，老管家暗中阻挠彻查；罗兰面临公开账簿还是私下交易的两难',
            纪要: ['起势·灰港城：<user>介入码头伏击救下罗兰并查出盐船沉没系人为'],
            分道: true,
            待收束: false,
          },
        },
        列表: [
          { id: 'q1', 类别: '本地主线', 等级: 'C', 标题: '港务封仓', 方式: '委托', 预期收益: ['a', 'b', 'c'] },
          { id: 'q2', 类别: '支线任务', 等级: 'D', 标题: '修补缆绳', 方式: '委托', 预期收益: ['a', 'b'] },
          { id: 'q3', 类别: '支线任务', 等级: 'D', 标题: '港口巡逻', 方式: '委托', 预期收益: ['a', 'b'] },
        ],
      },
    },
  };
  const awayPlot = renderEjs(awayDueStat, { source: plotSrc });
  const awayUpd = renderEjs(awayDueStat, { source: updateSrc });
  const awayAll = renderEjs(awayDueStat, { source: ejsSource });
  assert.equal((awayPlot.match(/\*\*[^*]+\*\*/g) || []).length, 0);
  assertCleanOutput(awayUpd, 'story-away-upd');
  assertCleanOutput(awayAll, 'story-away-all');
  assert.match(awayPlot, /剧情篇章（锈铁港的断徽骑士｜B级｜变局｜分道｜盐霜镇）/);
  assert.match(awayPlot, /不写入 `\/任务列表`/);
  assert.match(awayPlot, /单拍至少经 2~3 次实质互动推进后再跨拍/);
  assert.match(awayPlot, /当前已分道满 10 日/);
  assert.match(awayPlot, /荒野或隔绝环境不强行安排信使/);
  assert.match(awayUpd, /与分道剧情演进都属于后台推演指令/);
  assert.match(awayUpd, /本轮触发分道演进（已分道满 10 日）/);
  assert.match(awayUpd, /日记续写索引：0/);
  assert.match(awayUpd, /终局主篇或终局续篇末尾可附 1 项可选 `"附注"/);
  assert.doesNotMatch(awayUpd, /以上都没有变动（含本轮刚跨城）时跳过写入任务情报板/);
  assert.match(awayAll, /本轮为后台推演指令，即使最新正文未直接描写也结合设定写入/);
  assert.doesNotMatch(`${awayPlot}\n${awayUpd}\n${awayAll}`, /玩家|不刷信使|零魔改|强套|双档红线|史诗日记/);

  // 3) 终局高潮态（终局 && !分道）：自动触发在板目录轻静默、旅途见闻静音与导演引信避让
  const climaxStat = JSON.parse(JSON.stringify(awayDueStat));
  climaxStat.事件.任务情报板.剧情.进行中.阶段 = '终局';
  climaxStat.事件.任务情报板.剧情.进行中.分道 = false;
  climaxStat.事件.任务情报板.导演状态 = {
    待引爆: [{ 标题: '旧案', 类型: '假象余震', 引信: '印泥异样', 触发后消息数: 1, 过期消息数: 20 }],
  };
  const climaxPlot = renderEjs(climaxStat, { source: plotSrc, chat: new Array(6).fill({ is_user: false, mes: '对决' }) });
  const climaxUpd = renderEjs(climaxStat, { source: updateSrc, chat: new Array(6).fill({ is_user: false, mes: '对决' }) });
  assert.equal(isStoryArcClimax(climaxStat), true);
  assert.match(climaxPlot, /当前处于终局高潮：聚焦收束本篇，不主动引入无关本地委托招揽/);
  assert.match(climaxPlot, /在板可接（当前优先剧情篇章终局，不主动展开/);
  assert.doesNotMatch(climaxUpd, /旅途见闻:/, '终局高潮态应静音旅途见闻');
  assert.doesNotMatch(climaxUpd, /因果引爆/, '终局高潮态应暂缓导演因果引爆');
  assert.equal(hasExpiredDirectorLeads(climaxStat, { chatCount: 30 }), false, '终局高潮态应保护导演引信不误过期');

  // 4) 待收束（自然收束）与世界书角色待开启（+6 宽限）
  const wrapStat = JSON.parse(JSON.stringify(climaxStat));
  wrapStat.事件.任务情报板.剧情.进行中.待收束 = true;
  const wrapUpd = renderEjs(wrapStat, { source: updateSrc });
  assert.match(wrapUpd, /本轮收到「自然收束」信号：在正文中自然写出与「罗兰·维斯特」分道或淡出/);
  assert.match(wrapUpd, /"op": "remove", "path": "\/事件\/任务情报板\/剧情\/进行中"/);
  assert.doesNotMatch(wrapUpd, /以上都没有变动（含本轮刚跨城）时跳过写入任务情报板/);

  const pendingWbStat = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-4月-12日' },
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        更新日: '复兴纪元488年-4月-12日',
        剧情: { 待开启: { 角色名: '艾琳', 题材倾向: '边疆瘟疫风波', 消息数: 10 } },
        列表: [
          { id: 'q1', 类别: '本地主线', 等级: 'C', 标题: '风车检修', 方式: '委托', 预期收益: ['a', 'b', 'c'] },
          { id: 'q2', 类别: '支线任务', 等级: 'D', 标题: '支A', 方式: '委托', 预期收益: ['a', 'b'] },
          { id: 'q3', 类别: '支线任务', 等级: 'D', 标题: '支B', 方式: '委托', 预期收益: ['a', 'b'] },
        ],
      },
    },
  };
  const chat16 = Array.from({ length: 16 }, (_, i) => ({ is_user: i % 2 === 0, is_system: false, mes: '打听艾琳' }));
  const chat18 = Array.from({ length: 18 }, (_, i) => ({ is_user: i % 2 === 0, is_system: false, mes: '继续走走' }));
  const pendPlotOk = renderEjs(pendingWbStat, { source: plotSrc, chat: chat16 });
  const pendUpdOk = renderEjs(pendingWbStat, { source: updateSrc, chat: chat16 });
  const pendPlotExpired = renderEjs(pendingWbStat, { source: plotSrc, chat: chat18 });
  assert.match(pendPlotOk, /指定世界书角色：艾琳/);
  assert.match(pendPlotOk, /不篡改过往、不硬套原创原型、不写 `\/任务列表`/);
  assert.match(pendUpdOk, /收到围绕角色「艾琳」的启幕预约/);
  assert.match(pendUpdOk, /没有原设定时不立项、保留 `待开启`/);
  assert.doesNotMatch(pendPlotExpired, /剧情篇章启幕/, '超过 +6 消息宽限的 待开启 应自动失效');
});

test('新版剧情篇章：新城镇 35% 偶遇（独立 PRNG/非 init）、未锁定前兆显式清理、余震双分支与 qa_event_hooks 避让', () => {
  // 1) init 绝不触发新城镇偶遇；首次抵达未访问新城镇按独立 PRNG 采样命中 35% 偶遇
  const initOut = renderEjs({ 世界: { 地点: '铁炉堡', 时间: '复兴纪元488年-5月-1日' }, 事件: {} }, { source: updateSrc });
  assert.doesNotMatch(initOut, /首次抵达新城镇偶遇/, 'init 模式不得触发新城镇偶遇');

  let omenHits = 0;
  for (let i = 1; i <= 30; i += 1) {
    const relocStat = {
      世界: { 地点: `星港城${i}`, 时间: `复兴纪元488年-5月-${(i % 25) + 1}日` },
      事件: {
        任务情报板: {
          区域键: '旧城镇',
          区域: '旧城镇',
          更新日: '复兴纪元488年-5月-1日',
          区域访问日: { 旧城镇: '复兴纪元488年-5月-1日' },
          余波: { 旧城镇: ['[绿]【平稳】正常。'] },
          列表: [{ id: 'q1', 类别: '支线任务', 等级: 'D', 标题: '旧城巡防', 预期收益: ['金币 ×10'] }],
        },
      },
    };
    const out = renderEjs(relocStat, { source: updateSrc });
    if (out.includes('首次抵达新城镇偶遇')) omenHits += 1;
  }
  assert.ok(omenHits >= 3 && omenHits <= 20, `30 次首访新城镇采样应稳定命中约 35% 偶遇（当前 ${omenHits}/30）`);

  // 2) 未锁定旧前兆在 rescan 时显式输出 remove，锁定前兆保留不删；非同区未锁定前兆在普通停留轮不空转注入立项 Patch
  const unlockedOmenRescan = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-5月-10日' },
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        更新日: '复兴纪元488年-5月-9日',
        待重扫: { 楼层: '4', 消息数: '5' },
        剧情: { 前兆: { id: 'arc_1111', 标题: '旧前兆', 等级: 'B', 来源: '原创', 主角名: '甲', 地点: '风车镇', 引子: '风声', 锁定: false } },
        列表: [],
      },
    },
  };
  const rescanOut = renderEjs(unlockedOmenRescan, { source: updateSrc, chat: new Array(6).fill({}), lastUserMessageId: 5 });
  assert.match(rescanOut, /清理未锁定旧前兆：执行 `\{ "op": "remove", "path": "\/事件\/任务情报板\/剧情" \}`/);

  const lockedOmenRescan = JSON.parse(JSON.stringify(unlockedOmenRescan));
  lockedOmenRescan.事件.任务情报板.剧情.前兆.锁定 = true;
  const lockedOut = renderEjs(lockedOmenRescan, { source: updateSrc, chat: new Array(6).fill({}), lastUserMessageId: 5 });
  assert.doesNotMatch(lockedOut, /清理未锁定旧前兆/);

  const remoteOmenIdle = {
    世界: { 地点: '铁炉堡', 时间: '复兴纪元488年-5月-10日' },
    事件: {
      任务情报板: {
        区域键: '铁炉堡',
        区域: '铁炉堡',
        更新日: '复兴纪元488年-5月-10日',
        剧情: { 前兆: { id: 'arc_2222', 标题: '远方前兆', 等级: 'B', 来源: '原创', 主角名: '远方客', 地点: '雾晶港', 引子: '远方风声', 锁定: false } },
        列表: [
          { id: 'q1', 类别: '本地主线', 等级: 'C', 标题: '铁炉检修', 方式: '委托', 预期收益: ['a', 'b', 'c'] },
          { id: 'q2', 类别: '支线任务', 等级: 'D', 标题: '支A', 方式: '委托', 预期收益: ['a', 'b'] },
          { id: 'q3', 类别: '支线任务', 等级: 'D', 标题: '支B', 方式: '委托', 预期收益: ['a', 'b'] },
        ],
      },
    },
  };
  const remoteUpd = renderEjs(remoteOmenIdle, { source: updateSrc });
  assert.doesNotMatch(remoteUpd, /剧情篇章更新:/, '非同区且未锁定、未被提及的远方前兆不应在 update 空转注入立项 Patch');

  // 3) 【假象余震】双分支：已有进行中史诗（变局非高潮）时，余震降级为 3 栏高阶本地主线二段
  const activeStoryWithLead = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-5月-10日' },
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        更新日: '复兴纪元488年-5月-10日',
        导演状态: {
          待引爆: [{ 标题: '旧磨坊案', 区域: '风车镇', 类型: '假象余震', 引信: '焦黑齿轮刻有王都印记', 触发后消息数: 2, 过期消息数: 15 }],
        },
        剧情: {
          进行中: {
            id: 'arc_aaaa',
            标题: '在演史诗',
            等级: 'B',
            阶段: '变局',
            地点: '风车镇',
            更新日: '复兴纪元488年-5月-10日',
            主角: { 姓名: '罗兰', 来源: '原创', 身份: '骑士' },
            现状: '调查中',
            分道: false,
          },
        },
        列表: [
          { id: 'q1', 类别: '本地主线', 等级: 'C', 标题: '主A', 方式: '委托', 预期收益: ['a', 'b', 'c'] },
          { id: 'q2', 类别: '支线任务', 等级: 'D', 标题: '支A', 方式: '委托', 预期收益: ['a', 'b'] },
          { id: 'q3', 类别: '支线任务', 等级: 'D', 标题: '支B', 方式: '委托', 预期收益: ['a', 'b'] },
        ],
      },
    },
  };
  const downgradedLeadOut = renderEjs(activeStoryWithLead, {
    source: updateSrc,
    chat: new Array(6).fill({ is_user: false, mes: '闲逛' }),
  });
  assert.match(downgradedLeadOut, /因果引爆（高阶本地主线二段）/);
  assert.match(downgradedLeadOut, /类别固定为 `本地主线`、3 栏、假象余震/);

  // 4) qa_event_hooks.story.yield 暂停分道演进
  const hookYieldStat = JSON.parse(JSON.stringify(activeStoryWithLead));
  hookYieldStat.事件.任务情报板.剧情.进行中.分道 = true;
  hookYieldStat.事件.任务情报板.剧情.进行中.更新日 = '复兴纪元488年-4月-20日';
  delete hookYieldStat.事件.任务情报板.导演状态;
  const yieldedOut = renderEjs(hookYieldStat, {
    source: updateSrc,
    eventHooks: { ev1: { active: true, title: '主线事件', story: { yield: true } } },
  });
  assert.doesNotMatch(yieldedOut, /本轮触发分道演进/, 'qa_event_hooks.story.yield 应暂停分道演进');
});

test('新版剧情篇章前端动作、4 处防手滑守卫、防剧透视图与后台维护幂等闭环', () => {
  const baseStat = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-6月-1日' },
    关系列表: { 艾琳: { 好感度: 40, 在场: true } },
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        更新日: '复兴纪元488年-6月-1日',
        列表: [],
      },
    },
  };

  // 1) 启幕台预约：指定未入队世界书角色返回打听引子句；屏蔽角色拦截；同角色羁绊互斥
  const unlistedReq = startStoryArcRequest(baseStat, { roleName: '拉阿德', theme: '风暴旧约', chatCount: 10 });
  assert.ok(!unlistedReq.error);
  assert.equal(unlistedReq.needsKeywordTrigger, true);
  assert.equal(unlistedReq.draftText, buildStoryRoleInquiryDraft('拉阿德'));
  assert.equal(unlistedReq.stat.事件.任务情报板.剧情.待开启.角色名, '拉阿德');

  const blockedReq = startStoryArcRequest(baseStat, {
    roleName: '艾琳',
    eventHooks: { mod1: { active: true, title: '艾琳个人线', story: { blockCharacters: ['艾琳'] } } },
  });
  assert.match(blockedReq.error, /活跃事件链占用/);

  const canceled = cancelStoryArcRequest(unlistedReq.stat);
  assert.equal(canceled.stat.事件.任务情报板.剧情, undefined, '取消唯一子键后应清空空壳 剧情 节点');

  // 2) 防剧透视图 + 4 处 isStoryArcTitle 守卫 + 悬浮球红点 progressSignature + 日记终局附注解析
  const activeWithAccidentalFormal = {
    世界: { 地点: '盐霜镇', 时间: '复兴纪元488年-6月-5日' },
    关系列表: { 艾琳: { 好感度: 40, 在场: true } },
    任务列表: { 锈铁港的断徽骑士: { 状态: '进行中', 进展: '误写进原版任务列表' } },
    事件: {
      任务情报板: {
        区域键: '盐霜镇',
        区域: '盐霜镇',
        更新日: '复兴纪元488年-6月-5日',
        任务日记: [
          {
            任务id: 'arc_9f3a',
            标题: '锈铁港的断徽骑士',
            类别: '剧情任务',
            区域: '盐霜镇',
            日期: '复兴纪元488年-6月-5日',
            结局: '完成',
            心情: '释然',
            正文: '一路同行至终局。',
            角注: '他终于走出了家族阴影。',
            续篇: [{ 日期: '复兴纪元488年-6月-6日', 标签: '终局', 心情: '微酸', 正文: '黎明前他在港湾告别。', 附注: '若将来海风再起，我会在灯塔下等你。' }],
          },
        ],
        剧情: {
          进行中: {
            id: 'arc_9f3a',
            标题: '锈铁港的断徽骑士',
            等级: 'B',
            阶段: '变局',
            地点: '盐霜镇',
            更新日: '复兴纪元488年-6月-1日',
            主角: {
              姓名: '艾琳',
              来源: '世界书',
              身份: '见习牧师',
              执念: '绝不能暴露给前端的隐藏执念',
              印象: '绝不能暴露给前端的隐藏印象',
            },
            现状: '绝不能暴露给前端的幕后现状',
            纪要: ['起势·风车镇：共同应对瘟疫初现'],
            分道: false,
            待收束: false,
          },
        },
        列表: [],
      },
    },
  };
  const uiState = readState(activeWithAccidentalFormal);
  assert.equal(uiState.questBoard.items.length, 0, '模型手滑写入 /任务列表 的剧情篇章不应在委托板生成重复 formal 卡');
  assert.equal(uiState.questBoard.counts.story, 0);
  assert.equal(uiState.questBoard.storyArc.active.hero.name, '艾琳');
  assert.equal(uiState.questBoard.storyArc.active.hero.obsession, undefined, '前端视图不得泄露后台 执念');
  assert.equal(uiState.questBoard.storyArc.active.hero.impression, undefined, '前端视图不得泄露后台 印象');
  assert.equal(uiState.questBoard.storyArc.active.situation, undefined, '前端视图不得泄露后台 现状');
  assert.ok(uiState.questBoard.progressSignature.includes('sa:act:arc_9f3a|变局|盐霜镇|1|0'), 'progressSignature 须包含剧情篇章指纹以点亮红点');
  assert.equal(uiState.questBoard.diaryEntries[0].sequels[0].epilogue, '若将来海风再起，我会在灯塔下等你。');
  assert.equal(isStoryArcTitle(activeWithAccidentalFormal, '锈铁港的断徽骑士'), true);
  assert.match(abandonQuest(activeWithAccidentalFormal, 'formal:锈铁港的断徽骑士', '锈铁港的断徽骑士').error, /委托板顶部的「剧情篇章」/);
  assert.match(startBondQuestRequest(activeWithAccidentalFormal, '艾琳', 50).error, /正在进行剧情篇章/);

  // 3) 40-notes-board-state.js 防倒灌 _formalOnlyPlotRule
  const formalGuardPlot = renderEjs(activeWithAccidentalFormal, { source: plotSrc });
  assert.doesNotMatch(formalGuardPlot, /外部任务推进:/, '手滑写入 /任务列表 的史诗标题不得倒灌外部任务推进规则');

  // 4) closing.js 不对误写 /任务列表 的史诗标题补捕结案回执
  const closedAccidental = JSON.parse(JSON.stringify(activeWithAccidentalFormal));
  delete closedAccidental.任务列表.锈铁港的断徽骑士;
  assert.equal(hasAiRemovedClosedEntries(closedAccidental, { prevStat: activeWithAccidentalFormal }), false);

  // 5) 双模式收束与前兆锁定
  const wrapped = requestStoryArcWrap(activeWithAccidentalFormal);
  assert.equal(wrapped.stat.事件.任务情报板.剧情.进行中.待收束, true);
  const unwrapped = requestStoryArcWrap(wrapped.stat, { cancel: true });
  assert.equal(unwrapped.stat.事件.任务情报板.剧情.进行中.待收束, false);
  const silentlyRemoved = removeActiveStoryArc(activeWithAccidentalFormal);
  assert.equal(silentlyRemoved.stat.事件.任务情报板.剧情, undefined);
  assert.equal(
    computeStoryArcMaintenance(silentlyRemoved.stat, { prevStat: activeWithAccidentalFormal, chatCount: 20 }).interludeAction,
    null,
    '静默移除不应触发间章冷却',
  );
  assert.equal(
    hasPendingMaintenance(silentlyRemoved.stat, { historyStats: [activeWithAccidentalFormal], chatCount: 20 }),
    false,
    '静默移除不应触发任何待维护间章或结算',
  );

  const omenBase = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-6月-1日' },
    事件: { 任务情报板: { 剧情: { 前兆: { id: 'arc_1', 标题: '暗巷风声', 锁定: false } } } },
  };
  const lockedRes = toggleStoryOmenLock(omenBase);
  assert.equal(lockedRes.locked, true);
  const dismissedRes = dismissStoryOmen(lockedRes.stat);
  assert.equal(dismissedRes.stat.事件.任务情报板.剧情, undefined);

  // 6) 后台维护：切入 分道 自动校准 更新日（防切分道当天误爆 10 日演进）
  const enteredAwayStat = JSON.parse(JSON.stringify(activeWithAccidentalFormal));
  enteredAwayStat.事件.任务情报板.剧情.进行中.分道 = true;
  assert.equal(computeStoryArcMaintenance(enteredAwayStat, { prevStat: activeWithAccidentalFormal, chatCount: 20 }).changed, true);
  const calibrated = maintainQuestBoard(enteredAwayStat, { historyStats: [activeWithAccidentalFormal], chatCount: 20 });
  assert.equal(calibrated.stat.事件.任务情报板.剧情.进行中.更新日, '复兴纪元488年-6月-5日');

  // 7) 后台维护：终局正常归档 -> hasPendingMaintenance + maintainQuestBoard 双入口幂等开 +6 间章、降冷却、顺延引信、不被同轮 50 档羁绊砍成 +2，到期自动清幂等水印
  const prevWithBond50 = JSON.parse(JSON.stringify(activeWithAccidentalFormal));
  prevWithBond50.事件.任务情报板.导演状态 = {
    余震冷却: 3,
    待引爆: [{ 标题: '旧案', 类型: '假象余震', 引信: '裂痕', 触发后消息数: 22, 过期消息数: 30 }],
  };
  prevWithBond50.事件.任务情报板.羁绊 = { 进行中: { 角色: '菲娜', 档位: 50, 类型: '破冰', 标题: '林间微光', 阶段: '推进' } };
  const archivedCur = JSON.parse(JSON.stringify(prevWithBond50));
  delete archivedCur.事件.任务情报板.剧情.进行中;
  archivedCur.事件.任务情报板.剧情.已完结 = [
    { id: 'arc_9f3a', 标题: '锈铁港的断徽骑士', 主角名: '艾琳', 结局: '守住小镇并重整教会药房', 结案日: '复兴纪元488年-6月-5日' },
  ];
  // 同轮 50 档羁绊也结案，验证 storyInterludeOpenedThisTick 保护 +6 间章不被砍成 +2
  delete archivedCur.事件.任务情报板.羁绊.进行中;
  archivedCur.事件.任务情报板.羁绊.解锁50 = ['菲娜'];

  assert.equal(hasPendingMaintenance(archivedCur, { historyStats: [prevWithBond50], chatCount: 20 }), true);
  const settled = maintainQuestBoard(archivedCur, { historyStats: [prevWithBond50], chatCount: 20 });
  assert.equal(settled.stat.事件.任务情报板.导演状态.间章至消息数, 26, '终局归档须开 +6 间章且不被同轮 50 档羁绊收束砍成 +2');
  assert.equal(settled.stat.事件.任务情报板.导演状态.余震冷却, 2, '终局归档须扣减 1 点余震冷却');
  assert.equal(Number(settled.stat.事件.任务情报板.导演状态.待引爆[0].触发后消息数), 26, '待引爆引信须顺延至间章之后');
  assert.deepEqual(settled.stat.事件.任务情报板.剧情.已结算间章, { id: 'arc_9f3a', 至消息数: 26 });

  // 再次对已结算状态运行维护（同一 prevStat 下严格幂等，不重开间章、不二次扣冷却）
  assert.equal(
    computeStoryArcMaintenance(settled.stat, { prevStat: prevWithBond50, chatCount: 21 }).changed,
    false,
    '已结算间章水印应阻断重复结算',
  );

  // 间章到期（chatCount = 26）：若无中间 MVU 楼层且 prevStat 仍指向刚结案的 prevWithBond50，则保留水印防止二次重开间章与重复扣冷却
  const noMidFloorExpire = computeStoryArcMaintenance(settled.stat, { prevStat: prevWithBond50, chatCount: 26 });
  assert.equal(noMidFloorExpire.changed, false, '无中间楼层时不得清掉水印导致二次触发间章与扣冷却');

  // 有中间楼层（prevStat 已不含旧进行中篇章）后，到期自动清理过期水印
  const postExpirePlan = computeStoryArcMaintenance(settled.stat, { prevStat: settled.stat, chatCount: 26 });
  assert.equal(postExpirePlan.changed, true);
  assert.equal(postExpirePlan.nextStory['已结算间章'], undefined, '间章到期后应清理一次性水印');
});

test('剧情篇章事件链礼让收口：暂停待开启立项、折叠进行中推进规则并保活顺延待开启', () => {
  const activeBase = {
    世界: { 地点: '苍风王国-星辉城', 时间: '复兴纪元488年-6月-5日' },
    关系列表: { 艾琳: { 好感度: 40, 关系: '同伴' } },
    任务列表: {},
    事件: {
      开启: true,
      标题: '血姬降临',
      阶段: '第二幕',
      结束: false,
      任务情报板: {
        区域键: 'xinghui',
        区域: '星辉城',
        更新日: '复兴纪元488年-6月-5日',
        余波: { 星辉城: ['[绿]【市集兴旺】一切如常'] },
        列表: [
          { id: 'l1', 类别: '本地主线', 等级: 'B', 标题: '南门旧账', 方式: '调查', 引导: '酒馆', 地点: '星辉城', 摘要: '核查旧账。', 预期收益: ['100金币', '商会推荐信', '旧徽章'], 更新日: '复兴纪元488年-6月-5日' },
        ],
        剧情: {
          进行中: {
            id: 'arc_9f3a',
            标题: '锈铁港的断徽骑士',
            等级: 'A',
            阶段: '变局',
            地点: '星辉城',
            更新日: '复兴纪元488年-6月-1日',
            主角: { 姓名: '艾琳', 来源: '世界书', 身份: '前圣堂学徒', 执念: '守住小镇药房', 印象: '值得信赖的同伴' },
            现状: '商会逼迁升级，镇民开始分裂。',
            纪要: ['起势：药房遭恶意查封，艾琳决定留下交涉。'],
            分道: false,
            待收束: false,
          },
        },
      },
    },
  };

  const mkChat = (n) => new Array(n).fill({ is_user: false, mes: '推进' });

  // 1) 原版主线事件开启时：plot / update / all 均折叠为 1 行礼让提示，不注入当拍推进规则或 Patch
  const plotOut = renderEjs(activeBase, { source: plotSrc, chat: mkChat(20) });
  assert.match(plotOut, /剧情篇章礼让:/);
  assert.match(plotOut, /暂缓推进/);
  assert.doesNotMatch(plotOut, /后台执念：|推进规则: 本篇以「艾琳」/);

  const updOut = renderEjs(activeBase, { source: updateSrc, chat: mkChat(20) });
  assert.match(updOut, /剧情篇章礼让:/);
  assert.match(updOut, /跳过 `\/事件\/任务情报板\/剧情` 更新/);
  assert.doesNotMatch(updOut, /剧情篇章更新:/);
  assert.doesNotMatch(updOut, /剧情篇章「锈铁港的断徽骑士」跨拍或终局结案时/);

  const allOut = renderEjs(activeBase, { source: ejsSource, chat: mkChat(20) });
  const yieldMatches = allOut.match(/剧情篇章礼让:/g) || [];
  assert.equal(yieldMatches.length, 1, 'all 模式下礼让提示应只出现 1 次不重复');
  assert.doesNotMatch(allOut, /剧情篇章更新:/);

  // 2) qa_event_hooks 声明 story.yield 时，待开启预约暂缓立项，不输出启幕引导与立项 Patch
  const pendingStat = {
    世界: { 地点: '苍风王国-星辉城', 时间: '复兴纪元488年-6月-5日' },
    任务列表: {},
    事件: {
      任务情报板: {
        区域键: 'xinghui',
        区域: '星辉城',
        更新日: '复兴纪元488年-6月-5日',
        余波: { 星辉城: ['[绿]【市集兴旺】一切如常'] },
        列表: [
          { id: 'l1', 类别: '本地主线', 等级: 'B', 标题: '南门旧账', 方式: '调查', 引导: '酒馆', 地点: '星辉城', 摘要: '核查旧账。', 预期收益: ['100金币', '商会推荐信', '旧徽章'], 更新日: '复兴纪元488年-6月-5日' },
        ],
        剧情: {
          待开启: { 角色名: '', 题材倾向: '边城疑云', 消息数: 10 },
        },
      },
    },
  };
  const storyYieldHooks = {
    ext_arc: { active: true, title: '长夜钟声', stage: '钟楼对峙', story: { yield: true } },
  };
  const pendPlotYield = renderEjs(pendingStat, { source: plotSrc, chat: mkChat(12), eventHooks: storyYieldHooks });
  const pendUpdYield = renderEjs(pendingStat, { source: updateSrc, chat: mkChat(12), eventHooks: storyYieldHooks });
  assert.doesNotMatch(pendPlotYield, /剧情篇章启幕/);
  assert.doesNotMatch(pendUpdYield, /收到原创剧情篇章启幕预约|剧情篇章更新:/);

  // 3) 100 档羁绊终章进行中时，同样触发礼让收口
  const bond100Stat = JSON.parse(JSON.stringify(pendingStat));
  bond100Stat.关系列表 = { 艾琳: { 好感度: 100, 关系: '同伴' } };
  bond100Stat.事件.任务情报板.羁绊 = {
    进行中: { 角色: '艾琳', 档位: 100, 类型: '终章', 标题: '星辉之誓', 阶段: '二幕' },
  };
  const bond100Plot = renderEjs(bond100Stat, { source: plotSrc, chat: mkChat(12) });
  assert.doesNotMatch(bond100Plot, /剧情篇章启幕/);

  // 4) 后台维护：礼让期（超过 +6 消息）不仅暂停清理 待开启，还顺延消息数防解冻即刻蒸发，且同楼幂等
  assert.equal(
    hasPendingMaintenance(pendingStat, { chatCount: 20, eventHooks: storyYieldHooks }),
    true,
    '礼让期 chatCount 推进时应顺延 待开启.消息数',
  );
  const maintainedYield = maintainQuestBoard(pendingStat, { chatCount: 20, eventHooks: storyYieldHooks });
  assert.ok(maintainedYield.stat.事件.任务情报板.剧情.待开启, '礼让期超过 +6 消息不得清理 待开启');
  assert.equal(maintainedYield.stat.事件.任务情报板.剧情.待开启.消息数, 20, '待开启.消息数 应顺延至当前消息数');
  assert.equal(
    hasPendingMaintenance(maintainedYield.stat, { chatCount: 20, eventHooks: storyYieldHooks }),
    false,
    '同楼再次检查维护应严格幂等',
  );

  // 礼让结束后（active: false），待开启在下一轮立即被世界书识别并恢复启幕
  const afterYieldOut = renderEjs(maintainedYield.stat, {
    source: plotSrc,
    chat: mkChat(21),
    eventHooks: { ext_arc: { active: false, title: '长夜钟声' } },
  });
  assert.match(afterYieldOut, /剧情篇章启幕/);
  assert.match(afterYieldOut, /按指定倾向在当地西幻风土中展开/, '手填题材倾向时应走短尾分支');
  assert.doesNotMatch(afterYieldOut, /可参考方向：|参考原型「/, '手填题材倾向时不得再强拼随机原型');
  assert.doesNotMatch(afterYieldOut, /远征开拓|学术执念|失控造物|学者研究|工匠测绘|蒸汽机械/, '启幕文案不得出现学术工匠或反面禁词');

  // 非礼让期超过 +6 仍正常过期清理
  const nonYieldPlan = computeStoryArcMaintenance(pendingStat, { chatCount: 20 });
  assert.equal(nonYieldPlan.changed, true);
  assert.equal(nonYieldPlan.nextStory, null, '非礼让期超 +6 仍应清理过期 待开启');
});

test('委托板胶囊命名防撞：纯事件链显示事件链 N，含老档剧情任务仍显示剧情 N', () => {
  // 场景 A：仅存在原版主线事件链或 qa_event_hooks（默认 category: 剧情任务，无旧版 6 栏剧情任务）
  const onlyChainsStat = {
    世界: { 地点: '苍风王国-星辉城', 时间: '复兴纪元488年-6月-5日' },
    任务列表: {},
    事件: {
      开启: true,
      标题: '血姬降临',
      阶段: '序章',
      结束: false,
      任务情报板: {
        区域键: 'xinghui',
        区域: '星辉城',
        更新日: '复兴纪元488年-6月-5日',
        列表: [
          { id: 'l1', 类别: '本地主线', 等级: 'B', 标题: '南门旧账', 方式: '调查', 引导: '酒馆', 地点: '星辉城', 摘要: '核查旧账。', 预期收益: ['100金币', '商会推荐信', '旧徽章'] },
        ],
      },
    },
  };
  const qbChainsOnly = readState(onlyChainsStat, {
    eventHooks: { ext_1: { active: true, title: '斯芬克斯的谜题', stage: '第一问' } },
  }).questBoard;
  assert.equal(qbChainsOnly.counts.story, 2);
  assert.equal(qbChainsOnly.counts.storyOnlyEventChains, true, '全为事件链时应标记 storyOnlyEventChains = true');

  // 场景 B：混入老档遗留的 6 栏剧情任务（非事件链）
  const mixedStat = JSON.parse(JSON.stringify(onlyChainsStat));
  mixedStat.事件.任务情报板.列表.unshift({
    id: 'legacy_s1',
    类别: '剧情任务',
    等级: 'A',
    标题: '旧档残篇',
    方式: '调查',
    引导: '港口',
    地点: '星辉城',
    摘要: '老档残留。',
    预期收益: ['奖励1', '奖励2', '奖励3', '奖励4', '奖励5', '奖励6'],
  });
  const qbMixed = readState(mixedStat, {
    eventHooks: { ext_1: { active: true, title: '斯芬克斯的谜题', stage: '第一问' } },
  }).questBoard;
  assert.equal(qbMixed.counts.story, 3);
  assert.equal(qbMixed.counts.storyOnlyEventChains, false, '存在老档非事件链剧情任务时应保持显示剧情 N');
});

test('剧情篇章三拍本地节奏提示：plot/all 按阶段精准映射，update/礼让/待收束/空闲严格零注入', () => {
  const mkStageStat = (stage, extra = {}) => ({
    世界: { 地点: '苍风王国-星辉城', 时间: '复兴纪元488年-6月-5日' },
    任务列表: {},
    事件: {
      ...(extra.mainEvent ? { 开启: true, 标题: '血姬降临', 阶段: '第二幕', 结束: false } : {}),
      任务情报板: {
        区域键: 'xinghui',
        区域: '星辉城',
        更新日: '复兴纪元488年-6月-5日',
        余波: { 星辉城: ['[绿]【市集兴旺】一切如常'] },
        列表: [
          { id: 'l1', 类别: '本地主线', 等级: 'B', 标题: '南门旧账', 方式: '调查', 引导: '酒馆', 地点: '星辉城', 摘要: '核查旧账。', 预期收益: ['100金币', '商会推荐信', '旧徽章'], 更新日: '复兴纪元488年-6月-5日' },
        ],
        剧情: {
          进行中: {
            id: 'arc_pace',
            标题: '灰塔余烬',
            等级: 'A',
            阶段: stage,
            地点: '星辉城',
            更新日: '复兴纪元488年-6月-5日',
            主角: { 姓名: '罗兰', 来源: '原创', 身份: '旧矿场测绘师', 执念: '查清塌方真相', 印象: '审慎试探' },
            现状: '矿区封锁升级。',
            纪要: [],
            分道: false,
            待收束: Boolean(extra.pendingWrap),
          },
        },
      },
    },
  });

  const expectedByStage = [
    ['起势', /本拍节奏: 确立主角眼前处境与明面动向/, /；本拍节奏：确立主角眼前处境与明面动向/],
    ['变局', /本拍节奏: 主角原有方案受阻/, /；本拍节奏：主角原有方案受阻/],
    ['终局', /本拍节奏: 收束前期伏笔与 <user> 带来的影响/, /；本拍节奏：收束前期伏笔与 <user> 带来的影响/],
  ];

  for (const [stage, plotRe, allRe] of expectedByStage) {
    const st = mkStageStat(stage);
    const pOut = renderEjs(st, { source: plotSrc });
    const aOut = renderEjs(st, { source: ejsSource });
    const uOut = renderEjs(st, { source: updateSrc });
    assert.match(pOut, plotRe, `plot 模式 ${stage} 应注入对应节奏提示`);
    assert.match(aOut, allRe, `all 模式 ${stage} 应注入对应节奏提示`);
    assert.match(pOut, /各角色按知情范围与当场可见言行反应/, `plot 模式 ${stage} 应包含知情与可见言行认知边界`);
    assert.match(pOut, /不替 <user> 察觉或表态/, `plot 模式 ${stage} 应禁止代写 <user> 察觉或表态`);
    assert.doesNotMatch(pOut, /｜同行/, `plot 模式 ${stage} 非分道态不应强贴同行标签`);
    assert.match(aOut, /各角色按知情范围与可见言行反应/, `all 模式 ${stage} 应包含知情与可见言行认知边界`);
    assert.doesNotMatch(aOut, /｜同行/, `all 模式 ${stage} 非分道态不应强贴同行标签`);
    assert.match(uOut, /`主角\/姓名`与`主角\/身份`仅在公开身份变化或揭晓时更新/, `update 模式 ${stage} 应放行公开身份揭晓后刷新姓名与身份`);
    assert.doesNotMatch(uOut, /本拍节奏/, `独立 update 模式 ${stage} 不应注入本拍节奏提示`);
    assert.doesNotMatch(pOut, /严禁|务必|切勿|底牌|玩家/, `plot 模式 ${stage} 不得含语体禁词`);
    assert.doesNotMatch(uOut, /严禁|务必|切勿|底牌|玩家/, `update 模式 ${stage} 不得含语体禁词`);
    assert.doesNotMatch(aOut, /严禁|务必|切勿|底牌|玩家/, `all 模式 ${stage} 不得含语体禁词`);
  }

  // 礼让期与待收束态静默不注入
  const yieldPlot = renderEjs(mkStageStat('变局', { mainEvent: true }), { source: plotSrc });
  assert.doesNotMatch(yieldPlot, /本拍节奏/);
  const wrapPlot = renderEjs(mkStageStat('变局', { pendingWrap: true }), { source: plotSrc });
  assert.doesNotMatch(wrapPlot, /本拍节奏/);
});

test('DS 核实修复回归：前兆互斥、余震非假象与锁定前兆保护、世界书屏蔽角色、同轮换篇结算、空壳清理、双向预约互斥与日记附注隔离', () => {
  // 1) rescan 同区有未锁定前兆：仅输出清理旧前兆，不同轮冲突输出“介入即立项”
  const rescanOmenStat = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-6月-5日' },
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        更新日: '复兴纪元488年-6月-5日',
        待重扫: { 楼层: '4', 消息数: '5' },
        余波: { 风车镇: ['[绿]【粮仓充盈】如常'] },
        列表: [{ id: 'l1', 类别: '本地主线', 等级: 'C', 标题: '磨坊修缮', 方式: '委托', 预期收益: ['a', 'b', 'c'] }],
        剧情: {
          前兆: { id: 'arc_old', 标题: '旧矿风声', 等级: 'B', 来源: '原创', 主角名: '罗兰', 地点: '风车镇', 引子: '矿区封锁。', 锁定: false },
        },
      },
    },
  };
  const rescanPlot = renderEjs(rescanOmenStat, { source: plotSrc, chat: new Array(6).fill({}), lastUserMessageId: 5 });
  const rescanUpd = renderEjs(rescanOmenStat, { source: updateSrc, chat: new Array(6).fill({}), lastUserMessageId: 5 });
  assert.doesNotMatch(rescanPlot, /剧情前兆（旧矿风声/, 'rescan 清理未锁定前兆当轮不得再展示旧前兆');
  assert.match(rescanUpd, /清理未锁定旧前兆/);
  assert.doesNotMatch(rescanUpd, /明确介入并触发启幕当轮正式立项/, 'rescan 清理前兆当轮不得同轮输出立项 Patch');

  // 2) 因果引爆：非假象余震不升格前兆；已锁定前兆不被假象余震覆盖
  const nonAftershockLeadStat = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-6月-5日' },
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        更新日: '复兴纪元488年-6月-5日',
        余波: { 风车镇: ['[绿]【粮仓充盈】如常'] },
        列表: [
          { id: 'q1', 类别: '本地主线', 等级: 'C', 标题: '主A', 方式: '委托', 预期收益: ['a', 'b', 'c'] },
          { id: 'q2', 类别: '支线任务', 等级: 'D', 标题: '支A', 方式: '委托', 预期收益: ['a', 'b'] },
          { id: 'q3', 类别: '支线任务', 等级: 'D', 标题: '支B', 方式: '委托', 预期收益: ['a', 'b'] },
        ],
        导演状态: {
          待引爆: [{ 标题: '旧案', 类型: '因果后续', 引信: '商队换旗', 触发后消息数: 2, 过期消息数: 20, 区域: '风车镇' }],
        },
      },
    },
  };
  const nonAsOut = renderEjs(nonAftershockLeadStat, {
    source: updateSrc,
    chat: new Array(6).fill({ is_user: false, mes: '闲逛' }),
  });
  assert.match(nonAsOut, /因果引爆（高阶本地主线二段）/, '非假象余震引信不应走熟人升格剧情前兆');

  const lockedOmenWithAsStat = JSON.parse(JSON.stringify(nonAftershockLeadStat));
  lockedOmenWithAsStat.事件.任务情报板.导演状态.待引爆[0].类型 = '假象余震';
  lockedOmenWithAsStat.事件.任务情报板.剧情 = {
    前兆: { id: 'arc_lock', 标题: '雪原钟声', 等级: 'A', 来源: '原创', 主角名: '林克', 地点: '雪原镇', 引子: '锁定前兆。', 锁定: true },
  };
  const lockedAsOut = renderEjs(lockedOmenWithAsStat, {
    source: updateSrc,
    chat: new Array(6).fill({ is_user: false, mes: '闲逛' }),
  });
  assert.match(lockedAsOut, /因果引爆（高阶本地主线二段）/, '存在锁定前兆时假象余震应降级本地主线二段，不覆盖锁定前兆');

  // 3) 世界书侧 qa_event_hooks.story.blockCharacters 拦截已预约 待开启
  const blockedPendStat = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-6月-5日' },
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        更新日: '复兴纪元488年-6月-5日',
        列表: [{ id: 'q1', 类别: '本地主线', 等级: 'C', 标题: '主A', 方式: '委托', 预期收益: ['a', 'b', 'c'] }],
        剧情: { 待开启: { 角色名: '艾琳', 题材倾向: '', 消息数: 10 } },
      },
    },
  };
  const blockedPlotOut = renderEjs(blockedPendStat, {
    source: plotSrc,
    chat: new Array(11).fill({ is_user: false, mes: '推进' }),
    eventHooks: { mod1: { active: true, title: '艾琳线', story: { blockCharacters: ['艾琳'] } } },
  });
  assert.doesNotMatch(blockedPlotOut, /剧情篇章启幕/, '被活跃事件链屏蔽的角色在世界书侧也应拦截启幕');

  // 4) computeStoryArcMaintenance：同轮旧篇归档+新篇立项仍结算旧篇；chatCount=null 防维护死循环；畸形空壳子键彻底清理
  const prevArcA = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-6月-5日' },
    事件: {
      任务情报板: {
        剧情: {
          进行中: { id: 'arc_a', 标题: '旧篇A', 等级: 'A', 阶段: '终局', 主角: { 姓名: '甲', 来源: '原创' } },
        },
      },
    },
  };
  const curArcB = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-6月-5日' },
    事件: {
      任务情报板: {
        剧情: {
          进行中: { id: 'arc_b', 标题: '新篇B', 等级: 'B', 阶段: '起势', 主角: { 姓名: '乙', 来源: '原创' } },
          已完结: [{ id: 'arc_a', 标题: '旧篇A', 主角名: '甲', 结局: '完结', 结案日: '复兴纪元488年-6月-5日' }],
        },
      },
    },
  };
  const nullCountPlan = computeStoryArcMaintenance(curArcB, { prevStat: prevArcA, chatCount: null });
  assert.equal(nullCountPlan.changed, false, 'chatCount 为 null 时不得返回无水印 interludeAction 引发维护死循环');
  const swapPlan = computeStoryArcMaintenance(curArcB, { prevStat: prevArcA, chatCount: 30 });
  assert.equal(swapPlan.interludeAction?.type, 'open', '旧篇 A 同轮归档并切新篇 B 时仍须结算旧篇 A 的间章');
  assert.deepEqual(swapPlan.nextStory['已结算间章'], { id: 'arc_a', 至消息数: 36 });

  const malformedShellStat = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-6月-5日' },
    事件: {
      任务情报板: {
        剧情: { 进行中: {}, 前兆: {}, 已完结: [] },
      },
    },
  };
  const cleanShellPlan = computeStoryArcMaintenance(malformedShellStat, { chatCount: 10 });
  assert.equal(cleanShellPlan.changed, true);
  assert.equal(cleanShellPlan.nextStory, null, '畸形或空壳子键清理后应移除整个空 剧情 节点');

  // 5) 羁绊与剧情篇章双向 待开启 预约互斥
  const mutualStat = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-6月-5日' },
    关系列表: { 艾琳: { 好感度: 50, 在场: true } },
    事件: { 任务情报板: { 区域键: '风车镇', 区域: '风车镇', 列表: [] } },
  };
  const storyPendRes = startStoryArcRequest(mutualStat, { roleName: '艾琳', chatCount: 10 });
  assert.ok(!storyPendRes.error);
  const bondConflict = startBondQuestRequest(storyPendRes.stat, '艾琳', 50, { chatCount: 11 });
  assert.match(bondConflict.error || '', /启幕台预约剧情篇章/, '已有同角色剧情待开启时应拦截羁绊预约');

  const bondPendRes = startBondQuestRequest(mutualStat, '艾琳', 50, { chatCount: 10 });
  assert.ok(!bondPendRes.error);
  const storyConflict = startStoryArcRequest(bondPendRes.stat, { roleName: '艾琳', chatCount: 11 });
  assert.match(storyConflict.error || '', /已预约羁绊线/, '已有同角色羁绊待开启时应拦截剧情预约');

  // 6) 日记视图 DOM 实测：主篇含附注且后续追加无附注续篇时仍展示主篇附注；羁绊日记续篇不误显终局附注
  const doc = createMiniDom();
  doc.createTextNode = (t) => ({ nodeType: 3, textContent: String(t ?? ''), get innerHTML() { return this.textContent; } });
  const prevDoc = globalThis.document;
  globalThis.document = doc;
  try {
    const storyDiaryState = readState({
      世界: { 地点: '风车镇', 时间: '复兴纪元488年-6月-5日' },
      事件: {
        任务情报板: {
          任务日记: [
            {
              任务id: 'arc_1',
              标题: '断徽骑士',
              类别: '剧情任务',
              区域: '风车镇',
              日期: '复兴纪元488年-6月-1日',
              结局: '完成',
              心情: '释然',
              正文: '主篇正文。',
              角注: '主篇角注。',
              附注: '主角留在主篇的告别。',
              续篇: [{ 日期: '复兴纪元488年-6月-5日', 标签: '尾声', 心情: '平静', 正文: '无附注尾声续篇。' }],
            },
            {
              任务id: 'bond_1',
              标题: '林间微光',
              类别: '角色羁绊',
              区域: '风车镇',
              日期: '复兴纪元488年-6月-5日',
              结局: '完成',
              心情: '温和',
              正文: '羁绊正文。',
              角注: '羁绊角注。',
              续篇: [{ 日期: '复兴纪元488年-6月-6日', 标签: '后续', 心情: '平静', 正文: '续篇正文。', 附注: '不应在羁绊日记显示的附注' }],
            },
          ],
        },
      },
    });
    const storyDiaryEl = renderDiaryView(storyDiaryState.questBoard, { selectedIndex: 0 });
    assert.match(storyDiaryEl.innerHTML || '', /主角留在主篇的告别/, '主篇附注在后续续篇未写附注时仍应保留显示');
    const bondDiaryEl = renderDiaryView(storyDiaryState.questBoard, { selectedIndex: 1 });
    assert.doesNotMatch(bondDiaryEl.innerHTML || '', /不应在羁绊日记显示的附注/, '羁绊日记续篇不得误显剧情篇章终局附注');
  } finally {
    globalThis.document = prevDoc;
  }

  // 7) 网页端一审补测：待开启 + 未锁定前兆并存遇 rescan 时，remove /前兆 仅输出 1 次不重复
  const pendAndOmenRescan = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-6月-5日' },
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        更新日: '复兴纪元488年-6月-5日',
        待重扫: { 楼层: '4', 消息数: '5' },
        余波: { 风车镇: ['[绿]【粮仓充盈】如常'] },
        列表: [{ id: 'l1', 类别: '本地主线', 等级: 'C', 标题: '磨坊修缮', 方式: '委托', 预期收益: ['a', 'b', 'c'] }],
        剧情: {
          待开启: { 角色名: '', 题材倾向: '边城旧事', 消息数: 5 },
          前兆: { id: 'arc_old', 标题: '旧矿风声', 等级: 'B', 来源: '原创', 主角名: '罗兰', 地点: '风车镇', 引子: '矿区封锁。', 锁定: false },
        },
      },
    },
  };
  const pendRescanUpd = renderEjs(pendAndOmenRescan, { source: updateSrc, chat: new Array(6).fill({}), lastUserMessageId: 5 });
  const rmOmenMatches = pendRescanUpd.match(/"path":"\/事件\/任务情报板\/剧情\/前兆"|"path": "\/事件\/任务情报板\/剧情\/前兆"/g) || [];
  assert.equal(rmOmenMatches.length, 1, '待开启与未锁定前兆并存遇 rescan 时，remove 前兆 Patch 只能出现 1 次');

  // 8) 网页端一审补测：已过期（超 +2 消息）的羁绊待开启不应误拦剧情篇章预约
  const expiredBondPendStat = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-6月-5日' },
    关系列表: { 艾琳: { 好感度: 50, 在场: true } },
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        列表: [],
        羁绊: { 待开启: { 角色: '艾琳', 档位: 50, 类型: '破冰', 消息数: 5 } },
      },
    },
  };
  const allowAfterBondPendExpired = startStoryArcRequest(expiredBondPendStat, { roleName: '艾琳', chatCount: 10 });
  assert.ok(!allowAfterBondPendExpired.error, '已过期（超 +2）的羁绊待开启不应误拦剧情篇章预约');
});

test('renderStoryBanner DOM 回归：ghost-ink 按钮样式、防剧透零泄漏与羁绊预约芯片禁用', async () => {
  const { renderStoryBanner } = await import('../../src/ui/storyBanner.js');
  const { ui } = await import('../../src/ui/panelStore.js');
  const doc = createMiniDom();
  doc.createTextNode = (t) => ({ nodeType: 3, textContent: String(t ?? ''), get innerHTML() { return this.textContent; } });
  const prevDoc = globalThis.document;
  const prevLauncher = ui.storyLauncherOpen;
  const prevExpanded = ui.storyExpanded;
  globalThis.document = doc;
  try {
    // 1) 进行中态：验证防剧透零泄漏且无裸 qh-btn--ghost 退化按钮
    ui.storyExpanded = true;
    const activeState = readState({
      世界: { 地点: '风车镇', 时间: '复兴纪元488年-6月-5日' },
      事件: {
        任务情报板: {
          剧情: {
            进行中: {
              id: 'arc_dom1',
              标题: '锈铁港的断徽骑士',
              等级: 'A',
              阶段: '变局',
              地点: '风车镇',
              更新日: '复兴纪元488年-6月-5日',
              主角: { 姓名: '罗兰', 来源: '原创', 身份: '旧矿场测绘师', 执念: '绝密执念防泄露', 印象: '绝密印象防泄露' },
              现状: '绝密现状防泄露',
              纪要: ['起势：公开回顾。'],
            },
            已完结: [{ id: 'arc_done0', 标题: '旧章', 主角名: '甲', 结局: '完结', 结案日: '复兴纪元488年-5月-1日' }],
          },
        },
      },
    }).questBoard;
    const activeEl = renderStoryBanner(activeState.storyArc, { bond: activeState.bond, compact: false });
    const activeHtml = activeEl.innerHTML || '';
    assert.doesNotMatch(activeHtml, /绝密执念防泄露|绝密印象防泄露|绝密现状防泄露/, 'DOM 不得泄露后台防剧透字段');
    assert.doesNotMatch(activeHtml, /同行中/, '常规进行态未分道/未高潮/未待收束时不应渲染多余的同行中胶囊');
    assert.match(activeHtml, /qh-btn--ghost-ink/, '次要按钮须使用已定义的 qh-btn--ghost-ink');
    assert.doesNotMatch(activeHtml, /qh-btn--ghost(?![-a-z])/, '不得残留未定义的裸 qh-btn--ghost 类名');

    // 2) 空闲态展开启幕台：验证输入框保焦类名及 pendingStart 羁绊角色芯片禁用
    ui.storyLauncherOpen = true;
    const idleState = readState({
      世界: { 地点: '风车镇', 时间: '复兴纪元488年-6月-5日' },
      关系列表: { 艾琳: { 好感度: 50, 在场: true }, 菲娜: { 好感度: 30, 在场: true } },
      事件: {
        任务情报板: {
          羁绊: { 待开启: { 角色: '艾琳', 档位: 50, 类型: '破冰', 消息数: 10 } },
        },
      },
    }).questBoard;
    const launcherEl = renderStoryBanner(idleState.storyArc, { bond: idleState.bond, compact: false });
    const launcherHtml = launcherEl.innerHTML || '';
    assert.match(launcherHtml, /qh-story-role-input/, '角色输入框须带独立保焦类名');
    assert.match(launcherHtml, /qh-story-theme-input/, '题材输入框须带独立保焦类名');
    assert.match(launcherHtml, /qh-story-rel-chip is-disabled/, '已预约羁绊线的角色芯片须显示禁用态');
  } finally {
    ui.storyLauncherOpen = prevLauncher;
    ui.storyExpanded = prevExpanded;
    globalThis.document = prevDoc;
  }
});

test('原创启幕无题材倾向：输出 10 味短池原型与纯正面西幻锚定，且双条目 PRNG 跨楼层稳定一致', () => {
  const mkChat = (n) => new Array(n).fill({ is_user: false, mes: '推进' });
  const stat = {
    世界: { 地点: '苍风王国-星辉城', 时间: '复兴纪元488年-6月-5日' },
    任务列表: {},
    事件: {
      任务情报板: {
        区域键: 'xinghui',
        区域: '星辉城',
        更新日: '复兴纪元488年-6月-5日',
        余波: { 星辉城: ['[绿]【市集兴旺】一切如常'] },
        列表: [
          { id: 'l1', 类别: '本地主线', 等级: 'B', 标题: '南门旧账', 方式: '调查', 引导: '酒馆', 地点: '星辉城', 摘要: '核查旧账。', 预期收益: ['100金币', '商会推荐信', '旧徽章'], 更新日: '复兴纪元488年-6月-5日' },
        ],
        剧情: {
          待开启: { 角色名: '', 题材倾向: '', 消息数: 10 },
        },
      },
    },
  };

  // 1) 无题材倾向：plot 与 all 模式均注入可参考方向与纯正面西幻质感锚定，不把 4 字原型标签喂给模型，不含反面禁词与已清理古风词
  const plotAt12 = renderEjs(stat, { source: plotSrc, chat: mkChat(12) });
  const plotAt13 = renderEjs(stat, { source: plotSrc, chat: mkChat(13) });
  const allAt12 = renderEjs(stat, { source: ejsSource, chat: mkChat(12) });
  assertCleanOutput(allAt12, 'story-arc-orig-all');
  assert.match(plotAt12, /可参考方向：([^；]+)；/, '无题材倾向时 plot 应输出随机西幻方向描述');
  assert.match(plotAt12, /保持传统西幻与日式奇幻冒险质感/, '应注入纯正面西幻冒险锚定');
  assert.match(plotAt12, /有隐瞒时先亮公开一面，不在首轮自曝或由旁白、选项点破/, '首轮启幕 plot 应防自曝与旁白选项剧透');
  assert.match(allAt12, /保持传统西幻与日式奇幻冒险质感/, 'all 模式应同步注入纯正面西幻冒险锚定');
  assert.match(allAt12, /有隐瞒时先亮公开一面、不在首轮自曝或由旁白与选项点破/, '首轮启幕 all 应同步防自曝与旁白选项剧透');
  assert.doesNotMatch(
    plotAt12,
    /参考原型「|王道试炼|奇遇同行|隐姓出逃|异族初行|秘境寻踪|家徽风波|民俗狩魔|旧部重甲|铁笼破枷|异血宿命/,
    '不得把 4 字原型标签直接喂给模型防抄标签污染',
  );
  assert.doesNotMatch(
    plotAt12,
    /避开学者研究|工匠测绘|蒸汽机械|远征开拓|学术执念|失控造物|宗族|贵族千金|尘世|部族少主|比武夺魁|暗夜旧账|打法/,
    '不得出现反面粉红大象禁词、学术工匠词或已清理古风口语词',
  );

  // 2) 跨楼层 PRNG 稳定性 & update 侧占位词止漏
  const updAt13 = renderEjs(stat, { source: updateSrc, chat: mkChat(13) });
  assertCleanOutput(updAt13, 'story-arc-orig-upd');
  assert.doesNotMatch(updAt13, /原型「/, 'update 侧启幕预约同样不暴露 4 字原型标签');
  assert.match(updAt13, /取核心物件、人物称谓或旅途短语，不拼「的\/与\/和」，不写单场琐事或隐情/, 'update 立项标题占位词应给出正面短语锚点并防拼接');
  assert.match(updAt13, /有隐瞒时写对外化名或称呼/, 'update 立项姓名占位词应支持对外化名');
  assert.match(updAt13, /6~16字外人可见称呼或装扮，有隐瞒时只写表面身份/, 'update 立项身份占位词应止漏');
  assert.match(updAt13, /贯穿全篇的核心心愿或暗中顾忌/, 'update 立项执念占位词应拉长至全篇格局');
  const dirAt12 = (plotAt12.match(/可参考方向：([^；]+)；/) || [])[1];
  const dirAt13 = (plotAt13.match(/可参考方向：([^；]+)；/) || [])[1];
  assert.ok(dirAt12, 'plot 侧应抽出有效方向描述');
  assert.equal(dirAt13, dirAt12, '锚定 pending.msgCount 后跨楼层（12 vs 13）应抽出同一方向描述');
});
