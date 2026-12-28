import type {
  FruitArcBranch,
  FruitArcStage,
  FruitArcState,
  GameConfigBundle,
  GameState,
} from '../types/game';
import { advanceClockForAction } from './cityClock';
import { clamp, formatMoney } from './formatters';
import { getRngFromState } from './gameLoop';
import {
  type NpcArcOverview,
  addArcFlag,
  appendArcLog,
  buildNpcArcOverview,
  clearArcUnreadNotice,
  normalizeArcBase,
  pushArcMemory,
  sendArcPhoneGift,
  setArcNpcFavor,
  tryUnlockArcOpportunity,
} from './npcArcCore';
import { getNpcFavorability } from './npcEngine';
import type { Rng } from './rng';
import { applyStressDelta } from './stressEngine';

/** 老海：东桥果行店主（复用 npcs.json old_hai） */
export const FRUIT_NPC_ID = 'old_hai';
export const FRUIT_ZHOU_NPC_ID = 'district_cop';
export const FRUIT_LIU_NPC_ID = 'station_master_liu';

export const FRUIT_NODE2_TURN = 3;
export const FRUIT_NODE3_TURN = 3;
export const FRUIT_NODE4_TURN = 4;
export const FRUIT_NODE5_TURN = 5;
export const FRUIT_NODE2_FAVOR = 30;
export const FRUIT_NODE3_FAVOR = 35;
export const FRUIT_NODE4_FAVOR = 50;
export const FRUIT_NODE5_FAVOR = 60;
export const FRUIT_NODE6_FAVOR = 70;
export const FRUIT_NODE6_SPLIT_FAVOR = 40;
export const FRUIT_ZHOU_CROSSOVER_FAVOR = 35;

export const FRUIT_MEET_CRATE_PAY = 60;
export const FRUIT_MEET_BUY_COST = 25;
export const FRUIT_CARGO_BET = 200;
export const FRUIT_CARGO_WARNED_BONUS = 4;
export const FRUIT_LOAN_AMOUNT = 500;
export const FRUIT_FOLLOW_INVEST = 1000;
export const FRUIT_PARTNER_COST_MID = 6000;
export const FRUIT_PARTNER_COST_HIGH = 3000;
export const FRUIT_PARTNER_CONTRACT_OFF = 1000;
export const FRUIT_PARTNER_LIU_OFF = 1000;
export const FRUIT_PARTNER_LIU_POACH_EXTRA = 500;
export const FRUIT_PARTNER_FAVOR = 12;
export const FRUIT_CRAFT_FAVOR = 6;
export const FRUIT_CRAFT_NEGOTIATION_LEVEL = 3;
export const FRUIT_SMUGGLE_COST = 2000;
export const FRUIT_SMUGGLE_TOPUP = 1000;
export const FRUIT_SMUGGLE_FAVOR = 8;
export const FRUIT_SMUGGLE_STRESS = 4;
export const FRUIT_SMUGGLE_PAPER_MIN = 500;
export const FRUIT_SMUGGLE_PAPER_MAX = 1000;
export const FRUIT_SMUGGLE_COLLAPSE_CHANCE = 0.35;
export const FRUIT_SMUGGLE_LOSS_MIN = 2000;
export const FRUIT_SMUGGLE_LOSS_MAX = 5000;
export const FRUIT_SPLIT_FAVOR = -10;
export const FRUIT_FINALE_EXPAND_COST = 1000;
export const FRUIT_FINALE_RECOVER_MIN = 1000;
export const FRUIT_FINALE_RECOVER_MAX = 2000;
export const FRUIT_FINALE_ZHOU_RECOVER_BONUS = 500;
export const FRUIT_FINALE_HELP_STAMINA = 6;
export const FRUIT_FINALE_FAVOR_HELP = 6;
export const FRUIT_FINALE_FAVOR_ORANGE = 4;
export const FRUIT_FINALE_FAVOR_DECLINE = 2;
export const FRUIT_FINALE_FAVOR_IGNORE = -2;
export const FRUIT_PARTNER_DIVIDEND = 300;
export const FRUIT_PARTNER_DIVIDEND_HIGH = 500;
export const FRUIT_TEACH_GRADE_FAVOR = 4;
export const FRUIT_TEACH_GRADE_STRESS = -5;

export type FruitFavorTier = 'low' | 'mid' | 'high';

export function getFruitFavorTier(favor: number): FruitFavorTier {
  if (favor <= 29) return 'low';
  if (favor <= 69) return 'mid';
  return 'high';
}

export const FRUIT_DAWN_PAY: Record<FruitFavorTier, number> = { low: 60, mid: 90, high: 130 };
export const FRUIT_MARKET_PAY: Record<FruitFavorTier, number> = { low: 80, mid: 120, high: 160 };
export const FRUIT_MARKET_SKILL_LEVEL = 3;
export const FRUIT_MARKET_SKILL_BONUS = 10;
export const FRUIT_MARKET_PAY_CAP = 160;
export const FRUIT_TEACH_PAY: Record<FruitFavorTier, number> = { low: 60, mid: 110, high: 160 };

export function getFruitDawnPay(state: GameState): number {
  return FRUIT_DAWN_PAY[getFruitFavorTier(getNpcFavorability(state, FRUIT_NPC_ID))];
}

export function getFruitMarketPay(state: GameState): number {
  const base = FRUIT_MARKET_PAY[getFruitFavorTier(getNpcFavorability(state, FRUIT_NPC_ID))];
  const bonus =
    state.skills.negotiation >= FRUIT_MARKET_SKILL_LEVEL ||
    state.skills.driving >= FRUIT_MARKET_SKILL_LEVEL
      ? FRUIT_MARKET_SKILL_BONUS
      : 0;
  return Math.min(FRUIT_MARKET_PAY_CAP, base + bonus);
}

export function getFruitTeachPay(state: GameState): number {
  return FRUIT_TEACH_PAY[getFruitFavorTier(getNpcFavorability(state, FRUIT_NPC_ID))];
}

export function hasFruitZhouBacking(state: GameState): boolean {
  return getNpcFavorability(state, FRUIT_ZHOU_NPC_ID) >= FRUIT_ZHOU_CROSSOVER_FAVOR;
}

export function getFruitPartnerCost(state: GameState): number {
  const tier = getFruitFavorTier(getNpcFavorability(state, FRUIT_NPC_ID));
  let cost = tier === 'high' ? FRUIT_PARTNER_COST_HIGH : FRUIT_PARTNER_COST_MID;
  if (state.flags.includes('hai_contract_ok')) cost -= FRUIT_PARTNER_CONTRACT_OFF;
  if (
    state.flags.includes('liu_branch_deputy') ||
    state.flags.includes('liu_branch_freelance')
  ) {
    cost -= FRUIT_PARTNER_LIU_OFF;
  }
  if (state.flags.includes('liu_branch_poach')) cost += FRUIT_PARTNER_LIU_POACH_EXTRA;
  return Math.max(0, cost);
}

