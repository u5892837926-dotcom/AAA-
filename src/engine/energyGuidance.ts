import type { GameConfigBundle, GameState } from '../types/game';
import { ensureHomeState, getHomeAccessStatus, HOME_MAX_ENERGY_SLEEPS } from './homeEngine';
import { addItemToInventory, drinkLimitReached, hasInventoryItem } from './inventoryEngine';
import { isShopOpenAt } from './cityClock';
import { PART_TIME_LIMIT } from './parttimeEngine';

export function energyGuidance(state: GameState, config: GameConfigBundle) {
  const exhausted = state.stats.energy <= 0;
  const shiftsFull = (state.partTimeCountThisTurn ?? 0) >= PART_TIME_LIMIT;
  const items = exhausted ? config.items.filter(item =>
    (item.effects?.energyDelta ?? 0) > 0 && hasInventoryItem(state, item.id) &&
    !drinkLimitReached(state, item.id)) : [];
  const sleeps = exhausted && getHomeAccessStatus(state).allowed
    ? Math.max(0, HOME_MAX_ENERGY_SLEEPS - (ensureHomeState(state).sleepsThisTurn ?? 0))
    : 0;
  const coffee = config.items.find(item => item.id === 'coffee');
  const canBuy = exhausted && coffee && coffee.price > 0 && coffee.price <= state.cash &&
    !hasInventoryItem(state, coffee.id) && isShopOpenAt('camellia_cafe', state.clockMinutes ?? 510) &&
    addItemToInventory(state, config, coffee.id).ok;
  return { exhausted, shiftsFull, items, sleeps, coffee: canBuy ? coffee : undefined };
}
