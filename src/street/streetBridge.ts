export type StreetShopId =
  | 'nanfeng_florist'
  | 'dongqiao_books'
  | 'camellia_cafe'
  | 'rihe_bakery'
  | 'qinghe_store';

export interface StreetShopCenterSpec {
  id: StreetShopId;
  name: string;
  centerX: number;
}

/**
 * Matches the 5 storefront centers in src/street.ts:
 * `const shops = ['南风花房', '东桥书局', '山茶咖啡', '日和面包', '青禾商店'];`
 * `const centers = shops.map((_, i) => (i - 2) * 360);`
 */
export const STREET_SHOP_CENTERS: readonly StreetShopCenterSpec[] = [
  { id: 'nanfeng_florist', name: '南风花房', centerX: -720 },
  { id: 'dongqiao_books', name: '东桥书局', centerX: -360 },
  { id: 'camellia_cafe', name: '山茶咖啡', centerX: 0 },
  { id: 'rihe_bakery', name: '日和面包', centerX: 360 },
  { id: 'qinghe_store', name: '青禾商店', centerX: 720 },
] as const;

export interface StreetProximityInfo {
  nearestShopId: StreetShopId | null;
  nearestShopName: string | null;
  canEnterCafe: boolean;
  canExitCafe: boolean;
  nearCafeBar: boolean;
}

export interface StreetWorldSnapshot extends StreetProximityInfo {
  x: number;
  y: number;
  inside: boolean;
  period: number;
  rain: boolean;
  room?: StreetShopId;
  speakerShop?: StreetShopId;
  minute?: number;
}

export interface StreetRuntimeController {
  sandbox?: boolean;
  side?: {
    setTime: (minute: number) => void;
    travel: (id: StreetShopId) => void;
    interact: () => void;
    restart: () => void;
    talking: () => boolean;
    history: string[];
  };
  markShop(id?: StreetShopId): void;
  getSnapshot(): StreetWorldSnapshot;
  setInputLocked(locked: boolean): void;
  setHudDelegated(delegated: boolean): void;
  setMenuMode(enabled: boolean): void;
  setPeriod(period: number): void;
  setRain(rain: boolean): void;
  toggleInsideCafe(): boolean;
  onInteract(listener: (snapshot: StreetWorldSnapshot) => void): () => void;
  onStateChange(listener: (snapshot: StreetWorldSnapshot) => void): () => void;
}

export function resolveStreetProximity(x: number, y: number, inside: boolean): StreetProximityInfo {
  if (inside) {
    const canExitCafe = Math.abs(x) <= 52 && y >= 490;
    const nearCafeBar = x >= -335 && x <= -95 && y >= 150 && y <= 245;
    return {
      nearestShopId: nearCafeBar ? 'camellia_cafe' : null,
      nearestShopName: nearCafeBar ? '山茶咖啡' : null,
      canEnterCafe: false,
      canExitCafe,
      nearCafeBar,
    };
  }

  const canEnterCafe = Math.abs(x) <= 52 && y <= 135;
  let nearest: StreetShopCenterSpec | null = null;
  let bestDist = Infinity;

  if (y <= 138) {
    for (const shop of STREET_SHOP_CENTERS) {
      const dist = Math.abs(x - shop.centerX);
      if (dist <= 68 && dist < bestDist) {
        bestDist = dist;
        nearest = shop;
      }
    }
  }

  return {
    nearestShopId: nearest ? nearest.id : null,
    nearestShopName: nearest ? nearest.name : null,
    canEnterCafe,
    canExitCafe: false,
    nearCafeBar: false,
  };
}

let activeController: StreetRuntimeController | null = null;
const readyListeners = new Set<(ctrl: StreetRuntimeController) => void>();

export function registerStreetController(controller: StreetRuntimeController): void {
  activeController = controller;
  for (const listener of readyListeners) {
    listener(controller);
  }
  readyListeners.clear();
}

export function getStreetController(): StreetRuntimeController | null {
  return activeController;
}

export function onStreetControllerReady(
  listener: (controller: StreetRuntimeController) => void,
): () => void {
  if (activeController) {
    listener(activeController);
    return () => {};
  }
  readyListeners.add(listener);
  return () => {
    readyListeners.delete(listener);
  };
}
