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

/** CBD 银行与金融大厅 */
export function renderCbdOfficeRoom(f: InteriorRenderInput, tx: number, ty: number, wet: boolean): void {
  const { g, t, night } = beginRoomCanvas(f, tx, ty, wet);
  drawRoomShell(g, t, {
    backdrop: '#0a1220',
    floorBase: '#d6d9df',
    floorAlt: '#c4cad6',
    floorGrid: 'marble',
    floorAccent: '#fef08a55',
    wallBase: '#1b2d47',
    wallTop: '#0f1c30',
    wallTrim: '#eab308',
    wainscot: '#e5dfd1',
    wainscotLine: '#ca8a04',
    sideWallBase: '#213654',
    sideWallTop: '#d4c39e',
    sideWallShade: '#111d30',
    exitMatBorder: '#b48b2d',
    exitMatFill: '#1e3a5f',
    exitTextColor: '#fde68a',
    night,
    wet,
    signs: [
      { u: 138, w: 118, label: 'ATM 自助区', bg: '#0c4a6e', border: '#38bdf8', fg: '#e0f2fe', size: 13 },
      { u: 348, w: 184, label: '东桥银行 · 金融大厅', bg: '#162842', border: '#eab308', fg: '#fef08a', size: 15 },
      { u: 552, w: 132, label: 'VIP 理财 · 咖啡', bg: '#3b2416', border: '#f59e0b', fg: '#fde68a', size: 13 },
    ],
    drawWall() {
      // Curtain wall skyline windows
      for (const wx of [185, 310, 445]) {
        rect(wx, -48, 88, 72, night ? '#0e1f3d' : '#7dd3fc');
        for (let b = 0; b < 4; b++) {
          const bh = 22 + ((b * 17 + wx) % 36);
          rect(wx + 6 + b * 20, 24 - bh, 15, bh, night ? '#1e3354' : '#476e91');
          rect(wx + 9 + b * 20, 28 - bh, 3, 3, '#fef08a');
        }
        rect(wx + 42, -48, 3, 72, '#94a3b8');
      }
      // Ticker LED strip
      rect(236, -46, 224, 14, '#091526');
      textAt('USD/CNY 7.18 ▲  SH 3340 ▲  Q2', 348, -36, 8, '#4ade80');
      drawCeilingLightStrip(170, -10, 96, '#fff8e1', '#fef08a33');
      drawCeilingLightStrip(348, -10, 128, '#fff8e1', '#fef08a33');
      drawCeilingLightStrip(528, -10, 96, '#fff8e1', '#fef08a33');
    },
    drawFloor() {
      ground(264, 118, 122, 232, '#1e3a5f28');
      ground(264, 118, 3, 232, '#ca8a04aa');
      ground(383, 118, 3, 232, '#ca8a04aa');
      drawMiniPlant(62, 84, '#cfc2aa');
      drawMiniPlant(618, 84, '#cfc2aa');
    },
  });

  const layers: RoomLayer[] = [];
  for (const item of f.interior.furniture) {
    const { id, x, y, w, d, u, v } = footBox(item);
    layers.push({
      y,
      paint: () => {
        if (id === 'cbd_atm_1') {
          shade(u + w * 0.45, v, w * 0.85, d * 0.36, 0.44);
          box(x, y, w, d, 58, '#0b5c8a', '#1e88b8', '#073c5c');
          rect(u + 6, v - 56, w - 12, 10, '#092d45');
          textAt('ATM', u + w * 0.5, v - 48, 9, '#62ffe5');
          rect(u + 8, v - 42, w - 16, 18, '#0b2538');
          rect(u + 10, v - 40, w - 20, 14, '#38bdf8');
          rect(u + 10, v - 19, 20, 8, '#cbd5e1');
          rect(u + w - 20, v - 18, 10, 4, '#22c55e');
        } else if (id === 'cbd_counter') {
          shade(u + w * 0.45, v, w * 0.85, d * 0.36, 0.42);
          box(x, y, w, d, 26, '#24344d', '#e5dfd1', '#152133');
          rect(u + 4, v - 26, w - 8, 3, '#eab308');
          rect(u + 4, v - 12, w - 8, 2, '#eab30888');
          // Glass teller dividers & window numbers
          for (let i = 0; i < 3; i++) {
            const wx = u + 12 + i * Math.floor((w - 24) / 3);
            const ww = Math.floor((w - 36) / 3);
            rect(wx, v - 52, ww, 24, '#bae6fd44');
            rect(wx, v - 52, ww, 2, '#e2e8f0');
            rect(wx + ww * 0.3, v - 56, 22, 10, '#1e3a5f');
            textAt(`${i + 1}号`, wx + ww * 0.3 + 11, v - 48, 8, '#fde047');
            drawDisplayMonitor(wx + 12, v - 40, 22, 12, '#0f2940', '#7dd3fc');
          }
        } else if (id === 'cbd_coffee') {
          shade(u + w * 0.45, v, w * 0.85, d * 0.36, 0.38);
          box(x + 8, y - 4, w - 16, d - 8, 19, '#5c3318', '#b57b4a', '#381e0e');
          rect(u + 24, v - 28, 12, 9, '#1f2937');
          rect(u + 42, v - 25, 8, 6, '#f8fafc');
          rect(u + 54, v - 25, 8, 6, '#f8fafc');
          drawStool(u + 6, v - 2, '#334155');
          drawStool(u + w - 6, v - 2, '#334155');
        } else if (id === 'cbd_queue') {
          shade(u + w * 0.45, v, w * 0.85, d * 0.36, 0.42);
          box(x, y, 36, d - 8, 48, '#1e293b', '#475569', '#0f172a');
          rect(u + 5, v - 44, 26, 16, '#38bdf8');
          textAt('取号', u + 18, v - 33, 8, '#0f172a');
          drawBenchSeats(x + 42, y, Math.max(36, w - 42), d - 6, '#334155', '#94a3b8', '#475569', 2);
        }
      },
    });
  }
  drawRoomFurnitureAndActors(f, g, t, layers, { multiplyDay: '#ffffff', multiplyNight: '#b6c1d4' });
}

