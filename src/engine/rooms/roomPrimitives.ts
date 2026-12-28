import { brush as b, bindStreet } from '../../street';
import { figure } from '../districtRenderer';
import { projectHD, roomGrid, zoomHD } from '../districtLayout';
import type { InteriorRenderInput } from '../interiorRenderer';
import type { InteriorFurnitureSpec } from '../../types/game';
import type { Facing } from '../streetMotion';

export type RoomSceneRenderer = (
  f: InteriorRenderInput,
  tx: number,
  ty: number,
  wet: boolean,
) => void;

export const RX = roomGrid.x;
export const RY = roomGrid.y;

export const { rect, box, ground, shade, textAt, line, halo, ring, noise } = b;

export function iso(x: number, y: number): [number, number] {
  return [x + 0.36 * y, 0.62 * y];
}

export function footBox(item: InteriorFurnitureSpec) {
  const x = item.x1 * RX;
  const y = item.y2 * RY;
  const w = (item.x2 - item.x1) * RX;
  const d = (item.y2 - item.y1) * RY;
  const [u, v] = iso(x, y);
  return { x, y, w, d, u, v, kind: item.kind, id: item.id, label: item.label ?? '' };
}

export interface RoomShellOptions {
  backdrop: string;
  floorBase: string;
  floorAlt: string;
  floorGrid?: 'tile' | 'wood' | 'concrete' | 'marble' | 'grass' | 'terrazzo' | 'asphalt' | 'rubber';
  floorAccent?: string;
  wallBase: string;
  wallTrim: string;
  wallTop: string;
  wainscot?: string;
  wainscotLine?: string;
  sideWallBase: string;
  sideWallTop: string;
  sideWallShade: string;
  exitMatBorder?: string;
  exitMatFill?: string;
  exitTextColor?: string;
  outdoor?: boolean;
  skyTop?: string;
  skyBottom?: string;
  horizonColor?: string;
  night?: boolean;
  wet?: boolean;
  signs?: ReadonlyArray<{ u: number; w: number; label: string; bg: string; border: string; fg: string; size?: number }>;
  drawBackdrop?: (g: CanvasRenderingContext2D, t: number, night: boolean, wet: boolean) => void;
  drawWall?: (g: CanvasRenderingContext2D, t: number, night: boolean, wet: boolean) => void;
  drawFloor?: (g: CanvasRenderingContext2D, t: number, night: boolean, wet: boolean) => void;
}

export function beginRoomCanvas(
  f: InteriorRenderInput,
  tx: number,
  ty: number,
  wet: boolean,
): { g: CanvasRenderingContext2D; t: number; night: boolean } {
  const { ctx: g, timeSec: t } = f;
  bindStreet(g, t, f.dayPhase, wet, true);
  g.save();
  g.translate(tx, ty);
  g.scale(zoomHD, zoomHD);
  g.imageSmoothingEnabled = false;
  return { g, t, night: f.dayPhase === 'night' };
}

