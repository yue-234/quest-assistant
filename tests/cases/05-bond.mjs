import {
  test,
  assert,
  fs,
  path,
  __dirname,
  readPanelCss,
  readPanelSources,
  renderEjs,
  WORLDBOOK_VERSION,
  readState,
  hasPendingMaintenance,
  maintainQuestBoard,
  startBondQuestRequest,
  cancelBondQuestRequest,
  disableCharacterBond,
  restoreCharacterBond,
  removeDisabledBondCharacter,
  manualUnlockBond50,
  abandonActiveBondQuest,
  BOND_LOCK_KEY,
  BOND_MIN_AFFECTION_KEY,
  BOND_MIN_AFFECTION_DEFAULT,
  readBondLockEnabled,
  writeBondLockEnabled,
  normalizeBondMinAffection,
  readBondMinAffection,
  writeBondMinAffection,
  filterBondCharacters,
  readBondState,
  filterBondAffectionCommands,
  enforceBond50OnMvuEnded,
  clampPendingBond50Stat,
  computeBondMaintenance,
  renderDiaryView,
  renderBondView,
  patchBondViewInPlace,
  commit,
  assembleWorldbookSource,
  buildWorldbookJson,
} from '../helpers/env.mjs';

test('角色羁绊双层 50 单向硬锁：原地封顶防闪跳、放行下降/契约/外力/Hook豁免/破冰同轮与无锁模式', () => {
  // 1) 全局开关持久化
  const memStore = new Map();
  const readSt = (k) => memStore.get(k) || '';
  const writeSt = (k, v) => memStore.set(k, String(v));
  assert.equal(readBondLockEnabled(readSt), true, '默认开启全局 50 硬锁');
  writeBondLockEnabled(writeSt, false);
  assert.equal(readBondLockEnabled(readSt), false);
  assert.equal(memStore.get(BOND_LOCK_KEY), 'off');
  writeBondLockEnabled(writeSt, true);
  assert.equal(readBondLockEnabled(readSt), true);

  const baseVars = {
    stat_data: {
      关系列表: {
        艾拉: { 好感度: 47, 在场: true },
        莉亚: { 好感度: 50, 在场: true },
        米娜: { 好感度: 48, 在场: true },
        诺拉: { 好感度: 45, 在场: true },
        老友: { 好感度: 62, 在场: true },
        外链角色: { 好感度: 50, 在场: true },
      },
      事件: { 任务情报板: {} },
    },
  };

  // 2) 第一层 COMMAND_PARSED：47+6 封顶至 50（改为 +3），50+5 直接丢弃，50 下降 -8 放行，老存档 >50 放行，Hook bypass 放行
  const cmds = [
    { type: 'add', args: ['["关系列表"]["艾拉"]["好感度"]', '6'] },
    { type: 'add', args: ['["关系列表"]["莉亚"]["好感度"]', '5'] },
    { type: 'add', args: ['["关系列表"]["米娜"]["好感度"]', '-8'] },
    { type: 'set', args: ['["关系列表"]["老友"]["好感度"]', '68'] },
    { type: 'set', args: ['["关系列表"]["外链角色"]["好感度"]', '58'] },
  ];
  const hooks = {
    ext_arc: { active: true, title: '外链个人线', bond: { character: '外链角色', tier: 50, bypass50Lock: true } },
  };
  const res1 = filterBondAffectionCommands(baseVars, cmds, { bondLockEnabled: true, eventHooks: hooks });
  assert.equal(res1.modified, true);
  assert.deepEqual(res1.blockedChars.sort(), ['艾拉', '莉亚'].sort());
  // 艾拉 47 + 6 -> 改为 +3；莉亚 50 + 5 直接移除；米娜 -8 放行；老友与外链角色放行
  assert.equal(cmds.length, 4);
  assert.equal(cmds[0].args[1], '3', '47 + 6 应原地改写为 +3 刚好封顶 50');
  assert.equal(cmds[1].args[1], '-8', '好感下降 -8 必须放行，且前面 50+5 已被移除');
  assert.equal(cmds[2].args[1], '68', '原本 > 50 的老存档应放行');
  assert.equal(cmds[3].args[1], '58', 'bypass50Lock: true 角色应放行');

  // 3) 莉莉丝契约直冲 70、单轮外力暴涨 >= 65 与直冲 100、单引号/数组追加同轮破冰写入 解锁50、以及同批先加后减净值 <=50 均放行
  const specialCmds = [
    { type: 'set', args: ['["关系列表"]["米娜"]["命定契约"]', 'true'] },
    { type: 'set', args: ['["关系列表"]["米娜"]["好感度"]', '70'] },
    { type: 'set', args: ['["关系列表"]["诺拉"]["好感度"]', '65'] },
    { type: 'set', args: ['["关系列表"]["外链角色"]["好感度"]', '100'] },
    { type: 'insert', args: ['["事件"]["任务情报板"]["羁绊"]["解锁50"]', "'莉亚'"] },
    { type: 'add', args: ['["关系列表"]["莉亚"]["好感度"]', '4'] },
    { type: 'add', args: ['["关系列表"]["艾拉"]["好感度"]', '5'] },
    { type: 'add', args: ['["关系列表"]["艾拉"]["好感度"]', '-3'] },
  ];
  const res2 = filterBondAffectionCommands(baseVars, specialCmds, { bondLockEnabled: true });
  assert.equal(res2.modified, false, '契约直冲 70、外力 >=65、直冲 100、单引号解锁同轮升温与净值<=50先加后减都应放行');
  assert.equal(specialCmds.length, 8);
  assert.equal(specialCmds[3].args[1], '100');

  // 4) JSON Pointer 路径、三参 _.set(path, oldVal, newVal)、replace、以及整对象 set/insert_key/合并写入 均受 50 硬锁拦截
  const extraFormCmds = [
    { type: 'set', args: ['"/关系列表/艾拉/好感度"', '56'] },
    { type: 'set', args: ['["关系列表"]["莉亚"]["好感度"]', '50', '58'] },
    { type: 'replace', args: ['/关系列表/米娜/好感度', '55'] },
    { type: 'set', args: ['["关系列表"]["诺拉"]', JSON.stringify({ 好感度: 57, 在场: true })] },
    { type: 'insert', args: ['["关系列表"]', '"艾拉"', JSON.stringify({ 好感度: 55, 在场: true })] },
  ];
  const resExtra = filterBondAffectionCommands(baseVars, extraFormCmds, { bondLockEnabled: true });
  assert.equal(resExtra.modified, true);
  assert.equal(extraFormCmds[0].args[1], '50', 'JSON Pointer /关系列表/艾拉/好感度 必须封顶 50');
  assert.equal(extraFormCmds.some((c) => c.args[0].includes('莉亚')), false, '莉亚已 50 时三参 _.set(path, 50, 58) 应被丢弃');
  assert.equal(extraFormCmds.find((c) => c.args[0].includes('米娜')).args[1], '50', 'replace 命令同样封顶 50');
  assert.equal(JSON.parse(extraFormCmds.find((c) => c.args[0].includes('诺拉')).args[1])['好感度'], 50, '整对象 set 携带好感度必须封顶 50');
  assert.equal(JSON.parse(extraFormCmds.find((c) => c.type === 'insert').args[2])['好感度'], 50, '整对象 insert_key 携带好感度必须封顶 50');

  // 4b) 二参对象合并写入 好感度 同样受 50 硬锁拦截
  const mergeCmds = [
    { type: 'insert', args: ['["关系列表"]["艾拉"]', JSON.stringify({ 好感度: 55, 在场: true })] },
  ];
  const resMerge = filterBondAffectionCommands(baseVars, mergeCmds, { bondLockEnabled: true });
  assert.equal(resMerge.modified, true);
  assert.equal(JSON.parse(mergeCmds[0].args[1])['好感度'], 50);

  // 5) 关闭全局硬锁时完全不拦截
  const unlockedCmds = [{ type: 'set', args: ['["关系列表"]["莉亚"]["好感度"]', '56'] }];
  const resOff = filterBondAffectionCommands(baseVars, unlockedCmds, { bondLockEnabled: false });
  assert.equal(resOff.modified, false);
  assert.equal(unlockedCmds[0].args[1], '56');

  // 6) 第二层 VARIABLE_UPDATE_ENDED 兜底：拦截绕过 COMMAND_PARSED 的 51~64 常规溢出，放行老存档/外力 >=65/直冲 100/契约 >=70
  const beforeSd = {
    关系列表: {
      艾拉: { 好感度: 50 },
      魅惑对象: { 好感度: 40 },
      直冲百: { 好感度: 45 },
      契约对象: { 好感度: 45, 命定契约: false },
      老存档: { 好感度: 60 },
    },
    事件: { 任务情报板: {} },
  };
  const afterSd = {
    关系列表: {
      艾拉: { 好感度: 54 },
      魅惑对象: { 好感度: 68 },
      直冲百: { 好感度: 100 },
      契约对象: { 好感度: 70, 命定契约: true },
      老存档: { 好感度: 64 },
    },
    事件: { 任务情报板: {} },
  };
  const clampRes = enforceBond50OnMvuEnded(afterSd, beforeSd, { bondLockEnabled: true });
  assert.equal(clampRes.clamped, true);
  assert.deepEqual(clampRes.clampedChars, ['艾拉']);
  assert.equal(afterSd['关系列表']['艾拉']['好感度'], 50);
  assert.equal(afterSd['关系列表']['魅惑对象']['好感度'], 68);
  assert.equal(afterSd['关系列表']['直冲百']['好感度'], 100, '直冲 100 必须原值保留');
  assert.equal(afterSd['关系列表']['契约对象']['好感度'], 70);
  assert.equal(afterSd['关系列表']['老存档']['好感度'], 64);

  // 7) 第二层落盘兜底 clampPendingBond50Stat：未落盘副本（仍 54）时写回 50，已落盘（已是 50）时零写盘跳过
  const unpersisted = { 关系列表: { 艾拉: { 好感度: 54 }, 外力: { 好感度: 68 } }, 事件: { 任务情报板: {} } };
  const clampedCommit = clampPendingBond50Stat(unpersisted, ['艾拉', '外力'], { bondLockEnabled: true });
  assert.equal(clampedCommit.stat['关系列表']['艾拉']['好感度'], 50, '未落盘的 54 必须经 commit 钳回 50');
  assert.equal(clampedCommit.stat['关系列表']['外力']['好感度'], 68, '外力 >=65 不被钳回');
  assert.equal(clampPendingBond50Stat(clampedCommit.stat, ['艾拉'], { bondLockEnabled: true }).skip, true, '已落盘为 50 时必须跳过避免多余写盘');
});

