import { Container, Graphics, Sprite, Text, Texture } from 'pixi.js';
import type { Ball, BallSkin, FeltTheme, PlayerIndex, PlayerState, TableConfig } from '../core/types.ts';
import { BallVisual } from './BallVisual.ts';

interface TrayEntry {
  ballId: number;
  ballRef: Ball;
  visual: BallVisual;
  owner: 0 | 1;
  order: number;
  x: number;
  y: number;
  vx: number;
  targetX: number;
  dropTimer: number; // 0 -> 1 drop emergence animation
  settled: boolean;
  quat: [number, number, number, number];
}

function rotateQuatRollingX(
  q: [number, number, number, number],
  angle: number,
): void {
  if (Math.abs(angle) < 1e-6) return;
  // Rolling horizontally along X rotates around (0, +1, 0)
  const half = angle * 0.5;
  const s = Math.sin(half);
  const dw = Math.cos(half);
  const dy = s;
  const [w, x, y, z] = q;
  const nw = dw * w - dy * y;
  const nx = dw * x + dy * z;
  const ny = dw * y + dy * w;
  const nz = dw * z - dy * x;
  const inv = 1 / (Math.hypot(nw, nx, ny, nz) || 1);
  q[0] = nw * inv;
  q[1] = nx * inv;
  q[2] = ny * inv;
  q[3] = nz * inv;
}

/**
 * Renders the top (Player 2 / AI) and bottom (Player 1) 2.5D wooden ball-return rails
 * with recessed felt channels, brass trim, dark entry chutes, and fluid drop-and-roll
 * ball animations matching the exact 2.5D style of the main table.
 */
export class BallTrayManager {
  public readonly container = new Container();

  private readonly topRailContainer = new Container();
  private readonly bottomRailContainer = new Container();
  private readonly topMask = new Graphics();
  private readonly bottomMask = new Graphics();
  private readonly topBallsLayer = new Container();
  private readonly bottomBallsLayer = new Container();
  private readonly topChuteOverlay = new Graphics();
  private readonly bottomChuteOverlay = new Graphics();
  private readonly topLabelText: Text;
  private readonly bottomLabelText: Text;

  private readonly table: TableConfig;
  private readonly ballOverlayTex: Texture;
  private readonly ballShadowTex: Texture;
  private currentThemeId: string | null = null;
  private topRailSprite: Sprite | null = null;
  private bottomRailSprite: Sprite | null = null;
  private topRailTex: Texture | null = null;
  private bottomRailTex: Texture | null = null;

  private entries = new Map<number, TrayEntry>();
  private insertionCounter = 0;

  // Rail geometry in table-local space
  private readonly trayWidth = 308;
  private readonly trayHeight = 36;
  private readonly trayRadius = 11.5; // slightly smaller sleek display ball inside rail
  private readonly slotStep = 26;
  private readonly startSlotX = -104; // relative to tray center (fills left -> right)
  private readonly entryChuteX = 128; // right-side dark exit chute where balls drop in
  public readonly topCenterY: number;
  public readonly bottomCenterY: number;
  public readonly outerMarginTop = 40;
  public readonly outerMarginBottom = 50;

  constructor(
    table: TableConfig,
    ballOverlayTex: Texture,
    ballShadowTex: Texture,
  ) {
    this.table = table;
    this.ballOverlayTex = ballOverlayTex;
    this.ballShadowTex = ballShadowTex;

    // Tucked flush against the underside of the main table frame (top rail & front apron)
    this.topCenterY = -table.railWidth - 15;
    this.bottomCenterY = table.playHeight + table.railWidth + 24;

    const centerX = table.playWidth * 0.5;
    this.topRailContainer.position.set(centerX, this.topCenterY);
    this.bottomRailContainer.position.set(centerX, this.bottomCenterY);

    // Build clipping masks strictly covering the recessed rail groove (keeps drop-ins neat!)
    const grooveW = this.trayWidth - 14;
    const grooveH = this.trayHeight - 8;
    this.topMask.roundRect(-grooveW * 0.5, -grooveH * 0.5, grooveW, grooveH, grooveH * 0.5).fill(0xffffff);
    this.bottomMask.roundRect(-grooveW * 0.5, -grooveH * 0.5, grooveW, grooveH, grooveH * 0.5).fill(0xffffff);

    this.topBallsLayer.mask = this.topMask;
    this.bottomBallsLayer.mask = this.bottomMask;

    // Subtle brass label plaques to the left of each rail
    const labelStyle = {
      fontFamily: 'system-ui, -apple-system, sans-serif',
      fontSize: 10,
      fontWeight: '800' as const,
      fill: '#e2b55a',
      letterSpacing: 0.8,
    };
    this.topLabelText = new Text({ text: '', style: labelStyle });
    this.topLabelText.anchor.set(1, 0.5);
    this.topLabelText.position.set(-this.trayWidth * 0.5 - 12, 0);

    this.bottomLabelText = new Text({ text: '', style: labelStyle });
    this.bottomLabelText.anchor.set(1, 0.5);
    this.bottomLabelText.position.set(-this.trayWidth * 0.5 - 12, 0);

    this.topRailContainer.addChild(
      this.topMask,
      this.topBallsLayer,
      this.topChuteOverlay,
      this.topLabelText,
    );
    this.bottomRailContainer.addChild(
      this.bottomMask,
      this.bottomBallsLayer,
      this.bottomChuteOverlay,
      this.bottomLabelText,
    );

    this.container.addChild(this.topRailContainer, this.bottomRailContainer);
  }

