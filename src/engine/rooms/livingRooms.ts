import type { InteriorRenderInput } from '../interiorRenderer';
import {
  beginRoomCanvas,
  box,
  drawBenchSeats,
  drawDeskWorkstation,
  drawDisplayMonitor,
  drawMiniPlant,
  drawPendantLamp,
  drawRoomFurnitureAndActors,
  drawRoomShell,
  drawStool,
  footBox,
  ground,
  halo,
  rect,
  shade,
  textAt,
  type RoomLayer,
} from './roomPrimitives';

/** 霓虹会所 · VIP 走廊 */
export function renderClubRoom(f: InteriorRenderInput, tx: number, ty: number, wet: boolean): void {
  const { g, t, night } = beginRoomCanvas(f, tx, ty, wet);
  drawRoomShell(g, t, {
    backdrop: '#0f0618',
    floorBase: '#221130',
    floorAlt: '#2c173d',
    floorGrid: 'marble',
    floorAccent: '#c084fc38',
    wallBase: '#1b0b29',
    wallTop: '#0d0414',
    wallTrim: '#ff3e8a',
    wainscot: '#310f3a',
    wainscotLine: '#f59e0b',
    sideWallBase: '#1c0c29',
    sideWallTop: '#c084fc',
    sideWallShade: '#0d0514',
    exitMatBorder: '#f59e0b',
    exitMatFill: '#881337',
    exitTextColor: '#fde68a',
    night,
    wet,
    signs: [
      { u: 162, w: 136, label: '翡翠包厢', bg: '#064e3b', border: '#fbbf24', fg: '#fef08a', size: 13 },
      { u: 348, w: 184, label: '霓虹会所 · VIP 走廊', bg: '#3b0764', border: '#ff3e8a', fg: '#fce7f3', size: 15 },
      { u: 534, w: 136, label: '黑金包厢', bg: '#1e1b4b', border: '#2ae8dc', fg: '#7dfcf0', size: 13 },
    ],
    drawWall() {
      // Velvet rib panels with neon magenta/gold cove strip
      for (let x = 50; x < 640; x += 26) rect(x, -98, 2, 128, '#4c1d95');
      rect(36, -50, 620, 3, '#ff3e8a');
      drawPendantLamp(218, -14, '#581c87', '#f0abfc', '#c084fc55');
      drawPendantLamp(348, -14, '#881337', '#fda4af', '#ff3e8a55');
      drawPendantLamp(478, -14, '#1e3a8a', '#7dfcf0', '#2ae8dc55');
    },
    drawFloor() {
      // Central VIP crimson carpet runner with gold trim
      ground(266, 124, 118, 250, '#701a38aa');
      ground(266, 124, 4, 250, '#fbbf24aa');
      ground(380, 124, 4, 250, '#fbbf24aa');
      halo(348, 130, 130, '#ff3e8a28', 0.5);
    },
  });

  const layers: RoomLayer[] = [];
  for (const item of f.interior.furniture) {
    const { id, x, y, w, d, u, v } = footBox(item);
    layers.push({
      y,
      paint: () => {
        if (id === 'club_desk') {
          shade(u + w * 0.45, v, w * 0.85, d * 0.36, 0.55);
          box(x, y, w, d, 28, '#2e1065', '#e5e7eb', '#1e0a3c');
          rect(u + 4, v - 26, w - 8, 3, '#fbbf24');
          rect(u + 4, v - 14, w - 8, 2, '#ff3e8a');
          textAt('VIP 迎宾', u + w * 0.5, v - 16, 10, '#fde68a');
          drawDisplayMonitor(u + 24, v - 42, 26, 14, '#1e1b4b', '#f0abfc');
        } else if (id === 'club_booth_l' || id === 'club_booth_r') {
          const isLeft = id === 'club_booth_l';
          const sofaCol = isLeft ? '#065f46' : '#1e1b4b';
          const trimCol = isLeft ? '#fbbf24' : '#2ae8dc';
          shade(u + w * 0.45, v, w * 0.85, d * 0.36, 0.5);
          box(x, y - d + 10, w, 12, 34, sofaCol, trimCol, '#0f172a');
          box(x, y - d + 22, w, 18, 14, sofaCol, '#064e3b', '#0f172a');
          // Glowing cocktail table with ice bucket
          box(x + 14, y - 6, w - 28, 22, 16, '#1f2937', trimCol + '88', '#111827');
          rect(u + w * 0.5 - 8, v - 28, 16, 10, '#e2e8f0');
          rect(u + w * 0.5 - 4, v - 36, 4, 8, '#16a34a');
          halo(u + w * 0.5, v - 22, 38, trimCol + '40', 0.5);
        } else if (id === 'club_stage') {
          shade(u + w * 0.45, v, w * 0.85, d * 0.36, 0.5);
          box(x, y, w, d, 58, '#1e1b4b', '#4c1d95', '#0f172a');
          for (let r = 0; r < 3; r++) {
            const sy = v - 14 - r * 15;
            rect(u + 6, sy, w - 12, 2, '#f59e0b');
            for (let bx = u + 10; bx < u + w - 14; bx += 11) {
              rect(bx, sy - 11, 7, 11, r % 2 ? '#fde047' : '#f43f5e');
            }
          }
        }
      },
    });
  }
  drawRoomFurnitureAndActors(f, g, t, layers, { multiplyDay: '#e8d7ee', multiplyNight: '#b69ac4' });
}

