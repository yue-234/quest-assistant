// 风物志双页视图（本区风物、限时/世界胶囊、足迹时间轴）与第一人称冒险日记视图。

import {
  el,
  renderNoteCallout,
  formatTraitCountdown,
  createPaperclipSvg,
  diaryOutcomeMeta,
  formatSeasonCn,
} from './domPrimitives.js';

function renderAftermathEntry(entry, kind, { editMode, confirmDeleteTrait, onToggleConfirm, onDeleteTrait }) {
  const traitUid = `${kind}:${entry.key}:${entry.index}:${entry.text}`;
  const confirming = !!(editMode && confirmDeleteTrait === traitUid);
  const tone = entry.tone || '';
  const toneCls = tone ? ` is-${tone}` : '';
  const ttlText = formatTraitCountdown(entry, false);
  const bodyText = entry.tag ? entry.body : (entry.body || entry.text);

  const item = el(
    'article',
    (kind === 'world' ? 'qh-clipping-card' : 'qh-lore-note') +
      toneCls +
      (entry.isTemp ? ' is-temp' : '') +
      (confirming ? ' is-confirming' : ''),
  );

  const head = el('div', 'qh-lore-item-head');
  const sealWrap = el('div', 'qh-lore-seals');
  if (entry.tag) {
    sealWrap.append(el('span', `qh-ink-seal${toneCls}`, entry.tag));
  } else {
    sealWrap.append(
      el(
        'span',
        `qh-ink-seal${toneCls}`,
        kind === 'world' ? '快报' : (entry.isTemp ? '限时' : '风物'),
      ),
    );
  }
  if (ttlText) {
    sealWrap.append(
      el('span', 'qh-lore-ttl' + (entry.daysLeft === 0 ? ' is-urgent' : ''), `⏳ ${ttlText}`, {
        title: entry.until ? `有效期至 ${entry.until}` : '',
      }),
    );
  }
  head.append(sealWrap);

  if (editMode) {
    const acts = el('div', 'qh-trait-actions');
    if (confirming) {
      acts.append(
        el(
          'button',
          'qh-trait-btn is-confirm',
          '确认删除',
          { type: 'button' },
          { click: () => onDeleteTrait?.(entry) },
        ),
        el(
          'button',
          'qh-trait-btn is-cancel',
          '取消',
          { type: 'button' },
          { click: () => onToggleConfirm?.('') },
        ),
      );
    } else {
      acts.append(
        el(
          'button',
          'qh-trait-btn is-delete',
          '删除',
          { type: 'button' },
          { click: () => onToggleConfirm?.(traitUid) },
        ),
      );
    }
    head.append(acts);
  }

  item.append(head);
  if (bodyText) {
    item.append(el('p', 'qh-lore-body', bodyText));
  }
  return item;
}

const LORE_CAT_CLASS = {
  风貌: 'is-cat-fengmao',
  食宿: 'is-cat-shisu',
  民风: 'is-cat-minfeng',
  奇闻: 'is-cat-qiwen',
  人情: 'is-cat-renqing',
};

function loreEraStampText(note) {
  if (note.layer === 'past') {
    return note.crossEra ? '旧纪元 · 历史' : `${Math.max(1, note.yearsAbs || 15)} 年前 · 历史`;
  }
  if (note.layer === 'future') {
    return `${Math.max(1, note.yearsAbs || 15)} 年后 · 未来`;
  }
  if (note.layer === 'undated') return '未注年份';
  return '';
}

/** 渲染单条旅途见闻手账卡（支持 5 类墨印、时代戳与修改模式删除）。 */
function renderTravelNoteCard(
  note,
  {
    editMode = false,
    confirmDeleteLore = '',
    onToggleConfirmLore,
    onDeleteLoreNote,
  } = {},
) {
  const noteUid = `lore:${note.rawKey}:${note.index}:${note.date}:${note.title}`;
  const confirming = !!(editMode && confirmDeleteLore === noteUid);
  const catCls = LORE_CAT_CLASS[note.category] || 'is-cat-fengmao';
  const eraCls = note.layer === 'past'
    ? ' is-era-past'
    : (note.layer === 'future' ? ' is-era-future' : (note.layer === 'undated' ? ' is-era-undated' : ''));
  const eraStamp = loreEraStampText(note);

  const card = el('article', `qh-travel-card${eraCls}${confirming ? ' is-confirming' : ''}`);
  const head = el('div', 'qh-travel-head');
  const metaLeft = el('div', 'qh-travel-seals', [
    el('span', `qh-cat-seal ${catCls}`, note.category || '风貌'),
    eraStamp ? el('span', `qh-era-stamp${eraCls}`, eraStamp) : null,
  ]);
  const metaRight = el('div', 'qh-travel-head-right');
  if (note.date) {
    metaRight.append(el('span', 'qh-travel-date', note.date));
  }
  if (editMode) {
    const acts = el('div', 'qh-trait-actions');
    if (confirming) {
      acts.append(
        el(
          'button',
          'qh-trait-btn is-confirm',
          '确认删除',
          { type: 'button' },
          { click: () => onDeleteLoreNote?.(note) },
        ),
        el(
          'button',
          'qh-trait-btn is-cancel',
          '取消',
          { type: 'button' },
          { click: () => onToggleConfirmLore?.('') },
        ),
      );
    } else {
      acts.append(
        el(
          'button',
          'qh-trait-btn is-delete',
          '删除',
          { type: 'button' },
          { click: () => onToggleConfirmLore?.(noteUid) },
        ),
      );
    }
    metaRight.append(acts);
  }
  head.append(metaLeft, metaRight);
  card.append(head);

  if (note.title) {
    card.append(el('h3', 'qh-travel-title', note.title));
  }

  const bodyRow = el('div', 'qh-travel-body-row');
  if (note.body) {
    bodyRow.append(el('p', 'qh-travel-body', note.body));
  }
  card.append(bodyRow);

  return card;
}

