import type {
  FloristArcBranch,
  FloristArcStage,
  FloristArcState,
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

/** 林穗：南风花房店主 */
export const FLORIST_NPC_ID = 'florist_lin';
export const FLORIST_LIU_NPC_ID = 'station_master_liu';

/** 节点门槛：第 3 季 / 第 4 季 / 第 5 季 / 节点 6 好感（分支 d 例外） */
export const FLORIST_NODE2_TURN = 3;
export const FLORIST_NODE3_TURN = 3;
export const FLORIST_NODE4_TURN = 4;
export const FLORIST_NODE5_TURN = 5;
export const FLORIST_NODE2_FAVOR = 30;
export const FLORIST_NODE3_FAVOR = 35;
export const FLORIST_NODE4_FAVOR = 50;
export const FLORIST_NODE5_FAVOR = 60;
export const FLORIST_NODE6_FAVOR = 70;
export const FLORIST_NODE6_SPLIT_FAVOR = 40;
/** 刘站长交汇：好感 ≥35 或走副站/自由挂靠线 */
export const FLORIST_LIU_CROSSOVER_FAVOR = 35;

/** 节点 1 · 清晨卸花桶 */
export const FLORIST_MEET_CARRY_PAY = 60;
export const FLORIST_MEET_BUY_COST = 30;
/** 节点 2 · 婚庆大单的风声 */
export const FLORIST_DEAL_BET = 200;
export const FLORIST_DEAL_WARNED_BONUS = 4;
/** 节点 4 · 冷库与鲜花团购 */
export const FLORIST_LOAN_AMOUNT = 500;
export const FLORIST_FOLLOW_INVEST = 1000;
/** 节点 5 · 分支 a 合资盘冷库 */
export const FLORIST_PARTNER_COST_MID = 6000;
export const FLORIST_PARTNER_COST_HIGH = 3000;
export const FLORIST_PARTNER_CONTRACT_OFF = 1000;
export const FLORIST_PARTNER_CHEN_OFF = 1000;
export const FLORIST_PARTNER_CHEN_BROKER_EXTRA = 500;
export const FLORIST_PARTNER_FAVOR = 12;
/** 节点 5 · 分支 b 只学插花手艺 */
export const FLORIST_CRAFT_FAVOR = 6;
export const FLORIST_CRAFT_SKILL_LEVEL = 3;
/** 节点 5 · 分支 c 跟风签社区团购 */
export const FLORIST_WHOLESALE_COST = 2000;
export const FLORIST_WHOLESALE_TOPUP = 1000;
export const FLORIST_WHOLESALE_FAVOR = 8;
export const FLORIST_WHOLESALE_STRESS = 4;
export const FLORIST_WHOLESALE_PAPER_MIN = 500;
export const FLORIST_WHOLESALE_PAPER_MAX = 1000;
export const FLORIST_WHOLESALE_COLLAPSE_CHANCE = 0.35;
export const FLORIST_WHOLESALE_LOSS_MIN = 2000;
export const FLORIST_WHOLESALE_LOSS_MAX = 5000;
/** 节点 5 · 分支 d 拆伙 */
export const FLORIST_SPLIT_FAVOR = -10;
/** 节点 6 · 花季收束 */
export const FLORIST_FINALE_EXPAND_COST = 1000;
export const FLORIST_FINALE_RECOVER_MIN = 1000;
export const FLORIST_FINALE_RECOVER_MAX = 2000;
export const FLORIST_FINALE_LIU_RECOVER_BONUS = 500;
export const FLORIST_FINALE_HELP_STAMINA = 6;
export const FLORIST_FINALE_FAVOR_HELP = 6;
export const FLORIST_FINALE_FAVOR_FLOWER = 4;
export const FLORIST_FINALE_FAVOR_DECLINE = 2;
export const FLORIST_FINALE_FAVOR_IGNORE = -2;
/** 分支 a 每季分红：¥300，追加开窗满 2 季且好感 ≥70 后取高值 ¥500 */
export const FLORIST_PARTNER_DIVIDEND = 300;
export const FLORIST_PARTNER_DIVIDEND_HIGH = 500;
/** 分支 b 收下后每季插花课 / 花艺带徒班 */
export const FLORIST_TEACH_CRAFT_FAVOR = 4;
export const FLORIST_TEACH_CRAFT_STRESS = -5;

export type FloristFavorTier = 'low' | 'mid' | 'high';

/** 好感三档：低 0–29 / 中 30–69 / 高 70–100 */
export function getFloristFavorTier(favor: number): FloristFavorTier {
  if (favor <= 29) return 'low';
  if (favor <= 69) return 'mid';
  return 'high';
}

/** 节点 3 · 理花早班：低/中/高好感取档 ¥60 / ¥90 / ¥130 */
export const FLORIST_MORNING_PAY: Record<FloristFavorTier, number> = { low: 60, mid: 90, high: 130 };
/** 节点 3 · 节庆打包高峰班：低/中/高取档 ¥80 / ¥120 / ¥160（手艺 ≥3 再 +¥10，封顶 ¥160） */
export const FLORIST_HOLIDAY_PAY: Record<FloristFavorTier, number> = { low: 80, mid: 120, high: 160 };
export const FLORIST_HOLIDAY_SKILL_LEVEL = 3;
export const FLORIST_HOLIDAY_SKILL_BONUS = 10;
export const FLORIST_HOLIDAY_PAY_CAP = 160;
/** 分支 b 花艺带徒班：每季 1 班 ¥60–¥160（低/中/高取档） */
export const FLORIST_TEACH_PAY: Record<FloristFavorTier, number> = { low: 60, mid: 110, high: 160 };

export function getFloristMorningPay(state: GameState): number {
  return FLORIST_MORNING_PAY[getFloristFavorTier(getNpcFavorability(state, FLORIST_NPC_ID))];
}

export function getFloristHolidayPay(state: GameState): number {
  const base = FLORIST_HOLIDAY_PAY[getFloristFavorTier(getNpcFavorability(state, FLORIST_NPC_ID))];
  const bonus = state.skills.craft >= FLORIST_HOLIDAY_SKILL_LEVEL ? FLORIST_HOLIDAY_SKILL_BONUS : 0;
  return Math.min(FLORIST_HOLIDAY_PAY_CAP, base + bonus);
}

export function getFloristTeachPay(state: GameState): number {
  return FLORIST_TEACH_PAY[getFloristFavorTier(getNpcFavorability(state, FLORIST_NPC_ID))];
}

/** 节点 5 分支 a 合资成本：中 6,000 / 高 3,000；对过合同 -1,000；陈姐 -1,000 / 介绍收房 +500 */
export function getFloristPartnerCost(state: GameState): number {
  const tier = getFloristFavorTier(getNpcFavorability(state, FLORIST_NPC_ID));
  let cost = tier === 'high' ? FLORIST_PARTNER_COST_HIGH : FLORIST_PARTNER_COST_MID;
  if (state.flags.includes('lin_contract_ok')) cost -= FLORIST_PARTNER_CONTRACT_OFF;
  if (
    state.flags.includes('chen_branch_contract') ||
    state.flags.includes('chen_branch_keep_agent')
  ) {
    cost -= FLORIST_PARTNER_CHEN_OFF;
  }
  if (state.flags.includes('chen_branch_broker')) cost += FLORIST_PARTNER_CHEN_BROKER_EXTRA;
  return Math.max(0, cost);
}

export function getFloristWholesaleCost(state: GameState): number {
  return state.flags.includes('lin_followed_in') ? FLORIST_WHOLESALE_TOPUP : FLORIST_WHOLESALE_COST;
}

/** 刘站长交汇：好感 ≥35 或已走副站/自由挂靠线 */
export function hasFloristLiuBacking(state: GameState): boolean {
  return (
    getNpcFavorability(state, FLORIST_LIU_NPC_ID) >= FLORIST_LIU_CROSSOVER_FAVOR ||
    state.flags.includes('liu_branch_deputy') ||
    state.flags.includes('liu_branch_freelance')
  );
}

export type FloristInteractionId =
  | 'lin_meet_carry'
  | 'lin_meet_trim'
  | 'lin_meet_buy'
  | 'lin_node2_check'
  | 'lin_node2_warn'
  | 'lin_node2_bet'
  | 'lin_cover_morning'
  | 'lin_cover_holiday'
  | 'lin_cover_neighbor'
  | 'lin_node4_contract'
  | 'lin_node4_loan'
  | 'lin_node4_rumor'
  | 'lin_node4_follow'
  | 'lin_finale_a_expand'
  | 'lin_finale_a_hold'
  | 'lin_finale_b_accept'
  | 'lin_finale_b_decline'
  | 'lin_finale_c_help'
  | 'lin_finale_c_ignore'
  | 'lin_finale_d_flower'
  | 'lin_finale_d_cold'
  | 'lin_teach_craft'
  | 'lin_teach_class';

export interface FloristArcResult {
  ok: boolean;
  message: string;
  state: GameState;
}

export interface FloristArcOverview extends NpcArcOverview<FloristArcStage, FloristArcBranch> {
  totalEarned: number;
  paperDividendTotal: number;
  craftSessions: number;
}

const getRawFloristArc = (state: GameState): FloristArcState | undefined => state.floristArc;
const setFloristArc = (state: GameState, floristArc: FloristArcState): GameState => ({
  ...state,
  floristArc,
});

export function ensureFloristArc(state: GameState): FloristArcState {
  const existing = state.floristArc;
  const base = normalizeArcBase<FloristArcBranch>(existing, 'unmet');
  return {
    ...base,
    stage: (base.stage as FloristArcStage) ?? 'unmet',
    totalEarned: existing?.totalEarned ?? 0,
    nodesDone: Array.isArray(existing?.nodesDone) ? existing.nodesDone : [],
    partnerExpanded: existing?.partnerExpanded ?? false,
    wholesaleCollapsed: existing?.wholesaleCollapsed ?? false,
    paperDividendTotal: existing?.paperDividendTotal ?? 0,
    finaleChoice: existing?.finaleChoice,
    craftSessions: existing?.craftSessions ?? 0,
  };
}

export function isFloristNode2Available(state: GameState): boolean {
  const arc = ensureFloristArc(state);
  if (arc.stage !== 'acquainted' || arc.nodesDone.includes('node2')) return false;
  if (!arc.nodesDone.includes('node1')) return false;
  return (
    state.turn >= FLORIST_NODE2_TURN &&
    getNpcFavorability(state, FLORIST_NPC_ID) >= FLORIST_NODE2_FAVOR
  );
}

export function isFloristCoverAvailable(state: GameState): boolean {
  const arc = ensureFloristArc(state);
  if (arc.stage !== 'acquainted' && arc.stage !== 'opportunity_ready') return false;
  if (state.turn < FLORIST_NODE3_TURN) return false;
  if (getNpcFavorability(state, FLORIST_NPC_ID) < FLORIST_NODE3_FAVOR) return false;
  return (state.npcVisitedTurns?.lin_cover ?? -1) !== state.turn;
}

export function isFloristNode4Available(state: GameState): boolean {
  const arc = ensureFloristArc(state);
  if (arc.stage !== 'acquainted' || arc.nodesDone.includes('node4')) return false;
  if (!arc.nodesDone.includes('node2')) return false;
  return (
    state.turn >= FLORIST_NODE4_TURN &&
    getNpcFavorability(state, FLORIST_NPC_ID) >= FLORIST_NODE4_FAVOR
  );
}

export function isFloristOpportunityReady(state: GameState): boolean {
  const arc = ensureFloristArc(state);
  if (arc.stage !== 'acquainted') return false;
  return (
    arc.nodesDone.includes('node4') &&
    state.turn >= FLORIST_NODE5_TURN &&
    getNpcFavorability(state, FLORIST_NPC_ID) >= FLORIST_NODE5_FAVOR
  );
}

export function isFloristFinaleAvailable(state: GameState): boolean {
  const arc = ensureFloristArc(state);
  if (!arc.stage.startsWith('resolved_') || arc.nodesDone.includes('node6')) return false;
  if (arc.quartersSinceDecision < 1) return false;
  const fav = getNpcFavorability(state, FLORIST_NPC_ID);
  if (arc.branch === 'split') return fav >= FLORIST_NODE6_SPLIT_FAVOR;
  if (arc.branch === 'wholesale' && !arc.wholesaleCollapsed) return false;
  return fav >= FLORIST_NODE6_FAVOR;
}

export function isFloristCraftTeachingUnlocked(state: GameState): boolean {
  const arc = ensureFloristArc(state);
  return (
    arc.stage === 'resolved_craft_only' &&
    arc.nodesDone.includes('node6') &&
    arc.finaleChoice === 'a'
  );
}

function markNode(arc: FloristArcState, key: string): FloristArcState {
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

export function interactWithFlorist(
  state: GameState,
  config: GameConfigBundle,
  actionId: FloristInteractionId,
  rng?: Rng,
): FloristArcResult {
  const arc = ensureFloristArc(state);
  const r = rng ?? getRngFromState(state);
  const visited = state.npcVisitedTurns ?? {};
  const fav = getNpcFavorability(state, FLORIST_NPC_ID);

  // ── 节点 1 · 清晨卸花桶 ──────────────────────────────────────────
  if (
    actionId === 'lin_meet_carry' ||
    actionId === 'lin_meet_trim' ||
    actionId === 'lin_meet_buy'
  ) {
    if (arc.stage !== 'unmet') {
      return { ok: false, message: '已经和林穗打过照面了。', state };
    }
    let next = state;
    let delta = 0;
    let notice = '';
    let pay = 0;
    if (actionId === 'lin_meet_carry') {
      if (state.stats.stamina < 6) return { ok: false, message: '体力不足', state };
      next = addCash(spend(state, config, { actionId, stamina: 6 }), FLORIST_MEET_CARRY_PAY, true);
      pay = FLORIST_MEET_CARRY_PAY;
      delta = 5;
      notice = `帮林穗把三桶鲜切花搬上石阶，她擦了把汗塞给你 ${formatMoney(pay)}：「水桶重，谢你搭把手。」`;
    } else if (actionId === 'lin_meet_trim') {
      if (state.stats.stamina < 3) return { ok: false, message: '体力不足', state };
      next = applyStressDelta(spend(state, config, { actionId, stamina: 3 }), config, -2);
      delta = 6;
      notice = '帮林穗修剪花枝、贴价签，满屋青草味让人静了心。林穗：「你手稳，比我头回剪齐整多了。」';
    } else {
      if (state.cash < FLORIST_MEET_BUY_COST) {
        return { ok: false, message: `买一束小雏菊需 ${formatMoney(FLORIST_MEET_BUY_COST)}`, state };
      }
      next = applyStressDelta(addCash(spend(state, config, { actionId }), -FLORIST_MEET_BUY_COST), config, -3);
      delta = 4;
      notice = `花 ${formatMoney(FLORIST_MEET_BUY_COST)} 买了束小雏菊顺口搭话，林穗给你多塞了两枝尤加利叶。`;
    }
    next = setArcNpcFavor(next, FLORIST_NPC_ID, fav + delta);
    next = {
      ...next,
      flags: addArcFlag(next.flags, 'lin_met'),
      floristArc: {
        ...markNode(arc, 'node1'),
        stage: 'acquainted',
        metTurn: state.turn,
        totalEarned: arc.totalEarned + pay,
        unreadNotice: `第 ${state.turn} 季：认识了南风花房的林穗。「往后花房早上卸货，顺路随时来搭把手。」`,
        memoryNotes: pushArcMemory(arc.memoryNotes, `第 ${state.turn} 季：${notice}`),
      },
    };
    next = appendArcLog(next, pay > 0 ? 'income' : 'event', `【清晨卸花桶】${notice}（林穗好感 ${signed(delta)}）`);
    return { ok: true, message: `${notice} · 林穗好感 ${signed(delta)}`, state: next };
  }

  // ── 节点 2 · 婚庆大单的风声 ──────────────────────────────────────
  if (
    actionId === 'lin_node2_check' ||
    actionId === 'lin_node2_warn' ||
    actionId === 'lin_node2_bet'
  ) {
    if (!isFloristNode2Available(state)) {
      return { ok: false, message: '花房眼下没有婚庆大单的消息（第 3 季起、好感 ≥30、已结识林穗）。', state };
    }
    let next = state;
    let delta = 0;
    let flag = '';
    let notice = '';
    let kind: 'event' | 'info' = 'event';
    if (actionId === 'lin_node2_check') {
      if (state.stats.stamina < 4) return { ok: false, message: '体力不足', state };
      next = applyStressDelta(spend(state, config, { actionId, stamina: 4 }), config, 2);
      delta = 4;
      flag = 'lin_deal_checked';
      notice = '陪林穗把婚庆公司的垫资合同逐页看了一遍：「花材先垫，尾款写着活动完三个月结，损耗全算花房的。」';
    } else if (actionId === 'lin_node2_warn') {
      next = applyStressDelta(spend(state, config, { actionId }), config, -1);
      delta = -3;
      flag = 'lin_deal_warned';
      kind = 'info';
      notice = '你直说：「垫资尾款拖这么长，鲜花又压不得，别碰。」林穗剪枝的手顿了一下，没再接话。';
    } else {
      if (state.cash < FLORIST_DEAL_BET) {
        return { ok: false, message: `凑试样花材需 ${formatMoney(FLORIST_DEAL_BET)}`, state };
      }
      next = addCash(spend(state, config, { actionId }), -FLORIST_DEAL_BET);
      delta = 6;
      flag = 'lin_deal_smallbet';
      notice = `你凑了 ${formatMoney(FLORIST_DEAL_BET)} 帮林穗订试样花材：「真拿下了算我一份功劳，没拿下就插窗台看。」`;
    }
    next = setArcNpcFavor(next, FLORIST_NPC_ID, fav + delta);
    next = {
      ...next,
      flags: addArcFlag(next.flags, flag),
      floristArc: {
        ...markNode(arc, 'node2'),
        memoryNotes: pushArcMemory(arc.memoryNotes, `第 ${state.turn} 季：${notice}`),
      },
    };
    next = appendArcLog(next, kind, `【婚庆大单】${notice}（林穗好感 ${signed(delta)}）`);
    return { ok: true, message: `${notice} · 林穗好感 ${signed(delta)}`, state: next };
  }

  // ── 节点 3 · 花房顶班（每季 1 次，可重复） ──────────────────────
  if (
    actionId === 'lin_cover_morning' ||
    actionId === 'lin_cover_holiday' ||
    actionId === 'lin_cover_neighbor'
  ) {
    if (!isFloristCoverAvailable(state)) {
      if ((visited.lin_cover ?? -1) === state.turn) {
        return { ok: false, message: '本季已经替林穗顶过花房班了。', state };
      }
      return { ok: false, message: '南风花房眼下没有空班（第 3 季起、好感 ≥35）。', state };
    }
    if (actionId === 'lin_cover_neighbor') {
      const neighbor = r.next() < 0.5 ? 'neighbor_mei' : 'neighbor_qin';
      const neighborName = neighbor === 'neighbor_mei' ? '周姨' : '秦伯';
      let next = spend(state, config, { actionId });
      next = setArcNpcFavor(next, FLORIST_NPC_ID, fav + 2);
      next = setArcNpcFavor(next, neighbor, getNpcFavorability(next, neighbor) + 1);
      next = {
        ...next,
        flags: addArcFlag(next.flags, 'lin_bouquet_pending'),
        npcVisitedTurns: { ...visited, lin_cover: state.turn },
        floristArc: {
          ...arc,
          memoryNotes: pushArcMemory(
            arc.memoryNotes,
            `第 ${state.turn} 季：帮林穗喊了${neighborName}照看门面（林穗好感 +2，${neighborName}好感 +1）。`,
          ),
        },
      };
      next = appendArcLog(
        next,
        'info',
        `【花房顶班 · 找街坊】请了${neighborName}帮忙看门面；林穗好感 +2，${neighborName}好感 +1。下一季林穗会送你一束干花。`,
      );
      return {
        ok: true,
        message: `请了${neighborName}看店：林穗好感 +2 · ${neighborName}好感 +1 · 下一季赠干花`,
        state: next,
      };
    }
    const morning = actionId === 'lin_cover_morning';
    if (state.stats.energy < 1) return { ok: false, message: '精力不足', state };
    const pay = morning ? getFloristMorningPay(state) : getFloristHolidayPay(state);
    const favorGain = morning ? 4 : 6;
    let next = spend(state, config, { actionId, energy: 1, stamina: morning ? 8 : 10 });
    next = applyStressDelta(next, config, morning ? 2 : 3);
    next = addCash(next, pay, true);
    next = setArcNpcFavor(next, FLORIST_NPC_ID, fav + favorGain);
    next = {
      ...next,
      npcVisitedTurns: { ...visited, lin_cover: state.turn },
      partTimeIncomeThisTurn: (next.partTimeIncomeThisTurn ?? 0) + pay,
      floristArc: {
        ...arc,
        totalEarned: arc.totalEarned + pay,
        memoryNotes: pushArcMemory(
          arc.memoryNotes,
          `第 ${state.turn} 季：替林穗顶${morning ? '理花早班' : '节庆打包高峰班'}（班次费 ${formatMoney(pay)}，林穗好感 +${favorGain}）。`,
        ),
      },
    };
    const label = morning ? '理花早班' : '节庆打包高峰班';
    next = appendArcLog(
      next,
      'income',
      `【花房顶班 · ${label}】班次费 +${formatMoney(pay)}（低/中/高好感取档），林穗好感 +${favorGain}。`,
    );
    return {
      ok: true,
      message: `替林穗顶${label}：+${formatMoney(pay)} · 精力 -1 · 体力 -${morning ? 8 : 10} · 压力 +${morning ? 2 : 3} · 林穗好感 +${favorGain}`,
      state: next,
    };
  }

  // ── 节点 4 · 冷库与鲜花团购 ──────────────────────────────────────
  if (
    actionId === 'lin_node4_contract' ||
    actionId === 'lin_node4_loan' ||
    actionId === 'lin_node4_rumor' ||
    actionId === 'lin_node4_follow'
  ) {
    if (!isFloristNode4Available(state)) {
      return { ok: false, message: '团购供货还没谈到签约那步（第 4 季起、好感 ≥50、完成节点 2）。', state };
    }
    let next = state;
    let delta = 0;
    let flag = '';
    let notice = '';
    if (actionId === 'lin_node4_contract') {
      if (state.stats.stamina < 6) return { ok: false, message: '体力不足', state };
      next = applyStressDelta(spend(state, config, { actionId, stamina: 6 }), config, 1);
      delta = 8;
      flag = 'lin_contract_ok';
      notice = '逐条对完团购供货与损耗条款：冷链退货全压花房，保证金一压半年。林穗把签字笔放下了。';
    } else if (actionId === 'lin_node4_loan') {
      if (state.cash < FLORIST_LOAN_AMOUNT) {
        return { ok: false, message: `周转需 ${formatMoney(FLORIST_LOAN_AMOUNT)}`, state };
      }
      next = applyStressDelta(spend(state, config, { actionId }), config, -2);
      next = addCash(next, -FLORIST_LOAN_AMOUNT);
      delta = 5;
      flag = 'lin_stay_loan';
      notice = `借了林穗 ${formatMoney(FLORIST_LOAN_AMOUNT)} 修保鲜冰柜，劝她稳住零售：「东桥街熟客认的是你家的花够鲜。」`;
    } else if (actionId === 'lin_node4_rumor') {
      next = spend(state, config, { actionId });
      delta = 3;
      flag = 'lin_rumor_told';
      notice = '你把听来的社区花束团购风声告诉林穗：「那帮团长只催压价，出事连门面都找不着。」';
    } else {
      if (state.cash < FLORIST_FOLLOW_INVEST) {
        return { ok: false, message: `跟投需 ${formatMoney(FLORIST_FOLLOW_INVEST)}`, state };
      }
      next = applyStressDelta(spend(state, config, { actionId }), config, 5);
      next = addCash(next, -FLORIST_FOLLOW_INVEST);
      delta = 10;
      flag = 'lin_followed_in';
      notice = `跟投了 ${formatMoney(FLORIST_FOLLOW_INVEST)} 囤节庆花材。林穗：「这回冲一波，冷库满上。」`;
    }
    let hardEvidence = false;
    if (actionId === 'lin_node4_rumor' && hasFloristLiuBacking(state)) {
      hardEvidence = true;
      notice +=
        ' 刘站长骑车停在门口递了句话：「林穗那间花房我天天路过，急单都先派她家——一束花晚半小时就蔫了，不能砸她招牌。别家花店囤货烂库、团长早卷款了。」（拿到实锤）';
    }
    const warnedBonus =
      actionId !== 'lin_node4_follow' && state.flags.includes('lin_deal_warned')
        ? FLORIST_DEAL_WARNED_BONUS
        : 0;
    const totalDelta = delta + warnedBonus;
    next = setArcNpcFavor(next, FLORIST_NPC_ID, fav + totalDelta);
    next = {
      ...next,
      flags: hardEvidence
        ? addArcFlag(addArcFlag(next.flags, flag), 'lin_rumor_hard_evidence')
        : addArcFlag(next.flags, flag),
      floristArc: {
        ...markNode(arc, 'node4'),
        memoryNotes: pushArcMemory(
          arc.memoryNotes,
          `第 ${state.turn} 季：${notice}${warnedBonus ? ' 林穗：「上回你说得对。」（额外好感 +4）' : ''}`,
        ),
      },
    };
    next = appendArcLog(
      next,
      'event',
      `【冷库与鲜花团购】${notice}（林穗好感 ${signed(totalDelta)}${warnedBonus ? '，含“上回你说得对” +4' : ''}）`,
    );
    return {
      ok: true,
      message: `${notice}${warnedBonus ? ' 林穗：「上回你说得对。」' : ''} · 林穗好感 ${signed(totalDelta)}`,
      state: next,
    };
  }

  // ── 节点 6 · 花季收束 ────────────────────────────────────────────
  if (actionId.startsWith('lin_finale_')) {
    if (!isFloristFinaleAvailable(state)) {
      return { ok: false, message: '花季收束还没到时候（节点 5 后满 1 季、好感达标）。', state };
    }
    const expected: Record<string, FloristArcBranch> = {
      lin_finale_a_expand: 'partner',
      lin_finale_a_hold: 'partner',
      lin_finale_b_accept: 'craft_only',
      lin_finale_b_decline: 'craft_only',
      lin_finale_c_help: 'wholesale',
      lin_finale_c_ignore: 'wholesale',
      lin_finale_d_flower: 'split',
      lin_finale_d_cold: 'split',
    };
    if (expected[actionId] !== arc.branch) {
      return { ok: false, message: '这不是你和林穗眼下要走的那条路。', state };
    }
    let next = state;
    let notice = '';
    let kind: 'event' | 'risk' | 'info' = 'event';
    let favorDelta = 0;
    const endingFlags: string[] = [];

    if (actionId === 'lin_finale_a_expand') {
      if (state.cash < FLORIST_FINALE_EXPAND_COST) {
        return { ok: false, message: `添置花艺玻璃窗需 ${formatMoney(FLORIST_FINALE_EXPAND_COST)}`, state };
      }
      next = addCash(next, -FLORIST_FINALE_EXPAND_COST);
      notice = `追加 ${formatMoney(FLORIST_FINALE_EXPAND_COST)} 给南风花房换了花艺玻璃窗。每季分红 ¥300 → 满 2 季后 ¥500，南风常开。`;
      endingFlags.push('lin_ending_bloom');
    } else if (actionId === 'lin_finale_a_hold') {
      notice = '守住一间小花房，不盲目扩张。林穗：「花鲜、客熟，够了。」每季分红 ¥300。';
      endingFlags.push('lin_ending_bloom');
    } else if (actionId === 'lin_finale_b_accept') {
      notice = '收下林穗递来的旧修枝剪。往后每季回花房上一堂插花课，再带一班花艺学徒——窗台永远给你留一枝。';
      endingFlags.push('lin_ending_vase');
    } else if (actionId === 'lin_finale_b_decline') {
      favorDelta = FLORIST_FINALE_FAVOR_DECLINE;
      kind = 'info';
      notice = '婉拒了，只当熟客。林穗：「行，换季新花到了给你留一束。」';
    } else if (actionId === 'lin_finale_c_help') {
      if (state.stats.stamina < FLORIST_FINALE_HELP_STAMINA) {
        return { ok: false, message: '体力不足', state };
      }
      const base = r.int(FLORIST_FINALE_RECOVER_MIN, FLORIST_FINALE_RECOVER_MAX);
      const liuBonus = hasFloristLiuBacking(state) ? FLORIST_FINALE_LIU_RECOVER_BONUS : 0;
      const recover = base + liuBonus;
      next = {
        ...next,
        stats: {
          ...next.stats,
          stamina: clamp(next.stats.stamina - FLORIST_FINALE_HELP_STAMINA, 0, next.stats.staminaMax),
        },
      };
      next = addCash(next, recover);
      favorDelta = FLORIST_FINALE_FAVOR_HELP;
      notice = `陪林穗清点烂库残花、报警追讨团款，追回 ${formatMoney(recover)}${liuBonus ? `（刘站长给的证据多追回 ${formatMoney(liuBonus)}）` : ''}。林穗把纸箱胶带封好，准备休整一段。`;
      endingFlags.push('lin_ending_wither');
    } else if (actionId === 'lin_finale_c_ignore') {
      favorDelta = FLORIST_FINALE_FAVOR_IGNORE;
      kind = 'risk';
      notice = '你没掺和。林穗一个人把蔫掉的花材装箱抬出门，卷帘门拉了一半。';
      endingFlags.push('lin_ending_wither');
    } else if (actionId === 'lin_finale_d_flower') {
      favorDelta = FLORIST_FINALE_FAVOR_FLOWER;
      notice = '你买走最后一束白桔梗，说声保重。林穗笑了笑，替你扎好了牛皮纸。';
      endingFlags.push('lin_ending_wither');
    } else {
      favorDelta = FLORIST_FINALE_FAVOR_IGNORE;
      kind = 'risk';
      notice = '你转身走了，第二天南风花房门口贴出转让告示。';
      endingFlags.push('lin_ending_wither');
    }

    next = setArcNpcFavor(next, FLORIST_NPC_ID, fav + favorDelta);
    let flags = next.flags;
    for (const f of endingFlags) flags = addArcFlag(flags, f);
    const finaleChoice: 'a' | 'b' =
      actionId === 'lin_finale_a_expand' ||
      actionId === 'lin_finale_a_hold' ||
      actionId === 'lin_finale_b_accept'
        ? 'a'
        : 'b';
    next = {
      ...next,
      flags,
      floristArc: {
        ...markNode(arc, 'node6'),
        finaleChoice,
        partnerExpanded: actionId === 'lin_finale_a_expand' ? true : arc.partnerExpanded,
        memoryNotes: pushArcMemory(
          arc.memoryNotes,
          `第 ${state.turn} 季：${notice}${favorDelta ? `（林穗好感 ${signed(favorDelta)}）` : ''}`,
        ),
      },
    };
    next = appendArcLog(
      next,
      kind,
      `【花季收束】${notice}${favorDelta ? `（林穗好感 ${signed(favorDelta)}）` : ''}`,
    );
    return {
      ok: true,
      message: `${notice}${favorDelta ? ` · 林穗好感 ${signed(favorDelta)}` : ''}`,
      state: next,
    };
  }

  // ── 分支 b 收下后：每季 1 次插花课 / 1 班花艺带徒班 ──────────────
  if (actionId === 'lin_teach_craft' || actionId === 'lin_teach_class') {
    if (!isFloristCraftTeachingUnlocked(state)) {
      return { ok: false, message: '收下那把修枝剪之后，才谈得上每季回花房授课。', state };
    }
    if ((visited[actionId] ?? -1) === state.turn) {
      return {
        ok: false,
        message: actionId === 'lin_teach_craft' ? '本季已经上过插花课了。' : '本季已经带过花艺带徒班了。',
        state,
      };
    }
    if (actionId === 'lin_teach_craft') {
      const max = config.skills.find((s) => s.id === 'craft')?.maxLevel ?? 10;
      let next = applyStressDelta(state, config, FLORIST_TEACH_CRAFT_STRESS);
      next = advanceClockForAction(next, actionId, undefined, config.clock);
      next = {
        ...next,
        skills: { ...next.skills, craft: Math.min(max, state.skills.craft + 1) },
        npcVisitedTurns: { ...visited, [actionId]: state.turn },
      };
      next = setArcNpcFavor(next, FLORIST_NPC_ID, fav + FLORIST_TEACH_CRAFT_FAVOR);
      next = {
        ...next,
        floristArc: {
          ...arc,
          craftSessions: (arc.craftSessions ?? 0) + 1,
          memoryNotes: pushArcMemory(
            arc.memoryNotes,
            `第 ${state.turn} 季：回南风花房上了一堂插花课（手艺 +1、压力 -5、林穗好感 +4）。`,
          ),
        },
      };
      next = appendArcLog(
        next,
        'info',
        '【插花课】回南风花房上了一堂插花课：手艺 +1、压力 -5、林穗好感 +4。',
      );
      return {
        ok: true,
        message: `插花课：手艺 +1 · 压力 -5 · 林穗好感 +${FLORIST_TEACH_CRAFT_FAVOR}`,
        state: next,
      };
    }
    if (state.stats.energy < 1) return { ok: false, message: '精力不足', state };
    const pay = getFloristTeachPay(state);
    let next = spend(state, config, { actionId, energy: 1, stamina: 8 });
    next = applyStressDelta(next, config, 2);
    next = addCash(next, pay, true);
    next = {
      ...next,
      npcVisitedTurns: { ...visited, [actionId]: state.turn },
      partTimeIncomeThisTurn: (next.partTimeIncomeThisTurn ?? 0) + pay,
      floristArc: {
        ...arc,
        totalEarned: arc.totalEarned + pay,
        craftSessions: (arc.craftSessions ?? 0) + 1,
        memoryNotes: pushArcMemory(
          arc.memoryNotes,
          `第 ${state.turn} 季：在南风花房带了一班花艺学徒（班次费 ${formatMoney(pay)}）。`,
        ),
      },
    };
    next = appendArcLog(next, 'income', `【花艺带徒班】带了一班学徒：班次费 +${formatMoney(pay)}。`);
    return {
      ok: true,
      message: `花艺带徒班：+${formatMoney(pay)} · 精力 -1 · 体力 -8 · 压力 +2`,
      state: next,
    };
  }

  return { ok: false, message: '未知互动', state };
}

export function sendGiftToFloristViaPhone(
  state: GameState,
  config: GameConfigBundle,
): FloristArcResult {
  return sendArcPhoneGift<FloristArcState>(state, config, {
    npcId: FLORIST_NPC_ID,
    blockedMessage: '林穗已把花房锁了门，消息发不过去了。',
    isBlocked: (arc) => arc.branch === 'split' || !!arc.wholesaleCollapsed,
    note: (turn, giftLabel) =>
      `第 ${turn} 季：通过手机给林穗送去${giftLabel}，她回了个「谢谢，下回新花到给你留一枝」。`,
    getArc: ensureFloristArc,
    setArc: setFloristArc,
  });
}

export function chooseFloristOpportunityBranch(
  state: GameState,
  config: GameConfigBundle,
  branch: FloristArcBranch,
  rng?: Rng,
): FloristArcResult {
  const arc = ensureFloristArc(state);
  if (arc.stage !== 'opportunity_ready') {
    return { ok: false, message: '当前没有待回应的南风花房扩冷库邀约。', state };
  }
  const r = rng ?? getRngFromState(state);
  const curFav = getNpcFavorability(state, FLORIST_NPC_ID);
  const decided = {
    decisionTurn: state.turn,
    quartersSinceDecision: 0,
    followupMilestoneDone: false,
  };

  if (branch === 'partner') {
    const cost = getFloristPartnerCost(state);
    if (state.cash < cost) {
      return { ok: false, message: `合资盘冷库资金不足（需 ${formatMoney(cost)}）`, state };
    }
    const notice = `【合伙守店】你出 ${formatMoney(cost)} 和林穗一起盘下冷库守住花房：每季分红 ¥300（追加开窗满 2 季且好感 ≥70 后 ¥500）；林穗好感 +12。`;
    const note = `第 ${state.turn} 季：出 ${formatMoney(cost)} 与林穗合资扩冷库守住南风花房。`;
    let next = setArcNpcFavor(state, FLORIST_NPC_ID, curFav + FLORIST_PARTNER_FAVOR);
    next = {
      ...addCash(next, -cost),
      flags: addArcFlag(addArcFlag(next.flags, 'lin_partner'), 'lin_branch_partner'),
      floristArc: {
        ...markNode(arc, 'node5'),
        ...decided,
        stage: 'resolved_partner',
        branch: 'partner',
        unreadNotice: notice,
        memoryNotes: pushArcMemory(arc.memoryNotes, note),
      },
    };
    next = appendArcLog(next, 'event', `【扩冷库与合伙 · 合资守店】${note}`);
    return { ok: true, message: notice, state: next };
  }

  if (branch === 'craft_only') {
    const max = config.skills.find((s) => s.id === 'craft')?.maxLevel ?? 10;
    const skillUp = state.skills.craft >= FLORIST_CRAFT_SKILL_LEVEL;
    const notice = `【只学手艺】不投钱，只学插花手艺：林穗好感 +6${skillUp ? '；手艺 ≥3 再 +1' : ''}。节点 6 收下修枝剪后每季 1 次插花课 + 带徒班。`;
    const note = `第 ${state.turn} 季：不投钱，只跟林穗学插花手艺（好感 +6）。`;
    let next = setArcNpcFavor(state, FLORIST_NPC_ID, curFav + FLORIST_CRAFT_FAVOR);
    next = {
      ...next,
      skills: skillUp
        ? { ...next.skills, craft: Math.min(max, next.skills.craft + 1) }
        : next.skills,
      flags: addArcFlag(addArcFlag(next.flags, 'lin_craft_only'), 'lin_branch_craft_only'),
      floristArc: {
        ...markNode(arc, 'node5'),
        ...decided,
        stage: 'resolved_craft_only',
        branch: 'craft_only',
        unreadNotice: notice,
        memoryNotes: pushArcMemory(arc.memoryNotes, note),
      },
    };
    next = appendArcLog(next, 'event', `【扩冷库与合伙 · 只学手艺】${note}`);
    return { ok: true, message: notice, state: next };
  }

  if (branch === 'wholesale') {
    const cost = getFloristWholesaleCost(state);
    if (state.cash < cost) {
      return { ok: false, message: `签团购冲量资金不足（需 ${formatMoney(cost)}）`, state };
    }
    const followedIn = state.flags.includes('lin_followed_in');
    let next = applyStressDelta(state, config, FLORIST_WHOLESALE_STRESS);
    next = addCash(next, -cost);
    next = setArcNpcFavor(next, FLORIST_NPC_ID, curFav + FLORIST_WHOLESALE_FAVOR);
    let notice = `【团购冲量】${followedIn ? `再补 ${formatMoney(cost)}（此前已跟投 ¥1,000）` : `签下社区鲜花团购，交 ${formatMoney(cost)}`}；林穗好感 +8、压力 +4。第 1 季有纸面回款 +¥500–1,000（未落袋）；满 1 季热度 ≥3 或随机 <0.35 → 团长卷款烂库，损失 ¥2,000–5,000、热度 +2。`;
    let note = `第 ${state.turn} 季：跟着林穗签下社区鲜花团购冲量（投入 ${formatMoney(cost)}）。`;
    let collapsed = false;
    let flags = addArcFlag(addArcFlag(next.flags, 'lin_wholesale'), 'lin_branch_wholesale');
    if (hasFloristLiuBacking(state)) {
      collapsed = true;
      const loss = r.int(FLORIST_WHOLESALE_LOSS_MIN, FLORIST_WHOLESALE_LOSS_MAX);
      next = addCash(next, -loss);
      next = { ...next, stats: { ...next.stats, heat: clamp(next.stats.heat + 2, 0, 100) } };
      notice += ` 刘站长的实锤让烂库判定提前 1 季当场落定：团长卷款，损失 ${formatMoney(loss)}、热度 +2。`;
      note += `刘站长实锤让判定提前 1 季落定：损失 ${formatMoney(loss)}（热度 +2）。`;
      flags = addArcFlag(flags, 'lin_wholesale_collapsed');
    }
    next = {
      ...next,
      flags,
      floristArc: {
        ...markNode(arc, 'node5'),
        ...decided,
        stage: 'resolved_wholesale',
        branch: 'wholesale',
        wholesaleCollapsed: collapsed,
        unreadNotice: notice,
        memoryNotes: pushArcMemory(arc.memoryNotes, note),
      },
    };
    next = appendArcLog(next, 'event', `【扩冷库与合伙 · 团购冲量】${note}`);
    return { ok: true, message: notice, state: next };
  }

  // split
  const notice = '【切割各顾各】「花房是你自己的事，别把我拉进团购坑里。」林穗点点头，好感 -10、压力 -2。';
  const note = `第 ${state.turn} 季：拒绝和林穗捆绑团购，各顾各的。`;
  let next = applyStressDelta(state, config, -2);
  next = setArcNpcFavor(next, FLORIST_NPC_ID, curFav + FLORIST_SPLIT_FAVOR);
  next = {
    ...next,
    flags: addArcFlag(addArcFlag(next.flags, 'lin_split'), 'lin_branch_split'),
    floristArc: {
      ...markNode(arc, 'node5'),
      ...decided,
      stage: 'resolved_split',
      branch: 'split',
      unreadNotice: notice,
      memoryNotes: pushArcMemory(arc.memoryNotes, note),
    },
  };
  next = appendArcLog(next, 'risk', `【扩冷库与合伙 · 切割】${note}`);
  return { ok: true, message: notice, state: next };
}

export function evaluateFloristArcOnQuarterAdvance(
  state: GameState,
  config: GameConfigBundle,
  rng?: Rng,
): { state: GameState; notice: string | null } {
  const arc = ensureFloristArc(state);
  if (arc.stage === 'unmet') return { state, notice: null };
  const r = rng ?? getRngFromState(state);
  const notes: string[] = [];
  let next = state;
  let cur = arc;

  if (next.flags.includes('lin_bouquet_pending')) {
    next = { ...next, flags: next.flags.filter((f) => f !== 'lin_bouquet_pending') };
    next = applyStressDelta(next, config, -2);
    notes.push('林穗送来一束干花放在门口：「上回谢你喊街坊看店。」（压力 -2）');
  }

  let unlockNotice: string | null = null;
  if (cur.stage === 'acquainted') {
    if (isFloristOpportunityReady(next)) {
      const res = tryUnlockArcOpportunity<FloristArcState>({ ...next, floristArc: cur }, {
        npcId: FLORIST_NPC_ID,
        requiredShifts: 1,
        requiredFavor: FLORIST_NODE5_FAVOR,
        opportunityFlag: 'lin_opportunity_unlocked',
        opportunityStage: 'opportunity_ready',
        opportunityNotice:
          '【重要机会】林穗把冷库报价单摊在花台上：「冷库我想扩一下，你要不要一起？」打开手机或去南风花房回应。',
        opportunityNote: (turn) => `第 ${turn} 季：南风花房要扩冷库，林穗问你要不要合伙。`,
        getArc: ensureFloristArc,
        setArc: setFloristArc,
      });
      next = res.state;
      cur = ensureFloristArc(next);
      unlockNotice = res.notice;
    }
  } else if (cur.stage === 'resolved_partner') {
    const q = cur.quartersSinceDecision + 1;
    const high = q >= 2 && getNpcFavorability(next, FLORIST_NPC_ID) >= FLORIST_NODE6_FAVOR;
    const dividend =
      cur.partnerExpanded && high ? FLORIST_PARTNER_DIVIDEND_HIGH : FLORIST_PARTNER_DIVIDEND;
    next = addCash(next, dividend, true);
    cur = { ...cur, quartersSinceDecision: q, totalEarned: cur.totalEarned + dividend };
    notes.push(`南风花房合伙分红 +${formatMoney(dividend)}`);
    if (high && !next.flags.includes('lin_ending_bloom')) {
      next = { ...next, flags: addArcFlag(next.flags, 'lin_ending_bloom') };
      cur = {
        ...cur,
        memoryNotes: pushArcMemory(
          cur.memoryNotes,
          `第 ${next.turn} 季：合伙守店满 2 季、林穗好感 ≥70——玻璃窗后的南风花房四季常开。`,
        ),
      };
      notes.push('玻璃窗后的南风花房四季常开');
    }
  } else if (cur.stage === 'resolved_craft_only') {
    const q = cur.quartersSinceDecision + 1;
    cur = { ...cur, quartersSinceDecision: q };
    const favor = getNpcFavorability(next, FLORIST_NPC_ID);
    const practiced = (cur.craftSessions ?? 0) >= 2 || next.skills.craft >= 5;
    if (
      q >= 2 &&
      favor >= FLORIST_NODE6_FAVOR &&
      practiced &&
      !next.flags.includes('lin_ending_vase')
    ) {
      next = { ...next, flags: addArcFlag(next.flags, 'lin_ending_vase') };
      cur = {
        ...cur,
        memoryNotes: pushArcMemory(
          cur.memoryNotes,
          `第 ${next.turn} 季：只学手艺满 2 季——花房窗台永远给你留着一枝鲜花。`,
        ),
      };
      notes.push('花房窗台永远给你留着一枝鲜花');
    }
  } else if (cur.stage === 'resolved_wholesale') {
    const q = cur.quartersSinceDecision + 1;
    cur = { ...cur, quartersSinceDecision: q };
    if (!cur.wholesaleCollapsed) {
      if (q === 1) {
        const paper = r.int(FLORIST_WHOLESALE_PAPER_MIN, FLORIST_WHOLESALE_PAPER_MAX);
        cur = { ...cur, paperDividendTotal: (cur.paperDividendTotal ?? 0) + paper };
        notes.push(`鲜花团购纸面回款 +${formatMoney(paper)}（记账未落袋）`);
      }
      const collapsed =
        next.stats.heat >= 3 || r.next() < FLORIST_WHOLESALE_COLLAPSE_CHANCE;
      if (collapsed) {
        const loss = r.int(FLORIST_WHOLESALE_LOSS_MIN, FLORIST_WHOLESALE_LOSS_MAX);
        next = addCash(next, -loss);
        next = {
          ...next,
          stats: { ...next.stats, heat: clamp(next.stats.heat + 2, 0, 100) },
          flags: addArcFlag(next.flags, 'lin_wholesale_collapsed'),
        };
        cur = {
          ...cur,
          wholesaleCollapsed: true,
          memoryNotes: pushArcMemory(
            cur.memoryNotes,
            `第 ${next.turn} 季：团长卷款烂库，损失 ${formatMoney(loss)}（热度 +2）。`,
          ),
        };
        notes.push(`团长卷款烂库：损失 ${formatMoney(loss)}（热度 +2）`);
      }
    }
    if (cur.wholesaleCollapsed && !next.flags.includes('lin_ending_wither')) {
      next = { ...next, flags: addArcFlag(next.flags, 'lin_ending_wither') };
      notes.push('残花装箱：花房冷库空了一半');
    }
  } else if (cur.stage === 'resolved_split') {
    const q = cur.quartersSinceDecision + 1;
    cur = { ...cur, quartersSinceDecision: q };
    if (q >= 1 && !next.flags.includes('lin_ending_wither')) {
      next = { ...next, flags: addArcFlag(next.flags, 'lin_ending_wither') };
      cur = {
        ...cur,
        memoryNotes: pushArcMemory(
          cur.memoryNotes,
          `第 ${next.turn} 季：切割满 1 季，南风花房门前石板干了。`,
        ),
      };
      notes.push('南风花房门前石板干了，林穗收拾了花桶');
    }
  }

  next = { ...next, floristArc: cur };
  const note = notes.length > 0 ? `【林穗】${notes.join('；')}。` : null;
  if (note) {
    const risky = notes.some((n) => n.includes('损失') || n.includes('卷款'));
    next = appendArcLog(next, risky ? 'risk' : 'income', note);
  }
  if (unlockNotice) {
    next = { ...next, floristArc: { ...ensureFloristArc(next), unreadNotice: unlockNotice } };
    return { state: next, notice: unlockNotice };
  }
  return { state: next, notice: note };
}

export function clearFloristUnreadNotice(state: GameState): GameState {
  return clearArcUnreadNotice(state, getRawFloristArc, setFloristArc);
}

export function getFloristArcOverview(
  state: GameState,
  _config: GameConfigBundle,
): FloristArcOverview {
  const arc = ensureFloristArc(state);
  const fav = getNpcFavorability(state, FLORIST_NPC_ID);
  const tier = getFloristFavorTier(fav);

  const stageMeta: Record<FloristArcStage, { stageLabel: string; npcStatusLabel: string }> = {
    unmet: { stageLabel: '尚未结识', npcStatusLabel: '南风花房店主' },
    acquainted: { stageLabel: '花桶边的熟人', npcStatusLabel: '南风花房' },
    opportunity_ready: { stageLabel: '扩冷库待抉择', npcStatusLabel: '等你回话' },
    resolved_partner: { stageLabel: '合伙守店', npcStatusLabel: '花房合伙人' },
    resolved_craft_only: { stageLabel: '只学手艺', npcStatusLabel: '花艺师' },
    resolved_wholesale: { stageLabel: '团购冲量', npcStatusLabel: '供货方' },
    resolved_split: { stageLabel: '切割各顾各', npcStatusLabel: '旧识' },
  };

  let unlockHint = '';
  if (arc.stage === 'unmet') {
    unlockHint = '去南风花房清晨卸花桶，即可结识林穗。';
  } else if (arc.stage === 'acquainted') {
    const steps: string[] = [];
    if (!arc.nodesDone.includes('node2')) steps.push('节点 2 婚庆大单（第 3 季起 · 好感 ≥30）');
    if (!arc.nodesDone.includes('node4')) steps.push('节点 4 冷库团购（第 4 季起 · 好感 ≥50 · 完成节点 2）');
    unlockHint = `推进至第 5 季并满足：好感 ${fav}/${FLORIST_NODE5_FAVOR}、完成节点 4。${steps.length ? `待办：${steps.join('；')}。` : ''}`;
  } else if (arc.stage === 'opportunity_ready') {
    unlockHint = '请在下方或南风花房回应林穗的扩冷库邀约（4 种不可逆分支）。';
  } else if (arc.stage === 'resolved_partner') {
    unlockHint = `合伙守店第 ${arc.quartersSinceDecision} 季 · 累计分红 ${formatMoney(arc.totalEarned)}`;
  } else if (arc.stage === 'resolved_craft_only') {
    unlockHint = `只学手艺第 ${arc.quartersSinceDecision} 季 · 插花课/带徒累计 ${arc.craftSessions ?? 0} 次`;
  } else if (arc.stage === 'resolved_wholesale') {
    unlockHint = arc.wholesaleCollapsed
      ? `团购已烂库第 ${arc.quartersSinceDecision} 季 · 纸面回款 ${formatMoney(arc.paperDividendTotal ?? 0)}（未落袋）`
      : `团购冲量第 ${arc.quartersSinceDecision} 季 · 纸面回款 ${formatMoney(arc.paperDividendTotal ?? 0)}（未落袋）`;
  } else {
    unlockHint = `切割第 ${arc.quartersSinceDecision} 季 · 不再有花房长线邀约`;
  }

  const activeEffects: string[] = [];
  if (arc.stage === 'acquainted' || arc.stage === 'opportunity_ready') {
    activeEffects.push(
      `顶班：每季 1 次（早班 ¥60–¥130 / 节庆高峰 ¥80–¥160，当前${tier === 'low' ? '低' : tier === 'mid' ? '中' : '高'}档）`,
      '好感三档：低 0–29 / 中 30–69 / 高 70–100',
    );
  } else if (arc.stage === 'resolved_partner') {
    activeEffects.push(arc.partnerExpanded ? '合伙分红 每季 ¥300 → 满 2 季后 ¥500' : '合伙分红 每季 ¥300');
  } else if (arc.stage === 'resolved_craft_only') {
    activeEffects.push('每季 1 次插花课（手艺 +1、压力 -5、好感 +4）', '每季 1 班带徒班 ¥60–¥160');
  } else if (arc.stage === 'resolved_wholesale') {
    activeEffects.push(arc.wholesaleCollapsed ? '团长卷款烂库' : '纸面回款未落袋（满 1 季判定烂库）');
  }
  if (state.flags.includes('lin_contract_ok')) activeEffects.push('节点 5 合资成本 -¥1,000（合同核过）');
  if (state.flags.includes('chen_branch_contract') || state.flags.includes('chen_branch_keep_agent')) {
    activeEffects.push('陈姐街坊价：节点 5 合资成本再 -¥1,000');
  }
  if (state.flags.includes('chen_branch_broker')) activeEffects.push('陈姐介绍收房：成本 +¥500');
  if (state.flags.includes('lin_rumor_hard_evidence')) activeEffects.push('刘站长实锤：烂库判定提前 1 季、节点 6 追回 +¥500');

  const blocked = arc.branch === 'split' || !!arc.wholesaleCollapsed;
  const base = buildNpcArcOverview(state, {
    npcId: FLORIST_NPC_ID,
    npcTitle: '林穗 · 南风花房店主',
    arc,
    stage: arc.stage,
    stageMeta,
    requiredShifts: 1,
    requiredFavor: FLORIST_NODE5_FAVOR,
    unlockHint,
    totalEarned: arc.totalEarned,
    penaltyCount: arc.wholesaleCollapsed ? 1 : 0,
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
