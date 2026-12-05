// Sound effects and music. Recorded cozy effects (Higgsfield, recorded.ts; Case Portman, cozy.ts) and
// music loops (Higgsfield, music/<name>.mp3 beside the page) replace the made-up stand-ins below as soon
// as they are decoded. The stand-ins are rendered with the PALAX/DEAD AIR recipe kit (palaxdsp), so the
// game still has sound if a recording is missing; the menu tick and chime are always made in code.
import { type Buf, SR, amp, clang, decay, fade, filt, fm, grains, mix, noise, norm, osc, pluck, rng, slide, hump, secs } from './palaxdsp';
import { CHIME_LEVEL, menuChime, menuTick } from './chimes';
import { COZY } from './cozy';
import { REC } from './recorded';

const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);
const done = (x: Buf, peak = 0.8, tail = 0.02) => fade(norm(filt(x, 'hp', 30), peak), 0.001, tail);

function bell(d: number, f: number, tau: number): Buf {
  return amp(mix([fm(d, f, 3.5, decay(tau * 0.4)), 0.6], [osc(d, f), 0.6], [osc(d, f * 2.76), 0.2], [osc(d, f * 5.4), 0.06]), pluck(0.002, tau));
}

function makeSfx(): Record<string, Buf> {
  const r = rng(77);
  const S: Record<string, Buf> = {};
  S.tick = menuTick();
  S.chime = menuChime();
  S.pick = done(amp(osc(0.09, slide(520, 880, 0.03)), pluck(0.004, 0.035)), 0.5);
  S.place = done(mix([amp(osc(0.12, slide(240, 120, 0.04)), pluck(0.002, 0.04)), 1], [amp(filt(noise(0.03, r), 'bp', 2500, 2), decay(0.006)), 0.4]), 0.55);
  S.chop = done(mix([amp(filt(noise(0.06, r), 'bp', 1900, 3), decay(0.012)), 1], [amp(osc(0.06, slide(520, 380, 0.02)), decay(0.015)), 0.6]), 0.55);
  S.chopped = done(mix([bell(0.5, midi(88), 0.18), 1], [bell(0.6, midi(93), 0.22), 0.8, 0.08]), 0.45, 0.1);
  S.ding = done(mix([clang(0.9, 2093, [1, 2.4, 3.9, 5.2], 0.5, r), 1], [clang(0.9, 2093, [1, 2.4, 3.9], 0.45, r), 0.7, 0.16]), 0.55, 0.2);
  S.warn = done(amp(osc(0.09, 1320, 'sq'), hump(0.09, 0.3)), 0.25);
  S.burnt = done(mix([amp(filt(osc(0.5, 90, 'saw'), 'lp', 600), pluck(0.01, 0.2)), 1], [grains(0.6, 40, r, { f0: 800, f1: 4000 }), 0.6]), 0.6);
  S.fire = done(amp(filt(noise(0.9, r, 'pink'), 'lp', slide(300, 2400, 0.25)), hump(0.9, 0.6)), 0.6, 0.1);
  S.out = done(amp(filt(noise(0.6, r), 'hp', slide(6000, 1500, 0.2)), decay(0.18)), 0.45, 0.1);
  S.spray = done(amp(filt(noise(0.22, r), 'bp', 4200, 0.8), hump(0.22, 0.5)), 0.3);
  const coins = grains(0.55, 24, r, { f0: 3000, f1: 9000, tau0: 0.004, tau1: 0.02, fall: 3 });
  S.serve = done(mix([clang(0.7, 1568, [1, 2.3, 3.1, 4.6], 0.35, r), 0.7], [bell(0.7, midi(84), 0.25), 0.7, 0.07], [bell(0.8, midi(91), 0.3), 0.6, 0.15], [coins, 0.5, 0.05]), 0.7, 0.15);
  S.wrong = done(mix([amp(filt(osc(0.18, 196, 'sq'), 'lp', 1400), hump(0.18, 0.4)), 1], [amp(filt(osc(0.28, 156, 'sq'), 'lp', 1200), hump(0.28, 0.4)), 1, 0.17]), 0.4);
  S.order = done(mix([bell(0.5, midi(86), 0.16), 0.8], [amp(filt(noise(0.12, r), 'bp', 3000, 1.2), hump(0.12, 1)), 0.25]), 0.4, 0.1);
  S.missed = done(mix([amp(filt(osc(0.3, midi(62), 'saw'), 'lp', 1200), hump(0.3, 0.5)), 1], [amp(filt(osc(0.3, midi(61), 'saw'), 'lp', 1100), hump(0.3, 0.5)), 1, 0.25], [amp(filt(osc(0.6, slide(midi(60), midi(57), 0.3), 'saw'), 'lp', 1000), hump(0.6, 0.5)), 1, 0.5]), 0.4, 0.1);
  S.wash = done(amp(filt(noise(0.25, r, 'pink'), 'bp', slide(900, 2200, 0.1), 1.5), hump(0.25, 0.7)), 0.4);
  S.washed = done(mix([amp(osc(0.12, slide(1800, 2600, 0.05)), hump(0.12, 0.5)), 1], [bell(0.4, midi(96), 0.12), 0.6, 0.06]), 0.35);
  S.dash = done(amp(filt(noise(0.2, r), 'bp', slide(700, 2600, 0.08), 1.2), hump(0.2, 0.8)), 0.35);
  S.bin = done(mix([amp(osc(0.2, slide(160, 70, 0.06)), pluck(0.002, 0.06)), 1], [grains(0.25, 10, r, { f0: 600, f1: 2000 }), 0.5]), 0.55);
  S.add = done(amp(osc(0.1, slide(330, 620, 0.025)), pluck(0.003, 0.04)), 0.45);
  S.nope = done(amp(filt(osc(0.07, 140, 'sq'), 'lp', 700), decay(0.025)), 0.3);
  S.ret = done(mix([clang(0.35, 2400, [1, 1.7, 2.9], 0.12, r), 0.8], [clang(0.35, 2200, [1, 1.8, 2.7], 0.1, r), 0.6, 0.07]), 0.35);
  S.beep = done(amp(osc(0.14, 880), hump(0.14, 0.2)), 0.4);
  S.go = done(mix([bell(0.8, midi(84), 0.3), 1], [bell(0.8, midi(88), 0.3), 0.8, 0.07], [bell(0.9, midi(91), 0.4), 0.8, 0.14]), 0.6, 0.15);
  const vib = (t: number) => 2350 + 60 * Math.sin(t * 2 * Math.PI * 28);
  S.whistle = done(mix([amp(osc(0.35, vib), hump(0.35, 0.3)), 1], [amp(osc(0.6, (t: number) => vib(t) * 0.84), hump(0.6, 0.3)), 1, 0.38]), 0.45, 0.05);
  S.star = done(mix([bell(1.0, midi(88), 0.4), 1], [bell(1.0, midi(95), 0.35), 0.5, 0.03]), 0.6, 0.2);
  S.last30 = done(mix([bell(0.3, midi(93), 0.1), 1], [bell(0.3, midi(93), 0.1), 1, 0.15], [bell(0.5, midi(98), 0.2), 1, 0.3]), 0.45, 0.1);
  S.swap = done(amp(osc(0.12, slide(700, 1100, 0.04), 'tri'), pluck(0.004, 0.05)), 0.4);
  // a two-note van horn, a doorbell ding-dong, a box thump, an empty-crate knock
  S.van = done(mix([amp(filt(osc(0.16, 392, 'sq'), 'lp', 1500), hump(0.16, 0.2)), 0.9], [amp(filt(osc(0.3, 330, 'sq'), 'lp', 1400), hump(0.3, 0.2)), 0.9, 0.2]), 0.4, 0.05);
  S.dingdong = done(mix([bell(0.8, midi(79), 0.35), 1], [bell(1.0, midi(75), 0.45), 1, 0.32]), 0.5, 0.15);
  S.restock = done(mix([amp(osc(0.18, slide(180, 90, 0.05)), pluck(0.002, 0.07)), 1], [amp(filt(noise(0.12, r), 'bp', 900, 1), decay(0.03)), 0.6], [bell(0.4, midi(91), 0.12), 0.5, 0.1]), 0.6);
  S.empty = done(mix([amp(filt(osc(0.08, 200, 'tri'), 'lp', 900), decay(0.02)), 1], [amp(filt(osc(0.08, 190, 'tri'), 'lp', 900), decay(0.02)), 1, 0.11]), 0.4);
  // the perfect-toast ping and its sparkle, the "challenge done" fanfare
  S.perfect = done(mix([bell(0.6, midi(96), 0.2), 1], [bell(0.7, midi(100), 0.25), 0.8, 0.06], [grains(0.4, 14, r, { f0: 5000, f1: 10000, tau0: 0.003, tau1: 0.01, fall: 4 }), 0.35, 0.03]), 0.55, 0.15);
  S.ready = done(mix([bell(0.35, midi(93), 0.1), 0.8], [bell(0.35, midi(98), 0.12), 0.7, 0.09]), 0.4, 0.1);
  S.badge = done(mix([bell(0.6, midi(84), 0.25), 1], [bell(0.6, midi(88), 0.25), 0.9, 0.1], [bell(0.7, midi(91), 0.3), 0.9, 0.2], [bell(1.0, midi(96), 0.45), 0.9, 0.3]), 0.6, 0.2);
  S.buy = done(mix([coins, 0.8], [bell(0.6, midi(91), 0.25), 0.7, 0.05]), 0.55, 0.1);
  // stand-ins until the cozy recordings are decoded
  S.help = S.ready; S.pause = S.chime; S.unpause = S.tick; S.unlock = S.badge;
  S.gone = S.missed; // a rider riding off keeps the old soft sting (the cozy Failure is for real missed orders)
  S.heart = done(mix([amp(osc(0.12, slide(600, 900, 0.05), 'tri'), pluck(0.004, 0.08)), 1], [amp(osc(0.15, slide(900, 1300, 0.05), 'tri'), pluck(0.004, 0.1)), 0.9, 0.09]), 0.45);
  return S;
}

