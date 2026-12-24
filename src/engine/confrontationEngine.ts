import type { GameConfigBundle, GameState, NpcDef } from '../types/game';
import { getCareerState } from './careerEngine';
import { clamp, formatMoney, getAgeAndQuarter } from './formatters';
import { getEffectiveSkillLevel, getEffectiveStat } from './itemModifiers';
import { getNpcFavorability } from './npcEngine';
import type { Rng } from './rng';
import { applyStressDelta, getRawStressStage } from './stressEngine';

export type ConfrontationContextKind =
  | 'thief_caught'
  | 'vice_raid'
  | 'bouncer_brawl'
  | 'smuggle_check'
  | 'patrol_stop';

export type ConfrontationAbsurdTacticId =
  | 'kale'
  | 'absurd_loading'
  | 'absurd_livestream'
  | 'absurd_art'
  | 'absurd_ime'
  | 'absurd_reboot'
  | 'absurd';

export type ConfrontationTacticId =
  | 'play_dumb'
  | 'bluff'
  | 'name_drop'
  | 'bribe'
  | 'flee'
  | 'depression_cert'
  | ConfrontationAbsurdTacticId;

export interface ConfrontationChoiceOption {
  tacticId: ConfrontationTacticId;
  tag: string;
  label: string;
  subHint: string;
  cashCost?: number;
  disabledReason?: string;
}

export interface AbsurdTacticSpec {
  tacticId: ConfrontationAbsurdTacticId;
  tag: string;
  label: string;
  subHint: string;
  baseRate: number;
  successSuspDelta: number;
  successEscDelta: number;
  successSpeakerLine: string;
  successNote: string;
  failSuspDelta: number;
  failEscDelta: number;
  failSpeakerLine: string;
  failNote: string;
}

