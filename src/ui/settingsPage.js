// 设置页开关控制、版本/兼容性面板与双页视图渲染。

import { SCRIPT_VERSION, WORLDBOOK_VERSION } from '../data.js';
import { CORE_NAME, SPEAKER } from '../state.js';
import { syncBondRewardPrefsToBoard, syncClueHighlightPrefToBoard, syncRewardScalePrefToBoard } from '../actions.js';
import { el, renderNoteCallout } from '../panelViews.js';
import { writeBondLockEnabled, writeBondRewardPrefs } from '../bond.js';
import { commit, generating, replySettleRemainingMs } from '../commit.js';
import { ENTRY_MODES, writeClueHighlightEnabled, writeClueNotifyEnabled, writeEntryMode } from '../entryMode.js';
import { writeMotionEnabled } from '../motionPref.js';
import { THEME_PREFS, writeThemePref } from '../themePref.js';
import { REWARD_DISPLAY_MODES, REWARD_SCALES, writeRewardDisplayMode, writeRewardScale } from '../rewardDisplay.js';
import {
  STORY_GENDER_MAX_LEN,
  STORY_GENDER_PRESETS,
  normalizeStoryGenderPref,
  writeStoryGenderPref,
} from '../../shared/storyGender.js';
import {
  QUIET_ZONE_MAX_LEN,
  QUIET_ZONES_MAX_COUNT,
  normalizeQuietZoneEntry,
  hasQuietZone,
  addQuietZone,
  removeQuietZone,
  readQuietZones,
  writeQuietZones,
} from '../../shared/quietZones.js';
import { BASELINE_SCRIPT_TAG, DEFAULT_SCRIPT_REF, normalizeScriptRef } from '../scriptRef.js';
import * as host from '../host.js';
import {
  ui,
  ps,
  progressCount,
  currentBondRewardPrefs,
  render,
  switchTab,
  toast,
  applyTheme,
} from './panelStore.js';
import {
  getVersionMeta,
  syncVersionControls,
  refreshWorldbookStatus,
  refreshLatestTag,
  copyImportSnippetForRef,
  applyScriptRef,
} from './settingsVersion.js';
import { persistScriptRefToHost } from './settingsVersion.js';

export function switchEntryMode(nextMode) {
  const normalized = writeEntryMode(host.writeStorage, nextMode);
  const changed = normalized !== ui.entryMode;
  ui.entryMode = normalized;
  if (changed && typeof ps.app?.onEntryModeChange === 'function') {
    ps.app.onEntryModeChange(normalized);
  }
  render();
  if (changed) {
    const msg = normalized === ENTRY_MODES.WAND
      ? '已切换为「魔法棒（扩展程序）」入口，可在左下角魔法棒菜单中打开'
      : (normalized === ENTRY_MODES.FAB_MIN
        ? '已切换为「极简手记」入口（隐藏侧边线索快捷栏）'
        : '已切换为「手记 + 线索快捷栏」入口');
    toast(msg, 'ok');
  }
}

export function switchClueNotify(enabled) {
  const next = writeClueNotifyEnabled(host.writeStorage, enabled);
  const changed = next !== ui.clueNotifyEnabled;
  ui.clueNotifyEnabled = next;
  if (changed && typeof ps.app?.onClueNotifyChange === 'function') {
    ps.app.onClueNotifyChange(next);
  }
  render();
  if (changed) {
    toast(next ? '已开启外部线索动态提示' : '已关闭外部线索动态提示', 'ok');
  }
}

export function switchClueHighlight(enabled) {
  const next = writeClueHighlightEnabled(host.writeStorage, enabled);
  const changed = next !== ui.clueHighlightEnabled;
  ui.clueHighlightEnabled = next;
  if (typeof ps.app?.onClueHighlightChange === 'function') {
    ps.app.onClueHighlightChange(next);
  }
  const wasSweeping = ps.sweeping;
  render();
  if (changed) {
    toast(
      next
        ? '已开启正文线索高亮（任务推进时用细下划线轻标异常细节）'
        : '已关闭正文线索高亮（历史楼层下划线已同步隐藏）',
      'ok',
    );
    const curChatId = host.readChatId?.() || '';
    const settleMs = replySettleRemainingMs({ chatCount: progressCount(), chatId: curChatId });
    const triggeredByRender = !wasSweeping && ps.sweeping;
    if (!generating() && !triggeredByRender && !ps.app?.hasPendingBondClamp?.() && !settleMs) {
      void commit(
        (statNow) => syncClueHighlightPrefToBoard(statNow, ui.clueHighlightEnabled),
        { core: CORE_NAME, speaker: SPEAKER, redraw: false, expectedChatId: curChatId },
      ).catch(() => {
        /* 忽略写锁繁忙，后续后台维护自动对齐 */
      });
    } else if (!triggeredByRender) {
      ps.app?.onRequestBondMaintenance?.();
    }
  }
}

export function switchMotionPref(enabled) {
  const next = writeMotionEnabled(host.writeStorage, enabled);
  const changed = next !== ui.motionEnabled;
  ui.motionEnabled = next;
  if (ps.root) ps.root.classList.toggle('qh-no-motion', !ui.motionEnabled);
  if (changed && typeof ps.app?.onMotionChange === 'function') {
    ps.app.onMotionChange(next);
  }
  render();
  if (changed) {
    toast(next ? '已开启手记开合动画' : '已关闭手记开合动画（瞬时切换）', 'ok');
  }
}

