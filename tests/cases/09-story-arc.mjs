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
  departCharacterBond,
  startStoryArcRequest,
  wakeStoryOmenRequest,
  cancelStoryArcRequest,
  toggleStoryOmenLock,
  dismissStoryOmen,
  requestStoryArcWrap,
  removeActiveStoryArc,
  isStoryArcTitle,
  isStoryArcClimax,
  buildStoryRoleInquiryDraft,
  buildStoryOmenWakeDraft,
  readStoryArcState,
  computeStoryArcMaintenance,
  STORY_GENDER_KEY,
  STORY_GENDER_MAX_LEN,
  STORY_GENDER_PRESETS,
  normalizeStoryGenderPref,
  readStoryGenderPref,
  writeStoryGenderPref,
  readPanelSources,
  fs,
  path,
  __dirname,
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

test('新版剧情篇章：城镇日常闲暇 35% 擦肩偶遇（非 init/relocate）、未锁定传统前兆显式清理、余震双分支与 qa_event_hooks 避让', () => {
  // 1) init 与 relocate 均不静默触发旧偶遇；maintain 城镇日常场所按 35% 确定性命中旅途擦肩
  const initOut = renderEjs({ 世界: { 地点: '铁炉堡-红枫酒馆', 时间: '复兴纪元488年-5月-1日' }, 事件: {} }, { source: updateSrc });
  assert.doesNotMatch(initOut, /首次抵达新城镇偶遇|写入轻量擦肩前兆/, 'init 模式不得触发擦肩偶遇');

  const relocStat = {
    世界: { 地点: '星港城-码头酒馆', 时间: '复兴纪元488年-5月-2日' },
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
  const relocOut = renderEjs(relocStat, { source: updateSrc });
  assert.doesNotMatch(relocOut, /首次抵达新城镇偶遇|写入轻量擦肩前兆/, 'relocate 模式不再静默预写前兆');

  let omenHits = 0;
  for (let i = 1; i <= 30; i += 1) {
    const town = `星港城${i}`;
    const maintainStat = {
      世界: { 地点: `${town}-十字大道-红枫酒馆`, 时间: '复兴纪元488年-5月-2日' },
      事件: {
        任务情报板: {
          区域键: town,
          区域: town,
          更新日: '复兴纪元488年-5月-2日',
          余波: { [town]: ['[绿]【平稳】正常。'] },
          列表: [
            { id: 'q1', 类别: '本地主线', 等级: 'C', 标题: '镇务巡查', 预期收益: ['a', 'b', 'c'] },
            { id: 'q2', 类别: '支线任务', 等级: 'D', 标题: '采集草药', 预期收益: ['a', 'b'] },
            { id: 'q3', 类别: '支线任务', 等级: 'D', 标题: '夜巡粮仓', 预期收益: ['a', 'b'] },
          ],
        },
      },
    };
    const out = renderEjs(maintainStat, {
      source: updateSrc,
      chat: [{ is_user: true, mes: '1' }],
      chatId: 'save_sample_01',
    });
    if (out.includes('写入轻量擦肩前兆')) omenHits += 1;
  }
  assert.ok(omenHits >= 3 && omenHits <= 20, `30 次城镇日常闲暇采样应稳定命中约 35% 擦肩偶遇（当前 ${omenHits}/30）`);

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

  // 3) v3.20.0 已下线假象余震：老档残留导演待引爆静默跳过，不干扰正在进行的剧情篇章正常维护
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
  assert.doesNotMatch(downgradedLeadOut, /因果引爆|异常细节/, 'v3.20.0 已下线假象余震，老档残留待引爆须静默跳过');
  assert.match(downgradedLeadOut, /进行中剧情：在演史诗（变局·同行）/, '老档残留待引爆不得干扰进行中剧情篇章状态回显');
  assert.match(downgradedLeadOut, /剧情篇章更新:/, '老档残留待引爆下进行中剧情篇章更新指引应正常输出');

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
  assert.deepEqual(
    silentlyRemoved.stat.事件.任务情报板.剧情,
    { 已偶遇区: ['盐霜镇'] },
    '带地点的静默移除应记入 已偶遇区 防同城原地复活',
  );
  const noLocActive = JSON.parse(JSON.stringify(activeWithAccidentalFormal));
  noLocActive.事件.任务情报板.剧情.进行中.地点 = '';
  const noLocRemoved = removeActiveStoryArc(noLocActive);
  assert.equal(noLocRemoved.stat.事件.任务情报板.剧情, undefined, '无地点的进行中篇章静默移除后应直接删空 剧情 节点');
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

test('委托板纯展示分桶互斥计数：事件链独立归入 eventChain（不污染 story/local），老档 6 栏剧情归入 story', () => {
  // 场景 A：存在原版主线事件链 + qa_event_hooks（含自定义 category: 本地主线，验证绝不双重计数）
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
    eventHooks: {
      ext_1: { active: true, title: '斯芬克斯的谜题', stage: '第一问' },
      ext_local: { active: true, title: '自定义主线事件链', category: '本地主线', stage: '初段' },
    },
  }).questBoard;
  assert.equal(qbChainsOnly.counts.eventChain, 3, '全部事件链（含自定义 category）须统一归入 eventChain');
  assert.equal(qbChainsOnly.counts.story, 0, '无老档非事件链剧情任务时 story 须为 0');
  assert.equal(qbChainsOnly.counts.local, 1, '自定义 category 为本地主线的事件链不得重复计入 local');
  assert.equal(
    qbChainsOnly.counts.eventChain + qbChainsOnly.counts.formal + qbChainsOnly.counts.story + qbChainsOnly.counts.local + qbChainsOnly.counts.side,
    qbChainsOnly.counts.total,
  );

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
  assert.equal(qbMixed.counts.eventChain, 2);
  assert.equal(qbMixed.counts.story, 1, '仅老档非事件链剧情任务计入 story，与 eventChain 彻底互斥');
  assert.equal(
    qbMixed.counts.eventChain + qbMixed.counts.formal + qbMixed.counts.story + qbMixed.counts.local + qbMixed.counts.side,
    qbMixed.counts.total,
  );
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
    ['起势', /本拍节奏: 确立主角眼前处境、明面动向与行事习惯/, /；本拍节奏：确立主角眼前处境、明面动向与行事习惯/],
    ['变局', /本拍节奏: 主角原有做法因变故或强敌受挫/, /；本拍节奏：主角原有做法因变故或强敌受挫/],
    ['终局', /本拍节奏: 收束前期伏笔与 <user> 带来的影响.*以具体行动印证蜕变、坚守或归宿/, /；本拍节奏：收束前期伏笔与 <user> 带来的影响.*以具体行动印证蜕变、坚守或归宿/],
  ];

  for (const [stage, plotRe, allRe] of expectedByStage) {
    const st = mkStageStat(stage);
    const pOut = renderEjs(st, { source: plotSrc });
    const aOut = renderEjs(st, { source: ejsSource });
    const uOut = renderEjs(st, { source: updateSrc });
    assert.match(pOut, plotRe, `plot 模式 ${stage} 应注入对应节奏提示`);
    assert.match(aOut, allRe, `all 模式 ${stage} 应注入对应节奏提示`);
    assert.match(pOut, /主角按实力与性格判断进退，悬殊或受挫时会变通或撤退；<user> 代劳只解决眼前危机、不化解核心阻碍，长期代劳时主角会转向依赖或改换定位，不强行顿悟；单拍至少经/, `plot 模式 ${stage} 应包含主角自主进退与代劳分流护栏`);
    assert.match(aOut, /主角按实力与性格判断进退，悬殊或受挫时会变通或撤退；<user> 代劳只解决眼前危机、不化解核心阻碍，长期代劳时主角会转向依赖或改换定位，不强行顿悟；单拍至少经/, `all 模式 ${stage} 应同步包含主角自主进退与代劳分流护栏`);
    assert.match(pOut, /后台 `执念` 与 `印象` 仅作幕后参考，随互动自然融入言行、神态与心理（不直接复述）；`现状` 中未公开的隐情不在旁白或行动选项中点破/, `plot 模式 ${stage} 应包含剧情主角后台字段分层以果代因规则`);
    assert.match(aOut, /后台 `执念` 与 `印象` 仅作幕后参考，随互动自然融入言行、神态与心理（不直接复述）；`现状` 中未公开的隐情不在旁白或选项中点破/, `all 模式 ${stage} 应同步包含剧情主角后台字段分层以果代因规则`);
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

  // 2) v3.20.0 已下线因果引爆：老档残留非假象/假象余震均静默跳过，且锁定前兆完整保留不受覆盖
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
  assert.doesNotMatch(nonAsOut, /因果引爆|异常细节/, 'v3.20.0 下老档残留非假象引信应静默跳过');

  const lockedOmenWithAsStat = JSON.parse(JSON.stringify(nonAftershockLeadStat));
  lockedOmenWithAsStat.事件.任务情报板.导演状态.待引爆[0].类型 = '假象余震';
  lockedOmenWithAsStat.事件.任务情报板.剧情 = {
    前兆: { id: 'arc_lock', 标题: '雪原钟声', 等级: 'A', 来源: '原创', 主角名: '林克', 地点: '雪原镇', 引子: '锁定前兆。', 锁定: true },
  };
  const lockedAsOut = renderEjs(lockedOmenWithAsStat, {
    source: updateSrc,
    chat: new Array(6).fill({ is_user: false, mes: '闲逛' }),
  });
  assert.doesNotMatch(lockedAsOut, /因果引爆|异常细节/, 'v3.20.0 下老档残留假象余震应静默跳过');
  assert.match(lockedAsOut, /剧情前兆：雪原钟声（锁定）/, '老档残留假象余震不得覆盖或清除已锁定前兆');
  assert.match(lockedAsOut, /前兆「雪原钟声」在 <user> 明确介入并触发启幕当轮正式立项/, '已锁定前兆应保持正常立项指引');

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
      关系列表: { 罗兰: { 在场: true, 好感度: 20 } },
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
    assert.match(activeEl.className || '', /\bis-active\b/, '进行中横幅应挂 is-active 状态类启用半透明淡紫渐变样式');
    assert.doesNotMatch(activeHtml, /qh-story-stepper/, '已砍掉笨重三格进度条，不应再渲染 qh-story-stepper');
    assert.match(activeHtml, /qh-story-head-right[^>]*>[\s\S]*qh-story-stage-pill[\s\S]*qh-story-stage-dots/, '三点星轨阶段标应固定在标题行右侧固定槽内');
    assert.match(activeHtml, /qh-story-hero-avatar/, '展开态主角行应包含头像/首字徽印容器');
    assert.match(activeHtml, /qh-story-hero-present/, '主角在场且未隐藏时应显示在场小标');
    assert.match(activeHtml, /qh-story-recap-item/, '有阶段纪要时应渲染时间轴纪要条目');
    assert.doesNotMatch(activeHtml, /绝密执念防泄露|绝密印象防泄露|绝密现状防泄露/, 'DOM 不得泄露后台防剧透字段');
    assert.doesNotMatch(activeHtml, /同行中/, '常规进行态未分道/未高潮/未待收束时不应渲染多余的同行中胶囊');
    assert.match(activeHtml, /qh-btn--ghost-ink/, '次要按钮须使用已定义的 qh-btn--ghost-ink');
    assert.doesNotMatch(activeHtml, /qh-btn--ghost(?![-a-z])/, '不得残留未定义的裸 qh-btn--ghost 类名');

    // 1b) 起势无纪要 & 隐藏角色：不输出空态废话、不泄露隐藏角色在场态
    const emptyRecapState = readState({
      世界: { 地点: '红叶镇', 时间: '复兴纪元488年-1月-1日' },
      关系列表: { 薇诺娜: { 在场: true, _隐藏: true } },
      事件: {
        任务情报板: {
          剧情: {
            进行中: {
              id: 'arc_dom2',
              标题: '西境旧剑客',
              等级: 'C',
              阶段: '起势',
              地点: '红叶镇',
              更新日: '复兴纪元488年-1月-1日',
              主角: { 姓名: '薇诺娜', 来源: '原创', 身份: '商队护卫' },
              纪要: [],
            },
          },
        },
      },
    }).questBoard;
    const emptyRecapHtml = renderStoryBanner(emptyRecapState.storyArc, { bond: emptyRecapState.bond }).innerHTML || '';
    assert.doesNotMatch(emptyRecapHtml, /自动记录阶段纪要|qh-story-recaps/, '起势尚无纪要时不应渲染空态占位废话');
    assert.doesNotMatch(emptyRecapHtml, /qh-story-hero-present/, '_隐藏 角色不得显示在场小标');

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
    /参考原型「|王道试炼|奇遇同行|隐姓出逃|异族初行|秘境寻踪|家徽风波|民俗狩魔|旧部重甲|脱枷求生|异血宿命/,
    '不得把 4 字原型标签直接喂给模型防抄标签污染',
  );
  assert.doesNotMatch(
    plotAt12,
    /避开学者研究|工匠测绘|蒸汽机械|远征开拓|学术执念|失控造物|宗族|贵族千金|尘世|部族少主|比武夺魁|暗夜旧账|打法|性格与专长/,
    '不得出现反面粉红大象禁词、学术工匠词、已清理古风口语词或抢原版性格池的性格与专长措辞',
  );

  // 2) 跨楼层 PRNG 稳定性 & update 侧占位词止漏
  const updAt13 = renderEjs(stat, { source: updateSrc, chat: mkChat(13) });
  assertCleanOutput(updAt13, 'story-arc-orig-upd');
  assert.doesNotMatch(updAt13, /原型「/, 'update 侧启幕预约同样不暴露 4 字原型标签');
  assert.match(updAt13, /5~10字日式西幻白话篇章名，可用1个「的」，禁用古风四字格与「与\/和」并列，不写单场琐事或隐情/, 'update 立项标题占位词应给出日式西幻白话口径并防古风与并列拼接');
  assert.match(updAt13, /有隐瞒时写对外化名或称呼/, 'update 立项姓名占位词应支持对外化名');
  assert.match(updAt13, /6~16字外人可见称呼或装扮，有隐瞒时只写表面身份/, 'update 立项身份占位词应止漏');
  assert.match(updAt13, /贯穿全篇的核心目标与主要阻碍（性格短板、经验局限、认知偏差或现实牵绊）/, 'update 立项执念占位词应写明核心目标与四维主要阻碍并兼容既有高位角色');
  const dirAt12 = (plotAt12.match(/可参考方向：([^；]+)；/) || [])[1];
  const dirAt13 = (plotAt13.match(/可参考方向：([^；]+)；/) || [])[1];
  assert.ok(dirAt12, 'plot 侧应抽出有效方向描述');
  assert.equal(dirAt13, dirAt12, '锚定 pending.msgCount 后跨楼层（12 vs 13）应抽出同一方向描述');
});

