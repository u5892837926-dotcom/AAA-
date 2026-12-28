import type { Facing } from '../engine/streetMotion';
import type { NeighborNpcId } from '../engine/residentialMotion';

export type StreetShopId =
  | 'nanfeng_florist'
  | 'dongqiao_books'
  | 'camellia_cafe'
  | 'rihe_bakery'
  | 'qinghe_store'
  | 'dongqiao_fruit';

export type StreetZone = 'street' | 'residential';
export type HomeStationId = 'bed' | 'desk' | 'kitchen' | 'bathroom' | 'wardrobe';
export type StreetRoomId = StreetShopId | 'home';

export interface ResidentialVisualNeighbor {
  prop?: import('../data/neighbors').NeighborScheduleSlot['prop'];
  sheltered: boolean;
  id: NeighborNpcId;
  name: string;
  activity: string;
  x: number;
  y: number;
  facing: Facing;
}

export interface HomeVisualState {
  renting: boolean;
  bedLevel: 1 | 2 | 3;
  deskLevel: 1 | 2 | 3;
  applianceLevel: 1 | 2 | 3;
  activeNeighbors?: ResidentialVisualNeighbor[];
}

export interface StreetShopCenterSpec {
  id: StreetShopId;
  name: string;
  centerX: number;
  keeper: string;
  actor: string;
}

// Canonical order for facades, floor plans, counters and map pins.
export const STREET_SHOP_CENTERS: readonly StreetShopCenterSpec[] = [
  {
    id: 'nanfeng_florist',
    name: '南风花房',
    centerX: -720,
    actor: 'station_master_liu',
    keeper: '刘站长',
  },
  { id: 'dongqiao_books', name: '东桥书局', centerX: -360, actor: 'teacher_he', keeper: '何老师' },
  { id: 'camellia_cafe', name: '山茶咖啡', centerX: 0, actor: 'old_classmate', keeper: '大宇' },
  { id: 'rihe_bakery', name: '日和面包', centerX: 360, actor: 'auntie_wang', keeper: '王婶' },
  { id: 'qinghe_store', name: '青禾商店', centerX: 720, actor: 'partner', keeper: '阿凯' },
  { id: 'dongqiao_fruit', name: '东桥果行', centerX: 1080, actor: 'old_hai', keeper: '老海' },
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
  zone?: StreetZone;
  room?: StreetRoomId;
  entrance?: StreetShopId;
  speakerShop?: StreetShopId;
  minute?: number;
  /** Business-hours state per shop (continuous city clock). */
  shopsOpen?: Partial<Record<StreetShopId, boolean>>;
  alleyPortal?: number;
  canExitResidential?: boolean;
  nearHomeDoor?: boolean;
  nearLandlordBoard?: boolean;
  nearKiosk?: boolean;
  homeStation?: HomeStationId;
  nearNeighborId?: NeighborNpcId;
  nearNeighborName?: string;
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
  markShop(id?: StreetShopId | 'residential'): void;
  getSnapshot(): StreetWorldSnapshot;
  /** Sets the continuous city clock (minutes after midnight). */
  setTime?(minute: number): void;
  /** Freezes / resumes natural city-clock drift (bag, settings, long talks, plot choices). */
  setClockPaused?(paused: boolean): void;
  enterResidential?: () => void;
  leaveResidential?: () => void;
  enterHome?: () => void;
  leaveHome?: () => void;
  setHomeVisualState?: (visual: HomeVisualState) => void;
  showDoorNotice?: (text: string) => void;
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
