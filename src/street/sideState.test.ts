import { describe, it, expect } from 'vitest';
import { destination, travel, shops, fare, lines, stepSide } from './sideState';
import type { GameState } from '../types/game';
import { journal, visitShop } from '../engine/streetJournal';
import { DONGQIAO_SHOP_PROFILES } from '../engine/streetSession';
const start = {
  phase: 'action',
  cash: 100,
  turn: 1,
  stats: { stress: 1, stamina: 88 },
  clockMinutes: 510,
} as GameState;
const cafe = 'camellia_cafe';
const unlocked = visitShop(start, cafe);
describe('side street', () => {
  it('clamps horizontal steps and stops at both sets of limits', () => {
    for (const d of [-1, 1]) {
      expect(stepSide(0, d, 1, false)).toBe(19 * d);
      expect(stepSide(2160 * d, d, 0.05, false)).toBe(2160 * d);
      expect(stepSide(480 * d, d, 0.05, true)).toBe(480 * d);
    }
    expect(stepSide(44, 0, 0.05, true)).toBe(44);
  });
  it('keeps movement independent of refresh rate', () => {
    for (const fps of [20, 30, 60, 120]) {
      let x = 0;
      for (let n = 0; n < fps; n++) x = stepSide(x, 1, 1 / fps, false);
      expect(x).toBeCloseTo(380);
    }
  });
  it('only enables the five existing locations after a visit', () => {
    expect(shops).toHaveLength(5);
    for (const site of shops) {
      expect(destination(start, site.id)).toBe('未到访');
      expect(travel(start, site.id)).toBe(start);
      expect(destination(visitShop(start, site.id), site.id)).toBe('');
    }
  });
  it('charges one fare and reconciles it to the wallet without changing the clock', () => {
    const moved = travel(unlocked, cafe);
    expect(moved.cash).toBe(100 - fare);
    expect(moved.clockMinutes).toBe(510);
    expect(journal(moved).entries).toEqual([{ turn: 1, label: '车费 · 山茶咖啡', amount: -fare }]);
    expect(unlocked.cash).toBe(100);
  });
  it('cannot overdraw or bypass pending choices', () => {
    for (const s of [
      { ...unlocked, cash: fare - 1 },
      { ...unlocked, phase: 'event' as const },
      { ...unlocked, phase: 'ended' as const },
    ])
      expect(travel(s, cafe)).toBe(s);
  });
  it('uses short consecutive lines from each existing shop', () => {
    for (const site of shops) {
      const msg = lines(DONGQIAO_SHOP_PROFILES[site.id].keeperNote);
      expect(msg.length).toBeGreaterThan(1);
      expect(msg.every((l) => l.length <= 22)).toBe(true);
    }
  });
});

import { streetView, trafficX, scaleSide as ruler } from './sideState';
it('keeps the door, vehicles and rider to the 1.7 metre character scale', () => {
  expect(ruler.hero / ruler.door).toBeCloseTo(2 / 3);
  expect(ruler.sedan[0] / ruler.hero).toBeCloseTo(2.706);
  expect(ruler.van[1]).toBeGreaterThan(ruler.hero);
  expect(ruler.bike[1]).toBeLessThan(ruler.hero);
});

it('frames the street and both lanes without cutting tyres at 1440x900', () => {
  expect((1.6 * streetView.height) / 900).toBeGreaterThan(2);
  expect((1.6 * streetView.height) / 900).toBeLessThan(3);
  expect(streetView.lanes[1]).toBeLessThan(streetView.top + streetView.height);
  expect(streetView.lanes[0] - ruler.van[1]).toBeGreaterThan(700);
  for (const lane of [0, 1])
    for (let time = 0; time < 100; time += 2)
      for (const x of [-2160, 0, 2160])
        expect([0, 1, 2, 3, 4].some((i) => Math.abs(trafficX(lane, i, time) - x) < 800)).toBe(true);
});
