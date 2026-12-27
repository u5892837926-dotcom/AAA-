import type {
  GameConfigBundle,
  GameState,
  RouteIncomeModifier,
  ZhouArcBranch,
  ZhouArcStage,
  ZhouArcState,
} from '../types/game';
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

export const ZHOU_NPC_ID = 'district_cop';
export const ZHOU_PATROL_NIGHT_PAY_MIN = 60;
export const ZHOU_PATROL_NIGHT_PAY_MAX = 90;
export const ZHOU_PATROL_NIGHTS_MIN = 2;
export const ZHOU_PATROL_NIGHTS_MAX = 4;
export const ZHOU_NODE3_FAVOR = 35;
export const ZHOU_NODE4_FAVOR = 50;
export const ZHOU_NODE5_FAVOR = 60;
export const ZHOU_NODE6_FAVOR = 70;
export const ZHOU_BRANCH_B_FAVOR = 70;
export const ZHOU_GRAY_INCOME_THRESHOLD = 8000;
export const ZHOU_GRAY_INCOME_THRESHOLD_CHEN_D = 6000;
export const ZHOU_CAPTAIN_PAY_MIN = 300;
export const ZHOU_CAPTAIN_PAY_MAX = 500;
export const ZHOU_INFORMANT_PAY_MIN = 150;
export const ZHOU_INFORMANT_PAY_MAX = 300;
/** 节点 6 交棒要求的协管季度数 */
export const ZHOU_HANDOVER_PATROL_QUARTERS = 2;

export type ZhouFavorTier = 'low' | 'mid' | 'high';

/** 日常对话池：街上碰面、巡夜时，按当前好感档位（低 0–29 / 中 30–69 / 高 70–100）随机一句 */
export const ZHOU_DIALOGUE: Record<ZhouFavorTier, string[]> = {
  low: [
    '名字、来处，说清楚。',
    '夜里别在巷子里转悠，早点回去。',
    '这条街我熟，你的事我也多少知道一点。',
    '有事先打派出所的电话，别在街上吵。',
    '别给我添乱，大家都省事。',
  ],
  mid: [
    '吃了没？没吃先去吃，事不着急。',
    '夜市那头这两天人多，看着点自己的东西。',
    '你最近挺安分，好事。',
    '有空帮我看一眼巷口的灯，坏了两天了。',
    '街上的事，多听少说。',
  ],
  high: [
    '你这个人，嘴上不说，做事还算有数。',
    '这杯茶你拿着，蹲点剩下的。',
    '我要是退了，这条街有事你多照应着点。',
    '你的事，我都看在眼里。别走岔了。',
    '天凉了，晚上巡逻多穿一件。',
  ],
};

/** 治安协管时随机遇到的小事 */
export const ZHOU_PATROL_INCIDENTS = ['醉汉', '丢手机', '小孩走失'] as const;

export function getZhouFavorTier(favor: number): ZhouFavorTier {
  if (favor <= 29) return 'low';
  if (favor <= 69) return 'mid';
  return 'high';
}

import { NEIGHBOR_PROFILES } from '../data/neighbors';

export function getZhouDialogue(state: GameState, rng?: Rng): string {
  const pool = [...ZHOU_DIALOGUE[getZhouFavorTier(getNpcFavorability(state, ZHOU_NPC_ID))]];
  if (
    state.neighborState?.met?.neighbor_ma ||
    getNpcFavorability(state, 'neighbor_ma') >= 30
  ) {
    pool.push(NEIGHBOR_PROFILES.neighbor_ma.crossover.line);
  }
  const r = rng ?? getRngFromState(state);
  return pool[r.int(0, pool.length - 1)];
}

export type ZhouInteractionId =
  | 'zhou_chat'
  | 'zhou_meet_honest'
  | 'zhou_meet_vague'
  | 'zhou_meet_chat'
  | 'zhou_patrol_accept'
  | 'zhou_patrol_decline'
  | 'zhou_patrol_occasional'
  | 'zhou_favor_stop'
  | 'zhou_favor_report'
  | 'zhou_favor_silent'
  | 'zhou_tip_heed'
  | 'zhou_tip_tell'
  | 'zhou_tip_sell'
  | 'zhou_handover_captain'
  | 'zhou_handover_informant'
  | 'zhou_handover_decline';

export interface ZhouArcResult {
  ok: boolean;
  message: string;
  state: GameState;
}

export interface ZhouArcOverview extends NpcArcOverview<ZhouArcStage, ZhouArcBranch> {
  totalEarned: number;
  patrolQuarters: number;
  grayIncome: number;
  fineCount: number;
}

const getRawZhouArc = (state: GameState): ZhouArcState | undefined => state.zhouArc;
const setZhouArc = (state: GameState, zhouArc: ZhouArcState): GameState => ({ ...state, zhouArc });

export function ensureZhouArc(state: GameState): ZhouArcState {
  const existing = state.zhouArc;
  const base = normalizeArcBase<ZhouArcBranch>(existing, 'unmet');
  return {
    ...base,
    stage: (base.stage as ZhouArcStage) ?? 'unmet',
    totalEarned: existing?.totalEarned ?? 0,
    nodesDone: Array.isArray(existing?.nodesDone) ? existing.nodesDone : [],
    patrolMode: existing?.patrolMode ?? 'none',
    patrolQuarters: existing?.patrolQuarters ?? 0,
    grayIncomeTotal: existing?.grayIncomeTotal ?? 0,
    fineCount: existing?.fineCount ?? 0,
    handoverChoice: existing?.handoverChoice,
  };
}

