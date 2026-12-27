import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { GameConfigBundle, GameState, ZhouArcState } from '../types/game';
import { getZhouBranch, isZhouReminderDone, isZhouRetired } from './blackTechEngine';
import { getNpcFavorability } from './npcEngine';
import { createRng } from './rng';
import { migrateSaveState } from './storage';
import { journal, readThread } from './streetJournal';
import {
  ZHOU_DIALOGUE,
  ZHOU_NPC_ID,
  ZHOU_PATROL_INCIDENTS,
  chooseZhouOpportunityBranch,
  ensureZhouArc,
  evaluateZhouArcOnQuarterAdvance,
  getZhouArcOverview,
  getZhouDialogue,
  getZhouFavorTier,
  getZhouGrayIncome,
  getZhouGrayThreshold,
  interactWithZhou,
  isZhouFavorAvailable,
  isZhouHandoverAvailable,
  isZhouOpportunityReady,
  isZhouPatrolAvailable,
  isZhouReminderAvailable,
} from './zhouArcEngine';
import {
  chooseStreetZhouBranch,
  executeStreetShopAction,
  getStreetShopActions,
  resetStreetSession,
  sendStreetZhouGift,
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
const GRAY_LEDGER = { black_tech_ops: { income: 8000, quarters: 2 } };

async function fresh(): Promise<GameState> {
  return resetStreetSession(config);
}

function withFavor(state: GameState, favor: number): GameState {
  return { ...state, npcFavorability: { ...(state.npcFavorability ?? {}), [ZHOU_NPC_ID]: favor } };
}

function withZhou(state: GameState, over: Partial<ZhouArcState>): GameState {
  return { ...state, zhouArc: { ...ensureZhouArc(state), ...over } };
}

async function met(over: Partial<GameState> = {}): Promise<GameState> {
  const s = await fresh();
  const res = executeStreetShopAction(s, config, 'camellia_cafe', 'zhou_meet_honest');
  expect(res.ok).toBe(true);
  return { ...res.state, ...over };
}

/** 重大选择待回应状态（Q4、好感 70、灰色账本 8000） */
async function oppReady(over: Partial<GameState> = {}): Promise<GameState> {
  const base = await met({ turn: 4, cash: 30000, routeLedger: GRAY_LEDGER });
  const ready = withZhou(withFavor(base, 70), { stage: 'opportunity_ready' });
  return { ...ready, ...over };
}

beforeEach(() => {
  vi.stubGlobal('localStorage', createMemoryStorage());
});

describe('老周线 · 基础与节点 1 照面', () => {
  it('新档/旧档没有 zhouArc：ensureZhouArc 回落 unmet，概览为尚未结识', async () => {
    const s = await fresh();
    expect(s.zhouArc).toBeUndefined();
    const arc = ensureZhouArc(s);
    expect(arc.stage).toBe('unmet');
    expect(arc.patrolMode).toBe('none');
    const overview = getZhouArcOverview(s, config);
    expect(overview.npcId).toBe('district_cop');
    expect(overview.npcTitle).toContain('老周');
    expect(overview.stageLabel).toBe('尚未结识');
  });

  it('山茶咖啡出现照面选项；① 老实报名字来处：好感 +4、进入 acquainted', async () => {
    const s = await fresh();
    const ids = getStreetShopActions(s, config, 'camellia_cafe').map((a) => a.id);
    expect(ids).toEqual(expect.arrayContaining(['zhou_meet_honest', 'zhou_meet_vague', 'zhou_meet_chat']));
    expect(ids.some((id) => id.startsWith('zhou_patrol_') || id.startsWith('zhou_branch_'))).toBe(false);

    const res = executeStreetShopAction(s, config, 'camellia_cafe', 'zhou_meet_honest');
    expect(res.ok).toBe(true);
    expect(res.cashDelta).toBe(0);
    const arc = ensureZhouArc(res.state);
    expect(arc.stage).toBe('acquainted');
    expect(arc.nodesDone).toContain('meet');
    expect(arc.metTurn).toBe(s.turn);
    expect(arc.workShiftsCount).toBe(1);
    expect(arc.unreadNotice).toContain('照面');
    expect(getNpcFavorability(res.state, ZHOU_NPC_ID)).toBe(24);
    expect(res.message).toContain('新来的？叫什么，从哪儿来。');
    // 已照面后再点：失败
    expect(executeStreetShopAction(res.state, config, 'camellia_cafe', 'zhou_meet_honest').ok).toBe(false);
  });

  it('② 含糊两句带过：好感 -3 并记下你的脸；③ 顺势打听夜市：好感 +2', async () => {
    const s = await fresh();
    const vague = executeStreetShopAction(s, config, 'camellia_cafe', 'zhou_meet_vague');
    expect(vague.ok).toBe(true);
    expect(getNpcFavorability(vague.state, ZHOU_NPC_ID)).toBe(17);
    expect(vague.state.flags).toContain('zhou_face_remembered');
    expect(ensureZhouArc(vague.state).stage).toBe('acquainted');

    const chat = executeStreetShopAction(s, config, 'camellia_cafe', 'zhou_meet_chat');
    expect(chat.ok).toBe(true);
    expect(getNpcFavorability(chat.state, ZHOU_NPC_ID)).toBe(22);
  });
});

describe('老周线 · 节点 2 治安协管', () => {
  it('门槛：照面后、第 2 季起、好感 ≥20 或帮过街坊', async () => {
    const s = await met();
    expect(isZhouPatrolAvailable(s)).toBe(false); // 第 1 季
    expect(isZhouPatrolAvailable({ ...s, turn: 2 })).toBe(true);
    expect(isZhouPatrolAvailable({ ...withFavor(s, 19), turn: 2 })).toBe(false);
    expect(isZhouPatrolAvailable({ ...withFavor(s, 19), turn: 2, flags: ['zhou_helped_neighbor'] })).toBe(true);
  });

  it('① 接下协管：每季 2–4 晚、每晚 ¥60–90、体力 -8/晚、好感 +10、随机小事', async () => {
    const base = { ...(await met()), turn: 2 };
    const res = interactWithZhou(base, config, 'zhou_patrol_accept', createRng(3));
    expect(res.ok).toBe(true);
    const gain = res.state.cash - base.cash;
    expect(gain).toBeGreaterThanOrEqual(120);
    expect(gain).toBeLessThanOrEqual(360);
    const staminaLoss = base.stats.stamina - res.state.stats.stamina;
    expect(staminaLoss % 8).toBe(0);
    expect(staminaLoss).toBeGreaterThanOrEqual(16);
    expect(staminaLoss).toBeLessThanOrEqual(32);
    expect(getNpcFavorability(res.state, ZHOU_NPC_ID)).toBe(34);
    const arc = ensureZhouArc(res.state);
    expect(arc.patrolMode).toBe('regular');
    expect(arc.nodesDone).toContain('patrol');
    expect(arc.totalEarned).toBe(gain);
    expect(res.message).toContain('遇到');
    expect(ZHOU_PATROL_INCIDENTS.some((i) => res.message.includes(i))).toBe(true);
  });

  it('② 婉拒：好感不变；③ 只答应偶尔帮忙：每季 1 晚、好感 +4', async () => {
    const base = { ...(await met()), turn: 2, cash: 5000 };
    const decline = interactWithZhou(base, config, 'zhou_patrol_decline', createRng(3));
    expect(decline.ok).toBe(true);
    expect(decline.state.cash).toBe(base.cash);
    expect(getNpcFavorability(decline.state, ZHOU_NPC_ID)).toBe(24);
    expect(ensureZhouArc(decline.state).patrolMode).toBe('none');
    expect(ensureZhouArc(decline.state).nodesDone).toContain('patrol');

    const occ = interactWithZhou(base, config, 'zhou_patrol_occasional', createRng(3));
    expect(occ.ok).toBe(true);
    const gain = occ.state.cash - base.cash;
    expect(gain).toBeGreaterThanOrEqual(60);
    expect(gain).toBeLessThanOrEqual(90);
    expect(base.stats.stamina - occ.state.stats.stamina).toBe(8);
    expect(getNpcFavorability(occ.state, ZHOU_NPC_ID)).toBe(28);
    expect(ensureZhouArc(occ.state).patrolMode).toBe('occasional');
    expect(ensureZhouArc(occ.state).patrolQuarters).toBe(0);
  });

  it('季度结算：协管收入按季入账、协管季度 +1、体力扣减', async () => {
    const base = { ...(await met()), turn: 2, cash: 5000 };
    const regular = interactWithZhou(base, config, 'zhou_patrol_accept', createRng(3)).state;
    const q = evaluateZhouArcOnQuarterAdvance(regular, config, createRng(7));
    const gain = q.state.cash - regular.cash;
    expect(gain).toBeGreaterThanOrEqual(120);
    expect(gain).toBeLessThanOrEqual(360);
    expect(ensureZhouArc(q.state).patrolQuarters).toBe(1);
    expect(q.notice).toContain('治安协管');
    expect(regular.stats.stamina - q.state.stats.stamina).toBeGreaterThanOrEqual(16);

    const occ = interactWithZhou(base, config, 'zhou_patrol_occasional', createRng(3)).state;
    const q2 = evaluateZhouArcOnQuarterAdvance(occ, config, createRng(7));
    const gain2 = q2.state.cash - occ.cash;
    expect(gain2).toBeGreaterThanOrEqual(60);
    expect(gain2).toBeLessThanOrEqual(90);
    expect(ensureZhouArc(q2.state).patrolQuarters).toBe(1);
  });
});

describe('老周线 · 节点 3 第一份人情', () => {
  it('门槛：好感 ≥35 且有灰色行动（灰色账本进账 / 在营灰色生意 / 热度 ≥3）', async () => {
    const s = { ...(await met()), turn: 2 };
    expect(isZhouFavorAvailable(withFavor({ ...s, stats: { ...s.stats, heat: 3 } }, 35), config)).toBe(true);
    expect(isZhouFavorAvailable(withFavor({ ...s, stats: { ...s.stats, heat: 2 } }, 35), config)).toBe(false);
    expect(isZhouFavorAvailable(withFavor({ ...s, stats: { ...s.stats, heat: 3 } }, 34), config)).toBe(false);
    expect(isZhouFavorAvailable(withFavor(s, 35), config)).toBe(false);
    const ledger = withFavor({ ...s, routeLedger: { black_tech_ops: { income: 100, quarters: 1 } } }, 35);
    expect(isZhouFavorAvailable(ledger, config)).toBe(true);
  });

  it('① 就此收手：好感 +8、降低被查概率标记；② 报备：好感 +3、灰色路线下季收益 -10%；③ 继续干：好感 -5、热度 +1', async () => {
    const base = withFavor(
      { ...(await met()), turn: 2, routeLedger: { black_tech_ops: { income: 100, quarters: 1 } } },
      40,
    );
    const stop = interactWithZhou(base, config, 'zhou_favor_stop', createRng(1));
    expect(stop.ok).toBe(true);
    expect(getNpcFavorability(stop.state, ZHOU_NPC_ID)).toBe(48);
    expect(stop.state.flags).toEqual(expect.arrayContaining(['zhou_favor_stop', 'zhou_gray_check_reduced']));

    const report = interactWithZhou(base, config, 'zhou_favor_report', createRng(1));
    expect(report.ok).toBe(true);
    expect(getNpcFavorability(report.state, ZHOU_NPC_ID)).toBe(43);
    expect(report.state.flags).toContain('zhou_favor_report');
    expect(report.state.routeModifiers).toContainEqual({
      routeId: 'black_tech_ops',
      quarters: 1,
      multiplier: 0.9,
    });

    const silent = interactWithZhou(base, config, 'zhou_favor_silent', createRng(1));
    expect(silent.ok).toBe(true);
    expect(getNpcFavorability(silent.state, ZHOU_NPC_ID)).toBe(35);
    expect(silent.state.stats.heat).toBe(base.stats.heat + 1);
    expect(ensureZhouArc(silent.state).nodesDone).toContain('favor');
    // 每节点只选一次
    expect(interactWithZhou(silent.state, config, 'zhou_favor_stop', createRng(1)).ok).toBe(false);
  });
});

describe('老周线 · 节点 4 一句提醒（与 black_tech 预警联动）', () => {
  const reminderBase = async () => {
    const s = await met({ turn: 3, routeLedger: GRAY_LEDGER });
    return withZhou(withFavor(s, 50), { patrolQuarters: 1 });
  };

  it('门槛：第 3 季起、好感 ≥50、协管 ≥1 季、有灰色行动', async () => {
    const s = await reminderBase();
    expect(isZhouReminderAvailable(s, config)).toBe(true);
    expect(isZhouReminderAvailable({ ...s, turn: 2 }, config)).toBe(false);
    expect(isZhouReminderAvailable(withFavor(s, 49), config)).toBe(false);
    expect(isZhouReminderAvailable(withZhou(s, { patrolQuarters: 0 }), config)).toBe(false);
    expect(isZhouReminderAvailable({ ...s, routeLedger: {}, stats: { ...s.stats, heat: 0 } }, config)).toBe(false);
    expect(isZhouReminderAvailable({ ...s, flags: ['zhou_no_more_tips'] }, config)).toBe(false);
  });

  it('① 领情照做：好感 +5，写入 zhou_node4_reminder（black_tech 熟人提醒预警即可触发）', async () => {
    const s = await reminderBase();
    const res = interactWithZhou(s, config, 'zhou_tip_heed', createRng(1));
    expect(res.ok).toBe(true);
    expect(getNpcFavorability(res.state, ZHOU_NPC_ID)).toBe(55);
    expect(res.state.flags).toContain('zhou_node4_reminder');
    expect(isZhouReminderDone(res.state)).toBe(true);
    expect(isZhouReminderDone(s)).toBe(false);
  });

  it('② 转告街坊：声望 +3、好感 -2、之后不再给提醒', async () => {
    const s = await reminderBase();
    const res = interactWithZhou(s, config, 'zhou_tip_tell', createRng(1));
    expect(res.ok).toBe(true);
    expect(res.state.stats.reputation).toBe(s.stats.reputation + 3);
    expect(getNpcFavorability(res.state, ZHOU_NPC_ID)).toBe(48);
    expect(res.state.flags).toEqual(expect.arrayContaining(['zhou_tip_tell', 'zhou_no_more_tips', 'zhou_node4_reminder']));
    const noTips = withZhou(res.state, { nodesDone: ['meet', 'patrol'], followupMilestoneDone: false });
    expect(isZhouReminderAvailable(noTips, config)).toBe(false);
  });

  it('③ 把消息卖给外人：一次性 ¥200–¥500、好感 -15、后续风险 +、计入灰色收入', async () => {
    const s = await reminderBase();
    const before = getZhouGrayIncome(s, config);
    const res = interactWithZhou(s, config, 'zhou_tip_sell', createRng(1));
    expect(res.ok).toBe(true);
    const got = res.state.cash - s.cash;
    expect(got).toBeGreaterThanOrEqual(200);
    expect(got).toBeLessThanOrEqual(500);
    expect(getNpcFavorability(res.state, ZHOU_NPC_ID)).toBe(35);
    expect(res.state.flags).toEqual(
      expect.arrayContaining(['zhou_tip_sell', 'zhou_no_more_tips', 'zhou_risk_up', 'zhou_node4_reminder']),
    );
    expect(res.state.stats.heat).toBe(s.stats.heat + 2);
    expect(getZhouGrayIncome(res.state, config)).toBe(before + got);
    expect(ensureZhouArc(res.state).totalEarned).toBe(got);
  });
});

describe('老周线 · 节点 5 要紧的关头（邀约解锁）', () => {
  it('Q4 起、好感 ≥60、灰色收入 ≥¥8,000 或热度 ≥6', async () => {
    const s = await met({ turn: 4, routeLedger: GRAY_LEDGER });
    expect(isZhouOpportunityReady(withFavor(s, 60), config)).toBe(true);
    expect(isZhouOpportunityReady(withFavor(s, 59), config)).toBe(false);
    expect(isZhouOpportunityReady(withFavor({ ...s, turn: 3 }, 60), config)).toBe(false);
    expect(
      isZhouOpportunityReady(withFavor({ ...s, routeLedger: { black_tech_ops: { income: 7999, quarters: 1 } } }, 60), config),
    ).toBe(false);
    expect(
      isZhouOpportunityReady(withFavor({ ...s, routeLedger: {}, stats: { ...s.stats, heat: 6 } }, 60), config),
    ).toBe(true);
    // 正规路线进账不算灰色收入
    expect(
      isZhouOpportunityReady(withFavor({ ...s, routeLedger: { camellia_cafe_chain: { income: 50000, quarters: 3 } } }, 60), config),
    ).toBe(false);
  });

  it('陈姐线分支 D（zhou_node5_threshold_6000）把门槛从 ¥8,000 降到 ¥6,000', async () => {
    const s = await met({ turn: 4, routeLedger: { black_tech_ops: { income: 6000, quarters: 1 } } });
    expect(getZhouGrayThreshold(s)).toBe(8000);
    expect(getZhouGrayThreshold({ ...s, flags: ['zhou_node5_threshold_6000'] })).toBe(6000);
    expect(isZhouOpportunityReady(withFavor(s, 60), config)).toBe(false);
    expect(isZhouOpportunityReady(withFavor({ ...s, flags: ['zhou_node5_threshold_6000'] }, 60), config)).toBe(true);
  });

  it('季度推进时解锁：stage → opportunity_ready、flag、未读通知、长期记忆', async () => {
    const base = withFavor(await met({ turn: 4, routeLedger: GRAY_LEDGER }), 60);
    const res = evaluateZhouArcOnQuarterAdvance(base, config, createRng(1));
    const arc = ensureZhouArc(res.state);
    expect(arc.stage).toBe('opportunity_ready');
    expect(res.state.flags).toContain('zhou_opportunity_unlocked');
    expect(arc.unreadNotice).toContain('【重要机会】');
    expect(arc.memoryNotes[0]).toContain('巷口');
    expect(res.notice).toContain('【重要机会】');
  });

  it('条件不满足时不解锁', async () => {
    const base = withFavor(await met({ turn: 4, routeLedger: GRAY_LEDGER }), 59);
    const res = evaluateZhouArcOnQuarterAdvance(base, config, createRng(1));
    expect(ensureZhouArc(res.state).stage).toBe('acquainted');
  });
});

describe('老周线 · 重大选择：夜里那批货四分支', () => {
  it('非 opportunity_ready 时不能选分支；山茶咖啡出现四个分支动作', async () => {
    expect(chooseZhouOpportunityBranch(await met(), config, 'a', createRng(1)).ok).toBe(false);
    const ids = getStreetShopActions(await oppReady(), config, 'camellia_cafe').map((a) => a.id);
    expect(ids).toEqual(expect.arrayContaining(['zhou_branch_a', 'zhou_branch_b', 'zhou_branch_c', 'zhou_branch_d']));
  });

  it('A 收手断线：灰色损失 ¥2,000–¥5,000、好感 +20、街坊 +3、清白证明与治安协管队长、城市变化', async () => {
    const base = await oppReady();
    const res = chooseZhouOpportunityBranch(base, config, 'a', createRng(1));
    expect(res.ok).toBe(true);
    const loss = base.cash - res.state.cash;
    expect(loss).toBeGreaterThanOrEqual(2000);
    expect(loss).toBeLessThanOrEqual(5000);
    expect(getNpcFavorability(res.state, ZHOU_NPC_ID)).toBe(90);
    expect(getNpcFavorability(res.state, 'auntie_wang')).toBe(23);
    expect(getNpcFavorability(res.state, 'partner')).toBe(23);
    const arc = ensureZhouArc(res.state);
    expect(arc.stage).toBe('resolved_a');
    expect(arc.branch).toBe('a');
    expect(res.state.flags).toEqual(
      expect.arrayContaining(['zhou_branch_a', 'zhou_clean_record', 'zhou_patrol_leader', 'city_zhou_a']),
    );
    // black_tech 结局条件读取：zhouBranchIn ['a','c']
    expect(getZhouBranch(res.state)).toBe('a');
    // 季度补贴 ¥300–¥500
    const s = { ...res.state, turn: 5, cash: 10000 };
    const q = evaluateZhouArcOnQuarterAdvance(s, config, createRng(9));
    const pay = q.state.cash - s.cash;
    expect(pay).toBeGreaterThanOrEqual(300);
    expect(pay).toBeLessThanOrEqual(500);
    expect(ensureZhouArc(q.state).totalEarned).toBe(pay);
    expect(q.notice).toContain('治安协管队长补贴');
  });

  it('B 请老周睁一只眼：需好感 ≥70 且协管 ≥1 季或帮过街坊；灰色收益保留 ¥1,500–¥4,000、好感 -10', async () => {
    expect(
      chooseZhouOpportunityBranch(await oppReady({ npcFavorability: { [ZHOU_NPC_ID]: 69 } }), config, 'b', createRng(1)).ok,
    ).toBe(false);
    expect(chooseZhouOpportunityBranch(await oppReady(), config, 'b', createRng(1)).ok).toBe(false);
    const helped = await oppReady({ flags: ['zhou_helped_neighbor'] });
    expect(chooseZhouOpportunityBranch(helped, config, 'b', createRng(1)).ok).toBe(true);

    const base = await oppReady();
    base.zhouArc = { ...ensureZhouArc(base), patrolQuarters: 1 };
    const res = chooseZhouOpportunityBranch(base, config, 'b', createRng(1));
    expect(res.ok).toBe(true);
    const kept = res.state.cash - base.cash;
    expect(kept).toBeGreaterThanOrEqual(1500);
    expect(kept).toBeLessThanOrEqual(4000);
    expect(getNpcFavorability(res.state, ZHOU_NPC_ID)).toBe(60);
    const arc = ensureZhouArc(res.state);
    expect(arc.stage).toBe('resolved_b');
    expect(arc.branch).toBe('b');
    expect(res.state.flags).toEqual(
      expect.arrayContaining(['zhou_branch_b', 'zhou_favor_once', 'zhou_no_more_tips', 'zhou_ending_favor_debt', 'city_zhou_b']),
    );
    expect(getZhouBranch(res.state)).toBe('b');
  });

  it('B 庇护：好感跌破 60 后失效；否则每季有 25%/35% 概率被翻旧账（罚没 + 热度 +3）', async () => {
    const base = await oppReady();
    base.zhouArc = { ...ensureZhouArc(base), patrolQuarters: 1 };
    const chosen = chooseZhouOpportunityBranch(base, config, 'b', createRng(1)).state;
    const lapsed = evaluateZhouArcOnQuarterAdvance(withFavor({ ...chosen, turn: 5 }, 55), config, createRng(2));
    expect(lapsed.state.flags).toContain('zhou_b_protection_lapsed');
    expect(lapsed.notice).toContain('庇护失效');

    let fined = 0;
    let clean = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const s = withFavor({ ...chosen, turn: 5, cash: 10000 }, 65);
      const q = evaluateZhouArcOnQuarterAdvance(s, config, createRng(seed));
      const delta = q.state.cash - s.cash;
      if (delta < 0) {
        fined++;
        expect(delta).toBeGreaterThanOrEqual(-1500);
        expect(delta).toBeLessThanOrEqual(-600);
        expect(q.state.stats.heat).toBe(s.stats.heat + 3);
        expect(ensureZhouArc(q.state).fineCount).toBe(1);
      } else {
        clean++;
        expect(delta).toBe(0);
      }
      expect(ensureZhouArc(q.state).quartersSinceDecision).toBe(1);
    }
    expect(fined).toBeGreaterThan(0);
    expect(fined).toBeLessThan(40);
    expect(clean).toBeGreaterThan(0);
  });

  it('C 秉公办理：罚款 ¥1,000–¥3,000、热度清零、好感 +10、合规资质与城市变化；现金不足 ¥1,000 不可选', async () => {
    expect(
      chooseZhouOpportunityBranch(await oppReady({ cash: 999, stats: { ...(await fresh()).stats, heat: 40 } }), config, 'c', createRng(1)).ok,
    ).toBe(false);
    const base = { ...(await oppReady()), stats: { ...(await oppReady()).stats, heat: 60 } };
    const res = chooseZhouOpportunityBranch(base, config, 'c', createRng(1));
    expect(res.ok).toBe(true);
    const fine = base.cash - res.state.cash;
    expect(fine).toBeGreaterThanOrEqual(1000);
    expect(fine).toBeLessThanOrEqual(3000);
    expect(res.state.stats.heat).toBe(0);
    expect(getNpcFavorability(res.state, ZHOU_NPC_ID)).toBe(80);
    const arc = ensureZhouArc(res.state);
    expect(arc.stage).toBe('resolved_c');
    expect(arc.branch).toBe('c');
    expect(res.message).toContain('你是条汉子');
    expect(res.state.flags).toEqual(
      expect.arrayContaining(['zhou_branch_c', 'zhou_compliance', 'city_zhou_c', 'city_zhou_lights_longer']),
    );
    expect(getZhouBranch(res.state)).toBe('c');
  });

  it('D 硬扛对抗：损失 ¥3,000–¥8,000（热度 ≥50 查实另处罚款）、好感 -30、街坊 -10、下一季行动力减半', async () => {
    const base = { ...(await oppReady()), stats: { ...(await oppReady()).stats, heat: 10 } };
    const res = chooseZhouOpportunityBranch(base, config, 'd', createRng(1));
    expect(res.ok).toBe(true);
    const loss = base.cash - res.state.cash;
    expect(loss).toBeGreaterThanOrEqual(3000);
    expect(loss).toBeLessThanOrEqual(8000);
    expect(getNpcFavorability(res.state, ZHOU_NPC_ID)).toBe(40);
    expect(getNpcFavorability(res.state, 'auntie_wang')).toBe(10);
    expect(getNpcFavorability(res.state, 'partner')).toBe(10);
    expect(getNpcFavorability(res.state, 'landlord')).toBe(10);
    const arc = ensureZhouArc(res.state);
    expect(arc.stage).toBe('resolved_d');
    expect(arc.branch).toBe('d');
    expect(res.state.flags).toEqual(
      expect.arrayContaining(['zhou_branch_d', 'zhou_feud', 'city_zhou_d', 'zhou_d_ap_halved_next', 'zhou_ending_siren']),
    );
    expect(getZhouBranch(res.state)).toBe('d');

    // 查实（热度 ≥50）另处罚款
    const hot = { ...(await oppReady()), stats: { ...(await oppReady()).stats, heat: 55 } };
    const hotRes = chooseZhouOpportunityBranch(hot, config, 'd', createRng(1));
    const hotLoss = hot.cash - hotRes.state.cash;
    expect(hotLoss).toBeGreaterThan(loss);
    expect(hotRes.message).toContain('另处罚款');

    // 下一季行动力减半
    const s = { ...res.state, turn: 5, cash: 10000 };
    const q = evaluateZhouArcOnQuarterAdvance(s, config, createRng(2));
    expect(q.state.stats.energy).toBe(Math.floor(s.stats.energy / 2));
    expect(q.state.flags).not.toContain('zhou_d_ap_halved_next');
    expect(q.notice).toContain('行动力减半');
    // D 分支不能交棒
    expect(isZhouHandoverAvailable(q.state)).toBe(false);
  });

  it('街景导出 chooseStreetZhouBranch 与手机回复走同一套四分支', async () => {
    const res = chooseStreetZhouBranch(await oppReady(), config, 'a');
    expect(res.ok).toBe(true);
    expect(ensureZhouArc(res.state).branch).toBe('a');
  });
});

