import type { Simulation } from '../physics/simulation';
import type { SimEvent } from '../types';
import { AmbientSynth } from './ambientSynth';
import { SfxPlayer } from './sfx';

/**
 * Web Audio API master graph with iOS Safari safe unlocking,
 * subtle stereo delay space reverb, compressor limiting, and mute control.
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private dryGain: GainNode | null = null;
  private delaySend: GainNode | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private sfx: SfxPlayer | null = null;
  private ambient: AmbientSynth | null = null;

  private unlocked = false;
  private muted = false;

  constructor(initialMuted = false) {
    this.muted = initialMuted;
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx || !this.unlocked) return;
      if (document.hidden) {
        void this.ctx.suspend();
      } else if (!this.muted) {
        void this.ctx.resume();
      }
    });
  }

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.buildGraph(this.ctx);
    }

    if (this.ctx.state === 'suspended' && !this.muted) {
      void this.ctx.resume();
    }

    if (!this.unlocked && this.ctx) {
      // Silent 1-sample buffer unlocks audio playback reliably on iOS Safari
      try {
        const silent = this.ctx.createBuffer(1, 1, this.ctx.sampleRate);
        const src = this.ctx.createBufferSource();
        src.buffer = silent;
        src.connect(this.ctx.destination);
        src.start(0);
      } catch {
        // Ignore browser-specific errors
      }
      this.unlocked = true;
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.78, now, 0.03);
    if (muted) {
      this.sfx?.endCharge();
    } else if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public playDialTick(speed: number): void {
    if (!this.canPlay()) return;
    this.sfx?.playDialTick(speed);
  }

  public startCharge(power: number): void {
    if (!this.canPlay()) return;
    this.sfx?.startCharge(power);
  }

  public updateCharge(power: number): void {
    if (!this.canPlay()) return;
    this.sfx?.updateCharge(power);
  }

  public endCharge(): void {
    this.sfx?.endCharge();
  }

  public handleEvents(events: SimEvent[]): void {
    if (!this.canPlay() || events.length === 0) return;
    for (let i = 0; i < events.length; i += 1) {
      const ev = events[i];
      switch (ev.type) {
        case 'launch':
          this.sfx?.playLaunch(ev.power);
          break;
        case 'sun_absorb':
          this.sfx?.playSunAbsorb();
          break;
        case 'jupiter_bounce':
          this.sfx?.playJupiterBounce(ev.impact);
          break;
        case 'bh_absorb':
          this.sfx?.playBlackHoleAbsorb();
          break;
        case 'planet_hit':
          this.sfx?.playPlanetHit(ev.noteHz, ev.impact);
          break;
        case 'orbit_cross':
          this.ambient?.playOrbitBell(ev.noteHz);
          break;
        case 'mode_change':
          this.sfx?.playModeChange(ev.to);
          break;
        case 'clear':
          this.sfx?.playClear();
          break;
      }
    }
  }

  public updateAmbient(sim: Simulation, dt: number): void {
    if (!this.canPlay()) return;
    this.ambient?.update(sim, dt);
  }

  private canPlay(): boolean {
    return !this.muted && this.unlocked && this.ctx !== null && this.ctx.state === 'running';
  }

  private buildGraph(ctx: AudioContext): void {
    const dryGain = ctx.createGain();
    dryGain.gain.value = 0.85;

    const delaySend = ctx.createGain();
    delaySend.gain.value = 0.45;

    // Gentle stereo-feel feedback delay with lowpass damping
    const delayL = ctx.createDelay(1.0);
    delayL.delayTime.value = 0.27;
    const delayR = ctx.createDelay(1.0);
    delayR.delayTime.value = 0.39;

    const lpf = ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.frequency.value = 2400;

    const feedback = ctx.createGain();
    feedback.gain.value = 0.36;

    const wetGain = ctx.createGain();
    wetGain.gain.value = 0.28;

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -14;
    compressor.knee.value = 18;
    compressor.ratio.value = 4;
    compressor.attack.value = 0.004;
    compressor.release.value = 0.16;

    const masterGain = ctx.createGain();
    masterGain.gain.value = this.muted ? 0 : 0.78;

    dryGain.connect(compressor);

    delaySend.connect(lpf);
    lpf.connect(delayL);
    delayL.connect(delayR);
    delayR.connect(feedback);
    feedback.connect(lpf);

    delayL.connect(wetGain);
    delayR.connect(wetGain);
    wetGain.connect(compressor);

    compressor.connect(masterGain);
    masterGain.connect(ctx.destination);

    // Pre-generate short white noise buffer for mechanical clicks & plasma bursts
    const length = Math.floor(ctx.sampleRate * 0.45);
    const noise = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }

    this.dryGain = dryGain;
    this.delaySend = delaySend;
    this.masterGain = masterGain;
    this.noiseBuffer = noise;

    this.sfx = new SfxPlayer(ctx, dryGain, delaySend, noise);
    this.ambient = new AmbientSynth(ctx, dryGain, delaySend);
  }

  public getDebugState(): { hasContext: boolean; hasNoise: boolean; hasDry: boolean; hasSend: boolean } {
    return {
      hasContext: this.ctx !== null,
      hasNoise: this.noiseBuffer !== null,
      hasDry: this.dryGain !== null,
      hasSend: this.delaySend !== null,
    };
  }
}
