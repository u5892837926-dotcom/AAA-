import { playStreetQuarter } from '../../tests/playStreetQuarter';
import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { GameConfigBundle, GameState } from '../types/game';
import { getCareerState } from './careerEngine';
import { addItemToInventory, getInventoryState, hasInventoryItem } from './inventoryEngine';
import {
  LIU_DEPUTY_COST,
  LIU_NPC_ID,
  LIU_POACH_COST,
  ensureLiuArc,
  getLiuArcOverview,
  getLiuShopModifiers,
} from './liuArcEngine';
import { getNpcFavorability } from './npcEngine';
import { migrateSaveState } from './storage';
import {
  chooseStreetLiuBranch,
  chooseStreetWangBranch,
  clearStreetLiuUnread,
  executeStreetShopAction,
  getStreetShopActions,
  loadOrCreateStreetSession,
  persistStreetState,
  resetStreetSession,
  sendStreetLiuGift,
} from './streetSession';
import { ensureWangArc, getWangShopModifiers } from './wangArcEngine';

function loadConfig(): GameConfigBundle {
  const dir = path.resolve(process.cwd(), 'public/data');
  const read = (name: string) => JSON.parse(fs.readFileSync(path.join(dir, `${name}.json`), 'utf8'));
  return {
    origins: read('origins'),
    talents: read('talents'),
    skills: read('skills'),
    routes: read('routes'),
    trends: read('trends'),
    npcs: read('npcs'),
    events: read('events'),
    endings: read('endings'),
    locations: read('locations'),
    parttime: read('parttime'),
    stress: read('stress'),
    items: read('items'),
    careers: read('careers'),
    roads: {
      business: read('roads_business'),
      living: read('roads_living'),
    },
    interiors: read('interiors'),
  };
}

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
  };
}

async function reachLiuOpportunityReady(config: GameConfigBundle): Promise<GameState> {
  let state = await resetStreetSession(config);
  // Shift 1: meets both Wang and Liu
  const s1 = executeStreetShopAction(state, config, 'camellia_cafe', 'cafe_parttime');
  expect(s1.ok).toBe(true);
  state = s1.state;
  expect(ensureLiuArc(state).stage).toBe('acquainted');
  expect(state.flags).toContain('liu_met');

  // Shift 2 + route drill raises shifts >= 2 and favorability >= 45
  const s2 = executeStreetShopAction(state, config, 'qinghe_store', 'store_porter');
  expect(s2.ok).toBe(true);
  state = s2.state;

  const drill = executeStreetShopAction(state, config, 'nanfeng_florist', 'liu_route_drill');
  expect(drill.ok).toBe(true);
  state = drill.state;
  expect(getNpcFavorability(state, LIU_NPC_ID)).toBeGreaterThanOrEqual(45);

  // Advance quarter to unlock cross-quarter opportunity
  const adv = playStreetQuarter(state, config);
  expect(ensureLiuArc(adv.state).stage).toBe('opportunity_ready');
  expect(adv.state.flags).toContain('liu_opportunity_unlocked');
  expect(ensureLiuArc(adv.state).unreadNotice).toBeTruthy();
  return adv.state;
}

