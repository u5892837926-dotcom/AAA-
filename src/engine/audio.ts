import { playFoley, type Foley } from './openingSound';
export type AmbientZone = 'traffic' | 'park' | 'nightmarket' | 'harbor';
export type AudioScene = 'menu' | 'street' | 'interior';
export type AudioPeriod = 0 | 1 | 2 | 3;
export type MusicTrackId = 'none' | 'menu' | 'street';

export type PixelSfxType =
  | 'click'
  | 'hover'
  | 'coin'
  | 'spend'
  | 'event'
  | 'rare_event'
  | 'upgrade'
  | 'alert'
  | 'move'
  | 'trophy'
  | 'horn'
  | 'footstep'
  | 'door'
  | 'stamp'
  | 'page'
  | 'button'
  | 'phone_open'
  | 'phone_unlock'
  | 'phone_msg'
  | 'cash'
  | 'task_complete'
  | 'relation_up'
  | 'relation_down'
  | 'menu_hover'
  | 'menu_confirm';

export interface AudioEnvironment {
  scene: AudioScene;
  period: AudioPeriod;
  rain: boolean;
}

export interface AudioChannels {
  music: number; // 0..1
  effects: number; // 0..1
  ambient: number; // 0..1
  musicMuted: boolean;
  effectsMuted: boolean;
  ambientMuted: boolean;
}

export interface SoundManifestEntry {
  id: string;
  category: 'bgm' | 'ambience' | 'sfx';
  name: string;
  source: string;
  trigger: string;
}

export const MAX_CONCURRENT_SFX = 6;

const SFX_COOLDOWNS_MS: Partial<Record<PixelSfxType, number>> = {
  hover: 65,
  menu_hover: 70,
  page: 130,
  stamp: 350,
  button: 60,
  click: 60,
  horn: 2200,
  footstep: 220,
  door: 320,
  phone_open: 200,
  phone_unlock: 200,
  phone_msg: 450,
  cash: 180,
  coin: 160,
  spend: 180,
  task_complete: 400,
  relation_up: 350,
  relation_down: 350,
  menu_confirm: 160,
  event: 250,
  rare_event: 300,
  upgrade: 250,
  alert: 300,
  move: 140,
  trophy: 400,
};

