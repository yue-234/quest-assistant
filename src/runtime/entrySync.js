// 外部入口挂载（牛皮书悬浮球 / 魔法棒菜单）、红点未读同步与新线索气泡差分调度。

import { readState, effectiveChatCount, progressChatCount } from '../state.js';
import { mountFab } from '../fab.js';
import { mountWand } from '../wand.js';
import { ENTRY_MODES, normalizeEntryMode } from '../entryMode.js';
import { buildNotesSnapshot, countAllUnreadNotes, diffNotesSnapshots, readNotesSeen } from '../notesSeen.js';
import { readHiddenChains } from '../hiddenChains.js';

const QUEST_SEEN_KEY = 'quest_helper_seen_progress_v1';
const DIARY_SEEN_KEY = 'quest_helper_seen_diary_v1';

export function buildClueQuestsList(items = []) {
  if (!Array.isArray(items) || !items.length) return [];
  const list = [];
  for (let i = 0; i < items.length; i += 1) {
    const it = items[i];
    if (!it || !Array.isArray(it.notes) || it.notes.length === 0) continue;
    list.push({
      questKey: String(it.id || it.title || '').trim(),
      notesKey: String(it.notesKey || it.stableNoteId || it.id || '').trim(),
      title: String(it.displayTitle || it.title || '').trim() || '未命名委托',
      noteCount: it.notes.length,
      noteCounts: it.noteCounts && typeof it.noteCounts === 'object' ? { ...it.noteCounts } : null,
      accepted: !!(it.accepted || it.fromFormalOnly),
      order: i,
    });
  }
  list.sort((a, b) => Number(b.accepted) - Number(a.accepted) || a.order - b.order);
  return list;
}

