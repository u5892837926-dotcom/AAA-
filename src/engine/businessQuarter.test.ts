import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { GameConfigBundle, GameState } from '../types/game';
import { settleBusinessesForQuarter, startBusinessRoute } from './businessEngine';
import { createNewGame } from './gameLoop';
import { createRng } from './rng';

function loadConfig(): GameConfigBundle {
  const dir = path.resolve(process.cwd(), 'public/data');
  const read = (name: string) => JSON.parse(fs.readFileSync(path.join(dir, `${name}.json`), 'utf8'));
  return {
    origins: read('origins'),
    talents: read('talents'),
    skills: read('skills'),
    routes: read('routes'),
    trends: read('trends'),
    npcs: read('npcs'),
    events: read('events'),
    endings: read('endings'),
    locations: read('locations'),
    parttime: read('parttime'),
    stress: read('stress'),
    items: read('items'),
    careers: read('careers'),
    roads: { business: read('roads_business'), living: read('roads_living') },
    interiors: read('interiors'),
    clock: read('clock'),
  };
}

const config = loadConfig();

function start(...routes: string[]) {
  let state = createNewGame(config, 'demolition_heir', [], 1024);
  for (const id of routes) {
    const result = startBusinessRoute(state, config, id);
    if (!result.ok) throw new Error(result.message);
    state = result.state;
  }
  return state;
}

function settle(state: GameState) {
  return settleBusinessesForQuarter(state, config, createRng(state.turn));
}

describe('route operating quarters', () => {
  it('counts one quarter per route while retaining revenue from every instance', () => {
    const first = settle(start('stall_snack', 'part_time_job', 'stall_snack'));
    const [a, job, b] = first.businesses.map((biz) => biz.lastQuarterRevenue);
    expect(Math.min(a, job, b)).toBeGreaterThan(0);
    expect(first.routeLedger?.stall_snack).toMatchObject({ income: a + b, quarters: 1 });
    expect(first.routeLedger?.part_time_job).toMatchObject({ income: job, quarters: 1 });

    const next = settle({ ...first, turn: first.turn + 1 });
    const [c, , d] = next.businesses.map((biz) => biz.lastQuarterRevenue);
    expect(next.routeLedger?.stall_snack).toMatchObject({ income: a + b + c + d, quarters: 2 });
    expect(next.routeLedger?.part_time_job?.quarters).toBe(2);
  });

  it('ignores suspended instances and preserves existing history on a zero-revenue quarter', () => {
    const state = start('stall_snack', 'stall_snack');
    state.businesses[0].suspendedQuarters = 1;
    state.routeLedger = { stall_snack: { quarters: 7, income: 1200 } };
    const first = settle(state);
    const [a, b] = first.businesses;
    expect(a.lastQuarterRevenue).toBe(0);
    expect(b.lastQuarterRevenue).toBeGreaterThan(0);
    expect(first.routeLedger?.stall_snack).toMatchObject({
      income: 1200 + b.lastQuarterRevenue,
      quarters: 8,
    });
    const paused = settle({
      ...first,
      turn: first.turn + 1,
      routeModifiers: [{ routeId: 'stall_snack', quarters: 1, multiplier: 0 }],
    });
    expect(paused.routeLedger).toEqual(first.routeLedger);
  });
});
