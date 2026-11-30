/* ────────────────────────────────────────────────────────────
   살아있는 거리 — 실제 위치(data/street.json)에 소품을 놓고, 차와 사람을 움직입니다.
   · 가로등 117 · 전봇대 274 + 전선 · 가로수 306 · 주차 차량 42 · 스쿠터 39 · 지하철 출입구 6
   · 실제 가게 간판 57 · 차양 490 · 캠퍼스 건물 이름 · 정문
   · 달리는 차 (동소문로 · 보문로 같은 큰길, 우측 통행) · 걷는 행인 (블록 캐릭터)
   · 밤: 가로등 · 간판 · 헤드라이트 · 주변 가로등 실제 조명
   ──────────────────────────────────────────────────────────── */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { makePerson, animPerson, randomOutfit } from './person.js';
import { STOREFRONTS, buildStorefront, frameFor } from './storefront.js';
import { buildCampusRoad } from './campusroad.js';

const PROPS_URL = './assets/map/props.glb';
const STREET_URL = './data/street.json';
const SIGNC = { f: '#c0392b', c: '#6b4a2f', b: '#5b2d82', k: '#d4901a', s: '#1f6fb2', h: '#c9507f', p: '#2e8b57', m: '#2f3a4a', g: '#3a4f8f' };
export const CATN = { f: '음식점', c: '카페', b: '술집', k: '빵·디저트', s: '편의점', h: '미용실', p: '약국', m: '쇼핑', g: '동네 명소' };
const AWN = ['#2f5d8c', '#b33a3a', '#3d7a4f', '#d9a520', '#6b4c9a', '#e8e2d4', '#8a5a34'];
const CAR = ['#f4f4f2', '#b9bcc0', '#2a2c30', '#5a5e64', '#1f2f4f', '#d8ccb4', '#8b1e2b'];
const ROAD_HALF = { primary: 10, secondary: 7.5, tertiary: 5.5, residential: 3, unclassified: 3, living_street: 2.5, service: 2, primary_link: 4.5, secondary_link: 4, tertiary_link: 3.5 };
const IS_TOUCH = matchMedia('(pointer: coarse)').matches;

const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3(1, 1, 1), V = new THREE.Vector3(), C = new THREE.Color();
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[(Math.random() * a.length) | 0];

function polyLen(pts) { let L = 0; for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return L; }
// 폴리라인 위 거리 s 지점 · 진행 방향 · 오른쪽 오프셋
function along(pts, s, off = 0) {
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (s <= L || i === pts.length - 1) {
      const t = Math.min(1, Math.max(0, s / (L || 1)));
      const dx = (b[0] - a[0]) / (L || 1), dz = (b[1] - a[1]) / (L || 1);
      // 진행 방향 (dx,dz) 의 오른쪽 = (-dz, dx)
      return { x: a[0] + (b[0] - a[0]) * t - dz * off, z: a[1] + (b[1] - a[1]) * t + dx * off, yaw: Math.atan2(dx, dz) };
    }
    s -= L;
  }
  const p = pts[pts.length - 1];
  return { x: p[0], z: p[1], yaw: 0 };
}

export class City {
  constructor(map) {
    this.map = map;
    this.scene = map.scene;
    this.group = new THREE.Group();
    this.group.name = 'City';
    this.scene.add(this.group);
    this.night = 0;
    this.shops = [];
    this.npcs = [];
    this.traffic = [];
    this.lampPos = [];
    this.ready = false;
  }

  async load() {
    const [street, gltf] = await Promise.all([
      fetch(STREET_URL).then((r) => r.json()),
      new GLTFLoader().loadAsync(PROPS_URL),
    ]);
    this.data = street;
    this.proto = {};
    gltf.scene.traverse((o) => { if (o.isMesh) this.proto[o.name] = o; });
    // 여러 재질을 가진 원형은 glTF 에서 Group > Mesh 여러 개로 나뉨 → 이름으로 묶기
    gltf.scene.children.forEach((c) => { this.proto[c.name] = c; });
    try { await document.fonts.load('800 40px "Pretendard Variable"'); } catch { /* 글꼴 없음 */ }
    this.buildLamps();
    this.buildPoles();
    this.buildTrees();
    this.buildParked();
    this.buildExits();
    // 사진처럼 다시 만든 가게 외관 (js/storefront.js) — 그 건물의 차양 · 큰 안내판은 빼고
    this.fronts = STOREFRONTS.map((id) => frameFor(this.map, id)).filter(Boolean);
    this.buildAwnings();
    this.buildSigns();
    this.storefronts = STOREFRONTS.map((id) => { try { return buildStorefront(this, id); } catch (e) { console.warn('가게 외관', id, e); return null; } }).filter(Boolean);
    this.buildLandmarks();
    try { this.slope = buildCampusRoad(this); } catch (e) { console.warn('정문 오르막길', e); }
    this.buildTraffic();
    this.buildObstacles();
    this.shopNames = new Set(this.shops.map((x) => x.name));
    this.ready = true;
  }

