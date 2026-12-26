export type AmbientZone = 'traffic' | 'park' | 'nightmarket' | 'harbor';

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
  | 'trophy';

class PixelAudioEngine {
  private ctx: AudioContext | null = null;
  private effectsVolume = 1;
  private ambientVolume = 1;
  private sfxEnabled = true;
  private ambientEnabled = true;
  private isRainy = false;
  private zone: AmbientZone = 'traffic';
  private unlocked = false;
  private lastHoverAt = 0;

  private ambientGain: GainNode | null = null;
  private rainFilter: BiquadFilterNode | null = null;
  private rainGain: GainNode | null = null;
  private droneOsc: OscillatorNode | null = null;
  private droneGain: GainNode | null = null;
  private chirpTimer: number | null = null;
  private ambientStarted = false;

  private getContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AC =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    if (!this.ctx) {
      try {
        this.ctx = new AC();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public unlock(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    this.unlocked = true;
    if (this.ambientEnabled && !this.ambientStarted) {
      this.startAmbientInternal(ctx);
    }
  }

  public setLevels(effects: number, ambient: number) {
    this.effectsVolume = effects;
    this.ambientVolume = ambient;
    this.syncAmbient();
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
      this.syncAmbient();
    }
    if (opts.zone !== undefined && opts.zone !== this.zone) {
      this.zone = opts.zone;
      this.syncZoneTone();
    }
    if (opts.isRainy !== undefined && opts.isRainy !== this.isRainy) {
      this.isRainy = opts.isRainy;
      this.syncZoneTone();
    }
  }

  private syncZoneTone(): void {
    const ctx = this.ctx;
    if (!ctx || !this.rainFilter || !this.rainGain) return;
    const now = ctx.currentTime;
    const baseFilter =
      this.zone === 'harbor'
        ? 340
        : this.zone === 'park'
          ? 760
          : this.zone === 'nightmarket'
            ? 1150
            : 480;
    const targetFreq = this.isRainy ? Math.max(1850, baseFilter + 900) : baseFilter;
    const targetGain = this.isRainy
      ? 0.048
      : this.zone === 'nightmarket'
        ? 0.028
        : this.zone === 'park'
          ? 0.014
          : 0.022;
    const droneFreq =
      this.zone === 'harbor'
        ? 55.0
        : this.zone === 'nightmarket'
          ? 82.41
          : this.zone === 'park'
            ? 98.0
            : 65.41;

    try {
      this.rainFilter.frequency.setTargetAtTime(targetFreq, now, 0.4);
      this.rainGain.gain.setTargetAtTime(targetGain, now, 0.4);
      if (this.droneOsc && this.droneGain) {
        this.droneOsc.frequency.setTargetAtTime(droneFreq, now, 0.5);
        this.droneGain.gain.setTargetAtTime(
          this.zone === 'park' ? 0.008 : 0.014,
          now,
          0.4,
        );
      }
    } catch {
      // ignore closed context
    }
  }

  private syncAmbient(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    if (this.ambientEnabled && this.unlocked && !this.ambientStarted) {
      this.startAmbientInternal(ctx);
      return;
    }
    if (this.ambientGain) {
      const now = ctx.currentTime;
      try {
        this.ambientGain.gain.setTargetAtTime(this.ambientEnabled ? this.ambientVolume : 0, now, 0.25);
      } catch {
        // ignore
      }
    }
  }

  private startAmbientInternal(ctx: AudioContext): void {
    if (this.ambientStarted) return;
    this.ambientStarted = true;
    try {
      const master = ctx.createGain();
      master.gain.value = this.ambientEnabled ? this.ambientVolume : 0;
      master.connect(ctx.destination);
      this.ambientGain = master;

      // Filtered noise buffer for distant urban traffic + night rain
      const bufferSize = ctx.sampleRate * 3;
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        // Pink/brownish urban noise
        lastOut = (lastOut + 0.04 * white) / 1.04;
        data[i] = lastOut * 2.8;
      }

      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = noiseBuffer;
      noiseSrc.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = this.isRainy ? 1900 : 480;

      const rainGain = ctx.createGain();
      rainGain.gain.value = this.isRainy ? 0.048 : 0.022;

      noiseSrc.connect(filter);
      filter.connect(rainGain);
      rainGain.connect(master);
      noiseSrc.start();

      this.rainFilter = filter;
      this.rainGain = rainGain;

      // Subtle low neon night synth pad
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = 65.41; // C2
      const droneFilter = ctx.createBiquadFilter();
      droneFilter.type = 'lowpass';
      droneFilter.frequency.value = 180;
      const droneGain = ctx.createGain();
      droneGain.gain.value = 0.012;
      osc.connect(droneFilter);
      droneFilter.connect(droneGain);
      droneGain.connect(master);
      osc.start();
      this.droneOsc = osc;
      this.droneGain = droneGain;
      this.syncZoneTone();

      // Gentle occasional park bird chirp or night-market shimmer when ambient audio is active
      if (this.chirpTimer === null && typeof window !== 'undefined') {
        this.chirpTimer = window.setInterval(() => {
          if (!this.ambientEnabled || !this.unlocked || document.hidden) return;
          if (this.zone === 'park' && !this.isRainy) {
            this.tone(1760, 2240, 0.06, { type: 'sine', gain: 0.015 });
            this.tone(2100, 1850, 0.055, { type: 'sine', gain: 0.012, delaySec: 0.09 });
          } else if (this.zone === 'nightmarket') {
            this.tone(523.25, 659.25, 0.045, { type: 'triangle', gain: 0.009 });
          }
        }, 4200);
      }
    } catch {
      this.ambientStarted = false;
    }
  }

  private tone(
    freqStart: number,
    freqEnd: number,
    durationSec: number,
    opts: {
      type?: OscillatorType;
      gain?: number;
      delaySec?: number;
    } = {},
  ): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime + (opts.delaySec ?? 0);
    if (!this.effectsVolume) return;
    const peak = (opts.gain ?? 0.08) * this.effectsVolume;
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
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  public play(type: PixelSfxType): void {
    if (!this.sfxEnabled) return;
    this.unlock();

    if (type === 'hover') {
      const nowMs = performance.now();
      if (nowMs - this.lastHoverAt < 65) return;
      this.lastHoverAt = nowMs;
      this.tone(1180, 1420, 0.025, { type: 'square', gain: 0.02 });
      return;
    }

    switch (type) {
      case 'click':
        this.tone(540, 820, 0.048, { type: 'square', gain: 0.05 });
        break;
      case 'move':
        this.tone(190, 140, 0.04, { type: 'triangle', gain: 0.065 });
        this.tone(240, 180, 0.045, { type: 'triangle', gain: 0.055, delaySec: 0.085 });
        break;
      case 'coin':
        this.tone(987.77, 987.77, 0.07, { type: 'square', gain: 0.06 });
        this.tone(1318.51, 1318.51, 0.16, { type: 'triangle', gain: 0.085, delaySec: 0.065 });
        break;
      case 'spend':
        this.tone(440, 260, 0.09, { type: 'sawtooth', gain: 0.045 });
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
  }
}

export const pixelAudio = new PixelAudioEngine();
