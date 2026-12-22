import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { LocationDef, RoadNetworkDef } from '../types/game';
import {
  createAmbientTraffic,
  findHeroWalkPath,
  findShortestNodePath,
  getVehicleRenderCoords,
  getWalkerRenderCoords,
  isPointInAnyBuilding,
  stepAmbientTraffic,
} from './roadGraph';

function loadJson<T>(file: string): T {
  return JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), 'public/data', file), 'utf8'),
  ) as T;
}

describe('v5.1 road network & building avoidance', () => {
  const locations = loadJson<LocationDef[]>('locations.json');
  const businessNet = loadJson<RoadNetworkDef>('roads_business.json');
  const livingNet = loadJson<RoadNetworkDef>('roads_living.json');

  it('connects every location on both maps cleanly without passing car roads through buildings', () => {
    for (const net of [businessNet, livingNet]) {
      const mapLocs = locations.filter((l) => l.mapId === net.mapId);
      expect(mapLocs.length).toBeGreaterThan(0);

      for (const loc of mapLocs) {
        const gateId = net.locationNodeMap[loc.id];
        expect(gateId).toBeTruthy();
        expect(net.walkNodes[gateId]).toBeTruthy();
      }

      // Check car edge samples avoid building polygons
      for (const [u, v] of net.carEdges) {
        const a = net.carNodes[u];
        const b = net.carNodes[v];
        expect(a).toBeTruthy();
        expect(b).toBeTruthy();
        for (const t of [0.1, 0.3, 0.5, 0.7, 0.9]) {
          const px = a[0] + (b[0] - a[0]) * t;
          const py = a[1] + (b[1] - a[1]) * t;
          expect(
            isPointInAnyBuilding([px, py], net.buildingPolygons),
            `car edge ${u}->${v} @ t=${t} (${px.toFixed(1)},${py.toFixed(1)}) on ${net.mapId}`,
          ).toBe(false);
        }
      }

      // Check all pairs of locations on this map are reachable via walk network
      for (let i = 0; i < mapLocs.length; i++) {
        for (let j = i + 1; j < mapLocs.length; j++) {
          const g1 = net.locationNodeMap[mapLocs[i].id];
          const g2 = net.locationNodeMap[mapLocs[j].id];
          const pathIds = findShortestNodePath(net.walkNodes, net.walkEdges, g1, g2);
          expect(pathIds[0]).toBe(g1);
          expect(pathIds[pathIds.length - 1]).toBe(g2);

          const heroRoute = findHeroWalkPath(net, mapLocs[i], mapLocs[j]);
          expect(heroRoute.points.length).toBeGreaterThanOrEqual(3);
          expect(heroRoute.totalDist).toBeGreaterThan(0);
        }
      }
    }
  });

  it('keeps total ambient vehicles and walkers within 30 and advances them along roads', () => {
    for (const net of [businessNet, livingNet]) {
      const { vehicles, walkers } = createAmbientTraffic(net, 8, 10);
      expect(vehicles.length + walkers.length).toBeLessThanOrEqual(30);

      for (let step = 0; step < 30; step++) {
        stepAmbientTraffic(net, vehicles, walkers, 0.25, 1);
        for (const v of vehicles) {
          const rc = getVehicleRenderCoords(v, net);
          expect(Number.isFinite(rc.x) && Number.isFinite(rc.y)).toBe(true);
          expect(
            isPointInAnyBuilding([rc.x, rc.y], net.buildingPolygons),
            `vehicle ${v.id} on ${net.mapId} (${rc.x.toFixed(1)},${rc.y.toFixed(1)})`,
          ).toBe(false);
        }
        for (const w of walkers) {
          const wc = getWalkerRenderCoords(w, net);
          expect(Number.isFinite(wc.x) && Number.isFinite(wc.y)).toBe(true);
        }
      }
    }
  });
});
