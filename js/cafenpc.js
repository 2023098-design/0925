/* ────────────────────────────────────────────────────────────
   카페 NPC — 매장 안에 있는 동물 · 음식 캐릭터 (사람 캐릭터 MIN · YUNA 와 다르게)
   · 곰 바리스타: 카운터 안에서 왔다 갔다 하며 음료를 만듦
   · 고양이: 노트북으로 과제 (타자 치는 손)
   · 토끼: 커피를 홀짝홀짝
   · 도넛: 책 읽기
   · 강아지: 소파 자리에서 꾸벅꾸벅 졸기
   · 커피컵: 카운터 앞에서 주문 기다리기
   · 펭귄: 매장 안을 뒤뚱뒤뚱 산책 (사람이 앞에 있으면 멈춤)
   가까이 가면 머리 위에 말풍선이 떠요. 모두 코드로 만든 도형이라 크레딧 · 외부 파일이 없습니다.
   좌표는 방(interior)의 로컬 좌표 — 방 그룹의 자식이라 방과 같이 뒤집힙니다.
   ──────────────────────────────────────────────────────────── */
import * as THREE from 'three';

const geoCache = new Map();
function geo(key, make) { if (!geoCache.has(key)) geoCache.set(key, make()); return geoCache.get(key); }
const matCache = new Map();
function mat(color, o = {}) {
  const k = color + JSON.stringify(o);
  if (!matCache.has(k)) matCache.set(k, new THREE.MeshStandardMaterial({ color, roughness: 0.75, ...o }));
  return matCache.get(k);
}
function part(g, m, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) {
  const mesh = new THREE.Mesh(g, m);
  mesh.position.set(x, y, z); mesh.scale.set(sx, sy, sz);
  mesh.castShadow = true;
  return mesh;
}
const SPH = () => geo('sph', () => new THREE.SphereGeometry(1, 20, 14));
const CAP = () => geo('cap', () => new THREE.CapsuleGeometry(0.055, 0.2, 4, 10).translate(0, -0.15, 0));
const LEG = () => geo('leg', () => new THREE.CapsuleGeometry(0.065, 0.16, 4, 10).translate(0, -0.13, 0));

// 눈 · 볼 · 입 — 앞(+z)을 보는 얼굴
function face(head, r, { eyeY = 0.05, gap = 0.36, blush = '#ff9fb0', mouth = true } = {}) {
  const black = mat('#141414', { roughness: 0.25 });
  const white = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  for (const s of [-1, 1]) {
    const ex = s * r * gap, ey = r * eyeY, ez = Math.sqrt(Math.max(0.01, r * r - ex * ex - ey * ey)) * 0.98;
    const eye = part(SPH(), black, ex, ey, ez, r * 0.13, r * 0.16, r * 0.08);
    head.add(eye);
    const hi = new THREE.Mesh(SPH(), white); hi.position.set(ex + r * 0.04, ey + r * 0.06, ez + r * 0.05); hi.scale.setScalar(r * 0.04); head.add(hi);
    if (blush) { const b = new THREE.Mesh(SPH(), new THREE.MeshStandardMaterial({ color: blush, roughness: 1, transparent: true, opacity: 0.7 })); b.position.set(s * r * 0.55, -r * 0.2, Math.sqrt(r * r * (1 - 0.3 - 0.04)) * 0.93); b.scale.set(r * 0.15, r * 0.09, r * 0.04); head.add(b); }
  }
  if (mouth) {
    const m = new THREE.Mesh(geo('mouth', () => new THREE.TorusGeometry(1, 0.22, 6, 12, Math.PI)), black);
    m.rotation.z = Math.PI; m.position.set(0, -r * 0.28, r * 0.93); m.scale.setScalar(r * 0.1); head.add(m);
  }
}