/** 片区派出所 · 接警大厅 */
export function renderPoliceStationRoom(f: InteriorRenderInput, tx: number, ty: number, wet: boolean): void {
  const { g, t, night } = beginRoomCanvas(f, tx, ty, wet);
  drawRoomShell(g, t, {
    backdrop: '#0b1424',
    floorBase: '#c6ced8',
    floorAlt: '#b4becb',
    floorGrid: 'tile',
    wallBase: '#e4ecf5',
    wallTop: '#96aac4',
    wallTrim: '#1d4ed8',
    wainscot: '#1e3a6e',
    wainscotLine: '#facc15',
    sideWallBase: '#bcc9d9',
    sideWallTop: '#eff5fa',
    sideWallShade: '#6e839e',
    exitMatBorder: '#1e3a8a',
    exitMatFill: '#60a5fa',
    exitTextColor: '#eff6ff',
    night,
    wet,
    signs: [
      { u: 136, w: 120, label: '警务公告栏', bg: '#1e293b', border: '#fbbf24', fg: '#fef08a', size: 13 },
      { u: 332, w: 176, label: '东桥派出所 · 接警', bg: '#1e3a8a', border: '#facc15', fg: '#ffffff', size: 14 },
      { u: 540, w: 138, label: '留置询问区', bg: '#334155', border: '#94a3b8', fg: '#e2e8f0', size: 13 },
    ],
    drawWall() {
      drawCeilingLightStrip(160, -10, 96);
      drawCeilingLightStrip(520, -10, 96);
      // Gold police shield emblem under main sign
      rect(318, -44, 28, 24, '#1e3a8a');
      rect(322, -40, 20, 16, '#facc15');
      rect(327, -36, 10, 8, '#1e3a8a');
      // Subtle red/blue light bar above station desk
      rect(270, -14, 62, 5, '#ef4444');
      rect(334, -14, 62, 5, '#3b82f6');
      halo(301, -12, 34, '#ef444438', 0.45);
      halo(365, -12, 34, '#3b82f638', 0.45);
    },
    drawFloor() {
      ground(200, 146, 206, 12, '#1e3a8a55');
      ground(485, 118, 120, 8, '#facc1599');
    },
  });

  const layers: RoomLayer[] = [];
  for (const item of f.interior.furniture) {
    const { id, x, y, w, d, u, v } = footBox(item);
    layers.push({
      y,
      paint: () => {
        if (id === 'pol_desk') {
          shade(u + w * 0.45, v, w * 0.86, d * 0.36, 0.4);
          box(x, y, w, d, 27, '#1e3a8a', '#e2e8f0', '#0f2354');
          rect(u + 6, v - 19, w - 12, 10, '#f8fafc');
          textAt('接警值班 · 110', u + w * 0.5, v - 11, 9, '#1e3a8a');
          rect(u + 12, v - 48, w - 24, 20, '#bae6fd40');
          drawDisplayMonitor(u + 26, v - 44, 26, 15, '#0c1f38', '#93c5fd');
          drawDisplayMonitor(u + w - 58, v - 44, 26, 15, '#0c1f38', '#4ade80');
          // Intercom mic & case binder
          rect(u + w * 0.5, v - 36, 3, 10, '#1e293b');
          rect(u + w * 0.5 - 3, v - 39, 9, 4, '#475569');
        } else if (id === 'pol_board') {
          shade(u + w * 0.45, v, w * 0.85, d * 0.36, 0.4);
          box(x, y, w, d, 60, '#5c3c24', '#8b5e3c', '#3b2616');
          rect(u + 5, v - 55, w - 10, 44, '#1e293b');
          for (let r = 0; r < 2; r++) {
            for (let c = 0; c < 3; c++) {
              rect(u + 9 + c * 20, v - 50 + r * 20, 16, 15, (r + c) % 2 ? '#fef08a' : '#f8fafc');
              rect(u + 11 + c * 20, v - 48 + r * 20, 12, 3, '#ef4444');
            }
          }
        } else if (id === 'pol_cell') {
          shade(u + w * 0.45, v, w * 0.85, d * 0.36, 0.45);
          // Concrete interrogation bench inside
          box(x + 12, y - d + 20, w - 24, 16, 16, '#64748b', '#94a3b8', '#475569');
          // Floor-to-ceiling steel bars across front
          rect(u, v - 68, w, 6, '#334155');
          rect(u, v - 8, w, 8, '#334155');
          for (let bx = u + 4; bx < u + w - 2; bx += 10) {
            rect(bx, v - 68, 4, 68, '#94a3b8');
            rect(bx + 1, v - 68, 1, 68, '#e2e8f0');
          }
        } else if (id === 'pol_bench') {
          drawBenchSeats(x, y, w, d, '#475569', '#1e293b', '#64748b', 3);
        }
      },
    });
  }
  drawRoomFurnitureAndActors(f, g, t, layers, { multiplyDay: '#fcfdff', multiplyNight: '#b6c1d6' });
}

