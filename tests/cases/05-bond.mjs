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
  syncBondRewardPrefsToBoard,
  startBondQuestRequest,
  cancelBondQuestRequest,
  disableCharacterBond,
  restoreCharacterBond,
  removeDisabledBondCharacter,
  departCharacterBond,
  restoreDepartedCharacterBond,
  manualUnlockBond50,
  abandonActiveBondQuest,
  BOND_LOCK_KEY,
  BOND_REWARD_ITEM_KEY,
  BOND_REWARD_SKILL_KEY,
  BOND_MIN_AFFECTION_KEY,
  BOND_MIN_AFFECTION_DEFAULT,
  readBondLockEnabled,
  writeBondLockEnabled,
  normalizeBondRewardPrefs,
  readBondRewardPrefs,
  writeBondRewardPrefs,
  bondRewardStatusLabel,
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
  effectiveChatCount,
  progressChatCount,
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
  assert.match(act50Plot, /同伴羁绊记忆.*以当前亲密程度为准/);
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
  assert.doesNotMatch(act100Plot, /^\s*异常细节:/m, '100 终章进行中必须屏蔽导演伏笔引爆');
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

test('羁绊奖励双独立开关：存储归一化、存档自动同步对齐、羁绊页原地胶囊 Popover 与世界书四态提示词', () => {
  // 1) localStorage 双独立开关与胶囊摘要文案
  const store = new Map();
  const readSt = (k) => store.get(k) || '';
  const writeSt = (k, v) => store.set(k, String(v));
  assert.deepEqual(readBondRewardPrefs(readSt), { item: true, skill: true }, '默认双开');
  assert.equal(bondRewardStatusLabel({ item: true, skill: true }), '奖励：全开');

  writeBondRewardPrefs(writeSt, { item: true, skill: false });
  assert.equal(store.get(BOND_REWARD_ITEM_KEY), 'on');
  assert.equal(store.get(BOND_REWARD_SKILL_KEY), 'off');
  assert.deepEqual(readBondRewardPrefs(readSt), { item: true, skill: false });
  assert.equal(bondRewardStatusLabel({ item: true, skill: false }), '奖励：仅物品');

  writeBondRewardPrefs(writeSt, { item: false, skill: true });
  assert.equal(bondRewardStatusLabel({ item: false, skill: true }), '奖励：仅技能');
  assert.deepEqual(normalizeBondRewardPrefs({ 禁发物品: true }), { item: false, skill: true });

  writeBondRewardPrefs(writeSt, { item: false, skill: false });
  assert.equal(bondRewardStatusLabel({ item: false, skill: false }), '奖励：纯剧情');
  assert.deepEqual(normalizeBondRewardPrefs({ 禁发物品: true, 禁发技能: true }), { item: false, skill: false });

  // 2) syncBondRewardPrefsToBoard 存档同步：空档双开不建空壳、关闭写键、重复幂等、恢复自动清理空羁绊
  const emptyStat = { 关系列表: { 艾拉: { 好感度: 50, 在场: true } } };
  assert.deepEqual(syncBondRewardPrefsToBoard(emptyStat, { item: true, skill: true }), { skip: true }, '空档默认双开不得创建任务情报板空壳');

  const syncedOff = syncBondRewardPrefsToBoard(emptyStat, { item: false, skill: false });
  assert.ok(syncedOff.stat);
  assert.deepEqual(syncedOff.stat['事件']['任务情报板']['羁绊'], { 禁发物品: true, 禁发技能: true });
  assert.deepEqual(syncBondRewardPrefsToBoard(syncedOff.stat, { item: false, skill: false }), { skip: true }, '同态同步应幂等跳过');

  const syncedItemOnly = syncBondRewardPrefsToBoard(syncedOff.stat, { item: true, skill: false });
  assert.deepEqual(syncedItemOnly.stat['事件']['任务情报板']['羁绊'], { 禁发技能: true });

  const syncedBackOn = syncBondRewardPrefsToBoard(syncedItemOnly.stat, { item: true, skill: true });
  assert.equal(Object.prototype.hasOwnProperty.call(syncedBackOn.stat['事件'] || {}, '任务情报板'), false, '空档恢复双开后必须一并回收空壳 任务情报板');

  // 含活动羁绊/解锁50/结案100 的已有存档切换奖励开关绝不丢失进度
  const richStat = {
    关系列表: { 艾拉: { 好感度: 50, 在场: true }, 莉亚: { 好感度: 100, 在场: true } },
    事件: {
      任务情报板: {
        区域键: '风车镇',
        列表: [],
        羁绊: {
          解锁50: ['莉亚'],
          结案100: ['莉亚'],
          进行中: { 角色: '艾拉', 档位: 50, 类型: '破冰', 标题: '雨夜同行', 阶段: '中段' },
        },
      },
    },
  };
  const richSynced = syncBondRewardPrefsToBoard(richStat, { item: false, skill: true });
  assert.deepEqual(
    richSynced.stat['事件']['任务情报板']['羁绊'],
    {
      解锁50: ['莉亚'],
      结案100: ['莉亚'],
      进行中: { 角色: '艾拉', 档位: 50, 类型: '破冰', 标题: '雨夜同行', 阶段: '中段' },
      禁发物品: true,
    },
    '切换奖励开关必须完整保留进行中进度与既有解锁/结案名单',
  );
  const richRestored = syncBondRewardPrefsToBoard(richSynced.stat, { item: true, skill: true });
  assert.deepEqual(
    richRestored.stat['事件']['任务情报板']['羁绊'],
    richStat['事件']['任务情报板']['羁绊'],
    '恢复双开必须仅移除 禁发物品 且保留其余羁绊字段',
  );

  // 预约开启时同步对齐，且后台维护在未传 bondRewardPrefs 时保留已有禁发键、传入时跨存档双向对齐（含恢复双开删除）
  const startRes = startBondQuestRequest(emptyStat, '艾拉', 50, {
    chatCount: 5,
    bondRewardPrefs: { item: false, skill: true },
  });
  assert.equal(startRes.stat['事件']['任务情报板']['羁绊']['禁发物品'], true);
  assert.equal(startRes.stat['事件']['任务情报板']['羁绊']['禁发技能'], undefined);

  assert.equal(
    hasPendingMaintenance(startRes.stat, { chatCount: 5, bondLockEnabled: true }),
    false,
    '未传 bondRewardPrefs 时后台维护必须保留存档既有 禁发物品',
  );
  assert.equal(
    hasPendingMaintenance(startRes.stat, { chatCount: 5, bondLockEnabled: true, bondRewardPrefs: { item: false, skill: false } }),
    true,
    '传入不同全局 bondRewardPrefs 时应触发后台对齐',
  );
  const maintAlign = maintainQuestBoard(startRes.stat, {
    chatCount: 5,
    bondLockEnabled: true,
    bondRewardPrefs: { item: false, skill: false },
  });
  assert.equal(maintAlign.stat['事件']['任务情报板']['羁绊']['禁发物品'], true);
  assert.equal(maintAlign.stat['事件']['任务情报板']['羁绊']['禁发技能'], true);
  assert.equal(
    hasPendingMaintenance(maintAlign.stat, { chatCount: 5, bondLockEnabled: true, bondRewardPrefs: { item: false, skill: false } }),
    false,
    '对齐后再次检查必须幂等无待办',
  );
  const maintRestoreAllOn = maintainQuestBoard(maintAlign.stat, {
    chatCount: 5,
    bondLockEnabled: true,
    bondRewardPrefs: { item: true, skill: true },
  });
  assert.equal(maintRestoreAllOn.stat['事件']['任务情报板']['羁绊']['禁发物品'], undefined, '后台维护恢复双开必须彻底清除 禁发物品');
  assert.equal(maintRestoreAllOn.stat['事件']['任务情报板']['羁绊']['禁发技能'], undefined, '后台维护恢复双开必须彻底清除 禁发技能');
  assert.ok(maintRestoreAllOn.stat['事件']['任务情报板']['羁绊']['待开启'], '恢复双开不得误删 待开启');

  // 空壳仅含 禁发物品 经后台维护恢复双开时同步回收空板
  const maintCleanShell = maintainQuestBoard(syncedOff.stat, {
    chatCount: 5,
    bondLockEnabled: true,
    bondRewardPrefs: { item: true, skill: true },
  });
  assert.equal(Object.prototype.hasOwnProperty.call(maintCleanShell.stat['事件'], '任务情报板'), false, '后台维护清空仅含禁发键的空壳时应回收空任务情报板');

  // 3) 羁绊页双胶囊原地开关、Popover、动态里程碑文案与 patchBondViewInPlace
  const prevDoc = globalThis.document;
  const makeNode = (tag) => {
    const listeners = new Map();
    const attrs = new Map();
    const clsSet = new Set();
    let ownText = '';
    const node = {
      tagName: String(tag).toUpperCase(),
      children: [],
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
        const evt = { target: node, currentTarget: node, preventDefault() {}, stopPropagation() {}, ...ev };
        for (const fn of (listeners.get(type) || [])) fn(evt);
        return evt;
      },
      click: () => node.dispatch('click'),
    };
    Object.defineProperty(node, 'textContent', {
      get: () => ownText,
      set: (v) => { ownText = String(v ?? ''); node.children.length = 0; },
    });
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
    const uiStat = {
      关系列表: { 艾拉: { 好感度: 50, 在场: true, 职业: '药师' } },
      事件: { 任务情报板: {} },
    };
    let toggledLock = 0;
    let toggledMenu = 0;
    let toggledItem = 0;
    let toggledSkill = 0;
    const bondFull = readBondState(uiStat, { bondLockEnabled: true, bondRewardPrefs: { item: true, skill: true } });
    const tree = renderBondView({ bond: bondFull }, {
      compact: false,
      rewardMenuOpen: false,
      onToggleBondLock: () => { toggledLock += 1; },
      onToggleRewardMenu: () => { toggledMenu += 1; },
      onToggleRewardItem: () => { toggledItem += 1; },
      onToggleRewardSkill: () => { toggledSkill += 1; },
    });

    const lockChip = findAll(tree, (n) => n.getAttribute?.('data-bond-lock-chip') === '1')[0];
    const rewardChip = findAll(tree, (n) => n.getAttribute?.('data-bond-reward-chip') === '1')[0];
    const popover = findAll(tree, (n) => n.classList?.contains('qh-bond-reward-popover'))[0];
    assert.equal(collectText(lockChip), '50硬锁：开');
    assert.match(collectText(rewardChip), /^奖励：全开/);
    assert.equal(popover.hidden, true, '初始 Popover 应收起');
    assert.doesNotMatch(lockChip.getAttribute('title') || '', /设置页/);
    assert.doesNotMatch(rewardChip.getAttribute('title') || '', /设置页/);
    assert.doesNotMatch(collectText(popover), /设置页互通/);

    lockChip.click();
    rewardChip.click();
    assert.equal(toggledLock, 1, '点击 50硬锁胶囊须原地触发切换');
    assert.equal(toggledMenu, 1, '点击奖励胶囊须原地展开 Popover');

    // 原地 patch 展开 Popover 并切到纯剧情模式，同步更新胶囊与右侧里程碑文案
    const bondPure = readBondState(uiStat, { bondLockEnabled: false, bondRewardPrefs: { item: false, skill: false } });
    const patched = patchBondViewInPlace(tree, { bond: bondPure }, {
      compact: false,
      rewardMenuOpen: true,
      onToggleBondLock: () => { toggledLock += 1; },
      onToggleRewardMenu: () => { toggledMenu += 1; },
      onToggleRewardItem: () => { toggledItem += 1; },
      onToggleRewardSkill: () => { toggledSkill += 1; },
    });
    assert.equal(patched, true, '羁绊页切换奖励与 50 锁应命中原地 patch');
    assert.equal(collectText(lockChip), '50硬锁：关');
    assert.match(collectText(rewardChip), /^奖励：纯剧情/);
    assert.equal(popover.hidden, false, 'rewardMenuOpen=true 时 Popover 应展开');

    const itemOpt = findAll(tree, (n) => n.getAttribute?.('data-bond-reward-opt') === 'item')[0];
    const skillOpt = findAll(tree, (n) => n.getAttribute?.('data-bond-reward-opt') === 'skill')[0];
    assert.equal(itemOpt.getAttribute('aria-checked'), 'false');
    assert.equal(skillOpt.getAttribute('aria-checked'), 'false');
    itemOpt.click();
    skillOpt.click();
    assert.equal(toggledItem, 1);
    assert.equal(toggledSkill, 1);

    const msTextsPure = findAll(tree, (n) => n.classList?.contains('qh-bond-ms-desc')).map(collectText);
    assert.equal(msTextsPure.length, 2);
    assert.match(msTextsPure[0], /纯剧情模式，不发放物品与技能/);
    assert.match(msTextsPure[1], /纯剧情模式，不发放物品与技能/);

    // 再验证 仅物品 / 仅技能 两态里程碑文案
    const bondItemOnly = readBondState(uiStat, { bondLockEnabled: true, bondRewardPrefs: { item: true, skill: false } });
    patchBondViewInPlace(tree, { bond: bondItemOnly }, { compact: false, rewardMenuOpen: false });
    const msItemOnly = findAll(tree, (n) => n.classList?.contains('qh-bond-ms-desc')).map(collectText);
    assert.match(msItemOnly[0], /收获专属纪念品.*不发放技能/);
    assert.match(msItemOnly[1], /收获终章信物.*不发放技能/);

    const bondSkillOnly = readBondState(uiStat, { bondLockEnabled: true, bondRewardPrefs: { item: false, skill: true } });
    patchBondViewInPlace(tree, { bond: bondSkillOnly }, { compact: false, rewardMenuOpen: false });
    const msSkillOnly = findAll(tree, (n) => n.classList?.contains('qh-bond-ms-desc')).map(collectText);
    assert.match(msSkillOnly[0], /领悟轻量技能.*不发放纪念品/);
    assert.match(msSkillOnly[1], /领悟专属技能.*不发放纪念品/);

    // 4) 世界书四态渲染验证（双条剧情引导 + 整编紧凑版 + 间章引子）
    const wbSrc = assembleWorldbookSource();
    const wbJson = buildWorldbookJson(wbSrc);
    const plotTpl = wbJson.entries['0'].content;
    const chat = [{ is_user: true, mes: '继续推进。' }];
    const makeBondStat = (tier, extraBond = {}) => ({
      世界: { 地点: '风车镇', 时间: '复兴纪元488年-4月-8日' },
      关系列表: { 艾拉: { 好感度: tier, 在场: true, 生命层级: '三层' } },
      事件: {
        任务情报板: {
          区域键: '风车镇',
          区域: '风车镇',
          更新日: '复兴纪元488年-4月-8日',
          列表: [],
          羁绊: {
            进行中: { 角色: '艾拉', 档位: tier, 类型: tier === 100 ? '终章' : '破冰', 标题: '雨夜同行', 阶段: '推进', 摘要: '约定调查', 引导: '北门旧塔', 更新日: '复兴纪元488年-4月-8日' },
            ...extraBond,
          },
        },
      },
    });

    // 双开（默认）保持原句承诺 + 仅在允许发物时注入入包防代穿约束
    const bagPlotRule = '新得物品默认收入背包，<user> 未明示时不代写穿戴或佩戴';
    const bagUpdRule = '<user> 新得物品默认写入 `/主角/背包`，未明示穿戴或替换时不写入 `/主角/装备`';
    const bagAllRule = '<user> 新得物品默认收入 `/主角/背包`，未明示穿戴或替换时不代写穿戴，也不写入 `/主角/装备`';
    const countSub = (text, sub) => (text ? text.split(sub).length - 1 : 0);

    const p50All = renderEjs(makeBondStat(50), { chat, lastUserMessageId: 0, source: plotTpl });
    const p100All = renderEjs(makeBondStat(100), { chat, lastUserMessageId: 0, source: plotTpl });
    assert.match(p50All, /回报优先 1 件贴合角色设定的专属纪念物、日常实用件或轻量辅助技能/);
    assert.match(p100All, /技能栏已较满的角色改给专属信物或纪念件/);
    assert.equal(countSub(p50All, bagPlotRule), 1, '双开 50 档 plot 须命中 1 次入包防代穿规则');
    assert.equal(countSub(p100All, bagPlotRule), 1, '双开 100 档 plot 须命中 1 次入包防代穿规则');
    assert.doesNotMatch(p50All, /\/主角\/装备/);
    assert.doesNotMatch(p100All, /\/主角\/装备/);

    // 仅物品（禁发技能）
    const p50Item = renderEjs(makeBondStat(50, { 禁发技能: true }), { chat, lastUserMessageId: 0, source: plotTpl });
    const p100Item = renderEjs(makeBondStat(100, { 禁发技能: true }), { chat, lastUserMessageId: 0, source: plotTpl });
    assert.match(p50Item, /专属纪念物或日常实用件.*禁止发放新技能、专长或技能书/);
    assert.match(p100Item, /回报优先 1 件专属信物或终章纪念件.*禁止发放新技能、专长或技能书/);
    assert.doesNotMatch(p100Item, /专属技能或默契联动技/);
    assert.equal(countSub(p50Item, bagPlotRule), 1, '仅物品 50 档 plot 须命中 1 次入包防代穿规则');
    assert.equal(countSub(p100Item, bagPlotRule), 1, '仅物品 100 档 plot 须命中 1 次入包防代穿规则');

    // 仅技能（禁发物品）
    const p50Skill = renderEjs(makeBondStat(50, { 禁发物品: true }), { chat, lastUserMessageId: 0, source: plotTpl });
    const p100Skill = renderEjs(makeBondStat(100, { 禁发物品: true }), { chat, lastUserMessageId: 0, source: plotTpl });
    assert.match(p50Skill, /轻量辅助技能或生活专长（无合适项时纯剧情收尾）.*禁止发放纪念品、信物或物品/);
    assert.match(p100Skill, /技能栏已较满或无合适项时纯剧情收尾.*禁止发放纪念品、信物或物品/);
    assert.doesNotMatch(p100Skill, /改给专属信物或纪念件/);
    assert.doesNotMatch(p50Skill, /新得物品默认|不代写穿戴|\/主角\/装备/, '禁发物品 50 档 plot 不得注入入包约束');
    assert.doesNotMatch(p100Skill, /新得物品默认|不代写穿戴|\/主角\/装备/, '禁发物品 100 档 plot 不得注入入包约束');

    // 双关（纯剧情）
    const p50Pure = renderEjs(makeBondStat(50, { 禁发物品: true, 禁发技能: true }), { chat, lastUserMessageId: 0, source: plotTpl });
    const p100Pure = renderEjs(makeBondStat(100, { 禁发物品: true, 禁发技能: true }), { chat, lastUserMessageId: 0, source: plotTpl });
    assert.match(p50Pure, /纯剧情收尾：仅推进剧情与关系定位，背景故事与角色日记照常更新，禁止发放任何物品、纪念品、信物、技能书或新技能/);
    assert.equal((p50Pure.match(/解锁 50 上限/g) || []).length, 1, '50 档解锁 50 上限声明应恰好出现 1 次，不得重复');
    assert.doesNotMatch(p50Pure, /回报优先/);
    assert.doesNotMatch(p50Pure, /新得物品默认|不代写穿戴|\/主角\/装备/);
    assert.match(p100Pure, /纯剧情收尾：仅推进剧情与关系定位，背景故事与角色日记照常更新，禁止发放任何物品、纪念品、信物、技能书或新技能/);
    assert.doesNotMatch(p100Pure, /回报优先/);
    assert.doesNotMatch(p100Pure, /新得物品默认|不代写穿戴|\/主角\/装备/);

    // 整编紧凑版（wbSrc）4 态 × 2 档全覆盖 + 去重互斥断言
    const c50All = renderEjs(makeBondStat(50), { chat, lastUserMessageId: 0, source: wbSrc });
    const c100All = renderEjs(makeBondStat(100), { chat, lastUserMessageId: 0, source: wbSrc });
    assert.match(c50All, /优先 1 件专属纪念物、实用件或轻量技能/);
    assert.match(c100All, /技能栏已较满的角色改给专属信物或纪念件/);
    assert.equal(countSub(c50All, bagAllRule), 1, 'all 50 档应仅在角色羁绊更新处输出 1 次合并约束');
    assert.equal(countSub(c100All, bagAllRule), 1, 'all 100 档应仅在角色羁绊更新处输出 1 次合并约束');
    assert.equal(countSub(c50All, bagPlotRule), 0, 'all 50 档不得重复输出 plotRule');
    assert.doesNotMatch(c50All, /；；/);

    const c50Item = renderEjs(makeBondStat(50, { 禁发技能: true }), { chat, lastUserMessageId: 0, source: wbSrc });
    const c100Item = renderEjs(makeBondStat(100, { 禁发技能: true }), { chat, lastUserMessageId: 0, source: wbSrc });
    assert.match(c50Item, /优先 1 件专属纪念物或日常实用件.*禁止发放技能、专长或技能书/);
    assert.doesNotMatch(c50Item, /轻量技能/);
    assert.match(c100Item, /优先 1 件专属信物或终章纪念件.*禁止发放技能、专长或技能书/);
    assert.doesNotMatch(c100Item, /专属技能或默契联动技/);
    assert.equal(countSub(c50Item, bagAllRule), 1);
    assert.equal(countSub(c100Item, bagAllRule), 1);

    const c50Skill = renderEjs(makeBondStat(50, { 禁发物品: true }), { chat, lastUserMessageId: 0, source: wbSrc });
    const c100Skill = renderEjs(makeBondStat(100, { 禁发物品: true }), { chat, lastUserMessageId: 0, source: wbSrc });
    assert.match(c50Skill, /契合时给 1 个轻量辅助技能或生活专长（无合适项时纯剧情收尾.*禁止发放纪念品、信物或物品/);
    assert.doesNotMatch(c50Skill, /日常实用件/);
    assert.match(c100Skill, /技能栏已较满或无合适项时纯剧情收尾.*禁止发放纪念品、信物或物品/);
    assert.doesNotMatch(c100Skill, /改给专属信物或纪念件/);
    assert.doesNotMatch(c50Skill, /新得物品默认|\/主角\/装备/);
    assert.doesNotMatch(c100Skill, /新得物品默认|\/主角\/装备/);

    const c50Pure = renderEjs(makeBondStat(50, { 禁发物品: true, 禁发技能: true }), { chat, lastUserMessageId: 0, source: wbSrc });
    const c100Pure = renderEjs(makeBondStat(100, { 禁发物品: true, 禁发技能: true }), { chat, lastUserMessageId: 0, source: wbSrc });
    assert.match(c50Pure, /纯剧情收尾，仅推进剧情、关系定位与角色日记，禁止发放任何物品、纪念品、信物、技能书或新技能/);
    assert.doesNotMatch(c50Pure, /优先 1 件/);
    assert.doesNotMatch(c50Pure, /新得物品默认|\/主角\/装备/);
    assert.match(c100Pure, /纯剧情收尾，仅推进剧情、关系定位与角色日记，禁止发放任何物品、纪念品、信物、技能书或新技能/);
    assert.doesNotMatch(c100Pure, /优先 1 个/);
    assert.doesNotMatch(c100Pure, /新得物品默认|\/主角\/装备/);

    // 双条变量更新条（wbJson.entries['1'].content）羁绊入包路径门控与空壳控制键初始化兼容
    const updTpl = wbJson.entries['1'].content;
    const u50All = renderEjs(makeBondStat(50), { chat, lastUserMessageId: 0, source: updTpl });
    const u100Item = renderEjs(makeBondStat(100, { 禁发技能: true }), { chat, lastUserMessageId: 0, source: updTpl });
    const u50NoItem = renderEjs(makeBondStat(50, { 禁发物品: true }), { chat, lastUserMessageId: 0, source: updTpl });
    assert.equal(countSub(u50All, bagUpdRule), 1, '双开 50 档 update 须命中 1 次变量路径入包约束');
    assert.equal(countSub(u100Item, bagUpdRule), 1, '仅物品 100 档 update 须命中 1 次变量路径入包约束');
    assert.doesNotMatch(u50NoItem, /新得物品默认|\/主角\/装备/, '禁发物品 update 不得注入变量路径入包约束');
    assert.doesNotMatch(u50All, /；；/);

    const shellInitStat = {
      世界: { 地点: '风车镇', 时间: '复兴纪元488年-4月-8日' },
      关系列表: { 艾拉: { 好感度: 50, 在场: true, 生命层级: '二层' } },
      事件: { 任务情报板: { 羁绊: { 禁发物品: true } } },
    };
    const shellUpd = renderEjs(shellInitStat, { chat, lastUserMessageId: 0, source: updTpl });
    assert.match(shellUpd, /`\/事件\/任务情报板` 已存在且仅含控制字段（禁止对其执行 `insert` 或 `replace`，无需再建空对象），分别用 `insert` 写入/, '仅含 羁绊.禁发物品 空壳建板时必须走 insert');
    assert.match(shellUpd, /已有控制键「羁绊」未涉及本轮定向更新时保持原样/, '空壳建板时必须明示保留 羁绊 控制键');

    // 间章引子联动：开启物品保留「随手递来一件物品」并附入包防代穿，关闭物品移除并禁借引子向背包新增物品
    const makeCueStat = (extraBond = {}) => ({
      世界: { 地点: '风车镇', 时间: '复兴纪元488年-4月-8日' },
      关系列表: { 艾拉: { 好感度: 50, 在场: true, 生命层级: '二层' } },
      事件: {
        任务情报板: {
          区域键: '风车镇',
          区域: '风车镇',
          更新日: '复兴纪元488年-4月-8日',
          列表: [],
          导演状态: { 间章至消息数: 10 },
          ...(Object.keys(extraBond).length ? { 羁绊: extraBond } : {}),
        },
      },
    });
    const cueDefault = renderEjs(makeCueStat(), { chat, lastUserMessageId: 0, source: plotTpl });
    const cueNoItem = renderEjs(makeCueStat({ 禁发物品: true }), { chat, lastUserMessageId: 0, source: plotTpl });
    assert.match(cueDefault, /随手递来一件物品/);
    assert.match(cueDefault, /递来物品默认由 <user> 收入背包、不代写穿戴/);
    assert.doesNotMatch(cueDefault, /自然抛出 1 处开放引子（[^）]*（/, '间章引子示例不得产生嵌套全角圆括号');
    assert.doesNotMatch(cueNoItem, /随手递来一件物品|递来物品默认/);
    assert.match(cueNoItem, /不借引子向背包新增物品/);

    // 双条 update 与整编紧凑版（wbSrc）间章引子联动
    const cueUpdDefault = renderEjs(makeCueStat(), { chat, lastUserMessageId: 0, source: updTpl });
    const cueUpdNoItem = renderEjs(makeCueStat({ 禁发物品: true }), { chat, lastUserMessageId: 0, source: updTpl });
    assert.equal(countSub(cueUpdDefault, bagUpdRule), 1, '间章引子开物品时 update 须注入 1 次变量路径入包约束');
    assert.doesNotMatch(cueUpdNoItem, /新得物品默认|\/主角\/装备/, '间章引子禁发物品时 update 不得注入变量路径入包约束');

    const cueCompactDefault = renderEjs(makeCueStat(), { chat, lastUserMessageId: 0, source: wbSrc });
    const cueCompactNoItem = renderEjs(makeCueStat({ 禁发物品: true }), { chat, lastUserMessageId: 0, source: wbSrc });
    assert.doesNotMatch(cueCompactDefault, /不借引子向背包新增物品/);
    assert.equal(countSub(cueCompactDefault, bagAllRule), 1, '间章引子开物品时 all 须恰好注入 1 次合并约束');
    assert.match(cueCompactNoItem, /不借引子向背包新增物品/);
    assert.doesNotMatch(cueCompactNoItem, /新得物品默认|\/主角\/装备/);
  } finally {
    globalThis.document = prevDoc;
  }
});

