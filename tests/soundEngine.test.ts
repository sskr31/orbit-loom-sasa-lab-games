import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SoundEngine } from '../src/audio/soundEngine';

class FakeAudioParam {
  public value = 0;
  cancelScheduledValues(): void {}
  setValueAtTime(v: number): void {
    this.value = v;
  }
  linearRampToValueAtTime(v: number): void {
    this.value = v;
  }
  exponentialRampToValueAtTime(v: number): void {
    this.value = v;
  }
  setTargetAtTime(v: number): void {
    this.value = v;
  }
}

class FakeNode {
  connect(): void {}
}

class FakeGainNode extends FakeNode {
  public gain = new FakeAudioParam();
}

class FakeDelayNode extends FakeNode {
  public delayTime = new FakeAudioParam();
}

class FakeFilterNode extends FakeNode {
  public type = 'lowpass';
  public frequency = new FakeAudioParam();
  public Q = new FakeAudioParam();
}

class FakeCompressorNode extends FakeNode {
  public threshold = new FakeAudioParam();
  public knee = new FakeAudioParam();
  public ratio = new FakeAudioParam();
  public attack = new FakeAudioParam();
  public release = new FakeAudioParam();
}

class FakeBufferSourceNode extends FakeNode {
  public buffer: unknown = null;
  start(): void {}
  stop(): void {}
}

class FakeOscillatorNode extends FakeNode {
  public type = 'sine';
  public frequency = new FakeAudioParam();
  start(): void {}
  stop(): void {}
}

class MockAudioContext {
  public state: string = 'suspended';
  public sampleRate = 48000;
  public currentTime = 0;
  public destination = new FakeNode();
  public resumeCalls = 0;
  public suspendCalls = 0;
  public failNextResume = false;
  private listeners = new Map<string, Array<() => void>>();

  public createGain(): FakeGainNode {
    return new FakeGainNode();
  }
  public createDelay(): FakeDelayNode {
    return new FakeDelayNode();
  }
  public createBiquadFilter(): FakeFilterNode {
    return new FakeFilterNode();
  }
  public createDynamicsCompressor(): FakeCompressorNode {
    return new FakeCompressorNode();
  }
  public createOscillator(): FakeOscillatorNode {
    return new FakeOscillatorNode();
  }
  public createBufferSource(): FakeBufferSourceNode {
    return new FakeBufferSourceNode();
  }
  public createBuffer(_channels: number, length: number): { getChannelData: () => Float32Array } {
    const arr = new Float32Array(length);
    return { getChannelData: () => arr };
  }
  public addEventListener(event: string, cb: () => void): void {
    const list = this.listeners.get(event) ?? [];
    list.push(cb);
    this.listeners.set(event, list);
  }
  public emit(event: string): void {
    for (const cb of this.listeners.get(event) ?? []) cb();
  }
  public resume(): Promise<void> {
    this.resumeCalls += 1;
    if (this.failNextResume) {
      this.failNextResume = false;
      return Promise.reject(new Error('gesture required'));
    }
    this.state = 'running';
    this.emit('statechange');
    return Promise.resolve();
  }
  public suspend(): Promise<void> {
    this.suspendCalls += 1;
    this.state = 'suspended';
    this.emit('statechange');
    return Promise.resolve();
  }
}

describe('SoundEngine iOS Safari unlock behavior', () => {
  let lastCtx: MockAudioContext | null = null;
  let audioSession: { type: string };

  beforeEach(() => {
    lastCtx = null;
    audioSession = { type: 'auto' };

    vi.stubGlobal(
      'AudioContext',
      class extends MockAudioContext {
        constructor() {
          super();
          lastCtx = this;
        }
      }
    );

    vi.stubGlobal('navigator', { audioSession });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('sets iOS audioSession.type to ambient (respects mute switch) and unlocks from suspended', async () => {
    const engine = new SoundEngine(false);
    engine.unlock();
    await Promise.resolve();

    expect(audioSession.type).toBe('ambient');
    expect(lastCtx?.resumeCalls).toBe(1);
    expect(engine.getDebugState().unlocked).toBe(true);
    expect(engine.getDebugState().state).toBe('running');
  });

  it('recovers from iOS-specific interrupted state', async () => {
    const engine = new SoundEngine(false);
    engine.unlock();
    await Promise.resolve();
    expect(engine.getDebugState().unlocked).toBe(true);

    // Simulate iOS interruption (phone call, control center, app switch)
    if (lastCtx) {
      lastCtx.state = 'interrupted';
      lastCtx.emit('statechange');
    }
    expect(engine.getDebugState().unlocked).toBe(false);

    engine.unlock();
    await Promise.resolve();
    expect(lastCtx?.resumeCalls).toBe(2);
    expect(engine.getDebugState().unlocked).toBe(true);
    expect(engine.getDebugState().state).toBe('running');
  });

  it('does not falsely lock unlocked=true when first resume is rejected', async () => {
    vi.stubGlobal(
      'AudioContext',
      class extends MockAudioContext {
        constructor() {
          super();
          this.failNextResume = true;
          lastCtx = this;
        }
      }
    );

    const engine = new SoundEngine(false);
    engine.unlock();
    await Promise.resolve();
    await Promise.resolve();

    // Still suspended -> must NOT be marked unlocked so touchend/next tap retries
    expect(engine.getDebugState().unlocked).toBe(false);
    expect(engine.getDebugState().state).toBe('suspended');

    engine.unlock();
    await Promise.resolve();
    expect(lastCtx?.resumeCalls).toBe(2);
    expect(engine.getDebugState().unlocked).toBe(true);
  });

  it('respects mute toggle and resumes cleanly on unmute', async () => {
    const engine = new SoundEngine(false);
    engine.unlock();
    await Promise.resolve();

    engine.setMuted(true);
    expect(engine.isMuted()).toBe(true);

    if (lastCtx) {
      lastCtx.state = 'interrupted';
      lastCtx.emit('statechange');
    }
    engine.setMuted(false);
    await Promise.resolve();

    expect(engine.isMuted()).toBe(false);
    expect(engine.getDebugState().state).toBe('running');
  });
});
