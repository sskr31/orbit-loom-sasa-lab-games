import { describe, expect, it } from 'vitest';
import { CELESTIAL_CONFIGS } from '../src/config/celestial';
import { DEFAULT_ANGLE_DEG, DEFAULT_POWER, FIXED_DT } from '../src/config/constants';
import { computeAcceleration, stepOrbitBody } from '../src/physics/gravity';
import { stepVelocityVerlet } from '../src/physics/integrator';
import { Simulation } from '../src/physics/simulation';
import { computePredictedTrajectory } from '../src/physics/trajectory';

function orbitalEnergy(x: number, y: number, vx: number, vy: number, mu: number, eps: number): number {
  const r = Math.sqrt(x * x + y * y + eps * eps);
  return 0.5 * (vx * vx + vy * vy) - mu / r;
}

describe('gravity & integrator', () => {
  it('conserves elliptical orbital energy with Velocity Verlet', () => {
    const cfg = CELESTIAL_CONFIGS.sun;
    const state = { x: 0.72, y: 0, vx: 0, vy: -0.92 };
    const e0 = orbitalEnergy(state.x, state.y, state.vx, state.vy, cfg.mu, cfg.softening);
    const accel = (x: number, y: number) => computeAcceleration(x, y, 'sun');

    for (let i = 0; i < 240 * 12; i += 1) {
      stepVelocityVerlet(state, FIXED_DT, accel);
    }

    const e1 = orbitalEnergy(state.x, state.y, state.vx, state.vy, cfg.mu, cfg.softening);
    const relError = Math.abs((e1 - e0) / e0);
    expect(relError).toBeLessThan(1e-3);
  });

  it('produces a clean non-colliding elliptical preview for default launch settings', () => {
    const pred = computePredictedTrajectory(DEFAULT_ANGLE_DEG, DEFAULT_POWER, 'sun');
    expect(pred.hitBody).toBe(false);
    expect(pred.points.length).toBeGreaterThan(15);

    const maxR = Math.max(...pred.points.map((p) => Math.hypot(p.x, p.y)));
    expect(maxR).toBeLessThan(1.3);
  });

  it('bounces cleanly off Jupiter without getting stuck inside the surface', () => {
    const sim = new Simulation();
    sim.setMode('jupiter');
    sim.launch(0, 0.35);

    let bounced = false;
    for (let i = 0; i < 60 * 5; i += 1) {
      const events = sim.step(1 / 60);
      if (events.some((e) => e.type === 'jupiter_bounce')) {
        bounced = true;
      }
      for (const b of sim.balls) {
        if (b.state === 'flying') {
          expect(Math.hypot(b.x, b.y)).toBeGreaterThanOrEqual(CELESTIAL_CONFIGS.jupiter.bodyRadius);
        }
      }
    }
    expect(bounced).toBe(true);
  });

  it('uses a purely radial GR effective potential that strengthens with angular momentum', () => {
    const cfg = CELESTIAL_CONFIGS.blackhole;
    const x = 0.28;
    const y = 0.14;
    const vx = 0.2;
    const vy = 1.1;

    const aZeroL = computeAcceleration(x, y, 'blackhole', 0, 0);
    const aWithL = computeAcceleration(x, y, 'blackhole', vx, vy);

    // Purely radial: r x a == 0
    expect(x * aWithL.y - y * aWithL.x).toBeCloseTo(0, 10);
    // Non-zero L adds extra inward GR pull (-1.5 * r_s * L^2 / r^5)
    expect(Math.hypot(aWithL.x, aWithL.y)).toBeGreaterThan(Math.hypot(aZeroL.x, aZeroL.y));
    // Left-right symmetry
    const aMirror = computeAcceleration(-x, y, 'blackhole', -vx, vy);
    expect(aMirror.x).toBeCloseTo(-aWithL.x, 10);
    expect(aMirror.y).toBeCloseTo(aWithL.y, 10);
    // Doubled event horizon with ordered visual rings
    expect(cfg.horizonRadius).toBeCloseTo(0.28, 6);
    expect(cfg.bodyRadius).toBeLessThan(cfg.horizonRadius ?? 0);
    expect(cfg.horizonRadius ?? 0).toBeLessThan(cfg.photonRadius ?? 0);
    expect(cfg.photonRadius ?? 0).toBeLessThan(cfg.iscoRadius ?? 0);
  });

  it('conserves angular momentum outside the event horizon', () => {
    const state = { x: 0.72, y: 0, vx: 0, vy: -1.18 };
    const L0 = state.x * state.vy - state.y * state.vx;

    for (let i = 0; i < 240 * 4; i += 1) {
      stepOrbitBody(state, FIXED_DT, 'blackhole', 14);
      expect(Math.hypot(state.x, state.y)).toBeGreaterThan(CELESTIAL_CONFIGS.blackhole.horizonRadius ?? 0);
    }

    const L1 = state.x * state.vy - state.y * state.vx;
    expect(L1).toBeCloseTo(L0, 6);
  });

  it('crosses the event horizon smoothly with zero abrupt direction kink', () => {
    const rs = CELESTIAL_CONFIGS.blackhole.horizonRadius ?? 0.14;
    const state = { x: rs + 0.02, y: 0.04, vx: -0.65, vy: 0.55 };

    let prevDir: { x: number; y: number } | null = null;
    let maxTurnRad = 0;
    let crossed = false;

    for (let i = 0; i < 400; i += 1) {
      const rBefore = Math.hypot(state.x, state.y);
      stepOrbitBody(state, FIXED_DT, 'blackhole', 14);
      const rAfter = Math.hypot(state.x, state.y);
      const spd = Math.hypot(state.vx, state.vy);
      const dir = { x: state.vx / spd, y: state.vy / spd };

      if (rBefore >= rs && rAfter < rs) {
        crossed = true;
        if (prevDir) {
          const dot = Math.max(-1, Math.min(1, prevDir.x * dir.x + prevDir.y * dir.y));
          maxTurnRad = Math.max(maxTurnRad, Math.acos(dot));
        }
        break;
      }
      prevDir = dir;
    }

    expect(crossed).toBe(true);
    // Direction change across the boundary step should be smooth (continuous GR curvature, no abrupt kink)
    expect(maxTurnRad).toBeLessThan((4.5 * Math.PI) / 180);
  });

  it('captures angled launches symmetrically with rapid multiple revolutions into the singularity', () => {
    for (const angleDeg of [24, -24]) {
      const sim = new Simulation();
      sim.setMode('blackhole');
      sim.launch(angleDeg, 0.45);

      let crossedHorizon = false;
      let totalAngle = 0;
      let prevAngle: number | null = null;

      for (let i = 0; i < 120 * 6; i += 1) {
        const events = sim.step(1 / 120);
        if (events.some((e) => e.type === 'bh_absorb')) {
          crossedHorizon = true;
        }
        const ball = sim.balls[0];
        if (!ball) break;
        if (crossedHorizon && ball.state === 'flying') {
          const currAngle = Math.atan2(ball.y, ball.x);
          if (prevAngle !== null) {
            let diff = currAngle - prevAngle;
            if (diff > Math.PI) diff -= Math.PI * 2;
            if (diff < -Math.PI) diff += Math.PI * 2;
            totalAngle += Math.abs(diff);
          }
          prevAngle = currAngle;
        }
      }

      expect(crossedHorizon).toBe(true);
      expect(totalAngle).toBeGreaterThan(Math.PI * 2 * 4);
      expect(sim.balls.length).toBe(0);

      const pred = computePredictedTrajectory(angleDeg, 0.45, 'blackhole');
      expect(pred.hitBody).toBe(true);
    }
  });

  it('keeps outer precession orbits alive outside the enlarged event horizon', () => {
    const sim = new Simulation();
    sim.setMode('blackhole');
    sim.launch(70, 0.53);

    let crossedHorizon = false;
    for (let i = 0; i < 60 * 10; i += 1) {
      const events = sim.step(1 / 60);
      if (events.some((e) => e.type === 'bh_absorb')) {
        crossedHorizon = true;
      }
    }
    expect(crossedHorizon).toBe(false);
    expect(sim.balls.length).toBe(1);
    expect(sim.balls[0].state).toBe('flying');
  });

  it('pulls a dead-center (L = 0) launch straight into the singularity without spinning', () => {
    const sim = new Simulation();
    sim.setMode('blackhole');
    sim.launch(0, 0.45);

    let crossedHorizon = false;
    for (let i = 0; i < 60 * 4; i += 1) {
      const events = sim.step(1 / 60);
      if (events.some((e) => e.type === 'bh_absorb')) {
        crossedHorizon = true;
      }
      const ball = sim.balls[0];
      if (!ball) break;
      expect(Math.abs(ball.x)).toBeLessThan(1e-6);
    }

    expect(crossedHorizon).toBe(true);
    expect(sim.balls.length).toBe(0);
  });
});
