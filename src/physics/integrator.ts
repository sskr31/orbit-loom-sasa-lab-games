import type { Vec2 } from '../types';

export type AccelFn = (x: number, y: number) => Vec2;

export interface BodyKinematics {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

/**
 * Symplectic Velocity Verlet step for long-term orbital energy conservation.
 */
export function stepVelocityVerlet(
  state: BodyKinematics,
  dt: number,
  accelFn: AccelFn,
  maxSpeed?: number
): void {
  const a0 = accelFn(state.x, state.y);
  const halfDt = 0.5 * dt;

  const vxh = state.vx + a0.x * halfDt;
  const vyh = state.vy + a0.y * halfDt;

  let nx = state.x + vxh * dt;
  let ny = state.y + vyh * dt;

  const a1 = accelFn(nx, ny);
  let nvx = vxh + a1.x * halfDt;
  let nvy = vyh + a1.y * halfDt;

  if (maxSpeed !== undefined && maxSpeed > 0) {
    const speedSq = nvx * nvx + nvy * nvy;
    const maxSq = maxSpeed * maxSpeed;
    if (speedSq > maxSq) {
      const k = maxSpeed / Math.sqrt(speedSq);
      nvx *= k;
      nvy *= k;
    }
  }

  // Prevent NaN/Infinity propagation
  if (!Number.isFinite(nx) || !Number.isFinite(ny) || !Number.isFinite(nvx) || !Number.isFinite(nvy)) {
    nx = state.x;
    ny = state.y;
    nvx = state.vx;
    nvy = state.vy;
  }

  state.x = nx;
  state.y = ny;
  state.vx = nvx;
  state.vy = nvy;
}
