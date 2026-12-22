import type { GameConfigBundle, GameState } from '../types/game';

export interface AggregatedTalentModifiers {
  quarterlyLivingCostDelta: number;
  incomeMultiplier: number;
  costMultiplier: number;
  skillGainMultiplier: number;
  reputationGainMultiplier: number;
  heatGainMultiplier: number;
  staminaRecoveryDelta: number;
  luckVolatility: number;
}

export function getTalentModifiers(
  state: Pick<GameState, 'talentIds'>,
  config: GameConfigBundle,
): AggregatedTalentModifiers {
  const result: AggregatedTalentModifiers = {
    quarterlyLivingCostDelta: 0,
    incomeMultiplier: 1,
    costMultiplier: 1,
    skillGainMultiplier: 1,
    reputationGainMultiplier: 1,
    heatGainMultiplier: 1,
    staminaRecoveryDelta: 0,
    luckVolatility: 0,
  };

  const talentMap = new Map(config.talents.map((t) => [t.id, t]));
  for (const id of state.talentIds) {
    const t = talentMap.get(id);
    if (!t) continue;
    const e = t.effects;
    if (e.quarterlyLivingCostDelta) result.quarterlyLivingCostDelta += e.quarterlyLivingCostDelta;
    if (e.incomeMultiplier) result.incomeMultiplier *= e.incomeMultiplier;
    if (e.costMultiplier) result.costMultiplier *= e.costMultiplier;
    if (e.skillGainMultiplier) result.skillGainMultiplier *= e.skillGainMultiplier;
    if (e.reputationGainMultiplier) result.reputationGainMultiplier *= e.reputationGainMultiplier;
    if (e.heatGainMultiplier) result.heatGainMultiplier *= e.heatGainMultiplier;
    if (e.staminaRecoveryDelta) result.staminaRecoveryDelta += e.staminaRecoveryDelta;
    if (e.luckVolatility) result.luckVolatility += e.luckVolatility;
  }

  return result;
}