export function switchThemePref(nextPref) {
  const normalized = writeThemePref(host.writeStorage, nextPref);
  const changed = normalized !== ui.themePref;
  ui.themePref = normalized;
  const resolved = applyTheme(normalized);
  if (typeof ps.app?.onThemeChange === 'function') {
    ps.app.onThemeChange(normalized, resolved);
  }
  render();
  if (changed) {
    const label = normalized === THEME_PREFS.DARK
      ? '已切换为「暮夜炭纸」暗色皮肤'
      : (normalized === THEME_PREFS.AUTO
        ? `已设为「跟随系统」皮肤（当前：${resolved === THEME_PREFS.DARK ? '暗色' : '浅色'}）`
        : '已切换为「暖昼羊皮」浅色皮肤');
    toast(label, 'ok');
  }
}

export function switchRewardDisplayMode(nextMode) {
  const normalized = writeRewardDisplayMode(host.writeStorage, nextMode);
  const changed = normalized !== ui.rewardDisplayMode;
  ui.rewardDisplayMode = normalized;
  render();
  if (changed) {
    toast(
      normalized === REWARD_DISPLAY_MODES.MYSTERY
        ? '已切换为「神秘盲盒」收益预览（仅示品质，兑现揭晓）'
        : '已切换为「完整明文」收益显示',
      'ok',
    );
  }
}

export function switchRewardScale(nextScale) {
  const normalized = writeRewardScale(host.writeStorage, nextScale);
  const changed = normalized !== ui.rewardScale;
  ui.rewardScale = normalized;
  if (typeof ps.app?.onRewardScaleChange === 'function') {
    ps.app.onRewardScaleChange(normalized);
  }
  const wasSweeping = ps.sweeping;
  render();
  if (changed) {
    toast(
      normalized === REWARD_SCALES.GENEROUS
        ? '已切换为「丰厚越级」奖励尺度（剧情篇章终局及既有剧情任务的核心回报可 +1 档，后续新建、重扫及结算生效）'
        : '已切换为「原版写实」奖励尺度（遵循原版价格与低阶装备限制，后续新建、重扫及结算生效）',
      'ok',
    );
    const curChatId = host.readChatId?.() || '';
    const settleMs = replySettleRemainingMs({ chatCount: progressCount(), chatId: curChatId });
    const triggeredByRender = !wasSweeping && ps.sweeping;
    if (!generating() && !triggeredByRender && !ps.app?.hasPendingBondClamp?.() && !settleMs) {
      void commit(
        (statNow) => syncRewardScalePrefToBoard(statNow, ui.rewardScale),
        { core: CORE_NAME, speaker: SPEAKER, redraw: false, expectedChatId: curChatId },
      ).catch(() => {
        /* 忽略写锁繁忙，后续后台维护自动对齐 */
      });
    } else if (!triggeredByRender) {
      ps.app?.onRequestBondMaintenance?.();
    }
  }
}

export function switchStoryGenderPref(raw) {
  const prev = normalizeStoryGenderPref(ui.storyGenderPref);
  const next = writeStoryGenderPref(host.writeStorage, raw);
  const changed = next.value !== prev.value || next.mode !== prev.mode;
  ui.storyGenderPref = next.value;
  ui.storyGenderDraft = null;
  ps.storyGenderComposing = false;
  render({ skipInputRestore: true });
  if (changed) {
    toast(
      next.mode === 'random'
        ? '原创剧情主角性别已恢复为「随机」（旅途擦肩与启幕台均按 1:1 真随机）'
        : `原创剧情主角性别已设为「${next.value}」（同时作用于旅途擦肩与启幕台）`,
      'ok',
    );
  }
}

export function addCustomQuietZone(raw) {
  const clean = normalizeQuietZoneEntry(raw);
  if (!clean) {
    toast('请输入要设为静默空间的地点名称', 'err');
    return;
  }
  const latest = readQuietZones(host.readStorage);
  const already = hasQuietZone(latest, clean);
  if (!already && latest.length >= QUIET_ZONES_MAX_COUNT) {
    ui.customQuietZones = latest;
    render({ skipInputRestore: true });
    toast(`自定义静默空间已达 ${QUIET_ZONES_MAX_COUNT} 条上限，请先移除不需要的条目`, 'err');
    return;
  }
  const next = writeQuietZones(host.writeStorage, addQuietZone(latest, clean));
  const added = !already && next.length > latest.length;
  ui.customQuietZones = next;
  ui.quietZoneDraft = '';
  ps.quietZoneComposing = false;
  render({ skipInputRestore: true });
  toast(
    added
      ? `已添加自定义静默空间「${clean}」（不刷本地委托与偶遇）`
      : `「${clean}」已在自定义静默空间名单中`,
    added ? 'ok' : 'info',
  );
}

export function removeCustomQuietZone(name) {
  const clean = normalizeQuietZoneEntry(name);
  if (!clean) return;
  const latest = readQuietZones(host.readStorage);
  const next = writeQuietZones(host.writeStorage, removeQuietZone(latest, clean));
  ui.customQuietZones = next;
  render({ skipInputRestore: true });
  if (next.length < latest.length) {
    toast(`已移出静默空间「${clean}」`, 'ok');
  }
}

export function switchEditMode(enabled) {
  const next = !!enabled;
  const changed = next !== ui.questEditRewards;
  ui.questEditRewards = next;
  if (!next) {
    ui.confirmDeleteTrait = '';
    ui.confirmDeleteLore = '';
    ui.confirmDeleteNote = '';
    ui.confirmIgnoreQuest = '';
    ui.confirmAbandonBond = false;
  }
  render();
  if (changed) {
    toast(
      next
        ? '已开启修改模式：可前往「委托板」调整收益、「羁绊任务」解 50 锁或「风物志」删除词条（合上手记自动关闭）'
        : '已关闭修改模式',
      'ok',
    );
  }
}

export function switchBondLock(enabled) {
  const next = writeBondLockEnabled(host.writeStorage, enabled);
  ui.bondLockEnabled = next;
  ps.app?.onBondLockChange?.(next);
  toast(next ? '已开启角色 50 好感上限硬锁' : '已切换为无锁模式（羁绊任务页仍保留任务入口）', 'ok');
  render();
}

