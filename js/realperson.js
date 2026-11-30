/* ────────────────────────────────────────────────────────────
   실사 사람 캐릭터 — Higgsfield(Meshy)로 만든 리깅 + 걷기 애니메이션 GLB
   assets/people/yuna.glb · min.glb 를 한 번 불러와 복제해서
   내 캐릭터와 거리를 걷는 행인이 같이 씁니다. 불러오지 못하면 블록 캐릭터(person.js)를 그대로 씁니다.
   ──────────────────────────────────────────────────────────── */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// 0 YUNA (여자 · 165cm) · 1 MIN (남자 · 178cm) — 사용자가 준 캐릭터 시트로 만든 모델
const FILES = ['./assets/people/yuna.glb', './assets/people/min.glb'];
const HEIGHTS = [1.65, 1.78];
const SRC = [];          // { scene, clip }
let loading = null;

export function loadRealPeople() {
  if (loading) return loading;
  const loader = new GLTFLoader();
  loading = Promise.all(FILES.map((url, i) => new Promise((resolve) => {
    loader.load(url, (g) => {
      const scene = g.scene;
      // 키를 맞추고 발바닥을 땅(y=0)에
      scene.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(scene);
      const h = box.max.y - box.min.y || 1;
      const s = HEIGHTS[i] / h;
      scene.scale.setScalar(s);
      scene.position.y = -box.min.y * s;
      scene.traverse((o) => {
        if (!o.isMesh) return;
        o.castShadow = true;
        o.frustumCulled = false;   // 스킨 메시는 움직이면 경계 상자가 틀려서
        if (o.material) { o.material.roughness = Math.max(0.55, o.material.roughness ?? 0.8); o.material.metalness = 0; }
      });
      const clip = g.animations[0] || null;
      // 제자리 걷기로: 골반(Hips) 위치의 앞뒤 · 좌우 이동은 첫 프레임 값으로 고정 (위아래 흔들림만 남김)
      for (const t of clip?.tracks || []) {
        if (!/hips\.position$/i.test(t.name)) continue;
        const v = t.values;
        for (let k = 3; k < v.length; k += 3) { v[k] = v[0]; v[k + 2] = v[2]; }
      }
      SRC[i] = { scene, clip };
      resolve(true);
    }, undefined, () => { console.warn(`실사 캐릭터를 불러오지 못했어요: ${url}`); resolve(false); });
  }))).then((r) => r.some(Boolean));
  return loading;
}
export const realReady = () => SRC.some(Boolean);

// 스킨 메시까지 뼈대째 복제 (three.js SkeletonUtils.clone 과 같은 방식)
function cloneSkinned(source) {
  const clone = source.clone(true);
  const srcMap = new Map(), dstMap = new Map();
  const walk = (a, b, f) => { f(a, b); for (let i = 0; i < a.children.length; i++) walk(a.children[i], b.children[i], f); };
  walk(source, clone, (a, b) => { srcMap.set(b, a); dstMap.set(a, b); });
  clone.traverse((node) => {
    if (!node.isSkinnedMesh) return;
    const src = srcMap.get(node);
    node.skeleton = src.skeleton.clone();
    node.bindMatrix.copy(src.bindMatrix);
    node.skeleton.bones = src.skeleton.bones.map((b) => dstMap.get(b));
    node.bind(node.skeleton, node.bindMatrix);
  });
  return clone;
}

const SHADOW_GEO = new THREE.CircleGeometry(0.42, 18);

// kind: 0 여자 · 1 남자 · tint: 옷 색을 살짝 바꿔 행인끼리 덜 똑같아 보이게
export function makeRealPerson(kind = 0, tint = null) {
  const src = SRC[kind] || SRC.find(Boolean);
  if (!src) return null;
  const root = new THREE.Group();
  const body = cloneSkinned(src.scene);
  if (tint) {
    body.traverse((o) => {
      if (!o.isMesh) return;
      o.material = o.material.clone();
      o.material.color.multiply(new THREE.Color(tint));
    });
  }
  root.add(body);
  const mixer = new THREE.AnimationMixer(body);
  const action = src.clip ? mixer.clipAction(src.clip) : null;
  if (action) { action.play(); action.time = Math.random() * src.clip.duration; }
  const sh = new THREE.Mesh(SHADOW_GEO, new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.22, depthWrite: false }));
  sh.rotation.x = -Math.PI / 2;
  sh.position.y = 0.02;
  sh.renderOrder = 4;
  root.add(sh);
  // 블록 캐릭터와 같은 userData 모양 (walker · city 가 그대로 씀)
  root.userData = { real: true, mixer, action, clipLen: src.clip?.duration || 1, body, head: new THREE.Object3D(), shadow: sh, ph: Math.random() * 6, legs: [], arms: [] };
  return root;
}

// amt: 0(서 있음)~1(걷기) · spd: m/s
export function animRealPerson(p, amt, dt, spd, run = false) {
  const u = p.userData;
  u.ph += dt * (spd * 1.9 + 1);
  if (!u.action) return;
  if (amt < 0.08) {
    // 서 있을 때: 두 발이 모인 첫 프레임에서 멈춤
    u.action.timeScale = 0;
    u.action.time += (0 - u.action.time) * Math.min(1, dt * 10);
  } else {
    // 걷는 속도에 맞춰 재생 (클립은 약 1.3m/s 기준)
    u.action.timeScale = Math.max(0.4, (spd / 1.3) * (run ? 1.45 : 1)) * amt;
  }
  // 빠르게 갈 때(Shift)는 몸을 앞으로 기울여 뛰는 느낌 — 진짜 달리기 동작 파일이 있으면 그것으로 바뀜
  const lean = run && amt > 0.3 ? 0.16 : 0;
  u.body.rotation.x += (lean - u.body.rotation.x) * Math.min(1, dt * 8);
  if (u.runAction) {
    const w = run && amt > 0.3 ? 1 : 0;
    u.runW = (u.runW ?? 0) + (w - (u.runW ?? 0)) * Math.min(1, dt * 6);
    u.runAction.setEffectiveWeight(u.runW);
    u.action.setEffectiveWeight(1 - u.runW);
    u.body.rotation.x = 0;
  }
  u.mixer.update(dt);
}
