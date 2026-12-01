/* ────────────────────────────────────────────────────────────
   성신여대 정문 오르막길 — 사용자가 보내 준 사진 2장을 참고
   · 정문에서 성신관 앞까지 올라가는 아스팔트 오르막 (걸으면 실제로 올라감)
   · 성신관 앞은 높은 마당(테라스) — 오르막 끝에서 이어짐
   · 왼쪽: 담쟁이 덮인 돌 옹벽 + 초록 게시판 줄 + 둥근 등 두 개 달린 가로등 + 위쪽 나무
   · 오른쪽: 낮은 돌 턱 + 회양목 울타리 + 하얀 철쭉 덤불
   높이는 slopeAt(x, z) 로 걷기 모드 발밑 높이에 더해짐
   ──────────────────────────────────────────────────────────── */
import * as THREE from 'three';

// 길: A(정문 안쪽) → B(성신관 앞 마당 서쪽 끝) · 폭 · 마당
const A = new THREE.Vector2(186, -15.6), B = new THREE.Vector2(240, -31.5);
const HALF = 5.2;                                   // 길 반폭 (차도 + 인도)
const TOP = 5.2;                                    // 마당 높이 (m) — 정문에서 약 56m 동안 5.2m 올라감 (평균 약 9%)
const TERR = { x0: 238, x1: 290, z0: -38.6, z1: -24.8 };

function canvasTex(w, h, draw) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

const dir = B.clone().sub(A), LEN = dir.length(); dir.normalize();
const nrm = new THREE.Vector2(dir.y, -dir.x);       // 길 왼쪽(북쪽) 방향 (오르막을 올라갈 때 왼쪽)
const ease = (t) => t * t * (3 - 2 * t);
// 길 위 높이: 정문 쪽 0 → 마당 쪽 TOP. 가운데가 가장 가파르고 처음 · 끝은 조금 완만하게
const rampY = (t) => TOP * (0.4 * t + 0.6 * ease(t));

export function slopeAt(x, z) {
  if (x > TERR.x0 && x < TERR.x1 && z > TERR.z0 && z < TERR.z1) return TOP;
  const px = x - A.x, pz = z - A.y;
  const along = px * dir.x + pz * dir.y, side = px * nrm.x + pz * nrm.y;
  if (along < 0 || along > LEN + 0.5 || Math.abs(side) > HALF) return 0;
  return rampY(Math.min(1, along / LEN));
}

