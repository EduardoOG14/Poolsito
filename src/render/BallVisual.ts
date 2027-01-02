import { Container, Graphics, Sprite, Text, Texture } from 'pixi.js';
import type { Ball, BallSkin, TableConfig } from '../core/types.ts';

function quatRotateVec(
  q: [number, number, number, number],
  vx: number,
  vy: number,
  vz: number,
): [number, number, number] {
  const [w, x, y, z] = q;
  const tx = 2 * (y * vz - z * vy);
  const ty = 2 * (z * vx - x * vz);
  const tz = 2 * (x * vy - y * vx);
  return [
    vx + w * tx + (y * tz - z * ty),
    vy + w * ty + (z * tx - x * tz),
    vz + w * tz + (x * ty - y * tx),
  ];
}

function hexToNumber(hex: string): number {
  return parseInt(hex.replace('#', ''), 16);
}

/**
 * Stylized 2.5D visual representation of a single billiard ball in PixiJS v8.
 * Combines:
 * - Dynamic overhead contact shadow (shifts subtly away from table center)
 * - Vibrant sphere base + exact quaternion-rotated 3D stripe caps / Pro-Cup dots
 * - Crisp foreshortened number badge (two opposite poles for instant readability)
 * - Shared glossy specular overlay Sprite (1 GPU texture reused by all 16 balls)
 * - Smooth pocket drop animation (scale + tint darken into pocket shadow)
 */
export class BallVisual {
  public readonly shadow: Sprite;
  public readonly container = new Container();

  private readonly halo = new Graphics();
  private readonly body = new Graphics();
  private readonly maskGfx = new Graphics();
  private readonly badgeA = new Container();
  private readonly badgeB = new Container();
  private readonly badgeCircleA = new Graphics();
  private readonly badgeCircleB = new Graphics();
  private readonly badgeTextA: Text;
  private readonly badgeTextB: Text;
  private readonly overlay: Sprite;
  private readonly ballId: number;
  private colorHex: number;
  private baseColorHex = 0xf2e6c9;
  private cueDotColorHex = 0x9f2a2b;
  private skinStyle: 'classic' | 'wood' | 'holed' | 'plastic' | 'water-crystal' = 'classic';
  private activeSkinId: string | null = null;
  private readonly isStripe: boolean;
  private readonly radius: number;

  // Live physical sloshing liquid state (bottom-pooled, reactive to impacts, settles calm at rest)
  private waterAngle = 0;
  private waterAngVel = 0;
  private waterSurge = 0;
  private waterSurgeVel = 0;
  private waterEnergy = 0;
  private bubbleEnergy = 0;
  private waterPhase = Math.random() * Math.PI * 2;
  private restTime = 10;
  private hasPrevVel = false;
  private prevVx = 0;
  private prevVy = 0;
  private sparkleClock = Math.random() * Math.PI * 2;
  private readonly splashDrops: Array<{
    x: number;
    y: number;
    vx: number;
    vy: number;
    life: number;
    maxLife: number;
    r: number;
  }> = [];

  constructor(
    ball: Ball,
    overlayTex: Texture,
    shadowTex: Texture,
  ) {
    this.ballId = ball.id;
    this.colorHex = hexToNumber(ball.color);
    this.isStripe = ball.isStripe;
    this.radius = ball.radius;

    this.shadow = new Sprite(shadowTex);
    this.shadow.anchor.set(0.5);
    this.shadow.width = ball.radius * 2.55;
    this.shadow.height = ball.radius * 2.55;

    // Turn target halo ring
    this.halo.circle(0, 0, ball.radius + 4.2);
    this.halo.stroke({ color: 0xfde047, width: 2.4, alpha: 0.85 });
    this.halo.visible = false;

    // Mask keeps rotating stripes/badges strictly inside the sphere outline
    this.maskGfx.circle(0, 0, ball.radius);
    this.maskGfx.fill(0xffffff);

    const maskedLayer = new Container();
    maskedLayer.mask = this.maskGfx;
    maskedLayer.addChild(this.body);

    if (ball.id !== 0) {
      const fontSize = Math.max(8, Math.round(ball.radius * 0.72));
      const badgeR = ball.radius * 0.45;
      this.badgeCircleA.circle(0, 0, badgeR).fill(0xf8fafc);
      this.badgeCircleB.circle(0, 0, badgeR).fill(0xf8fafc);

      this.badgeTextA = new Text({
        text: String(ball.id),
        style: {
          fontFamily: 'system-ui, -apple-system, sans-serif',
          fontSize,
          fontWeight: '800',
          fill: '#111827',
        },
      });
      this.badgeTextA.anchor.set(0.5);
      this.badgeA.addChild(this.badgeCircleA, this.badgeTextA);

      this.badgeTextB = new Text({
        text: String(ball.id),
        style: {
          fontFamily: 'system-ui, -apple-system, sans-serif',
          fontSize,
          fontWeight: '800',
          fill: '#111827',
        },
      });
      this.badgeTextB.anchor.set(0.5);
      this.badgeB.addChild(this.badgeCircleB, this.badgeTextB);

      maskedLayer.addChild(this.badgeA, this.badgeB);
    } else {
      this.badgeTextA = new Text({ text: '' });
      this.badgeTextB = new Text({ text: '' });
    }

    this.overlay = new Sprite(overlayTex);
    this.overlay.anchor.set(0.5);
    this.overlay.width = ball.radius * 2;
    this.overlay.height = ball.radius * 2;

    // Stroke strictly inside ball.radius so rendered silhouette matches physics 1:1
    const outline = new Graphics();
    outline.circle(0, 0, ball.radius - 0.55);
    outline.stroke({ color: 0x05080c, width: 1.1, alpha: 0.55 });

    this.container.addChild(this.halo, this.maskGfx, maskedLayer, this.overlay, outline);
  }

