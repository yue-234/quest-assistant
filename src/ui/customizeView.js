// 委托定制二级页（行动立场、关注方向、风格偏好预设与词条明细三级页）。

import {
  PREF_GROUPS,
  PREF_GROUP_MODES,
  MICRO_DISPLAY_GROUPS,
  MICRO_ROLES,
  MICRO_ROLE_LABELS,
  MIN_ENABLED_MICROS,
  MIN_ENABLED_PERFORMANCE_MICROS,
  MIN_ENABLED_TACTICAL_MICROS,
  SKELETON_CATALOG,
  MICRO_CATALOG,
  PREF_PRESETS,
  countEnabledMicroRoles,
  normalizeQuestGenPrefs,
  isDefaultQuestGenPrefs,
  isMatchingQuestPrefs,
  isMatchingPreset,
  validateQuestGenPrefs,
  summarizeQuestGenPrefs,
  exportQuestPrefsBundle,
} from '../questPrefs.js';
import { el, renderNoteCallout } from './domPrimitives.js';

const FOCUS_QUICK_IDEAS = [
  '黑市地下悬赏',
  '反派劫掠渗透',
  '清剿魔物巢穴',
  '稀材采掘锻造',
  '秘境异常探索',
  '工坊商贸经营',
];

const STANCE_OPTIONS = [
  {
    key: 'auto',
    label: '随人设自动',
    hint: '按当前角色身份、职业专长与近期实际行事倾向自然切换明面委托或地下机会（新档默认）',
  },
  {
    key: 'order',
    label: '常规秩序',
    hint: '锁定城镇公开告示、守序冒险与常规地区委托生态',
  },
  {
    key: 'underworld',
    label: '地下与反派',
    hint: '强制切向黑市悬赏、地下密托、无雇主主动机会与双向词条颠覆（21 骨架全保留，仅切渠道与演绎视角）',
  },
];


