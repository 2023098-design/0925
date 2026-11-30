/* ────────────────────────────────────────────────────────────
   하늘 · 해 위치 · 밤낮 — 성신여대(북위 37.59°, 동경 127.02°)의 실제 태양 고도로 하늘을 그립니다.
   · 기본은 ‘지금’(실시간), 아침 · 낮 · 노을 · 밤으로 바꿀 수 있어요
   · three.js Sky(대기 산란) → PMREM 환경맵 → 유리창·차 반사
   ──────────────────────────────────────────────────────────── */
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';

import { sunPosition, TIME_PRESETS } from './sun.js';

export { sunPosition, TIME_PRESETS };
const RAD = Math.PI / 180;

export class SkySystem {
  constructor(renderer, scene) {
    this.renderer = renderer;
    this.scene = scene;
    this.sky = new Sky();
    this.sky.scale.setScalar(4400);
    const u = this.sky.material.uniforms;
    u.turbidity.value = 4.5;
    u.rayleigh.value = 1.6;
    u.mieCoefficient.value = 0.004;
    u.mieDirectionalG.value = 0.82;
    // 톤매핑 뒤에 하늘이 하얗게 날아가지 않도록 밝기를 낮춤
    u.uGain = { value: 0.55 };
    const sm = this.sky.material;
    sm.fragmentShader = sm.fragmentShader.replace('void main() {', 'uniform float uGain;\nvoid main() {').replace('gl_FragColor = vec4( retColor, 1.0 );', 'gl_FragColor = vec4( retColor * uGain, 1.0 );');
    this.skyScene = new THREE.Scene();
    this.skyScene.add(this.sky);
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.sunDir = new THREE.Vector3(0.4, 0.8, 0.3).normalize();
    this.night = 0;
    this.preset = 'live';
    this.lastEnvAlt = -999;
    this.stars = this.makeStars();
    this.active = false;
  }

  makeStars() {
    const n = 900;
    const g = new THREE.BufferGeometry();
    const a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const th = Math.random() * Math.PI * 2, ph = Math.acos(Math.random() * 0.9 + 0.1);
      a[i * 3] = Math.sin(ph) * Math.cos(th) * 2000; a[i * 3 + 1] = Math.cos(ph) * 2000; a[i * 3 + 2] = Math.sin(ph) * Math.sin(th) * 2000;
    }
    g.setAttribute('position', new THREE.BufferAttribute(a, 3));
    const s = new THREE.Points(g, new THREE.PointsMaterial({ color: '#ffffff', size: 2, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false }));
    s.renderOrder = -1;
    return s;
  }

  dateFor(preset) {
    const p = TIME_PRESETS.find((x) => x.key === preset);
    const d = new Date();
    if (p && p.h !== undefined) {
      // 서울 시각 기준으로 맞춤
      const offset = 9 * 60 + d.getTimezoneOffset();
      d.setHours(Math.floor(p.h), Math.round((p.h % 1) * 60) - offset, 0, 0);
      // 아침 · 노을은 계절마다 해 뜨고 지는 시각이 달라서, 오늘의 해 높이로 시각을 찾음
      //   아침: 해가 18° 까지 올라온 때 · 노을: 해가 7° 로 내려온 때
      const target = preset === 'morning' ? 18 : preset === 'sunset' ? 7 : null;
      if (target !== null) {
        const t0 = new Date(d); t0.setHours(preset === 'morning' ? 5 : 12, -offset, 0, 0);
        for (let m = 0; m < 10 * 60; m += 5) {
          const t = new Date(t0.getTime() + m * 60000);
          const a = sunPosition(t).alt;
          if (preset === 'morning' ? a >= target : a <= target) return t;
        }
      }
    }
    return d;
  }

  // 반환: { sunDir, night(0~1), warm(0~1 노을) }
  update(force = false) {
    const { alt, az } = sunPosition(this.dateFor(this.preset));
    const a = Math.max(alt, -12) * RAD;
    const zr = az * RAD;
    // three.js: 북 = -Z, 동 = +X
    this.sunDir.set(Math.sin(zr) * Math.cos(a), Math.sin(a), -Math.cos(zr) * Math.cos(a)).normalize();
    this.sky.material.uniforms.sunPosition.value.copy(this.sunDir);
    this.alt = alt;
    this.night = THREE.MathUtils.smoothstep(-alt, -2, 8);
    this.warm = alt > -4 ? Math.max(0, 1 - Math.abs(alt - 4) / 12) : 0;
    this.stars.material.opacity = this.night * 0.9;
    if (this.active && (force || Math.abs(alt - this.lastEnvAlt) > 0.8)) {
      this.lastEnvAlt = alt;
      this.env?.dispose();
      // 하늘 메시는 본 장면에 붙어 있으므로 잠깐 옮겨서 환경맵을 굽습니다
      const parent = this.sky.parent, pos = this.sky.position.clone();
      this.skyScene.add(this.sky);
      this.sky.position.set(0, 0, 0);
      this.env = this.pmrem.fromScene(this.skyScene, 0.02).texture;
      if (parent && parent !== this.skyScene) parent.add(this.sky);
      this.sky.position.copy(pos);
      this.scene.environment = this.env;
    }
    return { sunDir: this.sunDir, night: this.night, warm: this.warm, alt };
  }

  setActive(on) {
    this.active = on;
    if (on) {
      this.scene.add(this.sky, this.stars);
      this.update(true);
    } else {
      this.scene.remove(this.sky, this.stars);
      this.scene.environment = null;
    }
  }

  // 지평선 색 (안개용)
  horizonColor(out = new THREE.Color()) {
    const day = new THREE.Color('#c9dcec'), dusk = new THREE.Color('#e9b48e'), night = new THREE.Color('#141a30');
    out.copy(day).lerp(dusk, this.warm * 0.85).lerp(night, this.night);
    return out;
  }
}
