import { hexToRgb, rgba } from '../config/palette';
import { clampDpr, createViewportTransform, type ViewportTransform } from '../physics/coordinates';
import type { Simulation } from '../physics/simulation';
import type { PredictionResult } from '../types';
import { BackgroundLayer } from './background';
import { CelestialRenderer } from './celestialRenderer';
import { EntityRenderer } from './entityRenderer';
import { TrailRenderer } from './trailRenderer';

export class Renderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private viewport: ViewportTransform;
  private dpr = 1;

  private background = new BackgroundLayer();
  private celestial = new CelestialRenderer();
  private trails = new TrailRenderer();
  private entities = new EntityRenderer();
  private glowSprites = new Map<string, HTMLCanvasElement>();

  private getGlowSprite = (hex: string): HTMLCanvasElement => {
    const existing = this.glowSprites.get(hex);
    if (existing) return existing;

    const size = 96;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const gctx = c.getContext('2d');
    if (gctx) {
      const { r, g, b } = hexToRgb(hex);
      const grad = gctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
      grad.addColorStop(0, `rgba(255, 255, 255, 0.95)`);
      grad.addColorStop(0.16, `rgba(${r}, ${g}, ${b}, 0.85)`);
      grad.addColorStop(0.45, `rgba(${r}, ${g}, ${b}, 0.28)`);
      grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
      gctx.fillStyle = grad;
      gctx.fillRect(0, 0, size, size);
    }
    this.glowSprites.set(hex, c);
    return c;
  };

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Canvas 2D context unavailable');
    this.ctx = ctx;
    this.viewport = createViewportTransform(1, 1);
    this.resize();
  }

  public resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    const width = Math.max(1, rect.width);
    const height = Math.max(1, rect.height);
    const dpr = clampDpr(window.devicePixelRatio || 1);

    this.dpr = dpr;
    this.canvas.width = Math.round(width * dpr);
    this.canvas.height = Math.round(height * dpr);
    this.viewport = createViewportTransform(width, height);
  }

  public getViewport(): ViewportTransform {
    return this.viewport;
  }

  public render(
    sim: Simulation,
    prediction: PredictionResult,
    angleDeg: number,
    power: number,
    nowSec: number,
    launcherX = 0,
    isDraggingRail = false
  ): void {
    const ctx = this.ctx;
    const vp = this.viewport;

    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    // Layer 0: Static nebula/grid/starfield + subtle twinkle
    this.background.render(ctx, vp, this.dpr, nowSec);

    // Micro screen shake offset applied to interactive world layers
    const shakeAmp = sim.screenShake * sim.screenShake * vp.scale * 0.018;
    const shakeX = shakeAmp > 0.1 ? Math.sin(nowSec * 67) * shakeAmp : 0;
    const shakeY = shakeAmp > 0.1 ? Math.cos(nowSec * 83) * shakeAmp : 0;

    ctx.save();
    ctx.translate(shakeX, shakeY);

    // Layer 1: Solar system concentric orbit rings & crossing ripples
    this.celestial.renderSolarRings(ctx, vp, sim.planets, sim.ringRipples, sim.solarFade, nowSec);

    // Layer 2: Central celestial body & orbiting planets
    this.celestial.renderCentralBody(ctx, vp, sim.mode, nowSec, sim.bodyPulse, this.getGlowSprite);
    this.celestial.renderPlanets(ctx, vp, sim.planets, sim.solarFade, nowSec, this.getGlowSprite);

    // Layer 3: Neon trails (fade tail or accumulated spirograph)
    this.trails.render(ctx, vp, sim.trails, sim.trailMode);

    // Layer 4: Predicted trajectory dotted curve
    this.entities.renderPrediction(ctx, vp, prediction, power, nowSec);

    // Layer 5: Flying balls, comets, particles & shockwave rings
    this.entities.renderParticles(ctx, vp, sim.particles, this.getGlowSprite);
    this.entities.renderBalls(ctx, vp, sim.balls, this.getGlowSprite);

    // Layer 6: Launcher slide rail, pedestal & recoiling laser barrel
    this.entities.renderLauncher(
      ctx,
      vp,
      angleDeg,
      power,
      sim.recoil,
      this.getGlowSprite,
      launcherX,
      isDraggingRail
    );

    ctx.restore();

    // Layer 7: Subtle global flash overlay on launch / mode switch / clear
    if (sim.flashAlpha > 0.01) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = rgba(sim.flashColor, sim.flashAlpha * 0.35);
      ctx.fillRect(0, 0, vp.width, vp.height);
      ctx.restore();
    }
  }
}
