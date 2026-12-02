// 冒险手记辅助视图模块：公共 DOM 构建、待阅结案回执条、风物志（本区风物 + 世界余波剪报）与第一视角冒险日记。
import { REWARD_DISPLAY_MODES, classifyRewardSlot, cleanRewardDisplayText } from './rewardDisplay.js';

export function el(tag, className, children, attrs, events) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (attrs) {
    for (const key in attrs) {
      if (attrs[key] !== undefined && attrs[key] !== null) {
        if (key === 'disabled') {
          if (attrs[key]) {
            node.disabled = true;
            node.setAttribute('disabled', '');
          }
        } else if (key === 'value') {
          node.value = attrs[key];
        } else {
          node.setAttribute(key, attrs[key]);
        }
      }
    }
  }
  if (events) {
    for (const evt in events) {
      if (events[evt]) node.addEventListener(evt, events[evt]);
    }
  }
  if (children !== undefined && children !== null) {
    if (Array.isArray(children)) {
      for (const c of children) {
        if (c !== null && c !== undefined) {
          node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
        }
      }
    } else {
      node.appendChild(typeof children === 'string' ? document.createTextNode(children) : children);
    }
  }
  return node;
}

export function renderNoteCallout(textStr, tone = '') {
  const cls = tone === 'warn' ? ' is-warn' : tone === 'dim' ? ' is-dim' : '';
  return el('div', 'qh-note' + cls, [
    el('span', 'qh-note-icon', tone === 'warn' ? '!' : 'i'),
    el('span', 'qh-note-text', textStr),
  ]);
}

export function formatTraitCountdown(entry, compact = false) {
  if (!entry || !entry.isTemp) return '';
  if (entry.daysLeft === 0) return compact ? '今日' : '今日结束';
  if (typeof entry.daysLeft === 'number' && entry.daysLeft > 0) {
    return compact ? `剩${entry.daysLeft}天` : `剩 ${entry.daysLeft} 天`;
  }
  if (entry.until) return `至${entry.until}`;
  return '';
}

export function createCrestIcon() {
  const wrap = document.createElement('span');
  wrap.className = 'qh-crest-icon';
  wrap.setAttribute('aria-hidden', 'true');
  wrap.innerHTML =
    '<svg viewBox="0 0 24 24" width="18" height="18" xmlns="http://www.w3.org/2000/svg">' +
    '<circle cx="12" cy="12" r="9.4" fill="none" stroke="#cfa154" stroke-width="1.35" />' +
    '<circle cx="12" cy="12" r="6.2" fill="none" stroke="rgba(236,208,139,0.5)" stroke-width="0.7" stroke-dasharray="1.8 1.8" />' +
    '<polygon points="12,3.4 14,10.2 12,12 10,10.2" fill="#ecd08b" />' +
    '<polygon points="12,20.6 14,13.8 12,12 10,13.8" fill="#5ec2c6" />' +
    '<polygon points="3.8,12 10.2,10.3 12,12 10.2,13.7" fill="#cfa154" opacity="0.85" />' +
    '<polygon points="20.2,12 13.8,10.3 12,12 13.8,13.7" fill="#cfa154" opacity="0.85" />' +
    '<circle cx="12" cy="12" r="1.6" fill="#2c1a10" stroke="#fff1cc" stroke-width="0.8" />' +
    '</svg>';
  return wrap;
}

const OUTCOME_FALLBACK = {
  done: { label: '已完成', cls: 'is-done', glyph: '✓' },
  degraded: { label: '折损结案', cls: 'is-degraded', glyph: '✓' },
  failed: { label: '已失败', cls: 'is-failed', glyph: '✕' },
  abandoned: { label: '已放弃', cls: 'is-abandoned', glyph: '✕' },
};

function outcomeMeta(outcome, customLabel = '') {
  const key = String(outcome || '').trim().toLowerCase();
  const base = OUTCOME_FALLBACK[key] || { label: customLabel || '已结案', cls: 'is-done', glyph: '✓' };
  return {
    cls: base.cls,
    glyph: base.glyph,
    label: customLabel || base.label,
  };
}

function diaryOutcomeMeta(rawOutcome) {
  const text = String(rawOutcome || '').trim();
  if (!text) return null;
  if (/失败|错失|破产|覆灭|崩塌/.test(text)) return { cls: 'is-failed', text };
  if (/放弃|撤离|中断/.test(text)) return { cls: 'is-abandoned', text };
  if (/折损|止损|勉强|代价|普通完成|普通结案|有憾/.test(text)) return { cls: 'is-degraded', text };
  return { cls: 'is-done', text };
}