/** 大学城 · 综合教学连廊 */
export function renderUniversityTownRoom(f: InteriorRenderInput, tx: number, ty: number, wet: boolean): void {
  const { g, t, night } = beginRoomCanvas(f, tx, ty, wet);
  drawRoomShell(g, t, {
    backdrop: '#101824',
    floorBase: '#dfd9cb',
    floorAlt: '#d1c9b8',
    floorGrid: 'terrazzo',
    floorAccent: '#fef3c788',
    wallBase: '#ece7da',
    wallTop: '#b5aa94',
    wallTrim: '#356557',
    wainscot: '#6b9485',
    wainscotLine: '#2c5347',
    sideWallBase: '#cfc7b6',
    sideWallTop: '#f5f1e8',
    sideWallShade: '#7d7564',
    exitMatBorder: '#2c5347',
    exitMatFill: '#d9b56c',
    exitTextColor: '#fffbeb',
    night,
    wet,
    signs: [
      { u: 162, w: 146, label: '兼职家教公告墙', bg: '#7c2d12', border: '#fde68a', fg: '#fef3c7', size: 13 },
      { u: 348, w: 170, label: '大学城 · 综合连廊', bg: '#2c5347', border: '#fde68a', fg: '#fef9e7', size: 15 },
      { u: 534, w: 142, label: '经管图书馆阅览', bg: '#451a03', border: '#fbbf24', fg: '#fde68a', size: 13 },
    ],
    drawWall() {
      // Bright campus windows showing courtyard trees
      for (const wx of [272, 368]) {
        rect(wx, -46, 76, 62, night ? '#111d33' : '#93c5fd');
        rect(wx + 6, -4, 64, 20, '#3e7b56');
        rect(wx + 18, -22, 24, 22, '#2d5c42');
        rect(wx + 37, -46, 3, 62, '#64748b');
      }
      drawCeilingLightStrip(172, -10, 96, '#fffdf0', '#fef08a30');
      drawCeilingLightStrip(348, -10, 110, '#fffdf0', '#fef08a30');
      drawCeilingLightStrip(524, -10, 96, '#fffdf0', '#fef08a30');
    },
    drawFloor() {
      drawMiniPlant(62, 84, '#9a6845');
      drawMiniPlant(618, 84, '#9a6845');
    },
  });

  const layers: RoomLayer[] = [];
  for (const item of f.interior.furniture) {
    const { id, x, y, w, d, u, v } = footBox(item);
    layers.push({
      y,
      paint: () => {
        if (id === 'uni_board') {
          shade(u + w * 0.45, v, w * 0.85, d * 0.36, 0.36);
          box(x, y, w, d, 58, '#854d27', '#a8673a', '#4a2a14');
          rect(u + 6, v - 52, w - 12, 42, '#c89b62');
          const notes = ['#fef08a', '#bae6fd', '#fecdd3', '#bbf7d0', '#fed7aa'];
          for (let r = 0; r < 2; r++) {
            for (let c = 0; c < 6; c++) {
              rect(u + 11 + c * 22, v - 48 + r * 19, 18, 15, notes[(r + c) % notes.length]);
              rect(u + 13 + c * 22, v - 44 + r * 19, 12, 2, '#475569');
            }
          }
        } else if (id === 'uni_lib') {
          shade(u + w * 0.45, v, w * 0.85, d * 0.36, 0.42);
          box(x, y, w, d, 64, '#5c3318', '#8a522a', '#381e0e');
          const spines = ['#b91c1c', '#1d4ed8', '#15803d', '#b45309', '#6d28d9', '#0f766e'];
          for (let r = 0; r < 3; r++) {
            const sy = v - 14 - r * 18;
            rect(u + 5, sy, w - 10, 3, '#a86b38');
            for (let bx = u + 8; bx < u + w - 12; bx += 7) {
              const bh = 9 + ((Math.floor(bx) + r) % 5);
              rect(bx, sy - bh, 5, bh, spines[(Math.floor(bx) + r * 2) % spines.length]);
            }
          }
        } else if (id === 'uni_desk') {
          drawDeskWorkstation(x, y, w, d, '#d8e8f5', '#2a5882', '#193857', 20);
          for (let k = 0; k < 3; k++) {
            rect(u + 18 + k * 42, v - 28, 22, 6, k % 2 ? '#fbbf24' : '#f8fafc');
            rect(u + 24 + k * 42, v - 32, 10, 4, '#ef4444');
          }
          drawStool(u + 26, v + 8, '#475569');
          drawStool(u + 76, v + 8, '#475569');
          drawStool(u + 126, v + 8, '#475569');
        } else if (id === 'uni_tea') {
          shade(u + w * 0.45, v, w * 0.85, d * 0.36, 0.38);
          box(x, y, w, d, 26, '#ec4899', '#fff1f2', '#9d174d');
          rect(u + 6, v - 20, w - 12, 10, '#fdf2f8');
          textAt('校园奶茶', u + w * 0.5, v - 12, 9, '#be185d');
          for (let i = 0; i < 4; i++) {
            rect(u + 16 + i * 24, v - 36, 10, 10, i % 2 ? '#fde68a' : '#fbcfe8');
            rect(u + 20 + i * 24, v - 41, 2, 6, '#334155');
          }
        }
      },
    });
  }
  drawRoomFurnitureAndActors(f, g, t, layers, { multiplyDay: '#fffdf7', multiplyNight: '#c2bed0' });
}