function isGrayRoute(config: GameConfigBundle, routeId: string): boolean {
  const route = config.routes.find((r) => r.id === routeId);
  return route?.category === 'gray' || route?.category === 'illegal';
}

/** 灰色收入累计：routeLedger 里灰色/非法路线的累计收益 + 老周线直接记下的灰色进账 */
export function getZhouGrayIncome(state: GameState, config: GameConfigBundle): number {
  const arc = ensureZhouArc(state);
  let total = arc.grayIncomeTotal;
  for (const [routeId, entry] of Object.entries(state.routeLedger ?? {})) {
    if (isGrayRoute(config, routeId)) total += entry.income;
  }
  return total;
}

/** 节点 5 的灰色收入门槛：陈姐线分支 D 把它从 ¥8,000 降到 ¥6,000 */
export function getZhouGrayThreshold(state: GameState): number {
  return state.flags.includes('zhou_node5_threshold_6000')
    ? ZHOU_GRAY_INCOME_THRESHOLD_CHEN_D
    : ZHOU_GRAY_INCOME_THRESHOLD;
}

/** 玩家是否有在营灰色生意 */
export function hasGrayBusiness(state: GameState, config: GameConfigBundle): boolean {
  return state.businesses.some((b) => isGrayRoute(config, b.routeId));
}

/** 玩家是否有过灰色行动（在营灰色生意 / 灰色路线进账 / 热度 ≥3） */
export function hasGrayActivity(state: GameState, config: GameConfigBundle): boolean {
  return getZhouGrayIncome(state, config) > 0 || hasGrayBusiness(state, config) || state.stats.heat >= 3;
}

/** 帮过街坊一次（节点 2 / 分支 B 的替代条件） */
export function hasHelpedNeighbor(state: GameState): boolean {
  return state.flags.includes('zhou_helped_neighbor');
}

export function isZhouMeetAvailable(state: GameState): boolean {
  return ensureZhouArc(state).stage === 'unmet';
}

export function isZhouPatrolAvailable(state: GameState): boolean {
  const arc = ensureZhouArc(state);
  if (arc.stage !== 'acquainted' || arc.nodesDone.includes('patrol') || state.turn < 2) return false;
  return getNpcFavorability(state, ZHOU_NPC_ID) >= 20 || hasHelpedNeighbor(state);
}

export function isZhouFavorAvailable(state: GameState, config: GameConfigBundle): boolean {
  const arc = ensureZhouArc(state);
  if (
    (arc.stage !== 'acquainted' && arc.stage !== 'opportunity_ready') ||
    arc.nodesDone.includes('favor') ||
    state.turn < 2
  ) {
    return false;
  }
  return getNpcFavorability(state, ZHOU_NPC_ID) >= ZHOU_NODE3_FAVOR && hasGrayActivity(state, config);
}

export function isZhouReminderAvailable(state: GameState, config: GameConfigBundle): boolean {
  const arc = ensureZhouArc(state);
  if (
    (arc.stage !== 'acquainted' && arc.stage !== 'opportunity_ready') ||
    arc.nodesDone.includes('reminder') ||
    state.turn < 3 ||
    state.flags.includes('zhou_no_more_tips')
  ) {
    return false;
  }
  return (
    getNpcFavorability(state, ZHOU_NPC_ID) >= ZHOU_NODE4_FAVOR &&
    arc.patrolQuarters >= 1 &&
    hasGrayActivity(state, config)
  );
}

/** 节点 5 要紧的关头：Q4 起、好感 ≥60、灰色收入 ≥ 门槛（¥8,000 / 陈姐 D 后 ¥6,000）或热度 ≥6 */
export function isZhouOpportunityReady(state: GameState, config: GameConfigBundle): boolean {
  const arc = ensureZhouArc(state);
  if (arc.stage !== 'acquainted' || state.turn < 4) return false;
  if (getNpcFavorability(state, ZHOU_NPC_ID) < ZHOU_NODE5_FAVOR) return false;
  return getZhouGrayIncome(state, config) >= getZhouGrayThreshold(state) || state.stats.heat >= 6;
}

/** 节点 6 交棒：好感 ≥70、协管 ≥2 季、重大选择未选 D */
export function isZhouHandoverAvailable(state: GameState): boolean {
  const arc = ensureZhouArc(state);
  if (
    (arc.stage !== 'resolved_a' && arc.stage !== 'resolved_b' && arc.stage !== 'resolved_c') ||
    arc.nodesDone.includes('handover') ||
    state.turn < 4
  ) {
    return false;
  }
  return (
    getNpcFavorability(state, ZHOU_NPC_ID) >= ZHOU_NODE6_FAVOR &&
    arc.patrolQuarters >= ZHOU_HANDOVER_PATROL_QUARTERS
  );
}

