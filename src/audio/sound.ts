import type { ShotEvent } from '../core/types.ts';

/**
 * Physically-inspired procedural Web Audio synthesizer for billiard impacts.
 * Models hard ivory / phenolic-resin ball clacks via a crisp filtered noise
 * transient combined with short high-Q spherical/woody resonant partials.
 * Zero external audio assets needed.
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private lastBallSoundAt = 0;

  public setMuted(muted: boolean): void {
    this.muted = muted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public unlock(): void {
    if (this.muted) return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx) {
      if (!this.noiseBuffer) {
        this.noiseBuffer = this.createNoiseBuffer(this.ctx);
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
    }
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * 0.08);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      // Sharp exponential decay envelope baked into noise for crisp hard impacts
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.008));
    }
    return buffer;
  }

  public playEvents(events: ShotEvent[]): void {
    if (this.muted || events.length === 0) return;
    this.unlock();
    if (!this.ctx) return;

    const now = performance.now();
    for (const ev of events) {
      if (ev.type === 'ball-ball') {
        // Short cooldown preserves crisp rapid-fire break rattle without clipping
        if (now - this.lastBallSoundAt < 14) continue;
        this.lastBallSoundAt = now;
        this.playBallClack(ev.intensity);
      } else if (ev.type === 'cushion') {
        this.playCushionThud(ev.intensity);
      } else if (ev.type === 'pocket') {
        this.playPocketDrop(ev.intensity);
      } else if (ev.type === 'cue') {
        this.playCueStrike(ev.intensity);
      }
    }
  }

  public playFoul(): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(220, t);
    osc.frequency.exponentialRampToValueAtTime(140, t + 0.22);
    gain.gain.setValueAtTime(0.14, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.25);
  }

  public playWin(): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    const base = this.ctx.currentTime;
    notes.forEach((freq, i) => {
      if (!this.ctx) return;
      const t = base + i * 0.085;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.09, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  }

  private playCueStrike(intensity: number): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const level = Math.min(1, Math.max(0.12, intensity));

    // Leather tip pop (short filtered noise burst)
    if (this.noiseBuffer) {
      const noise = this.ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1600 + level * 900, t);
      filter.Q.setValueAtTime(2.4, t);
      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.14 + level * 0.24, t);
      nGain.gain.exponentialRampToValueAtTime(0.001, t + 0.035);
      noise.connect(filter).connect(nGain).connect(this.ctx.destination);
      noise.start(t);
      noise.stop(t + 0.04);
    }

    // Wooden shaft knock
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(420 + level * 180, t);
    osc.frequency.exponentialRampToValueAtTime(135, t + 0.038);
    gain.gain.setValueAtTime(0.08 + level * 0.18, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.05);
  }

  /**
   * Realistic hard ivory / phenolic-resin ball-to-ball clack:
   * - Layer 1: ultra-short high-frequency click transient (filtered noise)
   * - Layer 2: sharp inharmonic ceramic/ivory modal ring partials (2.4 kHz, 3.9 kHz, 5.5 kHz)
   * - Layer 3: tight dry woody core knock (~1.05 kHz)
   */
  private playBallClack(intensity: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const level = Math.min(1, Math.max(0.08, intensity));
    // Subtle pitch randomization so consecutive hits and breaks sound natural
    const jitter = 0.94 + Math.random() * 0.12;
    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.14 + Math.pow(level, 0.78) * 0.56, t);
    masterGain.connect(ctx.destination);

    // 1. Crisp glassy contact click (bandpass noise burst, ~6ms body)
    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(1800 * jitter, t);

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime((3600 + level * 1600) * jitter, t);
      bp.Q.setValueAtTime(1.8, t);

      const clickGain = ctx.createGain();
      clickGain.gain.setValueAtTime(0.55 + level * 0.35, t);
      clickGain.gain.exponentialRampToValueAtTime(0.001, t + 0.018);

      src.connect(hp).connect(bp).connect(clickGain).connect(masterGain);
      src.start(t);
      src.stop(t + 0.025);
    }

    // 2. Hard ivory / phenolic-resin modal ring partials (very brief, zero "beep" sweep)
    const partials: Array<{ freq: number; amp: number; decay: number }> = [
      { freq: 1080 * jitter, amp: 0.24, decay: 0.022 }, // Dry woody body tap
      { freq: 2420 * jitter, amp: 0.32, decay: 0.032 }, // Primary ceramic/ivory ring
      { freq: 3920 * jitter, amp: 0.26, decay: 0.020 }, // Bright hard-shell overtone
      { freq: 5480 * jitter, amp: 0.14 + level * 0.12, decay: 0.013 }, // Crisp glassy snap
    ];

    for (const p of partials) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(p.freq, t);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(p.amp, t + 0.0008);
      g.gain.exponentialRampToValueAtTime(0.0008, t + p.decay);

      osc.connect(g).connect(masterGain);
      osc.start(t);
      osc.stop(t + p.decay + 0.005);
    }
  }

  private playCushionThud(intensity: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const level = Math.min(1, Math.max(0.08, intensity));
    const jitter = 0.94 + Math.random() * 0.12;

    // Dense rubber-on-wood low-mid bump
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime((165 + level * 55) * jitter, t);
    osc.frequency.exponentialRampToValueAtTime(62, t + 0.068);
    gain.gain.setValueAtTime(0.06 + level * 0.22, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.075);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.08);
  }

  private playPocketDrop(intensity: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const level = Math.min(1, Math.max(0.25, intensity));

    // Leather cup thump + soft hollow rim clack
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(280, t);
    osc.frequency.exponentialRampToValueAtTime(88, t + 0.12);
    gain.gain.setValueAtTime(0.11 + level * 0.14, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.15);

    if (this.noiseBuffer) {
      const n = ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(950, t);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.08 + level * 0.1, t + 0.045);
      ng.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
      n.connect(lp).connect(ng).connect(ctx.destination);
      n.start(t + 0.045);
      n.stop(t + 0.12);
    }
  }
}
