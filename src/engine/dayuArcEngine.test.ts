import fs from 'node:fs';
import path from 'node:path';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DayuArcBranch, DayuArcStage, DayuArcState, GameConfigBundle, GameState } from '../types/game';
import {
  DAYU_NPC_ID,
  chooseDayuOpportunityBranch,
  clearDayuUnreadNotice,
  ensureDayuArc,
  evaluateDayuArcOnQuarterAdvance,
  getDayuArcOverview,
  getDayuFavorTier,
  getDayuFranchiseCost,
  getDayuLunchPay,
  getDayuMorningPay,
  getDayuPartnerCost,
  getDayuTeachPay,
  hasDayuZhouBacking,
  interactWithDayu,
  isDayuCoverAvailable,
  isDayuCraftTeachingUnlocked,
  isDayuFinaleAvailable,
  isDayuNode2Available,
  isDayuNode4Available,
  isDayuOpportunityReady,
  sendGiftToDayuViaPhone,
} from './dayuArcEngine';
import { getNpcFavorability } from './npcEngine';
import type { Rng } from './rng';
import { migrateSaveState } from './storage';
import { journal, readThread } from './streetJournal';
import {
  chooseStreetChenBranch,
  chooseStreetDayuBranch,
  clearStreetDayuUnread,
  executeStreetShopAction,
  getStreetShopActions,
  resetStreetSession,
  sendStreetDayuGift,
} from './streetSession';
import { ensureChenArc } from './chenArcEngine';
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
  const base: GameState = {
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
      old_classmate: 35,
      landlord: 0,
      district_cop: 0,
      neighbor_mei: 0,
      neighbor_ma: 0,
    },
    npcVisitedTurns: {},
    dayuShift: { status: 'order', receipt: '回访', turn: 2, followupReceipt: '回访回执' },
    dayuArc: {
      stage: 'acquainted',
      workShiftsCount: 1,
      metTurn: 2,
      nodesDone: ['followup'],
      totalEarned: 0,
      quartersSinceDecision: 0,
      unreadNotice: null,
      memoryNotes: [],
      partnerExpanded: false,
      franchiseCollapsed: false,
      paperDividendTotal: 0,
      craftSessions: 0,
    },
  };
  return { ...base, ...over };
}

function oppState(over: Partial<GameState> = {}): GameState {
  const s = arcState(over);
  const arc = ensureDayuArc(s);
  return {
    ...s,
    turn: 5,
    dayuArc: {
      ...arc,
      stage: 'opportunity_ready',
      nodesDone: ['followup', 'node2', 'node4'],
      workShiftsCount: 3,
      opportunityTurn: 5,
    },
  };
}

function finaleState(branch: DayuArcBranch, over: Partial<GameState> = {}): GameState {
  const s = oppState(over);
  const arc = ensureDayuArc(s);
  return {
    ...s,
    turn: 6,
    npcFavorability: { old_classmate: 70, ...(over.npcFavorability ?? {}) },
    dayuArc: {
      ...arc,
      stage: `resolved_${branch}` as DayuArcStage,
      branch,
      decisionTurn: 5,
      quartersSinceDecision: 1,
      nodesDone: ['followup', 'node2', 'node4', 'node5'],
      franchiseCollapsed: branch === 'franchise',
    },
  };
}

describe('大宇线 · 基础与旧档迁移', () => {
  it('新档没有 dayuArc / 回访：ensureDayuArc 回落 unmet，季度结算不启动', () => {
    const s = arcState({ dayuArc: undefined, dayuShift: undefined });
    const arc = ensureDayuArc(s);
    expect(arc.stage).toBe('unmet');
    expect(arc.nodesDone).toEqual([]);
    expect(arc.totalEarned).toBe(0);
    expect(isDayuNode2Available(s)).toBe(false);
    expect(isDayuCoverAvailable(s)).toBe(false);
    expect(isDayuOpportunityReady(s)).toBe(false);
    const q = evaluateDayuArcOnQuarterAdvance(s, config, makeRng());
    expect(q.notice).toBeNull();
    expect(q.state.dayuArc).toBeUndefined();
  });

  it('旧档已完成回访（dayuShift.followupReceipt）但无 dayuArc：直接进入 acquainted，节点 1 记为完成', () => {
    const s = arcState({ dayuArc: undefined });
    const arc = ensureDayuArc(s);
    expect(arc.stage).toBe('acquainted');
    expect(arc.nodesDone).toEqual(['followup']);
    expect(arc.metTurn).toBe(3);
    expect(arc.workShiftsCount).toBe(1);
    // 第 3 季、好感 30 → 节点 2 立即可用
    const ready = { ...s, npcFavorability: { ...s.npcFavorability, old_classmate: 30 } };
    expect(isDayuNode2Available(ready)).toBe(true);
  });

  it('好感三档与班次费取档', () => {
    expect(getDayuFavorTier(0)).toBe('low');
    expect(getDayuFavorTier(29)).toBe('low');
    expect(getDayuFavorTier(30)).toBe('mid');
    expect(getDayuFavorTier(69)).toBe('mid');
    expect(getDayuFavorTier(70)).toBe('high');
    expect(getDayuFavorTier(100)).toBe('high');
    for (const [favor, morning, lunch] of [
      [20, 60, 80],
      [50, 90, 120],
      [80, 130, 160],
    ] as const) {
      const s = arcState({ npcFavorability: { old_classmate: favor } });
      expect(getDayuMorningPay(s)).toBe(morning);
      expect(getDayuLunchPay(s)).toBe(lunch);
    }
    // 厨艺 ≥3 午市 +¥10，封顶 ¥160
    expect(getDayuLunchPay(arcState({ npcFavorability: { old_classmate: 50 }, skills: { ...freshState.skills, cooking: 3 } }))).toBe(130);
    expect(getDayuLunchPay(arcState({ npcFavorability: { old_classmate: 80 }, skills: { ...freshState.skills, cooking: 5 } }))).toBe(160);
    expect(getDayuTeachPay(arcState({ npcFavorability: { old_classmate: 20 } }))).toBe(60);
    expect(getDayuTeachPay(arcState({ npcFavorability: { old_classmate: 80 } }))).toBe(160);
  });
});

describe('大宇线 · 节点 2 吧台角落的“内部消息”', () => {
  it('门槛：第 3 季起、好感 ≥30、回访完成、仅一次', () => {
    const base = arcState();
    expect(isDayuNode2Available({ ...base, turn: 2 })).toBe(false);
    expect(isDayuNode2Available({ ...base, npcFavorability: { old_classmate: 29 } })).toBe(false);
    expect(isDayuNode2Available({ ...base, dayuArc: { ...ensureDayuArc(base), nodesDone: [] } })).toBe(false);
    expect(isDayuNode2Available({ ...base, npcFavorability: { old_classmate: 30 } })).toBe(true);
  });

  it('A 陪听招商会看合同：60 分钟、体力 -4、压力 +2、好感 +4、flag dayu_vc_checked', () => {
    const s = arcState({ npcFavorability: { old_classmate: 30 }, clockMinutes: 600 });
    const res = interactWithDayu(s, config, 'dayu_node2_check', makeRng());
    expect(res.ok).toBe(true);
    expect(res.state.clockMinutes).toBe(660);
    expect(res.state.stats.stamina).toBe(s.stats.stamina - 4);
    expect(res.state.stats.stress).toBe(s.stats.stress + 2);
    expect(getNpcFavorability(res.state, DAYU_NPC_ID)).toBe(34);
    expect(res.state.flags).toContain('dayu_vc_checked');
    expect(ensureDayuArc(res.state).nodesDone).toContain('node2');
    expect(ensureDayuArc(res.state).workShiftsCount).toBe(2);
    // 三选一都推进：节点 2 完成后不可再选
    expect(isDayuNode2Available(res.state)).toBe(false);
    expect(interactWithDayu(res.state, config, 'dayu_node2_warn', makeRng()).ok).toBe(false);
  });

  it('B 直说别碰：10 分钟、压力 -1、好感 -3、flag dayu_vc_warned', () => {
    const s = arcState({ npcFavorability: { old_classmate: 40 }, clockMinutes: 600 });
    const res = interactWithDayu(s, config, 'dayu_node2_warn', makeRng());
    expect(res.ok).toBe(true);
    expect(res.state.clockMinutes).toBe(610);
    expect(res.state.stats.stress).toBe(s.stats.stress - 1);
    expect(getNpcFavorability(res.state, DAYU_NPC_ID)).toBe(37);
    expect(res.state.flags).toContain('dayu_vc_warned');
    expect(ensureDayuArc(res.state).nodesDone).toContain('node2');
  });

  it('C 借他 ¥200 试水：10 分钟、现金 -200、好感 +6、flag dayu_vc_smallbet；现金不足失败', () => {
    const s = arcState({ npcFavorability: { old_classmate: 40 }, clockMinutes: 600 });
    const res = interactWithDayu(s, config, 'dayu_node2_bet', makeRng());
    expect(res.ok).toBe(true);
    expect(res.state.clockMinutes).toBe(610);
    expect(res.state.cash).toBe(s.cash - 200);
    expect(getNpcFavorability(res.state, DAYU_NPC_ID)).toBe(46);
    expect(res.state.flags).toContain('dayu_vc_smallbet');
    const poor = { ...s, cash: 199 };
    expect(interactWithDayu(poor, config, 'dayu_node2_bet', makeRng())).toMatchObject({ ok: false, state: poor });
  });
});