/** 垃圾场 · 地磅分拣大棚（户外） */
export function renderWasteYardRoom(f: InteriorRenderInput, tx: number, ty: number, wet: boolean): void {
  const { g, t, night } = beginRoomCanvas(f, tx, ty, wet);
  drawRoomShell(g, t, {
    backdrop: '#11120c',
    floorBase: '#787564',
    floorAlt: '#6b6858',
    floorGrid: 'concrete',
    wallBase: '#4d5244',
    wallTop: '#a3a895',
    wallTrim: '#4ade80',
    sideWallBase: '#575a4a',
    sideWallTop: '#a8a29e',
    sideWallShade: '#2e3026',
    exitMatBorder: '#3f6212',
    exitMatFill: '#facc15',
    exitTextColor: '#fef08a',
    outdoor: true,
    skyTop: night ? '#101414' : '#5e7d8f',
    skyBottom: night ? '#272c27' : '#a8b8b0',
    horizonColor: '#404538',
    night,
    wet,
    drawWall() {
      // Chain-link yard fence + corrugated tin sorting canopy hint
      rect(36, -54, 240, 18, '#334155');
      rect(36, -54, 240, 2, '#facc15');
      rect(42, -36, 6, 72, '#475569');
      rect(264, -36, 6, 72, '#475569');
      textAt('再生资源回收站 · 过磅区', 156, -41, 10, '#fef08a');
      // Wire mesh vertical grid across back fence
      for (let fx = 280; fx < 650; fx += 18) rect(fx, -12, 1, 48, '#94a3b855');
      for (let fy = -8; fy < 36; fy += 12) rect(280, fy, 370, 1, '#94a3b855');
    },
    drawFloor() {
      // Caution stripes framing the truck weighbridge
      ground(92, 152, 192, 6, '#facc15aa');
    },
  });

  const layers: RoomLayer[] = [];
  for (const item of f.interior.furniture) {
    const { id, x, y, w, d, u, v } = footBox(item);
    layers.push({
      y,
      paint: () => {
        if (id === 'wst_scale') {
          shade(u + w * 0.45, v, w * 0.85, d * 0.36, 0.42);
          // Steel floor weighbridge deck
          box(x, y, w, d, 6, '#4d7c0f', '#65a30d', '#365314');
          for (let gx = 10; gx < w - 10; gx += 18) ground(x + gx, y - d + 4, 8, d - 8, '#3f6212', 7);
          // Digital LED weight indicator pillar
          rect(u + w - 22, v - 48, 5, 42, '#334155');
          rect(u + w - 36, v - 58, 34, 16, '#1e293b');
          textAt('0.00t', u + w - 19, v - 47, 8, '#ef4444');
        } else if (id === 'wst_pile') {
          shade(u + w * 0.45, v, w * 0.85, d * 0.36, 0.46);
          // Sorted recycling heap: cardboard bales, old CRT TV, scrap metal & green drum
          box(x, y, 52, 34, 28, '#a16207', '#ca8a04', '#713f12');
          box(x + 48, y - 6, 46, 32, 34, '#475569', '#94a3b8', '#334155');
          rect(u + 58, v - 36, 26, 18, '#0f172a');
          rect(u + 62, v - 33, 18, 12, '#64748b');
          box(x + 98, y, 44, 30, 26, '#15803d', '#4ade80', '#14532d');
          rect(u + 148, v - 22, 32, 18, '#b45309');
        } else if (id === 'wst_shed') {
          shade(u + w * 0.45, v, w * 0.85, d * 0.36, 0.44);
          box(x, y, w, d, 46, '#334155', '#64748b', '#1e293b');
          rect(u + 6, v - 44, w - 12, 9, '#facc15');
          textAt('工具杂货棚', u + w * 0.5, v - 37, 8, '#0f172a');
          for (let i = 0; i < 4; i++) {
            rect(u + 10 + i * 26, v - 26, 18, 12, i % 2 ? '#fb923c' : '#38bdf8');
          }
        }
      },
    });
  }
  drawRoomFurnitureAndActors(f, g, t, layers, { multiplyDay: '#faf6eb', multiplyNight: '#a8ab9b' });
}