/** 工业园 · 装配车间 */
export function renderIndustrialParkRoom(f: InteriorRenderInput, tx: number, ty: number, wet: boolean): void {
  const { g, t, night } = beginRoomCanvas(f, tx, ty, wet);
  drawRoomShell(g, t, {
    backdrop: '#0f1217',
    floorBase: '#636b73',
    floorAlt: '#565e66',
    floorGrid: 'concrete',
    wallBase: '#4b5563',
    wallTop: '#2b323b',
    wallTrim: '#f97316',
    wainscot: '#374151',
    wainscotLine: '#facc15',
    sideWallBase: '#3f4752',
    sideWallTop: '#9ca3af',
    sideWallShade: '#22272e',
    exitMatBorder: '#1f2937',
    exitMatFill: '#f97316',
    exitTextColor: '#fef08a',
    night,
    wet,
    signs: [
      { u: 214, w: 180, label: '东桥制造 · 装配流水线', bg: '#27272a', border: '#f97316', fg: '#fed7aa', size: 14 },
      { u: 516, w: 146, label: '散件仓储 · 安全区', bg: '#78350f', border: '#facc15', fg: '#fef08a', size: 13 },
    ],
    drawWall() {
      for (let x = 36; x < 650; x += 28) rect(x, -100, 2, 138, '#3a424d');
      for (const wx of [100, 280, 460]) {
        rect(wx, -42, 88, 22, night ? '#1b2638' : '#b4d6e8');
        rect(wx + 42, -42, 3, 22, '#374151');
      }
      drawCeilingLightStrip(190, -10, 128, '#fff7ed', '#fdba7433');
      drawCeilingLightStrip(480, -10, 128, '#fff7ed', '#fdba7433');
    },
    drawFloor() {
      for (let i = 0; i < 20; i++) {
        ground(90 + i * 24, 174, 12, 8, i % 2 ? '#facc15' : '#1f2937');
      }
      ground(440, 84, 160, 120, '#37415155');
    },
  });

  const layers: RoomLayer[] = [];
  for (const item of f.interior.furniture) {
    const { id, x, y, w, d, u, v } = footBox(item);
    layers.push({
      y,
      paint: () => {
        if (id === 'ind_line') {
          shade(u + w * 0.45, v, w * 0.85, d * 0.36, 0.5);
          box(x, y, w, d, 26, '#3f3f46', '#1f2937', '#27272a');
          // Conveyor rollers & moving parts
          const shift = Math.floor(t * 24) % 36;
          for (let rx = u + 8; rx < u + w - 12; rx += 18) {
            rect(rx, v - 30, 6, 4, '#94a3b8');
          }
          for (let px = 0; px < 4; px++) {
            const ox = u + 16 + ((px * 68 + shift) % Math.max(40, w - 36));
            rect(ox, v - 40, 22, 12, px % 2 ? '#fb923c' : '#22c55e');
            rect(ox + 4, v - 37, 14, 5, '#fef3c7');
          }
          // Overhead gantry lamps
          for (let gx = 40; gx < w - 20; gx += 100) {
            rect(u + gx, v - 62, 4, 34, '#64748b');
            rect(u + gx - 10, v - 64, 24, 5, '#fb923c');
          }
        } else if (id === 'ind_crates') {
          shade(u + w * 0.45, v, w * 0.85, d * 0.36, 0.48);
          box(x, y, w * 0.52, d * 0.55, 42, '#9a6536', '#d6a46c', '#694322');
          box(x + w * 0.46, y - 6, w * 0.5, d * 0.5, 52, '#825025', '#c89259', '#573417');
          rect(u + 14, v - 34, 20, 8, '#fef3c7');
          rect(u + w * 0.54, v - 44, 20, 8, '#fde047');
        } else if (id === 'ind_punch') {
          shade(u + w * 0.45, v, w * 0.85, d * 0.36, 0.44);
          box(x, y, w, d, 52, '#1e3a5f', '#3b82f6', '#0f2340');
          rect(u + 8, v - 46, w - 16, 18, '#0c1f38');
          textAt('招工 / 考勤', u + w * 0.5, v - 34, 8, '#fde047');
          rect(u + 14, v - 22, 22, 12, '#cbd5e1');
          rect(u + 18, v - 19, 14, 6, '#22c55e');
        }
      },
    });
  }
  drawRoomFurnitureAndActors(f, g, t, layers, { multiplyDay: '#f7f5f0', multiplyNight: '#b4bcc8' });
}

