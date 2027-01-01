import {
  BALL_COLORS,
  BALL_RESTITUTION,
  CUSHION_RESTITUTION,
  ENGLISH_CUSHION_FACTOR,
  FOLLOW_DRAW_FACTOR,
  LINEAR_DAMPING,
  PHYSICS_SUBSTEPS,
  ROLLING_FRICTION,
  SPIN_DECAY_PER_SEC,
  STOP_SPEED_THRESHOLD,
} from './constants.ts';
import type { Ball, ShotEvent, ShotTelemetry, SpinInput, TableConfig } from './types.ts';

/** Rotates unit quaternion q by an incremental rotation around axis (ax, ay, az) by angle rad */
function rotateQuatByAxisAngle(
  q: [number, number, number, number],
  ax: number,
  ay: number,
  az: number,
  angle: number,
): void {
  if (Math.abs(angle) < 1e-7) return;
  const half = angle * 0.5;
  const s = Math.sin(half);
  const dw = Math.cos(half);
  const dx = ax * s;
  const dy = ay * s;
  const dz = az * s;

  // World-space pre-multiplication: q' = dq * q
  const [w, x, y, z] = q;
  const nw = dw * w - dx * x - dy * y - dz * z;
  const nx = dw * x + dx * w + dy * z - dz * y;
  const ny = dw * y - dx * z + dy * w + dz * x;
  const nz = dw * z + dx * y - dy * x + dz * w;

  const invLen = 1 / (Math.hypot(nw, nx, ny, nz) || 1);
  q[0] = nw * invLen;
  q[1] = nx * invLen;
  q[2] = ny * invLen;
  q[3] = nz * invLen;
}

function createInitialQuat(ballId: number): [number, number, number, number] {
  // Start with numbers readable facing up (+z), with subtle natural tilt per ball
  const angle = ballId === 0 ? 0 : (((ballId * 0.37) % 0.7) - 0.35);
  const half = angle * 0.5;
  return [Math.cos(half), 0, 0, Math.sin(half)];
}

/** Official-style randomized 8-ball rack: 8 centered, one solid & one stripe on rear corners */
function buildRandomizedRackOrder(): number[] {
  const solids = [1, 2, 3, 4, 5, 6, 7];
  const stripes = [9, 10, 11, 12, 13, 14, 15];
  const shuffle = <T,>(arr: T[]): T[] => {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  };
  shuffle(solids);
  shuffle(stripes);

  // Rear corners (indices 10 and 14) must be one solid and one stripe
  const cornerSolid = solids.pop()!;
  const cornerStripe = stripes.pop()!;
  const swapCorners = Math.random() < 0.5;
  const cornerA = swapCorners ? cornerStripe : cornerSolid;
  const cornerB = swapCorners ? cornerSolid : cornerStripe;

  const rest = shuffle([...solids, ...stripes]);
  const slots = new Array<number>(15);
  slots[4] = 8; // Center of row 2
  slots[10] = cornerA; // Rear top corner
  slots[14] = cornerB; // Rear bottom corner

  let k = 0;
  for (let i = 0; i < 15; i++) {
    if (slots[i] === undefined) {
      slots[i] = rest[k++];
    }
  }
  return slots;
}