/* ── 캐릭터 몸 만들기 ─────────────────────────────── */
// 모든 캐릭터 공통 뼈대: root(바닥) → hips(엉덩이) → body · head · arms / legs
function rig({ bodyColor, bellyColor, scale = 1, legLen = 0.3 }) {
  const root = new THREE.Group();
  const hips = new THREE.Group(); hips.position.y = legLen; root.add(hips);
  const head = new THREE.Group(); head.position.y = 0.62; hips.add(head);
  const arms = [], legs = [];
  for (const s of [-1, 1]) {
    const a = new THREE.Group(); a.position.set(s * 0.25, 0.42, 0); a.rotation.z = s * 0.25; hips.add(a); arms.push(a);
    a.add(part(CAP(), mat(bodyColor)));
    const hand = new THREE.Group(); hand.position.y = -0.3; a.add(hand); a.userData.hand = hand;
    const l = new THREE.Group(); l.position.set(s * 0.12, 0.02, 0); hips.add(l); legs.push(l);
    l.add(part(LEG(), mat(bodyColor)));
  }
  root.scale.setScalar(scale);
  return { root, hips, head, arms, legs, parts: {} };
}
function animalBody(r, { bodyColor, bellyColor, headR = 0.26 }) {
  r.hips.add(part(SPH(), mat(bodyColor), 0, 0.26, 0, 0.27, 0.31, 0.23));
  if (bellyColor) r.hips.add(part(SPH(), mat(bellyColor), 0, 0.22, 0.1, 0.19, 0.23, 0.15));
  r.head.add(part(SPH(), mat(bodyColor), 0, 0, 0, headR, headR * 0.92, headR * 0.9));
  return headR;
}

