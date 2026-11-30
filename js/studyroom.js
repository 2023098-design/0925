/* ────────────────────────────────────────────────────────────
   스터디위드미 라운지 (id 2) 실내 — 사용자가 보내 준 사진 3장을 참고한 3층 스터디 라운지
   · 오른쪽 벽: 큰 창 + 나무 블라인드 · 창가 긴 흰 바 테이블 · 흰 쉘 의자 · 콘센트
   · 가운데: 흰 긴 테이블 3개 · 자작나무 등판 + 초록 · 회색 방석 의자 · 흰 LED 스탠드
   · 흰 노출 천장 · 보 · 레일 조명 · 천장형 에어컨 · 종이 등(펜던트) · 베이지 벽 · 짙은 회색 카펫
   · 안쪽 벽: 가운데 창 · 액자 그림
   · 창밖 풍경은 들어올 때마다 실제 3D 지도를 이 건물 3층 높이에서 찍어서 보여 줌 (지금 테마 그대로)
   · 해가 있으면 창으로 햇빛이 들어와 바닥에 블라인드 줄무늬 그림자가 생김
   방은 지도 밖 (3000, 0, 200) 에 있음. 로컬 좌표: 입구 벽 z = 0, 안쪽 +z, 들어가서 볼 때 창은 오른쪽(-x)
   ──────────────────────────────────────────────────────────── */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Interior, registerRoom } from './interior.js';

const ORIGIN = new THREE.Vector3(3000, 0, 200);
const W = 6, D = 10, H = 3.05;        // 반폭 · 깊이 · 천장
const DOOR_X = 4.6, DOOR = 0.6;       // 입구 (들어가서 볼 때 왼쪽 앞)
const WIN = { z0: 0.8, z1: 9.4, y0: 0.95, y1: 2.6 };      // 오른쪽 창
const BWIN = { x0: -1.6, x1: 1.0, y0: 1.0, y1: 2.35 };    // 안쪽 벽 창

function canvasTex(w, h, draw, srgb = true) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
const carpetTex = () => canvasTex(512, 512, (g, w, h) => {
  const r = rng(3);
  g.fillStyle = '#3d4045'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 26000; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '20,22,26' : '120,124,130'},${r() * 0.35})`; g.fillRect(r() * w, r() * h, 1.5, 1.5); }
  // 50cm 카펫 타일 (텍스처 한 장 = 2m)
  g.strokeStyle = 'rgba(15,16,18,.35)'; g.lineWidth = 2;
  for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * w / 4, 0); g.lineTo(i * w / 4, h); g.stroke(); g.beginPath(); g.moveTo(0, i * h / 4); g.lineTo(w, i * h / 4); g.stroke(); }
});
const wallTex = (base) => canvasTex(512, 512, (g, w, h) => {
  const r = rng(8);
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 6000; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '120,100,80' : '255,250,240'},${r() * 0.06})`; g.fillRect(r() * w, r() * h, 2, 2); }
});
const woodTex = (base = [176, 132, 86]) => canvasTex(512, 128, (g, w, h) => {
  const r = rng(12);
  g.fillStyle = `rgb(${base})`; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 40; i++) { g.strokeStyle = `rgba(${r() < 0.5 ? '90,60,30' : '230,200,160'},${0.08 + r() * 0.1})`; g.lineWidth = 1 + r() * 2; g.beginPath(); const y = r() * h; g.moveTo(0, y); for (let x = 0; x <= w; x += 32) g.lineTo(x, y + Math.sin(x * 0.02 + i) * 3); g.stroke(); }
});
const lanternTex = () => canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#fbf6ec'; g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 9) { g.fillStyle = 'rgba(200,185,160,.45)'; g.fillRect(0, y, w, 2); }
});
const paintingTex = () => canvasTex(512, 380, (g, w, h) => {
  // 어두운 숲 · 물 풍경 (일반적인 그림)
  const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#2c3a3c'); gr.addColorStop(0.6, '#1f2a2a'); gr.addColorStop(1, '#5b6f73');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
  const r = rng(21);
  for (let i = 0; i < 220; i++) { g.fillStyle = `rgba(${20 + r() * 40},${50 + r() * 50},${40 + r() * 40},${0.5 + r() * 0.4})`; g.beginPath(); g.arc(r() * w, h * (0.15 + r() * 0.5), 8 + r() * 30, 0, 6.28); g.fill(); }
  g.fillStyle = 'rgba(200,220,225,.25)'; g.fillRect(0, h * 0.72, w, 3);
  g.strokeStyle = '#f2efe8'; g.lineWidth = 18; g.strokeRect(0, 0, w, h);
});

