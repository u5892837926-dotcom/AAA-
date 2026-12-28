import fs from 'node:fs';
import path from 'node:path';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FruitArcBranch, FruitArcStage, GameConfigBundle, GameState } from '../types/game';
import {
  FRUIT_NPC_ID,
  chooseFruitOpportunityBranch,
  ensureFruitArc,
  evaluateFruitArcOnQuarterAdvance,
  getFruitArcOverview,
  getFruitDawnPay,
  getFruitFavorTier,
  getFruitMarketPay,
  getFruitPartnerCost,
  getFruitSmuggleCost,
  getFruitTeachPay,
  hasFruitZhouBacking,
  interactWithFruit,
  isFruitCoverAvailable,
  isFruitCraftTeachingUnlocked,
  isFruitFinaleAvailable,
  isFruitNode2Available,
  isFruitNode4Available,
  isFruitOpportunityReady,
} from './fruitArcEngine';
import { getNpcFavorability } from './npcEngine';
import type { Rng } from './rng';
import { migrateSaveState } from './storage';
import { journal, readThread } from './streetJournal';
import {
  chooseStreetFruitBranch,
  clearStreetFruitUnread,
  executeStreetShopAction,
  getStreetShopActions,
  resetStreetSession,
  sendStreetFruitGift,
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
    skills: { ...s.skills, negotiation: 1, driving: 1 },
    flags: [],
    npcFavorability: {
      ...(s.npcFavorability ?? {}),
      [FRUIT_NPC_ID]: 35,
      district_cop: 0,
      station_master_liu: 20,
      neighbor_qin: 0,
      neighbor_ma: 0,
    },
    npcVisitedTurns: {},
    fruitArc: {
      stage: 'acquainted',
      workShiftsCount: 1,
      metTurn: 2,
      nodesDone: ['node1'],
      totalEarned: 0,
      quartersSinceDecision: 0,
      unreadNotice: null,
      memoryNotes: [],
      partnerExpanded: false,
      smuggleCollapsed: false,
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
    fruitArc: {
      ...ensureFruitArc(s),
      stage: 'opportunity_ready',
      nodesDone: ['node1', 'node2', 'node4'],
      workShiftsCount: 3,
      opportunityTurn: 5,
    },
  };
}

function finaleState(branch: FruitArcBranch, over: Partial<GameState> = {}): GameState {
  const s = oppState(over);
  return {
    ...s,
    turn: 6,
    npcFavorability: { ...(s.npcFavorability ?? {}), [FRUIT_NPC_ID]: 70, ...(over.npcFavorability ?? {}) },
    fruitArc: {
      ...ensureFruitArc(s),
      stage: `resolved_${branch}` as FruitArcStage,
      branch,
      decisionTurn: 5,
      quartersSinceDecision: 1,
      nodesDone: ['node1', 'node2', 'node4', 'node5'],
      smuggleCollapsed: branch === 'smuggle',
    },
  };
}

describe('老海线 · 基础、旧档迁移与好感三档', () => {
  it('旧存档无 fruitArc：回落 unmet，季度结算不触发', () => {
    const legacy = { ...freshState, fruitArc: undefined };
    const migrated = migrateSaveState(legacy, config);
    expect(migrated.fruitArc).toBeUndefined();
    expect(ensureFruitArc(migrated).stage).toBe('unmet');
    expect(isFruitNode2Available(migrated)).toBe(false);
    expect(isFruitCoverAvailable(migrated)).toBe(false);
    expect(isFruitOpportunityReady(migrated)).toBe(false);
    expect(evaluateFruitArcOnQuarterAdvance(migrated, config, makeRng()).notice).toBeNull();
  });

  it('好感三档与班次费 ¥60-160 取档正确', () => {
    expect(getFruitFavorTier(0)).toBe('low');
    expect(getFruitFavorTier(29)).toBe('low');
    expect(getFruitFavorTier(30)).toBe('mid');
    expect(getFruitFavorTier(69)).toBe('mid');
    expect(getFruitFavorTier(70)).toBe('high');
    expect(getFruitFavorTier(100)).toBe('high');
    for (const [favor, dawn, market, teach] of [
      [20, 60, 80, 60],
      [50, 90, 120, 110],
      [80, 130, 160, 160],
    ] as const) {
      const s = arcState({ npcFavorability: { [FRUIT_NPC_ID]: favor } });
      expect(getFruitDawnPay(s)).toBe(dawn);
      expect(getFruitMarketPay(s)).toBe(market);
      expect(getFruitTeachPay(s)).toBe(teach);
    }
    expect(
      getFruitMarketPay(
        arcState({ npcFavorability: { [FRUIT_NPC_ID]: 50 }, skills: { ...freshState.skills, driving: 3 } }),
      ),
    ).toBe(130);
    expect(
      getFruitMarketPay(
        arcState({ npcFavorability: { [FRUIT_NPC_ID]: 80 }, skills: { ...freshState.skills, negotiation: 5 } }),
      ),
    ).toBe(160);
  });
});