const MAKERS = {
  bear(apron = true) {
    const r = rig({ bodyColor: '#8a5a3b', scale: 1.12 });
    const hr = animalBody(r, { bodyColor: '#8a5a3b', bellyColor: '#c79a72' });
    for (const s of [-1, 1]) { r.head.add(part(SPH(), mat('#8a5a3b'), s * 0.19, 0.19, -0.02, 0.085, 0.085, 0.05)); r.head.add(part(SPH(), mat('#c79a72'), s * 0.19, 0.19, 0.01, 0.05, 0.05, 0.03)); }
    r.head.add(part(SPH(), mat('#d9b48e'), 0, -0.07, 0.2, 0.11, 0.08, 0.07));
    r.head.add(part(SPH(), mat('#2a1a12', { roughness: 0.3 }), 0, -0.04, 0.27, 0.035, 0.025, 0.02));
    face(r.head, hr, { eyeY: 0.12, gap: 0.33, mouth: false });
    if (apron) {
      const ap = part(geo('apron', () => new THREE.BoxGeometry(0.4, 0.42, 0.02)), mat('#1f5a3f', { roughness: 0.85 }), 0, 0.2, 0.22);
      ap.rotation.x = -0.12; r.hips.add(ap);
      r.hips.add(part(geo('strap', () => new THREE.BoxGeometry(0.03, 0.2, 0.02)), mat('#1f5a3f'), -0.12, 0.45, 0.2));
      r.hips.add(part(geo('strap', () => new THREE.BoxGeometry(0.03, 0.2, 0.02)), mat('#1f5a3f'), 0.12, 0.45, 0.2));
      // 모자 (바리스타 캡)
      const cap = part(geo('cap2', () => new THREE.CylinderGeometry(0.2, 0.22, 0.09, 18)), mat('#1d1d1f'), 0, 0.2, 0);
      r.head.add(cap);
      r.head.add(part(geo('brim', () => new THREE.BoxGeometry(0.26, 0.015, 0.14)), mat('#1d1d1f'), 0, 0.16, 0.2));
    }
    return r;
  },
  cat() {
    const r = rig({ bodyColor: '#e5a35c', scale: 1.0 });
    const hr = animalBody(r, { bodyColor: '#e5a35c', bellyColor: '#fbe8cf' });
    const earG = geo('catEar', () => new THREE.ConeGeometry(0.08, 0.16, 4));
    for (const s of [-1, 1]) { const e = part(earG, mat('#e5a35c'), s * 0.15, 0.2, 0); e.rotation.z = -s * 0.35; r.head.add(e); const ei = part(earG, mat('#f6b8b8'), s * 0.15, 0.19, 0.02, 0.6, 0.6, 0.4); ei.rotation.z = -s * 0.35; r.head.add(ei); }
    // 줄무늬
    for (const y of [0.1, 0.17]) r.head.add(part(SPH(), mat('#c97f37'), 0, y, 0.12, 0.03, 0.02, 0.12));
    r.head.add(part(SPH(), mat('#fff4e6'), 0, -0.08, 0.2, 0.09, 0.06, 0.06));
    r.head.add(part(SPH(), mat('#f08aa0'), 0, -0.04, 0.25, 0.025, 0.018, 0.015));
    for (const s of [-1, 1]) for (const k of [0, 1]) { const w = part(geo('whisk', () => new THREE.BoxGeometry(0.16, 0.004, 0.004)), mat('#5a3a22'), s * 0.15, -0.06 - k * 0.025, 0.2); w.rotation.z = s * (0.12 - k * 0.2); r.head.add(w); }
    face(r.head, hr, { eyeY: 0.1, gap: 0.34 });
    const tail = part(geo('tail', () => new THREE.TorusGeometry(0.2, 0.035, 8, 16, Math.PI * 1.1)), mat('#e5a35c'), 0, 0.12, -0.24);
    tail.rotation.y = Math.PI / 2; r.hips.add(tail); r.parts.tail = tail;
    return r;
  },
  rabbit() {
    const r = rig({ bodyColor: '#f4efe8', scale: 0.98 });
    const hr = animalBody(r, { bodyColor: '#f4efe8', bellyColor: '#ffffff' });
    for (const s of [-1, 1]) {
      const ear = new THREE.Group(); ear.position.set(s * 0.09, 0.2, 0); ear.rotation.z = -s * 0.12; r.head.add(ear);
      ear.add(part(geo('earR', () => new THREE.CapsuleGeometry(0.055, 0.22, 4, 10).translate(0, 0.16, 0)), mat('#f4efe8')));
      ear.add(part(geo('earR', () => new THREE.CapsuleGeometry(0.055, 0.22, 4, 10).translate(0, 0.16, 0)), mat('#f6b3c2'), 0, 0.01, 0.025, 0.55, 0.85, 0.4));
      if (s > 0) { ear.rotation.x = -0.5; r.parts.ear = ear; }
    }
    r.head.add(part(SPH(), mat('#f08aa0'), 0, -0.05, 0.25, 0.025, 0.02, 0.015));
    face(r.head, hr, { eyeY: 0.08, gap: 0.36 });
    r.hips.add(part(SPH(), mat('#ffffff'), 0, 0.12, -0.24, 0.08, 0.08, 0.08));
    return r;
  },
  dog() {
    const r = rig({ bodyColor: '#f3e2c4', scale: 1.02 });
    const hr = animalBody(r, { bodyColor: '#f3e2c4', bellyColor: '#fff8ec' });
    for (const s of [-1, 1]) { const e = part(SPH(), mat('#a8743f'), s * 0.23, 0.02, -0.02, 0.07, 0.17, 0.05); e.rotation.z = s * 0.25; r.head.add(e); }
    r.head.add(part(SPH(), mat('#fffaf0'), 0, -0.08, 0.2, 0.11, 0.08, 0.08));
    r.head.add(part(SPH(), mat('#1d1512', { roughness: 0.3 }), 0, -0.04, 0.28, 0.04, 0.03, 0.025));
    r.head.add(part(SPH(), mat('#a8743f'), 0.09, 0.1, 0.17, 0.08, 0.07, 0.04));
    face(r.head, hr, { eyeY: 0.1, gap: 0.33, mouth: false });
    // 목도리 (겨울)
    r.hips.add(part(geo('scarf', () => new THREE.TorusGeometry(0.2, 0.05, 8, 20)), mat('#c0392b', { roughness: 0.95 }), 0, 0.53, 0, 1, 1, 1).rotateX(Math.PI / 2));
    return r;
  },
  penguin() {
    const r = rig({ bodyColor: '#22252b', scale: 0.95, legLen: 0.1 });
    r.hips.add(part(SPH(), mat('#22252b'), 0, 0.36, 0, 0.27, 0.4, 0.24));
    r.hips.add(part(SPH(), mat('#f7f5ef'), 0, 0.33, 0.08, 0.2, 0.33, 0.18));
    r.head.position.y = 0.78;
    r.head.add(part(SPH(), mat('#22252b'), 0, 0, 0, 0.2, 0.19, 0.18));
    r.head.add(part(SPH(), mat('#f7f5ef'), 0, -0.03, 0.08, 0.14, 0.12, 0.11));
    const beak = part(geo('beak', () => new THREE.ConeGeometry(0.045, 0.12, 10)), mat('#f2a33a'), 0, -0.04, 0.2); beak.rotation.x = Math.PI / 2; r.head.add(beak);
    face(r.head, 0.2, { eyeY: 0.18, gap: 0.3, mouth: false });
    // 팔 = 날개, 다리 = 주황 발
    r.arms.forEach((a, i) => { a.clear(); a.position.set((i ? 1 : -1) * 0.25, 0.55, 0); a.add(part(SPH(), mat('#22252b'), 0, -0.17, 0, 0.05, 0.19, 0.11)); });
    r.legs.forEach((l) => { l.clear(); l.add(part(SPH(), mat('#f2a33a'), 0, -0.07, 0.07, 0.07, 0.025, 0.11)); });
    // 털모자
    r.head.add(part(geo('beanie', () => new THREE.SphereGeometry(0.2, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2)), mat('#3a7bd5', { roughness: 1 }), 0, 0.04, -0.01, 1.02, 0.85, 1.02));
    r.head.add(part(SPH(), mat('#ffffff', { roughness: 1 }), 0, 0.22, -0.01, 0.055, 0.055, 0.055));
    return r;
  },
  donut() {
    const r = rig({ bodyColor: '#d39a5b', scale: 1.0 });
    const ring = part(geo('donut', () => new THREE.TorusGeometry(0.24, 0.13, 16, 32)), mat('#d39a5b', { roughness: 0.6 }), 0, 0.42, 0);
    r.hips.add(ring);
    const icing = part(geo('icing', () => new THREE.TorusGeometry(0.24, 0.135, 16, 32)), mat('#f47fb0', { roughness: 0.35 }), 0, 0.42, 0.035, 1.01, 1.01, 0.75);
    r.hips.add(icing);
    const cols = ['#ffffff', '#ffd34d', '#5bc0eb', '#7bd389', '#9b5de5'];
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2 + (i % 3) * 0.1, rr = 0.24 + ((i * 37) % 7 - 3) * 0.022;
      const s = part(geo('spr', () => new THREE.CapsuleGeometry(0.008, 0.03, 2, 4)), mat(cols[i % cols.length], { roughness: 0.4 }), Math.cos(a) * rr, 0.42 + Math.sin(a) * rr, 0.135);
      s.rotation.z = a * 3.1; r.hips.add(s);
    }
    // 얼굴은 위쪽 고리에
    r.head.position.set(0, 0.6, 0.11);
    face(r.head, 0.12, { eyeY: 0.0, gap: 0.55 });
    r.arms.forEach((a, i) => { a.position.set((i ? 1 : -1) * 0.36, 0.42, 0); a.children[0].material = mat('#b07a40'); });
    r.legs.forEach((l) => { l.children[0].material = mat('#b07a40'); });
    r.noHeadTurn = true;
    return r;
  },
  cup() {
    const r = rig({ bodyColor: '#f4f2ee', scale: 1.05 });
    r.hips.add(part(geo('cupB', () => new THREE.CylinderGeometry(0.21, 0.17, 0.55, 24)), mat('#f4f2ee', { roughness: 0.45 }), 0, 0.3, 0));
    r.hips.add(part(geo('sleeve', () => new THREE.CylinderGeometry(0.205, 0.188, 0.18, 24)), mat('#a87a4f', { roughness: 0.9 }), 0, 0.28, 0));
    r.hips.add(part(geo('lid', () => new THREE.CylinderGeometry(0.225, 0.225, 0.05, 24)), mat('#ece8e0', { roughness: 0.4 }), 0, 0.6, 0));
    r.hips.add(part(geo('lid2', () => new THREE.CylinderGeometry(0.19, 0.22, 0.05, 24)), mat('#ece8e0', { roughness: 0.4 }), 0, 0.645, 0));
    r.hips.add(part(geo('sip', () => new THREE.BoxGeometry(0.06, 0.02, 0.05)), mat('#2a2a2a'), 0, 0.675, 0.12));
    // 김 (모락모락)
    const steam = new THREE.Group(); steam.position.set(0, 0.7, 0.1); r.hips.add(steam); r.parts.steam = steam;
    for (let i = 0; i < 3; i++) { const s = part(SPH(), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.35, depthWrite: false }), (i - 1) * 0.05, i * 0.07, 0, 0.035, 0.035, 0.035); s.castShadow = false; steam.add(s); }
    r.head.position.set(0, 0.42, 0);
    face(r.head, 0.2, { eyeY: 0.0, gap: 0.32 });
    r.arms.forEach((a, i) => { a.position.set((i ? 1 : -1) * 0.22, 0.38, 0); });
    r.legs.forEach((l, i) => l.position.set((i ? 1 : -1) * 0.09, 0.04, 0));
    r.noHeadTurn = true;
    return r;
  },
};

