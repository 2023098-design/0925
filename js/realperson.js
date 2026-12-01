/* ────────────────────────────────────────────────────────────
   실사 사람 캐릭터 — Higgsfield(Meshy)로 만든 리깅 + 걷기 애니메이션 GLB
   assets/people/yuna.glb · min.glb 를 한 번 불러와 복제해서
   내 캐릭터와 거리를 걷는 행인이 같이 씁니다. 불러오지 못하면 블록 캐릭터(person.js)를 그대로 씁니다.
   ──────────────────────────────────────────────────────────── */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// 0 YUNA (여자 · 165cm) · 1 MIN (남자 · 178cm) — 사용자가 준 캐릭터 시트로 만든 모델
const FILES = ['./assets/people/yuna.glb', './assets/people/min.glb'];
// 달리기 동작 (같은 뼈대로 만든 애니메이션만 JSON 으로 — 메시 없이 가벼움)
const RUN_FILES = ['./assets/people/yuna_run.json', './assets/people/min_run.json'];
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
      if (clip) inPlace(clip);
      const src = { scene, clip, run: null };
      SRC[i] = src;
      if (clip) Object.assign(src, analyse(scene, clip, s));
      // 달리기 동작 (없으면 걷기를 빠르게)
      fetch(RUN_FILES[i]).then((r) => (r.ok ? r.json() : null)).then((j) => {
        if (!j) return;
        const run = THREE.AnimationClip.parse(j);
        inPlace(run);
        src.run = run;
        src.runSpeed = analyse(scene, run, s).speed;
      }).catch(() => {}).finally(() => resolve(true));
    }, undefined, () => { console.warn(`실사 캐릭터를 불러오지 못했어요: ${url}`); resolve(false); });
  }))).then((r) => r.some(Boolean));
  return loading;
}
export const realReady = () => SRC.some(Boolean);

// 제자리 동작으로: 골반(Hips) 위치의 앞뒤 · 좌우 이동은 첫 프레임 값으로 고정 (위아래 흔들림만 남김)
function inPlace(clip) {
  for (const t of clip.tracks) {
    if (!/hips\.position$/i.test(t.name)) continue;
    const v = t.values;
    for (let k = 3; k < v.length; k += 3) { v[k] = v[0]; v[k + 2] = v[2]; }
  }
}

// 동작 분석: ① 발이 땅을 미는 속도(클립 1배속일 때 m/s) → 실제 이동 속도에 맞춰 재생 속도를 정해 발이 미끄러지지 않게
//            ② 두 발이 가장 가까이 모인 순간 → 서 있을 때 그 자세로
function analyse(scene, clip, scale) {
  const mixer = new THREE.AnimationMixer(scene);
  const act = mixer.clipAction(clip);
  act.play();
  let lf = null, rf = null;
  scene.traverse((o) => { if (!o.isBone) return; if (/left.?foot$/i.test(o.name)) lf = o; if (/right.?foot$/i.test(o.name)) rf = o; });
  if (!lf || !rf) { act.stop(); return { speed: 1.3, standT: 0 }; }
  const N = 120, dt = clip.duration / N;
  const a = new THREE.Vector3(), b = new THREE.Vector3();
  let prev = null, travel = 0, best = Infinity, standT = 0;
  for (let i = 0; i <= N; i++) {
    mixer.setTime(i * dt);
    scene.updateMatrixWorld(true);
    lf.getWorldPosition(a); rf.getWorldPosition(b);
    const sep = Math.hypot(a.x - b.x, a.z - b.z);
    if (sep < best) { best = sep; standT = i * dt; }
    // 더 낮은 발이 땅을 디딘 발 — 그 발이 뒤로 밀린 거리 = 몸이 앞으로 간 거리
    const planted = a.y < b.y ? a.clone() : b.clone();
    const which = a.y < b.y;
    if (prev && prev.which === which) travel += Math.abs(planted.z - prev.p.z);
    prev = { p: planted, which };
  }
  act.stop();
  mixer.uncacheRoot(scene);
  scene.updateMatrixWorld(true);
  const speed = travel / clip.duration;
  return { speed: speed > 0.3 && speed < 8 ? speed : 1.3, standT };
}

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
  const runAction = src.run ? mixer.clipAction(src.run) : null;
  if (runAction) { runAction.play(); runAction.setEffectiveWeight(0); }
  const sh = new THREE.Mesh(SHADOW_GEO, new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.22, depthWrite: false }));
  sh.rotation.x = -Math.PI / 2;
  sh.position.y = 0.02;
  sh.renderOrder = 4;
  root.add(sh);
  // 블록 캐릭터와 같은 userData 모양 (walker · city 가 그대로 씀)
  root.userData = { real: true, mixer, action, runAction, src, clipLen: src.clip?.duration || 1, body, head: new THREE.Object3D(), shadow: sh, ph: Math.random() * 6, legs: [], arms: [] };
  return root;
}

