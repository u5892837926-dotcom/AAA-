import * as raw from './businessEngine';
import * as district from './districtBusiness';
import { recordChange, totals } from './streetJournal';
import { advanceStreetQuarter } from './streetSession';
import { migrateSaveState } from './storage';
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

describe('district business cash in the street ledger', () => {
  it('balances opening, operations and next-quarter sale across a save/load', () => {
    const initial = start();
    const opened = district.startBusinessRoute(initial, config, 'stall_snack').state;
    expect(opened.cash).toBe(initial.cash - 1500);
    expect(opened.streetJournal?.entries.map(e => e.amount)).toEqual([-1500]);
    const restored = migrateSaveState(JSON.parse(JSON.stringify(opened)), config);
    const settled = advanceStreetQuarter(restored, config).state;
    const q = settled.lastQuarterSummary!;
    const entries = settled.streetJournal!.entries.filter(e => e.turn === initial.turn);
    expect(entries.filter(e => e.label === '产业营收').map(e => e.amount)).toEqual([q.revenue]);
    expect(totals(entries).income - totals(entries).expense).toBe(settled.cash - initial.cash);

    const next = { ...settled, turn: initial.turn + 1, phase: 'business' as const };
    const biz = next.businesses[0];
    const sold = district.liquidateBusiness(next, biz.instanceId).state;
    const payout = Math.round(biz.valuation * 0.65);
    expect(sold.cash).toBe(next.cash + payout);
    expect(sold.streetJournal!.opening.cash).toBe(next.cash);
    expect(sold.streetJournal!.entries.filter(e => e.turn === next.turn).map(e => e.amount)).toEqual([payout]);
    expect(district.liquidateBusiness(sold, biz.instanceId).state).toBe(sold);
  });

  it('preserves earlier wages and records repeated equal fees separately', () => {
    const s = start();
    const paid = recordChange(s, { ...s, cash: s.cash + 2400 }, '吧台打零工');
    const a = district.startBusinessRoute(paid, config, 'stall_snack').state;
    const b = district.startBusinessRoute(a, config, 'stall_snack').state;
    expect(b.streetJournal?.entries.map(e => e.amount)).toEqual([-1500, -1500, 2400]);
    expect(b.cash).toBe(s.cash - 600);
    expect(b.routeLedger).toEqual(s.routeLedger);
    expect(paid.streetJournal?.entries).toHaveLength(1);
  });

  it('no entries on failure, preview or zero cost', () => {
    const s = { ...start(), cash: 0 };
    const before = structuredClone(s);
    expect(district.startBusinessRoute(s, config, 'stall_snack').ok).toBe(false);
    expect(district.startBusinessRoute(s, config, 'part_time_job').state.streetJournal).toEqual(s.streetJournal);
    expect(s).toEqual(before);
  });

  it('posts the exact live quotes without changing engine results or charging a preview', () => {
    const opened = start('stall_snack');
    const s = { ...opened, cash: 100000, skills: { ...opened.skills, cooking: 2 } };
    const biz = s.businesses[0];
    const id = biz.instanceId;
    const target = config.routes.find(r => r.id === 'snack_shop')!;
    const before = structuredClone(s);
    raw.upgradeQuote(s, biz, target); // dismiss the quote without accepting
    expect(s).toEqual(before);
    for (const [actual, original] of [
      [district.openBusinessBranch(s, config, id), raw.openBusinessBranch(s, config, id)],
      [district.acquireCompetitor(s, config, id), raw.acquireCompetitor(s, config, id)],
      [district.hireBusinessStaff(s, config, id, 'normal', createRng(9)),
       raw.hireBusinessStaff(s, config, id, 'normal', createRng(9))],
      [district.upgradeBusinessRoute(s, config, id, target.id),
       raw.upgradeBusinessRoute(s, config, id, target.id)],
      [district.liquidateBusiness(s, id), raw.liquidateBusiness(s, id)],
      [district.startBusinessRoute(s, config, 'stall_snack'), raw.startBusinessRoute(s, config, 'stall_snack')],
    ]) {
      expect(actual.ok, actual.message).toBe(true);
      expect(actual.state.streetJournal?.entries.map(e => e.amount)).toEqual([original.state.cash - s.cash]);
      // appendLog assigns a fresh random presentation id on each invocation.
      const comparable = (state: GameState) => ({
        ...state, streetJournal: undefined, logs: state.logs.map(log => ({ ...log, id: undefined })),
      });
      expect(comparable(actual.state)).toEqual(comparable(original.state));
    }
  });
});
