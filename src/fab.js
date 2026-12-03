// 独立任务助手外部悬浮入口：
// - 始终保留 48×58 微缩立式牛皮冒险手记，点击书本本体打开完整手记，按住拖动可自由停靠
// - 有行动笔记（线索）时，在书页内侧浮现标准实心三角抽拉耳标；点击后单行线索条从书页边缘丝滑抽出，
//   原三角钮留在鼠标原地并旋转 180° 变为收回三角（误点可原位再点秒收回）
// - 多任务时在抽屉远端提供下拉箭头 ▾，点开迷你清单快速切换关注的有线索任务（标题单行省略，绝不拉伸）
// - 轻量线索提示气泡：新增或更新线索时弹出约 4.2 秒自动淡出（收起/展开态通用，点击直达目标任务线索）

const FAB_ID = 'quest-helper-fab';
const FAB_STYLE_ID = 'quest-helper-fab-style';
const STORAGE_KEY = 'quest_helper_fab_pos_v1';
const COLLAPSED_KEY = 'quest_helper_fab_collapsed_v1';

const FAB_W = 48;
const FAB_H = 58;
const TRAY_W_DESKTOP = 176;
const TRAY_W_MOBILE = 154;
const EDGE_MARGIN = 10;
const SNAP_DISTANCE = 28;
const TOP_SAFE = 56;
const BOTTOM_SAFE = 72;
const DRAG_THRESHOLD = 6;
const DEFAULT_Y_RATIO = 0.45;
const DEFAULT_BUBBLE_MS = 4200;

