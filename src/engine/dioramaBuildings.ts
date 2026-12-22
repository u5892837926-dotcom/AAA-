import type { DayPhase, LocationDef, MapId, RoadNetworkDef } from '../types/game';
import {
  getPerspectiveDepthScale,
  HORIZON_TOP_PCT,
  projectWorldPoint,
  projectWorldUnclamped,
} from './perspective';
import { getLocationOpenStatus } from './worldClock';

export interface DioramaBuildingSpec {
  id: string;
  locationId: string;
  /** Bounds in 0..100 world percentage */
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  /** Y coordinate in world% used for Y-sorting (front ground line y2) */
  yAnchor: number;
  /** Visual extrusion height in % (raised ~1.5x+ so character <= 1/3 building height) */
  heightPct: number;
  style:
    | 'harbor'
    | 'factory'
    | 'skyscraper'
    | 'plaza_fountain'
    | 'campus'
    | 'training'
    | 'old_town'
    | 'mall_left'
    | 'mall_right'
    | 'hospital'
    | 'police'
    | 'tenement'
    | 'night_market'
    | 'villa'
    | 'park_gazebo'
    | 'stadium'
    | 'apartment'
    | 'delivery'
    | 'club'
    | 'scrap'
    | 'tavern';
  wallColor: string;
  wallShade: string;
  roofColor: string;
  roofRim: string;
  neonColor: string;
  labelSign?: string;
}

export interface DioramaPropSpec {
  id: string;
  x: number;
  y: number;
  kind: 'sakura' | 'pine' | 'planter' | 'lamp' | 'arch' | 'lantern_post';
  heightPx: number;
  radiusPct: number;
}

