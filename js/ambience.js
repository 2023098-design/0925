/* ────────────────────────────────────────────────────────────
   실내 소리 — 매장 · 스터디 공간에 들어가면 잔잔한 백색소음 + 배경 음악
   파일 없이 Web Audio 로 그 자리에서 만들어요 (저작권 있는 음악 없음)
   · 카페: 멀리서 들리는 웅성거림 · 가끔 잔 부딪히는 소리 · 스팀 소리 · 로파이 느낌 전자 피아노 화음
   · 스터디: 에어컨 같은 낮은 바람 소리 · 가끔 책장 넘기는 소리 · 사각사각 필기 · 느린 패드 화음
   · B 키 (거리 소리 버튼)로 켜고 끌 수 있어요
   ──────────────────────────────────────────────────────────── */
const PROG = {
  // 화음 진행 (MIDI 음 번호) — 카페: Fmaj7 · Em7 · Dm7 · Cmaj7 / 스터디: Am9 · Fmaj7 · Cmaj7 · G6
  cafe: [[53, 57, 60, 64], [52, 55, 59, 62], [50, 53, 57, 60], [48, 52, 55, 59]],
  study: [[45, 52, 55, 59], [41, 48, 52, 57], [48, 52, 55, 59], [43, 50, 52, 55]],
};
const SCALE = { cafe: [72, 74, 76, 79, 81, 84], study: [69, 72, 74, 76, 79] };
const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);

