// 任务情报板聚合推算（questBoardState / readState）。

import { DATA, DATA_VERSION } from '../data.js';
import {
  defaultQuestGenPrefs,
  isLegacyBoardGenPrefsValue,
  normalizeQuestGenPrefs,
  isDefaultQuestGenPrefs,
  summarizeQuestGenPrefs,
} from '../questPrefs.js';
import { readBondState } from '../bond.js';
import { isStoryArcTitle, readStoryArcState } from '../storyArc.js';
import { lastNonSystemIsAssistant, progressChatCount } from '../../shared/chatCount.js';
import { isEventChainHidden } from '../hiddenChains.js';
import {
  obj,
  text,
  safeStr,
  BOARD_KEY,
  fpOf,
  worldDay,
  boardNode,
  normalizeDay,
  resolveRegion,
  sameRegion,
  isWildRegion,
  isIsolatedLoc,
  classifyQuietSpace,
  normalizeQuestCategory,
  questDisplayGroup,
  QUEST_CATEGORY_ORDER,
  classifyQuestChannel,
  normalizeQuestWay,
  rescanFresh,
  rescanInFlight,
  normalizeQuestStance,
  normalizeQuestFocus,
  isOnceFocusExpired,
  EVENT_CHAIN_TAG_RE,
  stripQuestBackendTags,
  stripTaskTitle,
  matchFormalTask,
  extractHistoryStats,
  wasInHistoryFormalTasks,
  formalEntriesOf,
  CLAIMED_MARK_RE,
  LOST_MARK_RE,
  cleanRewardText,
  cleanStoryStatus,
  normalizeQuestRank,
  extractFormalQuestRank,
  formatQuestRankLabel,
  isClosedTaskStatus,
} from './common.js';
import {
  stableQuestNoteId,
  emptyNoteCounts,
  cleanNoteTag,
  isRawNoteRecord,
  parseTaskNotesBucket,
  findQuestNotesEntry,
  parseEventHookNotesConfig,
} from './notes.js';
import {
  parseLoreState,
  normalizeQuestDeadline,
  parseAftermathEntry,
} from './lore.js';
import {
  mergeRewardMapEntries,
  parseClaimedSet,
  parseLostSet,
  parseQuestRewardField,
  normalizeQuestRewards,
  parseDiaryEntries,
  enrichDiaryEntries,
  findDiaryIndex,
  parseReceipts,
} from './diaryReceipts.js';

