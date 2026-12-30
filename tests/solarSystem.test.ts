import { describe, expect, it } from 'vitest';
import { LAUNCHER_POS } from '../src/config/constants';
import { Simulation } from '../src/physics/simulation';
import {
  createInitialPlanets,
  detectOrbitCrossings,
  getPlanetPosition,
  resolvePlanetCollisions,
} from '../src/physics/solarSystem';
import type { Ball } from '../src/types';

describe('solarSystem', () => {
  it('keeps all planet orbits inside the launcher radius with ordered non-zero speeds', () => {
    const planets = createInitialPlanets();
    expect(planets.length).toBe(6);

    for (let i = 0; i < planets.length; i += 1) {
      const p = planets[i];
      expect(p.orbitR + p.radius).toBeLessThan(LAUNCHER_POS.y);
      expect(p.angularSpeed).toBeGreaterThan(0);
      if (i > 0) {
        expect(p.orbitR).toBeGreaterThan(planets[i - 1].orbitR);
        expect(p.angularSpeed).toBeLessThan(planets[i - 1].angularSpeed);
      }
    }
  });

  it('advances planet orbits ONLY while solar mode is active', () => {
    const sim = new Simulation();
    const initialAngles = sim.planets.map((p) => p.angle);

    // Stay in sun mode -> planets remain frozen
    for (let i = 0; i < 60; i += 1) sim.step(1 / 60);
    expect(sim.planets.map((p) => p.angle)).toEqual(initialAngles);

    // Switch to solar mode -> planets advance
    sim.setMode('solar');
    for (let i = 0; i < 60; i += 1) sim.step(1 / 60);
    const solarAngles = sim.planets.map((p) => p.angle);
    for (let i = 0; i < solarAngles.length; i += 1) {
      expect(solarAngles[i]).not.toBeCloseTo(initialAngles[i], 3);
    }

    // Switch away to blackhole -> planets pause at exact phase
    sim.setMode('blackhole');
    for (let i = 0; i < 60; i += 1) sim.step(1 / 60);
    expect(sim.planets.map((p) => p.angle)).toEqual(solarAngles);
  });

  it('fires orbit_cross once per ring crossing with cooldown protection', () => {
    const planets = createInitialPlanets();
    const ball: Ball = {
      id: 1,
      trailId: 1,
      x: planets[2].orbitR + 0.01,
      y: 0,
      vx: 0.5,
      vy: 0,
      prevR: planets[2].orbitR - 0.01,
      radius: 0.018,
      age: 0,
      outOfBoundsTime: 0,
      state: 'flying',
      stateTimer: 0,
      absorbDuration: 0.28,
      absorbStartPos: null,
      absorbStartAngle: 0,
      absorbStartDist: 0,
      absorbSpiralDir: 1,
      absorbKind: null,
      colorHex: '#22d3ee',
      colorIndex: 0,
      lastRingCrossAt: planets.map(() => -Infinity),
      lastPlanetHitAt: planets.map(() => -Infinity),
      isComet: true,
      insideHorizon: false,
      bhIntensity: 0,
    };

    const first = detectOrbitCrossings(ball, planets, 1.0);
    expect(first.length).toBe(1);
    expect(first[0].type).toBe('orbit_cross');

    // Immediate re-cross within cooldown is ignored
    const second = detectOrbitCrossings(ball, planets, 1.05);
    expect(second.length).toBe(0);

    // After cooldown it fires again
    const third = detectOrbitCrossings(ball, planets, 1.3);
    expect(third.length).toBe(1);
  });

  it('deflects comet off a planet without terminating the comet', () => {
    const planets = createInitialPlanets();
    const target = planets[1];
    const pPos = getPlanetPosition(target);

    const ball: Ball = {
      id: 1,
      trailId: 1,
      x: pPos.x + target.radius * 0.5,
      y: pPos.y,
      vx: -0.9,
      vy: 0,
      prevR: Math.hypot(pPos.x, pPos.y),
      radius: 0.018,
      age: 0,
      outOfBoundsTime: 0,
      state: 'flying',
      stateTimer: 0,
      absorbDuration: 0.28,
      absorbStartPos: null,
      absorbStartAngle: 0,
      absorbStartDist: 0,
      absorbSpiralDir: 1,
      absorbKind: null,
      colorHex: '#22d3ee',
      colorIndex: 0,
      lastRingCrossAt: planets.map(() => -Infinity),
      lastPlanetHitAt: planets.map(() => -Infinity),
      isComet: true,
      insideHorizon: false,
      bhIntensity: 0,
    };

    const events = resolvePlanetCollisions(ball, planets, 2.0);
    expect(events.some((e) => e.type === 'planet_hit')).toBe(true);
    expect(ball.state).toBe('flying');
    expect(ball.vx).toBeGreaterThan(0);
    const distAfter = Math.hypot(ball.x - pPos.x, ball.y - pPos.y);
    expect(distAfter).toBeGreaterThanOrEqual(ball.radius + target.radius);
  });
});
