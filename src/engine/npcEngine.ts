import type { GameConfigBundle, GameState, NpcDef } from '../types/game';
import { clamp, formatMoney, getAgeAndQuarter, getHeatTier, getReputationTier } from './formatters';
import { getCareerState, unlockCareer } from './careerEngine';
import { hasInventoryItem, removeItemFromInventory } from './inventoryEngine';
import { applyStressDelta } from './stressEngine';
import type { Rng } from './rng';

export interface NpcInteractionOption {
  id: string;
  label: string;
  hint: string;
  costCash?: number;
  costEnergy?: number;
  disabledReason?: string;
}

export interface NpcDialogueState {
  npc: NpcDef;
  favorability: number;
  favorLabel: string;
  greeting: string;
  options: NpcInteractionOption[];
}

export function getNpcFavorability(state: GameState, npcId: string): number {
  return clamp(state.npcFavorability?.[npcId] ?? 20, 0, 100);
}

export function getNpcFavorabilityTier(fav: number): { label: string; color: string } {
  if (fav >= 75) return { label: '生死莫逆', color: '#fbbf24' };
  if (fav >= 50) return { label: '老铁熟人', color: '#4ade80' };
  if (fav >= 25) return { label: '点头之交', color: '#2ae8dc' };
  return { label: '初来乍到', color: '#94a3b8' };
}

function appendLog(
  state: GameState,
  kind: 'info' | 'income' | 'risk' | 'event' | 'ending',
  text: string,
): GameState {
  const { label } = getAgeAndQuarter(state.turn, state.maxTurns);
  return {
    ...state,
    logs: [
      {
        id: `log_${state.turn}_${state.logs.length}_${Math.random().toString(36).slice(2, 6)}`,
        turn: state.turn,
        ageLabel: label,
        phase: state.phase,
        kind,
        text,
      },
      ...state.logs,
    ].slice(0, 120),
  };
}

