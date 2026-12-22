import type { LocationDef, RoadNetworkDef } from '../types/game';

export type Point2D = [number, number];

export interface AdjacencyGraph {
  adj: Map<string, string[]>;
}

export interface AmbientVehicleState {
  id: string;
  fromId: string;
  toId: string;
  progress: number;
  segLen: number;
  speed: number;
  kind: 'taxi' | 'sedan' | 'van' | 'police';
  color: string;
}

export interface AmbientWalkerState {
  id: string;
  fromId: string;
  toId: string;
  progress: number;
  segLen: number;
  speed: number;
  pauseTimer: number;
  pausedSpotHint: boolean;
  offsetJitter: number;
  color: string;
}

export interface HeroWalkPathResult {
  points: Point2D[];
  totalDist: number;
}

export function distPct(a: Point2D, b: Point2D): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  return Math.hypot(dx, dy);
}

export function buildAdjacency(
  edges: Array<[string, string]>,
): Map<string, string[]> {
  const adj = new Map<string, string[]>();
  for (const [u, v] of edges) {
    if (!adj.has(u)) adj.set(u, []);
    if (!adj.has(v)) adj.set(v, []);
    adj.get(u)!.push(v);
    adj.get(v)!.push(u);
  }
  return adj;
}

export function isPointInPolygon(
  pt: Point2D,
  poly: Array<Point2D>,
): boolean {
  let inside = false;
  const [x, y] = pt;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    const intersect =
      yi > y !== yj > y &&
      x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function isPointInAnyBuilding(
  pt: Point2D,
  polygons: Array<Array<Point2D>>,
): boolean {
  return polygons.some((poly) => isPointInPolygon(pt, poly));
}

export function findNearestNode(
  pt: Point2D,
  nodes: Record<string, Point2D>,
): string | null {
  let bestId: string | null = null;
  let bestDist = Infinity;
  for (const [id, coord] of Object.entries(nodes)) {
    const d = distPct(pt, coord);
    if (d < bestDist) {
      bestDist = d;
      bestId = id;
    }
  }
  return bestId;
}

export function findShortestNodePath(
  nodes: Record<string, Point2D>,
  edges: Array<[string, string]>,
  startId: string,
  endId: string,
): string[] {
  if (startId === endId) return [startId];
  const adj = buildAdjacency(edges);
  const dist = new Map<string, number>();
  const prev = new Map<string, string>();
  const visited = new Set<string>();
  const queue: string[] = [];

  dist.set(startId, 0);
  queue.push(startId);

  while (queue.length > 0) {
    queue.sort((a, b) => (dist.get(a) ?? Infinity) - (dist.get(b) ?? Infinity));
    const u = queue.shift()!;
    if (u === endId) break;
    if (visited.has(u)) continue;
    visited.add(u);

    const neighbors = adj.get(u) ?? [];
    for (const v of neighbors) {
      if (visited.has(v) || !nodes[u] || !nodes[v]) continue;
      const alt = (dist.get(u) ?? Infinity) + distPct(nodes[u], nodes[v]);
      if (alt < (dist.get(v) ?? Infinity)) {
        dist.set(v, alt);
        prev.set(v, u);
        queue.push(v);
      }
    }
  }

  if (!prev.has(endId)) return [startId, endId];
  const out: string[] = [];
  let cur: string | undefined = endId;
  while (cur) {
    out.unshift(cur);
    cur = prev.get(cur);
  }
  return out;
}

export function findHeroWalkPath(
  net: RoadNetworkDef | undefined,
  fromLoc: LocationDef,
  toLoc: LocationDef,
): HeroWalkPathResult {
  const startPt: Point2D = [fromLoc.x, fromLoc.y];
  const endPt: Point2D = [toLoc.x, toLoc.y];
  if (!net || fromLoc.id === toLoc.id) {
    return {
      points: [startPt, endPt],
      totalDist: distPct(startPt, endPt),
    };
  }

  const startGate =
    net.locationNodeMap[fromLoc.id] ?? findNearestNode(startPt, net.walkNodes);
  const endGate =
    net.locationNodeMap[toLoc.id] ?? findNearestNode(endPt, net.walkNodes);

  if (!startGate || !endGate) {
    return {
      points: [startPt, endPt],
      totalDist: distPct(startPt, endPt),
    };
  }

  const nodeIds = findShortestNodePath(
    net.walkNodes,
    net.walkEdges,
    startGate,
    endGate,
  );
  const raw: Point2D[] = [startPt];
  for (const id of nodeIds) {
    const c = net.walkNodes[id];
    if (c) raw.push([c[0], c[1]]);
  }
  raw.push(endPt);

  // Deduplicate tiny adjacent hops
  const points: Point2D[] = [];
  for (const p of raw) {
    const last = points[points.length - 1];
    if (!last || distPct(last, p) > 0.25) {
      points.push(p);
    }
  }
  if (points.length < 2) {
    points.push(endPt);
  }

  let totalDist = 0;
  for (let i = 1; i < points.length; i++) {
    totalDist += distPct(points[i - 1], points[i]);
  }
  return { points, totalDist };
}

export function samplePolylineAtDist(
  points: Point2D[],
  targetDist: number,
): { x: number; y: number; facingLeft: boolean } {
  if (points.length === 0) return { x: 50, y: 50, facingLeft: false };
  if (points.length === 1) return { x: points[0][0], y: points[0][1], facingLeft: false };

  let rem = Math.max(0, targetDist);
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const segLen = distPct(a, b);
    if (segLen <= 0.001) continue;
    if (rem <= segLen || i === points.length - 1) {
      const t = Math.min(1, rem / segLen);
      return {
        x: a[0] + (b[0] - a[0]) * t,
        y: a[1] + (b[1] - a[1]) * t,
        facingLeft: b[0] < a[0] - 0.1,
      };
    }
    rem -= segLen;
  }
  const last = points[points.length - 1];
  const prev = points[points.length - 2];
  return { x: last[0], y: last[1], facingLeft: last[0] < prev[0] - 0.1 };
}

