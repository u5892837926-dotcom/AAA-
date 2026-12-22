import type { DayPhase, LocationDef, MapId, NpcDef } from '../types/game';
import { clamp } from './formatters';

export type { DayPhase };

export interface TimeOfDayInfo {
  minutes: number; // 0..1439
  hour: number;
  minute: number;
  hhmm: string;
  phase: DayPhase;
  phaseLabel: string;
  isLateNight: boolean; // 22:00..05:29
  icon: string;
}

export interface LocationOpenStatus {
  open: boolean;
  badgeText: string;
  hint: string;
}

const DAYTIME_CLOSING_IDS = new Set([
  'university_town',
  'training_center',
  'cbd_office',
  'stadium',
  'waste_yard',
]);

const GRAY_OR_NIGHTLIFE_IDS = new Set([
  'night_market',
  'club',
  'bar',
  'dock_suburb',
  'urban_village',
]);

/**
 * Scheduled location overrides per NPC across day phases.
 */
export const NPC_SCHEDULE_MAP: Record<
  string,
  Record<DayPhase, Partial<Record<MapId, string>>>
> = {
  district_cop: {
    dawn: { business: 'police_station', living: 'upscale_residence' },
    day: { business: 'police_station', living: 'upscale_residence' },
    dusk: { business: 'city_plaza', living: 'low_residence' },
    night: { business: 'night_market', living: 'low_residence' },
  },
  underground_boss: {
    dawn: { business: 'dock_suburb', living: 'waste_yard' },
    day: { business: 'dock_suburb', living: 'low_residence' },
    dusk: { business: 'urban_village', living: 'club' },
    night: { business: 'dock_suburb', living: 'club' },
  },
  angel_investor: {
    dawn: { business: 'cbd_office', living: 'upscale_residence' },
    day: { business: 'cbd_office', living: 'upscale_residence' },
    dusk: { business: 'cbd_office', living: 'club' },
    night: { business: 'commercial_street', living: 'upscale_residence' },
  },
  mystery_patron: {
    dawn: { business: 'cbd_office', living: 'park' },
    day: { business: 'cbd_office', living: 'park' },
    dusk: { business: 'old_town', living: 'park' },
    night: { business: 'old_town', living: 'park' },
  },
  tabloid_reporter: {
    dawn: { business: 'city_plaza', living: 'low_residence' },
    day: { business: 'city_plaza', living: 'park' },
    dusk: { business: 'commercial_street', living: 'bar' },
    night: { business: 'night_market', living: 'club' },
  },
  partner: {
    dawn: { business: 'industrial_park', living: 'delivery_hub' },
    day: { business: 'industrial_park', living: 'delivery_hub' },
    dusk: { business: 'commercial_street', living: 'delivery_hub' },
    night: { business: 'night_market', living: 'delivery_hub' },
  },
  rival: {
    dawn: { business: 'cbd_office', living: 'upscale_residence' },
    day: { business: 'commercial_street', living: 'upscale_residence' },
    dusk: { business: 'commercial_street', living: 'club' },
    night: { business: 'commercial_street', living: 'bar' },
  },
  old_classmate: {
    dawn: { business: 'training_center', living: 'stadium' },
    day: { business: 'university_town', living: 'stadium' },
    dusk: { business: 'old_town', living: 'bar' },
    night: { business: 'night_market', living: 'bar' },
  },
  landlord: {
    dawn: { business: 'urban_village', living: 'low_residence' },
    day: { business: 'urban_village', living: 'low_residence' },
    dusk: { business: 'urban_village', living: 'low_residence' },
    night: { business: 'urban_village', living: 'low_residence' },
  },
  old_thief: {
    dawn: { business: 'urban_village' },
    day: { business: 'urban_village' },
    dusk: { business: 'old_town' },
    night: { business: 'urban_village' },
  },
  street_customer: {
    dawn: { business: 'university_town', living: 'park' },
    day: { business: 'commercial_street', living: 'park' },
    dusk: { business: 'night_market', living: 'bar' },
    night: { business: 'night_market', living: 'bar' },
  },
  auntie_wang: {
    dawn: { business: 'urban_village' },
    day: { business: 'urban_village' },
    dusk: { business: 'night_market' },
    night: { business: 'night_market' },
  },
  dr_li: {
    dawn: { business: 'hospital' },
    day: { business: 'hospital' },
    dusk: { business: 'hospital' },
    night: { business: 'hospital' },
  },
  brother_biao: {
    dawn: { living: 'club' },
    day: { living: 'club' },
    dusk: { living: 'club' },
    night: { living: 'club' },
  },
  sister_hong: {
    dawn: { living: 'bar' },
    day: { living: 'bar' },
    dusk: { living: 'bar' },
    night: { living: 'bar' },
  },
  station_master_liu: {
    dawn: { living: 'delivery_hub' },
    day: { living: 'delivery_hub' },
    dusk: { living: 'delivery_hub' },
    night: { living: 'delivery_hub' },
  },
  master_sun: {
    dawn: { living: 'waste_yard' },
    day: { living: 'waste_yard' },
    dusk: { living: 'waste_yard' },
    night: { living: 'low_residence' },
  },
  manager_zhou: {
    dawn: { living: 'upscale_residence' },
    day: { living: 'upscale_residence' },
    dusk: { living: 'upscale_residence' },
    night: { living: 'upscale_residence' },
  },
  captain_ma: {
    dawn: { living: 'low_residence' },
    day: { living: 'low_residence' },
    dusk: { living: 'low_residence' },
    night: { living: 'low_residence' },
  },
  teacher_he: {
    dawn: { business: 'university_town' },
    day: { business: 'university_town' },
    dusk: { business: 'training_center' },
    night: { business: 'training_center' },
  },
  old_hai: {
    dawn: { business: 'dock_suburb' },
    day: { business: 'dock_suburb' },
    dusk: { business: 'dock_suburb' },
    night: { business: 'dock_suburb' },
  },
  director_zheng: {
    dawn: { business: 'industrial_park' },
    day: { business: 'industrial_park' },
    dusk: { business: 'industrial_park' },
    night: { business: 'industrial_park' },
  },
  manager_fang: {
    dawn: { business: 'cbd_office' },
    day: { business: 'cbd_office' },
    dusk: { business: 'city_plaza' },
    night: { business: 'commercial_street' },
  },
  heipi: {
    dawn: { business: 'old_town' },
    day: { business: 'old_town' },
    dusk: { business: 'urban_village' },
    night: { business: 'old_town' },
  },
  earring_bro: {
    dawn: { business: 'commercial_street' },
    day: { business: 'commercial_street' },
    dusk: { business: 'city_plaza' },
    night: { business: 'night_market' },
  },
  fortune_chen: {
    dawn: { business: 'old_town' },
    day: { business: 'old_town' },
    dusk: { business: 'city_plaza' },
    night: { business: 'old_town' },
  },
  coach_zhuang: {
    dawn: { living: 'stadium' },
    day: { living: 'stadium' },
    dusk: { living: 'stadium' },
    night: { living: 'park' },
  },
};