/** A bouncy 8-bar kitchen tune (C major), rendered into one looping buffer. */
function makeMusic(kind: 'play' | 'menu'): Buf {
  const bpm = kind === 'play' ? 126 : 104;
  const beat = 60 / bpm, bars = 8, len = bars * 4 * beat;
  const out = secs(len + 1.5);
  const r = rng(kind === 'play' ? 11 : 12);
  const add = (b: Buf, t: number, g: number) => { const o = Math.round(t * SR); for (let i = 0; i < b.length && o + i < out.length; i++) out[o + i] += b[i] * g; };
  // chords as midi notes (root first)
  const prog: number[][] = [[48, 52, 55, 57], [45, 52, 55, 60], [50, 53, 57, 60], [43, 53, 57, 59], [48, 52, 55, 57], [45, 52, 55, 61], [50, 53, 57, 60], [43, 53, 55, 59]];
  const swing = (i: number) => (i % 2 ? beat * 0.56 : 0);
  for (let bar = 0; bar < bars; bar++) {
    const ch = prog[bar], t0 = bar * 4 * beat;
    // bass: root and fifth, a little walk into the next bar
    const next = prog[(bar + 1) % bars][0];
    const line = [ch[0], ch[0] + 7, ch[0] + 12, next - 1 === ch[0] ? ch[0] + 4 : next - 2];
    line.forEach((n, i) => add(amp(mix([osc(beat * 0.9, midi(n - 12), 'tri'), 0.8], [osc(beat * 0.9, midi(n - 12)), 0.6]), pluck(0.005, beat * 0.5)), t0 + i * beat, kind === 'play' ? 0.55 : 0.4));
    // electric-piano stabs on the off-beats
    for (let i = 0; i < 4; i++) {
      if (kind === 'menu' && i % 2) continue;
      const t = t0 + i * beat + beat * 0.5;
      for (const n of ch.slice(1)) add(amp(fm(beat * 0.45, midi(n + 12), 1, decay(0.08)), pluck(0.003, 0.12)), t, 0.07);
    }
    // marimba tune: a little call-and-answer on the chord tones
    const tones = [ch[1] + 24, ch[2] + 24, ch[3] + 24, ch[2] + 24, ch[1] + 26];
    const rhythm = bar % 2 === 0 ? [0, 1, 2, 3, 5, 6] : [0, 2, 3, 6];
    rhythm.forEach((s, k) => {
      const n = tones[(k + bar) % tones.length];
      add(amp(mix([osc(0.4, midi(n)), 1], [osc(0.4, midi(n) * 4), 0.12]), pluck(0.002, 0.13)), t0 + s * beat * 0.5 + swing(s), kind === 'play' ? 0.16 : 0.13);
    });
    // drums
    if (kind === 'play') {
      for (let i = 0; i < 4; i++) {
        const t = t0 + i * beat;
        if (i % 2 === 0) add(amp(osc(0.25, slide(140, 50, 0.04)), pluck(0.002, 0.1)), t, 0.6);
        else add(amp(filt(noise(0.18, r), 'bp', 1800, 0.8), pluck(0.002, 0.06)), t, 0.32);
      }
    }
    for (let i = 0; i < 8; i++) add(amp(filt(noise(0.05, r), 'hp', 7000), decay(0.012)), t0 + i * beat * 0.5 + swing(i), i % 2 ? 0.08 : 0.12);
  }
  // fold the tail back to the start so it loops cleanly
  const n = Math.round(len * SR);
  for (let i = n; i < out.length; i++) out[i - n] += out[i];
  return norm(out.slice(0, n), kind === 'play' ? 0.55 : 0.45);
}

