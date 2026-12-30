import { MAX_DPR, WORLD_HALF_SIZE } from '../config/constants';
import type { Vec2 } from '../types';

export interface ViewportTransform {
  width: number;
  height: number;
  centerX: number;
  centerY: number;
  scale: number;
}

export function clampDpr(dpr: number): number {
  if (!Number.isFinite(dpr) || dpr <= 0) return 1;
  return Math.min(dpr, MAX_DPR);
}

/**
 * Computes a device-independent square-based transform centered on the canvas.
 * Logical [-1, 1] x [-1, 1] always fits cleanly inside the shortest dimension.
 */
export function createViewportTransform(width: number, height: number): ViewportTransform {
  const safeW = Math.max(1, width);
  const safeH = Math.max(1, height);
  return {
    width: safeW,
    height: safeH,
    centerX: safeW / 2,
    centerY: safeH / 2,
    scale: Math.min(safeW, safeH) / (WORLD_HALF_SIZE * 2),
  };
}

export function worldToScreen(world: Vec2, vp: ViewportTransform): Vec2 {
  return {
    x: vp.centerX + world.x * vp.scale,
    y: vp.centerY + world.y * vp.scale,
  };
}

export function screenToWorld(screen: Vec2, vp: ViewportTransform): Vec2 {
  return {
    x: (screen.x - vp.centerX) / vp.scale,
    y: (screen.y - vp.centerY) / vp.scale,
  };
}

export function worldRadiusToScreen(radius: number, vp: ViewportTransform): number {
  return radius * vp.scale;
}
