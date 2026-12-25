import type { GameConfigBundle, GameState, NpcArcBaseState } from '../types/game';
import { clamp, getAgeAndQuarter } from './formatters';
import { hasInventoryItem } from './inventoryEngine';
import { getNpcFavorability, getNpcFavorabilityTier } from './npcEngine';
import { sendContactGift } from './phoneEngine';

export interface NpcArcOverview<TStage extends string = string, TBranch extends string = string> {
  npcId: string;
  npcTitle: string;
  stage: TStage;
  stageLabel: string;
  npcStatusLabel: string;
  branch?: TBranch;
  favorability: number;
  favorLabel: string;
  favorColor: string;
  workShiftsCount: number;
  requiredShifts: number;
  requiredFavor: number;
  unlockHint: string;
  unreadNotice: string | null;
  totalEarned: number;
  quartersSinceDecision: number;
  penaltyCount: number;
  blocked: boolean;
  activeEffects: string[];
  memoryNotes: string[];
}

export interface NpcArcWorkSpec<TArc extends NpcArcBaseState<any>> {
  npcId: string;
  metFlag: string;
  initialFavor: number;
  favorGain: number;
  requiredShifts: number;
  metNote: (turn: number, workLabel: string) => string;
  metNotice: string;
  milestoneNote: (turn: number, workLabel: string, nextFavor: number) => string;
  getArc: (state: GameState) => TArc;
  setArc: (state: GameState, arc: TArc) => GameState;
}

export interface NpcArcUnlockSpec<TArc extends NpcArcBaseState<any>> {
  npcId: string;
  requiredShifts: number;
  requiredFavor: number;
  opportunityFlag: string;
  opportunityStage: TArc['stage'];
  opportunityNotice: string;
  opportunityNote: (turn: number) => string;
  getArc: (state: GameState) => TArc;
  setArc: (state: GameState, arc: TArc) => GameState;
}

export interface NpcArcGiftSpec<TArc extends NpcArcBaseState<any>> {
  npcId: string;
  blockedMessage: string;
  isBlocked: (arc: TArc) => boolean;
  note: (turn: number, giftLabel: string) => string;
  getArc: (state: GameState) => TArc;
  setArc: (state: GameState, arc: TArc) => GameState;
}

export interface NpcArcOverviewSpec<
  TStage extends string,
  TBranch extends string,
> {
  npcId: string;
  npcTitle: string;
  arc: NpcArcBaseState<TBranch>;
  stage: TStage;
  stageMeta: Record<TStage, { stageLabel: string; npcStatusLabel: string }>;
  requiredShifts: number;
  requiredFavor: number;
  unlockHint: string;
  totalEarned: number;
  penaltyCount: number;
  blocked: boolean;
  activeEffects: string[];
}

