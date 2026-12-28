import type { ShotEvent } from '../core/types.ts';

/**
 * Lightweight procedural Web Audio synthesizer for pool impacts.
 * Zero external audio assets needed.
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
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
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  public playEvents(events: ShotEvent[]): void {
    if (this.muted || events.length === 0) return;
    this.unlock();
    if (!this.ctx) return;

    const now = performance.now();
    for (const ev of events) {
      if (ev.type === 'ball-ball') {
        if (now - this.lastBallSoundAt < 22) continue;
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
    const vol = Math.min(0.28, 0.08 + intensity * 0.2);

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520 + intensity * 260, t);
    osc.frequency.exponentialRampToValueAtTime(140, t + 0.045);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.06);
  }

  private playBallClack(intensity: number): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const vol = Math.min(0.26, 0.03 + intensity * 0.23);

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(2100 + intensity * 700, t);
    osc.frequency.exponentialRampToValueAtTime(880, t + 0.035);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.045);
  }

  private playCushionThud(intensity: number): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const vol = Math.min(0.22, 0.03 + intensity * 0.18);

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(160 + intensity * 60, t);
    osc.frequency.exponentialRampToValueAtTime(65, t + 0.075);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.085);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.09);
  }

  private playPocketDrop(intensity: number): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const vol = Math.min(0.25, 0.09 + intensity * 0.14);

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(340, t);
    osc.frequency.exponentialRampToValueAtTime(95, t + 0.14);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.17);
  }
}
