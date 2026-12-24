import type { MapId } from '../../types/game';

export const DEG_TO_RAD = Math.PI / 180;
export const RAD_TO_DEG = 180 / Math.PI;

/**
 * P1 冻结参数基线（与 GPT 2026-12-24 17:42 / 17:44 拍板口径一致）。
 * 任何改动视为正式变更请求，须经项目主管与验收方重签。
 */
export const HD2D_FROZEN_CONFIG = Object.freeze({
  /** P1 仅验收单张产业区 CityMap；生活区自动回退 2D，不提前扩展范围 */
  supportedMaps: Object.freeze(['business'] as readonly MapId[]),
  /** 逻辑世界 [0..100]² → Three.js 世界 [-60..60]²（单位：米） */
  worldScale: 1.2,
  /** 默认渲染模式（P1 安全默认 2D；老设置缺字段亦按 2D 处理） */
  defaultRenderMode: '2d' as const,
  camera: Object.freeze({
    fovDeg: 32,
    pitchDefaultDeg: 32,
    pitchMinDeg: 30,
    pitchMaxDeg: 34,
    distanceDefault: 26,
    distanceMin: 22,
    distanceMax: 34,
    yawDefaultDeg: 0,
    yawMinDeg: -35,
    yawMaxDeg: 35,
    /** 指数阻尼系数（单调临界收敛，零过冲、零抖动） */
    followLambda: 5.0,
    followLambdaY: 3.5,
    rotateLambda: 7.0,
    pitchLambda: 6.0,
    zoomLambda: 6.0,
    /** 朝镜头前方的微前瞻偏移（米） */
    lookAhead: 2.2,
    /** 按 R 复位平滑收敛总时长（秒） */
    resetDurationSec: 0.6,
    near: 0.1,
    far: 420,
    targetHeightY: 1.0,
  }),
  occlusion: Object.freeze({
    /** 遮挡后角色轮廓显形耗时（秒，< 0.5s 硬门槛） */
    revealTimeSec: 0.18,
    /** 离开遮挡后恢复耗时（秒） */
    restoreTimeSec: 0.18,
    /** 去抖迟滞（秒），防止连续穿过多栋建筑闪烁 */
    hysteresisSec: 0.08,
    maxSilhouetteOpacity: 0.88,
  }),
  /** 3D 投影与 Raycaster y=0 反投影可逆容差（逻辑世界百分比） */
  projectionToleranceWorldPct: 0.05,
});

export type RenderMode = '2d' | '3d';
