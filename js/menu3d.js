/* ────────────────────────────────────────────────────────────
   메뉴 3D 보기 — 매장 안 「메뉴」 탭에서 열림
   · 아래쪽 동그란 다이얼(조준경 링 모양)을 드래그 · 휠 · ← → 로 돌리면 메뉴가 바뀌고
   · 바뀔 때마다 위쪽 무대에 그 메뉴가 3D 로 톡 튀어나와 빙글빙글 돌아요 (무대도 드래그로 돌리기)
   · 모든 모형은 코드로 만든 도형 · 캔버스 텍스처 — 외부 파일 · 로고 없음
   · 별도의 작은 three.js 렌더러를 씀 (지도 장면과 따로)
   ──────────────────────────────────────────────────────────── */
import * as THREE from 'three';

/* ── 재료 · 텍스처 ─────────────────────────────────── */
function canvasTex(w, h, draw, srgb = true) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
let seed = 1;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const M = {
  ceramic: () => new THREE.MeshPhysicalMaterial({ color: '#f7f5f0', roughness: 0.18, clearcoat: 0.8, clearcoatRoughness: 0.1 }),
  // 유리 · 얼음은 「투과(transmission)」 대신 반투명으로 — 투과는 뒤 화면을 따로 찍어 두었다가 비춰서
  // 메뉴를 바꿀 때 이전 메뉴 그림이 유리 속에 남아 보이는 오류가 있었음
  glass: () => new THREE.MeshPhysicalMaterial({ color: '#ffffff', transparent: true, opacity: 0.1, roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0.05, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 1.4 }),
  ice: () => new THREE.MeshPhysicalMaterial({ color: '#eef8ff', transparent: true, opacity: 0.55, roughness: 0.12, clearcoat: 1, depthWrite: false }),
  liquid: (c, rough = 0.08) => new THREE.MeshPhysicalMaterial({ color: c, roughness: rough, clearcoat: 0.6, clearcoatRoughness: 0.05 }),
  matte: (c, rough = 0.8, map = null) => new THREE.MeshStandardMaterial({ color: c, roughness: rough, map }),
};
function mesh(g, m, x = 0, y = 0, z = 0) { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; return o; }
// 회전체 (컵 · 접시) — [반지름, 높이] 점들
const lathe = (pts, seg = 64) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
// 모서리가 둥근 얼음
function iceGeo(s) {
  const g = new THREE.BoxGeometry(s, s, s, 5, 5, 5);
  const p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = v.clone().normalize().multiplyScalar(s * 0.62);
    v.lerp(n, 0.28); p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}