export const ABSURD_CONFRONTATION_SPECS: readonly AbsurdTacticSpec[] = [
  {
    tacticId: 'kale',
    tag: '[抽象]',
    label: '卡了。',
    subHint: '极低胜率·顶级节目效果（成则把对面CPU干烧）',
    baseRate: 0.26,
    successSuspDelta: -32,
    successEscDelta: 62,
    successSpeakerLine: '「……卡了？卡什么了？喂？你倒是说话啊！」',
    successNote: '极致抽象降维打击！你像断网一样纹丝不动，把对面直接干沉默！',
    failSuspDelta: 24,
    failEscDelta: 4,
    failSpeakerLine: '「卡了？我看你是想卡进派出所！」',
    failNote: '原地装掉线翻车！对方被你冷得火冒三丈，怀疑度飙升！',
  },
  {
    tacticId: 'absurd_loading',
    tag: '[抽象]',
    label: '加载中，请稍候……',
    subHint: '低胜率·高节目效果（冷面装死机）',
    baseRate: 0.32,
    successSuspDelta: -22,
    successEscDelta: 50,
    successSpeakerLine: '「……加载啥呢？进度条 99% 走完了没？算了算了，别挡路赶紧走！」',
    successNote: '你面无表情口播「别急，我加载一下，进度条 99% 马上好」，对方彻底放弃沟通！',
    failSuspDelta: 20,
    failEscDelta: 8,
    failSpeakerLine: '「少跟我装缓冲转圈！来，跟我回岗亭慢慢加载！」',
    failNote: '进度条卡死 99%，对方耐心归零，怀疑度上升！',
  },
  {
    tacticId: 'absurd_livestream',
    tag: '[抽象]',
    label: '我在直播整活，家人们给警官点点关注。',
    subHint: '低胜率·高节目效果（荒诞反客为主）',
    baseRate: 0.34,
    successSuspDelta: -25,
    successEscDelta: 50,
    successSpeakerLine: '「哦？直播间？那我是不是也能上镜？咳……注意秩序，赶紧散了吧！」',
    successNote: '对方下意识理了理衣领，反倒顾不上盘问你了！',
    failSuspDelta: 24,
    failEscDelta: 8,
    failSpeakerLine: '「还直播整活？把手机放下，未经允许拍摄执勤再加一条！」',
    failNote: '整活整到枪口上，盘问火力瞬间拉满！',
  },
  {
    tacticId: 'absurd_art',
    tag: '[抽象]',
    label: '这是行为艺术，作品名叫《可疑的人》。',
    subHint: '低胜率·高节目效果（一本正经自嘲）',
    baseRate: 0.35,
    successSuspDelta: -23,
    successEscDelta: 48,
    successSpeakerLine: '「行为艺术……那倒确实挺艺术的。行了大艺术家，换条街展览去吧！」',
    successNote: '精准自嘲把对面说愣了，趁他品鉴作品的空档你大步溜走！',
    failSuspDelta: 21,
    failEscDelta: 8,
    failSpeakerLine: '「行为艺术？我看你下个作品马上要叫《铁窗泪》了！」',
    failNote: '对方不吃艺术这套，反手把嫌疑值拉高！',
  },
  {
    tacticId: 'absurd_ime',
    tag: '[抽象]',
    label: '你先别急，我切换一下输入法。',
    subHint: '低胜率·高节目效果（打乱盘问节奏）',
    baseRate: 0.36,
    successSuspDelta: -22,
    successEscDelta: 48,
    successSpeakerLine: '「……咱俩面对面说话切什么输入法？脑子瓦特了吧，快走快走！」',
    successNote: '荒诞生活化话术打乱了盘问节奏，你趁乱顺势脱身！',
    failSuspDelta: 20,
    failEscDelta: 8,
    failSpeakerLine: '「切输入法？我看你是想切进笔录本里！」',
    failNote: '冷笑话没接住，对方眼神更加锐利！',
  },
  {
    tacticId: 'absurd_reboot',
    tag: '[抽象]',
    label: '你是不是也卡了？要不咱俩一起重启。',
    subHint: '极低胜率·高节目效果（反向干烧对面）',
    baseRate: 0.31,
    successSuspDelta: -26,
    successEscDelta: 52,
    successSpeakerLine: '「……我好像真被你绕卡壳了，行了别重启了，各回各家吧！」',
    successNote: '反向输出把对方脑回路直接干死机，效果拔群！',
    failSuspDelta: 24,
    failEscDelta: 8,
    failSpeakerLine: '「我没卡，是你脑子该重装系统了！站好别动！」',
    failNote: '拉着对面一起重启惹毛了盘问者，怀疑度猛涨！',
  },
  {
    tacticId: 'absurd',
    tag: '[抽象]',
    label: '一本正经胡说：「其实我在做元宇宙线下防扒盲测！」',
    subHint: '脑洞大胜或当场社死',
    baseRate: 0.4,
    successSuspDelta: -18,
    successEscDelta: 46,
    successSpeakerLine: '「……啥玩意防扒盲测？现在的年轻人精神状态我是真看不懂，滚滚滚！」',
    successNote: '抽象话术降维打击！把对面 CPU 干烧了，趁机大步溜之大吉！',
    failSuspDelta: 18,
    failEscDelta: 12,
    failSpeakerLine: '「别扯那有的没的网络热词，精神有问题我送你去医院做鉴定！」',
    failNote: '抽象过头适得其反，眼神越发怀疑！',
  },
];

export const ABSURD_CONFRONTATION_OPTIONS: readonly ConfrontationChoiceOption[] =
  ABSURD_CONFRONTATION_SPECS.map((spec) => ({
    tacticId: spec.tacticId,
    tag: spec.tag,
    label: spec.label,
    subHint: spec.subHint,
  }));

const ABSURD_SPEC_MAP = new Map<ConfrontationTacticId, AbsurdTacticSpec>(
  ABSURD_CONFRONTATION_SPECS.map((spec) => [spec.tacticId, spec]),
);

export const PLAY_DUMB_ABSURD_BONUS = 0.12;
export const LEAKY_MOUTH_ABSURD_PENALTY = -0.12;
export const ABSURD_SUCCESS_RATE_MIN = 0.1;
export const ABSURD_SUCCESS_RATE_MAX = 0.65;

export function getConfrontationAbsurdSuccessRate(
  tacticId: ConfrontationAbsurdTacticId,
  state: GameState,
  config: GameConfigBundle,
): number {
  const spec = ABSURD_SPEC_MAP.get(tacticId);
  if (!spec) return 0.26;

  const luck = getEffectiveStat(state, config, 'luck');
  const intel = getEffectiveStat(state, config, 'intelligence');
  const charm = getEffectiveStat(state, config, 'charm');
  const hasPlayDumb = state.talentIds.includes('play_dumb');
  const hasLeakyMouth = state.talentIds.includes('leaky_mouth');
  const talentDelta =
    (hasPlayDumb ? PLAY_DUMB_ABSURD_BONUS : 0) +
    (hasLeakyMouth ? LEAKY_MOUTH_ABSURD_PENALTY : 0);

  if (tacticId === 'absurd') {
    return clamp(
      spec.baseRate + (luck - 45) * 0.007 + (intel - 45) * 0.004 + talentDelta,
      ABSURD_SUCCESS_RATE_MIN,
      ABSURD_SUCCESS_RATE_MAX,
    );
  }

  return clamp(
    spec.baseRate +
      (luck - 45) * 0.005 +
      (intel - 45) * 0.003 +
      (charm - 45) * 0.003 +
      talentDelta,
    ABSURD_SUCCESS_RATE_MIN,
    ABSURD_SUCCESS_RATE_MAX,
  );
}

