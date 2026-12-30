import { MODE_ORDER } from '../config/celestial';
import { PALETTE } from '../config/palette';
import type { CelestialMode } from '../types';

export interface ModeSelectorCallbacks {
  onSelect: (mode: CelestialMode) => void;
  onInteract: () => void;
}

const MODE_META: Record<CelestialMode, { label: string; accent: string; svg: string }> = {
  sun: {
    label: 'Sun',
    accent: PALETTE.amber,
    svg: `
      <svg viewBox="0 0 32 32" aria-hidden="true">
        <circle cx="16" cy="16" r="6.8" fill="#fbbf24"/>
        <circle cx="16" cy="16" r="4.2" fill="#fef9c3"/>
        <g stroke="#fbbf24" stroke-width="1.8" stroke-linecap="round">
          <line x1="16" y1="3.5" x2="16" y2="6.5"/>
          <line x1="16" y1="25.5" x2="16" y2="28.5"/>
          <line x1="3.5" y1="16" x2="6.5" y2="16"/>
          <line x1="25.5" y1="16" x2="28.5" y2="16"/>
          <line x1="7.2" y1="7.2" x2="9.3" y2="9.3"/>
          <line x1="22.7" y1="22.7" x2="24.8" y2="24.8"/>
          <line x1="24.8" y1="7.2" x2="22.7" y2="9.3"/>
          <line x1="9.3" y1="22.7" x2="7.2" y2="24.8"/>
        </g>
      </svg>
    `,
  },
  jupiter: {
    label: 'Jupiter',
    accent: PALETTE.coral,
    svg: `
      <svg viewBox="0 0 32 32" aria-hidden="true">
        <ellipse cx="16" cy="16" rx="13" ry="4" transform="rotate(-22 16 16)" fill="none" stroke="#22d3ee" stroke-width="1.6" stroke-opacity="0.72"/>
        <circle cx="16" cy="16" r="8" fill="#312e81"/>
        <clipPath id="jupClip"><circle cx="16" cy="16" r="8"/></clipPath>
        <g clip-path="url(#jupClip)">
          <rect x="6" y="10.5" width="20" height="2.4" fill="#e879f9" fill-opacity="0.8"/>
          <rect x="6" y="14.6" width="20" height="3.2" fill="#fbbf24" fill-opacity="0.88"/>
          <rect x="6" y="19.2" width="20" height="2.4" fill="#fb7185" fill-opacity="0.8"/>
        </g>
        <path d="M4.2 20.6 A13 4 -22 0 0 27.8 11.4" fill="none" stroke="#e879f9" stroke-width="1.6"/>
      </svg>
    `,
  },
  blackhole: {
    label: 'Black hole',
    accent: PALETTE.magenta,
    svg: `
      <svg viewBox="0 0 32 32" aria-hidden="true">
        <ellipse cx="16" cy="16" rx="12.5" ry="5" transform="rotate(-25 16 16)" fill="none" stroke="#e879f9" stroke-width="2.2"/>
        <circle cx="16" cy="16" r="7.2" fill="none" stroke="#22d3ee" stroke-width="1.5" stroke-dasharray="14 6"/>
        <circle cx="16" cy="16" r="5.3" fill="#000000" stroke="#f8fafc" stroke-width="1.2"/>
      </svg>
    `,
  },
  solar: {
    label: 'Solar system',
    accent: PALETTE.cyan,
    svg: `
      <svg viewBox="0 0 32 32" aria-hidden="true">
        <circle cx="16" cy="16" r="12.5" fill="none" stroke="#22d3ee" stroke-width="1.2" stroke-opacity="0.65"/>
        <circle cx="16" cy="16" r="8.2" fill="none" stroke="#a78bfa" stroke-width="1.2" stroke-opacity="0.85"/>
        <circle cx="16" cy="16" r="3" fill="#fbbf24"/>
        <circle cx="24.2" cy="16" r="1.7" fill="#34d399"/>
        <circle cx="8.6" cy="6.5" r="1.9" fill="#e879f9"/>
        <circle cx="24.8" cy="24.8" r="1.4" fill="#22d3ee"/>
      </svg>
    `,
  },
};

export class ModeSelector {
  public readonly element: HTMLDivElement;
  private buttons = new Map<CelestialMode, HTMLButtonElement>();

  constructor(initialMode: CelestialMode, callbacks: ModeSelectorCallbacks) {
    this.element = document.createElement('div');
    this.element.className = 'mode-selector';
    this.element.setAttribute('role', 'group');
    this.element.setAttribute('aria-label', 'Celestial mode');

    for (const mode of MODE_ORDER) {
      const meta = MODE_META[mode];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mode-btn';
      btn.style.setProperty('--mode-accent', meta.accent);
      btn.setAttribute('aria-label', meta.label);
      btn.setAttribute('aria-pressed', String(mode === initialMode));
      btn.innerHTML = meta.svg;
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        callbacks.onInteract();
        callbacks.onSelect(mode);
      });
      this.buttons.set(mode, btn);
      this.element.appendChild(btn);
    }

    this.setActive(initialMode);
  }

  public setActive(activeMode: CelestialMode): void {
    for (const [mode, btn] of this.buttons.entries()) {
      const isActive = mode === activeMode;
      btn.classList.toggle('is-active', isActive);
      btn.setAttribute('aria-pressed', String(isActive));
    }
  }
}
