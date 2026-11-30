/* ────────────────────────────────────────────────────────────
   가게 외관 — 추천 공간 건물(GLB 의 Spot_<id>)을 실제 사진처럼 다시 만든 건물로 바꿈
   스타벅스 성신여대정문점(id 7) · 스터디위드미 라운지(id 2) · 위드스터디 라운지(id 1) — 사용자가 보내 준 외관 사진을 참고
   · 1층: 검은 철제 틀 통유리 + 가운데 유리문 · 안쪽 따뜻한 조명 · 양쪽 베이지 기둥
   · 처마: 검은 천장에 작은 다운라이트
   · 간판 띠: 베이지 미장 + 초록 글자 간판 (로고 그림 없이 글자만) + 작은 지점 이름
   · 2층: 왼쪽 모서리가 둥근 통유리 띠
   · 3층: 둥근 모서리 베이지 벽 + 커피나무 가지 · 열매 부조 그림
   · 4층: 다른 가게 흰 간판들
   위치 · 방향은 GLB 건물 윤곽에서 계산 (입구 좌표 쪽이 앞면). 원래 건물은 숨기고, 부딪힘은 그대로.
   ──────────────────────────────────────────────────────────── */
import * as THREE from 'three';
import { drawBranch } from './interior.js';

export const STOREFRONTS = [7, 2, 1, 12];

function canvasTex(w, h, draw, { srgb = true } = {}) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

// GLB 건물 윤곽 → 앞면 기준 좌표틀 (가운데 앞, 오른쪽 u, 바깥 n, 폭 W, 깊이 D, 높이 H)
export function spotFrame(map, id) {
  const o = map.model?.getObjectByName(`Spot_${id}`);
  const gp = map.geo?.places.find((q) => q.id === id);
  if (!o || !gp?.door) return null;
  o.updateMatrixWorld(true);
  const p = o.geometry.attributes.position, v = new THREE.Vector3();
  const pts = [];
  let H = 0;
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); H = Math.max(H, v.y); pts.push([v.x, v.z]); }
  // 볼록 껍질
  const P = [...new Map(pts.map((q) => [q.map((x) => x.toFixed(2)).join(), q])).values()].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o2, a, b) => (a[0] - o2[0]) * (b[1] - o2[1]) - (a[1] - o2[1]) * (b[0] - o2[0]);
  const lo = [], up = [];
  for (const q of P) { while (lo.length > 1 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (const q of [...P].reverse()) { while (up.length > 1 && cross(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  const hull = lo.slice(0, -1).concat(up.slice(0, -1));
  const cx = hull.reduce((s, q) => s + q[0], 0) / hull.length, cz = hull.reduce((s, q) => s + q[1], 0) / hull.length;
  // 입구 쪽을 향한 변 = 앞면
  const [dx, dz] = gp.door;
  const want = new THREE.Vector2(dx - cx, dz - cz).normalize();
  let best = null, bs = -Infinity;
  for (let i = 0; i < hull.length; i++) {
    const a = hull[i], b = hull[(i + 1) % hull.length];
    const ex = b[0] - a[0], ez = b[1] - a[1], L = Math.hypot(ex, ez);
    if (L < 1.5) continue;
    let nx = ez / L, nz = -ex / L;
    if (nx * ((a[0] + b[0]) / 2 - cx) + nz * ((a[1] + b[1]) / 2 - cz) < 0) { nx = -nx; nz = -nz; }
    const sc = nx * want.x + nz * want.y + L * 0.02;
    if (sc > bs) { bs = sc; best = [nx, nz]; }
  }
  const n = new THREE.Vector2(best[0], best[1]);
  // 바깥(n)을 보는 사람의 오른쪽 = u
  const u = new THREE.Vector2(-n.y, n.x);
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const [x, z] of hull) { const a = (x - cx) * u.x + (z - cz) * u.y, b = (x - cx) * n.x + (z - cz) * n.y; x0 = Math.min(x0, a); x1 = Math.max(x1, a); z0 = Math.min(z0, b); z1 = Math.max(z1, b); }
  const W = x1 - x0, D = z1 - z0;
  const mid = (x0 + x1) / 2;
  const front = new THREE.Vector3(cx + u.x * mid + n.x * z1, 0, cz + u.y * mid + n.y * z1);
  return { obj: o, front, n, u, W, D, H, yaw: Math.atan2(n.x, n.y) };
}

// 가게마다 건물 윤곽 — 스터디위드미(id 2)는 GLB 의 Spot_2 가 실제 모퉁이 건물의 안쪽 일부라
// 지도 격자로 잰 모퉁이 건물 전체(서쪽 · 북쪽이 길)를 씀: x 89.9~97.1, z -49.6~-41.9, 높이 11m 건물을 덮음
export function frameFor(map, id) {
  // 마이스페이스(id 12): GLB 에 건물이 따로 없어서, 지도 격자로 잰 보문로34길 쪽 낮은 건물 자리 (x 29.6~37.9, z 15.9~22.8 · 북쪽이 앞)
  if (id === 12) return { obj: null, front: new THREE.Vector3(33.75, 0, 15.9), n: new THREE.Vector2(0, -1), u: new THREE.Vector2(1, 0), W: 8.3, D: 6.9, H: 4.0, yaw: Math.PI };
  const F = spotFrame(map, id);
  if (!F || (id !== 2 && id !== 1)) return F;
  // 위드스터디 라운지(id 1): 서쪽 보문로34가길에 8m 폭으로 면한 건물 (z -133.6~-125.4) — 뒤쪽 낮은 건물들까지 덮음
  if (id === 1) return { ...F, front: new THREE.Vector3(93.8, 0, -129.5), n: new THREE.Vector2(-1, 0), u: new THREE.Vector2(0, -1), W: 8.2, D: 18.6, H: 16, yaw: -Math.PI / 2 };
  return { ...F, front: new THREE.Vector3(89.9, 0, -45.75), n: new THREE.Vector2(-1, 0), u: new THREE.Vector2(0, -1), W: 7.7, D: 7.2, H: 10.9, yaw: -Math.PI / 2 };
}

/* ── 텍스처 ─────────────────────────────────────── */
const stuccoTex = (seed = 2, base = '#b8a487') => canvasTex(512, 512, (g, w, h) => {
  const r = rng(seed);
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '70,55,40' : '255,245,225'},${r() * 0.12})`; g.fillRect(r() * w, r() * h, 1.6, 1.6); }
  for (let i = 0; i < 60; i++) { const x = r() * w, y = r() * h, rr = 20 + r() * 60; const gr = g.createRadialGradient(x, y, 0, x, y, rr); gr.addColorStop(0, `rgba(90,70,50,${r() * 0.08})`); gr.addColorStop(1, 'rgba(90,70,50,0)'); g.fillStyle = gr; g.fillRect(x - rr, y - rr, rr * 2, rr * 2); }
  // 빗물 자국
  for (let i = 0; i < 14; i++) { const x = r() * w; const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(60,45,30,.0)'); gr.addColorStop(1, 'rgba(60,45,30,.07)'); g.fillStyle = gr; g.fillRect(x, 0, 2 + r() * 6, h); }
});
// 3층 부조: 베이지 벽 위 적갈색 커피나무 가지 · 열매 선 그림 (가로 9m × 세로 3.2m)
const reliefTex = () => canvasTex(2048, 720, (g, w, h) => {
  const r = rng(77);
  g.fillStyle = '#b9a588'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 16000; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '70,55,40' : '255,245,225'},${r() * 0.1})`; g.fillRect(r() * w, r() * h, 2, 2); }
  g.lineCap = 'round'; g.lineJoin = 'round';
  for (const [sx, sy, a, L, d] of [[0.03, 1.05, -1.2, 160, 4], [0.2, -0.05, 1.25, 150, 4], [0.38, 1.05, -1.6, 170, 4], [0.55, -0.05, 1.9, 150, 4], [0.7, 1.05, -1.3, 165, 4], [0.86, -0.05, 1.5, 150, 4], [0.97, 1.05, -2.0, 140, 3]]) {
    // 그림자(부조 아래쪽) → 선
    g.save(); g.translate(3, 4); g.strokeStyle = 'rgba(70,45,30,.35)'; drawBranch(g, w * sx, h * sy, a, L, d, rng(Math.round(sx * 1000)), 1.5); g.restore();
    g.strokeStyle = 'rgba(150,80,60,.8)'; drawBranch(g, w * sx, h * sy, a, L, d, rng(Math.round(sx * 1000)), 1.5);
    g.save(); g.translate(-1.5, -1.5); g.strokeStyle = 'rgba(240,225,200,.35)'; drawBranch(g, w * sx, h * sy, a, L, d, rng(Math.round(sx * 1000)), 1.5); g.restore();
  }
});
// 통유리 (2층) — 짙은 유리 + 반사 + 안쪽 천장 조명 점, 2.4m 마다 세로 틀
const glassTex = (bayM = 2.4, hM = 3.0) => canvasTex(512, 640, (g, w, h) => {
  const gr = g.createLinearGradient(0, 0, 0, h);
  gr.addColorStop(0, '#9fb3c2'); gr.addColorStop(0.35, '#4d5e6b'); gr.addColorStop(0.7, '#2c3741'); gr.addColorStop(1, '#3a4652');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
  // 비친 건물 · 하늘
  const r = rng(5);
  for (let i = 0; i < 6; i++) { g.fillStyle = `rgba(220,230,240,${0.05 + r() * 0.1})`; g.fillRect(r() * w, h * 0.05, 30 + r() * 120, h * (0.2 + r() * 0.4)); }
  g.fillStyle = 'rgba(255,255,255,.12)'; g.beginPath(); g.moveTo(w * 0.1, 0); g.lineTo(w * 0.45, 0); g.lineTo(w * 0.2, h); g.lineTo(-w * 0.1, h); g.fill();
  // 안쪽 천장 조명
  for (let x = 30; x < w; x += 70) { const gl = g.createRadialGradient(x, h * 0.12, 0, x, h * 0.12, 10); gl.addColorStop(0, 'rgba(255,240,210,.95)'); gl.addColorStop(1, 'rgba(255,240,210,0)'); g.fillStyle = gl; g.fillRect(x - 10, h * 0.12 - 10, 20, 20); }
  // 안쪽 선반 (사진처럼 가로선)
  g.fillStyle = 'rgba(200,170,130,.35)'; g.fillRect(0, h * 0.62, w, 6);
  // 틀
  g.fillStyle = '#16181b'; g.fillRect(0, 0, 10, h); g.fillRect(w - 6, 0, 6, h); g.fillRect(0, 0, w, 10); g.fillRect(0, h - 10, w, 10);
}, {});
// 1층 안쪽 (유리 너머로 보이는 매장) — 따뜻한 나무 · 조명
const shopInsideTex = () => canvasTex(1024, 512, (g, w, h) => {
  const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#2a1e17'); gr.addColorStop(0.45, '#5c3f2a'); gr.addColorStop(1, '#3a2a20');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
  const r = rng(9);
  // 나무 카운터 · 테이블
  g.fillStyle = '#c78a4f'; g.fillRect(0, h * 0.62, w * 0.45, h * 0.1);
  g.fillStyle = '#a06a3a'; g.fillRect(0, h * 0.72, w * 0.45, h * 0.28);
  for (let i = 0; i < 6; i++) { g.fillStyle = '#d29a5e'; g.fillRect(w * (0.5 + i * 0.08), h * 0.66, w * 0.05, 8); g.fillStyle = '#1d1512'; g.fillRect(w * (0.52 + i * 0.08), h * 0.68, 5, h * 0.3); }
  // 천장 조명
  for (let x = 20; x < w; x += 60) { const y = h * (0.08 + r() * 0.06); const gl = g.createRadialGradient(x, y, 0, x, y, 16); gl.addColorStop(0, 'rgba(255,235,200,1)'); gl.addColorStop(1, 'rgba(255,220,170,0)'); g.fillStyle = gl; g.fillRect(x - 16, y - 16, 32, 32); }
  // 진열대 · 상품
  for (let i = 0; i < 40; i++) { g.fillStyle = ['#c3202e', '#1f4d3b', '#e9e2d4', '#6a4a32'][i % 4]; g.fillRect(w * 0.78 + r() * w * 0.2, h * (0.3 + r() * 0.35), 10, 14); }
  // 사람 실루엣 몇
  g.fillStyle = 'rgba(20,14,10,.75)';
  for (const x of [0.3, 0.62, 0.7]) { g.beginPath(); g.arc(w * x, h * 0.45, 14, 0, 6.28); g.fill(); g.fillRect(w * x - 18, h * 0.47, 36, h * 0.25); }
});
// 간판 글자 (로고 그림 없이 글자만 · 초록 입체 글자 느낌)
const signTex = (main, sub) => canvasTex(2048, 360, (g, w, h) => {
  g.clearRect(0, 0, w, h);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '900 230px "Pretendard Variable", "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';
  const y = h * 0.4;
  g.fillStyle = 'rgba(20,15,10,.45)'; g.fillText(main, w / 2 + 10, y + 12, w - 60);             // 벽에 진 그림자
  g.fillStyle = '#0b3524'; for (let k = 1; k <= 6; k++) g.fillText(main, w / 2 + k, y + k, w - 60);   // 입체 글자 옆면
  g.fillStyle = '#0d7a45'; g.fillText(main, w / 2, y, w - 60);                                    // 앞면 (초록)
  g.strokeStyle = 'rgba(235,255,240,.9)'; g.lineWidth = 5; g.strokeText(main, w / 2, y, w - 60); // 흰 테두리
  if (sub) { g.font = '700 54px "Pretendard Variable", "Noto Sans KR", sans-serif'; g.fillStyle = '#1f6b45'; g.textAlign = 'right'; g.fillText(sub, w - 40, h * 0.88); }
});
const panelTex = (text, color) => canvasTex(512, 160, (g, w, h) => {
  g.fillStyle = '#f6f6f2'; g.fillRect(0, 0, w, h);
  g.fillStyle = color; g.font = '800 78px "Pretendard Variable", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2 + 4, w - 40);
  g.strokeStyle = '#d9d9d4'; g.lineWidth = 8; g.strokeRect(0, 0, w, h);
});

