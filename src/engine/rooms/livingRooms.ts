import { drawStationedPerson } from './stationedPerson';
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
  stamp,
  textAt,
  type RoomLayer,
} from './roomPrimitives';

// Draw in the same 43-unit actor space as the worker, including its fade.
function sorterHelmet(g: CanvasRenderingContext2D, facing: string) {
  const brim = facing === 'left' ? -11 : -8;
  g.fillStyle = '#633e2a';
  g.fillRect(-8, -41, 16, 6);
  g.fillRect(brim, -37, 19, 3);
  g.fillStyle = '#e99530';
  g.fillRect(-7, -42, 14, 6);
  g.fillRect(-5, -43, 10, 2);
  g.fillStyle = '#ffcf5c';
  g.fillRect(brim, -37, 19, 2);
  g.fillRect(-5, -42, 5, 2);
}

/** 霓虹会所 · VIP 走廊 */
export function renderClubRoom(f: InteriorRenderInput, tx: number, ty: number, wet: boolean): void {
  const { g, t, night, sky } = beginRoomCanvas(f, tx, ty, wet);
  drawRoomShell(g, t, {
    floorMaterial: 'wood',
    floorBase: '#452b2a',
    floorTint: '#2b14284a',
    wallMaterial: 'wood_panel',
    wallBase: '#331c2e',
    wallTop: '#1f101d',
    wallTint: '#2e123388',
    wainscot: '#421a2d',
    wainscotLine: '#d6a460',
    sideWallBase: '#2b1726',
    sideWallTop: '#6b4752',
    sideWallShade: '#1a0e17',
    exitMatBorder: '#a67b32',
    exitMatFill: '#7d2838',
    sky,
    night,
    wet,
    plaque: {
      u: 128,
      topV: -96,
      w: 204,
      h: 34,
      label: '霓虹会所 · VIP 走廊',
      bg: '#4d2042',
      border: '#edbf68',
      fg: '#fff0c8',
      size: 15,
    },
    drawWall() {
      rect(-380, -64, 760, 3, '#c97888');
      for (const [px, label, light] of [[-141, '翡翠', '#f1bc75'], [302, '黑金', '#a3dbed']] as const) {
        rect(px - 68, -72, 136, 8, light + '30');
        rect(px - 68, -69, 136, 2, light);
        rect(px - 36, -53, 72, 27, '#ce995b');
        rect(px - 34, -51, 68, 23, '#321e34');
        textAt(label, px, -35, 12, light);
        for (const side of [-29, 27]) rect(px + side, -42, 3, 3, '#ffe7a5');
      }
      drawPendantLamp(-140, -108, '#5c2642', '#ffd8a8', '#ffba6655');
      drawPendantLamp(128, -108, '#6e2336', '#ffe4b8', '#ff967855');
      drawPendantLamp(310, -108, '#2d4566', '#d8f0f5', '#8ac4d844');
    },
    drawFloor() {
      drawRoomRug(g, -68, 128, 136, 390, '#7d203848', '#b58438');
      drawMiniPlant(-366, 28, '#6e3b40', 48, 54);
    },
  });

  const layers: RoomLayer[] = [];
  for (const item of f.interior.furniture) {
    const { id, x, y, w, d, u, v } = footBox(item);
    layers.push({
      y,
      paint: () => {
        if (id === 'club_desk') {
          const vd = Math.min(d, 38);
          const wy = y - d + vd;
          const [cu, cv] = iso(x, wy);
          drawStationedPerson(g, f, t, cu + 84, cv - 31, 'concierge');
          drawWoodTopBox(x, wy, w, vd, 30, '#42203b', '#ebe4d6', '#261222', '#edbf68');
          rect(cu + 4, cv - 15, w - 8, 2, '#c9687c');
          textAt('VIP 迎宾', cu + w * 0.5, cv - 18, 10, '#fff0c8');
          drawDisplayMonitor(cu + 26, cv - 45, 28, 15, '#241430', '#f0c4d8');
          rect(cu + w - 48, cv - 34, 22, 4, '#805439');
          rect(cu + w - 46, cv - 40, 18, 6, '#e3ad56');
          rect(cu + w - 43, cv - 43, 12, 4, '#ffdf9a');
          rect(cu + w - 39, cv - 46, 4, 4, '#b88d54');
          rect(cu + 6, cv - 29, w - 12, 2, '#f4c976');
          for (let i = 0; i < 4; i++) rect(cu + 120, cv - 42 + i*3, 21 - i, 2, '#846759');
        } else if (id === 'club_booth_l' || id === 'club_booth_r') {
          const isLeft = id === 'club_booth_l';
          const sofaCol = isLeft ? '#2e6b54' : '#353d69';
          const trimCol = isLeft ? '#edbf68' : '#7ac0cf';
          shade(u + w * 0.45, v, w * 0.85, d * 0.36, 0.5);
          box(x, y - d + 10, w, 12, 26, sofaCol, trimCol, '#171c26');
          box(x, y - d + 22, w, 18, 14, sofaCol, trimCol + '88', '#171c26');
          const [sx, sy] = iso(x, y - d + 10);
          for (let i = 1; i < 6; i++) {
            const seam = Math.round(i * w / 6);
            rect(sx + seam, sy - 24, 2, 15, '#15162899');
            rect(sx + seam + 2, sy - 23, 1, 13, '#f6f1cd55');
            rect(sx + seam - 9, sy - 18, 3, 3, trimCol);
            ground(x + seam, y - d + 10, 2, 12, '#201e31aa', 15);
          }
          for (const arm of [0, w - 11]) {
            box(x + arm, y - d + 25, 11, 19, 20, sofaCol, trimCol, '#252234');
          }
          box(x + 18, y - 6, w - 36, 26, 17, '#30282c', trimCol + 'aa', '#1c181a');
          const bucket = u + w/2 - 10;
          rect(bucket + 4, v - 49, 6, 15, '#264e43');
          rect(bucket + 3, v - 50, 8, 4, '#daa655');
          rect(bucket, v - 40, 14, 11, '#3e715b');
          rect(bucket - 4, v - 35, 23, 15, '#788296');
          rect(bucket - 5, v - 35, 25, 3, '#f9f4e5');
          rect(bucket, v - 32, 4, 10, '#c2deea');
          for (const gx of [u + 34, u + w - 46]) {
            rect(gx, v - 38, 11, 8, '#e4f8ff99');
            rect(gx + 1, v - 34, 9, 4, isLeft ? '#ffa548' : '#df7493');
            rect(gx + 4, v - 30, 2, 7, '#f6e8da');
            rect(gx + 1, v - 23, 9, 2, '#e8d6c7');
          }
          halo(u + w * 0.5, v - 24, 52, trimCol + '48', 0.58);
        } else if (id === 'club_stage') {
          const vd = Math.min(d, 30);
          const wy = y - d + vd;
          const [su, sv] = iso(x, wy);
          shade(su + w * 0.45, sv + 1, w * 0.85, vd * 0.42, 0.5);
          box(x, wy, w, vd, 64, '#362038', '#5c334f', '#1c101d');
          for (let r = 0; r < 3; r++) {
            const sy = sv - 15 - r * 17;
            rect(su + 6, sy, w - 12, 2, '#edbf68');
            for (let bx = su + 12; bx < su + w - 16; bx += 13) {
              rect(bx + 2, sy - 14, 4, 6, '#deaa57');
              rect(bx, sy - 10, 8, 10, ['#ac4738','#45867c','#ba762a'][r]);
              rect(bx + 1, sy - 7, 6, 4, '#fee6ad');
              rect(bx + 1, sy - 10, 1, 7, '#fff9dd88');
            }
          }
        }
      },
    });
  }
  drawRoomFurnitureAndActors(f, g, t, layers, { wet, multiplyDay: '#ebd9df', multiplyNight: '#c9b4c4' });
}

