import { readFileSync } from 'node:fs';
import { expect, it, vi } from 'vitest';

const mockSink = vi.hoisted(() => ({
  texts: [] as string[],
  rects: 0,
  boxes: 0,
  grounds: 0,
  planes: 0,
  tiles: 0,
  lobes: 0,
  halos: 0,
  sandboxFlags: [] as boolean[],
  ctx: null as CanvasRenderingContext2D | null,
}));

vi.mock('../street', () => {
  const noop = () => {};
  const brush = {
    material: {
      alleys: { naturalWidth: 0, width: 0, height: 0 },
      cafe: { naturalWidth: 0, width: 0, height: 0 },
      paving: { naturalWidth: 0 },
      wood: { naturalWidth: 0 },
      brick: { naturalWidth: 0 },
      tile: { naturalWidth: 0 },
      snacks: { naturalWidth: 0 },
      drinks: { naturalWidth: 0 },
      rug: { naturalWidth: 0 },
      foliage: { naturalWidth: 0 },
      props: { naturalWidth: 0 },
    },
    rect: () => {
      mockSink.rects += 1;
    },
    box: () => {
      mockSink.boxes += 1;
    },
    ground: () => {
      mockSink.grounds += 1;
    },
    plane: () => {
      mockSink.planes += 1;
    },
    tile: () => {
      mockSink.tiles += 1;
    },
    prop: noop,
    shade: noop,
    textAt: (text: string) => {
      mockSink.texts.push(String(text));
    },
    line: noop,
    stamp: noop,
    halo: () => {
      mockSink.halos += 1;
    },
    ring: noop,
    focus: noop,
    books: noop,
    carton: noop,
    counter: noop,
    cup: noop,
    person: noop,
    organicLobe: () => {
      mockSink.lobes += 1;
    },
    noise: (n: number) => Math.abs(Math.sin(n * 12.9898) * 43758.5453) % 1,
  };
  return {
    brush,
    bindStreet: (
      ctx: CanvasRenderingContext2D,
      _timeSec: number,
      _phase: string,
      _wet: boolean,
      _indoor: boolean,
      _umbrella = 0,
      useSandbox = false,
    ) => {
      mockSink.ctx = ctx;
      mockSink.sandboxFlags.push(Boolean(useSandbox));
    },
  };
});

vi.mock('./districtRenderer', () => ({
  figure: (_path: string, _idx: number, x: number, y: number, facing: string, moving: boolean) => ({
    x,
    y,
    facing,
    moving,
    stride: 0,
  }),
}));

import {
  businessStreets,
  districtSigns,
  projectHD,
  unprojectHD,
  roomGrid,
  streetGrid,
  sampleRooms,
  zoomHD,
} from './districtLayout';
import { ROOM_RENDERERS, isSandboxRoom, renderDistrictRoom } from './districtRooms';
import {
  projectSandboxRoom,
  roomPctToWorld,
  sandboxRoomActorBoost,
  sandboxRoomCamera,
  sandboxRoomScale,
  unprojectSandboxRoom,
  worldToRoomPct,
} from './rooms/roomPrimitives';
import { sandboxScaleFor } from './streetMotion';
import { sandboxScale } from '../streetVehicles';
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
it('can reach the existing interactions in all district rooms', () => {
  const rooms: InteriorDef[] = data('interiors').filter((r: InteriorDef) =>
    sampleRooms.has(r.id),
  );
  expect(rooms).toHaveLength(20);
  for (const room of rooms)
    for (const spot of room.hotspots) {
      const path = findInteriorPath(room.spawnPos, [spot.x, spot.y], room);
      const end = path.at(-1)!;
      expect(isInteriorPosWalkable(end, room), spot.id).toBe(true);
      expect(Math.hypot(end[0] - spot.x, end[1] - spot.y)).toBeLessThan(9);
    }
});

