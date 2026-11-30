/* ────────────────────────────────────────────────────────────
   실내 배경 음악 — 매장 · 스터디 공간에 들어가면 잔잔한 피아노 BGM
   파일 없이 Web Audio 로 그 자리에서 연주해요 (저작권 있는 음악 없음 · 노이즈 소리 없음)
   · 카페: 조금 경쾌한 재즈풍 화음 + 펼친 화음 + 짧은 멜로디 (76 BPM)
   · 스터디: 느리고 조용한 피아노 펼친 화음 + 오르골 같은 높은 음 + 은은한 패드 (60 BPM)
   · B 키로 켜고 끌 수 있어요
   ──────────────────────────────────────────────────────────── */
// 8마디 화음 진행 (MIDI) — [베이스, 화음 음들]
const SONG = {
  cafe: {
    bpm: 76,
    bars: [
      [41, [57, 60, 64, 67]],   // Fmaj7
      [40, [55, 59, 62, 67]],   // Em7
      [38, [57, 60, 62, 65]],   // Dm7
      [43, [55, 59, 62, 65]],   // G7
      [36, [55, 59, 64, 67]],   // Cmaj7
      [45, [55, 60, 64, 67]],   // Am7
      [38, [57, 60, 62, 65]],   // Dm7
      [43, [53, 59, 62, 67]],   // G7
    ],
    // 멜로디 마디 (박 위치, 화음 음 번호 + 옥타브) — 같은 모양을 되풀이해서 노래처럼
    motifs: [
      [[0, 3, 12], [1, 2, 12], [1.5, 1, 12], [2.5, 2, 12]],
      [[0.5, 1, 12], [1, 2, 12], [2, 3, 12], [3, 2, 12]],
      [[0, 2, 12], [2, 1, 12], [2.5, 0, 12]],
      [[1, 3, 12], [1.5, 2, 12], [2, 1, 12], [3, 0, 12]],
    ],
  },
  study: {
    bpm: 60,
    bars: [
      [45, [57, 60, 64, 71]],   // Am9
      [41, [57, 60, 64, 67]],   // Fmaj7
      [36, [55, 59, 64, 67]],   // Cmaj7
      [43, [55, 59, 62, 64]],   // G6
      [45, [57, 60, 64, 71]],
      [38, [57, 60, 62, 65]],   // Dm7
      [41, [57, 60, 64, 69]],   // F6
      [40, [56, 59, 62, 64]],   // E7
    ],
    motifs: [
      [[0, 3, 12], [2, 2, 12]],
      [[1, 1, 24], [3, 2, 12]],
      [[0, 2, 24]],
      [[2, 3, 12], [3, 1, 24]],
    ],
  },
};
const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);

