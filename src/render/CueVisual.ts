import { Container, Graphics, Sprite, Text, Texture } from 'pixi.js';
import type {
  AimGuide,
  AimGuideMode,
  Ball,
  CueSkin,
  TableConfig,
  Vec2,
} from '../core/types.ts';
import {
  CUE_LOGIC_HEIGHT,
  CUE_LOGIC_LENGTH,
  getCueLogicHeight,
  getCueTexture,
} from './cueTextures.ts';

/**
 * Stylized cue stick, animated dashed aiming guide, ghost ball, and
 * shot follow-through thrust animation for PixiJS v8.
 */
export class CueVisual {
  public readonly guideContainer = new Container();
  public readonly cueContainer = new Container();

  private readonly guideGfx = new Graphics();
  private readonly bihGfx = new Graphics();
  private readonly cueShadow = new Graphics();
  private readonly tridentAura: Sprite;
  private readonly tridentAuraTex: Texture;
  private readonly cueSprite = new Sprite();
  private readonly flashTrail = new Graphics();
  private readonly powerRing = new Graphics();
  private readonly powerBadge = new Container();
  private readonly powerBadgeBg = new Graphics();
  private readonly powerBadgeText: Text;

  private dashOffset = 0;
  private sparkleTime = 0;
  private currentCueSkinId: string | null = null;
  private isTridentCue = false;

  // Follow-through animation state after releasing a shot
  private followTimer = 0;
  private followDuration = 0.24;
  private followOrigin: Vec2 = { x: 0, y: 0 };
  private followAngle = 0;
  private followPeakPower = 0;

  constructor() {
    this.guideContainer.addChild(this.guideGfx, this.bihGfx);

    // Anchor at tip center (x = 0, y = 0.5) so rotation/pullback align precisely on cue ball
    this.cueSprite.anchor.set(0, 0.5);
    this.cueSprite.width = CUE_LOGIC_LENGTH;
    this.cueSprite.height = CUE_LOGIC_HEIGHT;

    this.tridentAuraTex = createCircularAuraTexture(128);
    this.tridentAura = new Sprite(this.tridentAuraTex);
    this.tridentAura.anchor.set(0.5);
    this.tridentAura.blendMode = 'add';
    this.tridentAura.visible = false;

    this.drawCueShadow(false);

    this.powerBadgeText = new Text({
      text: '0%',
      style: {
        fontFamily: 'system-ui, -apple-system, sans-serif',
        fontSize: 11,
        fontWeight: '800',
        fill: '#f8fafc',
      },
    });
    this.powerBadgeText.anchor.set(0.5);
    this.powerBadge.addChild(this.powerBadgeBg, this.powerBadgeText);

    this.cueContainer.addChild(
      this.flashTrail,
      this.tridentAura,
      this.cueShadow,
      this.cueSprite,
      this.powerRing,
      this.powerBadge,
    );
  }

  private drawCueShadow(isTrident: boolean): void {
    this.cueShadow.clear();
    if (isTrident) {
      // Main spear spine & balanced shaft
      this.cueShadow.moveTo(2, 0);
      this.cueShadow.lineTo(36, -5);
      this.cueShadow.lineTo(106, -4.5);
      this.cueShadow.lineTo(118, -9);
      this.cueShadow.lineTo(132, -5);
      this.cueShadow.lineTo(380, -7.2);
      this.cueShadow.lineTo(395, 0);
      this.cueShadow.lineTo(380, 7.2);
      this.cueShadow.lineTo(132, 5);
      this.cueShadow.lineTo(118, 9);
      this.cueShadow.lineTo(106, 4.5);
      this.cueShadow.lineTo(36, 5);
      this.cueShadow.closePath();
      // Swept forward parallel outer tines
      for (const d of [-1, 1]) {
        this.cueShadow.moveTo(35, d * 10.6);
        this.cueShadow.lineTo(62, d * 14.8);
        this.cueShadow.lineTo(96, d * 18.2);
        this.cueShadow.lineTo(118, d * 7);
        this.cueShadow.lineTo(110, d * 4);
        this.cueShadow.lineTo(95, d * 13.0);
        this.cueShadow.lineTo(60, d * 10.6);
        this.cueShadow.closePath();
      }
      this.cueShadow.fill({ color: 0x000000, alpha: 0.72 });
    } else {
      this.cueShadow.moveTo(1, -2.5);
      this.cueShadow.lineTo(CUE_LOGIC_LENGTH - 2, -6.9);
      this.cueShadow.lineTo(CUE_LOGIC_LENGTH - 2, 6.9);
      this.cueShadow.lineTo(1, 2.5);
      this.cueShadow.closePath();
      this.cueShadow.fill({ color: 0x000000, alpha: 0.72 });
    }
  }

