import interiors from '../../../public/data/interiors.json';
import { expect, it } from 'vitest';
import { unloadingStaff, assemblyStaff } from './roomExtras';

it.each([
  ['delivery_hub', unloadingStaff],
  ['industrial_park', assemblyStaff],
] as const)('%s background worker stays clear of fixtures and action points', (id, actor) => {
  const room = interiors.find(r => r.id === id)!;
  for (const f of room.furniture) {
    expect(actor.x < f.x1 || actor.x > f.x2 || actor.y < f.y1 || actor.y > f.y2).toBe(true);
  }
  for (const h of room.hotspots) {
    expect(Math.hypot(actor.x - h.x, actor.y - h.y)).toBeGreaterThan(8);
  }
});