  // 원형(Group 또는 Mesh) → 재질별 InstancedMesh 들
  instanced(name, count, { shadow = true, colorTarget = null } = {}) {
    const src = this.proto[name];
    if (!src) return [];
    const meshes = [];
    const parts = src.isMesh ? [src] : src.children.filter((c) => c.isMesh);
    for (const m of parts) {
      const mat = m.material.clone();
      if (mat.map) mat.map.colorSpace = THREE.SRGBColorSpace;
      const im = new THREE.InstancedMesh(m.geometry, mat, count);
      im.castShadow = shadow;
      im.receiveShadow = true;
      im.userData.matName = m.material.name;
      im.frustumCulled = false;
      this.group.add(im);
      meshes.push(im);
    }
    return meshes;
  }

  place(meshes, i, x, y, z, yaw, s = 1, color = null, colorMat = null) {
    E.set(0, yaw, 0);
    Q.setFromEuler(E);
    M4.compose(V.set(x, y, z), Q, S.set(s, s, s));
    for (const im of meshes) {
      im.setMatrixAt(i, M4);
      if (color && (!colorMat || im.userData.matName === colorMat)) im.setColorAt(i, C.set(color));
    }
  }

  h(x, z) { return this.map.walker?.heightAt?.(x, z) ?? 0.36; }
  // 정문 오르막길 · 성신관 앞 마당 높이 (js/campusroad.js)
  slopeAt(x, z) { return this.slope ? this.slope.slopeAt(x, z) : 0; }

