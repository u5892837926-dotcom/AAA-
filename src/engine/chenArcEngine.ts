import type {
  ChenArcBranch,
  ChenArcStage,
  ChenArcState,
  GameConfigBundle,
  GameState,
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

export const CHEN_NPC_ID = 'landlord';
export const CHEN_ZHOU_NPC_ID = 'district_cop';
/** 租金与押金 */
export const CHEN_RENT_MONTHLY = 450;
export const CHEN_SHOP_RENT_MONTHLY = 1200;
export const CHEN_DEPOSIT = 900;
export const CHEN_SUBLET_DEPOSIT = 900;
/** 节点 6 门槛 */
export const CHEN_REQUIRED_FAVOR = 70;
export const CHEN_CONTRACT_CASH_ALT = 12000;
/** 分支 A 整栋承包 */
export const CHEN_CONTRACT_DEPOSIT = 6000;
export const CHEN_CONTRACT_GUARANTEE_MONTHLY = 4300;
/** 分支 B 合伙翻新做日租 */
export const CHEN_FITOUT_COST = 8000;
/** 分支 C 永久月租 */
export const CHEN_LOW_RENT_MONTHLY = 300;
/** 分支 D 群租中介后续单次介绍 */
export const CHEN_BROKER_INTRO_MIN = 2000;
export const CHEN_BROKER_INTRO_MAX = 3000;

export type ChenFavorTier = 'low' | 'mid' | 'high';

/** 日常对话池：按当前好感档位（低 0–29 / 中 30–69 / 高 70–100）随机一句 */
export const CHEN_DIALOGUE: Record<ChenFavorTier, string[]> = {
  low: [
    '房租按月交，别让我月底再来敲一趟。',
    '住得惯就住，住不惯早点说。',
    '楼里的灯你别动，坏了我找人修。',
    '新来的？先把名字报一下。',
    '别的先不提，押金交了没？',
  ],
  mid: [
    '今天回来得早。饭吃了没？',
    '顶楼那间风大，晚上记得关窗。',
    '你这人还算实在，比前头那个强。',
    '水电表我抄好了，贴门上了。',
    '街上要是有人欺负你，可以报我的名字。',
  ],
  high: [
    '锅里多蒸了个红薯，拿去吃，别嫌凉。',
    '你这孩子，跟你说了多少遍，别太拼。',
    '楼上楼下的钥匙，我也就放心交给你一把。',
    '我儿子跟你差不多大，一年到头见不着。',
    '以后不管搬到哪儿，常回来让我看看。',
  ],
};

export function getChenFavorTier(favor: number): ChenFavorTier {
  if (favor <= 29) return 'low';
  if (favor <= 69) return 'mid';
  return 'high';
}

import { NEIGHBOR_PROFILES } from '../data/neighbors';

export function getChenDialogue(state: GameState, rng?: Rng): string {
  const pool = [...CHEN_DIALOGUE[getChenFavorTier(getNpcFavorability(state, CHEN_NPC_ID))]];
  if (
    state.neighborState?.met?.neighbor_qin ||
    getNpcFavorability(state, 'neighbor_qin') >= 30
  ) {
    pool.push(NEIGHBOR_PROFILES.neighbor_qin.crossover.line);
  }
  if (
    state.neighborState?.met?.neighbor_mei ||
    getNpcFavorability(state, 'neighbor_mei') >= 30
  ) {
    pool.push(NEIGHBOR_PROFILES.neighbor_mei.crossover.line);
  }
  const r = rng ?? getRngFromState(state);
  return pool[r.int(0, pool.length - 1)];
}

export type ChenInteractionId =
  | 'chen_chat'
  | 'chen_view_room'
  | 'chen_ask_shop'
  | 'chen_ask_leak'
  | 'chen_rent_day_pay'
  | 'chen_rent_day_grace'
  | 'chen_rent_day_hide'
  | 'chen_repair_help'
  | 'chen_repair_call'
  | 'chen_repair_decline'
  | 'chen_arrears_iou'
  | 'chen_arrears_work'
  | 'chen_arrears_clear'
  | 'chen_sublet_take'
  | 'chen_sublet_intro'
  | 'chen_sublet_decline'
  | 'chen_broker_intro'
  | 'chen_move_out'
  | 'chen_re_rent';

export interface ChenArcResult {
  ok: boolean;
  message: string;
  state: GameState;
}

export interface ChenArcOverview extends NpcArcOverview<ChenArcStage, ChenArcBranch> {
  totalEarned: number;
  rentMonthly: number;
  arrearsCount: number;
  renting: boolean;
}

const getRawChenArc = (state: GameState): ChenArcState | undefined => state.chenArc;
const setChenArc = (state: GameState, chenArc: ChenArcState): GameState => ({ ...state, chenArc });

export function ensureChenArc(state: GameState): ChenArcState {
  const existing = state.chenArc;
  const base = normalizeArcBase<ChenArcBranch>(existing, 'unmet');
  return {
    ...base,
    stage: (base.stage as ChenArcStage) ?? 'unmet',
    totalEarned: existing?.totalEarned ?? 0,
    nodesDone: Array.isArray(existing?.nodesDone) ? existing.nodesDone : [],
    rentMonthly: existing?.rentMonthly ?? CHEN_RENT_MONTHLY,
    arrearsCount: existing?.arrearsCount ?? 0,
    renting: existing?.renting ?? false,
    subletUnlocked: existing?.subletUnlocked ?? false,
    repairedRoom: existing?.repairedRoom ?? false,
    rentGrace: existing?.rentGrace ?? false,
    arrearsByWork: existing?.arrearsByWork ?? false,
  };
}

/** 节点 2 是否已到收租日（已租房、过了一季、还没走过第一次收租） */
export function isChenRentDayDue(state: GameState): boolean {
  const arc = ensureChenArc(state);
  return (
    arc.stage === 'acquainted' &&
    arc.renting &&
    !arc.nodesDone.includes('rent_day') &&
    state.turn >= (arc.metTurn ?? 0) + 1
  );
}

/** 节点 3 雨夜漏水是否可触发 */
export function isChenRepairAvailable(state: GameState): boolean {
  const arc = ensureChenArc(state);
  if (arc.stage !== 'acquainted' || !arc.renting || arc.nodesDone.includes('repair')) return false;
  if (state.turn < 2) return false;
  return getNpcFavorability(state, CHEN_NPC_ID) >= 25 || arc.nodesDone.includes('leak_asked');
}

/** 节点 4 欠租风波是否可触发 */
export function isChenArrearsAvailable(state: GameState): boolean {
  const arc = ensureChenArc(state);
  if (
    (arc.stage !== 'acquainted' && arc.stage !== 'opportunity_ready') ||
    !arc.renting ||
    arc.nodesDone.includes('arrears')
  ) {
    return false;
  }
  return (
    arc.arrearsCount > 0 ||
    arc.rentGrace ||
    state.flags.includes('chen_rent_hide') ||
    state.cash < 300
  );
}

/** 节点 5 转租的念头是否可触发 */
export function isChenSubletAvailable(state: GameState): boolean {
  const arc = ensureChenArc(state);
  if (
    (arc.stage !== 'acquainted' && arc.stage !== 'opportunity_ready') ||
    !arc.renting ||
    arc.nodesDone.includes('sublet')
  ) {
    return false;
  }
  return (
    state.turn >= 3 &&
    state.turn >= (arc.metTurn ?? 0) + 2 &&
    getNpcFavorability(state, CHEN_NPC_ID) >= 50 &&
    arc.arrearsCount === 0
  );
}

/** 节点 6 三栋楼去留：Q4 起、好感 ≥70、且完成过节点 5 ① 或现金 ≥ ¥12,000 */
export function isChenOpportunityReady(state: GameState): boolean {
  const arc = ensureChenArc(state);
  if (arc.stage !== 'acquainted') return false;
  return (
    state.turn >= 4 &&
    getNpcFavorability(state, CHEN_NPC_ID) >= CHEN_REQUIRED_FAVOR &&
    (arc.subletUnlocked || state.cash >= CHEN_CONTRACT_CASH_ALT)
  );
}

function markNode(arc: ChenArcState, key: string): ChenArcState {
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

export function interactWithChen(
  state: GameState,
  _config: GameConfigBundle,
  actionId: ChenInteractionId,
  rng?: Rng,
): ChenArcResult {
  const arc = ensureChenArc(state);
  const r = rng ?? getRngFromState(state);
  const visited = state.npcVisitedTurns ?? {};
  const fav = getNpcFavorability(state, CHEN_NPC_ID);

  if (actionId === 'chen_chat') {
    if (arc.stage === 'unmet') return { ok: false, message: '先去找陈姐看房，才算认识。', state };
    if ((visited.chen_chat ?? -1) === state.turn) {
      return { ok: false, message: '本季已经跟陈姐唠过了。', state };
    }
    const line = getChenDialogue(state, r);
    let next: GameState = { ...state, npcVisitedTurns: { ...visited, chen_chat: state.turn } };
    next = appendArcLog(next, 'info', `【陈姐】${line}`);
    return { ok: true, message: `陈姐：「${line}」`, state: next };
  }

  if (actionId === 'chen_view_room') {
    if (arc.stage !== 'unmet') return { ok: false, message: '房子已经定下了。', state };
    if (state.cash < CHEN_DEPOSIT) {
      return { ok: false, message: `押一付一需 ${formatMoney(CHEN_DEPOSIT)}`, state };
    }
    const nextFav = clamp(fav + 4, 0, 100);
    const notice = '陈姐把钥匙递给你：「顶楼单间，押一付一。钥匙在我这儿，规矩也在我这儿。」';
    let next = setArcNpcFavor(state, CHEN_NPC_ID, nextFav);
    next = {
      ...addCash(next, -CHEN_DEPOSIT),
      flags: addArcFlag(next.flags, 'chen_renting'),
      chenArc: {
        ...markNode(arc, 'view_room'),
        stage: 'acquainted',
        branch: undefined,
        metTurn: state.turn,
        renting: true,
        rentMonthly: CHEN_RENT_MONTHLY,
        unreadNotice: notice,
        memoryNotes: pushArcMemory(
          arc.memoryNotes,
          `第 ${state.turn} 季：定下陈姐家顶楼单间（押一付一 ${formatMoney(CHEN_DEPOSIT)}，${formatMoney(CHEN_RENT_MONTHLY)}/月）。`,
        ),
      },
    };
    next = appendArcLog(next, 'event', `【看房】${notice}`);
    return {
      ok: true,
      message: `定下顶楼单间（-${formatMoney(CHEN_DEPOSIT)}）· 陈姐好感 +4 · 每月房租 ${formatMoney(CHEN_RENT_MONTHLY)}`,
      state: next,
    };
  }

  if (actionId === 'chen_ask_shop') {
    if (arc.stage !== 'unmet' || arc.nodesDone.includes('shop_info')) {
      return { ok: false, message: '铺面的事已经问过了。', state };
    }
    const nextFav = clamp(fav + 2, 0, 100);
    let next = setArcNpcFavor(state, CHEN_NPC_ID, nextFav);
    next = {
      ...next,
      npcVisitedTurns: { ...visited, chen_ask_shop: state.turn },
      chenArc: {
        ...markNode(arc, 'shop_info'),
        memoryNotes: pushArcMemory(
          arc.memoryNotes,
          `第 ${state.turn} 季：向陈姐打听临街铺面（${formatMoney(CHEN_SHOP_RENT_MONTHLY)}/月）。`,
        ),
      },
    };
    next = appendArcLog(next, 'info', '陈姐：「临街铺面一千二一个月。这一季租不起也可以问，问又不收钱。」');
    return {
      ok: true,
      message: `陈姐：「临街铺面 ${formatMoney(CHEN_SHOP_RENT_MONTHLY)}/月。这一季租不起也可以问，问又不收钱。」· 好感 +2`,
      state: next,
    };
  }

  if (actionId === 'chen_ask_leak') {
    if (arc.stage !== 'unmet' || arc.nodesDone.includes('leak_asked')) {
      return { ok: false, message: '该问的都问过了。', state };
    }
    const nextFav = clamp(fav + 2, 0, 100);
    let next = setArcNpcFavor(state, CHEN_NPC_ID, nextFav);
    next = {
      ...next,
      npcVisitedTurns: { ...visited, chen_ask_leak: state.turn },
      chenArc: {
        ...markNode(arc, 'leak_asked'),
        memoryNotes: pushArcMemory(
          arc.memoryNotes,
          `第 ${state.turn} 季：看房时只问了一句「顶楼漏不漏雨」，陈姐多看了你一眼。`,
        ),
      },
    };
    next = appendArcLog(next, 'info', '陈姐：「顶楼那间雨大了是漏过。你问得倒是细。」');
    return { ok: true, message: '陈姐：「顶楼那间雨大了是漏过。你问得倒是细。」· 好感 +2', state: next };
  }

  if (actionId === 'chen_rent_day_pay') {
    if (!isChenRentDayDue(state)) return { ok: false, message: '还没到收租日。', state };
    const due = arc.rentMonthly * 3;
    if (state.cash < due) return { ok: false, message: `现金不足（需 ${formatMoney(due)}）`, state };
    const nextFav = clamp(fav + 6, 0, 100);
    const notice = `第 ${state.turn} 季：收租日按时交租 ${formatMoney(due)}，陈姐：「不是催你，是提醒你。」`;
    let next = setArcNpcFavor(state, CHEN_NPC_ID, nextFav);
    next = {
      ...addCash(next, -due),
      npcVisitedTurns: { ...visited, chen_rent_day: state.turn },
      chenArc: {
        ...markNode(arc, 'rent_day'),
        memoryNotes: pushArcMemory(arc.memoryNotes, notice),
      },
    };
    next = appendArcLog(next, 'info', `【收租日】${notice}（好感 +6）`);
    return { ok: true, message: `按时交租 -${formatMoney(due)} · 陈姐好感 +6`, state: next };
  }

  if (actionId === 'chen_rent_day_grace') {
    if (!isChenRentDayDue(state)) return { ok: false, message: '还没到收租日。', state };
    const nextFav = clamp(fav + 3, 0, 100);
    const notice = `第 ${state.turn} 季：收租日当面说明难处，陈姐缓了一周：「手头紧就开口，别躲着不见人。」`;
    let next = setArcNpcFavor(state, CHEN_NPC_ID, nextFav);
    next = {
      ...next,
      flags: addArcFlag(next.flags, 'chen_rent_grace'),
      npcVisitedTurns: { ...visited, chen_rent_day: state.turn },
      chenArc: {
        ...markNode(arc, 'rent_day'),
        rentGrace: true,
        memoryNotes: pushArcMemory(arc.memoryNotes, notice),
      },
    };
    next = appendArcLog(next, 'info', `【收租日 · 缓一周】${notice}（欠租 7 天标记，7 天内补齐免滞纳金）`);
    return {
      ok: true,
      message: '获准缓一周（欠租 7 天标记，7 天内补齐免滞纳金）· 陈姐好感 +3',
      state: next,
    };
  }

  if (actionId === 'chen_rent_day_hide') {
    if (!isChenRentDayDue(state)) return { ok: false, message: '还没到收租日。', state };
    const nextFav = clamp(fav - 8, 0, 100);
    const notice = `第 ${state.turn} 季：收租日躲着没见陈姐，次日她一早上门敲门。`;
    let next = setArcNpcFavor(state, CHEN_NPC_ID, nextFav);
    next = {
      ...next,
      flags: addArcFlag(next.flags, 'chen_rent_hide'),
      npcVisitedTurns: { ...visited, chen_rent_day: state.turn },
      chenArc: {
        ...markNode(arc, 'rent_day'),
        memoryNotes: pushArcMemory(arc.memoryNotes, notice),
      },
    };
    next = appendArcLog(next, 'risk', `【收租日 · 躲着不见】${notice}（好感 -8）`);
    return { ok: true, message: '躲着不见：陈姐次日一早上门（好感 -8）· 欠租风波触发', state: next };
  }

  if (actionId === 'chen_repair_help') {
    if (!isChenRepairAvailable(state)) return { ok: false, message: '今晚没有漏水要修。', state };
    const nextFav = clamp(fav + 12, 0, 100);
    let next = setArcNpcFavor(state, CHEN_NPC_ID, nextFav);
    next = {
      ...addCash(next, 200),
      flags: addArcFlag(next.flags, 'chen_repaired'),
      npcVisitedTurns: { ...visited, chen_repair: state.turn },
      stats: {
        ...next.stats,
        stamina: clamp(next.stats.stamina - 12, 0, next.stats.staminaMax),
      },
      chenArc: {
        ...markNode(arc, 'repair'),
        repairedRoom: true,
        memoryNotes: pushArcMemory(
          arc.memoryNotes,
          `第 ${state.turn} 季：雨夜帮陈姐修顶楼漏水，她嘴硬心软减了 ¥200 房租。`,
        ),
      },
    };
    next = appendArcLog(next, 'info', `【雨夜漏水】顶楼那间又漏了，你上去搭了把手：房租 -¥200、体力 -12、陈姐好感 +12。`);
    return { ok: true, message: '帮陈姐补漏：本月房租 -¥200 · 体力 -12 · 陈姐好感 +12', state: next };
  }

  if (actionId === 'chen_repair_call') {
    if (!isChenRepairAvailable(state)) return { ok: false, message: '今晚没有漏水要修。', state };
    if (state.cash < 80) return { ok: false, message: '介绍费需 ¥80', state };
    const nextFav = clamp(fav + 5, 0, 100);
    const notice = `第 ${state.turn} 季：雨夜帮陈姐叫了认识的水电工（自付介绍费 ¥80）。`;
    let next = setArcNpcFavor(state, CHEN_NPC_ID, nextFav);
    next = {
      ...addCash(next, -80),
      npcVisitedTurns: { ...visited, chen_repair: state.turn },
      chenArc: {
        ...markNode(arc, 'repair'),
        memoryNotes: pushArcMemory(arc.memoryNotes, notice),
      },
    };
    next = appendArcLog(next, 'info', `【雨夜漏水】帮陈姐叫了水电工（-¥80），陈姐好感 +5。`);
    return { ok: true, message: '帮陈姐叫水电工：-¥80 · 陈姐好感 +5', state: next };
  }

  if (actionId === 'chen_repair_decline') {
    if (!isChenRepairAvailable(state)) return { ok: false, message: '今晚没有漏水要修。', state };
    const nextFav = clamp(fav - 2, 0, 100);
    const notice = `第 ${state.turn} 季：雨夜陈姐喊你搭把手，你婉拒了。陈姐：「行，我再想办法。」`;
    let next = setArcNpcFavor(state, CHEN_NPC_ID, nextFav);
    next = {
      ...next,
      npcVisitedTurns: { ...visited, chen_repair: state.turn },
      chenArc: {
        ...markNode(arc, 'repair'),
        memoryNotes: pushArcMemory(arc.memoryNotes, notice),
      },
    };
    next = appendArcLog(next, 'info', `【雨夜漏水】婉拒了陈姐，她只说了句「行，我再想办法。」（好感 -2）`);
    return { ok: true, message: '婉拒：陈姐「行，我再想办法。」· 好感 -2', state: next };
  }

  if (actionId === 'chen_arrears_iou') {
    if (!isChenArrearsAvailable(state)) return { ok: false, message: '眼下没有欠租要谈。', state };
    const borrowed = r.int(450, 900);
    const nextFav = clamp(fav + 8, 0, 100);
    let next = setArcNpcFavor(state, CHEN_NPC_ID, nextFav);
    next = {
      ...addCash(next, borrowed, true),
      flags: addArcFlag(next.flags, 'chen_iou'),
      npcVisitedTurns: { ...visited, chen_arrears: state.turn },
      chenArc: {
        ...markNode(arc, 'arrears'),
        arrearsCount: Math.max(1, arc.arrearsCount),
        memoryNotes: pushArcMemory(
          arc.memoryNotes,
          `第 ${state.turn} 季：打欠条分 3 期还陈姐 ¥${borrowed}（免滞纳金）。`,
        ),
      },
    };
    next = appendArcLog(next, 'info', `【欠租风波 · 打欠条】+${formatMoney(borrowed)}，分 3 期还、免滞纳金，陈姐好感 +8。`);
    return { ok: true, message: `打欠条分 3 期：+${formatMoney(borrowed)} · 免滞纳金 · 陈姐好感 +8`, state: next };
  }

  if (actionId === 'chen_arrears_work') {
    if (!isChenArrearsAvailable(state)) return { ok: false, message: '眼下没有欠租要谈。', state };
    const credit = r.int(80, 120);
    const nextFav = clamp(fav + 10, 0, 100);
    let next = setArcNpcFavor(state, CHEN_NPC_ID, nextFav);
    next = {
      ...addCash(next, credit),
      flags: addArcFlag(next.flags, 'chen_arrears_work'),
      npcVisitedTurns: { ...visited, chen_arrears: state.turn },
      stats: {
        ...next.stats,
        stamina: clamp(next.stats.stamina - 8, 0, next.stats.staminaMax),
      },
      chenArc: {
        ...markNode(arc, 'arrears'),
        arrearsByWork: true,
        arrearsCount: Math.max(0, arc.arrearsCount - 1),
        memoryNotes: pushArcMemory(
          arc.memoryNotes,
          `第 ${state.turn} 季：每周帮楼里清扫、换灯泡、搬东西抵租（折 ¥80–¥120/次，体力 -8/次）。`,
        ),
      },
    };
    next = appendArcLog(next, 'info', `【欠租风波 · 干活抵租】折 ${formatMoney(credit)}、体力 -8，陈姐好感 +10。`);
    return { ok: true, message: `干活抵租：折 ${formatMoney(credit)} · 体力 -8 · 陈姐好感 +10（抵完为止）`, state: next };
  }

  if (actionId === 'chen_arrears_clear') {
    if (!isChenArrearsAvailable(state) && !(arc.renting && arc.arrearsCount > 0)) return { ok: false, message: '眼下没有欠租要谈。', state };
    if (state.cash < arc.rentMonthly) {
      return { ok: false, message: `需 ${formatMoney(arc.rentMonthly)}`, state };
    }
    const nextFav = clamp(fav + 5, 0, 100);
    const notice = `第 ${state.turn} 季：欠租风波里当天凑钱把租金结清（-${formatMoney(arc.rentMonthly)}），不欠人情。`;
    let next = setArcNpcFavor(state, CHEN_NPC_ID, nextFav);
    next = {
      ...addCash(next, -arc.rentMonthly),
      flags: next.flags.filter(flag => flag !== 'chen_arrears' && flag !== 'chen_rent_hide'),
      npcVisitedTurns: { ...visited, chen_arrears: state.turn },
      chenArc: {
        ...markNode(arc, 'arrears'),
        arrearsCount: 0,
        rentGrace: false,
        memoryNotes: pushArcMemory(arc.memoryNotes, notice),
      },
    };
    next = appendArcLog(next, 'info', `【欠租风波 · 当天结清】-${formatMoney(arc.rentMonthly)}，不欠人情，陈姐好感 +5。`);
    return { ok: true, message: `当天凑钱结清 -${formatMoney(arc.rentMonthly)} · 陈姐好感 +5`, state: next };
  }

  if (actionId === 'chen_sublet_take') {
    if (!isChenSubletAvailable(state)) return { ok: false, message: '陈姐还没跟你提转租的事。', state };
    if (state.cash < CHEN_SUBLET_DEPOSIT) {
      return { ok: false, message: `转租押金需 ${formatMoney(CHEN_SUBLET_DEPOSIT)}`, state };
    }
    const nextFav = clamp(fav + 8, 0, 100);
    const notice = '接下二楼两间转租：每月差价 ¥150–¥250 归你。陈姐：「丑话说前头：人是你领进来的，出了事你担着。」';
    let next = setArcNpcFavor(state, CHEN_NPC_ID, nextFav);
    next = {
      ...addCash(next, -CHEN_SUBLET_DEPOSIT),
      flags: addArcFlag(next.flags, 'chen_sublet'),
      npcVisitedTurns: { ...visited, chen_sublet: state.turn },
      chenArc: {
        ...markNode(arc, 'sublet'),
        subletUnlocked: true,
        unreadNotice: notice,
        memoryNotes: pushArcMemory(
          arc.memoryNotes,
          `第 ${state.turn} 季：付押金 ${formatMoney(CHEN_SUBLET_DEPOSIT)} 接下陈姐二楼两间转租，解锁「转租」。`,
        ),
      },
    };
    next = appendArcLog(next, 'event', `【转租】${notice}`);
    return { ok: true, message: `接下转租 -${formatMoney(CHEN_SUBLET_DEPOSIT)} 押金 · 每月差价 ¥150–¥250 · 陈姐好感 +8`, state: next };
  }

  if (actionId === 'chen_sublet_intro') {
    if (!isChenSubletAvailable(state)) return { ok: false, message: '陈姐还没跟你提转租的事。', state };
    const nextFav = clamp(fav + 5, 0, 100);
    const fee = 150;
    let next = setArcNpcFavor(state, CHEN_NPC_ID, nextFav);
    next = {
      ...addCash(next, fee, true),
      npcVisitedTurns: { ...visited, chen_sublet: state.turn },
      chenArc: {
        ...markNode(arc, 'sublet'),
        totalEarned: arc.totalEarned + fee,
        memoryNotes: pushArcMemory(arc.memoryNotes, `第 ${state.turn} 季：只帮忙介绍租客，收陈姐辛苦费 ¥150。`),
      },
    };
    next = appendArcLog(next, 'income', `【介绍租客】辛苦费 +${formatMoney(fee)}，陈姐好感 +5。`);
    return { ok: true, message: `只帮忙介绍租客：+${formatMoney(fee)} 辛苦费 · 陈姐好感 +5`, state: next };
  }

  if (actionId === 'chen_sublet_decline') {
    if (!isChenSubletAvailable(state)) return { ok: false, message: '陈姐还没跟你提转租的事。', state };
    let next: GameState = {
      ...state,
      npcVisitedTurns: { ...visited, chen_sublet: state.turn },
      chenArc: {
        ...markNode(arc, 'sublet'),
        memoryNotes: pushArcMemory(arc.memoryNotes, `第 ${state.turn} 季：婉拒了陈姐的转租提议。`),
      },
    };
    next = appendArcLog(next, 'info', '陈姐：「不接就不接，房子我先空着。」');
    return { ok: true, message: '不接转租：好感不变', state: next };
  }

  if (actionId === 'chen_broker_intro') {
    if (arc.stage !== 'resolved_broker') {
      return { ok: false, message: '只有把楼介绍给收房的人之后才做得成这行。', state };
    }
    if ((visited.chen_broker_intro ?? -1) === state.turn) {
      return { ok: false, message: '本季已经介绍过一单了。', state };
    }
    const fee = r.int(CHEN_BROKER_INTRO_MIN, CHEN_BROKER_INTRO_MAX);
    const notice = `第 ${state.turn} 季：群租中介又介绍成一单（+${formatMoney(fee)}，热度 +2）。`;
    let next: GameState = {
      ...addCash(state, fee, true),
      npcVisitedTurns: { ...visited, chen_broker_intro: state.turn },
      stats: { ...state.stats, heat: clamp(state.stats.heat + 2, 0, 100) },
      chenArc: {
        ...arc,
        totalEarned: arc.totalEarned + fee,
        memoryNotes: pushArcMemory(arc.memoryNotes, notice),
      },
    };
    next = appendArcLog(next, 'risk', `【群租中介】${notice}`);
    return { ok: true, message: `群租中介：介绍费 +${formatMoney(fee)} · 热度 +2`, state: next };
  }

  if (actionId === 'chen_move_out') {
    if (!arc.renting) return { ok: false, message: '目前没有在租的顶楼单间。', state };
    let next: GameState = {
      ...state,
      flags: addArcFlag(state.flags, 'chen_vacated'),
      chenArc: {
        ...arc,
        renting: false,
        memoryNotes: pushArcMemory(arc.memoryNotes, `第 ${state.turn} 季：退租交还顶楼单间钥匙。`),
      },
    };
    next = appendArcLog(next, 'info', '【退租】把顶楼单间钥匙交还给陈姐，不再按季扣租。');
    return { ok: true, message: '已退租，顶楼单间钥匙已交还陈姐。', state: next };
  }

  if (actionId === 'chen_re_rent') {
    if (arc.stage === 'unmet') return { ok: false, message: '请先去二号楼看房签约。', state };
    if (arc.renting) return { ok: false, message: '当前已在租住顶楼单间。', state };
    const rent = arc.rentMonthly || CHEN_RENT_MONTHLY;
    if (state.cash < rent) {
      return { ok: false, message: `续租需先付本月房租 ${formatMoney(rent)}`, state };
    }
    let next: GameState = {
      ...addCash(state, -rent),
      flags: state.flags.filter((f) => f !== 'chen_vacated'),
      chenArc: {
        ...arc,
        renting: true,
        arrearsCount: 0,
        rentGrace: false,
        memoryNotes: pushArcMemory(
          arc.memoryNotes,
          `第 ${state.turn} 季：向陈姐重新续租顶楼单间（-${formatMoney(rent)}）。`,
        ),
      },
    };
    next = appendArcLog(next, 'info', `【续租】重新向陈姐租下顶楼单间（-${formatMoney(rent)}）。`);
    return { ok: true, message: `续租成功（-${formatMoney(rent)}），顶楼单间重新开门。`, state: next };
  }

  return { ok: false, message: '未知互动', state };
}

export function sendGiftToChenViaPhone(
  state: GameState,
  config: GameConfigBundle,
): ChenArcResult {
  return sendArcPhoneGift<ChenArcState>(state, config, {
    npcId: CHEN_NPC_ID,
    blockedMessage: '陈姐已经离开东桥街，消息发不过去了。',
    isBlocked: (arc) => arc.stage === 'resolved_broker',
    note: (turn, giftLabel) => `第 ${turn} 季：通过手机给陈姐送去${giftLabel}，她嘴上说破费，回头在楼道里多给你留了盏灯。`,
    getArc: ensureChenArc,
    setArc: setChenArc,
  });
}

export function chooseChenOpportunityBranch(
  state: GameState,
  config: GameConfigBundle,
  branch: ChenArcBranch,
  rng?: Rng,
): ChenArcResult {
  const arc = ensureChenArc(state);
  if (arc.stage !== 'opportunity_ready') {
    return { ok: false, message: '当前没有待回应的陈姐三栋楼去留邀约。', state };
  }
  const r = rng ?? getRngFromState(state);
  const curFav = getNpcFavorability(state, CHEN_NPC_ID);
  const decided = {
    decisionTurn: state.turn,
    quartersSinceDecision: 0,
    followupMilestoneDone: false,
  };

  if (branch === 'contract') {
    if (state.cash < CHEN_CONTRACT_DEPOSIT) {
      return {
        ok: false,
        message: `整栋承包押金不足（需 ${formatMoney(CHEN_CONTRACT_DEPOSIT)}）`,
        state,
      };
    }
    const notice =
      '【整栋承包】押金 ¥6,000 已付，签下三年承包：每月交陈姐保底 ¥4,300，超出归你（每季净收入 +¥2,400–¥5,400）；自己住的那间免租；解锁「二房东」。';
    const note = `第 ${state.turn} 季：付押金 ${formatMoney(CHEN_CONTRACT_DEPOSIT)} 整栋承包陈姐的三栋楼（三年），陈姐留在街上当顾问。`;
    let next = setArcNpcFavor(state, CHEN_NPC_ID, curFav + 15);
    next = setArcNpcFavor(next, CHEN_ZHOU_NPC_ID, getNpcFavorability(next, CHEN_ZHOU_NPC_ID) + 3);
    next = {
      ...addCash(next, -CHEN_CONTRACT_DEPOSIT),
      flags: [
        ...addArcFlag(
          addArcFlag(
            addArcFlag(
              addArcFlag(
                addArcFlag(next.flags, 'chen_branch_contract'),
                'chen_erfangdong',
              ),
              'chen_no_rent',
            ),
            'city_chen_contract',
          ),
          'city_lights_plus_two',
        ),
      ],
      chenArc: {
        ...arc,
        ...decided,
        stage: 'resolved_contract',
        branch: 'contract',
        unreadNotice: notice,
        memoryNotes: pushArcMemory(arc.memoryNotes, note),
      },
    };
    next = appendArcLog(next, 'event', `【整栋承包】${note}`);
    return { ok: true, message: notice, state: next };
  }

  if (branch === 'sublet_fitout') {
    if (state.cash < CHEN_FITOUT_COST) {
      return {
        ok: false,
        message: `翻新两间临街铺面资金不足（需 ${formatMoney(CHEN_FITOUT_COST)}）`,
        state,
      };
    }
    const rentUp = r.int(50, 100);
    const notice = `【合伙翻新做日租】你出 ¥8,000 翻新两间临街铺面，占四成，每季 +¥900–¥1,800；解锁「短租」；沿街房租普涨 10%，你的房租每月多 ¥${rentUp}。陈姐心里别扭：「租客换得太勤，连名字都记不住。」`;
    const note = `第 ${state.turn} 季：出资 ${formatMoney(CHEN_FITOUT_COST)} 与陈姐合伙翻新两间临街铺面做日租（占四成），街口热闹起来。`;
    let next = setArcNpcFavor(state, CHEN_NPC_ID, curFav + 8);
    next = {
      ...addCash(next, -CHEN_FITOUT_COST),
      flags: [
        ...addArcFlag(addArcFlag(addArcFlag(next.flags, 'chen_branch_sublet_fitout'), 'chen_short_stay'), 'city_chen_fitout'),
      ],
      chenArc: {
        ...arc,
        ...decided,
        stage: 'resolved_sublet_fitout',
        branch: 'sublet_fitout',
        rentMonthly: arc.rentMonthly + rentUp,
        unreadNotice: notice,
        memoryNotes: pushArcMemory(arc.memoryNotes, note),
      },
    };
    next = appendArcLog(next, 'event', `【合伙翻新】${note}`);
    return { ok: true, message: notice, state: next };
  }

  if (branch === 'keep_agent') {
    const notice =
      '【劝她留着 · 找靠谱代管】陈姐留在东桥街，常来串门；你的房租永久降到 ¥300/月；每季代管抽成 +¥300–¥600；解锁「低价好房」。老周说：「这样最好，都是熟面孔。」';
    const note = `第 ${state.turn} 季：劝陈姐留在东桥街，靠转租人脉替她找靠谱代管、拉来稳定租客。`;
    let next = setArcNpcFavor(state, CHEN_NPC_ID, curFav + 12);
    next = setArcNpcFavor(next, 'auntie_wang', getNpcFavorability(next, 'auntie_wang') + 3);
    next = setArcNpcFavor(next, 'partner', getNpcFavorability(next, 'partner') + 3);
    next = {
      ...next,
      flags: [
        ...addArcFlag(
          addArcFlag(addArcFlag(addArcFlag(next.flags, 'chen_branch_keep_agent'), 'chen_low_rent_room'), 'city_chen_keep'),
          'chen_ending_lamp',
        ),
      ],
      stats: { ...next.stats, reputation: clamp(next.stats.reputation + 3, -100, 100) },
      chenArc: {
        ...arc,
        ...decided,
        stage: 'resolved_keep_agent',
        branch: 'keep_agent',
        rentMonthly: CHEN_LOW_RENT_MONTHLY,
        unreadNotice: notice,
        memoryNotes: pushArcMemory(arc.memoryNotes, note),
      },
    };
    next = appendArcLog(next, 'event', `【留楼代管】${note}`);
    return { ok: true, message: notice, state: next };
  }

  // broker：介绍给收房的人（灰色）
  const fee = r.int(5000, 8000);
  const notice = `【介绍给收房的人】一次性介绍费 +${formatMoney(fee)}；陈姐随儿子去了外地，不再回来；老周好感 -10；解锁「群租中介」（每季可介绍一次，¥2,000–¥3,000，热度 +2/次）；沿街房租涨 15%，招租纸贴满街口。`;
  const note = `第 ${state.turn} 季：把陈姐的三栋楼介绍给收房的人，拿了一次性介绍费 ${formatMoney(fee)}，陈姐走了。`;
  let next = setArcNpcFavor(state, CHEN_NPC_ID, curFav - 30);
  next = setArcNpcFavor(next, CHEN_ZHOU_NPC_ID, getNpcFavorability(next, CHEN_ZHOU_NPC_ID) - 10);
  next = applyStressDelta(next, config, 3);
  next = {
    ...addCash(next, fee, true),
    flags: [
      ...addArcFlag(
        addArcFlag(
          addArcFlag(
            addArcFlag(next.flags, 'chen_branch_broker'),
            'chen_group_broker',
          ),
          'city_chen_broker',
        ),
        'zhou_node5_threshold_6000',
      ),
      ...(next.flags.includes('chen_ending_phone_changed') ? [] : ['chen_ending_phone_changed']),
    ],
    chenArc: {
      ...arc,
      ...decided,
      stage: 'resolved_broker',
      branch: 'broker',
      rentMonthly: Math.round(arc.rentMonthly * 1.15),
      totalEarned: arc.totalEarned + fee,
      unreadNotice: notice,
      memoryNotes: pushArcMemory(arc.memoryNotes, note),
    },
  };
  next = appendArcLog(next, 'risk', `【介绍收房】${note}`);
  return { ok: true, message: notice, state: next };
}

export function quarterlyRent(state: GameState): number {
  const arc = ensureChenArc(state);
  return arc.renting && !['unmet', 'resolved_contract', 'resolved_contract_lost'].includes(arc.stage)
    ? arc.rentMonthly * 3 : 0;
}

/**
 * 季度结算：房租、转租差价、分支收益、节点 6 邀约。
 * 返回的 notice 会进入跨季通知；state.cash 的变化由调用方记入结算面板。
 */
export function evaluateChenArcOnQuarterAdvance(
  state: GameState,
  _config: GameConfigBundle,
  rng?: Rng,
): { state: GameState; notice: string | null } {
  const arc = ensureChenArc(state);
  if (arc.stage === 'unmet') return { state, notice: null };
  const r = rng ?? getRngFromState(state);
  const notes: string[] = [];
  let next = state;
  let cur = arc;

  // ① 房租（分支 A 承包免租；被收房后不再交租；其余租房阶段都按季结算）
  const due = quarterlyRent(state);
  if (due > 0) {
    if (next.cash >= due) {
      next = addCash(next, -due);
      notes.push(`房租 -${formatMoney(due)}（${formatMoney(cur.rentMonthly)}/月 × 3）`);
    } else {
      cur = { ...cur, arrearsCount: cur.arrearsCount + 1 };
      next = setArcNpcFavor(next, CHEN_NPC_ID, getNpcFavorability(next, CHEN_NPC_ID) - 3);
      next = { ...next, flags: addArcFlag(next.flags, 'chen_arrears') };
      notes.push(
        `欠租：这季房租没凑齐（需 ${formatMoney(due)}），陈姐：「我也不是开善堂的。可你人没跑，我就再等等。」`,
      );
    }
  }

  // ② 转租差价（节点 5 ①）
  if (cur.subletUnlocked && cur.renting) {
    const spread = r.int(150, 250) * 3;
    next = addCash(next, spread, true);
    cur = { ...cur, totalEarned: cur.totalEarned + spread };
    notes.push(`转租差价 +${formatMoney(spread)}`);
  }

  // ③ 按分支结算
  let unlockNotice: string | null = null;
  if (cur.stage === 'acquainted') {
    if (isChenOpportunityReady(next)) {
      const res = tryUnlockArcOpportunity<ChenArcState>({ ...next, chenArc: cur }, {
        npcId: CHEN_NPC_ID,
        requiredShifts: 1,
        requiredFavor: CHEN_REQUIRED_FAVOR,
        opportunityFlag: 'chen_opportunity_unlocked',
        opportunityStage: 'opportunity_ready',
        opportunityNotice:
          '【重要机会】陈姐找你坐下来说话：她腰不行了，三栋楼跑不动了，问你愿不愿意接。打开手机或去青禾商店回应。',
        opportunityNote: (turn) =>
          `第 ${turn} 季：陈姐把腰间那串黄铜钥匙按在桌上，正式提起三栋楼的去留。`,
        getArc: ensureChenArc,
        setArc: setChenArc,
      });
      next = res.state;
      cur = ensureChenArc(next);
      unlockNotice = res.notice;
    }
  } else if (cur.stage === 'resolved_contract') {
    const q = cur.quartersSinceDecision + 1;
    if (next.cash < CHEN_CONTRACT_GUARANTEE_MONTHLY) {
      if (cur.arrearsCount === 0) {
        cur = { ...cur, quartersSinceDecision: q, arrearsCount: 1 };
        notes.push(
          `保底没交上（需 ${formatMoney(CHEN_CONTRACT_GUARANTEE_MONTHLY)}），陈姐先替你垫了一次：「下个月别让我再跑一趟。」`,
        );
      } else {
        cur = { ...cur, quartersSinceDecision: q, stage: 'resolved_contract_lost' };
        next = { ...next, flags: addArcFlag(next.flags, 'chen_contract_lost') };
        cur = {
          ...cur,
          memoryNotes: pushArcMemory(
            cur.memoryNotes,
            `第 ${next.turn} 季：第二次没交上保底，陈姐按合同收回三栋楼，押金不退。`,
          ),
        };
        notes.push('第二次没交上保底：陈姐按合同收回三栋楼，押金不退。');
      }
    } else {
      const income = r.int(2400, 5400);
      next = addCash(next, income, true);
      const hitKeys = q >= 2 && cur.arrearsCount === 0 && !cur.followupMilestoneDone;
      cur = {
        ...cur,
        quartersSinceDecision: q,
        totalEarned: cur.totalEarned + income,
        followupMilestoneDone: cur.followupMilestoneDone || hitKeys,
      };
      notes.push(`整栋承包净收入 +${formatMoney(income)}（保底已交陈姐）`);
      if (hitKeys) {
        next = { ...next, flags: addArcFlag(next.flags, 'chen_ending_keys') };
        cur = {
          ...cur,
          memoryNotes: pushArcMemory(
            cur.memoryNotes,
            `第 ${next.turn} 季：整栋承包满 2 季且每季按时交保底，陈姐把腰间那串黄铜钥匙摘下一半递给你——「东桥街的灯，后来是你一间间点亮的。」`,
          ),
        };
        notes.push('陈姐把腰间那串黄铜钥匙摘下一半递给你：「东桥街的灯，后来是你一间间点亮的。」');
      }
    }
  } else if (cur.stage === 'resolved_sublet_fitout') {
    const q = cur.quartersSinceDecision + 1;
    const income = r.int(900, 1800);
    next = addCash(next, income, true);
    cur = { ...cur, quartersSinceDecision: q, totalEarned: cur.totalEarned + income };
    notes.push(`合伙翻新 · 日租分成 +${formatMoney(income)}`);
  } else if (cur.stage === 'resolved_keep_agent') {
    const q = cur.quartersSinceDecision + 1;
    const income = r.int(300, 600);
    next = addCash(next, income, true);
    cur = { ...cur, quartersSinceDecision: q, totalEarned: cur.totalEarned + income };
    notes.push(`代管抽成 +${formatMoney(income)}（陈姐常来串门）`);
  } else if (cur.stage === 'resolved_broker' || cur.stage === 'resolved_contract_lost') {
    cur = { ...cur, quartersSinceDecision: cur.quartersSinceDecision + 1 };
  }

  next = { ...next, chenArc: cur };
  const note = notes.length > 0 ? `【陈姐】${notes.join('；')}。` : null;
  if (note) next = appendArcLog(next, note.includes('欠租') || note.includes('收回') ? 'risk' : 'income', note);
  if (unlockNotice) {
    next = { ...next, chenArc: { ...ensureChenArc(next), unreadNotice: unlockNotice } };
    return { state: next, notice: unlockNotice };
  }
  return { state: next, notice: note };
}

export function clearChenUnreadNotice(state: GameState): GameState {
  return clearArcUnreadNotice(state, getRawChenArc, setChenArc);
}

export function getChenArcOverview(
  state: GameState,
  _config: GameConfigBundle,
): ChenArcOverview {
  const arc = ensureChenArc(state);
  const fav = getNpcFavorability(state, CHEN_NPC_ID);

  const stageMeta: Record<ChenArcStage, { stageLabel: string; npcStatusLabel: string }> = {
    unmet: { stageLabel: '尚未结识', npcStatusLabel: '未建联' },
    acquainted: { stageLabel: '租住东桥街', npcStatusLabel: '街口房东' },
    opportunity_ready: { stageLabel: '三栋楼待抉择', npcStatusLabel: '邀你接手' },
    resolved_contract: { stageLabel: '整栋承包', npcStatusLabel: '二房东' },
    resolved_contract_lost: { stageLabel: '合同收回', npcStatusLabel: '被收房' },
    resolved_sublet_fitout: { stageLabel: '合伙翻新做日租', npcStatusLabel: '合伙人' },
    resolved_keep_agent: { stageLabel: '留楼代管', npcStatusLabel: '老房东' },
    resolved_broker: { stageLabel: '介绍收房', npcStatusLabel: '群租中介' },
  };

  let unlockHint = '';
  if (arc.stage === 'unmet') {
    unlockHint = '在青禾商店找「去陈姐家看房」定下顶楼单间，即可结识陈姐。';
  } else if (arc.stage === 'acquainted') {
    unlockHint = `推进至第 4 季并满足：好感 ${fav}/${CHEN_REQUIRED_FAVOR}、完成转租节点或现金 ≥ ${formatMoney(CHEN_CONTRACT_CASH_ALT)}。`;
  } else if (arc.stage === 'opportunity_ready') {
    unlockHint = '请在下方或青禾商店回应陈姐三栋楼的去留（4 种不可逆分支）。';
  } else if (arc.stage === 'resolved_contract') {
    unlockHint = `整栋承包第 ${arc.quartersSinceDecision} 季 · 累计净收入 ${formatMoney(arc.totalEarned)}`;
  } else if (arc.stage === 'resolved_contract_lost') {
    unlockHint = '合同已被收回，押金不退；可继续住（按租金交租）。';
  } else if (arc.stage === 'resolved_sublet_fitout') {
    unlockHint = `合伙日租第 ${arc.quartersSinceDecision} 季 · 累计分成 ${formatMoney(arc.totalEarned)}`;
  } else if (arc.stage === 'resolved_keep_agent') {
    unlockHint = `留楼代管第 ${arc.quartersSinceDecision} 季 · 累计抽成 ${formatMoney(arc.totalEarned)}`;
  } else {
    unlockHint = `群租中介第 ${arc.quartersSinceDecision} 季 · 累计介绍费 ${formatMoney(arc.totalEarned)}`;
  }

  const activeEffects: string[] = [];
  if (arc.stage === 'acquainted' || arc.stage === 'opportunity_ready') {
    activeEffects.push(`房租 ${formatMoney(arc.rentMonthly)}/月（按季结算）`);
    if (arc.subletUnlocked) activeEffects.push('转租差价 ¥150–¥250/月');
    if (arc.repairedRoom) activeEffects.push('她帮你修过房的人情');
  } else if (arc.stage === 'resolved_contract') {
    activeEffects.push(
      '二房东 · 每季净收入 ¥2,400–¥5,400',
      '自己住的那间免租',
      '城市：街口多出修车摊和早餐摊，夜里多亮 2 盏灯',
    );
  } else if (arc.stage === 'resolved_sublet_fitout') {
    activeEffects.push(
      '短租 · 每季分成 ¥900–¥1,800',
      `沿街房租普涨：你的房租 ${formatMoney(arc.rentMonthly)}/月`,
      '城市：临街铺面改成短租和外摆',
    );
  } else if (arc.stage === 'resolved_keep_agent') {
    activeEffects.push(
      `房租永久 ${formatMoney(arc.rentMonthly)}/月`,
      '低价好房 · 每季可推荐一位朋友低价入住',
      '每季代管抽成 ¥300–¥600',
      '城市：三栋楼维持原样，老住户不搬走',
    );
  } else if (arc.stage === 'resolved_broker') {
    activeEffects.push(
      '群租中介 · 每季可介绍一次（¥2,000–¥3,000，热度 +2）',
      `沿街房租涨 15%：你的房租 ${formatMoney(arc.rentMonthly)}/月`,
      '陈姐已离开东桥街',
    );
  } else if (arc.stage === 'resolved_contract_lost') {
    activeEffects.push(`房租 ${formatMoney(arc.rentMonthly)}/月`, '合同收回 · 押金不退');
  }

  const base = buildNpcArcOverview(state, {
    npcId: CHEN_NPC_ID,
    npcTitle: '陈姐 · 东桥街包租婆',
    arc,
    stage: arc.stage,
    stageMeta,
    requiredShifts: 1,
    requiredFavor: CHEN_REQUIRED_FAVOR,
    unlockHint,
    totalEarned: arc.totalEarned,
    penaltyCount: arc.arrearsCount,
    blocked: arc.stage === 'resolved_broker',
    activeEffects,
  });

  return {
    ...base,
    totalEarned: arc.totalEarned,
    rentMonthly: arc.rentMonthly,
    arrearsCount: arc.arrearsCount,
    renting: arc.renting,
  };
}
