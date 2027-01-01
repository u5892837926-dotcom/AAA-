import { assemblyStaff } from './roomExtras';
import { assemblyLine, partsBins } from './assemblyDetails';
import { drawStationedPerson } from './stationedPerson';
import { onDuty } from './shiftFigures';
import type { InteriorRenderInput } from '../interiorRenderer';
import {
  beginRoomCanvas,
  box,
  drawBenchSeats,
  drawCeilingLightStrip,
  drawDeskWorkstation,
  drawDisplayMonitor,
  drawMiniPlant,
  drawPendantLamp,
  drawRoomFurnitureAndActors,
  drawRoomRug,
  drawRoomShell,
  drawRoomWindow,
  drawStool,
  drawWoodTopBox,
  footBox,
  ground,
  halo,
  iso,
  m,
  rect,
  shade,
  textAt,
  type RoomLayer,
} from './roomPrimitives';

/** CBD 银行与金融大厅 */
export function renderCbdOfficeRoom(f: InteriorRenderInput, tx: number, ty: number, wet: boolean): void {
  const { g, t, night, sky } = beginRoomCanvas(f, tx, ty, wet);
  drawRoomShell(g, t, {
    floorMaterial: 'stone_tile',
    floorBase: '#dad3c4',
    floorTint: '#e3dcd0cc',
    floorAlt: '#d1c8b680',
    tileStepX: 54,
    tileStepY: 42,
    tileLineColor: '#7d705c2c',
    wallMaterial: 'wood_panel',
    wallBase: '#42352a',
    wallTop: '#2e241b',
    wallTint: '#362f3e88',
    wainscot: '#e6dcc8',
    wainscotLine: '#c9964a',
    sideWallBase: '#4a3d33',
    sideWallTop: '#d4c39e',
    sideWallShade: '#261e18',
    exitMatBorder: '#b48b2d',
    exitMatFill: '#324861',
    sky,
    night,
    wet,
    plaque: {
      u: 128,
      topV: -96,
      w: 204,
      h: 34,
      label: '东桥银行 · 金融大厅',
      bg: '#243a54',
      border: '#edbf68',
      fg: '#fff3cc',
      size: 15,
    },
    drawWall() {
      // Framed skyline windows flanking central plaque
      drawRoomWindow(g, -238, -140, 108, 72, sky, wet, t, { frame: '#3d2f24', sill: '#c9bca4' });
      drawRoomWindow(g, 250, -140, 108, 72, sky, wet, t, { frame: '#3d2f24', sill: '#c9bca4' });
      // Ticker strip positioned cleanly below the central plaque
      rect(6, -54, 244, 18, '#232830');
      textAt('USD/CNY 7.18 ▲  SH 3340 ▲  Q2', 128, -41, 9, '#9be8b4');
      drawCeilingLightStrip(-120, -134, 102, '#fff5dc', '#ffe9a834');
      drawCeilingLightStrip(128, -134, 130, '#fff5dc', '#ffe9a834');
    },
    drawFloor() {
      drawRoomRug(g, -68, 224, 136, 260, '#243a5444', '#a8833e');
      drawMiniPlant(-366, 28, '#a68c64', 48, 56);
      drawMiniPlant(372, 28, '#a68c64', 48, 56);
    },
  });

  const layers: RoomLayer[] = [];
  for (const item of f.interior.furniture) {
    const { id, x, y, w, d, u, v } = footBox(item);
    layers.push({
      y,
      paint: () => {
        if (id === 'cbd_atm_1') {
          const vd = Math.min(d, 34);
          const wy = y - d + vd;
          const [au, av] = iso(x, wy);
          shade(au + w * 0.45, av + 1, w * 0.85, vd * 0.4, 0.44);
          box(x, wy, w, vd, 64, '#1e5070', '#38769b', '#123348');
          rect(au + 6, av - 62, w - 12, 11, '#122b3d');
          textAt('ATM', au + w * 0.5, av - 53, 9, '#ffe29c');
          rect(au + 8, av - 46, w - 16, 20, '#0f2433');
          rect(au + 10, av - 44, w - 20, 16, '#5ca8d1');
          for (let j = 0; j < 3; j++) {
            rect(au + 14, av - 42 + j*5, 12, 3, '#dceffc');
            rect(au + w - 26, av - 42 + j*5, 12, 3, '#dceffc');
          }
          rect(au + 12, av - 20, 24, 9, '#dbd3c5');
          for (let j = 0; j < 8; j++) rect(au + 14 + j%4*5, av - 19 + (j>>2)*4, 4, 3, '#465566');
          rect(au + 12, av - 8, w - 24, 4, '#102436');
          rect(au + w - 22, av - 19, 11, 5, '#4c9e6f');
        } else if (id === 'cbd_counter') {
          const vd = Math.min(d, 38);
          const wy = y - d + vd;
          const [cu, cv] = iso(x, wy);
          // A clerk behind the first pane, separate from the two floor contacts.
          const clerk = cu + 57;
          onDuty(clerk, cv - 86, 'guest');
          rect(clerk + 7, cv - 59, 19, 14, '#324961');
          rect(clerk + 14, cv - 59, 7, 10, '#e9eef2');
          rect(clerk + 17, cv - 56, 2, 8, '#913747');
          drawWoodTopBox(x, wy, w, vd, 29, '#3a3028', '#ebe2d1', '#261e18', '#edbf68');
          rect(cu + 4, cv - 13, w - 8, 2, '#c9964a88');
          for (let i = 0; i < 3; i++) {
            const ww = Math.floor((w - 40) / 3);
            const wx = cu + 14 + i * (ww + 6);
            rect(wx, cv - 56, ww, 26, '#d8e8ec44');
            for (const edge of [wx, wx + ww - 3]) {
              rect(edge, cv - 55, 3, 26, '#63707a');
              rect(edge, cv - 55, 1, 25, '#ffefc3');
            }
            for (let j = 0; j < 9; j++) rect(wx + ww - 10 - j, cv - 53 + 2*j, 5, 2, '#f8ffff55');
            rect(wx + 39, cv - 35, 29, 6, '#756254');
            rect(wx + 41, cv - 35, 25, 3, '#302b30');
            if (i !== 1) {
              rect(wx + 43, cv - 33, 19, 8, '#b9a68a');
              rect(wx + 44, cv - 34, 19, 8, '#fff7df');
              for (let j = 0; j < 3; j++) rect(wx + 47, cv - 33 + j*2, 12-j, 1, '#827770');
              rect(wx + 58, cv - 30, 3, 3, '#ac493f');
            } else {
              rect(wx + 45, cv - 46, 19, 10, '#612b2e');
              textAt('综合窗', wx + 54, cv - 38, 6, '#ffe39a');
            }
            rect(wx, cv - 56, ww, 2, '#eae2d3');
            rect(wx + ww * 0.3, cv - 60, 24, 11, '#243a54');
            textAt(`${i + 1}号`, wx + ww * 0.3 + 12, cv - 51, 8, '#ffe29c');
            drawDisplayMonitor(wx + 12, cv - 44, 24, 13, '#142a3d', '#92d2eb');
          }
        } else if (id === 'cbd_coffee') {
          drawWoodTopBox(x + 8, y - 6, w - 16, Math.min(d - 12, 42), 21, '#5c3318', '#a36b3c', '#381e0e', '#edbf6866');
          rect(u + 24, v - 32, 14, 10, '#2a2626');
          rect(u + 48, v - 28, 9, 7, '#f8f3e6');
          rect(u + 62, v - 28, 9, 7, '#f8f3e6');
          drawStool(u + 6, v - 2, '#5c3c28');
          drawStool(u + w - 6, v - 2, '#5c3c28');
        } else if (id === 'cbd_queue') {
          shade(u + w * 0.45, v, w * 0.85, d * 0.36, 0.42);
          box(x, y, 42, 28, 52, '#283847', '#53687a', '#17212b');
          rect(u + 6, v - 48, 30, 18, '#69b0d1');
          textAt('取号', u + 21, v - 36, 8, '#17212b');
          rect(u + 8, v - 25, 26, 5, '#131d26');
          rect(u + 13, v - 23, 15, 11, '#fff1cc');
          rect(u + 15, v - 20, 11, 2, '#634f43');
          rect(u + 15, v - 16, 6, 1, '#634f43');
          drawBenchSeats(x + 48, y, Math.max(40, w - 48), Math.min(d - 6, 40), '#5a4332', '#362b20', '#8c694a', 2);
        }
      },
    });
  }
  drawRoomFurnitureAndActors(f, g, t, layers, { wet, multiplyDay: '#fff9ef', multiplyNight: '#c2bcc9' });
}

