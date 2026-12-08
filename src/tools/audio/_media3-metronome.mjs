// Metronome engine (batch "media3"). Works on any BaseAudioContext, so the exact same scheduling code can be
// rendered with an OfflineAudioContext and checked sample by sample.
export const SOUNDS = [['beep', 'Beep'], ['wood', 'Woodblock'], ['click', 'Click'], ['cowbell', 'Cowbell']];

/** Seconds between two ticks. */
export const tickSeconds = (bpm, subdivision = 1) => 60 / bpm / subdivision;

/** Schedule one click at `time`. level: 2 accent, 1 beat, 0 subdivision. */
export function playClick(ctx, dest, time, level, sound = 'beep', volume = 0.8) {
  const g = ctx.createGain();
  const peak = volume * (level === 2 ? 1 : level === 1 ? 0.7 : 0.4);
  let len = 0.05;
  let src;
  if (sound === 'click') {
    const n = Math.round(ctx.sampleRate * 0.012);
    const buf = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (((i * 1103515245 + 12345) >>> 8) % 2000) / 1000 - 1; // deterministic noise
    src = ctx.createBufferSource(); src.buffer = buf; len = 0.012;
    const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = level === 2 ? 2500 : 1500;
    src.connect(f); f.connect(g);
  } else {
    src = ctx.createOscillator();
    const base = { beep: [1760, 1320, 880], wood: [1200, 900, 700], cowbell: [840, 560, 420] }[sound] || [1760, 1320, 880];
    src.type = sound === 'beep' ? 'sine' : sound === 'cowbell' ? 'square' : 'triangle';
    src.frequency.value = base[2 - level];
    len = sound === 'wood' ? 0.03 : sound === 'cowbell' ? 0.09 : 0.05;
    src.connect(g);
  }
  g.gain.setValueAtTime(peak, time);
  g.gain.exponentialRampToValueAtTime(0.0001, time + len);
  g.connect(dest);
  src.start(time);
  src.stop(time + len + 0.01);
}

export class Metronome {
  /** opts: { bpm, beats, subdivision, levels: number[beats] (2 accent,1 normal,0 mute), sound, volume, trainer: {on, step, bars, max}, onTick } */
  constructor(ctx, opts = {}) {
    this.ctx = ctx;
    this.o = { bpm: 120, beats: 4, subdivision: 1, levels: null, sound: 'beep', volume: 0.8, trainer: null, ...opts };
    this.out = ctx.createGain();
    this.out.connect(ctx.destination);
    this.running = false;
    this.log = [];
    this.queue = [];
    this._reset();
  }
  _reset() { this.tick = 0; this.bar = 0; this.nextTime = 0; }
  levelFor(beat) { const l = this.o.levels && this.o.levels[beat]; return l == null ? (beat === 0 ? 2 : 1) : l; }
  /** Schedule every tick that starts before `horizon`. */
  scheduleUntil(horizon) {
    const o = this.o;
    while (this.nextTime < horizon) {
      const perBar = o.beats * o.subdivision;
      const pos = this.tick % perBar;
      const beat = Math.floor(pos / o.subdivision);
      const sub = pos % o.subdivision;
      const beatLevel = this.levelFor(beat);
      const level = sub === 0 ? beatLevel : 0;
      // A tick whose time has already passed (the page was frozen) is skipped, not played late: the grid stays exact.
      const late = this.nextTime < this.ctx.currentTime - 0.02;
      if (beatLevel > 0 && !late) playClick(this.ctx, this.out, this.nextTime, level, o.sound, o.volume);
      const ev = { time: this.nextTime, beat, sub, bar: this.bar, bpm: o.bpm, level: beatLevel > 0 ? level : -1, late, at: this.ctx.currentTime };
      this.log.push(ev); if (this.log.length > 4000) this.log.shift();
      this.queue.push(ev);
      this.nextTime += tickSeconds(o.bpm, o.subdivision);
      this.tick++;
      if (this.tick % perBar === 0) {
        this.bar++;
        const t = o.trainer;
        if (t && t.on && t.bars > 0 && this.bar % t.bars === 0 && o.bpm < t.max) { o.bpm = Math.min(t.max, o.bpm + t.step); this.onBpm && this.onBpm(o.bpm); }
      }
    }
  }
  start() {
    if (this.running) return;
    this.running = true;
    this._reset();
    this.queue = [];
    this.nextTime = this.ctx.currentTime + 0.08;
    // Background tabs only get a timer about once a second, so look further ahead while hidden.
    const pump = () => this.scheduleUntil(this.ctx.currentTime + (typeof document !== 'undefined' && document.hidden ? 1.6 : 0.15));
    pump();
    this.timer = setInterval(pump, 25);
  }
  stop() {
    this.running = false;
    clearInterval(this.timer);
    // Silence anything already scheduled, then reconnect a fresh output.
    try { this.out.disconnect(); } catch { /* ignore */ }
    this.out = this.ctx.createGain();
    this.out.connect(this.ctx.destination);
    this.queue = [];
  }
  /** Ticks whose time has arrived (for the visual beat). */
  due() {
    const now = this.ctx.currentTime;
    const out = [];
    while (this.queue.length && this.queue[0].time <= now) out.push(this.queue.shift());
    return out;
  }
}