/** 垃圾场 · 地磅分拣大棚（半户外） */
export function renderWasteYardRoom(f: InteriorRenderInput, tx: number, ty: number, wet: boolean): void {
  const { g, t, night, sky } = beginRoomCanvas(f, tx, ty, wet);
  drawRoomShell(g, t, {
    floorMaterial: 'concrete',
    floorBase: '#7c7666',
    floorTint: '#6e6858aa',
    wallMaterial: 'outdoor',
    wallBase: '#5e5d52',
    wallTop: '#a89f8e',
    sideWallBase: '#545247',
    sideWallTop: '#a89f8e',
    sideWallShade: '#302e28',
    exitMatBorder: '#3f5228',
    exitMatFill: '#d9b54e',
    sky,
    night,
    wet,
    plaque: {
      u: 128,
      topV: -96,
      w: 204,
      h: 34,
      label: '再生资源回收站',
      bg: '#42542f',
      border: '#edbf68',
      fg: '#fff3cc',
      size: 15,
    },
    drawWall() {
      // Sorting canopy shed positioned clearly below top-left paper HUD card
      rect(-180, -48, 220, 18, '#3e4742');
      rect(-180, -48, 220, 3, '#edbf68');
      rect(-172, -30, 7, 30, '#575c58');
      rect(32, -30, 7, 30, '#575c58');
      textAt('地磅过磅区', -70, -35, 10, '#fff0c8');
      for (let fx = 44; fx < 390; fx += 20) rect(fx, -32, 1, 32, '#c9c2b255');
      for (let fy = -26; fy < 0; fy += 10) rect(44, fy, 346, 1, '#c9c2b255');
    },
    drawFloor() {
      ground(-292, 154, 240, 7, '#edbf68aa');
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
          box(x, y, w, d, 7, '#4e692c', '#6c8a3d', '#33451c');
          for (let gx = 12; gx < w - 12; gx += 22) ground(x + gx, y - d + 4, 10, d - 8, '#3f5722', 8);
          for (let i = 0; i < 20; i++) {
            const gx = x + 6 + i * (w - 12) / 20;
            ground(gx, y - 14, 2, i%5 ? 6 : 12, '#f2cf72', 9);
            ground(gx, y - d + 7 + (i*17 % 29), 7, 2, '#d1d5ae88', 9);
          }
          for (const rail of [3, w-9]) {
            ground(x + rail, y - d + 1, 6, d-2, '#979b90', 9);
            for (const end of [6, d-10]) ground(x + rail + 1, y - end, 4, 4, '#343534', 10);
          }
          rect(u + w - 26, v - 52, 5, 46, '#363b38');
          rect(u + w - 42, v - 62, 38, 17, '#222624');
          textAt('0.00t', u + w - 23, v - 50, 9, '#f07862');
        } else if (id === 'wst_pile') {
          shade(u + w * 0.45, v, w * 0.85, d * 0.36, 0.46);
          box(x, y, 64, 38, 30, '#a16c30', '#cfa05e', '#6e471c');
          box(x + 60, y - 6, 56, 36, 36, '#565c5e', '#8e9699', '#383d40');
          rect(u + 72, v - 39, 32, 20, '#1c2022');
          rect(u + 76, v - 35, 24, 13, '#6e767a');
          box(x + 120, y, 56, 34, 28, '#366450', '#5b9676', '#224234');
          for (const [dx, label] of [[0,'纸类'], [120,'塑料']] as const) {
            rect(u + dx, v - 29, 56, 4, '#312c25');
            rect(u + dx + 9, v - 22, 34, 15, '#e9dcb7');
            textAt(label, u + dx + 26, v - 11, 9, '#364039');
            for (const edge of [4,48]) rect(u + dx + edge, v - 24, 2, 22, '#fff0b944');
          }
          for (let i = 0; i < 4; i++) {
            rect(u + 4 + i*3, v - 34 - i*4, 37, 4, i%2 ? '#faf0cb' : '#b99c72');
            rect(u + 22, v - 34 - i*4, 3, 4, '#64452c');
            rect(u + 120 + i*11, v - 39 - i%2*4, 9, 10 + i%2*4, i%2 ? '#9cc9c5' : '#79aabd');
            rect(u + 122 + i*11, v - 42 - i%2*4, 5, 4, '#f0cea1');
          }
          for (let i = 0; i < 5; i++) rect(u + 73 + 5*i, v - 15, 2, 5, '#242726');
          rect(u + 100, v - 15, 4, 4, '#e59150');
          for (const px of [u+179, u+195, u+207]) {
            rect(px, v-12, 10, 8, '#3b4145');
            rect(px+2, v-13, 7, 6, '#b7b3a8');
            rect(px+4, v-12, 3, 4, '#43494b');
          }
        } else if (id === 'wst_shed') {
          const vd = Math.min(d, 38);
          const wy = y - d + vd;
          const [su, sv] = iso(x, wy);
          shade(su + w * 0.45, sv + 1, w * 0.85, vd * 0.42, 0.44);
          box(x, wy, w, vd, 52, '#4a4e4f', '#6b7070', '#2b2e2f');
          for (let sx = 6; sx < w - 6; sx += 18) ground(x + sx, wy - vd + 2, 4, vd - 4, '#54595a', 52);
          rect(su + 6, sv - 50, w - 12, 10, '#edbf68');
          textAt('工具杂货棚', su + w * 0.5, sv - 42, 9, '#362b20');
          rect(su + 9, sv - 38, w - 18, 30, '#302f2d');
          for (let i = 0; i < 5; i++) {
            const px = su + 19 + i*26;
            rect(px, sv - 33, 4, 21, i%2 ? '#cc7a32' : '#608ca1');
            rect(px - 3, sv - 36, 10, 6, '#ccc6af');
            if (i%2) rect(px, sv - 36, 4, 4, '#302f2d');
            else rect(px - 7, sv - 36, 6, 7, '#91918b');
          }
          rect(su + 7, sv - 9, w - 14, 3, '#a48160');
        }
      },
    });
  }
  drawRoomFurnitureAndActors(f, g, t, layers, { wet, multiplyDay: '#f7f0e2', multiplyNight: '#a8ab9b' },
    { sprite: 'commuter_teal', x: 76, y: 57, facing: 'left', accessory: sorterHelmet });
}