const FAB_CSS = `
#${FAB_ID} {
  position: fixed;
  top: 0;
  left: 0;
  z-index: 9984;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: ${FAB_W}px;
  height: ${FAB_H}px;
  padding: 0;
  margin: 0;
  border: 0;
  background: transparent;
  cursor: grab;
  user-select: none;
  -webkit-user-select: none;
  touch-action: none;
  -webkit-tap-highlight-color: transparent;
  overflow: visible;
  will-change: transform;
  transition: transform 240ms cubic-bezier(0.22, 1, 0.36, 1), opacity 180ms ease;
}
#${FAB_ID}.is-dragging {
  cursor: grabbing;
  transition: none !important;
}
#${FAB_ID}.is-hidden {
  opacity: 0;
  pointer-events: none;
}
#${FAB_ID}:focus-visible {
  outline: 2px solid #ecd08b;
  outline-offset: 3px;
}

/* ==================== 1. 常驻微缩牛皮书本本体（始终原地不动，z-index 居上） ==================== */
#${FAB_ID} .qh-fab-book-trigger {
  position: relative;
  z-index: 3;
  display: inline-flex;
  align-items: stretch;
  justify-content: stretch;
  width: ${FAB_W}px;
  height: ${FAB_H}px;
  padding: 0;
  margin: 0;
  border: 0;
  border-radius: 6px 9px 9px 6px;
  background: transparent;
  cursor: inherit;
  color: inherit;
  overflow: visible;
  touch-action: none;
  -webkit-touch-callout: none;
}
#${FAB_ID} .qh-fab-book-trigger:focus-visible {
  outline: 2px solid #ecd08b;
  outline-offset: 3px;
}
#${FAB_ID} .qh-fab-book {
  position: relative;
  display: flex;
  align-items: stretch;
  width: 100%;
  height: 100%;
  border-radius: 5px 9px 9px 5px;
  background: linear-gradient(155deg, #4b301f 0%, #362013 54%, #22130b 100%);
  border: 1px solid rgba(207, 161, 84, 0.54);
  box-shadow:
    0 7px 18px rgba(14, 8, 4, 0.58),
    0 2px 5px rgba(14, 8, 4, 0.42),
    1px 1px 0 rgba(244, 214, 152, 0.22) inset,
    -2px 0 3px rgba(12, 6, 3, 0.45) inset;
  pointer-events: none;
  transition: transform 180ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 180ms ease;
}
#${FAB_ID} .qh-fab-book-trigger:hover .qh-fab-book {
  transform: translateY(-1px) scale(1.03);
  box-shadow:
    0 10px 22px rgba(14, 8, 4, 0.64),
    0 0 0 1px rgba(236, 208, 139, 0.36),
    1px 1px 0 rgba(255, 232, 178, 0.3) inset;
}
#${FAB_ID}:not(.is-dragging) .qh-fab-book-trigger:active .qh-fab-book {
  transform: scale(0.96);
  transition-duration: 70ms;
}
#${FAB_ID} .qh-fab-spine {
  position: relative;
  flex: 0 0 9px;
  border-radius: 4px 0 0 4px;
  background: linear-gradient(90deg, #1d1009 0%, #3a2316 55%, #1d1009 100%);
  border-right: 1px solid rgba(207, 161, 84, 0.28);
}
#${FAB_ID} .qh-fab-spine::after {
  content: "";
  position: absolute;
  top: 5px;
  bottom: 5px;
  left: 4px;
  width: 0;
  border-left: 1px dashed rgba(232, 198, 128, 0.52);
}
#${FAB_ID} .qh-fab-cover {
  position: relative;
  flex: 1 1 auto;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  padding: 4px 4px 4px 2px;
  background:
    radial-gradient(110% 85% at 45% 22%, rgba(236, 208, 139, 0.14) 0%, rgba(236, 208, 139, 0) 68%),
    repeating-linear-gradient(125deg, rgba(255, 240, 210, 0.022) 0 2px, transparent 2px 5px);
}
#${FAB_ID} .qh-fab-cover::before,
#${FAB_ID} .qh-fab-cover::after {
  content: "";
  position: absolute;
  right: 2px;
  width: 6px;
  height: 6px;
  border-right: 1.5px solid rgba(226, 185, 106, 0.72);
}
#${FAB_ID} .qh-fab-cover::before {
  top: 2px;
  border-top: 1.5px solid rgba(226, 185, 106, 0.72);
  border-top-right-radius: 4px;
}
#${FAB_ID} .qh-fab-cover::after {
  bottom: 2px;
  border-bottom: 1.5px solid rgba(226, 185, 106, 0.72);
  border-bottom-right-radius: 4px;
}
#${FAB_ID} .qh-fab-pages {
  position: relative;
  flex: 0 0 4px;
  margin: 3px 1px 3px 0;
  border-radius: 0 4px 4px 0;
  background: repeating-linear-gradient(
    90deg,
    #efe3c8 0 1px,
    #d5c098 1px 2px
  );
  box-shadow: -1px 0 1px rgba(24, 13, 6, 0.45);
}
#${FAB_ID} .qh-fab-clasp {
  display: block;
  width: 24px;
  height: 24px;
  flex-shrink: 0;
  filter: drop-shadow(0 1px 2px rgba(10, 5, 2, 0.72));
}
#${FAB_ID} .qh-fab-title {
  font-family: "PingFang SC", "Microsoft YaHei", "Songti SC", serif;
  font-size: 9.5px;
  font-weight: 700;
  line-height: 1;
  letter-spacing: 0.14em;
  text-indent: 0.14em;
  color: #f3d99c;
  text-shadow: 0 1px 1px rgba(12, 6, 3, 0.9);
}

/* ==================== 2. 书页抽拉线索条（紧贴书本内侧抽出，三角钮原地不动） ==================== */
#${FAB_ID} .qh-fab-drawer {
  position: absolute;
  top: 50%;
  z-index: 2;
  transform: translateY(-50%);
  display: inline-flex;
  align-items: stretch;
  height: 50px;
  box-sizing: border-box;
  background: linear-gradient(158deg, #4b301f 0%, #341f13 56%, #21120a 100%);
  border: 1px solid rgba(207, 161, 84, 0.56);
  box-shadow:
    0 6px 16px rgba(14, 8, 4, 0.5),
    0 2px 5px rgba(14, 8, 4, 0.36),
    0 1px 0 rgba(244, 214, 152, 0.2) inset;
  color: #f6e7c4;
  font-family: "PingFang SC", "Microsoft YaHei", "Songti SC", sans-serif;
  touch-action: none;
  -webkit-touch-callout: none;
  transition: height 240ms cubic-bezier(0.22, 1, 0.36, 1), border-color 180ms ease, box-shadow 180ms ease;
}
#${FAB_ID} .qh-fab-drawer[hidden] {
  display: none !important;
}
#${FAB_ID}:not(.is-bar-mode) .qh-fab-drawer {
  height: 38px;
}
#${FAB_ID}.is-dock-left .qh-fab-drawer {
  left: calc(100% - 3px);
  flex-direction: row;
  padding-left: 3px;
  border-left: 0;
  border-radius: 0 9px 9px 0;
}
#${FAB_ID}.is-dock-right .qh-fab-drawer {
  right: calc(100% - 3px);
  flex-direction: row-reverse;
  padding-right: 3px;
  border-right: 0;
  border-radius: 9px 0 0 9px;
}
#${FAB_ID} .qh-fab-drawer:hover {
  border-color: rgba(236, 208, 139, 0.78);
}

/* 原地展开/收回三角钮：始终紧贴小书本边缘，点开后鼠标不动即可立刻再点收回 */
#${FAB_ID} .qh-fab-toggle {
  position: relative;
  flex: 0 0 22px;
  width: 22px;
  height: 100%;
  padding: 0;
  margin: 0;
  border: 0;
  background: transparent;
  color: #f3d99c;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  touch-action: none;
  -webkit-touch-callout: none;
  transition: background 140ms ease, color 140ms ease;
}
#${FAB_ID} .qh-fab-toggle:hover {
  background: rgba(236, 208, 139, 0.16);
  color: #fff3d2;
}
#${FAB_ID} .qh-fab-toggle:focus-visible {
  outline: 2px solid #ecd08b;
  outline-offset: -2px;
}
#${FAB_ID} .qh-fab-tri {
  display: block;
  width: 8px;
  height: 10px;
  flex-shrink: 0;
  transform-origin: center;
  transition: transform 260ms cubic-bezier(0.22, 1, 0.36, 1);
  filter: drop-shadow(0 1px 1px rgba(10, 5, 2, 0.65));
}
#${FAB_ID}.is-dock-left .qh-fab-tri {
  transform: rotate(0deg);
}
#${FAB_ID}.is-dock-left.is-bar-mode .qh-fab-tri {
  transform: rotate(180deg);
}
#${FAB_ID}.is-dock-right .qh-fab-tri {
  transform: rotate(180deg);
}
#${FAB_ID}.is-dock-right.is-bar-mode .qh-fab-tri {
  transform: rotate(0deg);
}
#${FAB_ID} .qh-fab-toggle::after {
  content: "";
  position: absolute;
  top: 11px;
  bottom: 11px;
  width: 1px;
  background: linear-gradient(180deg, transparent 0%, rgba(215, 168, 86, 0.45) 50%, transparent 100%);
  opacity: 0;
  pointer-events: none;
  transition: opacity 200ms ease;
}
#${FAB_ID}.is-dock-left .qh-fab-toggle::after {
  right: 0;
}
#${FAB_ID}.is-dock-right .qh-fab-toggle::after {
  left: 0;
}
#${FAB_ID}.is-bar-mode .qh-fab-toggle::after {
  opacity: 1;
}

/* 从书页内侧丝滑抽出的线索轨道（定宽裁剪防拉伸，并按当前视口剩余空间夹紧） */
#${FAB_ID} .qh-fab-tray {
  flex: 0 0 auto;
  width: 0;
  max-width: 0;
  overflow: hidden;
  display: inline-flex;
  align-items: center;
  opacity: 0;
  pointer-events: none;
  transition:
    width 280ms cubic-bezier(0.22, 1, 0.36, 1),
    max-width 280ms cubic-bezier(0.22, 1, 0.36, 1),
    opacity 180ms ease;
}
#${FAB_ID}.is-bar-mode .qh-fab-tray {
  width: min(${TRAY_W_DESKTOP}px, var(--qh-tray-max-w, ${TRAY_W_DESKTOP}px));
  max-width: min(${TRAY_W_DESKTOP}px, var(--qh-tray-max-w, ${TRAY_W_DESKTOP}px));
  opacity: 1;
  pointer-events: auto;
}
@media (max-width: 480px) {
  #${FAB_ID}.is-bar-mode .qh-fab-tray {
    width: min(${TRAY_W_MOBILE}px, var(--qh-tray-max-w, ${TRAY_W_MOBILE}px));
    max-width: min(${TRAY_W_MOBILE}px, var(--qh-tray-max-w, ${TRAY_W_MOBILE}px));
  }
}
#${FAB_ID} .qh-fab-tray-inner {
  display: flex;
  align-items: center;
  width: 100%;
  min-width: 0;
  height: 100%;
  padding: 0 3px 0 4px;
  box-sizing: border-box;
  gap: 2px;
  transition: transform 280ms cubic-bezier(0.22, 1, 0.36, 1);
}
#${FAB_ID}.is-dock-right .qh-fab-tray-inner {
  flex-direction: row-reverse;
  padding: 0 4px 0 3px;
}
#${FAB_ID}.is-dock-left:not(.is-bar-mode) .qh-fab-tray-inner {
  transform: translateX(-18px);
}
#${FAB_ID}.is-dock-right:not(.is-bar-mode) .qh-fab-tray-inner {
  transform: translateX(18px);
}
#${FAB_ID}.is-bar-mode .qh-fab-tray-inner {
  transform: translateX(0);
}

#${FAB_ID} .qh-fab-clue-btn {
  flex: 1 1 auto;
  min-width: 0;
  height: 44px;
  padding: 0 7px;
  margin: 0;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: #f6e7c4;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  justify-content: center;
  gap: 0;
  text-align: left;
  cursor: pointer;
  touch-action: none;
  -webkit-touch-callout: none;
  transition: background 140ms ease;
}
#${FAB_ID} .qh-fab-clue-btn:hover {
  background: rgba(236, 208, 139, 0.14);
}
#${FAB_ID} .qh-fab-clue-btn:active {
  background: rgba(236, 208, 139, 0.22);
}
#${FAB_ID} .qh-fab-clue-title {
  width: 100%;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12px;
  font-weight: 700;
  line-height: 1.25;
  letter-spacing: 0.02em;
  color: #faf0d8;
  text-shadow: 0 1px 1px rgba(10, 5, 2, 0.72);
}
#${FAB_ID} .qh-fab-clue-divider {
  width: 100%;
  height: 1px;
  margin: 3px 0;
  background: linear-gradient(90deg, rgba(224, 180, 102, 0.48) 0%, rgba(224, 180, 102, 0.2) 72%, transparent 100%);
  pointer-events: none;
  flex-shrink: 0;
}
#${FAB_ID} .qh-fab-clue-sub {
  width: 100%;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 10.5px;
  font-weight: 600;
  line-height: 1.25;
  letter-spacing: 0.01em;
  color: #e9c278;
  transition: color 180ms ease;
}
#${FAB_ID} .qh-fab-clue-sub.is-ready {
  color: #8fd9c8;
}
#${FAB_ID} .qh-fab-clue-sub.is-flash {
  color: #fff3c4;
  text-shadow: 0 0 8px rgba(246, 206, 114, 0.55);
}
#${FAB_ID}.is-bar-flash .qh-fab-drawer {
  border-color: rgba(246, 208, 122, 0.9);
  box-shadow:
    0 6px 18px rgba(14, 8, 4, 0.54),
    0 0 12px rgba(238, 194, 102, 0.32),
    0 1px 0 rgba(255, 240, 198, 0.34) inset;
}

/* 远端多任务下拉菜单触发钮（仅存在 >= 2 个有线索任务时显示） */
#${FAB_ID} .qh-fab-menu-btn {
  position: relative;
  flex: 0 0 24px;
  width: 24px;
  height: 36px;
  padding: 0;
  margin: 0;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: rgba(243, 217, 156, 0.85);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: background 140ms ease, color 140ms ease;
}
#${FAB_ID} .qh-fab-menu-btn[hidden] {
  display: none !important;
}
#${FAB_ID} .qh-fab-menu-btn:hover,
#${FAB_ID}.is-menu-open .qh-fab-menu-btn {
  background: rgba(236, 208, 139, 0.18);
  color: #fff3d2;
}
#${FAB_ID} .qh-fab-menu-caret {
  display: block;
  width: 9px;
  height: 7px;
  transition: transform 200ms cubic-bezier(0.22, 1, 0.36, 1);
}
#${FAB_ID}.is-menu-open .qh-fab-menu-caret {
  transform: rotate(180deg);
}

/* 多任务下拉菜单浮层 */
#${FAB_ID} .qh-fab-menu {
  position: absolute;
  z-index: 6;
  width: min(204px, var(--qh-menu-max-w, 204px));
  max-height: 216px;
  overflow-y: auto;
  overscroll-behavior: contain;
  touch-action: pan-y;
  padding: 4px;
  box-sizing: border-box;
  border-radius: 10px;
  background: linear-gradient(162deg, #432a1b 0%, #2b190f 100%);
  border: 1px solid rgba(207, 161, 84, 0.62);
  box-shadow:
    0 10px 26px rgba(10, 5, 2, 0.62),
    0 2px 6px rgba(10, 5, 2, 0.44),
    0 1px 0 rgba(244, 214, 152, 0.2) inset;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
#${FAB_ID} .qh-fab-menu[hidden] {
  display: none !important;
}
#${FAB_ID}:not(.is-dock-bottom) .qh-fab-menu {
  top: calc(100% + 6px);
}
#${FAB_ID}.is-dock-bottom .qh-fab-menu {
  bottom: calc(100% + 6px);
}
#${FAB_ID}.is-dock-left .qh-fab-menu {
  left: 0;
}
#${FAB_ID}.is-dock-right .qh-fab-menu {
  right: 0;
}
#${FAB_ID} .qh-fab-menu-item {
  width: 100%;
  min-height: 30px;
  padding: 5px 8px;
  margin: 0;
  border: 1px solid transparent;
  border-radius: 7px;
  background: transparent;
  color: #f3e2be;
  font-family: "PingFang SC", "Microsoft YaHei", "Songti SC", sans-serif;
  font-size: 12px;
  font-weight: 500;
  line-height: 1.25;
  display: flex;
  align-items: center;
  gap: 6px;
  text-align: left;
  cursor: pointer;
  touch-action: pan-y;
  transition: background 120ms ease, border-color 120ms ease;
}
#${FAB_ID} .qh-fab-menu-item:hover {
  background: rgba(236, 208, 139, 0.14);
}
#${FAB_ID} .qh-fab-menu-item.is-active {
  background: rgba(236, 208, 139, 0.2);
  border-color: rgba(236, 208, 139, 0.44);
  color: #fff4d6;
  font-weight: 700;
}
#${FAB_ID} .qh-fab-menu-dot {
  flex: 0 0 6px;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: rgba(236, 208, 139, 0.28);
}
#${FAB_ID} .qh-fab-menu-item.is-active .qh-fab-menu-dot {
  background: #f0c975;
  box-shadow: 0 0 6px rgba(240, 201, 117, 0.65);
}
#${FAB_ID} .qh-fab-menu-item-title {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
#${FAB_ID} .qh-fab-menu-item-count {
  flex: 0 0 auto;
  min-width: 17px;
  height: 17px;
  padding: 0 4px;
  box-sizing: border-box;
  border-radius: 999px;
  background: rgba(226, 179, 92, 0.2);
  border: 1px solid rgba(236, 208, 139, 0.36);
  color: #f4d898;
  font-size: 10.5px;
  font-weight: 700;
  line-height: 15px;
  text-align: center;
}

#${FAB_ID} .qh-fab-menu-item-count.is-ready {
  background: rgba(74, 168, 148, 0.24);
  border-color: rgba(134, 214, 196, 0.48);
  color: #9de2d2;
}

/* ==================== 3. 带小尖角的漫画对话气泡（仅收起/极简书本态弹出，数秒自动淡出） ==================== */
#${FAB_ID} .qh-fab-bubble {
  position: absolute;
  z-index: 5;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  max-width: var(--qh-bubble-max-w, min(230px, calc(100vw - 24px)));
  padding: 7px 12px;
  margin: 0;
  border-radius: 14px;
  background: linear-gradient(160deg, #fcf5e3 0%, #f1e1bc 100%);
  border: 1.5px solid rgba(154, 108, 42, 0.78);
  box-shadow:
    0 7px 20px rgba(18, 10, 4, 0.38),
    0 2px 4px rgba(18, 10, 4, 0.24),
    0 1px 0 rgba(255, 253, 244, 0.88) inset;
  color: #3a210f;
  font-family: "PingFang SC", "Microsoft YaHei", "Songti SC", sans-serif;
  font-size: 12px;
  font-weight: 700;
  line-height: 1.3;
  white-space: nowrap;
  cursor: pointer;
  overflow: visible;
  opacity: 0;
  pointer-events: none;
  transition: opacity 220ms ease, transform 240ms cubic-bezier(0.22, 1, 0.36, 1);
}
#${FAB_ID} .qh-fab-bubble::after {
  content: "";
  position: absolute;
  top: 50%;
  width: 9px;
  height: 9px;
  background: #f4e6c6;
  border: 1.5px solid rgba(154, 108, 42, 0.78);
  pointer-events: none;
}
#${FAB_ID} .qh-fab-bubble[hidden] {
  display: none !important;
}
#${FAB_ID} .qh-fab-bubble.is-visible {
  opacity: 1;
  pointer-events: auto;
}
#${FAB_ID} .qh-fab-bubble:hover {
  border-color: rgba(182, 128, 46, 0.94);
  filter: brightness(1.02);
}
#${FAB_ID} .qh-fab-bubble-icon {
  flex: 0 0 auto;
  color: #b4771f;
  font-size: 11px;
  line-height: 1;
}
#${FAB_ID} .qh-fab-bubble-text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* 对话气泡贴在书本内侧，小尖角尾巴稳稳指向书本 */
#${FAB_ID}.is-dock-right .qh-fab-bubble {
  right: calc(100% + 13px);
  top: 50%;
  transform: translate(6px, -50%) scale(0.95);
}
#${FAB_ID}.has-drawer.is-dock-right .qh-fab-bubble {
  right: calc(100% + 31px);
}
#${FAB_ID}.is-dock-right .qh-fab-bubble::after {
  right: -5.5px;
  border-left: 0;
  border-bottom: 0;
  transform: translateY(-50%) rotate(45deg);
}
#${FAB_ID}.is-dock-right .qh-fab-bubble.is-visible {
  transform: translate(0, -50%) scale(1);
}
#${FAB_ID}.is-dock-left .qh-fab-bubble {
  left: calc(100% + 13px);
  top: 50%;
  transform: translate(-6px, -50%) scale(0.95);
}
#${FAB_ID}.has-drawer.is-dock-left .qh-fab-bubble {
  left: calc(100% + 31px);
}
#${FAB_ID}.is-dock-left .qh-fab-bubble::after {
  left: -5.5px;
  border-top: 0;
  border-right: 0;
  transform: translateY(-50%) rotate(45deg);
}
#${FAB_ID}.is-dock-left .qh-fab-bubble.is-visible {
  transform: translate(0, -50%) scale(1);
}

/* ==================== 4. 非线索通用未读点与暗色/降动效适配 ==================== */
#${FAB_ID} .qh-fab-unread-dot {
  position: absolute;
  top: -4px;
  right: -4px;
  z-index: 4;
  width: 11px;
  height: 11px;
  border-radius: 50%;
  background: radial-gradient(circle at 35% 32%, #ff8a75 0%, #ef3b2d 52%, #b51b12 100%);
  border: 1.5px solid #fff3d6;
  box-shadow:
    0 0 0 1px rgba(42, 16, 10, 0.55),
    0 0 8px rgba(244, 72, 54, 0.82);
  pointer-events: none;
  opacity: 0;
  transform: scale(0.4);
  transition: opacity 180ms ease, transform 220ms cubic-bezier(0.22, 1, 0.36, 1);
}
#${FAB_ID}.has-unread .qh-fab-unread-dot {
  opacity: 1;
  transform: scale(1);
}
#${FAB_ID}.has-unread .qh-fab-book {
  border-color: rgba(242, 152, 108, 0.8);
  box-shadow:
    0 7px 18px rgba(14, 8, 4, 0.56),
    0 0 10px rgba(239, 59, 45, 0.28),
    1px 1px 0 rgba(244, 214, 152, 0.26) inset,
    -2px 0 3px rgba(12, 6, 3, 0.45) inset;
}

#${FAB_ID}.is-theme-dark .qh-fab-book,
#${FAB_ID}.is-theme-dark .qh-fab-drawer,
#${FAB_ID}.is-theme-dark .qh-fab-menu {
  background: linear-gradient(155deg, #27201a 0%, #181310 54%, #0c0907 100%);
  border-color: rgba(201, 157, 86, 0.48);
  box-shadow:
    0 8px 20px rgba(0, 0, 0, 0.72),
    0 2px 6px rgba(0, 0, 0, 0.55),
    1px 1px 0 rgba(231, 201, 138, 0.16) inset;
}
#${FAB_ID}.is-theme-dark .qh-fab-spine {
  background: linear-gradient(90deg, #0b0806 0%, #201a15 55%, #0b0806 100%);
  border-right-color: rgba(201, 157, 86, 0.24);
}
#${FAB_ID}.is-theme-dark .qh-fab-pages {
  background: repeating-linear-gradient(
    90deg,
    #4c4338 0 1px,
    #312b24 1px 2px
  );
}
#${FAB_ID}.is-theme-dark .qh-fab-bubble {
  background: linear-gradient(160deg, #2e231a 0%, #1d1610 100%);
  border-color: rgba(218, 174, 96, 0.72);
  color: #f6e6c2;
  box-shadow:
    0 8px 22px rgba(0, 0, 0, 0.7),
    0 1px 0 rgba(240, 208, 142, 0.18) inset;
}
#${FAB_ID}.is-theme-dark .qh-fab-bubble::after {
  background: #241b14;
  border-color: rgba(218, 174, 96, 0.72);
}
#${FAB_ID}.is-theme-dark .qh-fab-bubble-icon {
  color: #e6ba65;
}

@media (prefers-reduced-motion: reduce) {
  #${FAB_ID},
  #${FAB_ID} .qh-fab-book,
  #${FAB_ID} .qh-fab-drawer,
  #${FAB_ID} .qh-fab-tray,
  #${FAB_ID} .qh-fab-tray-inner,
  #${FAB_ID} .qh-fab-tri,
  #${FAB_ID} .qh-fab-menu-caret,
  #${FAB_ID} .qh-fab-unread-dot,
  #${FAB_ID} .qh-fab-bubble {
    transition: none;
  }
}
#${FAB_ID}.is-no-motion,
#${FAB_ID}.is-no-motion .qh-fab-book,
#${FAB_ID}.is-no-motion .qh-fab-drawer,
#${FAB_ID}.is-no-motion .qh-fab-tray,
#${FAB_ID}.is-no-motion .qh-fab-tray-inner,
#${FAB_ID}.is-no-motion .qh-fab-tri,
#${FAB_ID}.is-no-motion .qh-fab-menu-caret,
#${FAB_ID}.is-no-motion .qh-fab-unread-dot,
#${FAB_ID}.is-no-motion .qh-fab-bubble {
  transition: none !important;
}
`;

