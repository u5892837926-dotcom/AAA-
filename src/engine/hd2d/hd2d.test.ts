import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import {
  clearCity3DProjectionHooks,
  getCity3DCameraYaw,
  isCity3DProjectionActive,
  setCity3DProjectionHooks,
} from './cameraBridge';
import {
  applyCameraDrag,
  applyCameraWheel,
  clampDistance,
  clampPitchRad,
  clampYawRad,
  computeCameraPose,
  createCameraRigState,
  createOcclusionState,
  screenInputToWorldDir,
  stepCameraRig,
  stepOcclusionState,
  triggerCameraReset,
} from './cameraRig';
import { DEG_TO_RAD, HD2D_FROZEN_CONFIG, RAD_TO_DEG } from './config';
import {
  cloneLightingState,
  computeTargetLighting,
  HD2D_URBAN_NEON_PALETTE,
  stepLightingState,
} from './lighting';
import {
  projectWorldToScreenPct,
  threeXZToWorldLogic,
  unprojectScreenPctToWorld,
  worldLogicToThreeXZ,
} from './projection';
import {
  CITY3D_STORAGE_KEY,
  isMapSupportedFor3D,
  resolveInitialRenderMode,
} from './renderMode';
import { projectWorldPoint, unprojectScreenPoint } from '../perspective';
import { DEFAULT_SETTINGS, loadSettings } from '../settings';
import { TEX_BASE } from '../../render3d/textures';

afterEach(() => {
  clearCity3DProjectionHooks();
});

