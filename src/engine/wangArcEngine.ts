import type {
  GameConfigBundle,
  GameState,
  WangArcBranch,
  WangArcStage,
  WangArcState,
} from '../types/game';
import { startBusinessRoute } from './businessEngine';
import { clamp, formatMoney, getAgeAndQuarter } from './formatters';
import { hasInventoryItem } from './inventoryEngine';
import { getNpcFavorability, getNpcFavorabilityTier } from './npcEngine';
import { sendContactGift } from './phoneEngine';
import { applyStressDelta } from './stressEngine';

export const WANG_NPC_ID = 'auntie_wang';
export const WANG_REQUIRED_SHIFTS = 2;
export const WANG_REQUIRED_FAVOR = 45;
export const WANG_PARTNER_COST = 2000;
export const WANG_POACH_COST = 1500;
export const WANG_POACH_MARKUP_QUARTERS = 2;

export type WangInteractionId =
  | 'wang_help_prep'
  | 'wang_supper'
  | 'wang_partner_supper'
  | 'wang_market_tip'
  | 'wang_poach_promo';

export interface WangShopModifiers {
  partTimePayMultiplier: number;
  partnerPrepMultiplier: number;
  deliveryPayMultiplier: number;
  storePriceMultiplier: number;
  bookStudyDiscount: number;
  wangBlocked: boolean;
  partnerSoupDiscount: boolean;
}

export interface WangArcResult {
  ok: boolean;
  message: string;
  state: GameState;
}

export interface WangArcOverview {
  stage: WangArcStage;
  stageLabel: string;
  npcStatusLabel: string;
  branch?: WangArcBranch;
  favorability: number;
  favorLabel: string;
  favorColor: string;
  workShiftsCount: number;
  requiredShifts: number;
  requiredFavor: number;
  unlockHint: string;
  unreadNotice: string | null;
  totalDividendsEarned: number;
  quartersSinceDecision: number;
  rivalPenaltyCount: number;
  wangBlocked: boolean;
  activeEffects: string[];
  memoryNotes: string[];
}

function appendLog(
  state: GameState,
  kind: 'info' | 'income' | 'risk' | 'event' | 'ending',
  text: string,
): GameState {
  const { label } = getAgeAndQuarter(state.turn, state.maxTurns);
  return {
    ...state,
    logs: [
      {
        id: `log_${state.turn}_${state.logs.length}_${Math.random().toString(36).slice(2, 6)}`,
        turn: state.turn,
        ageLabel: label,
        phase: state.phase,
        kind,
        text,
      },
      ...state.logs,
    ].slice(0, 140),
  };
}

function addFlag(flags: string[], flag: string): string[] {
  return flags.includes(flag) ? flags : [...flags, flag];
}

function pushMemory(notes: string[], note: string): string[] {
  const trimmed = notes.filter((n) => n !== note);
  return [note, ...trimmed].slice(0, 12);
}

function setWangFavor(state: GameState, nextFavor: number): GameState {
  return {
    ...state,
    npcFavorability: {
      ...(state.npcFavorability ?? {}),
      [WANG_NPC_ID]: clamp(Math.round(nextFavor), 0, 100),
    },
  };
}

export function ensureWangArc(state: GameState): WangArcState {
  const existing = state.wangArc;
  if (!existing) {
    return {
      stage: 'unmet',
      workShiftsCount: 0,
      quartersSinceDecision: 0,
      totalDividendsEarned: 0,
      rivalPenaltyCount: 0,
      unreadNotice: null,
      memoryNotes: [],
    };
  }
  return {
    stage: existing.stage ?? 'unmet',
    workShiftsCount: existing.workShiftsCount ?? 0,
    metTurn: existing.metTurn,
    opportunityTurn: existing.opportunityTurn,
    decisionTurn: existing.decisionTurn,
    branch: existing.branch,
    quartersSinceDecision: existing.quartersSinceDecision ?? 0,
    totalDividendsEarned: existing.totalDividendsEarned ?? 0,
    rivalPenaltyCount: existing.rivalPenaltyCount ?? 0,
    followupMilestoneDone: existing.followupMilestoneDone,
    unreadNotice: existing.unreadNotice ?? null,
    memoryNotes: Array.isArray(existing.memoryNotes) ? existing.memoryNotes : [],
  };
}