  public triggerFollowThrough(
    cueX: number,
    cueY: number,
    aimDir: Vec2,
    power: number,
  ): void {
    this.followTimer = this.followDuration;
    this.followOrigin = { x: cueX, y: cueY };
    this.followAngle = Math.atan2(aimDir.y, aimDir.x);
    this.followPeakPower = power;
  }

  public setCueSkin(skin: CueSkin): void {
    if (this.currentCueSkinId === skin.id) return;
    this.currentCueSkinId = skin.id;
    this.isTridentCue = skin.style === 'trident';
    this.drawCueShadow(this.isTridentCue);
    this.cueSprite.texture = getCueTexture(skin);
    this.cueSprite.width = CUE_LOGIC_LENGTH;
    this.cueSprite.height = getCueLogicHeight(skin);
  }

  public sync(
    dt: number,
    table: TableConfig,
    cueBall: Ball | undefined,
    balls: Ball[],
    aimDir: Vec2,
    aimGuide: AimGuide | null,
    power: number,
    showCue: boolean,
    showGuide: boolean,
    aimGuideMode: AimGuideMode,
    ballInHand: boolean,
    ghostCuePos: Vec2 | null,
    ghostCueValid: boolean,
    restrictToKitchen: boolean,
  ): void {
    this.dashOffset = (this.dashOffset + dt * 42) % 16;
    this.sparkleTime += dt * 4.2;

    // 1. Kitchen overlay & ball-in-hand placement preview
    this.bihGfx.clear();
    if (ballInHand) {
      if (restrictToKitchen) {
        this.bihGfx.rect(0, 0, table.headStringX, table.playHeight);
        this.bihGfx.fill({ color: 0xffffff, alpha: 0.08 });
      }
      if (ghostCuePos) {
        this.bihGfx.circle(ghostCuePos.x, ghostCuePos.y, table.ballRadius);
        this.bihGfx.fill({
          color: ghostCueValid ? 0xf8fafc : 0xef4444,
          alpha: ghostCueValid ? 0.65 : 0.42,
        });
        this.bihGfx.stroke({
          color: ghostCueValid ? 0x4ade80 : 0xf87171,
          width: 2.6,
        });
      }
    }

    // 2. Animated dashed aim guide (respects Settings aimGuideMode: full / short / off)
    this.guideGfx.clear();
    if (showGuide && aimGuideMode !== 'off' && cueBall && !cueBall.pocketed && aimGuide) {
      let endX = aimGuide.rayEnd.x;
      let endY = aimGuide.rayEnd.y;
      const isShort = aimGuideMode === 'short';
      if (isShort) {
        const dx = endX - cueBall.x;
        const dy = endY - cueBall.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 155) {
          endX = cueBall.x + (dx / dist) * 155;
          endY = cueBall.y + (dy / dist) * 155;
        }
      }

      this.drawAnimatedDashedLine(
        this.guideGfx,
        cueBall.x,
        cueBall.y,
        endX,
        endY,
        8,
        8,
        this.dashOffset,
        0xffffff,
        2.1,
        0.82,
      );

      if (!isShort && aimGuide.ghostCenter) {
        // Ghost ball impact ring
        this.guideGfx.circle(
          aimGuide.ghostCenter.x,
          aimGuide.ghostCenter.y,
          cueBall.radius,
        );
        this.guideGfx.fill({ color: 0xffffff, alpha: 0.08 });
        this.guideGfx.stroke({ color: 0xffffff, width: 1.8, alpha: 0.85 });

        // Object ball predicted path (warm gold)
        if (aimGuide.objectDir && aimGuide.targetBallId !== null) {
          const target = balls.find((b) => b.id === aimGuide.targetBallId);
          if (target) {
            this.guideGfx.moveTo(target.x, target.y);
            this.guideGfx.lineTo(
              target.x + aimGuide.objectDir.x * 118,
              target.y + aimGuide.objectDir.y * 118,
            );
            this.guideGfx.stroke({ color: 0xfde047, width: 2.8, alpha: 0.92 });
          }
        }

        // Cue ball natural tangent deflection line
        if (aimGuide.cueDeflectDir) {
          this.guideGfx.moveTo(aimGuide.ghostCenter.x, aimGuide.ghostCenter.y);
          this.guideGfx.lineTo(
            aimGuide.ghostCenter.x + aimGuide.cueDeflectDir.x * 64,
            aimGuide.ghostCenter.y + aimGuide.cueDeflectDir.y * 64,
          );
          this.guideGfx.stroke({ color: 0xe2e8f0, width: 1.6, alpha: 0.55 });
        }
      }
    }

