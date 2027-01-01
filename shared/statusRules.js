// 任务状态、渠道分流、等级、行动笔记状态与奖励标记共享规则（前后端与世界书唯一真源）。

const safeStr = (v) => (typeof v === 'string' ? v : (typeof v === 'number' && Number.isFinite(v) ? String(v) : ''));

export const NOTE_STATUS_LIST = ['备忘', '已核实', '已准备', '已推翻'];
export const NOTE_STATUS_ORDER = { 备忘: 0, 已核实: 1, 已准备: 2, 已推翻: 3 };
export const NOTE_STATUS_TIER = { 备忘: 0, 已核实: 1, 已准备: 1, 已推翻: 2 };

/** 归一化行动笔记四种状态标签（兼容老存档待核实/待准备与近义写法，默认归入中性备忘）。 */
export function normalizeNoteStatus(raw) {
  const s = safeStr(raw).trim().replace(/^[\[【(（]+|[\]】)）]+$/g, '').trim();
  if (NOTE_STATUS_LIST.includes(s)) return s;
  if (/推翻|证伪|否认|说谎|不实|造假/.test(s)) return '已推翻';
  if (/^(?:未|待|尚未|暂未)/.test(s)) return '备忘';
  if (/已核实|证实|查实|确认/.test(s)) return '已核实';
  if (/已准备|备妥|就绪|备齐/.test(s)) return '已准备';
  return '备忘';
}

