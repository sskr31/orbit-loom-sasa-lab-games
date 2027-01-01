import { CELESTIAL_CONFIGS } from '../config/celestial';
import {
  BALL_FADE_DURATION,
  BALL_RADIUS,
  BH_ABSORB_DURATION,
  BH_TRAIL_MIN_DIST,
  FADE_TRAIL_LIFETIME,
  FIXED_DT,
  MAX_BALLS,
  MAX_BH_SIM_SPEED,
  MAX_FRAME_DT,
  MAX_PARTICLES,
  MAX_SIM_SPEED,
  MAX_TRAILS,
  MAX_TRAIL_POINTS,
  MIN_TRAIL_DIST,
  OOB_FADE_DURATION,
  OOB_HARD_RADIUS,
  OOB_SOFT_RADIUS,
  OOB_SOFT_TIMEOUT,
  SOLAR_FADE_SPEED,
  SUN_ABSORB_DURATION,
  TRAIL_FADE_DURATION,
} from '../config/constants';
import { getTrailColor, lerpColor, PALETTE } from '../config/palette';
import type {
  Ball,
  CelestialMode,
  Particle,
  Planet,
  RingRipple,
  SimEvent,
  Trail,
  TrailMode,
  Vec2,
} from '../types';
import {
  computeBlackHoleIntensity,
  getLaunchVector,
  getMuzzlePosition,
  stepOrbitBody,
} from './gravity';
import {
  createInitialPlanets,
  detectOrbitCrossings,
  resolvePlanetCollisions,
  updatePlanets,
} from './solarSystem';

export class Simulation {
  public mode: CelestialMode = 'sun';
  public trailMode: TrailMode = 'accumulate';
  public balls: Ball[] = [];
  public trails: Trail[] = [];
  public planets: Planet[] = createInitialPlanets();
  public particles: Particle[] = [];
  public ringRipples: RingRipple[] = [];

  public simTime = 0;
  public solarFade = 0;
  public recoil = 0;
  public screenShake = 0;
  public flashAlpha = 0;
  public flashColor: string = PALETTE.cyan;
  public bodyPulse = 0;

  private accumulator = 0;
  private nextBallId = 1;
  private nextTrailId = 1;
  private launchCount = 0;

  public launch(angleDeg: number, power: number, launcherX = 0): SimEvent[] {
    const events: SimEvent[] = [];

    // Enforce max simultaneously flying balls: fade the oldest flying ball
    const flying = this.balls.filter((b) => b.state === 'flying');
    if (flying.length >= MAX_BALLS) {
      const oldest = flying[0];
      this.beginFade(oldest, BALL_FADE_DURATION);
    }

    // Enforce max trails: fade out oldest non-fading trail(s)
    const activeTrails = this.trails.filter((t) => !t.fadingOut);
    if (activeTrails.length >= MAX_TRAILS) {
      const overflow = activeTrails.length - MAX_TRAILS + 1;
      for (let i = 0; i < overflow; i += 1) {
        activeTrails[i].fadingOut = true;
      }
    }

    const start = getMuzzlePosition(angleDeg, launcherX);
    const vel = getLaunchVector(angleDeg, power);
    const colorIndex = this.launchCount;
    const colorHex = getTrailColor(colorIndex);
    this.launchCount += 1;

    const trailId = this.nextTrailId++;
    const speed = Math.hypot(vel.x, vel.y);
    const startR = Math.hypot(start.x, start.y);
    const bhIntensity = this.mode === 'blackhole' ? computeBlackHoleIntensity(start.x, start.y, speed) : 0;

    const trail: Trail = {
      id: trailId,
      colorIndex,
      baseHex: colorHex,
      points: [
        {
          x: start.x,
          y: start.y,
          age: 0,
          speed,
          distRatio: Math.min(1, startR),
          bhIntensity,
        },
      ],
      alpha: 1,
      fadingOut: false,
      isActive: true,
    };
    this.trails.push(trail);

    const ball: Ball = {
      id: this.nextBallId++,
      trailId,
      x: start.x,
      y: start.y,
      vx: vel.x,
      vy: vel.y,
      prevR: startR,
      radius: BALL_RADIUS,
      age: 0,
      outOfBoundsTime: 0,
      state: 'flying',
      stateTimer: 0,
      absorbDuration: SUN_ABSORB_DURATION,
      absorbStartPos: null,
      absorbStartAngle: 0,
      absorbStartDist: 0,
      absorbSpiralDir: 1,
      absorbKind: null,
      colorHex,
      colorIndex,
      lastRingCrossAt: this.planets.map(() => -Infinity),
      lastPlanetHitAt: this.planets.map(() => -Infinity),
      isComet: this.mode === 'solar',
      insideHorizon: false,
      bhIntensity,
    };
    this.balls.push(ball);

    // Muzzle juice
    this.recoil = 1;
    this.addShake(0.18 + power * 0.25);
    this.triggerFlash(lerpColor(PALETTE.cyan, PALETTE.magenta, power), 0.12 + power * 0.08);
    this.spawnLaunchSparks(start, vel, colorHex, power);

    events.push({
      type: 'launch',
      x: start.x,
      y: start.y,
      vx: vel.x,
      vy: vel.y,
      power,
      colorHex,
    });
    return events;
  }

