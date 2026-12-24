import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import {
  businessStreets,
  projectHD,
  unprojectHD,
  roomGrid,
  streetGrid,
  sampleRooms,
  zoomHD,
} from './districtLayout';
import { findShortestNodePath } from './roadGraph';
import { isHeroPosWalkable, segmentHitsBuilding } from './rpgWorld';
import { findInteriorPath, isInteriorPosWalkable } from './interiorEngine';
import type { RoadNetworkDef, InteriorDef } from '../types/game';

const data = (n: string) =>
  JSON.parse(readFileSync('public/data/' + n + '.json', 'utf8'));
it('keeps projected clicks aligned with the street and indoor feet', () => {
  for (const grid of [roomGrid, streetGrid])
    for (const x of [0, 13, 51, 98])
      for (const y of [4, 37, 81, 94]) {
        const p = projectHD(x, y, grid);
        const q = unprojectHD(...p, grid);
        expect(q[0]).toBeCloseTo(x);
        expect(q[1]).toBeCloseTo(y);
      }
  expect(zoomHD * 36).toBe(68);
});
it('connects all twelve entrances without rewriting the saved network', () => {
  const net: RoadNetworkDef = data('roads_business'),
    district = businessStreets(net);
  expect(net).toEqual(data('roads_business'));
  const doors = Object.values(district.locationNodeMap);
  expect(doors).toHaveLength(12);
  for (const id of doors) {
    expect(isHeroPosWalkable(district.walkNodes[id], district), id).toBe(true);
    const path = findShortestNodePath(
      district.walkNodes,
      district.walkEdges,
      'door_urban_village',
      id,
    );
    expect(path.at(-1)).toBe(id);
    for (let i = 1; i < path.length; i++)
      expect(
        segmentHitsBuilding(
          district.walkNodes[path[i - 1]],
          district.walkNodes[path[i]],
          district,
        ),
        path[i],
      ).toBe(false);
  }
});
it('can reach the existing interactions in each of the three rooms', () => {
  const rooms: InteriorDef[] = data('interiors').filter((r: InteriorDef) =>
    sampleRooms.has(r.id),
  );
  expect(rooms).toHaveLength(3);
  for (const room of rooms)
    for (const spot of room.hotspots) {
      const path = findInteriorPath(room.spawnPos, [spot.x, spot.y], room);
      const end = path.at(-1)!;
      expect(isInteriorPosWalkable(end, room), spot.id).toBe(true);
      expect(Math.hypot(end[0] - spot.x, end[1] - spot.y)).toBeLessThan(9);
    }
});