describe('老周线 · 节点 6 交棒', () => {
  async function readyForHandover(branch: 'a' | 'c' | 'b'): Promise<GameState> {
    const base = await oppReady();
    base.zhouArc = { ...ensureZhouArc(base), patrolQuarters: 2 };
    const chosen = chooseZhouOpportunityBranch(base, config, branch, createRng(1)).state;
    return withFavor({ ...chosen, turn: 4 }, 72);
  }

  it('门槛：重大选择未选 D、好感 ≥70、协管 ≥2 季', async () => {
    const s = await readyForHandover('a');
    expect(isZhouHandoverAvailable(s)).toBe(true);
    expect(isZhouHandoverAvailable(withFavor(s, 69))).toBe(false);
    expect(isZhouHandoverAvailable(withZhou(s, { patrolQuarters: 1 }))).toBe(false);
    const d = chooseZhouOpportunityBranch(await oppReady(), config, 'd', createRng(1)).state;
    expect(isZhouHandoverAvailable(withFavor({ ...d, turn: 4 }, 90))).toBe(false);
  });

  it('① 接协管队长：好感 +12、每季补贴 ¥300–¥500；② 线人：好感 +6、每季 ¥150–¥300；③ 不接：好感不变；三者都写 zhou_retired', async () => {
    const s = await readyForHandover('c');
    const captain = interactWithZhou(s, config, 'zhou_handover_captain', createRng(1));
    expect(captain.ok).toBe(true);
    expect(getNpcFavorability(captain.state, ZHOU_NPC_ID)).toBe(84);
    expect(captain.state.flags).toEqual(expect.arrayContaining(['zhou_retired', 'zhou_captain', 'zhou_ending_guardian']));
    expect(ensureZhouArc(captain.state).handoverChoice).toBe('captain');
    expect(isZhouRetired(captain.state)).toBe(true);
    expect(isZhouRetired(s)).toBe(false);
    const cap = { ...captain.state, turn: 5, cash: 10000 };
    const capQ = evaluateZhouArcOnQuarterAdvance(cap, config, createRng(5));
    const capPay = capQ.state.cash - cap.cash;
    expect(capPay).toBeGreaterThanOrEqual(300);
    expect(capPay).toBeLessThanOrEqual(500);
    expect(capQ.notice).toContain('协管队长补贴');

    const informant = interactWithZhou(s, config, 'zhou_handover_informant', createRng(1));
    expect(informant.ok).toBe(true);
    expect(getNpcFavorability(informant.state, ZHOU_NPC_ID)).toBe(78);
    expect(informant.state.flags).toEqual(expect.arrayContaining(['zhou_retired', 'zhou_informant', 'zhou_ending_guardian']));
    expect(ensureZhouArc(informant.state).handoverChoice).toBe('informant');
    const inf = { ...informant.state, turn: 5, cash: 10000 };
    const infQ = evaluateZhouArcOnQuarterAdvance(inf, config, createRng(5));
    const infPay = infQ.state.cash - inf.cash;
    expect(infPay).toBeGreaterThanOrEqual(150);
    expect(infPay).toBeLessThanOrEqual(300);
    expect(infQ.notice).toContain('线人费');

    const decline = interactWithZhou(s, config, 'zhou_handover_decline', createRng(1));
    expect(decline.ok).toBe(true);
    expect(getNpcFavorability(decline.state, ZHOU_NPC_ID)).toBe(72);
    expect(decline.state.flags).toEqual(
      expect.arrayContaining(['zhou_retired', 'zhou_handover_declined', 'zhou_ending_guardian']),
    );
    // 每节点只选一次
    expect(interactWithZhou(decline.state, config, 'zhou_handover_captain', createRng(1)).ok).toBe(false);
  });

  it('分支 B 交棒不写「守街人」；分支 A + 队长补贴不重复发放', async () => {
    const b = await readyForHandover('b');
    const bHandover = interactWithZhou(b, config, 'zhou_handover_informant', createRng(1));
    expect(bHandover.ok).toBe(true);
    expect(bHandover.state.flags).not.toContain('zhou_ending_guardian');

    const a = await readyForHandover('a');
    const aCaptain = interactWithZhou(a, config, 'zhou_handover_captain', createRng(1)).state;
    const s = { ...aCaptain, turn: 5, cash: 10000 };
    const q = evaluateZhouArcOnQuarterAdvance(s, config, createRng(5));
    const pay = q.state.cash - s.cash;
    expect(pay).toBeGreaterThanOrEqual(300);
    expect(pay).toBeLessThanOrEqual(500);
  });

  it('交棒后（zhou_retired）blackTech 巷口约谈不再触发', async () => {
    const c = await readyForHandover('c');
    const handover = interactWithZhou(c, config, 'zhou_handover_decline', createRng(1)).state;
    const { applyBlackTechZhouIntervention } = await import('./blackTechEngine');
    const hot = {
      ...handover,
      stats: { ...handover.stats, heat: 90 },
      businesses: [
        {
          instanceId: 'biz_bt',
          routeId: 'black_tech_ops',
          name: '暗网技术黑产接单',
          category: 'illegal',
          level: 1,
          branches: 1,
          staffCount: 0,
          eliteStaffCount: 0,
          loyalty: 60,
          moleRisk: 20,
          wordOfMouth: 50,
          valuation: 60000,
          launderedAmount: 0,
          lastQuarterRevenue: 0,
          lastQuarterCost: 0,
          lastQuarterNet: 0,
          suspendedQuarters: 0,
        },
      ],
    } as GameState;
    expect(applyBlackTechZhouIntervention(hot).intervened).toBe(false);
  });
});

