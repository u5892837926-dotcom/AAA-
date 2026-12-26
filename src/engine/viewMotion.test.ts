import { it, expect } from 'vitest';
import { hdInput, viewPose } from './viewMotion';
import { projectHD, roomGrid, streetGrid } from './districtLayout';
import { trySlideMoveHero } from './rpgWorld';

it.each([
  [1, 0, 'right'],
  [-1, 0, 'left'],
  [0, -1, 'up'],
  [0, 1, 'down'],
] as const)('faces actual screen step %i %i', (x, y, facing) => {
  for (const grid of [streetGrid, roomGrid]) {
    const [a, b] = hdInput(x, y, 1, grid);
    const [u, v] = projectHD(a, b, grid);
    expect(x ? v : u).toBeCloseTo(0);
    expect(viewPose([0, 0], [u, v], 'up', 0).facing).toBe(facing);
    expect(Math.hypot(...projectHD(...hdInput(1, 1, 1, grid), grid))).toBeCloseTo(Math.hypot(u, v));
  }
});
it('stops at a boundary and faces actual sliding direction', () => {
  const p = trySlideMoveHero([1.8, 10], -1, 0);
  expect(viewPose([1.8, 10], p, 'left', 8)).toEqual({ moving: false, stride: 0, facing: 'left' });
  expect(viewPose(p, [1.8, 11], 'left', 3)).toEqual({ moving: true, stride: 4, facing: 'down' });
});

import { vehicleBlocks, removeShear, livingInput } from './viewMotion';
import { projectWorldPoint } from './perspective';
import { createAmbientTraffic } from './roadGraph';
import type { RoadNetworkDef } from '../types/game';
import { readFileSync } from 'node:fs';
it('blocks the current vehicle footprint and releases it when the car moves', () => {
  const net: RoadNetworkDef = JSON.parse(readFileSync('public/data/roads_business.json', 'utf8'));
  const { vehicles } = createAmbientTraffic(net, 1, 0);
  const car = vehicles[0];
  net.carNodes[car.fromId] = [10, 10];
  net.carNodes[car.toId] = [30, 10];
  car.segLen = 20;
  car.progress = 0;
  const y = 10 + net.laneOffset;
  expect(vehicleBlocks(net, vehicles, [7, y], [8, y])).toBe(true);
  car.progress = 10;
  expect(vehicleBlocks(net, vehicles, [7, y], [8, y])).toBe(false);
  expect(vehicleBlocks(net, vehicles, [17, y], [18, y])).toBe(true);
});
it('does not slide sideways into a flat wall while holding up', () => {
  expect(removeShear([1, 2], [1.2, 2], true)).toEqual([1, 2]);
});
it('cancels perspective drift at both edges of the living map', () => {
  for (const x of [12, 88]) {
    const [dx, dy] = livingInput(x, 50, 0, -1, 1, 1.6);
    expect(projectWorldPoint(x + dx, 50 + dy)[0]).toBeCloseTo(projectWorldPoint(x, 50)[0]);
  }
});