export interface ConfrontationSession {
  id: string;
  contextKind: ConfrontationContextKind;
  locationId: string;
  opponentNpc: NpcDef;
  opponentRoleLabel: string;
  suspicion: number; // 0..100 (>= 100 means busted)
  escapeProgress: number; // 0..100 (>= 100 means escaped)
  round: number;
  maxRounds: number;
  status: 'ongoing' | 'escaped' | 'busted';
  speakerLine: string;
  lastOutcomeNote: string;
  choices: ConfrontationChoiceOption[];
  fineIfBusted: number;
  totalBribeSpent: number;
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
    ].slice(0, 140),
  };
}

function resolveInterrogator(
  contextKind: ConfrontationContextKind,
  locationId: string,
  config: GameConfigBundle,
): { npc: NpcDef; roleLabel: string; openingLine: string; fineBase: number } {
  const findNpc = (id: string) =>
    config.npcs.find((n) => n.id === id) ?? config.npcs[0];

  if (contextKind === 'vice_raid') {
    const npc = findNpc('district_cop');
    return {
      npc,
      roleLabel: '突击临检巡警',
      openingLine: '「全都不许动！例行治安突击临检，蹲边上把手举起来，身份证报一下！」',
      fineBase: 3200,
    };
  }
  if (contextKind === 'bouncer_brawl') {
    const npc = findNpc('nightclub_boss');
    return {
      npc,
      roleLabel: '会所安保当家',
      openingLine: '「刚才门口怎么回事？客人投诉你下手没轻重差点见红，说说怎么兜着！」',
      fineBase: 2200,
    };
  }
  if (contextKind === 'smuggle_check') {
    const npc = findNpc('dock_foreman');
    return {
      npc,
      roleLabel: '码头稽查眼线',
      openingLine: '「箱子角翘了一块，港警缉私犬就在后头巡逻，你是哪一船的人？」',
      fineBase: 3800,
    };
  }
  if (contextKind === 'thief_caught' && locationId === 'upscale_residence') {
    const npc = findNpc('security_captain');
    return {
      npc,
      roleLabel: '高档小区铁面队长',
      openingLine: '「大半夜戴个帽子贴业主身后转三圈了？物业监控刚锁定你，伸兜里摸啥呢！」',
      fineBase: 2600,
    };
  }
  if (contextKind === 'thief_caught' && locationId === 'commercial_street') {
    const npc = findNpc('reporter');
    return {
      npc,
      roleLabel: '街拍记者 / 热心路人',
      openingLine: '「喂！我都举手机拍到你手伸人家包边上了，说清楚否则我直接喊治安岗！」',
      fineBase: 1900,
    };
  }

  const npc = findNpc('district_cop');
  return {
    npc,
    roleLabel: '街区巡逻民警',
    openingLine: '「站住！看你东张西望好一会儿了，翻翻包里都有什么，老实交代别瞎编。」',
    fineBase: 1800,
  };
}

function getSessionAbsurdSeed(sessionId: string): number {
  let hash = 0;
  for (let i = 0; i < sessionId.length; i += 1) {
    hash = (hash * 31 + sessionId.charCodeAt(i)) % 997;
  }
  return hash;
}

