/* ────────────────────────────────────────────────────────────
   친구와 같이 걷기 — 초대 링크로 같은 방에 들어온 친구의 캐릭터를 내 지도에 보여 줍니다.
   · 서버(kyj2.gsdisc.com)의 /api/mp 중계소로 위치를 주고받음 (받기: SSE · 보내기: POST)
   · 친구 위치는 부드럽게 따라가고, 머리 위에 이름표
   · 같은 실내(같은 매장)에 있거나 둘 다 바깥에 있을 때만 보임
   ──────────────────────────────────────────────────────────── */
import * as THREE from 'three';
import { makePerson, animPerson, OUTFITS } from './person.js';
import { sitRealPerson } from './realperson.js';

const params = new URLSearchParams(location.search);
// 중계소 주소 — ?mp= 로 바꿀 수 있음 (로컬 확인용)
const SERVER = (params.get('mp') || 'https://kyj2.gsdisc.com').replace(/\/$/, '');
const ROOM_RE = /^[a-z0-9]{4,12}$/;
const SEND_MS = 110;            // 움직일 때 보내는 간격 (초당 약 9번)
const BEAT_MS = 2500;           // 가만히 있어도 이만큼마다 '아직 있어요' 신호

const LS = {
  get(k, d) { try { return localStorage.getItem(k) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* 저장 불가 */ } },
};
const rid = (n) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join('');

// 탭마다 다른 사람 (같은 컴퓨터에서 창 두 개로도 같이 걸을 수 있게)
function myId() {
  try {
    let id = sessionStorage.getItem('mp_id');
    if (!id) { id = rid(10); sessionStorage.setItem('mp_id', id); }
    return id;
  } catch { return rid(10); }
}

