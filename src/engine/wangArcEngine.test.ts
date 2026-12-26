import { playStreetQuarter } from '../../tests/playStreetQuarter';
import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { GameConfigBundle, GameState } from '../types/game';
import { getNpcFavorability } from './npcEngine';
import { migrateSaveState } from './storage';
import {
  chooseStreetWangBranch,
  executeStreetShopAction,
  getStreetShopActions,
  loadOrCreateStreetSession,
  persistStreetState,
  resetStreetSession,
  sendStreetWangGift,
} from './streetSession';
import {
  WANG_NPC_ID,
  WANG_PARTNER_COST,
  WANG_POACH_COST,
  ensureWangArc,
  getWangArcOverview,
  getWangShopModifiers,
} from './wangArcEngine';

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

async function reachOpportunityReady(config: GameConfigBundle): Promise<GameState> {
  let state = await resetStreetSession(config);
  // Shift 1: meets Auntie Wang
  const s1 = executeStreetShopAction(state, config, 'camellia_cafe', 'cafe_parttime');
  expect(s1.ok).toBe(true);
  state = s1.state;
  expect(ensureWangArc(state).stage).toBe('acquainted');
  expect(state.flags).toContain('wang_met');

  // Shift 2 + help prep raises shifts >= 2 and favorability >= 45
  const s2 = executeStreetShopAction(state, config, 'qinghe_store', 'store_porter');
  expect(s2.ok).toBe(true);
  state = s2.state;

  const prep = executeStreetShopAction(state, config, 'rihe_bakery', 'wang_help_prep');
  expect(prep.ok).toBe(true);
  state = prep.state;
  expect(getNpcFavorability(state, WANG_NPC_ID)).toBeGreaterThanOrEqual(45);

  // Advance quarter to unlock cross-quarter opportunity
  const adv = playStreetQuarter(state, config);
  expect(ensureWangArc(adv.state).stage).toBe('opportunity_ready');
  expect(adv.state.flags).toContain('wang_opportunity_unlocked');
  expect(ensureWangArc(adv.state).unreadNotice).toBeTruthy();
  return adv.state;
}