test('旅途擦肩全链路回归：双源日常检、存档盐独立、双边抗Swipe、N+2严+0字符、无名寻人、面板直立优先、离场回喂与前端维护', async () => {
  const mkBaseTownStat = (town, extraStory = undefined, extraLoc = `${town}-十字大道-红枫酒馆`) => ({
    世界: { 地点: extraLoc, 时间: '复兴纪元488年-1月-1日-10:15' },
    任务列表: {},
    关系列表: {},
    事件: {
      任务情报板: {
        区域键: town,
        区域: town,
        更新日: '复兴纪元488年-1月-1日',
        余波: { [town]: ['[绿]【市集繁荣】一切平稳。'] },
        列表: [
          { id: 'q1', 类别: '本地主线', 等级: 'C', 标题: '磨坊修缮', 方式: '委托', 预期收益: ['a', 'b', 'c'] },
          { id: 'q2', 类别: '支线任务', 等级: 'D', 标题: '采集草药', 方式: '委托', 预期收益: ['a', 'b'] },
          { id: 'q3', 类别: '支线任务', 等级: 'D', 标题: '夜巡粮仓', 方式: '委托', 预期收益: ['a', 'b'] },
        ],
        ...(extraStory ? { 剧情: extraStory } : {}),
      },
    },
  });

  // 找一个在 save_alpha 下稳定命中 35% 的城镇名（纯中文地名，贴合地理正则），并验证跨存档盐独立变化
  const cnTags = '甲乙丙丁戊己庚辛壬癸子丑寅卯辰巳午未申酉戌亥青赤白黑金木水火土风雷云霜露松竹梅兰星月日辰烟霞';
  let hitTown = '';
  for (let i = 0; i < cnTags.length; i += 1) {
    const cand = `苍${cnTags[i]}镇`;
    const p = renderEjs(mkBaseTownStat(cand), {
      source: plotSrc,
      chat: [{ is_user: true, mes: '1' }],
      chatId: 'save_alpha',
    });
    if (p.includes('旅途擦肩（原创过客）:')) {
      hitTown = cand;
      break;
    }
  }
  assert.ok(hitTown, '50 次采样内应找到命中 35% 旅途擦肩的城镇');

  let saltDiffFound = false;
  for (let s = 1; s <= 20; s += 1) {
    const p = renderEjs(mkBaseTownStat(hitTown), {
      source: plotSrc,
      chat: [{ is_user: true, mes: '1' }],
      chatId: `save_other_${s}`,
    });
    if (!p.includes('旅途擦肩（原创过客）:')) {
      saltDiffFound = true;
      break;
    }
  }
  assert.equal(saltDiffFound, true, '不同存档 chatId 盐应使 35% 抽签独立变化，不跨档写死同一城镇');

  // 1) 双源日常场所检（回 "1" 靠酒馆地点触发 / 非酒馆靠吃早饭发言触发 / 战斗词拦截 / continue 拦截 / _bondPendingStart 拦截）
  const hitStat = mkBaseTownStat(hitTown);
  const turnNPlot = renderEjs(hitStat, { source: plotSrc, chat: [{ is_user: true, mes: '1' }], chatId: 'save_alpha' });
  const turnNUpd = renderEjs(hitStat, { source: updateSrc, chat: [{ is_user: true, mes: '1' }], chatId: 'save_alpha' });
  const turnNAll = renderEjs(hitStat, { source: ejsSource, chat: [{ is_user: true, mes: '1' }], chatId: 'save_alpha' });
  assert.match(turnNPlot, /旅途擦肩（原创过客）:/);
  assert.match(turnNPlot, /至多 1~2 项涉及该过客/);
  assert.doesNotMatch(`${turnNPlot}\n${turnNUpd}\n${turnNAll}`, /一击脱离|灰绒兜帽少女|玩家|按其动向/);
  assert.match(turnNUpd, /写入轻量擦肩前兆/);
  assert.match(turnNUpd, /"形态":"擦肩"/);
  assert.match(turnNUpd, /"特征词":/);
  assert.match(turnNUpd, /或擦肩过客出场时按上方「剧情篇章更新」写入/);
  assert.doesNotMatch(turnNUpd, /以上都没有变动（含本轮刚跨城）时跳过写入任务情报板/);
  assertCleanOutput(turnNUpd, 'brush-turnN-upd');
  assertCleanOutput(turnNAll, 'brush-turnN-all');
  assert.match(turnNAll, /旅途擦肩（原创过客）:/, 'all 模式应正向包含旅途擦肩剧情引导');
  assert.match(turnNAll, /写入轻量擦肩前兆/, 'all 模式应正向包含擦肩前兆写入说明');
  assert.equal(
    (turnNAll.match(/"path":"\/事件\/任务情报板\/剧情"/g) || []).length,
    1,
    'all 模式无 剧情 节点时应恰好输出 1 次父键 insert 路径',
  );

  // 集市日常词（砍价 / 杀价 / 刺绣）不得被紧急动作黑名单误伤
  const bargainAllowed = renderEjs(hitStat, {
    source: plotSrc,
    chat: [{ is_user: true, mes: '和布匹摊主砍价看看那块刺绣披肩' }],
    chatId: 'save_alpha',
  });
  assert.match(bargainAllowed, /旅途擦肩（原创过客）:/, '「砍价/刺绣」等日常词不得被战斗词误伤拦截');

  // 异族聚落非酒馆场所（无酒馆/旅馆/集市白名单字眼，且发言无吃喝休闲关键词）同样可命中 35% 旅途擦肩
  let elfHitLoc = '';
  for (let i = 0; i < cnTags.length; i += 1) {
    const eName = `咏${cnTags[i]}心池`;
    const ep = renderEjs(mkBaseTownStat(eName, undefined, `艾尔文海姆-${eName}`), {
      source: plotSrc,
      chat: [{ is_user: true, mes: '沿着精灵古树林荫小道往前走' }],
      chatId: 'save_alpha',
    });
    if (ep.includes('旅途擦肩（原创过客）:')) {
      elfHitLoc = eName;
      break;
    }
  }
  assert.ok(elfHitLoc, '异族聚落非酒馆场所（如咏灵心池）应纳入旅途擦肩池');

  // 野外大区（板区冻结在旧城红叶镇，位于风X草原，_isIsolatedLoc 为 true）：统一收口至 6 回合节拍槽野外场景奇遇，绝不刷城镇人物擦肩
  let wildSceneHit = '';
  const wildChat6 = [
    { is_user: false, is_system: false, mes: '开场白' },
    { is_user: true, is_system: false, mes: '出发去草原' },
    { is_user: false, is_system: false, mes: '踏上风声呼啸的草坡' },
    { is_user: true, is_system: false, mes: '继续往前走' },
    { is_user: false, is_system: false, mes: '远处地平线泛起微光' },
    { is_user: true, is_system: false, mes: '在草原篝火旁歇脚看风景' },
  ];
  for (let i = 0; i < 60; i += 1) {
    const wp = renderEjs(mkBaseTownStat('红叶镇', undefined, '风痕草原'), {
      source: plotSrc,
      chat: wildChat6,
      chatId: `wild_beat_${i}`,
    });
    assert.doesNotMatch(wp, /旅途擦肩（原创过客）:/, '野外开放域不再刷城镇原创过客人物擦肩');
    if (wp.includes('旅途偶遇（野外场景奇遇）:')) {
      wildSceneHit = `wild_beat_${i}`;
      break;
    }
  }
  assert.ok(wildSceneHit, '野外大区（风痕草原）在节拍槽应能稳定命中野外场景奇遇');

  const privateRoomBlocked = renderEjs(mkBaseTownStat(hitTown, undefined, `${hitTown}-红枫酒馆-二楼客房`), {
    source: plotSrc,
    chat: [{ is_user: true, mes: '整理行李' }],
    chatId: 'save_alpha',
  });
  assert.doesNotMatch(privateRoomBlocked, /旅途擦肩/, '私密房间（二楼客房）应拦截旅途擦肩');

  const dungeonBlocked = renderEjs(mkBaseTownStat(hitTown, undefined, `${hitTown}-地下矿坑`), {
    source: plotSrc,
    chat: [{ is_user: true, mes: '继续往里走' }],
    chatId: 'save_alpha',
  });
  assert.doesNotMatch(dungeonBlocked, /旅途擦肩/, '封闭绝地（地下矿坑）应拦截旅途擦肩');

  const sleepBlocked = renderEjs(mkBaseTownStat(hitTown), {
    source: plotSrc,
    chat: [{ is_user: true, mes: '准备睡觉入睡休息到天亮' }],
    chatId: 'save_alpha',
  });
  assert.doesNotMatch(sleepBlocked, /旅途擦肩/, '睡觉/冥想等独处动作应拦截旅途擦肩');

  const emptyMsgBlocked = renderEjs(mkBaseTownStat(hitTown), {
    source: plotSrc,
    chat: [],
    chatId: 'save_alpha',
  });
  assert.doesNotMatch(emptyMsgBlocked, /旅途擦肩/, '无用户输入空渲染不得误触发旅途擦肩');

  const urgentBlocked = renderEjs(hitStat, {
    source: plotSrc,
    chat: [{ is_user: true, mes: '拔剑动手攻击酒馆里的刺客' }],
    chatId: 'save_alpha',
  });
  assert.doesNotMatch(urgentBlocked, /旅途擦肩/, '含战斗/攻击等紧张动词时应拦截旅途擦肩');

  const continueBlocked = renderEjs(hitStat, {
    source: plotSrc,
    chat: [{ is_user: true, mes: '点一份炖肉汤' }],
    chatId: 'save_alpha',
    generateType: 'continue',
  });
  assert.doesNotMatch(continueBlocked, /旅途擦肩/, 'continue 续写模式应拦截旅途擦肩');

  const bondPendStat = mkBaseTownStat(hitTown);
  bondPendStat.事件.任务情报板.羁绊 = { 待开启: { 角色: '艾琳', 档位: 50, 类型: '破冰', 消息数: 1 } };
  const bondPendBlocked = renderEjs(bondPendStat, {
    source: plotSrc,
    chat: [{ is_user: true, mes: '在酒馆找艾琳聊天' }],
    chatId: 'save_alpha',
  });
  assert.doesNotMatch(bondPendBlocked, /旅途擦肩/, '存在 羁绊.待开启 时应拦截旅途擦肩防撞车');

  // 2) Turn N Swipe 跳过重 Roll 尾楼查重，不被旧页 擦肩 前兆反杀
  const swipeTailOldOmen = mkBaseTownStat(hitTown, {
    前兆: { id: 'arc_old', 标题: '旧页过客', 形态: '擦肩', 主角名: '旧人', 地点: hitTown, 引子: '旧页擦肩', 消息数: 1 },
  });
  const turnNSwipeChat = [
    { is_user: true, mes: '进酒馆点碗肉汤' },
    { is_user: false, mes: '旧页 AI 回复', variables: { 0: { stat_data: swipeTailOldOmen } }, swipe_id: 0 },
  ];
  const turnNSwipePlot = renderEjs(hitStat, {
    source: plotSrc,
    chat: turnNSwipeChat,
    chatId: 'save_alpha',
    generateType: 'swipe',
  });
  assert.match(turnNSwipePlot, /旅途擦肩（原创过客）:/, 'Turn N Swipe 时应跳过正在重 Roll 的尾楼非系统消息，不被旧页擦肩前兆反杀');

  // 3) Turn N+1 轻分岔（含抗 Swipe）vs Turn N+2 静默态严格 +0 字符 & 零红点反跳
  const brushOmen = {
    id: 'arc_3105',
    标题: '灰兜帽与半张车票',
    等级: 'C',
    来源: '原创',
    形态: '擦肩',
    主角名: '泽露特',
    称呼: '灰绒兜帽少女',
    地点: hitTown,
    引子: '红枫酒馆邻桌的灰绒兜帽少女，攥着半张艾瑟嘉德驿票，打听马车是否登记名册。',
    特征词: ['兜帽', '车票', '艾瑟嘉德'],
    消息数: 10,
    锁定: false,
  };
  const brushStat = mkBaseTownStat(hitTown, { 前兆: brushOmen, 已偶遇区: [hitTown] });
  brushStat.关系列表 = {
    泽露特: {
      在场: false,
      着装: '外披一件连帽灰绒旅行斗篷，袖口露出一截精致滚边。',
      背景故事: '生于帝国中部领主庄园，趁祭典前夜偷偷溜出家门躲避联姻。',
    },
  };
  const mkAlternatingChat = (count, lastUserText, lastAiText = '上一轮 AI 回复含 <char_info> 泽露特 </char_info>') => {
    const arr = [];
    for (let i = 0; i < count; i += 1) {
      const isUser = i % 2 === 0;
      arr.push({
        is_user: isUser,
        is_system: false,
        mes: isUser ? (i >= count - 2 ? lastUserText : '日常对话') : lastAiText,
      });
    }
    return arr;
  };
  // 消息数=10，Turn N+1（curCount=12，is_user 结尾 => curTurnBase=12 <= 12）
  const nPlus1Chat = [...mkAlternatingChat(11, '日常'), { is_user: true, is_system: false, mes: '站起来靠近那个人' }];
  const nPlus1Plot = renderEjs(brushStat, { source: plotSrc, chat: nPlus1Chat, chatId: 'save_alpha' });
  const nPlus1Upd = renderEjs(brushStat, { source: updateSrc, chat: nPlus1Chat, chatId: 'save_alpha' });
  assert.match(nPlus1Plot, /刚擦肩过客（灰兜帽与半张车票｜灰绒兜帽少女｜档案名：泽露特｜/);
  assert.match(nPlus1Plot, /自然错身断开，不尾随、不安排二次撞见/);
  assert.match(nPlus1Plot, /仅打招呼、闲聊或顺手帮小忙时，按轻量插曲或熟人客串处理/);
  assert.match(nPlus1Upd, /离开、未搭理或仅顺手轻帮、闲聊客串收尾时不立项、不改动 `\/关系列表`，保持 `前兆` 不变/);

  // Turn N+1 Swipe（13 条消息，尾楼为 AI => curTurnBase=12 <= 12，仍保活）
  const nPlus1SwipeChat = [...nPlus1Chat, { is_user: false, is_system: false, mes: '待重roll的回复' }];
  const nPlus1SwipePlot = renderEjs(brushStat, { source: plotSrc, chat: nPlus1SwipeChat, chatId: 'save_alpha', generateType: 'swipe' });
  assert.match(nPlus1SwipePlot, /刚擦肩过客（灰兜帽与半张车票/, 'Turn N+1 Swipe 仍应保持轻分岔窗口');

  // Turn N+2 静默态（curCount=14，上一条 AI 含真名「泽露特」，但玩家说去公会看看）：严格 +0 字符且不自唤醒
  const silentChat = [
    ...mkAlternatingChat(12, '旧消息', 'AI 回复包含 泽露特 与 灰兜帽与半张车票'),
    { is_user: false, is_system: false, mes: '<char_info>姓名: 泽露特</char_info>' },
    { is_user: true, is_system: false, mes: '去冒险者公会看看委托板' },
  ];
  const baselineNoStoryStat = mkBaseTownStat(hitTown, { 已偶遇区: [hitTown] });
  baselineNoStoryStat.关系列表 = brushStat.关系列表;
  const basePlot = renderEjs(baselineNoStoryStat, { source: plotSrc, chat: silentChat, chatId: 'save_alpha' });
  const baseUpd = renderEjs(baselineNoStoryStat, { source: updateSrc, chat: silentChat, chatId: 'save_alpha' });
  const baseAll = renderEjs(baselineNoStoryStat, { source: ejsSource, chat: silentChat, chatId: 'save_alpha' });
  const silentPlot = renderEjs(brushStat, { source: plotSrc, chat: silentChat, chatId: 'save_alpha' });
  const silentUpd = renderEjs(brushStat, { source: updateSrc, chat: silentChat, chatId: 'save_alpha' });
  const silentAll = renderEjs(brushStat, { source: ejsSource, chat: silentChat, chatId: 'save_alpha' });
  assert.equal(silentPlot, basePlot, 'N+2 静默态 plot 必须严格 +0 字符');
  assert.equal(silentUpd, baseUpd, 'N+2 静默态 update 必须严格 +0 字符（含当前状态行隐藏）');
  assert.equal(silentAll, baseAll, 'N+2 静默态 all 必须严格 +0 字符');
  assert.ok(silentUpd.length < 2550, `N+2 静默态 update 须守住 < 2550 门禁（当前 ${silentUpd.length}）`);

  // 零红点反跳：擦肩前兆全程不写入 progressToken
  const brushUiState = readStoryArcState(brushStat, { chatCount: 14 });
  assert.equal(brushUiState.progressToken, '', '擦肩前兆不得进入 progressToken 以防 N+1→N+2 幽灵红点');

  // 4) 无名寻人组合唤醒（仅买兜帽不误触；含寻人动词+特征词精准唤醒）与离场档案安全回喂
  const buyHatChat = [...silentChat.slice(0, -1), { is_user: true, is_system: false, mes: '去铺子买一顶兜帽御寒' }];
  const buyHatPlot = renderEjs(brushStat, { source: plotSrc, chat: buyHatChat, chatId: 'save_alpha' });
  assert.doesNotMatch(buyHatPlot, /重逢启幕/, '无寻人动词仅提特征词不应误唤醒静默擦肩前兆');

  const seekChat = [...silentChat.slice(0, -1), { is_user: true, is_system: false, mes: '去打听那个戴兜帽的女孩的下落' }];
  const seekPlot = renderEjs(brushStat, { source: plotSrc, chat: seekChat, chatId: 'save_alpha' });
  const seekUpd = renderEjs(brushStat, { source: updateSrc, chat: seekChat, chatId: 'save_alpha' });
  assert.match(seekPlot, /重逢启幕（灰兜帽与半张车票｜C级｜灰绒兜帽少女｜档案名：泽露特｜初遇：/);
  assert.match(seekPlot, /后台档案参考（仅作衔接依据，未公开隐情不可提前点破）：着装：外披一件连帽灰绒旅行斗篷.*背景：生于帝国中部领主庄园/);
  assert.match(seekUpd, /擦肩前兆「灰兜帽与半张车票」已被唤醒并顺接启幕/);
  assert.doesNotMatch(seekUpd, /未介入时保持前兆不变/, '唤醒态 update 应使用直立语气');

  // 弱模型容错：特征词写成顿号分隔字符串时仍能正常组合唤醒
  const strCluesStat = JSON.parse(JSON.stringify(brushStat));
  strCluesStat.事件.任务情报板.剧情.前兆.特征词 = '兜帽、车票，艾瑟嘉德';
  const strCluesPlot = renderEjs(strCluesStat, { source: plotSrc, chat: seekChat, chatId: 'save_alpha' });
  assert.match(strCluesPlot, /重逢启幕（灰兜帽与半张车票/, '弱模型将特征词写成字符串时也应正常拆分并唤醒');

  // _隐藏 === true 或 在场 === true 时不补喂离场档案
  const hiddenRelStat = JSON.parse(JSON.stringify(brushStat));
  hiddenRelStat.关系列表.泽露特._隐藏 = true;
  const hiddenRelPlot = renderEjs(hiddenRelStat, { source: plotSrc, chat: seekChat, chatId: 'save_alpha' });
  assert.doesNotMatch(hiddenRelPlot, /后台档案参考/, '_隐藏 === true 的角色不得被补喂离场档案');
  const presentRelStat = JSON.parse(JSON.stringify(brushStat));
  presentRelStat.关系列表.泽露特.在场 = true;
  const presentRelPlot = renderEjs(presentRelStat, { source: plotSrc, chat: seekChat, chatId: 'save_alpha' });
  assert.doesNotMatch(presentRelPlot, /后台档案参考/, '在场 === true 的角色不重复补喂离场档案');

  // 5) Turn N 刚出楼即点面板「开启篇章」→ Turn N+1 直走重逢启幕（不被轻分岔压回）+ 跨城寻人优先于新城偶遇 + 跨城地点校准
  const wakeRes = wakeStoryOmenRequest(brushStat, { chatCount: 10 });
  assert.ok(!wakeRes.error);
  assert.equal(wakeRes.stat.事件.任务情报板.剧情.前兆.续接消息数, 10);
  assert.equal(wakeRes.draftText, `去打听一下先前在${hitTown}遇见的灰绒兜帽少女的下落。`, '擦肩打听句应优先使用公开称呼防剧透真名');
  assert.equal(buildStoryOmenWakeDraft(brushUiState.omen).includes('泽露特'), false);

  const turnN1PanelWokenPlot = renderEjs(wakeRes.stat, { source: plotSrc, chat: nPlus1Chat, chatId: 'save_alpha' });
  const turnN1PanelWokenUpd = renderEjs(wakeRes.stat, { source: updateSrc, chat: nPlus1Chat, chatId: 'save_alpha' });
  assert.match(turnN1PanelWokenPlot, /重逢启幕（灰兜帽与半张车票/, 'Turn N 刚出楼点面板开启，Turn N+1 应直接进入重逢启幕而非被轻分岔压回');
  assert.doesNotMatch(turnN1PanelWokenPlot, /刚擦肩过客/);
  assert.match(turnN1PanelWokenUpd, /擦肩前兆「灰兜帽与半张车票」已被唤醒并顺接启幕/);

  // 跨城到命中 35% 的另一座城酒馆，且输入寻人句 → 跨城寻人优先于新城偶遇，立项地点校准为当前城
  const crossTownStat = mkBaseTownStat(hitTown, { 前兆: { ...brushOmen, 地点: '风车镇' } });
  crossTownStat.关系列表 = brushStat.关系列表;
  const crossSeekPlot = renderEjs(crossTownStat, { source: plotSrc, chat: seekChat, chatId: 'save_alpha' });
  const crossSeekUpd = renderEjs(crossTownStat, { source: updateSrc, chat: seekChat, chatId: 'save_alpha' });
  assert.match(crossSeekPlot, /重逢启幕（灰兜帽与半张车票.*初遇：风车镇/);
  assert.match(crossSeekPlot, /当前已不在初遇地点，如果合理可按对方动向或驿路线索/);
  assert.doesNotMatch(crossSeekPlot, /旅途擦肩（原创过客）:/, '跨城寻人当轮不得被新城 35% 偶遇覆盖撞车');
  assert.match(crossSeekUpd, new RegExp(`"地点":"${hitTown}"`), '跨城唤醒立项地点应校准为当前所在城镇');

  // 10 回合（20 条消息）跨区 CD：msgCount=10 时，curTurnBase=28(<30) 拦住跨区懒替换，curTurnBase=30(>=30) 放行新擦肩
  const cdBlockedChat = [...mkAlternatingChat(27, '在集市逛街'), { is_user: true, is_system: false, mes: '在广场散步' }];
  const cdBlockedPlot = renderEjs(crossTownStat, { source: plotSrc, chat: cdBlockedChat, chatId: 'save_alpha' });
  assert.doesNotMatch(cdBlockedPlot, /旅途擦肩（原创过客）:/, '距上次擦肩未满 10 回合（20 条消息）时，跨区不得覆盖旧前兆触发新擦肩');

  const cdReadyChat = [...mkAlternatingChat(29, '在集市逛街'), { is_user: true, is_system: false, mes: '在广场散步' }];
  const cdReadyPlot = renderEjs(crossTownStat, { source: plotSrc, chat: cdReadyChat, chatId: 'save_alpha' });
  const cdReadyUpd = renderEjs(crossTownStat, { source: updateSrc, chat: cdReadyChat, chatId: 'save_alpha' });
  assert.match(cdReadyPlot, /旅途擦肩（原创过客）:/, '满 10 回合（20 条消息）跨区 CD 后，新区域应允许触发并懒替换未锁定擦肩前兆');
  assert.match(
    cdReadyUpd,
    /"op":"replace","path":"\/事件\/任务情报板\/剧情\/前兆"/,
    '满跨区 CD 懒替换既有擦肩前兆时 update 应精确输出 replace /事件/任务情报板/剧情/前兆',
  );

  // 一审补测 1：v3.20.0 已下线假象余震，老档残留待引爆静默跳过，绝不覆盖刚擦肩热窗口（JustMet）或面板已唤醒（PanelWoken）的擦肩前兆
  const aftershockLead = { 标题: '旧磨坊案', 区域: hitTown, 类型: '假象余震', 引信: '印泥异样', 触发后消息数: 2, 过期消息数: 30 };
  const justMetWithLead = JSON.parse(JSON.stringify(brushStat));
  justMetWithLead.事件.任务情报板.导演状态 = { 待引爆: [aftershockLead] };
  const justMetLeadPlot = renderEjs(justMetWithLead, { source: plotSrc, chat: nPlus1Chat, chatId: 'save_alpha' });
  const justMetLeadUpd = renderEjs(justMetWithLead, { source: updateSrc, chat: nPlus1Chat, chatId: 'save_alpha' });
  assert.match(justMetLeadPlot, /刚擦肩过客（灰兜帽与半张车票/, '老档残留假象余震不得压掉 Turn N+1 刚擦肩热分岔');
  assert.match(justMetLeadUpd, /擦肩过客「灰兜帽与半张车票」仅在 <user> 主动深挖隐情/, '热窗口期间擦肩前兆更新指引应完整保留');
  assert.doesNotMatch(justMetLeadUpd, /因果引爆|异常细节/, 'v3.20.0 已下线假象余震，热窗口期间老档待引爆须静默跳过');

  const panelWokenWithLead = JSON.parse(JSON.stringify(wakeRes.stat));
  panelWokenWithLead.事件.任务情报板.导演状态 = { 待引爆: [aftershockLead] };
  const wokenLeadPlot = renderEjs(panelWokenWithLead, { source: plotSrc, chat: nPlus1Chat, chatId: 'save_alpha' });
  const wokenLeadUpd = renderEjs(panelWokenWithLead, { source: updateSrc, chat: nPlus1Chat, chatId: 'save_alpha' });
  assert.match(wokenLeadPlot, /重逢启幕（灰兜帽与半张车票/, '老档残留假象余震不得销毁玩家已点的待重逢预约');
  assert.match(wokenLeadUpd, /擦肩前兆「灰兜帽与半张车票」已被唤醒并顺接启幕/, '待重逢期间擦肩唤醒立项指引应完整保留');
  assert.doesNotMatch(wokenLeadUpd, /因果引爆|异常细节/, 'v3.20.0 已下线假象余震，待重逢期间老档待引爆须静默跳过');

  // 一审补测 2：_storyRegionAlreadyMet 历史扫描跳过 is_system: true 快照（含尾楼系统消息）
  const sysHistoryChat = [
    { is_user: false, is_system: true, mes: '系统日志', variables: { 0: { stat_data: swipeTailOldOmen } }, swipe_id: 0 },
    { is_user: true, is_system: false, mes: '进酒馆点碗热汤' },
    { is_user: false, is_system: true, mes: '尾部系统提示', variables: { 0: { stat_data: swipeTailOldOmen } }, swipe_id: 0 },
  ];
  const sysHistoryPlot = renderEjs(hitStat, { source: plotSrc, chat: sysHistoryChat, chatId: 'save_alpha' });
  assert.match(sysHistoryPlot, /旅途擦肩（原创过客）:/, 'is_system: true 历史消息挂载的旧前兆快照不得误拦正常旅途擦肩');

  // 一审补测 3：世界书缺标题擦肩前兆同步防真名回退（不拼出 泽露特的传闻）
  const wbNoTitleBrush = JSON.parse(JSON.stringify(brushStat));
  wbNoTitleBrush.事件.任务情报板.剧情.前兆.标题 = '';
  const wbNoTitlePlot = renderEjs(wbNoTitleBrush, { source: plotSrc, chat: nPlus1Chat, chatId: 'save_alpha' });
  const wbNoTitleUpd = renderEjs(wbNoTitleBrush, { source: updateSrc, chat: nPlus1Chat, chatId: 'save_alpha' });
  assert.doesNotMatch(`${wbNoTitlePlot}\n${wbNoTitleUpd}`, /泽露特的传闻/, '世界书侧擦肩前兆缺标题时不得回退拼出 真名的传闻');
  assert.match(wbNoTitlePlot, /刚擦肩过客（灰绒兜帽少女｜灰绒兜帽少女｜档案名：泽露特/, '缺标题时世界书应优先回退公开称呼');

  // 一审补测 4：startBondQuestRequest 透传 eventHooks 礼让期保活拦截过期 待开启 / 待重逢
  const yieldHooks = { ev_story: { active: true, title: '主线事件链', story: { yield: true } } };
  const bondBlockedByHookYieldWake = startBondQuestRequest(wakeRes.stat, '泽露特', 50, { chatCount: 30, eventHooks: yieldHooks });
  assert.match(bondBlockedByHookYieldWake.error || '', /预约重逢启幕/, 'qa_event_hooks 礼让期超 +6 仍应保活拦截同角色羁绊预约');
  const pendForHookYield = startStoryArcRequest(brushStat, { roleName: '艾琳', chatCount: 10 });
  const bondBlockedByHookYieldPend = startBondQuestRequest(pendForHookYield.stat, '艾琳', 50, { chatCount: 30, eventHooks: yieldHooks });
  assert.match(bondBlockedByHookYieldPend.error || '', /启幕台预约剧情篇章/, 'qa_event_hooks 礼让期超 +6 仍应保活拦截同角色待开启羁绊冲突');

  // 一审附记 1 补测：【假象余震二段】即使弱模型误把一阶段 余震引信 复制进真相，也不得输出留种 Patch
  const asStage2Stat = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-6月-5日' },
    任务列表: { 磨坊旧案追查: { 状态: '进行中', 目标: '核查残账' } },
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        更新日: '复兴纪元488年-6月-5日',
        列表: [
          {
            id: 'as2',
            类别: '本地主线',
            等级: 'B',
            标题: '磨坊旧案追查',
            方式: '调查',
            地点: '风车镇',
            预期收益: ['金币 ×120', '密信', '徽章'],
            真相: '【假象余震二段】幕后商行试图毁账｜余震引信：账本印泥残留异常',
            更新日: '复兴纪元488年-6月-5日',
          },
        ],
      },
    },
  };
  const asStage2Upd = renderEjs(asStage2Stat, { source: updateSrc, chat: [{ is_user: true, mes: '结案交付' }] });
  assert.doesNotMatch(asStage2Upd, /留种Patch|待引爆/, '【假象余震二段】即使误带余震引信也不得再次输出留种 Patch');

  // 附记 3 补测 + #023 硬锚点与去男化原型同步：原创去复读（存档盐独立、尾楼 swipes.length 0->9 轮遍 10 原型且不改 35% 命中、旧部重甲年龄过滤与硬锚点物理剥离）
  const seenDirs = new Set();
  const seenProfiles = new Set();
  for (let sw = 0; sw < 10; sw += 1) {
    const swipeChat = sw === 0
      ? [{ is_user: true, is_system: false, mes: '进酒馆点碗肉汤' }]
      : [
          { is_user: true, is_system: false, mes: '进酒馆点碗肉汤' },
          { is_user: false, is_system: false, mes: `第${sw}页`, swipes: new Array(sw).fill('页') },
        ];
    const p = renderEjs(hitStat, {
      source: plotSrc,
      chat: swipeChat,
      chatId: 'save_alpha',
      generateType: sw === 0 ? '' : 'swipe',
    });
    assert.match(p, /旅途擦肩（原创过客）:/, `第 ${sw} 次右滑不应改变 35% 擦肩命中判定`);
    const dm = p.match(/1 位原创过客（([^）]+)）擦肩；可参考方向：([^；]+)；/);
    assert.ok(dm, `第 ${sw} 次右滑应将人物硬锚点物理剥离出可参考方向：${p}`);
    const [, profileText, dirText] = dm;
    seenDirs.add(dirText);
    seenProfiles.add(profileText);
    assert.match(profileText, /^(半大少年|半大少女|青年男性|青年女性|成年男性|成年女性|中年男性|中年女性)，种族与出身贴合当地风土$/, `人物硬锚点应为最纯粹中性年龄性别锚点：${profileText}`);
    assert.doesNotMatch(`${dirText}\n${profileText}\n${p}`, /小本本|吐槽欲|男老手|女老手|圣堂驱魔人|贵族小姐|逃避联姻的贵族后裔|骄傲爱惹事|性格与专长|专长刻意错开|原创命运主角|见习骑士|猎魔游侠|挂剑多年的老骑士|退隐老兵|逃亡斗士|年轻剑客|部族武者/, '不得含已清理黑话、旧硬锁词、反差外溢词、命运主角或强男/武侠先验词');
    if (dirText.includes('退隐多年的前佣兵')) {
      assert.doesNotMatch(profileText, /半大少年|半大少女|青年男性|青年女性/, '旧部重甲不得拼出少年或青年轮廓');
    }
    if (dirText.includes('藏起真实身份的候补圣职') || dirText.includes('见习剑手、初级冒险者') || dirText.includes('卷入比武大会、领地宿怨')) {
      assert.doesNotMatch(profileText, /中年男性|中年女性/, '年轻系原型不得拼出中年轮廓');
    }
    if (dirText.includes('追踪变异魔兽')) {
      assert.match(dirText, /圣堂修会成员/, '民俗狩魔应使用中性圣堂修会成员称谓');
    }
  }
  assert.equal(seenDirs.size, 10, '连续 10 次右滑（swipes.length 0..9）应轮遍全部 10 个原创原型不重复');
  assert.ok(seenProfiles.size >= 5, `连续 10 次右滑人物轮廓应充分轮换（当前 ${seenProfiles.size}）`);

  const saltDirs = new Set();
  const allSeenPersonas = new Set();
  for (let k = 1; k <= 12; k += 1) {
    const pendOnlyStat = mkBaseTownStat('红叶镇', { 待开启: { 角色名: '', 题材倾向: '', 消息数: 2 } });
    const p = renderEjs(pendOnlyStat, { source: plotSrc, chat: [{ is_user: true, mes: '逛逛' }], chatId: `diff_save_${k}` });
    const m = p.match(/1 位原创主角（([^）]+)）自然启幕三拍成长弧光（`起势`→`变局`→`终局`；可参考方向：([^；]+)；/);
    if (m) {
      allSeenPersonas.add(m[1]);
      saltDirs.add(m[2]);
    }
  }
  assert.ok(saltDirs.size >= 3, `不同 chatId 存档盐在同一天同城镇应抽出多个不同原型（当前 ${saltDirs.size}）`);

  // 跨存档 × 右滑覆盖全部 8 项纯中性轮廓 + 精确年龄段边界 + 手填 theme 无冲突兜底校验
  const matrixPendStat = mkBaseTownStat('红叶镇', { 待开启: { 角色名: '', 题材倾向: '', 消息数: 2 } });
  for (let sIdx = 1; sIdx <= 6; sIdx += 1) {
    for (let sw = 0; sw < 10; sw += 1) {
      const mChat = sw === 0
        ? [{ is_user: true, is_system: false, mes: '逛逛' }]
        : [
            { is_user: true, is_system: false, mes: '逛逛' },
            { is_user: false, is_system: false, mes: `页${sw}`, swipes: new Array(sw).fill('页') },
          ];
      const out = renderEjs(matrixPendStat, {
        source: plotSrc,
        chat: mChat,
        chatId: `matrix_save_${sIdx}`,
        generateType: sw === 0 ? '' : 'swipe',
      });
      const m = out.match(/1 位原创主角（([^）]+)）自然启幕三拍成长弧光（`起势`→`变局`→`终局`；可参考方向：([^；]+)；/);
      assert.ok(m, `matrix_save_${sIdx} sw=${sw} 应输出物理剥离的原创主角硬锚点与可参考方向`);
      const [, prof, dir] = m;
      const pm = prof.match(/^(半大少年|半大少女|青年男性|青年女性|成年男性|成年女性|中年男性|中年女性)，种族与出身贴合当地风土$/);
      assert.ok(pm, `人物轮廓应严格为最纯粹纯中性轮廓：${prof}`);
      allSeenPersonas.add(prof);
      if (dir.includes('退隐多年的前佣兵')) {
        assert.match(pm[1], /^(成年男性|成年女性|中年男性|中年女性)$/, `旧部重甲仅限成年/中年，实际：${pm[1]}`);
      }
      if (dir.includes('藏起真实身份的候补圣职') || dir.includes('见习剑手、初级冒险者') || dir.includes('卷入比武大会、领地宿怨')) {
        assert.doesNotMatch(pm[1], /^中年/, `年轻系原型不得配中年，实际：${pm[1]}`);
      }
    }
  }
  assert.equal(allSeenPersonas.size, 8, `跨存档与右滑遍历应覆盖全部 8 项纯中性轮廓（当前 ${allSeenPersonas.size}）`);

  const themedPendStat = mkBaseTownStat('红叶镇', { 待开启: { 角色名: '', 题材倾向: '边城旧誓', 消息数: 2 } });
  const themedPlot = renderEjs(themedPendStat, { source: plotSrc, chat: [{ is_user: true, mes: '逛逛' }] });
  const themedAll = renderEjs(themedPendStat, { source: ejsSource, chat: [{ is_user: true, mes: '逛逛' }] });
  assert.match(themedPlot, /以 1 位原创主角自然启幕三拍成长弧光（`起势`→`变局`→`终局`；按指定倾向在当地西幻风土中展开；指定倾向未指定性别或年龄时，主角设定为(半大少年|半大少女|青年男性|青年女性|成年男性|成年女性|中年男性|中年女性)；由具体场面直接切入/, '手填 theme plot 分支主语应保持无性别并附条件兜底轮廓');
  assert.match(themedAll, /以 1 位原创主角自然启幕三拍成长弧光（按指定倾向在当地西幻风土中展开；指定倾向未指定性别或年龄时，主角设定为(半大少年|半大少女|青年男性|青年女性|成年男性|成年女性|中年男性|中年女性)；由具体场面直接切入/, '手填 theme all 分支应同步保持无性别主语并附条件兜底轮廓');
  assert.doesNotMatch(`${themedPlot}\n${themedAll}`, /专长刻意错开|原创命运主角/, '手填 theme 分支不得残留错开 <user> 或命运主角');
  assert.doesNotMatch(`${themedPlot}\n${themedAll}`, /性格与专长/, '手填 theme 双端不得残留性格与专长');

  // 6) 前端维护、互斥、合流与 DOM 防剧透验证
  // 捕获新增擦肩前兆写入 已偶遇区，并在弱模型漏写 消息数 时自动回填 curCount
  const missingMsgOmen = { ...brushOmen, 地点: '白石城' };
  delete missingMsgOmen.消息数;
  const freshBrushStat = mkBaseTownStat('白石城', { 前兆: missingMsgOmen });
  const capPlan = computeStoryArcMaintenance(freshBrushStat, { chatCount: 12 });
  assert.equal(capPlan.storyChanged, true);
  assert.deepEqual(capPlan.nextStory.已偶遇区, ['白石城']);
  assert.equal(capPlan.nextStory.前兆.消息数, 12, '弱模型漏写擦肩前兆 消息数 时前端维护应自动回填以保活热窗口与 10 回合 CD');

  // 礼让期保活 wakeActive & 顺延 续接消息数；非礼让期超 +6 仅删 续接消息数 保留前兆
  const yieldingWakeStat = JSON.parse(JSON.stringify(wakeRes.stat));
  yieldingWakeStat.事件.开启 = true;
  const yieldUi = readStoryArcState(yieldingWakeStat, { chatCount: 25 });
  assert.equal(yieldUi.omen.wakeActive, true, '礼让期 UI 应对 omen.wakeActive 保活');
  const yieldPlan = computeStoryArcMaintenance(yieldingWakeStat, { chatCount: 25 });
  assert.equal(yieldPlan.nextStory.前兆.续接消息数, 25, '礼让期维护应顺延 前兆.续接消息数');

  const expiredWakePlan = computeStoryArcMaintenance(wakeRes.stat, { chatCount: 25 });
  assert.equal(expiredWakePlan.nextStory.前兆.续接消息数, undefined, '非礼让期超 +6 仅删 续接消息数 单键');
  assert.equal(expiredWakePlan.nextStory.前兆.标题, '灰兜帽与半张车票', '超期清理 续接消息数 后仍保留前兆本身');

  // 正常结案清空 已偶遇区（delete，不留空数组壳）；空/畸形 已偶遇区 清洗
  const dirtyVisitedStat = mkBaseTownStat(hitTown, { 已偶遇区: [] });
  const cleanEmptyVisited = computeStoryArcMaintenance(dirtyVisitedStat, { chatCount: 15 });
  assert.equal(cleanEmptyVisited.nextStory, null, '空数组 已偶遇区 应被彻底清理不留空壳');

  const prevActForSettle = mkBaseTownStat(hitTown, {
    已偶遇区: [hitTown, '风车镇'],
    进行中: {
      id: 'arc_3105',
      标题: '灰兜帽与半张车票',
      等级: 'C',
      阶段: '终局',
      地点: hitTown,
      更新日: '复兴纪元488年-1月-1日',
      主角: { 姓名: '泽露特', 来源: '原创', 身份: '兜帽旅人' },
    },
  });
  const afterSettleStat = mkBaseTownStat(hitTown, {
    已偶遇区: [hitTown, '风车镇'],
    已完结: [{ id: 'arc_3105', 标题: '灰兜帽与半张车票', 主角名: '泽露特', 结局: '顺利脱身远行', 结案日: '复兴纪元488年-1月-5日' }],
  });
  const settledPlan = computeStoryArcMaintenance(afterSettleStat, { prevStat: prevActForSettle, chatCount: 30 });
  assert.ok(settledPlan.interludeAction, '正常结案应触发间章');
  assert.equal(Object.prototype.hasOwnProperty.call(settledPlan.nextStory, '已偶遇区'), false, '正常结案应 delete 已偶遇区 开启下一轮回');

  // dismissStoryOmen 写入 已偶遇区；startBondQuestRequest 拦截同角色 wakeActive；startStoryArcRequest 同人合流/他人清唤醒
  const dismissedBrush = dismissStoryOmen(freshBrushStat);
  assert.deepEqual(dismissedBrush.stat.事件.任务情报板.剧情, { 已偶遇区: ['白石城'] });

  const bondBlockedByWake = startBondQuestRequest(wakeRes.stat, '泽露特', 50, { chatCount: 11 });
  assert.match(bondBlockedByWake.error || '', /预约重逢启幕/, '存在同角色 omen.wakeActive 时应拦截羁绊预约');

  const mergedStart = startStoryArcRequest(brushStat, { roleName: '泽露特', chatCount: 14 });
  assert.ok(!mergedStart.error);
  assert.equal(mergedStart.stat.事件.任务情报板.剧情.待开启, undefined, '启幕台点选命中现存擦肩主角时应合流到 前兆.续接消息数');
  assert.equal(mergedStart.stat.事件.任务情报板.剧情.前兆.续接消息数, 14);

  const otherStart = startStoryArcRequest(wakeRes.stat, { roleName: '艾琳', chatCount: 14 });
  assert.ok(!otherStart.error);
  assert.equal(otherStart.stat.事件.任务情报板.剧情.待开启.角色名, '艾琳');
  assert.equal(otherStart.stat.事件.任务情报板.剧情.前兆.续接消息数, undefined, '预约其他角色时应顺手清除旧 前兆.续接消息数');

  // 存在未过期 待开启 时，wakeStoryOmenRequest 应报错拦截而非静默丢弃；已 wakeActive 时重复预约应拦截防无限续期
  const wakeBlockedByPending = wakeStoryOmenRequest(otherStart.stat, { chatCount: 15 });
  assert.match(wakeBlockedByPending.error || '', /待开启预约/, '存在未过期启幕台预约时不得静默删除');
  const dupWake = wakeStoryOmenRequest(wakeRes.stat, { chatCount: 12 });
  assert.match(dupWake.error || '', /已在待重逢预约中/, '已处于待重逢预约时不得重复重置续接窗口');

  // 缺 称呼 时，前端解析、打听句与横幅卡片严禁回退暴露未公开真名
  const noAliasBrushStat = JSON.parse(JSON.stringify(brushStat));
  noAliasBrushStat.事件.任务情报板.剧情.前兆.称呼 = '';
  noAliasBrushStat.事件.任务情报板.剧情.前兆.标题 = '';
  const noAliasState = readStoryArcState(noAliasBrushStat, { chatCount: 14 });
  assert.equal(noAliasState.omen.title, '旅途偶遇', '缺称呼与标题的擦肩前兆不得拼出 真名的传闻');
  assert.doesNotMatch(buildStoryOmenWakeDraft(noAliasState.omen), /泽露特/, '缺称呼的擦肩打听句不得回退真名');

  // DOM 回归：旅途擦肩卡片不泄露未公开真名（含缺称呼兜底），唤醒态展示 待重逢 与 取消待重逢
  const { renderStoryBanner } = await import('../../src/ui/storyBanner.js');
  const doc = createMiniDom();
  doc.createTextNode = (t) => ({ nodeType: 3, textContent: String(t ?? ''), get innerHTML() { return this.textContent; } });
  const prevDoc = globalThis.document;
  globalThis.document = doc;
  try {
    const brushCardState = readState(brushStat, { chatCount: 14 }).questBoard;
    const brushHtml = renderStoryBanner(brushCardState.storyArc, { bond: brushCardState.bond }).innerHTML || '';
    assert.match(brushHtml, /旅途擦肩 · C级/);
    assert.match(brushHtml, /灰绒兜帽少女/);
    assert.doesNotMatch(brushHtml, /泽露特/, '擦肩前兆卡片有公开称呼时不得提前泄露未公开真名');
    assert.match(brushHtml, /开启篇章/);

    const noAliasCardState = readState(noAliasBrushStat, { chatCount: 14 }).questBoard;
    const noAliasHtml = renderStoryBanner(noAliasCardState.storyArc, { bond: noAliasCardState.bond }).innerHTML || '';
    assert.doesNotMatch(noAliasHtml, /泽露特/, '擦肩前兆缺少称呼时卡片也不得回退泄露未公开真名');

    const wokenCardState = readState(wakeRes.stat, { chatCount: 11 }).questBoard;
    const wokenHtml = renderStoryBanner(wokenCardState.storyArc, { bond: wokenCardState.bond }).innerHTML || '';
    assert.match(wokenHtml, /待重逢/);
    assert.match(wokenHtml, /取消待重逢/);
  } finally {
    globalThis.document = prevDoc;
  }
});