/** 片区派出所 · 接警大厅 */
export function renderPoliceStationRoom(f: InteriorRenderInput, tx: number, ty: number, wet: boolean): void {
  const { g, t, night, sky } = beginRoomCanvas(f, tx, ty, wet);
  drawRoomShell(g, t, {
    floorMaterial: 'stone_tile',
    floorBase: '#cdc8be',
    floorTint: '#d6d1c6cc',
    floorAlt: '#c1bcb180',
    tileStepX: 46,
    tileStepY: 36,
    tileLineColor: '#69625630',
    wallMaterial: 'plaster',
    wallBase: '#e8e2d5',
    wallCrown: '#f0ece1',
    wallTop: '#7f93ad',
    wainscot: '#29446b',
    wainscotLine: '#edbf68',
    sideWallBase: '#c2c8cf',
    sideWallTop: '#e8e2d5',
    sideWallShade: '#5e7087',
    baseboardColor: '#2c3d54',
    exitMatBorder: '#243c61',
    exitMatFill: '#648ec2',
    sky,
    night,
    wet,
    plaque: {
      u: 128,
      topV: -96,
      w: 204,
      h: 34,
      label: '东桥派出所 · 接警',
      bg: '#243f6b',
      border: '#edbf68',
      fg: '#fff7e2',
      size: 15,
    },
    drawWall() {
      drawRoomWindow(g, -222, -138, 92, 68, sky, wet, t, { frame: '#3d3630', sill: '#b8aa98' });
      // Locked files, numbered binders and a community notice strip.
      rect(232, -120, 146, 110, '#334861');
      rect(236, -117, 138, 104, '#8096a3');
      for (let shelf = 0; shelf < 3; shelf++) {
        const y = -114 + shelf * 25;
        rect(241, y, 128, 24, '#21384b');
        for (let i = 0; i < 12; i++) {
          const x = 243 + i * 10;
          const color = ['#c7a276', '#91a8b0', '#ebd19c', '#6e879f'][(i + shelf) % 4];
          rect(x, y + 2, 9, 22, color);
          rect(x + 1, y + 5, 7, 6, '#f1e8d5');
          rect(x + 3, y + 15, 3, 3, '#3d4c5e');
        }
      }
      for (let i = 0; i < 2; i++) {
        const x = 241 + i * 65;
        rect(x, -37, 62, 21, '#516375');
        rect(x + 20, -36, 21, 5, '#ccd8d8');
        rect(x + 27, -30, 6, 3, '#263548');
        rect(x + 13, -113, 4, 71, '#d2ffff30');
      }
      rect(302, -116, 5, 79, '#728796');
      rect(-95, -101, 98, 70, '#263c54');
      rect(-92, -98, 92, 64, '#ecede1');
      textAt('值班公示', -46, -84, 11, '#29446b');
      for (let i = 0; i < 4; i++) {
        rect(-85, -78 + 10 * i, 77, 1, '#adbac5');
        rect(-83, -75 + 10 * i, 14, 4, i === 0 ? '#b04541' : '#48678a');
        rect(-62, -75 + 10 * i, 48 - i * 5, 3, '#77858a');
      }
      // Civic shield emblem & subtle blue/red desk beacon below central plaque
      rect(114, -56, 28, 24, '#243f6b');
      rect(118, -52, 20, 16, '#edbf68');
      rect(123, -48, 10, 8, '#243f6b');
      rect(64, -22, 62, 5, '#b84237');
      rect(130, -22, 62, 5, '#3b6ea5');
      halo(95, -20, 34, '#d9534f30', 0.4);
      halo(161, -20, 34, '#4a89c730', 0.4);
      drawCeilingLightStrip(-130, -134, 102, '#fff9eb', '#ffeec430');
      drawCeilingLightStrip(290, -134, 102, '#fff9eb', '#ffeec430');
    },
    drawFloor() {
      ground(-128, 198, 224, 12, '#243f6b44');
      ground(176, 140, 146, 9, '#edbf68aa');
    },
  });

  const layers: RoomLayer[] = [];
  for (const item of f.interior.furniture) {
    const { id, x, y, w, d, u, v } = footBox(item);
    layers.push({
      y,
      paint: () => {
        if (id === 'pol_desk') {
          const vd = Math.min(d, 38);
          const wy = y - d + vd;
          const [pu, pv] = iso(x, wy);
          drawWoodTopBox(x, wy, w, vd, 30, '#243f6b', '#ebe4d8', '#142645', '#edbf68');
          rect(pu + 8, pv - 21, w - 16, 11, '#f7f3ea');
          textAt('接警值班 · 110', pu + w * 0.5, pv - 12, 9, '#243f6b');
          onDuty(pu + 196, pv - 24, 'desk', f);
          rect(pu + 14, pv - 52, w - 28, 22, '#cce2eb40');
          drawDisplayMonitor(pu + 30, pv - 48, 28, 16, '#10243b', '#93c5fd');
          drawDisplayMonitor(pu + w - 66, pv - 48, 28, 16, '#10243b', '#6ad196');
          rect(pu + w * 0.45, pv - 36, 26, 6, '#f5e8ca');
          rect(pu + w * 0.45 + 6, pv - 38, 14, 3, '#a23928');
          for (const offset of [14, 119, 172, w - 17]) {
            rect(pu + offset, pv - 56, 3, 26, '#62788a');
            rect(pu + offset + 3, pv - 56, 1, 26, '#f1faff');
          }
          rect(pu + 14, pv - 56, w - 28, 2, '#b7d4df');
          // Radio, desk phone, stamp pad and open incident register.
          rect(pu + 70, pv - 48, 10, 17, '#263345');
          rect(pu + 71, pv - 57, 2, 10, '#152230');
          rect(pu + 72, pv - 45, 6, 4, '#76b99b');
          rect(pu + 89, pv - 40, 22, 10, '#43576c');
          rect(pu + 87, pv - 43, 26, 5, '#202938');
          for (let i = 0; i < 3; i++) rect(pu + 94 + i * 5, pv - 36, 3, 4, '#a1b2be');
          rect(pu + 128, pv - 44, 33, 12, '#fff2ce');
          rect(pu + 144, pv - 44, 1, 12, '#baa88c');
          for (let i = 0; i < 3; i++) rect(pu + 130, pv - 42 + i * 3, 11, 1, '#758798');
          rect(pu + 181, pv - 36, 15, 6, '#a23928');
          rect(pu + 185, pv - 42, 6, 7, '#76312b');
        } else if (id === 'pol_board') {
          const vd = Math.min(d, 26);
          const wy = y - d + vd;
          const [bu, bv] = iso(x, wy);
          shade(bu + w * 0.45, bv + 1, w * 0.85, vd * 0.4, 0.4);
          box(x, wy, w, vd, 64, '#5c3c24', '#8b5e3c', '#3b2616');
          rect(bu + 6, bv - 58, w - 12, 46, '#26323e');
          for (let r = 0; r < 2; r++) {
            for (let c = 0; c < 3; c++) {
              rect(bu + 10 + c * 26, bv - 53 + r * 21, 20, 16, (r + c) % 2 ? '#f7e6a8' : '#f5f0e6');
              rect(bu + 12 + c * 26, bv - 51 + r * 21, 14, 3, '#a23928');
              for (let n = 0; n < 3; n++)
                rect(bu + 12 + c * 26, bv - 46 + r * 21 + n * 3, 14 - n * 2, 1, '#6e7380');
            }
          }
        } else if (id === 'pol_cell') {
          drawInquiryRoom(g, x, y, w, d);
        } else if (id === 'pol_bench') {
          drawBenchSeats(x, y, w, d, '#4e5964', '#262b30', '#6d7a87', 3);
          for (let j = 0; j < 3; j++) {
            const sx = u + 6 + j * Math.floor((w - 10) / 3);
            rect(sx, v - 32, 49, 2, '#b0bcc2');
            for (let i = 0; i < 7; i++) rect(sx + 6 + i * 5, v - 26, 2, 6, '#42546a');
            rect(sx + 47, v - 24, 4, 16, '#b7c4cb');
            rect(sx + 43, v - 25, 8, 3, '#dce0dd');
          }
          rect(u + 18, v - 22, 29, 11, '#f7e7c2');
          rect(u + 20, v - 21, 24, 3, '#8a403c');
          rect(u + 20, v - 16, 18, 2, '#738a9e');
        }
      },
    });
  }
  drawRoomFurnitureAndActors(f, g, t, layers, { wet, multiplyDay: '#fcf8ef', multiplyNight: '#b8c0cf' });
}