test('角色羁绊状态机：跳级50、直冲100自动衔接与收束、Hook unlock50OnDone、间章动态延展与防误触关闭恢复', () => {
  const makeStat = (rel, bond = undefined, director = undefined) => {
    const board = { 区域: '风车镇', 区域键: '风车镇', 列表: [] };
    if (bond) board['羁绊'] = bond;
    if (director) board['导演状态'] = director;
    return {
      世界: { 地点: '风车镇', 时间: '复兴纪元488年-4月-16日' },
      关系列表: rel,
      事件: { 任务情报板: board },
    };
  };

  // 1) 老存档 / 外力直冲 70 自动记入 跳级50，直冲 100 优先 100 终章且保留可选 50 溯心入口
  const statJump = makeStat({
    莉亚: { 好感度: 72, 在场: true, 命定契约: true },
    硬控角色: { 好感度: 100, 在场: true },
  });
  assert.equal(hasPendingMaintenance(statJump, { chatCount: 10, bondLockEnabled: true }), true);
  const maintJump = maintainQuestBoard(statJump, { chatCount: 10, bondLockEnabled: true });
  assert.deepEqual(maintJump.stat['事件']['任务情报板']['羁绊']['跳级50'].sort(), ['硬控角色', '莉亚'].sort());

  const bondView1 = readBondState(maintJump.stat, { bondLockEnabled: true });
  const charLiya = bondView1.characters.find((c) => c.name === '莉亚');
  const char100 = bondView1.characters.find((c) => c.name === '硬控角色');
  assert.equal(charLiya.stage, 'skipped_50');
  assert.equal(charLiya.primaryAction.type, '溯心');
  assert.equal(char100.stage, 'ready_100', '直冲 100 应直接开放 100 终章篇而非倒车卡 50');
  assert.equal(char100.primaryAction.tier, 100);
  assert.equal(char100.secondaryAction.tier, 50, '尚未开 100 线前角落仍保留可选 50 溯心补完篇');

  // 一旦开启 100 终章线预约，自动收束 50 档（移入 解锁50、清出 跳级50），不再倒车
  const started100 = startBondQuestRequest(maintJump.stat, '硬控角色', 100, { chatCount: 10 });
  assert.equal(started100.stat['事件']['任务情报板']['羁绊']['解锁50'].includes('硬控角色'), true);
  assert.equal((started100.stat['事件']['任务情报板']['羁绊']['跳级50'] || []).includes('硬控角色'), false);
  assert.equal(started100.stat['事件']['任务情报板']['羁绊']['待开启']['档位'], 100);

  // 2) qa_event_hooks.bond.unlock50OnDone 生命周期：未开始 active=false 不误解锁；active=true 追踪，转 false 后自动解锁 50
  const statHook = makeStat({ 艾拉: { 好感度: 50, 在场: true } });
  const neverActiveHooks = {
    arc1: { active: false, title: '艾拉个人线', bond: { character: '艾拉', tier: 50, unlock50OnDone: true } },
  };
  assert.equal(computeBondMaintenance(statHook, { eventHooks: neverActiveHooks }).changed, false, '从未激活的 active:false 不得误解锁 50');

  const activeHooks = {
    arc1: { active: true, title: '艾拉个人线', bond: { character: '艾拉', tier: 50, unlock50OnDone: true } },
  };
  const trackedRes = maintainQuestBoard(statHook, { chatCount: 12, eventHooks: activeHooks });
  assert.equal(trackedRes.stat['事件']['任务情报板']['羁绊']['待完结Hook']['arc1'], '艾拉');

  // 2b) eventHooks 为 null（宿主变量未就绪或未传入）时绝不得把追踪中 Hook 误判为已完结并提前解锁 50
  assert.equal(hasPendingMaintenance(trackedRes.stat, { chatCount: 13, eventHooks: null }), false, 'eventHooks 为 null 时必须保持 待完结Hook 不误解锁');

  const doneHooks = {
    arc1: { active: false, title: '艾拉个人线', bond: { character: '艾拉', tier: 50, unlock50OnDone: true } },
  };
  const unlockedRes = maintainQuestBoard(trackedRes.stat, { chatCount: 14, eventHooks: doneHooks });
  assert.equal(unlockedRes.stat['事件']['任务情报板']['羁绊']['解锁50'].includes('艾拉'), true, 'Hook active 转为 false 完结时自动写入 解锁50');
  assert.equal(unlockedRes.stat['事件']['任务情报板']['羁绊']['待完结Hook'], undefined);

  // 2c) 50 溯心篇残留与结案 100 防倒车校验
  const leftover50 = makeStat(
    { 艾拉: { 好感度: 75, 在场: true } },
    { 解锁50: ['艾拉'], 进行中: { 角色: '艾拉', 档位: 50, 类型: '溯心', 标题: '残留溯心', 阶段: '收尾' } },
  );
  const cleanedLeftover = maintainQuestBoard(leftover50, { chatCount: 15 });
  assert.equal(cleanedLeftover.stat['事件']['任务情报板']['羁绊']['进行中'], undefined, '已入 解锁50 后残留的 50 溯心 进行中 必须自动清理');
  const blockedAfter100 = startBondQuestRequest(makeStat({ 艾拉: { 好感度: 100 } }, { 结案100: ['艾拉'] }), '艾拉', 50, { type: '溯心' });
  assert.ok(blockedAfter100.error, '已结案 100 的角色禁止倒车再开 50 溯心篇');

  // 3) 间章动态延展：50 线开启延至 +8 并顺延待引爆；50 线结案收束为 +2；100 线结案新开 +6 终章间章
  const lead = { 标题: '旧案', 类型: '假象余震', 引信: '徽章裂纹', 触发后消息数: '22', 过期消息数: '30' };
  const stat50Start = makeStat(
    { 艾拉: { 好感度: 50, 在场: true } },
    { 进行中: { 角色: '艾拉', 档位: 50, 类型: '破冰', 标题: '雨夜旧约', 阶段: '启幕' } },
    { 间章至消息数: 24, 待引爆: [lead] },
  );
  const ext50 = maintainQuestBoard(stat50Start, { chatCount: 20 });
  assert.equal(ext50.stat['事件']['任务情报板']['导演状态']['间章至消息数'], 28, '开启 50 线应动态延展间章至 20 + 8 = 28');
  assert.equal(ext50.stat['事件']['任务情报板']['导演状态']['待引爆'][0]['触发后消息数'], '28', '待引爆引信应顺延到新间章之后');
  assert.equal(ext50.stat['事件']['任务情报板']['羁绊']['进行中']['开启消息数'], 20);

  // 3b) AI 整块覆写 进行中 丢失 开启消息数 时，应继承旧锚点而不反复把间章无限续到 cur+8
  const rewritten50 = makeStat(
    { 艾拉: { 好感度: 50, 在场: true } },
    { 进行中: { 角色: '艾拉', 档位: 50, 类型: '破冰', 标题: '雨夜旧约', 阶段: '共历' } },
    { 间章至消息数: 28 },
  );
  const keepAnchor = maintainQuestBoard(rewritten50, { chatCount: 25, historyStats: [rewritten50, ext50.stat] });
  assert.equal(keepAnchor.stat['事件']['任务情报板']['羁绊']['进行中']['开启消息数'], 20, '应继承上一层开启消息数锚点');
  assert.equal(keepAnchor.stat['事件']['任务情报板']['导演状态']['间章至消息数'], 28, '不得重复将间章续延到 25+8=33');

  // 3c) 同轮剧情任务结案开启 +6 间章 + 50 线结案时，不得误把刚开的剧情间章收束为 +2
  const prevBoth = makeStat(
    { 艾拉: { 好感度: 50, 在场: true } },
    { 进行中: { 角色: '艾拉', 档位: 50, 类型: '破冰', 标题: '雨夜旧约', 阶段: '收尾', 开启消息数: 20 } },
    { 间章至消息数: 28 },
  );
  prevBoth['事件']['任务情报板']['列表'] = [
    { id: 'st1', 类别: '剧情任务', 等级: 'B', 标题: '古城迷雾', 方式: '委托', 预期收益: ['100Z'] },
  ];
  prevBoth['任务列表'] = { 古城迷雾: { 状态: '进行中' } };
  const curBoth = makeStat(
    { 艾拉: { 好感度: 54, 在场: true } },
    { 解锁50: ['艾拉'] },
    { 间章至消息数: 28 },
  );
  curBoth['事件']['任务情报板']['列表'] = [
    { id: 'st1', 类别: '剧情任务', 等级: 'B', 标题: '古城迷雾', 方式: '委托', 预期收益: ['100Z'] },
  ];
  curBoth['任务列表'] = { 古城迷雾: { 状态: '已完成' } };
  const bothMaint = maintainQuestBoard(curBoth, { chatCount: 26, historyStats: [curBoth, prevBoth] });
  assert.equal(bothMaint.stat['事件']['任务情报板']['导演状态']['间章至消息数'], 32, '同轮剧情结案刚开 26+6=32 间章，不得被 50 线结案误收束成 28');
  // 同楼重入及随后未改板普通回合（chatCount=28）均不得反复触发 50 wrap 砍短刚保护的剧情间章
  assert.equal(
    hasPendingMaintenance(bothMaint.stat, { chatCount: 26, historyStats: [bothMaint.stat, prevBoth] }),
    false,
    '同楼二次维护不得再触发 50 收束',
  );
  assert.equal(
    hasPendingMaintenance(bothMaint.stat, { chatCount: 28, historyStats: [bothMaint.stat, bothMaint.stat, prevBoth] }),
    false,
    '后续未改板普通回合不得跨楼回溯误砍剧情间章',
  );

  // 50 线结案收束间章至 curCount + 2（22 + 2 = 24 < 28）
  const stat50Done = makeStat(
    { 艾拉: { 好感度: 54, 在场: true } },
    { 解锁50: ['艾拉'] },
    { 间章至消息数: 28 },
  );
  const wrap50 = maintainQuestBoard(stat50Done, { chatCount: 22, historyStats: [stat50Done, ext50.stat] });
  assert.equal(wrap50.stat['事件']['任务情报板']['导演状态']['间章至消息数'], 24, '50 线结案应将过长间章收束为 22 + 2 = 24');
  assert.equal(hasPendingMaintenance(wrap50.stat, { chatCount: 22, historyStats: [wrap50.stat, ext50.stat] }), false, '50 结案同楼重入幂等');
  // 50 线结案间章到期（chatCount=24）即使期间未改板仍回溯到 ext50.stat，也只清理过期水印与间章，绝不续写假水印
  const expire50 = maintainQuestBoard(wrap50.stat, { chatCount: 24, historyStats: [wrap50.stat, ext50.stat] });
  assert.equal(expire50.stat['事件']['任务情报板']['导演状态'], undefined, '50 结案间章到期后应清理导演状态');
  assert.equal(expire50.stat['事件']['任务情报板']['羁绊']['已结算间章'], undefined, '50 结案到期后必须清掉 已结算间章 水印且不续写');

  // 100 线结案新开 +6 终章余韵间章，且后续未改板普通回合（chatCount=42）与到期楼层（chatCount=46）均绝不重开 +6 间章
  const stat100Prev = makeStat(
    { 艾拉: { 好感度: 100, 在场: true } },
    { 解锁50: ['艾拉'], 进行中: { 角色: '艾拉', 档位: 100, 类型: '终章', 标题: '晨光誓言', 阶段: '落定', 开启消息数: 30 } },
  );
  const stat100Done = makeStat(
    { 艾拉: { 好感度: 100, 在场: true } },
    { 解锁50: ['艾拉'], 结案100: ['艾拉'] },
  );
  const open100 = maintainQuestBoard(stat100Done, { chatCount: 40, historyStats: [stat100Done, stat100Prev] });
  assert.equal(open100.stat['事件']['任务情报板']['导演状态']['间章至消息数'], 46, '100 终章结案应新开 6 条消息终章余韵间章');
  assert.equal(
    hasPendingMaintenance(open100.stat, { chatCount: 42, historyStats: [open100.stat, open100.stat, stat100Prev] }),
    false,
    '100 结案后普通回合不得跨楼重触发 open 将间章顺延到 48',
  );
  const expire100 = maintainQuestBoard(open100.stat, { chatCount: 46, historyStats: [open100.stat, open100.stat, stat100Prev] });
  assert.equal(expire100.stat['事件']['任务情报板']['导演状态'], undefined, '100 终章间章到期后应自然结束，绝不再续 +6 到 52');
  assert.equal(expire100.stat['事件']['任务情报板']['羁绊']['已结算间章'], undefined, '100 终章间章到期后必须清掉 已结算间章 水印');

  // 4) 单角色 × 关闭（同步清进行中 + 收束 50 间章）与恢复 + 修改模式手动解 50 锁
  const disabledRes = disableCharacterBond(ext50.stat, '艾拉', { chatCount: 21 });
  assert.equal(disabledRes.stat['事件']['任务情报板']['羁绊']['已关闭'].includes('艾拉'), true);
  assert.equal(disabledRes.stat['事件']['任务情报板']['羁绊']['进行中'], undefined);
  assert.equal(disabledRes.stat['事件']['任务情报板']['导演状态']['间章至消息数'], 23);

  const restoredRes = restoreCharacterBond(disabledRes.stat, '艾拉');
  assert.equal(restoredRes.stat['事件']['任务情报板']['羁绊'], undefined, '全部为空时应自动移除 羁绊 节点保持零冗余');

  const unlockedMan = manualUnlockBond50(makeStat({ 艾拉: { 好感度: 50 } }), '艾拉');
  assert.equal(unlockedMan.stat['事件']['任务情报板']['羁绊']['解锁50'].includes('艾拉'), true);
  const cancelPend = cancelBondQuestRequest(started100.stat);
  assert.equal(cancelPend.stat['事件']['任务情报板']['羁绊']['待开启'], undefined);
  const abRes = abandonActiveBondQuest(ext50.stat, { chatCount: 21 });
  assert.equal(abRes.stat['事件']['任务情报板']['羁绊'], undefined);
});

