/* ────────────────────────────────────────────────────────────
   걷기 모드 — 「성신여대 픽셀 거리」 스타일 블록 캐릭터(js/person.js)로 실제 거리를 걸어 다닙니다.
   · 3인칭(어깨 너머) / 1인칭 시점 (V) · 걸음에 맞춘 카메라 흔들림
   · 보도(0.36m) · 차도(0.2m) · 광장 높이를 따라 오르내림, 연석 턱
   · 건물 · 하천 충돌 (1m 격자) + 가로등 · 전봇대 · 가로수 · 주차된 차 충돌 (js/city.js)
   · 나침반 · 미니맵(충돌 격자로 그림) · 지금 걷는 길 이름 · 가게 도감 · 공간 스탬프
   · 길 안내 (격자 A* → 발자국 점) + 자동 걷기 (N)
   · 실내 — 실내가 있는 가게 문 앞에 도착하면 자동으로 들어감 · 문으로 걸어 나오거나 I 로 밖으로 (js/interior.js)
   · 의자에 앉기 (F) — 매장 안 빈 의자 가까이에서 · 움직이면 일어남
   입력은 키보드 · 마우스 · 브라우저 손 제스처 · TouchDesigner 가 같은 setInput/turn 을 씁니다.
   ──────────────────────────────────────────────────────────── */
import * as THREE from 'three';
import { makePerson, animPerson, OUTFITS } from './person.js';
import { loadRealPeople, realReady, sitRealPerson } from './realperson.js';
import { hasInterior, getInterior } from './interior.js';
import './studyroom.js';        // 스터디위드미 라운지 실내 (registerRoom)
import './withstudy.js';        // 위드스터디 라운지 실내 (registerRoom)
import './myspace.js';          // 마이스페이스 실내 (registerRoom)

const R = 560;
const CELL = 1;
const N = Math.ceil((R * 2) / CELL);
const WALK = 1.5;           // m/s — 실사 캐릭터 걷기 동작과 발걸음이 맞는 속도 (발이 미끄러지지 않게)
const RUN = 9.5;            // m/s — 달리기 (Shift · 걷기보다 훨씬 빠르게 · 달리기 동작도 그만큼 빨리 재생)
const AUTO = 5;
const BODY_R = 0.34;
const ARRIVE_DOOR = 9;
const ENTER_DOOR = 4.5;      // 이만큼 문에 가까워지면 자동으로 매장 안으로
const TAU = Math.PI * 2;
const wrap = (a) => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const BLOCK_ROLES = new Set(['bld', 'bldWarm', 'bldFill', 'bldTall', 'bldCampus', 'spot']);
// 표면 높이 (cm) — Blender 지도와 같은 값
const H_OF = { roadMinor: 16, roadMajor: 20, cross: 20, path: 26, side: 36, curb: 36, campus: 3, green: 6, bank: 5 };
const LS = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* 저장 불가 */ } },
};

export class Walker {
  constructor(map, cb = {}) {
    this.map = map;
    this.cb = cb;
    this.active = false;
    this.view = 'third';
    this.pos = new THREE.Vector3();
    this.vy = 0;
    this.air = 0;               // 점프 높이
    this.ground = 0;            // 발밑 표면 높이 (부드럽게)
    this.yaw = Math.PI;         // 캐릭터가 바라보는 방향 (0 = +Z, π = 북쪽)
    this.camYaw = Math.PI;
    this.camPitch = 0.16;
    this.input = { x: 0, z: 0, run: false };
    this.joy = { x: 0, y: 0, t: 0 };
    this.speed = 0;
    this.target = null;         // 목적지 place id
    this.path = [];
    this.auto = false;
    this.blend = 0;
    this.arrived = null;
    this.idle = 0;
    this.lastStep = 0;
    this.roadName = '';
    this.shopNear = null;
    this.stamps = new Set(LS.get('gbk_stamps', []));
    this.found = new Set(LS.get('gbk_shops', []));
    this.outfitIndex = LS.get('gbk_outfit', 0) % OUTFITS.length;
    this.room = null;           // 지금 들어가 있는 실내 (js/interior.js)
    this.seat = null;           // 앉아 있는 의자
    this.seatNear = null;       // 가까운 빈 의자
    this.roomId = null;
  }
  // 지도 위 위치 — 실내에 있으면 들어간 가게 문 앞
  get worldPos() { return this.room ? this.outPos : this.pos; }

  async load() {
    await loadRealPeople();
    this.makeModel();
    this.buildGrid();
    this.buildDoors();
    this.buildBeams();
    this.buildTrail();
    this.buildMinimap();
    this.spawn();
  }

  makeModel() {
    const old = this.model;
    this.model = makePerson(OUTFITS[this.outfitIndex]);
    this.model.visible = old ? old.visible : false;
    if (old) { this.model.position.copy(old.position); this.model.rotation.copy(old.rotation); old.removeFromParent(); }
    this.map.scene.add(this.model);
  }
  setOutfit(i) {
    this.outfitIndex = ((i ?? this.outfitIndex + 1) + OUTFITS.length) % OUTFITS.length;
    LS.set('gbk_outfit', this.outfitIndex);
    this.makeModel();
    return OUTFITS[this.outfitIndex];
  }
  get outfit() { return OUTFITS[this.outfitIndex]; }

