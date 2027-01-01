import { describe, expect, it } from 'vitest';
import { LAUNCHER_RAIL_HALF_WIDTH } from '../src/config/constants';
import {
  clampDpr,
  createViewportTransform,
  screenToWorld,
  worldRadiusToScreen,
  worldToScreen,
} from '../src/physics/coordinates';
import { clampLauncherX, getLaunchVector, getMuzzlePosition } from '../src/physics/gravity';
import { Simulation } from '../src/physics/simulation';
import { computePredictedTrajectory } from '../src/physics/trajectory';

describe('coordinates', () => {
  it('round-trips world <-> screen accurately across aspect ratios', () => {
    const viewports = [
      createViewportTransform(800, 800),
      createViewportTransform(1440, 900),
      createViewportTransform(390, 608),
    ];
    const samples = [
      { x: 0, y: 0 },
      { x: 0.5, y: -0.75 },
      { x: -1, y: 0.84 },
      { x: 1, y: 1 },
    ];

    for (const vp of viewports) {
      for (const pt of samples) {
        const px = worldToScreen(pt, vp);
        const back = screenToWorld(px, vp);
        expect(back.x).toBeCloseTo(pt.x, 8);
        expect(back.y).toBeCloseTo(pt.y, 8);
      }
      expect(worldRadiusToScreen(0.5, vp)).toBeCloseTo(Math.min(vp.width, vp.height) * 0.25, 8);
    }
  });

  it('keeps logical launch vectors identical regardless of viewport dimensions', () => {
    const muzzle = getMuzzlePosition(56);
    const vel = getLaunchVector(56, 0.45);
    const portraitVp = createViewportTransform(390, 608);
    const landscapeVp = createViewportTransform(1050, 900);

    const pBack = screenToWorld(worldToScreen(muzzle, portraitVp), portraitVp);
    const lBack = screenToWorld(worldToScreen(muzzle, landscapeVp), landscapeVp);

    expect(pBack.x).toBeCloseTo(lBack.x, 8);
    expect(pBack.y).toBeCloseTo(lBack.y, 8);
    expect(vel.x).toBeGreaterThan(0);
    expect(vel.y).toBeLessThan(0);
  });

  it('clamps DPR to safe range [1..2]', () => {
    expect(clampDpr(0)).toBe(1);
    expect(clampDpr(1)).toBe(1);
    expect(clampDpr(2)).toBe(2);
    expect(clampDpr(3.5)).toBe(2);
  });

  it('clamps horizontal launcher rail position and offsets launch & prediction start', () => {
    expect(clampLauncherX(-2)).toBe(-LAUNCHER_RAIL_HALF_WIDTH);
    expect(clampLauncherX(2)).toBe(LAUNCHER_RAIL_HALF_WIDTH);
    expect(clampLauncherX(0.35)).toBeCloseTo(0.35, 8);

    const centerMuzzle = getMuzzlePosition(0, 0);
    const shiftedMuzzle = getMuzzlePosition(0, -0.5);
    expect(shiftedMuzzle.x).toBeCloseTo(centerMuzzle.x - 0.5, 8);
    expect(shiftedMuzzle.y).toBeCloseTo(centerMuzzle.y, 8);

    const pred = computePredictedTrajectory(15, 0.5, 'sun', 0.45);
    expect(pred.points[0].x).toBeCloseTo(getMuzzlePosition(15, 0.45).x, 8);

    const sim = new Simulation();
    sim.launch(-20, 0.5, 0.4);
    expect(sim.balls[0].x).toBeCloseTo(getMuzzlePosition(-20, 0.4).x, 8);
  });
});
