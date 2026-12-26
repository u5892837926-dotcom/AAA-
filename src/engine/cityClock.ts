import clockJson from '../../public/data/clock.json';
import type { DayPhase, GameState } from '../types/game';
import type { StreetShopId } from '../street/streetBridge';
import { getTimeOfDayInfo, normalizeClockMinutes } from './worldClock';

/** Tunable trial parameters live in public/data/clock.json. */
export interface SkyKeyframe {
  minute: number;
  tint: string;
  ambient: number;
  night: number;
  interior: string;
}

export interface ClockShopHours {
  id: StreetShopId;
  open: string;
  close: string;
  fadeMinutes: number;
}

export interface ClockConfig {
  version: number;
  note?: string;
  wander: { realMinutesToGameMinutes: number };
  pausedBy: string[];
  actions: {
    fallbackMinutesByKind: Record<string, number>;
    byActionId: Record<string, number>;
  };
  quarterConfirm: { resumeAtMinutes: number };
  solar: { sunriseMinutes: number; sunsetMinutes: number; maxElevationDeg: number };
  sky: { keyframes: SkyKeyframe[] };
  lights: {
    lampStartDarkness: number;
    lampFullDarkness: number;
    shopStartDarkness: number;
    shopStaggerPerShop: number;
    shopFadeWidth: number;
  };
  shops: ClockShopHours[];
  pedestrians: { minActive: number; maxActive: number; hourlyDensity: number[] };
}

export const CLOCK_CONFIG: ClockConfig = clockJson as unknown as ClockConfig;

let activeConfig: ClockConfig = CLOCK_CONFIG;

export function setActiveClockConfig(config?: ClockConfig | null): void {
  activeConfig = config ?? CLOCK_CONFIG;
}

export function getClockConfig(config?: ClockConfig | null): ClockConfig {
  return config ?? activeConfig;
}

export type PauseReason = 'bag' | 'settings' | 'longTalk' | 'majorChoice';

/** Reasons that freeze the city clock. Non-listed overlays let time keep flowing. */
export function pauseReasonFor(ui: {
  drawer: string;
  phoneApp?: string;
  talking?: boolean;
  mandatory?: boolean;
}): PauseReason | null {
  if (ui.mandatory || ui.drawer === 'event' || ui.drawer === 'report') return 'majorChoice';
  if (ui.drawer === 'bag') return 'bag';
  if (ui.drawer === 'phone' && ui.phoneApp === 'settings') return 'settings';
  if (ui.talking || ui.drawer === 'talk' || ui.drawer === 'shop') return 'longTalk';
  return null;
}

export interface SkyState {
  minutes: number;
  hhmm: string;
  phase: DayPhase;
  phaseLabel: string;
  elevationDeg: number;
  sunSin: number;
  /** 0 = deep night sky light, 1 = full daylight. */
  daylight: number;
  /** 0..1 direct sunlight used for cast shadows and sunbeams. */
  sunStrength: number;
  /** 0..1 warmth near sunrise / sunset. */
  golden: number;
  darkness: number;
  /** Ambient multiply tint + its strength. */
  tint: string;
  ambientAlpha: number;
  interiorTint: string;
  /** 0..1 deep-night factor for windows, interiors and vehicle lamps. */
  night: number;
  /** 0..1 artificial light level (lamps, windows, pools, vehicle lights). */
  lightAlpha: number;
  shadowSide: 1 | -1;
  shadowDx: number;
  shadowDy: number;
  shadowAlpha: number;
  shadowReach: number;
}

