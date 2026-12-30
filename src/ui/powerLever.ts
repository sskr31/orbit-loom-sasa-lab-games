import { clampPower } from '../physics/gravity';

export interface PowerLeverCallbacks {
  onChange: (power: number) => void;
  onChargeStart: (power: number) => void;
  onChargeEnd: () => void;
  onInteract: () => void;
}

/**
 * Plasma power slider that auto-adapts its drag axis to its rendered orientation
 * (vertical in portrait bottom deck, horizontal in landscape side panel).
 * Releasing the lever NEVER triggers firing.
 */
export class PowerLever {
  public readonly element: HTMLDivElement;
  private power: number;
  private activePointerId: number | null = null;
  private callbacks: PowerLeverCallbacks;

  constructor(initialPower: number, callbacks: PowerLeverCallbacks) {
    this.power = clampPower(initialPower);
    this.callbacks = callbacks;

    this.element = document.createElement('div');
    this.element.className = 'power-lever';
    this.element.setAttribute('role', 'slider');
    this.element.setAttribute('aria-label', 'Plasma power');
    this.element.setAttribute('aria-valuemin', '0');
    this.element.setAttribute('aria-valuemax', '100');
    this.element.setAttribute('aria-valuenow', String(Math.round(this.power * 100)));
    this.element.tabIndex = -1;

    const track = document.createElement('div');
    track.className = 'lever-track';

    const fill = document.createElement('div');
    fill.className = 'lever-fill';
    track.appendChild(fill);

    const thumb = document.createElement('div');
    thumb.className = 'lever-thumb';

    this.element.appendChild(track);
    this.element.appendChild(thumb);

    this.bindEvents();
  }

  public setPower(power: number): void {
    this.power = clampPower(power);
    this.element.setAttribute('aria-valuenow', String(Math.round(this.power * 100)));
  }

  private updateFromPointer(e: PointerEvent): void {
    const rect = this.element.getBoundingClientRect();
    const isHorizontal = rect.width >= rect.height;
    let next: number;
    if (isHorizontal) {
      const pad = 12;
      const span = Math.max(1, rect.width - pad * 2);
      next = (e.clientX - (rect.left + pad)) / span;
    } else {
      const pad = 10;
      const span = Math.max(1, rect.height - pad * 2);
      next = 1 - (e.clientY - (rect.top + pad)) / span;
    }
    const clamped = clampPower(next);
    this.power = clamped;
    this.element.setAttribute('aria-valuenow', String(Math.round(clamped * 100)));
    this.callbacks.onChange(clamped);
  }

  private bindEvents(): void {
    this.element.addEventListener('pointerdown', (e) => {
      if (this.activePointerId !== null) return;
      this.activePointerId = e.pointerId;
      this.element.setPointerCapture(e.pointerId);
      this.element.classList.add('is-dragging');
      this.callbacks.onInteract();
      this.updateFromPointer(e);
      this.callbacks.onChargeStart(this.power);
    });

    this.element.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.activePointerId) return;
      this.updateFromPointer(e);
    });

    const endDrag = (e: PointerEvent): void => {
      if (e.pointerId !== this.activePointerId) return;
      this.activePointerId = null;
      this.element.classList.remove('is-dragging');
      this.callbacks.onChargeEnd();
      if (this.element.hasPointerCapture(e.pointerId)) {
        this.element.releasePointerCapture(e.pointerId);
      }
    };

    this.element.addEventListener('pointerup', endDrag);
    this.element.addEventListener('pointercancel', endDrag);
  }
}