export const DIORAMA_BUILDINGS: Record<MapId, DioramaBuildingSpec[]> = {
  business: [
    {
      id: 'b_dock',
      locationId: 'dock_suburb',
      x1: 2,
      y1: 5,
      x2: 26,
      y2: 15,
      yAnchor: 15,
      heightPct: 14,
      style: 'harbor',
      wallColor: '#1e3a5f',
      wallShade: '#0f2540',
      roofColor: '#334155',
      roofRim: '#38bdf8',
      neonColor: '#06b6d4',
      labelSign: '码头仓库',
    },
    {
      id: 'b_ind',
      locationId: 'industrial_park',
      x1: 12,
      y1: 20,
      x2: 29,
      y2: 35,
      yAnchor: 35,
      heightPct: 15.5,
      style: 'factory',
      wallColor: '#3f3f46',
      wallShade: '#27272a',
      roofColor: '#52525b',
      roofRim: '#fb923c',
      neonColor: '#f59e0b',
      labelSign: '智造工园',
    },
    {
      id: 'b_cbd_west',
      locationId: 'cbd_office',
      x1: 39,
      y1: 2,
      x2: 49,
      y2: 23,
      yAnchor: 23,
      heightPct: 24,
      style: 'skyscraper',
      wallColor: '#1e3a5f',
      wallShade: '#0f172a',
      roofColor: '#334155',
      roofRim: '#38bdf8',
      neonColor: '#2ae8dc',
      labelSign: 'CBD',
    },
    {
      id: 'b_cbd_east',
      locationId: 'cbd_office',
      x1: 52,
      y1: 3,
      x2: 63,
      y2: 23,
      yAnchor: 23,
      heightPct: 26.5,
      style: 'skyscraper',
      wallColor: '#172554',
      wallShade: '#090d16',
      roofColor: '#1e293b',
      roofRim: '#fbbf24',
      neonColor: '#fbbf24',
      labelSign: '金融塔',
    },
    {
      id: 'b_plaza_fountain',
      locationId: 'city_plaza',
      x1: 47,
      y1: 26.5,
      x2: 55,
      y2: 31.5,
      yAnchor: 31.5,
      heightPct: 6,
      style: 'plaza_fountain',
      wallColor: '#38bdf8',
      wallShade: '#0284c7',
      roofColor: '#7dd3fc',
      roofRim: '#e0f2fe',
      neonColor: '#2ae8dc',
    },
    {
      id: 'b_univ',
      locationId: 'university_town',
      x1: 73,
      y1: 5,
      x2: 86,
      y2: 28,
      yAnchor: 28,
      heightPct: 16.5,
      style: 'campus',
      wallColor: '#7c2d12',
      wallShade: '#431407',
      roofColor: '#b45309',
      roofRim: '#fde68a',
      neonColor: '#fbbf24',
      labelSign: '大学城',
    },
    {
      id: 'b_train',
      locationId: 'training_center',
      x1: 88,
      y1: 11,
      x2: 99,
      y2: 34,
      yAnchor: 34,
      heightPct: 15.5,
      style: 'training',
      wallColor: '#1e293b',
      wallShade: '#0f172a',
      roofColor: '#3b82f6',
      roofRim: '#93c5fd',
      neonColor: '#38bdf8',
      labelSign: '技能中心',
    },
    {
      id: 'b_oldtown',
      locationId: 'old_town',
      x1: 2,
      y1: 48,
      x2: 29,
      y2: 67,
      yAnchor: 67,
      heightPct: 16,
      style: 'old_town',
      wallColor: '#57534e',
      wallShade: '#292524',
      roofColor: '#44403c',
      roofRim: '#d6d3d1',
      neonColor: '#f59e0b',
      labelSign: '老城当铺',
    },
    {
      id: 'b_mall_l',
      locationId: 'commercial_street',
      x1: 38.5,
      y1: 48,
      x2: 47.5,
      y2: 67,
      yAnchor: 67,
      heightPct: 19,
      style: 'mall_left',
      wallColor: '#312e81',
      wallShade: '#1e1b4b',
      roofColor: '#4338ca',
      roofRim: '#ff3e8a',
      neonColor: '#ff3e8a',
      labelSign: '百货',
    },
    {
      id: 'b_mall_r',
      locationId: 'commercial_street',
      x1: 54.5,
      y1: 48,
      x2: 63.5,
      y2: 67,
      yAnchor: 67,
      heightPct: 19,
      style: 'mall_right',
      wallColor: '#1e293b',
      wallShade: '#0f172a',
      roofColor: '#0f766e',
      roofRim: '#2ae8dc',
      neonColor: '#2ae8dc',
      labelSign: '潮玩街',
    },
    {
      id: 'b_hosp',
      locationId: 'hospital',
      x1: 72.5,
      y1: 48,
      x2: 85.5,
      y2: 67,
      yAnchor: 67,
      heightPct: 18,
      style: 'hospital',
      wallColor: '#cbd5e1',
      wallShade: '#64748b',
      roofColor: '#e2e8f0',
      roofRim: '#ef4444',
      neonColor: '#4ade80',
      labelSign: '中心医院',
    },
    {
      id: 'b_police',
      locationId: 'police_station',
      x1: 88.5,
      y1: 48,
      x2: 99,
      y2: 67,
      yAnchor: 67,
      heightPct: 16,
      style: 'police',
      wallColor: '#1e3a8a',
      wallShade: '#172554',
      roofColor: '#1d4ed8',
      roofRim: '#93c5fd',
      neonColor: '#3b82f6',
      labelSign: '派出所',
    },
    {
      id: 'b_village',
      locationId: 'urban_village',
      x1: 2,
      y1: 80,
      x2: 29,
      y2: 96,
      yAnchor: 96,
      heightPct: 21,
      style: 'tenement',
      wallColor: '#475569',
      wallShade: '#1e293b',
      roofColor: '#1e40af',
      roofRim: '#fbbf24',
      neonColor: '#ffb703',
      labelSign: '城中村',
    },
    {
      id: 'b_market',
      locationId: 'night_market',
      x1: 39,
      y1: 81,
      x2: 64,
      y2: 96,
      yAnchor: 96,
      heightPct: 14,
      style: 'night_market',
      wallColor: '#7f1d1d',
      wallShade: '#450a0a',
      roofColor: '#dc2626',
      roofRim: '#fef08a',
      neonColor: '#ffb703',
      labelSign: '不夜食街',
    },
  ],
  living: [
    {
      id: 'l_villa',
      locationId: 'upscale_residence',
      x1: 3,
      y1: 5,
      x2: 30,
      y2: 29,
      yAnchor: 29,
      heightPct: 18,
      style: 'villa',
      wallColor: '#e2e8f0',
      wallShade: '#94a3b8',
      roofColor: '#92400e',
      roofRim: '#fbbf24',
      neonColor: '#fbbf24',
      labelSign: '御景华府',
    },
    {
      id: 'l_park_gazebo',
      locationId: 'park',
      x1: 51,
      y1: 14,
      x2: 60,
      y2: 22,
      yAnchor: 22,
      heightPct: 12,
      style: 'park_gazebo',
      wallColor: '#78350f',
      wallShade: '#451a03',
      roofColor: '#059669',
      roofRim: '#6ee7b7',
      neonColor: '#4ade80',
    },
    {
      id: 'l_stadium',
      locationId: 'stadium',
      x1: 75,
      y1: 8,
      x2: 96,
      y2: 28,
      yAnchor: 28,
      heightPct: 14.5,
      style: 'stadium',
      wallColor: '#334155',
      wallShade: '#1e293b',
      roofColor: '#991b1b',
      roofRim: '#fca5a5',
      neonColor: '#38bdf8',
      labelSign: '体育中心',
    },
    {
      id: 'l_lowres',
      locationId: 'low_residence',
      x1: 3,
      y1: 47,
      x2: 19.5,
      y2: 63.5,
      yAnchor: 63.5,
      heightPct: 17.5,
      style: 'apartment',
      wallColor: '#78716c',
      wallShade: '#44403c',
      roofColor: '#57534e',
      roofRim: '#cbd5e1',
      neonColor: '#fbbf24',
      labelSign: '幸福里',
    },
    {
      id: 'l_lowres_b',
      locationId: 'low_residence',
      x1: 25.5,
      y1: 35,
      x2: 37.5,
      y2: 51.5,
      yAnchor: 51.5,
      heightPct: 16.5,
      style: 'apartment',
      wallColor: '#64748b',
      wallShade: '#334155',
      roofColor: '#475569',
      roofRim: '#94a3b8',
      neonColor: '#2ae8dc',
    },
    {
      id: 'l_delivery',
      locationId: 'delivery_hub',
      x1: 44,
      y1: 60.5,
      x2: 55,
      y2: 68.5,
      yAnchor: 68.5,
      heightPct: 14,
      style: 'delivery',
      wallColor: '#0e7490',
      wallShade: '#155e75',
      roofColor: '#22d3ee',
      roofRim: '#fef08a',
      neonColor: '#2ae8dc',
      labelSign: '疾风驿站',
    },
    {
      id: 'l_club',
      locationId: 'club',
      x1: 76.5,
      y1: 41,
      x2: 97,
      y2: 64.5,
      yAnchor: 64.5,
      heightPct: 20.5,
      style: 'club',
      wallColor: '#3b0764',
      wallShade: '#1e1b4b',
      roofColor: '#581c87',
      roofRim: '#ff3e8a',
      neonColor: '#ff3e8a',
      labelSign: 'NEO CLUB',
    },
    {
      id: 'l_waste',
      locationId: 'waste_yard',
      x1: 5,
      y1: 73,
      x2: 33.5,
      y2: 94.5,
      yAnchor: 94.5,
      heightPct: 14,
      style: 'scrap',
      wallColor: '#3f6212',
      wallShade: '#1a2e05',
      roofColor: '#4d7c0f',
      roofRim: '#fde047',
      neonColor: '#4ade80',
      labelSign: '再生回收',
    },
    {
      id: 'l_bar',
      locationId: 'bar',
      x1: 58.5,
      y1: 74.5,
      x2: 79.5,
      y2: 91.5,
      yAnchor: 91.5,
      heightPct: 15,
      style: 'tavern',
      wallColor: '#7c2d12',
      wallShade: '#431407',
      roofColor: '#9a3412',
      roofRim: '#fbbf24',
      neonColor: '#ffb703',
      labelSign: '夜猫酒馆',
    },
  ],
};

