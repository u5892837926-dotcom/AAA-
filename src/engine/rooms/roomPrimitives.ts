import { brush as b, bindStreet } from '../../street';
import { clearance, laneFor, laneOffset } from './ambientWalk';
import { figure } from '../districtRenderer';
import { mixColor, skyAt, type SkyState } from '../cityClock';
import {
  requestedStep,
  sandboxScaleFor,
  type Facing,
} from '../streetMotion';
import type { InteriorRenderInput } from '../interiorRenderer';
import type { InteriorFurnitureSpec } from '../../types/game';

export type RoomSceneRenderer = (
  f: InteriorRenderInput,
  tx: number,
  ty: number,
  wet: boolean,
) => void;

export const SANDBOX_ROOM_ORIGIN_X = 50;
export const SANDBOX_ROOM_ORIGIN_Y = 16;
export const SANDBOX_ROOM_UNIT_X = 8.0;
export const SANDBOX_ROOM_UNIT_Y = 7.0;

export const SHEAR = 0.36;
export const DEPTH = 0.62;

export const {
  rect,
  box,
  ground,
  plane,
  tile,
  prop,
  stamp,
  shade,
  textAt,
  line,
  halo,
  ring,
  noise,
  organicLobe,
  material: m,
} = b;

export const ROOM_SANDBOX_FRAME = { width: 1200, height: 750 };
export const ROOM_DIORAMA_CENTER_U = 101;
export const ROOM_DIORAMA_CENTER_V = 84;

export function sandboxRoomScale(width: number, height: number): number {
  return Math.min(width / ROOM_SANDBOX_FRAME.width, height / ROOM_SANDBOX_FRAME.height);
}

export function sandboxRoomActorBoost(width: number, height: number): number {
  const roomScale = sandboxRoomScale(width, height);
  const streetScale = sandboxScaleFor({ width, height });
  return roomScale > 0 ? streetScale / roomScale : 1;
}

export function roomPctToWorld(px: number, py: number): { x: number; y: number } {
  return {
    x: (px - SANDBOX_ROOM_ORIGIN_X) * SANDBOX_ROOM_UNIT_X,
    y: (py - SANDBOX_ROOM_ORIGIN_Y) * SANDBOX_ROOM_UNIT_Y,
  };
}

export function worldToRoomPct(wx: number, wy: number): [number, number] {
  return [
    wx / SANDBOX_ROOM_UNIT_X + SANDBOX_ROOM_ORIGIN_X,
    wy / SANDBOX_ROOM_UNIT_Y + SANDBOX_ROOM_ORIGIN_Y,
  ];
}

export function projectSandboxRoom(px: number, py: number, scale: number): [number, number] {
  const w = roomPctToWorld(px, py);
  return [(w.x + SHEAR * w.y) * scale, DEPTH * w.y * scale];
}

export function unprojectSandboxRoom(u: number, v: number, scale: number): [number, number] {
  const wy = v / (DEPTH * scale);
  const wx = u / scale - SHEAR * wy;
  return worldToRoomPct(wx, wy);
}

export function sandboxRoomCamera(
  width: number,
  height: number,
  heroPx: number,
  heroPy: number,
): { tx: number; ty: number; scale: number } {
  const scale = sandboxRoomScale(width, height);
  const world = roomPctToWorld(heroPx, heroPy);
  const [heroU, heroV] = iso(world.x, world.y);
  const camU = ROOM_DIORAMA_CENTER_U + (heroU - ROOM_DIORAMA_CENTER_U) * 0.12;
  const camV = ROOM_DIORAMA_CENTER_V + (heroV - 174) * 0.08;
  return {
    tx: Math.round(width / 2 - scale * camU),
    ty: Math.round(height / 2 - scale * camV),
    scale,
  };
}

export function sandboxRoomInput(kx: number, ky: number, speedPct: number): [number, number] {
  const step = requestedStep({ x: kx, y: ky }, speedPct * SANDBOX_ROOM_UNIT_X);
  return [step.x / SANDBOX_ROOM_UNIT_X, step.y / SANDBOX_ROOM_UNIT_Y];
}

export function iso(x: number, y: number): [number, number] {
  return [x + SHEAR * y, DEPTH * y];
}

export function footBox(item: InteriorFurnitureSpec) {
  const x = (item.x1 - SANDBOX_ROOM_ORIGIN_X) * SANDBOX_ROOM_UNIT_X;
  const y = (item.y2 - SANDBOX_ROOM_ORIGIN_Y) * SANDBOX_ROOM_UNIT_Y;
  const w = (item.x2 - item.x1) * SANDBOX_ROOM_UNIT_X;
  const d = (item.y2 - item.y1) * SANDBOX_ROOM_UNIT_Y;
  const [u, v] = iso(x, y);
  return { x, y, w, d, u, v, kind: item.kind, id: item.id, label: item.label ?? '' };
}