export function drawRoomShell(g: CanvasRenderingContext2D, t: number, opt: RoomShellOptions): void {
  const night = Boolean(opt.night);
  const wet = Boolean(opt.wet);

  // Outer frame fill (no blurred alley bleed)
  rect(-1600, -1100, 4000, 2600, opt.backdrop);
  if (opt.drawBackdrop) opt.drawBackdrop(g, t, night, wet);

  // Floor slab & shadow
  shade(394, 232, 650, 120, 0.72);
  box(8, 425, 632, 360, 18, opt.sideWallShade, opt.floorBase, '#14171f', -18);
  ground(10, 65, 628, 360, opt.floorBase);

  // Procedural floor pattern aligned to the room's oblique plane
  const mode = opt.floorGrid ?? 'tile';
  if (mode === 'tile' || mode === 'terrazzo') {
    const stepX = 39;
    const stepY = 30;
    for (let ry = 0; ry < 12; ry++) {
      for (let rx = 0; rx < 16; rx++) {
        const px = 12 + rx * stepX;
        const py = 65 + ry * stepY;
        const cw = Math.min(stepX - 1, 636 - px);
        const ch = Math.min(stepY - 1, 424 - py);
        if ((rx + ry) % 2 === 0) ground(px, py, cw, ch, opt.floorAlt);
      }
    }
    if (mode === 'terrazzo') {
      for (let j = 0; j < 220; j++) {
        const fx = 16 + noise(j * 3) * 612;
        const fy = 70 + noise(j * 7 + 19) * 348;
        ground(fx, fy, 3, 2, j % 3 === 0 ? (opt.floorAccent ?? '#ffffff40') : '#0f172a28');
      }
    }
  } else if (mode === 'marble') {
    const stepX = 52;
    const stepY = 40;
    for (let ry = 0; ry < 9; ry++) {
      for (let rx = 0; rx < 12; rx++) {
        const px = 12 + rx * stepX;
        const py = 65 + ry * stepY;
        const cw = Math.min(stepX - 1, 636 - px);
        const ch = Math.min(stepY - 1, 424 - py);
        if ((rx + ry) % 2 === 0) ground(px, py, cw, ch, opt.floorAlt);
        if ((rx + ry) % 3 === 0) ground(px + 8, py + 12, cw * 0.6, 1, opt.floorAccent ?? '#ffffff30');
      }
    }
  } else if (mode === 'wood') {
    for (let row = 0; row < 20; row++) {
      const py = 65 + row * 18;
      if (row % 2 === 0) ground(10, py, 628, 17, opt.floorAlt);
      ground(10, py, 628, 1, '#0c080648');
      for (let s = 0; s < 5; s++) {
        const sx = 30 + ((row * 91 + s * 130) % 580);
        ground(sx, py, 2, 17, '#0c080640');
      }
    }
  } else if (mode === 'concrete' || mode === 'asphalt') {
    for (let j = 0; j < 260; j++) {
      const fx = 12 + noise(j * 5 + 1) * 620;
      const fy = 68 + noise(j * 11 + 7) * 352;
      ground(fx, fy, 4 + noise(j) * 14, 2, j % 2 ? opt.floorAlt : '#05070b2b');
    }
    for (let k = 1; k < 4; k++) {
      ground(10 + k * 157, 65, 2, 360, '#0000002e');
    }
    for (let k = 1; k < 3; k++) {
      ground(10, 65 + k * 120, 628, 2, '#0000002e');
    }
  } else if (mode === 'grass') {
    for (let ry = 0; ry < 14; ry++) {
      if (ry % 2 === 0) ground(10, 65 + ry * 26, 628, 24, opt.floorAlt);
    }
    for (let j = 0; j < 240; j++) {
      const fx = 14 + noise(j * 7 + 3) * 616;
      const fy = 68 + noise(j * 13 + 5) * 348;
      ground(fx, fy, 3, 2, j % 3 === 0 ? (opt.floorAccent ?? '#74c67a55') : '#0b221338');
    }
  } else if (mode === 'rubber') {
    for (let j = 0; j < 180; j++) {
      const fx = 12 + noise(j * 17) * 620;
      const fy = 68 + noise(j * 23) * 350;
      ground(fx, fy, 3, 2, j % 2 ? opt.floorAlt : '#ffffff14');
    }
  }

  // Front concrete/timber threshold strip
  for (let i = 0; i < 12; i++) {
    ground(10 + 52 * i, 405, 50, 18, opt.sideWallShade);
  }

  // Back wall or open outdoor horizon
  if (opt.outdoor) {
    const grad = g.createLinearGradient(0, -145, 0, 42);
    grad.addColorStop(0, opt.skyTop ?? (night ? '#0b152a' : '#2d5a8a'));
    grad.addColorStop(1, opt.skyBottom ?? (night ? '#1d2d47' : '#85b3cf'));
    g.fillStyle = grad;
    g.fillRect(28, -140, 636, 182);
    rect(28, 32, 636, 12, opt.horizonColor ?? '#34414f');
    if (night) {
      for (let i = 0; i < 36; i++) {
        rect(40 + noise(i * 19) * 610, -132 + noise(i * 31) * 90, 2, 2, '#f8fafc99');
      }
    }
    // Low perimeter fence along back edge
    rect(28, 12, 636, 4, opt.wallTop);
    rect(28, 36, 636, 6, opt.wallBase);
    for (let fx = 34; fx < 660; fx += 24) {
      rect(fx, 12, 4, 28, opt.wallTrim);
    }
    // Low side curbs
    for (const x of [8, 624]) {
      box(x, 425, 16, 360, 22, opt.sideWallBase, opt.sideWallTop, opt.sideWallShade);
    }
  } else {
    box(8, 66, 632, 22, 148, opt.wallBase, opt.wallTop, opt.sideWallShade);
    rect(32, -106, 630, 147, opt.wallBase);
    rect(32, -106, 630, 7, opt.wallTop);
    if (opt.wainscot) {
      rect(32, -22, 630, 63, opt.wainscot);
      rect(32, -24, 630, 3, opt.wainscotLine ?? opt.wallTrim);
    }
    rect(32, 37, 630, 5, opt.sideWallShade);
    // Left and right cutaway walls
    for (const x of [8, 624]) {
      box(x, 425, 16, 360, 96, opt.sideWallBase, opt.sideWallTop, opt.sideWallShade);
      g.save();
      g.transform(0.36, 0.62, 0, 1, x, 0);
      rect(66, -96, 359, 96, opt.sideWallShade);
      if (opt.wainscot) {
        rect(66, -34, 359, 34, opt.wainscot);
        rect(66, -36, 359, 2, opt.wainscotLine ?? opt.wallTrim);
      }
      for (let i = 0; i < 6; i++) {
        rect(66 + i * 62, -96, 4, 96, opt.wallTop + '55');
      }
      g.restore();
    }
  }

  // Exit threshold mat aligned to doorPos [50, 92]
  ground(258, 384, 129, 38, opt.exitMatBorder ?? '#38241d');
  ground(260, 386, 125, 34, opt.exitMatFill ?? '#d29e62');
  ground(267, 391, 111, 24, opt.exitMatBorder ?? '#4d3228');
  textAt('出　口', 469, 254, 12, opt.exitTextColor ?? '#fff0cc');

  if (opt.drawWall) opt.drawWall(g, t, night, wet);
  if (opt.signs) {
    for (const s of opt.signs) {
      drawSignBoard(s.u, -78, s.w, 30, s.label, s.bg, s.border, s.fg, Math.min(s.size ?? 14, 14));
    }
  }
  if (opt.drawFloor) opt.drawFloor(g, t, night, wet);
}