class StudyRoom extends Interior {
  constructor(map) {
    super(map, { origin: ORIGIN, W, D, H, DOOR, doorX: DOOR_X, mirror: false });
    this.spawnYaw = 0;
  }
  get name() { return '스터디위드미 라운지'; }

  build() {
    const G = this.group;
    const r = rng(7);
    const mat = (o) => new THREE.MeshStandardMaterial({ roughness: 0.8, ...o });
    const add = (geo, m, x, y, z, { cast = true, recv = true, rx = 0, ry = 0 } = {}) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, 0); o.castShadow = cast; o.receiveShadow = recv; G.add(o); return o; };
    const box = (w, h, d, m, x, y, z, o) => add(new THREE.BoxGeometry(w, h, d), m, x, y, z, o);

    /* 바닥 · 천장 · 벽 (햇빛이 창으로만 들어오도록 벽 · 천장이 그림자를 드리움) */
    const carpet = mat({ map: carpetTex(), roughness: 0.98 }); carpet.map.repeat.set(W, D / 2);
    add(new THREE.PlaneGeometry(W * 2, D), carpet, 0, 0, D / 2, { rx: -Math.PI / 2, cast: false });
    const ceilM = mat({ color: '#eeece6', roughness: 0.9 });
    box(W * 2 + 0.4, 0.12, D + 0.4, ceilM, 0, H + 0.06, D / 2);
    for (let x = -W + 2; x < W; x += 3.4) box(0.3, 0.38, D, ceilM, x, H - 0.19, D / 2);        // 보
    box(W * 2, 0.4, 0.35, ceilM, 0, H - 0.2, D - 0.18);
    const beige = mat({ map: wallTex('#d8c4a3'), roughness: 0.92 }); beige.map.repeat.set(3, 1);
    const whiteWall = mat({ map: wallTex('#ebe8e1'), roughness: 0.92 });
    // 왼쪽 벽(+x) · 안쪽 벽(z=D, 창 구멍) · 입구 벽(z=0, 문 구멍)
    box(0.2, H, D, beige, W + 0.1, H / 2, D / 2);
    box(BWIN.x0 + W, H, 0.2, beige, (-W + BWIN.x0) / 2, H / 2, D + 0.1);
    box(W - BWIN.x1, H, 0.2, beige, (W + BWIN.x1) / 2, H / 2, D + 0.1);
    box(BWIN.x1 - BWIN.x0, BWIN.y0, 0.2, beige, (BWIN.x0 + BWIN.x1) / 2, BWIN.y0 / 2, D + 0.1);
    box(BWIN.x1 - BWIN.x0, H - BWIN.y1, 0.2, beige, (BWIN.x0 + BWIN.x1) / 2, (H + BWIN.y1) / 2, D + 0.1);
    box(DOOR_X - DOOR + W, H, 0.2, whiteWall, (-W + DOOR_X - DOOR) / 2, H / 2, -0.1);
    box(W - DOOR_X - DOOR, H, 0.2, whiteWall, (W + DOOR_X + DOOR) / 2, H / 2, -0.1);
    box(DOOR * 2, H - 2.2, 0.2, whiteWall, DOOR_X, (H + 2.2) / 2, -0.1);
    // 문 밖 계단참 (회색)
    add(new THREE.PlaneGeometry(DOOR * 2, 2.2), new THREE.MeshBasicMaterial({ color: '#8d9096' }), DOOR_X, 1.1, -0.9, { cast: false });
    add(new THREE.PlaneGeometry(DOOR * 2, 1), mat({ color: '#6f7277' }), DOOR_X, 0.002, -0.5, { rx: -Math.PI / 2, cast: false });
    for (const s of [-1, 1]) box(0.06, 2.2, 0.22, mat({ color: '#d9d6cf' }), DOOR_X + s * DOOR, 1.1, -0.05);
    // 오른쪽 창 벽(-x): 아래 나무 판 · 창 위 흰 벽 · 앞뒤 기둥
    const wood = mat({ map: woodTex(), roughness: 0.6 }); wood.map.repeat.set(4, 1);
    box(0.25, WIN.y0, D, wood, -W - 0.05, WIN.y0 / 2, D / 2);
    box(0.4, 0.05, WIN.z1 - WIN.z0, wood, -W + 0.08, WIN.y0, (WIN.z0 + WIN.z1) / 2);                 // 창턱
    box(0.2, H - WIN.y1, D, whiteWall, -W - 0.1, (H + WIN.y1) / 2, D / 2);
    box(0.2, WIN.y1 - WIN.y0, WIN.z0, whiteWall, -W - 0.1, (WIN.y0 + WIN.y1) / 2, WIN.z0 / 2);
    box(0.2, WIN.y1 - WIN.y0, D - WIN.z1, whiteWall, -W - 0.1, (WIN.y0 + WIN.y1) / 2, (D + WIN.z1) / 2);
    // 창틀 (알루미늄) · 유리
    const alu = mat({ color: '#c9cbcc', metalness: 0.7, roughness: 0.35 });
    const panes = 4, pz = (WIN.z1 - WIN.z0) / panes;
    for (let i = 0; i <= panes; i++) box(0.12, WIN.y1 - WIN.y0, 0.07, alu, -W - 0.05, (WIN.y0 + WIN.y1) / 2, WIN.z0 + i * pz);
    box(0.12, 0.06, WIN.z1 - WIN.z0, alu, -W - 0.05, WIN.y1, (WIN.z0 + WIN.z1) / 2);
    const glass = new THREE.MeshPhysicalMaterial({ color: '#e8f1f5', roughness: 0.03, transparent: true, opacity: 0.12, envMapIntensity: 1.5, depthWrite: false });
    add(new THREE.PlaneGeometry(WIN.z1 - WIN.z0, WIN.y1 - WIN.y0), glass, -W - 0.08, (WIN.y0 + WIN.y1) / 2, (WIN.z0 + WIN.z1) / 2, { ry: Math.PI / 2, cast: false });
    for (const x of [BWIN.x0, BWIN.x1]) box(0.07, BWIN.y1 - BWIN.y0, 0.12, alu, x, (BWIN.y0 + BWIN.y1) / 2, D + 0.05);
    add(new THREE.PlaneGeometry(BWIN.x1 - BWIN.x0, BWIN.y1 - BWIN.y0), glass, (BWIN.x0 + BWIN.x1) / 2, (BWIN.y0 + BWIN.y1) / 2, D + 0.05, { ry: Math.PI, cast: false });
    // 나무 블라인드 — 창마다 내려온 높이가 조금씩 다름 (살이 햇빛을 가려 줄무늬 그림자)
    const slatM = mat({ color: '#c49a63', roughness: 0.55 });
    const slats = [];
    for (let i = 0; i < panes; i++) {
      const low = WIN.y1 - [0.55, 0.85, 0.4, 0.7][i];
      for (let y = WIN.y1 - 0.06; y > low; y -= 0.05) slats.push([-W + 0.06, y, WIN.z0 + (i + 0.5) * pz, pz - 0.1]);
      box(0.08, 0.06, pz - 0.06, mat({ color: '#a77d4b' }), -W + 0.06, WIN.y1 + 0.03, WIN.z0 + (i + 0.5) * pz);
      box(0.06, 0.03, pz - 0.1, slatM, -W + 0.06, low - 0.02, WIN.z0 + (i + 0.5) * pz);
    }
    const slatMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.06, 0.008, 1), slatM, slats.length);
    const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), E = new THREE.Euler();
    E.set(0, 0, 0.5); Q.setFromEuler(E);
    slats.forEach(([x, y, z, len], i) => { M4.compose(V.set(x, y, z), Q, S.set(1, 1, len)); slatMesh.setMatrixAt(i, M4); });
    slatMesh.castShadow = true; G.add(slatMesh);
    // 안쪽 벽 액자 · 작은 선반
    box(1.25, 0.95, 0.04, mat({ map: paintingTex(), roughness: 0.6 }), 3.6, 1.85, D - 0.03, { cast: false });
    box(1.1, 0.04, 0.3, wood, W - 0.6, 1.6, D - 0.18);
    box(1.1, 0.04, 0.3, wood, W - 0.6, 1.95, D - 0.18);

    /* 천장 설비 */
    const acTex = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#f2f2ef'; g.fillRect(0, 0, w, h); g.fillStyle = '#d6d6d2'; g.fillRect(70, 70, 116, 116); for (let y = 76; y < 180; y += 7) { g.fillStyle = '#bdbdb8'; g.fillRect(76, y, 104, 3); } g.strokeStyle = '#d0d0cc'; g.lineWidth = 12; g.strokeRect(14, 14, w - 28, h - 28); });
    const acW = mat({ color: '#f2f2ef' });
    box(1.0, 0.24, 1.0, [acW, acW, acW, mat({ map: acTex }), acW, acW], 2.6, H - 0.12, 1.8, { cast: false });
    const railM = mat({ color: '#f4f4f1', roughness: 0.5 });
    const cans = [];
    for (const [x, z0, z1] of [[-3.2, 0.5, 9.5], [1.2, 0.5, 9.5]]) { box(0.06, 0.05, z1 - z0, railM, x, H - 0.05, (z0 + z1) / 2, { cast: false }); for (let z = z0 + 0.8; z < z1; z += 2.2) cans.push([x, z]); }
    for (const [x, z] of cans) {
      add(new THREE.CylinderGeometry(0.06, 0.06, 0.18, 14), railM, x, H - 0.17, z, { cast: false });
      add(new THREE.CircleGeometry(0.05, 14), new THREE.MeshBasicMaterial({ color: '#fff6e6', toneMapped: false }), x, H - 0.261, z, { rx: Math.PI / 2, cast: false });
    }
    // 배관 (사진 왼쪽 위)
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, D, 10), mat({ color: '#e9e7e1', roughness: 0.6 }));
    pipe.rotation.x = Math.PI / 2; pipe.position.set(W - 0.4, H - 0.45, D / 2); G.add(pipe);
    // 종이 등 (펜던트)
    this.lanterns = [];
    const lanM = new THREE.MeshStandardMaterial({ map: lanternTex(), emissive: '#fff1d6', emissiveMap: null, emissiveIntensity: 0.6, roughness: 0.9 });
    lanM.emissiveMap = lanM.map;
    this.lanM = lanM;
    for (const [x, z, y] of [[1.9, 3.0, 2.05], [3.3, 6.6, 2.05], [-0.3, 8.7, 2.15]]) {
      const l = add(new THREE.SphereGeometry(1, 28, 18), lanM, x, y, z, { cast: false });
      l.scale.set(0.32, 0.2, 0.32);
      box(0.006, H - y - 0.2, 0.006, mat({ color: '#222' }), x, (H + y + 0.2) / 2, z, { cast: false });
    }

    /* 가구 */
    const whiteTop = mat({ color: '#f3f2ee', roughness: 0.45 });
    const whiteLeg = mat({ color: '#eeeeea', roughness: 0.5, metalness: 0.2 });
    const table = (cx, cz, lx, lz) => {
      box(lx, 0.035, lz, whiteTop, cx, 0.74, cz);
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(0.04, 0.72, 0.04, whiteLeg, cx + sx * (lx / 2 - 0.06), 0.36, cz + sz * (lz / 2 - 0.06));
      box(lx - 0.12, 0.05, 0.03, whiteLeg, cx, 0.68, cz - lz / 2 + 0.06);
      this.boxes.push([cx - lx / 2 - 0.05, cz - lz / 2 - 0.05, cx + lx / 2 + 0.05, cz + lz / 2 + 0.05]);
    };
    // 창가 긴 바 테이블
    table(-W + 0.38, (WIN.z0 + WIN.z1) / 2, 0.62, WIN.z1 - WIN.z0);
    // 콘센트 (창턱 위)
    for (let z = WIN.z0 + 0.7; z < WIN.z1; z += 1.4) box(0.03, 0.12, 0.07, mat({ color: '#f7f7f5', roughness: 0.4 }), -W + 0.26, WIN.y0 + 0.08, z, { cast: false });
    // 가운데 테이블 3개
    const T = [[1.9, 3.0, 3.2, 1.4], [3.3, 6.6, 2.4, 1.3], [-0.3, 7.4, 1.3, 2.6]];
    for (const t of T) table(...t);

    // 의자: 크롬 다리 + 앉는 판(색) + 등판(자작나무 / 흰 쉘)
    const chairs = [];
    const seatAt = (x, z, ry, kind) => chairs.push({ x, z, ry, kind });
    for (let z = WIN.z0 + 0.55; z < WIN.z1 - 0.2; z += 1.25) seatAt(-W + 1.05, z, -Math.PI / 2, 'shell');
    for (const [cx, cz, lx, lz] of T) {
      if (lx > lz) {
        const n = Math.max(1, Math.round(lx / 1.05));
        for (let i = 0; i < n; i++) { const x = cx - lx / 2 + (i + 0.5) * (lx / n); seatAt(x, cz - lz / 2 - 0.38, 0, 'wood'); seatAt(x, cz + lz / 2 + 0.38, Math.PI, 'wood'); }
      } else {
        const n = Math.max(1, Math.round(lz / 1.05));
        for (let i = 0; i < n; i++) { const z = cz - lz / 2 + (i + 0.5) * (lz / n); seatAt(cx - lx / 2 - 0.38, z, Math.PI / 2, 'wood'); seatAt(cx + lx / 2 + 0.38, z, -Math.PI / 2, 'wood'); }
      }
    }
    const frameG = mergeGeometries([
      ...[[-0.19, -0.18], [0.19, -0.18], [-0.19, 0.18], [0.19, 0.18]].map(([x, z]) => new THREE.CylinderGeometry(0.011, 0.011, 0.46, 6).translate(x, 0.23, z).toNonIndexed()),
      ...[-0.19, 0.19].map((x) => new THREE.CylinderGeometry(0.011, 0.011, 0.4, 6).translate(x, 0.66, -0.2).toNonIndexed()),
      new THREE.TorusGeometry(0.19, 0.01, 5, 20, Math.PI).rotateX(Math.PI / 2).translate(0, 0.46, 0).toNonIndexed(),
    ]);
    const seatG = new THREE.BoxGeometry(0.42, 0.05, 0.4).translate(0, 0.475, 0.01);
    const backG = new THREE.CylinderGeometry(0.3, 0.3, 0.2, 18, 1, true, Math.PI * 0.78, Math.PI * 0.44).translate(0, 0.76, 0.08);
    const chrome = new THREE.MeshStandardMaterial({ color: '#d7d9db', metalness: 1, roughness: 0.22 });
    const frameM = new THREE.InstancedMesh(frameG, chrome, chairs.length);
    const seatM = new THREE.InstancedMesh(seatG, mat({ roughness: 0.85 }), chairs.length);
    const backM = new THREE.InstancedMesh(backG, mat({ roughness: 0.5, side: THREE.DoubleSide }), chairs.length);
    const C = new THREE.Color();
    chairs.forEach((c, i) => {
      const fry = c.ry + (r() - 0.5) * 0.18;
      E.set(0, fry, 0); Q.setFromEuler(E);
      M4.compose(V.set(c.x, 0, c.z), Q, S.set(1, 1, 1));
      frameM.setMatrixAt(i, M4); seatM.setMatrixAt(i, M4); backM.setMatrixAt(i, M4);
      seatM.setColorAt(i, C.set(c.kind === 'shell' ? '#efeee9' : ['#4f7a66', '#5b5e63', '#4f7a66', '#c99b5f'][i % 4]));
      backM.setColorAt(i, C.set(c.kind === 'shell' ? '#efeee9' : '#d8a964'));
      this.chairs.push({ x: c.x, z: c.z, ry: fry, taken: null });
      this.circles.push([c.x, c.z, 0.22]);
    });
    for (const m of [frameM, seatM, backM]) { m.castShadow = true; m.receiveShadow = true; G.add(m); }
    // 흰 LED 스탠드
    const lampHead = new THREE.MeshStandardMaterial({ color: '#f7f7f4', emissive: '#ffffff', emissiveIntensity: 0, roughness: 0.4 });
    this.lampHead = lampHead;
    const lamp = (x, z, ry) => {
      const g = new THREE.Group(); g.position.set(x, 0.758, z); g.rotation.y = ry; G.add(g);
      const p = (geo, m, px, py, pz) => { const o = new THREE.Mesh(geo, m); o.position.set(px, py, pz); o.castShadow = true; g.add(o); };
      p(new THREE.CylinderGeometry(0.09, 0.1, 0.025, 20), whiteLeg, 0, 0.012, 0);
      p(new THREE.CylinderGeometry(0.012, 0.012, 0.5, 8), whiteLeg, 0, 0.27, 0);
      p(new THREE.BoxGeometry(0.06, 0.025, 0.48), lampHead, 0, 0.52, 0.22);
    };
    lamp(1.0, 3.25, 0); lamp(2.9, 2.75, Math.PI); lamp(3.0, 6.8, 0); lamp(-0.1, 6.6, -Math.PI / 2); lamp(-0.5, 8.2, Math.PI / 2);
    lamp(-W + 0.3, 2.6, Math.PI); lamp(-W + 0.3, 6.4, Math.PI);
    // 왼쪽 앞 구석 사무용 의자 · 휴지통
    const dark = mat({ color: '#232427', roughness: 0.7 });
    box(0.5, 0.08, 0.48, dark, W - 0.7, 0.48, D - 1.2); box(0.48, 0.6, 0.06, dark, W - 0.7, 0.85, D - 0.95);
    add(new THREE.CylinderGeometry(0.03, 0.03, 0.4, 8), dark, W - 0.7, 0.25, D - 1.2);
    this.circles.push([W - 0.7, D - 1.2, 0.35]);

    // 벽 부딪힘
    this.solid(-W - 1, -2, -W + 0.08, D + 2);
    this.solid(W - 0.05, -2, W + 1, D + 2);
    this.solid(-W - 1, D - 0.05, W + 1, D + 2);
    this.solid(-W - 1, -2, DOOR_X - DOOR, 0.15);
    this.solid(DOOR_X + DOOR, -2, W + 1, 0.15);

    // 게시판 — 입구 벽 (들어와서 뒤돌면 보임)
    this.addBoard({ x: 0.6, z: 0.02, y: 1.6, ry: 0, w: 1.8, h: 1.15 });
    // 창밖 풍경 판 (들어올 때 실제 지도를 찍어서 붙임)
    this.views = [];
    const view = (w, h, pos, ry) => {
      const rt = new THREE.WebGLRenderTarget(1536, Math.round(1536 * h / w), { type: THREE.HalfFloatType });
      const m = new THREE.MeshBasicMaterial({ map: rt.texture });
      const p = add(new THREE.PlaneGeometry(w, h), m, pos.x, pos.y, pos.z, { ry, cast: false, recv: false });
      this.views.push({ rt, plane: p, aspect: w / h });
    };
    view(22, 9, new THREE.Vector3(-W - 7, 1.6, D / 2), Math.PI / 2);          // 오른쪽 큰 창 밖 (거리 · 건널목)
    view(14, 6.5, new THREE.Vector3(-0.3, 1.7, D + 6), Math.PI);               // 안쪽 창 밖

    // 진짜 빛 — 그림자 없는 보조 조명
    this.fills = [];
    for (const [x, z] of [[1.5, 3], [2.5, 7], [-3, 5]]) { const l = new THREE.PointLight('#fff4e4', 3, 9, 1.6); l.position.set(x, H - 0.4, z); G.add(l); this.fills.push(l); }
  }

  // 손님: 공부하는 동물들 (조용히)
  npcPlan(npcs, seat, tableProp) {
    const sat = (kind, tx, tz, mode, say, prop) => { const c = seat(tx, tz); if (!c) return; npcs.add(kind, { x: c.x, z: c.z, ry: c.ry, mode, say, seated: true }); if (prop) tableProp(c, prop); };
    sat('cat', 1.4, 2.2, 'type', '과제 마감 30분 전… 🫠', 'laptop');
    sat('rabbit', 3.6, 7.4, 'read', '시험 범위 다 봤다! 📚', null);
    sat('dog', -W + 1.05, 5.5, 'doze', 'zzZ… (창가 자리 최고)', null);
    sat('donut', -1.0, 8.2, 'read', '조용히 해 주세요 🤫', null);
    npcs.add('penguin', { x: 0.8, z: 5.2, ry: 0, mode: 'wander', say: '사뿐사뿐… 🐧', path: [[0.8, 5.0], [-2.6, 5.0], [-2.6, 1.2], [0.4, 1.2], [3.8, 1.0], [4.6, 4.8], [0.8, 5.0]], solid: 0.32 });
  }

  // 들어올 때: 이 건물 3층 높이에서 실제 3D 지도를 찍어 창밖 풍경으로
  onEnter(walker) {
    const map = this.map;
    const sf = map.city?.storefronts?.find((s) => s.id === 2);
    if (!sf) return;
    const G = sf.group;
    const hidden = [];
    const hide = (o) => { if (o && o.visible) { o.visible = false; hidden.push(o); } };
    hide(walker.model); hide(walker.trail); hide(map.guideMesh);
    for (const b of walker.beams || []) hide(b.beam);
    this.group.visible = false;
    const shots = [
      // 오른쪽 큰 창 = 건물 앞면(서쪽 보문로34가길) 바깥 — 거리 · 건널목을 조금 내려다봄
      { from: new THREE.Vector3(0, 8.4, 0.6), to: new THREE.Vector3(-4, -5, 30) },
      // 안쪽 창 = 옆면(북쪽) 바깥
      { from: new THREE.Vector3(-sf.W / 2 - 0.6, 8.4, -sf.D * 0.5), to: new THREE.Vector3(-sf.W / 2 - 30, 3, -sf.D * 0.5 + 4) },
    ];
    const R = map.renderer;
    const prevT = R.getRenderTarget();
    shots.forEach((s, i) => {
      const v = this.views[i];
      const cam = new THREE.PerspectiveCamera(48, v.aspect, 0.3, 2500);
      cam.position.copy(G.localToWorld(s.from.clone()));
      cam.lookAt(G.localToWorld(s.to.clone()));
      R.setRenderTarget(v.rt);
      R.clear();
      R.render(map.scene, cam);
    });
    R.setRenderTarget(prevT);
    for (const o of hidden) o.visible = true;
    this.group.visible = true;
  }
  onLeave() {
    const sc = this.map.sun.shadow.camera;
    Object.assign(sc, { left: -90, right: 90, top: 90, bottom: -90 }); sc.updateProjectionMatrix();
  }
  // 낮이면 창으로 햇빛 (블라인드 줄무늬 그림자) · 밤이면 실내 조명만
  light(map, walker) {
    const night = map.city?.night ?? 0;
    const day = 1 - night;
    map.hemi.color.set('#f3f1ec'); map.hemi.groundColor.set('#6f6a63'); map.hemi.intensity = 0.55 + day * 0.45;
    map.sun.color.set('#fff0d8'); map.sun.intensity = day * 3.2;
    const c = this.origin;
    map.sun.target.position.set(c.x, 0, c.z + D / 2);
    map.sun.position.set(c.x - 26, 17, c.z + D / 2 + 7);       // 오른쪽 창(-x) 바깥에서 비스듬히
    const sc = map.sun.shadow.camera;
    if (sc.right !== 16) { Object.assign(sc, { left: -16, right: 16, top: 16, bottom: -16 }); sc.updateProjectionMatrix(); }
    map.sun.shadow.normalBias = 0.02;
    map.scene.environmentIntensity = 0.45 + day * 0.2;
    map.renderer.toneMappingExposure = 1.0;
    if (map.scene.fog) { map.scene.fog.near = 400; map.scene.fog.far = 3000; }
    for (const l of this.fills) l.intensity = 2.2 + night * 5;
    this.lanM.emissiveIntensity = 0.45 + night * 1.1;
    this.lampHead.emissiveIntensity = 0.3 + night * 1.2;
  }
}

registerRoom(2, (map) => new StudyRoom(map));