  buildLamps() {
    const L = this.data.lights;
    this.lamps = this.instanced('Prop_Lamp', L.length);
    this.lampGlowMat = this.lamps.find((m) => m.userData.matName === 'P_LampGlow')?.material;
    const glowTex = radialTex('rgba(255,210,140,.9)', 'rgba(255,210,140,0)');
    const gg = new THREE.PlaneGeometry(9, 9);
    gg.rotateX(-Math.PI / 2);
    this.lampPools = new THREE.InstancedMesh(gg, new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }), L.length);
    this.lampPools.renderOrder = 5;
    this.lampPools.frustumCulled = false;
    L.forEach(([x, z, a], i) => {
      this.place(this.lamps, i, x, 0, z, a);
      const hx = x + Math.sin(a) * 1.85, hz = z + Math.cos(a) * 1.85;
      M4.makeTranslation(hx, 0.42, hz);
      this.lampPools.setMatrixAt(i, M4);
      this.lampPos.push([hx, 7.3, hz]);
    });
    this.group.add(this.lampPools);
    // 가까운 가로등만 실제 빛 (밤)
    this.lights = Array.from({ length: IS_TOUCH ? 3 : 6 }, () => {
      const p = new THREE.PointLight('#ffcf8a', 0, 26, 1.6);
      this.group.add(p);
      return p;
    });
  }

  buildPoles() {
    const P = this.data.poles;
    const withT = P.map(() => Math.random() < 0.3);
    const nT = withT.filter(Boolean).length;
    const a = this.instanced('Prop_Pole', P.length - nT);
    const b = this.instanced('Prop_PoleT', nT);
    // 전선 방향에 맞춰 완목(가로대) 돌리기
    const dir = P.map(() => null);
    for (const [i, j] of this.data.wires) {
      if (!P[i] || !P[j]) continue;
      const ang = Math.atan2(P[j][0] - P[i][0], P[j][1] - P[i][1]);
      dir[i] ??= ang; dir[j] ??= ang;
    }
    let ia = 0, ib = 0;
    P.forEach(([x, z], k) => {
      const yaw = (dir[k] ?? Math.random() * Math.PI) + Math.PI / 2;
      if (withT[k]) this.place(b, ib++, x, 0, z, yaw); else this.place(a, ia++, x, 0, z, yaw);
    });
    // 전선 (3가닥, 처짐 있는 곡선)
    const W = [];
    const wire = (ax, ay, az, bx, by, bz, sag) => {
      let px = ax, py = ay, pz = az;
      for (let s = 1; s <= 10; s++) {
        const t = s / 10;
        const x = ax + (bx - ax) * t, z = az + (bz - az) * t, y = ay + (by - ay) * t - sag * 4 * t * (1 - t);
        W.push(px, py, pz, x, y, z);
        px = x; py = y; pz = z;
      }
    };
    for (const [i, j] of this.data.wires) {
      const A = P[i], B = P[j];
      if (!A || !B) continue;
      const L = Math.hypot(B[0] - A[0], B[1] - A[1]);
      if (L > 80) continue;
      const nx = -(B[1] - A[1]) / L, nz = (B[0] - A[0]) / L;
      for (const [hgt, o] of [[9.6, -0.8], [9.6, 0.8], [8.75, 0.55], [9.6, 0.3]]) {
        wire(A[0] + nx * o, hgt, A[1] + nz * o, B[0] + nx * o, hgt, B[1] + nz * o, 0.35 + L * 0.012);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(W, 3));
    this.wires = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#23252a', transparent: true, opacity: 0.85 }));
    this.group.add(this.wires);
  }

  buildTrees() {
    const T = this.data.trees;
    // 계절 — 지금 달에 맞춰 나뭇잎 색 (봄 벚꽃 · 여름 초록 · 가을 은행 · 겨울 앙상)
    const mon = new Date().getMonth() + 1;
    const season = mon >= 3 && mon <= 4 ? 'spring' : mon >= 5 && mon <= 9 ? 'summer' : mon >= 10 && mon <= 11 ? 'autumn' : 'winter';
    this.season = season;
    const LEAF = {
      spring: { Prop_Tree: '#6f9a4a', Prop_TreePink: '#f4c3d2', Prop_TreeGinkgo: '#8db35a' },
      summer: { Prop_Tree: '#3f6a30', Prop_TreePink: '#4a7536', Prop_TreeGinkgo: '#56803a' },
      autumn: { Prop_Tree: '#8a7a3a', Prop_TreePink: '#c4532e', Prop_TreeGinkgo: '#e8b923' },
      winter: { Prop_Tree: '#7a6a58', Prop_TreePink: '#6e5d4e', Prop_TreeGinkgo: '#8a7a62' },
    }[season];
    const kinds = T.map(() => { const r = Math.random(); return r < 0.35 ? 'Prop_TreePink' : r < 0.62 ? 'Prop_TreeGinkgo' : 'Prop_Tree'; });
    for (const name of ['Prop_Tree', 'Prop_TreePink', 'Prop_TreeGinkgo']) {
      const list = T.filter((_, i) => kinds[i] === name);
      const ms = this.instanced(name, list.length);
      for (const m of ms) {
        const col = m.geometry.getAttribute('color');
        if (col) {
          m.geometry = m.geometry.clone();
          const c2 = m.geometry.getAttribute('color');
          // 꼭짓점 색은 밝기(그늘)로만 쓰고 색은 계절 색으로
          for (let i = 0; i < c2.count; i++) { const l = 0.3 * c2.getX(i) + 0.59 * c2.getY(i) + 0.11 * c2.getZ(i); const k = Math.min(1, 0.35 + l * 1.1); c2.setXYZ(i, k, k, k); }
          m.material.vertexColors = true;
        }
        if (/Leaf/.test(m.userData.matName)) {
          m.material.color.set(LEAF[name]);
          m.material.roughness = 0.85;
          if (season === 'winter') { m.material.transparent = true; m.material.opacity = 0.35; }
        }
      }
      list.forEach(([x, z], i) => this.place(ms, i, x, 0.36, z, Math.random() * 6.28, rnd(0.8, 1.2)));
    }
    // 봄엔 벚꽃잎 · 가을엔 은행잎이 흩날림
    const N = IS_TOUCH ? 120 : 260;
    const pc = season === 'spring' ? '#fbc8d6' : season === 'autumn' ? '#f0c230' : '#b9c98a';
    this.petals = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.14, 0.1), new THREE.MeshBasicMaterial({ color: pc, side: THREE.DoubleSide, transparent: true, opacity: 0.95 }), N);
    this.petals.frustumCulled = false;
    this.petals.userData.p = Array.from({ length: N }, () => ({ x: (Math.random() - 0.5) * 70, y: Math.random() * 14, z: (Math.random() - 0.5) * 70, r: Math.random() * 6, s: 0.6 + Math.random() * 0.8, w: Math.random() * 6 }));
    this.petals.visible = false;
    this.petalsOn = season === 'spring' || season === 'autumn';
    this.group.add(this.petals);
  }

  buildParked() {
    const cars = this.data.cars;
    const body = this.instanced('Prop_CarBody', cars.length);
    const det = this.instanced('Prop_CarDetail', cars.length);
    cars.forEach(([x, z, a, ci], i) => {
      this.place(body, i, x, 0.2, z, a, 1, CAR[ci % CAR.length]);
      this.place(det, i, x, 0.2, z, a);
    });
    const sc = this.data.scooters;
    const sm = this.instanced('Prop_Scooter', sc.length);
    sc.forEach(([x, z, a], i) => this.place(sm, i, x, 0.3, z, a, 1, pick(['#f4f4f2', '#e0523f', '#2a2c30', '#8fb0c9']), 'P_ScooterPaint'));
  }

  buildExits() {
    const ex = this.data.exits;
    const m = this.instanced('Prop_Exit', ex.length);
    ex.forEach(([n, x, z], i) => {
      this.place(m, i, x, 0.36, z, 0);
      this.sprite(canvasTex(96, 96, (g) => {
        g.fillStyle = '#f5c518'; g.beginPath(); g.arc(48, 48, 44, 0, 7); g.fill();
        g.fillStyle = '#23252b'; g.font = '800 56px "Pretendard Variable", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(n, 48, 52);
      }), 1.3, 1.3, x, 3.9, z);
    });
  }

  buildAwnings() {
    const A = this.data.awnings;
    const tex = canvasTex(64, 16, (g, w, h) => {
      for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#ffffff' : '#d9d9d9'; g.fillRect(i * 8, 0, 8, h); }
      g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, h - 3, w, 3);
    });
    tex.wrapS = THREE.RepeatWrapping;
    tex.magFilter = THREE.NearestFilter;
    const geo = new THREE.BoxGeometry(1, 0.12, 1.35);
    const im = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 }), A.length);
    im.castShadow = true;
    im.receiveShadow = true;
    const s = new THREE.Vector3();
    const inFront = (x, z) => this.fronts?.some((F) => {
      const dx = x - F.front.x, dz = z - F.front.z;
      const along = dx * F.u.x + dz * F.u.y, out = dx * F.n.x + dz * F.n.y;
      return Math.abs(along) < F.W / 2 + 1 && out < 2.5 && out > -F.D - 1;
    });
    A.forEach(([x, z, a, w, ci], i) => {
      const nx = Math.sin(a), nz = Math.cos(a);
      if (inFront(x, z)) { M4.makeScale(0, 0, 0); im.setMatrixAt(i, M4); im.setColorAt(i, C.set('#000')); return; }
      E.set(0.3, a, 0, 'YXZ');
      Q.setFromEuler(E);
      M4.compose(V.set(x + nx * 0.72, 2.75, z + nz * 0.72), Q, s.set(w, 1, 1));
      im.setMatrixAt(i, M4);
      im.setColorAt(i, C.set(AWN[ci % AWN.length]));
    });
    this.group.add(im);
    this.awnings = im;
  }

  // 간판 — 캔버스 하나에 모아 한 번에 그림 (실제 가게 이름)
  buildSigns() {
    const SG = this.data.signs;
    const AW = 2048, SH = 96;
    const cv = document.createElement('canvas');
    cv.width = AW; cv.height = 2048;
    const g = cv.getContext('2d');
    let cx = 0, cy = 0;
    const pos = [], uv = [], nor = [];
    const box = [];
    const add = (x, z, a, w, y, h, draw) => {
      const pw = Math.min(AW, Math.round(SH * (w / h)));
      if (cx + pw > AW) { cx = 0; cy += SH; }
      if (cy + SH > cv.height) return;
      g.save(); g.translate(cx, cy); draw(g, pw, SH); g.restore();
      const u0 = cx / AW, u1 = (cx + pw) / AW, v1 = 1 - cy / cv.height, v0 = 1 - (cy + SH) / cv.height;
      cx += pw;
      const nx = Math.sin(a), nz = Math.cos(a), rx = Math.cos(a), rz = -Math.sin(a);
      const ox = x + nx * 0.2, oz = z + nz * 0.2, hw = w / 2, hh = h / 2;
      const P = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]].map(([lx, ly]) => [ox + rx * lx, y + ly, oz + rz * lx]);
      const U = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
      for (const k of [0, 1, 2, 0, 2, 3]) { pos.push(...P[k]); nor.push(nx, 0, nz); uv.push(...U[k]); }
      box.push([x + nx * 0.1, y, z + nz * 0.1, a, w + 0.12, h + 0.12]);
    };
    const board = (bg, text, sub) => (c, w, h) => {
      c.fillStyle = bg; c.fillRect(0, 0, w, h);
      c.fillStyle = 'rgba(255,255,255,.85)'; c.fillRect(4, 4, w - 8, 3); c.fillRect(4, h - 7, w - 8, 3);
      c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.font = `800 ${sub ? 40 : 52}px "Pretendard Variable", "Apple SD Gothic Neo", sans-serif`;
      c.fillText(text, w / 2, sub ? h * 0.42 : h / 2 + 2, w - 18);
      if (sub) { c.font = '700 22px "Pretendard Variable", sans-serif'; c.globalAlpha = 0.85; c.fillText(sub, w / 2, h * 0.78, w - 18); c.globalAlpha = 1; }
    };
    SG.forEach(([x, z, a, w, y, name, cat], i) => {
      add(x, z, a, Math.max(2.4, w), Math.max(2.6, y), 0.85, board(SIGNC[cat] || '#333', name));
      this.shops.push({ k: `${name}@${i}`, name, cat, x: x + Math.sin(a) * 2.2, z: z + Math.cos(a) * 2.2 });
    });
    // 추천 공간마다 — 문 위에 큰 간판
    const geo = this.map.geo;
    const COL = { '스터디카페': '#2f6fd6', '카페': '#c47a26', '디저트카페': '#d4901a' };
    this.placeSigns = [];
    for (const p of this.map.places) {
      const gp = geo.places.find((q) => q.id === p.id);
      if (!gp?.door) continue;
      const [dx, dz] = gp.door;
      const anchor = this.map.pins.get(p.id)?.anchor;
      const a = anchor ? Math.atan2(dx - anchor.x, dz - anchor.z) : 0;
      const floorY = 3.1 + ((gp.floor || '1층').match(/\d/)?.[0] - 1 || 0) * 3.2;
      if (STOREFRONTS.includes(p.id)) { this.placeSigns.push({ id: p.id, x: dx, z: dz }); continue; }
      add(dx, dz, a, Math.min(7, 2.2 + p.name.length * 0.42), Math.max(3.1, floorY), 1.25, board(COL[p.category] || '#2f6fd6', p.name.replace(/ (성신여대|서울성신여대|안암성북천|성신여대입구역|성신여대정문|워크스페이스 성신여대)점?$/, ''), `${p.category} · 공부각 추천`));
      this.placeSigns.push({ id: p.id, x: dx + Math.sin(a) * 1.6, z: dz + Math.cos(a) * 1.6 });
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geom.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geom.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    this.signMat = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0, roughness: 0.55 });
    const mesh = new THREE.Mesh(geom, this.signMat);
    mesh.receiveShadow = true;
    this.group.add(mesh);
    const back = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 0.16), new THREE.MeshStandardMaterial({ color: '#2b2d31', roughness: 0.6 }), box.length);
    box.forEach(([x, y, z, a, w, h], i) => { E.set(0, a, 0); Q.setFromEuler(E); M4.compose(V.set(x, y, z), Q, S.set(w, h, 1)); back.setMatrixAt(i, M4); });
    back.castShadow = true;
    this.group.add(back);
  }

  sprite(tex, w, h, x, y, z) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false }));
    s.scale.set(w, h, 1);
    s.position.set(x, y, z);
    this.group.add(s);
    return s;
  }

  buildLandmarks() {
    const d = this.data;
    const st = canvasTex(640, 150, (g, W, H) => {
      g.fillStyle = '#23252b'; rrect(g, 6, 6, W - 12, H - 12, 24); g.fill();
      g.fillStyle = '#fff'; g.font = '800 58px "Pretendard Variable", sans-serif'; g.textBaseline = 'middle'; g.fillText('성신여대입구역', 150, 60);
      g.font = '700 26px "Pretendard Variable", sans-serif'; g.fillStyle = '#c9ccd2'; g.fillText('4호선 · 우이신설선', 152, 112);
      g.fillStyle = '#00a5de'; g.beginPath(); g.arc(78, 75, 44, 0, 7); g.fill();
      g.fillStyle = '#fff'; g.font = '800 50px "Pretendard Variable", sans-serif'; g.textAlign = 'center'; g.fillText('4', 78, 78);
    });
    this.sprite(st, 12, 2.8, d.station[0], 11, d.station[1]);
    const [gx, gz, gd] = d.gate;
    this.buildGate(gx, gz, gd);
    for (const [n, x, z] of d.campus) {
      const t = canvasTex(360, 90, (g, W, H) => {
        g.fillStyle = 'rgba(58,79,143,.92)'; rrect(g, 4, 4, W - 8, H - 8, 16); g.fill();
        g.fillStyle = '#fff'; g.font = '800 48px "Pretendard Variable", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(n, W / 2, H / 2 + 2);
      });
      this.sprite(t, 5.2, 1.3, x, 16, z);
    }
  }

  /* ── 달리는 차 ─────────────────────────────────── */
  buildTraffic() {
    const lanes = this.data.lanes.filter(([hw, , , line]) => polyLen(line) > 60);
    this.lanes = lanes.map(([hw, n, oneway, line]) => ({ hw, n, oneway, line, L: polyLen(line) }));
    const N = this.lanes.length ? (IS_TOUCH ? 10 : 18) : 0;
    this.carBody = this.instanced('Prop_CarBody', N);
    this.carDet = this.instanced('Prop_CarDetail', N);
    for (const m of this.carDet) if (m.userData.matName === 'P_Headlight') { this.headMat = m.material; m.material.emissive = new THREE.Color('#fff4d6'); }
    for (const m of this.carDet) if (m.userData.matName === 'P_Taillight') { this.tailMat = m.material; m.material.emissive = new THREE.Color('#ff2a1a'); }
    for (let i = 0; i < N; i++) {
      const lane = this.lanes[i % this.lanes.length];
      const dir = lane.oneway ? 1 : (Math.random() < 0.5 ? 1 : -1);
      const half = ROAD_HALF[lane.hw] || 5;
      const per = Math.max(1, Math.floor(lane.n / (lane.oneway ? 1 : 2)));
      const k = (Math.random() * per) | 0;
      const off = lane.oneway ? -half + (k + 0.5) * (2 * half / per) : ((k + 0.5) * (half - 0.6) / per);
      this.traffic.push({ lane, s: Math.random() * lane.L, dir, off, v: rnd(7, 12), cur: 0, color: pick(CAR), i });
      for (const m of this.carBody) m.setColorAt(i, C.set(this.traffic[i].color));
    }
  }

  updateTraffic(dt, player) {
    for (const c of this.traffic) {
      const p = along(c.lane.line, c.dir > 0 ? c.s : c.lane.L - c.s, c.dir > 0 ? c.off : -c.off);
      const yaw = c.dir > 0 ? p.yaw : p.yaw + Math.PI;
      // 앞에 사람이 있으면 멈춤
      let want = c.v;
      if (player) {
        const fx = Math.sin(yaw), fz = Math.cos(yaw);
        const rx = player.x - p.x, rz = player.z - p.z;
        const ahead = rx * fx + rz * fz, side = Math.abs(rx * fz - rz * fx);
        if (ahead > 0 && ahead < 9 && side < 1.8) want = 0;
      }
      c.cur += (want - c.cur) * Math.min(1, dt * (want < c.cur ? 4 : 1.2));
      c.s += c.cur * dt;
      if (c.s > c.lane.L) { c.s = 0; if (!c.lane.oneway) c.dir *= -1; }
      c.x = p.x; c.z = p.z; c.yaw = yaw;
      this.place(this.carBody, c.i, p.x, 0.2, p.z, yaw);
      this.place(this.carDet, c.i, p.x, 0.2, p.z, yaw);
    }
    for (const m of [...this.carBody, ...this.carDet]) m.instanceMatrix.needsUpdate = true;
  }

  /* ── 성신여대 정문 (사진 참고) ─────────────────────
     회색 화강암 블록 기둥 두 개 + 세로 현판 · 기둥 사이 파란 현수막 · 은색 철제 미닫이문 · 양옆 낮은 돌담 */
  buildGate(gx, gz, gd) {
    const [ux, uz] = gd;
    const gate = new THREE.Group();
    gate.position.set(gx, this.h(gx, gz), gz);
    gate.rotation.y = Math.atan2(ux, uz);   // 앞(+z) = 캠퍼스 안쪽으로 들어가는 방향
    // 돌 블록 텍스처 (밝은 화강암 · 가운데는 짙은 벽돌 모양 돌)
    const stone = (light) => canvasTex(256, 512, (g, W, H) => {
      g.fillStyle = light ? '#b9b8b2' : '#8e8d88'; g.fillRect(0, 0, W, H);
      const bh = light ? 64 : 22, bw = light ? 128 : 48;
      for (let y = 0, r = 0; y < H; y += bh, r++) {
        for (let x = (r % 2) * -bw / 2; x < W; x += bw) {
          const v = (light ? 175 : 128) + Math.random() * 40 - 20;
          g.fillStyle = `rgb(${v},${v - 1},${v - 5})`;
          g.fillRect(x + 2, y + 2, bw - 4, bh - 4);
          for (let k = 0; k < 30; k++) { g.fillStyle = `rgba(${Math.random() < .5 ? '40,40,40' : '240,240,235'},.12)`; g.fillRect(x + Math.random() * bw, y + Math.random() * bh, 2, 2); }
        }
      }
    });
    const lightM = new THREE.MeshStandardMaterial({ map: stone(true), roughness: 0.85 });
    const darkM = new THREE.MeshStandardMaterial({ map: stone(false), roughness: 0.9 });
    const box = (w, h, d, m, x, y, z) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.castShadow = b.receiveShadow = true; gate.add(b); return b; };
    const half = 4.2;   // 길 폭 8.4m
    for (const sd of [-1, 1]) {
      const cx = sd * (half + 0.9);
      // 기둥: 양쪽 모서리는 밝은 화강암, 가운데는 짙은 돌
      box(0.5, 5.4, 1.6, lightM, cx - 0.65, 2.7, 0);
      box(0.5, 5.4, 1.6, lightM, cx + 0.65, 2.7, 0);
      box(0.82, 5.2, 1.3, darkM, cx, 2.6, 0);
      box(1.9, 0.25, 1.75, lightM, cx, 5.5, 0);
      // 세로 현판 (검은 돌판에 흰 글씨)
      const plaque = canvasTex(64, 320, (g, W, H) => {
        g.fillStyle = '#2b2b2b'; g.fillRect(0, 0, W, H);
        g.fillStyle = '#e9e6dc'; g.font = '700 40px "Noto Serif KR", serif'; g.textAlign = 'center';
        [...(sd < 0 ? '성신여자대학교' : '수정캠퍼스')].forEach((ch, i, a) => g.fillText(ch, W / 2, 46 + i * (H - 60) / Math.max(1, a.length - 1) * 0.95));
      });
      const p = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 2.1), new THREE.MeshStandardMaterial({ map: plaque, roughness: 0.4 }));
      p.position.set(cx, 3.2, -0.66);
      p.rotation.y = Math.PI;
      gate.add(p);
      // 바깥쪽 낮은 돌담
      box(3.4, 3.0, 1.4, lightM, sd * (half + 3.6), 1.5, 0.2);
    }
    // 은색 철제 미닫이문 (열려서 기둥 옆에 접혀 있음)
    const barM = new THREE.MeshStandardMaterial({ color: '#c9d2cf', roughness: 0.35, metalness: 0.6 });
    const gatePanel = (x, w) => {
      const n = Math.round(w / 0.16);
      const g = new THREE.InstancedMesh(new THREE.BoxGeometry(0.05, 2.6, 0.05), barM, n);
      const m = new THREE.Matrix4();
      for (let i = 0; i < n; i++) { m.makeTranslation(x - w / 2 + (i + 0.5) * (w / n), 1.35, 0.95); g.setMatrixAt(i, m); }
      g.castShadow = true;
      gate.add(g);
      for (const y of [0.15, 1.4, 2.6]) box(w, 0.08, 0.08, barM, x, y, 0.95);
    };
    gatePanel(-half + 0.5, 0.9);
    gatePanel(half - 0.5, 0.9);
    gatePanel(half + 3.6, 3.2);
    // 기둥 사이 파란 현수막
    const banner = canvasTex(1024, 128, (g, W, H) => {
      g.fillStyle = '#2f43b8'; g.fillRect(0, 0, W, H);
      g.strokeStyle = '#ffffff'; g.lineWidth = 6; g.strokeRect(8, 8, W - 16, H - 16);
      g.fillStyle = '#ffffff'; g.font = '800 58px "Pretendard Variable", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('성신여자대학교 수정캠퍼스', W / 2, 60);
      g.fillStyle = '#ffd34d'; g.font = '800 48px sans-serif'; g.fillText('환', 70, 64); g.fillText('영', W - 70, 64);
    });
    // 앞뒤 두 장 — 밖에서도 안에서도 글자가 바로 읽힘
    for (const back of [false, true]) {
      const bm = new THREE.Mesh(new THREE.PlaneGeometry(half * 2, 1.05), new THREE.MeshStandardMaterial({ map: banner, roughness: 0.7 }));
      bm.position.set(0, 4.3, back ? -0.18 : -0.22);
      bm.rotation.y = back ? 0 : Math.PI;
      gate.add(bm);
    }
    this.group.add(gate);
  }

  /* ── 행인 ─────────────────────────────────────── */
  spawnNPCs() {
    const n = IS_TOUCH ? 8 : 16;
    this.roads = this.data.roads.map(([name, hw, line]) => ({ name, hw, line, L: polyLen(line) })).filter((r) => r.L > 25);
    for (let i = 0; i < n; i++) {
      const p = makePerson(randomOutfit());
      p.visible = false;
      this.group.add(p);
      this.npcs.push({ p, road: null, s: 0, dir: 1, off: 0, v: rnd(1.1, 1.6), wait: Math.random() * 3 });
    }
  }

  assignRoad(n, focus, r0 = 25, r1 = 130) {
    for (let k = 0; k < 30; k++) {
      const r = pick(this.roads);
      const s = Math.random() * r.L;
      const q = along(r.line, s);
      const d = Math.hypot(q.x - focus.x, q.z - focus.z);
      if (d < r0 || d > r1) continue;
      const half = ROAD_HALF[r.hw] || 2;
      const off = (Math.random() < 0.5 ? -1 : 1) * Math.max(0.8, half + (half > 5 ? 1.6 : -0.8));
      const w = this.map.walker;
      const pt = along(r.line, s, off);
      if (w?.blocked(pt.x, pt.z, 0.3)) continue;
      Object.assign(n, { road: r, s, dir: Math.random() < 0.5 ? 1 : -1, off });
      n.p.visible = true;
      return true;
    }
    return false;
  }

  updateNPCs(dt, focus) {
    if (!this.npcs.length) this.spawnNPCs();
    const w = this.map.walker;
    for (const n of this.npcs) {
      if (!n.road || Math.hypot(n.p.position.x - focus.x, n.p.position.z - focus.z) > 190) { if (!this.assignRoad(n, focus, n.road ? 70 : 20, 150)) continue; }
      if (n.wait > 0) { n.wait -= dt; animPerson(n.p, 0, dt, 0.2); continue; }
      n.s += n.dir * n.v * dt;
      if (n.s < 0 || n.s > n.road.L) { n.dir *= -1; n.s = Math.max(0, Math.min(n.road.L, n.s)); n.wait = 1 + Math.random() * 3; continue; }
      const q = along(n.road.line, n.s, n.off);
      if (w?.blocked(q.x, q.z, 0.25)) { n.dir *= -1; n.wait = 0.5; continue; }
      // 플레이어와 부딪히지 않게
      if (focus.isPlayer && Math.hypot(q.x - focus.x, q.z - focus.z) < 0.9) { n.wait = 0.4; continue; }
      const yaw = n.dir > 0 ? q.yaw : q.yaw + Math.PI;
      n.p.position.set(q.x, this.h(q.x, q.z), q.z);
      let dy = yaw - n.p.rotation.y;
      dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      n.p.rotation.y += dy * Math.min(1, dt * 8);
      animPerson(n.p, 0.85, dt, n.v);
    }
  }

  /* ── 밤 ───────────────────────────────────────── */
  setNight(k) {
    this.night = k;
    if (this.lampGlowMat) { this.lampGlowMat.emissive = new THREE.Color('#ffd79a'); this.lampGlowMat.emissiveIntensity = k * 2; }
    this.lampPools.material.opacity = k * 0.45;
    this.lampPools.visible = k > 0.02;
    if (this.signMat) this.signMat.emissiveIntensity = k * 0.55;
    for (const sf of this.storefronts || []) for (const [m, d, n] of sf.mats) m.emissiveIntensity = d + (n - d) * k;
    if (this.headMat) this.headMat.emissiveIntensity = 0.3 + k * 3;
    if (this.tailMat) this.tailMat.emissiveIntensity = 0.3 + k * 2;
    this.wires.material.opacity = 0.85 - k * 0.4;
  }

  update(dt, t, focus, walking) {
    if (!this.ready) return;
    this.updateTraffic(dt, walking ? focus : null);
    if (walking) this.updateNPCs(dt, focus);
    else for (const n of this.npcs) n.p.visible = false;
    // 가까운 가로등에 실제 빛
    if (this.night > 0.05 && walking) {
      const near = this.lampPos.map((p, i) => [i, (p[0] - focus.x) ** 2 + (p[2] - focus.z) ** 2]).sort((a, b) => a[1] - b[1]);
      this.lights.forEach((l, k) => {
        const p = this.lampPos[near[k][0]];
        l.position.set(p[0], p[1] - 0.4, p[2]);
        l.intensity = this.night * 9;
      });
    } else this.lights.forEach((l) => { l.intensity = 0; });
    // 벚꽃잎 · 은행잎 (걷는 중에만)
    this.petals.visible = walking && this.petalsOn;
    if (this.petals.visible) {
      const P = this.petals.userData.p;
      for (let i = 0; i < P.length; i++) {
        const q = P[i];
        q.y -= dt * 0.6 * q.s; q.r += dt * q.s; q.w += dt;
        if (q.y < 0.05) { q.y = 12 + Math.random() * 4; q.x = (Math.random() - 0.5) * 70; q.z = (Math.random() - 0.5) * 70; }
        E.set(q.r, q.r * 0.7, 0);
        Q.setFromEuler(E);
        M4.compose(V.set(focus.x + q.x + Math.sin(q.w) * 0.6, q.y, focus.z + q.z), Q, S.set(1, 1, 1));
        this.petals.setMatrixAt(i, M4);
      }
      this.petals.instanceMatrix.needsUpdate = true;
    }
  }

  /* ── 부딪힘 (가로등 · 전봇대 · 가로수 · 주차된 차 · 출입구) ── */
  buildObstacles() {
    this.obst = new Map();
    const add = (x, z, r) => {
      const k = `${Math.floor(x / 8)},${Math.floor(z / 8)}`;
      if (!this.obst.has(k)) this.obst.set(k, []);
      this.obst.get(k).push([x, z, r]);
    };
    const d = this.data;
    for (const [x, z] of d.lights) add(x, z, 0.22);
    for (const [x, z] of d.poles) add(x, z, 0.26);
    for (const [x, z] of d.trees) add(x, z, 0.32);
    for (const [x, z, a] of d.cars) for (const o of [-1.45, 0, 1.45]) add(x + Math.sin(a) * o, z + Math.cos(a) * o, 0.92);
    for (const [x, z] of d.scooters) add(x, z, 0.45);
    for (const [, x, z] of d.exits) for (const o of [-1.5, 0, 1.5]) add(x, z + o, 1.45);
  }
  // 반지름 r 인 원이 부딪히면 밀어낼 벡터 [dx, dz]
  collide(x, z, r) {
    if (!this.obst) return null;
    const cx = Math.floor(x / 8), cz = Math.floor(z / 8);
    let px = 0, pz = 0, hit = false;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const L = this.obst.get(`${cx + i},${cz + j}`);
      if (!L) continue;
      for (const [ox, oz, or] of L) {
        const dx = x - ox, dz = z - oz, dd = Math.hypot(dx, dz), m = r + or;
        if (dd < m && dd > 1e-4) { px += (dx / dd) * (m - dd); pz += (dz / dd) * (m - dd); hit = true; }
      }
    }
    // 달리는 차
    for (const c of this.traffic) {
      if (c.x === undefined) continue;
      for (const o of [-1.4, 0, 1.4]) {
        const ox = c.x + Math.sin(c.yaw) * o, oz = c.z + Math.cos(c.yaw) * o;
        const dx = x - ox, dz = z - oz, dd = Math.hypot(dx, dz), m = r + 0.95;
        if (dd < m && dd > 1e-4) { px += (dx / dd) * (m - dd); pz += (dz / dd) * (m - dd); hit = true; }
      }
    }
    return hit ? [px, pz] : null;
  }

  // 지금 서 있는 길 이름 (이름 있는 도로만)
  roadAt(x, z) {
    let best = null, bd = Infinity;
    for (const [name, hw, line] of this.data.roads) {
      if (!name) continue;
      const lim = (ROAD_HALF[hw] || 3) + 5;
      for (let i = 1; i < line.length; i++) {
        const [ax, az] = line[i - 1], [bx, bz] = line[i];
        if (Math.min(ax, bx) - lim > x || Math.max(ax, bx) + lim < x || Math.min(az, bz) - lim > z || Math.max(az, bz) + lim < z) continue;
        const vx = bx - ax, vz = bz - az, L2 = vx * vx + vz * vz || 1;
        const t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / L2));
        const d = Math.hypot(x - ax - vx * t, z - az - vz * t) - lim * 0.3;
        if (d < lim && d < bd) { bd = d; best = name; }
      }
    }
    return best;
  }

  nearestShop(x, z, r = 7) {
    let best = null, bd = r;
    for (const s of this.shops) { const d = Math.hypot(s.x - x, s.z - z); if (d < bd) { bd = d; best = s; } }
    return best;
  }
}

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
function radialTex(a, b) {
  return canvasTex(128, 128, (g, w, h) => { const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, a); gr.addColorStop(1, b); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
}
function rrect(g, x, y, w, h, r) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