  public setMode(nextMode: CelestialMode): SimEvent[] {
    if (this.mode === nextMode) return [];
    const from = this.mode;
    this.mode = nextMode;
    const cfg = CELESTIAL_CONFIGS[nextMode];

    // Push any flying balls caught inside an enlarged celestial body safely outside
    for (let i = 0; i < this.balls.length; i += 1) {
      const b = this.balls[i];
      if (b.state !== 'flying') continue;
      b.isComet = nextMode === 'solar';
      if (nextMode !== 'blackhole') {
        b.insideHorizon = false;
      }
      const r = Math.hypot(b.x, b.y);
      const minDist = cfg.bodyRadius + b.radius;
      if (r < minDist) {
        const nx = r > 1e-6 ? b.x / r : 0;
        const ny = r > 1e-6 ? b.y / r : -1;
        b.x = nx * (minDist + 0.008);
        b.y = ny * (minDist + 0.008);
        const vn = b.vx * nx + b.vy * ny;
        if (vn < 0) {
          b.vx -= 1.8 * vn * nx;
          b.vy -= 1.8 * vn * ny;
        }
        const newVn = b.vx * nx + b.vy * ny;
        if (newVn < 0.25) {
          b.vx += (0.25 - newVn) * nx;
          b.vy += (0.25 - newVn) * ny;
        }
      }
      b.prevR = Math.hypot(b.x, b.y);
    }

    // Mode change shockwave & subtle flash
    const waveColor =
      nextMode === 'sun'
        ? PALETTE.amber
        : nextMode === 'jupiter'
          ? PALETTE.coral
          : nextMode === 'blackhole'
            ? PALETTE.magenta
            : PALETTE.cyan;

    this.spawnRing(0, 0, cfg.bodyRadius * 0.9, waveColor, 0.55);
    this.triggerFlash(waveColor, 0.14);
    this.addShake(0.22);
    this.bodyPulse = 1;

    return [{ type: 'mode_change', from, to: nextMode }];
  }

  public setTrailMode(nextTrailMode: TrailMode): void {
    this.trailMode = nextTrailMode;
  }

  /**
   * Clears all balls, trails, particles, and ripples while preserving solar system planet phases.
   */
  public clear(): SimEvent[] {
    this.balls = [];
    this.trails = [];
    this.particles = [];
    this.ringRipples = [];
    this.triggerFlash(PALETTE.cyan, 0.16);
    this.recoil = 0;
    return [{ type: 'clear' }];
  }