  public setTheme(theme: FeltTheme): void {
    if (this.currentThemeId === theme.id) return;
    this.currentThemeId = theme.id;

    this.topRailSprite?.destroy();
    this.topRailTex?.destroy(true);
    this.bottomRailSprite?.destroy();
    this.bottomRailTex?.destroy(true);

    this.topRailTex = this.createRailTexture(theme, 'top');
    this.topRailSprite = new Sprite(this.topRailTex);
    this.topRailSprite.anchor.set(0.5);
    this.topRailContainer.addChildAt(this.topRailSprite, 0);

    this.bottomRailTex = this.createRailTexture(theme, 'bottom');
    this.bottomRailSprite = new Sprite(this.bottomRailTex);
    this.bottomRailSprite.anchor.set(0.5);
    this.bottomRailContainer.addChildAt(this.bottomRailSprite, 0);

    this.drawChuteOverhang(this.topChuteOverlay, theme, 'top');
    this.drawChuteOverhang(this.bottomChuteOverlay, theme, 'bottom');
  }

  public sync(
    dt: number,
    balls: Ball[],
    players: PlayerState[],
    isPractice: boolean,
    ballSkin?: BallSkin,
  ): void {
    const isThreePlayer = !isPractice && players.length === 3;
    const isFourPlayer = !isPractice && players.length === 4;
    const singleRail = isPractice || isThreePlayer;

    // Update subtle rail captions
    const groupText = (p: PlayerState, fallback: string) => {
      if (isPractice) return fallback;
      if (isThreePlayer) return 'BOLAS ENTRONERADAS';
      const label = isFourPlayer ? (p.team === 1 ? 'EQUIPO 2' : 'EQUIPO 1') : p.name.toUpperCase();
      if (p.group === 'solid') return `${label} · LISAS`;
      if (p.group === 'stripe') return `${label} · RAYADAS`;
      return label;
    };
    this.bottomLabelText.text = groupText(players[0], 'PRÁCTICA');
    this.topLabelText.text = singleRail ? '' : groupText(players[1], 'RIVAL');
    this.topRailContainer.visible = !singleRail;

    // Track active pocketed object balls
    const activeIds = new Set<number>();
    const ownerBuckets: [TrayEntry[], TrayEntry[]] = [[], []];

    for (const ball of balls) {
      if (ball.id === 0 || !ball.pocketed) continue;
      // Wait until the ball is disappearing into the table pocket before emerging in the tray!
      if (ball.pocketAnim < 0.72) continue;

      activeIds.add(ball.id);
      const owner = this.resolveOwner(ball, players, isPractice);

      let entry = this.entries.get(ball.id);
      if (!entry) {
        const displayBall: Ball = {
          ...ball,
          radius: this.trayRadius,
          pocketed: false,
          pocketAnim: 0,
        };
        const visual = new BallVisual(
          displayBall,
          this.ballOverlayTex,
          this.ballShadowTex,
        );
        entry = {
          ballId: ball.id,
          ballRef: displayBall,
          visual,
          owner,
          order: ball.pocketOrder ?? ++this.insertionCounter,
          x: this.entryChuteX,
          y: -1,
          vx: -110,
          targetX: this.startSlotX,
          dropTimer: 0,
          settled: false,
          quat: [...ball.quat],
        };
        this.entries.set(ball.id, entry);
        const layer = owner === 0 ? this.bottomBallsLayer : this.topBallsLayer;
        layer.addChild(visual.shadow, visual.container);
      } else {
        if (ball.pocketOrder !== undefined) {
          entry.order = ball.pocketOrder;
        }
        if (entry.owner !== owner) {
          // Group assigned after break -> smoothly move ball into its proper player's rail
          entry.owner = owner;
          entry.settled = false;
          const layer = owner === 0 ? this.bottomBallsLayer : this.topBallsLayer;
          layer.addChild(entry.visual.shadow, entry.visual.container);
        }
      }

      ownerBuckets[owner].push(entry);
    }

    // Remove balls that are no longer pocketed (e.g., new rack / rematch)
    for (const [id, entry] of this.entries) {
      if (!activeIds.has(id)) {
        entry.visual.destroy();
        this.entries.delete(id);
      }
    }

    // Sort strictly by exact pocketed order (first pocketed sits against left stopper)
    for (const bucket of ownerBuckets) {
      bucket.sort((a, b) => a.order - b.order);
      bucket.forEach((entry, idx) => {
        const newTarget = this.startSlotX + idx * this.slotStep;
        if (Math.abs(entry.targetX - newTarget) > 0.5) {
          entry.targetX = newTarget;
          entry.settled = false;
        }
        this.animateEntry(entry, dt, ballSkin);
      });
    }
  }

