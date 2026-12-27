import type { GameState } from '../types/game';
import { getAgeAndQuarter } from './formatters';
import { getNpcFavorability } from './npcEngine';
import { hasRouteHistory } from './routeLedger';

/**
 * black_tech_ops 非法路线专属规则：
 * - 老周交汇：热度达到 85 时的巷口约谈 / 强制打开收手窗口 / 敌对阈值下调；
 * - 结局文本辅助。
 * 老周好感读 npcFavorability['district_cop']（默认 20，低 0–29 / 中 30–69 / 高 70–100）。
 * 老周线（zhouArcEngine）落地后写入 zhouArc.branch（a/b/c/d）、zhouArc.stage==='retired'，
 * 或等价 flags：zhou_branch_a/b/c/d、zhou_retired、zhou_node4_reminder。
 */
export const BLACK_TECH_ROUTE_ID = 'black_tech_ops';
export const BLACK_TECH_UPGRADE_ID = 'scam_syndicate';
export const ZHOU_NPC_ID = 'district_cop';

export const BLACK_TECH_FLAGS = {
  exit: 'black_tech_exit',
  lastOrder: 'black_tech_last_order',
  cleanOnce: 'black_tech_clean_once',
  studio: 'legit_outsourcing_studio',
  zhouTalked: 'zhou_heat85_talked',
} as const;

export const BLACK_TECH_EVENT_IDS = {
  wind: 'evt_black_tech_wind',
  reminder: 'evt_black_tech_reminder',
  exitWindow: 'evt_black_tech_exit_window',
} as const;

export const BLACK_TECH_ENDING_IDS = {
  caught: 'ending_black_tech_caught',
  walkAway: 'ending_black_tech_walk_away',
  trapped: 'ending_black_tech_trapped',
} as const;

export type ZhouBranch = 'a' | 'b' | 'c' | 'd';

export const ZHOU_TALK_LINES = {
  /** 老周好感 ≥ 60 且未退休时的巷口约谈 */
  warm: '东桥街就这么大，我不想哪天来敲你的门。',
  /** 好感 ≤ 29 或老周线选过对抗（D） */
  hostile: '先把话说清楚。这回我按规矩来。',
} as const;

export function getZhouFavor(state: GameState): number {
  return getNpcFavorability(state, ZHOU_NPC_ID);
}

export function getZhouBranch(state: GameState): ZhouBranch | undefined {
  const arc = (state as GameState & { zhouArc?: { branch?: string; stage?: string } }).zhouArc;
  const raw = arc?.branch ?? state.flags.find((f) => f.startsWith('zhou_branch_'))?.slice('zhou_branch_'.length);
  return raw === 'a' || raw === 'b' || raw === 'c' || raw === 'd' ? raw : undefined;
}

export function isZhouRetired(state: GameState): boolean {
  const arc = (state as GameState & { zhouArc?: { stage?: string } }).zhouArc;
  return (arc?.stage as string | undefined) === 'retired' || state.flags.includes('zhou_retired');
}

/** 老周线节点 4「一句提醒」是否已触发（熟人提醒预警节点用）。 */
export function isZhouReminderDone(state: GameState): boolean {
  const arc = (state as GameState & { zhouArc?: { followupMilestoneDone?: boolean } }).zhouArc;
  return !!arc?.followupMilestoneDone || state.flags.includes('zhou_node4_reminder');
}

/** 老周在关键时刻会说哪一句：好感 ≤ 29 或选过对抗（D）换成硬话。 */
export function zhouTalkLine(state: GameState): string {
  const hostile = getZhouFavor(state) <= 29 || getZhouBranch(state) === 'd';
  return hostile ? ZHOU_TALK_LINES.hostile : ZHOU_TALK_LINES.warm;
}

function log(state: GameState, kind: 'info' | 'risk' | 'event' | 'ending', text: string): GameState {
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

export interface ZhouInterventionResult {
  state: GameState;
  intervened: boolean;
}

/**
 * 老周交汇规则（在季度结算后、结局判定前调用）：
 * 1. 老周好感 ≥ 60 且尚未退休（未走完节点 6 交棒）、且尚未约谈过时，第一次热度达到 85
 *    不直接触发东窗事发，改为巷口约谈：热度 -15、老周好感 -5，并强制打开「收手窗口」。
 * 2. 老周线选 B（睁一只眼）只抵一次：已约谈过后再达到 85 不再干预，直接走东窗事发。
 * 3. 老周好感 ≤ 29 或老周线选 D（对抗）：不干预（东窗事发阈值由结局条件降到热度 80，收手窗口不再出现）。
 */
export function applyBlackTechZhouIntervention(state: GameState): ZhouInterventionResult {
  if (!hasRouteHistory(state, BLACK_TECH_ROUTE_ID)) return { state, intervened: false };
  if (state.stats.heat < 85) return { state, intervened: false };
  const favor = getZhouFavor(state);
  const branch = getZhouBranch(state);
  if (favor <= 29 || branch === 'd') return { state, intervened: false };
  if (state.flags.includes(BLACK_TECH_FLAGS.zhouTalked)) return { state, intervened: false };
  if (favor < 60 || isZhouRetired(state)) return { state, intervened: false };

  const nextFavor = Math.max(0, Math.min(100, favor - 5));
  const flags = state.flags.includes(BLACK_TECH_FLAGS.zhouTalked)
    ? state.flags
    : [...state.flags, BLACK_TECH_FLAGS.zhouTalked];
  const chainQueue = [...state.chainQueue];
  const windowSeen = state.eventHistory[BLACK_TECH_EVENT_IDS.exitWindow] !== undefined;
  const windowQueued = chainQueue.some((c) => c.eventId === BLACK_TECH_EVENT_IDS.exitWindow);
  if (!windowSeen && !windowQueued) {
    chainQueue.push({
      eventId: BLACK_TECH_EVENT_IDS.exitWindow,
      triggerTurn: state.turn,
      sourceEventId: 'zhou_heat85_talk',
    });
  }
  let next: GameState = {
    ...state,
    stats: { ...state.stats, heat: Math.max(0, Math.min(100, state.stats.heat - 15)) },
    npcFavorability: { ...(state.npcFavorability ?? {}), [ZHOU_NPC_ID]: nextFavor },
    flags,
    chainQueue,
  };
  next = log(
    next,
    'risk',
    `【巷口约谈】老周把茶杯盖轻轻扣上：「${ZHOU_TALK_LINES.warm}」（热度 -15 · 老周好感 -5 · 收手窗口已打开）`,
  );
  return { state: next, intervened: true };
}

/** 东窗事发结局触发时，若老周已彻底站到对立面，补一句硬话进日志。 */
export function blackTechEndingNote(state: GameState, endingId: string): string | null {
  if (endingId !== BLACK_TECH_ENDING_IDS.caught) return null;
  const favor = getZhouFavor(state);
  const hostile = favor <= 29 || getZhouBranch(state) === 'd';
  if (!hostile) return null;
  return `【东窗事发】老周把茶杯盖轻轻扣上：「${ZHOU_TALK_LINES.hostile}」`;
}