export function getFruitSmuggleCost(state: GameState): number {
  return state.flags.includes('hai_followed_in') ? FRUIT_SMUGGLE_TOPUP : FRUIT_SMUGGLE_COST;
}

export type FruitInteractionId =
  | 'hai_meet_crate'
  | 'hai_meet_sort'
  | 'hai_meet_buy'
  | 'hai_node2_check'
  | 'hai_node2_warn'
  | 'hai_node2_bet'
  | 'hai_cover_dawn'
  | 'hai_cover_market'
  | 'hai_cover_neighbor'
  | 'hai_node4_contract'
  | 'hai_node4_loan'
  | 'hai_node4_rumor'
  | 'hai_node4_follow'
  | 'hai_finale_a_expand'
  | 'hai_finale_a_hold'
  | 'hai_finale_b_accept'
  | 'hai_finale_b_decline'
  | 'hai_finale_c_help'
  | 'hai_finale_c_ignore'
  | 'hai_finale_d_orange'
  | 'hai_finale_d_cold'
  | 'hai_teach_grade'
  | 'hai_teach_class';

export interface FruitArcResult {
  ok: boolean;
  message: string;
  state: GameState;
}

export interface FruitArcOverview extends NpcArcOverview<FruitArcStage, FruitArcBranch> {
  totalEarned: number;
  paperDividendTotal: number;
  craftSessions: number;
}

const getRawFruitArc = (state: GameState): FruitArcState | undefined => state.fruitArc;
const setFruitArc = (state: GameState, fruitArc: FruitArcState): GameState => ({
  ...state,
  fruitArc,
});

export function ensureFruitArc(state: GameState): FruitArcState {
  const existing = state.fruitArc;
  const base = normalizeArcBase<FruitArcBranch>(existing, 'unmet');
  return {
    ...base,
    stage: (base.stage as FruitArcStage) ?? 'unmet',
    totalEarned: existing?.totalEarned ?? 0,
    nodesDone: Array.isArray(existing?.nodesDone) ? existing.nodesDone : [],
    partnerExpanded: existing?.partnerExpanded ?? false,
    smuggleCollapsed: existing?.smuggleCollapsed ?? false,
    paperDividendTotal: existing?.paperDividendTotal ?? 0,
    finaleChoice: existing?.finaleChoice,
    craftSessions: existing?.craftSessions ?? 0,
  };
}

export function isFruitNode2Available(state: GameState): boolean {
  const arc = ensureFruitArc(state);
  if (arc.stage !== 'acquainted' || arc.nodesDone.includes('node2')) return false;
  if (!arc.nodesDone.includes('node1')) return false;
  return (
    state.turn >= FRUIT_NODE2_TURN &&
    getNpcFavorability(state, FRUIT_NPC_ID) >= FRUIT_NODE2_FAVOR
  );
}

export function isFruitCoverAvailable(state: GameState): boolean {
  const arc = ensureFruitArc(state);
  if (arc.stage !== 'acquainted' && arc.stage !== 'opportunity_ready') return false;
  if (state.turn < FRUIT_NODE3_TURN) return false;
  if (getNpcFavorability(state, FRUIT_NPC_ID) < FRUIT_NODE3_FAVOR) return false;
  return (state.npcVisitedTurns?.hai_cover ?? -1) !== state.turn;
}

export function isFruitNode4Available(state: GameState): boolean {
  const arc = ensureFruitArc(state);
  if (arc.stage !== 'acquainted' || arc.nodesDone.includes('node4')) return false;
  if (!arc.nodesDone.includes('node2')) return false;
  return (
    state.turn >= FRUIT_NODE4_TURN &&
    getNpcFavorability(state, FRUIT_NPC_ID) >= FRUIT_NODE4_FAVOR
  );
}

export function isFruitOpportunityReady(state: GameState): boolean {
  const arc = ensureFruitArc(state);
  if (arc.stage !== 'acquainted') return false;
  return (
    arc.nodesDone.includes('node4') &&
    state.turn >= FRUIT_NODE5_TURN &&
    getNpcFavorability(state, FRUIT_NPC_ID) >= FRUIT_NODE5_FAVOR
  );
}

export function isFruitFinaleAvailable(state: GameState): boolean {
  const arc = ensureFruitArc(state);
  if (!arc.stage.startsWith('resolved_') || arc.nodesDone.includes('node6')) return false;
  if (arc.quartersSinceDecision < 1) return false;
  const fav = getNpcFavorability(state, FRUIT_NPC_ID);
  if (arc.branch === 'split') return fav >= FRUIT_NODE6_SPLIT_FAVOR;
  if (arc.branch === 'smuggle' && !arc.smuggleCollapsed) return false;
  return fav >= FRUIT_NODE6_FAVOR;
}

export function isFruitCraftTeachingUnlocked(state: GameState): boolean {
  const arc = ensureFruitArc(state);
  return (
    arc.stage === 'resolved_craft_only' &&
    arc.nodesDone.includes('node6') &&
    arc.finaleChoice === 'a'
  );
}

function markNode(arc: FruitArcState, key: string): FruitArcState {
  return {
    ...arc,
    nodesDone: arc.nodesDone.includes(key) ? arc.nodesDone : [...arc.nodesDone, key],
    workShiftsCount: arc.nodesDone.includes(key) ? arc.workShiftsCount : arc.workShiftsCount + 1,
  };
}

function addCash(state: GameState, delta: number, earned = false): GameState {
  return {
    ...state,
    cash: state.cash + delta,
    ...(earned && delta > 0
      ? {
          statsSummary: {
            ...state.statsSummary,
            totalEarned: state.statsSummary.totalEarned + delta,
          },
        }
      : {}),
  };
}

function spend(
  state: GameState,
  config: GameConfigBundle,
  opts: { actionId: string; stamina?: number; energy?: number },
): GameState {
  const next: GameState = {
    ...state,
    stats: {
      ...state.stats,
      stamina: clamp(state.stats.stamina - (opts.stamina ?? 0), 0, state.stats.staminaMax),
      energy: clamp(state.stats.energy - (opts.energy ?? 0), 0, state.stats.energyMax),
    },
  };
  return advanceClockForAction(next, opts.actionId, undefined, config.clock);
}

const signed = (n: number) => (n > 0 ? `+${n}` : String(n));

