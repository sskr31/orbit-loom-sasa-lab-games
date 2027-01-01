import './styles/main.css';
import { SoundEngine } from './audio/soundEngine';
import {
  DEFAULT_ANGLE_DEG,
  DEFAULT_POWER,
  LAUNCHER_POS,
  LAUNCHER_RAIL_HALF_WIDTH,
  LAUNCHER_RAIL_TICK_STEP,
} from './config/constants';
import { screenToWorld } from './physics/coordinates';
import { clampLauncherX } from './physics/gravity';
import { Simulation } from './physics/simulation';
import { computePredictedTrajectory } from './physics/trajectory';
import { Renderer } from './render/renderer';
import type { ControlState, PredictionResult } from './types';
import { Cockpit } from './ui/cockpit';

function bootstrap(): void {
  const root = document.getElementById('app');
  if (!root) throw new Error('Root element #app not found');

  const stageWrap = document.createElement('div');
  stageWrap.className = 'stage-wrap';

  const canvas = document.createElement('canvas');
  canvas.className = 'stage-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  stageWrap.appendChild(canvas);

  const initialState: ControlState = {
    angleDeg: DEFAULT_ANGLE_DEG,
    power: DEFAULT_POWER,
    launcherX: 0,
    mode: 'sun',
    trailMode: 'accumulate',
    muted: false,
  };

  const sim = new Simulation();
  sim.mode = initialState.mode;
  sim.trailMode = initialState.trailMode;

  const sound = new SoundEngine(initialState.muted);

  let predictionDirty = true;
  let cachedPrediction: PredictionResult = computePredictedTrajectory(
    initialState.angleDeg,
    initialState.power,
    initialState.mode,
    initialState.launcherX
  );

  const cockpit = new Cockpit(initialState, {
    onInteract: () => sound.unlock(),
    onAngleChange: () => {
      predictionDirty = true;
    },
    onDialTick: (speed) => {
      sound.playDialTick(speed);
    },
    onPowerChange: (power) => {
      predictionDirty = true;
      sound.updateCharge(power);
    },
    onChargeStart: (power) => {
      sound.startCharge(power);
    },
    onChargeEnd: () => {
      sound.endCharge();
    },
    onLauncherXChange: () => {
      predictionDirty = true;
    },
    onLaunch: () => {
      const s = cockpit.getState();
      const events = sim.launch(s.angleDeg, s.power, s.launcherX);
      sound.handleEvents(events);
    },
    onModeChange: (mode) => {
      const events = sim.setMode(mode);
      predictionDirty = true;
      sound.handleEvents(events);
    },
    onClear: () => {
      const events = sim.clear();
      sound.handleEvents(events);
    },
    onTrailModeChange: (trailMode) => {
      sim.setTrailMode(trailMode);
    },
    onMuteToggle: (muted) => {
      sound.setMuted(muted);
    },
  });

  root.appendChild(stageWrap);
  root.appendChild(cockpit.element);

  const renderer = new Renderer(canvas);

  // Horizontal launcher rail drag interaction directly on the stage canvas
  let railPointerId: number | null = null;
  let railGrabOffsetX = 0;
  let lastRailStep = 0;
  let lastRailTapMs = 0;

  const getCanvasWorldPos = (e: PointerEvent): { x: number; y: number } => {
    const rect = canvas.getBoundingClientRect();
    return screenToWorld(
      { x: e.clientX - rect.left, y: e.clientY - rect.top },
      renderer.getViewport()
    );
  };

  const isOnRailZone = (world: { x: number; y: number }): boolean => {
    return (
      Math.abs(world.y - LAUNCHER_POS.y) <= 0.16 &&
      Math.abs(world.x) <= LAUNCHER_RAIL_HALF_WIDTH + 0.16
    );
  };

  canvas.addEventListener('pointerdown', (e) => {
    sound.unlock();
    if (railPointerId !== null) return;
    const world = getCanvasWorldPos(e);
    if (!isOnRailZone(world)) return;

    const currentX = cockpit.getState().launcherX;
    const nowMs = performance.now();
    // Double-tap on rail smoothly recenters the launcher to x = 0
    if (nowMs - lastRailTapMs <= 300) {
      lastRailTapMs = 0;
      cockpit.setLauncherX(0);
      lastRailStep = 0;
      sound.playDialTick(0.4);
      return;
    }
    lastRailTapMs = nowMs;

    railPointerId = e.pointerId;
    canvas.setPointerCapture(e.pointerId);
    canvas.style.cursor = 'grabbing';

    // Keep relative offset when grabbing the pedestal itself; snap smoothly when tapping elsewhere on the rail
    if (Math.abs(world.x - currentX) <= 0.11) {
      railGrabOffsetX = currentX - world.x;
    } else {
      railGrabOffsetX = 0;
      const nextX = clampLauncherX(world.x);
      cockpit.setLauncherX(nextX);
      const step = Math.round(nextX / LAUNCHER_RAIL_TICK_STEP);
      if (step !== lastRailStep) {
        lastRailStep = step;
        sound.playDialTick(0.35);
      }
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    const world = getCanvasWorldPos(e);
    if (railPointerId === e.pointerId) {
      const nextX = clampLauncherX(world.x + railGrabOffsetX);
      cockpit.setLauncherX(nextX);
      const step = Math.round(nextX / LAUNCHER_RAIL_TICK_STEP);
      if (step !== lastRailStep) {
        lastRailStep = step;
        sound.playDialTick(0.38);
      }
      return;
    }
    if (railPointerId === null) {
      canvas.style.cursor = isOnRailZone(world) ? 'ew-resize' : '';
    }
  });

  const endRailDrag = (e: PointerEvent): void => {
    if (railPointerId !== e.pointerId) return;
    railPointerId = null;
    canvas.style.cursor = '';
    if (canvas.hasPointerCapture(e.pointerId)) {
      canvas.releasePointerCapture(e.pointerId);
    }
  };

  canvas.addEventListener('pointerup', endRailDrag);
  canvas.addEventListener('pointercancel', endRailDrag);

  const resizeObserver = new ResizeObserver(() => {
    renderer.resize();
  });
  resizeObserver.observe(stageWrap);
  window.addEventListener('orientationchange', () => {
    window.setTimeout(() => renderer.resize(), 80);
  });

  let prevMs = performance.now();
  const frame = (nowMs: number): void => {
    const dt = (nowMs - prevMs) / 1000;
    prevMs = nowMs;

    const state = cockpit.getState();
    const events = sim.step(dt);
    sound.handleEvents(events);
    sound.updateAmbient(sim, Math.min(Math.max(dt, 0), 0.05));

    if (predictionDirty) {
      cachedPrediction = computePredictedTrajectory(
        state.angleDeg,
        state.power,
        state.mode,
        state.launcherX
      );
      predictionDirty = false;
    }

    renderer.render(
      sim,
      cachedPrediction,
      state.angleDeg,
      state.power,
      nowMs / 1000,
      state.launcherX,
      railPointerId !== null
    );
    window.requestAnimationFrame(frame);
  };

  window.requestAnimationFrame(frame);
}

bootstrap();