// 커피 표면 (크레마 · 라떼 아트)
function cremaTex(art) {
  return canvasTex(512, 512, (g, w) => {
    const c = w / 2;
    const gr = g.createRadialGradient(c, c, 10, c, c, c);
    if (art) { gr.addColorStop(0, '#c58a52'); gr.addColorStop(0.85, '#9a5f30'); gr.addColorStop(1, '#6e3d1c'); }
    else { gr.addColorStop(0, '#7a4520'); gr.addColorStop(0.75, '#5a3016'); gr.addColorStop(1, '#3a1c0c'); }
    g.fillStyle = gr; g.fillRect(0, 0, w, w);
    seed = 7;
    for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${art ? '230,190,140' : '190,120,60'},${rnd() * 0.18})`; g.beginPath(); g.arc(rnd() * w, rnd() * w, 2 + rnd() * 9, 0, 6.28); g.fill(); }
    if (art) {
      // 하트 · 로제타 모양 우유 거품
      g.fillStyle = '#fbf3e6';
      g.beginPath(); g.ellipse(c, c + 40, 120, 110, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#c58a52';
      for (let k = 0; k < 6; k++) { g.beginPath(); g.ellipse(c, c + 120 - k * 34, 108 - k * 14, 14, 0, 0, Math.PI * 2); g.fill(); }
      g.fillStyle = '#fbf3e6';
      for (let k = 0; k < 6; k++) { g.beginPath(); g.ellipse(c, c + 104 - k * 34, 100 - k * 14, 11, 0, 0, Math.PI * 2); g.fill(); }
      g.strokeStyle = '#c58a52'; g.lineWidth = 6; g.beginPath(); g.moveTo(c, c - 120); g.lineTo(c, c + 160); g.stroke();
    }
  });
}
function citrusTex() {
  return canvasTex(256, 256, (g, w) => {
    const c = w / 2;
    g.fillStyle = '#f2c230'; g.beginPath(); g.arc(c, c, c - 2, 0, 6.28); g.fill();
    g.fillStyle = '#fff3c4'; g.beginPath(); g.arc(c, c, c - 14, 0, 6.28); g.fill();
    for (let i = 0; i < 10; i++) {
      const a0 = (i / 10) * 6.28 + 0.05, a1 = ((i + 1) / 10) * 6.28 - 0.05;
      g.fillStyle = i % 2 ? '#ffd84a' : '#ffcf2e';
      g.beginPath(); g.moveTo(c, c); g.arc(c, c, c - 20, a0, a1); g.closePath(); g.fill();
    }
    g.fillStyle = '#fff6d6'; g.beginPath(); g.arc(c, c, 10, 0, 6.28); g.fill();
  });
}
function cocoaTex() {
  return canvasTex(256, 256, (g, w) => {
    g.fillStyle = '#5b3a24'; g.fillRect(0, 0, w, w);
    seed = 3;
    for (let i = 0; i < 5000; i++) { g.fillStyle = `rgba(${rnd() < 0.5 ? '40,22,12' : '120,80,50'},${rnd() * 0.5})`; g.fillRect(rnd() * w, rnd() * w, 2, 2); }
  });
}
function breadTex() {
  return canvasTex(256, 256, (g, w) => {
    g.fillStyle = '#e9c88f'; g.fillRect(0, 0, w, w);
    seed = 11;
    for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${rnd() < 0.5 ? '160,110,50' : '255,240,210'},${rnd() * 0.35})`; g.beginPath(); g.arc(rnd() * w, rnd() * w, 1 + rnd() * 3, 0, 6.28); g.fill(); }
  });
}
const crustTex = () => canvasTex(128, 128, (g, w) => { const gr = g.createLinearGradient(0, 0, 0, w); gr.addColorStop(0, '#9a5a22'); gr.addColorStop(1, '#c78a45'); g.fillStyle = gr; g.fillRect(0, 0, w, w); });

