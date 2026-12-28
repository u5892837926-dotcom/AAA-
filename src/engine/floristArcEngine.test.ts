import fs from 'node:fs';
import path from 'node:path';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  FloristArcBranch,
  FloristArcStage,
  GameConfigBundle,
  GameState,
} from '../types/game';
import {
  FLORIST_NPC_ID,
  chooseFloristOpportunityBranch,
  ensureFloristArc,
  evaluateFloristArcOnQuarterAdvance,
  getFloristArcOverview,
  getFloristFavorTier,
  getFloristHolidayPay,
  getFloristMorningPay,
  getFloristPartnerCost,
  getFloristTeachPay,
  getFloristWholesaleCost,
  hasFloristLiuBacking,
  interactWithFlorist,
  isFloristCoverAvailable,
  isFloristCraftTeachingUnlocked,
  isFloristFinaleAvailable,
  isFloristNode2Available,
  isFloristNode4Available,
  isFloristOpportunityReady,
} from './floristArcEngine';
import { ensureChenArc } from './chenArcEngine';
import { getNpcFavorability } from './npcEngine';
import type { Rng } from './rng';
import { migrateSaveState } from './storage';
import { journal, readThread } from './streetJournal';
import {
  chooseStreetChenBranch,
  chooseStreetFloristBranch,
  clearStreetFloristUnread,
  executeStreetShopAction,
  getStreetShopActions,
  resetStreetSession,
  sendStreetFloristGift,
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
    skills: { ...s.skills, craft: 1 },
    flags: [],
    npcFavorability: {
      ...(s.npcFavorability ?? {}),
      [FLORIST_NPC_ID]: 35,
      station_master_liu: 0,
      landlord: 0,
      neighbor_mei: 0,
      neighbor_qin: 0,
    },
    npcVisitedTurns: {},
    floristArc: {
      stage: 'acquainted',
      workShiftsCount: 1,
      metTurn: 2,
      nodesDone: ['node1'],
      totalEarned: 0,
      quartersSinceDecision: 0,
      unreadNotice: null,
      memoryNotes: [],
      partnerExpanded: false,
      wholesaleCollapsed: false,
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
    floristArc: {
      ...ensureFloristArc(s),
      stage: 'opportunity_ready',
      nodesDone: ['node1', 'node2', 'node4'],
      workShiftsCount: 3,
      opportunityTurn: 5,
    },
  };
}

function finaleState(branch: FloristArcBranch, over: Partial<GameState> = {}): GameState {
  const s = oppState(over);
  return {
    ...s,
    turn: 6,
    npcFavorability: { ...(s.npcFavorability ?? {}), [FLORIST_NPC_ID]: 70, ...(over.npcFavorability ?? {}) },
    floristArc: {
      ...ensureFloristArc(s),
      stage: `resolved_${branch}` as FloristArcStage,
      branch,
      decisionTurn: 5,
      quartersSinceDecision: 1,
      nodesDone: ['node1', 'node2', 'node4', 'node5'],
      wholesaleCollapsed: branch === 'wholesale',
    },
  };
}

describe('林穗线 · 基础、旧档迁移与好感三档', () => {
  it('旧存档无 floristArc：回落 unmet，季度结算不触发', () => {
    const legacy = { ...freshState, floristArc: undefined };
    const migrated = migrateSaveState(legacy, config);
    expect(migrated.floristArc).toBeUndefined();
    expect(ensureFloristArc(migrated).stage).toBe('unmet');
    expect(isFloristNode2Available(migrated)).toBe(false);
    expect(isFloristCoverAvailable(migrated)).toBe(false);
    expect(isFloristOpportunityReady(migrated)).toBe(false);
    const q = evaluateFloristArcOnQuarterAdvance(migrated, config, makeRng());
    expect(q.notice).toBeNull();
    expect(q.state.floristArc).toBeUndefined();
  });

  it('好感三档与班次费 ¥60-160 取档正确', () => {
    expect(getFloristFavorTier(0)).toBe('low');
    expect(getFloristFavorTier(29)).toBe('low');
    expect(getFloristFavorTier(30)).toBe('mid');
    expect(getFloristFavorTier(69)).toBe('mid');
    expect(getFloristFavorTier(70)).toBe('high');
    expect(getFloristFavorTier(100)).toBe('high');
    for (const [favor, morning, holiday, teach] of [
      [20, 60, 80, 60],
      [50, 90, 120, 110],
      [80, 130, 160, 160],
    ] as const) {
      const s = arcState({ npcFavorability: { [FLORIST_NPC_ID]: favor } });
      expect(getFloristMorningPay(s)).toBe(morning);
      expect(getFloristHolidayPay(s)).toBe(holiday);
      expect(getFloristTeachPay(s)).toBe(teach);
    }
    expect(
      getFloristHolidayPay(
        arcState({ npcFavorability: { [FLORIST_NPC_ID]: 50 }, skills: { ...freshState.skills, craft: 3 } }),
      ),
    ).toBe(130);
    expect(
      getFloristHolidayPay(
        arcState({ npcFavorability: { [FLORIST_NPC_ID]: 80 }, skills: { ...freshState.skills, craft: 5 } }),
      ),
    ).toBe(160);
  });
});

