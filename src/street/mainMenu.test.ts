import { beforeEach, describe, expect, it, vi } from 'vitest';
import { pixelAudio } from '../engine/audio';
import {
  applySettings,
  defaults,
  extractAudioPreferences,
  hasStoredSettings,
  loadSettings,
  mergeAudioPreferences,
} from './controls';
import {
  createMenuModel,
  getSelectableMenuItems,
  moveMenuSelection,
} from './mainMenu';

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
  };
}

describe('Street main menu model & audio settings sync', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', createMemoryStorage());
  });

  it('disables Continue and defaults selection to Start when no save exists', () => {
    const model = createMenuModel(false);
    expect(model.items[0].id).toBe('continue');
    expect(model.items[0].disabled).toBe(true);
    expect(model.selectedIndex).toBe(1);
    expect(model.items[model.selectedIndex].id).toBe('start');
    expect(getSelectableMenuItems(model).map((i) => i.id)).toEqual([
      'start',
      'settings',
      'quit',
    ]);
  });

  it('enables Continue and defaults selection to Continue when a save exists', () => {
    const model = createMenuModel(true, '第 1 年 · 春季 · 现金 ¥5,200');
    expect(model.items[0].disabled).toBe(false);
    expect(model.items[0].sublabel).toContain('¥5,200');
    expect(model.selectedIndex).toBe(0);
    expect(getSelectableMenuItems(model).map((i) => i.id)).toEqual([
      'continue',
      'start',
      'settings',
      'quit',
    ]);
  });

  it('skips disabled Continue during cyclic keyboard navigation', () => {
    const model = createMenuModel(false);
    // Start (1) -> Up wraps straight to Quit (3), skipping disabled Continue (0)
    expect(moveMenuSelection(model, -1)).toBe(3);

    model.selectedIndex = 3;
    // Quit (3) -> Down wraps straight to Start (1), skipping disabled Continue (0)
    expect(moveMenuSelection(model, 1)).toBe(1);

    model.selectedIndex = 1;
    expect(moveMenuSelection(model, 1)).toBe(2);
    model.selectedIndex = 2;
    expect(moveMenuSelection(model, 1)).toBe(3);
  });

  it('persists audio settings and applies them to pixelAudio immediately', () => {
    expect(hasStoredSettings()).toBe(false);
    const updated = {
      ...defaults,
      music: 60,
      effects: 35,
      ambient: 20,
      musicMuted: true,
      effectsMuted: false,
      ambientMuted: true,
    };
    applySettings(null, updated);

    expect(hasStoredSettings()).toBe(true);
    const reloaded = loadSettings();
    expect(extractAudioPreferences(reloaded)).toEqual({
      music: 60,
      effects: 35,
      ambient: 20,
      musicMuted: true,
      effectsMuted: false,
      ambientMuted: true,
    });

    const audioState = pixelAudio.getState();
    expect(audioState.channels.music).toBeCloseTo(0.6);
    expect(audioState.channels.effects).toBeCloseTo(0.35);
    expect(audioState.channels.ambient).toBeCloseTo(0.2);
    expect(audioState.channels.musicMuted).toBe(true);
    expect(audioState.channels.ambientMuted).toBe(true);

    const merged = mergeAudioPreferences(defaults, { music: 90, ambientMuted: true });
    expect(merged.music).toBe(90);
    expect(merged.ambientMuted).toBe(true);
    expect(merged.effects).toBe(defaults.effects);
  });
});
