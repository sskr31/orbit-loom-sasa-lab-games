import { PALETTE, rgba } from '../config/palette';
import type { ViewportTransform } from '../physics/coordinates';

interface Star {
  x: number;
  y: number;
  size: number;
  alpha: number;
  phase: number;
  speed: number;
  color: string;
}

/** Simple deterministic PRNG so starfield looks curated across resizes */
function createSeededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

export class BackgroundLayer {
  private cacheCanvas: HTMLCanvasElement;
  private cacheCtx: CanvasRenderingContext2D;
  private cachedW = 0;
  private cachedH = 0;
  private cachedDpr = 0;
  private stars: Star[] = [];

  constructor() {
    this.cacheCanvas = document.createElement('canvas');
    const ctx = this.cacheCanvas.getContext('2d');
    if (!ctx) throw new Error('Failed to create offscreen background context');
    this.cacheCtx = ctx;
  }

  public ensureCache(vp: ViewportTransform, dpr: number): void {
    const targetW = Math.max(1, Math.round(vp.width * dpr));
    const targetH = Math.max(1, Math.round(vp.height * dpr));
    if (this.cachedW === targetW && this.cachedH === targetH && this.cachedDpr === dpr) {
      return;
    }
    this.cachedW = targetW;
    this.cachedH = targetH;
    this.cachedDpr = dpr;
    this.cacheCanvas.width = targetW;
    this.cacheCanvas.height = targetH;

    const ctx = this.cacheCtx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Deep space radial backdrop
    const maxR = Math.hypot(vp.width, vp.height) * 0.65;
    const bgGrad = ctx.createRadialGradient(
      vp.centerX,
      vp.centerY,
      maxR * 0.04,
      vp.centerX,
      vp.centerY,
      maxR
    );
    bgGrad.addColorStop(0, PALETTE.bgNebula);
    bgGrad.addColorStop(0.42, PALETTE.bgMid);
    bgGrad.addColorStop(1, PALETTE.bgDeep);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, vp.width, vp.height);

    // Subtle colored nebula clouds
    const drawNebula = (cx: number, cy: number, radius: number, hex: string, alpha: number): void => {
      const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
      grad.addColorStop(0, rgba(hex, alpha));
      grad.addColorStop(0.55, rgba(hex, alpha * 0.35));
      grad.addColorStop(1, rgba(hex, 0));
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fill();
    };

    drawNebula(vp.centerX - vp.scale * 0.65, vp.centerY - vp.scale * 0.55, vp.scale * 1.15, PALETTE.cyan, 0.085);
    drawNebula(vp.centerX + vp.scale * 0.72, vp.centerY - vp.scale * 0.32, vp.scale * 1.05, PALETTE.magenta, 0.08);
    drawNebula(vp.centerX + vp.scale * 0.12, vp.centerY + vp.scale * 0.8, vp.scale * 0.95, PALETTE.violet, 0.07);

    // Fine hologram Cartesian grid
    const gridStep = vp.scale * 0.25;
    if (gridStep >= 18) {
      ctx.strokeStyle = rgba(PALETTE.cyan, 0.045);
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = vp.centerX % gridStep; x <= vp.width; x += gridStep) {
        const px = Math.round(x) + 0.5;
        ctx.moveTo(px, 0);
        ctx.lineTo(px, vp.height);
      }
      for (let y = vp.centerY % gridStep; y <= vp.height; y += gridStep) {
        const py = Math.round(y) + 0.5;
        ctx.moveTo(0, py);
        ctx.lineTo(vp.width, py);
      }
      ctx.stroke();
    }

    // Subtle polar hologram guide circles centered on the body
    const guideRadii = [0.5, 1.0, 1.45];
    for (let i = 0; i < guideRadii.length; i += 1) {
      const r = guideRadii[i] * vp.scale;
      ctx.strokeStyle = rgba(i === 1 ? PALETTE.cyan : PALETTE.violet, i === 1 ? 0.095 : 0.05);
      ctx.lineWidth = i === 1 ? 1.2 : 1;
      if (i === 1) ctx.setLineDash([4, 8]);
      else ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(vp.centerX, vp.centerY, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // Crosshair hairlines at world origin
    ctx.strokeStyle = rgba(PALETTE.cyan, 0.08);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, Math.round(vp.centerY) + 0.5);
    ctx.lineTo(vp.width, Math.round(vp.centerY) + 0.5);
    ctx.moveTo(Math.round(vp.centerX) + 0.5, 0);
    ctx.lineTo(Math.round(vp.centerX) + 0.5, vp.height);
    ctx.stroke();

    // Generate deterministic starfield
    const rand = createSeededRandom(20261230);
    const starCount = Math.min(180, Math.max(85, Math.round((vp.width * vp.height) / 6500)));
    const starColors = [PALETTE.white, '#bae6fd', '#f5d0fe', '#fef3c7'];
    this.stars = [];
    for (let i = 0; i < starCount; i += 1) {
      const x = rand() * vp.width;
      const y = rand() * vp.height;
      const size = 0.6 + Math.pow(rand(), 2.6) * 2.0;
      const alpha = 0.25 + rand() * 0.65;
      const color = starColors[Math.floor(rand() * starColors.length)];
      this.stars.push({
        x,
        y,
        size,
        alpha,
        phase: rand() * Math.PI * 2,
        speed: 0.7 + rand() * 1.9,
        color,
      });

      // Bake static dim base star directly onto cache
      ctx.fillStyle = rgba(color, alpha * 0.7);
      ctx.beginPath();
      ctx.arc(x, y, size * 0.85, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  public render(ctx: CanvasRenderingContext2D, vp: ViewportTransform, dpr: number, time: number): void {
    this.ensureCache(vp, dpr);
    ctx.drawImage(this.cacheCanvas, 0, 0, vp.width, vp.height);

    // Lightweight animated twinkle overlay for brightest stars only
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < this.stars.length; i += 3) {
      const s = this.stars[i];
      const twinkle = 0.5 + 0.5 * Math.sin(time * s.speed + s.phase);
      const a = s.alpha * twinkle * 0.7;
      if (a < 0.08) continue;
      ctx.fillStyle = rgba(s.color, a);
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.size * (0.9 + twinkle * 0.5), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}
