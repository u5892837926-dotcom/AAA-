import type { GameConfigBundle, GameState } from '../types/game';
import { freshCareerState, generateStreetTrashNodes, migrateCareerState } from './careerEngine';
import { clamp } from './formatters';
import { DEFAULT_INVENTORY_STATE } from './inventoryEngine';
import { createRng } from './rng';
import { computeStaminaMax, DEFAULT_STRESS_HEALTH_STATE } from './stressEngine';

const STORAGE_KEY_PREFIX = 'gaoqiang_life_save_';
const LEGACY_AUTO_KEY = 'gaoqiang_life_save_auto_v1';
const LEGACY_MANUAL_KEY = 'gaoqiang_life_save_manual_v1';

export type SaveSlot = 'auto' | 'slot1' | 'slot2' | 'slot3';

export const SAVE_SLOTS: SaveSlot[] = ['auto', 'slot1', 'slot2', 'slot3'];

export interface SaveSlotMeta {
  slot: SaveSlot;
  savedAt: string;
  turn: number;
  ageLabel: string;
  cash: number;
  originId: string;
}

interface StoredEnvelope {
  savedAt: string;
  ageLabel: string;
  state: GameState;
}

function getWebKey(slot: SaveSlot): string {
  if (slot === 'auto') return LEGACY_AUTO_KEY;
  if (slot === 'slot1') return LEGACY_MANUAL_KEY;
  return `${STORAGE_KEY_PREFIX}${slot}_v1`;
}

export function isDesktopRuntime(): boolean {
  return typeof window !== 'undefined' && Boolean(window.desktopApi?.isDesktop);
}

export function migrateSaveState(raw: GameState, config?: GameConfigBundle): GameState {
  const origin = config?.origins.find((o) => o.id === raw.originId);
  const defaultPhysique = clamp(10 + (origin?.statsDelta.physique ?? 0), 1, 100);
  const activeLoc = raw.currentLocationId ?? origin?.startLocationId ?? 'urban_village';
  const locDef = config?.locations.find((l) => l.id === activeLoc);
  const activeMap = raw.activeMapId ?? locDef?.mapId ?? origin?.startMapId ?? 'business';

  const migrated: GameState = {
    ...raw,
    difficulty: raw.difficulty ?? 'normal',
    clockMinutes: raw.clockMinutes ?? 510,
    activeMapId: activeMap,
    currentLocationId: activeLoc,
    mapLocations: raw.mapLocations ?? {
      business: activeMap === 'business' ? activeLoc : 'urban_village',
      living: activeMap === 'living' ? activeLoc : 'low_residence',
    },
    partTimeCountThisTurn: raw.partTimeCountThisTurn ?? 0,
    partTimeIncomeThisTurn: raw.partTimeIncomeThisTurn ?? 0,
    npcFavorability: raw.npcFavorability ?? {},
    ...(raw.wangArc ? { wangArc: raw.wangArc } : {}),
    ...(raw.liuArc ? { liuArc: raw.liuArc } : {}),
    ...(raw.chenArc ? { chenArc: raw.chenArc } : {}),
    ...(raw.zhouArc ? { zhouArc: raw.zhouArc } : {}),
    ...(raw.dayuArc ? { dayuArc: raw.dayuArc } : {}),
    ...(raw.floristArc ? { floristArc: raw.floristArc } : {}),
    ...(raw.booksArc ? { booksArc: raw.booksArc } : {}),
    ...(raw.bakeryArc ? { bakeryArc: raw.bakeryArc } : {}),
    ...(raw.storeArc ? { storeArc: raw.storeArc } : {}),
    ...(raw.fruitArc ? { fruitArc: raw.fruitArc } : {}),
    ...(raw.homeState ? { homeState: raw.homeState } : {}),
    ...(raw.neighborState ? { neighborState: raw.neighborState } : {}),
    ...(raw.audioPreferences ? { audioPreferences: raw.audioPreferences } : {}),
    skills: {
      ...raw.skills,
      craft: raw.skills.craft ?? 0,
    },
    stats: {
      ...raw.stats,
      stress: raw.stats.stress ?? 30,
      physique: raw.stats.physique ?? defaultPhysique,
    },
    stressState: raw.stressState ?? { ...DEFAULT_STRESS_HEALTH_STATE },
    careerState: raw.careerState ? migrateCareerState(raw.careerState) : freshCareerState(),
    inventoryState: raw.inventoryState ?? {
      ...DEFAULT_INVENTORY_STATE,
      items: DEFAULT_INVENTORY_STATE.items.map((x) => ({ ...x })),
    },
    streetTrashNodes: raw.streetTrashNodes ?? generateStreetTrashNodes(createRng(raw.seed || 42)),
  };

  if (config) {
    migrated.stats.staminaMax = computeStaminaMax(migrated, config);
  }
  return migrated;
}