describe('老海线 · 节点 1-6、老周与刘站长交汇', () => {
  it('节点 1 初识与来信、时钟单推', () => {
    const unmet = arcState({ turn: 1, fruitArc: undefined, npcFavorability: { [FRUIT_NPC_ID]: 20 }, clockMinutes: 420 });
    const ids = getStreetShopActions(unmet, config, 'dongqiao_fruit').map((a) => a.id);
    expect(ids).toEqual(expect.arrayContaining(['hai_meet_crate', 'hai_meet_sort', 'hai_meet_buy']));
    const res = executeStreetShopAction(unmet, config, 'dongqiao_fruit', 'hai_meet_crate');
    expect(res.ok).toBe(true);
    expect(res.cashDelta).toBe(60);
    expect(res.state.clockMinutes).toBe(450);
    expect(ensureFruitArc(res.state).stage).toBe('acquainted');
    expect(journal(res.state).letters.some((m) => m.from === FRUIT_NPC_ID)).toBe(true);
    expect(readThread(res.state, FRUIT_NPC_ID).fruitArc?.unreadNotice).toBeNull();
  });

  it('节点 2 劝阻 → 节点 4 额外 +4 回调，及老周实锤', () => {
    const base = arcState({ turn: 3, npcFavorability: { [FRUIT_NPC_ID]: 30, district_cop: 35 } });
    expect(isFruitNode2Available({ ...base, turn: 2 })).toBe(false);
    const warned = executeStreetShopAction(base, config, 'dongqiao_fruit', 'hai_node2_warn');
    expect(warned.state.flags).toContain('hai_cargo_warned');
    const s4 = {
      ...warned.state,
      turn: 4,
      npcFavorability: { ...warned.state.npcFavorability, [FRUIT_NPC_ID]: 50, district_cop: 35 },
    };
    expect(isFruitNode4Available(s4)).toBe(true);
    expect(hasFruitZhouBacking(s4)).toBe(true);
    const rumor = executeStreetShopAction(s4, config, 'dongqiao_fruit', 'hai_node4_rumor');
    expect(rumor.state.flags).toContain('hai_rumor_hard_evidence');
    expect(getNpcFavorability(rumor.state, FRUIT_NPC_ID)).toBe(57);
    expect(rumor.message).toContain('临检名单');
  });

  it('节点 3 顶班限次与邻里鲜果袋回礼', () => {
    const s = arcState({ turn: 3, npcFavorability: { [FRUIT_NPC_ID]: 50 }, clockMinutes: 420 });
    const cover = executeStreetShopAction(s, config, 'dongqiao_fruit', 'hai_cover_dawn');
    expect(cover.cashDelta).toBe(90);
    expect(cover.state.clockMinutes).toBe(600);
    expect(isFruitCoverAvailable(cover.state)).toBe(false);

    const nbr = interactWithFruit(s, config, 'hai_cover_neighbor', makeRng({ next: [0.1] }));
    expect(nbr.state.flags).toContain('hai_fruit_pending');
    const q = evaluateFruitArcOnQuarterAdvance({ ...nbr.state, turn: 4 }, config, makeRng());
    expect(q.notice).toContain('鲜果');
  });

  it('刘站长交汇修正合资成本', () => {
    const mid = oppState({ npcFavorability: { [FRUIT_NPC_ID]: 60 } });
    expect(getFruitPartnerCost(mid)).toBe(6000);
    expect(getFruitPartnerCost({ ...mid, flags: ['hai_contract_ok', 'liu_branch_deputy'] })).toBe(4000);
    expect(getFruitPartnerCost({ ...mid, flags: ['liu_branch_freelance'] })).toBe(5000);
    expect(getFruitPartnerCost({ ...mid, flags: ['liu_branch_poach'] })).toBe(6500);
    expect(getFruitSmuggleCost({ ...mid, flags: ['hai_followed_in'] })).toBe(1000);
  });

  it('四分支、老周实锤提前扣柜与结算面板行名保留', () => {
    const withZhou = oppState({ npcFavorability: { [FRUIT_NPC_ID]: 65, district_cop: 40 } });
    const sm = chooseFruitOpportunityBranch(withZhou, config, 'smuggle', makeRng());
    expect(sm.ok).toBe(true);
    expect(sm.state.flags).toContain('hai_smuggle_collapsed');

    const pending = {
      ...finaleState('smuggle', { npcFavorability: { [FRUIT_NPC_ID]: 70 }, stats: { ...arcState().stats, heat: 10 } }),
      fruitArc: { ...ensureFruitArc(finaleState('smuggle')), smuggleCollapsed: false, quartersSinceDecision: 0 },
    };
    const adv = playStreetQuarter(pending, config);
    const entry = adv.state.streetJournal?.entries.find((e) => e.label.startsWith('老海 · '));
    expect(entry?.label).toBe('老海 · 班次与分红');
    expect(entry!.amount).toBeLessThanOrEqual(-2000);
    expect(adv.state.flags).toContain('hai_ending_dock');
  });

  it('节点 6 收束、分支 b 挑果议价课/分拣班、送礼与端到端流程', () => {
    const craft = finaleState('craft_only');
    const acc = executeStreetShopAction(craft, config, 'dongqiao_fruit', 'hai_finale_b_accept');
    expect(isFruitCraftTeachingUnlocked(acc.state)).toBe(true);
    expect(executeStreetShopAction(acc.state, config, 'dongqiao_fruit', 'hai_teach_grade').ok).toBe(true);
    expect(executeStreetShopAction(acc.state, config, 'dongqiao_fruit', 'hai_teach_class').cashDelta).toBe(160);

    let s = arcState({ turn: 3, npcFavorability: { [FRUIT_NPC_ID]: 46 } });
    expect(getFruitArcOverview(s, config).npcTitle).toContain('老海');
    expect(sendStreetFruitGift(s, config).cashDelta).toBe(-300);
    expect(clearStreetFruitUnread({ ...s, fruitArc: { ...ensureFruitArc(s), unreadNotice: 'x' } }).fruitArc?.unreadNotice).toBeNull();

    s = executeStreetShopAction(s, config, 'dongqiao_fruit', 'hai_node2_check').state;
    s = { ...s, turn: 4 };
    s = executeStreetShopAction(s, config, 'dongqiao_fruit', 'hai_node4_contract').state;
    s = { ...s, turn: 5, npcFavorability: { ...s.npcFavorability, [FRUIT_NPC_ID]: 60 } };
    const q5 = evaluateFruitArcOnQuarterAdvance(s, config, makeRng());
    const b = chooseStreetFruitBranch(q5.state, config, 'partner');
    expect(b.cashDelta).toBe(-5000);
    const q6 = evaluateFruitArcOnQuarterAdvance({ ...b.state, turn: 6 }, config, makeRng());
    expect(isFruitFinaleAvailable(q6.state)).toBe(true);
    const fin = executeStreetShopAction(q6.state, config, 'dongqiao_fruit', 'hai_finale_a_expand');
    expect(fin.state.flags).toContain('hai_ending_orchard');
    const q7 = evaluateFruitArcOnQuarterAdvance({ ...fin.state, turn: 7 }, config, makeRng());
    expect(q7.state.cash - fin.state.cash).toBe(500);
  });
});
