// Procedural soundtrack: every map has its own song, generated live with WebAudio (no audio files). A lookahead
// scheduler queues 16th notes a little ahead of time; drums, bass, pads, arpeggios and a wandering lead melody are
// layered by INTENSITY (0..1): calm in the menu, full band in a match, everything (lead + extra hats) during
// Overdrive / a close brawl / a running clock.
import { audioCtx, audioOut } from './sfx.js?v=12291906';

const midi = (m) => 440 * Math.pow(2, (m - 69) / 12);
// chord = semitone offsets from the song root
const SONGS = {
  menu:    { name: 'LOBBY LOUNGE',        bpm: 100, root: 53, drums: 'half',  bass: 'sub',    arp: 'slow', wave: 'triangle', pad: 'sine',     prog: [[0, 4, 7, 11], [-1, 2, 7, 11], [-3, 0, 4, 7], [-5, -1, 2, 7]], scale: [0, 2, 4, 5, 7, 9, 11] },
  park:    { name: 'TRAMPOLINE TANTRUM',  bpm: 128, root: 48, drums: 'four',  bass: 'octave', arp: 'fast', wave: 'square',   pad: 'sawtooth', prog: [[0, 4, 7], [7, 11, 14], [9, 12, 16], [5, 9, 12]], scale: [0, 2, 4, 5, 7, 9, 11] },
  sky:     { name: 'SUNSET SPIRAL',       bpm: 116, root: 50, drums: 'break', bass: 'walk',   arp: 'fast', wave: 'triangle', pad: 'sawtooth', prog: [[0, 4, 7, 14], [-2, 2, 5, 9], [5, 9, 12, 16], [0, 4, 7, 11]], scale: [0, 2, 4, 5, 7, 9, 10] },
  city:    { name: 'NEON INSOMNIA',       bpm: 124, root: 45, drums: 'four',  bass: 'pulse',  arp: 'fast', wave: 'sawtooth', pad: 'sawtooth', prog: [[0, 3, 7], [-4, 0, 3], [3, 7, 10], [-2, 2, 5]], scale: [0, 2, 3, 5, 7, 8, 10] },
  volcano: { name: 'MOSH PIT MELTDOWN',   bpm: 152, root: 40, drums: 'metal', bass: 'chug',   arp: 'fast', wave: 'sawtooth', pad: 'square',   prog: [[0, 7, 12], [1, 8, 13], [0, 7, 12], [-2, 5, 10]], scale: [0, 1, 3, 5, 7, 8, 10] },
  ice:     { name: 'BRAINFREEZE',         bpm: 110, root: 47, drums: 'break', bass: 'sub',    arp: 'bell', wave: 'triangle', pad: 'sine',     prog: [[0, 3, 7, 10], [5, 8, 12], [-4, 0, 3, 7], [-5, -1, 2, 7]], scale: [0, 2, 3, 5, 7, 8, 10] },
  couch:   { name: 'PLEASE STAY SEATED',   bpm: 84,  root: 44, drums: 'half',  bass: 'walk',   arp: 'bell', wave: 'triangle', pad: 'sine',     prog: [[0, 4, 8, 11], [1, 5, 8, 12], [-1, 3, 7, 10], [0, 3, 6, 9]], scale: [0, 2, 4, 6, 8, 10] },
  deadmall: { name: 'HOLD MUSIC FOREVER', bpm: 102, root: 48, drums: 'break', bass: 'walk',   arp: 'bell', wave: 'triangle', pad: 'sawtooth', prog: [[0, 4, 7, 11], [5, 9, 12, 16], [2, 5, 9, 12], [7, 11, 14, 17]], scale: [0, 2, 4, 5, 7, 9, 11] },
  skatepark: { name: 'WHEELS OF CHEESE',    bpm: 106, root: 43, drums: 'break', bass: 'walk',   arp: 'fast', wave: 'square',   pad: 'sawtooth', prog: [[0, 3, 7, 10], [0, 3, 7, 10], [5, 8, 12, 15], [3, 7, 10, 14]], scale: [0, 3, 5, 6, 7, 10] },
  laser:   { name: 'VEST NOT INCLUDED',   bpm: 142, root: 41, drums: 'four',  bass: 'pulse',  arp: 'fast', wave: 'sawtooth', pad: 'square',   prog: [[0, 3, 7], [0, 3, 8], [-2, 2, 5], [-4, 0, 3]], scale: [0, 2, 3, 5, 7, 8, 10] },
  aero:    { name: 'START MENU SUMMER',    bpm: 112, root: 52, drums: 'break', bass: 'octave', arp: 'bell', wave: 'sine',     pad: 'triangle', prog: [[0, 4, 7, 11], [5, 9, 12, 16], [2, 5, 9, 12], [7, 11, 14, 17]], scale: [0, 2, 4, 7, 9, 11] },
  casino:  { name: 'DOUBLE OR NOTHING',   bpm: 118, root: 46, drums: 'break', bass: 'walk',   arp: 'bell', wave: 'triangle', pad: 'sawtooth', prog: [[0, 3, 7, 9], [5, 9, 12, 15], [7, 10, 14, 17], [0, 3, 7, 10]], scale: [0, 2, 3, 5, 6, 7, 9, 10] },
  airhead: { name: 'NO SHOES ON THE BEDS',  bpm: 140, root: 48, drums: 'four',  bass: 'octave', arp: 'fast', wave: 'square',   pad: 'triangle', prog: [[0, 4, 7], [5, 9, 12], [9, 12, 16], [7, 11, 14]], scale: [0, 2, 4, 7, 9, 12] },
  lanes:   { name: 'COSMIC BOWL \'96',     bpm: 134, root: 45, drums: 'four',  bass: 'octave', arp: 'fast', wave: 'square',   pad: 'sawtooth', prog: [[0, 3, 7, 10], [5, 8, 12], [-4, 0, 3, 7], [-2, 2, 5]], scale: [0, 2, 3, 5, 7, 8, 10] },
  minigolf: { name: 'HELL ON THE GREEN', bpm: 136, root: 41, drums: 'four', bass: 'walk', arp: 'fast', wave: 'square', pad: 'triangle', prog: [[0, 3, 7, 10], [-2, 2, 5, 9], [1, 5, 8, 12], [0, 3, 7, 10]], scale: [0, 2, 3, 5, 7, 8, 10] },
  space:   { name: 'ZERO-G DRIFT',        bpm: 92,  root: 43, drums: 'half',  bass: 'sub',    arp: 'bell', wave: 'sine',     pad: 'sawtooth', prog: [[0, 4, 7, 11, 18], [2, 6, 9, 14], [0, 4, 7, 11, 18], [2, 6, 9, 13]], scale: [0, 2, 4, 6, 7, 9, 11] },
};

