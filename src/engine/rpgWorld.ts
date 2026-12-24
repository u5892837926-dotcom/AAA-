import type {
  DayPhase,
  GameConfigBundle,
  LocationDef,
  MapId,
  NpcDef,
  RoadNetworkDef,
  TrashNode,
} from '../types/game';
import { clamp } from './formatters';
import { DIORAMA_BUILDINGS } from './dioramaBuildings';
import { projectWorldPoint } from './perspective';
import {
  distPct,
  findNearestNode,
  findShortestNodePath,
  isPointInAnyBuilding,
  type HeroWalkPathResult,
  type Point2D,
} from './roadGraph';
import { NPC_SCHEDULE_MAP, resolveScheduledLocationForNpc } from './worldClock';

export type HeroFacingDir = 'down' | 'up' | 'left' | 'right';

export interface WorldNpcEntity {
  npc: NpcDef;
  locationId: string;
  x: number;
  y: number;
  shirtColor: string;
  accentColor: string;
}

export type NearbyInteractable =
  | { kind: 'trash'; dist: number; x: number; y: number; trash: TrashNode; prompt: string }
  | { kind: 'npc'; dist: number; x: number; y: number; worldNpc: WorldNpcEntity; prompt: string }
  | { kind: 'portal'; dist: number; x: number; y: number; targetMap: MapId; prompt: string }
  | { kind: 'location'; dist: number; x: number; y: number; location: LocationDef; prompt: string };

const HERO_FOOT_OFFSETS: Point2D[] = [
  [0, 0],
  [-0.85, 0],
  [0.85, 0],
  [0, -0.95],
  [0, 0.95],
];

const NPC_PREFERRED_LOCATION: Record<string, Record<MapId, string>> = {
  landlord: { business: 'urban_village', living: 'low_residence' },
  old_thief: { business: 'urban_village', living: 'low_residence' },
  district_cop: { business: 'police_station', living: 'upscale_residence' },
  underground_boss: { business: 'dock_suburb', living: 'club' },
  partner: { business: 'industrial_park', living: 'delivery_hub' },
  angel_investor: { business: 'cbd_office', living: 'upscale_residence' },
  mystery_patron: { business: 'cbd_office', living: 'park' },
  tabloid_reporter: { business: 'city_plaza', living: 'bar' },
  rival: { business: 'commercial_street', living: 'club' },
  old_classmate: { business: 'old_town', living: 'bar' },
  street_customer: { business: 'night_market', living: 'park' },
  auntie_wang: { business: 'night_market', living: 'low_residence' },
  dr_li: { business: 'hospital', living: 'park' },
  brother_biao: { business: 'commercial_street', living: 'club' },
  sister_hong: { business: 'night_market', living: 'bar' },
  station_master_liu: { business: 'industrial_park', living: 'delivery_hub' },
  master_sun: { business: 'urban_village', living: 'waste_yard' },
  manager_zhou: { business: 'cbd_office', living: 'upscale_residence' },
  captain_ma: { business: 'urban_village', living: 'low_residence' },
  teacher_he: { business: 'university_town', living: 'park' },
  old_hai: { business: 'dock_suburb', living: 'waste_yard' },
  director_zheng: { business: 'industrial_park', living: 'delivery_hub' },
  manager_fang: { business: 'cbd_office', living: 'upscale_residence' },
  heipi: { business: 'old_town', living: 'club' },
  earring_bro: { business: 'commercial_street', living: 'bar' },
  fortune_chen: { business: 'old_town', living: 'park' },
  coach_zhuang: { business: 'commercial_street', living: 'stadium' },
};

const FACTION_COLORS: Record<string, { shirt: string; accent: string }> = {
  official: { shirt: '#1d4ed8', accent: '#38bdf8' },
  underground: { shirt: '#6b21a8', accent: '#ff3e8a' },
  capital: { shirt: '#1e3a5f', accent: '#fbbf24' },
  media: { shirt: '#0f766e', accent: '#2ae8dc' },
  street: { shirt: '#b45309', accent: '#4ade80' },
  civil: { shirt: '#0f766e', accent: '#5eead4' },
  gray: { shirt: '#92400e', accent: '#fbbf24' },
  illegal: { shirt: '#881337', accent: '#fb7185' },
};

export function isHeroPosWalkable(pt: Point2D, net?: RoadNetworkDef): boolean {
  const [x, y] = pt;
  if (x < 1.6 || x > 98.4 || y < 3.0 || y > 97.4) return false;
  if (!net || net.buildingPolygons.length === 0) return true;

  for (const [ox, oy] of HERO_FOOT_OFFSETS) {
    if (isPointInAnyBuilding([x + ox, y + oy], net.buildingPolygons)) {
      return false;
    }
  }
  return true;
}