export function switchBondRewardPrefs(patch = {}) {
  const cur = currentBondRewardPrefs();
  const target = {
    item: Object.prototype.hasOwnProperty.call(patch, 'item') ? Boolean(patch.item) : cur.item,
    skill: Object.prototype.hasOwnProperty.call(patch, 'skill') ? Boolean(patch.skill) : cur.skill,
  };
  const next = writeBondRewardPrefs(host.writeStorage, target);
  const changed = next.item !== cur.item || next.skill !== cur.skill;
  ui.bondRewardItemEnabled = next.item;
  ui.bondRewardSkillEnabled = next.skill;
  ps.app?.onBondRewardPrefsChange?.(next);
  const wasSweeping = ps.sweeping;
  render();
  if (changed) {
    const msg = next.item && next.skill
      ? '羁绊奖励已设为：纪念品与技能全开'
      : (next.item && !next.skill
        ? '羁绊奖励已设为：仅发放纪念品（不发技能与技能书）'
        : (!next.item && next.skill
          ? '羁绊奖励已设为：仅发放专属技能（不发纪念品与物品）'
          : '羁绊奖励已设为：纯剧情模式（不发物品与技能）'));
    toast(msg, 'ok');
    // 仅在本次 render() 未刚启动清扫且空闲/无缓冲/无50锁待钳位时串行直写，避免既有清扫在飞期间连点秒关导致存档倒挂
    const curChatId = host.readChatId?.() || '';
    const settleMs = replySettleRemainingMs({ chatCount: progressCount(), chatId: curChatId });
    const triggeredByRender = !wasSweeping && ps.sweeping;
    if (!generating() && !triggeredByRender && !ps.app?.hasPendingBondClamp?.() && !settleMs) {
      void commit(
        (statNow) => syncBondRewardPrefsToBoard(statNow, currentBondRewardPrefs()),
        { core: CORE_NAME, speaker: SPEAKER, redraw: false, expectedChatId: curChatId },
      ).catch(() => {
        /* 忽略写锁繁忙，后续后台维护自动对齐 */
      });
    } else if (!triggeredByRender) {
      ps.app?.onRequestBondMaintenance?.();
    }
  }
}

