/* ────────────────────────────────────────────────────────────
   3D 지도 — Blender에서 만든 assets/map/sungshin_map.glb 를 three.js 로 띄웁니다.
   · 오브젝트 이름(Buildings, Road_Major, Sidewalks, Pin_3, Anchor_3, Spot_3 …)으로 역할을 나눠
     지도 디자인 필터(js/filters.js)마다 재질 · 조명 · 후처리를 부드럽게 바꿉니다.
   · ‘리얼 스트리트’ 필터: 실제 태양 위치 하늘(js/sky.js) + 건물 외벽 · 창문 · 보도블록 · 아스팔트 셰이더
     + 가로등 · 간판 · 차 · 행인(js/city.js). 밤에는 창문과 간판에 불이 들어옵니다.
   · 키보드 / 마우스 / 손 제스처 / TouchDesigner 가 같은 카메라 함수를 씁니다.
   ──────────────────────────────────────────────────────────── */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { FILTERS } from './filters.js';
import { SkySystem, TIME_PRESETS } from './sky.js';
import { City } from './city.js';

const MAP_URL = './assets/map/sungshin_map.glb';
const RADIUS = 560;
// 처음 시점: 성신여대 정문 · 수정캠퍼스 쪽 (남쪽에서 북쪽을 바라봄)
const HOME = { target: new THREE.Vector3(215, 0, -15), dist: 430, phi: 0.98, theta: 0.3 };
const CAT_COLOR = { '스터디카페': '#7b61ff', '카페': '#ff6f91', '디저트카페': '#ffb347' };
const CAT_EMOJI = { '스터디카페': '📚', '카페': '☕', '디저트카페': '🍧' };

const ROLE_BY_NAME = [
  [/^Ground$/, 'ground'], [/^Base$/, 'base'], [/^Rim$/, 'rim'], [/^Campus$/, 'campus'], [/^Green$/, 'green'],
  [/^RiverBank$/, 'bank'], [/^Water$/, 'water'], [/^Road_Major$/, 'roadMajor'], [/^Road_Minor$/, 'roadMinor'],
  [/^Road_Path$/, 'path'], [/^Road_Marks$/, 'marks'], [/^Crosswalks$/, 'cross'], [/^Sidewalks$/, 'side'], [/^Curbs$/, 'curb'],
  [/^Buildings_Warm$/, 'bldWarm'], [/^Buildings_Fill$/, 'bldFill'], [/^Buildings_Tall$/, 'bldTall'],
  [/^Buildings_Campus$/, 'bldCampus'], [/^Buildings$/, 'bld'], [/^Roof_Details$/, 'roofx'], [/^Spot_\d+$/, 'spot'],
  [/^Trees$/, 'tree'], [/^Trunks$/, 'trunk'], [/^Pin_\d+$/, 'pin'], [/^Station_Entrances$/, 'station'],
];
const BUILDING_ROLES = new Set(['bld', 'bldWarm', 'bldFill', 'bldTall', 'bldCampus', 'spot']);
const RECEIVERS = new Set(['ground', 'campus', 'green', 'bank', 'water', 'roadMajor', 'roadMinor', 'path', 'side', 'curb', 'cross', 'marks', 'roofx']);
// 역할 → 표면 셰이더 종류 (1 건물 · 2 아스팔트 · 3 보도블록 · 4 잔디 · 5 광장 블록 · 6 도색/설비 · 7 물 · 0 바닥)
const SURF = {
  ground: 0, campus: 5, bld: 1, bldWarm: 1, bldFill: 1, bldTall: 1, bldCampus: 1, spot: 1,
  roadMajor: 2, roadMinor: 2, side: 3, green: 4, bank: 4, path: 5, curb: 6, cross: 6, marks: 6, roofx: 6, water: 7,
};
const VCOL = new Set(['marks', 'roofx']);
// 사진 텍스처 (assets/tex/) — A 아스팔트 · P 보도블록 · B 벽돌 · S 회벽 · G 잔디 · R 옥상
const TEX_KEYS = ['A', 'P', 'B', 'S', 'G', 'R'];
const TEX_FILES = { A: 'asphalt', P: 'pavers', B: 'brick', S: 'stucco', G: 'grass', R: 'roof' };

// 실제 높이에 맞추기: 지도 데이터(OSM)에 층수가 없어 낮게 만들어진 캠퍼스 건물을 사진처럼 높게
//   성신관 10층(약 31m). 수정관은 지도에서 한 덩어리로 이어져 있어 높이면 지붕이 비스듬해져서 색만 분홍으로
const CAMPUS_TALL = [
  { x0: 224, x1: 308, z0: -66, z1: -31, h: 31 },   // 성신관
];
function raiseCampus(mesh) {
  mesh.updateWorldMatrix(true, false);
  const g = mesh.geometry, pos = g.attributes.position, col = g.getAttribute('color');
  const m = mesh.matrixWorld, inv = m.clone().invert();
  const v = new THREE.Vector3();
  // 상자마다 지금 지붕 높이를 찾아 비율로 늘림 (바닥은 그대로)
  for (const b of CAMPUS_TALL) {
    let top = 0;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(m);
      if (v.x > b.x0 && v.x < b.x1 && v.z > b.z0 && v.z < b.z1) top = Math.max(top, v.y);
    }
    if (top < 4 || top >= b.h) continue;
    const k = b.h / top;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(m);
      if (v.x > b.x0 && v.x < b.x1 && v.z > b.z0 && v.z < b.z1) {
        if (col) col.setY(i, 1);   // 층수 = 10층 (창문이 꼭대기까지)
        if (v.y <= 0.5) continue;
        v.y *= k;
        v.applyMatrix4(inv);
        pos.setXYZ(i, v.x, v.y, v.z);
      }
    }
  }
  pos.needsUpdate = true;
  if (col) col.needsUpdate = true;
  g.computeBoundingBox();
  g.computeBoundingSphere();
}

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// 필터 후처리 — 비네팅 · 필름 그레인 · 종이 질감 · 청사진 격자 · 색조
const GradeShader = {
  uniforms: {
    tDiffuse: { value: null }, uTime: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) },
    uGrain: { value: 0.03 }, uVignette: { value: 0.2 }, uTint: { value: new THREE.Vector3(1, 1, 1) },
    uPaper: { value: 0 }, uGrid: { value: 0 },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uTime, uGrain, uVignette, uPaper, uGrid; uniform vec2 uRes; uniform vec3 uTint;
    varying vec2 vUv;
    float rand(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
    float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
      return mix(mix(rand(i),rand(i+vec2(1,0)),f.x), mix(rand(i+vec2(0,1)),rand(i+vec2(1,1)),f.x), f.y); }
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      vec2 px = vUv * uRes;
      if (uPaper > 0.001) {
        float l = dot(c.rgb, vec3(.299,.587,.114));
        vec3 p = mix(c.rgb, vec3(l) * vec3(1.02, 1.0, .95), .45);
        float fib = noise(px / 2.5) * .6 + noise(px / 18.0) * .4;
        p *= 1.0 - .07 * fib;
        c.rgb = mix(c.rgb, p, uPaper);
      }
      if (uGrid > 0.001) {
        vec2 g = abs(fract(px / 48.0) - .5);
        float line = 1.0 - smoothstep(0.0, 0.012, min(g.x, g.y) - .488);
        vec2 g2 = abs(fract(px / 12.0) - .5);
        float fine = 1.0 - smoothstep(0.0, 0.04, min(g2.x, g2.y) - .46);
        c.rgb += uGrid * (line * .06 + fine * .018);
      }
      c.rgb *= uTint;
      float d = distance(vUv, vec2(.5));
      c.rgb *= 1.0 - uVignette * smoothstep(.25, .9, d);
      c.rgb += (rand(px + fract(uTime) * 91.7) - .5) * uGrain;
      gl_FragColor = c;
    }`,
};

// 표면 셰이더 (MeshStandardMaterial 에 주입)
const SURF_COMMON = `
  uniform float uThermal, uClay, uTime, uFlat, uWin, uNight, uEnv; uniform vec3 uLitCol; uniform vec4 uSpots[12];
  varying vec3 vWPos; varying vec3 vWN; varying vec4 vBid; varying vec2 vUv0;
  // 사진 텍스처 (Higgsfield 로 만든 아스팔트 · 보도블록 · 벽돌 · 외벽 · 잔디 · 옥상) — uTexOn 0 이면 절차적 무늬만
  uniform sampler2D uTexA, uTexP, uTexB, uTexS, uTexG, uTexR; uniform float uTexOn;
  uniform vec3 uMeanA, uMeanP, uMeanS, uMeanG, uMeanR;
  vec3 tx(sampler2D t, vec2 uv){ vec3 c = texture2D(t, uv).rgb; return c * c; }
  float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
  float fbm(vec2 p){ return vn(p) * .5 + vn(p * 2.07 + 3.1) * .3 + vn(p * 4.3 + 7.7) * .2; }
  vec3 lin(vec3 c){ return c * c; }
  float band(float x, float a, float b, float w){ return smoothstep(a - w, a + w, x) - smoothstep(b - w, b + w, x); }
  vec3 heatRamp(float t){
    t = clamp(t, 0., 1.);
    vec3 a = vec3(.06,.03,.25), b = vec3(.45,.05,.62), c = vec3(.95,.2,.3), d = vec3(1.,.62,.08), e = vec3(1.,.97,.75);
    if (t < .25) return mix(a, b, t / .25);
    if (t < .5) return mix(b, c, (t - .25) / .25);
    if (t < .75) return mix(c, d, (t - .5) / .25);
    return mix(d, e, (t - .75) / .25);
  }
  vec3 clayPal(float h){
    h = fract(h * 7.31);
    if (h < .16) return vec3(1.,.55,.6);
    if (h < .32) return vec3(.55,.75,1.);
    if (h < .48) return vec3(1.,.82,.45);
    if (h < .64) return vec3(.6,.9,.7);
    if (h < .8) return vec3(.78,.66,1.);
    return vec3(1.,1.,.98);
  }`;

const SURF_MAIN = `
  vec3 glow = vec3(0.);
  float gloss = 0.;
  float camD = length(vWPos - cameraPosition);
  float det = 1. - smoothstep(90., 560., camD);
  vec3 realC = diffuse;
  vec3 flatC = diffuse;
