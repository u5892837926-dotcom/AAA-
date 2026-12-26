import { getVehicleRenderCoords, type AmbientVehicleState } from './roadGraph';
import type { RoadNetworkDef } from '../types/game';
import { projectWorldPoint, unprojectScreenPoint } from './perspective';
import type { Point2D } from './roadGraph';
import type { Facing } from './streetMotion';
import { unprojectHD, zoomHD, streetGrid } from './districtLayout';

// Move in the same basis that the camera draws. Resolve collisions in world space.
export function hdInput(x: number, y: number, distance: number, grid = streetGrid) {
  const speed = (distance * grid.x) / Math.max(1, Math.hypot(x, y));
  return unprojectHD(x * speed * zoomHD, y * speed * zoomHD, grid);
}
export function viewPose(from: Point2D, to: Point2D, previous: Facing, stride: number) {
  const dx = to[0] - from[0],
    dy = to[1] - from[1];
  const length = Math.hypot(dx, dy);
  if (length < 1e-6) return { facing: previous, stride: 0, moving: false };
  const facing: Facing =
    Math.abs(dx) + 1e-6 >= Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'up' : 'down';
  return { facing, stride: stride + length, moving: true };
}

export function livingInput(
  x: number,
  y: number,
  nx: number,
  ny: number,
  distance: number,
  ratio: number,
): Point2D {
  const [u, v] = projectWorldPoint(x, y);
  const [a, b] = unprojectScreenPoint(u + (nx * distance) / ratio, v + ny * distance);
  return [a - x, b - y];
}

// If the wall rejected the depth component, discard the matching shear
// compensation as well. Otherwise holding W alone walks along a flat wall.
export function removeShear(from: Point2D, to: Point2D, verticalOnly: boolean): Point2D {
  return verticalOnly && from[1] === to[1] ? from : to;
}

export function vehicleBlocks(
  net: RoadNetworkDef,
  cars: AmbientVehicleState[],
  from: Point2D,
  to: Point2D,
) {
  return cars.some((car, i) => {
    const p = getVehicleRenderCoords(car, net);
    const rad = (p.angleDeg * Math.PI) / 180;
    const c = Math.cos(rad),
      s = Math.sin(rad);
    const bike = i % 5 === 4 && car.kind !== 'police';
    function depth([x, y]: Point2D) {
      const dx = x - p.x,
        dy = y - p.y;
      return Math.max(
        Math.abs(dx * c + dy * s) / (bike ? 1 : car.kind === 'van' ? 2.35 : 2.2),
        Math.abs(dy * c - dx * s) / (bike ? 0.42 : 0.76),
      );
    }
    const d = depth(to);
    return d < 1 && d <= depth(from);
  });
}