describe('老周线 · 日常对话池（按好感档位）', () => {
  it('档位：低 0–29 / 中 30–69 / 高 70–100，每档 5 句', () => {
    expect(getZhouFavorTier(0)).toBe('low');
    expect(getZhouFavorTier(29)).toBe('low');
    expect(getZhouFavorTier(30)).toBe('mid');
    expect(getZhouFavorTier(69)).toBe('mid');
    expect(getZhouFavorTier(70)).toBe('high');
    expect(getZhouFavorTier(100)).toBe('high');
    expect(ZHOU_DIALOGUE.low).toHaveLength(5);
    expect(ZHOU_DIALOGUE.mid).toHaveLength(5);
    expect(ZHOU_DIALOGUE.high).toHaveLength(5);
    expect(ZHOU_DIALOGUE.low).toContain('名字、来处，说清楚。');
    expect(ZHOU_DIALOGUE.mid).toContain('吃了没？没吃先去吃，事不着急。');
    expect(ZHOU_DIALOGUE.high).toContain('天凉了，晚上巡逻多穿一件。');
  });

  it('getZhouDialogue 按当前好感档位抽句；山茶咖啡「跟老周唠两句」展示该句且每季一次', async () => {
    const s = await met();
    const low = withFavor(s, 20);
    const mid = withFavor(s, 50);
    const high = withFavor(s, 80);
    for (const seed of [1, 2, 3, 4, 5, 6, 7]) {
      expect(ZHOU_DIALOGUE.low).toContain(getZhouDialogue(low, createRng(seed)));
      expect(ZHOU_DIALOGUE.mid).toContain(getZhouDialogue(mid, createRng(seed)));
      expect(ZHOU_DIALOGUE.high).toContain(getZhouDialogue(high, createRng(seed)));
    }
    const chat = getStreetShopActions(low, config, 'camellia_cafe').find((a) => a.id === 'zhou_chat');
    expect(chat).toBeTruthy();
    expect(ZHOU_DIALOGUE.low.some((line) => chat!.detail.includes(line))).toBe(true);
    const res = executeStreetShopAction(low, config, 'camellia_cafe', 'zhou_chat');
    expect(res.ok).toBe(true);
    expect(ZHOU_DIALOGUE.low.some((line) => res.message.includes(line))).toBe(true);
    expect(executeStreetShopAction(res.state, config, 'camellia_cafe', 'zhou_chat').ok).toBe(false);
  });
});