/* ── 모형들 (크기: 1 = 약 10cm) ───────────────────── */
function mug(coffeeTex) {
  const g = new THREE.Group();
  const cer = M.ceramic();
  g.add(mesh(lathe([[0, 0], [0.62, 0], [0.66, 0.03], [0.68, 0.08], [0.72, 1.0], [0.74, 1.04], [0.7, 1.05], [0.66, 1.0], [0.63, 0.12], [0, 0.12]]), cer));
  const h = mesh(new THREE.TorusGeometry(0.26, 0.06, 16, 32, Math.PI * 1.25), cer, 0.74, 0.58, 0); h.rotation.z = -Math.PI * 0.625; g.add(h);
  const top = mesh(new THREE.CircleGeometry(0.67, 48), M.liquid('#ffffff', 0.25), 0, 0.92, 0); top.rotation.x = -Math.PI / 2; top.material.map = coffeeTex; g.add(top);
  const saucer = mesh(lathe([[0, 0], [1.05, 0.02], [1.18, 0.1], [1.2, 0.13], [1.0, 0.07], [0.5, 0.05], [0, 0.05]]), cer, 0, -0.07, 0); g.add(saucer);
  const spoon = mesh(new THREE.BoxGeometry(0.06, 0.02, 0.9), new THREE.MeshStandardMaterial({ color: '#c9ccd0', metalness: 1, roughness: 0.2 }), 0.55, 0.0, 0.62); spoon.rotation.y = 0.6; g.add(spoon);
  return g;
}
function iceCup({ layers, foam = null, ice = 6, straw = '#2b8a57' }) {
  const g = new THREE.Group();
  const cupPts = [[0, 0], [0.5, 0], [0.52, 0.02], [0.66, 1.7], [0.68, 1.72], [0.665, 1.72], [0.645, 1.7], [0.505, 0.04], [0, 0.04]];
  const cup = mesh(lathe(cupPts), M.glass()); cup.castShadow = false; g.add(cup);
  // 음료 층 (아래부터)
  let y = 0.05;
  for (const [h, c] of layers) {
    const r0 = 0.5 + (y / 1.7) * 0.15, r1 = 0.5 + ((y + h) / 1.7) * 0.15;
    g.add(mesh(new THREE.CylinderGeometry(r1 - 0.025, r0 - 0.025, h, 48), M.liquid(c), 0, y + h / 2, 0));
    y += h;
  }
  if (foam) {
    const r = 0.5 + (y / 1.7) * 0.15 - 0.02;
    g.add(mesh(new THREE.CylinderGeometry(r + 0.01, r, foam[0], 48), M.matte(foam[1], 0.95), 0, y + foam[0] / 2, 0));
    const cap = mesh(new THREE.SphereGeometry(r, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2), M.matte(foam[1], 0.95), 0, y + foam[0], 0); cap.scale.y = 0.12; g.add(cap);
    y += foam[0];
  }
  seed = 5;
  const ig = iceGeo(0.3), im = M.ice();
  for (let i = 0; i < ice; i++) {
    const a = rnd() * 6.28, r = 0.15 + rnd() * 0.22;
    const c = mesh(ig, im, Math.cos(a) * r, y - 0.12 - (i % 3) * 0.26, Math.sin(a) * r);
    c.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3); c.castShadow = false; g.add(c);
  }
  if (straw) { const s = mesh(new THREE.CylinderGeometry(0.045, 0.045, 2.2, 16), M.matte(straw, 0.4), 0.18, 1.35, 0.05); s.rotation.z = -0.16; g.add(s); }
  return g;
}
function teaCup() {
  const g = new THREE.Group();
  const cup = mesh(lathe([[0, 0], [0.42, 0], [0.44, 0.03], [0.82, 0.72], [0.84, 0.75], [0.82, 0.75], [0.8, 0.72], [0.42, 0.06], [0, 0.06]]), M.glass()); cup.castShadow = false; g.add(cup);
  g.add(mesh(new THREE.CylinderGeometry(0.73, 0.43, 0.56, 48), new THREE.MeshPhysicalMaterial({ color: '#e7a92a', roughness: 0.05, clearcoat: 0.8, transparent: true, opacity: 0.88 }), 0, 0.34, 0));
  const ct = citrusTex();
  seed = 9;
  for (let i = 0; i < 3; i++) {
    const s = mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.03, 32), [M.matte('#f2c230', 0.5), new THREE.MeshStandardMaterial({ map: ct, roughness: 0.4 }), new THREE.MeshStandardMaterial({ map: ct, roughness: 0.4 })], -0.25 + i * 0.25, 0.63, (i - 1) * 0.18);
    s.rotation.set(0.1 * i, 0, 0.15 - i * 0.1); g.add(s);
  }
  const leafShape = new THREE.Shape(); leafShape.moveTo(0, 0); leafShape.quadraticCurveTo(0.12, 0.12, 0, 0.32); leafShape.quadraticCurveTo(-0.12, 0.12, 0, 0);
  const lg = new THREE.ShapeGeometry(leafShape, 8);
  for (let i = 0; i < 4; i++) { const l = mesh(lg, new THREE.MeshStandardMaterial({ color: '#3f9d4a', roughness: 0.5, side: THREE.DoubleSide }), 0.3 - i * 0.08, 0.66, -0.2 + i * 0.05); l.rotation.set(-Math.PI / 2 + 0.3, 0, i * 1.3); g.add(l); }
  const handle = mesh(new THREE.TorusGeometry(0.2, 0.04, 12, 24, Math.PI * 1.2), M.glass(), 0.82, 0.45, 0); handle.rotation.z = -Math.PI * 0.6; g.add(handle);
  g.add(mesh(lathe([[0, 0], [1.0, 0.02], [1.12, 0.09], [1.14, 0.12], [0.95, 0.07], [0, 0.05]]), M.ceramic(), 0, -0.06, 0));
  return g;
}
function tiramisu() {
  const g = new THREE.Group();
  g.add(mesh(lathe([[0, 0], [1.25, 0.02], [1.38, 0.12], [1.4, 0.15], [1.15, 0.08], [0, 0.06]]), M.ceramic(), 0, 0, 0));
  const slice = new THREE.Group(); slice.position.y = 0.08; slice.rotation.y = 0.5; g.add(slice);
  const sponge = M.matte('#d9ae6c', 0.9), cream = M.matte('#f6eedc', 0.7);
  const L = [[0.18, sponge], [0.17, cream], [0.18, sponge], [0.2, cream]];
  let y = 0;
  for (const [h, m] of L) { slice.add(mesh(new THREE.BoxGeometry(1.2, h, 0.8), m, 0, y + h / 2, 0)); y += h; }
  const cocoa = mesh(new THREE.BoxGeometry(1.2, 0.04, 0.8), M.matte('#ffffff', 1, cocoaTex()), 0, y + 0.02, 0); slice.add(cocoa);
  // 레이디핑거 두 개
  const lf = new THREE.CapsuleGeometry(0.11, 0.6, 6, 16);
  for (let i = 0; i < 2; i++) { const f = mesh(lf, M.matte('#e2bd7f', 0.95), 0.45 + i * 0.25, 0.18, 0.75 - i * 0.12); f.rotation.set(Math.PI / 2, 0, 0.9 + i * 0.15); f.scale.set(1, 1, 0.75); g.add(f); }
  // 장식 (코코아 가루 위 초콜릿 조각)
  const choc = mesh(new THREE.BoxGeometry(0.28, 0.03, 0.2), M.matte('#3a2214', 0.4), -0.1, y + 0.06, 0.05); choc.rotation.set(0.3, 0.4, 0.2); slice.add(choc);
  return g;
}
function sandwich() {
  const g = new THREE.Group();
  const paper = mesh(new THREE.BoxGeometry(2.4, 0.02, 2.0), M.matte('#d9c3a0', 1), 0, 0.01, 0); g.add(paper);
  const tri = new THREE.Shape(); tri.moveTo(-0.85, -0.6); tri.lineTo(0.85, -0.6); tri.lineTo(-0.85, 0.75); tri.closePath();
  const half = (dx, dz, ry, lean) => {
    const s = new THREE.Group(); s.position.set(dx, 0.02, dz); s.rotation.y = ry; g.add(s);
    const ex = (d, m, y, sc = 1) => { const geo = new THREE.ExtrudeGeometry(tri, { depth: d, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.03, bevelSegments: 2 }); const o = mesh(geo, m, 0, y, 0); o.rotation.x = -Math.PI / 2; o.scale.set(sc, sc, 1); s.add(o); return o; };
    const bread = [new THREE.MeshStandardMaterial({ map: breadTex(), roughness: 0.9 }), new THREE.MeshStandardMaterial({ map: crustTex(), roughness: 0.85 })];
    ex(0.16, bread, 0);
    const lettuce = ex(0.05, M.matte('#6fbf4a', 0.6), 0.18, 1.06);
    ex(0.12, M.matte('#e8d2b0', 0.85), 0.24, 0.98);     // 닭가슴살
    ex(0.05, M.matte('#b5482e', 0.6), 0.37, 1.0);       // 베이컨
    ex(0.03, M.matte('#f4c542', 0.5), 0.43, 1.03);      // 치즈
    ex(0.16, bread, 0.47);
    lettuce.position.x = 0.02;
    s.rotation.z = lean;
  };
  half(-0.2, 0.15, 0.2, 0);
  half(0.55, -0.25, 2.6, 0.0);
  return g;
}
const MODELS = {
  americano: () => mug(cremaTex(false)),
  latte: () => mug(cremaTex(true)),
  aerocano: () => iceCup({ layers: [[1.0, '#3b1d0c']], foam: [0.28, '#c9a27a'], ice: 6 }),
  coldbrew: () => iceCup({ layers: [[1.35, '#2a1206']], ice: 8, straw: '#1d1d1f' }),
  matcha: () => iceCup({ layers: [[0.6, '#f4f1e8'], [0.12, '#b9d48f'], [0.6, '#5f9a37']], ice: 6, straw: '#2b8a57' }),
  yuja: () => teaCup(),
  tiramisu: () => tiramisu(),
  sandwich: () => sandwich(),
};

