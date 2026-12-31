import type { Simulation } from '../physics/simulation';
import type { SimEvent } from '../types';
import { AmbientSynth } from './ambientSynth';
import { SfxPlayer } from './sfx';

/** Minimal valid silent WAV (PCM mono) used once on iOS Safari to wake the media audio route */
const SILENT_WAV_DATA_URI =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

type AudioSessionNavigator = Navigator & {
  audioSession?: { type: string };
};

type WebkitAudioWindow = Window & {
  webkitAudioContext?: typeof AudioContext;
};

interface PendingEvents {
  atMs: number;
  events: SimEvent[];
}

/**
 * Web Audio API master graph with robust iOS Safari unlocking:
 * - Audio Session API (`playback`) + silent `<audio>` fallback for iPhone mute-switch compatibility
 * - Global capture listeners on touchend / click / pointerup / touchstart / pointerdown / keydown
 * - Handles both `suspended` and iOS-specific `interrupted` AudioContext states
 * - Retries unlocking until `ctx.state === 'running'` is confirmed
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
  private htmlAudioPrimed = false;
  private pending: PendingEvents | null = null;

  private readonly onGestureUnlock = (): void => {
    if (this.muted) return;
    if (!this.ctx || (this.ctx.state as string) !== 'running' || !this.unlocked) {
      this.unlock();
    }
  };

  constructor(initialMuted = false) {
    this.muted = initialMuted;

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (!this.ctx) return;
        const state = this.ctx.state as string;
        if (document.hidden) {
          if (state === 'running') {
            void this.ctx.suspend();
          }
        } else if (!this.muted && state !== 'running' && state !== 'closed') {
          this.tryResume();
        }
      });
    }

    if (typeof window !== 'undefined') {
      const opts: AddEventListenerOptions = { capture: true, passive: true };
      window.addEventListener('touchstart', this.onGestureUnlock, opts);
      window.addEventListener('touchend', this.onGestureUnlock, opts);
      window.addEventListener('pointerdown', this.onGestureUnlock, opts);
      window.addEventListener('pointerup', this.onGestureUnlock, opts);
      window.addEventListener('click', this.onGestureUnlock, opts);
      window.addEventListener('keydown', this.onGestureUnlock, opts);

      const onReturn = (): void => {
        if (!this.ctx || this.muted) return;
        const state = this.ctx.state as string;
        if (state !== 'running' && state !== 'closed') {
          this.tryResume();
        }
      };
      window.addEventListener('pageshow', onReturn);
      window.addEventListener('focus', onReturn);
    }
  }

  public unlock(): void {
    // 1. iOS 17+ Audio Session API: route Web Audio through media playback (works even with mute switch ON)
    this.configureAudioSession();

    // 2. Lazily create AudioContext inside user gesture
    if (!this.ctx) {
      const win = typeof window !== 'undefined' ? (window as WebkitAudioWindow) : undefined;
      const AudioCtx =
        (typeof AudioContext !== 'undefined' ? AudioContext : undefined) || win?.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.buildGraph(this.ctx);
      this.ctx.addEventListener?.('statechange', () => {
        if (!this.ctx) return;
        const isRunning = (this.ctx.state as string) === 'running';
        this.unlocked = isRunning;
        if (isRunning) {
          this.flushPendingEvents();
        }
      });
    }

    const state = this.ctx.state as string;

    // 3. Prime HTMLAudioElement fallback once on iOS Safari (15-16 compatibility)
    if (!this.htmlAudioPrimed && !this.muted) {
      this.primeHtmlAudio();
    }

    // 4. Resume from either 'suspended' or iOS-specific 'interrupted' state
    if (state !== 'running' && state !== 'closed' && !this.muted) {
      this.tryResume();
    }

    // 5. Play a 1-sample silent buffer while inside the gesture to nudge WebKit audio hardware
    if (!this.unlocked && this.ctx && state !== 'closed') {
      try {
        const silent = this.ctx.createBuffer(1, 1, this.ctx.sampleRate);
        const src = this.ctx.createBufferSource();
        src.buffer = silent;
        src.connect(this.ctx.destination);
        src.start(0);
      } catch {
        // Ignore browser-specific errors
      }
    }

    // Only mark unlocked once the context is genuinely running so subsequent gestures keep retrying
    if ((this.ctx.state as string) === 'running') {
      this.unlocked = true;
      this.flushPendingEvents();
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.78, now, 0.03);
    if (muted) {
      this.pending = null;
      this.sfx?.endCharge();
    } else if ((this.ctx.state as string) !== 'running' && (this.ctx.state as string) !== 'closed') {
      this.tryResume();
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
    if (events.length === 0 || this.muted) return;
    if (!this.canPlay()) {
      // Queue very recent events (e.g. first-tap launch) so they play right after resume() resolves
      if (this.ctx && (this.ctx.state as string) !== 'closed') {
        this.pending = { atMs: Date.now(), events: [...events] };
      }
      return;
    }
    this.dispatchEvents(events);
  }

  public updateAmbient(sim: Simulation, dt: number): void {
    if (!this.canPlay()) return;
    this.ambient?.update(sim, dt);
  }

  private dispatchEvents(events: SimEvent[]): void {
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

  private flushPendingEvents(): void {
    if (!this.pending || !this.canPlay()) return;
    const { atMs, events } = this.pending;
    this.pending = null;
    if (Date.now() - atMs <= 300) {
      this.dispatchEvents(events);
    }
  }

  private tryResume(): void {
    if (!this.ctx) return;
    try {
      const promise = this.ctx.resume();
      if (promise && typeof promise.then === 'function') {
        void promise
          .then(() => {
            if (this.ctx && (this.ctx.state as string) === 'running') {
              this.unlocked = true;
              this.flushPendingEvents();
            }
          })
          .catch(() => {
            // Will retry on the next user gesture
          });
      }
    } catch {
      // Ignore errors outside gesture
    }
  }

  private configureAudioSession(): void {
    if (typeof navigator === 'undefined') return;
    try {
      const nav = navigator as AudioSessionNavigator;
      if (nav.audioSession && nav.audioSession.type !== 'playback') {
        nav.audioSession.type = 'playback';
      }
    } catch {
      // Non-writable or unsupported browser
    }
  }

  private primeHtmlAudio(): void {
    if (typeof Audio === 'undefined') return;
    try {
      const audio = new Audio(SILENT_WAV_DATA_URI);
      audio.setAttribute('playsinline', '');
      (audio as HTMLAudioElement & { playsInline?: boolean }).playsInline = true;
      audio.volume = 0.01;
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.then === 'function') {
        void playPromise
          .then(() => {
            this.htmlAudioPrimed = true;
          })
          .catch(() => {
            // Retry on next gesture (e.g. touchend / click)
          });
      } else {
        this.htmlAudioPrimed = true;
      }
    } catch {
      // Ignore environments without HTMLAudioElement playback
    }
  }

  private canPlay(): boolean {
    return !this.muted && this.ctx !== null && (this.ctx.state as string) === 'running';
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

  public getDebugState(): {
    hasContext: boolean;
    hasNoise: boolean;
    hasDry: boolean;
    hasSend: boolean;
    unlocked: boolean;
    state: string;
  } {
    return {
      hasContext: this.ctx !== null,
      hasNoise: this.noiseBuffer !== null,
      hasDry: this.dryGain !== null,
      hasSend: this.delaySend !== null,
      unlocked: this.unlocked,
      state: this.ctx ? (this.ctx.state as string) : 'none',
    };
  }
}
