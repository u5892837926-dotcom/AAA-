import type {
  GameConfigBundle,
  GameState,
  LiuArcBranch,
  LiuArcStage,
  LiuArcState,
} from '../types/game';
import { executeDeliveryWork, getCareerState } from './careerEngine';
import { clamp, formatMoney } from './formatters';
import { getRngFromState } from './gameLoop';
import { addItemToInventory, getInventoryState, hasInventoryItem } from './inventoryEngine';
import {
  type NpcArcOverview,
  addArcFlag,
  appendArcLog,
  buildNpcArcOverview,
  clearArcUnreadNotice,
  normalizeArcBase,
  pushArcMemory,
  recordArcWorkProgress,
  sendArcPhoneGift,
  setArcNpcFavor,
  tryUnlockArcOpportunity,
} from './npcArcCore';
import { getNpcFavorability } from './npcEngine';
import type { Rng } from './rng';
import { applyStressDelta } from './stressEngine';

export const LIU_NPC_ID = 'station_master_liu';
export const LIU_REQUIRED_SHIFTS = 2;
export const LIU_REQUIRED_FAVOR = 45;
export const LIU_DEPUTY_COST = 1800;
export const LIU_POACH_COST = 1200;
export const LIU_CRACKDOWN_QUARTERS = 2;

export type LiuInteractionId =
  | 'liu_route_drill'
  | 'liu_dispatch'
  | 'liu_deputy_dispatch'
  | 'liu_station_rest'
  | 'liu_peak_tip'
  | 'liu_private_run';

export interface LiuShopModifiers {
  deliveryPayMultiplier: number;
  deputyDispatchMultiplier: number;
  cafeExpressMultiplier: number;
  storeSupplyDiscount: number;
  platformDeliveryBlocked: boolean;
  liuBlocked: boolean;
  dispatchCost: number;
}

export interface LiuArcResult {
  ok: boolean;
  message: string;
  state: GameState;
}

export interface LiuArcOverview extends NpcArcOverview<LiuArcStage, LiuArcBranch> {
  totalCommissionsEarned: number;
  crackdownPenaltyCount: number;
  liuBlocked: boolean;
}

const getRawLiuArc = (state: GameState): LiuArcState | undefined => state.liuArc;
const setLiuArc = (state: GameState, liuArc: LiuArcState): GameState => ({ ...state, liuArc });

export function ensureLiuArc(state: GameState): LiuArcState {
  const existing = state.liuArc;
  const base = normalizeArcBase<LiuArcBranch>(existing, 'unmet');
  return {
    ...base,
    stage: (base.stage as LiuArcStage) ?? 'unmet',
    totalCommissionsEarned: existing?.totalCommissionsEarned ?? 0,
    crackdownPenaltyCount: existing?.crackdownPenaltyCount ?? 0,
  };
}

export function getLiuShopModifiers(state: GameState): LiuShopModifiers {
  const arc = ensureLiuArc(state);
  if (arc.stage === 'resolved_deputy') {
    return {
      deliveryPayMultiplier: 1.0,
      deputyDispatchMultiplier: 1.35,
      cafeExpressMultiplier: 1.2,
      storeSupplyDiscount: 1.0,
      platformDeliveryBlocked: false,
      liuBlocked: false,
      dispatchCost: 600,
    };
  }
  if (arc.stage === 'resolved_freelance') {
    return {
      deliveryPayMultiplier: 1.2,
      deputyDispatchMultiplier: 1.0,
      cafeExpressMultiplier: 1.0,
      storeSupplyDiscount: 0.85,
      platformDeliveryBlocked: false,
      liuBlocked: false,
      dispatchCost: 300,
    };
  }
  if (arc.stage === 'resolved_poach_route') {
    return {
      deliveryPayMultiplier: 1.0,
      deputyDispatchMultiplier: 1.0,
      cafeExpressMultiplier: 1.0,
      storeSupplyDiscount: 1.0,
      platformDeliveryBlocked: true,
      liuBlocked: true,
      dispatchCost: 600,
    };
  }
  return {
    deliveryPayMultiplier: 1.0,
    deputyDispatchMultiplier: 1.0,
    cafeExpressMultiplier: 1.0,
    storeSupplyDiscount: 1.0,
    platformDeliveryBlocked: false,
    liuBlocked: false,
    dispatchCost: 600,
  };
}