  public step(rawDt: number): SimEvent[] {
    const dt = Math.min(Math.max(rawDt, 0), MAX_FRAME_DT);
    if (dt === 0) return [];

    const events: SimEvent[] = [];

    // Smooth solar system overlay fade (planets orbit ONLY while in solar mode)
    const targetFade = this.mode === 'solar' ? 1 : 0;
    if (this.solarFade < targetFade) {
      this.solarFade = Math.min(1, this.solarFade + dt * SOLAR_FADE_SPEED);
    } else if (this.solarFade > targetFade) {
      this.solarFade = Math.max(0, this.solarFade - dt * SOLAR_FADE_SPEED * 1.4);
    }

    // Fixed timestep physics accumulation
    this.accumulator += dt;
    while (this.accumulator >= FIXED_DT) {
      this.stepPhysics(FIXED_DT, events);
      this.accumulator -= FIXED_DT;
    }

    // Age trail points and update fade-outs
    this.updateTrails(dt);

    // Update particles, ripples, and juice timers
    this.updateParticles(dt);
    this.updateRipples(dt);
    this.recoil = Math.max(0, this.recoil - dt * 5.2);
    this.screenShake = Math.max(0, this.screenShake - dt * 3.6);
    this.flashAlpha = Math.max(0, this.flashAlpha - dt * 1.9);
    this.bodyPulse = Math.max(0, this.bodyPulse - dt * 2.6);

    return events;
  }

