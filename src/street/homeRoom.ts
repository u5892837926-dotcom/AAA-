import { mixColor, type SkyState } from '../engine/cityClock';
import { expand, type Box } from '../engine/streetMotion';
import type { FurnitureTier } from '../types/game';
import type { HomeStationId } from './streetBridge';

export interface HomeVisualLevels {
  bedLevel: FurnitureTier;
  deskLevel: FurnitureTier;
  applianceLevel: FurnitureTier;
}

// Solid furniture footprints using the exact cafeBounds coordinate system (-378..378, 12..548)
export const HOME_SOLIDS: Box[] = [
  expand({ x0: -355, x1: -185, y0: 45, y1: 205 }, 10, 8), // bed
  expand({ x0: -135, x1: -25, y0: 20, y1: 95 }, 8, 8), // wardrobe + save diary
  expand({ x0: 145, x1: 345, y0: 32, y1: 148 }, 10, 8), // desk
  expand({ x0: -355, x1: -195, y0: 265, y1: 395 }, 10, 8), // kitchen
  expand({ x0: 185, x1: 360, y0: 255, y1: 425 }, 10, 8), // bathroom
];

export function resolveHomeStation(x: number, y: number): HomeStationId | null {
  if (x <= -140 && y <= 235) return 'bed';
  if (x >= -155 && x <= 25 && y <= 135) return 'wardrobe';
  if (x >= 100 && y <= 195) return 'desk';
  if (x <= -140 && y >= 235 && y <= 440) return 'kitchen';
  if (x >= 140 && y >= 220 && y <= 455) return 'bathroom';
  return null;
}

