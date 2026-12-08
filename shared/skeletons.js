// 21 骨架 × 23 微词条元数据、别名与偏好常量（前后端与世界书唯一真源，不含世界书长文案）。

export const MICRO_ROLES = {
  "PERFORMANCE": "performance",
  "TACTICAL": "tactical"
};

export const MICRO_ROLE_LABELS = {
  "performance": "演出",
  "tactical": "博弈"
};

export const MIN_ENABLED_MICROS = 10;
export const MIN_ENABLED_PERFORMANCE_MICROS = 5;
export const MIN_ENABLED_TACTICAL_MICROS = 5;

export const PREF_GROUP_MODES = {
  "OFF": "off",
  "NORMAL": "normal",
  "PREFER": "prefer"
};

export const PREF_GROUPS = [
  {
    "key": "combat",
    "label": "战斗对抗",
    "shortDesc": "据点强攻、围点打援、斩首与狩猎阻击"
  },
  {
    "key": "craft",
    "label": "生产建造",
    "shortDesc": "珍稀采集、打造试制、工程、驯养与产业"
  },
  {
    "key": "explore",
    "label": "探索守防",
    "shortDesc": "灾变探索、护送突围、异常处置、竞速与守防"
  },
  {
    "key": "mystery",
    "label": "悬疑交涉",
    "shortDesc": "推理反转、反制追讨、重查旧案与势力调停"
  }
];

export const MICRO_DISPLAY_GROUPS = [
  {
    "key": "combat",
    "label": "战斗行动词条",
    "shortDesc": "独立开关，可自由混搭到战斗、探索、生产与交涉任务"
  },
  {
    "key": "craft",
    "label": "生产建造词条",
    "shortDesc": "独立开关，注重现场加工、工序守序与调试验收"
  },
  {
    "key": "common",
    "label": "通用行动条件",
    "shortDesc": "跨风格通用的护物、禁忌、控损、收尾与取舍要求"
  },
  {
    "key": "mystery",
    "label": "侦察与交涉词条",
    "shortDesc": "独立开关，仅提供潜入、审问、验真与周旋手法，不决定剧情是否走阴谋线"
  }
];