/** 御景华府 · 精装大堂 */
export function renderUpscaleResidenceRoom(f: InteriorRenderInput, tx: number, ty: number, wet: boolean): void {
  const { g, t, night, sky } = beginRoomCanvas(f, tx, ty, wet);
  drawRoomShell(g, t, {
    floorMaterial: 'stone_tile',
    floorBase: '#e3d9c3',
    floorTint: '#e8dfcacc',
    floorAlt: '#d6c9ae80',
    tileStepX: 54,
    tileStepY: 42,
    tileLineColor: '#9c86622c',
    wallMaterial: 'plaster',
    wallBase: '#eee5d3',
    wallCrown: '#f5efe2',
    wallTop: '#c4b18f',
    wainscot: '#8f6b47',
    wainscotLine: '#edbf68',
    sideWallBase: '#d6cab4',
    sideWallTop: '#f5ebd6',
    sideWallShade: '#7a6950',
    exitMatBorder: '#b48a2c',
    exitMatFill: '#243a54',
    sky,
    night,
    wet,
    plaque: {
      u: 128,
      topV: -96,
      w: 204,
      h: 34,
      label: '御景华府 · 精装大堂',
      bg: '#4e331c',
      border: '#edbf68',
      fg: '#fff3cc',
      size: 15,
    },
    drawWall() {
      drawRoomWindow(g, -220, -142, 92, 72, sky, wet, t, { frame: '#5a3a26', sill: '#c9b394', curtains: '#9c784e' });
      // Pleated edges, tiebacks and brass dado rail.
      for (const edge of [-219, -140]) {
        for (let j = 0; j < 3; j++) rect(edge + j*4, -139, 2, 66, '#67402777');
        rect(edge - 1, -101, 13, 4, '#ebc887');
      }
      rect(-376, -58, 752, 2, '#d6ad66');
      for (let j = 0; j < 12; j++) {
        rect(-369 + 62*j, -54, 2, 47, '#39231988');
        rect(-367 + 62*j, -54, 1, 47, '#deb77688');
      }
      drawPendantLamp(128, -116, '#b48a2c', '#fff9db', '#ffdb8866');
      drawPendantLamp(-40, -112, '#b48a2c', '#fff9db', '#ffdb8855');
      drawPendantLamp(296, -112, '#b48a2c', '#fff9db', '#ffdb8855');
    },
    drawFloor() {
      drawRoomRug(g, -116, 178, 232, 232, '#c9964a2e', '#785a32');
      drawMiniPlant(-366, 28, '#a68246', 48, 56);
      drawMiniPlant(372, 28, '#a68246', 48, 56);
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
          box(x, y, w, d, 30, '#4f331c', '#f5efe2', '#2d1c0f');
          rect(u + 4, v - 28, w - 8, 3, '#edbf68');
          textAt('礼宾 · 门禁', u + w * 0.5, v - 14, 9, '#fff0c8');
          drawDisplayMonitor(u + 22, v - 48, 28, 16, '#142a3d', '#86cbe0');
          drawDisplayMonitor(u + 74, v - 48, 28, 16, '#142a3d', '#6ad196');
          ground(x + w - 59, y - 39, 32, 31, '#513933', 31);
          ground(x + w - 56, y - 38, 26, 26, '#f8edd8', 32);
          for (let j = 0; j < 4; j++) ground(x + w - 53, y - 33 + 5*j, 18, 1, '#786c61', 33);
          ground(x + w - 25, y - 31, 3, 20, '#263643', 32);
          rect(u + 8, v - 6, w - 16, 2, '#be9556');
          for (const px of [u + 14, u + w - 17]) rect(px, v - 24, 3, 18, '#a88250');
        } else if (id === 'up_fount') {
          shade(u + w * 0.45, v, w * 0.85, d * 0.36, 0.4);
          box(x, y, w, d, 9, '#c9bfb0', '#f0ebe1', '#8f867a');
          ground(x + 6, y - d + 6, w - 12, d - 12, '#3c7f9e', 10);
          box(x + w * 0.42, y - d * 0.54, w * 0.16, 12, 22, '#b5aa99', '#f7f3eb', '#786e60', 10);
          const jet = 13 + Math.sin(t * 5) * 4;
          rect(u + w * 0.5 - 2, v - 31 - jet, 4, jet + 2, '#e0f2fe');
          rect(u + w * 0.5 - 9, v - 24 - jet * 0.5, 3, 3, '#bae6fd');
          rect(u + w * 0.5 + 7, v - 22 - jet * 0.4, 3, 3, '#bae6fd');
          for (let i = 0; i < 4; i++) {
            ground(x + 17 + i*20, y - 18 - (i%2)*6, 13, 2, '#ace4e9aa', 11);
            rect(u + 4 + i*26, v - 7, 23, 2, '#f9eed6');
          }
          halo(u + w * 0.5, v - 30, 42, '#ccebf744', 0.45);
        } else if (id === 'up_locker') {
          const vd = Math.min(d, 36);
          const wy = y - d + vd;
          const [lu, lv] = iso(x, wy);
          shade(lu + w * 0.45, lv + 1, w * 0.85, vd * 0.4, 0.44);
          box(x, wy, w, vd, 64, '#b59d74', '#d4c3a3', '#786646');
          rect(lu + 4, lv - 62, w - 8, 10, '#243a54');
          textAt('智能快递柜', lu + w * 0.5, lv - 54, 8, '#ffe29c');
          for (let r = 0; r < 3; r++) {
            for (let c = 0; c < 4; c++) {
              const bw = Math.floor((w - 20) / 4);
              rect(lu + 7 + c * (bw + 2), lv - 48 + r * 13, bw, 11, '#e9dfc7');
              const left = lu + 7 + c * (bw + 2);
              const top = lv - 48 + r * 13;
              if (r === 1 && c === 1) {
                rect(left + 1, top + 1, bw - 2, 9, '#243a54');
                rect(left + 3, top + 2, bw - 12, 6, '#77c2d5');
                rect(left + bw - 7, top + 4, 3, 3, '#9cdd9a');
              } else {
                rect(left + 3, top + 3, 9, 2, '#90734b');
                rect(left + bw - 6, top + 3, 2, 6, '#473f37');
                rect(left, top + 10, bw, 1, '#af9871');
              }
            }
          }
        }
      },
    });
  }
  drawRoomFurnitureAndActors(f, g, t, layers, { wet, multiplyDay: '#fff8ec', multiplyNight: '#c4b8a6' },
    { sprite: 'office_lady', x: 65, y: 32, facing: 'right' });
}