/** 大学城 · 综合教学连廊 */
export function renderUniversityTownRoom(f: InteriorRenderInput, tx: number, ty: number, wet: boolean): void {
  const { g, t, night, sky } = beginRoomCanvas(f, tx, ty, wet);
  drawRoomShell(g, t, {
    floorMaterial: 'wood',
    floorBase: '#9b744f',
    floorTint: '#6e523a22',
    wallMaterial: 'plaster',
    wallBase: '#ece4d2',
    wallCrown: '#f5efe2',
    wallTop: '#9c927d',
    wainscot: '#5c8272',
    wainscotLine: '#2d5244',
    sideWallBase: '#c7baa2',
    sideWallTop: '#ede4d0',
    sideWallShade: '#696250',
    exitMatBorder: '#2d5244',
    exitMatFill: '#d9b56c',
    sky,
    night,
    wet,
    plaque: {
      u: 128,
      topV: -96,
      w: 204,
      h: 34,
      label: '大学城 · 综合连廊',
      bg: '#2c5347',
      border: '#edbf68',
      fg: '#fff7e2',
      size: 15,
    },
    drawWall() {
      drawRoomWindow(g, -220, -142, 96, 72, sky, wet, t, { frame: '#5a3a26', sill: '#c9b394', curtains: '#52786a' });
      drawRoomWindow(g, 250, -142, 96, 72, sky, wet, t, { frame: '#5a3a26', sill: '#c9b394', curtains: '#52786a' });
      drawPendantLamp(-88, -112, '#366450', '#fff0b8', '#ffca6e55');
      drawPendantLamp(128, -112, '#366450', '#fff0b8', '#ffca6e55');
    },
    drawFloor() {
      drawRoomRug(g, -280, 260, 240, 120, '#36645038', '#422c20');
      drawMiniPlant(-366, 28, '#9a6845', 48, 56);
      drawMiniPlant(372, 28, '#9a6845', 48, 56);
    },
  });

  const layers: RoomLayer[] = [];
  for (const item of f.interior.furniture) {
    const { id, x, y, w, d } = footBox(item);
    layers.push({
      y,
      paint: () => {
        if (id === 'uni_board') {
          const vd = Math.min(d, 26);
          const wy = y - d + vd;
          const [bu, bv] = iso(x, wy);
          shade(bu + w * 0.45, bv + 1, w * 0.85, vd * 0.4, 0.38);
          box(x, wy, w, vd, 64, '#854d27', '#a8673a', '#4a2a14');
          rect(bu + 6, bv - 58, w - 12, 46, '#c89b62');
          rect(bu + 4, bv - 62, w - 8, 3, '#f1bd74');
          rect(bu + 5, bv - 12, w - 10, 3, '#552e21');
          const notes = ['#fef08a', '#dceaf2', '#f2cfd4', '#cce6cd', '#f5dec4'];
          for (let i = 0; i < 9; i++) {
            const px = bu + 11 + i%5 * 31;
            const py = bv - 55 + (i%3) + (i>=5 ? 20 : 0);
            rect(px + 2, py + 2, 26, 16, '#75402288');
            rect(px, py, 26, 16, notes[i%5]);
            rect(px + 3, py + 4, 17, 2, '#485469');
            for (let j = 0; j < 3; j++) rect(px + 3, py + 8 + j*2, 20 - (i+j)%7, 1, '#7f6659');
            rect(px + 12, py - 1, 3, 3, i%2 ? '#982e29' : '#285961');
          }
          rect(bu + w - 48, bv - 55, 37, 39, '#e6ebda');
          rect(bu + w - 46, bv - 53, 33, 13, '#325951');
          textAt('家教', bu + w - 30, bv - 43, 9, '#fff6d0');
          for (let j = 0; j < 4; j++) rect(bu + w - 44, bv - 37 + 3*j, 26 - j*3, 1, '#576356');
          for (let j of [0,1,3,4]) rect(bu + w - 46 + 7*j, bv - 21, 5, 8, '#faf5db');
        } else if (id === 'uni_lib') {
          // Slimmer bookcase so the rich cafe bookshelves show clearly instead of a slab roof
          const vd = Math.min(d, 34);
          const wy = y - d + vd;
          const [lu, lv] = iso(x, wy);
          shade(lu + w * 0.45, lv + 1, w * 0.85, vd * 0.42, 0.44);
          box(x, wy, w, vd, 72, '#5c3318', '#8a522a', '#381e0e');
          if (m.cafe?.naturalWidth) {
            g.drawImage(m.cafe, 1010, 456, 604, 297, lu + 4, lv - 68, w - 8, 64);
          } else {
            const spines = ['#a23928', '#365e7a', '#366450', '#b46f29', '#6d4a6e'];
            for (let r = 0; r < 3; r++) {
              const sy = lv - 14 - r * 20;
              rect(lu + 5, sy, w - 10, 3, '#a86b38');
              for (let bx = lu + 8; bx < lu + w - 12; bx += 8) {
                const bh = 10 + ((Math.floor(bx) + r) % 6);
                rect(bx, sy - bh, 6, bh, spines[(Math.floor(bx) + r * 2) % spines.length]);
              }
            }
          }
          // Stacked books resting on top shelf edge
          for (let j = 0; j < 4; j++) rect(lu + 18 + j * 44, lv - 78, 22, 6, j % 2 ? '#a23928' : '#366450');
        } else if (id === 'uni_desk') {
          // Two neat rows of wooden library reading desks with banker lamps & open books
          for (const rowOff of [d - 34, 0]) {
            const ry = y - rowOff;
            const rd = 28;
            const [du, dv] = iso(x, ry);
            if (rowOff) {
              onDuty(du + 82, dv - 75, 'guest');
              rect(du + 98, dv - 62, 12, 6, '#332937');
              rect(du + 100, dv - 61, 7, 4, '#cbd6cb');
              rect(du + 116, dv - 45, 2, 13, '#e7b451');
            }
            drawDeskWorkstation(x, ry, w, rd, '#c89b6e', '#6e4a2f', '#422c1b', 22);
            for (let k = 0; k < 3; k++) {
              const px = du + 20 + k * 60;
              const py = dv - 34;
              if (k === (rowOff ? 2 : 0)) {
                for (let j = 0; j < 3; j++) {
                  rect(px + j*2, py + 7 - j*5, 24, 5, ['#31496a','#a54a32','#3b6c59'][j]);
                  rect(px + 2 + j*2, py + 8 - j*5, 21, 2, '#edd6ad');
                }
              } else {
                rect(px, py + 1, 31, 12, '#633d32');
                for (const offset of [1,16]) {
                  rect(px + offset, py, 14, 11, '#fff1cf');
                  for (let j = 0; j < 4; j++) rect(px + offset + 2, py + 2 + j*2, 10-j, 1, '#978574');
                }
                rect(px + 16, py + 7, 2, 8, '#b13932');
                rect(px + 34, py, 2, 10, '#243957');
                rect(px + 34, py, 2, 2, '#ffcd56');
              }
              drawStool(du + 32 + k * 60, dv + 8, '#4f463c');
            }
            // Classic green glass banker lamp
            rect(du + 10, dv - 38, 3, 12, '#364e45');
            rect(du + 4, dv - 42, 14, 5, '#427e68');
            halo(du + 11, dv - 34, 30, '#ffe69455', 0.5);
          }
        } else if (id === 'uni_tea') {
          const vd = Math.min(d, 38);
          const wy = y - d + vd;
          const [tu, tv] = iso(x, wy);
          drawWoodTopBox(x, wy, w, vd, 29, '#9e4756', '#f7ece0', '#632934', '#edbf68');
          rect(tu + 8, tv - 22, w - 16, 11, '#f7eee2');
          textAt('校园奶茶', tu + w * 0.5, tv - 13, 9, '#7a2d3a');
          for (let i = 0; i < 4; i++) {
            rect(tu + 22 + i * 32, tv - 40, 11, 11, i % 2 ? '#edbf68' : '#f2c2cc');
            rect(tu + 26 + i * 32, tv - 46, 2, 7, '#362b20');
          }
        }
      },
    });
  }
  drawRoomFurnitureAndActors(f, g, t, layers, { wet, multiplyDay: '#fff8ec', multiplyNight: '#c2bcc9' });
}