export function renderStorySpaceSubPage({ qb = null, compact = false } = {}) {
  const storyGenderNorm = normalizeStoryGenderPref(ui.storyGenderPref);
  const storyGenderVal = ui.storyGenderDraft !== null
    ? ui.storyGenderDraft
    : storyGenderNorm.value;
  const isGenderDirty = (raw) => {
    const n = normalizeStoryGenderPref(raw);
    return n.value !== storyGenderNorm.value || n.mode !== storyGenderNorm.mode;
  };
  let storyGenderApplyBtn = null;
  const syncGenderApplyBtn = (raw) => {
    if (!storyGenderApplyBtn) return;
    const dirty = isGenderDirty(raw);
    storyGenderApplyBtn.disabled = !dirty;
    storyGenderApplyBtn.textContent = dirty ? '保存' : '✓ 已保存';
    storyGenderApplyBtn.classList?.toggle('qh-btn--teal', dirty);
    storyGenderApplyBtn.classList?.toggle('qh-btn--paper', !dirty);
  };
  const storyGenderInput = el(
    'input',
    'qh-setting-text-input qh-setting-story-gender-input',
    null,
    {
      type: 'text',
      maxlength: String(STORY_GENDER_MAX_LEN),
      value: storyGenderVal,
      placeholder: '留空随机，可填任意性别、年龄或气质（如少女、无性别）',
      'aria-label': '原创剧情主角性别偏好',
    },
    {
      compositionstart: () => {
        ps.storyGenderComposing = true;
      },
      compositionend: (ev) => {
        ps.storyGenderComposing = false;
        ui.storyGenderDraft = ev.target.value;
        syncGenderApplyBtn(ev.target.value);
        if (ps.pendingDeferredRefresh) {
          ps.pendingDeferredRefresh = false;
          render();
        }
      },
      input: (ev) => {
        ui.storyGenderDraft = ev.target.value;
        syncGenderApplyBtn(ev.target.value);
      },
      blur: () => {
        ps.storyGenderComposing = false;
      },
      keydown: (e) => {
        if (e.isComposing || e.keyCode === 229) {
          if (e.key === 'Escape') e.stopPropagation();
          return;
        }
        if (e.key === 'Enter') {
          e.preventDefault();
          if (isGenderDirty(storyGenderInput.value)) {
            switchStoryGenderPref(storyGenderInput.value);
          }
        }
      },
    },
  );
  const initialGenderDirty = isGenderDirty(storyGenderVal);
  storyGenderApplyBtn = el(
    'button',
    'qh-btn qh-btn--sm qh-setting-story-gender-apply ' + (initialGenderDirty ? 'qh-btn--teal' : 'qh-btn--paper'),
    initialGenderDirty ? '保存' : '✓ 已保存',
    { type: 'button', disabled: !initialGenderDirty },
    {
      mousedown: (ev) => ev.preventDefault(),
      click: () => switchStoryGenderPref(storyGenderInput.value),
    },
  );

  const quietZoneList = Array.isArray(ui.customQuietZones) ? ui.customQuietZones : [];
  const quietZoneInput = el(
    'input',
    'qh-setting-text-input qh-setting-quiet-zone-input',
    null,
    {
      type: 'text',
      maxlength: String(QUIET_ZONE_MAX_LEN),
      value: ui.quietZoneDraft || '',
      placeholder: '补充自定义私密/核心据点名（如星屑茶亭，≤24字）',
      'aria-label': '添加自定义静默空间',
    },
    {
      compositionstart: () => {
        ps.quietZoneComposing = true;
      },
      compositionend: (ev) => {
        ps.quietZoneComposing = false;
        ui.quietZoneDraft = ev.target.value;
        if (ps.pendingDeferredRefresh) {
          ps.pendingDeferredRefresh = false;
          render();
        }
      },
      input: (ev) => {
        ui.quietZoneDraft = ev.target.value;
      },
      blur: () => {
        ps.quietZoneComposing = false;
      },
      keydown: (e) => {
        if (e.isComposing || e.keyCode === 229) {
          if (e.key === 'Escape') e.stopPropagation();
          return;
        }
        if (e.key === 'Enter') {
          e.preventDefault();
          addCustomQuietZone(quietZoneInput.value);
        }
      },
    },
  );
  const quietZoneChipsNode = quietZoneList.length
    ? el(
      'div',
      'qh-quiet-zone-chips',
      quietZoneList.map((zone) => el(
        'span',
        'qh-quiet-zone-chip',
        [
          el('span', 'qh-quiet-zone-chip-name', zone),
          el(
            'button',
            'qh-quiet-zone-chip-del',
            '×',
            { type: 'button', title: `移出「${zone}」`, 'aria-label': `移出静默空间 ${zone}` },
            { click: () => removeCustomQuietZone(zone) },
          ),
        ],
      )),
    )
    : el('div', 'qh-quiet-zone-empty', '尚未手动添加自定义静默空间（也可直接在委托板顶部当前位置旁一键点击「设为静默」）。');

  let curLocQuickBar = null;
  if (qb && !qb.noLocation && qb.quietTargetName) {
    const targetName = String((qb.quietSpaceReason === 'custom' ? qb.quietSpaceMatched : '') || qb.quietTargetName || qb.regionName || '').trim();
    let curLocAction = null;
    if (qb.isQuietSpace && qb.quietSpaceReason === 'custom') {
      curLocAction = el(
        'button',
        'qh-region-quiet-btn is-active',
        '已静默 ×',
        { type: 'button', title: `点击取消「${targetName}」的静默标记` },
        { click: () => removeCustomQuietZone(targetName) },
      );
    } else if (qb.isQuietSpace) {
      curLocAction = el('span', 'qh-region-quiet-pill', '内置静默空间');
    } else if (targetName) {
      curLocAction = el(
        'button',
        'qh-region-quiet-btn',
        '设为静默',
        { type: 'button', title: `将当前所在「${targetName}」加入自定义静默空间` },
        { click: () => addCustomQuietZone(targetName) },
      );
    }
    if (curLocAction) {
      curLocQuickBar = el('div', 'qh-story-space-cur-loc', [
        el('span', null, ['当前位置：', el('span', 'qh-story-space-cur-loc-name', qb.regionName || targetName)]),
        curLocAction,
      ]);
    }
  }

  const genderLabel = storyGenderNorm.mode === 'random' ? '随机' : storyGenderNorm.value;
  const hasAnyPref = storyGenderNorm.mode !== 'random' || quietZoneList.length > 0;
  const topBar = el('div', 'qh-cust-topbar', [
    el(
      'button',
      'qh-btn qh-btn--xs qh-btn--paper qh-cust-back-btn',
      '← 返回委托板',
      { type: 'button' },
      {
        click: () => {
          ui.boardSubPage = '';
          ui.storyGenderDraft = null;
          ui.quietZoneDraft = '';
          ps.storyGenderComposing = false;
          ps.quietZoneComposing = false;
          render({ resetScroll: true });
        },
      },
    ),
    el('div', 'qh-cust-topbar-title', '剧情与空间设置'),
    el(
      'span',
      'qh-cust-topbar-pill' + (hasAnyPref ? ' is-active' : ''),
      `性别：${genderLabel} · 静默 ${quietZoneList.length} 处`,
    ),
  ]);

  const genderStatusBar = el('div', 'qh-story-space-cur-loc qh-story-gender-status', [
    el('span', 'qh-story-gender-status-left', [
      '当前生效：',
      storyGenderNorm.mode === 'random'
        ? el('span', 'qh-story-space-cur-loc-name', '随机（1:1 均衡男女与年龄）')
        : el('span', 'qh-story-gender-active-pill', storyGenderNorm.value),
    ]),
    storyGenderNorm.mode !== 'random'
      ? el(
        'button',
        'qh-region-quiet-btn',
        '恢复随机',
        { type: 'button', title: '清除自定义性别偏好，恢复 1:1 真随机' },
        { click: () => switchStoryGenderPref('') },
      )
      : null,
  ]);

  const storyPrefSection = el('section', 'qh-setting-group qh-cust-section', [
    el('div', 'qh-sheet-kicker', 'STORY PREFERENCES · 剧情与偶遇偏好'),
    el('h2', 'qh-sheet-title', '原创剧情主角性别'),
    genderStatusBar,
    el(
      'div',
      'qh-setting-gender-pills',
      STORY_GENDER_PRESETS.map((preset) => {
        const active = preset.id === 'random'
          ? storyGenderNorm.mode === 'random'
          : (preset.id === 'neutral'
            ? (storyGenderNorm.mode === 'custom' && storyGenderNorm.value === preset.raw)
            : storyGenderNorm.mode === preset.id);
        return el(
          'button',
          'qh-setting-gender-pill' + (active ? ' is-active' : ''),
          [
            el('span', null, preset.label),
            preset.badge ? el('span', 'qh-setting-choice-badge', preset.badge) : null,
          ],
          {
            type: 'button',
            role: 'radio',
            'aria-checked': active ? 'true' : 'false',
            'data-story-gender': preset.id,
          },
          {
            mousedown: (ev) => ev.preventDefault(),
            click: () => switchStoryGenderPref(preset.raw),
          },
        );
      }),
      { role: 'radiogroup', 'aria-label': '原创剧情主角性别快捷预设' },
    ),
    el('div', 'qh-setting-ver-row', [
      storyGenderInput,
      storyGenderApplyBtn,
    ]),
    el(
      'div',
      'qh-setting-hint',
      '同时作用于「旅途擦肩」偶遇过客与「启幕台」原创主角；留空时按 1:1 真随机，指定世界书角色不受影响。纯本地浏览器保存，不写入存档。',
    ),
  ]);

  const quietSpaceSection = el('section', 'qh-setting-group qh-cust-section', [
    el('div', 'qh-sheet-kicker', 'QUIET ZONES · 静默空间管理'),
    el('h2', 'qh-sheet-title', `自定义静默空间（${quietZoneList.length}/${QUIET_ZONES_MAX_COUNT}）`),
    curLocQuickBar,
    el('div', 'qh-setting-ver-row', [
      quietZoneInput,
      el(
        'button',
        'qh-btn qh-btn--sm qh-btn--teal qh-setting-quiet-zone-add',
        '添加',
        { type: 'button' },
        {
          mousedown: (ev) => ev.preventDefault(),
          click: () => addCustomQuietZone(quietZoneInput.value),
        },
      ),
    ]),
    quietZoneChipsNode,
    el(
      'div',
      'qh-setting-hint',
      '已内置识别向日葵之居、图书馆之梦、虚空回廊、白梦之庭、禁忌书库、纯白庭院、摇篮之梦、神国、意识/随身空间及纯私室；此处用于补充自定义核心据点或私密空间，纯本地保存不污染存档。',
    ),
  ]);

  if (compact) {
    return el('div', 'qh-mobile-scroll qh-pocket-customize', [
      topBar,
      storyPrefSection,
      el('div', 'qh-setting-divider'),
      quietSpaceSection,
    ]);
  }

  return el('div', 'qh-customize-wrap', [
    topBar,
    el('div', 'qh-spread qh-spread--customize', [
      el('section', 'qh-page-sheet qh-page-left', [storyPrefSection]),
      el('div', 'qh-spine-crease', null, { 'aria-hidden': 'true' }),
      el('section', 'qh-page-sheet qh-page-right', [quietSpaceSection]),
    ]),
  ]);
}

