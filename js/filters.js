// 지도 테마 4가지 (리얼 스트리트 · 파스텔 데이 · 미드나잇 네온 · 골든아워)
// 헤더 '테마' 메뉴 · 손바닥 스와이프(카메라) · F 키 · 터치디자이너 신호로 바꿉니다.
// web: 일반 웹 화면의 CSS 변수 / scene: 3D 지도의 재질·조명·후처리 값
export const FILTERS = [
  {
    key: 'real', name: '리얼 스트리트', emoji: '🏙️',
    web: { bg: '#f6f4ef', bg2: '#e7edf4', surface: '#ffffff', ink: '#1d2026', muted: '#6a6f78', line: '#e6e2da', accent: '#2f6fd6', accent2: '#f2a93b', glow: 'rgba(47,111,214,.16)' },
    scene: {
      sky: 'real', fog: '#c9dcec', fogNear: 1100, fogFar: 4200,
      hemi: ['#cfe0f5', '#6d665a', 1.05], sun: ['#fff3e0', 3.0, [0.5, 0.7, 0.4]], exposure: 0.95,
      ground: '#b7b1a8', base: '#34363c', rim: '#8f98a3', campus: '#cbc5b6', green: '#7fa968', bank: '#8fb27d',
      water: '#5c8aa8', roadMajor: '#3c3f44', roadMinor: '#77746e', path: '#a39c90',
      bld: '#ffffff', bldWarm: '#ffffff', bldFill: '#ffffff', bldTall: '#ffffff', bldCampus: '#ffffff',
      tree: '#5f9e4c', trunk: '#6d5140', station: '#00a5de', side: '#b4aca0', curb: '#cfcac2', roofx: '#f2f2f2', cross: '#efefe9',
      edges: 0, edgeColor: '#555', bloom: 0.1, grain: 0.02, vignette: 0.22, tint: [1, 1, 1], mode: 0, emissive: 0,
      flat: 0, win: 1, time: true,
    },
  },
  {
    key: 'pastel', name: '파스텔 데이', emoji: '🌸',
    web: { bg: '#fbf7fb', bg2: '#f1ecff', surface: '#ffffff', ink: '#1f1b2e', muted: '#6f6a80', line: '#ece6f2', accent: '#7b61ff', accent2: '#ff6f91', glow: 'rgba(123,97,255,.18)' },
    scene: {
      sky: ['#fde8ef', '#e6e1ff'], fog: '#f3e9f6', fogNear: 900, fogFar: 3200,
      hemi: ['#ffffff', '#e8def0', 1.7], sun: ['#fff6ee', 2.4, [0.5, 0.62, 0.6]], exposure: 1.0,
      ground: '#ece4dc', base: '#3b3552', rim: '#f6b9c9', campus: '#e7ddf3', green: '#cfe6c4', bank: '#bfe0b3',
      water: '#8fc9e8', roadMajor: '#ffffff', roadMinor: '#fbf7f2', path: '#f4d6de',
      bld: '#fbfaf8', bldWarm: '#f7e8df', bldFill: '#f2eff7', bldTall: '#dcd6ee', bldCampus: '#cbb8e8',
      tree: '#8cc48a', trunk: '#a47e62', station: '#4aa3ff',
      edges: 0, edgeColor: '#9b8fb8', bloom: 0, grain: 0.035, vignette: 0.22, tint: [1, 1, 1], mode: 0, emissive: 0,
    },
  },
  {
    key: 'neon', name: '미드나잇 네온', emoji: '🌃',
    web: { bg: '#0c0b1d', bg2: '#16133a', surface: '#15132c', ink: '#f3f0ff', muted: '#a49fc4', line: '#2a2650', accent: '#22e6ff', accent2: '#ff3cac', glow: 'rgba(34,230,255,.25)' },
    scene: {
      sky: ['#0b0820', '#1b0f3a'], fog: '#0d0a24', fogNear: 700, fogFar: 2600,
      hemi: ['#5a4bff', '#0a0716', 0.55], sun: ['#8fa0ff', 0.7, [0.3, 0.9, 0.2]], exposure: 1.1,
      ground: '#0f0d24', base: '#07061a', rim: '#ff3cac', campus: '#1a1540', green: '#0f2a2a', bank: '#0f2a2a',
      water: '#1a6dff', roadMajor: '#ff3cac', roadMinor: '#3a2f7a', path: '#22e6ff',
      bld: '#161433', bldWarm: '#1a1638', bldFill: '#14122c', bldTall: '#1e1a44', bldCampus: '#2b1f5c',
      tree: '#1ec9a0', trunk: '#20304a', station: '#22e6ff',
      edges: 0.9, edgeColor: '#22e6ff', bloom: 1.05, grain: 0.05, vignette: 0.45, tint: [1, 1, 1.05], mode: 0, emissive: 1,
    },
  },
  {
    key: 'golden', name: '골든아워', emoji: '🌇',
    web: { bg: '#fff5ec', bg2: '#ffe3d1', surface: '#ffffff', ink: '#3a1f1a', muted: '#8a655a', line: '#f6dccb', accent: '#ff7a45', accent2: '#c2417a', glow: 'rgba(255,122,69,.2)' },
    scene: {
      sky: ['#ffb07a', '#ff8fa3'], fog: '#ffc3a0', fogNear: 700, fogFar: 2800,
      hemi: ['#ffd9b8', '#6a3b5a', 0.9], sun: ['#ffb36b', 3.4, [0.85, 0.32, 0.25]], exposure: 1.05,
      ground: '#f6dcc6', base: '#4a2a3a', rim: '#ff7a45', campus: '#f2d0c8', green: '#d6d59a', bank: '#cfd08e',
      water: '#7fb0d6', roadMajor: '#fff0e2', roadMinor: '#fbe6d4', path: '#f7c9b8',
      bld: '#fff0e0', bldWarm: '#ffe2cc', bldFill: '#ffe9d8', bldTall: '#f6d2c4', bldCampus: '#f0bfc4',
      tree: '#a7b85a', trunk: '#8a5a3a', station: '#ff7a45',
      edges: 0, edgeColor: '#8a5a3a', bloom: 0.35, grain: 0.04, vignette: 0.35, tint: [1.04, 0.98, 0.94], mode: 0, emissive: 0,
    },
  },
];

