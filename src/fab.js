// 独立任务助手外部悬浮入口：
// - 默认/无线索/折叠态：48×58 微缩立式牛皮冒险手记
// - 有线索展开态：单行紧凑暗金快跳导航条（左书本开完整手记，中 ‹ 任务名·N › 原地切任务并一键直达线索栏，右一键收起）
// - 轻量线索提示气泡：新增或更新线索时弹出约 4.2 秒自动淡出（书本态与导航条态通用，点击直达对应任务线索，避免红点疲劳）

const FAB_ID = 'quest-helper-fab';
const FAB_STYLE_ID = 'quest-helper-fab-style';
const STORAGE_KEY = 'quest_helper_fab_pos_v1';
const COLLAPSED_KEY = 'quest_helper_fab_collapsed_v1';

const FAB_W = 48;
const FAB_H = 58;
const BAR_W_DESKTOP = 216;
const BAR_H_DESKTOP = 44;
const BAR_W_MOBILE = 192;
const BAR_H_MOBILE = 42;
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
#${FAB_ID}.is-bar-mode {
  width: ${BAR_W_DESKTOP}px;
  height: ${BAR_H_DESKTOP}px;
}
@media (max-width: 480px) {
  #${FAB_ID}.is-bar-mode {
    width: ${BAR_W_MOBILE}px;
    height: ${BAR_H_MOBILE}px;
  }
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

/* ==================== 1. 微缩牛皮书本态 ==================== */
#${FAB_ID} .qh-fab-compact {
  position: relative;
  display: inline-flex;
  align-items: stretch;
  justify-content: stretch;
  width: ${FAB_W}px;
  height: ${FAB_H}px;
}
#${FAB_ID} .qh-fab-compact[hidden] {
  display: none !important;
}
#${FAB_ID} .qh-fab-book-trigger {
  position: relative;
  display: inline-flex;
  align-items: stretch;
  justify-content: stretch;
  width: 100%;
  height: 100%;
  padding: 0;
  margin: 0;
  border: 0;
  border-radius: 6px 9px 9px 6px;
  background: transparent;
  cursor: inherit;
  color: inherit;
  overflow: visible;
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
  border: 1px solid rgba(207, 161, 84, 0.52);
  box-shadow:
    0 7px 18px rgba(14, 8, 4, 0.56),
    0 2px 5px rgba(14, 8, 4, 0.4),
    1px 1px 0 rgba(244, 214, 152, 0.22) inset,
    -2px 0 3px rgba(12, 6, 3, 0.45) inset;
  pointer-events: none;
  transition: transform 180ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 180ms ease;
}
#${FAB_ID} .qh-fab-book-trigger:hover .qh-fab-book {
  transform: translateY(-1px) scale(1.03);
  box-shadow:
    0 10px 22px rgba(14, 8, 4, 0.62),
    0 0 0 1px rgba(236, 208, 139, 0.35),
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

/* 折叠书本态内侧极简展开小耳标（仅在存在有线索任务时出现） */
#${FAB_ID} .qh-fab-expand-tab {
  position: absolute;
  top: 50%;
  transform: translateY(-50%);
  width: 17px;
  height: 28px;
  padding: 0;
  margin: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(160deg, #4a2f1e 0%, #2b180e 100%);
  border: 1px solid rgba(207, 161, 84, 0.56);
  color: #f3d99c;
  font-size: 13px;
  font-weight: 700;
  line-height: 1;
  cursor: pointer;
  box-shadow: 0 3px 8px rgba(14, 8, 4, 0.45);
  transition: background 150ms ease, transform 150ms ease, border-color 150ms ease;
}
#${FAB_ID} .qh-fab-expand-tab[hidden] {
  display: none !important;
}
#${FAB_ID}.is-dock-right .qh-fab-expand-tab {
  left: -15px;
  border-right: 0;
  border-radius: 7px 0 0 7px;
}
#${FAB_ID}.is-dock-left .qh-fab-expand-tab {
  right: -15px;
  border-left: 0;
  border-radius: 0 7px 7px 0;
}
#${FAB_ID} .qh-fab-expand-tab:hover {
  background: linear-gradient(160deg, #5d3b26 0%, #382012 100%);
  border-color: rgba(236, 208, 139, 0.8);
}