/** 工业园 · 装配车间 */
export function renderIndustrialParkRoom(f: InteriorRenderInput, tx: number, ty: number, wet: boolean): void {
  const { g, t, night, sky } = beginRoomCanvas(f, tx, ty, wet);
  drawRoomShell(g, t, {
    floorMaterial: 'concrete',
    floorBase: '#78746c',
    floorTint: '#636058aa',
    wallMaterial: 'brick',
    wallBase: '#5e4b42',
    wallTop: '#3d332f',
    wallTint: '#362f2c66',
    wainscot: '#4a4e52',
    wainscotLine: '#edbf68',
    sideWallBase: '#4c4946',
    sideWallTop: '#a89f92',
    sideWallShade: '#2c2926',
    exitMatBorder: '#362b20',
    exitMatFill: '#c96f32',
    sky,
    night,
    wet,
    plaque: {
      u: 128,
      topV: -96,
      w: 212,
      h: 34,
      label: '东桥制造 · 装配车间',
      bg: '#4d3a2c',
      border: '#edbf68',
      fg: '#ffe8b8',
      size: 15,
    },
    drawWall() {
      drawRoomWindow(g, -230, -138, 114, 48, sky, wet, t, { frame: '#3d3a36', sill: '#998f82' });
      drawRoomWindow(g, 240, -138, 114, 48, sky, wet, t, { frame: '#3d3a36', sill: '#998f82' });
      drawCeilingLightStrip(-130, -130, 128, '#fff2d8', '#ffd89438');
      drawCeilingLightStrip(290, -130, 128, '#fff2d8', '#ffd89438');
    },
    drawFloor() {
      for (let i = 0; i < 20; i++) {
        ground(-288 + i * 26, 174, 14, 9, i % 2 ? '#edbf68' : '#362b20');
      }
    },
  });

  const layers: RoomLayer[] = [];
  for (const item of f.interior.furniture) {
    const { id, x, y, w, d, u, v } = footBox(item);
    layers.push({
      y,
      paint: () => {
        if (id === 'ind_line') {
          assemblyLine(x, y, w, d, t);
        } else if (id === 'ind_crates') {
          shade(u + w * 0.45, v, w * 0.85, d * 0.36, 0.48);
          box(x, y, w * 0.52, d * 0.55, 44, '#9a6536', '#d6a46c', '#694322');
          box(x + w * 0.46, y - 6, w * 0.5, d * 0.5, 56, '#825025', '#c89259', '#573417');
          partsBins(u, v, w);
          for (const dx of [10, 49]) {
            ground(x + w * 0.46 + dx, y - 6 - d * 0.5, 5, d * 0.5, '#64462f', 57);
            ground(x + w * 0.46 + dx, y - 6 - d * 0.5, 2, d * 0.5, '#eec988', 57);
          }
          ground(x + w * 0.46 + 19, y - 43, 23, 18, '#f7eac5', 57);
          for (let i = 0; i < 4; i++) ground(x + w * 0.46 + 22, y - 39 + i * 3, 15, 1, '#5d5951', 58);
        } else if (id === 'ind_punch') {
          shade(u + w * 0.45, v, w * 0.85, d * 0.36, 0.44);
          box(x, y, w, d, 56, '#24415e', '#456f96', '#142638');
          ground(x + 7, y - d + 6, w - 14, d - 14, '#304a62', 57);
          for (let i = 0; i < 8; i++) ground(x + 14 + i * 5, y - d + 13, 2, 27, '#162a3b', 58);
          ground(x + 62, y - 43, 30, 30, '#e5debf', 58);
          for (let i = 0; i < 5; i++) ground(x + 66, y - 39 + i * 4, 19, 2, '#7e7872', 59);
          ground(x + 93, y - 39, 3, 24, '#192634', 59);
          rect(u + 8, v - 50, w - 16, 19, '#102133');
          textAt('招工 / 考勤', u + w * 0.5, v - 37, 9, '#ffe29c');
          rect(u + 16, v - 24, 24, 13, '#d4cdc0');
          rect(u + 20, v - 21, 16, 6, '#52a36e');
          for (let i = 0; i < 3; i++) {
            rect(u + 51 + i * 16, v - 28, 13, 19, '#21303d');
            rect(u + 52 + i * 16, v - 26 + i, 11, 14, '#e1d7b5');
            rect(u + 54 + i * 16, v - 22 + i, 7, 2, '#ae5744');
          }
        }
      },
    });
  }
  drawRoomFurnitureAndActors(f, g, t, layers, { wet, multiplyDay: '#f7f1e6', multiplyNight: '#b4babf' }, assemblyStaff);
}

