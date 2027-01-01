import { MODE_ORDER } from '../config/celestial';
import { getChargeColor } from '../config/palette';
import { clampAngleDeg, clampLauncherX, clampPower } from '../physics/gravity';
import type { CelestialMode, ControlState, TrailMode } from '../types';
import { AngleDial } from './angleDial';
import { LaunchButton } from './launchButton';
import { ModeSelector } from './modeSelector';
import { PowerLever } from './powerLever';
import { SubControls } from './subControls';

export interface CockpitCallbacks {
  onInteract: () => void;
  onAngleChange: (angleDeg: number) => void;
  onDialTick: (speed: number) => void;
  onPowerChange: (power: number) => void;
  onChargeStart: (power: number) => void;
  onChargeEnd: () => void;
  onLauncherXChange: (launcherX: number) => void;
  onLaunch: () => void;
  onModeChange: (mode: CelestialMode) => void;
  onClear: () => void;
  onTrailModeChange: (mode: TrailMode) => void;
  onMuteToggle: (muted: boolean) => void;
}

/**
 * Text-free responsive cockpit panel coordinating dial, lever, launch core,
 * celestial mode toggles, sub controls, and hidden desktop keyboard shortcuts.
 */
export class Cockpit {
  public readonly element: HTMLElement;
  private state: ControlState;
  private dial: AngleDial;
  private lever: PowerLever;
  private launchBtn: LaunchButton;
  private modeSelector: ModeSelector;
  private subControls: SubControls;
  private callbacks: CockpitCallbacks;

  constructor(initialState: ControlState, callbacks: CockpitCallbacks) {
    this.state = { ...initialState };
    this.callbacks = callbacks;

    this.element = document.createElement('section');
    this.element.className = 'cockpit';
    this.element.setAttribute('aria-label', 'Controls');

    const topStrip = document.createElement('div');
    topStrip.className = 'cockpit-top-strip';

    const mainRow = document.createElement('div');
    mainRow.className = 'cockpit-main-row';

    this.modeSelector = new ModeSelector(this.state.mode, {
      onInteract: () => this.callbacks.onInteract(),
      onSelect: (mode) => this.selectMode(mode),
    });

    this.subControls = new SubControls(this.state.trailMode, this.state.muted, {
      onInteract: () => this.callbacks.onInteract(),
      onClear: () => this.callbacks.onClear(),
      onToggleTrail: () => this.toggleTrailMode(),
      onToggleMute: () => this.toggleMute(),
    });

    this.dial = new AngleDial(this.state.angleDeg, {
      onInteract: () => this.callbacks.onInteract(),
      onChange: (angle) => {
        this.state.angleDeg = angle;
        this.callbacks.onAngleChange(angle);
      },
      onTick: (speed) => this.callbacks.onDialTick(speed),
    });

    this.lever = new PowerLever(this.state.power, {
      onInteract: () => this.callbacks.onInteract(),
      onChange: (power) => {
        this.state.power = power;
        this.syncChargeVars();
        this.callbacks.onPowerChange(power);
      },
      onChargeStart: (power) => this.callbacks.onChargeStart(power),
      onChargeEnd: () => this.callbacks.onChargeEnd(),
    });

    this.launchBtn = new LaunchButton({
      onInteract: () => this.callbacks.onInteract(),
      onLaunch: () => this.callbacks.onLaunch(),
    });

    topStrip.appendChild(this.modeSelector.element);
    topStrip.appendChild(this.subControls.element);

    mainRow.appendChild(this.dial.element);
    mainRow.appendChild(this.lever.element);
    mainRow.appendChild(this.launchBtn.element);

    this.element.appendChild(topStrip);
    this.element.appendChild(mainRow);

    this.syncChargeVars();
    this.bindKeyboard();
  }

  public getState(): ControlState {
    return { ...this.state };
  }

  public setLauncherX(x: number): void {
    const next = clampLauncherX(x);
    if (Math.abs(next - this.state.launcherX) < 1e-5) return;
    this.state.launcherX = next;
    this.callbacks.onLauncherXChange(next);
  }

  private syncChargeVars(): void {
    const color = getChargeColor(this.state.power);
    const pct = `${(this.state.power * 100).toFixed(2)}%`;
    this.element.style.setProperty('--charge-color', color);
    this.element.style.setProperty('--charge-pct', pct);
  }

  private selectMode(mode: CelestialMode): void {
    if (this.state.mode === mode) return;
    this.state.mode = mode;
    this.modeSelector.setActive(mode);
    this.callbacks.onModeChange(mode);
  }

  private toggleTrailMode(): void {
    const next: TrailMode = this.state.trailMode === 'accumulate' ? 'fade' : 'accumulate';
    this.state.trailMode = next;
    this.subControls.setTrailMode(next);
    this.callbacks.onTrailModeChange(next);
  }

  private toggleMute(): void {
    this.state.muted = !this.state.muted;
    this.subControls.setMuted(this.state.muted);
    this.callbacks.onMuteToggle(this.state.muted);
  }

  /** Hidden desktop keyboard shortcuts (no visible UI text) */
  private bindKeyboard(): void {
    window.addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      this.callbacks.onInteract();

      switch (e.code) {
        case 'Space':
        case 'Enter': {
          e.preventDefault();
          this.launchBtn.triggerPressPulse();
          this.callbacks.onLaunch();
          break;
        }
        case 'ArrowLeft': {
          e.preventDefault();
          const next = clampAngleDeg(this.state.angleDeg - (e.shiftKey ? 6 : 2));
          this.state.angleDeg = next;
          this.dial.setAngle(next);
          this.callbacks.onAngleChange(next);
          this.callbacks.onDialTick(0.45);
          break;
        }
        case 'ArrowRight': {
          e.preventDefault();
          const next = clampAngleDeg(this.state.angleDeg + (e.shiftKey ? 6 : 2));
          this.state.angleDeg = next;
          this.dial.setAngle(next);
          this.callbacks.onAngleChange(next);
          this.callbacks.onDialTick(0.45);
          break;
        }
        case 'ArrowUp': {
          e.preventDefault();
          const next = clampPower(this.state.power + (e.shiftKey ? 0.1 : 0.04));
          this.state.power = next;
          this.lever.setPower(next);
          this.syncChargeVars();
          this.callbacks.onPowerChange(next);
          break;
        }
        case 'ArrowDown': {
          e.preventDefault();
          const next = clampPower(this.state.power - (e.shiftKey ? 0.1 : 0.04));
          this.state.power = next;
          this.lever.setPower(next);
          this.syncChargeVars();
          this.callbacks.onPowerChange(next);
          break;
        }
        case 'Digit1':
        case 'Digit2':
        case 'Digit3':
        case 'Digit4': {
          const idx = Number(e.code.replace('Digit', '')) - 1;
          const mode = MODE_ORDER[idx];
          if (mode) this.selectMode(mode);
          break;
        }
        case 'KeyA': {
          e.preventDefault();
          this.setLauncherX(this.state.launcherX - (e.shiftKey ? 0.14 : 0.06));
          this.callbacks.onDialTick(0.35);
          break;
        }
        case 'KeyD': {
          e.preventDefault();
          this.setLauncherX(this.state.launcherX + (e.shiftKey ? 0.14 : 0.06));
          this.callbacks.onDialTick(0.35);
          break;
        }
        case 'KeyR': {
          this.callbacks.onClear();
          break;
        }
        case 'KeyT': {
          this.toggleTrailMode();
          break;
        }
        case 'KeyM': {
          this.toggleMute();
          break;
        }
        default:
          break;
      }
    });
  }
}
