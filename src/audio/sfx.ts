import type { CelestialMode } from '../types';

/**
 * Procedural sound effects for dial ticks, plasma charging, launch bursts,
 * celestial impacts/absorptions, mode switches, and clearing.
 */
export class SfxPlayer {
  private ctx: AudioContext;
  private dry: AudioNode;
  private send: AudioNode;
  private noiseBuffer: AudioBuffer;

  private chargeOsc: OscillatorNode | null = null;
  private chargeFilter: BiquadFilterNode | null = null;
  private chargeGain: GainNode | null = null;

  constructor(ctx: AudioContext, dry: AudioNode, send: AudioNode, noiseBuffer: AudioBuffer) {
    this.ctx = ctx;
    this.dry = dry;
    this.send = send;
    this.noiseBuffer = noiseBuffer;
  }

  public playDialTick(speed: number): void {
    const now = this.ctx.currentTime;
    const s = Math.max(0, Math.min(1, speed));

    // Crisp mechanical bandpass click
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1800 + s * 1400;
    filter.Q.value = 6.5;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.11 + s * 0.06, now + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.018);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.dry);
    src.start(now, Math.random() * 0.2, 0.024);

    // Subtle metallic sine pip
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(620 + s * 280, now);
    osc.frequency.exponentialRampToValueAtTime(280, now + 0.014);

    const oGain = this.ctx.createGain();
    oGain.gain.setValueAtTime(0.04, now);
    oGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.016);

    osc.connect(oGain);
    oGain.connect(this.dry);
    osc.start(now);
    osc.stop(now + 0.02);
  }

  public startCharge(power: number): void {
    this.endCharge();
    const now = this.ctx.currentTime;
    const p = Math.max(0, Math.min(1, power));

    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(110 + p * 330, now);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(360 + p * 1900, now);
    filter.Q.value = 4.2;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.065, now + 0.04);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.dry);
    osc.start(now);

    this.chargeOsc = osc;
    this.chargeFilter = filter;
    this.chargeGain = gain;
  }

  public updateCharge(power: number): void {
    if (!this.chargeOsc || !this.chargeFilter) return;
    const now = this.ctx.currentTime;
    const p = Math.max(0, Math.min(1, power));
    this.chargeOsc.frequency.setTargetAtTime(110 + p * 330, now, 0.025);
    this.chargeFilter.frequency.setTargetAtTime(360 + p * 1900, now, 0.025);
  }

  public endCharge(): void {
    if (!this.chargeOsc || !this.chargeGain) return;
    const now = this.ctx.currentTime;
    const osc = this.chargeOsc;
    const gain = this.chargeGain;
    this.chargeOsc = null;
    this.chargeFilter = null;
    this.chargeGain = null;

    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
    osc.stop(now + 0.09);
  }

  public playLaunch(power: number): void {
    const now = this.ctx.currentTime;
    const p = Math.max(0, Math.min(1, power));

    // Punchy plasma sweep
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(380 + p * 180, now);
    osc.frequency.exponentialRampToValueAtTime(68, now + 0.24);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1600 + p * 1800, now);
    filter.frequency.exponentialRampToValueAtTime(180, now + 0.26);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.14 + p * 0.08, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.dry);
    gain.connect(this.send);
    osc.start(now);
    osc.stop(now + 0.3);

    // Crisp transient noise burst
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const nFilter = this.ctx.createBiquadFilter();
    nFilter.type = 'highpass';
    nFilter.frequency.value = 900;
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.09 + p * 0.06, now);
    nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);

    src.connect(nFilter);
    nFilter.connect(nGain);
    nGain.connect(this.dry);
    src.start(now, 0, 0.11);
  }

  public playSunAbsorb(): void {
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2200, now);
    filter.frequency.exponentialRampToValueAtTime(260, now + 0.26);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.12, now + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.dry);
    gain.connect(this.send);
    src.start(now, 0, 0.32);

    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.24);
    const oGain = this.ctx.createGain();
    oGain.gain.setValueAtTime(0.09, now);
    oGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);
    osc.connect(oGain);
    oGain.connect(this.send);
    osc.start(now);
    osc.stop(now + 0.28);
  }

  public playJupiterBounce(impact: number): void {
    const now = this.ctx.currentTime;
    const amp = 0.1 + impact * 0.1;

    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(260, now + 0.055);
    osc.frequency.exponentialRampToValueAtTime(108, now + 0.2);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(amp, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);

    osc.connect(gain);
    gain.connect(this.dry);
    gain.connect(this.send);
    osc.start(now);
    osc.stop(now + 0.26);
  }

  public playBlackHoleAbsorb(): void {
    const now = this.ctx.currentTime;
    const freqs = [220, 228];
    for (let i = 0; i < freqs.length; i += 1) {
      const osc = this.ctx.createOscillator();
      osc.type = i === 0 ? 'sine' : 'triangle';
      // Smooth upward spin-up as angular velocity climbs, then drop into the singularity
      osc.frequency.setValueAtTime(freqs[i], now);
      osc.frequency.exponentialRampToValueAtTime(560 + i * 24, now + 0.95);
      osc.frequency.exponentialRampToValueAtTime(48 + i * 4, now + 1.42);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(i === 0 ? 0.08 : 0.04, now + 0.07);
      gain.gain.linearRampToValueAtTime(i === 0 ? 0.095 : 0.05, now + 0.98);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.45);

      osc.connect(gain);
      gain.connect(this.dry);
      gain.connect(this.send);
      osc.start(now);
      osc.stop(now + 1.48);
    }
  }

  public playPlanetHit(noteHz: number, impact: number): void {
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(noteHz * 0.5, now);
    osc.frequency.exponentialRampToValueAtTime(noteHz * 0.52, now + 0.06);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.06 + impact * 0.05, now + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);

    osc.connect(gain);
    gain.connect(this.dry);
    gain.connect(this.send);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  public playModeChange(mode: CelestialMode): void {
    const now = this.ctx.currentTime;
    const pair: [number, number] =
      mode === 'sun'
        ? [440, 659.25]
        : mode === 'jupiter'
          ? [293.66, 440]
          : mode === 'blackhole'
            ? [220, 369.99]
            : [587.33, 880];

    for (let i = 0; i < 2; i += 1) {
      const t0 = now + i * 0.055;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(pair[i], t0);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(0.08, t0 + 0.014);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.36);

      osc.connect(gain);
      gain.connect(this.dry);
      gain.connect(this.send);
      osc.start(t0);
      osc.stop(t0 + 0.38);
    }
  }

  public playClear(): void {
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(280, now);
    filter.frequency.exponentialRampToValueAtTime(2800, now + 0.22);
    filter.Q.value = 1.8;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.09, now + 0.16);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.send);
    src.start(now, 0, 0.3);
  }
}
