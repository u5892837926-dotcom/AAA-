import type {
  BakeryArcBranch,
  BakeryArcStage,
  BakeryArcState,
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

/** 许哲：日和面包店主 */
export const BAKERY_NPC_ID = 'bakery_xu';
export const BAKERY_DAYU_NPC_ID = 'old_classmate';
export const BAKERY_WANG_NPC_ID = 'auntie_wang';

export const BAKERY_NODE2_TURN = 3;
export const BAKERY_NODE3_TURN = 3;
export const BAKERY_NODE4_TURN = 4;
export const BAKERY_NODE5_TURN = 5;
export const BAKERY_NODE2_FAVOR = 30;
export const BAKERY_NODE3_FAVOR = 35;
export const BAKERY_NODE4_FAVOR = 50;
export const BAKERY_NODE5_FAVOR = 60;
export const BAKERY_NODE6_FAVOR = 70;
export const BAKERY_NODE6_SPLIT_FAVOR = 40;
export const BAKERY_DAYU_CROSSOVER_FAVOR = 35;

export const BAKERY_MEET_PACK_PAY = 60;
export const BAKERY_MEET_BUY_COST = 25;
export const BAKERY_OEM_BET = 200;
export const BAKERY_OEM_WARNED_BONUS = 4;
export const BAKERY_LOAN_AMOUNT = 500;
export const BAKERY_FOLLOW_INVEST = 1000;
export const BAKERY_PARTNER_COST_MID = 6000;
export const BAKERY_PARTNER_COST_HIGH = 3000;
export const BAKERY_PARTNER_CONTRACT_OFF = 1000;
export const BAKERY_PARTNER_DAYU_OFF = 1000;
export const BAKERY_PARTNER_WANG_OFF = 500;
export const BAKERY_PARTNER_WANG_POACH_EXTRA = 500;
export const BAKERY_PARTNER_FAVOR = 12;
export const BAKERY_CRAFT_FAVOR = 6;
export const BAKERY_CRAFT_COOKING_LEVEL = 3;
export const BAKERY_OEM_COST = 2000;
export const BAKERY_OEM_TOPUP = 1000;
export const BAKERY_OEM_FAVOR = 8;
export const BAKERY_OEM_STRESS = 4;
export const BAKERY_OEM_PAPER_MIN = 500;
export const BAKERY_OEM_PAPER_MAX = 1000;
export const BAKERY_OEM_COLLAPSE_CHANCE = 0.35;
export const BAKERY_OEM_LOSS_MIN = 2000;
export const BAKERY_OEM_LOSS_MAX = 5000;
export const BAKERY_SPLIT_FAVOR = -10;
export const BAKERY_FINALE_EXPAND_COST = 1000;
export const BAKERY_FINALE_RECOVER_MIN = 1000;
export const BAKERY_FINALE_RECOVER_MAX = 2000;
export const BAKERY_FINALE_DAYU_RECOVER_BONUS = 500;
export const BAKERY_FINALE_HELP_STAMINA = 6;
export const BAKERY_FINALE_FAVOR_HELP = 6;
export const BAKERY_FINALE_FAVOR_TOAST = 4;
export const BAKERY_FINALE_FAVOR_DECLINE = 2;
export const BAKERY_FINALE_FAVOR_IGNORE = -2;
export const BAKERY_PARTNER_DIVIDEND = 300;
export const BAKERY_PARTNER_DIVIDEND_HIGH = 500;
export const BAKERY_TEACH_BAKE_FAVOR = 4;
export const BAKERY_TEACH_BAKE_STRESS = -5;

export type BakeryFavorTier = 'low' | 'mid' | 'high';

export function getBakeryFavorTier(favor: number): BakeryFavorTier {
  if (favor <= 29) return 'low';
  if (favor <= 69) return 'mid';
  return 'high';
}

export const BAKERY_EARLY_PAY: Record<BakeryFavorTier, number> = { low: 60, mid: 90, high: 130 };
export const BAKERY_RUSH_PAY: Record<BakeryFavorTier, number> = { low: 80, mid: 120, high: 160 };
export const BAKERY_RUSH_SKILL_LEVEL = 3;
export const BAKERY_RUSH_SKILL_BONUS = 10;
export const BAKERY_RUSH_PAY_CAP = 160;
export const BAKERY_TEACH_PAY: Record<BakeryFavorTier, number> = { low: 60, mid: 110, high: 160 };

export function getBakeryEarlyPay(state: GameState): number {
  return BAKERY_EARLY_PAY[getBakeryFavorTier(getNpcFavorability(state, BAKERY_NPC_ID))];
}

export function getBakeryRushPay(state: GameState): number {
  const base = BAKERY_RUSH_PAY[getBakeryFavorTier(getNpcFavorability(state, BAKERY_NPC_ID))];
  const bonus = state.skills.cooking >= BAKERY_RUSH_SKILL_LEVEL ? BAKERY_RUSH_SKILL_BONUS : 0;
  return Math.min(BAKERY_RUSH_PAY_CAP, base + bonus);
}

export function getBakeryTeachPay(state: GameState): number {
  return BAKERY_TEACH_PAY[getBakeryFavorTier(getNpcFavorability(state, BAKERY_NPC_ID))];
}

export function hasBakeryDayuBacking(state: GameState): boolean {
  return (
    getNpcFavorability(state, BAKERY_DAYU_NPC_ID) >= BAKERY_DAYU_CROSSOVER_FAVOR ||
    state.flags.includes('dayu_partner') ||
    state.flags.includes('dayu_craft_only')
  );
}

export function getBakeryPartnerCost(state: GameState): number {
  const tier = getBakeryFavorTier(getNpcFavorability(state, BAKERY_NPC_ID));
  let cost = tier === 'high' ? BAKERY_PARTNER_COST_HIGH : BAKERY_PARTNER_COST_MID;
  if (state.flags.includes('xu_contract_ok')) cost -= BAKERY_PARTNER_CONTRACT_OFF;
  if (state.flags.includes('dayu_partner') || state.flags.includes('dayu_craft_only')) {
    cost -= BAKERY_PARTNER_DAYU_OFF;
  }
  if (state.flags.includes('wang_branch_partner')) cost -= BAKERY_PARTNER_WANG_OFF;
  if (state.flags.includes('wang_branch_poach')) cost += BAKERY_PARTNER_WANG_POACH_EXTRA;
  return Math.max(0, cost);
}

export function getBakeryOemCost(state: GameState): number {
  return state.flags.includes('xu_followed_in') ? BAKERY_OEM_TOPUP : BAKERY_OEM_COST;
}

export type BakeryInteractionId =
  | 'xu_meet_pack'
  | 'xu_meet_dough'
  | 'xu_meet_buy'
  | 'xu_node2_check'
  | 'xu_node2_warn'
  | 'xu_node2_bet'
  | 'xu_cover_early'
  | 'xu_cover_rush'
  | 'xu_cover_neighbor'
  | 'xu_node4_contract'
  | 'xu_node4_loan'
  | 'xu_node4_rumor'
  | 'xu_node4_follow'
  | 'xu_finale_a_expand'
  | 'xu_finale_a_hold'
  | 'xu_finale_b_accept'
  | 'xu_finale_b_decline'
  | 'xu_finale_c_help'
  | 'xu_finale_c_ignore'
  | 'xu_finale_d_toast'
  | 'xu_finale_d_cold'
  | 'xu_teach_bake'
  | 'xu_teach_class';

export interface BakeryArcResult {
  ok: boolean;
  message: string;
  state: GameState;
}

export interface BakeryArcOverview extends NpcArcOverview<BakeryArcStage, BakeryArcBranch> {
  totalEarned: number;
  paperDividendTotal: number;
  craftSessions: number;
}

const getRawBakeryArc = (state: GameState): BakeryArcState | undefined => state.bakeryArc;
const setBakeryArc = (state: GameState, bakeryArc: BakeryArcState): GameState => ({
  ...state,
  bakeryArc,
});

export function ensureBakeryArc(state: GameState): BakeryArcState {
  const existing = state.bakeryArc;
  const base = normalizeArcBase<BakeryArcBranch>(existing, 'unmet');
  return {
    ...base,
    stage: (base.stage as BakeryArcStage) ?? 'unmet',
    totalEarned: existing?.totalEarned ?? 0,
    nodesDone: Array.isArray(existing?.nodesDone) ? existing.nodesDone : [],
    partnerExpanded: existing?.partnerExpanded ?? false,
    oemCollapsed: existing?.oemCollapsed ?? false,
    paperDividendTotal: existing?.paperDividendTotal ?? 0,
    finaleChoice: existing?.finaleChoice,
    craftSessions: existing?.craftSessions ?? 0,
  };
}

export function isBakeryNode2Available(state: GameState): boolean {
  const arc = ensureBakeryArc(state);
  if (arc.stage !== 'acquainted' || arc.nodesDone.includes('node2')) return false;
  if (!arc.nodesDone.includes('node1')) return false;
  return (
    state.turn >= BAKERY_NODE2_TURN &&
    getNpcFavorability(state, BAKERY_NPC_ID) >= BAKERY_NODE2_FAVOR
  );
}

export function isBakeryCoverAvailable(state: GameState): boolean {
  const arc = ensureBakeryArc(state);
  if (arc.stage !== 'acquainted' && arc.stage !== 'opportunity_ready') return false;
  if (state.turn < BAKERY_NODE3_TURN) return false;
  if (getNpcFavorability(state, BAKERY_NPC_ID) < BAKERY_NODE3_FAVOR) return false;
  return (state.npcVisitedTurns?.xu_cover ?? -1) !== state.turn;
}

export function isBakeryNode4Available(state: GameState): boolean {
  const arc = ensureBakeryArc(state);
  if (arc.stage !== 'acquainted' || arc.nodesDone.includes('node4')) return false;
  if (!arc.nodesDone.includes('node2')) return false;
  return (
    state.turn >= BAKERY_NODE4_TURN &&
    getNpcFavorability(state, BAKERY_NPC_ID) >= BAKERY_NODE4_FAVOR
  );
}

export function isBakeryOpportunityReady(state: GameState): boolean {
  const arc = ensureBakeryArc(state);
  if (arc.stage !== 'acquainted') return false;
  return (
    arc.nodesDone.includes('node4') &&
    state.turn >= BAKERY_NODE5_TURN &&
    getNpcFavorability(state, BAKERY_NPC_ID) >= BAKERY_NODE5_FAVOR
  );
}

export function isBakeryFinaleAvailable(state: GameState): boolean {
  const arc = ensureBakeryArc(state);
  if (!arc.stage.startsWith('resolved_') || arc.nodesDone.includes('node6')) return false;
  if (arc.quartersSinceDecision < 1) return false;
  const fav = getNpcFavorability(state, BAKERY_NPC_ID);
  if (arc.branch === 'split') return fav >= BAKERY_NODE6_SPLIT_FAVOR;
  if (arc.branch === 'oem' && !arc.oemCollapsed) return false;
  return fav >= BAKERY_NODE6_FAVOR;
}

export function isBakeryCraftTeachingUnlocked(state: GameState): boolean {
  const arc = ensureBakeryArc(state);
  return (
    arc.stage === 'resolved_craft_only' &&
    arc.nodesDone.includes('node6') &&
    arc.finaleChoice === 'a'
  );
}

function markNode(arc: BakeryArcState, key: string): BakeryArcState {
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

export function interactWithBakery(
  state: GameState,
  config: GameConfigBundle,
  actionId: BakeryInteractionId,
  rng?: Rng,
): BakeryArcResult {
  const arc = ensureBakeryArc(state);
  const r = rng ?? getRngFromState(state);
  const visited = state.npcVisitedTurns ?? {};
  const fav = getNpcFavorability(state, BAKERY_NPC_ID);

  // ── 节点 1 · 清晨出炉 ────────────────────────────────────────────
  if (
    actionId === 'xu_meet_pack' ||
    actionId === 'xu_meet_dough' ||
    actionId === 'xu_meet_buy'
  ) {
    if (arc.stage !== 'unmet') {
      return { ok: false, message: '已经和许师傅打过照面了。', state };
    }
    let next = state;
    let delta = 0;
    let notice = '';
    let pay = 0;
    if (actionId === 'xu_meet_pack') {
      if (state.stats.stamina < 6) return { ok: false, message: '体力不足', state };
      next = addCash(spend(state, config, { actionId, stamina: 6 }), BAKERY_MEET_PACK_PAY, true);
      pay = BAKERY_MEET_PACK_PAY;
      delta = 5;
      notice = `帮许师傅装完第一炉吐司袋，他递来 ${formatMoney(pay)}：「烫手，你手脚利索。」`;
    } else if (actionId === 'xu_meet_dough') {
      if (state.stats.stamina < 4) return { ok: false, message: '体力不足', state };
      next = applyStressDelta(spend(state, config, { actionId, stamina: 4 }), config, -2);
      delta = 6;
      notice = '帮许哲搬了两袋高筋面粉、看着发酵箱。麦香扑面而来，心也静了下来。';
    } else {
      if (state.cash < BAKERY_MEET_BUY_COST) {
        return { ok: false, message: `买碱水结需 ${formatMoney(BAKERY_MEET_BUY_COST)}`, state };
      }
      next = addCash(spend(state, config, { actionId }), -BAKERY_MEET_BUY_COST);
      next = {
        ...next,
        stats: { ...next.stats, stamina: clamp(next.stats.stamina + 6, 0, next.stats.staminaMax) },
      };
      next = applyStressDelta(next, config, -2);
      delta = 4;
      notice = `花 ${formatMoney(BAKERY_MEET_BUY_COST)} 买了个刚出炉的碱水结，咬下去有嚼劲。`;
    }
    next = setArcNpcFavor(next, BAKERY_NPC_ID, fav + delta);
    next = {
      ...next,
      flags: addArcFlag(next.flags, 'xu_met'),
      bakeryArc: {
        ...markNode(arc, 'node1'),
        stage: 'acquainted',
        metTurn: state.turn,
        totalEarned: arc.totalEarned + pay,
        unreadNotice: `第 ${state.turn} 季：认识了日和面包的许哲。「清晨六点半头一炉，顺路过来尝口热的。」`,
        memoryNotes: pushArcMemory(arc.memoryNotes, `第 ${state.turn} 季：${notice}`),
      },
    };
    next = appendArcLog(next, pay > 0 ? 'income' : 'event', `【清晨出炉】${notice}（许哲好感 ${signed(delta)}）`);
    return { ok: true, message: `${notice} · 许哲好感 ${signed(delta)}`, state: next };
  }

  // ── 节点 2 · 网红预制烘焙代工单 ──────────────────────────────────
  if (
    actionId === 'xu_node2_check' ||
    actionId === 'xu_node2_warn' ||
    actionId === 'xu_node2_bet'
  ) {
    if (!isBakeryNode2Available(state)) {
      return { ok: false, message: '后厨眼下没有代工单消息（第 3 季起、好感 ≥30、已结识许哲）。', state };
    }
    let next = state;
    let delta = 0;
    let flag = '';
    let notice = '';
    let kind: 'event' | 'info' = 'event';
    if (actionId === 'xu_node2_check') {
      if (state.stats.stamina < 4) return { ok: false, message: '体力不足', state };
      next = applyStressDelta(spend(state, config, { actionId, stamina: 4 }), config, 2);
      delta = 4;
      flag = 'xu_oem_checked';
      notice = '陪许哲把网红预制烘焙代工合同看了一遍：「保质期和退货损耗全压后厨，账期拖三个月。」';
    } else if (actionId === 'xu_node2_warn') {
      next = applyStressDelta(spend(state, config, { actionId }), config, -1);
      delta = -3;
      flag = 'xu_oem_warned';
      kind = 'info';
      notice = '你直说：「贴牌预制把老面口碑做坏了，别接。」许哲拍拍面粉，没接话。';
    } else {
      if (state.cash < BAKERY_OEM_BET) {
        return { ok: false, message: `试烤样品需 ${formatMoney(BAKERY_OEM_BET)}`, state };
      }
      next = addCash(spend(state, config, { actionId }), -BAKERY_OEM_BET);
      delta = 6;
      flag = 'xu_oem_smallbet';
      notice = `凑了 ${formatMoney(BAKERY_OEM_BET)} 帮试烤一炉样品，看看对面结款爽不爽快。`;
    }
    next = setArcNpcFavor(next, BAKERY_NPC_ID, fav + delta);
    next = {
      ...next,
      flags: addArcFlag(next.flags, flag),
      bakeryArc: {
        ...markNode(arc, 'node2'),
        memoryNotes: pushArcMemory(arc.memoryNotes, `第 ${state.turn} 季：${notice}`),
      },
    };
    next = appendArcLog(next, kind, `【预制代工单】${notice}（许哲好感 ${signed(delta)}）`);
    return { ok: true, message: `${notice} · 许哲好感 ${signed(delta)}`, state: next };
  }

  // ── 节点 3 · 后厨顶班 ────────────────────────────────────────────
  if (
    actionId === 'xu_cover_early' ||
    actionId === 'xu_cover_rush' ||
    actionId === 'xu_cover_neighbor'
  ) {
    if (!isBakeryCoverAvailable(state)) {
      if ((visited.xu_cover ?? -1) === state.turn) {
        return { ok: false, message: '本季已经替许师傅顶过后厨班了。', state };
      }
      return { ok: false, message: '日和面包眼下没有空班（第 3 季起、好感 ≥35）。', state };
    }
    if (actionId === 'xu_cover_neighbor') {
      const neighbor = r.next() < 0.5 ? 'neighbor_mei' : 'neighbor_ma';
      const neighborName = neighbor === 'neighbor_mei' ? '周姨' : '马叔';
      let next = spend(state, config, { actionId });
      next = setArcNpcFavor(next, BAKERY_NPC_ID, fav + 2);
      next = setArcNpcFavor(next, neighbor, getNpcFavorability(next, neighbor) + 1);
      next = {
        ...next,
        flags: addArcFlag(next.flags, 'xu_bread_pending'),
        npcVisitedTurns: { ...visited, xu_cover: state.turn },
        bakeryArc: {
          ...arc,
          memoryNotes: pushArcMemory(
            arc.memoryNotes,
            `第 ${state.turn} 季：帮许哲喊了${neighborName}照看柜台（许哲好感 +2，${neighborName}好感 +1）。`,
          ),
        },
      };
      next = appendArcLog(
        next,
        'info',
        `【后厨顶班 · 找街坊】请了${neighborName}照看柜台；许哲好感 +2，${neighborName}好感 +1。下一季许哲会留一条热吐司。`,
      );
      return {
        ok: true,
        message: `请了${neighborName}看柜台：许哲好感 +2 · ${neighborName}好感 +1 · 下一季留热吐司`,
        state: next,
      };
    }
    const early = actionId === 'xu_cover_early';
    if (state.stats.energy < 1) return { ok: false, message: '精力不足', state };
    const pay = early ? getBakeryEarlyPay(state) : getBakeryRushPay(state);
    const favorGain = early ? 4 : 6;
    let next = spend(state, config, { actionId, energy: 1, stamina: early ? 8 : 10 });
    next = applyStressDelta(next, config, early ? 2 : 3);
    next = addCash(next, pay, true);
    next = setArcNpcFavor(next, BAKERY_NPC_ID, fav + favorGain);
    next = {
      ...next,
      npcVisitedTurns: { ...visited, xu_cover: state.turn },
      partTimeIncomeThisTurn: (next.partTimeIncomeThisTurn ?? 0) + pay,
      bakeryArc: {
        ...arc,
        totalEarned: arc.totalEarned + pay,
        memoryNotes: pushArcMemory(
          arc.memoryNotes,
          `第 ${state.turn} 季：替许哲顶${early ? '揉面早班' : '晚高峰打包班'}（班次费 ${formatMoney(pay)}，许哲好感 +${favorGain}）。`,
        ),
      },
    };
    const label = early ? '揉面早班' : '晚高峰打包班';
    next = appendArcLog(
      next,
      'income',
      `【后厨顶班 · ${label}】班次费 +${formatMoney(pay)}，许哲好感 +${favorGain}。`,
    );
    return {
      ok: true,
      message: `替许哲顶${label}：+${formatMoney(pay)} · 精力 -1 · 体力 -${early ? 8 : 10} · 压力 +${early ? 2 : 3} · 许哲好感 +${favorGain}`,
      state: next,
    };
  }

  // ── 节点 4 · 中央厨房设备分期 ────────────────────────────────────
  if (
    actionId === 'xu_node4_contract' ||
    actionId === 'xu_node4_loan' ||
    actionId === 'xu_node4_rumor' ||
    actionId === 'xu_node4_follow'
  ) {
    if (!isBakeryNode4Available(state)) {
      return { ok: false, message: '设备分期合同还没送到后厨（第 4 季起、好感 ≥50、完成节点 2）。', state };
    }
    let next = state;
    let delta = 0;
    let flag = '';
    let notice = '';
    if (actionId === 'xu_node4_contract') {
      if (state.stats.stamina < 6) return { ok: false, message: '体力不足', state };
      next = applyStressDelta(spend(state, config, { actionId, stamina: 6 }), config, 1);
      delta = 8;
      flag = 'xu_contract_ok';
      notice = '逐条算完设备分期与原料绑定账：前半年看似低息，后面违约金比烤箱还贵。';
    } else if (actionId === 'xu_node4_loan') {
      if (state.cash < BAKERY_LOAN_AMOUNT) {
        return { ok: false, message: `修旧烤箱需 ${formatMoney(BAKERY_LOAN_AMOUNT)}`, state };
      }
      next = applyStressDelta(spend(state, config, { actionId }), config, -2);
      next = addCash(next, -BAKERY_LOAN_AMOUNT);
      delta = 5;
      flag = 'xu_stay_loan';
      notice = `借了许哲 ${formatMoney(BAKERY_LOAN_AMOUNT)} 修旧烤箱，劝他守住老面招牌。`;
    } else if (actionId === 'xu_node4_rumor') {
      next = spend(state, config, { actionId });
      delta = 3;
      flag = 'xu_rumor_told';
      notice = '你把网红烘焙代工跑路的风声告诉了许哲。';
    } else {
      if (state.cash < BAKERY_FOLLOW_INVEST) {
        return { ok: false, message: `订新烤炉需 ${formatMoney(BAKERY_FOLLOW_INVEST)}`, state };
      }
      next = applyStressDelta(spend(state, config, { actionId }), config, 5);
      next = addCash(next, -BAKERY_FOLLOW_INVEST);
      delta = 10;
      flag = 'xu_followed_in';
      notice = `跟投了 ${formatMoney(BAKERY_FOLLOW_INVEST)} 订新烤炉，一起赌这单代工。`;
    }
    let hardEvidence = false;
    if (actionId === 'xu_node4_rumor' && hasBakeryDayuBacking(state)) {
      hardEvidence = true;
      notice +=
        ' 大宇端着咖啡过来补了句实锤：「许师傅烤的碱水结比连锁店强多了，我吧台配餐全从他那拿——对面代工已经拖欠两家货款了。」（拿到实锤）';
    }
    const warnedBonus =
      actionId !== 'xu_node4_follow' && state.flags.includes('xu_oem_warned')
        ? BAKERY_OEM_WARNED_BONUS
        : 0;
    const totalDelta = delta + warnedBonus;
    next = setArcNpcFavor(next, BAKERY_NPC_ID, fav + totalDelta);
    next = {
      ...next,
      flags: hardEvidence
        ? addArcFlag(addArcFlag(next.flags, flag), 'xu_rumor_hard_evidence')
        : addArcFlag(next.flags, flag),
      bakeryArc: {
        ...markNode(arc, 'node4'),
        memoryNotes: pushArcMemory(
          arc.memoryNotes,
          `第 ${state.turn} 季：${notice}${warnedBonus ? ' 许哲：「上回你说得对。」（额外好感 +4）' : ''}`,
        ),
      },
    };
    next = appendArcLog(
      next,
      'event',
      `【设备分期】${notice}（许哲好感 ${signed(totalDelta)}${warnedBonus ? '，含“上回你说得对” +4' : ''}）`,
    );
    return {
      ok: true,
      message: `${notice}${warnedBonus ? ' 许哲：「上回你说得对。」' : ''} · 许哲好感 ${signed(totalDelta)}`,
      state: next,
    };
  }

  // ── 节点 6 · 半年后收束 ──────────────────────────────────────────
  if (actionId.startsWith('xu_finale_')) {
    if (!isBakeryFinaleAvailable(state)) {
      return { ok: false, message: '收束时机还没到（节点 5 后满 1 季、好感达标）。', state };
    }
    const expected: Record<string, BakeryArcBranch> = {
      xu_finale_a_expand: 'partner',
      xu_finale_a_hold: 'partner',
      xu_finale_b_accept: 'craft_only',
      xu_finale_b_decline: 'craft_only',
      xu_finale_c_help: 'oem',
      xu_finale_c_ignore: 'oem',
      xu_finale_d_toast: 'split',
      xu_finale_d_cold: 'split',
    };
    if (expected[actionId] !== arc.branch) {
      return { ok: false, message: '这不是你和许师傅眼下要走的那条路。', state };
    }
    let next = state;
    let notice = '';
    let kind: 'event' | 'risk' | 'info' = 'event';
    let favorDelta = 0;
    const endingFlags: string[] = [];

    if (actionId === 'xu_finale_a_expand') {
      if (state.cash < BAKERY_FINALE_EXPAND_COST) {
        return { ok: false, message: `扩建窑炉窗需 ${formatMoney(BAKERY_FINALE_EXPAND_COST)}`, state };
      }
      next = addCash(next, -BAKERY_FINALE_EXPAND_COST);
      notice = `追加 ${formatMoney(BAKERY_FINALE_EXPAND_COST)} 给日和面包添了出炉橱窗。每季分红 ¥300 → 满 2 季后 ¥500。`;
      endingFlags.push('xu_ending_oven');
    } else if (actionId === 'xu_finale_a_hold') {
      notice = '守住一只双层窑炉、一口老面缸。每季分红 ¥300，晨炉常暖。';
      endingFlags.push('xu_ending_oven');
    } else if (actionId === 'xu_finale_b_accept') {
      notice = '收下许哲分给你的半罐老面种。往后每季回后厨上一堂烘焙课，再带一班学徒。';
      endingFlags.push('xu_ending_starter');
    } else if (actionId === 'xu_finale_b_decline') {
      favorDelta = BAKERY_FINALE_FAVOR_DECLINE;
      kind = 'info';
      notice = '婉拒了，只当早起买面包的熟客。';
    } else if (actionId === 'xu_finale_c_help') {
      if (state.stats.stamina < BAKERY_FINALE_HELP_STAMINA) {
        return { ok: false, message: '体力不足', state };
      }
      const base = r.int(BAKERY_FINALE_RECOVER_MIN, BAKERY_FINALE_RECOVER_MAX);
      const dayuBonus = hasBakeryDayuBacking(state) ? BAKERY_FINALE_DAYU_RECOVER_BONUS : 0;
      const recover = base + dayuBonus;
      next = {
        ...next,
        stats: {
          ...next.stats,
          stamina: clamp(next.stats.stamina - BAKERY_FINALE_HELP_STAMINA, 0, next.stats.staminaMax),
        },
      };
      next = addCash(next, recover);
      favorDelta = BAKERY_FINALE_FAVOR_HELP;
      notice = `陪许哲清理代工烂尾账、追讨尾款，追回 ${formatMoney(recover)}${dayuBonus ? `（大宇证词多追回 ${formatMoney(dayuBonus)}）` : ''}。烤盘冷了下来。`;
      endingFlags.push('xu_ending_flour');
    } else if (actionId === 'xu_finale_c_ignore') {
      favorDelta = BAKERY_FINALE_FAVOR_IGNORE;
      kind = 'risk';
      notice = '你没掺和。许哲一个人洗净了所有烤盘，熄了发酵箱的灯。';
      endingFlags.push('xu_ending_flour');
    } else if (actionId === 'xu_finale_d_toast') {
      favorDelta = BAKERY_FINALE_FAVOR_TOAST;
      notice = '你买走最后一袋切片吐司，说声保重。许哲点了点头。';
      endingFlags.push('xu_ending_flour');
    } else {
      favorDelta = BAKERY_FINALE_FAVOR_IGNORE;
      kind = 'risk';
      notice = '你走过了门口没停。第二天日和面包的烤炉再没点亮。';
      endingFlags.push('xu_ending_flour');
    }

    next = setArcNpcFavor(next, BAKERY_NPC_ID, fav + favorDelta);
    let flags = next.flags;
    for (const f of endingFlags) flags = addArcFlag(flags, f);
    const finaleChoice: 'a' | 'b' =
      actionId === 'xu_finale_a_expand' ||
      actionId === 'xu_finale_a_hold' ||
      actionId === 'xu_finale_b_accept'
        ? 'a'
        : 'b';
    next = {
      ...next,
      flags,
      bakeryArc: {
        ...markNode(arc, 'node6'),
        finaleChoice,
        partnerExpanded: actionId === 'xu_finale_a_expand' ? true : arc.partnerExpanded,
        memoryNotes: pushArcMemory(
          arc.memoryNotes,
          `第 ${state.turn} 季：${notice}${favorDelta ? `（许哲好感 ${signed(favorDelta)}）` : ''}`,
        ),
      },
    };
    next = appendArcLog(
      next,
      kind,
      `【面包房收束】${notice}${favorDelta ? `（许哲好感 ${signed(favorDelta)}）` : ''}`,
    );
    return {
      ok: true,
      message: `${notice}${favorDelta ? ` · 许哲好感 ${signed(favorDelta)}` : ''}`,
      state: next,
    };
  }

  // ── 分支 b 收下后：每季 1 次烘焙课 / 1 班带徒班 ──────────────────
  if (actionId === 'xu_teach_bake' || actionId === 'xu_teach_class') {
    if (!isBakeryCraftTeachingUnlocked(state)) {
      return { ok: false, message: '收下那半罐老面种之后，才谈得上每季回后厨上课。', state };
    }
    if ((visited[actionId] ?? -1) === state.turn) {
      return {
        ok: false,
        message: actionId === 'xu_teach_bake' ? '本季已经上过烘焙课了。' : '本季已经带过烘焙带徒班了。',
        state,
      };
    }
    if (actionId === 'xu_teach_bake') {
      const max = config.skills.find((s) => s.id === 'cooking')?.maxLevel ?? 10;
      let next = applyStressDelta(state, config, BAKERY_TEACH_BAKE_STRESS);
      next = advanceClockForAction(next, actionId, undefined, config.clock);
      next = {
        ...next,
        skills: { ...next.skills, cooking: Math.min(max, state.skills.cooking + 1) },
        npcVisitedTurns: { ...visited, [actionId]: state.turn },
      };
      next = setArcNpcFavor(next, BAKERY_NPC_ID, fav + BAKERY_TEACH_BAKE_FAVOR);
      next = {
        ...next,
        bakeryArc: {
          ...arc,
          craftSessions: (arc.craftSessions ?? 0) + 1,
          memoryNotes: pushArcMemory(
            arc.memoryNotes,
            `第 ${state.turn} 季：在日和面包上了一堂烘焙课（厨艺 +1、压力 -5、许哲好感 +4）。`,
          ),
        },
      };
      next = appendArcLog(
        next,
        'info',
        '【烘焙课】在日和面包上了一堂烘焙课：厨艺 +1、压力 -5、许哲好感 +4。',
      );
      return {
        ok: true,
        message: `烘焙课：厨艺 +1 · 压力 -5 · 许哲好感 +${BAKERY_TEACH_BAKE_FAVOR}`,
        state: next,
      };
    }
    if (state.stats.energy < 1) return { ok: false, message: '精力不足', state };
    const pay = getBakeryTeachPay(state);
    let next = spend(state, config, { actionId, energy: 1, stamina: 8 });
    next = applyStressDelta(next, config, 2);
    next = addCash(next, pay, true);
    next = {
      ...next,
      npcVisitedTurns: { ...visited, [actionId]: state.turn },
      partTimeIncomeThisTurn: (next.partTimeIncomeThisTurn ?? 0) + pay,
      bakeryArc: {
        ...arc,
        totalEarned: arc.totalEarned + pay,
        craftSessions: (arc.craftSessions ?? 0) + 1,
        memoryNotes: pushArcMemory(
          arc.memoryNotes,
          `第 ${state.turn} 季：在日和面包带了一班烘焙学徒（班次费 ${formatMoney(pay)}）。`,
        ),
      },
    };
    next = appendArcLog(next, 'income', `【烘焙带徒班】带了一班学徒：班次费 +${formatMoney(pay)}。`);
    return {
      ok: true,
      message: `烘焙带徒班：+${formatMoney(pay)} · 精力 -1 · 体力 -8 · 压力 +2`,
      state: next,
    };
  }

  return { ok: false, message: '未知互动', state };
}

export function sendGiftToBakeryViaPhone(
  state: GameState,
  config: GameConfigBundle,
): BakeryArcResult {
  return sendArcPhoneGift<BakeryArcState>(state, config, {
    npcId: BAKERY_NPC_ID,
    blockedMessage: '日和面包已经熄灯了，消息发不过去。',
    isBlocked: (arc) => arc.branch === 'split' || !!arc.oemCollapsed,
    note: (turn, giftLabel) =>
      `第 ${turn} 季：通过手机给许哲送去${giftLabel}，他回道「明早给你留个刚出炉的碱水结」。`,
    getArc: ensureBakeryArc,
    setArc: setBakeryArc,
  });
}

export function chooseBakeryOpportunityBranch(
  state: GameState,
  config: GameConfigBundle,
  branch: BakeryArcBranch,
  rng?: Rng,
): BakeryArcResult {
  const arc = ensureBakeryArc(state);
  if (arc.stage !== 'opportunity_ready') {
    return { ok: false, message: '当前没有待回应的日和面包窑炉合伙邀约。', state };
  }
  const r = rng ?? getRngFromState(state);
  const curFav = getNpcFavorability(state, BAKERY_NPC_ID);
  const decided = {
    decisionTurn: state.turn,
    quartersSinceDecision: 0,
    followupMilestoneDone: false,
  };

  if (branch === 'partner') {
    const cost = getBakeryPartnerCost(state);
    if (state.cash < cost) {
      return { ok: false, message: `合资换窑炉资金不足（需 ${formatMoney(cost)}）`, state };
    }
    const notice = `【合伙守店】你出 ${formatMoney(cost)} 和许哲换了双层窑炉守老面招牌：每季分红 ¥300（满 2 季且好感 ≥70 后 ¥500）；许哲好感 +12。`;
    const note = `第 ${state.turn} 季：出 ${formatMoney(cost)} 与许哲合资升级日和面包窑炉。`;
    let next = setArcNpcFavor(state, BAKERY_NPC_ID, curFav + BAKERY_PARTNER_FAVOR);
    next = {
      ...addCash(next, -cost),
      flags: addArcFlag(addArcFlag(next.flags, 'xu_partner'), 'xu_branch_partner'),
      bakeryArc: {
        ...markNode(arc, 'node5'),
        ...decided,
        stage: 'resolved_partner',
        branch: 'partner',
        unreadNotice: notice,
        memoryNotes: pushArcMemory(arc.memoryNotes, note),
      },
    };
    next = appendArcLog(next, 'event', `【老面招牌与扩张 · 合资守店】${note}`);
    return { ok: true, message: notice, state: next };
  }

  if (branch === 'craft_only') {
    const max = config.skills.find((s) => s.id === 'cooking')?.maxLevel ?? 10;
    const skillUp = state.skills.cooking >= BAKERY_CRAFT_COOKING_LEVEL;
    const notice = `【只学手艺】不投钱，只学老面烘焙：许哲好感 +6${skillUp ? '；厨艺 ≥3 再 +1' : ''}。节点 6 收下老面种后每季 1 次烘焙课 + 带徒班。`;
    const note = `第 ${state.turn} 季：不投钱，只跟许哲学老面烘焙（好感 +6）。`;
    let next = setArcNpcFavor(state, BAKERY_NPC_ID, curFav + BAKERY_CRAFT_FAVOR);
    next = {
      ...next,
      skills: skillUp
        ? { ...next.skills, cooking: Math.min(max, next.skills.cooking + 1) }
        : next.skills,
      flags: addArcFlag(addArcFlag(next.flags, 'xu_craft_only'), 'xu_branch_craft_only'),
      bakeryArc: {
        ...markNode(arc, 'node5'),
        ...decided,
        stage: 'resolved_craft_only',
        branch: 'craft_only',
        unreadNotice: notice,
        memoryNotes: pushArcMemory(arc.memoryNotes, note),
      },
    };
    next = appendArcLog(next, 'event', `【老面招牌与扩张 · 只学手艺】${note}`);
    return { ok: true, message: notice, state: next };
  }

  if (branch === 'oem') {
    const cost = getBakeryOemCost(state);
    if (state.cash < cost) {
      return { ok: false, message: `签预制代工资金不足（需 ${formatMoney(cost)}）`, state };
    }
    const followedIn = state.flags.includes('xu_followed_in');
    let next = applyStressDelta(state, config, BAKERY_OEM_STRESS);
    next = addCash(next, -cost);
    next = setArcNpcFavor(next, BAKERY_NPC_ID, curFav + BAKERY_OEM_FAVOR);
    let notice = `【预制代工】${followedIn ? `再补 ${formatMoney(cost)}（此前已跟投 ¥1,000）` : `签下代工投入 ${formatMoney(cost)}`}；许哲好感 +8、压力 +4。第 1 季有纸面账款 +¥500–1,000（未落袋）；满 1 季热度 ≥3 或随机 <0.35 → 烂尾赔付损失 ¥2,000–5,000、热度 +2。`;
    let note = `第 ${state.turn} 季：跟着许哲签了预制烘焙代工单（投入 ${formatMoney(cost)}）。`;
    let collapsed = false;
    let flags = addArcFlag(addArcFlag(next.flags, 'xu_oem'), 'xu_branch_oem');
    if (hasBakeryDayuBacking(state)) {
      collapsed = true;
      const loss = r.int(BAKERY_OEM_LOSS_MIN, BAKERY_OEM_LOSS_MAX);
      next = addCash(next, -loss);
      next = { ...next, stats: { ...next.stats, heat: clamp(next.stats.heat + 2, 0, 100) } };
      notice += ` 大宇的实锤让烂尾判定提前 1 季当场落定：损失 ${formatMoney(loss)}、热度 +2。`;
      note += `大宇实锤让判定提前 1 季落定：损失 ${formatMoney(loss)}（热度 +2）。`;
      flags = addArcFlag(flags, 'xu_oem_collapsed');
    }
    next = {
      ...next,
      flags,
      bakeryArc: {
        ...markNode(arc, 'node5'),
        ...decided,
        stage: 'resolved_oem',
        branch: 'oem',
        oemCollapsed: collapsed,
        unreadNotice: notice,
        memoryNotes: pushArcMemory(arc.memoryNotes, note),
      },
    };
    next = appendArcLog(next, 'event', `【老面招牌与扩张 · 预制代工】${note}`);
    return { ok: true, message: notice, state: next };
  }

  const notice = '【切割各干各的】「这单我不跟着冒风险。」许哲点点头，好感 -10、压力 -2。';
  const note = `第 ${state.turn} 季：拒绝跟着许哲签代工单，各自过日子。`;
  let next = applyStressDelta(state, config, -2);
  next = setArcNpcFavor(next, BAKERY_NPC_ID, curFav + BAKERY_SPLIT_FAVOR);
  next = {
    ...next,
    flags: addArcFlag(addArcFlag(next.flags, 'xu_split'), 'xu_branch_split'),
    bakeryArc: {
      ...markNode(arc, 'node5'),
      ...decided,
      stage: 'resolved_split',
      branch: 'split',
      unreadNotice: notice,
      memoryNotes: pushArcMemory(arc.memoryNotes, note),
    },
  };
  next = appendArcLog(next, 'risk', `【老面招牌与扩张 · 切割】${note}`);
  return { ok: true, message: notice, state: next };
}

export function evaluateBakeryArcOnQuarterAdvance(
  state: GameState,
  config: GameConfigBundle,
  rng?: Rng,
): { state: GameState; notice: string | null } {
  const arc = ensureBakeryArc(state);
  if (arc.stage === 'unmet') return { state, notice: null };
  const r = rng ?? getRngFromState(state);
  const notes: string[] = [];
  let next = state;
  let cur = arc;

  if (next.flags.includes('xu_bread_pending')) {
    next = { ...next, flags: next.flags.filter((f) => f !== 'xu_bread_pending') };
    next = applyStressDelta(next, config, -2);
    notes.push('许哲留了一条刚出炉的热吐司：「上回谢你喊街坊看柜台。」（压力 -2）');
  }

  let unlockNotice: string | null = null;
  if (cur.stage === 'acquainted') {
    if (isBakeryOpportunityReady(next)) {
      const res = tryUnlockArcOpportunity<BakeryArcState>({ ...next, bakeryArc: cur }, {
        npcId: BAKERY_NPC_ID,
        requiredShifts: 1,
        requiredFavor: BAKERY_NODE5_FAVOR,
        opportunityFlag: 'xu_opportunity_unlocked',
        opportunityStage: 'opportunity_ready',
        opportunityNotice:
          '【重要机会】许哲把新窑炉图纸摊在揉面台上：「要换炉子了，你愿不愿意一起？」打开手机或去日和面包回应。',
        opportunityNote: (turn) => `第 ${turn} 季：日和面包准备换双层窑炉，许哲邀你商量去留。`,
        getArc: ensureBakeryArc,
        setArc: setBakeryArc,
      });
      next = res.state;
      cur = ensureBakeryArc(next);
      unlockNotice = res.notice;
    }
  } else if (cur.stage === 'resolved_partner') {
    const q = cur.quartersSinceDecision + 1;
    const high = q >= 2 && getNpcFavorability(next, BAKERY_NPC_ID) >= BAKERY_NODE6_FAVOR;
    const dividend =
      cur.partnerExpanded && high ? BAKERY_PARTNER_DIVIDEND_HIGH : BAKERY_PARTNER_DIVIDEND;
    next = addCash(next, dividend, true);
    cur = { ...cur, quartersSinceDecision: q, totalEarned: cur.totalEarned + dividend };
    notes.push(`日和面包合伙分红 +${formatMoney(dividend)}`);
    if (high && !next.flags.includes('xu_ending_oven')) {
      next = { ...next, flags: addArcFlag(next.flags, 'xu_ending_oven') };
      cur = {
        ...cur,
        memoryNotes: pushArcMemory(
          cur.memoryNotes,
          `第 ${next.turn} 季：合伙守店满 2 季——清晨六点半的麦香从没断过。`,
        ),
      };
      notes.push('清晨六点半的麦香从没断过');
    }
  } else if (cur.stage === 'resolved_craft_only') {
    const q = cur.quartersSinceDecision + 1;
    cur = { ...cur, quartersSinceDecision: q };
    const favor = getNpcFavorability(next, BAKERY_NPC_ID);
    const practiced = (cur.craftSessions ?? 0) >= 2 || next.skills.cooking >= 5;
    if (
      q >= 2 &&
      favor >= BAKERY_NODE6_FAVOR &&
      practiced &&
      !next.flags.includes('xu_ending_starter')
    ) {
      next = { ...next, flags: addArcFlag(next.flags, 'xu_ending_starter') };
      cur = {
        ...cur,
        memoryNotes: pushArcMemory(
          cur.memoryNotes,
          `第 ${next.turn} 季：只学手艺满 2 季——那罐老面一直养在后厨。`,
        ),
      };
      notes.push('那罐老面一直养在后厨');
    }
  } else if (cur.stage === 'resolved_oem') {
    const q = cur.quartersSinceDecision + 1;
    cur = { ...cur, quartersSinceDecision: q };
    if (!cur.oemCollapsed) {
      if (q === 1) {
        const paper = r.int(BAKERY_OEM_PAPER_MIN, BAKERY_OEM_PAPER_MAX);
        cur = { ...cur, paperDividendTotal: (cur.paperDividendTotal ?? 0) + paper };
        notes.push(`预制代工纸面账款 +${formatMoney(paper)}（记账未落袋）`);
      }
      const collapsed = next.stats.heat >= 3 || r.next() < BAKERY_OEM_COLLAPSE_CHANCE;
      if (collapsed) {
        const loss = r.int(BAKERY_OEM_LOSS_MIN, BAKERY_OEM_LOSS_MAX);
        next = addCash(next, -loss);
        next = {
          ...next,
          stats: { ...next.stats, heat: clamp(next.stats.heat + 2, 0, 100) },
          flags: addArcFlag(next.flags, 'xu_oem_collapsed'),
        };
        cur = {
          ...cur,
          oemCollapsed: true,
          memoryNotes: pushArcMemory(
            cur.memoryNotes,
            `第 ${next.turn} 季：预制代工客户烂尾赔付，损失 ${formatMoney(loss)}（热度 +2）。`,
          ),
        };
        notes.push(`预制代工烂尾赔付：损失 ${formatMoney(loss)}（热度 +2）`);
      }
    }
    if (cur.oemCollapsed && !next.flags.includes('xu_ending_flour')) {
      next = { ...next, flags: addArcFlag(next.flags, 'xu_ending_flour') };
      notes.push('冷掉的烤盘：发酵箱熄了灯');
    }
  } else if (cur.stage === 'resolved_split') {
    const q = cur.quartersSinceDecision + 1;
    cur = { ...cur, quartersSinceDecision: q };
    if (q >= 1 && !next.flags.includes('xu_ending_flour')) {
      next = { ...next, flags: addArcFlag(next.flags, 'xu_ending_flour') };
      cur = {
        ...cur,
        memoryNotes: pushArcMemory(
          cur.memoryNotes,
          `第 ${next.turn} 季：切割满 1 季，日和面包的烤炉冷了下来。`,
        ),
      };
      notes.push('日和面包的烤炉冷了下来');
    }
  }

  next = { ...next, bakeryArc: cur };
  const note = notes.length > 0 ? `【许哲】${notes.join('；')}。` : null;
  if (note) {
    const risky = notes.some((n) => n.includes('损失') || n.includes('烂尾'));
    next = appendArcLog(next, risky ? 'risk' : 'income', note);
  }
  if (unlockNotice) {
    next = { ...next, bakeryArc: { ...ensureBakeryArc(next), unreadNotice: unlockNotice } };
    return { state: next, notice: unlockNotice };
  }
  return { state: next, notice: note };
}

export function clearBakeryUnreadNotice(state: GameState): GameState {
  return clearArcUnreadNotice(state, getRawBakeryArc, setBakeryArc);
}

export function getBakeryArcOverview(
  state: GameState,
  _config: GameConfigBundle,
): BakeryArcOverview {
  const arc = ensureBakeryArc(state);
  const fav = getNpcFavorability(state, BAKERY_NPC_ID);
  const tier = getBakeryFavorTier(fav);

  const stageMeta: Record<BakeryArcStage, { stageLabel: string; npcStatusLabel: string }> = {
    unmet: { stageLabel: '尚未结识', npcStatusLabel: '日和面包店主' },
    acquainted: { stageLabel: '烤炉边的熟客', npcStatusLabel: '日和面包' },
    opportunity_ready: { stageLabel: '老面招牌待抉择', npcStatusLabel: '等你回话' },
    resolved_partner: { stageLabel: '合伙守店', npcStatusLabel: '面包房合伙人' },
    resolved_craft_only: { stageLabel: '只学手艺', npcStatusLabel: '烘焙学徒' },
    resolved_oem: { stageLabel: '预制代工', npcStatusLabel: '代工方' },
    resolved_split: { stageLabel: '切割各干各的', npcStatusLabel: '旧识' },
  };

  let unlockHint = '';
  if (arc.stage === 'unmet') {
    unlockHint = '去日和面包赶清晨出炉搭把手，即可结识许哲。';
  } else if (arc.stage === 'acquainted') {
    const steps: string[] = [];
    if (!arc.nodesDone.includes('node2')) steps.push('节点 2 预制代工单（第 3 季起 · 好感 ≥30）');
    if (!arc.nodesDone.includes('node4')) steps.push('节点 4 设备分期（第 4 季起 · 好感 ≥50 · 完成节点 2）');
    unlockHint = `推进至第 5 季并满足：好感 ${fav}/${BAKERY_NODE5_FAVOR}、完成节点 4。${steps.length ? `待办：${steps.join('；')}。` : ''}`;
  } else if (arc.stage === 'opportunity_ready') {
    unlockHint = '请在下方或日和面包回应许哲的窑炉合伙邀约（4 种不可逆分支）。';
  } else if (arc.stage === 'resolved_partner') {
    unlockHint = `合伙守店第 ${arc.quartersSinceDecision} 季 · 累计分红 ${formatMoney(arc.totalEarned)}`;
  } else if (arc.stage === 'resolved_craft_only') {
    unlockHint = `只学手艺第 ${arc.quartersSinceDecision} 季 · 烘焙课/带徒累计 ${arc.craftSessions ?? 0} 次`;
  } else if (arc.stage === 'resolved_oem') {
    unlockHint = arc.oemCollapsed
      ? `代工已烂尾第 ${arc.quartersSinceDecision} 季 · 纸面账款 ${formatMoney(arc.paperDividendTotal ?? 0)}（未落袋）`
      : `预制代工第 ${arc.quartersSinceDecision} 季 · 纸面账款 ${formatMoney(arc.paperDividendTotal ?? 0)}（未落袋）`;
  } else {
    unlockHint = `切割第 ${arc.quartersSinceDecision} 季 · 不再有面包房长线邀约`;
  }

  const activeEffects: string[] = [];
  if (arc.stage === 'acquainted' || arc.stage === 'opportunity_ready') {
    activeEffects.push(
      `顶班：每季 1 次（早班 ¥60–¥130 / 晚高峰 ¥80–¥160，当前${tier === 'low' ? '低' : tier === 'mid' ? '中' : '高'}档）`,
      '好感三档：低 0–29 / 中 30–69 / 高 70–100',
    );
  } else if (arc.stage === 'resolved_partner') {
    activeEffects.push(arc.partnerExpanded ? '合伙分红 每季 ¥300 → 满 2 季后 ¥500' : '合伙分红 每季 ¥300');
  } else if (arc.stage === 'resolved_craft_only') {
    activeEffects.push('每季 1 次烘焙课（厨艺 +1、压力 -5、好感 +4）', '每季 1 班带徒班 ¥60–¥160');
  } else if (arc.stage === 'resolved_oem') {
    activeEffects.push(arc.oemCollapsed ? '预制代工客户已烂尾' : '纸面账款未落袋（满 1 季判定烂尾）');
  }
  if (state.flags.includes('xu_contract_ok')) activeEffects.push('节点 5 合资成本 -¥1,000（合同核过）');
  if (state.flags.includes('dayu_partner') || state.flags.includes('dayu_craft_only')) {
    activeEffects.push('大宇配餐协作：节点 5 合资成本再 -¥1,000');
  }
  if (state.flags.includes('wang_branch_partner')) activeEffects.push('王婶冷链拼单：节点 5 合资成本再 -¥500');
  if (state.flags.includes('wang_branch_poach')) activeEffects.push('王婶线反目：成本 +¥500');
  if (state.flags.includes('xu_rumor_hard_evidence')) activeEffects.push('大宇实锤：烂尾判定提前 1 季、节点 6 追回 +¥500');

  const blocked = arc.branch === 'split' || !!arc.oemCollapsed;
  const base = buildNpcArcOverview(state, {
    npcId: BAKERY_NPC_ID,
    npcTitle: '许哲 · 日和面包店主',
    arc,
    stage: arc.stage,
    stageMeta,
    requiredShifts: 1,
    requiredFavor: BAKERY_NODE5_FAVOR,
    unlockHint,
    totalEarned: arc.totalEarned,
    penaltyCount: arc.oemCollapsed ? 1 : 0,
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