function compassSvgMarkup() {
  return (
    `<svg class="qh-fab-clasp" viewBox="0 0 26 26" width="24" height="24" xmlns="http://www.w3.org/2000/svg">` +
    `<defs>` +
    `<linearGradient id="qh-fab-brass" x1="0%" y1="0%" x2="100%" y2="100%">` +
    `<stop offset="0%" stop-color="#fff0c2" />` +
    `<stop offset="48%" stop-color="#d7a44e" />` +
    `<stop offset="100%" stop-color="#8b5d21" />` +
    `</linearGradient>` +
    `<linearGradient id="qh-fab-teal" x1="0%" y1="0%" x2="100%" y2="100%">` +
    `<stop offset="0%" stop-color="#5ec2c6" />` +
    `<stop offset="100%" stop-color="#1d6b73" />` +
    `</linearGradient>` +
    `</defs>` +
    `<circle cx="13" cy="13" r="10.2" fill="rgba(26, 15, 9, 0.65)" stroke="url(#qh-fab-brass)" stroke-width="1.4" />` +
    `<circle cx="13" cy="13" r="7.2" fill="none" stroke="rgba(236, 208, 139, 0.45)" stroke-width="0.7" stroke-dasharray="1.8 1.8" />` +
    `<polygon points="13,3.6 15.2,11 13,13 10.8,11" fill="url(#qh-fab-brass)" />` +
    `<polygon points="13,22.4 15.2,15 13,13 10.8,15" fill="url(#qh-fab-teal)" />` +
    `<polygon points="4,13 11,11.1 13,13 11,14.9" fill="#e6c37d" opacity="0.82" />` +
    `<polygon points="22,13 15,11.1 13,13 15,14.9" fill="#e6c37d" opacity="0.82" />` +
    `<circle cx="13" cy="13" r="1.8" fill="#2c190f" stroke="#fff0c2" stroke-width="0.9" />` +
    `</svg>`
  );
}

