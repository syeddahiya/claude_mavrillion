/**
 * Mavrillion audio: everything is synthesised at runtime with the Web Audio
 * API (original material, no sample files, no third-party licences). The
 * context is created only after a user gesture (Play), per browser autoplay
 * rules. Music runs continuously across rounds and is never restarted.
 *
 * Buses: music, ambience (birds + water), sfx -> master -> compressor.
 * Preferences (music on/off, sounds on/off) persist in localStorage.
 */
import type { Tier } from "@/lib/game/types";

export interface AudioPrefs {
  music: boolean;
  sfx: boolean;
}

const KEY = "mav.audio.v1";

export function loadPrefs(): AudioPrefs {
  try {
    const raw = typeof localStorage !== "undefined" ? localStorage.getItem(KEY) : null;
    if (raw) {
      const p = JSON.parse(raw);
      return { music: p.music !== false, sfx: p.sfx !== false };
    }
  } catch {
    /* ignore */
  }
  return { music: true, sfx: true };
}

function savePrefs(p: AudioPrefs) {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    /* ignore */
  }
}

const NOTE = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

// D major, 4-bar loop: Dmaj9 - Bm7 - Gmaj7 - A7sus4 (voicings as MIDI notes).
const CHORDS = [
  { root: 50, notes: [62, 66, 69, 73, 76] },
  { root: 47, notes: [62, 66, 69, 71, 74] },
  { root: 43, notes: [62, 66, 67, 71, 74] },
  { root: 45, notes: [62, 64, 67, 69, 73] },
];
// Whistled motif (bar, beat, midi, beats), played every other loop.
const MOTIF: Array<[number, number, number, number]> = [
  [0, 0, 78, 0.75], [0, 0.75, 81, 0.75], [0, 1.5, 83, 1], [0, 2.5, 81, 0.5], [0, 3, 78, 1],
  [2, 0, 76, 0.75], [2, 0.75, 78, 0.75], [2, 1.5, 81, 1.5], [3, 0, 76, 0.5], [3, 0.5, 74, 2.5],
];

export class AudioManager {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private music!: GainNode;
  private amb!: GainNode;
  private sfx!: GainNode;
  private noise!: AudioBuffer;
  private timer: ReturnType<typeof setInterval> | null = null;
  private nextBeat = 0;
  private beat = 0;
  private birdsAt = 0;
  private doveAt = 0;
  private cicadaAt = 0;
  private engine: { osc: OscillatorNode; gain: GainNode; filt: BiquadFilterNode; n: AudioBufferSourceNode } | null = null;
  prefs: AudioPrefs = loadPrefs();
  readonly bpm = 86;

  get started() {
    return this.ctx !== null;
  }