export interface RoomShellOptions {
  floorMaterial: 'wood' | 'stone_tile' | 'concrete' | 'park' | 'stadium';
  floorBase: string;
  floorTint?: string;
  floorAlt?: string;
  terrazzo?: boolean;
  tileStepX?: number;
  tileStepY?: number;
  tileLineColor?: string;
  wallMaterial: 'plaster' | 'wood_panel' | 'brick' | 'tile_wall' | 'outdoor';
  wallBase: string;
  wallTop: string;
  wallCrown?: string;
  wallTint?: string;
  wainscot?: string;
  wainscotLine?: string;
  sideWallBase: string;
  sideWallTop: string;
  sideWallShade: string;
  baseboardColor?: string;
  exitMatBorder?: string;
  exitMatFill?: string;
  exitTextColor?: string;
  skyTop?: string;
  skyBottom?: string;
  horizonColor?: string;
  sky: SkyState;
  night?: boolean;
  wet?: boolean;
  plaque?: {
    u?: number;
    topV?: number;
    w?: number;
    h?: number;
    label: string;
    bg: string;
    border?: string;
    fg?: string;
    size?: number;
  };
  sunPools?: ReadonlyArray< readonly [number, number, number] >;
  drawBackdrop?: (g: CanvasRenderingContext2D, t: number, night: boolean, wet: boolean) => void;
  drawWall?: (g: CanvasRenderingContext2D, t: number, night: boolean, wet: boolean) => void;
  drawFloor?: (g: CanvasRenderingContext2D, t: number, night: boolean, wet: boolean) => void;
}

export interface RoomCanvasSession {
  g: CanvasRenderingContext2D;
  t: number;
  night: boolean;
  sky: SkyState;
  scale: number;
}

export function resolveRoomMinutes(f: InteriorRenderInput): number {
  if (typeof f.clockMinutes === 'number' && Number.isFinite(f.clockMinutes)) {
    return f.clockMinutes;
  }
  if (f.dayPhase === 'night') return 1290;
  if (f.dayPhase === 'dusk') return 1050;
  if (f.dayPhase === 'dawn') return 420;
  return 720;
}

export function beginRoomCanvas(
  f: InteriorRenderInput,
  tx: number,
  ty: number,
  wet: boolean,
): RoomCanvasSession {
  const { ctx: g, timeSec: t } = f;
  const scale = sandboxRoomScale(f.width, f.height);
  const sky = skyAt(resolveRoomMinutes(f));
  const night = f.dayPhase === 'night' || sky.night > 0.55;
  // Enable sandbox mode so person() uses 43-unit paper-doll height (≈84px at 1440×900)
  bindStreet(g, t, f.dayPhase, wet, true, 0, true);
  g.save();
  g.translate(tx, ty);
  g.scale(scale, scale);
  g.imageSmoothingEnabled = false;
  return { g, t, night, sky, scale };
}

export function drawRoomRug(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  d: number,
  tint?: string,
  borderColor = '#714033',
): void {
  g.save();
  g.transform(1, 0, SHEAR, DEPTH, 0, 0);
  if (m.rug?.naturalWidth) {
    g.drawImage(m.rug, x, y, w, d);
    if (tint) rect(x, y, w, d, tint);
  } else {
    rect(x, y, w, d, borderColor);
    rect(x + 4, y + 4, w - 8, d - 8, '#bf8353');
    rect(x + 9, y + 9, w - 18, d - 18, tint ? tint.slice(0, 7) : '#426963');
    for (let fy = y + 5; fy < y + d - 4; fy += 6) {
      rect(x - 6, fy, 6, 2, '#dabc92');
      rect(x + w, fy, 6, 2, '#dabc92');
    }
  }
  g.restore();
}