/** 江岸码头 · 集装箱仓库与鱼塘（半户外） */
export function renderDockSuburbRoom(f: InteriorRenderInput, tx: number, ty: number, wet: boolean): void {
  const { g, t, night, sky } = beginRoomCanvas(f, tx, ty, wet);
  drawRoomShell(g, t, {
    floorMaterial: 'concrete',
    floorBase: '#727c82',
    floorTint: '#626f78aa',
    wallMaterial: 'outdoor',
    wallBase: '#57524c',
    wallTop: '#b59d7a',
    sideWallBase: '#4c5459',
    sideWallTop: '#a89f92',
    sideWallShade: '#2b3033',
    exitMatBorder: '#2b4f69',
    exitMatFill: '#78a8c4',
    sky,
    night,
    wet,
    plaque: {
      u: 128,
      topV: -96,
      w: 204,
      h: 34,
      label: '江岸码头 · 货场',
      bg: '#2c4c63',
      border: '#edbf68',
      fg: '#fff3cc',
      size: 15,
    },
    drawWall() {
      // River strip & harbor gantry cranes behind parapet
      rect(-420, -34, 840, 26, night ? '#122c42' : '#4a7d9c');
      for (const cx of [-220, 260]) {
        rect(cx, -142, 14, 114, '#a64d32');
        rect(cx - 56, -126, 134, 10, '#d9a44c');
        rect(cx + 42, -116, 2, 52, '#d4cdc0');
      }
      for (let bx = -360; bx < 380; bx += 116) {
        rect(bx, -22, 12, 16, '#36322e');
        rect(bx - 2, -25, 16, 4, '#d9a44c');
      }
    },
    drawFloor() {
      ground(154, 142, 9, 200, '#edbf6899');
    },
  });

  const layers: RoomLayer[] = [];
  for (const item of f.interior.furniture) {
    const { id, x, y, w, d, u, v } = footBox(item);
    layers.push({
      y,
      paint: () => {
        if (id === 'dock_crate_1') {
          shade(u + w * 0.45, v, w * 0.85, d * 0.36, 0.52);
          box(x, y, w * 0.56, d, 64, '#2c5882', '#4c7fad', '#1b3a57');
          box(x + w * 0.54, y - 4, w * 0.46, d * 0.9, 58, '#9c3e32', '#c45b4a', '#63251d');
          for (let cx = u + 8; cx < u + w * 0.52; cx += 14) rect(cx, v - 60, 3, 56, '#1f4263');
          for (let cx = u + w * 0.58; cx < u + w - 8; cx += 14) rect(cx, v - 56, 3, 52, '#7d2f25');
          // Tie-downs follow the lid in ground space, then fold over the front.
          for (const offset of [10, w * .46, w * .66, w - 13]) {
            const blue = offset < w * .54;
            const height = blue ? 64 : 58;
            const front = blue ? y : y - 4;
            const depth = blue ? d : d * .9;
            const [px, py] = iso(x + offset, front);
            ground(x + offset, front - depth, 5, depth, '#e2b963', height + 1);
            rect(px, py - height, 5, height - 2, '#a47839');
            rect(px + 1, py - height, 2, height - 3, '#f0c780');
            rect(px - 2, py - 17, 9, 7, '#252f39');
            rect(px, py - 16, 5, 3, '#b4babc');
          }
          rect(u + w - 58, v - 46, 25, 18, '#e4ddbd');
          for (let i = 0; i < 8; i++) rect(u + w - 55 + i*2, v - 43, 1 + (i%3===0 ? 1 : 0), 8, '#474748');
          rect(u + w - 55, v - 33, 13, 2, '#a34430');
          textAt('DOCK-04', u + w * 0.28, v - 28, 10, '#f0e9db');
        } else if (id === 'dock_wh') {
          shade(u + w * 0.45, v, w * 0.85, d * 0.36, 0.46);
          box(x, y, w, d, 52, '#4f463e', '#78685a', '#302a24');
          rect(u + 6, v - 50, w - 12, 12, '#2b241e');
          textAt('夜间调度台', u + w * 0.5, v - 41, 9, '#edbf68');
          rect(u + 18, v - 32, w - 36, 18, '#ffe29c44');
          for (let j = 0; j < 5; j++) ground(x + 6, y - 8 - j*11, w - 12, 2, '#514537', 53);
          for (const post of [46, w-49]) rect(u + post, v - 34, 4, 22, '#332e2b');
          rect(u + 12, v - 15, w - 24, 4, '#c9a06e');
          for (let i = 0; i < 3; i++) rect(u + 25 + i*39, v - 28, 11, 12, '#f6e3b8');
          // The manifest stays on the sill while the loader walks the quay.
          rect(u + w - 38, v - 47, 23, 8, '#d48b32');
          rect(u + w - 40, v - 40, 32, 4, '#ffc656');
          rect(u + w - 34, v - 16, 16, 5, '#ffaf44');
          rect(u + w - 21, v - 15, 14, 12, '#e7dbba');
          rect(u + w - 18, v - 13, 8, 2, '#695644');
          halo(u + w * 0.5, v - 48, 56, '#ffcf7338', 0.5);
        } else if (id === 'dock_pond') {
          box(x, y, w, d, 5, '#5e564c', '#a39988', '#3d3730');
          ground(x + 6, y - d + 6, w - 12, d - 12, night ? '#113b52' : '#2e6e8a', 6);
          for (let i = 0; i < 16; i++) {
            const rx = x + 14 + ((i * 31 + Math.floor(t * 16)) % Math.max(24, w - 36));
            const ry = y - 12 - ((i * 19) % Math.max(24, d - 24));
            ground(rx, ry, 16, 2, '#d4eef799', 7);
          }
          // Wet landing, reflected light and mooring gear inside the pond footprint.
          for (let j = 0; j < 7; j++) {
            const sy = y - d + 6 + j * (d - 12) / 7;
            ground(x + 5, sy, 32, (d - 12) / 7, '#453a35', 8);
            ground(x + 6, sy, 30, (d - 12) / 7 - 2, j%2 ? '#81654d' : '#977859', 9);
            ground(x + 9, sy + 2, 13 + j%3*5, 2, '#e5dbc088', 10);
            ground(x + 32, sy + 6, 2, 2, '#47362c', 10);
            ground(x + 37, sy, 8 + j%3*6, 6, '#12364888', 8);
          }
          for (const offset of [d * .3, d * .73]) {
            const [px, py] = iso(x + 39, y - offset);
            g.save();
            for (const [radius, color] of [[11,'#192633'],[9,'#445361'],[6,'#122535']] as const) {
              g.beginPath();
              g.ellipse(px, py - 6, radius, radius*.8, 0, 0, Math.PI*2);
              g.strokeStyle = color;
              g.lineWidth = 3;
              g.stroke();
            }
            g.restore();
            rect(px - 20, py - 22, 7, 14, '#372e29');
            rect(px - 23, py - 23, 13, 4, '#b8a180');
            for (let i = 0; i < 5; i++) rect(px - 21 + i*4, py - 17 + i, 6, 3, i%2 ? '#bc8e53' : '#f2cd89');
            rect(px + 11, py + 1, 15, 2, '#acded5');
            rect(px + 15, py + 5, 6, 1, '#94ceda');
          }
          rect(u + 12, v - 18, 14, 14, '#3675a6');
          rect(u + 28, v - 30, 2, 26, '#c98842');
        }
      },
    });
  }
  drawRoomFurnitureAndActors(f, g, t, layers, { wet, multiplyDay: '#f7f2e8', multiplyNight: '#a4b2c4' },
    { sprite: 'commuter_teal', x: 56, y: 48, facing: 'left' });
}