test('羁绊奖励运行时事件对齐与防抢跑守卫：CHAT_CHANGED、GENERATION_STOPPED 与设置页/面板交互契约', async () => {
  const { bindRuntimeEvents } = await import('../../src/runtime/mvuGuard.js');
  const handlers = new Map();
  const scheduledDelays = [];
  let hasPending = true;
  let resetChatCalled = 0;
  const rtStub = {
    win: {
      SillyTavern: {
        getContext: () => ({
          eventTypes: {
            CHAT_CHANGED: 'chat_id_changed',
            GENERATION_STOPPED: 'generation_stopped',
            GENERATION_ENDED: 'generation_ended',
          },
          eventSource: {
            on: (name, fn) => {
              if (!handlers.has(name)) handlers.set(name, []);
              handlers.get(name).push(fn);
            },
            removeListener: (name, fn) => {
              const arr = handlers.get(name);
              if (!arr) return;
              const idx = arr.indexOf(fn);
              if (idx >= 0) arr.splice(idx, 1);
            },
          },
        }),
      },
    },
    host: { readChatId: () => 'chat_b' },
    stops: [],
    stopped: false,
    pendingBondClamp: null,
    bondLockEnabled: true,
    readHostEventHooks: () => null,
    applyPendingSelfBoot: () => false,
    close: () => {},
    syncEntryUnread: () => {},
    refreshOpenPanel: () => {},
    frame: { contentWindow: { questHelperPanel: { resetForChatChange: () => { resetChatCalled += 1; } } } },
    entrySync: { resetForChat: () => {} },
    maintenance: {
      cancelTimer: () => {},
      resetOnPassive: () => {},
      hasAnyPendingMaintenance: () => hasPending,
      schedulePassAfter: (ms) => { scheduledDelays.push(ms); },
      scheduleMaintenance: () => {},
    },
  };

  const cleanup = bindRuntimeEvents(rtStub);
  try {
    // 1) CHAT_CHANGED：目标存档有待对齐项时调度 800ms 维护；无待对齐项时不触发多余调度
    for (const fn of (handlers.get('chat_id_changed') || [])) fn();
    assert.equal(resetChatCalled, 1);
    assert.deepEqual(scheduledDelays, [800], '切档后存在待对齐项时须自动调度 800ms 维护');

    hasPending = false;
    for (const fn of (handlers.get('chat_id_changed') || [])) fn();
    assert.deepEqual(scheduledDelays, [800], '切档后无待办时不得多余调度');

    // 2) GENERATION_STOPPED：手动停止生成后 80ms 补检存在待对齐项时调度 200ms 维护
    hasPending = true;
    for (const fn of (handlers.get('generation_stopped') || [])) fn();
    await new Promise((r) => setTimeout(r, 120));
    assert.deepEqual(scheduledDelays, [800, 200], '手动停止生成后存在待对齐项时须触发 200ms 补对齐');
  } finally {
    cleanup();
    for (const off of rtStub.stops) off();
  }

  // 3) 源码契约与设置页去重验证：防抢跑守卫、Popover 焦点恢复、设置页移除重复羁绊开关但保留底层联动能力
  const settingsSrc = fs.readFileSync(path.join(__dirname, 'src/ui/settingsPage.js'), 'utf8');
  assert.match(settingsSrc, /replySettleRemainingMs\(\{ chatCount: progressCount\(\), chatId: curChatId \}\)/, 'switchBondRewardPrefs 必须基于长周期 progressCount() 检查 MVU 落盘缓冲期');
  assert.match(settingsSrc, /const triggeredByRender = !wasSweeping && ps\.sweeping;/, 'switchBondRewardPrefs 应区分既有清扫在飞与本次 render 启动清扫');
  assert.match(settingsSrc, /!generating\(\) && !triggeredByRender && !ps\.app\?\.hasPendingBondClamp\?\.\(\) && !settleMs/, 'switchBondRewardPrefs 必须完整执行防抢跑与去重守卫');
  assert.match(settingsSrc, /ps\.app\?\.onRequestBondMaintenance\?\.\(\)/, '避让时必须委托后台维护排队兜底');

  const { renderSettingsView, switchBondLock, switchBondRewardPrefs } = await import('../../src/ui/settingsPage.js');
  const { ui: panelUi, ps: panelPs } = await import('../../src/ui/panelStore.js');
  const { BOND_LOCK_KEY, BOND_REWARD_ITEM_KEY, BOND_REWARD_SKILL_KEY } = await import('../../src/bond.js');
  assert.equal(typeof switchBondLock, 'function');
  assert.equal(typeof switchBondRewardPrefs, 'function');
  const prevStorage = globalThis.localStorage;
  const memStore = new Map();
  globalThis.localStorage = {
    getItem: (k) => (memStore.has(k) ? memStore.get(k) : null),
    setItem: (k, v) => { memStore.set(k, String(v)); },
    removeItem: (k) => { memStore.delete(k); },
  };
  const prevUiVals = { lock: panelUi.bondLockEnabled, item: panelUi.bondRewardItemEnabled, skill: panelUi.bondRewardSkillEnabled };
  const prevPsApp = panelPs.app;
  let notifiedLock = null;
  let notifiedPrefs = null;
  panelPs.app = {
    onBondLockChange: (next) => { notifiedLock = next; },
    onBondRewardPrefsChange: (next) => { notifiedPrefs = next; },
  };
  try {
    panelUi.bondLockEnabled = true;
    panelUi.bondRewardItemEnabled = true;
    panelUi.bondRewardSkillEnabled = true;
    switchBondLock(false);
    assert.equal(panelUi.bondLockEnabled, false);
    assert.equal(notifiedLock, false);
    assert.equal(memStore.get(BOND_LOCK_KEY), 'off');

    switchBondRewardPrefs({ item: false });
    assert.equal(panelUi.bondRewardItemEnabled, false);
    assert.equal(panelUi.bondRewardSkillEnabled, true);
    assert.deepEqual(notifiedPrefs, { item: false, skill: true });
    assert.equal(memStore.get(BOND_REWARD_ITEM_KEY), 'off');
    assert.equal(memStore.get(BOND_REWARD_SKILL_KEY), 'on');
  } finally {
    panelUi.bondLockEnabled = prevUiVals.lock;
    panelUi.bondRewardItemEnabled = prevUiVals.item;
    panelUi.bondRewardSkillEnabled = prevUiVals.skill;
    panelPs.app = prevPsApp;
    globalThis.localStorage = prevStorage;
  }
  const prevDocForSettings = globalThis.document;
  const makeSettingNode = (tag) => {
    const attrs = new Map();
    const clsSet = new Set();
    let ownText = '';
    const node = {
      tagName: String(tag).toUpperCase(),
      children: [],
      value: '',
      hidden: false,
      classList: {
        add: (...xs) => xs.forEach((x) => clsSet.add(x)),
        contains: (x) => clsSet.has(x),
      },
      setAttribute: (k, v) => {
        attrs.set(k, String(v));
        if (k === 'class') { clsSet.clear(); String(v).split(/\s+/).filter(Boolean).forEach((c) => clsSet.add(c)); }
      },
      getAttribute: (k) => (attrs.has(k) ? attrs.get(k) : null),
      addEventListener: () => {},
      appendChild: (it) => {
        if (it !== null && it !== undefined && it !== false) {
          node.children.push(typeof it === 'object' ? it : { textContent: String(it), children: [] });
        }
        return it;
      },
      append: (...items) => { for (const it of items) node.appendChild(it); },
    };
    Object.defineProperty(node, 'textContent', {
      get: () => ownText,
      set: (v) => { ownText = String(v ?? ''); node.children.length = 0; },
    });
    Object.defineProperty(node, 'className', {
      get: () => Array.from(clsSet).join(' '),
      set: (v) => { clsSet.clear(); String(v || '').split(/\s+/).filter(Boolean).forEach((c) => clsSet.add(c)); },
    });
    return node;
  };
  const collectSettingText = (n) => (!n ? '' : `${n.textContent || ''}${(n.children || []).map(collectSettingText).join('')}`);
  const findSettingAttrs = (n, attr, out = []) => {
    if (!n || typeof n !== 'object') return out;
    if (n.getAttribute?.(attr) !== null && n.getAttribute?.(attr) !== undefined) out.push(n);
    for (const c of n.children || []) findSettingAttrs(c, attr, out);
    return out;
  };
  globalThis.document = { createElement: makeSettingNode, createTextNode: (t) => ({ textContent: String(t), children: [] }) };
  try {
    for (const compactFlag of [false, true]) {
      const settingsTree = renderSettingsView({ compact: compactFlag });
      const settingsText = collectSettingText(settingsTree);
      assert.equal(findSettingAttrs(settingsTree, 'data-bond-lock').length, 0, '设置页不得再渲染 50 好感硬锁开关');
      assert.equal(findSettingAttrs(settingsTree, 'data-bond-reward-item').length, 0, '设置页不得再渲染羁绊纪念品开关');
      assert.equal(findSettingAttrs(settingsTree, 'data-bond-reward-skill').length, 0, '设置页不得再渲染羁绊专属技能开关');
      assert.doesNotMatch(settingsText, /角色 50 好感上限硬锁|羁绊纪念品 \/ 实用物品|羁绊专属技能|与设置页互通|右上角胶囊实时互通/);
      assert.ok(findSettingAttrs(settingsTree, 'data-edit-mode').length > 0, '设置页应保留修改模式开关');
    }
  } finally {
    globalThis.document = prevDocForSettings;
  }

  const panelSrc = fs.readFileSync(path.join(__dirname, 'src/panel.js'), 'utf8');
  assert.match(panelSrc, /target\.closest\('\.qh-bond-reward-wrap'\)/, '点击外部区域须收起羁绊奖励 Popover');
  assert.match(panelSrc, /activeInsidePop[\s\S]{0,240}querySelector\('\.qh-bond-reward-chip'\)/, 'Esc 收起 Popover 时焦点在浮层内须恢复至触发胶囊');
  assert.match(panelSrc, /resetForChatChange[\s\S]{0,1600}ui\.bondRewardMenuOpen = false;/, 'resetForChatChange 必须重置 ui.bondRewardMenuOpen');

  const runtimeSrc = fs.readFileSync(path.join(__dirname, 'src/runtime.js'), 'utf8');
  assert.match(runtimeSrc, /bindRuntimeEvents\(rt\);[\s\S]{0,180}maintenance\.hasAnyPendingMaintenance\(\)[\s\S]{0,80}maintenance\.schedulePassAfter\(800\)/, '启动重载时存在待对齐项须自动调度维护');
});

