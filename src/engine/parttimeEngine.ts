import type {
  GameConfigBundle,
  GameState,
  PartTimeDef,
  SkillKey,
  StatKey,
} from '../types/game';
import { clamp, formatMoney, getAgeAndQuarter } from './formatters';
import {
  getEffectiveSkills,
  getEffectiveStats,
  getInventoryPassiveModifiers,
} from './itemModifiers';
import type { Rng } from './rng';
import {
  applyStressDelta,
  computeStaminaMax,
  getEffectiveStressModifiers,
} from './stressEngine';

export interface PartTimeResult {
  ok: boolean;
  message: string;
  state: GameState;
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

export const PART_TIME_LIMIT = 2;

export function checkPartTimeRequirements(
  state: GameState,
  config: GameConfigBundle,
  job: PartTimeDef,
): { ok: boolean; reason?: string } {
  const count = state.partTimeCountThisTurn ?? 0;
  if (count >= PART_TIME_LIMIT) {
    return { ok: false, reason: '本季兼职已达上限（2/2）' };
  }
  if (state.stats.energy < job.energyCost) {
    return { ok: false, reason: `精力不足（需 ${job.energyCost} AP）` };
  }
  const skillMap = new Map(config.skills.map((s) => [s.id, s.name]));
  const statLabels: Record<StatKey, string> = {
    stamina: '体力',
    intelligence: '智力',
    charm: '魅力',
    luck: '运气',
    physique: '体魄',
  };

  const effSkills = getEffectiveSkills(state, config);
  const effStats = getEffectiveStats(state, config);

  if (job.requirements?.minSkills) {
    for (const [k, v] of Object.entries(job.requirements.minSkills)) {
      if ((effSkills[k as SkillKey] ?? 0) < (v ?? 0)) {
        const label = skillMap.get(k as SkillKey) ?? k;
        return { ok: false, reason: `需${label} Lv.${v}` };
      }
    }
  }
  if (job.requirements?.minStats) {
    for (const [k, v] of Object.entries(job.requirements.minStats)) {
      if ((effStats[k as StatKey] ?? 0) < (v ?? 0)) {
        const label = statLabels[k as StatKey] ?? k;
        return { ok: false, reason: `需${label} ≥ ${v}` };
      }
    }
  }
  return { ok: true };
}

export function calculatePartTimePay(
  state: GameState,
  job: PartTimeDef,
  config?: GameConfigBundle,
): number {
  const invMods = getInventoryPassiveModifiers(state, config);
  const effSkills = getEffectiveSkills(state, config);
  const effStats = getEffectiveStats(state, config);
  if (!job.scaling) return Math.round(job.basePay * invMods.incomeMultiplier);
  const val =
    job.scaling.type === 'skill'
      ? (effSkills[job.scaling.key as SkillKey] ?? 0)
      : (effStats[job.scaling.key as StatKey] ?? 0);
  return Math.round(
    job.basePay * (1 + val * job.scaling.perPointMultiplier) * invMods.incomeMultiplier,
  );
}

export function performPartTimeJob(
  state: GameState,
  config: GameConfigBundle,
  jobId: string,
  rng: Rng,
): PartTimeResult {
  if (state.phase !== 'business' && state.phase !== 'action') {
    return { ok: false, message: '仅可在经营或行动阶段接兼职', state };
  }
  const job = config.parttime.find((p) => p.id === jobId);
  if (!job) return { ok: false, message: '未找到该兼职岗位', state };

  const check = checkPartTimeRequirements(state, config, job);
  if (!check.ok) {
    return { ok: false, message: check.reason ?? '条件不足', state };
  }

  const stage = getEffectiveStressModifiers(state, config);
  const staminaCost = Math.ceil(job.staminaCost * stage.staminaCostMultiplier);
  const pay = calculatePartTimePay(state, job, config);

  let next: GameState = {
    ...state,
    phase: 'action',
    cash: state.cash + pay,
    partTimeCountThisTurn: (state.partTimeCountThisTurn ?? 0) + 1,
    partTimeIncomeThisTurn: (state.partTimeIncomeThisTurn ?? 0) + pay,
    stats: {
      ...state.stats,
      energy: state.stats.energy - job.energyCost,
      stamina: clamp(state.stats.stamina - staminaCost, 0, state.stats.staminaMax),
    },
    statsSummary: {
      ...state.statsSummary,
      actionsTaken: state.statsSummary.actionsTaken + 1,
      totalEarned: state.statsSummary.totalEarned + pay,
    },
  };

  next = applyStressDelta(next, config, job.stressDelta);

  // Roll optional part-time event
  let eventNote = '';
  for (const evt of job.events) {
    if (rng.next() < evt.probability) {
      eventNote = `｜突发：${evt.summary}`;
      if (evt.cashDelta) {
        next.cash += evt.cashDelta;
        next.partTimeIncomeThisTurn = (next.partTimeIncomeThisTurn ?? 0) + evt.cashDelta;
        next.statsSummary.totalEarned += Math.max(0, evt.cashDelta);
      }
      if (evt.staminaDelta) {
        next.stats.stamina = clamp(
          next.stats.stamina + evt.staminaDelta,
          0,
          next.stats.staminaMax,
        );
      }
      if (evt.stressDelta) next = applyStressDelta(next, config, evt.stressDelta);
      if (evt.reputationDelta) {
        next.stats.reputation = clamp(
          next.stats.reputation + evt.reputationDelta,
          -100,
          100,
        );
      }
      if (evt.heatDelta) {
        next.stats.heat = clamp(next.stats.heat + evt.heatDelta, 0, 100);
      }
      if (evt.statsDelta) {
        for (const [k, v] of Object.entries(evt.statsDelta)) {
          const sk = k as StatKey;
          next.stats[sk] = clamp((next.stats[sk] ?? 0) + (v ?? 0), 0, 100);
        }
        next.stats.staminaMax = computeStaminaMax(next, config);
      }
      if (evt.skillsDelta) {
        for (const [k, v] of Object.entries(evt.skillsDelta)) {
          const sk = k as SkillKey;
          next.skills[sk] = clamp((next.skills[sk] ?? 0) + (v ?? 0), 0, 10);
        }
      }
      if (evt.setFlags?.length) {
        const flags = [...next.flags];
        for (const f of evt.setFlags) {
          if (!flags.includes(f)) flags.push(f);
        }
        next.flags = flags;
      }
      break;
    }
  }

  next = appendLog(
    next,
    'income',
    `兼职「${job.name}」结算进账 ${formatMoney(next.cash - state.cash)}${eventNote}`,
  );
  return {
    ok: true,
    message: `兼职「${job.name}」进账 ${formatMoney(next.cash - state.cash)}${eventNote ? '（触发小事件）' : ''}`,
    state: next,
  };
}