test('原版状态栏头像只读联动：同步挂载/缓存重绘、IDB 优先与 removed 墓碑、跨卡隔离与协议拦截', async () => {
  const host = await import('../../src/host.js');
  const { ps, ui } = await import('../../src/ui/panelStore.js');
  const { renderStoryBanner } = await import('../../src/ui/storyBanner.js');

  const doc = createMiniDom();
  doc.createTextNode = (t) => ({ nodeType: 3, textContent: String(t ?? ''), get innerHTML() { return this.textContent; } });

  const prevDoc = globalThis.document;
  const prevIdb = globalThis.indexedDB;
  const prevGetVars = globalThis.getVariables;
  const prevGetChar = globalThis.getCurrentCharacterName;
  const prevSt = globalThis.SillyTavern;
  const prevExpanded = ui.storyExpanded;
  const prevEpoch = ps.chatEpoch;

  const findByClass = (root, cls) => {
    if (!root) return null;
    if (root.classList?.contains?.(cls)) return root;
    for (const c of root.children || []) {
      const hit = findByClass(c, cls);
      if (hit) return hit;
    }
    return null;
  };
  const flushAsync = async () => {
    for (let i = 0; i < 6; i += 1) {
      await Promise.resolve();
    }
    await new Promise((r) => setTimeout(r, 15));
  };
  const makeActiveSa = (heroName) => ({
    active: {
      id: 'arc_avatar_test',
      title: '西境旧剑客',
      rank: 'C',
      stage: '起势',
      stageIndex: 0,
      location: '红叶镇',
      updatedDay: '复兴纪元488年-1月-1日',
      away: false,
      pendingWrap: false,
      climax: false,
      hero: { name: heroName, source: '世界书', identity: '护卫', present: true },
      recaps: [],
      diaryIndex: -1,
    },
    omen: null,
    pending: null,
    completed: [],
    relationNames: [],
    blockedCharacters: [],
  });

  let curCharName = '命定之诗';
  let curChatId = 'chat_avatar_a';
  let chatPartners = {};
  let idbStore = new Map();
  let idbMissing = false;
  let openCalls = [];
  let abortCalls = 0;
  let errorPrevented = 0;
  let delayIdb = false;

  const makeMockIdb = () => ({
    open(...args) {
      openCalls.push(args);
      const req = { result: null, transaction: null };
      const runOpen = () => {
        if (idbMissing) {
          req.transaction = {
            abort() {
              abortCalls += 1;
            },
          };
          req.onupgradeneeded?.({});
          req.onerror?.({
            preventDefault() {
              errorPrevented += 1;
            },
          });
          return;
        }
        req.result = {
          objectStoreNames: { contains: (n) => n === 'avatars' },
          close() {},
          transaction() {
            return {
              onabort: null,
              objectStore() {
                return {
                  get(key) {
                    const getReq = { result: idbStore.get(key) };
                    queueMicrotask(() => getReq.onsuccess?.());
                    return getReq;
                  },
                };
              },
            };
          },
        };
        req.onsuccess?.();
      };
      if (delayIdb) setTimeout(runOpen, 5);
      else queueMicrotask(runOpen);
      return req;
    },
  });

  globalThis.document = doc;
  globalThis.indexedDB = makeMockIdb();
  globalThis.getCurrentCharacterName = () => curCharName;
  globalThis.getVariables = () => ({ status: { externalAvatars: { partners: chatPartners } } });
  globalThis.SillyTavern = { getContext: () => ({ chatId: curChatId, chat: [] }) };
  ui.storyExpanded = true;

  try {
    // 1) 协议与 SVG 分层安全校验
    chatPartners = {
      合法立绘: { url: 'https://cdn.example.com/stella.png' },
      非HTTPS: { url: 'http://cdn.example.com/stella.png' },
      外链SVG: { url: 'https://cdn.example.com/stella.svg?v=1' },
      编码SVG: { url: 'https://cdn.example.com/stella%2esvg' },
      脚本协议: { url: 'javascript:alert(1)' },
      Blob协议: { url: 'blob:https://cdn.example.com/1234' },
    };
    assert.equal(host.readChatPartnerAvatarUrl('合法立绘'), 'https://cdn.example.com/stella.png');
    assert.equal(host.readChatPartnerAvatarUrl('非HTTPS'), '', 'externalAvatars 应拒绝非 HTTPS');
    assert.equal(host.readChatPartnerAvatarUrl('外链SVG'), '', 'externalAvatars 应拒绝 .svg');
    assert.equal(host.readChatPartnerAvatarUrl('编码SVG'), '', 'externalAvatars 应拒绝 URL 编码的 %2esvg');
    assert.equal(host.readChatPartnerAvatarUrl('脚本协议'), '');
    assert.equal(host.readChatPartnerAvatarUrl('Blob协议'), '');
    assert.equal(host.readChatPartnerAvatarUrl('toString'), '', '原型键不得泄漏');

    // IDB 拒绝 data:image/svg+xml 与 blob:，放行合法 data:image/png 与 http/https
    idbStore.set('status:命定之诗::partner::恶意SVG', { source_type: 'upload', value: 'data:image/svg+xml,<svg/>' });
    idbStore.set('status:命定之诗::partner::本地Blob', { source_type: 'upload', value: 'blob:https://local/1' });
    idbStore.set('status:命定之诗::partner::本地PNG', { source_type: 'upload', value: 'data:image/png;base64,AAA' });
    assert.equal(await host.readPartnerAvatarUrl('恶意SVG'), '');
    assert.equal(await host.readPartnerAvatarUrl('本地Blob'), '');
    assert.equal(await host.readPartnerAvatarUrl('本地PNG'), 'data:image/png;base64,AAA');

    // 2) 不传版本号打开 + 库不存在时 onupgradeneeded 主动 abort 永不建库
    openCalls = [];
    idbMissing = true;
    assert.equal(await host.readPartnerAvatarUrl('合法立绘'), 'https://cdn.example.com/stella.png');
    assert.equal(openCalls.length, 1);
    assert.deepEqual(openCalls[0], ['status-avatar-db'], 'idb.open 不得硬编码版本号，防止未来 VersionError');
    assert.equal(abortCalls, 1, '库不存在时必须主动 abort 事务，严禁建空库');
    assert.equal(errorPrevented, 1, 'abort 引发的 onerror 应 preventDefault');
    idbMissing = false;

    // 3) [高危 #1 回归] 外部立绘包首帧同步挂载（构建期 isConnected === false）+ 缓存二次重绘仍保留 <img>
    ps.chatEpoch += 1;
    openCalls = [];
    chatPartners = { 丝特拉: { url: 'https://cdn.example.com/stella.png' } };
    const banner1 = renderStoryBanner(makeActiveSa('丝特拉'));
    const avatar1 = findByClass(banner1, 'qh-story-hero-avatar');
    assert.equal(avatar1.isConnected, false, '构建期节点尚未挂入文档');
    assert.equal(findByClass(avatar1, 'qh-story-hero-avatar-img')?.getAttribute('src'), 'https://cdn.example.com/stella.png', '构建期同步预挂不得被 isConnected === false 吞掉');
    doc.body.append(banner1);
    await flushAsync();
    assert.equal(findByClass(avatar1, 'qh-story-hero-avatar-img')?.getAttribute('src'), 'https://cdn.example.com/stella.png', '异步返回后外部立绘包头像应保留');

    // 8s 缓存内二次重绘（构建期 isConnected === false）
    const openCountBeforeCached = openCalls.length;
    const banner2 = renderStoryBanner(makeActiveSa('丝特拉'));
    const avatar2 = findByClass(banner2, 'qh-story-hero-avatar');
    assert.equal(findByClass(avatar2, 'qh-story-hero-avatar-img')?.getAttribute('src'), 'https://cdn.example.com/stella.png', '命中缓存二次重绘也不得因 isConnected === false 退回首字徽印');
    assert.equal(openCalls.length, openCountBeforeCached, '命中 8s 缓存不应重复打开 IndexedDB');
    banner1.remove();

    // 4) IDB 自定义头像优先覆盖外部立绘包 + 并发去重（双节点同渲染只 open 一次）
    ps.chatEpoch += 1;
    openCalls = [];
    delayIdb = true;
    idbStore.set('status:命定之诗::partner::丝特拉', { source_type: 'upload', value: 'data:image/png;base64,CUSTOM' });
    const banner3a = renderStoryBanner(makeActiveSa('丝特拉'));
    const banner3b = renderStoryBanner(makeActiveSa('丝特拉'));
    doc.body.append(banner3a);
    doc.body.append(banner3b);
    await flushAsync();
    assert.equal(openCalls.length, 1, '并发同键查询应复用在途 Promise 只开一次 IDB');
    assert.equal(findByClass(banner3b, 'qh-story-hero-avatar-img')?.getAttribute('src'), 'data:image/png;base64,CUSTOM', 'IDB 自定义头像应覆盖外部立绘包');
    banner3a.remove();
    banner3b.remove();

    // 5) IDB removed 墓碑压制外部立绘包回退，并撤掉同步预挂的 <img> 与 has-img
    ps.chatEpoch += 1;
    idbStore.set('status:命定之诗::partner::丝特拉', { source_type: 'removed', value: '' });
    const banner4 = renderStoryBanner(makeActiveSa('丝特拉'));
    const avatar4 = findByClass(banner4, 'qh-story-hero-avatar');
    assert.ok(findByClass(avatar4, 'qh-story-hero-avatar-img'), '冷态首帧先预挂外部立绘包');
    doc.body.append(banner4);
    await flushAsync();
    assert.equal(findByClass(avatar4, 'qh-story-hero-avatar-img'), null, 'IDB removed 墓碑必须撤下预挂 <img>');
    assert.equal(avatar4.classList.contains('has-img'), false, 'IDB removed 墓碑必须同步移除 has-img');
    banner4.remove();

    // 6) 跨角色卡 / 跨聊天隔离：切换角色卡名或 chatEpoch 后，同名主角不命中旧缓存
    curCharName = '另一张角色卡';
    idbStore.set('status:另一张角色卡::partner::丝特拉', { source_type: 'upload', value: 'data:image/webp;base64,CARD_B' });
    const banner5 = renderStoryBanner(makeActiveSa('丝特拉'));
    doc.body.append(banner5);
    await flushAsync();
    assert.equal(findByClass(banner5, 'qh-story-hero-avatar-img')?.getAttribute('src'), 'data:image/webp;base64,CARD_B', '切换角色卡后 scopeKey 隔离应立即生效');
    banner5.remove();

    // 7) 节点在异步回包前已卸载时，迟到回调不得污染已卸载节点
    ps.chatEpoch += 1;
    chatPartners = {};
    idbStore.set('status:另一张角色卡::partner::迟到角色', { source_type: 'upload', value: 'data:image/png;base64,LATE' });
    const banner6 = renderStoryBanner(makeActiveSa('迟到角色'));
    doc.body.append(banner6);
    banner6.remove();
    await flushAsync();
    assert.equal(findByClass(banner6, 'qh-story-hero-avatar-img'), null, '已卸载节点的迟到异步回包不得挂载 <img>');
  } finally {
    delayIdb = false;
    ps.chatEpoch = prevEpoch;
    ui.storyExpanded = prevExpanded;
    globalThis.document = prevDoc;
    globalThis.indexedDB = prevIdb;
    globalThis.getVariables = prevGetVars;
    globalThis.getCurrentCharacterName = prevGetChar;
    globalThis.SillyTavern = prevSt;
  }
});