export function getWangShopModifiers(state: GameState): WangShopModifiers {
  const arc = ensureWangArc(state);
  if (arc.stage === 'resolved_partner') {
    return {
      partTimePayMultiplier: 1.0,
      partnerPrepMultiplier: 1.3,
      deliveryPayMultiplier: 1.25,
      storePriceMultiplier: 1.0,
      bookStudyDiscount: 1.0,
      wangBlocked: false,
      partnerSoupDiscount: true,
    };
  }
  if (arc.stage === 'resolved_decline') {
    return {
      partTimePayMultiplier: 1.15,
      partnerPrepMultiplier: 1.0,
      deliveryPayMultiplier: 1.0,
      storePriceMultiplier: 1.0,
      bookStudyDiscount: 0.8,
      wangBlocked: false,
      partnerSoupDiscount: false,
    };
  }
  if (arc.stage === 'resolved_poach') {
    return {
      partTimePayMultiplier: 1.0,
      partnerPrepMultiplier: 1.0,
      deliveryPayMultiplier: 1.0,
      storePriceMultiplier:
        arc.quartersSinceDecision < WANG_POACH_MARKUP_QUARTERS ? 1.15 : 1.0,
      bookStudyDiscount: 1.0,
      wangBlocked: true,
      partnerSoupDiscount: false,
    };
  }
  return {
    partTimePayMultiplier: 1.0,
    partnerPrepMultiplier: 1.0,
    deliveryPayMultiplier: 1.0,
    storePriceMultiplier: 1.0,
    bookStudyDiscount: 1.0,
    wangBlocked: false,
    partnerSoupDiscount: false,
  };
}

export function recordStreetWorkForWangArc(
  state: GameState,
  _config: GameConfigBundle,
  workLabel: string,
): { state: GameState; notice: string | null } {
  const arc = ensureWangArc(state);
  const nextShifts = arc.workShiftsCount + 1;

  if (arc.stage === 'unmet') {
    const curFav = getNpcFavorability(state, WANG_NPC_ID);
    const note = `第 ${state.turn} 季：在东桥街${workLabel}时结识王婶，她夸你踏实肯吃苦。`;
    const notice = '王婶加了你的联系方式：夸你踏实肯干，招呼你去日和面包旁喝碗热汤。';
    let next = setWangFavor(state, Math.max(curFav, 30));
    next = {
      ...next,
      flags: addFlag(next.flags, 'wang_met'),
      wangArc: {
        ...arc,
        stage: 'acquainted',
        workShiftsCount: nextShifts,
        metTurn: state.turn,
        unreadNotice: notice,
        memoryNotes: pushMemory(arc.memoryNotes, note),
      },
    };
    next = appendLog(next, 'event', `【结识王婶】${note}`);
    return { state: next, notice };
  }

  if (arc.stage === 'acquainted') {
    const nextFav = clamp(getNpcFavorability(state, WANG_NPC_ID) + 5, 0, 100);
    const memoryNotes =
      nextShifts === WANG_REQUIRED_SHIFTS
        ? pushMemory(
            arc.memoryNotes,
            `第 ${state.turn} 季：又来${workLabel}，王婶记住你是个勤快熟手，好感升至 ${nextFav}。`,
          )
        : arc.memoryNotes;
    let next = setWangFavor(state, nextFav);
    next = {
      ...next,
      wangArc: {
        ...arc,
        workShiftsCount: nextShifts,
        memoryNotes,
      },
    };
    return { state: next, notice: null };
  }

  return {
    state: {
      ...state,
      wangArc: {
        ...arc,
        workShiftsCount: nextShifts,
      },
    },
    notice: null,
  };
}