  /* ── 충돌 · 높이 격자 ────────────────────────────── */
  buildGrid() {
    const g = new Uint8Array(N * N);         // 0 길 · 1 건물 · 2 물
    const road = new Uint8Array(N * N);
    const hgt = new Uint8Array(N * N);       // 표면 높이 cm
    const v0 = new THREE.Vector3(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3();
    const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), nrm = new THREE.Vector3();
    const raster = (mesh, arr, val, needUp, useMax) => {
      mesh.updateWorldMatrix(true, false);
      const pos = mesh.geometry.getAttribute('position');
      const idx = mesh.geometry.getIndex();
      const tri = idx ? idx.count / 3 : pos.count / 3;
      for (let t = 0; t < tri; t++) {
        const a = idx ? idx.getX(t * 3) : t * 3, b = idx ? idx.getX(t * 3 + 1) : t * 3 + 1, c = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
        v0.fromBufferAttribute(pos, a).applyMatrix4(mesh.matrixWorld);
        v1.fromBufferAttribute(pos, b).applyMatrix4(mesh.matrixWorld);
        v2.fromBufferAttribute(pos, c).applyMatrix4(mesh.matrixWorld);
        if (needUp) {
          nrm.crossVectors(e1.subVectors(v1, v0), e2.subVectors(v2, v0)).normalize();
          if (Math.abs(nrm.y) < 0.7) continue;
        }
        const x0 = Math.min(v0.x, v1.x, v2.x), x1 = Math.max(v0.x, v1.x, v2.x);
        const z0 = Math.min(v0.z, v1.z, v2.z), z1 = Math.max(v0.z, v1.z, v2.z);
        const i0 = Math.max(0, Math.floor((x0 + R) / CELL)), i1 = Math.min(N - 1, Math.floor((x1 + R) / CELL));
        const j0 = Math.max(0, Math.floor((z0 + R) / CELL)), j1 = Math.min(N - 1, Math.floor((z1 + R) / CELL));
        const d = (v1.z - v2.z) * (v0.x - v2.x) + (v2.x - v1.x) * (v0.z - v2.z) || 1e-9;
        for (let i = i0; i <= i1; i++) {
          const px = i * CELL - R + CELL / 2;
          for (let j = j0; j <= j1; j++) {
            const pz = j * CELL - R + CELL / 2;
            const w0 = ((v1.z - v2.z) * (px - v2.x) + (v2.x - v1.x) * (pz - v2.z)) / d;
            const w1 = ((v2.z - v0.z) * (px - v2.x) + (v0.x - v2.x) * (pz - v2.z)) / d;
            if (w0 >= -0.02 && w1 >= -0.02 && 1 - w0 - w1 >= -0.02) {
              const k = j * N + i;
              arr[k] = useMax ? Math.max(arr[k], val) : val;
            }
          }
        }
      }
    };
    const meshes = [];
    this.map.model.traverse((o) => { if (o.isMesh && o.userData.role) meshes.push(o); });
    for (const o of meshes) {
      const role = o.userData.role;
      if (role === 'water') raster(o, g, 2, false);
      if (role === 'roadMajor' || role === 'roadMinor' || role === 'path') raster(o, road, 1, false);
      if (H_OF[role] !== undefined) raster(o, hgt, H_OF[role], role === 'side' || role === 'curb', true);
    }
    for (let k = 0; k < g.length; k++) if (g[k] === 2 && road[k]) g[k] = 0;   // 다리
    for (const o of meshes) if (BLOCK_ROLES.has(o.userData.role)) raster(o, g, 1, true);
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const x = i * CELL - R + 0.5, z = j * CELL - R + 0.5;
      if (x * x + z * z > (R - 6) * (R - 6)) g[j * N + i] = 1;
    }
    this.grid = g;
    this.road = road;
    this.hgt = hgt;
  }

  cellAt(x, z) {
    if (this.room) return this.room.cellAt(x, z);
    const i = Math.floor((x + R) / CELL), j = Math.floor((z + R) / CELL);
    if (i < 0 || j < 0 || i >= N || j >= N) return 1;
    return this.grid[j * N + i];
  }
  // 발밑 표면 높이 (m) — 주변 4칸을 보간해 연석이 계단처럼 튀지 않게
  heightAt(x, z) {
    if (this.room) return 0;
    const fx = (x + R) / CELL - 0.5, fz = (z + R) / CELL - 0.5;
    const i = Math.floor(fx), j = Math.floor(fz);
    if (i < 0 || j < 0 || i >= N - 1 || j >= N - 1) return 0;
    const tx = fx - i, tz = fz - j;
    const H = this.hgt;
    const a = H[j * N + i], b = H[j * N + i + 1], c = H[(j + 1) * N + i], d = H[(j + 1) * N + i + 1];
    const base = ((a * (1 - tx) + b * tx) * (1 - tz) + (c * (1 - tx) + d * tx) * tz) / 100;
    return Math.max(base, this.map.city?.slopeAt?.(x, z) ?? 0);    // 정문 오르막길 · 성신관 앞 마당
  }
  blocked(x, z, r = BODY_R) {
    if (this.cellAt(x, z)) return true;
    // 오르막길 옆 옹벽 · 마당 가장자리: 갑자기 0.7m 넘게 높아지는 곳은 못 올라감 (길로만 올라가기)
    if (!this.room && this.map.city?.slopeAt) {
      const to = this.map.city.slopeAt(x, z), from = this.map.city.slopeAt(this.pos.x, this.pos.z);
      if (to - this.ground > 0.7) return true;
      if (from > 0.4 && to < from - 0.7) return true;      // 옹벽 위에서 떨어지지 않게
    }
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * TAU;
      if (this.cellAt(x + Math.cos(a) * r, z + Math.sin(a) * r)) return true;
    }
    return false;
  }
  freeNear(x, z, maxR = 60) {
    if (!this.blocked(x, z)) return new THREE.Vector3(x, 0, z);
    for (let r = 1; r < maxR; r += 1) {
      for (let k = 0; k < 24; k++) {
        const a = (k / 24) * TAU;
        const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
        if (!this.blocked(px, pz, 0.6)) return new THREE.Vector3(px, 0, pz);
      }
    }
    return new THREE.Vector3(x, 0, z);
  }

  spawn(at) {
    let p = at;
    const st = this.map.routes?.start;
    if (!p && st) p = new THREE.Vector3(st.x, 0, st.z);   // 성신여대 정문에서 시작 (길 안내 출발점과 같은 곳)
    if (!p) {
      // 길 안내 데이터가 없으면 성신여대입구역 1번 출구 앞에서 시작
      const ex = this.map.city?.data?.exits?.find((e) => String(e[0]) === '1') || this.map.city?.data?.exits?.[0];
      p = new THREE.Vector3();
      if (ex) p.set(ex[1] + 3, 0, ex[2] + 3);
      else this.map.labelsAt?.station?.getWorldPosition(p);
    }
    this.pos.copy(this.freeNear(p.x, p.z));
    this.ground = this.heightAt(this.pos.x, this.pos.z);
    this.air = 0; this.vy = 0;
    // 가장 멀리 트인 방향(길 방향)을 바라보며 시작
    let best = this.yaw, bestD = -1;
    for (let k = 0; k < 36; k++) {
      const a = (k / 36) * TAU;
      let d = 0;
      while (d < 160 && !this.cellAt(this.pos.x + Math.sin(a) * d, this.pos.z + Math.cos(a) * d)) d += 1;
      if (d > bestD) { bestD = d; best = a; }
    }
    this.yaw = this.camYaw = wrap(best);
  }

  /* ── 공간 입구 · 빛기둥 · 길 안내 점 ─────────────── */
  buildDoors() {
    this.doors = new Map();
    for (const gp of this.map.geo?.places || []) {
      const pin = this.map.pins.get(gp.id);
      if (!pin) continue;
      // 사진처럼 다시 만든 외관이 있으면 그 유리문 앞이 입구 (js/storefront.js)
      const sf = this.map.city?.storefronts?.find((x) => x.id === gp.id);
      const d = sf ? sf.door.clone() : gp.door ? new THREE.Vector3(gp.door[0], 0, gp.door[1]) : pin.anchor.clone().setY(0);
      this.doors.set(gp.id, d);
    }
  }
  goal(id) { return this.doors.get(id) || this.map.pins.get(id)?.anchor; }

  buildBeams() {
    this.beams = [];
    const geo = new THREE.CylinderGeometry(0.9, 0.9, 120, 20, 1, true);
    geo.translate(0, 60, 0);
    for (const [id, p] of this.map.pins) {
      const m = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
        uniforms: { uColor: { value: p.color.clone() }, uTime: { value: 0 }, uOn: { value: 0.6 } },
        vertexShader: 'varying float vY; void main(){ vY = position.y / 120.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: `uniform vec3 uColor; uniform float uTime, uOn; varying float vY;
          void main(){ float a = (1.0 - vY) * (1.0 - vY) * (0.3 + 0.12 * sin(uTime * 3.0 - vY * 20.0)) * uOn; gl_FragColor = vec4(uColor * a, a); }`,
      });
      const beam = new THREE.Mesh(geo, m);
      const d = this.goal(id);
      beam.position.set(d.x, 0, d.z);
      beam.visible = false;
      beam.renderOrder = 5;
      this.map.scene.add(beam);
      this.beams.push({ id, beam });
    }
  }
  buildTrail() {
    // 길 안내: 바닥에 띄엄띄엄 찍힌 분홍 동그라미 점만
    const g = new THREE.CircleGeometry(0.36, 24);
    g.rotateX(-Math.PI / 2);
    this.trailMat = new THREE.MeshBasicMaterial({ color: '#f2a7b0', transparent: true, opacity: 0.88, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    this.trail = new THREE.InstancedMesh(g, this.trailMat, 1500);
    this.trail.count = 0;
    this.trail.renderOrder = 6;
    this.trail.frustumCulled = false;
    this.map.scene.add(this.trail);
  }

  // 미니맵 — 충돌 · 높이 격자를 1px = 1m 이미지로
  buildMinimap() {
    const cv = document.createElement('canvas');
    cv.width = cv.height = N;
    const g = cv.getContext('2d');
    const img = g.createImageData(N, N);
    const D = img.data;
    const col = (r, gg, b, a = 255) => [r, gg, b, a];
    const C_BLD = col(86, 92, 110), C_WATER = col(70, 140, 205), C_ROAD = col(150, 158, 174), C_SIDE = col(196, 200, 210), C_PATH = col(180, 172, 160), C_GROUND = col(46, 52, 66, 235), C_GREEN = col(70, 110, 80, 240);
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const k = j * N + i;
        const x = i - R + 0.5, z = j - R + 0.5;
        let c;
        if (x * x + z * z > R * R) c = col(0, 0, 0, 0);
        else if (this.grid[k] === 1) c = C_BLD;
        else if (this.grid[k] === 2) c = C_WATER;
        else {
          const h = this.hgt[k];
          c = h >= 34 ? C_SIDE : h >= 24 ? C_PATH : h >= 15 ? C_ROAD : h >= 5 ? C_GREEN : C_GROUND;
        }
        D.set(c, k * 4);
      }
    }
    g.putImageData(img, 0, 0);
    this.minimap = cv;
  }

  setTarget(id) {
    this.target = id;
    this.forceArrive = null;
    this.path = [];
    this.replans = 0; this.autoCheck = null; this.avoidSide = 0;     // 새 목적지면 막힘 기록 초기화
    if (!id) { this.trail.count = 0; this.map.showGuide?.(null); return; }
    const p = this.map.pins.get(id);
    if (!p) return;
    this.trailMat.color.set('#f2a7b0');
    const d = this.goal(id);
    // 성신여대 정문 근처에서 출발하면 지도와 같은 길(data/routes.json)을 그대로 따라감
    const rt = this.map.routeOf?.(id);
    const st = this.map.routes?.start;
    const P = this.worldPos;
    const room = this.room;
    this.room = null;           // 길 찾기는 지도 격자로
    if (rt && st && Math.hypot(P.x - st.x, P.z - st.z) < 30) {
      this.path = [P.clone().setY(0), ...rt.pts.map(([x, z]) => new THREE.Vector3(x, 0, z))];
    } else this.path = this.planPath(P, this.freeNear(d.x, d.z, 40));
    // 정해 둔 길이 입구(유리문 앞)보다 먼저 끝나면 문 앞까지 이어 줌
    const last = this.path[this.path.length - 1];
    if (last && Math.hypot(last.x - d.x, last.z - d.z) > 1.5) this.path.push(d.clone().setY(0));
    // 건물을 뚫고 지나가는 구간(정해 둔 길 · 문 앞까지 이은 선)은 걸을 수 있는 길로 바꿈
    if (this.path.length > 1) this.path = this.repairPath(this.path);
    this.room = room;
    this.drawTrail();
    this.map.showGuide?.(null);   // 큰 띠는 없이 점만
  }

  // 2m 격자 A* (8방향) — 보도 · 길을 좋아하도록
  // 정해 둔 길(data/routes.json)의 구간이 건물을 뚫고 지나가면 그 구간만 격자 길 찾기로 바꿔 끼움
  // (그대로 두면 자동 걷기가 벽에 대고 멈춤)
  repairPath(pts) {
    const clear = (a, b) => {
      const L = Math.hypot(b.x - a.x, b.z - a.z), n = Math.ceil(L / 0.5);
      for (let i = 1; i < n; i++) if (this.blocked(a.x + (b.x - a.x) * i / n, a.z + (b.z - a.z) * i / n, 0.25)) return false;
      return true;
    };
    const out = [pts[0]];
    for (let k = 1; k < pts.length; k++) {
      // 점이 벽 안에 찍혀 있으면(벽에 붙은 가게 문 등) 가장 가까운 걸을 수 있는 자리로 옮김
      const b = this.blocked(pts[k].x, pts[k].z, 0.25) ? this.freeNear(pts[k].x, pts[k].z, 8) : pts[k];
      if (clear(out[out.length - 1], b)) { out.push(b); continue; }
      // 막힌 구간의 시작점은 막다른 골목일 수 있어서 빼고, 그 앞 점에서 다시 찾음 (들어갔다 되돌아 나오지 않게)
      if (out.length > 1) out.pop();
      const sub = this.planPath(out[out.length - 1], b);
      out.push(...(sub.length > 1 ? sub.slice(1) : [b]));
    }
    return out;
  }
  // 길 찾기 — 전봇대 · 가로수 · 주차된 차까지 피하는 길이 너무 돌아가지 않으면(1.3배 + 10m 이내) 그 길로,
  // 아니면 벽만 피하는 길 (좁은 골목이면 벽과 거리를 줄여서 한 번 더)
  planPath(a, b) {
    const len = (p) => p.reduce((s, q, i) => (i ? s + Math.hypot(q.x - p[i - 1].x, q.z - p[i - 1].z) : 0), 0);
    let plain = this.findPath(a, b, false, 0.8);
    if (plain.length < 2) plain = this.findPath(a, b, false, 0.45);
    const safe = this.findPath(a, b, true, 0.6);
    if (safe.length > 1 && (plain.length < 2 || len(safe) <= len(plain) * 1.3 + 10)) return safe;
    return plain;
  }
  // avoidProps: 전봇대 · 가로수 · 주차된 차도 피해서 · clear: 벽과 띄울 거리 (막혀서 다시 찾을 때 좁은 골목이면 줄임)
  findPath(a, b, avoidProps = false, clear = 0.8) {
    const S = 2;
    const M = Math.ceil((R * 2) / S);
    const free = (i, j) => {
      if (i < 0 || j < 0 || i >= M || j >= M) return false;
      const x = i * S - R + 1, z = j * S - R + 1;
      return !this.blocked(x, z, clear) && !(avoidProps && this.map.city?.collide?.(x, z, 0.7));
    };
    const toIJ = (p) => [clamp(Math.floor((p.x + R) / S), 0, M - 1), clamp(Math.floor((p.z + R) / S), 0, M - 1)];
    const [si, sj] = toIJ(a);
    const [ti, tj] = toIJ(b);
    const start = sj * M + si, goal = tj * M + ti;
    const gScore = new Float32Array(M * M).fill(Infinity);
    const came = new Int32Array(M * M).fill(-1);
    const closed = new Uint8Array(M * M);
    const heap = [];
    const push = (f, n) => { heap.push([f, n]); let k = heap.length - 1; while (k > 0) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
    const pop = () => { const top = heap[0]; const last = heap.pop(); if (heap.length) { heap[0] = last; let k = 0; for (;;) { const l = 2 * k + 1, r = l + 1; let m = k; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m; } } return top; };
    const h = (i, j) => { const dx = Math.abs(i - ti), dy = Math.abs(j - tj); return (dx + dy) + (Math.SQRT2 - 2) * Math.min(dx, dy); };
    gScore[start] = 0;
    push(h(si, sj), start);
    const D = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]];
    let found = false, iter = 0;
    while (heap.length && iter++ < 400000) {
      const [, n] = pop();
      if (closed[n]) continue;
      if (n === goal) { found = true; break; }
      closed[n] = 1;
      const i = n % M, j = (n / M) | 0;
      for (const [di, dj, c] of D) {
        const ni = i + di, nj = j + dj;
        // 목적지 칸은 벽에 붙은 문 앞이라 막혀 보여도 들어갈 수 있게 (안 그러면 길을 영영 못 찾음)
        const isGoal = ni === ti && nj === tj;
        if (!isGoal && (!free(ni, nj) || (di && dj && (!free(i + di, j) || !free(i, j + dj))))) continue;
        const k = nj * M + ni;
        const cx = ni * S + 1, cz = nj * S + 1;
        const hh = this.hgt[Math.min(N - 1, cz) * N + Math.min(N - 1, cx)];
        // 보도(36) 가장 좋음 · 골목 · 광장 보통 · 큰길 차도(20)는 피하기
        const w = hh >= 34 ? 0.9 : hh === 20 ? 1.8 : this.road[Math.min(N - 1, cz) * N + Math.min(N - 1, cx)] ? 1 : 1.5;
        const g = gScore[n] + c * w;
        if (g < gScore[k]) { gScore[k] = g; came[k] = n; push(g + h(ni, nj) * 0.9, k); }
      }
    }
    if (!found) return [];
    const pts = [];
    for (let n = goal; n !== -1; n = came[n]) pts.push(new THREE.Vector3((n % M) * S - R + 1, 0, ((n / M) | 0) * S - R + 1));
    pts.reverse();
    // 마지막 점은 칸 가운데가 아니라 실제 목적지(문 앞)로
    if (pts.length) pts[pts.length - 1] = new THREE.Vector3(b.x, 0, b.z);
    // 지그재그 줄이기 (창 3칸 평균)
    for (let k = 1; k < pts.length - 1; k++) { pts[k].x = (pts[k - 1].x + pts[k].x * 2 + pts[k + 1].x) / 4; pts[k].z = (pts[k - 1].z + pts[k].z * 2 + pts[k + 1].z) / 4; }
    return pts;
  }
  drawTrail() {
    const m = new THREE.Matrix4();
    let c = 0;
    let acc = 0;
    const GAP = 2.6;            // 점 사이 간격 (m) — 길 따라 고르게
    let need = 1.2;
    for (let k = 1; k < this.path.length && c < 1500; k++) {
      const a = this.path[k - 1], b = this.path[k];
      const L = Math.hypot(b.x - a.x, b.z - a.z);
      while (acc + L >= need && c < 1500) {
        const t = (need - acc) / L;
        const x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t;
        m.makeTranslation(x, this.heightAt(x, z) + 0.03, z);
        this.trail.setMatrixAt(c++, m);
        need += GAP;
      }
      acc += L;
    }
    this.trail.count = c;
    this.trail.instanceMatrix.needsUpdate = true;
  }

  /* ── 켜기 · 끄기 ─────────────────────────────────── */
  enter({ at, target } = {}) {
    if (at) this.spawn(at);
    this.active = true;
    this.blend = 0;
    this.model.visible = this.view === 'third';
    for (const b of this.beams) b.beam.visible = true;
    const map = this.map;
    map.controls.enabled = false;
    map.stopTour();
    map.tween = null;
    const cam = map.camera;
    this.saved = { fov: cam.fov, near: cam.near, far: cam.far };
    const sc = map.sun.shadow.camera;
    Object.assign(sc, { left: -90, right: 90, top: 90, bottom: -90 });
    sc.updateProjectionMatrix();
    map.sun.shadow.normalBias = 0.08;
    map.sun.shadow.bias = -0.0002;
    for (const [id, p] of map.pins) { const d = this.goal(id); p.label.position.set(d.x, 14, d.z); }
    if (target) this.setTarget(target);
    this.fromPos = cam.position.clone();
    this.fromQuat = cam.quaternion.clone();
    this.fromFov = cam.fov;
  }
  exit() {
    if (this.room) this.leaveRoom();
    this.active = false;
    this.auto = false;
    this.model.visible = false;
    for (const b of this.beams) b.beam.visible = false;
    this.trail.count = 0;
    const map = this.map;
    map.controls.enabled = true;
    const cam = map.camera;
    if (this.saved) { cam.fov = this.saved.fov; cam.near = this.saved.near; cam.far = this.saved.far; cam.updateProjectionMatrix(); }
    const sc = map.sun.shadow.camera;
    Object.assign(sc, { left: -640, right: 640, top: 640, bottom: -640 });
    sc.updateProjectionMatrix();
    map.sun.shadow.normalBias = 1.0;
    map.sun.shadow.bias = -0.0008;
    map.sun.target.position.set(0, 0, 0);
    map.sun.position.copy(map.sunDir).multiplyScalar(1400);
    for (const p of map.pins.values()) { p.label.position.set(p.anchor.x, p.anchor.y + 24, p.anchor.z); p.el.classList.remove('far'); }
    if (map.fogBase) { map.scene.fog.near = map.fogBase.near; map.scene.fog.far = map.fogBase.far; }
    if (document.pointerLockElement) document.exitPointerLock();
    map.flyTo(this.pos, 220, 0.9);
  }
  /* ── 실내 들어가기 · 나오기 ───────────────────────── */
  canEnter(id = this.arrived) { return !this.room && !!id && hasInterior(id); }
  enterRoom(id = this.arrived) {
    if (!this.canEnter(id)) return false;
    const room = getInterior(id, this.map);
    if (!room) return false;
    room.onEnter?.(this);              // 예: 창밖 풍경 찍기 (바깥 빛 그대로일 때)
    this.outPos = this.pos.clone();
    this.outYaw = this.yaw;
    this.room = room;
    this.roomId = id;
    room.group.visible = true;
    this.auto = false;
    this.pos.copy(room.spawn);
    this.ground = 0; this.air = 0; this.vy = 0; this.speed = 0; this.lastDir = null;
    this.yaw = this.camYaw = room.spawnYaw ?? 0;   // 매장 안쪽(+z)을 바라봄
    this.camPitch = this.view === 'first' ? 0 : 0.12;
    this.snap = true;
    this.roadName = `${room.name} 안`;
    this.shopNear = null;
    this.map.labelRenderer.domElement.style.visibility = 'hidden';
    this.cb.onRoom?.(id, true);
    return true;
  }
  leaveRoom() {
    const room = this.room;
    if (!room) return false;
    const id = this.roomId;
    if (this.seat) this.standUp();
    room.hide();
    room.onLeave?.(this);
    this.room = null;
    this.seatNear = null;
    this.roomId = null;
    this.pos.copy(this.outPos);
    this.ground = this.heightAt(this.pos.x, this.pos.z); this.air = 0; this.vy = 0; this.speed = 0; this.lastDir = null;
    this.yaw = this.camYaw = wrap(this.outYaw + Math.PI);   // 문을 등지고 나옴
    this.roadName = this.map.city?.roadAt(this.pos.x, this.pos.z) || '거리';
    this.lastScan = 0;
    this.snap = true;
    this.map.labelRenderer.domElement.style.visibility = '';
    this.map.setFilter(this.map.filter, false);              // 바깥 하늘 · 빛 되돌리기
    this.cb.onRoom?.(id, false);
    return true;
  }
  // 의자에 앉기 · 일어나기
  sitDown(c = this.seatNear) {
    if (!this.room || !c || this.seat) return false;
    this.preSit = this.pos.clone();
    c.taken = 'player';
    this.seat = c;
    const w = this.room.seatWorld(c);
    this.pos.set(w.x, 0, w.z);
    this.yaw = this.camYaw = w.yaw;
    this.camPitch = Math.max(this.camPitch, 0.2);
    this.speed = 0; this.lastDir = null; this.auto = false;
    this.seatNear = null;
    this.room.addStudyProps?.(c);             // 책 · 공책 펼치기
    this.cb.onSeat?.(true);
    return true;
  }
  standUp() {
    const c = this.seat;
    if (!c) return false;
    c.taken = null;
    this.seat = null;
    this.room?.clearStudyProps?.();
    if (this.preSit) this.pos.copy(this.preSit);
    this.cb.onSeat?.(false);
    return true;
  }
  toggleSeat() { return this.seat ? this.standUp() : this.sitDown(); }
  // 실내 조명 — 매 프레임 (테마가 바뀌는 중이어도 실내는 같은 전구색)
  roomLight() {
    const map = this.map;
    if (this.room.light) { this.room.light(map, this); return; }
    map.hemi.color.set('#ffe2c2'); map.hemi.groundColor.set('#4a3a2e'); map.hemi.intensity = 0.75;
    map.sun.color.set('#ffdcb4'); map.sun.intensity = 1.1;
    map.sun.target.position.set(this.pos.x, 0, this.pos.z + 4);
    map.sun.position.set(this.pos.x + 3, 40, this.pos.z + 6);
    map.scene.environmentIntensity = 0.35;
    map.renderer.toneMappingExposure = 1.0;
    if (map.scene.fog) { map.scene.fog.near = 400; map.scene.fog.far = 3000; }
  }

  setView(v) {
    this.view = v || (this.view === 'third' ? 'first' : 'third');
    this.model.visible = this.active && this.view === 'third';
    if (this.view === 'first') { this.camYaw = this.yaw; this.camPitch = 0; } else this.camPitch = 0.16;
    return this.view;
  }

  /* ── 입력 ─────────────────────────────────────────── */
  setInput(x, z, run) { this.input.x = x; this.input.z = z; this.input.run = run; if (x || z) { this.auto = false; this.forceArrive = null; } }
  setJoy(x, y) { this.joy.x = x; this.joy.y = y; this.joy.t = performance.now(); if (x || y) this.auto = false; }
  turn(dYaw, dPitch = 0) {
    this.camYaw = wrap(this.camYaw + dYaw);
    this.camPitch = clamp(this.camPitch + dPitch, this.view === 'first' ? -1.1 : -0.25, this.view === 'first' ? 1.1 : 1.05);
    this.idle = 0;
  }
  jump() { if (this.air <= 0.001) this.vy = 4.2; }
  toggleAuto() {
    if (!this.target || this.room) return false;
    this.auto = !this.auto;
    if (this.auto) this.setTarget(this.target);
    return this.auto;
  }

  // 자동 걷기 방향 — 길(점 이은 선) 위 내 위치에서 LOOK m 앞의 점을 따라감 (도착하면 null)
  // · 이미 지나간 점은 버림 (그 점 근처를 꼭 지나지 않아도) → 꺾는 곳에서 멈춰 제자리 떨림 방지
  // · 늘 '조금 앞'을 보므로 모퉁이를 크게 가로지르지 않고 길을 따라 돎
  autoSteer() {
    const LOOK = 3.5;
    const P = this.pos, path = this.path;
    // 모퉁이를 가로질러 이미 다음 구간 쪽에 와 있으면, 앞으로 3구간 중 가장 가까운 구간까지 지난 것으로 봄
    // (이전 구간 기준으로 재면 '앞의 점'이 캐릭터 발밑에 찍혀 제자리에서 떨림)
    const segDist = (a, b) => {
      const abx = b.x - a.x, abz = b.z - a.z, L2 = abx * abx + abz * abz;
      const t = L2 < 1e-6 ? 0 : clamp(((P.x - a.x) * abx + (P.z - a.z) * abz) / L2, 0, 1);
      return Math.hypot(a.x + abx * t - P.x, a.z + abz * t - P.z);
    };
    let best = 0, bestD = Infinity;
    for (let s = 0; s < Math.min(3, path.length - 1); s++) {
      const d = segDist(path[s], path[s + 1]);
      if (d < bestD - 0.05) { bestD = d; best = s; }
    }
    if (best > 0) path.splice(0, best);
    while (path.length > 1) {
      const a = path[0], b = path[1];
      const abx = b.x - a.x, abz = b.z - a.z;
      const L2 = abx * abx + abz * abz;
      const t = L2 < 1e-6 ? 1 : ((P.x - a.x) * abx + (P.z - a.z) * abz) / L2;
      if (t >= 1 || Math.hypot(b.x - P.x, b.z - P.z) < 1.2) path.shift(); else break;
    }
    const end = path[path.length - 1];
    if (path.length === 1) return Math.hypot(end.x - P.x, end.z - P.z) < 1.2 ? null : end;
    // 첫 구간 위 내 위치(수선의 발)에서 길을 따라 LOOK m 앞
    const a = path[0], b = path[1];
    const abx = b.x - a.x, abz = b.z - a.z;
    const t = clamp(((P.x - a.x) * abx + (P.z - a.z) * abz) / (abx * abx + abz * abz), 0, 1);
    let cx = a.x + abx * t, cz = a.z + abz * t, left = LOOK;
    for (let k = 1; k < path.length; k++) {
      const nx = path[k].x, nz = path[k].z;
      const seg = Math.hypot(nx - cx, nz - cz);
      if (seg >= left) {
        const r = left / seg;
        const x = cx + (nx - cx) * r, z = cz + (nz - cz) * r;
        // 앞의 점이 너무 가까우면(길에서 벗어나 있을 때) 그 구간 끝점을 바로 봄
        return Math.hypot(x - P.x, z - P.z) < 1 ? path[k] : { x, z };
      }
      left -= seg; cx = nx; cz = nz;
    }
    return end;
  }
  // 자동 걷기 중 앞에 전봇대 · 가로수 · 주차된 차가 있으면 옆으로 비켜 가는 방향으로 틀기
  // (그대로 밀고 들어가면 충돌이 되밀어서 제자리에서 지직거림)
  avoidProps(mx, mz) {
    const city = this.map.city;
    if (!city?.collide) return [mx, mz];
    const hit = city.collide(this.pos.x + mx * 0.8, this.pos.z + mz * 0.8, BODY_R + 0.15);
    if (!hit) { this.avoidSide = 0; return [mx, mz]; }
    const hl = Math.hypot(hit[0], hit[1]) || 1;
    const ox = hit[0] / hl, oz = hit[1] / hl;            // 장애물에서 멀어지는 방향
    // 비켜 갈 쪽(왼쪽 · 오른쪽)은 한 번 정하면 장애물을 지날 때까지 유지 (좌우로 갈팡질팡 방지)
    if (!this.avoidSide) this.avoidSide = (-oz * mx + ox * mz) >= 0 ? 1 : -1;
    const tx = -oz * this.avoidSide, tz = ox * this.avoidSide;   // 장애물 옆을 따라 도는 방향
    let nx = mx * 0.35 + tx * 0.8 + ox * 0.35, nz = mz * 0.35 + tz * 0.8 + oz * 0.35;
    const nl = Math.hypot(nx, nz) || 1;
    return [nx / nl, nz / nl];
  }
  // 바로 앞이 벽 · 건물 모서리면 좌우로 조금씩 틀어 보며 가장 가까운 트인 방향으로 (더듬이)
  // 길 점이 모퉁이를 살짝 가로지를 때 벽에 대고 멈추지 않게
  avoidWalls(mx, mz) {
    const P = this.pos;
    const open = (x, z) => !this.blocked(P.x + x * 0.6, P.z + z * 0.6) && !this.blocked(P.x + x * 1.2, P.z + z * 1.2);
    if (open(mx, mz)) { this.wallSide = 0; return [mx, mz]; }
    const base = Math.atan2(mx, mz);
    const first = this.wallSide || 1;                      // 한 번 고른 쪽을 먼저 (좌우 왕복 방지)
    for (const a of [0.3, 0.6, 0.9, 1.2, 1.5]) {
      for (const s of [first, -first]) {
        const x = Math.sin(base + a * s), z = Math.cos(base + a * s);
        if (open(x, z)) { this.wallSide = s; return [x, z]; }
      }
    }
    return [mx, mz];                                       // 다 막혔으면 그대로 (1초 뒤 길 다시 찾기)
  }
  // 막혔을 때 지금 자리에서 목적지 문 앞까지 길 다시 찾기 (3번 실패하면 자동 걷기 멈춤)
  replanAuto() {
    this.avoidSide = 0;
    this.replans = (this.replans || 0) + 1;
    const d = this.target ? this.goal(this.target) : null;
    let path = [];
    if (d && this.replans <= 3) {
      const goal = this.freeNear(d.x, d.z, 40);
      // 소품까지 피하는 길 → 안 되면 벽만 피하는 길 → 좁은 골목도 지나는 길 순서로 시도
      for (const [props, clear] of [[true, 0.8], [false, 0.8], [false, 0.45]]) {
        path = this.findPath(this.pos, goal, props, clear);
        if (path.length) break;
      }
    }
    if (!path.length) { this.auto = false; this.replans = 0; this.cb.onAutoStuck?.(); return; }
    if (Math.hypot(path[path.length - 1].x - d.x, path[path.length - 1].z - d.z) > 1.5) path.push(d.clone().setY(0));
    this.path = path;
    this.drawTrail();
  }

  // 원 모양 충돌 (소품) — 밀어내기
  pushOut(x, z) {
    const hit = this.map.city?.collide?.(x, z, BODY_R);
    return hit ? [x + hit[0], z + hit[1]] : [x, z];
  }

  /* ── 매 프레임 ───────────────────────────────────── */
  update(dt, time) {
    const map = this.map;
    const joyLive = performance.now() - this.joy.t < 400;
    let ix = this.input.x + (joyLive ? this.joy.x * 0.6 : 0);
    let iz = this.input.z + (joyLive ? this.joy.y : 0);
    if (joyLive && Math.abs(this.joy.x) > 0.3) this.turn(-this.joy.x * dt * 1.6);
    let spd = this.input.run ? RUN : WALK;
    let mx = 0, mz = 0;
    // 앉아 있을 때 움직이려 하면 일어남
    if (this.seat && Math.hypot(ix, iz) > 0.2) this.standUp();
    if (this.seat) { ix = 0; iz = 0; }
    const autoFrom = this.auto && !this.room ? [this.pos.x, this.pos.z] : null;
    if (this.auto && this.path.length && !this.room) {
      const wp = this.autoSteer();
      if (!wp) { this.auto = false; this.forceArrive = this.target; }
      else {
        const dx = wp.x - this.pos.x, dz = wp.z - this.pos.z;
        const d = Math.hypot(dx, dz) || 1;
        mx = dx / d; mz = dz / d;
        [mx, mz] = this.avoidProps(mx, mz);
        [mx, mz] = this.avoidWalls(mx, mz);
        // 꺾는 곳에서는 조금 천천히 (크게 돌아야 할수록 느리게 · 최소 40%)
        const turnAmt = Math.abs(wrap(Math.atan2(mx, mz) - this.yaw)) / Math.PI;
        spd = AUTO * clamp(1 - turnAmt * 1.4, 0.4, 1);
        this.camYaw = wrap(this.camYaw + wrap(Math.atan2(mx, mz) - this.camYaw) * Math.min(1, dt * 2.5));
      }
    } else {
      const len = Math.hypot(ix, iz);
      if (len > 1) { ix /= len; iz /= len; }
      const s = Math.sin(this.camYaw), c = Math.cos(this.camYaw);
      mx = s * iz - c * ix;
      mz = c * iz + s * ix;
    }
    const want = Math.hypot(mx, mz) > 0.01 ? spd : 0;
    // 가속은 천천히 · 멈출 때는 조금 빨리 (관성)
    this.speed += (want - this.speed) * Math.min(1, dt * (want > this.speed ? 4 : 7));
    if (this.speed > 0.05 && (want > 0 || this.lastDir)) {
      if (want > 0) this.lastDir = [mx, mz];
      const [ux, uz] = this.lastDir;
      const k = Math.hypot(ux, uz) || 1;
      if (want > 0) this.yaw = wrap(this.yaw + wrap(Math.atan2(ux, uz) - this.yaw) * Math.min(1, dt * 9));
      const dx = (ux / k) * this.speed * dt, dz = (uz / k) * this.speed * dt;
      if (!this.blocked(this.pos.x + dx, this.pos.z)) this.pos.x += dx;
      if (!this.blocked(this.pos.x, this.pos.z + dz)) this.pos.z += dz;
      const [px, pz] = this.pushOut(this.pos.x, this.pos.z);
      if (!this.blocked(px, pz)) { this.pos.x = px; this.pos.z = pz; }
    } else this.lastDir = null;
    // 자동 걷기가 벽 · 소품에 막혀 1초 동안 0.8m 도 못 나아가면 지금 자리에서 길을 다시 찾음
    // (프레임마다가 아니라 1초 동안 실제로 간 거리로 봄 — 제자리에서 앞뒤로 떨리는 것도 '막힘'으로 잡힘)
    if (autoFrom && this.auto) {
      const c = this.autoCheck;
      if (!c) this.autoCheck = { x: this.pos.x, z: this.pos.z, t: 0 };
      else if ((c.t += dt) >= 1) {
        if (Math.hypot(this.pos.x - c.x, this.pos.z - c.z) < 0.8) this.replanAuto();
        this.autoCheck = { x: this.pos.x, z: this.pos.z, t: 0 };
      }
    } else this.autoCheck = null;
    if (this.view === 'first' && !this.seat) this.yaw = this.camYaw;
    if (this.room && this.room.leaving(this.pos.x, this.pos.z) && Math.cos(this.yaw) < -0.2) { this.leaveRoom(); }

    // 발밑 높이 · 점프 · 중력
    const gh = this.heightAt(this.pos.x, this.pos.z);
    this.ground += (gh - this.ground) * Math.min(1, dt * (gh > this.ground ? 14 : 9));
    this.vy -= 13 * dt;
    this.air = Math.max(0, this.air + this.vy * dt);
    if (this.air === 0) this.vy = Math.max(0, this.vy);
    this.pos.y = this.ground + this.air;

    // 캐릭터 · 걷기 애니메이션
    const m = this.model;
    m.position.copy(this.pos);
    m.rotation.y = this.yaw;
    const run = this.speed > WALK + 0.8;
    const amt = clamp(this.speed / WALK, 0, 1) * (this.air > 0.05 ? 0.3 : 1);
    const u = m.userData;
    const prevS = Math.sin(u.ph);
    animPerson(m, amt, dt, this.speed, run);
    if (this.seat) sitRealPerson(m, this.ground, 0.47, time);
    u.shadow.visible = !this.seat;
    if (this.room) {
      this.room.update(dt, time, this.pos);
      this.seatNear = this.seat ? null : this.room.seatNear(this.pos.x, this.pos.z);
      const bp = this.room.boardPos;
      this.boardNear = !this.seat && !!bp && Math.hypot(bp.x - this.pos.x, bp.z - this.pos.z) < 1.6;
    }
    u.shadow.position.y = -this.air + 0.02;
    u.shadow.scale.setScalar(1 / (1 + this.air * 0.6));
    // 발소리 (한 걸음마다)
    const curS = Math.sin(u.ph);
    if (amt > 0.3 && Math.sign(prevS) !== Math.sign(curS) && this.air < 0.02) this.cb.onStep?.(run, this.hgt[Math.floor(this.pos.z + R) * N + Math.floor(this.pos.x + R)]);
    // 가만히 있으면 두리번두리번
    this.idle = this.speed < 0.1 ? this.idle + dt : 0;
    const look = this.idle > 4 ? Math.sin((this.idle - 4) * 0.7) * 0.55 : clamp(wrap(this.camYaw - this.yaw), -0.7, 0.7) * 0.5;
    u.head.rotation.y += (look - u.head.rotation.y) * Math.min(1, dt * 3);

    // 카메라
    const cam = map.camera;
    const bob = amt * (run ? 1.4 : 1);
    const sitDrop = this.seat ? 0.42 : 0;    // 앉으면 눈높이도 내려감
    const eye = new THREE.Vector3(this.pos.x, this.pos.y + 1.56 - sitDrop, this.pos.z);
    const dir = new THREE.Vector3(Math.sin(this.camYaw) * Math.cos(this.camPitch), -Math.sin(this.camPitch), Math.cos(this.camYaw) * Math.cos(this.camPitch));
    const right = new THREE.Vector3(-Math.cos(this.camYaw), 0, Math.sin(this.camYaw));
    let camPos, lookAt, fov;
    if (this.view === 'first') {
      camPos = eye.clone()
        .add(new THREE.Vector3(0, Math.abs(Math.sin(u.ph)) * 0.045 * bob - 0.02 * bob, 0))
        .add(right.clone().multiplyScalar(Math.cos(u.ph) * 0.022 * bob))
        .add(new THREE.Vector3(Math.sin(this.camYaw), 0, Math.cos(this.camYaw)).multiplyScalar(0.15));
      lookAt = camPos.clone().add(new THREE.Vector3(dir.x, Math.sin(this.camPitch), dir.z));
      fov = run ? 76 : 70;
    } else {
      let dist = 5.2 + (run ? 0.7 : 0);
      const head = new THREE.Vector3(this.pos.x, this.pos.y + 1.55 - sitDrop, this.pos.z).add(right.clone().multiplyScalar(0.42));
      // 카메라가 건물 안에 들어가지 않게 당기기
      for (let d = 0.8; d <= dist; d += 0.25) {
        const x = head.x - dir.x * d, z = head.z - dir.z * d;
        const hit = this.room ? this.room.wallAt(x, z) : this.cellAt(x, z) === 1 && head.y - dir.y * d < 30;
        if (hit) { dist = Math.max(1.1, d - 0.45); break; }
      }
      camPos = head.clone().sub(dir.clone().multiplyScalar(dist)).add(new THREE.Vector3(0, 0.3, 0));
      camPos.y = Math.max(camPos.y, this.ground + 0.4);
      if (this.room) camPos.y = Math.min(camPos.y, this.room.ceiling - 0.45);
      lookAt = head.clone().add(new THREE.Vector3(0, 0.05 + Math.abs(Math.sin(u.ph)) * 0.02 * bob, 0));
      fov = run ? 62 : 56;
    }
    const goalQ = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(camPos, lookAt, new THREE.Vector3(0, 1, 0)));
    if (this.blend < 1) {
      this.blend = Math.min(1, this.blend + dt / 1.4);
      const k = 1 - Math.pow(1 - this.blend, 3);
      cam.position.lerpVectors(this.fromPos, camPos, k);
      cam.quaternion.slerpQuaternions(this.fromQuat, goalQ, k);
      cam.fov = this.fromFov + (fov - this.fromFov) * k;
      cam.near = k > 0.6 ? 0.1 : 2;
      cam.far = k > 0.6 ? 3200 : 9000;
    } else {
      const snap = this.snap || this.view === 'first';
      this.snap = false;
      cam.position.lerp(camPos, snap ? 1 : Math.min(1, dt * 9));
      cam.quaternion.slerp(goalQ, snap ? 1 : Math.min(1, dt * 12));
      cam.fov += (fov - cam.fov) * Math.min(1, dt * 3);
      cam.near = 0.1; cam.far = 3200;
    }
    cam.updateProjectionMatrix();
    map.controls.target.copy(this.pos);

    // 그림자 · 안개를 캐릭터 주변에 맞춤 (그림자 텍셀을 격자에 맞춰 떨림 방지)
    if (this.room) this.roomLight();
    else {
      const sx = Math.round(this.pos.x / 2) * 2, sz = Math.round(this.pos.z / 2) * 2;
      map.sun.target.position.set(sx, 0, sz);
      map.sun.position.set(sx, 0, sz).add(map.sunDir.clone().multiplyScalar(300));
      if (map.fogBase) { map.scene.fog.near = map.fogBase.near * 0.14; map.scene.fog.far = map.fogBase.far * 0.3; }
    }

    for (const b of this.beams) {
      b.beam.material.uniforms.uTime.value = time;
      b.beam.material.uniforms.uOn.value = b.id === this.target ? 1.3 : (map.pinDim?.has(b.id) ? 0.1 : 0.45);
    }
    this.trailMat.opacity = 0.55 + Math.sin(time * 4) * 0.3;

    // 가장 가까운 공간 · 도착
    let near = null, nd = Infinity;
    const P = this.worldPos;
    for (const [id, p] of map.pins) {
      const g = this.goal(id);
      const d = Math.hypot(g.x - P.x, g.z - P.z);
      if (d < nd) { nd = d; near = id; }
      p.el.classList.toggle('far', d > 320);
    }
    this.nearest = { id: near, dist: nd };
    let arrived = this.room ? this.roomId : nd < ARRIVE_DOOR ? near : null;
    if (this.forceArrive && !this.room) {
      const fp = this.goal(this.forceArrive);
      if (fp && Math.hypot(fp.x - this.pos.x, fp.z - this.pos.z) < 30) arrived = this.forceArrive; else this.forceArrive = null;
    }
    if (arrived !== this.arrived) {
      this.arrived = arrived;
      this.cb.onArrive?.(arrived);
      if (arrived && arrived === this.target) { this.auto = false; this.map.showGuide?.(null); }
      if (arrived && !this.stamps.has(arrived)) { this.stamps.add(arrived); LS.set('gbk_stamps', [...this.stamps]); this.cb.onStamp?.(arrived, this.stamps.size); }
    }
    // 실내가 있는 가게 문 앞에 도착하면 자동으로 들어감
    // 나온 뒤에는 문에서 조금(11m) 떨어졌다가 다시 와야 또 들어감 — 나오자마자 다시 들어가지 않게
    if (!this.room) {
      // 건물 앞면에 다가가도 (문 근처가 아니어도) 바로 들어감
      let front = null;
      for (const sf of map.city?.storefronts || []) {
        const F = sf.frame, dx = this.pos.x - F.front.x, dz = this.pos.z - F.front.z;
        const out = dx * F.n.x + dz * F.n.y, lat = dx * F.u.x + dz * F.u.y;
        if (out < 2.2 && out > -1.5 && Math.abs(lat) < (sf.W ?? F.W) / 2 + 0.4 && hasInterior(sf.id)) { front = sf.id; break; }
      }
      if (this.roomArmed === false && ((nd > ENTER_DOOR + 1.2 && !front) || !hasInterior(near))) this.roomArmed = true;
      const target = front || (nd < ENTER_DOOR ? near : null);
      if (this.roomArmed !== false && target && this.canEnter(target)) {
        near = target;
        this.roomArmed = false;
        if (this.cb.onAutoRoom) this.cb.onAutoRoom(near); else this.enterRoom(near);
      }
    }
    // 길 이름 · 가게 (0.25초마다)
    if (!this.room && time - (this.lastScan || 0) > 0.25) {
      this.lastScan = time;
      const city = map.city;
      if (city) {
        this.roadName = city.roadAt(this.pos.x, this.pos.z) || this.roadName;
        const s = city.nearestShop(this.pos.x, this.pos.z, 6);
        this.shopNear = s;
        if (s && !this.found.has(s.name)) { this.found.add(s.name); LS.set('gbk_shops', [...this.found]); this.cb.onShop?.(s, this.found.size, city.shopNames.size); }
      }
    }
    this.cb.onFrame?.(this);
  }

  bearingTo(id) {
    const p = this.goal(id);
    if (!p) return null;
    const P = this.worldPos;
    const dx = p.x - P.x, dz = p.z - P.z;
    return { rel: wrap(Math.atan2(dx, dz) - this.camYaw), dist: Math.hypot(dx, dz) };
  }

  // 미니맵 — 진행 방향이 위쪽
  // opts.viewR: 보이는 반경(m) · opts.northUp: 북쪽을 위로 (길 안내 큰 지도) · 돌려주는 값: 공간 핀의 화면 위치 (클릭 판정용)
  drawMinimap(ctx, size, opts = {}) {
    const s = size / 2;
    const viewR = opts.viewR || 130;
    const P = this.worldPos;
    const pinsOut = [];
    const k = s / viewR;
    ctx.clearRect(0, 0, size, size);
    ctx.save();
    ctx.beginPath(); ctx.arc(s, s, s - 2, 0, TAU); ctx.clip();
    ctx.fillStyle = 'rgba(20,24,34,.8)';
    ctx.fillRect(0, 0, size, size);
    ctx.translate(s, s);
    const th = opts.northUp ? 0 : -Math.PI / 2 - Math.atan2(Math.cos(this.camYaw), Math.sin(this.camYaw));
    ctx.rotate(th);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.minimap, (-R - P.x) * k, (-R - P.z) * k, N * k, N * k);
    // 달리는 차 · 행인
    const city = this.map.city;
    if (city) {
      ctx.fillStyle = '#ffd35a';
      for (const c of city.traffic) { if (c.x === undefined) continue; ctx.fillRect((c.x - P.x) * k - 2, (c.z - P.z) * k - 2, 4, 4); }
      ctx.fillStyle = 'rgba(255,255,255,.85)';
      for (const n of city.npcs) { if (!n.p.visible) continue; ctx.beginPath(); ctx.arc((n.p.position.x - P.x) * k, (n.p.position.z - P.z) * k, 1.8, 0, TAU); ctx.fill(); }
    }
    if (this.path.length) {
      ctx.strokeStyle = 'rgba(255,255,255,.95)'; ctx.lineWidth = 3; ctx.setLineDash([5, 5]);
      ctx.beginPath();
      this.path.forEach((p, i) => { const x = (p.x - P.x) * k, y = (p.z - P.z) * k; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
      ctx.stroke(); ctx.setLineDash([]);
    }
    for (const [id, p] of this.map.pins) {
      const g = this.goal(id);
      const x = (g.x - P.x) * k, y = (g.z - P.z) * k;
      const r = id === this.target ? 8 : 6;
      ctx.fillStyle = `#${p.color.getHexString()}`;
      ctx.strokeStyle = this.stamps.has(id) ? '#ffd35a' : '#fff'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(x, y, opts.northUp ? r + 3 : r, 0, TAU); ctx.fill(); ctx.stroke();
      pinsOut.push({ id, x: s + x * Math.cos(th) - y * Math.sin(th), y: s + x * Math.sin(th) + y * Math.cos(th) });
    }
    ctx.restore();
    // 나 (가운데, 위쪽이 진행 방향)
    ctx.save();
    ctx.translate(s, s);
    ctx.fillStyle = '#fff'; ctx.strokeStyle = 'rgba(20,16,40,.8)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(7, 8); ctx.lineTo(0, 4); ctx.lineTo(-7, 8); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
    const nx = s + Math.cos(th - Math.PI / 2) * (s - 12), ny = s + Math.sin(th - Math.PI / 2) * (s - 12);  // 북 = -Z
    ctx.fillStyle = '#ff6f91'; ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('N', nx, ny);
    return pinsOut;
  }
}