describe('老周线 · 来信、送礼、跨季结算与旧存档', () => {
  it('照面后的未读通知进入街坊来信（from: district_cop），读信清除 unreadNotice', async () => {
    const s = await met();
    const letters = journal(s).letters.filter((m) => m.from === 'district_cop');
    expect(letters.length).toBeGreaterThan(0);
    expect(letters[0].text).toContain('照面');
    const read = readThread(s, 'district_cop');
    expect(read.zhouArc!.unreadNotice).toBeNull();
  });

  it('手机送礼给老周：发 ¥300 红包，好感上升；D 分支后拒绝收礼', async () => {
    const s = { ...(await met()), cash: 5000 };
    const res = sendStreetZhouGift(s, config);
    expect(res.ok).toBe(true);
    expect(res.cashDelta).toBe(-300);
    expect(getNpcFavorability(res.state, ZHOU_NPC_ID)).toBeGreaterThan(24);
    const blocked = withZhou(res.state, { stage: 'resolved_d' });
    expect(sendStreetZhouGift(blocked, config).ok).toBe(false);
  });

  it('旧存档（无 zhouArc）迁移后不出现老周线字段，山茶咖啡只有照面入口', async () => {
    const legacy = await fresh();
    const migrated = migrateSaveState(legacy, config);
    expect(migrated.zhouArc).toBeUndefined();
    expect(ensureZhouArc(migrated).stage).toBe('unmet');
    const ids = getStreetShopActions(migrated, config, 'camellia_cafe').map((a) => a.id);
    expect(ids).toContain('zhou_meet_honest');
    expect(ids.some((id) => id.startsWith('zhou_patrol_') || id.startsWith('zhou_branch_') || id.startsWith('zhou_handover_'))).toBe(false);
  });

  it('跨季流程接入：advanceStreetQuarter 结算面板出现「老周 · 协管与补贴」一行', async () => {
    const s = await met();
    const turn2 = executeStreetShopAction({ ...s, turn: 2 }, config, 'camellia_cafe', 'zhou_patrol_accept');
    expect(turn2.ok).toBe(true);
    const adv = playStreetQuarter({ ...turn2.state, cash: 10000 }, config);
    const labels = adv.state.streetJournal?.entries.map((e) => `${e.label}:${e.amount}`) ?? [];
    const entry = adv.state.streetJournal?.entries.find((e) => e.label === '老周 · 协管与补贴');
    expect(entry, JSON.stringify(labels)).toBeTruthy();
    expect(entry!.amount).toBeGreaterThanOrEqual(120);
    expect(entry!.amount).toBeLessThanOrEqual(360);
    expect(adv.eventNote ?? '').toContain('【老周】治安协管');
    expect(ensureZhouArc(adv.state).patrolQuarters).toBe(1);
  });
});
