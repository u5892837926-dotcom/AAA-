import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { GameConfigBundle, GameState } from '../types/game';
import {
  MAX_CONCURRENT_SFX,
  SOUND_MANIFEST,
  computeAmbientTargets,
  getSoundManifest,
  pixelAudio,
} from './audio';
import { createNewGame } from './gameLoop';
import { loadGame, migrateSaveState, saveGame } from './storage';

function loadConfig(): GameConfigBundle {
  const dir = path.resolve(process.cwd(), 'public/data');
  const read = (name: string) => JSON.parse(fs.readFileSync(path.join(dir, `${name}.json`), 'utf8'));
  return {
    origins: read('origins'),
    talents: read('talents'),
    skills: read('skills'),
    routes: read('routes'),
    trends: read('trends'),
    npcs: read('npcs'),
    events: read('events'),
    endings: read('endings'),
    locations: read('locations'),
    parttime: read('parttime'),
    stress: read('stress'),
    items: read('items'),
    careers: read('careers'),
    roads: {
      business: read('roads_business'),
      living: read('roads_living'),
    },
    interiors: read('interiors'),
  };
}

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

describe('unified 3-bus audio system', () => {
  const config = loadConfig();

  beforeEach(() => {
    vi.stubGlobal('localStorage', createMemoryStorage());
    pixelAudio.resetForTest();
    pixelAudio.setChannels({
      music: 0.45,
      effects: 0.45,
      ambient: 0.3,
      musicMuted: false,
      effectsMuted: false,
      ambientMuted: false,
    });
    pixelAudio.setConfig({ sfxEnabled: true, ambientEnabled: true, isRainy: false });
    pixelAudio.setTrack('none');
    pixelAudio.setEnvironment({ scene: 'street', period: 1, rain: false });
  });

  it('keeps music, effects, and ambient volumes & mute states completely independent', () => {
    pixelAudio.setChannels({ music: 0.8, musicMuted: true });
    let st = pixelAudio.getState();
    expect(st.channels.music).toBe(0.8);
    expect(st.channels.musicMuted).toBe(true);
    expect(st.channels.effects).toBe(0.45);
    expect(st.channels.effectsMuted).toBe(false);
    expect(st.channels.ambient).toBe(0.3);
    expect(st.channels.ambientMuted).toBe(false);

    pixelAudio.setChannels({ effects: 0.2, effectsMuted: true, ambient: 0.75 });
    st = pixelAudio.getState();
    expect(st.channels.effects).toBe(0.2);
    expect(st.channels.effectsMuted).toBe(true);
    expect(st.channels.ambient).toBe(0.75);
    expect(st.channels.musicMuted).toBe(true);

    // Muted effects block playback without throwing
    expect(pixelAudio.play('cash')).toBe(false);
  });

  it('computes smooth ambient crossfade targets for day, night, rain, interior, and menu', () => {
    const day = computeAmbientTargets({ scene: 'street', period: 1, rain: false }, 'traffic');
    const night = computeAmbientTargets({ scene: 'street', period: 3, rain: false }, 'traffic');
    const rainOut = computeAmbientTargets({ scene: 'street', period: 1, rain: true }, 'traffic');
    const rainIn = computeAmbientTargets({ scene: 'interior', period: 1, rain: true }, 'traffic');
    const menu = computeAmbientTargets({ scene: 'menu', period: 2, rain: false }, 'traffic');

    expect(day.day).toBeGreaterThan(day.night);
    expect(night.night).toBeGreaterThan(night.day);
    expect(rainOut.rain).toBeGreaterThan(rainIn.rain);
    expect(rainIn.rainFreq).toBeLessThan(rainOut.rainFreq);
    expect(rainIn.interior).toBeGreaterThan(0);
    expect(day.interior).toBe(0);
    expect(menu.day).toBeGreaterThan(0);
    expect(menu.night).toBeGreaterThan(0);
  });

  it('throttles horns on the effects bus and respects volume, mute, and manifest', () => {
    pixelAudio.setChannels({ effectsMuted: true, effects: 0.45 });
    expect(pixelAudio.play('horn')).toBe(false);
    pixelAudio.setChannels({ effectsMuted: false, effects: 0 });
    expect(pixelAudio.play('horn')).toBe(false);
    pixelAudio.setChannels({ effectsMuted: false, effects: 0.35 });
    expect(pixelAudio.play('horn')).toBe(true);
    // Blocked immediately by 2200ms cooldown
    expect(pixelAudio.play('horn')).toBe(false);
    const entry = getSoundManifest().find((m) => m.id === 'sfx_horn');
    expect(entry).toBeDefined();
    expect(entry?.category).toBe('sfx');
    expect(entry?.source.length).toBeGreaterThan(0);
    expect(entry?.trigger.length).toBeGreaterThan(0);
  });
  it('enforces SFX cooldowns and caps concurrent voices cleanly', () => {
    expect(pixelAudio.play('footstep')).toBe(true);
    // Immediate repeat blocked by 220ms cooldown
    expect(pixelAudio.play('footstep')).toBe(false);

    const distinct: Array<'button' | 'door' | 'phone_open' | 'phone_unlock' | 'cash' | 'task_complete'> = [
      'button',
      'door',
      'phone_open',
      'phone_unlock',
      'cash',
      'task_complete',
    ];
    let accepted = 1; // footstep already active
    for (const sfx of distinct) {
      if (pixelAudio.play(sfx)) accepted += 1;
    }
    expect(accepted).toBeLessThanOrEqual(MAX_CONCURRENT_SFX);
    expect(pixelAudio.getState().activeSfxVoices).toBeLessThanOrEqual(MAX_CONCURRENT_SFX);
  });

  it('handles pre-unlock track, environment, and SFX calls safely without errors', () => {
    pixelAudio.setTrack('menu');
    pixelAudio.setEnvironment({ scene: 'menu', period: 2, rain: false });
    expect(pixelAudio.getState().track).toBe('menu');
    expect(pixelAudio.getState().environment.scene).toBe('menu');
    expect(() => pixelAudio.play('menu_hover')).not.toThrow();
    expect(() => pixelAudio.play('menu_confirm')).not.toThrow();
  });

  it('exposes complete sound manifest with sources and triggers', () => {
    const manifest = getSoundManifest();
    expect(manifest).toBe(SOUND_MANIFEST);
    expect(manifest.some((m) => m.category === 'bgm' && m.id === 'bgm_menu')).toBe(true);
    expect(manifest.some((m) => m.category === 'bgm' && m.id === 'bgm_street')).toBe(true);
    expect(manifest.some((m) => m.category === 'ambience' && m.id === 'amb_rain')).toBe(true);
    expect(manifest.some((m) => m.category === 'ambience' && m.id === 'amb_shop_interior')).toBe(true);
    for (const id of ['sfx_footstep', 'sfx_door', 'sfx_button', 'sfx_phone_open', 'sfx_phone_unlock', 'sfx_phone_msg', 'sfx_cash', 'sfx_task_complete', 'sfx_relation_up', 'sfx_relation_down']) {
      expect(manifest.some((m) => m.id === id && m.source.length > 0 && m.trigger.length > 0)).toBe(true);
    }
  });

  it('persists audioPreferences in saves and migrates legacy saves without audioPreferences', () => {
    const fresh = createNewGame(config, 'urban_village_youth', [], 'normal');
    const withPrefs: GameState = {
      ...fresh,
      audioPreferences: {
        music: 70,
        effects: 25,
        ambient: 55,
        musicMuted: true,
        effectsMuted: false,
        ambientMuted: false,
      },
    };
    expect(saveGame(withPrefs, 'auto', '20岁·春')).toBe(true);
    const loaded = loadGame('auto', config);
    expect(loaded?.audioPreferences).toEqual(withPrefs.audioPreferences);

    const legacy: GameState = { ...fresh };
    delete legacy.audioPreferences;
    const migrated = migrateSaveState(legacy, config);
    expect(migrated.audioPreferences).toBeUndefined();
    expect(migrated.cash).toBe(fresh.cash);
  });

  // Exercise the real dispatcher with isolated sinks, without unlocking the shared browser engine.
  function feedbackProbe() {
    const tone = vi.fn();
    const noiseBurst = vi.fn();
    const engine = Object.assign(Object.create(pixelAudio), {
      unlocked: true, ensureContext: () => ({}), sfxBus: {}, lastPlayedAt: new Map(),
      activeSfxVoices: 0, tone, noiseBurst,
    }) as typeof pixelAudio;
    return { engine, tone, noiseBurst };
  }

  it('separates a single shift payout from the goal, relationship and mail cues', () => {
    const { engine, tone, noiseBurst } = feedbackProbe();
    const clock = vi.spyOn(performance, 'now').mockReturnValue(1000);
    try {
      for (const cue of ['cash', 'task_complete', 'relation_up', 'phone_msg'] as const) {
        expect(engine.play(cue)).toBe(true);
      }
      expect(noiseBurst).toHaveBeenCalledOnce();
      expect(tone.mock.calls.map(call => call[3].delaySec ?? 0)).toEqual([0, .028, .076, .127, .266]);
      expect(engine.play('cash')).toBe(false);
      expect(engine.play('button')).toBe(false);
      expect(engine.getState().activeSfxVoices).toBe(4);
      clock.mockReturnValue(1041);
      expect(engine.play('button')).toBe(true);
    } finally {
      clock.mockRestore();
    }
  });

  it('keeps a single door latch and opposite relationship gestures distinct', () => {
    const { engine, tone, noiseBurst } = feedbackProbe();
    expect(engine.play('door')).toBe(true);
    expect(engine.play('door')).toBe(false);
    expect(noiseBurst).toHaveBeenCalledOnce();
    tone.mockClear();
    engine.play('relation_up');
    engine.play('relation_down');
    const [up, down] = tone.mock.calls;
    expect(up[0]).toBeLessThan(up[1]);
    expect(down[0]).toBeGreaterThan(down[1]);
    expect(up[3].delaySec).toBe(0);
  });

  it('does not queue muted or zero volume feedback or use its cooldown', () => {
    const { engine, tone, noiseBurst } = feedbackProbe();
    for (const channels of [{ effectsMuted: true }, { effectsMuted: false, effects: 0 }]) {
      engine.setChannels(channels);
      for (const cue of ['cash', 'door', 'relation_down', 'relation_up'] as const) {
        expect(engine.play(cue)).toBe(false);
      }
    }
    expect(tone).not.toHaveBeenCalled();
    expect(noiseBurst).not.toHaveBeenCalled();
    engine.setChannels({ effects: 0.1 });
    expect(engine.play('cash')).toBe(true);
    expect(engine.getState().channels.effects).toBe(0.1);
  });
});