/** 御景华府 · 精装大堂 */
export function renderUpscaleResidenceRoom(f: InteriorRenderInput, tx: number, ty: number, wet: boolean): void {
  const { g, t, night } = beginRoomCanvas(f, tx, ty, wet);
  drawRoomShell(g, t, {
    backdrop: '#141210',
    floorBase: '#e8dfc9',
    floorAlt: '#dcd0b4',
    floorGrid: 'marble',
    floorAccent: '#ca8a0455',
    wallBase: '#efe8d8',
    wallTop: '#c4b18f',
    wallTrim: '#b48a2c',
    wainscot: '#8f6b47',
    wainscotLine: '#f5d07a',
    sideWallBase: '#dcd2bd',
    sideWallTop: '#f5ebd6',
    sideWallShade: '#8c7d64',
    exitMatBorder: '#b48a2c',
    exitMatFill: '#1e3a5f',
    exitTextColor: '#fde68a',
    night,
    wet,
    signs: [
      { u: 162, w: 140, label: '智能门禁 · 礼宾', bg: '#1e3a5f', border: '#fbbf24', fg: '#fef3c7', size: 13 },
      { u: 348, w: 170, label: '御景华府 · 精装大堂', bg: '#452b16', border: '#f5d07a', fg: '#fff3cc', size: 15 },
      { u: 534, w: 140, label: '业主高端快递柜', bg: '#334155', border: '#2ae8dc', fg: '#e0f2fe', size: 13 },
    ],
    drawWall() {
      // Crystal chandelier glow overhead
      drawPendantLamp(248, -14, '#ca8a04', '#fff9db', '#fde68a66');
      drawPendantLamp(348, -18, '#ca8a04', '#fff9db', '#fde68a77');
      drawPendantLamp(448, -14, '#ca8a04', '#fff9db', '#fde68a66');
    },
    drawFloor() {
      ground(260, 146, 128, 128, '#ca8a0422');
      drawMiniPlant(62, 84, '#b48a2c');
      drawMiniPlant(618, 84, '#b48a2c');
    },
  });

  const layers: RoomLayer[] = [];
  for (const item of f.interior.furniture) {
    const { id, x, y, w, d, u, v } = footBox(item);
    layers.push({
      y,
      paint: () => {
        if (id === 'up_guard') {
          shade(u + w * 0.45, v, w * 0.85, d * 0.36, 0.42);
          box(x, y, w, d, 28, '#4a2e19', '#f5efe2', '#2d1c0f');
          rect(u + 4, v - 26, w - 8, 3, '#fbbf24');
          textAt('礼宾 · 门禁', u + w * 0.5, v - 13, 9, '#fef08a');
          drawDisplayMonitor(u + 16, v - 46, 26, 15, '#0f2940', '#7dd3fc');
          drawDisplayMonitor(u + 52, v - 46, 26, 15, '#0f2940', '#4ade80');
        } else if (id === 'up_fount') {
          shade(u + w * 0.45, v, w * 0.85, d * 0.36, 0.4);
          box(x, y, w, d, 8, '#c9bfb0', '#f0ebe1', '#8f867a');
          ground(x + 5, y - d + 5, w - 10, d - 10, '#0284c7', 9);
          box(x + w * 0.41, y - d * 0.54, w * 0.18, 12, 20, '#b5aa99', '#f7f3eb', '#786e60', 9);
          const jet = 12 + Math.sin(t * 5) * 4;
          rect(u + w * 0.5 - 2, v - 28 - jet, 4, jet + 2, '#e0f2fe');
          rect(u + w * 0.5 - 8, v - 22 - jet * 0.5, 3, 3, '#bae6fd');
          rect(u + w * 0.5 + 6, v - 20 - jet * 0.4, 3, 3, '#bae6fd');
          halo(u + w * 0.5, v - 28, 38, '#bae6fd44', 0.45);
        } else if (id === 'up_locker') {
          shade(u + w * 0.45, v, w * 0.85, d * 0.36, 0.44);
          box(x, y, w, d, 58, '#b59d74', '#dfd1b6', '#786646');
          rect(u + 4, v - 56, w - 8, 9, '#1e3a5f');
          textAt('智能快递柜', u + w * 0.5, v - 49, 8, '#fde68a');
          for (let r = 0; r < 3; r++) {
            for (let c = 0; c < 4; c++) {
              const bw = Math.floor((w - 18) / 4);
              rect(u + 6 + c * (bw + 2), v - 43 + r * 12, bw, 10, '#e9dfc7');
              if (r === 1 && c === 1) rect(u + 8 + c * (bw + 2), v - 41 + r * 12, bw - 4, 6, '#38bdf8');
            }
          }
        }
      },
    });
  }
  drawRoomFurnitureAndActors(f, g, t, layers, { multiplyDay: '#fffdf5', multiplyNight: '#c4b8a6' });
}

