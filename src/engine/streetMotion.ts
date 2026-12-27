import { BICYCLE, EBIKE, SEDAN, VAN, VEHICLE_DEPTH } from '../streetVehicles';

export type Point = { x: number; y: number };
export type Box = { x0: number; x1: number; y0: number; y1: number };
export type Facing = 'up' | 'down' | 'left' | 'right';
export const streetBounds: Box = { x0: -850, x1: 850, y0: 10, y1: 665 };
export const fullStreetBounds: Box = { x0: -872, x1: 1232, y0: 10, y1: 665 };
export const streetLanes = [-540, -180, 180, 540, 900];
export const laneEnd = -205;
// Alley backdrops run vertically in projected space. Keep feet between their walls.
export function laneAt(p: Point, axes: readonly number[]) {
  const u = projectStep(p).x;
  return axes.find((axis) => Math.abs(axis - u) <= 16 + 1e-7);
}
export function alleyBounds(p: Point) {
  const axis = laneAt(p, streetLanes);
  return axis === undefined ? fullStreetBounds : { ...fullStreetBounds, y0: laneEnd };
}

export const cafeBounds: Box = { x0: -378, x1: 378, y0: 12, y1: 548 };
export const strideLength = 42;
const shear = 0.36,
  depth = 0.62;
const eps = 1e-7;

export function projectStep(p: Point) {
  return { x: p.x + shear * p.y, y: depth * p.y };
}

// Input and speed are in the player's view. Only the physics step uses map axes.
export function requestedStep(input: Point, distance: number): Point {
  const d = distance / Math.max(1, Math.hypot(input.x, input.y));
  const y = (input.y * d) / depth;
  return { x: input.x * d - shear * y, y };
}

export function expand(b: Box, x = 9, y = 5): Box {
  return { x0: b.x0 - x, x1: b.x1 + x, y0: b.y0 - y, y1: b.y1 + y };
}
export function contains(b: Box, p: Point) {
  return p.x > b.x0 && p.x < b.x1 && p.y > b.y0 && p.y < b.y1;
}

// drawCar anchors the near tyre line. Far tyres are one vehicle depth north;
// the rendered length includes the lateral offset of the far corners.
export function carBox(p: Point, van: boolean, scale = 1): Box {
  const half = (scale * (van ? VAN : SEDAN).length) / 2;
  return {
    x0: p.x - half + shear * VEHICLE_DEPTH * scale - 2,
    x1: p.x + half + 2,
    y0: p.y - VEHICLE_DEPTH * scale - 2,
    y1: p.y + 4,
  };
}
export function bikeBox(p: Point & { motor: boolean }): Box {
  const half = (p.motor ? EBIKE : BICYCLE).length / 2;
  return { x0: p.x - half, x1: p.x + half, y0: p.y - 7, y1: p.y + 4 };
}

// Sweep the leading edge through the entire step, including a courtesy gap.
// Someone standing alongside or behind can leave without pinning the vehicle.
export function mustYield(body: Box, dx: number, people: readonly Point[], gap: number) {
  const swept = expand(body);
  const edge = dx > 0 ? swept.x1 : swept.x0;
  const limit = Math.abs(dx) + gap;
  return people.some((p) => {
    const ahead = (p.x - edge) * Math.sign(dx);
    if (ahead < -eps || ahead > limit) return false;
    const margin = ahead <= Math.abs(dx) ? 0 : 12;
    return p.y > swept.y0 - margin && p.y < swept.y1 + margin;
  });
}