test('冒险日记「角色附记」与羁绊页真实 DOM 渲染交互（PC双页 / 手机切换 / 二次确认关闭 / 折叠恢复）', () => {
  const prevDoc = globalThis.document;
  const makeNode = (tag) => {
    const attrs = new Map();
    const listeners = new Map();
    const clsSet = new Set();
    const node = {
      tagName: String(tag).toUpperCase(),
      children: [],
      textContent: '',
      value: '',
      disabled: false,
      hidden: false,
      classList: {
        add: (...xs) => xs.forEach((x) => clsSet.add(x)),
        remove: (...xs) => xs.forEach((x) => clsSet.delete(x)),
        contains: (x) => clsSet.has(x),
      },
      setAttribute(k, v) {
        attrs.set(k, String(v));
        if (k === 'class') {
          clsSet.clear();
          String(v).split(/\s+/).filter(Boolean).forEach((c) => clsSet.add(c));
        } else if (k === 'disabled') {
          node.disabled = true;
        } else if (k === 'hidden') {
          node.hidden = true;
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
      appendChild(c) { node.append(c); return c; },
      addEventListener(t, fn) {
        const arr = listeners.get(t) || [];
        arr.push(fn);
        listeners.set(t, arr);
      },
      click() {
        if (node.disabled) return;
        for (const fn of listeners.get('click') || []) fn({ target: node, currentTarget: node, preventDefault() {} });
      },
    };
    Object.defineProperty(node, 'className', {
      get: () => Array.from(clsSet).join(' '),
      set: (v) => { clsSet.clear(); String(v || '').split(/\s+/).filter(Boolean).forEach((c) => clsSet.add(c)); },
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
    const stat = {
      世界: { 地点: '风车镇', 时间: '复兴纪元488年-4月-16日' },
      关系列表: {
        艾拉: { 好感度: 50, 在场: true, 关系: '同行伙伴', 职业: '药剂学徒', 生命层级: '二层' },
        塞琳: { 好感度: 100, 在场: false, 关系: '挚友', 命定契约: true, 生命层级: '四层' },
        已关角色: { 好感度: 50, 在场: false },
      },
      事件: {
        任务情报板: {
          区域: '风车镇',
          列表: [],
          羁绊: { 已关闭: ['已关角色'] },
          任务日记: [
            {
              标题: '雨夜的药箱',
              类别: '角色羁绊',
              区域: '风车镇',
              日期: '复兴纪元488年-4月-15日',
              结局: '完成',
              心情: '踏实',
              正文: '陪艾拉找回了师父留下的旧手札，她没有再把担忧藏在心里。',
              角色附记: {
                角色: '艾拉',
                档位: 50,
                想法: '没想到他真的愿意听我把这些小事说完，没有催我也没有笑我。',
                态度: '愿意多信他几分，但各自的分寸还得慢慢处。',
              },
            },
          ],
        },
      },
    };
    const st = readState(stat, { bondLockEnabled: true });
    assert.equal(st.questBoard.diaryEntries[0].bondNote.character, '艾拉');
    assert.equal(st.questBoard.diaryEntries[0].bondNote.tier, 50);

    // 1) 冒险日记 DOM 渲染角色第一视角标识与内心评价便签
    const diaryTree = renderDiaryView(st.questBoard, { selectedIndex: 0, compact: false });
    const diaryText = collectText(diaryTree);
    assert.match(diaryText, /羁绊 · 艾拉视角/);
    assert.match(diaryText, /艾拉第一视角/);
    assert.match(diaryText, /50 破冰/);
    assert.match(diaryText, /艾拉 · 内心评价/);
    assert.match(diaryText, /复兴纪元488年-4月-15日/);
    assert.match(diaryText, /没想到他真的愿意听我把这些小事说完/);
    assert.match(diaryText, /关系定义/);
    assert.match(diaryText, /愿意多信他几分/);

    // 2) 羁绊页 PC 双页渲染：选中塞琳（直冲100），校验主/次按钮、二次确认关闭框、折叠恢复区
    let startedArgs = null;
    let confirmedDisable = '';
    let restoredName = '';
    const bondTree = renderBondView(st.questBoard, {
      selectedChar: '塞琳',
      compact: false,
      disabledOpen: true,
      confirmDisableChar: '塞琳',
      editMode: true,
      onStartBond: (name, tier, type, opts) => { startedArgs = { name, tier, type, opts }; },
      onConfirmDisable: (name) => { confirmedDisable = name; },
      onRestoreChar: (name) => { restoredName = name; },
    });
    const bondText = collectText(bondTree);
    assert.match(bondText, /开启专属任务/);
    assert.match(bondText, /仅预约（自行对话）/);
    assert.match(bondText, /先补演 50 溯心篇/);
    assert.match(bondText, /关闭后将不再触发「塞琳」的专属任务线，同时解除其 50 好感上限锁定，确定吗/);
    assert.match(bondText, /已关闭的角色线（1）/);

    const startBtn = findAll(bondTree, (n) => n.getAttribute?.('data-bond-start') === '塞琳:100:draft')[0];
    assert.ok(startBtn);
    startBtn.click();
    assert.equal(startedArgs.name, '塞琳');
    assert.equal(startedArgs.tier, 100);
    assert.equal(startedArgs.opts.appendDraft, true);

    const confirmBtn = findAll(bondTree, (n) => n.getAttribute?.('data-bond-confirm-disable') === '塞琳')[0];
    assert.ok(confirmBtn);
    confirmBtn.click();
    assert.equal(confirmedDisable, '塞琳');

    const restoreBtn = findAll(bondTree, (n) => n.getAttribute?.('data-bond-restore') === '已关角色')[0];
    assert.ok(restoreBtn);
    restoreBtn.click();
    assert.equal(restoredName, '已关角色');

    // 3) PC 端选中进行中角色且触发关闭确认时，左右两页只渲染 1 份确认框（绝不双弹）
    const activeStat = JSON.parse(JSON.stringify(stat));
    activeStat['事件']['任务情报板']['羁绊'] = {
      进行中: { 角色: '艾拉', 档位: 50, 类型: '破冰', 标题: '雨夜旧约', 阶段: '共历' },
    };
    const stAct = readState(activeStat, { bondLockEnabled: true });
    let reqDisable = '';
    let canceledDisable = false;
    const pcActTree = renderBondView(stAct.questBoard, {
      selectedChar: '艾拉',
      compact: false,
      confirmDisableChar: '艾拉',
      onRequestDisable: (n) => { reqDisable = n; },
      onCancelDisable: () => { canceledDisable = true; },
    });
    assert.equal(findAll(pcActTree, (n) => n.classList.contains('qh-bond-confirm')).length, 1, 'PC 双页选中同一进行中角色时只应出现 1 个二次确认框');
    const closeXBtn = findAll(pcActTree, (n) => n.classList.contains('qh-bond-close-x'))[0];
    closeXBtn.click();
    assert.equal(reqDisable, '艾拉');
    const cancelBtn = findAll(pcActTree, (n) => n.tagName === 'BUTTON' && collectText(n) === '取消')[0];
    cancelBtn.click();
    assert.equal(canceledDisable, true);

    // 4) 手机端 compact: true 列表 ↔ 详情切换（含返回列表回调）与 CSS 5 页签网格契约
    let mobileBacked = false;
    const mobileList = renderBondView(st.questBoard, { selectedChar: '塞琳', compact: true, mobileDetailOpen: false });
    assert.equal(findAll(mobileList, (n) => n.classList.contains('qh-bond-row')).length, 2, '手机列表页应渲染角色行');
    assert.equal(findAll(mobileList, (n) => n.classList.contains('qh-bond-detail')).length, 0, '手机列表页不渲染右页详情');
    const mobileDetail = renderBondView(st.questBoard, {
      selectedChar: '塞琳',
      compact: true,
      mobileDetailOpen: true,
      onBackMobileList: () => { mobileBacked = true; },
    });
    assert.equal(findAll(mobileDetail, (n) => n.classList.contains('qh-bond-detail')).length, 1, '手机详情页应渲染角色档案');
    const backBtn = findAll(mobileDetail, (n) => n.tagName === 'BUTTON' && collectText(n).includes('返回角色列表'))[0];
    assert.ok(backBtn);
    backBtn.click();
    assert.equal(mobileBacked, true);

    const panelCss = readPanelCss();
    assert.match(panelCss, /grid-template-columns:\s*repeat\(5,\s*minmax\(0,\s*1fr\)\)/, '手机端 5 页签必须采用 5 列等宽网格避免设置页签被裁切');
  } finally {
    globalThis.document = prevDoc;
  }
});

test('世界书 EJS 角色羁绊全链路：零闲置 +0 Token、间章轻引子直冲100优先、50/100 规则与在场角色附记防 OOC 回喂校准', () => {
  const wbJson = buildWorldbookJson(assembleWorldbookSource(), WORLDBOOK_VERSION);
  const plotSrc = wbJson.entries['0'].content;
  const updateSrc = wbJson.entries['1'].content;

  // 1) 零闲置严格 +0 Token：无进行中/无预约/非间章/无在场日记附记
  const idleStat = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-4月-16日' },
    关系列表: {
      艾拉: { 好感度: 50, 在场: true, 生命层级: '二层' },
      离场同伴: { 好感度: 80, 在场: false },
    },
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        更新日: '复兴纪元488年-4月-16日',
        列表: [
          { id: 'q1', 类别: '剧情任务', 等级: 'C', 标题: '风车失窃', 方式: '委托', 预期收益: ['200Z'] },
          { id: 'q2', 类别: '本地主线', 等级: 'D', 标题: '磨坊修缮', 方式: '委托', 预期收益: ['100Z'] },
          { id: 'q3', 类别: '支线任务', 等级: 'D', 标题: '送药', 方式: '委托', 预期收益: ['50Z'] },
          { id: 'q4', 类别: '支线任务', 等级: 'D', 标题: '寻猫', 方式: '委托', 预期收益: ['50Z'] },
        ],
        任务日记: [
          {
            标题: '旧日并肩',
            日期: '复兴纪元488年-4月-10日',
            正文: '与离场同伴共渡难关。',
            角色附记: { 角色: '离场同伴', 档位: 50, 想法: '值得托付后背。', 态度: '稳重的战友。' },
          },
        ],
      },
    },
  };
  const chat10 = Array.from({ length: 10 }, (_, i) => ({ is_user: i % 2 === 0, mes: '普通对话' }));
  const idlePlot = renderEjs(idleStat, { chat: chat10, source: plotSrc });
  const idleUpd = renderEjs(idleStat, { chat: chat10, source: updateSrc });
  assert.doesNotMatch(idlePlot, /角色羁绊|间章羁绊引子|同伴羁绊记忆/, '非间章无进行中且无在场附记时，剧情引导条不得注入任何羁绊内容');
  assert.doesNotMatch(idleUpd, /角色羁绊更新|角色附记/, '非间章无进行中时，变量更新条不得注入任何羁绊内容');

  // 2) 间章期多人达标：直冲 100 优先于 50 破冰，仅挑 1 位在场角色，且自动跳过已关闭与外部 Hook 接管角色
  const interludeStat = JSON.parse(JSON.stringify(idleStat));
  interludeStat['事件']['任务情报板']['导演状态'] = { 间章至消息数: 16 };
  interludeStat['关系列表']['塞琳'] = { 好感度: 100, 在场: true, 生命层级: '四层' };
  interludeStat['关系列表']['外链女'] = { 好感度: 100, 在场: true, 生命层级: '五层' };
  const cueHooks = {
    ext100: { active: true, title: '外链终章', bond: { character: '外链女', tier: 100 } },
  };
  const cuePlot = renderEjs(interludeStat, { chat: chat10, eventHooks: cueHooks, source: plotSrc });
  assert.match(cuePlot, /间章羁绊引子（塞琳｜100 终章前兆）/, '直冲 100 应跳过 50 直接给出 100 终章引子，且跳过外部 Hook 接管角色');
  assert.doesNotMatch(cuePlot, /间章羁绊引子（艾拉/, '同轮仅挑选最贴合的 1 位在场角色');

  // 3) 50 破冰进行中 + 在场角色日记附记防 OOC 双向校准（含 100 覆盖 50、好感跌破 30 回落校准、50 档升到 >=75 升温校准及 60 境界不误触）
  const active50Stat = JSON.parse(JSON.stringify(idleStat));
  active50Stat['关系列表']['艾拉'] = { 好感度: 50, 在场: true, 生命层级: '二层', 背景故事: '原背景。' };
  active50Stat['关系列表']['旧友'] = { 好感度: 20, 在场: true };
  active50Stat['关系列表']['挚友'] = { 好感度: 100, 在场: true };
  active50Stat['关系列表']['升温同伴'] = { 好感度: 82, 在场: true };
  active50Stat['关系列表']['常态同伴'] = { 好感度: 60, 在场: true };
  active50Stat['事件']['任务情报板']['羁绊'] = {
    进行中: { 角色: '艾拉', 档位: 50, 类型: '破冰', 标题: '雨夜旧约', 阶段: '共历', 摘要: '一起查清旧手札下落' },
  };
  active50Stat['事件']['任务情报板']['任务日记'] = [
    {
      标题: '旧友破冰',
      日期: '复兴纪元488年-4月-1日',
      正文: '曾经并肩。',
      角色附记: { 角色: '旧友', 档位: 50, 想法: '他其实挺讲义气的。', 态度: '初步信赖的朋友。' },
    },
    {
      标题: '挚友50篇',
      日期: '复兴纪元488年-4月-2日',
      正文: '初识破冰。',
      角色附记: { 角色: '挚友', 档位: 50, 想法: '旧的50想法。', 态度: '旧的50态度。' },
    },
    {
      标题: '挚友100终章',
      日期: '复兴纪元488年-4月-12日',
      正文: '终章定格。',
      角色附记: { 角色: '挚友', 档位: 100, 想法: '新的100终章想法。', 态度: '彼此托付终身的搭档。' },
    },
    {
      标题: '升温同伴50篇',
      日期: '复兴纪元488年-4月-3日',
      正文: '一起度过暴雨夜。',
      角色附记: { 角色: '升温同伴', 档位: 50, 想法: '有他在身边轻松了不少。', 态度: '默契不错的同伴。' },
    },
    {
      标题: '常态同伴50篇',
      日期: '复兴纪元488年-4月-4日',
      正文: '同路护送商队。',
      角色附记: { 角色: '常态同伴', 档位: 50, 想法: '办事可靠。', 态度: '能放心合作的熟人。' },
    },
    {
      标题: '离场角色日记',
      日期: '复兴纪元488年-4月-12日',
      正文: '离场同伴。',
      角色附记: { 角色: '离场同伴', 档位: 50, 想法: '不该被回喂的离场想法。', 态度: '离场态度。' },
    },
  ];
  const act50Plot = renderEjs(active50Stat, { chat: chat10, source: plotSrc });
  const act50Upd = renderEjs(active50Stat, { chat: chat10, source: updateSrc });
  assert.match(act50Plot, /角色羁绊线（艾拉｜50 破冰篇｜进行中）/);
  assert.match(act50Plot, /不得为了贴合「50 破冰」标签而回退态度或重新疏远/, '50 档引导必须明确保留既有关系温度不倒退');
  assert.match(act50Plot, /不套用常规委托骨架、微词条与 6 栏收益表/);
  assert.match(act50Plot, /2层→上限优良/, '应按角色实际生命层级算出精确品质上限');
  assert.match(act50Plot, /同伴羁绊记忆.*不用旧记录压低态度/);
  assert.match(act50Plot, /挚友（100终章｜复兴纪元488年-4月-12日）：内心评价「新的100终章想法。」｜对 <user> 关系定义「彼此托付终身的搭档。」/);
  assert.doesNotMatch(act50Plot, /旧的50想法/, '完成 100 后应仅回喂最新 1 条，不叠加旧 50 附记');
  assert.doesNotMatch(act50Plot, /不该被回喂的离场想法/, '离场角色附记严禁注入');
  assert.match(act50Plot, /旧友（50破冰｜复兴纪元488年-4月-1日）.*记录校准：当前好感度为 20/, '好感跌破 30 时必须附带回落校准');
  assert.match(act50Plot, /升温同伴（50破冰｜复兴纪元488年-4月-3日）.*记录校准：当前好感度已升到 82，本条仅作早期记忆参考，以当前亲密程度为准/, '50 档旧附记在好感升到 >=75 时必须附带升温校准防止拉冷');
  assert.doesNotMatch(act50Plot, /常态同伴（50破冰｜复兴纪元488年-4月-4日）.*记录校准/, '好感 60 在正常区间不应误触发校准');
  assert.match(act50Upd, /角色羁绊更新（艾拉｜50档）/);
  assert.match(act50Upd, /有角色羁绊启幕、推进或结案时按上方「角色羁绊更新」写入/, '同区域常规停留总指令必须放行羁绊更新');
  assert.match(act50Upd, /任务日记: 仅在角色「艾拉」的 50 档羁绊专属线正式结案时写入.*以「艾拉」本人第一人称静默写入 `\/事件\/任务情报板\/任务日记` 1 篇日记.*`类别`（写 `角色羁绊`）/);
  assert.doesNotMatch(act50Upd, /常规任务以 <user> 第一人称/, '纯羁绊轮必须命中 bond_only 而不是退化回 full 日记');
  assert.match(act50Upd, /不得保留 `<user>` 字面量/);
  assert.match(act50Upd, /角色附记:.*50 档关系定义按结案时的实际关系与角色原性格如实书写.*不得为了贴合 50 档数值而把已经亲近的角色写回疏离/);
  assert.doesNotMatch(act50Upd, /上限为初步信赖/, '不得写死 50 档态度天花板导致高亲密度角色降温');
  assert.match(act50Upd, /\/关系列表\/艾拉\/背景故事/);

  // 4) 100 终章进行中：屏蔽导演待引爆，不硬冻常规公告板，输出终章静默、命定契约解耦与行动笔记支持
  const active100Stat = JSON.parse(JSON.stringify(idleStat));
  active100Stat['事件']['任务情报板']['列表'] = []; // 空列表触发 init/refill 测试不硬冻
  active100Stat['事件']['任务情报板']['导演状态'] = {
    待引爆: [{ 标题: '旧案', 类型: '假象余震', 引信: '裂纹', 触发后消息数: '5', 过期消息数: '20' }],
  };
  active100Stat['事件']['任务情报板']['羁绊'] = {
    解锁50: ['艾拉'],
    进行中: { 角色: '艾拉', 档位: 100, 类型: '终章', 标题: '晨光誓言', 阶段: '代价与抉择' },
  };
  const act100Plot = renderEjs(active100Stat, { chat: chat10, source: plotSrc });
  const act100Upd = renderEjs(active100Stat, { chat: chat10, source: updateSrc });
  assert.match(act100Plot, /终章静默/);
  assert.match(act100Plot, /与原版「命定契约」解耦/);
  assert.match(act100Plot, /恋人、挚友、战友、死党、同盟或共担秘密的同道都可以.*不强求表白式誓言/);
  assert.doesNotMatch(act100Plot, /异常细节/, '100 终章进行中必须屏蔽导演伏笔引爆');
  assert.doesNotMatch(act100Upd, /除「因果引爆」按到期引信写入外/, '100 终章进行中时剧情追加不应保留因果引爆豁免前缀');
  assert.match(act100Upd, /战友、挚友、同盟或恋人都可以/);
  assert.match(act100Upd, /行动笔记对象[\s\S]*bond_艾拉/, '100 终章应复用行动笔记设施');
  assert.match(act100Upd, /结案100/);

  // 5) 语体反回潮断言：覆盖间章轻引子、50 破冰、100 终章及待开启预约态
  const pendStat = JSON.parse(JSON.stringify(idleStat));
  pendStat['事件']['任务情报板']['羁绊'] = { 待开启: { 角色: '艾拉', 档位: 50, 类型: '破冰', 消息数: 10 } };
  const pendPlot = renderEjs(pendStat, { chat: chat10, source: plotSrc });
  const pendUpd = renderEjs(pendStat, { chat: chat10, source: updateSrc });
  const bondBanRe = /玩家|掉宝表|灭门旧仇|天降血缘|空降反派|秒解|防死锁|甜宠|贴贴|死心塌地|未接茬|满配|情由|确已|落定|绝不擅自|须满足|须具体|当刻|往回写冷|强行降温|热络|升至|流水账|真切|凝练|自然定格|不要遗漏/;
  for (const [label, out] of [
    ['cuePlot', cuePlot],
    ['pendPlot', pendPlot],
    ['pendUpd', pendUpd],
    ['act50Plot', act50Plot],
    ['act50Upd', act50Upd],
    ['act100Plot', act100Plot],
    ['act100Upd', act100Upd],
  ]) {
    assert.doesNotMatch(out, bondBanRe, `${label} 不得出现古风、口语黑话或「玩家」指代回潮`);
  }
});

test('羁绊页防堆叠：本地好感门槛持久化、三视图一致口径、豁免/穿透筛选、僵尸关闭清理与懒渲染 DOM 交互', () => {
  // 1) 好感门槛偏好归一化与存储往返
  assert.equal(normalizeBondMinAffection(undefined), BOND_MIN_AFFECTION_DEFAULT);
  assert.equal(normalizeBondMinAffection(''), -100);
  assert.equal(normalizeBondMinAffection('abc'), -100);
  assert.equal(normalizeBondMinAffection(false), -100);
  assert.equal(normalizeBondMinAffection('-150'), -100);
  assert.equal(normalizeBondMinAffection('150'), 100);
  assert.equal(normalizeBondMinAffection('49.6'), 50);
  assert.equal(normalizeBondMinAffection(0), 0);

  const memStore = new Map();
  const readS = (k) => (memStore.has(k) ? memStore.get(k) : null);
  const writeS = (k, v) => memStore.set(k, String(v));
  assert.equal(readBondMinAffection(readS), -100);
  assert.equal(writeBondMinAffection(writeS, 40), 40);
  assert.equal(memStore.get(BOND_MIN_AFFECTION_KEY), '40');
  assert.equal(readBondMinAffection(readS), 40);
  assert.equal(readBondMinAffection(() => { throw new Error('denied'); }), -100);

  // 2) 全景角色样本：覆盖在场低好感、离场豁免(active/pending/hook_managed)、边界值50、普通已破冰/终章与僵尸已关闭
  const stat = {
    关系列表: {
      '在场新同伴': { 好感度: -20, 在场: true, 关系: '同行者', 职业: '游侠' },
      '在场召唤物': { 好感度: 0, 在场: true, 关系: '魔宠', 职业: '构装狼' },
      '在场高好感': { 好感度: 75, 在场: true, 关系: '挚友', 职业: '法师' },
      '离场进行中': { 好感度: 15, 在场: false, 关系: '旧识', 职业: '骑士' },
      '离场已预约': { 好感度: 20, 在场: false, 关系: '线索人', 职业: '密探' },
      '离场事件链': { 好感度: 55, 在场: false, 关系: '盟友', 职业: '祭司' },
      '离场刚好50': { 好感度: 50, 在场: false, 关系: '搭档', 职业: '猎人' },
      '离场已破冰60': { 好感度: 60, 在场: false, 关系: '伙伴', 职业: '学者' },
      '离场终章100': { 好感度: 100, 在场: false, 关系: '恋人', 职业: '剑士' },
      '离场边界49': { 好感度: 49, 在场: false, 关系: '熟人', 职业: '商人' },
      '老铁匠': { 好感度: 10, 在场: false, 关系: '店主', 职业: '铁匠' },
      '已关闭在表': { 好感度: 30, 在场: false, 关系: '路人', 职业: '卫兵' },
    },
    事件: {
      任务情报板: {
        羁绊: {
          解锁50: ['离场已破冰60', '离场终章100'],
          结案100: ['离场终章100'],
          已关闭: ['已关闭在表', '临时召唤狼'],
          进行中: { 角色: '离场进行中', 档位: 50, 类型: '破冰', 标题: '夜雨赴约', 阶段: '中段' },
          待开启: { 角色: '离场已预约', 档位: 50, 类型: '破冰' },
        },
      },
    },
  };
  const eventHooks = {
    priest_chain: { active: true, title: '圣堂往事', bond: { character: '离场事件链', tier: 50 } },
  };
  const bond = readBondState(stat, { eventHooks, bondLockEnabled: true });

  // 验证 disabledCharacters 的 inRelations 标记与 removeDisabledBondCharacter 清理
  const disInRel = bond.disabledCharacters.find((x) => x.name === '已关闭在表');
  const disMissing = bond.disabledCharacters.find((x) => x.name === '临时召唤狼');
  assert.equal(disInRel?.inRelations, true, '仍在关系列表的已关闭角色应标 inRelations=true');
  assert.equal(disMissing?.inRelations, false, '不在关系列表的残留已关闭名应标 inRelations=false');

  const rmRes = removeDisabledBondCharacter(stat, '临时召唤狼');
  assert.ok(rmRes.stat, 'removeDisabledBondCharacter 应返回更新后的 stat');
  assert.deepEqual(rmRes.stat['事件']['任务情报板']['羁绊']['已关闭'], ['已关闭在表'], '应仅移除指定僵尸名，保留其他已关闭角色');
  assert.deepEqual(removeDisabledBondCharacter(rmRes.stat, '临时召唤狼'), { skip: true }, '重复移除不存在名应返回 skip');
  assert.ok(removeDisabledBondCharacter(stat, '__proto__').error, 'removeDisabledBondCharacter 须拦截危险原型键');
  assert.ok(removeDisabledBondCharacter(stat, '  ').error, 'removeDisabledBondCharacter 须拦截空角色名');
  const onlyDisabledStat = { 事件: { 任务情报板: { 羁绊: { 已关闭: ['临时召唤狼'] } } } };
  const rmAllRes = removeDisabledBondCharacter(onlyDisabledStat, '临时召唤狼');
  assert.equal(Object.prototype.hasOwnProperty.call(rmAllRes.stat['事件']['任务情报板'], '羁绊'), false, '清空最后一项已关闭且无其他羁绊字段时应自动清理空羁绊键');

  // 3) filterBondCharacters 在门槛 50 下的三视图口径与豁免验证
  const fAll50 = filterBondCharacters(bond.characters, { viewMode: 'all', minAffection: 50 });
  const fPres50 = filterBondCharacters(bond.characters, { viewMode: 'present', minAffection: 50 });
  const fAway50 = filterBondCharacters(bond.characters, { viewMode: 'away', minAffection: 50 });

  assert.equal(fAll50.counts.all, fAll50.counts.present + fAll50.counts.away, '三视图人数须恒满足 全部 = 在场 + 离场可见');
  assert.equal(fAll50.counts.present, 3, '3 名在场角色（含好感 -20 与 0）须全部豁免门槛');
  assert.deepEqual(
    fAll50.hiddenList.map((c) => c.name),
    fAway50.hiddenList.map((c) => c.name),
    '全部与离场视图底部的隐藏抽屉名单必须完全一致',
  );
  assert.deepEqual(
    new Set(fAll50.hiddenList.map((c) => c.name)),
    new Set(['离场边界49', '老铁匠']),
    '离场 >=50 与 active/pending/hook_managed 豁免，仅 49 与 10 进入隐藏抽屉',
  );
  assert.equal(fPres50.hiddenList.length, 0, '在场视图不生成隐藏抽屉');
  assert.ok(fAll50.awayList.some((c) => c.name === '离场刚好50'), '门槛判定须包含边界值（好感度 >= X）');
  assert.ok(fAll50.awayList.some((c) => c.name === '离场进行中'), '进行中离场角色须豁免门槛');
  assert.ok(fAll50.awayList.some((c) => c.name === '离场已预约'), '已预约离场角色须豁免门槛');
  assert.ok(fAll50.awayList.some((c) => c.name === '离场事件链'), 'hook_managed 离场角色须豁免门槛');

  // 门槛拉高至 80：普通已破冰(60)遵循门槛进隐藏，终章(100)可见，hook_managed/active/pending 仍豁免
  const fAll80 = filterBondCharacters(bond.characters, { viewMode: 'all', minAffection: 80 });
  assert.equal(fAll80.belowThresholdNames.has('离场已破冰60'), true, '普通已破冰角色应遵循高门槛过滤');
  assert.equal(fAll80.belowThresholdNames.has('离场终章100'), false, '好感 100 角色在 80 门槛下可见');
  assert.equal(fAll80.belowThresholdNames.has('离场事件链'), false, '活跃 hook_managed 角色在高门槛下仍豁免');

  // 搜索穿透：门槛 80 下搜「铁匠」命中老铁匠且标记 belowThreshold，在场视图不串出离场项
  const fSearchAll = filterBondCharacters(bond.characters, { viewMode: 'all', minAffection: 80, query: '铁匠' });
  assert.deepEqual(fSearchAll.visibleChars.map((c) => c.name), ['老铁匠'], '全部视图搜索须直接穿透隐藏抽屉');
  assert.equal(fSearchAll.belowThresholdNames.has('老铁匠'), true);
  assert.equal(fSearchAll.hiddenList.length, 0, '搜索态不重复展示隐藏抽屉');
  const fSearchPresent = filterBondCharacters(bond.characters, { viewMode: 'present', minAffection: 80, query: '铁匠' });
  assert.equal(fSearchPresent.visibleChars.length, 0, '在场视图搜索不得串出离场角色');

  // 4) 真实 DOM 交互校验（懒渲染、两行工具栏、重置与搜索图标显隐、分段折叠、空态区分与僵尸清理）
  const prevDoc = globalThis.document;
  const makeNode = (tag) => {
    const listeners = new Map();
    const attrs = new Map();
    const clsSet = new Set();
    const node = {
      tagName: String(tag).toUpperCase(),
      children: [],
      textContent: '',
      value: '',
      disabled: false,
      hidden: false,
      classList: {
        add: (...xs) => xs.forEach((x) => clsSet.add(x)),
        remove: (...xs) => xs.forEach((x) => clsSet.delete(x)),
        contains: (x) => clsSet.has(x),
      },
      setAttribute: (k, v) => {
        attrs.set(k, String(v));
        if (k === 'class') { clsSet.clear(); String(v).split(/\s+/).filter(Boolean).forEach((c) => clsSet.add(c)); }
      },
      getAttribute: (k) => (attrs.has(k) ? attrs.get(k) : null),
      addEventListener: (t, fn) => { if (!listeners.has(t)) listeners.set(t, []); listeners.get(t).push(fn); },
      appendChild: (it) => {
        if (it !== null && it !== undefined && it !== false) {
          node.children.push(typeof it === 'object' ? it : { textContent: String(it), children: [] });
        }
        return it;
      },
      append: (...items) => { for (const it of items) node.appendChild(it); },
      dispatch: (type, ev = {}) => {
        const evt = {
          target: node,
          currentTarget: node,
          defaultPrevented: false,
          propagationStopped: false,
          preventDefault() { this.defaultPrevented = true; },
          stopPropagation() { this.propagationStopped = true; },
          ...ev,
        };
        for (const fn of (listeners.get(type) || [])) fn(evt);
        return evt;
      },
      blur: () => node.dispatch('blur'),
      click: () => node.dispatch('click'),
    };
    Object.defineProperty(node, 'className', {
      get: () => Array.from(clsSet).join(' '),
      set: (v) => { clsSet.clear(); String(v || '').split(/\s+/).filter(Boolean).forEach((c) => clsSet.add(c)); },
    });
    return node;
  };
  const findAll = (rootNode, pred, out = []) => {
    if (!rootNode || typeof rootNode !== 'object') return out;
    if (pred(rootNode)) out.push(rootNode);
    for (const c of rootNode.children || []) findAll(c, pred, out);
    return out;
  };
  const collectText = (n) => (!n ? '' : `${n.textContent || ''}${(n.children || []).map(collectText).join('')}`);
  globalThis.document = { createElement: makeNode, createTextNode: (t) => ({ textContent: String(t), children: [] }) };
  try {
    // 11 位活跃角色（> 10 人），应显示 🔍；门槛 50 且隐藏抽屉默认折叠（懒渲染验证）
    let nextMinAff = null;
    let removedDisabled = '';
    const treeFolded = renderBondView({ bond }, {
      compact: true,
      viewMode: 'all',
      minAffection: 50,
      awaySectionOpen: true,
      hiddenOpen: false,
      disabledOpen: true,
      onChangeMinAffection: (v) => { nextMinAff = v; },
      onRemoveDisabledChar: (name) => { removedDisabled = name; },
    });
    const segBtns = findAll(treeFolded, (n) => n.classList?.contains('qh-bond-seg-btn'));
    assert.deepEqual(segBtns.map((b) => collectText(b)), ['全部 (9)', '在场 (3)', '离场 (6)'], '三等分胶囊人数须与筛选口径完全对齐');
    assert.equal(findAll(treeFolded, (n) => n.classList?.contains('qh-bond-search-toggle')).length, 1, '11 位角色（>10）时应显示搜索图标按钮');
    const resetBtn = findAll(treeFolded, (n) => n.classList?.contains('qh-bond-reset-btn'))[0];
    assert.ok(resetBtn, '门槛非 -100 时应显示重置按钮');
    resetBtn.click();
    assert.equal(nextMinAff, -100, '点击重置应将门槛归回 -100');

    // 懒渲染断言：折叠态不创建隐藏抽屉内部名片 DOM
    const hiddenToggle = findAll(treeFolded, (n) => n.classList?.contains('qh-bond-hidden-toggle'))[0];
    assert.match(collectText(hiddenToggle), /已隐藏 · 低于门槛（2）/);
    assert.equal(findAll(treeFolded, (n) => n.classList?.contains('qh-bond-hidden-list')).length, 0, '折叠态绝不应生成隐藏列表 DOM');
    assert.equal(findAll(treeFolded, (n) => n.getAttribute?.('data-bond-char') === '老铁匠').length, 0, '折叠态不应生成隐藏角色名片 DOM');

    // 展开隐藏抽屉后才懒渲染内部名片且带「低于门槛」轻标签
    const treeExpanded = renderBondView({ bond }, {
      compact: true,
      viewMode: 'all',
      minAffection: 50,
      hiddenOpen: true,
    });
    assert.equal(findAll(treeExpanded, (n) => n.classList?.contains('qh-bond-hidden-list')).length, 1);
    const hiddenCharRow = findAll(treeExpanded, (n) => n.getAttribute?.('data-bond-char') === '老铁匠')[0];
    assert.ok(hiddenCharRow, '展开隐藏抽屉后应渲染被隐藏角色名片');
    assert.match(collectText(hiddenCharRow), /低于门槛/);

    // 已关闭折叠区：在表角色显示「恢复」，不在表僵尸名显示「已不在关系列表」与「移除」
    const rmBtn = findAll(treeFolded, (n) => n.getAttribute?.('data-bond-remove-disabled') === '临时召唤狼')[0];
    const restoreBtn = findAll(treeFolded, (n) => n.getAttribute?.('data-bond-restore') === '已关闭在表')[0];
    assert.ok(restoreBtn, '仍在关系列表的已关闭角色应提供恢复按钮');
    assert.ok(rmBtn, '已不在关系列表的僵尸残留名应提供移除按钮');
    assert.match(collectText(treeFolded), /已不在关系列表/);
    rmBtn.click();
    assert.equal(removedDisabled, '临时召唤狼', '点击移除应触发 onRemoveDisabledChar');

    // 默认 -100 且 <=10 人：不显示重置、不显示搜索图标、不渲染隐藏抽屉、减号禁用
    const smallBond = readBondState({
      关系列表: {
        '路人甲': { 好感度: 5, 在场: false, 关系: '熟人' },
        '路人乙': { 好感度: 10, 在场: false, 关系: '熟人' },
      },
    });
    const treeDefault = renderBondView({ bond: smallBond }, { viewMode: 'all', minAffection: -100 });
    assert.equal(findAll(treeDefault, (n) => n.classList?.contains('qh-bond-reset-btn')).length, 0, '默认 -100 时不应显示重置按钮');
    assert.equal(findAll(treeDefault, (n) => n.classList?.contains('qh-bond-search-toggle')).length, 0, '角色数 <= 10 时默认不显示搜索按钮');
    assert.equal(findAll(treeDefault, (n) => n.classList?.contains('qh-bond-hidden-toggle')).length, 0, '隐藏数为 0 时不渲染隐藏抽屉');
    assert.equal(findAll(treeDefault, (n) => n.getAttribute?.('data-bond-aff-step') === '-10')[0].disabled, true, '-100 时减号按钮应禁用');

    // 被门槛滤空的空态区分（明确提示被门槛过滤并提供重置/展开入口）
    const treeFilteredEmpty = renderBondView({ bond: smallBond }, { viewMode: 'all', minAffection: 50, hiddenOpen: false });
    const emptyBox = findAll(treeFilteredEmpty, (n) => n.classList?.contains('qh-bond-list-empty'))[0];
    assert.ok(emptyBox);
    assert.match(collectText(emptyBox), /均低于「好感 ≥ 50」门槛/);
    assert.match(collectText(emptyBox), /重置门槛/);
    assert.match(collectText(emptyBox), /展开已隐藏 \(2\)/);

    // 搜索穿透 DOM：命中低好感离场角色时带「低于门槛」轻标签且不重复渲染隐藏抽屉
    let searchCleared = false;
    let composingEvents = [];
    let searchInputEvents = [];
    const treeSearch = renderBondView({ bond }, {
      viewMode: 'away',
      minAffection: 80,
      searchOpen: true,
      searchQuery: '老铁匠',
      onClearSearch: () => { searchCleared = true; },
      onSearchComposing: (c, v) => composingEvents.push([c, v]),
      onSearchInput: (v) => searchInputEvents.push(v),
    });
    const hitRow = findAll(treeSearch, (n) => n.getAttribute?.('data-bond-char') === '老铁匠')[0];
    assert.ok(hitRow, '搜索态须在结果区直接渲染穿透命中的低好感角色');
    assert.match(collectText(hitRow), /低于门槛/);
    assert.equal(findAll(treeSearch, (n) => n.classList?.contains('qh-bond-hidden-toggle')).length, 0, '搜索态不应重复渲染底部隐藏抽屉');

    // 搜索框 type="text" 防双清空钮、IME 组合态保护与 Escape 防冒泡关面板
    const searchInput = findAll(treeSearch, (n) => n.classList?.contains('qh-bond-search-input'))[0];
    assert.equal(searchInput.getAttribute('type'), 'text', '搜索框应为 type=text 避免 WebKit 双清空按钮');
    const escComposingEv = searchInput.dispatch('keydown', { key: 'Escape', isComposing: true });
    assert.equal(escComposingEv.propagationStopped, true, 'IME 组合态按 Escape 须阻止冒泡关面板');
    assert.equal(searchCleared, false, 'IME 组合态按 Escape 不应清空搜索');
    const escEv = searchInput.dispatch('keydown', { key: 'Escape', isComposing: false });
    assert.equal(escEv.defaultPrevented, true);
    assert.equal(escEv.propagationStopped, true, '搜索框按 Escape 须阻止冒泡避免关闭整个面板');
    assert.equal(searchCleared, true, '非组合态按 Escape 应触发清空搜索');
    searchInput.dispatch('input', { isComposing: true });
    assert.equal(searchInputEvents.length, 0, 'isComposing 期间的 input 不应触发实时搜索重绘');
    searchInput.value = '铁匠铺';
    searchInput.dispatch('compositionend');
    assert.deepEqual(composingEvents, [[false, '铁匠铺']], 'compositionend 应合并为单次 onSearchComposing(false, value) 回调');

    // 好感框 inputmode="text"（支持 iOS 负号）、Enter 触发 blur、步进按钮 mousedown 阻止抢焦点
    let affBlurArgs = null;
    const treeInputEvents = renderBondView({ bond }, {
      viewMode: 'all',
      minAffection: 50,
      onCommitMinAffDraft: (v, elNode) => { affBlurArgs = [v, elNode]; },
    });
    const affInput = findAll(treeInputEvents, (n) => n.classList?.contains('qh-bond-aff-input'))[0];
    assert.equal(affInput.getAttribute('inputmode'), 'text', '好感数字框应为 inputmode=text 兼容 iOS 负号输入');
    affInput.value = '-20';
    const enterEv = affInput.dispatch('keydown', { key: 'Enter' });
    assert.equal(enterEv.defaultPrevented, true);
    assert.equal(enterEv.propagationStopped, true);
    assert.deepEqual(affBlurArgs, ['-20', affInput], 'Enter 应经 blur 将输入值与节点一同提交给 onCommitMinAffDraft');
    const minusBtn = findAll(treeInputEvents, (n) => n.getAttribute?.('data-bond-aff-step') === '-10')[0];
    assert.equal(minusBtn.dispatch('mousedown').defaultPrevented, true, '步进按钮 mousedown 须 preventDefault 防止抢焦点触发 blur 吞 click');

    // 暂不在场分段折叠态懒渲染、PC 端切视图右页同步回退、在场/离场空态与手机端隐藏角色详情返回
    const treeAwayFolded = renderBondView({ bond }, { viewMode: 'all', minAffection: 50, awaySectionOpen: false });
    assert.equal(findAll(treeAwayFolded, (n) => n.getAttribute?.('data-bond-char') === '在场新同伴').length, 1);
    assert.equal(findAll(treeAwayFolded, (n) => n.getAttribute?.('data-bond-char') === '离场刚好50').length, 0, '暂不在场折叠态不应渲染离场名片 DOM');

    const treePresentSwitch = renderBondView({ bond }, { viewMode: 'present', selectedChar: '离场刚好50', minAffection: 50 });
    const rightDetailTitle = findAll(treePresentSwitch, (n) => n.classList?.contains('qh-bond-detail-name'))[0];
    assert.notEqual(collectText(rightDetailTitle), '离场刚好50', 'PC 端切到在场视图后右页不应滞留已不在当前视图的离场角色');

    const onlyPresentBond = readBondState({ 关系列表: { '在场同伴': { 好感度: 30, 在场: true } } });
    const treeAwayEmpty = renderBondView({ bond: onlyPresentBond }, { viewMode: 'away', minAffection: -100 });
    assert.match(collectText(treeAwayEmpty), /当前没有暂不在场的角色/);
    const treePresentEmpty = renderBondView({ bond: smallBond }, { viewMode: 'present', minAffection: -100 });
    assert.match(collectText(treePresentEmpty), /当前没有在场角色/);

    let backedToList = false;
    const treeMobileHiddenDetail = renderBondView({ bond }, {
      compact: true,
      mobileDetailOpen: true,
      selectedChar: '老铁匠',
      minAffection: 50,
      hiddenOpen: false,
      onBackMobileList: () => { backedToList = true; },
    });
    assert.equal(collectText(findAll(treeMobileHiddenDetail, (n) => n.classList?.contains('qh-bond-detail-name'))[0]), '老铁匠', '手机端打开隐藏角色详情时应正常展示该角色档案');
    const backBtn = findAll(treeMobileHiddenDetail, (n) => n.tagName === 'BUTTON' && collectText(n).includes('返回角色列表'))[0];
    assert.ok(backBtn);
    backBtn.click();
    assert.equal(backedToList, true);

    // panel.js 侧交互闭环契约：blur 值未变不重建 DOM、中间态不重建 DOM、switchTab 清理组合态与草稿
    const panelSrc = readPanelSources();
    assert.match(panelSrc, /if \(nextVal === ui\.bondMinAffection\) return;/, 'onCommitMinAffDraft 值未变化时绝不在 blur 阶段同步重建 DOM 吞 click');
    assert.match(panelSrc, /if \(nextVal !== ui\.bondMinAffection\)\s*\{\s*\r?\n\s*ui\.bondMinAffection = nextVal;\s*\r?\n\s*render\(\);/, 'onInputMinAffDraft 仅在有效整数实际变化时触发 render');
    assert.match(panelSrc, /function switchTab[\s\S]*?ui\.bondMinAffDraft = null;[\s\S]*?(?:ps\.)?bondSearchComposing = false;/, 'switchTab 须清理好感草稿与搜索 IME 组合态');

    // 插槽式局部刷新（Slot Patch）DOM 保活回归：搜索输入、门槛输入、切换在场视图、点选角色时外层容器与活 <input> 节点严格复用不重建
    let latestPatchedQuery = '';
    const slotTree = renderBondView({ bond }, {
      viewMode: 'all',
      minAffection: 50,
      searchOpen: true,
      searchQuery: '',
      selectedChar: '在场新同伴',
      onSearchInput: (v) => { latestPatchedQuery = v; },
    });
    const beforeSearchInput = findAll(slotTree, (n) => n.classList?.contains('qh-bond-search-input'))[0];
    const beforeAffInput = findAll(slotTree, (n) => n.classList?.contains('qh-bond-aff-input'))[0];
    assert.ok(beforeSearchInput && beforeAffInput);
    let nextQueryFromNewCb = '';
    const patched1 = patchBondViewInPlace(slotTree, { bond }, {
      viewMode: 'all',
      minAffection: 50,
      searchOpen: true,
      searchQuery: '老铁匠',
      selectedChar: '老铁匠',
      onSearchInput: (v) => { nextQueryFromNewCb = v; },
    });
    assert.equal(patched1, true, 'SEARCH_EXPANDED 不变时 patchBondViewInPlace 应返回 true 原地局部刷新');
    const afterSearchInput = findAll(slotTree, (n) => n.classList?.contains('qh-bond-search-input'))[0];
    const afterAffInput = findAll(slotTree, (n) => n.classList?.contains('qh-bond-aff-input'))[0];
    assert.equal(afterSearchInput, beforeSearchInput, '搜索过滤刷新后搜索 <input> 须为同一 DOM 实例（不失焦、不打断 IME）');
    assert.equal(afterAffInput, beforeAffInput, '刷新后好感门槛 <input> 须为同一 DOM 实例');
    assert.equal(afterSearchInput.value, '老铁匠');
    assert.equal(findAll(slotTree, (n) => n.classList?.contains('qh-bond-search-clear')).length, 1, '输入非空关键词后应原地补充清空按钮');
    assert.equal(collectText(findAll(slotTree, (n) => n.classList?.contains('qh-bond-detail-name'))[0]), '老铁匠', '右页详情插槽应同步切至老铁匠');
    afterSearchInput.value = '新关键词';
    afterSearchInput.dispatch('input', { isComposing: false });
    assert.equal(nextQueryFromNewCb, '新关键词', '复用的 <input> 事件须通过回调代理调用最新传入的 onSearchInput');
    assert.equal(latestPatchedQuery, '', '旧回调闭包不应再被触发');
    const patchedStructuralChange = patchBondViewInPlace(slotTree, { bond }, {
      viewMode: 'all',
      minAffection: 50,
      searchOpen: false,
      searchQuery: '',
    });
    assert.equal(patchedStructuralChange, false, '搜索栏从展开变为收起（且总数<=10）时应返回 false 回退全量渲染');

    // 搜索框异常失焦（跳过 compositionend）时 blur 须安全复位 composing，防后续英文输入死锁且不触发重绘吞 click
    const composingEventsBlur = [];
    const blurResetTree = renderBondView({ bond }, {
      viewMode: 'all',
      minAffection: 50,
      searchOpen: true,
      searchQuery: '',
      onSearchComposing: (c, v, o) => composingEventsBlur.push([c, v, Boolean(o?.blurOnly)]),
    });
    const blurSearchInp = findAll(blurResetTree, (n) => n.classList?.contains('qh-bond-search-input'))[0];
    blurSearchInp.dispatch('compositionstart');
    blurSearchInp.value = 'abc';
    blurSearchInp.dispatch('blur');
    assert.deepEqual(composingEventsBlur, [[true, undefined, false], [false, 'abc', true]], '组字态异常失焦须复位 composing 并传 blurOnly=true 防吞点击');

    // 好感框聚焦中点击步进/重置（minAffDraft === null）时，须立刻同步框内文本，防止失焦回写旧值
    const affActiveTree = renderBondView({ bond }, { viewMode: 'all', minAffection: 50, searchOpen: true, minAffDraft: null });
    const focusedAffInput = findAll(affActiveTree, (n) => n.classList?.contains('qh-bond-aff-input'))[0];
    globalThis.document.activeElement = focusedAffInput;
    try {
      focusedAffInput.value = '999_unsynced';
      assert.equal(patchBondViewInPlace(affActiveTree, { bond }, { viewMode: 'all', minAffection: 999, minAffDraft: '999', searchOpen: true }), true);
      assert.equal(focusedAffInput.value, '999_unsynced', '草稿态且聚焦中应保持用户输入不覆盖');
      assert.equal(patchBondViewInPlace(affActiveTree, { bond }, { viewMode: 'all', minAffection: 60, minAffDraft: null, searchOpen: true }), true);
      assert.equal(focusedAffInput.value, '60', '草稿已清空(minAffDraft=null)时即使输入框仍聚焦也须同步更新为新门槛');
    } finally {
      delete globalThis.document.activeElement;
    }
  } finally {
    globalThis.document = prevDoc;
  }
});

test('冒险日记沉浸手记升级：同行/同伴批注解析容错、DOM 渲染、暗色样式与世界书三分支规则校验', () => {
  const prevDoc = globalThis.document;
  const makeNode = (tag) => {
    const attrs = new Map();
    const clsSet = new Set();
    const node = {
      tagName: String(tag).toUpperCase(),
      children: [],
      textContent: '',
      classList: {
        add: (...xs) => xs.forEach((x) => clsSet.add(x)),
        remove: (...xs) => xs.forEach((x) => clsSet.delete(x)),
        contains: (x) => clsSet.has(x),
      },
      setAttribute(k, v) {
        attrs.set(k, String(v));
        if (k === 'class') {
          clsSet.clear();
          String(v).split(/\s+/).filter(Boolean).forEach((c) => clsSet.add(c));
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
      appendChild(c) { node.append(c); return c; },
      addEventListener() {},
    };
    Object.defineProperty(node, 'className', {
      get: () => Array.from(clsSet).join(' '),
      set: (v) => { clsSet.clear(); String(v || '').split(/\s+/).filter(Boolean).forEach((c) => clsSet.add(c)); },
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
    const stat = {
      世界: { 地点: '风车镇', 时间: '复兴纪元488年-4月-8日' },
      事件: {
        任务情报板: {
          区域: '风车镇',
          列表: [],
          任务日记: [
            {
              任务id: 'loc_01',
              标题: '西坡酒坊铜阀失窃',
              类别: '本地主线',
              区域: '风车镇',
              日期: '复兴纪元488年-4月-8日',
              结局: '完成',
              心情: '踏实',
              同行: ['米莉安', '米莉安', '无', { 姓名: '霍尔特' }],
              正文: '第一段写受阻与折返拿便条。\n第二段写米莉安引走巡查队、钻暗沟捞回铜阀。',
              角注: '德莱恩那张红黑墨便条比铁徽章还好使。',
              同伴批注: { 角色: '米莉安', 内容: '“左肋还缠着绷带就硬往泥缝里钻，回来斗篷一身黑泥还嘴硬说没扯疼。”' },
              续篇: [
                { 日期: '复兴纪元488年-4月-12日', 标签: '余震', 心情: '警惕', 正文: '旧蜡的来历果然牵出了老酒窖那批冒寒气的木箱。\n米莉安说那天在车行就觉得不对劲。' },
              ],
            },
            {
              标题: '旧存档无扩展字段',
              类别: '支线任务',
              区域: '风车镇',
              日期: '复兴纪元488年-4月-7日',
              结局: '完成',
              心情: '平静',
              同行: '独行',
              同伴批注: { 角色: '无', 内容: '无' },
              正文: '普通旧存档日记正文。',
              角注: '风大，早点收摊。',
            },
            {
              标题: '别名与数组容错测试',
              类别: '本地主线',
              区域: '风车镇',
              日期: '复兴纪元488年-4月-9日',
              结局: '完成',
              心情: '轻松',
              同行者: '琳娜、凯文，琳娜',
              同伴留字: [{ 留字: '下次记得带绳子。' }],
              正文: '单段测试正文。',
              角注: '记一笔。',
            },
            {
              标题: '羁绊互斥测试',
              类别: '角色羁绊',
              区域: '风车镇',
              日期: '复兴纪元488年-4月-10日',
              结局: '完成',
              心情: '坦然',
              同行: ['艾拉'],
              同伴批注: { 角色: '艾拉', 内容: '不该在羁绊日记里重复渲染。' },
              正文: '第一段细节。\n第二段评价。',
              角注: '写完这页就去睡了。',
              角色附记: { 角色: '艾拉', 档位: 50, 想法: '比以前放心多了。', 态度: '可以并肩的同伴。' },
            },
            {
              标题: '字面转义与纯字符串批注容错',
              类别: '本地主线',
              区域: '风车镇',
              日期: '复兴纪元488年-4月-11日',
              结局: '完成',
              心情: '轻松',
              同行: ['米莉安'],
              正文: '第一段写受阻。\\n第二段写钻暗沟。',
              角注: '记得洗斗篷。',
              同伴批注: '米莉安：“明明伤还没好就硬钻。”',
              续篇: [{ 日期: '复兴纪元488年-4月-13日', 标签: '转折', 心情: '留意', 正文: '续篇一段。\\n续篇二段。' }],
            },
            {
              标题: '后缀落款批注与无附记羁绊互斥',
              类别: '角色羁绊',
              区域: '风车镇',
              日期: '复兴纪元488年-4月-12日',
              结局: '完成',
              心情: '平静',
              同行: ['米莉安'],
              同伴批注: '“下次先叫我搭把手。”——米莉安',
              正文: '漏写角色附记的羁绊日记。',
              角注: '记一笔。',
            },
          ],
        },
      },
    };

    const st = readState(stat);
    const [e0, e1, e2, e3, e4, e5] = st.questBoard.diaryEntries;
    assert.deepEqual(e0.companions, ['米莉安', '霍尔特']);
    assert.deepEqual(e0.companionNote, {
      character: '米莉安',
      content: '左肋还缠着绷带就硬往泥缝里钻，回来斗篷一身黑泥还嘴硬说没扯疼。',
    });
    assert.deepEqual(e1.companions, [], '独行占位词须过滤为空数组');
    assert.equal(e1.companionNote, null, '无/空同伴批注须过滤为 null');
    assert.deepEqual(e2.companions, ['琳娜', '凯文']);
    assert.deepEqual(e2.companionNote, { character: '', content: '下次记得带绳子。' });

    // 1) 常规日记 DOM 渲染：同行行、多自然段、角注、同伴留字（无双引号叠加）与自定义续篇标签
    const tree0 = renderDiaryView(st.questBoard, { selectedIndex: 0, compact: false });
    const compRow0 = findAll(tree0, (n) => n.classList?.contains('qh-diary-companions'));
    assert.equal(compRow0.length, 1);
    assert.equal(collectText(compRow0[0]), '同行·米莉安、霍尔特');
    const paras0 = findAll(tree0, (n) => n.classList?.contains('qh-diary-para'));
    assert.equal(paras0.length, 4, '主篇 2 段 + 续篇 2 段应共拆出 4 个自然段');
    const cnBox0 = findAll(tree0, (n) => n.classList?.contains('qh-diary-companion-note'));
    assert.equal(cnBox0.length, 1);
    const cnText0 = collectText(cnBox0[0]);
    assert.match(cnText0, /米莉安 · 页边留字/);
    assert.match(cnText0, /“左肋还缠着绷带就硬往泥缝里钻/);
    assert.doesNotMatch(cnText0, /““|””/, '不得重复叠加中文引号');
    assert.match(collectText(tree0), /余震/);

    // 2) 旧存档与独行条目：不渲染同行行与同伴留字卡
    const tree1 = renderDiaryView(st.questBoard, { selectedIndex: 1, compact: false });
    assert.equal(findAll(tree1, (n) => n.classList?.contains('qh-diary-companions')).length, 0);
    assert.equal(findAll(tree1, (n) => n.classList?.contains('qh-diary-companion-note')).length, 0);

    // 3) 无署名同伴留字兜底展示
    const tree2 = renderDiaryView(st.questBoard, { selectedIndex: 2, compact: false });
    const cnBox2 = findAll(tree2, (n) => n.classList?.contains('qh-diary-companion-note'));
    assert.equal(cnBox2.length, 1);
    assert.match(collectText(cnBox2[0]), /同伴 · 页边留字/);

    // 4) 角色羁绊日记（有角色附记 / 漏写角色附记但类别为角色羁绊）均不叠加渲染同行与同伴留字
    const tree3 = renderDiaryView(st.questBoard, { selectedIndex: 3, compact: false });
    assert.equal(findAll(tree3, (n) => n.classList?.contains('qh-diary-companions')).length, 0);
    assert.equal(findAll(tree3, (n) => n.classList?.contains('qh-diary-companion-note')).length, 0);
    assert.equal(findAll(tree3, (n) => n.classList?.contains('qh-diary-bond-note')).length, 1);

    assert.deepEqual(e4.companionNote, { character: '米莉安', content: '明明伤还没好就硬钻。' });
    assert.deepEqual(e5.companionNote, { character: '米莉安', content: '下次先叫我搭把手。' });

    const tree4 = renderDiaryView(st.questBoard, { selectedIndex: 4, compact: false });
    const paras4 = findAll(tree4, (n) => n.classList?.contains('qh-diary-para'));
    assert.equal(paras4.length, 4, '字面量 \\n 在主篇与续篇中均应拆为独立自然段');
    assert.doesNotMatch(collectText(tree4), /\\n/, '渲染正文不得残留字面量 \\n');
    assert.match(collectText(tree4), /米莉安 · 页边留字/);

    const tree5 = renderDiaryView(st.questBoard, { selectedIndex: 5, compact: false });
    assert.equal(findAll(tree5, (n) => n.classList?.contains('qh-diary-companions')).length, 0);
    assert.equal(findAll(tree5, (n) => n.classList?.contains('qh-diary-companion-note')).length, 0);

    // 5) CSS 双皮肤样式校验
    const css = readPanelCss();
    assert.match(css, /\.qh-diary-companions\b/);
    assert.match(css, /\.qh-diary-companion-note\b/);
    assert.match(css, /\.qh\[data-theme="dark"\]\s+\.qh-diary-companion-note\b/);

    // 6) 世界书三分支（full / side_only / bond_only）与续写模板校验
    const wbSrc = assembleWorldbookSource();
    const wbJson = buildWorldbookJson(wbSrc);
    const updTpl = wbJson.entries['1'].content;
    const chat = [{ is_user: true, mes: '继续推进。' }];

    const fullStat = {
      世界: { 地点: '风车镇', 时间: '复兴纪元488年-4月-8日' },
      任务列表: { 西坡酒坊铜阀失窃: { 状态: '进行中', 进展: '[复兴纪元488年-4月-8日] 查明暗沟。' } },
      事件: {
        任务情报板: {
          区域键: '风车镇',
          区域: '风车镇',
          更新日: '复兴纪元488年-4月-8日',
          列表: [{ id: 'loc_01', 类别: '本地主线', 等级: 'C', 标题: '西坡酒坊铜阀失窃', 方式: '调查', 引导: '酒商行会', 地点: '风车镇', 摘要: '追查铜阀去向', 预期收益: ['1200Z', '铜锭', '撬锁工具'] }],
          任务日记: [{ 任务id: 'loc_01', 标题: '西坡酒坊铜阀失窃', 日期: '复兴纪元488年-4月-8日', 结局: '转折', 正文: '历史隐私正文' }],
        },
      },
    };
    const fullUpd = renderEjs(fullStat, { chat, lastUserMessageId: 0, source: updTpl });
    assert.match(fullUpd, /重要支线 140~220 字分 1~2 段，主线\/剧情或重大事件 220~360 字分 2~3 段/);
    assert.match(fullUpd, /段间用 `\\n` 转义，禁止在 JSON 字符串内直接换行/);
    assert.match(fullUpd, /只写实际经历，不凭空补编经过/);
    assert.match(fullUpd, /必填 1 句 <user> 口吻页边批注、调侃或余味短句/);
    assert.match(fullUpd, /可选附 `同行`（实际同行同伴名数组，独行时省略）与 `同伴批注:/);
    assert.match(fullUpd, /且不是 <user> 刻意隐瞒该同伴的私密内容时写入/);
    assert.match(fullUpd, /"标签":"<2~4字阶段标签，如转折\/余震\/结案>"/);
    assert.match(fullUpd, /"正文":"<120~200字续篇正文>"/);

    const sideStat = {
      世界: { 地点: '风车镇', 时间: '复兴纪元488年-4月-8日' },
      任务列表: { 河岸采药: { 状态: '进行中' } },
      事件: {
        任务情报板: {
          区域键: '风车镇',
          区域: '风车镇',
          更新日: '复兴纪元488年-4月-8日',
          列表: [{ id: 'side_01', 类别: '支线任务', 等级: 'D', 标题: '河岸采药', 方式: '委托', 引导: '药铺', 地点: '风车镇', 摘要: '采集水边草药', 预期收益: ['100Z', '药剂'] }],
        },
      },
    };
    const sideUpd = renderEjs(sideStat, { chat, lastUserMessageId: 0, source: updTpl });
    assert.match(sideUpd, /140~220 字，分 1~2 段，段间用 `\\n` 转义，禁止在 JSON 字符串内直接换行/);
    assert.match(sideUpd, /可选附 `同行`（实际同行同伴名数组，独行时省略）与 `同伴批注:/);

    const bondOnlyStat = {
      世界: { 地点: '风车镇', 时间: '复兴纪元488年-4月-8日' },
      关系列表: { 艾拉: { 好感度: 50, 在场: true, 生命层级: '二层' } },
      事件: {
        任务情报板: {
          区域键: '风车镇',
          区域: '风车镇',
          更新日: '复兴纪元488年-4月-8日',
          列表: [],
          羁绊: { 进行中: { 角色: '艾拉', 档位: 50, 类型: '破冰', 标题: '雨夜的药箱', 阶段: '推进', 摘要: '寻找旧手札', 引导: '药铺后院', 更新日: '复兴纪元488年-4月-8日' } },
        },
      },
    };
    const bondOnlyUpd = renderEjs(bondOnlyStat, { chat, lastUserMessageId: 0, source: updTpl });
    assert.match(bondOnlyUpd, /180~300 字，分 1~2 段，段间用 `\\n` 转义，禁止在 JSON 字符串内直接换行/);
    assert.match(bondOnlyUpd, /融入 1~2 处本次实际发生的共同细节，不凭空补编经过/);
    assert.match(bondOnlyUpd, /`角注`（必填 1 句该角色口吻的页边短句）/);
    assert.doesNotMatch(bondOnlyUpd, /`同伴批注`|`同行`/, '纯羁绊分支不得混入常规日记的同行与同伴批注字段');
  } finally {
    globalThis.document = prevDoc;
  }
});