#if SURF == 1
  {
    vec3 wn = normalize(vWN);
    float roof = smoothstep(.6, .8, wn.y);
    float r = floor(vBid.x * 997. + .5) / 997., floors = max(1., floor(vBid.y * 10. + .5)), kind = vBid.z, shop = vBid.w;
    float y = vWPos.y;
    float pr = fract(r * 13.7);
    vec3 fac = pr < .2 ? vec3(.63,.38,.3) : pr < .34 ? vec3(.72,.48,.36) : pr < .55 ? vec3(.87,.85,.8) : pr < .7 ? vec3(.81,.75,.65) : pr < .85 ? vec3(.67,.67,.65) : vec3(.5,.36,.3);
    // 성신여대 캠퍼스 건물: 사진처럼 흰 · 밝은 회색 콘크리트, 수정관 A·B·C 동(오른쪽 세 탑)은 분홍빛 석재
    vec2 wp = vWPos.xz;
    float sujeong = step(312., wp.x) * step(wp.x, 368.) * step(-52., wp.y) * step(wp.y, 50.);
    float sungshin = step(220., wp.x) * step(wp.x, 312.) * step(-70., wp.y) * step(wp.y, -28.);
    if (kind > .5) fac = mix(mix(vec3(.86, .86, .84), vec3(.78, .79, .8), step(.5, fract(r * 5.1))), vec3(.82, .68, .63), sujeong);
    fac = lin(fac);
    float u = vUv0.x;
    {
      float isBrick = (step(pr, .34) + step(.85, pr)) * step(kind, .5);
      vec2 wuv = mix(vec2(u, y), vWPos.xz, step(.5, abs(wn.y)));   // 윗면 · 아랫면은 위에서 본 좌표로 (늘어난 줄무늬 방지)
      vec3 brick = tx(uTexB, wuv / 1.65) * mix(.85, 1.1, fract(r * 3.7));
      vec3 stucco = fac * tx(uTexS, wuv / 3.2) / max(uMeanS * uMeanS, vec3(.05));
      fac = mix(fac, isBrick > .5 ? brick : stucco, uTexOn);
    }
    fac *= .9 + .14 * vn(vec2(u, y) * .8) * det + .08 * vn(vec2(u * .12, y * .09) + r * 40.);
    float fy = y / 3.2, flr = floor(fy), ffy = fract(fy), fwY = fwidth(fy);
    float bay = 2.5 + fract(r * 7.1) * 1.7;
    float bu = u / bay, fwU = fwidth(bu);
    float ww = .4 + fract(r * 3.3) * .32;
    float curtain = sungshin * step(.5, kind) * step(14., y);   // 성신관 위층 유리 커튼월
    ww = mix(ww, .86, curtain);
    if (kind > .5) ww = mix(ww, .5, 1. - curtain);
    float wx = smoothstep(ww * .5 + fwU, ww * .5 - fwU, abs(fract(bu) - .5));
    float wy = band(ffy, .3, .82, fwY);
    float blur = smoothstep(.12, .45, max(fwU, fwY));
    float win = mix(wx * wy, ww * .52, blur);
    float wall = 1. - roof;
    float upper = wall * step(3.2, y) * (floors > 9.5 ? 1. : step(y, floors * 3.2 + .05));
    float gf = wall * step(y, 3.2);
    float pilo = gf * (1. - shop) * step(fract(r * 9.7), .45);
    float wm = win * (upper + gf * (1. - shop) * (1. - pilo) * step(.8, y));
    vec2 cell = vec2(floor(bu), flr) + r * 173.;
    float hc = h21(cell);
    float lit = step(hc, .44);
    vec3 litC = mix(uLitCol, uLitCol * vec3(.8, .95, 1.35), step(.72, h21(cell + 7.)));
    vec3 glass = lin(vec3(.15, .19, .24)) * (.75 + .5 * h21(cell + 3.));
    glass = mix(glass, lin(vec3(.38, .5, .52)) * (.85 + .3 * h21(cell + 3.)), curtain);
    glass = mix(glass, lin(vec3(.66, .63, .57)), step(.8, h21(cell + 11.)) * .55);
    // 창틀 (밝은 알루미늄) · 창턱 · 유리에 비친 하늘 그라데이션 — 사진 같은 창문
    float wxo = smoothstep((ww + .14) * .5 + fwU, (ww + .14) * .5 - fwU, abs(fract(bu) - .5));
    float wyo = band(ffy, .26, .86, fwY);
    float frameM = clamp(wxo * wyo - wx * wy, 0., 1.) * (1. - blur) * (upper + gf * (1. - shop) * (1. - pilo) * step(.8, y));
    float sill = wxo * band(ffy, .24, .28, fwY) * (1. - blur) * upper;
    glass *= mix(1.25, .75, smoothstep(.3, .82, ffy));
    glass += lin(vec3(.55, .62, .7)) * .18 * smoothstep(.55, .82, ffy) * step(.5, h21(cell + 17.));
    vec3 c = mix(fac, glass, wm * uWin);
    c = mix(c, lin(vec3(.78, .79, .8)), frameM * uWin * uTexOn);
    c = mix(c, lin(vec3(.72, .71, .69)), sill * uWin * uTexOn);
    gloss = wm * uWin;
    glow += litC * wm * uWin * lit * uNight * (.55 + .45 * h21(cell + 5.));
    // 1층 상가 유리 · 필로티 주차장
    float store = gf * shop * band(y, .2, 2.7, .03) * smoothstep(.495, .46, abs(fract(u / 3.1) - .5));
    c = mix(c, lin(vec3(.32, .28, .24)) * (.8 + .4 * h21(vec2(floor(u / 3.1), r * 31.))), store);
    glow += lin(vec3(1., .86, .64)) * store * (.05 + uNight * 1.05);
    gloss = max(gloss, store);
    float band2 = gf * shop * band(y, 2.7, 3.2, .02);
    c = mix(c, lin(vec3(.2, .21, .23)), band2);
    c = mix(c, c * .2, pilo * step(y, 2.6));
    c *= 1. - .16 * band(ffy, 0., .045, fwY) * wall * (1. - blur);
    c *= mix(.55, 1., smoothstep(0., 2.2, y));
    float rp = fract(r * 5.3);
    vec3 roofC = rp < .5 ? vec3(.37, .56, .45) : rp < .85 ? vec3(.63, .63, .61) : vec3(.56, .39, .31);
    roofC = lin(roofC) * (.8 + .3 * fbm(vWPos.xz * .35));
    roofC = mix(roofC, rp < .5 ? tx(uTexR, vWPos.xz / 6.) : roofC * tx(uTexS, vWPos.xz / 5.) / max(uMeanS * uMeanS, vec3(.05)), uTexOn);
    c = mix(c, roofC, roof);
    realC = c * diffuse;
    flatC = mix(diffuse, diffuse * vec3(.6, .66, .78), wm * uWin * .75);
  }
#elif SURF == 2
  {
    float n = fbm(vWPos.xz * .55);
    float pat = smoothstep(.6, .66, vn(vWPos.xz * .045 + 3.));
    realC = diffuse * (.84 + (.3 * n + .12 * (vn(vWPos.xz * 7.) - .5)) * det) * (1. - .14 * pat);
    vec3 asph = diffuse * tx(uTexA, vWPos.xz / 4.5) / max(uMeanA * uMeanA, vec3(.02)) * (.92 + .16 * n);
    realC = mix(realC, asph * (1. - .1 * pat), uTexOn);
    gloss = .15 * uNight;
  }
#elif SURF == 3
  {
    float vv = 1. - vUv0.y;
    vec2 t = vec2(vUv0.x / .45, vv * 3. / .3);
    t.x += step(1., mod(floor(t.y), 2.)) * .5;
    vec2 ti = floor(t), tf = fract(t);
    float h = h21(ti);
    vec3 pv = diffuse * (.84 + .24 * h);
    pv = mix(pv, diffuse * vec3(1.08, .78, .72), step(.87, h));
    float fwT = max(fwidth(t.x), fwidth(t.y));
    float e = min(min(tf.x, 1. - tf.x), min(tf.y, 1. - tf.y));
    pv *= 1. - .32 * (1. - smoothstep(.03, .03 + fwT * 1.5, e)) * (1. - smoothstep(.3, .8, fwT));
    pv = mix(pv, diffuse * tx(uTexP, vec2(vUv0.x, vv * 3.) / 1.8) / max(uMeanP * uMeanP, vec3(.05)), uTexOn);
    pv = mix(pv, lin(vec3(.94, .76, .14)), band(vv, .62, .72, .004) * .95);
    pv = mix(pv, diffuse * .88, step(vv, 0.) + step(1., vv));
    realC = pv;
  }