describe('大宇线 · 节点 3 代班（每季 1 次，不计节点进度）', () => {
  it('门槛：第 3 季起、好感 ≥35、acquainted；每季只能代一次', () => {
    const s = arcState({ npcFavorability: { old_classmate: 35 }, turn: 3 });
    expect(isDayuCoverAvailable(s)).toBe(true);
    expect(isDayuCoverAvailable({ ...s, turn: 2 })).toBe(false);
    expect(isDayuCoverAvailable({ ...s, npcFavorability: { old_classmate: 34 } })).toBe(false);
    const res = interactWithDayu(s, config, 'dayu_cover_morning', makeRng());
    expect(res.ok).toBe(true);
    expect(isDayuCoverAvailable(res.state)).toBe(false);
    expect(interactWithDayu(res.state, config, 'dayu_cover_lunch', makeRng()).ok).toBe(false);
    expect(isDayuCoverAvailable({ ...res.state, turn: 4 })).toBe(true);
  });

  it('A 顶早班：180 分钟、精力 -1、体力 -8、压力 +2、班次费按档、好感 +4、不计节点', () => {
    const s = arcState({ npcFavorability: { old_classmate: 35 }, clockMinutes: 480 });
    const res = interactWithDayu(s, config, 'dayu_cover_morning', makeRng());
    expect(res.ok).toBe(true);
    expect(res.state.clockMinutes).toBe(660);
    expect(res.state.stats.energy).toBe(s.stats.energy - 1);
    expect(res.state.stats.stamina).toBe(s.stats.stamina - 8);
    expect(res.state.stats.stress).toBe(s.stats.stress + 2);
    expect(res.state.cash).toBe(s.cash + 90);
    expect(res.state.statsSummary.totalEarned).toBe(s.statsSummary.totalEarned + 90);
    expect(res.state.partTimeIncomeThisTurn).toBe(90);
    expect(getNpcFavorability(res.state, DAYU_NPC_ID)).toBe(39);
    expect(ensureDayuArc(res.state).nodesDone).toEqual(['followup']);
    expect(ensureDayuArc(res.state).workShiftsCount).toBe(1);
    expect(ensureDayuArc(res.state).totalEarned).toBe(90);
    // 低档（好感 <30）时代班尚未开放；高档取 ¥130
    const low = interactWithDayu({ ...s, npcFavorability: { old_classmate: 25 } }, config, 'dayu_cover_morning', makeRng());
    expect(low.ok).toBe(false);
    const high = interactWithDayu({ ...s, npcFavorability: { old_classmate: 75 } }, config, 'dayu_cover_morning', makeRng());
    expect(high.state.cash - s.cash).toBe(130);
  });

  it('B 顶午市高峰班：180 分钟、精力 -1、体力 -10、压力 +3、班次费按档（厨艺 ≥3 再 +10 封顶 160）、好感 +6', () => {
    const s = arcState({ npcFavorability: { old_classmate: 50 }, clockMinutes: 600 });
    const res = interactWithDayu(s, config, 'dayu_cover_lunch', makeRng());
    expect(res.ok).toBe(true);
    expect(res.state.clockMinutes).toBe(780);
    expect(res.state.stats.energy).toBe(s.stats.energy - 1);
    expect(res.state.stats.stamina).toBe(s.stats.stamina - 10);
    expect(res.state.stats.stress).toBe(s.stats.stress + 3);
    expect(res.state.cash).toBe(s.cash + 120);
    expect(getNpcFavorability(res.state, DAYU_NPC_ID)).toBe(56);
    const cook3 = interactWithDayu(
      { ...s, skills: { ...s.skills, cooking: 3 } },
      config,
      'dayu_cover_lunch',
      makeRng(),
    );
    expect(cook3.state.cash - s.cash).toBe(130);
    const highCook = interactWithDayu(
      { ...s, npcFavorability: { old_classmate: 80 }, skills: { ...s.skills, cooking: 6 } },
      config,
      'dayu_cover_lunch',
      makeRng(),
    );
    expect(highCook.state.cash - s.cash).toBe(160);
  });

  it('C 帮找街坊代班：20 分钟、无班次费、好感 +2、梅姨或马叔好感 +1；下一季多带一份早点（一次性压力 -2）', () => {
    const s = arcState({ npcFavorability: { old_classmate: 40, neighbor_mei: 0, neighbor_ma: 0 }, clockMinutes: 600 });
    const mei = interactWithDayu(s, config, 'dayu_cover_neighbor', makeRng({ next: [0.1] }));
    expect(mei.ok).toBe(true);
    expect(mei.state.clockMinutes).toBe(620);
    expect(mei.state.cash).toBe(s.cash);
    expect(getNpcFavorability(mei.state, DAYU_NPC_ID)).toBe(42);
    expect(getNpcFavorability(mei.state, 'neighbor_mei')).toBe(1);
    expect(getNpcFavorability(mei.state, 'neighbor_ma')).toBe(0);
    expect(mei.state.flags).toContain('dayu_breakfast_pending');

    const ma = interactWithDayu(s, config, 'dayu_cover_neighbor', makeRng({ next: [0.9] }));
    expect(getNpcFavorability(ma.state, 'neighbor_ma')).toBe(1);
    expect(getNpcFavorability(ma.state, 'neighbor_mei')).toBe(0);

    const q1 = evaluateDayuArcOnQuarterAdvance({ ...mei.state, turn: 4 }, config, makeRng());
    expect(q1.state.stats.stress).toBe(mei.state.stats.stress - 2);
    expect(q1.state.flags).not.toContain('dayu_breakfast_pending');
    expect(q1.notice).toContain('早点');
    const q2 = evaluateDayuArcOnQuarterAdvance({ ...q1.state, turn: 5 }, config, makeRng());
    expect(q2.state.stats.stress).toBe(q1.state.stats.stress);
  });
});