describe('林穗线 · 节点 1-4 与刘站长交汇', () => {
  it('节点 1 三个初识选项均可推进至 acquainted 并发来信', () => {
    const unmet = arcState({ turn: 1, floristArc: undefined, npcFavorability: { [FLORIST_NPC_ID]: 20 }, clockMinutes: 480 });
    const ids = getStreetShopActions(unmet, config, 'nanfeng_florist').map((a) => a.id);
    expect(ids).toEqual(expect.arrayContaining(['lin_meet_carry', 'lin_meet_trim', 'lin_meet_buy']));

    const carry = executeStreetShopAction(unmet, config, 'nanfeng_florist', 'lin_meet_carry');
    expect(carry.ok).toBe(true);
    expect(carry.cashDelta).toBe(60);
    expect(carry.state.clockMinutes).toBe(510);
    expect(getNpcFavorability(carry.state, FLORIST_NPC_ID)).toBe(25);
    expect(ensureFloristArc(carry.state).stage).toBe('acquainted');
    expect(journal(carry.state).letters.some((m) => m.from === FLORIST_NPC_ID)).toBe(true);
    expect(readThread(carry.state, FLORIST_NPC_ID).floristArc?.unreadNotice).toBeNull();

    const trim = interactWithFlorist(unmet, config, 'lin_meet_trim', makeRng());
    expect(trim.ok).toBe(true);
    expect(getNpcFavorability(trim.state, FLORIST_NPC_ID)).toBe(26);

    const buy = interactWithFlorist(unmet, config, 'lin_meet_buy', makeRng());
    expect(buy.ok).toBe(true);
    expect(buy.state.cash).toBe(unmet.cash - 30);
    expect(getNpcFavorability(buy.state, FLORIST_NPC_ID)).toBe(24);
  });

  it('节点 2 门槛与三选项，以及节点 2 劝阻 → 节点 4 额外 +4 回调', () => {
    const base = arcState({ turn: 3, npcFavorability: { [FLORIST_NPC_ID]: 30 } });
    expect(isFloristNode2Available({ ...base, turn: 2 })).toBe(false);
    expect(isFloristNode2Available({ ...base, npcFavorability: { [FLORIST_NPC_ID]: 29 } })).toBe(false);
    expect(isFloristNode2Available(base)).toBe(true);

    const warned = executeStreetShopAction(base, config, 'nanfeng_florist', 'lin_node2_warn');
    expect(warned.ok).toBe(true);
    expect(warned.state.flags).toContain('lin_deal_warned');
    expect(getNpcFavorability(warned.state, FLORIST_NPC_ID)).toBe(27);

    const s4 = {
      ...warned.state,
      turn: 4,
      npcFavorability: { ...warned.state.npcFavorability, [FLORIST_NPC_ID]: 50 },
    };
    expect(isFloristNode4Available(s4)).toBe(true);
    const n4 = executeStreetShopAction(s4, config, 'nanfeng_florist', 'lin_node4_contract');
    expect(n4.ok).toBe(true);
    expect(n4.state.flags).toContain('lin_contract_ok');
    expect(getNpcFavorability(n4.state, FLORIST_NPC_ID)).toBe(62); // +8 +4 回调
    expect(n4.message).toContain('上回你说得对');
  });

  it('节点 3 顶班每季限 1 次，请街坊看店下季送干花降压', () => {
    const s = arcState({ turn: 3, npcFavorability: { [FLORIST_NPC_ID]: 50 }, clockMinutes: 480 });
    const cover = executeStreetShopAction(s, config, 'nanfeng_florist', 'lin_cover_morning');
    expect(cover.ok).toBe(true);
    expect(cover.cashDelta).toBe(90);
    expect(cover.state.clockMinutes).toBe(660);
    expect(isFloristCoverAvailable(cover.state)).toBe(false);

    const nbrBefore = getNpcFavorability(s, 'neighbor_mei');
    const nbr = interactWithFlorist(s, config, 'lin_cover_neighbor', makeRng({ next: [0.1] }));
    expect(nbr.ok).toBe(true);
    expect(nbr.state.flags).toContain('lin_bouquet_pending');
    expect(getNpcFavorability(nbr.state, 'neighbor_mei')).toBe(nbrBefore + 1);
    const q = evaluateFloristArcOnQuarterAdvance({ ...nbr.state, turn: 4 }, config, makeRng());
    expect(q.notice).toContain('干花');
    expect(q.state.flags).not.toContain('lin_bouquet_pending');
  });

  it('刘站长交汇：节点 4 选 C 拿实锤，节点 6 维权追回 +¥500', () => {
    const base = arcState({
      turn: 4,
      npcFavorability: { [FLORIST_NPC_ID]: 50, station_master_liu: 40 },
      floristArc: { ...ensureFloristArc(arcState()), nodesDone: ['node1', 'node2'], workShiftsCount: 2 },
    });
    expect(hasFloristLiuBacking(base)).toBe(true);
    const rumor = executeStreetShopAction(base, config, 'nanfeng_florist', 'lin_node4_rumor');
    expect(rumor.ok).toBe(true);
    expect(rumor.state.flags).toContain('lin_rumor_hard_evidence');
    expect(rumor.message).toContain('烂库');

    const fin = finaleState('wholesale', { npcFavorability: { [FLORIST_NPC_ID]: 70, station_master_liu: 40 } });
    const help = executeStreetShopAction(fin, config, 'nanfeng_florist', 'lin_finale_c_help');
    expect(help.ok).toBe(true);
    expect(help.cashDelta).toBeGreaterThanOrEqual(1500);
    expect(help.cashDelta).toBeLessThanOrEqual(2500);
    expect(help.message).toContain('多追回 ¥500');
  });
});

