import { CELESTIAL_CONFIGS } from '../config/celestial';
import {
  LAUNCHER_POS,
  LAUNCHER_RAIL_HALF_WIDTH,
  MAX_ANGLE_DEG,
  MAX_SPEED,
  MIN_ANGLE_DEG,
  MIN_SPEED,
  MUZZLE_OFFSET,
  SPEED_CURVE_EXP,
} from '../config/constants';
import type { CelestialMode, Vec2 } from '../types';
import { stepVelocityVerlet, type BodyKinematics } from './integrator';

export function clampAngleDeg(angleDeg: number): number {
  return Math.max(MIN_ANGLE_DEG, Math.min(MAX_ANGLE_DEG, angleDeg));
}

export function clampPower(power: number): number {
  return Math.max(0, Math.min(1, power));
}

export function clampLauncherX(x: number): number {
  return Math.max(-LAUNCHER_RAIL_HALF_WIDTH, Math.min(LAUNCHER_RAIL_HALF_WIDTH, x));
}

/** Direction unit vector: 0 deg = straight up (0, -1), positive = tilted right */
export function getDirectionFromAngle(angleDeg: number): Vec2 {
  const rad = (clampAngleDeg(angleDeg) * Math.PI) / 180;
  return {
    x: Math.sin(rad),
    y: -Math.cos(rad),
  };
}

export function getMuzzlePosition(angleDeg: number, launcherX = 0): Vec2 {
  const dir = getDirectionFromAngle(angleDeg);
  return {
    x: clampLauncherX(launcherX) + dir.x * MUZZLE_OFFSET,
    y: LAUNCHER_POS.y + dir.y * MUZZLE_OFFSET,
  };
}

export function getPowerSpeed(power: number): number {
  const p = clampPower(power);
  return MIN_SPEED + (MAX_SPEED - MIN_SPEED) * Math.pow(p, SPEED_CURVE_EXP);
}

export function getLaunchVector(angleDeg: number, power: number): Vec2 {
  const dir = getDirectionFromAngle(angleDeg);
  const speed = getPowerSpeed(power);
  return {
    x: dir.x * speed,
    y: dir.y * speed,
  };
}

/**
 * Computes gravitational acceleration for the active celestial mode.
 * In blackhole mode, uses the General Relativity (Schwarzschild) effective potential
 * correction term: a_GR = -(3/2) * r_s * L^2 / r^5 * r_vec.
 * Because it is purely radial, angular momentum L = x*vy - y*vx is conserved exactly
 * outside the horizon and there is zero discontinuity at the event horizon boundary.
 */
export function computeAcceleration(
  x: number,
  y: number,
  mode: CelestialMode,
  vx = 0,
  vy = 0
): Vec2 {
  const cfg = CELESTIAL_CONFIGS[mode];
  const r2 = x * x + y * y;
  const eps2 = cfg.softening * cfg.softening;
  const rEff2 = r2 + eps2;
  const rEff3 = Math.pow(rEff2, 1.5);
  let factor = -cfg.mu / rEff3;

  if (mode === 'blackhole') {
    const grRs = cfg.grRadius ?? cfg.horizonRadius ?? cfg.bodyRadius;
    const L = x * vy - y * vx;
    const rEff5 = rEff3 * rEff2;
    factor -= (1.5 * grRs * L * L) / rEff5;
  }

  return { x: x * factor, y: y * factor };
}

/**
 * C1-continuous convergence inside the Schwarzschild event horizon (r < r_s).
 * At r = r_s, s = 0 so velocity & direction remain completely unbroken across the boundary.
 * As r shrinks, angular momentum drives natural rapid rotation toward the singularity core.
 */
