import { expand, mustYield, type Box, type Point } from './streetMotion';

export const crossing = { west: 132, east: 228, north: 218, south: 502 };
export const loopHalf = 2040;

export function walkingRoute(home: number, destination: number, i: number) {
  // Lanes stay strictly inside the zebra stripes (132..228) and clear the north
  // curbside planter (x1+8 = 156.2) and fruit stall (x0-8 = 220.4).
  const x = 160 + (i % 4) * 16;
  return [
    [home, 10],
    [home, 132],
    [destination, 132],
    [destination, 10],
    [destination, 132],
    [x, 132],
    [x, 532],
    [x + (i % 2 ? 85 : -85), 532],
    [x, 532],
    [x, 132],
    [home, 132],
  ];
}

export function keepInCrosswalk(p: Point): Point {
  if (p.y > crossing.north && p.y < crossing.south) {
    return {
      x: Math.max(crossing.west + 12, Math.min(crossing.east - 12, p.x)),
      y: p.y,
    };
  }
  return p;
}

export type Driver = Point & {
  dir: number;
  cruise: number;
  speed: number;
  distance: number;
  braking: boolean;
  width: number;
  blockedSec?: number;
  hornCooldown?: number;
};

export type DriverStepResult = {
  justBraked: boolean;
  hardBrake: boolean;
  blockedHonk: boolean;
  shouldHonk: boolean;
};

export function approach(body: Box, dir: number, p: Point) {
  const line = expand(body);
  const nose = dir > 0 ? line.x1 : line.x0;
  const ahead = dir * (p.x - nose);
  if (ahead < -1e-6) return Infinity;
  const inCrosswalkX = p.x >= crossing.west && p.x <= crossing.east;
  const stopLine = dir * ((dir > 0 ? crossing.west : crossing.east) - nose);
  // Stop cleanly before the zebra stripes when anyone is crossing, while
  // ignoring pedestrians walking along the north or south sidewalks.
  if (inCrosswalkX && stopLine >= 0) {
    if (p.y >= crossing.north - 12 && p.y <= crossing.south + 10) {
      return stopLine;
    }
    return Infinity;
  }
  // Outside the crosswalk or once already past the stop line, only yield to
  // someone in this vehicle's own lane corridor so it clears the stripes.
  const margin = 15;
  if (p.y <= line.y0 - margin || p.y >= line.y1 + margin) return Infinity;
  return Math.max(0, ahead);
}

export function advanceDriver(
  driver: Driver,
  body: Box,
  dt: number,
  people: readonly Point[],
  lane: readonly Driver[],
): DriverStepResult {
  let personGap = Infinity;
  for (const person of people) {
    personGap = Math.min(personGap, approach(body, driver.dir, person) - 15);
  }
  let carGap = Infinity;
  const span = 2 * loopHalf;
  for (const other of lane) {
    if (other === driver || other.dir !== driver.dir) continue;
    const delta = ((((other.x - driver.x) * driver.dir) % span) + span) % span;
    carGap = Math.min(carGap, delta - (driver.width + other.width) / 2 - 22);
  }
  const gap = Math.min(personGap, carGap);
  const free = gap < 1e-6 ? 0 : gap;
  const prevSpeed = driver.speed;
  const target = Math.min(driver.cruise, Math.sqrt(2 * 115 * free));
  const proposed = Math.min(prevSpeed + dt * 82, target);
  // Hard sweep covers a sudden step into the lane between braking samples.
  const sweepBlocked = mustYield(body, driver.dir * proposed * dt, people, 0);
  const step = sweepBlocked ? 0 : Math.min(free, proposed * dt);
  const nextSpeed = dt > 0 ? step / dt : driver.speed;
  const braking = target < driver.cruise || step < proposed * dt || sweepBlocked;
  const justBraked = braking && !driver.braking;

  const hornCooldown = Math.max(0, (driver.hornCooldown ?? 0) - dt);
  const blockedByPerson = personGap <= carGap && personGap < 180;
  if (nextSpeed < 6 && blockedByPerson) {
    driver.blockedSec = (driver.blockedSec ?? 0) + dt;
  } else {
    driver.blockedSec = 0;
  }

  const hardBrake =
    blockedByPerson &&
    prevSpeed >= driver.cruise * 0.45 &&
    (sweepBlocked ||
      prevSpeed - nextSpeed >= Math.max(24, driver.cruise * 0.28) ||
      (justBraked && personGap < 105));
  const blockedHonk = (driver.blockedSec ?? 0) >= 2.4 && hornCooldown <= 0;
  const shouldHonk = (hardBrake || blockedHonk) && hornCooldown <= 0;

  if (shouldHonk) {
    driver.hornCooldown = 7.5;
    if (blockedHonk) driver.blockedSec = 0;
  } else {
    driver.hornCooldown = hornCooldown;
  }

  driver.braking = braking;
  driver.speed = nextSpeed;
  driver.distance += step;
  driver.x += driver.dir * step;
  if (driver.x * driver.dir > loopHalf) driver.x -= span * driver.dir;

  return { justBraked, hardBrake, blockedHonk, shouldHonk };
}

export function findTouchedBox(p: Point, boxes: readonly Box[]): Box | null {
  for (const b of boxes) {
    if (p.x >= b.x0 - 1e-5 && p.x <= b.x1 + 1e-5 && p.y >= b.y0 - 1e-5 && p.y <= b.y1 + 1e-5) {
      return b;
    }
  }
  return null;
}

export function touchedVehicle(p: Point, boxes: readonly Box[]) {
  return findTouchedBox(p, boxes) !== null;
}

export function contactKnockback(p: Point, box: Box, distance = 18): Point {
  let nx = 0;
  let ny = 0;
  if (p.x <= box.x0 + 1e-3) nx -= 1;
  else if (p.x >= box.x1 - 1e-3) nx += 1;
  if (p.y <= box.y0 + 1e-3) ny -= 1;
  else if (p.y >= box.y1 - 1e-3) ny += 1;

  if (nx === 0 && ny === 0) {
    const dx = p.x - (box.x0 + box.x1) / 2;
    const dy = p.y - (box.y0 + box.y1) / 2;
    const len = Math.hypot(dx, dy);
    if (len > 1e-5) {
      nx = dx / len;
      ny = dy / len;
    } else {
      ny = -1;
    }
  } else {
    const len = Math.hypot(nx, ny);
    nx /= len;
    ny /= len;
  }

  return { x: nx * distance, y: ny * distance };
}
