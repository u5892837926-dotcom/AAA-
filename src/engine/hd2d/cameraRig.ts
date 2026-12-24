import { clamp } from '../formatters';
import { DEG_TO_RAD, HD2D_FROZEN_CONFIG } from './config';

export interface CameraRigState {
  yaw: number;
  pitch: number;
  distance: number;
  yawTarget: number;
  pitchTarget: number;
  distanceTarget: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  initialized: boolean;
  /** R 键平滑复位状态（非 null 时按固定 0.6s 三次缓出复位，用户手动操作立即打断） */
  resetAnim: {
    elapsed: number;
    duration: number;
    fromYaw: number;
    fromPitch: number;
    fromDistance: number;
  } | null;
}

export interface CameraPose {
  position: [number, number, number];
  target: [number, number, number];
}

export interface OcclusionReadabilityState {
  alpha: number;
  occludedStable: boolean;
  pendingState: boolean;
  pendingTimer: number;
}

const CAM = HD2D_FROZEN_CONFIG.camera;
const YAW_MIN = CAM.yawMinDeg * DEG_TO_RAD;
const YAW_MAX = CAM.yawMaxDeg * DEG_TO_RAD;
const YAW_DEFAULT = CAM.yawDefaultDeg * DEG_TO_RAD;
const PITCH_MIN = CAM.pitchMinDeg * DEG_TO_RAD;
const PITCH_MAX = CAM.pitchMaxDeg * DEG_TO_RAD;
const PITCH_DEFAULT = CAM.pitchDefaultDeg * DEG_TO_RAD;

export function clampYawRad(yawRad: number): number {
  return clamp(yawRad, YAW_MIN, YAW_MAX);
}

export function clampPitchRad(pitchRad: number): number {
  return clamp(pitchRad, PITCH_MIN, PITCH_MAX);
}

export function clampDistance(dist: number): number {
  return clamp(dist, CAM.distanceMin, CAM.distanceMax);
}

export function createCameraRigState(initialHeroX: number, initialHeroZ: number): CameraRigState {
  return {
    yaw: YAW_DEFAULT,
    pitch: PITCH_DEFAULT,
    distance: CAM.distanceDefault,
    yawTarget: YAW_DEFAULT,
    pitchTarget: PITCH_DEFAULT,
    distanceTarget: CAM.distanceDefault,
    targetX: initialHeroX,
    targetY: CAM.targetHeightY,
    targetZ: initialHeroZ - CAM.lookAhead,
    initialized: false,
    resetAnim: null,
  };
}

export function applyCameraDrag(rig: CameraRigState, dxPx: number, dyPx: number): void {
  rig.resetAnim = null;
  rig.yawTarget = clampYawRad(rig.yawTarget - dxPx * 0.0055);
  rig.pitchTarget = clampPitchRad(rig.pitchTarget + dyPx * 0.0035);
}

export function applyCameraWheel(rig: CameraRigState, deltaY: number): void {
  rig.resetAnim = null;
  rig.distanceTarget = clampDistance(rig.distanceTarget + deltaY * 0.015);
}

export function triggerCameraReset(rig: CameraRigState): void {
  rig.yawTarget = YAW_DEFAULT;
  rig.pitchTarget = PITCH_DEFAULT;
  rig.distanceTarget = CAM.distanceDefault;
  rig.resetAnim = {
    elapsed: 0,
    duration: CAM.resetDurationSec,
    fromYaw: rig.yaw,
    fromPitch: rig.pitch,
    fromDistance: rig.distance,
  };
}