export function drawRoomWindow(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  sky: SkyState,
  rain: boolean,
  t: number,
  opt?: { curtains?: string; sill?: string; frame?: string; awning?: string },
): void {
  const frame = opt?.frame ?? '#4a3225';
  const sill = opt?.sill ?? '#b89f82';
  // Outer walnut frame
  rect(x - 4, y - 4, w + 8, h + 8, frame);
  const skyPane = mixColor('#8eb6d8', '#152242', sky.night);
  rect(x, y, w, h, skyPane);

  // Neighboring Dongqiao rooftops & lit evening windows
  const cols = Math.max(2, Math.floor(w / 32));
  const bw = w / cols;
  for (let i = 0; i < cols; i++) {
    const bx = x + i * bw;
    const roofH = Math.round(h * (0.32 + (i % 3) * 0.08));
    const by = y + h - roofH;
    const colors = ['#aa8568', '#748f96', '#c69878'];
    rect(bx, by, bw, roofH, mixColor(colors[i % 3], '#22304b', sky.night));
    rect(bx, by, bw, 3, '#475061');
    for (let j = 0; j < 2; j++) {
      for (let k = 0; k < Math.max(1, Math.floor(roofH / 12)); k++) {
        const lit = sky.night > 0.35 && (i + j + k) % 3 !== 0;
        rect(
          bx + 5 + j * Math.floor(bw * 0.44),
          by + 6 + k * 10,
          5,
          6,
          lit ? '#ffcc76' : '#465565',
        );
      }
    }
  }
  if (opt?.awning) {
    rect(x + 4, y + h - 18, w - 8, 5, opt.awning);
    for (let i = 0; i < w - 12; i += 8) rect(x + 6 + i, y + h - 18, 4, 5, '#ffe1a2');
  }
  // Rain streaks across glass
  if (rain) {
    g.strokeStyle = '#d4ebff88';
    g.lineWidth = 1;
    const nowMs = t * 1000;
    for (let i = 0; i < 14; i++) {
      const rx = x + ((i * 9 + nowMs * 0.02) % w);
      const ry = y + ((i * 19 + nowMs * 0.14) % h);
      g.beginPath();
      g.moveTo(rx, ry);
      g.lineTo(rx - 2, Math.min(y + h, ry + 10));
      g.stroke();
    }
  }
  // Wooden mullions & window sill
  rect(x + Math.floor(w / 2) - 1, y, 3, h, frame);
  rect(x, y + Math.floor(h / 2) - 1, w, 3, frame);
  rect(x - 6, y + h, w + 12, 4, sill);

  if (opt?.curtains) {
    rect(x - 10, y - 6, w + 20, 4, '#583831');
    for (const side of [x - 8, x + w - 10]) {
      for (let i = 0; i < 3; i++) {
        rect(side + i * 6, y - 2, 6, h + 10 + (i % 2) * 3, opt.curtains);
        rect(side + i * 6, y - 2, 2, h + 10 + (i % 2) * 3, '#fff5dd38');
      }
    }
  }
}

export function drawSunPools(
  g: CanvasRenderingContext2D,
  sky: SkyState,
  wet: boolean,
  pools: ReadonlyArray<readonly [number, number, number]> = [
    [220, 95, 138],
    [138, 165, 122],
    [60, 224, 92],
  ],
): void {
  if (wet || sky.night > 0.65) return;
  g.save();
  g.globalCompositeOperation = 'screen';
  g.globalAlpha = Math.max(0.18, Math.min(1, 1 - sky.night) * 0.85);
  for (const [px, py, r] of pools) {
    organicLobe(g, px, py, r, r * 0.72, '#ffcf7e', 0.42, py, -0.65);
  }
  g.restore();
}

export function drawWallPlaque(
  u: number,
  topV: number,
  w: number,
  h: number,
  label: string,
  bg: string,
  border = '#d6a460',
  fg = '#fff0be',
  size = 15,
): void {
  rect(u - w / 2 - 4, topV - 4, w + 8, h + 8, '#301f1b');
  rect(u - w / 2 - 2, topV - 2, w + 4, h + 4, border);
  rect(u - w / 2, topV, w, h, bg);
  rect(u - w / 2 + 2, topV + 2, w - 4, 1, '#fff0be44');
  textAt(label, u, topV + Math.round(h * 0.67), size, fg);
  halo(u, topV + h / 2, Math.max(w * 0.65, 64), '#ffcd632b', 0.42);
}

// Backward-compatible alias for any external caller
export const drawSignBoard = drawWallPlaque;

export function drawStationTag(
  label: string,
  x: number,
  y: number,
  active = false,
): void {
  const w = Math.max(62, label.length * 11 + 20);
  rect(x - w / 2, y - 14, w, 18, active ? '#3a2214f0' : '#1b1414cc');
  rect(x - w / 2, y - 14, w, 1, active ? '#ffcf73' : '#d6a46066');
  textAt(label, x, y - 1, 11, active ? '#ffd878' : '#efe3c6');
}

