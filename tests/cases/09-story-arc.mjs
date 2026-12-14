import {
  test,
  assert,
  ejsSource,
  renderEjs,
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

  // 间章到期（chatCount = 26）自动清理过期水印
  const postExpirePlan = computeStoryArcMaintenance(settled.stat, { prevStat: settled.stat, chatCount: 26 });
  assert.equal(postExpirePlan.changed, true);
  assert.equal(postExpirePlan.nextStory['已结算间章'], undefined, '间章到期后应清理一次性水印');
});
