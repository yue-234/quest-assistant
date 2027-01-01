import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ejsSource,
  renderEjs,
  assertCleanOutput,
  questBoardState,
  createMiniDom,
} from '../helpers/env.mjs';
import { renderQuestRewardsBox, renderReceiptsStrip } from '../../src/ui/rewardsAndReceipts.js';

const plotSrc = ejsSource
  .replace("const _wbRole = 'all';", "const _wbRole = 'plot';")
  .replace('// @role all', '// @role plot');
const updateSrc = ejsSource
  .replace("const _wbRole = 'all';", "const _wbRole = 'update';")
  .replace('// @role all', '// @role update');

test('exp/living-story：init 薄引子生成规范（无预制真相与预期收益、风土差异检验、对象字典优先、零假象余震）', () => {
  const stat = {
    世界: { 地点: '海风港-下港码头', 时间: '复兴纪元488年-4月-16日' },
    主角: { 生命层级: '二层' },
    任务列表: {},
    事件: {},
  };
  const updOut = renderEjs(stat, { source: updateSrc });
  const plotOut = renderEjs(stat, { source: plotSrc });
  assertCleanOutput(updOut, 'living-init-update');
  assert.ok(plotOut.includes('<任务情报板>'));
  assert.doesNotMatch(plotOut, /严禁|务必|切勿|底牌|玩家/);

  assert.match(updOut, /生成规格（薄引子架构；品质与禁项沿用<任务与委托规则>/);
  assert.match(updOut, /换到其他城邦不应直接成立/);
  assert.match(updOut, /字段（极简薄引子，禁止预写 `真相`、`预期收益`、`阶段`、`现状`、`进展`）:/);
  assert.match(updOut, /`列表` 优先用短 ID 对象字典便于增量增删/);
  assert.doesNotMatch(updOut, /稀缺伏笔槽|假象余震|余震引信|｜后段：|设计任务与 `真相` 时/);
  assert.doesNotMatch(updOut, /严禁|务必|切勿|底牌|玩家/);
});

