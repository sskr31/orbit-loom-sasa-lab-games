import { MAX_AMBIENT_VOICES } from '../config/constants';
import { LYDIAN_SCALE_HZ } from '../config/palette';
import type { Simulation } from '../physics/simulation';

interface ActiveVoice {
  stopAt: number;
  gain: GainNode;
  osc: OscillatorNode;
}

/**
 * Proximity- and speed-reactive ambient music box / bell synthesizer
 * tuned to D Lydian so multiple orbiting balls weave lush harmonies.
 */
export class AmbientSynth {
  private ctx: AudioContext;
  private dry: AudioNode;
  private send: AudioNode;
  private ballTimers = new Map<number, number>();
  private voices: ActiveVoice[] = [];

  constructor(ctx: AudioContext, dry: AudioNode, send: AudioNode) {
    this.ctx = ctx;
    this.dry = dry;
    this.send = send;
  }

  public update(sim: Simulation, dt: number): void {
    const now = this.ctx.currentTime;
    this.pruneVoices(now);

    const aliveIds = new Set<number>();
    for (let i = 0; i < sim.balls.length; i += 1) {
      const b = sim.balls[i];
      if (b.state !== 'flying') continue;
      aliveIds.add(b.id);

      const r = Math.hypot(b.x, b.y);
      const speed = Math.hypot(b.vx, b.vy);

      // Closer balls play faster & higher notes
      const prox = Math.max(0, Math.min(1, 1 - (r - 0.1) / 1.35));
      const interval = 0.56 - prox * 0.36;

      const timer = (this.ballTimers.get(b.id) ?? 0) + dt;
      if (timer >= interval) {
        this.ballTimers.set(b.id, timer - interval);
        const speedBias = Math.min(0.28, speed * 0.1);
        const scalePos = Math.max(0, Math.min(1, prox * 0.8 + speedBias));
        const idx = Math.min(
          LYDIAN_SCALE_HZ.length - 1,
          Math.floor(scalePos * (LYDIAN_SCALE_HZ.length - 1))
        );
        const freq = LYDIAN_SCALE_HZ[idx];
        const amp = 0.024 + prox * 0.03;
        this.triggerNote(freq, amp, 0.55 - prox * 0.12, 'sine');
      } else {
        this.ballTimers.set(b.id, timer);
      }
    }

    // Remove timers for vanished balls
    for (const id of this.ballTimers.keys()) {
      if (!aliveIds.has(id)) {
        this.ballTimers.delete(id);
      }
    }
  }

  public playOrbitBell(noteHz: number): void {
    this.triggerNote(noteHz, 0.038, 0.85, 'sine');
    // Subtle shimmering upper harmonic
    this.triggerNote(noteHz * 2, 0.011, 0.42, 'triangle');
  }

  private triggerNote(freq: number, amplitude: number, duration: number, type: OscillatorType): void {
    const now = this.ctx.currentTime;
    this.pruneVoices(now);

    if (this.voices.length >= MAX_AMBIENT_VOICES) {
      const oldest = this.voices.shift();
      if (oldest) {
        oldest.gain.gain.cancelScheduledValues(now);
        oldest.gain.gain.setTargetAtTime(0.0001, now, 0.015);
        try {
          oldest.osc.stop(now + 0.06);
        } catch {
          // Ignore already-stopped oscillator
        }
      }
    }

    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(amplitude, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(this.dry);
    gain.connect(this.send);

    osc.start(now);
    osc.stop(now + duration + 0.03);

    this.voices.push({ stopAt: now + duration + 0.03, gain, osc });
  }

  private pruneVoices(now: number): void {
    while (this.voices.length > 0 && this.voices[0].stopAt <= now) {
      this.voices.shift();
    }
  }
}
