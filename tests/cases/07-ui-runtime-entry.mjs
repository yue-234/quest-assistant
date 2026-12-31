import { createFakeClock } from '../helpers/fakeTimers.mjs';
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
  renderEjs,
  createMiniDom,
  WORLDBOOK_VERSION,
  questBoardState,
  stripQuestBackendTags,
  readState,
  stripTaskTitle,
  parseTaskNotesBucket,
  normalizeQuestDeadline,
  ignoreQuest,
  cycleQuestRewardState,
  sweepClosedQuests,
  ENTRY_MODES,
  ENTRY_MODE_KEY,
  CLUE_NOTIFY_KEY,
  CLUE_HIGHLIGHT_KEY,
  normalizeEntryMode,
  readEntryMode,
  writeEntryMode,
  normalizeClueNotify,
  readClueNotifyEnabled,
  writeClueNotifyEnabled,
  normalizeClueHighlight,
  readClueHighlightEnabled,
  writeClueHighlightEnabled,
  CLUE_HIGHLIGHT_STYLE_ID,
  buildClueHighlightCss,
  syncClueHighlightStyle,
  removeClueHighlightStyle,
  syncClueHighlightPrefToBoard,
  hasPendingMaintenance,
  maintainQuestBoard,
  renderQuestNotesPane,
  renderNotesStickyBar,
  formatQuestDeadline,
  renderDiaryView,
  readRuntimeSources,
  readPanelSources,
  countAllUnreadNotes,
  buildNotesSnapshot,
  diffNotesSnapshots,
  HIDDEN_CHAINS_KEY,
  REWARD_DISPLAY_MODES,
  REWARD_SCALE_KEY,
  REWARD_SCALES,
  cleanRewardDisplayText,
  classifyRewardSlot,
  mountFab,
  mountWand,
  FRAME_ID,
  FRAME_STYLE,
  FRAME_STYLE_ID,
  FRAME_HOST_CSS,
  resolveHostWindow,
  readSafeProp,
  readHostViewportBox,
  ensureFrameHostStyle,
  setFrameVisible,
  syncFrameBox,
  buildWorldbookJson,
  buildRemoteLoaderCode,
  renderLoreView,
  renderQuestRewardsBox,
} from '../helpers/env.mjs';

test('入口模式配置：默认悬浮框、读写归一化与持久化', () => {
  const mem = new Map();
  const read = (k) => mem.get(k) || '';
  const write = (k, v) => mem.set(k, v);

  assert.equal(readEntryMode(read), ENTRY_MODES.FAB);
  assert.equal(normalizeEntryMode('WAND'), ENTRY_MODES.WAND);
  assert.equal(normalizeEntryMode('invalid'), ENTRY_MODES.FAB);

  assert.equal(writeEntryMode(write, 'wand'), ENTRY_MODES.WAND);
  assert.equal(mem.get(ENTRY_MODE_KEY), 'wand');
  assert.equal(readEntryMode(read), ENTRY_MODES.WAND);

  assert.equal(writeEntryMode(write, 'anything-else'), ENTRY_MODES.FAB);
  assert.equal(mem.get(ENTRY_MODE_KEY), 'fab');
  assert.equal(readEntryMode(read), ENTRY_MODES.FAB);
});

test('魔法棒菜单入口：挂载 #extensionsMenu、同步未读、点击收起并打开、销毁清理', async () => {
  const doc = createMiniDom();
  const win = { getComputedStyle: (el) => ({ display: el.style.display || 'block' }) };

  const menu = doc.createElement('div');
  menu.id = 'extensionsMenu';
  menu.style.display = 'block';
  const triggerBtn = doc.createElement('div');
  triggerBtn.id = 'extensionsMenuButton';
  doc.body.append(menu, triggerBtn);

  let opened = 0;
  const wand = mountWand(doc, win, { onOpen: () => { opened += 1; } });

  const item = doc.getElementById('quest-helper-wand-item');
  assert.ok(item, '应挂载到 #extensionsMenu');
  assert.equal(item.parentElement, menu);
  assert.ok(doc.getElementById('quest-helper-wand-style'), '应注入样式节点');

  wand.setUnread(true);
  assert.equal(item.classList.contains('has-unread'), true);

  item.dispatchEvent({ type: 'click', preventDefault() {}, stopPropagation() {} });
  assert.equal(opened, 1);
  assert.equal(menu.style.display, 'none', '点击后应顺手收起魔法棒菜单');

  // 若 #extensionsMenu 晚于挂载出现，点击魔法棒触发按钮时自动补挂并保留未读状态
  item.remove();
  assert.equal(doc.getElementById('quest-helper-wand-item'), null);
  doc.dispatchDocClick(triggerBtn);
  const reattached = doc.getElementById('quest-helper-wand-item');
  assert.ok(reattached, '点击魔法棒按钮时应自动补挂缺失菜单项');
  assert.equal(reattached.classList.contains('has-unread'), true);

  wand.destroy();
  assert.equal(doc.getElementById('quest-helper-wand-item'), null);
  assert.equal(doc.getElementById('quest-helper-wand-style'), null);

  // 1) 已存在 #extensionsMenu 时，MutationObserver 不得对 doc.body 开启全树 subtree: true
  const observeCalls = [];
  const activeObservers = [];
  let disconnectCount = 0;
  class MockObserver {
    constructor(cb) {
      this.cb = cb;
      this.targets = [];
      activeObservers.push(this);
    }
    observe(target, opts) {
      this.targets.push({ target, id: target._id || target.tagName, opts });
      observeCalls.push({ target, id: target._id || target.tagName, opts });
    }
    disconnect() {
      disconnectCount += 1;
    }
    trigger() {
      this.cb([]);
    }
  }
  const winWithObs = {
    ...win,
    MutationObserver: MockObserver,
  };
  const wandObs = mountWand(doc, winWithObs, { onOpen: () => {} });
  assert.ok(observeCalls.length >= 1);
  assert.equal(
    observeCalls.some((c) => c.target === doc.body && c.opts?.subtree === true),
    false,
    '已存在 #extensionsMenu 时严禁对 doc.body 开启 subtree: true 流式全树观察',
  );
  assert.equal(
    observeCalls.some((c) => c.id === 'extensionsMenu' && c.opts?.childList === true && !c.opts?.subtree),
    true,
    '应精准仅监听 #extensionsMenu 及祖先链直接子节点',
  );

  // 2) 若原有 #extensionsMenu 被移除，触发观察者后应回退 doc.body subtree 等待，待新 menu2 出现后重新切回局部观察
  menu.remove();
  doc.getElementById('quest-helper-wand-item')?.remove();
  activeObservers[activeObservers.length - 1].trigger();
  await new Promise((r) => setTimeout(r, 90));
  assert.ok(disconnectCount >= 1, '切换观察模式时必须断开旧 observer');
  assert.equal(
    observeCalls.some((c) => c.target === doc.body && c.opts?.subtree === true),
    true,
    '菜单整体消失后应临时回退到 doc.body subtree 等待新菜单创建',
  );

  const menu2 = doc.createElement('div');
  menu2.id = 'extensionsMenu';
  doc.body.append(menu2);
  activeObservers[activeObservers.length - 1].trigger();
  await new Promise((r) => setTimeout(r, 90));
  const reboundItem = doc.getElementById('quest-helper-wand-item');
  assert.ok(reboundItem && reboundItem.parentElement === menu2, '新菜单重建后应自动重新挂载到新 menu2');
  const latestObs = activeObservers[activeObservers.length - 1];
  assert.equal(
    latestObs.targets.some((t) => t.target === doc.body && t.opts?.subtree === true),
    false,
    '新菜单创建后必须切回局部精确观察，退出 body subtree',
  );

  const prevDisconnect = disconnectCount;
  wandObs.destroy();
  assert.equal(disconnectCount, prevDisconnect + 1, 'destroy() 时必须调用 observer.disconnect()');

  // 3) 初始不存在 #extensionsMenu 时先进入等待观察，出现后自动切回局部监听，并覆盖交叉时序与 destroy 清理
  const docLazy = createMiniDom();
  const lazyCalls = [];
  const lazyObservers = [];
  let lazyDisconnectCount = 0;
  class LazyMockObserver {
    constructor(cb) {
      this.cb = cb;
      this.targets = [];
      lazyObservers.push(this);
    }
    observe(target, opts) {
      this.targets.push({ target, id: target._id || target.tagName, opts });
      lazyCalls.push({ target, id: target._id || target.tagName, opts });
    }
    disconnect() {
      lazyDisconnectCount += 1;
    }
    trigger() {
      this.cb([]);
    }
  }
  const wandLazy = mountWand(docLazy, { ...win, MutationObserver: LazyMockObserver }, { onOpen: () => {} });
  assert.equal(
    lazyCalls.some((c) => c.target === docLazy.body && c.opts?.subtree === true),
    true,
    '初始缺少菜单时允许暂用 doc.body subtree 等待',
  );
  const lazyMenu = docLazy.createElement('div');
  lazyMenu.id = 'extensionsMenu';
  docLazy.body.append(lazyMenu);
  lazyObservers[lazyObservers.length - 1].trigger();
  await new Promise((r) => setTimeout(r, 90));
  assert.equal(docLazy.getElementById('quest-helper-wand-item')?.parentElement, lazyMenu);
  assert.equal(
    lazyObservers[lazyObservers.length - 1].targets.some((t) => t.target === docLazy.body && t.opts?.subtree === true),
    false,
    '延迟挂载到 #extensionsMenu 后必须退出 doc.body subtree',
  );

  // 交叉时序：菜单被移除触发 60ms timer，在 timer 到期前插入新菜单 lazyMenu3 并点击魔法棒按钮触发 attach()，随后 timer 到期不得重复挂载或冗余重绑
  lazyMenu.remove();
  docLazy.getElementById('quest-helper-wand-item')?.remove();
  lazyObservers[lazyObservers.length - 1].trigger();
  await new Promise((r) => setTimeout(r, 15));
  const lazyMenu3 = docLazy.createElement('div');
  lazyMenu3.id = 'extensionsMenu';
  const lazyBtn3 = docLazy.createElement('div');
  lazyBtn3.id = 'extensionsMenuButton';
  docLazy.body.append(lazyMenu3, lazyBtn3);
  docLazy.dispatchDocClick(lazyBtn3);
  const obsCountBeforeTimer = lazyObservers.length;
  await new Promise((r) => setTimeout(r, 85));
  assert.equal(docLazy.getElementById('quest-helper-wand-item')?.parentElement, lazyMenu3, '交叉时序后应稳稳挂载在 lazyMenu3');
  assert.equal(lazyMenu3.children.filter((c) => c._id === 'quest-helper-wand-item').length, 1, '绝不可重复挂载多个菜单项');
  assert.equal(lazyObservers.length, obsCountBeforeTimer, '已由点击完成重绑时，过期 timer 不得再次冗余重建观察者');

  const lazyPrevDisconnect = lazyDisconnectCount;
  wandLazy.destroy();
  assert.equal(lazyDisconnectCount, lazyPrevDisconnect + 1, 'wandLazy.destroy() 时必须调用 observer.disconnect()');
});

// ---------------------------------------------------------------------------
// 4. 最终构建产物校验
// ---------------------------------------------------------------------------

