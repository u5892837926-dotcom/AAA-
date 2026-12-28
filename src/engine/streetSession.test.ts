import { advanceStreetQuarter } from './streetSession';
import { createNewGame } from './gameLoop';
import { goals, tracked } from './streetGoals';
import { journal, readThread, replyToLetter, recordChange, acknowledgeReport, totals, visitShop } from './streetJournal';
import { ensurePhoneState, acceptPhoneCommission, claimPhoneCommission } from './phoneEngine';
import { playStreetQuarter } from '../../tests/playStreetQuarter';
import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { GameConfigBundle, GameState } from '../types/game';
import { getCareerState } from './careerEngine';
import { migrateSaveState } from './storage';
import {addItemToInventory,getInventoryState,useInventoryItem, hasInventoryItem } from './inventoryEngine';
import {
  executeStreetShopAction,
  getStreetHudSummary,
  getStreetShopActions,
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

  it('splits overflow stacks and refuses purchases atomically when full', async () => {
    const fresh = await resetStreetSession(config);
    const result = addItemToInventory(fresh, config, 'energy_drink', 11);
    const inv = getInventoryState(result.state);
    expect(inv.items.filter(i => i.itemId === 'energy_drink').map(i => i.quantity)).toEqual([10, 1]);
    const full = { ...result.state, inventoryState: { ...inv, baseCapacity: inv.items.length } };
    const purchase = executeStreetShopAction(full, config, 'qinghe_store', 'store_buy_med');
    expect(purchase.ok).toBe(false);
    expect(purchase.message).toContain('已满');
    expect(purchase.state.cash).toEqual(full.cash);
    const pickup = addItemToInventory(full, config, 'energy_drink', 10);
    expect(pickup.ok).toBe(false);
    expect(pickup.state).toBe(full);
    expect(inv.items.at(-1)?.quantity).toBe(1);
  });

  it('uses the same paid shift and energy rules at the fruit dock and the grocery',async()=>{
    const s=await resetStreetSession(config);
    const shift=executeStreetShopAction(s,config,'dongqiao_fruit','fruit_porter');
    const original=executeStreetShopAction(s,config,'qinghe_store','store_porter');
    expect(shift.ok).toBe(true);
    expect(shift.cashDelta).toBeGreaterThan(0);
    expect(shift.state.stats.energy).toBe(original.state.stats.energy);
    expect(shift.state.partTimeCountThisTurn).toBe(original.state.partTimeCountThisTurn);
    expect(shift.state.inventoryState).toEqual(original.state.inventoryState);
  });

  it('persists each pack tier and stops charging at the limit', async () => {
    let state = { ...await resetStreetSession(config), cash: 10000 };
    for (const price of [1100, 2200, 4400]) {
      const result = executeStreetShopAction(state, config, 'qinghe_store', 'store_pack');
      expect(result.state.cash).toBe(state.cash - price);
      await persistStreetState(result.state);
      const restored = (await loadOrCreateStreetSession(config)).state;
      expect(getInventoryState(restored).baseCapacity).toBe(getInventoryState(state).baseCapacity + 4);
      state = restored;
    }
    expect(executeStreetShopAction(state, config, 'qinghe_store', 'store_pack').ok).toBe(false);
  });

  it('uses a purchased drink once and keeps the result after reloading',async()=>{
    const fresh=await resetStreetSession(config);
    const bought=executeStreetShopAction(fresh,config,'qinghe_store','store_buy_energy');
    const used=useInventoryItem(bought.state,config,'energy_drink');
    expect(used.ok).toBe(true);
    expect(used.state.stats.energy).toBe(bought.state.stats.energy+1);
    expect(useInventoryItem(used.state,config,'energy_drink').ok).toBe(false);
    await persistStreetState(used.state);
    expect((await loadOrCreateStreetSession(config)).state.stats.energy).toBe(used.state.stats.energy);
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

    const nextQ = playStreetQuarter(work.state, config);
    expect(nextQ.state.turn).toBe(fresh.turn + 1);
    expect(nextQ.state.phase).not.toBe('event');
    expect(nextQ.state.partTimeCountThisTurn).toBe(0);
    expect(nextQ.state.stats.energy).toBeGreaterThanOrEqual(1);
  });
});

