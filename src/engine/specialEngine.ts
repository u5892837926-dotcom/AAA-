import type { GameConfigBundle, GameState } from '../types/game';
import { clamp, formatMoney, getAgeAndQuarter } from './formatters';
import type { ActionResult } from './businessEngine';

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
    ].slice(0, 120),
  };
}

export function launderFundsToLegalBusiness(
  state: GameState,
  config: GameConfigBundle,
  targetInstanceId: string,
  grossAmount: number,
): ActionResult {
  if (state.phase !== 'business') {
    return { ok: false, message: '仅可在经营阶段操作洗白上岸', state };
  }
  if (grossAmount < 10000) {
    return { ok: false, message: '洗白注资单次最低 ¥10,000', state };
  }
  if (state.cash < grossAmount) {
    return { ok: false, message: '可用现金不足', state };
  }

  const idx = state.businesses.findIndex((b) => b.instanceId === targetInstanceId);
  if (idx === -1) return { ok: false, message: '目标合法产业不存在', state };
  const biz = state.businesses[idx];
  const route = config.routes.find((r) => r.id === biz.routeId);
  if (!route || route.category !== 'legal' || !route.isWashFriendly) {
    return { ok: false, message: '请选择高合规度/可承载注资的合法产业作为掩护主体', state };
  }

  const feeRate = Math.max(0.08, 0.22 - state.skills.finance * 0.015);
  const netIntoBiz = Math.round(grossAmount * (1 - feeRate));
  const heatReduction = Math.min(35, Math.max(8, Math.round(grossAmount / 12000) * 3));

  const businesses = [...state.businesses];
  businesses[idx] = {
    ...biz,
    valuation: biz.valuation + Math.round(netIntoBiz * 0.8),
    launderedAmount: biz.launderedAmount + netIntoBiz,
  };

  const flags = state.flags.includes('has_washed_money')
    ? state.flags
    : [...state.flags, 'has_washed_money'];

  let next: GameState = {
    ...state,
    cash: state.cash - grossAmount,
    businesses,
    flags,
    stats: {
      ...state.stats,
      heat: clamp(state.stats.heat - heatReduction, 0, 100),
      reputation: clamp(state.stats.reputation + 3, -100, 100),
    },
  };
  next = appendLog(
    next,
    'info',
    `洗白上岸：将 ${formatMoney(grossAmount)} 合法注资进「${biz.name}」（净留存估值 +${formatMoney(Math.round(netIntoBiz * 0.8))}），热度大幅缓降。`,
  );
  return { ok: true, message: '洗白注资完成，合规护城河提升', state: next };
}

export function recruitScapegoat(state: GameState): ActionResult {
  const cost = 25000;
  if (state.cash < cost) {
    return { ok: false, message: `安顿顶罪小弟需准备安家费 ${formatMoney(cost)}`, state };
  }
  const flags = state.flags.includes('has_scapegoat')
    ? state.flags
    : [...state.flags, 'has_scapegoat'];

  let next: GameState = {
    ...state,
    cash: state.cash - cost,
    scapegoats: state.scapegoats + 1,
    flags,
  };
  next = appendLog(next, 'risk', `暗中安排了 1 名“代持签字小弟”（花费 ${formatMoney(cost)}）。`);
  return { ok: true, message: `已储备顶罪小弟（当前 ${next.scapegoats} 名）`, state: next };
}

export function buildUmbrellaProtection(state: GameState): ActionResult {
  if (state.umbrellaLevel >= 3) {
    return { ok: false, message: '保护伞层级已达最高（3 级）', state };
  }
  if (state.stats.reputation < 10 && state.skills.negotiation < 3) {
    return { ok: false, message: '门槛不足：需声望达小有名气或谈判 Lv.3', state };
  }
  const cost = (state.umbrellaLevel + 1) * 65000;
  if (state.cash < cost) {
    return { ok: false, message: `打点高层关系需 ${formatMoney(cost)}`, state };
  }
  const flags = state.flags.includes('has_umbrella')
    ? state.flags
    : [...state.flags, 'has_umbrella'];

  let next: GameState = {
    ...state,
    cash: state.cash - cost,
    umbrellaLevel: state.umbrellaLevel + 1,
    flags,
    stats: {
      ...state.stats,
      heat: clamp(state.stats.heat - 15, 0, 100),
    },
  };
  next = appendLog(
    next,
    'info',
    `打通关键保护伞至 Lv.${next.umbrellaLevel}（花费 ${formatMoney(cost)}），调查压力显著下降。`,
  );
  return { ok: true, message: `保护伞提升至 Lv.${next.umbrellaLevel}`, state: next };
}

export function triggerRunAwayOverseas(state: GameState): ActionResult {
  if (state.cash < 300000) {
    return { ok: false, message: '跑路海外至少需要携带 ¥300,000 流动现金', state };
  }
  if (state.stats.heat < 45) {
    return { ok: false, message: '风声还没到非跑不可的地步（警方盯梢前可不必弃产逃亡）', state };
  }
  const flags = state.flags.includes('ended_fled_overseas')
    ? state.flags
    : [...state.flags, 'ended_fled_overseas'];

  let next: GameState = {
    ...state,
    flags,
    phase: 'ended',
    endingId: 'ending_fled_overseas',
  };
  next = appendLog(next, 'ending', '你提前买好夜航机票并转移现金，在风暴收网前跑路海外！');
  return { ok: true, message: '已触发跑路海外结局', state: next };
}