export function buildRoundChoices(
  session: Pick<ConfrontationSession, 'id' | 'contextKind' | 'opponentNpc' | 'round'>,
  state: GameState,
  config: GameConfigBundle,
): ConfrontationChoiceOption[] {
  const stressStage = getRawStressStage(state.stats.stress, config);
  const canUseDepressionCert =
    state.stats.stress >= 45 ||
    stressStage.id === 'anxious' ||
    stressStage.id === 'depressed' ||
    stressStage.id === 'breakdown';

  const bribeAmount = session.opponentNpc.id === 'district_cop' ? 2000 : 1200;

  const standardPool: ConfrontationChoiceOption[] = [
    {
      tacticId: 'play_dumb',
      tag: '[装傻]',
      label: '眨巴无辜大眼：「啊？我就路过找共享单车的……」',
      subHint: '稳健降温试探',
    },
    {
      tacticId: 'bluff',
      tag: '[嘴硬]',
      label: '底气拉满反问：「讲究证据吗？监控拍清我手指了？」',
      subHint: '以攻代守（高口才强压）',
    },
    {
      tacticId: 'name_drop',
      tag: '[攀关系]',
      label: '套近乎：「误会！我和街区管片熟人昨天才一块喝过茶」',
      subHint: '人脉与保护伞借势',
    },
    {
      tacticId: 'bribe',
      tag: '[塞钱]',
      label: `悄悄塞一叠烟酒茶水费（-${formatMoney(bribeAmount)}）`,
      subHint: session.opponentNpc.id === 'district_cop' ? '极高风险：老周可能翻脸加罪！' : '银弹息事',
      cashCost: bribeAmount,
      disabledReason: state.cash < bribeAmount ? '现金不足' : undefined,
    },
  ];

  const fleeChoice: ConfrontationChoiceOption = {
    tacticId: 'flee',
    tag: '[跑路]',
    label: '趁他低头记笔录，拧身钻小巷直接百米冲刺！',
    subHint: '拼体力体魄强行脱身',
  };

  // Standard 2-slot rotation across 4 grounded tactics (Round 1 includes play_dumb + bribe)
  const standardPairs: readonly [number, number][] = [
    [0, 3], // play_dumb, bribe
    [1, 2], // bluff, name_drop
    [0, 1], // play_dumb, bluff
    [2, 3], // name_drop, bribe
    [1, 3], // bluff, bribe
  ];
  const pair = standardPairs[(Math.max(1, session.round) - 1) % standardPairs.length];

  // Full 7-item pool cycle: absurd slot is present every round, anchored on 「卡了。」 at rounds 1/8/15...,
  // and each 7-round cycle covers all 7 absurd options exactly once.
  const cycleLen = ABSURD_CONFRONTATION_OPTIONS.length;
  const cyclePos = (Math.max(1, session.round) - 1) % cycleLen;
  const otherAbsurdPool = ABSURD_CONFRONTATION_OPTIONS.slice(1);
  const absurdPick =
    cyclePos === 0
      ? ABSURD_CONFRONTATION_OPTIONS[0]
      : otherAbsurdPool[
          (getSessionAbsurdSeed(session.id) + (cyclePos - 1)) % otherAbsurdPool.length
        ];

  const picks: ConfrontationChoiceOption[] = [
    standardPool[pair[0]],
    standardPool[pair[1]],
    absurdPick,
    fleeChoice,
  ];

  const uniq = Array.from(new Map(picks.map((c) => [c.tacticId, c])).values());

  if (canUseDepressionCert) {
    uniq[uniq.length - 1] = {
      tacticId: 'depression_cert',
      tag: '[抑郁症诊断书]',
      label: '颤抖掏出医院心理科诊断单：「我最近状态真不行，一时糊涂……」',
      subHint: '高压力专属保命免死牌',
    };
  }

  return uniq;
}

export function createConfrontationSession(
  state: GameState,
  config: GameConfigBundle,
  opts: {
    contextKind: ConfrontationContextKind;
    locationId: string;
    baseSuspicion?: number;
  },
  rng: Rng,
): ConfrontationSession {
  const { npc, roleLabel, openingLine, fineBase } = resolveInterrogator(
    opts.contextKind,
    opts.locationId,
    config,
  );
  const heatSusp = Math.round(state.stats.heat * 0.5);
  const initSusp = clamp(
    opts.baseSuspicion ?? 28 + heatSusp + rng.int(-4, 6),
    22,
    86,
  );
  const maxRounds = opts.contextKind === 'vice_raid' ? 5 : 4;

  const baseSession = {
    id: `conf_${state.turn}_${rng.int(100, 999)}`,
    contextKind: opts.contextKind,
    locationId: opts.locationId,
    opponentNpc: npc,
    opponentRoleLabel: roleLabel,
    suspicion: initSusp,
    escapeProgress: 12,
    round: 1,
    maxRounds,
    status: 'ongoing' as const,
    speakerLine: openingLine,
    lastOutcomeNote: '保持冷静，用你的话术、底牌与临场反应稳住局面！',
    fineIfBusted: fineBase + Math.round(state.stats.heat * 20),
    totalBribeSpent: 0,
  };

  return {
    ...baseSession,
    choices: buildRoundChoices(baseSession, state, config),
  };
}