export function nudgeToWalkable(pt: Point2D, net?: RoadNetworkDef): Point2D {
  const clamped: Point2D = [clamp(pt[0], 2, 98), clamp(pt[1], 3.5, 97)];
  if (isHeroPosWalkable(clamped, net)) return clamped;

  const rings = [1.5, 3, 5, 7.5, 10, 14, 18];
  const dirs = 16;
  for (const r of rings) {
    for (let i = 0; i < dirs; i++) {
      const ang = (i / dirs) * Math.PI * 2;
      const cand: Point2D = [
        clamp(clamped[0] + Math.cos(ang) * r, 2, 98),
        clamp(clamped[1] + Math.sin(ang) * r, 3.5, 97),
      ];
      if (isHeroPosWalkable(cand, net)) return cand;
    }
  }

  if (net) {
    let bestWalkable: Point2D | null = null;
    let bestDist = Infinity;
    for (const coord of Object.values(net.walkNodes)) {
      const p: Point2D = [coord[0], coord[1]];
      if (isHeroPosWalkable(p, net)) {
        const d = distPct(clamped, p);
        if (d < bestDist) {
          bestDist = d;
          bestWalkable = p;
        }
      }
    }
    if (bestWalkable) return bestWalkable;
  }
  return clamped;
}

export function getLocationStandPoint(
  loc: LocationDef,
  net?: RoadNetworkDef,
): Point2D {
  if (net) {
    const gateId = net.locationNodeMap[loc.id];
    const gate = gateId ? net.walkNodes[gateId] : undefined;
    if (gate) {
      if (isHeroPosWalkable([gate[0], gate[1]], net)) {
        return [gate[0], gate[1]];
      }
      return nudgeToWalkable([gate[0], gate[1]], net);
    }
  }
  return nudgeToWalkable([loc.x, loc.y], net);
}

/**
 * Separable axis collision sliding along building polygons so player glides cleanly along storefronts.
 */
export function trySlideMoveHero(
  from: Point2D,
  dx: number,
  dy: number,
  net?: RoadNetworkDef,
): Point2D {
  let x = from[0];
  let y = from[1];

  const tryX: Point2D = [clamp(x + dx, 1.8, 98.2), y];
  if (isHeroPosWalkable(tryX, net)) {
    x = tryX[0];
  }

  const tryY: Point2D = [x, clamp(y + dy, 3.2, 97.2)];
  if (isHeroPosWalkable(tryY, net)) {
    y = tryY[1];
  }

  return [x, y];
}

export function segmentHitsBuilding(
  a: Point2D,
  b: Point2D,
  net?: RoadNetworkDef,
): boolean {
  if (!net || net.buildingPolygons.length === 0) return false;
  const dist = distPct(a, b);
  const steps = Math.max(2, Math.ceil(dist / 1.4));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const pt: Point2D = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    if (!isHeroPosWalkable(pt, net)) return true;
  }
  return false;
}

export function findRpgGroundPath(
  net: RoadNetworkDef | undefined,
  fromPt: Point2D,
  rawTargetPt: Point2D,
): HeroWalkPathResult {
  const safeFrom = isHeroPosWalkable(fromPt, net) ? fromPt : nudgeToWalkable(fromPt, net);
  const safeTarget = isHeroPosWalkable(rawTargetPt, net)
    ? rawTargetPt
    : nudgeToWalkable(rawTargetPt, net);

  const directDist = distPct(safeFrom, safeTarget);
  if (!net || (!segmentHitsBuilding(safeFrom, safeTarget, net) && directDist <= 28)) {
    return {
      points: [safeFrom, safeTarget],
      totalDist: directDist,
    };
  }

  const startGate = findNearestNode(safeFrom, net.walkNodes);
  const endGate = findNearestNode(safeTarget, net.walkNodes);
  if (!startGate || !endGate) {
    return { points: [safeFrom, safeTarget], totalDist: directDist };
  }

  const nodeIds = findShortestNodePath(
    net.walkNodes,
    net.walkEdges,
    startGate,
    endGate,
  );
  const raw: Point2D[] = [safeFrom];
  for (const id of nodeIds) {
    const c = net.walkNodes[id];
    if (c) raw.push([c[0], c[1]]);
  }
  raw.push(safeTarget);

  // Prune redundant tiny hops & smooth collinear starts
  const points: Point2D[] = [];
  for (const p of raw) {
    const last = points[points.length - 1];
    if (!last || distPct(last, p) > 0.35) {
      points.push(p);
    }
  }
  if (points.length < 2) {
    points.push(safeTarget);
  }

  let totalDist = 0;
  for (let i = 1; i < points.length; i++) {
    totalDist += distPct(points[i - 1], points[i]);
  }
  return { points, totalDist };
}