describe('Dongqiao street goals, mobile and settlement', () => {
  const config = loadConfig();
  const fresh = () => createNewGame(config, 'urban_village_youth', [], 'normal', 438);
  const shift = (s = fresh()) =>
    recordChange(
      s,
      executeStreetShopAction(s, config, 'camellia_cafe', 'cafe_parttime').state,
      '咖啡馆零工',
    );
  beforeEach(() => vi.stubGlobal('localStorage', createMemoryStorage()));
  it('tracks reachable work and switches directions after actually meeting Wang and Liu', () => {
    const s = fresh(),
      initial = goals(s, config);
    expect(new Set(initial.map((t) => t.group)).size).toBe(4);
    expect(tracked(initial)).toHaveLength(2);
    expect(tracked(initial)[1].place).toBe('camellia_cafe');
    const list = goals(shift(s), config);
    expect(tracked(list)[1]).toMatchObject({ place: 'rihe_bakery', progress: '1 / 2 班' });
    expect(tracked(list, undefined, 'station_master_liu')[1].place).toBe('nanfeng_florist');
    expect(tracked(list, 'learn')[1].place).toBe('dongqiao_books');
    expect(tracked(goals({ ...s, stats: { ...s.stats, energy: 0 } }, config))[0].id).toBe('next');
  });
  it('counts exploration once per storefront across saves', async () => {
    let s = visitShop(fresh(), 'camellia_cafe');
    expect(visitShop(s, 'camellia_cafe')).toBe(s);
    await persistStreetState(s);
    s = (await loadOrCreateStreetSession(config)).state;
    expect(goals(s, config).find((t) => t.id === 'explore')?.progress).toBe('1 / 6 家');
    for (const shop of ['rihe_bakery', 'nanfeng_florist', 'dongqiao_books', 'qinghe_store'])
      s = visitShop(s, shop);
    expect(goals(s, config).find((t) => t.id === 'explore')).toMatchObject({
      progress:'5 / 6 家', place:'dongqiao_fruit',
    });
    s = visitShop(s,'dongqiao_fruit');
    expect(goals(s, config).some((t) => t.id === 'explore')).toBe(false);
  });
  it('connects the work category to the existing commission engine, once only', () => {
    const s = fresh();
    const job = ensurePhoneState(s, config).commissions.find((a) => a.metric === 'parttime_done')!;
    const accepted = acceptPhoneCommission(s, config, job.id);
    expect(accepted.ok).toBe(true);
    expect(goals(accepted.state, config).find((t) => t.id === job.id)?.commission).toBe('active');
    const done = shift(accepted.state);
    expect(goals(done, config).find((t) => t.id === job.id)?.commission).toBe('claim');
    const paid = claimPhoneCommission(done, config, job.id);
    expect(paid.state.cash - done.cash).toBe(job.rewardCash);
    expect(claimPhoneCommission(paid.state, config, job.id).ok).toBe(false);
    expect(goals(paid.state, config).some((t) => t.id === job.id)).toBe(false);
  });
  it('imports old unread notices, opening one thread preserves the other and memory', async () => {
    const old = { ...shift(), streetJournal: undefined };
    await persistStreetState(old);
    const s = (await loadOrCreateStreetSession(config)).state;
    expect(journal(s).letters.filter((m) => !m.read)).toHaveLength(2);
    const next = readThread(s, 'auntie_wang');
    expect(next.wangArc?.unreadNotice).toBeNull();
    expect(next.wangArc?.memoryNotes).toEqual(old.wangArc?.memoryNotes);
    expect(
      journal(next)
        .letters.filter((m) => !m.read)
        .map((m) => m.from),
    ).toEqual(['station_master_liu']);
  });
  it.each(['positive', 'negative', 'absurd'] as const)(
    'persists %s replies without implicitly selecting a story branch',
    async (tone) => {
      const s = replyToLetter(shift(), 'auntie_wang', tone);
      await persistStreetState(s);
      const saved = (await loadOrCreateStreetSession(config)).state;
      expect(journal(saved).letters.find((m) => m.from === 'auntie_wang')?.reply).toBeTruthy();
      expect(replyToLetter(saved, 'auntie_wang', 'absurd')).toBe(saved);
      expect(saved.wangArc?.branch).toBeUndefined();
    },
  );
  it('does not let an ordinary reply resolve an invitation', () => {
    let s = shift(shift());
    s = { ...s, npcFavorability: { ...s.npcFavorability, auntie_wang: 65 } };
    const next = playStreetQuarter(s, config).state;
    expect(next.wangArc?.stage).toBe('opportunity_ready');
    expect(tracked(goals(next, config))[1].progress).toBe('待回复');
    expect(replyToLetter(next, 'auntie_wang', 'positive')).toBe(next);
    const chosen = executeStreetShopAction(next, config, 'rihe_bakery', 'wang_branch_decline');
    expect(chosen.ok).toBe(true);
    expect(tracked(goals(chosen.state, config)).some((g) => g.id === 'auntie_wang')).toBe(false);
  });
  it.each([620, 2400])('tracks only unpaid rent across the quarter and reload with cash %i', async cash => {
    const tenant = executeStreetShopAction(fresh(), config, 'qinghe_store', 'chen_view_room').state;
    const next = advanceStreetQuarter({ ...tenant, phase: 'summary', cash, partTimeCountThisTurn: 2 }, config).state;
    expect(next.turn).toBe(2);
    expect(next.partTimeCountThisTurn).toBe(0);
    expect(next.cash).toBe(cash < 1350 ? cash : cash - 1350);
    await persistStreetState(next);
    const saved = acknowledgeReport((await loadOrCreateStreetSession(config)).state);
    expect(saved.cash).toBe(next.cash);
    const lead = tracked(goals(saved, config))[0];
    if (cash >= 1350) {
      expect(lead.id).not.toBe('rent_arrears');
      return;
    }
    expect(lead.id).toBe('rent_arrears');
    expect(lead.detail).toContain('当天凑钱结清');
    const paid = executeStreetShopAction(saved, config, 'qinghe_store', 'chen_arrears_clear');
    expect(paid.ok).toBe(true);
    expect(paid.state.cash).toBe(cash - 450);
    expect(goals(paid.state, config).some(g => g.id === 'rent_arrears')).toBe(false);
  });
  it('keeps an unresolved choice through reload and cannot settle or bypass it twice', async () => {
    const s = shift();
    const pending = advanceStreetQuarter(
      { ...s, chainQueue: [{ eventId: 'evt_landlord_rent_haggle', triggerTurn: s.turn }] },
      config,
    ).state;
    expect(pending.phase).toBe('event');
    expect(pending.turn).toBe(s.turn);
    expect(pending.lastResolvedEvent).toBeNull();
    await persistStreetState(pending);
    const saved = (await loadOrCreateStreetSession(config)).state;
    for (const key of [undefined, 'defer-unavailable', 'bad-choice'])
      expect(advanceStreetQuarter(saved, config, key).state).toBe(saved);
    const next = advanceStreetQuarter(saved, config, 'help_clean').state;
    expect(next.turn).toBe(s.turn + 1);
    expect(next.cash).toBe(saved.cash + 300);
    expect(next.streetJournal?.report?.decision).toContain('刷墙');
    expect(advanceStreetQuarter(next, config).state).toBe(next);
    await persistStreetState(next);
    const report = (await loadOrCreateStreetSession(config)).state;
    expect(report.streetJournal?.report).toEqual(next.streetJournal?.report);
    expect(acknowledgeReport(report).streetJournal?.report).toBeUndefined();
  });
  it('requires explicit acknowledgement even if a saved event has no eligible choices', () => {
    const s = {
      ...fresh(),
      cash: 0,
      phase: 'event' as const,
      currentEventId: 'evt_upscale_car_scratch',
    };
    s.stats.intelligence = 1;
    expect(advanceStreetQuarter(s, config).state).toBe(s);
    expect(advanceStreetQuarter(s, config, 'pay_settle').state).toBe(s);
    expect(
      advanceStreetQuarter(s, config, 'defer-unavailable').state.streetJournal?.report?.decision,
    ).toBe('暂不处理');
  });
  it('reconciles wallet entries with cash, including work, spending and quarterly costs exactly once', () => {
    const first = fresh(),
      work = shift(first);
    const tea = executeStreetShopAction(work, config, 'qinghe_store', 'store_buy_tea');
    const bought = recordChange(work, tea.state, '茶叶礼盒');
    const next = playStreetQuarter(bought, config).state;
    const ledger = journal(next).entries;
    const sums = totals(ledger);
    expect(sums.income).toBe(work.cash - first.cash + 300);
    expect(sums.expense).toBe(work.cash - bought.cash + next.lastQuarterSummary.livingCost);
    expect(sums.income - sums.expense).toBe(next.cash - first.cash);
    expect(totals([{ turn: 2, label: '分红', amount: 500, dividend: true }])).toEqual({
      dividend: 500,
      income: 500,
      expense: 0,
    });
  });

  it('migrates and plays a pre-rename v0.4.0 save cleanly without losing data', () => {
    const legacy = {
      version: 4,
      seed: 1798030603272,
      difficulty: 'normal',
      turn: 1,
      maxTurns: 168,
      phase: 'business',
      clockMinutes: 510,
      originId: 'blackhat_script_kid',
      activeMapId: 'business',
      currentLocationId: 'university_town',
      mapLocations: { business: 'university_town', living: 'low_residence' },
      npcVisitedTurns: {},
      npcFavorability: {},
      partTimeCountThisTurn: 0,
      partTimeIncomeThisTurn: 0,
      talentIds: ['photographic_memory', 'social_butterfly', 'impulse_spending'],
      stats: {
        stamina: 75,
        staminaMax: 100,
        energy: 4,
        energyMax: 3,
        intelligence: 72,
        charm: 60,
        luck: 50,
        physique: 6,
        stress: 30,
        reputation: 0,
        heat: 0,
      },
      legalReputation: 15,
      stressState: {
        breakdownStreak: 0,
        therapyProgress: 0,
        therapyClearDebuffTurns: 0,
        specialServiceCount: 0,
        stdStatus: 'none',
        stdLatentTurns: 0,
        stdDiagnosed: false,
      },
      careerState: {
        activeCareer: null,
        careers: {
          thief: { unlocked: false, level: 1, xp: 0 },
          security: { unlocked: false, level: 1, xp: 0 },
          delivery: { unlocked: false, level: 1, xp: 0 },
          cleaner: { unlocked: false, level: 1, xp: 0 },
          tutor: { unlocked: false, level: 1, xp: 0 },
          driver: { unlocked: false, level: 1, xp: 0 },
          mixologist: { unlocked: false, level: 1, xp: 0 },
          bouncer: { unlocked: false, level: 1, xp: 0 },
          night_cook: { unlocked: false, level: 1, xp: 0 },
        },
        theftAlertByZone: {},
        detainedThisTurn: false,
      },
      inventoryState: {
        baseCapacity: 12,
        items: [
          { itemId: 'cash_wallet', quantity: 1 },
          { itemId: 'smartphone', quantity: 1 },
          { itemId: 'bank_card', quantity: 1 },
        ],
        bankSavings: 0,
        bankFrozen: false,
        smokeStreak: 0,
        smokedThisTurn: false,
        nicotineAddicted: false,
        energyDrinksThisTurn: 0,
        ebikeLevel: 0,
      },
      streetTrashNodes: [],
      cash: 3000,
      debt: 0,
      skills: {
        eloquence: 0,
        coding: 2,
        driving: 0,
        combat: 0,
        disguise: 1,
        finance: 0,
        cooking: 0,
        marketing: 0,
        negotiation: 0,
        management: 0,
        craft: 0,
      },
      businesses: [],
      activeTrends: [{ trendId: 'trend_camping_esports', remainingQuarters: 4 }],
      flags: ['origin_blackhat'],
      scapegoats: 0,
      umbrellaLevel: 0,
      currentEventId: null,
      lastResolvedEvent: null,
      eventHistory: {},
      chainQueue: [],
      logs: [],
      endingId: null,
      hospitalizedThisTurn: false,
      lastQuarterSummary: {
        revenue: 0,
        partTimeIncome: 0,
        cost: 0,
        livingCost: 0,
        netCashFlow: 0,
        reputationDelta: 0,
        heatDelta: 0,
        stressDelta: 0,
      },
      statsSummary: {
        peakNetWorth: 3000,
        totalEarned: 0,
        eventsResolved: 0,
        actionsTaken: 0,
        autoAdvancesUsed: 0,
      },
    } as unknown as GameState;

    const migrated = migrateSaveState(legacy, config);
    expect(migrated.cash).toBe(3000);
    expect(migrated.turn).toBe(1);
    expect(migrated.clockMinutes).toBe(510);
    expect(migrated.originId).toBe('blackhat_script_kid');
    expect(migrated.inventoryState?.items).toEqual(legacy.inventoryState?.items);

    const hud = getStreetHudSummary(migrated, config);
    expect(hud.cash).toBe(3000);
    expect(hud.turn).toBe(1);
    expect(hud.energy).toBe(4);
    expect(hud.stamina).toBe(75);
    expect(getStreetShopActions(migrated, config, 'camellia_cafe').length).toBeGreaterThan(0);
  });
});