// 모든 테마를 사실적으로: 실제 하늘 · 해 위치 · 사진 텍스처(리얼 스트리트와 같은 재질)를 쓰고
// 테마마다 시간대와 색감만 다르게 합니다.
//   리얼 스트리트 → 한낮 · 파스텔 데이 → 맑은 아침 · 미드나잇 네온 → 밤 거리 · 골든아워 → 해 질 녘
const REAL_SCENE = FILTERS[0].scene;
const LOOKS = {
  real: { time: 'noon' },
  pastel: { time: 'morning', post: { tint: [1.03, 0.99, 1.05], exposure: 1.08, bloom: 0.12, vig: 0.16 } },
  neon: { time: 'night', post: { tint: [0.98, 0.96, 1.08], bloom: 0.75, vig: 0.4, lit: '#ffb3e6', edge: 0.18 }, edges: 0.18, edgeColor: '#22e6ff' },
  golden: { time: 'sunset', post: { tint: [1.05, 0.99, 0.93], bloom: 0.3, vig: 0.3 } },
};
for (const f of FILTERS) {
  const look = LOOKS[f.key] || {};
  if (f.key !== 'real') f.scene = { ...REAL_SCENE, edges: look.edges ?? 0, edgeColor: look.edgeColor ?? REAL_SCENE.edgeColor };
  f.scene.time = look.time;
  f.scene.post = look.post || null;
}

// 새 역할(인도 · 연석 · 옥상 설비 · 횡단보도)과 파사드 값의 기본값 채우기
const EXTRA = {
  // 모든 테마가 사진 재질(flat 0)을 씀 — 색감은 LOOKS 의 시간대 · 후처리로
};
for (const f of FILTERS) {
  const s = f.scene;
  Object.assign(s, EXTRA[f.key] || {});
  s.side ??= s.path;
  s.curb ??= s.roadMinor;
  s.roofx ??= s.bldTall;
  s.cross ??= '#ffffff';
  s.flat ??= 1;
  s.win ??= 0;
  s.nightWin ??= 0;
}

// 일반 웹 화면에 필터 색을 입힙니다
export function applyWebFilter(index) {
  const f = FILTERS[index];
  const root = document.documentElement;
  for (const [k, v] of Object.entries(f.web)) root.style.setProperty(`--${k}`, v);
  root.dataset.filter = f.key;
  const dark = f.key === 'neon';
  root.dataset.tone = dark ? 'dark' : 'light';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', f.web.bg);
}
