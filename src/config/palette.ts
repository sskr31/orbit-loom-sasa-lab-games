export const PALETTE = {
  bgDeep: '#030712',
  bgMid: '#070d1f',
  bgNebula: '#120b29',
  cyan: '#22d3ee',
  blue: '#60a5fa',
  violet: '#a78bfa',
  magenta: '#e879f9',
  coral: '#fb7185',
  amber: '#fbbf24',
  mint: '#34d399',
  white: '#f8fafc',
  bhBlue: '#38bdf8',
  bhPurple: '#a855f7',
  bhWhite: '#f8fafc',
  sunCore: '#fef9c3',
  sunInner: '#fbbf24',
  sunOuter: '#f97316',
} as const;

export const TRAIL_CYCLE_COLORS: readonly string[] = [
  PALETTE.cyan,
  PALETTE.blue,
  PALETTE.violet,
  PALETTE.magenta,
  PALETTE.coral,
  PALETTE.amber,
  PALETTE.mint,
];

export interface ChordVoicing {
  name: string;
  rootHz: number;
  notesHz: readonly number[];
}

/**
 * Pachelbel's Canon in D progression (D -> A -> Bm -> F#m -> G -> D -> G -> A).
 * Each chord provides 7 consonant harmonic tones across two octaves so multiple
 * orbiting balls and solar orbit-ring bells always weave lush harmonies.
 */
export const CANON_PROGRESSION: readonly ChordVoicing[] = [
  {
    name: 'D',
    rootHz: 146.83, // D3
    notesHz: [293.66, 369.99, 440.0, 587.33, 739.99, 880.0, 1174.66], // D4 F#4 A4 D5 F#5 A5 D6
  },
  {
    name: 'A',
    rootHz: 110.0, // A2
    notesHz: [220.0, 277.18, 329.63, 440.0, 554.37, 659.25, 880.0], // A3 C#4 E4 A4 C#5 E5 A5
  },
  {
    name: 'Bm',
    rootHz: 123.47, // B2
    notesHz: [246.94, 293.66, 369.99, 493.88, 587.33, 739.99, 987.77], // B3 D4 F#4 B4 D5 F#5 B5
  },
  {
    name: 'F#m',
    rootHz: 92.5, // F#2
    notesHz: [185.0, 220.0, 277.18, 369.99, 440.0, 554.37, 739.99], // F#3 A3 C#4 F#4 A4 C#5 F#5
  },
  {
    name: 'G',
    rootHz: 98.0, // G2
    notesHz: [196.0, 246.94, 293.66, 392.0, 493.88, 587.33, 783.99], // G3 B3 D4 G4 B4 D5 G5
  },
  {
    name: 'D',
    rootHz: 146.83, // D3
    notesHz: [293.66, 369.99, 440.0, 587.33, 739.99, 880.0, 1174.66], // D4 F#4 A4 D5 F#5 A5 D6
  },
  {
    name: 'G',
    rootHz: 98.0, // G2
    notesHz: [196.0, 246.94, 293.66, 392.0, 493.88, 587.33, 783.99], // G3 B3 D4 G4 B4 D5 G5
  },
  {
    name: 'A',
    rootHz: 110.0, // A2
    notesHz: [220.0, 277.18, 329.63, 440.0, 554.37, 659.25, 880.0], // A3 C#4 E4 A4 C#5 E5 A5
  },
];

interface Rgb {
  r: number;
  g: number;
  b: number;
}

const RGB_CACHE = new Map<string, Rgb>();

export function hexToRgb(hex: string): Rgb {
  const cached = RGB_CACHE.get(hex);
  if (cached) return cached;
  const normalized = hex.replace('#', '');
  const value = Number.parseInt(normalized, 16);
  const rgb: Rgb = {
    r: (value >> 16) & 255,
    g: (value >> 8) & 255,
    b: value & 255,
  };
  RGB_CACHE.set(hex, rgb);
  return rgb;
}

export function rgbToHex(r: number, g: number, b: number): string {
  const clampByte = (v: number): number => Math.max(0, Math.min(255, Math.round(v)));
  const toHex = (v: number): string => clampByte(v).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function rgba(hex: string, alpha: number): string {
  const { r, g, b } = hexToRgb(hex);
  const a = Math.max(0, Math.min(1, alpha));
  return `rgba(${r}, ${g}, ${b}, ${a.toFixed(3)})`;
}

export function lerpColor(hexA: string, hexB: string, t: number): string {
  const k = Math.max(0, Math.min(1, t));
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  return rgbToHex(a.r + (b.r - a.r) * k, a.g + (b.g - a.g) * k, a.b + (b.b - a.b) * k);
}

/**
 * Charge bar color interpolation:
 * 0.0 -> cyan (#22d3ee), 0.5 -> amber (#fbbf24), 1.0 -> magenta (#e879f9)
 */
export function getChargeColor(power: number): string {
  const p = Math.max(0, Math.min(1, power));
  if (p <= 0.5) {
    return lerpColor(PALETTE.cyan, PALETTE.amber, p * 2);
  }
  return lerpColor(PALETTE.amber, PALETTE.magenta, (p - 0.5) * 2);
}

/**
 * Black hole proximity color shift:
 * 0.0 -> blue (#38bdf8), 0.55 -> purple (#a855f7), 1.0 -> white (#f8fafc)
 */
export function getBlackHoleShiftColor(intensity: number): string {
  const k = Math.max(0, Math.min(1, intensity));
  if (k <= 0.55) {
    return lerpColor(PALETTE.bhBlue, PALETTE.bhPurple, k / 0.55);
  }
  return lerpColor(PALETTE.bhPurple, PALETTE.bhWhite, (k - 0.55) / 0.45);
}

export function getTrailColor(index: number): string {
  const len = TRAIL_CYCLE_COLORS.length;
  return TRAIL_CYCLE_COLORS[((index % len) + len) % len];
}