test('剧情篇章纯前端兜底：>=2字唯一简称前缀匹配在场与头像 + 结案自动补写结案消息数', async () => {
  const host = await import('../../src/host.js');
  const { parseStoryArcCompleted } = await import('../../src/storyArc.js');

  const mkActStat = (heroName, relMap) => ({
    世界: { 地点: '红叶镇', 时间: '复兴纪元488年-1月-5日' },
    关系列表: relMap,
    事件: {
      任务情报板: {
        剧情: {
          进行中: {
            id: 'arc_alias_match',
            标题: '西境旧剑客',
            等级: 'C',
            阶段: '起势',
            地点: '红叶镇',
            更新日: '复兴纪元488年-1月-5日',
            主角: { 姓名: heroName, 来源: '原创', 身份: '商队护卫' },
          },
        },
      },
    },
  });

  // 1) >=2 字简称在 /关系列表 唯一命中带间隔号/空格全名时点亮在场并提供 avatarKey
  const uniqueHit = readStoryArcState(mkActStat('薇诺娜', { '薇诺娜·诺兰': { 在场: true } }));
  assert.equal(uniqueHit.active.hero.present, true, '唯一命中 薇诺娜·诺兰 时应点亮在场标');
  assert.equal(uniqueHit.active.hero.avatarKey, '薇诺娜·诺兰', '未隐藏唯一命中应返回全名 avatarKey 供头像查找');

  for (const sep of ['•', '・', '‧', '･', '.', ' ']) {
    const sepHit = readStoryArcState(mkActStat('艾琳', { [`艾琳${sep}霜叶`]: { 在场: true } }));
    assert.equal(sepHit.active.hero.present, true, `分隔符 "${sep}" 应兼容唯一简称兜底`);
  }

  // 2) 单字简称、重名多命中、无分隔符粘连、_隐藏 角色均严格拦截防误伤
  const singleChar = readStoryArcState(mkActStat('薇', { '薇·诺兰': { 在场: true } }));
  assert.equal(singleChar.active.hero.present, false, '单字简称不得触发前缀兜底');
  assert.equal(singleChar.active.hero.avatarKey, '薇');

  const dupMatch = readStoryArcState(mkActStat('薇诺娜', {
    '薇诺娜·诺兰': { 在场: true },
    '薇诺娜·卡兰': { 在场: false },
  }));
  assert.equal(dupMatch.active.hero.present, false, '存在重名多条命中时严禁猜测');
  assert.equal(dupMatch.active.hero.avatarKey, '薇诺娜');

  const gluedName = readStoryArcState(mkActStat('薇诺', { '薇诺娜': { 在场: true } }));
  assert.equal(gluedName.active.hero.present, false, '无间隔号/空格的粘连前缀不得误匹配');

  const hiddenHit = readStoryArcState(mkActStat('薇诺娜', { '薇诺娜·诺兰': { 在场: true, _隐藏: true } }));
  assert.equal(hiddenHit.active.hero.present, false, '_隐藏 角色即使唯一命中也不得亮在场标');
  assert.equal(hiddenHit.active.hero.avatarKey, '薇诺娜', '_隐藏 角色不得通过 avatarKey 泄露完整键名');

  // 3) 外部立绘包 partners 同步支持精确优先 + >=2 字唯一前缀兜底，重名与单字拦截
  const prevGetVars = globalThis.getVariables;
  globalThis.getVariables = () => ({
    status: {
      externalAvatars: {
        partners: {
          '丝特拉·林': { url: 'https://cdn.example.com/stella-lin.png' },
          '伊芙·甲': { url: 'https://cdn.example.com/eve-a.png' },
          '伊芙·乙': { url: 'https://cdn.example.com/eve-b.png' },
          '露·西': { url: 'https://cdn.example.com/lu.png' },
        },
      },
    },
  });
  try {
    assert.equal(host.readChatPartnerAvatarUrl('丝特拉'), 'https://cdn.example.com/stella-lin.png');
    assert.equal(host.readChatPartnerAvatarUrl('伊芙'), '', '外部立绘包重名简称不得误匹配');
    assert.equal(host.readChatPartnerAvatarUrl('露'), '', '外部立绘包单字简称不得误匹配');
  } finally {
    globalThis.getVariables = prevGetVars;
  }

  // 4) 结案维护顺手补写 结案消息数（零额外写回；已有有效值不覆盖）
  const prevStat = mkActStat('薇诺娜', {});
  const settledStat = {
    世界: { 地点: '红叶镇', 时间: '复兴纪元488年-1月-9日' },
    事件: {
      任务情报板: {
        剧情: {
          已完结: [
            { id: 'arc_alias_match', 标题: '西境旧剑客', 主角名: '薇诺娜', 结局: '各自远行', 结案日: '复兴纪元488年-1月-9日' },
          ],
        },
      },
    },
  };
  const plan = computeStoryArcMaintenance(settledStat, { prevStat, chatCount: 42 });
  assert.equal(plan.storyChanged, true);
  assert.equal(plan.nextStory.已完结[0].结案消息数, 42, '正常结案维护应顺手为刚归档条目补写 结案消息数');
  assert.equal(parseStoryArcCompleted(plan.nextStory.已完结)[0].closedMsgCount, 42);

  const presetClosedStat = JSON.parse(JSON.stringify(settledStat));
  presetClosedStat.事件.任务情报板.剧情.已完结[0].结案消息数 = 18;
  const preservePlan = computeStoryArcMaintenance(presetClosedStat, { prevStat, chatCount: 42 });
  assert.equal(preservePlan.nextStory.已完结[0].结案消息数, 18, '已有有效 结案消息数 时不得覆盖');

  // 5) 世界书源头联动：立项姓名占位符兼顾对齐 /关系列表 与化名防剧透；_storyRelAbsentHint 同口径唯一简称兜底
  const origPendUpd = renderEjs(
    {
      世界: { 地点: '红叶镇', 时间: '复兴纪元488年-1月-5日' },
      事件: { 任务情报板: { 区域键: '红叶镇', 区域: '红叶镇', 更新日: '复兴纪元488年-1月-5日', 剧情: { 待开启: { 角色名: '', 题材倾向: '', 消息数: 2 } } } },
    },
    { source: updateSrc, chat: [{ is_user: true, mes: '逛逛' }] },
  );
  assert.match(origPendUpd, /无隐瞒时同 \/关系列表 键名，有隐瞒时写对外化名或称呼/, '原创待开启立项应提示无隐瞒对齐关系列表键名且保留化名防剧透');

  const mkWokenBrushStat = (heroName, relMap) => ({
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-1月-5日' },
    关系列表: relMap,
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        更新日: '复兴纪元488年-1月-5日',
        剧情: {
          前兆: {
            id: 'omen_alias_wb',
            形态: '擦肩',
            标题: '西境旧剑客',
            等级: 'C',
            来源: '原创',
            主角名: heroName,
            称呼: '短发女护卫',
            地点: '红叶镇',
            引子: '酒馆签下见证字据后各奔东西',
            消息数: 2,
            续接消息数: 4,
          },
        },
      },
    },
  });
  const wbAliasHit = renderEjs(
    mkWokenBrushStat('薇诺娜', { '薇诺娜·诺兰': { 在场: false, 着装: '旧皮甲与细剑', 背景故事: '常年护送西线商队的独行剑手' } }),
    { source: plotSrc, chat: [{ is_user: true, mes: '去打听她' }, { is_user: false, mes: '好' }, { is_user: true, mes: '继续' }] },
  );
  assert.match(wbAliasHit, /旧皮甲与细剑/, '世界书 _storyRelAbsentHint 应支持 >=2 字唯一简称兜底回喂离场着装');
  assert.match(wbAliasHit, /常年护送西线商队的独行剑手/, '世界书 _storyRelAbsentHint 应支持 >=2 字唯一简称兜底回喂离场背景');

  const wbAliasDup = renderEjs(
    mkWokenBrushStat('薇诺娜', {
      '薇诺娜·诺兰': { 在场: false, 着装: '旧皮甲与细剑', 背景故事: '西线商队护卫' },
      '薇诺娜·卡兰': { 在场: false, 着装: '灰色斗篷', 背景故事: '北境旅人' },
    }),
    { source: plotSrc, chat: [{ is_user: true, mes: '去打听她' }, { is_user: false, mes: '好' }, { is_user: true, mes: '继续' }] },
  );
  assert.doesNotMatch(wbAliasDup, /旧皮甲与细剑|灰色斗篷/, '世界书 _storyRelAbsentHint 遇重名多命中时严禁猜测串人');

  const wbAliasHidden = renderEjs(
    mkWokenBrushStat('薇诺娜', { '薇诺娜·诺兰': { 在场: false, _隐藏: true, 着装: '旧皮甲与细剑', 背景故事: '秘密身份' } }),
    { source: plotSrc, chat: [{ is_user: true, mes: '去打听她' }, { is_user: false, mes: '好' }, { is_user: true, mes: '继续' }] },
  );
  assert.doesNotMatch(wbAliasHidden, /旧皮甲与细剑|秘密身份/, '世界书 _storyRelAbsentHint 不得泄露 _隐藏 角色档案');
});

test('#023 原创主角性别偏好（方案 0 + B-ZeroSync）：锚点分层随机、二元年龄过滤、自由词清洗、双条目安全哨兵与前端契约', () => {
  // 1) shared/storyGender.js 归一化、边界截断、恶意符号剥离与 removeItem 零残留
  assert.equal(STORY_GENDER_KEY, 'quest_helper_story_gender_v1');
  assert.equal(STORY_GENDER_PRESETS.length, 4);
  for (const raw of ['', '   ', '随机', '不限', '任意', '默认', 'AUTO', 'random', 'default', null, undefined]) {
    assert.deepEqual(normalizeStoryGenderPref(raw), { mode: 'random', value: '' }, `随机别名 ${String(raw)} 应归为 random`);
  }
  for (const raw of ['女', '女性', 'FEMALE', ' 女 ']) {
    assert.deepEqual(normalizeStoryGenderPref(raw), { mode: 'female', value: '女性' }, `${raw} 应归为 female`);
  }
  for (const raw of ['男', '男性', 'male']) {
    assert.deepEqual(normalizeStoryGenderPref(raw), { mode: 'male', value: '男性' }, `${raw} 应归为 male`);
  }
  assert.deepEqual(
    normalizeStoryGenderPref('**`男娘`**<script>「测试」'),
    { mode: 'custom', value: '男娘script测试' },
    '自由词应剥离加粗/反引号/尖括号与书名引号，防止破坏世界书输出门禁',
  );
  assert.equal(STORY_GENDER_MAX_LEN, 100, '自由词上限应放宽至 100 字');
  const midPref = '重伤的漂亮的少女治疗者，无衣物，性格冷淡却心地善良，擅长水系治愈与古老草药术';
  const midNorm = normalizeStoryGenderPref(midPref);
  assert.equal(midNorm.mode, 'custom');
  assert.equal(midNorm.value, midPref, '100 字以内的较长偏好描述应完整保留');
  const longNorm = normalizeStoryGenderPref('一二三四五六七八九十'.repeat(12));
  assert.equal(longNorm.mode, 'custom');
  assert.equal(longNorm.value.length, STORY_GENDER_MAX_LEN, '超过 100 字的小作文应截断至 <=100 字');

  const backing = new Map();
  const readSt = (k) => (backing.has(k) ? backing.get(k) : '');
  const writeSt = (k, v) => {
    if (v === null || v === undefined) backing.delete(k);
    else backing.set(k, v);
  };
  assert.deepEqual(writeStoryGenderPref(writeSt, '女'), { mode: 'female', value: '女性' });
  assert.equal(backing.get(STORY_GENDER_KEY), '女性');
  assert.deepEqual(readStoryGenderPref(readSt), { mode: 'female', value: '女性' });
  assert.deepEqual(writeStoryGenderPref(writeSt, '男娘'), { mode: 'custom', value: '男娘' });
  assert.equal(backing.get(STORY_GENDER_KEY), '男娘');
  assert.deepEqual(writeStoryGenderPref(writeSt, '随机'), { mode: 'random', value: '' });
  assert.equal(backing.has(STORY_GENDER_KEY), false, '恢复随机时应写入 null 触发 removeItem 零残留');

  // 2) 找到必定命中 35% 旅途擦肩的城镇夹具
  const mkTownStat = (town, extraStory = {}) => ({
    世界: { 地点: town, 时间: '复兴纪元488年-5月-2日-12:00' },
    事件: {
      任务情报板: {
        区域键: town,
        区域: town,
        更新日: '复兴纪元488年-5月-2日',
        列表: [
          { id: 'q1', 类别: '支线任务', 等级: 'C', 标题: '南门修路', 方式: '委托', 地点: town, 摘要: '修路', 预期收益: ['100铜'] },
          { id: 'q2', 类别: '支线任务', 等级: 'C', 标题: '集市巡逻', 方式: '委托', 地点: town, 摘要: '巡逻', 预期收益: ['100铜'] },
          { id: 'q3', 类别: '支线任务', 等级: 'C', 标题: '仓库盘点', 方式: '委托', 地点: town, 摘要: '盘点', 预期收益: ['100铜'] },
        ],
        ...(Object.keys(extraStory).length ? { 剧情: extraStory } : {}),
      },
    },
  });
  let hitTown = '';
  for (let i = 1; i <= 40; i += 1) {
    const cand = `偶遇测镇${i}`;
    const p = renderEjs(mkTownStat(cand), { source: plotSrc, chat: [{ is_user: true, mes: '进酒馆喝杯麦酒' }], chatId: 'save_023' });
    if (/旅途擦肩（原创过客）:/.test(p)) {
      hitTown = cand;
      break;
    }
  }
  assert.ok(hitTown, '应找到命中 35% 旅途擦肩的测试城镇');
  const brushStat = mkTownStat(hitTown);

  // 3) localStorage 二元男女偏好：严锁性别 + 保留多档年龄段轮换（旅途擦肩 & 启幕台无倾向/有倾向）
  const femaleLabels = new Set();
  for (let sw = 0; sw < 10; sw += 1) {
    const swipeChat = sw === 0
      ? [{ is_user: true, is_system: false, mes: '进酒馆坐会儿' }]
      : [{ is_user: true, is_system: false, mes: '进酒馆坐会儿' }, { is_user: false, is_system: false, mes: `p${sw}`, swipes: new Array(sw).fill('p') }];
    const p = renderEjs(brushStat, {
      source: plotSrc,
      chat: swipeChat,
      chatId: 'save_023',
      localStorage: { [STORY_GENDER_KEY]: '女性' },
    });
    const m = p.match(/1 位原创过客（([^）]+)，种族与出身贴合当地风土）擦肩；/);
    assert.ok(m, `女性偏好第 ${sw} 滑应命中硬锚点：${p}`);
    assert.match(m[1], /^(半大少女|青年女性|成年女性|中年女性)$/, `女性偏好不得抽出男性：${m[1]}`);
    femaleLabels.add(m[1]);
  }
  assert.ok(femaleLabels.size >= 3, `女性偏好应保留多档年龄轮换（实际 ${femaleLabels.size}）`);

  const malePendStat = mkTownStat(hitTown, { 待开启: { 角色名: '', 题材倾向: '', 消息数: 2 } });
  const malePlot = renderEjs(malePendStat, {
    source: plotSrc,
    chat: [{ is_user: true, mes: '逛逛' }],
    chatId: 'save_023',
    localStorage: { [STORY_GENDER_KEY]: '男' },
  });
  assert.match(malePlot, /1 位原创主角（(半大少年|青年男性|成年男性|中年男性)，种族与出身贴合当地风土）自然启幕/, '男性偏好应作用于启幕台原创主角');

  // 4) 自由词偏好：不拼随机年龄段 + 恶意 ** 字符清洗后仍过 assertCleanOutput + 指定世界书角色不受影响
  const customLs = { [STORY_GENDER_KEY]: '**`男娘`**「测试」' };
  const customBrushPlot = renderEjs(brushStat, {
    source: plotSrc,
    chat: [{ is_user: true, mes: '进酒馆坐会儿' }],
    chatId: 'save_023',
    localStorage: customLs,
  });
  assert.match(customBrushPlot, /1 位原创过客（性别与气质按「男娘测试」塑造，种族与出身贴合当地风土）擦肩；/, '自由词旅途擦肩应直出清洗后自由词且不强拼年龄');
  assert.doesNotMatch(customBrushPlot, /半大少年|半大少女|青年男性|青年女性|成年男性|成年女性|中年男性|中年女性|年龄、种族/, '自由词态不得出现固定年龄段或「年龄、种族」');

  const customThemedAll = renderEjs(
    mkTownStat(hitTown, { 待开启: { 角色名: '', 题材倾向: '雨夜寻遗物', 消息数: 2 } }),
    { source: ejsSource, chat: [{ is_user: true, mes: '逛逛' }], chatId: 'save_023', localStorage: customLs },
  );
  assert.match(customThemedAll, /指定倾向未另行指定时，性别与气质按「男娘测试」塑造；/, '手填倾向 + 自由词应仅在倾向未另行指定时兜底');
  assertCleanOutput(customThemedAll, '自由词含恶意 ** 符号经清洗后整编输出');

  const canonRolePlot = renderEjs(
    mkTownStat(hitTown, { 待开启: { 角色名: '艾莉娅', 题材倾向: '', 消息数: 2 } }),
    { source: plotSrc, chat: [{ is_user: true, mes: '打听艾莉娅' }], chatId: 'save_023', localStorage: { [STORY_GENDER_KEY]: '男娘' } },
  );
  assert.doesNotMatch(canonRolePlot, /男娘|性别与气质按/, '指定世界书角色时严禁注入原创性别偏好');

  // 5) update 侧单侧安全哨兵（!_emitPlot 不崩溃、不泄露原创原型/轮廓、同轮擦肩命中与新 ID 与 plot 100% 一致）
  const updOut = renderEjs(brushStat, {
    source: updateSrc,
    chat: [{ is_user: true, mes: '进酒馆坐会儿' }],
    chatId: 'save_023',
    qaDeterministicGen: false,
    localStorage: { [STORY_GENDER_KEY]: '男娘' },
  });
  assertCleanOutput(updOut, 'update 侧旅途擦肩单侧哨兵输出');
  assert.match(updOut, /写入轻量擦肩前兆/, 'update 侧在 qaDeterministicGen: false 下仍应与 plot 同步命中 35% 偶遇');
  assert.doesNotMatch(updOut, /可参考方向|男娘|性别与气质按|半大少年|半大少女|青年男性|青年女性/, 'update 侧严禁消费或渲染原创轮廓与性别偏好');

  // 6) qaDeterministicGen: false 锚点分层随机：0->1 第一滑必翻性别、连滑 10 次遍览全部原型、删楼重发换签、锚点缺失按 swipes[0] 降级步进
  delete globalThis.__PW_QA_STORY_ROLL_ANCHOR__;
  const extractGenderAndDir = (txt) => {
    const m = txt.match(/1 位原创过客（(半大少年|半大少女|青年男性|青年女性|成年男性|成年女性|中年男性|中年女性)，种族与出身贴合当地风土）擦肩；可参考方向：([^；]+)；/);
    assert.ok(m, `应匹配旅途擦肩硬锚点：${txt}`);
    const isFemale = /少女|女性/.test(m[1]);
    return { label: m[1], gender: isFemale ? 'female' : 'male', dir: m[2] };
  };
  const roll0 = extractGenderAndDir(renderEjs(brushStat, {
    source: plotSrc,
    chat: [{ is_user: true, is_system: false, mes: '进酒馆坐会儿' }],
    chatId: 'save_023',
    qaDeterministicGen: false,
  }));
  const roll1 = extractGenderAndDir(renderEjs(brushStat, {
    source: plotSrc,
    chat: [
      { is_user: true, is_system: false, mes: '进酒馆坐会儿' },
      { is_user: false, is_system: false, mes: '首轮回复正文内容示例', swipes: ['首轮回复正文内容示例'] },
    ],
    chatId: 'save_023',
    generateType: 'swipe',
    qaDeterministicGen: false,
  }));
  assert.notEqual(roll1.gender, roll0.gender, `同楼 0->1 第一滑必须翻转性别（0滑:${roll0.label} -> 1滑:${roll1.label}）`);
  assert.notEqual(roll1.dir, roll0.dir, '同楼 0->1 第一滑必须切换不同原型');

  const dynSwipeDirs = new Set([roll0.dir, roll1.dir]);
  for (let sw = 2; sw < 10; sw += 1) {
    const r = extractGenderAndDir(renderEjs(brushStat, {
      source: plotSrc,
      chat: [
        { is_user: true, is_system: false, mes: '进酒馆坐会儿' },
        { is_user: false, is_system: false, mes: `页${sw}`, swipes: ['首轮回复正文内容示例', ...new Array(sw - 1).fill('页')] },
      ],
      chatId: 'save_023',
      generateType: 'swipe',
      qaDeterministicGen: false,
    }));
    dynSwipeDirs.add(r.dir);
  }
  assert.equal(dynSwipeDirs.size, 10, '锚点分层随机连续 10 次右滑（0..9）应轮遍全部 10 个原型不重复');

  // 删楼重发（offset=0 重复掷签）在多次尝试内应产生不同结果（不再 100% 锁死同一张签）
  const rerollSignatures = new Set();
  for (let k = 0; k < 20; k += 1) {
    const r = extractGenderAndDir(renderEjs(brushStat, {
      source: plotSrc,
      chat: [{ is_user: true, is_system: false, mes: '进酒馆坐会儿' }],
      chatId: 'save_023',
      qaDeterministicGen: false,
    }));
    rerollSignatures.add(`${r.label}|${r.dir}`);
  }
  assert.ok(rerollSignatures.size >= 3, `删楼重发真随机应能换签（20 次采样去重数=${rerollSignatures.size}）`);

  // 模拟页面刷新丢失 globalThis.__PW_QA_STORY_ROLL_ANCHOR__ 后，仍按 swipes[0] 基底稳定步进翻转性别
  delete globalThis.__PW_QA_STORY_ROLL_ANCHOR__;
  const fb1 = extractGenderAndDir(renderEjs(brushStat, {
    source: plotSrc,
    chat: [
      { is_user: true, is_system: false, mes: '进酒馆坐会儿' },
      { is_user: false, is_system: false, mes: '刷新后首条回复文本', swipes: ['刷新后首条回复文本'] },
    ],
    chatId: 'save_023',
    generateType: 'swipe',
    qaDeterministicGen: false,
  }));
  const fb2 = extractGenderAndDir(renderEjs(brushStat, {
    source: plotSrc,
    chat: [
      { is_user: true, is_system: false, mes: '进酒馆坐会儿' },
      { is_user: false, is_system: false, mes: '第二页', swipes: ['刷新后首条回复文本', '第二页'] },
    ],
    chatId: 'save_023',
    generateType: 'swipe',
    qaDeterministicGen: false,
  }));
  assert.notEqual(fb2.gender, fb1.gender, '内存锚点缺失时降级按 swipes[0] 基底连续右滑仍应翻转性别');

  // 7) 前端源码契约校验：设置页胶囊/输入框/IME/保存、启幕台只读小标跳转、host.js removeItem 清理
  const panelSrc = readPanelSources();
  assert.match(panelSrc, /原创剧情主角性别/, '设置页应包含原创剧情主角性别配置块');
  assert.match(panelSrc, /qh-setting-story-gender-input/, '设置页应包含自由性别输入框');
  assert.match(panelSrc, /storyGenderComposing/, 'tabDispatch 与设置页应为性别输入框接入 IME 防误触');
  assert.match(panelSrc, /当前原创性别偏好：/, '启幕台应在非默认态展示只读性别偏好小标');
  assert.match(panelSrc, /可选题材、基调或人设倾向/, '启幕台题材倾向占位词应提示可直接写人设');
  const hostSrc = fs.readFileSync(path.join(__dirname, 'src', 'host.js'), 'utf8');
  assert.match(hostSrc, /win\.localStorage\.removeItem\(key\)/, 'host.writeStorage 应对 null/undefined 执行 removeItem 清理');
});