  public setSkin(skin: BallSkin): void {
    if (this.activeSkinId === skin.id) return;
    this.activeSkinId = skin.id;
    this.skinStyle = skin.style ?? 'classic';
    const hex = skin.colors[this.ballId];
    if (hex) this.colorHex = hexToNumber(hex);
    this.baseColorHex = hexToNumber(skin.baseColor);
    this.cueDotColorHex = hexToNumber(skin.cueDotColor);
    // Satin wood gets softer sheen; glossy molded plastic adds crisp white glare
    this.overlay.alpha =
      this.skinStyle === 'wood'
        ? 0.72
        : this.skinStyle === 'plastic'
          ? 0.92
          : this.skinStyle === 'water-crystal'
            ? (this.ballId === 0 ? 0.58 : 0.86)
            : 1;
    if (this.ballId !== 0) {
      const badgeR = this.radius * 0.45;
      if (this.skinStyle === 'wood') {
        // Vintage slightly-aged paper sticker decal stuck onto the wood ball
        for (const badge of [this.badgeCircleA, this.badgeCircleB]) {
          badge
            .clear()
            .circle(0.7, 0.8, badgeR + 0.35)
            .fill({ color: 0x160a03, alpha: 0.38 })
            .circle(0, 0, badgeR)
            .fill(0xf4e8cb)
            .stroke({ color: 0x5c3e21, width: 0.9, alpha: 0.62 });
        }
        this.badgeTextA.style.fill = '#26170b';
        this.badgeTextB.style.fill = '#26170b';
      } else if (this.skinStyle === 'water-crystal') {
        // Luminous floating anime crystal medallion badge
        for (const badge of [this.badgeCircleA, this.badgeCircleB]) {
          badge
            .clear()
            .circle(0, 0, badgeR)
            .fill({ color: 0xe6fdff, alpha: 0.88 })
            .stroke({ color: 0x38f2ff, width: 1.0, alpha: 0.92 });
        }
        this.badgeTextA.style.fill = '#08283c';
        this.badgeTextB.style.fill = '#08283c';
      } else {
        for (const badge of [this.badgeCircleA, this.badgeCircleB]) {
          badge
            .clear()
            .circle(0, 0, badgeR)
            .fill(this.baseColorHex)
            .stroke({ color: 0x1e1812, width: 0.45, alpha: 0.25 });
        }
        this.badgeTextA.style.fill = '#1b1612';
        this.badgeTextB.style.fill = '#1b1612';
      }
    }
  }

  public sync(
    ball: Ball,
    table: TableConfig,
    highlighted: boolean,
    dt = 1 / 60,
  ): void {
    const visible = !ball.pocketed || ball.pocketAnim < 1;
    this.container.visible = visible;
    this.shadow.visible = visible && !ball.pocketed;
    if (!visible) return;

    this.updateWaterPhysics(ball, dt);

    this.container.position.set(ball.x, ball.y);

    // Overhead lamp centered on table -> contact shadow offsets radially outward
    // Kept subtle so balls resting flush against cushions feel solidly grounded on felt
    const dx = (ball.x - table.playWidth * 0.5) / (table.playWidth * 0.5);
    const dy = (ball.y - table.playHeight * 0.5) / (table.playHeight * 0.5);
    this.shadow.position.set(ball.x + 1.8 + dx * 2.2, ball.y + 2.6 + dy * 2.2);

    // Realistic 2.5D pocket drop: shifts slightly downward (+Y) with gravity while shrinking
    // below the raised leather lip and darkening into the cylindrical pocket floor!
    if (ball.pocketed) {
      const t = ball.pocketAnim;
      const dropEase = t * t;
      const scale = Math.max(0.46, 1 - dropEase * 0.52);
      this.container.position.set(ball.x, ball.y + dropEase * 6.5);
      this.container.scale.set(scale);
      this.container.alpha = t < 0.72 ? 1 : Math.max(0, 1 - (t - 0.72) / 0.28);
      const shade = Math.round(255 * Math.max(0.14, 1 - dropEase * 0.90));
      this.container.tint = (shade << 16) | (shade << 8) | shade;
      this.halo.visible = false;
    } else {
      this.container.scale.set(1);
      this.container.alpha = 1;
      this.container.tint = 0xffffff;
      this.halo.visible = highlighted;
    }

    this.drawSurface(ball);
  }