// Sweep the foot centre against pre-expanded solids. An exact edge contact
// blocks inward travel only, so walking along or away from a wall is immediate.
function hitTime(at: number, step: number, lo: number, hi: number) {
  if (Math.abs(step) < eps)
    return at > lo + eps && at < hi - eps ? [-Infinity, Infinity] : [Infinity, -Infinity];
  return step > 0 ? [(lo - at) / step, (hi - at) / step] : [(hi - at) / step, (lo - at) / step];
}
export function slide(pos: Point, step: Point, bounds: Box, solids: readonly Box[]): Point {
  let { x, y } = pos;
  let { x: dx, y: dy } = step;
  for (let pass = 0; pass < 2 && (Math.abs(dx) > eps || Math.abs(dy) > eps); pass++) {
    let time = 1,
      axis: 'x' | 'y' = 'x';
    let stopX = dx > 0 ? bounds.x1 : bounds.x0,
      stopY = dy > 0 ? bounds.y1 : bounds.y0;
    const tx = dx === 0 ? Infinity : (stopX - x) / dx;
    const ty = dy === 0 ? Infinity : (stopY - y) / dy;
    if (tx < time) time = tx;
    if (ty < time) {
      time = ty;
      axis = 'y';
    }
    for (const b of solids) {
      if (
        Math.max(x, x + dx) <= b.x0 ||
        Math.min(x, x + dx) >= b.x1 ||
        Math.max(y, y + dy) <= b.y0 ||
        Math.min(y, y + dy) >= b.y1
      )
        continue;
      const [ax, bx] = hitTime(x, dx, b.x0, b.x1);
      const [ay, by] = hitTime(y, dy, b.y0, b.y1);
      const enter = Math.max(ax, ay);
      if (enter < -eps || enter >= time || enter >= Math.min(bx, by)) continue;
      axis = ax > ay ? 'x' : 'y';
      if (axis === 'x') stopX = dx > 0 ? b.x0 : b.x1;
      else stopY = dy > 0 ? b.y0 : b.y1;
      time = Math.max(0, enter);
    }
    x += dx * time;
    y += dy * time;
    if (time >= 1) break;
    // Land exactly on the face, avoiding floating-point penetration at contact.
    if (axis === 'x') x = stopX;
    else y = stopY;
    // Remove the blocked component, including its shear. Never convert
    // pressing straight into a horizontal wall into sideways motion.
    const remaining = 1 - time;
    if (axis === 'y') {
      dx = (dx + shear * dy) * remaining;
      dy = 0;
    } else {
      const speed = Math.hypot(dx + shear * dy, dy * depth);
      dy = Math.sign(dy) * Math.min(Math.abs(dy), speed / Math.hypot(shear, depth)) * remaining;
      dx = 0;
    }
  }
  return { x, y };
}

export function moveActor(
  actor: Point & { facing: Facing; stride: number },
  input: Point,
  dt: number,
  bounds: Box,
  solids: readonly Box[],
) {
  const step = requestedStep(input, 185 * dt);
  const next = slide(actor, step, bounds, solids);
  if (bounds.y0 === laneEnd && next.y < fullStreetBounds.y0) {
    const axis = laneAt(actor, streetLanes);
    if (axis !== undefined) {
      const u = projectStep(next).x;
      next.x = Math.max(axis - 16, Math.min(axis + 16, u)) - shear * next.y;
    }
  }
  const d = projectStep({ x: next.x - actor.x, y: next.y - actor.y });
  const distance = Math.hypot(d.x, d.y);
  const moving = distance > eps;
  const facing: Facing = !moving
    ? actor.facing
    : Math.abs(d.x) + eps >= Math.abs(d.y)
      ? d.x < 0
        ? 'left'
        : 'right'
      : d.y < 0
        ? 'up'
        : 'down';
  return {
    ...next,
    facing,
    moving,
    stride: moving ? (actor.stride + distance) % strideLength : 0,
  };
}

// Apply the weaker indoor follow in projected space so moving up the aisle
// does not pull the room sideways. Preserve framing at its centre (y=280).
export function cafeTarget(p: Point) {
  const y = 40 + ((p.y - cafeBounds.y0) / (cafeBounds.y1 - cafeBounds.y0)) * 182;
  const projectedX = 24 + shear * 131 + 0.58 * (p.x + shear * (p.y - 280));
  return { x: projectedX - shear * y, y };
}

export function followCamera(camera: Point, target: Point, dt: number) {
  const blend = 1 - Math.exp(-9 * dt);
  const follow = (a: number, b: number) => (Math.abs(a - b) < 0.01 ? b : a + (b - a) * blend);
  return { x: follow(camera.x, target.x), y: follow(camera.y, target.y) };
}

// Street, residential courtyard, shops and the rental home share one locked
// sandbox projection: fixed zoom fitted to this reference frame, slanted
// top-down view, no wheel or pinch scaling. Scale depends on the viewport only.
export const SANDBOX_FRAME = { width: 730, height: 462 };
export function sandboxScaleFor(view: { width: number; height: number }) {
  return Math.min(view.height / SANDBOX_FRAME.height, view.width / SANDBOX_FRAME.width);
}
export function cameraTransform(
  view: { width: number; height: number },
  scale: number,
  sandbox: boolean,
  inside: boolean,
  camera: Point,
) {
  const depth =
    sandbox && !inside
      ? Math.min(365, Math.max(99, 0.62 * camera.y) + Math.min(0, camera.y - 64) * 0.88)
      : 0.62 * camera.y;
  return {
    scale,
    x: Math.round(view.width / 2 - scale * (camera.x + shear * camera.y)),
    y: Math.round(view.height / 2 - scale * depth),
  };
}

// Shop interiors frame the room with cafeTarget. The rental home reuses the
// same cafeBounds coordinates and framing; only near its south doorway does
// the view ease downwards (without shifting sideways) so the hero stays above
// the street HUD and rent receipt.
export function homeIndoorTarget(p: Point) {
  const t = cafeTarget(p);
  const extra = Math.max(0, p.y - t.y - 182);
  return { x: t.x - shear * extra, y: t.y + extra };
}