export const CLOSED_TASK_RE = /(?:已完成|完成|已完结|完结|已结案|结案|已失败|失败|已结束|已终止|已取消|已放弃|放弃|已作废)/;
export const ACTIVE_TASK_STATUS_RE = /(?:进行中|推进中|执行中|探索中|调查中|追踪中|筹备中|补救中|潜伏中|交涉中|审理中|处理中|待推进|待继续|待进行|待触发|待处理|待执行|待探索|待调查|未开始|尚未开始|暂未开始)/;
export const UNFINISHED_TASK_STATUS_RE = /(?:未完成|尚未完成|暂未完成|待完成|仍未完成|还未完成|未全部完成|未完结|尚未完结|未结束|尚未结束|未结案|尚未结案|未达成|尚未达成)/;
export const PENDING_TURNIN_STATUS_RE = /(?:(?:待|等待|尚未|暂未|(?<!无)需返回|(?<!无)需前往|(?<!无)需回)[^\s，,。；;！!？?、()（）【】\[\]]{0,10}(?:提交|交付|结算|领取|领奖|验收|审核|复命|汇报|交割|兑现|上报|结案)|(?:待返回|等待返回|待回|等待回)[^\s，,。；;！!？?、()（）【】\[\]]{0,6}(?:公会|行会|委托人|委托方))/;
export const FULL_CLOSE_OVERRIDE_RE = /(?:(?:全部|所有|全数|全线|全程|总|整体|最终|最后一)(?:阶段|目标|步骤|环节|条件|任务|委托)?(?:均|都)?(?:已)?(?:圆满|完美|顺利|彻底)?(?:完成|达成|完结|结案|结束)|(?:(?<![子小分中后初首]|前置|前期|初期|分支)(?:任务|委托)|整体|主线|支线|本案)(?:已)?(?:全部|圆满|完美|顺利|彻底)?(?:完成|完结|结案|结束|彻底失败|失败|取消|放弃|终止|作废)|彻底失败|全线失败|已取消|已放弃|已终止|已作废)/;
export const EXPLICIT_HARD_ABORT_RE = /(?:彻底失败|全线失败|(?:(?<![子小分中后初首]|前置|前期|初期|分支)(?:任务|委托)|整体|主线|支线|本案)(?:已)?(?:彻底)?(?:失败|取消|放弃|终止|作废)|已失败|已放弃|已取消|已终止|已作废)/;
export const PARTIAL_STAGE_STATUS_RE = /(?:部分完成|初步完成|阶段性完成|分阶段完成|半完成|暂告段落|阶段[一二三四五六七八九十\d]+|第[一二三四五六七八九十\d]+[阶步环幕章轮段]|[一二三四五六七八九十\d]+阶段|(?:[Pp]|Phase|Stage)\s*\d+|(?:第[一二三四五六七八九十\d]+|首[个项步次]?|子|小|分|分支|前置|前期|初期|初步|先期|前半|中段)(?:阶段|目标|小目标|子目标|任务|步骤|环节|节点|条件|进度|调查|勘查|准备|筹备|侦察|交涉)|当前目标|(?:当前|本|此|该)(?:阶段|小目标|子目标|步骤|环节|节点)|(?:前往|进入|转入|转向|继续|推进至?|开启|解锁第?)(?:下一|下个|后续|第二|第三|第四|第五|第\d+|新|备选))/;
export const NEGATED_CLOSED_TOKEN_RE = /(?:未能|无法|不能|不可|无需|不必|未|尚未|暂未|并未|没有|没|不|勿|避免|防止|阻止|以免)\s*(?:全部|彻底)?(?:完成|完结|结案|结束|失败|取消|放弃|终止|作废)/g;
export const PROGRESS_FRACTION_CTX_BEFORE_RE = /(?:进度|阶段|目标|小目标|子目标|节点|步骤|环节|收集|讨伐|清剿|清理|击杀|调查|线索|完成度|任务|第)\s*[:：(\[（【]?\s*$/;
export const PROGRESS_FRACTION_CTX_AFTER_RE = /^\s*[\]）】)]?\s*(?:已完成|完成|达成|阶段|目标|小目标|子目标|节点|步骤|环节|项|个|处)/;
export const DATE_FRACTION_CTX_BEFORE_RE = /(?:日期|结案于|完成于|截止|至|于)\s*[:：(\[（【]?\s*$/;

export function hasIncompleteProgressRatio(status) {
  for (const m of status.matchAll(/(\d{1,3}(?:\.\d+)?)\s*%/g)) {
    const pct = Number(m[1]);
    if (Number.isFinite(pct) && pct >= 0 && pct < 100) return true;
  }
  for (const m of status.matchAll(/(?<![\d/.-])(\d{1,2})\s*\/\s*(\d{1,2})(?!\s*[/.-]\d|\s*[日号])/g)) {
    const cur = Number(m[1]);
    const total = Number(m[2]);
    if (!Number.isFinite(cur) || !Number.isFinite(total) || total < 2 || cur >= total) continue;
    const before = status.slice(0, m.index);
    const after = status.slice(m.index + m[0].length);
    if (DATE_FRACTION_CTX_BEFORE_RE.test(before)) continue;
    if (PROGRESS_FRACTION_CTX_BEFORE_RE.test(before) || PROGRESS_FRACTION_CTX_AFTER_RE.test(after)) {
      return true;
    }
    if (total <= 10) return true;
  }
  return false;
}

/** 精准判断任务状态是否为整条任务已结案（排除分段完成、未满进度、待提交领奖与进行中备注）。 */
export function isClosedTaskStatus(rawStatus) {
  const s = safeStr(rawStatus).trim();
  if (!s) return false;
  if (ACTIVE_TASK_STATUS_RE.test(s)) return false;
  const cleaned = s.replace(NEGATED_CLOSED_TOKEN_RE, '');
  if (
    EXPLICIT_HARD_ABORT_RE.test(cleaned)
    && !PENDING_TURNIN_STATUS_RE.test(s)
    && (!PARTIAL_STAGE_STATUS_RE.test(s) || FULL_CLOSE_OVERRIDE_RE.test(cleaned))
  ) {
    return true;
  }
  if (UNFINISHED_TASK_STATUS_RE.test(s)) return false;
  if (PENDING_TURNIN_STATUS_RE.test(s)) return false;
  if (hasIncompleteProgressRatio(s)) return false;
  if (PARTIAL_STAGE_STATUS_RE.test(s) && !FULL_CLOSE_OVERRIDE_RE.test(cleaned)) return false;
  return CLOSED_TASK_RE.test(cleaned);
}

export const PRIVATE_WAY_RE = /(?:私下|秘密|暗中|隐秘|密托|私托)/;
export const PUBLIC_WAY_RE = /(?:委托|悬赏|雇佣|征召|招募|代办|跑腿|采集|押运|护送|讨伐|通缉|清剿|狩猎|协防)/;
export const EXPLICIT_PUBLIC_GUIDE_RE = /(?:公告板|公告栏|公告牌|告示板|告示栏|告示牌|布告板|布告栏|布告牌|委托板|委托栏|悬赏榜|悬赏栏|悬赏板|揭榜|公开招募|公开悬赏|公会柜台|公会前台|行会柜台|行会前台|市政布告)/;
export const PRIVATE_GUIDE_STRONG_RE = /(?:后门|私下|暗中|低声|压低声音|避人|避开耳目|私托|密谈|耳语|悄悄|暗地|暗巷|耳目|私聊|背地|暗访)/;
export const PRIVATE_UNDERWORLD_CUE_RE = /(?:黑市|地下渠道|地下交易|地下中间人|地下帮派|密信|线人|踩点|戒备漏洞|掮客|私活|收赃|销赃|不问来路|后间|暗铺)/;
export const PRIVATE_GUIDE_WEAK_RE = /(?:传闻|风声|闲谈|目击|撞见|偶遇|打听)/;
export const PRIVATE_SUMMARY_CUE_RE = /(?:私下|暗中|避人|避开耳目|人多眼杂|不想声张|不宜声张|不可声张|切勿声张|不宜外传|不可外泄|暗地|密谈|私托|悄悄打听|暗访|偷偷)/;

export function classifyQuestChannel(rawWay, guide = '', summary = '') {
  const way = safeStr(rawWay).trim() || '委托';
  const g = safeStr(guide);
  const s = safeStr(summary);
  const isPrivateWay = PRIVATE_WAY_RE.test(way);
  const isPublicWay = PUBLIC_WAY_RE.test(way) && !isPrivateWay;
  const isExplicitPublicGuide = EXPLICIT_PUBLIC_GUIDE_RE.test(g);
  const hasStrongPrivate = PRIVATE_GUIDE_STRONG_RE.test(g) || PRIVATE_SUMMARY_CUE_RE.test(s);
  const hasUnderworldCue = (PRIVATE_UNDERWORLD_CUE_RE.test(g) || PRIVATE_UNDERWORLD_CUE_RE.test(s)) && !isExplicitPublicGuide;
  const hasWeakPrivate = PRIVATE_GUIDE_WEAK_RE.test(g) && !isExplicitPublicGuide;
  const isPublic = (isPublicWay || (isExplicitPublicGuide && !isPrivateWay)) && !hasStrongPrivate && !hasUnderworldCue && !hasWeakPrivate;
  return {
    channelType: isPublic ? 'public' : 'private',
    channelLabel: isPublic ? '公开告示' : '非公开线索',
    isPublic,
    tag: isPublic ? '公开' : (g ? '非公开' : `非公开·${way}`),
  };
}

export const CLAIMED_MARK_RE = /(?:[✓✔☑]|[\[【（(]\s*(?:已兑现|已发放|已领取|已获得|[✓✔☑])\s*[\]】）)]|\[\s*\d+\s*[✓✔☑]\s*\])/;
export const LOST_MARK_RE = /(?:[✕✗✘]|[\[【（(]\s*(?:已失效|已错失|已作废|[✕✗✘×])\s*[\]】）)]|\[\s*\d+\s*[✕✗✘×]\s*\]|^\s*×(?!\s*\d)|(?:\s+×|(?<!\d)×)\s*$)/;

const REWARD_BRACKET_FAMILY_OPEN = Object.freeze({
  '(': 'paren',
  '（': 'paren',
  '[': 'bracket',
  '【': 'bracket',
  '《': 'angle',
  '「': 'corner',
  '『': 'dcorner',
});
const REWARD_BRACKET_FAMILY_CLOSE = Object.freeze({
  ')': 'paren',
  '）': 'paren',
  ']': 'bracket',
  '】': 'bracket',
  '》': 'angle',
  '」': 'corner',
  '』': 'dcorner',
});
const REWARD_STRONG_DELIM_RE = /[;\n；|｜]/;
const REWARD_WEAK_DELIM_RE = /[、，,]/;
const REWARD_ALL_DELIM_RE = /[、，,;\n；|｜]/;
const REWARD_CLAIM_METHOD_RE = /^(?:[（(\[【]\s*)?(?:领取方式|领奖方式|发放方式|交割方式|领取地点|领取说明|获取方式|结算方式)\s*[:：]\s*([\s\S]*?)(?:\s*[）)\]】])?$/;
const REWARD_NONE_TEXT_RE = /^(?:无|暂无|没有|none|n\/a|null|undefined|-+|—+)$/i;

function computePairedBracketMask(s) {
  const paired = new Uint8Array(s.length);
  const stack = [];
  for (let i = 0; i < s.length; i += 1) {
    const ch = s[i];
    if (Object.prototype.hasOwnProperty.call(REWARD_BRACKET_FAMILY_OPEN, ch)) {
      stack.push({ idx: i, family: REWARD_BRACKET_FAMILY_OPEN[ch] });
    } else if (Object.prototype.hasOwnProperty.call(REWARD_BRACKET_FAMILY_CLOSE, ch)) {
      const fam = REWARD_BRACKET_FAMILY_CLOSE[ch];
      for (let j = stack.length - 1; j >= 0; j -= 1) {
        if (stack[j].family === fam) {
          const openIdx = stack[j].idx;
          stack.length = j;
          for (let k = openIdx; k <= i; k += 1) paired[k] = 1;
          break;
        }
      }
    }
  }
  return paired;
}

function isThousandsComma(s, i) {
  return s[i] === ',' && i > 0 && /\d/.test(s[i - 1]) && /^\d{3}(?!\d)/.test(s.slice(i + 1));
}

function splitTopLevelBy(s, delimRe) {
  const trimmed = safeStr(s).trim();
  if (!trimmed) return [];
  const paired = computePairedBracketMask(trimmed);
  const out = [];
  let start = 0;
  for (let i = 0; i < trimmed.length; i += 1) {
    if (!paired[i] && delimRe.test(trimmed[i]) && !isThousandsComma(trimmed, i)) {
      const part = trimmed.slice(start, i).trim();
      if (part) out.push(part);
      start = i + 1;
    }
  }
  const tail = trimmed.slice(start).trim();
  if (tail) out.push(tail);
  return out;
}

/** 仅在已闭合括号对外部按常见分隔符切分奖励字符串（保护数字千分位逗号与半全角混配括号）。 */
export function splitRewardTextTopLevel(raw) {
  return splitTopLevelBy(raw, REWARD_ALL_DELIM_RE);
}

/** 解析任务奖励字段：先按括号外强分隔符剥离完整「领取方式」子句（兼容句内逗号），再切分实际奖励条目。 */
export function parseQuestRewardField(raw) {
  const strongParts = Array.isArray(raw)
    ? raw.map((x) => safeStr(x).trim()).filter(Boolean)
    : splitTopLevelBy(raw, REWARD_STRONG_DELIM_RE);
  const rewards = [];
  const claimMethods = [];
  const consumeClaimIfMatched = (part) => {
    const cm = part.match(REWARD_CLAIM_METHOD_RE);
    if (!cm) return false;
    const method = safeStr(cm[1]).trim();
    if (method && !REWARD_NONE_TEXT_RE.test(method) && !claimMethods.includes(method)) {
      claimMethods.push(method);
    }
    return true;
  };
  for (let i = 0; i < strongParts.length; i += 1) {
    const seg = strongParts[i];
    if (!seg) continue;
    if (consumeClaimIfMatched(seg)) continue;
    if (Array.isArray(raw)) {
      rewards.push(seg);
      continue;
    }
    const subParts = splitTopLevelBy(seg, REWARD_WEAK_DELIM_RE);
    for (let j = 0; j < subParts.length; j += 1) {
      const sub = subParts[j];
      if (!sub) continue;
      if (consumeClaimIfMatched(sub)) {
        // 若同句在非分号前以逗号带出领取方式，后续逗号子句仍归入该领取方式而非拆成新奖励
        if (j + 1 < subParts.length && claimMethods.length > 0) {
          const rest = subParts.slice(j + 1).filter(Boolean).join('，');
          if (rest) claimMethods[claimMethods.length - 1] = `${claimMethods[claimMethods.length - 1]}，${rest}`;
        }
        break;
      }
      rewards.push(sub);
    }
  }
  return {
    rewards,
    claimMethod: claimMethods.join('；'),
  };
}

export function cleanRewardText(raw) {
  return safeStr(raw)
    .replace(/^\s*\[\s*\d+\s*[✓✔☑✕✗✘×□☐]?\s*\]\s*/g, '')
    .replace(/(?:\s*(?:[✓✔☑✕✗✘]|[\[【（(]\s*(?:已兑现|已发放|已领取|已获得|已失效|已错失|已作废|[✓✔☑✕✗✘×])\s*[\]】）)])|(?:\s+×|(?<!\d)×))+\s*$/g, '')
    .replace(/^\s*(?:[✓✔☑✕✗✘]|×(?!\s*\d)|[\[【（(]\s*(?:已兑现|已发放|已领取|已获得|已失效|已错失|已作废|[✓✔☑✕✗✘×])\s*[\]】）)])+\s*/g, '')
    .trim();
}

/** 清洗模型偶发抄入 `现状` 字段的回喂模板前缀（如「公开动态：出场人物：...｜现状：」「当前现状：」「现状：」）。 */
export function cleanStoryStatus(raw) {
  let s = safeStr(raw).replace(/[\r\n]+/g, ' ').trim();
  if (!s) return '';
  for (let i = 0; i < 4; i += 1) {
    const prev = s;
    s = s.replace(/^(?:公开动态\s*[:：]\s*)?(?:出场人物|人物)\s*[:：][\s\S]{0,200}?(?:[|｜；;]\s*|\s+)(?:当前)?现状\s*[:：]\s*/, '').trim();
    s = s.replace(/^(?:公开动态|当前现状|现状)\s*[:：]\s*/, '').trim();
    if (s === prev) break;
  }
  return s;
}

export const RANK_CN_STAGE_MAP = { 一: '1', 二: '2', 三: '3', 四: '4', 五: '5', 六: '6' };

/** 将显式等级字段（如「EX」「S级」「五阶」「5阶」「原版」）归一为稳定标签。 */
export function normalizeQuestRank(raw, { fallback = 'C', allowSpecial = false } = {}) {
  const s = safeStr(raw).trim();
  if (!s) return fallback;
  if (allowSpecial && (s === '原版' || s === '事件链')) return s;
  if (/(?<![A-Za-z0-9])EX(?:\s*级)?(?![A-Za-z0-9])/i.test(s)) return 'EX';
  const stageMatch = s.match(/(?<![\d一二三四五六七八九十])([1-6一二三四五六])\s*阶(?!段)/);
  if (stageMatch) {
    const num = RANK_CN_STAGE_MAP[stageMatch[1]] || stageMatch[1];
    return `${num}阶`;
  }
  const letterMatch = s.toUpperCase().match(/(?<![A-Z0-9])([SABCD])(?:\s*级)?(?![A-Z0-9])/);
  if (letterMatch) return letterMatch[1];
  return fallback;
}

/** 从自由文本（任务标题或详情）中提取显式带「级/阶」后缀的等级，避开普通英文与「第X阶段」。 */
export function extractRankFromText(raw) {
  const s = safeStr(raw).trim();
  if (!s) return '';
  if (/(?<![A-Za-z0-9])EX\s*级/i.test(s)) return 'EX';
  const letterMatch = s.match(/(?<![A-Za-z0-9])([SABCD])\s*级/i);
  if (letterMatch) return letterMatch[1].toUpperCase();
  const stageMatch = s.match(/(?<![\d一二三四五六七八九十])([1-6一二三四五六])\s*阶(?!段)/);
  if (stageMatch) {
    const num = RANK_CN_STAGE_MAP[stageMatch[1]] || stageMatch[1];
    return `${num}阶`;
  }
  return '';
}

/** 提取原版/外部任务等级：优先显式 等级 字段，其次标题 key，最后详情 detail，缺省回退「原版」。 */
export function extractFormalQuestRank(formal, fallback = '原版') {
  if (!formal || typeof formal !== 'object') return fallback;
  const fromField = normalizeQuestRank(formal.rank, { fallback: '', allowSpecial: true });
  if (fromField) return fromField;
  const fromKey = extractRankFromText(formal.key);
  if (fromKey) return fromKey;
  const fromDetail = extractRankFromText(formal.detail);
  if (fromDetail) return fromDetail;
  return fallback;
}

/** 格式化等级显示文案：原版/事件链/X阶原样展示，其余追加「级」（避免拼出「5阶级」）。 */
export function formatQuestRankLabel(rank, { spaced = false } = {}) {
  const s = safeStr(rank).trim();
  if (!s) return '';
  if (s === '原版' || s === '事件链' || /阶$/.test(s)) return s;
  return spaced ? `${s} 级` : `${s}级`;
}

export function stripTaskTitleWith(s, stripBackendTagsFn) {
  const base = typeof stripBackendTagsFn === 'function' ? stripBackendTagsFn(s) : safeStr(s).trim();
  return base
    .replace(/^\s*(?:[\[【]\s*(?:\d+\s*[✓✔☑✕✗✘×□☐]|已兑现|已失效|★?已锁定|待演进(?:[:：][^\]】]*)?|主线|支线|剧情|委托|悬赏|紧急|限时|日常|个人|团队|本地主线|剧情任务|支线任务|(?:EX|[SABCD])\s*级|[1-6一二三四五六]\s*阶(?!段))\s*[\]】]\s*)+/i, '')
    .replace(/(?:\s*(?:[（(][^）)]*[）)]|[\[【]\s*(?:\d+\s*[✓✔☑✕✗✘×□☐]|已兑现|已失效|★?已锁定|待演进(?:[:：][^\]】]*)?|主线|支线|剧情|委托|悬赏|紧急|限时|日常|个人|团队|本地主线|剧情任务|支线任务|(?:EX|[SABCD])\s*级|[1-6一二三四五六]\s*阶(?!段))\s*[\]】]))+\s*$/ig, '')
    .replace(/【/g, '[')
    .replace(/】/g, ']')
    .replace(/[\s·•・:：—\-－,，、。!！?？「」『』《》“”‘’"']+/g, '')
    .trim()
    .toLowerCase();
}

export function matchFormalTaskWith(formalList, title, stripFn) {
  if (!title || !Array.isArray(formalList) || !formalList.length) return null;
  const exact = formalList.find((t) => t.key === title);
  if (exact) return exact;
  const norm = stripFn(title);
  if (norm) {
    const normExact = formalList.find((t) => stripFn(t.key) === norm);
    if (normExact) return normExact;
    if (norm.length >= 4) {
      const normSub = formalList.find((t) => {
        const tk = stripFn(t.key);
        if (tk.length < 4) return false;
        if (!tk.includes(norm) && !norm.includes(tk)) return false;
        return Math.min(tk.length, norm.length) / Math.max(tk.length, norm.length) >= 0.75;
      });
      if (normSub) return normSub;
    }
  }
  return null;
}

export const QUEST_STANCE_VALUES = Object.freeze({
  AUTO: 'auto',
  ORDER: 'order',
  OPPORTUNITY: 'opportunity',
  UNDERWORLD: 'underworld',
});

/** 归一化当前存档「行动立场」（仅存当前聊天 stat_data，不跨存档继承）。 */
export function normalizeQuestStance(raw) {
  const s = safeStr(raw).trim().toLowerCase();
  if (s === 'order' || s === '常规秩序' || s === '秩序' || s === '正派') return QUEST_STANCE_VALUES.ORDER;
  if (s === 'opportunity' || s === '机遇探索' || s === '机遇任务' || s === '机遇') return QUEST_STANCE_VALUES.OPPORTUNITY;
  if (s === 'underworld' || s === '地下与反派' || s === '地下反派' || s === '反派' || s === '地下') return QUEST_STANCE_VALUES.UNDERWORLD;
  return QUEST_STANCE_VALUES.AUTO;
}

export const LIFE_TIER_QUALITY_MAP = Object.freeze({
  1: '普通',
  2: '优良',
  3: '稀有',
  4: '史诗',
  5: '传说',
  6: '神话',
  7: '神话',
});

const LIFE_TIER_CN_MAP = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7 };
const LIFE_TIER_REALM_RULES = [
  [/神祇|登神(?!长阶)|成神/, 7],
  [/神话|半神/, 6],
  [/传说/, 5],
  [/史诗/, 4],
  [/精英/, 3],
  [/中坚/, 2],
  [/普通/, 1],
];

