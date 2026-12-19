export interface EngineAudioState {
  rpm: number;
  throttle: number;
  speedRatio: number;
  handbrake: boolean;
  paused: boolean;
}

/**
 * Small synthesized engine: three oscillators for the exhaust note and filtered
 * noise for road and wind. No audio files are needed.
 */
export class EngineAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private engineGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private oscLow: OscillatorNode | null = null;
  private oscMid: OscillatorNode | null = null;
  private oscHigh: OscillatorNode | null = null;
  private noiseGain: GainNode | null = null;
  private noiseFilter: BiquadFilterNode | null = null;
  private enabled = true;
  private failed = false;

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(enabled ? 0.5 : 0, this.ctx.currentTime, 0.06);
    }
  }

  /** Create or resume the audio context. Must be called from a user gesture. */
  unlock(): void {
    if (this.failed) return;
    try {
      if (!this.ctx) this.init();
      // Also resume after a phone call, app switch, or other audio interruption.
      if (this.ctx && this.ctx.state !== 'running') {
        void this.ctx.resume().catch(() => undefined);
      }
    } catch {
      this.failed = true;
    }
  }

  private init(): void {
    const Ctor: typeof AudioContext | undefined =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) {
      this.failed = true;
      return;
    }
    const ctx = new Ctor();
    this.ctx = ctx;

    const master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);
    this.master = master;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 520;
    filter.Q.value = 1.1;
    filter.connect(master);
    this.engineFilter = filter;

    const engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineGain.connect(filter);
    this.engineGain = engineGain;

    const low = ctx.createOscillator();
    low.type = 'sawtooth';
    low.frequency.value = 44;
    const lowGain = ctx.createGain();
    lowGain.gain.value = 0.5;
    low.connect(lowGain).connect(engineGain);
    low.start();
    this.oscLow = low;

    const mid = ctx.createOscillator();
    mid.type = 'square';
    mid.frequency.value = 22;
    const midGain = ctx.createGain();
    midGain.gain.value = 0.32;
    mid.connect(midGain).connect(engineGain);
    mid.start();
    this.oscMid = mid;

    const high = ctx.createOscillator();
    high.type = 'triangle';
    high.frequency.value = 88;
    const highGain = ctx.createGain();
    highGain.gain.value = 0.22;
    high.connect(highGain).connect(engineGain);
    high.start();
    this.oscHigh = high;

    // Filtered noise bed for tyres and wind.
    const length = Math.floor(ctx.sampleRate * 2);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.04 * white) / 1.04;
      data[i] = last * 3.2 + white * 0.25;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const noiseFilter = ctx.createBiquadFilter();
    noiseFilter.type = 'lowpass';
    noiseFilter.frequency.value = 720;
    const noiseGain = ctx.createGain();
    noiseGain.gain.value = 0;
    noise.connect(noiseFilter).connect(noiseGain).connect(master);
    noise.start();
    this.noiseFilter = noiseFilter;
    this.noiseGain = noiseGain;
  }

  update(state: EngineAudioState): void {
    const ctx = this.ctx;
    if (!ctx || !this.master || !this.engineGain || !this.engineFilter || !this.oscLow || !this.oscMid || !this.oscHigh) return;
    if (ctx.state !== 'running') return;
    const t = ctx.currentTime;
    const rpm = Math.max(0, Math.min(1, state.rpm));
    const throttle = Math.max(0, Math.min(1, state.throttle));
    const speed = Math.max(0, Math.min(1, state.speedRatio));
    const active = this.enabled && !state.paused;

    const base = 40 + rpm * 128 + throttle * 18;
    const smooth = 0.045;
    this.oscLow.frequency.setTargetAtTime(base, t, smooth);
    this.oscMid.frequency.setTargetAtTime(base * 0.5, t, smooth);
    this.oscHigh.frequency.setTargetAtTime(base * 2.01, t, smooth);
    this.engineFilter.frequency.setTargetAtTime(340 + rpm * 1550 + throttle * 850, t, 0.06);
    this.engineGain.gain.setTargetAtTime(active ? 0.028 + throttle * 0.065 + rpm * 0.035 : 0, t, 0.07);

    if (this.noiseGain && this.noiseFilter) {
      this.noiseFilter.frequency.setTargetAtTime(520 + speed * 1100, t, 0.08);
      const skid = state.handbrake && speed > 0.12 ? 0.05 : 0;
      this.noiseGain.gain.setTargetAtTime(active ? 0.01 + speed * 0.045 + skid : 0, t, 0.08);
    }
    this.master.gain.setTargetAtTime(this.enabled ? 0.5 : 0, t, 0.06);
  }

  dispose(): void {
    try {
      void this.ctx?.close();
    } catch {
      // ignore
    }
    this.ctx = null;
    this.master = null;
    this.engineGain = null;
    this.engineFilter = null;
    this.oscLow = null;
    this.oscMid = null;
    this.oscHigh = null;
    this.noiseGain = null;
    this.noiseFilter = null;
  }
}