const BOOK_TRIGGER_HTML =
  `<span class="qh-fab-unread-dot" aria-hidden="true"></span>` +
  `<span class="qh-fab-book" aria-hidden="true">` +
  `<span class="qh-fab-spine"></span>` +
  `<span class="qh-fab-cover">` +
  compassSvgMarkup() +
  `<span class="qh-fab-title">任务</span>` +
  `</span>` +
  `<span class="qh-fab-pages"></span>` +
  `</span>`;

/** 标准实心圆角三角 SVG（默认朝右，配合 CSS 旋转随贴边/展开态切换方向）。 */
const TRIANGLE_SVG_HTML =
  `<svg class="qh-fab-tri" viewBox="0 0 10 12" width="8" height="10" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">` +
  `<path d="M2.2 1.6 L8.4 6 L2.2 10.4 Z" fill="currentColor" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round" />` +
  `</svg>`;

/** 下拉切换小箭头 SVG。 */
const MENU_CARET_SVG_HTML =
  `<svg class="qh-fab-menu-caret" viewBox="0 0 10 7" width="9" height="7" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">` +
  `<path d="M1.4 1.5 L5 5.4 L8.6 1.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />` +
  `</svg>`;

function clamp(n, min, max) {
  return Math.max(min, Math.min(max, n));
}

function loadSavedPos(win) {
  try {
    const raw = win.localStorage && win.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { xRatio: 1, yRatio: DEFAULT_Y_RATIO };
    const parsed = JSON.parse(raw);
    const yRatio = typeof parsed?.yRatio === 'number' && Number.isFinite(parsed.yRatio)
      ? clamp(parsed.yRatio, 0, 1)
      : DEFAULT_Y_RATIO;
    if (typeof parsed?.xRatio === 'number' && Number.isFinite(parsed.xRatio)) {
      return { xRatio: clamp(parsed.xRatio, 0, 1), yRatio };
    }
    return { xRatio: parsed && parsed.side === 'left' ? 0 : 1, yRatio };
  } catch {
    return { xRatio: 1, yRatio: DEFAULT_Y_RATIO };
  }
}

function savePos(win, pos) {
  try {
    win.localStorage?.setItem(STORAGE_KEY, JSON.stringify(pos));
  } catch {
    /* 忽略 */
  }
}

function loadCollapsedPref(win) {
  try {
    return win.localStorage?.getItem(COLLAPSED_KEY) === '1';
  } catch {
    return false;
  }
}

function saveCollapsedPref(win, collapsed) {
  try {
    win.localStorage?.setItem(COLLAPSED_KEY, collapsed ? '1' : '0');
  } catch {
    /* 忽略 */
  }
}

function findActionFromNode(node, stopNode) {
  let cur = node;
  while (cur && cur !== stopNode) {
    const act = typeof cur.getAttribute === 'function' ? cur.getAttribute('data-qh-action') : null;
    if (act) return act;
    cur = cur.parentElement || cur.parentNode;
  }
  return '';
}