test('#025 Phase 1（模块 B）：独行者阶梯长 CD 续季、同阶段续篇、3 季收官、启幕台旧角承接、终局背景故事与交叉防雷', async () => {
  const { sameEraGapDays, formatElapsedSpan } = await import('../../shared/calendar.js');
  const { parseOptionalStorySource, getStorySeasonCooldown, pickPriorStoryArcs } = await import('../../shared/storySeason.js');
  const { resolveStoryRoleScanTarget } = await import('../../src/storyRoleScan.js');
  const { renderStoryBanner } = await import('../../src/ui/storyBanner.js');
  const { ui } = await import('../../src/ui/panelStore.js');

  // 1) 共享纯函数边界：同纪元跨度、半年刻度、老档空来源、阶梯 CD、前序记忆封顶 3 条
  assert.equal(sameEraGapDays('复兴纪元488年-6月-12日', '复兴纪元489年-6月-12日'), 365);
  assert.equal(sameEraGapDays('旧纪元488年-6月-12日', '复兴纪元489年-6月-12日'), null, '跨纪元不得算同纪元跨度');
  assert.equal(sameEraGapDays('复兴纪元489年-6月-12日', '复兴纪元488年-6月-12日'), null, '时间倒挂应返回 null');
  assert.equal(formatElapsedSpan(0), '');
  assert.equal(formatElapsedSpan(45), '约45天');
  assert.equal(formatElapsedSpan(360), '约11个月', '未满 1 年不得四舍五入为 12 个月');
  assert.equal(formatElapsedSpan(365), '约1年');
  assert.equal(formatElapsedSpan(548), '约1年半');
  assert.equal(formatElapsedSpan(730), '约2年');

  assert.equal(parseOptionalStorySource(''), '', '老档缺来源应保留空串不误判原创');
  assert.equal(parseOptionalStorySource('世界书'), '世界书');
  assert.equal(parseOptionalStorySource('原创'), '原创');

  assert.deepEqual(getStorySeasonCooldown(1, { maxSeasons: 3, reunionCooldownDays: [365, 730], reunionCooldownMessages: [60, 100] }), {
    nextSeason: 2, reqDays: 365, reqMsgs: 60, retired: false,
  });
  assert.deepEqual(getStorySeasonCooldown(2, { maxSeasons: 3, reunionCooldownDays: [365, 730], reunionCooldownMessages: [60, 100] }), {
    nextSeason: 3, reqDays: 730, reqMsgs: 100, retired: false,
  });
  assert.equal(getStorySeasonCooldown(3, { maxSeasons: 3 }).retired, true);

  assert.deepEqual(pickPriorStoryArcs(['a', 'b', 'c']), ['a', 'b', 'c'], '3 条以内应全取');
  assert.deepEqual(pickPriorStoryArcs(['a', 'b', 'c', 'd', 'e']), ['a', 'd', 'e'], '超 3 条固定取最早 1 条 + 最近 2 条');

  // 2) 未满跨度同阶段续篇 vs 满跨度正式升季 vs 3 季彻底收官 + 在场旧角并肩文案 + 4 条记录裁剪
  const makeMultiCompletedStat = (curDate, { heroPresent = false, s3Done = false } = {}) => ({
    世界: { 地点: '银湾城', 时间: `${curDate}-10:00` },
    关系列表: {
      '罗兰·维斯特': { 好感度: 55, 在场: heroPresent, 命定契约: false, 着装: '灰蓝海员大衣', 背景故事: '原维斯特家次子。' },
      '神秘隐者': { 好感度: 10, 在场: false, _隐藏: true, 背景故事: '不应出现在启幕台芯片中。' },
    },
    事件: {
      任务情报板: {
        区域键: '银湾城',
        区域: '银湾城',
        更新日: curDate,
        余波: { 银湾城: ['[绿]【港口安稳】货船往来如常。'] },
        列表: [
          { id: 'q1', 类别: '本地主线', 等级: 'C', 标题: '码头修缮', 方式: '委托', 预期收益: ['a', 'b', 'c'] },
          { id: 'q2', 类别: '支线任务', 等级: 'D', 标题: '送盐', 方式: '委托', 预期收益: ['a', 'b'] },
          { id: 'q3', 类别: '支线任务', 等级: 'D', 标题: '巡仓', 方式: '委托', 预期收益: ['a', 'b'] },
        ],
        剧情: {
          已完结: [
            { id: 'arc_0001', 标题: '断徽初行', 主角名: '罗兰', 来源: '原创', 季数: 1, 地点: '灰港城', 结局: '初遇立誓追查沉船', 结案日: '复兴纪元488年-1月-1日', 结案消息数: 10 },
            { id: 'arc_0002', 标题: '港务暗流', 主角名: '罗兰·维斯特', 来源: '原创', 季数: 1, 地点: '盐霜镇', 结局: '查出中转仓漏洞', 结案日: '复兴纪元488年-2月-1日', 结案消息数: 20 },
            { id: 'arc_0003', 标题: '北堤风声', 主角名: '罗兰·维斯特', 来源: '原创', 季数: 1, 地点: '盐霜镇', 结局: '平息码头斗殴', 结案日: '复兴纪元488年-3月-1日', 结案消息数: 30 },
            { id: 'arc_0004', 标题: '盐仓旧账', 主角名: '罗兰·维斯特', 来源: '原创', 季数: s3Done ? 3 : 1, 地点: '盐霜镇', 结局: '接任港务协理', 结案日: '复兴纪元488年-4月-1日', 结案消息数: 40 },
          ],
        },
      },
    },
  });

  // 2a) 未满 365 天（仅过 60 天）手动开启：同阶段续篇，不升季
  const shortGapStat = makeMultiCompletedStat('复兴纪元488年-6月-1日', { heroPresent: true });
  const shortReq = startStoryArcRequest(shortGapStat, { roleName: '罗兰', chatCount: 60 });
  assert.ok(!shortReq.error, `未满跨度应允许开启同阶段续篇：${shortReq.error}`);
  assert.equal(shortReq.stat.事件.任务情报板.剧情.待开启.季数, undefined, '第 1 季同阶段续篇不得升季写入季数 2');
  assert.equal(shortReq.stat.事件.任务情报板.剧情.待开启.来源, '原创');
  assert.equal(shortReq.needsKeywordTrigger, false, '原创老角不触发世界书关键词提示');
  const shortPlot = renderEjs(shortReq.stat, { source: plotSrc });
  assert.match(shortPlot, /剧情篇章启幕（同阶段续篇｜罗兰｜原创）/, '未满跨度启幕 plot 应标注同阶段续篇');
  assert.match(shortPlot, /该角色当前在场，顺势并肩开启新篇章/, '在场旧角手动续开应切换并肩文案');
  assert.match(shortPlot, /断徽初行/, '超 3 条往期应保留最早 1 条');
  assert.doesNotMatch(shortPlot, /港务暗流/, '超 3 条往期应裁剪中间旧记录');
  assert.match(shortPlot, /北堤风声.*盐仓旧账/, '超 3 条往期应保留最近 2 条');
  assert.match(shortPlot, /距上次结案时间不长/, '同阶段续篇应注入同阶段指引而非跨年升季定位');
  assert.doesNotMatch(shortPlot, /最终收官季|独自前行后的新处境/, '同阶段续篇不得误喂 S2/S3 跨年成长定位');
  assert.equal(resolveStoryRoleScanTarget(shortReq.stat, { chatCount: 60 }), null, '明确原创老角待开启不得触发世界书隐形扫描');

  // 2b) 满 365 天手动开启：正式升入第 2 季
  const longGapStat = makeMultiCompletedStat('复兴纪元489年-5月-1日', { heroPresent: false });
  const promoteReq = startStoryArcRequest(longGapStat, { roleName: '罗兰', chatCount: 120 });
  assert.ok(!promoteReq.error);
  assert.equal(promoteReq.stat.事件.任务情报板.剧情.待开启.季数, 2, '跨满 365 天手动开启应升入第 2 季');
  assert.match(promoteReq.draftText, /分道独行的罗兰/, '离场原创老角应提供重逢引子');
  const promotePlot = renderEjs(promoteReq.stat, { source: plotSrc });
  assert.match(promotePlot, /剧情篇章启幕（第2季｜罗兰｜原创）/, '满跨度启幕应标第2季');
  assert.match(promotePlot, /独自前行后的新处境/, '满跨度升季应注入 S2 成长定位');
  const promoteUpd = renderEjs(promoteReq.stat, { source: updateSrc });
  assert.match(promoteUpd, /"季数":2/, 'update 侧待开启立项 Patch 须由 JS 写死季数 2');

  // 2c) 第 3 季彻底收官：前端与世界书双向拦截
  const retiredStat = makeMultiCompletedStat('复兴纪元492年-5月-1日', { s3Done: true });
  const retiredReq = startStoryArcRequest(retiredStat, { roleName: '罗兰', chatCount: 300 });
  assert.match(retiredReq.error || '', /已彻底收官/, '第 3 季完成后启幕台应拦截新开');
  const forcedRetiredPend = JSON.parse(JSON.stringify(retiredStat));
  forcedRetiredPend.事件.任务情报板.剧情.待开启 = { 角色名: '罗兰', 季数: 3, 消息数: 300 };
  const retiredPlot = renderEjs(forcedRetiredPend, { source: plotSrc });
  assert.doesNotMatch(retiredPlot, /剧情篇章启幕/, '世界书侧亦须拦截已满 3 季角色的待开启');

  // 3) 自动重逢 town_reunion：世界书角色写来源、老档无来源省略来源、结案100/已退场排除、老档缺地点放行、50楼防复撞
  const makeReunionStat = ({ source = '世界书', location = '盐霜镇', closedMsgCount = 10, bondNode = {}, relOverride = {} } = {}) => ({
    世界: { 地点: '银湾城', 时间: '复兴纪元490年-6月-15日-10:00' },
    关系列表: {
      赛琳: { 好感度: 60, 在场: false, 命定契约: false, 着装: '银灰披风', 背景故事: '曾任边境斥候。', ...relOverride },
    },
    事件: {
      任务情报板: {
        区域键: '银湾城',
        区域: '银湾城',
        更新日: '复兴纪元490年-6月-15日',
        余波: { 银湾城: ['[绿]【港口安稳】一切平稳。'] },
        列表: [
          { id: 'q1', 类别: '本地主线', 等级: 'C', 标题: '修船', 方式: '委托', 预期收益: ['a', 'b', 'c'] },
          { id: 'q2', 类别: '支线任务', 等级: 'D', 标题: '送盐', 方式: '委托', 预期收益: ['a', 'b'] },
          { id: 'q3', 类别: '支线任务', 等级: 'D', 标题: '巡仓', 方式: '委托', 预期收益: ['a', 'b'] },
        ],
        ...(Object.keys(bondNode).length ? { 羁绊: bondNode } : {}),
        剧情: {
          已完结: [
            {
              id: 'arc_old1',
              标题: '霜港旧约',
              主角名: '赛琳',
              ...(source ? { 来源: source } : {}),
              季数: 1,
              ...(location ? { 地点: location } : {}),
              结局: '独身北上追寻旧队线索',
              结案日: '复兴纪元488年-6月-1日',
              ...(closedMsgCount !== null ? { 结案消息数: closedMsgCount } : {}),
            },
          ],
        },
      },
    },
  });
  const longChat = Array.from({ length: 80 }, (_, idx) => ({
    is_user: idx % 2 === 0,
    is_system: false,
    mes: idx === 79 ? '在港口街边散步买面包' : `日常对话${idx}`,
  }));
  // 找一个确定性命中 town_reunion 的 chatId（首访 35% × 重逢 35%）
  let hitChatId = '';
  const wbReunionStat = makeReunionStat({ source: '世界书' });
  for (let i = 0; i < 80; i += 1) {
    const cid = `reunion_seed_${i}`;
    const out = renderEjs(wbReunionStat, { source: plotSrc, chat: longChat, chatId: cid });
    if (out.includes('老熟人重逢｜第2季｜赛琳')) {
      hitChatId = cid;
      break;
    }
  }
  assert.ok(hitChatId, '应存在确定性命中 town_reunion 的种子');
  const wbReunionUpd = renderEjs(wbReunionStat, { source: updateSrc, chat: longChat, chatId: hitChatId });
  assert.match(wbReunionUpd, /"主角名":"赛琳"/, 'town_reunion omenObj 须显式写死主角名');
  assert.match(wbReunionUpd, /"称呼":"赛琳"/, 'town_reunion omenObj 须显式写死称呼');
  assert.match(wbReunionUpd, /"季数":2/, 'town_reunion omenObj 须写死季数 2');
  assert.match(wbReunionUpd, /"来源":"世界书"/, '世界书角色自动重逢必须写入 来源:世界书（不得硬编码原创）');

  // 老档无来源 + 无地点 + 无结案消息数：分叉 4 选 A 放行且省略 来源
  const legacyReunionStat = makeReunionStat({ source: '', location: '', closedMsgCount: null });
  const legacyPlot = renderEjs(legacyReunionStat, { source: plotSrc, chat: longChat, chatId: hitChatId });
  assert.match(legacyPlot, /老熟人重逢｜第2季｜赛琳/, '老档缺来源与地点满足冷却后应正常触发 plot 重逢');
  const legacyUpd = renderEjs(legacyReunionStat, { source: updateSrc, chat: longChat, chatId: hitChatId });
  assert.match(legacyUpd, /"主角名":"赛琳"/, '老档重逢 update 须写入主角名');
  assert.match(legacyUpd, /"季数":2/, '老档重逢 update 须写入季数 2');
  assert.doesNotMatch(legacyUpd, /"来源":/, '老档缺来源自动重逢应省略 来源 键而非误写原创或世界书');

  // 结案 100（分叉 2 选 A）与 已退场 均排除出自动重逢
  const done100Plot = renderEjs(makeReunionStat({ bondNode: { 结案100: ['赛琳'] } }), { source: plotSrc, chat: longChat, chatId: hitChatId });
  assert.doesNotMatch(done100Plot, /老熟人重逢/, '结案100 角色应排除出自动重逢池');
  const departedPlot = renderEjs(makeReunionStat({ bondNode: { 已退场: ['赛琳'] } }), { source: plotSrc, chat: longChat, chatId: hitChatId });
  assert.doesNotMatch(departedPlot, /老熟人重逢/, '已退场角色严禁触发自动重逢');

  // 近 50 楼历史含同主角重逢擦肩时阻止复撞，即使已完结非空且有已偶遇区也不提前 return 漏扫
  const histReunionChat = longChat.slice();
  histReunionChat[70] = {
    is_user: false,
    is_system: false,
    mes: '旧楼',
    stat: { 事件: { 任务情报板: { 剧情: { 前兆: { 形态: '擦肩', 季数: 2, 主角名: '赛琳', 地点: '风车镇' } } } } },
  };
  const blockedByHistPlot = renderEjs(wbReunionStat, { source: plotSrc, chat: histReunionChat, chatId: hitChatId });
  assert.doesNotMatch(blockedByHistPlot, /老熟人重逢/, '近 50 楼已出现同主角续季擦肩时应阻止短期复撞');

  // 4) Swipe 仅传 chat 不传 lastIsAssistant：board.js 与 storyRoleScan.js 刻度对齐保活重逢隐形扫描
  const swipeOmenStat = {
    世界: { 地点: '银湾城', 时间: '复兴纪元490年-6月-15日-10:00' },
    事件: {
      任务情报板: {
        剧情: {
          前兆: {
            id: 'arc_r2', 标题: '银湾旧信', 等级: 'B', 形态: '擦肩', 季数: 2,
            主角名: '赛琳', 称呼: '赛琳', 地点: '银湾城', 引子: '偶遇旧友。', 消息数: 10, 锁定: false,
          },
        },
      },
    },
  };
  // 13 条非系统消息且尾楼为 AI（0=开场白AI, 1=玩家, ..., 11=玩家, 12=AI 首版回复）：curTurnBase = 13 - 1 = 12 <= 10 + 2 -> justMet 为 true！
  const swipeChat13 = Array.from({ length: 13 }, (_, idx) => ({
    is_user: idx % 2 === 1,
    is_system: false,
    mes: idx === 12 ? '首版回复' : `消息${idx}`,
  }));
  const scanTarget = resolveStoryRoleScanTarget(swipeOmenStat, { chat: swipeChat13 });
  assert.deepEqual(scanTarget, { roleName: '赛琳', mode: 'omen' }, '仅传 chat 且尾楼 AI 右滑时，老档空来源第 2 季重逢前兆应保活 justMet 隐形扫描');
  const boardReadSwipe = readState(swipeOmenStat, { chat: swipeChat13 });
  assert.equal(boardReadSwipe.questBoard.storyArc.omen.justMet, true, 'board.js readState 仅传 chat 时也应准确推导 lastIsAssistant 对齐 justMet');

  // 5) computeStoryArcMaintenance：第 4.5 步重逢漏季数补回 + 刚立项拍待开启优先于前兆防倒退 + 不误顶同阶段续篇 + 结案 4 字段回填
  const weakOmenStat = makeMultiCompletedStat('复兴纪元489年-6月-1日');
  weakOmenStat.事件.任务情报板.剧情.前兆 = {
    id: 'arc_w1', 标题: '银湾重逢', 形态: '擦肩', 主角名: '罗兰', 称呼: '罗兰', 地点: '银湾城', 引子: '偶遇。', 消息数: 90,
  };
  const mWeakOmen = computeStoryArcMaintenance(weakOmenStat, { chatCount: 92 });
  assert.equal(mWeakOmen.nextStory.前兆.季数, 2, '第 4.5 步应为满跨度重逢却漏写季数的擦肩前兆自动补回季数 2');

  const prevBothStat = makeMultiCompletedStat('复兴纪元489年-6月-1日');
  prevBothStat.事件.任务情报板.剧情.前兆 = { id: 'arc_o1', 标题: '旧擦肩', 形态: '擦肩', 季数: 1, 主角名: '罗兰', 地点: '盐霜镇', 引子: '旧。', 消息数: 50 };
  prevBothStat.事件.任务情报板.剧情.待开启 = { 角色名: '罗兰', 季数: 2, 来源: '原创', 消息数: 90 };
  const newlyActiveWeakStat = makeMultiCompletedStat('复兴纪元489年-6月-1日');
  newlyActiveWeakStat.事件.任务情报板.剧情.进行中 = {
    id: 'arc_new2', 标题: '港湾新约', 等级: 'B', 阶段: '起势', 地点: '银湾城', 更新日: '复兴纪元489年-6月-1日',
    主角: { 姓名: '罗兰·维斯特', 来源: '原创' }, 现状: '风波再起', 纪要: [], 分道: false, 待收束: false,
  };
  const mPromoteFix = computeStoryArcMaintenance(newlyActiveWeakStat, { prevStat: prevBothStat, chatCount: 92 });
  assert.equal(mPromoteFix.nextStory.进行中.季数, 2, '刚立项拍应优先读 prevNode.待开启 补回丢失的季数 2');

  // 同阶段续篇（prev 待开启无季数、maxCompleted=1）不得被误顶为 2
  const prevSameSeason = makeMultiCompletedStat('复兴纪元488年-6月-1日');
  prevSameSeason.事件.任务情报板.剧情.待开启 = { 角色名: '罗兰', 来源: '原创', 消息数: 50 };
  const newlySameSeason = makeMultiCompletedStat('复兴纪元488年-6月-1日');
  newlySameSeason.事件.任务情报板.剧情.进行中 = {
    id: 'arc_same1', 标题: '同季续篇', 等级: 'B', 阶段: '起势', 地点: '银湾城', 更新日: '复兴纪元488年-6月-1日',
    主角: { 姓名: '罗兰·维斯特', 来源: '原创' }, 现状: '风波', 纪要: [], 分道: false, 待收束: false,
  };
  const mSameFix = computeStoryArcMaintenance(newlySameSeason, { prevStat: prevSameSeason, chatCount: 52 });
  assert.equal(mSameFix.nextStory.进行中.季数, undefined, '第 1 季同阶段续篇不得被误顶为第 2 季');

  // 结案自动回填 季数/来源/地点/结案消息数
  const prevActiveS2 = makeMultiCompletedStat('复兴纪元489年-6月-10日');
  prevActiveS2.事件.任务情报板.剧情.进行中 = {
    id: 'arc_s2', 标题: '海雾终章', 等级: 'A', 阶段: '终局', 季数: 2, 地点: '银湾城', 更新日: '复兴纪元489年-6月-10日',
    主角: { 姓名: '罗兰·维斯特', 来源: '原创' }, 现状: '决断', 纪要: [], 分道: false, 待收束: false,
  };
  const justClosedS2 = makeMultiCompletedStat('复兴纪元489年-6月-12日');
  justClosedS2.事件.任务情报板.剧情.已完结.push({ id: 'arc_s2', 标题: '海雾终章', 主角名: '罗兰·维斯特', 结局: '远航自立', 结案日: '复兴纪元489年-6月-12日' });
  const mClosed = computeStoryArcMaintenance(justClosedS2, { prevStat: prevActiveS2, chatCount: 140 });
  const lastDone = mClosed.nextStory.已完结[mClosed.nextStory.已完结.length - 1];
  assert.equal(lastDone.季数, 2);
  assert.equal(lastDone.来源, '原创');
  assert.equal(lastDone.地点, '银湾城');
  assert.equal(lastDone.结案消息数, 140);

  // 6) 终局与自然收束补写 /关系列表/<主角>/背景故事 1 句（不动 L8/L26；_隐藏/已退场/起势/变局零注入）
  const climaxStat = makeMultiCompletedStat('复兴纪元489年-6月-10日');
  climaxStat.事件.任务情报板.剧情.进行中 = {
    id: 'arc_c1', 标题: '银湾终章', 等级: 'A', 阶段: '终局', 季数: 2, 地点: '银湾城', 更新日: '复兴纪元489年-6月-10日',
    主角: { 姓名: '罗兰', 来源: '原创' }, 现状: '决战前夜', 纪要: [], 分道: false, 待收束: false,
  };
  const climaxUpd = renderEjs(climaxStat, { source: updateSrc });
  assert.match(climaxUpd, /本条目仅授权维护 `\/事件\/任务情报板` 与联动的 `\/任务列表`，不修改原卡无关或未授权变量/, 'L8 公共头不得被修改');
  assert.match(climaxUpd, /剧情篇章更新: 仅维护 `\/事件\/任务情报板\/剧情`（终局结案或收束当轮可按下方指引追加 `\/关系列表` 原版既有 `背景故事`/, 'L101 应局部放行背景故事');
  assert.match(climaxUpd, /\/关系列表\/罗兰·维斯特\/背景故事/, '终局应通过简称映射规范键并输出背景故事追加指引');

  const midStageStat = JSON.parse(JSON.stringify(climaxStat));
  midStageStat.事件.任务情报板.剧情.进行中.阶段 = '变局';
  const midStageUpd = renderEjs(midStageStat, { source: updateSrc });
  assert.doesNotMatch(midStageUpd, /\/关系列表\/.*\/背景故事/, '起势/变局轮严禁注入背景故事写入指引');

  const depClimaxStat = JSON.parse(JSON.stringify(climaxStat));
  depClimaxStat.事件.任务情报板.羁绊 = { 已退场: ['罗兰·维斯特'] };
  const depClimaxUpd = renderEjs(depClimaxStat, { source: updateSrc });
  assert.doesNotMatch(depClimaxUpd, /\/关系列表\/.*\/背景故事/, '已退场角色严禁注入背景故事写入指引');

  // 7) 交叉防雷：startBondQuestRequest 全/简称互斥 + departCharacterBond 清理待开启/前兆续接 + 双端日记防串轨 + 状态 3 往期入口与重逢显名
  const bondConflict = startBondQuestRequest(newlyActiveWeakStat, '罗兰', 50);
  assert.match(bondConflict.error || '', /正在进行剧情篇章/, 'startBondQuestRequest 须用规范键拦截全/简称双开');

  const depCleanStat = makeMultiCompletedStat('复兴纪元489年-6月-1日');
  depCleanStat.事件.任务情报板.剧情.待开启 = { 角色名: '罗兰', 季数: 2, 消息数: 90 };
  depCleanStat.事件.任务情报板.剧情.前兆 = { id: 'arc_o2', 标题: '重逢', 形态: '擦肩', 季数: 2, 主角名: '罗兰·维斯特', 地点: '银湾城', 引子: '偶遇。', 续接消息数: 90 };
  const depRes = departCharacterBond(depCleanStat, '罗兰·维斯特');
  assert.equal(depRes.stat.事件.任务情报板.剧情.待开启, undefined, '退场应同步清理未启动的剧情待开启');
  assert.equal(depRes.stat.事件.任务情报板.剧情.前兆.续接消息数, undefined, '退场应同步清理前兆续接消息数');

  // 双端日记防串轨：第 2 季标题与第 1 季相近、且 id 退化为 arc_cur 时仍不误挂第 1 季旧日记
  const diaryCollisionStat = makeMultiCompletedStat('复兴纪元489年-6月-10日');
  diaryCollisionStat.事件.任务情报板.任务日记 = [
    { 任务id: 'arc_0004', 标题: '盐仓旧账', 类别: '剧情任务', 区域: '盐霜镇', 日期: '复兴纪元488年-4月-1日', 结局: '完成', 心情: '释然', 正文: '第1季盐仓往事。', 角注: '完结。' },
  ];
  diaryCollisionStat.事件.任务情报板.剧情.进行中 = {
    id: 'arc_cur', 标题: '盐仓旧账·续', 等级: 'B', 阶段: '起势', 季数: 2, 地点: '银湾城', 更新日: '复兴纪元489年-6月-10日',
    主角: { 姓名: '罗兰·维斯特', 来源: '原创' }, 现状: '新风波', 纪要: [], 分道: false, 待收束: false,
  };
  const diaryUiState = readState(diaryCollisionStat);
  assert.equal(diaryUiState.questBoard.storyArc.active.diaryIndex, -1, '前端日记匹配应通过 excludeTitles 排除同主角旧季日记');
  const diaryWbUpd = renderEjs(diaryCollisionStat, { source: updateSrc });
  assert.doesNotMatch(diaryWbUpd, /日记续写索引：0/, '世界书侧 _findDiaryMeta 透传 excludeTitles 后不得把第 2 季续写挂到第 1 季日记');
  // arc_cur 自己新写的日记仍能正常匹配（不误杀 arc_cur，且 excludeTitles 只排除旧标题「盐仓旧账」）
  diaryCollisionStat.事件.任务情报板.任务日记.push({
    任务id: 'arc_cur', 标题: '盐仓旧账·续', 类别: '剧情任务', 区域: '银湾城', 日期: '复兴纪元489年-6月-10日', 结局: '推进中', 心情: '警觉', 正文: '第2季开篇。', 角注: '继续。',
  });
  assert.equal(readState(diaryCollisionStat).questBoard.storyArc.active.diaryIndex, 1, 'arc_cur 不得被 ARC_ID_RE 误杀');

  // 状态 3（老熟人重逢前兆）UI：显真名 + 季标 + 往期入口 + 启幕台旧角芯片与隐藏角色过滤
  const doc = createMiniDom();
  doc.createTextNode = (t) => ({ nodeType: 3, textContent: String(t ?? ''), get innerHTML() { return this.textContent; } });
  const prevDoc = globalThis.document;
  const prevOpen = ui.storyLauncherOpen;
  const prevHist = ui.storyHistoryOpen;
  globalThis.document = doc;
  try {
    ui.storyLauncherOpen = true;
    ui.storyHistoryOpen = true;
    const omenUiStat = makeMultiCompletedStat('复兴纪元489年-6月-1日');
    omenUiStat.事件.任务情报板.剧情.前兆 = {
      id: 'arc_r2', 标题: '银湾重逢', 等级: 'B', 形态: '擦肩', 季数: 2,
      主角名: '罗兰·维斯特', 称呼: '灰蓝大衣旅人', 地点: '银湾城', 引子: '在码头重逢旧友。', 消息数: 80,
    };
    const omenState = readState(omenUiStat, { chatCount: 82 });
    assert.ok(!omenState.questBoard.storyArc.relationNames.includes('神秘隐者'), '_隐藏角色不得出现在 relationNames 中');
    const omenHtml = renderStoryBanner(omenState.questBoard.storyArc, { bond: omenState.questBoard.bond }).innerHTML || '';
    assert.match(omenHtml, /老熟人重逢 · 第2季/, '状态 3 重逢擦肩应显示老熟人重逢与季标');
    assert.match(omenHtml, /罗兰·维斯特/, '第 2 季重逢擦肩应直接展示真名而非仅 alias');
    assert.match(omenHtml, /收起往期|往期 4 篇/, '状态 3 必须提供往期篇章入口');
    assert.match(omenHtml, /续开往季主角：/, '启幕台应展示续开往季主角芯片行');
    assert.match(omenHtml, /开启第2季/, '满跨度往期最新一条应显示开启第2季按钮');
    assert.match(buildStoryOmenWakeDraft(omenState.questBoard.storyArc.omen), /重逢的罗兰·维斯特/, '第 2 季重逢打听句应直接带出真名');
  } finally {
    globalThis.document = prevDoc;
    ui.storyLauncherOpen = prevOpen;
    ui.storyHistoryOpen = prevHist;
  }
});

