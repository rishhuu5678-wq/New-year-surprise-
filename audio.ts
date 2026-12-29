import { TRACKS, Track } from "@/shared/common";

/** Procedural, royalty-free audio: every sound/track is synthesised in the browser. */
class AudioEngine {
  ctx: AudioContext | null = null;
  master!: GainNode; musicG!: GainNode; sfxG!: GainNode; ambG!: GainNode; analyser!: AnalyserNode;
  vol = { master: 0.8, music: 0.7, sfx: 0.8 };
  noiseBuf: AudioBuffer | null = null;
  private amb: { low?: GainNode; wind?: GainNode; water?: GainNode; crowd?: GainNode; rain?: GainNode; club?: GainNode } = {};
  private seq: { track: Track; t0: number; next: number; timer: number } | null = null;
  private freq = new Uint8Array(64);
  private birdAt = 0;

  unlock() {
    if (!this.ctx) {
      const C = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!C) return;
      this.ctx = new C();
      const c = this.ctx;
      this.master = c.createGain(); this.musicG = c.createGain(); this.sfxG = c.createGain(); this.ambG = c.createGain();
      this.analyser = c.createAnalyser(); this.analyser.fftSize = 128; this.analyser.smoothingTimeConstant = 0.8;
      const comp = c.createDynamicsCompressor();
      this.musicG.connect(this.analyser); this.analyser.connect(this.master);
      this.sfxG.connect(this.master); this.ambG.connect(this.master); this.master.connect(comp); comp.connect(c.destination);
      const len = c.sampleRate * 2; this.noiseBuf = c.createBuffer(1, len, c.sampleRate);
      const d = this.noiseBuf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.applyVol(); this.buildAmbience();
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
  }
  applyVol() {
    if (!this.ctx) return;
    this.master.gain.value = this.vol.master; this.musicG.gain.value = this.vol.music; this.sfxG.gain.value = this.vol.sfx; this.ambG.gain.value = this.vol.sfx * 0.9;
  }
  setVol(k: "master" | "music" | "sfx", v: number) { this.vol[k] = v; this.applyVol(); }

