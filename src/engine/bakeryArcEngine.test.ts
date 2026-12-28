import fs from 'node:fs';
import path from 'node:path';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BakeryArcBranch, BakeryArcStage, GameConfigBundle, GameState } from '../types/game';
import {
  BAKERY_NPC_ID,
  chooseBakeryOpportunityBranch,
  ensureBakeryArc,
  evaluateBakeryArcOnQuarterAdvance,
  getBakeryArcOverview,
  getBakeryEarlyPay,
  getBakeryFavorTier,
  getBakeryOemCost,
  getBakeryPartnerCost,
  getBakeryRushPay,
  getBakeryTeachPay,
  hasBakeryDayuBacking,
  interactWithBakery,
  isBakeryCoverAvailable,
  isBakeryCraftTeachingUnlocked,
  isBakeryFinaleAvailable,
  isBakeryNode2Available,
  isBakeryNode4Available,
  isBakeryOpportunityReady,
} from './bakeryArcEngine';
import { getNpcFavorability } from './npcEngine';
import type { Rng } from './rng';
import { migrateSaveState } from './storage';
import { journal, readThread } from './streetJournal';
import {
  chooseStreetBakeryBranch,
  clearStreetBakeryUnread,
  executeStreetShopAction,
  getStreetShopActions,
  resetStreetSession,
  sendStreetBakeryGift,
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
    skills: { ...s.skills, cooking: 1 },
    flags: [],
    npcFavorability: {
      ...(s.npcFavorability ?? {}),
      [BAKERY_NPC_ID]: 35,
      old_classmate: 20,
      auntie_wang: 20,
      neighbor_mei: 0,
      neighbor_ma: 0,
    },
    npcVisitedTurns: {},
    bakeryArc: {
      stage: 'acquainted',
      workShiftsCount: 1,
      metTurn: 2,
      nodesDone: ['node1'],
      totalEarned: 0,
      quartersSinceDecision: 0,
      unreadNotice: null,
      memoryNotes: [],
      partnerExpanded: false,
      oemCollapsed: false,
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
    bakeryArc: {
      ...ensureBakeryArc(s),
      stage: 'opportunity_ready',
      nodesDone: ['node1', 'node2', 'node4'],
      workShiftsCount: 3,
      opportunityTurn: 5,
    },
  };
}

function finaleState(branch: BakeryArcBranch, over: Partial<GameState> = {}): GameState {
  const s = oppState(over);
  return {
    ...s,
    turn: 6,
    npcFavorability: { ...(s.npcFavorability ?? {}), [BAKERY_NPC_ID]: 70, ...(over.npcFavorability ?? {}) },
    bakeryArc: {
      ...ensureBakeryArc(s),
      stage: `resolved_${branch}` as BakeryArcStage,
      branch,
      decisionTurn: 5,
      quartersSinceDecision: 1,
      nodesDone: ['node1', 'node2', 'node4', 'node5'],
      oemCollapsed: branch === 'oem',
    },
  };
}

describe('许哲线 · 基础、旧档迁移与好感三档', () => {
  it('旧存档无 bakeryArc：回落 unmet，季度结算不触发', () => {
    const legacy = { ...freshState, bakeryArc: undefined };
    const migrated = migrateSaveState(legacy, config);
    expect(migrated.bakeryArc).toBeUndefined();
    expect(ensureBakeryArc(migrated).stage).toBe('unmet');
    expect(isBakeryNode2Available(migrated)).toBe(false);
    expect(isBakeryCoverAvailable(migrated)).toBe(false);
    expect(isBakeryOpportunityReady(migrated)).toBe(false);
    expect(evaluateBakeryArcOnQuarterAdvance(migrated, config, makeRng()).notice).toBeNull();
  });

  it('好感三档与班次费 ¥60-160 取档正确', () => {
    expect(getBakeryFavorTier(0)).toBe('low');
    expect(getBakeryFavorTier(29)).toBe('low');
    expect(getBakeryFavorTier(30)).toBe('mid');
    expect(getBakeryFavorTier(69)).toBe('mid');
    expect(getBakeryFavorTier(70)).toBe('high');
    expect(getBakeryFavorTier(100)).toBe('high');
    for (const [favor, early, rush, teach] of [
      [20, 60, 80, 60],
      [50, 90, 120, 110],
      [80, 130, 160, 160],
    ] as const) {
      const s = arcState({ npcFavorability: { [BAKERY_NPC_ID]: favor } });
      expect(getBakeryEarlyPay(s)).toBe(early);
      expect(getBakeryRushPay(s)).toBe(rush);
      expect(getBakeryTeachPay(s)).toBe(teach);
    }
    expect(
      getBakeryRushPay(
        arcState({ npcFavorability: { [BAKERY_NPC_ID]: 50 }, skills: { ...freshState.skills, cooking: 3 } }),
      ),
    ).toBe(130);
    expect(
      getBakeryRushPay(
        arcState({ npcFavorability: { [BAKERY_NPC_ID]: 80 }, skills: { ...freshState.skills, cooking: 5 } }),
      ),
    ).toBe(160);
  });
});

