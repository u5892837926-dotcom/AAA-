import type { GameState, StreetRecord, StreetJournal } from '../types/game';
import { getNpcFavorability } from './npcEngine';
import { WANG_NPC_ID } from './wangArcEngine';
import { LIU_NPC_ID } from './liuArcEngine';
import { CHEN_NPC_ID } from './chenArcEngine';
import { ZHOU_NPC_ID } from './zhouArcEngine';
import { DAYU_NPC_ID } from './dayuArcEngine';
import { FLORIST_NPC_ID } from './floristArcEngine';
import { BOOKS_NPC_ID } from './booksArcEngine';
import { BAKERY_NPC_ID } from './bakeryArcEngine';
import { STORE_NPC_ID } from './storeArcEngine';
import { FRUIT_NPC_ID } from './fruitArcEngine';
export const arcIds = [WANG_NPC_ID, LIU_NPC_ID, CHEN_NPC_ID, ZHOU_NPC_ID, DAYU_NPC_ID, FLORIST_NPC_ID, BOOKS_NPC_ID, BAKERY_NPC_ID, STORE_NPC_ID, FRUIT_NPC_ID];

function account(s: GameState) {
  return {
    turn: s.turn,
    cash: s.cash,
    stamina: s.stats.stamina,
    stress: s.stats.stress,
    favor: Object.fromEntries(
      [...arcIds, ...Object.keys(s.npcFavorability ?? {})].map((id) => [id, getNpcFavorability(s, id)]),
    ),
  };
}

// Old shared saves may have an unread arc notice but no inbox or opening balance.
export function journal(s: GameState): StreetJournal {
  const j = s.streetJournal;
  const letters = [...(j?.letters ?? [])];
  for (const [id, a] of [
    [WANG_NPC_ID, s.wangArc],
    [LIU_NPC_ID, s.liuArc],
    [CHEN_NPC_ID, s.chenArc],
    [ZHOU_NPC_ID, s.zhouArc],
    [DAYU_NPC_ID, s.dayuArc],
    [FLORIST_NPC_ID, s.floristArc],
    [BOOKS_NPC_ID, s.booksArc],
    [BAKERY_NPC_ID, s.bakeryArc],
    [STORE_NPC_ID, s.storeArc],
    [FRUIT_NPC_ID, s.fruitArc],
  ] as const) {
    const text = a?.unreadNotice;
    if (text && !letters.some((m) => !m.read && m.from === id && m.text === text))
      letters.unshift({
        from: id,
        text,
        turn: s.turn,
        read: false,
        invitation: a.stage === 'opportunity_ready',
      });
  }
  if (j && j.opening.turn === s.turn) return { ...j, letters };
  return { opening: account(s), entries: j?.entries ?? [], letters, visited: j?.visited ?? [] };
}
export function visitShop(s: GameState, id: string) {
  const j = journal(s);
  return j.visited.includes(id) ? s : { ...s, streetJournal: { ...j, visited: [...j.visited, id] } };
}

export function readThread(s: GameState, id: string): GameState {
  const j = journal(s);
  const next = {
    ...s,
    streetJournal: { ...j, letters: j.letters.map((m) => (m.from === id ? { ...m, read: true } : m)) },
  };
  if (id === WANG_NPC_ID && s.wangArc) return { ...next, wangArc: { ...s.wangArc, unreadNotice: null } };
  if (id === LIU_NPC_ID && s.liuArc) return { ...next, liuArc: { ...s.liuArc, unreadNotice: null } };
  if (id === CHEN_NPC_ID && s.chenArc) return { ...next, chenArc: { ...s.chenArc, unreadNotice: null } };
  if (id === ZHOU_NPC_ID && s.zhouArc) return { ...next, zhouArc: { ...s.zhouArc, unreadNotice: null } };
  if (id === DAYU_NPC_ID && s.dayuArc) return { ...next, dayuArc: { ...s.dayuArc, unreadNotice: null } };
  if (id === FLORIST_NPC_ID && s.floristArc) return { ...next, floristArc: { ...s.floristArc, unreadNotice: null } };
  if (id === BOOKS_NPC_ID && s.booksArc) return { ...next, booksArc: { ...s.booksArc, unreadNotice: null } };
  if (id === BAKERY_NPC_ID && s.bakeryArc) return { ...next, bakeryArc: { ...s.bakeryArc, unreadNotice: null } };
  if (id === STORE_NPC_ID && s.storeArc) return { ...next, storeArc: { ...s.storeArc, unreadNotice: null } };
  if (id === FRUIT_NPC_ID && s.fruitArc) return { ...next, fruitArc: { ...s.fruitArc, unreadNotice: null } };
  return next;
}