export const SKELETON_CATALOG = [
  {
    "tag": "正面强攻",
    "group": "combat",
    "scope": "both",
    "mystery": false,
    "aftershockHost": true,
    "channel": "public",
    "deadlinePolicy": "optional",
    "incompatMicros": [
      "隐秘行动"
    ],
    "summary": "锁定敌对据点或营寨，正面突破与决战解除目标"
  },
  {
    "tag": "悬赏狩猎",
    "group": "combat",
    "scope": "local",
    "mystery": false,
    "aftershockHost": true,
    "channel": "public",
    "deadlinePolicy": "optional",
    "incompatMicros": [
      "活捉审问"
    ],
    "summary": "追踪会转移或藏匿的强敌猎物，寻踪设伏猎杀"
  },
  {
    "tag": "围点打援",
    "group": "combat",
    "scope": "both",
    "mystery": false,
    "aftershockHost": true,
    "channel": "public",
    "deadlinePolicy": "optional",
    "incompatMicros": [
      "速战速决",
      "严防破损",
      "成品验收",
      "现场调试"
    ],
    "summary": "围住据点作饵，真正胜负落在野战伏击援军"
  },
  {
    "tag": "断后掩护",
    "group": "combat",
    "scope": "local",
    "mystery": false,
    "aftershockHost": false,
    "channel": "public",
    "deadlinePolicy": "required",
    "incompatMicros": [
      "速战速决",
      "严防破损",
      "成品验收",
      "现场加工",
      "现场调试",
      "隐秘行动",
      "平衡势力",
      "契约漏洞"
    ],
    "summary": "卡住要道拖住追兵，为己方撤离争取安全时限"
  },
  {
    "tag": "斩首行动",
    "group": "combat",
    "scope": "local",
    "mystery": false,
    "aftershockHost": true,
    "channel": "private",
    "deadlinePolicy": "optional",
    "incompatMicros": [
      "坚守阵地",
      "连续作战",
      "成品验收",
      "现场加工",
      "现场调试",
      "舆论掌控"
    ],
    "summary": "绕开外围大群兵力直扑指挥中枢，击垮核心瓦解敌军"
  },
  {
    "tag": "珍稀采集",
    "group": "craft",
    "scope": "local",
    "mystery": false,
    "aftershockHost": true,
    "channel": "public",
    "deadlinePolicy": "optional",
    "incompatMicros": [
      "成品验收",
      "现场调试",
      "拦截报信",
      "平衡势力",
      "契约漏洞"
    ],
    "summary": "深入险地采集罕见素材，应对守巢生物与环境条件"
  },
  {
    "tag": "打造试制",
    "group": "craft",
    "scope": "both",
    "mystery": false,
    "aftershockHost": true,
    "channel": "public",
    "deadlinePolicy": "optional",
    "incompatMicros": [
      "拦截报信",
      "活捉审问"
    ],
    "summary": "研制锻造炼金工艺，筹备原料并完成实地试测"
  },
  {
    "tag": "工程修筑",
    "group": "craft",
    "scope": "both",
    "mystery": false,
    "aftershockHost": true,
    "channel": "public",
    "deadlinePolicy": "optional",
    "incompatMicros": [
      "活捉审问",
      "击倒头目",
      "拦截报信"
    ],
    "summary": "勘测并修通水渠、矿道、法阵或码头等多节点工程"
  },
  {
    "tag": "活体驯养",
    "group": "craft",
    "scope": "local",
    "mystery": false,
    "aftershockHost": true,
    "channel": "public",
    "deadlinePolicy": "optional",
    "incompatMicros": [
      "严守工序",
      "成品验收",
      "现场调试",
      "核实真伪",
      "契约漏洞"
    ],
    "summary": "保活捕获魔兽或特殊魔法植物，治伤安抚并完成驯服交付"
  },
  {
    "tag": "重振产业",
    "group": "craft",
    "scope": "story",
    "mystery": false,
    "aftershockHost": false,
    "channel": "either",
    "deadlinePolicy": "none",
    "incompatMicros": [
      "速战速决",
      "击倒头目",
      "坚守阵地",
      "利用地形",
      "隐秘行动",
      "收尾清理"
    ],
    "summary": "接手荒废工坊、矿区或产线，招人复工重通产销"
  },
  {
    "tag": "灾变探索",
    "group": "explore",
    "scope": "both",
    "mystery": false,
    "aftershockHost": true,
    "channel": "public",
    "deadlinePolicy": "optional",
    "incompatMicros": [
      "核实真伪",
      "平衡势力",
      "活捉审问",
      "舆论掌控",
      "成品验收",
      "契约漏洞",
      "击倒头目"
    ],
    "summary": "自然异变或古迹失控，揭露规律逆转控制源头"
  },
  {
    "tag": "护送突围",
    "group": "explore",
    "scope": "both",
    "mystery": false,
    "aftershockHost": true,
    "channel": "public",
    "deadlinePolicy": "required",
    "incompatMicros": [
      "核实真伪",
      "契约漏洞",
      "严守工序",
      "现场加工",
      "成品验收",
      "现场调试"
    ],
    "summary": "线路布防与准备度考验，沿途护送突围到位"
  },
  {
    "tag": "异常处置",
    "group": "explore",
    "scope": "both",
    "mystery": false,
    "aftershockHost": true,
    "channel": "field",
    "deadlinePolicy": "optional",
    "incompatMicros": [
      "活捉审问",
      "舆论掌控",
      "契约漏洞"
    ],
    "summary": "失控造物、封印或仪式处置，控制、转移或终止"
  },
  {
    "tag": "多方竞速",
    "group": "explore",
    "scope": "local",
    "mystery": false,
    "aftershockHost": true,
    "channel": "public",
    "deadlinePolicy": "required",
    "incompatMicros": [
      "严防破损",
      "核实真伪",
      "遵守禁忌",
      "活捉审问",
      "收尾清理",
      "契约漏洞",
      "主次取舍",
      "严守工序",
      "现场加工"
    ],
    "summary": "限时争夺同一时间窗口与共享筹码"
  },
  {
    "tag": "协同守防",
    "group": "explore",
    "scope": "local",
    "mystery": false,
    "aftershockHost": true,
    "channel": "public",
    "deadlinePolicy": "required",
    "incompatMicros": [
      "核实真伪",
      "隐秘行动",
      "遵守禁忌",
      "收尾清理",
      "资源调度",
      "现场加工"
    ],
    "summary": "应对周期袭扰或围剿，协调人手物资守住防线"
  },
  {
    "tag": "悬疑反转",
    "group": "mystery",
    "scope": "both",
    "mystery": true,
    "aftershockHost": false,
    "channel": "clue",
    "deadlinePolicy": "optional",
    "incompatMicros": [
      "严防破损",
      "控制损失",
      "资源调度",
      "主次取舍",
      "成品验收",
      "现场加工",
      "严守工序",
      "现场调试",
      "坚守阵地"
    ],
    "summary": "微矛盾铺垫，调查推进触发旧线索重解"
  },
  {
    "tag": "骗局反制",
    "group": "mystery",
    "scope": "local",
    "mystery": true,
    "aftershockHost": false,
    "channel": "private",
    "deadlinePolicy": "optional",
    "incompatMicros": [
      "平衡势力",
      "遵守禁忌",
      "控制损失",
      "收尾清理",
      "资源调度",
      "坚守阵地",
      "连续作战",
      "现场加工",
      "严守工序",
      "现场调试"
    ],
    "summary": "识破委托或交易骗局，暗中留证反向反制"
  },
  {
    "tag": "违约追讨",
    "group": "mystery",
    "scope": "local",
    "mystery": false,
    "aftershockHost": false,
    "channel": "either",
    "deadlinePolicy": "optional",
    "incompatMicros": [
      "收尾清理",
      "资源调度",
      "契约漏洞",
      "主次取舍",
      "现场加工",
      "严守工序",
      "现场调试",
      "坚守阵地"
    ],
    "summary": "围绕违约条款、往来账目与抵押物追偿追讨"
  },
  {
    "tag": "拼图寻踪",
    "group": "mystery",
    "scope": "story",
    "mystery": false,
    "aftershockHost": false,
    "channel": "clue",
    "deadlinePolicy": "optional",
    "incompatMicros": [
      "收尾清理",
      "舆论掌控",
      "主次取舍",
      "坚守阵地",
      "现场加工",
      "严守工序",
      "成品验收",
      "现场调试"
    ],
    "summary": "跨地核验旧物与失踪记录，拼合完整链条"
  },
  {
    "tag": "旧案重查",
    "group": "mystery",
    "scope": "story",
    "mystery": true,
    "aftershockHost": false,
    "channel": "clue",
    "deadlinePolicy": "none",
    "incompatMicros": [
      "严防破损",
      "平衡势力",
      "控制损失",
      "收尾清理",
      "资源调度",
      "坚守阵地",
      "现场加工",
      "严守工序",
      "成品验收",
      "现场调试"
    ],
    "summary": "重查既定旧案或通缉，跨地取证推翻原有裁决"
  },
  {
    "tag": "阵营调停",
    "group": "mystery",
    "scope": "both",
    "mystery": false,
    "aftershockHost": false,
    "channel": "private",
    "deadlinePolicy": "optional",
    "incompatMicros": [
      "隐秘行动",
      "收尾清理",
      "资源调度",
      "击倒头目",
      "速战速决",
      "坚守阵地",
      "拦截报信",
      "现场加工",
      "严守工序",
      "成品验收",
      "现场调试"
    ],
    "summary": "多方势力对峙利益置换，促成可执行停火盟约"
  }
];