    // 3. Follow-through thrust animation (plays briefly right after shot release)
    this.flashTrail.clear();
    if (this.followTimer > 0) {
      this.followTimer = Math.max(0, this.followTimer - dt);
      const t = 1 - this.followTimer / this.followDuration; // 0 -> 1
      const fade = 1 - t;

      // Rapid snap forward from pullback -> slight overshoot past cue ball -> fade out
      const startBack = 16 + this.followPeakPower * 92;
      const forwardOffset =
        t < 0.28
          ? startBack * (1 - t / 0.28) - 10 * (t / 0.28)
          : -10 + 18 * ((t - 0.28) / 0.72);

      this.cueSprite.visible = true;
      this.cueShadow.visible = true;
      this.tridentAura.visible = false;
      this.powerRing.visible = false;
      this.powerBadge.visible = false;

      const cosA = Math.cos(this.followAngle + Math.PI);
      const sinA = Math.sin(this.followAngle + Math.PI);
      const tx = this.followOrigin.x + cosA * forwardOffset;
      const ty = this.followOrigin.y + sinA * forwardOffset;

      this.cueSprite.position.set(tx, ty);
      this.cueSprite.rotation = this.followAngle + Math.PI;
      this.cueSprite.alpha = fade;

      this.cueShadow.position.set(tx + 4, ty + 7);
      this.cueShadow.rotation = this.followAngle + Math.PI;
      this.cueShadow.alpha = fade * 0.42;

      // Chalk or glowing aqua wave streak flash at tip during early thrust
      if (t < 0.55) {
        const len = 36 + this.followPeakPower * (this.isTridentCue ? 68 : 42);
        const dirX = Math.cos(this.followAngle);
        const dirY = Math.sin(this.followAngle);
        this.flashTrail.moveTo(
          this.followOrigin.x - dirX * (forwardOffset + 8),
          this.followOrigin.y - dirY * (forwardOffset + 8),
        );
        this.flashTrail.lineTo(
          this.followOrigin.x + dirX * len * (1 - t),
          this.followOrigin.y + dirY * len * (1 - t),
        );
        this.flashTrail.stroke({
          color: this.isTridentCue ? 0x38f2ff : 0x7dd3fc,
          width: (this.isTridentCue ? 7.5 : 4.5) * (1 - t),
          alpha: 0.8 * (1 - t / 0.55),
          cap: 'round',
        });
      }
      return;
    }

    // 4. Normal aiming cue stick + dynamic shadow + pull-back power ring
    if (!showCue || !cueBall || cueBall.pocketed) {
      this.cueSprite.visible = false;
      this.cueShadow.visible = false;
      this.tridentAura.visible = false;
      this.powerRing.visible = false;
      this.powerBadge.visible = false;
      return;
    }

    const angle = Math.atan2(aimDir.y, aimDir.x);
    const pullback = 17 + power * 96;
    const backAngle = angle + Math.PI;
    const tipX = cueBall.x + Math.cos(backAngle) * pullback;
    const tipY = cueBall.y + Math.sin(backAngle) * pullback;

    // Subtle overhead-offset shadow beneath cue shaft
    const ox = (cueBall.x - table.playWidth * 0.5) / (table.playWidth * 0.5);
    const oy = (cueBall.y - table.playHeight * 0.5) / (table.playHeight * 0.5);

    this.cueSprite.visible = true;
    this.cueSprite.alpha = 1;
    this.cueSprite.position.set(tipX, tipY);
    this.cueSprite.rotation = backAngle;

    this.cueShadow.visible = true;
    this.cueShadow.alpha = 0.36;
    this.cueShadow.position.set(tipX + 3 + ox * 4, tipY + 6 + oy * 4);
    this.cueShadow.rotation = backAngle;