test('#025 Phase 2（模块 A）：全局唯一偶遇槽、65% 城镇节拍槽解死锁、野外双域划分、抗 Swipe 与收紧聊天唤醒', () => {
  const mkTownStat = (boardRegion, worldLoc = boardRegion, storyNode = null) => ({
    世界: { 地点: worldLoc, 时间: '复兴纪元490年-6月-15日-10:00' },
    事件: {
      任务情报板: {
        区域键: boardRegion,
        区域: boardRegion,
        更新日: '复兴纪元490年-6月-15日',
        余波: { [boardRegion]: ['[绿]【市集安稳】一切平稳。'] },
        列表: [
          { id: 'q1', 类别: '本地主线', 等级: 'C', 标题: '磨坊修缮', 方式: '委托', 预期收益: ['a', 'b', 'c'] },
          { id: 'q2', 类别: '支线任务', 等级: 'D', 标题: '采集草药', 方式: '委托', 预期收益: ['a', 'b'] },
          { id: 'q3', 类别: '支线任务', 等级: 'D', 标题: '夜巡粮仓', 方式: '委托', 预期收益: ['a', 'b'] },
        ],
        ...(storyNode ? { 剧情: storyNode } : {}),
      },
    },
  });
  const mkChat = (rounds, lastUser = '沿着街边慢慢逛', lastAi = '微风吹过广场。') => {
    const arr = [{ is_user: false, is_system: false, mes: '开场白' }];
    for (let i = 0; i < rounds; i += 1) {
      const isLast = i === rounds - 1;
      arr.push({ is_user: true, is_system: false, mes: isLast ? lastUser : `对话${i}` });
      if (!isLast) arr.push({ is_user: false, is_system: false, mes: i === rounds - 2 ? lastAi : `回复${i}` });
    }
    return arr;
  };

  // 1) 找到 1 个首访 35% 未命中但节拍槽命中的城镇种子：验证 65% 首访未中城镇也能在节拍槽刷出城镇轻奇遇且 update 严格 +0 字符
  // mkChat(6) => 12 条消息，turnIdx=6 => 6 % 6 = 0（开放槽）；mkChat(5) => 10 条消息，turnIdx=5 => 5 % 6 = 5（硬留白槽）
  const townStatMissFirst = mkTownStat('银湾城');
  const baseChat = mkChat(6, '在街角看摊贩摆货');
  let beatTownSeed = '';
  for (let i = 0; i < 120; i += 1) {
    const cid = `town_scene_seed_${i}`;
    const p = renderEjs(townStatMissFirst, { source: plotSrc, chat: baseChat, chatId: cid });
    if (p.includes('旅途偶遇（城镇轻奇遇）:')) {
      beatTownSeed = cid;
      break;
    }
  }
  assert.ok(beatTownSeed, '首访 35% 未命中的常规城镇应在 6 回合节拍槽正常刷出城镇轻奇遇（不再成死城）');
  const blankSlotPlot = renderEjs(townStatMissFirst, { source: plotSrc, chat: mkChat(5, '在街角看摊贩摆货'), chatId: beatTownSeed });
  assert.doesNotMatch(blankSlotPlot, /旅途偶遇（城镇轻奇遇）:/, '周期桶后 2 槽（4/5 槽）必须硬留白，物理防连刷');
  const beatTownPlot = renderEjs(townStatMissFirst, { source: plotSrc, chat: baseChat, chatId: beatTownSeed });
  const beatTownUpd = renderEjs(townStatMissFirst, { source: updateSrc, chat: baseChat, chatId: beatTownSeed });
  assert.match(beatTownPlot, /随手相助可给当地特色饮品/, '城镇轻奇遇应注入共享氛围型回礼常量');
  assert.doesNotMatch(beatTownUpd, /剧情篇章更新|旅途偶遇|擦肩/, '场景随机奇遇 update 侧必须严格零落盘、+0 字符');
  const beatTownIdleUpd = renderEjs(townStatMissFirst, { source: updateSrc, chat: mkChat(6, '去看看公告板有什么任务'), chatId: beatTownSeed });
  assert.equal(beatTownUpd, beatTownIdleUpd, 'town_scene 的 update 输出应与纯空闲轮完全字节一致');

  // 2) 双域划分与硬屏蔽：城外荒野/埋骨圣所归野外；翡翠森林镇-大街/无尽树海-第一前哨站归城镇；山洞/古墓/下水道全禁
  let wildSeed = '';
  for (let i = 0; i < 120; i += 1) {
    const cid = `wild_only_seed_${i}`;
    const p = renderEjs(mkTownStat('红叶镇', '红叶镇-城外荒野'), { source: plotSrc, chat: baseChat, chatId: cid });
    if (p.includes('旅途偶遇（野外场景奇遇）:')) {
      wildSeed = cid;
      break;
    }
  }
  assert.ok(wildSeed, '红叶镇-城外荒野 应归野外开放探索域');
  const boneSanctuaryPlot = renderEjs(mkTownStat('红叶镇', '埋骨圣所'), { source: plotSrc, chat: baseChat, chatId: wildSeed });
  assert.match(boneSanctuaryPlot, /旅途偶遇（野外场景奇遇）:/, '埋骨圣所 不得被硬屏蔽词误伤，应归野外开放探索域');
  const wildUpd = renderEjs(mkTownStat('红叶镇', '埋骨圣所'), { source: updateSrc, chat: baseChat, chatId: wildSeed });
  assert.doesNotMatch(wildUpd, /剧情篇章更新|擦肩/, '野外场景奇遇 update 侧严格 +0 字符');

  const elfStreetPlot = renderEjs(mkTownStat('翡翠森林镇', '翡翠森林镇-大街', { 已偶遇区: ['翡翠森林镇'] }), { source: plotSrc, chat: baseChat, chatId: beatTownSeed });
  assert.match(elfStreetPlot, /旅途偶遇（城镇轻奇遇）:/, '翡翠森林镇-大街 应归常规城镇域');
  const outpostPlot = renderEjs(mkTownStat('第一前哨站', '无尽树海-第一前哨站', { 已偶遇区: ['第一前哨站'] }), { source: plotSrc, chat: baseChat, chatId: beatTownSeed });
  assert.match(outpostPlot, /旅途偶遇（城镇轻奇遇）:/, '无尽树海-第一前哨站 应归常规城镇域');

  for (const blockedLoc of ['王都-下水道', '红叶镇-山洞', '北境-古墓']) {
    const bp = renderEjs(mkTownStat('红叶镇', blockedLoc), { source: plotSrc, chat: baseChat, chatId: wildSeed });
    assert.doesNotMatch(bp, /旅途偶遇|旅途擦肩/, `${blockedLoc} 应被硬屏蔽拦截全部偶遇`);
  }

  // 3) 挂着非擦肩传统前兆命中节拍槽时，_storyArcOmenEffective 仍优先且 update 绝不丢立项 Patch
  const tradOmenStat = mkTownStat('银湾城', '银湾城', {
    已偶遇区: ['银湾城'],
    前兆: { id: 'arc_trad1', 标题: '旧港口异动', 等级: 'B', 来源: '原创', 主角名: '卡伦', 地点: '银湾城', 引子: '码头仓库夜里传来异响。', 锁定: false },
  });
  const tradPlot = renderEjs(tradOmenStat, { source: plotSrc, chat: baseChat, chatId: beatTownSeed });
  const tradUpd = renderEjs(tradOmenStat, { source: updateSrc, chat: baseChat, chatId: beatTownSeed });
  assert.match(tradPlot, /剧情前兆（旧港口异动/, '挂传统前兆命中节拍槽时 plot 须优先展示传统前兆');
  assert.doesNotMatch(tradPlot, /旅途偶遇（城镇轻奇遇）:/, '挂传统前兆时不与场景奇遇冲突重叠');
  assert.match(tradUpd, /前兆「旧港口异动」在 <user> 明确介入并触发启幕当轮正式立项/, '传统前兆立项 Patch 绝不得被零落盘场景奇遇压掉');

  // 4) 抗 Swipe 连续两条 user 消息拦截 + AI 含「公告板」字样时 Swipe 不丢失偶遇槽
  const consecUserChat = [...baseChat, { is_user: true, is_system: false, mes: '再往前走两步' }];
  assert.doesNotMatch(
    renderEjs(townStatMissFirst, { source: plotSrc, chat: consecUserChat, chatId: beatTownSeed }),
    /旅途偶遇/,
    '连续两条 user 消息首生成应拦住节拍槽防连刷',
  );
  const consecSwipeChat = [...consecUserChat, { is_user: false, is_system: false, mes: '旧AI回复' }];
  assert.doesNotMatch(
    renderEjs(townStatMissFirst, { source: plotSrc, chat: consecSwipeChat, chatId: beatTownSeed, generateType: 'swipe' }),
    /旅途偶遇/,
    '连续两条 user 消息右滑 Swipe 同样应拦住节拍槽',
  );
  const boardWordSwipeChat = [...baseChat, { is_user: false, is_system: false, mes: '街角酒馆里有人聊起公会公告板上的悬赏' }];
  assert.match(
    renderEjs(townStatMissFirst, { source: plotSrc, chat: boardWordSwipeChat, chatId: beatTownSeed, generateType: 'swipe' }),
    /旅途偶遇（城镇轻奇遇）:/,
    '初版 AI 含「公告板」字样但玩家发言未看榜时，Swipe 不得丢失偶遇槽',
  );
  assert.doesNotMatch(
    renderEjs(townStatMissFirst, { source: plotSrc, chat: mkChat(6, '去看看公会公告板'), chatId: beatTownSeed }),
    /旅途偶遇/,
    '玩家发言明确看公告板时应礼让不刷偶遇',
  );

  // 5) 旧城带已满 20 消息冷却且未锁定的旧擦肩前兆时，节拍槽仍可触发 town_reunion（_storyCanReplaceOmenBase 解除死锁）
  const oldTownReunionStat = mkTownStat('银湾城', '银湾城', {
    已偶遇区: ['银湾城'],
    前兆: { id: 'arc_old_b', 标题: '旧路人', 形态: '擦肩', 主角名: '旧过客', 称呼: '旅人', 地点: '银湾城', 引子: '旧遇。', 消息数: 10, 锁定: false },
    已完结: [
      { id: 'arc_s1', 标题: '霜港旧约', 主角名: '赛琳', 来源: '世界书', 季数: 1, 地点: '盐霜镇', 结局: '北上独行', 结案日: '复兴纪元488年-6月-1日', 结案消息数: 10 },
    ],
  });
  oldTownReunionStat.关系列表 = { 赛琳: { 好感度: 55, 在场: false, 命定契约: false } };
  const lateChat = mkChat(42, '在老城区集市闲逛');
  let oldTownReunionHit = false;
  for (let i = 0; i < 120; i += 1) {
    const p = renderEjs(oldTownReunionStat, { source: plotSrc, chat: lateChat, chatId: `old_reunion_${i}` });
    if (p.includes('老熟人重逢｜第2季｜赛琳')) {
      oldTownReunionHit = true;
      break;
    }
  }
  assert.ok(oldTownReunionHit, '旧城带已满 20 消息 CD 的同城旧擦肩前兆时，城镇节拍槽应能触发老熟人重逢并替换旧前兆');

  // 6) Turn N+2 收紧 _storyArcOmenChatWoken：提角色名/特征词道别不强开三拍，带寻人词仍正常唤醒
  const omenFarewellStat = mkTownStat('银湾城', '银湾城', {
    已偶遇区: ['银湾城'],
    前兆: {
      id: 'arc_f1', 标题: '灰兜帽与车票', 等级: 'C', 来源: '原创', 形态: '擦肩',
      主角名: '泽露特', 称呼: '灰绒兜帽少女', 地点: '银湾城', 引子: '在驿站门口擦肩而过。',
      特征词: ['兜帽', '车票'], 消息数: 10, 锁定: false,
    },
  });
  const farewellChat = mkChat(7, '多谢泽露特刚才的指路，后会有期'); // 14 条非系统消息，Turn N+2
  assert.doesNotMatch(
    renderEjs(omenFarewellStat, { source: plotSrc, chat: farewellChat, chatId: 'farewell_01' }),
    /重逢启幕/,
    'Turn N+2 仅提角色名道别（无寻人动词）不得强行唤醒三拍剧情篇章',
  );
  const seekNameChat = mkChat(7, '去打听一下泽露特的下落');
  assert.match(
    renderEjs(omenFarewellStat, { source: plotSrc, chat: seekNameChat, chatId: 'farewell_01' }),
    /重逢启幕（灰兜帽与车票/,
    'Turn N+2 明确带寻人动词+角色名时仍须正常唤醒重逢启幕',
  );
});