/** 商业街 · 潮牌精品百货馆 */
export function renderCommercialStreetRoom(f: InteriorRenderInput, tx: number, ty: number, wet: boolean): void {
  const { g, t, night, sky } = beginRoomCanvas(f, tx, ty, wet);
  drawRoomShell(g, t, {
    floorMaterial: 'wood',
    floorBase: '#996f4b',
    floorTint: '#593d2c28',
    wallMaterial: 'brick',
    wallBase: '#8f6b5c',
    wallTop: '#5c4138',
    wallTint: '#f0dfd088',
    wainscot: '#4e352b',
    wainscotLine: '#edbf68',
    sideWallBase: '#6e5042',
    sideWallTop: '#d9c2a4',
    sideWallShade: '#3d2a22',
    exitMatBorder: '#6e3830',
    exitMatFill: '#b85a4c',
    sky,
    night,
    wet,
    plaque: {
      u: 128,
      topV: -96,
      w: 204,
      h: 34,
      label: '东桥百货 · 精品馆',
      bg: '#7d343e',
      border: '#edbf68',
      fg: '#fff0c8',
      size: 15,
    },
    drawWall() {
      drawRoomWindow(g, -226, -142, 96, 72, sky, wet, t, { frame: '#4a3225', sill: '#c9b394', awning: '#a23928' });
      drawPendantLamp(-90, -110, '#8c4338', '#ffeeb8', '#ffca6e55');
      drawPendantLamp(128, -110, '#8c4338', '#ffeeb8', '#ffca6e55');
      drawPendantLamp(310, -110, '#366450', '#ffeeb8', '#ffca6e55');
    },
    drawFloor() {
      drawRoomRug(g, -138, 224, 276, 130, '#8c3c3e30', '#5e2c26');
      drawMiniPlant(-366, 28, '#9a6845', 48, 56);
    },
  });

  const layers: RoomLayer[] = [];
  for (const item of f.interior.furniture) {
    const { id, x, y, w, d } = footBox(item);
    layers.push({
      y,
      paint: () => {
        if (id === 'cm_show') {
          const vd = Math.min(d, 34);
          const wy = y - d + vd;
          const [su, sv] = iso(x, wy);
          shade(su + w * 0.45, sv + 1, w * 0.85, vd * 0.42, 0.45);
          box(x, wy, w, vd, 64, '#59333c', '#d6a460', '#331c22');
          rect(su + 6, sv - 58, w - 12, 46, '#e6f0ed38');
          for (let row = 0; row < 2; row++) {
            const sy = sv - 18 - row * 21;
            rect(su + 8, sy, w - 16, 2, '#edbf68');
            for (let k = 0; k < 5; k++) {
              const px = su + 16 + k * 36;
              const tint = ['#d38953', '#78b6b3', '#eba0a5', '#92a3c7', '#d5b762'][k];
              rect(px - 2, sy - 2, 26, 2, '#392739');
              if (row) {
                // Unboxed animal figures next to their illustrated cartons.
                rect(px, sy - 16, 10, 15, tint);
                rect(px + 2, sy - 14, 6, 6, '#fff2cf');
                rect(px + 2, sy - 6, 5, 2, '#58364a');
                rect(px + 14, sy - 9, 9, 8, tint);
                rect(px + 12, sy - 14, 13, 9, '#fce4b7');
                for (const dx of [13, 21]) {
                  rect(px + dx, sy - 16 - k%2*3, 3, 5, tint);
                  rect(px + dx + 1, sy - 11, 2, 2, '#392837');
                }
              } else {
                rect(px + 5, sy - 17, 11, 7, '#392631');
                rect(px + 7, sy - 15, 7, 5, '#705056');
                rect(px, sy - 12, 21, 11, tint);
                rect(px, sy - 11, 21, 2, '#ffe7bb');
                rect(px + 8, sy - 9, 5, 4, '#784836');
              }
              rect(px + 10, sy, 12, 4, '#fff0c8');
              rect(px + 12, sy + 1, 6, 1, '#735346');
            }
            for (let i = 0; i < 10; i++) rect(su + w - 13 - i, sy - 18 + i*2, 4, 2, '#fffbea55');
          }
          halo(su + w * 0.5, sv - 36, 68, '#ffca7836', 0.5);
        } else if (id === 'cm_gym') {
          const vd = Math.min(d, 56);
          const wy = y - d + vd;
          const [gu, gv] = iso(x, wy);
          shade(gu + w * 0.45, gv, w * 0.85, vd * 0.36, 0.45);
          box(x, wy, w, vd, 18, '#363b40', '#4f565c', '#222629');
          rect(gu + 2, gv - 18, w - 4, 2, '#5cb57f');
          for (const txOff of [18, 76]) {
            rect(gu + txOff, gv - 46, 32, 7, '#222629');
            rect(gu + txOff + 4, gv - 42, 24, 16, '#4c9e6f');
            rect(gu + txOff + 2, gv - 26, 28, 10, '#444b52');
          }
          rect(gu + 132, gv - 48, 44, 3, '#d4cdc0');
          rect(gu + 130, gv - 54, 7, 17, '#26292e');
          rect(gu + 172, gv - 54, 7, 17, '#26292e');
          rect(gu + 18, gv - 20, 44, 8, '#366450');
        } else if (id === 'cm_tea') {
          const vd = Math.min(d, 38);
          const wy = y - d + vd;
          const [tu, tv] = iso(x, wy);
          drawWoodTopBox(x, wy, w, vd, 29, '#8c3b48', '#f5e8d6', '#54222a', '#edbf68');
          textAt('生椰拿铁', tu + w * 0.5, tv - 12, 9, '#fff0c8');
          rect(tu + 39, tv - 46, 9, 14, '#fac89a');
          rect(tu + 38, tv - 47, 11, 3, '#fff4dc');
          rect(tu + 42, tv - 54, 2, 7, '#482f33');
          for (let i = 0; i < 3; i++) {
            const cx = tu + 59 + i*17;
            rect(cx, tv - 40, 10, 11, i % 2 ? '#5ca89a' : '#edbf68');
            rect(cx - 1, tv - 41, 12, 2, '#fff1de');
            rect(cx + 2, tv - 36, 6, 3, '#fff7ca');
            rect(cx + 3, tv - 46, 2, 5, '#7c393e');
          }
          const bag = tu + w - 35;
          rect(bag + 6, tv - 60, 13, 11, '#7d5435');
          rect(bag + 8, tv - 58, 9, 8, '#f8e2ba');
          rect(bag, tv - 52, 25, 22, '#ad6647');
          rect(bag, tv - 51, 21, 21, '#eabe85');
          rect(bag + 5, tv - 46, 11, 9, '#88394a');
          rect(bag + 9, tv - 44, 3, 5, '#ffe7b6');
        }
      },
    });
  }
  drawRoomFurnitureAndActors(f, g, t, layers, { wet, multiplyDay: '#fcf6ec', multiplyNight: '#c2b6b8' },
    { sprite: 'office_lady', x: 80, y: 78, facing: 'left' });
}