export const replies = {
  positive: '好呀，谢谢你惦记我。',
  negative: '最近不太方便，改天再聊吧。',
  absurd: '收到，正在把好运打包寄给你。',
};
export function replyToLetter(s: GameState, id: string, tone: keyof typeof replies): GameState {
  const j = journal(s);
  const m = j.letters.find((l) => l.from === id);
  if (!m || m.reply || m.invitation) return s;
  return readThread(
    {
      ...s,
      streetJournal: {
        ...j,
        letters: j.letters.map((l) => (l === m ? { ...l, reply: replies[tone] } : l)),
      },
    },
    id,
  );
}

export function recordChange(
  prev: GameState,
  next: GameState,
  label: string,
  items: StreetRecord[] = [],
): GameState {
  const j = journal(prev);
  const entries = items.filter((r) => r.amount);
  const rest = next.cash - prev.cash - entries.reduce((t, e) => t + e.amount, 0);
  if (rest) entries.push({ turn: prev.turn, label, amount: rest });
  const letters = j.letters.map((m) => {
    if (!m.invitation || m.reply) return m;
    const a =
      m.from === WANG_NPC_ID
        ? next.wangArc
        : m.from === LIU_NPC_ID
          ? next.liuArc
          : m.from === CHEN_NPC_ID
            ? next.chenArc
            : m.from === ZHOU_NPC_ID
              ? next.zhouArc
              : m.from === FLORIST_NPC_ID
                ? next.floristArc
                : m.from === BOOKS_NPC_ID
                  ? next.booksArc
                  : m.from === BAKERY_NPC_ID
                    ? next.bakeryArc
                    : m.from === STORE_NPC_ID
                      ? next.storeArc
                      : m.from === FRUIT_NPC_ID
                        ? next.fruitArc
                        : next.dayuArc;
    return a?.branch ? { ...m, read: true, reply: label } : m;
  });
  const collected = journal({
    ...next,
    streetJournal: { ...j, letters, entries: [...entries.reverse(), ...j.entries] },
  });
  return { ...next, streetJournal: collected };
}

export function totals(entries: StreetRecord[]) {
  return entries.reduce(
    (a, r) => ({
      income: a.income + Math.max(0, r.amount),
      expense: a.expense + Math.max(0, -r.amount),
      dividend: a.dividend + (r.dividend ? Math.max(0, r.amount) : 0),
    }),
    { income: 0, expense: 0, dividend: 0 },
  );
}

export function finishReport(
  prev: GameState,
  next: GameState,
  updates: string[],
  event = prev.lastResolvedEvent,
): GameState {
  const opening = journal(prev).opening;
  const j = journal(next);
  return {
    ...next,
    streetJournal: {
      ...j,
      opening: account(next),
      report: {
        opening,
        event: event?.title ?? '本季回顾',
        decision: event?.choiceLabel ?? '',
        outcome: event?.summary ?? '本季没有额外事件。',
        updates,
      },
    },
  };
}
export function acknowledgeReport(s: GameState): GameState {
  if (!s.streetJournal?.report) return s;
  return { ...s, streetJournal: { ...s.streetJournal, report: undefined } };
}