export async function saveGameAsync(
  state: GameState,
  slot: SaveSlot,
  ageLabel: string,
): Promise<boolean> {
  const envelope: StoredEnvelope = {
    savedAt: new Date().toISOString(),
    ageLabel,
    state,
  };
  const rawJson = JSON.stringify(envelope);

  if (isDesktopRuntime()) {
    try {
      return await window.desktopApi!.saveSlot(slot, rawJson);
    } catch {
      return false;
    }
  }

  try {
    localStorage.setItem(getWebKey(slot), rawJson);
    return true;
  } catch {
    return false;
  }
}

export function saveGame(state: GameState, slot: SaveSlot, ageLabel: string): boolean {
  const envelope: StoredEnvelope = {
    savedAt: new Date().toISOString(),
    ageLabel,
    state,
  };
  const rawJson = JSON.stringify(envelope);

  if (isDesktopRuntime()) {
    void window.desktopApi!.saveSlot(slot, rawJson);
    return true;
  }

  try {
    localStorage.setItem(getWebKey(slot), rawJson);
    return true;
  } catch {
    return false;
  }
}

export async function loadGameAsync(
  slot: SaveSlot,
  config?: GameConfigBundle,
): Promise<GameState | null> {
  let raw: string | null = null;
  if (isDesktopRuntime()) {
    raw = await window.desktopApi!.loadSlot(slot);
  } else {
    try {
      raw = localStorage.getItem(getWebKey(slot));
    } catch {
      raw = null;
    }
  }

  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as StoredEnvelope;
    if (!parsed?.state || typeof parsed.state.turn !== 'number') return null;
    return migrateSaveState(parsed.state, config);
  } catch {
    return null;
  }
}

export function loadGame(slot: SaveSlot, config?: GameConfigBundle): GameState | null {
  try {
    const raw = localStorage.getItem(getWebKey(slot));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredEnvelope;
    if (!parsed?.state || typeof parsed.state.turn !== 'number') return null;
    return migrateSaveState(parsed.state, config);
  } catch {
    return null;
  }
}

export async function listAllSaveMetas(): Promise<Record<SaveSlot, SaveSlotMeta | null>> {
  const result: Record<SaveSlot, SaveSlotMeta | null> = {
    auto: null,
    slot1: null,
    slot2: null,
    slot3: null,
  };

  if (isDesktopRuntime()) {
    try {
      const files = await window.desktopApi!.listSlots();
      for (const f of files) {
        if (!SAVE_SLOTS.includes(f.slot as SaveSlot)) continue;
        const parsed = JSON.parse(f.rawJson) as StoredEnvelope;
        if (!parsed?.state) continue;
        result[f.slot as SaveSlot] = {
          slot: f.slot as SaveSlot,
          savedAt: parsed.savedAt,
          turn: parsed.state.turn,
          ageLabel: parsed.ageLabel,
          cash: parsed.state.cash,
          originId: parsed.state.originId,
        };
      }
      return result;
    } catch {
      return result;
    }
  }

  for (const slot of SAVE_SLOTS) {
    result[slot] = getSaveSlotMeta(slot);
  }
  return result;
}

export function getSaveSlotMeta(slot: SaveSlot): SaveSlotMeta | null {
  try {
    const raw = localStorage.getItem(getWebKey(slot));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredEnvelope;
    if (!parsed?.state) return null;
    return {
      slot,
      savedAt: parsed.savedAt,
      turn: parsed.state.turn,
      ageLabel: parsed.ageLabel,
      cash: parsed.state.cash,
      originId: parsed.state.originId,
    };
  } catch {
    return null;
  }
}

export function hasAnySaveSync(): boolean {
  return SAVE_SLOTS.some((s) => Boolean(getSaveSlotMeta(s)));
}

export async function clearAllSavesAsync(): Promise<void> {
  if (isDesktopRuntime()) {
    try {
      await window.desktopApi!.clearAllSlots();
    } catch {
      // ignore
    }
  }
  for (const slot of SAVE_SLOTS) {
    try {
      localStorage.removeItem(getWebKey(slot));
    } catch {
      // ignore
    }
  }
}

export function clearAllSaves(): void {
  void clearAllSavesAsync();
}

export async function importWebLocalStorageToDesktop(): Promise<number> {
  if (!isDesktopRuntime()) return 0;
  let imported = 0;
  for (const slot of SAVE_SLOTS) {
    try {
      const raw = localStorage.getItem(getWebKey(slot));
      if (!raw) continue;
      const parsed = JSON.parse(raw) as StoredEnvelope;
      if (parsed?.state) {
        const ok = await window.desktopApi!.saveSlot(slot, raw);
        if (ok) imported += 1;
      }
    } catch {
      // ignore invalid
    }
  }
  return imported;
}