/** 江岸码头 · 集装箱仓库与鱼塘（户外） */
export function renderDockSuburbRoom(f: InteriorRenderInput, tx: number, ty: number, wet: boolean): void {
  const { g, t, night } = beginRoomCanvas(f, tx, ty, wet);
  drawRoomShell(g, t, {
    backdrop: '#081421',
    floorBase: '#5d6b75',
    floorAlt: '#4f5c66',
    floorGrid: 'concrete',
    wallBase: '#334155',
    wallTop: '#f59e0b',
    wallTrim: '#94a3b8',
    sideWallBase: '#3d4c59',
    sideWallTop: '#94a3b8',
    sideWallShade: '#1f2933',
    exitMatBorder: '#0e7490',
    exitMatFill: '#38bdf8',
    exitTextColor: '#e0f7ff',
    outdoor: true,
    skyTop: night ? '#06101f' : '#1e4a75',
    skyBottom: night ? '#152e4a' : '#7eb6d4',
    horizonColor: '#1b3e57',
    night,
    wet,
    drawWall() {
      // Distant river band & red/yellow gantry cranes
      rect(28, -8, 636, 40, night ? '#0d263d' : '#2a6f97');
      for (const cx of [140, 460]) {
        rect(cx, -108, 12, 114, '#c2410c');
        rect(cx - 48, -94, 118, 9, '#f59e0b');
        rect(cx + 38, -85, 2, 46, '#cbd5e1');
      }
      // Mooring bollards along back pier edge
      for (let bx = 74; bx < 620; bx += 96) {
        rect(bx, 18, 10, 14, '#1e293b');
        rect(bx - 2, 16, 14, 4, '#f59e0b');
      }
      halo(340, -10, 90, '#7dd3fc28', 0.45);
    },
    drawFloor() {
      // Yellow caution stripe along fishing pond edge
      ground(438, 148, 8, 130, '#facc1588');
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
          box(x, y, w * 0.56, d, 58, '#1d4ed8', '#3b82f6', '#1e3a8a');
          box(x + w * 0.54, y - 4, w * 0.46, d * 0.9, 54, '#b91c1c', '#ef4444', '#7f1d1d');
          for (let cx = u + 8; cx < u + w * 0.52; cx += 12) rect(cx, v - 54, 3, 50, '#1e40af');
          for (let cx = u + w * 0.58; cx < u + w - 8; cx += 12) rect(cx, v - 52, 3, 48, '#991b1b');
          textAt('DOCK-04', u + w * 0.28, v - 26, 9, '#dbeafe');
        } else if (id === 'dock_wh') {
          shade(u + w * 0.45, v, w * 0.85, d * 0.36, 0.46);
          box(x, y, w, d, 48, '#334155', '#475569', '#1e293b');
          rect(u + 6, v - 46, w - 12, 11, '#0f172a');
          textAt('夜间调度台', u + w * 0.5, v - 37, 9, '#fbbf24');
          rect(u + 16, v - 30, w - 32, 18, '#fef08a44');
          rect(u + w * 0.5 - 4, v - 54, 8, 8, '#fde047');
          halo(u + w * 0.5, v - 48, 56, '#fef08a38', 0.5);
        } else if (id === 'dock_pond') {
          // Deep river bay fishing pond flush with stone embankment
          box(x, y, w, d, 4, '#475569', '#94a3b8', '#334155');
          ground(x + 5, y - d + 5, w - 10, d - 10, night ? '#0a334a' : '#125a7a', 5);
          for (let i = 0; i < 14; i++) {
            const rx = x + 12 + ((i * 31 + Math.floor(t * 16)) % Math.max(20, w - 36));
            const ry = y - 10 - ((i * 17) % Math.max(20, d - 20));
            ground(rx, ry, 14, 2, '#7dd3fc99', 6);
          }
          // Fishing bucket & resting rod beside embankment
          rect(u + 10, v - 16, 12, 12, '#0284c7');
          rect(u + 24, v - 26, 2, 22, '#d97706');
        }
      },
    });
  }
  drawRoomFurnitureAndActors(f, g, t, layers, { multiplyDay: '#f2f7fa', multiplyNight: '#9bb3cc' });
}