export function createEntrySync(rt) {
  const { win, doc, host } = rt;

  const seenProgressKey = () => {
    const cid = host.readChatId();
    return cid ? `${QUEST_SEEN_KEY}:${cid}` : QUEST_SEEN_KEY;
  };

  const seenDiaryKey = () => {
    const cid = host.readChatId();
    return cid ? `${DIARY_SEEN_KEY}:${cid}` : DIARY_SEEN_KEY;
  };

  const syncEntryUnread = (statOverride = null, { allowBubble = false, preferredQuest = null } = {}) => {
    try {
      const stat = statOverride || host.readStat();
      if (!stat || typeof stat !== 'object') {
        rt.lastUnread = false;
        rt.lastClueQuests = [];
        rt.entryControl?.setUnread(false);
        rt.entryControl?.setClueQuests?.([]);
        return;
      }
      // 切聊天或无变量楼层瞬间读到空对象 {} 时视为变量未就绪，不覆盖已有线索基线以免后续全量误弹旧线索气泡；
      // 若此时刚切换聊天或尚未建基线，仍同步清空旧聊天残留的抽屉列表避免跨档串显
      const isUninitializedEmptyStat = !('事件' in stat) && !('主角' in stat) && Object.keys(stat).length === 0;
      if (isUninitializedEmptyStat) {
        const curChatId = String(host.readChatId?.() || '');
        if (rt.lastNotesSnapshot === null || curChatId !== rt.lastNotesChatId) {
          rt.lastClueQuests = [];
          rt.entryControl?.setClueQuests?.([]);
        }
        rt.lastUnread = false;
        rt.entryControl?.setUnread(false);
        return;
      }
      const chat = rt.readHostChat();
      const curChatId = String(host.readChatId?.() || '');
      const hiddenChains = readHiddenChains(host.readStorage, curChatId);
      const st = readState(stat, {
        floor: rt.readHostFloor(),
        chatCount: effectiveChatCount(chat),
        progressCount: progressChatCount(chat),
        geoData: rt.readHostGeoData(),
        eventHooks: rt.readHostEventHooks(),
        hiddenChains,
        chat,
        nullCore: host.isNullCore(),
        bondLockEnabled: rt.bondLockEnabled,
        bondRewardPrefs: rt.bondRewardPrefs,
      });
      const qb = st && st.questBoard ? st.questBoard : null;
      const sig = qb ? (qb.progressSignature || '') : '';
      const seen = host.readStorage(seenProgressKey());
      const progressUnread = !!(sig && sig !== seen);
      const receiptUnread = !!(qb && (qb.unreadReceiptCount || 0) > 0);
      const diarySig = qb ? (qb.diarySignature || '') : '';
      const seenDiary = host.readStorage(seenDiaryKey());
      const diaryUnread = !!(diarySig && diarySig !== seenDiary);
      // 悬浮入口由数秒自动淡出的轻量气泡提示新线索，不再点亮常驻红点；
      // 魔法棒入口无外部气泡通道，保留其菜单内线索未读提示避免失联
      const notesUnread = rt.entryMode === ENTRY_MODES.WAND && qb
        ? countAllUnreadNotes(readNotesSeen(host.readStorage, host.readChatId()), qb.items) > 0
        : false;
      rt.lastUnread = progressUnread || receiptUnread || diaryUnread || notesUnread;
      rt.entryControl?.setUnread(rt.lastUnread);

      const items = Array.isArray(qb?.items) ? qb.items : [];
      const hiddenItems = Array.isArray(qb?.hiddenEventChains) ? qb.hiddenEventChains : [];
      // 气泡差分仅针对当前可见 items（绝不为已隐藏事件链弹气泡），基线快照则保留全量指纹防止恢复显示时将旧笔记误判为新增
      const visibleSnapshot = buildNotesSnapshot(items);
      const fullSnapshot = hiddenItems.length ? buildNotesSnapshot([...items, ...hiddenItems]) : visibleSnapshot;
      const clueQuests = buildClueQuestsList(items);
      rt.lastClueQuests = clueQuests;

      const prefOpts = preferredQuest && (preferredQuest.questKey || preferredQuest.notesKey)
        ? {
            preferredQuestKey: String(preferredQuest.questKey || '').trim(),
            preferredNotesKey: String(preferredQuest.notesKey || '').trim(),
          }
        : undefined;

      if (rt.lastNotesSnapshot === null || curChatId !== rt.lastNotesChatId) {
        rt.lastNotesChatId = curChatId;
        rt.lastNotesSnapshot = fullSnapshot;
        rt.entryControl?.setClueQuests?.(clueQuests, prefOpts);
        return;
      }

      const diff = diffNotesSnapshots(rt.lastNotesSnapshot, visibleSnapshot);
      rt.lastNotesSnapshot = fullSnapshot;
      if (allowBubble && diff.hasChange) {
        rt.entryControl?.setClueQuests?.(clueQuests, {
          preferredQuestKey: diff.primaryQuestKey,
          preferredNotesKey: diff.primaryNotesKey,
        });
        if (!rt.panelOpened && rt.clueNotifyEnabled) {
          rt.entryControl?.showClueBubble?.({
            text: diff.text,
            questKey: diff.primaryQuestKey,
            notesKey: diff.primaryNotesKey,
          });
        }
      } else {
        rt.entryControl?.setClueQuests?.(clueQuests, prefOpts);
      }
    } catch {
      rt.lastUnread = false;
      rt.lastClueQuests = [];
      rt.entryControl?.setUnread(false);
      rt.entryControl?.setClueQuests?.([]);
    }
  };

  const mountActiveEntry = (mode = rt.entryMode) => {
    const prevMode = rt.entryMode;
    const nextMode = normalizeEntryMode(mode);
    const wasFab = rt.entryControl && prevMode !== ENTRY_MODES.WAND;
    const isFab = nextMode !== ENTRY_MODES.WAND;
    rt.entryMode = nextMode;
    if (wasFab && isFab) {
      // 在「手记+线索栏」与「极简手记」间热切，无需销毁重建 DOM
      rt.entryControl.setQuickBarEnabled?.(nextMode === ENTRY_MODES.FAB);
      rt.entryControl.setClueNotifyEnabled?.(rt.clueNotifyEnabled);
      return rt.entryMode;
    }
    rt.entryControl?.destroy();
    rt.entryControl = null;
    rt.entryControl = rt.entryMode === ENTRY_MODES.WAND
      ? mountWand(doc, win, { onOpen: () => void rt.open() })
      : mountFab(doc, win, {
          onOpen: () => void rt.open(),
          onOpenNotes: (target) => {
            const questKey = typeof target === 'string' ? target : String(target?.questKey || '').trim();
            const notesKey = typeof target === 'object' && target ? String(target.notesKey || '').trim() : '';
            void rt.open({ tab: 'board', questKey, notesKey, subTab: 'notes' });
          },
          quickBarEnabled: rt.entryMode === ENTRY_MODES.FAB,
          clueNotifyEnabled: rt.clueNotifyEnabled,
        });
    rt.entryControl.setHidden(rt.panelOpened);
    rt.entryControl.setUnread(rt.lastUnread);
    rt.entryControl.setMotionEnabled?.(rt.motionEnabled);
    rt.entryControl.setTheme?.(rt.resolvedTheme());
    rt.entryControl.setClueQuests?.(rt.lastClueQuests);
    // 切换入口模式后即时按新模式口径重算红点（如魔法棒模式需纳入行动笔记未读）
    if (rt.lastNotesSnapshot !== null) syncEntryUnread(null, { allowBubble: false });
    return rt.entryMode;
  };

  const resetForChat = () => {
    rt.lastClueQuests = [];
    rt.lastNotesSnapshot = null;
    rt.lastNotesChatId = '';
    rt.entryControl?.clearClueBubble?.();
    rt.entryControl?.setClueQuests?.([]);
  };

  return {
    syncEntryUnread,
    mountActiveEntry,
    resetForChat,
  };
}