describe('大宇线 · 节点 4 加盟商的电话', () => {
  function node2Done(over: Partial<GameState> = {}): GameState {
    const s = arcState({ turn: 4, npcFavorability: { old_classmate: 50 }, ...over });
    return { ...s, dayuArc: { ...ensureDayuArc(s), nodesDone: ['followup', 'node2'], workShiftsCount: 2 } };
  }

  it('门槛：第 4 季起、好感 ≥50、完成节点 2', () => {
    const s = node2Done();
    expect(isDayuNode4Available(s)).toBe(true);
    expect(isDayuNode4Available({ ...s, turn: 3 })).toBe(false);
    expect(isDayuNode4Available({ ...s, npcFavorability: { old_classmate: 49 } })).toBe(false);
    expect(isDayuNode4Available({ ...s, dayuArc: { ...ensureDayuArc(s), nodesDone: ['followup'] } })).toBe(false);
  });

  it('A 逐条对合同：90 分钟、体力 -6、压力 +1、好感 +8、dayu_contract_ok', () => {
    const s = node2Done({ clockMinutes: 600 });
    const res = interactWithDayu(s, config, 'dayu_node4_contract', makeRng());
    expect(res.ok).toBe(true);
    expect(res.state.clockMinutes).toBe(690);
    expect(res.state.stats.stamina).toBe(s.stats.stamina - 6);
    expect(res.state.stats.stress).toBe(s.stats.stress + 1);
    expect(getNpcFavorability(res.state, DAYU_NPC_ID)).toBe(58);
    expect(res.state.flags).toContain('dayu_contract_ok');
    expect(ensureDayuArc(res.state).nodesDone).toContain('node4');
  });

  it('B 借他 ¥500 周转劝守店：10 分钟、现金 -500、好感 +5、压力 -2、dayu_stay_loan', () => {
    const s = node2Done({ clockMinutes: 600 });
    const res = interactWithDayu(s, config, 'dayu_node4_loan', makeRng());
    expect(res.ok).toBe(true);
    expect(res.state.clockMinutes).toBe(610);
    expect(res.state.cash).toBe(s.cash - 500);
    expect(res.state.stats.stress).toBe(s.stats.stress - 2);
    expect(getNpcFavorability(res.state, DAYU_NPC_ID)).toBe(55);
    expect(res.state.flags).toContain('dayu_stay_loan');
  });

  it('C 只告诉风声：30 分钟、好感 +3、dayu_rumor_told；老周好感 ≥35 时额外拿到堵门实锤', () => {
    const s = node2Done({ clockMinutes: 600 });
    const plain = interactWithDayu(s, config, 'dayu_node4_rumor', makeRng());
    expect(plain.ok).toBe(true);
    expect(plain.state.clockMinutes).toBe(630);
    expect(getNpcFavorability(plain.state, DAYU_NPC_ID)).toBe(53);
    expect(plain.state.flags).toContain('dayu_rumor_told');
    expect(plain.state.flags).not.toContain('dayu_rumor_hard_evidence');

    const backed = node2Done({ npcFavorability: { old_classmate: 50, district_cop: 35 } });
    expect(hasDayuZhouBacking(backed)).toBe(true);
    const res = interactWithDayu(backed, config, 'dayu_node4_rumor', makeRng());
    expect(res.state.flags).toContain('dayu_rumor_hard_evidence');
    expect(res.message).toContain('堵过门');
    const lowZhou = node2Done({ npcFavorability: { old_classmate: 50, district_cop: 34 } });
    expect(interactWithDayu(lowZhou, config, 'dayu_node4_rumor', makeRng()).state.flags).not.toContain('dayu_rumor_hard_evidence');
  });

  it('D 跟投 ¥1,000：10 分钟、现金 -1,000、好感 +10、压力 +5、dayu_followed_in', () => {
    const s = node2Done({ clockMinutes: 600 });
    const res = interactWithDayu(s, config, 'dayu_node4_follow', makeRng());
    expect(res.ok).toBe(true);
    expect(res.state.clockMinutes).toBe(610);
    expect(res.state.cash).toBe(s.cash - 1000);
    expect(res.state.stats.stress).toBe(s.stats.stress + 5);
    expect(getNpcFavorability(res.state, DAYU_NPC_ID)).toBe(60);
    expect(res.state.flags).toContain('dayu_followed_in');
    const poor = node2Done({ cash: 999 });
    expect(interactWithDayu(poor, config, 'dayu_node4_follow', makeRng()).ok).toBe(false);
  });

  it('此前 dayu_vc_warned 且这次选 A/B/C：大宇补“上回你说得对”，额外好感 +4；选 D 不触发', () => {
    for (const [action, base] of [
      ['dayu_node4_contract', 8],
      ['dayu_node4_loan', 5],
      ['dayu_node4_rumor', 3],
    ] as const) {
      const s = node2Done({ flags: ['dayu_vc_warned'] });
      const res = interactWithDayu(s, config, action, makeRng());
      expect(res.ok).toBe(true);
      expect(getNpcFavorability(res.state, DAYU_NPC_ID)).toBe(50 + base + 4);
      expect(res.message).toContain('上回你说得对');
    }
    const follow = interactWithDayu(node2Done({ flags: ['dayu_vc_warned'] }), config, 'dayu_node4_follow', makeRng());
    expect(getNpcFavorability(follow.state, DAYU_NPC_ID)).toBe(60);
    expect(follow.message).not.toContain('上回你说得对');
  });
});

