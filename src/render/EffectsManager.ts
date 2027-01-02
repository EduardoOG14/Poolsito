import { Container, Sprite, Texture } from 'pixi.js';
import type { ShotEvent } from '../core/types.ts';
import { createRingTexture, createSparkTexture } from './textures.ts';

interface Particle {
  sprite: Sprite;
  active: boolean;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  startScale: number;
  endScale: number;
}

interface ImpactRing {
  sprite: Sprite;
  active: boolean;
  life: number;
  maxLife: number;
  startScale: number;
  endScale: number;
}

/**
 * Event-driven "Game Feel" & Juice controller using strict Object Pooling
 * so bursts of chalk, sparks, and shockwave rings create zero GC churn on mobile/Capacitor.
 */
export class EffectsManager {
  public readonly container = new Container();

  private readonly sparkTex: Texture;
  private readonly ringTex: Texture;
  private readonly particles: Particle[] = [];
  private readonly rings: ImpactRing[] = [];

  private shakeMagnitude = 0;
  private shakePhase = 0;
  private vfxTheme: 'classic' | 'water' = 'classic';
  public shakeX = 0;
  public shakeY = 0;

  public setVfxTheme(theme: 'classic' | 'water'): void {
    this.vfxTheme = theme;
  }

  constructor(particlePoolSize = 72, ringPoolSize = 18) {
    this.sparkTex = createSparkTexture(32);
    this.ringTex = createRingTexture(96);

    for (let i = 0; i < particlePoolSize; i++) {
      const sprite = new Sprite(this.sparkTex);
      sprite.anchor.set(0.5);
      sprite.visible = false;
      sprite.blendMode = 'add';
      this.container.addChild(sprite);
      this.particles.push({
        sprite,
        active: false,
        vx: 0,
        vy: 0,
        life: 0,
        maxLife: 0.3,
        startScale: 0.4,
        endScale: 0.05,
      });
    }

    for (let i = 0; i < ringPoolSize; i++) {
      const sprite = new Sprite(this.ringTex);
      sprite.anchor.set(0.5);
      sprite.visible = false;
      sprite.blendMode = 'add';
      this.container.addChild(sprite);
      this.rings.push({
        sprite,
        active: false,
        life: 0,
        maxLife: 0.28,
        startScale: 0.2,
        endScale: 0.9,
      });
    }
  }

  public handleShotEvents(
    events: ShotEvent[],
    getBallColor: (ballId: number) => number,
  ): void {
    for (const ev of events) {
      const x = ev.x ?? 0;
      const y = ev.y ?? 0;
      if (ev.type === 'ball-ball') {
        this.onBallCollision(x, y, ev.intensity);
      } else if (ev.type === 'cushion') {
        this.onRailHit(x, y, ev.intensity);
      } else if (ev.type === 'pocket') {
        const col = ev.ballId !== undefined ? getBallColor(ev.ballId) : 0xfde047;
        this.onBallPocketed(x, y, col, ev.intensity);
      } else if (ev.type === 'cue') {
        this.onShotFired(x, y, ev.intensity);
      }
    }
  }

