import type {
  DayuArcBranch,
  DayuArcStage,
  DayuArcState,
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

/** 大宇：山茶咖啡店员（老同学） */
export const DAYU_NPC_ID = 'old_classmate';
export const DAYU_CHEN_NPC_ID = 'landlord';
export const DAYU_ZHOU_NPC_ID = 'district_cop';

/** 节点门槛：第 3 季 / 第 4 季 / 第 5 季 / 节点 6 好感（分支 d 例外） */
export const DAYU_NODE2_TURN = 3;
export const DAYU_NODE3_TURN = 3;
export const DAYU_NODE4_TURN = 4;
export const DAYU_NODE5_TURN = 5;
export const DAYU_NODE2_FAVOR = 30;
export const DAYU_NODE3_FAVOR = 35;
export const DAYU_NODE4_FAVOR = 50;
export const DAYU_NODE5_FAVOR = 60;
export const DAYU_NODE6_FAVOR = 70;
export const DAYU_NODE6_SPLIT_FAVOR = 40;
/** 老周交汇：已结识老周（好感 ≥35） */
export const DAYU_ZHOU_CROSSOVER_FAVOR = 35;

/** 节点 2 · 内部消息 */
export const DAYU_VC_BET = 200;
export const DAYU_VC_WARNED_BONUS = 4;
/** 节点 4 · 加盟商的电话 */
export const DAYU_LOAN_AMOUNT = 500;
export const DAYU_FOLLOW_INVEST = 1000;
/** 节点 5 · 分支 a 合资盘店 */
export const DAYU_PARTNER_COST_MID = 6000;
export const DAYU_PARTNER_COST_HIGH = 3000;
export const DAYU_PARTNER_CONTRACT_OFF = 1000;
export const DAYU_PARTNER_CHEN_OFF = 1000;
export const DAYU_PARTNER_CHEN_BROKER_EXTRA = 500;
export const DAYU_PARTNER_FAVOR = 12;
/** 节点 5 · 分支 b 只做手艺 */
export const DAYU_CRAFT_FAVOR = 6;
export const DAYU_CRAFT_COOKING_LEVEL = 3;
/** 节点 5 · 分支 c 跟着追风口 */
export const DAYU_FRANCHISE_COST = 2000;
export const DAYU_FRANCHISE_TOPUP = 1000;
export const DAYU_FRANCHISE_FAVOR = 8;
export const DAYU_FRANCHISE_STRESS = 4;
export const DAYU_FRANCHISE_PAPER_MIN = 500;
export const DAYU_FRANCHISE_PAPER_MAX = 1000;
export const DAYU_FRANCHISE_COLLAPSE_CHANCE = 0.35;
export const DAYU_FRANCHISE_COLLAPSE_HEAT = 3;
export const DAYU_FRANCHISE_LOSS_MIN = 2000;
export const DAYU_FRANCHISE_LOSS_MAX = 5000;
/** 节点 5 · 分支 d 拆伙 */
export const DAYU_SPLIT_FAVOR = -10;
/** 节点 6 · 半年后 */
export const DAYU_FINALE_EXPAND_COST = 1000;
export const DAYU_FINALE_RECOVER_MIN = 1000;
export const DAYU_FINALE_RECOVER_MAX = 2000;
export const DAYU_FINALE_ZHOU_RECOVER_BONUS = 500;
export const DAYU_FINALE_HELP_STAMINA = 6;
export const DAYU_FINALE_FAVOR_HELP = 6;
export const DAYU_FINALE_FAVOR_COFFEE = 4;
export const DAYU_FINALE_FAVOR_DECLINE = 2;
export const DAYU_FINALE_FAVOR_IGNORE = -2;
/** 分支 a 每季分红：¥300，满 2 季且好感 ≥70 后取高值 ¥500（需节点 6 追加开窗口） */
export const DAYU_PARTNER_DIVIDEND = 300;
export const DAYU_PARTNER_DIVIDEND_HIGH = 500;
/** 分支 b 收下后每季手冲课 / 带徒班 */
export const DAYU_TEACH_CRAFT_FAVOR = 4;
export const DAYU_TEACH_CRAFT_STRESS = -5;
export const DAYU_TEACH_CRAFT_MINUTES = 45;
export const DAYU_TEACH_CLASS_MINUTES = 180;

export type DayuFavorTier = 'low' | 'mid' | 'high';

/** 好感三档：低 0–29 / 中 30–69 / 高 70–100 */
export function getDayuFavorTier(favor: number): DayuFavorTier {
  if (favor <= 29) return 'low';
  if (favor <= 69) return 'mid';
  return 'high';
}

/** 节点 3 · 顶早班：低/中/高好感取档 ¥60 / ¥90 / ¥130 */
export const DAYU_MORNING_PAY: Record<DayuFavorTier, number> = { low: 60, mid: 90, high: 130 };
/** 节点 3 · 顶午市高峰班：低/中/高好感取档 ¥80 / ¥120 / ¥160（厨艺 ≥3 再 +¥10，封顶 ¥160） */
export const DAYU_LUNCH_PAY: Record<DayuFavorTier, number> = { low: 80, mid: 120, high: 160 };
export const DAYU_LUNCH_COOKING_LEVEL = 3;
export const DAYU_LUNCH_COOKING_BONUS = 10;
export const DAYU_LUNCH_PAY_CAP = 160;
/** 分支 b 带徒班：每季 1 班 ¥60–¥160（低/中/高好感取档） */
export const DAYU_TEACH_PAY: Record<DayuFavorTier, number> = { low: 60, mid: 110, high: 160 };

/** 顶早班班次费（低/中/高好感取档） */
export function getDayuMorningPay(state: GameState): number {
  return DAYU_MORNING_PAY[getDayuFavorTier(getNpcFavorability(state, DAYU_NPC_ID))];
}

/** 顶午市高峰班班次费：低/中/高取档，厨艺 ≥3 再 +¥10，封顶 ¥160 */
export function getDayuLunchPay(state: GameState): number {
  const base = DAYU_LUNCH_PAY[getDayuFavorTier(getNpcFavorability(state, DAYU_NPC_ID))];
  const bonus = state.skills.cooking >= DAYU_LUNCH_COOKING_LEVEL ? DAYU_LUNCH_COOKING_BONUS : 0;
  return Math.min(DAYU_LUNCH_PAY_CAP, base + bonus);
}

/** 带徒班班次费（低/中/高好感取档） */
export function getDayuTeachPay(state: GameState): number {
  return DAYU_TEACH_PAY[getDayuFavorTier(getNpcFavorability(state, DAYU_NPC_ID))];
}

/**
 * 节点 5 分支 a 合资盘店成本：
 * 中好感（30–69）¥6,000 / 高好感（70–100）¥3,000；
 * 节点 4 对过合同（dayu_contract_ok）再 -¥1,000；
 * 陈姐交汇：整栋承包 / 劝留找代管再 -¥1,000，介绍收房 +¥500。
 */
export function getDayuPartnerCost(state: GameState): number {
  const tier = getDayuFavorTier(getNpcFavorability(state, DAYU_NPC_ID));
  let cost = tier === 'high' ? DAYU_PARTNER_COST_HIGH : DAYU_PARTNER_COST_MID;
  if (state.flags.includes('dayu_contract_ok')) cost -= DAYU_PARTNER_CONTRACT_OFF;
  if (
    state.flags.includes('chen_branch_contract') ||
    state.flags.includes('chen_branch_keep_agent')
  ) {
    cost -= DAYU_PARTNER_CHEN_OFF;
  }
  if (state.flags.includes('chen_branch_broker')) cost += DAYU_PARTNER_CHEN_BROKER_EXTRA;
  return Math.max(0, cost);
}

/** 节点 5 分支 c 跟风签加盟：现金 -¥2,000；节点 4 已跟投 ¥1,000（dayu_followed_in）则再补 ¥1,000 */
export function getDayuFranchiseCost(state: GameState): number {
  return state.flags.includes('dayu_followed_in') ? DAYU_FRANCHISE_TOPUP : DAYU_FRANCHISE_COST;
}

/** 老周交汇：已结识老周（好感 ≥35） */
export function hasDayuZhouBacking(state: GameState): boolean {
  return getNpcFavorability(state, DAYU_ZHOU_NPC_ID) >= DAYU_ZHOU_CROSSOVER_FAVOR;
}

export type DayuInteractionId =
  | 'dayu_node2_check'
  | 'dayu_node2_warn'
  | 'dayu_node2_bet'
  | 'dayu_cover_morning'
  | 'dayu_cover_lunch'
  | 'dayu_cover_neighbor'
  | 'dayu_node4_contract'
  | 'dayu_node4_loan'
  | 'dayu_node4_rumor'
  | 'dayu_node4_follow'
  | 'dayu_finale_a_expand'
  | 'dayu_finale_a_hold'
  | 'dayu_finale_b_accept'
  | 'dayu_finale_b_decline'
  | 'dayu_finale_c_help'
  | 'dayu_finale_c_ignore'
  | 'dayu_finale_d_coffee'
  | 'dayu_finale_d_cold'
  | 'dayu_teach_craft'
  | 'dayu_teach_class';

export interface DayuArcResult {
  ok: boolean;
  message: string;
  state: GameState;
}

export interface DayuArcOverview extends NpcArcOverview<DayuArcStage, DayuArcBranch> {
  totalEarned: number;
  paperDividendTotal: number;
  craftSessions: number;
}

const getRawDayuArc = (state: GameState): DayuArcState | undefined => state.dayuArc;
const setDayuArc = (state: GameState, dayuArc: DayuArcState): GameState => ({ ...state, dayuArc });

export function ensureDayuArc(state: GameState): DayuArcState {
  const existing = state.dayuArc;
  const base = normalizeArcBase<DayuArcBranch>(existing, 'unmet');
  if (!existing && state.dayuShift?.followupReceipt) {
    // 旧存档：已完成节点 1 回访邀约但还没有 dayuArc → 直接进入 acquainted
    return {
      ...base,
      stage: 'acquainted',
      workShiftsCount: Math.max(1, base.workShiftsCount),
      metTurn: state.dayuShift.turn + 1,
      nodesDone: ['followup'],
      totalEarned: 0,
      partnerExpanded: false,
      franchiseCollapsed: false,
      paperDividendTotal: 0,
      craftSessions: 0,
    };
  }
  return {
    ...base,
    stage: (base.stage as DayuArcStage) ?? 'unmet',
    totalEarned: existing?.totalEarned ?? 0,
    nodesDone: Array.isArray(existing?.nodesDone) ? existing.nodesDone : [],
    partnerExpanded: existing?.partnerExpanded ?? false,
    franchiseCollapsed: existing?.franchiseCollapsed ?? false,
    paperDividendTotal: existing?.paperDividendTotal ?? 0,
    finaleChoice: existing?.finaleChoice,
    craftSessions: existing?.craftSessions ?? 0,
  };
}

/** 节点 2 · 吧台角落的“内部消息”：第 3 季起、好感 ≥30、回访完成 */
export function isDayuNode2Available(state: GameState): boolean {
  const arc = ensureDayuArc(state);
  if (arc.stage !== 'acquainted' || arc.nodesDone.includes('node2')) return false;
  if (!arc.nodesDone.includes('followup')) return false;
  return (
    state.turn >= DAYU_NODE2_TURN && getNpcFavorability(state, DAYU_NPC_ID) >= DAYU_NODE2_FAVOR
  );
}

/** 节点 3 · 代班：第 3 季起、好感 ≥35、每季 1 次（可重复、不计节点进度） */
export function isDayuCoverAvailable(state: GameState): boolean {
  const arc = ensureDayuArc(state);
  if (arc.stage !== 'acquainted' && arc.stage !== 'opportunity_ready') return false;
  if (state.turn < DAYU_NODE3_TURN) return false;
  if (getNpcFavorability(state, DAYU_NPC_ID) < DAYU_NODE3_FAVOR) return false;
  return (state.npcVisitedTurns?.dayu_cover ?? -1) !== state.turn;
}

/** 节点 4 · 加盟商的电话：第 4 季起、好感 ≥50、完成节点 2 */
export function isDayuNode4Available(state: GameState): boolean {
  const arc = ensureDayuArc(state);
  if (arc.stage !== 'acquainted' || arc.nodesDone.includes('node4')) return false;
  if (!arc.nodesDone.includes('node2')) return false;
  return (
    state.turn >= DAYU_NODE4_TURN && getNpcFavorability(state, DAYU_NPC_ID) >= DAYU_NODE4_FAVOR
  );
}

/** 节点 5 · 续租与合伙人：第 5 季起、好感 ≥60、完成节点 4 */
export function isDayuOpportunityReady(state: GameState): boolean {
  const arc = ensureDayuArc(state);
  if (arc.stage !== 'acquainted') return false;
  return (
    arc.nodesDone.includes('node4') &&
    state.turn >= DAYU_NODE5_TURN &&
    getNpcFavorability(state, DAYU_NPC_ID) >= DAYU_NODE5_FAVOR
  );
}

/** 节点 6 · 半年后（收束）：节点 5 后满 1 季、好感 ≥70（分支 d 例外：≥40）；分支 c 需跑路判定已落定 */
export function isDayuFinaleAvailable(state: GameState): boolean {
  const arc = ensureDayuArc(state);
  if (!arc.stage.startsWith('resolved_') || arc.nodesDone.includes('node6')) return false;
  if (arc.quartersSinceDecision < 1) return false;
  const fav = getNpcFavorability(state, DAYU_NPC_ID);
  if (arc.branch === 'split') return fav >= DAYU_NODE6_SPLIT_FAVOR;
  if (arc.branch === 'franchise' && !arc.franchiseCollapsed) return false;
  return fav >= DAYU_NODE6_FAVOR;
}

/** 分支 b 收下手艺课后：每季 1 次手冲课 / 1 班带徒班 */
export function isDayuCraftTeachingUnlocked(state: GameState): boolean {
  const arc = ensureDayuArc(state);
  return (
    arc.stage === 'resolved_craft_only' &&
    arc.nodesDone.includes('node6') &&
    arc.finaleChoice === 'a'
  );
}

function markNode(arc: DayuArcState, key: string): DayuArcState {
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

/** 扣体力/精力、按行动推进城市时钟 */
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

export function interactWithDayu(
  state: GameState,
  config: GameConfigBundle,
  actionId: DayuInteractionId,
  rng?: Rng,
): DayuArcResult {
  const arc = ensureDayuArc(state);
  const r = rng ?? getRngFromState(state);
  const visited = state.npcVisitedTurns ?? {};
  const fav = getNpcFavorability(state, DAYU_NPC_ID);

  // ── 节点 2 · 吧台角落的“内部消息” ──────────────────────────────
  if (
    actionId === 'dayu_node2_check' ||
    actionId === 'dayu_node2_warn' ||
    actionId === 'dayu_node2_bet'
  ) {
    if (!isDayuNode2Available(state)) {
      return { ok: false, message: '吧台角落眼下没有“内部消息”（第 3 季起、好感 ≥30、回访完成）。', state };
    }
    let next = state;
    let delta = 0;
    let flag = '';
    let notice = '';
    let kind: 'event' | 'risk' | 'info' = 'event';
    if (actionId === 'dayu_node2_check') {
      // 陪听招商会看合同：60 分钟、体力 -4、压力 +2、好感 +4
      next = applyStressDelta(spend(state, config, { actionId, stamina: 4 }), config, 2);
      delta = 4;
      flag = 'dayu_vc_checked';
      notice =
        '陪大宇去听了那场招商会，把合同逐页看完：「保证金 ¥3,000 先交，返点写得倒好听，风险全在加盟商这边。」';
    } else if (actionId === 'dayu_node2_warn') {
      // 直说“像割加盟商韭菜，别碰”：10 分钟、压力 -1、好感 -3
      next = applyStressDelta(spend(state, config, { actionId }), config, -1);
      delta = -3;
      flag = 'dayu_vc_warned';
      kind = 'info';
      notice = '你直说：「像割加盟商韭菜，别碰。」大宇脸上的笑僵了一下，没接话。';
    } else {
      if (state.cash < DAYU_VC_BET) {
        return { ok: false, message: `借他试水需 ${formatMoney(DAYU_VC_BET)}`, state };
      }
      next = addCash(spend(state, config, { actionId }), -DAYU_VC_BET);
      delta = 6;
      flag = 'dayu_vc_smallbet';
      notice = `借了大宇 ${formatMoney(DAYU_VC_BET)} 试水，他当场转给那个“城市合伙人”：「就当交个学费。」`;
    }
    next = setArcNpcFavor(next, DAYU_NPC_ID, fav + delta);
    next = {
      ...next,
      flags: addArcFlag(next.flags, flag),
      dayuArc: {
        ...markNode(arc, 'node2'),
        memoryNotes: pushArcMemory(arc.memoryNotes, `第 ${state.turn} 季：${notice}`),
      },
    };
    next = appendArcLog(next, kind, `【内部消息】${notice}（大宇好感 ${signed(delta)}）`);
    return { ok: true, message: `${notice} · 大宇好感 ${signed(delta)}`, state: next };
  }

  // ── 节点 3 · 代班（每季 1 次，可重复、不计节点进度） ─────────────
  if (
    actionId === 'dayu_cover_morning' ||
    actionId === 'dayu_cover_lunch' ||
    actionId === 'dayu_cover_neighbor'
  ) {
    if (!isDayuCoverAvailable(state)) {
      if ((visited.dayu_cover ?? -1) === state.turn) {
        return { ok: false, message: '本季已经替大宇代过班了。', state };
      }
      return { ok: false, message: '大宇眼下没有班要代（第 3 季起、好感 ≥35）。', state };
    }
    if (actionId === 'dayu_cover_neighbor') {
      // 帮找街坊代班（问周姨/马叔）：20 分钟、无班次费、好感 +2、周姨或马叔好感 +1
      const neighbor = r.next() < 0.5 ? 'neighbor_mei' : 'neighbor_ma';
      const neighborName = neighbor === 'neighbor_mei' ? '周姨' : '马叔';
      let next = spend(state, config, { actionId });
      next = setArcNpcFavor(next, DAYU_NPC_ID, fav + 2);
      next = setArcNpcFavor(next, neighbor, getNpcFavorability(next, neighbor) + 1);
      next = {
        ...next,
        flags: addArcFlag(next.flags, 'dayu_breakfast_pending'),
        npcVisitedTurns: { ...visited, dayu_cover: state.turn },
        dayuArc: {
          ...arc,
          memoryNotes: pushArcMemory(
            arc.memoryNotes,
            `第 ${state.turn} 季：帮大宇问了${neighborName}，答应来替下一个班（大宇好感 +2，${neighborName}好感 +1）。`,
          ),
        },
      };
      next = appendArcLog(
        next,
        'info',
        `【代班 · 找街坊】帮大宇问了${neighborName}，答应来替班；大宇好感 +2，${neighborName}好感 +1。下一季大宇会多带一份早点。`,
      );
      return {
        ok: true,
        message: `帮大宇问了${neighborName}代班：大宇好感 +2 · ${neighborName}好感 +1 · 下一季大宇多带一份早点`,
        state: next,
      };
    }
    const morning = actionId === 'dayu_cover_morning';
    if (state.stats.energy < 1) return { ok: false, message: '精力不足', state };
    const pay = morning ? getDayuMorningPay(state) : getDayuLunchPay(state);
    const favorGain = morning ? 4 : 6;
    let next = spend(state, config, {
      actionId,
      energy: 1,
      stamina: morning ? 8 : 10,
    });
    next = applyStressDelta(next, config, morning ? 2 : 3);
    next = addCash(next, pay, true);
    next = setArcNpcFavor(next, DAYU_NPC_ID, fav + favorGain);
    next = {
      ...next,
      npcVisitedTurns: { ...visited, dayu_cover: state.turn },
      partTimeIncomeThisTurn: (next.partTimeIncomeThisTurn ?? 0) + pay,
      dayuArc: {
        ...arc,
        totalEarned: arc.totalEarned + pay,
        memoryNotes: pushArcMemory(
          arc.memoryNotes,
          `第 ${state.turn} 季：替大宇顶${morning ? '早班' : '午市高峰班'}（班次费 ${formatMoney(pay)}，大宇好感 +${favorGain}）。`,
        ),
      },
    };
    const label = morning ? '早班' : '午市高峰班';
    next = appendArcLog(
      next,
      'income',
      `【代班 · ${label}】班次费 +${formatMoney(pay)}（低/中/高好感取档），大宇好感 +${favorGain}。`,
    );
    return {
      ok: true,
      message: `替大宇顶${label}：+${formatMoney(pay)} · 精力 -1 · 体力 -${morning ? 8 : 10} · 压力 +${morning ? 2 : 3} · 大宇好感 +${favorGain}`,
      state: next,
    };
  }

  // ── 节点 4 · 加盟商的电话 ──────────────────────────────────────
  if (
    actionId === 'dayu_node4_contract' ||
    actionId === 'dayu_node4_loan' ||
    actionId === 'dayu_node4_rumor' ||
    actionId === 'dayu_node4_follow'
  ) {
    if (!isDayuNode4Available(state)) {
      return { ok: false, message: '加盟商的电话还没打到大宇这儿（第 4 季起、好感 ≥50、完成节点 2）。', state };
    }
    let next = state;
    let delta = 0;
    let flag = '';
    let notice = '';
    if (actionId === 'dayu_node4_contract') {
      // 逐条对合同：90 分钟、体力 -6、压力 +1、好感 +8、dayu_contract_ok
      next = applyStressDelta(spend(state, config, { actionId, stamina: 6 }), config, 1);
      delta = 8;
      flag = 'dayu_contract_ok';
      notice =
        '你把加盟合同逐条对了一遍：加盟费、保证金 ¥3,000–5,000、区域保护全是空话。大宇把笔放下了。';
    } else if (actionId === 'dayu_node4_loan') {
      if (state.cash < DAYU_LOAN_AMOUNT) {
        return { ok: false, message: `周转需 ${formatMoney(DAYU_LOAN_AMOUNT)}`, state };
      }
      // 借他 ¥500 周转劝守店：10 分钟、现金 -500、好感 +5、压力 -2
      next = applyStressDelta(spend(state, config, { actionId }), config, -2);
      next = addCash(next, -DAYU_LOAN_AMOUNT);
      delta = 5;
      flag = 'dayu_stay_loan';
      notice = `借了大宇 ${formatMoney(DAYU_LOAN_AMOUNT)} 周转，劝他先把山茶守住：「老客认的是你这个人。」`;
    } else if (actionId === 'dayu_node4_rumor') {
      // 只告诉风声：30 分钟、好感 +3
      next = spend(state, config, { actionId });
      delta = 3;
      flag = 'dayu_rumor_told';
      notice = '你只把听来的风声告诉大宇：「那帮人收完保证金就开始拉人头，你自己掂量。」';
    } else {
      if (state.cash < DAYU_FOLLOW_INVEST) {
        return { ok: false, message: `跟投需 ${formatMoney(DAYU_FOLLOW_INVEST)}`, state };
      }
      // 跟投 ¥1,000：10 分钟、现金 -1,000、好感 +10、压力 +5
      next = applyStressDelta(spend(state, config, { actionId }), config, 5);
      next = addCash(next, -DAYU_FOLLOW_INVEST);
      delta = 10;
      flag = 'dayu_followed_in';
      notice = `跟投了 ${formatMoney(DAYU_FOLLOW_INVEST)}。大宇拍你肩膀：「够意思，这回咱俩一起上车。」`;
    }
    // 老周交汇：已结识老周（好感 ≥35）时，选 C 额外拿到“别家加盟商堵门”实锤
    let hardEvidence = false;
    if (actionId === 'dayu_node4_rumor' && hasDayuZhouBacking(state)) {
      hardEvidence = true;
      notice +=
        ' 老周在巷口递了句话：「别家加盟商已经堵过门了——先收保证金再拉人头，老套路。」（拿到实锤）';
    }
    // 上回你说得对：此前 dayu_vc_warned 且这次选 A/B/C → 额外好感 +4
    const warnedBonus =
      actionId !== 'dayu_node4_follow' && state.flags.includes('dayu_vc_warned')
        ? DAYU_VC_WARNED_BONUS
        : 0;
    const totalDelta = delta + warnedBonus;
    next = setArcNpcFavor(next, DAYU_NPC_ID, fav + totalDelta);
    next = {
      ...next,
      flags: hardEvidence
        ? addArcFlag(addArcFlag(next.flags, flag), 'dayu_rumor_hard_evidence')
        : addArcFlag(next.flags, flag),
      dayuArc: {
        ...markNode(arc, 'node4'),
        memoryNotes: pushArcMemory(
          arc.memoryNotes,
          `第 ${state.turn} 季：${notice}${warnedBonus ? ' 大宇：「上回你说得对。」（额外好感 +4）' : ''}`,
        ),
      },
    };
    next = appendArcLog(
      next,
      'event',
      `【加盟商的电话】${notice}（大宇好感 ${signed(totalDelta)}${warnedBonus ? '，含“上回你说得对” +4' : ''}）`,
    );
    return {
      ok: true,
      message: `${notice}${warnedBonus ? ' 大宇：「上回你说得对。」' : ''} · 大宇好感 ${signed(totalDelta)}`,
      state: next,
    };
  }

  // ── 节点 6 · 半年后（收束，按分支） ─────────────────────────────
  if (actionId.startsWith('dayu_finale_')) {
    if (!isDayuFinaleAvailable(state)) {
      return { ok: false, message: '半年后的收束还没到（节点 5 后满 1 季、好感达标）。', state };
    }
    const expected: Record<string, DayuArcBranch> = {
      dayu_finale_a_expand: 'partner',
      dayu_finale_a_hold: 'partner',
      dayu_finale_b_accept: 'craft_only',
      dayu_finale_b_decline: 'craft_only',
      dayu_finale_c_help: 'franchise',
      dayu_finale_c_ignore: 'franchise',
      dayu_finale_d_coffee: 'split',
      dayu_finale_d_cold: 'split',
    };
    if (expected[actionId] !== arc.branch) {
      return { ok: false, message: '这不是你和大宇眼下要走的那条路。', state };
    }
    let next = state;
    let notice = '';
    let kind: 'event' | 'risk' | 'info' = 'event';
    let favorDelta = 0;
    const endingFlags: string[] = [];

    if (actionId === 'dayu_finale_a_expand') {
      if (state.cash < DAYU_FINALE_EXPAND_COST) {
        return { ok: false, message: `追加开窗口需 ${formatMoney(DAYU_FINALE_EXPAND_COST)}`, state };
      }
      next = addCash(next, -DAYU_FINALE_EXPAND_COST);
      notice = `追加 ${formatMoney(DAYU_FINALE_EXPAND_COST)} 给山茶加了窗口、添了台磨豆机。每季分红 ¥300 → 满 2 季后 ¥500，招牌添上「老同学」。`;
      endingFlags.push('dayu_ending_light');
    } else if (actionId === 'dayu_finale_a_hold') {
      notice = '守住一家店，不扩。大宇：「一家店守好，比什么都强。」每季分红 ¥300，招牌添上「老同学」。';
      endingFlags.push('dayu_ending_light');
    } else if (actionId === 'dayu_finale_b_accept') {
      notice =
        '收下半包豆子。往后每季来山茶教一次手冲课，再带一班徒弟——山茶的吧台永远给你留着一杯。';
      endingFlags.push('dayu_ending_cup');
    } else if (actionId === 'dayu_finale_b_decline') {
      favorDelta = DAYU_FINALE_FAVOR_DECLINE;
      kind = 'info';
      notice = '婉拒了，只当熟客。大宇：「行，那我有好豆子还给你留着。」';
    } else if (actionId === 'dayu_finale_c_help') {
      if (state.stats.stamina < DAYU_FINALE_HELP_STAMINA) {
        return { ok: false, message: '体力不足', state };
      }
      const base = r.int(DAYU_FINALE_RECOVER_MIN, DAYU_FINALE_RECOVER_MAX);
      const zhouBonus = hasDayuZhouBacking(state) ? DAYU_FINALE_ZHOU_RECOVER_BONUS : 0;
      const recover = base + zhouBonus;
      next = {
        ...next,
        stats: {
          ...next.stats,
          stamina: clamp(next.stats.stamina - DAYU_FINALE_HELP_STAMINA, 0, next.stats.staminaMax),
        },
      };
      next = addCash(next, recover);
      favorDelta = DAYU_FINALE_FAVOR_HELP;
      notice = `陪大宇去派出所报案、整理转账记录。折腾了半季，追回 ${formatMoney(recover)}${zhouBonus ? `（老周递的实锤多要回 ${formatMoney(zhouBonus)}）` : ''}。大宇把车票塞进兜里：「我去外地闯闯。」`;
      endingFlags.push('dayu_ending_ticket');
    } else if (actionId === 'dayu_finale_c_ignore') {
      favorDelta = DAYU_FINALE_FAVOR_IGNORE;
      kind = 'risk';
      notice = '你没掺和。大宇一个人守着被堵门的山茶，后来把车票塞进兜里走了。';
      endingFlags.push('dayu_ending_ticket');
    } else if (actionId === 'dayu_finale_d_coffee') {
      favorDelta = DAYU_FINALE_FAVOR_COFFEE;
      notice = '你递给他一杯冰美式：「对不住。」大宇接过去，没说话，喝完把杯子洗净放回吧台。';
      endingFlags.push('dayu_ending_ticket');
    } else {
      favorDelta = DAYU_FINALE_FAVOR_IGNORE;
      kind = 'risk';
      notice = '你关了门，没理他。第二天山茶的卷帘门拉了下来。';
      endingFlags.push('dayu_ending_ticket');
    }

    next = setArcNpcFavor(next, DAYU_NPC_ID, fav + favorDelta);
    let flags = next.flags;
    for (const f of endingFlags) flags = addArcFlag(flags, f);
    const finaleChoice: 'a' | 'b' =
      actionId === 'dayu_finale_a_expand' ||
      actionId === 'dayu_finale_a_hold' ||
      actionId === 'dayu_finale_b_accept'
        ? 'a'
        : 'b';
    next = {
      ...next,
      flags,
      dayuArc: {
        ...markNode(arc, 'node6'),
        finaleChoice,
        partnerExpanded: actionId === 'dayu_finale_a_expand' ? true : arc.partnerExpanded,
        memoryNotes: pushArcMemory(
          arc.memoryNotes,
          `第 ${state.turn} 季：${notice}${favorDelta ? `（大宇好感 ${signed(favorDelta)}）` : ''}`,
        ),
      },
    };
    next = appendArcLog(
      next,
      kind,
      `【半年后】${notice}${favorDelta ? `（大宇好感 ${signed(favorDelta)}）` : ''}`,
    );
    return {
      ok: true,
      message: `${notice}${favorDelta ? ` · 大宇好感 ${signed(favorDelta)}` : ''}`,
      state: next,
    };
  }

  // ── 分支 b 收下手艺课后：每季 1 次手冲课 / 1 班带徒班 ──────────
  if (actionId === 'dayu_teach_craft' || actionId === 'dayu_teach_class') {
    if (!isDayuCraftTeachingUnlocked(state)) {
      return { ok: false, message: '收下半包豆子之后，才谈得上每季来教一次课。', state };
    }
    if ((visited[actionId] ?? -1) === state.turn) {
      return {
        ok: false,
        message: actionId === 'dayu_teach_craft' ? '本季已经来教过手冲课了。' : '本季已经带过一班徒弟了。',
        state,
      };
    }
    if (actionId === 'dayu_teach_craft') {
      const max = config.skills.find((s) => s.id === 'cooking')?.maxLevel ?? 10;
      let next = applyStressDelta(state, config, DAYU_TEACH_CRAFT_STRESS);
      next = advanceClockForAction(next, actionId, undefined, config.clock);
      next = {
        ...next,
        skills: { ...next.skills, cooking: Math.min(max, state.skills.cooking + 1) },
        npcVisitedTurns: { ...visited, [actionId]: state.turn },
      };
      next = setArcNpcFavor(next, DAYU_NPC_ID, fav + DAYU_TEACH_CRAFT_FAVOR);
      next = {
        ...next,
        dayuArc: {
          ...arc,
          craftSessions: (arc.craftSessions ?? 0) + 1,
          memoryNotes: pushArcMemory(
            arc.memoryNotes,
            `第 ${state.turn} 季：回山茶教了一堂手冲课（厨艺 +1、压力 -5、大宇好感 +4）。`,
          ),
        },
      };
      next = appendArcLog(
        next,
        'info',
        '【手冲课】回山茶教了一堂手冲课：厨艺 +1、压力 -5、大宇好感 +4。',
      );
      return {
        ok: true,
        message: `手冲课：厨艺 +1 · 压力 -5 · 大宇好感 +${DAYU_TEACH_CRAFT_FAVOR}`,
        state: next,
      };
    }
    if (state.stats.energy < 1) return { ok: false, message: '精力不足', state };
    const pay = getDayuTeachPay(state);
    let next = spend(state, config, { actionId, energy: 1, stamina: 8 });
    next = applyStressDelta(next, config, 2);
    next = addCash(next, pay, true);
    next = {
      ...next,
      npcVisitedTurns: { ...visited, [actionId]: state.turn },
      partTimeIncomeThisTurn: (next.partTimeIncomeThisTurn ?? 0) + pay,
      dayuArc: {
        ...arc,
        totalEarned: arc.totalEarned + pay,
        craftSessions: (arc.craftSessions ?? 0) + 1,
        memoryNotes: pushArcMemory(
          arc.memoryNotes,
          `第 ${state.turn} 季：在山茶带了一班徒弟（班次费 ${formatMoney(pay)}）。`,
        ),
      },
    };
    next = appendArcLog(next, 'income', `【带徒班】带了一班徒弟：班次费 +${formatMoney(pay)}。`);
    return {
      ok: true,
      message: `带徒班：+${formatMoney(pay)} · 精力 -1 · 体力 -8 · 压力 +2`,
      state: next,
    };
  }

  return { ok: false, message: '未知互动', state };
}

export function sendGiftToDayuViaPhone(state: GameState, config: GameConfigBundle): DayuArcResult {
  return sendArcPhoneGift<DayuArcState>(state, config, {
    npcId: DAYU_NPC_ID,
    blockedMessage: '大宇已经离开东桥街，消息发不过去了。',
    isBlocked: (arc) => arc.branch === 'split' || !!arc.franchiseCollapsed,
    note: (turn, giftLabel) =>
      `第 ${turn} 季：通过手机给大宇送去${giftLabel}，他回了个「老同学够意思」，转头在吧台给你留了个靠窗的位置。`,
    getArc: ensureDayuArc,
    setArc: setDayuArc,
  });
}

export function chooseDayuOpportunityBranch(
  state: GameState,
  config: GameConfigBundle,
  branch: DayuArcBranch,
  rng?: Rng,
): DayuArcResult {
  const arc = ensureDayuArc(state);
  if (arc.stage !== 'opportunity_ready') {
    return { ok: false, message: '当前没有待回应的大宇续租与合伙邀约。', state };
  }
  const r = rng ?? getRngFromState(state);
  const curFav = getNpcFavorability(state, DAYU_NPC_ID);
  const decided = {
    decisionTurn: state.turn,
    quartersSinceDecision: 0,
    followupMilestoneDone: false,
  };

  if (branch === 'partner') {
    const cost = getDayuPartnerCost(state);
    if (state.cash < cost) {
      return { ok: false, message: `合资盘店资金不足（需 ${formatMoney(cost)}）`, state };
    }
    const notice = `【合伙守店】你出 ${formatMoney(cost)} 和大宇一起把山茶盘下来：每季分红 ¥300（满 2 季且好感 ≥70 后 ¥500）；大宇好感 +12。陈姐：「大宇那孩子我从小看着长大——山茶那间铺面他要真想盘下来，押金我按街坊价收，别让他去外头借高息。」`;
    const note = `第 ${state.turn} 季：出 ${formatMoney(cost)} 与大宇合资盘下山茶咖啡（合伙守店）。`;
    let next = setArcNpcFavor(state, DAYU_NPC_ID, curFav + DAYU_PARTNER_FAVOR);
    next = {
      ...addCash(next, -cost),
      flags: addArcFlag(addArcFlag(next.flags, 'dayu_partner'), 'dayu_branch_partner'),
      dayuArc: {
        ...markNode(arc, 'node5'),
        ...decided,
        stage: 'resolved_partner',
        branch: 'partner',
        unreadNotice: notice,
        memoryNotes: pushArcMemory(arc.memoryNotes, note),
      },
    };
    next = appendArcLog(next, 'event', `【续租与合伙人 · 合资盘店】${note}`);
    return { ok: true, message: notice, state: next };
  }

  if (branch === 'craft_only') {
    const max = config.skills.find((s) => s.id === 'cooking')?.maxLevel ?? 10;
    const cookUp = state.skills.cooking >= DAYU_CRAFT_COOKING_LEVEL;
    const notice = `【只做手艺】不投钱，只教手艺：大宇好感 +6${cookUp ? '；厨艺 ≥3 再 +1' : ''}。往后每季 1 次手冲课，带徒每季 1 班。`;
    const note = `第 ${state.turn} 季：不投钱，只教大宇手艺（好感 +6）。`;
    let next = setArcNpcFavor(state, DAYU_NPC_ID, curFav + DAYU_CRAFT_FAVOR);
    next = {
      ...next,
      skills: cookUp
        ? { ...next.skills, cooking: Math.min(max, next.skills.cooking + 1) }
        : next.skills,
      flags: addArcFlag(addArcFlag(next.flags, 'dayu_craft_only'), 'dayu_branch_craft_only'),
      dayuArc: {
        ...markNode(arc, 'node5'),
        ...decided,
        stage: 'resolved_craft_only',
        branch: 'craft_only',
        unreadNotice: notice,
        memoryNotes: pushArcMemory(arc.memoryNotes, note),
      },
    };
    next = appendArcLog(next, 'event', `【续租与合伙人 · 只做手艺】${note}`);
    return { ok: true, message: notice, state: next };
  }

  if (branch === 'franchise') {
    const cost = getDayuFranchiseCost(state);
    if (state.cash < cost) {
      return { ok: false, message: `签加盟资金不足（需 ${formatMoney(cost)}）`, state };
    }
    const followedIn = state.flags.includes('dayu_followed_in');
    let next = applyStressDelta(state, config, DAYU_FRANCHISE_STRESS);
    next = addCash(next, -cost);
    next = setArcNpcFavor(next, DAYU_NPC_ID, curFav + DAYU_FRANCHISE_FAVOR);
    let notice = `【跟着追风口】${followedIn ? `再补 ${formatMoney(cost)}（此前已跟投 ¥1,000）` : `签下加盟，交 ${formatMoney(cost)}`}；大宇好感 +8、压力 +4。第 1 季有“纸面分红”+¥500–1,000（记账未落袋）；满 1 季判定：热度 ≥3 或当季结算随机 <0.35 → 新品牌跑路，损失 ¥2,000–5,000、热度 +2。`;
    let note = `第 ${state.turn} 季：跟着大宇签下新品牌加盟（投入 ${formatMoney(cost)}）。`;
    let collapsed = false;
    let flags = addArcFlag(addArcFlag(next.flags, 'dayu_franchise'), 'dayu_branch_franchise');
    if (hasDayuZhouBacking(state)) {
      // 老周交汇：有实锤 → 跑路判定提前 1 季（签约当季即落定）
      collapsed = true;
      const loss = r.int(DAYU_FRANCHISE_LOSS_MIN, DAYU_FRANCHISE_LOSS_MAX);
      next = addCash(next, -loss);
      next = { ...next, stats: { ...next.stats, heat: clamp(next.stats.heat + 2, 0, 100) } };
      notice += ` 老周给的实锤（别家加盟商已堵门）：跑路判定提前 1 季，当场落定——新品牌跑路，损失 ${formatMoney(loss)}、热度 +2。`;
      note += `老周实锤让跑路判定提前 1 季落定：损失 ${formatMoney(loss)}（热度 +2）。`;
      flags = addArcFlag(flags, 'dayu_franchise_collapsed');
    }
    next = {
      ...next,
      flags,
      dayuArc: {
        ...markNode(arc, 'node5'),
        ...decided,
        stage: 'resolved_franchise',
        branch: 'franchise',
        franchiseCollapsed: collapsed,
        unreadNotice: notice,
        memoryNotes: pushArcMemory(arc.memoryNotes, note),
      },
    };
    next = appendArcLog(next, 'event', `【续租与合伙人 · 跟着追风口】${note}`);
    return { ok: true, message: notice, state: next };
  }

  // split：拆伙
  const notice =
    '【拆伙】「你要投自己投，别拉我。」大宇愣了一下，把吧台钥匙收了回去：好感 -10、压力 -2；吧台零工照常 ¥2,400/班、不再有回访邀约。';
  const note = `第 ${state.turn} 季：大宇要拉你投新品牌，你说「你要投自己投，别拉我」，拆伙了。`;
  let next = applyStressDelta(state, config, -2);
  next = setArcNpcFavor(next, DAYU_NPC_ID, curFav + DAYU_SPLIT_FAVOR);
  next = {
    ...next,
    flags: addArcFlag(addArcFlag(next.flags, 'dayu_split'), 'dayu_branch_split'),
    dayuArc: {
      ...markNode(arc, 'node5'),
      ...decided,
      stage: 'resolved_split',
      branch: 'split',
      unreadNotice: notice,
      memoryNotes: pushArcMemory(arc.memoryNotes, note),
    },
  };
  next = appendArcLog(next, 'risk', `【续租与合伙人 · 拆伙】${note}`);
  return { ok: true, message: notice, state: next };
}

/**
 * 季度结算：代班早点的回礼、节点 5 邀约、4 分支的每季结算（合伙分红 / 追风口跑路 / 拆伙 / 手艺）。
 * 返回的 notice 会进入跨季通知；state.cash 的变化由调用方记入结算面板。
 */
export function evaluateDayuArcOnQuarterAdvance(
  state: GameState,
  config: GameConfigBundle,
  rng?: Rng,
): { state: GameState; notice: string | null } {
  const arc = ensureDayuArc(state);
  if (arc.stage === 'unmet') return { state, notice: null };
  const r = rng ?? getRngFromState(state);
  const notes: string[] = [];
  let next = state;
  let cur = arc;

  // ① 节点 3 选 C（帮找街坊代班）：下一季大宇多带一份早点（一次性，压力 -2）
  if (next.flags.includes('dayu_breakfast_pending')) {
    next = { ...next, flags: next.flags.filter((f) => f !== 'dayu_breakfast_pending') };
    next = applyStressDelta(next, config, -2);
    notes.push('大宇多带了一份早点放在吧台：「上回你帮我找人代班，这个算我的。」（压力 -2）');
  }

  // ② 节点 5 邀约（acquainted → opportunity_ready）
  let unlockNotice: string | null = null;
  if (cur.stage === 'acquainted') {
    if (isDayuOpportunityReady(next)) {
      const res = tryUnlockArcOpportunity<DayuArcState>({ ...next, dayuArc: cur }, {
        npcId: DAYU_NPC_ID,
        requiredShifts: 1,
        requiredFavor: DAYU_NODE5_FAVOR,
        opportunityFlag: 'dayu_opportunity_unlocked',
        opportunityStage: 'opportunity_ready',
        opportunityNotice:
          '【重要机会】大宇把山茶的租约摊在吧台上：「房东要续租，我一个人盘不下来——你要不要一起？」打开手机或去山茶咖啡回应。',
        opportunityNote: (turn) => `第 ${turn} 季：山茶咖啡的铺面要续租了，大宇问你要不要一起盘下来。`,
        getArc: ensureDayuArc,
        setArc: setDayuArc,
      });
      next = res.state;
      cur = ensureDayuArc(next);
      unlockNotice = res.notice;
    }
  } else if (cur.stage === 'resolved_partner') {
    // 分支 a：每季分红 ¥300；追加开窗口且满 2 季、好感 ≥70 → ¥500 + 结局「山茶的灯」
    const q = cur.quartersSinceDecision + 1;
    const high = q >= 2 && getNpcFavorability(next, DAYU_NPC_ID) >= DAYU_NODE6_FAVOR;
    const dividend =
      cur.partnerExpanded && high ? DAYU_PARTNER_DIVIDEND_HIGH : DAYU_PARTNER_DIVIDEND;
    next = addCash(next, dividend, true);
    cur = { ...cur, quartersSinceDecision: q, totalEarned: cur.totalEarned + dividend };
    notes.push(`山茶合伙分红 +${formatMoney(dividend)}`);
    if (high && !next.flags.includes('dayu_ending_light')) {
      next = { ...next, flags: addArcFlag(next.flags, 'dayu_ending_light') };
      cur = {
        ...cur,
        memoryNotes: pushArcMemory(
          cur.memoryNotes,
          `第 ${next.turn} 季：合伙守店满 2 季、大宇好感 ≥70——山茶的灯亮到了后半夜，招牌上添了「老同学」三个字。`,
        ),
      };
      notes.push('山茶的灯亮到了后半夜：招牌上添了「老同学」三个字');
    }
  } else if (cur.stage === 'resolved_craft_only') {
    // 分支 b：满 2 季、手冲课/带徒累计 ≥2 次（或厨艺 ≥5）、好感 ≥70 → 结局「留一杯」
    const q = cur.quartersSinceDecision + 1;
    cur = { ...cur, quartersSinceDecision: q };
    const favor = getNpcFavorability(next, DAYU_NPC_ID);
    const practiced = (cur.craftSessions ?? 0) >= 2 || next.skills.cooking >= 5;
    if (
      q >= 2 &&
      favor >= DAYU_NODE6_FAVOR &&
      practiced &&
      !next.flags.includes('dayu_ending_cup')
    ) {
      next = { ...next, flags: addArcFlag(next.flags, 'dayu_ending_cup') };
      cur = {
        ...cur,
        memoryNotes: pushArcMemory(
          cur.memoryNotes,
          `第 ${next.turn} 季：只做手艺满 2 季，手冲课与带徒班没断过——山茶的吧台永远给你留着一杯。`,
        ),
      };
      notes.push('山茶的吧台永远给你留着一杯');
    }
  } else if (cur.stage === 'resolved_franchise') {
    // 分支 c：第 1 季“纸面分红”（记账未落袋）；满 1 季起判定跑路（热度 ≥3 或随机 <0.35）
    const q = cur.quartersSinceDecision + 1;
    cur = { ...cur, quartersSinceDecision: q };
    if (!cur.franchiseCollapsed) {
      if (q === 1) {
        const paper = r.int(DAYU_FRANCHISE_PAPER_MIN, DAYU_FRANCHISE_PAPER_MAX);
        cur = { ...cur, paperDividendTotal: (cur.paperDividendTotal ?? 0) + paper };
        notes.push(`新品牌“纸面分红”+${formatMoney(paper)}（记账未落袋）`);
      }
      const collapsed =
        next.stats.heat >= DAYU_FRANCHISE_COLLAPSE_HEAT ||
        r.next() < DAYU_FRANCHISE_COLLAPSE_CHANCE;
      if (collapsed) {
        const loss = r.int(DAYU_FRANCHISE_LOSS_MIN, DAYU_FRANCHISE_LOSS_MAX);
        next = addCash(next, -loss);
        next = {
          ...next,
          stats: { ...next.stats, heat: clamp(next.stats.heat + 2, 0, 100) },
          flags: addArcFlag(next.flags, 'dayu_franchise_collapsed'),
        };
        cur = {
          ...cur,
          franchiseCollapsed: true,
          memoryNotes: pushArcMemory(
            cur.memoryNotes,
            `第 ${next.turn} 季：新品牌跑路，加盟商堵在山茶门口，损失 ${formatMoney(loss)}（热度 +2）。`,
          ),
        };
        notes.push(`新品牌跑路，加盟商堵门：损失 ${formatMoney(loss)}（热度 +2）`);
      }
    }
    if (cur.franchiseCollapsed && !next.flags.includes('dayu_ending_ticket')) {
      next = { ...next, flags: addArcFlag(next.flags, 'dayu_ending_ticket') };
      notes.push('风口停了：大宇站在关了半扇门的山茶门口，手里攥着一张去外地的车票');
    }
  } else if (cur.stage === 'resolved_split') {
    // 分支 d：满 1 季 → 结局「风口的车票（冷淡版）」
    const q = cur.quartersSinceDecision + 1;
    cur = { ...cur, quartersSinceDecision: q };
    if (q >= 1 && !next.flags.includes('dayu_ending_ticket')) {
      next = { ...next, flags: addArcFlag(next.flags, 'dayu_ending_ticket') };
      cur = {
        ...cur,
        memoryNotes: pushArcMemory(
          cur.memoryNotes,
          `第 ${next.turn} 季：拆伙满 1 季，山茶换了招牌，大宇离开了东桥街。`,
        ),
      };
      notes.push('山茶换了招牌，大宇离开了东桥街');
    }
  }

  next = { ...next, dayuArc: cur };
  const note = notes.length > 0 ? `【大宇】${notes.join('；')}。` : null;
  if (note) {
    const risky = notes.some((n) => n.includes('损失') || n.includes('跑路'));
    next = appendArcLog(next, risky ? 'risk' : 'income', note);
  }
  if (unlockNotice) {
    next = { ...next, dayuArc: { ...ensureDayuArc(next), unreadNotice: unlockNotice } };
    return { state: next, notice: unlockNotice };
  }
  return { state: next, notice: note };
}

export function clearDayuUnreadNotice(state: GameState): GameState {
  return clearArcUnreadNotice(state, getRawDayuArc, setDayuArc);
}

export function getDayuArcOverview(
  state: GameState,
  _config: GameConfigBundle,
): DayuArcOverview {
  const arc = ensureDayuArc(state);
  const fav = getNpcFavorability(state, DAYU_NPC_ID);
  const tier = getDayuFavorTier(fav);

  const stageMeta: Record<DayuArcStage, { stageLabel: string; npcStatusLabel: string }> = {
    unmet: { stageLabel: '尚未回访', npcStatusLabel: '山茶咖啡店员' },
    acquainted: { stageLabel: '吧台边的老同学', npcStatusLabel: '山茶咖啡' },
    opportunity_ready: { stageLabel: '续租与合伙人待抉择', npcStatusLabel: '等你回话' },
    resolved_partner: { stageLabel: '合伙守店', npcStatusLabel: '山茶合伙人' },
    resolved_craft_only: { stageLabel: '只做手艺', npcStatusLabel: '手艺师傅' },
    resolved_franchise: { stageLabel: '跟着追风口', npcStatusLabel: '加盟商' },
    resolved_split: { stageLabel: '拆伙', npcStatusLabel: '老同学' },
  };

  let unlockHint = '';
  if (arc.stage === 'unmet') {
    unlockHint = '在山茶咖啡帮一次忙后，下一季回去看看大宇（回访邀约，好感 ≥25）。';
  } else if (arc.stage === 'acquainted') {
    const steps: string[] = [];
    if (!arc.nodesDone.includes('node2')) steps.push(`节点 2 内部消息（第 3 季起 · 好感 ≥30）`);
    if (!arc.nodesDone.includes('node4')) steps.push(`节点 4 加盟商的电话（第 4 季起 · 好感 ≥50 · 完成节点 2）`);
    unlockHint = `推进至第 5 季并满足：好感 ${fav}/${DAYU_NODE5_FAVOR}、完成节点 4。${steps.length ? `待办：${steps.join('；')}。` : ''}`;
  } else if (arc.stage === 'opportunity_ready') {
    unlockHint = '请在下方或山茶咖啡回应大宇的续租与合伙（4 种不可逆分支）。';
  } else if (arc.stage === 'resolved_partner') {
    unlockHint = `合伙守店第 ${arc.quartersSinceDecision} 季 · 累计分红 ${formatMoney(arc.totalEarned)}`;
  } else if (arc.stage === 'resolved_craft_only') {
    unlockHint = `只做手艺第 ${arc.quartersSinceDecision} 季 · 手冲课/带徒累计 ${arc.craftSessions ?? 0} 次`;
  } else if (arc.stage === 'resolved_franchise') {
    unlockHint = arc.franchiseCollapsed
      ? `新品牌已跑路第 ${arc.quartersSinceDecision} 季 · 纸面分红 ${formatMoney(arc.paperDividendTotal ?? 0)}（未落袋）`
      : `跟着追风口第 ${arc.quartersSinceDecision} 季 · 纸面分红 ${formatMoney(arc.paperDividendTotal ?? 0)}（未落袋）`;
  } else {
    unlockHint = `拆伙第 ${arc.quartersSinceDecision} 季 · 吧台零工照常 ¥2,400/班`;
  }

  const activeEffects: string[] = [];
  if (arc.stage === 'acquainted' || arc.stage === 'opportunity_ready') {
    activeEffects.push(
      `代班：每季 1 次（早班 ¥60–¥130 / 午市 ¥80–¥160，当前${tier === 'low' ? '低' : tier === 'mid' ? '中' : '高'}档）`,
      '好感三档：低 0–29 / 中 30–69 / 高 70–100',
    );
  } else if (arc.stage === 'resolved_partner') {
    activeEffects.push(
      arc.partnerExpanded ? '合伙分红 每季 ¥300 → 满 2 季后 ¥500' : '合伙分红 每季 ¥300',
      '招牌添「老同学」',
    );
  } else if (arc.stage === 'resolved_craft_only') {
    activeEffects.push('每季 1 次手冲课（厨艺 +1、压力 -5、好感 +4）', '每季 1 班带徒班 ¥60–¥160');
  } else if (arc.stage === 'resolved_franchise') {
    activeEffects.push(
      arc.franchiseCollapsed
        ? '新品牌跑路 · 加盟商堵门'
        : '纸面分红记账未落袋（满 1 季判定跑路：热度 ≥3 或随机 <0.35）',
    );
  } else if (arc.stage === 'resolved_split') {
    activeEffects.push('吧台零工照常 ¥2,400/班', '不再有回访邀约');
  }
  if (state.flags.includes('dayu_contract_ok')) activeEffects.push('节点 5 合资成本 -¥1,000（合同核过）');
  if (state.flags.includes('chen_branch_contract') || state.flags.includes('chen_branch_keep_agent')) {
    activeEffects.push('陈姐街坊价：节点 5 合资成本再 -¥1,000');
  }
  if (state.flags.includes('chen_branch_broker')) activeEffects.push('陈姐介绍收房：盘店成本 +¥500');
  if (state.flags.includes('dayu_rumor_hard_evidence')) activeEffects.push('老周实锤：跑路判定提前 1 季、节点 6 追回 +¥500');

  const blocked = arc.branch === 'split' || !!arc.franchiseCollapsed;
  const base = buildNpcArcOverview(state, {
    npcId: DAYU_NPC_ID,
    npcTitle: '大宇 · 山茶咖啡店员',
    arc,
    stage: arc.stage,
    stageMeta,
    requiredShifts: 1,
    requiredFavor: DAYU_NODE5_FAVOR,
    unlockHint,
    totalEarned: arc.totalEarned,
    penaltyCount: arc.franchiseCollapsed ? 1 : 0,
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
