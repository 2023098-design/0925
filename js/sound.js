/* ────────────────────────────────────────────────────────────
   거리 소리 — 파일 없이 Web Audio 로 만듭니다 (기본은 꺼짐, 🔈 버튼으로 켜기)
   · 도시 웅웅거림 (브라운 노이즈) · 가까운 차 지나가는 소리 · 발소리 (보도 / 차도 다르게)
   ──────────────────────────────────────────────────────────── */
export class StreetSound {
  constructor() {
    this.on = false;
    this.ctx = null;
  }

  start() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      const ctx = new AC();
      this.ctx = ctx;
      this.master = ctx.createGain();
      this.master.gain.value = 0;
      this.master.connect(ctx.destination);
      // 노이즈 버퍼 (2초, 브라운)
      const len = ctx.sampleRate * 2;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.5; }
      this.noise = buf;
      const white = ctx.createBuffer(1, ctx.sampleRate * 0.25, ctx.sampleRate);
      const w = white.getChannelData(0);
      for (let i = 0; i < w.length; i++) w[i] = Math.random() * 2 - 1;
      this.white = white;
      // 도시 웅웅거림
      const hum = ctx.createBufferSource();
      hum.buffer = buf; hum.loop = true;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 380;
      this.humGain = ctx.createGain(); this.humGain.gain.value = 0.35;
      hum.connect(lp).connect(this.humGain).connect(this.master);
      hum.start();
      // 차 소리 (가까울수록 크게)
      const car = ctx.createBufferSource();
      car.buffer = buf; car.loop = true; car.playbackRate.value = 1.6;
      this.carFilter = ctx.createBiquadFilter(); this.carFilter.type = 'bandpass'; this.carFilter.frequency.value = 520; this.carFilter.Q.value = 0.7;
      this.carGain = ctx.createGain(); this.carGain.gain.value = 0;
      car.connect(this.carFilter).connect(this.carGain).connect(this.master);
      car.start();
    }
    this.ctx.resume();
    this.on = true;
    this.master.gain.setTargetAtTime(0.5, this.ctx.currentTime, 0.4);
    return true;
  }
  stop() {
    this.on = false;
    if (this.ctx) this.master.gain.setTargetAtTime(0, this.ctx.currentTime, 0.2);
  }
  toggle() { if (this.on) this.stop(); else this.start(); return this.on; }

  // 한 걸음 — surface: 발밑 높이(cm, 36 = 보도블록)
  step(run, surface = 0) {
    if (!this.on || !this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.white;
    src.playbackRate.value = 0.8 + Math.random() * 0.4;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = surface >= 34 ? 1500 + Math.random() * 400 : 900 + Math.random() * 300;
    bp.Q.value = 1.4;
    const g = ctx.createGain();
    const vol = (run ? 0.5 : 0.3) * (0.8 + Math.random() * 0.3);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.001, t + (run ? 0.09 : 0.12));
    src.connect(bp).connect(g).connect(this.master);
    src.start(t);
    src.stop(t + 0.2);
  }

  // 매 프레임 — 가장 가까운 차까지 거리(m) · 밤(0~1)
  update(carDist, night) {
    if (!this.on || !this.ctx) return;
    const t = this.ctx.currentTime;
    const k = Math.max(0, 1 - carDist / 40);
    this.carGain.gain.setTargetAtTime(k * k * 0.9, t, 0.15);
    this.carFilter.frequency.setTargetAtTime(380 + k * 500, t, 0.2);
    this.humGain.gain.setTargetAtTime(0.35 - night * 0.18, t, 1);
  }
}
