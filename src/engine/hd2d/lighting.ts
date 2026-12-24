import { clamp } from '../formatters';
import type { DayPhase } from '../../types/game';

export interface RGBTuple {
  r: number;
  g: number;
  b: number;
}

export interface HD2DLightingState {
  sky: RGBTuple;
  fog: RGBTuple;
  fogNear: number;
  fogFar: number;
  sunColor: RGBTuple;
  sunIntensity: number;
  sunPos: [number, number, number];
  hemiSky: RGBTuple;
  hemiGround: RGBTuple;
  hemiIntensity: number;
  neonEmissiveIntensity: number;
  lampIntensity: number;
  groundRoughness: number;
  groundMetalness: number;
}

function hexToRgb(hex: number): RGBTuple {
  return {
    r: ((hex >> 16) & 0xff) / 255,
    g: ((hex >> 8) & 0xff) / 255,
    b: (hex & 0xff) / 255,
  };
}

function shiftRgb(c: RGBTuple, dr: number, dg: number, db: number): RGBTuple {
  return {
    r: clamp(c.r + dr, 0, 1),
    g: clamp(c.g + dg, 0, 1),
    b: clamp(c.b + db, 0, 1),
  };
}

function lerpRgb(a: RGBTuple, b: RGBTuple, t: number): RGBTuple {
  return {
    r: a.r + (b.r - a.r) * t,
    g: a.g + (b.g - a.g) * t,
    b: a.b + (b.b - a.b) * t,
  };
}

/**
 * 《搞钱人生》都市霓虹灰黑色卡（绝不套用阳光牧场田园色卡）：
 * - dawn：冷青灰晨雾 + 微暖琥珀斜阳 + 残余霓虹
 * - day：都市晴灰蓝 + 暖白高光 + 冷灰软影
 * - dusk：晚霞紫红天际 + 暖橘斜射 + 霓虹渐亮
 * - night：深邃都市蓝黑 + 冷月辅光 + 高亮局部霓虹/路灯
 */
export const HD2D_URBAN_NEON_PALETTE: Record<DayPhase, HD2DLightingState> = {
  dawn: {
    sky: hexToRgb(0x283a59),
    fog: hexToRgb(0x2e4263),
    fogNear: 46,
    fogFar: 138,
    sunColor: hexToRgb(0xffc38c),
    sunIntensity: 1.95,
    sunPos: [-42, 34, 28],
    hemiSky: hexToRgb(0x9ab8e0),
    hemiGround: hexToRgb(0x2a3347),
    hemiIntensity: 1.12,
    neonEmissiveIntensity: 1.15,
    lampIntensity: 1.25,
    groundRoughness: 0.88,
    groundMetalness: 0.04,
  },
  day: {
    sky: hexToRgb(0x3a5478),
    fog: hexToRgb(0x415d82),
    fogNear: 56,
    fogFar: 156,
    sunColor: hexToRgb(0xfff1d6),
    sunIntensity: 2.55,
    sunPos: [34, 58, 26],
    hemiSky: hexToRgb(0xc7dcf5),
    hemiGround: hexToRgb(0x3a465c),
    hemiIntensity: 1.38,
    neonEmissiveIntensity: 0.55,
    lampIntensity: 0.15,
    groundRoughness: 0.92,
    groundMetalness: 0.02,
  },
  dusk: {
    sky: hexToRgb(0x3b2345),
    fog: hexToRgb(0x382042),
    fogNear: 44,
    fogFar: 130,
    sunColor: hexToRgb(0xff9248),
    sunIntensity: 2.1,
    sunPos: [48, 26, -18],
    hemiSky: hexToRgb(0xc196db),
    hemiGround: hexToRgb(0x2d2038),
    hemiIntensity: 1.05,
    neonEmissiveIntensity: 1.8,
    lampIntensity: 2.2,
    groundRoughness: 0.86,
    groundMetalness: 0.06,
  },
  night: {
    sky: hexToRgb(0x0b1428),
    fog: hexToRgb(0x0e1830),
    fogNear: 38,
    fogFar: 118,
    sunColor: hexToRgb(0x88aae0),
    sunIntensity: 0.95,
    sunPos: [-26, 46, -24],
    hemiSky: hexToRgb(0x4f6d9e),
    hemiGround: hexToRgb(0x1b243b),
    hemiIntensity: 0.82,
    neonEmissiveIntensity: 2.45,
    lampIntensity: 3.2,
    groundRoughness: 0.82,
    groundMetalness: 0.1,
  },
};

const SEASON_TINT: Record<number, [number, number, number]> = {
  1: [0.0, 0.015, 0.02], // 春·清透
  2: [0.02, 0.01, -0.01], // 夏·略暖
  3: [0.03, 0.005, -0.02], // 秋·琥珀
  4: [-0.015, 0.0, 0.025], // 冬·冷冽
};

