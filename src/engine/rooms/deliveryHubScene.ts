import type { InteriorRenderInput } from '../interiorRenderer';
import {
  beginRoomCanvas,
  box,
  drawCeilingLightStrip,
  drawRoomFurnitureAndActors,
  drawRoomShell,
  drawStationTag,
  drawWoodTopBox,
  footBox,
  ground,
  halo,
  iso,
  m,
  rect,
  shade,
  stamp,
  textAt,
  type RoomLayer,
} from './roomPrimitives';

/**
 * 蓝黄骑士 · 外卖站点（独立配送站场景，与酒吧/码头彻底解耦）
 * 暖灰水泥铺装地坪（真实纹理）+ 赭黄安全通道标线 + 砖瓦瓷墙与半开卷帘门
 * + 全城派单调度大屏 + 独立恒温取餐货架 + 独立自助换电柜 + 骑手歇脚长椅。
 */
export function renderDeliveryHubRoom(
  f: InteriorRenderInput,
  tx: number,
  ty: number,
  wet: boolean,
): void {
  const { g, t, night, sky } = beginRoomCanvas(f, tx, ty, wet);

  drawRoomShell(g, t, {
    floorMaterial: 'concrete',
    floorBase: '#888c88',
    floorTint: '#7a8488aa',
    wallMaterial: 'tile_wall',
    wallBase: '#cfd6d2',
    wallTop: '#4e6370',
    wallTint: '#d8e0dca8',
    wainscot: '#325a78',
    wainscotLine: '#edbf68',
    sideWallBase: '#637882',
    sideWallTop: '#d4c9b4',
    sideWallShade: '#2e414d',
    baseboardColor: '#2c3d47',
    exitMatBorder: '#362b20',
    exitMatFill: '#edbf68',
    sky,
    night,
    wet,
    plaque: {
      u: 128,
      topV: -96,
      w: 204,
      h: 34,
      label: '蓝黄骑士 · 配送站',
      bg: '#235270',
      border: '#edbf68',
      fg: '#fff7d6',
      size: 15,
    },
    sunPools: [
      [-186, 118, 128],
      [-74, 198, 108],
      [196, 128, 114],
    ],
    drawWall() {
      rect(-334, -124, 126, 116, night ? '#1b2738' : '#8cb3cc');
      for (let sl = 0; sl < 6; sl++) {
        rect(-338, -124 + sl * 9, 134, 8, sl % 2 ? '#6e7678' : '#868d8f');
      }
      rect(-338, -68, 134, 4, '#edbf68');
      // Helmet & raincoat pegboard positioned below HUD cards
      rect(246, -58, 114, 44, '#2a4559');
      rect(248, -56, 110, 40, '#35546b');
      for (let i = 0; i < 4; i++) {
        const hx = 259 + i * 25;
        rect(hx, -41, 15, 13, i % 2 ? '#edbf68' : '#4a8ab5');
        rect(hx + 3, -34, 9, 5, '#1d2730');
      }
      drawCeilingLightStrip(-182, -134, 112, '#fff8e2', '#ffe9aa38');
      drawCeilingLightStrip(128, -134, 128, '#fff8e2', '#ffe9aa38');
      drawCeilingLightStrip(302, -134, 108, '#fff8e2', '#ffe9aa38');
    },
    drawFloor() {
      for (let s = 0; s < 15; s++) {
        ground(-160 + s * 22, 412, 12, 10, s % 2 ? '#edbf68' : '#362b20');
      }
      ground(-82, 124, 164, 276, '#5c6a7033');
      ground(202, 340, 146, 94, '#243a4d22');
      ground(202, 340, 146, 3, '#edbf68cc');
      ground(202, 431, 146, 3, '#edbf68cc');
      ground(202, 340, 3, 94, '#edbf68cc');
      ground(345, 340, 3, 94, '#edbf68cc');
      if (m.drinks?.naturalWidth) stamp(m.drinks, 326, 26, 32, 26);
      for (const [bx, by, col] of [
        [-348, 36, '#edbf68'],
        [-306, 36, '#3675a6'],
      ] as const) {
        box(bx, by, 34, 26, 24, col, '#ede4cf', '#2b3238');
      }
      for (const [bx, by, col] of [
        [352, 78, '#edbf68'],
        [352, 112, '#3675a6'],
      ] as const) {
        box(bx, by, 36, 26, 24, col, '#ede4cf', '#2b3238');
        const [bu, bv] = iso(bx, by);
        rect(bu + 3, bv - 18, 30, 3, '#2b3238');
      }
    },
  });

  const layers: RoomLayer[] = [];

  for (const item of f.interior.furniture) {
    const { id, x, y, w, d, u, v } = footBox(item);
    layers.push({
      y,
      paint: () => {
        if (id === 'del_screen') {
          // Slim steel-framed wall dispatch command display over wooden console
          const vd = Math.min(d, 30);
          const wy = y - d + vd;
          const [su, sv] = iso(x, wy);
          shade(su + w * 0.45, sv + 1, w * 0.85, vd * 0.42, 0.48);
          box(x, wy, w, vd, 70, '#2e3842', '#3d4852', '#1a2229');
          rect(su + 8, sv - 64, w - 16, 46, '#102436');
          rect(su + 10, sv - 62, w - 20, 10, '#235270');
          textAt('全城派单调度 · LIVE', su + w * 0.5, sv - 53, 10, '#fff0be');
          for (let gRow = 0; gRow < 3; gRow++) rect(su + 14, sv - 46 + gRow * 10, w * 0.44, 1, '#295675');
          for (let gCol = 0; gCol < 4; gCol++) rect(su + 20 + gCol * 28, sv - 49, 1, 28, '#295675');
          const pulse = Math.sin(t * 4) > 0;
          rect(su + 30, sv - 39, 6, 6, pulse ? '#edbf68' : '#58b87a');
          rect(su + 74, sv - 31, 6, 6, '#58b87a');
          rect(su + 94, sv - 43, 6, 6, pulse ? '#d96e46' : '#edbf68');
          for (let i = 0; i < 4; i++) {
            rect(su + w * 0.56, sv - 46 + i * 7, w * 0.34, 4, i === 0 ? '#edbf68' : '#6cb4dc');
          }
          // Roof cooling vent & beacon lights
          rect(su + 24, sv - 74, 48, 4, '#5e6b75');
          rect(su + w - 42, sv - 75, 10, 5, '#edbf68');
          rect(su + 8, sv - 15, w - 16, 11, '#5e3f2c');
          halo(su + w * 0.5, sv - 40, 82, '#69b8e036', 0.48);
        } else if (id === 'del_rack') {
          // Slimmed insulated thermal pickup shelf rack (no oversized flat box roof!)
          const vd = Math.min(d, 40);
          const wy = y - d * 0.5 + vd * 0.5;
          const [ru, rv] = iso(x, wy);
          shade(ru + w * 0.45, rv + 2, w * 0.85, vd * 0.42, 0.48);
          box(x, wy, w, vd, 64, '#474f54', '#5c666b', '#2b3236');
          for (let row = 0; row < 3; row++) {
            const sy = rv - 14 - row * 18;
            rect(ru + 4, sy, w - 8, 3, '#c8b698');
            rect(ru + 8, sy - 13, 28, 13, row % 2 === 0 ? '#edbf68' : '#3675a6');
            rect(ru + 14, sy - 10, 14, 3, '#2b241c');
            if (w > 78) {
              rect(ru + 44, sy - 14, 28, 14, row % 2 === 0 ? '#3675a6' : '#edbf68');
              rect(ru + 50, sy - 10, 16, 3, '#f7f0e0');
            }
            if (w > 108) rect(ru + 82, sy - 13, 24, 13, '#c9623b');
          }
          // Spare delivery box & clipboard sitting on top of rack
          rect(ru + 14, rv - 76, 30, 12, '#edbf68');
          rect(ru + 56, rv - 74, 28, 10, '#3675a6');
          rect(ru + 4, rv - 64, w - 8, 10, '#edbf68');
          textAt('A1 · A2 取餐货架', ru + w * 0.5, rv - 56, 8, '#362b20');
          drawStationTag('取餐货架', ru + w * 0.5, rv - 82, false);
        } else if (id === 'del_battery') {
          // Slimmed steel-blue self-service battery swap cabinet with vent hood
          const vd = Math.min(d, 40);
          const wy = y - d * 0.5 + vd * 0.5;
          const [bu, bv] = iso(x, wy);
          shade(bu + w * 0.45, bv + 2, w * 0.85, vd * 0.42, 0.48);
          box(x, wy, w, vd, 68, '#1e5a7d', '#2b6f96', '#143c54');
          rect(bu + 12, bv - 74, w - 24, 6, '#3a4a54');
          rect(bu + 24, bv - 76, 10, 4, '#58c980');
          rect(bu + 4, bv - 68, w - 8, 11, '#edbf68');
          textAt('自助换电柜', bu + w * 0.5, bv - 59, 9, '#1f2830');
          for (let row = 0; row < 4; row++) {
            for (let col = 0; col < 3; col++) {
              const bw = Math.floor((w - 22) / 3);
              const bx = bu + 7 + col * (bw + 3);
              const by = bv - 53 + row * 12;
              rect(bx, by, bw, 10, '#162d3d');
              const ready = (row * 3 + col) % 3 !== 1;
              rect(bx + 3, by + 3, 6, 4, ready ? '#58c980' : '#e08e45');
              rect(bx + bw - 6, by + 2, 3, 6, '#7a8a94');
            }
          }
          halo(bu + w * 0.5, bv - 28, 56, '#58c9802e', 0.45);
          drawStationTag('换电柜', bu + w * 0.5, bv - 82, false);
        } else if (id === 'del_bench') {
          // Real wood-slat rider rest bench with yellow/blue helmets & clipboard
          shade(u + w * 0.45, v + 1, w * 0.82, d * 0.34, 0.44);
          rect(u + 10, v - 12, 5, 12, '#3a2c24');
          rect(u + w - 15, v - 12, 5, 12, '#3a2c24');
          drawWoodTopBox(x, y, w, Math.max(24, d - 6), 13, '#6e4e38', '#a67a56', '#4a3224', '#edbf6866');
          rect(u + 20, v - 32, 18, 12, '#edbf68');
          rect(u + 23, v - 26, 12, 5, '#2b241e');
          rect(u + w * 0.45, v - 28, 22, 6, '#f5e8ca');
          rect(u + w * 0.45 + 3, v - 26, 14, 2, '#362b20');
          rect(u + w - 42, v - 32, 18, 12, '#3675a6');
          rect(u + w - 39, v - 26, 12, 5, '#2b241e');
        }
      },
    });
  }

  drawRoomFurnitureAndActors(f, g, t, layers, {
    wet,
    multiplyDay: '#fbf6ec',
    multiplyNight: '#b8c0c4',
    lightPools: [
      [-140, 88, 136, '#ffe5a832'],
      [140, 62, 132, '#ffd8942a'],
      [280, 160, 102, '#a8e8bc24'],
    ],
  });
}
