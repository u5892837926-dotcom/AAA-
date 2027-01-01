import { expect, it } from 'vitest';
import interiors from '../../../public/data/interiors.json';
import { advanceWalk, clearance, laneFor, laneOffset, lanes } from './ambientWalk';

it.each(Object.entries(lanes))('%s lane stays clear over a full cycle', (id, lane) => {
  const room = interiors.find(r => r.id === id)!;
  const before = JSON.stringify(room);
  const cycle = 2 * (lane.travel + lane.dwell);
  let previous = lane.right as number;
  for (let i = 0; i <= 1000; i++) {
    const p = laneOffset(lane, cycle * i / 1000);
    expect(Math.abs(p.x - previous)).toBeLessThan(0.06);
    previous = p.x;
    expect(p.x >= 10 && p.x <= 90 && p.y > 20 && p.y < 85).toBe(true);
    if (id === 'park' || id === 'stadium' || id === 'commercial_street') expect(Math.abs(p.x - 50)).toBeGreaterThan(12);
    if (id === 'city_plaza') {
      const stage = room.furniture.find(f => f.id === 'cp_stage')!;
      expect(p.x > stage.x2 && p.y > stage.y2).toBe(true);
      // At this depth the operator's shadow is level with the front row labels.
      for (const n of room.npcSlots) {
        const gap = (p.x - n.x) * 8 + (p.y - n.y) * 7 * 0.36;
        expect(gap).toBeGreaterThan(60);
      }
    }
    if (id === 'industrial_park') {
      const belt = room.furniture.find(f => f.id === 'ind_line')!;
      expect(p.y > belt.y2 && p.x <= belt.x2).toBe(true);
    }
    if (id === 'waste_yard') {
      // Leave the aisle from the entrance to the scales and the bin fronts clear.
      expect(p.x > 58 && p.y > 50 && p.y < 70).toBe(true);
    }
    if (id === 'dock_suburb') expect(p.y).toBeLessThan(55);
    for (const f of room.furniture) {
      expect(p.x < f.x1 - 4 || p.x > f.x2 + 4 || p.y < f.y1 - 4 || p.y > f.y2 + 4).toBe(true);
    }
    for (const h of room.hotspots) expect(Math.hypot(p.x - h.x, p.y - h.y)).toBeGreaterThan(9);
    for (const n of room.npcSlots) expect(clearance(p.x - n.x, p.y - n.y)).toBe(1);
  }
  expect(JSON.stringify(room)).toBe(before);
  expect(laneOffset(lane, lane.travel + 0.1)).toMatchObject({ moving: false, x: lane.left });
  expect(laneOffset(lane, cycle / 2 + 0.2)).toMatchObject({ moving: true, facing: 'right' });
  expect(laneOffset(lane, cycle - 0.1)).toMatchObject({ moving: false, x: lane.right });
});

it('counts active seconds at different frame rates and discards paused or stale ticks', () => {
  for (const fps of [15, 30, 60, 144]) {
    let t = 0;
    for (let i = 0; i < fps * 7; i++) t = advanceWalk(t, 1 / fps, false);
    expect(t).toBeCloseTo(7, 8);
    expect(advanceWalk(t, 0.1, true)).toBe(t);
    for (const gap of [NaN, -1, Infinity, 30]) expect(advanceWalk(t, gap, false)).toBe(t);
  }
});

it('only opts in eleven rooms and yields to an overlapping player in projected space', () => {
  expect(interiors.filter(r => laneFor(r.id))).toHaveLength(11);
  expect(laneFor('__proto__')).toBeUndefined();
  expect(laneFor('hospital')).toBeUndefined();
  expect(clearance(0, 0)).toBe(0);
  expect(clearance(-3, 10)).toBe(0);
  expect(clearance(5, 0)).toBeGreaterThan(0);
  expect(clearance(5, 0)).toBeLessThan(1);
  expect(clearance(0, 20)).toBe(1);
});