export const SOUND_MANIFEST: readonly SoundManifestEntry[] = [
  {
    id: 'bgm_menu',
    category: 'bgm',
    name: '《暮色东桥》主菜单循环',
    source: '程序合成占位（Web Audio API 暖色电钢琴和弦：Fmaj7–Em7–Dm9–Cmaj9，72 BPM）',
    trigger: '主菜单界面显示时循环播放（首次用户交互解锁音频后淡入）',
  },
  {
    id: 'bgm_street',
    category: 'bgm',
    name: '《烟火日常》东桥街循环',
    source: '程序合成占位（Web Audio API 拨弦琶音和弦：Cmaj7–Am7–Fmaj7–G6，86 BPM，夜晚/室内自动柔化滤波）',
    trigger: '进入东桥街或山茶咖啡后循环播放，与主菜单平滑交叉淡入淡出',
  },
  {
    id: 'amb_day_street',
    category: 'ambience',
    name: '白天街道环境音',
    source: '程序合成（粉噪带通街道车流微风 + 稀疏柔和鸟鸣点缀）',
    trigger: '清晨/正午/黄昏室外街道；主菜单轻柔混合 45%；进入室内平滑压低',
  },
  {
    id: 'amb_night_street',
    category: 'ambience',
    name: '夜晚街道环境音',
    source: '程序合成（低通夜风底噪 + 轻柔晚间低频嗡鸣与远处虫鸣闪烁）',
    trigger: '黄昏/夜晚室外街道；主菜单轻柔混合 35%；进入室内平滑压低',
  },
  {
    id: 'amb_rain',
    category: 'ambience',
    name: '雨声环境音',
    source: '程序合成（带通粉白雨幕噪 + 轻点雨滴颗粒滤波）',
    trigger: '雨天持续播放；进入山茶咖啡室内自动切换隔窗闷雨滤波（约 480Hz / 音量 28%）',
  },
  {
    id: 'amb_shop_interior',
    category: 'ambience',
    name: '店铺室内环境音',
    source: '程序合成（低通室内空调/吧台暖色底噪）',
    trigger: '进入山茶咖啡室内后平滑淡入，走出室外平滑淡出',
  },
  {
    id: 'sfx_horn',
    category: 'sfx',
    name: '汽车短笛',
    source: '程序合成（低通柔化双频短笛：392Hz + 494Hz）',
    trigger: '近处车辆急刹、被行人长时间挡路或玩家碰车时偶尔触发（冷却 2.2 秒，受音效通道音量控制）',
  },
  {
    id: 'sfx_footstep',
    category: 'sfx',
    name: '脚步声',
    source: '程序合成（短促滤波噪声轻叩，±12% 随机音高，室内更偏木质闷响）',
    trigger: '东桥街/咖啡室内玩家真实迈步时按步幅触发（冷却 220ms）',
  },
  {
    id: 'sfx_door',
    category: 'sfx',
    name: '推门/店铺门铃',
    source: '程序合成（木质闷响、锁舌回弹和短门铃）',
    trigger: '进出山茶咖啡门或打开店铺互动面板时触发（冷却 320ms）',
  },
  {
    id: 'sfx_button',
    category: 'sfx',
    name: '按钮点击',
    source: '程序合成（清脆短促按键微响）',
    trigger: '点击 UI 按钮或交互选项时触发（冷却 60ms）',
  },
  {
    id: 'sfx_phone_open',
    category: 'sfx',
    name: '手机滑出',
    source: '程序合成（轻微上滑滤波气声）',
    trigger: '打开随身手机面板时触发（冷却 200ms）',
  },
  {
    id: 'sfx_phone_unlock',
    category: 'sfx',
    name: '手机解锁',
    source: '程序合成（双段清脆玻璃轻敲）',
    trigger: '手机由锁屏进入桌面/应用时触发（冷却 200ms）',
  },
  {
    id: 'sfx_phone_msg',
    category: 'sfx',
    name: '收到新消息',
    source: '程序合成（独立提示铃，复合反馈时简化为轻触声）',
    trigger: '产生新的未读短信/NPC 邀约时触发（冷却 450ms）',
  },
  {
    id: 'sfx_cash',
    category: 'sfx',
    name: '收款提示',
    source: '程序合成（短促金属碰击与衰减余响）',
    trigger: '打工/跑腿/任务/分红导致现金增加时触发（冷却 180ms）',
  },
  {
    id: 'sfx_spend',
    category: 'sfx',
    name: '支出提示',
    source: '程序合成（柔和下行短音）',
    trigger: '购物/学习/出资导致现金减少时触发（冷却 180ms）',
  },
  {
    id: 'sfx_task_complete',
    category: 'sfx',
    name: '任务完成',
    source: '程序合成（独立完成提示，收支同时发生时缩短为轻响）',
    trigger: '目标达成或领取委托奖励时触发（冷却 400ms）',
  },
  {
    id: 'sfx_relation_up',
    category: 'sfx',
    name: '关系升温',
    source: '程序合成（轻柔上扬滑音）',
    trigger: 'NPC 好感度提升时触发（冷却 350ms）',
  },
  {
    id: 'sfx_relation_down',
    category: 'sfx',
    name: '关系转冷',
    source: '程序合成（低沉下行滑音）',
    trigger: 'NPC 好感度下降/反目时触发（冷却 350ms）',
  },
  {
    id: 'sfx_menu_hover',
    category: 'sfx',
    name: '菜单切换高亮',
    source: '程序合成（轻柔木质刻度短音）',
    trigger: '主菜单键盘上下或鼠标悬停切换选项时触发（冷却 70ms）',
  },
  {
    id: 'sfx_menu_confirm',
    category: 'sfx',
    name: '菜单确认',
    source: '程序合成（暖色确认双音）',
    trigger: '主菜单确认「继续游戏 / 开始游戏 / 设置」时触发（冷却 160ms）',
  },
];

export function getSoundManifest(): readonly SoundManifestEntry[] {
  return SOUND_MANIFEST;
}

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(1, v));
}

interface ChordStep {
  bass: number;
  notes: number[];
}

const MENU_CHORDS: readonly ChordStep[] = [
  { bass: 174.61, notes: [261.63, 329.63, 392.0, 440.0] }, // Fmaj7
  { bass: 164.81, notes: [246.94, 293.66, 392.0, 493.88] }, // Em7
  { bass: 146.83, notes: [261.63, 329.63, 349.23, 440.0] }, // Dm9
  { bass: 130.81, notes: [246.94, 293.66, 329.63, 392.0] }, // Cmaj9
];

const STREET_CHORDS: readonly ChordStep[] = [
  { bass: 130.81, notes: [261.63, 329.63, 392.0, 493.88] }, // Cmaj7
  { bass: 110.0, notes: [220.0, 261.63, 329.63, 392.0] }, // Am7
  { bass: 174.61, notes: [261.63, 329.63, 349.23, 440.0] }, // Fmaj7
  { bass: 196.0, notes: [246.94, 293.66, 329.63, 392.0] }, // G6
];

interface AmbientTargets {
  day: number;
  night: number;
  rain: number;
  rainFreq: number;
  interior: number;
  detailGain: number;
}