/** Standard 8-ball triangle rack with the 8-ball in the center and mixed corners */
export function createRack(table: TableConfig): Ball[] {
  const balls: Ball[] = [];
  const r = table.ballRadius;

  // Cue ball
  balls.push({
    id: 0,
    x: table.headSpot.x,
    y: table.headSpot.y,
    vx: 0,
    vy: 0,
    spinX: 0,
    spinY: 0,
    radius: r,
    pocketed: false,
    pocketAnim: 0,
    color: BALL_COLORS[0],
    isStripe: false,
    quat: createInitialQuat(0),
  });

  const rackOrder = buildRandomizedRackOrder();

  // Slight gap prevents overlapping jitter at break while allowing tiny
  // realistic rack imperfections (chaos theory amplifies them on impact)
  const spacing = r * 2 + 0.55;
  const maxJitter = 0.24; // invisible (<0.25px), strictly non-overlapping (2 * 0.24 < 0.55)
  const rowStepX = spacing * Math.sqrt(3) * 0.5;
  let index = 0;

  for (let row = 0; row < 5; row++) {
    const ballsInRow = row + 1;
    const x = table.footSpot.x + row * rowStepX;
    const startY = table.footSpot.y - (row * spacing) * 0.5;
    for (let col = 0; col < ballsInRow; col++) {
      const id = rackOrder[index++];
      const jx = (Math.random() + Math.random() - 1) * maxJitter;
      const jy = (Math.random() + Math.random() - 1) * maxJitter;
      const y = startY + col * spacing;
      balls.push({
        id,
        x: x + jx,
        y: y + jy,
        vx: 0,
        vy: 0,
        spinX: 0,
        spinY: 0,
        radius: r,
        pocketed: false,
        pocketAnim: 0,
        color: BALL_COLORS[id],
        isStripe: id >= 9,
        quat: createInitialQuat(id),
      });
    }
  }

  return balls;
}

export function createEmptyTelemetry(): ShotTelemetry {
  return {
    firstContactBallId: null,
    pocketedBallIds: [],
    cushionContactAfterFirstHit: false,
    anyCushionHit: false,
    cueBallPocketed: false,
  };
}

export function applyCueShot(
  cueBall: Ball,
  dirX: number,
  dirY: number,
  speed: number,
  spin: SpinInput,
): ShotEvent {
  const len = Math.hypot(dirX, dirY) || 1;
  const nx = dirX / len;
  const ny = dirY / len;

  cueBall.vx = nx * speed;
  cueBall.vy = ny * speed;
  cueBall.spinX = spin.x;
  cueBall.spinY = spin.y;

  return {
    type: 'cue',
    intensity: Math.min(1, speed / 950),
    x: cueBall.x - nx * cueBall.radius,
    y: cueBall.y - ny * cueBall.radius,
    ballId: 0,
  };
}

export function areBallsMoving(balls: Ball[]): boolean {
  for (const b of balls) {
    if (b.pocketed) continue;
    if (Math.hypot(b.vx, b.vy) > STOP_SPEED_THRESHOLD) {
      return true;
    }
  }
  return false;
}

export function updatePocketAnimations(balls: Ball[], dt: number): void {
  for (const b of balls) {
    if (!b.pocketed || b.pocketAnim >= 1) continue;

    // Smooth ~0.48s drop into pocket interior with gravity curve + subtle back-wall bounce
    b.pocketAnim = Math.min(1, b.pocketAnim + dt * 2.1);
    const t = b.pocketAnim;

    if (b.pocketTarget && b.pocketStartPos) {
      const ev = b.pocketEntryVel ?? { x: 0, y: 0 };
      const tx = b.pocketTarget.x;
      const ty = b.pocketTarget.y;

      // Blend incoming momentum into a curved spiral/fall toward the deep hole center
      const speed = Math.hypot(ev.x, ev.y);
      const dirX = speed > 1 ? ev.x / speed : 0;
      const dirY = speed > 1 ? ev.y / speed : 0;
      const overshoot = Math.min(12, speed * 0.024);

      const ease = 1 - Math.pow(1 - t, 2.3);
      // Slight back-wall rebound around t = 0.52 -> 0.85
      const bounce = t > 0.35 ? Math.sin(Math.min(1, (t - 0.35) / 0.65) * Math.PI) * overshoot * (1 - t) * 1.4 : 0;
      const lipDrift = Math.sin(t * Math.PI) * overshoot * 0.35;

      b.x = b.pocketStartPos.x + (tx - b.pocketStartPos.x) * ease + dirX * (lipDrift - bounce * 0.35);
      b.y = b.pocketStartPos.y + (ty - b.pocketStartPos.y) * ease + dirY * (lipDrift - bounce * 0.35);

      // Keep tumbling visually down the hole
      const tumbleSpeed = 7.5 + Math.min(10, speed * 0.015);
      const ax = speed > 1 ? -dirY : 0;
      const ay = speed > 1 ? dirX : 1;
      rotateQuatByAxisAngle(b.quat, ax, ay, 0.35, tumbleSpeed * dt * (1 - t * 0.5));
    }
  }
}