/* ==================== 2. 单行快捷导航条态 ==================== */
#${FAB_ID} .qh-fab-bar {
  position: relative;
  display: flex;
  align-items: center;
  width: 100%;
  height: 100%;
  padding: 0 4px 0 3px;
  box-sizing: border-box;
  border-radius: 10px;
  background: linear-gradient(158deg, #4b301f 0%, #341f13 56%, #21120a 100%);
  border: 1px solid rgba(207, 161, 84, 0.56);
  box-shadow:
    0 8px 20px rgba(14, 8, 4, 0.56),
    0 2px 6px rgba(14, 8, 4, 0.42),
    1px 1px 0 rgba(244, 214, 152, 0.22) inset;
  color: #f6e7c4;
  font-family: "PingFang SC", "Microsoft YaHei", "Songti SC", sans-serif;
  transition: box-shadow 180ms ease, border-color 180ms ease;
}
#${FAB_ID} .qh-fab-bar[hidden] {
  display: none !important;
}
#${FAB_ID} .qh-fab-bar:hover {
  border-color: rgba(236, 208, 139, 0.72);
}
#${FAB_ID} .qh-fab-bar-book {
  position: relative;
  flex: 0 0 34px;
  width: 34px;
  height: 34px;
  padding: 0;
  margin: 0;
  border: 0;
  border-radius: 7px;
  background: rgba(255, 236, 190, 0.06);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: inherit;
  color: #f3d99c;
  transition: background 140ms ease, transform 120ms ease;
}
#${FAB_ID} .qh-fab-bar-book:hover {
  background: rgba(236, 208, 139, 0.16);
}
#${FAB_ID} .qh-fab-bar-book:active {
  transform: scale(0.94);
}
#${FAB_ID} .qh-fab-bar-book .qh-fab-clasp {
  width: 22px;
  height: 22px;
}
#${FAB_ID} .qh-fab-bar-sep {
  flex: 0 0 1px;
  width: 1px;
  height: 22px;
  margin: 0 2px 0 3px;
  background: linear-gradient(180deg, transparent 0%, rgba(215, 168, 86, 0.5) 50%, transparent 100%);
  pointer-events: none;
}
#${FAB_ID} .qh-fab-nav-btn {
  flex: 0 0 20px;
  width: 20px;
  height: 32px;
  padding: 0;
  margin: 0;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: rgba(243, 217, 156, 0.82);
  font-size: 16px;
  font-weight: 700;
  line-height: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: background 130ms ease, color 130ms ease;
}
#${FAB_ID} .qh-fab-nav-btn[hidden] {
  display: none !important;
}
#${FAB_ID} .qh-fab-nav-btn:hover {
  background: rgba(236, 208, 139, 0.16);
  color: #fff2cc;
}
#${FAB_ID} .qh-fab-clue-btn {
  flex: 1 1 auto;
  min-width: 0;
  height: 32px;
  padding: 0 5px;
  margin: 0 1px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: #f6e7c4;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  cursor: pointer;
  transition: background 140ms ease;
}
#${FAB_ID} .qh-fab-clue-btn:hover {
  background: rgba(236, 208, 139, 0.14);
}
#${FAB_ID} .qh-fab-clue-btn:active {
  background: rgba(236, 208, 139, 0.22);
}
#${FAB_ID} .qh-fab-clue-title {
  flex: 0 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12px;
  font-weight: 600;
  line-height: 1.2;
  letter-spacing: 0.02em;
  color: #f8ebd0;
  text-shadow: 0 1px 1px rgba(10, 5, 2, 0.72);
}
#${FAB_ID} .qh-fab-clue-count {
  flex: 0 0 auto;
  min-width: 17px;
  height: 17px;
  padding: 0 4px;
  box-sizing: border-box;
  border-radius: 999px;
  background: rgba(226, 179, 92, 0.24);
  border: 1px solid rgba(236, 208, 139, 0.45);
  color: #f7de9f;
  font-size: 10.5px;
  font-weight: 700;
  line-height: 15px;
  text-align: center;
}
#${FAB_ID} .qh-fab-collapse {
  flex: 0 0 22px;
  width: 22px;
  height: 28px;
  padding: 0;
  margin: 0 0 0 1px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: rgba(232, 204, 150, 0.66);
  font-size: 14px;
  line-height: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: background 130ms ease, color 130ms ease;
}
#${FAB_ID} .qh-fab-collapse:hover {
  background: rgba(236, 208, 139, 0.14);
  color: #fff2cc;
}