export function drawSignBoard(
  u: number,
  topV: number,
  w: number,
  h: number,
  label: string,
  bg: string,
  border: string,
  fg: string,
  size = 15,
): void {
  rect(u - w / 2 - 3, topV - 3, w + 6, h + 6, '#181a22');
  rect(u - w / 2, topV, w, h, bg);
  rect(u - w / 2 + 2, topV + 2, w - 4, 1, border);
  rect(u - w / 2 + 2, topV + h - 3, w - 4, 1, border);
  rect(u - w / 2 + 2, topV + 2, 1, h - 4, border);
  rect(u + w / 2 - 3, topV + 2, 1, h - 4, border);
  textAt(label, u, topV + Math.round(h * 0.65), size, fg);
}

export function drawCeilingLightStrip(u: number, v: number, w: number, color = '#e6f7ff', glow = '#9ae6ff38'): void {
  line(u - w / 2 + 10, -108, u - w / 2 + 10, v, '#323a46', 1.5);
  line(u + w / 2 - 10, -108, u + w / 2 - 10, v, '#323a46', 1.5);
  rect(u - w / 2, v, w, 6, '#26303d');
  rect(u - w / 2 + 3, v + 3, w - 6, 3, color);
  halo(u, v + 6, w * 0.85, glow, 0.55);
}

export function drawPendantLamp(u: number, v: number, shadeColor: string, bulbColor: string, glowColor: string): void {
  line(u, -108, u, v - 6, '#292226', 1.5);
  rect(u - 11, v - 6, 22, 6, shadeColor);
  rect(u - 8, v, 16, 4, bulbColor);
  halo(u, v + 4, 62, glowColor, 0.55);
}

export function drawDisplayMonitor(u: number, v: number, w: number, h: number, bg: string, fg: string): void {
  rect(u - 2, v + h, 4, 5, '#1f2937');
  rect(u - 8, v + h + 4, 16, 3, '#334155');
  rect(u - 1, v - 1, w + 2, h + 2, '#0f172a');
  rect(u, v, w, h, bg);
  rect(u + 3, v + 3, Math.max(4, w - 12), 2, fg);
  rect(u + 3, v + 7, Math.max(4, w - 18), 2, fg + 'aa');
  rect(u + 3, v + 11, Math.max(4, w - 8), 2, fg + '88');
}

