import type { Facing } from '../engine/streetMotion';
import type { NeighborFollowupId, NeighborId } from '../types/game';

export type NeighborFavorTier = 'low' | 'mid' | 'high';

export interface NeighborEventChoiceDef {
  id: string;
  label: string;
  cashDelta?: number;
  staminaDelta?: number;
  stressDelta?: number;
  favorDelta: number;
  crossFavor?: { npcId: NeighborId; delta: number };
  grantItemId?: string;
  queueFollowup?: NeighborFollowupId;
  /** Optional follow-up only queued if post-choice favor reaches minFavor */
  conditionalFollowup?: { id: NeighborFollowupId; minFavor: number };
  maDebtYuan?: number;
  resultText: string;
}

export interface NeighborEventDef {
  id: string;
  title: string;
  triggerText: string;
  choices: readonly NeighborEventChoiceDef[];
}

export interface NeighborScheduleSlot {
  startMin: number;
  endMin: number;
  activity: string;
  x: number;
  y: number;
  facing: Facing;
  prop?: 'prepTable' | 'radio';
  rainPos?: { x: number; y: number; activity: string };
}

export interface NeighborProfileDef {
  id: NeighborId;
  name: string;
  role: string;
  age: number;
  bio: string;
  catchphrase: string;
  scheduleSummary: string;
  portraitKey: string;
  dialogue: Record<NeighborFavorTier, readonly string[]>;
  events: readonly NeighborEventDef[];
  crossover: {
    speaker: '陈姐' | '老周';
    speakerId: 'landlord' | 'district_cop';
    line: string;
  };
  schedules: readonly NeighborScheduleSlot[];
}