export function interactWithFruit(
  state: GameState,
  config: GameConfigBundle,
  actionId: FruitInteractionId,
  rng?: Rng,
): FruitArcResult {
  const arc = ensureFruitArc(state);
  const r = rng ?? getRngFromState(state);
  const visited = state.npcVisitedTurns ?? {};
  const fav = getNpcFavorability(state, FRUIT_NPC_ID);

  // ── 节点 1 · 天亮卸橘箱 ──────────────────────────────────────────
  if (
    actionId === 'hai_meet_crate' ||
    actionId === 'hai_meet_sort' ||
    actionId === 'hai_meet_buy'
  ) {
    if (arc.stage !== 'unmet') {
      return { ok: false, message: '已经和老海打过照面了。', state };
    }
    let next = state;
    let delta = 0;
    let notice = '';
    let pay = 0;
    if (actionId === 'hai_meet_crate') {
      if (state.stats.stamina < 6) return { ok: false, message: '体力不足', state };
      next = addCash(spend(state, config, { actionId, stamina: 6 }), FRUIT_MEET_CRATE_PAY, true);
      pay = FRUIT_MEET_CRATE_PAY;
      delta = 5;
      notice = `帮老海把一车鲜橘搬进库房，他甩来 ${formatMoney(pay)}：「码得齐整，像在码头干过的。」`;
    } else if (actionId === 'hai_meet_sort') {
      if (state.stats.stamina < 3) return { ok: false, message: '体力不足', state };
      next = applyStressDelta(spend(state, config, { actionId, stamina: 3 }), config, -2);
      delta = 6;
      notice = '帮老海挑出磕碰果子、按个头分级装箱。老海嘴严，却往你兜里塞了两个橘子。';
    } else {
      if (state.cash < FRUIT_MEET_BUY_COST) {
        return { ok: false, message: `买蜜橘需 ${formatMoney(FRUIT_MEET_BUY_COST)}`, state };
      }
      next = addCash(spend(state, config, { actionId }), -FRUIT_MEET_BUY_COST);
      next = {
        ...next,
        stats: { ...next.stats, stamina: clamp(next.stats.stamina + 5, 0, next.stats.staminaMax) },
      };
      next = applyStressDelta(next, config, -2);
      delta = 4;
      notice = `花 ${formatMoney(FRUIT_MEET_BUY_COST)} 称了两斤蜜橘，老海称得一点不差，还多塞了一个小橘子。`;
    }
    next = setArcNpcFavor(next, FRUIT_NPC_ID, fav + delta);
    next = {
      ...next,
      flags: addArcFlag(next.flags, 'hai_met'),
      fruitArc: {
        ...markNode(arc, 'node1'),
        stage: 'acquainted',
        metTurn: state.turn,
        totalEarned: arc.totalEarned + pay,
        unreadNotice: `第 ${state.turn} 季：认识了东桥果行的老海。「天亮冷链到货，想挣点实在钱随时过来。」`,
        memoryNotes: pushArcMemory(arc.memoryNotes, `第 ${state.turn} 季：${notice}`),
      },
    };
    next = appendArcLog(next, pay > 0 ? 'income' : 'event', `【天亮卸橘箱】${notice}（老海好感 ${signed(delta)}）`);
    return { ok: true, message: `${notice} · 老海好感 ${signed(delta)}`, state: next };
  }

  // ── 节点 2 · 港口拼柜的消息 ──────────────────────────────────────
  if (
    actionId === 'hai_node2_check' ||
    actionId === 'hai_node2_warn' ||
    actionId === 'hai_node2_bet'
  ) {
    if (!isFruitNode2Available(state)) {
      return { ok: false, message: '果行眼下没有港口拼柜的消息（第 3 季起、好感 ≥30、已结识老海）。', state };
    }
    let next = state;
    let delta = 0;
    let flag = '';
    let notice = '';
    let kind: 'event' | 'info' = 'event';
    if (actionId === 'hai_node2_check') {
      if (state.stats.stamina < 4) return { ok: false, message: '体力不足', state };
      next = applyStressDelta(spend(state, config, { actionId, stamina: 4 }), config, 2);
      delta = 4;
      flag = 'hai_cargo_checked';
      notice = '陪老海核对提单与检疫章：「这柜少了一页检疫证明，出码头就麻烦。」';
    } else if (actionId === 'hai_node2_warn') {
      next = applyStressDelta(spend(state, config, { actionId }), config, -1);
      delta = -3;
      flag = 'hai_cargo_warned';
      kind = 'info';
      notice = '你直说：「没检疫章的拼柜扣一车全白干，别碰。」老海抽了口烟，没接话。';
    } else {
      if (state.cash < FRUIT_CARGO_BET) {
        return { ok: false, message: `试拼进口果需 ${formatMoney(FRUIT_CARGO_BET)}`, state };
      }
      next = addCash(spend(state, config, { actionId }), -FRUIT_CARGO_BET);
      delta = 6;
      flag = 'hai_cargo_smallbet';
      notice = `借了老海 ${formatMoney(FRUIT_CARGO_BET)} 试拼两箱进口果看看走货。`;
    }
    next = setArcNpcFavor(next, FRUIT_NPC_ID, fav + delta);
    next = {
      ...next,
      flags: addArcFlag(next.flags, flag),
      fruitArc: {
        ...markNode(arc, 'node2'),
        memoryNotes: pushArcMemory(arc.memoryNotes, `第 ${state.turn} 季：${notice}`),
      },
    };
    next = appendArcLog(next, kind, `【港口拼柜】${notice}（老海好感 ${signed(delta)}）`);
    return { ok: true, message: `${notice} · 老海好感 ${signed(delta)}`, state: next };
  }

  // ── 节点 3 · 果行顶班 ────────────────────────────────────────────
  if (
    actionId === 'hai_cover_dawn' ||
    actionId === 'hai_cover_market' ||
    actionId === 'hai_cover_neighbor'
  ) {
    if (!isFruitCoverAvailable(state)) {
      if ((visited.hai_cover ?? -1) === state.turn) {
        return { ok: false, message: '本季已经替老海顶过果行班了。', state };
      }
      return { ok: false, message: '东桥果行眼下没有空班（第 3 季起、好感 ≥35）。', state };
    }
    if (actionId === 'hai_cover_neighbor') {
      const neighbor = r.next() < 0.5 ? 'neighbor_qin' : 'neighbor_ma';
      const neighborName = neighbor === 'neighbor_qin' ? '秦伯' : '马叔';
      let next = spend(state, config, { actionId });
      next = setArcNpcFavor(next, FRUIT_NPC_ID, fav + 2);
      next = setArcNpcFavor(next, neighbor, getNpcFavorability(next, neighbor) + 1);
      next = {
        ...next,
        flags: addArcFlag(next.flags, 'hai_fruit_pending'),
        npcVisitedTurns: { ...visited, hai_cover: state.turn },
        fruitArc: {
          ...arc,
          memoryNotes: pushArcMemory(
            arc.memoryNotes,
            `第 ${state.turn} 季：喊${neighborName}替老海看果摊（老海好感 +2，${neighborName}好感 +1）。`,
          ),
        },
      };
      next = appendArcLog(
        next,
        'info',
        `【果行顶班 · 找街坊】请了${neighborName}替看果摊；老海好感 +2，${neighborName}好感 +1。下一季老海会留一袋鲜果。`,
      );
      return {
        ok: true,
        message: `请了${neighborName}看果摊：老海好感 +2 · ${neighborName}好感 +1 · 下一季留鲜果袋`,
        state: next,
      };
    }
    const dawn = actionId === 'hai_cover_dawn';
    if (state.stats.energy < 1) return { ok: false, message: '精力不足', state };
    const pay = dawn ? getFruitDawnPay(state) : getFruitMarketPay(state);
    const favorGain = dawn ? 4 : 6;
    let next = spend(state, config, { actionId, energy: 1, stamina: dawn ? 8 : 10 });
    next = applyStressDelta(next, config, dawn ? 2 : 3);
    next = addCash(next, pay, true);
    next = setArcNpcFavor(next, FRUIT_NPC_ID, fav + favorGain);
    next = {
      ...next,
      npcVisitedTurns: { ...visited, hai_cover: state.turn },
      partTimeIncomeThisTurn: (next.partTimeIncomeThisTurn ?? 0) + pay,
      fruitArc: {
        ...arc,
        totalEarned: arc.totalEarned + pay,
        memoryNotes: pushArcMemory(
          arc.memoryNotes,
          `第 ${state.turn} 季：替老海顶${dawn ? '清晨卸果称重班' : '傍晚批零高峰班'}（班次费 ${formatMoney(pay)}，老海好感 +${favorGain}）。`,
        ),
      },
    };
    const label = dawn ? '清晨卸果称重班' : '傍晚批零高峰班';
    next = appendArcLog(
      next,
      'income',
      `【果行顶班 · ${label}】班次费 +${formatMoney(pay)}，老海好感 +${favorGain}。`,
    );
    return {
      ok: true,
      message: `替老海顶${label}：+${formatMoney(pay)} · 精力 -1 · 体力 -${dawn ? 8 : 10} · 压力 +${dawn ? 2 : 3} · 老海好感 +${favorGain}`,
      state: next,
    };
  }

  // ── 节点 4 · 旧码头熟人的电话 ────────────────────────────────────
  if (
    actionId === 'hai_node4_contract' ||
    actionId === 'hai_node4_loan' ||
    actionId === 'hai_node4_rumor' ||
    actionId === 'hai_node4_follow'
  ) {
    if (!isFruitNode4Available(state)) {
      return { ok: false, message: '旧码头熟人的电话还没打来（第 4 季起、好感 ≥50、完成节点 2）。', state };
    }
    let next = state;
    let delta = 0;
    let flag = '';
    let notice = '';
    if (actionId === 'hai_node4_contract') {
      if (state.stats.stamina < 6) return { ok: false, message: '体力不足', state };
      next = applyStressDelta(spend(state, config, { actionId, stamina: 6 }), config, 1);
      delta = 8;
      flag = 'hai_contract_ok';
      notice = '逐条核完冷链清关与货损条款：不正规拼柜出事一分不赔，还要吃连带罚单。';
    } else if (actionId === 'hai_node4_loan') {
      if (state.cash < FRUIT_LOAN_AMOUNT) {
        return { ok: false, message: `垫冷库电费需 ${formatMoney(FRUIT_LOAN_AMOUNT)}`, state };
      }
      next = applyStressDelta(spend(state, config, { actionId }), config, -2);
      next = addCash(next, -FRUIT_LOAN_AMOUNT);
      delta = 5;
      flag = 'hai_stay_loan';
      notice = `借了老海 ${formatMoney(FRUIT_LOAN_AMOUNT)} 交冷库电费，劝他守着正经冷链走货。`;
    } else if (actionId === 'hai_node4_rumor') {
      next = spend(state, config, { actionId });
      delta = 3;
      flag = 'hai_rumor_told';
      notice = '你把码头查缉拼柜的风声告诉老海。';
    } else {
      if (state.cash < FRUIT_FOLLOW_INVEST) {
        return { ok: false, message: `拼急柜需 ${formatMoney(FRUIT_FOLLOW_INVEST)}`, state };
      }
      next = applyStressDelta(spend(state, config, { actionId }), config, 5);
      next = addCash(next, -FRUIT_FOLLOW_INVEST);
      delta = 10;
      flag = 'hai_followed_in';
      notice = `跟投了 ${formatMoney(FRUIT_FOLLOW_INVEST)} 拼这票急柜。`;
    }
    let hardEvidence = false;
    if (actionId === 'hai_node4_rumor' && hasFruitZhouBacking(state)) {
      hardEvidence = true;
      notice +=
        ' 老周在街口递来实锤：「老海早年跑码头，规矩比谁都懂——可要是有人往果箱底下塞私货，这批水货拼柜已经在临检名单里了。」（拿到实锤）';
    }
    const warnedBonus =
      actionId !== 'hai_node4_follow' && state.flags.includes('hai_cargo_warned')
        ? FRUIT_CARGO_WARNED_BONUS
        : 0;
    const totalDelta = delta + warnedBonus;
    next = setArcNpcFavor(next, FRUIT_NPC_ID, fav + totalDelta);
    next = {
      ...next,
      flags: hardEvidence
        ? addArcFlag(addArcFlag(next.flags, flag), 'hai_rumor_hard_evidence')
        : addArcFlag(next.flags, flag),
      fruitArc: {
        ...markNode(arc, 'node4'),
        memoryNotes: pushArcMemory(
          arc.memoryNotes,
          `第 ${state.turn} 季：${notice}${warnedBonus ? ' 老海：「上回你说得对。」（额外好感 +4）' : ''}`,
        ),
      },
    };
    next = appendArcLog(
      next,
      'event',
      `【旧码头来电】${notice}（老海好感 ${signed(totalDelta)}${warnedBonus ? '，含“上回你说得对” +4' : ''}）`,
    );
    return {
      ok: true,
      message: `${notice}${warnedBonus ? ' 老海：「上回你说得对。」' : ''} · 老海好感 ${signed(totalDelta)}`,
      state: next,
    };
  }

  // ── 节点 6 · 半年后收束 ──────────────────────────────────────────
  if (actionId.startsWith('hai_finale_')) {
    if (!isFruitFinaleAvailable(state)) {
      return { ok: false, message: '收束时机还没到（节点 5 后满 1 季、好感达标）。', state };
    }
    const expected: Record<string, FruitArcBranch> = {
      hai_finale_a_expand: 'partner',
      hai_finale_a_hold: 'partner',
      hai_finale_b_accept: 'craft_only',
      hai_finale_b_decline: 'craft_only',
      hai_finale_c_help: 'smuggle',
      hai_finale_c_ignore: 'smuggle',
      hai_finale_d_orange: 'split',
      hai_finale_d_cold: 'split',
    };
    if (expected[actionId] !== arc.branch) {
      return { ok: false, message: '这不是你和老海眼下要走的那条路。', state };
    }
    let next = state;
    let notice = '';
    let kind: 'event' | 'risk' | 'info' = 'event';
    let favorDelta = 0;
    const endingFlags: string[] = [];

    if (actionId === 'hai_finale_a_expand') {
      if (state.cash < FRUIT_FINALE_EXPAND_COST) {
        return { ok: false, message: `扩冷链柜需 ${formatMoney(FRUIT_FINALE_EXPAND_COST)}`, state };
      }
      next = addCash(next, -FRUIT_FINALE_EXPAND_COST);
      notice = `追加 ${formatMoney(FRUIT_FINALE_EXPAND_COST)} 给果行添了双温冷链柜。每季分红 ¥300 → 满 2 季后 ¥500。`;
      endingFlags.push('hai_ending_orchard');
    } else if (actionId === 'hai_finale_a_hold') {
      notice = '守住一排稳当冷链筐，不走歪路。每季分红 ¥300，鲜果满筐。';
      endingFlags.push('hai_ending_orchard');
    } else if (actionId === 'hai_finale_b_accept') {
      notice = '收下老海递来的那杆准星铜秤。往后每季回果行学一次挑果议价，再带一班码头分拣班。';
      endingFlags.push('hai_ending_scale');
    } else if (actionId === 'hai_finale_b_decline') {
      favorDelta = FRUIT_FINALE_FAVOR_DECLINE;
      kind = 'info';
      notice = '婉拒了，只当常来称果子的熟客。';
    } else if (actionId === 'hai_finale_c_help') {
      if (state.stats.stamina < FRUIT_FINALE_HELP_STAMINA) {
        return { ok: false, message: '体力不足', state };
      }
      const base = r.int(FRUIT_FINALE_RECOVER_MIN, FRUIT_FINALE_RECOVER_MAX);
      const zhouBonus = hasFruitZhouBacking(state) ? FRUIT_FINALE_ZHOU_RECOVER_BONUS : 0;
      const recover = base + zhouBonus;
      next = {
        ...next,
        stats: {
          ...next.stats,
          stamina: clamp(next.stats.stamina - FRUIT_FINALE_HELP_STAMINA, 0, next.stats.staminaMax),
        },
      };
      next = addCash(next, recover);
      favorDelta = FRUIT_FINALE_FAVOR_HELP;
      notice = `陪老海跑完扣柜核验与申诉，追回 ${formatMoney(recover)}${zhouBonus ? `（老周实锤多追回 ${formatMoney(zhouBonus)}）` : ''}。库房里只剩贴了封条的空箱。`;
      endingFlags.push('hai_ending_dock');
    } else if (actionId === 'hai_finale_c_ignore') {
      favorDelta = FRUIT_FINALE_FAVOR_IGNORE;
      kind = 'risk';
      notice = '你没掺和。老海一个人看着贴了封条的空果箱坐到天黑。';
      endingFlags.push('hai_ending_dock');
    } else if (actionId === 'hai_finale_d_orange') {
      favorDelta = FRUIT_FINALE_FAVOR_ORANGE;
      notice = '你称走最后一袋蜜橘，说声保重。老海照旧给你多添了一个。';
      endingFlags.push('hai_ending_dock');
    } else {
      favorDelta = FRUIT_FINALE_FAVOR_IGNORE;
      kind = 'risk';
      notice = '你绕开了果行门口。第二天东桥果行挂出歇业牌。';
      endingFlags.push('hai_ending_dock');
    }

    next = setArcNpcFavor(next, FRUIT_NPC_ID, fav + favorDelta);
    let flags = next.flags;
    for (const f of endingFlags) flags = addArcFlag(flags, f);
    const finaleChoice: 'a' | 'b' =
      actionId === 'hai_finale_a_expand' ||
      actionId === 'hai_finale_a_hold' ||
      actionId === 'hai_finale_b_accept'
        ? 'a'
        : 'b';
    next = {
      ...next,
      flags,
      fruitArc: {
        ...markNode(arc, 'node6'),
        finaleChoice,
        partnerExpanded: actionId === 'hai_finale_a_expand' ? true : arc.partnerExpanded,
        memoryNotes: pushArcMemory(
          arc.memoryNotes,
          `第 ${state.turn} 季：${notice}${favorDelta ? `（老海好感 ${signed(favorDelta)}）` : ''}`,
        ),
      },
    };
    next = appendArcLog(
      next,
      kind,
      `【果行收束】${notice}${favorDelta ? `（老海好感 ${signed(favorDelta)}）` : ''}`,
    );
    return {
      ok: true,
      message: `${notice}${favorDelta ? ` · 老海好感 ${signed(favorDelta)}` : ''}`,
      state: next,
    };
  }

  // ── 分支 b 收下后：每季 1 次挑果议价课 / 1 班码头分拣班 ────────────
  if (actionId === 'hai_teach_grade' || actionId === 'hai_teach_class') {
    if (!isFruitCraftTeachingUnlocked(state)) {
      return { ok: false, message: '收下那杆准星铜秤之后，才谈得上每季回来学艺。', state };
    }
    if ((visited[actionId] ?? -1) === state.turn) {
      return {
        ok: false,
        message: actionId === 'hai_teach_grade' ? '本季已经上过挑果议价课了。' : '本季已经带过码头分拣班了。',
        state,
      };
    }
    if (actionId === 'hai_teach_grade') {
      const max = config.skills.find((s) => s.id === 'negotiation')?.maxLevel ?? 10;
      let next = applyStressDelta(state, config, FRUIT_TEACH_GRADE_STRESS);
      next = advanceClockForAction(next, actionId, undefined, config.clock);
      next = {
        ...next,
        skills: { ...next.skills, negotiation: Math.min(max, state.skills.negotiation + 1) },
        npcVisitedTurns: { ...visited, [actionId]: state.turn },
      };
      next = setArcNpcFavor(next, FRUIT_NPC_ID, fav + FRUIT_TEACH_GRADE_FAVOR);
      next = {
        ...next,
        fruitArc: {
          ...arc,
          craftSessions: (arc.craftSessions ?? 0) + 1,
          memoryNotes: pushArcMemory(
            arc.memoryNotes,
            `第 ${state.turn} 季：在东桥果行上了一堂挑果议价课（谈判 +1、压力 -5、老海好感 +4）。`,
          ),
        },
      };
      next = appendArcLog(
        next,
        'info',
        '【挑果议价课】在东桥果行上了一堂挑果议价课：谈判 +1、压力 -5、老海好感 +4。',
      );
      return {
        ok: true,
        message: `挑果议价课：谈判 +1 · 压力 -5 · 老海好感 +${FRUIT_TEACH_GRADE_FAVOR}`,
        state: next,
      };
    }
    if (state.stats.energy < 1) return { ok: false, message: '精力不足', state };
    const pay = getFruitTeachPay(state);
    let next = spend(state, config, { actionId, energy: 1, stamina: 8 });
    next = applyStressDelta(next, config, 2);
    next = addCash(next, pay, true);
    next = {
      ...next,
      npcVisitedTurns: { ...visited, [actionId]: state.turn },
      partTimeIncomeThisTurn: (next.partTimeIncomeThisTurn ?? 0) + pay,
      fruitArc: {
        ...arc,
        totalEarned: arc.totalEarned + pay,
        craftSessions: (arc.craftSessions ?? 0) + 1,
        memoryNotes: pushArcMemory(
          arc.memoryNotes,
          `第 ${state.turn} 季：在东桥果行带了一班码头分拣班（班次费 ${formatMoney(pay)}）。`,
        ),
      },
    };
    next = appendArcLog(next, 'income', `【码头分拣班】带了一班分拣：班次费 +${formatMoney(pay)}。`);
    return {
      ok: true,
      message: `码头分拣班：+${formatMoney(pay)} · 精力 -1 · 体力 -8 · 压力 +2`,
      state: next,
    };
  }

  return { ok: false, message: '未知互动', state };
}

