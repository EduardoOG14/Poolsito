import { Application, Container, Graphics, Texture } from 'pixi.js';
import type {
  AimGuide,
  AimGuideMode,
  Ball,
  BallSkin,
  CueSkin,
  FeltTheme,
  PlayerState,
  ShotEvent,
  TableConfig,
  Vec2,
} from '../core/types.ts';
import { BallTrayManager } from './BallTray.ts';
import { BallVisual } from './BallVisual.ts';
import { CueVisual } from './CueVisual.ts';
import { EffectsManager } from './EffectsManager.ts';
import { TableRenderer } from './TableRenderer.ts';
import { createBallOverlayTexture, createShadowTexture } from './textures.ts';

export interface StageRenderState {
  dt: number;
  table: TableConfig;
  balls: Ball[];
  players: PlayerState[];
  isPractice: boolean;
  theme: FeltTheme;
  cueSkin: CueSkin;
  ballSkin: BallSkin;
  aimGuideMode: AimGuideMode;
  aimDir: Vec2;
  aimGuide: AimGuide | null;
  power: number;
  showCue: boolean;
  showGuide: boolean;
  ballInHand: boolean;
  restrictToKitchen: boolean;
  ghostCuePos: Vec2 | null;
  ghostCueValid: boolean;
  highlightedGroup: 'solid' | 'stripe' | 'eight' | null;
}

/**
 * Top-level PixiJS v8 rendering stage.
 * Handles HiDPI scaling (Retina/AMOLED/Capacitor), clean layer ordering,
 * viewport transform for input mapping, and event-driven VFX/juice.
 */
export class PixiStage {
  public readonly app: Application;
  public readonly view: { scale: number; offsetX: number; offsetY: number } = {
    scale: 1,
    offsetX: 0,
    offsetY: 0,
  };

  private readonly world = new Container();
  private readonly pocketDropLayer = new Container();
  private readonly pocketMask = new Graphics();
  private readonly shadowLayer = new Container();
  private readonly feltShadowMask = new Graphics();
  private readonly ballLayer = new Container();
  private readonly tableRenderer: TableRenderer;
  private readonly ballTray: BallTrayManager;
  private readonly cueVisual: CueVisual;
  private readonly effects: EffectsManager;

  private readonly ballOverlayTex: Texture;
  private readonly ballShadowTex: Texture;
  private readonly ballVisuals = new Map<number, BallVisual>();
  private readonly table: TableConfig;
  private initialized = false;

  constructor(table: TableConfig) {
    this.table = table;
    this.app = new Application();
    this.tableRenderer = new TableRenderer(table);
    this.cueVisual = new CueVisual();
    this.effects = new EffectsManager(120, 28);
    this.ballOverlayTex = createBallOverlayTexture(128);
    this.ballShadowTex = createShadowTexture(128);
    this.ballTray = new BallTrayManager(
      table,
      this.ballOverlayTex,
      this.ballShadowTex,
    );
  }

  public async init(canvas: HTMLCanvasElement): Promise<void> {
    if (this.initialized) return;
    const parent = canvas.parentElement;
    const rect = parent?.getBoundingClientRect();
    const width = Math.max(1, Math.floor(rect?.width ?? window.innerWidth));
    const height = Math.max(1, Math.floor(rect?.height ?? window.innerHeight));

    await this.app.init({
      canvas,
      width,
      height,
      backgroundAlpha: 0,
      antialias: true,
      autoDensity: true,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
      powerPreference: 'high-performance',
    });

    // Build exact circular mask covering the 6 pocket holes so falling balls
    // visually slide UNDER the leather lip and brass collar!
    for (const p of this.table.pockets) {
      this.pocketMask.circle(p.x, p.y, p.visualRadius + 1);
    }
    this.pocketMask.fill(0xffffff);
    this.pocketDropLayer.mask = this.pocketMask;

    // Mask ball contact shadows strictly to the playing felt + pocket openings
    // so shadows NEVER bleed over the raised cushion rubber tops or wood frame!
    this.feltShadowMask.rect(0, 0, this.table.playWidth, this.table.playHeight);
    for (const p of this.table.pockets) {
      this.feltShadowMask.circle(p.x, p.y, p.visualRadius);
    }
    this.feltShadowMask.fill(0xffffff);
    this.shadowLayer.mask = this.feltShadowMask;

    // Strict visual layer stack (bottom to top)
    this.world.addChild(
      this.ballTray.container,
      this.tableRenderer.surfaceContainer,
      this.pocketMask,
      this.pocketDropLayer,
      this.tableRenderer.rimOverlayContainer,
      this.cueVisual.guideContainer,
      this.feltShadowMask,
      this.shadowLayer,
      this.ballLayer,
      this.cueVisual.cueContainer,
      this.effects.container,
      this.tableRenderer.ambientContainer,
    );
    this.app.stage.addChild(this.world);
    this.initialized = true;
    this.resize();
  }

  public resize(): void {
    if (!this.initialized) return;
    const parent = this.app.canvas.parentElement;
    if (!parent) return;
    const rect = parent.getBoundingClientRect();
    const width = Math.max(1, Math.floor(rect.width));
    const height = Math.max(1, Math.floor(rect.height));
    this.app.renderer.resize(width, height);

    const totalW = this.table.playWidth + this.table.railWidth * 2;
    const totalH =
      this.table.playHeight +
      this.table.railWidth * 2 +
      this.ballTray.outerMarginTop +
      this.ballTray.outerMarginBottom;
    const padding = 14;
    const scale = Math.min(
      (width - padding * 2) / totalW,
      (height - padding * 2) / totalH,
    );
    const offsetX =
      (width - totalW * scale) * 0.5 + this.table.railWidth * scale;
    const offsetY =
      (height - totalH * scale) * 0.5 +
      (this.table.railWidth + this.ballTray.outerMarginTop) * scale;

    this.view.scale = scale;
    this.view.offsetX = offsetX;
    this.view.offsetY = offsetY;

    this.world.scale.set(scale);
  }