function pickNextNode(
  adj: Map<string, string[]>,
  prevId: string,
  curId: string,
): string {
  const options = adj.get(curId) ?? [];
  if (options.length === 0) return prevId;
  const forward = options.filter((n) => n !== prevId);
  const pool = forward.length > 0 ? forward : options;
  return pool[Math.floor(Math.random() * pool.length)];
}

export function createAmbientTraffic(
  net: RoadNetworkDef,
  vehicleCount = 8,
  walkerCount = 10,
): { vehicles: AmbientVehicleState[]; walkers: AmbientWalkerState[] } {
  const carColors = ['#facc15', '#38bdf8', '#f43f5e', '#e2e8f0', '#fb923c', '#2ae8dc'];
  const kinds: AmbientVehicleState['kind'][] = ['taxi', 'sedan', 'van', 'sedan'];
  const vehicles: AmbientVehicleState[] = [];

  for (let i = 0; i < Math.min(vehicleCount, net.carEdges.length); i++) {
    const edge = net.carEdges[(i * 2) % net.carEdges.length];
    const reverse = i % 2 === 1;
    const fromId = reverse ? edge[1] : edge[0];
    const toId = reverse ? edge[0] : edge[1];
    const a = net.carNodes[fromId];
    const b = net.carNodes[toId];
    if (!a || !b) continue;
    const segLen = Math.max(1, distPct(a, b));
    vehicles.push({
      id: `car_${i}`,
      fromId,
      toId,
      progress: ((i * 0.37) % 0.85) * segLen,
      segLen,
      speed: 7.5 + (i % 4) * 1.1,
      kind: kinds[i % kinds.length],
      color: carColors[i % carColors.length],
    });
  }

  const walkerColors = ['#2ae8dc', '#ffb703', '#ff3e8a', '#4ade80', '#38bdf8', '#c084fc'];
  const walkers: AmbientWalkerState[] = [];
  for (let i = 0; i < Math.min(walkerCount, net.walkEdges.length); i++) {
    const edge = net.walkEdges[(i * 3) % net.walkEdges.length];
    const reverse = i % 2 === 1;
    const fromId = reverse ? edge[1] : edge[0];
    const toId = reverse ? edge[0] : edge[1];
    const a = net.walkNodes[fromId];
    const b = net.walkNodes[toId];
    if (!a || !b) continue;
    const segLen = Math.max(0.8, distPct(a, b));
    walkers.push({
      id: `wlk_${i}`,
      fromId,
      toId,
      progress: ((i * 0.41) % 0.85) * segLen,
      segLen,
      speed: 2.3 + (i % 3) * 0.45,
      pauseTimer: 0,
      pausedSpotHint: false,
      offsetJitter: ((i % 3) - 1) * 0.35,
      color: walkerColors[i % walkerColors.length],
    });
  }

  return { vehicles, walkers };
}