export function sendGiftToFruitViaPhone(
  state: GameState,
  config: GameConfigBundle,
): FruitArcResult {
  return sendArcPhoneGift<FruitArcState>(state, config, {
    npcId: FRUIT_NPC_ID,
    blockedMessage: '老海已歇了业，联系不上了。',
    isBlocked: (arc) => arc.branch === 'split' || !!arc.smuggleCollapsed,
    note: (turn, giftLabel) =>
      `第 ${turn} 季：通过手机给老海送去${giftLabel}，他只回了两个字「收到」，第二天门口多了袋蜜橘。`,
    getArc: ensureFruitArc,
    setArc: setFruitArc,
  });
}

export function chooseFruitOpportunityBranch(
  state: GameState,
  config: GameConfigBundle,
  branch: FruitArcBranch,
  rng?: Rng,
): FruitArcResult {
  const arc = ensureFruitArc(state);
  if (arc.stage !== 'opportunity_ready') {
    return { ok: false, message: '当前没有待回应的东桥果行冷链合伙邀约。', state };
  }
  const r = rng ?? getRngFromState(state);
  const curFav = getNpcFavorability(state, FRUIT_NPC_ID);
  const decided = {
    decisionTurn: state.turn,
    quartersSinceDecision: 0,
    followupMilestoneDone: false,
  };

  if (branch === 'partner') {
    const cost = getFruitPartnerCost(state);
    if (state.cash < cost) {
      return { ok: false, message: `合资建冷链资金不足（需 ${formatMoney(cost)}）`, state };
    }
    const notice = `【合伙守店】你出 ${formatMoney(cost)} 和老海建了正经冷链直采：每季分红 ¥300（满 2 季且好感 ≥70 后 ¥500）；老海好感 +12。`;
    const note = `第 ${state.turn} 季：出 ${formatMoney(cost)} 与老海合资建起东桥果行正经冷链。`;
    let next = setArcNpcFavor(state, FRUIT_NPC_ID, curFav + FRUIT_PARTNER_FAVOR);
    next = {
      ...addCash(next, -cost),
      flags: addArcFlag(addArcFlag(next.flags, 'hai_partner'), 'hai_branch_partner'),
      fruitArc: {
        ...markNode(arc, 'node5'),
        ...decided,
        stage: 'resolved_partner',
        branch: 'partner',
        unreadNotice: notice,
        memoryNotes: pushArcMemory(arc.memoryNotes, note),
      },
    };
    next = appendArcLog(next, 'event', `【冷链与拼柜 · 合资守店】${note}`);
    return { ok: true, message: notice, state: next };
  }

  if (branch === 'craft_only') {
    const max = config.skills.find((s) => s.id === 'negotiation')?.maxLevel ?? 10;
    const skillUp = state.skills.negotiation >= FRUIT_CRAFT_NEGOTIATION_LEVEL;
    const notice = `【只学眼力】不投钱，只学选果议价：老海好感 +6${skillUp ? '；谈判 ≥3 再 +1' : ''}。节点 6 收下铜秤后每季 1 次挑果议价课 + 码头分拣班。`;
    const note = `第 ${state.turn} 季：不投钱，只跟老海学选果议价（好感 +6）。`;
    let next = setArcNpcFavor(state, FRUIT_NPC_ID, curFav + FRUIT_CRAFT_FAVOR);
    next = {
      ...next,
      skills: skillUp
        ? { ...next.skills, negotiation: Math.min(max, next.skills.negotiation + 1) }
        : next.skills,
      flags: addArcFlag(addArcFlag(next.flags, 'hai_craft_only'), 'hai_branch_craft_only'),
      fruitArc: {
        ...markNode(arc, 'node5'),
        ...decided,
        stage: 'resolved_craft_only',
        branch: 'craft_only',
        unreadNotice: notice,
        memoryNotes: pushArcMemory(arc.memoryNotes, note),
      },
    };
    next = appendArcLog(next, 'event', `【冷链与拼柜 · 只学眼力】${note}`);
    return { ok: true, message: notice, state: next };
  }

  if (branch === 'smuggle') {
    const cost = getFruitSmuggleCost(state);
    if (state.cash < cost) {
      return { ok: false, message: `灰色拼柜资金不足（需 ${formatMoney(cost)}）`, state };
    }
    const followedIn = state.flags.includes('hai_followed_in');
    let next = applyStressDelta(state, config, FRUIT_SMUGGLE_STRESS);
    next = addCash(next, -cost);
    next = setArcNpcFavor(next, FRUIT_NPC_ID, curFav + FRUIT_SMUGGLE_FAVOR);
    let notice = `【灰色拼柜】${followedIn ? `再补 ${formatMoney(cost)}（此前已跟投 ¥1,000）` : `拼柜投入 ${formatMoney(cost)}`}；老海好感 +8、压力 +4。第 1 季有纸面账款 +¥500–1,000（未落袋）；满 1 季热度 ≥3 或随机 <0.35 → 扣柜罚没损失 ¥2,000–5,000、热度 +2。`;
    let note = `第 ${state.turn} 季：跟着旧码头熟人走了灰色拼柜（投入 ${formatMoney(cost)}）。`;
    let collapsed = false;
    let flags = addArcFlag(addArcFlag(next.flags, 'hai_smuggle'), 'hai_branch_smuggle');
    if (hasFruitZhouBacking(state)) {
      collapsed = true;
      const loss = r.int(FRUIT_SMUGGLE_LOSS_MIN, FRUIT_SMUGGLE_LOSS_MAX);
      next = addCash(next, -loss);
      next = { ...next, stats: { ...next.stats, heat: clamp(next.stats.heat + 2, 0, 100) } };
      notice += ` 老周给的实锤让扣柜判定提前 1 季当场落定：损失 ${formatMoney(loss)}、热度 +2。`;
      note += `老周实锤让判定提前 1 季落定：损失 ${formatMoney(loss)}（热度 +2）。`;
      flags = addArcFlag(flags, 'hai_smuggle_collapsed');
    }
    next = {
      ...next,
      flags,
      fruitArc: {
        ...markNode(arc, 'node5'),
        ...decided,
        stage: 'resolved_smuggle',
        branch: 'smuggle',
        smuggleCollapsed: collapsed,
        unreadNotice: notice,
        memoryNotes: pushArcMemory(arc.memoryNotes, note),
      },
    };
    next = appendArcLog(next, 'event', `【冷链与拼柜 · 灰色拼柜】${note}`);
    return { ok: true, message: notice, state: next };
  }

  const notice = '【切割各走各道】「码头的浑水我不趟。」老海点点头，好感 -10、压力 -2。';
  const note = `第 ${state.turn} 季：拒绝跟老海走拼柜，各走各道。`;
  let next = applyStressDelta(state, config, -2);
  next = setArcNpcFavor(next, FRUIT_NPC_ID, curFav + FRUIT_SPLIT_FAVOR);
  next = {
    ...next,
    flags: addArcFlag(addArcFlag(next.flags, 'hai_split'), 'hai_branch_split'),
    fruitArc: {
      ...markNode(arc, 'node5'),
      ...decided,
      stage: 'resolved_split',
      branch: 'split',
      unreadNotice: notice,
      memoryNotes: pushArcMemory(arc.memoryNotes, note),
    },
  };
  next = appendArcLog(next, 'risk', `【冷链与拼柜 · 切割】${note}`);
  return { ok: true, message: notice, state: next };
}

