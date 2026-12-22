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

export type ConfrontationTacticId =
  | 'play_dumb'
  | 'bluff'
  | 'name_drop'
  | 'bribe'
  | 'absurd'
  | 'flee'
  | 'depression_cert';

export interface ConfrontationChoiceOption {
  tacticId: ConfrontationTacticId;
  tag: string;
  label: string;
  subHint: string;
  cashCost?: number;
  disabledReason?: string;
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

function buildRoundChoices(
  session: Pick<ConfrontationSession, 'contextKind' | 'opponentNpc' | 'round'>,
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

  const pool: ConfrontationChoiceOption[] = [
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
    {
      tacticId: 'absurd',
      tag: '[抽象]',
      label: '一本正经胡说：「其实我在做元宇宙线下防扒盲测！」',
      subHint: '脑洞大胜或当场社死',
    },
    {
      tacticId: 'flee',
      tag: '[跑路]',
      label: '趁他低头记笔录，拧身钻小巷直接百米冲刺！',
      subHint: '拼体力体魄强行脱身',
    },
  ];

  // Rotate 4 tactical choices cleanly each round so player always gets distinct options
  const startIdx = (session.round - 1) % 3;
  const picks: ConfrontationChoiceOption[] = [
    pool[startIdx],
    pool[(startIdx + 2) % 6],
    pool[(startIdx + 3) % 6],
    pool[5], // always give [跑路] as urgent fallback
  ];

  // Deduplicate if startIdx picked flee
  const uniq = Array.from(new Map(picks.map((c) => [c.tacticId, c])).values());
  if (uniq.length < 4) {
    for (const item of pool) {
      if (!uniq.some((u) => u.tacticId === item.tacticId)) {
        uniq.push(item);
        if (uniq.length >= 4) break;
      }
    }
  }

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
  const intel = getEffectiveStat(state, config, 'intelligence');
  const luck = getEffectiveStat(state, config, 'luck');
  const phys = getEffectiveStat(state, config, 'physique');
  const stam = state.stats.stamina;
  const fav = getNpcFavorability(state, session.opponentNpc.id);

  let suspDelta = 0;
  let escDelta = 0;
  let cashSpent = 0;
  let speakerLine = '';
  let note = '';

  switch (tacticId) {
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
    case 'absurd': {
      const rate = clamp(0.4 + (luck - 45) * 0.007 + (intel - 45) * 0.004, 0.18, 0.88);
      if (rng.next() < rate) {
        suspDelta = -18;
        escDelta = 46;
        speakerLine = '「……啥玩意防扒盲测？现在的年轻人精神状态我是真看不懂，滚滚滚！」';
        note = '抽象话术降维打击！把对面 CPU 干烧了，趁机大步溜之大吉！';
      } else {
        suspDelta = 18;
        escDelta = 12;
        speakerLine = '「别扯那有的没的网络热词，精神有问题我送你去医院做鉴定！」';
        note = '抽象过头适得其反，眼神越发怀疑！';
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