export const MICRO_CATALOG = [
  {
    "tag": "攻打弱点",
    "group": "combat",
    "role": "performance",
    "phase": "span",
    "publicSummary": false,
    "aftershockBanned": false,
    "summary": "敌方带硬甲、阵眼或蓄力破绽，常规强攻受阻、击破弱点有防护瓦解反馈，不限唯一打法",
    "mutex": []
  },
  {
    "tag": "连续作战",
    "group": "combat",
    "role": "performance",
    "phase": "span",
    "publicSummary": false,
    "aftershockBanned": false,
    "summary": "多波次连续交锋缺少安全休整，演出连续消耗与紧迫拉锯，撑住不溃",
    "mutex": [
      "速战速决",
      "拦截报信"
    ]
  },
  {
    "tag": "击倒头目",
    "group": "combat",
    "role": "performance",
    "phase": "early",
    "publicSummary": false,
    "aftershockBanned": true,
    "summary": "有鲜明辨识度的压阵头目坐镇指挥，正面击倒或制服引发其余敌人动摇溃散",
    "mutex": [
      "隐秘行动"
    ]
  },
  {
    "tag": "速战速决",
    "group": "combat",
    "role": "performance",
    "phase": "late",
    "publicSummary": false,
    "aftershockBanned": true,
    "summary": "敌方蓄势呼援或场地逼近临界，演出紧迫变化并抢在失控前快速突破",
    "mutex": [
      "隐秘行动",
      "连续作战",
      "资源调度",
      "坚守阵地",
      "利用地形",
      "拦截报信",
      "现场加工",
      "严守工序",
      "现场调试"
    ]
  },
  {
    "tag": "坚守阵地",
    "group": "combat",
    "role": "performance",
    "phase": "span",
    "publicSummary": true,
    "aftershockBanned": false,
    "summary": "守住划定阵位或界线不退让，退离不算圆满",
    "mutex": [
      "速战速决",
      "隐秘行动"
    ]
  },
  {
    "tag": "利用地形",
    "group": "combat",
    "role": "performance",
    "phase": "early",
    "publicSummary": false,
    "aftershockBanned": true,
    "summary": "战场存在可借势地势或环境机关，演出地形牵制与触发连锁反馈，不限唯一打法",
    "mutex": [
      "严防破损",
      "速战速决",
      "严守工序"
    ]
  },
  {
    "tag": "拦截报信",
    "group": "combat",
    "role": "tactical",
    "phase": "late",
    "publicSummary": false,
    "aftershockBanned": false,
    "summary": "盯死并拦住试图突围报信或带信逃窜的目标",
    "mutex": [
      "连续作战",
      "速战速决",
      "隐秘行动"
    ]
  },
  {
    "tag": "成品验收",
    "group": "craft",
    "role": "performance",
    "phase": "late",
    "publicSummary": true,
    "aftershockBanned": false,
    "summary": "成品或工事由委托方当场试测与查验，演出实测反馈与在场反应",
    "mutex": [
      "现场加工",
      "现场调试"
    ]
  },
  {
    "tag": "现场加工",
    "group": "craft",
    "role": "tactical",
    "phase": "early",
    "publicSummary": true,
    "aftershockBanned": true,
    "summary": "原料离开原产地后极快失活，必须在危险现场就地初步加工定型",
    "mutex": [
      "速战速决",
      "隐秘行动",
      "成品验收"
    ]
  },
  {
    "tag": "严守工序",
    "group": "craft",
    "role": "tactical",
    "phase": "span",
    "publicSummary": true,
    "aftershockBanned": false,
    "summary": "严格按步骤与冷却间隔施工制作，跳步抢工留暗伤",
    "mutex": [
      "速战速决",
      "利用地形",
      "主次取舍"
    ]
  },
  {
    "tag": "现场调试",
    "group": "craft",
    "role": "performance",
    "phase": "late",
    "publicSummary": true,
    "aftershockBanned": false,
    "summary": "成品需要装入既有旧设施或使用人身上实装磨合",
    "mutex": [
      "速战速决",
      "成品验收"
    ]
  },
  {
    "tag": "严防破损",
    "group": "common",
    "role": "performance",
    "phase": "span",
    "publicSummary": true,
    "aftershockBanned": true,
    "summary": "脆弱器物或娇贵素材防碰撞余波，损毁品相按普通完成处理",
    "mutex": [
      "控制损失",
      "隐秘行动",
      "核实真伪",
      "活捉审问",
      "利用地形"
    ]
  },
  {
    "tag": "遵守禁忌",
    "group": "common",
    "role": "performance",
    "phase": "span",
    "publicSummary": true,
    "aftershockBanned": false,
    "summary": "场所、仪式或行规含明示禁忌，触犯一次就失圆满",
    "mutex": [
      "隐秘行动",
      "活捉审问",
      "主次取舍"
    ]
  },
  {
    "tag": "控制损失",
    "group": "common",
    "role": "tactical",
    "phase": "span",
    "publicSummary": true,
    "aftershockBanned": false,
    "summary": "预设人手、人质、货物或据点损耗上限，超限失圆满",
    "mutex": [
      "严防破损",
      "核实真伪",
      "隐秘行动",
      "活捉审问",
      "主次取舍"
    ]
  },
  {
    "tag": "收尾清理",
    "group": "common",
    "role": "performance",
    "phase": "late",
    "publicSummary": true,
    "aftershockBanned": true,
    "summary": "平息主事态后留出事后收尾段落，完成救治、封锁、清迹或封口防泄密",
    "mutex": [
      "舆论掌控",
      "资源调度",
      "主次取舍"
    ]
  },
  {
    "tag": "资源调度",
    "group": "common",
    "role": "tactical",
    "phase": "early",
    "publicSummary": false,
    "aftershockBanned": false,
    "summary": "委托方有限人手载具补给多线合理分配",
    "mutex": [
      "收尾清理",
      "主次取舍",
      "速战速决"
    ]
  },
  {
    "tag": "主次取舍",
    "group": "common",
    "role": "tactical",
    "phase": "late",
    "publicSummary": false,
    "aftershockBanned": false,
    "summary": "两个互斥短时间窗冲突，保主兼顾次项",
    "mutex": [
      "控制损失",
      "遵守禁忌",
      "收尾清理",
      "资源调度",
      "契约漏洞",
      "严守工序"
    ]
  },
  {
    "tag": "核实真伪",
    "group": "mystery",
    "role": "tactical",
    "phase": "early",
    "publicSummary": false,
    "aftershockBanned": true,
    "summary": "关键物证、线索或货品印记交叉验真，防误信伪件",
    "mutex": [
      "严防破损",
      "隐秘行动",
      "平衡势力",
      "控制损失"
    ]
  },
  {
    "tag": "隐秘行动",
    "group": "mystery",
    "role": "tactical",
    "phase": "early",
    "publicSummary": false,
    "aftershockBanned": false,
    "summary": "避开警戒潜入，或封存显眼强装换用常规装具混入",
    "mutex": [
      "严防破损",
      "核实真伪",
      "平衡势力",
      "遵守禁忌",
      "活捉审问",
      "控制损失",
      "舆论掌控",
      "击倒头目",
      "速战速决",
      "坚守阵地",
      "拦截报信",
      "现场加工"
    ]
  },
  {
    "tag": "平衡势力",
    "group": "mystery",
    "role": "tactical",
    "phase": "late",
    "publicSummary": false,
    "aftershockBanned": false,
    "summary": "多方互持筹码牵制，单边消灭一方会断绝渠道",
    "mutex": [
      "隐秘行动",
      "核实真伪",
      "活捉审问",
      "契约漏洞"
    ]
  },
  {
    "tag": "活捉审问",
    "group": "mystery",
    "role": "tactical",
    "phase": "early",
    "publicSummary": true,
    "aftershockBanned": false,
    "summary": "留住关键目标性命与神智并问出可核验情报",
    "mutex": [
      "隐秘行动",
      "平衡势力",
      "遵守禁忌",
      "控制损失",
      "严防破损"
    ]
  },
  {
    "tag": "舆论掌控",
    "group": "mystery",
    "role": "tactical",
    "phase": "late",
    "publicSummary": false,
    "aftershockBanned": false,
    "summary": "控制目击者口径与外界风声，防恶名失控或败露行迹",
    "mutex": [
      "隐秘行动",
      "收尾清理",
      "契约漏洞"
    ]
  },
  {
    "tag": "契约漏洞",
    "group": "mystery",
    "role": "tactical",
    "phase": "early",
    "publicSummary": false,
    "aftershockBanned": false,
    "summary": "文书含模糊附加条件与违约罚则，核对规避",
    "mutex": [
      "平衡势力",
      "舆论掌控",
      "主次取舍"
    ]
  }
];