// amt: 0(서 있음)~1(걷기) · spd: m/s · run: 달리기(Shift)
export function animRealPerson(p, amt, dt, spd, run = false) {
  const u = p.userData;
  u.ph += dt * (spd * 1.9 + 1);
  if (!u.action) return;
  const src = u.src;
  // 달리기 동작이 늦게 불러와졌으면 지금 붙임
  if (!u.runAction && src.run) { u.runAction = u.mixer.clipAction(src.run); u.runAction.play(); u.runAction.setEffectiveWeight(0); }
  const moving = amt >= 0.08;
  const useRun = run && moving && !!u.runAction;
  u.runW = (u.runW ?? 0) + ((useRun ? 1 : 0) - (u.runW ?? 0)) * Math.min(1, dt * 7);
  if (!moving) {
    // 서 있을 때: 두 발이 모인 순간의 자세로 부드럽게
    u.action.timeScale = 0;
    u.action.time += (src.standT - u.action.time) * Math.min(1, dt * 6);
    if (u.runAction) u.runAction.timeScale = 0;
  } else {
    // 발이 미끄러지지 않게: 이동 속도 ÷ 동작이 가진 속도
    const k = (spd / (src.speed || 1.3)) * amt;
    u.action.timeScale = Math.min(1.9, Math.max(0.5, k));
    if (u.runAction) u.runAction.timeScale = Math.min(2.9, Math.max(0.6, spd / (src.runSpeed || 3.5)));   // 빨리 달려도 발이 미끄러지지 않게
  }
  u.action.setEffectiveWeight(1 - u.runW);
  u.runAction?.setEffectiveWeight(u.runW);
  // 달리기 동작이 없을 때만 몸을 기울여 흉내
  const lean = run && moving && !u.runAction ? 0.16 : 0;
  u.body.rotation.x += (lean - u.body.rotation.x) * Math.min(1, dt * 8);
  u.mixer.update(dt);
}

/* ── 앉은 자세 ───────────────────────────────────────
   걷기 동작의 '서 있는 자세' 위에 뼈를 직접 돌려 의자에 앉힘 (매 프레임, 믹서 다음에)
   · 엉덩이를 의자 높이로 내리고 · 허벅지는 앞으로 · 종아리는 아래로 · 손은 테이블 위로
   뼈 축 방향을 몰라도 되도록, 뼈 → 자식 뼈 방향을 원하는 세계 방향으로 맞추는 방식 */
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _dq = new THREE.Quaternion();
function aim(bone, child, target) {
  if (!bone || !child) return;
  bone.updateWorldMatrix(true, false);
  child.updateWorldMatrix(false, false);
  bone.getWorldPosition(_a); child.getWorldPosition(_b);
  const cur = _b.sub(_a).normalize();
  _dq.setFromUnitVectors(cur, target);
  bone.getWorldQuaternion(_q1);
  bone.parent.getWorldQuaternion(_q2);
  bone.quaternion.copy(_q2.invert().multiply(_dq.multiply(_q1)));
  bone.updateMatrixWorld(true);
}
// t: 시간(초) — 공부하는 손놀림 · 고개 끄덕임
export function sitRealPerson(p, floorY, seatH = 0.47, t = 0) {
  const u = p.userData;
  if (!u.real) { p.position.y = floorY - 0.42; return; }
  if (!u.bones) {
    const b = {};
    for (const n of ['Hips', 'Spine', 'Spine02', 'neck', 'Head', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'LeftToeBase', 'RightUpLeg', 'RightLeg', 'RightFoot', 'RightToeBase', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightArm', 'RightForeArm', 'RightHand']) b[n] = u.body.getObjectByName(n);
    u.bones = b;
  }
  const B = u.bones;
  if (!B.Hips) return;
  p.updateMatrixWorld(true);
  // 엉덩이 높이를 의자 위로
  B.Hips.getWorldPosition(_a);
  p.position.y += floorY + seatH + 0.1 - _a.y;
  p.updateMatrixWorld(true);
  const yaw = p.rotation.y;
  const f = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
  const side = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));   // 캐릭터의 왼쪽
  const down = new THREE.Vector3(0, -1, 0);
  for (const [s, up, lo, ft, toe] of [[1, B.LeftUpLeg, B.LeftLeg, B.LeftFoot, B.LeftToeBase], [-1, B.RightUpLeg, B.RightLeg, B.RightFoot, B.RightToeBase]]) {
    aim(up, lo, f.clone().multiplyScalar(1).addScaledVector(down, 0.1).addScaledVector(side, s * 0.08).normalize());
    aim(lo, ft, down.clone().addScaledVector(f, 0.12).normalize());
    aim(ft, toe, f.clone().addScaledVector(down, 0.15).normalize());
  }
  // 공부 자세: 상체 살짝 앞으로 · 고개는 책 쪽으로 (가끔 끄덕)
  const up = new THREE.Vector3(0, 1, 0);
  aim(B.Spine02, B.neck, up.clone().addScaledVector(f, 0.22).normalize());
  const nod = Math.sin(t * 0.9) * 0.05 + (Math.sin(t * 0.23) > 0.92 ? 0.12 : 0);
  aim(B.neck, B.Head, up.clone().addScaledVector(f, 0.75 + nod).normalize());
  // 팔: 왼손은 책을 짚고, 오른손은 공책에 필기 (작게 왔다 갔다)
  const w1 = Math.sin(t * 7.5) * 0.08, w2 = Math.sin(t * 3.1) * 0.06;
  for (const [s, arm, fore, hand] of [[1, B.LeftArm, B.LeftForeArm, B.LeftHand], [-1, B.RightArm, B.RightForeArm, B.RightHand]]) {
    const writing = s < 0;
    aim(arm, fore, down.clone().multiplyScalar(0.8).addScaledVector(f, 0.5).addScaledVector(side, s * 0.12).normalize());
    aim(fore, hand, f.clone().addScaledVector(down, 0.18).addScaledVector(side, -s * 0.28 + (writing ? w1 : 0)).addScaledVector(f, writing ? w2 : 0).normalize());
  }
}
