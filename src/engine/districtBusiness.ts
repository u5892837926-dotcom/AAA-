import type { GameState } from '../types/game';
import * as engine from './businessEngine';
import { journal } from './streetJournal';

// Only direct district actions. Story actions already account for the entire
// choice on the street, including any businesses opened inside that choice.
function withReceipt<Args extends unknown[]>(
  action: (state: GameState, ...args: Args) => engine.ActionResult,
  label: string,
) {
  return (state: GameState, ...args: Args): engine.ActionResult => {
    const result = action(state, ...args);
    const amount = result.state.cash - state.cash;
    if (!result.ok || !amount) return result;

    // Capture the opening balance before payment. Do not resolve invitations
    // or count this transfer as operating revenue.
    const book = journal(state);
    const entry = { turn: state.turn, label, amount };
    return {
      ...result,
      state: {
        ...result.state,
        streetJournal: { ...book, entries: [entry, ...book.entries] },
      },
    };
  };
}

export const startBusinessRoute = withReceipt(engine.startBusinessRoute, '产业启动费');
export const liquidateBusiness = withReceipt(engine.liquidateBusiness, '产业盘出收入');
export const upgradeBusinessRoute = withReceipt(engine.upgradeBusinessRoute, '产业升级补差');
export const openBusinessBranch = withReceipt(engine.openBusinessBranch, '开设分店');
export const acquireCompetitor = withReceipt(engine.acquireCompetitor, '收购竞品');
export const hireBusinessStaff = withReceipt(engine.hireBusinessStaff, '招聘费用');
export { dismissBusinessStaff } from './businessEngine';