test('exp/living-story：本地主线原地立项与原地演进（1600 三条铁律 + 单任务绑定 + 防卷宗剧透 + 对象型增量刷新保护）', () => {
  const baseStat = {
    世界: { 地点: '苍风王国-星辉城', 时间: '复兴纪元488年-5月-10日' },
    任务列表: {
      旧盐堤的夜哨: { 状态: '进行中', 地点: '星辉城·旧盐堤', 进展: '已前往旧盐堤查看' },
    },
    事件: {
      任务情报板: {
        区域键: 'xinghui',
        区域: '星辉城',
        更新日: '复兴纪元488年-5月-10日',
        余波: { 星辉城: ['[黄]【盐税吃紧】码头盐价连涨三日。'] },
        列表: {
          q1: {
            id: 'q1',
            类别: '本地主线',
            等级: 'B',
            标题: '旧盐堤的夜哨',
            方式: '悬赏',
            引导: '码头告示栏',
            地点: '星辉城·旧盐堤',
            摘要: '退潮后的旧盐堤夜里渗出微光，管事公开悬赏查明异响并保住头批海盐。',
            更新日: '复兴纪元488年-5月-10日',
          },
          q2: {
            id: 'q2',
            类别: '支线任务',
            等级: 'C',
            标题: '清点漏雨的盐麻袋',
            方式: '委托',
            引导: '盐仓记账棚',
            地点: '星辉城·码头',
            摘要: '帮管事清点一批受潮麻袋，定额 60 银币。',
          },
          q3: {
            id: 'q3',
            类别: '本地主线',
            等级: 'C',
            标题: '灰锚酒馆的缺页账簿',
            方式: '调查',
            引导: '灰锚酒馆',
            地点: '星辉城·下港',
            摘要: '酒馆老板丢了一本记着船员赊账的旧账簿，酬劳 90 银币。',
            更新日: '复兴纪元488年-5月-10日',
          },
          q4: {
            id: 'q4',
            类别: '支线任务',
            等级: 'D',
            标题: '修补防波堤灯架',
            方式: '委托',
            引导: '灯塔工坊',
            地点: '星辉城·外堤',
            摘要: '帮灯塔学徒送两根备用铜杆，酬劳 40 银币。',
          },
        },
      },
    },
  };

  // 刚接取、未写阶段：触发原地立项指引 + 1600 演进引导
  const p1 = renderEjs(baseStat, { source: plotSrc });
  const u1 = renderEjs(baseStat, { source: updateSrc });
  assertCleanOutput(u1, 'living-start-update');
  assert.match(p1, /防早泄与步幅:/);
  assert.match(p1, /有感阻力不卡关:/);
  assert.match(p1, /自由生长:/);
  assert.match(p1, /演进引导: 本条尚未进入起势阶段[\s\S]*不提前定性或跨地直达/);
  assert.match(p1, /途中遇到第一处环境或路线阻滞、可疑痕迹或第三方介入就停在现场交由 <user> 应对/);
  assert.match(p1, /接取未到场委托先停在打听或出发前，不同轮跨地直达；<user> 休整或无意深入时不主动招揽，刚接取或结案当轮不顺带引出其他条目/);
  assert.match(u1, /原地立项（首次实质介入时在 `\/事件\/任务情报板\/列表\/q1` 下逐键 insert 子路径如 `\.\.\.\/阶段`，不覆写整条对象/);
  assert.match(u1, /`人物` 与 `现状` 仅写公开已知信息，尚未到场时仅记已接触或提及的人物与出发前情况，不同轮跨地凑齐字段/);
  assert.match(u1, /非 <user> 公开人物与处境[\s\S]*无旁人写空串/);
  assert.match(u1, /`纪要`=\[\]（首轮保持空数组）/);
  assert.match(u1, /接取新版 `本地主线` 按下方「原地立项」逐键 `insert` 子路径（待接项按标注的「键\/索引」，不覆写整条对象）/);
  assert.doesNotMatch(p1, /接单|一键化解|跳去见|顺嘴推销/);
  assert.doesNotMatch(u1, /接单|一键化解|若仅在|顺嘴推销/);
  // 微词条池不被截断：后排词条（现场调试、通用与悬疑词条）全部进入原地立项候选池
  for (const tag of ['现场调试', '遵守禁忌', '控制损失', '隐秘行动', '核实真伪', '活捉审问']) {
    assert.ok(u1.includes(tag), `原地立项微词条池不应截断遗漏「${tag}」`);
  }
  assert.doesNotMatch(u1, /展开后段|假象余震/);

  // 已立项进入起势：1600 单任务展示公开动态 + 后台定调 + 必碰阻力；update 产出原地演进 Patch
  const activeStat = structuredClone(baseStat);
  Object.assign(activeStat.事件.任务情报板.列表.q1, {
    阶段: '起势',
    定调: '生态渗水与劳资摩擦，不硬拐幕后阴谋',
    阻力: '控制损失',
    人物: '独臂老盐工巴顿｜盐堤管事',
    现状: '夜探旧盐堤撞见巴顿私撬暗闸，巡港提灯正沿防波堤逼近。',
    纪要: ['接下盐堤夜哨悬赏，夜探码头听见堤脚低沉刮擦声。'],
  });
  const p2 = renderEjs(activeStat, { source: plotSrc });
  const u2 = renderEjs(activeStat, { source: updateSrc });
  assertCleanOutput(u2, 'living-active-update');
  assert.match(p2, /出场人物: 独臂老盐工巴顿｜盐堤管事/);
  assert.match(p2, /当前现状: 夜探旧盐堤撞见巴顿私撬暗闸/);
  assert.doesNotMatch(p2, /公开动态:/);
  assert.match(p2, /前情纪要: 接下盐堤夜哨悬赏/);
  assert.match(p2, /后台定调: 生态渗水与劳资摩擦，不硬拐幕后阴谋/);
  assert.match(p2, /本拍步幅: 聚焦接洽、启程与第一层阻碍；遇到第一处阻滞、痕迹或第三方就停下，单纯抵达不算`变局`/);
  assert.match(p2, /必碰阻力（强推留瑕疵，不给圆满额外收获）：\[控制损失\]/);
  assert.match(p2, /收益边界:.*实物 D~C 级 1 件，B~S 级 1~2 件/);
  assert.match(p2, /品质按任务等级封顶（D普通\/C优良\/B稀有\/A史诗\/S传说/);
  assert.doesNotMatch(p2, /降 1 档|降档结算/);
  assert.match(u2, /按剧情引导条的自然结算结果入库/);
  assert.doesNotMatch(u2, /品质按任务等级封顶|降 1 档|降档结算/);
  const all2 = renderEjs(activeStat);
  assert.match(all2, /实物 D~C 级 1 件，B~S 级 1~2 件/);
  assert.match(all2, /品质按任务等级封顶/);
  assert.match(p2, /C 级禁用武器、防具与装备图纸/);
  const genStat = structuredClone(activeStat);
  genStat.事件.任务情报板.奖励尺度 = 'generous';
  const p2Gen = renderEjs(genStat, { source: plotSrc });
  assert.match(p2Gen, /核心秘藏可\+1 档，最高神话/);
  assert.match(p2Gen, /C 级禁用武器与防具，D~B 级禁用技能书/);
  assert.match(u2, /原地演进（当前`起势`；常规推进用 `replace \/事件\/任务情报板\/列表\/q1\/现状` 并同步 `\/任务列表` 进展/);
  assert.match(u2, /有新出场公开人物用 `replace \/事件\/任务情报板\/列表\/q1\/人物`（单行字符串，禁止 `\/-`）/);
  assert.match(u2, /`人物` 不填 <user>）/);
  assert.match(u2, /同步更新 `\/任务列表\/<任务名>\/进展`（简短公开进度）与地点/);
  assert.match(u2, /更新 `\/事件\/任务情报板\/余波\/<区域名或世界>`（值为字符串数组/);
  assert.match(u2, /单纯抵达不算）跨入`变局`时 `replace \/事件\/任务情报板\/列表\/q1\/阶段`/);
  assert.match(u2, /本地主线或剧情任务结案且留下可见变化/);
  assert.match(u2, /仅在本轮有真实风土体验且不重复本轮日记正文内容时/);
  assert.match(u2, /在板待接[\s\S]*\[主线\|C\|键:q3\]灰锚酒馆的缺页账簿/);
  assert.match(u2, /按标注的「键\/索引」（非标题）在 `\/事件\/任务情报板\/列表\/<键或索引>` 逐键 `insert`：`阶段`="起势"[\s\S]*未到场时仅按已知填写，不同轮跨地凑齐/);

  // 0 锁定纯口语接取：待接笔记标题行应提示无摘要外新线索时不写入，且在板可接带纯口语接取防跨地
  const pendingOnlyStat = structuredClone(baseStat);
  pendingOnlyStat.任务列表 = {};
  const uPendingMention = renderEjs(pendingOnlyStat, { source: updateSrc, chat: [{ is_user: true, mes: '我想接旧盐堤的夜哨' }] });
  assert.match(uPendingMention, /行动笔记对象（路径 `\/事件\/任务情报板\/笔记\/<笔记键>`，不改写其他任务键；刚接取且无摘要外新线索时不写入/);
  const pOral = renderEjs(pendingOnlyStat, { source: plotSrc, chat: [{ is_user: true, mes: '把那个盐堤夜里响动那单记我名下' }] });
  assert.match(pOral, /接取未到场委托先停在打听或出发前，不同轮跨地直达/);

  // 终局阶段：本拍步幅切换为终局，且 update 不再提示 replace .../阶段（防把阶段误写为脏值）
  const climaxStat = structuredClone(activeStat);
  climaxStat.事件.任务情报板.列表.q1['阶段'] = '终局';
  const pClimax = renderEjs(climaxStat, { source: plotSrc });
  const uClimax = renderEjs(climaxStat, { source: updateSrc });
  assertCleanOutput(uClimax, 'living-climax-update');
  assert.match(pClimax, /本拍步幅: 核心冲突摊开并进入最终处置与善后/);
  assert.match(uClimax, /原地演进（当前`终局`[\s\S]*完结同轮按「完结移出」删除/);
  assert.doesNotMatch(uClimax, /replace \/事件\/任务情报板\/列表\/q1\/阶段/);

  // 人物若被模型偶发写成数组，世界书与前端解析均应自动拼接为单行字符串兜底；现状若误抄模板前缀应双端剥离且不误伤正文
  const arrPeopleStat = structuredClone(activeStat);
  arrPeopleStat.事件.任务情报板.列表.q1['人物'] = ['老盐工巴顿', '堤岸管事哈根'];
  arrPeopleStat.事件.任务情报板.列表.q1['现状'] = '出场人物：公会女接待员｜巴恩｜托比｜现状：出场人物：巴恩｜现状：米洛汇报了目前的现状：假发悬在断刺上。';
  const pArrPeople = renderEjs(arrPeopleStat, { source: plotSrc });
  assert.match(pArrPeople, /出场人物: 老盐工巴顿｜堤岸管事哈根/);
  assert.match(pArrPeople, /当前现状: 米洛汇报了目前的现状：假发悬在断刺上。/);
  assert.doesNotMatch(pArrPeople, /当前现状: (?:公开动态|出场人物|现状)/);
  const parsedBoardArr = questBoardState(arrPeopleStat);
  const parsedQ1 = parsedBoardArr.items.find((x) => x.id === 'q1');
  assert.equal(parsedQ1?.storyPeople, '老盐工巴顿｜堤岸管事哈根');
  assert.equal(parsedQ1?.storyStatus, '米洛汇报了目前的现状：假发悬在断刺上。');

  // 新两行格式（换行分隔、无竖线）同样应完整剥离
  const twoLineStat = structuredClone(activeStat);
  twoLineStat.事件.任务情报板.列表.q1['现状'] = '出场人物: 巴恩｜托比\n当前现状: 假发悬在断刺上。';
  assert.equal(questBoardState(twoLineStat).items.find((x) => x.id === 'q1')?.storyStatus, '假发悬在断刺上。');
  assert.match(renderEjs(twoLineStat, { source: plotSrc }), /当前现状: 假发悬在断刺上。/);

  // 仅含控制键（如生成偏好）时，init 模式必须走补建路径禁止整块覆写
  const ctrlOnlyStat = {
    世界: { 地点: '矮人领-铁炉堡-熔炉广场', 时间: '复兴纪元488年-4月-18日' },
    事件: { 任务情报板: { 生成偏好: { 版本: 2, 大类: { mystery: 'off' } } } },
  };
  const uCtrlOnly = renderEjs(ctrlOnlyStat, { source: updateSrc });
  assertCleanOutput(uCtrlOnly, 'living-ctrl-only-init');
  assert.match(uCtrlOnly, /`\/事件\/任务情报板` 已存在且仅含控制字段（禁止对其执行 `insert` 或 `replace`，无需再建空对象）/);
  assert.match(uCtrlOnly, /补建任务情报板基础字段（按上方路径逐键 `insert`）：/);

  // 已有笔记桶时，提示须强制以完整对象写入，禁止拆写子字段
  const noteStat = structuredClone(activeStat);
  noteStat.事件.任务情报板.笔记 = {
    q1: { c1: { 来源: '管事', 标签: '夜光异响', 状态: '备忘', 内容: '退潮后地窖传出刮擦声。' } },
  };
  const uNote = renderEjs(noteStat, { source: updateSrc });
  assert.match(uNote, /以完整对象 `insert \/事件\/任务情报板\/笔记\/<笔记键>\/<可用键>`（禁止拆写子字段/);

  // 跨城迁入时，对象型列表仅移除未锁定旧键 q2、不整块覆写已接取的 q1
  const relocStat = structuredClone(activeStat);
  relocStat.世界.地点 = '钢铁城邦-铁炉堡';
  const uReloc = renderEjs(relocStat, { source: updateSrc });
  assertCleanOutput(uReloc, 'living-reloc-update');
  assert.match(uReloc, /对象型 `列表` 禁止整块覆写已接取或锁定项：先 `remove` 未锁定旧键（`\/事件\/任务情报板\/列表\/q2`、`\/事件\/任务情报板\/列表\/q3`、`\/事件\/任务情报板\/列表\/q4`）/);
  assert.match(uReloc, /保留动态：阶段:起势 \/ 定调:生态渗水与劳资摩擦/);
});

