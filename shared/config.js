// 独立任务助手核心配置数据（前后端与世界书唯一真源）。

export const DATA_VERSION = 1;
export const SCRIPT_VERSION = 'v3.16.0-dev.1';
/** 与当前脚本配套的世界书基准版本（纯前端更新时可保持不变，与既有世界书直接兼容）。 */
export const WORLDBOOK_VERSION = 'v3.16.0-dev.1';

export const DATA = {
  questBoard: {
    /** 主动请求下一回合重扫本地情报消耗的 FP。 */
    rescanFp: 100,
    /** 已接取的剧情任务搁置满该世界日数即触发一次自然推进（未接取时冻结）。 */
    storyAdvanceDays: 5,
    /** 已接取且带【多方竞速】标签的本地主线搁置满该世界日数即触发一次竞速演进（未接取时冻结）。 */
    raceAdvanceDays: 2,
    /** 已接取且带【多方竞速】标签的跨城剧情任务搁置满该世界日数即触发一次竞速演进（正常跨区赶路不直接秒扣）。 */
    storyRaceAdvanceDays: 3,
    /** 一阶段【假象余震】正常圆满结案留种后需经历的冷却计次（二段与其它剧情/主线结案各减 1）。 */
    aftershockCooldown: 4,
    /** 剧情任务结案后进入间章冷却的绝对消息跨度（约为 3 个问答回合，屏蔽外部主动投喂与引爆）。 */
    interludeMessages: 6,
    /** 明确开启角色 50 破冰/溯心线时，将间章动态延展至当前消息数加该跨度（约 4 个问答回合）。 */
    bond50InterludeExtend: 8,
    /** 角色 50 破冰/溯心线结案当轮，将剩余间章收束为该跨度（约 1 个问答回合告别余韵）。 */
    bond50InterludeWrap: 2,
    /** 新版剧情篇章（他者成长弧光 · 极简三拍）配置。 */
    storyArc: {
      maxActive: 1,
      awayAdvanceDays: 10,
      pendingExpireMessages: 6,
      encounterCooldownMessages: 20,
      maxCompleted: 36,
      maxSeasons: 3,
      newTownOmenChance: 0.35,
      reunionCooldownDays: [365, 730],
      reunionCooldownMessages: [60, 100],
      encounterWindowRounds: 6,
      encounterRates: {
        reunion: 0.35,
        townScene: 0.30,
        wildScene: 0.45,
      },
    },
    /**
     * 三大类别：建议上限、默认核心层品质偏移（原版写实默认全类别 0 偏移；丰厚越级档由世界书按需启用剧情第 1 栏 +1）、
     * 固定预期收益栏位数与跨区保留规则。
     */
    categories: {
      剧情任务: { max: 2, rewardSlots: 6, qualityShift: 0, crossRegion: true },
      本地主线: { max: 2, rewardSlots: 3, qualityShift: 0, crossRegion: false },
      支线任务: { max: 3, rewardSlots: 2, qualityShift: 0, crossRegion: false },
    },
    maxItems: 7,
    maxIgnored: 12,
    /** 每个区域及「世界」各自最多保留的持久化余波条数。 */
    maxAftermathPerScope: 3,
    /** 每个区域及「世界」各自最多额外叠加的限时词条数（不占用常驻名额）。 */
    maxTempAftermathPerScope: 2,
    /** 返回已有词条的旧区域时，离开满该世界日数才允许演进 1 条词条（有明确剧情变故时除外）。 */
    regionRevisitDays: 14,
    /** 每个区域最多保留的当代旅途见闻条数（|delta| < loreEraYears 年）。 */
    maxLorePerRegion: 4,
    /** 每个区域连同跨时代旧卷在内的旅途见闻总硬顶条数。 */
    maxLoreTotalPerRegion: 12,
    /** 判定旅途见闻跨越时代（尘封旧志 / 异时余响）的年数阈值。 */
    loreEraYears: 15,
    /** 行动笔记按任务类别的来源组数与总条数上限（由前端按固定安全顺序自动合并裁剪）。 */
    notesLimits: {
      剧情任务: { maxSources: 10, maxItems: 16 },
      本地主线: { maxSources: 8, maxItems: 10 },
    },
  },
};