/* ── 보기 창 ────────────────────────────────────────── */
let V = null;
// opts.order: { can() → true/false (앉아 있는지), go(item, model) } — 앉아서 주문하면 내 테이블 위에 놓임
export function openMenu3D(items, start = 0, opts = {}) {
  if (!V) V = new Viewer();
  V.order = opts.order || null;
  V.open(items, start);
}
// 테이블 위에 올릴 실제 크기 모형 (지도 장면용 — 비싼 투과 재질은 반투명으로 바꿈)
export function makeMenuModel(key, size = 0.17) {
  const o = (MODELS[key] || MODELS.americano)();
  o.traverse((m) => {
    if (!m.isMesh) return;
    m.castShadow = true; m.receiveShadow = false;
    const mt = m.material;
    if (mt && mt.transparent && mt.opacity < 0.6) {
      m.material = new THREE.MeshStandardMaterial({ color: mt.color, roughness: 0.1, transparent: true, opacity: Math.max(0.18, mt.opacity), depthWrite: false, side: mt.side });
    }
  });
  const b = new THREE.Box3().setFromObject(o), sz = b.getSize(new THREE.Vector3());
  const k = size / Math.max(sz.x, sz.y, sz.z, 0.001);
  const g = new THREE.Group();
  o.scale.setScalar(k);
  o.position.set(-(b.min.x + b.max.x) / 2 * k, -b.min.y * k, -(b.min.z + b.max.z) / 2 * k);
  g.add(o);
  return g;
}
export function closeMenu3D() { V?.close(); }
export const menu3DOpen = () => !!V?.on;