// 머리 위 이름표 (실내에서도 보이도록 CSS 라벨 대신 스프라이트)
function nameTag(text) {
  const cv = document.createElement('canvas');
  const g = cv.getContext('2d');
  const font = '600 44px Pretendard, -apple-system, "Apple SD Gothic Neo", sans-serif';
  g.font = font;
  const w = Math.ceil(g.measureText(text).width) + 56;
  cv.width = w; cv.height = 80;
  g.font = font;
  g.fillStyle = 'rgba(20, 18, 40, .72)';
  g.beginPath(); g.roundRect(0, 4, w, 72, 36); g.fill();
  g.fillStyle = '#7ee0ff';
  g.beginPath(); g.arc(30, 40, 9, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#fff';
  g.textBaseline = 'middle';
  g.fillText(text, 46, 42);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  sp.scale.set(0.26 * (w / 80), 0.26, 1);
  sp.position.y = 2.05;
  sp.renderOrder = 20;
  return sp;
}

// 말풍선 — 흰 둥근 상자 + 아래 꼬리, 한 줄 14자 정도 · 최대 3줄
const BUBBLE_MS = 6000;
function bubbleSprite(text) {
  const font = '500 40px Pretendard, -apple-system, "Apple SD Gothic Neo", sans-serif';
  const g0 = document.createElement('canvas').getContext('2d');
  g0.font = font;
  const maxW = 560;
  const lines = [];
  let line = '';
  for (const ch of text) {
    if (g0.measureText(line + ch).width > maxW) { lines.push(line); line = ch; } else line += ch;
  }
  if (line) lines.push(line);
  if (lines.length > 3) { lines.length = 3; lines[2] = lines[2].slice(0, -1) + '…'; }
  const w = Math.ceil(Math.max(...lines.map((l) => g0.measureText(l).width))) + 56;
  const h = lines.length * 52 + 36;
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h + 22;
  const g = cv.getContext('2d');
  g.fillStyle = '#fff';
  g.strokeStyle = 'rgba(20, 18, 40, .18)';
  g.lineWidth = 3;
  g.beginPath(); g.roundRect(2, 2, w - 4, h - 4, 30); g.fill(); g.stroke();
  g.beginPath(); g.moveTo(w / 2 - 16, h - 4); g.lineTo(w / 2, h + 18); g.lineTo(w / 2 + 16, h - 4); g.closePath(); g.fill();
  g.font = font;
  g.fillStyle = '#1f1b2e';
  g.textBaseline = 'middle';
  lines.forEach((l, i) => g.fillText(l, 28, 18 + 26 + i * 52));
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  const s = 0.0042;
  sp.scale.set(cv.width * s, cv.height * s, 1);
  sp.center.set(0.5, 0);           // 아래 꼬리 끝이 머리 위에 오게
  sp.renderOrder = 21;
  return sp;
}

export class Friends {
  constructor(getMap, cb = {}) {
    this.getMap = getMap;       // 지도가 늦게 만들어질 수 있어 함수로 받음
    this.cb = cb;               // onJoin(name) · onLeave(name) · onChange() · onError(msg)
    this.id = myId();
    this.room = null;
    this.es = null;
    this.peers = new Map();     // id → { name, s, model, tag, cur, outfit }
    this.lastSent = 0;
    this.lastKey = '';
    this.prev = performance.now();
    this.loop = this.loop.bind(this);
  }
  get name() { return LS.get('mp_name', ''); }
  set name(v) { LS.set('mp_name', String(v).trim().slice(0, 12)); }
  get roomFromUrl() { const r = params.get('room'); return r && ROOM_RE.test(r) ? r : null; }
  newRoom() { return rid(6); }
  get count() { return this.peers.size + (this.room ? 1 : 0); }
  get people() { return [...this.peers.values()].map((p) => p.name); }

  // 초대 링크 — 웹사이트 안(iframe)에서 열었으면 그 사이트 주소로, 아니면 이 3D 지도 주소로
  inviteLink(room = this.room) {
    let base = location.origin + location.pathname;
    if (params.get('embed') === '1' && document.referrer) {
      try { base = new URL(document.referrer).origin + '/'; } catch { /* 그대로 */ }
    }
    return `${base}?room=${room}`;
  }

  join(room) {
    if (!ROOM_RE.test(room)) return false;
    this.leave(true);
    this.room = room;
    const q = new URLSearchParams({ room, id: this.id, name: this.name || '친구' });
    const es = new EventSource(`${SERVER}/api/mp/stream?${q}`);
    this.es = es;
    es.onmessage = (e) => { try { this.onMessage(JSON.parse(e.data)); } catch { /* 깨진 메시지 무시 */ } };
    es.onerror = () => { if (es.readyState === EventSource.CLOSED && this.es === es) this.cb.onError?.('친구 서버에 연결하지 못했어요'); };
    this.lastKey = '';
    this.startLoop();
    this.cb.onChange?.();
    return true;
  }
  leave(silent = false) {
    if (this.es) { this.es.close(); this.es = null; }
    for (const id of [...this.peers.keys()]) this.removePeer(id);
    const was = this.room;
    this.room = null;
    if (was && !silent) this.cb.onChange?.();
  }
  rename(name) {
    this.name = name;
    if (this.room) this.post({ name: this.name || '친구' });
  }

  onMessage(m) {
    if (m.t === 'hello') {
      for (const p of m.people) this.upsert(p.id, p.name, p.s);
      this.cb.onChange?.();
    } else if (m.t === 'join') {
      this.upsert(m.id, m.name, null);
      this.lastKey = '';           // 새로 온 친구가 내 위치를 바로 받도록 한 번 더 보냄
      this.cb.onJoin?.(m.name);
      this.cb.onChange?.();
    } else if (m.t === 'leave') {
      const p = this.peers.get(m.id);
      this.removePeer(m.id);
      if (p) { this.cb.onLeave?.(p.name); this.cb.onChange?.(); }
    } else if (m.t === 'move') {
      const p = this.peers.get(m.id) ?? this.upsert(m.id, '친구', null);
      p.s = m.s;
    } else if (m.t === 'name') {
      const p = this.peers.get(m.id);
      if (p) { p.name = m.name; this.dropModel(p); this.cb.onChange?.(); }
    } else if (m.t === 'chat') {
      const p = this.peers.get(m.id);
      if (p) { p.bubble = { text: m.text, until: performance.now() + BUBBLE_MS }; p.bubbleShown = null; }
      this.cb.onChat?.(m.name, m.text, false);
    }
  }

  // 채팅 보내기 — 내 머리 위에도 말풍선. 실패하면 이유를 돌려줌
  async say(text) {
    text = String(text).replace(/\s+/g, ' ').trim().slice(0, 80);
    if (!text || !this.room) return null;
    try {
      const r = await fetch(`${SERVER}/api/mp/chat`, {
        method: 'POST', headers: { 'Content-Type': 'text/plain' },
        body: JSON.stringify({ room: this.room, id: this.id, text }),
      });
      if (r.status === 429) return '조금 천천히 보내 주세요';
      if (!r.ok) return '메시지를 보내지 못했어요';
    } catch { return '메시지를 보내지 못했어요'; }
    this.myBubble = { text, until: performance.now() + BUBBLE_MS };
    this.myBubbleShown = null;
    this.cb.onChat?.(this.name || '친구', text, true);
    return null;
  }

  // 말풍선 달기 · 떼기 (model 위 y 높이에). 같은 말이면 다시 그리지 않음
  syncBubble(model, bubble, y, holder, key) {
    const live = bubble && performance.now() < bubble.until ? bubble : null;
    if (holder[key] && (!live || holder[key].userData.bubble !== live || holder[key].parent !== model)) {
      holder[key].removeFromParent();
      holder[key].material.map.dispose(); holder[key].material.dispose();
      holder[key] = null;
    }
    if (live && model && !holder[key]) {
      const sp = bubbleSprite(live.text);
      sp.position.y = y;
      sp.userData.bubble = live;
      model.add(sp);
      holder[key] = sp;
    }
    // 사라지기 직전 0.4초는 흐려지게
    if (holder[key]) holder[key].material.opacity = Math.min(1, (live.until - performance.now()) / 400);
  }
  upsert(id, name, s) {
    if (id === this.id) return null;
    let p = this.peers.get(id);
    if (!p) { p = { name, s, model: null, cur: null, outfit: -1 }; this.peers.set(id, p); }
    p.name = name ?? p.name;
    if (s) p.s = s;
    return p;
  }
  dropModel(p) {
    if (p.model) { p.model.removeFromParent(); p.model = null; }
    p.cur = null;
  }
  removePeer(id) {
    const p = this.peers.get(id);
    if (p) this.dropModel(p);
    this.peers.delete(id);
  }

  post(extra) {
    if (!this.room) return;
    fetch(`${SERVER}/api/mp/move`, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify({ room: this.room, id: this.id, ...extra }),
    }).catch(() => { /* 다음 신호에서 다시 시도 */ });
  }

  // 내 상태 보내기 (바뀌었을 때 · 그리고 가끔)
  sendMine(now) {
    const map = this.getMap();
    const w = map?.walker;
    const walking = !!(map?.walking && w);
    const s = walking
      ? { x: +w.pos.x.toFixed(2), y: +w.pos.y.toFixed(2), z: +w.pos.z.toFixed(2), yaw: +w.yaw.toFixed(2), sp: +w.speed.toFixed(1), r: w.roomId ?? null, o: w.outfitIndex, sit: !!w.seat, walk: true }
      : { x: 0, y: 0, z: 0, yaw: 0, sp: 0, r: null, o: 0, sit: false, walk: false };
    const key = JSON.stringify(s);
    const changed = key !== this.lastKey;
    if ((changed && now - this.lastSent >= SEND_MS) || now - this.lastSent >= BEAT_MS) {
      this.lastSent = now;
      this.lastKey = key;
      this.post({ s });
    }
  }

  stepAside(w, myRoom) {
    const crowded = (x, z) => [...this.peers.values()].some((p) => p.s?.walk && (p.s.r ?? null) === myRoom && Math.hypot(p.s.x - x, p.s.z - z) < 0.8);
    if (!crowded(w.pos.x, w.pos.z)) return;
    // 바라보는 방향의 오른쪽 · 왼쪽으로 1.2m 씩 넓혀 가며 빈 곳 찾기
    const rx = -Math.cos(w.yaw), rz = Math.sin(w.yaw);
    for (const d of [1.2, -1.2, 2.4, -2.4, 3.6, -3.6]) {
      const x = w.pos.x + rx * d, z = w.pos.z + rz * d;
      if (!w.blocked(x, z) && !crowded(x, z)) { w.pos.x = x; w.pos.z = z; w.snap = true; return; }
    }
  }

  // 혼자 걷는 중 — 서버로 보내지 않고 내 말풍선 · 기록에만
  sayLocal(text) {
    text = String(text).replace(/\s+/g, ' ').trim().slice(0, 80);
    if (!text) return null;
    this.myBubble = { text, until: performance.now() + BUBBLE_MS };
    this.cb.onChat?.(this.name || '나', text, true);
    this.startLoop();
    return null;
  }

  // 그리기 반복은 하나만 (혼자 ↔ 친구 방을 오가도 겹치지 않게)
  startLoop() {
    if (this.running) return;
    this.running = true;
    this.prev = performance.now();
    requestAnimationFrame(this.loop);
  }

  loop(now) {
    if (!this.room) {
      // 방이 없으면 내 말풍선만 그리고, 말풍선이 사라지면 멈춤
      const w = this.getMap()?.walker;
      if (w?.model) this.syncBubble(w.model, this.myBubble, 2.05, this, 'myBubbleSp');
      if (this.myBubble && now < this.myBubble.until + 100) requestAnimationFrame(this.loop);
      else this.running = false;
      return;
    }
    requestAnimationFrame(this.loop);
    const dt = Math.min(0.1, (now - this.prev) / 1000);
    this.prev = now;
    this.sendMine(now);
    const map = this.getMap();
    if (!map?.scene) return;
    const w = map.walker;
    const myRoom = map.walking && w ? (w.roomId ?? null) : null;
    // 걷기를 시작하거나 매장에 들어간 순간, 친구가 바로 그 자리에 있으면 옆으로 비켜 섬 (겹쳐 보이지 않게)
    const placeKey = map.walking ? `w:${myRoom}` : 'off';
    if (placeKey !== this.placeKey) { this.placeKey = placeKey; this.nudgeAt = now + 400; }
    if (this.nudgeAt && now > this.nudgeAt && w && map.walking) {
      this.nudgeAt = 0;
      this.stepAside(w, myRoom);
    }
    for (const p of this.peers.values()) {
      const s = p.s;
      // 친구가 걷고 있고, 같은 실내(또는 둘 다 바깥)에 있을 때만 보임
      const show = !!s && s.walk && (s.r ?? null) === myRoom && !!w;
      if (!show) { if (p.model) p.model.visible = false; p.cur = null; continue; }
      if (!p.model || p.outfit !== s.o) {
        this.dropModel(p);
        p.outfit = s.o;
        p.model = makePerson(OUTFITS[s.o % OUTFITS.length]);
        p.model.add(nameTag(p.name));
        map.scene.add(p.model);
      }
      const m = p.model;
      m.visible = true;
      // 받은 위치로 부드럽게 따라감 (멀리 떨어져 있으면 바로 이동)
      if (!p.cur || Math.hypot(s.x - p.cur.x, s.z - p.cur.z) > 8) p.cur = { x: s.x, y: s.y, z: s.z, yaw: s.yaw };
      const k = Math.min(1, dt * 10);
      p.cur.x += (s.x - p.cur.x) * k;
      p.cur.y += (s.y - p.cur.y) * k;
      p.cur.z += (s.z - p.cur.z) * k;
      p.cur.yaw += Math.atan2(Math.sin(s.yaw - p.cur.yaw), Math.cos(s.yaw - p.cur.yaw)) * Math.min(1, dt * 9);
      m.position.set(p.cur.x, p.cur.y, p.cur.z);
      m.rotation.y = p.cur.yaw;
      const amt = Math.min(1, s.sp / 1.5);
      animPerson(m, amt, dt, s.sp, s.sp > 2.3);
      if (s.sit) sitRealPerson(m, p.cur.y, 0.47, now / 1000);
      if (m.userData.shadow) m.userData.shadow.visible = !s.sit;
      this.syncBubble(m, p.bubble, 2.3, p, 'bubbleSp');     // 이름표 위에 말풍선
    }
    // 내 말풍선 (3인칭일 때 내 캐릭터 머리 위)
    if (w?.model) this.syncBubble(w.model, this.myBubble, 2.05, this, 'myBubbleSp');
  }
}