/* ── 건물 ───────────────────────────────────────── */
export function buildStorefront(city, id) {
  return (id === 2 ? buildStudyWithMe : id === 1 ? buildWithStudy : id === 12 ? buildMySpace : buildStarbucks)(city, id);
}
function buildStarbucks(city, id) {
  const map = city.map;
  const F = spotFrame(map, id);
  if (!F) return null;
  F.obj.visible = false;                        // 원래 상자 건물은 숨김 (부딪힘 격자는 그대로)
  const place = map.places.find((p) => p.id === id);
  const W = Math.max(7, F.W), D = Math.max(6, F.D), H = Math.max(15.6, F.H);
  const G = new THREE.Group();
  G.name = `Storefront_${id}`;
  G.position.copy(F.front);
  G.rotation.y = F.yaw;                         // 로컬 +z = 바깥(거리 쪽), +x = 거리에서 볼 때 오른쪽
  city.group.add(G);
  const mats = [];
  const RC = 2.6;                               // 왼쪽 앞 모서리 둥글기
  // 윤곽 모양 (로컬 x · 깊이) → 위로 밀어 올리는 띠
  const shape = (inset = 0, round = true) => {
    const s = new THREE.Shape();
    const x0 = -W / 2 + inset, x1 = W / 2 - inset, d0 = inset, d1 = D - inset;   // d: 앞(0) → 뒤(D)
    const r = round ? Math.max(0.2, RC - inset) : 0.001;
    s.moveTo(x1, d0); s.lineTo(x1, d1); s.lineTo(x0, d1); s.lineTo(x0, d0 + r);
    s.absarc(x0 + r, d0 + r, r, Math.PI, Math.PI * 1.5, false);
    s.lineTo(x1, d0);
    return s;
  };
  const band = (y0, y1, inset, side, cap = side, round = true) => {
    const geo = new THREE.ExtrudeGeometry(shape(inset, round), { depth: y1 - y0, bevelEnabled: false, curveSegments: 24 });
    geo.rotateX(Math.PI / 2);                 // shape (x, d) → (x, 0, d), 밀기 방향 +y 가 되게 아래에서 위로
    geo.translate(0, y1, 0);
    const m = new THREE.Mesh(geo, [cap, side]);
    m.scale.z = -1;                           // 깊이 d 를 로컬 -z (건물 안쪽) 로
    m.castShadow = m.receiveShadow = true;
    G.add(m);
    return m;
  };
  const stucco = new THREE.MeshStandardMaterial({ map: stuccoTex(), roughness: 0.95, side: THREE.DoubleSide });
  stucco.map.repeat.set(1 / 3, 1 / 3);
  const relief = new THREE.MeshStandardMaterial({ map: reliefTex(), roughness: 0.92, side: THREE.DoubleSide });
  relief.map.repeat.set(1 / 9, 1 / 3.2);
  relief.map.offset.set(0, (3.1 - 1) / 3.2);       // 띠 아래쪽에서 그림이 시작되게 (돌출 UV 의 v = y - y1 + 1)
  relief.bumpMap = relief.map; relief.bumpScale = 1.5;
  const glass2 = new THREE.MeshPhysicalMaterial({ map: glassTex(), roughness: 0.08, metalness: 0.35, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.4, emissive: '#ffffff', emissiveMap: null, emissiveIntensity: 0, side: THREE.DoubleSide });
  glass2.map.repeat.set(1 / 2.4, 1 / 3.2);
  glass2.map.offset.set(0, (3.1 - 1) / 3.2);
  glass2.emissiveMap = glass2.map; mats.push([glass2, 0, 0.45]);
  const dark = new THREE.MeshStandardMaterial({ color: '#1b1c1f', roughness: 0.6 });
  const metal = new THREE.MeshStandardMaterial({ color: '#141518', roughness: 0.35, metalness: 0.7 });

  // 1층 — 베이지 기둥 (양 끝) + 안쪽 매장 + 통유리 + 문
  const fl1 = 4.3;
  const pierL = 0.9, pierR = 1.2;
  const pier = (x, w) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, fl1, 0.6), stucco); b.position.set(x, fl1 / 2, -0.3); b.castShadow = b.receiveShadow = true; G.add(b); };
  pier(-W / 2 + pierL / 2, pierL); pier(W / 2 - pierR / 2, pierR);
  // 옆 · 뒤 벽 (1층)
  const side1 = new THREE.Mesh(new THREE.BoxGeometry(W - 0.02, fl1, D - 0.6), stucco); side1.position.set(0, fl1 / 2, -0.6 - (D - 0.6) / 2); side1.castShadow = side1.receiveShadow = true; G.add(side1);
  const gx0 = -W / 2 + pierL, gx1 = W / 2 - pierR, gw = gx1 - gx0, gcx = (gx0 + gx1) / 2;
  const inside = new THREE.MeshStandardMaterial({ map: shopInsideTex(), emissive: '#ffffff', emissiveMap: null, emissiveIntensity: 0.0, roughness: 0.8 });
  inside.emissiveMap = inside.map; mats.push([inside, 0.35, 0.9]);
  const back = new THREE.Mesh(new THREE.PlaneGeometry(gw, fl1), inside); back.position.set(gcx, fl1 / 2, -0.58); G.add(back);
  const pane = new THREE.MeshPhysicalMaterial({ color: '#cfdde6', roughness: 0.04, metalness: 0.1, transparent: true, opacity: 0.28, envMapIntensity: 1.6, depthWrite: false });
  const gl = new THREE.Mesh(new THREE.PlaneGeometry(gw, fl1 - 0.25), pane); gl.position.set(gcx, (fl1 - 0.25) / 2 + 0.12, -0.32); G.add(gl);
  // 철제 틀: 아래 · 위 가로대 + 세로대 (문 양옆)
  const bar = (w, h, x, y, z = -0.3) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.09), metal); b.position.set(x, y, z); b.castShadow = true; G.add(b); };
  bar(gw, 0.12, gcx, 0.06); bar(gw, 0.12, gcx, fl1 - 0.12); bar(gw, 0.06, gcx, fl1 - 0.62);
  const doorW = 1.9, doorX = gcx + gw * 0.12;
  for (const x of [gx0 + 0.04, doorX - doorW / 2, doorX, doorX + doorW / 2, gx1 - 0.04, gx0 + (doorX - doorW / 2 - gx0) / 2]) bar(0.09, fl1, x, fl1 / 2);
  // 유리문 손잡이 (긴 세로 막대) · 문 위 하얀 문패
  for (const s of [-1, 1]) { const h = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.2, 8), new THREE.MeshStandardMaterial({ color: '#d8dadc', metalness: 1, roughness: 0.25 })); h.position.set(doorX + s * 0.14, 1.15, -0.22); G.add(h); }
  const doorSign = new THREE.Mesh(new THREE.CircleGeometry(0.17, 24), new THREE.MeshStandardMaterial({ color: '#3fb5c8', roughness: 0.5 })); doorSign.position.set(doorX - 0.48, 1.45, -0.26); G.add(doorSign);
  // 처마 (검은 천장 + 다운라이트)
  const soffit = new THREE.Mesh(new THREE.BoxGeometry(W, 0.2, 0.9), dark); soffit.position.set(0, fl1 + 0.1, -0.35); soffit.castShadow = true; G.add(soffit);
  const dl = new THREE.MeshStandardMaterial({ color: '#fff4dd', emissive: '#ffe4b8', emissiveIntensity: 0.6 });
  mats.push([dl, 0.6, 3]);
  for (let x = -W / 2 + 1.2; x < W / 2 - 0.8; x += 2.2) { const d = new THREE.Mesh(new THREE.CircleGeometry(0.09, 16), dl); d.rotation.x = Math.PI / 2; d.position.set(x, fl1 - 0.005, -0.2); G.add(d); }
  // 간판 띠 (둥근 모서리) + 글자
  band(fl1 + 0.2, 6.3, 0, stucco);
  const main = '스타벅스 커피';
  const sub = place ? place.name : '';
  const sm = new THREE.MeshStandardMaterial({ map: signTex(main, sub), transparent: true, roughness: 0.4, emissive: '#ffffff', emissiveIntensity: 0, depthWrite: false });
  sm.emissiveMap = sm.map; mats.push([sm, 0.12, 0.9]);
  // 둥근 모서리 앞쪽 평평한 부분에만
  const sx0 = -W / 2 + RC - 0.5, sx1 = W / 2 - 0.15, sw = sx1 - sx0;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(sw, sw * 360 / 2048), sm); sign.position.set((sx0 + sx1) / 2, 5.35, 0.03); G.add(sign);
  // 2층 통유리 (둥근 모서리, 살짝 들어감)
  band(6.3, 9.4, 0.25, glass2, dark);
  // 2층 위 · 아래 테두리
  band(9.4, 9.7, -0.05, stucco);
  // 3층 부조 벽
  band(9.7, 12.8, 0, relief, stucco);
  // 4층: 창 띠 + 흰 간판들 (다른 가게)
  band(12.8, H, 0.05, stucco);
  const w4 = new THREE.MeshPhysicalMaterial({ map: glassTex(), roughness: 0.1, metalness: 0.3, clearcoat: 1, envMapIntensity: 1.2 });
  w4.map.repeat.set(1, 1);
  const win4 = new THREE.Mesh(new THREE.PlaneGeometry(W - RC - 0.5, 1.4), w4); win4.position.set((RC - 0.5) / 2 + 0.05, 13.9, 0.02); G.add(win4);
  const pnl = [['PC', '#e2574c'], ['HAIR', '#3a3a3a'], ['HAPPY', '#2f8f6a']];
  pnl.forEach(([t, c], i) => { const p = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.75, 0.12), [dark, dark, dark, dark, new THREE.MeshStandardMaterial({ map: panelTex(t, c), roughness: 0.5 }), dark]); p.position.set(-W / 2 + RC + 0.4 + i * ((W - RC - 1.0) / 2.6), H - 0.5, 0.1); p.scale.x = Math.min(1, (W - RC - 0.8) / 6.6); p.castShadow = true; G.add(p); });
  // 옥상 난간
  band(H, H + 0.25, 0.05, stucco);
  // 앞 인도 위 상자 몇 개 (사진처럼) — 작은 소품
  const box = new THREE.MeshStandardMaterial({ color: '#c8a77a', roughness: 0.95 });
  const b1 = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.45, 0.4), box); b1.position.set(doorX - doorW / 2 - 0.9, 0.22, 0.4); b1.rotation.y = 0.2; b1.castShadow = true; G.add(b1);
  const b2 = b1.clone(); b2.position.y = 0.66; b2.scale.setScalar(0.8); b2.rotation.y = -0.1; G.add(b2);
  // 노란 주의 표지판
  const caution = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.65, 4, 1, true), new THREE.MeshStandardMaterial({ color: '#f2c230', roughness: 0.5, side: THREE.DoubleSide }));
  caution.position.set(doorX + doorW / 2 + 0.25, 0.33, 0.2); caution.rotation.y = Math.PI / 4; G.add(caution);
  G.updateMatrixWorld(true);
  const door = G.localToWorld(new THREE.Vector3(doorX, 0, 1.3)).setY(0);   // 유리문 바로 앞 인도
  return { id, group: G, mats, frame: F, door };
}