describe('大宇线 · 节点 5 续租与合伙人（4 分支）', () => {
  it('节点 5 门槛：第 5 季起、好感 ≥60、完成节点 4；季度结算翻到 opportunity_ready 并发来信', () => {
    const ready = arcState({
      turn: 5,
      npcFavorability: { old_classmate: 60 },
      dayuArc: { ...ensureDayuArc(arcState()), nodesDone: ['followup', 'node2', 'node4'], workShiftsCount: 3 },
    });
    expect(isDayuOpportunityReady(ready)).toBe(true);
    expect(isDayuOpportunityReady({ ...ready, turn: 4 })).toBe(false);
    expect(isDayuOpportunityReady({ ...ready, npcFavorability: { old_classmate: 59 } })).toBe(false);
    expect(
      isDayuOpportunityReady({ ...ready, dayuArc: { ...ensureDayuArc(ready), nodesDone: ['followup', 'node2'] } }),
    ).toBe(false);

    const q = evaluateDayuArcOnQuarterAdvance(ready, config, makeRng());
    const arc = ensureDayuArc(q.state);
    expect(arc.stage).toBe('opportunity_ready');
    expect(arc.opportunityTurn).toBe(5);
    expect(arc.unreadNotice).toContain('山茶的租约');
    expect(q.state.flags).toContain('dayu_opportunity_unlocked');
    expect(q.notice).toContain('续租');
    expect(clearDayuUnreadNotice(q.state).dayuArc?.unreadNotice).toBeNull();
  });

  it('分支 a 合资成本：中 ¥6,000 / 高 ¥3,000；合同核过 -¥1,000；陈姐承包/代管再 -¥1,000；陈姐介绍收房 +¥500', () => {
    const mid = { npcFavorability: { old_classmate: 65 } };
    const high = { npcFavorability: { old_classmate: 70 } };
    expect(getDayuPartnerCost(oppState(mid))).toBe(6000);
    expect(getDayuPartnerCost(oppState(high))).toBe(3000);
    expect(getDayuPartnerCost(oppState({ ...mid, flags: ['dayu_contract_ok'] }))).toBe(5000);
    expect(getDayuPartnerCost(oppState({ ...high, flags: ['dayu_contract_ok'] }))).toBe(2000);
    expect(getDayuPartnerCost(oppState({ ...mid, flags: ['chen_branch_contract'] }))).toBe(5000);
    expect(getDayuPartnerCost(oppState({ ...mid, flags: ['chen_branch_keep_agent'] }))).toBe(5000);
    expect(getDayuPartnerCost(oppState({ ...mid, flags: ['chen_branch_broker'] }))).toBe(6500);
    expect(
      getDayuPartnerCost(oppState({ ...high, flags: ['dayu_contract_ok', 'chen_branch_keep_agent'] })),
    ).toBe(1000);
  });

  it('分支 a 合资盘店：扣款、好感 +12、dayu_partner、进入 resolved_partner；现金不足失败', () => {
    const s = oppState({ npcFavorability: { old_classmate: 65 }, flags: ['dayu_contract_ok'] });
    const res = chooseDayuOpportunityBranch(s, config, 'partner', makeRng());
    expect(res.ok).toBe(true);
    expect(res.state.cash).toBe(s.cash - 5000);
    expect(getNpcFavorability(res.state, DAYU_NPC_ID)).toBe(77);
    expect(res.state.flags).toEqual(expect.arrayContaining(['dayu_partner', 'dayu_branch_partner']));
    const arc = ensureDayuArc(res.state);
    expect(arc.stage).toBe('resolved_partner');
    expect(arc.branch).toBe('partner');
    expect(arc.decisionTurn).toBe(5);
    expect(arc.quartersSinceDecision).toBe(0);
    expect(arc.nodesDone).toContain('node5');
    expect(arc.unreadNotice).toContain('合伙守店');
    expect(res.message).toContain('街坊价');
    const poor = oppState({ npcFavorability: { old_classmate: 65 }, cash: 5999 });
    expect(chooseDayuOpportunityBranch(poor, config, 'partner', makeRng())).toMatchObject({ ok: false, state: poor });
  });

  it('分支 b 只做手艺：不花钱、好感 +6、厨艺 ≥3 再 +1、dayu_craft_only', () => {
    const s = oppState({ npcFavorability: { old_classmate: 62 }, skills: { ...freshState.skills, cooking: 2 } });
    const res = chooseDayuOpportunityBranch(s, config, 'craft_only', makeRng());
    expect(res.ok).toBe(true);
    expect(res.state.cash).toBe(s.cash);
    expect(getNpcFavorability(res.state, DAYU_NPC_ID)).toBe(68);
    expect(res.state.skills.cooking).toBe(2);
    expect(res.state.flags).toEqual(expect.arrayContaining(['dayu_craft_only', 'dayu_branch_craft_only']));
    expect(ensureDayuArc(res.state).stage).toBe('resolved_craft_only');

    const cook3 = oppState({ npcFavorability: { old_classmate: 62 }, skills: { ...freshState.skills, cooking: 3 } });
    const res3 = chooseDayuOpportunityBranch(cook3, config, 'craft_only', makeRng());
    expect(res3.state.skills.cooking).toBe(4);
    const max = config.skills.find((sk) => sk.id === 'cooking')?.maxLevel ?? 10;
    const capped = oppState({ npcFavorability: { old_classmate: 62 }, skills: { ...freshState.skills, cooking: max } });
    expect(chooseDayuOpportunityBranch(capped, config, 'craft_only', makeRng()).state.skills.cooking).toBe(max);
  });

  it('分支 c 跟着追风口：现金 -¥2,000（已跟投则再补 ¥1,000）、好感 +8、压力 +4、dayu_franchise', () => {
    const s = oppState({ npcFavorability: { old_classmate: 62 } });
    expect(getDayuFranchiseCost(s)).toBe(2000);
    const res = chooseDayuOpportunityBranch(s, config, 'franchise', makeRng());
    expect(res.ok).toBe(true);
    expect(res.state.cash).toBe(s.cash - 2000);
    expect(getNpcFavorability(res.state, DAYU_NPC_ID)).toBe(70);
    expect(res.state.stats.stress).toBe(s.stats.stress + 4);
    expect(res.state.flags).toEqual(expect.arrayContaining(['dayu_franchise', 'dayu_branch_franchise']));
    const arc = ensureDayuArc(res.state);
    expect(arc.stage).toBe('resolved_franchise');
    expect(arc.franchiseCollapsed).toBe(false);

    const followed = oppState({ npcFavorability: { old_classmate: 62 }, flags: ['dayu_followed_in'] });
    expect(getDayuFranchiseCost(followed)).toBe(1000);
    const res2 = chooseDayuOpportunityBranch(followed, config, 'franchise', makeRng());
    expect(res2.state.cash).toBe(followed.cash - 1000);
  });

  it('分支 c + 老周实锤（好感 ≥35）：跑路判定提前 1 季，签约当季即落定损失 ¥2,000–5,000、热度 +2', () => {
    const s = oppState({
      npcFavorability: { old_classmate: 62, district_cop: 35 },
      stats: { ...arcState().stats, heat: 0 },
    });
    const res = chooseDayuOpportunityBranch(s, config, 'franchise', makeRng({ int: (min) => min }));
    expect(res.ok).toBe(true);
    // 投入 2,000 + 损失 2,000（取最小值）
    expect(res.state.cash).toBe(s.cash - 2000 - 2000);
    expect(res.state.stats.heat).toBe(2);
    const arc = ensureDayuArc(res.state);
    expect(arc.franchiseCollapsed).toBe(true);
    expect(res.state.flags).toContain('dayu_franchise_collapsed');
    expect(res.message).toContain('提前 1 季');
  });

  it('分支 d 拆伙：好感 -10、压力 -2、dayu_split；吧台零工不受影响', () => {
    const s = oppState({ npcFavorability: { old_classmate: 62 } });
    const res = chooseDayuOpportunityBranch(s, config, 'split', makeRng());
    expect(res.ok).toBe(true);
    expect(res.state.cash).toBe(s.cash);
    expect(getNpcFavorability(res.state, DAYU_NPC_ID)).toBe(52);
    expect(res.state.stats.stress).toBe(s.stats.stress - 2);
    expect(res.state.flags).toEqual(expect.arrayContaining(['dayu_split', 'dayu_branch_split']));
    expect(ensureDayuArc(res.state).stage).toBe('resolved_split');
    expect(ensureDayuArc(res.state).branch).toBe('split');
  });

  it('非 opportunity_ready 不能选分支', () => {
    const s = arcState({ npcFavorability: { old_classmate: 80 } });
    expect(chooseDayuOpportunityBranch(s, config, 'partner', makeRng()).ok).toBe(false);
  });
});

