import type {
  GameConfigBundle,
  GameState,
  StressHealthState,
  StressStageDef,
} from '../types/game';
import { clamp, getAgeAndQuarter } from './formatters';
import { getInventoryPassiveModifiers } from './itemModifiers';
import type { Rng } from './rng';
import { getDifficultyModifiers } from './settings';

export const DEFAULT_STRESS_HEALTH_STATE: StressHealthState = {
  breakdownStreak: 0,
  therapyProgress: 0,
  therapyClearDebuffTurns: 0,
  specialServiceCount: 0,
  stdStatus: 'none',
  stdLatentTurns: 0,
  stdDiagnosed: false,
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

export function getStressHealthState(state: GameState): StressHealthState {
  return state.stressState ?? { ...DEFAULT_STRESS_HEALTH_STATE };
}

export function getRawStressStage(stress: number, config: GameConfigBundle): StressStageDef {
  const s = clamp(stress, 0, 100);
  return (
    config.stress.stages.find((st) => s >= st.min && s <= st.max) ??
    config.stress.stages[1]
  );
}

/**
 * 获取当前生效的压力阶段（若心理治疗已消除焦虑/抑郁 debuff，则保留显示但免除惩罚）。
 */
export function getEffectiveStressModifiers(
  state: GameState,
  config: GameConfigBundle,
): StressStageDef & { debuffSuppressed: boolean } {
  const raw = getRawStressStage(state.stats.stress, config);
  const sh = getStressHealthState(state);
  const suppressed =
    sh.therapyClearDebuffTurns > 0 &&
    (raw.id === 'anxious' || raw.id === 'depressed');

  if (!suppressed) {
    return { ...raw, debuffSuppressed: false };
  }
  return {
    ...raw,
    energyMaxDelta: 0,
    staminaCostMultiplier: 1,
    businessIncomeMultiplier: 1,
    bedriddenChance: 0,
    debuffSuppressed: true,
    hint: `${raw.hint}（心理治疗生效中：阶段惩罚已消除）`,
  };
}

export function getEffectiveEnergyMax(state: GameState, config: GameConfigBundle): number {
  const eff = getEffectiveStressModifiers(state, config);
  return clamp(state.stats.energyMax + eff.energyMaxDelta, 1, 6);
}

export function computeStaminaMax(state: GameState, config: GameConfigBundle): number {
  const baseCap = state.talentIds.includes('easy_weight_gain') ? 90 : 100;
  const invMods = getInventoryPassiveModifiers(state, config);
  const effectivePhysique = clamp(state.stats.physique + invMods.statsBonus.physique, 0, 100);
  const physiqueBonus = Math.max(0, effectivePhysique - 10);
  const itemStaminaBonus = invMods.statsBonus.stamina;
  const sh = getStressHealthState(state);
  const bedBonus = state.homeState
    ? state.homeState.bedLevel === 3
      ? 12
      : state.homeState.bedLevel === 2
        ? 5
        : 0
    : 0;
  const stdPenalty =
    sh.stdStatus === 'active' ? config.stress.disease.stdActiveStaminaCapPenalty : 0;
  return clamp(baseCap + physiqueBonus + itemStaminaBonus + bedBonus - stdPenalty, 45, 130);
}

export function applyStressDelta(
  state: GameState,
  config: GameConfigBundle,
  rawDelta: number,
): GameState {
  if (rawDelta === 0) return state;
  let delta = rawDelta;
  if (delta > 0) {
    const diffMult = getDifficultyModifiers(state.difficulty ?? 'normal').stressGainMultiplier;
    delta = delta * diffMult;
    if (state.stats.physique >= config.stress.highPhysiqueThreshold) {
      delta = delta * config.stress.highPhysiqueStressGainMultiplier;
    }
    delta = Math.max(1, Math.round(delta));
  }
  const nextStress = clamp(Math.round(state.stats.stress + delta), 0, 100);
  const sh = getStressHealthState(state);
  const nextSh: StressHealthState =
    nextStress < config.stress.breakdownThreshold
      ? { ...sh, breakdownStreak: 0 }
      : sh;

  return {
    ...state,
    stats: {
      ...state.stats,
      stress: nextStress,
    },
    stressState: nextSh,
  };
}

export function getSpecialServiceRiskPreview(
  state: GameState,
  config: GameConfigBundle,
  withProtection: boolean,
): { cost: number; stdChance: number; hivChance: number; count: number } {
  const d = config.stress.disease;
  const sh = getStressHealthState(state);
  const count = sh.specialServiceCount;
  const protMult = withProtection ? 0.5 : 1;

  const invMods = getInventoryPassiveModifiers(state, config);
  const rawCost = withProtection
    ? Math.round(d.specialCost * (1 + d.specialProtectionExtraRate))
    : d.specialCost;
  const cost = invMods.hasClubMembership ? Math.round(rawCost * 0.8) : rawCost;

  const stdRaw = Math.min(d.stdMaxChance, d.stdBaseChance + count * d.stdPerCountIncrement);
  const stdChance = clamp(stdRaw * protMult, 0.005, 0.25);

  const hivBase = d.hivBaseChance + count * d.hivPerCountIncrement;
  const hivMult = sh.stdStatus === 'active' ? d.hivActiveStdMultiplier : 1;
  const hivChance = clamp(hivBase * hivMult * protMult, 0.001, 0.25);

  return { cost, stdChance, hivChance, count };
}

export function getStdCureCost(state: GameState, config: GameConfigBundle): number {
  const d = config.stress.disease;
  const sh = getStressHealthState(state);
  if (sh.stdStatus === 'latent') return d.stdCureCostEarly;
  return Math.min(15000, d.stdCureCostActiveBase + sh.specialServiceCount * 400);
}

export function settleStressAndDiseaseForQuarter(
  state: GameState,
  config: GameConfigBundle,
  rng: Rng,
): GameState {
  const sc = config.stress;
  let sh = getStressHealthState(state);

  // 1. Stress sources
  let delta = -sc.naturalDecayPerQuarter;
  const hasGray = state.businesses.some((b) => b.category === 'gray');
  const hasIllegal = state.businesses.some((b) => b.category === 'illegal');
  const lossCount = state.businesses.filter((b) => b.lastQuarterNet < 0).length;

  if (hasGray) delta += sc.grayBusinessStressPerQuarter;
  if (hasIllegal) delta += sc.illegalBusinessStressPerQuarter;
  if (state.debt > 0 || state.cash < 0) delta += sc.debtStressPerQuarter;
  if (state.stats.heat >= 60) delta += sc.policeWatchStressPerQuarter;
  if (lossCount > 0) delta += lossCount * sc.lossBusinessStressPerQuarter;
  if (sh.stdStatus === 'active') delta += sc.disease.stdActiveStressPerQuarter;

  let next = applyStressDelta(state, config, delta);
  const actualStressDelta = next.stats.stress - state.stats.stress;

  // 2. Latent STD progression
  sh = getStressHealthState(next);
  let nextFlags = [...next.flags];
  if (sh.stdStatus === 'latent') {
    if (sh.stdLatentTurns <= 1) {
      sh = {
        ...sh,
        stdStatus: 'active',
        stdLatentTurns: 0,
        stdDiagnosed: true,
      };
      nextFlags = nextFlags.filter((f) => f !== 'std_latent_unchecked');
      next = { ...next, stressState: sh, flags: nextFlags };
      next = {
        ...next,
        stats: {
          ...next.stats,
          staminaMax: computeStaminaMax(next, config),
        },
      };
      next = {
        ...next,
        stats: {
          ...next.stats,
          stamina: Math.min(next.stats.stamina, next.stats.staminaMax),
        },
      };
      next = appendLog(
        next,
        'risk',
        '之前忽视的身体不适全面发作！体力上限下降 20%，每季压力持续攀升，请尽早去中心医院治疗！',
      );
    } else {
      sh = { ...sh, stdLatentTurns: sh.stdLatentTurns - 1 };
      next = { ...next, stressState: sh };
    }
  }

  // 3. Therapy debuff clear countdown
  sh = getStressHealthState(next);
  if (sh.therapyClearDebuffTurns > 0) {
    sh = { ...sh, therapyClearDebuffTurns: sh.therapyClearDebuffTurns - 1 };
    next = { ...next, stressState: sh };
  }

  // 4. Breakdown streak evaluation (if still >= 96 and not treated)
  sh = getStressHealthState(next);
  const treatedThisTurn = next.flags.includes('breakdown_treated_this_turn');
  if (next.stats.stress >= sc.breakdownThreshold && !treatedThisTurn) {
    const nextStreak = sh.breakdownStreak + 1;
    sh = { ...sh, breakdownStreak: nextStreak };
    next = { ...next, stressState: sh };
    if (nextStreak >= sc.breakdownMaxStreak) {
      if (!nextFlags.includes('ended_suicide')) nextFlags.push('ended_suicide');
      next = {
        ...next,
        flags: nextFlags,
        phase: 'ended',
        endingId: 'ending_suicide',
      };
      next = appendLog(
        next,
        'ending',
        '连续两个季度处于精神崩溃边缘且未得到有效救治，灯火在寂静中熄灭……',
      );
    }
  } else if (next.stats.stress < sc.breakdownThreshold || treatedThisTurn) {
    sh = { ...sh, breakdownStreak: 0 };
    next = {
      ...next,
      stressState: sh,
      flags: next.flags.filter((f) => f !== 'breakdown_crisis'),
    };
  }

  // Randomize small latent hint check if rng is used
  if (sh.stdStatus === 'latent' && !next.flags.includes('std_latent_unchecked') && rng.next() < 0.7) {
    next = {
      ...next,
      flags: [...next.flags, 'std_latent_unchecked'],
    };
  }

  next = {
    ...next,
    lastQuarterSummary: {
      ...next.lastQuarterSummary,
      stressDelta: actualStressDelta,
    },
  };

  return next;
}