/** 渲染「待阅结案回执」区域；无回执时返回 null。 */
export function renderReceiptsStrip(receipts, { onDismiss, onJumpDiary, mysteryRewards = false } = {}) {
  const list = Array.isArray(receipts) ? receipts : [];
  if (list.length === 0) return null;

  const unreadCount = list.filter((r) => !r.read).length;
  const slot = el('section', 'qh-receipts-slot', [
    el('div', 'qh-receipts-head', [
      el('div', 'qh-receipts-title-wrap', [
        el('span', 'qh-receipts-wax', '印'),
        el('span', 'qh-receipts-title', '待阅结案回执'),
        el('span', 'qh-receipts-count', `${list.length} 份`),
        unreadCount > 0 ? el('span', 'qh-receipts-new', `${unreadCount} 新`) : null,
      ]),
      el('span', 'qh-receipts-hint', '下回合自动归档'),
    ]),
  ]);

  const cards = el('div', 'qh-receipts-list');
  list.forEach((r) => {
    const meta = outcomeMeta(r.outcome, r.outcomeLabel);
    const rewards = Array.isArray(r.rewards) ? r.rewards : [];
    const claimedCnt = rewards.filter((rw) => rw.claimed || rw.state === 'claimed').length;
    const lostCnt = rewards.filter((rw) => (!rw.claimed && rw.lost) || rw.state === 'lost').length;
    const hasDiary = typeof r.diaryIndex === 'number' && r.diaryIndex >= 0;

    const card = el('article', `qh-receipt-card ${meta.cls}${!r.read ? ' is-unread' : ''}`);
    const top = el('div', 'qh-receipt-top', [
      el('span', `qh-wax-stamp ${meta.cls}`, `${meta.glyph} ${meta.label}`),
      r.category ? el('span', 'qh-receipt-tag', r.category) : null,
      r.rank ? el('span', 'qh-receipt-tag', r.rank === '原版' ? '原版' : `${r.rank} 级`) : null,
      r.closedDay ? el('span', 'qh-receipt-day', r.closedDay) : null,
    ]);
    card.append(top);

    card.append(el('div', 'qh-receipt-name', r.displayTitle || r.title || '未命名委托'));
    if (r.reason) {
      card.append(el('p', 'qh-receipt-reason', r.reason));
    }

    if (rewards.length > 0) {
      const rwRow = el('div', 'qh-receipt-rewards');
      rewards.forEach((rw) => {
        const isClaimed = !!rw.claimed || rw.state === 'claimed';
        const isLost = !isClaimed && (!!rw.lost || rw.state === 'lost');
        const mark = isClaimed ? '✓' : (isLost ? '✕' : '□');
        const cls = isClaimed ? 'is-claimed' : (isLost ? 'is-lost' : 'is-open');
        const cleanTxt = cleanRewardDisplayText(rw.text);
        let displayTxt = cleanTxt || `收益 ${rw.slot || ''}`;
        if (mysteryRewards && !isClaimed) {
          const info = classifyRewardSlot(rw.text, {
            slot: rw.slot,
            category: r.category,
            rank: r.rank,
            totalSlots: rewards.length,
          });
          displayTxt = isLost ? `${info.fullLabel}（未获得）` : `${info.fullLabel} ?`;
        }
        rwRow.append(
          el('span', `qh-receipt-rw ${cls}`, [
            el('span', 'qh-receipt-rw-mark', mark),
            el('span', 'qh-receipt-rw-txt', displayTxt),
          ]),
        );
      });
      card.append(rwRow);
    } else if (claimedCnt > 0 || lostCnt > 0) {
      card.append(
        el('div', 'qh-receipt-rw-summary', `收益结算：兑现 ${claimedCnt} · 错失 ${lostCnt}`),
      );
    }

    const actions = el('div', 'qh-receipt-actions');
    if (hasDiary && typeof onJumpDiary === 'function') {
      actions.append(
        el(
          'button',
          'qh-link-btn qh-receipt-diary-btn',
          '翻阅手记日记 ↗',
          { type: 'button' },
          { click: () => onJumpDiary(r.diaryIndex) },
        ),
      );
    }
    if (typeof onDismiss === 'function') {
      actions.append(
        el(
          'button',
          'qh-btn qh-btn--xs qh-btn--paper qh-receipt-dismiss',
          '收起',
          { type: 'button', title: '确认已阅并立即移出待阅区' },
          { click: () => onDismiss(r.id) },
        ),
      );
    }
    card.append(actions);
    cards.append(card);
  });

  slot.append(cards);
  return slot;
}

/** 渲染单条风物/余波词条，支持墨水圆章、限时倒计时与修改模式两步删除。 */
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

function createSafeImg(url, alt, className, onFail) {
  const img = document.createElement('img');
  img.className = className;
  img.alt = alt || '';
  img.loading = 'lazy';
  img.decoding = 'async';
  img.referrerPolicy = 'no-referrer';
  img.addEventListener('error', () => {
    onFail?.();
  });
  img.src = url;
  return img;
}