function applyInsideHorizonConvergence(state: BodyKinematics, subDt: number): void {
  const cfg = CELESTIAL_CONFIGS.blackhole;
  const rs = cfg.horizonRadius ?? cfg.bodyRadius;
  const rCore = cfg.bodyRadius;
  const r = Math.hypot(state.x, state.y);
  if (r <= 1e-6 || r >= rs) return;

  const span = Math.max(1e-4, rs - rCore);
  const s = Math.max(0, Math.min(1, (rs - r) / span));

  const invR = 1 / r;
  const rx = state.x * invR;
  const ry = state.y * invR;
  const tx = -ry;
  const ty = rx;

  let vr = state.vx * rx + state.vy * ry;
  let vt = state.vx * tx + state.vy * ty;

  // Smoothly guide radial velocity inward so crossed objects never escape AND never punch
  // straight through the core in a single frame, letting angular momentum drive rapid spinning.
  const targetVr = -0.09;
  vr += (targetVr - vr) * (1 - Math.exp(-16.0 * s * subDt));
  // Soft inner floor preventing runaway inward plunge from -1/r^5 divergence
  const minInwardVr = -0.12 - Math.pow(1 - s, 2) * 1.8;
  if (vr < minInwardVr) {
    vr = minInwardVr;
  }
  if (s > 0.08 && vr > -0.05) {
    vr = Math.min(vr, vr * Math.exp(-14.0 * s * subDt));
  }

  // Smoothly cap extreme tangential speed near the singularity while preserving rotation direction
  const maxT = cfg.maxTangentSpeed ?? 2.3;
  const absVt = Math.abs(vt);
  if (absVt > maxT) {
    const damped = maxT + (absVt - maxT) * Math.exp(-16.0 * s * subDt);
    vt = Math.sign(vt) * damped;
  }

  state.vx = rx * vr + tx * vt;
  state.vy = ry * vr + ty * vt;
}

/**
 * Shared physics step combining symplectic Verlet integration with adaptive substepping
 * for the steep General Relativity potential around the black hole.
 */
export function stepOrbitBody(
  state: BodyKinematics,
  dt: number,
  mode: CelestialMode,
  maxSpeed?: number
): void {
  if (mode !== 'blackhole') {
    stepVelocityVerlet(state, dt, (x, y) => computeAcceleration(x, y, mode), maxSpeed);
    return;
  }

  const cfg = CELESTIAL_CONFIGS.blackhole;
  const rs = cfg.horizonRadius ?? cfg.bodyRadius;
  const grRs = cfg.grRadius ?? rs;
  const r = Math.hypot(state.x, state.y);
  const substeps = r < rs + 0.06 ? 16 : r < rs + 0.22 ? 8 : 2;
  const subDt = dt / substeps;
  const eps2 = cfg.softening * cfg.softening;

  for (let i = 0; i < substeps; i += 1) {
    // Freeze specific angular momentum L for this substep so central Verlet conserves L exactly
    const L = state.x * state.vy - state.y * state.vx;
    const grCoeff = 1.5 * grRs * L * L;
    const accelFn = (x: number, y: number): Vec2 => {
      const rSq = x * x + y * y;
      const rEff2 = rSq + eps2;
      const rEff3 = Math.pow(rEff2, 1.5);
      const rEff5 = rEff3 * rEff2;
      const grScale = rSq < rs * rs ? rSq / (rs * rs) : 1;
      const f = -cfg.mu / rEff3 - (grCoeff * grScale) / rEff5;
      return { x: x * f, y: y * f };
    };

    stepVelocityVerlet(state, subDt, accelFn, maxSpeed);
    applyInsideHorizonConvergence(state, subDt);
  }
}

/** Normalized intensity (0..1) for black hole blue -> purple -> white shift */
export function computeBlackHoleIntensity(x: number, y: number, speed: number): number {
  const cfg = CELESTIAL_CONFIGS.blackhole;
  const r = Math.hypot(x, y);
  const iscoR = cfg.iscoRadius ?? 0.52;
  if (r >= iscoR) return 0;
  const prox = Math.max(0, Math.min(1, (iscoR - r) / (iscoR - cfg.bodyRadius)));
  const speedBoost = Math.max(0, Math.min(0.35, (speed - 1.2) * 0.12));
  return Math.max(0, Math.min(1, prox * 0.85 + speedBoost));
}