describe('林穗线 · 节点 5 四分支、陈姐交汇与跨季结算', () => {
  it('合资成本受好感档位、合同与陈姐分支影响', () => {
    const mid = oppState({ npcFavorability: { [FLORIST_NPC_ID]: 60 } });
    const high = oppState({ npcFavorability: { [FLORIST_NPC_ID]: 75 } });
    expect(getFloristPartnerCost(mid)).toBe(6000);
    expect(getFloristPartnerCost(high)).toBe(3000);
    expect(getFloristPartnerCost({ ...mid, flags: ['lin_contract_ok'] })).toBe(5000);
    expect(getFloristPartnerCost({ ...high, flags: ['lin_contract_ok', 'chen_branch_keep_agent'] })).toBe(1000);
    expect(getFloristWholesaleCost({ ...mid, flags: ['lin_followed_in'] })).toBe(1000);

    const chenReady = { ...mid, cash: 30000, chenArc: { ...ensureChenArc(mid), stage: 'opportunity_ready' as const } };
    const broker = chooseStreetChenBranch(chenReady, config, 'broker');
    expect(getFloristPartnerCost(broker.state)).toBe(6500);
  });

  it('四分支切换与刘站长实锤提前落定团购烂库', () => {
    const s = oppState({ npcFavorability: { [FLORIST_NPC_ID]: 65 } });
    expect(chooseStreetFloristBranch(s, config, 'partner').cashDelta).toBe(-6000);
    expect(chooseStreetFloristBranch(s, config, 'craft_only').state.flags).toContain('lin_craft_only');
    expect(chooseStreetFloristBranch(s, config, 'split').state.flags).toContain('lin_split');

    const withLiu = oppState({ npcFavorability: { [FLORIST_NPC_ID]: 65, station_master_liu: 35 } });
    const ws = chooseFloristOpportunityBranch(withLiu, config, 'wholesale', makeRng());
    expect(ws.ok).toBe(true);
    expect(ws.state.flags).toContain('lin_wholesale_collapsed');
    expect(ensureFloristArc(ws.state).wholesaleCollapsed).toBe(true);
  });

  it('节点 6 与分支 b 插花课/带徒班，结算面板保留「林穗 · 班次与分红」行名', () => {
    const craft = finaleState('craft_only');
    const accepted = executeStreetShopAction(craft, config, 'nanfeng_florist', 'lin_finale_b_accept');
    expect(accepted.ok).toBe(true);
    expect(isFloristCraftTeachingUnlocked(accepted.state)).toBe(true);
    const t1 = executeStreetShopAction(accepted.state, config, 'nanfeng_florist', 'lin_teach_craft');
    expect(t1.ok).toBe(true);
    const t2 = executeStreetShopAction(t1.state, config, 'nanfeng_florist', 'lin_teach_class');
    expect(t2.ok).toBe(true);
    expect(t2.cashDelta).toBe(160);

    const wsBase = finaleState('wholesale', {
      npcFavorability: { [FLORIST_NPC_ID]: 70 },
      stats: { ...arcState().stats, heat: 10 },
    });
    const wsPending = {
      ...wsBase,
      floristArc: { ...ensureFloristArc(wsBase), wholesaleCollapsed: false, quartersSinceDecision: 0 },
    };
    const adv = playStreetQuarter(wsPending, config);
    const entry = adv.state.streetJournal?.entries.find((e) => e.label.startsWith('林穗 · '));
    expect(entry?.label).toBe('林穗 · 班次与分红');
    expect(entry!.amount).toBeLessThanOrEqual(-2000);
    expect(adv.state.flags).toContain('lin_ending_wither');
  });

  it('手机送礼与未读清理、总览与端到端流程', () => {
    let s = arcState({ turn: 3, npcFavorability: { [FLORIST_NPC_ID]: 46 }, clockMinutes: 600 });
    expect(getFloristArcOverview(s, config).npcTitle).toContain('林穗');
    const gift = sendStreetFloristGift(s, config);
    expect(gift.ok).toBe(true);
    expect(gift.cashDelta).toBe(-300);
    expect(getNpcFavorability(gift.state, FLORIST_NPC_ID)).toBe(51);

    const withNotice = { ...s, floristArc: { ...ensureFloristArc(s), unreadNotice: '林穗来信' } };
    expect(clearStreetFloristUnread(withNotice).floristArc?.unreadNotice).toBeNull();

    // 全流程：节点 2 → 4 → 5 → 6 → 结局「南风常开」
    s = executeStreetShopAction(s, config, 'nanfeng_florist', 'lin_node2_check').state;
    s = { ...s, turn: 4 };
    s = executeStreetShopAction(s, config, 'nanfeng_florist', 'lin_node4_contract').state;
    s = { ...s, turn: 5, npcFavorability: { ...s.npcFavorability, [FLORIST_NPC_ID]: 60 } };
    const q5 = evaluateFloristArcOnQuarterAdvance(s, config, makeRng());
    expect(ensureFloristArc(q5.state).stage).toBe('opportunity_ready');
    const b = executeStreetShopAction(q5.state, config, 'nanfeng_florist', 'lin_branch_partner');
    expect(b.cashDelta).toBe(-5000);
    const q6 = evaluateFloristArcOnQuarterAdvance({ ...b.state, turn: 6 }, config, makeRng());
    expect(q6.state.cash - b.state.cash).toBe(300);
    expect(isFloristFinaleAvailable(q6.state)).toBe(true);
    const fin = executeStreetShopAction(q6.state, config, 'nanfeng_florist', 'lin_finale_a_expand');
    expect(fin.ok).toBe(true);
    expect(fin.state.flags).toContain('lin_ending_bloom');
    const q7 = evaluateFloristArcOnQuarterAdvance({ ...fin.state, turn: 7 }, config, makeRng());
    expect(q7.state.cash - fin.state.cash).toBe(500);
    expect(config.endings.find((e) => e.id === 'ending_lin_bloom')?.title).toBe('南风常开');
  });
});