  private drawSurface(ball: Ball): void {
    const r = this.radius;
    const g = this.body;
    g.clear();

    // Base sphere color (cue ball uses active ball set resin/wood/crystal tint)
    if (this.skinStyle === 'water-crystal') {
      this.drawWaterCrystalBall(g, ball, r);
      return;
    }

    g.circle(0, 0, r + 1);
    g.fill(this.ballId === 0 ? this.baseColorHex : this.colorHex);

    // Real 3D rotating carved wood grain rings & subtle timber streaks
    if (this.skinStyle === 'wood') {
      this.drawWoodGrain(g, ball, r);
    }

    if (this.ballId === 0) {
      // Aramith "Pro-Cup" training dots on ±X, ±Y, ±Z axes (burnt pyrography dots in wood mode)
      const axes: Array<[number, number, number]> = [
        [1, 0, 0],
        [-1, 0, 0],
        [0, 1, 0],
        [0, -1, 0],
        [0, 0, 1],
        [0, 0, -1],
      ];
      for (const [ax, ay, az] of axes) {
        const [px, py, pz] = quatRotateVec(ball.quat, ax, ay, az);
        if (pz <= 0.06) continue;
        const dotR = r * 0.145; // authentic Aramith Pro-Cup dot proportion
        g.ellipse(
          px * r,
          py * r,
          dotR * (0.45 + 0.55 * pz),
          dotR * (0.45 + 0.55 * pz),
        );
        g.fill({ color: this.cueDotColorHex, alpha: Math.min(0.92, 0.35 + pz * 0.6) });
      }
      if (this.skinStyle === 'holed') {
        this.drawPerforatedHoles(g, ball, r);
      } else if (this.skinStyle === 'plastic') {
        this.drawPlasticFinish(g, ball, r);
      }
      return;
    }

    // Striped balls: classic white polar caps OR 3 carved saw-cut grooves in wood mode!
    if (this.isStripe) {
      if (this.skinStyle === 'wood') {
        this.drawWoodCarvedCuts(g, ball, r);
      } else {
        const [nx, ny, nz] = quatRotateVec(ball.quat, 0, 1, 0);
        const capCos = 0.58;
        this.drawSphericalCap(g, r, nx, ny, nz, capCos);
        this.drawSphericalCap(g, r, -nx, -ny, -nz, capCos);
      }
    }

    // Drilled 3D holes or molded plastic seam + glossy shine
    if (this.skinStyle === 'holed') {
      this.drawPerforatedHoles(g, ball, r);
    } else if (this.skinStyle === 'plastic') {
      this.drawPlasticFinish(g, ball, r);
    }

    // Project both opposite number badges (+Z and -Z poles)
    const [px, py, pz] = quatRotateVec(ball.quat, 0, 0, 1);
    const [ux, uy] = quatRotateVec(ball.quat, 1, 0, 0);
    this.updateBadge(this.badgeA, px, py, pz, ux, uy, r);
    this.updateBadge(this.badgeB, -px, -py, -pz, -ux, -uy, r);
  }

  /**
   * Injects an immediate Newtonian slosh impulse into this ball's internal liquid
   * when struck by the cue stick, another ball, or a cushion rail.
   * `(hitDirX, hitDirY)` points in the direction the ball is pushed.
   */
  public triggerLiquidImpulse(
    intensity: number,
    hitDirX = 0,
    hitDirY = 0,
  ): void {
    if (this.skinStyle !== 'water-crystal') return;
    const p = Math.max(0.08, Math.min(1.4, intensity));
    const mag = Math.hypot(hitDirX, hitDirY);
    const nx = mag > 1e-4 ? hitDirX / mag : (Math.random() > 0.5 ? 1 : -1);
    const ny = mag > 1e-4 ? hitDirY / mag : 0;

    // Inertia: push right (+nx) -> liquid surges left (positive waterAngle tilts left UP!)
    this.waterAngVel += (nx * 9.5 + (Math.random() - 0.5) * 2.2) * p;
    this.waterAngVel = Math.max(-14, Math.min(14, this.waterAngVel));

    // Vertical impact compresses/heaves the bottom pool upward momentarily
    this.waterSurgeVel += (-Math.abs(ny) * 2.8 - 1.15) * p;
    this.waterEnergy = Math.min(1.5, this.waterEnergy + 0.55 + p * 0.95);
    this.bubbleEnergy = Math.min(1, Math.max(this.bubbleEnergy, 0.38 + p * 0.72));
    this.restTime = 0;

    // Spawn 2–5 tiny internal splash droplets that arc inside the glass sphere
    const count = Math.min(5, Math.round(1 + p * 3.5));
    const r = this.radius;
    for (let i = 0; i < count; i++) {
      if (this.splashDrops.length >= 8) this.splashDrops.shift();
      this.splashDrops.push({
        x: (Math.random() - 0.5) * r * 0.72,
        y: r * 0.28,
        vx: (nx * 0.55 + (Math.random() - 0.5) * 1.4) * r * (1.1 + p),
        vy: -r * (1.8 + Math.random() * 2.2) * (0.45 + p * 0.7),
        life: 0,
        maxLife: 0.42 + Math.random() * 0.34,
        r: r * (0.055 + Math.random() * 0.045),
      });
    }
  }

