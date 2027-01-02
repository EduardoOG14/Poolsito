import { SoundEngine } from '../audio/sound.ts';
import { chooseAIShot } from '../core/ai.ts';
import {
  FELT_THEMES,
  FIXED_DT,
  MAX_SHOT_SPEED,
  MIN_SHOT_SPEED,
  TABLE_CONFIG,
  TOURNAMENT_ROUND_LABELS,
} from '../core/constants.ts';
import {
  clamp,
  computeAimGuide,
  isPointInValidCueArea,
  normalize,
} from '../core/geometry.ts';
import {
  applyCueShot,
  areBallsMoving,
  createEmptyTelemetry,
  createRack,
  stepPhysics,
  updatePocketAnimations,
} from '../core/physics.ts';
import { evaluateTurn, getBallGroup, isOnEightBall } from '../core/rules.ts';
import type {
  AIDifficulty,
  Ball,
  GameMode,
  GamePhase,
  League,
  PlayerIndex,
  PlayerState,
  ShotTelemetry,
  SpinInput,
  Vec2,
} from '../core/types.ts';
import { PixiStage } from '../render/PixiStage.ts';
import { ProgressStore } from '../services/progress.ts';

export interface TurnBanner {
  seq: number;
  title: string;
  subtitle: string;
  variant: 'p0' | 'p1' | 'ai';
}

export interface GameSnapshot {
  phase: GamePhase;
  mode: GameMode;
  difficulty: AIDifficulty;
  localPlayerCount: 2 | 3 | 4;
  players: PlayerState[];
  currentTurn: PlayerIndex;
  balls: Ball[];
  power: number;
  spin: SpinInput;
  message: string;
  foul: boolean;
  winner: PlayerIndex | null;
  winReason: string | null;
  rewards: {
    coinsEarned: number;
    xpEarned: number;
    leveledUp: boolean;
    unlockedLeagueName?: string;
    unlockedTableName?: string;
    tournamentWon?: boolean;
    tournamentEliminated?: boolean;
    nextRound?: number;
  } | null;
  activeLeague: League | null;
  activeRound: number;
  muted: boolean;
  isBreakShot: boolean;
  turnBanner: TurnBanner | null;
  canResume: boolean;
}

export class PoolGameEngine {
  private canvas: HTMLCanvasElement;
  private stage: PixiStage;
  private progress: ProgressStore;
  private sound: SoundEngine;
  private onSnapshot: (snap: GameSnapshot) => void;
  private onPowerSync?: (power: number) => void;

  private phase: GamePhase = 'menu';
  private mode: GameMode = 'vs-ai';
  private localPlayerCount: 2 | 3 | 4 = 2;
  private difficulty: AIDifficulty = 'medium';
  private activeLeague: League | null = null;
  private activeRound = 0;
  private players: PlayerState[] = [
    { name: 'Jugador 1', group: null, isAI: false },
    { name: 'IA Media', group: null, isAI: true },
  ];
  private currentTurn: PlayerIndex = 0;
  private balls: Ball[] = createRack(TABLE_CONFIG);
  private aimDir: Vec2 = { x: 1, y: 0 };
  private power = 0;
  private spin: SpinInput = { x: 0, y: 0 };
  private isBreakShot = true;
  private restrictToKitchen = false;
  private ghostCuePos: Vec2 | null = null;
  private ghostCueValid = true;
  private telemetry: ShotTelemetry = createEmptyTelemetry();
  private message = '';
  private foul = false;
  private winner: PlayerIndex | null = null;
  private winReason: string | null = null;
  private rewards: GameSnapshot['rewards'] = null;

  private shotsTaken = 0;
  private ballsPocketedByP1 = 0;
  private pocketSequence = 0;
  private turnBannerSeq = 0;
  private turnBanner: TurnBanner | null = null;
  private hasActiveMatch = false;
  private suspendedPhase: Exclude<GamePhase, 'menu' | 'game-over'> | null = null;

  // Animation loop state
  private rafId: number | null = null;
  private lastFrameTime = 0;
  private accumulator = 0;
  private aiTimer: number | null = null;
  private practiceResetTimer: number | null = null;
  private destroyed = false;
  private resizeObserver: ResizeObserver | null = null;

  // Pointer & keyboard interaction state
  private activePointerId: number | null = null;
  private isChargingOnCanvas = false;
  private chargeStartClient: Vec2 = { x: 0, y: 0 };
  private isChargingWithKey = false;
  private keyChargeDir = 1;
  private heldNudge = 0;
  private uiPowerLock = false;
  private touchAimMode: 'none' | 'direct' | 'cue' = 'none';
  private touchRefAngle = 0;
  private touchStartAimAngle = 0;

