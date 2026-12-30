import { FADE_TRAIL_LIFETIME } from '../config/constants';
import { getBlackHoleShiftColor, lerpColor, PALETTE, rgba } from '../config/palette';
import { worldToScreen, type ViewportTransform } from '../physics/coordinates';
import type { Trail, TrailMode } from '../types';

/**
 * Draws glowing neon trails using additive blending and layered strokes
 * instead of slow Canvas shadowBlur filters.
 */
export class TrailRenderer {
  public render(
    ctx: CanvasRenderingContext2D,
    vp: ViewportTransform,
    trails: Trail[],
    trailMode: TrailMode
  ): void {
    if (trails.length === 0) return;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (let i = 0; i < trails.length; i += 1) {
      const trail = trails[i];
      const pts = trail.points;
      if (pts.length < 2 || trail.alpha <= 0.01) continue;

      if (trailMode === 'accumulate') {
        this.renderAccumulatedTrail(ctx, vp, trail);
      } else {
        this.renderFadeTrail(ctx, vp, trail);
      }
    }

    ctx.restore();
  }

  private renderAccumulatedTrail(
    ctx: CanvasRenderingContext2D,
    vp: ViewportTransform,
    trail: Trail
  ): void {
    const pts = trail.points;
    const baseAlpha = trail.alpha;
    const outerWidth = Math.max(4.5, vp.scale * 0.016);
    const coreWidth = Math.max(1.4, vp.scale * 0.005);

    // Check if any point has significant black hole proximity shift
    let maxBh = 0;
    for (let i = 0; i < pts.length; i += 4) {
      if (pts[i].bhIntensity > maxBh) maxBh = pts[i].bhIntensity;
    }

    if (maxBh < 0.08) {
      // Fast whole-polyline 3-pass neon stroke
      ctx.beginPath();
      const first = worldToScreen(pts[0], vp);
      ctx.moveTo(first.x, first.y);
      for (let i = 1; i < pts.length; i += 1) {
        const p = worldToScreen(pts[i], vp);
        ctx.lineTo(p.x, p.y);
      }

      ctx.strokeStyle = rgba(trail.baseHex, 0.2 * baseAlpha);
      ctx.lineWidth = outerWidth;
      ctx.stroke();

      ctx.strokeStyle = rgba(trail.baseHex, 0.52 * baseAlpha);
      ctx.lineWidth = outerWidth * 0.5;
      ctx.stroke();

      ctx.strokeStyle = rgba(lerpColor(trail.baseHex, PALETTE.white, 0.65), 0.72 * baseAlpha);
      ctx.lineWidth = coreWidth;
      ctx.stroke();
      return;
    }

    // Chunked strokes when black hole blue -> purple -> white shift is active
    const chunkSize = 8;
    for (let i = 0; i < pts.length - 1; i += chunkSize) {
      const end = Math.min(pts.length - 1, i + chunkSize);
      let bhSum = 0;
      let count = 0;
      for (let k = i; k <= end; k += 1) {
        bhSum += pts[k].bhIntensity;
        count += 1;
      }
      const avgBh = bhSum / count;
      const color = avgBh > 0.05 ? lerpColor(trail.baseHex, getBlackHoleShiftColor(avgBh), Math.min(1, avgBh * 1.15)) : trail.baseHex;

      ctx.beginPath();
      const startPt = worldToScreen(pts[i], vp);
      ctx.moveTo(startPt.x, startPt.y);
      for (let k = i + 1; k <= end; k += 1) {
        const p = worldToScreen(pts[k], vp);
        ctx.lineTo(p.x, p.y);
      }

      ctx.strokeStyle = rgba(color, (0.22 + avgBh * 0.14) * baseAlpha);
      ctx.lineWidth = outerWidth * (1 + avgBh * 0.25);
      ctx.stroke();

      ctx.strokeStyle = rgba(lerpColor(color, PALETTE.white, 0.45 + avgBh * 0.35), (0.68 + avgBh * 0.2) * baseAlpha);
      ctx.lineWidth = coreWidth * (1 + avgBh * 0.3);
      ctx.stroke();
    }
  }

  private renderFadeTrail(
    ctx: CanvasRenderingContext2D,
    vp: ViewportTransform,
    trail: Trail
  ): void {
    const pts = trail.points;
    const baseAlpha = trail.alpha;
    const maxGlowW = Math.max(5.5, vp.scale * 0.02);
    const maxCoreW = Math.max(1.8, vp.scale * 0.0065);
    const chunkSize = 4;

    for (let i = 0; i < pts.length - 1; i += chunkSize) {
      const end = Math.min(pts.length - 1, i + chunkSize);
      const mid = pts[Math.floor((i + end) * 0.5)];
      const life = 1 - mid.age / FADE_TRAIL_LIFETIME;
      if (life <= 0.01) continue;

      const alphaFactor = life * life * baseAlpha;
      const color =
        mid.bhIntensity > 0.05
          ? lerpColor(trail.baseHex, getBlackHoleShiftColor(mid.bhIntensity), Math.min(1, mid.bhIntensity * 1.15))
          : trail.baseHex;

      ctx.beginPath();
      const s = worldToScreen(pts[i], vp);
      ctx.moveTo(s.x, s.y);
      for (let k = i + 1; k <= end; k += 1) {
        const p = worldToScreen(pts[k], vp);
        ctx.lineTo(p.x, p.y);
      }

      ctx.strokeStyle = rgba(color, 0.3 * alphaFactor);
      ctx.lineWidth = maxGlowW * (0.35 + life * 0.65);
      ctx.stroke();

      ctx.strokeStyle = rgba(lerpColor(color, PALETTE.white, 0.55), 0.85 * alphaFactor);
      ctx.lineWidth = maxCoreW * (0.3 + life * 0.7);
      ctx.stroke();
    }
  }
}