export function interactWithWang(
  state: GameState,
  config: GameConfigBundle,
  actionId: WangInteractionId,
): WangArcResult {
  const arc = ensureWangArc(state);
  const mods = getWangShopModifiers(state);
  const visited = state.npcVisitedTurns ?? {};

  if (mods.wangBlocked && actionId !== 'wang_poach_promo') {
    return { ok: false, message: '王婶已与你反目，拒绝往来。', state };
  }

  if (actionId === 'wang_help_prep') {
    if (arc.stage !== 'acquainted') {
      return { ok: false, message: '当前阶段无法进行试菜备料。', state };
    }
    if ((visited['auntie_wang_prep'] ?? -1) === state.turn) {
      return { ok: false, message: '本季已帮王婶备过料了。', state };
    }
    if (state.stats.energy < 1) {
      return { ok: false, message: '精力不足（需 1 AP）', state };
    }
    const pay = 900;
    const nextFav = clamp(getNpcFavorability(state, WANG_NPC_ID) + 16, 0, 100);
    const craftUp = (state.skills.craft ?? 0) === 0;
    const note = `第 ${state.turn} 季：帮王婶切菜备料试菜，她塞了 ¥900 红包，好感升至 ${nextFav}。`;
    let next = setWangFavor(state, nextFav);
    next = {
      ...next,
      cash: next.cash + pay,
      skills: craftUp ? { ...next.skills, craft: 1 } : next.skills,
      npcVisitedTurns: { ...visited, auntie_wang_prep: state.turn },
      stats: {
        ...next.stats,
        energy: next.stats.energy - 1,
        stamina: clamp(next.stats.stamina - 8, 0, next.stats.staminaMax),
      },
      statsSummary: {
        ...next.statsSummary,
        actionsTaken: next.statsSummary.actionsTaken + 1,
        totalEarned: next.statsSummary.totalEarned + pay,
      },
      wangArc: {
        ...arc,
        memoryNotes: pushMemory(arc.memoryNotes, note),
      },
    };
    next = appendLog(
      next,
      'income',
      `帮王婶备料试菜赚到 ${formatMoney(pay)}，好感 +16${craftUp ? '，顺带入门手艺 Lv.1' : ''}。`,
    );
    return {
      ok: true,
      message: `备料赚 ${formatMoney(pay)} · 王婶好感 +16${craftUp ? ' · 手艺+1' : ''}`,
      state: next,
    };
  }

  if (actionId === 'wang_supper') {
    if (
      arc.stage !== 'acquainted' &&
      arc.stage !== 'opportunity_ready' &&
      arc.stage !== 'resolved_decline'
    ) {
      return { ok: false, message: '当前状态无法吃王婶夜宵。', state };
    }
    if ((visited[WANG_NPC_ID] ?? -1) === state.turn) {
      return { ok: false, message: '本季已吃过王婶热汤面。', state };
    }
    const cost = 300;
    if (state.cash < cost) {
      return { ok: false, message: `需 ${formatMoney(cost)}`, state };
    }
    const nextFav = clamp(getNpcFavorability(state, WANG_NPC_ID) + 8, 0, 100);
    let next = setWangFavor(state, nextFav);
    next = {
      ...next,
      cash: next.cash - cost,
      npcVisitedTurns: { ...visited, [WANG_NPC_ID]: state.turn },
      stats: {
        ...next.stats,
        stamina: clamp(next.stats.stamina + 16, 0, next.stats.staminaMax),
      },
      wangArc: {
        ...arc,
        memoryNotes: pushMemory(
          arc.memoryNotes,
          `第 ${state.turn} 季：请自己吃了碗王婶热汤面，聊了会儿街面生意。`,
        ),
      },
    };
    next = applyStressDelta(next, config, -5);
    next = appendLog(next, 'info', '在日和面包旁吃了碗王婶热汤面（-¥300），体力 +16、压力 -5、好感 +8。');
    return { ok: true, message: '热面暖胃：体力 +16 · 压力 -5 · 好感 +8', state: next };
  }

  if (actionId === 'wang_partner_supper') {
    if (arc.stage !== 'resolved_partner') {
      return { ok: false, message: '仅限王婶合伙人享用半价暖胃面。', state };
    }
    if ((visited[WANG_NPC_ID] ?? -1) === state.turn) {
      return { ok: false, message: '本季已享用合伙人暖胃面。', state };
    }
    const cost = 150;
    if (state.cash < cost) {
      return { ok: false, message: `需 ${formatMoney(cost)}`, state };
    }
    const nextFav = clamp(getNpcFavorability(state, WANG_NPC_ID) + 4, 0, 100);
    let next = setWangFavor(state, nextFav);
    next = {
      ...next,
      cash: next.cash - cost,
      npcVisitedTurns: { ...visited, [WANG_NPC_ID]: state.turn },
      stats: {
        ...next.stats,
        stamina: clamp(next.stats.stamina + 22, 0, next.stats.staminaMax),
      },
    };
    next = applyStressDelta(next, config, -8);
    next = appendLog(next, 'info', '享用王婶合伙人半价暖胃面（-¥150），体力 +22、压力 -8、好感 +4。');
    return { ok: true, message: '合伙人半价暖胃面：体力 +22 · 压力 -8 · 好感 +4', state: next };
  }

  if (actionId === 'wang_market_tip') {
    if (arc.stage !== 'resolved_decline') {
      return { ok: false, message: '仅独立友好关系可免费请教街面风口。', state };
    }
    if ((visited['auntie_wang_tip'] ?? -1) === state.turn) {
      return { ok: false, message: '本季已向王婶请教过街面风口。', state };
    }
    const activeTrend = state.activeTrends[0]
      ? config.trends.find((t) => t.id === state.activeTrends[0].trendId)
      : undefined;
    const nextFav = clamp(getNpcFavorability(state, WANG_NPC_ID) + 3, 0, 100);
    let next = setWangFavor(state, nextFav);
    next = {
      ...next,
      npcVisitedTurns: { ...visited, auntie_wang_tip: state.turn },
      stats: {
        ...next.stats,
        reputation: clamp(next.stats.reputation + 2, -100, 100),
      },
    };
    const trendName = activeTrend?.name ?? '街市稳健';
    next = appendLog(next, 'info', `王婶点拨当季风口【${trendName}】，声望 +2、好感 +3。`);
    return {
      ok: true,
      message: `风口情报：【${trendName}】 · 声望 +2 · 好感 +3`,
      state: next,
    };
  }

  if (actionId === 'wang_poach_promo') {
    if (arc.stage !== 'resolved_poach') {
      return { ok: false, message: '仅单干夜市摊路线可执行此促销。', state };
    }
    const hasStall = state.businesses.some((b) => b.routeId === 'stall_snack');
    if (!hasStall) {
      return { ok: false, message: '当前名下没有自营夜市摊。', state };
    }
    if (state.stats.energy < 1) {
      return { ok: false, message: '精力不足（需 1 AP）', state };
    }
    const promoCost = 600;
    const revenue = 1100;
    if (state.cash < promoCost) {
      return { ok: false, message: `促销备料需 ${formatMoney(promoCost)}`, state };
    }
    const updatedBusinesses = state.businesses.map((b) =>
      b.routeId === 'stall_snack'
        ? {
            ...b,
            wordOfMouth: clamp(b.wordOfMouth + 8, 0, 100),
            valuation: b.valuation + 1800,
          }
        : b,
    );
    let next: GameState = {
      ...state,
      cash: state.cash - promoCost + revenue,
      businesses: updatedBusinesses,
      stats: {
        ...state.stats,
        energy: state.stats.energy - 1,
        stamina: clamp(state.stats.stamina - 10, 0, state.stats.staminaMax),
      },
      statsSummary: {
        ...state.statsSummary,
        actionsTaken: state.statsSummary.actionsTaken + 1,
        totalEarned: state.statsSummary.totalEarned + revenue,
      },
    };
    next = applyStressDelta(next, config, 3);
    next = appendLog(
      next,
      'income',
      `自营夜市摊低价抢客促销（净赚 ${formatMoney(revenue - promoCost)}），摊位口碑 +8、估值 +¥1,800。`,
    );
    return {
      ok: true,
      message: `促销净赚 ${formatMoney(revenue - promoCost)} · 摊位口碑 +8 · 估值 +¥1,800`,
      state: next,
    };
  }

  return { ok: false, message: '未知互动', state };
}

