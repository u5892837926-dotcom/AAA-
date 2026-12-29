import { sorter } from './roomExtras';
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
export function renderDeliveryHubRoom(f: InteriorRenderInput, tx: number, ty: number, wet: boolean): void {
  const { g, t, night, sky } = beginRoomCanvas(f, tx, ty, wet);

  drawRoomShell(g, t, {
    floorMaterial: 'concrete',
    floorBase: '#888c88',
    floorTint: '#7a8488aa',
    wallMaterial: 'plaster',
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
      // Galvanised wall panels, exposed conduit and hazard-striped shutter rails.
      for (let i = -396; i < 398; i += 56) {
        rect(i, -199, 2, 134, '#53677066');
        rect(i + 2, -199, 2, 134, '#ffffff70');
        rect(i, -78, 3, 3, '#40505b');
      }
      rect(-397, -154, 794, 5, '#526068');
      rect(-397, -153, 794, 1, '#eff1de');
      for (const x of [-346, -203]) {
        rect(x, -135, 10, 132, '#293b45');
        for (let j = 0; j < 8; j++) {
          rect(x, -130 + j * 16, 5, 7, '#f5ae41');
          rect(x + 5, -127 + j * 16, 5, 7, '#f5ae41');
        }
      }
      rect(-346, -140, 153, 10, '#465664');
      rect(-340, -140, 141, 2, '#c6d3d3');
      rect(-334, -124, 126, 116, night ? '#1b2738' : '#8cb3cc');
      for (let sl = 0; sl < 6; sl++) {
        rect(-338, -124 + sl * 9, 134, 8, sl % 2 ? '#6e7678' : '#868d8f');
      }
      rect(-338, -68, 134, 4, '#edbf68');
      rect(-334, -64, 130, 63, night ? '#283f54' : '#91b5c6');
      for (let i = 0; i < 5; i++) {
        const x = -334 + i * 26;
        const y = -43 + ((i * 17) % 22);
        rect(x, y, 26, -y, night ? '#142632' : '#527485');
        for (let j = 0; j < 3; j++) rect(x + 4 + j * 7, y + 5, 4, 7, night ? '#ffd687' : '#adc8cb');
      }
      rect(-334, -9, 130, 9, '#475767');
      rect(-160, -92, 102, 40, '#234562');
      textAt('进站  →  扫码分拣', -109, -75, 10, '#ffeaaf');
      rect(-155, -69, 92, 2, '#d19b52');
      rect(245, -115, 115, 53, '#3c4a53');
      rect(248, -112, 109, 47, '#976d4b');
      for (let j = 0; j < 4; j++) {
        const x = 253 + j * 25,
          y = -107 + (j % 2) * 6;
        rect(x, y, 21, 31, j === 2 ? '#ffda88' : '#f3ebd3');
        rect(x + 8, y - 2, 4, 4, '#bc4a33');
        for (let i = 0; i < 4; i++) rect(x + 3, y + 7 + i * 5, i === 3 ? 8 : 15, 2, '#7a807f');
      }
      // Helmet & raincoat pegboard positioned below HUD cards
      rect(246, -58, 114, 44, '#2a4559');
      rect(248, -56, 110, 40, '#35546b');
      for (let i = 0; i < 4; i++) {
        const hx = 259 + i * 25;
        rect(hx, -41, 15, 13, i % 2 ? '#edbf68' : '#4a8ab5');
        rect(hx + 3, -44, 9, 4, i % 2 ? '#efb745' : '#4382ad');
        rect(hx + 4, -42, 5, 2, '#fff4ce');
        rect(hx - 1, -35, 18, 2, '#152c3e');
        rect(hx + 4, -28, 8, 2, '#132736');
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
      // The sorter works behind the incoming parcels, outside the centre aisle.
      sorter(-302, -52);
      for (const [bx, by, col] of [
        [-348, 36, '#edbf68'],
        [-306, 36, '#3675a6'],
        [-268, 36, '#b27b50'],
      ] as const) {
        box(bx, by, 34, 26, 24, col, '#ede4cf', '#2b3238');
        const [u, v] = iso(bx, by);
        rect(u + 14, v - 24, 6, 24, '#ad7643');
        rect(u + 3, v - 18, 12, 9, '#f8efce');
        rect(u + 4, v - 16, 8, 3, '#354858');
      }
      // Slatted roller lip, end stops and castors under the unloading bench.
      rect(-337, 22, 119, 7, '#2d4050');
      for (let i = 0; i < 15; i++) {
        rect(-335 + i * 8, 22, 6, 5, '#81969a');
        rect(-335 + i * 8, 22, 6, 2, '#d3e0da');
      }
      for (const x of [-337, -225]) {
        rect(x, 20, 7, 12, '#e6ac39');
        rect(x, 32, 7, 5, '#242732');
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
          }
          // Insulated bags and taped parcels with printed route slips.
          for (let row = 0; row < 3; row++) {
            const sy = rv - 14 - row * 18;
            for (let j = 0; j < 3; j++) {
              const x0 = ru + 8 + j * 36;
              const paper = (j + row) % 2 === 0;
              rect(x0, sy - 13, 28, 13, paper ? '#c48343' : '#3279a0');
              rect(x0, sy - 13, 28, 3, paper ? '#e6ba7a' : '#86b9c8');
              rect(x0 + 12, sy - 13, 4, 13, paper ? '#f4d191' : '#173d59');
              rect(x0 + 2, sy - 10, 10, 8, '#fff4d9');
              for (let i = 0; i < 4; i++) rect(x0 + 3 + i * 2, sy - 8, 1, 4, '#362f2a');
              if (!paper) rect(x0 + 18, sy - 6, 9, 2, '#efc05a');
            }
          }
          for (const dx of [4, w - 7]) {
            rect(ru + dx, rv - 64, 4, 62, '#92a9af');
            for (let j = 0; j < 6; j++) rect(ru + dx + 1, rv - 48 + j * 8, 2, 3, '#2c3439');
          }
          // Spare delivery box & clipboard sitting on top of rack
          rect(ru + 14, rv - 76, 30, 12, '#edbf68');
          rect(ru + 56, rv - 74, 28, 10, '#3675a6');
          rect(ru + 4, rv - 64, w - 8, 10, '#edbf68');
          textAt('A1 · A2 取餐货架', ru + w * 0.5, rv - 56, 8, '#362b20');
          rect(ru + 18, rv - 75, 5, 11, '#fae2ae');
          rect(ru + 60, rv - 72, 15, 6, '#fff0cd');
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
              for (let vent = 0; vent < 4; vent++) rect(bx + 14 + vent * 4, by + 3, 2, 5, '#536e79');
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
          for (const dx of [20, w - 42]) {
            rect(u + dx + 3, v - 36, 12, 5, dx === 20 ? '#efbd4e' : '#4786b4');
            rect(u + dx + 4, v - 34, 5, 2, '#fff8dc');
            rect(u + dx - 2, v - 28, 22, 2, '#283239');
          }
          rect(u + 56, v - 40, 10, 21, '#277989');
          rect(u + 56, v - 43, 10, 5, '#e3e2d2');
          rect(u + 57, v - 36, 2, 12, '#b9dcdc');
          rect(u + 108, v - 28, 3, 10, '#d04e30');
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