export function computeAmbientTargets(env: AudioEnvironment, zone: AmbientZone): AmbientTargets {
  const isNight = env.period === 3;
  const isDusk = env.period === 2;
  const isDawn = env.period === 0;
  const interiorScale = env.scene === 'interior' ? 0.18 : 1;
  const zoneBoost = zone === 'nightmarket' ? 1.15 : zone === 'park' ? 0.72 : 1;

  if (env.scene === 'menu') {
    return {
      day: 0.45 * 0.032,
      night: 0.35 * 0.03,
      rain: env.rain ? 0.022 : 0,
      rainFreq: 1350,
      interior: 0,
      detailGain: 0.006,
    };
  }

  let dayFactor = 0.85;
  let nightFactor = 0.15;
  if (isNight) {
    dayFactor = 0.12;
    nightFactor = 0.92;
  } else if (isDusk) {
    dayFactor = 0.52;
    nightFactor = 0.55;
  } else if (isDawn) {
    dayFactor = 0.65;
    nightFactor = 0.25;
  }

  return {
    day: dayFactor * 0.034 * zoneBoost * interiorScale,
    night: nightFactor * 0.032 * interiorScale,
    rain: env.rain ? (env.scene === 'interior' ? 0.048 * 0.28 : 0.048) : 0,
    rainFreq: env.scene === 'interior' ? 480 : 1650,
    interior: env.scene === 'interior' ? 0.032 : 0,
    detailGain: env.scene === 'interior' ? 0 : 0.01,
  };
}

class PixelAudioEngine {
  private ctx: AudioContext | null = null;
  private musicBus: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private ambientBus: GainNode | null = null;
  private musicMenuBus: GainNode | null = null;
  private musicStreetBus: GainNode | null = null;
  private musicToneFilter: BiquadFilterNode | null = null;

  private dayGain: GainNode | null = null;
  private nightGain: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private rainFilter: BiquadFilterNode | null = null;
  private interiorGain: GainNode | null = null;

  private channels: AudioChannels = {
    music: 0.45,
    effects: 0.45,
    ambient: 0.3,
    musicMuted: false,
    effectsMuted: false,
    ambientMuted: false,
  };
  private sfxEnabled = true;
  private ambientEnabled = true;
  private zone: AmbientZone = 'traffic';
  private track: MusicTrackId = 'none';
  private env: AudioEnvironment = { scene: 'street', period: 1, rain: false };
  private unlocked = false;
  private graphStarted = false;
  private ambientStarted = false;
  private schedulerTimer: number | null = null;
  private detailTimer: number | null = null;
  private nextMenuBeatTime = 0;
  private nextStreetBeatTime = 0;
  private menuStep = 0;
  private streetStep = 0;

  private lastPlayedAt = new Map<PixelSfxType, number>();
  private activeSfxVoices = 0;
  private noiseBuffer: AudioBuffer | null = null;

