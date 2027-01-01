export type CelestialMode = 'sun' | 'jupiter' | 'blackhole' | 'solar';
export type TrailMode = 'accumulate' | 'fade';
export type BallState = 'flying' | 'absorbing' | 'fading';

export interface Vec2 {
  x: number;
  y: number;
}

export interface TrailPoint {
  x: number;
  y: number;
  age: number;
  speed: number;
  distRatio: number;
  bhIntensity: number;
}

export interface Trail {
  id: number;
  colorIndex: number;
  baseHex: string;
  points: TrailPoint[];
  alpha: number;
  fadingOut: boolean;
  isActive: boolean;
}

export interface Ball {
  id: number;
  trailId: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  prevR: number;
  radius: number;
  age: number;
  outOfBoundsTime: number;
  state: BallState;
  stateTimer: number;
  absorbDuration: number;
  absorbStartPos: Vec2 | null;
  absorbStartAngle: number;
  absorbStartDist: number;
  absorbSpiralDir: number;
  absorbKind: 'sun' | 'bh' | null;
  colorHex: string;
  colorIndex: number;
  lastRingCrossAt: number[];
  lastPlanetHitAt: number[];
  isComet: boolean;
  insideHorizon: boolean;
  bhIntensity: number;
}

export interface Planet {
  index: number;
  orbitR: number;
  radius: number;
  angularSpeed: number;
  angle: number;
  colorHex: string;
  accentHex: string;
  ringColorHex?: string;
  noteHz: number;
  pulse: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  colorHex: string;
  kind: 'spark' | 'glow' | 'ring';
}

export interface RingRipple {
  ringIndex: number;
  orbitR: number;
  x: number;
  y: number;
  life: number;
  maxLife: number;
  colorHex: string;
}

export interface PredictionResult {
  points: Vec2[];
  hitBody: boolean;
  hitPos: Vec2 | null;
}

export interface ControlState {
  angleDeg: number;
  power: number;
  launcherX: number;
  mode: CelestialMode;
  trailMode: TrailMode;
  muted: boolean;
}

export type SimEvent =
  | {
      type: 'launch';
      x: number;
      y: number;
      vx: number;
      vy: number;
      power: number;
      colorHex: string;
    }
  | { type: 'sun_absorb'; x: number; y: number; colorHex: string }
  | {
      type: 'jupiter_bounce';
      x: number;
      y: number;
      nx: number;
      ny: number;
      impact: number;
      colorHex: string;
    }
  | { type: 'bh_absorb'; x: number; y: number; colorHex: string }
  | {
      type: 'planet_hit';
      x: number;
      y: number;
      planetIndex: number;
      impact: number;
      noteHz: number;
      colorHex: string;
    }
  | { type: 'orbit_cross'; x: number; y: number; ringIndex: number; noteHz: number }
  | { type: 'mode_change'; from: CelestialMode; to: CelestialMode }
  | { type: 'clear' };

export interface CelestialBodyConfig {
  mode: CelestialMode;
  bodyRadius: number;
  horizonRadius?: number;
  grRadius?: number;
  photonRadius?: number;
  iscoRadius?: number;
  mu: number;
  softening: number;
  accretionRadius?: number;
  bounceRestitution?: number;
  minBounceSpeed?: number;
  tangentRetention?: number;
  maxTangentSpeed?: number;
}

export interface PlanetConfig {
  index: number;
  orbitR: number;
  radius: number;
  angularSpeed: number;
  initialAngle: number;
  colorHex: string;
  accentHex: string;
  ringColorHex?: string;
  noteHz: number;
}
