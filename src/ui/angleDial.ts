import {
  DIAL_CLICK_STEP_DEG,
  DIAL_FALLBACK_DEG_PER_PX,
  DIAL_FALLBACK_RADIUS_PX,
  DIAL_GEAR_RATIO,
} from '../config/constants';
import { clampAngleDeg } from '../physics/gravity';

export interface AngleDialCallbacks {
  onChange: (angleDeg: number) => void;
  onTick: (velocity: number) => void;
  onInteract: () => void;
}

const SVG_NS = 'http://www.w3.org/2000/svg';

function createSvgEl<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number>
): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, String(v));
  }
  return el;
}

/**
 * Heavy-geared hologram angle dial with relative rotational drag
 * and smooth horizontal fallback when dragging near the center.
 */
export class AngleDial {
  public readonly element: HTMLDivElement;
  private rotor: SVGGElement;
  private ticks: SVGLineElement[] = [];
  private angleDeg: number;
  private lastTickStep: number;
  private activePointerId: number | null = null;
  private prevPointerAngle = 0;
  private prevPointerX = 0;
  private prevTimeMs = 0;
  private callbacks: AngleDialCallbacks;

  constructor(initialAngleDeg: number, callbacks: AngleDialCallbacks) {
    this.angleDeg = clampAngleDeg(initialAngleDeg);
    this.lastTickStep = Math.round(this.angleDeg / DIAL_CLICK_STEP_DEG);
    this.callbacks = callbacks;

    this.element = document.createElement('div');
    this.element.className = 'angle-dial';
    this.element.setAttribute('role', 'slider');
    this.element.setAttribute('aria-label', 'Launch angle');
    this.element.setAttribute('aria-valuemin', '-84');
    this.element.setAttribute('aria-valuemax', '84');
    this.element.setAttribute('aria-valuenow', String(Math.round(this.angleDeg)));
    this.element.tabIndex = -1;

    const svg = createSvgEl('svg', { viewBox: '0 0 120 120', 'aria-hidden': 'true' });

    // Outer dashed holographic ring
    svg.appendChild(
      createSvgEl('circle', {
        cx: 60,
        cy: 60,
        r: 55,
        fill: 'none',
        stroke: 'rgba(34,211,238,0.28)',
        'stroke-width': 1.2,
        'stroke-dasharray': '5 6',
      })
    );

    // Tick marks spanning -84..+84
    const tickCount = 29;
    for (let i = 0; i < tickCount; i += 1) {
      const deg = -84 + (168 * i) / (tickCount - 1);
      const rad = ((deg - 90) * Math.PI) / 180;
      const isMajor = i % 7 === 0;
      const rInner = isMajor ? 41 : 45;
      const rOuter = 50;
      const tick = createSvgEl('line', {
        x1: 60 + Math.cos(rad) * rInner,
        y1: 60 + Math.sin(rad) * rInner,
        x2: 60 + Math.cos(rad) * rOuter,
        y2: 60 + Math.sin(rad) * rOuter,
        class: isMajor ? 'dial-tick is-major' : 'dial-tick',
      });
      this.ticks.push(tick);
      svg.appendChild(tick);
    }

    // Inner glass bezel
    svg.appendChild(
      createSvgEl('circle', {
        cx: 60,
        cy: 60,
        r: 36,
        fill: 'rgba(10,18,40,0.68)',
        stroke: 'rgba(34,211,238,0.52)',
        'stroke-width': 1.5,
      })
    );

    // Rotating handle & pointer needle
    this.rotor = createSvgEl('g', { class: 'dial-rotor' });
    this.rotor.appendChild(
      createSvgEl('circle', {
        cx: 60,
        cy: 60,
        r: 29,
        fill: 'none',
        stroke: 'rgba(232,121,249,0.34)',
        'stroke-width': 1.2,
        'stroke-dasharray': '14 8',
      })
    );
    this.rotor.appendChild(
      createSvgEl('line', {
        x1: 60,
        y1: 58,
        x2: 60,
        y2: 24,
        stroke: '#22d3ee',
        'stroke-width': 2.6,
        'stroke-linecap': 'round',
      })
    );
    this.rotor.appendChild(
      createSvgEl('circle', {
        cx: 60,
        cy: 22,
        r: 3.8,
        fill: '#ffffff',
      })
    );
    // Subtle grip nubs around dial center
    for (let i = 0; i < 3; i += 1) {
      const a = (i * 120 + 90) * (Math.PI / 180);
      this.rotor.appendChild(
        createSvgEl('circle', {
          cx: 60 + Math.cos(a) * 19,
          cy: 60 + Math.sin(a) * 19,
          r: 2.2,
          fill: 'rgba(34,211,238,0.65)',
        })
      );
    }
    svg.appendChild(this.rotor);

    // Center hub
    svg.appendChild(
      createSvgEl('circle', {
        cx: 60,
        cy: 60,
        r: 7,
        fill: '#0b1120',
        stroke: 'rgba(34,211,238,0.85)',
        'stroke-width': 1.6,
      })
    );
    svg.appendChild(
      createSvgEl('circle', {
        cx: 60,
        cy: 60,
        r: 2.4,
        fill: '#e879f9',
      })
    );

    this.element.appendChild(svg);
    this.renderAngle();
    this.bindEvents();
  }

