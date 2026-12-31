import { drawStationedPerson } from './stationedPerson';
import type { InteriorRenderInput } from '../interiorRenderer';
import {
  beginRoomCanvas,
  box,
  drawMiniPlant,
  drawPendantLamp,
  drawRoomFurnitureAndActors,
  drawRoomRug,
  drawRoomShell,
  drawRoomWindow,
  drawStationTag,
  drawStool,
  drawWoodTopBox,
  footBox,
  ground,
  halo,
  iso,
  plane,
  m,
  rect,
  shade,
  textAt,
  type RoomLayer,
} from './roomPrimitives';

/**
 * 暮色霓虹酒吧 · 室内（独立场景，与配送站/码头彻底解耦）
 * 深胡桃木实木地板（真实木纹）+ 暗红砖墙与木护墙 + 暖金铜边招牌 + 织毯通道
 * + 背光胡桃木酒柜墙 + 黄铜调酒吧台（啤酒龙头/雪克壶/马丁尼杯，无咖啡机）+ 黑胶点唱机 + 酒红低背 VIP 卡座。
 */
export function renderBarRoom(f: InteriorRenderInput, tx: number, ty: number, wet: boolean): void {
  const { g, t, night, sky } = beginRoomCanvas(f, tx, ty, wet);

  drawRoomShell(g, t, {
    floorMaterial: 'wood',
    floorBase: '#4c3024',
    floorTint: '#2b151844',
    wallMaterial: 'plaster',
    wallBase: '#3c2123',
    wallTop: '#241418',
    wallTint: '#2a121a88',
    wainscot: '#3d221c',
    wainscotLine: '#c9964a',
    sideWallBase: '#2d191c',
    sideWallTop: '#6b4735',
    sideWallShade: '#1a0f12',
    baseboardColor: '#2c1914',
    exitMatBorder: '#6e2838',
    exitMatFill: '#a23928',
    sky,
    night,
    wet,
    plaque: {
      u: 128,
      topV: -96,
      w: 204,
      h: 34,
      label: '暮色霓虹酒吧 · BAR',
      bg: '#4e1f2d',
      border: '#edbf68',
      fg: '#fff0be',
      size: 15,
    },
    sunPools: [
      [202, 108, 124],
      [96, 178, 106],
    ],
    drawWall() {
      // Staggered brick courses and a burgundy velvet backdrop.
      rect(-397, -199, 794, 50, '#432328');
      for (let row = 0; row < 8; row++) {
        const y = -198 + row * 16;
        rect(-397, y, 794, 1, '#1d101580');
        for (let x = -395 + (row % 2) * 23; x < 350; x += 46) {
          rect(x, y + 1, 1, 15, '#241419');
          if ((x + row) % 5 === 0) rect(x + 2, y + 2, 42, 12, '#c6885520');
        }
      }
      for (let i = 0; i < 12; i++) {
        const x = -380 + i * 26;
        rect(x, -198, 25, 118, '#571e30');
        rect(x, -198, 7, 118, '#300f20');
        rect(x + 9, -198, 4, 118, '#91304666');
      }
      rect(-382, -197, 316, 5, '#a56d37');
      rect(-328, -155, 194, 48, '#1e1120');
      rect(-326, -153, 190, 2, '#ff937e');
      rect(-326, -111, 190, 2, '#e46275');
      halo(-232, -129, 120, night ? '#ff466b66' : '#ff916944', 0.8);
      textAt('暮 色  /  D U S K', -231, -126, 18, '#ffb6a6');
      drawRoomWindow(g, 244, -142, 92, 68, sky, wet, t, {
        frame: '#3d251b',
        sill: '#8d6446',
        curtains: '#6e2433',
      });
      halo(128, -85, 146, night ? '#ff72483b' : '#ff906318', 0.75);
      rect(-38, -58, 36, 2, '#d87088');
      rect(-33, -56, 26, 2, '#d87088');
      rect(-28, -54, 16, 2, '#edbf68');
      rect(-21, -52, 2, 16, '#edbf68');
      rect(-29, -36, 18, 2, '#d87088');
      halo(-20, -44, 54, '#ff7d6b44', 0.58);
      rect(64, -56, 62, 22, '#241418');
      rect(66, -54, 58, 18, '#381e24');
      textAt('OPEN', 95, -41, 10, '#ffd878');
      textAt('18:00 – 02:00', 95, -21, 9, '#f3cfa5');
      halo(95, -45, 42, '#ffbc5e44', 0.52);
      drawPendantLamp(-355, -120, '#7a4526', '#ffe8a8', '#ffb34f77');
      drawPendantLamp(-102, -120, '#7a4526', '#ffe8a8', '#ffb34f77');
      drawPendantLamp(160, -110, '#5e2336', '#ffd2a0', '#ff8c6666');
    },
    drawFloor() {
      drawRoomRug(g, -296, 178, 272, 92, '#7d283440', '#5a2626');
      drawRoomRug(g, 82, 290, 212, 146, '#6e233245', '#4f2024');
      drawRoomRug(g, -246, 364, 164, 108, '#54352438', '#422820');
      drawMiniPlant(-366, 28, '#6e3f2c', 48, 54);
    },
  });

  const layers: RoomLayer[] = [];

  for (const item of f.interior.furniture) {
    const { id, x, y, w, d, u, v } = footBox(item);
    layers.push({
      y,
      paint: () => {
        if (id === 'bar_rack') {
          // Slimmer backlit walnut spirits cabinet with rich colored bottles & amber strip glow
          const vd = Math.min(d, 30);
          const wy = y - d + vd;
          const [bu, bv] = iso(x, wy);
          shade(bu + w * 0.45, pvOr(bv), w * 0.85, vd * 0.4, 0.58);
          box(x, wy, w, vd, 72, '#3d2118', '#522f1f', '#24130f');
          rect(bu + 6, bv - 68, w - 12, 60, '#1e100f');
          const bottleColors = ['#e08224', '#3d996e', '#c9404f', '#4e96bd', '#f2c85b', '#965ca8'];
          for (let row = 0; row < 3; row++) {
            const sy = bv - 14 - row * 18;
            rect(bu + 8, sy, w - 16, 3, '#edbf68');
            halo(bu + w * 0.5, sy - 7, w * 0.36, '#ffbd5540', 0.56);
            // Index from the shelf, not negative world X.
            for (let colIndex = 0; colIndex < 18; colIndex++) {
              const bx = bu + 14 + colIndex * 13;
              if ((colIndex + row * 3) % 8 === 5) continue;
              const col = bottleColors[(colIndex + row * 2) % bottleColors.length];
              const drop = (colIndex * 2 + row) % 4;
              rect(bx, sy - 12 + drop, 9, 12 - drop, col);
              rect(bx + 1, sy - 14 + drop, 7, 2, col);
              rect(bx + 1, sy - 10 + drop, 1, 8 - drop, '#ffffff77');
              rect(bx + 3, sy - 17 + drop, 3, 4, col);
              rect(bx + 3, sy - 17 + drop, 3, 2, '#ffe0aa');
              rect(bx + 2, sy - 7, 5, 4, '#fff6d8');
            }
          }
          for (let gx = bu + 16; gx < bu + w - 18; gx += 14) {
            rect(gx, bv - 66, 7, 1, '#c9b8a8');
            rect(gx + 3, bv - 65, 2, 4, '#ebe0d2');
            rect(gx, bv - 61, 7, 4, '#fff4e088');
          }
        } else if (id === 'bar_counter') {
          // Slimmer walnut-and-brass bar counter with textured wood top, rail, beer taps & shaker
          const vd = Math.min(d, 40);
          const wy = y - d + vd;
          const [cu, cv] = iso(x, wy);
          drawStationedPerson(g, f, t, cu + w - 56, cv - 32, 'bartender');
          drawWoodTopBox(x, wy, w, vd, 29, '#633422', '#8f5534', '#381c14', '#edbf68');
          for (let px = cu + 8; px < cu + w - 8; px += 12) {
            rect(px, cv - 24, 2, 20, '#3a1c14');
          }
          // Brass footrail along front base
          rect(cu + 6, cv - 4, w - 12, 2, '#d6a460');
          rect(cu + 2, cv - 25, w - 4, 2, '#d98f46');
          halo(cu + w * 0.5, cv - 22, w * 0.44, '#ffba5240', 0.5);
          // Brass draft beer tap tower
          rect(cu + 34, cv - 52, 16, 22, '#c9964a');
          rect(cu + 29, cv - 47, 5, 6, '#e8dfd1');
          rect(cu + 50, cv - 47, 5, 6, '#e8dfd1');
          rect(cu + 39, cv - 57, 6, 6, '#a23928');
          // Cocktail shaker, ice bucket, coasters, lemon bowl & martini glasses (NO coffee machine!)
          rect(cu + 94, cv - 44, 10, 15, '#e0dad0');
          rect(cu + 95, cv - 48, 8, 4, '#faf6ee');
          rect(cu + 124, cv - 39, 17, 10, '#a39c93');
          rect(cu + 126, cv - 42, 13, 4, '#cbe7ec');
          rect(cu + 154, cv - 35, 16, 6, '#e6b850');
          rect(cu + 80, cv - 30, 146, 2, '#eeb65c');
          for (const gx of [178, 198, 218]) {
            rect(cu + gx, cv - 32, 9, 2, '#d8d2c7');
            rect(cu + gx + 4, cv - 38, 2, 6, '#f0e9db');
            rect(cu + gx - 2, cv - 46, 13, 2, '#ffede3');
            rect(cu + gx, cv - 44, 9, 3, gx === 198 ? '#e88a96' : '#ffe49e');
            rect(cu + gx + 2, cv - 41, 5, 3, '#ffc6af');
            rect(cu + gx + 8, cv - 48, 4, 4, '#e9c54b');
          }
          rect(cu + w - 44, cv - 42, 24, 12, '#3d241c');
          rect(cu + w - 42, cv - 40, 20, 8, '#f5e8ca');
          for (let sx = 28; sx < w - 22; sx += 54) {
            drawStool(cu + sx, cv + 12, '#7d2834', '#2e1d19');
          }
          drawStationTag('调酒吧台', cu + w * 0.5, cv + 36, false);
        } else if (id === 'bar_jukebox') {
          // Sleek retro mahogany & brass vinyl jukebox
          const vd = Math.min(d, 30);
          const wy = y - d + vd;
          const [ju, jv] = iso(x, wy);
          shade(ju + w * 0.45, jv + 2, w * 0.85, vd * 0.45, 0.56);
          box(x, wy, w, vd, 62, '#5c2d1f', '#8c4b2e', '#361a12');
          rect(ju + 6, jv - 58, w - 12, 4, '#edbf68');
          rect(ju + 6, jv - 54, 4, 48, '#d6a460');
          rect(ju + w - 10, jv - 54, 4, 48, '#d6a460');
          rect(ju + 14, jv - 48, w - 28, 22, '#241816');
          for (let i = 0; i < 6; i++) {
            const barH = 4 + Math.floor(Math.abs(Math.sin(t * 5 + i * 1.1)) * 14);
            rect(ju + 17 + i * 9, jv - 28 - barH, 6, barH, i % 2 ? '#edbf68' : '#d96e52');
          }
          for (let i = 0; i < 5; i++) {
            rect(ju + 24 + i * 10, jv - 70, 6, 11, '#6b261d');
            rect(ju + 25 + i * 10, jv - 68, 3, 7, '#ffc76a');
          }
          rect(ju + 16, jv - 20, w - 32, 13, '#7d2834');
          textAt('♫', ju + w * 0.5, jv - 10, 11, '#fff0c8');
          halo(ju + w * 0.5, jv - 36, 54, '#ffb75e4c', 0.58);
        } else if (id === 'bar_booth_1') {
          // Low-back burgundy leather VIP booth + walnut-trimmed marble table with bottle, glasses & candle
          shade(u + w * 0.45, v, w * 0.85, d * 0.38, 0.52);
          box(x, y - d + 8, w, 12, 22, '#6e1e2d', '#9b2e41', '#3f121b');
          const [back, top] = iso(x, y - d + 8);
          rect(back, top - 26, w, 3, '#ba5654');
          for (let i = 0; i < 7; i++) {
            rect(back + 10 + i * 22, top - 22, 2, 20, '#481625');
            rect(back + 12 + i * 22, top - 21, 1, 19, '#c05258');
            rect(back + 19 + i * 22, top - 14, 3, 3, '#d38952');
          }
          box(x, y - d + 22, w, 16, 13, '#7e2435', '#a63448', '#4a151f');
          const tx0 = x + 18;
          const tw = w - 36;
          const td = 34;
          const ty0 = y - 6;
          const [tu, tv] = iso(tx0, ty0);
          box(tx0, ty0, tw, td, 18, '#3d2820', '#5e3d2b', '#261814');
          ground(tx0 + 4, ty0 - td + 4, tw - 8, td - 8, '#ebe2d2', 19);
          rect(tu + tw * 0.5 - 3, tv - 29, 6, 9, '#d6a460');
          rect(tu + tw * 0.5 - 2, tv - 33, 4, 4, '#fff4b8');
          rect(tu + 22, tv - 32, 7, 13, '#366450');
          rect(tu + 38, tv - 27, 8, 6, '#e88a96');
          rect(tu + tw - 32, tv - 27, 8, 6, '#ffe49e');
          rect(tu + 24, tv - 39, 3, 8, '#59916e');
          rect(tu + 23, tv - 29, 5, 5, '#e6ca96');
          for (const dx of [38, tw - 32]) {
            rect(tu + dx, tv - 30, 9, 2, '#f6e4da');
            rect(tu + dx + 3, tv - 22, 2, 4, '#e8d9d4');
            rect(tu + dx, tv - 19, 8, 1, '#eed8bb');
          }
          halo(tu + tw * 0.5, tv - 32, 46, '#ffba5266', 0.65);
        } else if (id === 'bar_booth_2') {
          // Warm textured wood cocktail table with bottles, glasses & candle glow
          const tx0 = x + 12;
          const tw = w - 24;
          const td = Math.min(d - 14, 44);
          const ty0 = y - 8;
          const [tu, tv] = iso(tx0, ty0);
          box(tx0, ty0, tw, td, 22, '#5a3220', '#8f5534', '#351c12');
          plane(m.wood, tx0, ty0 - td, tw, td, 0.9, 22);
          ground(tx0, ty0 - td, tw, 2, '#edbf6866', 22);
          rect(tu + 20, tv - 32, 9, 10, '#c9782e');
          rect(tu + 38, tv - 30, 10, 7, '#ede2cc');
          rect(tu + 58, tv - 34, 7, 11, '#3d996e');
          rect(tu + tw - 26, tv - 31, 6, 8, '#edbf68');
          rect(tu + tw - 25, tv - 35, 4, 4, '#fff4b8');
          rect(tu + 59, tv - 40, 4, 7, '#3d996e');
          rect(tu + 59, tv - 31, 4, 5, '#f3e2ab');
          rect(tu + 70, tv - 32, 16, 10, '#edcc97');
          rect(tu + 72, tv - 30, 12, 2, '#95462e');
          rect(tu + 72, tv - 26, 7, 1, '#704d34');
          drawStool(tu - 8, tv - 2, '#6e2436', '#2c1914');
          drawStool(tu + tw + 8, tv - 2, '#6e2436', '#2c1914');
          halo(tu + tw * 0.5, tv - 30, 48, '#ffbc5e40', 0.56);
        }
      },
    });
  }

  drawRoomFurnitureAndActors(f, g, t, layers, {
    wet,
    multiplyDay: '#f3e7dc',
    multiplyNight: '#dcc6b8',
    lightPools: [
      [-156, 62, 154, '#ffb04b40'],
      [196, 138, 128, '#ff9c5438'],
      [128, 220, 136, '#ffbf6832'],
    ],
  }, { sprite: 'commuter_teal', x: 60, y: 55, facing: 'left' });
}

function pvOr(v: number): number {
  return v + 1;
}
