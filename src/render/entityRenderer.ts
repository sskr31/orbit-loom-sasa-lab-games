import { LAUNCHER_POS, LAUNCHER_RAIL_HALF_WIDTH, MUZZLE_OFFSET } from '../config/constants';
import { getBlackHoleShiftColor, getChargeColor, lerpColor, PALETTE, rgba } from '../config/palette';
import { worldRadiusToScreen, worldToScreen, type ViewportTransform } from '../physics/coordinates';
import { getDirectionFromAngle } from '../physics/gravity';
import type { Ball, Particle, PredictionResult } from '../types';
import type { GlowSpriteGetter } from './celestialRenderer';

export class EntityRenderer {
  public renderPrediction(
    ctx: CanvasRenderingContext2D,
    vp: ViewportTransform,
    prediction: PredictionResult,
    power: number,
    time: number
  ): void {
    const pts = prediction.points;
    if (pts.length < 2) return;

    const color = getChargeColor(power);
    const pulsePhase = (time * 3.2) % 1;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    for (let i = 1; i < pts.length; i += 1) {
      const progress = i / (pts.length - 1);
      const fade = Math.pow(1 - progress, 1.15);
      const wave = 0.75 + 0.25 * Math.sin((progress * 10 - pulsePhase * 2) * Math.PI);
      const pos = worldToScreen(pts[i], vp);
      const dotR = Math.max(1.2, vp.scale * (0.0085 - progress * 0.0045));

      ctx.fillStyle = rgba(color, fade * 0.32 * wave);
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, dotR * 2.1, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = rgba(lerpColor(color, PALETTE.white, 0.5), fade * 0.85 * wave);
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, dotR, 0, Math.PI * 2);
      ctx.fill();
    }

