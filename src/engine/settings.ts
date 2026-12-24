import type { RenderMode } from './hd2d/config';

export type DifficultyLevel = 'easy' | 'normal' | 'hard';
export type AnimationSpeed = 'slow' | 'normal' | 'fast';
export type { RenderMode };

export interface GameSettings {
  animationSpeed: AnimationSpeed;
  autoAdvanceMode: boolean;
  difficulty: DifficultyLevel;
  sfxEnabled: boolean;
  ambientEnabled: boolean;
  renderMode: RenderMode;
}

export const GAME_VERSION = 'v0.5.0-desktop';

const SETTINGS_STORAGE_KEY = 'gaoqiang_life_settings_v1';

export const DEFAULT_SETTINGS: GameSettings = {
  animationSpeed: 'normal',
  autoAdvanceMode: false,
  difficulty: 'normal',
  sfxEnabled: true,
  ambientEnabled: true,
  renderMode: '2d',
};

export function loadSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    return {
      animationSpeed:
        parsed.animationSpeed === 'slow' ||
        parsed.animationSpeed === 'normal' ||
        parsed.animationSpeed === 'fast'
          ? parsed.animationSpeed
          : 'normal',
      autoAdvanceMode: Boolean(parsed.autoAdvanceMode),
      difficulty:
        parsed.difficulty === 'easy' ||
        parsed.difficulty === 'normal' ||
        parsed.difficulty === 'hard'
          ? parsed.difficulty
          : 'normal',
      sfxEnabled: parsed.sfxEnabled ?? true,
      ambientEnabled: parsed.ambientEnabled ?? true,
      renderMode: parsed.renderMode === '3d' ? '3d' : '2d',
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: GameSettings): void {
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage errors
  }
}

export function getMoveDurationMs(speed: AnimationSpeed): number {
  if (speed === 'fast') return 160;
  if (speed === 'slow') return 850;
  return 520;
}

export function getDifficultyModifiers(difficulty: DifficultyLevel): {
  startingCashMultiplier: number;
  heatGainMultiplier: number;
  stressGainMultiplier: number;
  label: string;
} {
  if (difficulty === 'easy') {
    return {
      startingCashMultiplier: 1.4,
      heatGainMultiplier: 0.75,
      stressGainMultiplier: 0.8,
      label: '简单',
    };
  }
  if (difficulty === 'hard') {
    return {
      startingCashMultiplier: 0.65,
      heatGainMultiplier: 1.35,
      stressGainMultiplier: 1.25,
      label: '地狱',
    };
  }
  return {
    startingCashMultiplier: 1.0,
    heatGainMultiplier: 1.0,
    stressGainMultiplier: 1.0,
    label: '普通',
  };
}
