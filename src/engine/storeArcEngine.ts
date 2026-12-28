import type {
  GameConfigBundle,
  GameState,
  StoreArcBranch,
  StoreArcStage,
  StoreArcState,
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

/** 阿凯：青禾商店店主（复用 npcs.json partner） */
export const STORE_NPC_ID = 'partner';
export const STORE_CHEN_NPC_ID = 'landlord';
export const STORE_ZHOU_NPC_ID = 'district_cop';

export const STORE_NODE2_TURN = 3;
export const STORE_NODE3_TURN = 3;
export const STORE_NODE4_TURN = 4;
export const STORE_NODE5_TURN = 5;
export const STORE_NODE2_FAVOR = 30;
export const STORE_NODE3_FAVOR = 35;
export const STORE_NODE4_FAVOR = 50;
export const STORE_NODE5_FAVOR = 60;
export const STORE_NODE6_FAVOR = 70;
export const STORE_NODE6_SPLIT_FAVOR = 40;
export const STORE_ZHOU_CROSSOVER_FAVOR = 35;

export const STORE_MEET_STOCK_PAY = 60;
export const STORE_MEET_DRINK_COST = 20;
export const STORE_BATCH_BET = 200;
export const STORE_BATCH_WARNED_BONUS = 4;
export const STORE_LOAN_AMOUNT = 500;
export const STORE_FOLLOW_INVEST = 1000;
export const STORE_PARTNER_COST_MID = 6000;
export const STORE_PARTNER_COST_HIGH = 3000;
export const STORE_PARTNER_CONTRACT_OFF = 1000;
export const STORE_PARTNER_CHEN_OFF = 1000;
export const STORE_PARTNER_CHEN_BROKER_EXTRA = 500;
export const STORE_PARTNER_FAVOR = 12;
export const STORE_CRAFT_FAVOR = 6;
export const STORE_CRAFT_FINANCE_LEVEL = 3;
export const STORE_GRAY_COST = 2000;
export const STORE_GRAY_TOPUP = 1000;
export const STORE_GRAY_FAVOR = 8;
export const STORE_GRAY_STRESS = 4;
export const STORE_GRAY_PAPER_MIN = 500;
export const STORE_GRAY_PAPER_MAX = 1000;
export const STORE_GRAY_COLLAPSE_CHANCE = 0.35;
export const STORE_GRAY_LOSS_MIN = 2000;
export const STORE_GRAY_LOSS_MAX = 5000;
export const STORE_SPLIT_FAVOR = -10;
export const STORE_FINALE_EXPAND_COST = 1000;
export const STORE_FINALE_RECOVER_MIN = 1000;
export const STORE_FINALE_RECOVER_MAX = 2000;
export const STORE_FINALE_ZHOU_RECOVER_BONUS = 500;
export const STORE_FINALE_HELP_STAMINA = 6;
export const STORE_FINALE_FAVOR_HELP = 6;
export const STORE_FINALE_FAVOR_SODA = 4;
export const STORE_FINALE_FAVOR_DECLINE = 2;
export const STORE_FINALE_FAVOR_IGNORE = -2;
export const STORE_PARTNER_DIVIDEND = 300;
export const STORE_PARTNER_DIVIDEND_HIGH = 500;
export const STORE_TEACH_LEDGER_FAVOR = 4;
export const STORE_TEACH_LEDGER_STRESS = -5;

export type StoreFavorTier = 'low' | 'mid' | 'high';

export function getStoreFavorTier(favor: number): StoreFavorTier {
  if (favor <= 29) return 'low';
  if (favor <= 69) return 'mid';
  return 'high';
}

export const STORE_DAY_PAY: Record<StoreFavorTier, number> = { low: 60, mid: 90, high: 130 };
export const STORE_NIGHT_PAY: Record<StoreFavorTier, number> = { low: 80, mid: 120, high: 160 };
export const STORE_NIGHT_SKILL_LEVEL = 3;
export const STORE_NIGHT_SKILL_BONUS = 10;
export const STORE_NIGHT_PAY_CAP = 160;
export const STORE_TEACH_PAY: Record<StoreFavorTier, number> = { low: 60, mid: 110, high: 160 };

export function getStoreDayPay(state: GameState): number {
  return STORE_DAY_PAY[getStoreFavorTier(getNpcFavorability(state, STORE_NPC_ID))];
}

export function getStoreNightPay(state: GameState): number {
  const base = STORE_NIGHT_PAY[getStoreFavorTier(getNpcFavorability(state, STORE_NPC_ID))];
  const bonus =
    state.skills.finance >= STORE_NIGHT_SKILL_LEVEL ||
    state.skills.management >= STORE_NIGHT_SKILL_LEVEL
      ? STORE_NIGHT_SKILL_BONUS
      : 0;
  return Math.min(STORE_NIGHT_PAY_CAP, base + bonus);
}

export function getStoreTeachPay(state: GameState): number {
  return STORE_TEACH_PAY[getStoreFavorTier(getNpcFavorability(state, STORE_NPC_ID))];
}

export function getStorePartnerCost(state: GameState): number {
  const tier = getStoreFavorTier(getNpcFavorability(state, STORE_NPC_ID));
  let cost = tier === 'high' ? STORE_PARTNER_COST_HIGH : STORE_PARTNER_COST_MID;
  if (state.flags.includes('kai_contract_ok')) cost -= STORE_PARTNER_CONTRACT_OFF;
  if (
    state.flags.includes('chen_branch_contract') ||
    state.flags.includes('chen_branch_keep_agent')
  ) {
    cost -= STORE_PARTNER_CHEN_OFF;
  }
  if (state.flags.includes('chen_branch_broker')) cost += STORE_PARTNER_CHEN_BROKER_EXTRA;
  return Math.max(0, cost);
}

export function getStoreGrayCost(state: GameState): number {
  return state.flags.includes('kai_followed_in') ? STORE_GRAY_TOPUP : STORE_GRAY_COST;
}

export function hasStoreZhouBacking(state: GameState): boolean {
  return getNpcFavorability(state, STORE_ZHOU_NPC_ID) >= STORE_ZHOU_CROSSOVER_FAVOR;
}

export type StoreInteractionId =
  | 'kai_meet_stock'
  | 'kai_meet_audit'
  | 'kai_meet_drink'
  | 'kai_node2_check'
  | 'kai_node2_warn'
  | 'kai_node2_bet'
  | 'kai_cover_day'
  | 'kai_cover_night'
  | 'kai_cover_neighbor'
  | 'kai_node4_contract'
  | 'kai_node4_loan'
  | 'kai_node4_rumor'
  | 'kai_node4_follow'
  | 'kai_finale_a_expand'
  | 'kai_finale_a_hold'
  | 'kai_finale_b_accept'
  | 'kai_finale_b_decline'
  | 'kai_finale_c_help'
  | 'kai_finale_c_ignore'
  | 'kai_finale_d_soda'
  | 'kai_finale_d_cold'
  | 'kai_teach_ledger'
  | 'kai_teach_class';

export interface StoreArcResult {
  ok: boolean;
  message: string;
  state: GameState;
}

export interface StoreArcOverview extends NpcArcOverview<StoreArcStage, StoreArcBranch> {
  totalEarned: number;
  paperDividendTotal: number;
  craftSessions: number;
}

const getRawStoreArc = (state: GameState): StoreArcState | undefined => state.storeArc;
const setStoreArc = (state: GameState, storeArc: StoreArcState): GameState => ({
  ...state,
  storeArc,
});

export function ensureStoreArc(state: GameState): StoreArcState {
  const existing = state.storeArc;
  const base = normalizeArcBase<StoreArcBranch>(existing, 'unmet');
  return {
    ...base,
    stage: (base.stage as StoreArcStage) ?? 'unmet',
    totalEarned: existing?.totalEarned ?? 0,
    nodesDone: Array.isArray(existing?.nodesDone) ? existing.nodesDone : [],
    partnerExpanded: existing?.partnerExpanded ?? false,
    grayCollapsed: existing?.grayCollapsed ?? false,
    paperDividendTotal: existing?.paperDividendTotal ?? 0,
    finaleChoice: existing?.finaleChoice,
    craftSessions: existing?.craftSessions ?? 0,
  };
}

export function isStoreNode2Available(state: GameState): boolean {
  const arc = ensureStoreArc(state);
  if (arc.stage !== 'acquainted' || arc.nodesDone.includes('node2')) return false;
  if (!arc.nodesDone.includes('node1')) return false;
  return (
    state.turn >= STORE_NODE2_TURN &&
    getNpcFavorability(state, STORE_NPC_ID) >= STORE_NODE2_FAVOR
  );
}

export function isStoreCoverAvailable(state: GameState): boolean {
  const arc = ensureStoreArc(state);
  if (arc.stage !== 'acquainted' && arc.stage !== 'opportunity_ready') return false;
  if (state.turn < STORE_NODE3_TURN) return false;
  if (getNpcFavorability(state, STORE_NPC_ID) < STORE_NODE3_FAVOR) return false;
  return (state.npcVisitedTurns?.kai_cover ?? -1) !== state.turn;
}

export function isStoreNode4Available(state: GameState): boolean {
  const arc = ensureStoreArc(state);
  if (arc.stage !== 'acquainted' || arc.nodesDone.includes('node4')) return false;
  if (!arc.nodesDone.includes('node2')) return false;
  return (
    state.turn >= STORE_NODE4_TURN &&
    getNpcFavorability(state, STORE_NPC_ID) >= STORE_NODE4_FAVOR
  );
}

export function isStoreOpportunityReady(state: GameState): boolean {
  const arc = ensureStoreArc(state);
  if (arc.stage !== 'acquainted') return false;
  return (
    arc.nodesDone.includes('node4') &&
    state.turn >= STORE_NODE5_TURN &&
    getNpcFavorability(state, STORE_NPC_ID) >= STORE_NODE5_FAVOR
  );
}

export function isStoreFinaleAvailable(state: GameState): boolean {
  const arc = ensureStoreArc(state);
  if (!arc.stage.startsWith('resolved_') || arc.nodesDone.includes('node6')) return false;
  if (arc.quartersSinceDecision < 1) return false;
  const fav = getNpcFavorability(state, STORE_NPC_ID);
  if (arc.branch === 'split') return fav >= STORE_NODE6_SPLIT_FAVOR;
  if (arc.branch === 'gray' && !arc.grayCollapsed) return false;
  return fav >= STORE_NODE6_FAVOR;
}

export function isStoreCraftTeachingUnlocked(state: GameState): boolean {
  const arc = ensureStoreArc(state);
  return (
    arc.stage === 'resolved_craft_only' &&
    arc.nodesDone.includes('node6') &&
    arc.finaleChoice === 'a'
  );
}

function markNode(arc: StoreArcState, key: string): StoreArcState {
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

export function interactWithStore(
  state: GameState,
  config: GameConfigBundle,
  actionId: StoreInteractionId,
  rng?: Rng,
): StoreArcResult {
  const arc = ensureStoreArc(state);
  const r = rng ?? getRngFromState(state);
  const visited = state.npcVisitedTurns ?? {};
  const fav = getNpcFavorability(state, STORE_NPC_ID);

  // ── 节点 1 · 盘点货架 ────────────────────────────────────────────
  if (
    actionId === 'kai_meet_stock' ||
    actionId === 'kai_meet_audit' ||
    actionId === 'kai_meet_drink'
  ) {
    if (arc.stage !== 'unmet') {
      return { ok: false, message: '已经和阿凯打过照面了。', state };
    }
    let next = state;
    let delta = 0;
    let notice = '';
    let pay = 0;
    if (actionId === 'kai_meet_stock') {
      if (state.stats.stamina < 6) return { ok: false, message: '体力不足', state };
      next = addCash(spend(state, config, { actionId, stamina: 6 }), STORE_MEET_STOCK_PAY, true);
      pay = STORE_MEET_STOCK_PAY;
      delta = 5;
      notice = `帮阿凯把整排饮料货架补齐码好，他扫码转给你 ${formatMoney(pay)}：「够麻利，下回到货还喊你。」`;
    } else if (actionId === 'kai_meet_audit') {
      if (state.stats.stamina < 3) return { ok: false, message: '体力不足', state };
      next = applyStressDelta(spend(state, config, { actionId, stamina: 3 }), config, -2);
      delta = 6;
      notice = '帮阿凯把乱成麻的进销账对清了一页。阿凯眼睛一亮：「以后咱俩得搭伙算账。」';
    } else {
      if (state.cash < STORE_MEET_DRINK_COST) {
        return { ok: false, message: `买冰水需 ${formatMoney(STORE_MEET_DRINK_COST)}`, state };
      }
      next = applyStressDelta(addCash(spend(state, config, { actionId }), -STORE_MEET_DRINK_COST), config, -3);
      delta = 4;
      notice = `花 ${formatMoney(STORE_MEET_DRINK_COST)} 买两瓶冰水坐门口聊了半条街的行情。`;
    }
    next = setArcNpcFavor(next, STORE_NPC_ID, fav + delta);
    next = {
      ...next,
      flags: addArcFlag(next.flags, 'kai_met'),
      storeArc: {
        ...markNode(arc, 'node1'),
        stage: 'acquainted',
        metTurn: state.turn,
        totalEarned: arc.totalEarned + pay,
        unreadNotice: `第 ${state.turn} 季：认识了青禾商店的阿凯。「半条街批发群我都有，有门路第一时间告诉你。」`,
        memoryNotes: pushArcMemory(arc.memoryNotes, `第 ${state.turn} 季：${notice}`),
      },
    };
    next = appendArcLog(next, pay > 0 ? 'income' : 'event', `【盘点货架】${notice}（阿凯好感 ${signed(delta)}）`);
    return { ok: true, message: `${notice} · 阿凯好感 ${signed(delta)}`, state: next };
  }

  // ── 节点 2 · 临期尾货群 ──────────────────────────────────────────
  if (
    actionId === 'kai_node2_check' ||
    actionId === 'kai_node2_warn' ||
    actionId === 'kai_node2_bet'
  ) {
    if (!isStoreNode2Available(state)) {
      return { ok: false, message: '眼下没有临期尾货群的消息（第 3 季起、好感 ≥30、已结识阿凯）。', state };
    }
    let next = state;
    let delta = 0;
    let flag = '';
    let notice = '';
    let kind: 'event' | 'info' = 'event';
    if (actionId === 'kai_node2_check') {
      if (state.stats.stamina < 4) return { ok: false, message: '体力不足', state };
      next = applyStressDelta(spend(state, config, { actionId, stamina: 4 }), config, 2);
      delta = 4;
      flag = 'kai_batch_checked';
      notice = '陪阿凯查了批发群里那批饮料的质检与退货单：「临期标都快蹭掉了，出事没处退。」';
    } else if (actionId === 'kai_node2_warn') {
      next = applyStressDelta(spend(state, config, { actionId }), config, -1);
      delta = -3;
      flag = 'kai_batch_warned';
      kind = 'info';
      notice = '你直说：「临期改码出事要封店，别碰。」阿凯把手机扣在柜台上，没接话。';
    } else {
      if (state.cash < STORE_BATCH_BET) {
        return { ok: false, message: `试拿样品需 ${formatMoney(STORE_BATCH_BET)}`, state };
      }
      next = addCash(spend(state, config, { actionId }), -STORE_BATCH_BET);
      delta = 6;
      flag = 'kai_batch_smallbet';
      notice = `借了阿凯 ${formatMoney(STORE_BATCH_BET)} 试拿一箱尾货测销路。`;
    }
    next = setArcNpcFavor(next, STORE_NPC_ID, fav + delta);
    next = {
      ...next,
      flags: addArcFlag(next.flags, flag),
      storeArc: {
        ...markNode(arc, 'node2'),
        memoryNotes: pushArcMemory(arc.memoryNotes, `第 ${state.turn} 季：${notice}`),
      },
    };
    next = appendArcLog(next, kind, `【临期尾货群】${notice}（阿凯好感 ${signed(delta)}）`);
    return { ok: true, message: `${notice} · 阿凯好感 ${signed(delta)}`, state: next };
  }

  // ── 节点 3 · 商店顶班 ────────────────────────────────────────────
  if (
    actionId === 'kai_cover_day' ||
    actionId === 'kai_cover_night' ||
    actionId === 'kai_cover_neighbor'
  ) {
    if (!isStoreCoverAvailable(state)) {
      if ((visited.kai_cover ?? -1) === state.turn) {
        return { ok: false, message: '本季已经替阿凯顶过商店班了。', state };
      }
      return { ok: false, message: '青禾商店眼下没有空班（第 3 季起、好感 ≥35）。', state };
    }
    if (actionId === 'kai_cover_neighbor') {
      const neighbor = r.next() < 0.5 ? 'neighbor_ma' : 'neighbor_mei';
      const neighborName = neighbor === 'neighbor_ma' ? '马叔' : '周姨';
      let next = spend(state, config, { actionId });
      next = setArcNpcFavor(next, STORE_NPC_ID, fav + 2);
      next = setArcNpcFavor(next, neighbor, getNpcFavorability(next, neighbor) + 1);
      next = {
        ...next,
        flags: addArcFlag(next.flags, 'kai_snack_pending'),
        npcVisitedTurns: { ...visited, kai_cover: state.turn },
        storeArc: {
          ...arc,
          memoryNotes: pushArcMemory(
            arc.memoryNotes,
            `第 ${state.turn} 季：请${neighborName}替阿凯看收银台（阿凯好感 +2，${neighborName}好感 +1）。`,
          ),
        },
      };
      next = appendArcLog(
        next,
        'info',
        `【商店顶班 · 找街坊】请了${neighborName}替看收银台；阿凯好感 +2，${neighborName}好感 +1。下一季阿凯会留一袋宵夜零食。`,
      );
      return {
        ok: true,
        message: `请了${neighborName}看店：阿凯好感 +2 · ${neighborName}好感 +1 · 下一季留宵夜零食`,
        state: next,
      };
    }
    const day = actionId === 'kai_cover_day';
    if (state.stats.energy < 1) return { ok: false, message: '精力不足', state };
    const pay = day ? getStoreDayPay(state) : getStoreNightPay(state);
    const favorGain = day ? 4 : 6;
    let next = spend(state, config, { actionId, energy: 1, stamina: day ? 8 : 10 });
    next = applyStressDelta(next, config, day ? 2 : 3);
    next = addCash(next, pay, true);
    next = setArcNpcFavor(next, STORE_NPC_ID, fav + favorGain);
    next = {
      ...next,
      npcVisitedTurns: { ...visited, kai_cover: state.turn },
      partTimeIncomeThisTurn: (next.partTimeIncomeThisTurn ?? 0) + pay,
      storeArc: {
        ...arc,
        totalEarned: arc.totalEarned + pay,
        memoryNotes: pushArcMemory(
          arc.memoryNotes,
          `第 ${state.turn} 季：替阿凯顶${day ? '白班收银' : '夜班补货高峰'}（班次费 ${formatMoney(pay)}，阿凯好感 +${favorGain}）。`,
        ),
      },
    };
    const label = day ? '白班收银' : '夜班补货高峰';
    next = appendArcLog(
      next,
      'income',
      `【商店顶班 · ${label}】班次费 +${formatMoney(pay)}，阿凯好感 +${favorGain}。`,
    );
    return {
      ok: true,
      message: `替阿凯顶${label}：+${formatMoney(pay)} · 精力 -1 · 体力 -${day ? 8 : 10} · 压力 +${day ? 2 : 3} · 阿凯好感 +${favorGain}`,
      state: next,
    };
  }

  // ── 节点 4 · 社区团购前置仓邀约 ──────────────────────────────────
  if (
    actionId === 'kai_node4_contract' ||
    actionId === 'kai_node4_loan' ||
    actionId === 'kai_node4_rumor' ||
    actionId === 'kai_node4_follow'
  ) {
    if (!isStoreNode4Available(state)) {
      return { ok: false, message: '前置仓邀约还没送到青禾商店（第 4 季起、好感 ≥50、完成节点 2）。', state };
    }
    let next = state;
    let delta = 0;
    let flag = '';
    let notice = '';
    if (actionId === 'kai_node4_contract') {
      if (state.stats.stamina < 6) return { ok: false, message: '体力不足', state };
      next = applyStressDelta(spend(state, config, { actionId, stamina: 6 }), config, 1);
      delta = 8;
      flag = 'kai_contract_ok';
      notice = '逐条算完扣点、押金与损耗账：卖得多赚得少，损耗全由小店兜底。';
    } else if (actionId === 'kai_node4_loan') {
      if (state.cash < STORE_LOAN_AMOUNT) {
        return { ok: false, message: `补货周转需 ${formatMoney(STORE_LOAN_AMOUNT)}`, state };
      }
      next = applyStressDelta(spend(state, config, { actionId }), config, -2);
      next = addCash(next, -STORE_LOAN_AMOUNT);
      delta = 5;
      flag = 'kai_stay_loan';
      notice = `借了阿凯 ${formatMoney(STORE_LOAN_AMOUNT)} 补常销日用品，劝他稳住街坊盘。`;
    } else if (actionId === 'kai_node4_rumor') {
      next = spend(state, config, { actionId });
      delta = 3;
      flag = 'kai_rumor_told';
      notice = '你把街上查临期换标尾货的风声告诉了阿凯。';
    } else {
      if (state.cash < STORE_FOLLOW_INVEST) {
        return { ok: false, message: `囤爆款礼盒需 ${formatMoney(STORE_FOLLOW_INVEST)}`, state };
      }
      next = applyStressDelta(spend(state, config, { actionId }), config, 5);
      next = addCash(next, -STORE_FOLLOW_INVEST);
      delta = 10;
      flag = 'kai_followed_in';
      notice = `跟投了 ${formatMoney(STORE_FOLLOW_INVEST)} 囤爆款礼盒，打算冲一把节前销量。`;
    }
    let hardEvidence = false;
    if (actionId === 'kai_node4_rumor' && hasStoreZhouBacking(state)) {
      hardEvidence = true;
      notice += ' 老周在门口敲了敲玻璃：「那批改标尾货的窝点昨晚就被端了，谁碰谁罚。」（拿到实锤）';
    }
    const warnedBonus =
      actionId !== 'kai_node4_follow' && state.flags.includes('kai_batch_warned')
        ? STORE_BATCH_WARNED_BONUS
        : 0;
    const totalDelta = delta + warnedBonus;
    next = setArcNpcFavor(next, STORE_NPC_ID, fav + totalDelta);
    next = {
      ...next,
      flags: hardEvidence
        ? addArcFlag(addArcFlag(next.flags, flag), 'kai_rumor_hard_evidence')
        : addArcFlag(next.flags, flag),
      storeArc: {
        ...markNode(arc, 'node4'),
        memoryNotes: pushArcMemory(
          arc.memoryNotes,
          `第 ${state.turn} 季：${notice}${warnedBonus ? ' 阿凯：「上回你说得对。」（额外好感 +4）' : ''}`,
        ),
      },
    };
    next = appendArcLog(
      next,
      'event',
      `【前置仓邀约】${notice}（阿凯好感 ${signed(totalDelta)}${warnedBonus ? '，含“上回你说得对” +4' : ''}）`,
    );
    return {
      ok: true,
      message: `${notice}${warnedBonus ? ' 阿凯：「上回你说得对。」' : ''} · 阿凯好感 ${signed(totalDelta)}`,
      state: next,
    };
  }

  // ── 节点 6 · 半年后收束 ──────────────────────────────────────────
  if (actionId.startsWith('kai_finale_')) {
    if (!isStoreFinaleAvailable(state)) {
      return { ok: false, message: '收束时机还没到（节点 5 后满 1 季、好感达标）。', state };
    }
    const expected: Record<string, StoreArcBranch> = {
      kai_finale_a_expand: 'partner',
      kai_finale_a_hold: 'partner',
      kai_finale_b_accept: 'craft_only',
      kai_finale_b_decline: 'craft_only',
      kai_finale_c_help: 'gray',
      kai_finale_c_ignore: 'gray',
      kai_finale_d_soda: 'split',
      kai_finale_d_cold: 'split',
    };
    if (expected[actionId] !== arc.branch) {
      return { ok: false, message: '这不是你和阿凯眼下要走的那条路。', state };
    }
    let next = state;
    let notice = '';
    let kind: 'event' | 'risk' | 'info' = 'event';
    let favorDelta = 0;
    const endingFlags: string[] = [];

    if (actionId === 'kai_finale_a_expand') {
      if (state.cash < STORE_FINALE_EXPAND_COST) {
        return { ok: false, message: `升级驿站冷柜需 ${formatMoney(STORE_FINALE_EXPAND_COST)}`, state };
      }
      next = addCash(next, -STORE_FINALE_EXPAND_COST);
      notice = `追加 ${formatMoney(STORE_FINALE_EXPAND_COST)} 给青禾商店升级了冷柜与驿站架。每季分红 ¥300 → 满 2 季后 ¥500。`;
      endingFlags.push('kai_ending_neon');
    } else if (actionId === 'kai_finale_a_hold') {
      notice = '守住一家便利小店，不乱铺摊子。每季分红 ¥300，青禾长明。';
      endingFlags.push('kai_ending_neon');
    } else if (actionId === 'kai_finale_b_accept') {
      notice = '收下阿凯递来的红蓝记账本。往后每季回商店上一堂对账课，再带一班盘点班。';
      endingFlags.push('kai_ending_ledger');
    } else if (actionId === 'kai_finale_b_decline') {
      favorDelta = STORE_FINALE_FAVOR_DECLINE;
      kind = 'info';
      notice = '婉拒了，只当常来买水的街坊。';
    } else if (actionId === 'kai_finale_c_help') {
      if (state.stats.stamina < STORE_FINALE_HELP_STAMINA) {
        return { ok: false, message: '体力不足', state };
      }
      const base = r.int(STORE_FINALE_RECOVER_MIN, STORE_FINALE_RECOVER_MAX);
      const zhouBonus = hasStoreZhouBacking(state) ? STORE_FINALE_ZHOU_RECOVER_BONUS : 0;
      const recover = base + zhouBonus;
      next = {
        ...next,
        stats: {
          ...next.stats,
          stamina: clamp(next.stats.stamina - STORE_FINALE_HELP_STAMINA, 0, next.stats.staminaMax),
        },
      };
      next = addCash(next, recover);
      favorDelta = STORE_FINALE_FAVOR_HELP;
      notice = `陪阿凯清理退货、找供货商追责，追回 ${formatMoney(recover)}${zhouBonus ? `（老周实锤多追回 ${formatMoney(zhouBonus)}）` : ''}。玻璃门贴上了清仓告示。`;
      endingFlags.push('kai_ending_clearance');
    } else if (actionId === 'kai_finale_c_ignore') {
      favorDelta = STORE_FINALE_FAVOR_IGNORE;
      kind = 'risk';
      notice = '你没掺和。阿凯一个人把清仓纸箱搬上了门前人行道。';
      endingFlags.push('kai_ending_clearance');
    } else if (actionId === 'kai_finale_d_soda') {
      favorDelta = STORE_FINALE_FAVOR_SODA;
      notice = '你放下一罐冰汽水，说声保重。阿凯笑了笑，说下回再一起算账。';
      endingFlags.push('kai_ending_clearance');
    } else {
      favorDelta = STORE_FINALE_FAVOR_IGNORE;
      kind = 'risk';
      notice = '你没进门。第二天青禾商店贴出了清仓转让告示。';
      endingFlags.push('kai_ending_clearance');
    }

    next = setArcNpcFavor(next, STORE_NPC_ID, fav + favorDelta);
    let flags = next.flags;
    for (const f of endingFlags) flags = addArcFlag(flags, f);
    const finaleChoice: 'a' | 'b' =
      actionId === 'kai_finale_a_expand' ||
      actionId === 'kai_finale_a_hold' ||
      actionId === 'kai_finale_b_accept'
        ? 'a'
        : 'b';
    next = {
      ...next,
      flags,
      storeArc: {
        ...markNode(arc, 'node6'),
        finaleChoice,
        partnerExpanded: actionId === 'kai_finale_a_expand' ? true : arc.partnerExpanded,
        memoryNotes: pushArcMemory(
          arc.memoryNotes,
          `第 ${state.turn} 季：${notice}${favorDelta ? `（阿凯好感 ${signed(favorDelta)}）` : ''}`,
        ),
      },
    };
    next = appendArcLog(
      next,
      kind,
      `【商店收束】${notice}${favorDelta ? `（阿凯好感 ${signed(favorDelta)}）` : ''}`,
    );
    return {
      ok: true,
      message: `${notice}${favorDelta ? ` · 阿凯好感 ${signed(favorDelta)}` : ''}`,
      state: next,
    };
  }

  // ── 分支 b 收下后：每季 1 次对账课 / 1 班盘点班 ──────────────────
  if (actionId === 'kai_teach_ledger' || actionId === 'kai_teach_class') {
    if (!isStoreCraftTeachingUnlocked(state)) {
      return { ok: false, message: '收下那本红蓝记账本之后，才谈得上每季回店对账。', state };
    }
    if ((visited[actionId] ?? -1) === state.turn) {
      return {
        ok: false,
        message: actionId === 'kai_teach_ledger' ? '本季已经上过对账课了。' : '本季已经带过盘点班了。',
        state,
      };
    }
    if (actionId === 'kai_teach_ledger') {
      const max = config.skills.find((s) => s.id === 'finance')?.maxLevel ?? 10;
      let next = applyStressDelta(state, config, STORE_TEACH_LEDGER_STRESS);
      next = advanceClockForAction(next, actionId, undefined, config.clock);
      next = {
        ...next,
        skills: { ...next.skills, finance: Math.min(max, state.skills.finance + 1) },
        npcVisitedTurns: { ...visited, [actionId]: state.turn },
      };
      next = setArcNpcFavor(next, STORE_NPC_ID, fav + STORE_TEACH_LEDGER_FAVOR);
      next = {
        ...next,
        storeArc: {
          ...arc,
          craftSessions: (arc.craftSessions ?? 0) + 1,
          memoryNotes: pushArcMemory(
            arc.memoryNotes,
            `第 ${state.turn} 季：在青禾商店上了一堂对账课（财务 +1、压力 -5、阿凯好感 +4）。`,
          ),
        },
      };
      next = appendArcLog(
        next,
        'info',
        '【对账课】在青禾商店上了一堂对账课：财务 +1、压力 -5、阿凯好感 +4。',
      );
      return {
        ok: true,
        message: `对账课：财务 +1 · 压力 -5 · 阿凯好感 +${STORE_TEACH_LEDGER_FAVOR}`,
        state: next,
      };
    }
    if (state.stats.energy < 1) return { ok: false, message: '精力不足', state };
    const pay = getStoreTeachPay(state);
    let next = spend(state, config, { actionId, energy: 1, stamina: 8 });
    next = applyStressDelta(next, config, 2);
    next = addCash(next, pay, true);
    next = {
      ...next,
      npcVisitedTurns: { ...visited, [actionId]: state.turn },
      partTimeIncomeThisTurn: (next.partTimeIncomeThisTurn ?? 0) + pay,
      storeArc: {
        ...arc,
        totalEarned: arc.totalEarned + pay,
        craftSessions: (arc.craftSessions ?? 0) + 1,
        memoryNotes: pushArcMemory(
          arc.memoryNotes,
          `第 ${state.turn} 季：在青禾商店带了一班盘点班（班次费 ${formatMoney(pay)}）。`,
        ),
      },
    };
    next = appendArcLog(next, 'income', `【盘点班】带了一班盘点：班次费 +${formatMoney(pay)}。`);
    return {
      ok: true,
      message: `盘点班：+${formatMoney(pay)} · 精力 -1 · 体力 -8 · 压力 +2`,
      state: next,
    };
  }

  return { ok: false, message: '未知互动', state };
}

export function sendGiftToStoreViaPhone(
  state: GameState,
  config: GameConfigBundle,
): StoreArcResult {
  return sendArcPhoneGift<StoreArcState>(state, config, {
    npcId: STORE_NPC_ID,
    blockedMessage: '阿凯已把商店转手了，消息发不过去。',
    isBlocked: (arc) => arc.branch === 'split' || !!arc.grayCollapsed,
    note: (turn, giftLabel) =>
      `第 ${turn} 季：通过手机给阿凯送去${giftLabel}，他回道「谢啦，来青禾请你喝冰汽水」。`,
    getArc: ensureStoreArc,
    setArc: setStoreArc,
  });
}

export function chooseStoreOpportunityBranch(
  state: GameState,
  config: GameConfigBundle,
  branch: StoreArcBranch,
  rng?: Rng,
): StoreArcResult {
  const arc = ensureStoreArc(state);
  if (arc.stage !== 'opportunity_ready') {
    return { ok: false, message: '当前没有待回应的青禾商店升级邀约。', state };
  }
  const r = rng ?? getRngFromState(state);
  const curFav = getNpcFavorability(state, STORE_NPC_ID);
  const decided = {
    decisionTurn: state.turn,
    quartersSinceDecision: 0,
    followupMilestoneDone: false,
  };

  if (branch === 'partner') {
    const cost = getStorePartnerCost(state);
    if (state.cash < cost) {
      return { ok: false, message: `合资升级便利仓资金不足（需 ${formatMoney(cost)}）`, state };
    }
    const notice = `【合伙守店】你出 ${formatMoney(cost)} 和阿凯升级青禾便利仓：每季分红 ¥300（满 2 季且好感 ≥70 后 ¥500）；阿凯好感 +12。陈姐：「阿凯这小子脑子活，你帮他把把关。」`;
    const note = `第 ${state.turn} 季：出 ${formatMoney(cost)} 与阿凯合资升级青禾商店。`;
    let next = setArcNpcFavor(state, STORE_NPC_ID, curFav + STORE_PARTNER_FAVOR);
    next = {
      ...addCash(next, -cost),
      flags: addArcFlag(addArcFlag(next.flags, 'kai_partner'), 'kai_branch_partner'),
      storeArc: {
        ...markNode(arc, 'node5'),
        ...decided,
        stage: 'resolved_partner',
        branch: 'partner',
        unreadNotice: notice,
        memoryNotes: pushArcMemory(arc.memoryNotes, note),
      },
    };
    next = appendArcLog(next, 'event', `【青禾升级 · 合资守店】${note}`);
    return { ok: true, message: notice, state: next };
  }

  if (branch === 'craft_only') {
    const max = config.skills.find((s) => s.id === 'finance')?.maxLevel ?? 10;
    const skillUp = state.skills.finance >= STORE_CRAFT_FINANCE_LEVEL;
    const notice = `【账务理货顾问】不投钱，只帮阿凯理账：阿凯好感 +6${skillUp ? '；财务 ≥3 再 +1' : ''}。节点 6 收下账本后每季 1 次对账课 + 盘点班。`;
    const note = `第 ${state.turn} 季：不投钱，只帮阿凯当账务理货顾问（好感 +6）。`;
    let next = setArcNpcFavor(state, STORE_NPC_ID, curFav + STORE_CRAFT_FAVOR);
    next = {
      ...next,
      skills: skillUp
        ? { ...next.skills, finance: Math.min(max, next.skills.finance + 1) }
        : next.skills,
      flags: addArcFlag(addArcFlag(next.flags, 'kai_craft_only'), 'kai_branch_craft_only'),
      storeArc: {
        ...markNode(arc, 'node5'),
        ...decided,
        stage: 'resolved_craft_only',
        branch: 'craft_only',
        unreadNotice: notice,
        memoryNotes: pushArcMemory(arc.memoryNotes, note),
      },
    };
    next = appendArcLog(next, 'event', `【青禾升级 · 账务顾问】${note}`);
    return { ok: true, message: notice, state: next };
  }

  if (branch === 'gray') {
    const cost = getStoreGrayCost(state);
    if (state.cash < cost) {
      return { ok: false, message: `吃进尾货资金不足（需 ${formatMoney(cost)}）`, state };
    }
    const followedIn = state.flags.includes('kai_followed_in');
    let next = applyStressDelta(state, config, STORE_GRAY_STRESS);
    next = addCash(next, -cost);
    next = setArcNpcFavor(next, STORE_NPC_ID, curFav + STORE_GRAY_FAVOR);
    let notice = `【临期尾货冲量】${followedIn ? `再补 ${formatMoney(cost)}（此前已跟投 ¥1,000）` : `吃货投入 ${formatMoney(cost)}`}；阿凯好感 +8、压力 +4。第 1 季有纸面利差 +¥500–1,000（未落袋）；满 1 季热度 ≥3 或随机 <0.35 → 抽检罚款退货损失 ¥2,000–5,000、热度 +2。`;
    let note = `第 ${state.turn} 季：跟着阿凯吃进临期尾货冲量（投入 ${formatMoney(cost)}）。`;
    let collapsed = false;
    let flags = addArcFlag(addArcFlag(next.flags, 'kai_gray'), 'kai_branch_gray');
    if (hasStoreZhouBacking(state)) {
      collapsed = true;
      const loss = r.int(STORE_GRAY_LOSS_MIN, STORE_GRAY_LOSS_MAX);
      next = addCash(next, -loss);
      next = { ...next, stats: { ...next.stats, heat: clamp(next.stats.heat + 2, 0, 100) } };
      notice += ` 老周给的实锤让抽检判定提前 1 季当场落定：损失 ${formatMoney(loss)}、热度 +2。`;
      note += `老周实锤让判定提前 1 季落定：损失 ${formatMoney(loss)}（热度 +2）。`;
      flags = addArcFlag(flags, 'kai_gray_collapsed');
    }
    next = {
      ...next,
      flags,
      storeArc: {
        ...markNode(arc, 'node5'),
        ...decided,
        stage: 'resolved_gray',
        branch: 'gray',
        grayCollapsed: collapsed,
        unreadNotice: notice,
        memoryNotes: pushArcMemory(arc.memoryNotes, note),
      },
    };
    next = appendArcLog(next, 'event', `【青禾升级 · 临期尾货】${note}`);
    return { ok: true, message: notice, state: next };
  }

  const notice = '【切割各算各账】「这批货我不跟你分。」阿凯收敛了笑容，好感 -10、压力 -2。';
  const note = `第 ${state.turn} 季：拒绝和阿凯一起进尾货，各算各账。`;
  let next = applyStressDelta(state, config, -2);
  next = setArcNpcFavor(next, STORE_NPC_ID, curFav + STORE_SPLIT_FAVOR);
  next = {
    ...next,
    flags: addArcFlag(addArcFlag(next.flags, 'kai_split'), 'kai_branch_split'),
    storeArc: {
      ...markNode(arc, 'node5'),
      ...decided,
      stage: 'resolved_split',
      branch: 'split',
      unreadNotice: notice,
      memoryNotes: pushArcMemory(arc.memoryNotes, note),
    },
  };
  next = appendArcLog(next, 'risk', `【青禾升级 · 切割】${note}`);
  return { ok: true, message: notice, state: next };
}

export function evaluateStoreArcOnQuarterAdvance(
  state: GameState,
  config: GameConfigBundle,
  rng?: Rng,
): { state: GameState; notice: string | null } {
  const arc = ensureStoreArc(state);
  if (arc.stage === 'unmet') return { state, notice: null };
  const r = rng ?? getRngFromState(state);
  const notes: string[] = [];
  let next = state;
  let cur = arc;

  if (next.flags.includes('kai_snack_pending')) {
    next = { ...next, flags: next.flags.filter((f) => f !== 'kai_snack_pending') };
    next = applyStressDelta(next, config, -2);
    notes.push('阿凯留了一袋宵夜零食：「上回谢你喊街坊看收银台。」（压力 -2）');
  }

  let unlockNotice: string | null = null;
  if (cur.stage === 'acquainted') {
    if (isStoreOpportunityReady(next)) {
      const res = tryUnlockArcOpportunity<StoreArcState>({ ...next, storeArc: cur }, {
        npcId: STORE_NPC_ID,
        requiredShifts: 1,
        requiredFavor: STORE_NODE5_FAVOR,
        opportunityFlag: 'kai_opportunity_unlocked',
        opportunityStage: 'opportunity_ready',
        opportunityNotice:
          '【重要机会】阿凯把新货架平面图铺在柜台上：「店面要升级了，咱俩干不干？」打开手机或去青禾商店回应。',
        opportunityNote: (turn) => `第 ${turn} 季：青禾商店打算升级，阿凯问你要不要合伙。`,
        getArc: ensureStoreArc,
        setArc: setStoreArc,
      });
      next = res.state;
      cur = ensureStoreArc(next);
      unlockNotice = res.notice;
    }
  } else if (cur.stage === 'resolved_partner') {
    const q = cur.quartersSinceDecision + 1;
    const high = q >= 2 && getNpcFavorability(next, STORE_NPC_ID) >= STORE_NODE6_FAVOR;
    const dividend =
      cur.partnerExpanded && high ? STORE_PARTNER_DIVIDEND_HIGH : STORE_PARTNER_DIVIDEND;
    next = addCash(next, dividend, true);
    cur = { ...cur, quartersSinceDecision: q, totalEarned: cur.totalEarned + dividend };
    notes.push(`青禾商店合伙分红 +${formatMoney(dividend)}`);
    if (high && !next.flags.includes('kai_ending_neon')) {
      next = { ...next, flags: addArcFlag(next.flags, 'kai_ending_neon') };
      cur = {
        ...cur,
        memoryNotes: pushArcMemory(
          cur.memoryNotes,
          `第 ${next.turn} 季：合伙守店满 2 季——青禾商店的灯牌常亮到夜里十点半。`,
        ),
      };
      notes.push('青禾商店的灯牌常亮到夜里十点半');
    }
  } else if (cur.stage === 'resolved_craft_only') {
    const q = cur.quartersSinceDecision + 1;
    cur = { ...cur, quartersSinceDecision: q };
    const favor = getNpcFavorability(next, STORE_NPC_ID);
    const practiced = (cur.craftSessions ?? 0) >= 2 || next.skills.finance >= 5;
    if (
      q >= 2 &&
      favor >= STORE_NODE6_FAVOR &&
      practiced &&
      !next.flags.includes('kai_ending_ledger')
    ) {
      next = { ...next, flags: addArcFlag(next.flags, 'kai_ending_ledger') };
      cur = {
        ...cur,
        memoryNotes: pushArcMemory(
          cur.memoryNotes,
          `第 ${next.turn} 季：账务顾问满 2 季——那本红蓝账本再没乱过一笔。`,
        ),
      };
      notes.push('那本红蓝账本再没乱过一笔');
    }
  } else if (cur.stage === 'resolved_gray') {
    const q = cur.quartersSinceDecision + 1;
    cur = { ...cur, quartersSinceDecision: q };
    if (!cur.grayCollapsed) {
      if (q === 1) {
        const paper = r.int(STORE_GRAY_PAPER_MIN, STORE_GRAY_PAPER_MAX);
        cur = { ...cur, paperDividendTotal: (cur.paperDividendTotal ?? 0) + paper };
        notes.push(`临期尾货纸面利差 +${formatMoney(paper)}（记账未落袋）`);
      }
      const collapsed = next.stats.heat >= 3 || r.next() < STORE_GRAY_COLLAPSE_CHANCE;
      if (collapsed) {
        const loss = r.int(STORE_GRAY_LOSS_MIN, STORE_GRAY_LOSS_MAX);
        next = addCash(next, -loss);
        next = {
          ...next,
          stats: { ...next.stats, heat: clamp(next.stats.heat + 2, 0, 100) },
          flags: addArcFlag(next.flags, 'kai_gray_collapsed'),
        };
        cur = {
          ...cur,
          grayCollapsed: true,
          memoryNotes: pushArcMemory(
            cur.memoryNotes,
            `第 ${next.turn} 季：临期尾货遭抽检罚款退货，损失 ${formatMoney(loss)}（热度 +2）。`,
          ),
        };
        notes.push(`临期尾货抽检罚款退货：损失 ${formatMoney(loss)}（热度 +2）`);
      }
    }
    if (cur.grayCollapsed && !next.flags.includes('kai_ending_clearance')) {
      next = { ...next, flags: addArcFlag(next.flags, 'kai_ending_clearance') };
      notes.push('清仓告示：货架搬上了人行道');
    }
  } else if (cur.stage === 'resolved_split') {
    const q = cur.quartersSinceDecision + 1;
    cur = { ...cur, quartersSinceDecision: q };
    if (q >= 1 && !next.flags.includes('kai_ending_clearance')) {
      next = { ...next, flags: addArcFlag(next.flags, 'kai_ending_clearance') };
      cur = {
        ...cur,
        memoryNotes: pushArcMemory(
          cur.memoryNotes,
          `第 ${next.turn} 季：切割满 1 季，青禾商店贴出清仓告示。`,
        ),
      };
      notes.push('青禾商店贴出清仓告示');
    }
  }

  next = { ...next, storeArc: cur };
  const note = notes.length > 0 ? `【阿凯】${notes.join('；')}。` : null;
  if (note) {
    const risky = notes.some((n) => n.includes('损失') || n.includes('罚款'));
    next = appendArcLog(next, risky ? 'risk' : 'income', note);
  }
  if (unlockNotice) {
    next = { ...next, storeArc: { ...ensureStoreArc(next), unreadNotice: unlockNotice } };
    return { state: next, notice: unlockNotice };
  }
  return { state: next, notice: note };
}

export function clearStoreUnreadNotice(state: GameState): GameState {
  return clearArcUnreadNotice(state, getRawStoreArc, setStoreArc);
}

export function getStoreArcOverview(
  state: GameState,
  _config: GameConfigBundle,
): StoreArcOverview {
  const arc = ensureStoreArc(state);
  const fav = getNpcFavorability(state, STORE_NPC_ID);
  const tier = getStoreFavorTier(fav);

  const stageMeta: Record<StoreArcStage, { stageLabel: string; npcStatusLabel: string }> = {
    unmet: { stageLabel: '尚未结识', npcStatusLabel: '青禾商店店主' },
    acquainted: { stageLabel: '柜台边的熟人', npcStatusLabel: '青禾商店' },
    opportunity_ready: { stageLabel: '青禾升级待抉择', npcStatusLabel: '等你回话' },
    resolved_partner: { stageLabel: '合伙守店', npcStatusLabel: '便利仓合伙人' },
    resolved_craft_only: { stageLabel: '账务顾问', npcStatusLabel: '对账搭档' },
    resolved_gray: { stageLabel: '尾货冲量', npcStatusLabel: '供货方' },
    resolved_split: { stageLabel: '切割各算各账', npcStatusLabel: '旧识' },
  };

  let unlockHint = '';
  if (arc.stage === 'unmet') {
    unlockHint = '去青禾商店帮阿凯盘点货架，即可结识。';
  } else if (arc.stage === 'acquainted') {
    const steps: string[] = [];
    if (!arc.nodesDone.includes('node2')) steps.push('节点 2 临期尾货群（第 3 季起 · 好感 ≥30）');
    if (!arc.nodesDone.includes('node4')) steps.push('节点 4 前置仓邀约（第 4 季起 · 好感 ≥50 · 完成节点 2）');
    unlockHint = `推进至第 5 季并满足：好感 ${fav}/${STORE_NODE5_FAVOR}、完成节点 4。${steps.length ? `待办：${steps.join('；')}。` : ''}`;
  } else if (arc.stage === 'opportunity_ready') {
    unlockHint = '请在下方或青禾商店回应阿凯的升级邀约（4 种不可逆分支）。';
  } else if (arc.stage === 'resolved_partner') {
    unlockHint = `合伙守店第 ${arc.quartersSinceDecision} 季 · 累计分红 ${formatMoney(arc.totalEarned)}`;
  } else if (arc.stage === 'resolved_craft_only') {
    unlockHint = `账务顾问第 ${arc.quartersSinceDecision} 季 · 对账课/盘点班累计 ${arc.craftSessions ?? 0} 次`;
  } else if (arc.stage === 'resolved_gray') {
    unlockHint = arc.grayCollapsed
      ? `尾货已抽检罚款第 ${arc.quartersSinceDecision} 季 · 纸面利差 ${formatMoney(arc.paperDividendTotal ?? 0)}（未落袋）`
      : `尾货冲量第 ${arc.quartersSinceDecision} 季 · 纸面利差 ${formatMoney(arc.paperDividendTotal ?? 0)}（未落袋）`;
  } else {
    unlockHint = `切割第 ${arc.quartersSinceDecision} 季 · 不再有商店长线邀约`;
  }

  const activeEffects: string[] = [];
  if (arc.stage === 'acquainted' || arc.stage === 'opportunity_ready') {
    activeEffects.push(
      `顶班：每季 1 次（白班 ¥60–¥130 / 夜班 ¥80–¥160，当前${tier === 'low' ? '低' : tier === 'mid' ? '中' : '高'}档）`,
      '好感三档：低 0–29 / 中 30–69 / 高 70–100',
    );
  } else if (arc.stage === 'resolved_partner') {
    activeEffects.push(arc.partnerExpanded ? '合伙分红 每季 ¥300 → 满 2 季后 ¥500' : '合伙分红 每季 ¥300');
  } else if (arc.stage === 'resolved_craft_only') {
    activeEffects.push('每季 1 次对账课（财务 +1、压力 -5、好感 +4）', '每季 1 班盘点班 ¥60–¥160');
  } else if (arc.stage === 'resolved_gray') {
    activeEffects.push(arc.grayCollapsed ? '临期尾货遭抽检罚款' : '纸面利差未落袋（满 1 季判定抽检）');
  }
  if (state.flags.includes('kai_contract_ok')) activeEffects.push('节点 5 合资成本 -¥1,000（合同核过）');
  if (state.flags.includes('chen_branch_contract') || state.flags.includes('chen_branch_keep_agent')) {
    activeEffects.push('陈姐照应：节点 5 合资成本再 -¥1,000');
  }
  if (state.flags.includes('chen_branch_broker')) activeEffects.push('陈姐介绍收房：成本 +¥500');
  if (state.flags.includes('kai_rumor_hard_evidence')) activeEffects.push('老周实锤：抽检判定提前 1 季、节点 6 追回 +¥500');

  const blocked = arc.branch === 'split' || !!arc.grayCollapsed;
  const base = buildNpcArcOverview(state, {
    npcId: STORE_NPC_ID,
    npcTitle: '阿凯 · 青禾商店店主',
    arc,
    stage: arc.stage,
    stageMeta,
    requiredShifts: 1,
    requiredFavor: STORE_NODE5_FAVOR,
    unlockHint,
    totalEarned: arc.totalEarned,
    penaltyCount: arc.grayCollapsed ? 1 : 0,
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
