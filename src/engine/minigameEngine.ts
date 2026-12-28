import type {
  CareerId,
  CareerProgress,
  GameConfigBundle,
  GameState,
  MinigameId,
  SkillKey,
} from '../types/game';
import {
  addCareerXp,
  getCareerState,
} from './careerEngine';
import { clamp, formatMoney, getAgeAndQuarter } from './formatters';
import { addItemToInventory, hasInventoryItem } from './inventoryEngine';
import {
  getEffectiveSkillLevel,
  getEffectiveStat,
  getInventoryPassiveModifiers,
} from './itemModifiers';
import {
  calculatePartTimePay,
  checkPartTimeRequirements,
} from './parttimeEngine';
import type { Rng } from './rng';
import { applyStressDelta, getEffectiveStressModifiers } from './stressEngine';
import { isRainyQuarter } from './visualMeta';

export type MinigameGrade = 'S' | 'A' | 'B' | 'C';

export interface MinigameLaunchSpec {
  minigameId: MinigameId;
  locationId: string;
  careerId?: CareerId;
  partTimeId?: string;
  deliveryZone?: 'low_residence' | 'upscale_residence';
}

export interface MinigamePlayOutcome {
  score: number; // 0..100
  skipped?: boolean;
  caught?: boolean;
  nearMissCount?: number;
  greedyBonus?: boolean;
  foundExtras?: number;
  comboMax?: number;
  detailNote?: string;
}

export interface CareerStageInfo {
  stage: 1 | 2 | 3;
  label: '初级' | '中级' | '高级';
  badgeColor: string;
  payMultiplier: number;
  speedBonus: number;
  nextThresholdText: string;
}

export interface LegalReputationTierInfo {
  value: number;
  label: string;
  color: string;
  payMultiplier: number;
  hint: string;
}

export interface MinigameMeta {
  id: MinigameId;
  title: string;
  subtitle: string;
  icon: string;
  accentColor: string;
  isGrayscale: boolean;
  durationSec: number;
  controlsHint: string;
}

export interface MinigameSettlementReport {
  streetRideDetail?: string;
  grade: MinigameGrade;
  score: number;
  skipped: boolean;
  caught: boolean;
  cashDelta: number;
  reputationDelta: number;
  legalReputationDelta: number;
  heatDelta: number;
  stressDelta: number;
  xpGained: number;
  lootLabel?: string;
  headline: string;
  subline: string;
}

export interface MinigameConfrontationTrigger {
  contextKind: 'thief_caught' | 'bouncer_brawl' | 'patrol_stop';
  locationId: string;
  baseSuspicion: number;
  headline: string;
}

/** 新职业复用的兼职小游戏：主游戏与 3D 试玩共用同一套小游戏 UI */
export const CAREER_MINIGAME: Partial<Record<CareerId, MinigameId>> = {
  tutor: 'home_tutor',
  driver: 'night_driver',
  mixologist: 'bartender',
  bouncer: 'club_bouncer',
  night_cook: 'night_helper',
};

/** 新职业升级结算时的主技能加成 */
const NEW_CAREER_SKILL: Partial<Record<CareerId, SkillKey>> = {
  tutor: 'eloquence',
  driver: 'driving',
  mixologist: 'craft',
  bouncer: 'combat',
  night_cook: 'cooking',
};