export class Music {
  constructor() {
    this.song = null; this.target = 0.4; this.intensity = 0.4; this.enabled = true;
    this.step = 0; this.next = 0; this.timer = null; this.out = null; this.seed = 1; this.leadNote = 0;
  }
  get ctx() { return audioCtx(); }
  ensure() {
    const c = this.ctx; if (!c) return false;
    if (!this.out) {
      this.out = c.createGain(); this.out.gain.value = 0.32;
      this.comp = c.createDynamicsCompressor(); this.comp.threshold.value = -18; this.comp.ratio.value = 4;
      this.out.connect(this.comp); this.comp.connect(audioOut());
      // a cheap stereo-ish echo for pads/leads
      this.delay = c.createDelay(1); this.delay.delayTime.value = 0.28; this.fb = c.createGain(); this.fb.gain.value = 0.28;
      this.wet = c.createGain(); this.wet.gain.value = 0.35;
      this.delay.connect(this.fb); this.fb.connect(this.delay); this.delay.connect(this.wet); this.wet.connect(this.out);
    }
    if (!this.timer) this.timer = setInterval(() => this.schedule(), 25);
    return true;
  }
  play(id) {
    const s = SONGS[id] || SONGS.park;
    if (this.song === s) return;
    this.song = s; this.step = 0; this.seed = 7;
    if (this.ensure()) this.next = this.ctx.currentTime + 0.1;
  }
  /** call every frame: starts the clock once the audio context exists (first click / Enter VR) */
  poke() { if (this.song && !this.timer && this.ensure()) { this.next = this.ctx.currentTime + 0.1; this.setEnabled(this.enabled); } }
  setIntensity(v) { this.target = Math.max(0, Math.min(1, v)); }
  setEnabled(on) { this.enabled = on; if (this.out) this.out.gain.setTargetAtTime(on ? 0.32 : 0, this.ctx.currentTime, 0.2); }
  get title() { return this.song ? this.song.name : ''; }

  rand() { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 2147483647; }

  schedule() {
    const c = this.ctx; if (!c || !this.song || c.state !== 'running') return;
    if (this.next < c.currentTime - 0.5) this.next = c.currentTime + 0.05; // tab was asleep: don't burst-play
    this.intensity += (this.target - this.intensity) * 0.05;
    const s = this.song, sd = 60 / s.bpm / 4;
    while (this.next < c.currentTime + 0.12) { this.note(this.step, this.next, sd); this.step = (this.step + 1) % 64; this.next += sd; }
  }

