import { clamp } from './formatters';
import { projectWithBridge, unprojectWithBridge } from './hd2d/cameraBridge';
import type { Point2D } from './roadGraph';

/** Screen Y% where the tilted diorama city horizon begins (leaving top 10% for sky/distant skyline). */
export const HORIZON_TOP_PCT = 10;

const DENOM_A = 1.5;
const DENOM_B = 0.56;
// Ensures wy=0 -> sy=10% and wy=100 -> sy=98% under exact 1D planar homography.
const SY_NUM_A = 77.12;
const SY_NUM_B = HORIZON_TOP_PCT * DENOM_A;
const H_SCALE_NUM = DENOM_A - DENOM_B;

/**
 * Exact invertible 3/4 oblique perspective projection (planar homography):
 * World space [0..100, 0..100] -> Tilted screen space with horizon at y=10% & converging avenues.
 */
export function projectWorldPoint(wx: number, wy: number): Point2D {
  const bridged = projectWithBridge(wx, wy);
  if (bridged) return bridged;
  const t = clamp(wy / 100, 0, 1);
  const denom = DENOM_A - DENOM_B * t;
  const sy = (SY_NUM_A * t + SY_NUM_B) / denom;
  const hScale = H_SCALE_NUM / denom;
  const sx = 50 + (wx - 50) * hScale;
  return [sx, sy];
}

/**
 * Unclamped projection helper for outer diorama skirts (ocean/suburbs extending outside [0..100]).
 */
export function projectWorldUnclamped(wx: number, wy: number): Point2D {
  const t = clamp(wy / 100, -0.14, 1.12);
  const denom = Math.max(0.28, DENOM_A - DENOM_B * t);
  const sy = (SY_NUM_A * t + SY_NUM_B) / denom;
  const hScale = H_SCALE_NUM / denom;
  const sx = 50 + (wx - 50) * hScale;
  return [sx, sy];
}

/**
 * Exact inverse homography: screen space (sx%, sy%) -> playable world coordinates [0..100, 0..100].
 */
export function unprojectScreenPoint(sx: number, sy: number): Point2D {
  const bridged = unprojectWithBridge(sx, sy);
  if (bridged) return bridged;
  const safeSy = clamp(sy, HORIZON_TOP_PCT, 98.5);
  const t = clamp(
    (DENOM_A * safeSy - SY_NUM_B) / (SY_NUM_A + DENOM_B * safeSy),
    0,
    1,
  );
  const denom = DENOM_A - DENOM_B * t;
  const hScale = H_SCALE_NUM / denom;
  const wx = clamp(50 + (sx - 50) / hScale, 0, 100);
  const wy = t * 100;
  return [wx, wy];
}

/**
 * Perspective depth scale (0.64 at far northern horizon -> 1.16 at near southern edge).
 */
export function getPerspectiveDepthScale(wy: number): number {
  const t = clamp(wy / 100, 0, 1);
  return 0.64 + t * 0.52;
}

/**
 * Horizontal foreshortening scale at world latitude wy% (0.627 north -> 1.00 south).
 */
export function getHorizontalScaleAtY(wy: number): number {
  const t = clamp(wy / 100, 0, 1);
  return H_SCALE_NUM / (DENOM_A - DENOM_B * t);
}