describe('liuArcEngine multi-quarter loop (reusing npcArcCore)', () => {
  const config = loadConfig();

  beforeEach(() => {
    vi.stubGlobal('localStorage', createMemoryStorage());
  });

  it('unlocks opportunity only after street work, favorability, and crossing a quarter, and clears unread notice', async () => {
    const ready = await reachLiuOpportunityReady(config);
    const overview = getLiuArcOverview(ready, config);
    expect(overview.npcId).toBe(LIU_NPC_ID);
    expect(overview.stage).toBe('opportunity_ready');
    expect(overview.workShiftsCount).toBeGreaterThanOrEqual(2);
    expect(overview.favorability).toBeGreaterThanOrEqual(45);
    expect(overview.memoryNotes.length).toBeGreaterThanOrEqual(2);

    const cleared = clearStreetLiuUnread(ready);
    expect(ensureLiuArc(cleared).unreadNotice).toBeNull();
  });

  it('branch A (deputy): grants/upgrades ebike_key, boosts cafe & dispatch, pays Q1/Q2 commissions, and persists', async () => {
    const ready = await reachLiuOpportunityReady(config);
    const cashBefore = ready.cash;
    const chosen = chooseStreetLiuBranch(ready, config, 'deputy');
    expect(chosen.ok).toBe(true);
    expect(chosen.state.cash).toBe(cashBefore - LIU_DEPUTY_COST);
    expect(chosen.state.flags).toContain('liu_branch_deputy');
    expect(hasInventoryItem(chosen.state, 'ebike_key')).toBe(true);
    expect(getInventoryState(chosen.state).ebikeLevel).toBe(1);

    const mods = getLiuShopModifiers(chosen.state);
    expect(mods.cafeExpressMultiplier).toBe(1.2);
    expect(mods.deputyDispatchMultiplier).toBe(1.35);

    const cafeActions = getStreetShopActions(chosen.state, config, 'camellia_cafe');
    expect(cafeActions[0].detail).toContain('站点外带 +20%');

    // Deputy dispatch auto-unlocks delivery and pays +35%
    const disp = executeStreetShopAction(chosen.state, config, 'nanfeng_florist', 'liu_deputy_dispatch');
    expect(disp.ok).toBe(true);
    expect(disp.cashDelta).toBeGreaterThan(0);
    expect(getCareerState(disp.state).careers.delivery.unlocked).toBe(true);

    // Station rest area works
    const rest = executeStreetShopAction(disp.state, config, 'nanfeng_florist', 'liu_station_rest');
    expect(rest.ok).toBe(true);
    expect(rest.cashDelta).toBe(-120);

    // Q1 & Q2 commissions + Q2 milestone
    const repBeforeQ1 = rest.state.stats.reputation;
    const q1 = playStreetQuarter(rest.state, config);
    expect(ensureLiuArc(q1.state).quartersSinceDecision).toBe(1);
    expect(ensureLiuArc(q1.state).totalCommissionsEarned).toBeGreaterThanOrEqual(1600);

    const q2 = playStreetQuarter(q1.state, config);
    expect(ensureLiuArc(q2.state).quartersSinceDecision).toBe(2);
    expect(ensureLiuArc(q2.state).followupMilestoneDone).toBe(true);
    expect(ensureLiuArc(q2.state).totalCommissionsEarned).toBeGreaterThanOrEqual(4000);
    expect(q2.state.stats.reputation).toBeGreaterThanOrEqual(repBeforeQ1);

    // Upgrading an already-owned ebike_key raises ebikeLevel to 2
    const withBike = addItemToInventory(ready, config, 'ebike_key', 1);
    expect(withBike.ok).toBe(true);
    const upgraded = chooseStreetLiuBranch(withBike.state, config, 'deputy');
    expect(upgraded.ok).toBe(true);
    expect(getInventoryState(upgraded.state).ebikeLevel).toBe(2);

    // Save & reload persistence
    await persistStreetState(q2.state);
    const reloaded = await loadOrCreateStreetSession(config);
    expect(reloaded.loadedFromSave).toBe(true);
    expect(ensureLiuArc(reloaded.state).stage).toBe('resolved_deputy');
    expect(ensureLiuArc(reloaded.state).totalCommissionsEarned).toBe(
      ensureLiuArc(q2.state).totalCommissionsEarned,
    );
    expect(getInventoryState(reloaded.state).ebikeLevel).toBe(1);
  });

  it('branch B (freelance): grants driving+1, 20% delivery bonus, 85% supply discount, half-price dispatch, and Q1 bonus', async () => {
    const ready = await reachLiuOpportunityReady(config);
    const driveBefore = ready.skills.driving ?? 0;
    const chosen = chooseStreetLiuBranch(ready, config, 'freelance');
    expect(chosen.ok).toBe(true);
    expect(chosen.state.skills.driving).toBe(driveBefore + 1);
    expect(chosen.state.flags).toContain('liu_branch_freelance');

    const mods = getLiuShopModifiers(chosen.state);
    expect(mods.deliveryPayMultiplier).toBe(1.2);
    expect(mods.storeSupplyDiscount).toBe(0.85);
    expect(mods.dispatchCost).toBe(300);

    // Energy drink & med kit get 85折 discount; tea gift box stays full price
    const energyDef = config.items.find((i) => i.id === 'energy_drink')!;
    const teaDef = config.items.find((i) => i.id === 'tea_gift_box')!;
    const energyBuy = executeStreetShopAction(chosen.state, config, 'qinghe_store', 'store_buy_energy');
    expect(energyBuy.ok).toBe(true);
    expect(energyBuy.cashDelta).toBe(-Math.round(energyDef.price * 0.85));

    const teaBuy = executeStreetShopAction(energyBuy.state, config, 'qinghe_store', 'store_buy_tea');
    expect(teaBuy.ok).toBe(true);
    expect(teaBuy.cashDelta).toBe(-teaDef.price);

    // Half-price dispatch lesson (¥300 instead of ¥600)
    const disp = executeStreetShopAction(teaBuy.state, config, 'nanfeng_florist', 'liu_dispatch');
    expect(disp.ok).toBe(true);
    expect(disp.cashDelta).toBe(-300);

    // Free peak tip unlocked
    const tip = executeStreetShopAction(disp.state, config, 'nanfeng_florist', 'liu_peak_tip');
    expect(tip.ok).toBe(true);

    // Q1 referral bonus
    const q1 = playStreetQuarter(tip.state, config);
    expect(ensureLiuArc(q1.state).followupMilestoneDone).toBe(true);
    expect(ensureLiuArc(q1.state).totalCommissionsEarned).toBe(1100);

    // Save & reload persistence
    await persistStreetState(q1.state);
    const reloaded = await loadOrCreateStreetSession(config);
    expect(ensureLiuArc(reloaded.state).stage).toBe('resolved_freelance');
    expect(getLiuShopModifiers(reloaded.state).deliveryPayMultiplier).toBe(1.2);
    expect(getLiuShopModifiers(reloaded.state).storeSupplyDiscount).toBe(0.85);
  });

  it('branch C (poach_route): blocks platform delivery & gifts, unlocks private run, applies 2-quarter crackdown, and persists', async () => {
    const ready = await reachLiuOpportunityReady(config);
    const cashBefore = ready.cash;
    const heatBefore = ready.stats.heat;
    const chosen = chooseStreetLiuBranch(ready, config, 'poach_route');
    expect(chosen.ok).toBe(true);
    expect(chosen.state.cash).toBe(cashBefore - LIU_POACH_COST);
    expect(chosen.state.stats.heat).toBe(heatBefore + 10);
    expect(chosen.state.flags).toContain('liu_branch_poach');
    expect(getLiuShopModifiers(chosen.state).platformDeliveryBlocked).toBe(true);
    expect(getLiuShopModifiers(chosen.state).liuBlocked).toBe(true);

    // Delivery action disabled in florist UI and blocked on execution
    const floristActions = getStreetShopActions(chosen.state, config, 'nanfeng_florist');
    const delivAction = floristActions.find((a) => a.id === 'florist_delivery_run')!;
    expect(delivAction.disabled).toBe(true);
    expect(delivAction.disabledReason).toContain('封杀');

    const delivExec = executeStreetShopAction(chosen.state, config, 'nanfeng_florist', 'florist_delivery_run');
    expect(delivExec.ok).toBe(false);

    // Gifts blocked
    const giftRes = sendStreetLiuGift(chosen.state, config);
    expect(giftRes.ok).toBe(false);

    // Private run works with elevated pay and heat
    const heatBeforeRun = chosen.state.stats.heat;
    const priv = executeStreetShopAction(chosen.state, config, 'nanfeng_florist', 'liu_private_run');
    expect(priv.ok).toBe(true);
    expect(priv.cashDelta).toBeGreaterThanOrEqual(4640);
    expect(priv.state.stats.heat).toBe(heatBeforeRun + 4);

    // 2 quarters of crackdown penalties; stays permanently blacklisted after
    const q1 = playStreetQuarter(priv.state, config);
    expect(ensureLiuArc(q1.state).crackdownPenaltyCount).toBe(1);
    const q2 = playStreetQuarter(q1.state, config);
    expect(ensureLiuArc(q2.state).crackdownPenaltyCount).toBe(2);
    expect(ensureLiuArc(q2.state).followupMilestoneDone).toBe(true);
    const q3 = playStreetQuarter(q2.state, config);
    expect(ensureLiuArc(q3.state).crackdownPenaltyCount).toBe(2);
    expect(getLiuShopModifiers(q3.state).platformDeliveryBlocked).toBe(true);

    // Save & reload persistence
    await persistStreetState(q3.state);
    const reloaded = await loadOrCreateStreetSession(config);
    expect(ensureLiuArc(reloaded.state).stage).toBe('resolved_poach_route');
    expect(getLiuShopModifiers(reloaded.state).liuBlocked).toBe(true);
    expect(getLiuShopModifiers(reloaded.state).platformDeliveryBlocked).toBe(true);
  });

  it('migrates legacy saves without liuArc cleanly to unmet', async () => {
    const fresh = await resetStreetSession(config);
    const legacy: GameState = { ...fresh };
    delete legacy.liuArc;
    const migrated = migrateSaveState(legacy, config);
    expect(ensureLiuArc(migrated).stage).toBe('unmet');
    expect(getLiuShopModifiers(migrated).platformDeliveryBlocked).toBe(false);
  });

  it('supports Wang (partner) + Liu (freelance) coexistence with stacked bonuses and independent settlements', async () => {
    let state = await reachLiuOpportunityReady(config);
    // Also bring Wang to opportunity_ready on the same save
    const prep = executeStreetShopAction(state, config, 'rihe_bakery', 'wang_help_prep');
    expect(prep.ok).toBe(true);
    state = prep.state;
    const adv = playStreetQuarter(state, config);
    state = adv.state;
    expect(ensureWangArc(state).stage).toBe('opportunity_ready');
    expect(ensureLiuArc(state).stage).toBe('opportunity_ready');

    // Ensure sufficient cash for Wang partner investment
    state = { ...state, cash: Math.max(state.cash, 5000) };

    const wangChosen = chooseStreetWangBranch(state, config, 'partner');
    expect(wangChosen.ok).toBe(true);
    const bothChosen = chooseStreetLiuBranch(wangChosen.state, config, 'freelance');
    expect(bothChosen.ok).toBe(true);

    expect(getWangShopModifiers(bothChosen.state).deliveryPayMultiplier).toBe(1.25);
    expect(getLiuShopModifiers(bothChosen.state).deliveryPayMultiplier).toBe(1.2);

    // Florist UI shows stacked ×1.50 delivery reward
    const floristActions = getStreetShopActions(bothChosen.state, config, 'nanfeng_florist');
    const delivAction = floristActions.find((a) => a.id === 'florist_delivery_run')!;
    expect(delivAction.rewardTag).toContain('×1.50');

    // Advance one quarter: both arcs settle independently
    const q1 = playStreetQuarter(bothChosen.state, config);
    expect(ensureWangArc(q1.state).quartersSinceDecision).toBe(1);
    expect(ensureWangArc(q1.state).totalDividendsEarned).toBeGreaterThanOrEqual(1800);
    expect(ensureLiuArc(q1.state).quartersSinceDecision).toBe(1);
    expect(ensureLiuArc(q1.state).totalCommissionsEarned).toBe(1100);

    // Save & reload preserves both arcs
    await persistStreetState(q1.state);
    const reloaded = await loadOrCreateStreetSession(config);
    expect(ensureWangArc(reloaded.state).stage).toBe('resolved_partner');
    expect(ensureLiuArc(reloaded.state).stage).toBe('resolved_freelance');
    expect(ensureWangArc(reloaded.state).totalDividendsEarned).toBe(
      ensureWangArc(q1.state).totalDividendsEarned,
    );
    expect(ensureLiuArc(reloaded.state).totalCommissionsEarned).toBe(1100);
  });
});
