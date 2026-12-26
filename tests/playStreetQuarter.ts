import type { GameConfigBundle, GameState } from '../src/types/game';
import { advanceStreetQuarter } from '../src/engine/streetSession';
import { acknowledgeReport } from '../src/engine/streetJournal';

// Exercise the same two clicks a player makes, with a known event and
// explicit second option so unrelated random penalties don't affect arc tests.
export function playStreetQuarter(state: GameState, config: GameConfigBundle) {
  const queued = {
    ...state,
    chainQueue: [{ eventId: 'evt_landlord_rent_haggle', triggerTurn: state.turn }, ...state.chainQueue],
  };
  const pending = advanceStreetQuarter(queued, config);
  if (pending.state.currentEventId !== 'evt_landlord_rent_haggle') throw Error('Expected rent event');
  const done = advanceStreetQuarter(pending.state, config, 'help_clean');
  if (!done.state.streetJournal?.report) throw Error('Missing report');
  return { ...done, state: acknowledgeReport(done.state) };
}