export function recordStreetWorkForLiuArc(
  state: GameState,
  _config: GameConfigBundle,
  workLabel: string,
  favorGain = 5,
): { state: GameState; notice: string | null } {
  return recordArcWorkProgress<LiuArcState>(state, workLabel, {
    npcId: LIU_NPC_ID,
    metFlag: 'liu_met',
    initialFavor: 30,
    favorGain,
    requiredShifts: LIU_REQUIRED_SHIFTS,
    metNote: (turn, label) => `第 ${turn} 季：在东桥街${label}时结识外卖站长刘站长，他留意到你腿脚利索。`,
    metNotice: '刘站长加了你的联系方式：夸你跑腿手脚快，去南风花房外派点可以找他搭话。',
    milestoneNote: (turn, label, nextFav) =>
      `第 ${turn} 季：又跑了一趟${label}，刘站长记住了你的路线熟练度，好感升至 ${nextFav}。`,
    getArc: ensureLiuArc,
    setArc: setLiuArc,
  });
}

export function interactWithLiu(
  state: GameState,
  config: GameConfigBundle,
  actionId: LiuInteractionId,
  rng?: Rng,
): LiuArcResult {
  const arc = ensureLiuArc(state);
  const mods = getLiuShopModifiers(state);
  const visited = state.npcVisitedTurns ?? {};

  if (mods.liuBlocked && actionId !== 'liu_private_run') {
    return { ok: false, message: '刘站长已将你列入站点黑名单，拒绝往来。', state };
  }

  if (actionId === 'liu_route_drill') {
    if (arc.stage !== 'acquainted') {
      return { ok: false, message: '当前阶段无法参与跟车熟路。', state };
    }
    if ((visited['liu_route_drill'] ?? -1) === state.turn) {
      return { ok: false, message: '本季已跟刘站长摸过路线了。', state };
    }
    if (state.stats.energy < 1) {
      return { ok: false, message: '精力不足（需 1 AP）', state };
    }
    const pay = 850;
    const nextFav = clamp(getNpcFavorability(state, LIU_NPC_ID) + 16, 0, 100);
    const driveUp = (state.skills.driving ?? 0) === 0;
    const note = `第 ${state.turn} 季：跟刘站长摸熟东桥街近道与高峰单规律，结款 ¥850，好感升至 ${nextFav}。`;
    let next = setArcNpcFavor(state, LIU_NPC_ID, nextFav);
    next = {
      ...next,
      cash: next.cash + pay,
      skills: driveUp ? { ...next.skills, driving: 1 } : next.skills,
      npcVisitedTurns: { ...visited, liu_route_drill: state.turn },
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
      liuArc: {
        ...arc,
        memoryNotes: pushArcMemory(arc.memoryNotes, note),
      },
    };
    next = appendArcLog(
      next,
      'income',
      `跟刘站长摸熟配送近道赚到 ${formatMoney(pay)}，好感 +16${driveUp ? '，驾驶入门 Lv.1' : ''}。`,
    );
    return {
      ok: true,
      message: `熟路跟车赚 ${formatMoney(pay)} · 刘站长好感 +16${driveUp ? ' · 驾驶+1' : ''}`,
      state: next,
    };
  }

  if (actionId === 'liu_dispatch') {
    if (
      arc.stage !== 'acquainted' &&
      arc.stage !== 'opportunity_ready' &&
      arc.stage !== 'resolved_freelance'
    ) {
      return { ok: false, message: '当前状态无法向刘站长请教派单近道。', state };
    }
    if ((visited[LIU_NPC_ID] ?? -1) === state.turn) {
      return { ok: false, message: '本季已向刘站长讨教过派单门道。', state };
    }
    const cost = mods.dispatchCost;
    if (state.cash < cost) {
      return { ok: false, message: `需 ${formatMoney(cost)}`, state };
    }
    const nextFav = clamp(getNpcFavorability(state, LIU_NPC_ID) + 8, 0, 100);
    let next = setArcNpcFavor(state, LIU_NPC_ID, nextFav);
    next = {
      ...next,
      cash: next.cash - cost,
      npcVisitedTurns: { ...visited, [LIU_NPC_ID]: state.turn },
      skills: { ...next.skills, driving: clamp((next.skills.driving ?? 0) + 1, 0, 10) },
      stats: {
        ...next.stats,
        stamina: clamp(next.stats.stamina + 8, 0, next.stats.staminaMax),
      },
      liuArc: {
        ...arc,
        memoryNotes: pushArcMemory(
          arc.memoryNotes,
          `第 ${state.turn} 季：找刘站长讨教抄近道与避差评门道（-${formatMoney(cost)}），驾驶 +1。`,
        ),
      },
    };
    next = appendArcLog(
      next,
      'info',
      `向刘站长讨教派单近道（-${formatMoney(cost)}），驾驶 +1、体力 +8、好感 +8。`,
    );
    return { ok: true, message: `派单近道：驾驶 +1 · 体力 +8 · 好感 +8`, state: next };
  }

  if (actionId === 'liu_deputy_dispatch') {
    if (arc.stage !== 'resolved_deputy') {
      return { ok: false, message: '仅限副站长执行站内高优调度。', state };
    }
    if (state.stats.energy < 1) {
      return { ok: false, message: '精力不足（需 1 AP）', state };
    }
    const cs = getCareerState(state);
    let prepared = state;
    if (!cs.careers.delivery.unlocked || cs.activeCareer !== 'delivery') {
      prepared = {
        ...state,
        careerState: {
          ...cs,
          activeCareer: 'delivery',
          careers: {
            ...cs.careers,
            delivery: { ...cs.careers.delivery, unlocked: true },
          },
        },
      };
    }
    const prevCash = prepared.cash;
    const delivRes = executeDeliveryWork(
      prepared,
      config,
      'low_residence',
      rng ?? getRngFromState(prepared),
    );
    if (!delivRes.ok) return { ok: false, message: delivRes.message, state };
    const baseEarned = Math.max(0, delivRes.state.cash - prevCash);
    const bonus = Math.round(baseEarned * (mods.deputyDispatchMultiplier - 1));
    let next: GameState = {
      ...delivRes.state,
      cash: delivRes.state.cash + bonus,
      statsSummary: {
        ...delivRes.state.statsSummary,
        totalEarned: delivRes.state.statsSummary.totalEarned + bonus,
      },
    };
    if (bonus > 0) {
      next = appendArcLog(next, 'income', `副站长高优调度额外补贴 +${formatMoney(bonus)}（+35%）。`);
    }
    return {
      ok: true,
      message: `${delivRes.message}（副站长高优 +${formatMoney(bonus)}）`,
      state: next,
    };
  }

  if (actionId === 'liu_station_rest') {
    if (arc.stage !== 'resolved_deputy') {
      return { ok: false, message: '仅限副站长使用站内快充休整间。', state };
    }
    if ((visited['liu_station_rest'] ?? -1) === state.turn) {
      return { ok: false, message: '本季已在站内休整过。', state };
    }
    const cost = 120;
    if (state.cash < cost) {
      return { ok: false, message: `需 ${formatMoney(cost)}`, state };
    }
    const nextFav = clamp(getNpcFavorability(state, LIU_NPC_ID) + 4, 0, 100);
    let next = setArcNpcFavor(state, LIU_NPC_ID, nextFav);
    next = {
      ...next,
      cash: next.cash - cost,
      npcVisitedTurns: { ...visited, liu_station_rest: state.turn },
      stats: {
        ...next.stats,
        stamina: clamp(next.stats.stamina + 24, 0, next.stats.staminaMax),
      },
    };
    next = applyStressDelta(next, config, -6);
    next = appendArcLog(next, 'info', '在站点后屋快充休整（-¥120），体力 +24、压力 -6、好感 +4。');
    return { ok: true, message: '站内快充休整：体力 +24 · 压力 -6 · 好感 +4', state: next };
  }

  if (actionId === 'liu_peak_tip') {
    if (arc.stage !== 'resolved_freelance') {
      return { ok: false, message: '仅自由友好骑手可免费领取高峰时段预测。', state };
    }
    if ((visited['liu_peak_tip'] ?? -1) === state.turn) {
      return { ok: false, message: '本季已领过高峰时段预测。', state };
    }
    const activeTrend = state.activeTrends[0]
      ? config.trends.find((t) => t.id === state.activeTrends[0].trendId)
      : undefined;
    const nextFav = clamp(getNpcFavorability(state, LIU_NPC_ID) + 3, 0, 100);
    let next = setArcNpcFavor(state, LIU_NPC_ID, nextFav);
    next = {
      ...next,
      npcVisitedTurns: { ...visited, liu_peak_tip: state.turn },
      stats: {
        ...next.stats,
        reputation: clamp(next.stats.reputation + 2, -100, 100),
      },
    };
    const trendName = activeTrend?.name ?? '街市稳健';
    next = appendArcLog(next, 'info', `刘站长分享高峰单预测【${trendName}】，声望 +2、好感 +3。`);
    return {
      ok: true,
      message: `高峰预测：【${trendName}】 · 声望 +2 · 好感 +3`,
      state: next,
    };
  }

  if (actionId === 'liu_private_run') {
    if (arc.stage !== 'resolved_poach_route') {
      return { ok: false, message: '仅私单抢线状态可跑黑车直达私单。', state };
    }
    if (state.stats.energy < 1) {
      return { ok: false, message: '精力不足（需 1 AP）', state };
    }
    const driving = state.skills.driving ?? 0;
    const revenue = Math.round(3200 * 1.45 * (1 + driving * 0.08));
    let next: GameState = {
      ...state,
      cash: state.cash + revenue,
      stats: {
        ...state.stats,
        energy: state.stats.energy - 1,
        stamina: clamp(state.stats.stamina - 14, 0, state.stats.staminaMax),
        heat: clamp(state.stats.heat + 4, 0, 100),
      },
      statsSummary: {
        ...state.statsSummary,
        actionsTaken: state.statsSummary.actionsTaken + 1,
        totalEarned: state.statsSummary.totalEarned + revenue,
      },
    };
    next = applyStressDelta(next, config, 4);
    next = appendArcLog(
      next,
      'risk',
      `绕开平台跑了一趟东桥私单急送，进账 ${formatMoney(revenue)}（热度 +4、压力 +4）。`,
    );
    return {
      ok: true,
      message: `私单急送赚 ${formatMoney(revenue)} · 热度 +4 · 压力 +4`,
      state: next,
    };
  }

  return { ok: false, message: '未知互动', state };
}