/** 幸福里 · 老筒子楼中庭 */
export function renderLowResidenceRoom(f: InteriorRenderInput, tx: number, ty: number, wet: boolean): void {
  const { g, t, night } = beginRoomCanvas(f, tx, ty, wet);
  drawRoomShell(g, t, {
    backdrop: '#141210',
    floorBase: '#9e978b',
    floorAlt: '#8f887d',
    floorGrid: 'terrazzo',
    floorAccent: '#e7e5e466',
    wallBase: '#dcd7c9',
    wallTop: '#a39c8c',
    wallTrim: '#2d6a4f',
    wainscot: '#6b9478',
    wainscotLine: '#2d6a4f',
    sideWallBase: '#bab4a6',
    sideWallTop: '#e8e4da',
    sideWallShade: '#706a5e',
    exitMatBorder: '#7c2d12',
    exitMatFill: '#e7a955',
    exitTextColor: '#fffbeb',
    night,
    wet,
    signs: [
      { u: 162, w: 146, label: '幸福平价小卖部', bg: '#92400e', border: '#fde047', fg: '#fef9c3', size: 13 },
      { u: 348, w: 184, label: '幸福里 · 邻里中庭', bg: '#2d6a4f', border: '#fde68a', fg: '#f8fafc', size: 15 },
      { u: 534, w: 138, label: '街坊麻将 · 活动室', bg: '#15803d', border: '#fef08a', fg: '#f0fdf4', size: 13 },
    ],
    drawWall() {
      // Vintage community green mailboxes & chalkboard notice
      rect(274, -42, 68, 46, '#2d6a4f');
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 4; c++) {
          rect(279 + c * 15, -36 + r * 12, 12, 9, '#9ec4aa');
        }
      }
      rect(356, -42, 86, 46, '#1f2937');
      rect(360, -38, 78, 38, '#14532d');
      textAt('社区通知', 399, -24, 9, '#fef08a');
      drawPendantLamp(186, -12, '#7c3f1d', '#fff0b3', '#ffb70355');
      drawPendantLamp(504, -12, '#2d6a4f', '#fff0b3', '#ffb70355');
    },
    drawFloor() {
      drawMiniPlant(62, 84, '#9a6845');
    },
  });

  const layers: RoomLayer[] = [];
  for (const item of f.interior.furniture) {
    const { id, x, y, w, d, u, v } = footBox(item);
    layers.push({
      y,
      paint: () => {
        if (id === 'lr_mahjong') {
          shade(u + w * 0.45, v, w * 0.85, d * 0.36, 0.42);
          box(x, y, w, d, 19, '#78350f', '#15803d', '#451a03');
          ground(x + 12, y - d + 8, w - 24, d - 16, '#16a34a', 20);
          // Mahjong tile stacks on 4 sides
          for (let k = 0; k < 6; k++) {
            rect(u + 34 + k * 9, v - 36, 7, 5, '#fef9c3');
            rect(u + 34 + k * 9, v - 22, 7, 5, '#fef9c3');
          }
          // 4 red/blue plastic courtyard stools around the table
          drawStool(u + w * 0.5, v + 8, '#dc2626');
          drawStool(u - 6, v - 8, '#2563eb');
          drawStool(u + w + 8, v - 8, '#dc2626');
        } else if (id === 'lr_store') {
          shade(u + w * 0.45, v, w * 0.85, d * 0.36, 0.42);
          box(x, y, w, d, 26, '#92400e', '#fcd34d', '#451a03');
          rect(u + 6, v - 20, w - 12, 12, '#fef3c7');
          textAt('零食 · 冰饮', u + w * 0.5, v - 11, 9, '#78350f');
          for (let i = 0; i < 6; i++) {
            rect(u + 14 + i * 21, v - 36, 12, 10, i % 2 ? '#ef4444' : '#38bdf8');
          }
        } else if (id === 'lr_guard') {
          drawDeskWorkstation(x, y, w, d, '#cbd5e1', '#1e3a5f', '#0f2340', 22);
          rect(u + 18, v - 30, 18, 8, '#fef9c3');
          rect(u + 48, v - 34, 8, 12, '#dc2626');
          drawDisplayMonitor(u + w - 38, v - 38, 22, 13, '#0c2438', '#4ade80');
        }
      },
    });
  }
  drawRoomFurnitureAndActors(f, g, t, layers, { multiplyDay: '#fffaf0', multiplyNight: '#c2b6a4' });
}