export function normalizeClockMinutes(mins: number | undefined): number {
  const raw = typeof mins === 'number' && Number.isFinite(mins) ? mins : 540;
  return ((Math.round(raw) % 1440) + 1440) % 1440;
}

export function getDayPhase(mins: number): DayPhase {
  const m = normalizeClockMinutes(mins);
  if (m >= 330 && m < 570) return 'dawn';
  if (m >= 570 && m < 990) return 'day';
  if (m >= 990 && m < 1170) return 'dusk';
  return 'night';
}

export function getTimeOfDayInfo(clockMinutes?: number): TimeOfDayInfo {
  const minutes = normalizeClockMinutes(clockMinutes);
  const hour = Math.floor(minutes / 60);
  const minute = minutes % 60;
  const hhmm = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
  const phase = getDayPhase(minutes);
  const isLateNight = minutes >= 1320 || minutes < 330;

  const meta: Record<DayPhase, { label: string; icon: string }> = {
    dawn: { label: '清晨', icon: '🌅' },
    day: { label: '正午', icon: '☀️' },
    dusk: { label: '黄昏', icon: '🌇' },
    night: { label: isLateNight ? '深夜' : '夜晚', icon: '🌙' },
  };

  return {
    minutes,
    hour,
    minute,
    hhmm,
    phase,
    phaseLabel: meta[phase].label,
    isLateNight,
    icon: meta[phase].icon,
  };
}

