import type { AudioPreferences } from '../types/game';
import { pixelAudio } from '../engine/audio';
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text?: string) {
  const node = document.createElement(tag);
  node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
}
export function button(cls: string, text: string, click: () => void, disabled = false) {
  const b = el('button', cls, text);
  b.type = 'button';
  b.disabled = disabled;
  b.addEventListener('click', click);
  return b;
}

const paths = {
  map: 'M2 5L9 2L15 5L22 2V19L15 22L9 19L2 22ZM9 2V19M15 5V22',
  bag: 'M5 21H19V10Q19 4 12 4Q5 4 5 10ZM9 5V2H15V5M8 21V14H16V21M9 10H15',
  log: 'M3 5H21V17H11L6 21V17H3ZM7 9H17M7 13H14',
  phone: 'M7 2H17Q19 2 19 4V20Q19 22 17 22H7Q5 22 5 20V4Q5 2 7 2ZM10 5H14M11 19H13',
  tasks: 'M4 4H20V21H4ZM9 2H15V6H9ZM7 11L8 12L10 10M13 11H17M7 16L8 17L10 15M13 16H17',
  career: 'M3 7H21V20H3ZM8 7V4H16V7M3 11L11 14H13L21 11M12 13V16',
  menu: 'M3 6H21M3 12H21M3 18H21',
  contacts:
    'M5 3H20V21H5ZM3 7H6M3 12H6M3 17H6M15 9A2.5 2.5 0 1 1 10 9A2.5 2.5 0 1 1 15 9M9 17Q9 13 12.5 13Q16 13 16 17',
  messages: 'M3 4H21V17H10L5 21V17H3ZM7 9H17M7 13H13',
  wallet: 'M20 9V6H5Q2 6 3 10V18Q3 20 5 20H20V16M4 6L16 2V6M21 10H15Q12 13 15 16H21ZM16 13H17',
  settings: 'M4 6H9M13 6H20M4 12H14M18 12H20M4 18H6M10 18H20M9 4H13V8H9ZM14 10H18V14H14ZM6 16H10V20H6Z',
  pin: 'M19 10Q19 15 12 22Q5 15 5 10A7 7 0 0 1 19 10M15 10A3 3 0 1 1 9 10A3 3 0 1 1 15 10',
  heart: 'M12 20L4 12C-2 4 8 1 12 7C16 1 26 4 20 12Z',
  back: 'M15 5L8 12L15 19',
  close: 'M5 5L19 19M19 5L5 19',
  home: 'M3 11L12 3L21 11M5 10V21H19V10M10 21V14H14V21',
};
export function icon(key: keyof typeof paths) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  node.setAttribute('viewBox', '0 0 24 24');
  node.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(node.namespaceURI, 'path');
  path.setAttribute('d', paths[key]);
  node.append(path);
  return node;
}
export const defaults = {
  music: 45,
  effects: 45,
  ambient: 30,
  musicMuted: false,
  effectsMuted: false,
  ambientMuted: false,
  scale: 100,
  font: 16,
  pin: false,
  phoneLock: "",
  reduced: false,
  notifications: true,
  preview: true,
};
export type Settings = typeof defaults;
const key = 'dongqiao.display.v1';

export function hasStoredSettings(): boolean {
  try {
    return localStorage.getItem(key) !== null;
  } catch {
    return false;
  }
}

export function extractAudioPreferences(s: Settings): AudioPreferences {
  return {
    music: Math.max(0, Math.min(100, Math.round(s.music))),
    effects: Math.max(0, Math.min(100, Math.round(s.effects))),
    ambient: Math.max(0, Math.min(100, Math.round(s.ambient))),
    musicMuted: Boolean(s.musicMuted),
    effectsMuted: Boolean(s.effectsMuted),
    ambientMuted: Boolean(s.ambientMuted),
  };
}

export function mergeAudioPreferences(
  s: Settings,
  prefs?: Partial<AudioPreferences>,
): Settings {
  if (!prefs) return s;
  return {
    ...s,
    music: typeof prefs.music === 'number' ? Math.max(0, Math.min(100, Math.round(prefs.music))) : s.music,
    effects: typeof prefs.effects === 'number' ? Math.max(0, Math.min(100, Math.round(prefs.effects))) : s.effects,
    ambient: typeof prefs.ambient === 'number' ? Math.max(0, Math.min(100, Math.round(prefs.ambient))) : s.ambient,
    musicMuted: typeof prefs.musicMuted === 'boolean' ? prefs.musicMuted : s.musicMuted,
    effectsMuted: typeof prefs.effectsMuted === 'boolean' ? prefs.effectsMuted : s.effectsMuted,
    ambientMuted: typeof prefs.ambientMuted === 'boolean' ? prefs.ambientMuted : s.ambientMuted,
  };
}

export function loadSettings(): Settings {
  try {
    const raw = JSON.parse(localStorage.getItem(key) ?? '{}') as Partial<Settings>;
    return { ...defaults, ...raw };
  } catch {
    return { ...defaults };
  }
}

export function applySettings(root: HTMLElement | null, s: Settings) {
  if (root) {
    root.style.setProperty('--scale', String(s.scale / 100));
    root.style.setProperty('--body', s.font + 'px');
    root.classList.toggle('reduce', s.reduced);
  }
  pixelAudio.setChannels({
    music: s.music / 100,
    effects: s.effects / 100,
    ambient: s.ambient / 100,
    musicMuted: s.musicMuted,
    effectsMuted: s.effectsMuted,
    ambientMuted: s.ambientMuted,
  });
  if (typeof document !== 'undefined') {
    document
      .querySelectorAll<HTMLMediaElement>('audio[data-music]')
      .forEach((node) => (node.volume = s.musicMuted ? 0 : s.music / 100));
  }
  try {
    localStorage.setItem(key, JSON.stringify(s));
  } catch {
    /* Preferences still work for this session. */
  }
}
export function dateLabel(turn: number) {
  return (
    '第 ' + (Math.floor((turn - 1) / 4) + 1) + ' 年 · ' + ['春', '夏', '秋', '冬'][(turn - 1) % 4] + '季'
  );
}
export function clockLabel(minutes = 510) {
  return [Math.floor(minutes / 60) % 24, minutes % 60].map((n) => String(n).padStart(2, '0')).join(':');
}
export function signed(n: number) {
  return (n > 0 ? '+' : '') + n.toLocaleString('zh-CN');
}
