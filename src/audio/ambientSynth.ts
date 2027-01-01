import { CANON_CHORD_DURATION, MAX_AMBIENT_VOICES } from '../config/constants';
import { CANON_PROGRESSION, type ChordVoicing } from '../config/palette';
import type { Simulation } from '../physics/simulation';

interface ActiveVoice {
  stopAt: number;
  gain: GainNode;
  osc: OscillatorNode;
}

/**
 * Proximity- and speed-reactive ambient music box / bell synthesizer
 * following Pachelbel's Canon in D chord progression (D -> A -> Bm -> F#m -> G -> D -> G -> A).
 */
export class AmbientSynth {
  private ctx: AudioContext;
  private dry: AudioNode;
  private send: AudioNode;
  private ballTimers = new Map<number, number>();
  private voices: ActiveVoice[] = [];

  private chordIndex = 0;
  private chordElapsed = 0;
  private wasPlaying = false;

  constructor(ctx: AudioContext, dry: AudioNode, send: AudioNode) {
    this.ctx = ctx;
    this.dry = dry;
    this.send = send;
  }

  public getCurrentChord(): ChordVoicing {
    return CANON_PROGRESSION[this.chordIndex];
  }

  public getChordNoteForRing(ringIndex: number): number {
    const notes = this.getCurrentChord().notesHz;
    // Innermost ring (0) -> highest chord tone; outermost ring (5) -> lower chord tone
    const idx = Math.max(0, Math.min(notes.length - 1, notes.length - 1 - ringIndex));
    return notes[idx];
  }

  public resetProgression(): void {
    this.chordIndex = 0;
    this.chordElapsed = 0;
    this.wasPlaying = false;
  }

  public update(sim: Simulation, dt: number): void {
    const now = this.ctx.currentTime;
    this.pruneVoices(now);

    const aliveIds = new Set<number>();
    let flyingCount = 0;
    for (let i = 0; i < sim.balls.length; i += 1) {
      if (sim.balls[i].state === 'flying') flyingCount += 1;
    }

    if (flyingCount > 0) {
      if (!this.wasPlaying) {
        this.wasPlaying = true;
        this.chordIndex = 0;
        this.chordElapsed = 0;
        this.triggerBassPad(this.getCurrentChord().rootHz);
      } else {
        this.chordElapsed += dt;
        if (this.chordElapsed >= CANON_CHORD_DURATION) {
          this.chordElapsed -= CANON_CHORD_DURATION;
          this.chordIndex = (this.chordIndex + 1) % CANON_PROGRESSION.length;
          this.triggerBassPad(this.getCurrentChord().rootHz);
        }
      }
    } else if (this.wasPlaying) {
      this.wasPlaying = false;
      this.chordElapsed = 0;
    }

    const chordNotes = this.getCurrentChord().notesHz;

    for (let i = 0; i < sim.balls.length; i += 1) {
      const b = sim.balls[i];
      if (b.state !== 'flying') continue;
      aliveIds.add(b.id);

      const r = Math.hypot(b.x, b.y);
      const speed = Math.hypot(b.vx, b.vy);

      // Closer balls play faster & higher notes within the active Canon chord
      const prox = Math.max(0, Math.min(1, 1 - (r - 0.1) / 1.35));
      const interval = 0.56 - prox * 0.36;

      const timer = (this.ballTimers.get(b.id) ?? 0) + dt;
      if (timer >= interval) {
        this.ballTimers.set(b.id, timer - interval);
        const speedBias = Math.min(0.28, speed * 0.1);
        const scalePos = Math.max(0, Math.min(1, prox * 0.8 + speedBias));
        const idx = Math.min(
          chordNotes.length - 1,
          Math.floor(scalePos * (chordNotes.length - 1))
        );
        const freq = chordNotes[idx];
        const amp = 0.026 + prox * 0.03;
        this.triggerNote(freq, amp, 0.58 - prox * 0.12, 'sine');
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

  public playOrbitBell(ringIndex: number): void {
    const freq = this.getChordNoteForRing(ringIndex);
    this.triggerNote(freq, 0.038, 0.9, 'sine');
    // Subtle shimmering octave harmonic
    this.triggerNote(freq * 2, 0.011, 0.44, 'triangle');
  }

  /** Warm, quiet root pad reinforcing the Canon chord change */
  private triggerBassPad(rootHz: number): void {
    const now = this.ctx.currentTime;
    const duration = CANON_CHORD_DURATION * 0.92;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(rootHz, now);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.036, now + 0.24);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(this.dry);
    gain.connect(this.send);

    osc.start(now);
    osc.stop(now + duration + 0.05);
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