export const DIORAMA_PROPS: Record<MapId, DioramaPropSpec[]> = {
  business: [
    { id: 'bp1', x: 35, y: 42.5, kind: 'lamp', heightPx: 34, radiusPct: 2.2 },
    { id: 'bp2', x: 68, y: 42.5, kind: 'lamp', heightPx: 34, radiusPct: 2.2 },
    { id: 'bp3', x: 35, y: 74, kind: 'lamp', heightPx: 34, radiusPct: 2.2 },
    { id: 'bp4', x: 68, y: 74, kind: 'lamp', heightPx: 34, radiusPct: 2.2 },
    { id: 'bp5', x: 51, y: 39.5, kind: 'lamp', heightPx: 34, radiusPct: 2.2 },
    { id: 'bt1', x: 71, y: 35, kind: 'sakura', heightPx: 38, radiusPct: 3.2 },
    { id: 'bt2', x: 93, y: 37.5, kind: 'pine', heightPx: 36, radiusPct: 3.0 },
    { id: 'bt3', x: 41, y: 34, kind: 'sakura', heightPx: 35, radiusPct: 3.0 },
    { id: 'bt4', x: 60, y: 34, kind: 'sakura', heightPx: 35, radiusPct: 3.0 },
    { id: 'bt5', x: 70.5, y: 66, kind: 'pine', heightPx: 36, radiusPct: 3.0 },
    { id: 'bt6', x: 68, y: 88, kind: 'lantern_post', heightPx: 34, radiusPct: 2.4 },
    { id: 'bt7', x: 34, y: 88, kind: 'lantern_post', heightPx: 34, radiusPct: 2.4 },
  ],
  living: [
    { id: 'lp1', x: 34, y: 22, kind: 'lamp', heightPx: 34, radiusPct: 2.2 },
    { id: 'lp2', x: 19.5, y: 69, kind: 'lamp', heightPx: 34, radiusPct: 2.2 },
    { id: 'lp3', x: 41, y: 83, kind: 'lamp', heightPx: 34, radiusPct: 2.2 },
    { id: 'lp4', x: 70, y: 64.5, kind: 'lamp', heightPx: 34, radiusPct: 2.2 },
    { id: 'lp5', x: 74.5, y: 49, kind: 'lamp', heightPx: 34, radiusPct: 2.2 },
    { id: 'lt1', x: 44, y: 18, kind: 'sakura', heightPx: 39, radiusPct: 3.2 },
    { id: 'lt2', x: 65, y: 18, kind: 'sakura', heightPx: 39, radiusPct: 3.2 },
    { id: 'lt3', x: 47, y: 28, kind: 'pine', heightPx: 37, radiusPct: 3.0 },
    { id: 'lt4', x: 66, y: 30, kind: 'sakura', heightPx: 37, radiusPct: 3.0 },
    { id: 'lt5', x: 31, y: 31, kind: 'sakura', heightPx: 35, radiusPct: 3.0 },
    { id: 'lt6', x: 75, y: 69, kind: 'lantern_post', heightPx: 34, radiusPct: 2.4 },
    { id: 'lt7', x: 52, y: 80, kind: 'pine', heightPx: 36, radiusPct: 3.0 },
  ],
};

function drawProjectedQuad(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  width: number,
  height: number,
  fill: string | CanvasGradient,
  opts?: { southCurbPx?: number; southCurbColor?: string; topHighlight?: string; strokeColor?: string },
) {
  const toPx = (pt: [number, number]): [number, number] => [
    (pt[0] / 100) * width,
    (pt[1] / 100) * height,
  ];
  const tl = toPx(projectWorldUnclamped(x1, y1));
  const tr = toPx(projectWorldUnclamped(x2, y1));
  const br = toPx(projectWorldUnclamped(x2, y2));
  const bl = toPx(projectWorldUnclamped(x1, y2));

  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(tl[0], tl[1]);
  ctx.lineTo(tr[0], tr[1]);
  ctx.lineTo(br[0], br[1]);
  ctx.lineTo(bl[0], bl[1]);
  ctx.closePath();
  ctx.fill();

  if (opts?.southCurbPx && opts.southCurbPx > 0) {
    ctx.fillStyle = opts.southCurbColor ?? '#090d16';
    ctx.beginPath();
    ctx.moveTo(bl[0], bl[1]);
    ctx.lineTo(br[0], br[1]);
    ctx.lineTo(br[0], br[1] + opts.southCurbPx);
    ctx.lineTo(bl[0], bl[1] + opts.southCurbPx);
    ctx.closePath();
    ctx.fill();
  }

  if (opts?.topHighlight) {
    ctx.strokeStyle = opts.topHighlight;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(tl[0], tl[1]);
    ctx.lineTo(tr[0], tr[1]);
    ctx.stroke();
  }

  if (opts?.strokeColor) {
    ctx.strokeStyle = opts.strokeColor;
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
}

function strokePerspectiveSegment(
  ctx: CanvasRenderingContext2D,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  width: number,
  height: number,
  baseStrokeW: number,
  color: string,
  yShiftPx = 0,
) {
  const [sx1, sy1] = projectWorldPoint(ax, ay);
  const [sx2, sy2] = projectWorldPoint(bx, by);
  const dScale = getPerspectiveDepthScale((ay + by) * 0.5);
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1.5, baseStrokeW * dScale);
  ctx.beginPath();
  ctx.moveTo((sx1 / 100) * width, (sy1 / 100) * height + yShiftPx);
  ctx.lineTo((sx2 / 100) * width, (sy2 / 100) * height + yShiftPx);
  ctx.stroke();
}

/**
 * Bake the 3/4 oblique projective HD-2D panorama map (or procedural fallback slab) into an offscreen buffer.
 */