/** start and end (seconds) of the sound in a decoded song, past the encoder's silent padding */
function trimEnds(buf: AudioBuffer): [number, number] {
  const d = buf.getChannelData(0), n = d.length, lim = Math.min(8192, n >> 2);
  let a = 0, b = n;
  while (a < lim && Math.abs(d[a]) < 1e-4) a++;
  while (b > n - lim && Math.abs(d[b - 1]) < 1e-4) b--;
  return [a / buf.sampleRate, b / buf.sampleRate];
}

function silentWav(): string {
  const n = 2000, b = new Uint8Array(44 + n), v = new DataView(b.buffer);
  const put = (at: number, text: string) => { for (let i = 0; i < text.length; i++) b[at + i] = text.charCodeAt(i); };
  put(0, 'RIFF'); v.setUint32(4, 36 + n, true); put(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); put(36, 'data'); v.setUint32(40, n, true);
  b.fill(128, 44);
  let text = '';
  for (let i = 0; i < b.length; i++) text += String.fromCharCode(b[i]);
  return 'data:audio/wav;base64,' + btoa(text);
}

const LEVEL: Record<string, number> = { tick: CHIME_LEVEL.tick * 2.4, chime: CHIME_LEVEL.chime * 2.4, chop: 0.55, spray: 0.5, wash: 0.5, warn: 0.6,
  // Case Portman's cozy UI sounds (levelled to about -20 dB average when converted)
  serve: 1, buy: 0.9, missed: 0.75, badge: 0.85, last30: 0.9, wrong: 0.8, swap: 0.8, help: 0.9, pause: 0.85, unpause: 0.85, unlock: 0.9 };
