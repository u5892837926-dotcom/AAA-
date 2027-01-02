import { expect, it } from 'vitest';
import type { Point2D } from '../engine/roadGraph';
import { stepLocationWalk } from './locationWalk';

const trip = (id = 'cbd_office') => ({
  active: true, targetLoc: { id }, destPoint: [51, 26] as Point2D,
  points: [[31.5, 39.5], [51, 39.5], [51, 26]] as Point2D[],
  elapsedMs: 0, durationMs: 660, totalDist: 33,
});

it('waits through temporary traffic without spending travel distance or skipping the blocked step', () => {
  const walk = trip();
  for (let i = 0; i < 13; i++) {
    expect(stepLocationWalk(walk, 50, () => true)).toBeUndefined();
  }
  expect(walk.active).toBe(true);
  expect(walk.elapsedMs).toBe(0);
  expect(stepLocationWalk(walk, 60, () => false)?.x).toBe(34);
  expect(walk.elapsedMs).toBe(50);
  while (walk.elapsedMs < walk.durationMs) {
    const pos = stepLocationWalk(walk, 50, () => false);
    if (walk.elapsedMs >= walk.durationMs) expect(pos).toMatchObject({ x: 51, y: 26 });
  }
});

it('gives up on persistent blockage and still stops ground clicks immediately', () => {
  const walk = trip();
  for (let i = 0; i < 50; i++) stepLocationWalk(walk, 50, () => true);
  expect(walk).toMatchObject({ active: false, destPoint: null, elapsedMs: 0 });
  const ground = { ...trip(), targetLoc: null };
  stepLocationWalk(ground, 16, () => true);
  expect(ground.active).toBe(false);
});

it('never revives a cancelled walk or transfers its delay to a new click', () => {
  const old = trip();
  stepLocationWalk(old, 10, () => true);
  old.active = false;
  expect(stepLocationWalk(old, 20, () => false)).toBeUndefined();
  const next = trip('hospital');
  stepLocationWalk(next, 20, () => false);
  expect(next.elapsedMs).toBe(20);
  expect(old.elapsedMs).toBe(0);
});