    // Unclipped smooth circular aquamarine aura + delicate jewel glints around Poseidon's Trident
    if (this.isTridentCue) {
      const cosB = Math.cos(backAngle);
      const sinB = Math.sin(backAngle);
      const gemX = tipX + 116 * cosB;
      const gemY = tipY + 116 * sinB;
      const breath = 0.5 + 0.5 * Math.sin(this.sparkleTime * 0.65);

      this.tridentAura.visible = true;
      this.tridentAura.position.set(gemX, gemY);
      const auraSize = 46 + breath * 14;
      this.tridentAura.width = auraSize;
      this.tridentAura.height = auraSize;
      this.tridentAura.alpha = 0.24 + breath * 0.14;

      const sparkles: Array<[number, number, number, number]> = [
        [2, 0, 0, 0x9cf9ff],
        [37, -10.8, 1.8, 0xd8ffff],
        [37, 10.8, 3.6, 0xd8ffff],
        [116, 0, 5.1, 0xffe89c],
      ];
      for (const [lx, ly, ph, col] of sparkles) {
        const pulse = Math.pow(Math.max(0, Math.sin(this.sparkleTime + ph)), 2);
        if (pulse < 0.08) continue;
        const sx = tipX + lx * cosB - ly * sinB;
        const sy = tipY + lx * sinB + ly * cosB;
        const arm = 3.2 + pulse * 4.8;
        const w = arm * 0.2;
        this.flashTrail.moveTo(sx, sy - arm);
        this.flashTrail.lineTo(sx + w, sy - w);
        this.flashTrail.lineTo(sx + arm, sy);
        this.flashTrail.lineTo(sx + w, sy + w);
        this.flashTrail.lineTo(sx, sy + arm);
        this.flashTrail.lineTo(sx - w, sy + w);
        this.flashTrail.lineTo(sx - arm, sy);
        this.flashTrail.lineTo(sx - w, sy - w);
        this.flashTrail.closePath();
        this.flashTrail.fill({ color: col, alpha: 0.72 * pulse });
      }
    } else {
      this.tridentAura.visible = false;
    }

    // Tension ring & crisp percentage pill when charging power
    this.powerRing.clear();
    if (power > 0.01) {
      const col =
        power > 0.78 ? 0xef4444 : power > 0.45 ? 0xf5b800 : 0x4ade80;
      this.powerRing.visible = true;
      this.powerRing.beginPath();
      this.powerRing.circle(cueBall.x, cueBall.y, cueBall.radius + 6);
      this.powerRing.stroke({ color: col, width: 2.8, alpha: 0.92 });

      // Radial power arc wrapping cue ball (always beginPath/moveTo so PixiJS v8 never links from 0,0!)
      const arcR = cueBall.radius + 10;
      const startAng = -Math.PI * 0.5;
      const endAng = startAng + Math.PI * 2 * Math.min(0.999, power);
      this.powerRing.beginPath();
      if (power >= 0.995) {
        this.powerRing.circle(cueBall.x, cueBall.y, arcR);
      } else {
        this.powerRing.moveTo(
          cueBall.x + Math.cos(startAng) * arcR,
          cueBall.y + Math.sin(startAng) * arcR,
        );
        this.powerRing.arc(cueBall.x, cueBall.y, arcR, startAng, endAng);
      }
      this.powerRing.stroke({ color: col, width: 2.2, alpha: 0.7, cap: 'round' });

      const bx = cueBall.x - aimDir.x * 38;
      const by = cueBall.y - aimDir.y * 38;
      this.powerBadge.visible = true;
      this.powerBadge.position.set(bx, by);
      this.powerBadgeBg.clear();
      this.powerBadgeBg.roundRect(-22, -10, 44, 20, 10);
      this.powerBadgeBg.fill({ color: 0x0b1410, alpha: 0.92 });
      this.powerBadgeBg.stroke({ color: col, width: 1.5 });
      this.powerBadgeText.text = `${Math.round(power * 100)}%`;
    } else {
      this.powerRing.visible = false;
      this.powerBadge.visible = false;
    }
  }

  private drawAnimatedDashedLine(
    g: Graphics,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    dashLen: number,
    gapLen: number,
    offset: number,
    color: number,
    width: number,
    alpha: number,
  ): void {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const totalLen = Math.hypot(dx, dy);
    if (totalLen < 2) return;
    const nx = dx / totalLen;
    const ny = dy / totalLen;
    const period = dashLen + gapLen;

    let d = -offset;
    while (d < totalLen) {
      const s = Math.max(0, d);
      const e = Math.min(totalLen, d + dashLen);
      if (e > s) {
        g.moveTo(x1 + nx * s, y1 + ny * s);
        g.lineTo(x1 + nx * e, y1 + ny * e);
      }
      d += period;
    }
    g.stroke({ color, width, alpha, cap: 'round' });
  }

  public destroy(): void {
    this.tridentAuraTex.destroy(true);
    this.guideContainer.destroy({ children: true });
    this.cueContainer.destroy({ children: true });
  }
}

function createCircularAuraTexture(size = 128): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const r = size * 0.5;
  // Strictly radial falloff ending at alpha = 0 well inside canvas edge (radius * 0.92)
  const g = ctx.createRadialGradient(r, r, 0, r, r, r * 0.92);
  g.addColorStop(0, 'rgba(130, 245, 255, 0.72)');
  g.addColorStop(0.28, 'rgba(56, 224, 248, 0.34)');
  g.addColorStop(0.62, 'rgba(24, 168, 208, 0.09)');
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return Texture.from(canvas);
}