export function drawRoomShell(
  g: CanvasRenderingContext2D,
  t: number,
  opt: RoomShellOptions,
): void {
  const night = Boolean(opt.night);
  const wet = Boolean(opt.wet);
  const sky = opt.sky;

  // Outer warm espresso/midnight backdrop + soft Dongqiao neighborhood periphery
  rect(-2200, -1400, 4400, 3000, mixColor('#181318', '#0a0c16', sky.night));
  if (m.alleys?.naturalWidth) {
    g.save();
    g.filter = 'blur(7px)';
    g.globalAlpha = night ? 0.34 : 0.48;
    stamp(m.alleys, -660, -360, 1560, 860);
    g.restore();
  }
  rect(-2200, -1400, 4400, 3000, night ? '#0b0a14cc' : '#1b141aa8');
  if (opt.drawBackdrop) opt.drawBackdrop(g, t, night, wet);

  // Subtle dark stone plinth apron & soft diorama slab drop shadow
  ground(-444, -22, 888, 608, night ? '#221b2266' : '#3a2d2855', -20);
  shade(104, 296, 650, 178, 0.85);
  // Floor slab extrusion matching cafeBounds (-416..416, 0..560)
  box(-416, 560, 832, 560, 20, '#3a251f', '#6b4a36', '#1e1620', -20);
  // Rich base fill under raster textures (so unloaded tests/frames stay warm)
  ground(-406, 0, 812, 558, opt.floorBase);

  const mode = opt.floorMaterial;
  if (mode === 'wood') {
    plane(m.wood, -406, 0, 812, 558, 1.85);
    ground(-406, 0, 812, 558, opt.floorTint ?? '#361c1522');
    // Subtle plank wear seams & brass tacks aligned to wood grain
    for (let i = 0; i < 260; i++) {
      ground(
        noise(i) * 760 - 385,
        noise(i + 13) * 525 + 10,
        2 + noise(i + 3) * 9,
        1,
        i % 3 ? '#2a15152b' : '#ffc88e33',
      );
    }
  } else if (mode === 'stone_tile') {
    plane(m.paving, -406, 0, 812, 558, 0.25);
    ground(-406, 0, 812, 558, opt.floorTint ?? '#e8dfd0cc');
    const stepX = opt.tileStepX ?? 44;
    const stepY = opt.tileStepY ?? 36;
    const lineCol = opt.tileLineColor ?? '#6d625432';
    for (let tx = -406; tx < 406; tx += stepX) ground(tx, 0, 1, 558, lineCol);
    for (let ty = 0; ty < 558; ty += stepY) ground(-406, ty, 812, 1, lineCol);
    if (opt.floorAlt) {
      for (let ry = 0; ry < Math.ceil(558 / stepY); ry++) {
        for (let rx = 0; rx < Math.ceil(812 / stepX); rx++) {
          if ((rx + ry) % 2 === 0) {
            ground(-406 + rx * stepX + 1, ry * stepY + 1, stepX - 2, stepY - 2, opt.floorAlt);
          }
        }
      }
    }
    if (opt.terrazzo) {
      for (let j = 0; j < 240; j++) {
        ground(
          -396 + noise(j * 3) * 790,
          8 + noise(j * 7 + 19) * 536,
          3,
          2,
          j % 3 === 0 ? '#fffaf070' : '#4a3d3326',
        );
      }
    }
  } else if (mode === 'concrete') {
    plane(m.paving, -406, 0, 812, 558, 0.28);
    ground(-406, 0, 812, 558, opt.floorTint ?? '#747269aa');
    for (let k = -200; k <= 200; k += 200) ground(k, 0, 2, 558, '#26211e2e');
    for (let k = 140; k <= 420; k += 140) ground(-406, k, 812, 2, '#26211e2e');
    for (let j = 0; j < 180; j++) {
      ground(
        -395 + noise(j * 5 + 1) * 788,
        10 + noise(j * 11 + 7) * 530,
        4 + noise(j) * 14,
        2,
        j % 2 ? '#e6dec81a' : '#18141222',
      );
    }
  } else if (mode === 'park') {
    plane(m.paving, -406, 0, 812, 558, 0.25);
    ground(-406, 0, 812, 558, opt.floorTint ?? '#456b48c8');
    for (let j = 0; j < 240; j++) {
      ground(
        -395 + noise(j * 7 + 3) * 785,
        12 + noise(j * 13 + 5) * 525,
        3,
        2,
        j % 3 === 0 ? '#b7d48e44' : '#1b36222c',
      );
    }
  } else if (mode === 'stadium') {
    plane(m.paving, -406, 0, 812, 558, 0.26);
    ground(-406, 0, 812, 558, opt.floorTint ?? '#426b4ac8');
    for (let j = 0; j < 180; j++) {
      ground(
        -395 + noise(j * 17) * 785,
        12 + noise(j * 23) * 525,
        3,
        2,
        j % 2 ? '#ffffff16' : '#1d362324',
      );
    }
  }

  // Front worn brass threshold planks along south edge
  for (let k = 0; k < 10; k++) {
    ground(-400 + k * 80, 536, 77, 22, '#2e1d2066');
    ground(-400 + k * 80, 536, 77, 2, '#e0ba7580');
  }

  // Back wall or open Dongqiao outdoor skyline
  if (opt.wallMaterial === 'outdoor') {
    g.save();
    g.beginPath();
    g.rect(-420, -200, 840, 204);
    g.clip();
    const grad = g.createLinearGradient(0, -210, 0, 4);
    grad.addColorStop(0, opt.skyTop ?? mixColor('#4f82b0', '#0b152a', sky.night));
    grad.addColorStop(1, opt.skyBottom ?? mixColor('#cde0ec', '#223352', sky.night));
    g.fillStyle = grad;
    g.fillRect(-460, -210, 920, 214);
    // Soft evening stars
    if (sky.night > 0.35) {
      for (let i = 0; i < 42; i++) {
        rect(-430 + noise(i * 19) * 860, -198 + noise(i * 31) * 120, 2, 2, '#fff5cc99');
      }
    }
    // Distant Dongqiao apartment silhouettes
    for (let i = 0; i < 9; i++) {
      const bx = -420 + i * 96;
      const bh = 68 + ((i * 29) % 52);
      const col = ['#8f7766', '#697a82', '#9d826e'][i % 3];
      rect(bx, -bh - 18, 92, bh + 18, mixColor(col, '#1c263b', sky.night));
      rect(bx - 1, -bh - 18, 94, 3, '#474f5c');
      for (let wx = 0; wx < 3; wx++) {
        for (let wy = 0; wy < 3; wy++) {
          const lit = sky.night > 0.3 && (i + wx + wy) % 3 !== 0;
          rect(bx + 12 + wx * 24, -bh - 6 + wy * 16, 10, 11, lit ? '#ffcc76' : '#3a4654');
        }
      }
    }
    g.restore();
    rect(-420, -200, 840, 4, '#3a2c24');
    // Low stone/timber perimeter parapet wall
    box(-420, 0, 840, 22, 34, opt.wallBase, opt.wallTop, opt.sideWallShade);
    rect(-404, -34, 808, 4, opt.wallTop);
    for (const sx of [-420, 400]) {
      box(sx, 560, 20, 560, 28, opt.sideWallBase, opt.sideWallTop, opt.sideWallShade);
    }
  } else {
    box(-420, 0, 840, 24, 200, opt.wallBase, opt.wallTop, opt.sideWallShade);
    if (opt.wallMaterial === 'wood_panel') {
      tile(m.wood, -404, -200, 808, 200, 1.0);
      rect(-404, -200, 808, 200, opt.wallTint ?? '#54352499');
      for (let u = -400; u < 404; u += 60) {
        rect(u, -200, 4, 200, '#311c2172');
        rect(u + 4, -200, 1, 200, '#ffc67844');
      }
    } else if (opt.wallMaterial === 'brick') {
      tile(m.brick, -404, -200, 808, 200, 0.42);
      rect(-404, -200, 808, 200, opt.wallTint ?? '#2e161466');
      for (let u = -396; u < 404; u += 132) {
        rect(u, -200, 8, 200, '#2a1815aa');
        rect(u + 2, -200, 1, 200, '#e5b88244');
      }
    } else if (opt.wallMaterial === 'tile_wall') {
      tile(m.tile, -404, -200, 808, 200, 0.36);
      rect(-404, -200, 808, 200, opt.wallTint ?? '#dfd8c880');
      for (let u = -396; u < 404; u += 140) {
        rect(u, -200, 5, 200, '#473e3644');
      }
    } else {
      // Warm plaster wall matching homeRoom.ts
      rect(-404, -200, 808, 200, opt.wallBase);
      rect(-404, -200, 808, 30, opt.wallCrown ?? '#e5d9c4');
      for (let i = 0; i < 64; i++) {
        rect(-396 + noise(i * 7) * 790, -168 + noise(i * 11) * 155, 24, 2, '#5a433214');
      }
    }

    if (opt.wainscot) {
      rect(-404, -64, 808, 56, opt.wainscot);
      rect(-404, -66, 808, 3, opt.wainscotLine ?? '#6e4e38');
    }
    rect(-404, -8, 808, 8, opt.baseboardColor ?? '#6e4e38');
    rect(-404, -10, 808, 2, '#ae8259');

    // Left and right cutaway walls with textured inner faces
    for (const sx of [-420, 400]) {
      box(sx, 560, 20, 560, 122, opt.sideWallBase, opt.sideWallTop, opt.sideWallShade);
      g.save();
      g.translate(sx, 0);
      g.transform(SHEAR, DEPTH, 0, 1, 0, 0);
      if (opt.wallMaterial === 'brick' || opt.wallMaterial === 'tile_wall') {
        tile(opt.wallMaterial === 'brick' ? m.brick : m.tile, 0, -122, 560, 122, 0.4);
      } else if (m.cafe?.naturalWidth && opt.wallMaterial === 'wood_panel') {
        g.drawImage(m.cafe, 100, 450, 1600, 432, 0, -122, 560, 122);
      }
      rect(0, -122, 560, 122, sx < 0 ? '#20101858' : '#150e1378');
      if (opt.wainscot) {
        rect(0, -48, 560, 42, opt.wainscot);
        rect(0, -50, 560, 2, opt.wainscotLine ?? '#6e4e38');
      }
      for (let j = 0; j < 7; j++) rect(j * 88, -122, 7, 122, '#3d281f');
      g.restore();
      plane(m.wood, sx, 0, 20, 560, 1.2, 122);
    }

    // Wall-to-floor & side-wall ambient contact shadows (cafe craft)
    shade(0, 0, 580, 74, 0.7);
    for (const sx of [-360, 370]) {
      g.save();
      g.transform(1, 0, 0.58, 1, sx, 138);
      shade(0, 0, 84, 254, 0.48);
      g.restore();
    }
  }

  // Sunlit organic light pools across floor before furniture occludes them
  if (opt.sunPools !== undefined) {
    drawSunPools(g, sky, wet, opt.sunPools);
  } else {
    drawSunPools(g, sky, wet);
  }

  // South exit mat aligned to doorPos [50, 92] -> wx = 0, wy = 532
  ground(-56, 526, 112, 26, opt.exitMatBorder ?? '#8a523e');
  ground(-50, 530, 100, 18, opt.exitMatFill ?? '#5d3228');

  if (opt.drawWall) opt.drawWall(g, t, night, wet);
  if (opt.plaque) {
    const p = opt.plaque;
    drawWallPlaque(
      p.u ?? 128,
      p.topV ?? -96,
      p.w ?? 206,
      p.h ?? 36,
      p.label,
      p.bg,
      p.border ?? '#d6a460',
      p.fg ?? '#fff0be',
      p.size ?? 15,
    );
  }
  if (opt.drawFloor) opt.drawFloor(g, t, night, wet);
}

