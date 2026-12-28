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
  footBox,
  ground,
  halo,
  rect,
  shade,
  textAt,
  type RoomLayer,
} from './roomPrimitives';

/**
 * 中心医院 · 门诊大厅
 * 明亮洁净医疗水磨石 + 青绿导诊地标线 + 挂号分诊台 + 药房发药窗 + 候诊排椅 + 心理科磨砂诊室。
 */
export function renderHospitalRoom(
  f: InteriorRenderInput,
  tx: number,
  ty: number,
  wet: boolean,
): void {
  const { g, t, night } = beginRoomCanvas(f, tx, ty, wet);

  drawRoomShell(g, t, {
    backdrop: '#0d1a22',
    floorBase: '#c8dce3',
    floorAlt: '#b8d1da',
    floorGrid: 'terrazzo',
    floorAccent: '#f8fafc90',
    wallBase: '#dbecef',
    wallTop: '#9cbcc4',
    wallTrim: '#23827f',
    wainscot: '#8bc3be',
    wainscotLine: '#1c6d6b',
    sideWallBase: '#bdd5db',
    sideWallTop: '#eef6f8',
    sideWallShade: '#769da6',
    exitMatBorder: '#1d6967',
    exitMatFill: '#8de0d7',
    exitTextColor: '#e6fffc',
    night,
    wet,
    signs: [
      { u: 162, w: 158, label: '分诊挂号', bg: '#1d7572', border: '#a8efe9', fg: '#ffffff', size: 14 },
      { u: 346, w: 176, label: '中心医院 · 门诊', bg: '#e6f5f6', border: '#1d7572', fg: '#144c4b', size: 14 },
      { u: 534, w: 156, label: '西药房 · 心理科', bg: '#207285', border: '#b3e9f5', fg: '#ffffff', size: 13 },
    ],
    drawWall() {
      // Recessed hospital LED light bars drawn behind signage/boards
      drawCeilingLightStrip(162, -10, 96, '#f4ffff', '#b3f2ff44');
      drawCeilingLightStrip(346, -10, 118, '#f4ffff', '#b3f2ff44');
      drawCeilingLightStrip(534, -10, 96, '#f4ffff', '#b3f2ff44');
      // Automatic glass sliding entrance doors at center back
      rect(274, -42, 144, 80, '#5a8f9f');
      rect(278, -38, 66, 74, '#b5e3ee');
      rect(348, -38, 66, 74, '#a8dce8');
      rect(343, -42, 4, 80, '#355c68');
      rect(290, -26, 12, 52, '#e6fbff80');
      rect(360, -26, 12, 52, '#e6fbff80');
      rect(274, -42, 144, 8, '#1e6e6c');
      // Red cross badge beside center sign
      rect(225, -38, 32, 32, '#f8fafc');
      rect(227, -36, 28, 28, '#e8f5f5');
      rect(237, -32, 8, 20, '#d9383a');
      rect(231, -26, 20, 8, '#d9383a');
      // LED queue board on right wall section
      rect(448, -42, 140, 28, '#0f242c');
      rect(451, -39, 134, 22, '#08171d');
      textAt('急诊 A024  ▶  1号窗', 518, -24, 10, '#62f5c5');
    },
    drawFloor() {
      // Teal & blue directional guide stripes on terrazzo floor
      ground(292, 92, 58, 280, '#2a8c8942');
      ground(110, 198, 182, 16, '#23827f66');
      ground(350, 198, 178, 16, '#2563eb4d');
      ground(124, 182, 10, 26, '#23827f88');
      ground(482, 182, 10, 26, '#2563eb77');
      // Subtle floor reflections under LED bars
      halo(162, 104, 86, '#dcfaff4a', 0.45);
      halo(346, 118, 110, '#e0fbff4a', 0.5);
      halo(534, 104, 86, '#dcfaff4a', 0.45);
      // Clean hospital potted greenery in corners (no bougainvillea)
      drawMiniPlant(64, 84, '#d9e7ea');
      drawMiniPlant(618, 84, '#d9e7ea');
    },
  });

  const layers: RoomLayer[] = [];

  for (const item of f.interior.furniture) {
    const { id, x, y, w, d, u, v } = footBox(item);
    layers.push({
      y,
      paint: () => {
        if (id === 'hosp_reg') {
          // White & teal triage reception desk with sneeze guard & monitor
          shade(u + w * 0.45, v - 1, w * 0.85, d * 0.36, 0.38);
          box(x, y, w, d, 26, '#edf6f7', '#ffffff', '#94b8bf');
          rect(u + 4, v - 22, w - 8, 8, '#1e847f');
          rect(u + 4, v - 12, w - 8, 2, '#d9383a');
          textAt('挂号 · 分诊台', u + w * 0.5, v - 15, 9, '#f8fafc');
          // Acrylic shield above desk
          rect(u + 8, v - 48, w - 16, 22, '#9ce2ed44');
          rect(u + 8, v - 48, w - 16, 2, '#e2f8fc');
          rect(u + 8, v - 48, 2, 22, '#6ba4b0');
          rect(u + w - 10, v - 48, 2, 22, '#6ba4b0');
          // Triage computer & medical cross card
          drawDisplayMonitor(u + 24, v - 45, 28, 17, '#0c2c34', '#70f5d8');
          rect(u + w - 46, v - 40, 26, 14, '#fef2f2');
          rect(u + w - 35, v - 38, 4, 10, '#d9383a');
          rect(u + w - 38, v - 35, 10, 4, '#d9383a');
        } else if (id === 'hosp_pharm') {
          // Pharmacy pickup window with medicine drawers
          shade(u + w * 0.45, v - 1, w * 0.85, d * 0.36, 0.4);
          box(x, y, w, d, 58, '#e3eff2', '#ffffff', '#8ab0b8');
          rect(u + 4, v - 58, w - 8, 12, '#1e847f');
          textAt('取药窗口 · PHARMACY', u + w * 0.5, v - 49, 9, '#ffffff');
          // Medicine drawer matrix behind glass
          rect(u + 8, v - 44, w - 16, 36, '#cadde2');
          for (let row = 0; row < 3; row++) {
            for (let col = 0; col < 5; col++) {
              const bx = u + 12 + col * Math.floor((w - 24) / 5);
              const by = v - 40 + row * 11;
              const bw = Math.floor((w - 34) / 5);
              rect(bx, by, bw, 9, (row + col) % 2 === 0 ? '#f8fafc' : '#d5eef0');
              rect(bx + 2, by + 3, 6, 3, (row + col) % 3 === 0 ? '#ef4444' : '#22c55e');
            }
          }
          // Glass window strip & pickup tray
          rect(u + 6, v - 45, w - 12, 2, '#64a2af');
          rect(u + w * 0.32, v - 8, w * 0.36, 6, '#336b73');
        } else if (id === 'hosp_bench_1') {
          // Three-seat steel blue hospital waiting bench
          shade(u + w * 0.45, v, w * 0.82, d * 0.34, 0.36);
          rect(u + 10, v - 9, 4, 9, '#475569');
          rect(u + w - 14, v - 9, 4, 9, '#475569');
          rect(u + 8, v - 5, w - 16, 3, '#64748b');
          const seats = 4;
          const sw = Math.floor((w - 14) / seats);
          for (let i = 0; i < seats; i++) {
            const sx = u + 6 + i * sw;
            rect(sx, v - 26, sw - 4, 15, '#1d6fa5');
            rect(sx + 2, v - 24, sw - 8, 5, '#479dd1');
            rect(sx, v - 13, sw - 4, 5, '#0f4e7a');
            rect(sx + sw - 5, v - 19, 3, 9, '#94a3b8');
          }
        } else if (id === 'hosp_room') {
          // Frosted-glass psychological clinic booth + consultation desk
          shade(u + w * 0.45, v - 1, w * 0.85, d * 0.36, 0.4);
          // Back frosted partition (kept slim so label sits cleanly above glass)
          box(x, y - d + 8, w, 6, 42, '#a7d1db', '#edf8fa', '#6999a4');
          rect(u + 10, v - 62, w - 20, 26, '#daf1f7aa');
          rect(u + 10, v - 62, w - 20, 11, '#2a8289');
          textAt('心理疏导诊室', u + w * 0.5, v - 53, 9, '#ffffff');
          // Consultation desk inside booth
          drawDeskWorkstation(x + 8, y - 4, w - 20, d - 18, '#f0e7d8', '#d7cbb5', '#8f826f', 20);
          drawDisplayMonitor(u + 26, v - 42, 26, 15, '#112a36', '#7dd3fc');
          // Warm desk lamp & green chart folder
          rect(u + w - 42, v - 36, 4, 10, '#64748b');
          rect(u + w - 48, v - 41, 16, 6, '#f6cf78');
          halo(u + w - 40, v - 34, 32, '#ffd98555', 0.5);
          rect(u + 68, v - 28, 18, 7, '#bbf7d0');
          // Visitor chair
          rect(u + 46, v - 12, 16, 12, '#3b82f6');
          rect(u + 46, v - 18, 16, 6, '#2563eb');
        } else {
          drawDeskWorkstation(x, y, w, d, '#e2eff2', '#bdd5db', '#648d96', 22);
        }
      },
    });
  }

  drawRoomFurnitureAndActors(f, g, t, layers, {
    multiplyDay: '#fbfefe',
    multiplyNight: '#becbd6',
    extraGlow() {
      halo(162, 10, 120, '#b5f5ff30', 0.5);
      halo(346, 10, 140, '#c6f8ff36', 0.55);
      halo(534, 10, 120, '#b5f5ff30', 0.5);
    },
  });
}