const GAP: Record<string, number> = { chop: 60, spray: 120, wash: 150, warn: 200, pick: 40, place: 40, add: 40, nope: 120, tick: 30 };

export class GameAudio {
  ctx: AudioContext | null = null;
  private sfxBus!: GainNode; private musicBus!: GainNode;
  private bufs: Record<string, AudioBuffer> = {};
  private raw: Record<string, Buf> | null = null;
  private music: Record<string, AudioBuffer> = {};
  private musicSrc: AudioBufferSourceNode | null = null;
  private musicKind: string | null = null;
  /** recorded music loops, fetched from music/<name>.mp3 beside the page (too big to build in) */
  private songs: Record<string, AudioBuffer | 'loading' | 'missing'> = {};
  private last: Record<string, number> = {};
  musicOn = true; sfxOn = true;
  private silent: HTMLAudioElement | null = null;

  constructor() {
    try { const s = JSON.parse(localStorage.getItem('orderup.sound') || '{}'); this.musicOn = s.music !== false; this.sfxOn = s.sfx !== false; } catch { /* storage blocked */ }
  }
  save() { try { localStorage.setItem('orderup.sound', JSON.stringify({ music: this.musicOn, sfx: this.sfxOn })); } catch { /* ignore */ } }

  /** Call from a real tap, click or key press (and on controller presses). */
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as any).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      const ctx = this.ctx!;
      const master = ctx.createGain(); master.gain.value = 0.9; master.connect(ctx.destination);
      this.sfxBus = ctx.createGain(); this.sfxBus.gain.value = this.sfxOn ? 1 : 0; this.sfxBus.connect(master);
      this.musicBus = ctx.createGain(); this.musicBus.gain.value = this.musicOn ? 0.55 : 0; this.musicBus.connect(master);
      this.raw = this.raw || makeSfx();
      for (const [k, b] of Object.entries(this.raw)) this.bufs[k] = this.toBuffer(b);
      // recorded cozy sounds replace their made-up stand-ins as soon as they are decoded
      for (const [k, url] of Object.entries({ ...REC, ...COZY })) {
        const bin = atob(url.slice(url.indexOf(',') + 1)), u8 = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
        const ok = (ab: AudioBuffer) => { this.bufs[k] = ab; };
        try { const p = ctx.decodeAudioData(u8.buffer, ok, () => {}); if (p && p.catch) p.catch(() => {}); } catch { /* keep the stand-in */ }
      }
      try {
        // older iPads keep Web Audio quiet unless an <audio> element is playing
        this.silent = new Audio(silentWav()); this.silent.loop = true; this.silent.volume = 0.01; this.silent.play().catch(() => {});
      } catch { /* ignore */ }
    }
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
    if (this.musicKind && !this.musicSrc) this.playMusic(this.musicKind);
    this.preloadMusic(['menu', 'sublime', 'rocket', 'hen']);
  }

  private toBuffer(b: Buf): AudioBuffer {
    const ab = this.ctx!.createBuffer(1, b.length, SR);
    ab.getChannelData(0).set(b);
    return ab;
  }

  play(name: string, gain = 1, rate = 1, pan = 0) {
    const ctx = this.ctx;
    if (!ctx || !this.sfxOn || ctx.state !== 'running') return;
    const b = this.bufs[name]; if (!b) return;
    const now = performance.now();
    if (now - (this.last[name] ?? 0) < (GAP[name] ?? 25)) return;
    this.last[name] = now;
    const src = ctx.createBufferSource(); src.buffer = b; src.playbackRate.value = rate * (name === 'chop' || name === 'pick' || name === 'add' ? 0.94 + Math.random() * 0.12 : 1);
    const g = ctx.createGain(); g.gain.value = gain * (LEVEL[name] ?? 0.8);
    let node: AudioNode = g;
    if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); node = p; }
    src.connect(g); node.connect(this.sfxBus);
    src.start();
  }

  /** kind: 'menu', a restaurant id ('sublime', 'rocket', 'hen') or null for silence */
  playMusic(kind: string | null, rate = 1) {
    if (kind === this.musicKind && this.musicSrc) { this.musicSrc.playbackRate.value = rate; return; }
    this.musicKind = kind; this.musicRate = rate;
    const ctx = this.ctx;
    if (this.musicSrc) { try { this.musicSrc.stop(ctx ? ctx.currentTime + 0.05 : 0); } catch { /* ignore */ } this.musicSrc = null; }
    if (!ctx || !kind) return;
    const song = this.songs[kind];
    if (song === undefined) { this.fetchSong(kind); return; }   // starts when it arrives
    if (song === 'loading') return;
    let buf: AudioBuffer;
    if (song === 'missing') {
      const k = kind === 'menu' ? 'menu' : 'play';
      buf = this.music[k] ??= this.toBuffer(makeMusic(k));
    } else buf = song;
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true; src.playbackRate.value = rate;
    if (song !== 'missing') {
      // mp3 adds a little silence at both ends; loop only the music so there's no gap
      const [a, b] = trimEnds(buf); src.loopStart = a; src.loopEnd = b;
      src.connect(this.musicBus); src.start(0, a);
    } else { src.connect(this.musicBus); src.start(); }
    this.musicSrc = src;
  }
  private musicRate = 1;

  private fetchSong(kind: string) {
    const ctx = this.ctx; if (!ctx || this.songs[kind]) return;
    // a page opened straight from disk can't fetch files beside it: use the made-up tune
    if (location.protocol === 'file:') { this.songs[kind] = 'missing'; if (this.musicKind === kind && !this.musicSrc) this.playMusic(kind, this.musicRate); return; }
    this.songs[kind] = 'loading';
    const fail = () => { this.songs[kind] = 'missing'; if (this.musicKind === kind && !this.musicSrc) this.playMusic(kind, this.musicRate); };
    const timer = setTimeout(fail, 8000);   // a slow line falls back to the made-up tune
    fetch(`music/${kind}.mp3`).then(r => { if (!r.ok) throw new Error(String(r.status)); return r.arrayBuffer(); })
      .then(ab => new Promise<AudioBuffer>((ok, no) => { const p = ctx.decodeAudioData(ab, ok, no); if (p && p.catch) p.catch(no); }))
      .then(buf => {
        clearTimeout(timer);
        if (this.songs[kind] !== 'loading') return;   // already gave up on it
        this.songs[kind] = buf;
        if (this.musicKind === kind && !this.musicSrc) this.playMusic(kind, this.musicRate);
      })
      .catch(() => { clearTimeout(timer); if (this.songs[kind] === 'loading') fail(); });
  }

  /** start downloading the music before it is needed */
  preloadMusic(kinds: string[]) { for (const k of kinds) if (this.ctx && this.songs[k] === undefined) this.fetchSong(k); }

  setMusic(on: boolean) { this.musicOn = on; if (this.musicBus) this.musicBus.gain.value = on ? 0.55 : 0; this.save(); }
  setSfx(on: boolean) { this.sfxOn = on; if (this.sfxBus) this.sfxBus.gain.value = on ? 1 : 0; this.save(); }
}