export class Ambience {
  constructor() {
    this.ctx = null;
    this.kind = null;
    this.muted = false;
    this.noiseOn = false;
    // Safari 등은 소리 파일을 클릭 · 키 입력 순간에만 틀게 해 줌 → 첫 클릭 · 키 입력 때 미리 '잠금 해제'
    // (스터디 공간 안이면 그대로 틀고, 아니면 소리 없이 잠깐 틀었다 멈춤)
    const unlock = () => {
      if (!this.init()) return;
      this.ctx.resume();
      this.noise.play().then(() => {
        if (!this.noiseOn) this.noise.pause();
        ['pointerdown', 'keydown', 'touchstart'].forEach((e) => window.removeEventListener(e, unlock, true));
      }).catch(() => {});
    };
    ['pointerdown', 'keydown', 'touchstart'].forEach((e) => window.addEventListener(e, unlock, true));
  }
  init() {
    if (this.ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    const ctx = new AC();
    this.ctx = ctx;
    this.master = ctx.createGain(); this.master.gain.value = 0;
    // 따뜻하게: 높은 소리 살짝 깎기 + 넓은 방 울림 (잔향은 매끄럽게 줄어드는 응답)
    const tone = ctx.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 3800; tone.Q.value = 0.3;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 3;
    this.music = ctx.createGain(); this.music.gain.value = 0;
    this.music.connect(tone); tone.connect(comp); comp.connect(this.master);
    const verb = ctx.createConvolver();
    const len = ctx.sampleRate * 2.4, ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      let lp = 0;
      for (let i = 0; i < len; i++) { lp = lp * 0.82 + (Math.random() * 2 - 1) * 0.18; d[i] = lp * Math.pow(1 - i / len, 2.6); }
    }
    verb.buffer = ir;
    const wet = ctx.createGain(); wet.gain.value = 0.5;
    tone.connect(verb); verb.connect(wet).connect(this.master);
    this.master.connect(ctx.destination);
    // 스터디 공간: 서울대학교 도서관 백색소음 (30분, 반복) — 피아노 대신 이 소리를 틉니다
    this.noise = new Audio('./assets/audio/snu-library-white-noise.m4a');
    this.noise.loop = true;
    this.noise.preload = 'auto';                  // 처음 들어갈 때 늦게 나오지 않게 미리 불러옴
    this.noiseGain = ctx.createGain(); this.noiseGain.gain.value = 0;
    // 바스락 · 딸깍 소리는 은은하게: 높은 소리 -6dB, 갑자기 큰 소리(기침 · 키보드)는 눌러 줌
    const soft = ctx.createBiquadFilter(); soft.type = 'highshelf'; soft.frequency.value = 2500; soft.gain.value = -6;
    const tame = ctx.createDynamicsCompressor();
    tame.threshold.value = -32; tame.knee.value = 6; tame.ratio.value = 6; tame.attack.value = 0.003; tame.release.value = 0.25;
    ctx.createMediaElementSource(this.noise).connect(soft).connect(tame).connect(this.noiseGain).connect(this.master);
    return true;
  }
  // 백색소음 켜기 · 끄기 (천천히 커지고 작아짐)
  setNoise(on) {
    const t = this.ctx.currentTime;
    this.noiseOn = on;
    clearTimeout(this.noiseStop);
    this.noiseGain.gain.cancelScheduledValues(t);
    // 공부에 방해되지 않게 은은한 크기 (위 압축기가 소리를 자동으로 키우므로 여기서 낮춤)
    this.noiseGain.gain.setTargetAtTime(on ? 0.65 : 0, t, on ? 1.0 : 0.5);
    if (on) this.noise.play().catch(() => {});
    else this.noiseStop = setTimeout(() => this.noise.pause(), 2500);   // 다 작아진 뒤 멈춤 (다시 들어가면 이어서)
  }
  // kind: 'cafe' | 'study' | null(끔)
  set(kind) {
    if (kind === this.kind) return;
    if (!this.init()) return;
    const ctx = this.ctx, t = ctx.currentTime;
    ctx.resume();
    this.kind = kind;
    clearInterval(this.timer);
    this.setNoise(kind === 'study');
    if (!kind) { this.master.gain.setTargetAtTime(0, t, 0.6); this.music.gain.setTargetAtTime(0, t, 0.6); return; }
    if (kind === 'study') {
      // 스터디 공간은 피아노 없이 도서관 백색소음만
      this.music.gain.cancelScheduledValues(t);
      this.music.gain.setTargetAtTime(0, t, 0.6);
      this.master.gain.setTargetAtTime(this.muted ? 0 : 1.1, t, 0.8);
      return;
    }
    this.song = SONG[kind];
    this.beat = 60 / this.song.bpm;
    this.music.gain.cancelScheduledValues(t);
    this.music.gain.setTargetAtTime(kind === 'cafe' ? 0.55 : 0.5, t, 1.2);
    this.master.gain.setTargetAtTime(this.muted ? 0 : 1.1, t, 0.8);
    this.next = t + 0.4;
    this.bar = 0;
    this.timer = setInterval(() => this.schedule(), 200);
  }
  mute(m) {
    this.muted = m;
    if (this.ctx) this.master.gain.setTargetAtTime(m || !this.kind ? 0 : 1.1, this.ctx.currentTime, 0.3);
  }