export function drawCeilingLightStrip(
  u: number,
  v: number,
  w: number,
  color = '#fff4c8',
  glow = '#ffd47838',
): void {
  line(u - w / 2 + 12, -200, u - w / 2 + 12, v, '#3d302a', 1.5);
  line(u + w / 2 - 12, -200, u + w / 2 - 12, v, '#3d302a', 1.5);
  rect(u - w / 2, v, w, 6, '#3a3029');
  rect(u - w / 2 + 3, v + 3, w - 6, 3, color);
  halo(u, v + 8, w * 0.85, glow, 0.55);
}

export function drawPendantLamp(
  u: number,
  v: number,
  shadeColor = '#9b5832',
  bulbColor = '#fff4b8',
  glowColor = '#ffca6e55',
  cordTop = -200,
): void {
  line(u, cordTop, u, v - 8, '#3d302a', 1.8);
  b.rect(u - 13, v - 8, 26, 6, shadeColor);
  b.rect(u - 16, v - 2, 32, 3, shadeColor);
  b.rect(u - 9, v + 1, 18, 4, bulbColor);
  halo(u, v + 6, 78, glowColor, 0.62);
}

export function drawDisplayMonitor(
  u: number,
  v: number,
  w: number,
  h: number,
  bg: string,
  fg: string,
): void {
  rect(u + w / 2 - 2, v + h, 4, 6, '#2b2628');
  rect(u + w / 2 - 9, v + h + 5, 18, 3, '#463d3d');
  rect(u - 2, v - 2, w + 4, h + 4, '#211c1f');
  rect(u, v, w, h, bg);
  rect(u + 3, v + 3, Math.max(4, w - 12), 2, fg);
  rect(u + 3, v + 7, Math.max(4, w - 18), 2, fg + 'aa');
  if (h >= 15) rect(u + 3, v + 11, Math.max(4, w - 8), 2, fg + '88');
}

