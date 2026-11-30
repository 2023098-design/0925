/* ────────────────────────────────────────────────────────────
   가게 외관 — 추천 공간 건물(GLB 의 Spot_<id>)을 실제 사진처럼 다시 만든 건물로 바꿈
   지금은 스타벅스 성신여대정문점(id 7) — 사용자가 보내 준 외관 사진을 참고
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

export const STOREFRONTS = [7];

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