test('exp/living-story：四大类偏好关闭悬疑交涉时贯通生成与原地立项定调护栏，且兼容老档真相与 3 栏预期收益', () => {
  const prefStat = {
    世界: { 地点: '苍风王国-星辉城', 时间: '复兴纪元488年-5月-12日' },
    任务列表: {
      城郊旧案: { 状态: '进行中', 地点: '星辉城' },
    },
    事件: {
      任务情报板: {
        区域键: 'xinghui',
        区域: '星辉城',
        更新日: '复兴纪元488年-5月-12日',
        生成偏好: { 版本: 2, 大类: { combat: 'prefer', mystery: 'off' } },
        列表: [
          {
            id: 'legacy1',
            类别: '本地主线',
            等级: 'B',
            标题: '城郊旧案',
            方式: '委托',
            引导: '公会板',
            地点: '星辉城',
            摘要: '旧档测试任务。',
            预期收益: ['精钢护腕', '稀有草药', '120银币'],
            真相: '【正面强攻】[攻打弱点]前段表层阻力｜后段：核心症结与结算路径',
            展开: false,
          },
          {
            id: 'dyn1',
            类别: '本地主线',
            等级: 'C',
            标题: '风车谷的断翼狮鹫',
            方式: '悬赏',
            引导: '公会板',
            地点: '星辉城·风车谷',
            摘要: '风车谷盘踞着一只断翼狮鹫，农会悬赏驱离，定额 120 银币。',
          },
        ],
      },
    },
  };

  // 老档真相中的 ｜后段： 应自动清洗拼接为单段，且继续兼容 3 栏预期收益兑现 Patch
  const chat = [{ is_user: true, mes: '我想接风车谷的断翼狮鹫' }];
  const pOut = renderEjs(prefStat, { source: plotSrc, chat });
  const uOut = renderEjs(prefStat, { source: updateSrc, chat });
  assert.match(pOut, /后台实情: 【正面强攻】前段表层阻力；核心症结与结算路径/);
  assert.doesNotMatch(pOut, /｜后段：/);
  assert.match(pOut, /已关闭悬疑交涉：禁止将委托或事态改写为雇主骗局/);
  assert.match(uOut, /兑现Patch：/);
  assert.match(uOut, /已关闭悬疑交涉：禁止将委托或事态改写为雇主骗局/);
  // 关闭悬疑交涉时，原地立项池应剔除悬疑微词条，同时保留后排工坊/通用微词条
  assert.match(uOut, /现场调试/);
  assert.match(uOut, /控制损失/);
  assert.doesNotMatch(uOut, /核实真伪|活捉审问/);

  // 「★偏好」大类应优先拉动题材破框种子（至少命中 1 条对应偏好大类切面）
  const craftSeedTexts = [
    '挑剔名厨重金求购的稀有魔物食材',
    '孤僻工匠悬赏征求的罕见原料',
    '走失在郊野的珍稀驯养魔宠',
  ];
  for (const day of ['复兴纪元488年-5月-1日', '复兴纪元488年-5月-5日', '复兴纪元488年-5月-9日', '复兴纪元488年-5月-13日', '复兴纪元488年-5月-17日']) {
    const craftPrefInit = {
      世界: { 地点: '苍风王国-星辉城', 时间: day },
      事件: { 任务情报板: { 生成偏好: { 版本: 2, 大类: { craft: 'prefer' } } } },
    };
    const uCraft = renderEjs(craftPrefInit, { source: updateSrc });
    assert.ok(
      craftSeedTexts.some((t) => uCraft.includes(t)),
      `craft 偏好在 ${day} 的题材破框应至少命中 1 条生产建造切面`,
    );
  }
  const mysterySeedTexts = [
    '冒名顶替者的通缉与城外追捕',
    '当地居民反复出现的同一梦境',
    '条款苛刻的离奇遗嘱风波',
  ];
  for (const day of ['复兴纪元488年-6月-1日', '复兴纪元488年-6月-5日', '复兴纪元488年-6月-9日']) {
    const mysPrefInit = {
      世界: { 地点: '苍风王国-星辉城', 时间: day },
      事件: { 任务情报板: { 生成偏好: { 版本: 2, 大类: { mystery: 'prefer' } } } },
    };
    const uMys = renderEjs(mysPrefInit, { source: updateSrc });
    assert.ok(
      mysterySeedTexts.some((t) => uMys.includes(t)),
      `mystery 偏好在 ${day} 的题材破框应至少命中 1 条悬疑交涉切面`,
    );
  }
});

