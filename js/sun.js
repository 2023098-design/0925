// 성신여대(북위 37.59°, 동경 127.02°) 태양 위치 · 시간대 — three.js 없이 쓰는 작은 모듈 (웹 첫 화면에서도 사용)
export const LAT = 37.5912, LNG = 127.019;
const RAD = Math.PI / 180;

// 간단한 태양 위치 계산 (NOAA 근사) — 반환: 고도 · 방위각(북=0, 동=90) 도
export function sunPosition(date = new Date()) {
  const d = date.getTime() / 86400000 + 2440587.5 - 2451545.0;
  const g = (357.529 + 0.98560028 * d) * RAD;
  const q = 280.459 + 0.98564736 * d;
  const L = (q + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) * RAD;
  const e = (23.439 - 0.00000036 * d) * RAD;
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L));
  const dec = Math.asin(Math.sin(e) * Math.sin(L));
  const gmst = (18.697374558 + 24.06570982441908 * d) % 24;
  const lst = (gmst * 15 + LNG) * RAD;
  const ha = lst - ra;
  const lat = LAT * RAD;
  const alt = Math.asin(Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(ha));
  const az = Math.atan2(-Math.sin(ha), Math.tan(dec) * Math.cos(lat) - Math.sin(lat) * Math.cos(ha));
  return { alt: alt / RAD, az: ((az / RAD) + 360) % 360 };
}

export const TIME_PRESETS = [
  { key: 'live', label: '지금', emoji: '🕐' },
  { key: 'morning', label: '아침', emoji: '🌅', h: 7.5 },
  { key: 'noon', label: '낮', emoji: '☀️', h: 13 },
  { key: 'sunset', label: '노을', emoji: '🌇', h: 18.4 },
  { key: 'night', label: '밤', emoji: '🌙', h: 21.5 },
];
