/* ────────────────────────────────────────────────────────────
   실내 공간 — 걷기 모드에서 가게 문 앞에서 「들어가기」를 누르면 들어가는 방
   지금은 스타벅스 성신여대정문점(id 7) 하나 — 실제 매장 사진을 참고해 만든 구성
   · 입구 왼쪽: 나무 슬랫 카운터(아래 따뜻한 LED 줄) · 흰 벽돌벽 · 파란 메뉴 조명
   · 입구 오른쪽: 검은 철제 진열대 + 상품 상자 · 높은 바 테이블
   · 검은 노출 천장: 보 · 덕트 · 레일 스포트 조명 · 천장형 에어컨 · CCTV · 비상구 표시
   · 안쪽: 나무 패널 벽(흰 선 그림) + 긴 소파 · 원목 사각 테이블 · 짙은 벤트우드 의자
   · 왼쪽 좌석 벽: 밝은 나무 패널 꽃 그림 · 베이지 미장 벽 · 반짝이는 콘크리트 타일 바닥
   로고 · 상표 그림은 넣지 않습니다. 그림은 모두 코드로 그린 일반적인 식물 선 그림입니다.
   방은 지도 밖(멀리 떨어진 곳)에 있어서 바깥 풍경과 겹치지 않습니다.
   좌표: 방 안 로컬 — 입구가 z = 0, 안쪽으로 +z, 폭 x = -6 ~ 6 (m) · 방 전체를 x 로 뒤집어 놓음(scale.x = -1)
   ──────────────────────────────────────────────────────────── */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CafeNPCs } from './cafenpc.js';

export const ROOM_ORIGIN = new THREE.Vector3(3000, 0, 0);
const W = 6;          // 반폭
const D = 26;         // 깊이
const H = 3.6;        // 천장 높이
const DOOR = 1.15;    // 입구 반폭

// 시드 고정 난수 — 열 때마다 같은 모양
function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