  /** Call from a user gesture. Safe to call repeatedly. */
  async start() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") await this.ctx.resume();
      return;
    }
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    this.ctx = ctx;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 3;
    comp.connect(ctx.destination);
    this.master = ctx.createGain();
    this.master.gain.value = 0.9;
    this.master.connect(comp);
    this.music = ctx.createGain();
    this.amb = ctx.createGain();
    this.sfx = ctx.createGain();
    this.music.gain.value = 0;
    this.amb.gain.value = 0;
    this.sfx.gain.value = this.prefs.sfx ? 0.8 : 0;
    this.music.connect(this.master);
    this.amb.connect(this.master);
    this.sfx.connect(this.master);
    // Shared noise buffer.
    const len = ctx.sampleRate * 2;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    let b = 0;
    for (let i = 0; i < len; i++) {
      // gently pinked noise
      b = 0.97 * b + 0.03 * (Math.random() * 2 - 1);
      d[i] = (Math.random() * 2 - 1) * 0.5 + b * 4;
    }
    this.startWater();
    this.startBreeze();
    this.nextBeat = ctx.currentTime + 0.1;
    this.timer = setInterval(() => this.schedule(), 40);
    this.applyPrefs(1.8);
    if (ctx.state === "suspended") await ctx.resume();
  }

  setPrefs(p: Partial<AudioPrefs>) {
    this.prefs = { ...this.prefs, ...p };
    savePrefs(this.prefs);
    this.applyPrefs(0.4);
  }

  private applyPrefs(fade: number) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const ramp = (g: GainNode, v: number) => {
      g.gain.cancelScheduledValues(t);
      g.gain.setValueAtTime(g.gain.value, t);
      g.gain.linearRampToValueAtTime(v, t + fade);
    };
    ramp(this.music, this.prefs.music ? 0.5 : 0);
    ramp(this.amb, this.prefs.music ? 0.32 : 0);
    ramp(this.sfx, this.prefs.sfx ? 0.8 : 0);
  }

  /** Briefly lower the music under a big reward. */
  duck(seconds: number) {
    if (!this.ctx || !this.prefs.music) return;
    const t = this.ctx.currentTime;
    this.music.gain.cancelScheduledValues(t);
    this.music.gain.setValueAtTime(this.music.gain.value, t);
    this.music.gain.linearRampToValueAtTime(0.2, t + 0.15);
    this.music.gain.linearRampToValueAtTime(0.5, t + seconds);
  }

  // ---------------- music ----------------
  private schedule() {
    const ctx = this.ctx!;
    const spb = 60 / this.bpm;
    while (this.nextBeat < ctx.currentTime + 0.25) {
      this.playBeat(this.beat, this.nextBeat, spb);
      this.nextBeat += spb / 2; // eighth notes
      this.beat++;
    }
    if (ctx.currentTime > this.birdsAt) {
      this.birdsAt = ctx.currentTime + 1.5 + Math.random() * 4;
      this.bird(ctx.currentTime + 0.05);
    }
    if (ctx.currentTime > this.doveAt) {
      this.doveAt = ctx.currentTime + 9 + Math.random() * 14;
      if (ctx.currentTime > 6) this.dove(ctx.currentTime + 0.05);
    }
    if (ctx.currentTime > this.cicadaAt) {
      this.cicadaAt = ctx.currentTime + 18 + Math.random() * 22;
      if (ctx.currentTime > 10) this.cicada(ctx.currentTime + 0.05);
    }
  }

  private playBeat(i: number, t: number, spb: number) {
    const eighth = i % 8;
    const bar = Math.floor(i / 8) % 4;
    const loop = Math.floor(i / 32);
    const chord = CHORDS[bar];
    if (eighth === 0) {
      this.pad(chord.notes, t, spb * 4);
      this.bass(chord.root, t, spb * 1.6);
    }
    if (eighth === 4) this.bass(chord.root + (bar === 3 ? 7 : 12), t, spb * 1.2);
    // Rhodes-like arpeggio, a little swing.
    const arp = [0, 2, 3, 1, 4, 2, 3, 1];
    const swing = eighth % 2 ? spb * 0.06 : 0;
    if (!(eighth === 7 && bar === 3)) this.keys(chord.notes[arp[eighth]], t + swing, spb * 0.9, eighth % 2 ? 0.05 : 0.07);
    // Light kit: soft kick on 1 and the "and" of 3, rim on 2 and 4, shaker eighths.
    if (eighth === 0 || eighth === 5) this.kick(t);
    if (eighth === 2 || eighth === 6) this.rim(t);
    this.shaker(t + swing, eighth % 2 ? 0.018 : 0.03);
    // Whistled motif every other loop.
    if (loop % 2 === 1)
      for (const [b, beat, m, len] of MOTIF)
        if (b === bar && Math.abs(beat * 2 - eighth) < 1e-6) this.whistle(m, t, len * spb);
  }

  private env(g: GainNode, t: number, a: number, peak: number, d: number, sustain = 0) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0001, sustain || 0.0001), t + a + d);
  }

  private pad(notes: number[], t: number, dur: number) {
    const ctx = this.ctx!;
    const f = ctx.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = 1100;
    f.Q.value = 0.3;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.05, t + 0.6);
    g.gain.linearRampToValueAtTime(0.04, t + dur - 0.3);
    g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.4);
    f.connect(g);
    g.connect(this.music);
    for (const n of notes.slice(0, 4)) {
      for (const det of [-7, 6]) {
        const o = ctx.createOscillator();
        o.type = "sawtooth";
        o.frequency.value = NOTE(n);
        o.detune.value = det;
        const og = ctx.createGain();
        og.gain.value = 0.18;
        o.connect(og).connect(f);
        o.start(t);
        o.stop(t + dur + 0.5);
      }
    }
  }

  private bass(m: number, t: number, dur: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = "triangle";
    o.frequency.value = NOTE(m - 12);
    const g = ctx.createGain();
    this.env(g, t, 0.02, 0.22, dur);
    o.connect(g).connect(this.music);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  private keys(m: number, t: number, dur: number, vol: number) {
    const ctx = this.ctx!;
    // Two-operator FM bell: warm electric-piano tone.
    const car = ctx.createOscillator();
    const mod = ctx.createOscillator();
    const mg = ctx.createGain();
    car.frequency.value = NOTE(m);
    mod.frequency.value = NOTE(m) * 2;
    mg.gain.setValueAtTime(NOTE(m) * 1.2, t);
    mg.gain.exponentialRampToValueAtTime(NOTE(m) * 0.05, t + 0.5);
    mod.connect(mg).connect(car.frequency);
    const g = ctx.createGain();
    this.env(g, t, 0.006, vol, dur * 1.6);
    car.connect(g).connect(this.music);
    car.start(t);
    mod.start(t);
    car.stop(t + dur * 1.7);
    mod.stop(t + dur * 1.7);
  }

  private whistle(m: number, t: number, dur: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = "sine";
    o.frequency.setValueAtTime(NOTE(m) * 0.985, t);
    o.frequency.linearRampToValueAtTime(NOTE(m), t + 0.06);
    const vib = ctx.createOscillator();
    const vg = ctx.createGain();
    vib.frequency.value = 5.2;
    vg.gain.value = NOTE(m) * 0.008;
    vib.connect(vg).connect(o.frequency);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.05, t + 0.05);
    g.gain.setValueAtTime(0.045, t + dur * 0.8);
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.music);
    o.start(t);
    vib.start(t);
    o.stop(t + dur + 0.02);
    vib.stop(t + dur + 0.02);
  }

  private noiseHit(t: number, dur: number, vol: number, type: BiquadFilterType, freq: number, bus: GainNode, q = 0.8) {
    const ctx = this.ctx!;
    const n = ctx.createBufferSource();
    n.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    this.env(g, t, 0.003, vol, dur);
    n.connect(f).connect(g).connect(bus);
    n.start(t, Math.random() * 1.5);
    n.stop(t + dur + 0.02);
  }

  private kick(t: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(110, t);
    o.frequency.exponentialRampToValueAtTime(48, t + 0.12);
    const g = ctx.createGain();
    this.env(g, t, 0.004, 0.22, 0.22);
    o.connect(g).connect(this.music);
    o.start(t);
    o.stop(t + 0.25);
  }
  private rim(t: number) {
    this.noiseHit(t, 0.05, 0.06, "bandpass", 1800, this.music, 2);
  }
  private shaker(t: number, v: number) {
    this.noiseHit(t, 0.04, v, "highpass", 6500, this.music);
  }

  // ---------------- ambience ----------------
  private startWater() {
    const ctx = this.ctx!;
    const n = ctx.createBufferSource();
    n.buffer = this.noise;
    n.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = "bandpass";
    f.frequency.value = 520;
    f.Q.value = 0.6;
    const lfo = ctx.createOscillator();
    const lg = ctx.createGain();
    lfo.frequency.value = 0.13;
    lg.gain.value = 180;
    lfo.connect(lg).connect(f.frequency);
    const g = ctx.createGain();
    g.gain.value = 0.035;
    n.connect(f).connect(g).connect(this.amb);
    n.start();
    lfo.start();
  }

  /** A soft breeze: low-passed noise that swells and settles. */
  private startBreeze() {
    const ctx = this.ctx!;
    const n = ctx.createBufferSource();
    n.buffer = this.noise;
    n.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = 380;
    const g = ctx.createGain();
    g.gain.value = 0.02;
    const lfo = ctx.createOscillator();
    const lg = ctx.createGain();
    lfo.frequency.value = 0.07;
    lg.gain.value = 0.016;
    lfo.connect(lg).connect(g.gain);
    n.connect(f).connect(g).connect(this.amb);
    n.start();
    lfo.start();
  }

  /** A mourning-dove style coo: a rising then falling low hoot, four notes. */
  private dove(t: number) {
    const ctx = this.ctx!;
    const pan = ctx.createStereoPanner();
    pan.pan.value = Math.random() * 1.2 - 0.6;
    pan.connect(this.amb);
    const seq: Array<[number, number, number]> = [
      [0, 0.42, 1.12],
      [0.55, 0.5, 1],
      [1.15, 0.36, 0.95],
      [1.6, 0.36, 0.92],
    ];
    for (const [dt, dur, k] of seq) {
      const s0 = t + dt;
      const o = ctx.createOscillator();
      o.type = "sine";
      o.frequency.setValueAtTime(480 * k, s0);
      o.frequency.linearRampToValueAtTime(560 * k, s0 + dur * 0.35);
      o.frequency.linearRampToValueAtTime(460 * k, s0 + dur);
      const g = ctx.createGain();
      this.env(g, s0, 0.06, 0.018, dur);
      o.connect(g).connect(pan);
      o.start(s0);
      o.stop(s0 + dur + 0.1);
    }
  }

  /** A distant cicada chorus, the sound of a Texas afternoon: a buzzing swell and fade. */
  private cicada(t: number) {
    const ctx = this.ctx!;
    const n = ctx.createBufferSource();
    n.buffer = this.noise;
    n.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = "bandpass";
    f.frequency.value = 4800;
    f.Q.value = 6;
    const am = ctx.createGain();
    am.gain.value = 0;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 38;
    const lg = ctx.createGain();
    lg.gain.value = 0.5;
    lfo.connect(lg).connect(am.gain);
    const g = ctx.createGain();
    const dur = 5 + Math.random() * 3;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.028, t + dur * 0.4);
    g.gain.linearRampToValueAtTime(0, t + dur);
    n.connect(f).connect(am).connect(g).connect(this.amb);
    n.start(t);
    lfo.start(t);
    n.stop(t + dur + 0.1);
    lfo.stop(t + dur + 0.1);
  }

  private bird(t: number) {
    const ctx = this.ctx!;
    const notes = 2 + Math.floor(Math.random() * 4);
    const base = 2600 + Math.random() * 1800;
    for (let i = 0; i < notes; i++) {
      const s = t + i * (0.09 + Math.random() * 0.05);
      const o = ctx.createOscillator();
      o.type = "sine";
      o.frequency.setValueAtTime(base * (1 + Math.random() * 0.2), s);
      o.frequency.exponentialRampToValueAtTime(base * (0.7 + Math.random() * 0.6), s + 0.07);
      const g = ctx.createGain();
      this.env(g, s, 0.008, 0.035, 0.08);
      const pan = ctx.createStereoPanner();
      pan.pan.value = Math.random() * 1.6 - 0.8;
      o.connect(g).connect(pan).connect(this.amb);
      o.start(s);
      o.stop(s + 0.1);
    }
  }

  // ---------------- effects ----------------
  private tone(m: number, t: number, dur: number, vol: number, type: OscillatorType = "triangle", bus = this.sfx) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = NOTE(m);
    const g = ctx.createGain();
    this.env(g, t, 0.008, vol, dur);
    o.connect(g).connect(bus);
    o.start(t);
    o.stop(t + dur + 0.05);
  }
  private bell(m: number, t: number, vol: number, dur = 0.9) {
    const ctx = this.ctx!;
    const car = ctx.createOscillator();
    const mod = ctx.createOscillator();
    const mg = ctx.createGain();
    car.frequency.value = NOTE(m);
    mod.frequency.value = NOTE(m) * 3.5;
    mg.gain.setValueAtTime(NOTE(m) * 2, t);
    mg.gain.exponentialRampToValueAtTime(1, t + dur);
    mod.connect(mg).connect(car.frequency);
    const g = ctx.createGain();
    this.env(g, t, 0.004, vol, dur);
    car.connect(g).connect(this.sfx);
    car.start(t);
    mod.start(t);
    car.stop(t + dur + 0.05);
    mod.stop(t + dur + 0.05);
  }

  ui() {
    if (!this.ctx) return;
    this.tone(86, this.ctx.currentTime, 0.06, 0.05, "sine");
  }

  incorrect() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    o.type = "triangle";
    o.frequency.setValueAtTime(220, t);
    o.frequency.exponentialRampToValueAtTime(150, t + 0.16);
    const g = this.ctx.createGain();
    this.env(g, t, 0.005, 0.18, 0.2);
    o.connect(g).connect(this.sfx);
    o.start(t);
    o.stop(t + 0.25);
    this.noiseHit(t, 0.08, 0.05, "lowpass", 600, this.sfx);
  }

  noScore() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.tone(62, t, 0.25, 0.1);
    this.tone(57, t + 0.16, 0.35, 0.09);
  }

  /** Reward sting; intensity grows with rarity. */
  reward(tier: Tier) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + 0.02;
    const runs: Record<Tier, number[]> = {
      common: [74, 81],
      familiar: [74, 78, 81],
      uncommon: [74, 78, 81, 86],
      rare: [74, 78, 81, 85, 88, 93],
      exceptional: [74, 78, 81, 85, 88, 90, 93, 97],
      mavrillion: [],
    };
    if (tier === "mavrillion") return this.mavrillion(t);
    const r = runs[tier];
    const step = tier === "common" || tier === "familiar" ? 0.09 : 0.065;
    r.forEach((m, i) => this.bell(m, t + i * step, 0.11, 0.8));
    if (tier === "rare" || tier === "exceptional") {
      this.duck(1.6);
      for (let i = 0; i < (tier === "rare" ? 8 : 14); i++) this.bell(98 + (i % 5) * 2, t + 0.3 + i * 0.045, 0.03, 0.4);
      this.pad([62, 66, 69, 73], t, 1.2);
    }
  }

  /** The Mavrillion celebration: brass-like fanfare, hoofbeats and a shimmer. */
  private mavrillion(t: number) {
    const ctx = this.ctx!;
    this.duck(3.2);
    const brass = (notes: number[], s: number, dur: number, vol: number) => {
      const f = ctx.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.setValueAtTime(500, s);
      f.frequency.linearRampToValueAtTime(3200, s + 0.08);
      f.frequency.exponentialRampToValueAtTime(1200, s + dur);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, s);
      g.gain.linearRampToValueAtTime(vol, s + 0.04);
      g.gain.setValueAtTime(vol * 0.8, s + dur * 0.7);
      g.gain.linearRampToValueAtTime(0.0001, s + dur);
      f.connect(g).connect(this.sfx);
      for (const n of notes)
        for (const det of [-8, 8]) {
          const o = ctx.createOscillator();
          o.type = "sawtooth";
          o.frequency.value = NOTE(n);
          o.detune.value = det;
          o.connect(f);
          o.start(s);
          o.stop(s + dur + 0.05);
        }
    };
    brass([62, 66, 69], t, 0.16, 0.06);
    brass([62, 66, 69], t + 0.18, 0.16, 0.06);
    brass([64, 67, 71], t + 0.36, 0.16, 0.06);
    brass([66, 69, 74], t + 0.54, 0.9, 0.08);
    // Hoofbeats (three-beat gallop) under the fanfare.
    for (let i = 0; i < 9; i++) {
      const s = t + 0.9 + Math.floor(i / 3) * 0.36 + (i % 3) * 0.08;
      this.noiseHit(s, 0.05, 0.12, "bandpass", 900 + (i % 3) * 250, this.sfx, 3);
      this.tone(45, s, 0.06, 0.08, "sine");
    }
    for (let i = 0; i < 18; i++) this.bell(93 + (i % 6) * 2, t + 0.6 + i * 0.05, 0.035, 0.5);
    this.bell(86, t + 1.5, 0.1, 1.6);
    this.bell(90, t + 1.5, 0.08, 1.6);
    this.bell(93, t + 1.5, 0.08, 1.6);
  }

  /** Engine for a drive of `seconds`; rises with the drive and settles at the end. */
  drive(seconds: number, intensity: number) {
    if (!this.ctx || seconds <= 0) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    this.stopEngine(t);
    const o = ctx.createOscillator();
    o.type = "sawtooth";
    const f = ctx.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = 380;
    const g = ctx.createGain();
    const n = ctx.createBufferSource();
    n.buffer = this.noise;
    n.loop = true;
    const nf = ctx.createBiquadFilter();
    nf.type = "lowpass";
    nf.frequency.value = 500;
    const ng = ctx.createGain();
    const peak = 62 + 40 * intensity;
    o.frequency.setValueAtTime(48, t);
    o.frequency.linearRampToValueAtTime(peak, t + seconds * 0.45);
    o.frequency.linearRampToValueAtTime(46, t + seconds);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.07, t + 0.15);
    g.gain.linearRampToValueAtTime(0.05, t + seconds * 0.8);
    g.gain.linearRampToValueAtTime(0.0001, t + seconds + 0.2);
    ng.gain.setValueAtTime(0.0001, t);
    ng.gain.linearRampToValueAtTime(0.05 + 0.04 * intensity, t + seconds * 0.4);
    ng.gain.linearRampToValueAtTime(0.0001, t + seconds + 0.2);
    o.connect(f).connect(g).connect(this.sfx);
    n.connect(nf).connect(ng).connect(this.sfx);
    o.start(t);
    n.start(t);
    o.stop(t + seconds + 0.3);
    n.stop(t + seconds + 0.3);
    this.engine = { osc: o, gain: g, filt: f, n };
    // Gentle brake hiss at the stop.
    this.noiseHit(t + seconds * 0.85, 0.35, 0.025, "bandpass", 2400, this.sfx, 1.5);
  }

  private stopEngine(t: number) {
    if (!this.engine) return;
    try {
      this.engine.gain.gain.cancelScheduledValues(t);
      this.engine.gain.gain.linearRampToValueAtTime(0.0001, t + 0.1);
      this.engine.osc.stop(t + 0.12);
      this.engine.n.stop(t + 0.12);
    } catch {
      /* already stopped */
    }
    this.engine = null;
  }

  indicator(times: number) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    for (let i = 0; i < times; i++) {
      this.noiseHit(t + i * 0.333, 0.02, 0.08, "bandpass", 3000, this.sfx, 4);
      this.noiseHit(t + i * 0.333 + 0.16, 0.02, 0.06, "bandpass", 2200, this.sfx, 4);
    }
  }

  parked() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.tone(88, t, 0.08, 0.06, "square");
    this.tone(88, t + 0.14, 0.08, 0.06, "square");
    [74, 78, 81, 86].forEach((m, i) => this.bell(m, t + 0.45 + i * 0.12, 0.09, 1.2));
  }

  destroy() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.ctx?.close();
    this.ctx = null;
  }
}

let shared: AudioManager | null = null;
export function getAudio(): AudioManager {
  if (!shared) shared = new AudioManager();
  return shared;
}