/** 渲染「风物志」双页（PC：左页城邦现状+当代见闻+异时旧卷 / 右页世界剪报+旅途足迹时间轴；Mobile：一级世界剪报+站牌 ⇄ 二级城邦详情）。 */
export function renderLoreView(
  qb,
  {
    regionDisplay = '未识别区域',
    selectedRegionKey = '',
    mobileLoreView = 'overview',
    archiveOpen = false,
    expandedTraitUid = '',
    traitsAllOpen = false,
    worldTraitsAllOpen = false,
    editMode = false,
    confirmDeleteTrait = '',
    confirmDeleteLore = '',
    compact = false,
    onSelectRegion,
    onBackMobileLore,
    onToggleArchive,
    onToggleTraitChip,
    onToggleTraitsAll,
    onToggleConfirm,
    onDeleteTrait,
    onToggleConfirmLore,
    onDeleteLoreNote,
  } = {},
) {
  const loreState = qb?.lore || null;
  const allRegions = Array.isArray(loreState?.regions) ? loreState.regions : [];
  const currentGroup = loreState?.current || {
    regionKey: regionDisplay,
    regionName: regionDisplay,
    isCurrent: true,
    lastVisitDay: '',
    notes: [],
    contemporary: [],
    archived: [],
    aftermathEntries: Array.isArray(qb?.aftermath?.localEntries) ? qb.aftermath.localEntries : [],
    aftermathCount: Array.isArray(qb?.aftermath?.localEntries) ? qb.aftermath.localEntries.length : 0,
  };
  const activeRegion = (selectedRegionKey && allRegions.find((r) => r.regionKey === selectedRegionKey)) || currentGroup;
  const activeName = activeRegion.regionName || regionDisplay;
  const viewingOther = !activeRegion.isCurrent && !!currentGroup.regionName;

  const localEntries = activeRegion.isCurrent
    ? (Array.isArray(qb?.aftermath?.localEntries) ? qb.aftermath.localEntries : [])
    : (Array.isArray(activeRegion.aftermathEntries) ? activeRegion.aftermathEntries : []);
  const contemporaryNotes = Array.isArray(activeRegion.contemporary) ? activeRegion.contemporary : [];
  const archivedNotes = Array.isArray(activeRegion.archived) ? activeRegion.archived : [];
  const worldEntries = Array.isArray(qb?.aftermath?.worldEntries) ? qb.aftermath.worldEntries : [];

  const renderTraitChipWall = (entries, kind, { allExpanded, fallbackTag }) => {
    // 常驻在前（实线），限时在后（虚线）
    const perm = entries.filter((e) => !e.isTemp);
    const temp = entries.filter((e) => e.isTemp);
    const ordered = [...perm, ...temp];
    if (allExpanded) {
      const list = el('div', kind === 'world' ? 'qh-clipping-list' : 'qh-lore-list');
      ordered.forEach((entry) => {
        list.append(
          renderAftermathEntry(entry, kind, {
            editMode,
            confirmDeleteTrait,
            onToggleConfirm,
            onDeleteTrait,
          }),
        );
      });
      return [list];
    }
    const chipWall = el('div', 'qh-trait-chip-wall');
    let expandedEntry = null;
    ordered.forEach((entry) => {
      const traitUid = `${kind}:${entry.key}:${entry.index}:${entry.text}`;
      const isActive = expandedTraitUid === traitUid;
      if (isActive) expandedEntry = entry;
      const toneCls = entry.tone ? ` is-${entry.tone}` : '';
      const ttlText = formatTraitCountdown(entry, false);
      const label = entry.tag || (entry.isTemp ? '限时异动' : fallbackTag);
      chipWall.append(
        el(
          'button',
          `qh-trait-chip${toneCls}${entry.isTemp ? ' is-temp' : ''}${isActive ? ' is-active' : ''}`,
          [
            el('span', 'qh-trait-chip-dot', null, { 'aria-hidden': 'true' }),
            el('span', 'qh-trait-chip-label', label),
            ttlText ? el('span', 'qh-trait-chip-ttl' + (entry.daysLeft === 0 ? ' is-urgent' : ''), `⏳${ttlText}`) : null,
            el('span', 'qh-trait-chip-caret', isActive ? '▴' : '▾', { 'aria-hidden': 'true' }),
          ],
          {
            type: 'button',
            'data-trait-uid': traitUid,
            'aria-expanded': isActive ? 'true' : 'false',
            title: isActive ? '点击收起详情' : '点击查看详情',
          },
          { click: () => onToggleTraitChip?.(isActive ? '' : traitUid) },
        ),
      );
    });
    const out = [chipWall];
    if (expandedEntry) {
      out.push(
        el('div', 'qh-trait-chip-detail', [
          renderAftermathEntry(expandedEntry, kind, {
            editMode: false,
            confirmDeleteTrait: '',
            onToggleConfirm,
            onDeleteTrait,
          }),
        ]),
      );
    }
    return out;
  };

  const buildLocalSection = () => {
    const section = el('div', 'qh-lore-section');

    if (compact) {
      section.append(
        el('div', 'qh-mobile-nav-bar', [
          el(
            'button',
            'qh-btn qh-btn--sm qh-btn--paper',
            '← 返回风物总览',
            { type: 'button' },
            { click: () => onBackMobileLore?.() },
          ),
          activeRegion.lastVisitDay
            ? el('span', 'qh-mobile-crumb', activeRegion.lastVisitDay)
            : null,
        ]),
      );
    } else if (viewingOther) {
      section.append(
        el('div', 'qh-lore-revisit-bar', [
          el('span', 'qh-lore-revisit-text', `正在回看旧地「${activeName}」档案`),
          el(
            'button',
            'qh-lore-back-btn',
            `↩ 返回当前位置（${currentGroup.regionName}）`,
            { type: 'button' },
            { click: () => onSelectRegion?.('') },
          ),
        ]),
      );
    }

    const totalBadgeCount = localEntries.length + contemporaryNotes.length + archivedNotes.length;
    const head = el('div', 'qh-sheet-head', [
      el('div', 'qh-sheet-head-main', [
        el('div', 'qh-sheet-kicker', viewingOther ? 'ARCHIVE CHRONICLE · 旧地风物' : 'LOCAL CHRONICLE · 本区风物'),
        el('h2', 'qh-sheet-title', `${activeName} · 城邦见闻`),
      ]),
      el('div', 'qh-sheet-head-right', [
        el('span', 'qh-sheet-badge', activeRegion.isCurrent ? '当前位置' : `${totalBadgeCount} 条`),
        editMode ? el('span', 'qh-sheet-badge is-edit', '修改模式') : null,
      ]),
    ]);
    section.append(head);

    // 1) 合并紧凑词条带（常驻实线在前、限时虚线在后，默认全收起优先把视觉主角让给旅途见闻；修改模式自动全展开）
    const allExpanded = editMode
      || (typeof traitsAllOpen === 'object' && traitsAllOpen !== null
        ? Boolean(traitsAllOpen.all || traitsAllOpen.perm || traitsAllOpen.temp)
        : Boolean(traitsAllOpen));

    if (localEntries.length > 0) {
      const headRow = el('div', 'qh-subhead-row qh-trait-strip-head', [
        el('div', 'qh-subhead', `城邦风物词条（${localEntries.length}）`),
        !editMode
          ? el(
              'button',
              'qh-subhead-toggle' + (allExpanded ? ' is-open' : ''),
              allExpanded ? '收起全部 ▴' : '展开全部 ▾',
              {
                type: 'button',
                'data-trait-section': 'all',
                'aria-expanded': allExpanded ? 'true' : 'false',
              },
              { click: () => onToggleTraitsAll?.('all', !allExpanded) },
            )
          : null,
      ]);
      section.append(headRow);
      section.append(...renderTraitChipWall(localEntries, 'local', { allExpanded, fallbackTag: '地区现状' }));
    }

    // 2) 当代旅途见闻（第一人称随笔）
    if (contemporaryNotes.length > 0) {
      const maxContemp = loreState?.maxContemporary || 4;
      section.append(el('div', 'qh-subhead', `旅途见闻（${contemporaryNotes.length}/${maxContemp}）`));
      const noteList = el('div', 'qh-travel-list');
      contemporaryNotes.forEach((note) => {
        noteList.append(
          renderTravelNoteCard(note, {
            editMode,
            confirmDeleteLore,
            onToggleConfirmLore,
            onDeleteLoreNote,
          }),
        );
      });
      section.append(noteList);
    }

    // 3) 底部可折叠跨时代旧卷
    if (archivedNotes.length > 0) {
      const archiveWrap = el('div', 'qh-lore-archive-box');
      archiveWrap.append(
        el(
          'button',
          'qh-lore-archive-toggle' + (archiveOpen ? ' is-open' : ''),
          [
            el('span', 'qh-lore-archive-label', `跨时代旧卷（${archivedNotes.length} 条）`),
            el('span', 'qh-lore-archive-arrow', archiveOpen ? '收起 ▴' : '展开 ▾'),
          ],
          { type: 'button', 'aria-expanded': archiveOpen ? 'true' : 'false' },
          { click: () => onToggleArchive?.(!archiveOpen) },
        ),
      );
      if (archiveOpen) {
        const archList = el('div', 'qh-travel-list qh-travel-list--archived');
        archivedNotes.forEach((note) => {
          archList.append(
            renderTravelNoteCard(note, {
              editMode,
              confirmDeleteLore,
              onToggleConfirmLore,
              onDeleteLoreNote,
            }),
          );
        });
        archiveWrap.append(archList);
      }
      section.append(archiveWrap);
    }

    if (localEntries.length === 0 && contemporaryNotes.length === 0 && archivedNotes.length === 0) {
      section.append(
        el('div', 'qh-parchment-empty', [
          el('div', 'qh-parchment-empty-seal', '风'),
          el('div', 'qh-parchment-empty-title', '当前区域还没有风物与见闻记录'),
          el(
            'p',
            'qh-parchment-empty-desc',
            '随旅途停留体验与局势演化，城邦第一人称见闻、常驻现状与限时活动都会陆续记在这里。',
          ),
        ]),
      );
    }

    return section;
  };

  const buildWorldAndFootprintSection = () => {
    const section = el('div', 'qh-lore-section');

    // 上半区：全大陆重大余波（与城邦风物词条同源：默认收缩为彩色胶囊墙，留出充裕空间给下方城邦行记站牌；修改模式自动全展开）
    const worldExpanded = editMode
      || Boolean(worldTraitsAllOpen)
      || (typeof traitsAllOpen === 'object' && traitsAllOpen !== null && Boolean(traitsAllOpen.world));

    section.append(
      el('div', 'qh-sheet-head', [
        el('div', 'qh-sheet-head-main', [
          el('div', 'qh-sheet-kicker', 'CONTINENTAL DISPATCH · 世界剪报'),
          el('h2', 'qh-sheet-title', '全大陆重大余波'),
        ]),
        el('div', 'qh-sheet-head-right', [
          !editMode && worldEntries.length > 0
            ? el(
                'button',
                'qh-subhead-toggle' + (worldExpanded ? ' is-open' : ''),
                worldExpanded ? '收起全部 ▴' : '展开全部 ▾',
                {
                  type: 'button',
                  'data-trait-section': 'world',
                  'aria-expanded': worldExpanded ? 'true' : 'false',
                },
                { click: () => onToggleTraitsAll?.('world', !worldExpanded) },
              )
            : null,
          el('span', 'qh-sheet-badge is-world', `${worldEntries.length} 篇`),
        ]),
      ]),
    );

    if (worldEntries.length === 0) {
      section.append(
        el(
          'div',
          'qh-world-empty-bar',
          '暂无全大陆级重大剪报，跨区战役与势力更迭后会在此留档。',
        ),
      );
    } else {
      section.append(
        ...renderTraitChipWall(worldEntries, 'world', {
          allExpanded: worldExpanded,
          fallbackTag: '世界余波',
        }),
      );
    }

    // 下半区：旅途足迹纵向手账站牌时间轴
    const footHead = el('div', 'qh-sheet-head qh-sheet-head--footprint', [
      el('div', 'qh-sheet-head-main', [
        el('div', 'qh-sheet-kicker', 'TRAVEL FOOTPRINTS · 旅途足迹'),
        el('h2', 'qh-sheet-title', '城邦行记站牌'),
      ]),
      el('span', 'qh-sheet-badge', `${allRegions.length} 城`),
    ]);
    section.append(footHead);

    if (allRegions.length === 0) {
      section.append(
        el(
          'div',
          'qh-world-empty-bar',
          '踏足不同城镇后，足迹站牌会按时间顺序串连，方便随时点击翻阅旧地见闻。',
        ),
      );
    } else {
      const timeline = el('div', 'qh-footprint-timeline');
      allRegions.forEach((reg) => {
        const isSelected = reg.regionKey === activeRegion.regionKey;
        const regEntries = reg.isCurrent
          ? (Array.isArray(qb?.aftermath?.localEntries) ? qb.aftermath.localEntries : (reg.aftermathEntries || []))
          : (Array.isArray(reg.aftermathEntries) ? reg.aftermathEntries : []);
        const gCnt = regEntries.filter((e) => e.tone === 'green').length;
        const yCnt = regEntries.filter((e) => e.tone === 'yellow' || (!e.tone && e.text)).length;
        const rCnt = regEntries.filter((e) => e.tone === 'red').length;
        const lightsNode = (gCnt + yCnt + rCnt) > 0
          ? el(
              'span',
              'qh-city-lights',
              [
                gCnt > 0 ? el('span', 'qh-city-light is-green', [el('i'), String(gCnt)]) : null,
                yCnt > 0 ? el('span', 'qh-city-light is-yellow', [el('i'), String(yCnt)]) : null,
                rCnt > 0 ? el('span', 'qh-city-light is-red', [el('i'), String(rCnt)]) : null,
              ],
              { title: `现状红绿灯：绿 ${gCnt} · 黄 ${yCnt} · 红 ${rCnt}` },
            )
          : null;
        const notesPill = reg.notes.length > 0
          ? el('span', 'qh-city-notes-pill', `见闻 ${reg.notes.length}`)
          : (!lightsNode ? el('span', 'qh-footprint-counts', '已到访') : null);
        const station = el(
          'button',
          'qh-footprint-station' + (reg.isCurrent ? ' is-current' : '') + (isSelected ? ' is-selected' : ''),
          [
            el('span', 'qh-footprint-dot', null, { 'aria-hidden': 'true' }),
            el('div', 'qh-footprint-card', [
              el('div', 'qh-footprint-top', [
                el('span', 'qh-footprint-name', reg.regionName),
                el('div', 'qh-footprint-right-tags', [
                  reg.isCurrent ? el('span', 'qh-footprint-here', '当前位置') : null,
                  compact ? el('span', 'qh-footprint-enter', '进入 ▸') : null,
                ]),
              ]),
              el('div', 'qh-footprint-meta', [
                reg.lastVisitDay ? el('span', 'qh-footprint-day', reg.lastVisitDay) : el('span', 'qh-footprint-day', ''),
                el('span', 'qh-footprint-meta-right', [lightsNode, notesPill]),
              ]),
            ]),
          ],
          {
            type: 'button',
            'data-lore-region': reg.regionKey,
            'aria-pressed': isSelected ? 'true' : 'false',
          },
          {
            click: () => onSelectRegion?.(reg.isCurrent ? '' : reg.regionKey, reg.regionKey),
          },
        );
        timeline.append(station);
      });
      section.append(timeline);
    }

    return section;
  };

  if (compact) {
    if (mobileLoreView === 'city') {
      return el('div', 'qh-mobile-scroll qh-pocket-lore is-mobile-city', [
        buildLocalSection(),
      ]);
    }
    return el('div', 'qh-mobile-scroll qh-pocket-lore is-mobile-overview', [
      buildWorldAndFootprintSection(),
    ]);
  }

  return el('div', 'qh-spread qh-spread--lore', [
    el('section', 'qh-page-sheet qh-page-left', [buildLocalSection()]),
    el('div', 'qh-spine-crease', null, { 'aria-hidden': 'true' }),
    el('section', 'qh-page-sheet qh-page-right', [buildWorldAndFootprintSection()]),
  ]);
}

