/* ────────────────────────────────────────────────────────────
   마이스페이스 (id 12) 실내 — 사용자가 보내 준 사진 2장을 참고
   · 앞쪽 LOUNGE ZONE: 짙은 나무 한옥 서까래 천장 · 흰 벽 · 흰 기둥 · 큰 창(짙은 나무 창턱)
     짙은 원목 테이블 2개 + 회색 가죽 의자(나무 다리) · 하얀 구슬 펜던트 등
   · 뒤쪽 FOCUS ZONE: 흰 방 · 다운라이트 · 둥근 벽등 3개 · 거울 · 유리 메모판
     양쪽 벽에 흰 둥근 칸막이 1인석 + 밝은 원목 책상 + 탄 색 가죽 의자 · 나무 바닥
   · 창밖은 들어올 때마다 실제 3D 지도를 1층 높이에서 찍어 보여 줌
   방은 지도 밖 (3000, 0, 600). 로컬: 입구 벽 z = 0, 안쪽 +z, 들어가서 볼 때 창은 오른쪽(-x)
   ──────────────────────────────────────────────────────────── */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Interior, registerRoom } from './interior.js';

const ORIGIN = new THREE.Vector3(3000, 0, 600);
const W = 4.6, D = 13, H = 3.0;
const DOOR_X = 2.6, DOOR = 0.6;
const ZONE = 6.4;                         // 라운지 / 포커스 존 경계 (z)
const GAP = { x0: -0.5, x1: 0.6 };        // 경계 벽의 문 구멍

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
const woodTex = (base, seed, plank = 64, gap = 'rgba(20,12,6,.5)') => canvasTex(512, 512, (g, w, h) => {
  const r = rng(seed);
  for (let y = 0; y < h; y += plank) {
    const k = 0.85 + r() * 0.3;
    g.fillStyle = `rgb(${base[0] * k | 0},${base[1] * k | 0},${base[2] * k | 0})`; g.fillRect(0, y, w, plank);
    for (let i = 0; i < 14; i++) { g.strokeStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,240,220'},${0.05 + r() * 0.08})`; g.lineWidth = 1 + r() * 2; g.beginPath(); const yy = y + r() * plank; g.moveTo(0, yy); for (let x = 0; x <= w; x += 32) g.lineTo(x, yy + Math.sin(x * 0.02 + i) * 2); g.stroke(); }
    g.fillStyle = gap; g.fillRect(0, y, w, 2);
  }
});
const floorTex = () => canvasTex(512, 512, (g, w, h) => {
  const r = rng(4);
  g.fillStyle = '#e8e6e1'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 3000; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '170,165,158' : '255,255,255'},${r() * 0.15})`; g.fillRect(r() * w, r() * h, 3, 3); }
  g.strokeStyle = 'rgba(160,155,148,.4)'; g.lineWidth = 2;
  for (let i = 0; i <= 2; i++) { g.beginPath(); g.moveTo(i * w / 2, 0); g.lineTo(i * w / 2, h); g.stroke(); g.beginPath(); g.moveTo(0, i * h / 2); g.lineTo(w, i * h / 2); g.stroke(); }
});

class MySpaceRoom extends Interior {
  constructor(map) {
    super(map, { origin: ORIGIN, W, D, H, DOOR, doorX: DOOR_X, mirror: false });
    this.spawnYaw = 0;
  }
  get name() { return '마이스페이스'; }

  build() {
    const G = this.group;
    const r = rng(17);
    const mat = (o) => new THREE.MeshStandardMaterial({ roughness: 0.8, ...o });
    const add = (geo, m, x, y, z, { cast = true, recv = true, rx = 0, ry = 0 } = {}) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, 0); o.castShadow = cast; o.receiveShadow = recv; G.add(o); return o; };
    const box = (w, h, d, m, x, y, z, o) => add(new THREE.BoxGeometry(w, h, d), m, x, y, z, o);
    const white = mat({ color: '#f2f0ec', roughness: 0.9 });
    const darkWood = mat({ map: woodTex([62, 42, 30], 3, 48), roughness: 0.7 });
    const lightWood = mat({ map: woodTex([214, 196, 168], 6, 64, 'rgba(120,100,70,.35)'), roughness: 0.55 });

    /* 바닥: 라운지는 밝은 타일, 포커스 존은 나무 */
    const tile = new THREE.MeshPhysicalMaterial({ map: floorTex(), roughness: 0.2, clearcoat: 0.6, clearcoatRoughness: 0.1 });
    tile.map.repeat.set(W * 2 / 1.2, ZONE / 1.2);
    add(new THREE.PlaneGeometry(W * 2, ZONE), tile, 0, 0, ZONE / 2, { rx: -Math.PI / 2, cast: false });
    const oakFloor = mat({ map: woodTex([196, 160, 116], 9, 40, 'rgba(90,60,30,.4)'), roughness: 0.5 });
    oakFloor.map.repeat.set(2.5, 2.5);
    add(new THREE.PlaneGeometry(W * 2, D - ZONE), oakFloor, 0, 0, (ZONE + D) / 2, { rx: -Math.PI / 2, ry: 0, cast: false });

    /* 라운지 천장: 짙은 나무 서까래 (한옥) · 가장자리는 흰 띠 */
    const ceilDark = mat({ map: darkWood.map, roughness: 0.8 });
    box(W * 2, 0.1, ZONE, ceilDark, 0, H + 0.25, ZONE / 2);
    for (let x = -W + 0.35; x < W; x += 0.42) box(0.13, 0.12, ZONE - 0.4, darkWood, x, H + 0.14, ZONE / 2);              // 서까래
    for (const z of [1.6, 4.6]) box(W * 2, 0.32, 0.34, darkWood, 0, H + 0.02, z);                                         // 굵은 보
    box(W * 2, 0.3, 0.3, darkWood, 0, H - 0.05, ZONE - 0.2);
    box(0.35, 0.25, ZONE, white, -W + 0.17, H - 0.05, ZONE / 2); box(0.35, 0.25, ZONE, white, W - 0.17, H - 0.05, ZONE / 2);
    // 포커스 존 천장: 흰 평천장 + 다운라이트
    box(W * 2, 0.1, D - ZONE, white, 0, H + 0.05, (ZONE + D) / 2);
    const dlM = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#fff6e8', emissiveIntensity: 1.5 });
    this.dlM = dlM;
    for (const x of [-2.2, 0.1, 2.2]) for (let z = ZONE + 1; z < D; z += 1.7) add(new THREE.CircleGeometry(0.07, 16), dlM, x, H - 0.001, z, { rx: Math.PI / 2, cast: false });

    /* 벽 */
    box(0.2, H + 0.3, D, white, W + 0.1, (H + 0.3) / 2, D / 2);            // 왼쪽 벽
    box(W * 2 + 0.4, H + 0.3, 0.2, white, 0, (H + 0.3) / 2, D + 0.1);      // 안쪽 벽
    // 앞 벽 (문 + 왼쪽 큰 창)
    const FW = { x0: -W + 0.4, x1: DOOR_X - DOOR - 0.3, y0: 0.5, y1: 2.6 };
    box(DOOR_X - DOOR - FW.x1, H + 0.3, 0.2, white, (FW.x1 + DOOR_X - DOOR) / 2, (H + 0.3) / 2, -0.1);
    box(W - DOOR_X - DOOR, H + 0.3, 0.2, white, (W + DOOR_X + DOOR) / 2, (H + 0.3) / 2, -0.1);
    box(DOOR * 2, H + 0.3 - 2.3, 0.2, white, DOOR_X, (H + 0.3 + 2.3) / 2, -0.1);
    box(FW.x0 + W, H + 0.3, 0.2, white, (-W + FW.x0) / 2, (H + 0.3) / 2, -0.1);
    box(FW.x1 - FW.x0, FW.y0, 0.2, darkWood, (FW.x0 + FW.x1) / 2, FW.y0 / 2, -0.1);
    box(FW.x1 - FW.x0, H + 0.3 - FW.y1, 0.2, white, (FW.x0 + FW.x1) / 2, (H + 0.3 + FW.y1) / 2, -0.1);
    add(new THREE.PlaneGeometry(DOOR * 2, 2.3), new THREE.MeshBasicMaterial({ color: '#dfe3e5' }), DOOR_X, 1.15, -0.7, { cast: false });
    // 오른쪽 창 벽 (-x): 라운지에는 큰 창 2칸 (흰 기둥 사이) · 포커스 존은 막힌 벽
    const RW = [[0.4, 3.0], [3.5, 6.0]];
    box(0.2, 0.55, ZONE, darkWood, -W - 0.1, 0.275, ZONE / 2);            // 짙은 나무 창턱
    box(0.45, 0.05, ZONE - 0.2, darkWood, -W + 0.12, 0.56, ZONE / 2);
    box(0.2, H + 0.3 - 2.65, ZONE, white, -W - 0.1, (H + 0.3 + 2.65) / 2, ZONE / 2);
    for (const [z0, z1] of [[0, RW[0][0]], [RW[0][1], RW[1][0]], [RW[1][1], ZONE]]) box(0.45, 2.1, z1 - z0, white, -W + 0.05, 0.55 + 1.05, (z0 + z1) / 2);   // 흰 기둥
    box(0.2, H + 0.3, D - ZONE, white, -W - 0.1, (H + 0.3) / 2, (ZONE + D) / 2);
    const glass = new THREE.MeshPhysicalMaterial({ color: '#eef4f6', roughness: 0.03, transparent: true, opacity: 0.1, depthWrite: false });
    for (const [z0, z1] of RW) add(new THREE.PlaneGeometry(z1 - z0, 2.05), glass, -W - 0.05, 1.6, (z0 + z1) / 2, { ry: Math.PI / 2, cast: false });
    add(new THREE.PlaneGeometry(FW.x1 - FW.x0, FW.y1 - FW.y0), glass, (FW.x0 + FW.x1) / 2, (FW.y0 + FW.y1) / 2, -0.02, { cast: false });
    // 경계 벽 (라운지 | 포커스 존) — 가운데 문 구멍
    box(GAP.x0 + W, H, 0.15, white, (-W + GAP.x0) / 2, H / 2, ZONE);
    box(W - GAP.x1, H, 0.15, white, (W + GAP.x1) / 2, H / 2, ZONE);
    box(GAP.x1 - GAP.x0, H - 2.2, 0.15, white, (GAP.x0 + GAP.x1) / 2, (H + 2.2) / 2, ZONE);
    const sign = mat({ map: canvasTex(512, 96, (g, w, h) => { g.fillStyle = '#f2f0ec'; g.fillRect(0, 0, w, h); g.fillStyle = '#2a2a2a'; g.font = '600 44px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('FOCUS ZONE', w / 2, h / 2); }), roughness: 0.6 });
    add(new THREE.PlaneGeometry(1.2, 0.22), sign, (GAP.x0 + GAP.x1) / 2, 2.45, ZONE - 0.08, { ry: Math.PI, cast: false });

    /* 라운지 가구: 짙은 원목 테이블 + 회색 가죽 의자 · 구슬 펜던트 */
    const chairs = [];
    const table = (cx, cz, lx, lz) => {
      box(lx, 0.06, lz, darkWood, cx, 0.75, cz);
      box(0.06, 0.72, lz, darkWood, cx - lx / 2 + 0.03, 0.36, cz); box(0.06, 0.72, lz, darkWood, cx + lx / 2 - 0.03, 0.36, cz);   // 판 다리
      box(0.32, 0.01, 0.1, mat({ color: '#2a2b2d', metalness: 0.6, roughness: 0.3 }), cx, 0.785, cz);                              // 매립 콘센트
      this.boxes.push([cx - lx / 2 - 0.05, cz - lz / 2 - 0.05, cx + lx / 2 + 0.05, cz + lz / 2 + 0.05]);
    };
    table(-1.5, 2.2, 2.2, 0.95); table(1.6, 4.1, 2.2, 0.95);
    for (const [cx, cz] of [[-1.5, 2.2], [1.6, 4.1]]) for (const dx of [-0.55, 0.55]) { chairs.push({ x: cx + dx, z: cz - 0.85, ry: 0, kind: 'lounge' }); chairs.push({ x: cx + dx, z: cz + 0.85, ry: Math.PI, kind: 'lounge' }); }
    const globe = new THREE.MeshStandardMaterial({ color: '#fffaf0', emissive: '#ffe9c8', emissiveIntensity: 1.1, roughness: 0.4 });
    this.globe = globe;
    for (const [x, z, y, rr] of [[-1.5, 2.2, 1.85, 0.2], [1.6, 4.1, 1.95, 0.24], [-3.4, 4.8, 2.2, 0.18]]) {
      add(new THREE.SphereGeometry(rr, 24, 16), globe, x, y, z, { cast: false });
      box(0.006, H - y - rr, 0.006, mat({ color: '#222' }), x, (H + y + rr) / 2, z, { cast: false });
    }

    /* 포커스 존: 흰 둥근 칸막이 1인석 (양쪽 벽) · 밝은 원목 책상 · 탄 가죽 의자 */
    const partG = (() => {
      const s = new THREE.Shape(); const L = 0.95, h = 1.25, rr = 0.3;
      s.moveTo(0, 0); s.lineTo(L, 0); s.lineTo(L, h - rr); s.quadraticCurveTo(L, h, L - rr, h); s.lineTo(0, h); s.closePath();
      return new THREE.ExtrudeGeometry(s, { depth: 0.025, bevelEnabled: false }).translate(0, 0, -0.0125);
    })();
    const partM = mat({ color: '#f7f6f3', roughness: 0.4 });
    const desk = (side) => {   // side: +1 왼쪽 벽(+x), -1 오른쪽 벽(-x)
      const wx = side * W;
      const z0 = ZONE + 0.6, n = 5, cell = 1.15;
      const dx = wx - side * 0.33;
      box(0.62, 0.035, n * cell, lightWood, dx, 0.74, z0 + n * cell / 2);
      box(0.04, 0.3, n * cell, lightWood, wx - side * 0.03, 0.9, z0 + n * cell / 2);                            // 벽쪽 나무 판
      for (let i = 0; i <= n; i++) { const p = add(partG, partM, wx, 0, z0 + i * cell); p.rotation.y = side > 0 ? Math.PI : 0; }   // 벽에서 방 안쪽으로 뻗음
      for (let i = 0; i < n; i++) {
        const zc = z0 + (i + 0.5) * cell;
        chairs.push({ x: wx - side * 1.05, z: zc, ry: side > 0 ? Math.PI / 2 : -Math.PI / 2, kind: 'focus' });
        box(0.03, 0.12, 0.08, mat({ color: '#fbfbf9' }), wx - side * 0.05, 1.0, zc + 0.35, { cast: false });   // 콘센트
      }
      this.boxes.push([Math.min(wx, dx - side * 0.36) - 0.05, z0 - 0.05, Math.max(wx, dx - side * 0.36) + 0.05, z0 + n * cell + 0.05]);
    };
    desk(1); desk(-1);
    // 안쪽 벽: 둥근 벽등 3개 · 거울 · 유리 메모판
    const lampM = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#fff4e2', emissiveIntensity: 1.6 });
    this.lampM = lampM;
    for (const x of [-2.2, -0.6, 1.0]) add(new THREE.CylinderGeometry(0.11, 0.11, 0.04, 24), lampM, x, 2.3, D - 0.03, { rx: Math.PI / 2, cast: false });
    add(new THREE.PlaneGeometry(0.7, 1.9), new THREE.MeshPhysicalMaterial({ color: '#c9d2d6', metalness: 1, roughness: 0.04, envMapIntensity: 1.8 }), -1.4, 1.15, D - 0.02, { ry: Math.PI, cast: false });
    add(new THREE.PlaneGeometry(0.75, 0.55), new THREE.MeshPhysicalMaterial({ color: '#f6f9fa', roughness: 0.1, transparent: true, opacity: 0.55 }), 0.4, 1.75, D - 0.03, { ry: Math.PI, cast: false });

    /* 의자 (인스턴스) */
    const leather = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6 });
    const chairG = mergeGeometries([
      new THREE.BoxGeometry(0.46, 0.08, 0.44).translate(0, 0.47, 0.02).toNonIndexed(),
      new THREE.CylinderGeometry(0.24, 0.24, 0.42, 20, 1, true, Math.PI * 0.62, Math.PI * 0.76).scale(1, 1, 0.6).translate(0, 0.72, 0.04).toNonIndexed(),
    ]);
    const legG = mergeGeometries([[-0.19, -0.17], [0.19, -0.17], [-0.19, 0.19], [0.19, 0.19]].map(([x, z]) => new THREE.CylinderGeometry(0.016, 0.012, 0.44, 8).rotateX(z * 0.3).rotateZ(-x * 0.25).translate(x, 0.22, z).toNonIndexed()));
    const seats = new THREE.InstancedMesh(chairG, new THREE.MeshStandardMaterial({ roughness: 0.6, side: THREE.DoubleSide }), chairs.length);
    const legs = new THREE.InstancedMesh(legG, mat({ color: '#4a2e1e', roughness: 0.5 }), chairs.length);
    const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1), E = new THREE.Euler(), C = new THREE.Color();
    chairs.forEach((c, i) => {
      const fry = c.ry + (r() - 0.5) * 0.2;
      E.set(0, fry, 0); Q.setFromEuler(E); M4.compose(V.set(c.x, 0, c.z), Q, S);
      seats.setMatrixAt(i, M4); legs.setMatrixAt(i, M4);
      seats.setColorAt(i, C.set(c.kind === 'lounge' ? '#5a5d62' : '#b08360'));
      this.chairs.push({ x: c.x, z: c.z, ry: fry, taken: null });
      this.circles.push([c.x, c.z, 0.24]);
    });
    for (const m of [seats, legs]) { m.castShadow = true; m.receiveShadow = true; G.add(m); }

    // 게시판 — 라운지 왼쪽 벽
    this.addBoard({ x: W - 0.03, z: 2.6, y: 1.6, ry: -Math.PI / 2, w: 1.7, h: 1.1 });

    // 벽 부딪힘
    this.solid(-W - 1, -2, -W + 0.3, D + 2);
    this.solid(W - 0.05, -2, W + 1, D + 2);
    this.solid(-W - 1, D - 0.05, W + 1, D + 2);
    this.solid(-W - 1, -2, DOOR_X - DOOR, 0.15);
    this.solid(DOOR_X + DOOR, -2, W + 1, 0.15);
    this.solid(-W - 1, ZONE - 0.1, GAP.x0, ZONE + 0.1);
    this.solid(GAP.x1, ZONE - 0.1, W + 1, ZONE + 0.1);

    // 창밖 풍경 판
    this.views = [];
    const view = (w, h, pos, ry) => {
      const rt = new THREE.WebGLRenderTarget(1536, Math.round(1536 * h / w), { type: THREE.HalfFloatType });
      const p = add(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: rt.texture }), pos.x, pos.y, pos.z, { ry, cast: false, recv: false });
      this.views.push({ rt, plane: p, aspect: w / h });
    };
    view(18, 8, new THREE.Vector3(-W - 6, 2.2, ZONE / 2), Math.PI / 2);
    view(12, 6, new THREE.Vector3(-1.5, 2.0, -6), 0);
    this.fills = [];
    for (const [x, z] of [[0, 2.5], [0, 9.5]]) { const l = new THREE.PointLight('#fff3e2', 3, 9, 1.6); l.position.set(x, H - 0.4, z); G.add(l); this.fills.push(l); }
  }

  npcPlan(npcs, seat) {
    const sat = (kind, tx, tz, mode, say) => { const c = seat(tx, tz); if (!c) return; npcs.add(kind, { x: c.x, z: c.z, ry: c.ry, mode, say, seated: true }); };
    sat('cat', -2.0, 1.4, 'type', '노트북 작업 중… 💻');
    sat('rabbit', 2.1, 4.9, 'read', '한옥 천장 너무 예뻐 🏠');
    sat('dog', W - 1.05, ZONE + 1.2, 'doze', 'zzZ… 집중이 안 돼…');
    sat('donut', -W + 1.05, ZONE + 3.5, 'read', '포커스 존은 조용히 🤫');
    npcs.add('penguin', { x: 0.1, z: 1.2, ry: 0, mode: 'wander', say: '뒤뚱… 커피 사러 가요 🐧', path: [[0.1, 1.2], [0.1, 5.4], [0.1, 9.5], [0.1, 12.2], [0.1, 9.5], [0.1, 5.4], [-0.4, 3.2], [0.1, 1.2]], solid: 0.3 });
  }

  onEnter(walker) {
    const map = this.map;
    const sf = map.city?.storefronts?.find((s) => s.id === 12);
    if (!sf) return;
    const G = sf.group;
    const hidden = [];
    const hide = (o) => { if (o && o.visible) { o.visible = false; hidden.push(o); } };
    hide(walker.model); hide(walker.trail); hide(map.guideMesh);
    for (const b of walker.beams || []) hide(b.beam);
    this.group.visible = false;
    const shots = [
      { from: new THREE.Vector3(0, 1.8, 1.4), to: new THREE.Vector3(-4, 2.2, 30) },                  // 오른쪽 창 = 앞쪽 거리
      { from: new THREE.Vector3(-sf.W / 2 - 1, 1.8, -1.5), to: new THREE.Vector3(-sf.W / 2 - 30, 2.4, 4) },   // 앞 창 = 옆 골목
    ];
    const R = map.renderer;
    const prevT = R.getRenderTarget();
    shots.forEach((s, i) => {
      const v = this.views[i];
      const cam = new THREE.PerspectiveCamera(52, v.aspect, 0.3, 2500);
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
    map.hemi.color.set('#f5f2ec'); map.hemi.groundColor.set('#6f655c'); map.hemi.intensity = 0.6 + day * 0.4;
    map.sun.color.set('#fff0da'); map.sun.intensity = day * 2.6;
    const c = this.origin;
    map.sun.target.position.set(c.x, 0, c.z + ZONE / 2);
    map.sun.position.set(c.x - 22, 14, c.z + ZONE / 2 - 8);
    const sc = map.sun.shadow.camera;
    if (sc.right !== 16) { Object.assign(sc, { left: -16, right: 16, top: 16, bottom: -16 }); sc.updateProjectionMatrix(); }
    map.sun.shadow.normalBias = 0.02;
    map.scene.environmentIntensity = 0.5 + day * 0.2;
    map.renderer.toneMappingExposure = 1.0;
    if (map.scene.fog) { map.scene.fog.near = 400; map.scene.fog.far = 3000; }
    for (const l of this.fills) l.intensity = 2.5 + night * 5;
    this.globe.emissiveIntensity = 0.9 + night * 1.2;
    this.dlM.emissiveIntensity = 1.3 + night;
    this.lampM.emissiveIntensity = 1.4 + night;
  }
}

registerRoom(12, (map) => new MySpaceRoom(map));
