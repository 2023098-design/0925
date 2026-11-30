/* ────────────────────────────────────────────────────────────
   위드스터디 라운지 (id 1) 실내 — 사용자가 보내 준 사진 2장을 참고한 1층 스터디 라운지
   · 오른쪽: 큰 창 (아래 반은 반투명 시트지 · 위는 하늘이 보임) + 창가 1인석 (칸막이 · 메시 의자)
   · 가운데: 밝은 원목 1인 독서실 칸(위가 둥근 칸막이) 한 줄 · 칸마다 하얀 갓 펜던트 등
   · 왼쪽: 긴 공용 테이블 — 가운데 흰 칸막이 + 기둥 위 LED 조명 바 · 양쪽에 검은 메시 의자
   · 흰 노출 콘크리트 천장 · 보 · 배관 · 천장형 에어컨 · 반짝이는 흰 타일 바닥
   · 안쪽 벽: 알루미늄 유리문 (아래 반투명)
   · 창밖은 들어올 때마다 실제 3D 지도를 이 건물 1층 높이에서 찍어서 보여 줌
   방은 지도 밖 (3000, 0, 400). 로컬 좌표: 입구 벽 z = 0, 안쪽 +z, 들어가서 볼 때 창은 오른쪽(-x)
   ──────────────────────────────────────────────────────────── */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Interior, registerRoom } from './interior.js';