  public onShotFired(x: number, y: number, intensity: number): void {
    if (intensity > 0.25) {
      this.shakeMagnitude = Math.max(this.shakeMagnitude, (intensity - 0.2) * 1.5);
    }
    if (this.vfxTheme === 'water') {
      // Dramatic anime water wave burst & golden sea-sparkles from Poseidon's Trident!
      this.spawnRing(x, y, 0x38f2ff, 0.18, 0.85 + intensity * 0.45, 0.32);
      this.spawnRing(x, y, 0xf5c856, 0.12, 0.55 + intensity * 0.25, 0.24);
      const count = Math.round(12 + intensity * 12);
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 55 + Math.random() * 185 * (0.4 + intensity * 0.8);
        const col = i % 4 === 0 ? 0xf5c856 : i % 2 === 0 ? 0x38f2ff : 0xe0ffff;
        this.spawnParticle(
          x,
          y,
          Math.cos(angle) * speed,
          Math.sin(angle) * speed,
          col,
          0.36 + Math.random() * 0.22,
          0.32 + Math.random() * 0.22,
          0.03,
        );
      }
      return;
    }
    // Subtle chalk puff burst right at the cue tip
    this.spawnRing(x, y, 0x93c5fd, 0.14, 0.55 + intensity * 0.25, 0.22);
    const count = Math.round(5 + intensity * 7);
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 35 + Math.random() * 110 * intensity;
      this.spawnParticle(
        x,
        y,
        Math.cos(angle) * speed,
        Math.sin(angle) * speed,
        0xbae6fd,
        0.24 + Math.random() * 0.16,
        0.22 + Math.random() * 0.16,
        0.04,
      );
    }
  }

  public onBallCollision(x: number, y: number, intensity: number): void {
    if (intensity > 0.4) {
      this.shakeMagnitude = Math.max(this.shakeMagnitude, (intensity - 0.35) * 1.6);
    }
    if (this.vfxTheme === 'water') {
      // Aqua splash ring + flying turquoise water droplets
      this.spawnRing(x, y, 0x38f2ff, 0.18, 0.65 + intensity * 0.65, 0.28 + intensity * 0.12);
      const count = Math.round(6 + intensity * 12);
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 55 + Math.random() * 165 * Math.max(0.35, intensity);
        const col = i % 3 === 0 ? 0xe0ffff : 0x38f2ff;
        this.spawnParticle(
          x,
          y,
          Math.cos(angle) * speed,
          Math.sin(angle) * speed,
          col,
          0.26 + Math.random() * 0.18,
          0.24 + Math.random() * 0.2,
          0.02,
        );
      }
      return;
    }
    this.spawnRing(
      x,
      y,
      0xfffbeb,
      0.14,
      0.42 + intensity * 0.55,
      0.18 + intensity * 0.1,
    );
    const count = Math.round(2 + intensity * 6);
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 45 + Math.random() * 135 * intensity;
      this.spawnParticle(
        x,
        y,
        Math.cos(angle) * speed,
        Math.sin(angle) * speed,
        intensity > 0.55 ? 0xfef08a : 0xffffff,
        0.16 + Math.random() * 0.14,
        0.18 + Math.random() * 0.16,
        0.02,
      );
    }
  }

  public onRailHit(x: number, y: number, intensity: number): void {
    if (intensity > 0.55) {
      this.shakeMagnitude = Math.max(this.shakeMagnitude, (intensity - 0.45) * 1.1);
    }
    if (this.vfxTheme === 'water') {
      this.spawnRing(x, y, 0x38f2ff, 0.15, 0.48 + intensity * 0.45, 0.25);
      const count = Math.round(3 + intensity * 6);
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 40 + Math.random() * 105 * intensity;
        this.spawnParticle(
          x,
          y,
          Math.cos(angle) * speed,
          Math.sin(angle) * speed,
          0x7cf7ff,
          0.22 + Math.random() * 0.14,
          0.22 + Math.random() * 0.14,
          0.02,
        );
      }
      return;
    }
    this.spawnRing(x, y, 0x86efac, 0.12, 0.35 + intensity * 0.35, 0.2);
  }

  public onBallPocketed(
    x: number,
    y: number,
    colorHex: number,
    intensity: number,
  ): void {
    this.shakeMagnitude = Math.max(this.shakeMagnitude, 0.55 + intensity * 0.55);
    if (this.vfxTheme === 'water') {
      // Epic Atlantis whirlpool geyser splash on every pocket!
      this.spawnRing(x, y, 0x38f2ff, 0.25, 1.35, 0.46);
      this.spawnRing(x, y, 0xf5c856, 0.18, 0.92, 0.36);
      for (let i = 0; i < 20; i++) {
        const angle = (i / 20) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
        const speed = 60 + Math.random() * 135;
        const col = i % 5 === 0 ? 0xf5c856 : i % 2 === 0 ? 0x38f2ff : 0xe0ffff;
        this.spawnParticle(
          x,
          y,
          Math.cos(angle) * speed,
          Math.sin(angle) * speed,
          col,
          0.42 + Math.random() * 0.24,
          0.32 + Math.random() * 0.24,
          0.03,
        );
      }
      return;
    }
    this.spawnRing(x, y, 0xfde047, 0.28, 0.95, 0.36);
    for (let i = 0; i < 12; i++) {
      const angle = (i / 12) * Math.PI * 2 + (Math.random() - 0.5) * 0.3;
      const speed = 50 + Math.random() * 95;
      this.spawnParticle(
        x,
        y,
        Math.cos(angle) * speed,
        Math.sin(angle) * speed,
        i % 2 === 0 ? 0xfde047 : colorHex,
        0.34 + Math.random() * 0.18,
        0.28 + Math.random() * 0.18,
        0.04,
      );
    }
  }

  public update(dt: number): void {
    // Smooth, damped micro screen shake (soft sinusoidal impulse instead of harsh jitter)
    if (this.shakeMagnitude > 0.04) {
      this.shakePhase += dt * 48;
      const targetX = Math.sin(this.shakePhase) * this.shakeMagnitude;
      const targetY = Math.cos(this.shakePhase * 1.37) * this.shakeMagnitude * 0.7;
      const blend = Math.min(1, dt * 22);
      this.shakeX += (targetX - this.shakeX) * blend;
      this.shakeY += (targetY - this.shakeY) * blend;
      this.shakeMagnitude *= Math.pow(0.004, dt);
    } else {
      this.shakeMagnitude = 0;
      this.shakeX *= 0.65;
      this.shakeY *= 0.65;
      if (Math.abs(this.shakeX) < 0.02) this.shakeX = 0;
      if (Math.abs(this.shakeY) < 0.02) this.shakeY = 0;
    }

    for (const p of this.particles) {
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        p.sprite.visible = false;
        continue;
      }
      const t = p.life / p.maxLife;
      p.sprite.x += p.vx * dt;
      p.sprite.y += p.vy * dt;
      p.vx *= 0.92;
      p.vy *= 0.92;
      p.sprite.scale.set(p.startScale + (p.endScale - p.startScale) * t);
      p.sprite.alpha = (1 - t) * (1 - t);
    }

    for (const r of this.rings) {
      if (!r.active) continue;
      r.life += dt;
      if (r.life >= r.maxLife) {
        r.active = false;
        r.sprite.visible = false;
        continue;
      }
      const t = r.life / r.maxLife;
      const easeOut = 1 - (1 - t) * (1 - t);
      r.sprite.scale.set(r.startScale + (r.endScale - r.startScale) * easeOut);
      r.sprite.alpha = (1 - t) * 0.78;
    }
  }

  private spawnParticle(
    x: number,
    y: number,
    vx: number,
    vy: number,
    colorHex: number,
    maxLife: number,
    startScale: number,
    endScale: number,
  ): void {
    const p = this.particles.find((item) => !item.active);
    if (!p) return;
    p.active = true;
    p.vx = vx;
    p.vy = vy;
    p.life = 0;
    p.maxLife = maxLife;
    p.startScale = startScale;
    p.endScale = endScale;
    p.sprite.position.set(x, y);
    p.sprite.tint = colorHex;
    p.sprite.alpha = 1;
    p.sprite.scale.set(startScale);
    p.sprite.visible = true;
  }

  private spawnRing(
    x: number,
    y: number,
    colorHex: number,
    startScale: number,
    endScale: number,
    maxLife: number,
  ): void {
    const r = this.rings.find((item) => !item.active);
    if (!r) return;
    r.active = true;
    r.life = 0;
    r.maxLife = maxLife;
    r.startScale = startScale;
    r.endScale = endScale;
    r.sprite.position.set(x, y);
    r.sprite.tint = colorHex;
    r.sprite.alpha = 0.85;
    r.sprite.scale.set(startScale);
    r.sprite.visible = true;
  }

  public destroy(): void {
    this.sparkTex.destroy(true);
    this.ringTex.destroy(true);
    this.container.destroy({ children: true });
  }
}
