import { strideLength, type Facing } from '../engine/streetMotion';
import { cycleFrames, paperFrame } from './paperAtlas';

// Column zero is the authored idle view. Columns 1–8 start at heel strike.
// Use projected displacement after collision, never the input vector or wall time.
export function samplePose(stride: number, moving: boolean) {
  if (!moving) return { column: 0, bob: 0, step: 0 };
  const phase = Math.floor((stride * cycleFrames) / strideLength) % cycleFrames;
  const step = [2, 1, 0, -1, -2, -1, 0, 1][phase];
  const bob = [0.5, 1, 0.5, 0][phase % 4];
  return { column: 1 + phase, bob, step };
}

export function streetPose(img: HTMLImageElement, facing: Facing, stride: number, moving: boolean) {
  const { column, bob, step } = samplePose(stride, moving);
  return { frame: paperFrame(img, facing, column), bob, step, column };
}

// Older map renderers supply a gait angle, not a street distance.
export function mapPose(img: HTMLImageElement, facing: Facing, phase: number, moving: boolean) {
  const cycle = phase / (2 * Math.PI);
  return streetPose(img, facing, (cycle - Math.floor(cycle)) * strideLength, moving).frame;
}