/* ── 캔버스 텍스처 ─────────────────────────────────── */
function canvasTex(w, h, draw, { repeat = [1, 1], srgb = true } = {}) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function mottle(g, w, h, n, r0, r1, cols, a, rnd) {
  for (let i = 0; i < n; i++) {
    const x = rnd() * w, y = rnd() * h, r = r0 + rnd() * (r1 - r0);
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    const c = cols[(rnd() * cols.length) | 0];
    gr.addColorStop(0, `rgba(${c},${a * (0.4 + rnd() * 0.6)})`);
    gr.addColorStop(1, `rgba(${c},0)`);
    g.fillStyle = gr;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
}
// 반짝이는 콘크리트 타일 (3.6m 사방 = 60cm 타일 6×6)
function floorTex() {
  const rnd = rng(7);
  return canvasTex(1024, 1024, (g, w, h) => {
    g.fillStyle = '#7c7368'; g.fillRect(0, 0, w, h);
    mottle(g, w, h, 900, 8, 60, ['60,54,48', '150,140,126', '110,100,90', '40,36,32'], 0.18, rnd);
    for (let i = 0; i < 6000; i++) { g.fillStyle = `rgba(${rnd() < 0.5 ? '30,26,22' : '190,180,165'},${0.08 + rnd() * 0.1})`; g.fillRect(rnd() * w, rnd() * h, 1.5, 1.5); }
    const s = w / 6;
    for (let i = 0; i <= 6; i++) {
      g.fillStyle = 'rgba(40,34,30,.55)'; g.fillRect(i * s - 1, 0, 2, h); g.fillRect(0, i * s - 1, w, 2);
      g.fillStyle = 'rgba(200,190,175,.18)'; g.fillRect(i * s + 1, 0, 1, h); g.fillRect(0, i * s + 1, w, 1);
    }
  }, { repeat: [12 / 3.6, D / 3.6] });
}
function plasterTex(base = '#c6b8a2') {
  const rnd = rng(11);
  return canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    mottle(g, w, h, 500, 10, 70, ['255,248,236', '120,104,84', '180,166,146'], 0.09, rnd);
    for (let i = 0; i < 4000; i++) { g.fillStyle = `rgba(90,76,60,${rnd() * 0.07})`; g.fillRect(rnd() * w, rnd() * h, 2, 2); }
  }, { repeat: [1, 1] });
}
// 흰 칠한 벽돌 (1.2m × 0.6m 한 장)
function brickTex() {
  const rnd = rng(3);
  return canvasTex(512, 256, (g, w, h) => {
    g.fillStyle = '#cfc9c0'; g.fillRect(0, 0, w, h);
    const bw = w / 5, bh = h / 9;
    for (let r = 0; r < 9; r++) {
      const off = r % 2 ? bw / 2 : 0;
      for (let c = -1; c < 6; c++) {
        const v = 226 + rnd() * 16;
        g.fillStyle = `rgb(${v},${v - 2},${v - 6})`;
        g.fillRect(c * bw + off + 3, r * bh + 3, bw - 6, bh - 6);
        g.fillStyle = `rgba(150,140,128,${rnd() * 0.18})`;
        g.fillRect(c * bw + off + 3 + rnd() * bw * 0.6, r * bh + 4, bw * 0.3, bh - 8);
      }
    }
  });
}
// 나무 판 (가로 판자 · 결)
function woodTex({ w = 1024, h = 512, plank = 64, base = [168, 104, 58], gap = 'rgba(40,22,10,.75)', vertical = false, seed = 5 } = {}) {
  const rnd = rng(seed);
  return (g) => {
    const n = Math.ceil((vertical ? w : h) / plank);
    for (let i = 0; i < n; i++) {
      const k = 0.86 + rnd() * 0.26;
      g.fillStyle = `rgb(${base[0] * k | 0},${base[1] * k | 0},${base[2] * k | 0})`;
      if (vertical) g.fillRect(i * plank, 0, plank, h); else g.fillRect(0, i * plank, w, plank);
      // 결
      for (let j = 0; j < 22; j++) {
        g.strokeStyle = `rgba(${rnd() < 0.5 ? '60,30,12' : '230,180,120'},${0.05 + rnd() * 0.1})`;
        g.lineWidth = 1 + rnd() * 2;
        g.beginPath();
        if (vertical) {
          const x = i * plank + rnd() * plank;
          g.moveTo(x, 0); for (let y = 0; y <= h; y += 40) g.lineTo(x + Math.sin(y * 0.01 + j) * 3, y);
        } else {
          const y = i * plank + rnd() * plank;
          g.moveTo(0, y); for (let x = 0; x <= w; x += 40) g.lineTo(x, y + Math.sin(x * 0.008 + j) * 2.5);
        }
        g.stroke();
      }
      g.fillStyle = gap;
      if (vertical) g.fillRect(i * plank, 0, 2, h); else g.fillRect(0, i * plank, w, 2);
    }
  };
}
// 흰 선 식물 그림 — 가지 · 잎 · 열매 (일반적인 보태니컬 선 그림)
export function drawBranch(g, x, y, ang, len, depth, rnd, scale) {
  if (depth <= 0 || len < 8) return;
  const ex = x + Math.cos(ang) * len, ey = y + Math.sin(ang) * len;
  const cx = (x + ex) / 2 + Math.cos(ang + 1.57) * len * 0.15, cy = (y + ey) / 2 + Math.sin(ang + 1.57) * len * 0.15;
  g.lineWidth = Math.max(1.6, depth * 1.1 * scale);
  g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(cx, cy, ex, ey); g.stroke();
  // 잎
  const leaves = 2 + (rnd() * 3 | 0);
  for (let i = 0; i < leaves; i++) {
    const t = 0.3 + rnd() * 0.7;
    const lx = x + (ex - x) * t, ly = y + (ey - y) * t;
    const side = i % 2 ? 1 : -1;
    const la = ang + side * (0.6 + rnd() * 0.5);
    const L = (26 + rnd() * 30) * scale;
    g.save(); g.translate(lx, ly); g.rotate(la);
    g.lineWidth = 2 * scale;
    g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(L * 0.5, -L * 0.32, L, 0); g.quadraticCurveTo(L * 0.5, L * 0.32, 0, 0); g.stroke();
    g.lineWidth = 1.2 * scale;
    g.beginPath(); g.moveTo(0, 0); g.lineTo(L * 0.9, 0); g.stroke();
    for (let v = 1; v < 4; v++) { g.beginPath(); g.moveTo(L * v * 0.22, 0); g.lineTo(L * (v * 0.22 + 0.1), -L * 0.13); g.moveTo(L * v * 0.22, 0); g.lineTo(L * (v * 0.22 + 0.1), L * 0.13); g.stroke(); }
    g.restore();
  }
  // 열매 송이
  if (rnd() < 0.45) {
    for (let i = 0; i < 4 + (rnd() * 5 | 0); i++) {
      g.lineWidth = 1.8 * scale;
      g.beginPath(); g.arc(ex + (rnd() - 0.5) * 22 * scale, ey + (rnd() - 0.5) * 22 * scale, (5 + rnd() * 4) * scale, 0, Math.PI * 2); g.stroke();
    }
  }
  const kids = depth > 1 ? 2 : 0;
  for (let i = 0; i < kids; i++) drawBranch(g, ex, ey, ang + (i ? 1 : -1) * (0.35 + rnd() * 0.45), len * (0.62 + rnd() * 0.15), depth - 1, rnd, scale);
}
// 안쪽 벽: 주황빛 나무 패널 + 흰 가로 띠 + 식물 선 그림
function backPanelTex() {
  const rnd = rng(21);
  return canvasTex(2048, 512, (g, w, h) => {
    woodTex({ w, h, plank: 36, base: [176, 106, 62], seed: 9 })(g);
    const gl = g.createLinearGradient(0, 0, 0, h); gl.addColorStop(0, 'rgba(0,0,0,.18)'); gl.addColorStop(0.5, 'rgba(255,220,170,.06)'); gl.addColorStop(1, 'rgba(0,0,0,.25)');
    g.fillStyle = gl; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(245,240,230,.75)'; g.fillRect(0, h * 0.53, w * 0.62, 7); g.fillRect(w * 0.12, h * 0.58, w * 0.4, 3);
    g.strokeStyle = 'rgba(250,246,238,.88)'; g.lineCap = 'round'; g.lineJoin = 'round';
    drawBranch(g, w * 0.74, h * 1.02, -1.75, 150, 4, rnd, 1.25);
    drawBranch(g, w * 0.86, h * 0.02, 2.2, 120, 3, rnd, 1.1);
    drawBranch(g, w * 0.08, h * 0.15, 0.4, 70, 2, rnd, 0.8);
  });
}
// 좌석 벽: 밝은 나무 패널 + 꽃 선 그림
function floralPanelTex() {
  const rnd = rng(33);
  return canvasTex(2048, 360, (g, w, h) => {
    woodTex({ w, h, plank: 70, base: [196, 150, 104], vertical: true, seed: 13 })(g);
    g.strokeStyle = 'rgba(250,247,240,.85)'; g.fillStyle = 'rgba(250,247,240,.12)'; g.lineCap = 'round';
    const flower = (x, y, r) => {
      const n = 5 + (rnd() * 4 | 0);
      g.lineWidth = 2;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + rnd() * 0.2;
        g.save(); g.translate(x, y); g.rotate(a);
        g.beginPath(); g.ellipse(r * 0.55, 0, r * 0.5, r * 0.26, 0, 0, Math.PI * 2); g.fill(); g.stroke();
        g.restore();
      }
      g.beginPath(); g.arc(x, y, r * 0.18, 0, Math.PI * 2); g.stroke();
      for (let i = 0; i < 8; i++) { const a = rnd() * 6.28; g.beginPath(); g.arc(x + Math.cos(a) * r * 0.1, y + Math.sin(a) * r * 0.1, 1.5, 0, 6.28); g.stroke(); }
    };
    for (const [fx, fy, fr] of [[0.06, 0.45, 70], [0.2, 0.6, 46], [0.33, 0.4, 80], [0.5, 0.55, 58], [0.64, 0.42, 74], [0.8, 0.6, 50], [0.92, 0.38, 66]]) {
      g.save(); g.globalAlpha = 0.95;
      drawBranch(g, w * fx, h, -1.57 + (rnd() - 0.5) * 0.6, 60, 2, rnd, 0.7);
      flower(w * fx, h * fy, fr);
      g.restore();
    }
  });
}
// 카운터 앞면: 가로 나무 슬랫
function slatTex() {
  return canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#2a1a10'; g.fillRect(0, 0, w, h);
    const rnd = rng(17);
    for (let y = 0; y < h; y += 24) {
      const k = 0.88 + rnd() * 0.2;
      const gr = g.createLinearGradient(0, y, 0, y + 18);
      gr.addColorStop(0, `rgb(${222 * k | 0},${162 * k | 0},${96 * k | 0})`);
      gr.addColorStop(1, `rgb(${178 * k | 0},${118 * k | 0},${64 * k | 0})`);
      g.fillStyle = gr; g.fillRect(0, y + 3, w, 18);
      for (let j = 0; j < 6; j++) { g.fillStyle = `rgba(90,50,20,${rnd() * 0.12})`; g.fillRect(rnd() * w, y + 4 + rnd() * 14, 40 + rnd() * 120, 1.5); }
    }
  }, { repeat: [4, 1] });
}
function grilleTex() {
  return canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#e9e9e6'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#bdbdb8';
    for (let i = 0; i < 4; i++) { const a = 30 + i * 3; g.fillRect(a + i * 0, a, w - a * 2, 6); }
    g.fillStyle = '#d4d4d0'; g.fillRect(70, 70, 116, 116);
    g.fillStyle = '#b8b8b4'; for (let y = 76; y < 180; y += 7) g.fillRect(76, y, 104, 3);
    g.strokeStyle = '#c4c4c0'; g.lineWidth = 10; g.strokeRect(12, 12, w - 24, h - 24);
  });
}
// 빛 자국 (벽 위 원뿔 모양 · 바닥 반사) — 더해지는 투명 텍스처
function glowTex(kind) {
  return canvasTex(256, 256, (g, w, h) => {
    if (kind === 'cone') {
      const gr = g.createRadialGradient(w / 2, 6, 4, w / 2, 40, h * 0.95);
      gr.addColorStop(0, 'rgba(255,236,205,1)'); gr.addColorStop(0.25, 'rgba(255,214,160,.55)'); gr.addColorStop(1, 'rgba(255,200,140,0)');
      g.fillStyle = gr;
      g.beginPath(); g.moveTo(w / 2 - 10, 0); g.lineTo(w / 2 + 10, 0); g.lineTo(w, h); g.lineTo(0, h); g.closePath(); g.fill();
    } else {
      const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
      gr.addColorStop(0, 'rgba(255,240,215,1)'); gr.addColorStop(0.2, 'rgba(255,224,180,.45)'); gr.addColorStop(1, 'rgba(255,210,160,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    }
  }, { srgb: true });
}
// 액자 속 작은 그림
function frameArtTex(seed) {
  const rnd = rng(seed);
  return canvasTex(256, 360, (g, w, h) => {
    g.fillStyle = '#f2ede4'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#3a2c22'; g.lineCap = 'round';
    drawBranch(g, w * 0.5, h * 0.95, -1.57, 70, 3, rnd, 0.6);
    g.fillStyle = 'rgba(176,60,52,.85)';
    for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(w * (0.35 + rnd() * 0.3), h * (0.2 + rnd() * 0.4), 6, 0, 6.28); g.fill(); }
  });
}

// 공부할 때 펼치는 책 · 공책 종이
const studyTexCache = {};
function studyTex(kind) {
  if (studyTexCache[kind]) return studyTexCache[kind];
  const t = canvasTex(256, 352, (g, w, h) => {
    g.fillStyle = kind === 'note' ? '#fbfaf4' : '#f6f1e4'; g.fillRect(0, 0, w, h);
    if (kind === 'note') {
      g.strokeStyle = 'rgba(90,140,200,.45)'; g.lineWidth = 1.5;
      for (let y = 40; y < h - 10; y += 18) { g.beginPath(); g.moveTo(14, y); g.lineTo(w - 14, y); g.stroke(); }
      g.strokeStyle = 'rgba(220,90,90,.5)'; g.beginPath(); g.moveTo(40, 0); g.lineTo(40, h); g.stroke();
      g.strokeStyle = 'rgba(30,40,70,.75)'; g.lineWidth = 2;
      for (let y = 38; y < h * 0.6; y += 18) { g.beginPath(); let x = 48; g.moveTo(x, y); while (x < w - 30 - Math.random() * 60) { x += 6 + Math.random() * 8; g.lineTo(x, y - 3 + Math.random() * 6); } g.stroke(); }
    } else {
      g.fillStyle = 'rgba(40,40,40,.85)'; g.fillRect(24, 22, w * 0.5, 10);
      for (let y = 50; y < h - 20; y += 12) { if (Math.random() < 0.1) { y += 8; continue; } g.fillStyle = 'rgba(60,60,60,.45)'; g.fillRect(24, y, (w - 48) * (0.6 + Math.random() * 0.4), 4); }
      g.fillStyle = 'rgba(255,220,80,.45)'; g.fillRect(24, 140, w * 0.55, 8);    // 형광펜
    }
  }, { repeat: [1, 1] });
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  studyTexCache[kind] = t;
  return t;
}

/* ── 방 만들기 ─────────────────────────────────────── */
export class Interior {
  // o: 방마다 다른 값 (원점 · 크기 · 문 위치 · 좌우 뒤집기) — 다른 방은 이 클래스를 이어받아 build() 만 바꿈
  constructor(map, o = {}) {
    this.map = map;
    this.origin = (o.origin || ROOM_ORIGIN).clone();
    this.W = o.W ?? W; this.D = o.D ?? D; this.H = o.H ?? H;
    this.DOOR = o.DOOR ?? DOOR; this.doorX = o.doorX ?? 0;
    this.mirror = o.mirror ?? true;
    this.group = new THREE.Group();
    this.group.name = 'interior';
    this.group.position.copy(this.origin);
    if (this.mirror) this.group.scale.x = -1;   // 좌우 뒤집기 — 들어가서 보면 카운터가 왼쪽, 진열대가 오른쪽 (사진과 같게)
    this.group.visible = false;
    this.boxes = [];     // 부딪힘 상자 [x0,z0,x1,z1]
    this.circles = [];   // 부딪힘 원 [x,z,r]
    this.chairs = [];    // 의자 {x, z, ry(앞쪽 방향), taken}
    this.build();
    map.scene.add(this.group);
    this.npcs = new CafeNPCs(this, map.scene, this.npcPlan?.bind(this));
  }
  get name() { return '스타벅스 성신여대정문점'; }

  mat(o) { return new THREE.MeshStandardMaterial({ roughness: 0.7, metalness: 0, ...o }); }
  box(w, h, d, m, x, y, z, { cast = true, recv = true, ry = 0 } = {}) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    mesh.position.set(x, y, z); mesh.rotation.y = ry;
    mesh.castShadow = cast; mesh.receiveShadow = recv;
    this.group.add(mesh);
    return mesh;
  }
  plane(w, h, m, x, y, z, rx = 0, ry = 0) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
    mesh.position.set(x, y, z); mesh.rotation.set(rx, ry, 0);
    mesh.receiveShadow = true;
    this.group.add(mesh);
    return mesh;
  }
  solid(x0, z0, x1, z1) { this.boxes.push([Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1)]); }

  build() {
    const rnd = rng(42);
    const G = this.group;
    /* 바닥 · 천장 · 벽 */
    const floorM = this.mat({ map: floorTex(), roughness: 0.26, metalness: 0.05, envMapIntensity: 1.6 });
    this.plane(W * 2, D, floorM, 0, 0, D / 2, -Math.PI / 2);
    const black = this.mat({ color: '#19191b', roughness: 0.9 });
    const ceil = this.plane(W * 2, D, black, 0, H, D / 2, Math.PI / 2);
    ceil.receiveShadow = false;
    const plaster = this.mat({ map: plasterTex(), roughness: 0.92 });
    const plasterR = plaster.clone(); plasterR.map = plasterTex('#b9ab95'); plasterR.map.repeat.set(4, 1);
    plaster.map.repeat.set(5, 1);
    // 오른쪽 벽 · 왼쪽 벽(좌석 쪽) · 입구 벽
    this.plane(D, H, plasterR, W, H / 2, D / 2, 0, -Math.PI / 2);
    this.plane(D - 12, H, plaster, -W, H / 2, 12 + (D - 12) / 2, 0, Math.PI / 2);
    // 왼쪽 앞: 흰 벽돌벽 (카운터 뒤)
    const brick = this.mat({ map: brickTex(), roughness: 0.85 });
    brick.map.repeat.set(12 / 1.2, H / 0.6);
    this.plane(12, H, brick, -W, H / 2, 6, 0, Math.PI / 2);
    // 입구 벽 (가운데 문 구멍) — 짙은 틀 + 유리
    const frameM = this.mat({ color: '#2a2724', roughness: 0.5, metalness: 0.6 });
    for (const s of [-1, 1]) {
      const wseg = W - DOOR;
      this.plane(wseg, H, plaster, s * (DOOR + wseg / 2), H / 2, 0, 0, 0);
    }
    this.plane(DOOR * 2, H - 2.4, plaster, 0, 2.4 + (H - 2.4) / 2, 0);
    for (const s of [-1, 1]) this.box(0.08, 2.4, 0.12, frameM, s * DOOR, 1.2, 0.02);
    this.box(DOOR * 2 + 0.08, 0.1, 0.12, frameM, 0, 2.4, 0.02);
    // 문 밖은 밝은 낮 거리처럼 (밖으로 나가는 곳이 한눈에 보이게)
    const outside = new THREE.Mesh(new THREE.PlaneGeometry(DOOR * 2, 2.4), new THREE.MeshBasicMaterial({ color: '#e9eef2', toneMapped: false }));
    outside.position.set(0, 1.2, -0.6);
    G.add(outside);
    const outFloor = new THREE.Mesh(new THREE.PlaneGeometry(DOOR * 2, 0.6), new THREE.MeshBasicMaterial({ color: '#9a9690' }));
    outFloor.rotation.x = -Math.PI / 2; outFloor.position.set(0, 0.005, -0.3);
    G.add(outFloor);
    // 현관 매트
    const matM = this.mat({ color: '#2b2522', roughness: 1 });
    this.box(DOOR * 2 - 0.2, 0.015, 1.2, matM, 0, 0.008, 0.75, { cast: false });
    // 벽 · 입구 부딪힘
    this.solid(-W - 1, -2, -W + 0.05, D + 2);
    this.solid(W - 0.05, -2, W + 1, D + 2);
    this.solid(-W - 1, D - 0.05, W + 1, D + 2);
    this.solid(-W - 1, -2, -DOOR, 0.15);
    this.solid(DOOR, -2, W + 1, 0.15);

    /* 노출 천장: 보 · 덕트 · 레일 조명 · 에어컨 · CCTV */
    for (let z = 3; z < D; z += 4.2) this.box(W * 2, 0.45, 0.35, black, 0, H - 0.22, z, { cast: false });
    this.box(0.3, 0.45, D, black, -2.6, H - 0.22, D / 2, { cast: false });
    const ductM = this.mat({ color: '#232325', roughness: 0.55, metalness: 0.4 });
    const duct = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, D - 2, 20), ductM);
    duct.rotation.x = Math.PI / 2; duct.position.set(4.6, H - 0.45, D / 2); G.add(duct);
    const duct2 = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, D - 4, 12), ductM);
    duct2.rotation.x = Math.PI / 2; duct2.position.set(5.2, H - 0.85, D / 2); G.add(duct2);
    for (let z = 3; z < D - 1; z += 3.4) { const cl = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.025, 6, 20), ductM); cl.position.set(4.6, H - 0.45, z); G.add(cl); }
    // 레일 + 스포트 조명 (인스턴스)
    const rails = [[-3.8, 1.5, 12.5], [-0.9, 1.2, D - 0.6], [2.2, 1.2, D - 0.6], [-4.4, 13.5, D - 0.6]];
    const spotPos = [];
    for (const [x, z0, z1] of rails) {
      this.box(0.05, 0.04, z1 - z0, black, x, H - 0.5, (z0 + z1) / 2, { cast: false });
      for (let z = z0 + 0.6; z < z1; z += 1.5) spotPos.push([x, z]);
    }
    // 앞쪽 십자 트러스 레일 (사진 왼쪽 위)
    for (const x of [-5, -3, -1]) this.box(0.04, 0.04, 9, black, x, H - 0.62, 6.5, { cast: false });
    for (let z = 2.5; z < 11; z += 2.2) this.box(5, 0.04, 0.04, black, -3, H - 0.62, z, { cast: false });
    const canG = new THREE.CylinderGeometry(0.045, 0.05, 0.16, 12);
    const lensG = new THREE.CircleGeometry(0.038, 12);
    const can = new THREE.InstancedMesh(canG, this.mat({ color: '#141414', roughness: 0.4, metalness: 0.5 }), spotPos.length);
    const lens = new THREE.InstancedMesh(lensG, new THREE.MeshBasicMaterial({ color: '#fff3dc', toneMapped: false }), spotPos.length);
    const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S1 = new THREE.Vector3(1, 1, 1);
    spotPos.forEach(([x, z], i) => {
      const tilt = (x < -3 ? -0.35 : x > 1 ? 0.25 : 0) + (rnd() - 0.5) * 0.2;
      E.set(0, 0, tilt); Q.setFromEuler(E);
      M4.compose(V.set(x, H - 0.62, z), Q, S1); can.setMatrixAt(i, M4);
      E.set(Math.PI / 2, 0, -tilt); Q.setFromEuler(E);
      M4.compose(V.set(x + Math.sin(tilt) * 0.08, H - 0.701, z), Q, S1); lens.setMatrixAt(i, M4);
    });
    G.add(can, lens);
    this.spots = spotPos;
    // 천장형 에어컨
    const acM = this.mat({ map: grilleTex(), roughness: 0.6 });
    const acWhite = this.mat({ color: '#e6e6e2', roughness: 0.6 });
    for (const [x, z] of [[0.4, 6.5], [-0.4, 16], [1.8, 21.5]]) {
      this.box(1.1, 0.28, 1.1, [acWhite, acWhite, acWhite, acM, acWhite, acWhite], x, H - 0.36, z, { cast: false });
    }
    // CCTV · 비상구 표시
    const domeM = this.mat({ color: '#f2f2ee', roughness: 0.3 });
    for (const [x, z] of [[1.6, 4.2], [1.2, 5], [3.2, 9], [-1.4, 14.6], [2.6, 18]]) {
      const dm = new THREE.Mesh(new THREE.SphereGeometry(0.09, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), domeM);
      dm.rotation.x = Math.PI; dm.position.set(x, H - 0.5, z); G.add(dm);
    }
    // 비상구 표시 — 방이 뒤집혀 있으므로 글자도 뒤집어 그려 바로 보이게
    const exitTex = canvasTex(256, 112, (g, w, h) => {
      g.translate(w, 0); g.scale(-1, 1);
      g.fillStyle = '#16a34a'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#f4fff6'; g.font = 'bold 40px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('비상구', w * 0.6, h * 0.36); g.font = 'bold 26px sans-serif'; g.fillText('EXIT', w * 0.6, h * 0.74);
      g.beginPath(); g.arc(w * 0.16, h * 0.24, 9, 0, 6.28); g.fill();
      g.fillRect(w * 0.13, h * 0.36, 12, 34); g.fillRect(w * 0.08, h * 0.66, 30, 8);
    });
    const exitFace = new THREE.MeshBasicMaterial({ map: exitTex, toneMapped: false });
    const exitSign = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.17, 0.04), [frameM, frameM, frameM, frameM, exitFace, frameM]);
    exitSign.position.set(0.4, H - 0.75, 11.8); exitSign.rotation.y = Math.PI; G.add(exitSign);
    const exit2 = exitSign.clone(); exit2.position.set(1.6, 2.7, 0.12); exit2.rotation.y = 0; G.add(exit2);

    /* 카운터 (왼쪽 앞) */
    const slat = this.mat({ map: slatTex(), roughness: 0.55 });
    const topM = this.mat({ color: '#3a2416', roughness: 0.32, metalness: 0.05 });
    const cx0 = -4.7, cz0 = 1.6, cz1 = 11;
    const cl = cz1 - cz0;
    const front = this.box(0.55, 1.0, cl, slat, cx0 + 0.9, 0.5, (cz0 + cz1) / 2);
    front.material = [slat, slat, topM, topM, slat, slat];
    slat.map.repeat.set(cl / 1.2, 1);
    // 앞 카운터 상판 · 뒤 작업대 (사이 통로에 곰 바리스타)
    this.box(0.72, 0.06, cl + 0.1, topM, cx0 + 0.9, 1.03, (cz0 + cz1) / 2);
    this.box(0.5, 0.92, cl, this.mat({ color: '#2b2420', roughness: 0.6 }), cx0 - 0.25, 0.46, (cz0 + cz1) / 2);
    this.box(0.56, 0.04, cl, topM, cx0 - 0.25, 0.94, (cz0 + cz1) / 2);
    // 카운터 위 따뜻한 LED 줄 (사진에서 위쪽 테두리 빛)
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.025, cl), new THREE.MeshBasicMaterial({ color: '#ffc77a', toneMapped: false }));
    led.position.set(cx0 + 1.185, 0.985, (cz0 + cz1) / 2); G.add(led);
    const ledWash = new THREE.Mesh(new THREE.PlaneGeometry(cl, 0.45), new THREE.MeshBasicMaterial({ map: canvasTex(8, 128, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,200,120,.9)'); gr.addColorStop(1, 'rgba(255,190,110,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.55 }));
    ledWash.rotation.y = Math.PI / 2; ledWash.position.set(cx0 + 1.177, 0.76, (cz0 + cz1) / 2); G.add(ledWash);
    this.solid(cx0 - 0.6, cz0 - 0.1, cx0 + 1.2, cz1 + 0.1);
    // 카운터 위 장비 · 컵 · 작은 안내판
    const steel = this.mat({ color: '#b9bcc0', roughness: 0.28, metalness: 0.9 });
    const darkM = this.mat({ color: '#1c1c1e', roughness: 0.45, metalness: 0.3 });
    const whiteM = this.mat({ color: '#f4f2ee', roughness: 0.4 });
    const redCard = new THREE.MeshStandardMaterial({ color: '#c3202e', roughness: 0.5, emissive: '#5a0a10', emissiveIntensity: 0.6 });
    const greenCard = this.mat({ color: '#1f4d3b', roughness: 0.5 });
    for (const z of [3.2, 5.4]) { this.box(0.45, 0.5, 0.75, steel, cx0 - 0.25, 1.21, z); this.box(0.12, 0.08, 0.5, darkM, cx0 + 0.03, 1.02, z); }
    for (const z of [7.2, 8.0]) this.box(0.3, 0.55, 0.3, darkM, cx0 - 0.25, 1.235, z);
    const cupG = new THREE.CylinderGeometry(0.045, 0.035, 0.1, 10);
    for (let i = 0; i < 14; i++) { const c = new THREE.Mesh(cupG, whiteM); c.position.set(cx0 - 0.4 + (i % 2) * 0.1, 1.01, 2.2 + i * 0.12); G.add(c); }
    // 사진 왼쪽 앞 흰 컵 디스펜서 (비스듬한 관)
    const tubeG = new THREE.CylinderGeometry(0.06, 0.06, 0.7, 14);
    for (let i = 0; i < 3; i++) { const t = new THREE.Mesh(tubeG, whiteM); t.position.set(cx0 + 0.7, 1.35, 1.9 + i * 0.22); t.rotation.z = -0.9; t.castShadow = true; G.add(t); }
    for (const [z, m] of [[2.6, redCard], [4.4, greenCard], [6.4, redCard]]) { const b = this.box(0.03, 0.32, 0.24, m, cx0 + 0.95, 1.22, z); b.rotation.z = 0.15; }
    this.box(0.04, 0.28, 0.36, darkM, cx0 + 0.6, 1.22, 9.4); // 포스 화면
    // 카운터 뒤 벽: 나무 선반 · 파란 조명 메뉴
    const shelfM = this.mat({ color: '#b07a45', roughness: 0.55 });
    for (const y of [1.75, 2.15]) this.box(0.35, 0.04, 2.6, shelfM, -W + 0.18, y, 2.6);
    for (let i = 0; i < 10; i++) { const c = new THREE.Mesh(cupG, whiteM); c.scale.setScalar(1.5); c.position.set(-W + 0.18, 1.85, 1.6 + i * 0.22); G.add(c); }
    const blue = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.75), new THREE.MeshBasicMaterial({ color: '#5aa8ff', toneMapped: false }));
    blue.rotation.y = Math.PI / 2; blue.position.set(-W + 0.03, 2.05, 6.2); G.add(blue);
    const blueGlow = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.6), new THREE.MeshBasicMaterial({ map: glowTex('pool'), color: '#4f8dff', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.6 }));
    blueGlow.rotation.y = Math.PI / 2; blueGlow.position.set(-W + 0.04, 2.05, 6.2); G.add(blueGlow);
    this.box(0.3, 0.6, 1.5, this.mat({ color: '#b07a45', roughness: 0.5 }), -W + 0.2, 1.55, 6.2);
    // 왼쪽 가운데 베이지 기둥벽 + 액자 · 조미료 바
    this.box(3.1, H, 1.4, plaster, -W + 1.55, H / 2, 12.2);
    this.solid(-W, 11.5, -W + 3.1, 12.9);
    const fM = this.mat({ color: '#2a201a', roughness: 0.5 });
    for (const [z, y, s] of [[11.9, 1.85, 41], [12.45, 1.6, 52]]) {
      this.box(0.04, 0.62, 0.44, fM, -W + 3.12, y, z);
      const art = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.54), this.mat({ map: frameArtTex(s), roughness: 0.8 }));
      art.rotation.y = Math.PI / 2; art.position.set(-W + 3.145, y, z); G.add(art);
    }
    this.box(1.0, 0.95, 1.2, this.mat({ color: '#222024', roughness: 0.45 }), -2.0, 0.475, 12.3);
    this.box(1.06, 0.04, 1.26, topM, -2.0, 0.97, 12.3);
    this.solid(-2.55, 11.65, -1.45, 12.95);

    /* 오른쪽 상품 진열대 */
    const metal = this.mat({ color: '#2a2a2c', roughness: 0.4, metalness: 0.7 });
    const prodCols = ['#c3202e', '#d63a3a', '#1f4d3b', '#3f7f6e', '#e9e2d4', '#6a4a32', '#1d1d1f', '#b88b4a', '#f0ece4', '#8a1c24'];
    const prodG = new THREE.BoxGeometry(1, 1, 1);
    const prods = [];
    const shelfUnit = (x, z0, len, depth) => {
      const h = 1.85;
      for (const dz of [0, len]) for (const dx of [0, depth]) this.box(0.035, h, 0.035, metal, x + dx, h / 2, z0 + dz);
      for (const y of [0.12, 0.6, 1.05, 1.5, 1.82]) this.box(depth, 0.025, len, metal, x + depth / 2, y, z0 + len / 2);
      for (const y of [0.6, 1.05, 1.5]) {
        let z = z0 + 0.06;
        while (z < z0 + len - 0.12) {
          const w = 0.1 + rnd() * 0.18, hh = 0.12 + rnd() * 0.26, d = 0.14 + rnd() * 0.18;
          prods.push([x + depth / 2 + (rnd() - 0.5) * 0.1, y + 0.013 + hh / 2, z + w / 2, w, hh, d, prodCols[(rnd() * prodCols.length) | 0]]);
          z += w + 0.03 + rnd() * 0.05;
        }
      }
      // 맨 아래 바구니
      const basket = this.mat({ map: canvasTex(128, 64, (g, w, h) => { g.fillStyle = '#8a6a42'; g.fillRect(0, 0, w, h); g.strokeStyle = '#5b4228'; g.lineWidth = 2; for (let i = 0; i < w; i += 6) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 3, h); g.stroke(); } for (let j = 0; j < h; j += 6) { g.beginPath(); g.moveTo(0, j); g.lineTo(w, j); g.stroke(); } }), roughness: 0.9 });
      this.box(depth - 0.06, 0.32, len * 0.45, basket, x + depth / 2, 0.29, z0 + len * 0.27);
      this.box(depth - 0.06, 0.32, len * 0.45, basket, x + depth / 2, 0.29, z0 + len * 0.75);
      this.solid(x - 0.08, z0 - 0.08, x + depth + 0.08, z0 + len + 0.08);
    };
    shelfUnit(W - 0.5, 2.0, 2.4, 0.45);
    shelfUnit(W - 0.5, 4.7, 2.4, 0.45);
    shelfUnit(2.9, 5.2, 2.0, 0.5);
    const prodMesh = new THREE.InstancedMesh(prodG, this.mat({ roughness: 0.55 }), prods.length);
    prods.forEach(([x, y, z, w, h, d, c], i) => {
      M4.compose(V.set(x, y, z), Q.identity(), new THREE.Vector3(d, h, w));
      prodMesh.setMatrixAt(i, M4);
      prodMesh.setColorAt(i, new THREE.Color(c));
    });
    prodMesh.castShadow = true;
    G.add(prodMesh);
    // 높은 바 테이블 + 스툴
    this.box(0.5, 0.04, 1.6, topM, W - 0.55, 1.05, 11);
    this.box(0.06, 1.03, 0.06, metal, W - 0.55, 0.52, 10.4); this.box(0.06, 1.03, 0.06, metal, W - 0.55, 0.52, 11.6);
    this.solid(W - 0.85, 10.15, W, 11.85);

    /* 좌석 공간 */
    const backPanel = this.mat({ map: backPanelTex(), roughness: 0.6 });
    this.plane(W * 2, H - 0.2, backPanel, 0, (H - 0.2) / 2 + 0.1, D - 0.03, 0, Math.PI);
    const floral = this.mat({ map: floralPanelTex(), roughness: 0.6 });
    this.plane(9, 1.55, floral, -W + 0.03, 2.05, 19.4, 0, Math.PI / 2);
    // 오른쪽 벽 짙은 나무 판 (사진 2 오른쪽)
    const darkWood = this.mat({ map: canvasTex(512, 512, woodTex({ w: 512, h: 512, plank: 80, base: [120, 74, 44], vertical: true, seed: 29 })), roughness: 0.6 });
    this.plane(3, H - 0.4, darkWood, W - 0.03, (H - 0.4) / 2, 15.5, 0, -Math.PI / 2);
    // 긴 소파 (안쪽 벽 · 오른쪽 벽)
    const leather = this.mat({ color: '#3b2a22', roughness: 0.55 });
    this.box(W * 2 - 0.4, 0.45, 0.55, leather, 0, 0.225, D - 0.33);
    this.box(W * 2 - 0.4, 0.5, 0.18, leather, 0, 0.7, D - 0.12);
    this.box(0.55, 0.45, 8, leather, W - 0.33, 0.225, 21);
    this.box(0.18, 0.5, 8, leather, W - 0.12, 0.7, 21);
    this.solid(-W, D - 0.65, W, D);
    this.solid(W - 0.65, 17, W, 25);
    // 테이블 · 의자 (인스턴스)
    const tables = [];
    for (const z of [15.4, 18.0, 20.6, 23.4]) for (const x of [-4.4, -2.0, 0.4, 2.8]) tables.push([x + (rnd() - 0.5) * 0.15, z + (rnd() - 0.5) * 0.12]);
    tables.push([4.7, 18.6], [4.7, 21.2], [4.7, 23.8]);    // 소파 앞
    this.tables = tables;                                   // 주문한 메뉴를 테이블 안에 놓을 때 씀
    this.tableHalf = 0.36;                                  // 테이블 상판 0.72m 의 절반
    const oak = this.mat({ map: canvasTex(256, 256, woodTex({ w: 256, h: 256, plank: 256, base: [200, 156, 98], seed: 41 })), roughness: 0.45 });
    const topG = new THREE.BoxGeometry(0.72, 0.035, 0.72);
    const colG = mergeGeometries([
      new THREE.CylinderGeometry(0.035, 0.035, 0.7, 10).translate(0, 0.37, 0),
      new THREE.CylinderGeometry(0.24, 0.26, 0.025, 20).translate(0, 0.012, 0),
      new THREE.BoxGeometry(0.5, 0.025, 0.05).translate(0, 0.71, 0),
      new THREE.BoxGeometry(0.05, 0.025, 0.5).translate(0, 0.71, 0),
    ]);
    const tTop = new THREE.InstancedMesh(topG, oak, tables.length);
    const tCol = new THREE.InstancedMesh(colG, metal, tables.length);
    const chairs = [];
    tables.forEach(([x, z], i) => {
      const r = (rnd() - 0.5) * 0.08;
      E.set(0, r, 0); Q.setFromEuler(E);
      M4.compose(V.set(x, 0.74, z), Q, S1); tTop.setMatrixAt(i, M4);
      M4.compose(V.set(x, 0, z), Q, S1); tCol.setMatrixAt(i, M4);
      this.circles.push([x, z, 0.46]);
      const sofa = x > 4.5 || z > 23;
      // 의자: 소파 앞 테이블은 한쪽만
      if (x > 4.5) chairs.push([x - 0.62, z, Math.PI / 2]);
      else if (z > 23) chairs.push([x, z - 0.62, 0]);
      else { chairs.push([x, z - 0.62, 0]); chairs.push([x, z + 0.62, Math.PI]); }
      if (!sofa && rnd() < 0.35) chairs.push([x - 0.62, z, Math.PI / 2 + 0.2]);
    });
    tTop.castShadow = tTop.receiveShadow = true; tCol.castShadow = true;
    G.add(tTop, tCol);
    // 벤트우드 의자 한 개 모양
    const legs = [];
    for (const [lx, lz] of [[-0.17, -0.15], [0.17, -0.15], [-0.15, 0.17], [0.15, 0.17]]) {
      const lg = new THREE.CylinderGeometry(0.014, 0.012, 0.47, 6);
      lg.rotateX(lz * 0.25); lg.rotateZ(-lx * 0.25);
      legs.push(lg.translate(lx, 0.235, lz));
    }
    const ring = new THREE.TorusGeometry(0.17, 0.008, 5, 18).rotateX(Math.PI / 2).translate(0, 0.2, 0);
    const back = new THREE.TorusGeometry(0.17, 0.016, 6, 16, Math.PI).translate(0, 0.66, 0.18);
    const backRail = new THREE.TorusGeometry(0.15, 0.01, 5, 14, Math.PI).translate(0, 0.62, 0.18);
    const posts = [-0.16, 0.16].map((px) => new THREE.CylinderGeometry(0.013, 0.013, 0.44, 6).translate(px, 0.68, 0.18));
    const chairG = mergeGeometries([new THREE.CylinderGeometry(0.2, 0.19, 0.035, 18).translate(0, 0.47, 0), ...legs, ring, back, backRail, ...posts].map((g) => g.index ? g.toNonIndexed() : g));
    // 의자 앞(+z)이 테이블 쪽을 보게: 등받이는 +z 에 있으므로 뒤집음
    chairG.rotateY(Math.PI);
    const walnut = this.mat({ color: '#2b1d15', roughness: 0.42 });
    const ch = new THREE.InstancedMesh(chairG, walnut, chairs.length);
    chairs.forEach(([x, z, ry], i) => {
      const fry = ry + (rnd() - 0.5) * 0.25;
      E.set(0, fry, 0); Q.setFromEuler(E);
      this.chairs.push({ x, z, ry: fry, taken: null });
      M4.compose(V.set(x, 0, z), Q, S1); ch.setMatrixAt(i, M4);
      this.circles.push([x, z, 0.22]);
    });
    ch.castShadow = true;
    G.add(ch);
    // 테이블 위 컵 · 노트북 몇 개 (머물다 간 자리)
    const lap = this.mat({ color: '#9ea2a8', roughness: 0.35, metalness: 0.7 });
    for (let i = 0; i < tables.length; i++) {
      if (rnd() > 0.45) continue;
      const [x, z] = tables[i];
      const c = new THREE.Mesh(cupG, whiteM); c.scale.setScalar(1.3); c.position.set(x + 0.18, 0.82, z - 0.12); G.add(c);
      if (rnd() < 0.5) {
        this.box(0.32, 0.015, 0.22, lap, x - 0.05, 0.765, z + 0.05);
        const scr = this.box(0.32, 0.2, 0.01, lap, x - 0.05, 0.86, z + 0.16); scr.rotation.x = -0.25;
      }
    }

    /* 빛: 천장 스포트 → 벽 원뿔 빛 · 바닥 반사 */
    const cone = glowTex('cone'), pool = glowTex('pool');
    const coneM = new THREE.MeshBasicMaterial({ map: cone, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.32 });
    const poolM = new THREE.MeshBasicMaterial({ map: pool, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.16 });
    const wallWash = (x, z, ry) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 2.6), coneM); m.position.set(x, H - 0.55 - 1.3, z); m.rotation.y = ry; G.add(m); };
    for (let z = 14.3; z < D - 1; z += 1.5) wallWash(-W + 0.05, z, Math.PI / 2);
    for (let z = 2; z < 12; z += 1.6) wallWash(-W + 0.05, z, Math.PI / 2);
    for (let x = -5.2; x < 5.5; x += 1.5) wallWash(x, D - 0.06, Math.PI);
    for (let z = 13; z < D - 1; z += 1.7) wallWash(W - 0.05, z, -Math.PI / 2);
    for (const [x, z] of spotPos) {
      if (rnd() < 0.45) continue;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.6), poolM);
      m.rotation.x = -Math.PI / 2; m.position.set(x + (rnd() - 0.5) * 0.4, 0.004, z); G.add(m);
    }
    // 게시판 — 오른쪽 벽 (진열대 지나 좌석 들어가기 전)
    this.addBoard({ x: W - 0.06, z: 13.7, y: 1.65, ry: -Math.PI / 2, w: 1.8, h: 1.15 });
    // 진짜 빛 (그림자 없이) — 따뜻한 전구색
    this.lights = [];
    for (const [x, z, i] of [[-3, 4, 7], [0.5, 7, 6], [3.5, 5, 6], [0, 13, 7], [-3, 17, 8], [2, 17, 8], [-3, 22.5, 8], [2.5, 22.5, 8]]) {
      const l = new THREE.PointLight('#ffd2a0', i, 11, 1.6);
      l.position.set(x, H - 0.8, z);
      G.add(l); this.lights.push(l);
    }
  }

  /* ── 부딪힘 ─────────────────────────────────────── */
  local(x, z) { const lx = x - this.origin.x; return [this.mirror ? -lx : lx, z - this.origin.z]; }   // 스타벅스 방은 좌우가 뒤집혀 있음
  // 1 = 막힘 (벽 · 가구)
  cellAt(x, z) {
    const [lx, lz] = this.local(x, z);
    if (lz < -0.4 && Math.abs(lx - this.doorX) < this.DOOR) return 0;   // 문 밖 (나가는 중)
    for (const b of this.boxes) if (lx > b[0] && lx < b[2] && lz > b[1] && lz < b[3]) return 1;
    for (const c of this.circles) if ((lx - c[0]) ** 2 + (lz - c[1]) ** 2 < c[2] * c[2]) return 1;
    if (this.npcs) for (const c of this.npcs.solids()) if ((lx - c[0]) ** 2 + (lz - c[1]) ** 2 < c[2] * c[2]) return 1;
    return 0;
  }
  /* ── 의자에 앉기 ─────────────────────────────────── */
  // 지도 좌표 (x, z) 에서 maxD 안의 빈 의자
  seatNear(x, z, maxD = 1.05) {
    const [lx, lz] = this.local(x, z);
    let best = null, bd = maxD;
    for (const c of this.chairs) {
      if (c.taken) continue;
      const d = Math.hypot(c.x - lx, c.z - lz);
      if (d < bd) { bd = d; best = c; }
    }
    return best;
  }
  // 의자 → 지도 좌표 · 바라보는 방향(yaw). 방이 좌우로 뒤집혀 있어 x 와 방향을 뒤집음
  seatWorld(c) {
    const back = 0.05;   // 엉덩이는 의자 가운데에서 등받이 쪽으로 조금
    const lx = c.x - Math.sin(c.ry) * back, lz = c.z - Math.cos(c.ry) * back;
    return this.mirror ? { x: this.origin.x - lx, z: this.origin.z + lz, yaw: -c.ry } : { x: this.origin.x + lx, z: this.origin.z + lz, yaw: c.ry };
  }
  update(dt, time, player) { this.npcs?.update(dt, time, player); this.updateStudy(dt, time); }

  /* ── 게시판 (코르크판 + 메모지) ─────────────────────
     spot: 방 로컬 {x, z, y, ry(앞면이 보는 방향), w, h} — 각 방 build() 에서 부름 */
  addBoard(spot) {
    const { x, z, y = 1.6, ry = 0, w = 1.7, h = 1.1 } = spot;
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry;
    const wood = new THREE.MeshStandardMaterial({ color: '#8a5e3a', roughness: 0.6 });
    const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.1, h + 0.1, 0.05), wood); frame.position.z = 0.02; frame.castShadow = true; g.add(frame);
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = Math.round(1024 * h / w);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85 }));
    face.position.z = 0.05; g.add(face);
    this.group.add(g);
    this.board = { g, cv, tex, spot: { x, z, ry } };
    this.drawBoard([]);
  }
  // 게시판 앞(방 안쪽 0.9m) 지도 좌표 — 가까이 가면 「게시판 보기」
  get boardPos() {
    if (!this.board) return null;
    const { x, z, ry } = this.board.spot;
    const lx = x + Math.sin(ry) * 0.9, lz = z + Math.cos(ry) * 0.9;
    return { x: this.origin.x + (this.mirror ? -lx : lx), z: this.origin.z + lz };
  }
  // 메모 목록을 코르크판 그림으로 (최근 것 위주로 9장까지)
  drawBoard(memos) {
    const B = this.board;
    if (!B) return;
    const { cv } = B, g = cv.getContext('2d'), W = cv.width, H = cv.height;
    g.save();
    if (this.mirror) { g.translate(W, 0); g.scale(-1, 1); }      // 스타벅스 방은 좌우가 뒤집혀 있어서 글자를 미리 뒤집음
    // 코르크
    g.fillStyle = '#c49a64'; g.fillRect(0, 0, W, H);
    let s = 7;
    const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${rnd() < 0.5 ? '120,80,40' : '230,200,150'},${rnd() * 0.35})`; g.fillRect(rnd() * W, rnd() * H, 2 + rnd() * 3, 2 + rnd() * 3); }
    // 제목 띠
    g.fillStyle = '#fffdf5'; g.fillRect(W / 2 - 190, 18, 380, 64);
    g.fillStyle = '#3a2a1c'; g.font = '800 40px "Pretendard Variable", "Noto Sans KR", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('📌 공부각 게시판', W / 2, 51);
    const COL = { yellow: '#fff2a8', pink: '#ffc9d6', mint: '#c8f0d8', blue: '#c9e2ff' };
    const list = memos.slice(0, 9);
    const cols = 3, cw = (W - 60) / cols, ch = (H - 110) / 3;
    list.forEach((m, i) => {
      const cx = 30 + (i % cols) * cw + cw / 2 + (rnd() - 0.5) * 20, cy = 100 + Math.floor(i / cols) * ch + ch / 2 + (rnd() - 0.5) * 14;
      g.save(); g.translate(cx, cy); g.rotate((rnd() - 0.5) * 0.12);
      const nw = cw * 0.86, nh = ch * 0.86;
      g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(-nw / 2 + 6, -nh / 2 + 8, nw, nh);
      g.fillStyle = COL[m.color] || COL.yellow; g.fillRect(-nw / 2, -nh / 2, nw, nh);
      g.fillStyle = '#2b2b2b'; g.textAlign = 'left'; g.textBaseline = 'top';
      g.font = '600 26px "Pretendard Variable", "Noto Sans KR", sans-serif';
      // 글자 줄바꿈 (최대 4줄)
      const lines = []; let line = '';
      for (const c of [...m.text]) { if (g.measureText(line + c).width > nw - 30) { lines.push(line); line = c; if (lines.length === 4) break; } else line += c; }
      if (lines.length < 4 && line) lines.push(line);
      if (lines.length === 4 && [...m.text].length > lines.join('').length) lines[3] = lines[3].slice(0, -1) + '…';
      lines.forEach((l, k) => g.fillText(l, -nw / 2 + 15, -nh / 2 + 18 + k * 32));
      g.font = '500 20px "Pretendard Variable", sans-serif'; g.fillStyle = 'rgba(40,40,40,.6)';
      g.fillText(`— ${m.author}`, -nw / 2 + 15, nh / 2 - 32);
      // 압정
      g.fillStyle = ['#e04848', '#3a7bd5', '#2f9e5b', '#f0a020'][i % 4]; g.beginPath(); g.arc(0, -nh / 2 + 6, 10, 0, 6.3); g.fill();
      g.restore();
    });
    if (!list.length) { g.fillStyle = 'rgba(60,40,20,.7)'; g.font = '600 34px "Pretendard Variable", sans-serif'; g.textAlign = 'center'; g.fillText('첫 메모를 남겨 보세요 ✏️', W / 2, H / 2); }
    g.restore();
    B.tex.needsUpdate = true;
  }

  /* ── 앉으면 공부 준비: 펼친 책 · 공책 · 펜 (+ 카페면 음료) ───────────── */
  addStudyProps(c) {
    this.clearStudyProps();
    const g = new THREE.Group();
    const fx = Math.sin(c.ry), fz = Math.cos(c.ry);
    g.position.set(c.x + fx * 0.45, 0.76, c.z + fz * 0.45);
    g.rotation.y = c.ry + Math.PI;            // 글자가 앉은 사람 쪽을 보게
    const pageTex = studyTex('page'), noteTex = studyTex('note');
    const paper = new THREE.MeshStandardMaterial({ map: pageTex, roughness: 0.9, side: THREE.DoubleSide });
    // 책: 표지 + 양쪽 페이지 (살짝 V 모양)
    const cover = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.012, 0.3), new THREE.MeshStandardMaterial({ color: ['#2f5d8a', '#8a2f3c', '#2f6b4f', '#5b4a8a'][(Math.random() * 4) | 0], roughness: 0.6 }));
    cover.position.y = 0.006; g.add(cover);
    for (const s of [-1, 1]) {
      const pg = new THREE.Mesh(new THREE.BoxGeometry(0.205, 0.02, 0.28), [paper, paper, paper, paper, paper, paper]);
      pg.position.set(s * 0.106, 0.022, 0); pg.rotation.z = -s * 0.06; g.add(pg);
    }
    // 넘어가는 한 장
    const flip = new THREE.Group(); flip.position.set(0, 0.034, 0); g.add(flip);
    const leaf = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.27).translate(0.1, 0, 0), paper);
    leaf.rotation.x = -Math.PI / 2; flip.add(leaf);
    // 공책 + 펜 (오른손 쪽)
    const note = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.008, 0.27), new THREE.MeshStandardMaterial({ map: noteTex, roughness: 0.9 }));
    note.position.set(-0.36, 0.004, 0.06); note.rotation.y = 0.18; g.add(note);
    const pen = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.14, 8), new THREE.MeshStandardMaterial({ color: '#1c1c1c', roughness: 0.4 }));
    pen.rotation.z = Math.PI / 2; pen.rotation.y = 0.6; pen.position.set(-0.33, 0.016, 0.1); g.add(pen);
    let cupG = null;
    if (this.mirror) {   // 카페(스타벅스)면 음료 한 잔
      cupG = new THREE.Group(); g.add(cupG);
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.036, 0.12, 16), new THREE.MeshStandardMaterial({ color: '#f4f2ee', roughness: 0.4 }));
      cup.position.set(0.32, 0.06, -0.05); cupG.add(cup);
      const sl = new THREE.Mesh(new THREE.CylinderGeometry(0.047, 0.042, 0.045, 16), new THREE.MeshStandardMaterial({ color: '#a87a4f', roughness: 0.9 }));
      sl.position.set(0.32, 0.055, -0.05); cupG.add(sl);
    }
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    g.scale.setScalar(0.001);
    this.group.add(g);
    // 내가 앉은 의자의 테이블 (의자에서 0.62m 앞) — 주문한 메뉴를 이 상판 안에만 놓습니다
    const ahead = [c.x + fx * 0.62, c.z + fz * 0.62];
    const table = (this.tables || []).reduce((best, t) => {
      const d = Math.hypot(t[0] - ahead[0], t[1] - ahead[1]);
      return d < best.d ? { t, d } : best;
    }, { t: ahead, d: 0.5 }).t;
    this.study = { g, flip, cupG, t: 0, next: 4 + Math.random() * 4, orders: [], c, table };
  }
  // 앉은 자리에서 주문한 메뉴를 테이블 위에 — 책 건너편(테이블 안쪽 절반)에 최대 3개 나란히.
  // 더 시키면 오래된 것부터 치움. 메뉴 크기를 재서 상판 밖으로 삐져나가지 않게 자리를 당깁니다.
  addOrder(model) {
    const s = this.study;
    if (!s) return false;
    if (s.cupG) s.cupG.visible = false;
    if (s.orders.length >= 3) {
      const old = s.orders.shift();
      s.g.remove(old.o);
      old.o.traverse((m) => { if (m.isMesh) { m.geometry.dispose(); } });
    }
    // 메뉴 바닥 크기 (반지름처럼 씀)
    const size = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3());
    s.g.add(model);
    s.orders.push({ o: model, t: 0, half: Math.max(size.x, size.z) / 2, turn: (Math.random() - 0.5) * 0.6 });
    model.scale.setScalar(0.001);
    this.layoutOrders();
    return true;
  }
  // 주문한 메뉴 자리 정하기 (테이블 기준으로 계산 → 상판 안으로 당김 → 책 묶음 좌표로 바꿈)
  layoutOrders() {
    const s = this.study;
    const { c, table } = s;
    const fx = Math.sin(c.ry), fz = Math.cos(c.ry);   // 앉은 사람 앞쪽
    const rx = fz, rz = -fx;                          // 옆쪽
    const slots = [[0.19, 0.17], [-0.19, 0.17], [0, 0.2]];   // [옆, 앞] — 테이블 가운데 기준, 책 건너편 절반
    const th = s.g.rotation.y, cos = Math.cos(th), sin = Math.sin(th);
    s.orders.forEach((od, i) => {
      const [side, front] = slots[i];
      let x = rx * side + fx * front, z = rz * side + fz * front;   // 테이블 가운데에서 얼마나
      const lim = Math.max(0, (this.tableHalf ?? 0.36) - od.half - 0.03);   // 가장자리 여유 3cm
      x = Math.max(-lim, Math.min(lim, x)); z = Math.max(-lim, Math.min(lim, z));
      // 책 묶음(s.g) 안의 좌표로 바꿈 (s.g 는 y축으로 th 만큼 돌아 있음)
      const dx = table[0] + x - s.g.position.x, dz = table[1] + z - s.g.position.z;
      od.o.position.x = dx * cos - dz * sin;
      od.o.position.z = dx * sin + dz * cos;
      od.o.rotation.y = Math.PI + od.turn;
    });
  }
  clearStudyProps() {
    if (!this.study) return;
    this.group.remove(this.study.g);
    this.study.g.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); } });
    this.study = null;
  }
  updateStudy(dt) {
    const s = this.study;
    if (!s) return;
    s.t += dt;
    // 책이 톡 펼쳐지며 나타남
    const k = Math.min(1, s.t / 0.35);
    s.g.scale.setScalar(Math.max(0.001, 1 - Math.pow(1 - k, 3)));
    // 주문한 메뉴는 위에서 살짝 내려앉으며 나타남
    for (const od of s.orders) {
      if (od.t >= 1) continue;
      od.t = Math.min(1, od.t + dt / 0.5);
      const e = 1 - Math.pow(1 - od.t, 3);
      od.o.scale.setScalar(Math.max(0.001, e));
      od.o.position.y = (1 - e) * 0.25;
    }
    // 가끔 한 장 넘기기 (오른쪽 → 왼쪽)
    s.next -= dt;
    if (s.next < 0) { s.flipT = 0; s.next = 6 + Math.random() * 8; }
    if (s.flipT !== undefined) {
      s.flipT += dt / 0.7;
      const a = Math.min(1, s.flipT);
      s.flip.rotation.z = Math.sin(a * Math.PI) * 0.35 + a * Math.PI;
      s.flip.children[0].visible = a < 1;
      if (a >= 1) { s.flipT = undefined; s.flip.rotation.z = 0; s.flip.children[0].visible = true; }
    }
  }
  hide() { this.group.visible = false; this.npcs?.list.forEach((n) => { n.bubble.visible = false; }); }
  // 카메라는 벽에만 막힘 (테이블 위로는 지나가도 됨)
  wallAt(x, z) {
    const [lx, lz] = this.local(x, z);
    if (lz < 0.2 && Math.abs(lx - this.doorX) < this.DOOR) return lz < -0.5;
    return lx < -this.W + 0.15 || lx > this.W - 0.15 || lz < 0.2 || lz > this.D - 0.15;
  }
  // 문으로 나가는 중인지
  leaving(x, z) { const [lx, lz] = this.local(x, z); return lz < 0.35 && Math.abs(lx - this.doorX) < this.DOOR; }
  get spawn() { return new THREE.Vector3(this.origin.x + (this.mirror ? -this.doorX : this.doorX), 0, this.origin.z + 1.7); }
  get ceiling() { return this.H; }
}

// 실내가 있는 공간 (place id → 만드는 함수) — 다른 파일의 방은 registerRoom 으로 등록 (js/studyroom.js)
const ROOMS = { 7: (map) => new Interior(map) };
export function registerRoom(id, make) { ROOMS[id] = make; }
export function hasInterior(id) { return !!ROOMS[id]; }
const cache = new Map();
export function getInterior(id, map) {
  if (!ROOMS[id]) return null;
  if (!cache.has(id)) cache.set(id, ROOMS[id](map));
  return cache.get(id);
}