export const MINIGAME_META: Record<MinigameId, MinigameMeta> = {
  thief: {
    id: 'thief',
    title: '指尖潜行',
    subtitle: '长按蓄力撬锁摸包 · NPC 头顶「?」回头前松手伪装路人',
    icon: '🥷',
    accentColor: '#ff3e8a',
    isGrayscale: true,
    durationSec: 30,
    controlsHint: '按住 [Space] 或长按屏幕按钮摸包；见 [?] 警觉快松手，贪满条翻倍但撞见即抓！',
  },
  security: {
    id: 'security',
    title: '监控锁定',
    subtitle: '切 6 路物业实时探头 · 盯紧侵入红点秒按 Space 抓贼',
    icon: '📹',
    accentColor: '#38bdf8',
    isGrayscale: false,
    durationSec: 30,
    controlsHint: '[W/A/S/D] 或方向键/点击切换探头格，出现红点按 [Space] 或双击锁抓！',
  },
  delivery: {
    id: 'delivery',
    title: '路线冲刺',
    subtitle: '三车道高速穿行 + Near Miss 擦车超车（高分带轻微险度）',
    icon: '🛵',
    accentColor: '#2ae8dc',
    isGrayscale: false,
    durationSec: 30,
    controlsHint: '[W/S] 或 [↑/↓]/点击车道变道躲车，[Space] 绿灯冲刺，擦边超车拿高额赏金！',
  },
  cleaner: {
    id: 'cleaner',
    title: '擦污连击',
    subtitle: '快速划抹点击街区油污顽渍 · 连消不断拿连击奖励',
    icon: '🧹',
    accentColor: '#4ade80',
    isGrayscale: false,
    durationSec: 30,
    controlsHint: '鼠标快速扫过/点击地面油渍污垢消污攒 Combo 连击！',
  },
  bartender: {
    id: 'bartender',
    title: '配方节奏',
    subtitle: '按酒单顺序 Q/W/E 备料 · 摇杯停在绿区完美出杯',
    icon: '🍸',
    accentColor: '#c084fc',
    isGrayscale: false,
    durationSec: 30,
    controlsHint: '按酒单点击或按 [Q][W][E] 加料，最后按 [Space] 卡中绿条出酒拿小费！',
  },
  club_bouncer: {
    id: 'club_bouncer',
    title: '格挡推搡',
    subtitle: '左右挡下冲撞醉汉 · 抓住硬直反手推离清场',
    icon: '🛡️',
    accentColor: '#f59e0b',
    isGrayscale: true,
    durationSec: 30,
    controlsHint: '醉汉从哪侧冲来就按 [A/←] 或 [D/→]（或对应按钮）格挡，再按 [Space] 推走！',
  },
  home_tutor: {
    id: 'home_tutor',
    title: '脑力找错与配对',
    subtitle: '限时抓出试卷错解与病句 · 连对多题涨家长好评',
    icon: '📝',
    accentColor: '#60a5fa',
    isGrayscale: false,
    durationSec: 30,
    controlsHint: '观察黑板题目，点击选出「错误选项」或正确配对卡片快速通关！',
  },
  night_driver: {
    id: 'night_driver',
    title: '平稳代驾',
    subtitle: '微醺大老板坐后排 · 稳住中心防吐平衡条拿全额好评',
    icon: '🚘',
    accentColor: '#34d399',
    isGrayscale: false,
    durationSec: 30,
    controlsHint: '按 [A/D] 或 [←/→] 反向修正晃动气泡保持在中央绿区，[W/↑] 短期加速冲里程！',
  },
  night_helper: {
    id: 'night_helper',
    title: '火候出餐',
    subtitle: '依序点菜下锅 + 卡点焦糊火候条出锅赚夜市爆单赏',
    icon: '🍳',
    accentColor: '#fb923c',
    isGrayscale: false,
    durationSec: 30,
    controlsHint: '依订单顺序点击 3 味食材，指针划入金色火候区时立刻按 [Space]/点「颠勺出餐」！',
  },
};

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

export function getLegalReputation(state: GameState): number {
  return clamp(state.legalReputation ?? 15, 0, 100);
}