  private ensureContext(createIfMissing: boolean): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx && createIfMissing) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      try {
        this.ctx = new AC();
      } catch {
        return null;
      }
    }
    if (this.ctx && this.ctx.state === 'suspended' && this.unlocked) {
      try {
        void this.ctx.resume().catch(() => {});
      } catch {
        // ignore resume errors
      }
    }
    return this.ctx;
  }

  private ensureGraph(ctx: AudioContext): void {
    if (this.graphStarted) return;
    this.graphStarted = true;
    try {
      const musicBus = ctx.createGain();
      const sfxBus = ctx.createGain();
      const ambientBus = ctx.createGain();
      const musicToneFilter = ctx.createBiquadFilter();
      musicToneFilter.type = 'lowpass';
      musicToneFilter.frequency.value = this.getMusicFilterFreq();

      const musicMenuBus = ctx.createGain();
      const musicStreetBus = ctx.createGain();
      musicMenuBus.gain.value = this.track === 'menu' ? 1 : 0;
      musicStreetBus.gain.value = this.track === 'street' ? 1 : 0;

      musicMenuBus.connect(musicToneFilter);
      musicStreetBus.connect(musicToneFilter);
      musicToneFilter.connect(musicBus);
      musicBus.connect(ctx.destination);
      sfxBus.connect(ctx.destination);
      ambientBus.connect(ctx.destination);

      this.musicBus = musicBus;
      this.sfxBus = sfxBus;
      this.ambientBus = ambientBus;
      this.musicToneFilter = musicToneFilter;
      this.musicMenuBus = musicMenuBus;
      this.musicStreetBus = musicStreetBus;

      this.syncChannelGains(0.01);
    } catch {
      this.graphStarted = false;
    }
  }

  private getMusicFilterFreq(): number {
    if (this.env.scene === 'interior') return 1450;
    if (this.env.period === 3) return 1650;
    if (this.env.rain) return 1850;
    return 2500;
  }

  private getEffectiveGain(channel: 'music' | 'effects' | 'ambient'): number {
    if (channel === 'music') {
      return this.channels.musicMuted ? 0 : this.channels.music;
    }
    if (channel === 'effects') {
      return !this.sfxEnabled || this.channels.effectsMuted ? 0 : this.channels.effects;
    }
    return !this.ambientEnabled || this.channels.ambientMuted ? 0 : this.channels.ambient;
  }

  private syncChannelGains(timeConstant = 0.04): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    try {
      this.musicBus?.gain.setTargetAtTime(this.getEffectiveGain('music'), now, timeConstant);
      this.sfxBus?.gain.setTargetAtTime(this.getEffectiveGain('effects'), now, timeConstant);
      this.ambientBus?.gain.setTargetAtTime(this.getEffectiveGain('ambient'), now, timeConstant);
    } catch {
      // ignore closed context
    }
  }

  private syncTrackGains(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    try {
      this.musicMenuBus?.gain.setTargetAtTime(this.track === 'menu' ? 1 : 0, now, 0.75);
      this.musicStreetBus?.gain.setTargetAtTime(this.track === 'street' ? 1 : 0, now, 0.75);
      this.musicToneFilter?.frequency.setTargetAtTime(this.getMusicFilterFreq(), now, 0.45);
    } catch {
      // ignore
    }
  }

  private syncAmbientTargets(): void {
    const ctx = this.ctx;
    if (!ctx || !this.ambientStarted) return;
    const targets = computeAmbientTargets(this.env, this.zone);
    const now = ctx.currentTime;
    try {
      this.dayGain?.gain.setTargetAtTime(targets.day, now, 0.45);
      this.nightGain?.gain.setTargetAtTime(targets.night, now, 0.45);
      this.rainGain?.gain.setTargetAtTime(targets.rain, now, 0.45);
      this.rainFilter?.frequency.setTargetAtTime(targets.rainFreq, now, 0.45);
      this.interiorGain?.gain.setTargetAtTime(targets.interior, now, 0.45);
      this.musicToneFilter?.frequency.setTargetAtTime(this.getMusicFilterFreq(), now, 0.45);
    } catch {
      // ignore
    }
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer | null {
    if (this.noiseBuffer) return this.noiseBuffer;
    try {
      const size = Math.max(1, Math.floor(ctx.sampleRate * 3));
      const buf = ctx.createBuffer(1, size, ctx.sampleRate);
      const data = buf.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < size; i++) {
        const white = Math.random() * 2 - 1;
        lastOut = (lastOut + 0.04 * white) / 1.04;
        data[i] = Math.max(-1, Math.min(1, lastOut * 2.8));
      }
      this.noiseBuffer = buf;
      return buf;
    } catch {
      return null;
    }
  }

  private startAmbientInternal(ctx: AudioContext): void {
    if (this.ambientStarted || !this.ambientBus) return;
    this.ambientStarted = true;
    try {
      const noiseBuf = this.getNoiseBuffer(ctx);
      if (noiseBuf) {
        // 1. Day street breeze / distant traffic
        const daySrc = ctx.createBufferSource();
        daySrc.buffer = noiseBuf;
        daySrc.loop = true;
        const dayBand = ctx.createBiquadFilter();
        dayBand.type = 'bandpass';
        dayBand.frequency.value = 420;
        dayBand.Q.value = 0.7;
        const dayLp = ctx.createBiquadFilter();
        dayLp.type = 'lowpass';
        dayLp.frequency.value = 900;
        const dayGain = ctx.createGain();
        dayGain.gain.value = 0;
        daySrc.connect(dayBand);
        dayBand.connect(dayLp);
        dayLp.connect(dayGain);
        dayGain.connect(this.ambientBus);
        daySrc.start();
        this.dayGain = dayGain;

        // 2. Night street calm wind
        const nightSrc = ctx.createBufferSource();
        nightSrc.buffer = noiseBuf;
        nightSrc.loop = true;
        const nightLp = ctx.createBiquadFilter();
        nightLp.type = 'lowpass';
        nightLp.frequency.value = 260;
        const nightGain = ctx.createGain();
        nightGain.gain.value = 0;
        nightSrc.connect(nightLp);
        nightLp.connect(nightGain);
        nightGain.connect(this.ambientBus);
        nightSrc.start();
        this.nightGain = nightGain;

        // 3. Dedicated rain layer (window-muffled when interior)
        const rainSrc = ctx.createBufferSource();
        rainSrc.buffer = noiseBuf;
        rainSrc.loop = true;
        const rainFilter = ctx.createBiquadFilter();
        rainFilter.type = 'lowpass';
        rainFilter.frequency.value = this.env.scene === 'interior' ? 480 : 1650;
        const rainGain = ctx.createGain();
        rainGain.gain.value = 0;
        rainSrc.connect(rainFilter);
        rainFilter.connect(rainGain);
        rainGain.connect(this.ambientBus);
        rainSrc.start();
        this.rainFilter = rainFilter;
        this.rainGain = rainGain;
      }

      // 4. Cozy shop interior room tone
      const roomOsc = ctx.createOscillator();
      roomOsc.type = 'triangle';
      roomOsc.frequency.value = 62;
      const roomFilter = ctx.createBiquadFilter();
      roomFilter.type = 'lowpass';
      roomFilter.frequency.value = 190;
      const roomGain = ctx.createGain();
      roomGain.gain.value = 0;
      roomOsc.connect(roomFilter);
      roomFilter.connect(roomGain);
      roomGain.connect(this.ambientBus);
      roomOsc.start();
      this.interiorGain = roomGain;

      this.syncAmbientTargets();

      if (this.detailTimer === null && typeof window !== 'undefined') {
        this.detailTimer = window.setInterval(() => {
          if (
            !this.unlocked ||
            this.getEffectiveGain('ambient') <= 0 ||
            this.env.scene === 'interior' ||
            (typeof document !== 'undefined' && document.hidden)
          ) {
            return;
          }
          const targets = computeAmbientTargets(this.env, this.zone);
          if (targets.detailGain <= 0) return;
          if ((this.env.period === 1 || this.env.period === 0 || this.zone === 'park') && !this.env.rain) {
            // Very sparse soft distant bird note
            this.playAmbientTone(1660 + Math.random() * 240, 2040, 0.07, targets.detailGain, 0);
            this.playAmbientTone(1920, 1740, 0.06, targets.detailGain * 0.75, 0.11);
          } else if (this.env.period === 3 && !this.env.rain) {
            // Gentle distant night shimmer
            this.playAmbientTone(3200, 3260, 0.05, targets.detailGain * 0.32, 0);
          }
        }, 4800);
      }
    } catch {
      this.ambientStarted = false;
    }
  }

  private playAmbientTone(
    freqStart: number,
    freqEnd: number,
    dur: number,
    peak: number,
    delay: number,
  ): void {
    const ctx = this.ctx;
    if (!ctx || !this.ambientBus) return;
    try {
      const now = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freqStart, now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + dur);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(peak, now + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(g);
      g.connect(this.ambientBus);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    } catch {
      // ignore
    }
  }

  private startMusicScheduler(ctx: AudioContext): void {
    if (this.schedulerTimer !== null || typeof window === 'undefined') return;
    this.nextMenuBeatTime = ctx.currentTime + 0.08;
    this.nextStreetBeatTime = ctx.currentTime + 0.08;
    this.schedulerTimer = window.setInterval(() => this.scheduleMusicAhead(), 120);
  }

  private scheduleMusicAhead(): void {
    const ctx = this.ctx;
    if (!ctx || !this.unlocked || ctx.state !== 'running') return;
    if (typeof document !== 'undefined' && document.hidden) return;
    if (this.getEffectiveGain('music') <= 0) {
      this.nextMenuBeatTime = Math.max(this.nextMenuBeatTime, ctx.currentTime + 0.1);
      this.nextStreetBeatTime = Math.max(this.nextStreetBeatTime, ctx.currentTime + 0.1);
      return;
    }

    const horizon = ctx.currentTime + 0.25;
    if (this.track === 'menu' && this.musicMenuBus) {
      const beatSec = 60 / 72; // 72 BPM
      while (this.nextMenuBeatTime < horizon) {
        this.scheduleMenuStep(ctx, this.musicMenuBus, this.nextMenuBeatTime, this.menuStep, beatSec);
        this.menuStep = (this.menuStep + 1) % (MENU_CHORDS.length * 4);
        this.nextMenuBeatTime += beatSec;
      }
    } else {
      this.nextMenuBeatTime = Math.max(this.nextMenuBeatTime, ctx.currentTime + 0.08);
    }

    if (this.track === 'street' && this.musicStreetBus) {
      const beatSec = 60 / 86; // 86 BPM
      while (this.nextStreetBeatTime < horizon) {
        this.scheduleStreetStep(ctx, this.musicStreetBus, this.nextStreetBeatTime, this.streetStep, beatSec);
        this.streetStep = (this.streetStep + 1) % (STREET_CHORDS.length * 4);
        this.nextStreetBeatTime += beatSec * 0.5; // eighth-note arpeggio
      }
    } else {
      this.nextStreetBeatTime = Math.max(this.nextStreetBeatTime, ctx.currentTime + 0.08);
    }
  }

  private scheduleMusicNote(
    ctx: AudioContext,
    dest: AudioNode,
    freq: number,
    startTime: number,
    dur: number,
    type: OscillatorType,
    peak: number,
  ): void {
    try {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, startTime);
      g.gain.setValueAtTime(0.0001, startTime);
      g.gain.linearRampToValueAtTime(peak, startTime + 0.025);
      g.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);
      osc.connect(g);
      g.connect(dest);
      osc.start(startTime);
      osc.stop(startTime + dur + 0.03);
    } catch {
      // ignore
    }
  }

  private scheduleMenuStep(
    ctx: AudioContext,
    dest: AudioNode,
    t: number,
    step: number,
    beatSec: number,
  ): void {
    const chord = MENU_CHORDS[Math.floor(step / 4) % MENU_CHORDS.length];
    const inBar = step % 4;
    if (inBar === 0) {
      this.scheduleMusicNote(ctx, dest, chord.bass * 0.5, t, beatSec * 3.8, 'sine', 0.09);
      for (const n of chord.notes) {
        this.scheduleMusicNote(ctx, dest, n, t, beatSec * 3.6, 'triangle', 0.028);
      }
    } else if (inBar === 2) {
      const top = chord.notes[chord.notes.length - 1] * 2;
      this.scheduleMusicNote(ctx, dest, top, t, beatSec * 1.4, 'sine', 0.02);
    }
  }

  private scheduleStreetStep(
    ctx: AudioContext,
    dest: AudioNode,
    t: number,
    step: number,
    beatSec: number,
  ): void {
    const chord = STREET_CHORDS[Math.floor(step / 4) % STREET_CHORDS.length];
    const inBar = step % 4;
    if (inBar === 0) {
      this.scheduleMusicNote(ctx, dest, chord.bass, t, beatSec * 1.7, 'sine', 0.075);
    }
    const arpNote = chord.notes[inBar % chord.notes.length];
    this.scheduleMusicNote(ctx, dest, arpNote, t, beatSec * 0.9, 'triangle', 0.034);
    if (inBar === 3) {
      this.scheduleMusicNote(ctx, dest, chord.notes[0] * 2, t + beatSec * 0.02, beatSec * 0.75, 'sine', 0.016);
    }
  }

  public openingSound(cue: Foley) {
    if (this.ctx && this.ambientBus) return playFoley(this.ctx, this.ambientBus, cue);
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    this.unlocked = true;
    const ctx = this.ensureContext(true);
    if (!ctx) return;
    this.ensureGraph(ctx);
    if (!this.ambientStarted) {
      this.startAmbientInternal(ctx);
    }
    this.startMusicScheduler(ctx);
    this.syncChannelGains(0.06);
    this.syncTrackGains();
    this.syncAmbientTargets();
  }

  public setChannels(partial: Partial<AudioChannels>): void {
    this.channels = {
      music: partial.music !== undefined ? clamp01(partial.music) : this.channels.music,
      effects: partial.effects !== undefined ? clamp01(partial.effects) : this.channels.effects,
      ambient: partial.ambient !== undefined ? clamp01(partial.ambient) : this.channels.ambient,
      musicMuted: partial.musicMuted ?? this.channels.musicMuted,
      effectsMuted: partial.effectsMuted ?? this.channels.effectsMuted,
      ambientMuted: partial.ambientMuted ?? this.channels.ambientMuted,
    };
    this.syncChannelGains(0.04);
  }

  public setLevels(effects: number, ambient: number, music?: number): void {
    this.setChannels({
      effects,
      ambient,
      ...(music !== undefined ? { music } : {}),
    });
  }

  public setTrack(track: MusicTrackId): void {
    if (this.track === track) return;
    this.track = track;
    this.syncTrackGains();
  }

  public setEnvironment(env: Partial<AudioEnvironment>): void {
    this.env = {
      scene: env.scene ?? this.env.scene,
      period: env.period ?? this.env.period,
      rain: env.rain ?? this.env.rain,
    };
    this.syncAmbientTargets();
  }

  public setConfig(opts: {
    sfxEnabled?: boolean;
    ambientEnabled?: boolean;
    isRainy?: boolean;
    zone?: AmbientZone;
  }): void {
    if (opts.sfxEnabled !== undefined) {
      this.sfxEnabled = opts.sfxEnabled;
    }
    if (opts.ambientEnabled !== undefined) {
      this.ambientEnabled = opts.ambientEnabled;
    }
    if (opts.zone !== undefined) {
      this.zone = opts.zone;
    }
    if (opts.isRainy !== undefined) {
      this.env = { ...this.env, rain: opts.isRainy };
    }
    this.syncChannelGains(0.05);
    this.syncAmbientTargets();
  }

  public getState(): {
    unlocked: boolean;
    track: MusicTrackId;
    environment: AudioEnvironment;
    channels: AudioChannels;
    zone: AmbientZone;
    activeSfxVoices: number;
  } {
    return {
      unlocked: this.unlocked,
      track: this.track,
      environment: { ...this.env },
      channels: { ...this.channels },
      zone: this.zone,
      activeSfxVoices: this.activeSfxVoices,
    };
  }

  private reserveVoice(durationSec: number): boolean {
    if (this.activeSfxVoices >= MAX_CONCURRENT_SFX) return false;
    this.activeSfxVoices += 1;
    const ms = Math.max(40, Math.ceil((durationSec + 0.04) * 1000));
    const timer = setTimeout(() => {
      this.activeSfxVoices = Math.max(0, this.activeSfxVoices - 1);
    }, ms);
    if (typeof (timer as { unref?: () => void }).unref === 'function') {
      (timer as { unref: () => void }).unref();
    }
    return true;
  }

  private tone(
    freqStart: number,
    freqEnd: number,
    durationSec: number,
    opts: {
      type?: OscillatorType;
      gain?: number;
      delaySec?: number;
      lowpassFreq?: number;
    } = {},
  ): void {
    const ctx = this.ctx;
    if (!ctx || !this.sfxBus) return;
    try {
      const now = ctx.currentTime + (opts.delaySec ?? 0);
      const peak = opts.gain ?? 0.08;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = opts.type ?? 'square';
      osc.frequency.setValueAtTime(freqStart, now);
      if (freqEnd !== freqStart) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + durationSec);
      }
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(peak, now + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
      if (opts.lowpassFreq) {
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = opts.lowpassFreq;
        osc.connect(filter);
        filter.connect(g);
      } else {
        osc.connect(g);
      }
      g.connect(this.sfxBus);
      osc.start(now);
      osc.stop(now + durationSec + 0.02);
    } catch {
      // ignore closed context
    }
  }

  private noiseBurst(durationSec: number, filterFreq: number, peak: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.sfxBus) return;
    const buf = this.getNoiseBuffer(ctx);
    if (!buf) return;
    try {
      const now = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = filterFreq;
      filter.Q.value = 1.6;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(peak, now + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
      src.connect(filter);
      filter.connect(g);
      g.connect(this.sfxBus);
      src.start(now, Math.random() * 1.5, durationSec + 0.02);
    } catch {
      // ignore
    }
  }

  public play(type: PixelSfxType): boolean {
    if (this.getEffectiveGain('effects') <= 0) return false;

    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    // The street overlay reports payment, goal, relationship and mail synchronously.
    // Only group accepted cues in the same short burst. Never queue timers across screens.
    const recent = (cue: PixelSfxType) => nowMs - (this.lastPlayedAt.get(cue) ?? -Infinity) < 40;
    const paid = recent('cash') || recent('spend');
    const hasGoal = recent('task_complete');
    const hasRelation = recent('relation_up') || recent('relation_down');
    if ((type === 'button' || type === 'click') && (paid || hasRelation || recent('door'))) return false;

    const cooldown = SFX_COOLDOWNS_MS[type] ?? 80;
    const last = this.lastPlayedAt.get(type);
    if (last !== undefined && nowMs - last < cooldown) {
      return false;
    }

    if (!this.reserveVoice(0.28)) {
      return false;
    }
    this.lastPlayedAt.set(type, nowMs);

    if (!this.unlocked) {
      // Do not force-create AudioContext before user gesture; still enforce cooldown cleanly.
      return true;
    }
    const ctx = this.ensureContext(false);
    if (!ctx || !this.sfxBus) return true;

    switch (type) {
      case 'hover':
        this.tone(1180, 1420, 0.025, { type: 'square', gain: 0.02 });
        break;
      case 'menu_hover':
        this.tone(520, 620, 0.032, { type: 'triangle', gain: 0.03 });
        break;
      case 'menu_confirm':
        this.tone(493.88, 523.25, 0.06, { type: 'triangle', gain: 0.065 });
        this.tone(659.25, 659.25, 0.14, { type: 'sine', gain: 0.07, delaySec: 0.055 });
        break;
      case 'page':
        this.noiseBurst(.115, 2350, .065);
        break;
      case 'stamp':
        this.noiseBurst(.08, 580, .15);
        this.tone(175, 64, .115, {type:'triangle', gain:.1});
        break;
      case 'button':
      case 'click':
        this.tone(540, 780, 0.04, { type: 'triangle', gain: 0.048 });
        break;
      case 'horn':
        this.tone(392, 388, 0.16, { type: 'sawtooth', gain: 0.026, lowpassFreq: 1100 });
        this.tone(494, 489, 0.15, { type: 'triangle', gain: 0.022, delaySec: 0.006, lowpassFreq: 1200 });
        break;
      case 'footstep': {
        const indoor = this.env.scene === 'interior';
        const variance = 0.88 + Math.random() * 0.24;
        this.noiseBurst(0.055, (indoor ? 320 : 560) * variance, indoor ? 0.09 : 0.11);
        this.tone((indoor ? 115 : 155) * variance, 85, 0.045, { type: 'sine', gain: 0.026 });
        break;
      }
      case 'door':
        this.noiseBurst(0.055, 690, 0.065);
        this.tone(164, 86, 0.105, { type: 'triangle', gain: 0.071, lowpassFreq: 520 });
        this.tone(430, 245, 0.033, { type: 'triangle', gain: 0.036, delaySec: 0.043 });
        this.tone(1126, 1105, 0.11, { type: 'sine', gain: 0.022, delaySec: 0.087 });
        break;
      case 'phone_open':
        this.noiseBurst(0.08, 1200, 0.04);
        this.tone(360, 620, 0.075, { type: 'sine', gain: 0.04 });
        break;
      case 'phone_unlock':
        this.tone(660, 660, 0.045, { type: 'sine', gain: 0.045 });
        this.tone(990, 990, 0.07, { type: 'sine', gain: 0.042, delaySec: 0.055 });
        break;
      case 'phone_msg':
        if (paid || hasGoal || hasRelation) {
          this.tone(1450, 1240, 0.034, { type: 'sine', gain: 0.021, delaySec: 0.266 });
          break;
        }
        this.tone(659.25, 659.25, 0.06, { type: 'sine', gain: 0.05 });
        this.tone(783.99, 783.99, 0.06, { type: 'sine', gain: 0.05, delaySec: 0.065 });
        this.tone(1046.5, 1046.5, 0.14, { type: 'triangle', gain: 0.052, delaySec: 0.13 });
        break;
      case 'cash':
        this.noiseBurst(0.024, 3250, 0.044);
        this.tone(1940, 1620, 0.032, { type: 'triangle', gain: 0.048 });
        this.tone(2690, 2630, 0.077, { type: 'sine', gain: 0.032, delaySec: 0.028 });
        break;
      case 'task_complete':
        if (paid) {
          this.tone(360, 210, 0.047, { type: 'triangle', gain: 0.036, delaySec: 0.076 });
          break;
        }
        this.tone(523.25, 523.25, 0.07, { type: 'triangle', gain: 0.06 });
        this.tone(659.25, 659.25, 0.07, { type: 'triangle', gain: 0.06, delaySec: 0.07 });
        this.tone(783.99, 783.99, 0.2, { type: 'sine', gain: 0.07, delaySec: 0.14 });
        break;
      case 'relation_up':
      case 'relation_down': {
        const up = type === 'relation_up';
        const delaySec = paid || hasGoal ? 0.127 : 0;
        this.tone(up ? 490 : 375, up ? 805 : 192, 0.13, {
          type: up ? 'sine' : 'triangle', gain: up ? 0.049 : 0.041, delaySec,
        });
        break;
      }
      case 'move':
        this.tone(190, 140, 0.04, { type: 'triangle', gain: 0.065 });
        this.tone(240, 180, 0.045, { type: 'triangle', gain: 0.055, delaySec: 0.085 });
        break;
      case 'coin':
        this.tone(987.77, 987.77, 0.07, { type: 'square', gain: 0.06 });
        this.tone(1318.51, 1318.51, 0.16, { type: 'triangle', gain: 0.085, delaySec: 0.065 });
        break;
      case 'spend':
        this.tone(440, 260, 0.09, { type: 'sawtooth', gain: 0.042 });
        break;
      case 'event':
        this.tone(392, 392, 0.07, { type: 'triangle', gain: 0.07 });
        this.tone(493.88, 493.88, 0.07, { type: 'triangle', gain: 0.07, delaySec: 0.065 });
        this.tone(659.25, 659.25, 0.14, { type: 'square', gain: 0.055, delaySec: 0.13 });
        break;
      case 'rare_event':
        this.tone(523.25, 523.25, 0.07, { type: 'square', gain: 0.06 });
        this.tone(659.25, 659.25, 0.07, { type: 'square', gain: 0.06, delaySec: 0.06 });
        this.tone(783.99, 783.99, 0.08, { type: 'square', gain: 0.06, delaySec: 0.12 });
        this.tone(1046.5, 1046.5, 0.22, { type: 'triangle', gain: 0.085, delaySec: 0.19 });
        break;
      case 'upgrade':
        this.tone(330, 330, 0.06, { type: 'square', gain: 0.055 });
        this.tone(440, 440, 0.06, { type: 'square', gain: 0.055, delaySec: 0.055 });
        this.tone(554.37, 554.37, 0.06, { type: 'square', gain: 0.055, delaySec: 0.11 });
        this.tone(659.25, 880, 0.18, { type: 'square', gain: 0.065, delaySec: 0.165 });
        break;
      case 'alert':
        this.tone(780, 560, 0.11, { type: 'sawtooth', gain: 0.06 });
        this.tone(560, 780, 0.11, { type: 'sawtooth', gain: 0.06, delaySec: 0.12 });
        this.tone(780, 520, 0.14, { type: 'sawtooth', gain: 0.055, delaySec: 0.24 });
        break;
      case 'trophy':
        this.tone(523.25, 523.25, 0.08, { type: 'square', gain: 0.065 });
        this.tone(659.25, 659.25, 0.08, { type: 'square', gain: 0.065, delaySec: 0.075 });
        this.tone(783.99, 783.99, 0.08, { type: 'square', gain: 0.065, delaySec: 0.15 });
        this.tone(1046.5, 1046.5, 0.28, { type: 'square', gain: 0.075, delaySec: 0.225 });
        break;
    }
    return true;
  }

  /** Reset internal cooldown/voice counters (for deterministic testing). */
  public resetForTest(): void {
    this.lastPlayedAt.clear();
    this.activeSfxVoices = 0;
  }
}

export const pixelAudio = new PixelAudioEngine();

let autoplayInstalled = false;

export function installAutoplayUnlock(): void {
  if (autoplayInstalled || typeof window === 'undefined') return;
  autoplayInstalled = true;
  const events: Array<keyof WindowEventMap> = ['pointerdown', 'keydown', 'touchstart', 'click'];
  const handle = () => {
    pixelAudio.unlock();
    for (const evt of events) {
      window.removeEventListener(evt, handle);
    }
  };
  for (const evt of events) {
    window.addEventListener(evt, handle, { passive: true, once: true });
  }
}