export function sendGiftToLiuViaPhone(
  state: GameState,
  config: GameConfigBundle,
): LiuArcResult {
  return sendArcPhoneGift<LiuArcState>(state, config, {
    npcId: LIU_NPC_ID,
    blockedMessage: '刘站长已把你拉入站点黑名单，送礼被退回。',
    isBlocked: (arc) => arc.stage === 'resolved_poach_route',
    note: (turn, giftLabel) => `第 ${turn} 季：通过手机给刘站长送去${giftLabel}，关系更近了一步。`,
    getArc: ensureLiuArc,
    setArc: setLiuArc,
  });
}

export function chooseLiuOpportunityBranch(
  state: GameState,
  config: GameConfigBundle,
  branch: LiuArcBranch,
): LiuArcResult {
  const arc = ensureLiuArc(state);
  if (arc.stage !== 'opportunity_ready') {
    return { ok: false, message: '当前没有待回应的刘站长站点邀约。', state };
  }

  const curFav = getNpcFavorability(state, LIU_NPC_ID);

  if (branch === 'deputy') {
    if (state.cash < LIU_DEPUTY_COST) {
      return {
        ok: false,
        message: `缴纳站点副手押金不足（需 ${formatMoney(LIU_DEPUTY_COST)}）`,
        state,
      };
    }

    let next = setArcNpcFavor(state, LIU_NPC_ID, curFav + 22);
    next = {
      ...next,
      cash: next.cash - LIU_DEPUTY_COST,
      flags: addArcFlag(next.flags, 'liu_branch_deputy'),
      stats: {
        ...next.stats,
        reputation: clamp(next.stats.reputation + 5, -100, 100),
      },
    };

    let ebikeNote = '';
    const inv = getInventoryState(next);
    if (hasInventoryItem(next, 'ebike_key')) {
      next = {
        ...next,
        inventoryState: {
          ...inv,
          ebikeLevel: 2,
        },
      };
      ebikeNote = '改装电动车已升级至 Lv.2！';
    } else {
      const addRes = addItemToInventory(next, config, 'ebike_key', 1);
      if (addRes.ok) {
        next = {
          ...addRes.state,
          inventoryState: {
            ...getInventoryState(addRes.state),
            ebikeLevel: Math.max(1, getInventoryState(addRes.state).ebikeLevel),
          },
        };
        ebikeNote = '获配站点「改装电动车钥匙」Lv.1！';
      } else {
        // Bag is full: still record Lv.1 ebike level without failing the branch choice
        next = {
          ...next,
          inventoryState: {
            ...inv,
            ebikeLevel: Math.max(1, inv.ebikeLevel),
          },
        };
        ebikeNote = '背包已满，已先为你登记 Lv.1 配车资格。';
      }
    }

    const note = `第 ${state.turn} 季：出资 ¥1,800 接任东桥片区副站长，${ebikeNote}`;
    const notice = `就任副站长！每季自动结抽成，${ebikeNote} 山茶咖啡外带+20%，解锁高优调度。`;
    next = {
      ...next,
      liuArc: {
        ...arc,
        stage: 'resolved_deputy',
        branch: 'deputy',
        decisionTurn: state.turn,
        quartersSinceDecision: 0,
        followupMilestoneDone: false,
        unreadNotice: notice,
        memoryNotes: pushArcMemory(arc.memoryNotes, note),
      },
    };
    next = appendArcLog(next, 'event', `【副站长】${note}`);
    return { ok: true, message: notice, state: next };
  }

  if (branch === 'freelance') {
    const nextDrive = clamp((state.skills.driving ?? 0) + 1, 0, 10);
    const note = `第 ${state.turn} 季：婉拒坐班，保留自由骑手身份。刘站长送你近道手册（驾驶+1）。`;
    const notice = '自由挂靠达成！驾驶+1，跑腿急送+20%，青禾补给85折，请教派单半价。';
    let next = setArcNpcFavor(state, LIU_NPC_ID, curFav + 6);
    next = {
      ...next,
      flags: addArcFlag(next.flags, 'liu_branch_freelance'),
      skills: { ...next.skills, driving: nextDrive },
      stats: {
        ...next.stats,
        reputation: clamp(next.stats.reputation + 3, -100, 100),
      },
      liuArc: {
        ...arc,
        stage: 'resolved_freelance',
        branch: 'freelance',
        decisionTurn: state.turn,
        quartersSinceDecision: 0,
        followupMilestoneDone: false,
        unreadNotice: notice,
        memoryNotes: pushArcMemory(arc.memoryNotes, note),
      },
    };
    next = appendArcLog(next, 'event', `【自由骑手】${note}`);
    return { ok: true, message: notice, state: next };
  }

  if (state.cash < LIU_POACH_COST) {
    return {
      ok: false,
      message: `绕开平台建私单群启动资金不足（需 ${formatMoney(LIU_POACH_COST)}）`,
      state,
    };
  }
  const note = `第 ${state.turn} 季：绕开站点私建东桥急送群抢熟客，刘站长当场封杀你的平台派单资格。`;
  const notice = '你建私单群抢走线路！站点已永久封杀你的正规跑腿单，解锁高收益高风险私单急送。';
  let next = setArcNpcFavor(state, LIU_NPC_ID, curFav - 50);
  next = {
    ...next,
    cash: next.cash - LIU_POACH_COST,
    flags: addArcFlag(next.flags, 'liu_branch_poach'),
    stats: {
      ...next.stats,
      reputation: clamp(next.stats.reputation - 8, -100, 100),
      heat: clamp(next.stats.heat + 10, 0, 100),
    },
    liuArc: {
      ...arc,
      stage: 'resolved_poach_route',
      branch: 'poach_route',
      decisionTurn: state.turn,
      quartersSinceDecision: 0,
      followupMilestoneDone: false,
      unreadNotice: notice,
      memoryNotes: pushArcMemory(arc.memoryNotes, note),
    },
  };
  next = applyStressDelta(next, config, 5);
  next = appendArcLog(next, 'risk', `【私单抢线】${note}`);
  return { ok: true, message: notice, state: next };
}

