// 委托板二级页「剧情与空间设置」（原创剧情主角性别偏好 + 自定义静默空间管理）。

import { el } from '../panelViews.js';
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
import * as host from '../host.js';
import {
  ui,
  ps,
  render,
  toast,
} from './panelStore.js';

export function switchStoryGenderPref(raw) {
  const prev = normalizeStoryGenderPref(ui.storyGenderPref);
  const next = writeStoryGenderPref(host.writeStorage, raw);
  const changed = next.value !== prev.value || next.mode !== prev.mode;
  ui.storyGenderPref = next.value;
  ui.storyGenderDraft = null;
  ps.storyGenderComposing = false;
  render({ skipInputRestore: true });
  if (changed) {
    const shortVal = next.value.length > 18 ? `${next.value.slice(0, 18)}…` : next.value;
    toast(
      next.mode === 'random'
        ? '原创剧情主角性别已恢复为「随机」（旅途擦肩与启幕台均按 1:1 真随机）'
        : `原创剧情主角性别已设为「${shortVal}」（同时作用于旅途擦肩与启幕台）`,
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
  let storyGenderCountEl = null;
  const formatGenderCount = (raw) => `${String(raw ?? '').length} / ${STORY_GENDER_MAX_LEN} 字`;
  const syncGenderApplyBtn = (raw) => {
    if (storyGenderCountEl) {
      const len = String(raw ?? '').length;
      storyGenderCountEl.textContent = formatGenderCount(raw);
      storyGenderCountEl.classList?.toggle('is-near-limit', len >= STORY_GENDER_MAX_LEN);
    }
    if (!storyGenderApplyBtn) return;
    const dirty = isGenderDirty(raw);
    storyGenderApplyBtn.disabled = !dirty;
    storyGenderApplyBtn.textContent = dirty ? '保存' : '✓ 已保存';
    storyGenderApplyBtn.classList?.toggle('qh-btn--teal', dirty);
    storyGenderApplyBtn.classList?.toggle('qh-btn--paper', !dirty);
  };
  const storyGenderInput = el(
    'textarea',
    'qh-setting-text-input qh-setting-story-gender-input',
    null,
    {
      rows: '3',
      maxlength: String(STORY_GENDER_MAX_LEN),
      value: storyGenderVal,
      placeholder: `留空则随机；可填性别、年龄、气质或外貌等偏好（如少女、无性别），字数上限 ${STORY_GENDER_MAX_LEN} 字`,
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
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          if (isGenderDirty(storyGenderInput.value)) {
            switchStoryGenderPref(storyGenderInput.value);
          }
        }
      },
    },
  );
  const initialGenderDirty = isGenderDirty(storyGenderVal);
  storyGenderCountEl = el(
    'div',
    'qh-story-gender-count' + (String(storyGenderVal || '').length >= STORY_GENDER_MAX_LEN ? ' is-near-limit' : ''),
    formatGenderCount(storyGenderVal),
  );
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
  const shortGenderLabel = genderLabel.length > 10 ? `${genderLabel.slice(0, 10)}…` : genderLabel;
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
      `性别：${shortGenderLabel} · 静默 ${quietZoneList.length} 处`,
      { title: `性别：${genderLabel} · 静默 ${quietZoneList.length} 处` },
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
    el('div', 'qh-story-gender-editor', [
      storyGenderInput,
      el('div', 'qh-story-gender-editor-foot', [
        storyGenderCountEl,
        storyGenderApplyBtn,
      ]),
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