describe('大宇线 · 季度结算（4 分支）', () => {
  it('分支 a：每季分红 ¥300；未追加窗口时满 2 季且好感 ≥70 仍只发 ¥300 并点亮「山茶的灯」', () => {
    const s = finaleState('partner', { npcFavorability: { old_classmate: 75 } });
    const arc = ensureDayuArc(s);
    const base = { ...s, dayuArc: { ...arc, nodesDone: ['followup', 'node2', 'node4', 'node5'], quartersSinceDecision: 0 } };
    const q1 = evaluateDayuArcOnQuarterAdvance({ ...base, turn: 6 }, config, makeRng());
    expect(q1.state.cash - base.cash).toBe(300);
    expect(q1.state.flags).not.toContain('dayu_ending_light');
    expect(q1.notice).toContain('合伙分红 +¥300');
    const q2 = evaluateDayuArcOnQuarterAdvance({ ...q1.state, turn: 7 }, config, makeRng());
    expect(q2.state.cash - q1.state.cash).toBe(300);
    expect(q2.state.flags).toContain('dayu_ending_light');
    expect(ensureDayuArc(q2.state).quartersSinceDecision).toBe(2);
  });

  it('分支 a + 追加开窗口：第 1 季 ¥300，满 2 季后取高值 ¥500', () => {
    const s = finaleState('partner', { npcFavorability: { old_classmate: 75 } });
    const arc = ensureDayuArc(s);
    const base = {
      ...s,
      dayuArc: { ...arc, partnerExpanded: true, nodesDone: ['followup', 'node2', 'node4', 'node5'], quartersSinceDecision: 0 },
    };
    const q1 = evaluateDayuArcOnQuarterAdvance({ ...base, turn: 6 }, config, makeRng());
    expect(q1.state.cash - base.cash).toBe(300);
    const q2 = evaluateDayuArcOnQuarterAdvance({ ...q1.state, turn: 7 }, config, makeRng());
    expect(q2.state.cash - q1.state.cash).toBe(500);
    expect(q2.state.flags).toContain('dayu_ending_light');
  });

  it('分支 a：满 2 季但好感不足 70 只保留每季 ¥300，不出结局', () => {
    const s = finaleState('partner', { npcFavorability: { old_classmate: 69 } });
    const arc = ensureDayuArc(s);
    let cur = { ...s, dayuArc: { ...arc, partnerExpanded: true, nodesDone: ['followup', 'node2', 'node4', 'node5'], quartersSinceDecision: 0 } };
    for (let i = 0; i < 3; i += 1) {
      const q = evaluateDayuArcOnQuarterAdvance({ ...cur, turn: 6 + i }, config, makeRng());
      expect(q.state.cash - cur.cash).toBe(300);
      expect(q.state.flags).not.toContain('dayu_ending_light');
      cur = q.state;
    }
  });

  it('分支 b：满 2 季、手冲课/带徒累计 ≥2 次（或厨艺 ≥5）、好感 ≥70 → 留一杯', () => {
    const make = (over: Partial<GameState> = {}) => {
      const s = finaleState('craft_only', { npcFavorability: { old_classmate: 70 }, ...over });
      const arc = ensureDayuArc(s);
      return { ...s, dayuArc: { ...arc, nodesDone: ['followup', 'node2', 'node4', 'node5'], quartersSinceDecision: 0 } };
    };
    // craftSessions = 2 → 第 2 季点亮
    const s2 = make();
    s2.dayuArc = { ...s2.dayuArc!, craftSessions: 2 };
    const q1 = evaluateDayuArcOnQuarterAdvance({ ...s2, turn: 6 }, config, makeRng());
    expect(q1.state.flags).not.toContain('dayu_ending_cup');
    const q2 = evaluateDayuArcOnQuarterAdvance({ ...q1.state, turn: 7 }, config, makeRng());
    expect(q2.state.flags).toContain('dayu_ending_cup');
    // craftSessions = 0 且厨艺 4 → 不点亮
    const s0 = make({ skills: { ...freshState.skills, cooking: 4 } });
    const r1 = evaluateDayuArcOnQuarterAdvance({ ...s0, turn: 6 }, config, makeRng());
    const r2 = evaluateDayuArcOnQuarterAdvance({ ...r1.state, turn: 7 }, config, makeRng());
    expect(r2.state.flags).not.toContain('dayu_ending_cup');
    // 厨艺 ≥5 替代累计次数
    const sCook = make({ skills: { ...freshState.skills, cooking: 5 } });
    const c1 = evaluateDayuArcOnQuarterAdvance({ ...sCook, turn: 6 }, config, makeRng());
    const c2 = evaluateDayuArcOnQuarterAdvance({ ...c1.state, turn: 7 }, config, makeRng());
    expect(c2.state.flags).toContain('dayu_ending_cup');
  });

  it('分支 c：第 1 季“纸面分红”+¥500–1,000 记账未落袋；热度 ≥3 或随机 <0.35 跑路 → 损失 ¥2,000–5,000、热度 +2、风口的车票', () => {
    const s = finaleState('franchise', { npcFavorability: { old_classmate: 70 } });
    const arc = ensureDayuArc(s);
    const base = { ...s, dayuArc: { ...arc, nodesDone: ['followup', 'node2', 'node4', 'node5'], quartersSinceDecision: 0, franchiseCollapsed: false } };

    // 不跑路（随机 0.9、热度 0）：纸面分红入账但不进现金
    const safe = evaluateDayuArcOnQuarterAdvance({ ...base, turn: 6 }, config, makeRng({ next: [0.9] }));
    expect(safe.state.cash).toBe(base.cash);
    expect(ensureDayuArc(safe.state).paperDividendTotal).toBe(750);
    expect(ensureDayuArc(safe.state).franchiseCollapsed).toBe(false);
    expect(safe.state.flags).not.toContain('dayu_franchise_collapsed');
    expect(safe.state.flags).not.toContain('dayu_ending_ticket');
    expect(safe.notice).toContain('纸面分红');
    expect(safe.notice).toContain('记账未落袋');

    // 随机 <0.35 跑路
    const hit = evaluateDayuArcOnQuarterAdvance(
      { ...base, turn: 6 },
      config,
      makeRng({ next: [0.1], int: (min) => min }),
    );
    expect(hit.state.cash).toBe(base.cash - 2000);
    expect(hit.state.stats.heat).toBe(2);
    expect(ensureDayuArc(hit.state).franchiseCollapsed).toBe(true);
    expect(hit.state.flags).toContain('dayu_franchise_collapsed');
    expect(hit.state.flags).toContain('dayu_ending_ticket');
    expect(hit.notice).toContain('跑路');

    // 热度 ≥3 必跑路（即便随机 0.9）
    const hot = evaluateDayuArcOnQuarterAdvance(
      { ...base, turn: 6, stats: { ...base.stats, heat: 3 } },
      config,
      makeRng({ next: [0.9], int: (min, max) => max }),
    );
    expect(hot.state.cash).toBe(base.cash - 5000);
    expect(hot.state.stats.heat).toBe(5);
    expect(hot.state.flags).toContain('dayu_ending_ticket');
  });

  it('分支 d：拆伙满 1 季 → 风口的车票；无分红无损失', () => {
    const s = finaleState('split', { npcFavorability: { old_classmate: 45 } });
    const arc = ensureDayuArc(s);
    const base = { ...s, dayuArc: { ...arc, nodesDone: ['followup', 'node2', 'node4', 'node5'], quartersSinceDecision: 0 } };
    const q1 = evaluateDayuArcOnQuarterAdvance({ ...base, turn: 6 }, config, makeRng());
    expect(q1.state.cash).toBe(base.cash);
    expect(q1.state.flags).toContain('dayu_ending_ticket');
    expect(q1.notice).toContain('离开了东桥街');
  });
});

describe('大宇线 · 节点 6 半年后（收束）', () => {
  it('门槛：节点 5 后满 1 季、好感 ≥70（分支 d 例外 ≥40）；分支 c 需跑路已落定', () => {
    const partner = finaleState('partner');
    expect(isDayuFinaleAvailable(partner)).toBe(true);
    expect(isDayuFinaleAvailable({ ...partner, npcFavorability: { old_classmate: 69 } })).toBe(false);
    expect(isDayuFinaleAvailable({ ...partner, dayuArc: { ...ensureDayuArc(partner), quartersSinceDecision: 0 } })).toBe(false);
    expect(isDayuFinaleAvailable({ ...partner, dayuArc: { ...ensureDayuArc(partner), nodesDone: [...ensureDayuArc(partner).nodesDone, 'node6'] } })).toBe(false);

    const split = finaleState('split', { npcFavorability: { old_classmate: 40 } });
    expect(isDayuFinaleAvailable(split)).toBe(true);
    expect(isDayuFinaleAvailable({ ...split, npcFavorability: { old_classmate: 39 } })).toBe(false);

    const franchise = finaleState('franchise');
    expect(isDayuFinaleAvailable(franchise)).toBe(true);
    expect(isDayuFinaleAvailable({ ...franchise, dayuArc: { ...ensureDayuArc(franchise), franchiseCollapsed: false } })).toBe(false);
  });

  it('分支 a：追加 ¥1,000 开第二家/加窗口 或 守住一家店；都点亮「山茶的灯」', () => {
    const s = finaleState('partner');
    const expand = interactWithDayu(s, config, 'dayu_finale_a_expand', makeRng());
    expect(expand.ok).toBe(true);
    expect(expand.state.cash).toBe(s.cash - 1000);
    expect(expand.state.flags).toContain('dayu_ending_light');
    const arcE = ensureDayuArc(expand.state);
    expect(arcE.partnerExpanded).toBe(true);
    expect(arcE.finaleChoice).toBe('a');
    expect(arcE.nodesDone).toContain('node6');
    expect(expand.message).toContain('¥500');
    expect(interactWithDayu({ ...s, cash: 999 }, config, 'dayu_finale_a_expand', makeRng()).ok).toBe(false);

    const hold = interactWithDayu(s, config, 'dayu_finale_a_hold', makeRng());
    expect(hold.ok).toBe(true);
    expect(hold.state.cash).toBe(s.cash);
    expect(hold.state.flags).toContain('dayu_ending_light');
    expect(ensureDayuArc(hold.state).partnerExpanded).toBe(false);
    expect(ensureDayuArc(hold.state).finaleChoice).toBe('a');
  });

  it('分支 b：收下半包豆子 → 留一杯并解锁每季手冲课/带徒班；婉拒只当熟客 → 好感 +2、不出结局', () => {
    const s = finaleState('craft_only');
    const accept = interactWithDayu(s, config, 'dayu_finale_b_accept', makeRng());
    expect(accept.ok).toBe(true);
    expect(accept.state.flags).toContain('dayu_ending_cup');
    expect(ensureDayuArc(accept.state).finaleChoice).toBe('a');
    expect(isDayuCraftTeachingUnlocked(accept.state)).toBe(true);

    const decline = interactWithDayu(s, config, 'dayu_finale_b_decline', makeRng());
    expect(decline.ok).toBe(true);
    expect(getNpcFavorability(decline.state, DAYU_NPC_ID)).toBe(72);
    expect(decline.state.flags).not.toContain('dayu_ending_cup');
    expect(ensureDayuArc(decline.state).finaleChoice).toBe('b');
    expect(isDayuCraftTeachingUnlocked(decline.state)).toBe(false);
  });

  it('分支 c：陪他维权/报警 体力 -6 好感 +6 追回 ¥1,000–2,000（老周实锤再 +¥500）；不掺和 好感 -2；都点亮风口的车票', () => {
    const s = finaleState('franchise');
    const help = interactWithDayu(s, config, 'dayu_finale_c_help', makeRng({ int: (min, max) => max }));
    expect(help.ok).toBe(true);
    expect(help.state.stats.stamina).toBe(s.stats.stamina - 6);
    expect(getNpcFavorability(help.state, DAYU_NPC_ID)).toBe(76);
    expect(help.state.cash).toBe(s.cash + 2000);
    expect(help.state.flags).toContain('dayu_ending_ticket');

    const backed = finaleState('franchise', { npcFavorability: { old_classmate: 70, district_cop: 35 } });
    const helpBacked = interactWithDayu(backed, config, 'dayu_finale_c_help', makeRng({ int: (min) => min }));
    expect(helpBacked.state.cash).toBe(backed.cash + 1000 + 500);
    expect(helpBacked.message).toContain('多要回 ¥500');
    expect(interactWithDayu({ ...s, stats: { ...s.stats, stamina: 5 } }, config, 'dayu_finale_c_help', makeRng()).ok).toBe(false);

    const ignore = interactWithDayu(s, config, 'dayu_finale_c_ignore', makeRng());
    expect(ignore.ok).toBe(true);
    expect(getNpcFavorability(ignore.state, DAYU_NPC_ID)).toBe(68);
    expect(ignore.state.flags).toContain('dayu_ending_ticket');
  });

  it('分支 d：递冰美式说“对不住” 好感 +4；关门不理 好感 -2；都点亮风口的车票', () => {
    const s = finaleState('split', { npcFavorability: { old_classmate: 45 } });
    const coffee = interactWithDayu(s, config, 'dayu_finale_d_coffee', makeRng());
    expect(coffee.ok).toBe(true);
    expect(getNpcFavorability(coffee.state, DAYU_NPC_ID)).toBe(49);
    expect(coffee.state.flags).toContain('dayu_ending_ticket');
    const cold = interactWithDayu(s, config, 'dayu_finale_d_cold', makeRng());
    expect(cold.ok).toBe(true);
    expect(getNpcFavorability(cold.state, DAYU_NPC_ID)).toBe(43);
    expect(cold.state.flags).toContain('dayu_ending_ticket');
  });

  it('走错分支的收束动作失败；节点 6 完成后不再触发', () => {
    const partner = finaleState('partner');
    expect(interactWithDayu(partner, config, 'dayu_finale_b_accept', makeRng()).ok).toBe(false);
    expect(interactWithDayu(partner, config, 'dayu_finale_c_help', makeRng()).ok).toBe(false);
    const done = interactWithDayu(partner, config, 'dayu_finale_a_hold', makeRng());
    expect(isDayuFinaleAvailable(done.state)).toBe(false);
    expect(interactWithDayu(done.state, config, 'dayu_finale_a_hold', makeRng()).ok).toBe(false);
  });
});