describe('wangArcEngine multi-quarter loop', () => {
  const config = loadConfig();

  beforeEach(() => {
    vi.stubGlobal('localStorage', createMemoryStorage());
  });

  it('unlocks opportunity only after earning work, building favorability, and crossing a quarter', async () => {
    const ready = await reachOpportunityReady(config);
    const overview = getWangArcOverview(ready, config);
    expect(overview.stage).toBe('opportunity_ready');
    expect(overview.workShiftsCount).toBeGreaterThanOrEqual(2);
    expect(overview.favorability).toBeGreaterThanOrEqual(45);
    expect(overview.memoryNotes.length).toBeGreaterThanOrEqual(2);
  });

  it('branch A (partner): pays dividends across quarters, boosts bakery/delivery, unlocks half-price soup, and persists', async () => {
    const ready = await reachOpportunityReady(config);
    const cashBefore = ready.cash;
    const chosen = chooseStreetWangBranch(ready, config, 'partner');
    expect(chosen.ok).toBe(true);
    expect(chosen.state.cash).toBe(cashBefore - WANG_PARTNER_COST);
    expect(chosen.state.flags).toContain('wang_branch_partner');

    const mods = getWangShopModifiers(chosen.state);
    expect(mods.partnerSoupDiscount).toBe(true);
    expect(mods.deliveryPayMultiplier).toBe(1.25);
    expect(mods.partnerPrepMultiplier).toBe(1.3);

    const bakeryActions = getStreetShopActions(chosen.state, config, 'rihe_bakery');
    expect(bakeryActions.some((a) => a.id === 'bakery_partner_shift')).toBe(true);
    expect(bakeryActions.some((a) => a.id === 'wang_partner_supper')).toBe(true);

    // Quarter 1 dividend
    const q1 = playStreetQuarter(chosen.state, config);
    expect(ensureWangArc(q1.state).quartersSinceDecision).toBe(1);
    expect(ensureWangArc(q1.state).totalDividendsEarned).toBeGreaterThanOrEqual(1800);

    // Quarter 2 dividend milestone upgrade
    const q2 = playStreetQuarter(q1.state, config);
    expect(ensureWangArc(q2.state).quartersSinceDecision).toBe(2);
    expect(ensureWangArc(q2.state).followupMilestoneDone).toBe(true);
    expect(ensureWangArc(q2.state).totalDividendsEarned).toBeGreaterThanOrEqual(4400);

    // Save & reload persistence
    await persistStreetState(q2.state);
    const reloaded = await loadOrCreateStreetSession(config);
    expect(reloaded.loadedFromSave).toBe(true);
    expect(ensureWangArc(reloaded.state).stage).toBe('resolved_partner');
    expect(ensureWangArc(reloaded.state).totalDividendsEarned).toBe(
      ensureWangArc(q2.state).totalDividendsEarned,
    );
    expect(getWangShopModifiers(reloaded.state).deliveryPayMultiplier).toBe(1.25);
  });

  it('branch B (decline): grants craft+1, 15% part-time bonus, 80% book study discount, tip, and referral bonus', async () => {
    const ready = await reachOpportunityReady(config);
    const craftBefore = ready.skills.craft ?? 0;
    const chosen = chooseStreetWangBranch(ready, config, 'decline');
    expect(chosen.ok).toBe(true);
    expect(chosen.state.skills.craft).toBe(craftBefore + 1);
    expect(chosen.state.flags).toContain('wang_branch_decline');

    const mods = getWangShopModifiers(chosen.state);
    expect(mods.partTimePayMultiplier).toBe(1.15);
    expect(mods.bookStudyDiscount).toBe(0.8);

    // Bookstore displays 80% discounted price
    const bookActions = getStreetShopActions(chosen.state, config, 'dongqiao_books');
    expect(bookActions[0].detail).toContain('8折');

    // Free market tip unlocked
    const tip = executeStreetShopAction(chosen.state, config, 'rihe_bakery', 'wang_market_tip');
    expect(tip.ok).toBe(true);

    // Q1 referral bonus
    const q1 = playStreetQuarter(tip.state, config);
    expect(ensureWangArc(q1.state).followupMilestoneDone).toBe(true);
    expect(ensureWangArc(q1.state).totalDividendsEarned).toBe(1200);

    // Save & reload persistence
    await persistStreetState(q1.state);
    const reloaded = await loadOrCreateStreetSession(config);
    expect(ensureWangArc(reloaded.state).stage).toBe('resolved_decline');
    expect(getWangShopModifiers(reloaded.state).bookStudyDiscount).toBe(0.8);
    expect(getWangShopModifiers(reloaded.state).partTimePayMultiplier).toBe(1.15);
  });

  it('branch C (poach): spawns real stall_snack business, blocks Wang, raises store prices for 2 quarters, and persists', async () => {
    const ready = await reachOpportunityReady(config);
    const cashBefore = ready.cash;
    const chosen = chooseStreetWangBranch(ready, config, 'poach');
    expect(chosen.ok).toBe(true);
    expect(chosen.state.cash).toBe(cashBefore - WANG_POACH_COST);
    expect(chosen.state.businesses.some((b) => b.routeId === 'stall_snack')).toBe(true);
    expect(chosen.state.flags).toContain('wang_branch_poach');

    // Wang is blocked for gifts and soup
    const giftRes = sendStreetWangGift(chosen.state, config);
    expect(giftRes.ok).toBe(false);
    const soupRes = executeStreetShopAction(chosen.state, config, 'rihe_bakery', 'wang_supper');
    expect(soupRes.ok).toBe(false);

    // Qinghe store carries 15% markup during first 2 quarters
    expect(getWangShopModifiers(chosen.state).storePriceMultiplier).toBe(1.15);
    const energyBuy = executeStreetShopAction(chosen.state, config, 'qinghe_store', 'store_buy_energy');
    expect(energyBuy.ok).toBe(true);
    expect(energyBuy.cashDelta).toBe(-Math.round(350 * 1.15));

    // Unique promo action boosts stall_snack wordOfMouth and valuation
    const stallBefore = energyBuy.state.businesses.find((b) => b.routeId === 'stall_snack')!;
    const promo = executeStreetShopAction(energyBuy.state, config, 'rihe_bakery', 'wang_poach_promo');
    expect(promo.ok).toBe(true);
    const stallAfter = promo.state.businesses.find((b) => b.routeId === 'stall_snack')!;
    expect(stallAfter.wordOfMouth).toBeGreaterThan(stallBefore.wordOfMouth);
    expect(stallAfter.valuation).toBeGreaterThan(stallBefore.valuation);

    // Advance 2 quarters: rival boycott penalties apply, then markup expires while Wang stays blocked
    const q1 = playStreetQuarter(promo.state, config);
    expect(ensureWangArc(q1.state).rivalPenaltyCount).toBe(1);
    expect(getWangShopModifiers(q1.state).storePriceMultiplier).toBe(1.15);

    const q2 = playStreetQuarter(q1.state, config);
    expect(ensureWangArc(q2.state).rivalPenaltyCount).toBe(2);
    expect(getWangShopModifiers(q2.state).storePriceMultiplier).toBe(1.0);
    expect(getWangShopModifiers(q2.state).wangBlocked).toBe(true);

    // Save & reload persistence
    await persistStreetState(q2.state);
    const reloaded = await loadOrCreateStreetSession(config);
    expect(ensureWangArc(reloaded.state).stage).toBe('resolved_poach');
    expect(reloaded.state.businesses.some((b) => b.routeId === 'stall_snack')).toBe(true);
    expect(getWangShopModifiers(reloaded.state).wangBlocked).toBe(true);
    expect(getWangShopModifiers(reloaded.state).storePriceMultiplier).toBe(1.0);
  });

  it('migrates legacy saves without wangArc cleanly to unmet', async () => {
    const fresh = await resetStreetSession(config);
    const legacy: GameState = { ...fresh };
    delete legacy.wangArc;
    const migrated = migrateSaveState(legacy, config);
    expect(ensureWangArc(migrated).stage).toBe('unmet');
    expect(getWangShopModifiers(migrated).wangBlocked).toBe(false);
  });
});
