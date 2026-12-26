import { describe, expect, it } from 'vitest';
import {
  advanceDriver,
  approach,
  contactKnockback,
  crossing,
  findTouchedBox,
  keepInCrosswalk,
  loopHalf,
  touchedVehicle,
  walkingRoute,
  type Driver,
} from './streetTraffic';
import { carBox, contains, expand, moveActor, slide, streetBounds } from './streetMotion';
import { sandboxScale } from '../streetVehicles';

function vehicle(dir: number, x: number, speed = 168): Driver {
  return {
    dir,
    x,
    y: dir === 1 ? 408 : 326,
    cruise: 168,
    speed,
    braking: false,
    distance: 0,
    width: 124,
  };
}

const body = (v: Driver) => carBox(v, v.dir < 0, sandboxScale.vehicle);

describe('Dongqiao road safety', () => {
  it.each([1, -1])('brakes before stripes, waits, then accelerates (dir %i)', (dir) => {
    const v = vehicle(dir, 180 - dir * 420);
    const walker = { x: 180, y: v.y - 16 };
    const traces: number[] = [];
    let justBrakedCount = 0;
    for (let i = 0; i < 100; i++) {
      const res = advanceDriver(v, body(v), 0.05, [walker], [v]);
      if (res.justBraked) justBrakedCount++;
      traces.push(v.speed);
      expect(contains(expand(body(v)), walker)).toBe(false);
    }
    expect(justBrakedCount).toBe(1);
    expect(traces.some((s) => s > 0 && s < 168)).toBe(true);
    expect(v.speed).toBe(0);
    expect(dir > 0 ? body(v).x1 < crossing.west : body(v).x0 > crossing.east).toBe(true);
    advanceDriver(v, body(v), 0.05, [], [v]);
    expect(v.braking).toBe(false);
    expect(v.speed).toBeGreaterThan(0);
    expect(v.speed).toBeLessThan(168);
  });

  it('clears the crosswalk when already past the stop line unless someone is in its own lane', () => {
    const car = vehicle(1, 160);
    const farLaneWalker = { x: 180, y: 270 };
    expect(approach(body(car), car.dir, farLaneWalker)).toBe(Infinity);
    const resClear = advanceDriver(car, body(car), 0.05, [farLaneWalker], [car]);
    expect(resClear.justBraked).toBe(false);
    expect(car.braking).toBe(false);

    const ownLaneWalker = { x: 250, y: 400 };
    expect(approach(body(car), car.dir, ownLaneWalker)).toBeGreaterThanOrEqual(0);
    expect(approach(body(car), car.dir, ownLaneWalker)).toBeLessThan(Infinity);
  });

  it('ignores pedestrians standing on the north or south sidewalks', () => {
    for (const dir of [1, -1]) {
      const car = vehicle(dir, 180 - dir * 320);
      const north = { x: 180, y: 132 };
      const south = { x: 180, y: 532 };
      expect(approach(body(car), dir, north)).toBe(Infinity);
      expect(approach(body(car), dir, south)).toBe(Infinity);
      advanceDriver(car, body(car), 0.05, [north, south], [car]);
      expect(car.braking).toBe(false);
      expect(car.speed).toBe(car.cruise);
    }
  });

  it('keeps a queue outside the next bumper even across the wrap seam', () => {
    const front = vehicle(1, -loopHalf + 5);
    const back = vehicle(1, loopHalf - 230);
    let honks = 0;
    for (let i = 0; i < 120; i++) {
      if (advanceDriver(back, body(back), 0.05, [], [front, back]).shouldHonk) honks++;
    }
    expect(back.speed).toBe(0);
    expect(front.x + 2 * loopHalf - back.x).toBeGreaterThan(back.width);
    expect(honks).toBe(0);
  });

  it('honks sparingly on sudden hard braking or prolonged blocking, not calm stops', () => {
    const calm = vehicle(-1, 620);
    const walker = { x: 180, y: 310 };
    let initialHonks = 0;
    for (let i = 0; i < 40; i++) {
      if (advanceDriver(calm, body(calm), 0.05, [walker], [calm]).shouldHonk) initialHonks++;
    }
    expect(initialHonks).toBe(0);

    // Prolonged wait eventually triggers a single blockedHonk and respects cooldown.
    let blockedHonks = 0;
    for (let i = 0; i < 140; i++) {
      const res = advanceDriver(calm, body(calm), 0.05, [walker], [calm]);
      if (res.blockedHonk) blockedHonks++;
    }
    expect(blockedHonks).toBe(1);

    // Sudden close step-in triggers hardBrake + shouldHonk immediately once.
    const urgent = vehicle(-1, 310);
    const suddenRes = advanceDriver(urgent, body(urgent), 0.05, [walker], [urgent]);
    expect(suddenRes.hardBrake).toBe(true);
    expect(suddenRes.shouldHonk).toBe(true);
    const followUp = advanceDriver(urgent, body(urgent), 0.05, [walker], [urgent]);
    expect(followUp.shouldHonk).toBe(false);
  });

  it('reports contact, pushes away cleanly on all sides, and never tunnels through', () => {
    const car = vehicle(1, 520);
    const solid = expand(body(car));
    const actor = { x: 630, y: 400, facing: 'left' as const, stride: 0 };
    const stop = moveActor(actor, { x: -1, y: 0 }, 0.5, streetBounds, [solid]);
    expect(touchedVehicle(stop, [solid])).toBe(true);
    expect(findTouchedBox(stop, [solid])).toBe(solid);
    expect(contains(solid, stop)).toBe(false);

    const kbRight = contactKnockback(stop, solid, 20);
    expect(kbRight.x).toBeGreaterThan(0);
    expect(slide(stop, kbRight, streetBounds, [solid]).x).toBeGreaterThan(stop.x);

    const kbLeft = contactKnockback({ x: solid.x0, y: (solid.y0 + solid.y1) / 2 }, solid, 20);
    expect(kbLeft.x).toBeLessThan(0);
    const kbTop = contactKnockback({ x: (solid.x0 + solid.x1) / 2, y: solid.y0 }, solid, 20);
    expect(kbTop.y).toBeLessThan(0);
    const kbBottom = contactKnockback({ x: (solid.x0 + solid.x1) / 2, y: solid.y1 }, solid, 20);
    expect(kbBottom.y).toBeGreaterThan(0);
    const kbCorner = contactKnockback({ x: solid.x0, y: solid.y0 }, solid, 20);
    expect(kbCorner.x).toBeLessThan(0);
    expect(kbCorner.y).toBeLessThan(0);
    expect(Math.hypot(kbCorner.x, kbCorner.y)).toBeCloseTo(20);

    advanceDriver(car, body(car), 0.05, [stop], [car]);
    expect(car.x).toBe(520);
    expect(moveActor(stop, { x: 1, y: 0 }, 0.1, streetBounds, [solid]).moving).toBe(true);
  });

  it('routes both crossing directions inside the zebra stripes and clears north obstacles', () => {
    for (let i = 0; i < 8; i++) {
      const path = walkingRoute(-720, 1080, i);
      const crossed = path.slice(1).filter(([x, y], k) => {
        const [prevX, prevY] = path[k];
        if (Math.max(y, prevY) < crossing.north || Math.min(y, prevY) > crossing.south) return false;
        expect(x).toBe(prevX);
        expect(x).toBeGreaterThan(crossing.west + 24);
        expect(x).toBeLessThan(crossing.east - 16);
        return true;
      });
      expect(crossed).toHaveLength(2);
    }

    expect(keepInCrosswalk({ x: 80, y: 340 }).x).toBe(crossing.west + 12);
    expect(keepInCrosswalk({ x: 290, y: 340 }).x).toBe(crossing.east - 12);
    expect(keepInCrosswalk({ x: 80, y: 132 }).x).toBe(80);
  });
});
