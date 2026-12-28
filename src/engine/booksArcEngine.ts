import type {
  BooksArcBranch,
  BooksArcStage,
  BooksArcState,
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

/** 何老师：东桥书局店主（复用 npcs.json teacher_he） */
export const BOOKS_NPC_ID = 'teacher_he';
export const BOOKS_WANG_NPC_ID = 'auntie_wang';
export const BOOKS_ZHOU_NPC_ID = 'district_cop';

export const BOOKS_NODE2_TURN = 3;
export const BOOKS_NODE3_TURN = 3;
export const BOOKS_NODE4_TURN = 4;
export const BOOKS_NODE5_TURN = 5;
export const BOOKS_NODE2_FAVOR = 30;
export const BOOKS_NODE3_FAVOR = 35;
export const BOOKS_NODE4_FAVOR = 50;
export const BOOKS_NODE5_FAVOR = 60;
export const BOOKS_NODE6_FAVOR = 70;
export const BOOKS_NODE6_SPLIT_FAVOR = 40;
export const BOOKS_ZHOU_CROSSOVER_FAVOR = 35;
export const BOOKS_WANG_CROSSOVER_FAVOR = 50;

export const BOOKS_MEET_SORT_PAY = 60;
export const BOOKS_MEET_BUY_COST = 30;
export const BOOKS_PRINT_BET = 200;
export const BOOKS_PRINT_WARNED_BONUS = 4;
export const BOOKS_LOAN_AMOUNT = 500;
export const BOOKS_FOLLOW_INVEST = 1000;
export const BOOKS_PARTNER_COST_MID = 6000;
export const BOOKS_PARTNER_COST_HIGH = 3000;
export const BOOKS_PARTNER_CONTRACT_OFF = 1000;
export const BOOKS_PARTNER_WANG_OFF = 1000;
export const BOOKS_PARTNER_WANG_POACH_EXTRA = 500;
export const BOOKS_PARTNER_FAVOR = 12;
export const BOOKS_CRAFT_FAVOR = 6;
export const BOOKS_CRAFT_ELOQUENCE_LEVEL = 3;
export const BOOKS_PIRATE_COST = 2000;
export const BOOKS_PIRATE_TOPUP = 1000;
export const BOOKS_PIRATE_FAVOR = 8;
export const BOOKS_PIRATE_STRESS = 4;
export const BOOKS_PIRATE_PAPER_MIN = 500;
export const BOOKS_PIRATE_PAPER_MAX = 1000;
export const BOOKS_PIRATE_COLLAPSE_CHANCE = 0.35;
export const BOOKS_PIRATE_LOSS_MIN = 2000;
export const BOOKS_PIRATE_LOSS_MAX = 5000;
export const BOOKS_SPLIT_FAVOR = -10;
export const BOOKS_FINALE_EXPAND_COST = 1000;
export const BOOKS_FINALE_RECOVER_MIN = 1000;
export const BOOKS_FINALE_RECOVER_MAX = 2000;
export const BOOKS_FINALE_ZHOU_RECOVER_BONUS = 500;
export const BOOKS_FINALE_HELP_STAMINA = 6;
export const BOOKS_FINALE_FAVOR_HELP = 6;
export const BOOKS_FINALE_FAVOR_TEA = 4;
export const BOOKS_FINALE_FAVOR_DECLINE = 2;
export const BOOKS_FINALE_FAVOR_IGNORE = -2;
export const BOOKS_PARTNER_DIVIDEND = 300;
export const BOOKS_PARTNER_DIVIDEND_HIGH = 500;
export const BOOKS_TEACH_READ_FAVOR = 4;
export const BOOKS_TEACH_READ_STRESS = -5;

export type BooksFavorTier = 'low' | 'mid' | 'high';

export function getBooksFavorTier(favor: number): BooksFavorTier {
  if (favor <= 29) return 'low';
  if (favor <= 69) return 'mid';
  return 'high';
}

export const BOOKS_QUIET_PAY: Record<BooksFavorTier, number> = { low: 60, mid: 90, high: 130 };
export const BOOKS_EXAM_PAY: Record<BooksFavorTier, number> = { low: 80, mid: 120, high: 160 };
export const BOOKS_EXAM_SKILL_LEVEL = 3;
export const BOOKS_EXAM_SKILL_BONUS = 10;
export const BOOKS_EXAM_PAY_CAP = 160;
export const BOOKS_TEACH_PAY: Record<BooksFavorTier, number> = { low: 60, mid: 110, high: 160 };

export function getBooksQuietPay(state: GameState): number {
  return BOOKS_QUIET_PAY[getBooksFavorTier(getNpcFavorability(state, BOOKS_NPC_ID))];
}

export function getBooksExamPay(state: GameState): number {
  const base = BOOKS_EXAM_PAY[getBooksFavorTier(getNpcFavorability(state, BOOKS_NPC_ID))];
  const bonus =
    state.skills.eloquence >= BOOKS_EXAM_SKILL_LEVEL || state.skills.finance >= BOOKS_EXAM_SKILL_LEVEL
      ? BOOKS_EXAM_SKILL_BONUS
      : 0;
  return Math.min(BOOKS_EXAM_PAY_CAP, base + bonus);
}

export function getBooksTeachPay(state: GameState): number {
  return BOOKS_TEACH_PAY[getBooksFavorTier(getNpcFavorability(state, BOOKS_NPC_ID))];
}

export function getBooksPartnerCost(state: GameState): number {
  const tier = getBooksFavorTier(getNpcFavorability(state, BOOKS_NPC_ID));
  let cost = tier === 'high' ? BOOKS_PARTNER_COST_HIGH : BOOKS_PARTNER_COST_MID;
  if (state.flags.includes('he_contract_ok')) cost -= BOOKS_PARTNER_CONTRACT_OFF;
  if (
    state.flags.includes('wang_branch_decline') ||
    getNpcFavorability(state, BOOKS_WANG_NPC_ID) >= BOOKS_WANG_CROSSOVER_FAVOR
  ) {
    cost -= BOOKS_PARTNER_WANG_OFF;
  }
  if (state.flags.includes('wang_branch_poach')) cost += BOOKS_PARTNER_WANG_POACH_EXTRA;
  return Math.max(0, cost);
}

export function getBooksPirateCost(state: GameState): number {
  return state.flags.includes('he_followed_in') ? BOOKS_PIRATE_TOPUP : BOOKS_PIRATE_COST;
}

export function hasBooksZhouBacking(state: GameState): boolean {
  return getNpcFavorability(state, BOOKS_ZHOU_NPC_ID) >= BOOKS_ZHOU_CROSSOVER_FAVOR;
}

export type BooksInteractionId =
  | 'he_meet_sort'
  | 'he_meet_ledger'
  | 'he_meet_buy'
  | 'he_node2_check'
  | 'he_node2_warn'
  | 'he_node2_bet'
  | 'he_cover_quiet'
  | 'he_cover_exam'
  | 'he_cover_neighbor'
  | 'he_node4_contract'
  | 'he_node4_loan'
  | 'he_node4_rumor'
  | 'he_node4_follow'
  | 'he_finale_a_expand'
  | 'he_finale_a_hold'
  | 'he_finale_b_accept'
  | 'he_finale_b_decline'
  | 'he_finale_c_help'
  | 'he_finale_c_ignore'
  | 'he_finale_d_tea'
  | 'he_finale_d_cold'
  | 'he_teach_read'
  | 'he_teach_class';

export interface BooksArcResult {
  ok: boolean;
  message: string;
  state: GameState;
}

export interface BooksArcOverview extends NpcArcOverview<BooksArcStage, BooksArcBranch> {
  totalEarned: number;
  paperDividendTotal: number;
  craftSessions: number;
}

const getRawBooksArc = (state: GameState): BooksArcState | undefined => state.booksArc;
const setBooksArc = (state: GameState, booksArc: BooksArcState): GameState => ({
  ...state,
  booksArc,
});

export function ensureBooksArc(state: GameState): BooksArcState {
  const existing = state.booksArc;
  const base = normalizeArcBase<BooksArcBranch>(existing, 'unmet');
  return {
    ...base,
    stage: (base.stage as BooksArcStage) ?? 'unmet',
    totalEarned: existing?.totalEarned ?? 0,
    nodesDone: Array.isArray(existing?.nodesDone) ? existing.nodesDone : [],
    partnerExpanded: existing?.partnerExpanded ?? false,
    pirateCollapsed: existing?.pirateCollapsed ?? false,
    paperDividendTotal: existing?.paperDividendTotal ?? 0,
    finaleChoice: existing?.finaleChoice,
    craftSessions: existing?.craftSessions ?? 0,
  };
}

export function isBooksNode2Available(state: GameState): boolean {
  const arc = ensureBooksArc(state);
  if (arc.stage !== 'acquainted' || arc.nodesDone.includes('node2')) return false;
  if (!arc.nodesDone.includes('node1')) return false;
  return (
    state.turn >= BOOKS_NODE2_TURN &&
    getNpcFavorability(state, BOOKS_NPC_ID) >= BOOKS_NODE2_FAVOR
  );
}

export function isBooksCoverAvailable(state: GameState): boolean {
  const arc = ensureBooksArc(state);
  if (arc.stage !== 'acquainted' && arc.stage !== 'opportunity_ready') return false;
  if (state.turn < BOOKS_NODE3_TURN) return false;
  if (getNpcFavorability(state, BOOKS_NPC_ID) < BOOKS_NODE3_FAVOR) return false;
  return (state.npcVisitedTurns?.he_cover ?? -1) !== state.turn;
}

export function isBooksNode4Available(state: GameState): boolean {
  const arc = ensureBooksArc(state);
  if (arc.stage !== 'acquainted' || arc.nodesDone.includes('node4')) return false;
  if (!arc.nodesDone.includes('node2')) return false;
  return (
    state.turn >= BOOKS_NODE4_TURN &&
    getNpcFavorability(state, BOOKS_NPC_ID) >= BOOKS_NODE4_FAVOR
  );
}

export function isBooksOpportunityReady(state: GameState): boolean {
  const arc = ensureBooksArc(state);
  if (arc.stage !== 'acquainted') return false;
  return (
    arc.nodesDone.includes('node4') &&
    state.turn >= BOOKS_NODE5_TURN &&
    getNpcFavorability(state, BOOKS_NPC_ID) >= BOOKS_NODE5_FAVOR
  );
}

export function isBooksFinaleAvailable(state: GameState): boolean {
  const arc = ensureBooksArc(state);
  if (!arc.stage.startsWith('resolved_') || arc.nodesDone.includes('node6')) return false;
  if (arc.quartersSinceDecision < 1) return false;
  const fav = getNpcFavorability(state, BOOKS_NPC_ID);
  if (arc.branch === 'split') return fav >= BOOKS_NODE6_SPLIT_FAVOR;
  if (arc.branch === 'pirate' && !arc.pirateCollapsed) return false;
  return fav >= BOOKS_NODE6_FAVOR;
}

export function isBooksCraftTeachingUnlocked(state: GameState): boolean {
  const arc = ensureBooksArc(state);
  return (
    arc.stage === 'resolved_craft_only' &&
    arc.nodesDone.includes('node6') &&
    arc.finaleChoice === 'a'
  );
}

function markNode(arc: BooksArcState, key: string): BooksArcState {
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

export function interactWithBooks(
  state: GameState,
  config: GameConfigBundle,
  actionId: BooksInteractionId,
  rng?: Rng,
): BooksArcResult {
  const arc = ensureBooksArc(state);
  const r = rng ?? getRngFromState(state);
  const visited = state.npcVisitedTurns ?? {};
  const fav = getNpcFavorability(state, BOOKS_NPC_ID);

  // ── 节点 1 · 书架理旧书 ──────────────────────────────────────────
  if (
    actionId === 'he_meet_sort' ||
    actionId === 'he_meet_ledger' ||
    actionId === 'he_meet_buy'
  ) {
    if (arc.stage !== 'unmet') {
      return { ok: false, message: '已经和何老师打过照面了。', state };
    }
    let next = state;
    let delta = 0;
    let notice = '';
    let pay = 0;
    if (actionId === 'he_meet_sort') {
      if (state.stats.stamina < 5) return { ok: false, message: '体力不足', state };
      next = addCash(spend(state, config, { actionId, stamina: 5 }), BOOKS_MEET_SORT_PAY, true);
      pay = BOOKS_MEET_SORT_PAY;
      delta = 5;
      notice = `帮何老师把两箱旧书按学科上架，他递来 ${formatMoney(pay)}：「年轻人力气足，字也认得准。」`;
    } else if (actionId === 'he_meet_ledger') {
      if (state.stats.stamina < 3) return { ok: false, message: '体力不足', state };
      next = applyStressDelta(spend(state, config, { actionId, stamina: 3 }), config, -2);
      delta = 6;
      notice = '陪何老师把一页旧进书单核清了折数。他推了推眼镜：「账算明白，在这条街上就饿不着。」';
    } else {
      if (state.cash < BOOKS_MEET_BUY_COST) {
        return { ok: false, message: `买旧词典需 ${formatMoney(BOOKS_MEET_BUY_COST)}`, state };
      }
      next = applyStressDelta(addCash(spend(state, config, { actionId }), -BOOKS_MEET_BUY_COST), config, -3);
      delta = 4;
      notice = `花 ${formatMoney(BOOKS_MEET_BUY_COST)} 淘了本旧词典，静读角翻书的声音让人踏实下来。`;
    }
    next = setArcNpcFavor(next, BOOKS_NPC_ID, fav + delta);
    next = {
      ...next,
      flags: addArcFlag(next.flags, 'he_met'),
      booksArc: {
        ...markNode(arc, 'node1'),
        stage: 'acquainted',
        metTurn: state.turn,
        totalEarned: arc.totalEarned + pay,
        unreadNotice: `第 ${state.turn} 季：认识了东桥书局的何老师。「想看书、对账，静读角随时留着位子。」`,
        memoryNotes: pushArcMemory(arc.memoryNotes, `第 ${state.turn} 季：${notice}`),
      },
    };
    next = appendArcLog(next, pay > 0 ? 'income' : 'event', `【书架理旧书】${notice}（何老师好感 ${signed(delta)}）`);
    return { ok: true, message: `${notice} · 何老师好感 ${signed(delta)}`, state: next };
  }

  // ── 节点 2 · 教辅拼印的消息 ──────────────────────────────────────
  if (
    actionId === 'he_node2_check' ||
    actionId === 'he_node2_warn' ||
    actionId === 'he_node2_bet'
  ) {
    if (!isBooksNode2Available(state)) {
      return { ok: false, message: '书局眼下没有拼印教辅的消息（第 3 季起、好感 ≥30、已结识何老师）。', state };
    }
    let next = state;
    let delta = 0;
    let flag = '';
    let notice = '';
    let kind: 'event' | 'info' = 'event';
    if (actionId === 'he_node2_check') {
      if (state.stats.stamina < 4) return { ok: false, message: '体力不足', state };
      next = applyStressDelta(spend(state, config, { actionId, stamina: 4 }), config, 2);
      delta = 4;
      flag = 'he_print_checked';
      notice = '陪何老师查了那批冲刺卷的版权页和书号：「没授权号，退货也没凭证。」';
    } else if (actionId === 'he_node2_warn') {
      next = applyStressDelta(spend(state, config, { actionId }), config, -1);
      delta = -3;
      flag = 'he_print_warned';
      kind = 'info';
      notice = '你直说：「来路不明的影印本别沾，查一次够赔半年。」何老师合上账本，没说话。';
    } else {
      if (state.cash < BOOKS_PRINT_BET) {
        return { ok: false, message: `试买样书需 ${formatMoney(BOOKS_PRINT_BET)}`, state };
      }
      next = addCash(spend(state, config, { actionId }), -BOOKS_PRINT_BET);
      delta = 6;
      flag = 'he_print_smallbet';
      notice = `借了何老师 ${formatMoney(BOOKS_PRINT_BET)} 试买样书看看纸张和销路。`;
    }
    next = setArcNpcFavor(next, BOOKS_NPC_ID, fav + delta);
    next = {
      ...next,
      flags: addArcFlag(next.flags, flag),
      booksArc: {
        ...markNode(arc, 'node2'),
        memoryNotes: pushArcMemory(arc.memoryNotes, `第 ${state.turn} 季：${notice}`),
      },
    };
    next = appendArcLog(next, kind, `【教辅拼印】${notice}（何老师好感 ${signed(delta)}）`);
    return { ok: true, message: `${notice} · 何老师好感 ${signed(delta)}`, state: next };
  }

  // ── 节点 3 · 书局代班 ────────────────────────────────────────────
  if (
    actionId === 'he_cover_quiet' ||
    actionId === 'he_cover_exam' ||
    actionId === 'he_cover_neighbor'
  ) {
    if (!isBooksCoverAvailable(state)) {
      if ((visited.he_cover ?? -1) === state.turn) {
        return { ok: false, message: '本季已经替何老师代过班了。', state };
      }
      return { ok: false, message: '书局眼下不需要代班（第 3 季起、好感 ≥35）。', state };
    }
    if (actionId === 'he_cover_neighbor') {
      const neighbor = r.next() < 0.5 ? 'neighbor_qin' : 'neighbor_mei';
      const neighborName = neighbor === 'neighbor_qin' ? '秦伯' : '周姨';
      let next = spend(state, config, { actionId });
      next = setArcNpcFavor(next, BOOKS_NPC_ID, fav + 2);
      next = setArcNpcFavor(next, neighbor, getNpcFavorability(next, neighbor) + 1);
      next = {
        ...next,
        flags: addArcFlag(next.flags, 'he_book_pending'),
        npcVisitedTurns: { ...visited, he_cover: state.turn },
        booksArc: {
          ...arc,
          memoryNotes: pushArcMemory(
            arc.memoryNotes,
            `第 ${state.turn} 季：帮何老师请${neighborName}照看收书台（何老师好感 +2，${neighborName}好感 +1）。`,
          ),
        },
      };
      next = appendArcLog(
        next,
        'info',
        `【书局代班 · 找街坊】请了${neighborName}照看收书台；何老师好感 +2，${neighborName}好感 +1。下一季何老师会送一本旧书摘。`,
      );
      return {
        ok: true,
        message: `请了${neighborName}照看：何老师好感 +2 · ${neighborName}好感 +1 · 下一季赠旧书摘`,
        state: next,
      };
    }
    const quiet = actionId === 'he_cover_quiet';
    if (state.stats.energy < 1) return { ok: false, message: '精力不足', state };
    const pay = quiet ? getBooksQuietPay(state) : getBooksExamPay(state);
    const favorGain = quiet ? 4 : 6;
    let next = spend(state, config, { actionId, energy: 1, stamina: quiet ? 8 : 10 });
    next = applyStressDelta(next, config, quiet ? 2 : 3);
    next = addCash(next, pay, true);
    next = setArcNpcFavor(next, BOOKS_NPC_ID, fav + favorGain);
    next = {
      ...next,
      npcVisitedTurns: { ...visited, he_cover: state.turn },
      partTimeIncomeThisTurn: (next.partTimeIncomeThisTurn ?? 0) + pay,
      booksArc: {
        ...arc,
        totalEarned: arc.totalEarned + pay,
        memoryNotes: pushArcMemory(
          arc.memoryNotes,
          `第 ${state.turn} 季：替何老师守${quiet ? '静读角早班' : '教辅高峰班'}（班次费 ${formatMoney(pay)}，何老师好感 +${favorGain}）。`,
        ),
      },
    };
    const label = quiet ? '静读角早班' : '教辅高峰班';
    next = appendArcLog(
      next,
      'income',
      `【书局代班 · ${label}】班次费 +${formatMoney(pay)}，何老师好感 +${favorGain}。`,
    );
    return {
      ok: true,
      message: `替何老师守${label}：+${formatMoney(pay)} · 精力 -1 · 体力 -${quiet ? 8 : 10} · 压力 +${quiet ? 2 : 3} · 何老师好感 +${favorGain}`,
      state: next,
    };
  }

  // ── 节点 4 · 书商的押货电话 ──────────────────────────────────────
  if (
    actionId === 'he_node4_contract' ||
    actionId === 'he_node4_loan' ||
    actionId === 'he_node4_rumor' ||
    actionId === 'he_node4_follow'
  ) {
    if (!isBooksNode4Available(state)) {
      return { ok: false, message: '书商押货电话还没打来（第 4 季起、好感 ≥50、完成节点 2）。', state };
    }
    let next = state;
    let delta = 0;
    let flag = '';
    let notice = '';
    if (actionId === 'he_node4_contract') {
      if (state.stats.stamina < 6) return { ok: false, message: '体力不足', state };
      next = applyStressDelta(spend(state, config, { actionId, stamina: 6 }), config, 1);
      delta = 8;
      flag = 'he_contract_ok';
      notice = '逐条核完经销协议与退货率：卖不掉的不给退，还要压半年货款。何老师把印泥盖上了。';
    } else if (actionId === 'he_node4_loan') {
      if (state.cash < BOOKS_LOAN_AMOUNT) {
        return { ok: false, message: `周转需 ${formatMoney(BOOKS_LOAN_AMOUNT)}`, state };
      }
      next = applyStressDelta(spend(state, config, { actionId }), config, -2);
      next = addCash(next, -BOOKS_LOAN_AMOUNT);
      delta = 5;
      flag = 'he_stay_loan';
      notice = `借了何老师 ${formatMoney(BOOKS_LOAN_AMOUNT)} 周转，劝他守住旧书和静读角。`;
    } else if (actionId === 'he_node4_rumor') {
      next = spend(state, config, { actionId });
      delta = 3;
      flag = 'he_rumor_told';
      notice = '你把街上查影印教辅的风声告诉何老师：「最近版权检查盯得紧。」';
    } else {
      if (state.cash < BOOKS_FOLLOW_INVEST) {
        return { ok: false, message: `跟投需 ${formatMoney(BOOKS_FOLLOW_INVEST)}`, state };
      }
      next = applyStressDelta(spend(state, config, { actionId }), config, 5);
      next = addCash(next, -BOOKS_FOLLOW_INVEST);
      delta = 10;
      flag = 'he_followed_in';
      notice = `跟投了 ${formatMoney(BOOKS_FOLLOW_INVEST)} 囤冲刺卷。何老师：「就赌开学季这一波。」`;
    }
    let hardEvidence = false;
    if (actionId === 'he_node4_rumor' && hasBooksZhouBacking(state)) {
      hardEvidence = true;
      notice += ' 老周顺路递来实锤：这批影印教辅已在查扣清单里，邻街书摊刚被端。（拿到实锤）';
    }
    const warnedBonus =
      actionId !== 'he_node4_follow' && state.flags.includes('he_print_warned')
        ? BOOKS_PRINT_WARNED_BONUS
        : 0;
    const totalDelta = delta + warnedBonus;
    next = setArcNpcFavor(next, BOOKS_NPC_ID, fav + totalDelta);
    next = {
      ...next,
      flags: hardEvidence
        ? addArcFlag(addArcFlag(next.flags, flag), 'he_rumor_hard_evidence')
        : addArcFlag(next.flags, flag),
      booksArc: {
        ...markNode(arc, 'node4'),
        memoryNotes: pushArcMemory(
          arc.memoryNotes,
          `第 ${state.turn} 季：${notice}${warnedBonus ? ' 何老师：「上回你说得对。」（额外好感 +4）' : ''}`,
        ),
      },
    };
    next = appendArcLog(
      next,
      'event',
      `【书商押货】${notice}（何老师好感 ${signed(totalDelta)}${warnedBonus ? '，含“上回你说得对” +4' : ''}）`,
    );
    return {
      ok: true,
      message: `${notice}${warnedBonus ? ' 何老师：「上回你说得对。」' : ''} · 何老师好感 ${signed(totalDelta)}`,
      state: next,
    };
  }

  // ── 节点 6 · 一季之后收束 ────────────────────────────────────────
  if (actionId.startsWith('he_finale_')) {
    if (!isBooksFinaleAvailable(state)) {
      return { ok: false, message: '收束时机还没到（节点 5 后满 1 季、好感达标）。', state };
    }
    const expected: Record<string, BooksArcBranch> = {
      he_finale_a_expand: 'partner',
      he_finale_a_hold: 'partner',
      he_finale_b_accept: 'craft_only',
      he_finale_b_decline: 'craft_only',
      he_finale_c_help: 'pirate',
      he_finale_c_ignore: 'pirate',
      he_finale_d_tea: 'split',
      he_finale_d_cold: 'split',
    };
    if (expected[actionId] !== arc.branch) {
      return { ok: false, message: '这不是你和何老师眼下要走的那条路。', state };
    }
    let next = state;
    let notice = '';
    let kind: 'event' | 'risk' | 'info' = 'event';
    let favorDelta = 0;
    const endingFlags: string[] = [];

    if (actionId === 'he_finale_a_expand') {
      if (state.cash < BOOKS_FINALE_EXPAND_COST) {
        return { ok: false, message: `扩建自习书桌需 ${formatMoney(BOOKS_FINALE_EXPAND_COST)}`, state };
      }
      next = addCash(next, -BOOKS_FINALE_EXPAND_COST);
      notice = `追加 ${formatMoney(BOOKS_FINALE_EXPAND_COST)} 添了四张台灯自习桌。每季分红 ¥300 → 满 2 季后 ¥500。`;
      endingFlags.push('he_ending_lamp');
    } else if (actionId === 'he_finale_a_hold') {
      notice = '守住一间旧书局，不急着扩。每季分红 ¥300，静读角的灯常亮。';
      endingFlags.push('he_ending_lamp');
    } else if (actionId === 'he_finale_b_accept') {
      notice = '收下何老师那本写满批注的旧笔记本。往后每季回书局讲一次读书课，再带一班账务讲习。';
      endingFlags.push('he_ending_margin');
    } else if (actionId === 'he_finale_b_decline') {
      favorDelta = BOOKS_FINALE_FAVOR_DECLINE;
      kind = 'info';
      notice = '婉拒了，只当常客。何老师：「静读角的位子随时给你留着。」';
    } else if (actionId === 'he_finale_c_help') {
      if (state.stats.stamina < BOOKS_FINALE_HELP_STAMINA) {
        return { ok: false, message: '体力不足', state };
      }
      const base = r.int(BOOKS_FINALE_RECOVER_MIN, BOOKS_FINALE_RECOVER_MAX);
      const zhouBonus = hasBooksZhouBacking(state) ? BOOKS_FINALE_ZHOU_RECOVER_BONUS : 0;
      const recover = base + zhouBonus;
      next = {
        ...next,
        stats: {
          ...next.stats,
          stamina: clamp(next.stats.stamina - BOOKS_FINALE_HELP_STAMINA, 0, next.stats.staminaMax),
        },
      };
      next = addCash(next, recover);
      favorDelta = BOOKS_FINALE_FAVOR_HELP;
      notice = `陪何老师理清进货单据、走完退赔流程，追回 ${formatMoney(recover)}${zhouBonus ? `（老周实锤多追回 ${formatMoney(zhouBonus)}）` : ''}。何老师默默把旧书打包好。`;
      endingFlags.push('he_ending_shutters');
    } else if (actionId === 'he_finale_c_ignore') {
      favorDelta = BOOKS_FINALE_FAVOR_IGNORE;
      kind = 'risk';
      notice = '你没掺和。何老师一个人把旧书捆成一摞一摞，门口挂了暂停营业。';
      endingFlags.push('he_ending_shutters');
    } else if (actionId === 'he_finale_d_tea') {
      favorDelta = BOOKS_FINALE_FAVOR_TEA;
      notice = '你放下一杯热茶，说声保重。何老师微微点头，把茶盖合上了。';
      endingFlags.push('he_ending_shutters');
    } else {
      favorDelta = BOOKS_FINALE_FAVOR_IGNORE;
      kind = 'risk';
      notice = '你没有进去。两天后东桥书局拉下了卷帘门。';
      endingFlags.push('he_ending_shutters');
    }

    next = setArcNpcFavor(next, BOOKS_NPC_ID, fav + favorDelta);
    let flags = next.flags;
    for (const f of endingFlags) flags = addArcFlag(flags, f);
    const finaleChoice: 'a' | 'b' =
      actionId === 'he_finale_a_expand' ||
      actionId === 'he_finale_a_hold' ||
      actionId === 'he_finale_b_accept'
        ? 'a'
        : 'b';
    next = {
      ...next,
      flags,
      booksArc: {
        ...markNode(arc, 'node6'),
        finaleChoice,
        partnerExpanded: actionId === 'he_finale_a_expand' ? true : arc.partnerExpanded,
        memoryNotes: pushArcMemory(
          arc.memoryNotes,
          `第 ${state.turn} 季：${notice}${favorDelta ? `（何老师好感 ${signed(favorDelta)}）` : ''}`,
        ),
      },
    };
    next = appendArcLog(
      next,
      kind,
      `【书局收束】${notice}${favorDelta ? `（何老师好感 ${signed(favorDelta)}）` : ''}`,
    );
    return {
      ok: true,
      message: `${notice}${favorDelta ? ` · 何老师好感 ${signed(favorDelta)}` : ''}`,
      state: next,
    };
  }

  // ── 分支 b 收下后：每季 1 次读书课 / 1 班账务讲习 ────────────────
  if (actionId === 'he_teach_read' || actionId === 'he_teach_class') {
    if (!isBooksCraftTeachingUnlocked(state)) {
      return { ok: false, message: '收下那本批注旧笔记后，才谈得上每季回书局讲课。', state };
    }
    if ((visited[actionId] ?? -1) === state.turn) {
      return {
        ok: false,
        message: actionId === 'he_teach_read' ? '本季已经开过读书课了。' : '本季已经带过账务讲习了。',
        state,
      };
    }
    if (actionId === 'he_teach_read') {
      const max = config.skills.find((s) => s.id === 'eloquence')?.maxLevel ?? 10;
      let next = applyStressDelta(state, config, BOOKS_TEACH_READ_STRESS);
      next = advanceClockForAction(next, actionId, undefined, config.clock);
      next = {
        ...next,
        skills: { ...next.skills, eloquence: Math.min(max, state.skills.eloquence + 1) },
        npcVisitedTurns: { ...visited, [actionId]: state.turn },
      };
      next = setArcNpcFavor(next, BOOKS_NPC_ID, fav + BOOKS_TEACH_READ_FAVOR);
      next = {
        ...next,
        booksArc: {
          ...arc,
          craftSessions: (arc.craftSessions ?? 0) + 1,
          memoryNotes: pushArcMemory(
            arc.memoryNotes,
            `第 ${state.turn} 季：在东桥书局开了一堂读书课（口才 +1、压力 -5、何老师好感 +4）。`,
          ),
        },
      };
      next = appendArcLog(
        next,
        'info',
        '【读书课】在东桥书局开了一堂读书课：口才 +1、压力 -5、何老师好感 +4。',
      );
      return {
        ok: true,
        message: `读书课：口才 +1 · 压力 -5 · 何老师好感 +${BOOKS_TEACH_READ_FAVOR}`,
        state: next,
      };
    }
    if (state.stats.energy < 1) return { ok: false, message: '精力不足', state };
    const pay = getBooksTeachPay(state);
    let next = spend(state, config, { actionId, energy: 1, stamina: 8 });
    next = applyStressDelta(next, config, 2);
    next = addCash(next, pay, true);
    next = {
      ...next,
      npcVisitedTurns: { ...visited, [actionId]: state.turn },
      partTimeIncomeThisTurn: (next.partTimeIncomeThisTurn ?? 0) + pay,
      booksArc: {
        ...arc,
        totalEarned: arc.totalEarned + pay,
        craftSessions: (arc.craftSessions ?? 0) + 1,
        memoryNotes: pushArcMemory(
          arc.memoryNotes,
          `第 ${state.turn} 季：在东桥书局带了一班账务讲习（班次费 ${formatMoney(pay)}）。`,
        ),
      },
    };
    next = appendArcLog(next, 'income', `【账务讲习】带了一班讲习：班次费 +${formatMoney(pay)}。`);
    return {
      ok: true,
      message: `账务讲习：+${formatMoney(pay)} · 精力 -1 · 体力 -8 · 压力 +2`,
      state: next,
    };
  }

  return { ok: false, message: '未知互动', state };
}

export function sendGiftToBooksViaPhone(
  state: GameState,
  config: GameConfigBundle,
): BooksArcResult {
  return sendArcPhoneGift<BooksArcState>(state, config, {
    npcId: BOOKS_NPC_ID,
    blockedMessage: '何老师已关了书局，联系不上了。',
    isBlocked: (arc) => arc.branch === 'split' || !!arc.pirateCollapsed,
    note: (turn, giftLabel) =>
      `第 ${turn} 季：通过手机给何老师送去${giftLabel}，他回道「破费了，下回来我给你留本好书」。`,
    getArc: ensureBooksArc,
    setArc: setBooksArc,
  });
}

export function chooseBooksOpportunityBranch(
  state: GameState,
  config: GameConfigBundle,
  branch: BooksArcBranch,
  rng?: Rng,
): BooksArcResult {
  const arc = ensureBooksArc(state);
  if (arc.stage !== 'opportunity_ready') {
    return { ok: false, message: '当前没有待回应的东桥书局改制邀约。', state };
  }
  const r = rng ?? getRngFromState(state);
  const curFav = getNpcFavorability(state, BOOKS_NPC_ID);
  const decided = {
    decisionTurn: state.turn,
    quartersSinceDecision: 0,
    followupMilestoneDone: false,
  };

  if (branch === 'partner') {
    const cost = getBooksPartnerCost(state);
    if (state.cash < cost) {
      return { ok: false, message: `合资做自习旧书社资金不足（需 ${formatMoney(cost)}）`, state };
    }
    const notice = `【合伙守店】你出 ${formatMoney(cost)} 和何老师把书局改成自习旧书社：每季分红 ¥300（扩桌满 2 季且好感 ≥70 后 ¥500）；何老师好感 +12。`;
    const note = `第 ${state.turn} 季：出 ${formatMoney(cost)} 与何老师合资经营东桥自习旧书社。`;
    let next = setArcNpcFavor(state, BOOKS_NPC_ID, curFav + BOOKS_PARTNER_FAVOR);
    next = {
      ...addCash(next, -cost),
      flags: addArcFlag(addArcFlag(next.flags, 'he_partner'), 'he_branch_partner'),
      booksArc: {
        ...markNode(arc, 'node5'),
        ...decided,
        stage: 'resolved_partner',
        branch: 'partner',
        unreadNotice: notice,
        memoryNotes: pushArcMemory(arc.memoryNotes, note),
      },
    };
    next = appendArcLog(next, 'event', `【书局改制 · 合资守店】${note}`);
    return { ok: true, message: notice, state: next };
  }

  if (branch === 'craft_only') {
    const max = config.skills.find((s) => s.id === 'eloquence')?.maxLevel ?? 10;
    const skillUp = state.skills.eloquence >= BOOKS_CRAFT_ELOQUENCE_LEVEL;
    const notice = `【夜读讲书】不投钱，只来帮着讲书：何老师好感 +6${skillUp ? '；口才 ≥3 再 +1' : ''}。节点 6 收下旧笔记后每季 1 次读书课 + 账务讲习。`;
    const note = `第 ${state.turn} 季：不投钱，只跟何老师做夜读讲书（好感 +6）。`;
    let next = setArcNpcFavor(state, BOOKS_NPC_ID, curFav + BOOKS_CRAFT_FAVOR);
    next = {
      ...next,
      skills: skillUp
        ? { ...next.skills, eloquence: Math.min(max, next.skills.eloquence + 1) }
        : next.skills,
      flags: addArcFlag(addArcFlag(next.flags, 'he_craft_only'), 'he_branch_craft_only'),
      booksArc: {
        ...markNode(arc, 'node5'),
        ...decided,
        stage: 'resolved_craft_only',
        branch: 'craft_only',
        unreadNotice: notice,
        memoryNotes: pushArcMemory(arc.memoryNotes, note),
      },
    };
    next = appendArcLog(next, 'event', `【书局改制 · 夜读讲书】${note}`);
    return { ok: true, message: notice, state: next };
  }

  if (branch === 'pirate') {
    const cost = getBooksPirateCost(state);
    if (state.cash < cost) {
      return { ok: false, message: `囤冲刺卷资金不足（需 ${formatMoney(cost)}）`, state };
    }
    const followedIn = state.flags.includes('he_followed_in');
    let next = applyStressDelta(state, config, BOOKS_PIRATE_STRESS);
    next = addCash(next, -cost);
    next = setArcNpcFavor(next, BOOKS_NPC_ID, curFav + BOOKS_PIRATE_FAVOR);
    let notice = `【冲刺卷灰渠道】${followedIn ? `再补 ${formatMoney(cost)}（此前已跟投 ¥1,000）` : `押货 ${formatMoney(cost)}`}；何老师好感 +8、压力 +4。第 1 季有纸面回款 +¥500–1,000（未落袋）；满 1 季热度 ≥3 或随机 <0.35 → 被查扣损失 ¥2,000–5,000、热度 +2。`;
    let note = `第 ${state.turn} 季：跟着何老师囤了灰色渠道冲刺卷（投入 ${formatMoney(cost)}）。`;
    let collapsed = false;
    let flags = addArcFlag(addArcFlag(next.flags, 'he_pirate'), 'he_branch_pirate');
    if (hasBooksZhouBacking(state)) {
      collapsed = true;
      const loss = r.int(BOOKS_PIRATE_LOSS_MIN, BOOKS_PIRATE_LOSS_MAX);
      next = addCash(next, -loss);
      next = { ...next, stats: { ...next.stats, heat: clamp(next.stats.heat + 2, 0, 100) } };
      notice += ` 老周给的实锤让查扣判定提前 1 季当场落定：损失 ${formatMoney(loss)}、热度 +2。`;
      note += `老周实锤让判定提前 1 季落定：损失 ${formatMoney(loss)}（热度 +2）。`;
      flags = addArcFlag(flags, 'he_pirate_collapsed');
    }
    next = {
      ...next,
      flags,
      booksArc: {
        ...markNode(arc, 'node5'),
        ...decided,
        stage: 'resolved_pirate',
        branch: 'pirate',
        pirateCollapsed: collapsed,
        unreadNotice: notice,
        memoryNotes: pushArcMemory(arc.memoryNotes, note),
      },
    };
    next = appendArcLog(next, 'event', `【书局改制 · 冲刺卷灰渠道】${note}`);
    return { ok: true, message: notice, state: next };
  }

  const notice = '【切割不掺和】「这批卷子我不碰。」何老师叹了口气，好感 -10、压力 -2。';
  const note = `第 ${state.turn} 季：拒绝掺和何老师的押货教辅，各自守摊。`;
  let next = applyStressDelta(state, config, -2);
  next = setArcNpcFavor(next, BOOKS_NPC_ID, curFav + BOOKS_SPLIT_FAVOR);
  next = {
    ...next,
    flags: addArcFlag(addArcFlag(next.flags, 'he_split'), 'he_branch_split'),
    booksArc: {
      ...markNode(arc, 'node5'),
      ...decided,
      stage: 'resolved_split',
      branch: 'split',
      unreadNotice: notice,
      memoryNotes: pushArcMemory(arc.memoryNotes, note),
    },
  };
  next = appendArcLog(next, 'risk', `【书局改制 · 切割】${note}`);
  return { ok: true, message: notice, state: next };
}

export function evaluateBooksArcOnQuarterAdvance(
  state: GameState,
  config: GameConfigBundle,
  rng?: Rng,
): { state: GameState; notice: string | null } {
  const arc = ensureBooksArc(state);
  if (arc.stage === 'unmet') return { state, notice: null };
  const r = rng ?? getRngFromState(state);
  const notes: string[] = [];
  let next = state;
  let cur = arc;

  if (next.flags.includes('he_book_pending')) {
    next = { ...next, flags: next.flags.filter((f) => f !== 'he_book_pending') };
    next = applyStressDelta(next, config, -2);
    notes.push('何老师留了一本旧书摘：「上回多亏你找街坊替看摊。」（压力 -2）');
  }

  let unlockNotice: string | null = null;
  if (cur.stage === 'acquainted') {
    if (isBooksOpportunityReady(next)) {
      const res = tryUnlockArcOpportunity<BooksArcState>({ ...next, booksArc: cur }, {
        npcId: BOOKS_NPC_ID,
        requiredShifts: 1,
        requiredFavor: BOOKS_NODE5_FAVOR,
        opportunityFlag: 'he_opportunity_unlocked',
        opportunityStage: 'opportunity_ready',
        opportunityNotice:
          '【重要机会】何老师把书局账本合上：「静读角要改制，你愿不愿意一起来？」打开手机或去东桥书局回应。',
        opportunityNote: (turn) => `第 ${turn} 季：东桥书局准备改制，何老师邀你商量去留。`,
        getArc: ensureBooksArc,
        setArc: setBooksArc,
      });
      next = res.state;
      cur = ensureBooksArc(next);
      unlockNotice = res.notice;
    }
  } else if (cur.stage === 'resolved_partner') {
    const q = cur.quartersSinceDecision + 1;
    const high = q >= 2 && getNpcFavorability(next, BOOKS_NPC_ID) >= BOOKS_NODE6_FAVOR;
    const dividend =
      cur.partnerExpanded && high ? BOOKS_PARTNER_DIVIDEND_HIGH : BOOKS_PARTNER_DIVIDEND;
    next = addCash(next, dividend, true);
    cur = { ...cur, quartersSinceDecision: q, totalEarned: cur.totalEarned + dividend };
    notes.push(`东桥书局合伙分红 +${formatMoney(dividend)}`);
    if (high && !next.flags.includes('he_ending_lamp')) {
      next = { ...next, flags: addArcFlag(next.flags, 'he_ending_lamp') };
      cur = {
        ...cur,
        memoryNotes: pushArcMemory(
          cur.memoryNotes,
          `第 ${next.turn} 季：合伙守店满 2 季——静读角的台灯每晚亮到九点。`,
        ),
      };
      notes.push('静读角的台灯每晚亮到九点');
    }
  } else if (cur.stage === 'resolved_craft_only') {
    const q = cur.quartersSinceDecision + 1;
    cur = { ...cur, quartersSinceDecision: q };
    const favor = getNpcFavorability(next, BOOKS_NPC_ID);
    const practiced = (cur.craftSessions ?? 0) >= 2 || next.skills.eloquence >= 5;
    if (
      q >= 2 &&
      favor >= BOOKS_NODE6_FAVOR &&
      practiced &&
      !next.flags.includes('he_ending_margin')
    ) {
      next = { ...next, flags: addArcFlag(next.flags, 'he_ending_margin') };
      cur = {
        ...cur,
        memoryNotes: pushArcMemory(
          cur.memoryNotes,
          `第 ${next.turn} 季：夜读讲书满 2 季——那本旧笔记又添了半本新批注。`,
        ),
      };
      notes.push('那本旧笔记又添了半本新批注');
    }
  } else if (cur.stage === 'resolved_pirate') {
    const q = cur.quartersSinceDecision + 1;
    cur = { ...cur, quartersSinceDecision: q };
    if (!cur.pirateCollapsed) {
      if (q === 1) {
        const paper = r.int(BOOKS_PIRATE_PAPER_MIN, BOOKS_PIRATE_PAPER_MAX);
        cur = { ...cur, paperDividendTotal: (cur.paperDividendTotal ?? 0) + paper };
        notes.push(`冲刺卷纸面回款 +${formatMoney(paper)}（记账未落袋）`);
      }
      const collapsed =
        next.stats.heat >= 3 || r.next() < BOOKS_PIRATE_COLLAPSE_CHANCE;
      if (collapsed) {
        const loss = r.int(BOOKS_PIRATE_LOSS_MIN, BOOKS_PIRATE_LOSS_MAX);
        next = addCash(next, -loss);
        next = {
          ...next,
          stats: { ...next.stats, heat: clamp(next.stats.heat + 2, 0, 100) },
          flags: addArcFlag(next.flags, 'he_pirate_collapsed'),
        };
        cur = {
          ...cur,
          pirateCollapsed: true,
          memoryNotes: pushArcMemory(
            cur.memoryNotes,
            `第 ${next.turn} 季：影印教辅被查扣，损失 ${formatMoney(loss)}（热度 +2）。`,
          ),
        };
        notes.push(`影印教辅被查扣：损失 ${formatMoney(loss)}（热度 +2）`);
      }
    }
    if (cur.pirateCollapsed && !next.flags.includes('he_ending_shutters')) {
      next = { ...next, flags: addArcFlag(next.flags, 'he_ending_shutters') };
      notes.push('打包旧书：书局门口挂了暂停营业');
    }
  } else if (cur.stage === 'resolved_split') {
    const q = cur.quartersSinceDecision + 1;
    cur = { ...cur, quartersSinceDecision: q };
    if (q >= 1 && !next.flags.includes('he_ending_shutters')) {
      next = { ...next, flags: addArcFlag(next.flags, 'he_ending_shutters') };
      cur = {
        ...cur,
        memoryNotes: pushArcMemory(
          cur.memoryNotes,
          `第 ${next.turn} 季：切割满 1 季，东桥书局拉下了卷帘门。`,
        ),
      };
      notes.push('东桥书局拉下了卷帘门');
    }
  }

  next = { ...next, booksArc: cur };
  const note = notes.length > 0 ? `【何老师】${notes.join('；')}。` : null;
  if (note) {
    const risky = notes.some((n) => n.includes('损失') || n.includes('查扣'));
    next = appendArcLog(next, risky ? 'risk' : 'income', note);
  }
  if (unlockNotice) {
    next = { ...next, booksArc: { ...ensureBooksArc(next), unreadNotice: unlockNotice } };
    return { state: next, notice: unlockNotice };
  }
  return { state: next, notice: note };
}

export function clearBooksUnreadNotice(state: GameState): GameState {
  return clearArcUnreadNotice(state, getRawBooksArc, setBooksArc);
}

export function getBooksArcOverview(
  state: GameState,
  _config: GameConfigBundle,
): BooksArcOverview {
  const arc = ensureBooksArc(state);
  const fav = getNpcFavorability(state, BOOKS_NPC_ID);
  const tier = getBooksFavorTier(fav);

  const stageMeta: Record<BooksArcStage, { stageLabel: string; npcStatusLabel: string }> = {
    unmet: { stageLabel: '尚未结识', npcStatusLabel: '东桥书局店主' },
    acquainted: { stageLabel: '静读角熟客', npcStatusLabel: '东桥书局' },
    opportunity_ready: { stageLabel: '书局改制待抉择', npcStatusLabel: '等你回话' },
    resolved_partner: { stageLabel: '合伙守店', npcStatusLabel: '书社合伙人' },
    resolved_craft_only: { stageLabel: '夜读讲书', npcStatusLabel: '讲书顾问' },
    resolved_pirate: { stageLabel: '冲刺卷灰渠道', npcStatusLabel: '押货方' },
    resolved_split: { stageLabel: '切割不掺和', npcStatusLabel: '旧识' },
  };

  let unlockHint = '';
  if (arc.stage === 'unmet') {
    unlockHint = '去东桥书局帮何老师理旧书，即可结识。';
  } else if (arc.stage === 'acquainted') {
    const steps: string[] = [];
    if (!arc.nodesDone.includes('node2')) steps.push('节点 2 教辅拼印（第 3 季起 · 好感 ≥30）');
    if (!arc.nodesDone.includes('node4')) steps.push('节点 4 书商押货（第 4 季起 · 好感 ≥50 · 完成节点 2）');
    unlockHint = `推进至第 5 季并满足：好感 ${fav}/${BOOKS_NODE5_FAVOR}、完成节点 4。${steps.length ? `待办：${steps.join('；')}。` : ''}`;
  } else if (arc.stage === 'opportunity_ready') {
    unlockHint = '请在下方或东桥书局回应何老师的改制邀约（4 种不可逆分支）。';
  } else if (arc.stage === 'resolved_partner') {
    unlockHint = `合伙守店第 ${arc.quartersSinceDecision} 季 · 累计分红 ${formatMoney(arc.totalEarned)}`;
  } else if (arc.stage === 'resolved_craft_only') {
    unlockHint = `夜读讲书第 ${arc.quartersSinceDecision} 季 · 读书课/讲习累计 ${arc.craftSessions ?? 0} 次`;
  } else if (arc.stage === 'resolved_pirate') {
    unlockHint = arc.pirateCollapsed
      ? `教辅已查扣第 ${arc.quartersSinceDecision} 季 · 纸面回款 ${formatMoney(arc.paperDividendTotal ?? 0)}（未落袋）`
      : `灰渠道第 ${arc.quartersSinceDecision} 季 · 纸面回款 ${formatMoney(arc.paperDividendTotal ?? 0)}（未落袋）`;
  } else {
    unlockHint = `切割第 ${arc.quartersSinceDecision} 季 · 不再有书局长线邀约`;
  }

  const activeEffects: string[] = [];
  if (arc.stage === 'acquainted' || arc.stage === 'opportunity_ready') {
    activeEffects.push(
      `代班：每季 1 次（早班 ¥60–¥130 / 高峰班 ¥80–¥160，当前${tier === 'low' ? '低' : tier === 'mid' ? '中' : '高'}档）`,
      '好感三档：低 0–29 / 中 30–69 / 高 70–100',
    );
  } else if (arc.stage === 'resolved_partner') {
    activeEffects.push(arc.partnerExpanded ? '合伙分红 每季 ¥300 → 满 2 季后 ¥500' : '合伙分红 每季 ¥300');
  } else if (arc.stage === 'resolved_craft_only') {
    activeEffects.push('每季 1 次读书课（口才 +1、压力 -5、好感 +4）', '每季 1 班账务讲习 ¥60–¥160');
  } else if (arc.stage === 'resolved_pirate') {
    activeEffects.push(arc.pirateCollapsed ? '影印教辅已被查扣' : '纸面回款未落袋（满 1 季判定查扣）');
  }
  if (state.flags.includes('he_contract_ok')) activeEffects.push('节点 5 合资成本 -¥1,000（协议核过）');
  if (
    state.flags.includes('wang_branch_decline') ||
    getNpcFavorability(state, BOOKS_WANG_NPC_ID) >= BOOKS_WANG_CROSSOVER_FAVOR
  ) {
    activeEffects.push('王婶交情：节点 5 合资成本再 -¥1,000');
  }
  if (state.flags.includes('wang_branch_poach')) activeEffects.push('王婶线反目：成本 +¥500');
  if (state.flags.includes('he_rumor_hard_evidence')) activeEffects.push('老周实锤：查扣判定提前 1 季、节点 6 追回 +¥500');

  const blocked = arc.branch === 'split' || !!arc.pirateCollapsed;
  const base = buildNpcArcOverview(state, {
    npcId: BOOKS_NPC_ID,
    npcTitle: '何老师 · 东桥书局店主',
    arc,
    stage: arc.stage,
    stageMeta,
    requiredShifts: 1,
    requiredFavor: BOOKS_NODE5_FAVOR,
    unlockHint,
    totalEarned: arc.totalEarned,
    penaltyCount: arc.pirateCollapsed ? 1 : 0,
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