test('移动端 / TauriTavern 兼容：多层嵌套爬升顶层窗口、iframe !important 防坍缩、祖先 zoom 与安全区兜底', () => {
  // 1) 多层嵌套同源 iframe 爬升至最顶层可访问窗口，遇到跨源 getter 抛错时安全停在当前最高层
  const crossOriginParent = {};
  Object.defineProperty(crossOriginParent, 'document', {
    get() { throw new Error('SecurityError: cross-origin'); },
  });
  Object.defineProperty(crossOriginParent, 'tavern_events', {
    get() { throw new Error('SecurityError: cross-origin'); },
  });
  const topWin = { parent: crossOriginParent, document: { nodeType: 9 } };
  const midWin = { parent: topWin, document: { nodeType: 9 } };
  const leafWin = { parent: midWin, document: { nodeType: 9 } };
  assert.equal(resolveHostWindow(leafWin), topWin);
  assert.equal(readSafeProp(crossOriginParent, 'tavern_events'), undefined);

  // 2) FRAME_STYLE 与 FRAME_HOST_CSS 带 !important 全屏定位、视口尺寸、独立变换与可见性保护
  assert.match(FRAME_STYLE, /width:100vw!important;width:100dvw!important/);
  assert.match(FRAME_STYLE, /height:100vh!important;height:100dvh!important/);
  assert.match(FRAME_STYLE, /max-width:none!important;max-height:none!important/);
  assert.match(FRAME_STYLE, /transform:none!important;scale:none!important;translate:none!important;rotate:none!important/);
  assert.match(FRAME_STYLE, /zoom:1!important;contain:none!important;visibility:visible!important;opacity:1!important/);
  assert.match(FRAME_HOST_CSS, /100dvw\s*!important/);
  assert.match(FRAME_HOST_CSS, /100dvh\s*!important/);
  assert.match(FRAME_HOST_CSS, /max-width:\s*none\s*!important/);
  assert.match(FRAME_HOST_CSS, /scale:\s*none\s*!important/);

  // 3) 模拟 300×150 坍缩 + 祖先 zoom 叠乘 + visualViewport 缩放推起
  const byId = new Map();
  const makeStyle = () => {
    const props = new Map();
    return {
      setProperty(k, v, prio = '') {
        props.set(String(k).toLowerCase(), { value: String(v), prio: String(prio || '') });
      },
      getPropertyValue(k) { return props.get(String(k).toLowerCase())?.value || ''; },
      getPropertyPriority(k) { return props.get(String(k).toLowerCase())?.prio || ''; },
    };
  };
  const makeNode = (tag) => ({
    tagName: tag,
    id: '',
    textContent: '',
    isConnected: true,
    style: makeStyle(),
    append(...nodes) {
      for (const n of nodes) {
        n.isConnected = true;
        if (n.id) byId.set(n.id, n);
      }
    },
  });
  const doc = {
    head: makeNode('HEAD'),
    documentElement: makeNode('HTML'),
    body: makeNode('BODY'),
    createElement: (tag) => makeNode(tag.toUpperCase()),
    getElementById: (id) => byId.get(id) ?? null,
  };
  const styleEl = ensureFrameHostStyle(doc);
  assert.ok(styleEl);
  assert.equal(doc.getElementById(FRAME_STYLE_ID), styleEl);

  let zoomFactor = 1;
  let offsetX = 12;
  let offsetY = 24;
  const iframe = makeNode('IFRAME');
  iframe.id = FRAME_ID;
  iframe.getBoundingClientRect = () => {
    const w = iframe.style.getPropertyValue('width');
    const h = iframe.style.getPropertyValue('height');
    const leftVal = iframe.style.getPropertyValue('left');
    const topVal = iframe.style.getPropertyValue('top');
    const baseW = w.endsWith('px') ? parseFloat(w) : 300;
    const baseH = h.endsWith('px') ? parseFloat(h) : 150;
    const cssLeft = leftVal.endsWith('px') ? parseFloat(leftVal) : 0;
    const cssTop = topVal.endsWith('px') ? parseFloat(topVal) : 0;
    return {
      width: baseW * zoomFactor,
      height: baseH * zoomFactor,
      left: (offsetX + cssLeft) * zoomFactor,
      top: (offsetY + cssTop) * zoomFactor,
    };
  };
  const win = {
    innerWidth: 378,
    innerHeight: 820,
    CSS: { supports: () => true },
    visualViewport: { width: 378, height: 820, scale: 1, offsetLeft: 0, offsetTop: 0 },
  };

  setFrameVisible(iframe, true);
  assert.equal(iframe.style.getPropertyValue('display'), 'block');
  assert.equal(iframe.style.getPropertyPriority('display'), 'important');

  // 3a) 普通 300x150 坍缩与位移自愈
  syncFrameBox(win, doc, iframe);
  assert.equal(iframe.style.getPropertyValue('width'), '378px');
  assert.equal(iframe.style.getPropertyValue('height'), '820px');
  assert.equal(iframe.style.getPropertyValue('left'), '-12px');
  assert.equal(iframe.style.getPropertyValue('top'), '-24px');

  // 3b) 祖先 html { zoom: 1.25 } 下自动反算 302x656 px，使渲染尺寸精确回归 378x820
  zoomFactor = 1.25;
  offsetX = 0;
  offsetY = 0;
  syncFrameBox(win, doc, iframe);
  assert.equal(iframe.style.getPropertyValue('width'), `${Math.round(378 / 1.25)}px`);
  assert.equal(iframe.style.getPropertyValue('height'), `${Math.round(820 / 1.25)}px`);

  // 3c) visualViewport 放大/软键盘推起产生 offsetLeft / offsetTop 时应贴齐可视化视口
  zoomFactor = 1;
  win.visualViewport = { width: 200, height: 420, scale: 1.89, offsetLeft: 80, offsetTop: 140 };
  const vvBox = readHostViewportBox(win, doc);
  assert.deepEqual(vvBox, { width: 200, height: 420, left: 80, top: 140 });
  syncFrameBox(win, doc, iframe);
  assert.equal(iframe.style.getPropertyValue('width'), '200px');
  assert.equal(iframe.style.getPropertyValue('height'), '420px');
  assert.equal(iframe.style.getPropertyValue('left'), '80px');
  assert.equal(iframe.style.getPropertyValue('top'), '140px');

  setFrameVisible(iframe, false);
  assert.equal(iframe.style.getPropertyValue('display'), 'none');

  // 4) 源码接入、安全区 CSS、远程加载壳多层爬升校验
  const runtimeJs = readRuntimeSources();
  const hostJs = fs.readFileSync(path.join(__dirname, 'src/host.js'), 'utf8');
  const panelCss = readPanelCss();
  const remoteLoader = buildRemoteLoaderCode('main');
  assert.match(hostJs, /resolveHostWindow/);
  assert.match(runtimeJs, /ensureFrameHostStyle\(doc\)/);
  assert.match(runtimeJs, /readSafeProp/);
  assert.match(runtimeJs, /syncFrameBoxElement\(win,\s*doc,\s*(?:rt\.)?frame\)/);
  assert.match(runtimeJs, /\(doc\.documentElement\s*\|\|\s*doc\.body\)\.append\(el\)/);
  assert.match(runtimeJs, /visualViewport\.addEventListener\('scroll'/);
  assert.match(panelCss, /safe-area-inset-top/);
  assert.match(panelCss, /safe-area-inset-left/);
  assert.match(panelCss, /safe-area-inset-right/);
  assert.match(remoteLoader, /while\s*\(true\)/);
});

test('前端代码审查全回归：1+2+3 金字塔真实 DOM/点击交互、普通完成回执/日记、余震留种边界与清洗反例', async () => {
  const { renderQuestRewardsBox, renderReceiptsStrip, renderDiaryView } = await import('../../src/panelViews.js');
  const { REWARD_DISPLAY_MODES, cleanRewardDisplayText, classifyRewardSlot } = await import('../../src/rewardDisplay.js');
  const { questBoardState, stripQuestBackendTags, stripTaskTitle } = await import('../../src/state.js');
  const { cycleQuestRewardState, sweepClosedQuests } = await import('../../src/actions.js');

  // 迷你真实 DOM stub（支持节点树、属性、事件派发与遍历查询）
  const makeFakeDom = () => {
    const createNode = (tag) => {
      const node = {
        tagName: String(tag).toUpperCase(),
        className: '',
        attrs: {},
        children: [],
        listeners: {},
        disabled: false,
        value: '',
        setAttribute(k, v) { this.attrs[k] = String(v); },
        getAttribute(k) { return this.attrs[k]; },
        addEventListener(evt, fn) {
          (this.listeners[evt] ||= []).push(fn);
        },
        click() {
          for (const fn of (this.listeners.click || [])) fn({ target: this, currentTarget: this });
        },
        appendChild(child) {
          if (child) this.children.push(child);
          return child;
        },
        append(...nodes) {
          for (const n of nodes) if (n) this.children.push(n);
        },
        get textContent() {
          return this.children.map((c) => (typeof c === 'string' ? c : (c.nodeType === 3 ? c.data : c.textContent))).join('');
        },
      };
      return node;
    };
    const walk = (root, pred, out = []) => {
      if (!root || typeof root === 'string' || root.nodeType === 3) return out;
      if (pred(root)) out.push(root);
      for (const ch of (root.children || [])) walk(ch, pred, out);
      return out;
    };
    const hasCls = (n, cls) => String(n.className || '').split(/\s+/).includes(cls);
    const doc = {
      createElement: createNode,
      createTextNode: (s) => ({ nodeType: 3, data: String(s) }),
    };
    return { doc, walk, hasCls };
  };

  const prevDoc = globalThis.document;
  const { doc, walk, hasCls } = makeFakeDom();
  globalThis.document = doc;
  try {
    // 1) 6 栏剧情任务：盲盒模式 1+2+3 金字塔三态与 revealedList 顺序 01→06
    const storyItem = {
      id: 'q_s6',
      category: '剧情任务',
      rank: 'B',
      title: '沉锚之匣',
      accepted: true,
      fromFormalOnly: false,
      expectedSlots: 6,
      rewardItems: [
        { slot: 1, text: '史诗潮汐稳流戒 ×1', claimed: false, lost: false },
        { slot: 2, text: '优良封链铜屑 ×2', claimed: true, lost: false },
        { slot: 3, text: '优良行会许可 ×1', claimed: false, lost: true },
        { slot: 4, text: '帝国银币 ×50000Z', claimed: true, lost: false },
        { slot: 5, text: '普通航海补给包 ×1', claimed: false, lost: false },
        { slot: 6, text: '普通行会引荐信 ×1', claimed: false, lost: false },
      ],
    };
    const mystBox = renderQuestRewardsBox(storyItem, { rewardDisplayMode: REWARD_DISPLAY_MODES.MYSTERY });
    assert.equal(walk(mystBox, (n) => hasCls(n, 'qh-reward-pyramid') && hasCls(n, 'is-mystery')).length, 1);
    const banners = walk(mystBox, (n) => hasCls(n, 'qh-reward-perfect-banner'));
    assert.equal(banners.length, 1);
    assert.match(banners[0].textContent, /★ 圆满奖励/);
    assert.match(banners[0].textContent, /待解锁/);
    assert.equal(walk(banners[0], (n) => hasCls(n, 'qh-perfect-medal')).length, 1, '圆满奖励横幅应包含内联金勋章 SVG');
    const envGrids = walk(mystBox, (n) => hasCls(n, 'qh-quest-reward-grid') && hasCls(n, 'is-cols-5'));
    assert.equal(envGrids.length, 1, '剧情 6 栏神秘模式下方应为固定 5 列信封网格');
    assert.equal(envGrids[0].children.length, 5, '剧情 6 栏下方应承载其余 5 个信封槽位');
    assert.equal(walk(envGrids[0], (n) => hasCls(n, 'qh-env-seal-dot')).length, 2, '2 个待得槽位应带独立正圆封口印且无问号');
    assert.equal(walk(envGrids[0], (n) => hasCls(n, 'qh-env-claimed-mark')).length, 2, '2 个已得槽位应带正圆青绿对勾');
    assert.equal(walk(envGrids[0], (n) => hasCls(n, 'qh-env-lost-stamp')).length, 1, '1 个错失槽位应带斜红章「已错失」');
    const revItems = walk(mystBox, (n) => hasCls(n, 'qh-mystery-revealed-item'));
    assert.equal(revItems.length, 2, '应揭晓 2 项已兑现战利品');
    assert.match(revItems[0].textContent, /02/);
    assert.match(revItems[1].textContent, /04/);

    // 1b) 剧情第 1 栏已兑现与已错失态 DOM 文案
    const storyClaimed = { ...storyItem, rewardItems: storyItem.rewardItems.map((r) => (r.slot === 1 ? { ...r, claimed: true } : r)) };
    const claimedMyst = renderQuestRewardsBox(storyClaimed, { rewardDisplayMode: REWARD_DISPLAY_MODES.MYSTERY });
    const claimedBanner = walk(claimedMyst, (n) => hasCls(n, 'qh-reward-perfect-banner'))[0];
    assert.ok(hasCls(claimedBanner, 'is-claimed'));
    assert.match(claimedBanner.textContent, /✓ 已兑现/);
    assert.match(walk(claimedMyst, (n) => hasCls(n, 'qh-mystery-revealed-item'))[0].textContent, /01/, '揭晓顺序应 01 在最前');

    const storyLost = { ...storyItem, rewardItems: storyItem.rewardItems.map((r) => (r.slot === 1 ? { ...r, lost: true } : r)) };
    const lostMyst = renderQuestRewardsBox(storyLost, { rewardDisplayMode: REWARD_DISPLAY_MODES.MYSTERY });
    const lostBanner = walk(lostMyst, (n) => hasCls(n, 'qh-reward-perfect-banner'))[0];
    assert.ok(hasCls(lostBanner, 'is-lost'));
    assert.match(lostBanner.textContent, /✕ 已错失/);

    // 1c) 修改模式下顶部圆满奖励按钮点击三态循环（open -> claimed -> lost -> open）
    let editStat = {
      事件: {
        任务情报板: {
          区域键: '海风堡',
          区域: '海风堡',
          列表: [{
            id: 'q_s6',
            类别: '剧情任务',
            等级: 'B',
            标题: '沉锚之匣',
            预期收益: storyItem.rewardItems.map((r) => r.text),
          }],
        },
      },
      任务列表: { 沉锚之匣: { 状态: '进行中' } },
    };
    const renderEditAndClickSlot1 = () => {
      const curItem = questBoardState(editStat).items[0];
      const box = renderQuestRewardsBox(curItem, {
        rewardDisplayMode: REWARD_DISPLAY_MODES.DETAIL,
        questEditRewards: true,
        onCycleSlot: (qid, slotNo, title) => {
          editStat = cycleQuestRewardState(editStat, qid, slotNo, title).stat;
        },
      });
      const btn = walk(box, (n) => n.tagName === 'BUTTON' && hasCls(n, 'qh-reward-perfect-chip') && hasCls(n, 'is-editable'))[0];
      assert.ok(btn, '修改模式下顶部圆满奖励栏应为可点击按钮');
      btn.click();
      return btn;
    };
    const b1 = renderEditAndClickSlot1();
    assert.match(b1.textContent, /达成过程要求圆满结案解锁/);
    assert.deepEqual(editStat['事件']['任务情报板']['已兑现']['q_s6'], [1]);
    const b2 = renderEditAndClickSlot1();
    assert.ok(hasCls(b2, 'is-claimed'));
    assert.match(b2.textContent, /已圆满解锁兑现/);
    assert.deepEqual(editStat['事件']['任务情报板']['已失效']['q_s6'], [1]);
    const b3 = renderEditAndClickSlot1();
    assert.ok(hasCls(b3, 'is-lost'));
    assert.match(b3.textContent, /该栏已失效/);
    assert.equal(Object.keys(editStat['事件']['任务情报板']['已失效'] || {}).length, 0);

    // 1d) 3 栏本地主线盘活顶部「★ 圆满奖励」横幅（盲盒不切 is-cols-2、明文真实走 is-plain 分支且无空 .is-plain-base）；其余情况不渲染横幅
    const local3Item = { ...storyItem, category: '本地主线', rewardItems: storyItem.rewardItems.slice(0, 3) };
    const local3Mystery = renderQuestRewardsBox(local3Item, { rewardDisplayMode: REWARD_DISPLAY_MODES.MYSTERY });
    assert.equal(walk(local3Mystery, (n) => hasCls(n, 'qh-reward-pyramid') && hasCls(n, 'is-mystery')).length, 1, '3 栏本地主线盲盒应渲染顶部圆满横幅');
    assert.equal(walk(local3Mystery, (n) => hasCls(n, 'is-cols-5') || hasCls(n, 'is-cols-2')).length, 0, '3 栏本地主线盲盒下排 2 格沿用默认网格，不切 is-cols-5 或 is-cols-2');
    const local3Plain = renderQuestRewardsBox(local3Item, { rewardDisplayMode: REWARD_DISPLAY_MODES.DETAIL });
    assert.equal(walk(local3Plain, (n) => hasCls(n, 'qh-reward-pyramid') && hasCls(n, 'is-plain')).length, 1, '3 栏本地主线明文应真实进入 is-plain 分支');
    assert.equal(walk(local3Plain, (n) => hasCls(n, 'qh-reward-perfect-chip')).length, 1, '3 栏本地主线明文应渲染 1 枚顶部圆满奖励芯片');
    const local3Mid = walk(local3Plain, (n) => hasCls(n, 'is-plain-mid'));
    assert.equal(local3Mid.length, 1, '3 栏本地主线明文应渲染 .is-plain-mid 行');
    assert.equal(walk(local3Mid[0], (n) => hasCls(n, 'qh-quest-reward-chip')).length, 2, '3 栏本地主线明文 .is-plain-mid 应恰好含 2 枚芯片');
    assert.equal(walk(local3Plain, (n) => hasCls(n, 'is-plain-base')).length, 0, '3 栏本地主线明文不得渲染空 .is-plain-base DOM');

    // 原生板上事件链（isEventChain: true, fromFormalOnly: false, category: 支线任务, rank: A）详单盲盒第 2 栏按 A 级史诗不按支线降档
    const nativeChainMystery = renderQuestRewardsBox(
      {
        ...storyItem,
        category: '支线任务',
        rank: 'A',
        isEventChain: true,
        fromFormalOnly: false,
        rewardItems: [
          { slot: 1, text: '未知晶核 ×1', claimed: false, lost: false },
          { slot: 2, text: '未知碎片 ×2', claimed: false, lost: false },
        ],
      },
      { rewardDisplayMode: REWARD_DISPLAY_MODES.MYSTERY },
    );
    const nativeChainSlots = walk(nativeChainMystery, (n) => hasCls(n, 'qh-mystery-slot'));
    assert.equal(nativeChainSlots.length, 2);
    assert.equal(nativeChainSlots[1].getAttribute('data-tier'), 'epic', '原生事件链详单盲盒第 2 栏不得按支线降档');

    const nonPyramidCases = [
      { ...storyItem, rewardItems: Array.from({ length: 10 }, (_, i) => ({ slot: i + 1, text: `老栏 ${i + 1}`, claimed: false, lost: false })) },
      { ...storyItem, rewardItems: storyItem.rewardItems.slice(0, 5) },
      { ...storyItem, rewardItems: [], rewards: [] },
      { ...storyItem, fromFormalOnly: true },
      { ...local3Item, isEventChain: true },
      { ...local3Item, fromFormalOnly: true },
      { ...storyItem, category: '支线任务', rewardItems: storyItem.rewardItems.slice(0, 2) },
    ];
    for (const c of nonPyramidCases) {
      const box = renderQuestRewardsBox(c, { rewardDisplayMode: REWARD_DISPLAY_MODES.MYSTERY });
      assert.equal(walk(box, (n) => hasCls(n, 'qh-reward-pyramid')).length, 0, `${c.category}/${c.rewardItems.length}/formal=${c.fromFormalOnly}/chain=${!!c.isEventChain} 不得渲染金字塔`);
    }

    // 2) 回执与日记「普通完成 / 有憾 / 普通放弃」渲染链路
    const receiptState = questBoardState({
      事件: {
        任务情报板: {
          区域键: '灰港',
          待阅回执: [
            { id: 'r1', 标题: '防潮堤抢修', 类别: '本地主线', 等级: 'C', 终局: '普通完成', 收益: [] },
            { id: 'r2', 标题: '旧案查证', 类别: '剧情任务', 等级: 'B', 终局: '有憾结案', 收益: [] },
          ],
          任务日记: [
            { 任务id: 'd1', 标题: '防潮堤抢修', 类别: '本地主线', 区域: '灰港', 日期: '488年-5月-20日', 结局: '普通完成', 正文: '损了两车料。' },
            { 任务id: 'd2', 标题: '中途折返', 类别: '支线任务', 区域: '灰港', 日期: '488年-5月-21日', 结局: '普通放弃', 正文: '临时撤离。' },
          ],
        },
      },
    });
    assert.equal(receiptState.receipts[0].outcome, 'degraded');
    assert.equal(receiptState.receipts[0].outcomeLabel, '普通完成');
    assert.equal(receiptState.receipts[1].outcome, 'degraded');
    const stripEl = renderReceiptsStrip(receiptState.receipts);
    assert.equal(walk(stripEl, (n) => hasCls(n, 'qh-receipt-card') && hasCls(n, 'is-degraded')).length, 2);
    const diaryEl0 = renderDiaryView(receiptState, { selectedIndex: 0 });
    assert.equal(walk(diaryEl0, (n) => hasCls(n, 'qh-wax-stamp') && hasCls(n, 'is-degraded')).length, 1);
    const diaryEl1 = renderDiaryView(receiptState, { selectedIndex: 1 });
    assert.equal(walk(diaryEl1, (n) => hasCls(n, 'qh-wax-stamp') && hasCls(n, 'is-abandoned')).length, 1, '「普通放弃」应优先判为 is-abandoned');

    // 2a) 原版任务与事件链回执纯展示标签防重复（不改持久化 category；杜绝 [原版任务][原版] / [事件链][事件链]，盲盒不按支线降档）
    const formalChainReceiptState = questBoardState({
      事件: {
        任务情报板: {
          区域键: '灰港',
          待阅回执: [
            { id: 'formal:帮铁匠送铁锤', 标题: '帮铁匠送铁锤', 类别: '支线任务', 等级: '原版', 终局: '已完成', 收益: [] },
            { id: 'formal:星辉遗迹的呼唤', 标题: '星辉遗迹的呼唤', 类别: '支线任务', 等级: 'A', 终局: '已失败', 收益结算: [{ 栏号: 1, 文本: '星辰核心 ×1', 状态: 'lost' }, { 栏号: 2, 文本: '未知星石 ×2', 状态: 'lost' }] },
            { id: 'event-hook:lunar_choice', 标题: '裂月的选择', 类别: '本地主线', 等级: '事件链', 终局: '已完成', 收益: [] },
          ],
        },
      },
    });
    assert.equal(formalChainReceiptState.receipts[0].isFormalId, true);
    assert.equal(formalChainReceiptState.receipts[2].isEventChainReceipt, true);
    const fcStripEl = renderReceiptsStrip(formalChainReceiptState.receipts, { mysteryRewards: true });
    const fcCards = walk(fcStripEl, (n) => hasCls(n, 'qh-receipt-card'));
    assert.equal(fcCards.length, 3);
    const card0Tags = walk(fcCards[0], (n) => hasCls(n, 'qh-receipt-tag')).map((n) => n.textContent);
    assert.deepEqual(card0Tags, ['原版任务'], '等级为「原版」的原版任务回执不得重复渲染 [原版]');
    const card1Tags = walk(fcCards[1], (n) => hasCls(n, 'qh-receipt-tag')).map((n) => n.textContent);
    assert.deepEqual(card1Tags, ['原版任务', 'A 级']);
    const card1Rewards = walk(fcCards[1], (n) => hasCls(n, 'qh-receipt-rw')).map((n) => n.textContent);
    assert.ok(card1Rewards[1]?.includes('史诗品质'), `原版 A 级任务第 2 栏盲盒不得按支线降档，实际：${card1Rewards[1]}`);
    const card2Tags = walk(fcCards[2], (n) => hasCls(n, 'qh-receipt-tag')).map((n) => n.textContent);
    assert.deepEqual(card2Tags, ['事件链'], 'event-hook 事件链回执应统一展示「事件链」且不重复贴等级标签');

    // 2b) 待阅结案回执盲盒模式渲染：已完成全明文无问号；折损结案失落栏显「已错失」；已失败/已放弃未领栏显「未获得」且中途已领保留明文
    const mysteryReceiptState = questBoardState({
      事件: {
        任务情报板: {
          区域键: '风车镇',
          待阅回执: [
            {
              id: 'm_done',
              标题: '老矿场暗水渗漏',
              类别: '本地主线',
              等级: 'C',
              终局: '已完成',
              收益结算: [
                { 栏号: 1, 文本: '矿脉护符（优良饰品）×1', 状态: 'open' },
                { 栏号: 2, 文本: '优质寒铁矿锭（普通材料）×3', 状态: 'claimed' },
                { 栏号: 3, 文本: '3500Z 帝冕币', 状态: 'open' },
              ],
            },
            {
              id: 'm_deg',
              标题: '古桥修缮护航',
              类别: '本地主线',
              等级: 'C',
              终局: '折损结案',
              收益结算: [
                { 栏号: 1, 文本: '石雕护符（优良饰品）×1', 状态: 'lost' },
                { 栏号: 2, 文本: '2000Z 帝冕币', 状态: 'open' },
              ],
            },
            {
              id: 'm_fail',
              标题: '商队押运',
              类别: '本地主线',
              等级: 'C',
              终局: '已失败',
              收益结算: [
                { 栏号: 1, 文本: '商队印戒（优良饰品）×1', 状态: 'open' },
                { 栏号: 2, 文本: '普通补给箱×1', 状态: 'claimed' },
                { 栏号: 3, 文本: '3000Z 帝冕币', 状态: 'open' },
              ],
            },
          ],
        },
      },
    });
    const mysteryStripEl = renderReceiptsStrip(mysteryReceiptState.receipts, { mysteryRewards: true });
    const mysteryCards = walk(mysteryStripEl, (n) => hasCls(n, 'qh-receipt-card'));
    assert.equal(mysteryCards.length, 3);
    const doneChips = walk(mysteryCards[0], (n) => hasCls(n, 'qh-receipt-rw')).map((n) => n.textContent);
    assert.deepEqual(doneChips, ['✓矿脉护符（优良饰品）×1', '✓优质寒铁矿锭（普通材料）×3', '✓3500Z 帝冕币'], '圆满结案回执盲盒模式须全部明文 ✓ 且不含 ?');
    const degChips = walk(mysteryCards[1], (n) => hasCls(n, 'qh-receipt-rw')).map((n) => n.textContent);
    assert.deepEqual(degChips, ['✕优良品质（已错失）', '✓2000Z 帝冕币'], '折损结案失落栏在盲盒模式下须显示（已错失），有效栏明文 ✓');
    const failChips = walk(mysteryCards[2], (n) => hasCls(n, 'qh-receipt-rw')).map((n) => n.textContent);
    assert.deepEqual(failChips, ['✕优良品质（未获得）', '✓普通补给箱×1', '✕货币赏金（未获得）'], '已失败回执盲盒模式须保留中途明文 ✓，未领栏显示（未获得）且不含 ?');

    // 待阅回执透传 rewardScale：无显式品级的 C 级剧情第 1 栏在 standard 显示「优良品质」，generous 显示「稀有品质」
    const scaleReceipt = [{
      id: 'rcpt_scale_story',
      title: '古渠密匣',
      displayTitle: '古渠密匣',
      category: '剧情任务',
      rank: 'C',
      outcome: 'degraded',
      outcomeLabel: '普通完成',
      rewards: [
        { slot: 1, text: '神秘核心 ×1', claimed: false, lost: true, state: 'lost' },
        { slot: 2, text: '2000Z 帝冕币', claimed: true, lost: false, state: 'claimed' },
      ],
    }];
    const stdRcptEl = renderReceiptsStrip(scaleReceipt, { mysteryRewards: true, rewardScale: REWARD_SCALES.STANDARD });
    const genRcptEl = renderReceiptsStrip(scaleReceipt, { mysteryRewards: true, rewardScale: REWARD_SCALES.GENEROUS });
    const stdRcptChips = walk(stdRcptEl, (n) => hasCls(n, 'qh-receipt-rw')).map((n) => n.textContent);
    const genRcptChips = walk(genRcptEl, (n) => hasCls(n, 'qh-receipt-rw')).map((n) => n.textContent);
    assert.equal(stdRcptChips[0], '✕优良品质（已错失）', '原版写实回执盲盒 C 级剧情第 1 栏应按原等级示优良品质');
    assert.equal(genRcptChips[0], '✕稀有品质（已错失）', '丰厚越级回执盲盒 C 级剧情第 1 栏应按 +1 档示稀有品质');
  } finally {
    globalThis.document = prevDoc;
  }

  // 3) blockAftershock 与 buildReceiptRecord 全边界（彻底失败退板、撤销旧失效、未领第 1 栏、支线不误划）
  const baseFailBoard = {
    区域键: '灰港',
    区域: '灰港',
    曾接取: ['旧灯塔封印'],
    列表: [{
      id: 'af_fail',
      类别: '本地主线',
      等级: 'C',
      标题: '旧灯塔封印',
      真相: '【假象余震】【收容干预】｜余震引信：底座有暗裂',
      预期收益: ['核心 ×1', '中坚 ×1', '银币 ×2000Z'],
    }],
  };
  const failSwept = sweepClosedQuests(
    { 事件: { 任务情报板: JSON.parse(JSON.stringify(baseFailBoard)) }, 任务列表: {} },
    {
      chatCount: 10,
      prevStat: {
        事件: { 任务情报板: JSON.parse(JSON.stringify(baseFailBoard)) },
        任务列表: { 旧灯塔封印: { 状态: '已失败' } },
      },
    },
  ).stat;
  assert.equal(failSwept['事件']['任务情报板']['待阅回执'][0]['终局'], '已失败');
  assert.equal(failSwept['事件']['任务情报板']['导演状态'], undefined, '彻底失败且移出任务列表的一阶段假象余震严禁留种');

  // 3b) 撤销上一楼层误标的已失效后改为全额兑现 -> 允许圆满留种
  const recoveredStat = sweepClosedQuests(
    {
      事件: {
        任务情报板: {
          ...JSON.parse(JSON.stringify(baseFailBoard)),
          已兑现: { af_fail: [1, 2, 3] },
        },
      },
      任务列表: { 旧灯塔封印: { 状态: '已完成' } },
    },
    {
      chatCount: 12,
      prevStat: {
        事件: {
          任务情报板: {
            ...JSON.parse(JSON.stringify(baseFailBoard)),
            已失效: { af_fail: [1] },
          },
        },
        任务列表: { 旧灯塔封印: { 状态: '进行中' } },
      },
    },
  ).stat;
  assert.equal(recoveredStat['事件']['任务情报板']['导演状态']?.['余震冷却'], 4, '已撤销失效并全额兑现的一阶段余震应正常留种');

  // 3c) 已兑现 [2, 3] 不含第 1 栏 -> 阻断一阶段余震留种
  const missCoreSwept = sweepClosedQuests(
    {
      事件: {
        任务情报板: {
          ...JSON.parse(JSON.stringify(baseFailBoard)),
          已兑现: { af_fail: [2, 3] },
        },
      },
      任务列表: { 旧灯塔封印: { 状态: '已完成' } },
    },
    { chatCount: 12 },
  ).stat;
  assert.equal(missCoreSwept['事件']['任务情报板']['导演状态'], undefined, '缺少第 1 栏兑现的一阶段余震不得留种');

  // 3d) 支线任务状态为「普通完成」时不误划第 1 栏失效
  const sidePartialSwept = sweepClosedQuests(
    {
      事件: {
        任务情报板: {
          区域键: '灰港',
          列表: [{ id: 'sd1', 类别: '支线任务', 等级: 'D', 标题: '送盐', 预期收益: ['铜币 ×400Z', '干粮 ×2'] }],
        },
      },
      任务列表: { 送盐: { 状态: '普通完成' } },
    },
    { chatCount: 12 },
  ).stat;
  assert.notEqual(sidePartialSwept['事件']['任务情报板']['待阅回执'][0]['收益结算'][0]['状态'], 'lost', '支线任务不应因普通完成被误划第 1 栏');

  // 4) cleanRewardDisplayText 估值正则反例与前缀估值 + inferTierFromRankAndSlot 全档位
  assert.equal(cleanRewardDisplayText('古董怀表（价值连城的王室旧物） ×1'), '古董怀表（价值连城的王室旧物） ×1');
  assert.equal(cleanRewardDisplayText('商会账本（预算清单） ×1'), '商会账本（预算清单） ×1');
  assert.equal(cleanRewardDisplayText('镇潮铜铃（优良饰品） ×1'), '镇潮铜铃（优良饰品） ×1');
  assert.equal(cleanRewardDisplayText('秘银短匕（单件估值: 400Z） ×1'), '秘银短匕 ×1');
  assert.equal(cleanRewardDisplayText('火油瓶（市场估价 120Z） ×2'), '火油瓶 ×2');
  assert.equal(classifyRewardSlot('神秘核心 ×1', { slot: 1, category: '剧情任务', rank: 'D', totalSlots: 6 }).tier, 'common');
  assert.equal(classifyRewardSlot('神秘中坚 ×1', { slot: 2, category: '剧情任务', rank: 'S', totalSlots: 6 }).tier, 'epic');
  assert.equal(classifyRewardSlot('神秘基础 ×1', { slot: 5, category: '剧情任务', rank: 'S', totalSlots: 6 }).tier, 'rare');
  assert.equal(classifyRewardSlot('神秘中坚 ×1', { slot: 2, category: '剧情任务', rank: 'C', totalSlots: 6 }).tier, 'common');
  assert.equal(classifyRewardSlot('神秘基础 ×1', { slot: 5, category: '剧情任务', rank: 'C', totalSlots: 6 }).tier, 'common');
  assert.equal(classifyRewardSlot('神秘中坚 ×1', { slot: 2, category: '剧情任务', rank: 'S', totalSlots: 6, rewardScale: 'generous' }).tier, 'legendary');
  assert.equal(classifyRewardSlot('神秘基础 ×1', { slot: 5, category: '剧情任务', rank: 'S', totalSlots: 6, rewardScale: 'generous' }).tier, 'epic');
  assert.equal(classifyRewardSlot('神秘中坚 ×1', { slot: 2, category: '剧情任务', rank: 'C', totalSlots: 6, rewardScale: 'generous' }).tier, 'uncommon');
  assert.equal(classifyRewardSlot('神秘中坚 ×1', { slot: 2, category: '本地主线', rank: 'C', totalSlots: 3 }).tier, 'common');
  assert.equal(classifyRewardSlot('神秘基础 ×1', { slot: 3, category: '本地主线', rank: 'S', totalSlots: 3 }).tier, 'rare');
  assert.equal(classifyRewardSlot('神秘中坚 ×1', { slot: 2, category: '本地主线', rank: 'D', totalSlots: 3 }).tier, 'common');
  assert.equal(classifyRewardSlot('老核心 ×1', { slot: 1, category: '剧情任务', rank: 'A', totalSlots: 10 }).tier, 'epic');
  assert.equal(classifyRewardSlot('老核心 ×1', { slot: 1, category: '剧情任务', rank: 'A', totalSlots: 10, rewardScale: 'generous' }).tier, 'legendary');

  // 5) 25 词白名单全覆盖 + 全/半角混写 + 空格等级标签
  const all25 = [
    '假象余震', '假象余震二段',
    '悬疑反转', '多方竞速', '灾变探索', '护送破局', '阵营调停', '骗局反制', '契约追索', '拼图寻踪', '收容干预', '防线共建', '错案翻查',
    '精密保护', '真伪查证', '隐蔽潜入', '派系制衡', '规则禁忌', '活捉问讯', '限损代价', '善后稳控', '舆论声誉', '资源调度', '契约漏洞', '择时取舍',
  ];
  for (const tag of all25) {
    assert.equal(stripQuestBackendTags(`【${tag}】示例标题`), '示例标题');
    assert.equal(stripQuestBackendTags(`[${tag}] 示例标题`), '示例标题');
  }
  assert.equal(stripTaskTitle('[B 级] 沉锚之匣'), stripTaskTitle('沉锚之匣'));
  assert.equal(stripTaskTitle('【残卷】密信'), stripTaskTitle('[残卷] 密信'));
});

test('v3.1.0 体验打磨回归：防剧透红线、接取双向收口、在板待接索引、行动笔记便签折叠、风物志胶囊收缩与渠道精简', () => {
  const dual = buildWorldbookJson(ejsSource, WORLDBOOK_VERSION);
  const plotTpl = dual.entries['0'].content;
  const updTpl = dual.entries['1'].content;
  const antiArchaicRe = /严禁|务必|切勿|尚无|建表|笔记桶|购物清单|内鬼|黑手身份|事实接取|不拼长串/;

  // 1) 世界书：防剧透红线 + 任务接取边界双向收口 + 变量更新条极简「在板待接」纯标题索引
  const idleStat = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-4月-12日' },
    任务列表: {},
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        更新日: '复兴纪元488年-4月-12日',
        列表: [
          { id: 'q_st', 类别: '剧情任务', 等级: 'C', 标题: '老磨坊铜轴短缺', 方式: '调查', 预期收益: ['400Z'] },
          { id: 'q_m1', 类别: '本地主线', 等级: 'C', 标题: '东郊浅林酒糟抢运', 方式: '委托', 预期收益: ['300Z'] },
          { id: 'q_s1', 类别: '支线任务', 等级: 'D', 标题: '缓丘草药采集', 方式: '委托', 预期收益: ['50Z'] },
          { id: 'q_s2', 类别: '支线任务', 等级: 'D', 标题: '南边麦田夜巡', 方式: '委托', 预期收益: ['50Z'] },
        ],
      },
    },
  };
  const plotIdle = renderEjs(idleStat, { source: plotTpl });
  const updIdle = renderEjs(idleStat, { source: updTpl });
  assert.match(plotIdle, /正文、`<task_info>` 与文末行动选项（如有）只用游戏内自然表述，禁止泄露后台 `定调`、`阻力`、`真相`、骨架名、微词条名或机制规则原话，也不把未查实的作案定性或未出现的特定证据形态提前写进委托目标、角色对话或行动选项/);
  assert.doesNotMatch(plotIdle, /选项与选项思考只按公开目标、明面局势/, '日常闲置轮不得注入单轮步幅中的选项思考细则');
  assert.doesNotMatch(updIdle, /文末行动选项|选项与选项思考/, '变量更新条不得注入行动选项规则');
  assert.match(updIdle, /明确应承、谈妥条件或投入实际行动时按原 `标题` 写入 `\/任务列表`/);
  assert.match(updIdle, /仅查看或闲聊不写入/);
  assert.match(updIdle, /`详情` 与 `目标` 禁止写后台 `定调`\/`阻力`\/`真相`、机制原话或未查实定性/);
  assert.match(updIdle, /默认保持未接取；正文已写入 `\/任务列表` 的新任务保持同 `标题`/);
  assert.match(updIdle, /按目标地（限邻近区域）上限定级（未标上限时最高 A 级），只写薄引子字段 `id`\/`类别`（本地主线 D~S 级 \/ 支线任务 D~B 级）\/`等级`\/`标题`（5~10 字日式西幻白话短语，禁用古风四字格与「与\/和\/及\/、」并列）\/`方式`\/`引导`\/`地点`\/`摘要`（写清起因、当地切口与明面报酬方向，不预写幕后结局，省略 `真相` 与 `预期收益`），本地主线附 `更新日`/);
  assert.doesNotMatch(updIdle, /（不无限拔高）/, 'update 侧剧情追加不得出现孤立的（不无限拔高）括号');
  assert.match(updIdle, /正文达「接取」条件时按原标题写入 `\/任务列表`/);
  assert.match(updIdle, /在板待接（仅作原标题对照，未达「接取」条件不写入 `\/任务列表`）: \[剧情\|C\]老磨坊铜轴短缺、\[主线\|C\]东郊浅林酒糟抢运、\[支线\|D\]缓丘草药采集、\[支线\|D\]南边麦田夜巡/);
  assert.doesNotMatch(plotIdle, antiArchaicRe);
  assert.doesNotMatch(updIdle, antiArchaicRe);
  assert.doesNotMatch(updIdle, /语体: /, '日常停留轮不得注入建板语体锚定，保持 +0 Token');

  const initUpd = renderEjs({ 世界: { 地点: '风车镇', 时间: '复兴纪元488年-4月-12日' }, 事件: {} }, { source: updTpl });
  assert.match(initUpd, /5~10 字日式西幻白话短语，优选 6~9 字，不带 `（个人）` 后缀，团队任务可附 `（团队）`；写明具体委托事由、目标魔物或待查物件，可用 1 个「的」，同板各条变换句式，禁用古风四字格、文言缩写、双地名拼接、同字叠用、末尾附方式词与「与\/和\/及\/、」并列，不泄露幕后主使或结论性定性词如内应、骗局、阴谋/);
  assert.doesNotMatch(initUpd, antiArchaicRe);

  // 1b) 单条目 all 模式不重复输出「在板待接」；未接取任务存在残留笔记桶时提示「追加」而非「新建」；换区轮仍放行被提及的跨区剧情任务
  const allIdle = renderEjs(idleStat, { source: ejsSource });
  assert.doesNotMatch(allIdle, /在板待接（/, '单条目 all 模式已有「在板可接」，不得重复输出「在板待接」');
  const staleBucketStat = {
    ...idleStat,
    事件: {
      任务情报板: {
        ...idleStat.事件.任务情报板,
        意向: ['q_m1'],
        笔记: { q_m1: {} },
      },
    },
  };
  const updStaleBucket = renderEjs(staleBucketStat, { source: updTpl });
  assert.match(updStaleBucket, /东郊浅林酒糟抢运｜笔记键:`q_m1`（仅本轮接取时追加，可用键:c1、c2）/, '未接取但残留空笔记桶时应提示追加并提供双可用键而非新建');
  assert.doesNotMatch(updStaleBucket, /首轮例外：仅当本轮同步接取/, '仅有已存在桶的待接取项时不得混入并入同一 insert 的首轮例外提示');
  const relocateStoryChat = [{ is_user: true, mes: '我去查一下老磨坊铜轴短缺。' }];
  const updRelocateStory = renderEjs(
    { ...idleStat, 世界: { 地点: '暮林城', 时间: '复兴纪元488年-4月-13日' } },
    { source: updTpl, chat: relocateStoryChat, lastUserMessageId: 0 },
  );
  assert.match(updRelocateStory, /老磨坊铜轴短缺｜笔记键:`q_st`（仅本轮接取时新建，首条用c1）/, '换区轮跨区保留的未锁定剧情任务被提及应放行接取当轮笔记');

  // 2) 行动笔记小便签默认折叠 + 点标题展开 + 点勾选不触发展开 + 全展开开关 + 粘底栏 0 选隐身
  const prevDoc = globalThis.document;
  const makeNode = (tag) => {
    const listeners = new Map();
    const attrs = new Map();
    const cls = new Set();
    const node = {
      tagName: String(tag || 'div').toUpperCase(),
      children: [],
      parentNode: null,
      textContent: '',
      hidden: false,
      classList: {
        add: (...xs) => xs.forEach((x) => cls.add(x)),
        remove: (...xs) => xs.forEach((x) => cls.delete(x)),
        contains: (x) => cls.has(x),
        toggle: (x, f) => (f === undefined ? (cls.has(x) ? cls.delete(x) : cls.add(x)) : (f ? cls.add(x) : cls.delete(x))),
      },
      get className() { return Array.from(cls).join(' '); },
      set className(v) { cls.clear(); String(v || '').split(/\s+/).filter(Boolean).forEach((x) => cls.add(x)); },
      setAttribute(k, v) { attrs.set(k, String(v)); },
      getAttribute(k) { return attrs.get(k) ?? null; },
      closest(sel) {
        const wants = String(sel || '').split(',').map((s) => s.trim().replace(/^\./, '')).filter(Boolean);
        let cur = node;
        while (cur) {
          if (wants.some((w) => cur.classList?.contains(w))) return cur;
          cur = cur.parentNode;
        }
        return null;
      },
      addEventListener(ev, fn) {
        if (!listeners.has(ev)) listeners.set(ev, []);
        listeners.get(ev).push(fn);
      },
      dispatch(ev, extra = {}) {
        let stopped = false;
        let cur = node;
        const eventObj = { target: node, stopPropagation() { stopped = true; }, preventDefault() {}, ...extra };
        while (cur && !stopped) {
          eventObj.currentTarget = cur;
          for (const fn of cur._listeners?.get(ev) || []) fn(eventObj);
          cur = cur.parentNode;
        }
      },
      _listeners: listeners,
      appendChild(it) { node.append(it); return it; },
      append(...items) {
        for (const it of items) {
          if (it === null || it === undefined || it === false) continue;
          if (typeof it === 'string' || typeof it === 'number') node.textContent += String(it);
          else { it.parentNode = node; node.children.push(it); }
        }
      },
    };
    return node;
  };
  const walk = (n, fn) => { fn(n); for (const c of n.children || []) walk(c, fn); };
  const findAll = (n, pred) => { const out = []; walk(n, (x) => { if (pred(x)) out.push(x); }); return out; };
  globalThis.document = { createElement: (t) => makeNode(t), createTextNode: (s) => String(s) };
  try {
    const parsed = parseTaskNotesBucket({
      c1: { 来源: '酒馆侍者', 标签: '金谷城抢单', 状态: '待核实', 内容: '对方正高价抢订林场木料与车马。' },
      c2: { 来源: '凹道口现场', 标签: '缺车轴绳索', 状态: '待准备', 内容: '四轮货车断轴，急需备用车轴与绳索。' },
    }, 'q_m1');
    let selectCount = 0;
    const pane = renderQuestNotesPane(
      { id: 'q_m1', notesKey: 'q_m1', notes: parsed.notes, noteGroups: parsed.groups, noteCounts: parsed.counts, noteCount: 2 },
      {
        compact: false,
        editMode: false,
        onToggleSelect: () => { selectCount += 1; },
      },
    );
    const details = findAll(pane, (n) => n.classList.contains('qh-note-detail'));
    assert.equal(details.length, 2);
    assert.equal(details[0].hidden, false, '便签详情应默认常驻展示、不再折叠');
    assert.equal(details[1].hidden, false);
    assert.equal(findAll(pane, (n) => n.classList.contains('qh-note-caret')).length, 0, '移除便签抽屉后不应渲染折叠箭头');
    assert.equal(findAll(pane, (n) => n.classList.contains('qh-notes-expand-all')).length, 0, '移除便签抽屉后不应渲染全展开按钮');

    const rows = findAll(pane, (n) => n.classList.contains('qh-note-row'));
    assert.equal(rows[0].getAttribute('role'), 'checkbox', '整张便签卡应作为大面积 checkbox 勾选区');
    assert.equal(rows[0].getAttribute('tabindex'), '0', '整张便签卡应可键盘聚焦');
    assert.equal(rows[0].getAttribute('aria-checked'), 'false');

    // PC 非编辑双列模式下应按奇偶拆分到两列独立瀑布流容器，并保留 --qh-note-order 以支持窄屏还原顺序
    const cols = findAll(pane, (n) => n.classList.contains('qh-note-col'));
    assert.equal(cols.length, 2, 'PC 非编辑双列模式应渲染左右两列瀑布流容器');
    assert.equal(cols[0].children.length, 1);
    assert.equal(cols[1].children.length, 1);
    assert.equal(rows[0].getAttribute('style'), '--qh-note-order: 0;');
    assert.equal(rows[1].getAttribute('style'), '--qh-note-order: 1;');

    const threeParsed = parseTaskNotesBucket({
      c1: { 来源: '磨坊', 标签: '有限运力', 状态: '备忘', 内容: '一' },
      c2: { 来源: '磨坊', 标签: '抢运时限', 状态: '备忘', 内容: '二' },
      c3: { 来源: '磨坊', 标签: '食宿与路粮', 状态: '备忘', 内容: '三' },
      c4: { 来源: '车夫', 标签: '车行截路要价', 状态: '备忘', 内容: '四' },
      c5: { 来源: '车夫', 标签: '余马与涨价缘由', 状态: '备忘', 内容: '五' },
    }, 'q_m5');
    const fivePane = renderQuestNotesPane(
      { id: 'q_m5', notesKey: 'q_m5', notes: threeParsed.notes, noteGroups: threeParsed.groups, noteCounts: threeParsed.counts, noteCount: 5 },
      { compact: false, editMode: false },
    );
    const fiveCols = findAll(fivePane, (n) => n.classList.contains('qh-note-col'));
    assert.equal(fiveCols.length, 2);
    assert.deepEqual(
      fiveCols[0].children.map((n) => n.getAttribute('data-note-key')),
      ['c1', 'c3', 'c5'],
      '左列应依次容纳第 1、3、5 条便签，使第 5 条紧贴上方第 3 条',
    );
    assert.deepEqual(
      fiveCols[1].children.map((n) => n.getAttribute('data-note-key')),
      ['c2', 'c4'],
      '右列应依次容纳第 2、4 条便签',
    );
    // 点击便签正文或顶栏任意处均直接触发勾选
    details[0].dispatch('click');
    assert.equal(selectCount, 1, '点击便签正文区域应直接触发整卡勾选');
    rows[1].dispatch('keydown', { key: 'Enter' });
    assert.equal(selectCount, 2, '键盘 Enter 应触发便签勾选');
    rows[1].dispatch('keydown', { key: ' ' });
    assert.equal(selectCount, 3, '键盘 Space 应触发便签勾选');

    const editNotesPane = renderQuestNotesPane(
      { id: 'q_m1', notesKey: 'q_m1', notes: parsed.notes, noteGroups: parsed.groups, noteCounts: parsed.counts, noteCount: 2 },
      { compact: false, editMode: true },
    );
    const editDetails = findAll(editNotesPane, (n) => n.classList.contains('qh-note-detail'));
    assert.equal(editDetails.every((d) => d.hidden === false), true, '修改模式下所有便签详情应常驻展开');

    const emptySticky = renderNotesStickyBar({ compact: true, visible: true, selectedNotes: [] });
    assert.equal(emptySticky.hidden, true, '未勾选任何便签时粘底动作栏应隐身不占屏');
    emptySticky._sync([{ tag: '金谷城抢单', status: '待核实' }], 'verify', true);
    assert.equal(emptySticky.hidden, false, '勾选便签后粘底动作栏应弹出');
    emptySticky._sync([{ tag: '金谷城抢单', status: '待核实' }], 'verify', false);
    assert.equal(emptySticky.hidden, true, '切回委托详情页签时粘底动作栏应隐藏');
    emptySticky._sync([], 'verify', true);
    assert.equal(emptySticky.hidden, true, '清空勾选后粘底动作栏应重新隐身');

    // 3) 风物志：限时异动与地区余波默认收缩为彩色胶囊墙，按分区独立「展开全部」，点击胶囊展开单条，修改模式自动全展开
    const loreState = readState({
      世界: { 地点: '风车镇', 时间: '复兴纪元488年-4月-12日' },
      事件: {
        任务情报板: {
          区域键: '风车镇',
          区域: '风车镇',
          余波: {
            风车镇: [
              '[绿][至复兴纪元488年-4月-20日]【春季酒品评鉴】磨坊广场正在举办春季麦酒评鉴。',
              '[黄]【东郊林道盗采】东侧浅林近期出现无照伐木痕迹。',
            ],
          },
        },
      },
    }).questBoard;
    let clickedTraitUid = '';
    const toggleAllLog = [];
    const collapsedLore = renderLoreView(loreState, {
      regionDisplay: '风车镇',
      traitsAllOpen: false,
      onToggleTraitChip: (uid) => { clickedTraitUid = uid; },
      onToggleTraitsAll: (sec, open) => { toggleAllLog.push([sec, open]); },
    });
    const chips = findAll(collapsedLore, (n) => n.classList.contains('qh-trait-chip'));
    assert.equal(chips.length, 2, '默认应将常驻与限时词条合并收缩为单条胶囊墙');
    assert.equal(findAll(collapsedLore, (n) => n.classList.contains('qh-lore-note')).length, 0, '默认未点开胶囊时不展开大卡片');
    assert.equal(chips[0].classList.contains('is-temp'), false, '常驻词条应排在前面（实线）');
    assert.equal(chips[1].classList.contains('is-temp'), true, '限时词条应排在后面（虚线）');
    chips[0].dispatch('click');
    assert.ok(clickedTraitUid.includes('东郊林道盗采'), '点击首枚常驻胶囊应回传该词条 uid');

    const sectionToggles = findAll(collapsedLore, (n) => n.classList.contains('qh-subhead-toggle'));
    assert.equal(sectionToggles.length, 1, '合并后的城邦风物词条带应提供单一「展开全部」按钮');
    sectionToggles[0].dispatch('click');
    assert.deepEqual(toggleAllLog, [['all', true]], '点击展开全部应上报 all 分区展开');

    const allOpenLore = renderLoreView(loreState, {
      regionDisplay: '风车镇',
      traitsAllOpen: true,
    });
    assert.equal(findAll(allOpenLore, (n) => n.classList.contains('qh-lore-note')).length, 2, '展开全部后应展示全部 2 条词条卡');
    assert.equal(findAll(allOpenLore, (n) => n.classList.contains('qh-trait-chip')).length, 0, '展开全部后不再渲染胶囊墙');

    // 城邦站牌红绿灯与手机二级风物切换验证
    const cityLights = findAll(collapsedLore, (n) => n.classList.contains('qh-city-lights'));
    assert.ok(cityLights.length >= 1, '城邦行记站牌应展示城邦现状红绿灯');
    const mobileOverview = renderLoreView(loreState, { regionDisplay: '风车镇', compact: true, mobileLoreView: 'overview' });
    assert.ok(mobileOverview.classList.contains('is-mobile-overview'), '手机风物志默认一级为世界剪报+城邦站牌总览');
    assert.equal(findAll(mobileOverview, (n) => n.classList.contains('qh-footprint-station')).length, 1);
    const mobileCity = renderLoreView(loreState, { regionDisplay: '风车镇', compact: true, mobileLoreView: 'city' });
    assert.ok(mobileCity.classList.contains('is-mobile-city'), '手机风物志二级应展示城邦详情与返回总览栏');
    assert.equal(findAll(mobileCity, (n) => n.classList.contains('qh-mobile-nav-bar')).length, 1, '手机风物志二级应渲染顶部返回风物总览导航栏');

    const singleOpenLore = renderLoreView(loreState, {
      regionDisplay: '风车镇',
      expandedTraitUid: clickedTraitUid,
    });
    assert.equal(findAll(singleOpenLore, (n) => n.classList.contains('qh-trait-chip-detail')).length, 1, '点开单枚胶囊应仅展开该条详情');
    assert.equal(findAll(singleOpenLore, (n) => n.classList.contains('qh-lore-note')).length, 1);

    const editLore = renderLoreView(loreState, { regionDisplay: '风车镇', editMode: true });
    assert.equal(findAll(editLore, (n) => n.classList.contains('qh-trait-chip')).length, 0, '修改模式应自动全展开词条卡');
    assert.equal(findAll(editLore, (n) => n.classList.contains('qh-lore-note')).length, 2);

    // 4) 详情渠道纸条精简、回形针笔记入口、唯一火漆印、手机端独立二级详情页 & 暗色/红绿灯 CSS 契约
    const panelJsSrc = readPanelSources();
    assert.match(panelJsSrc, /item\.channelType === 'public' \? '公开' : '非公开'/, '详情渠道纸条应显式渲染 公开 / 非公开');
    assert.doesNotMatch(panelJsSrc, /渠道 · \$\{item\.channelLabel\}/, '详情渠道纸条不得残留冗长「渠道 · 公开告示/非公开线索」');
    assert.match(panelJsSrc, /qh-mobile-detail-page/, '手机端应采用独立二级详情页容器');
    assert.match(panelJsSrc, /← 返回委托列表/, '手机端二级详情页应提供返回委托列表按钮');
    assert.match(panelJsSrc, /qh-notes-stack-btn/, '委托详情应接入回形针行动笔记入口按钮');
    assert.match(panelJsSrc, /createWaxSealSvg/, '接取委托按钮应保留唯一红色火漆印');
    assert.match(panelJsSrc, /当前位置/, '驻地称谓应统一为当前位置');
    const panelCssSrc = readPanelCss();
    assert.match(panelCssSrc, /\.qh\[data-theme="dark"\]\s+\.qh-trait-chip-ttl\.is-urgent/, '暗色主题必须显式覆写风物志胶囊紧急倒计时红色');
    assert.match(panelCssSrc, /\.qh-mobile-detail-page\s*>\s*\.qh-notes-sticky-bar/, '手机端二级详情页底栏应独立固定不随滚动');
    assert.match(panelCssSrc, /--qh-teal-solid-bg:\s*#1f5c62/, '暗色主题青底徽章应具备高对比度底色');
    assert.match(panelCssSrc, /scrollbar-gutter:\s*stable/, '书页滚屏应固定滚动条槽位防止筛选拉伸抖动');
    assert.doesNotMatch(panelCssSrc, /\.qh-notes-sticky-empty/, '已删除的粘底空提示死 CSS 应清理干净');

    // 5) 审校修复与第三部分特性回归：信封分类线稿小图标、圆满奖励按品质渐变底（普通无渐变）、无胶带、暗色优先级、笔记固定顶栏+滚区、resetForChatChange
    const storyRewardQuest = {
      id: 'q_story_env',
      title: '古堡秘匣',
      category: '剧情任务',
      rank: 'A',
      accepted: false,
      rewardItems: [
        { slot: 1, text: '传说级·星辉长剑', claimed: false, lost: false },
        { slot: 2, text: '300Z 赏金', claimed: false, lost: false },
        { slot: 3, text: '城主府通行凭证', claimed: false, lost: false },
        { slot: 4, text: '古旧密信卷轴', claimed: false, lost: false },
        { slot: 5, text: '浓缩疗伤药剂 ×2', claimed: false, lost: false },
        { slot: 6, text: '精良级·轻甲护腕', claimed: false, lost: false },
      ],
    };
    const mysteryBox = renderQuestRewardsBox(storyRewardQuest, { rewardDisplayMode: 'mystery' });
    const miniIcons = findAll(mysteryBox, (n) => n.classList.contains('qh-env-mini-icon'));
    assert.equal(miniIcons.length, 5, '5 个常规信封均应附带右下角分类线稿小图标');
    assert.ok(miniIcons[0].classList.contains('is-kind-coins'), '货币信封应匹配钱币小图标');
    assert.ok(miniIcons[1].classList.contains('is-kind-badge'), '凭证信封应匹配凭证小图标');
    assert.ok(miniIcons[2].classList.contains('is-kind-scroll'), '卷轴/密信信封应匹配卷轴小图标');
    assert.ok(miniIcons[3].classList.contains('is-kind-pouch'), '药剂/素材信封应匹配药袋小图标');
    assert.ok(miniIcons[4].classList.contains('is-kind-chest'), '装备/器物信封应匹配宝箱小图标');

    const plainBox = renderQuestRewardsBox(storyRewardQuest, { rewardDisplayMode: 'detail' });
    const plainPerfect = findAll(plainBox, (n) => n.classList.contains('qh-reward-perfect-chip'))[0];
    assert.ok(plainPerfect && plainPerfect.classList.contains('is-tier-legendary'), '明文模式圆满奖励卡应同步挂载品质类名以呈现对应品质渐变底');

    assert.doesNotMatch(panelCssSrc, /\.qh-clipping-card::before/, '世界剪报卡片不应残留半透明胶带');
    assert.match(panelCssSrc, /\.qh-mystery-slot\.qh-reward-perfect-banner\.is-tier-common\s*\{\s*background:\s*var\(--qh-paper-card\);/, '普通品质圆满奖励横幅应明确无渐变底');
    assert.match(panelCssSrc, /\.qh-index-item\.is-accepted::before,[\s\S]*?content:\s*"";/, '已接取卡片左侧 5px 粗条必须声明 content 与定位');
    assert.match(panelCssSrc, /\.qh-index-item\.is-accepted\.is-selected/, '已接取卡片在 PC 选中时应保留选中高亮描边');
    assert.match(panelCssSrc, /\.qh\[data-theme="dark"\]\s+\.qh-region-header\s*\{[\s\S]*?background:\s*transparent;/, '暗色驻地抬头须重置旧矩形背景与阴影');
    assert.match(panelCssSrc, /\.qh\[data-theme="dark"\]\s+\.qh-qbadge--accepted\s*\{[\s\S]*?var\(--qh-teal-solid-bg\)/, '暗色已接取徽章须覆写为高对比青金底');
    assert.match(panelCssSrc, /\.qh-footprint-station:hover\s+\.qh-footprint-card/, '手机端风物志去蓝框须作用于 .qh-footprint-card');
    assert.match(panelCssSrc, /\.qh-page-right\.is-notes-mode\s+\.qh-dossier-pane--notes/, '行动笔记二级页应固定顶栏并由内部滚区独立滚动');
    assert.match(panelJsSrc, /if \(ev\.target && typeof ev\.target\.closest === 'function' && ev\.target\.closest\('button'\)\) return;/, '任务卡片 keydown 须放行内嵌 ☆/✕ 按钮防事件劫持');
    assert.match(panelJsSrc, /ui\.mobileLoreView\s*=\s*'overview';[\s\S]*?ui\.loreTraitsAllOpen\s*=\s*false;/, 'resetForChatChange 应同步重置 mobileLoreView 与布尔型 loreTraitsAllOpen');
    const noteBadgeIdx = panelJsSrc.indexOf('qh-qbadge--notes');
    const intentBadgeIdx = panelJsSrc.indexOf("qh-qbadge--intent', '★'");
    assert.ok(noteBadgeIdx > 0 && intentBadgeIdx > noteBadgeIdx, '卡片左上 5 徽章中「笔记 N」优先级须高于「★」防未读红点被截断');

    // 6) 全大陆重大余波默认收缩彩色胶囊墙 + 风物志小标题琥珀竖杠 + 死 CSS 清理回归
    const worldLoreState = readState({
      世界: { 地点: '风车镇', 时间: '复兴纪元488年-4月-12日' },
      事件: {
        任务情报板: {
          区域键: '风车镇',
          区域: '风车镇',
          余波: {
            世界: [
              '[红][至复兴纪元488年-4月-25日]【商路戒严】金谷城至北境主干道临时征收通行税。',
              '[黄]【北境残冬消融】今年融雪提前，低洼河谷路段多处泥泞。',
            ],
          },
        },
      },
    }).questBoard;
    let worldClickedUid = '';
    const worldToggleLog = [];
    const collapsedWorldLore = renderLoreView(worldLoreState, {
      regionDisplay: '风车镇',
      worldTraitsAllOpen: false,
      onToggleTraitChip: (uid) => { worldClickedUid = uid; },
      onToggleTraitsAll: (sec, open) => { worldToggleLog.push([sec, open]); },
    });
    const worldChips = findAll(collapsedWorldLore, (n) => n.classList.contains('qh-trait-chip'));
    assert.equal(worldChips.length, 2, '全大陆重大余波默认应收缩为彩色胶囊墙');
    assert.equal(findAll(collapsedWorldLore, (n) => n.classList.contains('qh-clipping-card')).length, 0, '世界余波默认未展开时不渲染大剪报卡片');
    assert.equal(worldChips[0].classList.contains('is-temp'), false, '世界余波常驻胶囊应排在前面（实线）');
    assert.equal(worldChips[1].classList.contains('is-temp'), true, '世界余波限时胶囊应排在后面（虚线）');
    worldChips[0].dispatch('click');
    assert.ok(worldClickedUid.startsWith('world:') && worldClickedUid.includes('北境残冬消融'), '点击世界余波胶囊应回传 world: 前缀 uid');
    const worldToggleBtn = findAll(collapsedWorldLore, (n) => n.getAttribute('data-trait-section') === 'world')[0];
    assert.ok(worldToggleBtn, '全大陆重大余波页头应提供独立展开全部开关');
    worldToggleBtn.dispatch('click');
    assert.deepEqual(worldToggleLog, [['world', true]], '点击世界余波展开按钮应上报 world 分区');

    const singleWorldLore = renderLoreView(worldLoreState, {
      regionDisplay: '风车镇',
      expandedTraitUid: worldClickedUid,
    });
    assert.equal(findAll(singleWorldLore, (n) => n.classList.contains('qh-clipping-card')).length, 1, '点开单枚世界余波胶囊应仅展开该条剪报详情');

    const expandedWorldLore = renderLoreView(worldLoreState, {
      regionDisplay: '风车镇',
      worldTraitsAllOpen: true,
    });
    assert.equal(findAll(expandedWorldLore, (n) => n.classList.contains('qh-clipping-card')).length, 2, '展开全部后应展示全部世界剪报卡片');

    assert.match(panelCssSrc, /\.qh-subhead::before[\s\S]*?background:\s*var\(--qh-amber\)/, '风物志小标题应带琥珀色细竖杠装饰');
    assert.match(panelCssSrc, /\.qh-quest-index\s*\{[\s\S]*?gap:\s*5px;/, 'PC 委托卡片列表间距应收紧至 5px');
    assert.match(panelCssSrc, /\.qh-pocket-list\s*\{[\s\S]*?gap:\s*6px;/, '手机委托卡片列表间距应收紧至 6px');
    assert.doesNotMatch(panelCssSrc, /\.qh-dossier-tabs|\.qh-diary-mobile-nav|\.qh-region-day-chip|\.qh-pocket-chevron|\.qh-mystery-glyph|\.qh-mystery-corner|\.qh-perfect-glyph/, '已废弃的旧 UI 死 CSS 应清理干净');

    // 7) 双层审查修复回归：[hidden] 兜底、暗色信封变量、安全区、手机状态重置与离线版防劫持
    assert.match(panelCssSrc, /\.qh \[hidden\]\s*\{\s*display:\s*none\s*!important;\s*\}/, '顶层 .qh [hidden] 规则必须覆盖 display:flex/inline-flex，防手机双返回栏与顶栏空圆点');
    assert.match(panelCssSrc, /\.qh-mobile-detail-scroll\s+\.qh-dossier-footer\s*\{[\s\S]*?env\(safe-area-inset-bottom,\s*0px\)/, '手机端委托二级详情页固定底栏须保留底部安全区 padding');
    assert.doesNotMatch(panelCssSrc, /--qh-gold-deep/, '不得引用未定义的 --qh-gold-deep 变量');
    const darkRedChipIdx = panelCssSrc.indexOf('.qh[data-theme="dark"] .qh-trait-chip.is-red {');
    const darkActiveChipIdx = panelCssSrc.indexOf('.qh[data-theme="dark"] .qh-trait-chip.is-active {');
    assert.ok(darkRedChipIdx > 0 && darkActiveChipIdx > darkRedChipIdx, '暗色胶囊 .is-active 必须排在 .is-red 之后确保 currentColor 边框生效');

    const panelViewsSrc = readPanelSources();
    assert.doesNotMatch(panelViewsSrc, /fill="#fffdf6"/, '已兑现信封 SVG 不得硬编码纯白 #fffdf6 破坏暗色对比度');
    assert.match(panelViewsSrc, /fill="var\(--qh-env-letter,\s*#fffdf6\)"/, '已兑现信封内纸须接入 --qh-env-letter 主题变量');

    const runtimeJsSrc = readRuntimeSources();
    assert.match(runtimeJsSrc, /isOfflineBundle\s*=\s*Boolean\([^)]*__QuestHelperOfflineBundle/, 'runtime 必须识别 __QuestHelperOfflineBundle 跳过离线版联网覆盖');
    assert.match(panelJsSrc, /if \(ui\.mobileExpandedQuestKey && !filtered\.some/, '手机端 mobileExpandedQuestKey 校验必须对齐当前筛选列表 filtered');
    assert.match(panelJsSrc, /ui\.mobileExpandedQuestKey\s*=\s*'';\s*\r?\n\s*ui\.questSubTab\[mobileQKey\]\s*=\s*'detail';/, '手机端返回委托列表时应同步归位行动笔记子页状态');

    // 8) 详情底栏固定吸底 + 去高危 GPU 滤镜/常驻 perspective + PC 原地切任务仅刷新右页 + 时限占位词清洗与三档色阶
    assert.match(panelCssSrc, /\.qh-page-right\.has-dossier[\s\S]*?overflow:\s*hidden;/, 'PC 卷宗右页应采用 flex 固定底栏布局');
    assert.match(panelCssSrc, /\.qh-dossier-detail-scroll\s*\{[\s\S]*?overflow-y:\s*auto;/, '详情正文应置于独立滚区防止底栏随内容漂移');
    assert.match(panelCssSrc, /\.qh-btn--quest-accept\s*\{[\s\S]*?flex:\s*1 1 auto;/, 'PC 与手机端接取委托主按钮均应拉满弹性宽度');
    assert.doesNotMatch(panelCssSrc, /qh-parchment-grain|mix-blend-mode/, '不得在 .qh-body 上叠加实时 SVG feTurbulence 滤镜或 mix-blend-mode，避免 iframe 合成层丢绘空白');
    assert.doesNotMatch(panelViewsSrc, /qh-parchment-grain|feTurbulence/, '已移除的实时噪点 SVG filter 不得残留在外壳 defs 中');
    assert.doesNotMatch(panelCssSrc, /\.qh\s*\{[^}]*perspective:/, '根容器 .qh 不得常驻 3D perspective');
    assert.doesNotMatch(panelCssSrc, /\.qh-spread\s*\{[^}]*perspective:/, '双页容器 .qh-spread 不得常驻 3D perspective');
    const selectPcMatch = panelJsSrc.match(/const selectPcQuest = \(targetItem\) => \{([\s\S]*?)\r?\n  \};/);
    assert.ok(selectPcMatch, '应定义 PC 端原地切换函数 selectPcQuest');
    const selectPcBody = selectPcMatch[1];
    assert.match(selectPcBody, /cancelOpen\(\);/, 'selectPcQuest 内部须先取消残留开合动画');
    assert.match(selectPcBody, /entry\.row\.classList\.toggle\('is-selected',\s*active\);/, 'selectPcQuest 内部须原地更新左侧卡片高亮');
    assert.match(selectPcBody, /entry\.row\.setAttribute\('aria-current',\s*active \? 'true' : 'false'\);/, 'selectPcQuest 内部须同步 aria-current');
    assert.match(selectPcBody, /mountRightPage\(targetItem,\s*\{\s*resetScroll:\s*true\s*\}\);/, 'selectPcQuest 内部须仅重建右侧卷宗并归零滚动');
    assert.match(panelCssSrc, /\.qh-qbadge--deadline,\s*\r?\n\.qh-qbadge--deadline\.is-urgent\s*\{[^}]*color:\s*var\(--qh-crimson\);/, 'urgent 时限徽章须采用绯红警戒色');
    assert.match(panelCssSrc, /\.qh-qbadge--deadline\.is-soon\s*\{[^}]*color:\s*#854e0a;/, 'soon 时限徽章须采用暖琥珀提醒色');
    assert.match(panelCssSrc, /\.qh-qbadge--deadline\.is-calm\s*\{[^}]*color:\s*#255382;/, 'calm 时限徽章须采用钢青蓝区分普通灰棕徽章');
    assert.match(panelCssSrc, /\.qh\[data-theme="dark"\]\s+\.qh-qbadge--deadline\.is-urgent\s*\{[^}]*color:\s*#f59c90;/, '暗色主题须覆盖 urgent 时限徽章');
    assert.match(panelCssSrc, /\.qh\[data-theme="dark"\]\s+\.qh-qbadge--deadline\.is-soon\s*\{[^}]*color:\s*#f0c47a;/, '暗色主题须覆盖 soon 时限徽章');
    assert.match(panelCssSrc, /\.qh\[data-theme="dark"\]\s+\.qh-qbadge--deadline\.is-calm\s*\{[^}]*color:\s*#9ac6f5;/, '暗色主题须覆盖 calm 钢青蓝时限徽章');
    assert.match(panelJsSrc, /qh-page-left',\s*\[\s*el\('div',\s*'qh-setting-stack',\s*\[entryGroup\]\)/, '设置页左页仅放外观与入口偏好以保证标准 PC 一屏展示');
    assert.match(panelJsSrc, /qh-page-right',\s*\[\s*el\('div',\s*'qh-setting-stack',\s*\[verGroup,\s*el\('div',\s*'qh-setting-divider'\),\s*editGroup\]\)/, '设置页右页应并排承接版本兼容与修改模式，消除左页溢出与右页大块留白');

    // formatQuestDeadline 六档分界真值表断言（无时限 / 逾期 / 今日 / 剩1天 / 2~3天 / >3天 / 纯文本）
    assert.equal(formatQuestDeadline({ deadline: '', deadlineDaysLeft: null }), null);
    assert.deepEqual(formatQuestDeadline({ deadline: '488年-4月-10日', deadlineDaysLeft: -2 }), {
      urgency: 'urgent',
      badgeText: '已逾期',
      slipText: '时限 · 488年-4月-10日（已逾期 2 天）',
    });
    assert.deepEqual(formatQuestDeadline({ deadline: '488年-4月-12日', deadlineDaysLeft: 0 }), {
      urgency: 'urgent',
      badgeText: '今日截止',
      slipText: '时限 · 488年-4月-12日（今日截止）',
    });
    assert.deepEqual(formatQuestDeadline({ deadline: '488年-4月-13日', deadlineDaysLeft: 1 }), {
      urgency: 'urgent',
      badgeText: '剩 1 天',
      slipText: '时限 · 488年-4月-13日（剩 1 天）',
    });
    assert.deepEqual(formatQuestDeadline({ deadline: '488年-4月-14日', deadlineDaysLeft: 2 }), {
      urgency: 'soon',
      badgeText: '剩 2 天',
      slipText: '时限 · 488年-4月-14日（剩 2 天）',
    });
    assert.deepEqual(formatQuestDeadline({ deadline: '488年-4月-15日', deadlineDaysLeft: 3 }), {
      urgency: 'soon',
      badgeText: '剩 3 天',
      slipText: '时限 · 488年-4月-15日（剩 3 天）',
    });
    assert.deepEqual(formatQuestDeadline({ deadline: '488年-4月-16日', deadlineDaysLeft: 4 }), {
      urgency: 'calm',
      badgeText: '剩 4 天',
      slipText: '时限 · 488年-4月-16日（剩 4 天）',
    });
    assert.deepEqual(formatQuestDeadline({ deadline: '发车前', deadlineDaysLeft: null }), {
      urgency: 'calm',
      badgeText: '限时',
      slipText: '时限 · 发车前',
    });

    // 时限占位词清洗、剩余天数计算与双向跨年无年份对称回退（±180 天）
    assert.deepEqual(normalizeQuestDeadline('无', '复兴纪元488年-4月-12日'), { deadline: '', daysLeft: null });
    assert.deepEqual(normalizeQuestDeadline('长期有效', '复兴纪元488年-4月-12日'), { deadline: '', daysLeft: null });
    assert.deepEqual(normalizeQuestDeadline('不限', '复兴纪元488年-4月-12日'), { deadline: '', daysLeft: null });
    assert.deepEqual(normalizeQuestDeadline('—', '复兴纪元488年-4月-12日'), { deadline: '', daysLeft: null });
    assert.deepEqual(normalizeQuestDeadline('复兴纪元488年-04月-11日', '复兴纪元488年-4月-12日'), { deadline: '复兴纪元488年-04月-11日', daysLeft: -1 });
    assert.deepEqual(normalizeQuestDeadline('复兴纪元488年-04月-12日', '复兴纪元488年-4月-12日'), { deadline: '复兴纪元488年-04月-12日', daysLeft: 0 });
    assert.deepEqual(normalizeQuestDeadline('至复兴纪元488年-4月-16日', '复兴纪元488年-4月-12日'), { deadline: '至复兴纪元488年-4月-16日', daysLeft: 4 });
    assert.deepEqual(normalizeQuestDeadline('发车前', '复兴纪元488年-4月-12日'), { deadline: '发车前', daysLeft: null });
    assert.deepEqual(normalizeQuestDeadline('12月-25日', '复兴纪元489年-1月-5日'), { deadline: '12月-25日', daysLeft: -11 }, '年初遇到无年份去年底日期应回退上年判为已逾期 -11 天');
    assert.deepEqual(normalizeQuestDeadline('1月-5日', '复兴纪元488年-12月-25日'), { deadline: '1月-5日', daysLeft: 11 }, '年底遇到无年份次年初日期应前推次年判为剩 11 天');

    const dlState = readState({
      世界: { 地点: '风车镇', 时间: '复兴纪元488年-4月-12日' },
      任务列表: {
        '商队护送': { 状态: '进行中', 进展: '[4月-12日] 刚出发。', 时限: '复兴纪元488年-4月-15日' },
        '紧急城防支援': { 状态: '进行中', 详情: '原版紧急防线任务', 时限: '复兴纪元488年-4月-13日' },
      },
      事件: {
        任务情报板: {
          区域键: '风车镇',
          区域: '风车镇',
          列表: [
            { id: 'q_herb', 类别: '支线任务', 等级: 'D', 标题: '缓丘采药', 时限: '长期', 摘要: '常驻采药委托' },
            { id: 'q_escort', 类别: '本地主线', 等级: 'C', 标题: '商队护送', 时限: '复兴纪元488年-4月-14日', 摘要: '后日启程护送' },
          ],
        },
      },
    }).questBoard;
    const herbItem = dlState.items.find((x) => x.id === 'q_herb');
    const escortItem = dlState.items.find((x) => x.id === 'q_escort');
    const formalDlItem = dlState.items.find((x) => x.title === '紧急城防支援');
    assert.equal(herbItem.deadline, '', '占位词时限应清洗为空字符串');
    assert.equal(herbItem.deadlineDaysLeft, null);
    assert.equal(escortItem.deadline, '复兴纪元488年-4月-15日', '已接取任务若在 /任务列表 刷新了时限应能同步读到最新值');
    assert.equal(escortItem.deadlineDaysLeft, 3);
    assert.equal(formalDlItem.deadline, '复兴纪元488年-4月-13日', '纯 /任务列表 同步任务带时限时前端也应正确解析');
    assert.equal(formalDlItem.deadlineDaysLeft, 1);

    // EJS 跨年无年份时限对称回退：年初遇去年底无年份时限须触发已过时限演进，不得误判剩 354 天
    const crossYearOverdueOut = renderEjs({
      世界: { 地点: '风车镇', 时间: '复兴纪元489年-1月-5日' },
      任务列表: { '跨年抢运': { 状态: '进行中', 进展: '[489年-1月-4日] 筹备人手。' } },
      事件: {
        任务情报板: {
          区域键: '风车镇',
          区域: '风车镇',
          更新日: '复兴纪元488年-12月-20日',
          列表: [
            {
              id: 'q_cy1',
              类别: '本地主线',
              等级: 'C',
              标题: '跨年抢运',
              时限: '12月-25日',
              真相: '【多方竞速】两家商行争夺节前运输窗口。',
              预期收益: ['优良核心 ×1', '材料 ×2', '银币 ×60'],
            },
          ],
        },
      },
    });
    assert.match(crossYearOverdueOut, /竞速已过时限/, 'EJS 年初解析去年底无年份时限须正确回退上年并触发竞速已过时限');

    // 9) 世界书任务时限分级与 EJS 预计算契约校验
    const wbSrc = fs.readFileSync(path.join(__dirname, '任务助手-世界书.ejs'), 'utf8');
    assert.match(wbSrc, /\{[^{}]*tag:\s*['"]多方竞速['"][^{}]*deadlinePolicy:\s*['"]required['"]/, '多方竞速骨架须标为 required 强绑定时限');
    assert.match(wbSrc, /\{[^{}]*tag:\s*['"]护送突围['"][^{}]*deadlinePolicy:\s*['"]required['"]/, '护送突围骨架须标为 required 强绑定时限');
    assert.match(wbSrc, /\{[^{}]*tag:\s*['"]协同守防['"][^{}]*deadlinePolicy:\s*['"]required['"]/, '协同守防骨架须标为 required 强绑定时限');
    assert.match(wbSrc, /\{[^{}]*tag:\s*['"]断后掩护['"][^{}]*deadlinePolicy:\s*['"]required['"]/, '断后掩护骨架须标为 required 强绑定时限');
    assert.match(wbSrc, /\{[^{}]*tag:\s*['"]旧案重查['"][^{}]*deadlinePolicy:\s*['"]none['"]/, '旧案重查骨架须标为 none 默认无时限');
    assert.match(wbSrc, /const _recDeadlineHint = \(c\) => \{[\s\S]*?'｜限时'/, 'EJS 推荐组合应为必限时骨架/择时取舍内联附带「｜限时」标记');
    assert.match(wbSrc, /条件字段（`时限`）:[\s\S]*?常规任务省略 `时限` 键[\s\S]*?0~2 条/, '世界书须将时限移出基础字段并限定同批 0~2 条');
    assert.match(wbSrc, /已接取后进展、状态、目标与时限只更新 `\/任务列表\/<任务名>` 既有字段/, '已接取后老档应统一只更新 /任务列表 既有字段');
    assert.match(wbSrc, /｜已接取:<%- it\.formalTaskName %>(?:<% if \(it\.storyStage\) \{ %>｜阶段:<%- it\.storyStage %><% \} %>)?<% if \(it\.deadline\) \{ %>｜时限:<%- it\.deadline %><% \} %>/, 'update 侧已接取紧凑行应按需回喂阶段与时限（无时限 +0 字符）');
    // 运行态校验：update 侧紧凑行按需回喂时限、占位词不回喂、/任务列表 新时限优先覆盖情报板旧时限
    const updRoleSrc = wbSrc.replace("const _wbRole = 'all';", "const _wbRole = 'update';").replace('// @role all', '// @role update');
    const updDeadlineOut = renderEjs({
      世界: { 地点: '风语港', 时间: '复兴纪元488年-4月-10日' },
      任务列表: {
        商路护送: { 状态: '进行中', 时限: '复兴纪元488年-4月-22日' },
        城郊巡查: { 状态: '进行中' },
      },
      事件: {
        任务情报板: {
          区域键: '风语港',
          区域: '风语港',
          更新日: '复兴纪元488年-4月-10日',
          列表: [
            { id: 'q1', 类别: '本地主线', 等级: 'C', 标题: '商路护送', 时限: '复兴纪元488年-4月-12日', 预期收益: ['1', '2', '3'] },
            { id: 'q2', 类别: '支线任务', 等级: 'D', 标题: '城郊巡查', 时限: '无期限', 预期收益: ['1', '2'] },
            { id: 'q3', 类别: '支线任务', 等级: 'D', 标题: '杂务一', 预期收益: ['1', '2'] },
            { id: 'q4', 类别: '支线任务', 等级: 'D', 标题: '杂务二', 预期收益: ['1', '2'] },
            { id: 'q5', 类别: '支线任务', 等级: 'D', 标题: '杂务三', 预期收益: ['1', '2'] },
          ],
        },
      },
    }, { source: updRoleSrc });
    assert.match(updDeadlineOut, /\[q1｜本地主线｜C级｜已接取:商路护送｜时限:复兴纪元488年-4月-22日\]/, '/任务列表 刷新时限应覆盖情报板旧时限并回喂至 update 紧凑行');
    assert.match(updDeadlineOut, /\[q2｜支线任务｜D级｜已接取:城郊巡查\]/, '占位词时限不得回喂至 update 紧凑行');
    assert.match(wbSrc, /支线任务（[^）]*默认不设时限/, '支线任务须默认不设时限');
    assert.doesNotMatch(wbSrc, /支线任务（[^）]*数小时~7 天/, '支线任务不得再强制要求数小时~7 天时限');

    // EJS 运行时强断言：init 生成期精准输出条件字段（时限）规则与 0~2 条上限，且不输出已下线的骨架推荐行
    const initDlOut = renderEjs({
      世界: { 地点: '测试城1', 时间: '复兴纪元488年-4月-2日' },
      事件: {},
    }, { source: updRoleSrc });
    assert.match(initDlOut, /条件字段（`时限`）:.*常规任务省略 `时限` 键；同批带 `时限` 的总数控制在 0~2 条/, 'init 生成期应输出条件字段时限规范与 0~2 条上限');
    assert.doesNotMatch(initDlOut, /骨架与词条:/, 'v3.20.0 薄引子架构建板不再输出旧骨架推荐行');

    const placeholderMaintainOut = renderEjs({
      世界: { 地点: '风车镇', 时间: '复兴纪元488年-4月-12日' },
      任务列表: { '缓丘采药': { 状态: '进行中', 进展: '[4月-12日] 刚出发。' } },
      事件: {
        任务情报板: {
          区域键: '风车镇',
          区域: '风车镇',
          更新日: '复兴纪元488年-4月-12日',
          列表: [
            { id: 'q_p1', 类别: '支线任务', 等级: 'D', 标题: '缓丘采药', 时限: '长期', 预期收益: ['银币 ×20', '药包 ×1'] },
          ],
        },
      },
    });
    assert.doesNotMatch(placeholderMaintainOut, /时限\s*长期/, 'EJS 须清洗占位词时限，不得回喂「时限 长期」');
  } finally {
    globalThis.document = prevDoc;
  }
});

test('外部快捷悬浮导航条、线索增量气泡（去红点疲劳）与一步直达行动笔记', async () => {
  // 1) buildNotesSnapshot & diffNotesSnapshots：新增 / 更新 / 混合 / 删除不误报
  const snap0 = buildNotesSnapshot([]);
  assert.deepEqual(snap0, Object.create(null));

  const itemA1 = {
    id: 'q_harbor',
    notesKey: 'q_harbor',
    displayTitle: '旧港失踪案',
    notes: [{ key: 'c1', tag: '码头脚印', status: '待核实', content: '深夜有拖行痕迹' }],
  };
  const snap1 = buildNotesSnapshot([itemA1]);
  const diffAdd1 = diffNotesSnapshots(snap0, snap1);
  assert.equal(diffAdd1.hasChange, true);
  assert.equal(diffAdd1.added, 1);
  assert.equal(diffAdd1.updated, 0);
  assert.equal(diffAdd1.text, '获得 1 条线索');
  assert.equal(diffAdd1.primaryQuestKey, 'q_harbor');
  assert.equal(diffAdd1.primaryNotesKey, 'q_harbor');

  const itemA2 = {
    id: 'q_harbor',
    notesKey: 'q_harbor',
    displayTitle: '旧港失踪案',
    notes: [
      { key: 'c1', tag: '码头脚印', status: '已核实', content: '确认是运盐推车所留' },
      { key: 'c2', tag: '盐仓钥匙', status: '待准备', content: '需向仓管借取备用钥匙' },
    ],
  };
  const itemB1 = {
    id: 'q_tower',
    notesKey: 'q_tower',
    displayTitle: '旧灯塔传闻',
    notes: [{ key: 'c1', tag: '潮汐表', status: '待核实', content: '退潮可进暗门' }],
  };
  const snap2 = buildNotesSnapshot([itemA2, itemB1]);
  const diffMix = diffNotesSnapshots(snap1, snap2);
  assert.equal(diffMix.added, 2);
  assert.equal(diffMix.updated, 1);
  assert.equal(diffMix.text, '获得 2 条线索 · 1 条已更新');
  assert.equal(diffMix.primaryQuestKey, 'q_harbor', '变化数最多的任务应成为直达主目标');

  const itemA3 = {
    id: 'q_harbor',
    notesKey: 'q_harbor',
    displayTitle: '旧港失踪案',
    notes: [{ key: 'c1', tag: '码头脚印', status: '已核实', content: '确认是运盐推车所留' }],
  };
  const diffDeleteOnly = diffNotesSnapshots(snap2, buildNotesSnapshot([itemA3, itemB1]));
  assert.equal(diffDeleteOnly.hasChange, false, '删除线索不得触发新增或更新气泡');
  assert.equal(diffDeleteOnly.text, '');

  const itemA4 = {
    id: 'q_harbor',
    notesKey: 'q_harbor',
    displayTitle: '旧港失踪案',
    notes: [{ key: 'c1', tag: '码头脚印', status: '已推翻', content: '其实是伪造痕迹' }],
  };
  const diffUpdateOnly = diffNotesSnapshots(buildNotesSnapshot([itemA3]), buildNotesSnapshot([itemA4]));
  assert.equal(diffUpdateOnly.added, 0);
  assert.equal(diffUpdateOnly.updated, 1);
  assert.equal(diffUpdateOnly.text, '1 条线索已更新');

  // L4：等长正文替换也须精准识别为线索更新
  const itemEqualLen1 = {
    id: 'q_eq',
    notesKey: 'q_eq',
    displayTitle: '货栈暗记',
    notes: [{ key: 'c1', tag: '接头点', status: '待核实', content: '西门仓库' }],
  };
  const itemEqualLen2 = {
    id: 'q_eq',
    notesKey: 'q_eq',
    displayTitle: '货栈暗记',
    notes: [{ key: 'c1', tag: '接头点', status: '待核实', content: '东门码头' }],
  };
  const diffEqualLen = diffNotesSnapshots(buildNotesSnapshot([itemEqualLen1]), buildNotesSnapshot([itemEqualLen2]));
  assert.equal(diffEqualLen.updated, 1, '等长内容改写不应被 length 指纹漏报');
  assert.equal(diffEqualLen.text, '1 条线索已更新');

  // 2) mountFab：书本态 ↔ 抽拉线索条、远端下拉菜单切换任务、真实 Pointer 拖拽/防误吞气泡、动态可用宽度与无障碍 inert
  const mem = new Map();
  const doc = createMiniDom();
  doc.hidden = false;
  const winListeners = new Map();
  const timers = new Map();
  let nextTimerId = 1;
  const win = {
    innerWidth: 1280,
    innerHeight: 800,
    localStorage: {
      getItem: (k) => (mem.has(k) ? mem.get(k) : null),
      setItem: (k, v) => mem.set(k, String(v)),
    },
    setTimeout(fn, ms) {
      const id = nextTimerId++;
      timers.set(id, { fn, ms });
      return id;
    },
    clearTimeout(id) {
      timers.delete(id);
    },
    addEventListener(t, fn) {
      if (!winListeners.has(t)) winListeners.set(t, []);
      winListeners.get(t).push(fn);
    },
    removeEventListener(t, fn) {
      if (!winListeners.has(t)) return;
      winListeners.set(t, winListeners.get(t).filter((x) => x !== fn));
    },
    dispatchEvent(ev) {
      const list = (winListeners.get(ev.type) || []).slice();
      for (const fn of list) fn(ev);
    },
  };

  const findByClass = (node, cls) => {
    if (!node) return null;
    if (node.classList?.contains(cls)) return node;
    for (const c of node.children || []) {
      const hit = findByClass(c, cls);
      if (hit) return hit;
    }
    return null;
  };

  let openedBook = 0;
  const openedNotes = [];
  const fab = mountFab(doc, win, {
    onOpen: () => { openedBook += 1; },
    onOpenNotes: (target) => { openedNotes.push(target); },
  });
  const rootEl = doc.getElementById('quest-helper-fab');
  const bookBtn = findByClass(rootEl, 'qh-fab-book-trigger');
  const drawerWrap = findByClass(rootEl, 'qh-fab-drawer');
  const toggleBtn = findByClass(rootEl, 'qh-fab-toggle');
  const trayWrap = findByClass(rootEl, 'qh-fab-tray');
  const menuBtn = findByClass(rootEl, 'qh-fab-menu-btn');
  const menuEl = findByClass(rootEl, 'qh-fab-menu');
  const clueBtn = findByClass(rootEl, 'qh-fab-clue-btn');
  const clueTitle = findByClass(rootEl, 'qh-fab-clue-title');
  const clueSub = findByClass(rootEl, 'qh-fab-clue-sub');
  const bubbleBtn = findByClass(rootEl, 'qh-fab-bubble');
  const bubbleText = findByClass(rootEl, 'qh-fab-bubble-text');

  // 配置层：fab_min 极简模式与外部线索动态提醒开关归一化与持久化
  const prefMem = new Map();
  const prefRead = (k) => (prefMem.has(k) ? prefMem.get(k) : null);
  const prefWrite = (k, v) => prefMem.set(k, String(v));
  assert.equal(normalizeEntryMode('FAB_MIN'), ENTRY_MODES.FAB_MIN);
  assert.equal(writeEntryMode(prefWrite, 'fab_min'), ENTRY_MODES.FAB_MIN);
  assert.equal(readEntryMode(prefRead), ENTRY_MODES.FAB_MIN);
  assert.equal(CLUE_NOTIFY_KEY, 'quest_helper_clue_notify_v1');
  assert.equal(normalizeClueNotify(''), true);
  assert.equal(normalizeClueNotify('off'), false);
  assert.equal(readClueNotifyEnabled(prefRead), true);
  assert.equal(writeClueNotifyEnabled(prefWrite, false), false);
  assert.equal(readClueNotifyEnabled(prefRead), false);

  // 无线索时保持微缩书本态，抽屉隐藏不占位且内部不可 Tab 聚焦
  assert.equal(rootEl.classList.contains('is-bar-mode'), false);
  assert.equal(drawerWrap.hidden, true);
  assert.equal(trayWrap.inert, true);
  assert.equal(clueBtn.tabIndex, -1);
  assert.match(toggleBtn.innerHTML || '', /qh-fab-tri/, '展开/收回按钮应使用标准三角 SVG 而非关闭叉号');
  assert.doesNotMatch(toggleBtn.textContent || '', /×|✕/, '收回按钮不得显示关闭叉号');

  // 写入 1 个任务时仅展示该任务双行状态摘要且隐藏远端下拉钮（纯素纸只报备忘条数，无待办催促词）
  fab.setClueQuests([
    {
      questKey: 'q_harbor',
      notesKey: 'n_harbor',
      title: '旧港失踪案',
      noteCount: 3,
      noteCounts: { total: 3, memo: 3, verified: 0, prepared: 0, refuted: 0 },
      accepted: true,
    },
  ]);
  assert.equal(rootEl.classList.contains('is-bar-mode'), true);
  assert.equal(menuBtn.hidden, true, '仅 1 个有线索任务时不应显示下拉钮');
  assert.equal(clueSub.textContent, '共 3 条备忘');

  // 写入 3 个有线索任务 -> 保留微缩书本本体，远端显露下拉钮 ▾
  fab.setClueQuests([
    {
      questKey: 'q_harbor',
      notesKey: 'n_harbor',
      title: '旧港失踪案',
      noteCount: 3,
      noteCounts: { total: 3, memo: 3, verified: 0, prepared: 0, refuted: 0 },
      accepted: true,
    },
    {
      questKey: 'q_tower',
      notesKey: 'n_tower',
      title: '旧灯塔传闻',
      noteCount: 2,
      noteCounts: { total: 2, memo: 0, verified: 1, prepared: 1, refuted: 0 },
      accepted: false,
    },
    {
      questKey: 'q_boar',
      notesKey: 'n_boar',
      title: '北坡铁角猪群抢收超长测试任务标题',
      noteCount: 2,
      noteCounts: { total: 2, memo: 1, verified: 1, prepared: 0, refuted: 0 },
      accepted: true,
    },
  ]);
  assert.equal(rootEl.classList.contains('is-bar-mode'), true);
  assert.ok(!bookBtn.hidden, '展开线索条时小书本本体应始终保留显示');
  assert.equal(drawerWrap.hidden, false);
  assert.equal(trayWrap.inert, false);
  assert.equal(clueBtn.tabIndex, 0);
  assert.equal(menuBtn.hidden, false, '多任务时应显示远端下拉菜单按钮');
  assert.equal(toggleBtn.getAttribute('aria-expanded'), 'true');
  assert.equal(clueTitle.textContent, '旧港失踪案');
  assert.equal(clueSub.textContent, '共 3 条备忘');

  // 点击远端下拉钮展开迷你清单，选择第 2 项（全落章成果态），第二行应切换为青绿「✓ 已核实 1 · 已准备 1」
  menuBtn.dispatchEvent({ type: 'click', stopPropagation() {} });
  assert.equal(menuEl.hidden, false);
  assert.equal(menuEl.children.length, 3);
  assert.equal(rootEl.classList.contains('is-menu-open'), true);
  menuEl.children[1].dispatchEvent({ type: 'click', stopPropagation() {} });
  assert.equal(menuEl.hidden, true, '选完任务后应自动关闭下拉菜单');
  assert.equal(clueTitle.textContent, '旧灯塔传闻');
  assert.equal(clueSub.textContent, '✓ 已核实 1 · 已准备 1');
  assert.equal(clueSub.classList.contains('is-ready'), true);
  clueBtn.dispatchEvent({ type: 'click', stopPropagation() {} });
  assert.deepEqual(openedNotes, [{ questKey: 'q_tower', notesKey: 'n_tower' }]);

  // 外部传入 preferredQuestKey（模拟关闭手记后同步玩家刚点击的有线索任务）
  fab.setClueQuests(
    [
      { questKey: 'q_harbor', notesKey: 'n_harbor', title: '旧港失踪案', noteCount: 3, noteCounts: { total: 3, memo: 3 }, accepted: true },
      { questKey: 'q_tower', notesKey: 'n_tower', title: '旧灯塔传闻', noteCount: 2, noteCounts: { total: 2, memo: 0, verified: 1, prepared: 1 }, accepted: false },
      { questKey: 'q_boar', notesKey: 'n_boar', title: '北坡铁角猪群抢收超长测试任务标题', noteCount: 2, noteCounts: { total: 2, memo: 1, verified: 1 }, accepted: true },
    ],
    { preferredQuestKey: 'q_boar', preferredNotesKey: 'n_boar' },
  );
  assert.equal(clueTitle.textContent, '北坡铁角猪群抢收超长测试任务标题');
  assert.equal(clueSub.textContent, '已核实 1 · 共 2 条');

  // 展开态下收到线索提示：直接在第二行原位暖金闪字，不叠外部对话气泡，超时后自动恢复状态摘要
  fab.showClueBubble({ text: '获得 1 条线索', questKey: 'q_boar', notesKey: 'n_boar', durationMs: 3000 });
  assert.equal(bubbleBtn.hidden, true, '展开抽屉态不应再叠加外部对话气泡');
  assert.equal(clueSub.textContent, '✦ 获得 1 条线索');
  assert.equal(clueSub.classList.contains('is-flash'), true);
  for (const [id, t] of Array.from(timers.entries())) {
    if (t.ms === 3000) {
      timers.delete(id);
      t.fn();
    }
  }
  assert.equal(clueSub.textContent, '已核实 1 · 共 2 条', '闪字结束后应自动恢复第二行状态摘要');
  assert.equal(clueSub.classList.contains('is-flash'), false);

  // M4 + 手机端触屏拖拽专项回归：
  // 1) 触屏(pointerType:'touch') 拖过阈值不转移 setPointerCapture，且子按钮冒泡的 lostpointercapture 绝不打断拖拽，位置正常更新并落盘
  let captureCount = 0;
  rootEl.setPointerCapture = () => { captureCount += 1; };
  rootEl.releasePointerCapture = () => {};
  const beforeTouchTransform = rootEl.style.transform;
  rootEl.dispatchEvent({ type: 'pointerdown', button: 0, pointerId: 10, pointerType: 'touch', isPrimary: true, clientX: 1200, clientY: 360, target: bookBtn });
  win.dispatchEvent({ type: 'pointermove', pointerId: 10, pointerType: 'touch', clientX: 1080, clientY: 320 });
  assert.equal(captureCount, 0, '触屏拖拽不应强行向父容器转移 setPointerCapture');
  rootEl.dispatchEvent({ type: 'lostpointercapture', pointerId: 10, target: bookBtn });
  assert.equal(rootEl.classList.contains('is-dragging'), true, '子节点冒泡的 lostpointercapture 不得中止拖拽');
  win.dispatchEvent({ type: 'pointermove', pointerId: 10, pointerType: 'touch', clientX: 980, clientY: 280 });
  win.dispatchEvent({ type: 'pointerup', pointerId: 10, pointerType: 'touch', clientX: 980, clientY: 280 });
  assert.equal(rootEl.classList.contains('is-dragging'), false);
  assert.notEqual(rootEl.style.transform, beforeTouchTransform, '触屏拖拽松手后坐标应真实变化');
  assert.ok(mem.get('quest_helper_fab_pos_v1'), '触屏拖拽完成后应持久化位置');

  // 2) 桌面鼠标拖拽：未达阈值不捕获、次指被忽略、超阈值捕获指针；首次书本 click 被抑制，随后正常点击可打开手记
  rootEl.dispatchEvent({ type: 'pointerdown', button: 0, pointerId: 1, pointerType: 'mouse', isPrimary: true, clientX: 980, clientY: 280, target: bookBtn });
  win.dispatchEvent({ type: 'pointermove', pointerId: 1, pointerType: 'mouse', clientX: 982, clientY: 281 });
  assert.equal(captureCount, 0, '未达拖拽阈值不得提前 setPointerCapture');
  rootEl.dispatchEvent({ type: 'pointerdown', button: 0, pointerId: 2, pointerType: 'touch', isPrimary: false, clientX: 100, clientY: 100, target: toggleBtn });
  win.dispatchEvent({ type: 'pointermove', pointerId: 1, pointerType: 'mouse', clientX: 780, clientY: 260 });
  assert.equal(captureCount, 1, '桌面端超过拖拽阈值后应捕获指针');
  win.dispatchEvent({ type: 'pointerup', pointerId: 1, pointerType: 'mouse', clientX: 780, clientY: 260 });
  assert.ok(rootEl.style['--qh-tray-max-w'], '应按当前坐标动态写入 --qh-tray-max-w 防越界');
  assert.ok(rootEl.style['--qh-bubble-max-w'], '应按当前坐标动态写入 --qh-bubble-max-w 防裁切');
  bookBtn.dispatchEvent({ type: 'click', stopPropagation() {} });
  assert.equal(openedBook, 0, '拖拽松手后的首次关联 click 应被抑制防止误开手记');
  bookBtn.dispatchEvent({ type: 'click', stopPropagation() {} });
  assert.equal(openedBook, 1, '抑制窗口消费后正常点击书本应立即打开完整手记');

  // 3) 丢 pointerup 卡态自愈：失焦 blur 与新主指针到来均能恢复可拖拽
  rootEl.dispatchEvent({ type: 'pointerdown', button: 0, pointerId: 30, pointerType: 'touch', isPrimary: true, clientX: 780, clientY: 260, target: bookBtn });
  win.dispatchEvent({ type: 'pointermove', pointerId: 30, pointerType: 'touch', clientX: 720, clientY: 250 });
  assert.equal(rootEl.classList.contains('is-dragging'), true);
  win.dispatchEvent({ type: 'blur' });
  assert.equal(rootEl.classList.contains('is-dragging'), false, '窗口失焦时应自动复位拖拽态');
  rootEl.dispatchEvent({ type: 'pointerdown', button: 0, pointerId: 31, pointerType: 'touch', isPrimary: true, clientX: 720, clientY: 250, target: bookBtn });
  rootEl.dispatchEvent({ type: 'pointerdown', button: 0, pointerId: 32, pointerType: 'touch', isPrimary: true, clientX: 720, clientY: 250, target: bookBtn });
  win.dispatchEvent({ type: 'pointermove', pointerId: 32, pointerType: 'touch', clientX: 600, clientY: 240 });
  assert.equal(rootEl.classList.contains('is-dragging'), true, '丢失 pointerup 后新主指针应自愈接管拖拽');
  win.dispatchEvent({ type: 'pointerup', pointerId: 32, pointerType: 'touch', clientX: 600, clientY: 240 });
  assert.equal(rootEl.classList.contains('is-dragging'), false);
  bookBtn.dispatchEvent({ type: 'click', stopPropagation() {} });
  assert.equal(openedBook, 1);

  // 原地再点同一个三角钮缩回书页并记住偏好，书本与三角耳标仍在原位，且抽屉恢复 inert
  toggleBtn.dispatchEvent({ type: 'click', stopPropagation() {} });
  assert.equal(rootEl.classList.contains('is-bar-mode'), false);
  assert.equal(drawerWrap.hidden, false);
  assert.equal(trayWrap.inert, true);
  assert.equal(clueBtn.tabIndex, -1);
  assert.equal(toggleBtn.getAttribute('aria-expanded'), 'false');
  assert.equal(mem.get('quest_helper_fab_collapsed_v1'), '1');

  // 收起书本态下收到线索提示 -> 弹出带小尖角的漫画对话气泡，点气泡直达线索并立刻收起
  fab.showClueBubble({ text: '获得 1 条线索', questKey: 'q_harbor', notesKey: 'n_harbor', durationMs: 3000 });
  assert.equal(bubbleBtn.hidden, false);
  assert.equal(bubbleBtn.classList.contains('is-visible'), true);
  assert.equal(bubbleText.textContent, '获得 1 条线索');
  bubbleBtn.dispatchEvent({ type: 'click', stopPropagation() {} });
  assert.deepEqual(openedNotes[1], { questKey: 'q_harbor', notesKey: 'n_harbor' }, '点击对话气泡应直达目标任务行动笔记');
  assert.equal(bubbleBtn.hidden, true);

  // 收起态测试气泡超时自动淡出
  fab.showClueBubble({ text: '1 条线索已更新', questKey: 'q_tower', notesKey: 'n_tower', durationMs: 3000 });
  assert.equal(bubbleBtn.classList.contains('is-visible'), true);
  for (const [id, t] of Array.from(timers.entries())) {
    if (t.ms === 3000) {
      timers.delete(id);
      t.fn();
    }
  }
  assert.equal(bubbleBtn.classList.contains('is-visible'), false, '超时后应进入淡出态');
  for (const [id, t] of Array.from(timers.entries())) {
    if (t.ms === 240) {
      timers.delete(id);
      t.fn();
    }
  }
  assert.equal(bubbleBtn.hidden, true, '淡出结束后应彻底隐藏气泡');

  // 切换为极简书本开关(setQuickBarEnabled(false)) -> 隐藏整个抽屉含三角耳标，但若线索提示仍开启，仍可弹对话气泡
  toggleBtn.dispatchEvent({ type: 'click', stopPropagation() {} });
  assert.equal(rootEl.classList.contains('is-bar-mode'), true);
  fab.setQuickBarEnabled(false);
  assert.equal(drawerWrap.hidden, true, '关闭快捷栏开关后应彻底隐藏抽屉与三角耳标');
  assert.equal(rootEl.classList.contains('is-bar-mode'), false);
  fab.showClueBubble({ text: '获得 2 条线索', questKey: 'q_harbor', durationMs: 3000 });
  assert.equal(bubbleBtn.hidden, false, '极简书本模式下开启线索提示仍应弹出漫画对话气泡');

  // 关闭线索动态提示开关(setClueNotifyEnabled(false)) -> 立即清空当前气泡且后续静默不弹
  fab.setClueNotifyEnabled(false);
  assert.equal(bubbleBtn.hidden, true, '关闭线索提示开关应立即隐藏当前气泡');
  fab.showClueBubble({ text: '获得 3 条线索', questKey: 'q_harbor', durationMs: 3000 });
  assert.equal(bubbleBtn.hidden, true, '关闭线索提示开关后不应再弹气泡');
  fab.setClueNotifyEnabled(true);
  fab.setQuickBarEnabled(true);
  assert.equal(drawerWrap.hidden, false);

  // 面板打开（setHidden(true)）时立即收起气泡与下拉菜单；清空线索后抽屉彻底隐藏回退纯书本
  menuBtn.dispatchEvent({ type: 'click', stopPropagation() {} });
  fab.setHidden(true);
  assert.equal(bubbleBtn.hidden, true);
  assert.equal(menuEl.hidden, true);
  fab.setHidden(false);
  fab.setClueQuests([]);
  assert.equal(rootEl.classList.contains('is-bar-mode'), false);
  assert.equal(drawerWrap.hidden, true);
  fab.destroy();

  // 3) 源码契约：runtime 不在 onGenerationDone 抢跑吞快照 + 双开关接线；panel 设置页提供入口三选一与线索提示开关
  const runtimeSrc = readRuntimeSources();
  const panelSrc = readPanelSources();
  assert.match(runtimeSrc, /(?:rt\.)?entryMode === ENTRY_MODES\.WAND && qb[\s\S]*?countAllUnreadNotes/, '魔法棒模式应保留行动笔记未读提示，悬浮条模式保持零线索红点');
  assert.match(runtimeSrc, /isUninitializedEmptyStat\s*=[\s\S]*?(?:rt\.)?lastClueQuests\s*=\s*\[\];/, '切到空变量新聊天时应清空旧抽屉防跨档串显');
  assert.match(runtimeSrc, /if\s*\(allowBubble && diff\.hasChange\)/, '仅正向新回复路径才允许弹出新线索气泡');
  assert.match(runtimeSrc, /if\s*\(!(?:rt\.)?panelOpened && (?:rt\.)?clueNotifyEnabled\)/, 'runtime 应遵循外部线索动态提示开关');
  assert.match(runtimeSrc, /resetOnPassive[\s\S]*?pendingAllowBubble\s*=\s*false;[\s\S]*?onPassiveRefresh[\s\S]*?resetOnPassive\(\)[\s\S]*?onSwipeRefresh[\s\S]*?resetOnPassive\(\)/, '删改楼与划卡应清除残留的 pendingAllowBubble 防误弹');
  assert.match(runtimeSrc, /(?:rt\.)?lastNotesSnapshot\s*=\s*null;[\s\S]*?(?:rt\.)?entryControl\?\.clearClueBubble\?\.\(\);[\s\S]*?(?:rt\.)?entryControl\?\.setClueQuests\?\.\(\[\]\);/, '切聊天时应清空基线、气泡与旧抽屉');
  assert.match(runtimeSrc, /preferredQuest:\s*closeOpts\?\.lastClueQuest/, '合上手记时应将最后点击的有线索任务同步至外部快捷栏');
  const genDoneBlock = runtimeSrc.match(/const onGenerationDone = \(\) => \{([\s\S]*?)\r?\n  \};/);
  assert.ok(genDoneBlock, '应存在 onGenerationDone 处理函数');
  assert.doesNotMatch(genDoneBlock[1], /syncEntryUnread/, 'onGenerationDone 不得在 80ms 抢跑调用 syncEntryUnread 提前吞掉新线索气泡差分');
  assert.match(panelSrc, /ui\.pendingOpenTarget\s*=\s*\{/, 'panel.open 应接收外部直达目标任务参数');
  assert.match(panelSrc, /rememberViewedClueQuest\(targetItem\)/, '点击有线索任务时应记录最后查看的线索任务');
  assert.match(panelSrc, /lastClueQuest\s*\?\s*\{\s*\.\.\.closeOpts,\s*lastClueQuest\s*\}/, 'panel.close 应将最后查看的有线索任务回传给 runtime');
  assert.match(panelSrc, /ENTRY_MODES\.FAB_MIN/, '设置页应提供极简悬浮手记入口开关');
  assert.match(panelSrc, /switchClueNotify\(true\)[\s\S]*?switchClueNotify\(false\)/, '设置页应提供外部线索动态提示开关');
  assert.match(panelSrc, /qh-qbadge qh-qbadge--notes is-clickable/, '列表卡片笔记徽章应支持点击一步直达行动笔记');
  assert.match(panelSrc, /'← 列表'[\s\S]*?backDetailBtn/, '手机端行动笔记页顶栏应提供单步返回列表与切换委托详情');
  assert.match(panelSrc, /ui\.confirmIgnoreQuest\s*=\s*confirmToken/, '卡片快捷忽略须先进入二次确认态');
  assert.match(panelSrc, /ui\.confirmIgnoreQuest\s*=\s*`detail:\$\{qKey\}`/, '详情页底栏忽略须先进入二次确认态');
  assert.match(panelSrc, /hadCardConfirm[\s\S]*?render\(\{\s*resetScroll:\s*false\s*\}\)/, 'PC 切任务前若左卡处于确认态应重绘清理残留 DOM');
  assert.equal((panelSrc.match(/ignoreQuest\(/g) || []).length, 1, '全部忽略路径应统一收口至二次确认后的 executeIgnoreQuest');
});

test('事件链隐藏与普通委托放弃真实 DOM 交互：PC双页选态落位、二次确认不串位、事件链绝不渲染放弃按钮、折叠拉回与外部悬浮导航同步过滤', async () => {
  const builtDistCode = fs.readFileSync(path.join(__dirname, 'dist', 'quest-assistant.js'), 'utf8');
  const storage = new Map();
  let latestStat = {
    主角: { 等级: 5 },
    命运点数: 200,
    世界: { 地点: '风语港-码头区', 时间: '复兴纪元488年-4月-14日 上午' },
    任务列表: {
      '【主线】港口查账': { 状态: '进行中', 进展: '已核查货栈。' },
      巡逻护送: { 状态: '进行中', 详情: '日常巡逻', 奖励: '120Z' },
    },
    事件: {
      任务情报板: {
        区域键: '风语港',
        区域: '风语港',
        更新日: '复兴纪元488年-4月-14日',
        列表: [
          { id: 'q1', 类别: '本地主线', 等级: 'C', 标题: '港口查账', 方式: '调查', 摘要: '核对旧账。', 预期收益: ['账簿 ×1', '200Z', '印信 ×1'] },
        ],
        笔记: {
          lunar_choice: {
            c1: { 来源: '线人', 标签: '月影密信', 状态: '备忘', 内容: '裂月祭坛线索。' },
          },
          q1: {
            c1: { 来源: '账房', 标签: '缺页', 状态: '备忘', 内容: '运费账少了两页。' },
          },
        },
        曾接取: ['港口查账'],
      },
    },
  };
  const liveEventHooks = {
    lunar_choice: {
      active: true,
      title: '裂月的选择',
      stage: '千里传闻',
      summary: '独立事件链测试。',
      rewards: ['星纹信物 ×1'],
      notes: { enabled: true },
    },
  };

  const createIframePanelDom = () => {
    const matchSel = (node, sel) => {
      if (!node || typeof node !== 'object' || node.nodeType === 3 || !node._classes) return false;
      const s = sel.trim();
      if (s.startsWith('#')) return node.id === s.slice(1);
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
          }
        },
        getAttribute(k) {
          if (k === 'id') return this.id || null;
          return this._attrs.has(k) ? this._attrs.get(k) : null;
        },
        removeAttribute(k) {
          if (k === 'id') this.id = '';
          else this._attrs.delete(k);
          if (k === 'hidden') this.hidden = false;
        },
        append(...items) {
          for (const it of items) {
            if (it == null || it === false) continue;
            if (typeof it === 'string' || typeof it === 'number') {
              this.children.push({ nodeType: 3, textContent: String(it), parentElement: this });
            } else {
              it.parentElement = this;
              it.ownerDocument = doc;
              this.children.push(it);
            }
          }
        },
        appendChild(child) { this.append(child); return child; },
        remove() {
          if (this.parentElement) {
            this.parentElement.children = this.parentElement.children.filter((x) => x !== this);
            this.parentElement = null;
          }
        },
        addEventListener(type, fn) {
          if (!this._listeners.has(type)) this._listeners.set(type, new Set());
          this._listeners.get(type).add(fn);
        },
        removeEventListener(type, fn) { this._listeners.get(type)?.delete(fn); },
        click() { this.dispatchEvent({ type: 'click' }); },
        querySelector(sel) { return collectAll(this, sel)[0] || null; },
        querySelectorAll(sel) { return collectAll(this, sel); },
        getBoundingClientRect() { return { left: 0, top: 0, width: 1200, height: 800 }; },
      };
      Object.defineProperty(node, 'textContent', {
        get() {
          if (this.children.length) return this.children.map((c) => c.textContent || '').join('');
          return this._text || '';
        },
        set(v) {
          this.children = [];
          this._text = String(v ?? '');
        },
      });
      node.classList = {
        add: (...cs) => cs.forEach((c) => c && node._classes.add(c)),
        remove: (...cs) => cs.forEach((c) => node._classes.delete(c)),
        toggle: (c, force) => {
          const on = force === undefined ? !node._classes.has(c) : Boolean(force);
          if (on) node._classes.add(c); else node._classes.delete(c);
          return on;
        },
        contains: (c) => node._classes.has(c),
      };
      return node;
    };
    const doc = {
      readyState: 'complete',
      activeElement: null,
      _listeners: new Map(),
      head: null,
      body: null,
      documentElement: null,
      createElement: (t) => mk(t),
      createElementNS: (_ns, t) => mk(t),
      createTextNode: (t) => ({ nodeType: 3, textContent: String(t ?? ''), parentElement: null }),
      getElementById(id) { return collectAll(doc.documentElement, `#${id}`)[0] || null; },
      querySelector(sel) { return collectAll(doc.documentElement, sel)[0] || null; },
      querySelectorAll(sel) { return collectAll(doc.documentElement, sel); },
      addEventListener(type, fn) {
        if (!this._listeners.has(type)) this._listeners.set(type, new Set());
        this._listeners.get(type).add(fn);
      },
      removeEventListener(type, fn) { this._listeners.get(type)?.delete(fn); },
    };
    doc.documentElement = mk('html');
    doc.head = mk('head');
    doc.body = mk('body');
    doc.documentElement.append(doc.head, doc.body);
    return doc;
  };

  const createdNodes = new Map();
  const clock = createFakeClock();
  const hostDocListeners = new Map();
  const stEventListeners = new Map();
  const matchHostSel = (node, sel) => {
    if (!node || typeof node !== 'object' || node.nodeType === 3 || !node._classes) return false;
    const s = sel.trim();
    if (s.startsWith('#')) return node.id === s.slice(1);
    if (s.startsWith('.')) return node._classes.has(s.slice(1));
    return node.tagName === s.toUpperCase();
  };
  const collectHostAll = (rootNode, sel, out = []) => {
    for (const c of rootNode.children || []) {
      if (matchHostSel(c, sel)) out.push(c);
      collectHostAll(c, sel, out);
    }
    return out;
  };
  const makeHostEl = (tag) => {
    const el = {
      tagName: String(tag).toUpperCase(),
      id: '',
      isConnected: true,
      _classes: new Set(),
      _text: '',
      _rawHtml: '',
      hidden: false,
      style: {
        setProperty(k, v) { this[k] = v; },
        removeProperty(k) { delete this[k]; },
      },
      children: [],
      _attrs: new Map(),
      _listeners: new Map(),
      contentWindow: null,
      get className() { return Array.from(this._classes).join(' '); },
      set className(v) { this._classes = new Set(String(v || '').split(/\s+/).filter(Boolean)); },
      get innerHTML() { return this._rawHtml; },
      set innerHTML(v) {
        if (!v) this.children = [];
        this._rawHtml = String(v || '');
      },
      get textContent() {
        if (this.children.length) return this.children.map((c) => c.textContent || '').join('');
        return this._text || '';
      },
      set textContent(v) {
        this.children = [];
        this._text = String(v ?? '');
      },
      setAttribute(k, v) {
        const val = String(v);
        if (k === 'id') this.id = val;
        else {
          this._attrs.set(k, val);
          if (k === 'hidden') this.hidden = true;
        }
      },
      getAttribute(k) { return k === 'id' ? (this.id || null) : (this._attrs.get(k) || null); },
      removeAttribute(k) {
        if (k === 'id') this.id = '';
        else this._attrs.delete(k);
        if (k === 'hidden') this.hidden = false;
      },
      addEventListener(type, fn) {
        if (!this._listeners.has(type)) this._listeners.set(type, new Set());
        this._listeners.get(type).add(fn);
      },
      removeEventListener(type, fn) { this._listeners.get(type)?.delete(fn); },
      append(...xs) {
        for (const x of xs) {
          if (x == null || x === false) continue;
          if (typeof x === 'string' || typeof x === 'number') {
            this.children.push({ nodeType: 3, textContent: String(x), parentElement: this });
          } else if (typeof x === 'object') {
            x.parentElement = this;
            this.children.push(x);
            if (x.id) createdNodes.set(x.id, x);
          }
        }
      },
      appendChild(x) { this.append(x); return x; },
      remove() { if (this.id) createdNodes.delete(this.id); },
      querySelector(sel) { return collectHostAll(this, sel)[0] || null; },
      querySelectorAll(sel) { return collectHostAll(this, sel); },
      getBoundingClientRect() { return { left: 0, top: 0, width: 1200, height: 800 }; },
      classList: null,
    };
    el.classList = {
      add: (...cs) => cs.forEach((c) => c && el._classes.add(c)),
      remove: (...cs) => cs.forEach((c) => el._classes.delete(c)),
      toggle: (c, force) => {
        const on = force === undefined ? !el._classes.has(c) : Boolean(force);
        if (on) el._classes.add(c); else el._classes.delete(c);
        return on;
      },
      contains: (c) => el._classes.has(c),
    };
    return el;
  };
  const hostDoc = {
    readyState: 'complete',
    documentElement: Object.assign(makeHostEl('html'), { clientWidth: 1200, clientHeight: 800 }),
    head: makeHostEl('head'),
    body: makeHostEl('body'),
    createElement(tag) {
      const node = makeHostEl(tag);
      if (String(tag).toLowerCase() === 'iframe') {
        Object.defineProperty(node, 'srcdoc', {
          set(html) {
            this._srcdoc = String(html || '');
            const iDoc = createIframePanelDom();
            const iWin = {
              document: iDoc,
              parent: hostWin,
              top: hostWin,
              innerWidth: 1200,
              innerHeight: 800,
              localStorage: hostWin.localStorage,
              addEventListener: () => {},
              removeEventListener: () => {},
              matchMedia: (q) => ({
                matches: String(q).includes('max-width: 768px') ? iWin.innerWidth <= 768 : false,
                addEventListener() {},
                removeEventListener() {},
              }),
              requestAnimationFrame: (cb) => clock.setTimeout(cb, 0),
              cancelAnimationFrame: (id) => clock.clearTimeout(id),
              setTimeout: clock.setTimeout,
              clearTimeout: clock.clearTimeout,
              Promise,
              URL,
              Blob,
            };
            iWin.window = iWin;
            iWin.self = iWin;
            node.contentWindow = iWin;
            const scriptMatch = this._srcdoc.match(/<script>([\s\S]*)<\/script>/i);
            if (scriptMatch) {
              const iCtx = vm.createContext(iWin);
              vm.runInContext(scriptMatch[1], iCtx);
            }
            clock.setTimeout(() => {
              for (const fn of node._listeners.get('load') || []) fn({ target: node });
            }, 0);
          },
          get() { return this._srcdoc || ''; },
        });
      }
      return node;
    },
    getElementById(id) { return createdNodes.get(id) || null; },
    querySelector() { return null; },
    addEventListener(t, fn) {
      if (!hostDocListeners.has(t)) hostDocListeners.set(t, new Set());
      hostDocListeners.get(t).add(fn);
    },
    removeEventListener(t, fn) { hostDocListeners.get(t)?.delete(fn); },
  };
  const origBodyAppend = hostDoc.body.append.bind(hostDoc.body);
  hostDoc.body.append = (...xs) => {
    for (const x of xs) if (x && x.id) createdNodes.set(x.id, x);
    return origBodyAppend(...xs);
  };
  hostDoc.body.appendChild = (x) => { hostDoc.body.append(x); return x; };

  const chatMessages = [
    { is_user: false, swipe_id: 0, variables: [{ stat_data: latestStat }] },
  ];
  let replaceMvuDataCalls = 0;
  const hostWin = {
    document: hostDoc,
    innerWidth: 1200,
    innerHeight: 800,
    localStorage: {
      getItem: (k) => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => storage.set(k, String(v)),
      removeItem: (k) => storage.delete(k),
    },
    SillyTavern: {
      getContext: () => ({
        chatId: 'dom-chat-1',
        chat: chatMessages,
        eventSource: {
          on(ev, fn) {
            if (!stEventListeners.has(ev)) stEventListeners.set(ev, new Set());
            stEventListeners.get(ev).add(fn);
          },
          removeListener(ev, fn) { stEventListeners.get(ev)?.delete(fn); },
        },
        eventTypes: { MESSAGE_RECEIVED: 'message_received' },
      }),
    },
    Mvu: {
      getMvuData: () => ({ stat_data: JSON.parse(JSON.stringify(latestStat)) }),
      replaceMvuData: async (data) => {
        replaceMvuDataCalls += 1;
        if (data && data.stat_data) {
          latestStat = JSON.parse(JSON.stringify(data.stat_data));
          chatMessages[0].variables[0].stat_data = latestStat;
        }
      },
    },
    TavernHelper: {
      getVariables: (opts = {}) => {
        if (opts && opts.type === 'chat') return { qa_event_hooks: JSON.parse(JSON.stringify(liveEventHooks)) };
        return { stat_data: JSON.parse(JSON.stringify(latestStat)) };
      },
      updateVariablesWith: async (updater) => {
        const cloned = { stat_data: JSON.parse(JSON.stringify(latestStat)) };
        const updated = await updater(cloned);
        if (updated && updated.stat_data) {
          latestStat = updated.stat_data;
          chatMessages[0].variables[0].stat_data = latestStat;
        }
        return updated;
      },
      getLastMessageId: () => 0,
      getChatMessages: () => chatMessages,
    },
    toastr: { success() {}, info() {}, warning() {}, error() {} },
    addEventListener() {},
    removeEventListener() {},
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    setTimeout: clock.setTimeout,
    clearTimeout: clock.clearTimeout,
    requestAnimationFrame: (cb) => clock.setTimeout(cb, 0),
    cancelAnimationFrame: (id) => clock.clearTimeout(id),
    Promise,
  };
  hostWin.window = hostWin;
  hostWin.top = hostWin;
  hostWin.parent = hostWin;
  const ctx = vm.createContext({
    ...hostWin,
    console,
    Date,
    Math,
    JSON,
    Object,
    Array,
    Set,
    Map,
    RegExp,
    Error,
    TypeError,
    Number,
    String,
    Boolean,
    Symbol,
    URL,
    Blob,
  });

  vm.runInContext(builtDistCode, ctx);
  await hostWin.QuestHelperApp.open({ tab: 'board' });
  await clock.advanceAsync(40);

  const pDoc = createdNodes.get('quest-helper-studio').contentWindow.document;
  const fabEl = createdNodes.get('quest-helper-fab');
  assert.ok(fabEl, '应挂载外部悬浮导航入口');
  assert.match(fabEl.querySelector('.qh-fab-drawer')?.textContent || '', /裂月的选择/, '隐藏前外部悬浮抽屉应包含带笔记的事件链');

  // 1) 首条默认选中事件链「裂月的选择」：验证纯展示分桶胶囊/汇总/排序/徽章，及 PC 左栏点击切换右页、取消残留 .enter 动画与笔记角标直达
  const filterPills = Array.from(pDoc.querySelectorAll('.qh-quest-pill')).map((n) => n.textContent.trim());
  assert.deepEqual(filterPills, ['全部 3', '事件链 1', '主线 1', '支线 0'], '筛选栏应独立展示事件链胶囊且不开第 5 个原版胶囊');
  const regionFootEl = pDoc.querySelector('.qh-region-foot');
  assert.match(regionFootEl?.textContent || '', /共 3 份（事件链 1 · 原版 1 · 主线 1 · 支线 0）· 锁定 0 · 进行中 3$/, '头部汇总完整文案应与括号/中点/计数完全对齐');
  const footSegTexts = Array.from(regionFootEl?.querySelectorAll('.qh-region-foot-seg') || []).map((n) => n.textContent.trim());
  assert.equal(footSegTexts[0], '共 3 份（事件链 1', '左括号应与首项粘连在同一不断行分片内，避免行尾孤立左括号');
  assert.ok(footSegTexts.some((t) => /^锁定 \d+$/.test(t)), '锁定计数应作为独立不断行分片渲染');
  assert.ok(footSegTexts.some((t) => /^进行中 \d+$/.test(t)), '进行中计数应作为独立不断行分片渲染，避免折行断词');
  assert.match(readPanelCss(), /\.qh-region-foot-seg\s*\{[^}]*white-space:\s*nowrap/s, '统计分片样式应禁止词内折行');
  assert.equal(pDoc.querySelector('.qh-quest-title')?.textContent, '裂月的选择');
  const pcRows = pDoc.querySelectorAll('.qh-index-item');
  assert.equal(pcRows.length, 3, 'PC 左栏应渲染全部 3 条任务卡片');
  assert.deepEqual(
    Array.from(pcRows).map((r) => r.querySelector('.qh-index-title')?.textContent?.trim()),
    ['裂月的选择', '港口查账', '巡逻护送'],
    '排序顺序应为 事件链 → 本地主线 → 原版任务',
  );
  assert.deepEqual(
    Array.from(pcRows[0].querySelectorAll('.qh-qbadge'))
      .filter((n) => n.classList.contains('qh-qbadge--chain') || n.classList.contains('qh-qbadge--cat'))
      .map((n) => n.textContent.trim()),
    ['事件链'],
    '事件链卡片应只贴单枚 [事件链] 徽章，不叠加类别徽章',
  );
  assert.deepEqual(
    Array.from(pcRows[2].querySelectorAll('.qh-qbadge'))
      .filter((n) => n.classList.contains('qh-qbadge--sync') || n.classList.contains('qh-qbadge--cat') || n.classList.contains('qh-qbadge--rank'))
      .map((n) => n.textContent.trim()),
    ['原版任务'],
    '等级为「原版」的原版任务卡片应只贴单枚青色 [原版任务] 徽章',
  );
  assert.ok(pcRows[0].classList.contains('is-selected') && pcRows[0].getAttribute('aria-current') === 'true');
  const roomNode = pDoc.querySelector('.qh-room');
  assert.ok(roomNode, '应挂载 .qh-room 容器');
  roomNode.classList.add('enter');
  pcRows[1].click();
  assert.equal(roomNode.classList.contains('enter'), false, '点击 PC 任务卡切换时 cancelOpen 必须清除残留 .enter 动画类');
  assert.equal(pcRows[0].classList.contains('is-selected'), false, '切走后旧卡片必须移除 is-selected');
  assert.equal(pcRows[0].getAttribute('aria-current'), 'false', '切走后旧卡片 aria-current 应同步为 false');
  assert.ok(pcRows[1].classList.contains('is-selected') && pcRows[1].getAttribute('aria-current') === 'true', '点击第 2 条卡片后左栏高亮必须切换过去');
  assert.equal(pDoc.querySelector('.qh-quest-title')?.textContent, '港口查账', '点击第 2 条卡片后右页卷宗必须切换为对应任务');

  const chainNotesBadge = pcRows[0].querySelector('.qh-qbadge--notes');
  assert.ok(chainNotesBadge && chainNotesBadge.classList.contains('is-clickable'), '有行动笔记的卡片应渲染可点击笔记角标');
  roomNode.classList.add('enter');
  chainNotesBadge.click();
  assert.equal(roomNode.classList.contains('enter'), false, '点击笔记角标切换时同样须清除残留 .enter 动画类');
  assert.ok(pcRows[0].classList.contains('is-selected'), '点击第 1 条笔记角标后选态应切回第 1 条');
  assert.equal(pDoc.querySelector('.qh-quest-title')?.textContent, '裂月的选择', '点击笔记角标后右页应切回「裂月的选择」');
  assert.ok(pDoc.querySelector('.qh-page-right')?.classList.contains('is-notes-mode'), '点击笔记角标后右页应进入行动笔记模式');

  // 点击同一已选任务卡片上的笔记角标（走 openPcQuestNotes 同项直开分支）并切回详情页衔接后续断言
  roomNode.classList.add('enter');
  chainNotesBadge.click();
  assert.equal(roomNode.classList.contains('enter'), false, '同项点击笔记角标时 cancelOpen 同样须生效');
  const detailBackBtn = pDoc.querySelector('.qh-notes-back-btn');
  assert.ok(detailBackBtn, '行动笔记视图应渲染返回委托详情按钮');
  detailBackBtn.click();

  assert.ok(pDoc.querySelector('.qh-btn--chain-hide'), '事件链详情底栏应渲染「隐藏」按钮');
  assert.equal(pDoc.querySelector('.qh-btn--quest-abandon'), null, '事件链绝不能渲染「放弃委托」按钮');
  assert.equal(pDoc.querySelector('.qh-hidden-chains'), null, '无隐藏项时不显示底部折叠条');

  // 点击隐藏 -> 进入二次确认 -> 点确认隐藏
  pDoc.querySelector('.qh-btn--chain-hide').click();
  assert.ok(pDoc.querySelector('.qh-btn--chain-hide-confirm'), '点击隐藏后应进入二次确认态');
  pDoc.querySelector('.qh-btn--chain-hide-confirm').click();

  // 外部悬浮导航抽屉应实时滤掉已隐藏的事件链，仅保留普通任务「港口查账」
  const fabDrawerAfterHide = fabEl.querySelector('.qh-fab-drawer')?.textContent || '';
  assert.doesNotMatch(fabDrawerAfterHide, /裂月的选择/, '隐藏后外部悬浮导航抽屉必须实时排除该事件链');
  assert.match(fabDrawerAfterHide, /港口查账/, '隐藏事件链不应影响其他正常任务的外部抽屉入口');

  // 选态自动落位到下一条可见任务「港口查账」，确认态已彻底清空不串位，底部出现「已隐藏事件链 (1)」
  assert.equal(pDoc.querySelector('.qh-quest-title')?.textContent, '港口查账', '隐藏后右页应自动落位到下一条可见任务');
  assert.equal(pDoc.querySelector('.qh-btn--chain-hide-confirm'), null, '确认态必须清空');
  assert.equal(pDoc.querySelector('.qh-btn--quest-abandon-confirm'), null, '确认框绝不可串到下一条任务上');
  assert.ok(pDoc.querySelector('.qh-btn--quest-abandon'), '落位到普通已接取任务后应显示「放弃委托」按钮');
  const drawerToggle = pDoc.querySelector('.qh-hidden-chains-toggle');
  assert.ok(drawerToggle, '存在已隐藏事件链时底部应出现折叠入口');
  assert.match(drawerToggle.textContent, /已隐藏事件链 \(1\)/);
  assert.equal(liveEventHooks.lunar_choice.active, true, '前端隐藏绝不修改原事件链变量');

  // 2) 在普通已接取任务「港口查账」点「放弃委托」-> 二次确认 -> 同步删带前缀的 /任务列表 与板上条目并落位「巡逻护送」
  pDoc.querySelector('.qh-btn--quest-abandon').click();
  assert.ok(pDoc.querySelector('.qh-btn--quest-abandon-confirm'), '点击放弃委托应进入二次确认态');
  pDoc.querySelector('.qh-btn--quest-abandon-confirm').click();
  await clock.advanceAsync(40);

  assert.equal(replaceMvuDataCalls, 1, '放弃委托必须真实通过 replaceMvuData 持久化写回');
  assert.equal(latestStat.事件.任务情报板['待阅回执'], undefined, '玩家主动放弃不得弹出多余结案回执');
  assert.equal(latestStat.任务列表['【主线】港口查账'], undefined, '带前缀真实键必须被删除');
  assert.equal(latestStat.事件.任务情报板.列表.length, 0, '情报板列表应同步移出');
  assert.equal(pDoc.querySelector('.qh-quest-title')?.textContent, '巡逻护送', '放弃后右页应自动落位到剩余剧情同步任务');
  assert.equal(pDoc.querySelector('.qh-btn--quest-abandon-confirm'), null, '放弃后确认态应清空不串位');
  assert.ok(pDoc.querySelector('.qh-btn--quest-abandon'), '剧情同步普通任务也应支持放弃委托');

  // 继续放弃「巡逻护送」-> /任务列表 变空但保留 {} 空对象，右页落入空态，底部「已隐藏事件链 (1)」仍可展开恢复
  pDoc.querySelector('.qh-btn--quest-abandon').click();
  pDoc.querySelector('.qh-btn--quest-abandon-confirm').click();
  await clock.advanceAsync(40);

  assert.equal(replaceMvuDataCalls, 2, '放弃剧情同步普通任务也必须真实持久化写回');
  assert.ok(Object.prototype.hasOwnProperty.call(latestStat, '任务列表'));
  assert.deepEqual(JSON.parse(JSON.stringify(latestStat.任务列表)), {}, '删完最后一条普通任务后必须保留 {} 空对象');
  assert.ok(pDoc.querySelector('.qh-dossier-empty'), '全部清空后右页应落回空态不留残影');

  // 3) 切到「支线任务」空分类下展开折叠条并点击「恢复显示」，自动切回「全部」且选中展示
  const sidePill = pDoc.querySelectorAll('.qh-quest-pill').find((b) => b.textContent.includes('支线'));
  assert.ok(sidePill, '分类筛选栏应渲染「支线」按钮');
  sidePill.click();
  pDoc.querySelector('.qh-hidden-chains-toggle').click();
  const restoreBtn = pDoc.querySelector('.qh-hidden-chains-restore-btn');
  assert.ok(restoreBtn, '展开后应看到恢复显示按钮');
  restoreBtn.click();
  assert.equal(pDoc.querySelector('.qh-hidden-chains'), null, '恢复完毕后底部折叠条应自动消失');
  assert.equal(pDoc.querySelector('.qh-quest-title')?.textContent, '裂月的选择', '恢复显示后应自动切回全部并选中展示');

  // 3b) 外部气泡/闪字基线联动：关闭面板后隐藏事件链 -> 隐藏期间新增笔记 c2 不提示且纳入 fullSnapshot -> 恢复后不把旧 c2 误报为新线索 -> 恢复后再新增 c3 正常触发提示
  pDoc.querySelector('.qh-btn--chain-hide').click();
  pDoc.querySelector('.qh-btn--chain-hide-confirm').click();
  hostWin.QuestHelperApp.close();
  latestStat.事件.任务情报板.笔记.lunar_choice.c2 = { 来源: '密探', 标签: '隐藏期密信', 状态: '备忘', 内容: '隐藏期间产生的新笔记。' };
  const fireMessageReceived = async (waitMs = 500) => {
    for (const fn of stEventListeners.get('message_received') || []) fn();
    await clock.advanceAsync(waitMs);
  };
  const bubbleEl = fabEl.querySelector('.qh-fab-bubble');
  const hasCluePrompt = () => Boolean(
    bubbleEl?.classList?.contains('is-visible')
    || /获得 \d+ 条线索/.test(fabEl.textContent || ''),
  );
  await fireMessageReceived(500);
  assert.equal(hasCluePrompt(), false, '隐藏期间事件链新增笔记严禁触发外部线索提示');
  // 即使不经过 onUnreadSync 直接在本地恢复（模拟跨窗口/并发），fullSnapshot 仍已记录 c2，恢复后下一轮也不误报旧 c2
  storage.delete(`${HIDDEN_CHAINS_KEY}:dom-chat-1`);
  await fireMessageReceived(500);
  assert.equal(hasCluePrompt(), false, '恢复显示后 fullSnapshot 基线应拦截旧笔记 c2 防止误报新线索');
  // 恢复之后再产生真正的新笔记 c3 -> 正常触发外部线索提示（展开态原位闪字或收起态气泡）
  latestStat.事件.任务情报板.笔记.lunar_choice.c3 = { 来源: '密探', 标签: '恢复后新情报', 状态: '备忘', 内容: '恢复显示后新增的线索。' };
  await fireMessageReceived(500);
  assert.equal(hasCluePrompt(), true, '恢复显示后产生的新笔记应正常触发外部线索提示');
  assert.match(fabEl.textContent || '', /获得 1 条线索/);
  await hostWin.QuestHelperApp.open({ tab: 'board' });
  await clock.advanceAsync(40);

  // 4) 同时隐藏 2 条事件链后在「支线任务」分类下点「全部恢复」，验证自动切回「全部」不落空
  latestStat.事件.开启 = true;
  latestStat.事件.结束 = false;
  latestStat.事件.标题 = '血姬之夜';
  latestStat.事件.阶段 = '序幕';
  createdNodes.get('quest-helper-studio').contentWindow.questHelperPanel.refresh();
  pDoc.querySelector('.qh-btn--chain-hide').click();
  pDoc.querySelector('.qh-btn--chain-hide-confirm').click();
  pDoc.querySelector('.qh-btn--chain-hide').click();
  pDoc.querySelector('.qh-btn--chain-hide-confirm').click();
  assert.match(pDoc.querySelector('.qh-hidden-chains-toggle')?.textContent || '', /已隐藏事件链 \(2\)/);
  const sidePill2 = pDoc.querySelectorAll('.qh-quest-pill').find((b) => b.textContent.includes('支线'));
  assert.ok(sidePill2, '分类筛选栏应渲染「支线」按钮');
  sidePill2.click();
  pDoc.querySelector('.qh-hidden-chains-toggle').click();
  const restoreAllBtn = pDoc.querySelector('.qh-hidden-chains-restore-all');
  assert.ok(restoreAllBtn, '存在 >= 2 条隐藏事件链时应显示全部恢复按钮');
  restoreAllBtn.click();
  assert.equal(pDoc.querySelector('.qh-hidden-chains'), null);
  assert.ok(pDoc.querySelector('.qh-quest-title'), '在空分类下全部恢复后应自动切回全部并显示右页，不得落空');

  // 5) 手机端 compact 模式（窄屏 390px）：进入事件链二级详情点隐藏后自动退回列表并显示折叠条
  const iframeWin = createdNodes.get('quest-helper-studio').contentWindow;
  iframeWin.innerWidth = 390;
  hostWin.innerWidth = 390;
  iframeWin.questHelperPanel.refresh();
  const mobileCardHead = pDoc.querySelector('.qh-pocket-card-head');
  assert.ok(mobileCardHead, '窄屏应切入移动端卡片列表');
  mobileCardHead.click();
  assert.ok(pDoc.querySelector('.qh-mobile-detail-bar'), '点击卡片应进入移动端二级详情页');
  pDoc.querySelector('.qh-btn--chain-hide').click();
  pDoc.querySelector('.qh-btn--chain-hide-confirm').click();
  assert.equal(pDoc.querySelector('.qh-mobile-detail-bar'), null, '手机端确认隐藏事件链后应自动退回一级列表');
  assert.match(pDoc.querySelector('.qh-hidden-chains-toggle')?.textContent || '', /已隐藏事件链 \(1\)/);

  hostWin.QuestHelperApp.stop();
});

test('正文线索高亮：存储开关、纯 CSS 注入（关闭重置字色防误伤）与存档零多余键同步', () => {
  // 1) 存储读写默认开启与多态归一化
  const mem = new Map();
  const read = (k) => mem.get(k) ?? null;
  const write = (k, v) => mem.set(k, String(v));
  assert.equal(readClueHighlightEnabled(read), true, '未配置时默认开启');
  assert.equal(normalizeClueHighlight(false), false);
  assert.equal(normalizeClueHighlight(0), false);
  assert.equal(normalizeClueHighlight('off'), false);
  assert.equal(normalizeClueHighlight('关闭'), false);
  assert.equal(normalizeClueHighlight('on'), true);
  assert.equal(writeClueHighlightEnabled(write, false), false);
  assert.equal(mem.get(CLUE_HIGHLIGHT_KEY), 'off');
  assert.equal(readClueHighlightEnabled(read), false);
  assert.equal(writeClueHighlightEnabled(write, 'off'), false, '字符串 off 应归一化为关闭而非被 !! 误判开启');
  assert.equal(writeClueHighlightEnabled(write, '关闭'), false, '中文 关闭 应归一化为关闭');
  assert.equal(writeClueHighlightEnabled(write, true), true);
  assert.equal(readClueHighlightEnabled(read), true);

  // 2) 宿主纯 CSS 注入：开启尊重原主题色、关闭同步重置 text-decoration 与 color: inherit、列表覆盖与热切 owner 防误删
  const doc = createMiniDom();
  const onStyle = syncClueHighlightStyle(doc, true, 'owner_a');
  assert.ok(onStyle && onStyle.id === CLUE_HIGHLIGHT_STYLE_ID);
  assert.match(onStyle.textContent, /text-underline-offset/);
  assert.match(onStyle.textContent, /\.mes_text > ul > li u/, '应覆盖 Markdown 列表正文中的 <u>');
  assert.doesNotMatch(onStyle.textContent, /color:\s*inherit/i, '开启态不得覆盖酒馆原主题色');

  const offCss = buildClueHighlightCss(false);
  assert.match(offCss, /text-decoration:\s*none\s*!important/i);
  assert.match(offCss, /color:\s*inherit\s*!important/i, '关闭态必须同时重置 color: inherit 清除主题浅青字色');
  assert.match(offCss, /\.mes_text > p u/, '选择器应收窄到正文段落，避免误伤状态栏组件');
  assert.match(offCss, /\.mes_text > ul > li u/, '关闭态应同时隐藏列表正文中的 <u>');
  assert.match(offCss, /\.mes_text > p a u/, '关闭态应保留超链接内下划线');
  assert.match(offCss, /\.mes_text > ul > li a u/, '关闭态应保留列表超链接内下划线');

  const offStyle = syncClueHighlightStyle(doc, false, 'owner_b');
  assert.equal(offStyle, onStyle, '应原位复用同一 style 节点而非重复插入');
  assert.match(offStyle.textContent, /color:\s*inherit\s*!important/i);
  removeClueHighlightStyle(doc, 'owner_a');
  assert.equal(doc.getElementById(CLUE_HIGHLIGHT_STYLE_ID), offStyle, '旧实例滞后 stop 不得误删新实例接管的 style 节点');
  removeClueHighlightStyle(doc, 'owner_b');
  assert.equal(doc.getElementById(CLUE_HIGHLIGHT_STYLE_ID), null, '当前归属实例 stop 清理后样式节点应移除');

  // 3) 存档同步策略：默认开启不写多余键、无板不建空壳、全局关闭时新开局建板后自动写入 false
  const emptyStat = { 事件: {} };
  assert.equal(hasPendingMaintenance(emptyStat, { clueHighlightEnabled: false }), false, '无情报板时不提前建空壳');
  assert.equal(syncClueHighlightPrefToBoard(emptyStat, false).skip, true);

  const freshBoardStat = {
    世界: { 地点: '风车镇', 时间: '复兴纪元488年-1月-1日-10:00' },
    事件: { 任务情报板: { 区域键: '风车镇', 区域: '风车镇', 更新日: '复兴纪元488年-1月-1日', 列表: [] } },
  };
  assert.equal(hasPendingMaintenance(freshBoardStat, { clueHighlightEnabled: true }), false, '默认开启且无该键时无需写入');
  assert.equal(hasPendingMaintenance(freshBoardStat, {}), false, '未显式传参时保持兼容不触发');
  assert.equal(hasPendingMaintenance(freshBoardStat, { clueHighlightEnabled: false }), true, '全局关闭且新板刚初始化后应触发自动同步');

  const maintOff = maintainQuestBoard(freshBoardStat, { clueHighlightEnabled: false });
  assert.ok(maintOff.stat, '维护应自动落盘关闭标记');
  assert.equal(maintOff.stat.事件.任务情报板.正文线索高亮, false);
  assert.equal(hasPendingMaintenance(maintOff.stat, { clueHighlightEnabled: false }), false, '已同步后不得反复触发');

  // 切回开启时自动删除键，不留多余字段
  assert.equal(hasPendingMaintenance(maintOff.stat, { clueHighlightEnabled: true }), true);
  const maintOn = maintainQuestBoard(maintOff.stat, { clueHighlightEnabled: true });
  assert.equal(Object.prototype.hasOwnProperty.call(maintOn.stat.事件.任务情报板, '正文线索高亮'), false, '恢复开启后应删除多余键');
});

test('正文线索高亮：世界书按需注入、外部主线静默、关闭 0 注入与跨区保留', () => {
  const wb = buildWorldbookJson(ejsSource);
  const entries = Object.values(wb.entries);
  const plotEntry = entries.find((e) => e.display_index === 0 || /剧情引导/.test(e.comment || '')) || entries[0];
  const updateEntry = entries.find((e) => e !== plotEntry) || entries[1];

  const baseLoc = { 地点: '风车镇-橡木桶酒馆', 时间: '复兴纪元488年-1月-1日-10:52' };
  const baseList = [
    { id: 'q1', 类别: '本地主线', 等级: 'C', 标题: '酒窖失窃案', 方式: '调查', 摘要: '酒桶编号对不上', 预期收益: ['银币 ×500Z', '药剂 ×2', '线索 ×1'] },
    { id: 'q2', 类别: '支线任务', 等级: 'D', 标题: '搬运麦芽袋', 方式: '委托', 摘要: '帮忙搬货', 预期收益: ['银币 ×100Z', '麦酒 ×2'] },
  ];

  // 1) 纯日常 / 仅支线进行中：0 注入
  const idleOut = renderEjs({
    世界: baseLoc,
    任务列表: {},
    事件: { 任务情报板: { 区域键: '风车镇', 区域: '风车镇', 更新日: '复兴纪元488年-1月-1日', 列表: baseList } },
  }, { source: plotEntry.content });
  assert.doesNotMatch(idleOut, /线索标注:/, '无进行中任务时 0 注入');

  const sideOnlyOut = renderEjs({
    世界: baseLoc,
    任务列表: { 搬运麦芽袋: { 状态: '进行中' } },
    事件: { 任务情报板: { 区域键: '风车镇', 区域: '风车镇', 更新日: '复兴纪元488年-1月-1日', 列表: baseList } },
  }, { source: plotEntry.content });
  assert.doesNotMatch(sideOnlyOut, /线索标注:/, '仅单点支线进行中时 0 注入');

  // 2) 本地主线进行中 + 未写开关键（默认开启）：正常注入 <u> 规则且不含剧透/变量区误用
  const activeStat = {
    世界: baseLoc,
    任务列表: { 酒窖失窃案: { 状态: '进行中' } },
    事件: { 任务情报板: { 区域键: '风车镇', 区域: '风车镇', 更新日: '复兴纪元488年-1月-1日', 列表: baseList } },
  };
  const activePlotOut = renderEjs(activeStat, { source: plotEntry.content });
  assert.match(activePlotOut, /线索标注:.*`<u>\.\.\.<\/u>`.*1~2 处/);
  assert.match(activePlotOut, /不标常规神态反应，不暗示真假/);
  assert.match(activePlotOut, /禁止整段包裹、跨行、包入对话双引号（对话内只标引号内短语），或用于 `<task_info>` 与变量更新区/);

  // 变量更新条（独立角色）不重复输出剧情向线索标注；单条目合并模板（_emitPlot=true）应同步输出
  const activeUpdOut = renderEjs(activeStat, { source: updateEntry.content });
  assert.doesNotMatch(activeUpdOut, /线索标注:/);
  const activeMergedOut = renderEjs(activeStat);
  assert.match(activeMergedOut, /线索标注:.*`<u>\.\.\.<\/u>`/, '单条目合并模板（_emitPlot）应同步注入线索标注');

  // 3) 外部主线事件进行中（_mainEventActive）：即使同时有本地主线也静默不注入
  const mainEventOut = renderEjs({
    ...activeStat,
    事件: {
      ...activeStat.事件,
      开启: true,
      结束: false,
      标题: '血月降临',
      阶段: '序幕',
    },
  }, { source: plotEntry.content });
  assert.doesNotMatch(mainEventOut, /线索标注:/, '外部主线事件进行中必须同步静默不注入');

  // 4) 显式关闭（正文线索高亮: false）：0 注入，且跨区重置时保留该控制键
  const offStat = {
    ...activeStat,
    世界: { 地点: '雾晶港-北码头', 时间: '复兴纪元488年-1月-5日-10:00' },
    事件: {
      任务情报板: {
        ...activeStat.事件.任务情报板,
        正文线索高亮: false,
      },
    },
  };
  const offPlotOut = renderEjs(offStat, { source: plotEntry.content });
  assert.doesNotMatch(offPlotOut, /线索标注:/, '开关关闭时 0 注入');
  const offMergedOut = renderEjs(offStat);
  assert.doesNotMatch(offMergedOut, /线索标注:/, '单条目合并模板在开关关闭时也应 0 注入');
  const offUpdOut = renderEjs(offStat, { source: updateEntry.content });
  assert.match(offUpdOut, /「正文线索高亮」/, '跨区重置时必须保留控制键「正文线索高亮」');

  // 5) 角色羁绊线已与正文 <u> 线索高亮解耦（0 注入）；启用笔记的事件链与异常细节余震照常触发注入
  const bondOut = renderEjs({
    世界: baseLoc,
    关系列表: { 米莉安: { 好感度: 50, 在场: true } },
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        更新日: '复兴纪元488年-1月-1日',
        列表: [],
        羁绊: { 进行中: { 角色: '米莉安', 档位: 50, 类型: '破冰', 标题: '账本秘密', 阶段: '推进中' } },
      },
    },
  }, { source: plotEntry.content });
  assert.doesNotMatch(bondOut, /线索标注:/, '纯进行中角色羁绊线不应注入线索标注');

  const hookNotesOut = renderEjs({
    世界: baseLoc,
    任务列表: {},
    事件: { 任务情报板: { 区域键: '风车镇', 区域: '风车镇', 更新日: '复兴纪元488年-1月-1日', 列表: [] } },
  }, {
    source: plotEntry.content,
    eventHooks: { lunar_case: { active: true, title: '残月迷局', notes: true } },
  });
  assert.match(hookNotesOut, /线索标注:/, '仅凭启用笔记的事件链（任务列表为空）即应触发注入');

  const hookNoNotesOut = renderEjs({
    世界: baseLoc,
    任务列表: {},
    事件: { 任务情报板: { 区域键: '风车镇', 区域: '风车镇', 更新日: '复兴纪元488年-1月-1日', 列表: [] } },
  }, {
    source: plotEntry.content,
    eventHooks: { lunar_case: { active: true, title: '残月迷局', notes: false } },
  });
  assert.doesNotMatch(hookNoNotesOut, /线索标注:/, '未启用笔记的事件链不应触发注入');

  // 礼让事件链 yieldMainBoard: true 时，notes: false 应同步礼让旧板上任务（0 注入），notes: true 正常注入
  const yieldNoNotesOut = renderEjs(activeStat, {
    source: plotEntry.content,
    eventHooks: { ext_chain: { active: true, title: '主线事件链', yieldMainBoard: true, notes: false } },
  });
  assert.doesNotMatch(yieldNoNotesOut, /线索标注:/, '礼让事件链且未启用笔记时，不应因旧板上任务注入线索标注');

  const yieldWithNotesOut = renderEjs(activeStat, {
    source: plotEntry.content,
    eventHooks: { ext_chain: { active: true, title: '主线事件链', yieldMainBoard: true, notes: true } },
  });
  assert.match(yieldWithNotesOut, /线索标注:/, '礼让事件链自身启用笔记时应正常注入');

  // 角色羁绊待启幕（_bondPendingStart）与间章轻引子（_bondInterludeCue）均不注入线索标注
  const bondPendingOut = renderEjs({
    世界: baseLoc,
    关系列表: { 米莉安: { 好感度: 50, 在场: true } },
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        更新日: '复兴纪元488年-1月-1日',
        列表: baseList,
        羁绊: { 待开启: { 角色: '米莉安', 档位: 50, 类型: '破冰', 消息数: 10 } },
      },
    },
  }, { source: plotEntry.content, chat: Array.from({ length: 10 }, (_, i) => ({ is_user: i % 2 === 1, mes: `m${i}` })) });
  assert.doesNotMatch(bondPendingOut, /线索标注:/, '角色羁绊待启幕轮不应注入线索标注');

  const bondInterludeOut = renderEjs({
    世界: baseLoc,
    关系列表: { 米莉安: { 好感度: 50, 在场: true } },
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        更新日: '复兴纪元488年-1月-1日',
        列表: baseList,
        导演状态: { 间章至消息数: 20 },
      },
    },
  }, { source: plotEntry.content, chat: Array.from({ length: 10 }, (_, i) => ({ is_user: i % 2 === 1, mes: `m${i}` })) });
  assert.match(bondInterludeOut, /间章羁绊引子/, '前置确认：应激活间章羁绊轻引子');
  assert.doesNotMatch(bondInterludeOut, /线索标注:/, '仅间章轻引子未正式启幕时 0 注入');

  // v3.20.0 已下线假象余震，老档残留待引爆静默跳过（不激活异常细节也不触发线索标注），而进行中的剧情篇章应正常触发线索标注
  const leadOut = renderEjs({
    世界: baseLoc,
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        更新日: '复兴纪元488年-1月-1日',
        列表: baseList,
        导演状态: {
          余震冷却: 0,
          待引爆: [{ 类型: '假象余震', 标题: '旧案', 区域: '风车镇', 引信: '徽章背面刻痕渗出异色', 触发后消息数: '1', 过期消息数: '20' }],
        },
      },
    },
  }, { source: plotEntry.content, chat: [{ is_user: false, mes: 'a' }, { is_user: true, mes: 'b' }] });
  assert.doesNotMatch(leadOut, /异常细节:/, 'v3.20.0 已下线假象余震，老档残留待引爆应静默跳过');
  assert.doesNotMatch(leadOut, /线索标注:/, '仅剩已下线的老档待引爆时不应误触发线索标注');

  const activeStoryArcOut = renderEjs({
    世界: baseLoc,
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        更新日: '复兴纪元488年-1月-1日',
        列表: baseList,
        剧情: {
          进行中: {
            id: 'arc_clue',
            标题: '雨夜断弦',
            等级: 'B',
            阶段: '起势',
            地点: '风车镇',
            更新日: '复兴纪元488年-1月-1日',
            主角: { 姓名: '洛伦', 来源: '原创', 身份: '流浪乐师' },
            现状: '琴行旧账被人动过手脚',
          },
        },
      },
    },
  }, { source: plotEntry.content, chat: [{ is_user: false, mes: 'a' }, { is_user: true, mes: 'b' }] });
  assert.match(activeStoryArcOut, /线索标注:/, '进行中的剧情篇章应正常触发正文线索标注');
});

test('正文线索高亮端到端运行态回归：冷挂载防误删、连点秒关防倒挂、API 反向同步与 stop 清理', async () => {
  const builtDistCode = fs.readFileSync(path.join(__dirname, 'dist', 'quest-assistant.js'), 'utf8');
  const clock = createFakeClock(20000);
  const storage = new Map();
  storage.set(CLUE_HIGHLIGHT_KEY, 'off');

  let latestStat = {
    主角: { 等级: 5 },
    世界: { 地点: '风车镇-橡木桶酒馆', 时间: '复兴纪元488年-1月-1日-10:52' },
    任务列表: { 酒窖失窃案: { 状态: '进行中' } },
    事件: {
      任务情报板: {
        区域键: '风车镇',
        区域: '风车镇',
        更新日: '复兴纪元488年-1月-1日',
        曾接取: ['酒窖失窃案'],
        正文线索高亮: false,
        列表: [
          { id: 'q1', 类别: '本地主线', 等级: 'C', 标题: '酒窖失窃案', 方式: '调查', 预期收益: ['银币 ×500Z'] },
        ],
      },
    },
  };

  const makePanelDom = () => {
    const pById = new Map();
    const pDocListeners = new Map();
    const matchSel = (el, sel) => {
      const s = String(sel || '').trim();
      if (!s) return false;
      if (s.startsWith('#')) return el.id === s.slice(1);
      const attrMatch = s.match(/^\[([a-zA-Z0-9_-]+)="([^"]*)"\]$/);
      if (attrMatch) return el.getAttribute(attrMatch[1]) === attrMatch[2];
      const clsMatch = s.match(/^\.([a-zA-Z0-9_-]+)$/);
      if (clsMatch) return el._classes.has(clsMatch[1]);
      return String(el.tagName || '').toLowerCase() === s.toLowerCase();
    };
    const walkFind = (root, sel, acc = []) => {
      for (const ch of root.children || []) {
        if (matchSel(ch, sel)) acc.push(ch);
        walkFind(ch, sel, acc);
      }
      return acc;
    };
    const makeEl = (tag) => {
      const el = {
        tagName: String(tag).toUpperCase(),
        _id: '',
        _classes: new Set(),
        _attrs: new Map(),
        _listeners: new Map(),
        children: [],
        parentElement: null,
        parentNode: null,
        get ownerDocument() { return pDoc; },
        style: { setProperty(k, v) { this[k] = v; }, removeProperty(k) { delete this[k]; } },
        dataset: {},
        textContent: '',
        value: '',
        scrollTop: 0,
        get id() { return this._id; },
        set id(v) {
          if (this._id && pById.get(this._id) === this) pById.delete(this._id);
          this._id = String(v || '');
          if (this._id) pById.set(this._id, this);
        },
        get className() { return Array.from(this._classes).join(' '); },
        set className(v) { this._classes = new Set(String(v || '').split(/\s+/).filter(Boolean)); },
        get innerHTML() { return this.textContent; },
        set innerHTML(v) {
          if (String(v ?? '') === '') {
            for (const c of this.children) { c.parentElement = null; c.parentNode = null; }
            this.children = [];
            this.textContent = '';
          } else {
            this.textContent = String(v);
          }
        },
        get isConnected() {
          let cur = this;
          while (cur) {
            if (cur === pDoc.documentElement) return true;
            cur = cur.parentElement;
          }
          return false;
        },
        setAttribute(k, v) {
          const val = String(v);
          this._attrs.set(k, val);
          if (k === 'id') this.id = val;
          if (k === 'class') this.className = val;
        },
        getAttribute(k) { return this._attrs.has(k) ? this._attrs.get(k) : null; },
        removeAttribute(k) { this._attrs.delete(k); },
        addEventListener(t, fn) {
          if (!this._listeners.has(t)) this._listeners.set(t, new Set());
          this._listeners.get(t).add(fn);
        },
        removeEventListener(t, fn) { this._listeners.get(t)?.delete(fn); },
        append(...xs) {
          for (const x of xs) {
            if (x == null) continue;
            if (typeof x === 'string' || typeof x === 'number') {
              this.textContent += String(x);
            } else {
              x.parentElement = this;
              x.parentNode = this;
              this.children.push(x);
            }
          }
        },
        appendChild(x) { this.append(x); return x; },
        replaceChildren(...xs) { this.innerHTML = ''; this.append(...xs); },
        remove() {
          if (this.parentElement) {
            this.parentElement.children = this.parentElement.children.filter((c) => c !== this);
            this.parentElement = null;
            this.parentNode = null;
          }
        },
        querySelector(sel) { return walkFind(this, sel)[0] || null; },
        querySelectorAll(sel) { return walkFind(this, sel); },
        closest(sel) {
          let cur = this;
          while (cur) {
            if (matchSel(cur, sel)) return cur;
            cur = cur.parentElement;
          }
          return null;
        },
        focus() {},
        getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 32, right: 100, bottom: 32 }),
        click() {
          const ev = { type: 'click', target: this, currentTarget: this, preventDefault() {}, stopPropagation() {} };
          for (const fn of this._listeners.get('click') || []) fn(ev);
        },
      };
      el.classList = {
        add: (...cs) => cs.forEach((c) => el._classes.add(c)),
        remove: (...cs) => cs.forEach((c) => el._classes.delete(c)),
        toggle: (c, f) => {
          const on = f === undefined ? !el._classes.has(c) : !!f;
          if (on) el._classes.add(c); else el._classes.delete(c);
          return on;
        },
        contains: (c) => el._classes.has(c),
      };
      return el;
    };
    const pDoc = {
      readyState: 'complete',
      activeElement: null,
      documentElement: makeEl('html'),
      head: makeEl('head'),
      body: makeEl('body'),
      createElement: makeEl,
      createElementNS: (_ns, tag) => makeEl(tag),
      createTextNode: (t) => String(t ?? ''),
      getElementById: (id) => pById.get(id) || null,
      querySelector: (sel) => walkFind(pDoc.body, sel)[0] || null,
      querySelectorAll: (sel) => walkFind(pDoc.body, sel),
      addEventListener(t, fn) {
        if (!pDocListeners.has(t)) pDocListeners.set(t, new Set());
        pDocListeners.get(t).add(fn);
      },
      removeEventListener(t, fn) { pDocListeners.get(t)?.delete(fn); },
    };
    pDoc.documentElement.append(pDoc.head, pDoc.body);
    return pDoc;
  };

  const hostDoc = createMiniDom();
  hostDoc.readyState = 'complete';
  hostDoc.documentElement.clientWidth = 1200;
  hostDoc.documentElement.clientHeight = 800;
  hostDoc.querySelector = () => null;
  hostDoc.querySelectorAll = () => [];
  const origCreateEl = hostDoc.createElement.bind(hostDoc);
  let panelDocRef = null;
  hostDoc.createElement = (tag) => {
    const node = origCreateEl(tag);
    node.getBoundingClientRect = () => ({ left: 0, top: 0, width: 48, height: 58, right: 48, bottom: 58 });
    node.querySelector = () => null;
    node.querySelectorAll = () => [];
    if (String(tag).toLowerCase() === 'iframe') {
      Object.defineProperty(node, 'srcdoc', {
        set(html) {
          this._srcdoc = String(html || '');
          const iDoc = makePanelDom();
          panelDocRef = iDoc;
          const iWin = {
            document: iDoc,
            parent: hostWin,
            top: hostWin,
            innerWidth: 1200,
            innerHeight: 800,
            localStorage: hostWin.localStorage,
            addEventListener() {},
            removeEventListener() {},
            matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
            requestAnimationFrame: (cb) => clock.setTimeout(cb, 0),
            cancelAnimationFrame: (id) => clock.clearTimeout(id),
            setTimeout: clock.setTimeout,
            clearTimeout: clock.clearTimeout,
            Promise,
            URL,
            Blob,
          };
          iWin.window = iWin;
          iWin.self = iWin;
          node.contentWindow = iWin;
          const m = this._srcdoc.match(/<script>([\s\S]*)<\/script>/i);
          if (m) vm.runInContext(m[1], vm.createContext(iWin));
          clock.setTimeout(() => {
            for (const fn of node._listeners.get('load') || []) fn({ target: node });
          }, 0);
        },
        get() { return this._srcdoc || ''; },
      });
    }
    return node;
  };

  let replaceMvuDataCalls = 0;
  let holdNextReplace = false;
  let releaseReplace = null;
  const chatMessages = [{ is_user: false, swipe_id: 0, variables: [{ stat_data: latestStat }] }];
  const hostWin = {
    document: hostDoc,
    innerWidth: 1200,
    innerHeight: 800,
    localStorage: {
      getItem: (k) => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => storage.set(k, String(v)),
      removeItem: (k) => storage.delete(k),
    },
    SillyTavern: {
      getContext: () => ({
        chatId: 'clue-e2e-chat',
        chat: chatMessages,
        eventSource: { on() {}, removeListener() {} },
        eventTypes: { MESSAGE_RECEIVED: 'message_received' },
      }),
    },
    Mvu: {
      getMvuData: () => ({ stat_data: JSON.parse(JSON.stringify(latestStat)) }),
      replaceMvuData: async (data) => {
        replaceMvuDataCalls += 1;
        if (holdNextReplace) {
          holdNextReplace = false;
          await new Promise((resolve) => { releaseReplace = resolve; });
        }
        if (data && data.stat_data) {
          latestStat = JSON.parse(JSON.stringify(data.stat_data));
          chatMessages[0].variables[0].stat_data = latestStat;
        }
      },
    },
    TavernHelper: {
      getVariables: () => ({ stat_data: JSON.parse(JSON.stringify(latestStat)) }),
      getLastMessageId: () => 0,
      getChatMessages: () => chatMessages,
    },
    toastr: { success() {}, info() {}, warning() {}, error() {} },
    addEventListener() {},
    removeEventListener() {},
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    setTimeout: clock.setTimeout,
    clearTimeout: clock.clearTimeout,
    requestAnimationFrame: (cb) => clock.setTimeout(cb, 0),
    cancelAnimationFrame: (id) => clock.clearTimeout(id),
    Promise,
  };
  hostWin.window = hostWin;
  hostWin.top = hostWin;
  hostWin.parent = hostWin;

  const ctx = vm.createContext({
    window: hostWin,
    document: hostDoc,
    localStorage: hostWin.localStorage,
    setTimeout: clock.setTimeout,
    clearTimeout: clock.clearTimeout,
    requestAnimationFrame: hostWin.requestAnimationFrame,
    cancelAnimationFrame: hostWin.cancelAnimationFrame,
    Promise,
    console: { log() {}, warn() {}, error() {} },
  });
  ctx.globalThis = ctx;
  vm.runInContext(builtDistCode, ctx);

  // 1) 关闭态冷启动并打开设置页：初始 CSS 即为关闭态，设置页按钮反映关闭，且 0 次误删写盘（锁死 #1）
  const style0 = hostDoc.getElementById(CLUE_HIGHLIGHT_STYLE_ID);
  assert.ok(style0, '启动后应挂载宿主正文线索高亮 style');
  assert.match(style0.textContent, /color:\s*inherit\s*!important/i, '全局关闭态冷启动应直接应用关闭 CSS');
  const openP = hostWin.QuestHelperApp.open({ tab: 'settings' });
  await clock.advanceAsync(50);
  await openP;
  await clock.advanceAsync(50);
  assert.equal(replaceMvuDataCalls, 0, '关闭态冷挂载打开手记不得抢跑误删存档 正文线索高亮:false');
  assert.equal(latestStat.事件.任务情报板.正文线索高亮, false);
  assert.equal(panelDocRef.querySelector('[data-clue-highlight="off"]')?.getAttribute('aria-checked'), 'true');

  // 2) 点击开启 -> 删键 + 恢复开启 CSS；再点击关闭 -> 写 false + 关闭 CSS
  panelDocRef.querySelector('[data-clue-highlight="on"]').click();
  await clock.advanceAsync(50);
  assert.equal(Object.prototype.hasOwnProperty.call(latestStat.事件.任务情报板, '正文线索高亮'), false, '点击开启后应删除多余键');
  assert.doesNotMatch(hostDoc.getElementById(CLUE_HIGHLIGHT_STYLE_ID).textContent, /color:\s*inherit/i);

  // 3) 异步写盘在飞期间连点 off -> 立即点 on 并秒关面板：释放写盘后存档最终应不含关闭键（锁死 #2）
  holdNextReplace = true;
  panelDocRef.querySelector('[data-clue-highlight="off"]').click();
  for (let i = 0; i < 6 && typeof releaseReplace !== 'function'; i += 1) {
    await Promise.resolve();
  }
  panelDocRef.querySelector('[data-clue-highlight="on"]').click();
  hostWin.QuestHelperApp.close();
  assert.ok(typeof releaseReplace === 'function', '第一次 off 写盘应处于异步在飞态');
  releaseReplace();
  await clock.advanceAsync(100);
  assert.equal(storage.get(CLUE_HIGHLIGHT_KEY), 'on');
  assert.equal(
    Object.prototype.hasOwnProperty.call(latestStat.事件.任务情报板, '正文线索高亮'),
    false,
    '异步写盘在飞期间连点 off->on 并秒关面板后，最终存档不得倒挂停留在 false',
  );

  // 4) 打开设置页时经外部 API setClueHighlightEnabled(false) 切换：宿主 CSS 与设置页 radio 同步翻转；stop() 清理 style
  const reopenP = hostWin.QuestHelperApp.open({ tab: 'settings' });
  await clock.advanceAsync(50);
  await reopenP;
  hostWin.QuestHelperApp.setClueHighlightEnabled(false);
  await clock.advanceAsync(250);
  assert.match(hostDoc.getElementById(CLUE_HIGHLIGHT_STYLE_ID).textContent, /color:\s*inherit\s*!important/i);
  assert.equal(panelDocRef.querySelector('[data-clue-highlight="off"]')?.getAttribute('aria-checked'), 'true');
  assert.equal(latestStat.事件.任务情报板.正文线索高亮, false);

  // 5) 设置页「任务奖励尺度」双选组渲染、点击同步与外部 API 联动 + 旧存档显式品级盲盒兼容
  const prevDocForBox = globalThis.document;
  try {
    const miniDoc = createMiniDom();
    miniDoc.createTextNode = (s) => ({ tagName: '#TEXT', textContent: String(s ?? ''), innerHTML: String(s ?? ''), children: [] });
    globalThis.document = miniDoc;
    const legacyBox = renderQuestRewardsBox(
      {
        id: 'q_leg',
        category: '剧情任务',
        rank: 'C',
        rewards: ['稀有级护符 ×1', '史诗级权杖 ×1', '300Z 帝冕币', '普通药剂 ×2', '工坊折扣券 ×1', '船长人情 ×1'],
      },
      { rewardDisplayMode: REWARD_DISPLAY_MODES.MYSTERY, rewardScale: REWARD_SCALES.STANDARD },
    );
    assert.match(legacyBox.innerHTML, /is-tier-rare/, '旧存档显式稀有项在默认 standard 档仍应显示稀有色阶');
    assert.match(legacyBox.innerHTML, /is-tier-epic/, '旧存档显式史诗项在默认 standard 档仍应显示史诗色阶');
  } finally {
    globalThis.document = prevDocForBox;
  }
  const stdBtn = panelDocRef.querySelector('[data-reward-scale="standard"]');
  const genBtn = panelDocRef.querySelector('[data-reward-scale="generous"]');
  assert.ok(stdBtn && genBtn, '设置页应渲染原版写实与丰厚越级双选按钮');
  assert.equal(stdBtn.getAttribute('aria-checked'), 'true');
  assert.equal(genBtn.getAttribute('aria-checked'), 'false');
  genBtn.click();
  await clock.advanceAsync(50);
  assert.equal(storage.get(REWARD_SCALE_KEY), REWARD_SCALES.GENEROUS);
  assert.equal(latestStat.事件.任务情报板.奖励尺度, REWARD_SCALES.GENEROUS);
  assert.equal(panelDocRef.querySelector('[data-reward-scale="generous"]')?.getAttribute('aria-checked'), 'true');
  hostWin.QuestHelperApp.setRewardScale(REWARD_SCALES.STANDARD);
  await clock.advanceAsync(250);
  assert.equal(storage.get(REWARD_SCALE_KEY), REWARD_SCALES.STANDARD);
  assert.equal(Object.prototype.hasOwnProperty.call(latestStat.事件.任务情报板, '奖励尺度'), false, '外部 API 切回默认后应删去多余键');
  assert.equal(panelDocRef.querySelector('[data-reward-scale="standard"]')?.getAttribute('aria-checked'), 'true');

  // 6) 异步写盘在飞期间连点 generous -> standard 并秒关面板：释放首笔写盘后不得倒挂回 generous
  releaseReplace = null;
  holdNextReplace = true;
  panelDocRef.querySelector('[data-reward-scale="generous"]').click();
  for (let i = 0; i < 6 && typeof releaseReplace !== 'function'; i += 1) {
    await Promise.resolve();
  }
  panelDocRef.querySelector('[data-reward-scale="standard"]').click();
  hostWin.QuestHelperApp.close();
  assert.ok(typeof releaseReplace === 'function', '第一次 generous 写盘应处于异步在飞态');
  releaseReplace();
  await clock.advanceAsync(300);
  assert.equal(storage.get(REWARD_SCALE_KEY), REWARD_SCALES.STANDARD);
  assert.equal(
    Object.prototype.hasOwnProperty.call(latestStat.事件.任务情报板, '奖励尺度'),
    false,
    '异步写盘在飞期间连点 generous->standard 并秒关面板后，最终存档不得倒挂残留 generous',
  );
  const reopenForScale = hostWin.QuestHelperApp.open({ tab: 'settings' });
  await clock.advanceAsync(50);
  await reopenForScale;
  assert.equal(panelDocRef.querySelector('[data-reward-scale="standard"]')?.getAttribute('aria-checked'), 'true');

  hostWin.QuestHelperApp.stop();
  assert.equal(hostDoc.getElementById(CLUE_HIGHLIGHT_STYLE_ID), null, 'stop() 后应彻底移除宿主 style 节点');
});