export function drawMiniPlant(u: number, v: number, potColor = '#8c5338'): void {
  shade(u, v + 1, 16, 6, 0.45);
  rect(u - 8, v - 14, 16, 14, potColor);
  rect(u - 9, v - 16, 18, 3, '#b87654');
  rect(u - 11, v - 32, 22, 16, '#2d5c42');
  rect(u - 7, v - 38, 14, 14, '#3e7b56');
  rect(u - 3, v - 42, 8, 8, '#5a9e6d');
  rect(u - 1, v - 22, 2, 8, '#4a3525');
}

export function drawStool(u: number, v: number, seatColor: string, legColor = '#272a34'): void {
  shade(u, v + 1, 10, 4, 0.42);
  rect(u - 5, v - 11, 2, 11, legColor);
  rect(u + 3, v - 11, 2, 11, legColor);
  rect(u - 5, v - 5, 10, 2, legColor);
  rect(u - 7, v - 15, 14, 5, seatColor);
  rect(u - 6, v - 15, 12, 1, '#ffffff44');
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
    multiplyDay?: string;
    multiplyWet?: string;
    multiplyNight?: string;
    extraGlow?: () => void;
  },
): void {
  const pushActor = (
    path: string,
    index: number,
    x: number,
    y: number,
    facing: Facing,
    moving: boolean,
  ) => {
    const p = figure(path, index, x * RX, y * RY, facing, moving, t);
    if (index === 0 && f.hero.stride !== undefined) p.stride = f.hero.stride / zoomHD;
    layers.push({ y: p.y, paint: () => b.person(p, index - 1) });
  };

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
    pushActor('npcs/' + n.npc.id, i + 1, n.x, n.y, n.facing, false);
  }

  for (const l of layers.sort((a, d) => a.y - d.y)) l.paint();

  const night = f.dayPhase === 'night';
  const wet = g.globalAlpha < 0 ? false : false;
  void wet;
  g.save();
  g.globalCompositeOperation = 'multiply';
  rect(
    -1000,
    -500,
    2800,
    1500,
    night ? (lighting?.multiplyNight ?? '#c8bfd2') : (lighting?.multiplyDay ?? '#fffdf8'),
  );
  g.restore();

  if (lighting?.extraGlow) {
    g.save();
    g.globalCompositeOperation = 'screen';
    lighting.extraGlow();
    g.restore();
  }

  if (f.walkDest) {
    const [wx, wy] = projectHD(...f.walkDest, roomGrid);
    ring(wx / zoomHD, wy / zoomHD, 7, '#ffdfab');
  }

  g.restore();
  b.focus();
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
  // Metal leg rail
  rect(u + 6, v - 10, 4, 10, frameColor);
  rect(u + w - 10, v - 10, 4, 10, frameColor);
  rect(u + 8, v - 6, w - 16, 3, frameColor);
  // Backrest behind seat
  box(x, y - d + 8, w, 6, 32, seatColor, '#e2e8f0', frameColor, 4);
  // Seat deck
  box(x, y, w, d - 6, 12, frameColor, seatColor, '#1f2937', 5);
  const segW = Math.floor((w - 10) / segments);
  for (let i = 0; i < segments; i++) {
    const sx = x + 4 + i * segW;
    ground(sx, y - d + 9, segW - 3, d - 12, cushionColor ?? seatColor, 18);
    rect(u + 6 + i * segW, v - 32, segW - 6, 16, cushionColor ?? seatColor);
    rect(u + 6 + i * segW, v - 32, segW - 6, 2, '#ffffff40');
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
  h = 20,
): void {
  const [u, v] = iso(x, y);
  shade(u + w * 0.45, v - 2, w * 0.85, d * 0.36, 0.48);
  box(x, y, w, d, h, frontColor, topColor, sideColor);
  rect(u + 6, v - h + 4, w - 12, 2, '#ffffff26');
  rect(u + 8, v - h + 10, w - 16, h - 14, sideColor);
}