  constructor(
    canvas: HTMLCanvasElement,
    progress: ProgressStore,
    onSnapshot: (snap: GameSnapshot) => void,
    onPowerSync?: (power: number) => void,
  ) {
    this.canvas = canvas;
    this.stage = new PixiStage(TABLE_CONFIG);
    this.progress = progress;
    this.sound = new SoundEngine();
    this.sound.setMuted(this.progress.getSettings().muted);
    this.onSnapshot = onSnapshot;
    this.onPowerSync = onPowerSync;

    this.bindEvents();
    this.emitSnapshot();

    void this.stage.init(canvas).then(() => {
      if (this.destroyed) return;
      this.stage.resize();
      this.startLoop();
    });

    if (typeof ResizeObserver !== 'undefined' && canvas.parentElement) {
      this.resizeObserver = new ResizeObserver(() => {
        this.stage.resize();
      });
      this.resizeObserver.observe(canvas.parentElement);
    }
  }

  public destroy(): void {
    this.destroyed = true;
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    if (this.aiTimer !== null) clearTimeout(this.aiTimer);
    if (this.practiceResetTimer !== null) clearTimeout(this.practiceResetTimer);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
    this.canvas.removeEventListener('contextmenu', this.handleContextMenu);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);
    this.stage.destroy();
  }

  public startMatch(
    mode: GameMode,
    difficulty: AIDifficulty,
    league: League | null = null,
    localCount: 2 | 3 | 4 = this.localPlayerCount,
  ): void {
    if (this.aiTimer !== null) {
      clearTimeout(this.aiTimer);
      this.aiTimer = null;
    }
    if (this.practiceResetTimer !== null) {
      clearTimeout(this.practiceResetTimer);
      this.practiceResetTimer = null;
    }

    this.mode = mode;
    if (mode === 'local') {
      this.localPlayerCount = localCount;
    }
    this.activeLeague = mode === 'vs-ai' ? league : null;
    this.activeRound = this.activeLeague
      ? this.progress.getLeagueRound(this.activeLeague.id)
      : 0;
    this.difficulty = this.activeLeague ? this.activeLeague.difficulty : difficulty;
    const pName = this.progress.getData().playerName;
    const aiLabel = this.activeLeague
      ? this.activeLeague.rivals[this.activeRound] ?? this.activeLeague.rivals[0]
      : difficulty === 'easy'
        ? 'IA Fácil'
        : difficulty === 'hard'
          ? 'IA Difícil'
          : 'IA Media';

    if (mode === 'vs-ai') {
      this.players = [
        { name: pName, group: null, isAI: false },
        { name: aiLabel, group: null, isAI: true },
      ];
    } else if (mode === 'local') {
      if (this.localPlayerCount === 3) {
        this.players = [
          { name: pName, group: null, isAI: false, score: 0 },
          { name: 'Jugador 2', group: null, isAI: false, score: 0 },
          { name: 'Jugador 3', group: null, isAI: false, score: 0 },
        ];
      } else if (this.localPlayerCount === 4) {
        this.players = [
          { name: pName, group: null, isAI: false, team: 0 },
          { name: 'Jugador 2', group: null, isAI: false, team: 1 },
          { name: 'Jugador 3', group: null, isAI: false, team: 0 },
          { name: 'Jugador 4', group: null, isAI: false, team: 1 },
        ];
      } else {
        this.players = [
          { name: pName, group: null, isAI: false },
          { name: 'Jugador 2', group: null, isAI: false },
        ];
      }
    } else {
      this.players = [
        { name: pName, group: null, isAI: false },
        { name: 'Práctica', group: null, isAI: false },
      ];
    }

    this.balls = createRack(TABLE_CONFIG);
    this.currentTurn = 0;
    this.aimDir = { x: 1, y: 0 };
    this.cancelCharge();
    this.spin = { x: 0, y: 0 };
    this.isBreakShot = true;
    this.restrictToKitchen = false;
    this.ghostCuePos = null;
    this.telemetry = createEmptyTelemetry();
    this.foul = false;
    this.winner = null;
    this.winReason = null;
    this.rewards = null;
    this.shotsTaken = 0;
    this.ballsPocketedByP1 = 0;
    this.pocketSequence = 0;
    this.hasActiveMatch = true;
    this.suspendedPhase = null;
    this.phase = 'aiming';
    this.message =
      mode === 'practice'
        ? 'Modo práctica: apunta y dispara libremente.'
        : `Saque inicial — Turno de ${this.players[0].name}`;

    if (mode === 'practice') {
      this.turnBanner = null;
    } else if (this.activeLeague) {
      const roundLabel = TOURNAMENT_ROUND_LABELS[this.activeRound] ?? 'Ronda';
      this.pushTurnBanner(
        0,
        `${roundLabel} (${this.activeRound + 1}/3) · ${this.activeLeague.name}`,
      );
    } else {
      this.pushTurnBanner(0, 'Saque inicial');
    }

    this.sound.unlock();
    this.emitSnapshot();
    requestAnimationFrame(() => {
      if (!this.destroyed) this.stage.resize();
    });
  }

  public returnToMenu(): void {
    if (this.aiTimer !== null) {
      clearTimeout(this.aiTimer);
      this.aiTimer = null;
    }
    if (this.practiceResetTimer !== null) {
      clearTimeout(this.practiceResetTimer);
      this.practiceResetTimer = null;
    }
    if (this.phase !== 'menu' && this.phase !== 'game-over') {
      this.hasActiveMatch = true;
      this.suspendedPhase = this.phase;
    }
    this.phase = 'menu';
    this.turnBanner = null;
    this.cancelCharge();
    this.emitSnapshot();
  }

  public resumeMatch(): void {
    if (!this.hasActiveMatch || this.phase !== 'menu') return;
    const targetPhase = this.suspendedPhase ?? 'aiming';
    this.suspendedPhase = null;
    this.phase = targetPhase;
    this.cancelCharge();

    if (targetPhase === 'ai-thinking') {
      this.aiTimer = window.setTimeout(() => {
        this.executeAITurn();
      }, 650);
    }

    this.sound.unlock();
    this.emitSnapshot();
    requestAnimationFrame(() => {
      if (!this.destroyed) this.stage.resize();
    });
  }

  public setSpin(spin: SpinInput): void {
    const mag = Math.hypot(spin.x, spin.y);
    if (mag > 1) {
      this.spin = { x: spin.x / mag, y: spin.y / mag };
    } else {
      this.spin = { x: clamp(spin.x, -1, 1), y: clamp(spin.y, -1, 1) };
    }
    this.emitSnapshot();
  }

  public setPowerPreview(value: number): void {
    if (this.phase !== 'aiming') return;
    this.power = clamp(value, 0, 1);
  }

  public setUiPowerLock(locked: boolean): void {
    this.uiPowerLock = locked;
  }

  public cancelCharge(): void {
    this.isChargingOnCanvas = false;
    this.isChargingWithKey = false;
    this.touchAimMode = 'none';
    this.activePointerId = null;
    this.power = 0;
  }

  public fireShot(powerRatio: number): void {
    if (this.phase !== 'aiming') return;
    const clamped = clamp(powerRatio, 0, 1);
    if (clamped < 0.04) {
      this.power = 0;
      return;
    }

    const cueBall = this.balls.find((b) => b.id === 0);
    if (!cueBall || cueBall.pocketed) return;

    const baseSpeed =
      MIN_SHOT_SPEED + (MAX_SHOT_SPEED - MIN_SHOT_SPEED) * clamped;
    let dirX = this.aimDir.x;
    let dirY = this.aimDir.y;
    let speed = baseSpeed;
    let shotSpin: SpinInput = { x: this.spin.x, y: this.spin.y };

    // On the break shot only, apply microscopic real-world strike imperfections
    // so identical full-power breaks never produce the exact same rack scatter.
    if (this.isBreakShot) {
      const triRand = () => Math.random() + Math.random() - 1; // bell-shaped in [-1, 1]
      const angleJitter = triRand() * 0.024; // ±1.37°
      const c = Math.cos(angleJitter);
      const s = Math.sin(angleJitter);
      dirX = this.aimDir.x * c - this.aimDir.y * s;
      dirY = this.aimDir.x * s + this.aimDir.y * c;
      speed = clamp(
        baseSpeed * (1 + triRand() * 0.045),
        MIN_SHOT_SPEED,
        MAX_SHOT_SPEED * 1.045,
      );
      shotSpin = {
        x: clamp(shotSpin.x + triRand() * 0.08, -1, 1),
        y: clamp(shotSpin.y + triRand() * 0.08, -1, 1),
      };
    }

    this.telemetry = createEmptyTelemetry();
    const ev = applyCueShot(cueBall, dirX, dirY, speed, shotSpin);
    this.sound.playEvents([ev]);
    this.stage.handleShotEvents([ev], this.balls);
    this.stage.triggerShotFollowThrough(
      cueBall.x,
      cueBall.y,
      this.aimDir,
      clamped,
    );
    this.vibrate(Math.round(12 + clamped * 28));

    if (this.currentTurn === 0) {
      this.shotsTaken += 1;
    }

    this.power = 0;
    this.spin = { x: 0, y: 0 };
    this.phase = 'simulating';
    this.emitSnapshot();
  }

  public nudgeAim(deltaRadians: number): void {
    if (this.phase !== 'aiming') return;
    const a = Math.atan2(this.aimDir.y, this.aimDir.x) + deltaRadians;
    this.aimDir = { x: Math.cos(a), y: Math.sin(a) };
  }

  public toggleMute(): boolean {
    const next = !this.sound.isMuted();
    this.sound.setMuted(next);
    this.progress.updateSettings({ muted: next });
    this.emitSnapshot();
    return next;
  }

  public syncSettings(): void {
    this.sound.setMuted(this.progress.getSettings().muted);
    this.emitSnapshot();
  }

  public rerackPractice(): void {
    if (this.mode !== 'practice') return;
    this.startMatch('practice', this.difficulty);
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    this.canvas.addEventListener('pointerdown', this.handlePointerDown);
    this.canvas.addEventListener('contextmenu', this.handleContextMenu);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);
  }

  private handleContextMenu = (ev: MouseEvent): void => {
    ev.preventDefault();
    if (this.isChargingOnCanvas || this.isChargingWithKey) {
      this.cancelCharge();
    }
  };

  private handleKeyDown = (ev: KeyboardEvent): void => {
    if (this.phase !== 'aiming') return;
    if (ev.code === 'Escape') {
      this.cancelCharge();
      return;
    }
    if (ev.code === 'Space' && !ev.repeat) {
      ev.preventDefault();
      this.sound.unlock();
      if (!this.isChargingWithKey) {
        this.isChargingWithKey = true;
        this.keyChargeDir = 1;
        this.power = 0;
      }
      return;
    }
    if (ev.code === 'ArrowLeft' || ev.code === 'KeyA') {
      ev.preventDefault();
      this.heldNudge = ev.shiftKey ? -0.18 : -0.7;
    } else if (ev.code === 'ArrowRight' || ev.code === 'KeyD') {
      ev.preventDefault();
      this.heldNudge = ev.shiftKey ? 0.18 : 0.7;
    }
  };

  private handleKeyUp = (ev: KeyboardEvent): void => {
    if (ev.code === 'Space' && this.isChargingWithKey) {
      ev.preventDefault();
      const shootPower = this.power;
      this.isChargingWithKey = false;
      this.fireShot(shootPower);
      return;
    }
    if (
      ev.code === 'ArrowLeft' ||
      ev.code === 'KeyA' ||
      ev.code === 'ArrowRight' ||
      ev.code === 'KeyD'
    ) {
      this.heldNudge = 0;
    }
  };

  private handleResize = (): void => {
    this.resize();
  };

  private resize(): void {
    this.stage.resize();
  }

  private screenToTable(clientX: number, clientY: number): Vec2 {
    const rect = this.canvas.getBoundingClientRect();
    const localX = clientX - rect.left;
    const localY = clientY - rect.top;
    return {
      x: (localX - this.stage.view.offsetX) / this.stage.view.scale,
      y: (localY - this.stage.view.offsetY) / this.stage.view.scale,
    };
  }

  private handlePointerDown = (ev: PointerEvent): void => {
    this.sound.unlock();
    if (this.phase !== 'aiming' && this.phase !== 'ball-in-hand') return;

    // Right-click cancels a shot in progress
    if (ev.pointerType === 'mouse' && ev.button === 2) {
      this.cancelCharge();
      return;
    }
    if (this.activePointerId !== null) return;

    this.activePointerId = ev.pointerId;
    const p = this.screenToTable(ev.clientX, ev.clientY);

    if (this.phase === 'ball-in-hand') {
      this.updateBallInHandPreview(p);
      return;
    }

    // Desktop mouse: click-and-hold LOCKS aim and pulls back to charge power
    if (ev.pointerType === 'mouse' && ev.button === 0) {
      this.aimToward(p);
      this.isChargingOnCanvas = true;
      this.chargeStartClient = { x: ev.clientX, y: ev.clientY };
      this.power = 0;
      return;
    }

    // Touch: detect if the finger landed along the cue stick behind the cue ball
    const cueBall = this.balls.find((b) => b.id === 0);
    if (cueBall && !cueBall.pocketed) {
      const vx = p.x - cueBall.x;
      const vy = p.y - cueBall.y;
      const dist = Math.hypot(vx, vy);
      const proj = vx * this.aimDir.x + vy * this.aimDir.y;
      const perp = Math.abs(vx * -this.aimDir.y + vy * this.aimDir.x);

      // Grabbing near the cue stick pivots it smoothly WITHOUT flipping aim 180°
      if (proj < -4 && perp < 60 && dist <= 440) {
        this.touchAimMode = 'cue';
        this.touchRefAngle = Math.atan2(cueBall.y - p.y, cueBall.x - p.x);
        this.touchStartAimAngle = Math.atan2(this.aimDir.y, this.aimDir.x);
        return;
      }
    }

    this.touchAimMode = 'direct';
    this.aimToward(p);
  };

  private handlePointerMove = (ev: PointerEvent): void => {
    if (this.phase !== 'aiming' && this.phase !== 'ball-in-hand') return;
    if (this.activePointerId !== null && ev.pointerId !== this.activePointerId) {
      return;
    }

    if (this.phase === 'ball-in-hand') {
      const p = this.screenToTable(ev.clientX, ev.clientY);
      this.updateBallInHandPreview(p);
      return;
    }

    // If charging by dragging backward on canvas, keep aim LOCKED and update power
    if (this.isChargingOnCanvas && ev.pointerId === this.activePointerId) {
      const dx = this.chargeStartClient.x - ev.clientX;
      const dy = this.chargeStartClient.y - ev.clientY;
      // Pull opposite to the locked aim direction increases power
      const pullDist = dx * this.aimDir.x + dy * this.aimDir.y;
      const maxPullPx = 190;
      this.power = clamp(pullDist / maxPullPx, 0, 1);
      return;
    }

    // Do not disturb aim while charging with Space or dragging the sidebar power bar
    if (this.isChargingWithKey || this.uiPowerLock) {
      return;
    }

    // Desktop hover aiming: ONLY when pointer is directly over the canvas
    if (ev.pointerType === 'mouse') {
      if (ev.target !== this.canvas) return;
      const p = this.screenToTable(ev.clientX, ev.clientY);
      this.aimToward(p);
      return;
    }

    // Touch drag on canvas aims smoothly (pivoting cue without flipping if grabbed on cue)
    if (this.activePointerId === ev.pointerId) {
      const p = this.screenToTable(ev.clientX, ev.clientY);
      if (this.touchAimMode === 'cue') {
        const cueBall = this.balls.find((b) => b.id === 0);
        if (cueBall && !cueBall.pocketed) {
          const dx = cueBall.x - p.x;
          const dy = cueBall.y - p.y;
          if (Math.hypot(dx, dy) >= 10) {
            const curAngle = Math.atan2(dy, dx);
            let delta = curAngle - this.touchRefAngle;
            while (delta > Math.PI) delta -= Math.PI * 2;
            while (delta < -Math.PI) delta += Math.PI * 2;
            const nextAngle = this.touchStartAimAngle + delta;
            this.aimDir = { x: Math.cos(nextAngle), y: Math.sin(nextAngle) };
          }
        }
        return;
      }
      this.aimToward(p);
    }
  };

  private handlePointerUp = (ev: PointerEvent): void => {
    if (this.activePointerId !== ev.pointerId) return;
    this.activePointerId = null;
    this.touchAimMode = 'none';

    if (this.isChargingOnCanvas) {
      const shootPower = this.power;
      this.isChargingOnCanvas = false;
      if (shootPower >= 0.04) {
        this.fireShot(shootPower);
      } else {
        this.power = 0;
      }
      return;
    }

    if (this.phase === 'ball-in-hand') {
      const p = this.screenToTable(ev.clientX, ev.clientY);
      this.updateBallInHandPreview(p);
      if (this.ghostCuePos && this.ghostCueValid) {
        const cueBall = this.balls.find((b) => b.id === 0);
        if (cueBall) {
          cueBall.x = this.ghostCuePos.x;
          cueBall.y = this.ghostCuePos.y;
          cueBall.vx = 0;
          cueBall.vy = 0;
          cueBall.pocketed = false;
          cueBall.pocketAnim = 0;
        }
        this.restrictToKitchen = false;
        this.ghostCuePos = null;
        this.phase = 'aiming';
        this.message = `Blanca colocada — Turno de ${this.players[this.currentTurn].name}`;
        this.emitSnapshot();
      }
    }
  };

  private aimToward(tablePos: Vec2): void {
    const cueBall = this.balls.find((b) => b.id === 0);
    if (!cueBall || cueBall.pocketed) return;
    const dx = tablePos.x - cueBall.x;
    const dy = tablePos.y - cueBall.y;
    if (Math.hypot(dx, dy) < 6) return;
    this.aimDir = normalize(dx, dy);
  }

  private updateBallInHandPreview(p: Vec2): void {
    const r = TABLE_CONFIG.ballRadius;
    const maxX = this.restrictToKitchen
      ? TABLE_CONFIG.headStringX - r
      : TABLE_CONFIG.playWidth - r;
    const clampedX = clamp(p.x, r, maxX);
    const clampedY = clamp(p.y, r, TABLE_CONFIG.playHeight - r);
    this.ghostCuePos = { x: clampedX, y: clampedY };
    this.ghostCueValid = isPointInValidCueArea(
      clampedX,
      clampedY,
      this.balls,
      TABLE_CONFIG,
      this.restrictToKitchen,
    );
  }

  private startLoop(): void {
    this.lastFrameTime = performance.now();
    const tick = (now: number) => {
      const elapsed = Math.min(0.05, (now - this.lastFrameTime) / 1000);
      this.lastFrameTime = now;

      this.update(elapsed);
      this.render(elapsed);
      if (this.onPowerSync && !this.uiPowerLock) {
        this.onPowerSync(this.power);
      }

      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private update(dt: number): void {
    updatePocketAnimations(this.balls, dt);

    if (this.phase === 'aiming') {
      if (this.heldNudge !== 0 && !this.isChargingOnCanvas) {
        this.nudgeAim(this.heldNudge * dt);
      }
      if (this.isChargingWithKey) {
        this.power += this.keyChargeDir * dt * 1.15;
        if (this.power >= 1) {
          this.power = 1;
          this.keyChargeDir = -1;
        } else if (this.power <= 0.05) {
          this.power = 0.05;
          this.keyChargeDir = 1;
        }
      }
    }

    if (this.phase === 'simulating') {
      this.accumulator += dt;
      while (this.accumulator >= FIXED_DT) {
        const events = stepPhysics(
          this.balls,
          TABLE_CONFIG,
          FIXED_DT,
          this.telemetry,
          this.isBreakShot,
        );
        if (events.length > 0) {
          for (const ev of events) {
            if (ev.type === 'pocket' && ev.ballId !== undefined && ev.ballId !== 0) {
              const pocketedBall = this.balls.find((b) => b.id === ev.ballId);
              if (pocketedBall) {
                if (pocketedBall.pocketedBy === undefined) {
                  pocketedBall.pocketedBy = this.currentTurn;
                }
                if (pocketedBall.pocketOrder === undefined) {
                  this.pocketSequence += 1;
                  pocketedBall.pocketOrder = this.pocketSequence;
                }
              }
            }
          }
          this.sound.playEvents(events);
          this.stage.handleShotEvents(events, this.balls);
        }
        this.accumulator -= FIXED_DT;
      }

      if (!areBallsMoving(this.balls) && this.practiceResetTimer === null) {
        this.accumulator = 0;
        this.finishTurn();
      }
    }
  }

  private finishTurn(): void {
    const outcome = evaluateTurn(
      this.mode,
      this.currentTurn,
      this.players,
      this.balls,
      this.telemetry,
      this.isBreakShot,
    );

    if (this.currentTurn === 0 && !outcome.foul) {
      this.ballsPocketedByP1 += this.telemetry.pocketedBallIds.filter(
        (id) => id !== 8,
      ).length;
    }

    // 3-player points mode scoring
    if (this.mode === 'local' && this.players.length === 3 && !outcome.foul) {
      const shooter = this.players[this.currentTurn];
      const objCount = this.telemetry.pocketedBallIds.filter((id) => id !== 8).length;
      const eightBonus = this.telemetry.pocketedBallIds.includes(8) && outcome.winner !== null ? 3 : 0;
      shooter.score = (shooter.score ?? 0) + objCount + eightBonus;
    }

    // Early 8-ball respot in 3-player free-for-all mode
    if (outcome.respotEight) {
      this.respotEightBall();
    }

    if (outcome.assignedGroup) {
      const { player, group } = outcome.assignedGroup;
      const oppGroup = group === 'solid' ? 'stripe' : 'solid';
      if (this.players.length === 4) {
        const myTeam = this.players[player].team ?? ((player % 2) as 0 | 1);
        for (const p of this.players) {
          p.group = p.team === myTeam ? group : oppGroup;
        }
      } else {
        const other = player === 0 ? 1 : 0;
        this.players[player].group = group;
        this.players[other].group = oppGroup;
      }
    }

    if (this.isBreakShot) {
      this.isBreakShot = false;
    }

    this.foul = outcome.foul;
    this.message = outcome.message;

    if (outcome.foul) {
      this.sound.playFoul();
      this.vibrate(45);
    }

    // Practice mode: when all object balls are cleared, wait 1s and auto-rerack cleanly
    if (
      this.mode === 'practice' &&
      this.balls.every((b) => b.id === 0 || b.pocketed)
    ) {
      this.sound.playWin();
      if (this.ballsPocketedByP1 > 0) {
        this.progress.recordMatch(
          'practice',
          0,
          'Mesa despejada',
          this.shotsTaken,
          this.ballsPocketedByP1,
        );
        this.ballsPocketedByP1 = 0;
      }
      this.message = '¡Mesa despejada! Reiniciando en 1s…';
      this.foul = false;
      this.emitSnapshot();
      this.practiceResetTimer = window.setTimeout(() => {
        this.practiceResetTimer = null;
        if (!this.destroyed && this.mode === 'practice' && this.phase !== 'menu') {
          this.startMatch('practice', this.difficulty);
        }
      }, 1000);
      return;
    }

    // Match ended
    if (outcome.winner !== null) {
      this.winner = outcome.winner;
      this.winReason = outcome.winReason;
      this.hasActiveMatch = false;
      this.suspendedPhase = null;
      this.phase = 'game-over';
      this.sound.playWin();
      const recordedWinner: PlayerIndex =
        this.mode === 'local' && this.players.length === 4
          ? ((outcome.winner % 2) as PlayerIndex)
          : outcome.winner;
      this.rewards = this.progress.recordMatch(
        this.mode,
        recordedWinner,
        outcome.winReason ?? '',
        this.shotsTaken,
        this.ballsPocketedByP1,
        this.mode === 'vs-ai' ? this.difficulty : undefined,
        this.activeLeague,
      );
      this.emitSnapshot();
      return;
    }

    const prevTurn = this.currentTurn;
    this.currentTurn = outcome.nextTurn;

    if (this.mode !== 'practice' && this.currentTurn !== prevTurn) {
      const nextP = this.players[this.currentTurn];
      const subtitle = outcome.ballInHand
        ? 'Bola en mano'
        : this.players.length === 3
          ? `Libre · ${nextP.score ?? 0} pts`
          : this.players.length === 4
            ? `Equipo ${(nextP.team ?? (this.currentTurn % 2)) + 1}`
            : nextP.group === 'solid'
              ? 'Lisas (1–7)'
              : nextP.group === 'stripe'
                ? 'Rayadas (9–15)'
                : 'Mesa abierta';
      this.pushTurnBanner(this.currentTurn, subtitle);
    }

    // Respot cue ball if scratched
    if (this.telemetry.cueBallPocketed) {
      const cueBall = this.balls.find((b) => b.id === 0);
      if (cueBall) {
        cueBall.pocketed = false;
        cueBall.pocketAnim = 0;
        cueBall.vx = 0;
        cueBall.vy = 0;
        cueBall.x = TABLE_CONFIG.headSpot.x;
        cueBall.y = TABLE_CONFIG.headSpot.y;
      }
    }

    const nextPlayer = this.players[this.currentTurn];
    if (nextPlayer.isAI) {
      this.phase = 'ai-thinking';
      if (outcome.ballInHand) {
        this.placeCueBallForAI();
      }
      this.emitSnapshot();
      this.aiTimer = window.setTimeout(() => {
        this.executeAITurn();
      }, 820);
      return;
    }

    if (outcome.ballInHand) {
      this.restrictToKitchen = false;
      this.ghostCuePos = {
        x: TABLE_CONFIG.headSpot.x,
        y: TABLE_CONFIG.headSpot.y,
      };
      this.ghostCueValid = isPointInValidCueArea(
        this.ghostCuePos.x,
        this.ghostCuePos.y,
        this.balls,
        TABLE_CONFIG,
        false,
      );
      this.phase = 'ball-in-hand';
    } else {
      this.ghostCuePos = null;
      this.phase = 'aiming';
    }

    this.emitSnapshot();
  }

  private respotEightBall(): void {
    const eight = this.balls.find((b) => b.id === 8);
    if (!eight) return;
    const candidates: Vec2[] = [
      { x: TABLE_CONFIG.footSpot.x, y: TABLE_CONFIG.footSpot.y },
      { x: TABLE_CONFIG.playWidth * 0.5, y: TABLE_CONFIG.playHeight * 0.5 },
      { x: TABLE_CONFIG.footSpot.x - 32, y: TABLE_CONFIG.footSpot.y },
      { x: TABLE_CONFIG.footSpot.x + 32, y: TABLE_CONFIG.footSpot.y },
      { x: TABLE_CONFIG.footSpot.x, y: TABLE_CONFIG.footSpot.y - 36 },
      { x: TABLE_CONFIG.footSpot.x, y: TABLE_CONFIG.footSpot.y + 36 },
    ];
    for (const c of candidates) {
      const clear = this.balls.every(
        (b) =>
          b.id === 8 ||
          b.pocketed ||
          Math.hypot(b.x - c.x, b.y - c.y) >= b.radius * 2.1,
      );
      if (clear) {
        eight.x = c.x;
        eight.y = c.y;
        eight.vx = 0;
        eight.vy = 0;
        eight.pocketed = false;
        eight.pocketAnim = 0;
        eight.pocketedBy = undefined;
        eight.pocketOrder = undefined;
        return;
      }
    }
    eight.x = TABLE_CONFIG.footSpot.x;
    eight.y = TABLE_CONFIG.footSpot.y;
    eight.vx = 0;
    eight.vy = 0;
    eight.pocketed = false;
    eight.pocketAnim = 0;
    eight.pocketedBy = undefined;
    eight.pocketOrder = undefined;
  }

  private placeCueBallForAI(): void {
    const cueBall = this.balls.find((b) => b.id === 0);
    if (!cueBall) return;
    const candidates: Vec2[] = [
      { x: TABLE_CONFIG.headSpot.x, y: TABLE_CONFIG.headSpot.y },
      { x: TABLE_CONFIG.playWidth * 0.35, y: TABLE_CONFIG.playHeight * 0.32 },
      { x: TABLE_CONFIG.playWidth * 0.35, y: TABLE_CONFIG.playHeight * 0.68 },
      { x: TABLE_CONFIG.playWidth * 0.5, y: TABLE_CONFIG.playHeight * 0.5 },
    ];
    for (const c of candidates) {
      if (isPointInValidCueArea(c.x, c.y, this.balls, TABLE_CONFIG, false)) {
        cueBall.x = c.x;
        cueBall.y = c.y;
        cueBall.pocketed = false;
        cueBall.pocketAnim = 0;
        return;
      }
    }
  }

  private executeAITurn(): void {
    if (this.phase !== 'ai-thinking') return;
    const aiPlayer = this.players[this.currentTurn];
    // Scale AI precision subtly upward across the 3 tournament rounds (Cuartos < Semifinal < Final)
    const roundSkill = this.activeLeague
      ? clamp(this.activeLeague.aiSkill + (this.activeRound - 1) * 0.035, 0.05, 0.99)
      : undefined;
    const decision = chooseAIShot(
      this.balls,
      TABLE_CONFIG,
      aiPlayer.group,
      this.difficulty,
      this.isBreakShot,
      roundSkill,
    );

    const cueBall = this.balls.find((b) => b.id === 0);
    if (!cueBall || cueBall.pocketed) {
      this.phase = 'aiming';
      this.emitSnapshot();
      return;
    }

    this.aimDir = decision.dir;
    this.telemetry = createEmptyTelemetry();
    const ev = applyCueShot(
      cueBall,
      decision.dir.x,
      decision.dir.y,
      decision.speed,
      decision.spin,
    );
    this.sound.playEvents([ev]);
    this.stage.handleShotEvents([ev], this.balls);
    this.stage.triggerShotFollowThrough(
      cueBall.x,
      cueBall.y,
      decision.dir,
      clamp((decision.speed - MIN_SHOT_SPEED) / (MAX_SHOT_SPEED - MIN_SHOT_SPEED), 0, 1),
    );
    this.phase = 'simulating';
    this.emitSnapshot();
  }

  private render(dt: number): void {
    const cueBall = this.balls.find((b) => b.id === 0);
    const activePlayer = this.players[this.currentTurn];
    const highlightedGroup: 'solid' | 'stripe' | 'eight' | null =
      this.phase === 'aiming' && this.mode !== 'practice'
        ? isOnEightBall(this.balls, activePlayer.group)
          ? 'eight'
          : activePlayer.group
        : null;

    const aimGuide =
      this.phase === 'aiming' && cueBall && !cueBall.pocketed
        ? computeAimGuide(
            cueBall,
            this.aimDir.x,
            this.aimDir.y,
            this.balls,
            TABLE_CONFIG,
          )
        : null;

    // In League tournaments, always play on that league's unique thematic table!
    // In Home menu, Local 2P, and Practice, render the player's equipped table.
    const activeTheme =
      this.phase !== 'menu' && this.mode === 'vs-ai' && this.activeLeague
        ? FELT_THEMES.find((t) => t.id === this.activeLeague!.themeId) ??
          this.progress.getSelectedTheme()
        : this.progress.getSelectedTheme();

    this.stage.render({
      dt,
      table: TABLE_CONFIG,
      balls: this.balls,
      players: this.players,
      isPractice: this.mode === 'practice',
      theme: activeTheme,
      cueSkin: this.progress.getSelectedCue(),
      ballSkin: this.progress.getSelectedBallSkin(),
      aimGuideMode: this.progress.getSettings().aimGuideMode,
      aimDir: this.aimDir,
      aimGuide,
      power: this.power,
      showCue: this.phase === 'aiming',
      showGuide: this.phase === 'aiming',
      ballInHand: this.phase === 'ball-in-hand',
      restrictToKitchen: this.restrictToKitchen,
      ghostCuePos: this.ghostCuePos,
      ghostCueValid: this.ghostCueValid,
      highlightedGroup,
    });
  }

  private vibrate(ms: number): void {
    if (!this.progress.getSettings().haptics) return;
    try {
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        navigator.vibrate(ms);
      }
    } catch {
      // Ignore unsupported devices
    }
  }

  private pushTurnBanner(playerIdx: PlayerIndex, subtitle: string): void {
    const p = this.players[playerIdx];
    this.turnBannerSeq += 1;
    this.turnBanner = {
      seq: this.turnBannerSeq,
      title: `Turno de ${p.name}`,
      subtitle,
      variant: p.isAI ? 'ai' : playerIdx % 2 === 0 ? 'p0' : 'p1',
    };
  }

  private emitSnapshot(): void {
    this.onSnapshot({
      phase: this.phase,
      mode: this.mode,
      difficulty: this.difficulty,
      localPlayerCount: this.localPlayerCount,
      players: this.players.map((p) => ({ ...p })),
      currentTurn: this.currentTurn,
      balls: this.balls,
      power: this.power,
      spin: { ...this.spin },
      message: this.message,
      foul: this.foul,
      winner: this.winner,
      winReason: this.winReason,
      rewards: this.rewards,
      muted: this.sound.isMuted(),
      isBreakShot: this.isBreakShot,
      turnBanner: this.turnBanner,
      canResume: this.hasActiveMatch,
      activeLeague: this.activeLeague,
      activeRound: this.activeRound,
    });
  }
}

export { getBallGroup };