export function stepAmbientTraffic(
  net: RoadNetworkDef,
  vehicles: AmbientVehicleState[],
  walkers: AmbientWalkerState[],
  dtSec: number,
  speedScale: number,
): void {
  const carAdj = buildAdjacency(net.carEdges);
  const walkAdj = buildAdjacency(net.walkEdges);

  for (const v of vehicles) {
    v.progress += v.speed * speedScale * dtSec;
    if (v.progress >= v.segLen) {
      const overshoot = v.progress - v.segLen;
      const nextTo = pickNextNode(carAdj, v.fromId, v.toId);
      v.fromId = v.toId;
      v.toId = nextTo;
      const a = net.carNodes[v.fromId];
      const b = net.carNodes[v.toId];
      v.segLen = a && b ? Math.max(1, distPct(a, b)) : 10;
      v.progress = Math.min(v.segLen * 0.9, overshoot);
    }
  }

  for (const w of walkers) {
    if (w.pauseTimer > 0) {
      w.pauseTimer = Math.max(0, w.pauseTimer - dtSec);
      if (w.pauseTimer === 0) w.pausedSpotHint = false;
      continue;
    }

    // Occasional roadside stop (look at phone / traffic light)
    if (Math.random() < 0.045 * dtSec) {
      w.pauseTimer = 1.6 + Math.random() * 1.9;
      w.pausedSpotHint = true;
      continue;
    }

    w.progress += w.speed * speedScale * dtSec;
    if (w.progress >= w.segLen) {
      const overshoot = w.progress - w.segLen;
      if (Math.random() < 0.25) {
        w.pauseTimer = 1.4 + Math.random() * 1.8;
        w.pausedSpotHint = true;
      }
      const nextTo = pickNextNode(walkAdj, w.fromId, w.toId);
      w.fromId = w.toId;
      w.toId = nextTo;
      const a = net.walkNodes[w.fromId];
      const b = net.walkNodes[w.toId];
      w.segLen = a && b ? Math.max(0.8, distPct(a, b)) : 6;
      w.progress = Math.min(w.segLen * 0.9, overshoot);
    }
  }
}

export function getVehicleRenderCoords(
  v: AmbientVehicleState,
  net: RoadNetworkDef,
): { x: number; y: number; angleDeg: number } {
  const a = net.carNodes[v.fromId] ?? [50, 50];
  const b = net.carNodes[v.toId] ?? [50, 50];
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.max(0.001, Math.hypot(dx, dy));
  const t = Math.min(1, Math.max(0, v.progress / Math.max(0.001, v.segLen)));

  // Screen right-hand lane normal for (dx, dy) in +x right / +y down coordinates is (-dy, dx)
  const rx = -dy / len;
  const ry = dx / len;
  return {
    x: a[0] + dx * t + rx * net.laneOffset,
    y: a[1] + dy * t + ry * net.laneOffset,
    angleDeg: (Math.atan2(dy, dx) * 180) / Math.PI,
  };
}

export function getWalkerRenderCoords(
  w: AmbientWalkerState,
  net: RoadNetworkDef,
): { x: number; y: number; facingLeft: boolean } {
  const a = net.walkNodes[w.fromId] ?? [50, 50];
  const b = net.walkNodes[w.toId] ?? [50, 50];
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.max(0.001, Math.hypot(dx, dy));
  const t = Math.min(1, Math.max(0, w.progress / Math.max(0.001, w.segLen)));
  const nx = -dy / len;
  const ny = dx / len;
  return {
    x: a[0] + dx * t + nx * w.offsetJitter,
    y: a[1] + dy * t + ny * w.offsetJitter,
    facingLeft: dx < -0.1,
  };
}
