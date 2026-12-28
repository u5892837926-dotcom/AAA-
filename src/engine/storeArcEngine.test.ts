import fs from 'node:fs';
import path from 'node:path';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GameConfigBundle, GameState, StoreArcBranch, StoreArcStage } from '../types/game';
import {
  STORE_NPC_ID,
  chooseStoreOpportunityBranch,
  ensureStoreArc,
  evaluateStoreArcOnQuarterAdvance,
  getStoreArcOverview,
  getStoreDayPay,
  getStoreFavorTier,
  getStoreGrayCost,
  getStoreNightPay,
  getStorePartnerCost,
  getStoreTeachPay,
  hasStoreZhouBacking,
  interactWithStore,
  isStoreCoverAvailable,
  isStoreCraftTeachingUnlocked,
  isStoreFinaleAvailable,
  isStoreNode2Available,
  isStoreNode4Available,
  isStoreOpportunityReady,
} from './storeArcEngine';
import { ensureChenArc } from './chenArcEngine';
import { getNpcFavorability } from './npcEngine';
import type { Rng } from './rng';
import { migrateSaveState } from './storage';
import { journal, readThread } from './streetJournal';
import {
  chooseStreetChenBranch,
  chooseStreetStoreBranch,
  clearStreetStoreUnread,
  executeStreetShopAction,
  getStreetShopActions,
  resetStreetSession,
  sendStreetStoreGift,
} from './streetSession';
import { playStreetQuarter } from '../../tests/playStreetQuarter';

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
    roads: { business: read('roads_business'), living: read('roads_living') },
    interiors: read('interiors'),
    clock: read('clock'),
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

const config = loadConfig();

function makeRng(opts: { next?: number[]; int?: (min: number, max: number) => number } = {}): Rng {
  const queue = [...(opts.next ?? [])];
  const next = () => (queue.length ? queue.shift()! : 0.9);
  return {
    next,
    range: (min, max) => min + next() * (max - min),
    int: (min, max) => (opts.int ? opts.int(min, max) : Math.floor((min + max) / 2)),
    pickWeighted: (items) => items[0] ?? null,
  };
}

let freshState: GameState;

beforeAll(async () => {
  vi.stubGlobal('localStorage', createMemoryStorage());
  freshState = await resetStreetSession(config);
});

beforeEach(() => {
  vi.stubGlobal('localStorage', createMemoryStorage());
});

function arcState(over: Partial<GameState> = {}): GameState {
  const s = freshState;
  return {
    ...s,
    turn: 3,
    cash: 20000,
    stats: {
      ...s.stats,
      energy: 4,
      energyMax: 5,
      stamina: 80,
      staminaMax: 100,
      stress: 30,
      physique: 5,
      heat: 0,
    },
    skills: { ...s.skills, finance: 1, management: 1 },
    flags: [],
    npcFavorability: {
      ...(s.npcFavorability ?? {}),
      [STORE_NPC_ID]: 35,
      landlord: 20,
      district_cop: 0,
      neighbor_ma: 0,
      neighbor_mei: 0,
    },
    npcVisitedTurns: {},
    storeArc: {
      stage: 'acquainted',
      workShiftsCount: 1,
      metTurn: 2,
      nodesDone: ['node1'],
      totalEarned: 0,
      quartersSinceDecision: 0,
      unreadNotice: null,
      memoryNotes: [],
      partnerExpanded: false,
      grayCollapsed: false,
      paperDividendTotal: 0,
      craftSessions: 0,
    },
    ...over,
  };
}

function oppState(over: Partial<GameState> = {}): GameState {
  const s = arcState(over);
  return {
    ...s,
    turn: 5,
    storeArc: {
      ...ensureStoreArc(s),
      stage: 'opportunity_ready',
      nodesDone: ['node1', 'node2', 'node4'],
      workShiftsCount: 3,
      opportunityTurn: 5,
    },
  };
}

function finaleState(branch: StoreArcBranch, over: Partial<GameState> = {}): GameState {
  const s = oppState(over);
  return {
    ...s,
    turn: 6,
    npcFavorability: { ...(s.npcFavorability ?? {}), [STORE_NPC_ID]: 70, ...(over.npcFavorability ?? {}) },
    storeArc: {
      ...ensureStoreArc(s),
      stage: `resolved_${branch}` as StoreArcStage,
      branch,
      decisionTurn: 5,
      quartersSinceDecision: 1,
      nodesDone: ['node1', 'node2', 'node4', 'node5'],
      grayCollapsed: branch === 'gray',
    },
  };
}

