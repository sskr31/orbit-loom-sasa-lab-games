import type { Vec2 } from '../types';

/** Fixed physics timestep (240 Hz) */
export const FIXED_DT = 1 / 240;

/** Max delta time per animation frame to prevent runaway on tab switch */
export const MAX_FRAME_DT = 0.05;

/** Logical coordinate system bounds ([-1, 1] x [-1, 1]) */
export const WORLD_HALF_SIZE = 1.0;

/** Launcher base position in logical world coordinates */
export const LAUNCHER_POS: Vec2 = { x: 0, y: 0.84 };

/** Horizontal rail half-width along y = LAUNCHER_POS.y (safely outside solar orbits <= 0.75) */
export const LAUNCHER_RAIL_HALF_WIDTH = 0.72;
export const LAUNCHER_RAIL_TICK_STEP = 0.08;

/** Muzzle offset along firing direction */
export const MUZZLE_OFFSET = 0.065;

/** Angle limits in degrees relative to straight up (-pi/2) */
export const MIN_ANGLE_DEG = -84;
export const MAX_ANGLE_DEG = 84;

/** Initial state for immediate visual affordance */
export const DEFAULT_ANGLE_DEG = 56;
export const DEFAULT_POWER = 0.45;

/** Standard ball logical radius */
export const BALL_RADIUS = 0.018;

/** Launch speed mapping from normalized power (0..1) */
export const MIN_SPEED = 0.45;
export const MAX_SPEED = 1.65;
export const SPEED_CURVE_EXP = 1.15;

/** Upper clamp for simulation speed (stability near singularities) */
export const MAX_SIM_SPEED = 5.5;
export const MAX_BH_SIM_SPEED = 14.0;

/** Caps & fade durations */
export const MAX_BALLS = 7;
export const MAX_TRAILS = 40;
export const MAX_TRAIL_POINTS = 1800;
export const MIN_TRAIL_DIST = 0.008;
export const FADE_TRAIL_LIFETIME = 2.5;
export const BALL_FADE_DURATION = 0.6;
export const TRAIL_FADE_DURATION = 2.0;
export const SUN_ABSORB_DURATION = 0.28;
export const BH_ABSORB_DURATION = 0.14;
export const BH_TRAIL_MIN_DIST = 0.004;

/** Out-of-bounds cleanup thresholds */
export const OOB_SOFT_RADIUS = 2.2;
export const OOB_SOFT_TIMEOUT = 3.0;
export const OOB_HARD_RADIUS = 3.5;
export const OOB_FADE_DURATION = 0.8;

/** Particle pool cap */
export const MAX_PARTICLES = 240;

/** Solar system interaction cooldowns */
export const RING_CROSS_COOLDOWN = 0.18;
export const PLANET_HIT_COOLDOWN = 0.08;
export const PLANET_BOUNCE_RESTITUTION = 0.72;
export const SOLAR_FADE_SPEED = 1 / 0.35;

/** Prediction trajectory parameters */
export const PREDICT_DURATION = 2.8;
export const PREDICT_DT = 1 / 120;
export const PREDICT_MAX_RADIUS = 1.85;
export const PREDICT_SAMPLE_SPACING = 0.055;

/** Control interaction tuning */
export const DIAL_GEAR_RATIO = 0.45;
export const DIAL_CLICK_STEP_DEG = 3;
export const DIAL_FALLBACK_RADIUS_PX = 18;
export const DIAL_FALLBACK_DEG_PER_PX = 0.35;

/** Audio limits & Canon progression timing */
export const MAX_AMBIENT_VOICES = 12;
export const CANON_CHORD_DURATION = 3.5;

/** Device pixel ratio cap */
export const MAX_DPR = 2;
