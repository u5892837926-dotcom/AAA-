import type { EndingCondition, EndingDef, GameConfigBundle, GameState } from '../types/game';
import { getNetWorth } from './formatters';
import { getStressHealthState } from './stressEngine';
import { getNpcFavorability } from './npcEngine';
import { getZhouBranch } from './blackTechEngine';
import { getRouteLedgerEntry, hasRouteHistory, isRouteExitSettled } from './routeLedger';

export function matchesEndingCondition(state: GameState, ending: EndingDef): boolean {
  return matchesCondition(state, ending.condition);
}

export function matchesCondition(state: GameState, c: EndingCondition): boolean {
  const netWorth = getNetWorth(state);

  if (c.minNetWorth !== undefined && netWorth < c.minNetWorth) return false;
  if (c.maxNetWorth !== undefined && netWorth > c.maxNetWorth) return false;
  if (c.minNetWorthWithFlag && state.flags.includes(c.minNetWorthWithFlag.flag) && netWorth < c.minNetWorthWithFlag.amount)
    return false;
  if (c.minReputation !== undefined && state.stats.reputation < c.minReputation) return false;
  if (c.maxReputation !== undefined && state.stats.reputation > c.maxReputation) return false;
  if (c.minHeat !== undefined && state.stats.heat < c.minHeat) return false;
  if (c.maxHeat !== undefined && state.stats.heat > c.maxHeat) return false;
  if (c.minTurn !== undefined && state.turn < c.minTurn) return false;

  if (c.requiredFlags && !c.requiredFlags.every((f) => state.flags.includes(f))) {
    return false;
  }
  if (c.excludedFlags && c.excludedFlags.some((f) => state.flags.includes(f))) {
    return false;
  }
  if (
    c.requiredRouteCategories &&
    !c.requiredRouteCategories.some((cat) => state.businesses.some((b) => b.category === cat))
  ) {
    return false;
  }
  if (
    c.requiredRouteIds &&
    !c.requiredRouteIds.some((id) => state.businesses.some((b) => b.routeId === id))
  ) {
    return false;
  }
  if (c.excludedRouteIds && c.excludedRouteIds.some((id) => state.businesses.some((b) => b.routeId === id)))
    return false;
  if (c.routeHistoryIds && !c.routeHistoryIds.some((id) => hasRouteHistory(state, id))) return false;

  if (c.minRouteIncome) {
    const entry = getRouteLedgerEntry(state, c.minRouteIncome.routeId);
    if ((entry?.income ?? 0) < c.minRouteIncome.amount) return false;
  }
  if (c.minRouteQuarters) {
    const entry = getRouteLedgerEntry(state, c.minRouteQuarters.routeId);
    if ((entry?.quarters ?? 0) < c.minRouteQuarters.quarters) return false;
  }
  if (c.minQuartersSinceRouteExit && !isRouteExitSettled(state, c.minQuartersSinceRouteExit.routeId, c.minQuartersSinceRouteExit.quarters))
    return false;

  if (c.minNpcFavor && getNpcFavorability(state, c.minNpcFavor.npcId) < c.minNpcFavor.value) return false;
  if (c.maxNpcFavor && getNpcFavorability(state, c.maxNpcFavor.npcId) > c.maxNpcFavor.value) return false;
  if (c.zhouBranchIn) {
    const branch = getZhouBranch(state);
    if (!branch || !c.zhouBranchIn.includes(branch)) return false;
  }
  if (c.anyOf && !c.anyOf.some((sub) => matchesCondition(state, sub))) return false;
  return true;
}

export function checkMidgameEnding(
  state: GameState,
  config: GameConfigBundle,
): EndingDef | null {
  if (state.endingId) {
    return config.endings.find((e) => e.id === state.endingId) ?? null;
  }
  const midgame = config.endings
    .filter((e) => e.triggerType === 'midgame')
    .sort((a, b) => (b.condition.priority ?? 0) - (a.condition.priority ?? 0));

  for (const ending of midgame) {
    if (matchesEndingCondition(state, ending)) {
      return ending;
    }
  }
  return null;
}

export function resolveRetirementEnding(
  state: GameState,
  config: GameConfigBundle,
): EndingDef {
  const candidates = config.endings
    .filter((e) => e.triggerType === 'retirement')
    .sort((a, b) => (b.condition.priority ?? 0) - (a.condition.priority ?? 0));

  for (const ending of candidates) {
    if (matchesEndingCondition(state, ending)) {
      return ending;
    }
  }
  return candidates[candidates.length - 1] ?? config.endings[0];
}

export function isHealthyRetirement(state: GameState): boolean {
  const sh = getStressHealthState(state);
  return (
    state.stats.stress <= 45 &&
    state.stats.stamina >= 60 &&
    sh.stdStatus === 'none' &&
    !state.flags.includes('ended_suicide') &&
    !state.flags.includes('ended_illness')
  );
}