export const OLD_SKELETON_ALIASES = {
  "正面讨伐": "正面强攻",
  "稀材采猎": "珍稀采集",
  "匠造试制": "打造试制",
  "护送破局": "护送突围",
  "收容干预": "异常处置",
  "防线共建": "协同守防",
  "契约追索": "违约追讨",
  "错案翻查": "旧案重查"
};

export const OLD_MICRO_ALIASES = {
  "弱点破袭": "攻打弱点",
  "连战续航": "连续作战",
  "强敌截击": "击倒头目",
  "速战止损": "速战速决",
  "原料保真": "严防破损",
  "原料完好": "严防破损",
  "试制验收": "成品验收",
  "精密保护": "严防破损",
  "规则禁忌": "遵守禁忌",
  "限损代价": "控制损失",
  "善后稳控": "收尾清理",
  "择时取舍": "主次取舍",
  "真伪查证": "核实真伪",
  "派系制衡": "平衡势力",
  "活捉问讯": "活捉审问",
  "舆论声誉": "舆论掌控",
  "隐蔽潜入": "隐秘行动"
};

export const PREF_PRESETS = [
  {
    "key": "default",
    "label": "全部均衡",
    "desc": "恢复全部风格常规轮换，不禁用任何词条",
    "prefs": {
      "groups": {
        "combat": "normal",
        "craft": "normal",
        "explore": "normal",
        "mystery": "normal"
      },
      "disabledSkeletons": [],
      "disabledMicros": []
    }
  },
  {
    "key": "action_craft",
    "label": "战斗 + 生产爽刷",
    "desc": "强攻狩猎与采集打造优先，停用探索与悬疑主轴及慢节奏权谋词条（可按需单独启用）",
    "prefs": {
      "groups": {
        "combat": "prefer",
        "craft": "prefer",
        "explore": "off",
        "mystery": "off"
      },
      "disabledSkeletons": [
        "断后掩护",
        "重振产业"
      ],
      "disabledMicros": [
        "严守工序",
        "资源调度",
        "主次取舍",
        "核实真伪",
        "平衡势力",
        "舆论掌控",
        "契约漏洞"
      ]
    }
  },
  {
    "key": "pure_adventure",
    "label": "纯正冒险（关阴谋）",
    "desc": "关闭悬疑交涉主轴与文书权谋词条，保留潜入、审问等冒险动作手法",
    "prefs": {
      "groups": {
        "combat": "normal",
        "craft": "normal",
        "explore": "normal",
        "mystery": "off"
      },
      "disabledSkeletons": [
        "重振产业"
      ],
      "disabledMicros": [
        "核实真伪",
        "平衡势力",
        "舆论掌控",
        "契约漏洞"
      ]
    }
  },
  {
    "key": "hardcore_mystery",
    "label": "硬核推理交涉",
    "desc": "偏重推理反转、重查与势力周旋，收起纯强攻、守点与生产工序词条（保留探索与追捕调剂）",
    "prefs": {
      "groups": {
        "combat": "normal",
        "craft": "off",
        "explore": "normal",
        "mystery": "prefer"
      },
      "disabledSkeletons": [
        "正面强攻",
        "断后掩护",
        "多方竞速",
        "协同守防"
      ],
      "disabledMicros": [
        "连续作战",
        "坚守阵地",
        "速战速决",
        "现场加工",
        "严守工序",
        "成品验收",
        "现场调试"
      ]
    }
  }
];

export function resolveSkeletonTag(raw) {
  const s = String(raw ?? '').trim().replace(/^[【\[]\s*|\s*[】\]]$/g, '').trim();
  return OLD_SKELETON_ALIASES[s] || s;
}

export function resolveMicroTag(raw) {
  const s = String(raw ?? '').trim().replace(/^[【\[]\s*|\s*[】\]]$/g, '').trim();
  return OLD_MICRO_ALIASES[s] || s;
}
