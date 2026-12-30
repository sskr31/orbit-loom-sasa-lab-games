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

/** D Lydian frequencies across two octaves for harmonious ambient chords */
export const LYDIAN_SCALE_HZ: readonly number[] = [
  293.66, // D4
  329.63, // E4
  369.99, // F#4
  415.3,  // G#4
  440.0,  // A4
  493.88, // B4
  554.37, // C#5
  587.33, // D5
  659.25, // E5
  739.99, // F#5
  830.61, // G#5
  880.0,  // A5
  987.77, // B5
  1108.73, // C#6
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