export function renderSettingsView({ compact }) {
  const meta = getVersionMeta();
  const verVal = ui.verDraftText !== null
    ? ui.verDraftText
    : (meta.overrideRef || meta.loadedRef || meta.defaultRef);

  const entryGroup = el('section', 'qh-setting-group', [
    el('div', 'qh-sheet-kicker', 'APPEARANCE & ENTRY · 外观与入口偏好'),
    el('h2', 'qh-sheet-title', '外观与入口偏好'),
    el('div', 'qh-setting-label', '手记皮肤主题'),
    el('div', 'qh-setting-choices qh-setting-choices--3', [
      el(
        'button',
        'qh-setting-choice' + (ui.themePref === THEME_PREFS.LIGHT ? ' is-active' : ''),
        [
          el('div', 'qh-setting-choice-top', [
            el('span', 'qh-theme-swatch is-light', null, { 'aria-hidden': 'true' }),
            el('span', 'qh-setting-choice-name', '暖昼羊皮'),
            el('span', 'qh-setting-choice-badge', '默认'),
          ]),
          el('div', 'qh-setting-choice-desc', '胡桃皮框与暖米羊皮纸'),
        ],
        {
          type: 'button',
          role: 'radio',
          'aria-checked': ui.themePref === THEME_PREFS.LIGHT ? 'true' : 'false',
          'data-theme-pref': THEME_PREFS.LIGHT,
        },
        { click: () => switchThemePref(THEME_PREFS.LIGHT) },
      ),
      el(
        'button',
        'qh-setting-choice' + (ui.themePref === THEME_PREFS.DARK ? ' is-active' : ''),
        [
          el('div', 'qh-setting-choice-top', [
            el('span', 'qh-theme-swatch is-dark', null, { 'aria-hidden': 'true' }),
            el('span', 'qh-setting-choice-name', '暮夜炭纸'),
          ]),
          el('div', 'qh-setting-choice-desc', '黑曜皮面与暗炭纸，夜间护眼'),
        ],
        {
          type: 'button',
          role: 'radio',
          'aria-checked': ui.themePref === THEME_PREFS.DARK ? 'true' : 'false',
          'data-theme-pref': THEME_PREFS.DARK,
        },
        { click: () => switchThemePref(THEME_PREFS.DARK) },
      ),
      el(
        'button',
        'qh-setting-choice' + (ui.themePref === THEME_PREFS.AUTO ? ' is-active' : ''),
        [
          el('div', 'qh-setting-choice-top', [
            el('span', 'qh-theme-swatch is-auto', null, { 'aria-hidden': 'true' }),
            el('span', 'qh-setting-choice-name', '跟随系统'),
          ]),
          el('div', 'qh-setting-choice-desc', '随设备深浅模式自动切换'),
        ],
        {
          type: 'button',
          role: 'radio',
          'aria-checked': ui.themePref === THEME_PREFS.AUTO ? 'true' : 'false',
          'data-theme-pref': THEME_PREFS.AUTO,
        },
        { click: () => switchThemePref(THEME_PREFS.AUTO) },
      ),
    ]),
    el('div', 'qh-setting-divider'),
    el('div', 'qh-setting-label', '面板入口位置'),
    el('div', 'qh-setting-choices qh-setting-choices--3', [
      el(
        'button',
        'qh-setting-choice' + (ui.entryMode === ENTRY_MODES.FAB ? ' is-active' : ''),
        [
          el('div', 'qh-setting-choice-top', [
            el('span', 'qh-setting-choice-name', '手记 + 线索栏'),
            el('span', 'qh-setting-choice-badge', '默认'),
          ]),
          el('div', 'qh-setting-choice-desc', '边缘悬浮小书本，有线索时可抽出双行快捷栏'),
        ],
        {
          type: 'button',
          role: 'radio',
          'aria-checked': ui.entryMode === ENTRY_MODES.FAB ? 'true' : 'false',
          'data-mode': ENTRY_MODES.FAB,
        },
        { click: () => switchEntryMode(ENTRY_MODES.FAB) },
      ),
      el(
        'button',
        'qh-setting-choice' + (ui.entryMode === ENTRY_MODES.FAB_MIN ? ' is-active' : ''),
        [
          el('div', 'qh-setting-choice-top', [
            el('span', 'qh-setting-choice-name', '极简手记'),
          ]),
          el('div', 'qh-setting-choice-desc', '只保留纯净悬浮小书本，关闭侧边线索快捷栏'),
        ],
        {
          type: 'button',
          role: 'radio',
          'aria-checked': ui.entryMode === ENTRY_MODES.FAB_MIN ? 'true' : 'false',
          'data-mode': ENTRY_MODES.FAB_MIN,
        },
        { click: () => switchEntryMode(ENTRY_MODES.FAB_MIN) },
      ),
      el(
        'button',
        'qh-setting-choice' + (ui.entryMode === ENTRY_MODES.WAND ? ' is-active' : ''),
        [
          el('div', 'qh-setting-choice-top', [
            el('span', 'qh-setting-choice-name', '魔法棒菜单'),
          ]),
          el('div', 'qh-setting-choice-desc', '隐藏悬浮本，由左下角魔法棒菜单打开'),
        ],
        {
          type: 'button',
          role: 'radio',
          'aria-checked': ui.entryMode === ENTRY_MODES.WAND ? 'true' : 'false',
          'data-mode': ENTRY_MODES.WAND,
        },
        { click: () => switchEntryMode(ENTRY_MODES.WAND) },
      ),
    ]),
    ...(ui.entryMode !== ENTRY_MODES.WAND
      ? [
          el('div', 'qh-setting-label', '外部线索动态提示'),
          el('div', 'qh-setting-choices', [
            el(
              'button',
              'qh-setting-choice' + (ui.clueNotifyEnabled ? ' is-active' : ''),
              [
                el('div', 'qh-setting-choice-top', [
                  el('span', 'qh-setting-choice-name', '开启 4 秒提示'),
                  el('span', 'qh-setting-choice-badge', '默认'),
                ]),
                el('div', 'qh-setting-choice-desc', '展开栏第二行闪字，收起/极简书本冒对话气泡'),
              ],
              {
                type: 'button',
                role: 'radio',
                'aria-checked': ui.clueNotifyEnabled ? 'true' : 'false',
                'data-clue-notify': 'on',
              },
              { click: () => switchClueNotify(true) },
            ),
            el(
              'button',
              'qh-setting-choice' + (!ui.clueNotifyEnabled ? ' is-active' : ''),
              [
                el('div', 'qh-setting-choice-top', [
                  el('span', 'qh-setting-choice-name', '关闭提示'),
                ]),
                el('div', 'qh-setting-choice-desc', '获得或更新线索时不弹气泡、不闪字'),
              ],
              {
                type: 'button',
                role: 'radio',
                'aria-checked': !ui.clueNotifyEnabled ? 'true' : 'false',
                'data-clue-notify': 'off',
              },
              { click: () => switchClueNotify(false) },
            ),
          ]),
        ]
      : [
          el(
            'div',
            'qh-setting-hint',
            '切换为「魔法棒」后不再显示悬浮本；点击聊天输入框左下角魔法棒图标中的「任务情报」即可重新打开手记。',
          ),
        ]),
    el('div', 'qh-setting-divider'),
    el('div', 'qh-setting-label', '手记开合动画'),
    el('div', 'qh-setting-choices', [
      el(
        'button',
        'qh-setting-choice' + (ui.motionEnabled ? ' is-active' : ''),
        [
          el('div', 'qh-setting-choice-top', [
            el('span', 'qh-setting-choice-name', '开启书脊展开'),
            el('span', 'qh-setting-choice-badge', '默认'),
          ]),
          el('div', 'qh-setting-choice-desc', 'PC 端播放约 300ms 对开合拢动效，移动端轻盈淡入'),
        ],
        {
          type: 'button',
          role: 'radio',
          'aria-checked': ui.motionEnabled ? 'true' : 'false',
          'data-motion': 'on',
        },
        { click: () => switchMotionPref(true) },
      ),
      el(
        'button',
        'qh-setting-choice' + (!ui.motionEnabled ? ' is-active' : ''),
        [
          el('div', 'qh-setting-choice-top', [
            el('span', 'qh-setting-choice-name', '关闭动画'),
          ]),
          el('div', 'qh-setting-choice-desc', '瞬时展开与关闭手记，零动效开销'),
        ],
        {
          type: 'button',
          role: 'radio',
          'aria-checked': !ui.motionEnabled ? 'true' : 'false',
          'data-motion': 'off',
        },
        { click: () => switchMotionPref(false) },
      ),
    ]),
    el('div', 'qh-setting-divider'),
    el('div', 'qh-setting-label', '预期收益显示'),
    el('div', 'qh-setting-choices', [
      el(
        'button',
        'qh-setting-choice' + (ui.rewardDisplayMode === REWARD_DISPLAY_MODES.MYSTERY ? ' is-active' : ''),
        [
          el('div', 'qh-setting-choice-top', [
            el('span', 'qh-setting-choice-name', '神秘品质盲盒'),
            el('span', 'qh-setting-choice-badge', '默认'),
          ]),
          el('div', 'qh-setting-choice-desc', '仅展示品质色信封与封口印，已兑现后自动拆封揭晓，修改模式临时展开'),
        ],
        {
          type: 'button',
          role: 'radio',
          'aria-checked': ui.rewardDisplayMode === REWARD_DISPLAY_MODES.MYSTERY ? 'true' : 'false',
          'data-reward-display': REWARD_DISPLAY_MODES.MYSTERY,
        },
        { click: () => switchRewardDisplayMode(REWARD_DISPLAY_MODES.MYSTERY) },
      ),
      el(
        'button',
        'qh-setting-choice' + (ui.rewardDisplayMode === REWARD_DISPLAY_MODES.DETAIL ? ' is-active' : ''),
        [
          el('div', 'qh-setting-choice-top', [
            el('span', 'qh-setting-choice-name', '完整明文列表'),
          ]),
          el('div', 'qh-setting-choice-desc', '直接列出每栏预期收益名称与数量'),
        ],
        {
          type: 'button',
          role: 'radio',
          'aria-checked': ui.rewardDisplayMode === REWARD_DISPLAY_MODES.DETAIL ? 'true' : 'false',
          'data-reward-display': REWARD_DISPLAY_MODES.DETAIL,
        },
        { click: () => switchRewardDisplayMode(REWARD_DISPLAY_MODES.DETAIL) },
      ),
    ]),
    el('div', 'qh-setting-divider'),
    el('div', 'qh-setting-label', '任务奖励尺度'),
    el('div', 'qh-setting-choices', [
      el(
        'button',
        'qh-setting-choice' + (ui.rewardScale === REWARD_SCALES.STANDARD ? ' is-active' : ''),
        [
          el('div', 'qh-setting-choice-top', [
            el('span', 'qh-setting-choice-name', '原版写实'),
            el('span', 'qh-setting-choice-badge', '默认'),
          ]),
          el('div', 'qh-setting-choice-desc', '遵循原版价格与低阶装备限制，D/C 级不发放武器与防具，品质按任务等级封顶'),
        ],
        {
          type: 'button',
          role: 'radio',
          'aria-checked': ui.rewardScale === REWARD_SCALES.STANDARD ? 'true' : 'false',
          'data-reward-scale': REWARD_SCALES.STANDARD,
        },
        { click: () => switchRewardScale(REWARD_SCALES.STANDARD) },
      ),
      el(
        'button',
        'qh-setting-choice' + (ui.rewardScale === REWARD_SCALES.GENEROUS ? ' is-active' : ''),
        [
          el('div', 'qh-setting-choice-top', [
            el('span', 'qh-setting-choice-name', '丰厚越级'),
          ]),
          el('div', 'qh-setting-choice-desc', '剧情篇章终局（及既有剧情任务）核心回报品质可 +1 档，仍遵循委托人财力与合理来源限制'),
        ],
        {
          type: 'button',
          role: 'radio',
          'aria-checked': ui.rewardScale === REWARD_SCALES.GENEROUS ? 'true' : 'false',
          'data-reward-scale': REWARD_SCALES.GENEROUS,
        },
        { click: () => switchRewardScale(REWARD_SCALES.GENEROUS) },
      ),
    ], { role: 'radiogroup', 'aria-label': '任务奖励尺度' }),
    el('div', 'qh-setting-divider'),
    el('div', 'qh-setting-label', '正文线索高亮'),
    el('div', 'qh-setting-choices', [
      el(
        'button',
        'qh-setting-choice' + (ui.clueHighlightEnabled ? ' is-active' : ''),
        [
          el('div', 'qh-setting-choice-top', [
            el('span', 'qh-setting-choice-name', '开启轻标'),
            el('span', 'qh-setting-choice-badge', '默认'),
          ]),
          el('div', 'qh-setting-choice-desc', '任务推进时用细下划线轻标正文异常细节，随酒馆主题配色'),
        ],
        {
          type: 'button',
          role: 'radio',
          'aria-checked': ui.clueHighlightEnabled ? 'true' : 'false',
          'data-clue-highlight': 'on',
        },
        { click: () => switchClueHighlight(true) },
      ),
      el(
        'button',
        'qh-setting-choice' + (!ui.clueHighlightEnabled ? ' is-active' : ''),
        [
          el('div', 'qh-setting-choice-top', [
            el('span', 'qh-setting-choice-name', '关闭标注'),
          ]),
          el('div', 'qh-setting-choice-desc', '不注入正文线索规则，并同步隐去历史楼层下划线'),
        ],
        {
          type: 'button',
          role: 'radio',
          'aria-checked': !ui.clueHighlightEnabled ? 'true' : 'false',
          'data-clue-highlight': 'off',
        },
        { click: () => switchClueHighlight(false) },
      ),
    ], { role: 'radiogroup', 'aria-label': '正文线索高亮' }),
  ]);

  const verInput = el(
    'input',
    'qh-setting-ver-input',
    null,
    {
      type: 'text',
      value: verVal,
      list: 'qh-setting-ver-list',
      placeholder: `${DEFAULT_SCRIPT_REF} 或 ${BASELINE_SCRIPT_TAG}`,
      'aria-label': '输入脚本版本号',
    },
    {
      compositionstart: () => {
        ps.verComposing = true;
      },
      compositionend: (ev) => {
        ps.verComposing = false;
        ui.verDraftText = ev.target.value;
        if (ps.pendingDeferredRefresh) {
          ps.pendingDeferredRefresh = false;
          render();
        }
      },
      blur: (ev) => {
        ps.verComposing = false;
        ui.verDraftText = ev.target.value;
      },
      input: (ev) => {
        ui.verDraftText = ev.target.value;
      },
      keydown: (e) => {
        if (e.isComposing || e.keyCode === 229) {
          if (e.key === 'Escape') e.stopPropagation();
          return;
        }
        if (e.key === 'Enter') {
          e.preventDefault();
          void applyScriptRef(verInput.value);
        }
      },
    },
  );

  const verGroup = el('section', 'qh-setting-group', [
    el('div', 'qh-sheet-kicker', 'DIAGNOSTICS & VERSION · 世界书与脚本版本'),
    el('h2', 'qh-sheet-title', '兼容性检查与版本'),
    el('div', 'qh-setting-wb-box', [
      el('div', 'qh-setting-wb-row', [
        el('div', 'qh-setting-wb-ver', '当前世界书：检测中…'),
        el('span', 'qh-setting-wb-badge is-muted', '检测中'),
      ]),
      el('div', 'qh-setting-ver-line', [
        el('div', 'qh-setting-ver-meta', `当前脚本：${SCRIPT_VERSION}`),
        el(
          'button',
          'qh-setting-ver-check',
          '检查更新',
          { type: 'button', title: '绕过 5 分钟缓存立即检查远端版本' },
          { click: () => void refreshLatestTag({ force: true, notifyResult: true }) },
        ),
      ]),
      el('div', 'qh-setting-wb-compat-row', [
        el('div', 'qh-setting-wb-compat', ''),
        el(
          'button',
          'qh-setting-wb-compat-btn',
          '',
          { type: 'button', hidden: true },
          {
            click: (e) => {
              const targetRef = e?.currentTarget?.dataset?.ref || '';
              if (targetRef) void applyScriptRef(targetRef);
            },
          },
        ),
      ], { hidden: true }),
      el('div', 'qh-setting-wb-sub', '正在检查当前启用的世界书条目…'),
    ]),
    el('div', 'qh-setting-ver-actions', [
      el(
        'button',
        'qh-setting-wb-compat-btn qh-setting-ver-persist',
        '',
        { type: 'button', hidden: true },
        {
          click: (e) => {
            const targetRef = e?.currentTarget?.dataset?.ref || '';
            if (targetRef) void persistScriptRefToHost(targetRef);
          },
        },
      ),
    ], { hidden: true }),
    el('div', 'qh-setting-ver-feedback', '', { hidden: true }),
    el('div', 'qh-setting-ver-adv', [
      el(
        'button',
        'qh-setting-ver-adv-toggle',
        ui.verAdvancedOpen ? '▾ 收起手动切换与高级工具' : '▸ 手动切换指定版本 / 高级工具',
        { type: 'button', 'aria-expanded': ui.verAdvancedOpen ? 'true' : 'false' },
        {
          click: () => {
            ui.verAdvancedOpen = !ui.verAdvancedOpen;
            syncVersionControls();
          },
        },
      ),
      el(
        'div',
        'qh-setting-ver-adv-body',
        [
          el('datalist', null, null, { id: 'qh-setting-ver-list' }),
          el('div', 'qh-setting-ver-row', [
            verInput,
            el(
              'button',
              'qh-btn qh-btn--sm qh-btn--teal qh-setting-ver-apply',
              '切换版本',
              { type: 'button' },
              { click: () => void applyScriptRef(verInput.value) },
            ),
          ]),
          el('div', 'qh-setting-ver-adv-foot', [
            el(
              'button',
              'qh-setting-ver-copy',
              '复制 import',
              { type: 'button', title: '复制当前选中版本的单行 import 直链脚本' },
              { click: () => void copyImportSnippetForRef(verInput.value) },
            ),
            el('span', 'qh-setting-hint qh-setting-ver-hint', '用于回退历史 Tag 或切换测试分支'),
          ]),
        ],
        { hidden: !ui.verAdvancedOpen },
      ),
    ]),
  ]);

  const editGroup = el('section', 'qh-setting-group', [
    el('div', 'qh-sheet-kicker', 'EDIT MODE · 数据纠错与词条维护'),
    el('h2', 'qh-sheet-title', '修改模式'),
    el('div', 'qh-setting-choices', [
      el(
        'button',
        'qh-setting-choice' + (!ui.questEditRewards ? ' is-active' : ''),
        [
          el('div', 'qh-setting-choice-top', [
            el('span', 'qh-setting-choice-name', '关闭修改'),
            el('span', 'qh-setting-choice-badge', '默认'),
          ]),
          el('div', 'qh-setting-choice-desc', '防误触保护，保持只读与神秘盲盒状态'),
        ],
        {
          type: 'button',
          role: 'radio',
          'aria-checked': !ui.questEditRewards ? 'true' : 'false',
          'data-edit-mode': 'off',
        },
        { click: () => switchEditMode(false) },
      ),
      el(
        'button',
        'qh-setting-choice' + (ui.questEditRewards ? ' is-active' : ''),
        [
          el('div', 'qh-setting-choice-top', [
            el('span', 'qh-setting-choice-name', '开启修改'),
          ]),
          el('div', 'qh-setting-choice-desc', '可在「委托板」调整已接取收益、「风物志」删除词条'),
        ],
        {
          type: 'button',
          role: 'radio',
          'aria-checked': ui.questEditRewards ? 'true' : 'false',
          'data-edit-mode': 'on',
        },
        { click: () => switchEditMode(true) },
      ),
    ]),
    el(
      'div',
      'qh-setting-hint',
      '开启后，已接取任务的神秘盲盒将临时展开明文以便核对点击；合上手记或切换对话后会自动恢复关闭防误触。',
    ),
  ]);

  if (compact) {
    return el('div', 'qh-mobile-scroll qh-pocket-settings', [entryGroup, editGroup, verGroup]);
  }

  return el('div', 'qh-spread qh-spread--settings', [
    el('section', 'qh-page-sheet qh-page-left', [
      el('div', 'qh-setting-stack', [entryGroup]),
    ]),
    el('div', 'qh-spine-crease', null, { 'aria-hidden': 'true' }),
    el('section', 'qh-page-sheet qh-page-right', [
      el('div', 'qh-setting-stack', [verGroup, el('div', 'qh-setting-divider'), editGroup]),
    ]),
  ]);
}