class Viewer {
  constructor() {
    const el = document.createElement('div');
    el.className = 'm3d'; el.hidden = true;
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', '메뉴 3D 보기');
    el.innerHTML = `
      <button type="button" class="m3dClose" aria-label="닫기">✕</button>
      <div class="m3dStage"><canvas></canvas><div class="m3dSpot"></div></div>
      <div class="m3dInfo" aria-live="polite"><small></small><h3></h3><b></b><p></p></div>
      <button type="button" class="m3dOrder" hidden>🛎️ 주문하기 — 내 자리 테이블로</button>
      <div class="m3dDialWrap">
        <div class="m3dMark" aria-hidden="true"></div>
        <div class="m3dDial" tabindex="0" aria-label="메뉴 다이얼 — 드래그하거나 좌우 방향키로 돌리기"><div class="m3dTicks"></div><div class="m3dCross"></div></div>
      </div>
      <div class="m3dHint">⟲ 동그라미를 드래그해서 돌리기 · 휠 · ← → · 무대도 드래그로 돌려 보기 · Esc 닫기</div>`;
    document.body.appendChild(el);
    this.el = el;
    this.dial = el.querySelector('.m3dDial');
    this.canvas = el.querySelector('canvas');
    el.querySelector('.m3dClose').addEventListener('click', () => this.close());
    this.orderBtn = el.querySelector('.m3dOrder');
    this.orderBtn.addEventListener('click', () => {
      if (!this.order || !this.order.can()) return;
      const it = this.items[this.cur];
      this.close();
      this.order.go(it, makeMenuModel(it.model || 'americano'));
    });
    el.addEventListener('pointerdown', (e) => { if (e.target === el) this.close(); });

    // 3D 무대
    const r = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true });
    r.setPixelRatio(Math.min(2, devicePixelRatio));
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    this.r = r;
    const sc = new THREE.Scene(); this.scene = sc;
    this.cam = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
    this.cam.position.set(0, 3.2, 7.6); this.cam.lookAt(0, 0.75, 0);
    // 작은 스튜디오 반사 (밝은 판 몇 개)
    const env = new THREE.Scene();
    env.add(new THREE.Mesh(new THREE.BoxGeometry(30, 30, 30), new THREE.MeshBasicMaterial({ color: '#3a3430', side: THREE.BackSide })));
    for (const [x, y, z, w, h, c] of [[0, 12, 0, 14, 14, '#fff4e6'], [-12, 4, 4, 6, 10, '#ffe2c0'], [12, 3, -4, 6, 8, '#d8e8ff'], [0, 4, 14, 10, 6, '#ffffff']]) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide }));
      p.position.set(x, y, z); p.lookAt(0, 0, 0); env.add(p);
    }
    const pm = new THREE.PMREMGenerator(r);
    sc.environment = pm.fromScene(env, 0.03).texture;
    sc.add(new THREE.HemisphereLight('#fff3e2', '#3b2c22', 0.6));
    const key = new THREE.DirectionalLight('#fff1dc', 2.4); key.position.set(3, 6, 4); key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024); Object.assign(key.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 1, far: 20 }); key.shadow.radius = 6;
    sc.add(key);
    const rim = new THREE.DirectionalLight('#cfe0ff', 1.2); rim.position.set(-4, 3, -5); sc.add(rim);
    // 원형 받침대 + 그림자 받는 바닥
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 2.0, 0.16, 64), new THREE.MeshStandardMaterial({ color: '#2d2621', roughness: 0.35, metalness: 0.1 }));
    plinth.position.y = -0.08; plinth.receiveShadow = true; sc.add(plinth);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.95, 0.02, 8, 96), new THREE.MeshBasicMaterial({ color: '#d6a45c' }));
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.0; sc.add(ring);
    this.turn = new THREE.Group(); sc.add(this.turn);
    this.cache = new Map();

    // 무대 드래그로 돌리기
    let drag = null;
    this.canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, v: 0 }; this.canvas.setPointerCapture(e.pointerId); });
    this.canvas.addEventListener('pointermove', (e) => { if (!drag) return; const dx = e.clientX - drag.x; drag.x = e.clientX; this.spinV = dx * 0.012; this.turn.rotation.y += dx * 0.012; });
    this.canvas.addEventListener('pointerup', () => { drag = null; });
    this.spinV = 0;

    // 다이얼: 원 둘레 각도로 돌리기
    this.angle = 0;
    let dd = null;
    const center = () => { const b = this.dial.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; };
    const ang = (e) => { const [cx, cy] = center(); return Math.atan2(e.clientX - cx, cy - e.clientY); };
    this.dial.addEventListener('pointerdown', (e) => {
      const item = e.target.closest('[data-i]');
      dd = { a: ang(e), moved: 0, item };
      this.dial.setPointerCapture(e.pointerId);
      this.dial.classList.add('drag');
    });
    this.dial.addEventListener('pointermove', (e) => {
      if (!dd) return;
      let d = ang(e) - dd.a;
      if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2;
      dd.a += d; dd.moved += Math.abs(d);
      this.setAngle(this.angle + d, false);
    });
    this.dial.addEventListener('pointerup', () => {
      if (!dd) return;
      this.dial.classList.remove('drag');
      if (dd.moved < 0.04 && dd.item) this.go(+dd.item.dataset.i);
      else this.snap();
      dd = null;
    });
    this.dial.addEventListener('wheel', (e) => { e.preventDefault(); this.step(e.deltaY > 0 || e.deltaX > 0 ? 1 : -1); }, { passive: false });
    // 키: 열려 있는 동안 지도 · 걷기 키보다 먼저
    this.onKey = (e) => {
      if (!this.on) return;
      // 한글 자판 상태에서도 A · D 가 되게 키보드 자리(KeyA · KeyD)로 읽음
      const k = /^[ㄱ-ㆎ]$/.test(e.key) && /^Key[A-Z]$/.test(e.code ?? '') ? e.code.slice(3).toLowerCase() : e.key;
      if (k === 'ArrowRight' || k === 'ArrowDown' || k === 'd' || k === 'D') { this.step(1); }
      else if (k === 'ArrowLeft' || k === 'ArrowUp' || k === 'a' || k === 'A') { this.step(-1); }
      else if (k === 'Escape') { this.close(); }
      else if (k === 'Enter' && !this.orderBtn.hidden && !this.orderBtn.disabled) { this.orderBtn.click(); }
      else if (k === 'Tab') return;
      e.preventDefault(); e.stopImmediatePropagation();
    };
    window.addEventListener('keydown', this.onKey, true);
    window.addEventListener('keyup', (e) => { if (this.on) e.stopImmediatePropagation(); }, true);
    this.loop = this.loop.bind(this);
  }

  open(items, start) {
    this.items = items;
    this.n = items.length;
    this.stepA = (Math.PI * 2) / this.n;
    // 다이얼 둘레에 메뉴 아이콘
    this.dial.querySelectorAll('[data-i]').forEach((x) => x.remove());
    items.forEach((it, i) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'm3dItem'; b.dataset.i = i;
      b.style.setProperty('--a', `${i * this.stepA}rad`);
      b.innerHTML = `<span>${it.icon || '☕'}</span><em>${it.name}</em>`;
      b.setAttribute('aria-label', it.name);
      this.dial.appendChild(b);
    });
    // 전에 열었을 때 남은 모형 정리
    for (const c of [...this.turn.children]) { c.visible = false; this.turn.remove(c); }
    this.obj = null; this.out = null;
    const can = !!this.order?.can();
    this.orderBtn.hidden = !this.order;
    this.orderBtn.disabled = !can;
    this.orderBtn.textContent = can ? '🛎️ 주문하기 — 내 자리 테이블로 (Enter)' : '🪑 의자에 앉으면 주문할 수 있어요';
    this.el.hidden = false;
    this.on = true;
    this.cur = -1;
    this.setAngle(-start * this.stepA, true);
    this.dial.focus({ preventScroll: true });
    this.resize();
    this.last = performance.now();
    if (!this.raf) this.raf = requestAnimationFrame(this.loop);
    this.ro = this.ro || new ResizeObserver(() => this.resize());
    this.ro.observe(this.canvas.parentElement);
  }
  close() {
    this.on = false;
    this.el.hidden = true;
    cancelAnimationFrame(this.raf); this.raf = 0;
  }
  resize() {
    const p = this.canvas.parentElement;
    const w = p.clientWidth, h = p.clientHeight;
    if (!w || !h) return;
    this.r.setSize(w, h, false);
    this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
  }
  // 다이얼 각도 → 선택된 메뉴
  setAngle(a, instant) {
    this.angle = a;
    this.dial.classList.toggle('instant', !!instant);
    this.dial.style.setProperty('--rot', `${a}rad`);
    const i = ((Math.round(-a / this.stepA) % this.n) + this.n) % this.n;
    if (i !== this.cur) this.show(i);
  }
  snap() { this.setAngle(Math.round(this.angle / this.stepA) * this.stepA, false); }
  step(d) { this.setAngle(Math.round(this.angle / this.stepA) * this.stepA - d * this.stepA, false); }
  go(i) {
    // 가장 짧은 방향으로 돌아가기
    let d = (i - this.cur) % this.n;
    if (d > this.n / 2) d -= this.n; if (d < -this.n / 2) d += this.n;
    this.step(d);
  }
  show(i) {
    const prev = this.cur;
    this.cur = i;
    const it = this.items[i];
    const info = this.el.querySelector('.m3dInfo');
    info.querySelector('small').textContent = it.section || '';
    info.querySelector('h3').textContent = it.name;
    info.querySelector('b').textContent = it.price == null ? '가격은 매장 · 앱에서 확인' : `${it.price.toLocaleString('ko-KR')}원 (톨 · 참고 가격)`;
    info.querySelector('p').textContent = it.desc || '';
    info.classList.remove('pop'); void info.offsetWidth; info.classList.add('pop');
    this.dial.querySelectorAll('[data-i]').forEach((b) => b.classList.toggle('on', +b.dataset.i === i));
    // 3D 모형 바꾸기 — 이전 것은 작아지며 사라지고, 새 것은 톡 튀어나옴
    const key = it.model || 'americano';
    if (!this.cache.has(key)) this.cache.set(key, (MODELS[key] || MODELS.americano)());
    const obj = this.cache.get(key);
    if (this.out === obj) { this.out = null; }
    // 빨리 돌려도 모형이 겹치지 않게: 사라지던 것은 바로 치움
    if (this.out && this.out !== obj) { this.out.visible = false; this.turn.remove(this.out); this.out = null; }
    if (this.obj && this.obj !== obj) { this.out = this.obj; this.outT = 0; }
    for (const c of [...this.turn.children]) if (c !== obj && c !== this.out) { c.visible = false; this.turn.remove(c); }
    this.obj = obj;
    obj.userData.t0 = performance.now();
    obj.scale.setScalar(0.001);
    if (!obj.parent) this.turn.add(obj);
    obj.visible = true;
    this.turn.rotation.y = prev < 0 ? -0.5 : this.turn.rotation.y;
    this.spinV = (prev < 0 ? 0 : (i > prev ? 1 : -1)) * 0.12;
  }
  loop(now) {
    this.raf = requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, (now - this.last) / 1000); this.last = now;
    // 빙글빙글 + 손으로 돌린 관성
    this.spinV *= Math.pow(0.04, dt);
    this.turn.rotation.y += 0.45 * dt + this.spinV;
    if (this.obj) {
      this.obj.visible = true;
      const u = this.obj.userData;
      // 시간 기준 (느린 컴퓨터에서도 0.45초 안에 다 나옴)
      const t = Math.min(1, (now - u.t0) / 450), s = 1.70158;
      const e = 1 + (s + 1) * Math.pow(t - 1, 3) + s * Math.pow(t - 1, 2);   // 톡 튀어나오기 (easeOutBack)
      this.obj.scale.setScalar(Math.max(0.001, e));
      this.obj.position.y = (1 - t) * 0.6;
    }
    if (this.out) {
      this.outT += Math.max(dt, 0.05) * 4;
      const k = Math.max(0.001, 1 - this.outT);
      this.out.scale.setScalar(k);
      if (this.outT >= 1) { this.out.visible = false; this.turn.remove(this.out); this.out = null; }
    }
    this.r.render(this.scene, this.cam);
  }
}
