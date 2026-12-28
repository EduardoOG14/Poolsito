import { MAX_SHOT_SPEED, MIN_SHOT_SPEED } from './constants.ts';
import { clamp, distSq, dot, normalize } from './geometry.ts';
import { getBallGroup, isOnEightBall } from './rules.ts';
import type { AIDifficulty, Ball, BallGroup, TableConfig, Vec2 } from './types.ts';

export interface AIShotDecision {
  dir: Vec2;
  speed: number;
  spin: Vec2;
}

/**
 * Checks whether a straight line segment from A to B is unobstructed by other balls.
 */
function isPathClear(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  balls: Ball[],
  ignoreIds: number[],
  clearanceRadius: number,
): boolean {
  const abX = bx - ax;
  const abY = by - ay;
  const lenSq = abX * abX + abY * abY;
  if (lenSq < 1e-6) return true;

  for (const ball of balls) {
    if (ball.pocketed || ignoreIds.includes(ball.id)) continue;
    const t = clamp(dot(ball.x - ax, ball.y - ay, abX, abY) / lenSq, 0, 1);
    const closestX = ax + abX * t;
    const closestY = ay + abY * t;
    if (distSq(ball.x, ball.y, closestX, closestY) < clearanceRadius * clearanceRadius) {
      return false;
    }
  }
  return true;
}

/**
 * Chooses a shot for the AI by scoring all legal (targetBall, pocket) pairs
 * using ghost-ball alignment, cut angle, path clearance, and distance.
 */
export function chooseAIShot(
  balls: Ball[],
  table: TableConfig,
  aiGroup: BallGroup | null,
  difficulty: AIDifficulty,
  isBreakShot: boolean,
  skillOverride?: number,
): AIShotDecision {
  const cueBall = balls.find((b) => b.id === 0);
  if (!cueBall || cueBall.pocketed) {
    return { dir: { x: 1, y: 0 }, speed: MAX_SHOT_SPEED * 0.65, spin: { x: 0, y: 0 } };
  }

  // Smooth continuous skill 0..1 (falls back to coarse easy/medium/hard when not in a league)
  const skill = clamp(
    skillOverride ??
      (difficulty === 'easy' ? 0.2 : difficulty === 'medium' ? 0.55 : 0.9),
    0,
    1,
  );

  // Opening break shot
  if (isBreakShot) {
    const jitter = 0.11 * (1 - skill) + 0.01;
    const angle = (Math.random() - 0.5) * jitter;
    return {
      dir: { x: Math.cos(angle), y: Math.sin(angle) },
      speed: MAX_SHOT_SPEED * (0.76 + skill * 0.14 + Math.random() * 0.1),
      spin: { x: 0, y: 0.12 + skill * 0.1 },
    };
  }

  // Determine legal target balls
  const onEight = isOnEightBall(balls, aiGroup);
  const targets = balls.filter((b) => {
    if (b.id === 0 || b.pocketed) return false;
    if (onEight) return b.id === 8;
    if (aiGroup === null) return b.id !== 8;
    return getBallGroup(b.id) === aiGroup;
  });

  if (targets.length === 0) {
    return { dir: { x: 1, y: 0 }, speed: MAX_SHOT_SPEED * 0.5, spin: { x: 0, y: 0 } };
  }

  const r = table.ballRadius;
  let bestScore = Number.NEGATIVE_INFINITY;
  let bestDir: Vec2 = { x: 1, y: 0 };
  let bestSpeed = MAX_SHOT_SPEED * 0.6;

  for (const target of targets) {
    for (const pocket of table.pockets) {
      const toPocket = normalize(pocket.x - target.x, pocket.y - target.y);
      const ghostX = target.x - toPocket.x * (r * 2);
      const ghostY = target.y - toPocket.y * (r * 2);

      // Skip ghost balls outside table bounds
      if (
        ghostX < r * 0.6 ||
        ghostX > table.playWidth - r * 0.6 ||
        ghostY < r * 0.6 ||
        ghostY > table.playHeight - r * 0.6
      ) {
        continue;
      }

      const cueToGhost = normalize(ghostX - cueBall.x, ghostY - cueBall.y);
      const alignment = dot(cueToGhost.x, cueToGhost.y, toPocket.x, toPocket.y);

      // Impossible backward cut
      if (alignment <= 0.18) continue;

      const cueClear = isPathClear(
        cueBall.x,
        cueBall.y,
        ghostX,
        ghostY,
        balls,
        [0, target.id],
        r * 2.02,
      );
      const objClear = isPathClear(
        target.x,
        target.y,
        pocket.x,
        pocket.y,
        balls,
        [0, target.id],
        r * 1.98,
      );

      const distCue = Math.hypot(ghostX - cueBall.x, ghostY - cueBall.y);
      const distPocket = Math.hypot(pocket.x - target.x, pocket.y - target.y);

      let score = alignment * 120 - (distCue + distPocket) * 0.085;
      if (cueClear) score += 70;
      else score -= 140;
      if (objClear) score += 80;
      else score -= 180;

      // Slight preference for corner pockets (slightly more forgiving geometry)
      if (pocket.kind === 'corner') score += 8;

      // Low-skill dive-bar rivals occasionally choose suboptimal shots
      if (skill < 0.75) {
        score += (Math.random() - 0.5) * (1 - skill) * 55;
      }

      if (score > bestScore) {
        bestScore = score;
        bestDir = cueToGhost;
        const needed = 245 + (distCue + distPocket) * 0.43 + (1 - alignment) * 130;
        bestSpeed = clamp(needed, MIN_SHOT_SPEED + 135, MAX_SHOT_SPEED * 0.85);
      }
    }
  }

  // Fallback: hit closest legal target directly if no pocket line was found
  if (bestScore < -50) {
    let closest = targets[0];
    let minD = Number.POSITIVE_INFINITY;
    for (const t of targets) {
      const d = distSq(cueBall.x, cueBall.y, t.x, t.y);
      if (d < minD) {
        minD = d;
        closest = t;
      }
    }
    bestDir = normalize(closest.x - cueBall.x, closest.y - cueBall.y);
    bestSpeed = MAX_SHOT_SPEED * 0.56;
  }

  // Humanize aim angle & power smoothly according to continuous league skill
  const angleSpread = 0.21 * Math.pow(1 - skill, 1.35) + 0.008;
  const powerSpread = 0.34 * (1 - skill) + 0.025;

  const baseAngle = Math.atan2(bestDir.y, bestDir.x);
  const noisyAngle = baseAngle + (Math.random() - 0.5) * angleSpread;
  const noisySpeed = clamp(
    bestSpeed * (1 + (Math.random() - 0.5) * powerSpread),
    MIN_SHOT_SPEED + 110,
    MAX_SHOT_SPEED,
  );

  return {
    dir: { x: Math.cos(noisyAngle), y: Math.sin(noisyAngle) },
    speed: noisySpeed,
    spin: { x: 0, y: 0 },
  };
}