export function buildCampusRoad(city) {
  const G = new THREE.Group(); G.name = 'CampusRoad';
  const r = rng(31);
  const mat = (o) => new THREE.MeshStandardMaterial({ roughness: 0.85, ...o });
  const asphalt = mat({ map: canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#4b4d51'; g.fillRect(0, 0, w, h); const q = rng(2); for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${q() < 0.5 ? '20,20,22' : '150,150,150'},${q() * 0.3})`; g.fillRect(q() * w, q() * h, 1.5, 1.5); } }), roughness: 0.95 });
  asphalt.map.repeat.set(4, 20);
  const stone = mat({ map: canvasTex(512, 256, (g, w, h) => { g.fillStyle = '#9c978c'; g.fillRect(0, 0, w, h); const q = rng(5); for (let y = 0; y < h; y += 42) for (let x = (y / 42) % 2 ? -40 : 0; x < w; x += 80) { const v = 135 + q() * 40; g.fillStyle = `rgb(${v},${v - 4},${v - 12})`; g.fillRect(x + 2, y + 2, 76, 38); } }), roughness: 0.9 });
  stone.map.repeat.set(6, 1);
  const ivy = mat({ map: canvasTex(512, 256, (g, w, h) => {
    g.fillStyle = '#8f8a7e'; g.fillRect(0, 0, w, h);
    const q = rng(8);
    for (let i = 0; i < 2600; i++) { const y = q() * h * (0.25 + q() * 0.9); g.fillStyle = `hsl(${95 + q() * 30},${45 + q() * 25}%,${22 + q() * 25}%)`; g.beginPath(); g.ellipse(q() * w, y, 4 + q() * 6, 3 + q() * 4, q() * 3, 0, 6.3); g.fill(); }
  }), roughness: 0.9 });
  ivy.map.repeat.set(8, 1);

  // ── 오르막 길 (위 · 양옆 면) ──
  const N = 28;
  const pos = [], uv = [], idx = [];
  const P = (t, s) => { const a = A.clone().addScaledVector(dir, t * LEN).addScaledVector(nrm, s); return [a.x, a.y]; };
  for (let i = 0; i <= N; i++) {
    const t = i / N, y = rampY(t) + 0.02;
    const [lx, lz] = P(t, HALF), [rx, rz] = P(t, -HALF);
    pos.push(lx, y, lz, rx, y, rz); uv.push(0, t * LEN / 4, 1, t * LEN / 4);
  }
  for (let i = 0; i < N; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  const top = new THREE.BufferGeometry();
  top.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); top.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); top.setIndex(idx); top.computeVertexNormals();
  const road = new THREE.Mesh(top, asphalt); road.receiveShadow = true; G.add(road);
  // 길 가운데 흰 줄 · 바닥 화살표 대신 「천천히」 같은 표시 없이 간단히
  // 옆면 (돌 옹벽) — 오른쪽은 낮은 턱 위 덤불, 왼쪽은 높은 담쟁이 벽
  const wall = (s, extra, m, thick = 0.4) => {
    const p = [], u = [], ix = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N, y = rampY(t);
      const [x, z] = P(t, s);
      p.push(x, 0, z, x, y + extra, z); u.push(t * LEN / 4, 0, t * LEN / 4, (y + extra) / 3);
    }
    for (let i = 0; i < N; i++) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix); g.computeVertexNormals();
    const m2 = m.clone(); m2.side = THREE.DoubleSide;
    const w = new THREE.Mesh(g, m2); w.castShadow = w.receiveShadow = true; G.add(w);
    // 위 덮개 (두께)
    const cap = [], cu = [], ci = [];
    for (let i = 0; i <= N; i++) { const t = i / N, y = rampY(t) + extra; const [x0, z0] = P(t, s); const [x1, z1] = P(t, s + Math.sign(s) * thick); cap.push(x0, y, z0, x1, y, z1); cu.push(0, t, 1, t); }
    for (let i = 0; i < N; i++) { const a = i * 2; ci.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute(cap, 3)); cg.setAttribute('uv', new THREE.Float32BufferAttribute(cu, 2)); cg.setIndex(ci); cg.computeVertexNormals();
    const c = new THREE.Mesh(cg, mat({ color: '#8a8478', side: THREE.DoubleSide })); c.receiveShadow = true; G.add(c);
  };
  wall(HALF + 0.05, 2.2, ivy, 1.2);        // 왼쪽: 길보다 2.2m 높은 담쟁이 옹벽
  wall(-HALF - 0.05, 0.5, stone, 0.5);      // 오른쪽: 낮은 돌 턱

  // ── 성신관 앞 마당 (돌 바닥 + 옹벽) ──
  const pave = mat({ map: canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#c9c4b8'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(120,115,105,.5)'; g.lineWidth = 2; for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * w / 4, 0); g.lineTo(i * w / 4, h); g.stroke(); g.beginPath(); g.moveTo(0, i * h / 4); g.lineTo(w, i * h / 4); g.stroke(); } }), roughness: 0.8 });
  pave.map.repeat.set((TERR.x1 - TERR.x0) / 2.4, (TERR.z1 - TERR.z0) / 2.4);
  const terr = new THREE.Mesh(new THREE.BoxGeometry(TERR.x1 - TERR.x0, TOP, TERR.z1 - TERR.z0), [stone, stone, pave, stone, stone, stone]);
  terr.position.set((TERR.x0 + TERR.x1) / 2, TOP / 2 + 0.01, (TERR.z0 + TERR.z1) / 2); terr.castShadow = terr.receiveShadow = true; G.add(terr);
  // 마당 가장자리 난간 (남쪽)
  const rail = mat({ color: '#d7d9db', metalness: 0.7, roughness: 0.3 });
  const rl = new THREE.Mesh(new THREE.BoxGeometry(TERR.x1 - TERR.x0 - 6, 0.05, 0.05), rail); rl.position.set((TERR.x0 + TERR.x1) / 2 + 3, TOP + 1.0, TERR.z1 - 0.1); G.add(rl);
  for (let x = TERR.x0 + 6; x <= TERR.x1; x += 2.5) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.0, 0.05), rail); p.position.set(x, TOP + 0.5, TERR.z1 - 0.1); G.add(p); }

  // ── 왼쪽: 초록 게시판 줄 · 가로등 · 위쪽 나무 ──
  const yaw = Math.atan2(-nrm.x, -nrm.y);                // 게시판 앞면이 길을 보게
  const boardTex = canvasTex(512, 320, (g, w, h) => {
    g.fillStyle = '#f4f4ef'; g.fillRect(0, 0, w, h);
    const q = rng(41);
    for (let i = 0; i < 7; i++) { g.fillStyle = ['#3a6fb5', '#e0b84a', '#d9534f', '#5cb85c', '#8e7cc3', '#f0ad4e', '#5bc0de'][i]; g.fillRect(20 + (i % 4) * 120 + q() * 10, 20 + Math.floor(i / 4) * 150 + q() * 10, 90 + q() * 20, 120); }
  });
  const green = mat({ color: '#2f8f74', roughness: 0.5 });
  const face = mat({ map: boardTex, roughness: 0.7 });
  for (let i = 0; i < 9; i++) {
    const t = 0.18 + i * 0.075;
    if (t > 0.93) break;
    const [x, z] = P(t, HALF - 0.35);
    const y = rampY(t);
    const gb = new THREE.Group(); gb.position.set(x, y, z); gb.rotation.y = yaw; G.add(gb);
    const fr = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.35, 0.12), [green, green, green, green, face, green]); fr.position.y = 1.35; fr.castShadow = true; gb.add(fr);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.08, 0.35), green); roof.position.set(0, 2.08, 0.1); roof.rotation.x = 0.25; gb.add(roof);
    for (const sx of [-1, 1]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.7, 0.07), green); leg.position.set(sx * 1.05, 0.35, 0); gb.add(leg); }
  }
  const poleM = mat({ color: '#e6e7e8', metalness: 0.4, roughness: 0.4 });
  const globeM = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#fff2d6', emissiveIntensity: 0.2, roughness: 0.3, transparent: true, opacity: 0.92 });
  city.campusGlobe = globeM;
  for (let t = 0.1; t < 1; t += 0.22) {
    const [x, z] = P(t, HALF - 0.6), y = rampY(t);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 4.2, 10), poleM); pole.position.set(x, y + 2.1, z); pole.castShadow = true; G.add(pole);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.05, 0.05), poleM); arm.position.set(x, y + 3.9, z); arm.rotation.y = yaw; G.add(arm);
    for (const s of [-1, 1]) { const gl = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 12), globeM); gl.position.set(x + Math.cos(yaw) * s * 0.45, y + 4.05, z - Math.sin(yaw) * s * 0.45); G.add(gl); }
  }
  // 옹벽 위 나무 · 덤불 (초록 덩어리)
  const leafG = new THREE.IcosahedronGeometry(1, 1);
  const leafs = [], trunks = [];
  for (let t = 0.02; t < 1; t += 0.06) {
    const [x, z] = P(t, HALF + 1.6 + r() * 1.5), y = rampY(t) + 2.2;
    for (let k = 0; k < 3; k++) leafs.push([x + (r() - 0.5) * 2, y + 0.5 + r() * 0.6, z + (r() - 0.5) * 1.5, 0.9 + r() * 0.6, 0]);
    if (r() < 0.55) { const h = 4 + r() * 4; trunks.push([x, y, z, h]); leafs.push([x, y + h, z, 2.2 + r() * 1.4, 1]); leafs.push([x + 1, y + h - 1, z + 0.5, 1.6 + r(), 1]); }
  }
  // 오른쪽 덤불: 회양목 울타리 + 하얀 철쭉
  const flowers = [];
  for (let t = 0.02; t < 0.97; t += 0.022) {
    const [x, z] = P(t, -HALF - 0.9 - r() * 0.8), y = rampY(t) * 0.25;
    leafs.push([x, y + 0.45 + rampY(t) * 0.5, z, 0.7 + r() * 0.3, 0]);
    if (t > 0.35) for (let k = 0; k < 3; k++) flowers.push([x + (r() - 0.5) * 1.4, y + 0.7 + rampY(t) * 0.5 + r() * 0.4, z + (r() - 0.5) * 1.2, 0.55 + r() * 0.35]);
  }
  const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color();
  const lm = new THREE.InstancedMesh(leafG, mat({ roughness: 0.9, flatShading: true }), leafs.length);
  leafs.forEach(([x, y, z, s, kind], i) => { Q.setFromEuler(new THREE.Euler(r(), r(), r())); M4.compose(V.set(x, y, z), Q, S.set(s, s * 0.8, s)); lm.setMatrixAt(i, M4); lm.setColorAt(i, C.setHSL(kind ? 0.27 + r() * 0.05 : 0.3 + r() * 0.04, 0.45, kind ? 0.32 + r() * 0.1 : 0.24 + r() * 0.08)); });
  lm.castShadow = true; lm.receiveShadow = true; G.add(lm);
  const tm = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.12, 0.2, 1, 8).translate(0, 0.5, 0), mat({ color: '#5a4636' }), trunks.length);
  trunks.forEach(([x, y, z, h], i) => { M4.compose(V.set(x, y, z), Q.identity(), S.set(1, h, 1)); tm.setMatrixAt(i, M4); });
  tm.castShadow = true; G.add(tm);
  const fm = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 2), mat({ roughness: 0.8, flatShading: true }), flowers.length);
  flowers.forEach(([x, y, z, s], i) => { M4.compose(V.set(x, y, z), Q.identity(), S.set(s, s * 0.7, s)); fm.setMatrixAt(i, M4); fm.setColorAt(i, C.set(r() < 0.85 ? '#f7f6f2' : '#f3c6d6')); });
  fm.castShadow = true; G.add(fm);

  city.group.add(G);
  city.campusRoad = G;
  return { slopeAt };
}