#elif SURF == 4
  {
    float n = fbm(vWPos.xz * .22);
    realC = diffuse * (.72 + .5 * n) * mix(vec3(1.), vec3(1.12, 1.05, .78), vn(vWPos.xz * .04));
    realC = mix(realC, diffuse * tx(uTexG, vWPos.xz / 2.5) / max(uMeanG * uMeanG, vec3(.03)) * (.85 + .3 * n), uTexOn);
  }
#elif SURF == 5
  {
    vec2 t = vWPos.xz / .6;
    t.x += step(1., mod(floor(t.y), 2.)) * .5;
    vec2 tf = fract(t);
    float fwT = max(fwidth(t.x), fwidth(t.y));
    float e = min(min(tf.x, 1. - tf.x), min(tf.y, 1. - tf.y));
    vec3 pv = diffuse * (.86 + .2 * h21(floor(t)) * det + .1 * vn(vWPos.xz * .1));
    pv *= 1. - .25 * (1. - smoothstep(.03, .03 + fwT * 1.5, e)) * (1. - smoothstep(.3, .8, fwT));
    realC = mix(pv, diffuse * tx(uTexP, vWPos.xz / 1.8) / max(uMeanP * uMeanP, vec3(.05)), uTexOn * .85);
  }
#elif SURF == 6
  realC = diffuse * (.86 + .18 * vn(vWPos.xz * 2.3) * det);
#elif SURF == 7
  realC = diffuse * (.82 + .25 * vn(vWPos.xz * .25 + vec2(uTime * .15, uTime * .05)));
  gloss = .6;
#else
  realC = diffuse * (.8 + .32 * fbm(vWPos.xz * .3) * (.4 + .6 * det));
#endif
  diffuseColor.rgb = mix(realC, flatC, uFlat);
  float heat = 0.;
  for (int i = 0; i < 12; i++) { vec2 dd = vWPos.xz - uSpots[i].xy; heat += uSpots[i].z * exp(-dot(dd, dd) / (2. * uSpots[i].w * uSpots[i].w)); }
  heat = clamp(heat * (.85 + .15 * sin(uTime * 1.6 + vWPos.x * .01)), 0., 1.);
#if SURF == 1
  vec3 thermalCol = heatRamp(heat * .92 + clamp(vWPos.y, 0., 60.) * .002);
  diffuseColor.rgb = mix(diffuseColor.rgb, clayPal(vBid.x + .13), uClay);
#else
  vec3 thermalCol = heatRamp(heat * .92);