  // ---------------------------------------------------------------- one 16th step
  note(st, t, sd) {
    const s = this.song, I = this.intensity, bar = Math.floor(st / 16), b = st % 16;
    const chord = s.prog[bar % s.prog.length], R = s.root;
    // drums
    const D = s.drums;
    if (D === 'four') { if (b % 4 === 0) this.kick(t); if (b === 4 || b === 12) this.snare(t); if (I > 0.3 && b % 4 === 2) this.hat(t, 0.09, true); if (I > 0.75 && b % 2 === 1) this.hat(t, 0.04); }
    if (D === 'break') { if (b === 0 || b === 7 || b === 10) this.kick(t); if (b === 4 || b === 12) this.snare(t); if (I > 0.3) this.hat(t, b % 2 ? 0.03 : 0.06, b === 14); }
    if (D === 'half') { if (b === 0 || (I > 0.5 && b === 10)) this.kick(t); if (b === 8) this.snare(t); if (I > 0.35 && b % 4 === 2) this.hat(t, 0.05); }
    if (D === 'metal') { if (b % 2 === 0 || b === 15) this.kick(t, 0.9); if (b === 4 || b === 12) this.snare(t, 1.1); if (b === 0 && bar % 2 === 0) this.crash(t); if (I > 0.5) this.hat(t, 0.04); }
    // bass
    const bn = R - 12 + chord[0];
    const B = s.bass;
    if (B === 'sub' && b === 0) this.bass(bn, t, sd * 15, 'sine', 0.5);
    if (B === 'pulse' && b % 2 === 0) this.bass(bn, t, sd * 1.6, 'sawtooth', 0.32);
    if (B === 'octave' && b % 2 === 0) this.bass(bn + (b % 4 === 2 ? 12 : 0), t, sd * 1.6, 'square', 0.26);
    if (B === 'walk' && (b === 0 || b === 6 || b === 8 || b === 14)) this.bass(bn + [0, 0, 0, 0, 0, 0, 7, 7, 7, 7, 7, 7, 7, 7, 10, 10][b], t, sd * 3, 'triangle', 0.5);
    if (B === 'chug' && (b % 2 === 0 || b === 3 || b === 11)) this.bass(bn, t, sd * 0.9, 'sawtooth', 0.36, 900);
    // pad: a held chord per bar
    if (b === 0) for (const n of chord) this.pad(R + n, t, sd * 16, s.pad, 0.05 + 0.03 * (1 - I));
    // arpeggio
    if (I > 0.4) {
      const fast = s.arp === 'fast', step = s.arp === 'slow' ? 4 : fast ? 1 : 2;
      if (b % step === 0) {
        const idx = Math.floor(b / step) % (chord.length + 1), n = chord[idx % chord.length] + (idx >= chord.length ? 12 : 0);
        this.pluck(R + 12 + n, t, sd * step * 0.9, s.arp === 'bell' ? 'triangle' : s.wave, s.arp === 'bell' ? 0.1 : 0.06, s.arp === 'bell');
      }
    }
    // lead: a random walk on the scale, hugging chord tones, only when things get spicy
    if (I > 0.72 && b % 2 === 0 && this.rand() < 0.62) {
      const sc = s.scale, L = sc.length;
      if (b === 0) this.leadNote = sc.indexOf(chord[0] % 12) >= 0 ? sc.indexOf(chord[0] % 12) + L : L;
      else this.leadNote = Math.max(0, Math.min(L * 3 - 1, this.leadNote + Math.floor(this.rand() * 5) - 2));
      const n = sc[this.leadNote % L] + 12 * Math.floor(this.leadNote / L);
      this.pluck(R + 12 + n, t, sd * (this.rand() < 0.3 ? 3 : 1.8), s.wave === 'sine' ? 'triangle' : s.wave, 0.07, true);
    }
  }

  // ---------------------------------------------------------------- instruments
  v(type, f, t, dur, vol, dest = this.out, attack = 0.005, filter = 0) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let last = o;
    if (filter) { const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = filter; o.connect(fl); last = fl; }
    last.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.05);
    return o;
  }
  kick(t, vol = 1) { const o = this.v('sine', 150, t, 0.32, 0.9 * vol); o.frequency.exponentialRampToValueAtTime(42, t + 0.12); }
  snare(t, vol = 1) { this.noise(t, 0.16, 0.45 * vol, 1800, 'bandpass'); this.v('triangle', 210, t, 0.1, 0.25 * vol); }
  hat(t, vol, open = false) { this.noise(t, open ? 0.18 : 0.04, vol * 2.2, 8000, 'highpass'); }
  crash(t) { this.noise(t, 1.1, 0.22, 6000, 'highpass'); }
  bass(m, t, dur, type, vol, filter = 600) { this.v(type, midi(m), t, dur, vol, this.out, 0.008, filter); }
  pad(m, t, dur, type, vol) {
    for (const det of [-6, 6]) { const o = this.v(type, midi(m), t, dur, vol, this.out, dur * 0.25, 1400); o.detune.value = det; }
  }
  pluck(m, t, dur, type, vol, echo) {
    this.v(type, midi(m), t, dur, vol, this.out, 0.004, 3200);
    if (echo) this.v(type, midi(m), t, dur, vol * 0.8, this.delay, 0.004, 2400);
  }
  noise(t, dur, vol, freq, type) {
    const c = this.ctx;
    if (!this.nbuf) { this.nbuf = c.createBuffer(1, c.sampleRate, c.sampleRate); const d = this.nbuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const s = c.createBufferSource(); s.buffer = this.nbuf;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq;
    const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.out); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
  }
}
