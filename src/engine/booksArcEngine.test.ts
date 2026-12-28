import fs from 'node:fs';
import path from 'node:path';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BooksArcBranch, BooksArcStage, GameConfigBundle, GameState } from '../types/game';
import {
  BOOKS_NPC_ID,
  chooseBooksOpportunityBranch,
  ensureBooksArc,
  evaluateBooksArcOnQuarterAdvance,
  getBooksArcOverview,
  getBooksExamPay,
  getBooksFavorTier,
  getBooksPartnerCost,
  getBooksPirateCost,
  getBooksQuietPay,
  getBooksTeachPay,
  hasBooksZhouBacking,
  interactWithBooks,
  isBooksCoverAvailable,
  isBooksCraftTeachingUnlocked,
  isBooksFinaleAvailable,
  isBooksNode2Available,
  isBooksNode4Available,
  isBooksOpportunityReady,
} from './booksArcEngine';
import { getNpcFavorability } from './npcEngine';
import type { Rng } from './rng';
import { migrateSaveState } from './storage';
import { journal, readThread } from './streetJournal';
import {
  chooseStreetBooksBranch,
  clearStreetBooksUnread,
  executeStreetShopAction,
  getStreetShopActions,
  resetStreetSession,
  sendStreetBooksGift,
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
    skills: { ...s.skills, eloquence: 1, finance: 1 },
    flags: [],
    npcFavorability: {
      ...(s.npcFavorability ?? {}),
      [BOOKS_NPC_ID]: 35,
      auntie_wang: 20,
      district_cop: 0,
      neighbor_qin: 0,
      neighbor_mei: 0,
    },
    npcVisitedTurns: {},
    booksArc: {
      stage: 'acquainted',
      workShiftsCount: 1,
      metTurn: 2,
      nodesDone: ['node1'],
      totalEarned: 0,
      quartersSinceDecision: 0,
      unreadNotice: null,
      memoryNotes: [],
      partnerExpanded: false,
      pirateCollapsed: false,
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
    booksArc: {
      ...ensureBooksArc(s),
      stage: 'opportunity_ready',
      nodesDone: ['node1', 'node2', 'node4'],
      workShiftsCount: 3,
      opportunityTurn: 5,
    },
  };
}

function finaleState(branch: BooksArcBranch, over: Partial<GameState> = {}): GameState {
  const s = oppState(over);
  return {
    ...s,
    turn: 6,
    npcFavorability: { ...(s.npcFavorability ?? {}), [BOOKS_NPC_ID]: 70, ...(over.npcFavorability ?? {}) },
    booksArc: {
      ...ensureBooksArc(s),
      stage: `resolved_${branch}` as BooksArcStage,
      branch,
      decisionTurn: 5,
      quartersSinceDecision: 1,
      nodesDone: ['node1', 'node2', 'node4', 'node5'],
      pirateCollapsed: branch === 'pirate',
    },
  };
}

describe('何老师线 · 基础、旧档迁移与好感三档', () => {
  it('旧存档无 booksArc：回落 unmet，季度结算不触发', () => {
    const legacy = { ...freshState, booksArc: undefined };
    const migrated = migrateSaveState(legacy, config);
    expect(migrated.booksArc).toBeUndefined();
    expect(ensureBooksArc(migrated).stage).toBe('unmet');
    expect(isBooksNode2Available(migrated)).toBe(false);
    expect(isBooksCoverAvailable(migrated)).toBe(false);
    expect(isBooksOpportunityReady(migrated)).toBe(false);
    expect(evaluateBooksArcOnQuarterAdvance(migrated, config, makeRng()).notice).toBeNull();
  });

  it('好感三档与班次费 ¥60-160 取档正确', () => {
    expect(getBooksFavorTier(0)).toBe('low');
    expect(getBooksFavorTier(29)).toBe('low');
    expect(getBooksFavorTier(30)).toBe('mid');
    expect(getBooksFavorTier(69)).toBe('mid');
    expect(getBooksFavorTier(70)).toBe('high');
    expect(getBooksFavorTier(100)).toBe('high');
    for (const [favor, quiet, exam, teach] of [
      [20, 60, 80, 60],
      [50, 90, 120, 110],
      [80, 130, 160, 160],
    ] as const) {
      const s = arcState({ npcFavorability: { [BOOKS_NPC_ID]: favor } });
      expect(getBooksQuietPay(s)).toBe(quiet);
      expect(getBooksExamPay(s)).toBe(exam);
      expect(getBooksTeachPay(s)).toBe(teach);
    }
    expect(
      getBooksExamPay(
        arcState({ npcFavorability: { [BOOKS_NPC_ID]: 50 }, skills: { ...freshState.skills, finance: 3 } }),
      ),
    ).toBe(130);
    expect(
      getBooksExamPay(
        arcState({ npcFavorability: { [BOOKS_NPC_ID]: 80 }, skills: { ...freshState.skills, eloquence: 5 } }),
      ),
    ).toBe(160);
  });
});