/** 读取当前任务情报板状态。 */
export function questBoardState(stat, current = {}) {
  const board = boardNode(stat);
  const region = resolveRegion(stat, current.geoData || null);
  const nullCore = Boolean(current.nullCore);
  const currentDay = worldDay(stat);
  const lastRescanDay = normalizeDay(board['上次重扫日']);
  const rescanCooldownToday = Boolean(nullCore && currentDay && lastRescanDay && lastRescanDay === currentDay);
  const boardRegionKey = safeStr(board['区域键'] || board['区域']).trim();
  const boardRegionName = safeStr(board['区域'] || board['区域名']).trim();
  const collectSafeStrings = (arr) => {
    if (!Array.isArray(arr)) return [];
    const out = [];
    for (let i = 0; i < arr.length; i += 1) {
      const s = safeStr(arr[i]).trim();
      if (s) out.push(s);
    }
    return out;
  };
  const intents = collectSafeStrings(board['意向']);
  const intentSet = new Set(intents);
  const ignored = collectSafeStrings(board['忽略']);
  const everAcceptedList = collectSafeStrings(board['曾接取']);
  const everAcceptedSet = new Set(everAcceptedList);
  const everAcceptedNormSet = new Set(everAcceptedList.map(stripTaskTitle).filter(Boolean));
  const historyStats = Array.isArray(current.historyStats)
    ? current.historyStats
    : extractHistoryStats(current.chat || current.messages);
  const claimedMap = obj(board['已兑现']);
  const lostMap = obj(board['已失效']);
  const notesRoot = obj(board['笔记']);
  const externalNotesList = collectSafeStrings(board['外部笔记']);
  const externalNotesSet = new Set(externalNotesList);
  const isExternalNotesOn = (candidates = []) => candidates.some((c) => {
    const s = safeStr(c).trim();
    return Boolean(s && externalNotesSet.has(s));
  });

  const formalList = formalEntriesOf(stat);

  const rawList = [];
  if (Array.isArray(board['列表'])) {
    for (let idx = 0; idx < board['列表'].length; idx += 1) {
      const entry = board['列表'][idx];
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
      rawList.push({ entry, rawKey: '', idx });
    }
  } else {
    let idx = 0;
    for (const [k, v] of Object.entries(obj(board['列表']))) {
      const curIdx = idx;
      idx += 1;
      if (!v || typeof v !== 'object' || Array.isArray(v)) continue;
      rawList.push({ entry: v, rawKey: text(k), idx: curIdx });
    }
  }

  const hasBoardRegion = !!(boardRegionKey || boardRegionName);
  const noLocation = !(region.key || region.name);
  const playerRoot = obj(obj(stat)['主角']);
  const godNationName = safeStr(obj(obj(playerRoot['登神长阶'])['神国'])['名称']).trim();
  const hookQuietZone = Boolean(
    current.eventHooks
    && typeof current.eventHooks === 'object'
    && !Array.isArray(current.eventHooks)
    && Object.values(current.eventHooks).some(
      (cfg) => cfg && typeof cfg === 'object' && !Array.isArray(cfg) && cfg.active === true && cfg.quietZone === true,
    ),
  );
  const quietSpaceInfo = noLocation
    ? { quiet: false, reason: '', matched: '' }
    : classifyQuietSpace(region.raw, {
      region,
      geoData: current.geoData || null,
      godNationName,
      customZones: current.customQuietZones || null,
    });
  const isQuietSpace = !noLocation && (quietSpaceInfo.quiet || hookQuietZone);
  const quietSpaceReason = quietSpaceInfo.quiet ? quietSpaceInfo.reason : (hookQuietZone ? 'hook' : '');
  const quietTargetName = safeStr(region.name || region.raw).trim();
  const regionChanged = !noLocation && !sameRegion(region, boardRegionKey, boardRegionName, current.geoData || null);
  const wildRegion = !noLocation && !isQuietSpace && isWildRegion(region, current.geoData || null);
  const isolatedLoc = !noLocation && isIsolatedLoc(region.raw, region, current.geoData || null);
  const wildFreeExplore = wildRegion && (!hasBoardRegion || regionChanged);
  const wildFrozen = wildRegion && hasBoardRegion && regionChanged;
  const quietFrozen = isQuietSpace && hasBoardRegion;
  const pendingRescanObj = obj(board['待重扫']);
  const rescanPendingWildExplore = rescanFresh(pendingRescanObj, current)
    && (pendingRescanObj['野外免费探索'] === true || pendingRescanObj['免费探索'] === true);

  // 读取当前区域词条与世界词条（仅命中当前区域，不跨区混入；常驻与限时分开计额且自动跳过已过期限时词条）
  const maxAftermath = DATA.questBoard.maxAftermathPerScope || 3;
  const maxTempAftermath = DATA.questBoard.maxTempAftermathPerScope || 2;
  const aftermathRoot = obj(board['余波']);
  const collectAftermathEntries = (scopeKey, raw) => {
    const out = [];
    if (Array.isArray(raw)) {
      for (let idx = 0; idx < raw.length; idx += 1) {
        if (typeof raw[idx] !== 'string') continue;
        const parsed = parseAftermathEntry(raw[idx], currentDay);
        if (parsed.text && !parsed.expired) out.push({ key: scopeKey, index: idx, ...parsed });
      }
      return out;
    }
    if (typeof raw !== 'string') return out;
    const parsed = parseAftermathEntry(raw, currentDay);
    if (parsed.text && !parsed.expired) out.push({ key: scopeKey, index: 0, ...parsed });
    return out;
  };
  const capAftermathEntries = (entries) => {
    const permIndices = [];
    const tempIndices = [];
    entries.forEach((entry, idx) => {
      if (entry.isTemp) tempIndices.push(idx);
      else permIndices.push(idx);
    });
    const keepIdx = new Set([
      ...permIndices.slice(-maxAftermath),
      ...tempIndices.slice(-maxTempAftermath),
    ]);
    return entries.filter((_, idx) => keepIdx.has(idx));
  };
  const localRawEntries = [];
  if (region.key || region.name) {
    for (const [k, v] of Object.entries(aftermathRoot)) {
      const kk = text(k).trim();
      if (!kk || kk === '世界') continue;
      if (sameRegion(region, kk, kk, current.geoData || null)) {
        for (const entry of collectAftermathEntries(k, v)) localRawEntries.push(entry);
      }
    }
  }
  const localEntries = capAftermathEntries(localRawEntries);
  const worldEntries = capAftermathEntries(collectAftermathEntries('世界', aftermathRoot['世界']));
  const aftermath = {
    local: localEntries.map((e) => e.text),
    world: worldEntries.map((e) => e.text),
    localEntries,
    worldEntries,
  };

  const lore = parseLoreState(board, currentDay, region, aftermathRoot, current.geoData || null);

  const rawDiaryEntries = parseDiaryEntries(board['任务日记']);
  const diaryCount = rawDiaryEntries.length;
  const diarySignature = rawDiaryEntries
    .map((d) => `${d.index}|${d.id}|${d.displayTitle}|${d.date}|${d.body.length}|${d.bondNote ? `${d.bondNote.character}:${d.bondNote.thought.length}:${d.bondNote.attitude.length}` : ''}|${d.sequels.map((s) => s.body.length).join(',')}`)
    .join(';;');
  const receipts = parseReceipts(board['待阅回执'], rawDiaryEntries);
  const unreadReceiptCount = receipts.filter((r) => !r.read).length;

  const matchedFormalKeys = new Set();
  const boardStance = normalizeQuestStance(board['行动立场']);
  const normStoryStage = (raw) => {
    const s = safeStr(raw).trim();
    if (!s) return '';
    if (/终局|终幕|结局|收束|最终/.test(s)) return '终局';
    if (/变局|转折|深入|二幕|中段/.test(s)) return '变局';
    return '起势';
  };

  const boardItems = rawList
    .map(({ entry, rawKey, idx }) => {
      const r = obj(entry);
      const title = text(r['标题']).trim();
      if (!title) return null;
      const formal = matchFormalTask(formalList, title);
      if (formal) matchedFormalKeys.add(formal.key);
      if (formal && isClosedTaskStatus(formal.status)) return null;
      const accepted = !!formal;
      const rawIdField = safeStr(r['id']).trim();
      const rawNumField = safeStr(r['编号']).trim();
      const innerId = rawIdField || rawNumField;
      const explicitId = text(rawKey).trim() || innerId;
      const hasExplicitId = !!explicitId;
      const id = explicitId || `q${idx + 1}`;
      const stableNoteId = stableQuestNoteId(explicitId, title);
      const category = normalizeQuestCategory(r['类别']);
      const rank = normalizeQuestRank(r['等级'], { fallback: 'C' });
      const wayInfo = normalizeQuestWay(r['方式']);
      const location = safeStr(r['地点'] || boardRegionName || region.name).trim();
      const guide = safeStr(r['引导'] || r['切入'] || r['接取方式']).trim();
      const itemUpdatedDay = normalizeDay(r['更新日']);
      const dlBaseDay = itemUpdatedDay || normalizeDay(board['更新日']);
      const boardDlRawClean = safeStr(r['时限']).replace(/[\u200b-\u200d\ufeff]/g, '').trim();
      const formalDlRawClean = formal && formal.deadline
        ? safeStr(formal.deadline).replace(/[\u200b-\u200d\ufeff]/g, '').trim()
        : '';
      const boardDlInfo = normalizeQuestDeadline(r['时限'], currentDay, dlBaseDay);
      // 仅当 /任务列表 时限与情报板字面一致（原样抄录）时复用情报板基准日；独立改写的相对天数不误借旧基准日
      const formalDlBaseDay = formalDlRawClean && formalDlRawClean === boardDlRawClean ? dlBaseDay : '';
      const formalDlInfo = formalDlRawClean ? normalizeQuestDeadline(formal.deadline, currentDay, formalDlBaseDay) : { deadline: '', daysLeft: null };
      const deadlineInfo = formalDlInfo.deadline ? formalDlInfo : boardDlInfo;
      const deadline = deadlineInfo.deadline;
      const deadlineDaysLeft = deadlineInfo.daysLeft;
      const summary = safeStr(r['摘要']).trim();
      const channelInfo = classifyQuestChannel(r['方式'], guide, summary);
      const boardProgressRaw = safeStr(r['进展'] || r['动态'] || r['最新进展']).trim();
      const boardProgress = /^(?:尚未接取|未接取|暂未接取|未开始|尚未开始|待接取|待开启|暂无进展|暂无|无|待定|未知|待更新|冻结|—|-+|none|n\/a)$/i.test(boardProgressRaw)
        ? ''
        : boardProgressRaw;
      // 未接取任务处于冻结态，即使模型误填了占位进展也不展示「局势变动 / 最新进展」
      const progress = accepted ? (formal.progress || boardProgress) : '';
      const boardRewardField = parseQuestRewardField(r['预期收益']);
      const rawRewards = boardRewardField.rewards;
      const cleanTitle = stripQuestBackendTags(title);
      const isEventChain = EVENT_CHAIN_TAG_RE.test(safeStr(r['真相']))
        || EVENT_CHAIN_TAG_RE.test(title)
        || safeStr(r['来源']).trim() === '事件链';
      const rewardExtraKeys = [rawIdField, rawNumField, cleanTitle];
      const claimedInfo = parseClaimedSet(mergeRewardMapEntries(claimedMap, id, title, rawKey, rewardExtraKeys));
      const lostInfo = parseLostSet(mergeRewardMapEntries(lostMap, id, title, rawKey, rewardExtraKeys));
      const rewardItems = rawRewards.map((rawRw, rwIdx) => {
        const slot = rwIdx + 1;
        const cleanText = cleanRewardText(rawRw) || rawRw;
        const compact = cleanText.replace(/\s+/g, '');
        const claimed = CLAIMED_MARK_RE.test(rawRw)
          || claimedInfo.slots.has(slot)
          || claimedInfo.texts.has(compact);
        // 硬规则：已兑现优先于已失效（已拿到手的收益不倒扣）
        const lost = !claimed && (
          LOST_MARK_RE.test(rawRw)
          || lostInfo.slots.has(slot)
          || lostInfo.texts.has(compact)
        );
        return { slot, text: cleanText, claimed, lost };
      });
      const rewards = rewardItems.map((x) => x.text);
      const claimedCount = rewardItems.filter((x) => x.claimed).length;
      const lostCount = rewardItems.filter((x) => x.lost).length;
      const normTitle = stripTaskTitle(title);
      const everAccepted = everAcceptedSet.has(id)
        || (!!rawIdField && everAcceptedSet.has(rawIdField))
        || (!!rawNumField && everAcceptedSet.has(rawNumField))
        || everAcceptedSet.has(title)
        || (!!rawKey && everAcceptedSet.has(rawKey))
        || (!!normTitle && everAcceptedNormSet.has(normTitle));
      // 三合一完结判定：不在正式任务列表，且曾有兑现 / 曾接取 / 历史楼层曾在正式任务列表出现 → 已完结隐藏
      if (!accepted && (claimedCount > 0 || everAccepted || wasInHistoryFormalTasks(historyStats, id, title))) {
        return null;
      }
      const cfg = DATA.questBoard.categories[category] || DATA.questBoard.categories['支线任务'];
      const intent = intentSet.has(id)
        || (!!rawIdField && intentSet.has(rawIdField))
        || (!!rawNumField && intentSet.has(rawNumField))
        || intentSet.has(title)
        || (!!rawKey && intentSet.has(rawKey));
      const staleRegion = !accepted && !cfg.crossRegion && regionChanged && !wildRegion && !isolatedLoc;
      const diaryIndex = findDiaryIndex(rawDiaryEntries, id, title);
      // 禁用数组位置号 q${idx+1} 关联笔记：仅用显式键 / 稳定哈希 / 精确标题匹配
      const noteHit = findQuestNotesEntry(notesRoot, [
        text(rawKey),
        text(rawKey).trim(),
        rawIdField,
        rawNumField,
        stableNoteId,
        title,
        cleanTitle,
      ]);
      const notesKey = noteHit ? noteHit.notesKey : stableNoteId;
      const parsedNotes = noteHit
        ? parseTaskNotesBucket(noteHit.rawBucket, notesKey)
        : { notes: [], groups: [], counts: emptyNoteCounts() };
      const rawStage = safeStr(r['阶段']).trim();
      const storyStage = normStoryStage(rawStage);
      // 纯黑箱：只读取面向玩家卷宗展示的公开动态字段，不读取定调/阻力/真相
      const rawStoryPeople = r['人物'];
      const storyPeople = Array.isArray(rawStoryPeople)
        ? rawStoryPeople.map((x) => safeStr(x).replace(/[\r\n]+/g, ' ').trim()).filter(Boolean).join('｜')
        : safeStr(rawStoryPeople).replace(/[\r\n]+/g, ' ').trim();
      const storyStatus = cleanStoryStatus(r['现状']);
      const rawStoryRecaps = r['纪要'];
      const storyRecaps = Array.isArray(rawStoryRecaps)
        ? rawStoryRecaps.map((x) => safeStr(x).replace(/[\r\n]+/g, ' ').trim()).filter(Boolean).slice(-5)
        : (safeStr(rawStoryRecaps).trim() ? [safeStr(rawStoryRecaps).replace(/[\r\n]+/g, ' ').trim()] : []);
      const isFreeExplore = Boolean(
        rewardItems.length === 0
        && !isEventChain
        && (boardStance === 'opportunity' || (wildRegion && !wildFrozen)),
      );
      const boardNotesMode = isEventChain
        ? 'opt-in'
        : ((category === '剧情任务' || category === '本地主线') ? 'auto' : 'none');
      const boardNotesEnabled = boardNotesMode === 'auto'
        ? true
        : (boardNotesMode === 'opt-in' && isExternalNotesOn([stableNoteId, id, title, cleanTitle]));
      return {
        id,
        hasExplicitId,
        stableNoteId,
        notesKey,
        notesMode: boardNotesMode,
        notesEnabled: boardNotesEnabled,
        notesToggleKey: boardNotesMode === 'opt-in' ? (stableNoteId || id) : '',
        notes: parsedNotes.notes,
        noteGroups: parsedNotes.groups,
        noteCounts: parsedNotes.counts,
        noteCount: parsedNotes.counts.total,
        category,
        rank,
        title,
        displayTitle: stripQuestBackendTags(title) || title,
        way: wayInfo.way,
        wayKind: wayInfo.wayKind,
        channelType: channelInfo.channelType,
        channelLabel: channelInfo.channelLabel,
        guideLabel: wayInfo.guideLabel,
        guide,
        location,
        deadline,
        deadlineDaysLeft,
        summary,
        progress,
        storyStage,
        storyPeople,
        storyStatus,
        storyRecaps,
        isFreeExplore,
        updatedDay: itemUpdatedDay,
        accepted,
        fromFormalOnly: false,
        isEventChain,
        eventStage: '',
        formalTaskName: formal ? formal.key : '',
        formalStatus: formal ? (formal.status || '进行中') : '',
        rewards,
        rewardItems,
        rewardClaimMethod: boardRewardField.claimMethod,
        claimedCount,
        lostCount,
        expectedSlots: isEventChain ? rewardItems.length : (rewardItems.length || cfg.rewardSlots),
        intent,
        staleRegion,
        diaryIndex,
      };
    })
    .filter(Boolean);

  // 自动聚合未上墙的原版 /任务列表 进行中任务（只读展示；排除模型手滑写入的新版剧情篇章）
  const formalOnlyItems = formalList
    .filter((f) => !matchedFormalKeys.has(f.key) && !isClosedTaskStatus(f.status) && !isStoryArcTitle(stat, f.key))
    .map((f) => {
      const category = '支线任务';
      const rank = extractFormalQuestRank(f, '原版');
      const rewardField = parseQuestRewardField(f.reward);
      const rawRewards = rewardField.rewards;
      const rewardItems = rawRewards.map((rawRw, rwIdx) => {
        const cleanText = cleanRewardText(rawRw) || rawRw;
        const claimed = CLAIMED_MARK_RE.test(rawRw);
        const lost = !claimed && LOST_MARK_RE.test(rawRw);
        return { slot: rwIdx + 1, text: cleanText, claimed, lost };
      });
      const rewards = rewardItems.map((x) => x.text);
      const claimedCount = rewardItems.filter((x) => x.claimed).length;
      const lostCount = rewardItems.filter((x) => x.lost).length;
      const diaryIndex = findDiaryIndex(rawDiaryEntries, '', f.key);
      const formalDl = normalizeQuestDeadline(f.deadline, currentDay);
      const cleanFormalTitle = stripQuestBackendTags(f.key) || f.key;
      const formalStableId = stableQuestNoteId('', f.key);
      const formalNoteHit = findQuestNotesEntry(notesRoot, [formalStableId, f.key, cleanFormalTitle]);
      const formalNotesKey = formalNoteHit ? formalNoteHit.notesKey : formalStableId;
      const formalParsedNotes = formalNoteHit
        ? parseTaskNotesBucket(formalNoteHit.rawBucket, formalNotesKey)
        : { notes: [], groups: [], counts: emptyNoteCounts() };
      const formalNotesEnabled = isExternalNotesOn([formalStableId, f.key, cleanFormalTitle]);
      return {
        id: `formal:${f.key}`,
        hasExplicitId: false,
        stableNoteId: formalStableId,
        notesKey: formalNotesKey,
        notesMode: 'opt-in',
        notesEnabled: formalNotesEnabled,
        notesToggleKey: formalStableId,
        notes: formalParsedNotes.notes,
        noteGroups: formalParsedNotes.groups,
        noteCounts: formalParsedNotes.counts,
        noteCount: formalParsedNotes.counts.total,
        category,
        rank,
        title: f.key,
        displayTitle: cleanFormalTitle,
        way: '剧情触发',
        wayKind: 'clue',
        guideLabel: '任务目标',
        guide: f.goal,
        location: '',
        deadline: formalDl.deadline,
        deadlineDaysLeft: formalDl.daysLeft,
        summary: f.detail,
        progress: f.progress,
        updatedDay: '',
        accepted: true,
        fromFormalOnly: true,
        isEventChain: false,
        eventStage: '',
        formalTaskName: f.key,
        formalStatus: f.status || '进行中',
        rewards,
        rewardItems,
        rewardClaimMethod: rewardField.claimMethod,
        claimedCount,
        lostCount,
        expectedSlots: rewardItems.length,
        intent: false,
        staleRegion: false,
        diaryIndex,
      };
    });

  // 聚合进行中的世界书主线事件链（读取 stat_data.事件.开启/标题/阶段，纯只读不写入原版节点）
  const evRoot = obj(stat['事件']);
  const mainEventActive = evRoot['开启'] === true && evRoot['结束'] !== true;
  const mainEventTitle = mainEventActive ? safeStr(evRoot['标题']).trim() : '';
  const mainEventStage = mainEventActive ? safeStr(evRoot['阶段']).trim() : '';
  const eventChainOnlyItems = [];
  if (mainEventActive && mainEventTitle) {
    const normEvTitle = stripTaskTitle(mainEventTitle);
    const existing = [...boardItems, ...formalOnlyItems].find((it) => {
      const nt = stripTaskTitle(it.displayTitle || it.title);
      return it.title === mainEventTitle
        || it.displayTitle === mainEventTitle
        || (normEvTitle && nt && nt === normEvTitle);
    });
    if (existing) {
      existing.isEventChain = true;
      existing.accepted = true;
      existing.fromFormalOnly = true;
      existing.staleRegion = false;
      existing.intent = false;
      if (existing.notesMode !== 'auto') {
        const cleanEvTitle = stripQuestBackendTags(mainEventTitle) || mainEventTitle;
        const evStableId = existing.stableNoteId || stableQuestNoteId('', mainEventTitle);
        existing.notesMode = 'opt-in';
        existing.notesToggleKey = existing.notesToggleKey || evStableId;
        if (!existing.notesEnabled) {
          existing.notesEnabled = isExternalNotesOn([evStableId, mainEventTitle, cleanEvTitle, existing.title]);
        }
        if (existing.noteCount === 0) {
          const evNoteHit = findQuestNotesEntry(notesRoot, [evStableId, mainEventTitle, cleanEvTitle]);
          if (evNoteHit) {
            const parsedEvNotes = parseTaskNotesBucket(evNoteHit.rawBucket, evNoteHit.notesKey);
            existing.notesKey = evNoteHit.notesKey;
            existing.notes = parsedEvNotes.notes;
            existing.noteGroups = parsedEvNotes.groups;
            existing.noteCounts = parsedEvNotes.counts;
            existing.noteCount = parsedEvNotes.counts.total;
          }
        }
      }
      if (mainEventStage) {
        existing.eventStage = mainEventStage;
        if (!existing.progress) existing.progress = `当前阶段：${mainEventStage}`;
      }
    } else {
      const evDiaryIdx = findDiaryIndex(rawDiaryEntries, '', mainEventTitle);
      const cleanEvTitle = stripQuestBackendTags(mainEventTitle) || mainEventTitle;
      const evStableId = stableQuestNoteId('', mainEventTitle);
      const evNoteHit = findQuestNotesEntry(notesRoot, [evStableId, mainEventTitle, cleanEvTitle]);
      const evNotesKey = evNoteHit ? evNoteHit.notesKey : evStableId;
      const evParsedNotes = evNoteHit
        ? parseTaskNotesBucket(evNoteHit.rawBucket, evNotesKey)
        : { notes: [], groups: [], counts: emptyNoteCounts() };
      const evNotesEnabled = isExternalNotesOn([evStableId, mainEventTitle, cleanEvTitle]);
      eventChainOnlyItems.push({
        id: `event-chain:${mainEventTitle}`,
        hasExplicitId: false,
        stableNoteId: evStableId,
        notesKey: evNotesKey,
        notesMode: 'opt-in',
        notesEnabled: evNotesEnabled,
        notesToggleKey: evStableId,
        notes: evParsedNotes.notes,
        noteGroups: evParsedNotes.groups,
        noteCounts: evParsedNotes.counts,
        noteCount: evParsedNotes.counts.total,
        category: '剧情任务',
        rank: '事件链',
        title: mainEventTitle,
        displayTitle: cleanEvTitle,
        way: '事件推进',
        wayKind: 'clue',
        channelType: 'private',
        channelLabel: '非公开线索',
        guideLabel: '当前阶段',
        guide: mainEventStage || '进行中',
        location: '',
        deadline: '',
        deadlineDaysLeft: null,
        summary: '当前正在进行的主线事件链，剧情推进、判定与收获以原事件链为准。',
        progress: mainEventStage ? `当前阶段：${mainEventStage}` : '',
        updatedDay: '',
        accepted: true,
        fromFormalOnly: true,
        isEventChain: true,
        eventStage: mainEventStage,
        formalTaskName: '',
        formalStatus: '进行中',
        rewards: [],
        rewardItems: [],
        rewardClaimMethod: '',
        claimedCount: 0,
        lostCount: 0,
        expectedSlots: 0,
        intent: false,
        staleRegion: false,
        diaryIndex: evDiaryIdx,
      });
    }
  }

  // 聚合通过 qa_event_hooks 注册的活跃事件链（支持信号事件、主线事件与世界事件按需接入）
  const parseHooks = (raw) => {
    if (!raw) return null;
    if (typeof raw === 'string') {
      try {
        const parsed = JSON.parse(raw);
        return (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) ? parsed : null;
      } catch { return null; }
    }
    return (typeof raw === 'object' && !Array.isArray(raw)) ? raw : null;
  };
  const rawHooks = parseHooks(current?.eventHooks) || parseHooks(board['事件链配置']);
  if (rawHooks) {
    const unsafeKeys = new Set(['__proto__', 'constructor', 'prototype']);
    const seenHookIds = new Set();
    let hookCount = 0;
    for (const [rawId, cfg] of Object.entries(rawHooks)) {
      if (hookCount >= 8) break;
      const hookId = safeStr(rawId).trim();
      if (!hookId || unsafeKeys.has(hookId) || seenHookIds.has(hookId)) continue;
      if (!cfg || typeof cfg !== 'object' || Array.isArray(cfg) || cfg.active !== true) continue;
      const rawTitleClean = safeStr(cfg.title).replace(/[\r\n]+/g, ' ').trim().slice(0, 60).trim();
      const hookTitle = stripQuestBackendTags(rawTitleClean) || rawTitleClean;
      if (!hookTitle) continue;
      seenHookIds.add(hookId);
      hookCount += 1;
      const hookStage = safeStr(cfg.stage).replace(/[\r\n]+/g, ' ').trim().slice(0, 40).trim();
      const hookSummary = safeStr(cfg.summary).trim();
      const hookLoc = safeStr(cfg.location).trim();
      const hookGuide = safeStr(cfg.guide).trim();
      const hookDays = cfg.deadline && typeof cfg.deadline === 'object' && !Array.isArray(cfg.deadline) && cfg.deadline.enabled === true && Array.isArray(cfg.deadline.days)
        ? Array.from(new Set(
          cfg.deadline.days
            .filter((d) => typeof d !== 'boolean')
            .map((d) => Math.floor(Number(d)))
            .filter((d) => Number.isFinite(d) && d > 0 && d <= 36500),
        )).sort((a, b) => a - b).slice(0, 6)
        : [];
      const hookDeadline = hookDays.length ? `节点 ${hookDays.join('/')} 天` : '';
      const hookRewardField = parseQuestRewardField(cfg.rewards);
      const hookRawRewards = hookRewardField.rewards;
      const hookRewardItems = hookRawRewards.map((rawRw, rwIdx) => ({
        slot: rwIdx + 1,
        text: cleanRewardText(rawRw) || rawRw,
        claimed: CLAIMED_MARK_RE.test(rawRw),
        lost: !CLAIMED_MARK_RE.test(rawRw) && LOST_MARK_RE.test(rawRw),
      }));
      const hookNotesCfg = parseEventHookNotesConfig(cfg.notes);
      const hookOptInEnabled = !hookNotesCfg.enabled
        && isExternalNotesOn([hookId, hookTitle, stableQuestNoteId('', hookTitle)]);
      const resolveHookNotes = () => {
        const hit = findQuestNotesEntry(notesRoot, [hookId, hookTitle, stableQuestNoteId('', hookTitle)]);
        if (!hookNotesCfg.enabled && !hookOptInEnabled && !hit) return null;
        const nKey = hit ? hit.notesKey : hookId;
        const merged = {};
        if (hit && hit.rawBucket && typeof hit.rawBucket === 'object') {
          if (Array.isArray(hit.rawBucket)) {
            hit.rawBucket.forEach((v, i) => { merged[`c${i + 1}`] = v; });
          } else {
            Object.assign(merged, hit.rawBucket);
          }
        }
        const existingTags = new Set(
          Object.values(merged)
            .filter((v) => isRawNoteRecord(v))
            .map((v) => cleanNoteTag(v['标签'] ?? v.tag) || safeStr(v['内容'] ?? v.content).trim()),
        );
        const presetEntries = [];
        for (let i = 0; i < hookNotesCfg.preset.length; i += 1) {
          const item = hookNotesCfg.preset[i];
          const pTag = cleanNoteTag(item['标签'] ?? item.tag) || safeStr(item['内容'] ?? item.content).trim();
          if (pTag && existingTags.has(pTag)) continue;
          presetEntries.push(item);
        }
        const parsedLive = parseTaskNotesBucket(merged, nKey);
        if (!presetEntries.length) {
          return { notesKey: nKey, parsed: parsedLive };
        }
        const presetObj = {};
        presetEntries.forEach((item, i) => { presetObj[`p${i + 1}`] = item; });
        const parsedPreset = parseTaskNotesBucket(presetObj, nKey);
        parsedPreset.notes.forEach((n) => { n.preset = true; });
        const combinedRaw = {};
        Object.entries(merged).forEach(([k, v]) => { combinedRaw[k] = v; });
        presetEntries.forEach((item, i) => { combinedRaw[`p${i + 1}`] = item; });
        const combined = parseTaskNotesBucket(combinedRaw, nKey);
        const presetKeySet = new Set(presetEntries.map((_, i) => `p${i + 1}`));
        combined.notes.forEach((n) => {
          if (presetKeySet.has(n.key)) n.preset = true;
        });
        return { notesKey: nKey, parsed: combined };
      };
      const hookNotesData = resolveHookNotes();
      const hookNotesMode = hookNotesCfg.enabled ? 'auto' : 'opt-in';
      const hookNotesEnabled = hookNotesCfg.enabled || hookOptInEnabled;
      const normHookTitle = stripTaskTitle(hookTitle);
      const existing = [...eventChainOnlyItems, ...boardItems, ...formalOnlyItems].find((it) => {
        const nt = stripTaskTitle(it.displayTitle || it.title);
        return it.title === hookTitle
          || it.displayTitle === hookTitle
          || (normHookTitle && nt && nt === normHookTitle);
      });
      if (existing) {
        const isSyntheticMain = existing.id.startsWith('event-chain:');
        existing.isEventChain = true;
        existing.eventHookId = hookId;
        existing.accepted = true;
        existing.fromFormalOnly = true;
        existing.staleRegion = false;
        existing.intent = false;
        if (hookStage) {
          existing.eventStage = hookStage;
          if (isSyntheticMain || !existing.progress) existing.progress = `当前阶段：${hookStage}`;
        }
        if (hookSummary && isSyntheticMain) existing.summary = hookSummary;
        if (hookLoc && !existing.location) existing.location = hookLoc;
        if (hookGuide && (isSyntheticMain || !existing.guide || existing.guide === '进行中')) {
          existing.guide = hookGuide;
          existing.guideLabel = '切入指引';
        }
        if (hookDeadline && !existing.deadline) existing.deadline = hookDeadline;
        if (hookRewardItems.length && existing.rewardItems.length === 0) {
          existing.rewardItems = hookRewardItems;
          existing.rewards = hookRewardItems.map((x) => x.text);
          existing.rewardClaimMethod = hookRewardField.claimMethod || existing.rewardClaimMethod || '';
          existing.claimedCount = hookRewardItems.filter((x) => x.claimed).length;
          existing.lostCount = hookRewardItems.filter((x) => x.lost).length;
          existing.expectedSlots = hookRewardItems.length;
        }
        const prevWasOptIn = existing.notesMode === 'opt-in';
        existing.notesMode = hookNotesMode;
        existing.notesEnabled = hookNotesMode === 'auto'
          ? true
          : (hookNotesEnabled || (prevWasOptIn && existing.notesEnabled));
        existing.notesToggleKey = hookNotesMode === 'opt-in' ? hookId : '';
        if (hookNotesData && (existing.noteCount === 0 || hookNotesCfg.preset.length > 0)) {
          existing.notesKey = hookNotesData.notesKey;
          existing.notes = hookNotesData.parsed.notes;
          existing.noteGroups = hookNotesData.parsed.groups;
          existing.noteCounts = hookNotesData.parsed.counts;
          existing.noteCount = hookNotesData.parsed.counts.total;
        }
      } else {
        const rawCat = safeStr(cfg.category).trim();
        const hookCat = rawCat ? normalizeQuestCategory(rawCat) : '剧情任务';
        const hookRank = normalizeQuestRank(cfg.rank, { fallback: '事件链', allowSpecial: true });
        const hookDiaryIdx = findDiaryIndex(rawDiaryEntries, hookId, hookTitle, { trustCustomId: true });
        eventChainOnlyItems.push({
          id: `event-hook:${hookId}`,
          eventHookId: hookId,
          hasExplicitId: true,
          stableNoteId: hookId,
          notesKey: hookNotesData ? hookNotesData.notesKey : hookId,
          notesMode: hookNotesMode,
          notesEnabled: hookNotesEnabled,
          notesToggleKey: hookNotesMode === 'opt-in' ? hookId : '',
          notes: hookNotesData ? hookNotesData.parsed.notes : [],
          noteGroups: hookNotesData ? hookNotesData.parsed.groups : [],
          noteCounts: hookNotesData ? hookNotesData.parsed.counts : emptyNoteCounts(),
          noteCount: hookNotesData ? hookNotesData.parsed.counts.total : 0,
          category: hookCat,
          rank: hookRank,
          title: hookTitle,
          displayTitle: hookTitle,
          way: '事件推进',
          wayKind: 'clue',
          channelType: 'private',
          channelLabel: '非公开线索',
          guideLabel: hookGuide ? '切入指引' : '当前阶段',
          guide: hookGuide || hookStage || '进行中',
          location: hookLoc,
          deadline: hookDeadline,
          deadlineDaysLeft: null,
          summary: hookSummary || '当前正在进行的独立事件链，剧情推进、判定与收获以原事件链为准。',
          progress: hookStage ? `当前阶段：${hookStage}` : '',
          updatedDay: '',
          accepted: true,
          fromFormalOnly: true,
          isEventChain: true,
          eventStage: hookStage,
          formalTaskName: '',
          formalStatus: '进行中',
          rewards: hookRewardItems.map((x) => x.text),
          rewardItems: hookRewardItems,
          rewardClaimMethod: hookRewardField.claimMethod,
          claimedCount: hookRewardItems.filter((x) => x.claimed).length,
          lostCount: hookRewardItems.filter((x) => x.lost).length,
          expectedSlots: hookRewardItems.length,
          intent: false,
          staleRegion: false,
          diaryIndex: hookDiaryIdx,
        });
      }
    }
  }

  const displaySortOrder = (it) => {
    if (it.isEventChain) return 0;
    if (it.fromFormalOnly) return 2.5;
    const base = QUEST_CATEGORY_ORDER[it.category];
    return Number.isFinite(base) ? base + 1 : 9;
  };
  const allItems = [...eventChainOnlyItems, ...boardItems, ...formalOnlyItems].sort((a, b) => {
    const da = displaySortOrder(a);
    const db = displaySortOrder(b);
    if (da !== db) return da - db;
    if (a.accepted !== b.accepted) return a.accepted ? -1 : 1;
    if (a.intent !== b.intent) return a.intent ? -1 : 1;
    return 0;
  });

  // 前端事件链隐藏过滤（纯展示侧过滤，不改动原事件链变量；仅统计当前仍活跃的隐藏项）
  const rawHiddenChains = current?.hiddenChains;
  const hiddenChainSet = rawHiddenChains instanceof Set
    ? rawHiddenChains
    : (Array.isArray(rawHiddenChains) && rawHiddenChains.length ? new Set(rawHiddenChains) : null);
  const hiddenEventChains = [];
  const items = [];
  for (let i = 0; i < allItems.length; i += 1) {
    const it = allItems[i];
    if (hiddenChainSet && it.isEventChain && isEventChainHidden(it, hiddenChainSet)) {
      hiddenEventChains.push(it);
    } else {
      items.push(it);
    }
  }

  const storyChat = current?.chat ?? current?.messages;
  const storyLastIsAssistant = typeof current?.lastIsAssistant === 'boolean'
    ? current.lastIsAssistant
    : (Array.isArray(storyChat) ? lastNonSystemIsAssistant(storyChat) : null);
  const storyChatCount = current?.progressCount
    ?? current?.chatCount
    ?? (Array.isArray(storyChat) ? progressChatCount(storyChat) : null);
  const storyArc = readStoryArcState(stat, {
    chatCount: storyChatCount,
    lastIsAssistant: storyLastIsAssistant,
    eventHooks: current?.eventHooks,
    diaryEntries: rawDiaryEntries,
  });
  const diaryEntries = enrichDiaryEntries(rawDiaryEntries, { storyArc, receipts });
  const baseProgressSignature = items
    .filter((x) => x.progress)
    .map((x) => `${x.id}|${x.accepted ? 'formal' : x.updatedDay}|${x.progress}`)
    .join(';;');
  const progressSignature = [baseProgressSignature, storyArc.progressToken].filter(Boolean).join(';;');

  let eventChainCount = 0;
  let formalCount = 0;
  let storyCount = 0;
  let localCount = 0;
  let sideCount = 0;
  for (let i = 0; i < items.length; i += 1) {
    const grp = questDisplayGroup(items[i]);
    if (grp === '事件链') eventChainCount += 1;
    else if (grp === '原版任务') formalCount += 1;
    else if (grp === '剧情任务') storyCount += 1;
    else if (grp === '本地主线') localCount += 1;
    else sideCount += 1;
  }
  const counts = {
    total: items.length,
    eventChain: eventChainCount,
    formal: formalCount,
    story: storyCount,
    local: localCount,
    side: sideCount,
    accepted: items.filter((x) => x.accepted).length,
    editableAccepted: items.filter((x) => x.accepted && !x.fromFormalOnly && !x.isEventChain).length,
    intent: items.filter((x) => x.intent && !x.accepted).length,
    progressed: items.filter((x) => x.progress).length,
    notesTotal: items.reduce((sum, x) => sum + (x.noteCount || 0), 0),
    hiddenEventChains: hiddenEventChains.length,
  };

  const focusInfo = normalizeQuestFocus(board['关注方向']);
  const focus = {
    text: focusInfo.text,
    mode: focusInfo.mode,
    active: !!focusInfo.text && !isOnceFocusExpired(board, current),
  };
  const stance = boardStance;
  const rawGenPrefs = board['生成偏好'];
  const hasLegacyPrefs = isLegacyBoardGenPrefsValue(rawGenPrefs);
  const genPrefs = hasLegacyPrefs ? defaultQuestGenPrefs() : normalizeQuestGenPrefs(rawGenPrefs);
  const hasCustomPrefs = !isDefaultQuestGenPrefs(genPrefs);
  const genPrefsSummary = summarizeQuestGenPrefs(genPrefs);
  const bond = readBondState(stat, {
    eventHooks: current?.eventHooks,
    bondLockEnabled: current?.bondLockEnabled !== false,
    bondRewardPrefs: current?.bondRewardPrefs || null,
    diaryEntries,
  });

  return {
    regionKey: region.key,
    regionName: region.name,
    rawLocation: region.raw,
    boardRegionKey,
    boardRegionName,
    regionChanged,
    noLocation,
    isQuietSpace,
    quietSpaceReason,
    quietSpaceMatched: quietSpaceInfo.matched || '',
    quietTargetName,
    quietFrozen,
    isWildRegion: wildRegion,
    isIsolatedLoc: isolatedLoc,
    wildFreeExplore,
    wildFrozen,
    updatedDay: normalizeDay(board['更新日']),
    nullCore,
    lastRescanDay,
    rescanCooldownToday,
    rescanPending: rescanFresh(pendingRescanObj, current),
    rescanPendingWildExplore,
    rescanInFlight: rescanInFlight(pendingRescanObj, current),
    rescanFp: DATA.questBoard.rescanFp,
    focus,
    stance,
    genPrefs,
    hasCustomPrefs,
    hasLegacyPrefs,
    genPrefsSummary,
    bond,
    storyArc,
    progressSignature,
    intents,
    ignored,
    aftermath,
    lore,
    diaryEntries,
    diaryCount,
    diarySignature,
    receipts,
    unreadReceiptCount,
    items,
    hiddenEventChains,
    counts,
  };
}

/** 汇总任务助手面板所需全部状态。 */
export function readState(stat, current = {}) {
  return {
    version: DATA_VERSION,
    fp: fpOf(stat),
    day: worldDay(stat),
    questBoard: questBoardState(stat, current),
  };
}