export function evaluateFruitArcOnQuarterAdvance(
  state: GameState,
  config: GameConfigBundle,
  rng?: Rng,
): { state: GameState; notice: string | null } {
  const arc = ensureFruitArc(state);
  if (arc.stage === 'unmet') return { state, notice: null };
  const r = rng ?? getRngFromState(state);
  const notes: string[] = [];
  let next = state;
  let cur = arc;

  if (next.flags.includes('hai_fruit_pending')) {
    next = { ...next, flags: next.flags.filter((f) => f !== 'hai_fruit_pending') };
    next = applyStressDelta(next, config, -2);
    notes.push('老海门口塞来一袋鲜果：「上回谢你找街坊看摊。」（压力 -2）');
  }

  let unlockNotice: string | null = null;
  if (cur.stage === 'acquainted') {
    if (isFruitOpportunityReady(next)) {
      const res = tryUnlockArcOpportunity<FruitArcState>({ ...next, fruitArc: cur }, {
        npcId: FRUIT_NPC_ID,
        requiredShifts: 1,
        requiredFavor: FRUIT_NODE5_FAVOR,
        opportunityFlag: 'hai_opportunity_unlocked',
        opportunityStage: 'opportunity_ready',
        opportunityNotice:
          '【重要机会】老海把港口冷链单子压在秤砣底下：「这回怎么走，你给个准话。」打开手机或去东桥果行回应。',
        opportunityNote: (turn) => `第 ${turn} 季：东桥果行面临冷链升级与拼柜抉择，老海等你准话。`,
        getArc: ensureFruitArc,
        setArc: setFruitArc,
      });
      next = res.state;
      cur = ensureFruitArc(next);
      unlockNotice = res.notice;
    }
  } else if (cur.stage === 'resolved_partner') {
    const q = cur.quartersSinceDecision + 1;
    const high = q >= 2 && getNpcFavorability(next, FRUIT_NPC_ID) >= FRUIT_NODE6_FAVOR;
    const dividend =
      cur.partnerExpanded && high ? FRUIT_PARTNER_DIVIDEND_HIGH : FRUIT_PARTNER_DIVIDEND;
    next = addCash(next, dividend, true);
    cur = { ...cur, quartersSinceDecision: q, totalEarned: cur.totalEarned + dividend };
    notes.push(`东桥果行合伙分红 +${formatMoney(dividend)}`);
    if (high && !next.flags.includes('hai_ending_orchard')) {
      next = { ...next, flags: addArcFlag(next.flags, 'hai_ending_orchard') };
      cur = {
        ...cur,
        memoryNotes: pushArcMemory(
          cur.memoryNotes,
          `第 ${next.turn} 季：合伙守店满 2 季——正经冷链一车车拉进东桥果行，鲜果满筐。`,
        ),
      };
      notes.push('正经冷链鲜果满筐');
    }
  } else if (cur.stage === 'resolved_craft_only') {
    const q = cur.quartersSinceDecision + 1;
    cur = { ...cur, quartersSinceDecision: q };
    const favor = getNpcFavorability(next, FRUIT_NPC_ID);
    const practiced = (cur.craftSessions ?? 0) >= 2 || next.skills.negotiation >= 5;
    if (
      q >= 2 &&
      favor >= FRUIT_NODE6_FAVOR &&
      practiced &&
      !next.flags.includes('hai_ending_scale')
    ) {
      next = { ...next, flags: addArcFlag(next.flags, 'hai_ending_scale') };
      cur = {
        ...cur,
        memoryNotes: pushArcMemory(
          cur.memoryNotes,
          `第 ${next.turn} 季：只学眼力满 2 季——那杆准星铜秤一直擦得发亮。`,
        ),
      };
      notes.push('那杆准星铜秤一直擦得发亮');
    }
  } else if (cur.stage === 'resolved_smuggle') {
    const q = cur.quartersSinceDecision + 1;
    cur = { ...cur, quartersSinceDecision: q };
    if (!cur.smuggleCollapsed) {
      if (q === 1) {
        const paper = r.int(FRUIT_SMUGGLE_PAPER_MIN, FRUIT_SMUGGLE_PAPER_MAX);
        cur = { ...cur, paperDividendTotal: (cur.paperDividendTotal ?? 0) + paper };
        notes.push(`灰色拼柜纸面账款 +${formatMoney(paper)}（记账未落袋）`);
      }
      const collapsed = next.stats.heat >= 3 || r.next() < FRUIT_SMUGGLE_COLLAPSE_CHANCE;
      if (collapsed) {
        const loss = r.int(FRUIT_SMUGGLE_LOSS_MIN, FRUIT_SMUGGLE_LOSS_MAX);
        next = addCash(next, -loss);
        next = {
          ...next,
          stats: { ...next.stats, heat: clamp(next.stats.heat + 2, 0, 100) },
          flags: addArcFlag(next.flags, 'hai_smuggle_collapsed'),
        };
        cur = {
          ...cur,
          smuggleCollapsed: true,
          memoryNotes: pushArcMemory(
            cur.memoryNotes,
            `第 ${next.turn} 季：拼柜被扣柜罚没，损失 ${formatMoney(loss)}（热度 +2）。`,
          ),
        };
        notes.push(`拼柜扣柜罚没：损失 ${formatMoney(loss)}（热度 +2）`);
      }
    }
    if (cur.smuggleCollapsed && !next.flags.includes('hai_ending_dock')) {
      next = { ...next, flags: addArcFlag(next.flags, 'hai_ending_dock') };
      notes.push('封条空箱：冷库门口贴了封条');
    }
  } else if (cur.stage === 'resolved_split') {
    const q = cur.quartersSinceDecision + 1;
    cur = { ...cur, quartersSinceDecision: q };
    if (q >= 1 && !next.flags.includes('hai_ending_dock')) {
      next = { ...next, flags: addArcFlag(next.flags, 'hai_ending_dock') };
      cur = {
        ...cur,
        memoryNotes: pushArcMemory(
          cur.memoryNotes,
          `第 ${next.turn} 季：切割满 1 季，东桥果行挂出歇业牌。`,
        ),
      };
      notes.push('东桥果行挂出歇业牌');
    }
  }

  next = { ...next, fruitArc: cur };
  const note = notes.length > 0 ? `【老海】${notes.join('；')}。` : null;
  if (note) {
    const risky = notes.some((n) => n.includes('损失') || n.includes('罚没'));
    next = appendArcLog(next, risky ? 'risk' : 'income', note);
  }
  if (unlockNotice) {
    next = { ...next, fruitArc: { ...ensureFruitArc(next), unreadNotice: unlockNotice } };
    return { state: next, notice: unlockNotice };
  }
  return { state: next, notice: note };
}