/* ── 스터디위드미 라운지 건물 (id 2) ─────────────────────
   사진: 3층 모퉁이 건물 · 크림색 벽
   · 왼쪽 면(서쪽, 보문로34가길): 1층 샌드위치 가게(초록 띠 · 갈색 차양) · 주황 틀 가게 · 건물 입구(세로 간판)
     2층 짙은 유리창 2개 · 3층 흰 틀 창 2개
   · 앞면(남쪽): 1층 유리 가게 + 짙은 차양 · 2층 큰 짙은 유리 · 흰 큰 간판 띠 · 3층 유리 띠 · 옥상 「Study with ME」 간판
   가게 이름은 사진에 보이는 글자만 일반 글꼴로 */
const textTex = (w, h, text, { bg = '#ffffff', fg = '#1a1a1a', font = '800 120px "Pretendard Variable", "Noto Sans KR", sans-serif', vertical = false, border = null, align = 'center' } = {}) => canvasTex(w, h, (g) => {
  if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); }
  if (border) { g.strokeStyle = border; g.lineWidth = Math.max(6, h * 0.06); g.strokeRect(0, 0, w, h); }
  g.fillStyle = fg; g.font = font; g.textAlign = align; g.textBaseline = 'middle';
  if (vertical) { const ch = [...text]; const step = h / (ch.length + 1); ch.forEach((c, i) => g.fillText(c, w / 2, step * (i + 1), w - 8)); }
  else g.fillText(text, align === 'center' ? w / 2 : w * 0.06, h / 2 + 4, w - 24);
});
const blindTex = () => canvasTex(256, 512, (g, w, h) => {
  // 유리 너머 내려진 나무 블라인드
  g.fillStyle = '#2f3438'; g.fillRect(0, 0, w, h);
  for (let y = 0; y < h * 0.55; y += 10) { g.fillStyle = y % 20 ? '#b98a52' : '#a87a46'; g.fillRect(0, y, w, 7); }
  const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, 'rgba(255,255,255,.18)'); gr.addColorStop(0.5, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  g.fillStyle = '#e9e6dc'; g.fillRect(0, 0, w, 8); g.fillRect(0, h - 8, w, 8); g.fillRect(0, 0, 8, h); g.fillRect(w - 8, 0, 8, h);
});
function buildStudyWithMe(city, id) {
  const map = city.map;
  const F = frameFor(map, id);
  if (!F) return null;
  F.obj.visible = false;
  const W = F.W, D = F.D, H = F.H;
  const G = new THREE.Group();
  G.name = `Storefront_${id}`;
  G.position.copy(F.front);
  G.rotation.y = F.yaw;                 // 로컬 +z = 앞면 바깥(서쪽 보문로34가길), -x 쪽 옆면 = 북쪽 면 (사진 왼쪽)
  city.group.add(G);
  const mats = [];
  const cream = new THREE.MeshStandardMaterial({ map: stuccoTex(4, '#e6dab9'), roughness: 0.93 });
  cream.map.repeat.set(1 / 3, 1 / 3);
  const stone = new THREE.MeshStandardMaterial({ color: '#8f8b84', roughness: 0.9 });
  const frame = new THREE.MeshStandardMaterial({ color: '#2a2b2e', roughness: 0.45, metalness: 0.5 });
  const white = new THREE.MeshStandardMaterial({ color: '#f1efe8', roughness: 0.7 });
  const add = (geo, m, x, y, z, ry = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.y = ry; o.castShadow = o.receiveShadow = true; G.add(o); return o; };
  const box = (w, h, d, m, x, y, z) => add(new THREE.BoxGeometry(w, h, d), m, x, y, z);
  // 앞면(남, z=0)에 붙는 판: 가운데 x, 아래 y0 · 위 y1, 앞으로 off
  const S = (x0, x1, y0, y1, m, off = 0.03) => add(new THREE.PlaneGeometry(x1 - x0, y1 - y0), m, (x0 + x1) / 2, (y0 + y1) / 2, off);
  // 서쪽 면(x=-W/2)에 붙는 판: z0(앞) → z1(뒤, 음수)
  const Wp = (z0, z1, y0, y1, m, off = 0.03) => add(new THREE.PlaneGeometry(Math.abs(z1 - z0), y1 - y0), m, -W / 2 - off, (y0 + y1) / 2, (z0 + z1) / 2, -Math.PI / 2);
  // 몸통
  box(W, H, D, cream, 0, H / 2, -D / 2);
  // 층 사이 가로 띠 (돌출)
  for (const y of [3.65, 7.05]) { box(W + 0.16, 0.18, 0.12, cream, 0, y, 0.06); add(new THREE.BoxGeometry(0.12, 0.18, D + 0.16), cream, -W / 2 - 0.06, y, -D / 2); }
  // 옥상 난간 · 계단실
  box(W + 0.1, 0.45, 0.2, cream, 0, H + 0.22, -0.1); add(new THREE.BoxGeometry(0.2, 0.45, D), cream, -W / 2 + 0.1, H + 0.22, -D / 2);
  box(1.8, 2.4, 2.4, cream, W / 2 - 1.1, H + 1.2, -D + 1.4);
  // 아래 돌 띠
  S(-W / 2, W / 2, 0, 0.32, stone, 0.02); Wp(0, -D, 0, 0.32, stone, 0.02);

  // ── 앞면(남) ──
  const glassM = (rep = 1) => { const m = new THREE.MeshPhysicalMaterial({ map: glassTex(), roughness: 0.08, metalness: 0.35, clearcoat: 1, envMapIntensity: 1.3, emissive: '#ffffff', emissiveIntensity: 0 }); m.emissiveMap = m.map; m.map.repeat.set(rep, 1); mats.push([m, 0, 0.4]); return m; };
  // 1층 유리 가게 + 짙은 차양 + 타원 간판
  S(-W / 2 + 0.35, W / 2 - 0.3, 0.32, 2.95, glassM(2));
  for (const x of [-W / 2 + 0.35, -0.2, W / 2 - 0.3]) box(0.08, 2.65, 0.08, frame, x, 1.62, 0.06);
  box(W - 0.6, 0.08, 0.08, frame, 0, 2.95, 0.06);
  const awn = box(W - 0.4, 0.06, 1.0, new THREE.MeshStandardMaterial({ color: '#3b2b22', roughness: 0.8 }), 0, 3.05, 0.5); awn.rotation.x = 0.22;
  S(-1.8, 1.4, 3.15, 3.6, new THREE.MeshStandardMaterial({ map: canvasTex(512, 72, (g, w, h) => { g.fillStyle = '#2b2622'; g.fillRect(0, 0, w, h); g.strokeStyle = '#d9b45a'; g.lineWidth = 6; g.beginPath(); g.ellipse(w * 0.5, h / 2, w * 0.2, h * 0.36, 0, 0, Math.PI * 2); g.stroke(); }), roughness: 0.6 }), 0.04);
  // 2층 큰 짙은 유리 (블라인드 살짝)
  S(-W / 2 + 0.25, W / 2 - 0.25, 3.9, 6.45, glassM(2));
  for (const x of [-W / 2 + 0.25, 0, W / 2 - 0.25]) box(0.07, 2.55, 0.07, frame, x, 5.17, 0.05);
  // 흰 큰 간판 띠 (사진에 보이는 글자)
  const bigSign = new THREE.MeshStandardMaterial({ map: textTex(1536, 300, '성신파마', { font: '900 210px "Pretendard Variable", "Noto Sans KR", sans-serif', fg: '#262626' }), roughness: 0.6, emissive: '#ffffff', emissiveIntensity: 0 });
  bigSign.emissiveMap = bigSign.map; mats.push([bigSign, 0.05, 0.7]);
  box(W + 0.3, 1.35, 0.3, white, 0.1, 7.75, 0.15).material = [white, white, white, white, bigSign, white];
  // 3층 유리 띠 (알루미늄 틀)
  S(-W / 2 + 0.2, W / 2 - 0.2, 8.55, 10.1, glassM(3));
  for (const x of [-W / 2 + 0.2, -W / 6, W / 6, W / 2 - 0.2]) box(0.06, 1.55, 0.07, new THREE.MeshStandardMaterial({ color: '#c9ccce', metalness: 0.8, roughness: 0.3 }), x, 9.32, 0.05);
  // 옥상 「Study with ME」 간판
  const swm = new THREE.MeshStandardMaterial({ map: textTex(1536, 320, 'Study with ME', { font: 'italic 600 170px "Segoe Script", "Brush Script MT", "Comic Sans MS", cursive', fg: '#1d1d1d' }), roughness: 0.6, emissive: '#ffffff', emissiveIntensity: 0 });
  swm.emissiveMap = swm.map; mats.push([swm, 0.05, 0.85]);
  const top = box(W * 0.62, 1.2, 0.25, white, W * 0.19 + 0.1, H + 0.95, 0.08); top.material = [white, white, white, white, swm, white];

  // ── 서쪽 면 (거리, 사진 왼쪽) ──
  // 샌드위치 가게: 초록 띠 + 갈색 차양 + 유리
  const k = D / 7.5;                    // 옆면 길이에 맞춰 가게 폭 줄이기
  const z = (v) => v * k;
  Wp(z(-0.45), z(-3.6), 0.32, 2.75, glassM(1.5));
  const green = new THREE.MeshStandardMaterial({ map: textTex(1024, 180, 'SANDWICH HOUSE', { bg: '#2f6b4f', fg: '#f4f1e6', font: '800 110px "Pretendard Variable", sans-serif' }), roughness: 0.6, emissive: '#ffffff', emissiveIntensity: 0 });
  green.emissiveMap = green.map; mats.push([green, 0, 0.6]);
  Wp(z(-0.45), z(-3.6), 2.95, 3.55, green, 0.06);
  const awnW = add(new THREE.BoxGeometry(0.9, 0.05, 3.1 * k), new THREE.MeshStandardMaterial({ color: '#5a2f24', roughness: 0.8 }), -W / 2 - 0.45, 2.82, z(-2.02)); awnW.rotation.z = -0.25;
  // 칠판 입간판 두 개
  for (const zz of [-1.4, -2.2]) { const a = add(new THREE.BoxGeometry(0.05, 0.9, 0.55), new THREE.MeshStandardMaterial({ color: '#1e2421', roughness: 0.9 }), -W / 2 - 0.7, 0.45, z(zz)); a.rotation.z = 0.12; }
  // 주황 틀 가게
  const orange = new THREE.MeshStandardMaterial({ color: '#ec7a2f', roughness: 0.55 });
  Wp(z(-3.8), z(-6.1), 0.32, 2.95, glassM(1));
  for (const [z0, z1, y0, y1] of [[-3.75, -3.95, 0.3, 3.5], [-5.95, -6.15, 0.3, 3.5], [-3.75, -6.15, 2.95, 3.5]]) add(new THREE.BoxGeometry(0.16, y1 - y0, Math.abs(z(z1) - z(z0))), orange, -W / 2 - 0.08, (y0 + y1) / 2, (z(z0) + z(z1)) / 2);
  const better = new THREE.MeshStandardMaterial({ map: textTex(512, 128, 'better 232', { bg: '#ec7a2f', fg: '#ffffff', font: '800 76px "Pretendard Variable", sans-serif' }), roughness: 0.55, emissive: '#ffffff', emissiveIntensity: 0 });
  better.emissiveMap = better.map; mats.push([better, 0, 0.6]);
  Wp(z(-3.95), z(-5.95), 3.0, 3.45, better, 0.17);
  // 건물 입구 (3층 스터디카페로 올라가는 문) + 세로 간판
  const doorZ = z(-6.75);
  Wp(doorZ + 0.45, doorZ - 0.45, 0.05, 2.35, new THREE.MeshPhysicalMaterial({ color: '#1f2a30', roughness: 0.1, metalness: 0.4, clearcoat: 1 }), 0.02);
  for (const z of [doorZ + 0.48, doorZ - 0.48]) add(new THREE.BoxGeometry(0.08, 2.4, 0.07), frame, -W / 2 - 0.04, 1.2, z);
  const vsign = new THREE.MeshStandardMaterial({ map: textTex(128, 640, '스터디위드미3F', { vertical: true, font: '800 64px "Pretendard Variable", sans-serif', fg: '#1b1b1b' }), roughness: 0.6, emissive: '#ffffff', emissiveIntensity: 0 });
  vsign.emissiveMap = vsign.map; mats.push([vsign, 0.05, 0.8]);
  add(new THREE.BoxGeometry(0.1, 2.0, 0.42), [white, white, white, white, white, white], -W / 2 - 0.1, 1.5, doorZ + 0.8);
  Wp(doorZ + 0.6, doorZ + 1.0, 0.5, 2.5, vsign, 0.16);
  // 2층 짙은 유리창 (안쪽 블라인드)
  const blindM = new THREE.MeshStandardMaterial({ map: blindTex(), roughness: 0.2, metalness: 0.3, emissive: '#ffffff', emissiveIntensity: 0 });
  blindM.emissiveMap = blindM.map; mats.push([blindM, 0, 0.35]);
  for (const [z0, z1] of [[z(-0.9), z(-3.4)], [z(-3.9), z(-6.6)]]) { Wp(z0, z1, 3.95, 6.35, blindM); add(new THREE.BoxGeometry(0.12, 0.08, Math.abs(z1 - z0) + 0.1), cream, -W / 2 - 0.06, 3.9, (z0 + z1) / 2); }
  // 3층 흰 틀 창 (작은 창 2개) — 스터디카페 층
  for (const [z0, z1] of [[z(-1.2), z(-2.6)], [z(-4.4), z(-5.8)]]) {
    Wp(z0, z1, 8.1, 9.7, blindM, 0.02);
    for (const z of [z0, z1, (z0 + z1) / 2]) add(new THREE.BoxGeometry(0.08, 1.6, 0.08), white, -W / 2 - 0.05, 8.9, z);
    add(new THREE.BoxGeometry(0.22, 0.08, Math.abs(z1 - z0) + 0.2), white, -W / 2 - 0.1, 8.05, (z0 + z1) / 2);
    add(new THREE.BoxGeometry(0.1, 0.08, Math.abs(z1 - z0)), white, -W / 2 - 0.05, 9.7, (z0 + z1) / 2);
  }
  // 모퉁이 인도의 검은 말뚝 두 개
  for (const [x, z] of [[W / 2 - 1.2, 1.5], [-W / 2 + 2.6, 1.7]]) add(new THREE.CylinderGeometry(0.09, 0.11, 0.85, 12), new THREE.MeshStandardMaterial({ color: '#1b1b1c', roughness: 0.5 }), x, 0.42, z);
  G.updateMatrixWorld(true);
  const door = G.localToWorld(new THREE.Vector3(-W / 2 - 1.1, 0, doorZ)).setY(0);   // 건물 입구 앞 인도
  return { id, group: G, mats, frame: F, door, W, D, H };
}