/** 商业街 · 潮牌精品百货馆 */
export function renderCommercialStreetRoom(f: InteriorRenderInput, tx: number, ty: number, wet: boolean): void {
  const { g, t, night } = beginRoomCanvas(f, tx, ty, wet);
  drawRoomShell(g, t, {
    backdrop: '#120d21',
    floorBase: '#2d3147',
    floorAlt: '#383d59',
    floorGrid: 'marble',
    floorAccent: '#2ae8dc38',
    wallBase: '#1d1d38',
    wallTop: '#121226',
    wallTrim: '#ff3e8a',
    wainscot: '#29274c',
    wainscotLine: '#2ae8dc',
    sideWallBase: '#22213d',
    sideWallTop: '#ff3e8a',
    sideWallShade: '#131224',
    exitMatBorder: '#2ae8dc',
    exitMatFill: '#8b1e55',
    exitTextColor: '#ffffff',
    night,
    wet,
    signs: [
      { u: 162, w: 146, label: '潮牌盲盒橱窗', bg: '#4c1d95', border: '#ff3e8a', fg: '#fce7f3', size: 13 },
      { u: 348, w: 170, label: '东桥百货 · 潮馆', bg: '#1e1b4b', border: '#2ae8dc', fg: '#7dfcf0', size: 15 },
      { u: 534, w: 144, label: '铁馆健身 · 奶茶', bg: '#0f2f2b', border: '#4ade80', fg: '#bbf7d0', size: 13 },
    ],
    drawWall() {
      // Glowing fashion showcase LED panels
      for (const [wx, col] of [
        [278, '#ff3e8a'],
        [374, '#2ae8dc'],
      ] as const) {
        rect(wx, -44, 62, 54, '#0f172a');
        rect(wx + 2, -42, 58, 50, col + '33');
        rect(wx + 18, -30, 26, 26, col);
      }
      drawCeilingLightStrip(172, -10, 96, '#fce7f3', '#ff3e8a33');
      drawCeilingLightStrip(524, -10, 96, '#dcfce7', '#2ae8dc33');
    },
    drawFloor() {
      ground(260, 146, 128, 12, '#ff3e8a44');
      ground(260, 286, 128, 12, '#2ae8dc44');
    },
  });

  const layers: RoomLayer[] = [];
  for (const item of f.interior.furniture) {
    const { id, x, y, w, d, u, v } = footBox(item);
    layers.push({
      y,
      paint: () => {
        if (id === 'cm_show') {
          shade(u + w * 0.45, v, w * 0.85, d * 0.36, 0.45);
          box(x, y, w, d, 58, '#3b1c69', '#ec4899', '#1e1b4b');
          rect(u + 6, v - 52, w - 12, 42, '#bae6fd33');
          for (let row = 0; row < 2; row++) {
            const sy = v - 16 - row * 19;
            rect(u + 8, sy, w - 16, 2, '#f472b6');
            for (let k = 0; k < 5; k++) {
              rect(u + 14 + k * 28, sy - 11, 14, 11, k % 2 ? '#2ae8dc' : '#facc15');
            }
          }
          halo(u + w * 0.5, v - 32, 60, '#ff3e8a33', 0.45);
        } else if (id === 'cm_gym') {
          shade(u + w * 0.45, v, w * 0.85, d * 0.36, 0.45);
          box(x, y, w, d, 18, '#1e293b', '#334155', '#0f172a');
          rect(u + 2, v - 18, w - 4, 2, '#4ade80');
          // Treadmill & barbell rack
          for (const txOff of [14, 62]) {
            rect(u + txOff, v - 44, 28, 6, '#0f172a');
            rect(u + txOff + 4, v - 40, 20, 14, '#4ade80');
            rect(u + txOff + 2, v - 26, 24, 10, '#334155');
          }
          rect(u + 106, v - 46, 36, 3, '#cbd5e1');
          rect(u + 104, v - 52, 6, 15, '#111827');
          rect(u + 138, v - 52, 6, 15, '#111827');
        } else if (id === 'cm_tea') {
          shade(u + w * 0.45, v, w * 0.85, d * 0.36, 0.42);
          box(x, y, w, d, 26, '#be185d', '#fce7f3', '#831843');
          rect(u + 4, v - 22, w - 8, 3, '#2ae8dc');
          textAt('生椰拿铁', u + w * 0.5, v - 11, 9, '#fef08a');
          for (let i = 0; i < 4; i++) {
            rect(u + 12 + i * 24, v - 36, 9, 10, i % 2 ? '#2ae8dc' : '#fde047');
          }
        }
      },
    });
  }
  drawRoomFurnitureAndActors(f, g, t, layers, { multiplyDay: '#f3eef8', multiplyNight: '#b5a8c9' });
}

