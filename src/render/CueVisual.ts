import { Container, Graphics, Text } from 'pixi.js';
import type {
  AimGuide,
  AimGuideMode,
  Ball,
  CueSkin,
  TableConfig,
  Vec2,
} from '../core/types.ts';

function hexNum(hex: string): number {
  return parseInt(hex.replace('#', ''), 16);
}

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
  private readonly cueBody = new Graphics();
  private readonly flashTrail = new Graphics();
  private readonly powerRing = new Graphics();
  private readonly powerBadge = new Container();
  private readonly powerBadgeBg = new Graphics();
  private readonly powerBadgeText: Text;

  private dashOffset = 0;
  private currentCueSkinId: string | null = null;

  // Follow-through animation state after releasing a shot
  private followTimer = 0;
  private followDuration = 0.24;
  private followOrigin: Vec2 = { x: 0, y: 0 };
  private followAngle = 0;
  private followPeakPower = 0;

  constructor() {
    this.guideContainer.addChild(this.guideGfx, this.bihGfx);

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
      this.cueShadow,
      this.cueBody,
      this.powerRing,
      this.powerBadge,
    );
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
    this.cueShadow.clear();
    this.cueBody.clear();
    this.drawCueGeometry(skin);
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

      this.cueBody.visible = true;
      this.cueShadow.visible = true;
      this.powerRing.visible = false;
      this.powerBadge.visible = false;

      this.cueBody.position.set(this.followOrigin.x, this.followOrigin.y);
      this.cueBody.rotation = this.followAngle + Math.PI;
      this.cueBody.pivot.set(-forwardOffset, 0);
      this.cueBody.alpha = fade;

      this.cueShadow.position.set(
        this.followOrigin.x + 4,
        this.followOrigin.y + 7,
      );
      this.cueShadow.rotation = this.followAngle + Math.PI;
      this.cueShadow.pivot.set(-forwardOffset, 0);
      this.cueShadow.alpha = fade * 0.45;

      // Chalk streak flash at tip during early thrust
      if (t < 0.55) {
        const len = 36 + this.followPeakPower * 42;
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
          color: 0x7dd3fc,
          width: 4.5 * (1 - t),
          alpha: 0.7 * (1 - t / 0.55),
          cap: 'round',
        });
      }
      return;
    }

    // 4. Normal aiming cue stick + dynamic shadow + pull-back power ring
    if (!showCue || !cueBall || cueBall.pocketed) {
      this.cueBody.visible = false;
      this.cueShadow.visible = false;
      this.powerRing.visible = false;
      this.powerBadge.visible = false;
      return;
    }

    const angle = Math.atan2(aimDir.y, aimDir.x);
    const pullback = 17 + power * 96;

    // Subtle overhead-offset shadow beneath cue shaft
    const ox = (cueBall.x - table.playWidth * 0.5) / (table.playWidth * 0.5);
    const oy = (cueBall.y - table.playHeight * 0.5) / (table.playHeight * 0.5);

    this.cueBody.visible = true;
    this.cueBody.alpha = 1;
    this.cueBody.position.set(cueBall.x, cueBall.y);
    this.cueBody.rotation = angle + Math.PI;
    this.cueBody.pivot.set(-pullback, 0);

    this.cueShadow.visible = true;
    this.cueShadow.alpha = 0.42;
    this.cueShadow.position.set(cueBall.x + 3 + ox * 4, cueBall.y + 6 + oy * 4);
    this.cueShadow.rotation = angle + Math.PI;
    this.cueShadow.pivot.set(-pullback, 0);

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

  private drawCueGeometry(skin: CueSkin): void {
    const stickLen = 265;

    // Shadow silhouette
    this.cueShadow.moveTo(0, -2.6);
    this.cueShadow.lineTo(stickLen + 6, -6.2);
    this.cueShadow.lineTo(stickLen + 6, 6.2);
    this.cueShadow.lineTo(0, 2.6);
    this.cueShadow.closePath();
    this.cueShadow.fill(0x000000);

    // Chalk tip
    this.cueBody.roundRect(0, -2.6, 5.5, 5.2, 1.5).fill(hexNum(skin.tipColor));

    // White ferrule
    this.cueBody.rect(5.5, -2.7, 7.5, 5.4).fill(0xf8fafc);

    // Shaft
    this.cueBody.moveTo(13, -2.7);
    this.cueBody.lineTo(155, -4.4);
    this.cueBody.lineTo(155, 4.4);
    this.cueBody.lineTo(13, 2.7);
    this.cueBody.closePath();
    this.cueBody.fill(hexNum(skin.shaftColor));

    // Joint collar
    this.cueBody.rect(155, -4.5, 8, 9).fill(hexNum(skin.collarColor));

    // Grip butt
    this.cueBody.moveTo(163, -4.5);
    this.cueBody.lineTo(stickLen, -6.2);
    this.cueBody.lineTo(stickLen, 6.2);
    this.cueBody.lineTo(163, 4.5);
    this.cueBody.closePath();
    this.cueBody.fill(hexNum(skin.buttColor));

    // Wrap band accent
    this.cueBody.moveTo(186, -4.8);
    this.cueBody.lineTo(228, -5.5);
    this.cueBody.lineTo(228, 5.5);
    this.cueBody.lineTo(186, 4.8);
    this.cueBody.closePath();
    this.cueBody.fill(hexNum(skin.wrapColor));

    // Butt cap
    this.cueBody.roundRect(stickLen, -6.2, 6, 12.4, 2).fill(0xe2e8f0);

    // Top specular stripe along shaft for crisp arcade-premium look
    this.cueBody.moveTo(13, -1.6);
    this.cueBody.lineTo(stickLen, -3.5);
    this.cueBody.stroke({ color: 0xffffff, width: 1.1, alpha: 0.36 });

    // Clean outline
    this.cueBody.moveTo(0, -2.6);
    this.cueBody.lineTo(stickLen + 6, -6.2);
    this.cueBody.lineTo(stickLen + 6, 6.2);
    this.cueBody.lineTo(0, 2.6);
    this.cueBody.closePath();
    this.cueBody.stroke({ color: 0x05080c, width: 1.0, alpha: 0.5 });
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
    this.guideContainer.destroy({ children: true });
    this.cueContainer.destroy({ children: true });
  }
}