/** 幸福里 · 老筒子楼中庭 */
export function renderLowResidenceRoom(f: InteriorRenderInput, tx: number, ty: number, wet: boolean): void {
  const { g, t, night, sky } = beginRoomCanvas(f, tx, ty, wet);
  drawRoomShell(g, t, {
    floorMaterial: 'wood',
    floorBase: '#8f6948',
    floorTint: '#593e2824',
    wallMaterial: 'plaster',
    wallBase: '#e3dbc8',
    wallCrown: '#ede5d2',
    wallTop: '#9c927d',
    wainscot: '#6b9478',
    wainscotLine: '#2d6a4f',
    sideWallBase: '#c2b9a6',
    sideWallTop: '#e8e0cc',
    sideWallShade: '#696254',
    exitMatBorder: '#7c341f',
    exitMatFill: '#e0a552',
    sky,
    night,
    wet,
    plaque: {
      u: 128,
      topV: -96,
      w: 204,
      h: 34,
      label: '幸福里 · 邻里中庭',
      bg: '#2d6a4f',
      border: '#edbf68',
      fg: '#fff7e2',
      size: 15,
    },
    drawWall() {
      drawRoomWindow(g, -220, -142, 92, 68, sky, wet, t, { frame: '#5a3a26', sill: '#c9b394' });
      // Vintage green mailboxes & community chalkboard below plaque
      rect(32, -56, 76, 48, '#2d6a4f');
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 4; c++) {
          const px = 38 + c*17, py = -50 + r*13;
          rect(px, py, 13, 10, (r+c)%3 ? '#9ec4aa' : '#7ead91');
          rect(px + 2, py + 2, 9, 2, '#25443e');
          rect(px + 9, py + 6, 2, 2, '#735e43');
          if (c === r) rect(px + 3, py + 3, 7, 5, '#ffedc4');
        }
      }
      rect(128, -56, 98, 48, '#2b2e30');
      rect(132, -52, 90, 40, '#224a38');
      textAt('社区通知', 177, -36, 10, '#ffe8b0');
      for (let i = 0; i < 3; i++) {
        const px = 138 + 27*i;
        rect(px, -31, 22, 15, i===1 ? '#ebb98e' : '#f1e6c9');
        rect(px + 9, -32, 3, 3, '#af4230');
        for (let j = 0; j < 3; j++) rect(px + 3, -27 + j*3, 14-j, 1, '#746454');
      }
      drawPendantLamp(-86, -110, '#8a522c', '#fff0b8', '#ffca6e55');
      drawPendantLamp(280, -110, '#2d6a4f', '#fff0b8', '#ffca6e55');
      // Vintage tear-off calendar matching homeRoom.ts craft
      rect(-38, -62, 32, 38, '#7f5b45');
      rect(-36, -60, 28, 34, '#fff2cb');
      rect(-36, -60, 28, 9, '#a23928');
      for (let r = 0; r < 4; r++) for (let c = 0; c < 5; c++) rect(-33 + c * 5, -47 + r * 5, 3, 3, c > 3 ? '#a23928' : '#635446');
    },
    drawFloor() {
      drawRoomRug(g, 88, 126, 204, 152, '#36645036', '#4a3224');
      drawMiniPlant(-366, 28, '#9a6845', 48, 56);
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
          box(x, y, w, d, 21, '#734224', '#2d6a4f', '#452414');
          ground(x + 14, y - d + 10, w - 28, d - 20, '#3d8a62', 22);
          // Place the tile walls on the felt rather than the vertical table apron.
          for (const edge of [17, d-25]) {
            for (let k = 0; k < 9; k++) {
              const px = x + 34 + k*11;
              ground(px, y - edge, 9, 8, '#b49864', 23);
              ground(px, y - edge, 9, 7, '#fff2d8', 25);
              ground(px + 3, y - edge + 2, 3, 3, k%3 ? '#234447' : '#bf4434', 26);
            }
          }
          for (const px of [x + 71, x + 84, x + 101]) {
            ground(px, y - d/2, 9, 10, '#f7efc9', 23);
            ground(px + 3, y - d/2 + 2, 3, 5, '#af3c2d', 24);
          }
          rect(u + 4, v - 18, w - 8, 2, '#aa714a');
          drawStool(u + w * 0.5, v + 9, '#a23928', '#362b20');
          drawStool(u - 7, v - 8, '#365e7a', '#362b20');
          drawStool(u + w + 9, v - 8, '#a23928', '#362b20');
        } else if (id === 'lr_store') {
          shade(u + w * 0.45, v, w * 0.85, d * 0.36, 0.42);
          box(x, y, w, d, 29, '#8a4c28', '#d9a45b', '#452414');
          rect(u + 6, v - 22, w - 12, 13, '#f7ecd4');
          for (let j = 0; j < 4; j++) {
            const px = u + w - 63 + j*13;
            rect(px, v - 48 + j%2*4, 11, 17, j%2 ? '#ad5033' : '#58784b');
            rect(px + 1, v - 46 + j%2*4, 9, 2, '#ffe3a9');
            rect(px + 3, v - 41 + j%2*4, 5, 4, '#f6d9a1');
          }
          textAt('零食 · 冰饮', u + w * 0.5, v - 12, 9, '#6e3a1f');
          if (m.drinks?.naturalWidth) stamp(m.drinks, u + 14, v - 54, 42, 26);
          if (m.snacks?.naturalWidth) stamp(m.snacks, u + 68, v - 54, 42, 26);
          else for (let i = 0; i < 6; i++) rect(u + 16 + i * 26, v - 39, 14, 10, i % 2 ? '#c44d39' : '#4a85a8');
        } else if (id === 'lr_guard') {
          drawDeskWorkstation(x, y, w, d, '#d9cfc0', '#243e5c', '#16283d', 23);
          rect(u + 20, v - 32, 20, 8, '#f5e8ca');
          rect(u + 56, v - 36, 9, 13, '#a23928');
          rect(u + 55, v - 38, 11, 3, '#e7d4ba');
          rect(u + 65, v - 34, 3, 7, '#ae684a');
          for (let j = 0; j < 3; j++) rect(u + 23, v - 31 + j*2, 14-j, 1, '#72665c');
          rect(u + 44, v - 33, 2, 10, '#20375c');
          drawDisplayMonitor(u + w - 42, v - 42, 24, 14, '#102438', '#6ad196');
        }
      },
    });
  }
  drawRoomFurnitureAndActors(f, g, t, layers, { wet, multiplyDay: '#fff6e8', multiplyNight: '#c2b6a4' },
    { sprite: 'student_amber', x: 89, y: 44, facing: 'left' });
}