export function drawMiniPlant(
  u: number,
  v: number,
  potColor = '#a64d32',
  w = 48,
  h = 54,
): void {
  shade(u, v + 2, w * 0.6, 8, 0.55);
  if (m.foliage?.naturalWidth && w >= 42) {
    rect(u - 9, v - 15, 18, 15, potColor);
    rect(u - 11, v - 17, 22, 4, '#d99a6c');
    b.stamp(m.foliage, u - w * 0.5, v - h, w, h - 10);
    return;
  }
  rect(u - 9, v - 15, 18, 15, potColor);
  rect(u - 11, v - 17, 22, 4, '#d99a6c');
  rect(u - 12, v - 34, 24, 17, '#2d5c42');
  rect(u - 8, v - 42, 16, 14, '#477a52');
  rect(u - 4, v - 46, 8, 8, '#6a965a');
}

export function drawStool(
  u: number,
  v: number,
  seatColor = '#7d3a2f',
  legColor = '#3a2a24',
): void {
  shade(u, v + 1, 11, 4, 0.48);
  rect(u - 5, v - 12, 2, 12, legColor);
  rect(u + 3, v - 12, 2, 12, legColor);
  rect(u - 5, v - 5, 10, 2, legColor);
  rect(u - 8, v - 17, 16, 6, seatColor);
  rect(u - 7, v - 17, 14, 1, '#fff3cf55');
}

