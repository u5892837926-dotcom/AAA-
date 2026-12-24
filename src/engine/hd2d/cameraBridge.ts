/**
 * 3D CityMap ↔ 2D DOM 覆盖层投影桥接。
 *
 * - 3D 激活时由 CityMap3D 注册投影、反投影与当前 yaw 查询钩子；
 * - 2D 模式或离开 3D 场景卸载时立即清理，perspective.ts 自动退回原 2.5D 单应公式，零回归。
 */
export type WorldProjector = (wx: number, wy: number) => [number, number] | null;
export type ScreenUnprojector = (sx: number, sy: number) => [number, number] | null;
export type CameraYawGetter = () => number;

let activeProjector: WorldProjector | null = null;
let activeUnprojector: ScreenUnprojector | null = null;
let activeYawGetter: CameraYawGetter | null = null;

export function setCity3DProjectionHooks(
  projector: WorldProjector | null,
  unprojector: ScreenUnprojector | null,
  yawGetter: CameraYawGetter | null = null,
): void {
  activeProjector = projector;
  activeUnprojector = unprojector;
  activeYawGetter = yawGetter;
}

export function clearCity3DProjectionHooks(): void {
  activeProjector = null;
  activeUnprojector = null;
  activeYawGetter = null;
}

export function isCity3DProjectionActive(): boolean {
  return activeProjector !== null && activeUnprojector !== null;
}

export function projectWithBridge(wx: number, wy: number): [number, number] | null {
  if (!activeProjector) return null;
  return activeProjector(wx, wy);
}

export function unprojectWithBridge(sx: number, sy: number): [number, number] | null {
  if (!activeUnprojector) return null;
  return activeUnprojector(sx, sy);
}

export function getCity3DCameraYaw(): number {
  if (!activeYawGetter) return 0;
  return activeYawGetter();
}