/**
 * Steps the 2D physics simulation using sub-stepping to prevent tunneling
 * during high-speed break shots.
 */
export function stepPhysics(
  balls: Ball[],
  table: TableConfig,
  dt: number,
  telemetry: ShotTelemetry,
  breakChaos = false,
): ShotEvent[] {
  const events: ShotEvent[] = [];
  const subDt = dt / PHYSICS_SUBSTEPS;
  const dampPerSubstep = Math.pow(LINEAR_DAMPING, 1 / PHYSICS_SUBSTEPS);

  for (let step = 0; step < PHYSICS_SUBSTEPS; step++) {
    // 1. Integrate positions & apply felt friction
    for (const b of balls) {
      if (b.pocketed) continue;

      const speed = Math.hypot(b.vx, b.vy);
      if (speed > 0) {
        const moveX = b.vx * subDt;
        const moveY = b.vy * subDt;
        const moveDist = speed * subDt;
        b.x += moveX;
        b.y += moveY;

        // No-slip rolling rotation axis is perpendicular to velocity in XY plane: (-vy, vx, 0)
        // With right-hand screen coordinates (+x right, +y down, +z out of screen toward viewer):
        // rolling right (+x) rotates the top (+z) toward +x => axis (0, +1, 0).
        const ax = -b.vy / speed;
        const ay = b.vx / speed;
        const rollAngle = moveDist / b.radius;
        // Visually exaggerate follow/draw bite while spinY is active
        const extraSpinAngle = b.spinY * 9.5 * subDt;
        rotateQuatByAxisAngle(b.quat, ax, ay, 0, rollAngle + extraSpinAngle);

        // Side English spin around the vertical Z axis
        if (Math.abs(b.spinX) > 0.01) {
          rotateQuatByAxisAngle(b.quat, 0, 0, 1, b.spinX * 14 * subDt);
        }

        const decel = ROLLING_FRICTION * subDt;
        if (speed <= decel) {
          b.vx = 0;
          b.vy = 0;
        } else {
          const factor = ((speed - decel) / speed) * dampPerSubstep;
          b.vx *= factor;
          b.vy *= factor;
        }
      }

      // Spin decays gradually on the cloth
      const spinDecay = Math.max(0, 1 - SPIN_DECAY_PER_SEC * subDt);
      b.spinX *= spinDecay;
      b.spinY *= spinDecay;
    }

    // 2. Check pocket capture (must run before cushion bounce near pocket openings)
    for (const b of balls) {
      if (b.pocketed) continue;
      for (const p of table.pockets) {
        const dx = b.x - p.x;
        const dy = b.y - p.y;
        const captureR = p.radius;
        if (dx * dx + dy * dy <= captureR * captureR) {
          b.pocketed = true;
          b.pocketAnim = 0;
          b.pocketId = p.id;
          b.pocketTarget = { x: p.x, y: p.y };
          b.pocketStartPos = { x: b.x, y: b.y };
          b.pocketEntryVel = { x: b.vx, y: b.vy };
          const hitSpeed = Math.hypot(b.vx, b.vy);
          b.vx = 0;
          b.vy = 0;
          b.spinX = 0;
          b.spinY = 0;

          if (b.id === 0) {
            telemetry.cueBallPocketed = true;
          } else {
            telemetry.pocketedBallIds.push(b.id);
          }

          events.push({
            type: 'pocket',
            intensity: Math.min(1, Math.max(0.35, hitSpeed / 650)),
            x: p.x,
            y: p.y,
            ballId: b.id,
            pocketId: p.id,
          });
          break;
        }
      }
    }

    // 3. Exact cushion rail & angled pocket jaw collisions (segment + rounded knuckle physics)
    for (const b of balls) {
      if (b.pocketed) continue;
      const r = b.radius;
      let hitAny = false;
      let maxImpactSpeed = 0;
      let lastHitX = b.x;
      let lastHitY = b.y;

      for (const seg of table.cushions) {
        const abX = seg.bx - seg.ax;
        const abY = seg.by - seg.ay;
        const abLenSq = abX * abX + abY * abY;
        if (abLenSq < 1e-8) continue;

        const t = Math.max(
          0,
          Math.min(1, ((b.x - seg.ax) * abX + (b.y - seg.ay) * abY) / abLenSq),
        );
        const closestX = seg.ax + abX * t;
        const closestY = seg.ay + abY * t;
        const dx = b.x - closestX;
        const dy = b.y - closestY;
        const distSq = dx * dx + dy * dy;

        if (distSq >= r * r || distSq < 1e-9) continue;

        const dist = Math.sqrt(distSq);
        const nx = dx / dist;
        const ny = dy / dist;

        // Push ball cleanly out of the cushion/jaw surface
        const overlap = r - dist;
        b.x += nx * overlap;
        b.y += ny * overlap;

        // Only reflect if moving INTO the cushion
        const vn = b.vx * nx + b.vy * ny;
        if (vn >= 0) continue;

        const impactSpeed = -vn;
        const restitution = seg.kind === 'jaw' ? CUSHION_RESTITUTION * 0.94 : CUSHION_RESTITUTION;

        // Tangent vector along cushion face
        const tx = -ny;
        const ty = nx;
        const vt = b.vx * tx + b.vy * ty;

        // Apply horizontal English spin along the rail tangent
        const spinKick =
          seg.kind === 'rail'
            ? b.spinX * Math.max(55, impactSpeed) * ENGLISH_CUSHION_FACTOR
            : b.spinX * Math.max(30, impactSpeed) * ENGLISH_CUSHION_FACTOR * 0.45;
        b.spinX *= seg.kind === 'rail' ? 0.5 : 0.72;

        const newVn = impactSpeed * restitution;
        const newVt = vt + spinKick;
        b.vx = nx * newVn + tx * newVt;
        b.vy = ny * newVn + ty * newVt;

        hitAny = true;
        if (impactSpeed > maxImpactSpeed) {
          maxImpactSpeed = impactSpeed;
          lastHitX = closestX;
          lastHitY = closestY;
        }
      }

      // Hard safety boundary inside the wood rail frame so a ball can never escape the table
      const padBound = table.railWidth * 0.55;
      if (b.x < -padBound) {
        b.x = -padBound;
        if (b.vx < 0) b.vx = -b.vx * 0.5;
      } else if (b.x > table.playWidth + padBound) {
        b.x = table.playWidth + padBound;
        if (b.vx > 0) b.vx = -b.vx * 0.5;
      }
      if (b.y < -padBound) {
        b.y = -padBound;
        if (b.vy < 0) b.vy = -b.vy * 0.5;
      } else if (b.y > table.playHeight + padBound) {
        b.y = table.playHeight + padBound;
        if (b.vy > 0) b.vy = -b.vy * 0.5;
      }

      if (hitAny && maxImpactSpeed > 18) {
        telemetry.anyCushionHit = true;
        if (telemetry.firstContactBallId !== null) {
          telemetry.cushionContactAfterFirstHit = true;
        }
        events.push({
          type: 'cushion',
          intensity: Math.min(1, maxImpactSpeed / 700),
          x: lastHitX,
          y: lastHitY,
          ballId: b.id,
        });
      }
    }

    // 4. Ball-to-ball elastic collisions
    for (let i = 0; i < balls.length; i++) {
      const a = balls[i];
      if (a.pocketed) continue;

      for (let j = i + 1; j < balls.length; j++) {
        const b = balls[j];
        if (b.pocketed) continue;

        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const distSq = dx * dx + dy * dy;
        const minDist = a.radius + b.radius;

        if (distSq >= minDist * minDist || distSq < 1e-8) continue;

        const dist = Math.sqrt(distSq);
        const nx = dx / dist;
        const ny = dy / dist;

        // Separate overlap equally
        const overlap = (minDist - dist) * 0.5;
        a.x -= nx * overlap;
        a.y -= ny * overlap;
        b.x += nx * overlap;
        b.y += ny * overlap;

        // Relative velocity along collision normal
        const rvx = a.vx - b.vx;
        const rvy = a.vy - b.vy;
        const velAlongNormal = rvx * nx + rvy * ny;
        if (velAlongNormal <= 0) continue;

        // Track first object ball hit by cue ball
        if (telemetry.firstContactBallId === null) {
          if (a.id === 0) telemetry.firstContactBallId = b.id;
          else if (b.id === 0) telemetry.firstContactBallId = a.id;
        }

        // Save pre-impact speed of cue ball for follow/draw spin transfer
        const cueBall = a.id === 0 ? a : b.id === 0 ? b : null;
        const cuePreSpeed = cueBall ? Math.hypot(cueBall.vx, cueBall.vy) : 0;

        // Equal-mass elastic impulse (tiny contact-throw chaos on break only)
        let inx = nx;
        let iny = ny;
        let restitution = BALL_RESTITUTION;
        if (breakChaos && velAlongNormal > 120) {
          const throwAngle = (Math.random() - 0.5) * 0.085; // ±2.4° micro contact throw
          const tc = Math.cos(throwAngle);
          const ts = Math.sin(throwAngle);
          inx = nx * tc - ny * ts;
          iny = nx * ts + ny * tc;
          restitution = BALL_RESTITUTION * (0.97 + Math.random() * 0.05);
        }
        const impulse = ((1 + restitution) * 0.5) * velAlongNormal;
        a.vx -= impulse * inx;
        a.vy -= impulse * iny;
        b.vx += impulse * inx;
        b.vy += impulse * iny;

        // Apply follow/draw spin transfer on cue ball's first hit
        if (cueBall && Math.abs(cueBall.spinY) > 0.04 && cuePreSpeed > 30) {
          const hitNormalX = cueBall === a ? nx : -nx;
          const hitNormalY = cueBall === a ? ny : -ny;
          const followMag = cueBall.spinY * Math.min(cuePreSpeed, 620) * FOLLOW_DRAW_FACTOR;
          cueBall.vx += hitNormalX * followMag;
          cueBall.vy += hitNormalY * followMag;
          cueBall.spinY *= 0.2;
        }

        if (velAlongNormal > 16) {
          events.push({
            type: 'ball-ball',
            intensity: Math.min(1, velAlongNormal / 750),
            x: (a.x + b.x) * 0.5,
            y: (a.y + b.y) * 0.5,
            ballId: a.id,
            otherBallId: b.id,
          });
        }
      }
    }

    // 5. Post-collision cushion containment pass:
    // Guarantees ball-to-ball separation can NEVER shove a ball inside a cushion or jaw.
    for (const b of balls) {
      if (b.pocketed) continue;
      const r = b.radius;
      for (const seg of table.cushions) {
        const abX = seg.bx - seg.ax;
        const abY = seg.by - seg.ay;
        const abLenSq = abX * abX + abY * abY;
        if (abLenSq < 1e-8) continue;

        const t = Math.max(
          0,
          Math.min(1, ((b.x - seg.ax) * abX + (b.y - seg.ay) * abY) / abLenSq),
        );
        const closestX = seg.ax + abX * t;
        const closestY = seg.ay + abY * t;
        const dx = b.x - closestX;
        const dy = b.y - closestY;
        const distSq = dx * dx + dy * dy;

        if (distSq >= r * r || distSq < 1e-9) continue;

        const dist = Math.sqrt(distSq);
        const nx = dx / dist;
        const ny = dy / dist;
        const overlap = r - dist;
        b.x += nx * overlap;
        b.y += ny * overlap;

        const vn = b.vx * nx + b.vy * ny;
        if (vn < 0) {
          b.vx -= (1 + CUSHION_RESTITUTION * 0.85) * vn * nx;
          b.vy -= (1 + CUSHION_RESTITUTION * 0.85) * vn * ny;
        }
      }
    }
  }

  // Clamp tiny residual velocities to clean zero
  for (const b of balls) {
    if (b.pocketed) continue;
    if (Math.hypot(b.vx, b.vy) <= STOP_SPEED_THRESHOLD) {
      b.vx = 0;
      b.vy = 0;
    }
  }

  return events;
}
