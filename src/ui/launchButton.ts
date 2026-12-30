export interface LaunchButtonCallbacks {
  onLaunch: () => void;
  onInteract: () => void;
}

/**
 * Large glowing launch core button firing immediately on pointerdown.
 */
export class LaunchButton {
  public readonly element: HTMLButtonElement;
  private pressTimer = 0;

  constructor(callbacks: LaunchButtonCallbacks) {
    this.element = document.createElement('button');
    this.element.type = 'button';
    this.element.className = 'launch-btn';
    this.element.setAttribute('aria-label', 'Launch');
    this.element.innerHTML = `
      <svg viewBox="0 0 48 48" aria-hidden="true">
        <circle cx="24" cy="24" r="17" fill="none" stroke="rgba(255,255,255,0.65)" stroke-width="1.6" stroke-dasharray="6 4"/>
        <path d="M24 9 L33 31 L24 26.5 L15 31 Z" fill="rgba(255,255,255,0.94)"/>
      </svg>
    `;

    this.element.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      callbacks.onInteract();
      callbacks.onLaunch();
      this.triggerPressPulse();
    });
  }

  public triggerPressPulse(): void {
    this.element.classList.add('is-pressed');
    window.clearTimeout(this.pressTimer);
    this.pressTimer = window.setTimeout(() => {
      this.element.classList.remove('is-pressed');
    }, 110);
  }
}