test('记忆插件隐藏旧楼层下羁绊 待开启 过期窗口与 50/100 间章延展不冻死回归', () => {
  const hidden10Chat = [{ is_user: false, is_system: true, mes: '开场白' }];
  for (let i = 0; i < 10; i += 1) {
    hidden10Chat.push({ is_user: true, is_system: true, mes: `隐藏U${i}` });
    hidden10Chat.push({ is_user: false, is_system: true, mes: `隐藏A${i}` });
  }
  for (let i = 0; i < 3; i += 1) {
    hidden10Chat.push({ is_user: true, is_system: false, mes: `近U${i}` });
    hidden10Chat.push({ is_user: false, is_system: false, mes: `近A${i}` });
  }
  const hidden12Chat = [
    { is_user: false, is_system: true, mes: '开场白' },
    ...hidden10Chat.slice(1, 21),
    { is_user: true, is_system: true, mes: '隐藏U10' },
    { is_user: false, is_system: true, mes: '隐藏A10' },
    { is_user: true, is_system: true, mes: '隐藏U11' },
    { is_user: false, is_system: true, mes: '隐藏A11' },
    ...hidden10Chat.slice(-6),
  ];
  assert.equal(effectiveChatCount(hidden10Chat), 6);
  assert.equal(effectiveChatCount(hidden12Chat), 6);
  assert.equal(progressChatCount(hidden10Chat), 26);
  assert.equal(progressChatCount(hidden12Chat), 30);

  const baseBondStat = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-4月-12日' },
    关系列表: { 艾拉: { 好感度: 50, 在场: true } },
    事件: { 任务情报板: { 区域键: '风车镇', 区域: '风车镇', 列表: [] } },
  };
  const started = startBondQuestRequest(baseBondStat, '艾拉', 50, { chat: hidden10Chat, chatCount: 6 });
  assert.equal(started.stat['事件']['任务情报板']['羁绊']['待开启']['消息数'], 26);

  // 未超 2 轮（进度 26 <= 26 + 2）：世界书端正常注入待开启羁绊线规则
  const activePendPlot = renderEjs(started.stat, { chat: hidden10Chat });
  assert.match(activePendPlot, /角色羁绊线（艾拉｜50 破冰篇｜<user> 主动邀约待启幕）/);

  // 滚动隐藏推进 2 轮后可见数虽仍为 6，但进度 30 > 26 + 2：待开启自动失效让位
  const expiredPendPlot = renderEjs(started.stat, { chat: hidden12Chat });
  assert.doesNotMatch(expiredPendPlot, /主动邀约待启幕/, '隐藏楼层下待开启超过 2 轮后仍须正常过期让位');

  // 50 档主动开启在隐藏楼层下同样走 progressChatCount（透传旧 chatCount=6 不覆盖）
  const active50Stat = {
    ...baseBondStat,
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        列表: [],
        导演状态: { 间章至消息数: 28 },
        羁绊: { 进行中: { 角色: '艾拉', 档位: 50, 类型: '破冰', 标题: '镇口谈心', 阶段: '启幕' } },
      },
    },
  };
  const extMaint = maintainQuestBoard(active50Stat, { chat: hidden10Chat, chatCount: 6 });
  assert.equal(extMaint.stat['事件']['任务情报板']['导演状态']['间章至消息数'], 34, '隐藏楼层下间章动态延展应基于真实进度 26 + 8 = 34');

  // 滚动隐藏 2 轮后，maintainQuestBoard 必须主动清理已过期的 待开启 节点
  const cleanedPendMaint = maintainQuestBoard(started.stat, { chat: hidden12Chat, chatCount: 6 });
  assert.ok(!cleanedPendMaint.skip);
  assert.equal(cleanedPendMaint.stat['事件']['任务情报板']['羁绊'], undefined, '过期 待开启 清理后空壳羁绊节点应同步移除');

  // 50 档结案收束（wrap）与 100 档结案新开（open）在隐藏楼层下均走 progressChatCount（26+2=28 / 26+6=32）
  const wrap50Stat = {
    ...baseBondStat,
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        列表: [],
        导演状态: { 间章至消息数: 40 },
        羁绊: { 解锁50: ['艾拉'] },
      },
    },
  };
  const wrapRes = computeBondMaintenance(wrap50Stat, {
    prevStat: active50Stat,
    chatCount: progressChatCount(hidden10Chat),
  });
  assert.equal(wrapRes.interludeAction?.mode, 'wrap');
  assert.equal(wrapRes.interludeAction?.until, 28);

  const active100Stat = {
    ...baseBondStat,
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        列表: [],
        羁绊: { 解锁50: ['艾拉'], 进行中: { 角色: '艾拉', 档位: 100, 类型: '终章', 标题: '终章誓约', 阶段: '二幕' } },
      },
    },
  };
  const done100Stat = {
    ...baseBondStat,
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        列表: [],
        羁绊: { 解锁50: ['艾拉'], 结案100: ['艾拉'] },
      },
    },
  };
  const open100Res = computeBondMaintenance(done100Stat, {
    prevStat: active100Stat,
    chatCount: progressChatCount(hidden10Chat),
  });
  assert.equal(open100Res.interludeAction?.mode, 'open');
  assert.equal(open100Res.interludeAction?.until, 32);

  // disableCharacterBond 与 abandonActiveBondQuest 在隐藏楼层（透传旧 chatCount=6）下同样按 progressChatCount 收束间章
  const disRes = disableCharacterBond({
    ...baseBondStat,
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        列表: [],
        导演状态: { 间章至消息数: 40 },
        羁绊: { 进行中: { 角色: '艾拉', 档位: 50, 类型: '破冰', 标题: '镇口谈心', 阶段: '启幕' } },
      },
    },
  }, '艾拉', { chat: hidden10Chat, chatCount: 6 });
  assert.equal(disRes.stat['事件']['任务情报板']['导演状态']['间章至消息数'], 28);

  const abnRes = abandonActiveBondQuest({
    ...baseBondStat,
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        列表: [],
        导演状态: { 间章至消息数: 40 },
        羁绊: { 进行中: { 角色: '艾拉', 档位: 50, 类型: '破冰', 标题: '镇口谈心', 阶段: '启幕' } },
      },
    },
  }, { chat: hidden10Chat, chatCount: 6 });
  assert.equal(abnRes.stat['事件']['任务情报板']['导演状态']['间章至消息数'], 28);
});