describe('大宇线 · 分支 b 每季手冲课与带徒班', () => {
  function accepted(over: Partial<GameState> = {}): GameState {
    const s = finaleState('craft_only', over);
    return interactWithDayu(s, config, 'dayu_finale_b_accept', makeRng()).state;
  }

  it('未收下前不可用；收下后每季各 1 次', () => {
    const s = finaleState('craft_only');
    expect(interactWithDayu(s, config, 'dayu_teach_craft', makeRng()).ok).toBe(false);
    expect(interactWithDayu(s, config, 'dayu_teach_class', makeRng()).ok).toBe(false);
    const a = accepted({ clockMinutes: 600, npcFavorability: { old_classmate: 75 } });
    const craft = interactWithDayu(a, config, 'dayu_teach_craft', makeRng());
    expect(craft.ok).toBe(true);
    expect(craft.state.clockMinutes).toBe(645);
    expect(craft.state.skills.cooking).toBe(a.skills.cooking + 1);
    expect(craft.state.stats.stress).toBe(a.stats.stress - 5);
    expect(getNpcFavorability(craft.state, DAYU_NPC_ID)).toBe(79);
    expect(ensureDayuArc(craft.state).craftSessions).toBe(1);
    expect(interactWithDayu(craft.state, config, 'dayu_teach_craft', makeRng()).ok).toBe(false);
    expect(interactWithDayu({ ...craft.state, turn: a.turn + 1 }, config, 'dayu_teach_craft', makeRng()).ok).toBe(true);

    const klass = interactWithDayu(a, config, 'dayu_teach_class', makeRng());
    expect(klass.ok).toBe(true);
    expect(klass.state.clockMinutes).toBe(780);
    expect(klass.state.stats.energy).toBe(a.stats.energy - 1);
    expect(klass.state.stats.stamina).toBe(a.stats.stamina - 8);
    expect(klass.state.stats.stress).toBe(a.stats.stress + 2);
    expect(klass.state.cash).toBe(a.cash + 160);
    expect(ensureDayuArc(klass.state).craftSessions).toBe(1);
    expect(interactWithDayu(klass.state, config, 'dayu_teach_class', makeRng()).ok).toBe(false);
  });
});

describe('大宇线 · 手机送礼与总览', () => {
  it('手机送礼：-¥300、好感 +5；拆伙或跑路后发不过去', () => {
    const s = arcState({ npcFavorability: { old_classmate: 40 } });
    const res = sendGiftToDayuViaPhone(s, config);
    expect(res.ok).toBe(true);
    expect(res.state.cash).toBe(s.cash - 300);
    expect(getNpcFavorability(res.state, DAYU_NPC_ID)).toBe(45);
    expect(ensureDayuArc(res.state).memoryNotes[0]).toContain('¥300 红包');

    const split = finaleState('split');
    expect(sendGiftToDayuViaPhone(split, config).ok).toBe(false);
    const collapsed = finaleState('franchise');
    expect(sendGiftToDayuViaPhone(collapsed, config).ok).toBe(false);
  });

  it('总览：阶段标签、状态、加成与累计收入', () => {
    const unmet = getDayuArcOverview(arcState({ dayuArc: undefined, dayuShift: undefined }), config);
    expect(unmet.npcId).toBe('old_classmate');
    expect(unmet.stageLabel).toBe('尚未回访');
    expect(unmet.blocked).toBe(false);

    const ready = getDayuArcOverview(oppState({ npcFavorability: { old_classmate: 65 } }), config);
    expect(ready.stageLabel).toBe('续租与合伙人待抉择');
    expect(ready.requiredFavor).toBe(60);
    expect(ready.unlockHint).toContain('4 种不可逆分支');

    const partner = getDayuArcOverview(finaleState('partner'), config);
    expect(partner.stageLabel).toBe('合伙守店');
    expect(partner.activeEffects.join(' ')).toContain('每季 ¥300');

    const craft = getDayuArcOverview(finaleState('craft_only'), config);
    expect(craft.stageLabel).toBe('只做手艺');
    expect(craft.activeEffects.join(' ')).toContain('手冲课');

    const franchise = getDayuArcOverview(finaleState('franchise'), config);
    expect(franchise.stageLabel).toBe('跟着追风口');
    expect(franchise.blocked).toBe(true);

    const split = getDayuArcOverview(finaleState('split'), config);
    expect(split.stageLabel).toBe('拆伙');
    expect(split.blocked).toBe(true);
    expect(split.activeEffects.join(' ')).toContain('¥2,400/班');
  });
});

describe('大宇线 · DayuArcState 形状', () => {
  it('ensureDayuArc 输出完整字段（可 JSON 往返存读档）', () => {
    const arc: DayuArcState = ensureDayuArc(arcState());
    const round = JSON.parse(JSON.stringify(arc)) as DayuArcState;
    expect(round.stage).toBe('acquainted');
    expect(round.nodesDone).toContain('followup');
    expect(round.partnerExpanded).toBe(false);
    expect(round.franchiseCollapsed).toBe(false);
    expect(round.paperDividendTotal).toBe(0);
    expect(round.craftSessions).toBe(0);
  });
});