describe('HD-2D P1 冻结基线与核心模块', () => {
  it('P1-0: 冻结参数表完全锁定口径值', () => {
    expect(HD2D_FROZEN_CONFIG.defaultRenderMode).toBe('2d');
    expect(HD2D_FROZEN_CONFIG.supportedMaps).toEqual(['business']);
    expect(HD2D_FROZEN_CONFIG.camera.fovDeg).toBe(32);
    expect(HD2D_FROZEN_CONFIG.camera.pitchDefaultDeg).toBe(32);
    expect(HD2D_FROZEN_CONFIG.camera.pitchMinDeg).toBe(30);
    expect(HD2D_FROZEN_CONFIG.camera.pitchMaxDeg).toBe(34);
    expect(HD2D_FROZEN_CONFIG.camera.distanceDefault).toBe(26);
    expect(HD2D_FROZEN_CONFIG.camera.distanceMin).toBe(22);
    expect(HD2D_FROZEN_CONFIG.camera.distanceMax).toBe(34);
    expect(HD2D_FROZEN_CONFIG.camera.yawMinDeg).toBe(-35);
    expect(HD2D_FROZEN_CONFIG.camera.yawMaxDeg).toBe(35);
    expect(HD2D_FROZEN_CONFIG.camera.resetDurationSec).toBe(0.6);
    expect(isMapSupportedFor3D('business')).toBe(true);
    expect(isMapSupportedFor3D('living')).toBe(false);
  });

  it('P1-1: TEX_BASE 使用相对路径（非前导斜杠），适配 Electron file://', () => {
    expect(TEX_BASE.startsWith('./') || TEX_BASE.startsWith('assets/')).toBe(true);
    expect(TEX_BASE.startsWith('/')).toBe(false);
  });

  it('P1-0 / 老设置兼容: 缺少 renderMode 字段或非法值均回退 2D，URL 与 localStorage 优先级正确', () => {
    expect(DEFAULT_SETTINGS.renderMode).toBe('2d');

    // 模拟老版本 localStorage（无 renderMode 字段）
    const store = new Map<string, string>();
    store.set(
      'gaoqiang_life_settings_v1',
      JSON.stringify({
        animationSpeed: 'fast',
        autoAdvanceMode: true,
        difficulty: 'hard',
        sfxEnabled: false,
        ambientEnabled: true,
      }),
    );
    const origLocalStorage = globalThis.localStorage;
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => store.set(k, v),
      },
    });
    try {
      const loaded = loadSettings();
      expect(loaded.renderMode).toBe('2d');
      expect(loaded.animationSpeed).toBe('fast');
      expect(loaded.difficulty).toBe('hard');
    } finally {
      Object.defineProperty(globalThis, 'localStorage', {
        configurable: true,
        value: origLocalStorage,
      });
    }

    const memGet = (map: Record<string, string>) => (k: string) => map[k] ?? null;
    expect(resolveInitialRenderMode(undefined, '', memGet({}))).toBe('2d');
    expect(resolveInitialRenderMode('2d', '?render=3d', memGet({}))).toBe('3d');
    expect(resolveInitialRenderMode('2d', '?city3d=1', memGet({}))).toBe('3d');
    expect(resolveInitialRenderMode('3d', '?city2d=1', memGet({ [CITY3D_STORAGE_KEY]: '1' }))).toBe(
      '2d',
    );
    expect(resolveInitialRenderMode('3d', '?render=2d', memGet({ [CITY3D_STORAGE_KEY]: '1' }))).toBe(
      '2d',
    );
    expect(resolveInitialRenderMode('3d', '', memGet({ [CITY3D_STORAGE_KEY]: '0' }))).toBe('2d');
    expect(resolveInitialRenderMode('2d', '', memGet({ [CITY3D_STORAGE_KEY]: '1' }))).toBe('3d');
    expect(resolveInitialRenderMode('3d', '', memGet({}))).toBe('3d');
  });

  it('P1-2: CameraRig 限位、单调阻尼跟随（零过冲）、滚轮缩放与 R 键 0.6s 精确复位', () => {
    const rig = createCameraRigState(0, 0);
    // 极限拖拽与缩放应被严格夹在冻结区间
    applyCameraDrag(rig, 99999, 99999);
    expect(rig.yawTarget * RAD_TO_DEG).toBeCloseTo(-35, 5);
    expect(rig.pitchTarget * RAD_TO_DEG).toBeCloseTo(34, 5);
    applyCameraDrag(rig, -99999, -99999);
    expect(rig.yawTarget * RAD_TO_DEG).toBeCloseTo(35, 5);
    expect(rig.pitchTarget * RAD_TO_DEG).toBeCloseTo(30, 5);

    applyCameraWheel(rig, 99999);
    expect(rig.distanceTarget).toBe(34);
    applyCameraWheel(rig, -99999);
    expect(rig.distanceTarget).toBe(22);

    // 显式夹紧工具验证
    expect(clampYawRad(100) * RAD_TO_DEG).toBeCloseTo(35, 5);
    expect(clampPitchRad(0) * RAD_TO_DEG).toBeCloseTo(30, 5);
    expect(clampDistance(5)).toBe(22);
    expect(clampDistance(99)).toBe(34);

    // 初始化首帧后移动主角，验证阻尼单调趋近（无过冲）
    stepCameraRig(rig, 0, 0, 0.016);
    rig.yaw = 0;
    rig.yawTarget = 0;
    let prevX = rig.targetX;
    for (let i = 0; i < 60; i++) {
      stepCameraRig(rig, 12, 0, 1 / 60);
      expect(rig.targetX).toBeGreaterThanOrEqual(prevX - 1e-9);
      expect(rig.targetX).toBeLessThanOrEqual(12 + 1e-9);
      prevX = rig.targetX;
    }
    expect(rig.targetX).toBeGreaterThan(11.8);

    // 偏移后按 R 复位：0.6s 内严格回到冻结默认姿态
    rig.yaw = 32 * DEG_TO_RAD;
    rig.pitch = 30.2 * DEG_TO_RAD;
    rig.distance = 33.5;
    triggerCameraReset(rig);
    for (let i = 0; i < 36; i++) {
      stepCameraRig(rig, 12, 0, 1 / 60);
    }
    expect(rig.resetAnim).toBeNull();
    expect(rig.yaw * RAD_TO_DEG).toBeCloseTo(0, 4);
    expect(rig.pitch * RAD_TO_DEG).toBeCloseTo(32, 4);
    expect(rig.distance).toBeCloseTo(26, 4);
  });

  it('P1-2: 4 个 yaw 朝向下 WASD 屏幕方向映射与相机朝向一致', () => {
    const yawsDeg = [-35, -15, 0, 35];
    for (const deg of yawsDeg) {
      const yaw = deg * DEG_TO_RAD;
      // 相机前方单位向量 (-sin(yaw), -cos(yaw))，右方单位向量 (cos(yaw), -sin(yaw))
      const [wxW, wyW] = screenInputToWorldDir(0, -1, yaw);
      const [wxS, wyS] = screenInputToWorldDir(0, 1, yaw);
      const [wxD, wyD] = screenInputToWorldDir(1, 0, yaw);
      const [wxA, wyA] = screenInputToWorldDir(-1, 0, yaw);

      expect(wxW).toBeCloseTo(-Math.sin(yaw), 5);
      expect(wyW).toBeCloseTo(-Math.cos(yaw), 5);
      expect(wxS).toBeCloseTo(Math.sin(yaw), 5);
      expect(wyS).toBeCloseTo(Math.cos(yaw), 5);
      expect(wxD).toBeCloseTo(Math.cos(yaw), 5);
      expect(wyD).toBeCloseTo(-Math.sin(yaw), 5);
      expect(wxA).toBeCloseTo(-Math.cos(yaw), 5);
      expect(wyA).toBeCloseTo(Math.sin(yaw), 5);

      // W 与 D 严格正交且为单位长度
      expect(wxW * wxD + wyW * wyD).toBeCloseTo(0, 5);
      expect(Math.hypot(wxW, wyW)).toBeCloseTo(1, 5);
    }
  });

  it('P1-3: 3D 投影与 Raycaster y=0 反投影在 20 采样点 × 4 种 yaw 下严格可逆（误差 < 0.05）', () => {
    // 20 个覆盖主角周边可视区域的地面采样点（4 种 yaw 均在视锥内）
    const samplePoints: Array<[number, number]> = [
      [38, 34],
      [44, 34],
      [50, 34],
      [56, 34],
      [62, 34],
      [38, 41],
      [44, 41],
      [50, 41],
      [56, 41],
      [62, 41],
      [40, 47],
      [46, 47],
      [50, 47],
      [54, 47],
      [60, 47],
      [42, 53],
      [47, 53],
      [50, 53],
      [53, 53],
      [58, 53],
    ];
    expect(samplePoints.length).toBe(20);

    const camera = new THREE.PerspectiveCamera(32, 1460 / 920, 0.1, 420);
    const yawsDeg = [-35, -15, 0, 35];

    for (const yawDeg of yawsDeg) {
      const rig = createCameraRigState(0, 0);
      rig.yaw = yawDeg * DEG_TO_RAD;
      rig.yawTarget = rig.yaw;
      rig.pitch = 32 * DEG_TO_RAD;
      rig.distance = 26;
      const pose = computeCameraPose(rig);
      camera.position.set(...pose.position);
      camera.lookAt(...pose.target);
      camera.updateMatrixWorld(true);
      camera.updateProjectionMatrix();

      // 注册桥接并验证 perspective.ts 自动委托
      setCity3DProjectionHooks(
        (wx, wy) => {
          const p = projectWorldToScreenPct(camera, wx, wy, 0);
          return [p.sx, p.sy];
        },
        (sx, sy) => unprojectScreenPctToWorld(camera, sx, sy, false),
        () => rig.yaw,
      );
      expect(isCity3DProjectionActive()).toBe(true);
      expect(getCity3DCameraYaw()).toBeCloseTo(rig.yaw, 6);

      for (const [wx, wy] of samplePoints) {
        const [sx, sy] = projectWorldPoint(wx, wy);
        const [rx, ry] = unprojectScreenPoint(sx, sy);
        const err = Math.hypot(rx - wx, ry - wy);
        expect(err).toBeLessThan(HD2D_FROZEN_CONFIG.projectionToleranceWorldPct);
        expect(err).toBeLessThan(1e-3);
      }
    }

    // 卸载桥接后自动退回经典 2.5D 单应投影且同样可逆
    clearCity3DProjectionHooks();
    expect(isCity3DProjectionActive()).toBe(false);
    expect(getCity3DCameraYaw()).toBe(0);
    const [p2x, p2y] = projectWorldPoint(50, 50);
    const [u2x, u2y] = unprojectScreenPoint(p2x, p2y);
    expect(Math.hypot(u2x - 50, u2y - 50)).toBeLessThan(0.01);

    // 坐标互转验证
    const [tx, tz] = worldLogicToThreeXZ(75, 25);
    expect(threeXZToWorldLogic(tx, tz)).toEqual([75, 25]);
  });

  it('P1-4: 晨/昼/黄昏/夜 + 雨天连续插值平滑过渡，夜晚保持都市霓虹色卡', () => {
    const dawn = computeTargetLighting('dawn', 1, false);
    const day = computeTargetLighting('day', 2, false);
    const dusk = computeTargetLighting('dusk', 3, false);
    const night = computeTargetLighting('night', 4, false);
    const rainyNight = computeTargetLighting('night', 4, true);

    // 都市夜景霓虹发光强度明显高于白昼且天空深暗蓝黑
    expect(night.neonEmissiveIntensity).toBeGreaterThan(day.neonEmissiveIntensity * 3);
    expect(night.sky.r).toBeLessThan(0.1);
    expect(night.sky.b).toBeGreaterThan(night.sky.r);
    expect(rainyNight.sunIntensity).toBeLessThan(night.sunIntensity);
    expect(rainyNight.groundRoughness).toBeLessThan(night.groundRoughness);
    expect(HD2D_URBAN_NEON_PALETTE.dusk.sunColor.r).toBeGreaterThan(0.8);

    // 连续过渡：单帧绝不跳变，累计 1.5s 后平滑收敛到目标
    const cur = cloneLightingState(dawn);
    stepLightingState(cur, night, 1 / 60);
    expect(cur.sunIntensity).toBeLessThan(dawn.sunIntensity);
    expect(cur.sunIntensity).toBeGreaterThan(night.sunIntensity);

    for (let i = 0; i < 120; i++) {
      stepLightingState(cur, night, 1 / 60);
    }
    expect(cur.sunIntensity).toBeCloseTo(night.sunIntensity, 2);
    expect(cur.neonEmissiveIntensity).toBeCloseTo(night.neonEmissiveIntensity, 2);
    expect(dusk.lampIntensity).toBeGreaterThan(day.lampIntensity);
  });

  it('P1-2 遮挡可读性: <0.5s 显形、离开恢复、连续快速穿过多栋建筑无闪烁无状态残留', () => {
    const occ = createOcclusionState();

    // 1. 持续遮挡 0.4s（< 0.5s 阈值）必须达到完全可读（alpha === 1）
    for (let i = 0; i < 24; i++) {
      stepOcclusionState(occ, true, 1 / 60);
    }
    expect(occ.alpha).toBe(1);

    // 2. 离开遮挡 0.4s 后必须完整归零
    for (let i = 0; i < 24; i++) {
      stepOcclusionState(occ, false, 1 / 60);
    }
    expect(occ.alpha).toBe(0);

    // 3. 连续快速穿过多栋建筑（单帧抖动遮挡 20 次）不应误触发闪烁，结束后无状态残留
    for (let i = 0; i < 20; i++) {
      stepOcclusionState(occ, i % 2 === 0, 1 / 60);
    }
    expect(occ.alpha).toBe(0);
    expect(occ.occludedStable).toBe(false);
  });
});