export function getNpcDialogueState(
  state: GameState,
  config: GameConfigBundle,
  npcId: string,
): NpcDialogueState | null {
  const npc = config.npcs.find((n) => n.id === npcId);
  if (!npc) return null;

  const heatTier = getHeatTier(state.stats.heat);
  const repTier = getReputationTier(state.stats.reputation);
  const visitedThisTurn = (state.npcVisitedTurns?.[npcId] ?? -1) === state.turn;
  const favorability = getNpcFavorability(state, npcId);
  const favorLabel = getNpcFavorabilityTier(favorability).label;
  const friendlyDiscount = favorability >= 60 ? 0.85 : 1;
  const activeTrend = state.activeTrends[0]
    ? config.trends.find((t) => t.id === state.activeTrends[0].trendId)
    : undefined;

  let greeting = npc.description;
  const options: NpcInteractionOption[] = [];

  switch (npcId) {
    case 'landlord': {
      greeting =
        favorability >= 60
          ? `陈姐熟稔地拍拍你肩膀：“自家孩子客气啥！锅里炖着排骨汤呢，累了尽管来歇脚。”`
          : state.cash < 5000
            ? `“手头又紧了？行了，先来陈姐屋里喝碗汤歇歇脚，别把身子熬垮了。”`
            : `“听说城里最近正刮【${activeTrend?.name ?? '新行情'}】，你小子脑子活，抓紧踩风口！”`;
      options.push({
        id: 'landlord_soup',
        label: `蹭碗热汤歇脚（免费回体力 +${favorability >= 60 ? 16 : 12}，每季限 1 次）`,
        hint: '城中村邻里照应',
        disabledReason: visitedThisTurn ? '本季已探望过陈姐' : undefined,
      });
      break;
    }

    case 'district_cop': {
      const rectifyFee = Math.round(12000 * friendlyDiscount);
      greeting =
        state.stats.heat >= 60
          ? `老周压低声音敲了敲桌面：“${heatTier.label}了啊！我劝你赶紧把账梳理干净，主动整改还能少受点罪。”`
          : `老周端着茶缸：“目前街面还算${heatTier.label}，安分守己做生意，别走歪门邪道。”`;
      options.push({
        id: 'cop_rectify',
        label: `主动配合自查整改（-${formatMoney(rectifyFee)}，大幅降热度，需 1 AP）`,
        hint: '合规止损',
        costCash: rectifyFee,
        costEnergy: 1,
        disabledReason:
          state.stats.energy < 1
            ? '精力不足'
            : state.cash < rectifyFee
              ? `需 ${formatMoney(rectifyFee)}`
              : undefined,
      });
      break;
    }

    case 'underground_boss': {
      const payout = favorability >= 60 ? 22000 : 18000;
      greeting =
        state.businesses.some((b) => b.category === 'illegal' || b.category === 'gray')
          ? `刀疤强弹了弹烟灰：“路子野才来钱快。缺顶罪的马仔，还是缺一笔急用黑金？”`
          : `刀疤强眯眼打量你：“现在看着挺老实嘛。哪天嫌正经生意太慢，巷口找我。”`;
      options.push({
        id: 'boss_quick_job',
        label: `接一单地下过桥急活（赚 ${formatMoney(payout)}，大幅涨热度，需 1 AP）`,
        hint: '高收益高风险',
        costEnergy: 1,
        disabledReason:
          visitedThisTurn
            ? '本季已接过暗活'
            : state.stats.energy < 1
              ? '精力不足'
              : undefined,
      });
      break;
    }

    case 'angel_investor': {
      const pitchAmt = favorability >= 60 ? 42000 : 35000;
      greeting =
        state.stats.reputation >= 20
          ? `林总合上笔记本：“你现在已是${repTier.label}，只要合法现金流扎实，路演拉赞我随时给你站台。”`
          : `林总扶了扶眼镜：“先把社会声望做起来再谈投资吧，我只投体面且能放大的生意。”`;
      options.push({
        id: 'investor_pitch',
        label: `递交商业计划书路演（需声望达小有名气，拉赞 +${formatMoney(pitchAmt)}，每季 1 次）`,
        hint: '正统资本路线',
        costEnergy: 1,
        disabledReason:
          visitedThisTurn
            ? '本季已路演'
            : state.stats.reputation < 20
              ? '声望需达「小有名气」'
              : state.stats.energy < 1
                ? '精力不足'
                : undefined,
      });
      break;
    }

    case 'mystery_patron': {
      const fee = Math.round(6000 * friendlyDiscount);
      greeting = `陆先生轻轻拨开茶沫：“这城市水深得很。记住，声望和伞，总要提前备好其中一把。”`;
      options.push({
        id: 'patron_insight',
        label: `请教行业风口与商道（智力 +2，财务/管理随机 +1，-${formatMoney(fee)}，需 1 AP）`,
        hint: '贵人指点',
        costCash: fee,
        costEnergy: 1,
        disabledReason:
          visitedThisTurn
            ? '本季已请教'
            : state.cash < fee
              ? `需 ${formatMoney(fee)} 茶礼`
              : state.stats.energy < 1
                ? '精力不足'
                : undefined,
      });
      break;
    }

    case 'partner': {
      const fee = Math.round(3000 * friendlyDiscount);
      greeting = `阿凯拿着算盘核对报表：“只要利润透明，我随时帮你把各店老员工凝聚力拉满！”`;
      options.push({
        id: 'partner_rally',
        label: `请团队聚餐稳军心（-${formatMoney(fee)}，全部产业忠诚度 +10，需 1 AP）`,
        hint: '防内鬼稳团队',
        costCash: fee,
        costEnergy: 1,
        disabledReason:
          state.businesses.length === 0
            ? '尚无名下产业'
            : state.cash < fee
              ? `需 ${formatMoney(fee)}`
              : state.stats.energy < 1
                ? '精力不足'
                : undefined,
      });
      break;
    }

    case 'tabloid_reporter': {
      const fee = Math.round(5000 * friendlyDiscount);
      greeting = `小敏举着微单笑道：“老板，最近城市广场流量大，要不要买篇深度创业专访刷刷口碑？”`;
      options.push({
        id: 'reporter_pr',
        label: `投放正面专访软文（-${formatMoney(fee)}，声望显着上涨，需 1 AP）`,
        hint: '公关造势',
        costCash: fee,
        costEnergy: 1,
        disabledReason:
          visitedThisTurn
            ? '本季已发过通稿'
            : state.cash < fee
              ? `需 ${formatMoney(fee)}`
              : state.stats.energy < 1
                ? '精力不足'
                : undefined,
      });
      break;
    }

    case 'old_classmate': {
      greeting = `大宇晃着车钥匙：“最近圈子里消息满天飞，要不要一起打听打听${activeTrend?.name ?? '新风口'}的门道？”`;
      options.push({
        id: 'classmate_gossip',
        label: '喝茶交换消息（-¥500，魅力 +1，声望微涨，每季 1 次）',
        hint: '低成本攒局',
        costCash: 500,
        disabledReason: visitedThisTurn
          ? '本季已叙过旧'
          : state.cash < 500
            ? '需 ¥500'
            : undefined,
      });
      break;
    }

    case 'rival': {
      const fee = Math.round(2000 * friendlyDiscount);
      greeting = `赵公子冷笑一声：“别以为多开了两家店就稳了，这片市场谁笑到最后还不一定呢。”`;
      options.push({
        id: 'rival_probe',
        label: `带礼试探虚实（-${formatMoney(fee)}，谈判 +1，需 1 AP）`,
        hint: '以战养谈',
        costCash: fee,
        costEnergy: 1,
        disabledReason:
          visitedThisTurn
            ? '本季已交锋'
            : state.cash < fee
              ? `需 ${formatMoney(fee)}`
              : state.stats.energy < 1
                ? '精力不足'
                : undefined,
      });
      break;
    }

    case 'old_thief': {
      const unlocked = getCareerState(state).careers.thief.unlocked;
      greeting = unlocked
        ? `老贼头眯眼笑道：“小徒弟手脚越发麻利了，记住莫贪心，顺来的东西去黑市或老城区当铺脱手。”`
        : `老贼头手里转着两枚核桃：“想学门偏门手艺？先交 ¥1,500 拜师茶钱，我教你这套‘潜行摸金’绝活。”`;
      if (!unlocked) {
        options.push({
          id: 'apprentice_thief',
          label: '向老贼头拜师习得隐藏职业「神偷门徒」（-¥1,500）',
          hint: '解锁隐藏职业（纯抽象数值潜行玩法）',
          costCash: 1500,
          disabledReason: state.cash < 1500 ? '拜师费需 ¥1,500' : undefined,
        });
      }
      break;
    }

    case 'street_customer': {
      greeting = `常客拎着夜宵盒饭冲你乐：“这片儿哪家实惠、哪条街最近人流旺，我门儿清！”`;
      break;
    }

    case 'auntie_wang': {
      greeting = `王婶利索地颠着大勺：“小年轻别总啃干面包，夜市出摊讲究烟火气，先把胃垫稳了再拼！”`;
      options.push({
        id: 'wang_supper',
        label: '来碗王婶招牌热汤面（-¥300，体力 +16，压力 -5，每季 1 次）',
        hint: '烟火暖胃',
        costCash: 300,
        disabledReason: visitedThisTurn ? '本季已吃过夜宵' : state.cash < 300 ? '需 ¥300' : undefined,
      });
      break;
    }

    case 'dr_li': {
      greeting = `李医生把病历本合上，推来一杯温水：“钱可以慢慢赚，长期紧绷会把人拖垮的，跟我聊聊近况吧。”`;
      options.push({
        id: 'li_counseling',
        label: '心理科深度情绪疏导（-¥1,500，压力 -18，每季 1 次）',
        hint: '专业降压',
        costCash: 1500,
        disabledReason: visitedThisTurn ? '本季已疏导过' : state.cash < 1500 ? '需 ¥1,500' : undefined,
      });
      break;
    }

    case 'brother_biao': {
      greeting = `彪哥靠在红绒沙发上甩了甩打火机：“会所里端茶倒水的人不算数，坐进包厢里敬一杯，才算摸着圈子边。”`;
      options.push({
        id: 'biao_networking',
        label: '包厢买单局攒高端人脉（-¥2,500，魅力 +2、管理 +1、压力 -8，需 1 AP）',
        hint: '夜场公关',
        costCash: 2500,
        costEnergy: 1,
        disabledReason: visitedThisTurn
          ? '本季已组局'
          : state.cash < 2500
            ? '需 ¥2,500'
            : state.stats.energy < 1
              ? '精力不足'
              : undefined,
      });
      break;
    }

    case 'sister_hong': {
      greeting = `红姐指尖转着调酒杯笑得从容：“来酒吧的人一半图酒、一半图耳报神。坐吧台，今天想听哪条街的消息？”`;
      options.push({
        id: 'hong_nightcap',
        label: '吧台特调微醺解乏（-¥600，压力 -14，体力 +6，每季 1 次）',
        hint: '夜场喘息',
        costCash: 600,
        disabledReason: visitedThisTurn ? '本季已小酌' : state.cash < 600 ? '需 ¥600' : undefined,
      });
      break;
    }

    case 'station_master_liu': {
      greeting = `刘站长盯着配单大屏喊了一嗓子：“小区绕路一分钟，一单少挣三块钱！想多跑单就得背熟近道！”`;
      options.push({
        id: 'liu_dispatch',
        label: '请教全城抄近道与避差评门道（-¥600，驾驶 +1，体力 +8，每季 1 次）',
        hint: '骑手秘籍',
        costCash: 600,
        disabledReason: visitedThisTurn ? '本季已讨教' : state.cash < 600 ? '需 ¥600' : undefined,
      });
      break;
    }

    case 'master_sun': {
      greeting = `孙师傅拿铁钩翻着废旧机箱：“外行看垃圾堆脏，内行一眼能挑出铜线和老芯片——眼力就是现金。”`;
      options.push({
        id: 'sun_scavenge_tip',
        label: '跟着学老货分拣与估价（-¥400，手艺 +1，体力 +8，每季 1 次）',
        hint: '变废为宝',
        costCash: 400,
        disabledReason: visitedThisTurn ? '本季已学艺' : state.cash < 400 ? '需 ¥400' : undefined,
      });
      break;
    }

    case 'manager_zhou': {
      greeting = `周经理扶了扶胸牌审视门禁：“我们高档社区最重规矩和体面，没混个脸熟，送件上门都得登记三道。”`;
      options.push({
        id: 'zhou_pass',
        label: '置办体面伴手礼混熟门禁（-¥1,200，声望 +4、好感额外 +4，每季 1 次）',
        hint: '物业通行',
        costCash: 1200,
        disabledReason: visitedThisTurn ? '本季已打点' : state.cash < 1200 ? '需 ¥1,200' : undefined,
      });
      break;
    }

    case 'captain_ma': {
      greeting = `马队长在门岗石墩边压着腿：“干安保不是当木头桩子，腰板硬、反应快，闹事的自己就掂量着走。”`;
      options.push({
        id: 'ma_patrol_drill',
        label: '跟练两手防身格斗与巡逻站姿（-¥500，格斗 +1、体魄 +1，需 1 AP）',
        hint: '实战体能',
        costCash: 500,
        costEnergy: 1,
        disabledReason: visitedThisTurn
          ? '本季已加练'
          : state.cash < 500
            ? '需 ¥500'
            : state.stats.energy < 1
              ? '精力不足'
              : undefined,
      });
      break;
    }

    case 'teacher_he': {
      greeting = `何老师挟着教案穿过教学楼：“社会是所更大的学校，但懂一点正经合同法与经济学，少踩十个坑。”`;
      options.push({
        id: 'he_audit_class',
        label: '旁听经管合规公开课（-¥800，智力 +2，每季 1 次）',
        hint: '校园充电',
        costCash: 800,
        disabledReason: visitedThisTurn ? '本季已旁听' : state.cash < 800 ? '需 ¥800' : undefined,
      });
      break;
    }

    case 'old_hai': {
      greeting = `老海靠在潮湿集装箱边吐出一口烟：“海上风浪大，码头的船什么时候靠、什么时候查舱，提前半天知道就能保命。”`;
      options.push({
        id: 'hai_shipping_route',
        label: '打听港口航运与查缉风声（-¥2,000，热度 -6、智力 +1，需 1 AP）',
        hint: '航运暗线',
        costCash: 2000,
        costEnergy: 1,
        disabledReason: visitedThisTurn
          ? '本季已打听'
          : state.cash < 2000
            ? '需 ¥2,000'
            : state.stats.energy < 1
              ? '精力不足'
              : undefined,
      });
      break;
    }

    case 'director_zheng': {
      greeting = `郑厂长手里拿张散件报价单：“大厂吃肉我们喝汤，只要流水线良率稳住，小厂一样把单子交漂亮。”`;
      options.push({
        id: 'zheng_supply_chain',
        label: '同厂长盘点散件成本与产能（-¥1,500，管理 +1，全产业忠诚 +4，需 1 AP）',
        hint: '产线增效',
        costCash: 1500,
        costEnergy: 1,
        disabledReason: visitedThisTurn
          ? '本季已对账'
          : state.cash < 1500
            ? '需 ¥1,500'
            : state.stats.energy < 1
              ? '精力不足'
              : undefined,
      });
      break;
    }

    case 'manager_fang': {
      greeting = `方经理转动着钢笔翻看流水表：“银行只做锦上添花的事。先把你这季流水和纳税做干净，额度才有得谈。”`;
      options.push({
        id: 'fang_credit_line',
        label: '咨询征信优化与银行授信方案（-¥1,800，财务 +1、声望 +3，需 1 AP）',
        hint: '融资门槛',
        costCash: 1800,
        costEnergy: 1,
        disabledReason: visitedThisTurn
          ? '本季已咨询'
          : state.cash < 1800
            ? '需 ¥1,800'
            : state.stats.energy < 1
              ? '精力不足'
              : undefined,
      });
      break;
    }

    case 'heipi': {
      greeting = `黑皮拧着脖子冷笑：“老城区谁欠账不认账，我有一百种合法合规外加不怎么温柔的提醒办法。”`;
      options.push({
        id: 'heipi_debt_intel',
        label: '递烟套话学两手催收压迫谈法（-¥1,500，谈判 +1、魅力 +1，热度 +2）',
        hint: '灰色谈判术',
        costCash: 1500,
        disabledReason: visitedThisTurn ? '本季已切磋' : state.cash < 1500 ? '需 ¥1,500' : undefined,
      });
      break;
    }

    case 'earring_bro': {
      greeting = `耳钉哥滑着手机屏幕神秘一笑：“${activeTrend?.name ?? '下一波行情'}风声已经起苗头了，商业街哪家铺面要盘出去，我都比中介早一天知道。”`;
      options.push({
        id: 'earring_street_intel',
        label: '花钱买街面一手风口与店铺内幕（-¥700，营销 +1、智力 +1，每季 1 次）',
        hint: '灵通线报',
        costCash: 700,
        disabledReason: visitedThisTurn ? '本季已购线报' : state.cash < 700 ? '需 ¥700' : undefined,
      });
      break;
    }

    case 'fortune_chen': {
      greeting = `陈半仙轻抚长须眯眼：“印堂透青，近日走偏财还是走正途，求一签心理有底，总强过瞎撞南墙。”`;
      options.push({
        id: 'chen_divination',
        label: '求一卦转运兼听玄学避坑忠告（-¥300，运气 +1、压力 -6，每季 1 次）',
        hint: '讨个吉利',
        costCash: 300,
        disabledReason: visitedThisTurn ? '本季已求签' : state.cash < 300 ? '需 ¥300' : undefined,
      });
      break;
    }

    case 'coach_zhuang': {
      greeting = `阿壮举着哑铃喊得底气十足：“身体才是搞钱的本钱！练出一身腱子肉，走夜路都不怕被人捏软柿子！”`;
      options.push({
        id: 'zhuang_pt_session',
        label: '报一节高强度私教硬核训练（-¥800，体魄 +2、体力上限 +4，需 1 AP）',
        hint: '强身塑形',
        costCash: 800,
        costEnergy: 1,
        disabledReason: visitedThisTurn
          ? '本季已练过'
          : state.cash < 800
            ? '需 ¥800'
            : state.stats.energy < 1
              ? '精力不足'
              : undefined,
      });
      break;
    }

    default:
      break;
  }

  if (hasInventoryItem(state, 'maotai')) {
    options.push({
      id: 'npc_gift_maotai',
      label: '🍶 送一瓶「飞天茅台」走关系（消耗 1 瓶，好感 +18、声望 +4）',
      hint: '高端送礼拉近关系，对官方/关键人物额外稳妥',
    });
  }
  if (hasInventoryItem(state, 'tea_gift_box')) {
    options.push({
      id: 'npc_gift_tea',
      label: '🍵 递一盒「茶叶礼盒」叙旧（消耗 1 盒，好感 +8、声望 +2）',
      hint: '体面伴手礼',
    });
  }
  options.push({
    id: 'npc_casual_chat',
    label: '💬 闲聊打探近况（免费 · 不耗 AP · 好感 +5）',
    hint: '积累人情好感度，好感 ≥ 60 解锁熟人折扣与加码',
    disabledReason: visitedThisTurn ? '本季已寒暄过' : undefined,
  });

  return { npc, favorability, favorLabel, greeting, options };
}

