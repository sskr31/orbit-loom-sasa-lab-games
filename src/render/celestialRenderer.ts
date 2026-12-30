import { CELESTIAL_CONFIGS } from '../config/celestial';
import { PALETTE, rgba } from '../config/palette';
import { worldRadiusToScreen, worldToScreen, type ViewportTransform } from '../physics/coordinates';
import { getPlanetPosition } from '../physics/solarSystem';
import type { CelestialMode, Planet, RingRipple } from '../types';

export type GlowSpriteGetter = (hex: string) => HTMLCanvasElement;

export class CelestialRenderer {
  public renderSolarRings(
    ctx: CanvasRenderingContext2D,
    vp: ViewportTransform,
    planets: Planet[],
    ripples: RingRipple[],
    solarFade: number,
    time: number
  ): void {
    if (solarFade <= 0.01) return;

    ctx.save();
    // Highlight rings that currently have an active ripple
    const ringBoost = new Float32Array(planets.length);
    for (let i = 0; i < ripples.length; i += 1) {
      const rp = ripples[i];
      const t = rp.life / rp.maxLife;
      const strength = Math.max(0, 1 - t);
      if (rp.ringIndex >= 0 && rp.ringIndex < ringBoost.length) {
        ringBoost[rp.ringIndex] = Math.max(ringBoost[rp.ringIndex], strength);
      }
    }

    for (let i = 0; i < planets.length; i += 1) {
      const planet = planets[i];
      const rPx = worldRadiusToScreen(planet.orbitR, vp);
      const boost = ringBoost[i];
      const baseAlpha = 0.24 + 0.05 * Math.sin(time * 0.9 + i * 0.8);

      ctx.strokeStyle = rgba(planet.colorHex, (baseAlpha + boost * 0.55) * solarFade);
      ctx.lineWidth = 1.1 + boost * 2.2;
      ctx.beginPath();
      ctx.arc(vp.centerX, vp.centerY, rPx, 0, Math.PI * 2);
      ctx.stroke();

      if (boost > 0.05) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = rgba(PALETTE.white, boost * 0.35 * solarFade);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(vp.centerX, vp.centerY, rPx, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    // Expanding crossing ripple points on rings
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < ripples.length; i += 1) {
      const rp = ripples[i];
      const t = rp.life / rp.maxLife;
      const alpha = (1 - t) * (1 - t) * 0.78 * solarFade;
      const pos = worldToScreen({ x: rp.x, y: rp.y }, vp);
      const radius = worldRadiusToScreen(0.015 + t * 0.09, vp);
      ctx.strokeStyle = rgba(rp.colorHex, alpha);
      ctx.lineWidth = 1.6 * (1 - t * 0.6);
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, radius, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }

  public renderCentralBody(
    ctx: CanvasRenderingContext2D,
    vp: ViewportTransform,
    mode: CelestialMode,
    time: number,
    pulse: number,
    getGlowSprite: GlowSpriteGetter
  ): void {
    const cfg = CELESTIAL_CONFIGS[mode];
    const baseR = worldRadiusToScreen(cfg.bodyRadius, vp);
    const pulseScale = 1 + pulse * 0.09 + Math.sin(time * 2.2) * 0.015;
    const r = baseR * pulseScale;

    if (mode === 'sun' || mode === 'solar') {
      this.drawSun(ctx, vp, r, time, pulse, getGlowSprite);
    } else if (mode === 'jupiter') {
      this.drawJupiter(ctx, vp, r, time, pulse, getGlowSprite);
    } else {
      this.drawBlackHole(ctx, vp, r, time, pulse, getGlowSprite);
    }
  }

  public renderPlanets(
    ctx: CanvasRenderingContext2D,
    vp: ViewportTransform,
    planets: Planet[],
    solarFade: number,
    time: number,
    getGlowSprite: GlowSpriteGetter
  ): void {
    if (solarFade <= 0.01) return;

    ctx.save();
    for (let i = 0; i < planets.length; i += 1) {
      const planet = planets[i];
      const pos = worldToScreen(getPlanetPosition(planet), vp);
      const pScale = 1 + planet.pulse * 0.45;
      const r = worldRadiusToScreen(planet.radius, vp) * pScale;

      // Soft outer glow
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = (0.62 + planet.pulse * 0.38) * solarFade;
      const glowSize = r * (4.2 + planet.pulse * 2.2);
      const sprite = getGlowSprite(planet.colorHex);
      ctx.drawImage(sprite, pos.x - glowSize * 0.5, pos.y - glowSize * 0.5, glowSize, glowSize);
      ctx.restore();

      // Back half of ring if ringed planet
      if (planet.ringColorHex) {
        this.drawPlanetRing(ctx, pos.x, pos.y, r, planet.ringColorHex, solarFade, true, time);
      }

      // Solid stylized sphere
      const sphereGrad = ctx.createRadialGradient(
        pos.x - r * 0.32,
        pos.y - r * 0.32,
        r * 0.1,
        pos.x,
        pos.y,
        r
      );
      sphereGrad.addColorStop(0, rgba(PALETTE.white, 0.95 * solarFade));
      sphereGrad.addColorStop(0.35, rgba(planet.accentHex, 0.95 * solarFade));
      sphereGrad.addColorStop(0.8, rgba(planet.colorHex, 0.98 * solarFade));
      sphereGrad.addColorStop(1, rgba('#0b1120', 0.92 * solarFade));

      ctx.fillStyle = sphereGrad;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, r, 0, Math.PI * 2);
      ctx.fill();

      // Rim highlight
      ctx.strokeStyle = rgba(planet.accentHex, (0.48 + planet.pulse * 0.4) * solarFade);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, r, 0, Math.PI * 2);
      ctx.stroke();

      // Front half of ring if ringed planet
      if (planet.ringColorHex) {
        this.drawPlanetRing(ctx, pos.x, pos.y, r, planet.ringColorHex, solarFade, false, time);
      }
    }
    ctx.restore();
  }

