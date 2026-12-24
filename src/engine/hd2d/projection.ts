import * as THREE from 'three';
import { clamp } from '../formatters';
import { HD2D_FROZEN_CONFIG } from './config';

const SCALE = HD2D_FROZEN_CONFIG.worldScale;
const GROUND_PLANE = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

const _projVec = new THREE.Vector3();
const _raycaster = new THREE.Raycaster();
const _ndc = new THREE.Vector2();
const _hitPoint = new THREE.Vector3();

/** 逻辑坐标 [0..100]² → Three.js 地面坐标 (x, z) */
export function worldLogicToThreeXZ(wx: number, wy: number): [number, number] {
  return [(wx - 50) * SCALE, (wy - 50) * SCALE];
}

/** Three.js 地面坐标 (x, z) → 逻辑坐标 [0..100]² */
export function threeXZToWorldLogic(x: number, z: number): [number, number] {
  return [x / SCALE + 50, z / SCALE + 50];
}

export interface ProjectedScreenPoint {
  sx: number;
  sy: number;
  /** 点位于相机前方视锥深度内（ndc.z ∈ [-1, 1]） */
  inFront: boolean;
}

/**
 * 将逻辑坐标 (wx, wy) 投影到视口百分比 [sx%, sy%]。
 * 默认 elevationY = 0 与地面 y=0 的 Raycaster 反投影互为严格逆变换。
 */
export function projectWorldToScreenPct(
  camera: THREE.Camera,
  wx: number,
  wy: number,
  elevationY = 0,
): ProjectedScreenPoint {
  const [tx, tz] = worldLogicToThreeXZ(wx, wy);
  _projVec.set(tx, elevationY, tz).project(camera);
  return {
    sx: (_projVec.x * 0.5 + 0.5) * 100,
    sy: (-_projVec.y * 0.5 + 0.5) * 100,
    inFront: _projVec.z >= -1 && _projVec.z <= 1,
  };
}

/**
 * 使用 Raycaster 从视口百分比 (sx%, sy%) 反算 y=0 地面交点并映射回逻辑坐标 [0..100]²。
 */
export function unprojectScreenPctToWorld(
  camera: THREE.Camera,
  sx: number,
  sy: number,
  clampBounds = true,
): [number, number] | null {
  _ndc.set((sx / 100) * 2 - 1, -((sy / 100) * 2 - 1));
  _raycaster.setFromCamera(_ndc, camera);
  const hit = _raycaster.ray.intersectPlane(GROUND_PLANE, _hitPoint);
  if (!hit) return null;
  const [wx, wy] = threeXZToWorldLogic(hit.x, hit.z);
  if (!clampBounds) return [wx, wy];
  return [clamp(wx, 0, 100), clamp(wy, 0, 100)];
}