export function applyConfrontationChoice(
  session: ConfrontationSession,
  tacticId: ConfrontationTacticId,
  state: GameState,
  config: GameConfigBundle,
  rng: Rng,
): { session: ConfrontationSession; cashSpent: number } {
  if (session.status !== 'ongoing') {
    return { session, cashSpent: 0 };
  }

  const elo = getEffectiveSkillLevel(state, config, 'eloquence');
  const neg = getEffectiveSkillLevel(state, config, 'negotiation');
  const disg = getEffectiveSkillLevel(state, config, 'disguise');
  const charm = getEffectiveStat(state, config, 'charm');
  const phys = getEffectiveStat(state, config, 'physique');
  const stam = state.stats.stamina;
  const fav = getNpcFavorability(state, session.opponentNpc.id);

  let suspDelta = 0;
  let escDelta = 0;
  let cashSpent = 0;
  let speakerLine = '';
  let note = '';

  const absurdSpec = ABSURD_SPEC_MAP.get(tacticId);
  if (absurdSpec) {
    const rate = getConfrontationAbsurdSuccessRate(absurdSpec.tacticId, state, config);
    if (rng.next() < rate) {
      suspDelta = absurdSpec.successSuspDelta;
      escDelta = absurdSpec.successEscDelta;
      speakerLine = absurdSpec.successSpeakerLine;
      note = absurdSpec.successNote;
    } else {
      suspDelta = absurdSpec.failSuspDelta;
      escDelta = absurdSpec.failEscDelta;
      speakerLine = absurdSpec.failSpeakerLine;
      note = absurdSpec.failNote;
    }
  } else switch (tacticId) {
    case 'play_dumb': {
      const rate = clamp(0.45 + disg * 0.06 + (charm - 45) * 0.005, 0.2, 0.9);
      if (rng.next() < rate) {
        suspDelta = -10;
        escDelta = 28;
        speakerLine = '「……行吧我看你也是一脸懵懂样，倒不像是惯犯。」';
        note = '装傻成功：对方警觉松动，你顺势往人堆边蹭了两步。';
      } else {
        suspDelta = 12;
        escDelta = 10;
        speakerLine = '「少跟我在这眨眼装糊涂！共享单车停绿化带里？」';
        note = '演技穿帮：对方一眼看穿你的小算盘，怀疑飙升！';
      }
      break;
    }
    case 'bluff': {
      const rate = clamp(0.38 + elo * 0.07 + neg * 0.05, 0.15, 0.92);
      if (rng.next() < rate) {
        suspDelta = -14;
        escDelta = 38;
        speakerLine = '「啧……确实没直接物证，行了下回注意点分寸，赶紧走！」';
        note = '硬气反压成功！条理清晰拿捏住规则死角。';
      } else {
        suspDelta = 22;
        escDelta = 6;
        speakerLine = '「嘿，还敢跟我扯法条？行，跟我回亭子调高清探头慢慢聊！」';
        note = '嘴硬惹怒对方：盘问火力升级！';
      }
      break;
    }
    case 'name_drop': {
      const umbrellaBonus = state.umbrellaLevel * 0.12;
      const favBonus = fav > 15 ? 0.18 : 0;
      const rate = clamp(0.35 + neg * 0.06 + charm * 0.004 + umbrellaBonus + favBonus, 0.15, 0.92);
      if (rng.next() < rate) {
        suspDelta = -16;
        escDelta = 42;
        speakerLine = '「原来都是这条街自己人啊，大水冲了龙王庙，这事算了算了！」';
        note = '关系线搭通：对方态度一百八十度转弯！';
      } else {
        suspDelta = 16;
        escDelta = 8;
        speakerLine = '「少胡乱套近乎！就算他亲弟弟今晚也得按规矩来！」';
        note = '强攀关系反被冷脸顶回。';
      }
      break;
    }
    case 'bribe': {
      const choice = session.choices.find((c) => c.tacticId === 'bribe');
      cashSpent = Math.min(state.cash, choice?.cashCost ?? 1200);
      if (session.opponentNpc.id === 'district_cop') {
        if (rng.next() < 0.72) {
          suspDelta = 34;
          escDelta = 0;
          speakerLine = '「你拿这两千块钱戳我兜里想干嘛？！妨碍公务加行贿想进几天？」';
          note = '惨痛翻车！向片警塞钱直接触犯底线，怀疑度狂飙！';
        } else {
          suspDelta = -6;
          escDelta = 32;
          speakerLine = '「钱自己收回去！下不为例，赶紧消失在我视线里！」';
          note = '侥幸擦过红线：钱没收但把你赶走了。';
          cashSpent = 0;
        }
      } else {
        suspDelta = -20;
        escDelta = 48;
        speakerLine = '「（掂了掂信封）懂规矩啊小子！这事我压下了，走吧别啰嗦。」';
        note = `私下塞了 ${formatMoney(cashSpent)} 息事宁人，对方立马睁一只眼闭一只眼！`;
      }
      break;
    }
    case 'flee': {
      const ebikeBonus = (state.inventoryState?.ebikeLevel ?? 0) * 0.08;
      const rate = clamp(0.32 + (phys - 10) * 0.025 + stam * 0.003 + ebikeBonus, 0.15, 0.9);
      if (rng.next() < rate) {
        suspDelta = 4;
        escDelta = 100 - session.escapeProgress; // instant breakout!
        speakerLine = '「站住！别跑！这小子怎么跑得像装了涡轮增压？！」';
        note = '腿脚够硬！一把甩开追踪，钻进巷道消失无踪！';
      } else {
        suspDelta = 30;
        escDelta = 5;
        speakerLine = '「还敢跑？！保安给我摁住死角！」';
        note = '没喘过气被迎面堵死，场面极度危险！';
      }
      break;
    }
    case 'depression_cert': {
      suspDelta = -28;
      escDelta = 58;
      speakerLine = '「唉……生活压力确实大，看着这病历本怪可怜的。算了我不难为你，回家休息去吧。」';
      note = '精神状态凭证显奇效：对方同情心拉满，主动放人！';
      break;
    }
  }

  const nextSusp = clamp(session.suspicion + suspDelta, 0, 100);
  const nextEsc = clamp(session.escapeProgress + escDelta, 0, 100);
  const nextRound = session.round + 1;

  let status: ConfrontationSession['status'] = 'ongoing';
  if (nextSusp >= 100) {
    status = 'busted';
  } else if (nextEsc >= 100) {
    status = 'escaped';
  } else if (nextRound > session.maxRounds) {
    status = nextSusp >= 65 ? 'busted' : 'escaped';
  }

  const updatedBase: ConfrontationSession = {
    ...session,
    suspicion: nextSusp,
    escapeProgress: nextEsc,
    round: Math.min(nextRound, session.maxRounds),
    status,
    speakerLine,
    lastOutcomeNote: note,
    fineIfBusted:
      tacticId === 'bribe' && session.opponentNpc.id === 'district_cop' && suspDelta > 0
        ? session.fineIfBusted + 1200
        : session.fineIfBusted,
    totalBribeSpent: session.totalBribeSpent + cashSpent,
    choices: session.choices,
  };

  updatedBase.choices =
    status === 'ongoing' ? buildRoundChoices(updatedBase, state, config) : [];

  return { session: updatedBase, cashSpent };
}

