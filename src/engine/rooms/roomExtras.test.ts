import interiors from '../../../public/data/interiors.json';
import { expect, it, vi } from 'vitest';
import { reader, unloadingStaff, assemblyStaff, triageNurse } from './roomExtras';

// The footprints are local to their host props. A malformed palette entry or
// oversized sprite can bleed into an adjacent sign even if the game still runs.
const paint = vi.hoisted(() => vi.fn());
vi.mock('./roomPrimitives', () => ({ rect: paint }));

it.each([
  ['reception', triageNurse, 40, 46],
  ['waiting seat', reader, 40, 58],
] as const)('%s stays inside its allotted visual bounds', (_, draw, width, height) => {
  paint.mockClear();
  draw(-66, 12);
  expect(paint).toHaveBeenCalled();
  for (const [x, y, w, h, color] of paint.mock.calls) {
    expect(color).toMatch(/^#[0-9a-f]{6}$/i);
    expect(w > 0 && h > 0 && x >= -66 && y >= 12).toBe(true);
    expect(x + w).toBeLessThanOrEqual(-66 + width);
    expect(y + h).toBeLessThanOrEqual(12 + height);
  }
});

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
