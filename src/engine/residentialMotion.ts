import { expand, laneAt, streetLanes, type Box, type Point } from './streetMotion';

export const RESIDENTIAL_BOUNDS: Box = { x0: -680, x1: 680, y0: 14, y1: 420 };
export const RESIDENTIAL_SPAWN: Point = { x: 0, y: 345 };
export const RESIDENTIAL_HOME_DOOR: Point = { x: 180, y: 42 };
export const RESIDENTIAL_LANDLORD_DOOR: Point = { x: -120, y: 42 };
export const RESIDENTIAL_KIOSK_POS: Point = { x: 460, y: 42 };

export const RESIDENTIAL_BUILDINGS = [
  { id: 'building1', label: '1号楼', sub: '陈姐自建房', centerX: -420, width: 220, floors: 4 },
  { id: 'building2', label: '2号楼', sub: '陈姐招租 · 梅姨住二楼', centerX: -120, width: 224, floors: 4 },
  { id: 'building3', label: '3号楼', sub: '顶楼单间 · 秦伯住一楼', centerX: 180, width: 224, floors: 4 },
] as const;

export const RESIDENTIAL_KIOSK = {
  id: 'kiosk',
  label: '马叔小卖部',
  sub: '烟酒日杂 · 快递代收',
  centerX: 460,
  width: 178,
  floors: 2,
} as const;

export interface ResidentialPropDef {
  id: 'rack_west' | 'rack_east' | 'ebike_shed' | 'chess_corner' | 'trash_station';
  label: string;
  box: Box;
}

export const RESIDENTIAL_PROP_BOXES: readonly ResidentialPropDef[] = [
  { id: 'rack_west', label: '晾衣杆', box: { x0: -300, x1: -220, y0: 155, y1: 182 } },
  { id: 'rack_east', label: '晾衣杆', box: { x0: 10, x1: 90, y0: 155, y1: 182 } },
  { id: 'ebike_shed', label: '电动车棚', box: { x0: -540, x1: -395, y0: 245, y1: 305 } },
  { id: 'chess_corner', label: '老人下棋点', box: { x0: -145, x1: -35, y0: 255, y1: 325 } },
  { id: 'trash_station', label: '垃圾分类站', box: { x0: 365, x1: 500, y0: 245, y1: 305 } },
] as const;

export const RESIDENTIAL_SOLIDS: Box[] = RESIDENTIAL_PROP_BOXES.map((p) => expand(p.box));

export type NeighborNpcId = 'neighbor_qin' | 'neighbor_mei' | 'neighbor_ma';

export interface ActiveNeighborPos {
  id: NeighborNpcId;
  name: string;
  x: number;
  y: number;
}

export interface ResidentialProximity {
  canExitToStreet: boolean;
  nearHomeDoor: boolean;
  nearLandlordBoard: boolean;
  nearKiosk: boolean;
  nearestNeighbor: ActiveNeighborPos | null;
}

/** Returns alley index 0..4 when standing at the back gate of an alley on Dongqiao Street. */
export function isAtAlleyPortal(x: number, y: number): number | null {
  if (y > -185) return null;
  const axis = laneAt({ x, y }, streetLanes);
  if (axis === undefined) return null;
  const idx = streetLanes.indexOf(axis);
  return idx >= 0 ? idx : null;
}

/** Compute world spawn inside a Dongqiao alley when returning from the residential district. */
export function alleyReturnPoint(alleyIndex: number): Point {
  const clamped = Math.max(0, Math.min(streetLanes.length - 1, alleyIndex));
  const y = -150;
  return { x: streetLanes[clamped] - 0.36 * y, y };
}

export function resolveResidentialProximity(
  x: number,
  y: number,
  activeNeighbors: readonly ActiveNeighborPos[] = [],
): ResidentialProximity {
  const canExitToStreet = Math.abs(x) <= 78 && y >= 355;
  const nearHomeDoor = Math.abs(x - RESIDENTIAL_HOME_DOOR.x) <= 56 && y <= 76;
  const nearLandlordBoard = Math.abs(x - RESIDENTIAL_LANDLORD_DOOR.x) <= 58 && y <= 76;
  const nearKiosk = Math.abs(x - RESIDENTIAL_KIOSK_POS.x) <= 68 && y <= 92;

  let nearestNeighbor: ActiveNeighborPos | null = null;
  let bestDist = 62 + 1e-6;
  for (const n of activeNeighbors) {
    const d = Math.hypot(x - n.x, y - n.y);
    if (d <= bestDist) {
      bestDist = d;
      nearestNeighbor = n;
    }
  }

  return {
    canExitToStreet,
    nearHomeDoor,
    nearLandlordBoard,
    nearKiosk,
    nearestNeighbor,
  };
}