function isInsideNode(node, ancestor) {
  let cur = node;
  while (cur) {
    if (cur === ancestor) return true;
    cur = cur.parentElement || cur.parentNode;
  }
  return false;
}

function setNodeHidden(node, hidden) {
  if (!node) return;
  node.hidden = !!hidden;
  if (typeof node.setAttribute === 'function' && typeof node.removeAttribute === 'function') {
    if (hidden) node.setAttribute('hidden', '');
    else node.removeAttribute('hidden');
  }
}

function setCssVar(node, name, value) {
  if (!node || !node.style) return;
  if (typeof node.style.setProperty === 'function') {
    node.style.setProperty(name, value);
  } else {
    node.style[name] = value;
  }
}

/** 按行动笔记成果与条数生成第二行极简副标题（素纸只报备忘条数，落章后突出成果，去催促感）。 */
function formatClueStatusSummary(q) {
  const total = Number(q?.noteCount) || 0;
  const c = q?.noteCounts && typeof q.noteCounts === 'object' ? q.noteCounts : null;
  if (!c) {
    return { text: `共 ${total} 条备忘`, ready: false };
  }
  const memo = Number(c.memo ?? c.pending ?? ((Number(c.pendingVerify) || 0) + (Number(c.pendingPrep) || 0))) || 0;
  const verified = Number(c.verified) || 0;
  const prepared = Number(c.prepared) || 0;
  const refuted = Number(c.refuted) || 0;
  const stamped = verified + prepared + refuted;
  if (stamped === 0) {
    return { text: `共 ${total} 条备忘`, ready: false };
  }
  const parts = [];
  if (verified > 0) parts.push(`已核实 ${verified}`);
  if (prepared > 0) parts.push(`已准备 ${prepared}`);
  if (refuted > 0 && parts.length < 2) parts.push(`已推翻 ${refuted}`);
  if (memo > 0) {
    return { text: `${parts.join(' · ')} · 共 ${total} 条`, ready: false };
  }
  return { text: `✓ ${parts.join(' · ')}`, ready: true };
}