/** 技能培训中心 · 阶梯教室 */
export function renderTrainingCenterRoom(f: InteriorRenderInput, tx: number, ty: number, wet: boolean): void {
  const { g, t, night } = beginRoomCanvas(f, tx, ty, wet);
  drawRoomShell(g, t, {
    backdrop: '#0d1624',
    floorBase: '#c8cfda',
    floorAlt: '#bac3d0',
    floorGrid: 'wood',
    wallBase: '#dbe4f0',
    wallTop: '#8aa0bf',
    wallTrim: '#2563eb',
    wainscot: '#64748b',
    wainscotLine: '#38bdf8',
    sideWallBase: '#b8c4d6',
    sideWallTop: '#eff4fa',
    sideWallShade: '#667891',
    exitMatBorder: '#1e3a8a',
    exitMatFill: '#60a5fa',
    exitTextColor: '#eff6ff',
    night,
    wet,
    signs: [
      { u: 348, w: 224, label: '东桥技能培训 · 阶梯教室', bg: '#1e3a5f', border: '#38bdf8', fg: '#f0f9ff', size: 14 },
    ],
    drawWall() {
      // Motivational skill posters positioned cleanly outside the blackboard footprint
      for (const [px, col, label] of [
        [62, '#0284c7', '编程'],
        [572, '#d97706', '财务'],
      ] as const) {
        rect(px, -46, 56, 40, col);
        rect(px + 4, -42, 48, 32, '#f8fafc');
        textAt(label, px + 28, -21, 11, col);
      }
      drawCeilingLightStrip(190, -10, 128);
      drawCeilingLightStrip(480, -10, 128);
    },
  });

  const layers: RoomLayer[] = [];
  for (const item of f.interior.furniture) {
    const { id, x, y, w, d, u, v } = footBox(item);
    layers.push({
      y,
      paint: () => {
        if (id === 'tr_board') {
          shade(u + w * 0.45, v, w * 0.85, d * 0.36, 0.42);
          box(x, y, w, d, 68, '#065f46', '#10b981', '#064e3b');
          rect(u + 8, v - 62, w * 0.56, 48, '#064e3b');
          rect(u + 16, v - 50, 120, 3, '#d1fae5');
          rect(u + 16, v - 40, 96, 3, '#a7f3d0');
          rect(u + 16, v - 30, 144, 3, '#6ee7b7');
          // Projection screen on right half
          rect(u + w * 0.62, v - 62, w * 0.33, 46, '#f8fafc');
          textAt('11项核心技能', u + w * 0.785, v - 35, 11, '#1e3a8a');
        } else if (id === 'tr_desks_l' || id === 'tr_desks_r') {
          drawDeskWorkstation(x, y, w, d, '#cbd5e1', id === 'tr_desks_l' ? '#1e3a5f' : '#334155', '#0f172a', 22);
          for (let i = 0; i < 3; i++) {
            const dx = u + 16 + i * 52;
            if (id === 'tr_desks_l') {
              drawDisplayMonitor(dx, v - 40, 32, 16, '#0c2438', '#38bdf8');
            } else {
              rect(dx + 8, v - 34, 4, 12, '#94a3b8');
              rect(dx + 5, v - 38, 10, 5, '#fbbf24');
              rect(dx + 18, v - 27, 16, 5, '#fef3c7');
            }
            drawStool(dx + 16, v + 10, '#2563eb');
          }
        }
      },
    });
  }
  drawRoomFurnitureAndActors(f, g, t, layers, { multiplyDay: '#fcfdfe', multiplyNight: '#b6c0cf' });
}

