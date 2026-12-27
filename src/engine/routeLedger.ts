import type { GameState, RouteLedgerEntry } from '../types/game';

/**
 * 路线经营账本（GameState.routeLedger）。
 * - income：毛收入累计，退赔 / 罚没不冲减；
 * - quarters：实际经营季度数；
 * - exitTurn：收手回合。收手之后一旦又有新进账，收手自动作废。
 */
export const ROUTE_EXIT_FLAGS: Record<string, string> = {
  black_tech_ops: 'black_tech_exit',
};

export function getRouteLedgerEntry(state: GameState, routeId: string): RouteLedgerEntry | undefined {
  return state.routeLedger?.[routeId];
}

/** 当前在营，或账本里有记录（曾经经营过）。 */
export function hasRouteHistory(state: GameState, routeId: string): boolean {
  return (
    state.businesses.some((b) => b.routeId === routeId) || state.routeLedger?.[routeId] !== undefined
  );
}

function setEntry(
  state: GameState,
  routeId: string,
  patch: Partial<RouteLedgerEntry>,
): GameState {
  const prev = state.routeLedger?.[routeId] ?? { income: 0, quarters: 0 };
  return {
    ...state,
    routeLedger: { ...(state.routeLedger ?? {}), [routeId]: { ...prev, ...patch } },
  };
}

export function recordRouteIncome(
  state: GameState,
  routeId: string,
  amount: number,
  turn: number,
): GameState {
  if (amount <= 0) return state;
  const prev = state.routeLedger?.[routeId] ?? { income: 0, quarters: 0 };
  let next = setEntry(state, routeId, {
    income: prev.income + Math.round(amount),
    lastIncomeTurn: turn,
  });
  // 收手之后又有新进账 → 收手作废（「满 1 季未再接单」不成立）
  if (prev.exitTurn !== undefined && turn > prev.exitTurn) next = clearRouteExit(next, routeId);
  return next;
}

export function recordRouteQuarter(state: GameState, routeId: string, _turn: number): GameState {
  const prev = state.routeLedger?.[routeId] ?? { income: 0, quarters: 0 };
  return setEntry(state, routeId, { quarters: prev.quarters + 1 });
}

export function markRouteExit(state: GameState, routeId: string, turn: number): GameState {
  let next = setEntry(state, routeId, { exitTurn: turn });
  const flag = ROUTE_EXIT_FLAGS[routeId];
  if (flag && !next.flags.includes(flag)) next = { ...next, flags: [...next.flags, flag] };
  return next;
}

export function clearRouteExit(state: GameState, routeId: string): GameState {
  const prev = state.routeLedger?.[routeId];
  if (!prev) return state;
  const { exitTurn: _drop, ...rest } = prev;
  const ledger = { ...(state.routeLedger ?? {}), [routeId]: rest };
  const flag = ROUTE_EXIT_FLAGS[routeId];
  const flags = flag ? state.flags.filter((f) => f !== flag) : state.flags;
  return { ...state, routeLedger: ledger, flags };
}

/** 已收手，且之后满 quarters 个季度没有新的该路线进账。 */
export function isRouteExitSettled(state: GameState, routeId: string, quarters = 1): boolean {
  const entry = state.routeLedger?.[routeId];
  if (!entry || entry.exitTurn === undefined) return false;
  if (state.turn < entry.exitTurn + quarters) return false;
  return entry.lastIncomeTurn === undefined || entry.lastIncomeTurn <= entry.exitTurn;
}