/* ── 위드스터디 라운지 건물 (id 1) ──────────────────────
   사진: 5층 건물 · 위층 앞면은 짙은 녹슨 철판(코르텐) 큰 판 + 오른쪽 주황 녹슨 판(크롬 테두리) + 사이의 유리 계단실
   · 1~2층 사이 거울 같은 크롬 띠 · 그 위 실외기 두 대
   · 1층: 크림색 간판 띠(위드 스터디 라운지) · 짙은 차양 · 통유리 · 화강암 계단 · 오른쪽 검은 「WITH」 간판
   위층 큰 글자는 사진에 보이는 글자만 일반 글꼴로 (로고 그림 없이) */
const cortenTex = (base, seed, rust = 1) => canvasTex(512, 1024, (g, w, h) => {
  const r = rng(seed);
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 260; i++) { const x = r() * w, y = r() * h, rr = 10 + r() * 70; const gr = g.createRadialGradient(x, y, 0, x, y, rr); const c = r() < 0.5 ? '150,80,40' : '40,25,18'; gr.addColorStop(0, `rgba(${c},${(0.1 + r() * 0.25) * rust})`); gr.addColorStop(1, `rgba(${c},0)`); g.fillStyle = gr; g.fillRect(x - rr, y - rr, rr * 2, rr * 2); }
  for (let i = 0; i < 12000; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '20,12,8' : '190,110,60'},${r() * 0.15})`; g.fillRect(r() * w, r() * h, 2, 2); }
  // 판 이음매 (1.2m × 2.4m 판 — 텍스처 한 장 = 2.4m × 4.8m)
  g.strokeStyle = 'rgba(15,10,8,.55)'; g.lineWidth = 3;
  for (let x = 0; x <= w; x += w / 2) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
  for (let y = 0; y <= h; y += h / 2) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  // 빗물 줄
  for (let i = 0; i < 30; i++) { const x = r() * w; const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(20,12,8,.25)'); gr.addColorStop(1, 'rgba(20,12,8,0)'); g.fillStyle = gr; g.fillRect(x, 0, 2 + r() * 4, h * (0.3 + r() * 0.7)); }
});
function buildWithStudy(city, id) {
  const map = city.map;
  const F = frameFor(map, id);
  if (!F) return null;
  F.obj.visible = false;
  const W = F.W, D = F.D, H = F.H;
  const G = new THREE.Group();
  G.name = `Storefront_${id}`;
  G.position.copy(F.front);
  G.rotation.y = F.yaw;                 // 로컬 +z = 앞면 바깥(서쪽 거리) · 거리에서 볼 때 오른쪽 = +x
  city.group.add(G);
  const mats = [];
  const add = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; G.add(o); return o; };
  const box = (w, h, d, m, x, y, z) => add(new THREE.BoxGeometry(w, h, d), m, x, y, z);
  const em = (m, d, n) => { m.emissiveMap = m.map; m.emissive = new THREE.Color('#ffffff'); m.emissiveIntensity = d; mats.push([m, d, n]); return m; };
  // 몸통 (옆 · 뒤는 회색 콘크리트)
  box(W, H, D, new THREE.MeshStandardMaterial({ map: stuccoTex(6, '#6f6a64'), roughness: 0.95 }), 0, H / 2, -D / 2);
  // 화강암 계단 두 단
  const granite = new THREE.MeshStandardMaterial({ color: '#2a2a2c', roughness: 0.4, metalness: 0.1 });
  box(W, 0.15, 1.0, granite, 0, 0.075, 0.5); box(W, 0.15, 0.55, granite, 0, 0.225, 0.27);
  // 1층 통유리 (안쪽 밝은 스터디 공간이 비침)
  const glass1 = em(new THREE.MeshPhysicalMaterial({ map: canvasTex(512, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#dfe6ea'); gr.addColorStop(0.55, '#c9d2d6'); gr.addColorStop(1, '#8e979b');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(0, h * 0.42, w, h * 0.58);           // 반투명 시트지
    for (let x = 30; x < w; x += 70) { g.fillStyle = 'rgba(214,180,130,.7)'; g.fillRect(x, h * 0.45, 40, h * 0.2); }
    g.fillStyle = 'rgba(255,255,255,.25)'; g.beginPath(); g.moveTo(w * 0.1, 0); g.lineTo(w * 0.3, 0); g.lineTo(w * 0.15, h); g.lineTo(-w * 0.05, h); g.fill();
  }), roughness: 0.08, metalness: 0.2, clearcoat: 1, envMapIntensity: 1.3 }), 0.15, 0.6);
  const sx0 = -W / 2 + 0.5, sx1 = W / 2 - 1.9;
  add(new THREE.PlaneGeometry(sx1 - sx0, 2.4), glass1, (sx0 + sx1) / 2, 1.5, 0.02);
  const fr = new THREE.MeshStandardMaterial({ color: '#c5c8ca', metalness: 0.85, roughness: 0.25 });
  for (let i = 0; i <= 4; i++) box(0.06, 2.4, 0.06, fr, sx0 + (sx1 - sx0) * i / 4, 1.5, 0.05);
  box(sx1 - sx0, 0.06, 0.06, fr, (sx0 + sx1) / 2, 2.7, 0.05);
  // 크림색 간판 띠 + 짙은 차양
  const signM = em(new THREE.MeshStandardMaterial({ map: canvasTex(1536, 220, (g, w, h) => {
    g.fillStyle = '#efe9da'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#2b2b2b'; g.textAlign = 'right'; g.textBaseline = 'middle';
    g.font = '800 64px "Pretendard Variable", "Noto Sans KR", sans-serif'; g.fillText('위드 스터디 라운지', w - 60, h * 0.4);
    g.font = '700 30px "Pretendard Variable", sans-serif'; g.fillText('WITH STUDY LOUNGE', w - 60, h * 0.74);
  }), roughness: 0.6 }), 0.05, 0.75);
  box(sx1 - sx0 + 0.4, 0.85, 0.2, new THREE.MeshStandardMaterial({ color: '#efe9da', roughness: 0.6 }), (sx0 + sx1) / 2, 3.15, 0.1).material = [new THREE.MeshStandardMaterial({ color: '#efe9da' }), new THREE.MeshStandardMaterial({ color: '#efe9da' }), new THREE.MeshStandardMaterial({ color: '#efe9da' }), new THREE.MeshStandardMaterial({ color: '#efe9da' }), signM, new THREE.MeshStandardMaterial({ color: '#efe9da' })];
  const awn = box(sx1 - sx0 + 0.3, 0.05, 0.8, new THREE.MeshStandardMaterial({ color: '#3a302b', roughness: 0.7 }), (sx0 + sx1) / 2, 2.7, 0.42); awn.rotation.x = 0.18;
  // 왼쪽 보라 배너 (그림 없이)
  box(0.42, 2.1, 0.05, new THREE.MeshStandardMaterial({ map: canvasTex(128, 640, (g, w, h) => { g.fillStyle = '#5b3fa8'; g.fillRect(0, 0, w, h); g.fillStyle = '#c86ad8'; g.beginPath(); g.ellipse(w / 2, h * 0.52, w * 0.36, h * 0.2, 0, 0, Math.PI * 2); g.fill(); g.fillStyle = '#fff'; g.fillRect(w * 0.2, h * 0.86, w * 0.6, 10); }), roughness: 0.7 }), -W / 2 + 0.25, 1.45, 0.12);
  // 오른쪽: 위층 입구 유리문 + 검은 「WITH」 간판
  add(new THREE.PlaneGeometry(1.2, 2.4), new THREE.MeshPhysicalMaterial({ color: '#cfd6d8', roughness: 0.1, metalness: 0.3, clearcoat: 1 }), W / 2 - 1.0, 1.5, 0.02);
  for (const x of [W / 2 - 1.6, W / 2 - 0.4]) box(0.07, 2.4, 0.07, fr, x, 1.5, 0.05);
  const withM = em(new THREE.MeshStandardMaterial({ map: canvasTex(256, 384, (g, w, h) => { g.fillStyle = '#141414'; g.fillRect(0, 0, w, h); g.fillStyle = '#d9b46a'; g.textAlign = 'center'; g.font = '800 92px "Pretendard Variable", sans-serif'; g.fillText('WITH', w / 2, h * 0.5); g.font = '600 26px sans-serif'; g.fillStyle = '#cfcfcf'; g.fillText('home stay', w / 2, h * 0.24); }), roughness: 0.5 }), 0, 0.8);
  box(1.0, 1.45, 0.28, new THREE.MeshStandardMaterial({ color: '#141414' }), W / 2 - 0.95, 3.0, 0.3).material = [new THREE.MeshStandardMaterial({ color: '#141414' }), new THREE.MeshStandardMaterial({ color: '#141414' }), new THREE.MeshStandardMaterial({ color: '#141414' }), new THREE.MeshStandardMaterial({ color: '#141414' }), withM, new THREE.MeshStandardMaterial({ color: '#141414' })];
  // 거울 같은 크롬 띠 (1~2층 사이) + 위 실외기 두 대
  box(W + 0.1, 0.9, 0.35, new THREE.MeshStandardMaterial({ color: '#d9b9b0', metalness: 1, roughness: 0.06, envMapIntensity: 1.6 }), 0, 4.05, 0.12);
  const acM = new THREE.MeshStandardMaterial({ color: '#ecebe7', roughness: 0.5 });
  const fan = new THREE.MeshStandardMaterial({ map: canvasTex(128, 128, (g, w) => { g.fillStyle = '#dcdcd8'; g.fillRect(0, 0, w, w); g.strokeStyle = '#5c5c5c'; g.lineWidth = 4; for (let r = 12; r < 56; r += 9) { g.beginPath(); g.arc(w / 2, w / 2, r, 0, 6.3); g.stroke(); } }), roughness: 0.5 });
  for (const x of [-2.4, -1.1]) box(0.95, 0.62, 0.36, acM, x, 4.82, 0.12).material = [acM, acM, acM, acM, fan, acM];
  // 위층: 짙은 녹슨 철판 큰 판 (왼쪽 2/3)
  const dark = new THREE.MeshStandardMaterial({ map: cortenTex('#2e221d', 3, 0.35), roughness: 0.85, metalness: 0.15 });
  dark.map.repeat.set(1, 1);
  const dx0 = -W / 2, dx1 = 1.0;
  box(dx1 - dx0, H - 4.5, 0.3, dark, (dx0 + dx1) / 2, (H + 4.5) / 2, 0.05);
  // 큰 글자 (은색)
  const big = em(new THREE.MeshStandardMaterial({ map: canvasTex(1024, 300, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.strokeStyle = '#dfe3e6'; g.lineWidth = 34; g.beginPath(); g.arc(h * 0.55, h / 2, h * 0.36, 0.6, Math.PI * 2 - 0.6); g.stroke();
    g.fillStyle = '#e8ecee'; g.font = '800 120px "Pretendard Variable", sans-serif'; g.textBaseline = 'middle'; g.fillText('&WITH', h * 0.62, h * 0.55);
  }), transparent: true, roughness: 0.3, metalness: 0.6, depthWrite: false }), 0, 0.5);
  add(new THREE.PlaneGeometry(4.6, 1.35), big, dx0 + 2.7, H - 2.8, 0.22);
  // 유리 계단실 (가운데 세로)
  const stairG = em(new THREE.MeshPhysicalMaterial({ map: canvasTex(128, 512, (g, w, h) => { const gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, '#6f8796'); gr.addColorStop(1, '#b7c7cf'); g.fillStyle = gr; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 64) { g.fillStyle = 'rgba(40,50,60,.5)'; g.fillRect(0, y, w, 5); g.fillStyle = 'rgba(120,180,220,.55)'; g.beginPath(); g.arc(w * 0.55, y + 34, 18, 0, 6.3); g.fill(); } }), roughness: 0.05, metalness: 0.4, clearcoat: 1 }), 0.05, 0.6);
  box(1.0, 7.2, 0.55, stairG, 1.4, 4.5 + 3.8, 0.25);
  // 오른쪽 주황 녹슨 판 + 크롬 테두리
  const orangeM = new THREE.MeshStandardMaterial({ map: cortenTex('#b5733d', 9), roughness: 0.8, metalness: 0.1 });
  const ox0 = 1.95, ox1 = W / 2 - 0.15;
  box(ox1 - ox0, H - 5.6, 0.15, orangeM, (ox0 + ox1) / 2, 4.5 + (H - 5.6) / 2 + 0.1, 0.02);
  const chrome = new THREE.MeshStandardMaterial({ color: '#e4e7ea', metalness: 1, roughness: 0.12 });
  box(0.16, H - 4.5, 0.3, chrome, ox0 - 0.08, (H + 4.5) / 2, 0.08);
  box(0.16, H - 4.5, 0.3, chrome, ox1 + 0.08, (H + 4.5) / 2, 0.08);
  box(ox1 - ox0 + 0.32, 0.16, 0.3, chrome, (ox0 + ox1) / 2, H - 0.08, 0.08);
  G.updateMatrixWorld(true);
  const door = G.localToWorld(new THREE.Vector3((sx0 + sx1) / 2, 0, 1.6)).setY(0);   // 1층 통유리 문 앞
  return { id, group: G, mats, frame: F, door, W, D, H };
}

/* ── 마이스페이스 건물 (id 12) ──────────────────────────
   사진: 단층 · 검은 상자 같은 앞면(MY space · LOUNGE ZONE · STUDY & WORK PLACE) 위로 한옥 기와지붕
   · 오른쪽에 크림색 별관 (FOCUS ZONE) · 큰 유리창 · 유리문
   지도의 같은 자리에 있던 8m 상자 건물은 납작하게 눌러 숨김 (부딪힘은 그대로 남음) */
const tileRoofTex = () => canvasTex(512, 512, (g, w, h) => {
  g.fillStyle = '#3c3f44'; g.fillRect(0, 0, w, h);
  // 기와 줄 (암키와 · 수키와)
  for (let x = 0; x < w; x += 32) {
    const gr = g.createLinearGradient(x, 0, x + 32, 0); gr.addColorStop(0, '#2a2c30'); gr.addColorStop(0.5, '#55585e'); gr.addColorStop(1, '#2a2c30');
    g.fillStyle = gr; g.fillRect(x + 4, 0, 24, h);
  }
  for (let y = 0; y < h; y += 40) { g.fillStyle = 'rgba(20,20,22,.6)'; g.fillRect(0, y, w, 4); }
  const r = rng(3);
  for (let i = 0; i < 3000; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '160,160,160'},${r() * 0.12})`; g.fillRect(r() * w, r() * h, 2, 2); }
});
function flattenBuildingsIn(map, x0, x1, z0, z1, maxH = 9) {
  const roles = new Set(['bld', 'bldWarm', 'bldFill', 'bldTall']);
  const v = new THREE.Vector3(), inv = new THREE.Matrix4();
  map.model.traverse((o) => {
    if (!o.geometry || !(roles.has(o.userData.role) || roles.has(o.parent?.userData.role))) return;
    o.updateMatrixWorld(true);
    inv.copy(o.matrixWorld).invert();
    const p = o.geometry.attributes.position;
    let n = 0;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld);
      if (v.x > x0 && v.x < x1 && v.z > z0 && v.z < z1 && v.y > 0.05 && v.y < maxH) { v.y = 0.02; v.applyMatrix4(inv); p.setXYZ(i, v.x, v.y, v.z); n++; }
    }
    if (n) { p.needsUpdate = true; o.geometry.computeBoundingSphere(); }
  });
}
function buildMySpace(city, id) {
  const map = city.map;
  const F = frameFor(map, id);
  flattenBuildingsIn(map, 29.4, 38.2, 15.7, 23.2);
  const W = F.W, D = F.D, H = 3.7;
  const G = new THREE.Group();
  G.name = `Storefront_${id}`;
  G.position.copy(F.front);
  G.rotation.y = F.yaw;                 // 로컬 +z = 앞면 바깥(북쪽) · 거리에서 볼 때 오른쪽 = +x
  city.group.add(G);
  const mats = [];
  const add = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; G.add(o); return o; };
  const box = (w, h, d, m, x, y, z) => add(new THREE.BoxGeometry(w, h, d), m, x, y, z);
  const em = (m, d, n) => { m.emissiveMap = m.map; m.emissive = new THREE.Color('#ffffff'); m.emissiveIntensity = d; mats.push([m, d, n]); return m; };
  const black = new THREE.MeshStandardMaterial({ color: '#25272a', roughness: 0.55, metalness: 0.15 });
  const cream = new THREE.MeshStandardMaterial({ map: stuccoTex(8, '#ece4cc'), roughness: 0.9 });
  const annexX = W / 2 - 2.6;          // 오른쪽 크림색 별관 시작
  // 검은 상자 (본관) + 위 처마 띠
  box(annexX + W / 2, H, D, black, (-W / 2 + annexX) / 2, H / 2, -D / 2);
  box(annexX + W / 2 + 0.3, 0.35, D + 0.3, black, (-W / 2 + annexX) / 2, H + 0.17, -D / 2 + 0.1);
  // 크림색 별관
  box(W / 2 - annexX, H - 0.2, D, cream, (annexX + W / 2) / 2, (H - 0.2) / 2, -D / 2);
  box(W / 2 - annexX + 0.1, 0.25, D + 0.2, new THREE.MeshStandardMaterial({ color: '#4a4c50', roughness: 0.6 }), (annexX + W / 2) / 2, H - 0.08, -D / 2 + 0.05);
  // 한옥 기와지붕 (팔작지붕 비슷하게): 처마 네 귀 → 용마루
  const roofM = new THREE.MeshStandardMaterial({ map: tileRoofTex(), roughness: 0.75, side: THREE.DoubleSide });
  roofM.map.wrapS = roofM.map.wrapT = THREE.RepeatWrapping; roofM.map.repeat.set(3, 1.5);
  const rx0 = -W / 2 - 0.2, rx1 = annexX + 0.3, rz0 = -D - 0.3, rz1 = -0.9, ey = H + 0.3, ry = H + 2.7;
  const rcx = (rx0 + rx1) / 2, rcz = (rz0 + rz1) / 2, half = (rx1 - rx0) * 0.3;
  const P = [[rx0, ey, rz1], [rx1, ey, rz1], [rx1, ey, rz0], [rx0, ey, rz0], [rcx - half, ry, rcz], [rcx + half, ry, rcz]];
  const idx = [0, 1, 5, 0, 5, 4, 2, 3, 4, 2, 4, 5, 1, 2, 5, 3, 0, 4];
  const rg = new THREE.BufferGeometry();
  const pos = [], uv = [];
  for (let i = 0; i < idx.length; i++) { const q = P[idx[i]]; pos.push(...q); uv.push((q[0] - rx0) / 3, (q[1] - ey) / 1.5 + q[2] * 0.0); }
  rg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); rg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); rg.computeVertexNormals();
  const roof = new THREE.Mesh(rg, roofM); roof.castShadow = roof.receiveShadow = true; G.add(roof);
  // 용마루 (양끝이 살짝 들림) + 박공 (벽돌 삼각형)
  const ridgeM = new THREE.MeshStandardMaterial({ color: '#2a2c30', roughness: 0.6 });
  box(half * 2 + 0.4, 0.28, 0.35, ridgeM, rcx, ry + 0.1, rcz);
  for (const s of [-1, 1]) { const e = box(0.5, 0.3, 0.38, ridgeM, rcx + s * (half + 0.3), ry + 0.22, rcz); e.rotation.z = s * 0.45; }
  const brick = new THREE.MeshStandardMaterial({ map: canvasTex(256, 128, (g, w, h) => { g.fillStyle = '#8c5a44'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 16) for (let x = (y / 16) % 2 ? -16 : 0; x < w; x += 32) { g.fillStyle = `rgb(${150 + Math.random() * 30},${85 + Math.random() * 20},${60 + Math.random() * 15})`; g.fillRect(x + 1, y + 1, 30, 14); } }), roughness: 0.9, side: THREE.DoubleSide });
  for (const s of [-1, 1]) {
    const gx = rcx + s * half;
    const tg = new THREE.BufferGeometry();
    tg.setAttribute('position', new THREE.Float32BufferAttribute([gx, ry - 0.95, rcz - 1.1, gx, ry - 0.95, rcz + 1.1, gx, ry - 0.05, rcz], 3));
    tg.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0.5, 0.6], 2)); tg.computeVertexNormals();
    G.add(new THREE.Mesh(tg, brick));
    // 막새 장식 (작은 원)
    const m = add(new THREE.CylinderGeometry(0.12, 0.12, 0.05, 16), ridgeM, gx + s * 0.05, ry - 0.2, rcz); m.rotation.z = Math.PI / 2;
  }
  // 앞면 글자 · 창 (본관)
  const label = (text, { w = 2, h = 0.4, size = 70, font = '600', fg = '#f2f2f0', align = 'center' } = {}) => {
    const t = canvasTex(1024, Math.round(1024 * h / w), (g, cw, ch) => { g.clearRect(0, 0, cw, ch); g.fillStyle = fg; g.font = `${font} ${size}px "Pretendard Variable", Georgia, serif`; g.textAlign = align; g.textBaseline = 'middle'; g.fillText(text, align === 'center' ? cw / 2 : 20, ch / 2, cw - 30); });
    return em(new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.5, depthWrite: false }), 0.15, 0.8);
  };
  const glassM = em(new THREE.MeshPhysicalMaterial({ map: canvasTex(256, 256, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#5d666d'); gr.addColorStop(1, '#2c3238'); g.fillStyle = gr; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(255,235,200,.35)'; for (let x = 20; x < w; x += 60) { g.beginPath(); g.arc(x, h * 0.2, 9, 0, 6.3); g.fill(); } g.fillStyle = 'rgba(255,255,255,.14)'; g.beginPath(); g.moveTo(w * 0.15, 0); g.lineTo(w * 0.4, 0); g.lineTo(w * 0.2, h); g.lineTo(0, h); g.fill(); }), roughness: 0.06, metalness: 0.3, clearcoat: 1, envMapIntensity: 1.4 }), 0.05, 0.6);
  const frameM = new THREE.MeshStandardMaterial({ color: '#141516', roughness: 0.4, metalness: 0.4 });
  const win = (x0, x1, y0, y1) => { add(new THREE.PlaneGeometry(x1 - x0, y1 - y0), glassM, (x0 + x1) / 2, (y0 + y1) / 2, 0.02); box(x1 - x0 + 0.1, 0.06, 0.08, frameM, (x0 + x1) / 2, y0, 0.04); box(x1 - x0 + 0.1, 0.06, 0.08, frameM, (x0 + x1) / 2, y1, 0.04); };
  const L = -W / 2;
  win(L + 0.35, L + 1.5, 0.9, 2.7);                          // 왼쪽 작은 창
  // 세로 벽돌 기둥 (MY space 세로 글자)
  box(0.8, 2.6, 0.06, new THREE.MeshStandardMaterial({ color: '#1c1d1f', roughness: 0.8 }), L + 2.15, 1.5, 0.04);
  // 세로 글자: MY space / STUDY & WORK PLACE (한 줄씩)
  const vt = em(new THREE.MeshStandardMaterial({ map: canvasTex(256, 512, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = '#d9d4c8'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '700 46px Georgia, serif'; g.fillText('MY', w / 2, 60); g.font = '500 40px Georgia, serif'; g.fillText('space', w / 2, 110);
    g.font = '500 34px Georgia, serif'; ['STUDY', '&', 'WORK', 'PLACE'].forEach((t, i) => g.fillText(t, w / 2, 200 + i * 52)); }), transparent: true, roughness: 0.5, depthWrite: false }), 0.15, 0.8);
  add(new THREE.PlaneGeometry(0.6, 1.2), vt, L + 2.15, 1.9, 0.08);
  win(L + 2.7, annexX - 0.15, 0.35, 2.75);                    // 라운지 큰 창 · 유리문
  box(0.06, 2.4, 0.08, frameM, annexX - 1.3, 1.55, 0.04);
  for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.015, 0.015, 0.7, 8), new THREE.MeshStandardMaterial({ color: '#c9ccd0', metalness: 1, roughness: 0.2 }), annexX - 1.3 + s * 0.08, 1.2, 0.08);
  add(new THREE.PlaneGeometry(1.6, 0.3), label('□ MY space', { w: 1.6, h: 0.3, size: 110, font: '700' }), L + 1.95, 3.15, 0.04);
  add(new THREE.PlaneGeometry(1.0, 0.16), label('STUDY & WORK PLACE', { w: 1.0, h: 0.16, size: 84 }), L + 0.65, 3.15, 0.045);
  add(new THREE.PlaneGeometry(2.4, 0.3), label('LOUNGE ZONE', { w: 2.4, h: 0.3, size: 96 }), (L + 2.7 + annexX) / 2, 3.15, 0.04);
  add(new THREE.PlaneGeometry(2.4, 0.22), label('STUDY & WORK PLACE', { w: 2.4, h: 0.22, size: 80 }), (L + 2.7 + annexX) / 2, 0.6, 0.05);
  // 왼쪽 옆면에도 창 하나 (모퉁이)
  const sideWin = add(new THREE.PlaneGeometry(1.4, 1.8), glassM, L - 0.02, 1.8, -1.6); sideWin.rotation.y = -Math.PI / 2;
  // 별관: FOCUS ZONE 간판 · 유리문 2짝 · 실외기
  const ax = (annexX + W / 2) / 2;
  box(W / 2 - annexX - 0.2, 0.42, 0.12, black, ax, 3.05, 0.06);
  add(new THREE.PlaneGeometry(1.8, 0.24), label('FOCUS ZONE', { w: 1.8, h: 0.24, size: 90 }), ax, 3.05, 0.13);
  win(annexX + 0.15, W / 2 - 0.15, 0.2, 2.75);
  box(0.06, 2.55, 0.08, frameM, ax, 1.48, 0.04);
  const ac = box(0.8, 0.55, 0.3, new THREE.MeshStandardMaterial({ color: '#efefec', roughness: 0.5 }), ax + 0.6, 0.28, 0.35);
  // 흰 보도 경계석 · 가로수 받침 정도의 낮은 턱
  box(W + 0.6, 0.12, 0.5, new THREE.MeshStandardMaterial({ color: '#d8d8d4', roughness: 0.8 }), 0, 0.06, 0.25);
  G.updateMatrixWorld(true);
  const door = G.localToWorld(new THREE.Vector3(annexX - 1.3, 0, 1.3)).setY(0);    // 라운지 유리문 앞
  return { id, group: G, mats, frame: F, door, W, D, H };
}