/** 街心公园 · 湖畔木栈道（半户外） */
export function renderParkRoom(f: InteriorRenderInput, tx: number, ty: number, wet: boolean): void {
  const { g, t, night, sky } = beginRoomCanvas(f, tx, ty, wet);
  drawRoomShell(g, t, {
    floorMaterial: 'park',
    floorBase: '#456e48',
    floorTint: '#3e6944bb',
    wallMaterial: 'outdoor',
    wallBase: '#5e564c',
    wallTop: '#8f6c47',
    sideWallBase: '#455946',
    sideWallTop: '#7c9478',
    sideWallShade: '#263327',
    exitMatBorder: '#6b4226',
    exitMatFill: '#b88b5a',
    sky,
    night,
    wet,
    plaque: {
      u: 128,
      topV: -96,
      w: 196,
      h: 34,
      label: '街心公园 · 湖畔',
      bg: '#366450',
      border: '#edbf68',
      fg: '#fff3cc',
      size: 15,
    },
    drawWall() {
      for (const txOff of [-310, -140, 290, 360]) {
        rect(txOff, -68, 9, 68, '#5c3c24');
        rect(txOff - 26, -104, 62, 48, night ? '#1c4230' : '#4a7f52');
        rect(txOff - 18, -118, 46, 26, night ? '#27573f' : '#659962');
        // Backlit crowns and low branches behind the lakeside path.
        for (const [dx, dy, size] of [[-34,-96,24],[-22,-117,33],[5,-128,28],[23,-103,21],[-4,-97,30]]) {
          rect(txOff + dx, dy, size, 21, night ? '#234936' : '#578c4d');
          rect(txOff + dx + 4, dy - 5, size - 8, 9, night ? '#366246' : '#83ad63');
          rect(txOff + dx + 5, dy + 16, size - 9, 8, '#173d3259');
        }
        rect(txOff + 1, -70, 3, 66, '#a17850');
      }
      rect(-14, -96, 5, 96, '#2e3336');
      rect(-20, -106, 17, 12, '#ffe8a8');
      halo(-12, -100, 62, '#ffcf7344', 0.55);
    },
    drawFloor() {
      ground(-66, 260, 132, 266, '#8f623d');
      for (let p = 0; p < 16; p++) ground(-66, 266 + p * 16, 132, 2, '#5c3c24');
      ground(-280, 232, 540, 40, '#a87b4e');
      // Lush park bushes along corners
      drawMiniPlant(-358, 38, '#6e4e38', 56, 58);
      drawMiniPlant(364, 42, '#6e4e38', 56, 58);
      drawMiniPlant(-350, 262, '#6e4e38', 48, 52);
    },
  });

  const layers: RoomLayer[] = [];
  for (const item of f.interior.furniture) {
    const { id, x, y, w, d, u, v } = footBox(item);
    layers.push({
      y,
      paint: () => {
        if (id === 'pk_pond') {
          box(x, y, w, d, 4, '#6e6c64', '#b0a898', '#4a4842');
          ground(x + 6, y - d + 6, w - 12, d - 12, night ? '#114259' : '#2e7d94', 5);
          for (const [lx, ly] of [[52, 34], [164, 82], [238, 36]]) {
            ground(x + lx, y - d + ly, 20, 14, '#367549', 6);
            ground(x + lx + 6, y - d + ly + 4, 6, 5, '#f2b8c4', 7);
            ground(x + lx + 3, y - d + ly - 2, 13, 4, '#78ab57', 7);
            ground(x + lx + 5, y - d + ly + 3, 9, 3, '#ffded5', 9);
            ground(x + lx + 8, y - d + ly + 2, 3, 4, '#fff0aa', 10);
          }
          for (let i = 0; i < 14; i++) {
            const rx = x + 16 + ((i * 33 + Math.floor(t * 14)) % Math.max(24, w - 40));
            const ry = y - 12 - ((i * 21) % Math.max(20, d - 24));
            ground(rx, ry, 16, 2, '#d4eef799', 6);
          }
        } else if (id === 'pk_chess') {
          shade(u + w * 0.45, v, w * 0.85, d * 0.36, 0.38);
          box(x + 14, y - 4, w - 28, d - 10, 18, '#6e706e', '#d6cfc2', '#4a4c4a');
          ground(x + 34, y - d + 6, w - 68, d - 12, '#c9883b', 19);
          for (let j = 0; j < 5; j++) {
            ground(x + 38 + j * ((w - 76) / 4), y - d + 8, 1, d - 16, '#5c3318', 19);
            ground(x + 38, y - d + 8 + j * ((d - 16) / 4), w - 76, 1, '#5c3318', 19);
          }
          // A game in progress, with a tea flask on the stone rim.
          for (const [col, row, dark] of [[1,1,1],[2,1,0],[3,2,1],[1,3,0],[2,2,1],[0,2,0],[3,3,1]]) {
            const px = x + 38 + col * ((w - 76) / 4);
            const py = y - d + 8 + row * ((d - 16) / 4);
            ground(px - 5, py - 5, 10, 11, '#583624', 20);
            ground(px - 5, py - 5, 10, 9, dark ? '#302e33' : '#fff1ce', 22);
            ground(px - 3, py - 4, 4, 2, dark ? '#877873' : '#ffffff', 23);
          }
          rect(u + 16, v - 53, 10, 29, '#315d57');
          rect(u + 18, v - 51, 2, 24, '#84b49e');
          rect(u + 16, v - 55, 10, 6, '#d8d5bf');
          drawStool(u + 4, v - 8, '#a39e93', '#524f49');
          drawStool(u + w - 4, v - 8, '#a39e93', '#524f49');
        } else if (id === 'pk_bench') {
          drawBenchSeats(x, y, w, d, '#9a5b32', '#2e2a28', '#b87143', 3);
          for (let i = 0; i < 3; i++) {
            rect(u + 4 + i * (w / 3), v - 13, w / 3 - 10, 2, '#e6995b');
          }
          rect(u + 9, v - 42, 27, 22, '#c5a373');
          rect(u + 13, v - 39, 19, 16, '#e6cb93');
          rect(u + 15, v - 52, 14, 3, '#705039');
          for (const dx of [15, 26]) rect(u + dx, v - 50, 3, 13, '#705039');
        } else if (id === 'pk_spkr') {
          shade(u + w * 0.45, v, w * 0.85, d * 0.36, 0.44);
          box(x + 22, y - 4, 52, 34, 48, '#2b2829', '#454042', '#171516');
          rect(u + 32, v - 44, 32, 14, '#141213');
          rect(u + 38, v - 40, 20, 6, Math.sin(t * 6) > 0 ? '#d96e52' : '#edbf68');
          rect(u + 34, v - 24, 28, 18, '#542c3c');
          for (let i = 0; i < 4; i++) rect(u + 36, v - 22 + i * 4, 24, 2, '#19181d');
          rect(u + 34, v - 65, 25, 4, '#252327');
          for (const dx of [34, 55]) rect(u + dx, v - 63, 4, 10, '#252327');
          halo(u + 48, v - 22, 38, '#ff9c5e3c', 0.48);
        }
      },
    });
  }
  drawRoomFurnitureAndActors(f, g, t, layers, { wet, multiplyDay: '#f7f4eb', multiplyNight: '#9bb3b8' },
    { sprite: 'auntie', x: 89, y: 34, facing: 'left' });
}

