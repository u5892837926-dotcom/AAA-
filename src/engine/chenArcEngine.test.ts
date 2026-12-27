import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { GameConfigBundle, GameState } from '../types/game';
import {
  CHEN_DIALOGUE,
  CHEN_NPC_ID,
  CHEN_ZHOU_NPC_ID,
  chooseChenOpportunityBranch,
  ensureChenArc,
  evaluateChenArcOnQuarterAdvance,
  getChenArcOverview,
  getChenDialogue,
  getChenFavorTier,
  interactWithChen,
  isChenArrearsAvailable,
  isChenOpportunityReady,
  isChenRentDayDue,
  isChenRepairAvailable,
  isChenSubletAvailable,
} from './chenArcEngine';
import { getNpcFavorability } from './npcEngine';
import { createRng } from './rng';
import { migrateSaveState } from './storage';
import { journal, readThread } from './streetJournal';
import {
  advanceStreetQuarter,
  chooseStreetChenBranch,
  executeStreetShopAction,
  getStreetShopActions,
  resetStreetSession,
  sendStreetChenGift,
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

async function fresh(): Promise<GameState> {
  return resetStreetSession(config);
}

function withFavor(state: GameState, favor: number, npcId = CHEN_NPC_ID): GameState {
  return {
    ...state,
    npcFavorability: { ...(state.npcFavorability ?? {}), [npcId]: favor },
  };
}

async function rented(over: Partial<GameState> = {}): Promise<GameState> {
  const s = await fresh();
  const res = executeStreetShopAction(s, config, 'qinghe_store', 'chen_view_room');
  expect(res.ok).toBe(true);
  return { ...res.state, ...over };
}

function oppReady(over: Partial<GameState> = {}): GameState {
  return {
    ...oppBase,
    ...over,
  };
}

let oppBase: GameState;

beforeEach(async () => {
  vi.stubGlobal('localStorage', createMemoryStorage());
  oppBase = {
    ...(await rented()),
    turn: 4,
    cash: 30000,
    npcFavorability: { [CHEN_NPC_ID]: 70 },
  };
  // 分支结算单独验证：不带转租差价，避免串账
  oppBase = {
    ...oppBase,
    chenArc: {
      ...ensureChenArc(oppBase),
      stage: 'opportunity_ready',
      nodesDone: [...ensureChenArc(oppBase).nodesDone, 'sublet'],
      subletUnlocked: false,
    },
  };
});

describe('陈姐线 · 基础与节点 1 看房', () => {
  it('新档/旧档都没有 chenArc：ensureChenArc 回落到 unmet，概览为尚未结识', async () => {
    const s = await fresh();
    expect(s.chenArc).toBeUndefined();
    const arc = ensureChenArc(s);
    expect(arc.stage).toBe('unmet');
    expect(arc.renting).toBe(false);
    expect(arc.rentMonthly).toBe(450);
    const overview = getChenArcOverview(s, config);
    expect(overview.npcId).toBe('landlord');
    expect(overview.stageLabel).toBe('尚未结识');
    expect(overview.npcTitle).toContain('陈姐');
  });

  it('青禾商店出现陈姐的求租入口；节点 1 ① 定下顶楼单间：-¥900、好感 +4、进入 acquainted', async () => {
    const s = await fresh();
    const ids = getStreetShopActions(s, config, 'qinghe_store').map((a) => a.id);
    expect(ids).toEqual(expect.arrayContaining(['chen_view_room', 'chen_ask_shop', 'chen_ask_leak']));

    const res = executeStreetShopAction(s, config, 'qinghe_store', 'chen_view_room');
    expect(res.ok).toBe(true);
    expect(res.cashDelta).toBe(-900);
    const next = res.state;
    const arc = ensureChenArc(next);
    expect(arc.stage).toBe('acquainted');
    expect(arc.renting).toBe(true);
    expect(arc.rentMonthly).toBe(450);
    expect(arc.nodesDone).toContain('view_room');
    expect(arc.metTurn).toBe(s.turn);
    expect(arc.workShiftsCount).toBe(1);
    expect(arc.unreadNotice).toContain('钥匙在我这儿，规矩也在我这儿');
    expect(getNpcFavorability(next, CHEN_NPC_ID)).toBe(24);
    expect(next.flags).toContain('chen_renting');
    expect(next.npcVisitedTurns).toBeTruthy();
    // 已经租下后再点看房：失败
    expect(executeStreetShopAction(next, config, 'qinghe_store', 'chen_view_room').ok).toBe(false);
  });

  it('节点 1 ② 问问临街铺面 / ③ 漏不漏雨：各好感 +2、各只能选一次、不改变未结识状态', async () => {
    let s = await fresh();
    const shop = executeStreetShopAction(s, config, 'qinghe_store', 'chen_ask_shop');
    expect(shop.ok).toBe(true);
    expect(getNpcFavorability(shop.state, CHEN_NPC_ID)).toBe(22);
    expect(ensureChenArc(shop.state).nodesDone).toContain('shop_info');
    expect(ensureChenArc(shop.state).stage).toBe('unmet');
    expect(executeStreetShopAction(shop.state, config, 'qinghe_store', 'chen_ask_shop').ok).toBe(false);

    const leak = executeStreetShopAction(s, config, 'qinghe_store', 'chen_ask_leak');
    expect(leak.ok).toBe(true);
    expect(getNpcFavorability(leak.state, CHEN_NPC_ID)).toBe(22);
    expect(ensureChenArc(leak.state).nodesDone).toContain('leak_asked');
    expect(executeStreetShopAction(leak.state, config, 'qinghe_store', 'chen_ask_leak').ok).toBe(false);

    // 先问漏雨再看房：好感 26，节点 3 直接具备门槛
    s = executeStreetShopAction(leak.state, config, 'qinghe_store', 'chen_view_room').state;
    expect(getNpcFavorability(s, CHEN_NPC_ID)).toBe(26);
    expect(isChenRepairAvailable({ ...s, turn: 2 })).toBe(true);
  });

  it('现金不够 ¥900 押一付一时看房失败', async () => {
    const s = { ...(await fresh()), cash: 899 };
    expect(executeStreetShopAction(s, config, 'qinghe_store', 'chen_view_room').ok).toBe(false);
  });
});

describe('陈姐线 · 节点 2 第一个收租日', () => {
  it('已租房过了一季才到收租日', async () => {
    const s = await rented();
    expect(isChenRentDayDue(s)).toBe(false);
    expect(isChenRentDayDue({ ...s, turn: s.turn + 1 })).toBe(true);
    const actions = getStreetShopActions({ ...s, turn: s.turn + 1 }, config, 'qinghe_store').map((a) => a.id);
    expect(actions).toEqual(
      expect.arrayContaining(['chen_rent_day_pay', 'chen_rent_day_grace', 'chen_rent_day_hide']),
    );
  });

  it('① 按时交租：-¥1,350、好感 +6；② 缓一周：好感 +3、欠租 7 天标记；③ 躲着不见：好感 -8 并引出欠租风波', async () => {
    const base = { ...(await rented({ turn: 2 })), cash: 5000 };
    const pay = interactWithChen(base, config, 'chen_rent_day_pay', createRng(1));
    expect(pay.ok).toBe(true);
    expect(pay.state.cash - base.cash).toBe(-1350);
    expect(getNpcFavorability(pay.state, CHEN_NPC_ID)).toBe(30);
    expect(ensureChenArc(pay.state).nodesDone).toContain('rent_day');
    expect(isChenRentDayDue(pay.state)).toBe(false);

    const grace = interactWithChen(base, config, 'chen_rent_day_grace', createRng(1));
    expect(grace.ok).toBe(true);
    expect(grace.state.cash).toBe(base.cash);
    expect(getNpcFavorability(grace.state, CHEN_NPC_ID)).toBe(27);
    expect(ensureChenArc(grace.state).rentGrace).toBe(true);
    expect(grace.state.flags).toContain('chen_rent_grace');
    expect(isChenArrearsAvailable(grace.state)).toBe(true);

    const hide = interactWithChen(base, config, 'chen_rent_day_hide', createRng(1));
    expect(hide.ok).toBe(true);
    expect(getNpcFavorability(hide.state, CHEN_NPC_ID)).toBe(16);
    expect(hide.state.flags).toContain('chen_rent_hide');
    expect(isChenArrearsAvailable(hide.state)).toBe(true);
  });

  it('现金不足时「按时交租」不可选', async () => {
    const base = { ...(await rented({ turn: 2 })), cash: 1000 };
    expect(interactWithChen(base, config, 'chen_rent_day_pay', createRng(1)).ok).toBe(false);
  });
});

describe('陈姐线 · 节点 3 雨夜漏水', () => {
  it('触发门槛：第 2 季起、好感 ≥25 或节点 1 选过 ③', async () => {
    const s = await rented(); // 好感 24
    expect(isChenRepairAvailable({ ...s, turn: 2 })).toBe(false);
    expect(isChenRepairAvailable({ ...withFavor(s, 25), turn: 2 })).toBe(true);
    expect(isChenRepairAvailable({ ...withFavor(s, 40), turn: 1 })).toBe(false);
    const leakAsked = { ...s, chenArc: { ...ensureChenArc(s), nodesDone: ['view_room', 'leak_asked'] } };
    expect(isChenRepairAvailable({ ...leakAsked, turn: 2 })).toBe(true);
  });

  it('① 帮补漏：+¥200 房租减免、体力 -12、好感 +12、标记帮她修过房', async () => {
    const base = { ...withFavor(await rented(), 30), turn: 2 };
    const res = interactWithChen(base, config, 'chen_repair_help', createRng(1));
    expect(res.ok).toBe(true);
    expect(res.state.cash - base.cash).toBe(200);
    expect(res.state.stats.stamina).toBe(base.stats.stamina - 12);
    expect(getNpcFavorability(res.state, CHEN_NPC_ID)).toBe(42);
    expect(res.state.flags).toContain('chen_repaired');
    expect(ensureChenArc(res.state).repairedRoom).toBe(true);
    expect(isChenRepairAvailable(res.state)).toBe(false);
  });

  it('② 叫水电工：-¥80、好感 +5；③ 婉拒：好感 -2', async () => {
    const base = { ...withFavor(await rented(), 30), turn: 2, cash: 5000 };
    const call = interactWithChen(base, config, 'chen_repair_call', createRng(1));
    expect(call.ok).toBe(true);
    expect(call.state.cash - base.cash).toBe(-80);
    expect(getNpcFavorability(call.state, CHEN_NPC_ID)).toBe(35);
    const decline = interactWithChen(base, config, 'chen_repair_decline', createRng(1));
    expect(decline.ok).toBe(true);
    expect(decline.state.cash).toBe(base.cash);
    expect(getNpcFavorability(decline.state, CHEN_NPC_ID)).toBe(28);
  });
});

describe('陈姐线 · 节点 4 欠租风波', () => {
  it('触发：欠租 / 缓一周 / 躲着不见 / 现金 < ¥300', async () => {
    const s = await rented();
    expect(isChenArrearsAvailable(s)).toBe(false);
    expect(isChenArrearsAvailable({ ...s, cash: 299 })).toBe(true);
    expect(isChenArrearsAvailable({ ...s, chenArc: { ...ensureChenArc(s), arrearsCount: 1 } })).toBe(true);
    expect(isChenArrearsAvailable({ ...s, chenArc: { ...ensureChenArc(s), rentGrace: true } })).toBe(true);
    expect(isChenArrearsAvailable({ ...s, flags: ['chen_rent_hide'] })).toBe(true);
  });

  it('① 打欠条：+¥450~¥900、好感 +8、免滞纳金；② 干活抵租：+¥80~¥120、体力 -8、好感 +10；③ 当天结清：-¥450、好感 +5', async () => {
    const hide = interactWithChen({ ...(await rented({ turn: 2 })) }, config, 'chen_rent_day_hide', createRng(1)).state;
    const base = { ...hide, cash: 5000, npcFavorability: { [CHEN_NPC_ID]: 40 } };

    const iou = interactWithChen(base, config, 'chen_arrears_iou', createRng(3));
    expect(iou.ok).toBe(true);
    const got = iou.state.cash - base.cash;
    expect(got).toBeGreaterThanOrEqual(450);
    expect(got).toBeLessThanOrEqual(900);
    expect(getNpcFavorability(iou.state, CHEN_NPC_ID)).toBe(48);
    expect(iou.state.flags).toContain('chen_iou');
    expect(ensureChenArc(iou.state).arrearsCount).toBeGreaterThanOrEqual(1);
    expect(isChenArrearsAvailable(iou.state)).toBe(false);

    const work = interactWithChen(base, config, 'chen_arrears_work', createRng(3));
    expect(work.ok).toBe(true);
    const credit = work.state.cash - base.cash;
    expect(credit).toBeGreaterThanOrEqual(80);
    expect(credit).toBeLessThanOrEqual(120);
    expect(work.state.stats.stamina).toBe(base.stats.stamina - 8);
    expect(getNpcFavorability(work.state, CHEN_NPC_ID)).toBe(50);
    expect(ensureChenArc(work.state).arrearsByWork).toBe(true);
    expect(work.state.flags).toContain('chen_arrears_work');

    const clear = interactWithChen(base, config, 'chen_arrears_clear', createRng(3));
    expect(clear.ok).toBe(true);
    expect(clear.state.cash - base.cash).toBe(-450);
    expect(getNpcFavorability(clear.state, CHEN_NPC_ID)).toBe(45);
    expect(ensureChenArc(clear.state).arrearsCount).toBe(0);
    expect(ensureChenArc(clear.state).rentGrace).toBe(false);
  });
});

describe('陈姐线 · 节点 5 转租的念头', () => {
  it('触发门槛：第 3 季、好感 ≥50、租住满 2 季、无欠租', async () => {
    const s = withFavor(await rented(), 50);
    expect(isChenSubletAvailable({ ...s, turn: 2 })).toBe(false); // 未满 2 季
    expect(isChenSubletAvailable({ ...s, turn: 3 })).toBe(true);
    expect(isChenSubletAvailable({ ...withFavor(s, 49), turn: 3 })).toBe(false);
    expect(
      isChenSubletAvailable({ ...s, turn: 3, chenArc: { ...ensureChenArc(s), arrearsCount: 1 } }),
    ).toBe(false);
  });

  it('① 接下转租：-¥900 押金、好感 +8、解锁转租；② 只介绍：+¥150、好感 +5；③ 不接：好感不变', async () => {
    const base = { ...withFavor(await rented(), 50), turn: 3, cash: 5000 };
    const take = interactWithChen(base, config, 'chen_sublet_take', createRng(2));
    expect(take.ok).toBe(true);
    expect(take.state.cash - base.cash).toBe(-900);
    expect(getNpcFavorability(take.state, CHEN_NPC_ID)).toBe(58);
    expect(ensureChenArc(take.state).subletUnlocked).toBe(true);
    expect(take.state.flags).toContain('chen_sublet');

    const intro = interactWithChen(base, config, 'chen_sublet_intro', createRng(2));
    expect(intro.ok).toBe(true);
    expect(intro.state.cash - base.cash).toBe(150);
    expect(getNpcFavorability(intro.state, CHEN_NPC_ID)).toBe(55);

    const decline = interactWithChen(base, config, 'chen_sublet_decline', createRng(2));
    expect(decline.ok).toBe(true);
    expect(decline.state.cash).toBe(base.cash);
    expect(getNpcFavorability(decline.state, CHEN_NPC_ID)).toBe(50);
    expect(isChenSubletAvailable(decline.state)).toBe(false);
  });

  it('转租差价按季入账：每月 ¥150–¥250（每季 3 个月）', async () => {
    const s = { ...withFavor(await rented(), 50), turn: 3, cash: 5000 };
    const taken = interactWithChen(s, config, 'chen_sublet_take', createRng(2)).state;
    const res = evaluateChenArcOnQuarterAdvance({ ...taken, chenArc: { ...ensureChenArc(taken), nodesDone: [...ensureChenArc(taken).nodesDone, 'rent_day'] } }, config, createRng(5));
    const spread = createRng(5).int(150, 250) * 3;
    const rng = createRng(5);
    const rent = 450 * 3;
    // evaluate 的随机顺序：先房租（无随机）→ 转租差价
    expect(res.state.cash - taken.cash).toBe(rng.int(150, 250) * 3 - rent);
    expect(res.state.cash - taken.cash).toBe(spread - rent);
    expect(res.notice).toContain('转租差价');
  });
});

describe('陈姐线 · 节点 6 三栋楼的去留（邀约解锁）', () => {
  it('Q4 起、好感 ≥70、完成转租或现金 ≥¥12,000 才能解锁邀约', async () => {
    const s = await rented();
    expect(isChenOpportunityReady({ ...withFavor({ ...s, turn: 4, cash: 12000 }, 70) })).toBe(true);
    expect(isChenOpportunityReady({ ...withFavor({ ...s, turn: 4, cash: 11999 }, 70) })).toBe(false);
    expect(isChenOpportunityReady({ ...withFavor({ ...s, turn: 3, cash: 12000 }, 70) })).toBe(false);
    expect(isChenOpportunityReady({ ...withFavor({ ...s, turn: 4, cash: 12000 }, 69) })).toBe(false);
    const sublet = { ...s, chenArc: { ...ensureChenArc(s), subletUnlocked: true } };
    expect(isChenOpportunityReady({ ...withFavor({ ...sublet, turn: 4, cash: 1000 }, 70) })).toBe(true);
  });

  it('季度推进时解锁：stage → opportunity_ready、flag 与未读通知、长期记忆', async () => {
    const base = withFavor({ ...(await rented()), turn: 4, cash: 30000 }, 70);
    base.chenArc = { ...ensureChenArc(base), nodesDone: ['view_room', 'rent_day', 'repair', 'sublet'], subletUnlocked: true };
    const res = evaluateChenArcOnQuarterAdvance(base, config, createRng(4));
    const arc = ensureChenArc(res.state);
    expect(arc.stage).toBe('opportunity_ready');
    expect(res.state.flags).toContain('chen_opportunity_unlocked');
    expect(arc.unreadNotice).toContain('【重要机会】');
    expect(arc.memoryNotes[0]).toContain('黄铜钥匙');
    expect(res.notice).toContain('【重要机会】');
  });

  it('条件不满足时不解锁', async () => {
    const base = withFavor({ ...(await rented()), turn: 4, cash: 30000 }, 69);
    const res = evaluateChenArcOnQuarterAdvance(base, config, createRng(4));
    expect(ensureChenArc(res.state).stage).toBe('acquainted');
  });
});

describe('陈姐线 · 重大选择四分支', () => {
  it('非 opportunity_ready 时不能选分支', async () => {
    const res = chooseChenOpportunityBranch(await rented(), config, 'keep_agent', createRng(1));
    expect(res.ok).toBe(false);
  });

  it('A 整栋承包：押金 ¥6,000、好感 +15、老周 +3、解锁二房东与城市变化、自己那间免租', () => {
    const res = chooseChenOpportunityBranch(oppReady(), config, 'contract', createRng(1));
    expect(res.ok).toBe(true);
    expect(res.state.cash - oppReady().cash).toBe(-6000);
    expect(getNpcFavorability(res.state, CHEN_NPC_ID)).toBe(85);
    expect(getNpcFavorability(res.state, CHEN_ZHOU_NPC_ID)).toBe(23);
    const arc = ensureChenArc(res.state);
    expect(arc.stage).toBe('resolved_contract');
    expect(arc.branch).toBe('contract');
    expect(res.state.flags).toEqual(
      expect.arrayContaining(['chen_branch_contract', 'chen_erfangdong', 'city_chen_contract', 'city_lights_plus_two']),
    );
    expect(res.message).toContain('整栋承包');
    // 现金不足押金
    expect(chooseChenOpportunityBranch(oppReady({ cash: 5999 }), config, 'contract', createRng(1)).ok).toBe(false);
  });

  it('A 承包季度收益：每季 +¥2,400~¥5,400、不收房租；满 2 季且按时交保底得「钥匙串」标记', () => {
    let s = chooseChenOpportunityBranch(oppReady(), config, 'contract', createRng(1)).state;
    s = { ...s, turn: 5, cash: 5000 };
    const q1 = evaluateChenArcOnQuarterAdvance(s, config, createRng(9));
    const inc = q1.state.cash - s.cash;
    expect(inc).toBeGreaterThanOrEqual(2400);
    expect(inc).toBeLessThanOrEqual(5400);
    expect(inc).toBe(createRng(9).int(2400, 5400));
    expect(ensureChenArc(q1.state).quartersSinceDecision).toBe(1);
    expect(ensureChenArc(q1.state).totalEarned).toBe(inc);
    expect(q1.notice).not.toContain('房租 -');
    expect(q1.state.flags).not.toContain('chen_ending_keys');

    const q2 = evaluateChenArcOnQuarterAdvance({ ...q1.state, turn: 6 }, config, createRng(10));
    expect(ensureChenArc(q2.state).quartersSinceDecision).toBe(2);
    expect(q2.state.flags).toContain('chen_ending_keys');
    expect(ensureChenArc(q2.state).followupMilestoneDone).toBe(true);
    expect(q2.notice).toContain('黄铜钥匙');
    expect(ensureChenArc(q2.state).memoryNotes[0]).toContain('东桥街的灯，后来是你一间间点亮的');
  });

  it('A 承包违约：现金 < ¥4,300 时陈姐先垫一次，第二次按合同收房、押金不退', () => {
    let s = chooseChenOpportunityBranch(oppReady(), config, 'contract', createRng(1)).state;
    s = { ...s, turn: 5, cash: 4000 };
    const first = evaluateChenArcOnQuarterAdvance(s, config, createRng(9));
    expect(ensureChenArc(first.state).stage).toBe('resolved_contract');
    expect(ensureChenArc(first.state).arrearsCount).toBe(1);
    expect(first.state.cash).toBe(4000);
    expect(first.notice).toContain('垫了一次');

    const second = evaluateChenArcOnQuarterAdvance({ ...first.state, turn: 6 }, config, createRng(9));
    expect(ensureChenArc(second.state).stage).toBe('resolved_contract_lost');
    expect(second.state.flags).toContain('chen_contract_lost');
    expect(second.state.cash).toBe(4000);
    expect(second.notice).toContain('收回三栋楼');
    // 被收房后不再有承包收益
    const third = evaluateChenArcOnQuarterAdvance({ ...second.state, turn: 7, cash: 20000 }, config, createRng(9));
    expect(ensureChenArc(third.state).stage).toBe('resolved_contract_lost');
  });

  it('B 合伙翻新做日租：-¥8,000、好感 +8、解锁短租、房租每月 +¥50~¥100、每季 +¥900~¥1,800', () => {
    const base = oppReady();
    const res = chooseChenOpportunityBranch(base, config, 'sublet_fitout', createRng(1));
    expect(res.ok).toBe(true);
    expect(res.state.cash - base.cash).toBe(-8000);
    expect(getNpcFavorability(res.state, CHEN_NPC_ID)).toBe(78);
    const arc = ensureChenArc(res.state);
    expect(arc.stage).toBe('resolved_sublet_fitout');
    expect(arc.branch).toBe('sublet_fitout');
    const bump = createRng(1).int(50, 100);
    expect(arc.rentMonthly).toBe(450 + bump);
    expect(res.state.flags).toEqual(
      expect.arrayContaining(['chen_branch_sublet_fitout', 'chen_short_stay', 'city_chen_fitout']),
    );
    // 季度：先交房租（新月租 × 3），再拿分成
    const s = { ...res.state, turn: 5, cash: 20000 };
    const q = evaluateChenArcOnQuarterAdvance(s, config, createRng(20));
    const income = createRng(20).int(900, 1800);
    expect(q.state.cash - s.cash).toBe(income - arc.rentMonthly * 3);
    expect(ensureChenArc(q.state).totalEarned).toBe(income);
    expect(q.notice).toContain('日租分成');
    // 现金不足 ¥8,000 不能选
    expect(chooseChenOpportunityBranch(oppReady({ cash: 7999 }), config, 'sublet_fitout', createRng(1)).ok).toBe(false);
  });

  it('C 劝她留着找代管：不花钱、好感 +12、街坊 +3、房租永久 ¥300/月、解锁低价好房、每季抽成 +¥300~¥600、「留灯」标记', () => {
    const base = oppReady({ cash: 800 });
    const res = chooseChenOpportunityBranch(base, config, 'keep_agent', createRng(1));
    expect(res.ok).toBe(true);
    expect(res.state.cash).toBe(base.cash);
    expect(getNpcFavorability(res.state, CHEN_NPC_ID)).toBe(82);
    expect(getNpcFavorability(res.state, 'auntie_wang')).toBe(23);
    expect(getNpcFavorability(res.state, 'partner')).toBe(23);
    const arc = ensureChenArc(res.state);
    expect(arc.stage).toBe('resolved_keep_agent');
    expect(arc.branch).toBe('keep_agent');
    expect(arc.rentMonthly).toBe(300);
    expect(res.state.flags).toEqual(
      expect.arrayContaining(['chen_branch_keep_agent', 'chen_low_rent_room', 'city_chen_keep', 'chen_ending_lamp']),
    );
    const s = { ...res.state, turn: 5, cash: 5000 };
    const q = evaluateChenArcOnQuarterAdvance(s, config, createRng(30));
    const income = createRng(30).int(300, 600);
    expect(q.state.cash - s.cash).toBe(income - 900);
    expect(q.notice).toContain('代管抽成');
  });

  it('D 介绍给收房的人：一次性介绍费 ¥5,000~¥8,000、陈姐 -30、老周 -10、解锁群租中介、房租 +15%、换号码标记', () => {
    const base = oppReady();
    const res = chooseChenOpportunityBranch(base, config, 'broker', createRng(1));
    expect(res.ok).toBe(true);
    const fee = res.state.cash - base.cash;
    expect(fee).toBe(createRng(1).int(5000, 8000));
    expect(getNpcFavorability(res.state, CHEN_NPC_ID)).toBe(40);
    expect(getNpcFavorability(res.state, CHEN_ZHOU_NPC_ID)).toBe(10);
    const arc = ensureChenArc(res.state);
    expect(arc.stage).toBe('resolved_broker');
    expect(arc.branch).toBe('broker');
    expect(arc.totalEarned).toBe(fee);
    expect(arc.rentMonthly).toBe(Math.round(450 * 1.15));
    expect(res.state.flags).toEqual(
      expect.arrayContaining([
        'chen_branch_broker',
        'chen_group_broker',
        'city_chen_broker',
        'zhou_node5_threshold_6000',
        'chen_ending_phone_changed',
      ]),
    );
    // 季度：没有持续收入，只按涨后的房租交租
    const s = { ...res.state, turn: 5, cash: 20000 };
    const q = evaluateChenArcOnQuarterAdvance(s, config, createRng(30));
    expect(q.state.cash - s.cash).toBe(-Math.round(450 * 1.15) * 3);
    // 后续群租中介：每季一次，+¥2,000~¥3,000、热度 +2
    const intro = executeStreetShopAction(s, config, 'qinghe_store', 'chen_broker_intro');
    expect(intro.ok).toBe(true);
    const gain = intro.state.cash - s.cash;
    expect(gain).toBeGreaterThanOrEqual(2000);
    expect(gain).toBeLessThanOrEqual(3000);
    expect(intro.state.stats.heat).toBe(s.stats.heat + 2);
    expect(executeStreetShopAction(intro.state, config, 'qinghe_store', 'chen_broker_intro').ok).toBe(false);
    // 陈姐走了：送礼被退回
    const gift = sendStreetChenGift(intro.state, config);
    expect(gift.ok).toBe(false);
  });

  it('街景导出 chooseStreetChenBranch 与手机回复走同一套四分支', async () => {
    const res = chooseStreetChenBranch(oppReady(), config, 'keep_agent');
    expect(res.ok).toBe(true);
    expect(ensureChenArc(res.state).branch).toBe('keep_agent');
    const ids = getStreetShopActions(oppReady(), config, 'qinghe_store').map((a) => a.id);
    expect(ids).toEqual(
      expect.arrayContaining([
        'chen_branch_contract',
        'chen_branch_sublet_fitout',
        'chen_branch_keep_agent',
        'chen_branch_broker',
      ]),
    );
  });
});

describe('陈姐线 · 季度房租结算', () => {
  it('租房每季自动结算：扣一个月租 × 3，通知里带房租明细', async () => {
    const s = { ...(await rented()), turn: 2, cash: 5000 };
    const res = evaluateChenArcOnQuarterAdvance(s, config, createRng(1));
    expect(res.state.cash).toBe(5000 - 1350);
    expect(res.notice).toContain('房租 -¥1,350');
    expect(ensureChenArc(res.state).arrearsCount).toBe(0);
  });

  it('现金不足房租：记一次欠租、好感 -3、打上欠租标记（可触发欠租风波）', async () => {
    const s = { ...(await rented()), turn: 2, cash: 1000 };
    const res = evaluateChenArcOnQuarterAdvance(s, config, createRng(1));
    expect(res.state.cash).toBe(1000);
    expect(ensureChenArc(res.state).arrearsCount).toBe(1);
    expect(getNpcFavorability(res.state, CHEN_NPC_ID)).toBe(21);
    expect(res.state.flags).toContain('chen_arrears');
    expect(res.notice).toContain('欠租');
    expect(isChenArrearsAvailable(res.state)).toBe(true);
  });

  it('未结识陈姐时季度结算不产生任何陈姐线变化', async () => {
    const s = { ...(await fresh()), cash: 5000 };
    const res = evaluateChenArcOnQuarterAdvance(s, config, createRng(1));
    expect(res.state.cash).toBe(5000);
    expect(res.notice).toBeNull();
    expect(res.state.chenArc).toBeUndefined();
  });

  it('跨季流程接入：advanceStreetQuarter 结算面板出现「陈姐 · 房租与分成」一行', async () => {
    const s = { ...(await rented()), cash: 10000 };
    const adv = playStreetQuarter(s, config);
    expect(adv.state.turn).toBe(s.turn + 1);
    expect(adv.state.cash).toBeLessThan(s.cash);
    const labels = adv.state.streetJournal?.entries.map((e) => `${e.label}:${e.amount}`) ?? [];
    expect(labels).toContain('陈姐 · 房租与分成:-1350');
    expect(adv.eventNote ?? '').toContain('【陈姐】房租');
  });
});

describe('陈姐线 · 日常对话池（按好感档位）', () => {
  it('档位：低 0–29 / 中 30–69 / 高 70–100，每档 5 句', () => {
    expect(getChenFavorTier(0)).toBe('low');
    expect(getChenFavorTier(29)).toBe('low');
    expect(getChenFavorTier(30)).toBe('mid');
    expect(getChenFavorTier(69)).toBe('mid');
    expect(getChenFavorTier(70)).toBe('high');
    expect(getChenFavorTier(100)).toBe('high');
    expect(CHEN_DIALOGUE.low).toHaveLength(5);
    expect(CHEN_DIALOGUE.mid).toHaveLength(5);
    expect(CHEN_DIALOGUE.high).toHaveLength(5);
    expect(CHEN_DIALOGUE.low).toContain('房租按月交，别让我月底再来敲一趟。');
    expect(CHEN_DIALOGUE.mid).toContain('街上要是有人欺负你，可以报我的名字。');
    expect(CHEN_DIALOGUE.high).toContain('以后不管搬到哪儿，常回来让我看看。');
  });

  it('getChenDialogue 按当前好感档位抽句；街景「跟陈姐唠两句」展示该句且每季一次', async () => {
    const s = await rented();
    const low = withFavor(s, 20);
    const mid = withFavor(s, 50);
    const high = withFavor(s, 80);
    for (const seed of [1, 2, 3, 4, 5, 6, 7]) {
      expect(CHEN_DIALOGUE.low).toContain(getChenDialogue(low, createRng(seed)));
      expect(CHEN_DIALOGUE.mid).toContain(getChenDialogue(mid, createRng(seed)));
      expect(CHEN_DIALOGUE.high).toContain(getChenDialogue(high, createRng(seed)));
    }
    const actions = getStreetShopActions(low, config, 'qinghe_store');
    const chat = actions.find((a) => a.id === 'chen_chat');
    expect(chat).toBeTruthy();
    expect(CHEN_DIALOGUE.low.some((line) => chat!.detail.includes(line))).toBe(true);
    const res = executeStreetShopAction(low, config, 'qinghe_store', 'chen_chat');
    expect(res.ok).toBe(true);
    expect(CHEN_DIALOGUE.low.some((line) => res.message.includes(line))).toBe(true);
    expect(executeStreetShopAction(res.state, config, 'qinghe_store', 'chen_chat').ok).toBe(false);
  });
});

describe('陈姐线 · 来信、送礼与旧存档', () => {
  it('看房后的未读通知进入街坊来信（from: landlord），读信清除 unreadNotice', async () => {
    const s = await rented();
    const letters = journal(s).letters.filter((m) => m.from === 'landlord');
    expect(letters.length).toBeGreaterThan(0);
    expect(letters[0].text).toContain('钥匙在我这儿');
    const read = readThread(s, 'landlord');
    expect(read.chenArc!.unreadNotice).toBeNull();
  });

  it('手机送礼给陈姐：发 ¥300 红包，好感上升；未结识也可直接发', async () => {
    const s = { ...(await rented()), cash: 5000 };
    const res = sendStreetChenGift(s, config);
    expect(res.ok).toBe(true);
    expect(res.cashDelta).toBe(-300);
    expect(getNpcFavorability(res.state, CHEN_NPC_ID)).toBeGreaterThan(24);
  });

  it('旧存档（无 chenArc）迁移后不出现陈姐线字段；已有 chenArc 的存档迁移后保留', async () => {
    const legacy = await fresh();
    const migrated = migrateSaveState(legacy, config);
    expect(migrated.chenArc).toBeUndefined();
    expect(ensureChenArc(migrated).stage).toBe('unmet');
    // 旧存档的青禾商店里不出现任何收租/分支动作，只有未结识时的看房入口
    const ids = getStreetShopActions(migrated, config, 'qinghe_store').map((a) => a.id);
    expect(ids).toContain('chen_view_room');
    expect(ids.some((id) => id.startsWith('chen_rent_') || id.startsWith('chen_branch_'))).toBe(false);

    const kept = migrateSaveState(await rented(), config);
    expect(ensureChenArc(kept).stage).toBe('acquainted');
    expect(ensureChenArc(kept).renting).toBe(true);
  });

  it('advanceStreetQuarter 在 summary 前的阶段推进后仍保留陈姐线存档字段', async () => {
    const s = await rented();
    const adv = advanceStreetQuarter(s, config);
    expect(adv.state.chenArc?.stage).toMatch(/acquainted|opportunity_ready/);
  });
});