export interface RoomLayer {
  y: number;
  paint: () => void;
}

export function drawRoomFurnitureAndActors(
  f: InteriorRenderInput,
  g: CanvasRenderingContext2D,
  t: number,
  layers: RoomLayer[],
  lighting?: {
    wet?: boolean;
    multiplyDay?: string;
    multiplyNight?: string;
    lightPools?: ReadonlyArray<readonly [number, number, number, string?]>;
    extraGlow?: () => void;
  },
  resident?: { sprite: 'office_lady' | 'student_amber' | 'auntie' | 'commuter_teal'; x: number; y: number; facing: Facing;
    accessory?: (ctx: CanvasRenderingContext2D, facing: Facing) => void },
): void {
  const scale = sandboxRoomScale(f.width, f.height);
  const actorBoost = sandboxRoomActorBoost(f.width, f.height);
  const sky = skyAt(resolveRoomMinutes(f));
  const night = f.dayPhase === 'night' || sky.night > 0.55;

  const pushActor = (
    path: string,
    index: number,
    px: number,
    py: number,
    facing: Facing,
    moving: boolean,
    label?: string,
    stride?: number,
    opacity = 1,
  ) => {
    const w = roomPctToWorld(px, py);
    const p = figure(path, index, w.x, w.y, facing, moving, t);
    if (index === 0 && f.hero.stride !== undefined) p.stride = f.hero.stride / scale;
    if (stride !== undefined) p.stride = stride;
    const [au, av] = iso(p.x, p.y);
    layers.push({
      y: p.y,
      paint: () => {
        g.save();
        g.globalAlpha *= opacity;
        g.translate(au, av);
        g.scale(actorBoost, actorBoost);
        g.translate(-au, -av);
        b.person(p, index - 1);
        if (resident?.accessory && index === f.npcs.length + 1 && p.img?.naturalWidth) {
          g.translate(au, av);
          resident.accessory(g, facing);
        }
        g.restore();
      },
    });
    if (label) {
      nameTags.push({ label, u: au, v: av - Math.round(43 * actorBoost + 12) });
    }
  };

  const nameTags: Array<{ label: string; u: number; v: number }> = [];

  pushActor(
    'hero/' +
      (f.hero.wealthTier >= 3
        ? 'tycoon'
        : f.hero.wealthTier >= 2
          ? 'entrepreneur'
          : f.hero.originId),
    0,
    f.hero.x,
    f.hero.y,
    f.hero.facing,
    f.hero.isMoving,
  );
  for (const [i, n] of f.npcs.entries()) {
    pushActor(
      'npcs/' + n.npc.id,
      i + 1,
      n.x,
      n.y,
      n.facing,
      false,
      n.npc.name.split('（')[0],
    );
  }

  // Visual-only residents share projection, contact shadow and depth with named actors.
  // No label, interaction record, or additional entity in game state.
  if (resident) {
    const lane = laneFor(f.interior.id);
    const path = 'walkers/' + resident.sprite;
    const index = f.npcs.length + 1;
    if (lane && f.ambientSeconds !== undefined) {
      const pose = laneOffset(lane, f.ambientSeconds);
      let alpha = clearance(pose.x - f.hero.x, pose.y - f.hero.y);
      for (const n of f.npcs) alpha = Math.min(alpha, clearance(pose.x - n.x, pose.y - n.y));
      if (alpha > 0) {
        pushActor(path, index, pose.x, pose.y, pose.facing, pose.moving, undefined,
          pose.distance * SANDBOX_ROOM_UNIT_X, alpha);
      }
    } else {
      pushActor(path, index, resident.x, resident.y, resident.facing, false);
    }
  }

  for (const l of layers.sort((a, d) => a.y - d.y)) l.paint();

  // Render NPC nameplates above all furniture/walls with de-overlap so labels never collide
  const placedTags = nameTags.map((nt) => ({ ...nt })).sort((a, d) => a.u - d.u);
  for (let i = 0; i < placedTags.length; i++) {
    const cur = placedTags[i];
    const wCur = Math.max(54, cur.label.length * 12 + 18);
    for (let j = 0; j < i; j++) {
      const prev = placedTags[j];
      const wPrev = Math.max(54, prev.label.length * 12 + 18);
      if (Math.abs(cur.u - prev.u) < (wCur + wPrev) * 0.5 + 4 && Math.abs(cur.v - prev.v) < 19) {
        cur.v = prev.v - 20;
      }
    }
  }
  for (const nt of placedTags) {
    const tagW = Math.max(54, nt.label.length * 12 + 18);
    rect(nt.u - tagW / 2, nt.v - 13, tagW, 18, '#19161cdc');
    rect(nt.u - tagW / 2, nt.v - 13, tagW, 1, '#edbf6888');
    textAt(nt.label, nt.u, nt.v, 12, '#fff0cb');
  }

  // Subtle south exit label aligned with street.ts & homeRoom.ts
  drawStationTag('出口 ↓ E', 192, 326, false);

  // Unified daylight/night multiply pass matching street.ts lighting()
  g.save();
  g.globalCompositeOperation = 'multiply';
  rect(
    -1800,
    -1000,
    3600,
    2400,
    night ? (lighting?.multiplyNight ?? sky.interiorTint) : (lighting?.multiplyDay ?? sky.interiorTint),
  );
  if (lighting?.wet) rect(-1800, -1000, 3600, 2400, 'rgba(176, 198, 226, 0.18)');
  g.restore();

  // Soft warm floor light pools matching cafe & home ambiance
  g.save();
  g.globalCompositeOperation = 'screen';
  const pools = lighting?.lightPools ?? [
    [-120, 42, 138, '#ffad4838'],
    [168, 42, 138, '#ffad4838'],
  ];
  for (const [px, py, r, col] of pools) {
    halo(px, py, r, col ?? '#ffad4838', 0.6);
  }
  if (lighting?.extraGlow) lighting.extraGlow();
  g.restore();

  if (f.walkDest) {
    const dest = roomPctToWorld(f.walkDest[0], f.walkDest[1]);
    const [du, dv] = iso(dest.x, dest.y);
    ring(du, dv, 7, '#ffdfab');
  }

  g.restore();
  b.focus();
}