test('exp/living-story：前端纯黑箱状态解析、卷宗动态进展与主线封蜡回执（排除支线/事件链/原版）', () => {
  const prevDoc = globalThis.document;
  const createNode = (tag) => ({
    tagName: String(tag).toUpperCase(),
    className: '',
    attrs: {},
    children: [],
    setAttribute(k, v) { this.attrs[k] = String(v); },
    getAttribute(k) { return this.attrs[k]; },
    addEventListener() {},
    appendChild(c) {
      if (c != null && c !== false) this.children.push(c);
      return c;
    },
    append(...items) {
      for (const item of items) {
        if (item == null || item === false) continue;
        this.children.push(typeof item === 'string' ? { textContent: item, children: [] } : item);
      }
    },
    get textContent() { return this.children.map((c) => c.textContent || '').join(''); },
    set textContent(v) { this.children = [{ textContent: String(v), children: [] }]; },
    findAll(pred, out = []) {
      if (pred(this)) out.push(this);
      for (const c of this.children) if (c && typeof c.findAll === 'function') c.findAll(pred, out);
      return out;
    },
  });
  globalThis.document = {
    createElement: createNode,
    createElementNS: (_ns, tag) => createNode(tag),
    createTextNode: (t) => ({ textContent: String(t), children: [] }),
  };
  try {
    const stat = {
      世界: { 地点: '苍风王国-星辉城', 时间: '复兴纪元488年-5月-12日' },
      任务列表: {
        旧盐堤的夜哨: { 状态: '进行中', 地点: '星辉城·旧盐堤', 进展: '已前往旧盐堤' },
      },
      事件: {
        任务情报板: {
          区域键: 'xinghui',
          区域: '星辉城',
          更新日: '复兴纪元488年-5月-12日',
          列表: {
            q1: {
              id: 'q1',
              类别: '本地主线',
              等级: 'B',
              标题: '旧盐堤的夜哨',
              方式: '悬赏',
              引导: '码头告示栏',
              地点: '星辉城·旧盐堤',
              摘要: '查明旧盐堤夜光，定额 180 银币。',
              阶段: '变局',
              定调: '绝不能泄露的后台定调',
              阻力: '控制损失',
              人物: '独臂老盐工巴顿｜盐堤管事',
              现状: '石匠行会当场撕破脸，大潮将在今夜回涨。',
              纪要: ['夜探盐堤救下巴顿。'],
            },
          },
        },
      },
    };
    const qb = questBoardState(stat);
    assert.equal(qb.items.length, 1);
    const it = qb.items[0];
    assert.equal(it.storyStage, '变局');
    assert.equal(it.storyPeople, '独臂老盐工巴顿｜盐堤管事');
    assert.equal(it.storyStatus, '石匠行会当场撕破脸，大潮将在今夜回涨。');
    assert.deepEqual(it.storyRecaps, ['夜探盐堤救下巴顿。']);
    assert.equal(it.isFreeExplore, false);
    assert.equal('storyTone' in it, false, '前端状态对象禁止暴露后台定调');
    assert.equal('storyObstacle' in it, false, '前端状态对象禁止暴露后台阻力');

    // 无预期收益的常规城镇本地主线显示精简版「报酬与收获 · 随事态结算」，去掉嵌套虚线框与重复文案
    const rwEl = renderQuestRewardsBox(it);
    assert.equal(rwEl.className.includes('is-compact-note'), true);
    assert.match(rwEl.textContent, /报酬与收获 · 随事态结算/);
    assert.match(rwEl.textContent, /明面报酬见摘要，其余随事态推进与表现自然结算/);
    assert.doesNotMatch(rwEl.textContent, /按委托约定与实际表现自然结算/);
    assert.equal(rwEl.findAll((n) => String(n.className || '').includes('qh-quest-reward-empty')).length, 0);
    assert.doesNotMatch(rwEl.textContent, /机遇探索 · 自由收获/);

    // 回执封蜡质感：仅本地主线/剧情任务命中，严格排除支线、事件链与原版任务
    const rcEl = renderReceiptsStrip([
      { id: 'r1', category: '本地主线', rank: 'B', displayTitle: '旧盐堤的夜哨', outcome: 'done', diaryIndex: 0 },
      { id: 'r2', category: '支线任务', rank: 'C', displayTitle: '清点盐袋', outcome: 'done', diaryIndex: -1 },
      { id: 'r3', category: '本地主线', rank: '事件链', displayTitle: '异界来客', outcome: 'done', isEventChainReceipt: true },
      { id: 'r4', category: '支线任务', rank: '原版', displayTitle: '原版任务', outcome: 'done', isFormalId: true },
    ]);
    const cards = rcEl.findAll((n) => String(n.className || '').includes('qh-receipt-card'));
    assert.equal(cards.length, 4);
    assert.equal(cards[0].className.includes('is-chronicle-seal'), true);
    assert.match(cards[0].textContent, /此段始末已封蜡入册，风物与见闻自有留痕/);
    assert.equal(cards[1].className.includes('is-chronicle-seal'), false);
    assert.equal(cards[2].className.includes('is-chronicle-seal'), false);
    assert.equal(cards[3].className.includes('is-chronicle-seal'), false);
  } finally {
    globalThis.document = prevDoc;
  }
});