  private resolveOwner(
    ball: Ball,
    players: PlayerState[],
    isPractice: boolean,
  ): 0 | 1 {
    if (isPractice || players.length === 3) return 0;
    if (ball.id >= 1 && ball.id <= 7) {
      if (players[0].group === 'solid') return 0;
      if (players[1].group === 'solid') return 1;
    } else if (ball.id >= 9 && ball.id <= 15) {
      if (players[0].group === 'stripe') return 0;
      if (players[1].group === 'stripe') return 1;
    }
    const by: PlayerIndex = ball.pocketedBy ?? 0;
    if (players.length === 4) {
      return (by % 2) as 0 | 1;
    }
    return by === 1 ? 1 : 0;
  }

  private animateEntry(entry: TrayEntry, dt: number, ballSkin?: BallSkin): void {
    // Phase 1: Drop from the dark right-side entry chute onto the rail floor
    if (entry.dropTimer < 1) {
      entry.dropTimer = Math.min(1, entry.dropTimer + dt * 3.8);
    }
    const dropEase = 1 - Math.pow(1 - entry.dropTimer, 2.2);

    // Phase 2: Smooth gravitational roll LEFT toward target slot with soft bounce settle
    if (!entry.settled) {
      const dx = entry.targetX - entry.x;
      if (dx < -0.6) {
        // Accelerating roll toward stopper/previous ball
        entry.vx = Math.max(-440, entry.vx - 540 * dt);
        const step = entry.vx * dt;
        const nextX = entry.x + step;
        if (nextX <= entry.targetX) {
          const moved = entry.targetX - entry.x;
          entry.x = entry.targetX;
          rotateQuatRollingX(entry.quat, moved / this.trayRadius);
          // Tiny springy clack bounce when hitting stopper
          if (Math.abs(entry.vx) > 95) {
            entry.visual.triggerLiquidImpulse(Math.min(0.85, Math.abs(entry.vx) / 360), 1, 0);
            entry.vx = -entry.vx * 0.2;
          } else {
            entry.vx = 0;
            entry.settled = true;
          }
        } else {
          entry.x = nextX;
          rotateQuatRollingX(entry.quat, step / this.trayRadius);
        }
      } else if (dx > 0.6) {
        // Gentle slide back right if re-sorted
        const move = Math.min(dx, Math.max(40, dx * 6.5) * dt);
        entry.x += move;
        rotateQuatRollingX(entry.quat, move / this.trayRadius);
      } else {
        entry.x = entry.targetX;
        entry.vx = 0;
        entry.settled = true;
      }
    }

    // Update display Ball state and sync our existing BallVisual shader
    const scale = 0.72 + dropEase * 0.28;
    const bounceY = entry.dropTimer < 1 ? (1 - dropEase) * -4.5 : 0;
    const bright = Math.round(90 + dropEase * 165);

    entry.ballRef.x = entry.x;
    entry.ballRef.y = entry.y + bounceY;
    entry.ballRef.quat = entry.quat;

    if (ballSkin) entry.visual.setSkin(ballSkin);
    entry.visual.sync(entry.ballRef, this.table, false, dt);
    entry.visual.container.scale.set(scale);
    entry.visual.container.tint = (bright << 16) | (bright << 8) | bright;
    entry.visual.shadow.position.set(entry.x + 1.5, entry.y + 3.5);
    entry.visual.shadow.alpha = 0.55 * dropEase;
  }