export function renderQuestCustomizeView({
  focus = { text: '', mode: 'long', active: false },
  focusDraftText = null,
  focusDraftMode = null,
  stance = 'auto',
  rescanState = null,
  savedPrefs,
  draftPrefs,
  prefsDetailOpen = false,
  hasUnsavedPrefs = false,
  compact = false,
  customPresets = [],
  custPresetPanel = '',
  custPresetNameDraft = '',
  custRenamingId = '',
  custExportMode = 'single',
  custIoText = '',
  custIoError = '',
  custConfirmDeleteId = '',
  onBack,
  onBackDetail,
  onStanceChange,
  onFocusDraftChange,
  onFocusModeChange,
  onFocusCompose,
  onFocusSave,
  onFocusClear,
  onRescanFromCustomize,
  onCancelRescanFromCustomize,
  onUpdateDraftPrefs,
  onApplyPreset,
  onToggleDetail,
  onSavePrefs,
  onResetPrefs,
  onCancelFocusEsc,
  onOpenCustomPanel,
  onCustomNameDraftChange,
  onCustomPresetSave,
  onCustomPresetApply,
  onCustomPresetDeleteRequest,
  onCustomPresetDeleteConfirm,
  onCustomExportModeChange,
  onCustomExportCopy,
  onCustomExportDownload,
  onCustomIoTextChange,
  onCustomImportSubmit,
  onCustomImportFile,
} = {}) {
  const curFocusText = focusDraftText !== null ? focusDraftText : (focus.active ? focus.text : '');
  const curFocusMode = focusDraftMode || (focus.active && focus.mode === 'once' ? 'once' : 'long');
  const prefs = normalizeQuestGenPrefs(draftPrefs || savedPrefs);
  const savedNorm = normalizeQuestGenPrefs(savedPrefs);
  const validation = validateQuestGenPrefs(prefs);
  const summaryText = summarizeQuestGenPrefs(savedNorm);

  const disabledSkSet = new Set(prefs.disabledSkeletons);
  const disabledMcSet = new Set(prefs.disabledMicros);
  const enabledSkCount = SKELETON_CATALOG.filter(
    (s) => prefs.groups[s.group] !== PREF_GROUP_MODES.OFF && !disabledSkSet.has(s.tag),
  ).length;
  const microRoleCounts = countEnabledMicroRoles(prefs);
  const enabledMcCount = microRoleCounts.total;
  const enabledPerfCount = microRoleCounts.performance;
  const enabledTactCount = microRoleCounts.tactical;

  const makeTopBar = (backLabel, titleText, backHandler, extraBackCls = '') => el('div', 'qh-cust-topbar', [
    el(
      'button',
      `qh-btn qh-btn--xs qh-btn--paper qh-cust-back-btn${extraBackCls ? ` ${extraBackCls}` : ''}`,
      backLabel,
      { type: 'button' },
      { click: () => backHandler?.() },
    ),
    el('div', 'qh-cust-topbar-title', titleText),
    el(
      'span',
      'qh-cust-topbar-pill' + (hasUnsavedPrefs ? ' is-dirty' : (!isDefaultQuestGenPrefs(savedNorm) ? ' is-active' : '')),
      hasUnsavedPrefs ? '风格有未保存调整' : summaryText,
    ),
  ]);

  const toggleGroupMode = (groupKey, mode) => {
    const next = normalizeQuestGenPrefs(prefs);
    next.groups[groupKey] = mode;
    if (mode !== PREF_GROUP_MODES.OFF) {
      const groupSks = SKELETON_CATALOG.filter((s) => s.group === groupKey);
      if (groupSks.length > 0 && groupSks.every((s) => next.disabledSkeletons.includes(s.tag))) {
        const groupSkTags = new Set(groupSks.map((s) => s.tag));
        next.disabledSkeletons = next.disabledSkeletons.filter((t) => !groupSkTags.has(t));
      }
    }
    onUpdateDraftPrefs?.(next);
  };

  const toggleSkeleton = (sk) => {
    const next = normalizeQuestGenPrefs(prefs);
    const groupSks = SKELETON_CATALOG.filter((s) => s.group === sk.group);
    if (next.groups[sk.group] === PREF_GROUP_MODES.OFF) {
      next.groups[sk.group] = PREF_GROUP_MODES.NORMAL;
      const keepDisabled = new Set(next.disabledSkeletons);
      for (const item of groupSks) {
        if (item.tag === sk.tag) keepDisabled.delete(item.tag);
        else keepDisabled.add(item.tag);
      }
      next.disabledSkeletons = SKELETON_CATALOG.map((s) => s.tag).filter((t) => keepDisabled.has(t));
      onUpdateDraftPrefs?.(next);
      return;
    }
    const idx = next.disabledSkeletons.indexOf(sk.tag);
    if (idx >= 0) {
      next.disabledSkeletons.splice(idx, 1);
    } else {
      next.disabledSkeletons.push(sk.tag);
      if (groupSks.every((s) => next.disabledSkeletons.includes(s.tag))) {
        next.groups[sk.group] = PREF_GROUP_MODES.OFF;
      }
    }
    onUpdateDraftPrefs?.(next);
  };

  const toggleMicro = (mc) => {
    const next = normalizeQuestGenPrefs(prefs);
    const idx = next.disabledMicros.indexOf(mc.tag);
    if (idx >= 0) next.disabledMicros.splice(idx, 1);
    else next.disabledMicros.push(mc.tag);
    onUpdateDraftPrefs?.(next);
  };

  const makePresetRow = () => el('div', 'qh-cust-presets', PREF_PRESETS.map((preset) => {
    const active = isMatchingPreset(prefs, preset.key);
    return el(
      'button',
      'qh-cust-preset-btn' + (active ? ' is-active' : ''),
      preset.label,
      { type: 'button', title: preset.desc, 'aria-pressed': active ? 'true' : 'false' },
      { click: () => onApplyPreset?.(preset.prefs) },
    );
  }));

  const makeSaveBar = () => el('div', 'qh-cust-save-bar', [
    el(
      'button',
      'qh-btn qh-btn--sm qh-btn--teal qh-cust-save-btn',
      hasUnsavedPrefs ? '保存风格偏好 *' : '保存风格偏好',
      { type: 'button', disabled: !validation.ok },
      { click: () => onSavePrefs?.(prefs) },
    ),
    el(
      'button',
      'qh-btn qh-btn--sm qh-btn--paper qh-cust-reset-btn',
      '恢复全部均衡',
      { type: 'button', disabled: isDefaultQuestGenPrefs(prefs) && !hasUnsavedPrefs },
      { click: () => onResetPrefs?.() },
    ),
  ]);

  const matchedCustomPreset = Array.isArray(customPresets)
    ? customPresets.find((cp) => cp && isMatchingQuestPrefs(prefs, cp.prefs))
    : null;

  const makeCustomPresetsSection = () => {
    const safePresets = Array.isArray(customPresets) ? customPresets : [];
    const renamingEntry = custRenamingId
      ? safePresets.find((cp) => cp && cp.id === custRenamingId)
      : null;

    let ioBox = null;
    if (custPresetPanel === 'save') {
      const nameInput = el(
        'input',
        'qh-cust-name-input',
        null,
        {
          type: 'text',
          maxlength: '24',
          value: custPresetNameDraft || '',
          placeholder: '输入方案名称（如：轻松种田流 / 暗杀潜行）',
          'aria-label': '自定义方案名称输入',
        },
        {
          input: (ev) => onCustomNameDraftChange?.(ev.target.value),
          keydown: (ev) => {
            if (ev.isComposing || ev.keyCode === 229) {
              if (ev.key === 'Escape') ev.stopPropagation();
              return;
            }
            if (ev.key === 'Enter') {
              ev.preventDefault();
              onCustomPresetSave?.(nameInput.value, custRenamingId);
            } else if (ev.key === 'Escape') {
              ev.stopPropagation();
              onOpenCustomPanel?.('');
            }
          },
        },
      );
      ioBox = el('div', 'qh-cust-io-box', [
        el(
          'div',
          'qh-cust-io-title',
          renamingEntry
            ? `重命名方案「${renamingEntry.name}」`
            : '存为命名方案（全局浏览器缓存，刷新不丢、跨存档可用；同名则覆盖更新）',
        ),
        el('div', 'qh-cust-io-name-row', [
          nameInput,
          el(
            'button',
            'qh-btn qh-btn--xs qh-btn--teal qh-cust-name-confirm',
            renamingEntry ? '确认改名' : '确定保存',
            { type: 'button' },
            { click: () => onCustomPresetSave?.(nameInput.value, custRenamingId) },
          ),
          el(
            'button',
            'qh-btn qh-btn--xs qh-btn--paper qh-cust-io-cancel',
            '取消',
            { type: 'button' },
            { click: () => onOpenCustomPanel?.('') },
          ),
        ]),
        custIoError ? el('div', 'qh-cust-io-error', custIoError) : null,
      ]);
    } else if (custPresetPanel === 'export') {
      const exportModeNow = custExportMode === 'all' && safePresets.length > 0 ? 'all' : 'single';
      const exportName = matchedCustomPreset?.name || custPresetNameDraft || summarizeQuestGenPrefs(prefs) || '自定义委托方案';
      const singleExportBlocked = exportModeNow === 'single' && !validation.ok;
      const payload = custIoText || exportQuestPrefsBundle({
        mode: exportModeNow,
        name: exportName,
        prefs,
        presets: safePresets,
      });
      const exportTextarea = el(
        'textarea',
        'qh-cust-io-textarea',
        null,
        {
          rows: '4',
          readonly: 'readonly',
          'aria-label': '导出的委托定制配置代码',
        },
        {
          click: (ev) => {
            if (typeof ev.target.select === 'function') ev.target.select();
          },
          keydown: (ev) => {
            if (ev.key === 'Escape') {
              ev.stopPropagation();
              onOpenCustomPanel?.('');
            }
          },
        },
      );
      exportTextarea.value = payload;

      ioBox = el('div', 'qh-cust-io-box', [
        el('div', 'qh-cust-io-head', [
          el('span', 'qh-cust-io-title', '导出配置（已生成便携 JSON，刷新或跨设备可随时导入）'),
          safePresets.length > 0
            ? el('div', 'qh-cust-export-modes', [
              el(
                'button',
                'qh-cust-export-mode-btn' + (exportModeNow === 'single' ? ' is-active' : ''),
                '当前方案',
                { type: 'button' },
                { click: () => onCustomExportModeChange?.('single') },
              ),
              el(
                'button',
                'qh-cust-export-mode-btn' + (exportModeNow === 'all' ? ' is-active' : ''),
                `全部命名方案 (${safePresets.length})`,
                { type: 'button' },
                { click: () => onCustomExportModeChange?.('all') },
              ),
            ])
            : null,
        ]),
        exportTextarea,
        singleExportBlocked
          ? el('div', 'qh-cust-io-error', '当前草稿未通过底线校验，直接导出后再导入会被拦截；请先满足下方校验要求或切换「全部命名方案」。')
          : null,
        el('div', 'qh-cust-io-actions', [
          el(
            'button',
            'qh-btn qh-btn--xs qh-btn--teal qh-cust-export-copy',
            '复制到剪贴板',
            { type: 'button', disabled: singleExportBlocked },
            { click: () => onCustomExportCopy?.(payload) },
          ),
          el(
            'button',
            'qh-btn qh-btn--xs qh-btn--paper qh-cust-export-download',
            '下载 .json 文件',
            { type: 'button', disabled: singleExportBlocked },
            { click: () => onCustomExportDownload?.(payload, exportModeNow === 'all' ? '全部方案' : exportName) },
          ),
          el(
            'button',
            'qh-btn qh-btn--xs qh-btn--paper qh-cust-io-cancel',
            '收起',
            { type: 'button' },
            { click: () => onOpenCustomPanel?.('') },
          ),
        ]),
      ]);
    } else if (custPresetPanel === 'import') {
      const importTextarea = el(
        'textarea',
        'qh-cust-io-textarea',
        null,
        {
          rows: '4',
          placeholder: '在此粘贴导出的 JSON 配置代码，或点击下方「选择 .json 文件」读取…',
          'aria-label': '粘贴导入的委托定制配置代码',
        },
        {
          input: (ev) => onCustomIoTextChange?.(ev.target.value),
          keydown: (ev) => {
            if (ev.isComposing || ev.keyCode === 229) {
              if (ev.key === 'Escape') ev.stopPropagation();
              return;
            }
            if (ev.key === 'Escape') {
              ev.stopPropagation();
              onOpenCustomPanel?.('');
            }
          },
        },
      );
      importTextarea.value = custIoText || '';

      const fileInput = el(
        'input',
        'qh-cust-import-file-input',
        null,
        {
          type: 'file',
          accept: '.json,application/json,text/plain',
          hidden: '',
          'aria-label': '选择导入的配置文件',
        },
        {
          change: (ev) => {
            const file = ev.target.files?.[0];
            if (file) onCustomImportFile?.(file);
            ev.target.value = '';
          },
        },
      );

      ioBox = el('div', 'qh-cust-io-box', [
        el('div', 'qh-cust-io-title', '导入配置（支持单套配置或全部方案包；自动校验底线并存入我的方案库）'),
        importTextarea,
        fileInput,
        custIoError ? el('div', 'qh-cust-io-error', custIoError) : null,
        el('div', 'qh-cust-io-actions', [
          el(
            'button',
            'qh-btn qh-btn--xs qh-btn--paper qh-cust-import-file-btn',
            '选择 .json 文件',
            { type: 'button' },
            { click: () => fileInput.click() },
          ),
          el(
            'button',
            'qh-btn qh-btn--xs qh-btn--teal qh-cust-import-submit',
            '导入并应用',
            { type: 'button' },
            { click: () => onCustomImportSubmit?.(importTextarea.value) },
          ),
          el(
            'button',
            'qh-btn qh-btn--xs qh-btn--paper qh-cust-io-cancel',
            '取消',
            { type: 'button' },
            { click: () => onOpenCustomPanel?.('') },
          ),
        ]),
      ]);
    }

    return el('div', 'qh-cust-mypresets-wrap', [
      el('div', 'qh-cust-mypresets-bar', [
        el('span', 'qh-cust-mypresets-label', '我的方案：'),
        el('div', 'qh-cust-mypresets-list', safePresets.length > 0
          ? safePresets.map((cp) => {
            const matched = isMatchingQuestPrefs(prefs, cp.prefs);
            const confirmingDel = custConfirmDeleteId === cp.id;
            return el('div', 'qh-cust-mypreset-group' + (matched ? ' is-active' : ''), [
              el(
                'button',
                'qh-cust-my-preset-btn' + (matched ? ' is-active' : ''),
                cp.name,
                {
                  type: 'button',
                  title: `${summarizeQuestGenPrefs(cp.prefs)}（点击立即应用到当前草稿）`,
                  'aria-pressed': matched ? 'true' : 'false',
                },
                { click: () => onCustomPresetApply?.(cp) },
              ),
              el(
                'button',
                'qh-cust-my-preset-op qh-cust-my-preset-rename',
                '✎',
                { type: 'button', title: `重命名「${cp.name}」`, 'aria-label': `重命名 ${cp.name}` },
                { click: () => onOpenCustomPanel?.('save', { renamingId: cp.id, name: cp.name }) },
              ),
              el(
                'button',
                'qh-cust-my-preset-op is-danger' + (confirmingDel ? ' is-confirm' : ''),
                confirmingDel ? '删?' : '×',
                {
                  type: 'button',
                  title: confirmingDel ? `再次点击确认删除「${cp.name}」` : `删除「${cp.name}」`,
                  'aria-label': confirmingDel ? `确认删除 ${cp.name}` : `删除 ${cp.name}`,
                },
                {
                  click: () => {
                    if (confirmingDel) onCustomPresetDeleteConfirm?.(cp.id);
                    else onCustomPresetDeleteRequest?.(cp.id);
                  },
                },
              ),
            ]);
          })
          : [el('span', 'qh-cust-mypresets-empty', '暂无，可将当前偏好命名保存或导入配置')]),
        el('div', 'qh-cust-mypreset-actions', [
          el(
            'button',
            'qh-cust-io-trigger qh-cust-save-named-btn' + (custPresetPanel === 'save' && !custRenamingId ? ' is-active' : ''),
            '+ 存当前',
            {
              type: 'button',
              disabled: !validation.ok,
              title: validation.ok ? '将当前自定义配置命名保存为方案（刷新不丢）' : validation.error,
            },
            {
              click: () => onOpenCustomPanel?.(
                custPresetPanel === 'save' && !custRenamingId ? '' : 'save',
                { renamingId: '', name: matchedCustomPreset?.name || '' },
              ),
            },
          ),
          el(
            'button',
            'qh-cust-io-trigger qh-cust-export-open-btn' + (custPresetPanel === 'export' ? ' is-active' : ''),
            '导出',
            {
              type: 'button',
              disabled: !validation.ok && safePresets.length === 0,
              title: '导出配置代码或 .json 文件',
            },
            { click: () => onOpenCustomPanel?.(custPresetPanel === 'export' ? '' : 'export') },
          ),
          el(
            'button',
            'qh-cust-io-trigger qh-cust-import-open-btn' + (custPresetPanel === 'import' ? ' is-active' : ''),
            '导入',
            { type: 'button', title: '从配置代码或 .json 文件导入方案' },
            { click: () => onOpenCustomPanel?.(custPresetPanel === 'import' ? '' : 'import') },
          ),
        ]),
      ]),
      ioBox,
    ]);
  };

  if (prefsDetailOpen) {
    const detailTopBar = makeTopBar(
      '← 返回上一级',
      '词条明细配置 · 主轴骨架与正交微词条',
      () => (onBackDetail ? onBackDetail() : onToggleDetail?.()),
      'qh-cust-detail-back-btn',
    );

    const detailToolbar = el('div', 'qh-cust-detail-toolbar', [
      el('div', 'qh-cust-detail-toolbar-row', [
        el('div', 'qh-cust-detail-presets-wrap', [
          el('span', 'qh-cust-detail-presets-label', '一键预设：'),
          makePresetRow(),
        ]),
        makeSaveBar(),
      ]),
      makeCustomPresetsSection(),
      !validation.ok ? renderNoteCallout(validation.error, 'warn') : null,
    ]);

    const skeletonWarn = !validation.ok && String(validation.error || '').startsWith('主轴骨架校验未通过');
    const microWarn = !validation.ok && String(validation.error || '').startsWith('微词条校验未通过');

    const skeletonCol = el('div', 'qh-cust-subblock qh-cust-detail-pane', [
      el('div', 'qh-cust-detail-pane-head', [
        el('div', 'qh-cust-detail-pane-title-row', [
          el('div', 'qh-sheet-kicker', 'MAIN SKELETONS · 主轴骨架'),
          el('span', 'qh-cust-count-badge' + (skeletonWarn ? ' is-warn' : ''), `已启用 ${enabledSkCount}/${SKELETON_CATALOG.length}`),
        ]),
        el('div', 'qh-cust-subhead', '关闭某大类时整组骨架停用；点击单个停用骨架可单独恢复并重新启用该大类。'),
      ]),
      ...PREF_GROUPS.map((g) => {
        const groupOff = prefs.groups[g.key] === PREF_GROUP_MODES.OFF;
        const list = SKELETON_CATALOG.filter((s) => s.group === g.key);
        return el('div', 'qh-cust-tag-row', [
          el('div', 'qh-cust-tag-group-label', [
            el('span', null, g.label),
            groupOff ? el('span', 'qh-cust-off-tip', '主轴已关') : null,
          ]),
          el('div', 'qh-cust-tag-grid qh-cust-tag-grid--wide', list.map((sk) => {
            const enabled = !groupOff && !disabledSkSet.has(sk.tag);
            const scopeTag = sk.scope === 'both' ? '全' : (sk.scope === 'story' ? '剧情' : '本地');
            return el(
              'button',
              'qh-cust-tag-chip' + (enabled ? ' is-on' : ' is-off') + (groupOff ? ' is-group-off' : ''),
              [
                el('span', 'qh-cust-tag-name', sk.tag),
                el('span', 'qh-cust-tag-scope', scopeTag),
              ],
              {
                type: 'button',
                title: `${sk.summary}（点击${enabled ? '停用' : '启用'}）`,
                'aria-pressed': enabled ? 'true' : 'false',
              },
              { click: () => toggleSkeleton(sk) },
            );
          })),
        ]);
      }),
    ]);

    const microCol = el('div', 'qh-cust-subblock qh-cust-detail-pane', [
      el('div', 'qh-cust-detail-pane-head', [
        el('div', 'qh-cust-detail-pane-title-row', [
          el('div', 'qh-sheet-kicker', 'ORTHOGONAL MICROS · 正交微词条'),
          el('div', 'qh-cust-count-group', [
            el('span', 'qh-cust-count-badge' + (microWarn || enabledMcCount < MIN_ENABLED_MICROS ? ' is-warn' : ''), `已启用 ${enabledMcCount}/${MICRO_CATALOG.length}`),
            el(
              'span',
              'qh-cust-count-badge is-role-perf' + (enabledPerfCount < MIN_ENABLED_PERFORMANCE_MICROS ? ' is-warn' : ''),
              `演出 ${enabledPerfCount}/${microRoleCounts.maxPerformance}`,
            ),
            el(
              'span',
              'qh-cust-count-badge is-role-tact' + (enabledTactCount < MIN_ENABLED_TACTICAL_MICROS ? ' is-warn' : ''),
              `博弈 ${enabledTactCount}/${microRoleCounts.maxTactical}`,
            ),
          ]),
        ]),
        el('div', 'qh-cust-subhead', `与大类关闭解耦，可任意单选并混搭；剧情任务优先 1 演出 + 1 博弈搭配，至少保留 ${MIN_ENABLED_MICROS} 个（演出 ≥ ${MIN_ENABLED_PERFORMANCE_MICROS}、博弈 ≥ ${MIN_ENABLED_TACTICAL_MICROS}）。`),
      ]),
      ...MICRO_DISPLAY_GROUPS.map((mg) => {
        const groupOff = mg.key !== 'common' && prefs.groups[mg.key] === PREF_GROUP_MODES.OFF;
        const list = MICRO_CATALOG.filter((m) => m.group === mg.key);
        return el('div', 'qh-cust-tag-row', [
          el('div', 'qh-cust-tag-group-label', [
            el('span', null, mg.label),
            groupOff ? el('span', 'qh-cust-indep-tip', '主轴已关 · 词条独立可用') : null,
          ]),
          el('div', 'qh-cust-tag-grid qh-cust-tag-grid--wide', list.map((mc) => {
            const enabled = !disabledMcSet.has(mc.tag);
            const isPerf = mc.role === MICRO_ROLES.PERFORMANCE;
            const roleLabel = MICRO_ROLE_LABELS[mc.role] || '演出';
            return el(
              'button',
              'qh-cust-tag-chip' + (enabled ? ' is-on' : ' is-off'),
              [
                el('span', 'qh-cust-tag-name', mc.tag),
                el('span', 'qh-cust-tag-role ' + (isPerf ? 'is-performance' : 'is-tactical'), roleLabel),
              ],
              {
                type: 'button',
                title: `[${roleLabel}] ${mc.summary}（点击${enabled ? '停用' : '启用'}）`,
                'aria-pressed': enabled ? 'true' : 'false',
              },
              { click: () => toggleMicro(mc) },
            );
          })),
        ]);
      }),
    ]);

    if (compact) {
      return el('div', 'qh-mobile-scroll qh-pocket-customize qh-pocket-cust-detail', [
        detailTopBar,
        detailToolbar,
        el('div', 'qh-cust-detail-pocket-body', [
          skeletonCol,
          el('div', 'qh-setting-divider'),
          microCol,
        ]),
      ]);
    }

    return el('div', 'qh-customize-wrap qh-customize-detail-wrap', [
      detailTopBar,
      detailToolbar,
      el('div', 'qh-spread qh-spread--customize qh-spread--cust-detail', [
        el('section', 'qh-page-sheet qh-page-left qh-cust-detail-col', [skeletonCol]),
        el('div', 'qh-spine-crease', null, { 'aria-hidden': 'true' }),
        el('section', 'qh-page-sheet qh-page-right qh-cust-detail-col', [microCol]),
      ]),
    ]);
  }

  const topBar = makeTopBar('← 返回委托板', '委托定制 · 方向与风格偏好', onBack);

  let clearFocusBtn = null;
  let syncCustRescanBtnLabel = null;
  const focusInput = el(
    'input',
    'qh-focus-input',
    null,
    {
      type: 'text',
      maxlength: '40',
      value: curFocusText,
      placeholder: '如：亡灵法师黑市 / 反派劫掠 / 经营魔药铺（留空=通用）',
      'aria-label': '关注方向输入',
    },
    {
      compositionstart: () => onFocusCompose?.(true),
      compositionend: (ev) => {
        onFocusCompose?.(false, ev.target.value);
        if (clearFocusBtn) clearFocusBtn.hidden = !(ev.target.value.trim() || focus.active);
        syncCustRescanBtnLabel?.(ev.target.value);
      },
      blur: (ev) => {
        onFocusCompose?.(false, ev.target.value, { blurOnly: true });
      },
      input: (ev) => {
        onFocusDraftChange?.(ev.target.value);
        if (clearFocusBtn) clearFocusBtn.hidden = !(ev.target.value.trim() || focus.active);
        syncCustRescanBtnLabel?.(ev.target.value);
      },
      keydown: (ev) => {
        if (ev.isComposing || ev.keyCode === 229) {
          if (ev.key === 'Escape') ev.stopPropagation();
          return;
        }
        if (ev.key === 'Enter') {
          ev.preventDefault();
          onFocusSave?.(focusInput.value, curFocusMode);
        } else if (ev.key === 'Escape') {
          ev.stopPropagation();
          onCancelFocusEsc?.();
        }
      },
    },
  );

  const longModeBtn = el(
    'button',
    'qh-focus-mode' + (curFocusMode === 'long' ? ' is-active' : ''),
    '长期有效',
    { type: 'button', 'aria-pressed': curFocusMode === 'long' ? 'true' : 'false' },
    { click: () => onFocusModeChange?.('long') },
  );
  const onceModeBtn = el(
    'button',
    'qh-focus-mode' + (curFocusMode === 'once' ? ' is-active' : ''),
    '仅本次重扫',
    { type: 'button', 'aria-pressed': curFocusMode === 'once' ? 'true' : 'false' },
    { click: () => onFocusModeChange?.('once') },
  );

  clearFocusBtn = el(
    'button',
    'qh-btn qh-btn--xs qh-btn--paper qh-focus-clear',
    '清空方向',
    {
      type: 'button',
      ...(curFocusText.trim() || focus.active ? {} : { hidden: '' }),
    },
    {
      click: () => {
        focusInput.value = '';
        onFocusClear?.();
      },
    },
  );
  if (!(curFocusText.trim() || focus.active)) clearFocusBtn.hidden = true;

  const activeStance = STANCE_OPTIONS.some((o) => o.key === stance) ? stance : 'auto';
  const activeStanceOpt = STANCE_OPTIONS.find((o) => o.key === activeStance) || STANCE_OPTIONS[0];
  const stanceSection = el('section', 'qh-setting-group qh-cust-section qh-stance-section', [
    el('div', 'qh-sheet-kicker', 'ACTION STANCE · 当前存档立场'),
    el('h2', 'qh-sheet-title', '行动立场（仅当前存档）'),
    el(
      'div',
      'qh-setting-hint',
      '仅写入当前聊天存档，不会跨存档继承；所有新存档永远默认从「随人设自动」起步。',
    ),
    el('div', 'qh-stance-switch', STANCE_OPTIONS.map((opt) => {
      const isAct = activeStance === opt.key;
      return el(
        'button',
        `qh-stance-btn is-${opt.key}` + (isAct ? ' is-active' : ''),
        opt.label,
        { type: 'button', role: 'radio', 'aria-checked': isAct ? 'true' : 'false' },
        { click: () => onStanceChange?.(opt.key) },
      );
    }), { role: 'radiogroup', 'aria-label': '当前存档行动立场' }),
    renderNoteCallout(activeStanceOpt.hint, activeStance === 'underworld' ? 'warn' : 'info'),
  ]);

  const savedFocusText = focus.active ? focus.text : '';
  const savedFocusMode = focus.active && focus.mode === 'once' ? 'once' : 'long';
  const hasUnsavedFocusDraft = curFocusText.trim() !== savedFocusText.trim()
    || (!!curFocusText.trim() && curFocusMode !== savedFocusMode);

  let custRescanBlock = null;
  if (rescanState) {
    let rescanBtn = null;
    if (rescanState.rescanInFlight) {
      rescanBtn = el('button', 'qh-btn qh-btn--seal is-pending qh-cust-rescan-btn', '重扫生成中…', {
        type: 'button',
        disabled: true,
        title: '本轮地区情报重扫正在随 AI 回复生成中，请等待本轮回复结束',
      });
    } else if (rescanState.rescanPending) {
      rescanBtn = el(
        'button',
        'qh-btn qh-btn--seal is-pending qh-cust-rescan-btn',
        rescanState.rescanPendingWildExplore ? '取消探索预约' : '取消预约重扫',
        {
          type: 'button',
          title: rescanState.rescanPendingWildExplore
            ? '点击取消本次野外区域机遇探索预约'
            : (rescanState.nullCore
              ? '点击取消本次地区情报重扫预约（恢复今日免费次数）'
              : `点击取消本次地区情报重扫预约（退还 ${rescanState.rescanFp} FP）`),
        },
        { click: () => onCancelRescanFromCustomize?.() },
      );
    } else if (rescanState.wildFreeExplore) {
      const label = hasUnsavedFocusDraft ? '保存方向并探索（免费）' : '探索本区机遇（免费）';
      rescanBtn = el(
        'button',
        'qh-btn qh-btn--seal qh-cust-rescan-btn',
        label,
        { type: 'button', title: '自动保存当前关注方向草稿，并免费探索当前野外冒险区域的无雇主机遇与线索（不消耗 FP 且不占每日重扫次数）' },
        { click: () => onRescanFromCustomize?.(focusInput.value, curFocusMode) },
      );
      syncCustRescanBtnLabel = (val) => {
        const dirty = String(val ?? '').trim() !== savedFocusText.trim()
          || (!!String(val ?? '').trim() && curFocusMode !== savedFocusMode);
        rescanBtn.textContent = dirty ? '保存方向并探索（免费）' : '探索本区机遇（免费）';
      };
    } else if (rescanState.nullCore) {
      if (rescanState.rescanCooldownToday) {
        rescanBtn = el('button', 'qh-btn qh-btn--seal qh-cust-rescan-btn', '今日已重扫', { type: 'button', disabled: true });
      } else {
        const label = hasUnsavedFocusDraft ? '保存方向并重扫 · 每日 1 次' : '立即重扫 · 每日 1 次';
        rescanBtn = el(
          'button',
          'qh-btn qh-btn--seal qh-cust-rescan-btn',
          label,
          { type: 'button', title: '自动保存当前关注方向草稿，并预约下轮免费重扫未接取且未锁定情报（含未接取剧情）' },
          { click: () => onRescanFromCustomize?.(focusInput.value, curFocusMode) },
        );
        syncCustRescanBtnLabel = (val) => {
          const dirty = String(val ?? '').trim() !== savedFocusText.trim()
            || (!!String(val ?? '').trim() && curFocusMode !== savedFocusMode);
          rescanBtn.textContent = dirty ? '保存方向并重扫 · 每日 1 次' : '立即重扫 · 每日 1 次';
        };
      }
    } else if ((rescanState.fp ?? 0) < (rescanState.rescanFp ?? 100)) {
      rescanBtn = el('button', 'qh-btn qh-btn--seal qh-cust-rescan-btn', `FP 不足 (${rescanState.rescanFp})`, {
        type: 'button',
        disabled: true,
      });
    } else {
      const label = hasUnsavedFocusDraft
        ? `保存方向并重扫 · ${rescanState.rescanFp} FP`
        : `立即重扫 · ${rescanState.rescanFp} FP`;
      rescanBtn = el(
        'button',
        'qh-btn qh-btn--seal qh-cust-rescan-btn',
        label,
        { type: 'button', title: `自动保存当前关注方向草稿，并消耗 ${rescanState.rescanFp} FP 重扫未接取且未锁定情报（含未接取剧情）` },
        { click: () => onRescanFromCustomize?.(focusInput.value, curFocusMode) },
      );
      syncCustRescanBtnLabel = (val) => {
        const dirty = String(val ?? '').trim() !== savedFocusText.trim()
          || (!!String(val ?? '').trim() && curFocusMode !== savedFocusMode);
        rescanBtn.textContent = dirty
          ? `保存方向并重扫 · ${rescanState.rescanFp} FP`
          : `立即重扫 · ${rescanState.rescanFp} FP`;
      };
    }

    const isWildFreeMode = Boolean(rescanState.wildFreeExplore || rescanState.rescanPendingWildExplore);
    custRescanBlock = el('div', 'qh-cust-rescan-box', [
      el('div', 'qh-cust-rescan-row', [
        el('div', 'qh-cust-rescan-text', [
          el(
            'div',
            'qh-cust-rescan-title',
            isWildFreeMode ? '探索当前野外区域机遇（免费）' : '立即应用并重扫当前情报板',
          ),
          el(
            'div',
            'qh-cust-rescan-sub',
            rescanState.rescanPendingWildExplore
              ? '已预约下轮野外探索（免费）：将按当前野外生态生成 2~3 条非公开机遇，已接取与 ★ 锁定保留。'
              : (rescanState.wildFreeExplore
                ? '首次探索当前野外区免 FP 且不占每日次数；点击后会顺手保存上方关注方向草稿，已接取与 ★ 锁定保留。'
                : (rescanState.rescanPending
                  ? '已预约下轮重扫：将刷新所有未接取且未锁定委托（含未接取剧情），已接取与 ★ 锁定保留。'
                  : '直接重扫会顺手保存上方关注方向草稿，并刷新所有未接取且未锁定委托（含未接取剧情）；想保留请先点 ★ 锁定。')),
          ),
        ]),
        rescanBtn,
      ]),
    ]);
  }

  const focusSection = el('section', 'qh-setting-group qh-cust-section', [
    el('div', 'qh-sheet-kicker', 'QUEST FOCUS · 关注方向'),
    el('h2', 'qh-sheet-title', '关注方向（题材与视角主导）'),
    el(
      'div',
      'qh-setting-hint',
      '填写想主导本轮情报板的阵营路线、职业题材或事件方向；设为「仅本次重扫」会在下一次生成后自动消费清空。',
    ),
    focusInput,
    el('div', 'qh-cust-chips', FOCUS_QUICK_IDEAS.map((idea) => el(
      'button',
      'qh-cust-idea-chip' + (curFocusText.trim() === idea ? ' is-active' : ''),
      idea,
      { type: 'button' },
      {
        click: () => {
          focusInput.value = idea;
          onFocusDraftChange?.(idea);
          if (clearFocusBtn) clearFocusBtn.hidden = false;
          syncCustRescanBtnLabel?.(idea);
        },
      },
    ))),
    el('div', 'qh-focus-bar-row', [
      el('div', 'qh-focus-modes', [longModeBtn, onceModeBtn]),
      el('div', 'qh-focus-actions', [
        el(
          'button',
          'qh-btn qh-btn--xs qh-btn--teal qh-focus-save',
          '应用方向',
          { type: 'button' },
          { click: () => onFocusSave?.(focusInput.value, curFocusMode) },
        ),
        clearFocusBtn,
      ]),
    ]),
    focus.active && focus.text
      ? renderNoteCallout(`当前已生效（${focus.mode === 'once' ? '仅本次' : '长期'}）：${focus.text}`, 'info')
      : el('div', 'qh-setting-hint', '填写后将作为本轮整板主导视角（优先于常规原创），剧情、主线与支线均可围绕该方向展开。'),
    custRescanBlock,
  ]);

  const groupCards = el('div', 'qh-cust-groups', PREF_GROUPS.map((g) => {
    const groupSks = SKELETON_CATALOG.filter((s) => s.group === g.key);
    const skDisabledCount = groupSks.filter((s) => disabledSkSet.has(s.tag)).length;
    const mode = prefs.groups[g.key] || PREF_GROUP_MODES.NORMAL;
    const effectiveMode = (mode !== PREF_GROUP_MODES.OFF && skDisabledCount === groupSks.length)
      ? PREF_GROUP_MODES.OFF
      : mode;

    const modeBtn = (targetMode, label) => {
      const isAct = effectiveMode === targetMode;
      const cls = `qh-cust-mode-btn is-${targetMode}` + (isAct ? ' is-active' : '');
      return el(
        'button',
        cls,
        label,
        { type: 'button', role: 'radio', 'aria-checked': isAct ? 'true' : 'false' },
        { click: () => toggleGroupMode(g.key, targetMode) },
      );
    };

    return el('div', `qh-cust-group-card is-${effectiveMode}`, [
      el('div', 'qh-cust-group-main', [
        el('div', 'qh-cust-group-title-row', [
          el('span', 'qh-cust-group-name', g.label),
          effectiveMode !== PREF_GROUP_MODES.OFF && skDisabledCount > 0
            ? el('span', 'qh-cust-group-subbadge', `已停 ${skDisabledCount} 骨架`)
            : null,
        ]),
        el('div', 'qh-cust-group-desc', g.shortDesc),
      ]),
      el('div', 'qh-cust-mode-switch', [
        modeBtn(PREF_GROUP_MODES.OFF, '关闭'),
        modeBtn(PREF_GROUP_MODES.NORMAL, '常规'),
        modeBtn(PREF_GROUP_MODES.PREFER, '⭐偏好'),
      ], { role: 'radiogroup', 'aria-label': `${g.label}风格开关` }),
    ]);
  }));

  const detailEntryBtn = el(
    'button',
    'qh-cust-detail-entry',
    [
      el('div', 'qh-cust-detail-entry-main', [
        el('div', 'qh-cust-detail-entry-title', `词条明细配置（${SKELETON_CATALOG.length} 骨架 · ${MICRO_CATALOG.length} 微词条）`),
        el('div', 'qh-cust-detail-entry-sub', `当前启用 ${enabledSkCount}/${SKELETON_CATALOG.length} 主轴骨架 · ${enabledMcCount}/${MICRO_CATALOG.length} 微词条（演出 ${enabledPerfCount} / 博弈 ${enabledTactCount}）`),
      ]),
      el('span', 'qh-cust-detail-entry-arrow', '进入配置 →'),
    ],
    { type: 'button' },
    { click: () => onToggleDetail?.() },
  );

  const prefsSection = el('section', 'qh-setting-group qh-cust-section', [
    el('div', 'qh-sheet-kicker', 'STYLE & TAGS · 风格偏好与词条'),
    el('h2', 'qh-sheet-title', '任务风格偏好与词条开关'),
    el(
      'div',
      'qh-setting-hint',
      '设为「⭐偏好」时，不仅剧情/主线优先抽取该类，支线也会优先生成对应方向委托；关闭某大类只停用主轴骨架，微词条依然可单独勾选混搭；一键预设会同步设定对应风格的大类开关与明细词条，进入词条明细可继续按需开关。',
    ),
    makePresetRow(),
    makeCustomPresetsSection(),
    groupCards,
    detailEntryBtn,
    !validation.ok ? renderNoteCallout(validation.error, 'warn') : null,
    makeSaveBar(),
    el(
      'div',
      'qh-setting-hint',
      '保存后将同步记为新存档默认偏好；新偏好在下次建板、跨区或返回委托板点击「重扫」时生效，不会改动当前在板任务。',
    ),
  ]);

  if (compact) {
    return el('div', 'qh-mobile-scroll qh-pocket-customize', [
      topBar,
      stanceSection,
      el('div', 'qh-setting-divider'),
      focusSection,
      el('div', 'qh-setting-divider'),
      prefsSection,
    ]);
  }

  return el('div', 'qh-customize-wrap', [
    topBar,
    el('div', 'qh-spread qh-spread--customize', [
      el('section', 'qh-page-sheet qh-page-left', [stanceSection, el('div', 'qh-setting-divider'), focusSection]),
      el('div', 'qh-spine-crease', null, { 'aria-hidden': 'true' }),
      el('section', 'qh-page-sheet qh-page-right', [prefsSection]),
    ]),
  ]);
}

