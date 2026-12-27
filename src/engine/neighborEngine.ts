import {
  NEIGHBOR_FOLLOWUP_COPY,
  NEIGHBOR_IDS,
  NEIGHBOR_PROFILES,
  type NeighborFavorTier,
} from '../data/neighbors';
import type { GameConfigBundle, GameState, NeighborFollowupId, NeighborId, NeighborState } from '../types/game';
import type { ResidentialVisualNeighbor } from '../street/streetBridge';
import { completeDayOneGoal } from './dayOneGoals';
import { clamp, formatMoney, getAgeAndQuarter } from './formatters';
import { getRngFromState } from './gameLoop';
import { addItemToInventory } from './inventoryEngine';
import { getNpcFavorability } from './npcEngine';
import type { Rng } from './rng';
import { applyStressDelta } from './stressEngine';

export interface NeighborActionResult {
  ok: boolean;
  message: string;
  state: GameState;
}

export function ensureNeighborState(state: GameState): NeighborState {
  const existing = state.neighborState;
  return {
    met: existing?.met ? { ...existing.met } : {},
    eventsDone: Array.isArray(existing?.eventsDone) ? [...existing.eventsDone] : [],
    pendingFollowups: Array.isArray(existing?.pendingFollowups) ? [...existing.pendingFollowups] : [],
    maDebtYuan: existing?.maDebtYuan ?? 0,
    talkedTurn: existing?.talkedTurn ? { ...existing.talkedTurn } : {},
  };
}

export function getNeighborFavorTier(favor: number): NeighborFavorTier {
  if (favor <= 29) return 'low';
  if (favor <= 69) return 'mid';
  return 'high';
}

export function getNeighborFavorLabel(favor: number): string {
  const tier = getNeighborFavorTier(favor);
  return tier === 'high' ? '亲近' : tier === 'mid' ? '熟络' : '生分';
}

/** Active neighborhood NPCs based on city clock minute (0..1439) and rain. */
export function getActiveNeighborsAt(clockMinutes: number, rain = false): ResidentialVisualNeighbor[] {
  const m = ((clockMinutes % 1440) + 1440) % 1440;
  const result: ResidentialVisualNeighbor[] = [];
  for (const id of NEIGHBOR_IDS) {
    const profile = NEIGHBOR_PROFILES[id];
    const slot = profile.schedules.find((s) => m >= s.startMin && m < s.endMin);
    if (!slot) continue;
    const useRain = rain && slot.rainPos;
    result.push({
      id,
      name: profile.name,
      activity: useRain ? slot.rainPos!.activity : slot.activity,
      x: useRain ? slot.rainPos!.x : slot.x,
      y: useRain ? slot.rainPos!.y : slot.y,
      facing: slot.facing,
    });
  }
  return result;
}