  schedule() {
    const ctx = this.ctx;
    if (!this.kind || ctx.state !== 'running') return;
    const S = this.song, b = this.beat;
    while (this.next < ctx.currentTime + 1.5) {
      const t = this.next;
      const [bass, ch] = S.bars[this.bar % S.bars.length];
      const human = () => (Math.random() - 0.5) * 0.02;        // 사람이 치는 것처럼 살짝 어긋나게
      if (this.kind === 'cafe') {
        // 왼손: 베이스 (1박 · 3박)
        this.piano(hz(bass), t + human(), b * 1.8, 0.2);
        this.piano(hz(bass + 7), t + b * 2 + human(), b * 1.6, 0.13);
        // 오른손: 화음을 2박 · 4박 뒤에 가볍게 (스윙 느낌)
        for (const beat of [1.5, 3.5]) ch.forEach((m, i) => this.piano(hz(m), t + beat * b + i * 0.012 + human(), b * 0.9, 0.07));
        // 마디 처음엔 화음을 펼쳐서
        ch.forEach((m, i) => this.piano(hz(m), t + i * b * 0.25 + human(), b * 1.6, 0.06));
        // 멜로디 (2마디마다 모양을 바꿔 되풀이)
        if (this.bar % 8 < 6) for (const [pos, idx, oct] of S.motifs[(this.bar >> 1) % S.motifs.length]) this.piano(hz(ch[idx] + oct), t + pos * b + human(), b * 1.2, 0.1);
      } else {
        // 느린 펼친 화음 (8분음표) + 은은한 패드
        this.piano(hz(bass), t + human(), b * 3.6, 0.16);
        const arp = [ch[0], ch[1], ch[2], ch[3], ch[2] + 12, ch[3], ch[2], ch[1]];
        arp.forEach((m, i) => this.piano(hz(m), t + i * b * 0.5 + human(), b * 1.8, 0.055 + (i === 0 ? 0.02 : 0)));
        ch.slice(0, 3).forEach((m) => this.pad(hz(m), t, b * 4.2, 0.012));
        // 오르골 같은 높은 음 (가끔)
        if (this.bar % 2 === 0) for (const [pos, idx, oct] of S.motifs[(this.bar >> 1) % S.motifs.length]) this.bell(hz(ch[idx] + oct), t + pos * b + human(), 0.045);
      }
      this.next += b * 4;
      this.bar++;
    }
  }
  // 피아노 비슷한 소리: 배음마다 다른 속도로 사라짐 (높은 배음일수록 빨리)
  piano(f, t, dur, v) {
    const ctx = this.ctx;
    const out = ctx.createGain(); out.gain.value = v; out.connect(this.music);
    for (const [k, amp] of [[1, 1], [2, 0.42], [3, 0.16], [4, 0.08], [5, 0.04]]) {
      if (f * k > 6000) break;
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f * k; o.detune.value = (Math.random() - 0.5) * 4;
      const g = ctx.createGain();
      const dec = Math.max(0.25, (dur * 2.2) / k);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(amp, t + 0.006);
      g.gain.exponentialRampToValueAtTime(amp * 0.35, t + 0.12);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dec);
      o.connect(g).connect(out); o.start(t); o.stop(t + dec + 0.05);
    }
  }
  bell(f, t, v) {
    const ctx = this.ctx;
    const out = ctx.createGain(); out.gain.value = v; out.connect(this.music);
    for (const [k, amp, d] of [[1, 1, 2.8], [2.01, 0.3, 1.2], [3.98, 0.12, 0.6]]) {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f * k;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(amp, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g).connect(out); o.start(t); o.stop(t + d + 0.05);
    }
  }
  pad(f, t, dur, v) {
    const ctx = this.ctx;
    const g = ctx.createGain(); g.connect(this.music);
    for (const det of [-5, 5]) { const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f; o.detune.value = det; o.connect(g); o.start(t); o.stop(t + dur + 0.3); }
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + dur * 0.4); g.gain.linearRampToValueAtTime(0, t + dur + 0.25);
  }
}