export function getLegalReputationTier(rep: number): LegalReputationTierInfo {
  const v = clamp(rep, 0, 100);
  if (v >= 65) {
    return {
      value: v,
      label: '金牌口碑',
      color: '#4ade80',
      payMultiplier: 1.35,
      hint: '正道/职场口碑极佳（65+）：合法高阶订单与名流客户全开，基础单价 +35%',
    };
  }
  if (v >= 30) {
    return {
      value: v,
      label: '熟手靠谱',
      color: '#38bdf8',
      payMultiplier: 1.15,
      hint: '圈内口碑稳健（30~64）：解锁高档熟客与精品单，基础单价 +15%',
    };
  }
  return {
    value: v,
    label: '新人起步',
    color: '#94a3b8',
    payMultiplier: 1.0,
    hint: '合法行业口碑（0~29）：多跑正道工单少失误可涨口碑、升单价与解锁高薪单',
  };
}

export function getCareerStageInfo(prog?: CareerProgress | null): CareerStageInfo {
  const lvl = prog?.level ?? 1;
  if (lvl >= 5) {
    return {
      stage: 3,
      label: '高级',
      badgeColor: '#fbbf24',
      payMultiplier: 1.55,
      speedBonus: 1.25,
      nextThresholdText: '已达顶阶大师级',
    };
  }
  if (lvl >= 3) {
    return {
      stage: 2,
      label: '中级',
      badgeColor: '#38bdf8',
      payMultiplier: 1.25,
      speedBonus: 1.12,
      nextThresholdText: `Lv.${lvl}/5 晋升高级`,
    };
  }
  return {
    stage: 1,
    label: '初级',
    badgeColor: '#94a3b8',
    payMultiplier: 1.0,
    speedBonus: 1.0,
    nextThresholdText: `Lv.${lvl}/3 晋升中级`,
  };
}

export function computeMinigameGrade(score: number, caught?: boolean): MinigameGrade {
  if (caught) return 'C';
  if (score >= 82) return 'S';
  if (score >= 58) return 'A';
  if (score >= 35) return 'B';
  return 'C';
}

export function getGradeMultiplier(grade: MinigameGrade): number {
  if (grade === 'S') return 1.5;
  if (grade === 'A') return 1.2;
  if (grade === 'B') return 1.0;
  return 0.45;
}

export function validateMinigameLaunch(
  state: GameState,
  config: GameConfigBundle,
  launch: MinigameLaunchSpec,
): { ok: boolean; reason?: string } {
  if (state.phase !== 'business' && state.phase !== 'action') {
    return { ok: false, reason: '当前阶段不可开启上工挑战' };
  }

  if (launch.partTimeId) {
    const job = config.parttime.find((p) => p.id === launch.partTimeId);
    if (!job) return { ok: false, reason: '未找到该兼职岗位' };
    return checkPartTimeRequirements(state, config, job);
  }

  const cs = getCareerState(state);
  if (state.stats.energy < 1) return { ok: false, reason: '精力不足（需 1 AP）' };

  if (launch.careerId === 'thief' && cs.activeCareer !== 'thief') {
    return { ok: false, reason: '需先激活「神偷门徒」职业（找老贼头拜师）' };
  }
  if (launch.careerId === 'security') {
    if (cs.activeCareer !== 'security') {
      return { ok: false, reason: '需先激活「物业保安」职业' };
    }
    if (
      launch.locationId === 'upscale_residence' &&
      getEffectiveStat(state, config, 'physique') < 12
    ) {
      return { ok: false, reason: '高档小区站岗需体魄 ≥ 12' };
    }
  }
  if (launch.careerId === 'delivery') {
    if (cs.activeCareer !== 'delivery') {
      return { ok: false, reason: '需先激活「城市外卖员」职业' };
    }
    if (
      launch.deliveryZone === 'upscale_residence' &&
      getLegalReputation(state) < 25 &&
      cs.careers.delivery.level < 2
    ) {
      return { ok: false, reason: '高档洋房专送需口碑 ≥ 25 或外卖职业 Lv.2' };
    }
  }
  if (launch.careerId === 'cleaner' && cs.activeCareer !== 'cleaner') {
    return { ok: false, reason: '需先激活「街区保洁员」职业' };
  }
  if (launch.careerId && CAREER_MINIGAME[launch.careerId] && cs.activeCareer !== launch.careerId) {
    const careerName = config.careers.find((c) => c.id === launch.careerId)?.name ?? '对应';
    return { ok: false, reason: `需先激活「${careerName}」职业` };
  }
  return { ok: true };
}