test('已退场角色归档极简闭环：读写/50锁跳过/世界书跳过/羁绊三层折叠区与日记同步灰化回归', () => {
  const hidden10Chat = Array.from({ length: 16 }, (_, idx) => ({ is_user: idx % 2 === 0, is_system: false, mes: `m${idx}` }));
  hidden10Chat[0].extra = { is_hidden: true };
  const diaryEntriesRaw = [
    {
      任务id: 'bond_ella_50',
      标题: '夜雨回廊的旧约',
      类别: '角色羁绊',
      区域: '风车镇',
      日期: '复兴纪元488年-4月-10日',
      结局: '完成',
      心情: '释然',
      正文: '今晚终于把那桩压在心底的旧账说清了一半。',
      角注: '他果然还是那个脾气。',
      角色附记: {
        角色: '艾拉',
        档位: 50,
        想法: '这人嘴上嫌麻烦，真出事时却半步没退。',
        态度: '肯把后背交给他的同行伙伴',
      },
    },
  ];
  const baseStat = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-4月-12日-12:00' },
    关系列表: {
      艾拉: { 好感度: 50, 在场: true, 关系: '同伴', 职业: '游侠', 生命层级: '3层' },
      米莉安: { 好感度: 15, 在场: false, 关系: '熟人', 职业: '学徒', 生命层级: '1层' },
      路人甲: { 好感度: 20, 在场: false, 关系: '路人' },
    },
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        更新日: '复兴纪元488年-4月-12日',
        列表: [],
        任务日记: diaryEntriesRaw,
        导演状态: { 间章至消息数: 40 },
        羁绊: {
          解锁50: ['艾拉'],
          已关闭: ['路人甲'],
          进行中: { 角色: '艾拉', 档位: 50, 类型: '破冰', 标题: '风车镇旧事', 阶段: '启幕' },
        },
      },
    },
  };

  // 1) 角色仅从关系列表消失时，绝不自动进入 已退场
  const disappearedStat = JSON.parse(JSON.stringify(baseStat));
  delete disappearedStat['关系列表']['米莉安'];
  const disappearedState = readBondState(disappearedStat);
  assert.deepEqual(disappearedState.departed, [], '角色从关系列表消失绝不应自动写入已退场');
  assert.equal(disappearedState.departedCharacters.length, 0);

  // 2) 标记退场：保留 解锁50，清理 进行中 并收束 50 档间章，且禁止在退场期间重新开启羁绊线
  const depRes = departCharacterBond(baseStat, '艾拉', { chat: hidden10Chat, chatCount: 6 });
  assert.ok(depRes.stat);
  const depBondNode = depRes.stat['事件']['任务情报板']['羁绊'];
  assert.deepEqual(depBondNode['已退场'], ['艾拉']);
  assert.deepEqual(depBondNode['解锁50'], ['艾拉'], '标记退场不得破坏已有 解锁50 记录');
  assert.equal(depBondNode['进行中'], undefined, '标记退场应同步清理该角色的 进行中');
  assert.equal(depRes.stat['事件']['任务情报板']['导演状态']['间章至消息数'], 18, '50 档进行中标记退场应同步收束间章');
  assert.deepEqual(depBondNode['已结算间章'], { 角色: '艾拉', 档位: 50, 至消息数: 18 }, '50 档收束间章应同步写入 已结算间章 幂等水印');
  assert.equal(
    hasPendingMaintenance(depRes.stat, { chat: hidden10Chat, historyStats: [baseStat], chatCount: 6, lastIsAssistant: true }),
    false,
    '标记退场同步落盘水印后，同楼 hasPendingMaintenance 须严格为 false 避免二次冗余维护写回',
  );

  // 2b) 脏数据共存（已退场 + 已关闭 + 残余进行中）时的前后端口径一致性
  const dirtyCoexistStat = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-4月-12日-12:00' },
    关系列表: {
      艾拉: { 好感度: 50, 在场: true, 关系: '同伴', 职业: '游侠', 生命层级: '3层' },
    },
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        更新日: '复兴纪元488年-4月-12日',
        列表: [
          { id: 'q1', 类别: '支线任务', 等级: 'C', 标题: '南坡巡查', 地点: '风车镇', 预期收益: ['10银币', '干粮'] },
          { id: 'q2', 类别: '支线任务', 等级: 'C', 标题: '磨坊清点', 地点: '风车镇', 预期收益: ['12银币', '面粉'] },
          { id: 'q3', 类别: '支线任务', 等级: 'C', 标题: '水渠疏通', 地点: '风车镇', 预期收益: ['15银币', '工具'] },
        ],
        导演状态: {
          待引爆: [{ 标题: '酒窖余波', 类型: '假象余震', 区域: '风车镇', 引信: '酒窖木桶渗出冷雾', 触发后消息数: 2, 过期消息数: 30 }],
        },
        羁绊: {
          已退场: ['艾拉'],
          已关闭: ['艾拉'],
          进行中: { 角色: '艾拉', 档位: 50, 类型: '破冰', 标题: '残余旧线', 阶段: '启幕' },
        },
      },
    },
  };
  const dirtyBondView = readBondState(dirtyCoexistStat);
  assert.equal(dirtyBondView.active, null, 'readBondState 必须过滤已退场角色的残余进行中横幅');
  assert.deepEqual(dirtyBondView.disabled, [], '已退场与已关闭共存时，已退场优先且不双显在已关闭列表');
  const dirtyPlotOut = renderEjs(dirtyCoexistStat, { source: buildWorldbookJson(assembleWorldbookSource()).entries['0'].content, chat: new Array(6).fill({}), lastUserMessageId: 5 });
  assert.doesNotMatch(dirtyPlotOut, /角色羁绊线（艾拉|残余旧线/, '已退场角色的残余进行中不得激活角色羁绊线');
  assert.doesNotMatch(dirtyPlotOut, /异常细节:/, 'v3.20.0 已下线假象余震，老档残留待引爆须静默跳过');
  const dirty100CoexistStat = JSON.parse(JSON.stringify(dirtyCoexistStat));
  dirty100CoexistStat.事件.任务情报板.羁绊.进行中.档位 = 100;
  const dirty100PlotOut = renderEjs(dirty100CoexistStat, { source: buildWorldbookJson(assembleWorldbookSource()).entries['0'].content, chat: new Array(6).fill({}), lastUserMessageId: 5 });
  assert.doesNotMatch(dirty100PlotOut, /终章静默:|角色羁绊线（艾拉/, '已退场角色的 100 档残余进行中不得触发终章静默压制常规板面');
  assert.match(dirty100PlotOut, /在板可接（仅面向 <user> 的常规本地委托/, '已退场角色的残余进行中不得将常规在板可接目录压成静音单行');

  const blockedStart = startBondQuestRequest(depRes.stat, '艾拉', 100);
  assert.match(blockedStart.error || '', /已标记退场/, '已退场角色在恢复前不得直接开启羁绊线');

  // 3) 50 单向硬锁三层均放行已退场角色，且后台维护不将其误写入 跳级50
  const lockStat = {
    关系列表: {
      旧友: { 好感度: 50, 在场: true, 关系: '旧识' },
    },
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        列表: [],
        羁绊: { 已退场: ['旧友'] },
      },
    },
  };
  const cmds = [{ type: 'set', args: ['关系列表.旧友.好感度', '58'] }];
  const cmdFilterRes = filterBondAffectionCommands({ stat_data: lockStat }, cmds, { bondLockEnabled: true });
  assert.equal(cmdFilterRes.modified, false, '第一层 50 硬锁应放行已退场角色');
  assert.equal(cmds[0].args[1], '58');

  const endedStat = JSON.parse(JSON.stringify(lockStat));
  endedStat['关系列表']['旧友']['好感度'] = 58;
  const endedRes = enforceBond50OnMvuEnded(endedStat, lockStat, { bondLockEnabled: true });
  assert.equal(endedRes.clamped, false, '第二层 50 硬锁应放行已退场角色');
  assert.equal(endedStat['关系列表']['旧友']['好感度'], 58);

  const clampRes = clampPendingBond50Stat(endedStat, ['旧友'], { bondLockEnabled: true });
  assert.equal(clampRes.skip, true, '落盘兜底 50 硬锁应放行已退场角色');

  const maintRes = computeBondMaintenance(endedStat, { bondLockEnabled: true });
  assert.equal(maintRes.changed, false, '已退场角色即使好感 > 50 也不应被写入 跳级50');

  // 4) 世界书 45-bond-state.js：即使原版未关闭 在场: true，已退场角色也跳过引子、激活态、待开启与在场附记回喂
  const wbJson = buildWorldbookJson(assembleWorldbookSource());
  const plotSrc = wbJson.entries['0'].content;
  const wbDepartedStat = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-4月-12日-12:00' },
    关系列表: {
      艾拉: { 好感度: 50, 在场: true, 关系: '同伴', 职业: '游侠', 生命层级: '3层' },
    },
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        更新日: '复兴纪元488年-4月-12日',
        列表: [],
        导演状态: { 间章至消息数: 20 },
        任务日记: diaryEntriesRaw,
        羁绊: {
          已退场: ['艾拉'],
          待开启: { 角色: '艾拉', 档位: 50, 类型: '破冰', 消息数: 5 },
        },
      },
    },
  };
  const plotDepartedOut = renderEjs(wbDepartedStat, { source: plotSrc, chat: new Array(6).fill({}), lastUserMessageId: 5 });
  assert.doesNotMatch(plotDepartedOut, /同伴羁绊记忆/, '已退场角色即使 在场:true 也不得回喂在场附记');
  assert.doesNotMatch(plotDepartedOut, /间章羁绊引子（艾拉/, '已退场角色不得触发间章轻引子');
  assert.doesNotMatch(plotDepartedOut, /角色羁绊线（艾拉/, '已退场角色不得触发待开启或激活羁绊线');

  // 5) 恢复退场：自动清除空 已退场 键，并无缝衔接原 解锁50 记录
  const restRes = restoreDepartedCharacterBond(depRes.stat, '艾拉');
  assert.ok(restRes.stat);
  assert.equal(restRes.stat['事件']['任务情报板']['羁绊']['已退场'], undefined, '已退场清空后不应保留空数组键');
  assert.deepEqual(restRes.stat['事件']['任务情报板']['羁绊']['解锁50'], ['艾拉'], '恢复后应保留原 解锁50 里程碑');

  // 6) 前端 DOM 回归：三层折叠区顺序、已离册角色展示最新附记、日记页柔灰与恢复入口
  const prevDoc = globalThis.document;
  const makeNode = (tag) => {
    const attrs = new Map();
    const clsSet = new Set();
    const listeners = new Map();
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
      addEventListener(ev, fn) { listeners.set(ev, fn); },
      click() { listeners.get('click')?.({ preventDefault() {}, stopPropagation() {} }); },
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
    // 模拟原版已从 /关系列表 删除艾拉，只保留 已退场 + 日记附记
    const uiStat = JSON.parse(JSON.stringify(depRes.stat));
    delete uiStat['关系列表']['艾拉'];
    uiStat['关系列表']['在场新友'] = { 好感度: 60, 在场: true, 关系: '同伴' };
    const fullState = readState(uiStat);
    const qb = fullState.questBoard;
    assert.deepEqual(qb.bond.departed, ['艾拉']);
    assert.equal(qb.bond.departedCharacters.length, 1);
    assert.equal(qb.bond.departedCharacters[0].inRelations, false);
    assert.equal(qb.bond.departedCharacters[0].latestBondNote?.character, '艾拉');

    let restoredFromBond = '';
    let requestedDepartFromBond = '';
    const bondTree = renderBondView(qb, {
      viewMode: 'all',
      minAffection: 50,
      hiddenOpen: false,
      departedOpen: true,
      disabledOpen: true,
      selectedChar: '在场新友',
      onRequestDepart: (name) => { requestedDepartFromBond = name; },
      onRestoreDepartedChar: (name) => { restoredFromBond = name; },
    });
    const drawerWraps = findAll(bondTree, (n) => n.classList?.contains('qh-bond-drawer-wrap'));
    assert.equal(drawerWraps.length, 3, '应依次渲染 3 个底部折叠区');
    assert.ok(drawerWraps[0].classList.contains('qh-bond-hidden-wrap'), '第 1 折叠区应为 已隐藏·低于门槛');
    assert.ok(drawerWraps[1].classList.contains('qh-bond-departed-wrap'), '第 2 折叠区应为 已退场的角色');
    assert.ok(drawerWraps[2].classList.contains('qh-bond-disabled-wrap'), '第 3 折叠区应为 已关闭的角色线');

    const depRow = findAll(bondTree, (n) => n.classList?.contains('qh-bond-departed-row'))[0];
    assert.ok(depRow);
    assert.match(collectText(depRow), /艾拉/);
    assert.match(collectText(depRow), /已破冰/);
    assert.match(collectText(depRow), /真出事时却半步没退/, '原版删除关系条目后仍应展示日记最新角色附记');
    const depRestoreBtn = findAll(depRow, (n) => n.getAttribute?.('data-bond-restore-departed') === '艾拉')[0];
    assert.ok(depRestoreBtn);
    depRestoreBtn.click();
    assert.equal(restoredFromBond, '艾拉');

    const detailDepartBtn = findAll(bondTree, (n) => n.getAttribute?.('data-bond-depart') === '在场新友')[0];
    assert.ok(detailDepartBtn, '羁绊详情页应提供标记退场按钮');
    detailDepartBtn.click();
    assert.equal(requestedDepartFromBond, '在场新友');

    // patchBondViewInPlace 在活跃角色 1->0 退场边界应返回 false 回退全量渲染
    const allDepartedStat = JSON.parse(JSON.stringify(uiStat));
    allDepartedStat['事件']['任务情报板']['羁绊']['已退场'] = ['艾拉', '在场新友'];
    delete allDepartedStat['关系列表']['米莉安'];
    const allDepartedQb = readState(allDepartedStat).questBoard;
    assert.equal(allDepartedQb.bond.characters.length, 0);
    assert.equal(patchBondViewInPlace(bondTree, allDepartedQb, { viewMode: 'all', minAffection: 50 }), false, '活跃角色归零时 patchBondViewInPlace 须返回 false 回退全量渲染');

    // 日记页同步灰化 + 恢复按钮（不改写日记本体）
    let restoredFromDiary = '';
    const diaryTreeDeparted = renderDiaryView(qb, {
      selectedIndex: 0,
      onRestoreDepartedChar: (name) => { restoredFromDiary = name; },
    });
    const diaryIdxRow = findAll(diaryTreeDeparted, (n) => n.classList?.contains('qh-diary-index-item'))[0];
    const diaryArticle = findAll(diaryTreeDeparted, (n) => n.classList?.contains('qh-diary-entry'))[0];
    const diaryBondNote = findAll(diaryTreeDeparted, (n) => n.classList?.contains('qh-diary-bond-note'))[0];
    assert.ok(diaryIdxRow.classList.contains('is-departed'), '退场角色日记目录项应同步柔灰');
    assert.match(collectText(diaryIdxRow), /已退场/);
    assert.ok(diaryArticle.classList.contains('is-departed'), '退场角色日记正文页应同步柔灰');
    assert.ok(diaryBondNote.classList.contains('is-departed'), '退场角色附记卡应同步柔灰');
    const diaryRestoreBtn = findAll(diaryTreeDeparted, (n) => n.getAttribute?.('data-diary-restore-departed') === '艾拉')[0];
    assert.ok(diaryRestoreBtn);
    diaryRestoreBtn.click();
    assert.equal(restoredFromDiary, '艾拉');

    // 恢复后日记自动恢复原色，并提供标记退场入口
    const restoredQb = readState(restRes.stat).questBoard;
    let diaryDepartReq = '';
    const diaryTreeRestored = renderDiaryView(restoredQb, {
      selectedIndex: 0,
      onRequestDepart: (name) => { diaryDepartReq = name; },
    });
    const restoredArticle = findAll(diaryTreeRestored, (n) => n.classList?.contains('qh-diary-entry'))[0];
    assert.equal(restoredArticle.classList.contains('is-departed'), false, '恢复后日记应自动恢复原色');
    const diaryDepartBtn = findAll(diaryTreeRestored, (n) => n.getAttribute?.('data-diary-depart') === '艾拉')[0];
    assert.ok(diaryDepartBtn, '已写过羁绊日记的活跃角色详情页应提供标记退场按钮');
    diaryDepartBtn.click();
    assert.equal(diaryDepartReq, '艾拉');
  } finally {
    globalThis.document = prevDoc;
  }
});