function createMockCtx() {
  const texts: string[] = [];
  const fills: string[] = [];
  const noop = () => {};
  const grad = { addColorStop: noop };
  const ctx = {
    canvas: { width: 1440, height: 900 },
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    font: '',
    textAlign: 'left',
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    imageSmoothingEnabled: false,
    filter: 'none',
    save: noop,
    restore: noop,
    translate: noop,
    scale: noop,
    rotate: noop,
    transform: noop,
    setTransform: noop,
    beginPath: noop,
    closePath: noop,
    moveTo: noop,
    lineTo: noop,
    arc: noop,
    ellipse: noop,
    bezierCurveTo: noop,
    fill: noop,
    stroke: noop,
    clip: noop,
    rect: noop,
    clearRect: noop,
    strokeRect: noop,
    drawImage: noop,
    createPattern: () => ({ setTransform: noop }),
    createLinearGradient: () => grad,
    createRadialGradient: () => grad,
    fillRect: () => {
      fills.push(String(ctx.fillStyle));
    },
    fillText: (text: string) => {
      texts.push(String(text));
    },
  };
  return { ctx: ctx as unknown as CanvasRenderingContext2D, texts, fills };
}

it('registers independent scene renderers for bar, delivery_hub, hospital and all 17 interiors', () => {
  const expectedIds = Object.keys(districtSigns);
  expect(expectedIds).toHaveLength(17);
  for (const id of expectedIds) {
    expect(typeof ROOM_RENDERERS[id], id).toBe('function');
  }
  expect(ROOM_RENDERERS.bar).not.toBe(ROOM_RENDERERS.delivery_hub);
  expect(ROOM_RENDERERS.bar).not.toBe(ROOM_RENDERERS.hospital);
  expect(ROOM_RENDERERS.delivery_hub).not.toBe(ROOM_RENDERERS.hospital);
  expect(new Set(expectedIds.map((id) => ROOM_RENDERERS[id])).size).toBe(17);
});

it('renders all 20 interiors without throwing and produces distinct signage for bar, delivery_hub, and hospital', () => {
  const rooms: InteriorDef[] = data('interiors');
  expect(rooms).toHaveLength(20);
  const signsById: Record<string, string[]> = {};
  for (const room of rooms) {
    mockSink.texts.length = 0;
    mockSink.rects = 0;
    mockSink.boxes = 0;
    mockSink.grounds = 0;
    const mock = createMockCtx();
    expect(() =>
      renderDistrictRoom(
        {
          ctx: mock.ctx,
          width: 1440,
          height: 900,
          timeSec: 1.5,
          dayPhase: room.id === 'bar' || room.id === 'club' ? 'night' : 'day',
          interior: room,
          hero: {
            x: room.spawnPos[0],
            y: room.spawnPos[1],
            facing: 'up',
            isMoving: false,
            wealthTier: 0,
            originId: 'urban_village_youth',
            accentColor: '#2ae8dc',
          },
          npcs: [],
          nearest: null,
          walkPath: [],
          walkDest: null,
        },
        0,
        0,
        false,
      ),
    ).not.toThrow();
    signsById[room.id] = [...mockSink.texts];
  }
  expect(signsById.bar.join('|')).toContain('暮色霓虹酒吧');
  expect(signsById.bar.join('|')).not.toContain('江岸码头');
  expect(signsById.delivery_hub.join('|')).toContain('蓝黄骑士');
  expect(signsById.delivery_hub.join('|')).toContain('自助换电柜');
  expect(signsById.delivery_hub.join('|')).not.toContain('江岸码头');
  expect(signsById.hospital.join('|')).toContain('中心医院');
  expect(signsById.hospital.join('|')).toContain('取药窗口');
  expect(signsById.bar.join('|')).not.toBe(signsById.delivery_hub.join('|'));
});