#endif
  diffuseColor.rgb = mix(diffuseColor.rgb, thermalCol, uThermal);
  glow *= (1. - uThermal) * (1. - uClay * .7);`;

export class Map3D {
  constructor(root, cb = {}) {
    this.root = root;
    this.cb = cb;
    this.active = false;
    this.selectedId = null;
    this.hoverId = null;
    this.filter = 0;
    this.pins = new Map();       // id → { mesh, label, anchor, ring, spot }
    this.mats = {};
    this.edges = [];
    this.tween = null;
    this.ftween = null;
    this.clock = new THREE.Clock();
    this.lastInput = performance.now();
    this.touring = false;
    this.night = 0;
    this.timeKey = 'noon';
    this.uniforms = {
      uThermal: { value: 0 }, uClay: { value: 0 }, uTime: { value: 0 },
      uFlat: { value: 0 }, uWin: { value: 1 }, uNight: { value: 0 }, uEnv: { value: 0 },
      uLitCol: { value: new THREE.Color('#ffc987') },
      uSpots: { value: Array.from({ length: 12 }, () => new THREE.Vector4(0, 0, 0, 60)) },
      uTexOn: { value: 0 },
    };
    // 사진 텍스처 자리 (불러오기 전에는 회색 1px)
    const blank = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1);
    blank.needsUpdate = true;
    for (const k of TEX_KEYS) {
      this.uniforms[`uTex${k}`] = { value: blank };
      this.uniforms[`uMean${k}`] = { value: new THREE.Vector3(0.5, 0.5, 0.5) };
    }
  }

  /* ── 준비 ─────────────────────────────────────────── */
  async init(places, geo, stats, filterIndex = 0) {
    this.places = places;
    this.geo = geo;
    this.stats = stats;
    const r = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(devicePixelRatio, 2));
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.toneMapping = THREE.NeutralToneMapping;
    r.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer = r;
    this.root.prepend(r.domElement);
    r.domElement.setAttribute('aria-label', '성신여대 주변 3D 지도. 방향키로 이동, Tab 으로 공간 선택');
    r.domElement.tabIndex = 0;

    this.labelRenderer = new CSS2DRenderer();
    this.labelRenderer.domElement.className = 'labels';
    this.root.insertBefore(this.labelRenderer.domElement, this.root.querySelector('.map-ui'));

    const scene = new THREE.Scene();
    this.scene = scene;
    this.camera = new THREE.PerspectiveCamera(38, 1, 2, 9000);
    this.controls = new OrbitControls(this.camera, r.domElement);
    Object.assign(this.controls, {
      enableDamping: true, dampingFactor: 0.08, screenSpacePanning: false, minDistance: 40, maxDistance: 2100,
      maxPolarAngle: 1.36, minPolarAngle: 0.12, zoomSpeed: 0.9, rotateSpeed: 0.55, panSpeed: 0.9,
    });
    this.controls.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
    this.controls.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE };
    this.controls.addEventListener('start', () => { this.tween = null; this.touched(); });
    this.setHome(true);

    // 하늘 · 안개 · 조명
    this.skyCanvas = document.createElement('canvas');
    this.skyCanvas.width = 2; this.skyCanvas.height = 512;
    this.skyTex = new THREE.CanvasTexture(this.skyCanvas);
    this.skyTex.colorSpace = THREE.SRGBColorSpace;
    scene.background = this.skyTex;
    scene.fog = new THREE.Fog('#ffffff', 900, 3200);
    this.hemi = new THREE.HemisphereLight('#ffffff', '#cccccc', 1.2);
    scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight('#ffffff', 2.5);
    this.sun.castShadow = true;
    const sc = this.sun.shadow.camera;
    Object.assign(sc, { left: -640, right: 640, top: 640, bottom: -640, near: 10, far: 2600 });
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0008;
    this.sun.shadow.normalBias = 1.0;
    scene.add(this.sun, this.sun.target);
    this.skySys = new SkySystem(r, scene);

    // 후처리
    const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(r, rt);
    this.composer.addPass(new RenderPass(scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), 0, 0.45, 0.82);
    this.composer.addPass(this.bloom);
    this.grade = new ShaderPass(GradeShader);
    this.composer.addPass(this.grade);
    this.composer.addPass(new OutputPass());

    await this.loadModel();
    this.loadTextures();
    this.buildPins();
    this.buildDust();
    this.cb.onProgress?.(0.95, '가로등 · 간판 · 차를 거리에 놓는 중…');
    this.city = new City(this);
    try { await this.city.load(); } catch (e) { console.warn('거리 소품을 불러오지 못했어요', e); this.city = null; }
    this.updateData(places, geo, stats);
    await this.loadRoutes();
    this.buildCampus();
    this.setFilter(filterIndex, false);
    this.bindPointer();
    addEventListener('resize', () => this.resize());
    this.resize();
    this.renderer.setAnimationLoop(() => this.frame());
  }

  loadModel() {
    const draco = new DRACOLoader();
    draco.setDecoderPath('./js/vendor/three/examples/jsm/libs/draco/gltf/');
    const loader = new GLTFLoader();
    loader.setDRACOLoader(draco);
    return new Promise((resolve, reject) => {
      loader.load(MAP_URL, (gltf) => {
        this.cb.onProgress?.(0.9, '재질과 조명을 입히는 중…');
        this.model = gltf.scene;
        this.scene.add(gltf.scene);
        this.anchors = {};
        this.labelsAt = {};
        const pinMeshes = [];
        gltf.scene.traverse((o) => {
          if (o.name.startsWith('Anchor_')) this.anchors[+o.name.slice(7)] = o;
          if (o.name.startsWith('Label_')) this.labelsAt[o.name.slice(6)] = o;
          if (!o.isMesh) return;
          const role = ROLE_BY_NAME.find(([re]) => re.test(o.name))?.[1];
          if (!role) return;
          o.userData.role = role;
          if (role === 'pin') { pinMeshes.push(o); return; }
          if (role === 'bldCampus') raiseCampus(o);
          o.material = this.materialFor(role, o);
          o.castShadow = BUILDING_ROLES.has(role) || ['tree', 'trunk', 'station', 'roofx'].includes(role);
          o.receiveShadow = RECEIVERS.has(role) || BUILDING_ROLES.has(role);
          if (role === 'cross' || role === 'marks') { o.renderOrder = 1; o.material.polygonOffset = true; o.material.polygonOffsetFactor = -2; o.material.polygonOffsetUnits = -2; }
          if (BUILDING_ROLES.has(role)) {
            const eg = new THREE.EdgesGeometry(o.geometry, 28);
            const line = new THREE.LineSegments(eg, this.edgeMat || (this.edgeMat = new THREE.LineBasicMaterial({ color: '#000', transparent: true, opacity: 0, depthWrite: false })));
            line.visible = false;
            line.renderOrder = 2;
            o.add(line);
            this.edges.push(line);
          }
          if (role === 'spot') o.userData.pid = +o.name.slice(5);
        });
        this.pinMeshes = pinMeshes;
        resolve();
      }, (xhr) => {
        if (xhr.total) this.cb.onProgress?.(0.1 + 0.75 * (xhr.loaded / xhr.total), `지도 데이터 ${Math.round(xhr.loaded / 1024)}KB 받는 중…`);
      }, reject);
    });
  }

  // 사진 텍스처를 불러와 평균색을 구해 둡니다 (평균으로 나눠 '무늬'만 쓰면 테마 색이 유지됨)
  loadTextures() {
    const loader = new THREE.TextureLoader();
    const aniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    let n = 0;
    for (const k of TEX_KEYS) {
      loader.load(`./assets/tex/${TEX_FILES[k]}.jpg`, (t) => {
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.anisotropy = aniso;
        t.colorSpace = THREE.NoColorSpace;   // 셰이더에서 직접 선형으로 바꿈
        const cv = document.createElement('canvas');
        cv.width = cv.height = 8;
        const g = cv.getContext('2d');
        g.drawImage(t.image, 0, 0, 8, 8);
        const d = g.getImageData(0, 0, 8, 8).data;
        const m = [0, 0, 0];
        for (let i = 0; i < d.length; i += 4) { m[0] += d[i]; m[1] += d[i + 1]; m[2] += d[i + 2]; }
        this.uniforms[`uMean${k}`].value.set(m[0] / 16320, m[1] / 16320, m[2] / 16320);
        this.uniforms[`uTex${k}`].value = t;
        if (++n === TEX_KEYS.length) this.uniforms.uTexOn.value = 1;
      }, undefined, () => console.warn(`텍스처를 불러오지 못했어요: ${TEX_FILES[k]}`));
    }
  }

  materialFor(role, mesh) {
    // 블렌더에서 넣은 색상 속성(COLOR_0 = 무작위값 · 층수 · 종류 · 상가) → 'bid' 로 옮겨 외벽 셰이더에 씁니다
    const col = mesh.geometry.getAttribute('color');
    if (col && !VCOL.has(role)) { mesh.geometry.setAttribute('bid', col); mesh.geometry.deleteAttribute('color'); }
    if (this.mats[role] && role !== 'spot') return this.mats[role];
    const rough = { water: 0.15, cross: 0.7, marks: 0.7, curb: 0.8 }[role] ?? 0.9;
    const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: rough, metalness: 0, vertexColors: VCOL.has(role) });
    if (role === 'water') { m.transparent = true; m.opacity = 0.94; }
    // 건물 벽 일부가 안쪽을 보고 있어 뒷면이 잘려 구멍처럼 보이던 문제 → 양면으로 그림
    if (BUILDING_ROLES.has(role)) { m.side = THREE.DoubleSide; m.shadowSide = THREE.FrontSide; }
    if (SURF[role] !== undefined) this.patch(m, SURF[role]);
    if (role === 'spot') { m.emissive = new THREE.Color('#ff6f91'); m.emissiveIntensity = 0.25; this.mats[`spot_${mesh.name}`] = m; return m; }
    this.mats[role] = m;
    return m;
  }

  // 실사 표면 · 공부 히트맵 · 클레이 필터 셰이더 주입
  patch(mat, surf) {
    const U = this.uniforms;
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec4 bid;\nvarying vec3 vWPos; varying vec3 vWN; varying vec4 vBid; varying vec2 vUv0;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvWN = normalize(mat3(modelMatrix) * objectNormal);\nvBid = bid; vUv0 = uv;');
      sh.fragmentShader = `#define SURF ${surf}\n${sh.fragmentShader}`
        .replace('#include <common>', `#include <common>\n${SURF_COMMON}`)
        .replace('vec4 diffuseColor = vec4( diffuse, opacity );', `vec4 diffuseColor = vec4( diffuse, opacity );\n${SURF_MAIN}`)
        .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
          roughnessFactor = mix(roughnessFactor, .16, gloss * (1. - uFlat));
          metalnessFactor = mix(metalnessFactor, .5, gloss * (1. - uFlat) * uEnv * step(.99, gloss + .01));`)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += glow + thermalCol * uThermal * (.28 + .5 * heat);');
    };
    mat.customProgramCacheKey = () => `gbk-surf-${surf}-${mat.vertexColors ? 1 : 0}`;
  }

  /* ── 핀 · 라벨 · 링 ──────────────────────────────── */
  buildPins() {
    const ringGeo = new THREE.RingGeometry(9, 12, 64);
    ringGeo.rotateX(-Math.PI / 2);
    for (const p of this.places) {
      const anchor = this.anchors[p.id];
      const pos = new THREE.Vector3();
      let mesh = this.pinMeshes.find((m) => m.name === `Pin_${p.id}`);
      if (anchor) anchor.getWorldPosition(pos);
      else {
        // GLB 를 다시 굽지 않고 새로 추가한 공간 (예: 마이스페이스) → geo.json 좌표로 핀을 직접 세움
        const g = this.geo?.places.find((q) => q.id === p.id);
        if (!g) continue;
        const [x, z] = this.ll2xz(g.lat, g.lng);
        pos.set(x, 16, z);
        mesh = this.makePinMesh(p.id, pos);
      }
      const color = new THREE.Color(CAT_COLOR[p.category] || '#8888aa');
      if (mesh) {
        mesh.material = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.45, roughness: 0.35, metalness: 0.1 });
        mesh.castShadow = true;
        mesh.userData.pid = p.id;
        mesh.userData.baseY = mesh.position.y;
        mesh.scale.setScalar(1.4);
      }
      const ringMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.set(pos.x, 0.6, pos.z);
      ring.renderOrder = 3;
      this.scene.add(ring);

      const el = document.createElement('div');
      el.className = 'pin-label';
      el.style.setProperty('--c', CAT_COLOR[p.category] || '#8888aa');
      el.dataset.id = p.id;
      el.addEventListener('click', (e) => { e.stopPropagation(); this.cb.onSelect?.(p.id); });
      el.addEventListener('pointerenter', () => this.setHover(p.id));
      el.addEventListener('pointerleave', () => this.setHover(null));
      const label = new CSS2DObject(el);
      label.position.set(pos.x, pos.y + 24, pos.z);
      this.scene.add(label);
      const spot = this.model.getObjectByName(`Spot_${p.id}`);
      if (spot) spot.material.emissive.copy(color);
      this.pins.set(p.id, { mesh, label, el, anchor: pos, ring, spot, color });
    }
    const LM = { station: '🚇 성신여대입구역', campus: '🎓 성신여자대학교', stream: '🌊 성북천' };
    for (const [k, o] of Object.entries(this.labelsAt)) {
      const el = document.createElement('div');
      el.className = 'lm-label';
      el.textContent = LM[k] || k;
      (this.lmEls || (this.lmEls = [])).push(el);
      const l = new CSS2DObject(el);
      const pos = new THREE.Vector3();
      o.getWorldPosition(pos);
      l.position.copy(pos).add(new THREE.Vector3(0, 8, 0));
      this.scene.add(l);
    }
  }

  // 위도 · 경도 → three.js 좌표 (x 동쪽, z 남쪽, m) — tools/prepare_street.py 와 같은 식
  ll2xz(lat, lng) {
    const c = this.geo?.center || { lat: 37.5912, lng: 127.019 };
    const kx = 111320 * Math.cos((c.lat * Math.PI) / 180);
    return [(lng - c.lng) * kx, -(lat - c.lat) * 110540];
  }

  // GLB 에 없는 공간용 핀 (물방울 모양)
  makePinMesh(id, pos) {
    const g = new THREE.SphereGeometry(3.2, 24, 16);
    const tip = new THREE.ConeGeometry(2.2, 5.5, 24);
    tip.rotateX(Math.PI);
    tip.translate(0, -4.4, 0);
    const mesh = new THREE.Group();
    mesh.add(new THREE.Mesh(g), new THREE.Mesh(tip));
    mesh.name = `Pin_${id}`;
    mesh.position.copy(pos);
    this.scene.add(mesh);
    // 다른 핀과 같은 방식으로 재질 · 크기를 바꿀 수 있게 첫 메시를 대표로, 나머지는 재질을 공유
    const head = mesh.children[0];
    Object.defineProperty(mesh, 'material', {
      get: () => head.material,
      set: (m) => { for (const c of mesh.children) { c.material = m; c.userData.pid = id; } },
    });
    Object.defineProperty(mesh, 'castShadow', { set: (v) => { for (const c of mesh.children) c.castShadow = v; }, get: () => head.castShadow });
    for (const c of mesh.children) c.userData.pid = id;
    this.pinMeshes.push(...mesh.children);
    return mesh;
  }

  /* ── 길 안내: 성신여대 정문 → 공간 (data/routes.json) ─── */
  async loadRoutes() {
    try {
      const r = await fetch('./data/routes.json', { cache: 'no-cache' });
      if (!r.ok) throw new Error(r.status);
      this.routes = await r.json();
    } catch (e) { console.warn('길 안내 데이터를 불러오지 못했어요', e); this.routes = null; return; }
    this.routeGroup = new THREE.Group();
    this.routeGroup.visible = false;
    this.scene.add(this.routeGroup);
    this.routeMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
      uniforms: { uColor: { value: new THREE.Color('#ff6f91') }, uTime: this.uniforms.uTime },
      vertexShader: 'attribute float aS; varying float vS; varying float vV; void main(){ vS = aS; vV = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform vec3 uColor; uniform float uTime; varying float vS; varying float vV;
        void main(){
          float edge = smoothstep(0.0, 0.18, vV) * smoothstep(1.0, 0.82, vV);
          float core = 1.0 - smoothstep(0.25, 0.5, abs(vV - 0.5));
          float dash = step(0.5, fract(vS / 6.0 - uTime * 0.9));
          vec3 c = mix(uColor, vec3(1.0), core * dash * 0.75);
          gl_FragColor = vec4(c, 0.92 * edge);
        }`,
    });
    this.routeMeshes = new Map();
    for (const [id, rt] of Object.entries(this.routes.routes)) {
      const mesh = new THREE.Mesh(this.ribbon(rt.pts, 4.2), this.routeMat);
      mesh.renderOrder = 7;
      mesh.visible = false;
      this.routeGroup.add(mesh);
      this.routeMeshes.set(+id, mesh);
    }
    // 출발점 표시 (성신여대 정문)
    const st = this.routes.start;
    const ringGeo = new THREE.RingGeometry(4, 6, 48);
    ringGeo.rotateX(-Math.PI / 2);
    this.startRing = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9, depthWrite: false }));
    this.startRing.position.set(st.x, 1.4, st.z);
    this.startRing.renderOrder = 8;
    this.routeGroup.add(this.startRing);
    const sEl = document.createElement('div');
    sEl.className = 'route-start';
    sEl.textContent = `🎓 ${st.name} 출발`;
    this.startLabel = new CSS2DObject(sEl);
    this.startLabel.position.set(st.x, 10, st.z);
    this.routeGroup.add(this.startLabel);
    const iEl = document.createElement('div');
    iEl.className = 'route-info';
    this.routeInfoEl = iEl;
    this.routeLabel = new CSS2DObject(iEl);
    this.routeGroup.add(this.routeLabel);
  }

  // 꺾은선 → 땅에 깔리는 띠 (모서리는 이음매 방향으로 벌려서 끊김 없이)
  ribbon(pts, width, yAt = null) {
    const n = pts.length;
    const pos = new Float32Array(n * 2 * 3);
    const uv = new Float32Array(n * 2 * 2);
    const as = new Float32Array(n * 2);
    const idx = [];
    let s = 0;
    for (let i = 0; i < n; i++) {
      const [x, z] = pts[i];
      if (i) s += Math.hypot(x - pts[i - 1][0], z - pts[i - 1][1]);
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
      let dx = b[0] - a[0], dz = b[1] - a[1];
      const L = Math.hypot(dx, dz) || 1;
      dx /= L; dz /= L;
      let nx = -dz, nz = dx;
      // 꺾인 곳은 띠 폭이 줄지 않게 보정
      if (i > 0 && i < n - 1) {
        const p = pts[i - 1];
        const d1 = [x - p[0], z - p[1]];
        const l1 = Math.hypot(...d1) || 1;
        const cos = nx * (-d1[1] / l1) + nz * (d1[0] / l1);
        const k = 1 / Math.max(0.5, cos);
        nx *= k; nz *= k;
      }
      const y = yAt ? yAt(x, z) + 0.14 : 1.1;
      const w = width / 2;
      pos.set([x + nx * w, y, z + nz * w, x - nx * w, y, z - nz * w], i * 6);
      uv.set([s, 0, s, 1], i * 4);
      as.set([s, s], i * 2);
      if (i < n - 1) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('aS', new THREE.BufferAttribute(as, 1));
    g.setIndex(idx);
    return g;
  }

  // 걷기 모드 길 안내: 지금 위치 → 고른 공간까지 바닥에 흐르는 띠
  showGuide(path, color, yAt) {
    if (this.guideMesh) { this.scene.remove(this.guideMesh); this.guideMesh.geometry.dispose(); this.guideMesh = null; }
    if (!path || path.length < 2 || !this.routeMat) return;
    // 너무 촘촘한 점은 2m 간격으로 줄임
    const pts = [];
    for (const p of path) { const l = pts[pts.length - 1]; if (!l || Math.hypot(p.x - l[0], p.z - l[1]) > 2) pts.push([p.x, p.z]); }
    const last = path[path.length - 1];
    pts.push([last.x, last.z]);
    const mat = this.routeMat.clone();
    mat.uniforms.uTime = this.uniforms.uTime;
    mat.uniforms.uColor = { value: (color || new THREE.Color('#ff6f91')).clone() };
    this.guideMesh = new THREE.Mesh(this.ribbon(pts, 2.4, yAt), mat);
    this.guideMesh.renderOrder = 7;
    this.scene.add(this.guideMesh);
  }

  routeOf(id) { return this.routes?.routes[String(id)] || null; }

  showRoute(id) {
    if (!this.routeGroup) return;
    const rt = id ? this.routeOf(id) : null;
    this.routeGroup.visible = !!rt && !this.walking;
    if (!rt) return;
    for (const [rid, m] of this.routeMeshes) m.visible = rid === id;
    const pin = this.pins.get(id);
    if (pin) this.routeMat.uniforms.uColor.value.copy(pin.color);
    const mid = rt.pts[Math.floor(rt.pts.length / 2)];
    this.routeLabel.position.set(mid[0], 8, mid[1]);
    this.routeInfoEl.textContent = `🚶 도보 ${rt.minutes}분 · ${rt.meters}m`;
  }

  // 선택한 공간까지의 길이 한눈에 들어오게 위에서 내려다보기
  flyRoute(id) {
    const rt = this.routeOf(id);
    if (!rt) return false;
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const [x, z] of rt.pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    const c = new THREE.Vector3((x0 + x1) / 2, 0, (z0 + z1) / 2);
    const span = Math.max(x1 - x0, (z1 - z0) * this.camera.aspect, 120);
    this.flyTo(c, span * 1.9 + 120, 0.55);
    return true;
  }

  // 정확히 위에서, 북쪽이 위로 — 네이버 지도(북쪽 위)와 같은 방향
  topView() {
    this.stopTour();
    this.controls.minPolarAngle = 0;
    const id = this.selectedId;
    const rt = id && this.routeOf(id);
    let c = new THREE.Vector3(60, 0, 0), dist = 1500;
    if (rt) {
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      for (const [x, z] of rt.pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
      c = new THREE.Vector3((x0 + x1) / 2, 0, (z0 + z1) / 2);
      dist = Math.max(x1 - x0, (z1 - z0) * this.camera.aspect, 140) * 1.9 + 120;
    }
    const off = new THREE.Vector3().setFromSphericalCoords(dist, 0.0005, 0);
    this.tween = { p0: this.camera.position.clone(), t0: this.controls.target.clone(), p1: c.clone().add(off), t1: c, s: performance.now(), dur: 1300 };
    this.touched();
  }

  /* ── 성신여대 수정캠퍼스: 타원 잔디 운동장 · 성신관 옥상 '성신여자대학교' 간판 ───── */
  groundAt(x, z, from = 300) {
    const rc = this.downRay || (this.downRay = new THREE.Raycaster());
    rc.set(new THREE.Vector3(x, from, z), new THREE.Vector3(0, -1, 0));
    const hit = rc.intersectObject(this.model, true)[0];
    return hit ? hit.point.y : 0;
  }
  buildCampus() {
    const g = new THREE.Group();
    g.name = 'CampusExtras';
    const loader = new THREE.TextureLoader();
    const tex = (f, rep) => {
      const t = loader.load(`./assets/tex/${f}.jpg`);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(rep, rep);
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
      return t;
    };
    // 타원 잔디 운동장 (OpenStreetMap 의 잔디밭 자리 · 성신관 앞) + 둘레 보도블록 광장
    const cx = 269, cz = -6;
    const y = this.groundAt(cx, cz, 60) + 0.08;
    const ellipse = (rx, rz, n = 64) => { const sh = new THREE.Shape(); for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI * 2; const px = Math.cos(a) * rx, pz = Math.sin(a) * rz; if (i) sh.lineTo(px, pz); else sh.moveTo(px, pz); } return sh; };
    const plaza = new THREE.Mesh(new THREE.ShapeGeometry(ellipse(41, 23)), new THREE.MeshStandardMaterial({ map: tex('pavers', 14), roughness: 0.9 }));
    const lawn = new THREE.Mesh(new THREE.ShapeGeometry(ellipse(33, 16)), new THREE.MeshStandardMaterial({ map: tex('grass', 10), color: '#cfe6b4', roughness: 1 }));
    for (const [m, dy] of [[plaza, 0], [lawn, 0.06]]) {
      m.geometry.rotateX(-Math.PI / 2);
      // ShapeGeometry UV 는 좌표 그대로라 크기에 맞춰 0~1 로
      const uv = m.geometry.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 82 + 0.5, uv.getY(i) / 46 + 0.5);
      m.position.set(cx, y + dy, cz);
      m.receiveShadow = true;
      m.renderOrder = 1;
      g.add(m);
    }
    // 성신관 옥상 간판 (철골 틀 위 큰 글자, 운동장 쪽을 바라봄)
    const roof = this.groundAt(266, -45, 200);
    const cv = document.createElement('canvas');
    cv.width = 2048; cv.height = 320;
    const c2 = cv.getContext('2d');
    c2.strokeStyle = 'rgba(200,205,210,.9)'; c2.lineWidth = 6;
    for (let x = 0; x <= 2048; x += 64) { c2.beginPath(); c2.moveTo(x, 0); c2.lineTo(x + 64, 320); c2.moveTo(x + 64, 0); c2.lineTo(x, 320); c2.stroke(); }
    c2.strokeRect(3, 3, 2042, 314);
    c2.font = '900 240px "Pretendard Variable", "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';
    c2.textAlign = 'center'; c2.textBaseline = 'middle';
    c2.lineWidth = 14; c2.strokeStyle = 'rgba(60,64,70,.85)'; c2.strokeText('성신여자대학교', 1024, 175);
    c2.fillStyle = '#f4f2ec'; c2.fillText('성신여자대학교', 1024, 175);
    const st = new THREE.CanvasTexture(cv);
    st.colorSpace = THREE.SRGBColorSpace;
    st.anisotropy = 8;
    // 앞 · 뒤 두 장 (양면 한 장이면 뒤에서 글자가 거꾸로 보임)
    const sign = new THREE.Group();
    const sm = new THREE.MeshStandardMaterial({ map: st, transparent: true, alphaTest: 0.05, roughness: 0.6, emissive: '#ffffff', emissiveMap: st, emissiveIntensity: 0.05 });
    for (const back of [false, true]) {
      const pl = new THREE.Mesh(new THREE.PlaneGeometry(44, 6.9), sm);
      pl.position.z = back ? -0.05 : 0;
      pl.rotation.y = back ? Math.PI : 0;
      pl.castShadow = true;
      sign.add(pl);
    }
    sign.position.set(266, roof + 3.6, -38);
    g.add(sign);
    this.campusSign = sign;
    this.scene.add(g);
  }

  buildDust() {
    const n = 700;
    const g = new THREE.BufferGeometry();
    const a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const r = Math.sqrt(Math.random()) * RADIUS;
      const t = Math.random() * Math.PI * 2;
      a[i * 3] = Math.cos(t) * r; a[i * 3 + 1] = Math.random() * 180; a[i * 3 + 2] = Math.sin(t) * r;
    }
    g.setAttribute('position', new THREE.BufferAttribute(a, 3));
    this.dust = new THREE.Points(g, new THREE.PointsMaterial({ size: 2.4, color: '#ffffff', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: true }));
    this.scene.add(this.dust);
  }

  updateData(places, geo, stats) {
    this.places = places; this.geo = geo; this.stats = stats;
    if (!this.pins.size) return;
    let i = 0;
    for (const p of places) {
      const pin = this.pins.get(p.id);
      if (!pin) continue;
      const s = stats.get(p.id) || { avg: null, count: 0 };
      pin.el.innerHTML = `<i>${CAT_EMOJI[p.category] || '📍'}</i>${p.name.length > 12 ? `${p.name.slice(0, 12)}…` : p.name} <small>${s.avg === null ? '리뷰 없음' : `<b>★</b>${s.avg.toFixed(1)}`}</small>`;
      pin.el.title = p.name;
      if (i < 12) {
        const w = s.avg === null ? 0.18 : 0.15 + ((s.avg - 1) / 4) * 0.75;
        this.uniforms.uSpots.value[i].set(pin.anchor.x, pin.anchor.z, w, 55 + Math.min(s.count, 5) * 6);
      }
      i++;
    }
  }

  /* ── 필터 ─────────────────────────────────────────── */
  get isReal() { return FILTERS[this.filter].scene.sky === 'real'; }
  setFilter(index, animate = true) {
    this.filter = index;
    const f = FILTERS[index].scene;
    const real = f.sky === 'real';
    // 테마마다 정해진 시간대 (항상 그 시간의 실제 해 위치)
    if (f.time) { this.timeKey = f.time; this.skySys.preset = f.time; this.skySys.update?.(true); }
    this.skySys.setActive(real);
    this.scene.background = real ? null : this.skyTex;
    this.scene.environmentIntensity = 0.55;
    if (this.city) this.city.group.visible = real || ['golden', 'neon'].includes(FILTERS[index].key);
    const from = this.snapshot();
    const to = this.targetOf(f);
    this.lastRealUpdate = performance.now();
    if (!animate) { this.applyMix(from, to, 1); return; }
    this.ftween = { from, to, t0: performance.now(), dur: 900 };
  }

  // 시간대 (리얼 스트리트 필터) — 'live' · 'morning' · 'noon' · 'sunset' · 'night'
  setTime(key) {
    const keys = TIME_PRESETS.map((p) => p.key);
    if (key === 'next') key = keys[(keys.indexOf(this.timeKey) + 1) % keys.length];
    if (!keys.includes(key)) return this.timeKey;
    this.timeKey = key;
    this.skySys.preset = key;
    if (this.isReal) {
      this.skySys.update(true);
      const from = this.snapshot();
      this.ftween = { from, to: this.targetOf(FILTERS[this.filter].scene), t0: performance.now(), dur: 1600 };
    }
    return key;
  }

  snapshot() {
    const s = { colors: {}, emis: {} };
    for (const [k, m] of Object.entries(this.mats)) { s.colors[k] = m.color.clone(); s.emis[k] = m.emissive.clone(); }
    s.sky0 = this.sky0?.clone() || new THREE.Color('#fff');
    s.sky1 = this.sky1?.clone() || new THREE.Color('#fff');
    s.fog = this.scene.fog.color.clone(); s.fogNear = this.scene.fog.near; s.fogFar = this.scene.fog.far;
    s.hemiSky = this.hemi.color.clone(); s.hemiGround = this.hemi.groundColor.clone(); s.hemiI = this.hemi.intensity;
    s.sunC = this.sun.color.clone(); s.sunI = this.sun.intensity; s.sunDir = this.sunDir?.clone() || new THREE.Vector3(0.5, 0.8, 0.3);
    s.edge = this.edgeMat ? this.edgeMat.opacity : 0; s.edgeC = this.edgeMat ? this.edgeMat.color.clone() : new THREE.Color();
    s.bloom = this.bloom.strength;
    s.grain = this.grade.uniforms.uGrain.value; s.vig = this.grade.uniforms.uVignette.value;
    s.tint = this.grade.uniforms.uTint.value.clone(); s.paper = this.grade.uniforms.uPaper.value; s.grid = this.grade.uniforms.uGrid.value;
    const u = this.uniforms;
    s.thermal = u.uThermal.value; s.clay = u.uClay.value;
    s.flat = u.uFlat.value; s.win = u.uWin.value; s.night = u.uNight.value; s.env = u.uEnv.value; s.lit = u.uLitCol.value.clone();
    s.dust = this.dust ? this.dust.material.opacity : 0;
    s.exposure = this.renderer.toneMappingExposure;
    s.lamps = this.night;
    return s;
  }

  targetOf(f) {
    const C = (c) => new THREE.Color(c);
    const t = { colors: {}, emis: {} };
    const real = f.sky === 'real';
    const map = { ground: f.ground, base: f.base, rim: f.rim, campus: f.campus, green: f.green, bank: f.bank, water: f.water,
      roadMajor: f.roadMajor, roadMinor: f.roadMinor, path: f.path, bld: f.bld, bldWarm: f.bldWarm, bldFill: f.bldFill,
      bldTall: f.bldTall, bldCampus: f.bldCampus, tree: f.tree, trunk: f.trunk, station: f.station,
      side: f.side, curb: f.curb, cross: f.cross, marks: f.cross, roofx: f.roofx };
    for (const k of Object.keys(this.mats)) {
      if (k.startsWith('spot_')) {
        const id = +k.split('_').pop();
        const pin = this.pins.get(id);
        if (real) { t.colors[k] = C('#ffffff'); t.emis[k] = pin ? pin.color.clone().multiplyScalar(0.06) : C('#000'); continue; }
        t.colors[k] = pin ? pin.color.clone().lerp(C(f.bld), f.emissive ? 0.55 : 0.12) : C('#ff6f91');
        t.emis[k] = pin ? pin.color.clone().multiplyScalar(f.emissive ? 0.9 : 0.25) : C('#000');
        continue;
      }
      t.colors[k] = C(map[k] || '#ffffff');
      const glow = f.emissive && ['roadMajor', 'path', 'water', 'rim', 'station', 'tree', 'cross', 'marks'].includes(k) ? 0.85 : (k === 'station' ? 0.4 : 0);
      t.emis[k] = C(map[k] || '#000').multiplyScalar(glow);
    }
    t.sky0 = real ? C(f.fog) : C(f.sky[0]); t.sky1 = real ? C('#8fb7e0') : C(f.sky[1]);
    t.fog = C(f.fog); t.fogNear = f.fogNear; t.fogFar = f.fogFar;
    t.hemiSky = C(f.hemi[0]); t.hemiGround = C(f.hemi[1]); t.hemiI = f.hemi[2];
    t.sunC = C(f.sun[0]); t.sunI = f.sun[1]; t.sunDir = new THREE.Vector3(...f.sun[2]).normalize();
    t.edge = f.edges; t.edgeC = C(f.edgeColor);
    t.bloom = f.bloom; t.grain = f.grain; t.vig = f.vignette; t.tint = new THREE.Vector3(...f.tint);
    t.paper = f.paper || 0; t.grid = f.grid || 0;
    t.thermal = f.mode === 1 ? 1 : 0; t.clay = f.mode === 2 ? 1 : 0;
    t.dust = f.emissive || f.mode === 1 ? 0.8 : (f.key === 'golden' ? 0.35 : 0.0);
    t.exposure = f.exposure || 1;
    t.flat = f.flat; t.win = f.win; t.night = f.nightWin; t.env = 0;
    t.lit = C(f.key === 'neon' ? '#ff5ccf' : '#ffc987');
    t.lamps = f.key === 'neon' ? 1 : f.key === 'golden' ? 0.35 : 0;
    if (real) this.realLight(t);
    // 테마 색감 (네온 · 골든아워)
    const p = f.post;
    if (p) {
      if (p.tint) t.tint = new THREE.Vector3(...p.tint);
      if (p.exposure) t.exposure *= p.exposure;
      if (p.bloom !== undefined) t.bloom = Math.max(t.bloom, p.bloom);
      if (p.vig !== undefined) t.vig = p.vig;
      if (p.lit) t.lit = C(p.lit);
      if (p.edge !== undefined) t.edge = p.edge;
    }
    return t;
  }

  // 실제 태양 고도에 맞춘 햇빛 · 하늘빛 · 안개 · 밤
  realLight(t) {
    const C = (c) => new THREE.Color(c);
    const st = this.skySys.update();
    const n = st.night, w = st.warm, day = 1 - n;
    const alt = st.alt;
    const lowSun = st.sunDir.clone();
    lowSun.y = Math.max(0.12, lowSun.y);
    t.sunDir = n > 0.55 ? new THREE.Vector3(-0.35, 0.8, 0.45).normalize() : lowSun.normalize();
    t.sunC = n > 0.55 ? C('#8fa6ff') : C('#fff4e4').lerp(C('#ff9f5a'), w);
    t.sunI = n > 0.55 ? 0.28 : 3.2 * clamp((alt + 2) / 16, 0.18, 1);
    t.hemiSky = C('#cfe0f5').lerp(C('#f2b78e'), w * 0.45).lerp(C('#23304f'), n);
    t.hemiGround = C('#6d665a').lerp(C('#141418'), n);
    t.hemiI = 1.05 * day + 0.5 * n;
    t.fog = this.skySys.horizonColor();
    t.sky0 = t.fog.clone(); t.sky1 = C('#8fb7e0').lerp(C('#0a0f22'), n);
    t.fogNear = 1100 - n * 300; t.fogFar = 4200 - n * 1200;
    t.exposure = 0.95 + n * 0.05 + w * 0.05;
    t.bloom = 0.08 + n * 0.32;
    t.night = n; t.env = 1; t.lamps = n;
    t.vig = 0.22 + n * 0.12;
  }

  applyMix(a, b, k) {
    const L = (x, y) => x + (y - x) * k;
    for (const [key, m] of Object.entries(this.mats)) {
      if (b.colors[key]) m.color.copy(a.colors[key] || b.colors[key]).lerp(b.colors[key], k);
      if (b.emis[key]) m.emissive.copy(a.emis[key] || b.emis[key]).lerp(b.emis[key], k);
    }
    this.sky0 = a.sky0.clone().lerp(b.sky0, k);
    this.sky1 = a.sky1.clone().lerp(b.sky1, k);
    this.paintSky();
    this.scene.fog.color.copy(a.fog).lerp(b.fog, k);
    this.scene.fog.near = L(a.fogNear, b.fogNear);
    this.scene.fog.far = L(a.fogFar, b.fogFar);
    this.fogBase = { near: this.scene.fog.near, far: this.scene.fog.far };
    this.hemi.color.copy(a.hemiSky).lerp(b.hemiSky, k);
    this.hemi.groundColor.copy(a.hemiGround).lerp(b.hemiGround, k);
    this.hemi.intensity = L(a.hemiI, b.hemiI);
    this.sun.color.copy(a.sunC).lerp(b.sunC, k);
    this.sun.intensity = L(a.sunI, b.sunI);
    this.sunDir = a.sunDir.clone().lerp(b.sunDir, k).normalize();
    if (!this.walker?.active) this.sun.position.copy(this.sunDir).multiplyScalar(1400);
    if (this.edgeMat) {
      this.edgeMat.opacity = L(a.edge, b.edge);
      this.edgeMat.color.copy(a.edgeC).lerp(b.edgeC, k);
      const vis = this.edgeMat.opacity > 0.01;
      for (const e of this.edges) e.visible = vis;
    }
    this.bloom.strength = L(a.bloom, b.bloom);
    this.bloom.enabled = this.bloom.strength > 0.01;
    const g = this.grade.uniforms;
    g.uGrain.value = L(a.grain, b.grain);
    g.uVignette.value = L(a.vig, b.vig);
    g.uTint.value.copy(a.tint).lerp(b.tint, k);
    g.uPaper.value = L(a.paper, b.paper);
    g.uGrid.value = L(a.grid, b.grid);
    const u = this.uniforms;
    u.uThermal.value = L(a.thermal, b.thermal);
    u.uClay.value = L(a.clay, b.clay);
    u.uFlat.value = L(a.flat, b.flat);
    u.uWin.value = L(a.win, b.win);
    u.uNight.value = L(a.night, b.night);
    u.uEnv.value = L(a.env, b.env);
    u.uLitCol.value.copy(a.lit).lerp(b.lit, k);
    if (this.dust) this.dust.material.opacity = L(a.dust, b.dust);
    this.renderer.toneMappingExposure = L(a.exposure, b.exposure);
    this.night = L(a.lamps, b.lamps);
    this.city?.setNight(this.night);
    for (const pin of this.pins.values()) {
      if (pin.mesh) pin.mesh.material.emissiveIntensity = 0.35 + (b.bloom || 0) * 0.6;
    }
  }

  paintSky() {
    const ctx = this.skyCanvas.getContext('2d');
    const gr = ctx.createLinearGradient(0, 0, 0, 512);
    gr.addColorStop(0, `#${this.sky1.getHexString()}`);
    gr.addColorStop(1, `#${this.sky0.getHexString()}`);
    ctx.fillStyle = gr;
    ctx.fillRect(0, 0, 2, 512);
    this.skyTex.needsUpdate = true;
  }

  /* ── 선택 · 호버 ─────────────────────────────────── */
  select(id, fly = true) {
    this.selectedId = id;
    for (const [pid, p] of this.pins) {
      p.el.classList.toggle('sel', pid === id);
      if (p.spot) p.spot.material.emissiveIntensity = pid === id ? 0.9 : 0.25;
    }
    const pin = this.pins.get(id);
    this.showRoute(id);
    if (pin && fly) this.flyRoute(id) || this.flyTo(pin.anchor, 300, 0.95);
  }
  clearSelection() {
    this.selectedId = null;
    this.showRoute(null);
    for (const p of this.pins.values()) { p.el.classList.remove('sel'); if (p.spot) p.spot.material.emissiveIntensity = 0.25; }
  }
  setHover(id) {
    if (id === this.hoverId) return;
    this.hoverId = id;
    for (const [pid, p] of this.pins) p.el.classList.toggle('hover', pid === id);
    this.renderer.domElement.style.cursor = id ? 'pointer' : '';
    this.cb.onHover?.(id);
  }
  setDim(ids) {
    const set = ids ? new Set(ids) : null;
    this.pinDim = set ? new Set([...this.pins.keys()].filter((k) => !set.has(k))) : null;
    for (const [pid, p] of this.pins) p.el.classList.toggle('dim', !!(set && !set.has(pid)));
  }
  next(dir = 1) {
    const ids = [...this.pins.keys()].sort((a, b) => a - b);
    if (!ids.length) return null;
    const i = ids.indexOf(this.selectedId);
    const id = ids[((i < 0 ? (dir > 0 ? -1 : 0) : i) + dir + ids.length) % ids.length];
    this.select(id, true);
    return id;
  }

  pick(x, y) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((x - rect.left) / rect.width) * 2 - 1, -((y - rect.top) / rect.height) * 2 + 1);
    const rc = this.raycaster || (this.raycaster = new THREE.Raycaster());
    rc.setFromCamera(ndc, this.camera);
    const targets = [...this.pinMeshes.filter((m) => m.visible), ...[...this.pins.values()].map((p) => p.spot).filter(Boolean)];
    const hit = rc.intersectObjects(targets, false)[0];
    return hit ? hit.object.userData.pid : null;
  }
  hoverAt(x, y) { this.setHover(this.pick(x, y)); }
  clickAt(x, y) {
    const id = this.pick(x, y);
    this.touched();
    if (id) this.cb.onSelect?.(id);
  }

  bindPointer() {
    const el = this.renderer.domElement;
    let down = null;
    el.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY }; this.touched(); this.stopTour(); });
    document.addEventListener('mousemove', (e) => {
      if (this.walking && document.pointerLockElement === el) this.walker.turn(-e.movementX * 0.0025, -e.movementY * 0.0025);
    });
    el.addEventListener('pointermove', (e) => {
      if (this.walking && down && document.pointerLockElement !== el) {
        const w = this.walker;
        w.turn(-(e.clientX - down.lx) * 0.005, (w.view === 'first' ? -1 : 1) * (e.clientY - down.ly) * 0.004);
        down.lx = e.clientX; down.ly = e.clientY;
        return;
      }
      if (e.pointerType === 'mouse' && !down) { if (!this.pmT) { this.pmT = true; requestAnimationFrame(() => { this.pmT = false; this.hoverAt(e.clientX, e.clientY); }); } }
    });
    el.addEventListener('pointerup', (e) => {
      if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 5) {
        const id = this.pick(e.clientX, e.clientY);
        if (id || !this.walking) this.cb.onSelect?.(id || null);
        else if (this.walker.view === 'first' && el.requestPointerLock) el.requestPointerLock();
      }
      down = null;
    });
  }

  /* ── 걷기 모드 ───────────────────────────────────── */
  async ensureWalker(cb) {
    if (this.walker) return this.walker;
    const { Walker } = await import('./walker.js');
    const w = new Walker(this, cb);
    await w.load();
    this.walker = w;
    return w;
  }
  get walking() { return !!this.walker?.active; }

  // 사진 찍기 — 다음 프레임을 그린 직후 캔버스를 이미지로
  capture() {
    return new Promise((resolve) => { this.shotCb = resolve; });
  }

  /* ── 카메라 조작 (키보드 · 제스처 · TD 공통) ───────── */
  touched() { this.lastInput = performance.now(); this.controls.autoRotate = false; }
  setHome(instant) {
    if (this.controls) this.controls.minPolarAngle = 0.12;
    const off = new THREE.Vector3().setFromSphericalCoords(HOME.dist, HOME.phi, HOME.theta);
    if (instant) { this.controls.target.copy(HOME.target); this.camera.position.copy(HOME.target).add(off); this.controls.update(); return; }
    this.tween = { p0: this.camera.position.clone(), t0: this.controls.target.clone(), p1: HOME.target.clone().add(off), t1: HOME.target.clone(), s: performance.now(), dur: 1400 };
  }
  reset() { this.touched(); this.setHome(false); }
  flyTo(pos, dist = 300, phi = 0.95) {
    this.controls.minPolarAngle = 0.12;
    const cur = new THREE.Spherical().setFromVector3(this.camera.position.clone().sub(this.controls.target));
    const t1 = new THREE.Vector3(pos.x, Math.max(0, pos.y * 0.5), pos.z);
    const off = new THREE.Vector3().setFromSphericalCoords(dist, phi, cur.theta);
    this.tween = { p0: this.camera.position.clone(), t0: this.controls.target.clone(), p1: t1.clone().add(off), t1, s: performance.now(), dur: 1500 };
    this.touched();
  }
  orbit(dTheta, dPhi, zoom = 1) {
    this.tween = null;
    const t = this.controls.target;
    const off = this.camera.position.clone().sub(t);
    const s = new THREE.Spherical().setFromVector3(off);
    s.theta += dTheta;
    s.phi = clamp(s.phi + dPhi, this.controls.minPolarAngle, this.controls.maxPolarAngle);
    s.radius = clamp(s.radius * zoom, this.controls.minDistance, this.controls.maxDistance);
    off.setFromSpherical(s);
    this.camera.position.copy(t).add(off);
    this.touched();
  }
  pan(right, forward) {
    this.tween = null;
    const t = this.controls.target;
    const fwd = t.clone().sub(this.camera.position); fwd.y = 0; fwd.normalize();
    const rgt = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize();
    const move = rgt.multiplyScalar(right).add(fwd.multiplyScalar(forward));
    t.add(move); this.camera.position.add(move);
    const len = Math.hypot(t.x, t.z);
    if (len > RADIUS - 40) { const k = (RADIUS - 40) / len; const d = new THREE.Vector3(t.x * k - t.x, 0, t.z * k - t.z); t.add(d); this.camera.position.add(d); }
    this.touched();
  }
  dist() { return this.camera.position.distanceTo(this.controls.target); }
  keyMove(px, pz, rot, zoom, tilt) {
    const sp = this.dist() * 0.012;
    if (px || pz) this.pan(px * sp, -pz * sp);
    if (rot || zoom !== 1 || tilt) this.orbit(rot, tilt, zoom);
  }
  panScreen(dx, dy) { const d = this.dist() * 1.15; this.pan(-dx * d, dy * d); }
  rotateBy(dTheta, dPhi) { this.orbit(-dTheta, -dPhi * 0.8); }
  zoomBy(scale) { this.orbit(0, 0, scale); }

  toggleTour(onStop) {
    if (this.touring) { this.stopTour(); return false; }
    this.touring = true;
    this.tourCb = onStop;
    const step = () => {
      if (!this.touring) return;
      const id = this.next(1);
      this.tourCb?.(id);
      this.tourT = setTimeout(step, 6500);
    };
    step();
    return true;
  }
  stopTour() { this.touring = false; clearTimeout(this.tourT); }

  setActive(on) {
    this.active = on;
    if (on) { this.resize(); this.touched(); }
  }
  resize() {
    const w = this.root.clientWidth || innerWidth;
    const h = this.root.clientHeight || innerHeight;
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.labelRenderer.setSize(w, h);
    this.composer.setSize(w, h);
    this.bloom.resolution.set(w / 2, h / 2);
    this.grade.uniforms.uRes.value.set(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  /* ── 매 프레임 ───────────────────────────────────── */
  frame() {
    if (!this.active) return;
    const dt = Math.min(0.05, this.clock.getDelta());
    const time = this.clock.elapsedTime;
    const now = performance.now();
    if (this.ftween) {
      const k = clamp((now - this.ftween.t0) / this.ftween.dur, 0, 1);
      this.applyMix(this.ftween.from, this.ftween.to, ease(k));
      if (k >= 1) this.ftween = null;
    } else if (this.isReal && this.timeKey === 'live' && now - (this.lastRealUpdate || 0) > 60000) {
      // ‘지금’ 시간대는 1분마다 해 위치를 다시 계산
      this.lastRealUpdate = now;
      this.skySys.update(true);
      this.ftween = { from: this.snapshot(), to: this.targetOf(FILTERS[this.filter].scene), t0: now, dur: 4000 };
    }
    if (this.walker?.active) {
      this.tween = null;
      this.controls.autoRotate = false;
      this.walker.update(dt, time);
    } else if (this.tween) {
      const k = ease(clamp((now - this.tween.s) / this.tween.dur, 0, 1));
      this.camera.position.lerpVectors(this.tween.p0, this.tween.p1, k);
      this.controls.target.lerpVectors(this.tween.t0, this.tween.t1, k);
      if (k >= 1) this.tween = null;
    }
    // 오래 가만히 있으면 천천히 한 바퀴 (머물면서 구경하기)
    if (!this.walking) {
      if (!this.tween && !this.touring && this.controls.minPolarAngle > 0 && now - this.lastInput > 20000) { this.controls.autoRotate = true; this.controls.autoRotateSpeed = 0.35; }
      if (this.touring && !this.tween) { this.orbit(dt * 0.12, 0); this.lastInput = now - 1000; }
      this.controls.update();
    }
    // 하늘은 카메라를 따라다님 (항상 멀리)
    if (this.skySys.active) { this.skySys.sky.position.copy(this.camera.position); this.skySys.stars.position.copy(this.camera.position); }
    this.uniforms.uTime.value = time;
    this.grade.uniforms.uTime.value = time;
    const walking = this.walking;
    if (this.routeGroup) this.routeGroup.visible = !walking && !!this.routeOf(this.selectedId);
    if (this.guideMesh) this.guideMesh.visible = walking;
    for (const [pid, p] of this.pins) {
      const show = !walking && !this.pinDim?.has(pid);
      if (p.mesh) {
        p.mesh.visible = show;
        const sel = pid === this.selectedId || pid === this.hoverId;
        p.mesh.position.y = p.mesh.userData.baseY + Math.sin(time * 2 + pid) * 1.6 + (sel ? 4 : 0);
        p.mesh.rotation.y += dt * (sel ? 2.4 : 0.6);
        const sc = sel ? 2.1 : 1.4;
        p.mesh.scale.lerp(new THREE.Vector3(sc, sc, sc), 0.15);
      }
      p.ring.visible = show;
      const ph = (time * 0.6 + pid * 0.37) % 1;
      const rs = 1 + ph * (pid === this.selectedId ? 3.2 : 1.8);
      p.ring.scale.set(rs, 1, rs);
      p.ring.material.opacity = (1 - ph) * (pid === this.selectedId ? 0.8 : 0.45);
    }
    if (this.dust && this.dust.material.opacity > 0.01) {
      const a = this.dust.geometry.attributes.position;
      for (let i = 0; i < a.count; i++) { let y = a.getY(i) + dt * (4 + (i % 7)); if (y > 200) y = 0; a.setY(i, y); }
      a.needsUpdate = true;
    }
    if (this.city?.group.visible) {
      // 실내에 있으면 거리 행인 · 꽃잎은 쉬고, 차는 가게 문 앞 기준으로
      const inRoom = walking && !!this.walker.room;
      const wp = walking ? this.walker.worldPos : null;
      const focus = walking ? { x: wp.x, z: wp.z, isPlayer: !inRoom } : { x: this.controls.target.x, z: this.controls.target.z };
      this.city.update(dt, time, focus, walking && !inRoom);
    }
    this.composer.render(dt);
    if (this.shotCb) { const cb = this.shotCb; this.shotCb = null; cb(this.renderer.domElement.toDataURL('image/jpeg', 0.92)); }
    this.labelRenderer.render(this.scene, this.camera);
    if (now - (this.lastDeclutter || 0) > 120) { this.lastDeclutter = now; this.declutter(); }
  }

  // 라벨이 겹치면 우선순위(선택 > 호버 > 평점)가 낮은 쪽을 아이콘만 남깁니다
  declutter() {
    const items = [...this.pins.entries()].map(([id, p]) => {
      const s = this.stats?.get(id);
      const pri = (id === this.selectedId ? 100 : 0) + (id === this.hoverId ? 50 : 0) + (s?.avg ?? 0);
      return { id, p, pri };
    }).sort((a, b) => b.pri - a.pri);
    const placed = [];
    for (const it of items) {
      const el = it.p.el;
      el.classList.remove('mini');
      const r = el.getBoundingClientRect();
      const hit = placed.some((q) => r.left < q.right + 4 && r.right > q.left - 4 && r.top < q.bottom + 2 && r.bottom > q.top - 2);
      if (hit) {
        el.classList.add('mini');
        const r2 = el.getBoundingClientRect();
        placed.push(r2);
      } else placed.push(r);
    }
    for (const el of this.lmEls || []) {
      const r = el.getBoundingClientRect();
      el.style.opacity = this.walking || placed.some((q) => r.left < q.right && r.right > q.left && r.top < q.bottom && r.bottom > q.top) ? '0' : '1';
    }
  }
}