// 앉은 자세 / 선 자세
function sit(r) { r.hips.position.y = 0.47 + 0.02; r.legs.forEach((l) => { l.rotation.x = -Math.PI / 2 + 0.15; }); r.seated = true; }

// 말풍선 (머리 위)
function bubbleTex(text) {
  const cv = document.createElement('canvas');
  const g = cv.getContext('2d');
  g.font = 'bold 30px "Pretendard", "Apple SD Gothic Neo", sans-serif';
  const w = Math.ceil(g.measureText(text).width) + 44;
  cv.width = w; cv.height = 78;
  g.font = 'bold 30px "Pretendard", "Apple SD Gothic Neo", sans-serif';
  g.fillStyle = 'rgba(255,255,255,.95)'; g.strokeStyle = 'rgba(40,30,25,.25)'; g.lineWidth = 3;
  g.beginPath(); g.roundRect(2, 2, w - 4, 58, 26); g.fill(); g.stroke();
  g.beginPath(); g.moveTo(w / 2 - 10, 58); g.lineTo(w / 2, 74); g.lineTo(w / 2 + 10, 58); g.fill();
  g.fillStyle = '#2b2118'; g.textBaseline = 'middle'; g.textAlign = 'center'; g.fillText(text, w / 2, 32);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  return { t, aspect: w / 78 };
}