describe('何老师线 · 节点 1-6、王婶与老周交汇', () => {
  it('节点 1 初识与来信、时钟单推', () => {
    const unmet = arcState({ turn: 1, booksArc: undefined, npcFavorability: { [BOOKS_NPC_ID]: 20 }, clockMinutes: 540 });
    const ids = getStreetShopActions(unmet, config, 'dongqiao_books').map((a) => a.id);
    expect(ids).toEqual(expect.arrayContaining(['he_meet_sort', 'he_meet_ledger', 'he_meet_buy']));
    const res = executeStreetShopAction(unmet, config, 'dongqiao_books', 'he_meet_sort');
    expect(res.ok).toBe(true);
    expect(res.cashDelta).toBe(60);
    expect(res.state.clockMinutes).toBe(570);
    expect(ensureBooksArc(res.state).stage).toBe('acquainted');
    expect(journal(res.state).letters.some((m) => m.from === BOOKS_NPC_ID)).toBe(true);
    expect(readThread(res.state, BOOKS_NPC_ID).booksArc?.unreadNotice).toBeNull();
  });

  it('节点 2 劝阻 → 节点 4 额外 +4 回调，及老周实锤', () => {
    const base = arcState({ turn: 3, npcFavorability: { [BOOKS_NPC_ID]: 30, district_cop: 35 } });
    expect(isBooksNode2Available({ ...base, turn: 2 })).toBe(false);
    const warned = executeStreetShopAction(base, config, 'dongqiao_books', 'he_node2_warn');
    expect(warned.ok).toBe(true);
    expect(warned.state.flags).toContain('he_print_warned');
    const s4 = {
      ...warned.state,
      turn: 4,
      npcFavorability: { ...warned.state.npcFavorability, [BOOKS_NPC_ID]: 50, district_cop: 35 },
    };
    expect(isBooksNode4Available(s4)).toBe(true);
    expect(hasBooksZhouBacking(s4)).toBe(true);
    const rumor = executeStreetShopAction(s4, config, 'dongqiao_books', 'he_node4_rumor');
    expect(rumor.ok).toBe(true);
    expect(rumor.state.flags).toContain('he_rumor_hard_evidence');
    expect(getNpcFavorability(rumor.state, BOOKS_NPC_ID)).toBe(57); // +3 +4
    expect(rumor.message).toContain('查扣清单');
  });

  it('节点 3 代班限次与邻里旧书摘回礼', () => {
    const s = arcState({ turn: 3, npcFavorability: { [BOOKS_NPC_ID]: 50 }, clockMinutes: 540 });
    const cover = executeStreetShopAction(s, config, 'dongqiao_books', 'he_cover_quiet');
    expect(cover.cashDelta).toBe(90);
    expect(cover.state.clockMinutes).toBe(720);
    expect(isBooksCoverAvailable(cover.state)).toBe(false);

    const nbr = interactWithBooks(s, config, 'he_cover_neighbor', makeRng({ next: [0.1] }));
    expect(nbr.state.flags).toContain('he_book_pending');
    const q = evaluateBooksArcOnQuarterAdvance({ ...nbr.state, turn: 4 }, config, makeRng());
    expect(q.notice).toContain('旧书摘');
  });

  it('王婶交汇：好感 ≥50 或婉拒分支减 ¥1,000，挖角反目加 ¥500', () => {
    const mid = oppState({ npcFavorability: { [BOOKS_NPC_ID]: 60, auntie_wang: 20 } });
    expect(getBooksPartnerCost(mid)).toBe(6000);
    expect(getBooksPartnerCost({ ...mid, npcFavorability: { ...mid.npcFavorability, auntie_wang: 50 } })).toBe(5000);
    expect(getBooksPartnerCost({ ...mid, flags: ['wang_branch_decline', 'he_contract_ok'] })).toBe(4000);
    expect(getBooksPartnerCost({ ...mid, flags: ['wang_branch_poach'] })).toBe(6500);
    expect(getBooksPirateCost({ ...mid, flags: ['he_followed_in'] })).toBe(1000);
  });

  it('四分支、老周实锤提前查扣与跨季结算行名保留', () => {
    const withZhou = oppState({ npcFavorability: { [BOOKS_NPC_ID]: 65, district_cop: 40 } });
    const p = chooseBooksOpportunityBranch(withZhou, config, 'pirate', makeRng());
    expect(p.ok).toBe(true);
    expect(p.state.flags).toContain('he_pirate_collapsed');

    const piratePending = {
      ...finaleState('pirate', { npcFavorability: { [BOOKS_NPC_ID]: 70 }, stats: { ...arcState().stats, heat: 10 } }),
      booksArc: { ...ensureBooksArc(finaleState('pirate')), pirateCollapsed: false, quartersSinceDecision: 0 },
    };
    const adv = playStreetQuarter(piratePending, config);
    const entry = adv.state.streetJournal?.entries.find((e) => e.label.startsWith('何老师 · '));
    expect(entry?.label).toBe('何老师 · 班次与分红');
    expect(entry!.amount).toBeLessThanOrEqual(-2000);
    expect(adv.state.flags).toContain('he_ending_shutters');
  });

  it('节点 6 收束、分支 b 读书课/讲习、送礼与端到端流程', () => {
    const craft = finaleState('craft_only');
    const acc = executeStreetShopAction(craft, config, 'dongqiao_books', 'he_finale_b_accept');
    expect(isBooksCraftTeachingUnlocked(acc.state)).toBe(true);
    expect(executeStreetShopAction(acc.state, config, 'dongqiao_books', 'he_teach_read').ok).toBe(true);
    expect(executeStreetShopAction(acc.state, config, 'dongqiao_books', 'he_teach_class').cashDelta).toBe(160);

    let s = arcState({ turn: 3, npcFavorability: { [BOOKS_NPC_ID]: 46, auntie_wang: 20 } });
    expect(getBooksArcOverview(s, config).npcTitle).toContain('何老师');
    expect(sendStreetBooksGift(s, config).cashDelta).toBe(-300);
    expect(clearStreetBooksUnread({ ...s, booksArc: { ...ensureBooksArc(s), unreadNotice: 'x' } }).booksArc?.unreadNotice).toBeNull();

    s = executeStreetShopAction(s, config, 'dongqiao_books', 'he_node2_check').state;
    s = { ...s, turn: 4 };
    s = executeStreetShopAction(s, config, 'dongqiao_books', 'he_node4_contract').state;
    s = { ...s, turn: 5, npcFavorability: { ...s.npcFavorability, [BOOKS_NPC_ID]: 60, auntie_wang: 20 } };
    const q5 = evaluateBooksArcOnQuarterAdvance(s, config, makeRng());
    const b = chooseStreetBooksBranch(q5.state, config, 'partner');
    expect(b.cashDelta).toBe(-5000);
    const q6 = evaluateBooksArcOnQuarterAdvance({ ...b.state, turn: 6 }, config, makeRng());
    expect(isBooksFinaleAvailable(q6.state)).toBe(true);
    const fin = executeStreetShopAction(q6.state, config, 'dongqiao_books', 'he_finale_a_expand');
    expect(fin.state.flags).toContain('he_ending_lamp');
    const q7 = evaluateBooksArcOnQuarterAdvance({ ...fin.state, turn: 7 }, config, makeRng());
    expect(q7.state.cash - fin.state.cash).toBe(500);
  });
});