/** 技能培训中心 · 阶梯教室 */
export function renderTrainingCenterRoom(f: InteriorRenderInput, tx: number, ty: number, wet: boolean): void {
  const { g, t, night, sky } = beginRoomCanvas(f, tx, ty, wet);
  drawRoomShell(g, t, {
    floorMaterial: 'wood',
    floorBase: '#a6825b',
    floorTint: '#785a3a18',
    wallMaterial: 'plaster',
    wallBase: '#ece4d4',
    wallCrown: '#f5efe2',
    wallTop: '#9c927d',
    wainscot: '#6c8594',
    wainscotLine: '#385161',
    sideWallBase: '#c9bfad',
    sideWallTop: '#ede4d0',
    sideWallShade: '#696254',
    exitMatBorder: '#2c4866',
    exitMatFill: '#8bb0cf',
    sky,
    night,
    wet,
    plaque: {
      u: 128,
      topV: -96,
      w: 224,
      h: 34,
      label: '东桥技能培训 · 教室',
      bg: '#2c4d69',
      border: '#edbf68',
      fg: '#fff7e2',
      size: 15,
    },
    drawWall() {
      // Paper posters on wide open right wall cleanly below the top-right clock (v < -65)
      for (const [px, col, label] of [
        [272, '#2d5c78', '编程'],
        [344, '#b8682e', '财务'],
      ] as const) {
        rect(px, -58, 62, 42, col);
        rect(px + 4, -54, 54, 34, '#f7f1e2');
        textAt(label, px + 31, -33, 12, col);
      }
      drawCeilingLightStrip(-130, -134, 128, '#fff7e0', '#ffe9aa36');
      drawCeilingLightStrip(220, -134, 128, '#fff7e0', '#ffe9aa36');
    },
  });

  const layers: RoomLayer[] = [];
  for (const item of f.interior.furniture) {
    const { id, x, y, w, d } = footBox(item);
    layers.push({
      y,
      paint: () => {
        if (id === 'tr_board') {
          const vd = Math.min(d, 26);
          const wy = y - d + vd;
          const [bu, bv] = iso(x, wy);
          shade(bu + w * 0.45, bv + 1, w * 0.85, vd * 0.4, 0.42);
          box(x, wy, w, vd, 74, '#734a2e', '#9c6a44', '#472c1a');
          rect(bu + 10, bv - 67, w * 0.56, 52, '#2d5742');
          // Chalk lesson, wiped patches, and a shallow ledge.
          for (let i = 0; i < 6; i++) rect(bu + 32 + i*13, bv - 51 + (i%3)*4, 45, 5, '#deeacf13');
          textAt('练习   收入 − 成本 = 利润', bu + 95, bv - 49, 11, '#fff4cb');
          rect(bu + 24, bv - 45, 144, 1, '#d0e6c8');
          textAt('① 记录   ② 比较   ③ 复盘', bu + 96, bv - 29, 10, '#dbeed4');
          rect(bu + 184, bv - 60, 1, 33, '#cee7da');
          rect(bu + 184, bv - 27, 66, 1, '#cee7da');
          for (let i = 0; i < 5; i++) {
            const h = [8,16,11,21,27][i];
            rect(bu + 190 + 12*i, bv - 27 - h, 7, h, i === 4 ? '#f6d183' : '#98caba');
          }
          rect(bu + 9, bv - 16, w*.56, 4, '#bb9460');
          rect(bu + 23, bv - 22, 24, 6, '#323935');
          rect(bu + 24, bv - 23, 22, 4, '#c17c48');
          rect(bu + 57, bv - 18, 11, 2, '#fff5da');
          rect(bu + 73, bv - 18, 6, 2, '#ffe0a0');
          rect(bu + w * 0.62, bv - 67, w * 0.33, 50, '#f5efe2');
          textAt('11项核心技能', bu + w * 0.785, bv - 38, 12, '#2c4d69');
        } else if (id === 'tr_desks_l' || id === 'tr_desks_r') {
          // Two neat rows of wooden classroom desks with monitors / debate books & stools
          for (const rowOff of [d - 34, 0]) {
            const ry = y - rowOff;
            const rd = 30;
            const [du, dv] = iso(x, ry);
            const reading = id === 'tr_desks_r';
            if (reading && rowOff) {
              // The desk and open workbook occlude the seated student's legs.
              drawStationedPerson(g, f, t, du + 101, dv - 7, 'trainee');
            }
            drawDeskWorkstation(x, ry, w, rd, '#c89b6e', '#5e432e', '#3a291c', 22);
            for (let i = 0; i < 3; i++) {
              const dx = du + 20 + i * 68;
              if (id === 'tr_desks_l') {
                drawDisplayMonitor(dx, dv - 42, 34, 17, '#122638', '#7ac4e8');
                for (let j = 0; j < 4; j++) {
                  const h = 3 + (j*2 + i + rowOff)%7;
                  rect(dx + 19 + j*3, dv - 28 - h, 2, h, '#e1c87d');
                }
                rect(dx + 35, dv - 33, 10, 1, '#282c32');
                rect(dx + 44, dv - 33, 1, 7, '#282c32');
                rect(dx + 42, dv - 27, 5, 6, '#47525a');
                rect(dx + 43, dv - 26, 2, 2, '#abbac0');
                rect(dx + 3, dv - 23, 31, 6, '#272937');
                for (let j = 0; j < 9; j++) rect(dx + 5 + j*3, dv - 22, 2, 2, '#c8c5b6');
                rect(dx + 13, dv - 19, 12, 1, '#afbaca');
              } else {
                rect(dx + 10, dv - 36, 4, 12, '#7a7266');
                rect(dx + 6, dv - 41, 12, 6, '#edbf68');
                rect(dx + 21, dv - 34, 24, 13, '#875843');
                rect(dx + 22, dv - 36, 21, 13, '#fff3d5');
                rect(dx + 23, dv - 34, 16, 2, i%2 ? '#804339' : '#466579');
                for (let j = 0; j < 3; j++) rect(dx + 24, dv - 31 + j*3, 14-j*2, 1, '#94816e');
                rect(dx + 45, dv - 32, 2, 10, '#294764');
                halo(dx + 12, dv - 32, 26, '#ffe69444', 0.45);
              }
              drawStool(dx + 18, dv + 9, '#365878', '#2c2926');
              for (const leg of [8,26]) rect(dx + leg, dv - 7, 2, 13, '#43362b');
              rect(dx + 7, dv - 9, 22, 7, '#3d5267');
              rect(dx + 9, dv - 8, 18, 2, '#80989d');
            }
          }
        }
      },
    });
  }
  drawRoomFurnitureAndActors(f, g, t, layers, { wet, multiplyDay: '#fff8ec', multiplyNight: '#bcc0c9' });
}

// Local actor coordinates. The boom mic follows the direction of travel.
function studioHeadset(g: CanvasRenderingContext2D, facing: string) {
  if (facing === 'left') g.scale(-1, 1);
  g.fillStyle = '#222532';
  g.fillRect(-4, -42, 3, 13);
  g.fillRect(-5, -34, 6, 7);
  g.fillRect(-1, -29, 9, 1);
  g.fillRect(7, -30, 3, 2);
  g.fillStyle = '#8495a2';
  g.fillRect(-3, -41, 1, 8);
  g.fillRect(-4, -33, 4, 5);
  g.fillStyle = '#e7b451';
  g.fillRect(-3, -32, 2, 2);
}

/** 市中心广场 · 城市演播大厅 */
export function renderCityPlazaRoom(f: InteriorRenderInput, tx: number, ty: number, wet: boolean): void {
  const { g, t, night, sky } = beginRoomCanvas(f, tx, ty, wet);
  drawRoomShell(g, t, {
    floorMaterial: 'wood',
    floorBase: '#694a36',
    floorTint: '#2b263038',
    wallMaterial: 'wood_panel',
    wallBase: '#3a302d',
    wallTop: '#241e1d',
    wallTint: '#2b293888',
    wainscot: '#332d3b',
    wainscotLine: '#d6a460',
    sideWallBase: '#362d2c',
    sideWallTop: '#a89278',
    sideWallShade: '#1d181a',
    exitMatBorder: '#6e5238',
    exitMatFill: '#b58454',
    sky,
    night,
    wet,
    plaque: {
      u: 128,
      topV: -96,
      w: 224,
      h: 34,
      label: '市中心广场 · 演播大厅',
      bg: '#2d324d',
      border: '#edbf68',
      fg: '#fff3cc',
      size: 15,
    },
    drawWall() {
      // Lighting truss & warm studio spotlights
      rect(-300, -150, 600, 3, '#403942');
      for (let i = 0; i < 30; i++) {
        for (let j = 0; j < 5; j++) rect(-300 + i*20 + j*4, -147 + (i%2 ? 4-j : j)*2, 5, 3, '#685e60');
      }
      rect(-300, -138, 600, 6, '#3d3936');
      for (const sx of [-190, -40, 120, 260]) {
        rect(sx - 7, -132, 14, 11, '#222024');
        rect(sx - 4, -121, 8, 4, '#ffe49e');
        halo(sx, -110, 64, '#ffcf7338', 0.45);
      }
      drawPendantLamp(128, -116, '#3d3242', '#fff0be', '#ffca6e44');
    },
    drawFloor() {
      drawRoomRug(g, -220, 232, 440, 146, '#2d324d33', '#52382b');
    },
  });

  const layers: RoomLayer[] = [];
  for (const item of f.interior.furniture) {
    const { id, x, y, w, d, u, v } = footBox(item);
    layers.push({
      y,
      paint: () => {
        if (id === 'cp_stage') {
          shade(u + w * 0.45, v, w * 0.85, d * 0.36, 0.52);
          box(x, y, w, d, 16, '#4a352c', '#5e4236', '#2b1e1a');
          rect(u + 2, v - 16, w - 4, 3, '#edbf68');
          // Broadcast backdrop LED screen flush near back edge
          box(x + 28, y - d + 12, w - 56, 8, 58, '#1e222e', '#2d3242', '#10121a', 16);
          const [lu, lv] = iso(x + 28, y - d + 12);
          rect(lu + 8, lv - 68, w - 72, 46, '#1b2c40');
          rect(lu + 18, lv - 60, 52, 16, '#a23928');
          textAt('LIVE ●', lu + 44, lv - 48, 10, '#fff7e2');
          textAt('东桥都市频道', lu + (w - 56) * 0.5 + 16, lv - 39, 13, '#ffe4a8');
          // The operator walks beside the deck. The audio rack stays on stage.
          for (const edge of [lu - 20, lu + w - 52]) {
            rect(edge, lv - 70, 11, 51, '#242333');
            for (let i = 0; i < 6; i++) rect(edge + 3, lv - 67 + i*8, 5, 4, i%2 ? '#cc915e' : '#ffdfa2');
          }
          const rack = u + w - 95;
          rect(rack - 6, v - 37, 52, 21, '#1a1b2c');
          for (let i = 0; i < 7; i++) {
            const px = rack - 2 + i*7;
            rect(px, v - 34, 4, 3, i%3 ? '#79c5aa' : '#f3a355');
            rect(px + 1, v - 29, 2, 11, '#636079');
            rect(px, v - 27 + i%3*3, 5, 3, '#d4d0bf');
          }
          // Anchor desk + laptop + mic stand on stage deck
          drawWoodTopBox(x + w * 0.34, y - 10, w * 0.32, 22, 14, '#30293d', '#ebe2d1', '#1a1521', '#edbf68');
          const [du, dv] = iso(x + w * 0.34, y - 10);
          rect(du + w * 0.11, dv - 23, 24, 9, '#2a303c');
          rect(du + 9, dv - 25, 26, 12, '#f5e8d1');
          for (let i = 0; i < 4; i++) rect(du + 11, dv - 23 + i*2, 20-i, 1, '#79574f');
          rect(du + 88, dv - 33, 2, 17, '#191c29');
          rect(du + 85, dv - 38, 8, 10, '#343448');
          rect(du + 86, dv - 36, 6, 2, '#bab6b8');
          rect(du + 82, dv - 17, 14, 3, '#252838');
          const prompt = u + 28;
          rect(prompt + 15, v - 34, 4, 17, '#777682');
          rect(prompt + 6, v - 19, 22, 3, '#252433');
          rect(prompt, v - 51, 36, 22, '#151927');
          rect(prompt + 3, v - 48, 30, 16, '#273750');
          for (let j = 0; j < 4; j++) rect(prompt + 6, v - 46 + 4*j, 22-j, 2, j===1 ? '#ffcd77' : '#abc9cf');
          rect(prompt + 15, v - 54, 6, 3, '#ff6348');
          drawMiniPlant(u + w - 26, v - 12, '#6e4e38', 36, 40);
          halo(u + w * 0.5, v - 36, 128, '#ffe29c33', 0.52);
        } else if (id === 'cp_fount') {
          box(x, y, w, d, 8, '#756f66', '#c9c1b0', '#4a453e');
          ground(x + 6, y - d + 6, w - 12, d - 12, '#3c7a96', 9);
          for (let r = 0; r < 3; r++) {
            ground(x + 20 + r * 14, y - d + 16 + r * 8, w - 40 - r * 28, d - 32 - r * 16, '#8ac4d844', 10);
          }
          const jet = 15 + Math.sin(t * 6) * 5;
          rect(u + w * 0.5 - 3, v - 14 - jet, 6, jet + 4, '#d9eef5');
          halo(u + w * 0.5, v - 20, 48, '#a8e0f03c', 0.48);
        } else if (id === 'cp_booth') {
          const vd = Math.min(d, 38);
          const wy = y - d + vd;
          const [bu, bv] = iso(x, wy);
          drawWoodTopBox(x, wy, w, vd, 29, '#734627', '#ebe0cd', '#422715', '#edbf68');
          textAt('快闪咖啡', bu + w * 0.5, bv - 14, 9, '#fff0be');
          rect(bu + 18, bv - 43, 18, 14, '#c7bfb0');
          rect(bu + 52, bv - 38, 11, 9, '#f5efe2');
          rect(bu + 68, bv - 38, 11, 9, '#edbf68');
        }
      },
    });
  }
  drawRoomFurnitureAndActors(f, g, t, layers, { wet, multiplyDay: '#f5ede0', multiplyNight: '#bab6c4' },
    { sprite: 'commuter_teal', x: 78, y: 40, facing: 'left', accessory: studioHeadset });
}