export function evaluateLiuArcOnQuarterAdvance(
  state: GameState,
  _config: GameConfigBundle,
): { state: GameState; notice: string | null } {
  const arc = ensureLiuArc(state);

  if (arc.stage === 'acquainted') {
    return tryUnlockArcOpportunity<LiuArcState>(state, {
      npcId: LIU_NPC_ID,
      requiredShifts: LIU_REQUIRED_SHIFTS,
      requiredFavor: LIU_REQUIRED_FAVOR,
      opportunityFlag: 'liu_opportunity_unlocked',
      opportunityStage: 'opportunity_ready',
      opportunityNotice:
        '【重要机会】刘站长发来消息：东桥配送片区缺个副站长，邀你定个去向！打开手机或去南风花房回应。',
      opportunityNote: (turn) =>
        `第 ${turn} 季：刘站长看重你的准点率与熟路经验，发出副站长邀约。`,
      getArc: ensureLiuArc,
      setArc: setLiuArc,
    });
  }

  if (arc.stage === 'resolved_deputy') {
    const q = arc.quartersSinceDecision + 1;
    const driving = state.skills.driving ?? 0;
    const delivLevel = getCareerState(state).careers.delivery.level;
    const base = q >= 2 ? 2400 : 1600;
    const commission = base + driving * 200 + delivLevel * 180;
    const hitMilestone = q >= 2 && !arc.followupMilestoneDone;
    const milestoneNote = hitMilestone
      ? `第 ${state.turn} 季：你负责的东桥片区拿下季评第一，基础抽成上调至 ¥2,400+，声望 +4。`
      : null;
    const notice = hitMilestone
      ? `刘站长结清第 ${q} 季抽成 +${formatMoney(commission)}！片区季评升级，后续抽成提高！`
      : `刘站长结清第 ${q} 季片区副站长抽成 +${formatMoney(commission)}。`;
    let next: GameState = {
      ...state,
      cash: state.cash + commission,
      stats: {
        ...state.stats,
        reputation: hitMilestone
          ? clamp(state.stats.reputation + 4, -100, 100)
          : state.stats.reputation,
      },
      statsSummary: {
        ...state.statsSummary,
        totalEarned: state.statsSummary.totalEarned + commission,
      },
      liuArc: {
        ...arc,
        quartersSinceDecision: q,
        totalCommissionsEarned: arc.totalCommissionsEarned + commission,
        followupMilestoneDone: arc.followupMilestoneDone || hitMilestone,
        unreadNotice: notice,
        memoryNotes: milestoneNote
          ? pushArcMemory(arc.memoryNotes, milestoneNote)
          : arc.memoryNotes,
      },
    };
    next = appendArcLog(next, 'income', `【副站抽成】${notice}`);
    return { state: next, notice };
  }

  if (arc.stage === 'resolved_freelance') {
    const q = arc.quartersSinceDecision + 1;
    if (q === 1 && !arc.followupMilestoneDone) {
      const referralBonus = 1100;
      const notice = `刘站长给你派了批高峰加急散单补贴 +${formatMoney(referralBonus)}，声望 +2！`;
      const note = `第 ${state.turn} 季：自由骑手首季获刘站长照应高峰急单，额外进账 ¥1,100。`;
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
        liuArc: {
          ...arc,
          quartersSinceDecision: q,
          totalCommissionsEarned: arc.totalCommissionsEarned + referralBonus,
          followupMilestoneDone: true,
          unreadNotice: notice,
          memoryNotes: pushArcMemory(arc.memoryNotes, note),
        },
      };
      next = appendArcLog(next, 'income', `【高峰补贴】${notice}`);
      return { state: next, notice };
    }
    return {
      state: {
        ...state,
        liuArc: { ...arc, quartersSinceDecision: q },
      },
      notice: null,
    };
  }

  if (arc.stage === 'resolved_poach_route') {
    const q = arc.quartersSinceDecision + 1;
    const applyPenalty = q <= LIU_CRACKDOWN_QUARTERS;
    const penalty = applyPenalty ? 800 : 0;
    const hitMilestone = q === LIU_CRACKDOWN_QUARTERS && !arc.followupMilestoneDone;
    const notice = applyPenalty
      ? hitMilestone
        ? `末季站点联合清查罚损 -${formatMoney(penalty)}，查风暂缓，但平台永久封杀不变。`
        : `私单抢线遭站点抽检罚损 -${formatMoney(penalty)}（热度 +5、压力 +4）。`
      : null;
    const note = hitMilestone
      ? `第 ${state.turn} 季：熬过两季站点清查，私单群稳住了客源，但再也回不去正规站点。`
      : applyPenalty
        ? `第 ${state.turn} 季：私单被站点投诉抽检，损失 ¥800。`
        : null;
    let next: GameState = {
      ...state,
      cash: state.cash - penalty,
      stats: {
        ...state.stats,
        heat: applyPenalty ? clamp(state.stats.heat + 5, 0, 100) : state.stats.heat,
      },
      liuArc: {
        ...arc,
        quartersSinceDecision: q,
        crackdownPenaltyCount: arc.crackdownPenaltyCount + (applyPenalty ? 1 : 0),
        followupMilestoneDone: arc.followupMilestoneDone || hitMilestone,
        unreadNotice: notice ?? arc.unreadNotice,
        memoryNotes: note ? pushArcMemory(arc.memoryNotes, note) : arc.memoryNotes,
      },
    };
    if (applyPenalty) {
      next = applyStressDelta(next, _config, 4);
      next = appendArcLog(next, 'risk', `【清查代价】${notice}`);
    }
    return { state: next, notice };
  }

  return { state, notice: null };
}