/**
 * 解析生命层级（1~7；无效返回 0）。
 * 优先级：纯正数 → 显式「第X层/阶」→ 裸单数字 1~7 → 原版境界名 → 锚定单字一~七 → 可选 fallbackLevel（Lv.1~25 换算）。
 * 显式 [层阶] 锚点前置可避免误吃 "第五层级 (LV.19)" 中的 1；境界名排在锚定单字前可避免误吃汉字数词，且防止简写搭配默认 等级:1 跌回 1 层。
 */
export function parseLifeTier(rawTier, fallbackLevel = null) {
  if (typeof rawTier === 'number' && Number.isFinite(rawTier) && rawTier >= 1) {
    return Math.min(7, Math.floor(rawTier));
  }
  const s = safeStr(rawTier).trim();
  if (s) {
    const cnTier = s.match(/第?\s*([一二三四五六七])\s*[层阶]/);
    if (cnTier) return LIFE_TIER_CN_MAP[cnTier[1]];
    const numTier = s.match(/第?\s*([1-7])\s*[层阶]/);
    if (numTier) return Number(numTier[1]);
    if (/^[1-7]$/.test(s)) return Number(s);
    for (const [re, tier] of LIFE_TIER_REALM_RULES) {
      if (re.test(s)) return tier;
    }
    if (/^[一二三四五六七]$/.test(s)) return LIFE_TIER_CN_MAP[s];
  }
  if (fallbackLevel !== null && fallbackLevel !== undefined && fallbackLevel !== '') {
    const lvNum = typeof fallbackLevel === 'number'
      ? fallbackLevel
      : (() => {
        const m = safeStr(fallbackLevel).replace(/[,，]/g, '').match(/(-?\d+)/);
        return m ? Number(m[1]) : NaN;
      })();
    if (Number.isFinite(lvNum) && lvNum >= 1) {
      return Math.min(7, Math.floor((Math.floor(lvNum) - 1) / 4) + 1);
    }
  }
  return 0;
}