const ORIGIN = new THREE.Vector3(3000, 0, 400);
const W = 5.5, D = 13, H = 3.15;
const DOOR_X = 0.6, DOOR = 0.65;   // 입구 (가운데 통로 앞)
const WIN = { z0: 0.6, z1: 12.4, y0: 0.75, y1: 2.75 };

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
// 흰 타일 (60cm · 텍스처 한 장 = 2.4m)
const tileTex = () => canvasTex(512, 512, (g, w, h) => {
  const r = rng(5);
  g.fillStyle = '#e9e8e4'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 4000; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '180,178,172' : '255,255,255'},${r() * 0.2})`; g.fillRect(r() * w, r() * h, 3, 3); }
  g.strokeStyle = 'rgba(150,148,142,.7)'; g.lineWidth = 2;
  for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * w / 4, 0); g.lineTo(i * w / 4, h); g.stroke(); g.beginPath(); g.moveTo(0, i * h / 4); g.lineTo(w, i * h / 4); g.stroke(); }
});
// 흰 노출 콘크리트 (거푸집 자국)
const concreteTex = () => canvasTex(512, 512, (g, w, h) => {
  const r = rng(9);
  g.fillStyle = '#eceae6'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 90; i++) { const x = r() * w, y = r() * h, rr = 20 + r() * 80; const gr = g.createRadialGradient(x, y, 0, x, y, rr); gr.addColorStop(0, `rgba(150,145,138,${r() * 0.12})`); gr.addColorStop(1, 'rgba(150,145,138,0)'); g.fillStyle = gr; g.fillRect(x - rr, y - rr, rr * 2, rr * 2); }
  for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(120,115,108,.35)'; g.beginPath(); g.arc(r() * w, r() * h, 1.5 + r() * 2, 0, 6.3); g.fill(); }
  g.strokeStyle = 'rgba(160,155,148,.25)'; g.lineWidth = 2;
  for (let x = 0; x < w; x += w / 3) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
});
const oakTex = () => canvasTex(512, 256, (g, w, h) => {
  const r = rng(14);
  g.fillStyle = '#dcc39c'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 70; i++) { g.strokeStyle = `rgba(${r() < 0.5 ? '170,135,90' : '245,225,195'},${0.12 + r() * 0.15})`; g.lineWidth = 1 + r() * 2; g.beginPath(); const y = r() * h; g.moveTo(0, y); for (let x = 0; x <= w; x += 32) g.lineTo(x, y + Math.sin(x * 0.015 + i) * 2.5); g.stroke(); }
});
// 창: 위는 투명 · 아래 60% 는 반투명 시트지
const frostTex = () => canvasTex(64, 256, (g, w, h) => {
  g.clearRect(0, 0, w, h);
  g.fillStyle = 'rgba(245,247,248,.88)'; g.fillRect(0, h * 0.42, w, h * 0.58);
  g.fillStyle = 'rgba(255,255,255,.95)'; g.fillRect(0, h * 0.42, w, 2);
});

class WithStudyRoom extends Interior {
  constructor(map) {
    super(map, { origin: ORIGIN, W, D, H, DOOR, doorX: DOOR_X, mirror: false });
    this.spawnYaw = 0;
  }
  get name() { return '위드스터디라운지'; }

  build() {
    const G = this.group;
    const r = rng(11);
    const mat = (o) => new THREE.MeshStandardMaterial({ roughness: 0.8, ...o });
    const add = (geo, m, x, y, z, { cast = true, recv = true, rx = 0, ry = 0 } = {}) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, 0); o.castShadow = cast; o.receiveShadow = recv; G.add(o); return o; };
    const box = (w, h, d, m, x, y, z, o) => add(new THREE.BoxGeometry(w, h, d), m, x, y, z, o);

    /* 바닥 · 천장 · 벽 */
    const tile = new THREE.MeshPhysicalMaterial({ map: tileTex(), roughness: 0.12, clearcoat: 0.8, clearcoatRoughness: 0.08, envMapIntensity: 1.3 });
    tile.map.repeat.set(W * 2 / 2.4, D / 2.4);
    add(new THREE.PlaneGeometry(W * 2, D), tile, 0, 0, D / 2, { rx: -Math.PI / 2, cast: false });
    const conc = mat({ map: concreteTex(), roughness: 0.93 }); conc.map.repeat.set(3, 3);
    box(W * 2 + 0.4, 0.12, D + 0.4, conc, 0, H + 0.06, D / 2);
    for (let z = 1.8; z < D; z += 3.6) box(W * 2, 0.42, 0.4, conc, 0, H - 0.21, z);            // 보
    box(0.45, 0.42, D, conc, -W + 0.6, H - 0.21, D / 2);
    // 기둥 (창 사이)
    for (const z of [4.6, 8.6]) box(0.5, H, 0.55, conc, -W + 0.2, H / 2, z);
    const white = mat({ map: concreteTex(), roughness: 0.9 });
    // 왼쪽 벽(+x) · 입구 벽(z=0, 문) · 안쪽 벽(z=D, 유리문 구멍)
    box(0.2, H, D, white, W + 0.1, H / 2, D / 2);
    box(DOOR_X - DOOR + W, H, 0.2, white, (-W + DOOR_X - DOOR) / 2, H / 2, -0.1);
    box(W - DOOR_X - DOOR, H, 0.2, white, (W + DOOR_X + DOOR) / 2, H / 2, -0.1);
    box(DOOR * 2, H - 2.3, 0.2, white, DOOR_X, (H + 2.3) / 2, -0.1);
    add(new THREE.PlaneGeometry(DOOR * 2, 2.3), new THREE.MeshBasicMaterial({ color: '#dfe4e6' }), DOOR_X, 1.15, -0.7, { cast: false });   // 문 밖 (밝은 거리)
    const BD = { x0: -3.2, x1: 0.6, y1: 2.6 };          // 안쪽 벽 유리문
    box(BD.x0 + W, H, 0.2, white, (-W + BD.x0) / 2, H / 2, D + 0.1);
    box(W - BD.x1, H, 0.2, white, (W + BD.x1) / 2, H / 2, D + 0.1);
    box(BD.x1 - BD.x0, H - BD.y1, 0.2, white, (BD.x0 + BD.x1) / 2, (H + BD.y1) / 2, D + 0.1);
    // 오른쪽 창 벽(-x): 아래 턱 · 위 벽 · 앞뒤
    box(0.25, WIN.y0, D, white, -W - 0.05, WIN.y0 / 2, D / 2);
    box(0.2, H - WIN.y1, D, white, -W - 0.1, (H + WIN.y1) / 2, D / 2);
    box(0.2, WIN.y1 - WIN.y0, WIN.z0, white, -W - 0.1, (WIN.y0 + WIN.y1) / 2, WIN.z0 / 2);
    box(0.2, WIN.y1 - WIN.y0, D - WIN.z1, white, -W - 0.1, (WIN.y0 + WIN.y1) / 2, (D + WIN.z1) / 2);
    // 창틀 · 유리(반투명 시트지)
    const alu = mat({ color: '#b9bcbe', metalness: 0.8, roughness: 0.3 });
    const frost = new THREE.MeshStandardMaterial({ map: frostTex(), transparent: true, roughness: 0.6, depthWrite: false, side: THREE.DoubleSide });
    for (const [z0, z1] of [[WIN.z0, 4.35], [4.85, 8.35], [8.85, WIN.z1]]) {
      const w = z1 - z0;
      add(new THREE.PlaneGeometry(w, WIN.y1 - WIN.y0), frost, -W - 0.06, (WIN.y0 + WIN.y1) / 2, (z0 + z1) / 2, { ry: Math.PI / 2, cast: false });
      box(0.1, 0.06, w, alu, -W - 0.04, WIN.y0, (z0 + z1) / 2); box(0.1, 0.06, w, alu, -W - 0.04, WIN.y1, (z0 + z1) / 2);
      box(0.1, WIN.y1 - WIN.y0, 0.06, alu, -W - 0.04, (WIN.y0 + WIN.y1) / 2, z0); box(0.1, WIN.y1 - WIN.y0, 0.06, alu, -W - 0.04, (WIN.y0 + WIN.y1) / 2, z1);
    }
    // 안쪽 유리문 (알루미늄 · 아래 시트지)
    add(new THREE.PlaneGeometry(BD.x1 - BD.x0, BD.y1), frost, (BD.x0 + BD.x1) / 2, BD.y1 / 2, D + 0.04, { ry: Math.PI, cast: false });
    for (let i = 0; i <= 3; i++) box(0.07, BD.y1, 0.1, alu, BD.x0 + (BD.x1 - BD.x0) * i / 3, BD.y1 / 2, D + 0.05);
    box(BD.x1 - BD.x0, 0.07, 0.1, alu, (BD.x0 + BD.x1) / 2, BD.y1, D + 0.05);

    /* 천장 설비 */
    const pipeM = mat({ color: '#f1f0ec', roughness: 0.6 });
    for (const [x, y] of [[-W + 1.2, H - 0.12], [W - 1.0, H - 0.1], [0.4, H - 0.08]]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, D, 8), pipeM); p.rotation.x = Math.PI / 2; p.position.set(x, y, D / 2); G.add(p); }
    const big = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 6, 14), pipeM); big.rotation.x = Math.PI / 2; big.position.set(-W + 1.7, H - 0.3, 3.5); G.add(big);
    const acTex = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#f2f2ef'; g.fillRect(0, 0, w, h); g.fillStyle = '#d6d6d2'; g.fillRect(70, 70, 116, 116); for (let y = 76; y < 180; y += 7) { g.fillStyle = '#bdbdb8'; g.fillRect(76, y, 104, 3); } g.strokeStyle = '#d0d0cc'; g.lineWidth = 12; g.strokeRect(14, 14, w - 28, h - 28); });
    const acW = mat({ color: '#f2f2ef' });
    box(1.0, 0.25, 1.0, [acW, acW, acW, mat({ map: acTex }), acW, acW], -2.6, H - 0.13, 1.2, { cast: false });
    box(1.0, 0.25, 1.0, [acW, acW, acW, mat({ map: acTex }), acW, acW], 3.0, H - 0.13, 8.0, { cast: false });

    /* 가구 */
    const oak = mat({ map: oakTex(), roughness: 0.55 });
    const whiteTop = mat({ color: '#f1efea', roughness: 0.4 });
    const chairs = [];
    const lamps = [];
    // 위가 둥근 칸막이 판 (z 방향으로 놓임: 길이 len, 높이 h, 앞쪽(+x)이 둥근)
    const partG = (len, h) => {
      const s = new THREE.Shape();
      s.moveTo(0, 0); s.lineTo(len, 0); s.lineTo(len, h - 0.25); s.quadraticCurveTo(len, h, len - 0.25, h); s.lineTo(0, h); s.closePath();
      const g = new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: false });
      g.translate(0, 0, -0.015);
      return g;
    };
    // 1인 칸 한 줄 (가운데): 책상은 x = cx 쪽, 의자는 +x 에서 -x(창 쪽)를 봄
    const cx = -1.6, desk = 0.62, cellZ = 1.0;
    const z0 = 1.6, n = 9;
    const pg = partG(desk + 0.55, 1.32);
    for (let i = 0; i < n; i++) {
      const zc = z0 + (i + 0.5) * cellZ;
      box(desk, 0.035, cellZ - 0.04, oak, cx, 0.74, zc);
      box(0.03, 1.32, cellZ, oak, cx - desk / 2 - 0.015, 0.66, zc);                   // 앞판
      chairs.push({ x: cx + desk / 2 + 0.42, z: zc, ry: -Math.PI / 2 });
      lamps.push([cx - 0.05, zc, 1.55]);
      box(0.08, 0.05, 0.12, mat({ color: '#f5f5f3' }), cx - desk / 2 + 0.06, 0.78, zc + 0.3, { cast: false });   // 콘센트
    }
    for (let i = 0; i <= n; i++) {
      const p = add(pg, oak, cx - desk / 2, 0, z0 + i * cellZ, { ry: 0 });
      p.rotation.set(0, 0, 0);
    }
    this.boxes.push([cx - desk / 2 - 0.05, z0 - 0.05, cx + desk / 2 + 0.05, z0 + n * cellZ + 0.05]);
    // 창가 1인석 (창을 봄) — 칸막이
    for (let i = 0; i < 9; i++) {
      const zc = WIN.z0 + 0.9 + i * 1.25;
      if (Math.abs(zc - 4.6) < 0.5 || Math.abs(zc - 8.6) < 0.5) continue;      // 기둥 자리
      box(0.6, 0.035, 1.05, oak, -W + 0.45, 0.74, zc);
      for (const s of [-1, 1]) box(0.62, 0.6, 0.025, oak, -W + 0.45, 1.06, zc + s * 0.53);
      chairs.push({ x: -W + 1.15, z: zc, ry: -Math.PI / 2 });
      lamps.push([-W + 0.7, zc, 1.75]);
      this.boxes.push([-W - 0.1, zc - 0.56, -W + 0.76, zc + 0.56]);
    }
    // 왼쪽 긴 공용 테이블 (가운데 칸막이 + LED 바)
    const tx = 2.9, tw = 1.6, tz0 = 1.8, tz1 = 11.6;
    box(tw, 0.04, tz1 - tz0, oak, tx, 0.74, (tz0 + tz1) / 2);
    for (const z of [tz0 + 0.1, (tz0 + tz1) / 2, tz1 - 0.1]) for (const s of [-1, 1]) box(0.05, 0.72, 0.05, whiteTop, tx + s * (tw / 2 - 0.08), 0.36, z);
    box(0.06, 0.12, tz1 - tz0, whiteTop, tx, 0.82, (tz0 + tz1) / 2);                         // 가운데 칸막이
    const ledM = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#f4f7ff', emissiveIntensity: 1.2, roughness: 0.3 });
    this.ledM = ledM;
    for (const z of [tz0 + 0.3, (tz0 + tz1) / 2, tz1 - 0.3]) box(0.06, 0.85, 0.06, whiteTop, tx, 1.2, z);
    box(0.16, 0.06, tz1 - tz0 - 0.4, whiteTop, tx, 1.64, (tz0 + tz1) / 2);
    box(0.1, 0.012, tz1 - tz0 - 0.5, ledM, tx, 1.606, (tz0 + tz1) / 2, { cast: false });
    this.boxes.push([tx - tw / 2 - 0.05, tz0 - 0.05, tx + tw / 2 + 0.05, tz1 + 0.05]);
    for (let z = tz0 + 0.6; z < tz1 - 0.3; z += 1.1) { chairs.push({ x: tx - tw / 2 - 0.4, z, ry: Math.PI / 2 }); chairs.push({ x: tx + tw / 2 + 0.4, z, ry: -Math.PI / 2 }); }
    // 왼쪽 벽 옆 작은 선반 · 정수기
    box(0.5, 1.1, 0.4, mat({ color: '#f4f4f2', roughness: 0.4 }), W - 0.3, 0.55, 0.9);
    this.circles.push([W - 0.3, 0.9, 0.4]);

    // 검은 메시 의자 (5발 바퀴 · 메시 등판 · 팔걸이)
    const black = new THREE.MeshStandardMaterial({ color: '#1d1e21', roughness: 0.55, metalness: 0.2 });
    const meshM = new THREE.MeshStandardMaterial({ map: canvasTex(64, 64, (g, w, h) => { g.fillStyle = '#3a3c40'; g.fillRect(0, 0, w, h); g.strokeStyle = '#8a8d92'; g.lineWidth = 1; for (let i = 0; i < w; i += 4) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, h); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(w, i); g.stroke(); } }), roughness: 0.8, side: THREE.DoubleSide });
    meshM.map.repeat.set(6, 6);
    const base = mergeGeometries([
      ...[0, 1, 2, 3, 4].map((k) => new THREE.BoxGeometry(0.035, 0.03, 0.3).translate(0, 0.07, 0.15).rotateY(k * Math.PI * 2 / 5).toNonIndexed()),
      ...[0, 1, 2, 3, 4].map((k) => new THREE.SphereGeometry(0.03, 8, 6).translate(0, 0.03, 0.29).rotateY(k * Math.PI * 2 / 5).toNonIndexed()),
      new THREE.CylinderGeometry(0.025, 0.03, 0.36, 10).translate(0, 0.25, 0).toNonIndexed(),
      new THREE.BoxGeometry(0.46, 0.07, 0.44).translate(0, 0.46, 0).toNonIndexed(),
      ...[-1, 1].map((sx) => new THREE.BoxGeometry(0.04, 0.2, 0.04).translate(sx * 0.24, 0.58, 0.02).toNonIndexed()),
      ...[-1, 1].map((sx) => new THREE.BoxGeometry(0.06, 0.03, 0.24).translate(sx * 0.24, 0.69, 0.02).toNonIndexed()),
      new THREE.BoxGeometry(0.46, 0.04, 0.04).translate(0, 0.62, -0.23).toNonIndexed(),
      new THREE.BoxGeometry(0.46, 0.04, 0.04).translate(0, 1.08, -0.27).toNonIndexed(),
      ...[-1, 1].map((sx) => new THREE.BoxGeometry(0.035, 0.48, 0.035).translate(sx * 0.22, 0.85, -0.25).toNonIndexed()),
    ]);
    const back = new THREE.PlaneGeometry(0.42, 0.44).translate(0, 0.85, -0.25);
    const cushion = new THREE.BoxGeometry(0.44, 0.04, 0.42).translate(0, 0.505, 0.01);
    const baseM = new THREE.InstancedMesh(base, black, chairs.length);
    const backM = new THREE.InstancedMesh(back, meshM, chairs.length);
    const seatM = new THREE.InstancedMesh(cushion, new THREE.MeshStandardMaterial({ color: '#4a4c51', roughness: 0.9 }), chairs.length);
    const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1), E = new THREE.Euler();
    chairs.forEach((c, i) => {
      const fry = c.ry + (r() - 0.5) * 0.25;
      E.set(0, fry, 0); Q.setFromEuler(E); M4.compose(V.set(c.x, 0, c.z), Q, S);
      baseM.setMatrixAt(i, M4); backM.setMatrixAt(i, M4); seatM.setMatrixAt(i, M4);
      this.chairs.push({ x: c.x, z: c.z, ry: fry, taken: null });
      this.circles.push([c.x, c.z, 0.24]);
    });
    for (const m of [baseM, backM, seatM]) { m.castShadow = true; m.receiveShadow = true; G.add(m); }

    // 펜던트 등 (흰 갓 + 놋쇠 꼭지)
    const shadeM = new THREE.MeshStandardMaterial({ color: '#f6f5f1', roughness: 0.5, side: THREE.DoubleSide });
    const bulbM = new THREE.MeshStandardMaterial({ color: '#fff8ea', emissive: '#fff3dc', emissiveIntensity: 1.4 });
    this.bulbM = bulbM;
    const brass = new THREE.MeshStandardMaterial({ color: '#b8925a', metalness: 0.9, roughness: 0.3 });
    const shadeG = new THREE.CylinderGeometry(0.05, 0.16, 0.2, 24, 1, true);
    for (const [x, z, y] of lamps) {
      add(shadeG, shadeM, x, y, z, { cast: false });
      add(new THREE.CylinderGeometry(0.025, 0.035, 0.06, 12), brass, x, y + 0.12, z, { cast: false });
      add(new THREE.CircleGeometry(0.14, 20), bulbM, x, y - 0.095, z, { rx: Math.PI / 2, cast: false });
      box(0.006, H - y - 0.13, 0.006, black, x, (H + y + 0.13) / 2, z, { cast: false });
    }

    // 벽 부딪힘
    this.solid(-W - 1, -2, -W + 0.08, D + 2);
    this.solid(W - 0.05, -2, W + 1, D + 2);
    this.solid(-W - 1, D - 0.05, W + 1, D + 2);
    this.solid(-W - 1, -2, DOOR_X - DOOR, 0.15);
    this.solid(DOOR_X + DOOR, -2, W + 1, 0.15);
    for (const z of [4.6, 8.6]) this.solid(-W - 0.1, z - 0.3, -W + 0.5, z + 0.3);

    // 게시판 — 입구 벽 오른쪽 (들어와서 뒤돌면 보임)
    this.addBoard({ x: 3.3, z: 0.02, y: 1.6, ry: 0, w: 1.8, h: 1.15 });
    // 창밖 풍경 판
    this.views = [];
    const view = (w, h, pos, ry) => {
      const rt = new THREE.WebGLRenderTarget(1536, Math.round(1536 * h / w), { type: THREE.HalfFloatType });
      const p = add(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: rt.texture }), pos.x, pos.y, pos.z, { ry, cast: false, recv: false });
      this.views.push({ rt, plane: p, aspect: w / h });
    };
    view(26, 10, new THREE.Vector3(-W - 7, 2.6, D / 2), Math.PI / 2);
    view(12, 6, new THREE.Vector3(-1.3, 2.2, D + 6), Math.PI);
    // 보조 조명
    this.fills = [];
    for (const [x, z] of [[0.5, 3], [0.5, 9], [3, 6]]) { const l = new THREE.PointLight('#f6f8ff', 3, 9, 1.6); l.position.set(x, H - 0.4, z); G.add(l); this.fills.push(l); }
  }

  npcPlan(npcs, seat) {
    const sat = (kind, tx, tz, mode, say) => { const c = seat(tx, tz); if (!c) return; npcs.add(kind, { x: c.x, z: c.z, ry: c.ry, mode, say, seated: true }); };
    sat('cat', -0.7, 4.1, 'type', '레포트 3장 남음… ✍️');
    sat('rabbit', 2.1, 7.0, 'read', '24시간이라 너무 좋아 📖');
    sat('dog', -W + 1.15, 10.6, 'doze', 'zzZ… 5분만…');
    sat('donut', 3.7, 3.4, 'read', '시험 D-3 🍩');
    npcs.add('penguin', { x: 0.6, z: 1.6, ry: 0, mode: 'wander', say: '사뿐사뿐… 🐧', path: [[0.6, 1.4], [0.6, 11.8], [1.4, 12.3], [4.9, 12.3], [4.9, 1.2], [0.6, 1.2]], solid: 0.32 });
  }

  onEnter(walker) {
    const map = this.map;
    const sf = map.city?.storefronts?.find((s) => s.id === 1);
    if (!sf) return;
    const G = sf.group;
    const hidden = [];
    const hide = (o) => { if (o && o.visible) { o.visible = false; hidden.push(o); } };
    hide(walker.model); hide(walker.trail); hide(map.guideMesh);
    for (const b of walker.beams || []) hide(b.beam);
    this.group.visible = false;
    const shots = [
      // 오른쪽 큰 창 = 앞면(서쪽 거리) 바깥 1층 높이 — 길 건너 건물 · 하늘
      { from: new THREE.Vector3(-0.5, 2.4, 1.2), to: new THREE.Vector3(-3, 6, 30) },
      // 안쪽 유리문 = 옆(북쪽) 바깥
      { from: new THREE.Vector3(-sf.W / 2 - 0.6, 2.2, -1.5), to: new THREE.Vector3(-sf.W / 2 - 30, 4, 2) },
    ];
    const R = map.renderer;
    const prevT = R.getRenderTarget();
    shots.forEach((s, i) => {
      const v = this.views[i];
      const cam = new THREE.PerspectiveCamera(50, v.aspect, 0.3, 2500);
      cam.position.copy(G.localToWorld(s.from.clone()));
      cam.lookAt(G.localToWorld(s.to.clone()));
      R.setRenderTarget(v.rt); R.clear(); R.render(map.scene, cam);
    });
    R.setRenderTarget(prevT);
    for (const o of hidden) o.visible = true;
    this.group.visible = true;
  }
  onLeave() {
    const sc = this.map.sun.shadow.camera;
    Object.assign(sc, { left: -90, right: 90, top: 90, bottom: -90 }); sc.updateProjectionMatrix();
  }
  light(map) {
    const night = map.city?.night ?? 0, day = 1 - night;
    map.hemi.color.set('#f6f7f9'); map.hemi.groundColor.set('#8c8a86'); map.hemi.intensity = 0.7 + day * 0.4;
    map.sun.color.set('#fff3e0'); map.sun.intensity = day * 2.8;
    const c = this.origin;
    map.sun.target.position.set(c.x, 0, c.z + D / 2);
    map.sun.position.set(c.x - 24, 15, c.z + D / 2 - 6);
    const sc = map.sun.shadow.camera;
    if (sc.right !== 16) { Object.assign(sc, { left: -16, right: 16, top: 16, bottom: -16 }); sc.updateProjectionMatrix(); }
    map.sun.shadow.normalBias = 0.02;
    map.scene.environmentIntensity = 0.55 + day * 0.2;
    map.renderer.toneMappingExposure = 1.0;
    if (map.scene.fog) { map.scene.fog.near = 400; map.scene.fog.far = 3000; }
    for (const l of this.fills) l.intensity = 2.5 + night * 5;
    this.bulbM.emissiveIntensity = 1.2 + night * 1.5;
    this.ledM.emissiveIntensity = 1.0 + night * 1.2;
  }
}

registerRoom(1, (map) => new WithStudyRoom(map));
