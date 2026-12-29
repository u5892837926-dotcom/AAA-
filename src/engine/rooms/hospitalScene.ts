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
export function renderHospitalRoom(
  f: InteriorRenderInput,
  tx: number,
  ty: number,
  wet: boolean,
): void {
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
    wallBase: '#ebe4d6',
    wallCrown: '#f2ece0',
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
          // Acrylic sneeze guard
          rect(ru + 10, rv - 52, w - 20, 22, '#cbe7ec55');
          rect(ru + 10, rv - 52, w - 20, 2, '#f2fbff');
          rect(ru + 10, rv - 52, 2, 22, '#6d949b');
          rect(ru + w - 12, rv - 52, 2, 22, '#6d949b');
          // Triage monitor, clipboard stack, card reader & red cross plaque
          drawDisplayMonitor(ru + 26, rv - 48, 30, 17, '#152e33', '#8ae8cf');
          rect(ru + 74, rv - 36, 26, 6, '#f7f3e8');
          rect(ru + 76, rv - 38, 22, 3, '#c8d6d2');
          rect(ru + w - 92, rv - 39, 18, 10, '#36454d');
          rect(ru + w - 89, rv - 37, 12, 4, '#8ae8cf');
          rect(ru + w - 54, rv - 43, 28, 15, '#fdf7ec');
          rect(ru + w - 42, rv - 41, 4, 11, '#a23928');
          rect(ru + w - 46, rv - 37, 12, 4, '#a23928');
          drawStationTag('分诊挂号', ru + w * 0.5, rv - 58, false);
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
              rect(bx, by, bw, 9, (row + col) % 2 === 0 ? '#f8f5ec' : '#d5e5e0');
              rect(bx + 3, by + 3, 6, 3, (row + col) % 3 === 0 ? '#a23928' : '#366450');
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
            rect(sx + sw - 5, v - 21, 3, 10, '#96a5ad');
          }
        } else if (id === 'hosp_room') {
          // Warm frosted-glass psychology clinic booth with realistic consultation desk
          shade(u + w * 0.45, v, w * 0.85, d * 0.36, 0.4);
          box(x, y - d + 8, w, 7, 46, '#b7cac6', '#edf4f2', '#6f8b87');
          rect(u + 12, v - 66, w - 24, 28, '#dfefedaa');
          rect(u + 12, v - 66, w - 24, 12, '#366450');
          textAt('心理疏导诊室', u + w * 0.5, v - 57, 9, '#fff7e2');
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
          rect(du + 26, dv + 2, 18, 12, '#365e7a');
          rect(du + 26, dv - 5, 18, 7, '#27475d');
          rect(du + 78, dv + 2, 18, 12, '#365e7a');
          rect(du + 78, dv - 5, 18, 7, '#27475d');
        } else {
          drawDeskWorkstation(x, y, w, d, '#dfd7c8', '#8d9b98', '#566967', 22);
        }
      },
    });
  }

  drawRoomFurnitureAndActors(f, g, t, layers, {
    wet,
    multiplyDay: '#fdf9f0',
    multiplyNight: '#c4cdd0',
    lightPools: [
      [-160, 74, 138, '#fff0c430'],
      [180, 74, 148, '#fff2d033'],
      [255, 200, 112, '#ffcf7830'],
    ],
  });
}