export function mountFab(doc, win, { onOpen, onOpenNotes, quickBarEnabled: initQuickBar = true, clueNotifyEnabled: initClueNotify = true } = {}) {
  if (!doc || !doc.body || !doc.head) {
    return {
      setHidden() {},
      setUnread() {},
      setMotionEnabled() {},
      setTheme() {},
      setQuickBarEnabled() {},
      setClueNotifyEnabled() {},
      setClueQuests() {},
      showClueBubble() {},
      clearClueBubble() {},
      destroy() {},
    };
  }

  doc.getElementById(FAB_ID)?.remove();
  doc.getElementById(FAB_STYLE_ID)?.remove();

  const style = doc.createElement('style');
  style.id = FAB_STYLE_ID;
  style.textContent = FAB_CSS;
  doc.head.append(style);

  const btn = doc.createElement('div');
  btn.id = FAB_ID;
  btn.className = 'qh-fab-shell is-dock-right';
  btn.setAttribute('role', 'region');
  btn.setAttribute('aria-label', '冒险手记与线索快捷导航');

  // 轻量线索提示气泡（收起/展开态共用）
  const bubbleBtn = doc.createElement('button');
  bubbleBtn.type = 'button';
  bubbleBtn.className = 'qh-fab-bubble';
  bubbleBtn.setAttribute('data-qh-action', 'bubble');
  bubbleBtn.setAttribute('aria-live', 'polite');
  bubbleBtn.setAttribute('title', '点击查看该任务的行动笔记');
  setNodeHidden(bubbleBtn, true);

  const bubbleIcon = doc.createElement('span');
  bubbleIcon.className = 'qh-fab-bubble-icon';
  bubbleIcon.setAttribute('aria-hidden', 'true');
  bubbleIcon.textContent = '✦';

  const bubbleText = doc.createElement('span');
  bubbleText.className = 'qh-fab-bubble-text';
  bubbleBtn.append(bubbleIcon, bubbleText);

  // 1. 常驻微缩牛皮书本（展开线索条时始终保留在原地，不隐藏、不跳位）
  const bookBtn = doc.createElement('button');
  bookBtn.type = 'button';
  bookBtn.className = 'qh-fab-book-trigger';
  bookBtn.setAttribute('data-qh-action', 'book');
  bookBtn.setAttribute('aria-label', '打开冒险手记与任务情报板');
  bookBtn.setAttribute('title', '冒险手记 · 任务情报（点击打开，按住可拖动）');
  bookBtn.innerHTML = BOOK_TRIGGER_HTML;

  // 2. 书页内侧抽拉条：紧贴书本边缘的三角开关钮（原地不动）+ 从书页滑出的线索区 + 远端多任务下拉菜单
  const drawerWrap = doc.createElement('div');
  drawerWrap.className = 'qh-fab-drawer';
  setNodeHidden(drawerWrap, true);

  const toggleBtn = doc.createElement('button');
  toggleBtn.type = 'button';
  toggleBtn.className = 'qh-fab-toggle';
  toggleBtn.setAttribute('data-qh-action', 'toggle');
  toggleBtn.setAttribute('aria-expanded', 'false');
  toggleBtn.setAttribute('aria-label', '展开任务线索快捷栏');
  toggleBtn.setAttribute('title', '展开任务线索快捷栏');
  toggleBtn.innerHTML = TRIANGLE_SVG_HTML;

  const trayWrap = doc.createElement('div');
  trayWrap.className = 'qh-fab-tray';
  trayWrap.setAttribute('aria-hidden', 'true');

  const trayInner = doc.createElement('div');
  trayInner.className = 'qh-fab-tray-inner';

  const clueBtn = doc.createElement('button');
  clueBtn.type = 'button';
  clueBtn.className = 'qh-fab-clue-btn';
  clueBtn.setAttribute('data-qh-action', 'clue');
  clueBtn.setAttribute('title', '点击直接打开该任务的行动笔记');

  const clueTitleEl = doc.createElement('span');
  clueTitleEl.className = 'qh-fab-clue-title';
  const clueDividerEl = doc.createElement('span');
  clueDividerEl.className = 'qh-fab-clue-divider';
  clueDividerEl.setAttribute('aria-hidden', 'true');
  const clueSubEl = doc.createElement('span');
  clueSubEl.className = 'qh-fab-clue-sub';
  clueBtn.append(clueTitleEl, clueDividerEl, clueSubEl);

  const menuBtn = doc.createElement('button');
  menuBtn.type = 'button';
  menuBtn.className = 'qh-fab-menu-btn';
  menuBtn.setAttribute('data-qh-action', 'menu');
  menuBtn.setAttribute('aria-haspopup', 'listbox');
  menuBtn.setAttribute('aria-expanded', 'false');
  menuBtn.setAttribute('aria-label', '选择其他有线索的任务');
  menuBtn.setAttribute('title', '切换有线索的任务');
  menuBtn.innerHTML = MENU_CARET_SVG_HTML;
  setNodeHidden(menuBtn, true);

  const menuEl = doc.createElement('div');
  menuEl.className = 'qh-fab-menu';
  menuEl.setAttribute('role', 'listbox');
  menuEl.setAttribute('aria-label', '有线索的任务列表');
  setNodeHidden(menuEl, true);

  trayInner.append(clueBtn, menuBtn);
  trayWrap.append(trayInner);
  drawerWrap.append(toggleBtn, trayWrap, menuEl);

  btn.append(bubbleBtn, bookBtn, drawerWrap);

  let saved = loadSavedPos(win);
  let userCollapsed = loadCollapsedPref(win);
  let quickBarEnabled = initQuickBar !== false;
  let clueNotifyEnabled = initClueNotify !== false;
  let clueQuests = [];
  let selectedIdx = 0;
  let menuOpen = false;
  let bubbleTarget = { questKey: '', notesKey: '' };
  let bubbleHideTimer = 0;
  let bubbleFadeTimer = 0;
  let barFlashText = '';
  let barFlashTimer = 0;
  let isHidden = false;
  let curX = 0;
  let curY = 0;

  const setTimer = typeof win.setTimeout === 'function' ? win.setTimeout.bind(win) : setTimeout;
  const clearTimer = typeof win.clearTimeout === 'function' ? win.clearTimeout.bind(win) : clearTimeout;

  const hasDrawer = () => quickBarEnabled && clueQuests.length > 0;
  const isBarVisible = () => hasDrawer() && !userCollapsed;

  const bounds = () => {
    const vv = win.visualViewport;
    const rawW = (vv && Number.isFinite(vv.width) && vv.width > 0)
      ? vv.width
      : (win.innerWidth || doc.documentElement.clientWidth || 360);
    const rawH = (vv && Number.isFinite(vv.height) && vv.height > 0)
      ? vv.height
      : (win.innerHeight || doc.documentElement.clientHeight || 640);
    const hasVvOffset = !!(
      vv
      && (
        (Number.isFinite(vv.scale) && Math.abs(vv.scale - 1) > 0.02)
        || Math.abs(vv.offsetLeft || 0) > 2
        || Math.abs(vv.offsetTop || 0) > 2
      )
    );
    const offX = hasVvOffset ? Math.round(vv.offsetLeft || 0) : 0;
    const offY = hasVvOffset ? Math.round(vv.offsetTop || 0) : 0;
    const vw = Math.max(FAB_W + EDGE_MARGIN * 2, rawW);
    const vh = Math.max(FAB_H + TOP_SAFE + BOTTOM_SAFE, rawH);
    const minX = offX + EDGE_MARGIN;
    const maxX = Math.max(minX, offX + vw - FAB_W - EDGE_MARGIN);
    const minY = offY + Math.min(TOP_SAFE, Math.max(EDGE_MARGIN, vh - FAB_H - EDGE_MARGIN));
    const maxY = Math.max(minY, offY + vh - FAB_H - BOTTOM_SAFE);
    return { offX, offY, vw, vh, minX, maxX, minY, maxY };
  };

  /** 按当前坐标与可见视口剩余空间动态夹紧抽屉、下拉菜单与气泡的最大宽度，防止中段停靠或窄屏裁切。 */
  const syncDockAndSpace = (x, y, b) => {
    const dockLeft = (x - b.offX) + FAB_W / 2 <= b.vw / 2;
    const dockTop = (y - b.offY) < 92;
    const dockBottom = (b.offY + b.vh - (y + FAB_H)) < 224;
    btn.classList.toggle('is-dock-left', dockLeft);
    btn.classList.toggle('is-dock-right', !dockLeft);
    btn.classList.toggle('is-dock-top', dockTop);
    btn.classList.toggle('is-dock-bottom', dockBottom);

    const drawerShown = hasDrawer();
    const spaceInward = dockLeft
      ? Math.max(0, b.offX + b.vw - (x + FAB_W) - EDGE_MARGIN)
      : Math.max(0, (x - b.offX) - EDGE_MARGIN);
    const defaultTrayW = b.vw <= 480 ? TRAY_W_MOBILE : TRAY_W_DESKTOP;
    const trayMaxW = Math.max(92, Math.min(defaultTrayW, Math.floor(spaceInward - 22)));
    const menuMaxW = Math.max(128, Math.min(208, Math.floor(spaceInward)));
    const bubbleAvail = spaceInward - (drawerShown ? 31 : 13);
    const bubbleMaxW = Math.max(108, Math.min(230, Math.floor(bubbleAvail)));

    setCssVar(btn, '--qh-tray-max-w', `${trayMaxW}px`);
    setCssVar(btn, '--qh-menu-max-w', `${menuMaxW}px`);
    setCssVar(btn, '--qh-bubble-max-w', `${bubbleMaxW}px`);
  };

  const applyPos = (x, y) => {
    const b = bounds();
    curX = Math.round(x);
    curY = Math.round(y);
    btn.style.transform = `translate3d(${curX}px, ${curY}px, 0)`;
    syncDockAndSpace(curX, curY, b);
  };

  const placeFromSaved = () => {
    const b = bounds();
    const x = b.minX + (b.maxX - b.minX) * saved.xRatio;
    const y = b.minY + (b.maxY - b.minY) * saved.yRatio;
    applyPos(clamp(x, b.minX, b.maxX), clamp(y, b.minY, b.maxY));
  };

  const closeMenu = () => {
    if (!menuOpen) return;
    menuOpen = false;
    btn.classList.remove('is-menu-open');
    menuBtn.setAttribute('aria-expanded', 'false');
    setNodeHidden(menuEl, true);
  };

  const renderMenuItems = () => {
    if (Array.isArray(menuEl.children)) {
      while (menuEl.children.length > 0) {
        menuEl.children[0].remove();
      }
    }
    menuEl.innerHTML = '';
    if (clueQuests.length <= 1) return;

    clueQuests.forEach((q, idx) => {
      const active = idx === selectedIdx;
      const itemBtn = doc.createElement('button');
      itemBtn.type = 'button';
      itemBtn.className = 'qh-fab-menu-item' + (active ? ' is-active' : '');
      itemBtn.setAttribute('role', 'option');
      itemBtn.setAttribute('aria-selected', active ? 'true' : 'false');
      itemBtn.setAttribute('data-qh-action', 'menu-item');
      itemBtn.setAttribute('data-qh-idx', String(idx));
      itemBtn.setAttribute('title', `${q.title}（${q.noteCount} 条行动笔记）`);

      const dot = doc.createElement('span');
      dot.className = 'qh-fab-menu-dot';
      dot.setAttribute('aria-hidden', 'true');

      const titleSpan = doc.createElement('span');
      titleSpan.className = 'qh-fab-menu-item-title';
      titleSpan.textContent = q.title;

      const summary = formatClueStatusSummary(q);
      const countSpan = doc.createElement('span');
      countSpan.className = 'qh-fab-menu-item-count' + (summary.ready ? ' is-ready' : '');
      countSpan.textContent = summary.ready ? '✓' : String(q.noteCount);

      itemBtn.append(dot, titleSpan, countSpan);
      itemBtn.addEventListener('click', (e) => {
        e.stopPropagation?.();
        selectedIdx = idx;
        closeMenu();
        renderModeAndSelection();
      });
      menuEl.append(itemBtn);
    });
  };

  const renderSubLine = (active) => {
    if (!active) {
      clueSubEl.textContent = '';
      clueSubEl.classList.remove('is-ready', 'is-flash');
      btn.classList.remove('is-bar-flash');
      return;
    }
    if (barFlashText) {
      clueSubEl.textContent = `✦ ${barFlashText}`;
      clueSubEl.classList.remove('is-ready');
      clueSubEl.classList.add('is-flash');
      btn.classList.add('is-bar-flash');
      return;
    }
    const summary = formatClueStatusSummary(active);
    clueSubEl.textContent = summary.text;
    clueSubEl.classList.toggle('is-ready', summary.ready);
    clueSubEl.classList.remove('is-flash');
    btn.classList.remove('is-bar-flash');
  };

  const renderModeAndSelection = () => {
    const drawerShown = hasDrawer();
    const barMode = isBarVisible();
    const multi = clueQuests.length > 1;
    if (!barMode || !multi) closeMenu();

    btn.classList.toggle('is-bar-mode', barMode);
    btn.classList.toggle('has-clues', clueQuests.length > 0);
    btn.classList.toggle('has-drawer', drawerShown);
    setNodeHidden(drawerWrap, !drawerShown);
    trayWrap.setAttribute('aria-hidden', barMode ? 'false' : 'true');
    trayWrap.inert = !barMode;
    clueBtn.tabIndex = barMode ? 0 : -1;
    menuBtn.tabIndex = barMode && multi ? 0 : -1;
    toggleBtn.setAttribute('aria-expanded', barMode ? 'true' : 'false');
    toggleBtn.setAttribute('aria-label', barMode ? '收回任务线索快捷栏' : '展开任务线索快捷栏');
    toggleBtn.setAttribute('title', barMode ? '收回线索栏' : '展开线索栏');

    if (drawerShown) {
      if (selectedIdx < 0 || selectedIdx >= clueQuests.length) selectedIdx = 0;
      const active = clueQuests[selectedIdx];
      const title = active.title || '任务线索';
      const count = active.noteCount || 0;
      clueTitleEl.textContent = title;
      renderSubLine(active);
      clueBtn.setAttribute('title', `打开「${title}」的行动笔记（${count} 条）`);
      clueBtn.setAttribute('aria-label', `打开${title}的行动笔记，共${count}条`);
      setNodeHidden(menuBtn, !multi);
      if (menuOpen) renderMenuItems();
    } else {
      clueTitleEl.textContent = '';
      renderSubLine(null);
      setNodeHidden(menuBtn, true);
    }

    syncDockAndSpace(curX, curY, bounds());
  };

  const clearBubbleTimers = () => {
    if (bubbleHideTimer) {
      clearTimer(bubbleHideTimer);
      bubbleHideTimer = 0;
    }
    if (bubbleFadeTimer) {
      clearTimer(bubbleFadeTimer);
      bubbleFadeTimer = 0;
    }
    if (barFlashTimer) {
      clearTimer(barFlashTimer);
      barFlashTimer = 0;
    }
  };

  const clearClueBubble = () => {
    clearBubbleTimers();
    bubbleTarget = { questKey: '', notesKey: '' };
    barFlashText = '';
    bubbleBtn.classList.remove('is-visible');
    setNodeHidden(bubbleBtn, true);
    bubbleText.textContent = '';
    renderSubLine(hasDrawer() ? clueQuests[selectedIdx] : null);
  };

  const showClueBubble = ({ text = '', questKey = '', notesKey = '', durationMs = DEFAULT_BUBBLE_MS } = {}) => {
    const msg = String(text || '').trim();
    if (!msg || destroyed || isHidden || !clueNotifyEnabled) return;
    clearBubbleTimers();
    const ttl = typeof durationMs === 'number' && Number.isFinite(durationMs) && durationMs > 0
      ? durationMs
      : DEFAULT_BUBBLE_MS;

    // 抽屉处于展开态时，直接在第二行原位暖金闪字数秒后切回状态摘要，不额外弹出独立气泡
    if (isBarVisible()) {
      bubbleBtn.classList.remove('is-visible');
      setNodeHidden(bubbleBtn, true);
      bubbleText.textContent = '';
      barFlashText = msg;
      renderSubLine(clueQuests[selectedIdx] || null);
      barFlashTimer = setTimer(() => {
        barFlashTimer = 0;
        if (destroyed) return;
        barFlashText = '';
        renderSubLine(hasDrawer() ? clueQuests[selectedIdx] : null);
      }, ttl);
      return;
    }

    // 抽屉收起态或极简书本态：在书本内侧弹出带小尖角的漫画对话气泡
    barFlashText = '';
    bubbleTarget = {
      questKey: String(questKey || '').trim(),
      notesKey: String(notesKey || '').trim(),
    };
    bubbleText.textContent = msg;
    syncDockAndSpace(curX, curY, bounds());
    setNodeHidden(bubbleBtn, false);
    void bubbleBtn.offsetWidth;
    bubbleBtn.classList.add('is-visible');

    bubbleHideTimer = setTimer(() => {
      bubbleHideTimer = 0;
      if (destroyed) return;
      bubbleBtn.classList.remove('is-visible');
      bubbleFadeTimer = setTimer(() => {
        bubbleFadeTimer = 0;
        if (!destroyed && !bubbleBtn.classList.contains('is-visible')) {
          setNodeHidden(bubbleBtn, true);
          bubbleText.textContent = '';
          bubbleTarget = { questKey: '', notesKey: '' };
        }
      }, 240);
    }, ttl);
  };

  const triggerAction = (action) => {
    if (destroyed) return;
    if (action === 'book' || !action) {
      closeMenu();
      if (typeof onOpen === 'function') onOpen();
      return;
    }
    if (action === 'toggle') {
      if (!hasDrawer()) return;
      closeMenu();
      clearClueBubble();
      userCollapsed = !userCollapsed;
      saveCollapsedPref(win, userCollapsed);
      renderModeAndSelection();
      return;
    }
    if (action === 'menu') {
      if (clueQuests.length <= 1 || !isBarVisible()) return;
      if (menuOpen) {
        closeMenu();
      } else {
        menuOpen = true;
        renderMenuItems();
        syncDockAndSpace(curX, curY, bounds());
        btn.classList.add('is-menu-open');
        menuBtn.setAttribute('aria-expanded', 'true');
        setNodeHidden(menuEl, false);
      }
      return;
    }
    if (action === 'clue') {
      const active = clueQuests[selectedIdx];
      closeMenu();
      clearClueBubble();
      if (active && typeof onOpenNotes === 'function') {
        onOpenNotes({ questKey: active.questKey, notesKey: active.notesKey });
      } else if (typeof onOpen === 'function') {
        onOpen();
      }
      return;
    }
    if (action === 'bubble') {
      const target = { ...bubbleTarget };
      closeMenu();
      clearClueBubble();
      if ((target.questKey || target.notesKey) && typeof onOpenNotes === 'function') {
        onOpenNotes(target);
      } else if (typeof onOpen === 'function') {
        onOpen();
      }
    }
  };

  // 先落位再挂载并在首帧禁用 transition，避免从 (0, 0) 滑入
  btn.style.transition = 'none';
  renderModeAndSelection();
  placeFromSaved();
  doc.body.append(btn);
  void btn.offsetWidth;

  let restoreRaf = 0;
  let restoreTimer = 0;
  let destroyed = false;
  const restoreTransition = () => {
    restoreRaf = 0;
    restoreTimer = 0;
    if (!destroyed && btn.isConnected) btn.style.transition = '';
  };
  if (typeof win.requestAnimationFrame === 'function') {
    restoreRaf = win.requestAnimationFrame(restoreTransition);
  } else {
    restoreTimer = setTimer(restoreTransition, 0);
  }

  let pointerId = null;
  let pointerCapturedOnBtn = false;
  let startClientX = 0;
  let startClientY = 0;
  let originX = 0;
  let originY = 0;
  let dragged = false;
  let suppressDragClickUntil = 0;

  const onPointerMove = (e) => {
    if (e.pointerId !== pointerId) return;
    const dx = e.clientX - startClientX;
    const dy = e.clientY - startClientY;
    if (!dragged && Math.hypot(dx, dy) >= DRAG_THRESHOLD) {
      dragged = true;
      closeMenu();
      btn.classList.add('is-dragging');
      // 仅对非触屏或需要跨元素跟踪的场景向父容器转移捕获；触屏由浏览器隐式捕获在触发节点上，
      // 转移捕获会在旧子节点派发冒泡的 lostpointercapture，因此必须由 gotpointercapture + target===btn 严格把关
      try {
        if (e.pointerType !== 'touch' && typeof btn.setPointerCapture === 'function') {
          btn.setPointerCapture(pointerId);
          pointerCapturedOnBtn = true;
        }
      } catch {
        pointerCapturedOnBtn = false;
      }
    }
    if (!dragged) return;
    const b = bounds();
    applyPos(
      clamp(originX + dx, b.minX, b.maxX),
      clamp(originY + dy, b.offY + EDGE_MARGIN, Math.max(b.offY + EDGE_MARGIN, b.offY + b.vh - FAB_H - EDGE_MARGIN)),
    );
  };

  const finishDrag = (e, cancelled = false) => {
    if (pointerId === null) return;
    if (e && e.pointerId !== undefined && e.pointerId !== pointerId) return;
    const capturedId = pointerId;
    const hadCapture = pointerCapturedOnBtn;
    win.removeEventListener('pointermove', onPointerMove);
    win.removeEventListener('pointerup', onPointerUp);
    win.removeEventListener('pointercancel', onPointerCancel);
    if (hadCapture) {
      try {
        btn.releasePointerCapture(capturedId);
      } catch {
        /* 忽略 */
      }
    }
    const wasDragged = dragged;
    pointerId = null;
    pointerCapturedOnBtn = false;
    dragged = false;
    btn.classList.remove('is-dragging');

    if (wasDragged && !cancelled) {
      suppressDragClickUntil = Date.now() + 260;
      const b = bounds();
      let finalX = clamp(curX, b.minX, b.maxX);
      if (finalX - b.minX <= SNAP_DISTANCE) finalX = b.minX;
      else if (b.maxX - finalX <= SNAP_DISTANCE) finalX = b.maxX;
      const finalY = clamp(curY, b.minY, b.maxY);
      const spanX = Math.max(1, b.maxX - b.minX);
      const spanY = Math.max(1, b.maxY - b.minY);
      saved = {
        xRatio: clamp((finalX - b.minX) / spanX, 0, 1),
        yRatio: clamp((finalY - b.minY) / spanY, 0, 1),
      };
      savePos(win, saved);
      applyPos(finalX, finalY);
    } else if (wasDragged && cancelled) {
      suppressDragClickUntil = Date.now() + 260;
    }
  };

  const onPointerUp = (e) => finishDrag(e, false);
  const onPointerCancel = (e) => finishDrag(e, true);
  const onLostPointerCapture = (e) => {
    // 严格校验 e.target === btn 且确实由 btn 持有捕获，防止触屏子节点隐式捕获转移的冒泡事件误杀拖拽
    if (!dragged || !pointerCapturedOnBtn || e.target !== btn || e.pointerId !== pointerId) return;
    finishDrag(e, true);
  };
  const onWindowBlur = () => {
    if (pointerId !== null) finishDrag(null, true);
  };
  const onVisibilityChange = () => {
    if (doc.hidden && pointerId !== null) finishDrag(null, true);
  };

  const onPointerDown = (e) => {
    if (e.isPrimary === false) return;
    if (e.button !== undefined && e.button !== 0) return;
    const act = findActionFromNode(e.target, btn);
    if (act === 'bubble' || act === 'menu' || act === 'menu-item') {
      return;
    }
    // 若上一轮因滑入 iframe/系统手势丢失 pointerup 导致 pointerId 残留，新主指针到来时自动自愈清理，避免永久拖不动
    if (pointerId !== null) {
      finishDrag(null, true);
    }
    pointerId = e.pointerId;
    pointerCapturedOnBtn = false;
    startClientX = e.clientX;
    startClientY = e.clientY;
    originX = curX;
    originY = curY;
    dragged = false;
    win.addEventListener('pointermove', onPointerMove);
    win.addEventListener('pointerup', onPointerUp);
    win.addEventListener('pointercancel', onPointerCancel);
  };

  // 普通点击统一走标准 click，仅在刚刚完成拖拽时拦截关联误触发，气泡与菜单绝不被拖拽窗口吞掉
  const bindButtonClick = (node, action, { ignoreDragSuppress = false } = {}) => {
    node.addEventListener('click', (e) => {
      if (!ignoreDragSuppress && Date.now() < suppressDragClickUntil) {
        suppressDragClickUntil = 0;
        e.preventDefault?.();
        return;
      }
      e.stopPropagation?.();
      triggerAction(action);
    });
  };
  bindButtonClick(bookBtn, 'book');
  bindButtonClick(toggleBtn, 'toggle');
  bindButtonClick(clueBtn, 'clue');
  bindButtonClick(menuBtn, 'menu', { ignoreDragSuppress: true });
  bindButtonClick(bubbleBtn, 'bubble', { ignoreDragSuppress: true });

  const onKeyDown = (e) => {
    if (e.key === 'Escape' && menuOpen) {
      e.preventDefault?.();
      closeMenu();
      return;
    }
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const act = findActionFromNode(e.target, btn);
    if (act && e.target && e.target !== btn) return;
    e.preventDefault?.();
    triggerAction('book');
  };

  const onDocPointerDown = (e) => {
    if (!menuOpen) return;
    if (!isInsideNode(e.target, drawerWrap)) {
      closeMenu();
    }
  };

  const onDocKeyDown = (e) => {
    if (menuOpen && e.key === 'Escape') {
      closeMenu();
    }
  };

  const onResize = () => {
    if (dragged) return;
    placeFromSaved();
  };

  btn.addEventListener('pointerdown', onPointerDown);
  btn.addEventListener('lostpointercapture', onLostPointerCapture);
  btn.addEventListener('keydown', onKeyDown);
  doc.addEventListener('pointerdown', onDocPointerDown, true);
  doc.addEventListener('keydown', onDocKeyDown);
  doc.addEventListener('visibilitychange', onVisibilityChange);
  win.addEventListener('blur', onWindowBlur);
  win.addEventListener('resize', onResize);
  win.visualViewport?.addEventListener('resize', onResize);
  win.visualViewport?.addEventListener('scroll', onResize);

  return {
    setHidden(hidden) {
      isHidden = !!hidden;
      btn.classList.toggle('is-hidden', isHidden);
      if (isHidden) {
        if (pointerId !== null) finishDrag(null, true);
        closeMenu();
        clearClueBubble();
      }
    },
    setUnread(unread) {
      btn.classList.toggle('has-unread', !!unread);
    },
    setMotionEnabled(enabled) {
      btn.classList.toggle('is-no-motion', !enabled);
    },
    setTheme(theme) {
      btn.classList.toggle('is-theme-dark', theme === 'dark');
    },
    setQuickBarEnabled(enabled) {
      quickBarEnabled = !!enabled;
      if (!quickBarEnabled) closeMenu();
      renderModeAndSelection();
    },
    setClueNotifyEnabled(enabled) {
      clueNotifyEnabled = !!enabled;
      if (!clueNotifyEnabled) clearClueBubble();
    },
    setClueQuests(quests = [], { preferredQuestKey = '', preferredNotesKey = '' } = {}) {
      const prevActive = clueQuests[selectedIdx] || null;
      const list = Array.isArray(quests)
        ? quests
            .filter((q) => q && (q.questKey || q.notesKey) && (q.noteCount || 0) > 0)
            .map((q) => ({
              questKey: String(q.questKey || '').trim(),
              notesKey: String(q.notesKey || '').trim(),
              title: String(q.title || '').trim() || '未命名委托',
              noteCount: Number(q.noteCount) || 0,
              noteCounts: q.noteCounts && typeof q.noteCounts === 'object' ? { ...q.noteCounts } : null,
              accepted: !!q.accepted,
            }))
        : [];
      clueQuests = list;

      let nextIdx = -1;
      const prefQ = String(preferredQuestKey || '').trim();
      const prefN = String(preferredNotesKey || '').trim();
      if (prefQ || prefN) {
        nextIdx = list.findIndex((q) => (prefN && q.notesKey === prefN) || (prefQ && q.questKey === prefQ));
      }
      if (nextIdx < 0 && prevActive) {
        nextIdx = list.findIndex(
          (q) => (prevActive.notesKey && q.notesKey === prevActive.notesKey)
            || (prevActive.questKey && q.questKey === prevActive.questKey),
        );
      }
      selectedIdx = nextIdx >= 0 ? nextIdx : 0;
      renderModeAndSelection();
    },
    showClueBubble,
    clearClueBubble,
    destroy() {
      destroyed = true;
      closeMenu();
      clearBubbleTimers();
      if (restoreRaf && typeof win.cancelAnimationFrame === 'function') {
        win.cancelAnimationFrame(restoreRaf);
        restoreRaf = 0;
      }
      if (restoreTimer) {
        clearTimer(restoreTimer);
        restoreTimer = 0;
      }
      btn.removeEventListener('pointerdown', onPointerDown);
      btn.removeEventListener('lostpointercapture', onLostPointerCapture);
      btn.removeEventListener('keydown', onKeyDown);
      doc.removeEventListener('pointerdown', onDocPointerDown, true);
      doc.removeEventListener('keydown', onDocKeyDown);
      doc.removeEventListener('visibilitychange', onVisibilityChange);
      win.removeEventListener('blur', onWindowBlur);
      win.removeEventListener('pointermove', onPointerMove);
      win.removeEventListener('pointerup', onPointerUp);
      win.removeEventListener('pointercancel', onPointerCancel);
      win.removeEventListener('resize', onResize);
      win.visualViewport?.removeEventListener('resize', onResize);
      win.visualViewport?.removeEventListener('scroll', onResize);
      btn.remove();
      style.remove();
    },
  };
}