/** 街心公园 · 湖畔木栈道（户外） */
export function renderParkRoom(f: InteriorRenderInput, tx: number, ty: number, wet: boolean): void {
  const { g, t, night } = beginRoomCanvas(f, tx, ty, wet);
  drawRoomShell(g, t, {
    backdrop: '#081a12',
    floorBase: '#2f6e49',
    floorAlt: '#296040',
    floorGrid: 'grass',
    floorAccent: '#86efac55',
    wallBase: '#475569',
    wallTop: '#785a3c',
    wallTrim: '#94a3b8',
    sideWallBase: '#3a5242',
    sideWallTop: '#6d8a72',
    sideWallShade: '#1d2d22',
    exitMatBorder: '#6b4226',
    exitMatFill: '#b88b5a',
    exitTextColor: '#fff7e6',
    outdoor: true,
    skyTop: night ? '#081526' : '#3881b8',
    skyBottom: night ? '#1b354f' : '#a8d5e5',
    horizonColor: '#1f4d36',
    night,
    wet,
    drawWall() {
      // Distant willow trees along the park edge
      for (const txOff of [76, 198, 356, 512, 608]) {
        rect(txOff, -42, 8, 74, '#5c3c24');
        rect(txOff - 24, -74, 56, 44, night ? '#1a4230' : '#3b8c58');
        rect(txOff - 16, -86, 40, 24, night ? '#245940' : '#52a86e');
      }
      // Classic park lamppost
      rect(318, -56, 4, 86, '#1e293b');
      rect(313, -64, 14, 10, '#fef08a');
      halo(320, -58, 52, '#fef08a44', 0.55);
    },
    drawFloor() {
      // Timber boardwalk path crossing from entrance to lake & stone chess area
      ground(264, 190, 122, 200, '#8f623d');
      for (let p = 0; p < 16; p++) ground(264, 194 + p * 12, 122, 2, '#5c3c24');
      ground(120, 224, 380, 36, '#a87b4e');
    },
  });

  const layers: RoomLayer[] = [];
  for (const item of f.interior.furniture) {
    const { id, x, y, w, d, u, v } = footBox(item);
    layers.push({
      y,
      paint: () => {
        if (id === 'pk_pond') {
          box(x, y, w, d, 3, '#64748b', '#94a3b8', '#475569');
          ground(x + 5, y - d + 5, w - 10, d - 10, night ? '#0e455c' : '#1b7a99', 4);
          // Lily pads & water ripples
          for (const [lx, ly] of [[42, 28], [134, 62], [186, 28]]) {
            ground(x + lx, y - d + ly, 16, 12, '#2d8a4e', 5);
          }
          for (let i = 0; i < 12; i++) {
            const rx = x + 14 + ((i * 29 + Math.floor(t * 14)) % Math.max(24, w - 34));
            const ry = y - 10 - ((i * 19) % Math.max(18, d - 20));
            ground(rx, ry, 14, 2, '#bae6fd99', 5);
          }
        } else if (id === 'pk_chess') {
          shade(u + w * 0.45, v, w * 0.85, d * 0.36, 0.38);
          box(x + 12, y - 4, w - 24, d - 8, 16, '#64748b', '#cbd5e1', '#475569');
          ground(x + 28, y - d + 6, w - 56, d - 12, '#d97706', 17);
          drawStool(u + 4, v - 8, '#94a3b8', '#475569');
          drawStool(u + w - 4, v - 8, '#94a3b8', '#475569');
        } else if (id === 'pk_bench') {
          drawBenchSeats(x, y, w, d, '#9a5b32', '#27272a', '#b87143', 3);
        } else if (id === 'pk_spkr') {
          shade(u + w * 0.45, v, w * 0.85, d * 0.36, 0.44);
          box(x + 18, y - 4, 46, 30, 44, '#1f2937', '#374151', '#111827');
          rect(u + 26, v - 40, 30, 14, '#0f172a');
          rect(u + 32, v - 36, 18, 6, Math.sin(t * 6) > 0 ? '#ff3e8a' : '#fbbf24');
          rect(u + 28, v - 22, 26, 16, '#4c1d95');
          halo(u + 41, v - 20, 34, '#ff3e8a44', 0.5);
        }
      },
    });
  }
  drawRoomFurnitureAndActors(f, g, t, layers, { multiplyDay: '#f6fcf4', multiplyNight: '#9bb3b8' });
}

