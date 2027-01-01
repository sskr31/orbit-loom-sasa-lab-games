import { CELESTIAL_CONFIGS } from '../config/celestial';
import {
  BALL_RADIUS,
  MAX_BH_SIM_SPEED,
  MAX_SIM_SPEED,
  PREDICT_DT,
  PREDICT_DURATION,
  PREDICT_MAX_RADIUS,
  PREDICT_SAMPLE_SPACING,
} from '../config/constants';
import type { CelestialMode, PredictionResult, Vec2 } from '../types';
import { getLaunchVector, getMuzzlePosition, stepOrbitBody } from './gravity';

/**
 * Predicts ~2.8s of future trajectory for the glowing dotted preview line.
 * In solar mode, gravity uses only the central sun so planet encounters remain a surprise.
 */
export function computePredictedTrajectory(
  angleDeg: number,
  power: number,
  mode: CelestialMode,
  launcherX = 0
): PredictionResult {
  const start = getMuzzlePosition(angleDeg, launcherX);
  const vel = getLaunchVector(angleDeg, power);
  const cfg = CELESTIAL_CONFIGS[mode];
  const stopRadius =
    mode === 'blackhole'
      ? cfg.horizonRadius ?? cfg.bodyRadius
      : cfg.bodyRadius + BALL_RADIUS * 0.5;
  const maxSpeed = mode === 'blackhole' ? MAX_BH_SIM_SPEED : MAX_SIM_SPEED;
  const steps = Math.floor(PREDICT_DURATION / PREDICT_DT);

  const state = { x: start.x, y: start.y, vx: vel.x, vy: vel.y };

  const points: Vec2[] = [{ x: start.x, y: start.y }];
  let accumulatedDist = 0;
  let lastX = start.x;
  let lastY = start.y;
  let hitBody = false;
  let hitPos: Vec2 | null = null;

  for (let i = 0; i < steps; i += 1) {
    stepOrbitBody(state, PREDICT_DT, mode, maxSpeed);

    const r = Math.hypot(state.x, state.y);
    if (r <= stopRadius) {
      hitBody = true;
      const nx = r > 1e-6 ? state.x / r : 0;
      const ny = r > 1e-6 ? state.y / r : 1;
      const visualR = mode === 'blackhole' ? (cfg.horizonRadius ?? cfg.bodyRadius) : cfg.bodyRadius;
      hitPos = { x: nx * visualR, y: ny * visualR };
      points.push(hitPos);
      break;
    }

    if (r > PREDICT_MAX_RADIUS) {
      break;
    }

    const segDist = Math.hypot(state.x - lastX, state.y - lastY);
    accumulatedDist += segDist;
    lastX = state.x;
    lastY = state.y;

    if (accumulatedDist >= PREDICT_SAMPLE_SPACING) {
      points.push({ x: state.x, y: state.y });
      accumulatedDist = 0;
    }
  }

  return { points, hitBody, hitPos };
}