it('zooms out sandbox rooms to full-room diorama scale while matching Dongqiao Street actor height', () => {
  const streetScale = sandboxScaleFor({ width: 1440, height: 900 });
  const scale = sandboxRoomScale(1440, 900);
  const actorBoost = sandboxRoomActorBoost(1440, 900);
  expect(scale).toBeCloseTo(1.2, 8);
  expect(scale).toBeLessThan(streetScale);
  expect(actorBoost * scale).toBeCloseTo(streetScale, 8);
  expect(Math.round(sandboxScale.person * actorBoost * scale)).toBe(84);

  const [pctX, pctY] = worldToRoomPct(0, 310);
  expect(roomPctToWorld(pctX, pctY)).toEqual({ x: 0, y: 310 });
  const spawnCam = sandboxRoomCamera(1440, 900, 50, 81);
  expect(spawnCam.scale).toBeCloseTo(scale, 8);
  // All 4 room diorama extremes (u: -420..621.6, v: -200..367.2) stay inside HUD-safe frame
  expect(spawnCam.tx + -420 * spawnCam.scale).toBeGreaterThanOrEqual(20);
  expect(spawnCam.tx + 621.6 * spawnCam.scale).toBeLessThanOrEqual(1420);
  expect(spawnCam.ty + -200 * spawnCam.scale).toBeGreaterThanOrEqual(84);
  expect(spawnCam.ty + 367.2 * spawnCam.scale).toBeLessThanOrEqual(834);

  for (const x of [0, 12, 50, 88, 100]) {
    for (const y of [16, 24, 56, 81, 96]) {
      const [u, v] = projectSandboxRoom(x, y, scale);
      const [rx, ry] = unprojectSandboxRoom(u, v, scale);
      expect(rx).toBeCloseTo(x, 6);
      expect(ry).toBeCloseTo(y, 6);
    }
  }
});

it('enables sandbox 43-unit paper-doll scale, real textures, and light pools across all 17 rooms', () => {
  const expectedIds = Object.keys(districtSigns);
  const rooms: InteriorDef[] = data('interiors');
  for (const id of expectedIds) {
    expect(isSandboxRoom(id), id).toBe(true);
    const room = rooms.find((r) => r.id === id)!;
    mockSink.sandboxFlags.length = 0;
    mockSink.planes = 0;
    mockSink.tiles = 0;
    mockSink.lobes = 0;
    mockSink.halos = 0;
    const mock = createMockCtx();
    renderDistrictRoom(
      {
        ctx: mock.ctx,
        width: 1440,
        height: 900,
        timeSec: 0,
        dayPhase: 'day',
        clockMinutes: 720,
        interior: room,
        hero: {
          x: room.spawnPos[0],
          y: room.spawnPos[1],
          facing: 'up',
          isMoving: false,
          wealthTier: 0,
          originId: 'urban_village_youth',
          accentColor: '#edbf68',
        },
        npcs: [],
        nearest: null,
        walkPath: [],
        walkDest: null,
      },
      510,
      220,
      false,
    );
    expect(mockSink.sandboxFlags, id).toEqual([true]);
    expect(mockSink.planes + mockSink.tiles, id).toBeGreaterThan(0);
    expect(mockSink.lobes + mockSink.halos, id).toBeGreaterThan(0);
  }
});

it('renders all 17 rooms cleanly for legacy saves omitting optional clockMinutes', () => {
  const expectedIds = Object.keys(districtSigns);
  const rooms: InteriorDef[] = data('interiors');
  for (const id of expectedIds) {
    const room = rooms.find((r) => r.id === id)!;
    const mock = createMockCtx();
    expect(() =>
      renderDistrictRoom(
        {
          ctx: mock.ctx,
          width: 1440,
          height: 900,
          timeSec: 2,
          dayPhase: 'night',
          interior: room,
          hero: {
            x: room.spawnPos[0],
            y: room.spawnPos[1],
            facing: 'down',
            isMoving: false,
            wealthTier: 0,
            originId: 'urban_village_youth',
            accentColor: '#edbf68',
          },
          npcs: [],
          nearest: null,
          walkPath: [],
          walkDest: null,
        },
        510,
        220,
        false,
      ),
    ).not.toThrow();
  }
});