export function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge1 === edge0) return x >= edge1 ? 1 : 0;
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function parseHex(hex: string): [number, number, number] {
  const raw = hex.replace('#', '');
  const n = parseInt(raw.slice(0, 6), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function toHex(r: number, g: number, b: number): string {
  const c = (v: number) =>
    Math.max(0, Math.min(255, Math.round(v)))
      .toString(16)
      .padStart(2, '0');
  return '#' + c(r) + c(g) + c(b);
}

export function mixColor(a: string, b: string, t: number): string {
  const [ar, ag, ab] = parseHex(a);
  const [br, bg, bb] = parseHex(b);
  const k = clamp01(t);
  return toHex(ar + (br - ar) * k, ag + (bg - ag) * k, ab + (bb - ab) * k);
}

export function multiplyHex(a: string, b: string): string {
  const [ar, ag, ab] = parseHex(a);
  const [br, bg, bb] = parseHex(b);
  return toHex((ar * br) / 255, (ag * bg) / 255, (ab * bb) / 255);
}

/** Wrap any minute value into [0, 1440). */
export function wrapMinutes(minutes: number): number {
  if (!Number.isFinite(minutes)) return 0;
  return (((minutes % 1440) + 1440) % 1440) || 0;
}

/** Advance by a fixed delta. The city clock never touches the quarter or turn. */
export function advanceGameMinutes(minutes: number | undefined, deltaMinutes: number): number {
  const base = normalizeClockMinutes(minutes);
  return normalizeClockMinutes(base + Math.round(deltaMinutes));
}

/** Real-time wandering: default 1 real minute = 8 game minutes. */
export function wanderGameMinutesPerSecond(config?: ClockConfig | null): number {
  return getClockConfig(config).wander.realMinutesToGameMinutes / 60;
}

export function advanceWander(
  minutes: number,
  realSeconds: number,
  config?: ClockConfig | null,
): number {
  const rate = wanderGameMinutesPerSecond(config);
  return wrapMinutes(minutes + Math.max(0, realSeconds) * rate);
}

export function formatClock(minutes: number): string {
  const m = wrapMinutes(Math.floor(minutes));
  const h = Math.floor(m / 60);
  return `${String(h).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

/** Solar elevation angle in degrees for the configured sunrise / sunset. */
export function solarElevationDeg(minutes: number, config?: ClockConfig | null): number {
  const { sunriseMinutes, sunsetMinutes, maxElevationDeg } = getClockConfig(config).solar;
  const m = wrapMinutes(minutes);
  const dayLength = sunsetMinutes - sunriseMinutes;
  if (m >= sunriseMinutes && m <= sunsetMinutes) {
    const f = (m - sunriseMinutes) / dayLength;
    return maxElevationDeg * Math.sin(Math.PI * f);
  }
  // Night mirrors the arc below the horizon so dawn/dusk blend symmetrically.
  const nightLength = 1440 - dayLength;
  const sinceSunset = m > sunsetMinutes ? m - sunsetMinutes : m + 1440 - sunsetMinutes;
  const f = sinceSunset / nightLength;
  return -maxElevationDeg * Math.sin(Math.PI * f);
}

function sampleKeyframes(minutes: number, config: ClockConfig) {
  const frames = config.sky.keyframes;
  const m = wrapMinutes(minutes);
  let i = 0;
  while (i < frames.length - 2 && m >= frames[i + 1].minute) i++;
  const a = frames[i];
  const b = frames[Math.min(frames.length - 1, i + 1)];
  const span = Math.max(1, b.minute - a.minute);
  const t = clamp01((m - a.minute) / span);
  return {
    tint: mixColor(a.tint, b.tint, t),
    ambient: a.ambient + (b.ambient - a.ambient) * t,
    night: a.night + (b.night - a.night) * t,
    interiorTint: mixColor(a.interior, b.interior, t),
  };
}

/** Continuous sky / lighting state derived from the minute of day. */
export function skyAt(minutes: number, config?: ClockConfig | null): SkyState {
  const cfg = getClockConfig(config);
  const m = wrapMinutes(minutes);
  const elevationDeg = solarElevationDeg(m, cfg);
  const sunSin = Math.sin((elevationDeg * Math.PI) / 180);
  const daylight = smoothstep(-0.1, 0.3, sunSin);
  const sunStrength = smoothstep(-0.02, 0.22, sunSin);
  const golden = Math.exp(-(((sunSin - 0.06) / 0.2) ** 2));
  const darkness = 1 - daylight;
  const light = cfg.lights;
  const lightAlpha = smoothstep(light.lampStartDarkness, light.lampFullDarkness, darkness);
  const frame = sampleKeyframes(m, cfg);
  const solarNoon = (cfg.solar.sunriseMinutes + cfg.solar.sunsetMinutes) / 2;
  const shadowSide: 1 | -1 = m < solarNoon ? 1 : -1;
  const low = 1 - sunStrength;
  const info = getTimeOfDayInfo(Math.floor(m));
  return {
    minutes: m,
    hhmm: formatClock(m),
    phase: info.phase,
    phaseLabel: info.phaseLabel,
    elevationDeg,
    sunSin,
    daylight,
    sunStrength,
    golden,
    darkness,
    tint: frame.tint,
    ambientAlpha: frame.ambient,
    interiorTint: frame.interiorTint,
    night: frame.night,
    lightAlpha,
    shadowSide,
    // Low sun => long shadow; near noon => short. Shadows only exist above the horizon.
    shadowDx: shadowSide * (8 + 26 * low ** 1.2) * smoothstep(0, 0.05, sunSin),
    shadowDy: (3 + 9 * low) * smoothstep(0, 0.05, sunSin),
    shadowAlpha: (0.18 + 0.42 * sunStrength) * smoothstep(0, 0.06, sunSin),
    shadowReach: 26 + 30 * low,
  };
}

function parseHm(hm: string): number {
  const [h, m] = hm.split(':').map(Number);
  return ((h % 24) * 60 + (m || 0)) % 1440;
}

export function getShopHours(shopId: StreetShopId, config?: ClockConfig | null) {
  const cfg = getClockConfig(config);
  const entry = cfg.shops.find((s) => s.id === shopId);
  if (!entry) return undefined;
  return {
    id: entry.id,
    open: entry.open,
    close: entry.close,
    openMinutes: parseHm(entry.open),
    closeMinutes: parseHm(entry.close),
    fadeMinutes: Math.max(1, entry.fadeMinutes ?? 10),
  };
}

/** Smooth 0..1 business-hours factor (ramps over fadeMinutes at open and close). */
export function shopOpenFactor(shopId: StreetShopId, minutes: number): number {
  const hours = getShopHours(shopId);
  if (!hours) return 1;
  const m = wrapMinutes(minutes);
  if (m < hours.openMinutes || m >= hours.closeMinutes) return 0;
  return Math.min(
    1,
    (m - hours.openMinutes) / hours.fadeMinutes,
    (hours.closeMinutes - m) / hours.fadeMinutes,
  );
}

export function isShopOpenAt(shopId: StreetShopId, minutes: number): boolean {
  const hours = getShopHours(shopId);
  if (!hours) return true;
  const m = wrapMinutes(minutes);
  return m >= hours.openMinutes && m < hours.closeMinutes;
}

/**
 * Per-shop artificial light level. As darkness rises shops light up one after
 * another (staggered thresholds); at dawn the same thresholds switch them off
 * in reverse. Closed shops always stay dark.
 */
export function shopLightLevel(
  shopIndex: number,
  sky: SkyState,
  config?: ClockConfig | null,
): number {
  const cfg = getClockConfig(config);
  const shop = cfg.shops[shopIndex];
  if (!shop) return 0;
  const light = cfg.lights;
  const threshold = light.shopStartDarkness + shopIndex * light.shopStaggerPerShop;
  const stagger = clamp01((sky.darkness - threshold) / Math.max(0.001, light.shopFadeWidth));
  return stagger * shopOpenFactor(shop.id, sky.minutes);
}

/** 0..1 pedestrian density interpolated across the hour of day. */
export function pedestrianDensityAt(minutes: number, config?: ClockConfig | null): number {
  const hourly = getClockConfig(config).pedestrians.hourlyDensity;
  if (!hourly.length) return 1;
  const m = wrapMinutes(minutes);
  const hour = Math.floor(m / 60);
  const t = (m % 60) / 60;
  const a = hourly[hour % hourly.length];
  const b = hourly[(hour + 1) % hourly.length];
  return clamp01(a + (b - a) * t);
}

export function activePedestrianCount(minutes: number, poolSize: number, config?: ClockConfig | null): number {
  const cfg = getClockConfig(config);
  const density = pedestrianDensityAt(minutes, cfg);
  const count = Math.round(cfg.pedestrians.minActive + (cfg.pedestrians.maxActive - cfg.pedestrians.minActive) * density);
  return Math.max(0, Math.min(poolSize, count));
}

/** Minutes a shop counter action advances the city clock. */
export function actionClockMinutes(
  actionId: string | undefined,
  kind: string | undefined,
  config?: ClockConfig | null,
): number {
  const cfg = getClockConfig(config);
  if (actionId && cfg.actions.byActionId[actionId] !== undefined) {
    return cfg.actions.byActionId[actionId];
  }
  if (kind && cfg.actions.fallbackMinutesByKind[kind] !== undefined) {
    return cfg.actions.fallbackMinutesByKind[kind];
  }
  return 0;
}

/** Action-driven advance on a game state; quarter/turn fields are untouched. */
export function advanceClockForAction(
  state: GameState,
  actionId: string | undefined,
  kind: string | undefined,
  config?: ClockConfig | null,
): GameState {
  const delta = actionClockMinutes(actionId, kind, config);
  if (delta <= 0) return state;
  return { ...state, clockMinutes: advanceGameMinutes(state.clockMinutes, delta) };
}

/** Sleep advances the configured fixed duration (8h by default) and never skips a quarter. */
export function advanceClockForSleep(state: GameState, config?: ClockConfig | null): GameState {
  const cfg = getClockConfig(config);
  const delta = cfg.actions.byActionId.sleep ?? 480;
  return { ...state, clockMinutes: advanceGameMinutes(state.clockMinutes, delta) };
}

/** Quarter settlement advances the city clock only after the player confirms. */
export function confirmQuarterClock(state: GameState, config?: ClockConfig | null): GameState {
  const cfg = getClockConfig(config);
  return { ...state, clockMinutes: normalizeClockMinutes(cfg.quarterConfirm.resumeAtMinutes) };
}