export function bakeDioramaGround(
  mapId: MapId,
  width: number,
  height: number,
  roadNet?: RoadNetworkDef,
  backdropImg?: HTMLImageElement | null,
): HTMLCanvasElement {
  const off = document.createElement('canvas');
  off.width = Math.max(1, Math.round(width));
  off.height = Math.max(1, Math.round(height));
  const ctx = off.getContext('2d');
  if (!ctx) return off;

  const toScreen = (wx: number, wy: number): [number, number] => {
    const p = projectWorldUnclamped(wx, wy);
    return [(p[0] / 100) * off.width, (p[1] / 100) * off.height];
  };

  // 1. Atmospheric Distant Skyline Horizon (top ~11%)
  const horizonPx = (HORIZON_TOP_PCT / 100) * off.height;
  const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonPx + 24);
  skyGrad.addColorStop(0, '#0a1024');
  skyGrad.addColorStop(0.65, '#192647');
  skyGrad.addColorStop(1, '#263459');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, off.width, horizonPx + 24);

  // Subtle distant pixel skyline towers along horizon silhouette
  const skylineHeights = [26, 42, 30, 56, 38, 62, 34, 48, 28, 52, 40, 66, 36, 44, 30];
  const towerW = off.width / skylineHeights.length;
  for (let i = 0; i < skylineHeights.length; i++) {
    const tx = i * towerW;
    const th = skylineHeights[i];
    const ty = Math.max(2, horizonPx + 8 - th);
    ctx.fillStyle = i % 2 === 0 ? '#0d1428' : '#121c36';
    ctx.fillRect(tx, ty, towerW + 1, th + 10);
    ctx.fillStyle = i % 3 === 0 ? 'rgba(56, 189, 248, 0.28)' : 'rgba(251, 191, 36, 0.22)';
    for (let wy = ty + 5; wy < horizonPx + 2; wy += 6) {
      for (let wx = tx + 4; wx < tx + towerW - 6; wx += 7) {
        if ((wx + wy + i) % 3 !== 0) {
          ctx.fillRect(wx, wy, 2, 2);
        }
      }
    }
  }

  // If the AI-painted HD-2D diorama map is loaded, project it scanline-by-scanline through exact 3/4 homography
  if (backdropImg && backdropImg.complete && backdropImg.naturalWidth > 0) {
    const iw = backdropImg.naturalWidth;
    const ih = backdropImg.naturalHeight;
    const strips = 180;
    const toPxProj = (pt: [number, number]): [number, number] => [
      (pt[0] / 100) * off.width,
      (pt[1] / 100) * off.height,
    ];
    ctx.imageSmoothingEnabled = true;

    for (let i = 0; i < strips; i++) {
      const wy0 = (i / strips) * 100;
      const wy1 = ((i + 1) / strips) * 100;
      const sy0 = (wy0 / 100) * ih;
      const sy1 = (wy1 / 100) * ih;
      const sh = Math.max(1, sy1 - sy0);

      const [lx0, dy0] = toPxProj(projectWorldPoint(0, wy0));
      const [rx0] = toPxProj(projectWorldPoint(100, wy0));
      const [, dy1] = toPxProj(projectWorldPoint(0, wy1));
      const dh = Math.max(1, dy1 - dy0 + 0.9);
      const spanW = Math.max(1, rx0 - lx0);

      // Seamless outer skirt flanking edges so left/right borders never clip dark
      if (lx0 > 0) {
        ctx.drawImage(backdropImg, 0, sy0, iw * 0.06, sh, 0, dy0, lx0 + 1, dh);
      }
      if (rx0 < off.width) {
        ctx.drawImage(backdropImg, iw * 0.94, sy0, iw * 0.06, sh, rx0 - 1, dy0, off.width - rx0 + 2, dh);
      }
      ctx.drawImage(backdropImg, 0, sy0, iw, sh, lx0, dy0, spanW, dh);
    }

    // Fill slender bottom margin (sy=98%..100%)
    const [bLx, bDy] = toPxProj(projectWorldPoint(0, 100));
    const [bRx] = toPxProj(projectWorldPoint(100, 100));
    if (bDy < off.height) {
      ctx.drawImage(
        backdropImg,
        0,
        ih * 0.97,
        iw,
        ih * 0.03,
        bLx,
        bDy - 1,
        Math.max(1, bRx - bLx),
        off.height - bDy + 2,
      );
    }
    return off;
  }

  // 2. Outer Boundless Diorama Terrain Skirt (extends past 0..100 so perspective edges fill screen)
  drawProjectedQuad(
    ctx,
    -38,
    0,
    138,
    108,
    off.width,
    off.height,
    mapId === 'business' ? '#131926' : '#121d1c',
  );

  // Perspective radiating cobblestone / pavement grid converging toward northern horizon
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.032)';
  ctx.lineWidth = 1;
  for (let wx = -24; wx <= 124; wx += 4) {
    const pTop = toScreen(wx, 0);
    const pBot = toScreen(wx, 102);
    ctx.beginPath();
    ctx.moveTo(pTop[0], pTop[1]);
    ctx.lineTo(pBot[0], pBot[1]);
    ctx.stroke();
  }
  for (let wy = 4; wy <= 100; wy += 4) {
    const pL = toScreen(-30, wy);
    const pR = toScreen(130, wy);
    ctx.beginPath();
    ctx.moveTo(pL[0], pL[1]);
    ctx.lineTo(pR[0], pR[1]);
    ctx.stroke();
  }

  // 3. District 3D Terrain Plinths & Seawall
  if (mapId === 'business') {
    // Deep Harbor Bay Water spanning outer top-left offscreen edge smoothly
    const waterTop = toScreen(0, 0);
    const waterBot = toScreen(0, 19);
    const waterGrad = ctx.createLinearGradient(0, waterTop[1], 0, waterBot[1]);
    waterGrad.addColorStop(0, '#051529');
    waterGrad.addColorStop(1, '#0d3254');
    drawProjectedQuad(ctx, -38, 0, 30, 19.5, off.width, off.height, waterGrad);

    // Timber Harbor Pier & Extruded Stone Quay Wall with wet water line
    drawProjectedQuad(ctx, -6, 12.5, 28, 17, off.width, off.height, '#4e3724', {
      southCurbPx: 8,
      southCurbColor: '#1f2937',
      topHighlight: 'rgba(253, 230, 138, 0.25)',
    });
    // Timber deck planks in perspective
    ctx.strokeStyle = 'rgba(15, 10, 6, 0.45)';
    ctx.lineWidth = 1.4;
    for (let px = -4; px <= 27; px += 2) {
      const a = toScreen(px, 12.5);
      const b = toScreen(px, 17);
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
      ctx.stroke();
    }

    // CBD Marble Civic Plaza with raised granite edge
    drawProjectedQuad(ctx, 37, 22, 65, 37, off.width, off.height, '#232c44', {
      southCurbPx: 5,
      southCurbColor: '#0e1320',
      topHighlight: 'rgba(125, 211, 252, 0.26)',
      strokeColor: 'rgba(56, 189, 248, 0.24)',
    });

    // University manicured green campus extending slightly off right flank
    drawProjectedQuad(ctx, 72, 2, 134, 37, off.width, off.height, '#183828', {
      southCurbPx: 5,
      southCurbColor: '#0c1f16',
      topHighlight: 'rgba(134, 239, 172, 0.22)',
    });
    // Perspective athletics track oval inside campus
    const trackP = toScreen(93, 20);
    const trackD = getPerspectiveDepthScale(20);
    ctx.strokeStyle = '#991b1b';
    ctx.lineWidth = Math.max(3, 5 * trackD);
    ctx.beginPath();
    ctx.ellipse(trackP[0], trackP[1], off.width * 0.032 * trackD, off.height * 0.044 * trackD, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Old Town warm brick terrace & Commercial plaza
    drawProjectedQuad(ctx, -20, 47, 30, 68, off.width, off.height, '#292228', {
      southCurbPx: 6,
      southCurbColor: '#120e12',
      topHighlight: 'rgba(251, 191, 36, 0.16)',
    });
    drawProjectedQuad(ctx, 37, 47, 65, 68, off.width, off.height, '#202438', {
      southCurbPx: 6,
      southCurbColor: '#0b0e19',
      topHighlight: 'rgba(255, 62, 138, 0.2)',
    });

    // Hospital clean lawn & Police concrete apron
    drawProjectedQuad(ctx, 72, 47, 134, 68, off.width, off.height, '#182b2e', {
      southCurbPx: 6,
      southCurbColor: '#0b1618',
      topHighlight: 'rgba(74, 222, 128, 0.18)',
    });

    // Night Market & Urban Village blocks
    drawProjectedQuad(ctx, -20, 79, 30, 100, off.width, off.height, '#1c1d28', {
      southCurbPx: 5,
      southCurbColor: '#090b12',
    });
    drawProjectedQuad(ctx, 37, 79, 65, 100, off.width, off.height, '#2e1c23', {
      southCurbPx: 5,
      southCurbColor: '#120a0e',
      topHighlight: 'rgba(251, 191, 36, 0.25)',
    });
  } else {
    // Living map: Upscale villa lawn + Central Park + Stadium + outer meadow
    drawProjectedQuad(ctx, -36, 2, 32, 31, off.width, off.height, '#17382b', {
      southCurbPx: 5,
      southCurbColor: '#0a1c15',
      topHighlight: 'rgba(134, 239, 172, 0.24)',
    });
    drawProjectedQuad(ctx, 14, 19, 22, 24, off.width, off.height, '#0891b2', {
      southCurbPx: 2,
      southCurbColor: '#065f75',
      topHighlight: 'rgba(224, 242, 254, 0.45)',
    });

    drawProjectedQuad(ctx, 38, 4, 70, 36, off.width, off.height, '#1a422d', {
      southCurbPx: 5,
      southCurbColor: '#0c2116',
      topHighlight: 'rgba(134, 239, 172, 0.2)',
    });
    const pondP = toScreen(49, 21);
    const pondD = getPerspectiveDepthScale(21);
    ctx.fillStyle = '#0e4a6b';
    ctx.beginPath();
    ctx.ellipse(pondP[0], pondP[1], off.width * 0.056 * pondD, off.height * 0.036 * pondD, 0, 0, Math.PI * 2);
    ctx.fill();

    drawProjectedQuad(ctx, 73, 4, 134, 34, off.width, off.height, '#19352a', {
      southCurbPx: 5,
      southCurbColor: '#0a1b14',
    });
    const stadP = toScreen(85.5, 18);
    const stadD = getPerspectiveDepthScale(18);
    ctx.fillStyle = '#7f1d1d';
    ctx.beginPath();
    ctx.ellipse(stadP[0], stadP[1], off.width * 0.072 * stadD, off.height * 0.068 * stadD, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#15803d';
    ctx.beginPath();
    ctx.ellipse(stadP[0], stadP[1], off.width * 0.048 * stadD, off.height * 0.044 * stadD, 0, 0, Math.PI * 2);
    ctx.fill();

    drawProjectedQuad(ctx, -20, 72, 34, 98, off.width, off.height, '#24231b', {
      southCurbPx: 5,
      southCurbColor: '#100f0b',
    });
    drawProjectedQuad(ctx, 75, 40, 128, 66, off.width, off.height, '#241630', {
      southCurbPx: 5,
      southCurbColor: '#100817',
      topHighlight: 'rgba(255, 62, 138, 0.2)',
    });
    drawProjectedQuad(ctx, 57, 74, 83, 94, off.width, off.height, '#2a1e1a', {
      southCurbPx: 5,
      southCurbColor: '#120b09',
      topHighlight: 'rgba(251, 191, 36, 0.2)',
    });
  }

  // 4. Perspective-Scaled Raised Sidewalks + Sunken Asphalt Streets
  if (roadNet) {
    const baseSidewalkW = Math.max(16, off.width * 0.023);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (const [u, v] of roadNet.walkEdges) {
      const a = roadNet.walkNodes[u];
      const b = roadNet.walkNodes[v];
      if (!a || !b) continue;
      strokePerspectiveSegment(ctx, a[0], a[1], b[0], b[1], off.width, off.height, baseSidewalkW + 4, '#070b14', 3.5);
    }
    for (const [u, v] of roadNet.walkEdges) {
      const a = roadNet.walkNodes[u];
      const b = roadNet.walkNodes[v];
      if (!a || !b) continue;
      strokePerspectiveSegment(ctx, a[0], a[1], b[0], b[1], off.width, off.height, baseSidewalkW, '#364359', 0);
      strokePerspectiveSegment(
        ctx,
        a[0],
        a[1],
        b[0],
        b[1],
        off.width,
        off.height,
        Math.max(4, baseSidewalkW - 5),
        'rgba(226, 232, 240, 0.16)',
        -1.2,
      );
    }

    const baseRoadW = Math.max(24, off.width * 0.041);
    for (const [u, v] of roadNet.carEdges) {
      const a = roadNet.carNodes[u];
      const b = roadNet.carNodes[v];
      if (!a || !b) continue;
      strokePerspectiveSegment(ctx, a[0], a[1], b[0], b[1], off.width, off.height, baseRoadW + 4, '#0f1420');
      strokePerspectiveSegment(ctx, a[0], a[1], b[0], b[1], off.width, off.height, baseRoadW, '#1e2433');
    }

    // Center dashed lane dividers
    ctx.setLineDash([9, 9]);
    for (const [u, v] of roadNet.carEdges) {
      const a = roadNet.carNodes[u];
      const b = roadNet.carNodes[v];
      if (!a || !b) continue;
      strokePerspectiveSegment(ctx, a[0], a[1], b[0], b[1], off.width, off.height, 2, 'rgba(251, 191, 36, 0.55)');
    }
    ctx.setLineDash([]);
  }

  return off;
}

export function drawDioramaBuilding(
  ctx: CanvasRenderingContext2D,
  b: DioramaBuildingSpec,
  opts: {
    width: number;
    height: number;
    dayPhase: DayPhase;
    isOpen: boolean;
    heroPos: { x: number; y: number };
    bizStars: number;
    hasTrend: boolean;
    timeSec: number;
    hasRasterDiorama?: boolean;
  },
): void {
  const { width, height, dayPhase, isOpen, heroPos, bizStars, hasTrend, timeSec, hasRasterDiorama } = opts;
  const pBL = projectWorldPoint(b.x1, b.y2);
  const pBR = projectWorldPoint(b.x2, b.y2);
  const roofBackWorldY = Math.max(0, b.y2 - (b.y2 - b.y1) * 0.56);
  const pTL = projectWorldPoint(b.x1, roofBackWorldY);
  const pTR = projectWorldPoint(b.x2, roofBackWorldY);

  const bx1 = (pBL[0] / 100) * width;
  const bx2 = (pBR[0] / 100) * width;
  const by2 = (pBL[1] / 100) * height;
  const rBackX1 = (pTL[0] / 100) * width;
  const rBackX2 = (pTR[0] / 100) * width;
  const rBackYGround = (pTL[1] / 100) * height;

  const dScale = getPerspectiveDepthScale(b.yAnchor);
  const w = Math.max(22, bx2 - bx1);
  const facadeH = Math.max(24, (b.heightPct / 100) * height * Math.max(0.74, dScale * 0.94));
  const frontTopY = Math.max(10, by2 - facadeH);
  const roofH = Math.max(10, Math.min(by2 - rBackYGround, facadeH * 0.48));
  const roofBackY = Math.max(2, frontTopY - roofH);

  // Perspective occlusion check against hero's projected screen coordinates
  const heroProj = projectWorldPoint(heroPos.x, heroPos.y);
  const heroPxX = (heroProj[0] / 100) * width;
  const heroPxY = (heroProj[1] / 100) * height;
  const isOccludingHero =
    heroPxY < by2 - 2 &&
    heroPxY >= roofBackY - 8 &&
    heroPxX >= Math.min(bx1, rBackX1) - 10 &&
    heroPxX <= Math.max(bx2, rBackX2) + 10;

  // Raster HD-2D diorama mode: avoid double cartoon buildings; keep dynamic lighting, fountain spark, badges & occlusion cue
  if (hasRasterDiorama) {
    ctx.save();
    if (b.style === 'plaza_fountain') {
      const cx = (bx1 + bx2) * 0.5;
      const cy = (by2 + rBackYGround) * 0.5;
      const jet = 6 + Math.sin(timeSec * 6) * 2.5;
      ctx.fillStyle = 'rgba(224, 242, 254, 0.85)';
      ctx.fillRect(cx - 1.5, cy - 6 - jet, 3, jet + 4);
    }
    if (isOccludingHero) {
      ctx.strokeStyle = 'rgba(42, 232, 220, 0.45)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(bx1 + 2, frontTopY + 6, w - 4, by2 - frontTopY - 8);
    }
    if (isOpen && b.style !== 'plaza_fountain' && b.style !== 'park_gazebo') {
      const doorW = Math.min(w * 0.34, Math.max(16, 22 * dScale));
      const doorX = bx1 + (w - doorW) * 0.5;
      ctx.fillStyle = dayPhase === 'night' || dayPhase === 'dusk' ? 'rgba(253, 224, 71, 0.24)' : 'rgba(56, 189, 248, 0.14)';
      ctx.beginPath();
      ctx.ellipse(doorX + doorW * 0.5, by2 + 3, doorW * 0.72, 4 * dScale, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    if (bizStars > 0 || hasTrend) {
      const badgeTxt = `${hasTrend ? '🔥' : ''}${'★'.repeat(Math.min(3, bizStars))}`;
      ctx.font = 'bold 10px "Fusion Pixel 12px", sans-serif';
      ctx.textAlign = 'right';
      ctx.fillStyle = '#fbbf24';
      ctx.fillText(badgeTxt, bx2 - 4, Math.max(14, frontTopY + 10));
    }
    ctx.restore();
    return;
  }

  ctx.save();
  if (isOccludingHero) {
    ctx.globalAlpha = 0.42;
  }

  // Oblique cast shadow onto ground plane
  const shadowShiftX =
    dayPhase === 'dawn' ? -13 : dayPhase === 'dusk' ? 16 : dayPhase === 'night' ? 9 : 6;
  const shadowShiftY = dayPhase === 'day' ? 5 : 9;
  ctx.fillStyle = 'rgba(4, 6, 14, 0.48)';
  ctx.beginPath();
  ctx.moveTo(bx1, by2);
  ctx.lineTo(bx2, by2);
  ctx.lineTo(bx2 + shadowShiftX * dScale, by2 + shadowShiftY * dScale);
  ctx.lineTo(bx1 + shadowShiftX * dScale, by2 + shadowShiftY * dScale);
  ctx.closePath();
  ctx.fill();

  const isLitTime = dayPhase === 'dusk' || dayPhase === 'night';
  const dimFactor = isOpen ? 1 : 0.45;

  if (b.style === 'park_gazebo') {
    const cx = (bx1 + bx2) * 0.5;
    ctx.fillStyle = '#78350f';
    ctx.fillRect(bx1 + 6, by2 - facadeH * 0.72, 4, facadeH * 0.72);
    ctx.fillRect(bx2 - 10, by2 - facadeH * 0.72, 4, facadeH * 0.72);
    ctx.fillStyle = b.roofColor;
    ctx.beginPath();
    ctx.moveTo(bx1 - 6, by2 - facadeH * 0.68);
    ctx.lineTo(cx, roofBackY - 2);
    ctx.lineTo(bx2 + 6, by2 - facadeH * 0.68);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = b.roofRim;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (b.style === 'plaza_fountain') {
    const cx = (bx1 + bx2) * 0.5;
    const cy = (by2 + roofBackY) * 0.52;
    const rx = w * 0.52;
    const ry = Math.max(8, roofH * 0.58);
    ctx.fillStyle = '#475569';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 4, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0284c7';
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx * 0.84, ry * 0.78, 0, 0, Math.PI * 2);
    ctx.fill();
    const jet = 7 + Math.sin(timeSec * 6) * 2.5;
    ctx.fillStyle = '#e0f2fe';
    ctx.fillRect(cx - 2, cy - 8 - jet, 4, jet + 6);
    ctx.restore();
    return;
  }

  if (b.style === 'stadium') {
    ctx.fillStyle = b.wallShade;
    ctx.fillRect(bx1, frontTopY + facadeH * 0.28, w, facadeH * 0.72);
    ctx.fillStyle = b.roofColor;
    ctx.beginPath();
    ctx.moveTo(rBackX1 - 3, roofBackY + roofH * 0.2);
    ctx.lineTo(rBackX2 + 3, roofBackY + roofH * 0.2);
    ctx.lineTo(bx2 + 3, frontTopY + facadeH * 0.3);
    ctx.lineTo(bx1 - 3, frontTopY + facadeH * 0.3);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = b.roofRim;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
    return;
  }

  // 1. Concrete Foundation Plinth along front curb
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(bx1 - 2, by2 - 4, w + 4, 5);

  // 2. Front Vertical Wall + Oblique Right Side Bevel Wing
  ctx.fillStyle = b.wallColor;
  ctx.fillRect(bx1, frontTopY, w, by2 - frontTopY);
  const sideWingW = Math.max(7, w * 0.14);
  ctx.fillStyle = b.wallShade;
  ctx.beginPath();
  ctx.moveTo(bx2 - sideWingW, frontTopY);
  ctx.lineTo(rBackX2 + sideWingW * 0.35, roofBackY + roofH * 0.35);
  ctx.lineTo(rBackX2 + sideWingW * 0.35, by2 - roofH * 0.25);
  ctx.lineTo(bx2, by2);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = 'rgba(4, 6, 12, 0.72)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(bx1, frontTopY, w, by2 - frontTopY);

  // 3. Foreshortened Trapezoidal 3/4 Rooftop Slab
  ctx.fillStyle = b.roofColor;
  ctx.beginPath();
  ctx.moveTo(rBackX1, roofBackY);
  ctx.lineTo(rBackX2, roofBackY);
  ctx.lineTo(bx2, frontTopY);
  ctx.lineTo(bx1, frontTopY);
  ctx.closePath();
  ctx.fill();

  // Inner rooftop parapet rim
  if (w > 30 && roofH > 12) {
    ctx.fillStyle = 'rgba(8, 12, 22, 0.32)';
    ctx.beginPath();
    ctx.moveTo(rBackX1 + 5, roofBackY + 4);
    ctx.lineTo(rBackX2 - 5, roofBackY + 4);
    ctx.lineTo(bx2 - 5, frontTopY - 4);
    ctx.lineTo(bx1 + 5, frontTopY - 4);
    ctx.closePath();
    ctx.fill();
  }

  ctx.strokeStyle = b.roofRim;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(rBackX1, roofBackY);
  ctx.lineTo(rBackX2, roofBackY);
  ctx.lineTo(bx2, frontTopY);
  ctx.lineTo(bx1, frontTopY);
  ctx.closePath();
  ctx.stroke();

  // Style-specific roof props
  const roofCenterX = (rBackX1 + rBackX2 + bx1 + bx2) * 0.25;
  const roofCenterY = (roofBackY + frontTopY) * 0.5;
  if (b.style === 'skyscraper') {
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(roofCenterX, roofCenterY, w * 0.22, roofH * 0.28, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(roofCenterX - 1.5, roofBackY - 12, 3, 12);
    ctx.fillStyle = Math.floor(timeSec * 2) % 2 === 0 ? '#ef4444' : '#38bdf8';
    ctx.fillRect(roofCenterX - 2.5, roofBackY - 15, 5, 4);
  } else if (b.style === 'hospital') {
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.ellipse(roofCenterX, roofCenterY, w * 0.24, roofH * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(roofCenterX - 2.5, roofCenterY - 6, 5, 12);
    ctx.fillRect(roofCenterX - 7, roofCenterY - 2, 14, 4);
  } else if (b.style === 'villa' || b.style === 'campus' || b.style === 'old_town' || b.style === 'tavern') {
    ctx.strokeStyle = 'rgba(254, 240, 138, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(roofCenterX - w * 0.34, roofCenterY);
    ctx.lineTo(roofCenterX + w * 0.34, roofCenterY);
    ctx.stroke();
  } else if (b.style === 'scrap' || b.style === 'factory' || b.style === 'harbor') {
    const crateColors = ['#b91c1c', '#1d4ed8', '#d97706', '#047857'];
    for (let cx = bx1 + 10, idx = 0; cx < bx2 - 22; cx += 22, idx++) {
      ctx.fillStyle = crateColors[idx % crateColors.length];
      ctx.fillRect(cx, roofCenterY - 4, 14, Math.min(10, roofH * 0.42));
      ctx.strokeStyle = 'rgba(0,0,0,0.45)';
      ctx.lineWidth = 1;
      ctx.strokeRect(cx, roofCenterY - 4, 14, Math.min(10, roofH * 0.42));
    }
  } else {
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(roofCenterX - w * 0.25, roofBackY + 4, 8, 5);
  }

  // 4. Facade Window Grid (keeps upper floors clean above ground entrance)
  const actualFacadeH = by2 - frontTopY;
  const doorH = Math.min(actualFacadeH * 0.44, Math.max(28, 42 * dScale));
  const doorW = Math.min(w * 0.38, Math.max(18, Math.round(doorH * 0.64)));
  const upperZoneH = Math.max(12, actualFacadeH - doorH - 10);

  const cols = Math.max(2, Math.floor((w - 16) / 14));
  const rows = Math.max(1, Math.floor(upperZoneH / 13));
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const wx = bx1 + 8 + c * ((w - 16) / cols);
      const wy = frontTopY + 7 + r * 12;
      if (wy + 8 >= by2 - doorH - 4) continue;
      const litHash = (c * 7 + r * 13 + b.id.charCodeAt(0)) % 5 !== 0;
      if (isLitTime && isOpen && litHash) {
        ctx.fillStyle =
          b.style === 'club' || b.style === 'mall_left'
            ? '#ff75b5'
            : b.style === 'skyscraper' || b.style === 'training'
              ? '#67e8f9'
              : '#fde68a';
      } else if (!isOpen) {
        ctx.fillStyle = '#0f172a';
      } else {
        ctx.fillStyle = 'rgba(56, 189, 248, 0.35)';
      }
      ctx.fillRect(wx, wy, Math.min(7, (w - 18) / cols - 3), 7);
    }
  }

  // 5. Storefront Awning + Proportional Doorway (~1.45x taller than hero -> Hero ≈ 2/3 door height!)
  const doorX = bx1 + (w - doorW) * 0.5;
  const doorY = by2 - doorH;

  if (b.style === 'night_market') {
    for (let sx = bx1 + 4; sx < bx2 - 14; sx += 16) {
      ctx.fillStyle = Math.floor(sx / 16) % 2 === 0 ? '#ef4444' : '#fbbf24';
      ctx.fillRect(sx, doorY - 10, 13, 9);
    }
  } else {
    ctx.fillStyle = isOpen ? b.neonColor : '#475569';
    ctx.globalAlpha *= isOpen ? 0.85 : 0.45;
    ctx.fillRect(doorX - 5, doorY - 7, doorW + 10, 5);
    ctx.globalAlpha = isOccludingHero ? 0.42 : 1;
  }

  // Door recess frame + warm lit interior doorway + concrete step
  ctx.fillStyle = '#090d16';
  ctx.fillRect(doorX - 2, doorY - 2, doorW + 4, doorH + 2);
  ctx.fillStyle = isOpen ? (isLitTime ? '#fbbf24' : '#38bdf8') : '#1e293b';
  ctx.globalAlpha *= isOpen ? (isLitTime ? 0.82 : 0.45) : 0.8;
  ctx.fillRect(doorX, doorY, doorW, doorH - 2);
  ctx.globalAlpha = isOccludingHero ? 0.42 : 1;

  // Double door vertical divider & transom window line
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(doorX + doorW * 0.5 - 1, doorY, 2, doorH - 2);
  ctx.fillRect(doorX, doorY + Math.max(5, doorH * 0.22), doorW, 2);

  // Concrete entrance step & subtle ground light spill
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(doorX - 4, by2 - 2, doorW + 8, 4);
  if (isOpen && isLitTime) {
    ctx.fillStyle = 'rgba(253, 224, 71, 0.22)';
    ctx.beginPath();
    ctx.moveTo(doorX, by2 + 1);
    ctx.lineTo(doorX + doorW, by2 + 1);
    ctx.lineTo(doorX + doorW + 8, by2 + 16);
    ctx.lineTo(doorX - 8, by2 + 16);
    ctx.closePath();
    ctx.fill();
  }

  // 6. Pixel Facade Sign & Owned Stars
  if (b.labelSign) {
    const signW = Math.min(w - 6, b.labelSign.length * 9 + 12);
    const signX = bx1 + (w - signW) * 0.5;
    const signY = frontTopY - 7;
    ctx.fillStyle = 'rgba(9, 13, 24, 0.94)';
    ctx.fillRect(signX, signY, signW, 13);
    ctx.strokeStyle = isOpen ? b.neonColor : '#475569';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(signX, signY, signW, 13);
    ctx.fillStyle = isOpen ? '#fef08a' : '#94a3b8';
    ctx.globalAlpha *= dimFactor;
    ctx.font = 'bold 9px "Fusion Pixel 12px", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(b.labelSign, signX + signW * 0.5, signY + 10);
  }

  if (bizStars > 0 || hasTrend) {
    const badgeTxt = `${hasTrend ? '🔥' : ''}${'★'.repeat(Math.min(3, bizStars))}`;
    ctx.font = 'bold 10px "Fusion Pixel 12px", sans-serif';
    ctx.textAlign = 'right';
    ctx.fillStyle = '#fbbf24';
    ctx.fillText(badgeTxt, bx2 - 4, frontTopY - 2);
  }

  ctx.restore();
}

export function drawDioramaProp(
  ctx: CanvasRenderingContext2D,
  prop: DioramaPropSpec,
  opts: {
    width: number;
    height: number;
    dayPhase: DayPhase;
    heroPos: { x: number; y: number };
    timeSec: number;
    hasRasterDiorama?: boolean;
  },
): void {
  if (opts.hasRasterDiorama) {
    // AI-painted HD-2D maps already contain high-detail streetlamps & sakura/pine foliage
    return;
  }
  const { width, height, dayPhase, heroPos, timeSec } = opts;
  const projP = projectWorldPoint(prop.x, prop.y);
  const px = (projP[0] / 100) * width;
  const py = (projP[1] / 100) * height;
  const heroProj = projectWorldPoint(heroPos.x, heroPos.y);
  const heroPxX = (heroProj[0] / 100) * width;
  const heroPxY = (heroProj[1] / 100) * height;

  const depthScale = getPerspectiveDepthScale(prop.y);
  const h = prop.heightPx * depthScale;

  const isOccluding =
    heroPxY < py &&
    heroPxY >= py - h - 4 &&
    Math.abs(heroPxX - px) <= (prop.radiusPct / 100) * width + 6;

  ctx.save();
  if (isOccluding) ctx.globalAlpha = 0.42;

  ctx.fillStyle = 'rgba(4, 6, 12, 0.56)';
  ctx.beginPath();
  ctx.ellipse(px + 3, py + 1, 9 * depthScale, 3.2 * depthScale, 0, 0, Math.PI * 2);
  ctx.fill();

  const sway = Math.sin(timeSec * 1.8 + px * 0.05) * 1.3;

  if (prop.kind === 'sakura' || prop.kind === 'pine') {
    ctx.fillStyle = '#5c3a21';
    ctx.fillRect(px - 2.5 * depthScale, py - h * 0.45, 5 * depthScale, h * 0.45);
    if (prop.kind === 'sakura') {
      ctx.fillStyle = dayPhase === 'night' ? '#831843' : '#f472b6';
      ctx.beginPath();
      ctx.arc(px + sway, py - h * 0.65, 11 * depthScale, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = dayPhase === 'night' ? '#be185d' : '#fbcfe8';
      ctx.beginPath();
      ctx.arc(px - 4 * depthScale + sway, py - h * 0.72, 6 * depthScale, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = dayPhase === 'night' ? '#14532d' : '#22c55e';
      ctx.beginPath();
      ctx.moveTo(px + sway, py - h);
      ctx.lineTo(px - 11 * depthScale, py - h * 0.35);
      ctx.lineTo(px + 11 * depthScale, py - h * 0.35);
      ctx.closePath();
      ctx.fill();
    }
  } else {
    ctx.fillStyle = '#334155';
    ctx.fillRect(px - 1.5, py - h, 3, h);
    ctx.fillStyle = prop.kind === 'lantern_post' ? '#ef4444' : '#fde047';
    ctx.fillRect(px - 4, py - h - 4, 8, 6);
  }

  ctx.restore();
}

export function getLocationStatusListForBuildings(
  locations: LocationDef[],
  clockMinutes?: number,
): Map<string, boolean> {
  const m = new Map<string, boolean>();
  for (const l of locations) {
    m.set(l.id, getLocationOpenStatus(l, clockMinutes).open);
  }
  return m;
}