// 미니맵 옆 프로필: 실사 캐릭터면 캐릭터 시트의 얼굴 사진 (MIN · YUNA)
const FACES = ['./assets/people/yuna_face.jpg', './assets/people/min_face.jpg'];
export function avatarURL(o, px = 6) {
  if (realReady() && o.real !== undefined) return FACES[o.real] || FACES[0];
  return pixelAvatar(o, px);
}
// 블록 캐릭터 얼굴 (실사 캐릭터를 못 불러왔을 때)
function pixelAvatar(o, px = 6) {
  const cv = document.createElement('canvas');
  cv.width = 12 * px; cv.height = 14 * px;
  const g = cv.getContext('2d');
  const r = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x * px, y * px, w * px, h * px); };
  r(o.hair, 2, 0, 8, 2); r(o.hair, 1, 1, 10, 6);
  r(o.skin, 2, 2, 8, 6); r(o.hair, 2, 2, 8, 1);
  r('#1d1a18', 4, 4, 1, 2); r('#1d1a18', 7, 4, 1, 2); r('#e89a8e', 3, 6, 1, 1); r('#e89a8e', 8, 6, 1, 1); r('#8a4b3f', 5, 7, 2, 1);
  r(o.top, 2, 9, 8, 5); r(o.skin, 5, 8, 2, 1);
  if (o.bag) r(o.bag, 9, 9, 2, 4);
  return cv.toDataURL();
}
