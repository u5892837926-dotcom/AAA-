import { expect, it } from 'vitest';
import { advanceWalk, clearance, laneOffset } from '../engine/rooms/ambientWalk';
import { samplePose } from './heroFrames';
import { inventoryLayout } from './shopFixtures';
import { shopLanes } from './shopLanes';

it.each([0,4,5])('keeps shopper %i clear of fixtures and the centre aisle in both directions', shop => {
  const lane = shopLanes[shop]!;
  const stock = inventoryLayout(shop);
  const frames = { left: new Set<number>(), right: new Set<number>() };
  const cycle = (lane.travel + lane.dwell) * 2;
  for (let i = 0; i <= 1000; i++) {
    const p = laneOffset(lane, cycle * i / 1000);
    expect(p.x).toBeGreaterThan(100);
    expect(p.x).toBeLessThan(290);
    expect(p.y).toBeGreaterThan(80);
    expect(p.y).toBeLessThan(220);
    expect(stock.some(([x,y,w,d]) => p.x >= x-16 && p.x <= x+w+16 &&
      p.y >= y-d-14 && p.y <= y+14)).toBe(false);
    if (p.moving) frames[p.facing].add(samplePose(p.distance, true).column);
  }
  expect([frames.left.size, frames.right.size]).toEqual([8,8]);
  expect(laneOffset(lane, lane.travel + 0.3)).toMatchObject({ moving: false, x: lane.left });
  expect(advanceWalk(2, 0.03, true)).toBe(2);
  expect(clearance(0,0)).toBe(0);
});
