import type { CelestialBodyConfig, CelestialMode, PlanetConfig } from '../types';

export const CELESTIAL_CONFIGS: Record<CelestialMode, CelestialBodyConfig> = {
  sun: {
    mode: 'sun',
    bodyRadius: 0.12,
    mu: 0.75,
    softening: 0.03,
  },
  jupiter: {
    mode: 'jupiter',
    bodyRadius: 0.2,
    mu: 1.35,
    softening: 0.04,
    bounceRestitution: 0.78,
    minBounceSpeed: 0.28,
    tangentRetention: 0.98,
  },
  blackhole: {
    mode: 'blackhole',
    bodyRadius: 0.028,    // Singularity vanish core
    horizonRadius: 0.28,  // Event horizon (2x enlarged capture zone)
    grRadius: 0.14,       // Effective GR radius preserving outer precession orbits
    photonRadius: 0.36,   // Glowing photon ring just outside the horizon
    iscoRadius: 0.52,     // Outer accretion guide (fits cleanly below launcher at 0.84)
    accretionRadius: 0.52,
    mu: 0.72,
    softening: 0.025,
    maxTangentSpeed: 2.3,
  },
  solar: {
    mode: 'solar',
    bodyRadius: 0.1,
    mu: 0.75,
    softening: 0.03,
  },
};

/**
 * Stylized 6-planet solar system fitting cleanly inside launcher radius (0.84).
 * Bell notes follow D Lydian (F#6, E6, C#6, B5, A5, F#5) so crossings harmonize
 * naturally with the ambient synth.
 */
export const PLANET_CONFIGS: PlanetConfig[] = [
  {
    index: 0,
    orbitR: 0.2,
    radius: 0.018,
    angularSpeed: 1.26,
    initialAngle: -0.65,
    colorHex: '#22d3ee',
    accentHex: '#a5f3fc',
    noteHz: 1479.98, // F#6
  },
  {
    index: 1,
    orbitR: 0.3,
    radius: 0.024,
    angularSpeed: 0.9,
    initialAngle: 1.15,
    colorHex: '#fbbf24',
    accentHex: '#fef08a',
    noteHz: 1318.51, // E6
  },
  {
    index: 2,
    orbitR: 0.41,
    radius: 0.027,
    angularSpeed: 0.66,
    initialAngle: 2.75,
    colorHex: '#34d399',
    accentHex: '#a7f3d0',
    noteHz: 1108.73, // C#6
  },
  {
    index: 3,
    orbitR: 0.53,
    radius: 0.022,
    angularSpeed: 0.48,
    initialAngle: -2.15,
    colorHex: '#fb7185',
    accentHex: '#fecdd3',
    noteHz: 987.77, // B5
  },
  {
    index: 4,
    orbitR: 0.65,
    radius: 0.034,
    angularSpeed: 0.34,
    initialAngle: 0.35,
    colorHex: '#f59e0b',
    accentHex: '#e879f9',
    ringColorHex: '#e879f9',
    noteHz: 880.0, // A5
  },
  {
    index: 5,
    orbitR: 0.75,
    radius: 0.026,
    angularSpeed: 0.225,
    initialAngle: -1.35,
    colorHex: '#a78bfa',
    accentHex: '#ddd6fe',
    noteHz: 739.99, // F#5
  },
];

export const MODE_ORDER: CelestialMode[] = ['sun', 'jupiter', 'blackhole', 'solar'];