function markNode(arc: ZhouArcState, key: string): ZhouArcState {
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

export function interactWithZhou(
  state: GameState,
  config: GameConfigBundle,
  actionId: ZhouInteractionId,
  rng?: Rng,
): ZhouArcResult {
  const arc = ensureZhouArc(state);
  const r = rng ?? getRngFromState(state);
  const visited = state.npcVisitedTurns ?? {};
  const fav = getNpcFavorability(state, ZHOU_NPC_ID);

  if (actionId === 'zhou_chat') {
    if (arc.stage === 'unmet') return { ok: false, message: '先在街上跟老周照个面。', state };
    if ((visited.zhou_chat ?? -1) === state.turn) {
      return { ok: false, message: '本季已经跟老周聊过了。', state };
    }
    const line = getZhouDialogue(state, r);
    let next: GameState = { ...state, npcVisitedTurns: { ...visited, zhou_chat: state.turn } };
    next = appendArcLog(next, 'info', `【老周】${line}`);
    return { ok: true, message: `老周：「${line}」`, state: next };
  }

  if (actionId === 'zhou_meet_honest' || actionId === 'zhou_meet_vague' || actionId === 'zhou_meet_chat') {
    if (!isZhouMeetAvailable(state)) return { ok: false, message: '你已经跟老周照过面了。', state };
    const delta = actionId === 'zhou_meet_honest' ? 4 : actionId === 'zhou_meet_vague' ? -3 : 2;
    const tail =
      actionId === 'zhou_meet_honest'
        ? '你老实报上名字和来处。'
        : actionId === 'zhou_meet_vague'
          ? '你含糊两句带过。老周没再多问，把你的脸记下了。'
          : '你顺势打听夜市几点收摊。老周：「十一点前后。你问这个做什么？」';
    const notice = `第 ${state.turn} 季：巷口照面，${tail}`;
    let next = setArcNpcFavor(state, ZHOU_NPC_ID, fav + delta);
    next = {
      ...next,
      flags:
        actionId === 'zhou_meet_vague'
          ? addArcFlag(next.flags, 'zhou_face_remembered')
          : next.flags,
      npcVisitedTurns: { ...visited, zhou_meet: state.turn },
      zhouArc: {
        ...markNode(arc, 'meet'),
        stage: 'acquainted',
        branch: undefined,
        metTurn: state.turn,
        unreadNotice: notice,
        memoryNotes: pushArcMemory(arc.memoryNotes, notice),
      },
    };
    next = appendArcLog(next, 'event', `【照面】老周：「新来的？叫什么，从哪儿来。」「街上过了十一点，别在巷子里蹲着。有事打我电话。」（好感 ${delta > 0 ? '+' : ''}${delta}）`);
    return {
      ok: true,
      message: `老周：「新来的？叫什么，从哪儿来。」「街上过了十一点，别在巷子里蹲着。有事打我电话。」· 好感 ${delta > 0 ? '+' : ''}${delta}`,
      state: next,
    };
  }

  if (actionId === 'zhou_patrol_accept' || actionId === 'zhou_patrol_occasional') {
    if (!isZhouPatrolAvailable(state)) return { ok: false, message: '眼下没有协管的差事。', state };
    const regular = actionId === 'zhou_patrol_accept';
    const nights = regular ? r.int(ZHOU_PATROL_NIGHTS_MIN, ZHOU_PATROL_NIGHTS_MAX) : 1;
    const pay = nights * r.int(ZHOU_PATROL_NIGHT_PAY_MIN, ZHOU_PATROL_NIGHT_PAY_MAX);
    const incident = ZHOU_PATROL_INCIDENTS[r.int(0, ZHOU_PATROL_INCIDENTS.length - 1)];
    const delta = regular ? 10 : 4;
    const notice = `第 ${state.turn} 季：${regular ? '接下治安协管' : '答应偶尔帮忙看灯'}，本季 ${nights} 晚，结款 ${formatMoney(pay)}。夜里遇到${incident}，按老周交代的办了。`;
    let next = setArcNpcFavor(state, ZHOU_NPC_ID, fav + delta);
    next = {
      ...addCash(next, pay, true),
      npcVisitedTurns: { ...visited, zhou_patrol: state.turn },
      stats: {
        ...next.stats,
        stamina: clamp(next.stats.stamina - nights * 8, 0, next.stats.staminaMax),
      },
      zhouArc: {
        ...markNode(arc, 'patrol'),
        patrolMode: regular ? 'regular' : 'occasional',
        totalEarned: arc.totalEarned + pay,
        unreadNotice: notice,
        memoryNotes: pushArcMemory(arc.memoryNotes, notice),
      },
    };
    next = appendArcLog(next, 'income', `【治安协管】${notice}（好感 +${delta}）`);
    return {
      ok: true,
      message: `${regular ? '接下协管' : '偶尔帮忙'}：${nights} 晚 +${formatMoney(pay)} · 体力 -${nights * 8} · 老周好感 +${delta} · 遇到${incident}`,
      state: next,
    };
  }

  if (actionId === 'zhou_patrol_decline') {
    if (!isZhouPatrolAvailable(state)) return { ok: false, message: '眼下没有协管的差事。', state };
    const notice = `第 ${state.turn} 季：老周问夜市缺个看灯的，你婉拒了。`;
    let next: GameState = {
      ...state,
      npcVisitedTurns: { ...visited, zhou_patrol: state.turn },
      zhouArc: { ...markNode(arc, 'patrol'), memoryNotes: pushArcMemory(arc.memoryNotes, notice) },
    };
    next = appendArcLog(next, 'info', '【婉拒协管】老周：「不用你抓人，看着点，有事喊我。」你婉拒了，好感不变。');
    return { ok: true, message: '婉拒协管：好感不变', state: next };
  }

  if (actionId === 'zhou_favor_stop' || actionId === 'zhou_favor_report' || actionId === 'zhou_favor_silent') {
    if (!isZhouFavorAvailable(state, config)) return { ok: false, message: '眼下没有要跟老周交代的事。', state };
    let next = state;
    let delta = 0;
    let notice = '';
    const flags: string[] = [];
    if (actionId === 'zhou_favor_stop') {
      delta = 8;
      flags.push('zhou_favor_stop', 'zhou_gray_check_reduced');
      notice = `第 ${state.turn} 季：灰色行动被老周撞见，他：「这回我当没看见。别让我看见第二回。」你决定就此收手。`;
    } else if (actionId === 'zhou_favor_report') {
      delta = 3;
      flags.push('zhou_favor_report');
      notice = `第 ${state.turn} 季：灰色行动被老周撞见，你选择继续做，但提前跟他报备（灰色收益 -10%，被查时优先轻放）。`;
      // 灰色收益 -10%：给账本里所有灰色 / 非法路线挂一季 ×0.9 的临时倍率
      const mods: RouteIncomeModifier[] = (next.routeModifiers ?? []).filter(
        (m) => !(m.quarters > 0 && isGrayRoute(config, m.routeId)),
      );
      for (const routeId of Object.keys(next.routeLedger ?? {})) {
        if (isGrayRoute(config, routeId)) mods.push({ routeId, quarters: 1, multiplier: 0.9 });
      }
      next = { ...next, routeModifiers: mods };
    } else {
      delta = -5;
      flags.push('zhou_favor_silent');
      notice = `第 ${state.turn} 季：灰色行动被老周撞见，你什么也没说，继续干（好感 -5，热度 +1）。`;
      next = { ...next, stats: { ...next.stats, heat: clamp(next.stats.heat + 1, 0, 100) } };
    }
    next = setArcNpcFavor(next, ZHOU_NPC_ID, fav + delta);
    next = {
      ...next,
      flags: flags.reduce((acc, f) => addArcFlag(acc, f), next.flags),
      npcVisitedTurns: { ...visited, zhou_favor: state.turn },
      zhouArc: { ...markNode(arc, 'favor'), memoryNotes: pushArcMemory(arc.memoryNotes, notice) },
    };
    next = appendArcLog(next, delta > 0 ? 'event' : 'risk', `【第一份人情】${notice}`);
    return { ok: true, message: notice, state: next };
  }

  if (actionId === 'zhou_tip_heed' || actionId === 'zhou_tip_tell' || actionId === 'zhou_tip_sell') {
    if (!isZhouReminderAvailable(state, config)) return { ok: false, message: '老周这阵子没有话要带给你。', state };
    let next = state;
    let delta = 0;
    const flags: string[] = ['zhou_node4_reminder'];
    let notice = '';
    if (actionId === 'zhou_tip_heed') {
      delta = 5;
      flags.push('zhou_tip_heed');
      notice = `第 ${state.turn} 季：老周：「明晚街面上要查。你的摊子，早点收。」你领情，照做了。`;
    } else if (actionId === 'zhou_tip_tell') {
      delta = -2;
      flags.push('zhou_tip_tell', 'zhou_no_more_tips');
      notice = `第 ${state.turn} 季：老周：「明晚街面上要查。你的摊子，早点收。」你转告了街坊。老周：「我信你才说这一句。」之后不再给你提醒。`;
      next = { ...next, stats: { ...next.stats, reputation: clamp(next.stats.reputation + 3, -100, 100) } };
    } else {
      delta = -15;
      flags.push('zhou_tip_sell', 'zhou_no_more_tips', 'zhou_risk_up');
      const got = r.int(200, 500);
      notice = `第 ${state.turn} 季：你把老周的提醒卖给了外人（+${formatMoney(got)}）。老周察觉后好感 -15，后续风险 +。`;
      next = { ...next, stats: { ...next.stats, heat: clamp(next.stats.heat + 2, 0, 100) } };
      next = addCash(next, got, true);
      next = {
        ...next,
        zhouArc: { ...ensureZhouArc(next), grayIncomeTotal: ensureZhouArc(next).grayIncomeTotal + got, totalEarned: ensureZhouArc(next).totalEarned + got },
      };
    }
    next = setArcNpcFavor(next, ZHOU_NPC_ID, fav + delta);
    next = {
      ...next,
      flags: flags.reduce((acc, f) => addArcFlag(acc, f), next.flags),
      npcVisitedTurns: { ...visited, zhou_reminder: state.turn },
      zhouArc: { ...ensureZhouArc(next), ...markNode(ensureZhouArc(next), 'reminder'), memoryNotes: pushArcMemory(ensureZhouArc(next).memoryNotes, notice) },
    };
    next = appendArcLog(next, delta > 0 ? 'event' : 'risk', `【一句提醒】${notice}`);
    return { ok: true, message: notice, state: next };
  }

  if (
    actionId === 'zhou_handover_captain' ||
    actionId === 'zhou_handover_informant' ||
    actionId === 'zhou_handover_decline'
  ) {
    if (!isZhouHandoverAvailable(state)) return { ok: false, message: '还不到交棒的时候。', state };
    const choice = actionId === 'zhou_handover_captain' ? 'captain' : actionId === 'zhou_handover_informant' ? 'informant' : 'decline';
    const delta = choice === 'captain' ? 12 : choice === 'informant' ? 6 : 0;
    const flags: string[] = ['zhou_retired'];
    if (choice === 'captain') flags.push('zhou_captain');
    if (choice === 'informant') flags.push('zhou_informant');
    if (choice === 'decline') flags.push('zhou_handover_declined');
    if (arc.branch === 'a' || arc.branch === 'c') flags.push('zhou_ending_guardian');
    const notice =
      choice === 'captain'
        ? `第 ${state.turn} 季：老周：「再过一年我就退了。这条街，得靠眼睛多的人盯着。你愿不愿意接？」你接下了协管队长（每季补贴 ¥300–¥500，每季 1 次消息提示）。`
        : choice === 'informant'
          ? `第 ${state.turn} 季：老周：「再过一年我就退了。这条街，得靠眼睛多的人盯着。你愿不愿意接？」你只当线人，不挂名（每季 ¥150–¥300）。`
          : `第 ${state.turn} 季：老周问你能不能接这条街，你没接。他摆摆手：「也行，有事你多照应着点。」`;
    let next = setArcNpcFavor(state, ZHOU_NPC_ID, fav + delta);
    next = {
      ...next,
      flags: flags.reduce((acc, f) => addArcFlag(acc, f), next.flags),
      npcVisitedTurns: { ...visited, zhou_handover: state.turn },
      zhouArc: {
        ...markNode(arc, 'handover'),
        handoverChoice: choice,
        unreadNotice: notice,
        memoryNotes: pushArcMemory(arc.memoryNotes, notice),
      },
    };
    next = appendArcLog(next, 'event', `【交棒】${notice}`);
    return { ok: true, message: notice, state: next };
  }

  return { ok: false, message: '未知互动', state };
}

export function sendGiftToZhouViaPhone(
  state: GameState,
  config: GameConfigBundle,
): ZhouArcResult {
  return sendArcPhoneGift<ZhouArcState>(state, config, {
    npcId: ZHOU_NPC_ID,
    blockedMessage: '老周不想收你的东西，消息被退了回来。',
    isBlocked: (arc) => arc.stage === 'resolved_d',
    note: (turn, giftLabel) => `第 ${turn} 季：通过手机给老周送去${giftLabel}，他回了一句「下不为例」，还是收下了。`,
    getArc: ensureZhouArc,
    setArc: setZhouArc,
  });
}

export function chooseZhouOpportunityBranch(
  state: GameState,
  config: GameConfigBundle,
  branch: ZhouArcBranch,
  rng?: Rng,
): ZhouArcResult {
  const arc = ensureZhouArc(state);
  if (arc.stage !== 'opportunity_ready') {
    return { ok: false, message: '当前没有待回应的老周关头。', state };
  }
  const r = rng ?? getRngFromState(state);
  const curFav = getNpcFavorability(state, ZHOU_NPC_ID);
  const decided = {
    decisionTurn: state.turn,
    quartersSinceDecision: 0,
    followupMilestoneDone: false,
  };

  if (branch === 'a') {
    const loss = r.int(2000, 5000);
    const notice = `【收手 · 把线断干净】灰色存货与渠道一次性损失 ${formatMoney(loss)}；此后正规产业成本 -5%（清白证明）；老周好感 +20；街坊好感 +3；解锁治安协管队长（每季补贴 ¥300–¥500 + 每季 1 次消息）。夜市与巷子干净了，老周退休前立了功。`;
    const note = `第 ${state.turn} 季：夜里那批货，你选择收手、把线断干净（损失 ${formatMoney(loss)}），老周：「你是条汉子。」`;
    let next = setArcNpcFavor(state, ZHOU_NPC_ID, curFav + 20);
    next = setArcNpcFavor(next, 'auntie_wang', getNpcFavorability(next, 'auntie_wang') + 3);
    next = setArcNpcFavor(next, 'partner', getNpcFavorability(next, 'partner') + 3);
    next = addCash(next, -loss);
    next = {
      ...next,
      flags: [
        ...addArcFlag(
          addArcFlag(
            addArcFlag(addArcFlag(addArcFlag(next.flags, 'zhou_branch_a'), 'zhou_clean_record'), 'zhou_patrol_leader'),
            'city_zhou_a',
          ),
          'city_zhou_clean_street',
        ),
      ],
      stats: { ...next.stats, reputation: clamp(next.stats.reputation + 3, -100, 100) },
      zhouArc: {
        ...arc,
        ...decided,
        stage: 'resolved_a',
        branch: 'a',
        unreadNotice: notice,
        memoryNotes: pushArcMemory(arc.memoryNotes, note),
      },
    };
    next = appendArcLog(next, 'event', `【夜里那批货 · 收手】${note}`);
    return { ok: true, message: notice, state: next };
  }

  if (branch === 'b') {
    if (curFav < ZHOU_BRANCH_B_FAVOR || (arc.patrolQuarters < 1 && !hasHelpedNeighbor(state))) {
      return {
        ok: false,
        message: '老周不会为你睁一只眼：需要好感 ≥70，且协管 ≥1 季或帮过街坊。',
        state,
      };
    }
    const kept = r.int(1500, 4000);
    const notice = `【请老周睁一只眼】本次免查，灰色收益全额保留 +${formatMoney(kept)}；此后每次灰色行动有 25% 概率被翻旧账（第二季起 35%）；老周好感 -10：「就这一次。」之后不再主动给提醒；好感跌破 60 则庇护失效。夜里多了外地牌照的车，街坊开始议论；老周被上级约谈。`;
    const note = `第 ${state.turn} 季：你请老周睁一只眼（灰色收益保留 ${formatMoney(kept)}），老周：「就这一次。」`;
    let next = setArcNpcFavor(state, ZHOU_NPC_ID, curFav - 10);
    next = addCash(next, kept, true);
    next = {
      ...next,
      flags: [
        ...addArcFlag(
          addArcFlag(
            addArcFlag(addArcFlag(next.flags, 'zhou_branch_b'), 'zhou_favor_once'),
            'zhou_no_more_tips',
          ),
          'city_zhou_b',
        ),
        ...(next.flags.includes('zhou_ending_favor_debt') ? [] : ['zhou_ending_favor_debt']),
      ],
      zhouArc: {
        ...arc,
        ...decided,
        stage: 'resolved_b',
        branch: 'b',
        unreadNotice: notice,
        memoryNotes: pushArcMemory(arc.memoryNotes, note),
      },
    };
    next = appendArcLog(next, 'risk', `【夜里那批货 · 人情】${note}`);
    return { ok: true, message: notice, state: next };
  }

  if (branch === 'c') {
    if (state.cash < 1000) {
      return { ok: false, message: `秉公办理的罚款至少需 ${formatMoney(1000)} 现金`, state };
    }
    const fine = r.int(1000, 3000);
    const notice = `【秉公办理】罚款 ${formatMoney(fine)}；灰色存货没收；热度清零；老周好感 +10：「你是条汉子。」；解锁合规资质（正规产业成本 -5%，银行好感 +）；可正当应聘夜市管理岗。片区治安评先进，夜里亮灯延长半小时，老周能安心退休。`;
    const note = `第 ${state.turn} 季：夜里那批货，你选择自己走完流程（罚款 ${formatMoney(fine)}，热度清零）。`;
    let next = setArcNpcFavor(state, ZHOU_NPC_ID, curFav + 10);
    next = addCash(next, -fine);
    next = {
      ...next,
      flags: [
        ...addArcFlag(
          addArcFlag(addArcFlag(next.flags, 'zhou_branch_c'), 'zhou_compliance'),
          'city_zhou_c',
        ),
        ...(next.flags.includes('city_zhou_lights_longer') ? [] : ['city_zhou_lights_longer']),
      ],
      stats: { ...next.stats, heat: 0 },
      zhouArc: {
        ...arc,
        ...decided,
        stage: 'resolved_c',
        branch: 'c',
        unreadNotice: notice,
        memoryNotes: pushArcMemory(arc.memoryNotes, note),
      },
    };
    next = appendArcLog(next, 'event', `【夜里那批货 · 秉公】${note}`);
    return { ok: true, message: notice, state: next };
  }

  // d：硬扛或拉街坊一起（对抗）
  const loss = r.int(3000, 8000);
  const verified = state.stats.heat >= 50;
  const extraFine = verified ? r.int(500, 1500) : 0;
  const notice = `【硬扛 · 对抗】灰色线被端，损失 ${formatMoney(loss)}${extraFine ? `；查实另处罚款 ${formatMoney(extraFine)}` : ''}；下一季行动力减半；老周好感 -30；王阿姨等街坊好感 -10（夜市被整顿一季）；结下梁子，下一季起片区查得更勤。巷口多了摄像头与巡逻车，夜里冷清。`;
  const note = `第 ${state.turn} 季：夜里那批货，你选择硬扛（损失 ${formatMoney(loss)}），老周好感 -30，梁子结下了。`;
  let next = setArcNpcFavor(state, ZHOU_NPC_ID, curFav - 30);
  next = setArcNpcFavor(next, 'auntie_wang', getNpcFavorability(next, 'auntie_wang') - 10);
  next = setArcNpcFavor(next, 'partner', getNpcFavorability(next, 'partner') - 10);
  next = setArcNpcFavor(next, 'landlord', getNpcFavorability(next, 'landlord') - 10);
  next = addCash(next, -(loss + extraFine));
  next = applyStressDelta(next, config, 5);
  next = {
    ...next,
    flags: [
      ...addArcFlag(
        addArcFlag(
          addArcFlag(addArcFlag(addArcFlag(next.flags, 'zhou_branch_d'), 'zhou_feud'), 'city_zhou_d'),
          'zhou_d_ap_halved_next',
        ),
        'zhou_ending_siren',
      ),
    ],
    zhouArc: {
      ...arc,
      ...decided,
      stage: 'resolved_d',
      branch: 'd',
      fineCount: arc.fineCount + 1,
      unreadNotice: notice,
      memoryNotes: pushArcMemory(arc.memoryNotes, note),
    },
  };
  next = appendArcLog(next, 'risk', `【夜里那批货 · 硬扛】${note}`);
  return { ok: true, message: notice, state: next };
}

/**
 * 季度结算：协管收入、分支补贴 / 风险、交棒补贴、节点 5 邀约。
 */
export function evaluateZhouArcOnQuarterAdvance(
  state: GameState,
  config: GameConfigBundle,
  rng?: Rng,
): { state: GameState; notice: string | null } {
  const arc = ensureZhouArc(state);
  if (arc.stage === 'unmet') return { state, notice: null };
  const r = rng ?? getRngFromState(state);
  const notes: string[] = [];
  let next = state;
  let cur = arc;

  // ① 治安协管（每季）
  if (cur.patrolMode !== 'none') {
    const nights = cur.patrolMode === 'regular' ? r.int(ZHOU_PATROL_NIGHTS_MIN, ZHOU_PATROL_NIGHTS_MAX) : 1;
    const pay = nights * r.int(ZHOU_PATROL_NIGHT_PAY_MIN, ZHOU_PATROL_NIGHT_PAY_MAX);
    next = addCash(next, pay, true);
    next = {
      ...next,
      stats: { ...next.stats, stamina: clamp(next.stats.stamina - nights * 8, 0, next.stats.staminaMax) },
    };
    cur = { ...cur, patrolQuarters: cur.patrolQuarters + 1, totalEarned: cur.totalEarned + pay };
    notes.push(`治安协管 ${nights} 晚 +${formatMoney(pay)}（体力 -${nights * 8}）`);
  } else if (cur.stage === 'unmet') {
    // 不处理
  }

  // ② 交棒后的固定补贴（队长 / 线人；分支 A 的队长补贴只在未通过交棒另领时计一次）
  if (cur.handoverChoice === 'captain') {
    const pay = r.int(ZHOU_CAPTAIN_PAY_MIN, ZHOU_CAPTAIN_PAY_MAX);
    next = addCash(next, pay, true);
    cur = { ...cur, totalEarned: cur.totalEarned + pay };
    notes.push(`协管队长补贴 +${formatMoney(pay)}（每季 1 次消息提示）`);
  } else if (cur.handoverChoice === 'informant') {
    const pay = r.int(ZHOU_INFORMANT_PAY_MIN, ZHOU_INFORMANT_PAY_MAX);
    next = addCash(next, pay, true);
    cur = { ...cur, totalEarned: cur.totalEarned + pay };
    notes.push(`线人费 +${formatMoney(pay)}`);
  }

  // ③ 分支结算
  let unlockNotice: string | null = null;
  if (cur.stage === 'acquainted') {
    if (isZhouOpportunityReady(next, config)) {
      const res = tryUnlockArcOpportunity<ZhouArcState>({ ...next, zhouArc: cur }, {
        npcId: ZHOU_NPC_ID,
        requiredShifts: 1,
        requiredFavor: ZHOU_NODE5_FAVOR,
        opportunityFlag: 'zhou_opportunity_unlocked',
        opportunityStage: 'opportunity_ready',
        opportunityNotice:
          '【重要机会】老周在巷口把你叫住：「东桥街的事，我大多兜得住。只有一样兜不住：你把这条街拖下水。」打开手机或去山茶咖啡回应。',
        opportunityNote: (turn) => `第 ${turn} 季：夜里那批货被老周盯上了，他在巷口把你叫住。`,
        getArc: ensureZhouArc,
        setArc: setZhouArc,
      });
      next = res.state;
      cur = ensureZhouArc(next);
      unlockNotice = res.notice;
    }
  } else if (cur.stage === 'resolved_a') {
    const q = cur.quartersSinceDecision + 1;
    cur = { ...cur, quartersSinceDecision: q };
    if (cur.handoverChoice !== 'captain') {
      const pay = r.int(ZHOU_CAPTAIN_PAY_MIN, ZHOU_CAPTAIN_PAY_MAX);
      next = addCash(next, pay, true);
      cur = { ...cur, totalEarned: cur.totalEarned + pay };
      notes.push(`治安协管队长补贴 +${formatMoney(pay)}（每季 1 次消息提示）`);
    }
  } else if (cur.stage === 'resolved_b') {
    const q = cur.quartersSinceDecision + 1;
    cur = { ...cur, quartersSinceDecision: q };
    if (getNpcFavorability(next, ZHOU_NPC_ID) < ZHOU_NODE5_FAVOR) {
      if (!next.flags.includes('zhou_b_protection_lapsed')) {
        next = { ...next, flags: addArcFlag(next.flags, 'zhou_b_protection_lapsed') };
        notes.push('老周好感跌破 60，庇护失效：之后再被翻旧账，没人替你压着了');
      }
    } else if (hasGrayActivity(next, config)) {
      const chance = q >= 2 ? 0.35 : 0.25;
      if (r.next() < chance) {
        const fine = r.int(600, 1500);
        next = addCash(next, -fine);
        next = {
          ...next,
          stats: { ...next.stats, heat: clamp(next.stats.heat + 3, 0, 100) },
        };
        cur = { ...cur, fineCount: cur.fineCount + 1 };
        notes.push(`旧账被翻出来，罚没 -${formatMoney(fine)}（热度 +3）`);
      }
    }
    if (q === 1 && r.next() < 0.2 && !next.flags.includes('zhou_transferred_early')) {
      next = { ...next, flags: addArcFlag(next.flags, 'zhou_transferred_early') };
      notes.push('老周被上级约谈后提前调离片区，走时只留一句「街还是那条街」');
    }
  } else if (cur.stage === 'resolved_c') {
    cur = { ...cur, quartersSinceDecision: cur.quartersSinceDecision + 1 };
  } else if (cur.stage === 'resolved_d') {
    const q = cur.quartersSinceDecision + 1;
    cur = { ...cur, quartersSinceDecision: q };
    if (q === 1 && next.flags.includes('zhou_d_ap_halved_next')) {
      next = {
        ...next,
        flags: next.flags.filter((f) => f !== 'zhou_d_ap_halved_next'),
        stats: { ...next.stats, energy: Math.max(0, Math.floor(next.stats.energy / 2)) },
      };
      notes.push('梁子结下了：夜市整顿、片区查得更勤，本季行动力减半');
    }
  }

  next = { ...next, zhouArc: cur };
  const note = notes.length > 0 ? `【老周】${notes.join('；')}。` : null;
  if (note) next = appendArcLog(next, note.includes('罚没') || note.includes('梁子') ? 'risk' : 'income', note);
  if (unlockNotice) {
    next = { ...next, zhouArc: { ...ensureZhouArc(next), unreadNotice: unlockNotice } };
    return { state: next, notice: unlockNotice };
  }
  return { state: next, notice: note };
}

export function clearZhouUnreadNotice(state: GameState): GameState {
  return clearArcUnreadNotice(state, getRawZhouArc, setZhouArc);
}

export function getZhouArcOverview(
  state: GameState,
  config: GameConfigBundle,
): ZhouArcOverview {
  const arc = ensureZhouArc(state);
  const fav = getNpcFavorability(state, ZHOU_NPC_ID);
  const grayIncome = getZhouGrayIncome(state, config);

  const stageMeta: Record<ZhouArcStage, { stageLabel: string; npcStatusLabel: string }> = {
    unmet: { stageLabel: '尚未结识', npcStatusLabel: '未建联' },
    acquainted: { stageLabel: '街坊熟脸', npcStatusLabel: '片区民警' },
    opportunity_ready: { stageLabel: '夜里那批货', npcStatusLabel: '巷口等你' },
    resolved_a: { stageLabel: '收手断线', npcStatusLabel: '清白证明' },
    resolved_b: { stageLabel: '人情庇护', npcStatusLabel: '就这一次' },
    resolved_c: { stageLabel: '秉公办理', npcStatusLabel: '合规资质' },
    resolved_d: { stageLabel: '硬扛对抗', npcStatusLabel: '结下梁子' },
  };

  let unlockHint = '';
  if (arc.stage === 'unmet') {
    unlockHint = '在山茶咖啡跟老周照个面，即可结识这位片区民警。';
  } else if (arc.stage === 'acquainted') {
    unlockHint = `推进至第 4 季并满足：好感 ${fav}/${ZHOU_NODE5_FAVOR}、灰色收入 ${formatMoney(grayIncome)}/${formatMoney(getZhouGrayThreshold(state))}（或热度 ≥6）。`;
  } else if (arc.stage === 'opportunity_ready') {
    unlockHint = '请在下方或山茶咖啡回应老周的「夜里那批货」（4 种不可逆分支）。';
  } else if (arc.stage === 'resolved_a') {
    unlockHint = `收手断线第 ${arc.quartersSinceDecision} 季 · 累计补贴 ${formatMoney(arc.totalEarned)}`;
  } else if (arc.stage === 'resolved_b') {
    unlockHint = `人情庇护第 ${arc.quartersSinceDecision} 季 · 累计收入 ${formatMoney(arc.totalEarned)}`;
  } else if (arc.stage === 'resolved_c') {
    unlockHint = '已秉公办理：合规资质生效，老周能安心退休。';
  } else {
    unlockHint = `硬扛对抗第 ${arc.quartersSinceDecision} 季 · 片区查得更勤`;
  }

  const activeEffects: string[] = [];
  if (arc.patrolMode === 'regular') activeEffects.push('治安协管：每季 2–4 晚（每晚 ¥60–¥90）');
  if (arc.patrolMode === 'occasional') activeEffects.push('偶尔帮忙看灯：每季 1 晚');
  if (arc.stage === 'resolved_a') {
    activeEffects.push('清白证明 · 正规产业成本 -5%', '治安协管队长：每季补贴 ¥300–¥500', '城市：夜市与巷子干净了');
  } else if (arc.stage === 'resolved_b') {
    activeEffects.push('一次性庇护（好感跌破 60 失效）', '灰色行动 25%/35% 概率被翻旧账');
    if (state.flags.includes('zhou_transferred_early')) activeEffects.push('老周已提前调离');
  } else if (arc.stage === 'resolved_c') {
    activeEffects.push('合规资质 · 正规产业成本 -5%', '城市：夜里亮灯延长半小时');
  } else if (arc.stage === 'resolved_d') {
    activeEffects.push('梁子：片区查得更勤', '街坊好感下降，夜市线收窄', '城市：巷口多了摄像头与巡逻车');
    if (state.flags.includes('zhou_d_ap_halved_next')) activeEffects.push('下一季行动力减半');
  }
  if (arc.handoverChoice === 'captain') activeEffects.push('协管队长：每季补贴 ¥300–¥500 + 每季 1 次消息提示');
  if (arc.handoverChoice === 'informant') activeEffects.push('线人：每季 ¥150–¥300');
  if (state.flags.includes('zhou_retired')) activeEffects.push('老周已交棒退休');

  const base = buildNpcArcOverview(state, {
    npcId: ZHOU_NPC_ID,
    npcTitle: '老周 · 东桥街片区民警',
    arc,
    stage: arc.stage,
    stageMeta,
    requiredShifts: 1,
    requiredFavor: ZHOU_NODE5_FAVOR,
    unlockHint,
    totalEarned: arc.totalEarned,
    penaltyCount: arc.fineCount,
    blocked: arc.stage === 'resolved_d',
    activeEffects,
  });

  return {
    ...base,
    totalEarned: arc.totalEarned,
    patrolQuarters: arc.patrolQuarters,
    grayIncome,
    fineCount: arc.fineCount,
  };
}
