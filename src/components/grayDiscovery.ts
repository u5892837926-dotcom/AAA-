import type { GameConfigBundle, GameState, LocationDef } from '../types/game';
import { getLocationOpenStatus } from '../engine/worldClock';
import { routeTerms } from './legalDiscovery';

export function broadcastNotice(state: GameState, config: GameConfigBundle, location: LocationDef) {
  if (location.id !== 'night_market' || state.phase !== 'business' ||
      !getLocationOpenStatus(location, state.clockMinutes).open) return;
  const route = config.routes.find(r => r.id === 'emotional_streamer' && r.category === 'gray');
  if (!route || !location.routeIds.includes(route.id) ||
      state.businesses.some(b => b.routeId === route.id)) return;
  return { route, ...routeTerms(state, config, route) };
}