export function finalizeConfrontationOutcome(
  state: GameState,
  config: GameConfigBundle,
  session: ConfrontationSession,
): { state: GameState; message: string } {
  const cs = getCareerState(state);

  if (session.status === 'escaped') {
    let next: GameState = {
      ...state,
      stats: {
        ...state.stats,
        heat: clamp(state.stats.heat + 2, 0, 100),
      },
    };
    next = applyStressDelta(next, config, 2);
    next = appendLog(
      next,
      'info',
      `【对峙脱身】在${session.opponentRoleLabel}面前冷静周旋成功脱身，避免拘留罚款！`,
    );
    return { state: next, message: '惊险脱身！成功避开处罚与拘留' };
  }

  // Busted outcome
  const actualFine = Math.min(Math.max(0, state.cash), session.fineIfBusted);
  let next: GameState = {
    ...state,
    cash: state.cash - actualFine,
    careerState: {
      ...cs,
      detainedThisTurn: true,
    },
    stats: {
      ...state.stats,
      energy: 0,
      heat: clamp(state.stats.heat + 12, 0, 100),
      reputation: clamp(state.stats.reputation - 5, -100, 100),
    },
  };
  next = applyStressDelta(next, config, 8);
  next = appendLog(
    next,
    'risk',
    `【对峙认栽】被${session.opponentRoleLabel}带走处罚：罚款 ${formatMoney(actualFine)}、热度 +12、本季剩余行动力清零。`,
  );
  return {
    state: next,
    message: `被${session.opponentRoleLabel}按住认罚 ${formatMoney(actualFine)}（本季扣留）`,
  };
}