  private createRailTexture(theme: FeltTheme, side: 'top' | 'bottom'): Texture {
    const w = this.trayWidth;
    const h = this.trayHeight;
    const padX = 16;
    const padY = 26; // Extra room for under-table return chute & mounting brackets
    const cw = w + padX * 2;
    const ch = h + padY * 2;
    const isTop = side === 'top';
    const tableDir = isTop ? 1 : -1; // +Y goes down into table for top rail, -Y goes up into table for bottom rail

    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(cw);
    canvas.height = Math.ceil(ch);
    const ctx = canvas.getContext('2d')!;

    ctx.save();
    ctx.translate(padX, padY);

    // 1. Under-table drop conduit elbow connecting the right-side entry chute straight under the table frame
    const chuteCX = w * 0.5 + this.entryChuteX;
    const conduitW = 34;
    const conduitH = 26;
    const conduitY = isTop ? h * 0.5 : h * 0.5 - conduitH;

    // Ground shadow under conduit & brackets
    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.fillRect(chuteCX - conduitW * 0.5 + 2, conduitY + 4, conduitW, conduitH);

    // Dark brushed-steel/walnut return pipe feeding under the slate bed
    const pipeGrad = ctx.createLinearGradient(
      chuteCX - conduitW * 0.5,
      0,
      chuteCX + conduitW * 0.5,
      0,
    );
    pipeGrad.addColorStop(0, '#0d0907');
    pipeGrad.addColorStop(0.28, theme.railWood);
    pipeGrad.addColorStop(0.55, '#1f1612');
    pipeGrad.addColorStop(1, '#090605');
    ctx.fillStyle = pipeGrad;
    ctx.fillRect(chuteCX - conduitW * 0.5, conduitY, conduitW, conduitH);

    // Fine brass seam edges on the under-table return chute
    ctx.strokeStyle = theme.trimAccent;
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(chuteCX - conduitW * 0.5 + 1, conduitY);
    ctx.lineTo(chuteCX - conduitW * 0.5 + 1, conduitY + conduitH);
    ctx.moveTo(chuteCX + conduitW * 0.5 - 1, conduitY);
    ctx.lineTo(chuteCX + conduitW * 0.5 - 1, conduitY + conduitH);
    ctx.stroke();
    ctx.globalAlpha = 1;

    // 2. Twin dark-brass mounting brackets bolting the rail cleanly under the main cabinet
    for (const bx of [w * 0.22, w * 0.62]) {
      const bw = 18;
      const by = isTop ? h - 6 : -14;
      const bh = 20;
      const brGrad = ctx.createLinearGradient(bx - bw * 0.5, 0, bx + bw * 0.5, 0);
      brGrad.addColorStop(0, '#17110d');
      brGrad.addColorStop(0.5, '#3b2c20');
      brGrad.addColorStop(1, '#120d09');
      ctx.fillStyle = brGrad;
      ctx.fillRect(bx - bw * 0.5, by, bw, bh);
      // Small brass rivet highlight
      ctx.fillStyle = theme.trimAccent;
      ctx.globalAlpha = 0.6;
      ctx.beginPath();
      ctx.arc(bx, isTop ? h - 1 : 2, 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // 3. Extruded 2.5D bottom skirt & floor shadow
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = isTop ? 4 : 6;
    ctx.fillStyle = '#080504';
    roundRect(ctx, 0, 4, w, h, h * 0.5);
    ctx.fill();
    ctx.restore();

    // 4. Outer lacquered wooden trough frame with top bevel
    const outerGrad = ctx.createLinearGradient(0, 0, 0, h);
    outerGrad.addColorStop(0, theme.railWoodHighlight);
    outerGrad.addColorStop(0.5, theme.railWood);
    outerGrad.addColorStop(1, theme.railBorder);
    ctx.fillStyle = outerGrad;
    roundRect(ctx, 0, 0, w, h, h * 0.5);
    ctx.fill();

    // Fine metallic brass inlay border
    ctx.strokeStyle = theme.trimAccent;
    ctx.globalAlpha = 0.54;
    ctx.lineWidth = 1.4;
    roundRect(ctx, 1.5, 1.5, w - 3, h - 3, h * 0.5 - 1.5);
    ctx.stroke();
    ctx.globalAlpha = 1;

    // 5. Deep recessed dark felt/leather return groove
    const gx = 7;
    const gy = 5;
    const gw = w - gx * 2;
    const gh = h - gy * 2;
    const grooveGrad = ctx.createLinearGradient(0, gy, 0, gy + gh);
    grooveGrad.addColorStop(0, '#040806');
    grooveGrad.addColorStop(0.42, theme.feltDark);
    grooveGrad.addColorStop(0.75, '#07140e');
    grooveGrad.addColorStop(1, '#030605');
    ctx.fillStyle = grooveGrad;
    roundRect(ctx, gx, gy, gw, gh, gh * 0.5);
    ctx.fill();

    // Inner ambient occlusion shadow on top wall of groove
    ctx.save();
    roundRect(ctx, gx, gy, gw, gh, gh * 0.5);
    ctx.clip();
    const topAO = ctx.createLinearGradient(0, gy, 0, gy + 9);
    topAO.addColorStop(0, 'rgba(0,0,0,0.75)');
    topAO.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = topAO;
    ctx.fillRect(gx, gy, gw, 9);

    // Subtle brass guide rail tracks inside the channel
    ctx.strokeStyle = 'rgba(226, 181, 90, 0.24)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(gx + 14, gy + gh * 0.72);
    ctx.lineTo(gx + gw - 26, gy + gh * 0.72);
    ctx.stroke();

    // Dark tunnel exit opening angled toward the table underside
    const chuteY = h * 0.5 + tableDir * 1.5;
    const chuteGrad = ctx.createRadialGradient(
      chuteCX + 1,
      chuteY,
      2,
      chuteCX,
      chuteY,
      16,
    );
    chuteGrad.addColorStop(0, '#010203');
    chuteGrad.addColorStop(0.76, '#07090d');
    chuteGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = chuteGrad;
    ctx.beginPath();
    ctx.arc(chuteCX, chuteY, 16, 0, Math.PI * 2);
    ctx.fill();

    // Subtle left brass stopper bumper
    ctx.fillStyle = theme.pocketMetal;
    ctx.fillRect(gx + 2, gy + 4, 4.5, gh - 8);
    ctx.restore();

    // 6. Cast overhang shadow where the main table cabinet overlaps the rail
    ctx.save();
    roundRect(ctx, 0, 0, w, h, h * 0.5);
    ctx.clip();
    const overhangGrad = isTop
      ? ctx.createLinearGradient(0, h, 0, h - 14)
      : ctx.createLinearGradient(0, 0, 0, 14);
    overhangGrad.addColorStop(0, 'rgba(0, 0, 0, 0.62)');
    overhangGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = overhangGrad;
    ctx.fillRect(0, isTop ? h - 14 : 0, w, 14);
    ctx.restore();

    ctx.restore();
    return Texture.from(canvas);
  }

  private drawChuteOverhang(
    g: Graphics,
    theme: FeltTheme,
    side: 'top' | 'bottom',
  ): void {
    g.clear();
    const col = parseInt(theme.pocketMetal.replace('#', ''), 16);
    const cy = side === 'top' ? 1.5 : -1.5;

    // Dark recessed tunnel mouth backing so balls clearly emerge from UNDER the table
    const a1 = -Math.PI * 0.58;
    g.beginPath();
    g.moveTo(this.entryChuteX + Math.cos(a1) * 14, cy + Math.sin(a1) * 14);
    g.arc(this.entryChuteX, cy, 14, a1, Math.PI * 0.58);
    g.stroke({ color: col, width: 2.6, alpha: 0.8 });

    const a2 = -Math.PI * 0.52;
    g.beginPath();
    g.moveTo(this.entryChuteX + Math.cos(a2) * 12.2, cy + Math.sin(a2) * 12.2);
    g.arc(this.entryChuteX, cy, 12.2, a2, Math.PI * 0.52);
    g.stroke({ color: 0x05080c, width: 2.2, alpha: 0.88 });
  }

  public destroy(): void {
    for (const entry of this.entries.values()) {
      entry.visual.destroy();
    }
    this.entries.clear();
    this.topRailSprite?.destroy();
    this.topRailTex?.destroy(true);
    this.bottomRailSprite?.destroy();
    this.bottomRailTex?.destroy(true);
    this.container.destroy({ children: true });
  }
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