/**
 * Resolve completion (or B-tier Skip) of any of the 9 career/parttime minigames.
 */
export function settleMinigameOutcome(
  state: GameState,
  config: GameConfigBundle,
  launch: MinigameLaunchSpec,
  outcome: MinigamePlayOutcome,
  rng: Rng,
): {
  ok: boolean;
  message: string;
  state: GameState;
  report: MinigameSettlementReport;
  confrontationTrigger?: MinigameConfrontationTrigger;
} {
  const meta = MINIGAME_META[launch.minigameId];
  const skipped = Boolean(outcome.skipped);
  const caught = !skipped && Boolean(outcome.caught);
  const score = skipped ? 50 : clamp(Math.round(outcome.score), 0, 100);
  const grade: MinigameGrade = skipped ? 'B' : computeMinigameGrade(score, caught);
  const gradeMult = getGradeMultiplier(grade);

  const cs = getCareerState(state);
  const stageMod = getEffectiveStressModifiers(state, config);
  const invMods = getInventoryPassiveModifiers(state, config);
  const curRep = getLegalReputation(state);
  const repTier = getLegalReputationTier(curRep);

  let next: GameState = {
    ...state,
    phase: state.phase === 'business' ? 'action' : state.phase,
    statsSummary: {
      ...state.statsSummary,
      actionsTaken: state.statsSummary.actionsTaken + 1,
    },
  };

  // Part-time path
  if (launch.partTimeId) {
    const job = config.parttime.find((p) => p.id === launch.partTimeId);
    if (!job) {
      return {
        ok: false,
        message: '岗位已失效',
        state,
        report: {
          grade: 'C',
          score: 0,
          skipped: false,
          caught: false,
          cashDelta: 0,
          reputationDelta: 0,
          legalReputationDelta: 0,
          heatDelta: 0,
          stressDelta: 0,
          xpGained: 0,
          headline: '岗位已下架',
          subline: '未能结算收益',
        },
      };
    }

    const basePay = calculatePartTimePay(state, job, config);
    const stamCost = Math.ceil(job.staminaCost * stageMod.staminaCostMultiplier);
    const repBonusMult = meta.isGrayscale ? 1 : repTier.payMultiplier;
    const finalPay = Math.max(0, Math.round(basePay * gradeMult * repBonusMult));

    const legalRepDelta = meta.isGrayscale
      ? 0
      : grade === 'S'
        ? 6
        : grade === 'A'
          ? 4
          : grade === 'B'
            ? 2
            : -2;
    const socialRepDelta = grade === 'S' ? 2 : grade === 'A' ? 1 : grade === 'C' ? -1 : 0;
    const heatDelta =
      meta.isGrayscale
        ? Math.round((grade === 'C' ? 7 : 2) * invMods.heatGainMultiplier)
        : 0;
    const stressAdd = job.stressDelta + (grade === 'C' ? 4 : grade === 'S' ? -2 : 0);

    next = {
      ...next,
      cash: Math.max(0, next.cash + finalPay),
      legalReputation: clamp(curRep + legalRepDelta, 0, 100),
      partTimeCountThisTurn: (next.partTimeCountThisTurn ?? 0) + 1,
      partTimeIncomeThisTurn: (next.partTimeIncomeThisTurn ?? 0) + finalPay,
      stats: {
        ...next.stats,
        energy: Math.max(0, next.stats.energy - job.energyCost),
        stamina: clamp(next.stats.stamina - stamCost, 0, next.stats.staminaMax),
        reputation: clamp(next.stats.reputation + socialRepDelta, -100, 100),
        heat: clamp(next.stats.heat + heatDelta, 0, 100),
      },
      statsSummary: {
        ...next.statsSummary,
        totalEarned: next.statsSummary.totalEarned + finalPay,
      },
    };
    next = applyStressDelta(next, config, stressAdd);

    let confrontationTrigger: MinigameConfrontationTrigger | undefined;
    if (launch.minigameId === 'club_bouncer' && (caught || (grade === 'C' && rng.next() < 0.55))) {
      confrontationTrigger = {
        contextKind: 'bouncer_brawl',
        locationId: launch.locationId,
        baseSuspicion: clamp(35 + Math.round(next.stats.heat * 0.5), 30, 82),
        headline: '会所门口闹事升级，巡街警与彪哥围上来盘问！',
      };
    }

    const gradeTag = skipped ? '跳过(B档基准)' : `${grade} 级 (${score}分)`;
    const headline = `${meta.icon} ${meta.title} · ${gradeTag}`;
    const subline = `实发 ${formatMoney(finalPay)}${
      legalRepDelta !== 0 ? ` · 口碑 ${legalRepDelta > 0 ? `+${legalRepDelta}` : legalRepDelta}` : ''
    }${heatDelta > 0 ? ` · 热度 +${heatDelta}` : ''}`;

    next = appendLog(
      next,
      grade === 'C' ? 'risk' : 'income',
      `【${job.name} / ${meta.title} ${gradeTag}】${subline}。`,
    );

    return {
      ok: true,
      message: `${meta.title}（${gradeTag}）：+${formatMoney(finalPay)}`,
      state: next,
      report: {
        grade,
        score,
        skipped,
        caught,
        cashDelta: finalPay,
        reputationDelta: socialRepDelta,
        legalReputationDelta: legalRepDelta,
        heatDelta,
        stressDelta: stressAdd,
        xpGained: 0,
        headline,
        subline,
      },
      confrontationTrigger,
    };
  }

  // Career path
  const careerId: CareerId =
    launch.careerId ??
    (launch.minigameId === 'thief'
      ? 'thief'
      : launch.minigameId === 'security'
        ? 'security'
        : launch.minigameId === 'cleaner'
          ? 'cleaner'
          : 'delivery');

  const stageInfo = getCareerStageInfo(cs.careers[careerId]);
  const stamCost = Math.ceil(10 * stageMod.staminaCostMultiplier);
  let cashDelta = 0;
  let legalRepDelta = 0;
  let socialRepDelta = 0;
  let heatDelta = 0;
  let stressAdd = 3;
  let xpGained = grade === 'S' ? 40 : grade === 'A' ? 30 : grade === 'B' ? 22 : 12;
  let lootLabel: string | undefined;
  let confrontationTrigger: MinigameConfrontationTrigger | undefined;

  if (careerId === 'thief') {
    const isHigh = launch.locationId === 'upscale_residence' || launch.locationId === 'commercial_street';
    const curAlert = cs.theftAlertByZone[launch.locationId] ?? 0;
    const bustedNow = caught || (!skipped && grade === 'C' && rng.next() < (isHigh ? 0.65 : 0.45));

    if (bustedNow) {
      heatDelta = Math.max(4, Math.round(9 * invMods.heatGainMultiplier));
      stressAdd = 8;
      xpGained = 8;
      next = {
        ...next,
        careerState: {
          ...addCareerXp(cs, 'thief', xpGained),
          theftAlertByZone: {
            ...cs.theftAlertByZone,
            [launch.locationId]: clamp(curAlert + 18, 0, 100),
          },
        },
        stats: {
          ...next.stats,
          energy: Math.max(0, next.stats.energy - 1),
          stamina: clamp(next.stats.stamina - stamCost, 0, next.stats.staminaMax),
          heat: clamp(next.stats.heat + heatDelta, 0, 100),
        },
      };
      next = applyStressDelta(next, config, stressAdd);
      confrontationTrigger = {
        contextKind: 'thief_caught',
        locationId: launch.locationId,
        baseSuspicion: clamp(40 + Math.round(next.stats.heat * 0.45) + Math.round(curAlert * 0.2), 35, 88),
        headline: '摸包动作被失主和保安撞了个正着！',
      };
      next = appendLog(next, 'risk', `【指尖潜行失手】在目标区域触发警觉当场被拦住盘问！`);
    } else {
      const greedyMult = outcome.greedyBonus ? 1.45 : 1.0;
      const lootId =
        grade === 'S' || (isHigh && grade !== 'C')
          ? 'stolen_watch'
          : launch.locationId === 'commercial_street'
            ? 'stolen_electronics'
            : 'stolen_cash_pouch';
      const addRes = addItemToInventory(next, config, lootId, 1);
      next = addRes.state;
      const pocketCash = Math.round((isHigh ? 950 : 520) * gradeMult * stageInfo.payMultiplier * greedyMult);
      cashDelta = pocketCash;
      heatDelta = Math.max(2, Math.round((outcome.greedyBonus ? 6 : 3) * invMods.heatGainMultiplier));
      let updatedCs = addCareerXp(cs, 'thief', xpGained);
      updatedCs = {
        ...updatedCs,
        theftAlertByZone: {
          ...updatedCs.theftAlertByZone,
          [launch.locationId]: clamp(curAlert + 10, 0, 100),
        },
      };
      lootLabel = addRes.ok ? addRes.message : '背包已满仅收现金零钱';
      next = {
        ...next,
        cash: next.cash + cashDelta,
        careerState: updatedCs,
        stats: {
          ...next.stats,
          energy: Math.max(0, next.stats.energy - 1),
          stamina: clamp(next.stats.stamina - stamCost, 0, next.stats.staminaMax),
          heat: clamp(next.stats.heat + heatDelta, 0, 100),
        },
        statsSummary: {
          ...next.statsSummary,
          totalEarned: next.statsSummary.totalEarned + cashDelta,
        },
      };
      next = applyStressDelta(next, config, stressAdd);
      next = appendLog(next, 'risk', `【${meta.title} ${grade}级】得手 ${lootLabel} + 散钞 ${formatMoney(cashDelta)}（热度 +${heatDelta}）。`);
    }
  } else if (careerId === 'security') {
    const isUpscale = launch.locationId === 'upscale_residence';
    const basePay = isUpscale ? 6800 : 3600;
    const uniformMult = hasInventoryItem(state, 'security_uniform') ? 1.15 : 1;
    cashDelta = Math.round(basePay * gradeMult * stageInfo.payMultiplier * repTier.payMultiplier * uniformMult * invMods.incomeMultiplier);
    legalRepDelta = grade === 'S' ? 7 : grade === 'A' ? 5 : grade === 'B' ? 3 : -2;
    socialRepDelta = grade === 'S' ? 4 : grade === 'A' ? 2 : grade === 'B' ? 1 : -1;
    stressAdd = grade === 'C' ? 7 : 3;

    next = {
      ...next,
      cash: next.cash + cashDelta,
      legalReputation: clamp(curRep + legalRepDelta, 0, 100),
      careerState: addCareerXp(cs, 'security', xpGained),
      stats: {
        ...next.stats,
        energy: Math.max(0, next.stats.energy - 1),
        stamina: clamp(next.stats.stamina - stamCost, 0, next.stats.staminaMax),
        reputation: clamp(next.stats.reputation + socialRepDelta, -100, 100),
      },
      statsSummary: {
        ...next.statsSummary,
        totalEarned: next.statsSummary.totalEarned + cashDelta,
      },
    };
    next = applyStressDelta(next, config, stressAdd);
    next = appendLog(next, 'income', `【保安${meta.title} ${grade}级】领薪 ${formatMoney(cashDelta)}，口碑 ${legalRepDelta >= 0 ? `+${legalRepDelta}` : legalRepDelta}。`);
  } else if (careerId === 'delivery') {
    const isUpscale = launch.deliveryZone === 'upscale_residence';
    const basePay = isUpscale ? 4600 : 3200;
    const ebikeLvl = state.inventoryState?.ebikeLevel ?? (hasInventoryItem(state, 'ebike_key') ? 1 : 0);
    const ebikeMult = ebikeLvl >= 2 ? 1.65 : ebikeLvl === 1 ? 1.35 : 1;
    const driveMult = 1 + getEffectiveSkillLevel(state, config, 'driving') * 0.08;
    const rainMult = isRainyQuarter(state.seed, state.turn) ? 1.18 : 1;
    const nearMissBonus = (outcome.nearMissCount ?? 0) * 280;
    cashDelta = Math.round(
      basePay * gradeMult * stageInfo.payMultiplier * repTier.payMultiplier * ebikeMult * driveMult * rainMult * invMods.incomeMultiplier,
    ) + nearMissBonus;
    legalRepDelta = grade === 'S' ? 6 : grade === 'A' ? 4 : grade === 'B' ? 2 : -2;
    socialRepDelta = grade === 'S' ? 2 : grade === 'C' ? -1 : 0;
    // Near Miss carries minor traffic heat risk while boosting delivery cash
    heatDelta = (outcome.nearMissCount ?? 0) >= 3 ? 2 : 0;
    stressAdd = (isUpscale ? 5 : 3) + (grade === 'C' ? 4 : 0);

    next = {
      ...next,
      cash: next.cash + cashDelta,
      legalReputation: clamp(curRep + legalRepDelta, 0, 100),
      careerState: addCareerXp(cs, 'delivery', xpGained),
      stats: {
        ...next.stats,
        energy: Math.max(0, next.stats.energy - 1),
        stamina: clamp(next.stats.stamina - stamCost, 0, next.stats.staminaMax),
        reputation: clamp(next.stats.reputation + socialRepDelta, -100, 100),
        heat: clamp(next.stats.heat + heatDelta, 0, 100),
      },
      statsSummary: {
        ...next.statsSummary,
        totalEarned: next.statsSummary.totalEarned + cashDelta,
      },
    };
    next = applyStressDelta(next, config, stressAdd);
    next = appendLog(next, 'income', `【外卖${meta.title} ${grade}级】进账 ${formatMoney(cashDelta)}（口碑 ${legalRepDelta >= 0 ? `+${legalRepDelta}` : legalRepDelta}）。`);
  } else if (CAREER_MINIGAME[careerId]) {
    // 新职业：复用兼职小游戏，但按职业等级/行业口碑结算并累积职业经验
    const def = config.careers.find((c) => c.id === careerId);
    const basePay = def?.basePay ?? 4000;
    const skillKey = NEW_CAREER_SKILL[careerId];
    const skillMult = 1 + (skillKey ? getEffectiveSkillLevel(state, config, skillKey) * 0.1 : 0);
    cashDelta = Math.round(
      basePay * gradeMult * stageInfo.payMultiplier * repTier.payMultiplier * skillMult * invMods.incomeMultiplier,
    );
    const grayscale = meta.isGrayscale;
    legalRepDelta = grayscale
      ? grade === 'S'
        ? 2
        : grade === 'C'
          ? -1
          : 0
      : grade === 'S'
        ? 6
        : grade === 'A'
          ? 4
          : grade === 'B'
            ? 2
            : -2;
    socialRepDelta = grade === 'S' ? 3 : grade === 'C' ? -1 : 0;
    stressAdd = grade === 'C' ? 5 : 3;
    heatDelta = grayscale && grade === 'S' ? 1 : 0;

    next = {
      ...next,
      cash: next.cash + cashDelta,
      legalReputation: clamp(curRep + legalRepDelta, 0, 100),
      careerState: addCareerXp(cs, careerId, xpGained),
      stats: {
        ...next.stats,
        energy: Math.max(0, next.stats.energy - 1),
        stamina: clamp(next.stats.stamina - stamCost, 0, next.stats.staminaMax),
        reputation: clamp(next.stats.reputation + socialRepDelta, -100, 100),
        heat: clamp(next.stats.heat + heatDelta, 0, 100),
      },
      statsSummary: {
        ...next.statsSummary,
        totalEarned: next.statsSummary.totalEarned + cashDelta,
      },
    };
    next = applyStressDelta(next, config, stressAdd);
    next = appendLog(
      next,
      'income',
      `【${def?.name ?? meta.title} · ${meta.title} ${grade}级】进账 ${formatMoney(cashDelta)}，职业经验 +${xpGained}。`,
    );
  } else {
    // cleaner
    const basePay = 2800;
    const craftMult = 1 + getEffectiveSkillLevel(state, config, 'craft') * 0.08;
    cashDelta = Math.round(basePay * gradeMult * stageInfo.payMultiplier * repTier.payMultiplier * craftMult * invMods.incomeMultiplier);
    legalRepDelta = grade === 'S' ? 6 : grade === 'A' ? 4 : grade === 'B' ? 2 : -1;
    stressAdd = grade === 'C' ? 5 : 2;
    if (grade === 'S' || (grade === 'A' && rng.next() < 0.45)) {
      const addRes = addItemToInventory(next, config, rng.next() < 0.35 ? 'found_old_phone' : 'trash_plastic', 1);
      next = addRes.state;
      lootLabel = addRes.message;
    }
    next = {
      ...next,
      cash: next.cash + cashDelta,
      legalReputation: clamp(curRep + legalRepDelta, 0, 100),
      careerState: addCareerXp(cs, 'cleaner', xpGained),
      stats: {
        ...next.stats,
        energy: Math.max(0, next.stats.energy - 1),
        stamina: clamp(next.stats.stamina - stamCost, 0, next.stats.staminaMax),
      },
      statsSummary: {
        ...next.statsSummary,
        totalEarned: next.statsSummary.totalEarned + cashDelta,
      },
    };
    next = applyStressDelta(next, config, stressAdd);
    next = appendLog(next, 'income', `【保洁${meta.title} ${grade}级】进账 ${formatMoney(cashDelta)}${lootLabel ? `，顺带捡到 ${lootLabel}` : ''}。`);
  }

  const gradeTag = skipped ? '跳过(B档基准)' : `${grade} 级 (${score}分)`;
  const headline = confrontationTrigger ? '🚨 当场翻车撞个正着！' : `${meta.icon} ${meta.title} · ${gradeTag}`;
  const subline = confrontationTrigger
    ? confrontationTrigger.headline
    : `进账 ${formatMoney(cashDelta)}${lootLabel ? ` · 物品 ${lootLabel}` : ''}${
        legalRepDelta !== 0 ? ` · 口碑 ${legalRepDelta > 0 ? `+${legalRepDelta}` : legalRepDelta}` : ''
      }${heatDelta > 0 ? ` · 热度 +${heatDelta}` : ''}`;

  return {
    ok: true,
    message: confrontationTrigger ? confrontationTrigger.headline : `${meta.title}（${gradeTag}）：+${formatMoney(cashDelta)}`,
    state: next,
    report: {
      grade,
      score,
      skipped,
      caught: Boolean(confrontationTrigger),
      cashDelta,
      reputationDelta: socialRepDelta,
      legalReputationDelta: legalRepDelta,
      heatDelta,
      stressDelta: stressAdd,
      xpGained,
      lootLabel,
      headline,
      subline,
    },
    confrontationTrigger,
  };
}