export function clearLiuUnreadNotice(state: GameState): GameState {
  return clearArcUnreadNotice(state, getRawLiuArc, setLiuArc);
}

export function getLiuArcOverview(
  state: GameState,
  _config: GameConfigBundle,
): LiuArcOverview {
  const arc = ensureLiuArc(state);
  const fav = getNpcFavorability(state, LIU_NPC_ID);
  const mods = getLiuShopModifiers(state);

  const stageMeta: Record<LiuArcStage, { stageLabel: string; npcStatusLabel: string }> = {
    unmet: { stageLabel: '尚未结识', npcStatusLabel: '未建联' },
    acquainted: { stageLabel: '跑熟路线中', npcStatusLabel: '站点熟人' },
    opportunity_ready: { stageLabel: '邀约待抉择', npcStatusLabel: '邀你入伙' },
    resolved_deputy: { stageLabel: '片区副站长', npcStatusLabel: '副站长' },
    resolved_freelance: { stageLabel: '自由挂靠', npcStatusLabel: '金牌外援' },
    resolved_poach_route: { stageLabel: '私单抢线', npcStatusLabel: '已封杀' },
  };

  let unlockHint = '';
  if (arc.stage === 'unmet') {
    unlockHint = '在东桥街跑腿或零工（花房/咖啡/青禾）完成 1 次即可结识刘站长。';
  } else if (arc.stage === 'acquainted') {
    unlockHint = `推进至下季并满足：工作 ${arc.workShiftsCount}/${LIU_REQUIRED_SHIFTS} 次、好感 ${fav}/${LIU_REQUIRED_FAVOR}（可送礼或去南风花房跟车熟路）。`;
  } else if (arc.stage === 'opportunity_ready') {
    unlockHint = '请在下方或南风花房回应刘站长的片区副站长邀约（3 种不可逆分支）。';
  } else if (arc.stage === 'resolved_deputy') {
    unlockHint = `任副站长第 ${arc.quartersSinceDecision} 季 · 累计抽成 ${formatMoney(arc.totalCommissionsEarned)}`;
  } else if (arc.stage === 'resolved_freelance') {
    unlockHint = `自由挂靠第 ${arc.quartersSinceDecision} 季 · 累计补贴 ${formatMoney(arc.totalCommissionsEarned)}`;
  } else {
    const left = Math.max(0, LIU_CRACKDOWN_QUARTERS - arc.quartersSinceDecision);
    unlockHint =
      left > 0
        ? `私单抢线第 ${arc.quartersSinceDecision} 季 · 站点清查还剩 ${left} 季`
        : '已熬过清查期，独立运营私单群（正规站点永久封杀）';
  }

  const activeEffects: string[] = [];
  if (arc.stage === 'resolved_deputy') {
    activeEffects.push(
      arc.quartersSinceDecision >= 2 ? '每季抽成 ¥2,400+' : '每季抽成 ¥1,600+',
      '副站高优调度 +35%',
      '山茶咖啡外带 +20%',
      '站内快充休整间',
    );
  } else if (arc.stage === 'resolved_freelance') {
    activeEffects.push('跑腿急送 +20%', '青禾补给 85折', '请教派单半价', '高峰时段预测');
  } else if (arc.stage === 'resolved_poach_route') {
    activeEffects.push('正规跑腿永久封杀', '刘站长拉黑', '解锁私单急送 1.45×');
    if (arc.quartersSinceDecision < LIU_CRACKDOWN_QUARTERS) {
      activeEffects.push('站点清查罚损期');
    }
  }

  const base = buildNpcArcOverview(state, {
    npcId: LIU_NPC_ID,
    npcTitle: '刘站长 · 外卖站点站长',
    arc,
    stage: arc.stage,
    stageMeta,
    requiredShifts: LIU_REQUIRED_SHIFTS,
    requiredFavor: LIU_REQUIRED_FAVOR,
    unlockHint,
    totalEarned: arc.totalCommissionsEarned,
    penaltyCount: arc.crackdownPenaltyCount,
    blocked: mods.liuBlocked,
    activeEffects,
  });

  return {
    ...base,
    totalCommissionsEarned: arc.totalCommissionsEarned,
    crackdownPenaltyCount: arc.crackdownPenaltyCount,
    liuBlocked: mods.liuBlocked,
  };
}
