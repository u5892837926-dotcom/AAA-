import { drawStationedPerson } from './stationedPerson';
import type { InteriorRenderInput } from '../interiorRenderer';
import {
  beginRoomCanvas,
  box,
  drawCeilingLightStrip,
  drawDeskWorkstation,
  drawDisplayMonitor,
  drawMiniPlant,
  drawRoomFurnitureAndActors,
  drawRoomShell,
  drawRoomWindow,
  drawStationTag,
  drawWoodTopBox,
  footBox,
  ground,
  halo,
  iso,
  rect,
  shade,
  textAt,
  type RoomLayer,
} from './roomPrimitives';

/**
 * 中心医院 · 门诊大厅
 * 暖象牙水磨石地砖（真实铺装纹理）+ 鼠尾草绿导诊地标线 + 奶白抹灰墙与窗景
 * + 分离式挂号分诊台 / 西药房取药窗 + 候诊排椅 + 心理疏导磨砂诊室。
 */
export function renderHospitalRoom(f: InteriorRenderInput, tx: number, ty: number, wet: boolean): void {
  const { g, t, night, sky } = beginRoomCanvas(f, tx, ty, wet);

  drawRoomShell(g, t, {
    floorMaterial: 'stone_tile',
    floorBase: '#d4dcd7',
    floorTint: '#dce5dfcc',
    floorAlt: '#c9d7d380',
    terrazzo: true,
    tileStepX: 48,
    tileStepY: 38,
    tileLineColor: '#6d827e2c',
    wallMaterial: 'plaster',
    wallBase: '#dfe9ea',
    wallCrown: '#f3fbff',
    wallTop: '#9caba6',
    wainscot: '#8db3ac',
    wainscotLine: '#2c6f6c',
    sideWallBase: '#c6d1cc',
    sideWallTop: '#e8e2d4',
    sideWallShade: '#768d89',
    baseboardColor: '#566d69',
    exitMatBorder: '#2c6f6c',
    exitMatFill: '#89c4bc',
    sky,
    night,
    wet,
    plaque: {
      u: 128,
      topV: -96,
      w: 196,
      h: 34,
      label: '中心医院 · 门诊大厅',
      bg: '#236966',
      border: '#d6a460',
      fg: '#fff7e2',
      size: 15,
    },
    sunPools: [
      [188, 92, 134],
      [82, 174, 118],
      [-40, 232, 92],
    ],
    drawWall() {
      // Department directory and a pinboard of clipped duty sheets.
      rect(-372, -105, 122, 80, '#324f59');
      rect(-369, -102, 116, 74, '#e8f3ef');
      for (const [i, label] of ['01   门诊挂号', '02   取药窗口', '03   心理门诊'].entries()) {
        const y = -101 + i * 24;
        rect(-368, y, 114, 22, i === 0 ? '#286768' : '#c7dcde');
        textAt(label, -320, y + 15, 11, i === 0 ? '#ffffff' : '#264857');
        textAt(i === 0 ? '↓' : '→', -268, y + 15, 12, i === 0 ? '#ffffff' : '#264857');
      }
      rect(-50, -63, 42, 46, '#517475');
      rect(-46, -58, 34, 37, '#ecf6ee');
      rect(-38, -61, 18, 5, '#8ca0a4');
      for (let j = 0; j < 5; j++) rect(-43, -52 + j * 6, j === 4 ? 17 : 26, 2, j === 0 ? '#b95b51' : '#91afb5');
      drawRoomWindow(g, -92, -138, 92, 72, sky, wet, t, {
        frame: '#4a3a2f',
        sill: '#b8aa98',
        awning: '#2c6f6c',
      });
      rect(-222, -62, 34, 34, '#f8f3e8');
      rect(-220, -60, 30, 30, '#e8f0ed');
      rect(-209, -56, 8, 22, '#a23928');
      rect(-216, -49, 22, 8, '#a23928');
      rect(64, -56, 128, 56, '#5a7f85');
      rect(68, -52, 58, 48, '#b5dce0');
      rect(130, -52, 58, 48, '#a8d3d8');
      rect(126, -56, 4, 56, '#385458');
      rect(76, -42, 10, 34, '#e6fbff88');
      rect(138, -42, 10, 34, '#e6fbff88');
      rect(64, -56, 128, 6, '#236966');
      rect(226, -60, 146, 30, '#2e2a28');
      rect(229, -57, 140, 24, '#1b2628');
      textAt('急诊 A024 ▶ 1号窗', 299, -41, 10, '#a8f0c6');
      drawCeilingLightStrip(-182, -132, 92, '#fff8e8', '#fff2cc36');
      drawCeilingLightStrip(128, -132, 108, '#fff8e8', '#fff2cc36');
      drawCeilingLightStrip(302, -132, 92, '#fff8e8', '#fff2cc36');
    },
    drawFloor() {
      ground(-34, 62, 68, 456, '#2a78742e');
      ground(-252, 186, 218, 18, '#23696644');
      ground(34, 186, 224, 18, '#365e7a44');
      drawMiniPlant(-366, 26, '#c7b8a0', 48, 56);
      drawMiniPlant(372, 26, '#c7b8a0', 48, 56);
    },
  });

  const layers: RoomLayer[] = [];

  for (const item of f.interior.furniture) {
    const { id, x, y, w, d, u, v } = footBox(item);
    layers.push({
      y,
      paint: () => {
        if (id === 'hosp_reg') {
          // Slimmer registration counter with detailed desk props
          const vd = Math.min(d, 38);
          const wy = y - d + vd;
          const [ru, rv] = iso(x, wy);
          drawWoodTopBox(x, wy, w, vd, 29, '#f0e9db', '#e6dfd0', '#9b8d79', '#236966');
          rect(ru + 4, rv - 24, w - 8, 9, '#236966');
          rect(ru + 4, rv - 12, w - 8, 2, '#a23928');
          textAt('分诊 · 挂号台', ru + w * 0.5, rv - 16, 10, '#fff7e2');
          drawStationedPerson(g, f, t, ru + 40, rv - 24, 'triage');
          // Acrylic sneeze guard
          rect(ru + 10, rv - 52, w - 20, 22, '#cbe7ec55');
          rect(ru + 10, rv - 52, w - 20, 2, '#f2fbff');
          rect(ru + 10, rv - 52, 2, 22, '#6d949b');
          rect(ru + w - 12, rv - 52, 2, 22, '#6d949b');
          for (const offset of [30, 128, 136]) {
            for (let i = 0; i < 7; i++) rect(ru + offset - i, rv - 50 + i * 3, 4, 3, '#ffffff77');
          }
          rect(ru + 93, rv - 51, 3, 21, '#64888d');
          rect(ru + 95, rv - 51, 1, 21, '#e7ffff');
          rect(ru + 101, rv - 39, 20, 9, '#305158');
          rect(ru + 103, rv - 37, 16, 7, '#f2ffff');
          // Triage monitor, clipboard stack, card reader & red cross plaque
          drawDisplayMonitor(ru + 26, rv - 48, 30, 17, '#152e33', '#8ae8cf');
          rect(ru + 74, rv - 36, 26, 6, '#f7f3e8');
          rect(ru + 76, rv - 38, 22, 3, '#c8d6d2');
          rect(ru + w - 92, rv - 39, 18, 10, '#36454d');
          rect(ru + w - 89, rv - 37, 12, 4, '#8ae8cf');
          rect(ru + w - 54, rv - 43, 28, 15, '#fdf7ec');
          rect(ru + w - 42, rv - 41, 4, 11, '#a23928');
          rect(ru + w - 46, rv - 37, 12, 4, '#a23928');
          rect(ru + 61, rv - 41, 22, 13, '#317e87');
          rect(ru + 63, rv - 40, 17, 10, '#fff7dc');
          rect(ru + 66, rv - 38, 11, 2, '#a85339');
          rect(ru + 66, rv - 34, 8, 1, '#80989a');
          for (let j = 0; j < 4; j++) rect(ru + 6 + j * 9, rv - 9, 5, 5, '#809799');
          drawStationTag('分诊挂号', ru + w * 0.61, rv - 58, false);
        } else if (id === 'hosp_pharm') {
          // Slimmed wall-hugging pharmacy window cabinet (eliminates giant slab roof!)
          const vd = Math.min(d, 34);
          const wy = y - d + vd;
          const [pu, pv] = iso(x, wy);
          shade(pu + w * 0.45, pv + 2, w * 0.85, vd * 0.42, 0.44);
          box(x, wy, w, vd, 62, '#e2ebe7', '#d8e3df', '#899e98');
          rect(pu + 6, pv - 66, w - 12, 5, '#5e7e7a');
          rect(pu + 18, pv - 69, 34, 4, '#a8b8b4');
          rect(pu + w - 52, pv - 69, 34, 4, '#a8b8b4');
          rect(pu + 4, pv - 62, w - 8, 13, '#236966');
          textAt('取药窗口 · PHARMACY', pu + w * 0.5, pv - 52, 9, '#fff7e2');
          rect(pu + 8, pv - 47, w - 16, 38, '#c8d6d2');
          for (let row = 0; row < 3; row++) {
            for (let col = 0; col < 5; col++) {
              const bw = Math.floor((w - 34) / 5);
              const bx = pu + 12 + col * (bw + 2);
              const by = pv - 43 + row * 11;
              rect(bx, by, bw, 9, '#486469');
              for (let i = 0; i < 4; i++) {
                const x0 = bx + i * 8;
                const tone = ['#bf5746', '#4a95ae', '#d89942', '#45836e'][(row + col + i) % 4];
                if ((i + col + row) % 3 === 0) {
                  rect(x0 + 1, by + 3, 6, 6, '#e5ba87');
                  rect(x0 + 2, by + 1, 4, 2, '#f6faf3');
                  rect(x0 + 1, by + 5, 6, 2, '#fffde6');
                } else {
                  rect(x0, by + 1, 7, 8, '#f9f6e8');
                  rect(x0, by + 3, 7, 2, tone);
                }
              }
            }
          }
          rect(pu + 6, pv - 48, w - 12, 2, '#5c847d');
          rect(pu + w * 0.32, pv - 9, w * 0.36, 7, '#2d5754');
          // Subtle pickup shelf protruding below window
          rect(pu + 14, pv - 4, w - 28, 4, '#b8aba0');
          drawStationTag('西药房取药', pu + w * 0.5, pv - 74, false);
        } else if (id === 'hosp_bench_1') {
          shade(u + w * 0.45, v + 1, w * 0.82, d * 0.34, 0.38);
          rect(u + 12, v - 10, 4, 10, '#49545c');
          rect(u + w - 16, v - 10, 4, 10, '#49545c');
          rect(u + 10, v - 5, w - 20, 3, '#63717a');
          const seats = 4;
          const sw = Math.floor((w - 16) / seats);
          for (let i = 0; i < seats; i++) {
            const sx = u + 8 + i * sw;
            rect(sx, v - 28, sw - 4, 16, '#2b617d');
            rect(sx + 2, v - 26, sw - 8, 5, '#4b86a3');
            rect(sx, v - 14, sw - 4, 5, '#1d4459');
            rect(sx + 1, v - 29, sw - 6, 2, '#a3c5cd');
            for (let j = 0; j < 6; j++) rect(sx + 4 + j * 5, v - 20, 2, 3, '#1d4459');
            rect(sx + sw - 5, v - 21, 3, 13, '#96a5ad');
            rect(sx + sw - 7, v - 21, 6, 3, '#e6ebdf');
          }
          drawStationedPerson(g, f, t, u + 8 + sw * 1.5, v, 'reader');
          rect(u + sw * 2 + 17, v - 26, 14, 9, '#673e33');
          rect(u + sw * 2 + 19, v - 24, 10, 7, '#356583');
          rect(u + sw * 2 + 11, v - 21, 25, 13, '#c38747');
          rect(u + sw * 2 + 11, v - 15, 25, 2, '#814e32');
          rect(u + sw * 2 + 21, v - 16, 5, 4, '#ffdf88');
        } else if (id === 'hosp_room') {
          // Warm frosted-glass psychology clinic booth with realistic consultation desk
          shade(u + w * 0.45, v, w * 0.85, d * 0.36, 0.4);
          box(x, y - d + 8, w, 7, 46, '#b7cac6', '#edf4f2', '#6f8b87');
          const [panelX, panelY] = iso(x, y - d + 8);
          for (let j = 0; j < 4; j++) {
            rect(panelX + 8 + j * 48, panelY - 44, 2, 43, '#729c9d');
            rect(panelX + 15 + j * 48, panelY - 43, 7, 40, '#f3ffff66');
          }
          rect(panelX + 52, panelY - 41, 104, 16, '#366450');
          textAt('心理疏导诊室', panelX + 104, panelY - 29, 10, '#fff7e2');
          // Slimmer wood consultation desk with paper charts, tissue box & warm lamp
          const deskD = 42;
          const deskY = y - 14;
          const [du, dv] = iso(x + 14, deskY);
          drawDeskWorkstation(x + 14, deskY, w - 34, deskD, '#c89b6e', '#785437', '#4a3220', 22);
          drawDisplayMonitor(du + 18, dv - 42, 28, 16, '#142a30', '#96e3d3');
          rect(du + 62, dv - 32, 24, 6, '#f8f5ec');
          rect(du + 66, dv - 34, 16, 3, '#c7dfc4');
          rect(du + 96, dv - 33, 16, 9, '#e6eef0');
          rect(du + 100, dv - 36, 8, 3, '#ffffff');
          // Warm brass desk lamp
          rect(du + w - 74, dv - 38, 4, 12, '#57463a');
          rect(du + w - 81, dv - 44, 18, 7, '#edbf68');
          halo(du + w - 72, dv - 34, 42, '#ffd47866', 0.62);
          // Visitor chairs in front of desk
          for (const dx of [26, 84]) {
            for (const leg of [0, 22]) rect(du + dx + leg, dv + 2, 3, 14, '#475762');
            rect(du + dx, dv - 3, 25, 8, '#284959');
            rect(du + dx, dv - 12, 25, 11, '#568693');
            rect(du + dx, dv - 13, 25, 2, '#a3bbc4');
          }
        } else {
          drawDeskWorkstation(x, y, w, d, '#dfd7c8', '#8d9b98', '#566967', 22);
        }
      },
    });
  }

  drawRoomFurnitureAndActors(f, g, t, layers, {
    wet,
    multiplyDay: '#f3fbff',
    multiplyNight: '#c4cdd0',
    lightPools: [
      [-160, 74, 138, '#b4ebff42'],
      [180, 74, 148, '#b4ebff42'],
      [255, 200, 112, '#ffcf7830'],
    ],
  });
}