export function executeNpcInteraction(
  state: GameState,
  config: GameConfigBundle,
  npcId: string,
  optionId: string,
  rng: Rng,
): { ok: boolean; message: string; state: GameState } {
  if (state.phase !== 'business' && state.phase !== 'action') {
    return { ok: false, message: '仅可在经营或行动阶段拜访 NPC', state };
  }
  const dlg = getNpcDialogueState(state, config, npcId);
  const opt = dlg?.options.find((o) => o.id === optionId);
  if (!dlg || !opt) return { ok: false, message: '无效交互选项', state };
  if (opt.disabledReason) return { ok: false, message: opt.disabledReason, state };

  const curFav = getNpcFavorability(state, npcId);
  const bumpFav = (s: GameState, delta: number): GameState => ({
    ...s,
    npcFavorability: {
      ...(s.npcFavorability ?? {}),
      [npcId]: clamp(curFav + delta, 0, 100),
    },
  });

  let next: GameState = bumpFav(
    {
      ...state,
      phase: opt.costEnergy ? 'action' : state.phase,
      npcVisitedTurns: { ...(state.npcVisitedTurns ?? {}), [npcId]: state.turn },
      stats: {
        ...state.stats,
        energy: opt.costEnergy ? state.stats.energy - opt.costEnergy : state.stats.energy,
      },
    },
    4,
  );

  const fee = opt.costCash ?? 0;

  switch (optionId) {
    case 'landlord_soup': {
      const stamGain = curFav >= 60 ? 16 : 12;
      next = {
        ...next,
        stats: {
          ...next.stats,
          stamina: clamp(next.stats.stamina + stamGain, 0, next.stats.staminaMax),
        },
      };
      next = appendLog(next, 'info', `在城中村陈姐屋里喝了热汤聊了街面行情，体力 +${stamGain}。`);
      return { ok: true, message: `体力恢复 +${stamGain}`, state: next };
    }
    case 'cop_rectify': {
      next = {
        ...next,
        cash: next.cash - fee,
        stats: {
          ...next.stats,
          heat: clamp(next.stats.heat - 25, 0, 100),
          reputation: clamp(next.stats.reputation + 2, -100, 100),
        },
      };
      next = appendLog(next, 'info', `找片警老周主动合规自查并缴清整改费用（-${formatMoney(fee)}），热度显着回落。`);
      return { ok: true, message: '主动整改完成，热度大幅下降', state: next };
    }
    case 'boss_quick_job': {
      const payout = curFav >= 60 ? 22000 : 18000;
      next = {
        ...next,
        cash: next.cash + payout,
        stats: {
          ...next.stats,
          heat: clamp(next.stats.heat + 14, 0, 100),
          reputation: clamp(next.stats.reputation - 5, -100, 100),
        },
      };
      next = appendLog(next, 'risk', `替刀疤强跑了一趟地下过桥急活，进账 ${formatMoney(payout)}，风声陡然紧了些。`);
      return { ok: true, message: `暗活进账 ${formatMoney(payout)}（热度上升）`, state: next };
    }
    case 'investor_pitch': {
      const pitchAmt = curFav >= 60 ? 42000 : 35000;
      next = {
        ...next,
        cash: next.cash + pitchAmt,
        stats: {
          ...next.stats,
          reputation: clamp(next.stats.reputation + 6, -100, 100),
        },
      };
      next = appendLog(next, 'income', `向天使投资人林总路演拿下一笔业务激励拨款 ${formatMoney(pitchAmt)}！`);
      return { ok: true, message: `路演获批 ${formatMoney(pitchAmt)}！`, state: next };
    }
    case 'patron_insight': {
      const bonusSkill = rng.next() < 0.5 ? 'finance' : 'management';
      next = {
        ...next,
        cash: next.cash - fee,
        stats: {
          ...next.stats,
          intelligence: clamp(next.stats.intelligence + 2, 0, 100),
        },
        skills: {
          ...next.skills,
          [bonusSkill]: clamp((next.skills[bonusSkill] ?? 0) + 1, 0, 10),
        },
      };
      next = appendLog(next, 'info', `在茶室听陆先生点拨商道（-${formatMoney(fee)}），智力与核心经营技能上涨。`);
      return { ok: true, message: '获贵人指点，智力 +2 且技能提升', state: next };
    }
    case 'partner_rally': {
      next = {
        ...next,
        cash: next.cash - fee,
        businesses: next.businesses.map((b) => ({
          ...b,
          loyalty: clamp(b.loyalty + 10, 0, 100),
          moleRisk: clamp(b.moleRisk - 5, 0, 100),
        })),
      };
      next = appendLog(next, 'info', `和阿凯带全部核心团队吃顿大餐（-${formatMoney(fee)}），全产业忠诚度 +10。`);
      return { ok: true, message: '团队忠诚度 +10', state: next };
    }
    case 'reporter_pr': {
      next = {
        ...next,
        cash: next.cash - fee,
        stats: {
          ...next.stats,
          reputation: clamp(next.stats.reputation + 10, -100, 100),
          heat: clamp(next.stats.heat - 3, 0, 100),
        },
      };
      next = appendLog(next, 'info', `请小敏在城市广场策划了一篇草根励志专访（-${formatMoney(fee)}），声望大幅提升。`);
      return { ok: true, message: '媒体专访上线，声望明显上涨', state: next };
    }
    case 'classmate_gossip': {
      next = {
        ...next,
        cash: next.cash - 500,
        stats: {
          ...next.stats,
          charm: clamp(next.stats.charm + 1, 0, 100),
          reputation: clamp(next.stats.reputation + 2, -100, 100),
        },
      };
      next = appendLog(next, 'info', '请老同学大宇喝茶换取业界情报（-¥500），魅力与声望微涨。');
      return { ok: true, message: '情报交流完成', state: next };
    }
    case 'rival_probe': {
      next = {
        ...next,
        cash: next.cash - fee,
        skills: {
          ...next.skills,
          negotiation: clamp((next.skills.negotiation ?? 0) + 1, 0, 10),
        },
      };
      next = appendLog(next, 'info', `和死对头赵公子同桌博弈一轮（-${formatMoney(fee)}），谈判能力提升 +1。`);
      return { ok: true, message: '谈判技能 +1', state: next };
    }
    case 'apprentice_thief': {
      return unlockCareer(bumpFav(state, 10), config, 'thief', 'urban_village');
    }
    case 'wang_supper': {
      next = {
        ...next,
        cash: next.cash - fee,
        stats: {
          ...next.stats,
          stamina: clamp(next.stats.stamina + 16, 0, next.stats.staminaMax),
        },
      };
      next = applyStressDelta(next, config, -5);
      next = appendLog(next, 'info', '在夜市王婶摊前吃了碗热汤面（-¥300），体力 +16、压力 -5。');
      return { ok: true, message: '热面暖胃，体力 +16、压力 -5', state: next };
    }
    case 'li_counseling': {
      next = { ...next, cash: next.cash - fee };
      next = applyStressDelta(next, config, -18);
      next = appendLog(next, 'info', '在中心医院找李医生做了心理疏导（-¥1,500），压力大幅下降 -18。');
      return { ok: true, message: '心理疏导完成，压力 -18', state: next };
    }
    case 'biao_networking': {
      next = {
        ...next,
        cash: next.cash - fee,
        stats: { ...next.stats, charm: clamp(next.stats.charm + 2, 0, 100) },
        skills: { ...next.skills, management: clamp((next.skills.management ?? 0) + 1, 0, 10) },
      };
      next = applyStressDelta(next, config, -8);
      next = appendLog(next, 'info', '在霓虹会所跟彪哥组包厢局（-¥2,500），魅力 +2、管理 +1、压力 -8。');
      return { ok: true, message: '夜场人脉拓展成功', state: next };
    }
    case 'hong_nightcap': {
      next = {
        ...next,
        cash: next.cash - fee,
        stats: { ...next.stats, stamina: clamp(next.stats.stamina + 6, 0, next.stats.staminaMax) },
      };
      next = applyStressDelta(next, config, -14);
      next = appendLog(next, 'info', '在酒吧找红姐调了一杯微醺特调（-¥600），压力 -14、体力 +6。');
      return { ok: true, message: '小酌减压完成，压力 -14', state: next };
    }
    case 'liu_dispatch': {
      next = {
        ...next,
        cash: next.cash - fee,
        stats: { ...next.stats, stamina: clamp(next.stats.stamina + 8, 0, next.stats.staminaMax) },
        skills: { ...next.skills, driving: clamp((next.skills.driving ?? 0) + 1, 0, 10) },
      };
      next = appendLog(next, 'info', '跟外卖站长刘哥学会抄近道门道（-¥600），驾驶 +1、体力 +8。');
      return { ok: true, message: '驾驶 +1，体力 +8', state: next };
    }
    case 'sun_scavenge_tip': {
      next = {
        ...next,
        cash: next.cash - fee,
        stats: { ...next.stats, stamina: clamp(next.stats.stamina + 8, 0, next.stats.staminaMax) },
        skills: { ...next.skills, craft: clamp((next.skills.craft ?? 0) + 1, 0, 10) },
      };
      next = appendLog(next, 'info', '跟垃圾场孙师傅讨教分拣估值手艺（-¥400），手艺 +1、体力 +8。');
      return { ok: true, message: '手艺 +1，体力 +8', state: next };
    }
    case 'zhou_pass': {
      next = bumpFav(
        {
          ...next,
          cash: next.cash - fee,
          stats: { ...next.stats, reputation: clamp(next.stats.reputation + 4, -100, 100) },
        },
        8,
      );
      next = appendLog(next, 'info', '跟高档小区周经理递烟送礼混熟门禁（-¥1,200），声望 +4、好感额外上涨。');
      return { ok: true, message: '物业门禁已混熟，声望 +4', state: next };
    }
    case 'ma_patrol_drill': {
      next = {
        ...next,
        cash: next.cash - fee,
        stats: { ...next.stats, physique: clamp(next.stats.physique + 1, 0, 100) },
        skills: { ...next.skills, combat: clamp((next.skills.combat ?? 0) + 1, 0, 10) },
      };
      next = appendLog(next, 'info', '跟马队长在岗亭旁加练防身术（-¥500），格斗 +1、体魄 +1。');
      return { ok: true, message: '格斗 +1、体魄 +1', state: next };
    }
    case 'he_audit_class': {
      next = {
        ...next,
        cash: next.cash - fee,
        stats: { ...next.stats, intelligence: clamp(next.stats.intelligence + 2, 0, 100) },
      };
      next = appendLog(next, 'info', '在大学城旁听何老师经管公开课（-¥800），智力 +2。');
      return { ok: true, message: '学有所获，智力 +2', state: next };
    }
    case 'hai_shipping_route': {
      next = {
        ...next,
        cash: next.cash - fee,
        stats: {
          ...next.stats,
          heat: clamp(next.stats.heat - 6, 0, 100),
          intelligence: clamp(next.stats.intelligence + 1, 0, 100),
        },
      };
      next = appendLog(next, 'info', '托码头调度老海打听港口风声（-¥2,000），热度 -6、智力 +1。');
      return { ok: true, message: '提前避险成功，热度 -6', state: next };
    }
    case 'zheng_supply_chain': {
      next = {
        ...next,
        cash: next.cash - fee,
        skills: { ...next.skills, management: clamp((next.skills.management ?? 0) + 1, 0, 10) },
        businesses: next.businesses.map((b) => ({ ...b, loyalty: clamp(b.loyalty + 4, 0, 100) })),
      };
      next = appendLog(next, 'info', '与郑厂长盘点散件成本并梳理供应链（-¥1,500），管理 +1、产业忠诚 +4。');
      return { ok: true, message: '管理 +1，产线协同度上升', state: next };
    }
    case 'fang_credit_line': {
      next = {
        ...next,
        cash: next.cash - fee,
        stats: { ...next.stats, reputation: clamp(next.stats.reputation + 3, -100, 100) },
        skills: { ...next.skills, finance: clamp((next.skills.finance ?? 0) + 1, 0, 10) },
      };
      next = appendLog(next, 'info', '向银行方经理咨询授信方案与财税合规（-¥1,800），财务 +1、声望 +3。');
      return { ok: true, message: '财务 +1、声望 +3', state: next };
    }
    case 'heipi_debt_intel': {
      next = {
        ...next,
        cash: next.cash - fee,
        stats: {
          ...next.stats,
          charm: clamp(next.stats.charm + 1, 0, 100),
          heat: clamp(next.stats.heat + 2, 0, 100),
        },
        skills: { ...next.skills, negotiation: clamp((next.skills.negotiation ?? 0) + 1, 0, 10) },
      };
      next = appendLog(next, 'risk', '同催收头目黑皮递烟切磋谈账手腕（-¥1,500），谈判 +1、魅力 +1、热度 +2。');
      return { ok: true, message: '谈判 +1，灰色话术见长', state: next };
    }
    case 'earring_street_intel': {
      next = {
        ...next,
        cash: next.cash - fee,
        stats: { ...next.stats, intelligence: clamp(next.stats.intelligence + 1, 0, 100) },
        skills: { ...next.skills, marketing: clamp((next.skills.marketing ?? 0) + 1, 0, 10) },
      };
      next = appendLog(next, 'info', '找商业街耳钉哥买了一手铺面行情线报（-¥700），营销 +1、智力 +1。');
      return { ok: true, message: '营销 +1、智力 +1', state: next };
    }
    case 'chen_divination': {
      next = {
        ...next,
        cash: next.cash - fee,
        stats: { ...next.stats, luck: clamp(next.stats.luck + 1, 0, 100) },
      };
      next = applyStressDelta(next, config, -6);
      next = appendLog(next, 'info', '在老城区陈半仙摊前求了上签（-¥300），运气 +1、压力 -6。');
      return { ok: true, message: '求签转运，运气 +1、压力 -6', state: next };
    }
    case 'zhuang_pt_session': {
      const nextStamMax = clamp(next.stats.staminaMax + 4, 80, 180);
      next = {
        ...next,
        cash: next.cash - fee,
        stats: {
          ...next.stats,
          physique: clamp(next.stats.physique + 2, 0, 100),
          staminaMax: nextStamMax,
        },
      };
      next = appendLog(next, 'info', '跟着教练阿壮跑完体能私教课（-¥800），体魄 +2、体力上限 +4。');
      return { ok: true, message: '体魄 +2、体力上限 +4', state: next };
    }
    case 'npc_gift_maotai': {
      next = removeItemFromInventory(next, 'maotai', 1);
      next = bumpFav(next, 18);
      next = {
        ...next,
        stats: {
          ...next.stats,
          reputation: clamp(next.stats.reputation + 4, -100, 100),
          heat:
            npcId === 'district_cop' || npcId === 'mystery_patron'
              ? clamp(next.stats.heat - 6, 0, 100)
              : next.stats.heat,
        },
      };
      next = applyStressDelta(next, config, -5);
      next = appendLog(next, 'info', `给「${dlg.npc.name}」送上一瓶飞天茅台并小酌几杯，好感飙升 +18、声望 +4、压力 -5！`);
      return { ok: true, message: `${dlg.npc.name} 好感度飙升 (+18)`, state: next };
    }
    case 'npc_gift_tea': {
      next = removeItemFromInventory(next, 'tea_gift_box', 1);
      next = bumpFav(next, 8);
      next = {
        ...next,
        stats: {
          ...next.stats,
          reputation: clamp(next.stats.reputation + 2, -100, 100),
          heat:
            npcId === 'district_cop'
              ? clamp(next.stats.heat - 3, 0, 100)
              : next.stats.heat,
        },
      };
      next = appendLog(next, 'info', `向「${dlg.npc.name}」呈上精品茶叶礼盒叙旧，好感度 +8、声望 +2。`);
      return { ok: true, message: `${dlg.npc.name} 好感度 +8`, state: next };
    }
    case 'npc_casual_chat': {
      next = bumpFav(next, 5);
      next = appendLog(next, 'info', `与「${dlg.npc.name}」街头闲聊了几句近况，彼此更熟络了（好感 +5）。`);
      return { ok: true, message: `与 ${dlg.npc.name} 闲聊愉快（好感 +5）`, state: next };
    }
    default:
      return { ok: false, message: '未知交互', state };
  }
}