export function computeTargetLighting(
  dayPhase: DayPhase,
  quarter: number,
  rainy: boolean,
): HD2DLightingState {
  const base = HD2D_URBAN_NEON_PALETTE[dayPhase] ?? HD2D_URBAN_NEON_PALETTE.day;
  const [sr, sg, sb] = SEASON_TINT[quarter] ?? SEASON_TINT[1];

  let sky = shiftRgb(base.sky, sr, sg, sb);
  let fog = shiftRgb(base.fog, sr, sg, sb);
  let sunColor = shiftRgb(base.sunColor, sr * 0.6, sg * 0.6, sb * 0.6);
  let hemiSky = shiftRgb(base.hemiSky, sr * 0.5, sg * 0.5, sb * 0.5);
  let sunIntensity = base.sunIntensity;
  let hemiIntensity = base.hemiIntensity;
  let fogNear = base.fogNear;
  let fogFar = base.fogFar;
  let neonEmissiveIntensity = base.neonEmissiveIntensity;
  let lampIntensity = base.lampIntensity;
  let groundRoughness = base.groundRoughness;
  let groundMetalness = base.groundMetalness;

  if (rainy) {
    sky = lerpRgb(sky, hexToRgb(0x101a2a), 0.35);
    fog = lerpRgb(fog, hexToRgb(0x132033), 0.4);
    sunColor = lerpRgb(sunColor, hexToRgb(0x9fb8d8), 0.35);
    hemiSky = lerpRgb(hemiSky, hexToRgb(0x6c86a8), 0.35);
    sunIntensity *= 0.72;
    hemiIntensity *= 0.86;
    fogNear = Math.max(24, fogNear - 8);
    fogFar = Math.max(82, fogFar - 18);
    neonEmissiveIntensity *= 1.18;
    lampIntensity *= 1.15;
    groundRoughness = 0.42;
    groundMetalness = 0.32;
  }

  return {
    sky,
    fog,
    fogNear,
    fogFar,
    sunColor,
    sunIntensity,
    sunPos: [...base.sunPos],
    hemiSky,
    hemiGround: { ...base.hemiGround },
    hemiIntensity,
    neonEmissiveIntensity,
    lampIntensity,
    groundRoughness,
    groundMetalness,
  };
}

export function cloneLightingState(s: HD2DLightingState): HD2DLightingState {
  return {
    sky: { ...s.sky },
    fog: { ...s.fog },
    fogNear: s.fogNear,
    fogFar: s.fogFar,
    sunColor: { ...s.sunColor },
    sunIntensity: s.sunIntensity,
    sunPos: [s.sunPos[0], s.sunPos[1], s.sunPos[2]],
    hemiSky: { ...s.hemiSky },
    hemiGround: { ...s.hemiGround },
    hemiIntensity: s.hemiIntensity,
    neonEmissiveIntensity: s.neonEmissiveIntensity,
    lampIntensity: s.lampIntensity,
    groundRoughness: s.groundRoughness,
    groundMetalness: s.groundMetalness,
  };
}

/** 连续指数插值过渡（λ=3.2，~1.1s 平滑过渡，绝不跳变） */
export function stepLightingState(
  current: HD2DLightingState,
  target: HD2DLightingState,
  dtSec: number,
  lambda = 3.2,
): HD2DLightingState {
  const dt = clamp(dtSec, 0, 0.05);
  const t = 1 - Math.exp(-lambda * dt);
  current.sky = lerpRgb(current.sky, target.sky, t);
  current.fog = lerpRgb(current.fog, target.fog, t);
  current.fogNear += (target.fogNear - current.fogNear) * t;
  current.fogFar += (target.fogFar - current.fogFar) * t;
  current.sunColor = lerpRgb(current.sunColor, target.sunColor, t);
  current.sunIntensity += (target.sunIntensity - current.sunIntensity) * t;
  current.sunPos[0] += (target.sunPos[0] - current.sunPos[0]) * t;
  current.sunPos[1] += (target.sunPos[1] - current.sunPos[1]) * t;
  current.sunPos[2] += (target.sunPos[2] - current.sunPos[2]) * t;
  current.hemiSky = lerpRgb(current.hemiSky, target.hemiSky, t);
  current.hemiGround = lerpRgb(current.hemiGround, target.hemiGround, t);
  current.hemiIntensity += (target.hemiIntensity - current.hemiIntensity) * t;
  current.neonEmissiveIntensity +=
    (target.neonEmissiveIntensity - current.neonEmissiveIntensity) * t;
  current.lampIntensity += (target.lampIntensity - current.lampIntensity) * t;
  current.groundRoughness += (target.groundRoughness - current.groundRoughness) * t;
  current.groundMetalness += (target.groundMetalness - current.groundMetalness) * t;
  return current;
}