export class Ambience {
  constructor() {
    this.ctx = null;
    this.kind = null;
    this.muted = false;
  }
  init() {
    if (this.ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    const ctx = new AC();
    this.ctx = ctx;
    this.master = ctx.createGain(); this.master.gain.value = 0;
    // 부드러운 공간감 (짧은 잔향)
    const verb = ctx.createConvolver();
    const len = ctx.sampleRate * 1.8, ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3); }
    verb.buffer = ir;
    this.wet = ctx.createGain(); this.wet.gain.value = 0.28;
    this.master.connect(ctx.destination);
    verb.connect(this.wet).connect(this.master);
    this.verb = verb;
    // 소리 묶음: 바탕 소음 / 음악
    this.bed = ctx.createGain(); this.bed.gain.value = 0; this.bed.connect(this.master);
    this.music = ctx.createGain(); this.music.gain.value = 0;
    const mlp = ctx.createBiquadFilter(); mlp.type = 'lowpass'; mlp.frequency.value = 2600;
    this.music.connect(mlp); mlp.connect(this.master); mlp.connect(verb);
    // 노이즈 버퍼 (분홍 · 갈색)
    const n = ctx.sampleRate * 4;
    const pink = ctx.createBuffer(1, n, ctx.sampleRate), brown = ctx.createBuffer(1, n, ctx.sampleRate);
    const p = pink.getChannelData(0), b = brown.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, last = 0;
    for (let i = 0; i < n; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + w * 0.029591; b1 = 0.985 * b1 + w * 0.032534; b2 = 0.95 * b2 + w * 0.048056;
      p[i] = (b0 + b1 + b2 + w * 0.1848) * 0.25;
      last = (last + 0.02 * w) / 1.02; b[i] = last * 3.5;
    }
    // 앞뒤를 살짝 겹쳐 이음매 없애기
    for (const d of [p, b]) for (let i = 0; i < 2000; i++) { const k = i / 2000; d[n - 2000 + i] = d[n - 2000 + i] * (1 - k) + d[i] * k; }
    this.pink = pink; this.brown = brown;
    this.layers = {};
    return true;
  }
  loop(buf, { type = 'lowpass', freq = 800, q = 0.7, gain = 0.2, rate = 1 } = {}) {
    const ctx = this.ctx;
    const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.playbackRate.value = rate;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain(); g.gain.value = gain;
    s.connect(f).connect(g).connect(this.bed);
    s.start();
    return { s, f, g };
  }
  // kind: 'cafe' | 'study' | null(끔)
  set(kind) {
    if (kind === this.kind) return;
    if (!this.init()) return;
    const ctx = this.ctx, t = ctx.currentTime;
    this.ctx.resume();
    // 이전 바탕 소음 정리
    for (const L of Object.values(this.layers)) { L.g.gain.setTargetAtTime(0, t, 0.5); L.s.stop(t + 3); L.lfo?.stop(t + 3); }
    this.layers = {};
    this.kind = kind;
    clearInterval(this.timer);
    if (!kind) { this.master.gain.setTargetAtTime(0, t, 0.6); return; }
    if (kind === 'cafe') {
      this.layers.room = this.loop(this.pink, { freq: 900, gain: 0.16 });
      const chat = this.loop(this.pink, { type: 'bandpass', freq: 650, q: 0.9, gain: 0.22, rate: 0.9 });
      // 웅성거림: 크기를 천천히 흔들기
      const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 0.23; lg.gain.value = 0.08;
      lfo.connect(lg).connect(chat.g.gain); lfo.start(); chat.lfo = lfo;
      this.layers.chat = chat;
    } else {
      this.layers.air = this.loop(this.brown, { freq: 260, gain: 0.5 });
      this.layers.hiss = this.loop(this.pink, { freq: 1600, gain: 0.05 });
    }
    this.bed.gain.setTargetAtTime(1, t, 0.8);
    this.music.gain.setTargetAtTime(kind === 'cafe' ? 0.16 : 0.12, t, 1.5);
    this.master.gain.setTargetAtTime(this.muted ? 0 : 0.6, t, 0.8);
    // 음악 · 효과음 예약 (조금 앞서서 미리 예약)
    this.beat = kind === 'cafe' ? 60 / 72 : 60 / 56;       // 한 박 (초)
    this.next = t + 0.3;
    this.bar = 0;
    this.timer = setInterval(() => this.schedule(), 250);
  }
  mute(m) {
    this.muted = m;
    if (this.ctx) this.master.gain.setTargetAtTime(m || !this.kind ? 0 : 0.6, this.ctx.currentTime, 0.3);
  }

  schedule() {
    const ctx = this.ctx;
    if (!this.kind || ctx.state !== 'running') return;
    while (this.next < ctx.currentTime + 1.2) {
      const t = this.next, k = this.kind;
      const chord = PROG[k][this.bar % 4];
      const barLen = this.beat * 4;
      if (k === 'cafe') {
        // 전자 피아노 화음: 1박 · 3박 반에 살짝 어긋나게
        chord.forEach((m, i) => { this.keys(hz(m), t + i * 0.018, barLen * 0.55, 0.05); this.keys(hz(m), t + this.beat * 2.5 + i * 0.02, barLen * 0.35, 0.032); });
        this.keys(hz(chord[0] - 12), t, barLen * 0.9, 0.07);                                        // 베이스
        // 멜로디 몇 음
        for (let b = 0; b < 4; b++) if (Math.random() < 0.45) { const s = SCALE.cafe; this.keys(hz(s[(Math.random() * s.length) | 0]), t + b * this.beat + (Math.random() < 0.5 ? 0 : this.beat / 2), this.beat * 1.2, 0.035); }
        // 부드러운 브러시 박자
        for (let b = 0; b < 8; b++) this.brush(t + b * this.beat / 2, b % 2 ? 0.012 : 0.02);
        if (Math.random() < 0.35) this.clink(t + Math.random() * barLen);
        if (Math.random() < 0.08) this.steam(t + Math.random() * barLen);
      } else {
        chord.forEach((m, i) => this.pad(hz(m), t + i * 0.05, barLen * 1.05, 0.045));
        if (Math.random() < 0.6) { const s = SCALE.study; this.bell(hz(s[(Math.random() * s.length) | 0]), t + this.beat * ((Math.random() * 4) | 0), 0.03); }
        if (Math.random() < 0.3) this.page(t + Math.random() * barLen);
        if (Math.random() < 0.45) this.scribble(t + Math.random() * barLen);
      }
      this.next += barLen;
      this.bar++;
    }
  }
  env(g, t, a, d, peak) {
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }
  // 전자 피아노 비슷한 음 (사인 + 살짝 높은 배음)
  keys(f, t, dur, v) {
    const ctx = this.ctx;
    const g = ctx.createGain(); g.connect(this.music);
    for (const [mul, amp, type] of [[1, 1, 'sine'], [2, 0.25, 'sine'], [3.01, 0.08, 'triangle']]) {
      const o = ctx.createOscillator(); o.type = type; o.frequency.value = f * mul; o.detune.value = (Math.random() - 0.5) * 8;
      const og = ctx.createGain(); og.gain.value = amp; o.connect(og).connect(g); o.start(t); o.stop(t + dur + 0.1);
    }
    this.env(g, t, 0.012, dur, v);
  }
  pad(f, t, dur, v) {
    const ctx = this.ctx;
    const g = ctx.createGain(); g.connect(this.music);
    for (const det of [-7, 7]) { const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = f; o.detune.value = det; o.connect(g); o.start(t); o.stop(t + dur + 0.2); }
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + dur * 0.35); g.gain.linearRampToValueAtTime(0, t + dur + 0.15);
  }
  bell(f, t, v) {
    const ctx = this.ctx;
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f;
    const g = ctx.createGain(); o.connect(g).connect(this.music); o.start(t); o.stop(t + 2.6);
    this.env(g, t, 0.01, 2.5, v);
  }
  noiseHit(t, { type = 'bandpass', freq = 3000, q = 1, dur = 0.08, v = 0.05, dest = this.bed, buf = this.pink }) {
    const ctx = this.ctx;
    const s = ctx.createBufferSource(); s.buffer = buf; s.playbackRate.value = 1.5;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain(); s.connect(f).connect(g).connect(dest);
    s.start(t, Math.random() * 3); s.stop(t + dur + 0.05);
    this.env(g, t, 0.004, dur, v);
  }
  brush(t, v) { this.noiseHit(t, { type: 'highpass', freq: 5000, dur: 0.07, v, dest: this.music }); }
  clink(t) {
    const ctx = this.ctx;
    const f = 2600 + Math.random() * 1800;
    for (const [mul, amp] of [[1, 1], [2.76, 0.4]]) {
      const o = ctx.createOscillator(); o.frequency.value = f * mul;
      const g = ctx.createGain(); o.connect(g).connect(this.bed); g.connect(this.verb);
      o.start(t); o.stop(t + 0.6); this.env(g, t, 0.002, 0.45, 0.012 * amp);
    }
  }
  steam(t) { this.noiseHit(t, { type: 'highpass', freq: 3500, dur: 2.2, v: 0.025 }); }
  page(t) {
    this.noiseHit(t, { type: 'bandpass', freq: 2200, q: 0.6, dur: 0.18, v: 0.05 });
    this.noiseHit(t + 0.12, { type: 'bandpass', freq: 1500, q: 0.5, dur: 0.25, v: 0.035 });
  }
  scribble(t) { for (let i = 0; i < 6; i++) this.noiseHit(t + i * 0.09 + Math.random() * 0.03, { type: 'bandpass', freq: 4200 + Math.random() * 1500, q: 2, dur: 0.05, v: 0.018 }); }
}
