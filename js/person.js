/* ────────────────────────────────────────────────────────────
   블록 캐릭터 — 「성신여대 픽셀 거리」 스타일 (몸통 · 머리 · 앞머리 · 팔다리 · 가방)
   내 캐릭터와 거리를 걷는 행인이 같이 씁니다.
   ──────────────────────────────────────────────────────────── */
import * as THREE from 'three';
import { realReady, makeRealPerson, animRealPerson } from './realperson.js';

export const OUTFITS = [
  { n: 'YUNA', real: 0, top: '#f3f1ea', bottom: '#4b6fa6', hair: '#2a1f1a', bag: '#2f3a4a', skin: '#f0c8a4' },
  { n: 'MIN', real: 1, top: '#2d2f36', bottom: '#9ab6d8', hair: '#3a2a20', bag: '#c9a36a', skin: '#f0c8a4' },
  { n: 'YUNA · 밝은 색', real: 0, tint: '#fff4e6', top: '#d65a57', bottom: '#34363c', hair: '#1c1a19', bag: '#f2c230', skin: '#e9bd97' },
  { n: 'MIN · 밝은 색', real: 1, tint: '#d9dde3', top: '#9fbf8f', bottom: '#e6dfcf', hair: '#5a3a26', bag: '#8a5a34', skin: '#f3d0ae' },
];

const TOPS = ['#f3f1ea', '#2d2f36', '#c94f4f', '#6f8fb5', '#e7c879', '#8aa77b', '#b79ac4', '#e8e2d4', '#23252b'];
const BOTS = ['#34363c', '#4b6fa6', '#9ab6d8', '#e6dfcf', '#23252b', '#8a6e55'];
const HAIR = ['#1c1a19', '#3a2a20', '#5a3a26', '#7a5236'];
const SKIN = ['#f0c8a4', '#e9bd97', '#f3d0ae'];
const BAGS = ['#2f3a4a', '#c9a36a', '#8a5a34', '#e0523f'];
const pk = (a) => a[(Math.random() * a.length) | 0];

const TINTS = [null, null, '#f2e9dc', '#dfe6ee', '#e9dfe6', '#e3ead8', '#d8d2cc'];
export function randomOutfit() {
  return { real: Math.random() < 0.55 ? 0 : 1, tint: pk(TINTS), top: pk(TOPS), bottom: pk(BOTS), hair: pk(HAIR), skin: pk(SKIN), bag: Math.random() < 0.5 ? pk(BAGS) : null };
}

const MATS = new Map();
function mat(c) {
  if (!MATS.has(c)) MATS.set(c, new THREE.MeshStandardMaterial({ color: c, roughness: 0.78 }));
  return MATS.get(c);
}
const FACES = new Map();
function faceMat(skin) {
  if (FACES.has(skin)) return FACES.get(skin);
  const cv = document.createElement('canvas');
  cv.width = cv.height = 8;
  const g = cv.getContext('2d');
  g.fillStyle = skin; g.fillRect(0, 0, 8, 8);
  g.fillStyle = '#1d1a18'; g.fillRect(2, 3, 1, 2); g.fillRect(5, 3, 1, 2);
  g.fillStyle = '#e89a8e'; g.fillRect(1, 5, 1, 1); g.fillRect(6, 5, 1, 1);
  g.fillStyle = '#8a4b3f'; g.fillRect(3, 6, 2, 1);
  const t = new THREE.CanvasTexture(cv);
  t.magFilter = t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.8 });
  FACES.set(skin, m);
  return m;
}
const BOX = new THREE.BoxGeometry(1, 1, 1);

function part(parent, sx, sy, sz, material, x, y, z) {
  const m = new THREE.Mesh(BOX, material);
  m.scale.set(sx, sy, sz);
  m.position.set(x, y, z);
  m.castShadow = true;
  parent.add(m);
  return m;
}

// 크기: 약 1.7m (원본 2m 블록 캐릭터를 0.85배)
// 실사 캐릭터(assets/people/*.glb)를 불러왔으면 그것을, 아니면 블록 캐릭터를 만듭니다
export function makePerson(o) {
  if (realReady()) { const rp = makeRealPerson(o.real ?? 0, o.tint || null); if (rp) return rp; }
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.scale.setScalar(0.85);
  root.add(body);
  const legs = [], arms = [];
  part(body, 0.52, 0.6, 0.3, mat(o.top), 0, 1.08, 0);
  const sk = mat(o.skin);
  // 머리: 앞면(+Z)에 얼굴
  const head = new THREE.Mesh(BOX, [sk, sk, sk, sk, faceMat(o.skin), sk]);
  head.scale.set(0.46, 0.46, 0.46);
  head.position.set(0, 1.62, 0);
  head.castShadow = true;
  body.add(head);
  part(body, 0.5, 0.14, 0.5, mat(o.hair), 0, 1.9, -0.01);
  part(body, 0.5, 0.5, 0.12, mat(o.hair), 0, 1.62, -0.2);
  for (const sd of [-1, 1]) part(body, 0.06, 0.3, 0.46, mat(o.hair), 0.235 * sd, 1.72, -0.01);
  for (const sd of [-1, 1]) {
    const hip = new THREE.Group();
    hip.position.set(0.13 * sd, 0.78, 0);
    body.add(hip);
    part(hip, 0.2, 0.72, 0.22, mat(o.bottom), 0, -0.36, 0);
    part(hip, 0.22, 0.12, 0.3, mat('#f2f2ee'), 0, -0.72, 0.04);
    legs.push(hip);
    const sh = new THREE.Group();
    sh.position.set(0.34 * sd, 1.34, 0);
    body.add(sh);
    part(sh, 0.15, 0.56, 0.16, mat(o.top), 0, -0.28, 0);
    part(sh, 0.13, 0.13, 0.13, mat(o.skin), 0, -0.6, 0);
    arms.push(sh);
  }
  if (o.bag) part(body, 0.4, 0.44, 0.18, mat(o.bag), 0, 1.1, -0.25);
  // 발밑 그림자
  const sh = new THREE.Mesh(new THREE.CircleGeometry(0.42, 18), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.22, depthWrite: false }));
  sh.rotation.x = -Math.PI / 2;
  sh.position.y = 0.02;
  sh.renderOrder = 4;
  root.add(sh);
  root.userData = { legs, arms, body, head, ph: Math.random() * 6, shadow: sh };
  return root;
}

// amt: 0(서 있음)~1(걷기), spd: m/s, run: 달리기
export function animPerson(p, amt, dt, spd, run = false) {
  const u = p.userData;
  if (u.real) { animRealPerson(p, amt, dt, spd, run); return; }
  u.ph += dt * (spd * 1.9 + 1);
  const s = Math.sin(u.ph) * (run ? 1.05 : 0.7) * amt;
  u.legs[0].rotation.x = s;
  u.legs[1].rotation.x = -s;
  u.arms[0].rotation.x = -s * 0.9;
  u.arms[1].rotation.x = s * 0.9;
  u.body.position.y = Math.abs(Math.cos(u.ph)) * (run ? 0.1 : 0.05) * amt;
  u.body.rotation.x += ((run && amt > 0.1 ? 0.18 : 0) - u.body.rotation.x) * Math.min(1, dt * 8);
  // 서 있을 때 숨쉬기
  if (amt < 0.1) u.body.position.y = Math.sin(u.ph * 0.6) * 0.008;
}

export function disposePerson(p) {
  p.traverse((o) => { if (o.isMesh && o.material?.isMeshBasicMaterial) o.material.dispose(); });
}