export function sendGiftToWangViaPhone(
  state: GameState,
  config: GameConfigBundle,
): WangArcResult {
  const arc = ensureWangArc(state);
  if (arc.stage === 'resolved_poach') {
    return { ok: false, message: '王婶已拉黑你的消息，送礼被退回。', state };
  }
  const hasTea = hasInventoryItem(state, 'tea_gift_box');
  const mode = hasTea ? 'tea_gift_box' : 'redpacket';
  const res = sendContactGift(state, config, WANG_NPC_ID, mode);
  if (!res.ok) {
    return res;
  }
  const giftLabel = hasTea ? '茶叶礼盒' : '¥300 红包';
  const note = `第 ${state.turn} 季：通过手机给王婶送去${giftLabel}，关系更近了一步。`;
  return {
    ok: true,
    message: res.message,
    state: {
      ...res.state,
      wangArc: {
        ...ensureWangArc(res.state),
        memoryNotes: pushMemory(arc.memoryNotes, note),
      },
    },
  };
}

export function chooseWangOpportunityBranch(
  state: GameState,
  config: GameConfigBundle,
  branch: WangArcBranch,
): WangArcResult {
  const arc = ensureWangArc(state);
  if (arc.stage !== 'opportunity_ready') {
    return { ok: false, message: '当前没有待回应的王婶合作邀约。', state };
  }

  const curFav = getNpcFavorability(state, WANG_NPC_ID);

  if (branch === 'partner') {
    if (state.cash < WANG_PARTNER_COST) {
      return {
        ok: false,
        message: `合伙出资不足（需 ${formatMoney(WANG_PARTNER_COST)}）`,
        state,
      };
    }
    const note = `第 ${state.turn} 季：出资 ¥2,000 与王婶合伙共营东桥夜宵档口，成为长期伙伴。`;
    const notice = '与王婶正式合伙！每季自动结分红，日和面包与南风花房解锁联名互动。';
    let next = setWangFavor(state, curFav + 22);
    next = {
      ...next,
      cash: next.cash - WANG_PARTNER_COST,
      flags: addFlag(next.flags, 'wang_branch_partner'),
      stats: {
        ...next.stats,
        reputation: clamp(next.stats.reputation + 6, -100, 100),
      },
      wangArc: {
        ...arc,
        stage: 'resolved_partner',
        branch: 'partner',
        decisionTurn: state.turn,
        quartersSinceDecision: 0,
        followupMilestoneDone: false,
        unreadNotice: notice,
        memoryNotes: pushMemory(arc.memoryNotes, note),
      },
    };
    next = appendLog(next, 'event', `【王婶合伙】${note}`);
    return { ok: true, message: notice, state: next };
  }

  if (branch === 'decline') {
    const nextCraft = clamp((state.skills.craft ?? 0) + 1, 0, 10);
    const note = `第 ${state.turn} 季：体面婉拒合伙，王婶尊重你的选择并送上手艺笔记（手艺+1）。`;
    const notice = '王婶尊重你的选择：手艺+1，东桥街零工收益永久+15%，东桥书局进修8折。';
    let next = setWangFavor(state, curFav + 6);
    next = {
      ...next,
      flags: addFlag(next.flags, 'wang_branch_decline'),
      skills: { ...next.skills, craft: nextCraft },
      stats: {
        ...next.stats,
        reputation: clamp(next.stats.reputation + 4, -100, 100),
      },
      wangArc: {
        ...arc,
        stage: 'resolved_decline',
        branch: 'decline',
        decisionTurn: state.turn,
        quartersSinceDecision: 0,
        followupMilestoneDone: false,
        unreadNotice: notice,
        memoryNotes: pushMemory(arc.memoryNotes, note),
      },
    };
    next = appendLog(next, 'event', `【体面婉拒】${note}`);
    return { ok: true, message: notice, state: next };
  }

  // branch === 'poach': reuse businessEngine.startBusinessRoute to launch real stall_snack business
  if (state.cash < WANG_POACH_COST) {
    return {
      ok: false,
      message: `借客源单干启动资金不足（需 ${formatMoney(WANG_POACH_COST)}）`,
      state,
    };
  }
  const origPhase = state.phase;
  const bizRes = startBusinessRoute({ ...state, phase: 'business' }, config, 'stall_snack');
  if (!bizRes.ok) {
    return { ok: false, message: bizRes.message, state };
  }

  const note = `第 ${state.turn} 季：借王婶的熟客和货源另起夜市摊单干，王婶当场翻脸拉黑你。`;
  const notice = '你借王婶客源单干开了夜市摊！王婶已拉黑你，青禾商店临时涨价 15%（持续 2 季）。';
  let next = setWangFavor(bizRes.state, curFav - 50);
  next = {
    ...next,
    phase: origPhase,
    flags: addFlag(next.flags, 'wang_branch_poach'),
    stats: {
      ...next.stats,
      reputation: clamp(next.stats.reputation - 10, -100, 100),
      heat: clamp(next.stats.heat + 8, 0, 100),
    },
    wangArc: {
      ...arc,
      stage: 'resolved_poach',
      branch: 'poach',
      decisionTurn: state.turn,
      quartersSinceDecision: 0,
      followupMilestoneDone: false,
      unreadNotice: notice,
      memoryNotes: pushMemory(arc.memoryNotes, note),
    },
  };
  next = applyStressDelta(next, config, 6);
  next = appendLog(next, 'risk', `【反目单干】${note}`);
  return { ok: true, message: notice, state: next };
}