/** Cutaway with a closed door on the original solid footprint. */
function drawInquiryRoom(g: CanvasRenderingContext2D, x: number, y: number, w: number, d: number) {
  const [u, v] = iso(x, y);
  const [back, base] = iso(x, y - d);
  const navy = '#243f6b', steel = '#57758a', white = '#f5f4eb', trim = '#b0c3c9';
  ground(x, y - d, w, d, '#8896a04a');
  rect(back, base - 71, w, 71, '#e7ece9');
  rect(back, base - 71, w, 3, steel);
  rect(back, base - 28, w, 28, '#56799c');
  rect(back, base - 29, w, 3, navy);
  rect(back, base - 4, w, 4, '#354960');
  rect(back + 29, base - 63, 86, 5, trim);
  rect(back + 31, base - 62, 82, 3, '#fffbe1');

  // Framed procedure sheet and a small clock under the wall light.
  rect(back + 13, base - 54, 25, 35, navy);
  rect(back + 15, base - 52, 21, 31, white);
  rect(back + 18, base - 49, 15, 3, '#a84837');
  for (let row = 0; row < 5; row++) rect(back + 18, base - 43 + row * 4, row === 4 ? 8 : 15, 1, steel);
  rect(back + w - 36, base - 50, 18, 18, navy);
  rect(back + w - 34, base - 48, 14, 14, white);
  rect(back + w - 28, base - 46, 2, 6, navy);
  rect(back + w - 28, base - 42, 6, 2, navy);

  // Side panes follow the existing room projection.
  for (const offset of [0, w]) {
    g.save();
    g.translate(back + offset, base);
    g.transform((u - back) / (v - base), 1, 0, 1, 0, 0);
    rect(0, -71, v - base, 71, '#9dc6d36b');
    rect(0, -43, v - base, 16, '#eefaf8a3');
    rect(0, -71, v - base, 3, steel);
    rect(0, -13, v - base, 13, navy);
    rect(0, -12, v - base, 2, trim);
    g.restore();
    rect(back + (offset ? w - 3 : 0), base - 71, 3, 71, steel);
  }

  function chair(cx: number, cy: number, side: number) {
    const [a, b] = iso(cx, cy);
    for (const dx of [1, 18]) {
      rect(a + dx, b - 14, 3, 14, steel);
      rect(a + dx, b - 2, 3, 2, navy);
    }
    box(cx, cy, 22, 19, 4, navy, '#7794b1', steel, 11);
    const edge = side < 0 ? a : a + 18;
    rect(edge, b - 33, 4, 20, navy);
    rect(edge - 6, b - 34, 11, 17, '#416289');
    rect(edge - 5, b - 34, 9, 2, trim);
  }
  chair(x + 22, y - 71, -1);
  chair(x + 106, y - 71, 1);
  drawWoodTopBox(x + 49, y - 44, 47, 50, 26, '#926646', '#dfb582', '#714831', '#ffdaa1');
  const [a, b] = iso(x + 49, y - 44);
  rect(a + 9, b - 46, 21, 16, navy);
  rect(a + 11, b - 45, 17, 14, white);
  for (let k = 0; k < 4; k++) rect(a + 13, b - 42 + k * 3, k === 3 ? 6 : 12, 1, steel);
  rect(a + 32, b - 43, 2, 13, navy);
  rect(a - 5, b - 53, 13, 4, navy);
  rect(a, b - 72, 3, 20, steel);
  rect(a, b - 73, 16, 3, navy);
  rect(a + 9, b - 71, 13, 5, steel);
  rect(a + 10, b - 66, 11, 2, '#fff8c3');
  halo(a + 15, b - 51, 23, '#ffe39977', 0.65);

  const door = u + w - 50;
  rect(u, v - 71, w, 71, '#9cd0da26');
  rect(u, v - 43, w, 16, '#e4f5f680');
  rect(u, v - 25, w, 2, '#efffffad');
  rect(u, v - 13, w, 13, navy);
  rect(u, v - 12, w, 2, trim);
  for (const post of [u, door, u + w - 4]) {
    rect(post, v - 71, 4, 71, steel);
    rect(post, v - 71, 1, 71, white);
  }
  rect(u, v - 72, w, 3, steel);
  rect(u, v - 72, w, 1, trim);
  for (const dx of [12, 22, w - 22]) {
    for (let k = 0; k < 7; k++) rect(u + dx - k, v - 65 + k * 2, 2, 3, '#ffffff55');
  }
  rect(door + 4, v - 68, 42, 66, '#b8dbe555');
  rect(door + 8, v - 41, 4, 18, navy);
  rect(door + 9, v - 40, 2, 15, white);
  rect(door - 3, v - 87, 54, 17, white);
  rect(door - 2, v - 86, 52, 15, navy);
  textAt('询问室', door + 24, v - 75, 11, white);
}