/** 体育场 · 塑胶内场（户外） */
export function renderStadiumRoom(f: InteriorRenderInput, tx: number, ty: number, wet: boolean): void {
  const { g, t, night } = beginRoomCanvas(f, tx, ty, wet);
  drawRoomShell(g, t, {
    backdrop: '#091a16',
    floorBase: '#236e42',
    floorAlt: '#1e5f39',
    floorGrid: 'grass',
    floorAccent: '#86efac38',
    wallBase: '#334155',
    wallTop: '#cbd5e1',
    wallTrim: '#38bdf8',
    sideWallBase: '#2d3b4e',
    sideWallTop: '#64748b',
    sideWallShade: '#19222e',
    exitMatBorder: '#0284c7',
    exitMatFill: '#e0f2fe',
    exitTextColor: '#e0f7ff',
    outdoor: true,
    skyTop: night ? '#081224' : '#2563a8',
    skyBottom: night ? '#1d2d4a' : '#93c5fd',
    horizonColor: '#334155',
    night,
    wet,
    drawWall() {
      // Bleacher tiers & stadium floodlight towers
      for (let tier = 0; tier < 3; tier++) {
        rect(28, -28 + tier * 14, 636, 12, tier % 2 ? '#1e4e7a' : '#2d689c');
      }
      for (const lx of [100, 560]) {
        rect(lx, -112, 8, 92, '#475569');
        rect(lx - 18, -118, 44, 14, '#1e293b');
        rect(lx - 14, -114, 36, 6, '#fef9c3');
        halo(lx + 4, -110, 86, '#fef9c344', 0.6);
      }
    },
    drawFloor() {
      // Crisp white soccer pitch lines
      ground(160, 204, 326, 4, '#f8fafccc');
      ground(320, 184, 4, 148, '#f8fafc99');
    },
  });

  const layers: RoomLayer[] = [];
  for (const item of f.interior.furniture) {
    const { id, x, y, w, d, u, v } = footBox(item);
    layers.push({
      y,
      paint: () => {
        if (id === 'st_track') {
          // Flat red synthetic 400m running lanes
          ground(x, y - d, w, d, '#991b1b');
          for (let lane = 1; lane < 4; lane++) {
            ground(x + 4, y - d + (lane * d) / 4, w - 8, 2, '#f8fafc');
          }
          ground(x + 12, y - d + 4, 4, d - 8, '#fef08a');
        } else if (id === 'st_rack') {
          shade(u + w * 0.45, v, w * 0.85, d * 0.36, 0.46);
          box(x, y, w, d, 10, '#1e293b', '#334155', '#0f172a');
          // Outdoor squat/barbell rack
          rect(u + 16, v - 52, 5, 44, '#64748b');
          rect(u + w - 24, v - 52, 5, 44, '#64748b');
          rect(u + 8, v - 42, w - 18, 4, '#e2e8f0');
          rect(u + 4, v - 48, 8, 16, '#111827');
          rect(u + w - 14, v - 48, 8, 16, '#111827');
          rect(u + 34, v - 22, 46, 12, '#4ade80');
        } else if (id === 'st_stand') {
          drawBenchSeats(x, y, w, d, '#0284c7', '#1e293b', '#38bdf8', 3);
          // Blue water dispenser jug beside bench
          rect(u + w + 4, v - 26, 14, 18, '#38bdf8');
          rect(u + w + 6, v - 14, 10, 6, '#e2e8f0');
        }
      },
    });
  }
  drawRoomFurnitureAndActors(f, g, t, layers, { multiplyDay: '#f7fcf6', multiplyNight: '#a4b7c9' });
}
