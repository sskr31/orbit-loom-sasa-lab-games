import { describe, expect, it } from 'vitest';
import { CELESTIAL_CONFIGS } from '../src/config/celestial';
import { MAX_BALLS, MAX_TRAILS } from '../src/config/constants';
import { Simulation } from '../src/physics/simulation';

describe('simulation lifecycle & safety limits', () => {
  it('fades out the oldest flying ball when exceeding MAX_BALLS', () => {
    const sim = new Simulation();
    for (let i = 0; i < MAX_BALLS + 3; i += 1) {
      sim.launch(40 + (i % 4) * 5, 0.5);
    }

    const flying = sim.balls.filter((b) => b.state === 'flying');
    const fading = sim.balls.filter((b) => b.state === 'fading');

    expect(flying.length).toBeLessThanOrEqual(MAX_BALLS);
    expect(fading.length).toBeGreaterThanOrEqual(3);
  });

  it('fades out oldest trails when exceeding MAX_TRAILS in accumulate mode', () => {
    const sim = new Simulation();
    sim.setTrailMode('accumulate');

    for (let i = 0; i < MAX_TRAILS + 5; i += 1) {
      sim.launch(35 + (i % 8) * 3, 0.48);
    }

    const activeTrails = sim.trails.filter((t) => !t.fadingOut);
    const fadingTrails = sim.trails.filter((t) => t.fadingOut);

    expect(activeTrails.length).toBeLessThanOrEqual(MAX_TRAILS);
    expect(fadingTrails.length).toBeGreaterThanOrEqual(5);
  });

  it('fades out balls that escape far out of bounds', () => {
    const sim = new Simulation();
    sim.launch(80, 1.0);
    const b = sim.balls[0];
    b.x = 4.2;
    b.y = 0;
    b.vx = 1.0;
    b.vy = 0;

    sim.step(1 / 60);
    expect(b.state).toBe('fading');

    for (let i = 0; i < 70; i += 1) sim.step(1 / 60);
    expect(sim.balls.length).toBe(0);
  });

  it('pushes flying balls outside when switching to a larger central body mid-flight', () => {
    const sim = new Simulation();
    sim.setMode('blackhole');
    sim.launch(56, 0.5);
    const ball = sim.balls[0];
    ball.x = 0.1;
    ball.y = 0;
    ball.vx = -0.3;
    ball.vy = 0.1;

    sim.setMode('jupiter');
    const r = Math.hypot(ball.x, ball.y);
    expect(r).toBeGreaterThanOrEqual(CELESTIAL_CONFIGS.jupiter.bodyRadius + ball.radius);
  });

  it('clears all entities while preserving solar system planet phases', () => {
    const sim = new Simulation();
    sim.setMode('solar');
    sim.launch(52, 0.48);
    for (let i = 0; i < 90; i += 1) sim.step(1 / 60);

    const savedAngles = sim.planets.map((p) => p.angle);
    expect(sim.balls.length).toBeGreaterThan(0);
    expect(sim.trails.length).toBeGreaterThan(0);

    sim.clear();
    expect(sim.balls.length).toBe(0);
    expect(sim.trails.length).toBe(0);
    expect(sim.particles.length).toBe(0);
    expect(sim.planets.map((p) => p.angle)).toEqual(savedAngles);
  });
});