export const NEIGHBOR_PROFILES: Record<NeighborId, NeighborProfileDef> = {
  neighbor_qin: {
    id: 'neighbor_qin',
    name: '秦伯',
    role: '晨练老人 · 3号楼一楼住了十一年',
    age: 71,
    bio: '退休粮站保管员，年轻时管仓库，算盘打得比计算器快。老伴三年前走了，儿女在省城，逢年过节回来。嘴上嫌年轻人不爱惜身体，转头把自己泡的降压茶分你一半。',
    catchphrase: '「慢慢来，身体是自己的。」「不吃早饭，一天白干。」',
    scheduleSummary: '05:30–10:30 晨练打太极 · 15:30–19:30 石凳听收音机',
    portraitKey: 'portraits/npcs/master_sun',
    dialogue: {
      low: [
        '「年轻人，起这么早？难得。」',
        '「太极看了也白看，你又不动。」',
        '「六点下楼，别睡到日头晒屁股。」',
        '「我这收音机声音不大，吵不着你。」',
        '「这楼里，我就认得老陈一个人。」',
      ],
      mid: [
        '「早饭吃了没？没吃，下楼小卖部有热的。」',
        '「你这几天脸色不好，少熬夜。」',
        '「我教你这式，三分钟就行。」',
        '「下雨天就不下楼了，屋里活动活动。」',
        '「你帮我看看这手机，怎么又不响了。」',
      ],
      high: [
        '「锅里有粥，趁热盛一碗。」',
        '「我那套旧茶具，回头给你拿下来。」',
        '「以后你要是不在这儿住了，记得说一声。」',
        '「人老了，就想有人搭句话。」',
        '「慢慢来，身体是自己的——这话我说了几十年。」',
      ],
    },
    events: [
      {
        id: 'qin_borrow_rice',
        title: '借一碗米',
        triggerText: '傍晚，秦伯敲门，说米吃完了，腿脚不好懒得下楼，想借一碗，明天买了还。',
        choices: [
          {
            id: 'give_bowl',
            label: '直接给一碗，不图还',
            favorDelta: 6,
            resultText: '秦伯接过碗摆了摆手：「明天买了新米，给你添满。」好感 +6。',
          },
          {
            id: 'buy_bag',
            label: '陪他下楼去小卖部买一袋，顺手扛上楼（垫 ¥3）',
            cashDelta: -3,
            staminaDelta: -4,
            favorDelta: 10,
            resultText: '他坚持自己付钱，掏钱时差 ¥3 你垫上了。体力 -4 · 现金 -¥3 · 好感 +10。',
          },
          {
            id: 'no_rice',
            label: '说手头也没有',
            favorDelta: -2,
            resultText: '秦伯「哦」了一声，慢慢扶着栏杆往回走。好感 -2。',
          },
        ],
      },
      {
        id: 'qin_son_parcel',
        title: '儿子的快递到楼下了',
        triggerText: '秦伯儿子寄来一袋二十斤的米，放楼下驿站，他一个人抬不上楼。',
        choices: [
          {
            id: 'carry_up',
            label: '下楼帮他扛上来',
            staminaDelta: -8,
            stressDelta: -2,
            favorDelta: 10,
            resultText: '米袋稳稳放进厨房，秦伯硬塞给你一把降压茶。体力 -8 · 好感 +10 · 压力 -2。',
          },
          {
            id: 'call_ma',
            label: '叫小卖部马叔搭把手，你在旁边扶（¥10 买烟道谢）',
            cashDelta: -10,
            staminaDelta: -2,
            favorDelta: 5,
            crossFavor: { npcId: 'neighbor_ma', delta: 1 },
            resultText: '你顺手给马叔买了包烟道谢，三人一路唠上楼。现金 -¥10 · 体力 -2 · 好感 +5 · 马叔好感 +1。',
          },
          {
            id: 'call_mei',
            label: '说赶时间，帮他喊一声楼下的周姨',
            favorDelta: 2,
            resultText: '周姨听见一口答应下来。秦伯点了点头。好感 +2。',
          },
        ],
      },
    ],
    crossover: {
      speaker: '陈姐',
      speakerId: 'landlord',
      line: '秦伯的房租我十年没涨过。他儿子每次打电话都托我多看一眼——这还要他托？',
    },
    schedules: [
      {
        startMin: 330,
        endMin: 630,
        activity: '晨练打太极',
        x: -24,
        y: 246,
        facing: 'down',
        rainPos: { x: 125, y: 58, activity: '檐下活动筋骨' },
      },
      {
        startMin: 930,
        endMin: 1170,
        activity: '石凳听收音机',
        prop: 'radio',
        x: -20,
        y: 260,
        facing: 'left',
        rainPos: { x: 125, y: 58, activity: '檐下听收音机' },
      },
    ],
  },
  neighbor_mei: {
    id: 'neighbor_mei',
    name: '周姨',
    role: '楼下阿姨 · 2号楼二楼住了六年',
    age: 46,
    bio: '棉纺厂下岗后，在山茶咖啡对面的超市做理货员。丈夫跑长途，一个月在家没几天，她嘴上说「习惯了」。嘴快心热，楼道里谁家快递到了、谁家灯坏了，都是她先知道。',
    catchphrase: '「顺手的事。」「吃了没，没吃上我这儿盛。」',
    scheduleSummary: '07:30–11:30、15:00–20:30 楼道口择菜，16:00–17:30 去巷口接娃',
    portraitKey: 'portraits/npcs/auntie_wang',
    dialogue: {
      low: [
        '「新搬来的？垃圾下楼往右边那个桶扔。」',
        '「快递我顺手帮你收了，放我门口了。」',
        '「鞋架子别摆楼道里，陈姐看了要说。」',
        '「我可不是爱管闲事，就是看着别扭。」',
        '「晚上十点以后别在楼道里打电话，隔音不好。」',
      ],
      mid: [
        '「今天回来得早，吃了没？」',
        '「你门口那袋垃圾我顺手带下去了。」',
        '「下雨了，你阳台衣服我帮你收进来了。」',
        '「我姑娘跟你差不多大，在外地上班，一年回来两趟。」',
        '「楼里就这几户，处久了都是照应。」',
      ],
      high: [
        '「我包了饺子，给你端了一碗，趁热。」',
        '「钥匙你放我这儿一把，出差有个照应。」',
        '「你要是不顺心，就下楼坐会儿，我不问，就陪着。」',
        '「我姑娘说我在楼里像个居委会的，我说那怎么了。」',
        '「以后搬走了，也常回来吃顿饭。」',
      ],
    },
    events: [
      {
        id: 'mei_borrow_soy',
        title: '借酱油',
        triggerText: '周姨炒菜炒到一半，发现酱油瓶见了底，敲门借小半瓶。',
        choices: [
          {
            id: 'lend_bottle',
            label: '连瓶递给她，让她用完再说',
            favorDelta: 5,
            conditionalFollowup: { id: 'mei_radish', minFavor: 30 },
            resultText: '周姨笑着说「正好赶上锅里的肉要上色了」。好感 +5。',
          },
          {
            id: 'give_new',
            label: '把柜子里那瓶新的整瓶给她，自己留旧的（¥8）',
            cashDelta: -8,
            favorDelta: 8,
            conditionalFollowup: { id: 'mei_radish', minFavor: 30 },
            resultText: '周姨嘴上直说使不得，转身炒菜都哼起调来。现金 -¥8 · 好感 +8。',
          },
          {
            id: 'no_soy',
            label: '说正好也没有',
            favorDelta: -2,
            resultText: '周姨叹了口气，「行，我下楼找老马去」。好感 -2。',
          },
        ],
      },
      {
        id: 'mei_move_freezer',
        title: '搬一台旧冰柜',
        triggerText: '超市清仓，周姨淘了台二手小冰柜，三轮车拉到楼下，她一个人弄不上二楼。',
        choices: [
          {
            id: 'carry_freezer',
            label: '搭手搬上楼',
            staminaDelta: -10,
            favorDelta: 10,
            conditionalFollowup: { id: 'mei_mungbean', minFavor: 50 },
            resultText: '冰柜稳稳卡进二楼拐角，周姨连声说「等冻好东西给你端一碗」。体力 -10 · 好感 +10。',
          },
          {
            id: 'borrow_cart',
            label: '帮她找马叔借三轮、给马叔 ¥5 辛苦费',
            cashDelta: -5,
            favorDelta: 4,
            conditionalFollowup: { id: 'mei_mungbean', minFavor: 50 },
            resultText: '省了力气也把冰柜安顿上去了。现金 -¥5 · 好感 +4。',
          },
          {
            id: 'decline_freezer',
            label: '婉拒',
            favorDelta: -2,
            resultText: '周姨嘟囔一句「那我等老马收摊再看」。好感 -2。',
          },
        ],
      },
    ],
    crossover: {
      speaker: '陈姐',
      speakerId: 'landlord',
      line: '周姨那间房，我给她留着呢，谁出高价都不换。她替我收了整栋楼的快递，账不是这么算的。',
    },
    schedules: [
      { startMin: 450, endMin: 690, activity: '楼道口择菜', prop: 'prepTable', x: -160, y: 78, facing: 'down' },
      { startMin: 900, endMin: 960, activity: '楼道口择菜', prop: 'prepTable', x: -160, y: 78, facing: 'down' },
      { startMin: 960, endMin: 1050, activity: '巷口接娃', x: 92, y: 325, facing: 'left' },
      { startMin: 1050, endMin: 1230, activity: '楼道口择菜', prop: 'prepTable', x: -160, y: 78, facing: 'down' },
    ],
  },
  neighbor_ma: {
    id: 'neighbor_ma',
    name: '马叔',
    role: '小卖部老板 · 开店十九年',
    age: 56,
    bio: '早年跑运输，出了次小事故，腿留下旧伤，回东桥街盘下这间十几平的铺面，卖烟酒零食、代收快递、门口借打气筒。话不多，记账用铅笔，抹零头大方。',
    catchphrase: '「赊着，下回一块给。」「不急，差两块就差两块。」',
    scheduleSummary: '06:30–22:30 看店营业',
    portraitKey: 'portraits/npcs/old_hai',
    dialogue: {
      low: [
        '「买啥自己拿，价签上有。」',
        '「快递代收两块一件，大件三块。」',
        '「打气筒在门口，用完靠回去。」',
        '「赊账可以，别赊久了。」',
        '「我这店小，不卖没法退的东西。」',
      ],
      mid: [
        '「今天下班晚啊，来瓶水？」',
        '「你上回赊的两块，还记得不？不记得就算了。」',
        '「这烟你别多抽，我这话说了也没人听。」',
        '「下雨天腿疼，多坐会儿。」',
        '「快递我给你压箱子底下了，怕丢。」',
      ],
      high: [
        '「别的没有，热水壶里有热的，自己倒。」',
        '「你哪天手头紧，跟我说一声，不急。」',
        '「我这铺子开了十九年，认得的人比你们单位都多。」',
        '「我儿子要是像你这么踏实，我早回老家了。」',
        '「以后我不开了，这楼底下就少个能赊两块的地方。」',
      ],
    },
    events: [
      {
        id: 'ma_credit_soy',
        title: '赊一瓶酱油',
        triggerText: '做饭发现没酱油，下楼到马叔店里，一摸口袋差 ¥2。',
        choices: [
          {
            id: 'on_credit',
            label: '赊着，明天补上（次日补 ¥8 无额外支出）',
            favorDelta: 5,
            queueFollowup: 'ma_repay_soy',
            maDebtYuan: 8,
            resultText: '马叔拿铅笔在本上记了一笔：「赊着，下回一块给。」好感 +5（次日补 ¥8）。',
          },
          {
            id: 'buy_small',
            label: '换一瓶小瓶的（¥6）',
            cashDelta: -6,
            favorDelta: 1,
            resultText: '马叔把大瓶放回架子，递给你一瓶小瓶的。现金 -¥6 · 好感 +1。',
          },
          {
            id: 'put_back',
            label: '放回货架，今晚凑合',
            favorDelta: 0,
            resultText: '马叔瞥了你一眼没多说，「想好了随时来拿」。好感不变。',
          },
        ],
      },
      {
        id: 'ma_unload_cargo',
        title: '帮忙卸货',
        triggerText: '马叔进货回来，三轮车停在楼下，三十箱汽水要搬进店，他腿不好，一趟一趟挪得慢。',
        choices: [
          {
            id: 'unload_all',
            label: '帮他搬完',
            staminaDelta: -12,
            stressDelta: -3,
            favorDelta: 12,
            resultText: '三十箱汽水码得整整齐齐，马叔扔给你一瓶冰汽水。体力 -12 · 好感 +12 · 压力 -3。',
          },
          {
            id: 'unload_half',
            label: '帮着搬一半',
            staminaDelta: -6,
            favorDelta: 6,
            resultText: '马叔擦了把汗说「够意思了，剩下的我慢慢挪」。体力 -6 · 好感 +6。',
          },
          {
            id: 'watch_cart',
            label: '说赶时间，帮他看着车，他去叫周姨',
            favorDelta: 3,
            crossFavor: { npcId: 'neighbor_mei', delta: 1 },
            resultText: '马叔喊来周姨，你在车边帮忙看着货箱。好感 +3 · 周姨好感 +1。',
          },
        ],
      },
    ],
    crossover: {
      speaker: '老周',
      speakerId: 'district_cop',
      line: '马叔那间小卖部，是这条街的半个眼睛。谁家几点回来、谁家来了客，他心里有本账——跟我说的时候，只说该说的。',
    },
    schedules: [{ startMin: 390, endMin: 1350, activity: '看店营业', x: 455, y: 92, facing: 'down' }],
  },
};

export const NEIGHBOR_FOLLOWUP_COPY: Record<
  NeighborFollowupId,
  { title: string; buttonLabel: string; message: string }
> = {
  mei_radish: {
    title: '周姨留给你的回礼',
    buttonLabel: '收下新酱油与腌萝卜',
    message: '收下新酱油一瓶，尝了口周姨腌的萝卜，酸甜爽口。',
  },
  mei_mungbean: {
    title: '门口端来一碗冰镇绿豆汤',
    buttonLabel: '喝下绿豆汤',
    message: '冰柜里冻着的第一批绿豆汤，会有一碗端到你家门口。',
  },
  ma_repay_soy: {
    title: '补上昨天赊的 ¥8 酱油钱',
    buttonLabel: '补交 ¥8',
    message: '你按说好的把 ¥8 酱油钱递给马叔，铅笔划掉那一行。',
  },
};

export const NEIGHBOR_IDS: readonly NeighborId[] = ['neighbor_qin', 'neighbor_mei', 'neighbor_ma'];
export const KIOSK_SHELF_ITEM_IDS = ['grocery_pack', 'soy_sauce', 'cigarette', 'cold_medicine'] as const;