  private drawPlanetRing(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    r: number,
    ringHex: string,
    alpha: number,
    backHalf: boolean,
    time: number
  ): void {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-0.42 + Math.sin(time * 0.25) * 0.04);
    ctx.strokeStyle = rgba(ringHex, (backHalf ? 0.38 : 0.72) * alpha);
    ctx.lineWidth = Math.max(1.5, r * 0.22);
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.95, r * 0.56, 0, backHalf ? Math.PI : 0, backHalf ? Math.PI * 2 : Math.PI);
    ctx.stroke();
    ctx.restore();
  }

  private drawSun(
    ctx: CanvasRenderingContext2D,
    vp: ViewportTransform,
    r: number,
    time: number,
    pulse: number,
    getGlowSprite: GlowSpriteGetter
  ): void {
    const cx = vp.centerX;
    const cy = vp.centerY;

    // Multi-layer corona via pre-baked radial sprites
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const outerSize = r * (6.2 + pulse * 1.1 + Math.sin(time * 1.7) * 0.25);
    ctx.globalAlpha = 0.42 + pulse * 0.2;
    ctx.drawImage(getGlowSprite(PALETTE.sunOuter), cx - outerSize * 0.5, cy - outerSize * 0.5, outerSize, outerSize);

    const midSize = r * (4.1 + pulse * 0.65);
    ctx.globalAlpha = 0.62;
    ctx.drawImage(getGlowSprite(PALETTE.amber), cx - midSize * 0.5, cy - midSize * 0.5, midSize, midSize);

    // Rotating subtle plasma flare arcs
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(time * 0.28);
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2;
      ctx.strokeStyle = rgba(i % 2 === 0 ? PALETTE.amber : PALETTE.coral, 0.2 + pulse * 0.22);
      ctx.lineWidth = Math.max(1.5, r * 0.09);
      ctx.beginPath();
      ctx.arc(0, 0, r * (1.12 + 0.06 * Math.sin(time * 2.5 + i)), a, a + 0.55);
      ctx.stroke();
    }
    ctx.restore();
    ctx.restore();

    // Solar plasma sphere
    const grad = ctx.createRadialGradient(cx - r * 0.2, cy - r * 0.22, r * 0.08, cx, cy, r);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.32, PALETTE.sunCore);
    grad.addColorStop(0.72, PALETTE.sunInner);
    grad.addColorStop(0.95, PALETTE.sunOuter);
    grad.addColorStop(1, rgba(PALETTE.coral, 0.92));

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();

    // Crisp luminous rim
    ctx.strokeStyle = rgba(PALETTE.sunCore, 0.72);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  private drawJupiter(
    ctx: CanvasRenderingContext2D,
    vp: ViewportTransform,
    r: number,
    time: number,
    pulse: number,
    getGlowSprite: GlowSpriteGetter
  ): void {
    const cx = vp.centerX;
    const cy = vp.centerY;

    // Ambient neon halo
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const halo = r * (3.7 + pulse * 0.55);
    ctx.globalAlpha = 0.34 + pulse * 0.22;
    ctx.drawImage(getGlowSprite(PALETTE.magenta), cx - halo * 0.5, cy - halo * 0.5, halo, halo);
    ctx.globalAlpha = 0.22;
    ctx.drawImage(getGlowSprite(PALETTE.cyan), cx - halo * 0.42, cy - halo * 0.42, halo * 0.84, halo * 0.84);
    ctx.restore();

    // Back ring half
    this.drawJupiterRings(ctx, cx, cy, r, time, true, pulse);

    // Clipped banded sphere
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.clip();

    const baseGrad = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.3, r * 0.1, cx, cy, r * 1.1);
    baseGrad.addColorStop(0, '#4c1d95');
    baseGrad.addColorStop(0.55, '#1e1b4b');
    baseGrad.addColorStop(1, '#09091e');
    ctx.fillStyle = baseGrad;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);

    // Stylized neon bands tilting gently
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-0.22);
    const bandShift = Math.sin(time * 0.4) * r * 0.04;
    const bands = [
      { y: -0.68, h: 0.16, hex: PALETTE.cyan, a: 0.46 },
      { y: -0.42, h: 0.14, hex: PALETTE.magenta, a: 0.52 },
      { y: -0.14, h: 0.22, hex: PALETTE.amber, a: 0.55 },
      { y: 0.18, h: 0.15, hex: PALETTE.coral, a: 0.5 },
      { y: 0.45, h: 0.17, hex: PALETTE.violet, a: 0.48 },
      { y: 0.72, h: 0.13, hex: PALETTE.cyan, a: 0.34 },
    ];
    for (let i = 0; i < bands.length; i += 1) {
      const b = bands[i];
      ctx.fillStyle = rgba(b.hex, b.a);
      ctx.fillRect(-r * 1.25, b.y * r + bandShift * (i % 2 === 0 ? 1 : -1), r * 2.5, b.h * r);
    }
    // Stylized neon Great Spot
    ctx.fillStyle = rgba(PALETTE.coral, 0.78);
    ctx.beginPath();
    ctx.ellipse(r * 0.28 + Math.sin(time * 0.55) * r * 0.12, r * 0.22, r * 0.2, r * 0.1, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = rgba(PALETTE.amber, 0.72);
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();

    // Inner terminator shadow
    const shadeGrad = ctx.createRadialGradient(cx - r * 0.4, cy - r * 0.35, r * 0.15, cx, cy, r * 1.05);
    shadeGrad.addColorStop(0, rgba(PALETTE.white, 0.16));
    shadeGrad.addColorStop(0.65, rgba('#020617', 0.08));
    shadeGrad.addColorStop(1, rgba('#020617', 0.7));
    ctx.fillStyle = shadeGrad;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    ctx.restore();

    // Sphere neon rim
    ctx.strokeStyle = rgba(PALETTE.cyan, 0.45 + pulse * 0.4);
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();

    // Front ring half
    this.drawJupiterRings(ctx, cx, cy, r, time, false, pulse);
  }

  private drawJupiterRings(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    r: number,
    time: number,
    backHalf: boolean,
    pulse: number
  ): void {
    const startA = backHalf ? Math.PI : 0;
    const endA = backHalf ? Math.PI * 2 : Math.PI;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-0.34 + Math.sin(time * 0.2) * 0.02);
    ctx.globalCompositeOperation = 'lighter';

    ctx.strokeStyle = rgba(PALETTE.cyan, (backHalf ? 0.26 : 0.56) + pulse * 0.18);
    ctx.lineWidth = Math.max(2, r * 0.065);
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.62, r * 0.34, 0, startA, endA);
    ctx.stroke();

    ctx.strokeStyle = rgba(PALETTE.magenta, (backHalf ? 0.22 : 0.48) + pulse * 0.16);
    ctx.lineWidth = Math.max(1.5, r * 0.042);
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.84, r * 0.4, 0, startA, endA);
    ctx.stroke();
    ctx.restore();
  }

  private drawBlackHole(
    ctx: CanvasRenderingContext2D,
    vp: ViewportTransform,
    r: number,
    time: number,
    pulse: number,
    getGlowSprite: GlowSpriteGetter
  ): void {
    const cfg = CELESTIAL_CONFIGS.blackhole;
    const cx = vp.centerX;
    const cy = vp.centerY;
    const horizonR = worldRadiusToScreen(cfg.horizonRadius ?? 0.28, vp);
    const photonR = worldRadiusToScreen(cfg.photonRadius ?? 0.36, vp);
    const iscoR = worldRadiusToScreen(cfg.iscoRadius ?? 0.52, vp);

    // 1. Translucent dark gravity dome inside the event horizon (balls/trails remain vividly visible)
    const wellGrad = ctx.createRadialGradient(cx, cy, r * 0.5, cx, cy, horizonR * 1.03);
    wellGrad.addColorStop(0, 'rgba(0, 0, 0, 0.85)');
    wellGrad.addColorStop(0.55, 'rgba(8, 3, 24, 0.54)');
    wellGrad.addColorStop(0.92, 'rgba(18, 6, 40, 0.36)');
    wellGrad.addColorStop(1, 'rgba(18, 6, 40, 0)');
    ctx.fillStyle = wellGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, horizonR * 1.03, 0, Math.PI * 2);
    ctx.fill();

    // 2. Ambient halo & swirling accretion disk between photon sphere and ISCO
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const outer = iscoR * (1.85 + pulse * 0.18);
    ctx.globalAlpha = 0.28 + pulse * 0.18;
    ctx.drawImage(getGlowSprite(PALETTE.magenta), cx - outer * 0.5, cy - outer * 0.5, outer, outer);
    ctx.globalAlpha = 0.2;
    ctx.drawImage(getGlowSprite(PALETTE.cyan), cx - outer * 0.42, cy - outer * 0.42, outer * 0.84, outer * 0.84);

    ctx.save();
    ctx.translate(cx, cy);

    // Swirling accretion disk arcs spanning photonR -> iscoR
    for (let i = 0; i < 4; i += 1) {
      const layerT = i / 3;
      const layerR = photonR * 1.08 + (iscoR * 0.96 - photonR * 1.08) * layerT;
      const speed = (1.55 - i * 0.25) * (i % 2 === 0 ? 1 : -0.78);
      const angleOffset = time * speed + i * 1.35;
      const color = i % 2 === 0 ? PALETTE.magenta : PALETTE.cyan;

      ctx.strokeStyle = rgba(color, 0.44 - i * 0.08 + pulse * 0.16);
      ctx.lineWidth = Math.max(1.8, (horizonR * 0.085) * (1 - i * 0.14));
      ctx.beginPath();
      ctx.arc(0, 0, layerR, angleOffset, angleOffset + Math.PI * 1.2);
      ctx.stroke();

      ctx.strokeStyle = rgba(PALETTE.white, 0.16 - i * 0.03);
      ctx.lineWidth = Math.max(1, horizonR * 0.024);
      ctx.beginPath();
      ctx.arc(0, 0, layerR * 0.97, angleOffset + 0.2, angleOffset + Math.PI * 0.85);
      ctx.stroke();
    }

    // Subtle outer ISCO dashed guide circle (3 r_s)
    ctx.setLineDash([4, 10]);
    ctx.strokeStyle = rgba(PALETTE.cyan, 0.22 + pulse * 0.1);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, 0, iscoR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Tilted relativistic lensing rings around the photon sphere
    ctx.save();
    ctx.rotate(-0.34 + Math.sin(time * 0.35) * 0.05);
    ctx.strokeStyle = rgba(PALETTE.magenta, 0.38 + pulse * 0.18);
    ctx.lineWidth = Math.max(2, horizonR * 0.065);
    ctx.beginPath();
    ctx.ellipse(0, 0, iscoR * 0.98, photonR * 0.62, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = rgba(PALETTE.cyan, 0.44);
    ctx.lineWidth = Math.max(1.2, horizonR * 0.038);
    ctx.beginPath();
    ctx.ellipse(0, 0, iscoR * 0.86, photonR * 0.46, 0.16, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // 3. Photon sphere ring (1.5 r_s) - brightest luminous halo where light orbits unstably
    const photonPulse = 0.5 + 0.5 * Math.sin(time * 2.8);
    ctx.strokeStyle = rgba(PALETTE.cyan, 0.42 + photonPulse * 0.18 + pulse * 0.24);
    ctx.lineWidth = Math.max(2.0, 2.2 + pulse * 1.8);
    ctx.beginPath();
    ctx.arc(0, 0, photonR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = rgba(PALETTE.white, 0.36 + photonPulse * 0.16);
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(0, 0, photonR, 0, Math.PI * 2);
    ctx.stroke();

    // 4. Event horizon boundary ring (1.0 r_s) - crisp one-way capture border
    const horizonPulse = 0.5 + 0.5 * Math.sin(time * 3.6);
    ctx.strokeStyle = rgba(PALETTE.magenta, 0.68 + horizonPulse * 0.18 + pulse * 0.28);
    ctx.lineWidth = Math.max(2.2, 2.4 + pulse * 2.2);
    ctx.beginPath();
    ctx.arc(0, 0, horizonR, 0, Math.PI * 2);
    ctx.stroke();

    // Counter-rotating dashed hologram marker on the event horizon
    ctx.save();
    ctx.rotate(-time * 0.48);
    ctx.setLineDash([7, 9]);
    ctx.strokeStyle = rgba(PALETTE.white, 0.44 + pulse * 0.3);
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(0, 0, horizonR * 1.03, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // Inward-collapsing pulse rings inside the horizon signaling one-way pull
    for (let i = 0; i < 2; i += 1) {
      const phase = (time * 0.72 + i * 0.5) % 1;
      const pullR = horizonR - (horizonR - r * 1.1) * phase;
      const pullAlpha = Math.sin(phase * Math.PI) * (0.28 + pulse * 0.2);
      ctx.strokeStyle = rgba(i === 0 ? PALETTE.magenta : PALETTE.cyan, pullAlpha);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, 0, pullR, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
    ctx.restore();

    // 5. Pure black singularity core & crisp photon rim
    ctx.fillStyle = '#000000';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = rgba(PALETTE.white, 0.9);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 1.08, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = rgba(PALETTE.magenta, 0.72);
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 1.22, 0, Math.PI * 2);
    ctx.stroke();
  }
}