  private stepPhysics(dt: number, events: SimEvent[]): void {
    this.simTime += dt;
    const cfg = CELESTIAL_CONFIGS[this.mode];

    // Solar system orbits advance strictly while solar mode is active
    if (this.mode === 'solar') {
      updatePlanets(this.planets, dt);
    }

    for (let i = this.balls.length - 1; i >= 0; i -= 1) {
      const b = this.balls[i];
      b.age += dt;

      if (b.state === 'absorbing') {
        b.stateTimer += dt;
        const p = Math.min(1, b.stateTimer / Math.max(0.05, b.absorbDuration));
        if (b.absorbKind === 'bh') {
          // Brief singularity collapse flash
          const shrink = Math.max(0, 1 - p);
          b.x = (b.absorbStartPos?.x ?? 0) * shrink;
          b.y = (b.absorbStartPos?.y ?? 0) * shrink;
          b.bhIntensity = 1;
        } else if (b.absorbStartPos) {
          const shrink = 1 - p * 0.35;
          b.x = b.absorbStartPos.x * shrink;
          b.y = b.absorbStartPos.y * shrink;
        }
        if (p >= 1) {
          this.detachTrail(b.trailId);
          this.balls.splice(i, 1);
        }
        continue;
      }

      const simMaxSpeed = this.mode === 'blackhole' ? MAX_BH_SIM_SPEED : MAX_SIM_SPEED;

      if (b.state === 'fading') {
        b.stateTimer += dt;
        stepOrbitBody(b, dt, this.mode, simMaxSpeed);
        if (b.stateTimer >= b.absorbDuration) {
          this.detachTrail(b.trailId);
          this.balls.splice(i, 1);
        }
        continue;
      }

      // Flying state
      b.prevR = Math.hypot(b.x, b.y);
      stepOrbitBody(b, dt, this.mode, simMaxSpeed);

      const r = Math.hypot(b.x, b.y);
      const speed = Math.hypot(b.vx, b.vy);
      b.bhIntensity =
        this.mode === 'blackhole' ? computeBlackHoleIntensity(b.x, b.y, speed) : b.bhIntensity * 0.92;

      // Black hole: NO forced animation switch at the event horizon!
      // Keep integrating continuously through the horizon down to the singularity core.
      if (this.mode === 'blackhole') {
        const rs = cfg.horizonRadius ?? cfg.bodyRadius;
        if (!b.insideHorizon && r <= rs) {
          b.insideHorizon = true;
          this.spawnBhAbsorb(b.x, b.y);
          this.bodyPulse = Math.max(this.bodyPulse, 0.85);
          events.push({ type: 'bh_absorb', x: b.x, y: b.y, colorHex: b.colorHex });
        }
        if (r <= cfg.bodyRadius) {
          this.spawnBhFinish();
          this.bodyPulse = 1;
          this.addShake(0.24);
          b.state = 'absorbing';
          b.stateTimer = 0;
          b.absorbDuration = BH_ABSORB_DURATION;
          b.absorbKind = 'bh';
          b.absorbStartPos = { x: b.x, y: b.y };
          b.bhIntensity = 1;
          continue;
        }
      } else {
        // Central celestial body collision / absorption (sun, jupiter, solar central sun)
        const minDist = cfg.bodyRadius + b.radius;
        if (r <= minDist) {
          const nx = r > 1e-6 ? b.x / r : 0;
          const ny = r > 1e-6 ? b.y / r : 1;

          if (this.mode === 'jupiter') {
            const restitution = cfg.bounceRestitution ?? 0.78;
            const minBounce = cfg.minBounceSpeed ?? 0.28;
            const tangentRetain = cfg.tangentRetention ?? 0.98;
            b.x = nx * (minDist + 0.004);
            b.y = ny * (minDist + 0.004);

            const vn = b.vx * nx + b.vy * ny;
            const tx = -ny;
            const ty = nx;
            const vt = (b.vx * tx + b.vy * ty) * tangentRetain;
            const outVn = vn < 0 ? Math.max(minBounce, -vn * restitution) : Math.max(minBounce, vn);
            b.vx = nx * outVn + tx * vt;
            b.vy = ny * outVn + ty * vt;

            const impact = Math.max(0.25, Math.min(1, Math.abs(vn) / 1.6));
            this.spawnJupiterBounce(b.x, b.y, nx, ny, impact);
            this.addShake(0.28 * impact);
            this.bodyPulse = Math.max(this.bodyPulse, 0.75 * impact);
            events.push({
              type: 'jupiter_bounce',
              x: nx * cfg.bodyRadius,
              y: ny * cfg.bodyRadius,
              nx,
              ny,
              impact,
              colorHex: b.colorHex,
            });
          } else {
            // sun or solar central sun
            b.state = 'absorbing';
            b.stateTimer = 0;
            b.absorbDuration = SUN_ABSORB_DURATION;
            b.absorbKind = 'sun';
            b.absorbStartPos = { x: b.x, y: b.y };
            this.spawnSunAbsorb(nx * cfg.bodyRadius, ny * cfg.bodyRadius, b.colorHex);
            this.addShake(0.24);
            this.bodyPulse = 0.85;
            events.push({
              type: 'sun_absorb',
              x: nx * cfg.bodyRadius,
              y: ny * cfg.bodyRadius,
              colorHex: b.colorHex,
            });
            continue;
          }
        }
      }

      // Solar system ring crossings & non-lethal planet bounces
      if (this.mode === 'solar') {
        const ringEvents = detectOrbitCrossings(b, this.planets, this.simTime);
        for (let k = 0; k < ringEvents.length; k += 1) {
          const ev = ringEvents[k];
          if (ev.type === 'orbit_cross') {
            const planet = this.planets[ev.ringIndex];
            this.ringRipples.push({
              ringIndex: ev.ringIndex,
              orbitR: planet.orbitR,
              x: ev.x,
              y: ev.y,
              life: 0,
              maxLife: 0.75,
              colorHex: planet.colorHex,
            });
          }
          events.push(ev);
        }

        const hitEvents = resolvePlanetCollisions(b, this.planets, this.simTime);
        for (let k = 0; k < hitEvents.length; k += 1) {
          const ev = hitEvents[k];
          if (ev.type === 'planet_hit') {
            this.spawnPlanetSparks(ev.x, ev.y, ev.colorHex, ev.impact);
          }
          events.push(ev);
        }
      }

      // Record trail point with finer spacing inside black hole horizon
      const trailStepDist = this.mode === 'blackhole' && b.insideHorizon ? BH_TRAIL_MIN_DIST : MIN_TRAIL_DIST;
      this.appendTrailPoint(b, speed, trailStepDist);

      // Out-of-bounds cleanup (generous to preserve tall elliptical returns)
      const currR = Math.hypot(b.x, b.y);
      if (currR > OOB_HARD_RADIUS) {
        this.beginFade(b, OOB_FADE_DURATION);
      } else if (currR > OOB_SOFT_RADIUS) {
        b.outOfBoundsTime += dt;
        if (b.outOfBoundsTime >= OOB_SOFT_TIMEOUT) {
          this.beginFade(b, OOB_FADE_DURATION);
        }
      } else {
        b.outOfBoundsTime = 0;
      }
    }
  }