export function evaluateWangArcOnQuarterAdvance(
  state: GameState,
  _config: GameConfigBundle,
): { state: GameState; notice: string | null } {
  const arc = ensureWangArc(state);

  if (arc.stage === 'acquainted') {
    const fav = getNpcFavorability(state, WANG_NPC_ID);
    const metTurn = arc.metTurn ?? 1;
    if (
      arc.workShiftsCount >= WANG_REQUIRED_SHIFTS &&
      fav >= WANG_REQUIRED_FAVOR &&
      state.turn >= metTurn + 1
    ) {
      const notice =
        '【重要机会】王婶发来消息：邀你合伙盘下东桥街夜宵双拼档口！打开手机或去日和面包回应。';
      const note = `第 ${state.turn} 季：王婶认可你的口碑与手脚，正式提出夜宵档口合作邀约。`;
      let next: GameState = {
        ...state,
        flags: addFlag(state.flags, 'wang_opportunity_unlocked'),
        wangArc: {
          ...arc,
          stage: 'opportunity_ready',
          opportunityTurn: state.turn,
          unreadNotice: notice,
          memoryNotes: pushMemory(arc.memoryNotes, note),
        },
      };
      next = appendLog(next, 'event', notice);
      return { state: next, notice };
    }
    return { state, notice: null };
  }

  if (arc.stage === 'resolved_partner') {
    const q = arc.quartersSinceDecision + 1;
    const fav = getNpcFavorability(state, WANG_NPC_ID);
    const craft = state.skills.craft ?? 0;
    const base = q >= 2 ? 2600 : 1800;
    const dividend = base + craft * 220 + Math.floor(fav * 12);
    const hitMilestone = q >= 2 && !arc.followupMilestoneDone;
    const milestoneNote = hitMilestone
      ? `第 ${state.turn} 季：联名档口成为东桥街口碑老字号，每季基础分红上调至 ¥2,600+，声望 +4。`
      : null;
    const notice = hitMilestone
      ? `王婶结清第 ${q} 季分红 +${formatMoney(dividend)}！联名档口口碑升级，后续分红提高！`
      : `王婶结清第 ${q} 季联名档口分红 +${formatMoney(dividend)}。`;
    let next: GameState = {
      ...state,
      cash: state.cash + dividend,
      stats: {
        ...state.stats,
        reputation: hitMilestone
          ? clamp(state.stats.reputation + 4, -100, 100)
          : state.stats.reputation,
      },
      statsSummary: {
        ...state.statsSummary,
        totalEarned: state.statsSummary.totalEarned + dividend,
      },
      wangArc: {
        ...arc,
        quartersSinceDecision: q,
        totalDividendsEarned: arc.totalDividendsEarned + dividend,
        followupMilestoneDone: arc.followupMilestoneDone || hitMilestone,
        unreadNotice: notice,
        memoryNotes: milestoneNote
          ? pushMemory(arc.memoryNotes, milestoneNote)
          : arc.memoryNotes,
      },
    };
    next = appendLog(next, 'income', `【合伙分红】${notice}`);
    return { state: next, notice };
  }

  if (arc.stage === 'resolved_decline') {
    const q = arc.quartersSinceDecision + 1;
    if (q === 1 && !arc.followupMilestoneDone) {
      const referralBonus = 1200;
      const notice = `王婶念你为人实在，帮你牵线了熟客外包单 +${formatMoney(referralBonus)}，声望 +2！`;
      const note = `第 ${state.turn} 季：婉拒合伙后王婶仍帮你介绍熟客外包，进账 ¥1,200。`;
      let next: GameState = {
        ...state,
        cash: state.cash + referralBonus,
        stats: {
          ...state.stats,
          reputation: clamp(state.stats.reputation + 2, -100, 100),
        },
        statsSummary: {
          ...state.statsSummary,
          totalEarned: state.statsSummary.totalEarned + referralBonus,
        },
        wangArc: {
          ...arc,
          quartersSinceDecision: q,
          totalDividendsEarned: arc.totalDividendsEarned + referralBonus,
          followupMilestoneDone: true,
          unreadNotice: notice,
          memoryNotes: pushMemory(arc.memoryNotes, note),
        },
      };
      next = appendLog(next, 'income', `【王婶引荐】${notice}`);
      return { state: next, notice };
    }
    return {
      state: {
        ...state,
        wangArc: { ...arc, quartersSinceDecision: q },
      },
      notice: null,
    };
  }

  if (arc.stage === 'resolved_poach') {
    const q = arc.quartersSinceDecision + 1;
    const stall = state.businesses.find((b) => b.routeId === 'stall_snack');
    const stallNet = stall?.lastQuarterNet ?? 0;
    const applyPenalty = q <= WANG_POACH_MARKUP_QUARTERS;
    const penalty = applyPenalty ? 900 : 0;
    const hitMilestone = q === WANG_POACH_MARKUP_QUARTERS && !arc.followupMilestoneDone;
    const notice = applyPenalty
      ? hitMilestone
        ? `街坊抵制末季罚耗 -${formatMoney(penalty)}（自营摊上季净利 ${formatMoney(stallNet)}）。青禾商店已恢复原价，但王婶永不原谅。`
        : `街坊替王婶抱不平，进货受阻 -${formatMoney(penalty)}（自营摊上季净利 ${formatMoney(stallNet)}）。`
      : null;
    const note = hitMilestone
      ? `第 ${state.turn} 季：扛过两季抵制，青禾商店恢复原价，但王婶与你彻底陌路。`
      : applyPenalty
        ? `第 ${state.turn} 季：单干遭老街坊抵制与进货加价，损失 ¥900。`
        : null;
    let next: GameState = {
      ...state,
      cash: state.cash - penalty,
      wangArc: {
        ...arc,
        quartersSinceDecision: q,
        totalDividendsEarned: arc.totalDividendsEarned + Math.max(0, stallNet),
        rivalPenaltyCount: arc.rivalPenaltyCount + (applyPenalty ? 1 : 0),
        followupMilestoneDone: arc.followupMilestoneDone || hitMilestone,
        unreadNotice: notice ?? arc.unreadNotice,
        memoryNotes: note ? pushMemory(arc.memoryNotes, note) : arc.memoryNotes,
      },
    };
    if (applyPenalty) {
      next = applyStressDelta(next, _config, 4);
      next = appendLog(next, 'risk', `【反目代价】${notice}`);
    }
    return { state: next, notice };
  }

  return { state, notice: null };
}

