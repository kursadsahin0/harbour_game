import type { Settings, SettingsData } from '../settings/Settings';

/**
 * Procedural sound for LAST HARBOR (GDD 21 §21.18, decision D-P15-09): every sound is made with
 * the Web Audio API at run time, so there is no audio file, no licence and no download.
 *
 * Mixing graph (audio-design skill): sources → SFX / Ambience / Music → MusicDuck → Master →
 * limiter → speakers. The settings sliders act on bus gains only (0..1 squared, true silence at
 * 0); ducking moves its own bus so it never overwrites the player's music slider. Repeated SFX
 * get a small random pitch and volume offset and at most a few voices at once.
 *
 * Browsers start audio only after a user gesture: `unlock()` is called on the first pointer or
 * key press; until then every call is a no-op. Hidden tabs suspend the context.
 */
export type Sfx = 'cast' | 'splash' | 'bite' | 'hook' | 'perfect' | 'reel' | 'catch' | 'escape' | 'coin' | 'ui' | 'achievement' | 'quest' | 'build' | 'dig';

type Ctx = AudioContext;

const MAX_VOICES = 6;
/** Pentatonic scale (A minor) for the generated harbor tune. */
const SCALE = [0, 3, 5, 7, 10, 12, 15];

export class AudioEngine {
  private ctx: Ctx | null = null;
  private master: GainNode | null = null;
  private music: GainNode | null = null;
  private duck: GainNode | null = null;
  private sfx: GainNode | null = null;
  private amb: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private voices = 0;
  private musicTimer: number | null = null;
  private ambTimer: number | null = null;
  private wavesGain: GainNode | null = null;
  private step = 0;
  private night = false;

  constructor(private readonly settings: Settings) {
    settings.onChange((s) => this.apply(s));
  }

  get started(): boolean {
    return this.ctx !== null;
  }