test('#025 DS初审修复与高危边界补齐：短名唤醒、AI尾楼刻度、显式季数保护、arc_cur同名日记与全边界覆盖', () => {
  const mkChat = (rounds, lastUser = '沿街散步') => {
    const arr = [{ is_user: false, is_system: false, mes: '开场白' }];
    for (let i = 0; i < rounds; i += 1) {
      const isLast = i === rounds - 1;
      arr.push({ is_user: true, is_system: false, mes: isLast ? lastUser : `对话${i}` });
      if (!isLast) arr.push({ is_user: false, is_system: false, mes: `回复${i}` });
    }
    return arr;
  };
  const mkBaseStat = (curDate, { loc = '银湾城', storyNode = {}, rel = {}, diary = [] } = {}) => ({
    世界: { 地点: loc, 时间: `${curDate}-10:00` },
    关系列表: {
      '罗兰·维斯特': { 好感度: 60, 在场: false, 命定契约: false, 着装: '灰蓝大衣', 背景故事: '曾为维斯特家次子。' },
      '神秘隐者': { 好感度: 20, 在场: false, _隐藏: true, 背景故事: '隐秘档案。' },
      '阿兰': { 好感度: 55, 在场: false, 命定契约: false, 着装: '皮甲' },
      ...rel,
    },
    事件: {
      任务情报板: {
        区域键: loc,
        区域: loc,
        更新日: curDate,
        余波: { [loc]: ['[绿]【街市安稳】平稳如常。'] },
        列表: [
          { id: 'q1', 类别: '本地主线', 等级: 'C', 标题: '修渠', 方式: '委托', 预期收益: ['a', 'b', 'c'] },
          { id: 'q2', 类别: '支线任务', 等级: 'D', 标题: '送货', 方式: '委托', 预期收益: ['a', 'b'] },
          { id: 'q3', 类别: '支线任务', 等级: 'D', 标题: '巡逻', 方式: '委托', 预期收益: ['a', 'b'] },
        ],
        ...(diary.length ? { 任务日记: diary } : {}),
        剧情: storyNode,
      },
    },
  });

  // 1) DS-1 #2 修复：全名重逢前兆（罗兰·维斯特）支持短名 + 寻人动词唤醒，单提短名道别不唤醒
  const fullNameOmenStat = mkBaseStat('复兴纪元490年-6月-15日', {
    storyNode: {
      已偶遇区: ['银湾城'],
      前兆: {
        id: 'arc_r2_fn', 标题: '银湾旧信', 等级: 'B', 来源: '原创', 形态: '擦肩', 季数: 2,
        主角名: '罗兰·维斯特', 称呼: '罗兰·维斯特', 地点: '银湾城', 引子: '在码头重逢旧友。', 消息数: 10, 锁定: false,
      },
    },
  });
  assert.match(
    renderEjs(fullNameOmenStat, { source: plotSrc, chat: mkChat(7, '去打听一下罗兰的下落'), chatId: 'short_wake_1' }),
    /重逢启幕（银湾旧信｜B级｜罗兰·维斯特｜第2季/,
    '全名带间隔号的重逢前兆，玩家用短名+寻人动词应正常唤醒重逢启幕',
  );
  assert.doesNotMatch(
    renderEjs(fullNameOmenStat, { source: plotSrc, chat: mkChat(7, '和罗兰道别后各自离开'), chatId: 'short_wake_1' }),
    /重逢启幕/,
    '无寻人动词单提短名道别仍不得唤醒',
  );

  // 2) DS-2 #2 修复：尾楼为 AI 时 computeStoryArcMaintenance / hasPendingMaintenance 与 readStoryArcState 刻度一致，不提前 1 轮清 续接消息数
  const wakeEdgeStat = mkBaseStat('复兴纪元490年-6月-15日', {
    storyNode: {
      已偶遇区: ['银湾城'],
      前兆: {
        id: 'arc_wk1', 标题: '港湾重逢', 等级: 'B', 来源: '世界书', 形态: '擦肩', 季数: 2,
        主角名: '罗兰·维斯特', 称呼: '罗兰·维斯特', 地点: '银湾城', 引子: '重逢。', 消息数: 8, 续接消息数: 10, 锁定: false,
      },
    },
  });
  // 17 条非系统消息且尾楼为 AI：curTurnBase = 17 - 1 = 16 <= 10 + 6（未过期）
  const aiTailChat17 = Array.from({ length: 17 }, (_, idx) => ({
    is_user: idx % 2 === 1,
    is_system: false,
    mes: `消息${idx}`,
  }));
  const uiEdge = readState(wakeEdgeStat, { chat: aiTailChat17 });
  assert.equal(uiEdge.questBoard.storyArc.omen.wakeActive, true, '边界回合尾楼 AI 时 readState 应判 wakeActive=true');
  const mEdge = computeStoryArcMaintenance(wakeEdgeStat, { chatCount: 17, chat: aiTailChat17 });
  assert.equal(mEdge.changed, false, '尾楼 AI 边界回合 computeStoryArcMaintenance 不应产生任何变更');
  assert.equal(mEdge.nextStory.前兆.续接消息数, 10, '尾楼 AI 边界回合 computeStoryArcMaintenance 不得提前清理续接消息数');
  assert.equal(hasPendingMaintenance(wakeEdgeStat, { chat: aiTailChat17, chatCount: 17, bondLockEnabled: false }), false, 'hasPendingMaintenance 在尾楼 AI 边界回合应对剧情前兆保持静默');
  const maintEdge = maintainQuestBoard(wakeEdgeStat, { chat: aiTailChat17, chatCount: 17 });
  assert.equal((maintEdge.stat || wakeEdgeStat).事件.任务情报板.剧情.前兆.续接消息数, 10, 'maintainQuestBoard 尾楼 AI 边界回合不得提前删除续接消息数');
  // 再推进 1 轮到 18 条（尾楼为 user，curTurnBase = 18 > 16）才真正过期清理
  const userTailChat18 = [...aiTailChat17, { is_user: true, is_system: false, mes: '继续赶路' }];
  const mExpired = computeStoryArcMaintenance(wakeEdgeStat, { chatCount: 18, chat: userTailChat18 });
  assert.equal(mExpired.nextStory.前兆.续接消息数, undefined, '真正越过 curTurnBase > wakeMsgCount + 6 后才应清理续接消息数');

  // 3) DS-2 #3 修复：第 4.5 步对显式 季数:1 的擦肩前兆不得覆写为 2，仅缺 季数 时兜底补 2
  const explicitS1OmenStat = mkBaseStat('复兴纪元490年-6月-15日', {
    storyNode: {
      已完结: [{ id: 'arc_d1', 标题: '旧航', 主角名: '罗兰·维斯特', 来源: '原创', 季数: 1, 地点: '盐霜镇', 结局: '远行', 结案日: '复兴纪元488年-6月-1日', 结案消息数: 10 }],
      前兆: { id: 'arc_ex1', 标题: '显式一季', 形态: '擦肩', 季数: 1, 主角名: '罗兰', 地点: '银湾城', 引子: '擦肩。', 消息数: 90 },
    },
  });
  const mExplicitS1 = computeStoryArcMaintenance(explicitS1OmenStat, { chatCount: 92 });
  assert.equal(mExplicitS1.nextStory.前兆.季数, 1, '已显式写入有效季数 1 的擦肩前兆不得被第 4.5 步覆写为 2');

  // 4) DS-2 #4 修复：当前 id 为 arc_cur 且与往季 arc_0004 完全同名时，旧日记仍拦住，自己新写的 arc_cur 同名日记可精准命中
  const sameTitleDiaryStat = mkBaseStat('复兴纪元490年-6月-15日', {
    diary: [
      { 任务id: 'arc_0004', 标题: '盐仓旧账', 类别: '剧情任务', 区域: '盐霜镇', 日期: '复兴纪元488年-4月-1日', 结局: '完成', 心情: '释然', 正文: '旧季。', 角注: '完。' },
    ],
    storyNode: {
      已完结: [{ id: 'arc_0004', 标题: '盐仓旧账', 主角名: '罗兰·维斯特', 来源: '原创', 季数: 1, 地点: '盐霜镇', 结局: '完结', 结案日: '复兴纪元488年-4月-1日', 结案消息数: 10 }],
      进行中: {
        id: 'arc_cur', 标题: '盐仓旧账', 等级: 'B', 阶段: '起势', 季数: 2, 地点: '银湾城', 更新日: '复兴纪元490年-6月-15日',
        主角: { 姓名: '罗兰·维斯特', 来源: '原创' }, 现状: '再起风波', 纪要: [], 分道: false, 待收束: false,
      },
    },
  });
  assert.equal(readState(sameTitleDiaryStat).questBoard.storyArc.active.diaryIndex, -1, 'arc_cur 未写新日记前不得误挂往季同名 arc_0004 日记');
  sameTitleDiaryStat.事件.任务情报板.任务日记.push({
    任务id: 'arc_cur', 标题: '盐仓旧账', 类别: '剧情任务', 区域: '银湾城', 日期: '复兴纪元490年-6月-15日', 结局: '推进中', 心情: '专注', 正文: '新季。', 角注: '续。',
  });
  assert.equal(readState(sameTitleDiaryStat).questBoard.storyArc.active.diaryIndex, 1, 'arc_cur 自己新写的同名日记应通过 sameExplicitId 正常命中');

  // 5) DS-3 #1：S2→S3 端到端验证（启幕台 <730 天第 2 季同阶段续篇 vs >=730 天升第 3 季收官 + 自动重逢 730 天 × 100 消息四象限）
  const mkS2DoneStat = (curDate, closedMsgCount = 10) => mkBaseStat(curDate, {
    storyNode: {
      已完结: [
        { id: 'arc_s1', 标题: '断徽初行', 主角名: '罗兰·维斯特', 来源: '原创', 季数: 1, 地点: '灰港城', 结局: '初成', 结案日: '复兴纪元486年-1月-1日', 结案消息数: 4 },
        { id: 'arc_s2', 标题: '盐仓新局', 主角名: '罗兰·维斯特', 来源: '原创', 季数: 2, 地点: '盐霜镇', 结局: '自立', 结案日: '复兴纪元488年-6月-1日', 结案消息数: closedMsgCount },
      ],
    },
  });
  const s2ShortReq = startStoryArcRequest(mkS2DoneStat('复兴纪元489年-8月-1日'), { roleName: '罗兰', chatCount: 150 });
  assert.equal(s2ShortReq.stat.事件.任务情报板.剧情.待开启.季数, 2, '第 2 季未满 730 天手动续开应保持第 2 季同阶段续篇不升 3');
  assert.match(s2ShortReq.done, /同阶段续篇/);
  const s2ShortPlot = renderEjs(s2ShortReq.stat, { source: plotSrc });
  assert.match(s2ShortPlot, /剧情篇章启幕（同阶段续篇｜罗兰｜原创）/, '第 2 季同阶段续篇 plot 应走同阶段续篇文案');
  const s2PromoteReq = startStoryArcRequest(mkS2DoneStat('复兴纪元490年-6月-2日'), { roleName: '罗兰', chatCount: 150 });
  assert.equal(s2PromoteReq.stat.事件.任务情报板.剧情.待开启.季数, 3, '第 2 季跨满 730 天手动续开应正式升入第 3 季');
  const s2PromotePlot = renderEjs(s2PromoteReq.stat, { source: plotSrc });
  assert.match(s2PromotePlot, /剧情篇章启幕（第3季·收官季｜罗兰｜原创）/, '升入第 3 季应标注收官季');

  // 自动重逢 S2→S3 四象限：730 天 × 100 消息
  const chat120 = mkChat(60, '在港口散步'); // curTurnBase = 120, closedMsgCount=10 -> diff=110 >= 100
  const chat90 = mkChat(45, '在港口散步'); // curTurnBase = 90, closedMsgCount=10 -> diff=80 < 100
  let s3HitSeed = '';
  const s3ReadyStat = mkS2DoneStat('复兴纪元490年-6月-5日', 10);
  for (let i = 0; i < 120; i += 1) {
    const cid = `s3_reunion_${i}`;
    if (renderEjs(s3ReadyStat, { source: plotSrc, chat: chat120, chatId: cid }).includes('老熟人重逢｜第3季·收官季｜罗兰·维斯特')) {
      s3HitSeed = cid;
      break;
    }
  }
  assert.ok(s3HitSeed, 'S2→S3 满 730 天且满 100 消息应触发第 3 季收官重逢');
  assert.doesNotMatch(
    renderEjs(mkS2DoneStat('复兴纪元490年-5月-20日', 10), { source: plotSrc, chat: chat120, chatId: s3HitSeed }),
    /老熟人重逢/,
    'S2→S3 满 100 消息但未满 730 天不得触发自动重逢',
  );
  assert.doesNotMatch(
    renderEjs(s3ReadyStat, { source: plotSrc, chat: chat90, chatId: s3HitSeed }),
    /老熟人重逢/,
    'S2→S3 满 730 天但消息间隔不足 100 条不得触发自动重逢',
  );

  // 6) DS-3 #2 & #3：pendingWrap 自然收束背景故事 + 缺背景故事键走 insert + _隐藏 主角零注入 + all 单条目 L24/L86 校验
  const wrapStat = mkBaseStat('复兴纪元490年-6月-15日', {
    storyNode: {
      进行中: {
        id: 'arc_pw1', 标题: '海港分道', 等级: 'B', 阶段: '起势', 季数: 1, 地点: '银湾城', 更新日: '复兴纪元490年-6月-15日',
        主角: { 姓名: '阿兰', 来源: '原创' }, 现状: '准备告别', 纪要: [], 分道: false, 待收束: true,
      },
    },
  });
  const wrapUpd = renderEjs(wrapStat, { source: updateSrc });
  assert.match(wrapUpd, /本轮收到「自然收束」信号.*用 `insert` 向 `\/关系列表\/阿兰\/背景故事` 写入 1 句/, '待收束当轮对缺背景故事键的角色应输出 insert 背景故事指引');
  const wrapAll = renderEjs(wrapStat, { source: ejsSource });
  assert.match(wrapAll, /联动 `\/任务列表`，不修改原卡无关或未授权变量/, 'all 单条目模式 L24 公共授权句不得被改动');
  assert.match(wrapAll, /剧情篇章更新: 仅维护 `\/事件\/任务情报板\/剧情`（终局结案或收束当轮可按下方指引追加 `\/关系列表` 原版既有 `背景故事`/, 'all 单条目模式亦须在专属行局部放行背景故事');

  const hiddenClimaxStat = mkBaseStat('复兴纪元490年-6月-15日', {
    storyNode: {
      进行中: {
        id: 'arc_hc1', 标题: '隐者终局', 等级: 'A', 阶段: '终局', 季数: 1, 地点: '银湾城', 更新日: '复兴纪元490年-6月-15日',
        主角: { 姓名: '神秘隐者', 来源: '原创' }, 现状: '收尾', 纪要: [], 分道: false, 待收束: false,
      },
    },
  });
  assert.doesNotMatch(renderEjs(hiddenClimaxStat, { source: updateSrc }), /\/关系列表\/神秘隐者\/背景故事/, '_隐藏 主角终局严禁注入背景故事写入指引');

  // 7) DS-3 #4a：老档无地点但日记有区域同城拦重逢、换城放行
  const diaryLocBlockStat = mkBaseStat('复兴纪元490年-6月-15日', {
    loc: '银湾城',
    diary: [{ 任务id: 'arc_nodir1', 标题: '旧港风波', 类别: '剧情任务', 区域: '银湾城', 日期: '复兴纪元488年-6月-1日', 结局: '完成', 心情: '平静', 正文: '在银湾城完结。', 角注: '完。' }],
    storyNode: {
      已完结: [{ id: 'arc_nodir1', 标题: '旧港风波', 主角名: '罗兰·维斯特', 来源: '原创', 季数: 1, 结局: '各自前行', 结案日: '复兴纪元488年-6月-1日', 结案消息数: 10 }],
    },
  });
  let diaryCrossSeed = '';
  const diaryLocAllowStat = mkBaseStat('复兴纪元490年-6月-15日', {
    loc: '银湾城',
    diary: [{ 任务id: 'arc_nodir1', 标题: '旧港风波', 类别: '剧情任务', 区域: '红叶镇', 日期: '复兴纪元488年-6月-1日', 结局: '完成', 心情: '平静', 正文: '在红叶镇完结。', 角注: '完。' }],
    storyNode: {
      已完结: [{ id: 'arc_nodir1', 标题: '旧港风波', 主角名: '罗兰·维斯特', 来源: '原创', 季数: 1, 结局: '各自前行', 结案日: '复兴纪元488年-6月-1日', 结案消息数: 10 }],
    },
  });
  for (let i = 0; i < 120; i += 1) {
    const cid = `diary_loc_${i}`;
    if (renderEjs(diaryLocAllowStat, { source: plotSrc, chat: chat120, chatId: cid }).includes('老熟人重逢｜第2季｜罗兰·维斯特')) {
      diaryCrossSeed = cid;
      break;
    }
  }
  assert.ok(diaryCrossSeed, '老档缺地点但日记区域为异地（红叶镇）时应正常触发重逢');
  assert.doesNotMatch(
    renderEjs(diaryLocBlockStat, { source: plotSrc, chat: chat120, chatId: diaryCrossSeed }),
    /老熟人重逢/,
    '老档缺地点但日记区域为当前城（银湾城）时必须拦截同城重逢',
  );

  // 8) DS-3 #4b：startStoryArcRequest 同季擦肩前兆合流 vs 跨季不合流清旧 续接消息数
  const mergeSameStat = mkBaseStat('复兴纪元490年-6月-15日', {
    storyNode: {
      已完结: [{ id: 'arc_m1', 标题: '旧篇', 主角名: '罗兰·维斯特', 来源: '原创', 季数: 1, 地点: '盐霜镇', 结局: '完', 结案日: '复兴纪元488年-6月-1日', 结案消息数: 10 }],
      前兆: { id: 'arc_om2', 标题: '银湾重逢', 形态: '擦肩', 季数: 2, 主角名: '罗兰·维斯特', 称呼: '罗兰·维斯特', 地点: '银湾城', 引子: '偶遇。', 消息数: 80 },
    },
  });
  const mergeRes = startStoryArcRequest(mergeSameStat, { roleName: '罗兰', chatCount: 90 });
  assert.equal(mergeRes.stat.事件.任务情报板.剧情.前兆.续接消息数, 90, '同主角且目标季数(2)等于现有擦肩前兆季数(2)时应合流唤醒前兆');
  assert.equal(mergeRes.stat.事件.任务情报板.剧情.待开启, undefined);

  const noMergeDiffSeasonStat = mkBaseStat('复兴纪元490年-6月-15日', {
    storyNode: {
      已完结: [{ id: 'arc_m1', 标题: '旧篇', 主角名: '罗兰·维斯特', 来源: '原创', 季数: 1, 地点: '盐霜镇', 结局: '完', 结案日: '复兴纪元488年-6月-1日', 结案消息数: 10 }],
      前兆: { id: 'arc_om1', 标题: '旧一季擦肩', 形态: '擦肩', 季数: 1, 主角名: '罗兰·维斯特', 称呼: '罗兰·维斯特', 地点: '盐霜镇', 引子: '旧。', 消息数: 40, 续接消息数: 88 },
    },
  });
  const noMergeRes = startStoryArcRequest(noMergeDiffSeasonStat, { roleName: '罗兰', chatCount: 90 });
  assert.equal(noMergeRes.stat.事件.任务情报板.剧情.待开启.季数, 2, '目标季数(2)与旧擦肩前兆季数(1)不同时不得合流，应写入待开启');
  assert.equal(noMergeRes.stat.事件.任务情报板.剧情.前兆.续接消息数, undefined, '不合流写入待开启时应清除旧前兆残留的续接消息数');

  // 9) DS-3 #4c：擦肩 +6 消息节拍槽硬护栏（curTurnBase < msgCount + 6 拦截，达到 +6 放行）
  const guardOmenBase = (msgCount) => mkBaseStat('复兴纪元490年-6月-15日', {
    storyNode: {
      已偶遇区: ['银湾城'],
      前兆: { id: 'arc_g6', 标题: '路人擦肩', 形态: '擦肩', 主角名: '路人甲', 称呼: '披风旅人', 地点: '银湾城', 引子: '擦肩。', 消息数: msgCount, 锁定: false },
    },
  });
  // mkChat(12) => 24 条消息 => curTurnBase = 24, turnIdx = 12, 12 % 6 = 0（开放槽）
  const chat24 = mkChat(12, '在集市逛街');
  let guardSeed = '';
  for (let i = 0; i < 120; i += 1) {
    const cid = `guard6_seed_${i}`;
    if (renderEjs(guardOmenBase(18), { source: plotSrc, chat: chat24, chatId: cid }).includes('旅途偶遇（城镇轻奇遇）:')) {
      guardSeed = cid;
      break;
    }
  }
  assert.ok(guardSeed, '距擦肩已满 6 消息（24 >= 18 + 6）应放行节拍槽');
  assert.doesNotMatch(
    renderEjs(guardOmenBase(20), { source: plotSrc, chat: chat24, chatId: guardSeed }),
    /旅途偶遇（城镇轻奇遇）:/,
    '距擦肩不足 6 消息（24 < 20 + 6）必须被 +6 硬护栏拦住',
  );
  // all 单条目模式同步输出城镇轻奇遇且不输出剧情篇章更新
  const allTownScene = renderEjs(guardOmenBase(18), { source: ejsSource, chat: chat24, chatId: guardSeed });
  assert.match(allTownScene, /旅途偶遇（城镇轻奇遇）:/, 'all 单条目模式应正常输出城镇轻奇遇');
  assert.doesNotMatch(allTownScene, /剧情篇章更新:/, 'all 单条目模式命中零落盘场景奇遇时不得输出剧情篇章更新');
});

test('剧情与空间设置二级页迁移与版本号输入框选择器隔离回归', async () => {
  const { renderSettingsView } = await import('../../src/ui/settingsPage.js');
  const { renderStorySpaceSubPage } = await import('../../src/ui/storySpacePage.js');
  const { renderStoryBanner } = await import('../../src/ui/storyBanner.js');
  const { buildFocusAndRescanControls } = await import('../../src/ui/boardDossier.js');
  const { ui, ps } = await import('../../src/ui/panelStore.js');

  const doc = createMiniDom();
  doc.createTextNode = (t) => ({ nodeType: 3, textContent: String(t ?? ''), get innerHTML() { return this.textContent; } });
  const prevDoc = globalThis.document;
  const prevSubPage = ui.boardSubPage;
  const prevRenderFn = ps._renderFn;
  globalThis.document = doc;
  ps._renderFn = () => {};
  const findAll = (root, pred, acc = []) => {
    if (!root || typeof root !== 'object') return acc;
    if (pred(root)) acc.push(root);
    for (const ch of (root.children || [])) findAll(ch, pred, acc);
    return acc;
  };
  try {
    // 1) 设置页不再包含主角性别与静默空间，且 .qh-setting-ver-input 仅唯一归属版本号输入框
    const settingsNode = renderSettingsView({ compact: false });
    const verInputs = findAll(settingsNode, (n) => n.tagName === 'INPUT' && String(n.className || '').includes('qh-setting-ver-input'));
    assert.equal(verInputs.length, 1, '设置页 .qh-setting-ver-input 必须唯一归属版本号输入框');
    assert.equal(findAll(settingsNode, (n) => String(n.className || '').includes('qh-setting-story-gender-input')).length, 0, '设置页不应再渲染原创剧情主角性别输入框');
    assert.equal(findAll(settingsNode, (n) => String(n.className || '').includes('qh-setting-quiet-zone-input')).length, 0, '设置页不应再渲染自定义静默空间输入框');

    // 2) 委托板二级页「剧情与空间设置」渲染双输入框且均不含 .qh-setting-ver-input（根治 v3.14.0 串写）
    const sampleState = readState({
      世界: { 地点: '红叶镇', 时间: '复兴纪元488年-12月-5日' },
      事件: { 任务情报板: { 区域键: '红叶镇', 区域: '红叶镇', 列表: [] } },
    });
    const subNode = renderStorySpaceSubPage({ qb: sampleState.questBoard, compact: false });
    const genderInputs = findAll(subNode, (n) => String(n.className || '').includes('qh-setting-story-gender-input'));
    const quietInputs = findAll(subNode, (n) => String(n.className || '').includes('qh-setting-quiet-zone-input'));
    assert.equal(genderInputs.length, 1, '二级页应渲染原创剧情主角性别文本框');
    assert.equal(genderInputs[0].tagName, 'TEXTAREA', '原创剧情主角性别应使用多行文本框 textarea');
    assert.equal(genderInputs[0].getAttribute('maxlength'), '100', '性别文本框 maxlength 应与 STORY_GENDER_MAX_LEN=100 同步');
    assert.match(String(genderInputs[0].getAttribute('placeholder') || ''), /字数上限\s*100\s*字/, '文本框占位提示应明确标注字数上限 100 字');
    assert.equal(quietInputs.length, 1, '二级页应渲染自定义静默空间输入框');
    assert.equal(String(genderInputs[0].className).includes('qh-setting-ver-input'), false, '性别文本框严禁携带 qh-setting-ver-input 类名');
    assert.equal(String(quietInputs[0].className).includes('qh-setting-ver-input'), false, '静默空间输入框严禁携带 qh-setting-ver-input 类名');

    // 2b) 保存按钮脏态反馈与字数计数：无改动时显示「✓ 已保存」并禁用，输入新词后实时切换为可点「保存」并更新字数
    const applyBtns = findAll(subNode, (n) => String(n.className || '').includes('qh-setting-story-gender-apply'));
    const countNodes = findAll(subNode, (n) => String(n.className || '').includes('qh-story-gender-count'));
    assert.equal(applyBtns.length, 1);
    assert.equal(countNodes.length, 1, '二级页应渲染性别偏好实时字数计数');
    assert.equal(applyBtns[0].disabled, true, '初始未改动时保存按钮应处于已保存禁用态');
    assert.match(applyBtns[0].innerHTML || applyBtns[0].textContent || '', /已保存/);
    for (const fn of genderInputs[0]._listeners?.get('input') || []) fn({ target: { value: '少女' } });
    assert.equal(applyBtns[0].disabled, false, '输入新偏好词后保存按钮应实时亮起为可点击状态');
    assert.equal(applyBtns[0].textContent, '保存');
    assert.equal(countNodes[0].textContent, '2 / 100 字', '输入时应实时更新字数计数');
    ui.storyGenderDraft = null;

    // 2c) 超长自定义偏好（<=100 字）在顶栏 pill 应截断显示并保留 title 完整内容，避免撑爆顶栏
    const prevPref = ui.storyGenderPref;
    try {
      const longPref = '重伤的漂亮的少女治疗者，无衣物，性格冷淡却心地善良，随身带着破损圣徽';
      ui.storyGenderPref = longPref;
      const longSubNode = renderStorySpaceSubPage({ qb: sampleState.questBoard, compact: false });
      const topPills = findAll(longSubNode, (n) => String(n.className || '').includes('qh-cust-topbar-pill'));
      assert.equal(topPills.length, 1);
      assert.match(topPills[0].innerHTML || topPills[0].textContent || '', /性别：重伤的漂亮的少女治疗…/, '顶栏 pill 应对超长偏好词做省略截断');
      assert.match(String(topPills[0].getAttribute('title') || ''), new RegExp(longPref), '顶栏 pill 的 title 应保留完整偏好内容');
    } finally {
      ui.storyGenderPref = prevPref;
    }

    // 3) 委托板顶部「静默管理」与空闲剧情横幅「主角偏好」点击均可打开 storySpace 二级页
    ui.boardSubPage = '';
    const regionHeader = buildFocusAndRescanControls(sampleState, sampleState.questBoard, '红叶镇');
    const quietManageBtns = findAll(regionHeader, (n) => n.tagName === 'BUTTON' && String(n.className || '').includes('qh-region-quiet-manage-btn'));
    assert.equal(quietManageBtns.length, 1, '当前位置行应提供「静默管理」二级页入口');
    for (const fn of quietManageBtns[0]._listeners?.get('click') || []) fn();
    assert.equal(ui.boardSubPage, 'storySpace', '点击「静默管理」应切入 storySpace 二级页');

    ui.boardSubPage = '';
    const idleBanner = renderStoryBanner(sampleState.questBoard.storyArc, { bond: sampleState.questBoard.bond });
    const prefBtns = findAll(idleBanner, (n) => n.tagName === 'BUTTON' && String(n.className || '').includes('qh-story-pref-btn'));
    assert.equal(prefBtns.length, 1, '剧情篇章空闲横幅应提供「主角偏好」二级页入口');
    for (const fn of prefBtns[0]._listeners?.get('click') || []) fn();
    assert.equal(ui.boardSubPage, 'storySpace', '点击「主角偏好」应切入 storySpace 二级页');
  } finally {
    ui.boardSubPage = prevSubPage;
    ps._renderFn = prevRenderFn;
    globalThis.document = prevDoc;
  }
});