/* ==================== 3. 轻量线索提示气泡（数秒自动淡出，无红点） ==================== */
#${FAB_ID} .qh-fab-bubble {
  position: absolute;
  z-index: 4;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  max-width: min(230px, calc(100vw - 24px));
  padding: 6px 11px;
  margin: 0;
  border-radius: 9px;
  background: linear-gradient(160deg, #fbf3df 0%, #f1e2be 100%);
  border: 1px solid rgba(168, 122, 52, 0.62);
  box-shadow:
    0 6px 18px rgba(18, 10, 4, 0.34),
    0 1px 3px rgba(18, 10, 4, 0.24),
    0 1px 0 rgba(255, 252, 240, 0.82) inset;
  color: #3d2411;
  font-family: "PingFang SC", "Microsoft YaHei", "Songti SC", sans-serif;
  font-size: 12px;
  font-weight: 600;
  line-height: 1.3;
  white-space: nowrap;
  cursor: pointer;
  opacity: 0;
  pointer-events: none;
  transition: opacity 220ms ease, transform 220ms cubic-bezier(0.22, 1, 0.36, 1);
}
#${FAB_ID} .qh-fab-bubble[hidden] {
  display: none !important;
}
#${FAB_ID} .qh-fab-bubble.is-visible {
  opacity: 1;
  pointer-events: auto;
}
#${FAB_ID} .qh-fab-bubble:hover {
  border-color: rgba(188, 136, 52, 0.88);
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

/* 书本态气泡定位：向屏幕内侧水平探出 */
#${FAB_ID}:not(.is-bar-mode).is-dock-right .qh-fab-bubble {
  right: calc(100% + 10px);
  top: 50%;
  transform: translate(6px, -50%);
}
#${FAB_ID}:not(.is-bar-mode).is-dock-right .qh-fab-bubble.is-visible {
  transform: translate(0, -50%);
}
#${FAB_ID}:not(.is-bar-mode).is-dock-left .qh-fab-bubble {
  left: calc(100% + 10px);
  top: 50%;
  transform: translate(-6px, -50%);
}
#${FAB_ID}:not(.is-bar-mode).is-dock-left .qh-fab-bubble.is-visible {
  transform: translate(0, -50%);
}

/* 导航条态气泡定位：默认正上方浮现，靠顶则自动翻至正下方 */
#${FAB_ID}.is-bar-mode:not(.is-dock-top) .qh-fab-bubble {
  bottom: calc(100% + 8px);
  transform: translateY(6px);
}
#${FAB_ID}.is-bar-mode:not(.is-dock-top) .qh-fab-bubble.is-visible {
  transform: translateY(0);
}
#${FAB_ID}.is-bar-mode.is-dock-top .qh-fab-bubble {
  top: calc(100% + 8px);
  transform: translateY(-6px);
}
#${FAB_ID}.is-bar-mode.is-dock-top .qh-fab-bubble.is-visible {
  transform: translateY(0);
}
#${FAB_ID}.is-bar-mode.is-dock-right .qh-fab-bubble {
  right: 0;
}
#${FAB_ID}.is-bar-mode.is-dock-left .qh-fab-bubble {
  left: 0;
}