export function drawHomeRoom(params: {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  nowMs: number;
  sky: SkyState;
  rain: boolean;
  levels: HomeVisualLevels;
  playerY: number;
  nearStation: HomeStationId | null;
  wood: HTMLImageElement;
  rug: HTMLImageElement;
  drawPlayer: () => void;
}): void {
  const { ctx: g, sky, rain, levels, playerY, nearStation, wood, rug, drawPlayer } = params;
  const rect = (x: number, y: number, w: number, h: number, color: string) => {
    g.fillStyle = color;
    g.fillRect(x, y, w, h);
  };
  const ground = (x: number, y: number, w: number, d: number, color: string, z = 0) => {
    g.save();
    g.transform(1, 0, 0.36, 0.62, x + 0.36 * y, 0.62 * y - z);
    rect(0, 0, w, d, color);
    g.restore();
  };
  const box = (
    x: number,
    y: number,
    w: number,
    d: number,
    h: number,
    front: string,
    top: string,
    side = '#5b3f30',
    z = 0,
  ) => {
    g.save();
    g.translate(x + 0.36 * y, 0.62 * y - z);
    g.save();
    g.transform(0.36, 0.62, 0, 1, 0, 0);
    rect(-d, -h, d, h, side);
    g.restore();
    rect(0, -h, w, h, front);
    rect(0, -1, w, 1, '#26141955');
    g.restore();
    ground(x, y - d, w, d, top, z + h);
  };
  const halo = (x: number, y: number, r: number, color: string) => {
    g.save();
    const base = color.slice(0, 7);
    const alpha = color.length === 9 ? parseInt(color.slice(7, 9), 16) / 255 : 1;
    const at = (f: number) =>
      base +
      Math.round(Math.max(0, Math.min(1, alpha * f)) * 255)
        .toString(16)
        .padStart(2, '0');
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, at(1));
    grad.addColorStop(0.45, at(0.4));
    grad.addColorStop(1, base + '00');
    g.fillStyle = grad;
    g.fillRect(x - r, y - r, r * 2, r * 2);
    g.restore();
  };
  const textAt = (t: string, x: number, y: number, size = 11, color = '#fff5d8') => {
    g.fillStyle = color;
    g.font = size + 'px "Fusion Pixel 12px Proportional zh_hans",sans-serif';
    g.textAlign = 'center';
    g.fillText(t, x, y);
  };
  const tag = (label: string, x: number, y: number, active: boolean) => {
    const w = label.length * 11 + 22;
    rect(x - w / 2, y - 13, w, 16, active ? '#3a2214f0' : '#1b1414cc');
    if (active) {
      g.strokeStyle = '#ffcf73';
      g.lineWidth = 1;
      g.strokeRect(x - w / 2, y - 13, w, 16);
    }
    textAt(label, x, y - 1, 10, active ? '#ffd878' : '#efe3c6');
  };

  // Dark outer backdrop matching cafeShell
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = mixColor('#141118', '#090b16', sky.night);
  g.fillRect(0, 0, params.width, params.height);
  g.restore();

  // Floor slab (exact cafeBounds dimensions)
  box(-412, 558, 824, 558, 20, '#3a251f', '#6b4a36', '#1e1620', -20);
  g.save();
  g.transform(1, 0, 0.36, 0.62, 0, 0);
  if (wood.naturalWidth) {
    const pat = g.createPattern(wood, 'repeat');
    if (pat) {
      pat.setTransform(new DOMMatrix().scale(1.8));
      g.fillStyle = pat;
      g.fillRect(-402, 0, 804, 554);
    }
  } else {
    rect(-402, 0, 804, 554, '#8d6446');
  }
  rect(-402, 0, 804, 554, '#361c1522');
  // Subtle bathroom cement/tile floor zone
  rect(
    180,
    250,
    215,
    200,
    levels.applianceLevel >= 3 ? '#dce6e8cc' : levels.applianceLevel === 2 ? '#c4ccd0cc' : '#858886bb',
  );
  if (levels.applianceLevel >= 2) {
    for (let tx = 180; tx < 395; tx += 22) rect(tx, 250, 1, 200, '#5f748044');
    for (let ty = 250; ty < 450; ty += 22) rect(180, ty, 215, 1, '#5f748044');
  }
  // Rug grows richer with bed tier
  if (levels.bedLevel >= 2) {
    if (rug.naturalWidth) g.drawImage(rug, -345, 210, 205, 92);
    rect(-345, 210, 205, 92, levels.bedLevel === 3 ? '#8c3d3240' : '#4a6b5e35');
  }
  if (levels.bedLevel === 3 && rug.naturalWidth) {
    g.drawImage(rug, -85, 195, 180, 165);
    rect(-85, 195, 180, 165, '#c48d4e2a');
  }
  g.restore();

  // Back plaster wall + side walls
  box(-412, 0, 824, 20, 196, '#d9cbb4', '#a89278', '#685143');
  rect(-402, -196, 804, 34, '#e5d9c4');
  rect(-402, -8, 804, 8, '#6e4e38'); // baseboard
  // Side walls
  for (const sx of [-412, 396]) {
    box(sx, 558, 16, 558, 118, '#7a5943', '#d4be9e', '#584138');
  }
  // Framed rooftop window on north wall (center-right above desk/aisle)
  const winX = 28;
  const winY = -152;
  const winW = 104;
  const winH = 82;
  rect(winX - 4, winY - 4, winW + 8, winH + 8, '#4a3225');
  const skyPane = mixColor('#8eb6d8', '#152242', sky.night);
  rect(winX, winY, winW, winH, skyPane);
  if (sky.night > 0.35) {
    rect(winX + 18, winY + 18, 2, 2, '#fff5cc');
    rect(winX + 74, winY + 14, 2, 2, '#fff5cc');
    rect(winX + 62, winY + 40, 2, 2, '#fff5cc');
    rect(winX + 10, winY + 56, 84, 26, '#2b3348');
    rect(winX + 24, winY + 62, 6, 8, '#ffbe66');
    rect(winX + 54, winY + 66, 6, 8, '#ffbe66');
  } else {
    rect(winX + 10, winY + 58, 84, 24, '#8b999c');
  }
  if (rain) {
    g.strokeStyle = '#d4ebff88';
    g.lineWidth = 1;
    for (let i = 0; i < 16; i++) {
      const rx = winX + ((i * 7 + params.nowMs * 0.02) % winW);
      const ry = winY + ((i * 19 + params.nowMs * 0.14) % winH);
      g.beginPath();
      g.moveTo(rx, ry);
      g.lineTo(rx - 2, Math.min(winY + winH, ry + 10));
      g.stroke();
    }
  }
  rect(winX + winW / 2 - 1, winY, 2, winH, '#4a3225');
  rect(winX, winY + winH / 2 - 1, winW, 2, '#4a3225');
  rect(winX - 6, winY + winH, winW + 12, 4, '#b89f82');

  const oval = (x: number, y: number, w: number, h: number, color: string) => {
    g.fillStyle = color;
    g.beginPath();
    g.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
    g.fill();
  };

  function path(color: string, width: number, ...points: number[]) {
    g.beginPath();
    g.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length; i += 2) g.lineTo(points[i], points[i + 1]);
    if (width) {
      g.strokeStyle = color;
      g.lineWidth = width;
      g.stroke();
    } else {
      g.fillStyle = color;
      g.closePath();
      g.fill();
    }
  }
  function pot(x: number, y: number) {
    rect(x - 8, y - 14, 16, 14, '#a64d32');
    rect(x - 10, y - 15, 20, 4, '#e49261');
    for (const dx of [-9, 0, 9]) {
      path('#234b3c', 2, x, y - 14, x + dx, y - 25);
      oval(x + dx, y - 25 - (dx ? 0 : 5), 5, 8, dx > 0 ? '#52744b' : '#719054');
    }
  }
  function mug(x: number, y: number, glass = false) {
    if (!glass) {
      oval(x + 7, y - 6, 5, 6, '#efe1bb');
      oval(x + 7, y - 6, 3, 4, '#735449');
    }
    rect(x - 6, y - 14, 12, 14, glass ? '#c3e6eca8' : '#ecbb65');
    oval(x, y - 14, 6, 3, '#ffefda');
    oval(x, y - 14, 4, 2, glass ? '#99becc' : '#623628');
    rect(x - 4, y - 11, 2, 9, '#fffdeb');
    if (glass) rect(x - 6, y - 7, 12, 2, '#b9efff');
  }
  // Daylight follows the existing city clock, projected through four panes.
  if (!rain && sky.sunStrength > 0) {
    g.save();
    const drift = (sky.minutes - 720) / 240;
    g.transform(1, 0, 0.36 - drift * 0.18, 0.62, 99 - drift * 109, 39 + Math.abs(drift) * 62);
    g.globalAlpha = 0.34 * sky.sunStrength;
    for (const x of [0, 43]) for (const y of [0, 67]) rect(x, y, 39, 61, '#fff1a9');
    g.restore();
  }
  rect(-402, -10, 804, 2, '#ae8259');
  // Two neighboring rooftops, railing, shop awning and a laundry line.
  for (let i = 0; i < 3; i++) {
    const x = 29 + i * 34,
      y = [-108, -126, -114][i];
    rect(x, y, 33, -70 - y, mixColor(['#aa8568', '#748f96', '#c69878'][i], '#22304b', sky.night));
    rect(x - 1, y, 35, 3, '#475061');
    for (let j = 0; j < 3; j++)
      for (let k = 0; k < 3; k++)
        rect(x + 4 + j * 10, y + 6 + 10 * k, 5, 7, sky.night > 0.4 && (i + j + k) % 3 ? '#ffcc76' : '#465565');
  }
  rect(53, -82, 48, 5, '#b84530');
  for (let i = 0; i < 6; i++) rect(54 + i * 8, -82, 4, 5, '#ffe1a2');
  rect(79, -138, 2, 13, '#524a4a');
  rect(72, -135, 16, 2, '#524a4a');
  rect(79, -152, 3, 82, '#543e30');
  rect(28, -112, 104, 3, '#543e30');
  rect(14, -162, 132, 4, '#583831');
  for (const [start, count] of [
    [18, 5],
    [120, 3],
  ]) {
    for (let i = 0; i < count; i++) {
      const x = start + i * 8;
      rect(x, -158, 8, 96 + (i % 2) * 3, '#587879');
      rect(x, -158, 4, 97 + (i % 2) * 3, '#89a39a');
      for (let j = 0; j < 6; j++) {
        rect(x + 1, -149 + 13 * j, 3, 1, '#e0eedb55');
        rect(x + 6, -142 + 13 * j, 1, 5, '#28444e66');
      }
      rect(x, -71, 8, 3, '#ded7aa');
      rect(x + 1, -66, 4, 1, '#304f56');
      rect(x + 2, -164, 3, 7, '#b69462');
    }
  }
  // Tear-off calendar.
  rect(-166, -135, 46, 55, '#7f5b45');
  rect(-164, -133, 42, 52, '#fff2cb');
  rect(-164, -133, 42, 12, '#b04b39');
  for (const x of [-156, -131]) {
    rect(x, -136, 3, 8, '#624634');
    rect(x + 1, -136, 1, 6, '#ffdd96');
  }
  path('#c09965', 0, -129, -81, -122, -88, -122, -81);
  for (let i = 0; i < 7; i++)
    for (let j = 0; j < 5; j++) rect(-161 + i * 5, -116 + j * 7, 3, 4, i > 4 ? '#bf4a34' : '#635446');
  path('#b34e33', 1, -151, -103, -144, -103, -144, -96, -151, -96, -151, -103);
  // Low woven runner and knotted fringe.
  g.save();
  g.transform(1, 0, 0.36, 0.62, 0, 0);
  rect(-92, 398, 182, 58, '#714033');
  rect(-89, 401, 176, 52, '#bf8353');
  rect(-86, 406, 170, 42, '#426963');
  for (let i = 0; i < 11; i++) {
    const x = -78 + i * 15;
    path('#f0c58b', 2, x - 6, 427, x, 413, x + 6, 427, x, 441, x - 6, 427);
    rect(x - 2, 424, 4, 6, '#dc7451');
  }
  for (let y = 403; y < 455; y += 5) {
    rect(-99, y, 7, 2, '#dabc92');
    rect(90, y, 7, 2, '#dabc92');
  }
  g.restore();
  if (levels.deskLevel >= 2) pot(111, -68);
  // Paper travel print, pinholes and a round enamel clock.
  g.save();
  g.translate(46, -10);
  rect(-296, -106, 65, 83, '#62422e33');
  rect(-299, -109, 64, 82, '#f5e4bd');
  rect(-293, -103, 52, 50, '#8da9a4');
  oval(-256, -90, 9, 9, '#da6338');
  for (let j = 0; j < 52; j++) {
    const h = 17 + Math.sin(j * 0.13) * 8 + Math.cos(j * 0.32) * 4;
    rect(-293 + j, -53 - h, 1, h, '#3c655a');
  }
  textAt('东 桥 印 象', -267, -36, 10, '#833524');
  for (const x of [-294, -240]) oval(x, -105, 2, 2, '#70402d');
  g.restore();
  g.save();
  g.translate(168, -61);
  oval(193, -52, 25, 25, '#623e2d');
  oval(193, -52, 21, 21, '#fff2cd');
  for (let i = 0; i < 12; i++)
    oval(193 + 17 * Math.sin((i * Math.PI) / 6), -52 + 17 * Math.cos((i * Math.PI) / 6), 1, 1, '#573a29');
  g.strokeStyle = '#432c21';
  g.lineWidth = 2.5;
  for (const [period, r] of [
    [60, 16],
    [720, 11],
  ]) {
    const angle = (sky.minutes / period) * Math.PI * 2;
    path('#432c21', 2, 193, -52, 193 + r * Math.sin(angle), -52 - r * Math.cos(angle));
  }
  oval(193, -52, 2, 2, '#b84223');
  g.restore();
  // Top-floor wall-mounted AC unit (appliance Lv.3!)
  if (levels.applianceLevel === 3) {
    rect(-368, -95, 86, 26, '#f0eee8');
    rect(-364, -75, 78, 4, '#a8b0b5');
    rect(-294, -89, 5, 5, '#4ee07a');
  }
  // Framed art print & wall shelf on Lv.3 bed / desk
  if (levels.bedLevel === 3) {
    rect(-330, -142, 48, 38, '#3f281b');
    rect(-326, -138, 40, 30, '#e8cfa6');
    rect(-322, -124, 32, 12, '#6f8e7e');
    rect(-302, -134, 10, 10, '#df9352');
  }
  if (levels.deskLevel === 3) {
    box(155, -2, 180, 16, 8, '#5a3a28', '#8a5d40', '#3f281d', 98);
    for (let k = 0; k < 9; k++) {
      rect(
        168 + k * 14,
        -128 - (k % 3) * 4,
        10,
        22 + (k % 3) * 4,
        ['#8c3c30', '#3c6258', '#c88d3a', '#48526e'][k % 4],
      );
    }
  }
  // Hanging warm ceiling light fixture
  rect(-4, -196, 3, 52, '#3d302a');
  g.fillStyle = '#c47b3a';
  g.beginPath();
  g.arc(-2, -134, 16, Math.PI, Math.PI * 2);
  g.fill();
  rect(-10, -134, 16, 5, '#fff4b8');
  halo(-2, -126, 95, '#ffca6e55');

  // South exit mat
  ground(-56, 526, 112, 26, '#8a523e');
  ground(-50, 530, 100, 18, '#5d3228');

  // Y-sorted room furniture stations
  type Layer = { y: number; paint: () => void };
  const layers: Layer[] = [];

  // 1. BED (top-left) — clearly distinct Lv.1 / Lv.2 / Lv.3
  layers.push({
    y: 205,
    paint: () => {
      const b = levels.bedLevel;
      const w = b === 3 ? 168 : b === 2 ? 152 : 138;
      const d = b === 3 ? 132 : b === 2 ? 120 : 108;
      const frame = b === 3 ? '#5e3c2c' : b === 2 ? '#8f5f3c' : '#6c747a';
      const blanket = b === 3 ? '#d8825a' : b === 2 ? '#5d8a74' : '#6e849e';
      box(-352, 198, w, d, b === 3 ? 28 : 22, frame, '#f0eadb', '#3f302c');
      // Headboard
      box(
        -352,
        198 - d + 12,
        w,
        12,
        b === 3 ? 58 : b === 2 ? 44 : 40,
        b === 3 ? '#a07258' : frame,
        frame,
        '#3f302c',
      );
      const z = b === 3 ? 28 : 22;
      const seam = 198 - d + 44;
      box(-350, 198, w - 4, d - 14, 6, '#c7aa8e', '#f7e8cf', '#b89779', z);
      box(-349, 199, w - 6, d - 43, 9, '#493d42', blanket, '#433443', z + 5);

      // Quilt folds in the plane of the mattress.
      g.save();
      g.transform(1, 0, 0.36, 0.62, -349 + 0.36 * seam, 0.62 * seam - z - 14);
      const drop = d - 45;
      // Turned-under hem and uneven tension across the foot of the quilt.
      for (let x = 0; x < w - 12; x += 6) {
        const hem = drop - 6 - Math.round(2 * Math.sin(x / 13));
        rect(x, hem, 6, 5, '#43213244');
        rect(x, hem, 4, 1.5, '#fff1ccaa');
      }
      for (const x of [9, w - 22]) {
        path('#371e2d55', 0, x, 7, x + 9, 24, x + 2, drop - 4);
        path('#ffebbe88', 1, x, 9, x + 6, 23, x, drop - 6);
      }
      for (let i = 5; i < w - 20; i += 23) {
        path('#3c233345', 0, i, drop, i + 8, drop * 0.3, i + 5, drop);
        path('#fff3c660', 2, i + 5, drop - 1, i + 9, drop * 0.48);
      }
      if (b > 1) {
        for (let i = 12; i < drop; i += 15) rect(0, i, w - 6, 2, '#fff4c544');
        rect(0, drop - 10, w - 6, 4, '#f9d295');
      }
      if (b === 3)
        for (let row = 0; row < 3; row++)
          for (let col = 0; col < 6; col++) {
            const x = 13 + col * 25 + (row % 2) * 9,
              y = 20 + row * 22;
            path('#fff1bd', 0, x - 7, y, x, y - 9, x + 7, y, x, y + 9);
            oval(x, y, 3, 4, '#963e32');
          }
      g.restore();
      for (const x of [-349, -367 + w]) rect(x + 0.36 * 198, 113, 12, 12, '#483025');
      const hy = 198 - d + 12;
      for (let x = 8; x < w - 10; x += 18)
        rect(
          -352 + x + 0.36 * hy,
          0.62 * hy - (b === 3 ? 54 : b === 2 ? 42 : 38),
          9,
          b === 3 ? 19 : b === 2 ? 12 : 5,
          '#f3c79177',
        );
      box(-350, seam + 9, w - 5, 12, 4, '#ab8b67', '#f1d8ae', '#664639', z + 14);
      for (const x of b === 3 ? [-337, -268] : [-352 + w / 2 - 29]) {
        box(x, seam - 3, 58, 23, 8, '#d4bfa6', '#fff6df', '#c7ac92', z + 6);
        ground(x + 4, seam - 23, 50, 17, '#fffcf2', z + 15);
        ground(x + 9, seam - 24, 2, 19, '#dcc194', z + 15);
        for (let i = 0; i < 5; i++) {
          ground(x + 17 + i * 5, seam - 15 - Math.min(i, 4 - i), 5, 4, '#dab99355', z + 15);
        }
        ground(x + 50, seam - 21, 2, 13, '#dec9b3', z + 15);
      }

      // A pair left askew, soft soles and striped straps.
      for (const x of [-78, -57]) {
        const y = x === -78 ? 104 : 108;
        oval(x, y + 3, 9, 13, '#301b24a0');
        oval(x, y, 8, 13, '#eee0bc');
        oval(x, y - 4, 9, 7, b === 3 ? '#7d3540' : '#365d68');
        rect(x - 7, y - 4, 14, 2, '#ebbf7b');
        oval(x, y + 7, 5, 3, '#c1a37b88');
        path('#ffedc894', 1, x - 6, y - 6, x - 2, y - 9, x + 3, y - 8);
      }
      const nx = -352 + w + 5;
      box(nx, 132, 48, 39, 32, '#74472e', '#c18b59', '#513022');
      const a = nx + 0.36 * 132;
      rect(a + 4, 54, 40, 15, '#a96f42');
      rect(a + 19, 58, 9, 3, '#ffd085');
      rect(a + 20, 61, 9, 2, '#603528');
      rect(a + 7, 64, 12, 1, '#c88659');
      rect(a + 32, 57, 7, 1, '#7e4929');
      oval(a + 5, 34, 10, 4, '#483528');
      rect(a + 3, 10, 4, 25, '#dba764');
      path('#e8a454', 0, a - 8, 16, a - 3, 0, a + 13, 0, a + 18, 16);
      oval(a + 5, 16, 13, 3, '#fff1b7');
      halo(a + 5, 20, 43, '#ffc66499');
      mug(a + 29, 34, true);
      rect(a + 13, 38, 21, 10, '#222030');
      rect(a + 15, 39, 16, 7, '#71b2c0');
      path('#fff2cf', 1.6, a + 34, 43, a + 52, 43, a + 56, 55, a + 55, 79, a + 62, 87, a + 74, 82);
      rect(a + 73, 79, 5, 6, '#f9eacc');
      if (b >= 2) {
        // Folded throw at the foot.
        box(-322, 196, 65, 18, 5, '#764434', '#e5b871', '#b98450', z + 15);
        for (let j = 0; j < 9; j++) rect(-250 + j * 7, 123 - z - 16, 2, 7, '#ffe5ae');
      }
      tag(
        `床铺 Lv.${b} · 睡觉 E`,
        -268 + 0.36 * 118,
        0.62 * (198 - d) - (b === 3 ? 66 : 58),
        nearStation === 'bed',
      );
    },
  });

  // 2. WARDROBE + DIARY SAVE POINT (north-center-left)
  layers.push({
    y: 95,
    paint: () => {
      box(-132, 92, 94, 48, 118, '#7a5136', '#a87552', '#4c3222');
      const u = -132 + 0.36 * 92;
      const v = 0.62 * 92;

      g.save();
      g.translate(u, v);
      rect(4, -112, 86, 106, '#33262a');
      rect(6, -102, 76, 3, '#d1a978');
      for (let i = 0; i < 4; i++) {
        const x = 10 + i * 11;
        path('#c5ac89', 1, x + 6, -101, x + 6, -95, x - 2, -89, x + 16, -89, x + 6, -95);
        path(
          ['#547a85', '#c58152', '#eddfb0', '#8b4a4d'][i],
          0,
          x - 3,
          -89,
          x + 13,
          -89,
          x + 17,
          -78,
          x + 13,
          -69,
          x + 12,
          -43 - (i % 2) * 12,
          x,
          -43 - (i % 2) * 12,
          x,
          -72,
          x - 6,
          -74,
        );
        rect(x + 4, -84, 2, 32, '#40233544');
      }
      rect(5, -36, 49, 4, '#a16f4e');
      for (let i = 0; i < 3; i++) rect(10 + i, -14 - i * 7, 31, 6, ['#bb7951', '#aec9c2', '#ebdbb4'][i]);
      rect(49, -114, 42, 111, '#936441');
      rect(54, -108, 32, 95, '#744931');
      rect(56, -106, 29, 90, '#865838');
      for (const x of [58, 65, 74, 81]) {
        path('#51291755', 1, x, -103, x - 2, -79, x + 1, -61, x, -21);
      }
      oval(73, -40, 3, 6, '#633b2866');
      oval(73, -40, 1, 4, '#a97144');
      rect(54, -64, 4, 16, '#f5c878');
      path('#a87850', 0, 0, -116, -18, -106, -18, 10, 0, 0);
      rect(-15, -59, 3, 14, '#e6c380');
      // Old leather suitcase on top, brass clasps and luggage tag.
      rect(7, -151, 61, 28, '#9a4531');
      rect(7, -141, 61, 2, '#542d28');
      path('#482628', 3, 29, -151, 29, -158, 45, -158, 45, -151);
      for (const x of [14, 55]) {
        rect(x, -151, 5, 28, '#63362b');
        rect(x, -143, 6, 6, '#eac37c');
      }
      rect(40, -137, 10, 9, '#f1d9aa');
      g.restore();
      box(-32, 86, 26, 18, 30, '#9c4b39', '#bc634c', '#5e2e24');
      rect(u + 98, v - 40, 21, 7, '#fff2c7');
      tag('衣柜/日记存档 E', u + 36, v - 166, nearStation === 'wardrobe');
    },
  });

  // 3. DESK (top-right) — clearly distinct Lv.1 / Lv.2 / Lv.3
  layers.push({
    y: 148,
    paint: () => {
      const dk = levels.deskLevel;
      const top = dk === 3 ? '#6b4732' : dk === 2 ? '#b88858' : '#e6e8ec';
      const leg = dk === 3 ? '#3b2820' : dk === 2 ? '#785032' : '#96a0a8';
      const w = dk === 3 ? 190 : dk === 2 ? 156 : 124;
      for (const x of [156, 152 + w - 11]) for (const y of [69, 115]) box(x, y, 7, 7, 33, leg, top, '#483328');
      box(152, 116, w, 58, 5, leg, top, '#3c2e28', 32);
      box(152 + w - 41, 114, 39, 49, 14, leg, top, '#483328', 18);
      rect(152 + w - 26 + 0.36 * 114, 43, 13, 2, '#e5ba67');
      const u = 152 + 0.36 * 116;
      const v = 0.62 * 116 - 36;

      const sx = u + 23;
      if (dk === 3) {
        // Corkboard with two postcards and a clipped concert stub.
        rect(221, -94, 87, 20, '#905337');
        for (let j = 0; j < 3; j++) {
          rect(226 + 27 * j, -91, 22, 14, ['#edc675', '#9ac2bf', '#f1e9d7'][j]);
          rect(231 + 27 * j, -87, 11, 2, '#835541');
          rect(231 + 27 * j, -83, 8, 2, '#916650');
          oval(236 + 27 * j, -90, 2, 2, '#ad332a');
        }
      }
      // Hinged laptop with editor, sidebar, and separate keyboard deck.
      rect(sx - 2, -32, 54, 37, '#26272e');
      rect(sx, -29, 50, 30, '#194160');
      rect(sx, -29, 50, 5, '#529cb1');
      rect(sx + 2, -22, 9, 21, '#273145');
      for (let i = 0; i < 5; i++) {
        rect(
          sx + 14 + (i % 3) * 3,
          -21 + i * 4,
          [27, 16, 20, 31, 22][i],
          2,
          ['#edba76', '#a1dbd2', '#f2efe0'][i % 3],
        );
      }
      path('#b0bbc4', 0, sx - 2, 5, sx + 52, 5, sx + 65, 26, sx + 9, 26);
      for (let j = 0; j < 4; j++)
        for (let k = 0; k < 10; k++) rect(sx + 3 + j * 2 + k * 5, 7 + j * 3, 4, 2, '#343847');
      rect(sx + 29, 20, 13, 5, '#7c8998');
      mug(u + 9, 29);
      // Faint cup stain on the laminate, edge stitching beside the upgraded mouse.
      oval(u + 21, 29, 8, 3, '#945c3044');
      oval(u + 21, 29, 6, 2, top);
      path('#f4f3dc33', 0, sx, -30, sx + 18, -30, sx + 4, 2, sx, 2);
      if (dk >= 2) {
        const px = u + 89;
        rect(px, -17, 13, 20, '#3c625a');
        for (let i = 0; i < 3; i++)
          path(['#d38b4b', '#ad4334', '#262839'][i], 2, px + 5 + i * 2, -12, px - 2 + i * 8, -30 - i * 3);
        oval(px + 7, 25, 7, 9, '#3f4353');
        rect(px + 6, 17, 2, 5, '#d4bf9b');
        path('#f6e6b855', 1, px - 4, 16, px + 1, 17, px, 27);
        for (let i = 0; i < 5; i++) rect(px - 6 + i * 6, 35, 3, 1, '#ecd39c');
      }
      if (dk === 3) {
        const mx = u + 109;
        rect(mx + 21, -8, 6, 16, '#212534');
        rect(mx + 11, 6, 26, 3, '#323b49');
        rect(mx, -45, 48, 39, '#212534');
        rect(mx + 3, -42, 42, 31, '#699bb7');
        for (let i = 0; i < 6; i++) rect(mx + 6 + i * 6, -15 - ((i * 7) % 19), 4, 3 + ((i * 7) % 19), '#feecba');
        halo(mx + 24, -22, 32, '#88deff44');
      }
      const cx = u + 52;
      for (const dx of [-15, 12]) rect(cx + dx, 66, 5, 29, leg);
      oval(cx, 69, 23, 9, leg);
      rect(cx - 19, 33, 39, 39, dk === 3 ? '#24313a' : '#835636');
      rect(cx - 15, 38, 31, 24, dk === 3 ? '#465766' : '#af7f4c');
      path(
        '#345469',
        0,
        cx - 20,
        34,
        cx + 3,
        32,
        cx + 14,
        41,
        cx + 10,
        60,
        cx + 3,
        58,
        cx + 1,
        77,
        cx - 22,
        74,
        cx - 21,
        55,
        cx - 25,
        69,
        cx - 33,
        65,
      );
      path('#91b5bc', 2, cx - 17, 35, cx - 6, 45, cx + 2, 34);
      rect(cx - 8, 46, 2, 26, '#28384a');
      rect(cx - 19, 52, 8, 7, '#527487');
      const lx = u;
      oval(lx, v - 20, 10, 4, '#323a33');
      rect(lx - 1, v - 51, 3, 31, '#364e45');
      rect(lx - 8, v - 55, 16, 6, '#346859');
      rect(lx - 13, v - 49, 26, 7, '#427e68');
      oval(lx, v - 42, 11, 3, '#ffea9b');
      halo(lx, v - 33, 36, '#ffe69480');
      for (let i = 0; i < 3; i++) {
        const x = 152 + w - 33 + i * 2;
        box(x, 106, 25, 16, 4, '#ebd4ad', ['#b54030', '#49675d', '#40608b'][i], '#533122', 37 + i * 4);
      }
      tag(`书桌 Lv.${dk} · 学习/接单 E`, u + w / 2 + 13, -57, nearStation === 'desk');
    },
  });

  // 4. KITCHENETTE (mid-left) — clearly distinct Lv.1 / Lv.2 / Lv.3
  layers.push({
    y: 395,
    paint: () => {
      const app = levels.applianceLevel;
      const counterColor = app === 3 ? '#d8e0e4' : app === 2 ? '#b8b0a0' : '#7a7e82';
      const frontColor = app === 3 ? '#4c6d64' : app === 2 ? '#8f6948' : '#585c60';
      // Backsplash supports the spice shelf and hood.
      rect(-232, 123, 153, 43, app === 1 ? '#978772' : '#98b2aa');
      for (let i = 0; i < 8; i++) rect(-232 + 19 * i, 123, 1, 43, '#ede1cb66');
      for (let i = 0; i < 3; i++) rect(-232, 124 + 14 * i, 153, 1, '#ede1cb66');
      box(-352, 388, 152, 58, 42, frontColor, counterColor, '#343638');
      const u = -352 + 0.36 * 388;
      const v = 0.62 * 388 - 42;
      for (let j = 0; j < 3; j++) {
        rect(u + 4 + j * 49, v + 4, 45, 34, '#22171844');
        rect(u + 6 + j * 49, v + 6, 41, 30, frontColor);
        rect(u + 22 + j * 49, v + 9, 12, 3, '#d5c8ac');
      }
      ground(-345, 338, 90, 43, '#252631', 43);
      for (const dx of [16, 57]) {
        oval(u + dx, v - 17, 17, 9, '#9ca4a2');
        oval(u + dx, v - 17, 14, 7, '#191d28');
        oval(u + dx, v - 17, 10, 5, '#5085bb');
        oval(u + dx, v - 3, 4, 2, '#afae9b');
      }
      rect(u - 5, v - 29, 42, 4, '#281a17');
      rect(u + 2, v - 32, 28, 15, '#a53f26');
      oval(u + 16, v - 18, 14, 5, '#a53f26');
      oval(u + 16, v - 32, 15, 6, '#e8d2a6');
      oval(u + 16, v - 36, 5, 3, '#362826');
      rect(u + 4, v - 26, 3, 8, '#ffd79b77');
      rect(u + 24, v - 24, 5, 2, '#e7bca1');
      rect(u + 25, v - 23, 3, 2, '#523130');
      rect(u + 64, v - 23, 22, 3, '#522e1e');
      oval(u + 57, v - 21, 16, 8, '#14161e');
      oval(u + 57, v - 23, 12, 5, '#5b514a');
      if (app >= 2) {
        // Mini-fridge (Lv.2) or tall fridge (Lv.3), sized clear of the tag & bed
        const fh = app === 3 ? 74 : 52;
        box(-202, 386, 40, 42, fh, '#e2eaee', '#f6f8fa', '#b4c2c9');
      }
      if (app === 3) {
        // Range hood + warm under-cabinet strip
        box(-348, 368, 118, 28, 22, '#aeb8be', '#cdd4d8', '#7d868c', 82);
        rect(u + 12, v - 42, 108, 3, '#ffe49e');
        halo(u + 66, v - 32, 44, '#ffd47855');
      }
      g.save();
      g.translate(u, v);
      // Two gas rings, a chipped enamel pot and a fried egg.
      for (const x of [16, 57]) {
        for (let i = -2; i <= 2; i++) {
          const h = 6 + Math.sin(params.nowMs * 0.009 + i + x) * 2;
          path('#59caff', 0, x + i * 5 - 3, -11, x + i * 5, -11 - h, x + i * 5 + 3, -11);
          rect(x + i * 5 - 1, -13, 2, 2, '#d8fbff');
        }
        halo(x, -14, 17, '#56caff66');
      }
      oval(56, -24, 9, 4, '#ffefd3');
      oval(55, -25, 4, 3, '#f7ac22');
      path('#fff9e9bb', 1.5, 8, -41, 6, -46, 10, -51, 8, -57);
      rect(3, -28, 5, 3, '#ecc77b');
      // Rack behind the sink, caps and paper labels.
      rect(72, -44, 61, 5, '#73462d');
      for (let j = 0; j < 5; j++) {
        const x = 75 + j * 12,
          h = 14 + (j % 3) * 4;
        const color = ['#77442a', '#b27b29', '#913925', '#426452', '#efe4bd'][j];
        rect(x, -44 - h, 9, h, color);
        rect(x + 2, -49 - h, 5, 6, color);
        rect(x + 1, -51 - h, 7, 4, j % 2 ? '#b53b26' : '#e9c361');
        rect(x + 1, -55, 7, 7, '#ffe4ae');
        rect(x + 2, -53, 5, 2, '#a6442f');
      }
      oval(111, -17, 27, 13, '#d7e1dc');
      oval(111, -17, 24, 10, '#465762');
      for (let j = 0; j < 3; j++) {
        oval(103 + j * 7, -19, 7, 10, '#86a8ab');
        oval(103 + j * 7, -20, 6, 10, '#f3e8cc');
        oval(103 + j * 7, -20, 4, 7, '#9bb9c2');
      }
      oval(119, -12, 12, 5, '#f7f0d6');
      oval(119, -13, 9, 3, '#7eabaf');
      path('#4b5961', 6, 130, -21, 130, -36, 116, -36, 116, -30);
      path('#ddedef', 2, 129, -22, 129, -37, 115, -37, 115, -32);
      rect(51, 8, 46, 3, '#b8b5a3');
      rect(60, 7, 23, 29, '#e4bf7b');
      for (const x of [62, 69, 76]) rect(x, 7, 3, 29, '#ad6943');
      rect(60, 30, 23, 3, '#f9e6c0');
      if (app >= 2) {
        // Rice cooker on the fridge.
        const top = app === 3 ? -34 : -12;
        rect(154, top - 22, 27, 22, '#e7daca');
        oval(167, top - 22, 14, 5, '#947566');
        rect(161, top - 30, 13, 4, '#403734');
        rect(162, top - 13, 12, 6, '#4c4544');
        rect(169, top - 12, 3, 3, '#f56c39');
        rect(151, top + 17, 38, 2, '#889094');
        rect(155, top + 22, 3, 15, '#677984');
        rect(167, top + 6, 10, 8, '#ca5e49');
      }
      if (app === 3) {
        rect(-6, -78, 106, 16, '#455564');
        for (let x = 0; x < 87; x += 5) rect(x, -75, 2, 9, '#88999e');
        rect(91, -74, 5, 4, '#72ed8c');
        rect(-5, -61, 75, 3, '#ffe19c');
      }
      g.restore();
      tag(`小厨房 Lv.${app} · 做饭 E`, u + 76, v + 66, nearStation === 'kitchen');
    },
  });

  // 5. BATHROOM (mid-right) — clearly distinct Lv.1 / Lv.2 / Lv.3
  layers.push({
    y: 425,
    paint: () => {
      const app = levels.applianceLevel;
      const wallFront = '#788984';
      const wallTop = app === 3 ? '#eef8fa' : app === 2 ? '#cfd4d8' : '#787a76';
      box(188, 326, 168, 16, 96, wallFront, wallTop, '#6e767a');
      const u = 188 + 0.36 * 326;
      const v = 0.62 * 326;
      g.save();
      g.translate(u, v);
      // Wet wall, grout lines, and a small mirrored wash station.
      rect(0, -96, 168, 96, app === 1 ? '#788984' : app === 2 ? '#87a7b2' : '#577f86');
      for (let x = 0; x < 168; x += 21) rect(x, -96, 1, 96, '#e0efe956');
      for (let y = -94; y < 0; y += 19) rect(0, y, 168, 1, '#e0efe956');
      if (app === 3) halo(36, -62, 61, '#fff5bda0');
      rect(8, -89, 53, 52, app === 3 ? '#fff2bc' : '#50483e');
      rect(11, -86, 47, 46, '#83b4c9');
      for (const x of [14, 27, 43, 50]) {
        const end = -68 + (x % 9);
        rect(x, -84, 1, end + 84, '#e3ffff80');
        oval(x, end, 1.5, 2, '#e3ffffb0');
      }
      path('#dceff2a3', 0, 11, -85, 45, -85, 11, -53);
      for (let i = 0; i < 6; i++) oval(20 + i * 6, -52 - (i % 3) * 5, 8, 10, '#fffdee55');
      path('#658c9c', 2, 23, -58, 30, -51, 45, -65);
      for (const x of [17, 39, 52]) oval(x, -48, 1.4, 3, '#e0fbff');
      rect(4, -31, 63, 32, '#755444');
      rect(5, -30, 61, 7, '#efede3');
      oval(35, -31, 20, 6, '#d9efed');
      oval(35, -32, 16, 4, '#7fa6ad');
      path('#394852', 4, 37, -36, 37, -44, 31, -44);
      rect(6, -44, 12, 14, '#ed9a6e');
      for (const x of [8, 14]) {
        rect(x, -60, 2, 17, x === 8 ? '#fff5d6' : '#3a9e91');
        rect(x, -61, 4, 6, '#fff7e4');
      }
      rect(72, -73, 43, 4, '#d4dace');
      rect(77, -75, 24, 40, '#d48a63');
      rect(80, -74, 4, 39, '#e7ad82');
      rect(77, -42, 24, 3, '#f7e3b5');
      path('#414954', 6, 151, -4, 151, -83, 129, -83, 129, -78);
      path('#d8e4eb', 2, 150, -5, 150, -84, 128, -84, 128, -79);
      oval(129, -77, app === 3 ? 17 : 11, 4, '#4c6474');
      rect(139, -33, 17, 5, '#cedadd');
      for (let j = 0; j < 21; j++) {
        const t = (j * 29 + params.nowMs * 0.055) % 65;
        const x = 129 + ((j % 5) - 2) * (3 + t / 14);
        oval(x, -70 + t, 1.1, 2.8, '#cdf4ffdd');
      }
      oval(133, 8, 32, 7, '#87c0ce77');
      for (const x of [120, 139]) oval(x, 8, 6, 1, '#e6f7f7');
      if (app === 1) {
        rect(78, -16, 24, 25, '#bf5541');
        oval(90, -16, 12, 5, '#e99470');
        oval(90, -16, 10, 3, '#723b37');
      } else {
        rect(65, -110, 51, 27, '#fff7e6');
        rect(70, -94, 35, 5, '#6f8f92');
        rect(107, -94, 4, 4, '#c14425');
        // Front-loading washing machine, asymmetric reflection and laundry.
        rect(67, -24, 52, 56, '#e6e4db');
        rect(70, -21, 46, 9, '#afb9ba');
        oval(76, -17, 3, 3, '#485460');
        rect(97, -20, 16, 6, '#263744');
        rect(100, -18, 9, 2, '#9eeaca');
        for (const [r, col] of [
          [20, '#87999e'],
          [17, '#f5f8f7'],
          [14, '#374959'],
        ] as const)
          oval(93, 9, r, r, col);
        oval(91, 15, 10, 5, '#57949d');
        oval(97, 12, 7, 5, '#c5887a');
        path('#bcdfe6', 2, 83, 9, 85, 3, 91, -1);
        rect(109, 5, 4, 9, '#44494d');
      }
      if (app === 3) {
        rect(48, -48, 8, 14, '#d6ac63');
        rect(50, -53, 4, 5, '#eeeac9');
        rect(49, -55, 9, 3, '#fef5ce');
        // Woven laundry basket beside the washer.
        oval(143, 44, 23, 7, '#47322655');
        path('#ab6b3f', 0, 121, 20, 165, 20, 160, 44, 126, 44);
        for (let k = 0; k < 6; k++) rect(128 + 6 * k, 22, 2, 21, '#e6b477');
        for (let k = 0; k < 3; k++) rect(125, 24 + 7 * k, 36, 2, '#84522d');
        oval(143, 20, 23, 6, '#e3b07a');
        oval(143, 20, 20, 4, '#604032');
        oval(137, 17, 11, 6, '#7297a3');
        oval(150, 18, 10, 5, '#f4e0c5');
        rect(142, 16, 12, 13, '#f4e0c5');
        rect(142, 25, 12, 2, '#c06154');
        rect(7, 12, 49, 24, '#4f7a77');
        for (let j = 0; j < 5; j++) rect(10, 14 + 4 * j, 43, 2, '#a9d0b7');
      }
      g.restore();
      tag(`卫生间 Lv.${app} · 洗澡 E`, u + 84, v - 123, nearStation === 'bathroom');
    },
  });

  layers.push({ y: playerY, paint: drawPlayer });
  layers.sort((a, b) => a.y - b.y);
  for (const l of layers) l.paint();

  // Exit label
  const exitX = 0.36 * 540;
  rect(exitX - 36, 328, 72, 16, '#251812da');
  textAt('出口 ↓ E', exitX, 340, 11, '#fff0c8');

  // Subtle ambient indoor tint
  g.save();
  g.globalCompositeOperation = 'multiply';
  g.fillStyle = sky.interiorTint;
  g.globalAlpha = 0.25 + 0.35 * sky.night;
  g.fillRect(-1200, -600, 2400, 1400);
  g.restore();
}
