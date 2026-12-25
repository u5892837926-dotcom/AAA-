import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { GameConfigBundle } from '../types/game';
import { getCareerState } from './careerEngine';
import { hasInventoryItem } from './inventoryEngine';
import {
  advanceStreetQuarter,
  executeStreetShopAction,
  getStreetHudSummary,
  loadOrCreateStreetSession,
  persistStreetState,
  resetStreetSession,
} from './streetSession';
import { resolveStreetProximity } from '../street/streetBridge';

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

describe('streetBridge proximity', () => {
  it('detects all 5 outdoor storefronts and cafe doorway correctly', () => {
    expect(resolveStreetProximity(-720, 120, false).nearestShopId).toBe('nanfeng_florist');
    expect(resolveStreetProximity(-360, 120, false).nearestShopId).toBe('dongqiao_books');
    expect(resolveStreetProximity(0, 120, false)).toMatchObject({
      nearestShopId: 'camellia_cafe',
      canEnterCafe: true,
      canExitCafe: false,
    });
    expect(resolveStreetProximity(360, 120, false).nearestShopId).toBe('rihe_bakery');
    expect(resolveStreetProximity(720, 120, false).nearestShopId).toBe('qinghe_store');
    expect(resolveStreetProximity(180, 120, false).nearestShopId).toBeNull();
    expect(resolveStreetProximity(0, 260, false).canEnterCafe).toBe(false);
  });

  it('detects cafe bar interaction and exit doorway when inside', () => {
    expect(resolveStreetProximity(-220, 190, true)).toMatchObject({
      nearestShopId: 'camellia_cafe',
      nearCafeBar: true,
      canExitCafe: false,
    });
    expect(resolveStreetProximity(0, 512, true)).toMatchObject({
      nearestShopId: null,
      nearCafeBar: false,
      canExitCafe: true,
    });
  });
});

describe('streetSession shared GameState & persistence', () => {
  const config = loadConfig();

  beforeEach(() => {
    vi.stubGlobal('localStorage', createMemoryStorage());
  });

  it('persists cash, career progress, inventory, and Dayu favorability across reloads', async () => {
    const initial = await loadOrCreateStreetSession(config);
    expect(initial.loadedFromSave).toBe(false);

    const workRes = executeStreetShopAction(initial.state, config, 'camellia_cafe', 'cafe_parttime');
    expect(workRes.ok).toBe(true);
    expect(workRes.cashDelta).toBeGreaterThan(0);

    const withGift = {
      ...workRes.state,
      npcFavorability: {
        ...(workRes.state.npcFavorability ?? {}),
        old_classmate: 62,
      },
    };
    const buyRes = executeStreetShopAction(withGift, config, 'qinghe_store', 'store_buy_tea');
    expect(buyRes.ok).toBe(true);
    expect(hasInventoryItem(buyRes.state, 'tea_gift_box')).toBe(true);

    const saved = await persistStreetState(buyRes.state);
    expect(saved).toBe(true);

    const reloaded = await loadOrCreateStreetSession(config);
    expect(reloaded.loadedFromSave).toBe(true);
    expect(reloaded.state.cash).toBe(buyRes.state.cash);
    expect(hasInventoryItem(reloaded.state, 'tea_gift_box')).toBe(true);
    expect(reloaded.state.npcFavorability?.old_classmate).toBe(62);
    expect(getStreetHudSummary(reloaded.state, config).dayuFavor).toBe(62);
  });

  it('supports unlocking and running delivery career from 南风花房 and studying at 东桥书局', async () => {
    const fresh = await resetStreetSession(config);
    const unlock = executeStreetShopAction(fresh, config, 'nanfeng_florist', 'florist_unlock_delivery');
    expect(unlock.ok).toBe(true);
    expect(getCareerState(unlock.state).activeCareer).toBe('delivery');

    const run = executeStreetShopAction(unlock.state, config, 'nanfeng_florist', 'florist_delivery_run');
    expect(run.ok).toBe(true);
    expect(run.cashDelta).toBeGreaterThan(0);
    expect(getCareerState(run.state).careers.delivery.xp).toBeGreaterThan(0);

    const study = executeStreetShopAction(run.state, config, 'dongqiao_books', 'books_study_eloquence');
    expect(study.ok).toBe(true);
    expect(study.state.skills.eloquence).toBeGreaterThan(run.state.skills.eloquence);
  });

  it('advances quarter safely and resets AP and part-time quota', async () => {
    const fresh = await resetStreetSession(config);
    const work = executeStreetShopAction(fresh, config, 'camellia_cafe', 'cafe_parttime');
    expect(work.ok).toBe(true);

    const nextQ = advanceStreetQuarter(work.state, config);
    expect(nextQ.state.turn).toBe(fresh.turn + 1);
    expect(nextQ.state.phase).not.toBe('event');
    expect(nextQ.state.partTimeCountThisTurn).toBe(0);
    expect(nextQ.state.stats.energy).toBeGreaterThanOrEqual(1);
  });
});
