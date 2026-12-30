import type { TrailMode } from '../types';

export interface SubControlsCallbacks {
  onClear: () => void;
  onToggleTrail: () => void;
  onToggleMute: () => void;
  onInteract: () => void;
}

const ICON_CLEAR = `
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M5 12a7 7 0 1 1 2.1 5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>
    <path d="M4.5 7.5V12h4.5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="15.5" cy="11.5" r="1.2" fill="#22d3ee"/>
  </svg>
`;

const ICON_TRAIL_ACCUMULATE = `
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <ellipse cx="12" cy="12" rx="8.5" ry="4" transform="rotate(-30 12 12)" fill="none" stroke="#22d3ee" stroke-width="1.7"/>
    <ellipse cx="12" cy="12" rx="8.5" ry="4" transform="rotate(30 12 12)" fill="none" stroke="#e879f9" stroke-width="1.7"/>
    <circle cx="12" cy="12" r="1.6" fill="#ffffff"/>
  </svg>
`;

const ICON_TRAIL_FADE = `
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M4 17c3.5-1 7-4 11-9" fill="none" stroke="#22d3ee" stroke-width="1.7" stroke-linecap="round" stroke-dasharray="2 3"/>
    <path d="M12.5 11.2L17.5 6" fill="none" stroke="#e879f9" stroke-width="2.2" stroke-linecap="round"/>
    <circle cx="18" cy="5.5" r="2.1" fill="#ffffff"/>
  </svg>
`;

const ICON_SOUND_ON = `
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z" fill="currentColor" fill-opacity="0.88"/>
    <path d="M15.2 9.2a4 4 0 0 1 0 5.6" fill="none" stroke="#22d3ee" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M17.8 6.8a7.4 7.4 0 0 1 0 10.4" fill="none" stroke="#22d3ee" stroke-width="1.5" stroke-linecap="round" stroke-opacity="0.68"/>
  </svg>
`;

const ICON_SOUND_OFF = `
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z" fill="currentColor" fill-opacity="0.45"/>
    <path d="M15.5 9.5l5 5M20.5 9.5l-5 5" fill="none" stroke="#fb7185" stroke-width="1.8" stroke-linecap="round"/>
  </svg>
`;

/**
 * Compact utility icon group: clear all, trail mode toggle, and mute speaker toggle.
 */
export class SubControls {
  public readonly element: HTMLDivElement;
  private clearBtn: HTMLButtonElement;
  private trailBtn: HTMLButtonElement;
  private muteBtn: HTMLButtonElement;
  private clearTimer = 0;

  constructor(initialTrailMode: TrailMode, initialMuted: boolean, callbacks: SubControlsCallbacks) {
    this.element = document.createElement('div');
    this.element.className = 'sub-controls';

    this.clearBtn = document.createElement('button');
    this.clearBtn.type = 'button';
    this.clearBtn.className = 'sub-btn';
    this.clearBtn.setAttribute('aria-label', 'Clear');
    this.clearBtn.innerHTML = ICON_CLEAR;
    this.clearBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      callbacks.onInteract();
      callbacks.onClear();
      this.clearBtn.classList.add('is-flash');
      window.clearTimeout(this.clearTimer);
      this.clearTimer = window.setTimeout(() => this.clearBtn.classList.remove('is-flash'), 180);
    });

    this.trailBtn = document.createElement('button');
    this.trailBtn.type = 'button';
    this.trailBtn.className = 'sub-btn';
    this.trailBtn.setAttribute('aria-label', 'Trail mode');
    this.trailBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      callbacks.onInteract();
      callbacks.onToggleTrail();
    });

    this.muteBtn = document.createElement('button');
    this.muteBtn.type = 'button';
    this.muteBtn.className = 'sub-btn';
    this.muteBtn.setAttribute('aria-label', 'Audio mute');
    this.muteBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      callbacks.onInteract();
      callbacks.onToggleMute();
    });

    this.element.appendChild(this.clearBtn);
    this.element.appendChild(this.trailBtn);
    this.element.appendChild(this.muteBtn);

    this.setTrailMode(initialTrailMode);
    this.setMuted(initialMuted);
  }

  public setTrailMode(mode: TrailMode): void {
    const isAcc = mode === 'accumulate';
    this.trailBtn.innerHTML = isAcc ? ICON_TRAIL_ACCUMULATE : ICON_TRAIL_FADE;
    this.trailBtn.classList.toggle('is-active', isAcc);
    this.trailBtn.setAttribute('aria-pressed', String(isAcc));
  }

  public setMuted(muted: boolean): void {
    this.muteBtn.innerHTML = muted ? ICON_SOUND_OFF : ICON_SOUND_ON;
    this.muteBtn.classList.toggle('is-muted', muted);
    this.muteBtn.setAttribute('aria-pressed', String(muted));
  }
}
