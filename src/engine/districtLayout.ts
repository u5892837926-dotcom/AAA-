import type { RoadNetworkDef, LocationDef } from '../types/game';
import { isHeroPosWalkable, type WorldNpcEntity } from './rpgWorld';
import {
  getVehicleRenderCoords,
  getWalkerRenderCoords,
  type AmbientVehicleState,
  type AmbientWalkerState,
  type Point2D,
} from './roadGraph';

export function movingVehicles(
  net: RoadNetworkDef,
  cars: AmbientVehicleState[],
  walkers: AmbientWalkerState[],
  hero: { x: number; y: number },
) {
  const people = [hero, ...walkers.map((w) => getWalkerRenderCoords(w, net))];
  const poses = cars.map((car) => getVehicleRenderCoords(car, net));
  return cars.filter((_, i) => {
    const { x, y, angleDeg } = poses[i],
      theta = (angleDeg * Math.PI) / 180;
    const dx = Math.cos(theta),
      dy = Math.sin(theta);
    function ahead(p: { x: number; y: number }, limit: number) {
      const a = (p.x - x) * dx + (p.y - y) * dy;
      return (
        a >= 0 && a < limit && Math.abs((p.y - y) * dx - (p.x - x) * dy) < 0.97
      );
    }
    return (
      !people.some((p) => ahead(p, 3.2)) &&
      !poses.some(
        (p, k) => i !== k && p.angleDeg === angleDeg && ahead(p, 4.65),
      )
    );
  });
}
export const zoomHD = 68 / 36;
export const sampleRooms = new Set([
  'urban_village',
  'old_town',
  'night_market',
]);
export const streetGrid = { x: 36, y: 44 };
export const roomGrid = { x: 6.45, y: 4.25 };

export function projectHD(x: number, y: number, grid = streetGrid): Point2D {
  return [
    (x * grid.x + 0.36 * y * grid.y) * zoomHD,
    0.62 * y * grid.y * zoomHD,
  ];
}
export function unprojectHD(u: number, v: number, grid = streetGrid): Point2D {
  const y = v / (0.62 * grid.y * zoomHD);
  return [(u / zoomHD - 0.36 * y * grid.y) / grid.x, y];
}

// Add approaches to the facing shopfronts on the two east-west roads.
// Keep the original sidewalks, crossing nodes and saved location ids intact.
export function businessStreets(net: RoadNetworkDef): RoadNetworkDef {
  const walkNodes = { ...net.walkNodes },
    walkEdges = [...net.walkEdges],
    locationNodeMap = { ...net.locationNodeMap };
  function entrance(id: string, point: Point2D, from: string, to: string) {
    const key = 'door_' + id;
    locationNodeMap[id] = key;
    walkNodes[key] = point;
    walkEdges.push([from, key], [key, to]);
  }
  walkNodes.uv_NW = [4, 70.4];
  walkEdges.push(['uv_NW', 'SW_W_edge2S']);
  entrance('urban_village', [16, 70.4], 'SW_SW_W', 'uv_NW');
  entrance('old_town', [13, 39.5], 'SW_W_edge1', 'SW_ind_gate');
  entrance('night_market', [58, 70.4], 'SW_comm_S', 'SW_SE_W');
  // Split the warehouse lot along its public access lane. The original
  // dock waypoint was enclosed by the same polygon as the factory.
  const buildingPolygons = net.buildingPolygons.slice(1);
  function lot(x1: number, y1: number, x2: number, y2: number) {
    buildingPolygons.push([
      [x1, y1],
      [x2, y1],
      [x2, y2],
      [x1, y2],
    ]);
  }
  lot(0, 0, 30, 13);
  lot(0, 13, 17, 19);
  lot(0, 19, 30, 36);
  return { ...net, walkNodes, walkEdges, locationNodeMap, buildingPolygons };
}

// Keep scheduled contacts on the walkable apron of their host building.
export function atShopfronts(
  npcs: WorldNpcEntity[],
  places: LocationDef[],
  net: RoadNetworkDef,
) {
  const used: Point2D[] = [];
  return npcs.map((n) => {
    const loc = places.find((l) => l.id === n.locationId);
    if (!loc) return n;
    for (const dx of [-3.6, 3.9, -6.2, 6.5, -2.1, 2.1]) {
      const p: Point2D = [loc.x + dx, loc.y + 0.24];
      if (
        !isHeroPosWalkable(p, net) ||
        used.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 1.4) ||
        places.some((l) => Math.hypot(l.x - p[0], l.y - p[1]) < 1.6)
      )
        continue;
      used.push(p);
      return { ...n, x: p[0], y: p[1] };
    }
    return n;
  });
}
