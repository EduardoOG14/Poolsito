import type { AimGuide, Ball, TableConfig, Vec2 } from './types.ts';

export function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function dot(ax: number, ay: number, bx: number, by: number): number {
  return ax * bx + ay * by;
}

export function length(x: number, y: number): number {
  return Math.hypot(x, y);
}

export function normalize(x: number, y: number): Vec2 {
  const len = Math.hypot(x, y);
  if (len < 1e-8) return { x: 1, y: 0 };
  return { x: x / len, y: y / len };
}

export function distSq(ax: number, ay: number, bx: number, by: number): number {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

export function isPointInValidCueArea(
  x: number,
  y: number,
  balls: Ball[],
  table: TableConfig,
  restrictToKitchen: boolean,
): boolean {
  const r = table.ballRadius;
  const maxX = restrictToKitchen ? table.headStringX - r : table.playWidth - r;
  if (x < r || x > maxX || y < r || y > table.playHeight - r) {
    return false;
  }

  // Must not overlap any non-pocketed object ball
  const minDistSq = (r * 2 + 1) * (r * 2 + 1);
  for (const ball of balls) {
    if (ball.id === 0 || ball.pocketed) continue;
    if (distSq(x, y, ball.x, ball.y) < minDistSq) {
      return false;
    }
  }

  // Must not be inside a pocket mouth
  for (const p of table.pockets) {
    const pad = p.radius + r * 0.4;
    if (distSq(x, y, p.x, p.y) < pad * pad) {
      return false;
    }
  }

  return true;
}

/**
 * Computes the ghost-ball raycast for the cue ball along direction (dx, dy).
 * Predicts the first ball hit, the object ball's departure direction, and the
 * cue ball's natural tangent deflection direction.
 */
export function computeAimGuide(
  cueBall: Ball,
  dirX: number,
  dirY: number,
  balls: Ball[],
  table: TableConfig,
): AimGuide {
  const dir = normalize(dirX, dirY);
  const r = cueBall.radius;

  let closestT = Number.POSITIVE_INFINITY;
  let hitBall: Ball | null = null;

  for (const b of balls) {
    if (b.id === 0 || b.pocketed) continue;
    const ocX = b.x - cueBall.x;
    const ocY = b.y - cueBall.y;
    const proj = dot(ocX, ocY, dir.x, dir.y);
    if (proj <= 0) continue;

    const sumR = r + b.radius;
    const perpSq = dot(ocX, ocY, ocX, ocY) - proj * proj;
    if (perpSq >= sumR * sumR) continue;

    const thc = Math.sqrt(sumR * sumR - perpSq);
    const t = proj - thc;
    if (t >= 0 && t < closestT) {
      closestT = t;
      hitBall = b;
    }
  }

  // Also compute wall intersection so the guide line never leaves the table
  let wallT = Number.POSITIVE_INFINITY;
  if (dir.x > 1e-6) wallT = Math.min(wallT, (table.playWidth - r - cueBall.x) / dir.x);
  if (dir.x < -1e-6) wallT = Math.min(wallT, (r - cueBall.x) / dir.x);
  if (dir.y > 1e-6) wallT = Math.min(wallT, (table.playHeight - r - cueBall.y) / dir.y);
  if (dir.y < -1e-6) wallT = Math.min(wallT, (r - cueBall.y) / dir.y);
  if (!Number.isFinite(wallT) || wallT < 0) wallT = 0;

  if (hitBall && closestT <= wallT) {
    const ghostCenter: Vec2 = {
      x: cueBall.x + dir.x * closestT,
      y: cueBall.y + dir.y * closestT,
    };
    const n = normalize(hitBall.x - ghostCenter.x, hitBall.y - ghostCenter.y);
    const hitPoint: Vec2 = {
      x: ghostCenter.x + n.x * r,
      y: ghostCenter.y + n.y * r,
    };

    // Cue ball deflects along tangent perpendicular to normal, retaining forward sign
    const dotDN = dot(dir.x, dir.y, n.x, n.y);
    const tangX = dir.x - dotDN * n.x;
    const tangY = dir.y - dotDN * n.y;
    const tangLen = Math.hypot(tangX, tangY);
    const cueDeflectDir = tangLen > 0.08 ? { x: tangX / tangLen, y: tangY / tangLen } : null;

    return {
      hitPoint,
      ghostCenter,
      targetBallId: hitBall.id,
      objectDir: n,
      cueDeflectDir,
      rayEnd: ghostCenter,
    };
  }

  return {
    hitPoint: null,
    ghostCenter: null,
    targetBallId: null,
    objectDir: null,
    cueDeflectDir: null,
    rayEnd: {
      x: cueBall.x + dir.x * wallT,
      y: cueBall.y + dir.y * wallT,
    },
  };
}