  /** First user gesture: create the context and start ambience and music. Safe to call often. */
  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const AC: typeof AudioContext | undefined =
      typeof window !== 'undefined' ? (window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext) : undefined;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -6;
    limiter.knee.value = 4;
    limiter.ratio.value = 12;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.25;
    limiter.connect(ctx.destination);
    this.master = ctx.createGain();
    this.master.connect(limiter);
    this.duck = ctx.createGain();
    this.duck.connect(this.master);
    this.music = ctx.createGain();
    this.music.connect(this.duck);
    this.sfx = ctx.createGain();
    this.sfx.connect(this.master);
    this.amb = ctx.createGain();
    this.amb.connect(this.master);
    this.noise = this.makeNoise(ctx, 2);
    this.apply(this.settings.value);
    this.startWaves();
    this.musicTimer = window.setInterval(() => this.musicTick(), 420);
    this.ambTimer = window.setInterval(() => this.ambienceTick(), 1500);
  }

  /** Tab hidden or a platform pause (ads): silence everything; resume restores. */
  setPaused(paused: boolean): void {
    if (!this.ctx) return;
    if (paused) void this.ctx.suspend();
    else void this.ctx.resume();
  }

  /** Night makes the tune slower and lower; rain hides the gulls. */
  setMood(night: boolean, raining = false): void {
    this.night = night;
    if (this.ctx && this.wavesGain) this.wavesGain.gain.setTargetAtTime(raining ? 0.4 : 0.25, this.ctx.currentTime, 1.5);
  }

  dispose(): void {
    if (this.musicTimer !== null) window.clearInterval(this.musicTimer);
    if (this.ambTimer !== null) window.clearInterval(this.ambTimer);
    void this.ctx?.close();
    this.ctx = null;
  }

  private apply(s: SettingsData): void {
    const ctx = this.ctx;
    if (!ctx || !this.master || !this.music || !this.sfx || !this.amb) return;
    const sq = (v: number): number => v * v;
    const now = ctx.currentTime;
    this.master.gain.setTargetAtTime(s.muted ? 0 : sq(s.master), now, 0.05);
    this.music.gain.setTargetAtTime(sq(s.music) * 0.35, now, 0.05);
    this.sfx.gain.setTargetAtTime(sq(s.sfx) * 0.7, now, 0.05);
    this.amb.gain.setTargetAtTime(sq(s.ambience) * 0.5, now, 0.05);
  }

  /** Music dips for big moments (an achievement jingle) on its own bus. */
  private duckFor(seconds: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.duck) return;
    const g = this.duck.gain;
    g.cancelScheduledValues(ctx.currentTime);
    g.setTargetAtTime(0.3, ctx.currentTime, 0.03);
    g.setTargetAtTime(1, ctx.currentTime + seconds, 0.4);
  }

  private makeNoise(ctx: Ctx, seconds: number): AudioBuffer {
    const b = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }

  private startWaves(): void {
    const ctx = this.ctx;
    if (!ctx || !this.noise || !this.amb) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 520;
    const g = ctx.createGain();
    g.gain.value = 0.25;
    // A slow swell: the gain follows a low-frequency oscillator, like waves on the quay.
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.12;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.15;
    lfo.connect(lfoGain).connect(g.gain);
    src.connect(lp).connect(g).connect(this.amb);
    src.start();
    lfo.start();
    this.wavesGain = g;
  }

  private ambienceTick(): void {
    if (!this.ctx || this.night || Math.random() > 0.18) return;
    // A gull: two quick falling chirps.
    const t0 = this.ctx.currentTime;
    for (let i = 0; i < 2; i++) this.tone(this.amb, 'triangle', 1900 - i * 150, 1200, t0 + i * 0.16, 0.12, 0.06);
  }

  private musicTick(): void {
    const ctx = this.ctx;
    if (!ctx || !this.music) return;
    this.step++;
    const every = this.night ? 3 : 2;
    if (this.step % every !== 0) return;
    const bar = Math.floor(this.step / 16) % 4;
    const roots = [57, 53, 55, 52];
    const root = roots[bar] - (this.night ? 12 : 0);
    const t = ctx.currentTime + 0.02;
    if (this.step % 16 === 0) this.tone(this.music, 'sine', midi(root - 12), null, t, 2.6, 0.18);
    if (Math.random() < 0.55) {
      const n = SCALE[Math.floor(Math.random() * SCALE.length)];
      this.tone(this.music, 'triangle', midi(root + 12 + n), null, t, 0.5, 0.07);
    }
  }

  /** One enveloped oscillator note into a bus. `to` slides the pitch. */
  private tone(bus: AudioNode | null, type: OscillatorType, from: number, to: number | null, at: number, dur: number, vol: number): void {
    const ctx = this.ctx;
    if (!ctx || !bus) return;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(from, at);
    if (to !== null) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), at + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(vol, at + Math.min(0.02, dur / 4));
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(g).connect(bus);
    o.start(at);
    o.stop(at + dur + 0.05);
  }

  private burst(at: number, dur: number, freq: number, vol: number, type: BiquadFilterType = 'bandpass'): void {
    const ctx = this.ctx;
    if (!ctx || !this.noise || !this.sfx) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    src.connect(f).connect(g).connect(this.sfx);
    src.start(at, Math.random());
    src.stop(at + dur + 0.05);
  }

  /** A sound effect, with a small pitch/volume variation and a voice limit. */
  play(id: Sfx): void {
    const ctx = this.ctx;
    if (!ctx || this.voices >= MAX_VOICES) return;
    this.voices++;
    window.setTimeout(() => (this.voices = Math.max(0, this.voices - 1)), 400);
    const v = 0.9 + Math.random() * 0.2;
    const p = 0.96 + Math.random() * 0.08;
    const t = ctx.currentTime + 0.005;
    const s = this.sfx;
    switch (id) {
      case 'cast':
        this.burst(t, 0.35, 1800 * p, 0.35 * v, 'highpass');
        break;
      case 'splash':
        this.burst(t, 0.4, 700 * p, 0.5 * v, 'lowpass');
        break;
      case 'bite':
        this.tone(s, 'sine', 320 * p, 180, t, 0.15, 0.3 * v);
        break;
      case 'hook':
        this.tone(s, 'square', 660 * p, 880, t, 0.08, 0.12 * v);
        break;
      case 'perfect':
        [0, 4, 7].forEach((n, i) => this.tone(s, 'triangle', midi(76 + n), null, t + i * 0.06, 0.25, 0.18 * v));
        break;
      case 'reel':
        for (let i = 0; i < 6; i++) this.burst(t + i * 0.05, 0.03, 3000 * p, 0.15 * v);
        break;
      case 'catch':
        this.tone(s, 'triangle', midi(72) * p, null, t, 0.15, 0.2 * v);
        this.tone(s, 'triangle', midi(79) * p, null, t + 0.1, 0.25, 0.2 * v);
        break;
      case 'escape':
        this.tone(s, 'sawtooth', 300 * p, 90, t, 0.35, 0.1 * v);
        break;
      case 'coin':
        this.tone(s, 'square', midi(83) * p, null, t, 0.08, 0.1 * v);
        this.tone(s, 'square', midi(88) * p, null, t + 0.07, 0.18, 0.1 * v);
        break;
      case 'ui':
        this.tone(s, 'sine', 900 * p, 700, t, 0.05, 0.12 * v);
        break;
      case 'achievement':
      case 'quest':
        this.duckFor(1.2);
        [0, 4, 7, 12].forEach((n, i) => this.tone(s, 'triangle', midi((id === 'quest' ? 67 : 72) + n), null, t + i * 0.1, 0.4, 0.2 * v));
        break;
      case 'build':
        for (let i = 0; i < 3; i++) this.burst(t + i * 0.18, 0.08, 250 * p, 0.4 * v, 'lowpass');
        break;
      case 'dig':
        this.burst(t, 0.25, 400 * p, 0.45 * v, 'lowpass');
        break;
    }
  }
}

function midi(n: number): number {
  return 440 * Math.pow(2, (n - 69) / 12);
}

let engine: AudioEngine | null = null;

export function gameAudio(settings: Settings): AudioEngine {
  if (!engine) engine = new AudioEngine(settings);
  return engine;
}
