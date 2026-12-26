import { it, expect } from 'vitest';
import { laneX, roadY } from './deliveryRoad';
it('projects incoming traffic downwards with the contact point at the rider', () => {
  expect(roadY(680)).toBeLessThan(roadY(110));
  expect(roadY(110)).toBe(574);
  expect(roadY(136) - roadY(110)).toBe(-26);
  expect(roadY(82) - roadY(110)).toBe(28);
  expect([0, 1, 2].map(laneX)).toEqual([180, 300, 420]);
});