describe('阿凯线 · 基础、旧档迁移与好感三档', () => {
  it('旧存档无 storeArc：回落 unmet，季度结算不触发', () => {
    const legacy = { ...freshState, storeArc: undefined };
    const migrated = migrateSaveState(legacy, config);
    expect(migrated.storeArc).toBeUndefined();
    expect(ensureStoreArc(migrated).stage).toBe('unmet');
    expect(isStoreNode2Available(migrated)).toBe(false);
    expect(isStoreCoverAvailable(migrated)).toBe(false);
    expect(isStoreOpportunityReady(migrated)).toBe(false);
    expect(evaluateStoreArcOnQuarterAdvance(migrated, config, makeRng()).notice).toBeNull();
  });

  it('好感三档与班次费 ¥60-160 取档正确', () => {
    expect(getStoreFavorTier(0)).toBe('low');
    expect(getStoreFavorTier(29)).toBe('low');
    expect(getStoreFavorTier(30)).toBe('mid');
    expect(getStoreFavorTier(69)).toBe('mid');
    expect(getStoreFavorTier(70)).toBe('high');
    expect(getStoreFavorTier(100)).toBe('high');
    for (const [favor, day, night, teach] of [
      [20, 60, 80, 60],
      [50, 90, 120, 110],
      [80, 130, 160, 160],
    ] as const) {
      const s = arcState({ npcFavorability: { [STORE_NPC_ID]: favor } });
      expect(getStoreDayPay(s)).toBe(day);
      expect(getStoreNightPay(s)).toBe(night);
      expect(getStoreTeachPay(s)).toBe(teach);
    }
    expect(
      getStoreNightPay(
        arcState({ npcFavorability: { [STORE_NPC_ID]: 50 }, skills: { ...freshState.skills, management: 3 } }),
      ),
    ).toBe(130);
    expect(
      getStoreNightPay(
        arcState({ npcFavorability: { [STORE_NPC_ID]: 80 }, skills: { ...freshState.skills, finance: 5 } }),
      ),
    ).toBe(160);
  });
});