describe('许哲线 · 节点 1-6、大宇与王婶交汇', () => {
  it('节点 1 初识与来信、时钟单推', () => {
    const unmet = arcState({ turn: 1, bakeryArc: undefined, npcFavorability: { [BAKERY_NPC_ID]: 20 }, clockMinutes: 420 });
    const ids = getStreetShopActions(unmet, config, 'rihe_bakery').map((a) => a.id);
    expect(ids).toEqual(expect.arrayContaining(['xu_meet_pack', 'xu_meet_dough', 'xu_meet_buy']));
    const res = executeStreetShopAction(unmet, config, 'rihe_bakery', 'xu_meet_pack');
    expect(res.ok).toBe(true);
    expect(res.cashDelta).toBe(60);
    expect(res.state.clockMinutes).toBe(450);
    expect(ensureBakeryArc(res.state).stage).toBe('acquainted');
    expect(journal(res.state).letters.some((m) => m.from === BAKERY_NPC_ID)).toBe(true);
    expect(readThread(res.state, BAKERY_NPC_ID).bakeryArc?.unreadNotice).toBeNull();
  });

  it('节点 2 劝阻 → 节点 4 额外 +4 回调，及大宇实锤', () => {
    const base = arcState({ turn: 3, npcFavorability: { [BAKERY_NPC_ID]: 30, old_classmate: 35 } });
    expect(isBakeryNode2Available({ ...base, turn: 2 })).toBe(false);
    const warned = executeStreetShopAction(base, config, 'rihe_bakery', 'xu_node2_warn');
    expect(warned.state.flags).toContain('xu_oem_warned');
    const s4 = {
      ...warned.state,
      turn: 4,
      npcFavorability: { ...warned.state.npcFavorability, [BAKERY_NPC_ID]: 50, old_classmate: 35 },
    };
    expect(isBakeryNode4Available(s4)).toBe(true);
    expect(hasBakeryDayuBacking(s4)).toBe(true);
    const rumor = executeStreetShopAction(s4, config, 'rihe_bakery', 'xu_node4_rumor');
    expect(rumor.state.flags).toContain('xu_rumor_hard_evidence');
    expect(getNpcFavorability(rumor.state, BAKERY_NPC_ID)).toBe(57);
    expect(rumor.message).toContain('碱水结');
  });

  it('节点 3 顶班限次与邻里热吐司回礼', () => {
    const s = arcState({ turn: 3, npcFavorability: { [BAKERY_NPC_ID]: 50 }, clockMinutes: 420 });
    const cover = executeStreetShopAction(s, config, 'rihe_bakery', 'xu_cover_early');
    expect(cover.cashDelta).toBe(90);
    expect(cover.state.clockMinutes).toBe(600);
    expect(isBakeryCoverAvailable(cover.state)).toBe(false);

    const nbr = interactWithBakery(s, config, 'xu_cover_neighbor', makeRng({ next: [0.1] }));
    expect(nbr.state.flags).toContain('xu_bread_pending');
    const q = evaluateBakeryArcOnQuarterAdvance({ ...nbr.state, turn: 4 }, config, makeRng());
    expect(q.notice).toContain('热吐司');
  });

  it('大宇/王婶交汇修正合资成本', () => {
    const mid = oppState({ npcFavorability: { [BAKERY_NPC_ID]: 60 } });
    expect(getBakeryPartnerCost(mid)).toBe(6000);
    expect(getBakeryPartnerCost({ ...mid, flags: ['xu_contract_ok', 'dayu_partner'] })).toBe(4000);
    expect(getBakeryPartnerCost({ ...mid, flags: ['wang_branch_partner'] })).toBe(5500);
    expect(getBakeryPartnerCost({ ...mid, flags: ['wang_branch_poach'] })).toBe(6500);
    expect(getBakeryOemCost({ ...mid, flags: ['xu_followed_in'] })).toBe(1000);
  });

  it('四分支、大宇实锤提前烂尾与结算面板行名保留', () => {
    const withDayu = oppState({ npcFavorability: { [BAKERY_NPC_ID]: 65, old_classmate: 40 } });
    const oem = chooseBakeryOpportunityBranch(withDayu, config, 'oem', makeRng());
    expect(oem.ok).toBe(true);
    expect(oem.state.flags).toContain('xu_oem_collapsed');

    const pending = {
      ...finaleState('oem', { npcFavorability: { [BAKERY_NPC_ID]: 70 }, stats: { ...arcState().stats, heat: 10 } }),
      bakeryArc: { ...ensureBakeryArc(finaleState('oem')), oemCollapsed: false, quartersSinceDecision: 0 },
    };
    const adv = playStreetQuarter(pending, config);
    const entry = adv.state.streetJournal?.entries.find((e) => e.label.startsWith('许哲 · '));
    expect(entry?.label).toBe('许哲 · 班次与分红');
    expect(entry!.amount).toBeLessThanOrEqual(-2000);
    expect(adv.state.flags).toContain('xu_ending_flour');
  });

  it('节点 6 收束、分支 b 烘焙课/带徒班、送礼与端到端流程', () => {
    const craft = finaleState('craft_only');
    const acc = executeStreetShopAction(craft, config, 'rihe_bakery', 'xu_finale_b_accept');
    expect(isBakeryCraftTeachingUnlocked(acc.state)).toBe(true);
    expect(executeStreetShopAction(acc.state, config, 'rihe_bakery', 'xu_teach_bake').ok).toBe(true);
    expect(executeStreetShopAction(acc.state, config, 'rihe_bakery', 'xu_teach_class').cashDelta).toBe(160);

    let s = arcState({ turn: 3, npcFavorability: { [BAKERY_NPC_ID]: 46 } });
    expect(getBakeryArcOverview(s, config).npcTitle).toContain('许哲');
    expect(sendStreetBakeryGift(s, config).cashDelta).toBe(-300);
    expect(clearStreetBakeryUnread({ ...s, bakeryArc: { ...ensureBakeryArc(s), unreadNotice: 'x' } }).bakeryArc?.unreadNotice).toBeNull();

    s = executeStreetShopAction(s, config, 'rihe_bakery', 'xu_node2_check').state;
    s = { ...s, turn: 4 };
    s = executeStreetShopAction(s, config, 'rihe_bakery', 'xu_node4_contract').state;
    s = { ...s, turn: 5, npcFavorability: { ...s.npcFavorability, [BAKERY_NPC_ID]: 60 } };
    const q5 = evaluateBakeryArcOnQuarterAdvance(s, config, makeRng());
    const b = chooseStreetBakeryBranch(q5.state, config, 'partner');
    expect(b.cashDelta).toBe(-5000);
    const q6 = evaluateBakeryArcOnQuarterAdvance({ ...b.state, turn: 6 }, config, makeRng());
    expect(isBakeryFinaleAvailable(q6.state)).toBe(true);
    const fin = executeStreetShopAction(q6.state, config, 'rihe_bakery', 'xu_finale_a_expand');
    expect(fin.state.flags).toContain('xu_ending_oven');
    const q7 = evaluateBakeryArcOnQuarterAdvance({ ...fin.state, turn: 7 }, config, makeRng());
    expect(q7.state.cash - fin.state.cash).toBe(500);
  });
});