export function clearWangUnreadNotice(state: GameState): GameState {
  if (!state.wangArc?.unreadNotice) return state;
  return {
    ...state,
    wangArc: {
      ...state.wangArc,
      unreadNotice: null,
    },
  };
}

export function getWangArcOverview(
  state: GameState,
  _config: GameConfigBundle,
): WangArcOverview {
  const arc = ensureWangArc(state);
  const fav = getNpcFavorability(state, WANG_NPC_ID);
  const tier = getNpcFavorabilityTier(fav);
  const mods = getWangShopModifiers(state);

  const stageMeta: Record<WangArcStage, { stageLabel: string; npcStatusLabel: string }> = {
    unmet: { stageLabel: '尚未结识', npcStatusLabel: '未建联' },
    acquainted: { stageLabel: '建立关系中', npcStatusLabel: '东桥街熟人' },
    opportunity_ready: { stageLabel: '合作待抉择', npcStatusLabel: '邀你合伙' },
    resolved_partner: { stageLabel: '长期合伙', npcStatusLabel: '合伙人' },
    resolved_decline: { stageLabel: '友好独立', npcStatusLabel: '独立前辈' },
    resolved_poach: { stageLabel: '反目单干', npcStatusLabel: '已拉黑' },
  };

  let unlockHint = '';
  if (arc.stage === 'unmet') {
    unlockHint = '在东桥街任意店铺完成 1 次打工即可结识王婶。';
  } else if (arc.stage === 'acquainted') {
    unlockHint = `推进至下季并满足：打工 ${arc.workShiftsCount}/${WANG_REQUIRED_SHIFTS} 次、好感 ${fav}/${WANG_REQUIRED_FAVOR}（可送礼或去日和面包备料）。`;
  } else if (arc.stage === 'opportunity_ready') {
    unlockHint = '请在下方或日和面包回应王婶的夜宵档口合作邀约（3 种不可逆分支）。';
  } else if (arc.stage === 'resolved_partner') {
    unlockHint = `已合伙第 ${arc.quartersSinceDecision} 季 · 累计分红 ${formatMoney(arc.totalDividendsEarned)}`;
  } else if (arc.stage === 'resolved_decline') {
    unlockHint = `已独立第 ${arc.quartersSinceDecision} 季 · 累计引荐补贴 ${formatMoney(arc.totalDividendsEarned)}`;
  } else {
    const left = Math.max(0, WANG_POACH_MARKUP_QUARTERS - arc.quartersSinceDecision);
    unlockHint =
      left > 0
        ? `已单干第 ${arc.quartersSinceDecision} 季 · 街坊抵制还剩 ${left} 季`
        : `已熬过抵制期，独立经营自营夜市摊（与王婶永久陌路）`;
  }

  const activeEffects: string[] = [];
  if (arc.stage === 'resolved_partner') {
    activeEffects.push(
      arc.quartersSinceDecision >= 2 ? '每季分红 ¥2,600+' : '每季分红 ¥1,800+',
      '日和面包合伙备料 +30%',
      '南风花房急送 +25%',
      '合伙人半价暖胃面',
    );
  } else if (arc.stage === 'resolved_decline') {
    activeEffects.push('东桥街零工 +15%', '东桥书局进修 8折', '免费请教街面风口');
  } else if (arc.stage === 'resolved_poach') {
    activeEffects.push('拥有自营 stall_snack', '王婶永久拉黑', '解锁夜市摊促销');
    if (mods.storePriceMultiplier > 1) {
      activeEffects.push('青禾商店临时加价 +15%');
    }
  }

  return {
    stage: arc.stage,
    stageLabel: stageMeta[arc.stage].stageLabel,
    npcStatusLabel: stageMeta[arc.stage].npcStatusLabel,
    branch: arc.branch,
    favorability: fav,
    favorLabel: tier.label,
    favorColor: tier.color,
    workShiftsCount: arc.workShiftsCount,
    requiredShifts: WANG_REQUIRED_SHIFTS,
    requiredFavor: WANG_REQUIRED_FAVOR,
    unlockHint,
    unreadNotice: arc.unreadNotice ?? null,
    totalDividendsEarned: arc.totalDividendsEarned,
    quartersSinceDecision: arc.quartersSinceDecision,
    rivalPenaltyCount: arc.rivalPenaltyCount,
    wangBlocked: mods.wangBlocked,
    activeEffects,
    memoryNotes: arc.memoryNotes,
  };
}
