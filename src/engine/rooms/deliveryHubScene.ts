import type { InteriorRenderInput } from '../interiorRenderer';
import {
  beginRoomCanvas,
  box,
  drawCeilingLightStrip,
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
 * 蓝黄骑士 · 外卖站点（独立配送站场景，与酒吧/码头彻底解耦）
 * 工业浅灰蓝环氧地坪 + 黄黑安全通道标线 + 蓝黄钢板墙 + 半开卷帘门 + 全城派单大屏 + 恒温取餐架 + 自助换电柜 + 骑手长椅。
 */
export function renderDeliveryHubRoom(
  f: InteriorRenderInput,
  tx: number,
  ty: number,
  wet: boolean,
): void {
  const { g, t, night } = beginRoomCanvas(f, tx, ty, wet);

  drawRoomShell(g, t, {
    backdrop: '#0e1722',
    floorBase: '#7c8e99',
    floorAlt: '#70828d',
    floorGrid: 'concrete',
    wallBase: '#204564',
    wallTop: '#163047',
    wallTrim: '#facc15',
    wainscot: '#e6b822',
    wainscotLine: '#163047',
    sideWallBase: '#294c68',
    sideWallTop: '#d7e2e8',
    sideWallShade: '#193246',
    exitMatBorder: '#272a30',
    exitMatFill: '#facc15',
    exitTextColor: '#fef08a',
    night,
    wet,
    signs: [
      { u: 162, w: 148, label: '取餐 · 装备架', bg: '#163b5a', border: '#facc15', fg: '#fef08a', size: 14 },
      { u: 348, w: 176, label: '蓝黄骑士 · 配送站', bg: '#facc15', border: '#12293d', fg: '#0f2436', size: 15 },
      { u: 536, w: 148, label: '自助换电柜区', bg: '#124e63', border: '#4ade80', fg: '#bbf7d0', size: 14 },
    ],
    drawWall() {
      // Corrugated steel lines on upper wall
      for (let wx = 40; wx < 650; wx += 22) {
        rect(wx, -100, 2, 76, '#18364e');
      }
      // Semi-open metal roll-up garage door hint on left back wall
      rect(62, -46, 110, 82, night ? '#1b2738' : '#7ea8c9');
      for (let sl = 0; sl < 5; sl++) {
        rect(60, -46 + sl * 7, 114, 6, sl % 2 ? '#5d6b75' : '#72828d');
      }
      rect(60, -11, 114, 3, '#facc15');
      // Helmet & raincoat pegboard on right side
      rect(520, -42, 92, 42, '#1b354d');
      for (let i = 0; i < 4; i++) {
        const hx = 532 + i * 21;
        rect(hx, -32, 12, 11, i % 2 ? '#facc15' : '#38bdf8');
        rect(hx + 2, -26, 8, 4, '#0f172a');
      }
      // Industrial fluorescent strip lights
      drawCeilingLightStrip(172, -12, 108, '#f0fbff', '#bfefff38');
      drawCeilingLightStrip(348, -12, 126, '#f0fbff', '#bfefff38');
      drawCeilingLightStrip(524, -12, 108, '#f0fbff', '#bfefff38');
    },
    drawFloor() {
      // Yellow/black safety walkway lane & e-bike parking bay outlines
      for (let s = 0; s < 14; s++) {
        ground(180 + s * 20, 326, 10, 10, s % 2 ? '#facc15' : '#1e293b');
      }
      ground(260, 134, 132, 232, '#5c728044');
      // E-bike parking box painted on right apron
      ground(486, 304, 114, 64, '#243a4d30');
      ground(486, 304, 114, 3, '#facc15aa');
      ground(486, 365, 114, 3, '#facc15aa');
      ground(486, 304, 3, 64, '#facc15aa');
      ground(597, 304, 3, 64, '#facc15aa');
      // Parked yellow/blue delivery box stacks near walls (not coffee cartons!)
      for (const [bx, by, col] of [
        [80, 96, '#facc15'],
        [114, 96, '#0284c7'],
        [564, 96, '#facc15'],
      ] as const) {
        box(bx, by, 28, 22, 22, col, '#e2e8f0', '#1e293b');
      }
      // Subtle bay lighting on epoxy floor
      halo(346, 104, 120, '#8fe8ff28', 0.45);
    },
  });

  const layers: RoomLayer[] = [];

  for (const item of f.interior.furniture) {
    const { id, x, y, w, d, u, v } = footBox(item);
    layers.push({
      y,
      paint: () => {
        if (id === 'del_screen') {
          // Large city dispatch command screen with animated route dots & urgent order rows
          shade(u + w * 0.45, v - 1, w * 0.85, d * 0.36, 0.48);
          box(x, y, w, d, 64, '#1e293b', '#334155', '#0f172a');
          rect(u + 6, v - 59, w - 12, 42, '#0a1f33');
          rect(u + 8, v - 57, w - 16, 8, '#0e7490');
          textAt('全城派单调度 · LIVE', u + w * 0.5, v - 50, 9, '#fef08a');
          // Map grid on left half of screen
          for (let gRow = 0; gRow < 3; gRow++) {
            rect(u + 10, v - 44 + gRow * 9, w * 0.44, 1, '#1e4b6b');
          }
          for (let gCol = 0; gCol < 4; gCol++) {
            rect(u + 16 + gCol * 22, v - 47, 1, 26, '#1e4b6b');
          }
          const pulse = Math.sin(t * 4) > 0;
          rect(u + 24, v - 38, 5, 5, pulse ? '#facc15' : '#4ade80');
          rect(u + 58, v - 30, 5, 5, '#4ade80');
          rect(u + 74, v - 41, 5, 5, pulse ? '#f97316' : '#facc15');
          // Order feed rows on right half
          for (let i = 0; i < 4; i++) {
            const ry = v - 45 + i * 7;
            rect(u + w * 0.54, ry, w * 0.36, 4, i === 0 ? '#facc15' : '#38bdf8');
          }
          // Bottom desk shelf strip
          rect(u + 6, v - 14, w - 12, 10, '#0f2d45');
          halo(u + w * 0.5, v - 38, 72, '#38bdf833', 0.45);
        } else if (id === 'del_rack') {
          // Insulated thermal pickup shelves with yellow & blue delivery bags
          shade(u + w * 0.45, v - 1, w * 0.85, d * 0.38, 0.46);
          box(x, y, w, d, 56, '#334155', '#475569', '#1e293b');
          for (let row = 0; row < 3; row++) {
            const sy = v - 12 - row * 16;
            rect(u + 4, sy, w - 8, 3, '#cbd5e1');
            rect(u + 6, sy - 11, 20, 11, row % 2 === 0 ? '#facc15' : '#0284c7');
            rect(u + 10, sy - 9, 12, 3, '#0f172a');
            if (w > 64) {
              rect(u + 34, sy - 12, 22, 12, row % 2 === 0 ? '#0284c7' : '#facc15');
              rect(u + 38, sy - 9, 14, 3, '#f8fafc');
            }
            if (w > 88) {
              rect(u + 64, sy - 11, 18, 11, '#ea580c');
            }
          }
          rect(u + 4, v - 56, w - 8, 8, '#facc15');
          textAt('A1 · A2 取餐', u + w * 0.5, v - 49, 8, '#0f172a');
        } else if (id === 'del_battery') {
          // Self-service battery swap cabinet with green/amber charging bay LEDs
          shade(u + w * 0.45, v - 1, w * 0.85, d * 0.38, 0.48);
          box(x, y, w, d, 62, '#0b5d8a', '#1e88b8', '#083a57');
          rect(u + 4, v - 62, w - 8, 10, '#facc15');
          textAt('自助换电柜', u + w * 0.5, v - 54, 8, '#0f2436');
          // 4 rows x 3 cols battery slots
          for (let row = 0; row < 4; row++) {
            for (let col = 0; col < 3; col++) {
              const bw = Math.floor((w - 20) / 3);
              const bx = u + 6 + col * (bw + 3);
              const by = v - 48 + row * 11;
              rect(bx, by, bw, 9, '#0f293b');
              const ready = (row * 3 + col) % 3 !== 1;
              rect(bx + 2, by + 3, 5, 3, ready ? '#4ade80' : '#fb923c');
              rect(bx + bw - 6, by + 2, 3, 5, '#64748b');
            }
          }
          halo(u + w * 0.5, v - 26, 46, '#4ade8028', 0.4);
        } else if (id === 'del_bench') {
          // Rider rest bench with yellow & blue helmets resting beside it
          shade(u + w * 0.45, v, w * 0.82, d * 0.34, 0.42);
          rect(u + 8, v - 10, 4, 10, '#1e293b');
          rect(u + w - 12, v - 10, 4, 10, '#1e293b');
          box(x, y, w, d - 4, 11, '#334155', '#94a3b8', '#1e293b', 5);
          for (let s = 0; s < 3; s++) {
            ground(x + 4, y - d + 8 + s * 8, w - 8, 5, '#475569', 17);
          }
          // Rider helmets resting on bench edge
          rect(u + 16, v - 26, 14, 11, '#facc15');
          rect(u + 18, v - 21, 10, 4, '#0f172a');
          rect(u + w - 34, v - 26, 14, 11, '#0284c7');
          rect(u + w - 32, v - 21, 10, 4, '#0f172a');
        }
      },
    });
  }

  drawRoomFurnitureAndActors(f, g, t, layers, {
    multiplyDay: '#f4f8fb',
    multiplyNight: '#aebccb',
    extraGlow() {
      halo(346, 52, 130, '#38bdf822', 0.45);
      halo(540, 120, 90, '#4ade8020', 0.4);
    },
  });
}