describe('大宇线 · 山茶咖啡动作与街景接入', () => {
  it('山茶咖啡动作列表：节点 2 内部消息与节点 3 代班按门槛出现；完成后切换到节点 4', () => {
    const s = arcState({ npcFavorability: { old_classmate: 35 }, turn: 3 });
    const ids = getStreetShopActions(s, config, 'camellia_cafe').map((a) => a.id);
    expect(ids).toEqual(
      expect.arrayContaining([
        'dayu_node2_check',
        'dayu_node2_warn',
        'dayu_node2_bet',
        'dayu_cover_morning',
        'dayu_cover_lunch',
        'dayu_cover_neighbor',
      ]),
    );
    const early = arcState({ npcFavorability: { old_classmate: 20 }, turn: 2 });
    const earlyIds = getStreetShopActions(early, config, 'camellia_cafe').map((a) => a.id);
    expect(earlyIds.some((id) => id.startsWith('dayu_node2_') || id.startsWith('dayu_cover_'))).toBe(false);

    const after = interactWithDayu(s, config, 'dayu_node2_check', makeRng()).state;
    const afterIds = getStreetShopActions(
      { ...after, turn: 4, npcFavorability: { ...after.npcFavorability, old_classmate: 50 } },
      config,
      'camellia_cafe',
    ).map((a) => a.id);
    expect(afterIds.some((id) => id.startsWith('dayu_node2_'))).toBe(false);
    expect(afterIds).toEqual(
      expect.arrayContaining(['dayu_node4_contract', 'dayu_node4_loan', 'dayu_node4_rumor', 'dayu_node4_follow']),
    );
  });

  it('executeStreetShopAction 分发 dayu_ 动作：时钟只推进一次，不叠加 finish 兜底', () => {
    const s = arcState({ npcFavorability: { old_classmate: 30 }, turn: 3, clockMinutes: 600 });
    const res = executeStreetShopAction(s, config, 'camellia_cafe', 'dayu_node2_check');
    expect(res.ok).toBe(true);
    expect(res.state.clockMinutes).toBe(660);
    expect(res.state.flags).toContain('dayu_vc_checked');
    expect(res.cashDelta).toBe(0);
    expect(res.message).toContain('大宇好感 +4');

    const cover = executeStreetShopAction(
      arcState({ npcFavorability: { old_classmate: 50 }, turn: 3, clockMinutes: 480 }),
      config,
      'camellia_cafe',
      'dayu_cover_morning',
    );
    expect(cover.ok).toBe(true);
    expect(cover.state.clockMinutes).toBe(660);
    expect(cover.cashDelta).toBe(90);
  });

  it('节点 1 回访完成（dayu_repeat）后大宇线进入 acquainted、节点 1 记为完成并发来信', () => {
    const s = arcState({
      turn: 3,
      dayuArc: undefined,
      dayuShift: { status: 'order', receipt: '首班', turn: 2 },
      npcFavorability: { old_classmate: 28 },
      partTimeCountThisTurn: 0,
      clockMinutes: 600,
    });
    const res = executeStreetShopAction(s, config, 'camellia_cafe', 'dayu_repeat');
    expect(res.ok).toBe(true);
    const arc = ensureDayuArc(res.state);
    expect(arc.stage).toBe('acquainted');
    expect(arc.nodesDone).toContain('followup');
    expect(arc.metTurn).toBe(3);
    expect(arc.workShiftsCount).toBe(1);
    expect(arc.unreadNotice).toContain('回访完成');
    const letters = journal(res.state).letters.filter((m) => m.from === 'old_classmate');
    expect(letters.length).toBeGreaterThan(0);
    expect(letters[0].text).toContain('回访完成');
    expect(readThread(res.state, 'old_classmate').dayuArc?.unreadNotice).toBeNull();
    expect(
      isDayuNode2Available({
        ...res.state,
        turn: 4,
        npcFavorability: { ...res.state.npcFavorability, old_classmate: 30 },
      }),
    ).toBe(true);
  });

  it('节点 5 分支动作出现在山茶咖啡；executeStreetShopAction / chooseStreetDayuBranch 走同一套四分支', () => {
    const s = oppState({ npcFavorability: { old_classmate: 65 } });
    const ids = getStreetShopActions(s, config, 'camellia_cafe').map((a) => a.id);
    expect(ids).toEqual(
      expect.arrayContaining([
        'dayu_branch_partner',
        'dayu_branch_craft_only',
        'dayu_branch_franchise',
        'dayu_branch_split',
      ]),
    );
    const viaShop = executeStreetShopAction(s, config, 'camellia_cafe', 'dayu_branch_craft_only');
    expect(viaShop.ok).toBe(true);
    expect(ensureDayuArc(viaShop.state).stage).toBe('resolved_craft_only');
    expect(viaShop.cashDelta).toBe(0);

    const viaExport = chooseStreetDayuBranch(s, config, 'split');
    expect(viaExport.ok).toBe(true);
    expect(ensureDayuArc(viaExport.state).branch).toBe('split');
    expect(viaExport.state.flags).toContain('dayu_split');

    const viaPartner = executeStreetShopAction(s, config, 'camellia_cafe', 'dayu_branch_partner');
    expect(viaPartner.ok).toBe(true);
    expect(viaPartner.cashDelta).toBe(-6000);
    expect(viaPartner.state.flags).toContain('dayu_partner');
  });

  it('节点 6 收束动作与分支 b 每季课程出现在山茶咖啡', () => {
    const partner = finaleState('partner');
    expect(getStreetShopActions(partner, config, 'camellia_cafe').map((a) => a.id)).toEqual(
      expect.arrayContaining(['dayu_finale_a_expand', 'dayu_finale_a_hold']),
    );
    const craft = finaleState('craft_only');
    expect(getStreetShopActions(craft, config, 'camellia_cafe').map((a) => a.id)).toEqual(
      expect.arrayContaining(['dayu_finale_b_accept', 'dayu_finale_b_decline']),
    );
    const accepted = executeStreetShopAction(craft, config, 'camellia_cafe', 'dayu_finale_b_accept');
    expect(accepted.ok).toBe(true);
    expect(getStreetShopActions(accepted.state, config, 'camellia_cafe').map((a) => a.id)).toEqual(
      expect.arrayContaining(['dayu_teach_craft', 'dayu_teach_class']),
    );
    const craftDone = executeStreetShopAction(accepted.state, config, 'camellia_cafe', 'dayu_teach_craft');
    expect(craftDone.ok).toBe(true);
    const afterIds = getStreetShopActions(craftDone.state, config, 'camellia_cafe').map((a) => a.id);
    expect(afterIds).not.toContain('dayu_teach_craft');
    expect(afterIds).toContain('dayu_teach_class');
  });

  it('手机送礼导出 sendStreetDayuGift：-¥300、好感 +5', () => {
    const s = arcState({ npcFavorability: { old_classmate: 40 } });
    const res = sendStreetDayuGift(s, config);
    expect(res.ok).toBe(true);
    expect(res.cashDelta).toBe(-300);
    expect(getNpcFavorability(res.state, DAYU_NPC_ID)).toBe(45);
  });

  it('跨季流程接入：advanceStreetQuarter 结算面板出现「大宇 · 班次与分红」一行，并写入季度通知', () => {
    const s = finaleState('partner', { npcFavorability: { old_classmate: 75 } });
    const adv = playStreetQuarter(s, config);
    expect(adv.state.turn).toBe(s.turn + 1);
    const labels = adv.state.streetJournal?.entries.map((e) => `${e.label}:${e.amount}`) ?? [];
    expect(labels).toContain('大宇 · 班次与分红:300');
    expect(adv.eventNote ?? '').toContain('【大宇】山茶合伙分红 +¥300');
    expect(adv.state.flags).toContain('dayu_ending_light');
    expect(ensureDayuArc(adv.state).quartersSinceDecision).toBe(2);
  });

  it('跨季流程接入：分支 c 跑路损失记为「大宇 · 班次与分红」负数，不改名“关系损失”', () => {
    const base = finaleState('franchise', {
      npcFavorability: { old_classmate: 70 },
      // 季度结算里合法经营会自然衰减 4 点热度：设 10，衰减后 6 仍 ≥3，满 1 季判定必跑路
      stats: { ...arcState().stats, heat: 10 },
    });
    // 签约当季未跑路（无老周实锤），热度 ≥3 让满 1 季判定必跑路
    const s = {
      ...base,
      dayuArc: { ...ensureDayuArc(base), franchiseCollapsed: false, quartersSinceDecision: 0 },
    };
    const adv = playStreetQuarter(s, config);
    const entries = adv.state.streetJournal?.entries ?? [];
    const dayuEntry = entries.find((e) => e.label.startsWith('大宇 · '));
    expect(dayuEntry).toBeTruthy();
    expect(dayuEntry!.label).toBe('大宇 · 班次与分红');
    expect(dayuEntry!.amount).toBeLessThanOrEqual(-2000);
    expect(entries.some((e) => e.label.includes('大宇 · 关系损失'))).toBe(false);
    expect(adv.state.flags).toContain('dayu_franchise_collapsed');
    expect(adv.state.flags).toContain('dayu_ending_ticket');
  });

  it('旧存档（无 dayuArc）迁移不出现大宇线字段；已有 dayuArc 的存档迁移后保留', () => {
    const legacy = { ...freshState, dayuArc: undefined, dayuShift: undefined };
    const migrated = migrateSaveState(legacy, config);
    expect(migrated.dayuArc).toBeUndefined();
    expect(ensureDayuArc(migrated).stage).toBe('unmet');
    const kept = migrateSaveState(arcState(), config);
    expect(ensureDayuArc(kept).stage).toBe('acquainted');
    expect(kept.dayuArc?.nodesDone).toContain('followup');
    // 旧存档已完成回访（dayuShift.followupReceipt）但没有 dayuArc：迁移后读取仍能续上节点 2
    const legacyFollowup = migrateSaveState(
      { ...freshState, dayuShift: { status: 'order', receipt: 'x', turn: 2, followupReceipt: 'y' } },
      config,
    );
    expect(legacyFollowup.dayuArc).toBeUndefined();
    expect(ensureDayuArc(legacyFollowup).stage).toBe('acquainted');
  });

  it('clearStreetDayuUnread 清除未读通知', () => {
    const s = oppState();
    const withNotice = { ...s, dayuArc: { ...ensureDayuArc(s), unreadNotice: '大宇来信' } };
    expect(clearStreetDayuUnread(withNotice).dayuArc?.unreadNotice).toBeNull();
  });
});