export function stepNextTimeSlot(clockMinutes?: number): number {
  const phase = getDayPhase(normalizeClockMinutes(clockMinutes));
  if (phase === 'dawn') return 750; // 12:30 正午
  if (phase === 'day') return 1065; // 17:45 黄昏
  if (phase === 'dusk') return 1350; // 22:30 深夜
  return 480; // 08:00 清晨
}

export function getLocationOpenStatus(
  loc: LocationDef,
  clockMinutes?: number,
): LocationOpenStatus {
  const info = getTimeOfDayInfo(clockMinutes);
  if (info.isLateNight && DAYTIME_CLOSING_IDS.has(loc.id)) {
    return {
      open: false,
      badgeText: '深夜打烊',
      hint: '常规日间场所已打烊（05:30 恢复），深夜仅灰黑巷口与夜生活区照常活跃；也可点击右上角时钟「⏩」切换清晨。',
    };
  }
  if ((info.phase === 'night' || info.phase === 'dusk') && GRAY_OR_NIGHTLIFE_IDS.has(loc.id)) {
    return {
      open: true,
      badgeText: info.isLateNight ? '深夜活跃' : '夜场热络',
      hint: '入夜后客流/暗线最活跃，灯光全开。',
    };
  }
  return {
    open: true,
    badgeText: '营业中',
    hint: `${loc.name} 正常开放`,
  };
}

export function resolveScheduledLocationForNpc(
  npc: NpcDef,
  mapId: MapId,
  dayPhase: DayPhase,
  mapLocs: LocationDef[],
): LocationDef | undefined {
  const schedLocId = NPC_SCHEDULE_MAP[npc.id]?.[dayPhase]?.[mapId];
  if (schedLocId) {
    const match = mapLocs.find((l) => l.id === schedLocId);
    if (match) return match;
  }
  return mapLocs.find((l) => l.npcIds.includes(npc.id));
}

export function getAmbientZoneForPoint(
  mapId: MapId,
  x: number,
  y: number,
  locations: LocationDef[],
): 'park' | 'nightmarket' | 'harbor' | 'traffic' {
  let nearest: LocationDef | null = null;
  let best = Infinity;
  for (const loc of locations) {
    if (loc.mapId !== mapId) continue;
    const d = Math.hypot(loc.x - x, loc.y - y);
    if (d < best) {
      best = d;
      nearest = loc;
    }
  }
  if (!nearest || best > 26) return 'traffic';
  if (
    nearest.id === 'park' ||
    nearest.id === 'stadium' ||
    nearest.id === 'university_town' ||
    nearest.id === 'upscale_residence'
  ) {
    return 'park';
  }
  if (
    nearest.id === 'night_market' ||
    nearest.id === 'club' ||
    nearest.id === 'bar'
  ) {
    return 'nightmarket';
  }
  if (nearest.id === 'dock_suburb') {
    return 'harbor';
  }
  return 'traffic';
}

export function lerpTimeMinutes(cur: number | undefined, target: number): number {
  const c = normalizeClockMinutes(cur);
  return clamp(target, 0, 1439) === c ? c : target;
}