export function buildMapNpcEntities(
  mapId: MapId,
  config: GameConfigBundle,
  net?: RoadNetworkDef,
  dayPhase: DayPhase = 'day',
): WorldNpcEntity[] {
  const mapLocs = config.locations.filter((l) => l.mapId === mapId);
  const placedNpcs = new Set<string>();
  const entities: WorldNpcEntity[] = [];

  for (const npc of config.npcs) {
    const hasPhaseSchedule = Boolean(NPC_SCHEDULE_MAP[npc.id]?.[dayPhase]);
    const schedLoc = resolveScheduledLocationForNpc(npc, mapId, dayPhase, mapLocs);
    const preferredLocId = NPC_PREFERRED_LOCATION[npc.id]?.[mapId];
    const hostLoc = hasPhaseSchedule
      ? schedLoc
      : (schedLoc ??
        mapLocs.find((l) => l.id === preferredLocId && l.npcIds.includes(npc.id)) ??
        mapLocs.find((l) => l.npcIds.includes(npc.id)));

    if (!hostLoc || placedNpcs.has(npc.id)) continue;
    placedNpcs.add(npc.id);

    const stand = getLocationStandPoint(hostLoc, net);
    const sameSpotCount = entities.filter((e) => e.locationId === hostLoc.id).length;
    const xSign = sameSpotCount % 2 === 0 ? -1 : 1;

    // Candidate ring search prioritizing south/side open sidewalks so co-located NPCs never stack,
    // tuck behind building rooftops, or collide with entrance prompts / plaques
    const buildings = DIORAMA_BUILDINGS[mapId] ?? [];
    const isBehindExtrudedRoof = (pt: Point2D): boolean =>
      buildings.some(
        (b) =>
          b.style !== 'plaza_fountain' &&
          pt[0] >= b.x1 - 2.0 &&
          pt[0] <= b.x2 + 2.0 &&
          pt[1] < b.yAnchor + 0.8 &&
          pt[1] >= Math.max(0, b.y1 - b.heightPct * 0.6),
      );

    const candidates: Point2D[] = [];
    for (const r of [5.5, 8.2, 11.0, 14.0, 17.5, 21.5]) {
      const sideAngles =
        xSign < 0
          ? [0.35, 0.78, 1.25, 1.75, 2.35, 2.8, 0.05, 3.05]
          : [2.78, 2.35, 1.85, 1.35, 0.85, 0.4, 3.05, 0.05];
      for (const ang of sideAngles) {
        candidates.push([
          clamp(stand[0] + Math.cos(ang) * r, 3.2, 96.8),
          clamp(stand[1] + Math.sin(ang) * (r * 0.72), 4.2, 95.8),
        ]);
      }
      for (let i = 0; i < 16; i++) {
        const ang = (i / 16) * Math.PI * 2 + (xSign < 0 ? 0.25 : 2.9);
        candidates.push([
          clamp(stand[0] + Math.cos(ang) * r, 3.2, 96.8),
          clamp(stand[1] + Math.sin(ang) * (r * 0.72), 4.2, 95.8),
        ]);
      }
    }
    if (net) {
      for (const coord of Object.values(net.walkNodes)) {
        candidates.push([coord[0], coord[1]]);
      }
    }

    const walkableCands = candidates.filter((cand) => isHeroPosWalkable(cand, net));
    const checkPeersOk = (cand: Point2D, minWorld: number, minProj: number): boolean => {
      const pCand = projectWorldPoint(cand[0], cand[1]);
      return entities.every((e) => {
        if (distPct(cand, [e.x, e.y]) < minWorld) return false;
        const pPeer = projectWorldPoint(e.x, e.y);
        return distPct(pCand, pPeer) >= minProj;
      });
    };

    const pickFirst = (pred: (c: Point2D) => boolean): Point2D | null =>
      walkableCands.find(pred) ?? null;

    const finalPos =
      pickFirst(
        (c) =>
          checkPeersOk(c, 7.6, 5.4) &&
          !isBehindExtrudedRoof(c) &&
          mapLocs.every((l) => distPct(c, [l.x, l.y]) >= 6.8) &&
          distPct(c, stand) >= 4.2,
      ) ??
      pickFirst(
        (c) =>
          checkPeersOk(c, 6.8, 4.8) &&
          !isBehindExtrudedRoof(c) &&
          mapLocs.every((l) => distPct(c, [l.x, l.y]) >= 6.0),
      ) ??
      pickFirst((c) => checkPeersOk(c, 6.0, 4.0) && distPct(c, [hostLoc.x, hostLoc.y]) >= 5.5) ??
      pickFirst((c) => entities.every((e) => distPct(c, [e.x, e.y]) >= 6.0)) ??
      stand;

    const palette = FACTION_COLORS[npc.faction] ?? FACTION_COLORS.street;
    entities.push({
      npc,
      locationId: hostLoc.id,
      x: finalPos[0],
      y: finalPos[1],
      shirtColor: palette.shirt,
      accentColor: palette.accent,
    });
  }

  return entities;
}