/* ── 매장 안 NPC 묶음 ─────────────────────────────── */
export class CafeNPCs {
  // plan(npcs, seat, tableProp): 방마다 다른 손님 배치 (없으면 스타벅스 배치)
  constructor(room, scene, plan = null) {
    this.room = room;
    this.scene = scene;
    this.list = [];
    const seat = (tx, tz) => {
      // (tx, tz) 에 가장 가까운 빈 의자
      let best = null, bd = Infinity;
      for (const c of room.chairs) { if (c.taken) continue; const d = Math.hypot(c.x - tx, c.z - tz); if (d < bd) { bd = d; best = c; } }
      if (best) best.taken = 'npc';
      return best;
    };
    const tableProp = (c, kind) => {
      // 의자 앞 테이블 위 소품 (테이블 쪽으로 0.45m)
      const fx = Math.sin(c.ry), fz = Math.cos(c.ry);
      const x = c.x + fx * 0.42, z = c.z + fz * 0.42;
      if (kind === 'laptop') {
        const lap = mat('#a3a7ad', { roughness: 0.35, metalness: 0.7 });
        const base = part(geo('lapB', () => new THREE.BoxGeometry(0.3, 0.015, 0.21)), lap, x, 0.765, z); base.rotation.y = c.ry; room.group.add(base);
        const scr = new THREE.Group(); scr.position.set(x + fx * 0.1, 0.77, z + fz * 0.1); scr.rotation.y = c.ry; room.group.add(scr);
        const s = part(geo('lapS', () => new THREE.BoxGeometry(0.3, 0.2, 0.01).translate(0, 0.1, 0)), lap); s.rotation.x = -0.25; scr.add(s);
        const glow = new THREE.Mesh(geo('lapG', () => new THREE.PlaneGeometry(0.27, 0.17).translate(0, 0.1, -0.006)), new THREE.MeshBasicMaterial({ color: '#cfe3ff', toneMapped: false }));
        glow.rotation.set(-0.25, Math.PI, 0); scr.add(glow);
      }
      if (kind === 'cake') {
        const plate = part(geo('plate', () => new THREE.CylinderGeometry(0.1, 0.08, 0.015, 20)), mat('#ffffff', { roughness: 0.3 }), x - fz * 0.12, 0.765, z + fx * 0.12); room.group.add(plate);
        room.group.add(part(geo('cake', () => new THREE.CylinderGeometry(0.05, 0.05, 0.06, 3)), mat('#7a4a2e'), x - fz * 0.12, 0.8, z + fx * 0.12));
      }
    };

    this.seat = seat; this.tableProp = tableProp;
    if (plan) { plan(this, seat, tableProp); return; }
    // 곰 바리스타 — 카운터 안쪽 통로 (x -4.4)
    // 카운터(1.03m)에 가려지지 않게 조금 크게 · 카운터 안 발판 위에
    this.add('bear', { x: -4.42, z: 5, y: 0.28, scale: 1.3, ry: Math.PI / 2, mode: 'barista', say: '주문하시겠어요? ☕' });
    // 커피컵 손님 — 카운터 앞에서 기다림
    this.add('cup', { x: -3.05, z: 7.4, ry: -Math.PI / 2, mode: 'stand', say: '제 음료 언제 나와요…?', solid: 0.3 });
    // 앉은 손님들
    const sc = [['cat', -2.0, 18.0, 'type', '과제 중… 쉿! 🤫', 'laptop'], ['rabbit', 0.4, 20.6, 'drink', '여기 라떼 맛있어요 🐰', 'cake'], ['donut', 2.8, 15.4, 'read', '책 읽기 딱 좋은 자리!', null], ['dog', 4.7, 23.8, 'doze', 'zzZ…', null]];
    for (const [kind, tx, tz, mode, say, prop] of sc) {
      const c = seat(tx, tz + (kind === 'dog' ? 0 : -0.6));
      if (!c) continue;
      this.add(kind, { x: c.x, z: c.z, ry: c.ry, mode, say, seated: true });
      if (prop) tableProp(c, prop);
    }
    // 펭귄 — 통로를 뒤뚱뒤뚱 (방 로컬 좌표 경로)
    this.add('penguin', { x: 0.6, z: 13.5, ry: 0, mode: 'wander', say: '뒤뚱뒤뚱~ 🐧', path: [[0.8, 13.6], [0.8, 19.3], [-3.2, 19.3], [-3.2, 14.2], [-0.8, 13.4], [1.6, 10], [1.6, 3.5], [-0.5, 3.0], [-0.6, 9.5], [0.8, 13.6]], solid: 0.32 });
  }