test('exp/living-story：高阶裁撤低阶支线、自由空位补板门控与跨区剧情追加闭环', () => {
  // 1) 4 层及以上在城镇 init / 机遇探索 / 野外重扫时统一裁撤低阶支线，且公会板多条保底 1 条公开
  const highInitStat = {
    主角: { 生命层级: '第五层级', 等级: 18 },
    世界: { 地点: '瓦伦蒂亚-中城区', 时间: '复兴纪元488年-6月-1日' },
  };
  const uHighInit = renderEjs(highInitStat, { source: updateSrc });
  assert.match(uHighInit, /类别`（本地主线）、`等级`（D~S）/);
  assert.match(uHighInit, /优先非公开渠道，多条时留 1 条在公会板公开展示/);
  assert.match(uHighInit, /生成 2~3 条本地主线薄引子/);
  assert.doesNotMatch(uHighInit, /支线任务（|2~3 条支线任务|支线最高 B 级|避免连续生成 D 级/);

  const highOppInit = {
    主角: { 生命层级: '第四层级', 等级: 14 },
    世界: { 地点: '瓦伦蒂亚-中城区', 时间: '复兴纪元488年-6月-1日' },
    事件: { 任务情报板: { 行动立场: 'opportunity' } },
  };
  const uHighOpp = renderEjs(highOppInit, { source: updateSrc });
  assert.match(uHighOpp, /生成 2 条本地主线薄引子（全部非公开）/);
  assert.doesNotMatch(uHighOpp, /支线任务（|1~2 条支线机遇/);

  const highWildRescan = {
    主角: { 生命层级: '第五层级', 等级: 18 },
    世界: { 地点: '无尽树海', 时间: '复兴纪元488年-6月-1日' },
    事件: {
      任务情报板: {
        区域键: '无尽树海',
        区域: '无尽树海',
        更新日: '复兴纪元488年-6月-1日',
        待重扫: { 消息数: '2', 进度: '2', 花费FP: 100 },
        列表: {},
      },
    },
  };
  const uHighWild = renderEjs(highWildRescan, {
    source: updateSrc,
    chat: [{ is_user: true, mes: '继续探索无尽树海' }],
    lastUserMessageId: 0,
  });
  assert.match(uHighWild, /2~3 条 `本地主线`/);
  assert.match(uHighWild, /全部为本地主线/);
  assert.doesNotMatch(uHighWild, /1~2 条 `支线任务`|1~2 条支线/);

  // 2) 低阶（3 层与未初始化 0 层）保持原有支线配额与 3 层 C~B 锚定
  const tier3Init = {
    主角: { 生命层级: '第三层级', 等级: 10 },
    世界: { 地点: '瓦伦蒂亚-中城区', 时间: '复兴纪元488年-6月-1日' },
  };
  const uTier3 = renderEjs(tier3Init, { source: updateSrc });
  assert.match(uTier3, /支线任务（2~3 条，D~B 级/);
  assert.match(uTier3, /在当地上限内优先 C~B 级，避免连续生成 D 级低价委托/);
  assert.match(uTier3, /至少 1~2 条走公开渠道供公会板展示/);

  const tier0Init = {
    世界: { 地点: '瓦伦蒂亚-中城区', 时间: '复兴纪元488年-6月-1日' },
  };
  const uTier0 = renderEjs(tier0Init, { source: updateSrc });
  assert.match(uTier0, /支线任务（2~3 条，D~B 级/);

  // 3) 高阶补板阈值改用自由未接未锁数 < 1：留 1 条自由未接时不补板；仅剩锁定项时正常补板
  const highOneFree = {
    主角: { 生命层级: '第五层级', 等级: 18 },
    世界: { 地点: '瓦伦蒂亚-中城区', 时间: '复兴纪元488年-6月-2日' },
    事件: {
      任务情报板: {
        区域键: '瓦伦蒂亚',
        区域: '瓦伦蒂亚',
        更新日: '复兴纪元488年-6月-2日',
        列表: {
          q1: { id: 'q1', 类别: '本地主线', 等级: 'A', 标题: '深港的旧契约', 方式: '调查', 引导: '黑市中间人', 地点: '瓦伦蒂亚-下城区', 摘要: '打听旧港封库失窃案。' },
        },
      },
    },
  };
  const uOneFree = renderEjs(highOneFree, { source: updateSrc });
  const pOneFree = renderEjs(highOneFree, { source: plotSrc });
  assert.match(uOneFree, /同区域常规停留/);
  assert.match(uOneFree, /<user> 主动追查后续时按上方「剧情追加」写入/);
  assert.match(uOneFree, /按目标地（限邻近区域）上限定级/);
  assert.doesNotMatch(uOneFree, /补足空缺/);
  assert.match(pOneFree, /在板可接（仅面向 <user> 的常规本地委托/);
  assert.doesNotMatch(pOneFree, /与板上等级相符的/);

  const highOnlyLocked = {
    主角: { 生命层级: '第五层级', 等级: 18 },
    世界: { 地点: '瓦伦蒂亚-中城区', 时间: '复兴纪元488年-6月-2日' },
    事件: {
      任务情报板: {
        区域键: '瓦伦蒂亚',
        区域: '瓦伦蒂亚',
        更新日: '复兴纪元488年-6月-2日',
        意向: ['q1'],
        列表: {
          q1: { id: 'q1', 类别: '本地主线', 等级: 'A', 标题: '深港的旧契约', 方式: '调查', 引导: '黑市中间人', 地点: '瓦伦蒂亚-下城区', 摘要: '打听旧港封库失窃案。' },
        },
      },
    },
  };
  const uOnlyLocked = renderEjs(highOnlyLocked, { source: updateSrc });
  assert.match(uOnlyLocked, /补足空缺：按当前区域补足未接取的本地主线薄引子空缺；<user> 本轮主动追查后续时，优先按上方「剧情追加」写入/);
  assert.doesNotMatch(uOnlyLocked, /或支线空缺/);

  // 4) 城镇 rescan 与 relocate 高阶同样裁撤低阶支线；静默空间不输出冗余追查提示
  const highTownRescan = {
    主角: { 生命层级: '第五层级', 等级: 18 },
    世界: { 地点: '瓦伦蒂亚-中城区', 时间: '复兴纪元488年-6月-3日' },
    事件: {
      任务情报板: {
        区域键: '瓦伦蒂亚',
        区域: '瓦伦蒂亚',
        更新日: '复兴纪元488年-6月-2日',
        待重扫: { 消息数: '2', 进度: '2', 花费FP: 100 },
        列表: {
          q1: { id: 'q1', 类别: '本地主线', 等级: 'A', 标题: '深港的旧契约', 方式: '调查', 引导: '黑市中间人', 地点: '瓦伦蒂亚-下城区', 摘要: '打听旧港封库失窃案。' },
        },
      },
    },
  };
  const uTownRescan = renderEjs(highTownRescan, {
    source: updateSrc,
    chat: [{ is_user: true, mes: '重新打听城里消息' }],
    lastUserMessageId: 0,
  });
  assert.match(uTownRescan, /全新生成 2~3 条本地主线薄引子（/);
  assert.doesNotMatch(uTownRescan, /支线任务（|2~3 条支线任务/);

  const highRelocate = {
    主角: { 生命层级: '第四层级', 等级: 14 },
    世界: { 地点: '铁炉堡-主城广场', 时间: '复兴纪元488年-6月-4日' },
    事件: {
      任务情报板: {
        区域键: '红叶镇',
        区域: '红叶镇',
        更新日: '复兴纪元488年-6月-2日',
        列表: {
          q_old: { id: 'q_old', 类别: '本地主线', 等级: 'B', 标题: '古战场边的商队', 方式: '委托', 引导: '告示栏', 地点: '红叶镇', 摘要: '商队失联。' },
        },
      },
    },
  };
  const uRelocate = renderEjs(highRelocate, { source: updateSrc });
  assert.match(uRelocate, /已跨区域迁入「铁炉堡」/);
  assert.match(uRelocate, /按新区生成 2~3 条本地主线薄引子（/);
  assert.doesNotMatch(uRelocate, /支线任务（|2~3 条支线任务/);

  const quietSpaceStat = {
    主角: { 生命层级: '第三层级', 等级: 10 },
    世界: { 地点: '苍穹神国-核心大殿', 时间: '复兴纪元488年-6月-4日' },
    事件: {
      任务情报板: {
        区域键: '红叶镇',
        区域: '红叶镇',
        更新日: '复兴纪元488年-6月-2日',
        列表: {
          q1: { id: 'q1', 类别: '本地主线', 等级: 'B', 标题: '古战场边的商队', 方式: '委托', 引导: '告示栏', 地点: '红叶镇', 摘要: '商队失联。' },
        },
      },
    },
  };
  const uQuiet = renderEjs(quietSpaceStat, { source: updateSrc });
  assert.match(uQuiet, /特殊或私密空间常规停留/);
  assert.doesNotMatch(uQuiet, /主动追查后续时按上方「剧情追加」写入/);
});

test('exp/living-story：高阶打低危终局可选留钩子门控（不跳变局、层级差、礼让拦截、脏值安全与多终局去重）', () => {
  const hookRe = /契合现场时，收尾可以顺带透出一条指向邻近高危区或大城的高阶异常线索，留给 <user> 决定是否追查；不契合就直接收尾，不硬塞幕后阴谋/;

  const makeLocalEndgameStat = ({ tierText = '第五层级', lvl = 18, rank = 'B', stage = '终局', extraEvent = {}, extraList = {} } = {}) => ({
    主角: { 生命层级: tierText, 等级: lvl },
    世界: { 地点: '红叶镇-镇中广场', 时间: '复兴纪元488年-6月-5日' },
    任务列表: {
      古战场边的商队: { 状态: '进行中', 地点: '红叶镇-古战场外围', 进展: '已找到商队残骸' },
      ...Object.fromEntries(Object.values(extraList).map((it) => [it.标题, { 状态: '进行中', 地点: it.地点 || '红叶镇', 进展: '推进中' }])),
    },
    事件: {
      ...extraEvent,
      任务情报板: {
        区域键: '红叶镇',
        区域: '红叶镇',
        更新日: '复兴纪元488年-6月-5日',
        列表: {
          q1: {
            id: 'q1',
            类别: '本地主线',
            等级: rank,
            标题: '古战场边的商队',
            方式: '委托',
            引导: '红叶镇公会告示栏',
            地点: '红叶镇-古战场外围',
            摘要: '商队在古战场外围失联。',
            阶段: stage,
            定调: '常规调查与护卫救援',
            阻力: '控制损失',
            人物: '幸存车夫马库斯',
            现状: '外围腐骨犬群已溃散，车队残骸正在清理。',
            纪要: ['接下委托前往古战场外围。'],
          },
          ...extraList,
        },
      },
    },
  });

  // 1) 5 层打 B 级：起势绝不跳过变局也不出钩子；进入终局命中留钩子
  const pStart = renderEjs(makeLocalEndgameStat({ stage: '起势' }), { source: plotSrc });
  assert.match(pStart, /本拍步幅: 聚焦接洽、启程与第一层阻碍/);
  assert.doesNotMatch(pStart, hookRe);

  const pHit = renderEjs(makeLocalEndgameStat({ stage: '终局', rank: 'B' }), { source: plotSrc });
  assert.match(pHit, hookRe);

  // 2) 6 层打 A 级（差 2 档且 <= 4）命中；5 层打 A 级（仅差 1 档）、5 层打 S 级、4 层打 B 级均不命中
  assert.match(renderEjs(makeLocalEndgameStat({ tierText: '第六层级', lvl: 22, rank: 'A' }), { source: plotSrc }), hookRe);
  assert.doesNotMatch(renderEjs(makeLocalEndgameStat({ tierText: '第五层级', lvl: 18, rank: 'A' }), { source: plotSrc }), hookRe);
  assert.doesNotMatch(renderEjs(makeLocalEndgameStat({ tierText: '第五层级', lvl: 18, rank: 'S' }), { source: plotSrc }), hookRe);
  assert.doesNotMatch(renderEjs(makeLocalEndgameStat({ tierText: '第四层级', lvl: 14, rank: 'B' }), { source: plotSrc }), hookRe);

  // 3) 脏值等级（空串 / EX / 原版 / A~S / 6阶）均不抛错且绝不误触发
  for (const dirtyRank of ['', 'EX', '原版', 'A~S', 'D~C', '6阶']) {
    const out = renderEjs(makeLocalEndgameStat({ tierText: '第六层级', lvl: 22, rank: dirtyRank }), { source: plotSrc });
    assert.doesNotMatch(out, hookRe, `脏等级 ${JSON.stringify(dirtyRank)} 不得误触发终局留钩子`);
  }

  // 4) 礼让态拦截：原版主线事件开启 / 100 档羁绊进行中 / 剧情篇章高潮态均不注入留钩子
  const pYield = renderEjs(makeLocalEndgameStat({ extraEvent: { 开启: true, 结束: false, 标题: '无尽城大冒险！' } }), { source: plotSrc });
  assert.doesNotMatch(pYield, hookRe);

  const bond100Stat = makeLocalEndgameStat();
  bond100Stat['事件']['任务情报板']['羁绊'] = {
    进行中: { 角色: '芙蕾雅', 档位: 100, 标题: '星海誓约', 阶段: '终局', 开启日: '复兴纪元488年-6月-1日' },
  };
  assert.doesNotMatch(renderEjs(bond100Stat, { source: plotSrc }), hookRe, '100 档羁绊进行中不得注入终局留钩子');

  const storyClimaxStat = makeLocalEndgameStat();
  storyClimaxStat['事件']['任务情报板']['剧情'] = {
    进行中: { 标题: '雾海终章', 角色: '莉娜', 阶段: '终局', 状态: '进行中', 地点: '红叶镇', 更新日: '复兴纪元488年-6月-5日' },
  };
  assert.doesNotMatch(renderEjs(storyClimaxStat, { source: plotSrc }), hookRe, '剧情篇章高潮态不得注入终局留钩子');

  // 4.5) 老档静态任务 / 事件链 / 支线任务均不误触发终局留钩子
  const nonDynamicStat = {
    主角: { 生命层级: '第五层级', 等级: 18 },
    世界: { 地点: '红叶镇-镇中广场', 时间: '复兴纪元488年-6月-5日' },
    任务列表: {
      老档旧任务: { 状态: '进行中', 地点: '红叶镇', 进展: '收尾中' },
      联动事件链: { 状态: '进行中', 地点: '红叶镇', 进展: '收尾中' },
      顺手小支线: { 状态: '进行中', 地点: '红叶镇', 进展: '收尾中' },
    },
    事件: {
      任务情报板: {
        区域键: '红叶镇',
        区域: '红叶镇',
        更新日: '复兴纪元488年-6月-5日',
        列表: {
          q_old: { id: 'q_old', 类别: '本地主线', 等级: 'B', 标题: '老档旧任务', 方式: '委托', 引导: '告示栏', 地点: '红叶镇', 摘要: '旧版任务。', 真相: '旧版预写真相。', 预期收益: ['金币 ×300'], 阶段: '终局' },
          q_chain: { id: 'q_chain', 类别: '本地主线', 等级: 'B', 标题: '【事件链】联动事件链', 方式: '委托', 引导: '告示栏', 地点: '红叶镇', 摘要: '事件链任务。', 阶段: '终局' },
          q_side: { id: 'q_side', 类别: '支线任务', 等级: 'C', 标题: '顺手小支线', 方式: '委托', 引导: '告示栏', 地点: '红叶镇', 摘要: '小型支线。', 阶段: '终局' },
        },
      },
    },
  };
  assert.doesNotMatch(renderEjs(nonDynamicStat, { source: plotSrc }), hookRe, '老档静态任务、事件链与支线均不得触发终局留钩子');

  // 5) 同轮两条合格低危主线同处终局：留钩子最多输出 1 次
  const pDup = renderEjs(makeLocalEndgameStat({
    extraList: {
      q2: {
        id: 'q2',
        类别: '本地主线',
        等级: 'C',
        标题: '西郊磨坊的异响',
        方式: '调查',
        引导: '镇民传闻',
        地点: '红叶镇-西郊磨坊',
        摘要: '废弃磨坊夜里传出异响。',
        阶段: '终局',
        定调: '排查旧磨坊异动',
        阻力: '核实真伪',
        人物: '磨坊守夜人',
        现状: '地窖暗门已经打开，来源水落石出。',
        纪要: ['夜探西郊磨坊。'],
      },
    },
  }), { source: plotSrc });
  const matches = pDup.match(new RegExp(hookRe.source, 'g')) || [];
  assert.equal(matches.length, 1, '同轮多个合格终局仅允许输出 1 次留钩子提示');
});

test('exp/living-story：新版委托右栏 UI 分层（当前局势与最新进展区分、已接取委托指引切换、无预填收益底栏去重）', async () => {
  const { renderQuestDossier } = await import('../../src/ui/boardDossier.js');
  const doc = createMiniDom();
  doc.createTextNode = (t) => ({ nodeType: 3, textContent: String(t ?? ''), get innerHTML() { return this.textContent; } });
  const prevDoc = globalThis.document;
  globalThis.document = doc;
  try {
    const stat = {
      世界: { 地点: '红叶镇-镇中广场', 时间: '复兴纪元488年-1月-5日' },
      任务列表: {
        偷喝麦酒的绒尾狐: { 状态: '进行中', 地点: '红叶镇-东酿酒仓库', 进展: '已接取委托并了解仓库破洞现场' },
      },
      事件: {
        任务情报板: {
          区域键: '红叶镇',
          区域: '红叶镇',
          更新日: '复兴纪元488年-1月-5日',
          列表: {
            q1: {
              id: 'q1', 类别: '本地主线', 等级: 'D', 标题: '偷喝麦酒的绒尾狐', 方式: '委托',
              引导: '十字大道东侧麦香仓库管事', 地点: '红叶镇-东郊枫林',
              摘要: '一窝绒尾狐偷喝麦酒并叼走假发，仓库主出六百帝冕币。',
              阶段: '起势', 人物: '巴顿（麦香仓库管事）', 现状: '仓库东墙排风木格被刨开，梅花爪印伸向灌木坡地。', 纪要: ['接下委托'],
            },
            q2: {
              id: 'q2', 类别: '本地主线', 等级: 'C', 标题: '啃食路标的腐骨犬', 方式: '悬赏',
              引导: '红叶镇冒险者公会告示栏', 地点: '古战场外围花海',
              摘要: '腐骨猎犬接连咬毁商队指路木桩，公会贴出三千五百帝冕币悬赏。',
            },
          },
        },
      },
    };
    const qb = questBoardState(stat);
    const activeItem = qb.items.find((x) => x.id === 'q1');
    const openItem = qb.items.find((x) => x.id === 'q2');

    // 已接取活线：已有「当前局势」现状时省略重复的「最新进展」卡；保留委托指引、精简底栏与精简收益条
    const activeHtml = renderQuestDossier(activeItem).innerHTML || '';
    assert.match(activeHtml, /qh-quest-progress is-living-story/);
    assert.doesNotMatch(activeHtml, /最新进展/);
    assert.match(activeHtml, /qh-quest-guide-label[^>]*>(?:<div>)?委托指引</);
    assert.doesNotMatch(activeHtml, /qh-quest-guide-label[^>]*>(?:<div>)?接取指引</);
    assert.match(activeHtml, /✓ 已接取并追踪中 · 进展自动同步/);
    assert.doesNotMatch(activeHtml, /收益按实际进度与结案兑现/);
    assert.match(activeHtml, /qh-quest-rewards[^"]*is-compact-note/);

    // 无 storyStatus 的已接取任务（如老档/支线/刚接未立项）：仍照常显示「最新进展」
    const noStatusItem = { ...activeItem, storyStatus: '', storyPeople: '', storyRecaps: [] };
    const noStatusHtml = renderQuestDossier(noStatusItem).innerHTML || '';
    assert.match(noStatusHtml, /最新进展/);
    assert.doesNotMatch(noStatusHtml, /is-living-story/);

    // 未接取悬赏：保留原「悬赏指引」，并渲染紧凑版随事态结算条
    const openHtml = renderQuestDossier(openItem).innerHTML || '';
    assert.match(openHtml, /qh-quest-guide-label[^>]*>(?:<div>)?悬赏指引</);
    assert.match(openHtml, /qh-quest-rewards[^"]*is-compact-note/);
  } finally {
    globalThis.document = prevDoc;
  }
});

test('exp/living-story：移除失效主轴骨架 UI 与按需隐藏老档预期收益设置', async () => {
  const { renderQuestCustomizeView } = await import('../../src/ui/customizeView.js');
  const { renderSettingsView } = await import('../../src/ui/settingsPage.js');
  const { validateQuestGenPrefs, summarizeQuestGenPrefs, defaultQuestGenPrefs } = await import('../../src/questPrefs.js');

  // 1) 偏好校验不再受旧 disabledSkeletons 阻拦，仅校验大类 >= 2 与过程阻力 >= 10
  const withOldDisabledSk = { ...defaultQuestGenPrefs(), disabledSkeletons: ['正面强攻', '孤胆攻坚', '围点打援', '斩首袭杀', '珍稀采集', '打造试制'] };
  assert.equal(validateQuestGenPrefs(withOldDisabledSk).ok, true);
  assert.equal(summarizeQuestGenPrefs(withOldDisabledSk), '全部均衡', '已失效的旧骨架停用项不计入摘要计数');

  const tooFewGroups = { ...defaultQuestGenPrefs(), groups: { combat: 'normal', craft: 'off', explore: 'off', mystery: 'off' } };
  const grpRes = validateQuestGenPrefs(tooFewGroups);
  assert.equal(grpRes.ok, false);
  assert.match(grpRes.error, /风格偏好校验未通过/);

  // 2) 委托定制二级页与三级过程阻力明细页：零主轴骨架残留，PC 左右双页对开铺排
  const doc = createMiniDom();
  doc.createTextNode = (t) => ({ nodeType: 3, textContent: String(t ?? ''), get innerHTML() { return this.textContent; } });
  const prevDoc = globalThis.document;
  globalThis.document = doc;
  try {
    const prefs = defaultQuestGenPrefs();
    const lv2Html = renderQuestCustomizeView({ savedPrefs: prefs, draftPrefs: prefs, prefsDetailOpen: false }).innerHTML || '';
    assert.match(lv2Html, /过程阻力明细（23 项）/);
    assert.match(lv2Html, /展开细调 ▾/);
    assert.doesNotMatch(lv2Html, /主轴骨架|21 骨架|正交微词条|PROCESS OBSTACLES · 本地主线阻力池/);

    // 展开后仍在委托定制同一页原地展开（保留左页行动立场/关注方向，不再跳转独立三级页）
    const expandedHtml = renderQuestCustomizeView({ savedPrefs: prefs, draftPrefs: prefs, prefsDetailOpen: true }).innerHTML || '';
    assert.match(expandedHtml, /收起明细 ▴/);
    assert.match(expandedHtml, /ACTION STANCE · 当前存档立场/);
    assert.match(expandedHtml, /PROCESS OBSTACLES · 本地主线阻力池/);
    assert.doesNotMatch(expandedHtml, /返回上一级|MAIN SKELETONS|主轴骨架/);

    // 3) 设置页：新档隐藏老档预期收益与盲盒文案，丰厚越级说明对齐实际效果
    const newSaveSettingsHtml = renderSettingsView({ compact: false, hasLegacyRewards: false }).innerHTML || '';
    assert.doesNotMatch(newSaveSettingsHtml, /预期收益显示|神秘品质盲盒|调整已接取收益/);
    assert.match(newSaveSettingsHtml, /任务奖励尺度/);
    assert.match(newSaveSettingsHtml, /高危秘藏或强敌巢穴圆满收束时核心回报品质可 \+1 档/);
    assert.match(newSaveSettingsHtml, /防误触保护，保持只读状态/);

    const legacySaveSettingsHtml = renderSettingsView({ compact: false, hasLegacyRewards: true }).innerHTML || '';
    assert.match(legacySaveSettingsHtml, /预期收益显示（老存档兼容）/);
    assert.match(legacySaveSettingsHtml, /神秘品质盲盒/);
    assert.match(legacySaveSettingsHtml, /调整老档收益/);
  } finally {
    globalThis.document = prevDoc;
  }
});