/** 市中心广场 · 城市演播大厅 */
export function renderCityPlazaRoom(f: InteriorRenderInput, tx: number, ty: number, wet: boolean): void {
  const { g, t, night } = beginRoomCanvas(f, tx, ty, wet);
  drawRoomShell(g, t, {
    backdrop: '#0d0c1c',
    floorBase: '#23283d',
    floorAlt: '#2e3552',
    floorGrid: 'marble',
    floorAccent: '#2ae8dc30',
    wallBase: '#15192e',
    wallTop: '#0b0e1c',
    wallTrim: '#2ae8dc',
    wainscot: '#1f2342',
    wainscotLine: '#ff3e8a',
    sideWallBase: '#1b2038',
    sideWallTop: '#2ae8dc',
    sideWallShade: '#0d101f',
    exitMatBorder: '#2ae8dc',
    exitMatFill: '#3b1d5e',
    exitTextColor: '#ffffff',
    night,
    wet,
    signs: [
      { u: 348, w: 224, label: '市中心广场 · 城市演播大厅', bg: '#1e1b4b', border: '#2ae8dc', fg: '#ffffff', size: 15 },
    ],
    drawWall() {
      // Lighting truss & spotlights
      rect(60, -48, 574, 6, '#334155');
      for (const sx of [160, 280, 420, 540]) {
        rect(sx - 6, -42, 12, 10, '#0f172a');
        rect(sx - 4, -32, 8, 4, sx % 240 === 160 ? '#2ae8dc' : '#ff3e8a');
        halo(sx, -24, 52, sx % 240 === 160 ? '#2ae8dc38' : '#ff3e8a38', 0.45);
      }
      drawPendantLamp(348, -22, '#1e1b4b', '#7dfcf0', '#2ae8dc44');
    },
    drawFloor() {
      ground(160, 174, 326, 8, '#2ae8dc44');
      ground(160, 284, 326, 8, '#ff3e8a38');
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
          // Raised broadcast deck
          box(x, y, w, d, 14, '#312e81', '#1e1b4b', '#0f172a');
          rect(u + 2, v - 14, w - 4, 3, '#2ae8dc');
          // Giant curved LED backdrop screen
          box(x + 24, y - d + 12, w - 48, 8, 54, '#0f172a', '#1e293b', '#020617', 14);
          rect(u + 34, v - 62, w - 68, 42, '#0b1e3b');
          rect(u + 42, v - 56, 46, 16, '#ef4444');
          textAt('LIVE ●', u + 65, v - 44, 10, '#ffffff');
          textAt('东桥都市频道', u + w * 0.5 + 16, v - 36, 13, '#7dfcf0');
          // Studio camera on tripod at stage left
          rect(u + 26, v - 32, 16, 12, '#334155');
          rect(u + 32, v - 20, 4, 10, '#64748b');
        } else if (id === 'cp_fount') {
          box(x, y, w, d, 7, '#334155', '#64748b', '#1e293b');
          ground(x + 5, y - d + 5, w - 10, d - 10, '#0284c7', 8);
          const jet = 14 + Math.sin(t * 6) * 5;
          rect(u + w * 0.5 - 3, v - 12 - jet, 6, jet + 4, '#bae6fd');
          halo(u + w * 0.5, v - 18, 46, '#2ae8dc44', 0.5);
        } else if (id === 'cp_booth') {
          shade(u + w * 0.45, v, w * 0.85, d * 0.36, 0.42);
          box(x, y, w, d, 26, '#78350f', '#fde68a', '#451a03');
          textAt('快闪咖啡', u + w * 0.5, v - 12, 9, '#fef3c7');
          rect(u + 16, v - 40, 16, 14, '#cbd5e1');
          rect(u + 44, v - 35, 10, 9, '#f8fafc');
        }
      },
    });
  }
  drawRoomFurnitureAndActors(f, g, t, layers, { multiplyDay: '#f0f0f8', multiplyNight: '#adb0c9' });
}