test('羁绊提示词原地精修：以果代因回喂、跨回合悬置分歧与第一人称日记防全知剖析（双条目与单条目同步）', () => {
  const wbJson = buildWorldbookJson(assembleWorldbookSource());
  const plotSrc = wbJson.entries['0'].content;
  const updateSrc = wbJson.entries['1'].content;
  const allSrc = assembleWorldbookSource();

  const bondStat = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-4月-12日-12:00' },
    关系列表: {
      艾拉: { 好感度: 50, 在场: true, 关系: '同伴', 职业: '游侠', 生命层级: '3层' },
    },
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        更新日: '复兴纪元488年-4月-12日',
        列表: [],
        任务日记: [
          {
            任务id: 'bond_ella_50',
            标题: '雨夜旧约',
            类别: '角色羁绊',
            区域: '风车镇',
            日期: '复兴纪元488年-4月-10日',
            结局: '完成',
            心情: '坦然',
            正文: '记下今晚的话。',
            角注: '行吧。',
            角色附记: {
              角色: '艾拉',
              档位: 50,
              想法: '虽然嘴上还是不饶人，但至少不用再互相提防。',
              态度: '愿意并肩同行的老搭档',
            },
          },
        ],
        羁绊: {
          进行中: { 角色: '艾拉', 档位: 50, 类型: '破冰', 标题: '风车镇旧事', 阶段: '推进中', 摘要: '酒坊失窃牵出旧人', 引导: '去旧水车旁碰头' },
        },
      },
    },
  };

  const plotOut = renderEjs(bondStat, { source: plotSrc });
  const allOut = renderEjs(bondStat, { source: allSrc });
  const updateBondOnlyOut = renderEjs(bondStat, { source: updateSrc });

  // 1) 同伴羁绊记忆回喂「以果代因」（兼容心理分寸，且去除了末尾重复句）
  for (const [label, txt] of [['plot', plotOut], ['all', allOut]]) {
    assert.match(txt, /同伴羁绊记忆（仅在场角色，避免遗忘或无故冷淡；`内心评价` 与 `关系定义` 仅作幕后参考，自然融入神态、措辞、行为与心理分寸，不直接复述原话；当前剧情或好感度更高时以当前亲密程度为准）:/, `${label} 应包含同伴羁绊记忆以果代因与心理分寸兼容约束`);
    assert.match(txt, /分歧与介怀可跨回合保留，不必急于同轮解释化解/, `${label} 应包含防单回合速通讲和约束`);
  }

  // 1b) 单条目 all 模式在 50 档已激活态应补齐 起因/当前线索 且不再重复输出启幕句
  assert.match(allOut, /｜起因：酒坊失窃牵出旧人｜当前线索：去旧水车旁碰头/, 'all 模式进行中羁绊应回喂起因与当前线索');
  assert.doesNotMatch(allOut, /本轮启幕按角色性格/, 'all 模式进行中羁绊不应再输出启幕句');

  // 2) update 侧 bond_only 与混合分支两处第一人称羁绊日记防「心理学家病」
  assert.match(updateBondOnlyOut, /保留角色主观视角、未说透的顾虑与留白，不写全知式心理剖析、感伤金句或表白套话/, 'update bond_only 分支应包含防全知心理剖析约束');
  const mixedStat = JSON.parse(JSON.stringify(bondStat));
  mixedStat['任务列表'] = { '酒坊铜阀失窃': { 状态: '进行中' } };
  mixedStat['事件']['任务情报板']['列表'] = [
    { id: 'loc_1', 类别: '本地主线', 等级: 'C', 标题: '酒坊铜阀失窃', 地点: '风车镇', 预期收益: ['50银币', '零件', '人情'] },
  ];
  const updateMixedOut = renderEjs(mixedStat, { source: updateSrc });
  assert.match(updateMixedOut, /保留角色主观视角、未说透的顾虑与留白，不写全知式心理剖析、感伤金句或表白套话/, 'update 混合分支应同步包含防全知心理剖析约束');
});