  public setAngle(angleDeg: number): void {
    this.angleDeg = clampAngleDeg(angleDeg);
    this.lastTickStep = Math.round(this.angleDeg / DIAL_CLICK_STEP_DEG);
    this.renderAngle();
  }

  private renderAngle(): void {
    this.rotor.style.transform = `rotate(${this.angleDeg.toFixed(2)}deg)`;
    this.element.setAttribute('aria-valuenow', String(Math.round(this.angleDeg)));
    const nearestIdx = Math.round(((this.angleDeg + 84) / 168) * (this.ticks.length - 1));
    for (let i = 0; i < this.ticks.length; i += 1) {
      this.ticks[i].classList.toggle('is-lit', i === nearestIdx);
    }
  }

  private bindEvents(): void {
    this.element.addEventListener('pointerdown', (e) => {
      if (this.activePointerId !== null) return;
      this.activePointerId = e.pointerId;
      this.element.setPointerCapture(e.pointerId);
      this.element.classList.add('is-dragging');
      this.callbacks.onInteract();

      const rect = this.element.getBoundingClientRect();
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;
      this.prevPointerAngle = Math.atan2(e.clientY - cy, e.clientX - cx);
      this.prevPointerX = e.clientX;
      this.prevTimeMs = performance.now();
    });

    this.element.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.activePointerId) return;
      const rect = this.element.getBoundingClientRect();
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;
      const dx = e.clientX - cx;
      const dy = e.clientY - cy;
      const dist = Math.hypot(dx, dy);

      let deltaDeg = 0;
      if (dist >= DIAL_FALLBACK_RADIUS_PX) {
        const currAngle = Math.atan2(dy, dx);
        let diff = currAngle - this.prevPointerAngle;
        if (diff > Math.PI) diff -= Math.PI * 2;
        if (diff < -Math.PI) diff += Math.PI * 2;
        deltaDeg = ((diff * 180) / Math.PI) * DIAL_GEAR_RATIO;
        this.prevPointerAngle = currAngle;
      } else {
        deltaDeg = (e.clientX - this.prevPointerX) * DIAL_FALLBACK_DEG_PER_PX;
      }
      this.prevPointerX = e.clientX;

      const next = clampAngleDeg(this.angleDeg + deltaDeg);
      if (Math.abs(next - this.angleDeg) > 1e-4) {
        this.angleDeg = next;
        this.renderAngle();
        this.callbacks.onChange(this.angleDeg);

        const now = performance.now();
        const dtSec = Math.max(0.012, (now - this.prevTimeMs) / 1000);
        this.prevTimeMs = now;

        const step = Math.round(this.angleDeg / DIAL_CLICK_STEP_DEG);
        if (step !== this.lastTickStep) {
          this.lastTickStep = step;
          const speed = Math.min(1, Math.abs(deltaDeg) / (dtSec * 120));
          this.callbacks.onTick(speed);
        }
      }
    });

    const endDrag = (e: PointerEvent): void => {
      if (e.pointerId !== this.activePointerId) return;
      this.activePointerId = null;
      this.element.classList.remove('is-dragging');
      if (this.element.hasPointerCapture(e.pointerId)) {
        this.element.releasePointerCapture(e.pointerId);
      }
    };

    this.element.addEventListener('pointerup', endDrag);
    this.element.addEventListener('pointercancel', endDrag);
  }
}
