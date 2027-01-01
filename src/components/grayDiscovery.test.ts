import { broadcastNotice } from './grayDiscovery';
import fs from 'node:fs';
import path from 'node:path';
import { expect, it } from 'vitest';
import { canStartRoute, startBusinessRoute } from '../engine/businessEngine';
import { createNewGame } from '../engine/gameLoop';
import type { GameConfigBundle } from '../types/game';
import { starterNotice } from './legalDiscovery';

const read = (key: string) => JSON.parse(fs.readFileSync(path.join('public/data', key + '.json'), 'utf8'));
const config: GameConfigBundle = {
  origins: read('origins'), talents: read('talents'), skills: read('skills'), routes: read('routes'),
  trends: read('trends'), npcs: read('npcs'), events: read('events'), endings: read('endings'),
  locations: read('locations'), parttime: read('parttime'), stress: read('stress'),
  items: read('items'), careers: read('careers'),
};
const fresh = (origin = 'urban_village_youth') => createNewGame(config, origin, [], 'normal', 1024);
const market = config.locations.find(l => l.id === 'night_market')!;
it('lets all origins inspect the notice without enrolling and preserves the legal job', () => {
  const office = config.locations.find(l => l.id === 'cbd_office')!;
  for (const origin of config.origins) {
    const s = fresh(origin.id);
    const before = JSON.stringify(s);
    const card = broadcastNotice(s, config, market)!;
    expect(card.ready).toBe(canStartRoute(s, card.route, config).ok);
    expect(starterNotice(s, config, office)?.ready).toBe(true);
    expect(JSON.stringify(s)).toBe(before);
  }
});
it('shows simultaneous gaps and lets the existing engine charge the exact threshold', () => {
  const s = fresh();
  const card = broadcastNotice(s, config, market)!;
  expect(card.reason).toContain('资金还差');
  expect(card.reason).toContain('Lv.');
  const ready = { ...s, cash: card.route.entryCost, skills: { ...s.skills, eloquence: 2, disguise: 2 } };
  expect(broadcastNotice(ready, config, market)?.ready).toBe(true);
  const result = startBusinessRoute(ready, config, card.route.id);
  expect(result.ok).toBe(true);
  expect(result.state.cash).toBe(0);
  expect(broadcastNotice(result.state, config, market)).toBeUndefined();
});
it('does not advertise outside the market, without a listing, or during events', () => {
  const s = fresh();
  expect(broadcastNotice(s, config, config.locations.find(l => l.id === 'urban_village')!)).toBeUndefined();
  expect(broadcastNotice(s, config, { ...market, routeIds: [] })).toBeUndefined();
  expect(broadcastNotice({ ...s, phase: 'event' }, config, market)).toBeUndefined();
});