/** 渲染「冒险日记」页（PC 双页目录+正文；Mobile 单卡翻阅+目录抽屉）。 */
export function renderDiaryView(
  qb,
  {
    selectedIndex = -1,
    compact = false,
    mobileIndexOpen = false,
    confirmDepartChar = '',
    onSelectIndex,
    onToggleMobileIndex,
    onRequestDepart,
    onConfirmDepart,
    onCancelDepart,
    onRestoreDepartedChar,
  } = {},
) {
  const entries = Array.isArray(qb?.diaryEntries) ? qb.diaryEntries : [];
  const total = entries.length;
  const bondState = qb?.bond || {};
  const departedSet = new Set(Array.isArray(bondState.departed) ? bondState.departed : []);

  if (total === 0) {
    const emptyLeft = el('div', 'qh-parchment-empty qh-diary-empty', [
      el('div', 'qh-parchment-empty-seal is-diary', '记'),
      el('div', 'qh-parchment-empty-title', '还没有冒险日记'),
      el(
        'p',
        'qh-parchment-empty-desc',
        '当委托结案或出现重大转折时，系统会以你的第一人称视角自动记录并保存在这里，方便随时翻看。',
      ),
    ]);
    const emptyRight = el('div', 'qh-diary-preface', [
      el('div', 'qh-sheet-kicker', 'ADVENTURER HAND-JOURNAL · 扉页说明'),
      el('h2', 'qh-sheet-title', '每一段旅途都值得留痕'),
      el(
        'p',
        'qh-diary-preface-p',
        '• 只记亲历细节、私下评价与心境起伏，不与冷冰冰的客观战报重复。',
      ),
      el(
        'p',
        'qh-diary-preface-p',
        '• 如果旧任务在后续回合触发了事件，续篇会自动追加到同一篇日记下面。',
      ),
      el(
        'p',
        'qh-diary-preface-p',
        '• 已归档的历史手记仅保存在本地楼层状态中，供手记界面随时翻阅，不会占用后续对话上下文。',
      ),
    ]);
    if (compact) {
      return el('div', 'qh-mobile-scroll qh-pocket-diary', [emptyLeft, emptyRight]);
    }
    return el('div', 'qh-spread qh-spread--diary', [
      el('section', 'qh-page-sheet qh-page-left', [emptyLeft]),
      el('div', 'qh-spine-crease', null, { 'aria-hidden': 'true' }),
      el('section', 'qh-page-sheet qh-page-right', [emptyRight]),
    ]);
  }

  let activePos = entries.findIndex((e, idx) => (typeof e.index === 'number' ? e.index : idx) === selectedIndex);
  if (activePos < 0) activePos = total - 1;
  const activeEntry = entries[activePos];
  const prevEntry = activePos > 0 ? entries[activePos - 1] : null;
  const nextEntry = activePos < total - 1 ? entries[activePos + 1] : null;

  const entryKeyOf = (entry, pos) => (typeof entry.index === 'number' ? entry.index : pos);

  const buildIndexList = () => {
    const list = el('div', 'qh-diary-index-list');
    // 最新归档排在上方，便于第一时间翻阅
    for (let pos = total - 1; pos >= 0; pos -= 1) {
      const entry = entries[pos];
      const idxVal = entryKeyOf(entry, pos);
      const isSelected = pos === activePos;
      const out = diaryOutcomeMeta(entry.outcome, entry.storyArcMeta, { compactSeason: true });
      const sequels = Array.isArray(entry.sequels) ? entry.sequels : [];
      const isEntryDeparted = Boolean(entry.bondNote?.character && departedSet.has(entry.bondNote.character));

      const row = el(
        'button',
        'qh-diary-index-item' + (isSelected ? ' is-selected' : '') + (isEntryDeparted ? ' is-departed' : ''),
        [
          el('div', 'qh-diary-index-top', [
            el('span', 'qh-diary-index-no', `No.${String(pos + 1).padStart(2, '0')}`),
            entry.date ? el('span', 'qh-diary-index-date', entry.date) : null,
            entry.region ? el('span', 'qh-diary-index-region', entry.region) : null,
          ]),
          el('div', 'qh-diary-index-title', entry.displayTitle || entry.title || '无题随笔'),
          el('div', 'qh-diary-index-foot', [
            out ? el('span', `qh-wax-mini ${out.cls}`, out.text) : null,
            entry.bondNote ? el('span', 'qh-diary-bond-chip', `羁绊 · ${entry.bondNote.character}视角`) : null,
            isEntryDeparted ? el('span', 'qh-diary-departed-chip', '已退场') : null,
            entry.mood ? el('span', 'qh-diary-mood-chip', entry.mood) : null,
            sequels.length > 0 ? el('span', 'qh-diary-seq-chip', `+${sequels.length} 续篇`) : null,
          ]),
        ],
        {
          type: 'button',
          'aria-current': isSelected ? 'true' : 'false',
        },
        {
          click: () => onSelectIndex?.(idxVal),
        },
      );
      list.append(row);
    }
    return list;
  };

  const buildEntryPage = () => {
    const out = diaryOutcomeMeta(activeEntry.outcome, activeEntry.storyArcMeta, { compactSeason: false });
    const sequels = Array.isArray(activeEntry.sequels) ? activeEntry.sequels : [];
    const isActiveDeparted = Boolean(activeEntry.bondNote?.character && departedSet.has(activeEntry.bondNote.character));
    const page = el('article', 'qh-diary-entry' + (isActiveDeparted ? ' is-departed' : ''));

    const metaRow = el('div', 'qh-diary-meta-row', [
      activeEntry.date ? el('span', 'qh-diary-meta-pill', activeEntry.date) : null,
      activeEntry.region ? el('span', 'qh-diary-meta-pill is-region', activeEntry.region) : null,
      activeEntry.storyArcMeta
        ? el(
            'span',
            'qh-diary-meta-pill is-story-arc',
            `剧情篇章 · 第${formatSeasonCn(activeEntry.storyArcMeta.season)}季${activeEntry.storyArcMeta.isFinalSeason ? '·收官' : ''}`,
          )
        : (activeEntry.category ? el('span', 'qh-diary-meta-pill', activeEntry.category) : null),
      activeEntry.bondNote
        ? el('span', 'qh-diary-meta-pill is-bond-pov', `${activeEntry.bondNote.character}第一视角`)
        : null,
      isActiveDeparted
        ? el('span', 'qh-diary-meta-pill is-departed', '已退场')
        : null,
      out ? el('span', `qh-wax-stamp ${out.cls}`, out.text) : null,
      activeEntry.mood ? el('span', 'qh-diary-mood-stamp', `心境 · ${activeEntry.mood}`) : null,
    ]);
    page.append(metaRow);

    const isBondDiary = Boolean(activeEntry.bondNote || activeEntry.category === '角色羁绊');
    page.append(el('h2', 'qh-diary-entry-title', activeEntry.displayTitle || activeEntry.title || '无题随笔'));

    if (!isBondDiary && Array.isArray(activeEntry.companions) && activeEntry.companions.length > 0) {
      page.append(
        el('div', 'qh-diary-companions', [
          el('span', 'qh-diary-companions-label', '同行'),
          el('span', 'qh-diary-companions-sep', '·'),
          el('span', 'qh-diary-companions-names', activeEntry.companions.join('、')),
        ]),
      );
    }

    const bodyText = String(activeEntry.body || '').replace(/\\r\\n|\\n/g, '\n').trim();
    const bodyWrap = el('div', 'qh-diary-body');
    if (bodyText) {
      bodyText.split(/\r?\n+/).forEach((para) => {
        const cleaned = para.trim();
        if (cleaned) bodyWrap.append(el('p', 'qh-diary-para', cleaned));
      });
    } else {
      bodyWrap.append(el('p', 'qh-diary-para is-muted', '（这篇日记还没有正文）'));
    }
    page.append(bodyWrap);

    if (activeEntry.note) {
      page.append(
        el('aside', 'qh-diary-margin-note', [
          el('span', 'qh-diary-margin-label', '页边角注'),
          el('p', 'qh-diary-margin-text', activeEntry.note),
        ]),
      );
    }

    if (!isBondDiary && activeEntry.companionNote && activeEntry.companionNote.content) {
      const cn = activeEntry.companionNote;
      page.append(
        el('aside', 'qh-diary-companion-note', [
          el('div', 'qh-diary-companion-head', [
            el('span', 'qh-diary-companion-who', cn.character ? `${cn.character} · 页边留字` : '同伴 · 页边留字'),
          ]),
          el('p', 'qh-diary-companion-text', `“${cn.content}”`),
        ]),
      );
    }

    if (activeEntry.bondNote) {
      const bn = activeEntry.bondNote;
      const tierBadge = bn.tier === 100 ? '100 终章' : (bn.tier === 50 ? '50 破冰' : '羁绊附记');
      const bnChar = bn.character;
      const isConfirmDepart = Boolean(bnChar && confirmDepartChar === bnChar);
      const isAct = Boolean(bnChar && bondState.active && bondState.active.character === bnChar);
      const isPend = Boolean(bnChar && bondState.pendingStart && bondState.pendingStart.character === bnChar);
      const departExtra = isAct
        ? '同步中止其进行中的羁绊任务；'
        : (isPend ? '同步取消其待开启预约；' : '');
      const departBar = bnChar && (onRequestDepart || onRestoreDepartedChar)
        ? el('div', 'qh-diary-bond-depart-bar', [
            isActiveDeparted
              ? el('span', 'qh-diary-bond-depart-hint', '该角色已归档为已退场，日记同步柔灰展示')
              : el('span', 'qh-diary-bond-depart-hint', '如角色已战死、失踪或远别，可手动归档'),
            isActiveDeparted
              ? el(
                  'button',
                  'qh-btn qh-btn--sm qh-btn--paper',
                  '恢复',
                  { type: 'button', 'data-diary-restore-departed': bnChar },
                  { click: () => onRestoreDepartedChar?.(bnChar) },
                )
              : el(
                  'button',
                  'qh-btn qh-btn--sm qh-btn--ghost-ink',
                  '标记退场',
                  { type: 'button', 'data-diary-depart': bnChar },
                  { click: () => onRequestDepart?.(bnChar) },
                ),
          ])
        : null;
      const departConfirmBox = !isActiveDeparted && isConfirmDepart
        ? el('div', 'qh-bond-confirm is-inline is-depart', [
            el(
              'div',
              'qh-bond-confirm-text',
              `将「${bnChar}」标记为已退场？${departExtra}会保留已有 50/100 里程碑进度、跳过 50 硬锁与世界书回喂，并将对应日记柔灰展示；之后可随时恢复。`,
            ),
            el('div', 'qh-bond-confirm-actions', [
              el(
                'button',
                'qh-btn qh-btn--sm qh-btn--danger',
                '确认标记退场',
                { type: 'button', 'data-diary-confirm-depart': bnChar },
                { click: () => onConfirmDepart?.(bnChar) },
              ),
              el(
                'button',
                'qh-btn qh-btn--sm qh-btn--paper',
                '取消',
                { type: 'button' },
                { click: () => onCancelDepart?.() },
              ),
            ]),
          ])
        : null;
      page.append(
        el('aside', 'qh-diary-bond-note' + (isActiveDeparted ? ' is-departed' : ''), [
          el('div', 'qh-diary-bond-head', [
            el('span', `qh-diary-bond-tier ${bn.tier === 100 ? 'is-100' : 'is-50'}`, tierBadge),
            el('span', 'qh-diary-bond-who', `${bn.character} · 内心评价`),
            activeEntry.date ? el('span', 'qh-diary-bond-date', activeEntry.date) : null,
          ]),
          bn.thought
            ? el('p', 'qh-diary-bond-thought', `“${bn.thought}”`)
            : null,
          bn.attitude
            ? el('div', 'qh-diary-bond-attitude', [
                el('span', 'qh-diary-bond-att-label', '关系定义'),
                el('span', 'qh-diary-bond-att-text', bn.attitude),
              ])
            : null,
          departBar,
          departConfirmBox,
        ]),
      );
    }

    const hasSequelEpilogue = sequels.some((sq) => Boolean(sq.epilogue));
    if (!isBondDiary && activeEntry.epilogue && !hasSequelEpilogue) {
      page.append(
        el('aside', 'qh-diary-epilogue-note', [
          el('span', 'qh-diary-epilogue-label', '终局附注'),
          el('p', 'qh-diary-epilogue-text', `“${activeEntry.epilogue}”`),
        ]),
      );
    }

    if (sequels.length > 0) {
      const seqWrap = el('div', 'qh-diary-sequels');
      sequels.forEach((sq, sIdx) => {
        const sqCard = el('section', 'qh-diary-sequel', [
          el('div', 'qh-diary-sequel-head', [
            el('span', 'qh-diary-sequel-stamp', sq.tag || `续篇 ${sIdx + 1}`),
            sq.date ? el('span', 'qh-diary-sequel-date', sq.date) : null,
            sq.mood ? el('span', 'qh-diary-mood-chip', sq.mood) : null,
          ]),
        ]);
        const sqBody = el('div', 'qh-diary-sequel-body');
        String(sq.body || '')
          .replace(/\\r\\n|\\n/g, '\n')
          .trim()
          .split(/\r?\n+/)
          .forEach((p) => {
            const c = p.trim();
            if (c) sqBody.append(el('p', 'qh-diary-para', c));
          });
        sqCard.append(sqBody);
        if (!isBondDiary && sq.epilogue) {
          sqCard.append(
            el('aside', 'qh-diary-epilogue-note', [
              el('span', 'qh-diary-epilogue-label', '终局附注'),
              el('p', 'qh-diary-epilogue-text', `“${sq.epilogue}”`),
            ]),
          );
        }
        seqWrap.append(sqCard);
      });
      page.append(seqWrap);
    }

    const pager = el('div', 'qh-diary-pager', [
      el(
        'button',
        'qh-btn qh-btn--sm qh-btn--paper',
        '← 上一篇',
        { type: 'button', disabled: !prevEntry },
        { click: () => prevEntry && onSelectIndex?.(entryKeyOf(prevEntry, activePos - 1)) },
      ),
      el('span', 'qh-diary-pager-num', `第 ${activePos + 1} / ${total} 篇`),
      el(
        'button',
        'qh-btn qh-btn--sm qh-btn--paper',
        '下一篇 →',
        { type: 'button', disabled: !nextEntry },
        { click: () => nextEntry && onSelectIndex?.(entryKeyOf(nextEntry, activePos + 1)) },
      ),
    ]);
    page.append(pager);
    return page;
  };

  if (compact) {
    // 移动端顶部仅留目录抽屉按钮，翻页统一保留在底部大拇指顺手位置
    const topBar = el('div', 'qh-diary-mobile-bar', [
      el(
        'button',
        'qh-btn qh-btn--sm qh-btn--paper' + (mobileIndexOpen ? ' is-active' : ''),
        mobileIndexOpen ? '收起目录 ▴' : `目录（${total} 篇）▾`,
        { type: 'button', 'aria-expanded': mobileIndexOpen ? 'true' : 'false' },
        { click: () => onToggleMobileIndex?.() },
      ),
    ]);
    return el('div', 'qh-mobile-scroll qh-pocket-diary', [
      topBar,
      mobileIndexOpen ? el('div', 'qh-diary-mobile-drawer', [buildIndexList()]) : null,
      buildEntryPage(),
    ]);
  }

  return el('div', 'qh-spread qh-spread--diary', [
    el('section', 'qh-page-sheet qh-page-left', [
      el('div', 'qh-sheet-head', [
        el('div', 'qh-sheet-head-main', [
          el('div', 'qh-sheet-kicker', 'HAND-JOURNAL INDEX · 手记目录'),
          el('h2', 'qh-sheet-title', '冒险日记归档'),
        ]),
        el('span', 'qh-sheet-badge', `${total} 篇`),
      ]),
      buildIndexList(),
    ]),
    el('div', 'qh-spine-crease', null, { 'aria-hidden': 'true' }),
    el('section', 'qh-page-sheet qh-page-right', [buildEntryPage()]),
  ]);
}