export function findNearestInteractable(
  heroPt: Point2D,
  mapId: MapId,
  locations: LocationDef[],
  worldNpcs: WorldNpcEntity[],
  trashNodes: TrashNode[],
  canCollectTrash: boolean,
  net?: RoadNetworkDef,
): NearbyInteractable | null {
  const candidates: NearbyInteractable[] = [];

  if (canCollectTrash) {
    for (const trash of trashNodes) {
      if (trash.mapId !== mapId) continue;
      const d = distPct(heroPt, [trash.x, trash.y]);
      if (d <= 5.6) {
        candidates.push({
          kind: 'trash',
          dist: d - 1.2, // Slight priority when standing right on trash
          x: trash.x,
          y: trash.y,
          trash,
          prompt: `按 E 拾取「${trash.label}」`,
        });
      }
    }
  }

  for (const w of worldNpcs) {
    const d = distPct(heroPt, [w.x, w.y]);
    if (d <= 4.4) {
      candidates.push({
        kind: 'npc',
        dist: d - 0.5,
        x: w.x,
        y: w.y,
        worldNpc: w,
        prompt: `按 E 与 ${w.npc.name.split('（')[0]} 交谈`,
      });
    }
  }

  // Edge district boundary road-sign portal
  if (mapId === 'business' && heroPt[0] >= 94.8) {
    candidates.push({
      kind: 'portal',
      dist: Math.max(0, 98.4 - heroPt[0]),
      x: 97.5,
      y: heroPt[1],
      targetMap: 'living',
      prompt: '按 E 穿过天桥前往「生活区」',
    });
  } else if (mapId === 'living' && heroPt[0] <= 5.2) {
    candidates.push({
      kind: 'portal',
      dist: Math.max(0, heroPt[0] - 1.6),
      x: 2.5,
      y: heroPt[1],
      targetMap: 'business',
      prompt: '按 E 穿过高架前往「产业区」',
    });
  }

  for (const loc of locations) {
    if (loc.mapId !== mapId) continue;
    const stand = getLocationStandPoint(loc, net);
    const dGate = distPct(heroPt, stand);
    const dBody = distPct(heroPt, [loc.x, loc.y]);
    const effDist = Math.min(dGate, dBody * 0.72);
    if (dGate <= 6.2 || dBody <= 9.0) {
      candidates.push({
        kind: 'location',
        dist: effDist,
        x: stand[0],
        y: stand[1],
        location: loc,
        prompt: `按 E 进入「${loc.name}」`,
      });
    }
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => a.dist - b.dist);
  return candidates[0];
}

export function computeCameraTransform(
  viewportW: number,
  viewportH: number,
  heroPt: Point2D,
  zoom: number,
): { tx: number; ty: number; scale: number; heroScreenX: number; heroScreenY: number } {
  const safeW = Math.max(1, viewportW);
  const safeH = Math.max(1, viewportH);
  const scale = clamp(zoom, 0.75, 1.5);
  const scaledW = safeW * scale;
  const scaledH = safeH * scale;
  const heroWorldX = (heroPt[0] / 100) * scaledW;
  const heroWorldY = (heroPt[1] / 100) * scaledH;

  let tx: number;
  let ty: number;
  if (scale <= 1) {
    tx = (safeW - scaledW) * 0.5;
    ty = (safeH - scaledH) * 0.5;
  } else {
    tx = clamp(safeW * 0.5 - heroWorldX, safeW - scaledW, 0);
    ty = clamp(safeH * 0.5 - heroWorldY, safeH - scaledH, 0);
  }

  return {
    tx,
    ty,
    scale,
    heroScreenX: tx + heroWorldX,
    heroScreenY: ty + heroWorldY,
  };
}