describe('大宇线 · 陈姐/老周交汇数值挂钩', () => {
  it('陈姐线「整栋承包」/「劝留找代管」→ 节点 5 分支 a 合资成本再 -¥1,000；「介绍收房」→ +¥500', () => {
    const base = oppState({ npcFavorability: { old_classmate: 65 }, cash: 30000 });
    const chenReady = { ...base, chenArc: { ...ensureChenArc(base), stage: 'opportunity_ready' as const } };

    const keep = chooseStreetChenBranch(chenReady, config, 'keep_agent');
    expect(keep.ok).toBe(true);
    expect(getDayuPartnerCost(keep.state)).toBe(5000);
    const partnerAction = getStreetShopActions(keep.state, config, 'camellia_cafe').find(
      (a) => a.id === 'dayu_branch_partner',
    );
    expect(partnerAction?.costTag).toBe('-¥5,000');
    const viaKeep = executeStreetShopAction(keep.state, config, 'camellia_cafe', 'dayu_branch_partner');
    expect(viaKeep.ok).toBe(true);
    expect(viaKeep.cashDelta).toBe(-5000);

    const contract = chooseStreetChenBranch(chenReady, config, 'contract');
    expect(contract.ok).toBe(true);
    expect(getDayuPartnerCost(contract.state)).toBe(5000);

    const broker = chooseStreetChenBranch(chenReady, config, 'broker');
    expect(broker.ok).toBe(true);
    expect(getDayuPartnerCost(broker.state)).toBe(6500);
    expect(broker.state.flags).toContain('chen_branch_broker');
  });

  it('老周好感 ≥35：节点 4 选 C 经山茶动作拿到“别家加盟商堵门”实锤，节点 6 追回再 +¥500', () => {
    const s = arcState({
      turn: 4,
      npcFavorability: { old_classmate: 50, district_cop: 35 },
      dayuArc: {
        ...ensureDayuArc(arcState()),
        nodesDone: ['followup', 'node2'],
        workShiftsCount: 2,
      },
    });
    const rumor = executeStreetShopAction(s, config, 'camellia_cafe', 'dayu_node4_rumor');
    expect(rumor.ok).toBe(true);
    expect(rumor.state.flags).toContain('dayu_rumor_hard_evidence');
    expect(rumor.message).toContain('堵过门');
    expect(rumor.state.clockMinutes).toBe((s.clockMinutes ?? 0) + 30);

    // 节点 6 追回：实锤再多 ¥500
    const finale = finaleState('franchise', { npcFavorability: { old_classmate: 70, district_cop: 35 } });
    const help = executeStreetShopAction(finale, config, 'camellia_cafe', 'dayu_finale_c_help');
    expect(help.ok).toBe(true);
    expect(help.cashDelta).toBeGreaterThanOrEqual(1500);
    expect(help.cashDelta).toBeLessThanOrEqual(2500);
    expect(help.message).toContain('多要回 ¥500');
  });
});

describe('大宇线 · 全流程（回访 → 节点 2 → 节点 4 → 节点 5 → 节点 6 → 结局）', () => {
  it('按设计稿一路推进到「山茶的灯」', () => {
    // 第 3 季：好感 46，节点 2 A → 好感 50
    let s = arcState({ turn: 3, npcFavorability: { old_classmate: 46 }, clockMinutes: 600 });
    const n2 = executeStreetShopAction(s, config, 'camellia_cafe', 'dayu_node2_check');
    expect(n2.ok).toBe(true);
    expect(getNpcFavorability(n2.state, DAYU_NPC_ID)).toBe(50);

    // 第 4 季：节点 4 A 逐条对合同 → 好感 58、dayu_contract_ok
    s = { ...n2.state, turn: 4 };
    expect(isDayuNode4Available(s)).toBe(true);
    const n4 = executeStreetShopAction(s, config, 'camellia_cafe', 'dayu_node4_contract');
    expect(n4.ok).toBe(true);
    expect(getNpcFavorability(n4.state, DAYU_NPC_ID)).toBe(58);
    expect(n4.state.flags).toContain('dayu_contract_ok');

    // 第 5 季：好感补到 60 → 季度结算解锁节点 5；合资成本 6000 - 1000（合同）= 5000
    s = { ...n4.state, turn: 5, npcFavorability: { ...n4.state.npcFavorability, old_classmate: 60 } };
    const q5 = evaluateDayuArcOnQuarterAdvance(s, config, makeRng());
    expect(ensureDayuArc(q5.state).stage).toBe('opportunity_ready');
    expect(getDayuPartnerCost(q5.state)).toBe(5000);
    const branch = executeStreetShopAction(q5.state, config, 'camellia_cafe', 'dayu_branch_partner');
    expect(branch.ok).toBe(true);
    expect(branch.cashDelta).toBe(-5000);
    expect(getNpcFavorability(branch.state, DAYU_NPC_ID)).toBe(72);
    expect(ensureDayuArc(branch.state).stage).toBe('resolved_partner');

    // 第 6 季（满 1 季）：分红 ¥300，节点 6 可选
    const q6 = evaluateDayuArcOnQuarterAdvance({ ...branch.state, turn: 6 }, config, makeRng());
    expect(q6.state.cash - branch.state.cash).toBe(300);
    expect(isDayuFinaleAvailable(q6.state)).toBe(true);
    const finale = executeStreetShopAction(q6.state, config, 'camellia_cafe', 'dayu_finale_a_expand');
    expect(finale.ok).toBe(true);
    expect(finale.cashDelta).toBe(-1000);
    expect(finale.state.flags).toContain('dayu_ending_light');

    // 第 7 季（满 2 季、好感 ≥70、已追加）：分红取高值 ¥500
    const q7 = evaluateDayuArcOnQuarterAdvance({ ...finale.state, turn: 7 }, config, makeRng());
    expect(q7.state.cash - finale.state.cash).toBe(500);
    expect(ensureDayuArc(q7.state).quartersSinceDecision).toBe(2);

    // 结局：退休结算命中「山茶的灯」
    const ending = config.endings.find((e) => e.condition.requiredFlags?.includes('dayu_ending_light'));
    expect(ending?.id).toBe('ending_dayu_light');
    expect(ending?.title).toBe('山茶的灯');
  });
});