/** 渲染单条旅途见闻手账卡（支持 5 类墨印、时代戳、无图 100% 隐身缩略图、修改模式删除与贴图）。 */
function renderTravelNoteCard(
  note,
  {
    editMode = false,
    confirmDeleteLore = '',
    editingLoreImageKey = '',
    imageApi = null,
    onToggleConfirmLore,
    onDeleteLoreNote,
    onToggleEditLoreImage,
    onSaveLoreImage,
    onOpenLightbox,
  } = {},
) {
  const noteUid = `lore:${note.rawKey}:${note.index}:${note.date}:${note.title}`;
  const imgKey = `${note.regionName}|${note.date}|${note.title}`;
  const confirming = !!(editMode && confirmDeleteLore === noteUid);
  const editingImg = !!(editMode && editingLoreImageKey === imgKey);
  const catCls = LORE_CAT_CLASS[note.category] || 'is-cat-fengmao';
  const eraCls = note.layer === 'past'
    ? ' is-era-past'
    : (note.layer === 'future' ? ' is-era-future' : (note.layer === 'undated' ? ' is-era-undated' : ''));
  const eraStamp = loreEraStampText(note);
  const resolvedImg = imageApi?.resolveNoteImage?.({
    region: note.regionName,
    date: note.date,
    title: note.title,
    category: note.category,
  }) || null;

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
      const existingRef = imageApi?.getCustomRef?.({
        region: note.regionName,
        date: note.date,
        title: note.title,
      }) || '';
      acts.append(
        el(
          'button',
          'qh-trait-btn',
          existingRef ? '改图' : '贴图',
          { type: 'button' },
          { click: () => onToggleEditLoreImage?.(editingImg ? '' : imgKey) },
        ),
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

  const bodyRow = el('div', 'qh-travel-body-row' + (resolvedImg ? ' has-photo' : ''));
  if (note.body) {
    bodyRow.append(el('p', 'qh-travel-body', note.body));
  }
  if (resolvedImg && resolvedImg.src) {
    const photoBtn = el(
      'button',
      'qh-travel-photo-btn',
      null,
      { type: 'button', title: '点击查看大图' },
      {
        click: () => onOpenLightbox?.({
          src: resolvedImg.src,
          title: note.title || note.regionName,
          subtitle: [note.regionName, note.category, note.date].filter(Boolean).join(' · '),
          body: note.body || '',
        }),
      },
    );
    const imgEl = createSafeImg(
      resolvedImg.thumb || resolvedImg.src,
      note.title || note.regionName,
      'qh-travel-photo-img',
      () => {
        imageApi?.markFailed?.(resolvedImg.src);
        photoBtn.remove();
        bodyRow.classList.remove('has-photo');
      },
    );
    photoBtn.append(imgEl);
    bodyRow.append(photoBtn);
  }
  card.append(bodyRow);

  if (editingImg) {
    const currentRef = imageApi?.getCustomRef?.({
      region: note.regionName,
      date: note.date,
      title: note.title,
    }) || '';
    const input = el('input', 'qh-lore-img-input', null, {
      type: 'text',
      value: currentRef,
      placeholder: '填图包相对路径（如 风车镇-食宿.webp）或 https:// 链接，留空清除',
    });
    const editor = el('div', 'qh-lore-img-editor', [
      input,
      el('div', 'qh-lore-img-editor-acts', [
        el(
          'button',
          'qh-trait-btn is-confirm',
          '保存贴图',
          { type: 'button' },
          { click: () => onSaveLoreImage?.(note, input.value) },
        ),
        el(
          'button',
          'qh-trait-btn is-cancel',
          '取消',
          { type: 'button' },
          { click: () => onToggleEditLoreImage?.('') },
        ),
      ]),
    ]);
    card.append(editor);
  }

  return card;
}

/** 渲染「风物志」双页（PC：左页城邦现状+当代见闻+异时旧卷 / 右页世界剪报+旅途足迹时间轴；Mobile：纵向叠排）。 */
export function renderLoreView(
  qb,
  {
    regionDisplay = '未识别区域',
    selectedRegionKey = '',
    archiveOpen = false,
    expandedTraitUid = '',
    traitsAllOpen = false,
    editMode = false,
    confirmDeleteTrait = '',
    confirmDeleteLore = '',
    editingLoreImageKey = '',
    compact = false,
    imageApi = null,
    onSelectRegion,
    onToggleArchive,
    onToggleTraitChip,
    onToggleTraitsAll,
    onToggleConfirm,
    onDeleteTrait,
    onToggleConfirmLore,
    onDeleteLoreNote,
    onToggleEditLoreImage,
    onSaveLoreImage,
    onOpenLightbox,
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

  const buildLocalSection = () => {
    const perm = localEntries.filter((e) => !e.isTemp);
    const temp = localEntries.filter((e) => e.isTemp);
    const section = el('div', 'qh-lore-section');

    if (viewingOther) {
      section.append(
        el('div', 'qh-lore-revisit-bar', [
          el('span', 'qh-lore-revisit-text', `正在回看旧地「${activeName}」档案`),
          el(
            'button',
            'qh-lore-back-btn',
            `↩ 返回当前所在（${currentGroup.regionName}）`,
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
        el('span', 'qh-sheet-badge', `${totalBadgeCount} 条`),
        editMode ? el('span', 'qh-sheet-badge is-edit', '修改模式') : null,
      ]),
    ]);
    section.append(head);

    // 城邦封面明信片横幅（无图 100% 隐身；加载失败立刻整块移除）
    const coverHit = imageApi?.resolveCover?.(activeName) || null;
    if (coverHit && coverHit.src) {
      const coverWrap = el(
        'button',
        'qh-lore-cover',
        null,
        { type: 'button', title: `点击查看「${activeName}」大图` },
        {
          click: () => onOpenLightbox?.({
            src: coverHit.src,
            title: activeName,
            subtitle: activeRegion.lastVisitDay ? `最近到访 · ${activeRegion.lastVisitDay}` : '城邦风貌',
            body: '',
          }),
        },
      );
      const coverImg = createSafeImg(coverHit.thumb || coverHit.src, activeName, 'qh-lore-cover-img', () => {
        imageApi?.markFailed?.(coverHit.src);
        coverWrap.remove();
      });
      coverWrap.append(coverImg, el('span', 'qh-lore-cover-caption', activeName));
      section.append(coverWrap);
    }

    // 1) 当代旅途见闻（第一人称随笔）
    if (contemporaryNotes.length > 0) {
      const maxContemp = loreState?.maxContemporary || 4;
      section.append(el('div', 'qh-subhead', `旅途见闻（${contemporaryNotes.length}/${maxContemp}）`));
      const noteList = el('div', 'qh-travel-list');
      contemporaryNotes.forEach((note) => {
        noteList.append(
          renderTravelNoteCard(note, {
            editMode,
            confirmDeleteLore,
            editingLoreImageKey,
            imageApi,
            onToggleConfirmLore,
            onDeleteLoreNote,
            onToggleEditLoreImage,
            onSaveLoreImage,
            onOpenLightbox,
          }),
        );
      });
      section.append(noteList);
    }

    // 2) 限时与常驻地区现状词条（默认收成彩色标签胶囊墙，点击胶囊展开该条，按分区独立展开全部；修改模式自动全展开）
    const isSectionOpen = (sectionKey) => {
      if (editMode) return true;
      if (traitsAllOpen && typeof traitsAllOpen === 'object') return Boolean(traitsAllOpen[sectionKey]);
      return Boolean(traitsAllOpen);
    };

    const renderLocalTraitSection = (heading, entries, sectionKey) => {
      if (!entries.length) return;
      const sectionExpanded = isSectionOpen(sectionKey);
      const headRow = el('div', 'qh-subhead-row', [
        el('div', 'qh-subhead', `${heading}（${entries.length}）`),
        !editMode
          ? el(
              'button',
              'qh-subhead-toggle' + (sectionExpanded ? ' is-open' : ''),
              sectionExpanded ? '收起 ▴' : '展开全部 ▾',
              {
                type: 'button',
                'data-trait-section': sectionKey,
                'aria-expanded': sectionExpanded ? 'true' : 'false',
              },
              { click: () => onToggleTraitsAll?.(sectionKey, !sectionExpanded) },
            )
          : null,
      ]);
      section.append(headRow);

      if (sectionExpanded) {
        const list = el('div', 'qh-lore-list');
        entries.forEach((entry) => {
          list.append(
            renderAftermathEntry(entry, 'local', {
              editMode,
              confirmDeleteTrait,
              onToggleConfirm,
              onDeleteTrait,
            }),
          );
        });
        section.append(list);
        return;
      }

      const chipWall = el('div', 'qh-trait-chip-wall');
      let expandedEntry = null;
      entries.forEach((entry) => {
        const traitUid = `local:${entry.key}:${entry.index}:${entry.text}`;
        const isActive = expandedTraitUid === traitUid;
        if (isActive) expandedEntry = entry;
        const toneCls = entry.tone ? ` is-${entry.tone}` : '';
        const ttlText = formatTraitCountdown(entry, false);
        const label = entry.tag || (entry.isTemp ? '限时异动' : '地区现状');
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
      section.append(chipWall);

      if (expandedEntry) {
        const detailWrap = el('div', 'qh-trait-chip-detail', [
          renderAftermathEntry(expandedEntry, 'local', {
            editMode: false,
            confirmDeleteTrait: '',
            onToggleConfirm,
            onDeleteTrait,
          }),
        ]);
        section.append(detailWrap);
      }
    };

    renderLocalTraitSection('限时活动与近期异动', temp, 'temp');
    renderLocalTraitSection('地区现状与余波', perm, 'perm');

    // 3) 底部可折叠跨时代旧卷（折叠时不创建任何 <img> DOM）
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
              editingLoreImageKey,
              imageApi,
              onToggleConfirmLore,
              onDeleteLoreNote,
              onToggleEditLoreImage,
              onSaveLoreImage,
              onOpenLightbox,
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

    // 上半区：全大陆重大余波（世界剪报）
    section.append(
      el('div', 'qh-sheet-head', [
        el('div', 'qh-sheet-head-main', [
          el('div', 'qh-sheet-kicker', 'CONTINENTAL DISPATCH · 世界剪报'),
          el('h2', 'qh-sheet-title', '全大陆重大余波'),
        ]),
        el('span', 'qh-sheet-badge is-world', `${worldEntries.length} 篇`),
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
      const list = el('div', 'qh-clipping-list');
      worldEntries.forEach((entry) => {
        list.append(
          renderAftermathEntry(entry, 'world', {
            editMode,
            confirmDeleteTrait,
            onToggleConfirm,
            onDeleteTrait,
          }),
        );
      });
      section.append(list);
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
        const statsBits = [];
        if (reg.notes.length > 0) statsBits.push(`见闻 ${reg.notes.length}`);
        if (reg.aftermathCount > 0) statsBits.push(`现状 ${reg.aftermathCount}`);
        if (!statsBits.length) statsBits.push('已到访');
        const station = el(
          'button',
          'qh-footprint-station' + (reg.isCurrent ? ' is-current' : '') + (isSelected ? ' is-selected' : ''),
          [
            el('span', 'qh-footprint-dot', null, { 'aria-hidden': 'true' }),
            el('div', 'qh-footprint-card', [
              el('div', 'qh-footprint-top', [
                el('span', 'qh-footprint-name', reg.regionName),
                reg.isCurrent ? el('span', 'qh-footprint-here', '当前驻地') : null,
              ]),
              el('div', 'qh-footprint-meta', [
                reg.lastVisitDay ? el('span', 'qh-footprint-day', reg.lastVisitDay) : null,
                el('span', 'qh-footprint-counts', statsBits.join(' · ')),
              ]),
            ]),
          ],
          {
            type: 'button',
            'data-lore-region': reg.regionKey,
            'aria-pressed': isSelected ? 'true' : 'false',
          },
          {
            click: () => onSelectRegion?.(reg.isCurrent ? '' : reg.regionKey),
          },
        );
        timeline.append(station);
      });
      section.append(timeline);
    }

    return section;
  };

  if (compact) {
    return el('div', 'qh-mobile-scroll qh-pocket-lore', [
      buildLocalSection(),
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
    onSelectIndex,
    onToggleMobileIndex,
  } = {},
) {
  const entries = Array.isArray(qb?.diaryEntries) ? qb.diaryEntries : [];
  const total = entries.length;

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
      const out = diaryOutcomeMeta(entry.outcome);
      const sequels = Array.isArray(entry.sequels) ? entry.sequels : [];

      const row = el(
        'button',
        'qh-diary-index-item' + (isSelected ? ' is-selected' : ''),
        [
          el('div', 'qh-diary-index-top', [
            el('span', 'qh-diary-index-no', `No.${String(pos + 1).padStart(2, '0')}`),
            entry.date ? el('span', 'qh-diary-index-date', entry.date) : null,
            entry.region ? el('span', 'qh-diary-index-region', entry.region) : null,
          ]),
          el('div', 'qh-diary-index-title', entry.displayTitle || entry.title || '无题随笔'),
          el('div', 'qh-diary-index-foot', [
            out ? el('span', `qh-wax-mini ${out.cls}`, out.text) : null,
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
    const out = diaryOutcomeMeta(activeEntry.outcome);
    const sequels = Array.isArray(activeEntry.sequels) ? activeEntry.sequels : [];
    const page = el('article', 'qh-diary-entry');

    const metaRow = el('div', 'qh-diary-meta-row', [
      activeEntry.date ? el('span', 'qh-diary-meta-pill', activeEntry.date) : null,
      activeEntry.region ? el('span', 'qh-diary-meta-pill is-region', activeEntry.region) : null,
      activeEntry.category ? el('span', 'qh-diary-meta-pill', activeEntry.category) : null,
      out ? el('span', `qh-wax-stamp ${out.cls}`, out.text) : null,
      activeEntry.mood ? el('span', 'qh-diary-mood-stamp', `心境 · ${activeEntry.mood}`) : null,
    ]);
    page.append(metaRow);

    page.append(el('h2', 'qh-diary-entry-title', activeEntry.displayTitle || activeEntry.title || '无题随笔'));

    const bodyText = String(activeEntry.body || '').trim();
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
          .trim()
          .split(/\r?\n+/)
          .forEach((p) => {
            const c = p.trim();
            if (c) sqBody.append(el('p', 'qh-diary-para', c));
          });
        sqCard.append(sqBody);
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
    const topBar = el('div', 'qh-diary-mobile-bar', [
      el(
        'button',
        'qh-btn qh-btn--sm qh-btn--paper' + (mobileIndexOpen ? ' is-active' : ''),
        mobileIndexOpen ? '收起目录 ▴' : `目录（${total} 篇）▾`,
        { type: 'button', 'aria-expanded': mobileIndexOpen ? 'true' : 'false' },
        { click: () => onToggleMobileIndex?.() },
      ),
      el('div', 'qh-diary-mobile-nav', [
        el(
          'button',
          'qh-btn qh-btn--xs qh-btn--paper',
          '←',
          { type: 'button', disabled: !prevEntry, 'aria-label': '上一篇' },
          { click: () => prevEntry && onSelectIndex?.(entryKeyOf(prevEntry, activePos - 1)) },
        ),
        el('span', 'qh-diary-mobile-pos', `${activePos + 1}/${total}`),
        el(
          'button',
          'qh-btn qh-btn--xs qh-btn--paper',
          '→',
          { type: 'button', disabled: !nextEntry, 'aria-label': '下一篇' },
          { click: () => nextEntry && onSelectIndex?.(entryKeyOf(nextEntry, activePos + 1)) },
        ),
      ]),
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

/** 渲染单条任务的预期收益区（剧情 6 栏启用专属 1+2+3 圆满奖励金字塔；其余保持原网格）。 */
export function renderQuestRewardsBox(
  item,
  { rewardDisplayMode = REWARD_DISPLAY_MODES.MYSTERY, questEditRewards = false, onCycleSlot } = {},
) {
  const rewardItems = Array.isArray(item.rewardItems) && item.rewardItems.length > 0
    ? item.rewardItems
    : (Array.isArray(item.rewards) ? item.rewards : []).map((rw, idx) => ({ slot: idx + 1, text: rw, claimed: false, lost: false }));
  const totalSlots = rewardItems.length || item.expectedSlots;
  const claimedCount = typeof item.claimedCount === 'number'
    ? item.claimedCount
    : rewardItems.filter((r) => r.claimed).length;
  const lostCount = typeof item.lostCount === 'number'
    ? item.lostCount
    : rewardItems.filter((r) => !r.claimed && r.lost).length;
  const isEmptyChainRewards = rewardItems.length === 0 && !!item.isEventChain;
  const isEmptyFormalRewards = rewardItems.length === 0 && !item.isEventChain && !!item.fromFormalOnly;
  const rewardTitle = isEmptyChainRewards
    ? '预期收益 · 随事件链揭晓'
    : (isEmptyFormalRewards
      ? '预期收益 · 随剧情揭晓'
      : (claimedCount > 0 && lostCount > 0
        ? `预期收益 · 共 ${totalSlots} 栏（兑现 ${claimedCount} · 失效 ${lostCount}）`
        : (lostCount > 0
          ? `预期收益 · 已失效 ${lostCount} / ${totalSlots} 栏`
          : (claimedCount > 0
            ? `预期收益 · 已兑现 ${claimedCount} / ${totalSlots} 栏`
            : `预期收益 · ${totalSlots} 栏`))));
  const canEditThisQuest = !!(questEditRewards && item.accepted && !item.fromFormalOnly && !item.isEventChain);
  const useMystery = rewardDisplayMode === REWARD_DISPLAY_MODES.MYSTERY && !canEditThisQuest;
  const rewardNote = item.isEventChain
    ? (rewardItems.length > 0 ? '事件链明面报酬 · 其余以实际推进为准' : '以事件链实际推进为准')
    : (item.fromFormalOnly
      ? (useMystery ? '来自原版任务列表 · 仅示品质' : '来自原版任务列表，只读展示')
      : (canEditThisQuest
        ? (rewardDisplayMode === REWARD_DISPLAY_MODES.MYSTERY
          ? '已临时展开明文：点击下方收益轮换（待获得 / 已兑现 ✓ / 已失效 ✕），可在「设置」关闭'
          : '修改模式：点击下方收益轮换（待获得 / 已兑现 ✓ / 已失效 ✕），可在「设置」关闭')
        : (questEditRewards
          ? '接取后可在修改模式中切换收益状态'
          : (useMystery ? '神秘预告 · 仅示品质 · 兑现揭晓' : '模糊预告 · 兑现打 ✓ · 错失标 ✕'))));

  const rewardHeadRight = el('div', 'qh-rewards-head-right', [
    canEditThisQuest
      ? el('span', 'qh-sheet-badge is-edit', '修改模式')
      : el('span', 'qh-quest-rewards-note', rewardNote),
  ]);

  const rewardBox = el('div', 'qh-quest-rewards' + (canEditThisQuest ? ' is-editing' : '') + (useMystery ? ' is-mystery-box' : ''));
  rewardBox.append(
    el('div', 'qh-quest-rewards-head', [
      el('span', 'qh-quest-rewards-title', rewardTitle),
      rewardHeadRight,
    ]),
  );
  if (canEditThisQuest) {
    rewardBox.append(el('div', 'qh-quest-rewards-subnote', rewardNote));
  }

  if (rewardItems.length > 0) {
    const isStoryPyramid = item.category === '剧情任务' && rewardItems.length === 6 && !item.fromFormalOnly;
    const renderMysterySlot = (rw, revealedList) => {
      const isClaimed = !!rw.claimed;
      const isLost = !isClaimed && !!rw.lost;
      const info = classifyRewardSlot(rw.text, {
        slot: rw.slot,
        category: item.category,
        rank: item.rank,
        totalSlots: rewardItems.length,
      });
      const cleanTxt = cleanRewardDisplayText(rw.text) || `收益 ${rw.slot || ''}`;
      const stateCls = isClaimed ? ' is-claimed' : (isLost ? ' is-lost' : ' is-open');
      const slotIdx = String(rw.slot).padStart(2, '0');
      const tip = isClaimed
        ? `已兑现（${info.fullLabel}）：${cleanTxt}`
        : (isLost ? `已错失 · ${info.fullLabel}` : `未知收益 · ${info.fullLabel}（兑现后揭晓）`);
      if (isClaimed) {
        revealedList.push({ slotIdx, info, text: cleanTxt });
      }
      return el(
        'div',
        `qh-mystery-slot is-tier-${info.tier}${stateCls}`,
        [
          el('span', 'qh-mystery-idx', slotIdx),
          isClaimed
            ? el('span', 'qh-mystery-corner is-claimed', '✓')
            : (isLost ? el('span', 'qh-mystery-corner is-lost', '✕') : null),
          el('span', 'qh-mystery-glyph', isClaimed ? '✓' : (isLost ? '✕' : '?'), { 'aria-hidden': 'true' }),
          el('span', 'qh-mystery-tier', isLost ? `${info.label}·错失` : info.label),
        ],
        { title: tip, 'aria-label': tip, 'data-tier': info.tier },
      );
    };
    const renderPerfectMysteryBanner = (rw, revealedList) => {
      const isClaimed = !!rw.claimed;
      const isLost = !isClaimed && !!rw.lost;
      const info = classifyRewardSlot(rw.text, {
        slot: rw.slot,
        category: item.category,
        rank: item.rank,
        totalSlots: rewardItems.length,
      });
      const cleanTxt = cleanRewardDisplayText(rw.text) || `收益 ${rw.slot || ''}`;
      const stateCls = isClaimed ? ' is-claimed' : (isLost ? ' is-lost' : ' is-open');
      const slotIdx = String(rw.slot).padStart(2, '0');
      const desc = isClaimed
        ? `已圆满解锁：${cleanTxt}`
        : (isLost
          ? '本轮按普通完成或折损结算，圆满奖励已失效'
          : '达成明面与过程要求圆满结案解锁，普通完成该栏失效');
      const stateText = isClaimed ? '✓ 已兑现' : (isLost ? '✕ 已错失' : '待解锁');
      const tip = isClaimed
        ? `圆满奖励已兑现（${info.fullLabel}）：${cleanTxt}`
        : (isLost
          ? `圆满奖励已错失 · ${info.fullLabel}`
          : `圆满奖励 · ${info.fullLabel}（圆满结案解锁，普通完成该栏失效）`);
      if (isClaimed) {
        revealedList.push({ slotIdx, info, text: cleanTxt });
      }
      return el(
        'div',
        `qh-mystery-slot qh-reward-perfect-banner is-tier-${info.tier}${stateCls}`,
        [
          el('div', 'qh-perfect-glyph', isClaimed ? '✓' : (isLost ? '✕' : '?'), { 'aria-hidden': 'true' }),
          el('div', 'qh-perfect-body', [
            el('div', 'qh-perfect-head', [
              el('span', 'qh-perfect-badge', '★ 圆满奖励'),
              el('span', 'qh-perfect-tier', isLost ? `${info.fullLabel} · 错失` : info.fullLabel),
            ]),
            el('div', 'qh-perfect-desc', desc),
          ]),
          el('span', `qh-perfect-state${stateCls}`, stateText),
        ],
        { title: tip, 'aria-label': tip, 'data-tier': info.tier, 'data-slot': String(rw.slot || 1) },
      );
    };
    const renderPlainChip = (rw, isPerfectBanner = false) => {
      const isClaimed = !!rw.claimed;
      const isLost = !isClaimed && !!rw.lost;
      const cleanTxt = cleanRewardDisplayText(rw.text) || `收益 ${rw.slot || ''}`;
      const stateCls = isClaimed ? ' is-claimed' : (isLost ? ' is-lost' : '');
      const statusStamp = isClaimed
        ? el('span', 'qh-reward-stamp is-claimed', '✓')
        : (isLost ? el('span', 'qh-reward-stamp is-lost', '✕') : el('span', 'qh-reward-stamp is-open', '□'));
      const perfectSub = isClaimed
        ? '已圆满解锁兑现'
        : (isLost ? '普通完成或折损结算 · 该栏已失效' : '达成过程要求圆满结案解锁 · 普通完成该栏失效');
      const children = isPerfectBanner
        ? [
          statusStamp,
          el('div', 'qh-perfect-plain-body', [
            el('div', 'qh-perfect-plain-top', [
              el('span', 'qh-perfect-badge', '★ 圆满奖励'),
              el('span', 'qh-quest-reward-text', cleanTxt),
            ]),
            el('div', 'qh-perfect-plain-sub', perfectSub),
          ]),
        ]
        : [
          statusStamp,
          el('span', 'qh-quest-reward-idx', String(rw.slot).padStart(2, '0')),
          el('span', 'qh-quest-reward-text', cleanTxt),
        ];
      const baseCls = isPerfectBanner ? 'qh-quest-reward-chip qh-reward-perfect-chip' : 'qh-quest-reward-chip';
      if (canEditThisQuest) {
        const nextTitle = isClaimed
          ? '点击切换为已失效 ✕'
          : (isLost ? '点击恢复为待获得 □' : '点击标记为已兑现 ✓');
        return el(
          'button',
          `${baseCls} is-editable${stateCls}`,
          children,
          { type: 'button', title: nextTitle },
          {
            click: () => {
              if (typeof onCycleSlot === 'function') onCycleSlot(item.id, rw.slot, item.title);
            },
          },
        );
      }
      return el('div', `${baseCls}${stateCls}`, children);
    };

    if (useMystery) {
      const revealedList = [];
      if (isStoryPyramid) {
        const pyramid = el('div', 'qh-reward-pyramid is-mystery', [
          renderPerfectMysteryBanner(rewardItems[0], revealedList),
          el('div', 'qh-quest-reward-grid is-mystery is-cols-2', rewardItems.slice(1, 3).map((rw) => renderMysterySlot(rw, revealedList))),
          el('div', 'qh-quest-reward-grid is-mystery', rewardItems.slice(3, 6).map((rw) => renderMysterySlot(rw, revealedList))),
        ]);
        rewardBox.append(pyramid);
      } else {
        const mysteryColsCls = rewardItems.length <= 2
          ? ' is-cols-2'
          : (rewardItems.length >= 7 ? ' is-cols-5' : '');
        const mysteryGrid = el('div', `qh-quest-reward-grid is-mystery${mysteryColsCls}`);
        rewardItems.forEach((rw) => {
          mysteryGrid.append(renderMysterySlot(rw, revealedList));
        });
        rewardBox.append(mysteryGrid);
      }

      if (revealedList.length > 0) {
        const revBox = el('div', 'qh-mystery-revealed', [
          el('div', 'qh-mystery-revealed-head', `已揭晓战利品 · ${revealedList.length} 项`),
          el(
            'div',
            'qh-mystery-revealed-list',
            revealedList.map((entry) => el('div', `qh-mystery-revealed-item is-tier-${entry.info.tier}`, [
              el('span', 'qh-mystery-revealed-mark', '✓'),
              el('span', 'qh-mystery-revealed-idx', entry.slotIdx),
              el('span', 'qh-mystery-revealed-tag', entry.info.label),
              el('span', 'qh-mystery-revealed-text', entry.text),
            ])),
          ),
        ]);
        rewardBox.append(revBox);
      }
    } else if (isStoryPyramid) {
      const pyramid = el('div', 'qh-reward-pyramid is-plain', [
        renderPlainChip(rewardItems[0], true),
        el('div', 'qh-quest-reward-grid is-plain-mid', rewardItems.slice(1, 3).map((rw) => renderPlainChip(rw, false))),
        el('div', 'qh-quest-reward-grid is-plain-base', rewardItems.slice(3, 6).map((rw) => renderPlainChip(rw, false))),
      ]);
      rewardBox.append(pyramid);
    } else {
      const chips = el('div', 'qh-quest-reward-grid');
      rewardItems.forEach((rw) => {
        chips.append(renderPlainChip(rw, false));
      });
      rewardBox.append(chips);
    }
  } else if (isEmptyChainRewards) {
    rewardBox.append(
      el('div', 'qh-quest-reward-empty is-chain', '本任务承接自独立事件链，阶段报酬与最终收获以事件链实际推进为准。'),
    );
  } else if (isEmptyFormalRewards) {
    rewardBox.append(
      el('div', 'qh-quest-reward-empty', '以原版任务推进与实际发放为准。'),
    );
  } else {
    rewardBox.append(el('div', 'qh-quest-reward-empty', '待情报核实'));
  }

  return rewardBox;
}

export const MAX_NOTE_SELECTION = 5;

export const NOTE_ACTION_MODES = [
  { id: 'verify', label: '核实' },
  { id: 'show', label: '出示' },
  { id: 'prep', label: '准备' },
  { id: 'raw', label: '只插入词条' },
];

const NOTE_STATUS_META = {
  待核实: { cls: 'is-pending-verify', label: '待核实' },
  待准备: { cls: 'is-pending-prep', label: '待准备' },
  已核实: { cls: 'is-verified', label: '已核实' },
  已准备: { cls: 'is-prepared', label: '已准备' },
  已推翻: { cls: 'is-refuted', label: '已推翻' },
};

/** 构造 4 种固定单主语句式（核实 / 出示 / 准备 / 只插入词条）。 */
export function buildNoteActionText(actionKind, tags = []) {
  const cleanTags = (Array.isArray(tags) ? tags : [])
    .map((t) => String(t ?? '').trim())
    .filter(Boolean)
    .slice(0, MAX_NOTE_SELECTION);
  if (!cleanTags.length) return '';
  const quoted = cleanTags.map((t) => `「${t}」`).join('');
  if (actionKind === 'show') return `我把${quoted}拿给对方看。`;
  if (actionKind === 'prep') return `我已经按${quoted}做好准备，现在出发。`;
  if (actionKind === 'raw') return quoted;
  return cleanTags.length === 1
    ? `我想核实${quoted}这条线索。`
    : `我想核实${quoted}这几条线索。`;
}

/** 按首个选中条目的状态给出默认动作类型。 */
export function defaultNoteActionKind(selectedNotes = []) {
  const first = Array.isArray(selectedNotes) && selectedNotes.length ? selectedNotes[0] : null;
  if (!first) return 'verify';
  if (first.status === '待准备' || first.status === '已准备') return 'prep';
  if (first.status === '已核实') return 'show';
  return 'verify';
}

/** 渲染单个任务的「行动笔记」便签墙（随手贴小纸条：默认仅露标题与语义色边，点击展开正文与来源，勾选框免展开直接勾）。 */
export function renderQuestNotesPane(
  item,
  {
    compact = false,
    editMode = false,
    seenSnapshot = null,
    selectedUids = null,
    expandedUids = null,
    confirmDeleteNote = '',
    isNoteUnreadFn = null,
    onToggleSelect,
    onToggleExpand,
    onToggleExpandAll,
    onToggleConfirmDelete,
    onDeleteNote,
  } = {},
) {
  const pane = el('div', 'qh-notes-pane' + (compact ? ' is-compact' : ''));
  const notes = Array.isArray(item?.notes) ? item.notes : [];
  const counts = item?.noteCounts || { total: 0, pendingVerify: 0, pendingPrep: 0, verified: 0, prepared: 0, refuted: 0 };
  const questKey = item?.notesKey || item?.stableNoteId || item?.id || '';
  const selSet = selectedUids instanceof Set ? selectedUids : new Set(Array.isArray(selectedUids) ? selectedUids : []);
  const expSet = expandedUids instanceof Set ? expandedUids : new Set(Array.isArray(expandedUids) ? expandedUids : []);
  const allNoteUids = notes.map((n) => `${questKey}:${n.key}`);
  const isAllExpanded = Boolean(editMode || (allNoteUids.length > 0 && allNoteUids.every((u) => expSet.has(u))));

  // PC 端迷你状态计数与全展开开关（手机端 <=768px 隐藏且 compact 下不渲染多余 1 行摘要）
  let expandAllBtn = null;
  if (!compact) {
    const bits = [];
    if (counts.pendingVerify > 0) bits.push(`${counts.pendingVerify} 待核实`);
    if (counts.pendingPrep > 0) bits.push(`${counts.pendingPrep} 待准备`);
    if (counts.verified > 0) bits.push(`${counts.verified} 已核实`);
    if (counts.prepared > 0) bits.push(`${counts.prepared} 已准备`);
    if (counts.refuted > 0) bits.push(`${counts.refuted} 已推翻`);
    if (bits.length > 0) {
      expandAllBtn = !editMode
        ? el(
            'button',
            'qh-notes-expand-all',
            isAllExpanded ? '全部收起 ▴' : '全部展开 ▾',
            { type: 'button', 'aria-expanded': isAllExpanded ? 'true' : 'false' },
          )
        : null;
      pane.append(
        el('div', 'qh-notes-mini-counts', [
          el('span', 'qh-notes-mini-text', bits.join(' · ')),
          expandAllBtn || el('span', 'qh-notes-pc-tip', '点纸条展开 · 勾选拼句'),
        ]),
      );
    }
  }

  if (notes.length === 0) {
    pane.append(el('div', 'qh-notes-empty', '当前任务暂无行动笔记。'));
    return pane;
  }

  const board = el('div', 'qh-note-board' + (editMode ? ' is-edit-mode' : ''));
  const rowRefs = [];

  const syncExpandAllBtn = () => {
    if (!expandAllBtn || editMode) return;
    const allOpen = rowRefs.length > 0 && rowRefs.every((r) => r.getExpanded());
    expandAllBtn.textContent = allOpen ? '全部收起 ▴' : '全部展开 ▾';
    expandAllBtn.setAttribute('aria-expanded', allOpen ? 'true' : 'false');
  };

  notes.forEach((note) => {
    const noteUid = `${questKey}:${note.key}`;
    const isSelected = selSet.has(noteUid);
    let expanded = Boolean(editMode || expSet.has(noteUid));
    const isUnread = typeof isNoteUnreadFn === 'function' ? Boolean(isNoteUnreadFn(seenSnapshot, questKey, note)) : false;
    const meta = NOTE_STATUS_META[note.status] || NOTE_STATUS_META['待核实'];
    const confirming = Boolean(editMode && !note.preset && confirmDeleteNote === noteUid);

    const row = el(
      'div',
      `qh-note-row ${meta.cls}${isSelected ? ' is-selected' : ''}${expanded ? ' is-expanded' : ''}${note.used ? ' is-used' : ''}${confirming ? ' is-confirming' : ''}`,
      null,
      {
        'data-note-uid': noteUid,
        'data-note-key': note.key,
      },
    );

    const checkBtn = el(
      'button',
      'qh-note-check-btn',
      [el('span', 'qh-note-check', isSelected ? '✓' : '', { 'aria-hidden': 'true' })],
      {
        type: 'button',
        role: 'checkbox',
        'aria-checked': isSelected ? 'true' : 'false',
        'aria-label': `勾选行动笔记：${note.tag}`,
        title: isSelected ? '取消勾选' : '勾选此条用于组合动作句式',
      },
      {
        click: (ev) => {
          ev.stopPropagation();
          onToggleSelect?.(item, note, row);
        },
      },
    );

    const caretEl = el('span', 'qh-note-caret', expanded ? '▴' : '▾', { 'aria-hidden': 'true' });

    const topBar = el(
      'div',
      'qh-note-row-top',
      null,
      !editMode
        ? {
            role: 'button',
            tabindex: '0',
            'aria-expanded': expanded ? 'true' : 'false',
          }
        : null,
    );
    const leftMeta = el('div', 'qh-note-row-badges', [
      checkBtn,
      el('span', 'qh-note-tag', note.tag),
      note.status === '已准备' && note.used ? el('span', 'qh-note-used-pill', '已用') : null,
      isUnread ? el('span', 'qh-note-unread-dot', null, { title: '新线索 / 状态更新', 'aria-label': '未读' }) : null,
    ]);
    const rightMeta = el('div', 'qh-note-row-right', [
      el('span', `qh-note-status ${meta.cls}`, meta.label),
      !editMode ? caretEl : null,
    ]);
    topBar.append(leftMeta, rightMeta);

    const detailWrap = el('div', 'qh-note-detail');
    detailWrap.hidden = !expanded;

    if (note.status === '已推翻' && (note.oldClaim || note.refuteReason)) {
      const refutedBody = el('div', 'qh-note-body qh-note-body--refuted', [
        note.oldClaim ? el('del', 'qh-note-old-claim', note.oldClaim) : null,
        note.oldClaim && note.refuteReason ? el('span', 'qh-note-arrow', ' → ') : null,
        note.refuteReason ? el('span', 'qh-note-refute-reason', note.refuteReason) : null,
      ]);
      detailWrap.append(refutedBody);
    } else if (note.content) {
      detailWrap.append(el('div', 'qh-note-body', note.content));
    }

    const detailFoot = el('div', 'qh-note-detail-foot');
    if (note.source) {
      detailFoot.append(el('span', 'qh-note-source-foot', `来自 · ${note.source}`));
    }
    if (editMode && !note.preset) {
      const acts = el('div', 'qh-trait-actions');
      if (confirming) {
        acts.append(
          el(
            'button',
            'qh-trait-btn is-confirm',
            '确认删除',
            { type: 'button' },
            {
              click: (ev) => {
                ev.stopPropagation();
                onDeleteNote?.(questKey, note.key);
              },
            },
          ),
          el(
            'button',
            'qh-trait-btn is-cancel',
            '取消',
            { type: 'button' },
            {
              click: (ev) => {
                ev.stopPropagation();
                onToggleConfirmDelete?.('');
              },
            },
          ),
        );
      } else {
        acts.append(
          el(
            'button',
            'qh-trait-btn is-delete',
            '删除',
            { type: 'button' },
            {
              click: (ev) => {
                ev.stopPropagation();
                onToggleConfirmDelete?.(noteUid);
              },
            },
          ),
        );
      }
      detailFoot.append(acts);
    }
    if (detailFoot.children.length > 0) {
      detailWrap.append(detailFoot);
    }

    const setExpanded = (next, notify = true) => {
      expanded = Boolean(next);
      row.classList.toggle('is-expanded', expanded);
      if (!editMode) topBar.setAttribute('aria-expanded', expanded ? 'true' : 'false');
      detailWrap.hidden = !expanded;
      caretEl.textContent = expanded ? '▴' : '▾';
      if (notify) onToggleExpand?.(noteUid, expanded);
      syncExpandAllBtn();
    };

    const handleTopToggle = (ev) => {
      if (editMode) return;
      if (ev.target && typeof ev.target.closest === 'function' && ev.target.closest('.qh-note-check-btn, .qh-trait-actions')) {
        return;
      }
      setExpanded(!expanded, true);
    };

    topBar.addEventListener('click', handleTopToggle);
    topBar.addEventListener('keydown', (ev) => {
      if (editMode) return;
      if (ev.key !== 'Enter' && ev.key !== ' ') return;
      if (ev.target && typeof ev.target.closest === 'function' && ev.target.closest('.qh-note-check-btn, .qh-trait-actions')) {
        return;
      }
      ev.preventDefault?.();
      setExpanded(!expanded, true);
    });

    row.append(topBar, detailWrap);
    board.append(row);
    rowRefs.push({ uid: noteUid, setExpanded, getExpanded: () => expanded });
  });

  if (expandAllBtn) {
    expandAllBtn.addEventListener('click', () => {
      const nextAll = !(rowRefs.length > 0 && rowRefs.every((r) => r.getExpanded()));
      rowRefs.forEach((r) => r.setExpanded(nextAll, false));
      onToggleExpandAll?.(allNoteUids, nextAll);
      syncExpandAllBtn();
    });
  }

  pane.append(board);
  return pane;
}

/**
 * 渲染底部固定行动笔记操作栏（挂载在 .qh-page-right 或 .qh-mobile-scroll 直接子节点上，避免被卡片 overflow:hidden 截断）。
 * 未勾选条目时默认隐身，勾选 >= 1 条后自动浮现；提供 _sync() 原地更新，勾选或切换动作无需整页重绘。
 */
export function renderNotesStickyBar({
  compact = false,
  visible = false,
  selectedNotes = [],
  actionKind = 'verify',
  onSelectAction,
  onAppend,
  onCopy,
  onClear,
} = {}) {
  const bar = el('div', 'qh-notes-sticky-bar' + (compact ? ' is-compact' : ''));
  const activeWrap = el('div', 'qh-notes-sticky-active');

  const modeRow = el('div', 'qh-notes-mode-row');
  const modeBtns = new Map();
  NOTE_ACTION_MODES.forEach((m) => {
    const btn = el(
      'button',
      'qh-notes-mode-btn',
      m.label,
      { type: 'button', 'data-note-action': m.id, 'aria-pressed': 'false' },
      { click: () => onSelectAction?.(m.id) },
    );
    modeBtns.set(m.id, btn);
    modeRow.append(btn);
  });

  const previewEl = el('div', 'qh-notes-preview');
  const btnRow = el('div', 'qh-notes-action-btns');

  const appendBtn = el(
    'button',
    `qh-btn qh-btn--sm ${compact ? 'qh-btn--paper' : 'qh-btn--teal'} qh-notes-append-btn`,
    '追加到输入框',
    { type: 'button', title: '安全追加到聊天输入框末尾，不会自动发送' },
    { click: () => onAppend?.() },
  );
  const copyBtn = el(
    'button',
    `qh-btn qh-btn--sm ${compact ? 'qh-btn--teal' : 'qh-btn--paper'} qh-notes-copy-btn`,
    '复制这句',
    { type: 'button', title: '复制组合后的句式到剪贴板' },
    { click: () => onCopy?.() },
  );
  const clearBtn = el(
    'button',
    'qh-btn qh-btn--sm qh-btn--ghost-ink qh-notes-clear-btn',
    '清空',
    { type: 'button' },
    { click: () => onClear?.() },
  );

  // 移动端以「复制这句」作为首要出口，PC 端以「追加到输入框」作为首要出口
  if (compact) {
    btnRow.append(copyBtn, appendBtn, clearBtn);
  } else {
    btnRow.append(appendBtn, copyBtn, clearBtn);
  }

  activeWrap.append(modeRow, previewEl, btnRow);
  bar.append(activeWrap);

  const sync = (nextSelected, nextAction, nextVisible) => {
    const list = Array.isArray(nextSelected) ? nextSelected : [];
    const hasSel = list.length > 0;
    const show = Boolean(nextVisible) && hasSel;
    bar.hidden = !show;
    if (!show) return;
    const kind = nextAction || defaultNoteActionKind(list);
    modeBtns.forEach((btn, id) => {
      const active = id === kind;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    const textPreview = buildNoteActionText(kind, list.map((n) => n.tag));
    previewEl.textContent = textPreview;
    clearBtn.textContent = `清空 (${list.length})`;
  };

  bar._sync = sync;
  sync(selectedNotes, actionKind, visible);
  return bar;
}