export function drawWoodTopBox(
  x: number,
  y: number,
  w: number,
  d: number,
  h: number,
  frontColor: string,
  topColor: string,
  sideColor: string,
  rimColor?: string,
): void {
  const [u, v] = iso(x, y);
  shade(u + w * 0.45, v + 1, w * 0.85, d * 0.36, 0.48);
  box(x, y, w, d, h, frontColor, topColor, sideColor);
  plane(m.wood, x, y - d, w, d, 0.9, h);
  ground(x, y - d, w, d, topColor + '66', h);
  if (rimColor) rect(u, v - h, w, 2, rimColor);
}

export function drawBenchSeats(
  x: number,
  y: number,
  w: number,
  d: number,
  seatColor: string,
  frameColor: string,
  cushionColor?: string,
  segments = 3,
): void {
  const [u, v] = iso(x, y);
  shade(u + w * 0.45, v - 1, w * 0.8, d * 0.34, 0.46);
  rect(u + 6, v - 10, 4, 10, frameColor);
  rect(u + w - 10, v - 10, 4, 10, frameColor);
  rect(u + 8, v - 6, w - 16, 3, frameColor);
  box(x, y - d + 8, w, 6, 32, seatColor, '#efe6d6', frameColor, 4);
  box(x, y, w, d - 6, 12, frameColor, seatColor, '#221c1d', 5);
  const segW = Math.floor((w - 10) / segments);
  for (let i = 0; i < segments; i++) {
    const sx = x + 4 + i * segW;
    ground(sx, y - d + 9, segW - 3, d - 12, cushionColor ?? seatColor, 18);
    rect(u + 6 + i * segW, v - 32, segW - 6, 16, cushionColor ?? seatColor);
    rect(u + 6 + i * segW, v - 32, segW - 6, 2, '#fff5dc44');
  }
}

export function drawDeskWorkstation(
  x: number,
  y: number,
  w: number,
  d: number,
  topColor: string,
  frontColor: string,
  sideColor: string,
  h = 22,
): void {
  const [u, v] = iso(x, y);
  shade(u + w * 0.45, v - 2, w * 0.85, d * 0.36, 0.48);
  box(x, y, w, d, h, frontColor, topColor, sideColor);
  plane(m.wood, x, y - d, w, d, 1.0, h);
  ground(x, y - d, w, d, topColor + '99', h);
  rect(u + 6, v - h + 4, w - 12, 2, '#fff3cf33');
  rect(u + 8, v - h + 10, w - 16, Math.max(2, h - 14), sideColor);
}