/** 体育场 · 塑胶内场（半户外） */
export function renderStadiumRoom(f: InteriorRenderInput, tx: number, ty: number, wet: boolean): void {
  const { g, t, night, sky } = beginRoomCanvas(f, tx, ty, wet);
  drawRoomShell(g, t, {
    floorMaterial: 'stadium',
    floorBase: '#3a6b48',
    floorTint: '#366444bb',
    wallMaterial: 'outdoor',
    wallBase: '#595954',
    wallTop: '#d6cfc2',
    sideWallBase: '#3a4a54',
    sideWallTop: '#8a9299',
    sideWallShade: '#202b33',
    exitMatBorder: '#2c5373',
    exitMatFill: '#e8e0cf',
    sky,
    night,
    wet,
    plaque: {
      u: 128,
      topV: -96,
      w: 196,
      h: 34,
      label: '东桥体育场 · 内场',
      bg: '#244a63',
      border: '#edbf68',
      fg: '#fff3cc',
      size: 15,
    },
    drawWall() {
      for (let tier = 0; tier < 3; tier++) {
        rect(-404, -56 + tier * 15, 808, 13, tier % 2 ? '#2c5475' : '#3a6c94');
        for (let seat = 0; seat < 40; seat++) {
          const sx = -400 + seat * 20;
          const sy = -56 + tier * 15;
          if (seat % 10 === 4) {
            rect(sx, sy, 20, 14, '#858884');
            rect(sx, sy + 9, 20, 3, '#ebc579');
          } else {
            rect(sx, sy + 1, 17, 10, tier === 1 ? '#5187ab' : '#44749e');
            rect(sx + 1, sy, 15, 2, '#a2c0d3');
            rect(sx, sy + 10, 18, 3, '#233f56');
          }
        }
      }
      for (const lx of [-280, 320]) {
        rect(lx, -142, 9, 98, '#545b61');
        rect(lx - 20, -148, 49, 16, '#262b30');
        rect(lx - 15, -143, 39, 7, '#fff3c4');
        for (let i = 1; i < 5; i++) rect(lx - 16 + i * 8, -144, 2, 10, '#655e50');
        halo(lx + 4, -138, 92, '#fff3c444', 0.58);
      }
    },
    drawFloor() {
      ground(-220, 260, 440, 5, '#f5efe2cc');
      ground(-2, 232, 5, 196, '#f5efe299');
      ground(-42, 314, 84, 34, '#f5efe233');
    },
  });

  const layers: RoomLayer[] = [];
  for (const item of f.interior.furniture) {
    const { id, x, y, w, d, u, v } = footBox(item);
    layers.push({
      y,
      paint: () => {
        if (id === 'st_track') {
          ground(x, y - d, w, d, '#9c3e32');
          for (let lane = 1; lane < 4; lane++) {
            ground(x + 4, y - d + (lane * d) / 4, w - 8, 2, '#f5efe2');
          }
          ground(x + 14, y - d + 4, 5, d - 8, '#edbf68');
          // Relay exchange ticks and a chequered finish strip.
          for (let i = 0; i < 16; i++) {
            ground(x + w - 34 + (i % 2) * 6, y - d + i * d / 16, 6, d / 16, '#fff2d4');
            ground(x + 70 + (i % 4) * 116, y - d + Math.floor(i / 4) * d / 4 + 5, 4, 9, '#f1bb64');
          }
          for (let lane = 0; lane < 4; lane++) {
            textAt(String(lane + 1), x + 0.36 * (y - d + 10 + (lane * d) / 4) + 34, 0.62 * (y - d + 10 + (lane * d) / 4), 10, '#fff7e2');
          }
        } else if (id === 'st_rack') {
          shade(u + w * 0.45, v, w * 0.85, d * 0.36, 0.46);
          box(x, y, w, d, 11, '#2c3033', '#42474a', '#1c1f21');
          rect(u + 20, v - 56, 6, 48, '#7a8085');
          rect(u + w - 28, v - 56, 6, 48, '#7a8085');
          rect(u + 10, v - 46, w - 22, 4, '#e0d9cc');
          rect(u + 6, v - 52, 9, 17, '#1d2024');
          rect(u + w - 16, v - 52, 9, 17, '#1d2024');
          rect(u + 42, v - 24, 54, 13, '#4e9664');
          for (const edge of [u + 7, u + w - 18]) {
            rect(edge, v - 61, 11, 33, '#141d25');
            rect(edge + 2, v - 59, 3, 27, '#667380');
            rect(edge + 6, v - 58, 3, 25, '#a44832');
          }
          for (const leg of [u + 20, u + w - 28]) {
            rect(leg - 6, v - 12, 18, 4, '#a1a7a8');
            for (let j = 0; j < 4; j++) rect(leg + 2, v - 37 + j * 6, 2, 3, '#303439');
          }
          rect(u + 46, v - 25, 45, 2, '#92b993');
        } else if (id === 'st_stand') {
          drawBenchSeats(x, y, w, d, '#2e6385', '#222629', '#4f85a6', 3);
          // Striped team towel, water bottle and cap.
          rect(u + 23, v - 57, 27, 43, '#e0ddd4');
          rect(u + 26, v - 55, 5, 39, '#b4bfc4');
          for (const dy of [20, 25]) rect(u + 23, v - dy, 27, 3, '#af493a');
          rect(u + 54, v - 42, 12, 24, '#66a7b1');
          rect(u + 56, v - 46, 8, 5, '#ea8247');
          rect(u + 56, v - 39, 3, 17, '#bee1dc');
          rect(u + w + 5, v - 28, 16, 20, '#4f85a6');
          rect(u + w + 7, v - 16, 12, 7, '#f0e9db');
        }
      },
    });
  }
  drawRoomFurnitureAndActors(f, g, t, layers, { wet, multiplyDay: '#f7f4eb', multiplyNight: '#a4b7c9' },
    { sprite: 'commuter_teal', x: 10, y: 60, facing: 'right' });
}
