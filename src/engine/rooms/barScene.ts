import type { InteriorRenderInput } from '../interiorRenderer';
import {
  beginRoomCanvas,
  box,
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

/**
 * 夜市霓虹酒吧 · 室内（独立场景，与配送站/码头彻底解耦）
 * 深胡桃木地板 + 暗红砖墙 + 霓虹 BAR / OPEN 灯牌 + 背光酒柜墙 + 黄铜调酒吧台（无咖啡机）+ 点唱机 + VIP 酒红卡座。
 */
export function renderBarRoom(
  f: InteriorRenderInput,
  tx: number,
  ty: number,
  wet: boolean,
): void {
  const { g, t, night } = beginRoomCanvas(f, tx, ty, wet);

  drawRoomShell(g, t, {
    backdrop: '#120814',
    floorBase: '#2d1c19',
    floorAlt: '#38231e',
    floorGrid: 'wood',
    wallBase: '#24131c',
    wallTop: '#14090f',
    wallTrim: '#ff4988',
    wainscot: '#33171b',
    wainscotLine: '#d89b3b',
    sideWallBase: '#241219',
    sideWallTop: '#4a242b',
    sideWallShade: '#140a0e',
    exitMatBorder: '#431826',
    exitMatFill: '#b53f64',
    exitTextColor: '#ffe7b8',
    night,
    wet,
    signs: [
      { u: 168, w: 146, label: '调酒台 · COCKTAIL', bg: '#2c1020', border: '#2ae8dc', fg: '#7dfcf0', size: 13 },
      { u: 356, w: 168, label: '暮色霓虹酒吧 · BAR', bg: '#1e0b1a', border: '#ff4988', fg: '#ffd6e6', size: 15 },
      { u: 540, w: 142, label: '黑胶点唱 · VIP', bg: '#241136', border: '#f5b841', fg: '#ffe9a8', size: 13 },
    ],
    drawWall() {
      // Exposed dark brick courses on the back wall
      for (let r = 0; r < 14; r++) {
        for (let c = 0; c < 20; c++) {
          const bx = 36 + c * 31 + (r % 2) * 15;
          const by = -102 + r * 10;
          if (bx > 640) continue;
          rect(bx, by, 28, 8, (r + c) % 3 === 0 ? '#3a1a20' : '#2f151b');
        }
      }
      // Neon cocktail glass outline on center wall
      rect(340, -34, 34, 2, '#ff4988');
      rect(345, -32, 24, 2, '#ff4988');
      rect(350, -30, 14, 2, '#ff4988');
      rect(356, -28, 2, 16, '#2ae8dc');
      rect(348, -12, 18, 2, '#2ae8dc');
      halo(357, -22, 48, '#ff3e8a66', 0.65);
      // Warm neon OPEN plaque
      rect(438, -32, 54, 18, '#170a1c');
      rect(440, -30, 50, 14, '#240f2a');
      textAt('OPEN', 465, -19, 10, '#62ffe5');
      halo(465, -23, 36, '#2ae8dc55', 0.55);
      // Pendant amber lights over the bar
      drawPendantLamp(156, -12, '#7c3f1d', '#ffe6a3', '#ffaa4466');
      drawPendantLamp(244, -12, '#7c3f1d', '#ffe6a3', '#ffaa4466');
      drawPendantLamp(508, -14, '#591e42', '#ff8cb8', '#ff3e8a55');
    },
    drawFloor() {
      // Subtle magenta & cyan neon bounce pools on dark wood floor
      halo(186, 128, 120, '#2ae8dc2c', 0.55);
      halo(482, 134, 128, '#ff3e8a33', 0.6);
      halo(220, 210, 95, '#ffb70322', 0.45);
      // Dark velvet runner mat toward bar counter
      ground(112, 182, 186, 28, '#4f122466');
      ground(116, 186, 178, 2, '#d89b3b88');
    },
  });

  const layers: RoomLayer[] = [];

  for (const item of f.interior.furniture) {
    const { id, x, y, w, d, u, v } = footBox(item);
    layers.push({
      y,
      paint: () => {
        if (id === 'bar_rack') {
          // Backlit liquor bottle wall with hanging wine glasses
          shade(u + w * 0.45, v - 1, w * 0.85, d * 0.36, 0.55);
          box(x, y, w, d, 68, '#2d1514', '#5c2c20', '#1d0d0d');
          rect(u + 4, v - 64, w - 8, 56, '#1c0c12');
          const bottleColors = ['#d97706', '#16a34a', '#e11d48', '#38bdf8', '#fbbf24', '#a855f7'];
          for (let row = 0; row < 3; row++) {
            const sy = v - 14 - row * 17;
            rect(u + 6, sy, w - 12, 3, '#f6c453');
            halo(u + w * 0.5, sy - 6, w * 0.36, '#ffb70328', 0.4);
            for (let bx = u + 12; bx < u + w - 16; bx += 11) {
              const col = bottleColors[(Math.floor(bx) + row * 2) % bottleColors.length];
              rect(bx, sy - 11, 7, 11, col);
              rect(bx + 2, sy - 15, 3, 5, '#e2e8f0');
              rect(bx + 1, sy - 7, 5, 3, '#fef3c7');
            }
          }
          // Hanging stemware row at top
          for (let gx = u + 14; gx < u + w - 16; gx += 13) {
            rect(gx, v - 62, 6, 1, '#94a3b8');
            rect(gx + 2, v - 61, 2, 4, '#cbd5e1');
            rect(gx, v - 57, 6, 4, '#e0f2fe88');
          }
        } else if (id === 'bar_counter') {
          // Walnut & brass cocktail bar counter with cyan underglow, tap tower, shaker & stools
          shade(u + w * 0.45, v, w * 0.88, d * 0.42, 0.58);
          box(x, y, w, d, 27, '#5c2818', '#96502c', '#35150e');
          // Front slatted wood & glowing cyan strip under counter lip
          for (let px = u + 6; px < u + w - 6; px += 10) {
            rect(px, v - 22, 2, 18, '#36170e');
          }
          rect(u + 2, v - 27, w - 4, 3, '#e2a84b');
          rect(u + 2, v - 24, w - 4, 2, '#2ae8dc');
          halo(u + w * 0.5, v - 22, w * 0.42, '#2ae8dc3d', 0.45);
          // Brass draft beer tap tower
          rect(u + 28, v - 46, 14, 18, '#b8862b');
          rect(u + 24, v - 42, 4, 6, '#e2e8f0');
          rect(u + 42, v - 42, 4, 6, '#e2e8f0');
          rect(u + 32, v - 50, 6, 5, '#ff4988');
          // Cocktail shaker, ice bucket & martini glasses (NO coffee machine!)
          rect(u + 88, v - 40, 8, 13, '#cbd5e1');
          rect(u + 89, v - 43, 6, 3, '#f1f5f9');
          rect(u + 114, v - 36, 14, 9, '#94a3b8');
          rect(u + 116, v - 39, 10, 4, '#bae6fd');
          for (const gx of [148, 170, 192]) {
            rect(u + gx, v - 30, 8, 2, '#cbd5e1');
            rect(u + gx + 3, v - 36, 2, 6, '#e2e8f0');
            rect(u + gx, v - 40, 8, 4, gx === 170 ? '#ff6ea8' : '#7dfcf0');
          }
          // Bar stools parked along the front apron
          for (let sx = 24; sx < w - 18; sx += 44) {
            drawStool(u + sx, v + 11, '#8c203f', '#27272a');
          }
        } else if (id === 'bar_jukebox') {
          // Retro glowing arched neon jukebox with equalizer bars
          shade(u + w * 0.45, v, w * 0.9, d * 0.4, 0.56);
          box(x, y, w, d, 56, '#39154f', '#5b227a', '#210b30');
          rect(u + 5, v - 52, w - 10, 4, '#ff4988');
          rect(u + 5, v - 48, 4, 42, '#ff4988');
          rect(u + w - 9, v - 48, 4, 42, '#2ae8dc');
          rect(u + 12, v - 44, w - 24, 20, '#130b24');
          // Dynamic equalizer bars
          for (let i = 0; i < 6; i++) {
            const barH = 4 + Math.floor(Math.abs(Math.sin(t * 5 + i * 1.1)) * 13);
            rect(u + 15 + i * 7, v - 26 - barH, 5, barH, i % 2 ? '#2ae8dc' : '#fbbf24');
          }
          rect(u + 14, v - 18, w - 28, 12, '#7c3aed');
          textAt('♫', u + w * 0.5, v - 9, 10, '#fff7c2');
          halo(u + w * 0.5, v - 32, 46, '#ff3e8a55', 0.55);
        } else if (id === 'bar_booth_1') {
          // Burgundy leather VIP booth with marble round table & candle lamp (low back keeps guest visible)
          shade(u + w * 0.45, v, w * 0.85, d * 0.38, 0.52);
          box(x, y - d + 8, w, 10, 22, '#6e1129', '#9b1c3e', '#400a18');
          // Tufted booth buttons
          for (let bx = u + 12; bx < u + w - 12; bx += 18) {
            rect(bx, v - 26, 3, 3, '#fbbf24');
          }
          // Booth seat base
          box(x, y - d + 20, w, 14, 12, '#7e1431', '#a82246', '#4a0c1d');
          // Marble table in front
          box(x + 16, y, w - 32, d - 24, 18, '#2b242c', '#e6dfd7', '#1a151c');
          rect(u + w * 0.5 - 3, v - 26, 6, 8, '#f59e0b');
          rect(u + w * 0.5 - 2, v - 30, 4, 4, '#fff7b2');
          halo(u + w * 0.5, v - 28, 28, '#ffba5255', 0.55);
        } else if (id === 'bar_booth_2') {
          // Warm timber high-top table with whiskey glasses & stools
          shade(u + w * 0.45, v, w * 0.85, d * 0.38, 0.48);
          box(x + 10, y - 4, w - 20, d - 8, 20, '#4f2718', '#8a4c2a', '#2e160d');
          rect(u + 24, v - 27, 10, 7, '#d97706');
          rect(u + 42, v - 26, 10, 6, '#e2e8f0');
          rect(u + 58, v - 27, 12, 6, '#fde68a');
          drawStool(u + 6, v - 4, '#6e1d36');
          drawStool(u + w - 8, v - 4, '#6e1d36');
        }
      },
    });
  }

  drawRoomFurnitureAndActors(f, g, t, layers, {
    multiplyDay: '#e8dae4',
    multiplyNight: '#d0bad6',
    extraGlow() {
      halo(196, 68, 130, '#2ae8dc2c', 0.55);
      halo(495, 76, 120, '#ff3e8a33', 0.55);
      halo(356, -24, 90, '#ff5c9e38', 0.55);
    },
  });
}