describe('阿凯线 · 节点 1-6、陈姐与老周交汇', () => {
  it('节点 1 初识与来信、时钟单推', () => {
    const unmet = arcState({ turn: 1, storeArc: undefined, npcFavorability: { [STORE_NPC_ID]: 20 }, clockMinutes: 480 });
    const ids = getStreetShopActions(unmet, config, 'qinghe_store').map((a) => a.id);
    expect(ids).toEqual(expect.arrayContaining(['kai_meet_stock', 'kai_meet_audit', 'kai_meet_drink']));
    const res = executeStreetShopAction(unmet, config, 'qinghe_store', 'kai_meet_stock');
    expect(res.ok).toBe(true);
    expect(res.cashDelta).toBe(60);
    expect(res.state.clockMinutes).toBe(510);
    expect(ensureStoreArc(res.state).stage).toBe('acquainted');
    expect(journal(res.state).letters.some((m) => m.from === STORE_NPC_ID)).toBe(true);
    expect(readThread(res.state, STORE_NPC_ID).storeArc?.unreadNotice).toBeNull();
  });

  it('节点 2 劝阻 → 节点 4 额外 +4 回调，及老周实锤', () => {
    const base = arcState({ turn: 3, npcFavorability: { [STORE_NPC_ID]: 30, district_cop: 35 } });
    expect(isStoreNode2Available({ ...base, turn: 2 })).toBe(false);
    const warned = executeStreetShopAction(base, config, 'qinghe_store', 'kai_node2_warn');
    expect(warned.state.flags).toContain('kai_batch_warned');
    const s4 = {
      ...warned.state,
      turn: 4,
      npcFavorability: { ...warned.state.npcFavorability, [STORE_NPC_ID]: 50, district_cop: 35 },
    };
    expect(isStoreNode4Available(s4)).toBe(true);
    expect(hasStoreZhouBacking(s4)).toBe(true);
    const rumor = executeStreetShopAction(s4, config, 'qinghe_store', 'kai_node4_rumor');
    expect(rumor.state.flags).toContain('kai_rumor_hard_evidence');
    expect(getNpcFavorability(rumor.state, STORE_NPC_ID)).toBe(57);
    expect(rumor.message).toContain('窝点');
  });

  it('节点 3 顶班限次与邻里宵夜零食回礼', () => {
    const s = arcState({ turn: 3, npcFavorability: { [STORE_NPC_ID]: 50 }, clockMinutes: 480 });
    const cover = executeStreetShopAction(s, config, 'qinghe_store', 'kai_cover_day');
    expect(cover.cashDelta).toBe(90);
    expect(cover.state.clockMinutes).toBe(660);
    expect(isStoreCoverAvailable(cover.state)).toBe(false);

    const nbr = interactWithStore(s, config, 'kai_cover_neighbor', makeRng({ next: [0.1] }));
    expect(nbr.state.flags).toContain('kai_snack_pending');
    const q = evaluateStoreArcOnQuarterAdvance({ ...nbr.state, turn: 4 }, config, makeRng());
    expect(q.notice).toContain('宵夜零食');
  });

  it('陈姐交汇修正合资成本', () => {
    const mid = oppState({ npcFavorability: { [STORE_NPC_ID]: 60 }, cash: 30000 });
    expect(getStorePartnerCost(mid)).toBe(6000);
    const chenReady = { ...mid, chenArc: { ...ensureChenArc(mid), stage: 'opportunity_ready' as const } };
    const keep = chooseStreetChenBranch(chenReady, config, 'keep_agent');
    expect(getStorePartnerCost(keep.state)).toBe(5000);
    const broker = chooseStreetChenBranch(chenReady, config, 'broker');
    expect(getStorePartnerCost(broker.state)).toBe(6500);
    expect(getStoreGrayCost({ ...mid, flags: ['kai_followed_in'] })).toBe(1000);
  });

  it('四分支、老周实锤提前抽检与结算面板行名保留', () => {
    const withZhou = oppState({ npcFavorability: { [STORE_NPC_ID]: 65, district_cop: 40 } });
    const g = chooseStoreOpportunityBranch(withZhou, config, 'gray', makeRng());
    expect(g.ok).toBe(true);
    expect(g.state.flags).toContain('kai_gray_collapsed');

    const pending = {
      ...finaleState('gray', { npcFavorability: { [STORE_NPC_ID]: 70 }, stats: { ...arcState().stats, heat: 10 } }),
      storeArc: { ...ensureStoreArc(finaleState('gray')), grayCollapsed: false, quartersSinceDecision: 0 },
    };
    const adv = playStreetQuarter(pending, config);
    const entry = adv.state.streetJournal?.entries.find((e) => e.label.startsWith('阿凯 · '));
    expect(entry?.label).toBe('阿凯 · 班次与分红');
    expect(entry!.amount).toBeLessThanOrEqual(-2000);
    expect(adv.state.flags).toContain('kai_ending_clearance');
  });

  it('节点 6 收束、分支 b 对账课/盘点班、送礼与端到端流程', () => {
    const craft = finaleState('craft_only');
    const acc = executeStreetShopAction(craft, config, 'qinghe_store', 'kai_finale_b_accept');
    expect(isStoreCraftTeachingUnlocked(acc.state)).toBe(true);
    expect(executeStreetShopAction(acc.state, config, 'qinghe_store', 'kai_teach_ledger').ok).toBe(true);
    expect(executeStreetShopAction(acc.state, config, 'qinghe_store', 'kai_teach_class').cashDelta).toBe(160);

    let s = arcState({ turn: 3, npcFavorability: { [STORE_NPC_ID]: 46 } });
    expect(getStoreArcOverview(s, config).npcTitle).toContain('阿凯');
    expect(sendStreetStoreGift(s, config).cashDelta).toBe(-300);
    expect(clearStreetStoreUnread({ ...s, storeArc: { ...ensureStoreArc(s), unreadNotice: 'x' } }).storeArc?.unreadNotice).toBeNull();

    s = executeStreetShopAction(s, config, 'qinghe_store', 'kai_node2_check').state;
    s = { ...s, turn: 4 };
    s = executeStreetShopAction(s, config, 'qinghe_store', 'kai_node4_contract').state;
    s = { ...s, turn: 5, npcFavorability: { ...s.npcFavorability, [STORE_NPC_ID]: 60 } };
    const q5 = evaluateStoreArcOnQuarterAdvance(s, config, makeRng());
    const b = chooseStreetStoreBranch(q5.state, config, 'partner');
    expect(b.cashDelta).toBe(-5000);
    const q6 = evaluateStoreArcOnQuarterAdvance({ ...b.state, turn: 6 }, config, makeRng());
    expect(isStoreFinaleAvailable(q6.state)).toBe(true);
    const fin = executeStreetShopAction(q6.state, config, 'qinghe_store', 'kai_finale_a_expand');
    expect(fin.state.flags).toContain('kai_ending_neon');
    const q7 = evaluateStoreArcOnQuarterAdvance({ ...fin.state, turn: 7 }, config, makeRng());
    expect(q7.state.cash - fin.state.cash).toBe(500);
  });
});