export function clearFruitUnreadNotice(state: GameState): GameState {
  return clearArcUnreadNotice(state, getRawFruitArc, setFruitArc);
}

export function getFruitArcOverview(
  state: GameState,
  _config: GameConfigBundle,
): FruitArcOverview {
  const arc = ensureFruitArc(state);
  const fav = getNpcFavorability(state, FRUIT_NPC_ID);
  const tier = getFruitFavorTier(fav);

  const stageMeta: Record<FruitArcStage, { stageLabel: string; npcStatusLabel: string }> = {
    unmet: { stageLabel: '尚未结识', npcStatusLabel: '东桥果行店主' },
    acquainted: { stageLabel: '果箱边的熟人', npcStatusLabel: '东桥果行' },
    opportunity_ready: { stageLabel: '冷链拼柜待抉择', npcStatusLabel: '等你准话' },
    resolved_partner: { stageLabel: '合伙守店', npcStatusLabel: '冷链合伙人' },
    resolved_craft_only: { stageLabel: '只学眼力', npcStatusLabel: '选果学徒' },
    resolved_smuggle: { stageLabel: '灰色拼柜', npcStatusLabel: '码头线' },
    resolved_split: { stageLabel: '切割各走各道', npcStatusLabel: '旧识' },
  };

  let unlockHint = '';
  if (arc.stage === 'unmet') {
    unlockHint = '去东桥果行天亮卸橘箱，即可结识老海。';
  } else if (arc.stage === 'acquainted') {
    const steps: string[] = [];
    if (!arc.nodesDone.includes('node2')) steps.push('节点 2 港口拼柜（第 3 季起 · 好感 ≥30）');
    if (!arc.nodesDone.includes('node4')) steps.push('节点 4 旧码头来电（第 4 季起 · 好感 ≥50 · 完成节点 2）');
    unlockHint = `推进至第 5 季并满足：好感 ${fav}/${FRUIT_NODE5_FAVOR}、完成节点 4。${steps.length ? `待办：${steps.join('；')}。` : ''}`;
  } else if (arc.stage === 'opportunity_ready') {
    unlockHint = '请在下方或东桥果行回应老海的冷链拼柜抉择（4 种不可逆分支）。';
  } else if (arc.stage === 'resolved_partner') {
    unlockHint = `合伙守店第 ${arc.quartersSinceDecision} 季 · 累计分红 ${formatMoney(arc.totalEarned)}`;
  } else if (arc.stage === 'resolved_craft_only') {
    unlockHint = `只学眼力第 ${arc.quartersSinceDecision} 季 · 议价课/分拣班累计 ${arc.craftSessions ?? 0} 次`;
  } else if (arc.stage === 'resolved_smuggle') {
    unlockHint = arc.smuggleCollapsed
      ? `拼柜已扣柜第 ${arc.quartersSinceDecision} 季 · 纸面账款 ${formatMoney(arc.paperDividendTotal ?? 0)}（未落袋）`
      : `灰色拼柜第 ${arc.quartersSinceDecision} 季 · 纸面账款 ${formatMoney(arc.paperDividendTotal ?? 0)}（未落袋）`;
  } else {
    unlockHint = `切割第 ${arc.quartersSinceDecision} 季 · 不再有果行长线邀约`;
  }

  const activeEffects: string[] = [];
  if (arc.stage === 'acquainted' || arc.stage === 'opportunity_ready') {
    activeEffects.push(
      `顶班：每季 1 次（早班 ¥60–¥130 / 高峰班 ¥80–¥160，当前${tier === 'low' ? '低' : tier === 'mid' ? '中' : '高'}档）`,
      '好感三档：低 0–29 / 中 30–69 / 高 70–100',
    );
  } else if (arc.stage === 'resolved_partner') {
    activeEffects.push(arc.partnerExpanded ? '合伙分红 每季 ¥300 → 满 2 季后 ¥500' : '合伙分红 每季 ¥300');
  } else if (arc.stage === 'resolved_craft_only') {
    activeEffects.push('每季 1 次挑果议价课（谈判 +1、压力 -5、好感 +4）', '每季 1 班码头分拣班 ¥60–¥160');
  } else if (arc.stage === 'resolved_smuggle') {
    activeEffects.push(arc.smuggleCollapsed ? '灰色拼柜已被扣柜罚没' : '纸面账款未落袋（满 1 季判定扣柜）');
  }
  if (state.flags.includes('hai_contract_ok')) activeEffects.push('节点 5 合资成本 -¥1,000（清关条款核过）');
  if (state.flags.includes('liu_branch_deputy') || state.flags.includes('liu_branch_freelance')) {
    activeEffects.push('刘站长冷链协作：节点 5 合资成本再 -¥1,000');
  }
  if (state.flags.includes('liu_branch_poach')) activeEffects.push('刘站长线反目：成本 +¥500');
  if (state.flags.includes('hai_rumor_hard_evidence')) activeEffects.push('老周实锤：扣柜判定提前 1 季、节点 6 追回 +¥500');

  const blocked = arc.branch === 'split' || !!arc.smuggleCollapsed;
  const base = buildNpcArcOverview(state, {
    npcId: FRUIT_NPC_ID,
    npcTitle: '老海 · 东桥果行店主',
    arc,
    stage: arc.stage,
    stageMeta,
    requiredShifts: 1,
    requiredFavor: FRUIT_NODE5_FAVOR,
    unlockHint,
    totalEarned: arc.totalEarned,
    penaltyCount: arc.smuggleCollapsed ? 1 : 0,
    blocked,
    activeEffects,
  });

  return {
    ...base,
    totalEarned: arc.totalEarned,
    paperDividendTotal: arc.paperDividendTotal ?? 0,
    craftSessions: arc.craftSessions ?? 0,
  };
}