  /** Damped physical pendulum & bottom-pool liquid simulation.
   *  Reacts sharply to hits/acceleration and calmly settles to a flat mirror pool at rest. */
  private updateWaterPhysics(ball: Ball, rawDt: number): void {
    if (this.skinStyle !== 'water-crystal') return;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));

    if (!this.hasPrevVel) {
      this.prevVx = ball.vx;
      this.prevVy = ball.vy;
      this.hasPrevVel = true;
    }

    const dvx = ball.vx - this.prevVx;
    const dvy = ball.vy - this.prevVy;
    this.prevVx = ball.vx;
    this.prevVy = ball.vy;

    const speed = Math.hypot(ball.vx, ball.vy);
    const dvMag = Math.hypot(dvx, dvy);
    const isMoving = speed > 4.2 || Math.abs(ball.spinX) > 0.06 || Math.abs(ball.spinY) > 0.06;

    if (isMoving || dvMag > 8) {
      this.restTime = 0;
    } else {
      this.restTime = Math.min(10, this.restTime + dt);
    }

    // Continuous inertial slosh from acceleration/deceleration & rolling spin
    const ax = dvx / dt;
    const ay = dvy / dt;
    const accelImpulseX = Math.max(-1600, Math.min(1600, ax));
    const accelImpulseY = Math.max(-1600, Math.min(1600, ay));

    // Sudden velocity jump (e.g., missed hit event or rail recoil) kicks the pool directly
    if (dvMag > 32) {
      const k = Math.min(1.1, dvMag / 620);
      this.waterAngVel += (dvx / dvMag) * 5.2 * k;
      this.waterSurgeVel -= Math.abs(dvy / dvMag) * 1.45 * k;
      this.waterEnergy = Math.min(1.5, this.waterEnergy + 0.35 + k * 0.55);
      this.bubbleEnergy = Math.min(1, Math.max(this.bubbleEnergy, 0.25 + k * 0.55));
    }

    // Subtle steady tilt opposite gentle rolling acceleration + side English swirl
    const steadyTorque =
      accelImpulseX * 0.0022 +
      ball.spinX * 2.2 * Math.min(1, speed / 260);
    const surgeForce = accelImpulseY * 0.00045;

    // Underdamped pendulum spring so water sloshes noticeably back and forth then calms down
    const damping = this.restTime > 0.45 ? 3.15 : 2.35;
    this.waterAngVel += (steadyTorque - 36 * this.waterAngle - damping * this.waterAngVel) * dt;
    this.waterAngle += this.waterAngVel * dt;

    if (this.waterAngle > 1.12) {
      this.waterAngle = 1.12;
      this.waterAngVel = -Math.abs(this.waterAngVel) * 0.38;
    } else if (this.waterAngle < -1.12) {
      this.waterAngle = -1.12;
      this.waterAngVel = Math.abs(this.waterAngVel) * 0.38;
    }

    // Vertical pool heave spring (negative surge = splashes slightly higher up the glass)
    const surgeDamp = this.restTime > 0.45 ? 5.2 : 4.2;
    this.waterSurgeVel += (surgeForce - 44 * this.waterSurge - surgeDamp * this.waterSurgeVel) * dt;
    this.waterSurge += this.waterSurgeVel * dt;
    this.waterSurge = Math.max(-0.34, Math.min(0.22, this.waterSurge));

    // Rolling maintains gentle agitation proportional to actual ball speed; stationary decays to ZERO!
    const rollingEnergy = isMoving
      ? Math.min(0.72, speed * 0.00125 + Math.abs(ball.spinX) * 0.24 + Math.abs(ball.spinY) * 0.14)
      : 0;
    if (rollingEnergy > this.waterEnergy) {
      this.waterEnergy += (rollingEnergy - this.waterEnergy) * Math.min(1, dt * 8);
    } else {
      const decayRate = isMoving ? 0.95 : 1.35;
      this.waterEnergy =
        rollingEnergy + (this.waterEnergy - rollingEnergy) * Math.exp(-decayRate * dt);
    }

    // Bubbles only stay churned while agitated; dissolve smoothly once water rests
    const targetBubble = isMoving ? Math.min(0.65, speed * 0.0011) : 0;
    if (targetBubble > this.bubbleEnergy) {
      this.bubbleEnergy += (targetBubble - this.bubbleEnergy) * Math.min(1, dt * 6);
    } else {
      this.bubbleEnergy *= Math.exp(-dt * (isMoving ? 0.65 : 0.9));
    }

    // Settle cleanly to a dead-calm glassy mirror pool when energy dissipates
    if (
      !isMoving &&
      this.waterEnergy < 0.01 &&
      Math.abs(this.waterAngle) < 0.008 &&
      Math.abs(this.waterAngVel) < 0.015 &&
      Math.abs(this.waterSurge) < 0.006 &&
      Math.abs(this.waterSurgeVel) < 0.01
    ) {
      this.waterEnergy = 0;
      this.waterAngle = 0;
      this.waterAngVel = 0;
      this.waterSurge = 0;
      this.waterSurgeVel = 0;
    }

    if (this.waterEnergy > 0.006) {
      this.waterPhase += dt * (3.2 + this.waterEnergy * 9.5);
    }

    // Advance internal splash droplets with gravity inside the crystal sphere
    const gAcc = this.radius * 13.5;
    for (let i = this.splashDrops.length - 1; i >= 0; i--) {
      const d = this.splashDrops[i];
      d.life += dt;
      d.vy += gAcc * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      // Soft bounce off interior curved glass wall
      const dist = Math.hypot(d.x, d.y);
      const limit = this.radius * 0.84;
      if (dist > limit) {
        const nx = d.x / dist;
        const ny = d.y / dist;
        d.x = nx * limit;
        d.y = ny * limit;
        const vn = d.vx * nx + d.vy * ny;
        if (vn > 0) {
          d.vx -= 1.35 * vn * nx;
          d.vy -= 1.35 * vn * ny;
        }
      }
      if (d.life >= d.maxLife || d.y > this.radius * 0.52) {
        this.splashDrops.splice(i, 1);
      }
    }

    this.sparkleClock += dt * (isMoving || this.waterEnergy > 0.04 ? 3.4 : 1.4);
  }

  /** Renders an anime-style translucent glass sphere with liquid pooled at the BOTTOM.
   *  Reacts realistically to hits/acceleration and calmly settles flat at rest.
   *  The cue ball (id 0) is rendered unmistakably PURE WHITE pearl-crystal so it never blends with blue. */
  private drawWaterCrystalBall(g: Graphics, ball: Ball, r: number): void {
    const isCue = this.ballId === 0;
    const tintHex = this.colorHex;
    const waterHex = this.ballId === 8 ? 0x0a5d8a : tintHex;

    // 1. Hollow frosted glass interior backing (pure white for cue ball, deep sea-glass for object balls)
    g.circle(0, 0, r + 1);
    g.fill({
      color: isCue ? 0xf8fafc : this.ballId === 8 ? 0x061422 : 0x0e3b54,
      alpha: isCue ? 1 : 0.94,
    });

    // Soft internal crystal glow core
    g.circle(-r * 0.14, -r * 0.18, r * 0.82);
    g.fill({ color: isCue ? 0xffffff : tintHex, alpha: isCue ? 0.72 : 0.18 });

    // 2. Bottom-pooled liquid polygon tilted by real damped pendulum physics!
    // At rest: sits calmly in the lower ~33% of the ball (y = +0.34*r -> +1.0*r).
    // When hit: surges higher, tilts sharply up the glass walls, ripples & splashes!
    const cosA = Math.cos(this.waterAngle);
    const sinA = Math.sin(this.waterAngle);
    const baseFillY = r * (0.34 + this.waterSurge);
    const waveAmp =
      this.waterEnergy > 0.008
        ? r * Math.min(0.28, this.waterEnergy * 0.145)
        : 0;
    const steps = 18;

    const toWorld = (lx: number, ly: number): [number, number] => [
      lx * cosA - ly * sinA,
      lx * sinA + ly * cosA,
    ];

    const surfacePts: Array<[number, number]> = [];
    for (let i = 0; i <= steps; i++) {
      const u = (i / steps) * 2 - 1;
      const lx = u * r * 1.24;
      const wave =
        waveAmp > 0
          ? Math.sin(u * 3.8 + this.waterPhase) * waveAmp +
            Math.cos(u * 7.2 - this.waterPhase * 1.35) * waveAmp * 0.36
          : 0;
      surfacePts.push(toWorld(lx, baseFillY + wave));
    }

    // Fill deep liquid body below the meniscus curve
    surfacePts.forEach(([px, py], i) => {
      if (i === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    });
    const [bRightX, bRightY] = toWorld(r * 1.35, r * 1.55);
    const [bLeftX, bLeftY] = toWorld(-r * 1.35, r * 1.55);
    g.lineTo(bRightX, bRightY);
    g.lineTo(bLeftX, bLeftY);
    g.closePath();
    // Cue ball uses cool pearlescent silver-white liquid so wave motion is readable while staying WHITE
    g.fill({ color: isCue ? 0xd5e0ea : waterHex, alpha: isCue ? 0.72 : 0.86 });

    // Subtle deeper liquid shadow layer hugging the curved bottom glass wall
    const [deepLX, deepLY] = toWorld(-r * 1.25, baseFillY + r * 0.32);
    const [deepRX, deepRY] = toWorld(r * 1.25, baseFillY + r * 0.32);
    g.moveTo(deepLX, deepLY);
    g.lineTo(deepRX, deepRY);
    g.lineTo(bRightX, bRightY);
    g.lineTo(bLeftX, bLeftY);
    g.closePath();
    g.fill({ color: isCue ? 0x9eb2c4 : 0x041e2e, alpha: isCue ? 0.24 : 0.28 });

    // Shimmering meniscus horizon line (glassy calm when still, bright foam crest when sloshing)
    surfacePts.forEach(([px, py], i) => {
      if (i === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    });
    g.stroke({
      color: isCue ? 0xffffff : 0xe6ffff,
      width: 1.55 + Math.min(1.0, this.waterEnergy * 0.75),
      alpha: isCue ? 0.92 : 0.78 + Math.min(0.2, this.waterEnergy * 0.2),
      cap: 'round',
    });

    // 3. Transient internal splash droplets arcing inside the glass after strong hits
    if (this.splashDrops.length > 0) {
      for (const d of this.splashDrops) {
        const a = Math.max(0, 1 - d.life / d.maxLife);
        g.circle(d.x, d.y, d.r * (0.65 + a * 0.35));
        g.fill({
          color: isCue ? 0xcfdbe6 : waterHex,
          alpha: 0.78 * a,
        });
        g.circle(d.x - d.r * 0.2, d.y - d.r * 0.2, d.r * 0.32);
        g.fill({ color: 0xffffff, alpha: 0.75 * a });
      }
    }

    // 4. Churned rising bubbles ONLY visible while liquid is agitated (fade out when calm!)
    if (this.bubbleEnergy > 0.04) {
      for (let b = 0; b < 4; b++) {
        const cycle = (this.waterPhase * 0.12 + b * 0.27 + this.ballId * 0.19) % 1;
        const bx = Math.sin(b * 3.1 + this.waterPhase * 0.35) * 0.44 * r;
        const by = r * 0.88 - cycle * (r * 0.56);
        const [wx, wy] = toWorld(bx, by);
        const br = r * (0.055 + (b % 2) * 0.03);
        g.circle(wx, wy, br);
        g.fill({
          color: 0xffffff,
          alpha: this.bubbleEnergy * (isCue ? 0.78 : 0.62) * (1 - cycle * 0.45),
        });
      }
    }

    // 5. Striped crystal balls (9..15): radiant golden & cyan equatorial crystal band!
    if (this.isStripe) {
      const segs = 24;
      for (const latY of [-0.42, 0.42]) {
        const ringR = Math.sqrt(Math.max(0.01, 1 - latY * latY));
        let drawing = false;
        for (let s = 0; s <= segs; s++) {
          const lon = (s / segs) * Math.PI * 2;
          const [px, py, pz] = quatRotateVec(
            ball.quat,
            ringR * Math.cos(lon),
            latY,
            ringR * Math.sin(lon),
          );
          if (pz >= -0.02) {
            if (!drawing) {
              g.moveTo(px * r, py * r);
              drawing = true;
            } else {
              g.lineTo(px * r, py * r);
            }
          } else {
            drawing = false;
          }
        }
        g.stroke({ color: 0xf5d673, width: 2.0, alpha: 0.88, cap: 'round' });
      }
    }

    // 6. Crisp Pro-Cup crimson dots on white cue ball OR floating number badges
    if (isCue) {
      const axes: Array<[number, number, number]> = [
        [1, 0, 0],
        [-1, 0, 0],
        [0, 1, 0],
        [0, -1, 0],
        [0, 0, 1],
        [0, 0, -1],
      ];
      for (const [ax, ay, az] of axes) {
        const [px, py, pz] = quatRotateVec(ball.quat, ax, ay, az);
        if (pz <= 0.06) continue;
        g.circle(px * r, py * r, r * 0.145 * (0.45 + 0.55 * pz));
        g.fill({ color: this.cueDotColorHex, alpha: Math.min(0.94, 0.35 + pz * 0.62) });
      }
    } else {
      const [px, py, pz] = quatRotateVec(ball.quat, 0, 0, 1);
      const [ux, uy] = quatRotateVec(ball.quat, 1, 0, 0);
      this.updateBadge(this.badgeA, px, py, pz, ux, uy, r);
      this.updateBadge(this.badgeB, -px, -py, -pz, -ux, -uy, r);
    }

    // 7. Crystal glass outer Fresnel rim & subtle glint sparkle
    g.circle(0, 0, r - 0.8);
    g.stroke({
      color: isCue ? 0xffffff : 0x9cf9ff,
      width: 1.4,
      alpha: isCue ? 0.88 : 0.68,
    });

    const spAlpha = 0.25 + Math.max(0, Math.sin(this.sparkleClock)) * (isCue ? 0.35 : 0.45);
    const sx = -r * 0.38;
    const sy = -r * 0.40;
    const arm = r * (0.17 + Math.sin(this.sparkleClock) * 0.04);
    g.moveTo(sx - arm, sy);
    g.lineTo(sx + arm, sy);
    g.moveTo(sx, sy - arm);
    g.lineTo(sx, sy + arm);
    g.stroke({ color: 0xffffff, width: 1.25, alpha: spAlpha, cap: 'round' });
  }

  /** Draws subtle injection-molded plastic seam line + crisp glossy sheen */
  private drawPlasticFinish(g: Graphics, ball: Ball, r: number): void {
    // Rotating hairline mold-seam ridge around sphere equator
    const segs = 28;
    let drawing = false;
    for (let s = 0; s <= segs; s++) {
      const lon = (s / segs) * Math.PI * 2;
      const [px, py, pz] = quatRotateVec(ball.quat, Math.cos(lon), 0, Math.sin(lon));
      if (pz >= 0) {
        if (!drawing) {
          g.moveTo(px * r, py * r);
          drawing = true;
        } else {
          g.lineTo(px * r, py * r);
        }
      } else {
        drawing = false;
      }
    }
    g.stroke({ color: 0xffffff, width: 0.9, alpha: 0.36 });

    // Subtle darker counterpart along the seam ridge
    drawing = false;
    for (let s = 0; s <= segs; s++) {
      const lon = (s / segs) * Math.PI * 2;
      const [px, py, pz] = quatRotateVec(ball.quat, Math.cos(lon), 0.04, Math.sin(lon));
      if (pz >= 0) {
        if (!drawing) {
          g.moveTo(px * r, py * r);
          drawing = true;
        } else {
          g.lineTo(px * r, py * r);
        }
      } else {
        drawing = false;
      }
    }
    g.stroke({ color: 0x000000, width: 0.65, alpha: 0.2 });

    // Fixed glossy ABS plastic specular streak (top-left) so plastic unmistakably pops
    g.ellipse(-r * 0.34, -r * 0.36, r * 0.24, r * 0.13);
    g.fill({ color: 0xffffff, alpha: 0.68 });
    g.circle(-r * 0.16, -r * 0.56, r * 0.075);
    g.fill({ color: 0xffffff, alpha: 0.55 });
  }

  /** Draws 3D recessed drilled holes rotating realistically across the ball surface */
  private drawPerforatedHoles(g: Graphics, ball: Ball, r: number): void {
    // 10 unit vectors arranged around the sphere avoiding the ±Z number badges
    const holes: Array<[number, number, number, number]> = [
      [0.64, 0.44, 0.63, 0.17],
      [-0.62, 0.48, 0.62, 0.15],
      [0.52, -0.58, 0.63, 0.16],
      [-0.58, -0.50, 0.64, 0.14],
      [0.98, 0.10, 0.16, 0.16],
      [-0.97, -0.14, 0.18, 0.15],
      [0.10, 0.96, 0.24, 0.16],
      [-0.12, -0.96, 0.22, 0.15],
      [0.66, -0.45, -0.60, 0.16],
      [-0.64, 0.46, -0.62, 0.17],
      [0.54, 0.58, -0.61, 0.14],
      [-0.56, -0.56, -0.61, 0.16],
    ];

    for (const [hx, hy, hz, sizeRatio] of holes) {
      const [px, py, pz] = quatRotateVec(ball.quat, hx, hy, hz);
      if (pz <= 0.12) continue;

      const cx = px * r;
      const cy = py * r;
      const ang = Math.atan2(py, px);
      const majorR = r * sizeRatio;
      const minorR = majorR * (0.28 + 0.72 * pz);

      // Build rotated ellipse helper using Graphics path aligned to sphere normal foreshortening
      const traceHole = (ox: number, oy: number, rx: number, ry: number) => {
        const steps = 14;
        const ca = Math.cos(ang);
        const sa = Math.sin(ang);
        for (let i = 0; i <= steps; i++) {
          const t = (i / steps) * Math.PI * 2;
          const lx = Math.cos(t) * ry; // foreshortened radially toward sphere rim
          const ly = Math.sin(t) * rx; // full width tangentially
          const wx = cx + ox + lx * ca - ly * sa;
          const wy = cy + oy + lx * sa + ly * ca;
          if (i === 0) g.moveTo(wx, wy);
          else g.lineTo(wx, wy);
        }
        g.closePath();
      };

      const alpha = Math.min(1, (pz - 0.12) * 2.2);

      // Outer chamfered bright rim catching overhead light
      traceHole(0, 0, majorR + 0.9, minorR + 0.8);
      g.fill({ color: 0xffffff, alpha: 0.24 * alpha });

      // Inner recessed shadowed cavity wall
      traceHole(0, 0, majorR, minorR);
      g.fill({ color: 0x1a1514, alpha: 0.88 * alpha });

      // Deep dark hollow bottom shifted subtly toward bottom-right (true hole depth!)
      traceHole(0.45 * pz, 0.55 * pz, majorR * 0.72, minorR * 0.72);
      g.fill({ color: 0x050507, alpha: 0.96 * alpha });
    }
  }

  /** Draws subtle organic wood grain fibers rotating in 3D with the sphere */
  private drawWoodGrain(g: Graphics, ball: Ball, r: number): void {
    const isDark = this.ballId === 8;
    const darkAlpha = isDark ? 0.34 : this.ballId === 0 ? 0.17 : 0.28;
    const lightAlpha = isDark ? 0.12 : this.ballId === 0 ? 0.18 : 0.16;

    // 5 parallel undulating grain fibers orbiting around local Y axis
    const lats = [-0.66, -0.34, 0.04, 0.38, 0.68];
    const segs = 16;
    for (let li = 0; li < lats.length; li++) {
      const baseLat = lats[li];
      const phase = this.ballId * 1.13 + li * 1.7;
      let drawing = false;
      for (let s = 0; s <= segs; s++) {
        const lon = (s / segs) * Math.PI * 2;
        const wob = Math.sin(lon * 2 + phase) * 0.09 + Math.cos(lon * 3 - phase) * 0.04;
        const y = Math.max(-0.92, Math.min(0.92, baseLat + wob));
        const rad = Math.sqrt(Math.max(0.01, 1 - y * y));
        const lx = rad * Math.cos(lon);
        const lz = rad * Math.sin(lon);
        const [px, py, pz] = quatRotateVec(ball.quat, lx, y, lz);
        if (pz >= -0.02) {
          if (!drawing) {
            g.moveTo(px * r, py * r);
            drawing = true;
          } else {
            g.lineTo(px * r, py * r);
          }
        } else {
          drawing = false;
        }
      }
      g.stroke({
        color: li % 2 === 0 ? 0x200e04 : 0xf4d4a6,
        width: li % 2 === 0 ? 1.15 : 0.8,
        alpha: li % 2 === 0 ? darkAlpha : lightAlpha,
      });
    }

    // Small characteristic wooden knot ring on one side for tactile realism
    const [kx, ky, kz] = quatRotateVec(ball.quat, 0.45, -0.42, 0.78);
    if (kz > 0.14) {
      g.ellipse(kx * r, ky * r, r * 0.16 * kz, r * 0.09 * kz);
      g.stroke({ color: 0x231006, width: 0.9, alpha: isDark ? 0.25 : 0.24 });
    }
  }

  /** Draws 3 deep carved wood saw-cut grooves wrapping around striped wooden balls */
  private drawWoodCarvedCuts(g: Graphics, ball: Ball, r: number): void {
    const cutLats = [-0.46, 0, 0.46]; // 3 unmistakable parallel grooves
    const segs = 28;
    for (const latY of cutLats) {
      const ringR = Math.sqrt(Math.max(0.01, 1 - latY * latY));

      // Pale raw-wood chamfer highlight lip slightly offset below the groove
      let drawingLip = false;
      for (let s = 0; s <= segs; s++) {
        const lon = (s / segs) * Math.PI * 2;
        const [px, py, pz] = quatRotateVec(
          ball.quat,
          ringR * Math.cos(lon),
          latY + 0.075,
          ringR * Math.sin(lon),
        );
        if (pz >= -0.02) {
          if (!drawingLip) {
            g.moveTo(px * r, py * r);
            drawingLip = true;
          } else {
            g.lineTo(px * r, py * r);
          }
        } else {
          drawingLip = false;
        }
      }
      g.stroke({ color: 0xf4d3a1, width: 1.0, alpha: 0.48 });

      // Deep dark recessed saw-cut groove
      let drawingCut = false;
      for (let s = 0; s <= segs; s++) {
        const lon = (s / segs) * Math.PI * 2;
        const [px, py, pz] = quatRotateVec(
          ball.quat,
          ringR * Math.cos(lon),
          latY,
          ringR * Math.sin(lon),
        );
        if (pz >= -0.02) {
          if (!drawingCut) {
            g.moveTo(px * r, py * r);
            drawingCut = true;
          } else {
            g.lineTo(px * r, py * r);
          }
        } else {
          drawingCut = false;
        }
      }
      g.stroke({ color: 0x1a0a04, width: 2.35, alpha: 0.92, cap: 'round' });
    }
  }

  private updateBadge(
    badge: Container,
    px: number,
    py: number,
    pz: number,
    ux: number,
    uy: number,
    r: number,
  ): void {
    if (pz <= 0.08) {
      badge.visible = false;
      return;
    }
    badge.visible = true;
    badge.position.set(px * r, py * r);
    badge.rotation = Math.atan2(uy, ux);
    // Perspective foreshortening proportional to hemisphere depth
    const squash = 0.32 + pz * 0.68;
    badge.scale.set(squash, squash);
    badge.alpha = Math.min(1, 0.3 + pz * 0.85);
  }

  private drawSphericalCap(
    g: Graphics,
    r: number,
    nx: number,
    ny: number,
    nz: number,
    capCos: number,
  ): void {
    const sinT = Math.hypot(nx, ny);
    const cosT = nz;
    const rc = Math.sqrt(Math.max(0, 1 - capCos * capCos));

    if (capCos * cosT + rc * sinT <= 0) return;

    const rot = sinT > 1e-4 ? Math.atan2(ny, nx) - Math.PI * 0.5 : 0;
    const cosR = Math.cos(rot);
    const sinR = Math.sin(rot);
    const toWorld = (lx: number, ly: number): [number, number] => [
      lx * cosR - ly * sinR,
      lx * sinR + ly * cosR,
    ];

    // Full visible cap ellipse
    if (capCos * cosT - rc * sinT >= 0 || sinT < 1e-4) {
      const steps = 18;
      const cy = capCos * sinT * r;
      const rx = rc * r;
      const ry = rx * Math.abs(cosT);
      for (let i = 0; i <= steps; i++) {
        const a = (i / steps) * Math.PI * 2;
        const [wx, wy] = toWorld(Math.cos(a) * rx, cy + Math.sin(a) * ry);
        if (i === 0) g.moveTo(wx, wy);
        else g.lineTo(wx, wy);
      }
      g.closePath();
      g.fill(this.baseColorHex);
      return;
    }

    // Cap crosses the silhouette circle: trace front rim + outer circle arc
    const sRatio = Math.max(-1, Math.min(1, (capCos * cosT) / (rc * sinT)));
    const phi1 = Math.asin(sRatio);
    const phi2 = Math.PI - phi1;
    const steps = 16;

    for (let i = 0; i <= steps; i++) {
      const phi = phi2 + (phi1 + Math.PI * 2 - phi2) * (i / steps);
      const lx = rc * Math.cos(phi) * r;
      const ly = (capCos * sinT + rc * cosT * Math.sin(phi)) * r;
      const [wx, wy] = toWorld(lx, ly);
      if (i === 0) g.moveTo(wx, wy);
      else g.lineTo(wx, wy);
    }

    const ix1 = rc * Math.cos(phi1) * r;
    const ix2 = rc * Math.cos(phi2) * r;
    const iy = (capCos / sinT) * r;
    const ang1 = Math.atan2(iy, ix1);
    const ang2 = Math.atan2(iy, ix2);
    const arcSteps = 10;
    for (let i = 1; i <= arcSteps; i++) {
      const a = ang1 + (ang2 - ang1) * (i / arcSteps);
      const [wx, wy] = toWorld(Math.cos(a) * (r + 1.2), Math.sin(a) * (r + 1.2));
      g.lineTo(wx, wy);
    }
    g.closePath();
    g.fill(this.baseColorHex);
  }

  public destroy(): void {
    this.shadow.destroy();
    this.container.destroy({ children: true });
  }
}
