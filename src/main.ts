import './styles/main.css';
import { SoundEngine } from './audio/soundEngine';
import { DEFAULT_ANGLE_DEG, DEFAULT_POWER } from './config/constants';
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
    initialState.mode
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
    onLaunch: () => {
      const s = cockpit.getState();
      const events = sim.launch(s.angleDeg, s.power);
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

  // Also unlock audio if user taps directly on the canvas stage
  canvas.addEventListener('pointerdown', () => sound.unlock(), { passive: true });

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
      cachedPrediction = computePredictedTrajectory(state.angleDeg, state.power, state.mode);
      predictionDirty = false;
    }

    renderer.render(sim, cachedPrediction, state.angleDeg, state.power, nowMs / 1000);
    window.requestAnimationFrame(frame);
  };

  window.requestAnimationFrame(frame);
}

bootstrap();
