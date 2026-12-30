import { PLANET_CONFIGS } from '../config/celestial';
import { PLANET_BOUNCE_RESTITUTION, PLANET_HIT_COOLDOWN, RING_CROSS_COOLDOWN } from '../config/constants';
import type { Ball, Planet, SimEvent, Vec2 } from '../types';

export function createInitialPlanets(): Planet[] {
  return PLANET_CONFIGS.map((cfg) => ({
    index: cfg.index,
    orbitR: cfg.orbitR,
    radius: cfg.radius,
    angularSpeed: cfg.angularSpeed,
    angle: cfg.initialAngle,
    colorHex: cfg.colorHex,
    accentHex: cfg.accentHex,
    ringColorHex: cfg.ringColorHex,
    noteHz: cfg.noteHz,
    pulse: 0,
  }));
}

export function updatePlanets(planets: Planet[], dt: number): void {
  const twoPi = Math.PI * 2;
  for (let i = 0; i < planets.length; i += 1) {
    const p = planets[i];
    p.angle = (p.angle + p.angularSpeed * dt) % twoPi;
    if (p.pulse > 0) {
      p.pulse = Math.max(0, p.pulse - dt * 2.8);
    }
  }
}

export function getPlanetPosition(planet: Planet): Vec2 {
  return {
    x: Math.cos(planet.angle) * planet.orbitR,
    y: Math.sin(planet.angle) * planet.orbitR,
  };
}

export function getPlanetVelocity(planet: Planet): Vec2 {
  const speed = planet.angularSpeed * planet.orbitR;
  return {
    x: -Math.sin(planet.angle) * speed,
    y: Math.cos(planet.angle) * speed,
  };
}

/**
 * Detects when a flying comet crosses one of the concentric planetary orbit rings.
 * Cooldown prevents double-triggering when grazing near a ring tangent.
 */
export function detectOrbitCrossings(
  ball: Ball,
  planets: Planet[],
  simTime: number
): SimEvent[] {
  const currR = Math.hypot(ball.x, ball.y);
  const prevR = ball.prevR;
  if (Math.abs(currR - prevR) < 1e-6) return [];

  const events: SimEvent[] = [];
  for (let i = 0; i < planets.length; i += 1) {
    const planet = planets[i];
    const orbitR = planet.orbitR;
    const prevDiff = prevR - orbitR;
    const currDiff = currR - orbitR;
    const crossed = (prevDiff < 0 && currDiff >= 0) || (prevDiff > 0 && currDiff <= 0);
    if (!crossed) continue;

    const lastAt = ball.lastRingCrossAt[i] ?? -Infinity;
    if (simTime - lastAt < RING_CROSS_COOLDOWN) continue;

    ball.lastRingCrossAt[i] = simTime;
    events.push({
      type: 'orbit_cross',
      x: ball.x,
      y: ball.y,
      ringIndex: i,
      noteHz: planet.noteHz,
    });
  }
  return events;
}

/**
 * Resolves comet-planet collisions without terminating the comet.
 * Pushes the ball outside the planet surface and applies a gentle elastic deflection.
 */
export function resolvePlanetCollisions(
  ball: Ball,
  planets: Planet[],
  simTime: number
): SimEvent[] {
  const events: SimEvent[] = [];
  for (let i = 0; i < planets.length; i += 1) {
    const planet = planets[i];
    const pPos = getPlanetPosition(planet);
    const dx = ball.x - pPos.x;
    const dy = ball.y - pPos.y;
    const minDist = ball.radius + planet.radius;
    const distSq = dx * dx + dy * dy;
    if (distSq >= minDist * minDist) continue;

    const dist = Math.sqrt(distSq);
    const nx = dist > 1e-6 ? dx / dist : 1;
    const ny = dist > 1e-6 ? dy / dist : 0;

    // Push outside planet to prevent sticking
    const targetDist = minDist + 0.002;
    ball.x = pPos.x + nx * targetDist;
    ball.y = pPos.y + ny * targetDist;

    const lastHit = ball.lastPlanetHitAt[i] ?? -Infinity;
    if (simTime - lastHit < PLANET_HIT_COOLDOWN) continue;
    ball.lastPlanetHitAt[i] = simTime;

    const pVel = getPlanetVelocity(planet);
    const rvx = ball.vx - pVel.x;
    const rvy = ball.vy - pVel.y;
    const vn = rvx * nx + rvy * ny;

    if (vn < 0) {
      const impulse = -(1 + PLANET_BOUNCE_RESTITUTION) * vn;
      ball.vx += nx * impulse;
      ball.vy += ny * impulse;
    } else {
      // Gentle outward nudge when already separating
      ball.vx += nx * 0.08;
      ball.vy += ny * 0.08;
    }

    planet.pulse = 1;
    const impact = Math.max(0.2, Math.min(1, Math.abs(vn) / 1.4));
    events.push({
      type: 'planet_hit',
      x: pPos.x + nx * planet.radius,
      y: pPos.y + ny * planet.radius,
      planetIndex: i,
      impact,
      noteHz: planet.noteHz,
      colorHex: planet.colorHex,
    });
  }
  return events;
}