  private appendTrailPoint(ball: Ball, speed: number, minDist = MIN_TRAIL_DIST): void {
    const trail = this.findTrail(ball.trailId);
    if (!trail) return;
    const pts = trail.points;
    const last = pts[pts.length - 1];
    if (last) {
      const dist = Math.hypot(ball.x - last.x, ball.y - last.y);
      if (dist < minDist) return;
    }

    pts.push({
      x: ball.x,
      y: ball.y,
      age: 0,
      speed,
      distRatio: Math.min(1, Math.hypot(ball.x, ball.y)),
      bhIntensity: ball.bhIntensity,
    });

    if (pts.length > MAX_TRAIL_POINTS) {
      pts.shift();
    }
  }

  private updateTrails(dt: number): void {
    for (let i = this.trails.length - 1; i >= 0; i -= 1) {
      const t = this.trails[i];
      const pts = t.points;
      for (let j = 0; j < pts.length; j += 1) {
        pts[j].age += dt;
      }

      // In fade mode, trim expired points once well beyond lifetime
      if (this.trailMode === 'fade') {
        const pruneAge = FADE_TRAIL_LIFETIME + 0.25;
        let dropCount = 0;
        while (dropCount < pts.length && pts[dropCount].age > pruneAge) {
          dropCount += 1;
        }
        if (dropCount > 0) {
          pts.splice(0, dropCount);
        }
      }

      if (t.fadingOut) {
        t.alpha -= dt / TRAIL_FADE_DURATION;
        if (t.alpha <= 0) {
          this.trails.splice(i, 1);
          continue;
        }
      }

      if (!t.isActive && pts.length === 0) {
        this.trails.splice(i, 1);
      }
    }
  }

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      if (p.kind === 'ring') {
        p.size += p.vx * dt;
      } else {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 1 - dt * 2.2;
        p.vy *= 1 - dt * 2.2;
      }
    }
  }

  private updateRipples(dt: number): void {
    for (let i = this.ringRipples.length - 1; i >= 0; i -= 1) {
      const r = this.ringRipples[i];
      r.life += dt;
      if (r.life >= r.maxLife) {
        this.ringRipples.splice(i, 1);
      }
    }
  }

  private beginFade(ball: Ball, duration: number): void {
    ball.state = 'fading';
    ball.stateTimer = 0;
    ball.absorbDuration = duration;
    ball.absorbKind = null;
  }

  private findTrail(trailId: number): Trail | undefined {
    for (let i = this.trails.length - 1; i >= 0; i -= 1) {
      if (this.trails[i].id === trailId) return this.trails[i];
    }
    return undefined;
  }

  private detachTrail(trailId: number): void {
    const trail = this.findTrail(trailId);
    if (trail) trail.isActive = false;
  }

  private pushParticle(particle: Particle): void {
    if (this.particles.length >= MAX_PARTICLES) {
      this.particles.shift();
    }
    this.particles.push(particle);
  }

  private spawnRing(x: number, y: number, startSize: number, colorHex: string, maxLife: number): void {
    this.pushParticle({
      x,
      y,
      vx: 0.95 / maxLife,
      vy: 0,
      life: 0,
      maxLife,
      size: startSize,
      colorHex,
      kind: 'ring',
    });
  }

  private spawnLaunchSparks(pos: Vec2, vel: Vec2, colorHex: string, power: number): void {
    const baseAngle = Math.atan2(vel.y, vel.x);
    const count = 8 + Math.round(power * 8);
    for (let i = 0; i < count; i += 1) {
      const spread = (Math.random() - 0.5) * 1.1;
      const spd = 0.25 + Math.random() * (0.45 + power * 0.45);
      this.pushParticle({
        x: pos.x,
        y: pos.y,
        vx: Math.cos(baseAngle + spread) * spd,
        vy: Math.sin(baseAngle + spread) * spd,
        life: 0,
        maxLife: 0.28 + Math.random() * 0.22,
        size: 0.008 + Math.random() * 0.01,
        colorHex: i % 3 === 0 ? PALETTE.white : colorHex,
        kind: 'spark',
      });
    }
    this.spawnRing(pos.x, pos.y, 0.018, colorHex, 0.28);
  }

  private spawnSunAbsorb(x: number, y: number, colorHex: string): void {
    const baseAngle = Math.atan2(y, x);
    for (let i = 0; i < 18; i += 1) {
      const a = baseAngle + (Math.random() - 0.5) * 2.2;
      const spd = 0.18 + Math.random() * 0.55;
      this.pushParticle({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        life: 0,
        maxLife: 0.42 + Math.random() * 0.3,
        size: 0.009 + Math.random() * 0.014,
        colorHex: i % 3 === 0 ? PALETTE.sunCore : i % 2 === 0 ? PALETTE.amber : colorHex,
        kind: i % 4 === 0 ? 'glow' : 'spark',
      });
    }
    this.spawnRing(x, y, 0.02, PALETTE.amber, 0.42);
  }

  private spawnJupiterBounce(x: number, y: number, nx: number, ny: number, impact: number): void {
    const baseAngle = Math.atan2(ny, nx);
    const count = 10 + Math.round(impact * 8);
    for (let i = 0; i < count; i += 1) {
      const a = baseAngle + (Math.random() - 0.5) * 1.65;
      const spd = 0.2 + Math.random() * 0.5 * (0.6 + impact);
      this.pushParticle({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        life: 0,
        maxLife: 0.35 + Math.random() * 0.25,
        size: 0.008 + Math.random() * 0.01,
        colorHex: i % 2 === 0 ? PALETTE.magenta : PALETTE.cyan,
        kind: 'spark',
      });
    }
    this.spawnRing(x, y, 0.025, PALETTE.coral, 0.36);
  }

  private spawnBhAbsorb(x: number, y: number): void {
    const horizonR = CELESTIAL_CONFIGS.blackhole.horizonRadius ?? CELESTIAL_CONFIGS.blackhole.bodyRadius;
    const baseAngle = Math.atan2(y, x);
    for (let i = 0; i < 14; i += 1) {
      const a = baseAngle + Math.PI * 0.5 + (Math.random() - 0.5) * 1.6;
      const spd = 0.16 + Math.random() * 0.35;
      this.pushParticle({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        life: 0,
        maxLife: 0.45 + Math.random() * 0.25,
        size: 0.007 + Math.random() * 0.011,
        colorHex: i % 3 === 0 ? PALETTE.bhWhite : i % 2 === 0 ? PALETTE.bhPurple : PALETTE.bhBlue,
        kind: 'glow',
      });
    }
    this.spawnRing(0, 0, horizonR, PALETTE.magenta, 0.52);
  }

  private spawnBhFinish(): void {
    for (let i = 0; i < 16; i += 1) {
      const a = (i / 16) * Math.PI * 2 + Math.random() * 0.25;
      const spd = 0.18 + Math.random() * 0.42;
      this.pushParticle({
        x: 0,
        y: 0,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        life: 0,
        maxLife: 0.38 + Math.random() * 0.25,
        size: 0.008 + Math.random() * 0.012,
        colorHex: i % 3 === 0 ? PALETTE.white : i % 2 === 0 ? PALETTE.cyan : PALETTE.magenta,
        kind: i % 2 === 0 ? 'glow' : 'spark',
      });
    }
    this.spawnRing(0, 0, CELESTIAL_CONFIGS.blackhole.bodyRadius * 0.8, PALETTE.white, 0.42);
  }

  private spawnPlanetSparks(x: number, y: number, colorHex: string, impact: number): void {
    const count = 6 + Math.round(impact * 5);
    for (let i = 0; i < count; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const spd = 0.14 + Math.random() * 0.35;
      this.pushParticle({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        life: 0,
        maxLife: 0.28 + Math.random() * 0.2,
        size: 0.007 + Math.random() * 0.008,
        colorHex: i % 2 === 0 ? PALETTE.white : colorHex,
        kind: 'spark',
      });
    }
  }

  private addShake(amount: number): void {
    this.screenShake = Math.min(1, this.screenShake + amount);
  }

  private triggerFlash(colorHex: string, alpha: number): void {
    this.flashColor = colorHex;
    this.flashAlpha = Math.max(this.flashAlpha, alpha);
  }
}