test('#029 日记终局状态纠偏、中文数字季数标示、跨季 arc_cur 防串页与世界书动态结局同步', async () => {
  const { diaryOutcomeMeta } = await import('../../src/ui/domPrimitives.js');
  const mkBaseStat = (day, { loc = '栖羽城', storyNode = {}, diary = [], formal = {}, boardList = [] } = {}) => ({
    世界: { 地点: loc, 时间: `${day}-12:00` },
    任务列表: formal,
    事件: {
      任务情报板: {
        区域键: loc,
        区域: loc,
        更新日: day,
        列表: boardList,
        任务日记: diary,
        剧情: storyNode,
      },
    },
  });
  const mkChat = (turns, lastMes = '继续前进') => {
    const out = [];
    for (let i = 0; i < turns; i += 1) {
      out.push({ is_user: true, mes: i === turns - 1 ? lastMes : `第${i + 1}轮行动` });
      out.push({ is_user: false, mes: `第${i + 1}轮回应` });
    }
    return out;
  };

  // 1) 前端状态层：已完结老存档纠偏 + 进行中误填完成纠偏 + 中文数字季数 + 常规任务异常终态/漏键兜底
  const mixedStat = mkBaseStat('复兴纪元488年-5月-22日', {
    loc: '翼民圣国-栖羽城',
    storyNode: {
      进行中: {
        id: 'arc_s2act',
        标题: '风暴中的灯塔',
        等级: 'B',
        阶段: '变局',
        季数: 2,
        地点: '栖羽城',
        更新日: '复兴纪元488年-5月-22日',
        主角: { 姓名: '诺西娅', 来源: '原创', 身份: '翼民旅人', 执念: '追寻自由', 印象: '默契' },
        现状: '正在应对新风波',
        纪要: ['起势已过'],
        分道: false,
      },
      已完结: [
        { id: 'arc_s1done', 标题: '倾覆天空的孤翼', 主角名: '诺西娅', 来源: '原创', 季数: 1, 地点: '翼民圣国', 结局: '破晓改写星盘', 结案日: '复兴纪元488年-5月-22日', 结案消息数: 20 },
        { id: 'arc_s3done', 标题: '群山尽头的誓约', 主角名: '罗兰', 来源: '原创', 季数: 3, 地点: '银湾城', 结局: '三季收官各自远行', 结案日: '复兴纪元488年-5月-18日', 结案消息数: 10 },
      ],
    },
    diary: [
      // idx 0: 第一季已完结但老存档仍写「进行中」
      { 任务id: 'arc_s1done', 标题: '倾覆天空的孤翼', 类别: '剧情任务', 区域: '翼民圣国', 日期: '复兴纪元488年-5月-22日', 结局: '进行中', 心情: '乖巧又礼貌', 正文: '起势记录。', 续篇: [{ 日期: '复兴纪元488年-5月-22日', 标签: '终局', 心情: '斯文又痛快', 正文: '破晓完成了改写。', 附注: '下次再掀更大的台！' }] },
      // idx 1: 第三季已完结但老存档仍写「进行中」
      { 任务id: 'arc_s3done', 标题: '群山尽头的誓约', 类别: '剧情任务', 区域: '银湾城', 日期: '复兴纪元488年-5月-18日', 结局: '进行中', 心情: '释然', 正文: '终章旅程。' },
      // idx 2: 第二季进行中但主篇误写「完成」
      { 任务id: 'arc_s2act', 标题: '风暴中的灯塔', 类别: '剧情任务', 区域: '栖羽城', 日期: '复兴纪元488年-5月-22日', 结局: '完成', 心情: '紧张', 正文: '初抵灯塔。' },
      // idx 3: 传统非 storyArc 剧情任务，不应被打季数标
      { 任务id: 'legacy_story_1', 标题: '旧王陵的遗嘱', 类别: '剧情任务', 区域: '银湾城', 日期: '复兴纪元488年-5月-10日', 结局: '完成', 心情: '沉稳', 正文: '传统剧情任务。' },
      // idx 4: 常规主线无回执老档，末条续篇标签「失败」
      { 任务id: 'loc_fail_1', 标题: '断桥护运', 类别: '本地主线', 区域: '银湾城', 日期: '复兴纪元488年-5月-11日', 结局: '进行中', 心情: '紧绷', 正文: '出发护运。', 续篇: [{ 日期: '复兴纪元488年-5月-12日', 标签: '失败', 心情: '懊恼', 正文: '货物被劫，委托失败。' }] },
      // idx 5: 常规主线无回执老档，末条续篇标签「折损结案」
      { 任务id: 'loc_deg_1', 标题: '矿坑排险', 类别: '本地主线', 区域: '银湾城', 日期: '复兴纪元488年-5月-13日', 结局: '进行中', 心情: '谨慎', 正文: '下矿探查。', 续篇: [{ 日期: '复兴纪元488年-5月-14日', 标签: '折损结案', 心情: '遗憾', 正文: '勉强保住主巷但丢了样本。' }] },
      // idx 6: 常规主线缺「结局」键但续篇已「结案」
      { 任务id: 'loc_nokey_1', 标题: '风车修缮', 类别: '本地主线', 区域: '风车镇', 日期: '复兴纪元488年-5月-15日', 心情: '轻松', 正文: '开工修缮。', 续篇: [{ 日期: '复兴纪元488年-5月-16日', 标签: '结案', 心情: '舒畅', 正文: '修好交付。' }] },
      // idx 7: 常规主线缺「结局」键且无终结信号，保持空
      { 任务id: 'loc_empty_1', 标题: '集市失窃线索', 类别: '本地主线', 区域: '风车镇', 日期: '复兴纪元488年-5月-17日', 心情: '好奇', 正文: '刚查到第一条线索。' },
    ],
  });

  const st = readState(mixedStat);
  const entries = st.questBoard.diaryEntries;
  assert.equal(entries[0].outcome, '完成', '第一季已完结老档主篇「进行中」必须自动纠偏为「完成」');
  assert.deepEqual(entries[0].storyArcMeta, { status: 'completed', season: 1, isFinalSeason: false });
  assert.deepEqual(diaryOutcomeMeta(entries[0].outcome, entries[0].storyArcMeta, { compactSeason: true }), { cls: 'is-done', text: '第一季完结' });
  assert.equal(entries[1].outcome, '完成');
  assert.deepEqual(diaryOutcomeMeta(entries[1].outcome, entries[1].storyArcMeta, { compactSeason: true }), { cls: 'is-done', text: '第三季收官' });
  assert.equal(entries[2].outcome, '进行中', '进行中篇章主篇误填「完成」必须统一纠偏为「进行中」');
  assert.deepEqual(diaryOutcomeMeta(entries[2].outcome, entries[2].storyArcMeta, { compactSeason: true }), { cls: 'is-done', text: '第二季进行中' });
  assert.deepEqual(diaryOutcomeMeta(entries[2].outcome, entries[2].storyArcMeta, { compactSeason: false }), { cls: 'is-done', text: '进行中' });
  assert.equal(entries[3].storyArcMeta, null, '未命中 storyArc 的传统剧情任务不得挂载季数元信息');
  assert.deepEqual(diaryOutcomeMeta(entries[3].outcome, entries[3].storyArcMeta, { compactSeason: true }), { cls: 'is-done', text: '完成' });
  assert.equal(entries[4].outcome, '失败', '常规老档续篇标签「失败」不得卡在进行中或洗绿');
  assert.equal(diaryOutcomeMeta(entries[4].outcome).cls, 'is-failed');
  assert.equal(entries[5].outcome, '折损完成', '常规老档续篇标签「折损结案」不得被洗绿为完成');
  assert.equal(diaryOutcomeMeta(entries[5].outcome).cls, 'is-degraded');
  assert.equal(entries[6].outcome, '完成', '常规老档缺结局键但有结案续篇应纠偏为完成');
  assert.equal(entries[7].outcome, '', '无终结信号的缺结局键日记应保持原空值');

  // 1b) 渲染层验证：目录中文数字季数火漆章 + 正文暖金季数胶囊
  const doc = createMiniDom();
  doc.createTextNode = (t) => ({ nodeType: 3, textContent: String(t ?? ''), get innerHTML() { return this.textContent; } });
  const prevDoc = globalThis.document;
  globalThis.document = doc;
  const collectText = (node) => {
    if (!node) return '';
    if (typeof node === 'string') return node;
    const own = node.textContent || '';
    const kids = (node.children || []).map(collectText).join(' ');
    return `${own} ${kids}`;
  };
  try {
    const viewS1 = renderDiaryView(st.questBoard, { selectedIndex: 0, compact: false });
    const txtS1 = collectText(viewS1);
    assert.match(txtS1, /第一季完结/);
    assert.match(txtS1, /第二季进行中/);
    assert.match(txtS1, /第三季收官/);
    assert.match(txtS1, /剧情篇章 · 第一季/);

    const viewS3 = renderDiaryView(st.questBoard, { selectedIndex: 1, compact: false });
    assert.match(collectText(viewS3), /剧情篇章 · 第三季·收官/);
  } finally {
    globalThis.document = prevDoc;
  }

  // 2) 跨季 arc_cur 占位符防串页（前端 + 世界书双端验证）
  const arcCurStat = mkBaseStat('复兴纪元489年-8月-10日', {
    loc: '银湾城',
    storyNode: {
      进行中: {
        id: 'arc_cur',
        标题: '盐仓旧账·续',
        等级: 'B',
        阶段: '起势',
        季数: 2,
        地点: '银湾城',
        更新日: '复兴纪元489年-8月-10日',
        主角: { 姓名: '罗兰', 来源: '原创', 身份: '巡查官', 执念: '追查余党', 印象: '信任' },
        现状: '新季刚开，尚未建第2季日记',
        纪要: [],
        分道: false,
      },
      已完结: [
        { id: 'arc_cur', 标题: '盐仓旧账', 主角名: '罗兰', 来源: '原创', 季数: 1, 地点: '盐霜镇', 结局: '旧账结清', 结案日: '复兴纪元488年-5月-1日', 结案消息数: 10 },
      ],
    },
    diary: [
      { 任务id: 'arc_cur', 标题: '盐仓旧账', 类别: '剧情任务', 区域: '盐霜镇', 日期: '复兴纪元488年-5月-1日', 结局: '进行中', 心情: '沉着', 正文: '第一季日记。' },
    ],
  });
  const arcCurState = readState(arcCurStat);
  assert.equal(arcCurState.questBoard.storyArc.active.diaryIndex, -1, 'arc_cur 同名占位符不得穿透 excludeTitles 抢走第一季旧日记');
  assert.equal(arcCurState.questBoard.diaryEntries[0].storyArcMeta?.status, 'completed');
  assert.equal(arcCurState.questBoard.diaryEntries[0].storyArcMeta?.season, 1);
  const arcCurUpd = renderEjs(arcCurStat, { source: updateSrc, chat: mkChat(4, '继续追查盐仓旧账') });
  assert.doesNotMatch(arcCurUpd, /日记续写索引：0/, '世界书侧同样不得将 arc_cur 第2季误挂到第1季日记索引 0');

  // 3) 世界书动态 replace/insert 同步主篇结局回归（终局/自然收束/缺键老档/起势零增量/常规主线）
  const mkStageUpdStat = (stage, diaryItem, pendingWrap = false) => mkBaseStat('复兴纪元488年-5月-22日', {
    loc: '栖羽城',
    storyNode: {
      进行中: {
        id: 'arc_sync1',
        标题: '倾覆天空的孤翼',
        等级: 'B',
        阶段: stage,
        季数: 1,
        地点: '栖羽城',
        更新日: '复兴纪元488年-5月-22日',
        主角: { 姓名: '诺西娅', 来源: '原创', 身份: '翼民旅人', 执念: '破除枷锁', 印象: '信任' },
        现状: '冰封炉前最终抉择',
        纪要: ['起势', '变局'],
        分道: false,
        待收束: pendingWrap,
      },
    },
    diary: [diaryItem],
  });

  const climaxReplaceUpd = renderEjs(
    mkStageUpdStat('终局', { 任务id: 'arc_sync1', 标题: '倾覆天空的孤翼', 类别: '剧情任务', 区域: '栖羽城', 日期: '复兴纪元488年-5月-20日', 结局: '进行中', 心情: '紧张', 正文: '起势。' }),
    { source: updateSrc, chat: mkChat(4, '与诺西娅改写星盘') },
  );
  assert.match(climaxReplaceUpd, /落幕同轮同步 replace \/事件\/任务情报板\/任务日记\/0\/结局 为最终结局/);
  assert.match(climaxReplaceUpd, /中途先建写 `进行中`/);

  const climaxInsertUpd = renderEjs(
    mkStageUpdStat('终局', { 任务id: 'arc_sync1', 标题: '倾覆天空的孤翼', 类别: '剧情任务', 区域: '栖羽城', 日期: '复兴纪元488年-5月-20日', 终局: '进行中', 心情: '紧张', 正文: '缺结局键旧主篇。' }),
    { source: updateSrc, chat: mkChat(4, '与诺西娅改写星盘') },
  );
  assert.match(climaxInsertUpd, /落幕同轮同步 insert \/事件\/任务情报板\/任务日记\/0\/结局 为最终结局/, '缺结局键旧主篇必须使用 insert 而非 replace');

  const midStageUpd = renderEjs(
    mkStageUpdStat('变局', { 任务id: 'arc_sync1', 标题: '倾覆天空的孤翼', 类别: '剧情任务', 区域: '栖羽城', 日期: '复兴纪元488年-5月-20日', 结局: '进行中', 心情: '紧张', 正文: '起势。' }),
    { source: updateSrc, chat: mkChat(4, '与诺西娅继续调查') },
  );
  assert.doesNotMatch(midStageUpd, /落幕同轮同步/, '起势与变局阶段不得提前注入落幕改结局指令');

  const wrapUpd = renderEjs(
    mkStageUpdStat('变局', { 任务id: 'arc_sync1', 标题: '倾覆天空的孤翼', 类别: '剧情任务', 区域: '栖羽城', 日期: '复兴纪元488年-5月-20日', 结局: '进行中', 心情: '紧张', 正文: '起势。' }, true),
    { source: updateSrc, chat: mkChat(4, '自然告别') },
  );
  assert.match(wrapUpd, /日记续写索引：0[\s\S]*落幕同轮同步 replace \/事件\/任务情报板\/任务日记\/0\/结局 为最终结局/, '自然收束分道轮若有主篇也应提示续写并同步结局');

  const regularOngoingStat = mkBaseStat('复兴纪元488年-5月-22日', {
    loc: '栖羽城',
    formal: { '石窟暗账调查': { 状态: '进行中', 进展: '已查到线索' } },
    boardList: [
      { id: 'loc_sync1', 类别: '本地主线', 等级: 'C', 标题: '石窟暗账调查', 方式: '调查', 摘要: '追查暗账', 真相: '【悬疑反转】[核实真伪] 暗账另有经手人', 预期收益: ['优良密账本×1', '普通密封袋×1', '2500帝冕币'] },
    ],
    diary: [
      { 任务id: 'loc_sync1', 标题: '石窟暗账调查', 类别: '本地主线', 区域: '栖羽城', 日期: '复兴纪元488年-5月-21日', 结局: '进行中', 心情: '警觉', 正文: '中途发现反转先记一笔。' },
    ],
  });
  const regularUpd = renderEjs(regularOngoingStat, { source: updateSrc, chat: mkChat(4, '交出暗账结案') });
  assert.match(regularUpd, /结案时同步 replace \/事件\/任务情报板\/任务日记\/0\/结局/);

  // 4) #030 一审回归补强：A-1（双 arc_cur 完全同名防串季/防倒挂）、A-2（Round 1a/1b 跨真实 ID 互斥）、A-3（失手异常终态）、A-5（常规缺结局键 insert）
  assert.doesNotMatch(climaxInsertUpd, /replace \/事件\/任务情报板\/任务日记\/0\/结局/, '缺结局键旧主篇不得同时输出 replace');

  const sameNameArcCurStat = mkBaseStat('复兴纪元489年-8月-10日', {
    loc: '银湾城',
    storyNode: {
      进行中: {
        id: 'arc_cur', 标题: '盐仓旧账', 等级: 'B', 阶段: '起势', 季数: 2, 地点: '银湾城', 更新日: '复兴纪元489年-8月-10日',
        主角: { 姓名: '罗兰', 来源: '原创', 身份: '巡查官', 执念: '追查余党', 印象: '信任' }, 现状: '尚未建第2季日记', 纪要: [], 分道: false,
      },
      已完结: [
        { id: 'arc_cur', 标题: '盐仓旧账', 主角名: '罗兰', 来源: '原创', 季数: 1, 地点: '盐霜镇', 结局: '旧账结清', 结案日: '复兴纪元488年-5月-1日', 结案消息数: 10 },
      ],
    },
    diary: [
      { 任务id: 'arc_cur', 标题: '盐仓旧账', 类别: '剧情任务', 区域: '盐霜镇', 日期: '复兴纪元488年-5月-1日', 结局: '完成', 心情: '释然', 正文: '第一季已完结日记。' },
    ],
  });
  const sameNameBefore = readState(sameNameArcCurStat);
  assert.equal(sameNameBefore.questBoard.storyArc.active.diaryIndex, -1, '双 arc_cur 同名且新季未建日记时不得误挂前季已完结日记');
  assert.doesNotMatch(renderEjs(sameNameArcCurStat, { source: ejsSource, chat: mkChat(4, '查盐仓') }), /日记续写索引：0/, 'all 模式下双 arc_cur 同名同样不得串挂旧日记');
  sameNameArcCurStat.事件.任务情报板.任务日记.push({
    任务id: 'arc_cur', 标题: '盐仓旧账', 类别: '剧情任务', 区域: '银湾城', 日期: '复兴纪元489年-8月-10日', 结局: '进行中', 心情: '警觉', 正文: '第二季新建日记。',
  });
  const sameNameAfter = readState(sameNameArcCurStat);
  assert.equal(sameNameAfter.questBoard.storyArc.active.diaryIndex, 1, '双 arc_cur 同名且新季已建日记时应优先命中进行中/最新项而非 list[0]');
  assert.equal(sameNameAfter.questBoard.diaryEntries[0].storyArcMeta?.season, 1);
  assert.equal(sameNameAfter.questBoard.diaryEntries[1].storyArcMeta?.season, 2);

  // A-2：前季无日记且缺 ID/不同 ID，后季带真实 arc_2222 且两季同名时，前季不得抢走后季日记
  const crossIdMutexStat = mkBaseStat('复兴纪元490年-1月-10日', {
    loc: '银湾城',
    storyNode: {
      已完结: [
        { id: 'arc_1111', 标题: '孤帆旧梦', 主角名: '罗兰', 来源: '原创', 季数: 1, 地点: '盐霜镇', 结局: '初段落幕', 结案日: '复兴纪元488年-1月-1日', 结案消息数: 5 },
        { id: 'arc_2222', 标题: '孤帆旧梦', 主角名: '罗兰', 来源: '原创', 季数: 2, 地点: '银湾城', 结局: '次季落幕', 结案日: '复兴纪元489年-6月-1日', 结案消息数: 15 },
      ],
    },
    diary: [
      { 任务id: 'arc_2222', 标题: '孤帆旧梦', 类别: '剧情任务', 区域: '银湾城', 日期: '复兴纪元489年-6月-1日', 结局: '进行中', 心情: '坚定', 正文: '第二季日记。' },
    ],
  });
  const crossIdState = readState(crossIdMutexStat);
  assert.deepEqual(crossIdState.questBoard.diaryEntries[0].storyArcMeta, { status: 'completed', season: 2, isFinalSeason: false }, 'Round 1a 必须先完成真实 ID 认领，避免前季抢占后季同名日记');

  // A-3：active 异常终态「失手」与「折损完成」保护
  const activeAbnormalStat = mkBaseStat('复兴纪元488年-5月-22日', {
    loc: '栖羽城',
    storyNode: {
      进行中: {
        id: 'arc_ab1', 标题: '迷雾断桥', 等级: 'B', 阶段: '变局', 季数: 1, 地点: '栖羽城', 更新日: '复兴纪元488年-5月-22日',
        主角: { 姓名: '诺西娅', 来源: '原创', 身份: '旅人', 执念: '守桥', 印象: '默契' }, 现状: '失手撤退', 纪要: [], 分道: false,
      },
    },
    diary: [
      { 任务id: 'arc_ab1', 标题: '迷雾断桥', 类别: '剧情任务', 区域: '栖羽城', 日期: '复兴纪元488年-5月-22日', 结局: '失手', 心情: '懊恼', 正文: '一时失手。' },
    ],
  });
  const abEntry = readState(activeAbnormalStat).questBoard.diaryEntries[0];
  assert.equal(abEntry.outcome, '失手', 'active 主篇显式异常终态「失手」不得被洗回进行中');
  assert.deepEqual(diaryOutcomeMeta(abEntry.outcome, abEntry.storyArcMeta, { compactSeason: true }), { cls: 'is-failed', text: '第一季失败' });

  // A-5：常规在板任务旧日记缺「结局」键（且无「终局」键）应输出 insert .../结局
  const regularMissingKeyStat = mkBaseStat('复兴纪元488年-5月-22日', {
    loc: '栖羽城',
    formal: { '石窟暗账调查': { 状态: '进行中', 进展: '已查到线索' } },
    boardList: [
      { id: 'loc_sync2', 类别: '本地主线', 等级: 'C', 标题: '石窟暗账调查', 方式: '调查', 摘要: '追查暗账', 真相: '【悬疑反转】[核实真伪] 暗账另有经手人', 预期收益: ['优良密账本×1', '普通密封袋×1', '2500帝冕币'] },
    ],
    diary: [
      { 任务id: 'loc_sync2', 标题: '石窟暗账调查', 类别: '本地主线', 区域: '栖羽城', 日期: '复兴纪元488年-5月-21日', 心情: '警觉', 正文: '缺结局键旧主篇。' },
    ],
  });
  const regularMissingKeyUpd = renderEjs(regularMissingKeyStat, { source: updateSrc, chat: mkChat(4, '结案') });
  assert.match(regularMissingKeyUpd, /结案时同步 insert \/事件\/任务情报板\/任务日记\/0\/结局/);
  assert.doesNotMatch(regularMissingKeyUpd, /结案时同步 replace \/事件\/任务情报板\/任务日记\/0\/结局/);
});

test('剧情篇章礼让透明提示：readStoryArcState 透出 3 类礼让源 + 启幕台/待启幕/待重逢/进行中 4 处显式提示', async () => {
  const { renderStoryBanner } = await import('../../src/ui/storyBanner.js');
  const { ui } = await import('../../src/ui/panelStore.js');

  // 1) 三种礼让来源的纯只读状态透出（原版主线事件 / 100 档羁绊终章 / qa_event_hooks）
  const mainEvStat = {
    世界: { 地点: '瓦伦蒂亚', 时间: '复兴纪元488年-6月-5日' },
    事件: { 开启: true, 结束: false, 标题: '无尽城大冒险！', 任务情报板: {} },
  };
  const saMain = readStoryArcState(mainEvStat, { chatCount: 10 });
  assert.equal(saMain.yielding, true);
  assert.equal(saMain.yieldInfo.kind, 'mainEvent');
  assert.equal(saMain.yieldInfo.label, '主线事件「无尽城大冒险！」');
  assert.match(saMain.yieldInfo.checkHint, /检查原版事件状态/);
  assert.equal(mainEvStat['事件']['开启'], true, '纯只读不得修改 stat_data.事件');

  const finishedEvStat = {
    世界: { 地点: '瓦伦蒂亚', 时间: '复兴纪元488年-6月-5日' },
    事件: { 开启: true, 结束: true, 标题: '无尽城大冒险！', 任务情报板: {} },
  };
  assert.equal(readStoryArcState(finishedEvStat, { chatCount: 10 }).yielding, false);

  const bond100Stat = {
    世界: { 地点: '瓦伦蒂亚', 时间: '复兴纪元488年-6月-5日' },
    事件: {
      任务情报板: {
        羁绊: { 进行中: { 角色: '芙蕾雅', 档位: 100, 标题: '星海誓约', 阶段: '终局', 开启日: '复兴纪元488年-6月-1日' } },
      },
    },
  };
  const saBond = readStoryArcState(bond100Stat, { chatCount: 10 });
  assert.equal(saBond.yielding, true);
  assert.equal(saBond.yieldInfo.kind, 'bond100');
  assert.match(saBond.yieldInfo.label, /芙蕾雅.*100 档羁绊终章/);

  const hookYieldStat = {
    世界: { 地点: '瓦伦蒂亚', 时间: '复兴纪元488年-6月-5日' },
    事件: { 任务情报板: {} },
  };
  const saHook = readStoryArcState(hookYieldStat, {
    chatCount: 10,
    eventHooks: { ext_chain_1: { active: true, title: '赤焰秘境', story: { yield: true } } },
  });
  assert.equal(saHook.yielding, true);
  assert.equal(saHook.yieldInfo.kind, 'eventHook');
  assert.equal(saHook.yieldInfo.label, '事件链「赤焰秘境」');

  // 2) 四类视图 DOM 渲染验证：启幕台预约前 / 待启幕卡片 / 待重逢卡片 / 进行中卡片
  const doc = createMiniDom();
  doc.createTextNode = (t) => ({ nodeType: 3, textContent: String(t ?? ''), get innerHTML() { return this.textContent; } });
  const prevDoc = globalThis.document;
  const prevLauncher = ui.storyLauncherOpen;
  const prevExpanded = ui.storyExpanded;
  globalThis.document = doc;
  try {
    // 2a) 启幕台预约前（idle + launcher 展开）
    ui.storyLauncherOpen = true;
    const launcherHtml = renderStoryBanner(saMain).innerHTML || '';
    assert.match(launcherHtml, /qh-story-status-pill is-yield/);
    assert.match(launcherHtml, /qh-story-yield-note[^>]*>(?:<div>)?当前正礼让主线事件「无尽城大冒险！」，现在预约将待该事件结束后自动启幕；若已离开该事件请检查原版事件状态/);

    // 2b) 待启幕卡片
    ui.storyLauncherOpen = false;
    const pendStat = {
      世界: { 地点: '瓦伦蒂亚', 时间: '复兴纪元488年-6月-5日' },
      事件: {
        开启: true,
        结束: false,
        标题: '无尽城大冒险！',
        任务情报板: { 剧情: { 待开启: { 角色名: '艾琳', 来源: '原创', 题材: '古堡迷案', 消息数: 8 } } },
      },
    };
    const pendHtml = renderStoryBanner(readStoryArcState(pendStat, { chatCount: 10 })).innerHTML || '';
    assert.match(pendHtml, /qh-story-yield-note[^>]*>(?:<div>)?当前正礼让主线事件「无尽城大冒险！」，待该事件结束后自动启幕；若已离开该事件请检查原版事件状态/);

    // 2c) 待重逢卡片（擦肩过客已点开启篇章）
    const wakeStat = {
      世界: { 地点: '瓦伦蒂亚', 时间: '复兴纪元488年-6月-5日' },
      事件: {
        开启: true,
        结束: false,
        标题: '无尽城大冒险！',
        任务情报板: {
          剧情: {
            前兆: {
              id: 'om_y1', 形态: '擦肩', 标题: '雨巷折伞人', 等级: 'B', 地点: '瓦伦蒂亚',
              称呼: '撑黑伞的过客', 引子: '擦肩时留下一枚旧徽章。', 续接消息数: 9,
            },
          },
        },
      },
    };
    const wakeHtml = renderStoryBanner(readStoryArcState(wakeStat, { chatCount: 10 })).innerHTML || '';
    assert.match(wakeHtml, /qh-story-yield-note[^>]*>(?:<div>)?当前正礼让主线事件「无尽城大冒险！」，待该事件结束后自动重逢启幕；若已离开该事件请检查原版事件状态/);

    // 2d) 进行中卡片
    ui.storyExpanded = true;
    const actStat = {
      世界: { 地点: '瓦伦蒂亚', 时间: '复兴纪元488年-6月-5日' },
      事件: {
        开启: true,
        结束: false,
        标题: '无尽城大冒险！',
        任务情报板: {
          剧情: {
            进行中: {
              id: 'arc_y1', 标题: '锈铁港的断徽骑士', 等级: 'A', 阶段: '变局', 地点: '瓦伦蒂亚', 更新日: '复兴纪元488年-6月-5日',
              主角: { 姓名: '罗兰', 来源: '原创', 身份: '测绘师', 执念: '守密', 印象: '稳重' }, 现状: '暗流涌动', 纪要: [],
            },
          },
        },
      },
    };
    const actHtml = renderStoryBanner(readStoryArcState(actStat, { chatCount: 10 })).innerHTML || '';
    assert.match(actHtml, /qh-story-status-pill is-yield[^>]*>(?:<div>)?礼让中/);
    assert.match(actHtml, /qh-story-yield-note[^>]*>(?:<div>)?当前正礼让主线事件「无尽城大冒险！」，本篇章暂缓推进，待该事件结束后恢复；若已离开该事件请检查原版事件状态/);

    // 2e) bond100 礼让分流：展示「终章结束」且不附带检查原版事件提示
    ui.storyLauncherOpen = true;
    const bondHtml = renderStoryBanner(saBond).innerHTML || '';
    assert.match(bondHtml, /qh-story-yield-note[^>]*>(?:<div>)?当前正礼让「芙蕾雅」100 档羁绊终章，现在预约将待该终章结束后自动启幕/);
    assert.doesNotMatch(bondHtml, /检查原版事件状态/);

    // 2f) eventHook 礼让分流：展示「事件结束」且不附带检查原版事件提示
    const hookHtml = renderStoryBanner(saHook).innerHTML || '';
    assert.match(hookHtml, /qh-story-yield-note[^>]*>(?:<div>)?当前正礼让事件链「赤焰秘境」，现在预约将待该事件结束后自动启幕/);
    assert.doesNotMatch(hookHtml, /检查原版事件状态/);
  } finally {
    ui.storyLauncherOpen = prevLauncher;
    ui.storyExpanded = prevExpanded;
    globalThis.document = prevDoc;
  }
});