    // Small target ring when predicted path contacts the central body
    if (prediction.hitBody && prediction.hitPos) {
      const hitPx = worldToScreen(prediction.hitPos, vp);
      const ringR = worldRadiusToScreen(0.022 + Math.sin(time * 5) * 0.004, vp);
      ctx.strokeStyle = rgba(color, 0.65);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(hitPx.x, hitPx.y, ringR, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }

  public renderBalls(
    ctx: CanvasRenderingContext2D,
    vp: ViewportTransform,
    balls: Ball[],
    getGlowSprite: GlowSpriteGetter
  ): void {
    if (balls.length === 0) return;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    for (let i = 0; i < balls.length; i += 1) {
      const b = balls[i];
      let alpha = 1;
      let sizeScale = 1;

      let absorbStretch = 0;
      if (b.state === 'fading') {
        const t = Math.min(1, b.stateTimer / Math.max(0.05, b.absorbDuration));
        alpha = 1 - t;
        sizeScale = 1 - t * 0.35;
      } else if (b.state === 'absorbing') {
        const t = Math.min(1, b.stateTimer / Math.max(0.05, b.absorbDuration));
        if (b.absorbKind === 'bh') {
          alpha = 1 - t * t;
          sizeScale = 1.25 - t * 0.9;
          absorbStretch = 1.0;
        } else {
          alpha = 1 - t * t;
          sizeScale = 1 + Math.sin(t * Math.PI) * 0.5 - t * 0.6;
        }
      }

      if (alpha <= 0.01) continue;

      const pos = worldToScreen(b, vp);
      const speed = Math.hypot(b.vx, b.vy);
      if (b.insideHorizon) {
        absorbStretch = Math.max(absorbStretch, Math.min(1.4, speed * 0.28));
      }
      const baseR = worldRadiusToScreen(b.radius, vp) * sizeScale;
      const color =
        b.bhIntensity > 0.05
          ? lerpColor(b.colorHex, getBlackHoleShiftColor(b.bhIntensity), Math.min(1, b.bhIntensity * 1.15))
          : b.colorHex;

      // Soft outer halo sprite
      const sprite = getGlowSprite(color);
      const glowSize = baseR * (b.isComet ? 5.8 : b.insideHorizon ? 5.4 : 4.8);
      ctx.globalAlpha = alpha * (0.78 + b.bhIntensity * 0.22);
      ctx.drawImage(sprite, pos.x - glowSize * 0.5, pos.y - glowSize * 0.5, glowSize, glowSize);

      // Tidal stretching near black hole OR comet tail in solar system mode
      const stretch = Math.min(3.2, 1 + b.bhIntensity * 1.15 + absorbStretch + (b.isComet ? Math.min(0.65, speed * 0.25) : 0));
      const squash = 1 / Math.sqrt(Math.max(1, stretch));

      ctx.save();
      ctx.translate(pos.x, pos.y);
      ctx.rotate(Math.atan2(b.vy, b.vx));

      if (b.isComet && b.state === 'flying') {
        const tailLen = baseR * (3.2 + Math.min(3.4, speed * 1.4));
        const tailGrad = ctx.createLinearGradient(-tailLen, 0, 0, 0);
        tailGrad.addColorStop(0, rgba(color, 0));
        tailGrad.addColorStop(0.6, rgba(color, 0.35 * alpha));
        tailGrad.addColorStop(1, rgba(PALETTE.white, 0.72 * alpha));
        ctx.fillStyle = tailGrad;
        ctx.beginPath();
        ctx.moveTo(0, -baseR * 0.65);
        ctx.lineTo(-tailLen, 0);
        ctx.lineTo(0, baseR * 0.65);
        ctx.closePath();
        ctx.fill();
      }

      ctx.fillStyle = rgba(color, 0.9 * alpha);
      ctx.beginPath();
      ctx.ellipse(0, 0, baseR * stretch, baseR * squash, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = rgba(PALETTE.white, 0.96 * alpha);
      ctx.beginPath();
      ctx.ellipse(baseR * 0.1 * stretch, 0, baseR * 0.58 * stretch, baseR * 0.52 * squash, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    ctx.restore();
  }

  public renderParticles(
    ctx: CanvasRenderingContext2D,
    vp: ViewportTransform,
    particles: Particle[],
    getGlowSprite: GlowSpriteGetter
  ): void {
    if (particles.length === 0) return;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    for (let i = 0; i < particles.length; i += 1) {
      const p = particles[i];
      const t = Math.min(1, p.life / Math.max(0.01, p.maxLife));
      const alpha = (1 - t) * (1 - t);
      const pos = worldToScreen(p, vp);

      if (p.kind === 'ring') {
        const r = worldRadiusToScreen(p.size, vp);
        ctx.strokeStyle = rgba(p.colorHex, alpha * 0.65);
        ctx.lineWidth = Math.max(1.2, (1 - t) * 3.6);
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, r, 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.kind === 'glow') {
        const size = worldRadiusToScreen(p.size, vp) * (3.6 - t * 1.4);
        ctx.globalAlpha = alpha * 0.9;
        ctx.drawImage(getGlowSprite(p.colorHex), pos.x - size * 0.5, pos.y - size * 0.5, size, size);
        ctx.globalAlpha = 1;
      } else {
        const tailLen = Math.max(2, worldRadiusToScreen(p.size, vp) * 1.6);
        const ang = Math.atan2(p.vy, p.vx);
        ctx.strokeStyle = rgba(p.colorHex, alpha * 0.92);
        ctx.lineWidth = Math.max(1.4, worldRadiusToScreen(p.size * 0.55, vp));
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(pos.x, pos.y);
        ctx.lineTo(pos.x - Math.cos(ang) * tailLen, pos.y - Math.sin(ang) * tailLen);
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  public renderLauncher(
    ctx: CanvasRenderingContext2D,
    vp: ViewportTransform,
    angleDeg: number,
    power: number,
    recoil: number,
    getGlowSprite: GlowSpriteGetter,
    launcherX = 0,
    isDraggingRail = false
  ): void {
    const railLeft = worldToScreen({ x: -LAUNCHER_RAIL_HALF_WIDTH, y: LAUNCHER_POS.y }, vp);
    const railRight = worldToScreen({ x: LAUNCHER_RAIL_HALF_WIDTH, y: LAUNCHER_POS.y }, vp);
    const railCenter = worldToScreen({ x: 0, y: LAUNCHER_POS.y }, vp);
    const base = worldToScreen({ x: launcherX, y: LAUNCHER_POS.y }, vp);
    const dir = getDirectionFromAngle(angleDeg);
    const rot = Math.atan2(dir.y, dir.x);
    const chargeHex = getChargeColor(power);
    const scale = vp.scale;
    const recoilOffset = recoil * scale * 0.032;

    // Horizontal holographic slide rail along y = LAUNCHER_POS.y
    ctx.save();
    const railAlpha = isDraggingRail ? 0.72 : 0.36;
    const railHalfH = Math.max(2.5, scale * 0.0085);

    // Subtle glowing rail track fill
    const trackGrad = ctx.createLinearGradient(railLeft.x, 0, railRight.x, 0);
    trackGrad.addColorStop(0, rgba(PALETTE.cyan, 0.08));
    trackGrad.addColorStop(0.5, rgba(PALETTE.cyan, isDraggingRail ? 0.24 : 0.14));
    trackGrad.addColorStop(1, rgba(PALETTE.cyan, 0.08));
    ctx.fillStyle = trackGrad;
    ctx.fillRect(railLeft.x, railLeft.y - railHalfH, railRight.x - railLeft.x, railHalfH * 2);

    // Upper & lower fine neon rail lines
    ctx.strokeStyle = rgba(PALETTE.cyan, railAlpha);
    ctx.lineWidth = isDraggingRail ? 1.5 : 1.1;
    ctx.beginPath();
    ctx.moveTo(railLeft.x, railLeft.y - railHalfH);
    ctx.lineTo(railRight.x, railRight.y - railHalfH);
    ctx.moveTo(railLeft.x, railLeft.y + railHalfH);
    ctx.lineTo(railRight.x, railRight.y + railHalfH);
    ctx.stroke();

    // Active energy highlight segment from center to launcher
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = rgba(chargeHex, isDraggingRail ? 0.65 : 0.34);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(railCenter.x, railCenter.y);
    ctx.lineTo(base.x, base.y);
    ctx.stroke();
    ctx.restore();

    // Tick notches & center marker along rail
    const tickCount = 12;
    for (let i = 0; i <= tickCount; i += 1) {
      const t = i / tickCount;
      const tx = railLeft.x + (railRight.x - railLeft.x) * t;
      const isEnd = i === 0 || i === tickCount;
      const isMid = i === tickCount / 2;
      const h = isEnd ? railHalfH * 2.2 : isMid ? railHalfH * 1.8 : railHalfH * 0.9;
      ctx.strokeStyle = rgba(
        isMid ? PALETTE.magenta : PALETTE.cyan,
        isEnd || isMid ? (isDraggingRail ? 0.85 : 0.55) : 0.28
      );
      ctx.lineWidth = isEnd || isMid ? 1.6 : 1;
      ctx.beginPath();
      ctx.moveTo(tx, railLeft.y - h);
      ctx.lineTo(tx, railLeft.y + h);
      ctx.stroke();
    }
    ctx.restore();

    // Fixed holographic base ring
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const baseGlow = scale * (isDraggingRail ? 0.24 : 0.19);
    ctx.globalAlpha = (isDraggingRail ? 0.42 : 0.28) + power * 0.16;
    ctx.drawImage(getGlowSprite(chargeHex), base.x - baseGlow * 0.5, base.y - baseGlow * 0.5, baseGlow, baseGlow);
    ctx.globalAlpha = 1;
    ctx.restore();

    ctx.save();
    ctx.translate(base.x, base.y);

    // Subtle left/right slide chevron affordance on carriage flanks
    const chevOff = scale * 0.062;
    const chevSize = scale * 0.014;
    ctx.strokeStyle = rgba(PALETTE.cyan, isDraggingRail ? 0.9 : 0.48);
    ctx.lineWidth = 1.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    // Left chevron (<)
    ctx.moveTo(-chevOff + chevSize * 0.5, -chevSize);
    ctx.lineTo(-chevOff - chevSize * 0.5, 0);
    ctx.lineTo(-chevOff + chevSize * 0.5, chevSize);
    // Right chevron (>)
    ctx.moveTo(chevOff - chevSize * 0.5, -chevSize);
    ctx.lineTo(chevOff + chevSize * 0.5, 0);
    ctx.lineTo(chevOff - chevSize * 0.5, chevSize);
    ctx.stroke();

    // Base pedestal
    ctx.fillStyle = rgba(PALETTE.bgMid, 0.92);
    ctx.strokeStyle = rgba(isDraggingRail ? PALETTE.white : PALETTE.cyan, isDraggingRail ? 0.85 : 0.55);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, scale * 0.046, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Small outer calibration arc
    ctx.strokeStyle = rgba(chargeHex, 0.38);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, scale * 0.068, -Math.PI * 0.95, -Math.PI * 0.05);
    ctx.stroke();

    // Rotating laser cannon barrel with spring recoil
    ctx.rotate(rot);
    ctx.translate(-recoilOffset, 0);

    const barrelLen = scale * MUZZLE_OFFSET;
    const barrelW = scale * 0.028;

    // Side rails
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = rgba(PALETTE.cyan, 0.72);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(-scale * 0.018, -barrelW * 0.65, barrelLen + scale * 0.018, barrelW * 1.3, scale * 0.008);
    ctx.fill();
    ctx.stroke();

    // Glowing plasma core strip inside barrel
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = rgba(chargeHex, 0.72 + power * 0.25);
    ctx.beginPath();
    ctx.roundRect(-scale * 0.006, -barrelW * 0.28, (barrelLen - scale * 0.004) * (0.42 + power * 0.58), barrelW * 0.56, scale * 0.004);
    ctx.fill();

    // Muzzle flash cone when recoiling
    if (recoil > 0.1) {
      const flashR = scale * (0.04 + recoil * 0.055);
      const flashSprite = getGlowSprite(lerpColor(chargeHex, PALETTE.white, 0.5));
      ctx.globalAlpha = recoil * 0.95;
      ctx.drawImage(flashSprite, barrelLen - flashR * 0.5, -flashR * 0.5, flashR, flashR);
    }
    ctx.restore();

    // Pivot core dot
    ctx.fillStyle = chargeHex;
    ctx.beginPath();
    ctx.arc(0, 0, scale * 0.015, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.white;
    ctx.beginPath();
    ctx.arc(0, 0, scale * 0.006, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
}