  private noiseLoop(filterType: BiquadFilterType, freq: number, q = 0.7) {
    const c = this.ctx!; const src = c.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true;
    const f = c.createBiquadFilter(); f.type = filterType; f.frequency.value = freq; f.Q.value = q;
    const g = c.createGain(); g.gain.value = 0; src.connect(f); f.connect(g); g.connect(this.ambG); src.start();
    return g;
  }
  private buildAmbience() {
    this.amb.low = this.noiseLoop("lowpass", 260); this.amb.wind = this.noiseLoop("bandpass", 700, 0.4);
    this.amb.water = this.noiseLoop("highpass", 2400); this.amb.crowd = this.noiseLoop("bandpass", 1200, 1.2);
    this.amb.rain = this.noiseLoop("highpass", 4200); this.amb.club = this.noiseLoop("lowpass", 120, 1);
  }
  /** called every frame with environment info */
  ambience(o: { city: number; park: number; water: number; fun: number; club: number; rain: number; night: number; dt: number }) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime; const s = (g: GainNode | undefined, v: number) => g?.gain.setTargetAtTime(v, t, 0.4);
    s(this.amb.low, 0.12 * o.city); s(this.amb.wind, 0.05 + 0.05 * o.park); s(this.amb.water, 0.035 * o.water);
    s(this.amb.crowd, 0.03 * o.fun); s(this.amb.rain, 0.07 * o.rain); s(this.amb.club, 0.0);
    this.birdAt -= o.dt;
    if (this.birdAt < 0) {
      this.birdAt = 1.5 + Math.random() * 3.5;
      if (o.park > 0.3 && o.night < 0.5) this.chirp(0.05 * o.park);
      if (o.night > 0.6 && o.park > 0.3 && Math.random() < 0.4) this.tone(2200, 0.05, "sine", 0.015 * o.park, 0.001, 0.03);
    }
  }
  chirp(v: number) {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime; const n = 2 + Math.floor(Math.random() * 3); const base = 2200 + Math.random() * 1600;
    for (let i = 0; i < n; i++) {
      const o = c.createOscillator(), g = c.createGain(); o.type = "sine";
      o.frequency.setValueAtTime(base + i * 150, t + i * 0.09); o.frequency.exponentialRampToValueAtTime(base * 1.5, t + i * 0.09 + 0.07);
      g.gain.setValueAtTime(0, t + i * 0.09); g.gain.linearRampToValueAtTime(v, t + i * 0.09 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.09 + 0.08);
      o.connect(g); g.connect(this.sfxG); o.start(t + i * 0.09); o.stop(t + i * 0.09 + 0.1);
    }
  }
  tone(f: number, dur: number, type: OscillatorType = "sine", vol = 0.2, attack = 0.005, slideTo?: number, when = 0, dest?: AudioNode) {
    if (!this.ctx) return; const c = this.ctx; const t = c.currentTime + when; const o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest ?? this.sfxG); o.start(t); o.stop(t + dur + 0.05);
  }
  noise(dur: number, vol: number, fType: BiquadFilterType, f0: number, f1?: number, when = 0) {
    if (!this.ctx || !this.noiseBuf) return; const c = this.ctx, t = c.currentTime + when;
    const s = c.createBufferSource(); s.buffer = this.noiseBuf; const f = c.createBiquadFilter(); f.type = fType; f.frequency.setValueAtTime(f0, t);
    if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.sfxG); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }
  sfx(name: string) {
    if (!this.ctx) return;
    switch (name) {
      case "click": this.tone(880, 0.07, "triangle", 0.12); break;
      case "hover": this.tone(1320, 0.04, "sine", 0.04); break;
      case "open": this.tone(520, 0.12, "sine", 0.12, 0.005, 780); break;
      case "close": this.tone(700, 0.12, "sine", 0.1, 0.005, 420); break;
      case "step": this.noise(0.06, 0.08, "lowpass", 600, 200); break;
      case "jump": this.tone(300, 0.18, "sine", 0.1, 0.01, 620); break;
      case "land": this.noise(0.1, 0.12, "lowpass", 400, 100); break;
      case "coin": this.tone(988, 0.09, "square", 0.07); this.tone(1319, 0.25, "square", 0.07, 0.005, undefined, 0.08); break;
      case "star": [784, 988, 1175, 1568].forEach((f, i) => this.tone(f, 0.3, "triangle", 0.12, 0.005, undefined, i * 0.07)); break;
      case "win": [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.35, "triangle", 0.14, 0.01, undefined, i * 0.12)); break;
      case "lose": [392, 330, 262].forEach((f, i) => this.tone(f, 0.35, "sawtooth", 0.07, 0.01, undefined, i * 0.15)); break;
      case "msg": this.tone(1046, 0.1, "sine", 0.1); this.tone(1568, 0.18, "sine", 0.08, 0.005, undefined, 0.08); break;
      case "boom": this.noise(1.4, 0.5, "lowpass", 900, 60); this.tone(70, 0.6, "sine", 0.3, 0.005, 30); break;
      case "pop": this.noise(0.12, 0.25, "bandpass", 1800, 600); break;
      case "crackle": for (let i = 0; i < 6; i++) this.noise(0.04, 0.12, "highpass", 5000, undefined, i * 0.05 + Math.random() * 0.05); break;
      case "whoosh": this.noise(0.7, 0.15, "bandpass", 400, 2600); break;
      case "splash": this.noise(0.5, 0.2, "highpass", 1500, 4000); break;
      case "bell": this.tone(1568, 0.8, "sine", 0.12); this.tone(2349, 0.6, "sine", 0.06); break;
      case "beep": this.tone(660, 0.1, "square", 0.08); break;
      case "go": this.tone(1100, 0.35, "square", 0.1); break;
      case "engine": this.tone(90, 0.2, "sawtooth", 0.05, 0.01, 130); break;
      case "hit": this.noise(0.1, 0.3, "lowpass", 800, 200); this.tone(160, 0.1, "triangle", 0.15); break;
      case "ding": this.tone(1760, 0.5, "sine", 0.1); break;
      case "countdown": this.tone(880, 0.18, "sine", 0.18); break;
      case "midnight": [523, 659, 784, 1047, 1319].forEach((f, i) => this.tone(f, 1.8, "triangle", 0.1, 0.02, undefined, i * 0.06)); break;
    }
  }

  // ---------- music ----------
  play(track: Track, posSec: number) {
    if (!this.ctx) return;
    this.stop();
    const c = this.ctx; const t0 = c.currentTime - posSec;
    this.seq = { track, t0, next: 0, timer: 0 };
    const stepDur = 60 / track.bpm / 4;
    this.seq.next = Math.max(0, Math.floor(posSec / stepDur));
    this.seq.timer = window.setInterval(() => this.schedule(), 90);
    this.schedule();
  }
  stop() { if (this.seq) { clearInterval(this.seq.timer); this.seq = null; } }
  get playingId() { return this.seq?.track.id ?? ""; }
  private hash(seed: number, n: number) { let h = (seed * 374761393 + n * 668265263) >>> 0; h = ((h ^ (h >>> 13)) * 1274126177) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967295; }
  private schedule() {
    const s = this.seq; if (!s || !this.ctx) return; const c = this.ctx; const tr = s.track;
    const stepDur = 60 / tr.bpm / 4;
    while (s.t0 + s.next * stepDur < c.currentTime + 0.35) {
      const n = s.next, when = s.t0 + n * stepDur - c.currentTime; s.next++;
      if (when < -0.05) continue;
      const w = Math.max(0, when); const bar = Math.floor(n / 16), st = n % 16;
      const mf = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
      const degs = tr.scale; const chordRoots = [0, 3, 4, 2].map((i) => degs[i % degs.length]);
      const root = chordRoots[bar % 4];
      const mus = this.musicG;
      const club = tr.bpm >= 105;
      if (club && st % 4 === 0) { this.tone(130, 0.18, "sine", 0.5, 0.002, 42, w, mus); }
      if (club && st % 4 === 2) this.nz(0.05, 0.08, 8000, w);
      if (!club && (st === 0 || st === 10)) this.tone(110, 0.2, "sine", 0.3, 0.002, 45, w, mus);
      if (!club && (st === 4 || st === 12)) this.nz(0.09, 0.07, 3000, w);
      if (st % 2 === 1) this.nz(0.03, 0.03, 9000, w);
      if (st === 0) { for (const k of [0, 2, 4]) this.tone(mf(tr.root + root + degs[(k) % degs.length] + (k > 2 ? 12 : 0)), stepDur * 15, "triangle", 0.045, 0.2, undefined, w, mus); }
      if (st % 4 === 0 || (club && st % 4 === 3)) this.tone(mf(tr.root - 24 + root), stepDur * 3, "sawtooth", 0.1, 0.01, undefined, w, mus);
      if (this.hash(tr.seed, n) < 0.45) {
        const idx = Math.floor(this.hash(tr.seed + 1, n) * degs.length); const oct = this.hash(tr.seed + 2, n) < 0.3 ? 12 : 0;
        this.tone(mf(tr.root + 12 + degs[idx] + root * 0 + oct), stepDur * 2.2, "sine", 0.1, 0.01, undefined, w, mus);
      }
    }
  }
  private nz(dur: number, vol: number, f: number, when: number) {
    if (!this.ctx || !this.noiseBuf) return; const c = this.ctx, t = c.currentTime + when;
    const s = c.createBufferSource(); s.buffer = this.noiseBuf; const fl = c.createBiquadFilter(); fl.type = "highpass"; fl.frequency.value = f;
    const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(fl); fl.connect(g); g.connect(this.musicG); s.start(t, Math.random()); s.stop(t + dur + 0.02);
  }
  levels(): Uint8Array { if (this.analyser) this.analyser.getByteFrequencyData(this.freq); return this.freq; }
}

export const audio = new AudioEngine();
export { TRACKS };
