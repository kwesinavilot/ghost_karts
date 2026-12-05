// Synthesised sound. No AudioContext exists until unlock() runs from a user gesture.
export type Sfx = 'boost' | 'hit' | 'pickup' | 'beep' | 'go' | 'turbo' | 'lap' | 'spook';

export class GameAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private engGain: GainNode | null = null;
  private osc1: OscillatorNode | null = null;
  private osc2: OscillatorNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  muted = false;

  /** True once the context was created (after a user gesture). */
  get started(): boolean {
    return this.ctx !== null;
  }

  /** Create the context on first gesture, resume it on later ones. */
  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    try {
      const ctx = new Ctor();
      this.ctx = ctx;
      this.master = ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.5;
      this.master.connect(ctx.destination);
      this.engGain = ctx.createGain();
      this.engGain.gain.value = 0;
      this.engGain.connect(this.master);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 700;
      lp.connect(this.engGain);
      this.osc1 = ctx.createOscillator();
      this.osc1.type = 'sawtooth';
      this.osc2 = ctx.createOscillator();
      this.osc2.type = 'square';
      this.osc1.connect(lp);
      this.osc2.connect(lp);
      this.osc1.start();
      this.osc2.start();
      const len = ctx.sampleRate >> 2;
      this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    } catch {
      this.ctx = null;
    }
  }

  setMuted(m: boolean): void {
    this.muted = m;
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.5, this.ctx.currentTime, 0.02);
  }

  /** Engine hum follows speed (u/s). Pass active=false to silence it. */
  engine(speed: number, active: boolean, boosting: boolean): void {
    if (!this.ctx || !this.engGain || !this.osc1 || !this.osc2) return;
    const t = this.ctx.currentTime;
    const k = Math.min(Math.abs(speed) / 42, 1);
    const f = 55 + k * 130 + (boosting ? 30 : 0);
    this.osc1.frequency.setTargetAtTime(f, t, 0.05);
    this.osc2.frequency.setTargetAtTime(f * 1.5, t, 0.05);
    this.engGain.gain.setTargetAtTime(active ? 0.05 + k * 0.07 : 0, t, 0.08);
  }

  private tone(freq: number, dur: number, type: OscillatorType, vol: number, slideTo = 0): void {
    if (!this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slideTo > 0) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g);
    g.connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private noise(dur: number, vol: number, freq: number): void {
    if (!this.ctx || !this.master || !this.noiseBuf) return;
    const t = this.ctx.currentTime;
    const s = this.ctx.createBufferSource();
    s.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f);
    f.connect(g);
    g.connect(this.master);
    s.start(t);
    s.stop(t + dur + 0.02);
  }

  play(e: Sfx): void {
    if (!this.ctx || this.muted) return;
    switch (e) {
      case 'beep':
        this.tone(440, 0.18, 'square', 0.18);
        break;
      case 'go':
        this.tone(880, 0.45, 'square', 0.2);
        break;
      case 'boost':
        this.noise(0.5, 0.3, 1800);
        this.tone(220, 0.4, 'sawtooth', 0.12, 660);
        break;
      case 'turbo':
        this.tone(330, 0.3, 'triangle', 0.2, 990);
        break;
      case 'hit':
        this.noise(0.4, 0.4, 300);
        this.tone(180, 0.4, 'sawtooth', 0.2, 50);
        break;
      case 'pickup':
        this.tone(660, 0.08, 'square', 0.14);
        setTimeout(() => this.tone(990, 0.12, 'square', 0.14), 70);
        break;
      case 'spook':
        this.tone(520, 0.5, 'sine', 0.12, 180);
        break;
      case 'lap':
        this.tone(523, 0.12, 'triangle', 0.2);
        setTimeout(() => this.tone(784, 0.2, 'triangle', 0.2), 110);
        break;
    }
  }
}