export function appendArcLog(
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

export function addArcFlag(flags: string[], flag: string): string[] {
  return flags.includes(flag) ? flags : [...flags, flag];
}

export function pushArcMemory(notes: string[], note: string, limit = 12): string[] {
  const trimmed = notes.filter((n) => n !== note);
  return [note, ...trimmed].slice(0, limit);
}

export function setArcNpcFavor(state: GameState, npcId: string, nextFavor: number): GameState {
  return {
    ...state,
    npcFavorability: {
      ...(state.npcFavorability ?? {}),
      [npcId]: clamp(Math.round(nextFavor), 0, 100),
    },
  };
}

export function adjustArcNpcFavor(state: GameState, npcId: string, delta: number): GameState {
  const cur = getNpcFavorability(state, npcId);
  return setArcNpcFavor(state, npcId, cur + delta);
}

export function createDefaultArcBase<TBranch extends string = string>(
  unmetStage: string,
): NpcArcBaseState<TBranch> {
  return {
    stage: unmetStage,
    workShiftsCount: 0,
    quartersSinceDecision: 0,
    unreadNotice: null,
    memoryNotes: [],
  };
}

export function normalizeArcBase<TBranch extends string = string>(
  existing: Partial<NpcArcBaseState<TBranch>> | undefined,
  unmetStage: string,
): NpcArcBaseState<TBranch> {
  if (!existing) return createDefaultArcBase<TBranch>(unmetStage);
  return {
    stage: existing.stage ?? unmetStage,
    workShiftsCount: existing.workShiftsCount ?? 0,
    metTurn: existing.metTurn,
    opportunityTurn: existing.opportunityTurn,
    decisionTurn: existing.decisionTurn,
    branch: existing.branch,
    quartersSinceDecision: existing.quartersSinceDecision ?? 0,
    followupMilestoneDone: existing.followupMilestoneDone,
    unreadNotice: existing.unreadNotice ?? null,
    memoryNotes: Array.isArray(existing.memoryNotes) ? existing.memoryNotes : [],
  };
}

export function recordArcWorkProgress<TArc extends NpcArcBaseState<any>>(
  state: GameState,
  workLabel: string,
  spec: NpcArcWorkSpec<TArc>,
): { state: GameState; notice: string | null } {
  const arc = spec.getArc(state);
  const nextShifts = arc.workShiftsCount + 1;

  if (arc.stage === 'unmet') {
    const curFav = getNpcFavorability(state, spec.npcId);
    const note = spec.metNote(state.turn, workLabel);
    let next = setArcNpcFavor(state, spec.npcId, Math.max(curFav, spec.initialFavor));
    next = {
      ...next,
      flags: addArcFlag(next.flags, spec.metFlag),
    };
    next = spec.setArc(next, {
      ...arc,
      stage: 'acquainted',
      workShiftsCount: nextShifts,
      metTurn: state.turn,
      unreadNotice: spec.metNotice,
      memoryNotes: pushArcMemory(arc.memoryNotes, note),
    });
    next = appendArcLog(next, 'event', note);
    return { state: next, notice: spec.metNotice };
  }

  if (arc.stage === 'acquainted') {
    const nextFav = clamp(getNpcFavorability(state, spec.npcId) + spec.favorGain, 0, 100);
    const memoryNotes =
      nextShifts === spec.requiredShifts
        ? pushArcMemory(
            arc.memoryNotes,
            spec.milestoneNote(state.turn, workLabel, nextFav),
          )
        : arc.memoryNotes;
    let next = setArcNpcFavor(state, spec.npcId, nextFav);
    next = spec.setArc(next, {
      ...arc,
      workShiftsCount: nextShifts,
      memoryNotes,
    });
    return { state: next, notice: null };
  }

  return {
    state: spec.setArc(state, {
      ...arc,
      workShiftsCount: nextShifts,
    }),
    notice: null,
  };
}

export function tryUnlockArcOpportunity<TArc extends NpcArcBaseState<any>>(
  state: GameState,
  spec: NpcArcUnlockSpec<TArc>,
): { state: GameState; notice: string | null } {
  const arc = spec.getArc(state);
  if (arc.stage !== 'acquainted') {
    return { state, notice: null };
  }
  const fav = getNpcFavorability(state, spec.npcId);
  const metTurn = arc.metTurn ?? 1;
  if (
    arc.workShiftsCount >= spec.requiredShifts &&
    fav >= spec.requiredFavor &&
    state.turn >= metTurn + 1
  ) {
    let next: GameState = {
      ...state,
      flags: addArcFlag(state.flags, spec.opportunityFlag),
    };
    next = spec.setArc(next, {
      ...arc,
      stage: spec.opportunityStage,
      opportunityTurn: state.turn,
      unreadNotice: spec.opportunityNotice,
      memoryNotes: pushArcMemory(arc.memoryNotes, spec.opportunityNote(state.turn)),
    });
    next = appendArcLog(next, 'event', spec.opportunityNotice);
    return { state: next, notice: spec.opportunityNotice };
  }
  return { state, notice: null };
}

export function sendArcPhoneGift<TArc extends NpcArcBaseState<any>>(
  state: GameState,
  config: GameConfigBundle,
  spec: NpcArcGiftSpec<TArc>,
): { ok: boolean; message: string; state: GameState } {
  const arc = spec.getArc(state);
  if (spec.isBlocked(arc)) {
    return { ok: false, message: spec.blockedMessage, state };
  }
  const hasTea = hasInventoryItem(state, 'tea_gift_box');
  const mode = hasTea ? 'tea_gift_box' : 'redpacket';
  const res = sendContactGift(state, config, spec.npcId, mode);
  if (!res.ok) {
    return res;
  }
  const giftLabel = hasTea ? '茶叶礼盒' : '¥300 红包';
  const updatedArc = spec.getArc(res.state);
  return {
    ok: true,
    message: res.message,
    state: spec.setArc(res.state, {
      ...updatedArc,
      memoryNotes: pushArcMemory(arc.memoryNotes, spec.note(state.turn, giftLabel)),
    }),
  };
}

export function clearArcUnreadNotice<TArc extends NpcArcBaseState<any>>(
  state: GameState,
  getRawArc: (state: GameState) => TArc | undefined,
  setArc: (state: GameState, arc: TArc) => GameState,
): GameState {
  const raw = getRawArc(state);
  if (!raw?.unreadNotice) return state;
  return setArc(state, {
    ...raw,
    unreadNotice: null,
  });
}

export function buildNpcArcOverview<
  TStage extends string,
  TBranch extends string,
>(
  state: GameState,
  spec: NpcArcOverviewSpec<TStage, TBranch>,
): NpcArcOverview<TStage, TBranch> {
  const fav = getNpcFavorability(state, spec.npcId);
  const tier = getNpcFavorabilityTier(fav);
  const meta = spec.stageMeta[spec.stage];
  return {
    npcId: spec.npcId,
    npcTitle: spec.npcTitle,
    stage: spec.stage,
    stageLabel: meta.stageLabel,
    npcStatusLabel: meta.npcStatusLabel,
    branch: spec.arc.branch,
    favorability: fav,
    favorLabel: tier.label,
    favorColor: tier.color,
    workShiftsCount: spec.arc.workShiftsCount,
    requiredShifts: spec.requiredShifts,
    requiredFavor: spec.requiredFavor,
    unlockHint: spec.unlockHint,
    unreadNotice: spec.arc.unreadNotice ?? null,
    totalEarned: spec.totalEarned,
    quartersSinceDecision: spec.arc.quartersSinceDecision,
    penaltyCount: spec.penaltyCount,
    blocked: spec.blocked,
    activeEffects: spec.activeEffects,
    memoryNotes: spec.arc.memoryNotes,
  };
}