function appendNeighborLog(
  state: GameState,
  kind: 'info' | 'income' | 'risk',
  text: string,
): GameState {
  const { label } = getAgeAndQuarter(state.turn, state.maxTurns);
  return {
    ...state,
    logs: [
      {
        id: `nb_${state.turn}_${state.logs.length}_${Math.random().toString(36).slice(2, 6)}`,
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

function setFavor(state: GameState, npcId: string, delta: number): GameState {
  const nextVal = clamp(getNpcFavorability(state, npcId) + delta, 0, 100);
  return {
    ...state,
    npcFavorability: { ...(state.npcFavorability ?? {}), [npcId]: nextVal },
  };
}

export function getNeighborDialogue(state: GameState, id: NeighborId, rng?: Rng): string {
  if (id === 'neighbor_mei' && getActiveNeighborsAt(state.clockMinutes ?? 510)
      .some(n => n.id === id && n.activity === '巷口接娃')) {
    return '「我来接闺女放学。车棚那头拐弯看不见人，你也慢点儿走。」';
  }
  const tier = getNeighborFavorTier(getNpcFavorability(state, id));
  const pool = NEIGHBOR_PROFILES[id].dialogue[tier];
  const r = rng ?? getRngFromState(state);
  return pool[r.int(0, pool.length - 1)];
}

export function getNeighborCrossoverQuote(
  state: GameState,
  id: NeighborId,
): { speaker: '陈姐' | '老周'; line: string } | null {
  const profile = NEIGHBOR_PROFILES[id];
  const favor = getNpcFavorability(state, id);
  const arcMet =
    profile.crossover.speakerId === 'landlord'
      ? state.chenArc?.metTurn !== undefined
      : state.zhouArc?.metTurn !== undefined;
  if (favor >= 70 || arcMet) {
    return { speaker: profile.crossover.speaker, line: profile.crossover.line };
  }
  return null;
}

export function talkToNeighbor(
  state: GameState,
  id: NeighborId,
  rng?: Rng,
): NeighborActionResult {
  const ns = ensureNeighborState(state);
  const profile = NEIGHBOR_PROFILES[id];
  const line = getNeighborDialogue(state, id, rng);
  const firstThisTurn = ns.talkedTurn[id] !== state.turn;

  let next: GameState = {
    ...state,
    neighborState: {
      ...ns,
      met: { ...ns.met, [id]: true },
      talkedTurn: { ...ns.talkedTurn, [id]: state.turn },
    },
  };
  if (firstThisTurn) next = setFavor(next, id, 2);
  const dayOne = completeDayOneGoal(next, 'met');
  next = dayOne.state;
  const msg = `${profile.name}：${line}${firstThisTurn ? '（好感 +2）' : ''}`;
  next = appendNeighborLog(next, 'info', msg);
  return { ok: true, message: msg, state: next };
}

export function resolveNeighborEventChoice(
  state: GameState,
  config: GameConfigBundle,
  neighborId: NeighborId,
  eventId: string,
  choiceId: string,
): NeighborActionResult {
  const ns = ensureNeighborState(state);
  if (ns.eventsDone.includes(eventId)) {
    return { ok: false, message: '这件事已经处理过了。', state };
  }
  const profile = NEIGHBOR_PROFILES[neighborId];
  const ev = profile.events.find((e) => e.id === eventId);
  const choice = ev?.choices.find((c) => c.id === choiceId);
  if (!ev || !choice) {
    return { ok: false, message: '选项不存在。', state };
  }
  if (choice.cashDelta && choice.cashDelta < 0 && state.cash < Math.abs(choice.cashDelta)) {
    return { ok: false, message: `现金不足（需 ${formatMoney(Math.abs(choice.cashDelta))}）`, state };
  }
  if (
    choice.staminaDelta &&
    choice.staminaDelta < 0 &&
    state.stats.stamina < Math.abs(choice.staminaDelta)
  ) {
    return { ok: false, message: `体力不足（需 ${Math.abs(choice.staminaDelta)}）`, state };
  }

  let next: GameState = {
    ...state,
    cash: state.cash + (choice.cashDelta ?? 0),
    stats: {
      ...state.stats,
      stamina: clamp(state.stats.stamina + (choice.staminaDelta ?? 0), 0, state.stats.staminaMax),
    },
  };
  if (choice.stressDelta) next = applyStressDelta(next, config, choice.stressDelta);
  next = setFavor(next, neighborId, choice.favorDelta);
  if (choice.crossFavor) next = setFavor(next, choice.crossFavor.npcId, choice.crossFavor.delta);

  const postFavor = getNpcFavorability(next, neighborId);
  const pending = [...ns.pendingFollowups];
  if (choice.queueFollowup && !pending.includes(choice.queueFollowup)) {
    pending.push(choice.queueFollowup);
  }
  if (
    choice.conditionalFollowup &&
    postFavor >= choice.conditionalFollowup.minFavor &&
    !pending.includes(choice.conditionalFollowup.id)
  ) {
    pending.push(choice.conditionalFollowup.id);
  }

  next = {
    ...next,
    neighborState: {
      ...ns,
      met: { ...ns.met, [neighborId]: true },
      eventsDone: [...ns.eventsDone, eventId],
      pendingFollowups: pending,
      maDebtYuan: ns.maDebtYuan + (choice.maDebtYuan ?? 0),
    },
  };
  const dayOne = completeDayOneGoal(next, 'met');
  next = dayOne.state;
  const msg = `【${profile.name} · ${ev.title}】${choice.resultText}`;
  next = appendNeighborLog(next, 'info', msg);
  return { ok: true, message: msg, state: next };
}

export function claimNeighborFollowup(
  state: GameState,
  config: GameConfigBundle,
  followupId: NeighborFollowupId,
): NeighborActionResult {
  const ns = ensureNeighborState(state);
  if (!ns.pendingFollowups.includes(followupId)) {
    return { ok: false, message: '暂无待处理的后续。', state };
  }
  const copy = NEIGHBOR_FOLLOWUP_COPY[followupId];
  let next: GameState = { ...state };
  let message = copy.message;

  if (followupId === 'mei_radish') {
    const added = addItemToInventory(next, config, 'soy_sauce', 1);
    if (added.ok) next = added.state;
    next = {
      ...next,
      stats: { ...next.stats, stamina: clamp(next.stats.stamina + 6, 0, next.stats.staminaMax) },
    };
    next = applyStressDelta(next, config, -3);
  } else if (followupId === 'mei_mungbean') {
    next = {
      ...next,
      stats: { ...next.stats, stamina: clamp(next.stats.stamina + 10, 0, next.stats.staminaMax) },
    };
    next = applyStressDelta(next, config, -6);
  } else if (followupId === 'ma_repay_soy') {
    const debt = ns.maDebtYuan || 8;
    if (next.cash < debt) {
      return { ok: false, message: `需准备 ${formatMoney(debt)} 补交酱油钱。`, state };
    }
    next = { ...next, cash: next.cash - debt };
    if (getNpcFavorability(next, 'neighbor_ma') >= 30) {
      const bonus = addItemToInventory(next, config, 'grocery_pack', 1);
      if (bonus.ok) next = bonus.state;
      next = applyStressDelta(next, config, -2);
      message = '次日补钱，马叔顺手往袋里塞两颗鸡蛋，说“搭头，不要钱”。';
    }
  }

  next = {
    ...next,
    neighborState: {
      ...ns,
      pendingFollowups: ns.pendingFollowups.filter((f) => f !== followupId),
      maDebtYuan: followupId === 'ma_repay_soy' ? 0 : ns.maDebtYuan,
    },
  };
  next = appendNeighborLog(next, 'info', message);
  return { ok: true, message, state: next };
}
