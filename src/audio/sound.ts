import type { ShotEvent } from '../core/types.ts';

type SfxKey = 'ball' | 'cue' | 'cushion' | 'pocket';

const SFX_URLS: Record<SfxKey, string> = {
  ball: './sfx/BallsCollide.wav',
  cue: './sfx/Strike.wav',
  cushion: './sfx/Side.wav',
  pocket: './sfx/Hole.wav',
};

/**
 * Sample-based Web Audio engine using real recorded billiard sound effects
 * bundled locally in `public/sfx/` (works 100% offline on Web & Android APK).
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private buffers = new Map<SfxKey, AudioBuffer>();
  private loadingStarted = false;
  private muted = false;
  private lastBallSoundAt = 0;
  private lastCushionSoundAt = 0;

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
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      if (!this.loadingStarted) {
        this.loadingStarted = true;
        void this.preloadAll(this.ctx);
      }
    }
  }

  private async preloadAll(ctx: AudioContext): Promise<void> {
    const entries = Object.entries(SFX_URLS) as Array<[SfxKey, string]>;
    await Promise.all(
      entries.map(async ([key, url]) => {
        try {
          const res = await fetch(url);
          if (!res.ok) return;
          const arr = await res.arrayBuffer();
          const decoded = await ctx.decodeAudioData(arr);
          this.buffers.set(key, decoded);
        } catch {
          // Ignore single-sample decode failures cleanly
        }
      }),
    );
  }

  public playEvents(events: ShotEvent[]): void {
    if (this.muted || events.length === 0) return;
    this.unlock();
    if (!this.ctx) return;

    const now = performance.now();
    for (const ev of events) {
      if (ev.type === 'ball-ball') {
        if (now - this.lastBallSoundAt < 18) continue;
        this.lastBallSoundAt = now;
        const vol = Math.min(1, 0.14 + Math.pow(ev.intensity, 0.72) * 0.86);
        const rate = 0.96 + Math.random() * 0.08;
        this.playSample('ball', vol, rate);
      } else if (ev.type === 'cushion') {
        if (now - this.lastCushionSoundAt < 28) continue;
        this.lastCushionSoundAt = now;
        const vol = Math.min(0.9, 0.12 + ev.intensity * 0.75);
        const rate = 0.95 + Math.random() * 0.1;
        this.playSample('cushion', vol, rate);
      } else if (ev.type === 'pocket') {
        const vol = Math.min(0.95, 0.55 + ev.intensity * 0.4);
        this.playSample('pocket', vol, 0.98 + Math.random() * 0.05);
      } else if (ev.type === 'cue') {
        const vol = Math.min(1, 0.35 + ev.intensity * 0.65);
        this.playSample('cue', vol, 0.97 + Math.random() * 0.06);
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

  private playSample(key: SfxKey, volume: number, playbackRate: number): void {
    const ctx = this.ctx;
    const buffer = this.buffers.get(key);
    if (!ctx || !buffer) return;

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = playbackRate;

    const gain = ctx.createGain();
    gain.gain.value = volume;

    src.connect(gain).connect(ctx.destination);
    src.start(0);
  }
}
