import { describe, expect, it } from 'vitest';
import {
  alleyBounds, streetLanes, fullStreetBounds, laneEnd,
  bikeBox,
  cafeBounds,
  cafeTarget,
  cameraTransform,
  carBox,
  contains,
  expand,
  followCamera,
  homeIndoorTarget,
  moveActor,
  mustYield,
  projectStep,
  requestedStep,
  sandboxScaleFor,
  slide,
  streetBounds,
} from './streetMotion';

import { sandboxScale, SEDAN } from '../streetVehicles';

it('keeps sandbox door, shoulder and cargo roof heights relative to the player', () => {
  const { person, doorway, vehicle, cargoHeight } = sandboxScale;
  expect(person / doorway).toBeCloseTo(2 / 3, 1);
  expect(SEDAN.length * vehicle / person).toBeCloseTo(2.7, 1);
  expect(SEDAN.height * vehicle / person).toBeCloseTo(0.8, 1);
  expect(cargoHeight * vehicle / person).toBeGreaterThan(1);
  expect(cargoHeight * vehicle / person).toBeLessThan(1.15);
});

const start = { x: 0, y: 128, stride: 0, facing: 'down' as const };
describe('street controls', () => {
  it.each(streetLanes)('confines projected movement in the alley at %i',axis=>{
    const point={...start,x:axis-.36*10,y:10};
    const end=moveActor(point,{x:0,y:-1},1,alleyBounds(point),[]);
    expect(end.y).toBe(laneEnd);
    const wall=moveActor(end,{x:1,y:0},1,alleyBounds(end),[]);
    expect(projectStep(wall).x).toBeCloseTo(axis+16);
    const exit=moveActor(wall,{x:0,y:1},1,alleyBounds(wall),[]);
    expect(exit.y).toBeGreaterThan(10);
    expect(alleyBounds({x:axis+180,y:10})).toBe(fullStreetBounds);
  });
  it.each([
    [0, -1, 'up'],
    [0, 1, 'down'],
    [-1, 0, 'left'],
    [1, 0, 'right'],
  ] as const)(
    'maps (%i, %i) to the view and holds %s on release',
    (x, y, facing) => {
      const result = moveActor(start, { x, y }, 0.05, streetBounds, []);
      const delta = projectStep({ x: result.x, y: result.y - start.y });
      expect(delta.x).toBeCloseTo(x * 9.25);
      expect(delta.y).toBeCloseTo(y * 9.25);
      expect(result).toMatchObject({ moving: true, facing });
      const idle = moveActor(result, { x: 0, y: 0 }, 0.05, streetBounds, []);
      expect(idle).toMatchObject({
        moving: false,
        facing,
        stride: 0,
        x: result.x,
        y: result.y,
      });
    },
  );
  it('normalizes all diagonal inputs and keeps step distance independent of frame rate', () => {
    for (const x of [-1, 1])
      for (const y of [-1, 1]) {
        for (const fps of [20, 30, 60, 120]) {
          const d = projectStep(requestedStep({ x, y }, 185 / fps));
          expect(Math.hypot(d.x, d.y) * fps).toBeCloseTo(185);
          expect(d.x * x).toBeCloseTo(d.y * y);
        }
      }
  });
  it('stops walking against a facade and preserves only the free component on sliding', () => {
    const wall = { x0: -120, x1: 120, y0: 0, y1: 128 };
    expect(
      moveActor(start, { x: 0, y: -1 }, 0.05, streetBounds, [wall]),
    ).toMatchObject({ x: 0, y: 128, moving: false, stride: 0 });
    const right = moveActor(start, { x: 1, y: -1 }, 0.05, streetBounds, [wall]);
    expect(right.facing).toBe('right');
    expect(right.x).toBeCloseTo(9.25 / Math.SQRT2);
    expect(right.y).toBe(128);
  });
  it('cannot skip a thin wall or slide through a second collider at a corner', () => {
    const wall = { x0: 5, x1: 5.1, y0: 100, y1: 180 };
    const counter = { x0: -10, x1: 20, y0: 135, y1: 137 };
    expect(slide(start, { x: 100, y: 0 }, cafeBounds, [wall]).x).toBe(5);
    const pos = slide(start, { x: 20, y: 20 }, cafeBounds, [wall, counter]);
    expect(pos).toEqual({ x: 5, y: 135 });
    expect(slide(pos, { x: -6, y: 0 }, cafeBounds, [wall, counter]).x).toBe(-1);
  });
  it('keeps the actor inside both maps at all four limits', () => {
    for (const b of [streetBounds, cafeBounds]) {
      expect(slide(start, { x: 0, y: -2000 }, b, []).y).toBe(b.y0);
      expect(slide(start, { x: 0, y: 2000 }, b, []).y).toBe(b.y1);
      expect(slide(start, { x: 2000, y: 0 }, b, []).x).toBe(b.x1);
      expect(slide(start, { x: -2000, y: 0 }, b, []).x).toBe(b.x0);
    }
  });
});
describe('moving street traffic', () => {
  it.each([true, false])(
    'blocks every side of a parked or moving car (van=%s)',
    (van) => {
      const car = { x: 120, y: 326 };
      const box = expand(carBox(car, van));
      for (const [x, y] of [
        [-120, 308],
        [350, 308],
        [120, 220],
        [120, 410],
      ]) {
        const step = { x: 120 - x - 0.36 * (308 - y), y: 308 - y };
        const from = { x: 120 - step.x, y };
        const end = slide(from, step, streetBounds, [box]);
        expect(contains(box, end)).toBe(false);
        expect(slide(end, step, streetBounds, [box])).toEqual(end);
        expect(
          slide(from, step, streetBounds, [
            expand(carBox({ x: 600, y: 326 }, van)),
          ]),
        ).toEqual({ x: 120, y: 308 });
      }
    },
  );
  it('resolves the van crossing reproduced at the cafe before it reaches the hero', () => {
    const van = carBox({ x: 170.2, y: 326 }, true);
    const hero = slide(
      { x: 64.75, y: 303.75 },
      { x: 92.5, y: 0 },
      streetBounds,
      [expand(van)],
    );
    expect(hero.x).toBeCloseTo(94.88);
    expect(mustYield(van, -8.4, [hero], 26)).toBe(true);
    expect(mustYield(van, -8.4, [{ ...hero, y: 210 }], 26)).toBe(false);
    expect(mustYield(van, 8.4, [hero], 26)).toBe(false);
  });
  it('sweeps both directions, including the whole distance of a delayed frame', () => {
    for (const dx of [-90, 90]) {
      const box = carBox({ x: 0, y: 408 }, false);
      expect(mustYield(box, dx, [{ x: Math.sign(dx) * 140, y: 390 }], 0)).toBe(
        true,
      );
      expect(mustYield(box, dx, [{ x: -Math.sign(dx) * 140, y: 390 }], 0)).toBe(
        false,
      );
    }
  });
  it('stops both types of two-wheeler before a pedestrian and blocks entry from the side', () => {
    for (const motor of [true, false]) {
      const box = bikeBox({ x: 0, y: 248, motor });
      expect(mustYield(box, 5, [{ x: 45, y: 248 }], 24)).toBe(true);
      expect(
        slide(start, { x: 0, y: 200 }, streetBounds, [expand(box)]).y,
      ).toBe(236);
    }
  });
});
describe('fixed camera', () => {
  it('keeps vertical travel on one screen column indoors and outdoors', () => {
    const d = requestedStep({ x: 0, y: 1 }, 40);
    const end = { x: start.x + d.x, y: start.y + d.y };
    expect(projectStep(end).x).toBeCloseTo(projectStep(start).x);
    expect(projectStep(cafeTarget(end)).x).toBeCloseTo(
      projectStep(cafeTarget(start)).x,
    );
  });
  it('converges without overshoot, residual creep or dependence on refresh rate', () => {
    const a = { x: -100, y: 0 },
      b = { x: 0, y: 300 };
    const at = (fps: number, n: number) => {
      let cam = a;
      for (let i = 0; i < n; i++) cam = followCamera(cam, b, 1 / fps);
      return cam;
    };
    expect(at(30, 9).x).toBeCloseTo(at(120, 36).x);
    expect(at(60, 1).y).toBeGreaterThan(0);
    expect(at(60, 1).y).toBeLessThan(300);
    expect(at(60, 120)).toEqual(b);
  });
});
describe('shared camera for street, courtyard and interiors', () => {
  const view = { width: 1440, height: 900 };
  const zoom = sandboxScaleFor(view);

  it('locks one zoom for the street, residential courtyard, shops and home', () => {
    expect(zoom).toBe(Math.min(900 / 462, 1440 / 730));
    expect(zoom).toBeCloseTo(1.948, 3);
    // Same hero height on screen in every scene, and hero ≈ 2/3 of a doorway.
    const hero = sandboxScale.person * zoom;
    expect(hero).toBeCloseTo(83.77, 1);
    expect((sandboxScale.doorway * zoom) / hero).toBeCloseTo(1.5, 1);
    // Zoom follows the viewport only; camera position never changes scale.
    for (const camera of [
      { x: 0, y: 128 },
      { x: 10, y: 260 },
      { x: 0, y: 505 },
    ]) {
      const outside = cameraTransform(view, zoom, true, false, camera);
      const indoors = cameraTransform(view, zoom, true, true, camera);
      expect(outside.scale).toBe(zoom);
      expect(indoors.scale).toBe(zoom);
    }
    expect(sandboxScaleFor({ width: 1280, height: 720 })).toBe(
      Math.min(720 / 462, 1280 / 730),
    );
  });

  it('keeps the rental home on the shop indoor framing away from the doorway', () => {
    for (const p of [
      { x: 0, y: 280 },
      { x: -150, y: 200 },
      { x: 0, y: 310 },
      { x: 120, y: 150 },
    ]) {
      expect(homeIndoorTarget(p)).toEqual(cafeTarget(p));
    }
  });

  it('lifts the hero above the bottom HUD at the home doorway without sideways drift', () => {
    const door = { x: 0, y: 505 };
    const shop = cafeTarget(door);
    const home = homeIndoorTarget(door);
    expect(home.y).toBeGreaterThan(shop.y);
    // Projected screen column matches the shop camera: only vertical framing moves.
    expect(home.x + 0.36 * home.y).toBeCloseTo(shop.x + 0.36 * shop.y);
    const t = cameraTransform(view, zoom, true, true, home);
    const heroFeet = t.y + zoom * 0.62 * door.y;
    expect(heroFeet).toBeLessThan(view.height * 0.8);
    expect(heroFeet).toBeGreaterThan(view.height * 0.5);
  });
});
