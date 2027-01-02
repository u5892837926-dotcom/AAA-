import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { startBusinessRoute, upgradeBusinessRoute, upgradeQuote } from '../engine/businessEngine';
import { createNewGame } from '../engine/gameLoop';
import type { GameConfigBundle } from '../types/game';
import { routeTerms, starterNotice } from './legalDiscovery';

const read = (key: string) => JSON.parse(fs.readFileSync(path.join('public/data', key + '.json'), 'utf8'));
const config: GameConfigBundle = {
  origins: read('origins'), talents: read('talents'), skills: read('skills'), routes: read('routes'),
  trends: read('trends'), npcs: read('npcs'), events: read('events'), endings: read('endings'),
  locations: read('locations'), parttime: read('parttime'), stress: read('stress'),
  items: read('items'), careers: read('careers'),
};
const fresh = (origin = 'urban_village_youth') => createNewGame(config, origin, [], 'normal', 1024);
const village = config.locations.find(l => l.id === 'urban_village')!;
const office = config.locations.find(l => l.id === 'cbd_office')!;

describe('legal route discovery', () => {
  it('links the configured job for each origin without paying wages or enrolling on preview', () => {
    for (const origin of config.origins) {
      const state = fresh(origin.id);
      const before = JSON.stringify(state);
      const notice = starterNotice(state, config, office);
      expect(notice?.route.id).toBe('part_time_job');
      expect(notice?.ready).toBe(true);
      expect(JSON.stringify(state)).toBe(before);
      const launch = startBusinessRoute(state, config, notice!.route.id);
      expect(launch.ok).toBe(true);
      expect(launch.state.cash).toBe(state.cash);
      expect(starterNotice(launch.state, config, office)?.route.id).not.toBe('part_time_job');
    }
  });

  it('shows both the shortfall and the skill gate without bypassing either', () => {
    const state = fresh('mcn_reject');
    const notice = starterNotice(state, config, village);
    expect(notice?.ready).toBe(false);
    expect(notice?.reason).toContain('¥500');
    expect(notice?.alternative).toContain(office.name);
    const shop = config.routes.find(r => r.id === 'snack_shop')!;
    const terms = routeTerms(state, config, shop);
    expect(terms.reason).toContain('¥27,000');
    expect(terms.reason).toContain('厨艺');
    expect(startBusinessRoute(state, config, shop.id).ok).toBe(false);
  });

  it('withdraws advice for closed offices, negative cash and non-business phases', () => {
    const state = fresh();
    expect(starterNotice({ ...state, cash: -1 }, config, village)?.alternative).toBeUndefined();
    expect(starterNotice({ ...state, clockMinutes: 1380 }, config, village)?.alternative).toBeUndefined();
    expect(starterNotice({ ...state, clockMinutes: 1380 }, config, office)).toBeUndefined();
    expect(starterNotice({ ...state, phase: 'action' }, config, village)).toBeUndefined();
  });

  it('uses the real stall cost and removes that suggestion after starting', () => {
    const state = fresh();
    const offer = starterNotice(state, config, village)!;
    expect(offer.route.id).toBe('stall_snack');
    expect(offer.ready).toBe(true);
    const launch = startBusinessRoute(state, config, offer.route.id);
    expect(launch.state.cash).toBe(state.cash - offer.route.entryCost);
    expect(starterNotice(launch.state, config, village)).toBeUndefined();
  });
});

describe('legal promotion quote', () => {
  const target = config.routes.find(r => r.id === 'corporate_manager')!;
  const hired = () => startBusinessRoute(fresh(), config, 'part_time_job').state;

  it('shows concurrent gaps without changing the applicant', () => {
    const state = hired();
    const before = JSON.stringify(state);
    const quote = upgradeQuote(state, state.businesses[0], target);
    expect(quote.missing.map(m => m.key)).toContain('management');
    expect(quote.shortfall).toBe(2500);
    expect(JSON.stringify(state)).toBe(before);
  });

  it.each([2500, 20000])('matches actual discounted payment at valuation %i', valuation => {
    const state = hired();
    const biz = state.businesses[0];
    biz.valuation = valuation;
    Object.assign(state.skills, target.skillRequirements);
    const cost = Math.max(2000, Math.round(target.entryCost - valuation * 0.35));
    state.cash = cost - 1;
    expect(upgradeQuote(state, biz, target)).toEqual({ cost, missing: [], shortfall: 1 });
    expect(upgradeBusinessRoute(state, config, biz.instanceId, target.id).ok).toBe(false);
    state.cash++;
    const result = upgradeBusinessRoute(state, config, biz.instanceId, target.id);
    expect(result.ok).toBe(true);
    expect(result.state.cash).toBe(0);
  });
});