/* ==================== 4. 非线索通用未读点与暗色/降动效适配 ==================== */
#${FAB_ID} .qh-fab-unread-dot {
  position: absolute;
  top: -4px;
  right: -4px;
  z-index: 3;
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
#${FAB_ID} .qh-fab-bar-book .qh-fab-unread-dot {
  top: 1px;
  right: 1px;
  width: 8px;
  height: 8px;
  border-width: 1px;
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
#${FAB_ID}.is-theme-dark .qh-fab-bar,
#${FAB_ID}.is-theme-dark .qh-fab-expand-tab {
  background: linear-gradient(155deg, #27201a 0%, #181310 54%, #0c0907 100%);
  border-color: rgba(201, 157, 86, 0.46);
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
  background: linear-gradient(160deg, #2c2219 0%, #1d1610 100%);
  border-color: rgba(212, 168, 92, 0.62);
  color: #f4e2bc;
  box-shadow:
    0 8px 22px rgba(0, 0, 0, 0.68),
    0 1px 0 rgba(240, 208, 142, 0.16) inset;
}
#${FAB_ID}.is-theme-dark .qh-fab-bubble-icon {
  color: #e6ba65;
}

@media (prefers-reduced-motion: reduce) {
  #${FAB_ID},
  #${FAB_ID} .qh-fab-book,
  #${FAB_ID} .qh-fab-unread-dot,
  #${FAB_ID} .qh-fab-bubble {
    transition: none;
  }
}
#${FAB_ID}.is-no-motion,
#${FAB_ID}.is-no-motion .qh-fab-book,
#${FAB_ID}.is-no-motion .qh-fab-unread-dot,
#${FAB_ID}.is-no-motion .qh-fab-bubble {
  transition: none !important;
}
`;

function compassSvgMarkup(idSuffix) {
  return (
    `<svg class="qh-fab-clasp" viewBox="0 0 26 26" width="24" height="24" xmlns="http://www.w3.org/2000/svg">` +
    `<defs>` +
    `<linearGradient id="qh-fab-brass-${idSuffix}" x1="0%" y1="0%" x2="100%" y2="100%">` +
    `<stop offset="0%" stop-color="#fff0c2" />` +
    `<stop offset="48%" stop-color="#d7a44e" />` +
    `<stop offset="100%" stop-color="#8b5d21" />` +
    `</linearGradient>` +
    `<linearGradient id="qh-fab-teal-${idSuffix}" x1="0%" y1="0%" x2="100%" y2="100%">` +
    `<stop offset="0%" stop-color="#5ec2c6" />` +
    `<stop offset="100%" stop-color="#1d6b73" />` +
    `</linearGradient>` +
    `</defs>` +
    `<circle cx="13" cy="13" r="10.2" fill="rgba(26, 15, 9, 0.65)" stroke="url(#qh-fab-brass-${idSuffix})" stroke-width="1.4" />` +
    `<circle cx="13" cy="13" r="7.2" fill="none" stroke="rgba(236, 208, 139, 0.45)" stroke-width="0.7" stroke-dasharray="1.8 1.8" />` +
    `<polygon points="13,3.6 15.2,11 13,13 10.8,11" fill="url(#qh-fab-brass-${idSuffix})" />` +
    `<polygon points="13,22.4 15.2,15 13,13 10.8,15" fill="url(#qh-fab-teal-${idSuffix})" />` +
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
  compassSvgMarkup('book') +
  `<span class="qh-fab-title">任务</span>` +
  `</span>` +
  `<span class="qh-fab-pages"></span>` +
  `</span>`;

const BAR_BOOK_HTML =
  `<span class="qh-fab-unread-dot" aria-hidden="true"></span>` +
  compassSvgMarkup('bar');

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
    cur = cur.parentElement;
  }
  return '';
}

function setNodeHidden(node, hidden) {
  if (!node) return;
  node.hidden = !!hidden;
  if (typeof node.setAttribute === 'function' && typeof node.removeAttribute === 'function') {
    if (hidden) node.setAttribute('hidden', '');
    else node.removeAttribute('hidden');
  }
}

export function mountFab(doc, win, { onOpen, onOpenNotes } = {}) {
  if (!doc || !doc.body || !doc.head) {
    return {
      setHidden() {},
      setUnread() {},
      setMotionEnabled() {},
      setTheme() {},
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

  // 轻量线索提示气泡（书本态与导航条态共用）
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

  // 1. 微缩书本态
  const compactWrap = doc.createElement('div');
  compactWrap.className = 'qh-fab-compact';

  const bookBtn = doc.createElement('button');
  bookBtn.type = 'button';
  bookBtn.className = 'qh-fab-book-trigger';
  bookBtn.setAttribute('data-qh-action', 'book');
  bookBtn.setAttribute('aria-label', '打开冒险手记与任务情报板');
  bookBtn.setAttribute('title', '冒险手记 · 任务情报（点击打开，按住可拖动）');
  bookBtn.innerHTML = BOOK_TRIGGER_HTML;

  const expandBtn = doc.createElement('button');
  expandBtn.type = 'button';
  expandBtn.className = 'qh-fab-expand-tab';
  expandBtn.setAttribute('data-qh-action', 'expand');
  expandBtn.setAttribute('aria-label', '展开任务线索快捷栏');
  expandBtn.setAttribute('title', '展开任务线索快捷栏');
  expandBtn.textContent = '‹';
  setNodeHidden(expandBtn, true);

  compactWrap.append(bookBtn, expandBtn);

  // 2. 单行快捷导航条态
  const barWrap = doc.createElement('div');
  barWrap.className = 'qh-fab-bar';
  setNodeHidden(barWrap, true);

  const barBookBtn = doc.createElement('button');
  barBookBtn.type = 'button';
  barBookBtn.className = 'qh-fab-bar-book';
  barBookBtn.setAttribute('data-qh-action', 'book');
  barBookBtn.setAttribute('aria-label', '打开完整冒险手记');
  barBookBtn.setAttribute('title', '打开冒险手记（按住可拖动）');
  barBookBtn.innerHTML = BAR_BOOK_HTML;

  const sep = doc.createElement('span');
  sep.className = 'qh-fab-bar-sep';
  sep.setAttribute('aria-hidden', 'true');

  const prevBtn = doc.createElement('button');
  prevBtn.type = 'button';
  prevBtn.className = 'qh-fab-nav-btn qh-fab-prev';
  prevBtn.setAttribute('data-qh-action', 'prev');
  prevBtn.setAttribute('aria-label', '上一个有线索的任务');
  prevBtn.setAttribute('title', '上一个任务');
  prevBtn.textContent = '‹';

  const clueBtn = doc.createElement('button');
  clueBtn.type = 'button';
  clueBtn.className = 'qh-fab-clue-btn';
  clueBtn.setAttribute('data-qh-action', 'clue');
  clueBtn.setAttribute('title', '点击直接打开该任务的行动笔记');

  const clueTitleEl = doc.createElement('span');
  clueTitleEl.className = 'qh-fab-clue-title';
  const clueCountEl = doc.createElement('span');
  clueCountEl.className = 'qh-fab-clue-count';
  clueBtn.append(clueTitleEl, clueCountEl);

  const nextBtn = doc.createElement('button');
  nextBtn.type = 'button';
  nextBtn.className = 'qh-fab-nav-btn qh-fab-next';
  nextBtn.setAttribute('data-qh-action', 'next');
  nextBtn.setAttribute('aria-label', '下一个有线索的任务');
  nextBtn.setAttribute('title', '下一个任务');
  nextBtn.textContent = '›';

  const collapseBtn = doc.createElement('button');
  collapseBtn.type = 'button';
  collapseBtn.className = 'qh-fab-collapse';
  collapseBtn.setAttribute('data-qh-action', 'collapse');
  collapseBtn.setAttribute('aria-label', '收起为微缩手记');
  collapseBtn.setAttribute('title', '收起为小书本');
  collapseBtn.textContent = '×';

  barWrap.append(barBookBtn, sep, prevBtn, clueBtn, nextBtn, collapseBtn);
  btn.append(bubbleBtn, compactWrap, barWrap);

  let saved = loadSavedPos(win);
  let userCollapsed = loadCollapsedPref(win);
  let clueQuests = [];
  let selectedIdx = 0;
  let bubbleTarget = { questKey: '', notesKey: '' };
  let bubbleHideTimer = 0;
  let bubbleFadeTimer = 0;
  let isHidden = false;
  let curX = 0;
  let curY = 0;

  const setTimer = typeof win.setTimeout === 'function' ? win.setTimeout.bind(win) : setTimeout;
  const clearTimer = typeof win.clearTimeout === 'function' ? win.clearTimeout.bind(win) : clearTimeout;

  const isBarVisible = () => clueQuests.length > 0 && !userCollapsed;

  const currentViewportRaw = () => {
    const vv = win.visualViewport;
    const rawW = (vv && Number.isFinite(vv.width) && vv.width > 0)
      ? vv.width
      : (win.innerWidth || doc.documentElement.clientWidth || 360);
    const rawH = (vv && Number.isFinite(vv.height) && vv.height > 0)
      ? vv.height
      : (win.innerHeight || doc.documentElement.clientHeight || 640);
    return { vv, rawW, rawH };
  };

  const currentSize = () => {
    if (!isBarVisible()) return { w: FAB_W, h: FAB_H };
    const { rawW } = currentViewportRaw();
    return rawW <= 480
      ? { w: BAR_W_MOBILE, h: BAR_H_MOBILE }
      : { w: BAR_W_DESKTOP, h: BAR_H_DESKTOP };
  };

  const bounds = () => {
    const { vv, rawW, rawH } = currentViewportRaw();
    const { w, h } = currentSize();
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
    const vw = Math.max(w + EDGE_MARGIN * 2, rawW);
    const vh = Math.max(h + TOP_SAFE + BOTTOM_SAFE, rawH);
    const minX = offX + EDGE_MARGIN;
    const maxX = Math.max(minX, offX + vw - w - EDGE_MARGIN);
    const minY = offY + Math.min(TOP_SAFE, Math.max(EDGE_MARGIN, vh - h - EDGE_MARGIN));
    const maxY = Math.max(minY, offY + vh - h - BOTTOM_SAFE);
    return { offX, offY, vw, vh, w, h, minX, maxX, minY, maxY };
  };

  const syncDockClasses = (x, y, b) => {
    const dockLeft = (x - b.offX) + b.w / 2 <= b.vw / 2;
    const dockTop = (y - b.offY) < 92;
    btn.classList.toggle('is-dock-left', dockLeft);
    btn.classList.toggle('is-dock-right', !dockLeft);
    btn.classList.toggle('is-dock-top', dockTop);
    expandBtn.textContent = dockLeft ? '›' : '‹';
  };

  const applyPos = (x, y) => {
    const b = bounds();
    curX = Math.round(x);
    curY = Math.round(y);
    btn.style.transform = `translate3d(${curX}px, ${curY}px, 0)`;
    syncDockClasses(curX, curY, b);
  };

  const placeFromSaved = () => {
    const b = bounds();
    const x = b.minX + (b.maxX - b.minX) * saved.xRatio;
    const y = b.minY + (b.maxY - b.minY) * saved.yRatio;
    applyPos(clamp(x, b.minX, b.maxX), clamp(y, b.minY, b.maxY));
  };

  const renderModeAndSelection = ({ reposition = false } = {}) => {
    const hasClues = clueQuests.length > 0;
    const barMode = isBarVisible();
    btn.classList.toggle('is-bar-mode', barMode);
    btn.classList.toggle('has-clues', hasClues);
    setNodeHidden(compactWrap, barMode);
    setNodeHidden(barWrap, !barMode);
    setNodeHidden(expandBtn, !hasClues || barMode);

    if (hasClues) {
      if (selectedIdx < 0 || selectedIdx >= clueQuests.length) selectedIdx = 0;
      const active = clueQuests[selectedIdx];
      const title = active.title || '任务线索';
      const count = active.noteCount || 0;
      clueTitleEl.textContent = title;
      clueCountEl.textContent = String(count);
      clueBtn.setAttribute('title', `打开「${title}」的行动笔记（${count} 条）`);
      clueBtn.setAttribute('aria-label', `打开${title}的行动笔记，共${count}条`);
      const showNav = clueQuests.length > 1;
      setNodeHidden(prevBtn, !showNav);
      setNodeHidden(nextBtn, !showNav);
    } else {
      clueTitleEl.textContent = '';
      clueCountEl.textContent = '';
      setNodeHidden(prevBtn, true);
      setNodeHidden(nextBtn, true);
    }

    if (reposition) placeFromSaved();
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
  };

  const clearClueBubble = () => {
    clearBubbleTimers();
    bubbleTarget = { questKey: '', notesKey: '' };
    bubbleBtn.classList.remove('is-visible');
    setNodeHidden(bubbleBtn, true);
    bubbleText.textContent = '';
  };

  const showClueBubble = ({ text = '', questKey = '', notesKey = '', durationMs = DEFAULT_BUBBLE_MS } = {}) => {
    const msg = String(text || '').trim();
    if (!msg || destroyed || isHidden) return;
    clearBubbleTimers();
    bubbleTarget = {
      questKey: String(questKey || '').trim(),
      notesKey: String(notesKey || '').trim(),
    };
    bubbleText.textContent = msg;
    setNodeHidden(bubbleBtn, false);
    // 强制读取布局以触发淡入过渡
    void bubbleBtn.offsetWidth;
    bubbleBtn.classList.add('is-visible');

    const ttl = typeof durationMs === 'number' && Number.isFinite(durationMs) && durationMs > 0
      ? durationMs
      : DEFAULT_BUBBLE_MS;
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
      if (typeof onOpen === 'function') onOpen();
      return;
    }
    if (action === 'expand') {
      userCollapsed = false;
      saveCollapsedPref(win, false);
      renderModeAndSelection({ reposition: true });
      return;
    }
    if (action === 'collapse') {
      userCollapsed = true;
      saveCollapsedPref(win, true);
      renderModeAndSelection({ reposition: true });
      return;
    }
    if (action === 'prev') {
      if (clueQuests.length > 1) {
        selectedIdx = (selectedIdx - 1 + clueQuests.length) % clueQuests.length;
        renderModeAndSelection({ reposition: false });
      }
      return;
    }
    if (action === 'next') {
      if (clueQuests.length > 1) {
        selectedIdx = (selectedIdx + 1) % clueQuests.length;
        renderModeAndSelection({ reposition: false });
      }
      return;
    }
    if (action === 'clue') {
      const active = clueQuests[selectedIdx];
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
  renderModeAndSelection({ reposition: false });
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
  let startClientX = 0;
  let startClientY = 0;
  let originX = 0;
  let originY = 0;
  let dragged = false;
  let downAction = '';
  let suppressClickUntil = 0;

  const onPointerMove = (e) => {
    if (e.pointerId !== pointerId) return;
    const dx = e.clientX - startClientX;
    const dy = e.clientY - startClientY;
    if (!dragged && Math.hypot(dx, dy) >= DRAG_THRESHOLD) {
      dragged = true;
      btn.classList.add('is-dragging');
    }
    if (!dragged) return;
    const b = bounds();
    applyPos(
      clamp(originX + dx, b.minX, b.maxX),
      clamp(originY + dy, b.offY + EDGE_MARGIN, Math.max(b.offY + EDGE_MARGIN, b.offY + b.vh - b.h - EDGE_MARGIN)),
    );
  };

  const finishDrag = (e, cancelled = false) => {
    if (e.pointerId !== pointerId) return;
    win.removeEventListener('pointermove', onPointerMove);
    win.removeEventListener('pointerup', onPointerUp);
    win.removeEventListener('pointercancel', onPointerCancel);
    try {
      btn.releasePointerCapture(pointerId);
    } catch {
      /* 忽略 */
    }
    const wasDragged = dragged;
    const action = downAction;
    pointerId = null;
    dragged = false;
    downAction = '';
    btn.classList.remove('is-dragging');

    if (wasDragged) {
      suppressClickUntil = Date.now() + 400;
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
    } else if (!cancelled) {
      suppressClickUntil = Date.now() + 400;
      triggerAction(action);
    }
  };

  const onPointerUp = (e) => finishDrag(e, false);
  const onPointerCancel = (e) => finishDrag(e, true);

  const onPointerDown = (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    downAction = findActionFromNode(e.target, btn);
    if (downAction === 'bubble') {
      // 点击提示气泡不进入拖动，交给 click 或直接响应
      return;
    }
    pointerId = e.pointerId;
    startClientX = e.clientX;
    startClientY = e.clientY;
    originX = curX;
    originY = curY;
    dragged = false;
    try {
      btn.setPointerCapture(pointerId);
    } catch {
      /* 忽略 */
    }
    win.addEventListener('pointermove', onPointerMove);
    win.addEventListener('pointerup', onPointerUp);
    win.addEventListener('pointercancel', onPointerCancel);
  };

  const bindFallbackClick = (node, action) => {
    node.addEventListener('click', (e) => {
      if (Date.now() < suppressClickUntil) {
        e.preventDefault?.();
        return;
      }
      e.stopPropagation?.();
      triggerAction(action);
    });
  };
  bindFallbackClick(bookBtn, 'book');
  bindFallbackClick(barBookBtn, 'book');
  bindFallbackClick(expandBtn, 'expand');
  bindFallbackClick(collapseBtn, 'collapse');
  bindFallbackClick(prevBtn, 'prev');
  bindFallbackClick(nextBtn, 'next');
  bindFallbackClick(clueBtn, 'clue');
  bindFallbackClick(bubbleBtn, 'bubble');

  const onKeyDown = (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const act = findActionFromNode(e.target, btn);
    if (act && e.target && e.target !== btn) return;
    e.preventDefault?.();
    triggerAction('book');
  };

  const onResize = () => {
    if (dragged) return;
    placeFromSaved();
  };

  const onVisibility = () => {
    btn.classList.toggle('is-paused', !!doc.hidden);
  };

  btn.addEventListener('pointerdown', onPointerDown);
  btn.addEventListener('keydown', onKeyDown);
  win.addEventListener('resize', onResize);
  win.visualViewport?.addEventListener('resize', onResize);
  win.visualViewport?.addEventListener('scroll', onResize);
  doc.addEventListener('visibilitychange', onVisibility);
  onVisibility();

  return {
    setHidden(hidden) {
      isHidden = !!hidden;
      btn.classList.toggle('is-hidden', isHidden);
      if (isHidden) clearClueBubble();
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
              accepted: !!q.accepted,
            }))
        : [];
      const wasBar = isBarVisible();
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

      const nowBar = isBarVisible();
      renderModeAndSelection({ reposition: wasBar !== nowBar });
    },
    showClueBubble,
    clearClueBubble,
    destroy() {
      destroyed = true;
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
      btn.removeEventListener('keydown', onKeyDown);
      win.removeEventListener('pointermove', onPointerMove);
      win.removeEventListener('pointerup', onPointerUp);
      win.removeEventListener('pointercancel', onPointerCancel);
      win.removeEventListener('resize', onResize);
      win.visualViewport?.removeEventListener('resize', onResize);
      win.visualViewport?.removeEventListener('scroll', onResize);
      doc.removeEventListener('visibilitychange', onVisibility);
      btn.remove();
      style.remove();
    },
  };
}
