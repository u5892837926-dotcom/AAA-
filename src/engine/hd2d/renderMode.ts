import type { MapId } from '../../types/game';
import { HD2D_FROZEN_CONFIG, type RenderMode } from './config';

export const CITY3D_STORAGE_KEY = 'gaoqian_city3d';

export function isMapSupportedFor3D(mapId: MapId): boolean {
  return HD2D_FROZEN_CONFIG.supportedMaps.includes(mapId);
}

/**
 * 计算主地图初始渲染模式（P1 默认 2D）：
 * 优先级：
 * 1. URL 显式回退 `?city2d=1` / `?render=2d` → '2d'
 * 2. URL 显式开启 `?render=3d` / `?city3d=1` → '3d'
 * 3. localStorage `gaoqian_city3d === '0'` → '2d'
 * 4. localStorage `gaoqian_city3d === '1'` → '3d'
 * 5. settings.renderMode（老存档/老设置缺字段默认 '2d'）
 */
export function resolveInitialRenderMode(
  settingsMode: RenderMode | undefined,
  search?: string,
  storageGet?: (key: string) => string | null,
): RenderMode {
  try {
    const queryStr =
      search !== undefined ? search : typeof window !== 'undefined' ? window.location.search : '';
    const q = new URLSearchParams(queryStr);
    if (q.get('city2d') === '1' || q.get('render') === '2d') return '2d';
    if (q.get('render') === '3d' || q.get('city3d') === '1') return '3d';

    const rawFlag =
      storageGet !== undefined
        ? storageGet(CITY3D_STORAGE_KEY)
        : typeof window !== 'undefined'
          ? window.localStorage.getItem(CITY3D_STORAGE_KEY)
          : null;
    if (rawFlag === '0') return '2d';
    if (rawFlag === '1') return '3d';
  } catch {
    // storage / URL unavailable -> safe fallback
  }
  return settingsMode === '3d' ? '3d' : '2d';
}

export function persistCity3DFlag(mode: RenderMode): void {
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(CITY3D_STORAGE_KEY, mode === '3d' ? '1' : '0');
    }
  } catch {
    // ignore storage errors
  }
}

export function isWebGLAvailable(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    return Boolean(gl);
  } catch {
    return false;
  }
}