  public handleShotEvents(events: ShotEvent[], balls: Ball[]): void {
    if (!this.initialized) return;
    this.effects.handleShotEvents(events, (id) => {
      const b = balls.find((item) => item.id === id);
      return b ? parseInt(b.color.replace('#', ''), 16) : 0xfde047;
    });

    // Forward direct impact impulses to internal sloshing liquid simulation
    for (const ev of events) {
      if (ev.type === 'cue') {
        const cueBall = balls.find((b) => b.id === 0);
        const vis = this.ballVisuals.get(0);
        if (cueBall && vis) {
          vis.triggerLiquidImpulse(0.45 + ev.intensity * 0.95, cueBall.vx, cueBall.vy);
        }
      } else if (ev.type === 'ball-ball') {
        const bA = ev.ballId !== undefined ? balls.find((b) => b.id === ev.ballId) : undefined;
        const bB =
          ev.otherBallId !== undefined ? balls.find((b) => b.id === ev.otherBallId) : undefined;
        if (bA && bB) {
          const dx = bB.x - bA.x;
          const dy = bB.y - bA.y;
          // Push direction along impact normal: bA recoils opposite, bB receives forward push
          this.ballVisuals.get(bA.id)?.triggerLiquidImpulse(0.25 + ev.intensity * 0.9, -dx, -dy);
          this.ballVisuals.get(bB.id)?.triggerLiquidImpulse(0.25 + ev.intensity * 0.9, dx, dy);
        }
      } else if (ev.type === 'cushion' && ev.ballId !== undefined) {
        const b = balls.find((item) => item.id === ev.ballId);
        if (b) {
          this.ballVisuals.get(b.id)?.triggerLiquidImpulse(0.2 + ev.intensity * 0.8, b.vx, b.vy);
        }
      }
    }
  }

  public triggerShotFollowThrough(
    cueX: number,
    cueY: number,
    aimDir: Vec2,
    power: number,
  ): void {
    if (!this.initialized) return;
    this.cueVisual.triggerFollowThrough(cueX, cueY, aimDir, power);
  }

  public render(state: StageRenderState): void {
    if (!this.initialized) return;

    const useWaterVfx =
      state.theme.wearStyle === 'atlantis' ||
      state.cueSkin.style === 'trident' ||
      state.ballSkin.style === 'water-crystal';
    this.effects.setVfxTheme(useWaterVfx ? 'water' : 'classic');

    this.tableRenderer.setTheme(state.theme);
    this.ballTray.setTheme(state.theme);
    this.ballTray.sync(state.dt, state.balls, state.players, state.isPractice, state.ballSkin);

    // Sync/create BallVisual instances once per ball id
    for (const ball of state.balls) {
      let visual = this.ballVisuals.get(ball.id);
      if (!visual) {
        visual = new BallVisual(ball, this.ballOverlayTex, this.ballShadowTex);
        this.ballVisuals.set(ball.id, visual);
        this.shadowLayer.addChild(visual.shadow);
        this.ballLayer.addChild(visual.container);
      }
      const targetParent = ball.pocketed ? this.pocketDropLayer : this.ballLayer;
      if (visual.container.parent !== targetParent) {
        targetParent.addChild(visual.container);
      }
      const highlight = shouldHighlightBall(ball, state.highlightedGroup);
      visual.setSkin(state.ballSkin);
      visual.sync(ball, state.table, highlight, state.dt);
    }

    const cueBall = state.balls.find((b) => b.id === 0);
    this.cueVisual.setCueSkin(state.cueSkin);
    this.cueVisual.sync(
      state.dt,
      state.table,
      cueBall,
      state.balls,
      state.aimDir,
      state.aimGuide,
      state.power,
      state.showCue,
      state.showGuide,
      state.aimGuideMode,
      state.ballInHand,
      state.ghostCuePos,
      state.ghostCueValid,
      state.restrictToKitchen,
    );

    this.effects.update(state.dt);

    // Apply micro screen shake strictly to visual container
    this.world.position.set(
      this.view.offsetX + this.effects.shakeX * this.view.scale,
      this.view.offsetY + this.effects.shakeY * this.view.scale,
    );
  }

  public destroy(): void {
    if (!this.initialized) return;
    for (const v of this.ballVisuals.values()) {
      v.destroy();
    }
    this.ballVisuals.clear();
    this.tableRenderer.destroy();
    this.ballTray.destroy();
    this.cueVisual.destroy();
    this.effects.destroy();
    this.ballOverlayTex.destroy(true);
    this.ballShadowTex.destroy(true);
    this.app.destroy(false, { children: true });
    this.initialized = false;
  }
}

function shouldHighlightBall(
  ball: Ball,
  group: 'solid' | 'stripe' | 'eight' | null,
): boolean {
  if (!group || ball.id === 0) return false;
  if (group === 'eight') return ball.id === 8;
  if (group === 'solid') return ball.id >= 1 && ball.id <= 7;
  return ball.id >= 9 && ball.id <= 15;
}