  add(kind, o) {
    const r = MAKERS[kind]();
    r.kind = kind; r.mode = o.mode; r.say = o.say;
    r.root.position.set(o.x, o.y || 0, o.z);
    if (o.scale) r.root.scale.setScalar(o.scale);
    r.root.rotation.y = o.ry;
    if (o.seated) {
      sit(r);
      // 앉은 위치: 의자 가운데에서 등받이 쪽으로 조금
      r.root.position.x -= Math.sin(o.ry) * 0.04; r.root.position.z -= Math.cos(o.ry) * 0.04;
    }
    r.home = new THREE.Vector3(o.x, 0, o.z);
    r.ph = Math.random() * 10;
    r.path = o.path; r.wp = 1;
    r.solid = o.solid || 0;
    // 말풍선 — 방 그룹(좌우 뒤집힘)이 아니라 장면에 직접 둠
    const { t, aspect } = bubbleTex(o.say);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false, toneMapped: false }));
    sp.scale.set(0.34 * aspect, 0.34, 1); sp.visible = false; sp.renderOrder = 10;
    this.scene.add(sp);
    r.bubble = sp;
    this.room.group.add(r.root);
    this.list.push(r);
    return r;
  }

  // 움직이는 NPC 부딪힘 원 (방 로컬)
  solids() { return this.list.filter((r) => r.solid).map((r) => [r.root.position.x, r.root.position.z, r.solid]); }

  update(dt, time, player) {
    const P = new THREE.Vector3();
    const [plx, plz] = this.room.local(player.x, player.z);
    for (const r of this.list) {
      r.ph += dt;
      const t = r.ph;
      // 숨쉬기
      const br = 1 + Math.sin(t * 2.2) * 0.015;
      r.hips.scale.set(1, br, 1);
      const dP = Math.hypot(r.root.position.x - plx, r.root.position.z - plz);
      // 사람이 가까이 오면 그쪽을 봄
      if (!r.noHeadTurn && r.mode !== 'doze') {
        const want = dP < 3 ? Math.max(-0.8, Math.min(0.8, wrapA(Math.atan2(plx - r.root.position.x, plz - r.root.position.z) - r.root.rotation.y))) : Math.sin(t * 0.35) * 0.3;
        r.head.rotation.y += (want - r.head.rotation.y) * Math.min(1, dt * 3);
      }
      const [aL, aR] = r.arms;
      if (r.mode === 'type') {
        aL.rotation.x = -1.15 + Math.sin(t * 16) * 0.08; aR.rotation.x = -1.15 + Math.sin(t * 16 + 2) * 0.08;
        aL.rotation.z = 0.35; aR.rotation.z = -0.35;
        r.head.rotation.x = 0.18 + Math.sin(t * 0.8) * 0.04;
        if (r.parts.tail) r.parts.tail.rotation.z = Math.sin(t * 1.5) * 0.25;
      } else if (r.mode === 'drink') {
        const cyc = (t % 6) / 6;                   // 6초마다 한 모금
        const lift = cyc > 0.7 ? Math.sin((cyc - 0.7) / 0.3 * Math.PI) : 0;
        aR.rotation.x = -1.0 - lift * 1.2; aR.rotation.z = -0.3 - lift * 0.4;
        aL.rotation.x = -0.9; aL.rotation.z = 0.3;
        r.head.rotation.x = -lift * 0.25;
        if (!aR.userData.cup) { const c = part(geo('mug', () => new THREE.CylinderGeometry(0.045, 0.04, 0.09, 12)), mat('#ffffff', { roughness: 0.3 }), 0, -0.02, 0.05); aR.userData.hand.add(c); aR.userData.cup = c; }
        if (r.parts.ear) r.parts.ear.rotation.x = -0.5 + Math.sin(t * 1.3) * 0.12;
      } else if (r.mode === 'read') {
        aL.rotation.x = -1.3; aR.rotation.x = -1.3; aL.rotation.z = 0.55; aR.rotation.z = -0.55;
        if (!r.book) { r.book = part(geo('book', () => new THREE.BoxGeometry(0.26, 0.18, 0.03)), mat('#3d6fb6', { roughness: 0.8 }), 0, 0.5, 0.42); r.book.rotation.x = -0.5; r.hips.add(r.book); r.hips.add(part(geo('pages', () => new THREE.BoxGeometry(0.24, 0.16, 0.035)), mat('#f7f1e3'), 0, 0.5, 0.425).rotateX(-0.5)); }
        r.hips.rotation.z = Math.sin(t * 0.5) * 0.03;
        if (Math.sin(t * 0.21) > 0.97) r.book.rotation.z = Math.sin(t * 9) * 0.05;
      } else if (r.mode === 'doze') {
        const nod = Math.max(0, Math.sin(t * 0.9));
        r.head.rotation.x = 0.25 + nod * 0.25; r.head.rotation.y = 0;
        aL.rotation.x = -0.6; aR.rotation.x = -0.6; aL.rotation.z = 0.5; aR.rotation.z = -0.5;
      } else if (r.mode === 'stand') {
        r.root.position.y = Math.abs(Math.sin(t * 1.3)) * 0.015;
        aL.rotation.x = Math.sin(t * 0.7) * 0.1; aR.rotation.x = -Math.sin(t * 0.7) * 0.1;
        if (r.parts.steam) r.parts.steam.children.forEach((s, i) => { const k = ((t * 0.5 + i / 3) % 1); s.position.y = k * 0.25; s.material.opacity = 0.35 * (1 - k); });
      } else if (r.mode === 'barista') {
        // 카운터 안을 천천히 오가며 일함
        const tz = 5 + Math.sin(t * 0.18) * 2.6;
        const vz = tz - r.root.position.z;
        r.root.position.z += vz * Math.min(1, dt * 1.5);
        const moving = Math.abs(vz) > 0.08;
        r.root.rotation.y += ((moving ? (vz > 0 ? 0 : Math.PI) : Math.PI / 2) - r.root.rotation.y) * Math.min(1, dt * 4);
        walkCycle(r, moving ? 1 : 0, t);
        if (!moving) { aL.rotation.x = -1.1 + Math.sin(t * 5) * 0.2; aR.rotation.x = -1.1 - Math.sin(t * 5) * 0.2; }
      } else if (r.mode === 'wander') {
        const [wx, wz] = r.path[r.wp];
        const dx = wx - r.root.position.x, dz = wz - r.root.position.z;
        const d = Math.hypot(dx, dz);
        // 사람이 바로 앞에 있으면 기다림
        const ahead = dP < 1.1 && ((plx - r.root.position.x) * dx + (plz - r.root.position.z) * dz) > 0;
        r.pause = Math.max(0, (r.pause || 0) - dt);
        const go = !ahead && r.pause === 0;
        if (d < 0.15) { r.wp = (r.wp + 1) % r.path.length; if (Math.random() < 0.35) r.pause = 1.5 + Math.random() * 2; }
        else if (go) {
          const sp = 0.55;
          r.root.position.x += (dx / d) * sp * dt; r.root.position.z += (dz / d) * sp * dt;
          r.root.rotation.y += wrapA(Math.atan2(dx, dz) - r.root.rotation.y) * Math.min(1, dt * 5);
        }
        // 뒤뚱뒤뚱
        const w = go && d >= 0.15 ? 1 : 0;
        r.hips.rotation.z = Math.sin(t * 7) * 0.12 * w;
        r.legs[0].position.y = 0.02 + Math.max(0, Math.sin(t * 7)) * 0.04 * w;
        r.legs[1].position.y = 0.02 + Math.max(0, -Math.sin(t * 7)) * 0.04 * w;
        aL.rotation.z = 0.25 + (w ? Math.abs(Math.sin(t * 7)) * 0.3 : Math.sin(t * 2) * 0.05);
        aR.rotation.z = -aL.rotation.z;
      }
      // 말풍선: 가까이 가면
      const show = dP < 2.6 && dP > 0.9;   // 너무 가까우면 화면을 가리므로 숨김
      r.bubble.visible = show;
      if (show) {
        r.root.getWorldPosition(P);
        const top = r.seated ? 1.55 : r.kind === 'penguin' ? 1.35 : 1.6;
        r.bubble.position.set(P.x, top * (r.root.scale.y || 1) + 0.05 + Math.sin(t * 2) * 0.02, P.z);
      }
    }
  }
}
function walkCycle(r, k, t) {
  r.legs[0].rotation.x = Math.sin(t * 6) * 0.5 * k;
  r.legs[1].rotation.x = -Math.sin(t * 6) * 0.5 * k;
  r.arms[0].rotation.x = -Math.sin(t * 6) * 0.4 * k;
  r.arms[1].rotation.x = Math.sin(t * 6) * 0.4 * k;
}
function wrapA(a) { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; }