export function stepCameraRig(
  rig: CameraRigState,
  heroWorldX: number,
  heroWorldZ: number,
  dtSec: number,
): CameraPose {
  const dt = clamp(dtSec, 0, 0.05);

  // 更新视角（R 键平滑复位 或 阻尼趋近目标）
  if (rig.resetAnim) {
    rig.resetAnim.elapsed += dt;
    const rawT = clamp(rig.resetAnim.elapsed / Math.max(0.01, rig.resetAnim.duration), 0, 1);
    // Cubic ease-out: 平滑缓出、无过冲
    const ease = 1 - Math.pow(1 - rawT, 3);
    rig.yaw = clampYawRad(rig.resetAnim.fromYaw + (YAW_DEFAULT - rig.resetAnim.fromYaw) * ease);
    rig.pitch = clampPitchRad(
      rig.resetAnim.fromPitch + (PITCH_DEFAULT - rig.resetAnim.fromPitch) * ease,
    );
    rig.distance = clampDistance(
      rig.resetAnim.fromDistance + (CAM.distanceDefault - rig.resetAnim.fromDistance) * ease,
    );
    if (rawT >= 1) {
      rig.yaw = YAW_DEFAULT;
      rig.pitch = PITCH_DEFAULT;
      rig.distance = CAM.distanceDefault;
      rig.resetAnim = null;
    }
  } else {
    const kYaw = 1 - Math.exp(-CAM.rotateLambda * dt);
    const kPitch = 1 - Math.exp(-CAM.pitchLambda * dt);
    const kZoom = 1 - Math.exp(-CAM.zoomLambda * dt);
    rig.yaw = clampYawRad(rig.yaw + (rig.yawTarget - rig.yaw) * kYaw);
    rig.pitch = clampPitchRad(rig.pitch + (rig.pitchTarget - rig.pitch) * kPitch);
    rig.distance = clampDistance(rig.distance + (rig.distanceTarget - rig.distance) * kZoom);
  }

  // 朝向镜头前方的微前瞻偏移：forward = (-sin(yaw), -cos(yaw))
  const desiredX = heroWorldX - Math.sin(rig.yaw) * CAM.lookAhead;
  const desiredY = CAM.targetHeightY;
  const desiredZ = heroWorldZ - Math.cos(rig.yaw) * CAM.lookAhead;

  if (!rig.initialized) {
    rig.targetX = desiredX;
    rig.targetY = desiredY;
    rig.targetZ = desiredZ;
    rig.initialized = true;
  } else {
    const kXZ = 1 - Math.exp(-CAM.followLambda * dt);
    const kY = 1 - Math.exp(-CAM.followLambdaY * dt);
    rig.targetX += (desiredX - rig.targetX) * kXZ;
    rig.targetZ += (desiredZ - rig.targetZ) * kXZ;
    rig.targetY += (desiredY - rig.targetY) * kY;
  }

  return computeCameraPose(rig);
}

export function computeCameraPose(rig: CameraRigState): CameraPose {
  const cp = Math.cos(rig.pitch);
  const sp = Math.sin(rig.pitch);
  const posX = rig.targetX + rig.distance * cp * Math.sin(rig.yaw);
  const posY = rig.targetY + rig.distance * sp;
  const posZ = rig.targetZ + rig.distance * cp * Math.cos(rig.yaw);
  return {
    position: [posX, posY, posZ],
    target: [rig.targetX, rig.targetY, rig.targetZ],
  };
}

/**
 * 将屏幕空间方向输入（inputX: A=-1/D=+1, inputY: W=-1/S=+1）按当前相机 yaw 旋转到世界逻辑平面 (wx, wy)。
 * - yaw = 0 时退化为恒等映射，与经典 2D 完全一致。
 * - 任意 yaw 下：按 W 永远朝屏幕上方前进，按 D 永远朝屏幕右侧前进。
 */
export function screenInputToWorldDir(
  inputX: number,
  inputY: number,
  yawRad: number,
): [number, number] {
  const mag = Math.hypot(inputX, inputY);
  if (mag < 1e-6) return [0, 0];
  const nx = inputX / mag;
  const ny = inputY / mag;
  const cosY = Math.cos(yawRad);
  const sinY = Math.sin(yawRad);
  const worldDx = nx * cosY + ny * sinY;
  const worldDy = -nx * sinY + ny * cosY;
  return [worldDx, worldDy];
}

export function createOcclusionState(): OcclusionReadabilityState {
  return {
    alpha: 0,
    occludedStable: false,
    pendingState: false,
    pendingTimer: 0,
  };
}

/**
 * P1 基础遮挡可读性状态机（只驱动主角轮廓提示，不改建筑材质，绝无状态残留）：
 * - 迟滞防抖（0.08s）：连续快速穿过多栋建筑不闪烁
 * - 平滑显隐（0.18s）：遮挡后 < 0.26s 即清晰可见（远低于 0.5s 阈值），离开后完整归零
 */
export function stepOcclusionState(
  state: OcclusionReadabilityState,
  isOccludedNow: boolean,
  dtSec: number,
): number {
  const dt = clamp(dtSec, 0, 0.05);
  const { revealTimeSec, restoreTimeSec, hysteresisSec } = HD2D_FROZEN_CONFIG.occlusion;

  if (isOccludedNow !== state.occludedStable) {
    if (state.pendingState !== isOccludedNow) {
      state.pendingState = isOccludedNow;
      state.pendingTimer = dt;
    } else {
      state.pendingTimer += dt;
    }
    if (state.pendingTimer >= hysteresisSec) {
      state.occludedStable = isOccludedNow;
      state.pendingTimer = 0;
    }
  } else {
    state.pendingState = state.occludedStable;
    state.pendingTimer = 0;
  }

  if (state.occludedStable) {
    state.alpha = clamp(state.alpha + dt / Math.max(0.01, revealTimeSec), 0, 1);
  } else {
    state.alpha = clamp(state.alpha - dt / Math.max(0.01, restoreTimeSec), 0, 1);
  }
  return state.alpha;
}
