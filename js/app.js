/* ────────────────────────────────────────────────────────────
   공부각 — 앱 본체
   구조는 과제 뼈대(W03_spec_kit)의 state → load() → render() 흐름을 그대로 따릅니다.
     statsOf / withStats : 평균 평점 · 리뷰 수 (리뷰 0개 → avg null)
     getVisible          : 검색 · 태그 · 분류 · 정렬 (원본 state.places 는 건드리지 않음)
     stateOf             : 'loading' | 'error' | 'empty' | 'list'
     cardHTML            : 카드 한 장 (photo null → 회색 일러스트 박스)
   ──────────────────────────────────────────────────────────── */
import { FILTERS, applyWebFilter } from './filters.js';
import { TIME_PRESETS, sunPosition } from './sun.js';
import { StreetSound } from './sound.js';
import { Ambience } from './ambience.js';

const isEmbeddedMap = new URLSearchParams(location.search).get('embed') === '1';

const LS = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* 저장 불가 환경 */ } },
};

let state = {
  loading: true,
  error: null,
  places: [],
  reviews: [],
  users: [],
  geo: null,
  keyword: '',
  onlyQuiet: false,
  openNow: false,
  favOnly: false,
  category: '전체',
  tags: [],
  sortBy: 'rating',
  mode: 'web',
  filter: LS.get('gbk_filter4', 0),
  selectedId: null,
  writing: false,
  user: LS.get('gbk_user', null),
  favs: LS.get('gbk_favs', []),
};

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const app = $('#app');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const CAT = {
  '스터디카페': { c: '#7b61ff', e: '📚' },
  '카페': { c: '#ff6f91', e: '☕' },
  '디저트카페': { c: '#ffb347', e: '🍧' },
};
const catOf = (p) => CAT[p.category] || { c: '#8a8aa0', e: '📍' };

/* ── 데이터 불러오기 ─────────────────────────────────────── */
async function load() {
  state.loading = true;
  state.error = null;
  render();
  try {
    const get = (u) => fetch(u, { cache: 'no-cache' }).then((r) => { if (!r.ok) throw new Error(`${u} ${r.status}`); return r.json(); });
    const [places, reviews, users, geo] = await Promise.all([
      get('./seed/places.json'), get('./seed/reviews.json'), get('./seed/users.json'), get('./data/geo.json'),
    ]);
    state.places = places;
    state.users = users;
    state.geo = geo;
    // 이 브라우저에서 쓴 리뷰를 시드 리뷰 뒤에 붙입니다
    state.reviews = [...reviews, ...LS.get('gbk_reviews', [])];
    withStats();
  } catch (e) {
    state.error = e.message;
  } finally {
    state.loading = false;
    render();
    renderStats();
    renderPick();
    renderHeroBoard();
    if (map) map.updateData(state.places, state.geo, statsMap);
    route();
  }
}

/* ── 평균 평점 · 리뷰 수 ───────────────────────────────────
   목록을 그릴 때마다 리뷰 전체를 훑지 않도록 한 번에 미리 계산해 둡니다 (W11). */
let statsMap = new Map();
function withStats() {
  statsMap = new Map(state.places.map((p) => [p.id, { count: 0, sum: 0, avg: null, dist: [0, 0, 0, 0, 0] }]));
  for (const r of state.reviews) {
    const s = statsMap.get(r.placeId);
    if (!s) continue;
    s.count += 1;
    s.sum += r.rating;
    s.dist[r.rating - 1] += 1;
  }
  for (const s of statsMap.values()) s.avg = s.count ? Math.round((s.sum / s.count) * 10) / 10 : null;
}
function statsOf(place) {
  return statsMap.get(place.id) || { count: 0, avg: null, dist: [0, 0, 0, 0, 0] };
}

/* ── 운영시간 ────────────────────────────────────────────── */
function openInfo(hours) {
  if (!hours) return { known: false, open: false, label: '운영시간 정보 없음' };
  const m = hours.match(/(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})/);
  if (!m) return { known: false, open: false, label: hours };
  const a = +m[1] * 60 + +m[2];
  const b = +m[3] * 60 + +m[4];
  if (a === 0 && b === 24 * 60) return { known: true, open: true, label: '24시간 운영' };
  const now = new Date();
  const t = now.getHours() * 60 + now.getMinutes();
  const open = b > a ? t >= a && t < b : t >= a || t < b;
  return { known: true, open, label: `${hours}` };
}

/* ── 보여줄 목록 계산 ────────────────────────────────────── */
function getVisible() {
  const keyword = state.keyword.trim().toLowerCase();
  const list = state.places.filter((place) => {
    if (keyword && !place.name.toLowerCase().includes(keyword)) return false;
    if (state.onlyQuiet && !place.tags.includes('조용함')) return false;
    if (state.category !== '전체' && place.category !== state.category) return false;
    if (state.tags.length && !state.tags.every((t) => place.tags.includes(t))) return false;
    if (state.openNow && !openInfo(place.hours).open) return false;
    if (state.favOnly && !state.favs.includes(place.id)) return false;
    return true;
  });
  const by = {
    // 평점이 null(리뷰 없음)인 공간은 항상 맨 뒤
    rating: (a, b) => nullLast(statsOf(a).avg, statsOf(b).avg) || statsOf(b).count - statsOf(a).count || a.name.localeCompare(b.name, 'ko'),
    count: (a, b) => statsOf(b).count - statsOf(a).count || nullLast(statsOf(a).avg, statsOf(b).avg) || a.name.localeCompare(b.name, 'ko'),
    name: (a, b) => a.name.localeCompare(b.name, 'ko'),
  }[state.sortBy];
  return [...list].sort(by);
}
function nullLast(a, b) {
  if (a === null && b === null) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return b - a;
}

/* ── 화면 상태 판별 ─────────────────────────────────────── */
function stateOf(visible) {
  if (state.loading) return 'loading';
  if (state.error) return 'error';
  if (visible.length === 0) return 'empty';
  return 'list';
}

/* ── 카드 한 장 (「캠퍼스 공간 리뷰」 디자인) ─────────────────
   photo 가 null 이면 깨진 이미지 대신 "이미지 준비 중", avg 가 null 이면 "아직 리뷰가 없어요". */
function photoHTML(place, cls = 'thumb') {
  if (!place.photo) return `<div class="noimg ${cls}">이미지 준비 중</div>`;
  return `<img class="${cls}" src="${esc(place.photo)}" alt="${esc(place.name)} 사진" loading="lazy" onerror="this.outerHTML='<div class=&quot;noimg ${cls}&quot;>이미지 준비 중</div>'">`;
}
function ratingHTML(avg, count) {
  if (avg === null) return '아직 리뷰가 없어요';
  return `<span class="metaRating">평점 ${avg.toFixed(1)}</span> · 리뷰 ${count}개`;
}
function cardHTML(place) {
  const { count, avg } = statsOf(place);
  return `
    <li class="card" tabindex="0" data-id="${place.id}" aria-label="${esc(place.name)} 상세 보기">
      ${photoHTML(place)}
      <div class="body">
        <p class="name">${esc(place.name)}</p>
        <p class="meta">${ratingHTML(avg, count)}</p>
        <div class="tags">${place.tags.map((t) => `<span class="tag">${esc(t)}</span>`).join('')}</div>
      </div>
    </li>`;
}

/* ── 그리기 ─────────────────────────────────────────────── */
function render() {
  const visible = getVisible();
  const view = stateOf(visible);

  if (view === 'loading') {
    app.innerHTML = '<div class="rstate">불러오는 중…</div>';
    return;
  }
  if (view === 'error') {
    app.innerHTML = `<div class="rstate">
        <strong>공간을 불러오지 못했어요</strong>
        잠시 후 다시 시도해 주세요
        <div><button type="button" id="retry">다시 시도</button></div>
      </div>`;
    $('#retry').onclick = () => load();
    return;
  }
  if (view === 'empty') {
    const searching = state.keyword.trim() !== '' || state.onlyQuiet;
    app.innerHTML = searching
      ? '<div class="rstate"><strong>찾는 공간이 없어요</strong>검색어를 지우거나 체크를 꺼 보세요</div>'
      : '<div class="rstate"><strong>아직 등록된 공간이 없어요</strong>잠시 후 다시 들러 주세요</div>';
    syncMapDim(visible);
    return;
  }

  app.innerHTML =
    `<p class="count">전체 ${state.places.length}개 중 ${visible.length}개 표시</p>
     <ul class="grid">${visible.map(cardHTML).join('')}</ul>`;
  syncMapDim(visible);
}

function renderStats() {
  const el = $('#heroStats');
  if (state.loading || state.error) { el.innerHTML = ''; return; }
  const rated = [...statsMap.values()].filter((s) => s.avg !== null);
  const avg = rated.length ? rated.reduce((a, s) => a + s.sum, 0) / rated.reduce((a, s) => a + s.count, 0) : null;
  const openCount = state.places.filter((p) => openInfo(p.hours).open).length;
  el.innerHTML = `
    <div class="stat"><b>${state.places.length}곳</b><span>추천 공간</span></div>
    <div class="stat"><b>${state.reviews.length}개</b><span>리뷰</span></div>
    <div class="stat"><b>★ ${avg ? avg.toFixed(1) : '-'}</b><span>평균 평점</span></div>
    <div class="stat"><b>${openCount}곳</b><span>지금 영업 중</span></div>`;
}

function renderPick() {
  const el = $('#pick');
  if (!state.places.length) { el.hidden = true; return; }
  const h = new Date().getHours();
  const pool = state.places.filter((p) => openInfo(p.hours).open && (statsOf(p).avg ?? 0) >= 4);
  const list = pool.length ? pool : state.places;
  const p = list[(new Date().getDate() + h) % list.length];
  const s = statsOf(p);
  const why = h >= 22 || h < 6 ? '늦은 밤에도 열려 있는' : h < 12 ? '아침 공부 시작하기 좋은' : '오후 공강에 들르기 좋은';
  el.hidden = false;
  el.innerHTML = `<span class="ico">${catOf(p).e}</span>
    <p><strong>오늘의 공부각 · ${esc(p.name)}</strong><br>${why} ${esc(p.category)} · ${s.avg ? `★ ${s.avg.toFixed(1)} · 리뷰 ${s.count}개` : '첫 리뷰를 남겨 주세요'}</p>
    <button class="btn sm" data-open="${p.id}">자세히 보기</button>`;
}

/* ── 히어로 보드 — 지금 열려 있는 공간 · 해 지는 시각 (3D 이미지 대신) ─── */
function renderHeroBoard() {
  const now = new Date();
  $('#hbClock').textContent = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const sun = sunState(now);
  $('#hbSun').textContent = sun;
  if (state.loading || state.error || !state.places.length) return;
  const rows = state.places.map((p) => ({ p, s: statsOf(p), o: openInfo(p.hours) }))
    .sort((a, b) => (b.o.open - a.o.open) || nullLast(a.s.avg, b.s.avg) || b.s.count - a.s.count);
  const open = rows.filter((r) => r.o.open);
  $('#hbList').innerHTML = rows.slice(0, 5).map(({ p, s, o }, i) => {
    const until = o.known && o.open ? (o.label === '24시간 운영' ? '24시간' : `~${p.hours.split('-')[1].trim()}`) : (o.known ? '영업 종료' : '시간 정보 없음');
    const w = s.avg === null ? 0 : (s.avg / 5) * 100;
    return `<li style="--c:${catOf(p).c};--i:${i}" data-open="${p.id}" tabindex="0">
      <span class="n">${catOf(p).e}</span>
      <span class="t"><b>${esc(p.name)}</b><small><em class="${o.open ? 'on' : ''}"></em>${esc(until)} · ${esc(p.category)}</small></span>
      <span class="r">${s.avg === null ? '<small>리뷰 없음</small>' : `<b>★ ${s.avg.toFixed(1)}</b><i style="--w:${w}%"></i>`}</span></li>`;
  }).join('');
  $('#hbFoot').innerHTML = `<span><b>${open.length}</b>곳 영업 중 · 24시간 <b>${rows.filter((r) => r.o.label === '24시간 운영').length}</b>곳</span>
    <button class="btn sm" data-go="map">🚶 거리 걸어서 찾아가기</button>`;
}
// 성신여대 기준 해 뜨고 지는 시각까지 (sky.js 의 태양 고도 계산 사용)
const sunPosFn = sunPosition;
function sunState(now) {
  if (!sunPosFn) return '';
  const alt = sunPosFn(now).alt;
  let t = new Date(now);
  const up = alt > -0.8;
  for (let m = 0; m < 24 * 60; m += 5) {
    t = new Date(now.getTime() + m * 60000);
    if ((sunPosFn(t).alt > -0.8) !== up) break;
  }
  const mins = Math.round((t - now) / 60000);
  const hh = Math.floor(mins / 60), mm = mins % 60;
  const left = hh ? `${hh}시간 ${mm}분` : `${mm}분`;
  return up ? `☀️ 해 지기까지 ${left}` : `🌙 해 뜨기까지 ${left}`;
}

/* ── 태그 · 분류 컨트롤 ─────────────────────────────────── */
function buildControls() {
  const cats = ['전체', ...new Set(state.places.map((p) => p.category))];
  $('#catSeg').innerHTML = cats.map((c) => `<button type="button" data-cat="${esc(c)}" aria-pressed="${state.category === c}">${c === '전체' ? '전체' : `${CAT[c]?.e || ''} ${esc(c)}`}</button>`).join('');
  const tags = [...new Set(state.places.flatMap((p) => p.tags))];
  $('#tagPick').innerHTML = tags.map((t) => `<label><input type="checkbox" value="${esc(t)}" ${state.tags.includes(t) ? 'checked' : ''}><span>${esc(t)}</span></label>`).join('');
  syncTagCount();
}
function syncTagCount() {
  const n = $('#tagN');
  n.textContent = state.tags.length;
  n.classList.toggle('on', state.tags.length > 0);
  $$('#tagPick input').forEach((i) => { i.checked = state.tags.includes(i.value); });
}
function clearFilters() {
  state.keyword = ''; state.tags = []; state.onlyQuiet = false; state.openNow = false; state.favOnly = false; state.category = '전체';
  $('#search').value = ''; $('#quiet').checked = false; $('#openNow').checked = false; $('#favOnly').checked = false;
  $$('#catSeg button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.cat === '전체'));
  syncTagCount();
  render();
}

/* ── 상세 시트 ───────────────────────────────────────────── */
const sheet = $('#sheet');
const sheetBody = $('#sheetBody');
function userName(userId) {
  const u = state.users.find((x) => x.id === userId);
  if (u) return u.nickname; // 탈퇴한 사용자는 null
  const mine = LS.get('gbk_localUsers', {})[userId];
  return mine ?? null;
}
function stars(n) { return '★'.repeat(n) + '☆'.repeat(5 - n); }

function openPlace(id, { push = true } = {}) {
  const place = state.places.find((p) => p.id === id);
  if (!place) { toast('없는 공간이에요'); return; }
  state.selectedId = id;
  renderSheet();
  sheet.classList.add('on');
  sheet.setAttribute('aria-hidden', 'false');
  $('#scrim').classList.add('on');
  if (push) {
    const h = `${state.mode === 'map' ? '#/map' : '#'}/place/${id}`;
    if (location.hash !== h) history.pushState(null, '', h);
  }
  if (map && state.mode === 'map') map.select(id, !map.walking);
  $$('.map-list li').forEach((li) => li.classList.toggle('sel', +li.dataset.id === id));
  setTimeout(() => $('#sheetClose').focus({ preventScroll: true }), 50);
}
function closeSheet({ push = true } = {}) {
  if (!sheet.classList.contains('on')) return;
  sheet.classList.remove('on');
  sheet.setAttribute('aria-hidden', 'true');
  $('#scrim').classList.remove('on');
  state.writing = false;
  const id = state.selectedId;
  state.selectedId = null;
  if (map) map.clearSelection();
  $$('.map-list li').forEach((li) => li.classList.remove('sel'));
  if (push) history.pushState(null, '', state.mode === 'map' ? '#/map' : '#/');
  const card = id && $(`.card[data-id="${id}"]`);
  if (card && state.mode === 'web') card.focus({ preventScroll: true });
}

function renderSheet() {
  const place = state.places.find((p) => p.id === state.selectedId);
  if (!place) return;
  const s = statsOf(place);
  const g = state.geo?.places.find((x) => x.id === place.id) || {};
  const oi = openInfo(place.hours);
  const reviews = state.reviews.filter((r) => r.placeId === place.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id - a.id);
  const fav = state.favs.includes(place.id);
  const ratingText = s.avg === null ? '아직 리뷰가 없어요' : `평점 ${s.avg.toFixed(1)} · 리뷰 ${s.count}개`;
  sheetBody.innerHTML = `
    <div class="detail">
      <button type="button" class="backBtn" data-back>← 목록</button>
      ${photoHTML(place, 'detailPhoto')}
      <h2>${esc(place.name)}</h2>
      <p class="rmeta">${esc(place.category)} · ${ratingText}</p>
      <div class="dActions">
        <button type="button" class="dbtn" data-fly="${place.id}">🧊 3D 맵에서 보기</button>
        <button type="button" class="dbtn" data-walkto="${place.id}">🚶 여기로 걸어가기</button>
        ${g.naver ? `<a class="dbtn" href="${esc(g.naver)}" target="_blank" rel="noopener">🗺 네이버지도</a>` : ''}
        <button type="button" class="dbtn" data-fav="${place.id}" aria-pressed="${fav}">${fav ? '♥ 북마크됨' : '♡ 북마크'}</button>
      </div>
      <nav class="detailTabs" aria-label="상세 정보"><button type="button" data-jump="detailInfo">정보</button><button type="button" data-jump="detailReviews">리뷰</button></nav>
      <section id="detailInfo" aria-label="공간 정보">
        <dl class="detailInfo">
          <dt>주소</dt><dd>${esc(place.address)}<button type="button" class="copy" data-copy="${esc(place.address)}">복사</button></dd>
          <dt>운영 시간</dt><dd class="${oi.known ? '' : 'muted'}">${oi.known ? `${esc(oi.label)} · ${oi.open ? '<b style="color:#16a34a">영업 중</b>' : '영업 종료'}` : '운영 시간 정보가 없어요'}</dd>
          ${g.floor ? `<dt>층</dt><dd>${esc(g.floor)}</dd>` : ''}
          ${walkInfo(place.id)}
          <dt>태그</dt><dd class="rtags">${place.tags.map((t) => `<span class="rtag">${esc(t)}</span>`).join('')}</dd>
        </dl>
      </section>
      <section id="detailReviews"><h3>리뷰 ${reviews.length}개</h3>
        ${reviews.length ? reviews.map(reviewHTML).join('') : '<p class="rnote">아직 리뷰가 없어요</p>'}
        ${state.writing ? writeHTML(place) : `<p class="rnote">${state.user ? '' : '로그인하면 리뷰를 남길 수 있어요. '}<button type="button" class="dbtn primary" data-write="${place.id}">✍️ 리뷰 쓰기</button></p>`}
        <p class="rnote" style="font-size:12px;color:var(--r-muted)">기본 리뷰는 서비스 시연용 예시 리뷰예요.</p>
      </section>
    </div>`;
  const ta = $('#reviewText', sheetBody);
  if (ta) ta.focus({ preventScroll: false });
}
function reviewHTML(r) {
  const name = userName(r.userId);
  const gone = name === null || name === undefined;
  const mine = typeof r.userId === 'string';
  return `<article class="reviewItem">
    <strong class="${gone ? 'gone' : ''}">${gone ? '탈퇴한 사용자' : esc(name)}</strong>${mine ? '<span class="mine">내 리뷰</span>' : '<span class="sample">예시</span>'}
    <p class="rmeta">평점 ${r.rating} · ${esc(r.createdAt)}</p>
    <p class="rtext">${esc(r.content)}</p>
    ${r.tags.length ? `<div class="rtags">${r.tags.map((t) => `<span class="rtag">${esc(t)}</span>`).join('')}</div>` : ''}
  </article>`;
}
function writeHTML(place) {
  return `<form class="write" id="writeForm">
    <h4>${esc(state.user?.nickname)}님의 리뷰</h4>
    <div class="starpick" role="radiogroup" aria-label="평점">
      ${[5, 4, 3, 2, 1].map((n) => `<input type="radio" name="rating" id="st${n}" value="${n}"><label for="st${n}" title="${n}점">★</label>`).join('')}
    </div>
    <textarea id="reviewText" placeholder="콘센트, 소음, 좌석, 머물기 좋은 시간대 등을 알려 주세요 (5자 이상)" maxlength="400"></textarea>
    <div class="tagpick" style="margin-top:10px">${place.tags.map((t) => `<label><input type="checkbox" name="rtag" value="${esc(t)}"><span>${esc(t)}</span></label>`).join('')}</div>
    <div class="row"><span class="err" id="writeErr"></span><span style="display:flex;gap:6px"><button type="button" class="btn sm" id="writeCancel">취소</button><button class="btn sm primary">등록</button></span></div>
  </form>`;
}
function submitReview(form) {
  const rating = +(form.querySelector('input[name=rating]:checked')?.value || 0);
  const content = form.querySelector('#reviewText').value.trim();
  const tags = [...form.querySelectorAll('input[name=rtag]:checked')].map((i) => i.value);
  const err = form.querySelector('#writeErr');
  if (!rating) { err.textContent = '별점을 골라 주세요'; return; }
  if (content.length < 5) { err.textContent = '내용을 5자 이상 적어 주세요'; return; }
  const mine = LS.get('gbk_reviews', []);
  const r = { id: Date.now(), placeId: state.selectedId, userId: state.user.id, rating, content, tags, createdAt: new Date().toISOString().slice(0, 10) };
  mine.push(r);
  LS.set('gbk_reviews', mine);
  state.reviews.push(r);
  withStats();
  state.writing = false;
  renderSheet(); render(); renderStats();
  if (map) map.updateData(state.places, state.geo, statsMap);
  toast('리뷰가 등록됐어요 ✨');
  if (cafePanel.id) renderCafePanel();   // 매장 안 리뷰 창도 새로
}

/* ── 로그인 ─────────────────────────────────────────────── */
function syncLogin() {
  $('#btnLogin').textContent = state.user ? `${state.user.nickname} · 로그아웃` : '로그인';
  $('#profileButton').classList.toggle('loggedIn', !!state.user);
  renderProfile();
}

/* ── 프로필 패널 (북마크) ───────────────────────────────── */
function renderProfile() {
  $('#panelUser').innerHTML = state.user
    ? `<strong>${esc(state.user.nickname)}님</strong><span>이 브라우저에 로그인되어 있어요</span>`
    : '<strong>로그인하지 않았어요</strong><span>로그인 버튼을 눌러 닉네임으로 로그인하세요</span>';
  const saved = state.favs.map((id) => state.places.find((p) => p.id === id)).filter(Boolean);
  $('#panelBookmark').innerHTML = saved.length
    ? `<ul class="bmList">${saved.map((p) => `<li data-open="${p.id}" tabindex="0">${photoHTML(p, 'bmPhoto')}<span><b>${esc(p.name)}</b><small>${esc(p.category)} · ${ratingHTML(statsOf(p).avg, statsOf(p).count).replace(/<[^>]+>/g, '')}</small></span></li>`).join('')}</ul>`
    : '<div class="rstate" style="padding:40px 16px"><strong>아직 북마크한 공간이 없어요</strong>공간 상세에서 ♡ 북마크를 눌러 보세요</div>';
}
function setPanel(open) {
  document.body.classList.toggle('panelOpen', open);
  $('#profilePanel').inert = !open;
  $('#profileButton').setAttribute('aria-expanded', open);
  if (open) { renderProfile(); $('#panelClose').focus(); }
}

/* ── 정렬 드롭다운 (숨긴 select 와 같이 움직임) ───────────── */
function buildSortMenu() {
  const sel = $('#sort'), box = $('#sortBox'), btn = $('#sortButton'), menu = $('#sortMenu');
  const opts = [...sel.options];
  let active = 0;
  const paint = () => {
    btn.textContent = sel.selectedOptions[0].textContent;
    menu.innerHTML = opts.map((o, i) => `<div role="option" id="sortOpt${i}" data-value="${o.value}" aria-selected="${o.value === sel.value}" class="${i === active ? 'active' : ''}">${o.textContent}</div>`).join('');
    menu.setAttribute('aria-activedescendant', `sortOpt${active}`);
  };
  const open = (on) => { box.classList.toggle('open', on); btn.setAttribute('aria-expanded', on); if (on) { active = sel.selectedIndex; paint(); menu.focus(); } };
  const choose = (v) => { sel.value = v; sel.dispatchEvent(new Event('change')); paint(); open(false); btn.focus(); };
  btn.addEventListener('click', () => open(!box.classList.contains('open')));
  menu.addEventListener('click', (e) => { const o = e.target.closest('[role=option]'); if (o) choose(o.dataset.value); });
  menu.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); active = (active + (e.key === 'ArrowDown' ? 1 : -1) + opts.length) % opts.length; paint(); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(opts[active].value); }
    else if (e.key === 'Escape') { e.stopPropagation(); open(false); btn.focus(); }
  });
  document.addEventListener('click', (e) => { if (!box.contains(e.target)) open(false); });
  paint();
}
function openLogin(after) {
  const dlg = $('#loginDlg');
  if (state.user) {
    if (confirmLogout()) { state.user = null; LS.set('gbk_user', null); syncLogin(); toast('로그아웃했어요'); }
    return;
  }
  $('#nickInput').value = '';
  dlg.showModal();
  dlg.onclose = () => {
    if (dlg.returnValue !== 'ok') return;
    const nick = $('#nickInput').value.trim().slice(0, 12);
    if (nick.length < 2) return;
    const id = `local-${Date.now().toString(36)}`;
    state.user = { id, nickname: nick };
    LS.set('gbk_user', state.user);
    const lu = LS.get('gbk_localUsers', {}); lu[id] = nick; LS.set('gbk_localUsers', lu);
    syncLogin();
    toast(`반가워요, ${nick}님!`);
    if (after) after();
  };
}
function confirmLogout() {
  // 브라우저 confirm 대신 한 번 더 누르면 로그아웃
  const b = $('#btnLogin');
  if (b.dataset.arm) { delete b.dataset.arm; return true; }
  b.dataset.arm = '1'; b.textContent = '한 번 더 누르면 로그아웃';
  setTimeout(() => { delete b.dataset.arm; syncLogin(); }, 2500);
  return false;
}

/* ── 저장(♥) ─────────────────────────────────────────────── */
function toggleFav(id) {
  const i = state.favs.indexOf(id);
  if (i >= 0) state.favs.splice(i, 1); else state.favs.push(id);
  LS.set('gbk_favs', state.favs);
  toast(i >= 0 ? '북마크를 해제했어요' : '♥ 북마크했어요');
  renderProfile();
  render();
  if (state.selectedId === id) renderSheet();
}

/* ── 성신여대 정문 → 공간 도보 거리 (data/routes.json, tools/build_routes.py 로 생성) ── */
let routeData = null;
fetch('./data/routes.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).then((d) => {
  routeData = d;
  if (state.selectedId && sheet.classList.contains('on')) renderSheet();
}).catch(() => {});
function walkInfo(id) {
  const r = routeData?.routes[String(id)];
  if (!r) return '';
  return `<dt>가는 길</dt><dd>${esc(routeData.start.name)}에서 도보 ${r.minutes}분 · ${r.meters}m</dd>`;
}

/* ── 웹 ↔ 3D 모드 ────────────────────────────────────────── */
let map = null;
let mapLoading = null;
async function ensureMap() {
  if (map) return map;
  if (mapLoading) return mapLoading;
  mapLoading = (async () => {
    const { Map3D } = await import('./map3d.js');
    const m = new Map3D($('#map3d'), {
      onSelect: (id) => (id ? openPlace(id) : closeSheet()),
      onHover: (id) => $$('.map-list li').forEach((li) => li.classList.toggle('hand-hover', +li.dataset.id === id)),
      onProgress: (p, msg) => { $('#loaderBar').style.width = `${Math.round(p * 100)}%`; if (msg) $('#loaderMsg').textContent = msg; },
    });
    await m.init(state.places, state.geo, statsMap, state.filter);
    $('#mapLoader').classList.add('done');
    map = m;
    if (m.filter !== state.filter) m.setFilter(state.filter, false);
    m.setActive(state.mode === 'map');
    syncTimeDock();
    return m;
  })().catch((e) => {
    console.error(e);
    $('#loaderMsg').textContent = `3D 지도를 불러오지 못했어요 (${e.message}). 새로고침해 주세요.`;
    mapLoading = null;
  });
  return mapLoading;
}
async function setMode(mode, { push = true } = {}) {
  if (isEmbeddedMap) mode = 'map';
  if (mode === state.mode) return;
  state.mode = mode;
  document.body.classList.toggle('mode-map', mode === 'map');
  document.body.classList.toggle('mode-web', mode === 'web');
  $$('.mode-toggle button').forEach((b) => b.setAttribute('aria-selected', b.dataset.mode === mode));
  $('#navHome').toggleAttribute('aria-current', mode === 'web');
  if (mode === 'web') $('#navHome').setAttribute('aria-current', 'page');
  $('#nav3dMap').toggleAttribute('aria-current', mode === 'map');
  if (mode === 'map') $('#nav3dMap').setAttribute('aria-current', 'page');
  if (push) {
    const sel = state.selectedId ? `/place/${state.selectedId}` : '';
    history.pushState(null, '', mode === 'map' ? `#/map${sel}` : `#${sel || '/'}`);
  }
  sendTD({ type: 'state', mode });
  if (mode === 'map') {
    renderMapList();
    const m = await ensureMap();
    if (!m) return;
    m.setActive(true);
    if (state.selectedId) m.select(state.selectedId, true);
    if (!LS.get('gbk_mapIntro', false)) { LS.set('gbk_mapIntro', true); toast('←↑↓→ 이동 · Q/E 회전 · F 필터 · ✋ 손 제스처도 돼요'); }
  } else if (map) {
    if (map.walking) toggleWalk(false);
    map.setActive(false);
  }
}

function renderMapList() {
  const kw = ($('#mapSearch').value || '').trim().toLowerCase();
  const list = state.places.filter((p) => !kw || p.name.toLowerCase().includes(kw));
  $('#mapCount').textContent = `${list.length}곳`;
  $('#mapList').innerHTML = list.map((p) => {
    const s = statsOf(p);
    return `<li data-id="${p.id}" class="${state.selectedId === p.id ? 'sel' : ''}" style="--c:${catOf(p).c}" tabindex="0">
      <span class="n">${p.id === 12 ? '📚' : catOf(p).e}</span><span><b>${esc(p.name)}</b><small>${esc(p.category)} · 리뷰 ${s.count}</small></span>
      <span class="r">${s.avg === null ? '<small>–</small>' : `<span style="color:#ffb400">★</span>${s.avg.toFixed(1)}`}</span></li>`;
  }).join('');
  if (map) map.setDim(kw ? list.map((p) => p.id) : null);
}
function syncMapDim(visible) {
  if (map && state.mode === 'web') map.setDim(visible.length === state.places.length ? null : visible.map((p) => p.id));
}

/* ── 지도 디자인 필터 ─────────────────────────────────────── */
/* ── 테마 메뉴 (헤더 오른쪽 위 · TD 옆) ──────────────────── */
function buildFilterDock() {
  const box = $('#themeBox'), btn = $('#btnTheme'), menu = $('#themeMenu');
  let active = state.filter;
  const paint = () => {
    menu.innerHTML = FILTERS.map((f, i) => `<span role="option" id="themeOpt${i}" data-theme="${i}" aria-selected="${i === state.filter}" class="${i === active ? 'active' : ''}"><span class="e">${f.emoji}</span>${f.name}</span>`).join('');
    menu.setAttribute('aria-activedescendant', `themeOpt${active}`);
  };
  const open = (on) => { box.classList.toggle('open', on); btn.setAttribute('aria-expanded', on); if (on) { active = state.filter; paint(); menu.focus(); } };
  const choose = (i) => { setFilter(i, { dir: i > state.filter ? 1 : -1 }); open(false); btn.focus(); };
  btn.addEventListener('click', () => open(!box.classList.contains('open')));
  menu.addEventListener('click', (e) => { const o = e.target.closest('[data-theme]'); if (o) choose(+o.dataset.theme); });
  menu.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); active = (active + (e.key === 'ArrowDown' ? 1 : -1) + FILTERS.length) % FILTERS.length; paint(); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(active); }
    else if (e.key === 'Escape') { e.stopPropagation(); open(false); btn.focus(); }
  });
  document.addEventListener('click', (e) => { if (!box.contains(e.target)) open(false); });
  paint();
  buildFilterDock.paint = paint;
}
function setFilter(i, { dir = 1, source = 'ui', silent = false } = {}) {
  const n = FILTERS.length;
  i = ((i % n) + n) % n;
  if (i === state.filter && source !== 'init') return;
  state.filter = i;
  LS.set('gbk_filter4', i);
  document.body.classList.toggle('real', FILTERS[i].key === 'real');
  const f = FILTERS[i];
  if (source !== 'init') {
    const w = $('#wipe');
    w.style.background = f.web.accent;
    w.style.setProperty('--x', dir > 0 ? '100%' : '0%');
    w.classList.remove('go'); void w.offsetWidth; w.classList.add('go');
    setTimeout(() => applyWebFilter(i), 180);
  } else applyWebFilter(i);
  $('#btnTheme').title = `지도 테마: ${f.name} (F)`;
  buildFilterDock.paint?.();
  if (map) map.setFilter(i, source !== 'init');
  if (!silent && source !== 'init') pop(f.emoji, `${f.name}${source === 'gesture' ? ' · 스와이프' : source === 'td' ? ' · TouchDesigner' : ''}`);
  if (source !== 'td') sendTD({ type: 'filter', index: i, key: f.key, name: f.name });
}

/* ── 알림 ─────────────────────────────────────────────── */
let toastT;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('on');
  clearTimeout(toastT);
  toastT = setTimeout(() => t.classList.remove('on'), 2200);
}
let popT;
function pop(emoji, text) {
  const p = $('#gesturePop');
  $('.e', p).textContent = emoji;
  $('.t', p).textContent = text;
  p.classList.add('on');
  clearTimeout(popT);
  popT = setTimeout(() => p.classList.remove('on'), 1300);
}

/* ── 뽀모도로 ─────────────────────────────────────────── */
const pomo = { left: 25 * 60, running: false, t: null, phase: 'focus' };
function pomoTick() {
  pomo.left -= 1;
  if (pomo.left <= 0) {
    pomo.phase = pomo.phase === 'focus' ? 'break' : 'focus';
    pomo.left = (pomo.phase === 'focus' ? 25 : 5) * 60;
    toast(pomo.phase === 'focus' ? '🍅 다시 집중할 시간!' : '☕ 5분 쉬어 가요');
  }
  drawPomo();
}
function drawPomo() {
  const m = String(Math.floor(pomo.left / 60)).padStart(2, '0');
  const s = String(pomo.left % 60).padStart(2, '0');
  $('#pomoTime').textContent = `${pomo.phase === 'break' ? '☕' : ''}${m}:${s}`;
  $('#btnPomo').classList.toggle('running', pomo.running);
}
function togglePomo() {
  pomo.running = !pomo.running;
  clearInterval(pomo.t);
  if (pomo.running) pomo.t = setInterval(pomoTick, 1000);
  drawPomo();
  toast(pomo.running ? '🍅 25분 집중 시작' : '⏸ 일시정지');
}

/* ── 손 제스처 / TouchDesigner 입력 → 화면 조작 ──────────── */
let gestures = null;
async function toggleCamera() {
  const btn = $('#btnCam');
  if (gestures?.running) {
    gestures.stop();
    btn.setAttribute('aria-pressed', 'false');
    $('#hud').classList.remove('on');
    document.body.classList.remove('gesture-on');
    cursor.classList.remove('on');
    return;
  }
  btn.setAttribute('aria-pressed', 'true');
  $('#hud').classList.add('on');
  document.body.classList.add('gesture-on');
  $('#hudPose').textContent = '카메라 준비 중…';
  try {
    const { HandGestures } = await import('./gestures.js');
    gestures = gestures || new HandGestures({ video: $('#camVideo'), canvas: $('#camCanvas'), onEvent: onInput, onStatus: (s) => { $('#hudPose').textContent = s; } });
    await gestures.start();
    toast('✋ 손 제스처 켜짐 — 손바닥을 좌우로 휙 넘기면 필터가 바뀌어요');
  } catch (e) {
    console.error(e);
    $('#hudPose').textContent = '카메라를 켤 수 없어요';
    toast(`카메라를 켤 수 없어요: ${e.message}`);
    btn.setAttribute('aria-pressed', 'false');
    setTimeout(() => { $('#hud').classList.remove('on'); document.body.classList.remove('gesture-on'); }, 2500);
  }
}

let td = null;
async function toggleTD() {
  const btn = $('#btnTD');
  if (td?.enabled) { td.disconnect(); btn.setAttribute('aria-pressed', 'false'); return; }
  const { TDBridge } = await import('./td-bridge.js');
  const url = new URLSearchParams(location.search).get('td') || 'ws://localhost:9980';
  td = td || new TDBridge(url, {
    onEvent: (e) => onInput({ ...e, source: 'td' }),
    onStatus: (on) => {
      $('#tdDot').classList.toggle('on', on);
      btn.setAttribute('aria-pressed', String(td.enabled));
      if (on) { toast('🎛 TouchDesigner 연결됨'); sendTD({ type: 'hello', mode: state.mode, filter: state.filter, filters: FILTERS.map((f) => f.name) }); }
    },
  });
  td.connect();
  btn.setAttribute('aria-pressed', 'true');
  toast(`TouchDesigner 연결 시도 중… (${url})`);
}
function sendTD(msg) { if (td?.open) td.send(msg); }

const cursor = $('#handCursor');
const hover = { el: null, x: 0, y: 0 };
function hoverTarget(x, y) {
  const el = document.elementFromPoint(x, y);
  if (!el) return null;
  return el.closest('.card, .map-list li, .hb-list li, button, a, .pin-label, input, select, label') || el;
}
function onInput(e) {
  const W = innerWidth, H = innerHeight;
  switch (e.type) {
    case 'cursor': {
      hover.x = e.x * W; hover.y = e.y * H;
      cursor.style.transform = `translate(${hover.x}px, ${hover.y}px)`;
      cursor.classList.toggle('on', e.visible !== false);
      const t = hoverTarget(hover.x, hover.y);
      if (t !== hover.el) {
        hover.el?.classList?.remove('hand-hover');
        hover.el = t;
        if (t && (t.matches('.card, .map-list li'))) t.classList.add('hand-hover');
      }
      if (map && state.mode === 'map' && t?.tagName === 'CANVAS') map.hoverAt(hover.x, hover.y);
      break;
    }
    case 'pinchstart': cursor.classList.add('pinch'); break;
    case 'joy':
      if (map?.walking) map.walker.setJoy(e.x || 0, e.y || 0);
      break;
    case 'turn':
      if (map?.walking) map.walker.turn(-(e.dx || 0) * 3, (e.dy || 0) * 1.5);
      break;
    case 'walk':
      if (e.action === 'exit' || e.on === false) toggleWalk(false);
      else if (e.action === 'enter' || e.on === true) toggleWalk(true);
      else toggleWalk();
      break;
    case 'view':
      toggleView(e.mode === 'first' || e.mode === 'third' ? e.mode : undefined);
      break;
    case 'jump':
      map?.walker?.jump();
      break;
    case 'target':
      nextTarget(e.dir === -1 ? -1 : 1);
      break;
    case 'autowalk':
      toggleAuto();
      break;
    case 'pinchmove':
      if (map?.walking && !hover.el?.closest('.sheet, .walk-bar')) { map.walker.turn(-e.dx * 4, (map.walker.view === 'first' ? -1 : 1) * e.dy * 2); break; }
      if (state.mode === 'map' && hover.el?.tagName === 'CANVAS' || state.mode === 'map' && !hover.el?.closest('.map-side, .sheet')) map?.panScreen(e.dx, e.dy);
      else {
        const sc = hover.el?.closest('.sheet-scroll, .map-list');
        if (sc) sc.scrollBy(0, -e.dy * H * 1.4); else window.scrollBy(0, -e.dy * H * 1.4);
      }
      break;
    case 'pinchend':
      cursor.classList.remove('pinch');
      if (!e.moved) {
        const t = hoverTarget(hover.x, hover.y);
        if (state.mode === 'map' && (!t || t.tagName === 'CANVAS')) map?.clickAt(hover.x, hover.y);
        else if (t) { t.focus?.({ preventScroll: true }); t.click(); }
      }
      break;
    case 'fist':
      cursor.classList.add('fist');
      clearTimeout(onInput.ft); onInput.ft = setTimeout(() => cursor.classList.remove('fist'), 200);
      if (map?.walking) map.walker.turn(-e.dx * 4, e.dy * 2);
      else if (state.mode === 'map') map?.rotateBy(e.dx * Math.PI * 1.2, e.dy * 1.2);
      break;
    case 'zoom':
      if (state.mode === 'map') map?.zoomBy(e.scale);
      break;
    case 'swipe':
      setFilter(state.filter + (e.dir === 'right' ? 1 : -1), { dir: e.dir === 'right' ? 1 : -1, source: e.source === 'td' ? 'td' : 'gesture' });
      break;
    case 'filter':
      if (typeof e.index === 'number') setFilter(e.index, { source: 'td', dir: e.dir === 'left' ? -1 : 1 });
      break;
    case 'hold':
      if (e.pose === 'victory') { pop('✌️', state.mode === 'web' ? '3D 지도로' : '웹으로'); setMode(state.mode === 'web' ? 'map' : 'web'); }
      if (e.pose === 'thumbs') {
        if (map?.walking) toggleView();
        else if (state.mode === 'map' && map) { const id = map.next(1); if (id) openPlace(id); pop('👍', '다음 공간'); } else { pop('👍', '좋아요!'); }
      }
      break;
    case 'mode':
      setMode(e.mode === 'map' ? 'map' : 'web');
      break;
    case 'key':
      // TouchDesigner 가 키 입력을 흉내 낼 때 — { type:'key', key:'ArrowLeft' }
      document.dispatchEvent(new KeyboardEvent('keydown', { key: e.key, bubbles: true }));
      break;
    case 'time':
      setTime(e.key || 'next');
      break;
    case 'outfit':
      changeOutfit();
      break;
    case 'photo':
      togglePhoto();
      break;
    case 'pose':
      if (e.source === 'td') $('#hudSrc').textContent = 'TouchDesigner';
      break;
    default: break;
  }
}

/* ── 키보드 ─────────────────────────────────────────────── */
const held = new Set();
// 한글 자판 상태여도 영어 단축키로 읽기: 'ㅎ'(또는 조합 중 'Process')를 눌렀으면 키보드 자리(KeyG)를 보고 'g'로
// Shift 를 누른 채면 대문자 (예: Shift+F = 'F')
function keyOf(e) {
  const k = e.key;
  if ((k === 'Process' || /^[ㄱ-ㆎ가-힣]$/.test(k)) && /^Key[A-Z]$/.test(e.code ?? '')) {
    const letter = e.code.slice(3);
    return e.shiftKey ? letter : letter.toLowerCase();
  }
  return k;
}
function onKey(e) {
  const tag = (e.target.tagName || '').toLowerCase();
  const typing = ['input', 'textarea', 'select'].includes(tag) || e.target.isContentEditable;
  if ($('#friendDlg')?.open) return;   // 친구 창이 열려 있으면 지도 단축키는 쉼 (Esc 는 창이 알아서 닫음)
  if (e.key === 'Escape') {
    if (typing) { e.target.blur(); return; }
    if (document.body.classList.contains('panelOpen')) { setPanel(false); return; }
    if (!$('#guidePanel').hidden) { openGuide(false); return; }
    if (!$('#keyGuide').hidden) { $('#keyGuide').hidden = true; $('#btnKeys').setAttribute('aria-expanded', 'false'); return; }
    if ($('#tagDD').classList.contains('open')) { $('#tagDD').classList.remove('open'); return; }
    if (sheet.classList.contains('on')) { closeSheet(); return; }
    if (document.body.classList.contains('photo')) { togglePhoto(false); return; }
    if (map?.walking) { toggleWalk(false); return; }
    if (map?.touring) { map.stopTour(); $('#btnTour').setAttribute('aria-pressed', 'false'); }
    return;
  }
  if (typing || e.metaKey || e.ctrlKey || e.altKey) return;
  const k = keyOf(e);
  if (k === 'm' || k === 'M') { setMode(state.mode === 'web' ? 'map' : 'web'); return; }
  // 걷기 모드에서 Enter = 채팅 입력 (혼자여도 됨). 가게 창은 열지 않음
  if (k === 'Enter' && map?.walking) { e.preventDefault(); held.clear(); $('#chatInput').focus(); return; }
  // 매장 안에서는 F = 의자에 앉기 · 일어나기, R = 메뉴 · 게시판 창
  if ((k === 'f' || k === 'F') && map?.walking && map.walker.room) { map.walker.toggleSeat(); return; }
  if ((k === 'r' || k === 'R') && map?.walking && map.walker.room) { openCafePanel(); return; }
  if ((k === 'p' || k === 'P') && map?.walking && map.walker.room && map.walker.boardNear) { openBoard(); return; }   // 게시판 앞에서만
  if (k === 'f' || k === 'F') { setFilter(state.filter + (e.shiftKey ? -1 : 1), { dir: e.shiftKey ? -1 : 1, source: 'key' }); return; }
  if (k === 'c' || k === 'C') { toggleCamera(); return; }
  if (k === '?') { $('#helpDlg').showModal(); return; }
  if (k === '/') { e.preventDefault(); (state.mode === 'map' ? $('#mapSearch') : $('#search')).focus(); if (state.mode === 'web') $('#list').scrollIntoView({ behavior: 'smooth' }); return; }

  if (state.mode === 'web') {
    const cards = $$('.card');
    const idx = cards.indexOf(document.activeElement);
    if (['ArrowRight', 'ArrowDown', 'j', 'J'].includes(k) && cards.length && !sheet.classList.contains('on')) {
      if (idx >= 0 || ['j', 'J'].includes(k)) { e.preventDefault(); cards[Math.min(cards.length - 1, idx + 1)].focus(); }
    } else if (['ArrowLeft', 'ArrowUp', 'k', 'K'].includes(k) && cards.length && !sheet.classList.contains('on')) {
      if (idx >= 0 || ['k', 'K'].includes(k)) { e.preventDefault(); cards[Math.max(0, idx - 1)].focus(); }
    } else if (k === 'Enter' && idx >= 0) {
      openPlace(+cards[idx].dataset.id);
    }
    return;
  }
  // 3D 지도
  if (!map) return;
  if (document.body.classList.contains('photo') && k === 'Enter') { savePhoto(); return; }
  if (k === 'g' || k === 'G') { toggleWalk(); return; }
  if (map.walking) {
    const w = map.walker;
    const walkKeys = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'w', 'a', 's', 'd', 'W', 'A', 'S', 'D', 'q', 'e', 'Q', 'E', 'Shift', 'PageUp', 'PageDown'];
    if (walkKeys.includes(k)) { e.preventDefault(); held.add(k.length === 1 ? k.toLowerCase() : k); return; }
    if (k === ' ') { e.preventDefault(); w.jump(); return; }
    if (k === 'v' || k === 'V') { toggleView(); return; }
    if (k === 'n' || k === 'N') { toggleAuto(); return; }
    if (k === 'Tab') { e.preventDefault(); nextTarget(e.shiftKey ? -1 : 1); return; }
    if (k === 'o' || k === 'O') { changeOutfit(); return; }
    if (k === 'i' || k === 'I') { toggleRoom(); return; }
    if (k === 'k' || k === 'K') { togglePhoto(); return; }
    if (k === 'b' || k === 'B') { toggleSound(); return; }
    return;
  }
  if (k === 'k' || k === 'K') { togglePhoto(); return; }
  const movement = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'w', 'a', 's', 'd', 'W', 'A', 'S', 'D', 'q', 'e', 'Q', 'E', 'z', 'x', 'Z', 'X', '+', '-', '=', 'PageUp', 'PageDown'];
  if (movement.includes(k)) { e.preventDefault(); held.add(k.length === 1 ? k.toLowerCase() : k); map.stopTour(); $('#btnTour').setAttribute('aria-pressed', 'false'); return; }
  if (k === 'Tab') { e.preventDefault(); const id = map.next(e.shiftKey ? -1 : 1); if (id) openPlace(id); return; }
  if (k === ' ') { e.preventDefault(); toggleTour(); return; }
  if (k === 'h' || k === 'H' || k === 'r' || k === 'R' || k === 'Home') { map.reset(); return; }
  if (k === 'u' || k === 'U') { map.topView(); return; }
}
function keyLoop() {
  if (map?.walking) {
    const w = map.walker;
    const f = (held.has('ArrowUp') || held.has('w') ? 1 : 0) - (held.has('ArrowDown') || held.has('s') ? 1 : 0);
    const r = (held.has('d') ? 1 : 0) - (held.has('a') ? 1 : 0);
    w.setInput(r, f, held.has('Shift'));
    const turn = (held.has('ArrowLeft') || held.has('q') ? 1 : 0) - (held.has('ArrowRight') || held.has('e') ? 1 : 0);
    const pitch = (held.has('PageUp') ? 1 : 0) - (held.has('PageDown') ? 1 : 0);
    if (turn || pitch) w.turn(turn * 0.035, pitch * 0.02);
  } else if (map && state.mode === 'map' && held.size) {
    const sp = 1;
    let px = 0, pz = 0, rot = 0, zoom = 1, tilt = 0;
    if (held.has('ArrowUp') || held.has('w')) pz -= sp;
    if (held.has('ArrowDown') || held.has('s')) pz += sp;
    if (held.has('ArrowLeft') || held.has('a')) px -= sp;
    if (held.has('ArrowRight') || held.has('d')) px += sp;
    if (held.has('q')) rot += 0.025;
    if (held.has('e')) rot -= 0.025;
    if (held.has('z') || held.has('+') || held.has('=')) zoom *= 0.975;
    if (held.has('x') || held.has('-')) zoom *= 1.025;
    if (held.has('PageUp')) tilt -= 0.015;
    if (held.has('PageDown')) tilt += 0.015;
    map.keyMove(px, pz, rot, zoom, tilt);
  }
  requestAnimationFrame(keyLoop);
}
function toggleTour() {
  if (!map) return;
  const on = map.toggleTour((id) => { if (id) openPlace(id); });
  $('#btnTour').setAttribute('aria-pressed', String(on));
  toast(on ? '▶ 자동 투어 시작 — Space 로 멈춰요' : '⏸ 투어 정지');
  if (!on) closeSheet();
}

/* ── 걷기 모드 (캐릭터 · 1인칭 / 3인칭) ───────────────── */
const CARD = [['N', Math.PI], ['NE', Math.PI * 0.75], ['E', Math.PI / 2], ['SE', Math.PI / 4], ['S', 0], ['SW', -Math.PI / 4], ['W', -Math.PI / 2], ['NW', -Math.PI * 0.75]];
const CARD_KO = { N: '북', E: '동', S: '남', W: '서' };
let compassEls = null;
let walkStateT = 0;
async function toggleWalk(on, opts = {}) {
  if (on === undefined) on = !map?.walking;
  if (on) {
    if (state.mode !== 'map') await setMode('map');
    const m = await ensureMap();
    if (!m) return;
    toast('🚶 캐릭터를 불러오는 중…');
    avatarOf = (await import('./walker.js')).avatarURL;
    const w = await m.ensureWalker({ onFrame: walkFrame, onArrive, onStamp, onShop, onRoom, onSeat, onAutoRoom: (id) => toggleRoom(id), onAutoStuck: () => { syncWalkButtons(); toast('🚧 길이 막혀 자동 걷기를 멈췄어요 — 방향키로 조금 움직인 뒤 N 을 다시 눌러 주세요'); }, onStep: (run, surf) => sound.step(run, surf) });
    const at = opts.at ? m.pins.get(opts.at)?.anchor : null;
    w.enter({ at: at ? w.freeNear(at.x + 25, at.z + 25, 90) : null, target: opts.target });
    if (!opts.keepSheet) closeSheet();
    document.body.classList.add('walking');
    document.body.classList.remove('hints-off');
    clearTimeout(toggleWalk.ht); toggleWalk.ht = setTimeout(() => document.body.classList.add('hints-off'), 12000);
    $('#walkUi').hidden = false;
    $('#btnWalk').setAttribute('aria-pressed', 'true');
    buildCompass();
    syncWalkButtons();
    syncWalkStats();
    $('#walkAvatar').src = avatarOf(w.outfit);
    toast(opts.target ? `🧭 ${placeName(opts.target)} 까지 길을 안내할게요 — N 으로 자동 걷기` : '🚶 ↑↓ 걷기 · ←→ 방향 · Shift 달리기 · V 시점 · Tab 목적지 · O 스킨 바꾸기');
    sendTD({ type: 'walkstate', on: true, view: w.view });
  } else if (map?.walking) {
    map.walker.exit();
    held.clear();
    document.body.classList.remove('inroom');
    $('#cafePanel').hidden = true;
    if (document.body.classList.contains('photo')) togglePhoto(false);
    document.body.classList.remove('walking');
    $('#walkUi').hidden = true;
    $('#btnWalk').setAttribute('aria-pressed', 'false');
    sendTD({ type: 'walkstate', on: false });
  }
}
function placeName(id) { return state.places.find((p) => p.id === id)?.name || ''; }
function toggleView(v) {
  if (!map?.walking) return;
  const view = map.walker.setView(v);
  syncWalkButtons();
  pop(view === 'first' ? '👀' : '🧍‍♀️', view === 'first' ? '1인칭 시점' : '3인칭 시점');
  sendTD({ type: 'walkstate', on: true, view });
}
function toggleAuto() {
  if (!map?.walking) return;
  const w = map.walker;
  if (!w.target) nextTarget(1);
  const on = w.toggleAuto();
  syncWalkButtons();
  toast(on ? `🚶‍♀️ ${placeName(w.target)} 까지 자동으로 걸어가요` : '⏸ 자동 걷기 멈춤');
}
function nextTarget(dir = 1) {
  if (!map?.walking) return;
  const w = map.walker;
  const ids = [...map.pins.keys()].sort((a, b) => {
    const pa = map.pins.get(a).anchor, pb = map.pins.get(b).anchor;
    const P = w.worldPos;
    return Math.hypot(pa.x - P.x, pa.z - P.z) - Math.hypot(pb.x - P.x, pb.z - P.z);
  });
  const i = ids.indexOf(w.target);
  const id = ids[(i + dir + ids.length) % ids.length] ?? ids[0];
  w.setTarget(id);
  map.select(id, false);
  syncWalkButtons();
  pop('🧭', `목적지 · ${placeName(id)}`);
}
function syncWalkButtons() {
  const w = map?.walker;
  if (!w) return;
  // 버튼에는 '누르면 바뀔 시점'을 씁니다 (지금 3인칭이면 「1인칭으로」)
  $('#btnView .lb').textContent = w.view === 'first' ? '3인칭으로' : '1인칭으로';
  $('#btnView').title = w.view === 'first' ? '3인칭(어깨 너머)으로 보기 (V)' : '1인칭(내 눈)으로 보기 (V)';
  $('#btnAuto').setAttribute('aria-pressed', String(w.auto));
}
function buildCompass() {
  const track = $('#compassTrack');
  track.innerHTML = '';
  compassEls = { card: [], ticks: [], pl: new Map() };
  for (const [n, b] of CARD) {
    const el = document.createElement('span');
    el.className = `card ${n === 'N' ? 'n' : ''}`;
    el.textContent = CARD_KO[n] || n;
    track.appendChild(el);
    compassEls.card.push([el, b]);
  }
  for (let k = 0; k < 24; k++) {
    const el = document.createElement('span');
    el.className = 'tick';
    track.appendChild(el);
    compassEls.ticks.push([el, (k / 24) * Math.PI * 2]);
  }
  for (const p of state.places) {
    const el = document.createElement('span');
    el.className = 'pl';
    el.style.setProperty('--c', catOf(p).c);
    track.appendChild(el);
    compassEls.pl.set(p.id, el);
  }
}
function walkFrame(w) {
  if (!compassEls) return;
  const FOV = Math.PI * 0.55;
  const place = (el, rel) => {
    const vis = Math.abs(rel) < FOV;
    el.style.display = vis ? '' : 'none';
    if (vis) el.style.left = `${50 - (rel / FOV) * 50}%`;
  };
  const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  for (const [el, b] of compassEls.card) place(el, wrapA(b - w.camYaw));
  for (const [el, b] of compassEls.ticks) place(el, wrapA(b - w.camYaw));
  const order = [...compassEls.pl.keys()].map((id) => [id, w.bearingTo(id)]).filter((x) => x[1]).sort((a, b) => a[1].dist - b[1].dist);
  const show = new Set(order.slice(0, 5).map((x) => x[0]));
  if (w.target) show.add(w.target);
  for (const [id, el] of compassEls.pl) {
    const br = w.bearingTo(id);
    if (!br) continue;
    if (!show.has(id)) { el.style.display = 'none'; continue; }
    const p = state.places.find((x) => x.id === id);
    el.innerHTML = `<i>${catOf(p).e}</i>${br.dist < 1000 ? Math.round(br.dist) : '1k+'}m`;
    el.classList.toggle('tg', id === w.target);
    el.style.zIndex = String(1000 - Math.round(br.dist));
    place(el, br.rel);
  }
  // 근처 · 목적지 안내
  const panel = $('#nearPanel');
  const id = w.arrived || w.target || w.nearest?.id;
  if (id) {
    const br = w.bearingTo(id);
    const arrow = `<span class="arrow" style="transform:rotate(${-br.rel}rad)">⬆</span>`;
    const name = esc(placeName(id));
    let html;
    if (w.room && w.seat) html = `🪑 <b>${esc(placeName(w.roomId))}</b> 자리에 앉았어요 · 움직이면 일어나요 <button data-seat>일어나기 <kbd>F</kbd></button>`;
    else if (w.room) html = `${w.roomId === 7 ? '☕' : '📚'} <b>${esc(placeName(w.roomId))}</b> ${w.boardNear ? '<button data-board>📌 게시판 보기 <kbd>P</kbd></button>' : w.seatNear ? '<button data-seat>🪑 앉기 <kbd>F</kbd></button>' : '· 빈 의자에 앉거나 게시판에 메모를 남겨 보세요'} <button data-room>🚪 나가기 <kbd>I</kbd></button>`;
    else if (w.arrived) html = `🎉 <b>${esc(placeName(w.arrived))}</b> 도착! ${w.canEnter() ? '<button data-room>☕ 안으로 들어가기 <kbd>I</kbd></button>' : ''}<button data-open="${w.arrived}">상세 보기 ⏎</button>`;
    else if (w.target) html = `🧭 목적지 <b>${name}</b> ${arrow} ${Math.round(br.dist)}m · 걸어서 약 ${Math.max(1, Math.round(br.dist / 1.3 / 60))}분${w.auto ? ' · 자동 걷기 중' : ''}`;
    else html = `📍 가장 가까운 곳 <b>${name}</b> ${arrow} ${Math.round(br.dist)}m`;
    if (panel.dataset.html !== html) { panel.innerHTML = html; panel.dataset.html = html; }
    panel.classList.toggle('arrived', !!w.arrived);
  }
  // 게시판 창은 게시판 앞에 있을 때만 — 멀어지면 닫음
  if (w.room && cafePanel.tab === 'board' && !w.boardNear && !$('#cafeBody').hidden) openCafePanel(false);
  updateStudyTimer();
  const mm = $('#minimap');
  w.drawMinimap(mm.getContext('2d'), mm.width);
  if (!$('#guidePanel').hidden) drawGuide(w);
  // 지금 걷는 길 · 앞에 있는 가게
  if (w.roadName && $('#roadName').textContent !== w.roadName) { $('#roadName').textContent = w.roadName; $('#roadSign').classList.add('on'); }
  const shop = w.shopNear;
  const st = $('#shopTag');
  const sk = shop ? shop.k : '';
  if (st.dataset.k !== sk) {
    st.dataset.k = sk;
    st.innerHTML = shop ? `<i style="background:${SHOP_COL[shop.cat] || '#555'}"></i><b>${esc(shop.name)}</b><small>${esc(CATN[shop.cat] || '가게')}</small>` : '';
    st.classList.toggle('on', !!shop);
  }
  if (sound.on && map.city) {
    let cd = 99;
    const P = w.worldPos;
    for (const c of map.city.traffic) if (c.x !== undefined) cd = Math.min(cd, Math.hypot(c.x - P.x, c.z - P.z) + (w.room ? 30 : 0));
    sound.update(cd, map.night);
  }
  if ($('#btnAuto').getAttribute('aria-pressed') !== String(w.auto)) syncWalkButtons();
  const now = performance.now();
  if (now - walkStateT > 1000) {
    walkStateT = now;
    sendTD({ type: 'walkstate', on: true, view: w.view, road: w.roadName, nearest: placeName(w.nearest?.id), dist: Math.round(w.nearest?.dist || 0), target: placeName(w.target), arrived: placeName(w.arrived) });
  }
}
// 앉아서 공부하기 — 가운데 위에 공부 시간 · 오늘 누적 (이 브라우저에 저장)
const studyT = { start: 0, shown: -1 };
const today = () => new Date().toISOString().slice(0, 10);
function studyToday() { const v = LS.get('gbk_study', null); return v && v.d === today() ? v.s : 0; }
function fmtDur(sec) {
  sec = Math.floor(sec);
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return h ? `${h}시간 ${m}분` : m ? `${m}분 ${String(s).padStart(2, '0')}초` : `${s}초`;
}
function onSeat(on) {
  const el = $('#studyTimer');
  if (on) {
    studyT.start = performance.now(); studyT.shown = -1;
    el.hidden = false;
    pop('📖', '공부 시작!');
    updateStudyTimer();
    return;
  }
  const sec = (performance.now() - studyT.start) / 1000;
  el.hidden = true;
  if (!studyT.start) return;
  studyT.start = 0;
  const total = studyToday() + sec;
  LS.set('gbk_study', { d: today(), s: Math.round(total) });
  toast(sec >= 60 ? `📚 ${fmtDur(sec)} 공부했어요! 오늘 총 ${fmtDur(total)} 👏` : `🪑 일어났어요 · ${fmtDur(sec)} 공부`);
}
function updateStudyTimer() {
  if (!studyT.start) return;
  const sec = Math.floor((performance.now() - studyT.start) / 1000);
  if (sec === studyT.shown) return;
  studyT.shown = sec;
  $('#studyTimerMain').textContent = `공부한 지 ${fmtDur(sec)}`;
  $('#studyTimerSub').textContent = `오늘 총 ${fmtDur(studyToday() + sec)} · 움직이면 끝나요`;
}

// 매장 안 왼쪽 메뉴 · 게시판 창 (3D 지도 안에서는 리뷰를 보여 주지 않음)
const cafePanel = { id: null, tab: 'menu', menu: null };
function openCafePanel(on) {
  const body = $('#cafeBody');
  on = on ?? body.hidden;
  body.hidden = !on;
  $('#cafeTab').setAttribute('aria-expanded', String(on));
}
async function renderCafePanel() {
  const id = cafePanel.id;
  const place = state.places.find((p) => p.id === id);
  if (!place) return;
  $('#cafeName').textContent = place.name;
  $$('#cafePanel [data-ctab]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.ctab === cafePanel.tab)));
  const box = $('#cafeScroll');
  if (cafePanel.tab === 'board') { await loadMemos(); renderBoard(box, id); return; }
  if (!cafePanel.menu) {
    box.innerHTML = '<p class="cafeNote">메뉴 불러오는 중…</p>';
    try { cafePanel.menu = await fetch('./data/menu.json', { cache: 'no-cache' }).then((r) => r.json()); } catch { cafePanel.menu = {}; }
    if (cafePanel.tab !== 'menu' || cafePanel.id !== id) return;
  }
  const m = cafePanel.menu[id];
  if (!m) {
    // 메뉴가 없는 공간(스터디카페 등)은 게시판 탭으로
    if (!cafePanel.switched) { cafePanel.switched = true; cafePanel.tab = 'board'; renderCafePanel(); return; }
    box.innerHTML = '<p class="cafeNote">이 공간은 아직 메뉴 정보가 없어요. 📌 게시판 탭에서 메모를 남겨 보세요.</p>';
    return;
  }
  let n = 0;
  box.innerHTML = '<button type="button" class="menu3dBtn" data-menu3d="0">🎡 메뉴 3D로 보기 — 다이얼을 돌려 보세요</button>'
    + m.sections.map((sec) => `<h4>${esc(sec.name)}</h4>${sec.items.map((it) => `<div class="menuItem" data-menu3d="${n++}" title="3D로 보기"><b>${esc(it.name)}</b>${it.price == null ? '<span class="price ask">매장 확인</span>' : `<span class="price">${it.price.toLocaleString('ko-KR')}원</span>`}${it.desc ? `<p>${esc(it.desc)}</p>` : ''}</div>`).join('')}`).join('')
    + `<p class="cafeNote">${esc(m.note || '')}</p>`;
}
// 메뉴 3D 보기 (다이얼로 돌리면 메뉴가 3D 로) — 처음 열 때 불러옴
async function openMenu3DAt(i) {
  const m = cafePanel.menu?.[cafePanel.id];
  if (!m) return;
  const items = m.sections.flatMap((sec) => sec.items.map((it) => ({ ...it, section: sec.name })));
  try {
    const { openMenu3D } = await import('./menu3d.js');
    held.clear();
    map?.walker?.setInput(0, 0, false);
    // 의자에 앉아 있으면 「주문하기」 → 내 자리 테이블 위에 그 메뉴가 놓임
    openMenu3D(items, i, {
      order: {
        can: () => !!(map?.walker?.room && map.walker.seat && map.walker.roomId === cafePanel.id),
        go: (it, model) => {
          const w = map?.walker;
          if (w?.room?.addOrder?.(model)) toast(`🛎️ ${it.name} 나왔어요 — 내 자리 테이블 위에 놓았어요`);
          else toast('의자에 앉은 뒤 주문해 주세요');
        },
      },
    });
  } catch (err) { console.error(err); toast('3D 메뉴를 열지 못했어요'); }
}
// 실내 들어가기 · 나오기 (가게 문 앞에서 I) — 잠깐 어두워졌다가 밝아짐
function toggleRoom(id) {
  const w = map?.walker;
  if (!map?.walking || toggleRoom.busy) return;
  id = id || w.arrived;
  if (!w.room && !w.canEnter(id)) {
    if (w.arrived) toast('이 공간은 아직 실내가 없어요');
    return;
  }
  toggleRoom.busy = true;
  const fade = $('#roomFade');
  fade.classList.add('on');
  setTimeout(() => {
    if (w.room) w.leaveRoom(); else w.enterRoom(id);
    held.clear();
    requestAnimationFrame(() => fade.classList.remove('on'));
    toggleRoom.busy = false;
  }, 320);
}
/* ── 매장 · 스터디 공간 게시판 (메모) ──────────────────
   예시 메모(data/memos.json) + 이 브라우저에서 쓴 메모(localStorage gbk_memos)
   다른 사람과 실시간으로 같이 보려면 서버(server/)나 외부 저장소가 필요해요 */
const MEMO_COL = { yellow: '#fff2a8', pink: '#ffc9d6', mint: '#c8f0d8', blue: '#c9e2ff' };
async function loadMemos() {
  if (cafePanel.memoSeed) return;
  try { cafePanel.memoSeed = (await fetch('./data/memos.json', { cache: 'no-cache' }).then((r) => r.json())).memos || []; } catch { cafePanel.memoSeed = []; }
}
function memosOf(id) {
  const seed = (cafePanel.memoSeed || []).filter((m) => m.placeId === id).map((m) => ({ ...m, author: userName(m.userId) ?? '탈퇴한 사용자', sample: true }));
  const mine = LS.get('gbk_memos', []).filter((m) => m.placeId === id).map((m) => ({ ...m, mine: true }));
  return [...seed, ...mine].sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id - a.id);
}
function renderBoard(box, id) {
  const list = memosOf(id);
  const who = state.user?.nickname || '익명';
  box.innerHTML = `
    <form class="memoForm" id="memoForm">
      <textarea id="memoText" maxlength="120" rows="3" placeholder="메모를 남겨 보세요 — 자리 팁 · 응원 · 스터디원 구해요… (120자)"></textarea>
      <div class="memoRow">
        <span class="memoColors" role="radiogroup" aria-label="메모지 색">${Object.entries(MEMO_COL).map(([k, c], i) => `<label><input type="radio" name="memoColor" value="${k}" ${i === 0 ? 'checked' : ''}><span style="background:${c}"></span></label>`).join('')}</span>
        <small>${esc(who)}(으)로</small>
        <button class="memoPost">📌 붙이기</button>
      </div>
    </form>
    <div class="memoGrid">${list.length ? list.map((m) => `
      <article class="memo" style="background:${MEMO_COL[m.color] || MEMO_COL.yellow}">
        <p>${esc(m.text)}</p>
        <footer><b>${esc(m.author)}</b>${m.sample ? '<span class="sample">예시</span>' : ''} · ${esc(m.createdAt)}${m.mine ? ` <button type="button" class="memoDel" data-memodel="${m.id}" aria-label="메모 지우기">지우기</button>` : ''}</footer>
      </article>`).join('') : '<p class="cafeNote">아직 메모가 없어요. 첫 메모를 남겨 보세요 ✏️</p>'}</div>
    <p class="cafeNote">내가 쓴 메모는 이 브라우저에 저장돼요 · 예시 메모는 서비스 시연용이에요</p>`;
}
function syncBoard3D() {
  const w = map?.walker;
  if (w?.room && w.roomId === cafePanel.id) w.room.drawBoard?.(memosOf(cafePanel.id).map((m) => ({ text: m.text, author: m.author, color: m.color })));
}
function postMemo(form) {
  const text = form.querySelector('#memoText').value.trim();
  if (text.length < 2) { toast('메모를 2자 이상 적어 주세요'); return; }
  const color = form.querySelector('input[name=memoColor]:checked')?.value || 'yellow';
  const mine = LS.get('gbk_memos', []);
  mine.push({ id: Date.now(), placeId: cafePanel.id, userId: state.user?.id ?? 'guest', author: state.user?.nickname || '익명', text, color, createdAt: new Date().toISOString().slice(0, 10) });
  LS.set('gbk_memos', mine);
  renderCafePanel(); syncBoard3D();
  pop('📌', '메모를 붙였어요');
}
function deleteMemo(memoId) {
  LS.set('gbk_memos', LS.get('gbk_memos', []).filter((m) => m.id !== memoId));
  renderCafePanel(); syncBoard3D();
  toast('메모를 지웠어요');
}
function openBoard() { cafePanel.tab = 'board'; renderCafePanel(); openCafePanel(true); }

function onRoom(id, inside) {
  document.body.classList.toggle('inroom', inside);
  // 잔잔한 피아노 배경 음악 (카페 / 스터디)
  ambience.set(inside ? (id === 7 ? 'cafe' : 'study') : null);
  if (sound.on) sound.master?.gain.setTargetAtTime(inside ? 0.08 : 0.5, sound.ctx.currentTime, 0.5);   // 거리 소리는 작게
  cafePanel.id = inside ? id : null;
  $('#cafePanel').hidden = !inside;
  if (inside) (async () => {
    // 메뉴 탭은 메뉴가 있는 카페일 때만 (스터디카페 · 마이스페이스 등은 게시판만)
    if (!cafePanel.menu) { try { cafePanel.menu = await fetch('./data/menu.json', { cache: 'no-cache' }).then((r) => r.json()); } catch { cafePanel.menu = {}; } }
    if (cafePanel.id !== id) return;
    const isCafe = !!cafePanel.menu[id];
    $('#cafeMenuTab').hidden = !isCafe;
    // 왼쪽 위 '☕ 메뉴' 탭은 일반 카페에만 (스터디카페 · 스터디 공간에는 없음)
    $('#cafeTab').hidden = !isCafe;
    $('#cafeTabLabel').textContent = '☕ 메뉴';
    cafePanel.tab = isCafe ? 'menu' : 'board'; cafePanel.switched = false;
    renderCafePanel(); openCafePanel(false);   // 들어갈 때 흰 창은 띄우지 않음 (게시판 앞에서 열기 · R 로 메뉴)
    loadMemos().then(syncBoard3D);
  })();
  if (inside) {
    openGuide(false);
    pop('☕', `${placeName(id)} 안으로`);
    toast(`${id === 7 ? '☕' : '📚'} ${placeName(id)}에 들어왔어요 — F 앉아 공부하기 · 📌 게시판에 메모 남기기 · B 음악 끄기 · 문으로 나가면 밖으로`);
  } else pop('🚪', '밖으로 나왔어요');
  // 걸어 나오면 페이드 없이 바뀌므로 짧게 깜빡
  const fade = $('#roomFade');
  if (!toggleRoom.busy && fade) { fade.classList.add('on'); setTimeout(() => fade.classList.remove('on'), 160); }
}
function onArrive(id) {
  if (!id) return;
  pop('🎉', `${placeName(id)} 도착!`);
  map.select(id, false);
}
// 공간 스탬프 · 가게 도감
const SHOP_COL = { f: '#c0392b', c: '#6b4a2f', b: '#5b2d82', k: '#d4901a', s: '#1f6fb2', h: '#c9507f', p: '#2e8b57', m: '#2f3a4a', g: '#3a4f8f' };
const CATN = { f: '음식점', c: '카페', b: '술집', k: '빵·디저트', s: '편의점', h: '미용실', p: '약국', m: '쇼핑', g: '동네 명소' };
// 스탬프 · 가게 개수 표시(🏅 · 🏪)와 알림은 화면에서 뺐습니다 (기록은 걷기 기능 안에 그대로)
function onStamp() {}
function onShop() {}
function syncWalkStats() {}
/* ── 길 안내 (미니맵 클릭 → 공간 고르기 → 바닥에 길) ─────────── */
let guidePins = [];
function drawGuide(w) {
  const cv = $('#guideMap');
  guidePins = w.drawMinimap(cv.getContext('2d'), cv.width, { viewR: 470, northUp: true }) || [];
}
function openGuide(on = true) {
  const panel = $('#guidePanel');
  panel.hidden = !on;
  if (!on || !map?.walking) return;
  const w = map.walker;
  const rows = state.places.map((p) => {
    const g = w.goal(p.id);
    const P = w.worldPos;
    return { p, d: g ? Math.hypot(g.x - P.x, g.z - P.z) : Infinity };
  }).sort((a, b) => a.d - b.d);
  $('#guideList').innerHTML = rows.map(({ p, d }) => `<li data-guide="${p.id}" tabindex="0" class="${w.target === p.id ? 'on' : ''}"><i style="--c:${catOf(p).c}">${catOf(p).e}</i><span><b>${esc(p.name)}</b><small>${esc(p.category)} · ${Math.round(d)}m · 걸어서 약 ${Math.max(1, Math.round(d / 70))}분</small></span></li>`).join('');
  drawGuide(w);
}
function startGuide(id) {
  if (!map?.walking) return;
  map.walker.setTarget(id);
  syncWalkButtons();
  openGuide(false);
  toast(`🧭 ${placeName(id)} 까지 바닥에 길을 표시했어요 — N 으로 자동 걷기`);
}

/* ── 친구와 같이 걷기 (js/friends.js) ───────────────── */
let friends = null;
async function ensureFriends() {
  if (friends) return friends;
  const { Friends } = await import('./friends.js');
  friends = new Friends(() => map, {
    onJoin: (name) => toast(`👋 ${name} 님이 들어왔어요`),
    onLeave: (name) => toast(`👋 ${name} 님이 나갔어요`),
    onChange: syncFriends,
    onError: (msg) => toast(`⚠️ ${msg}`),
    onChat: addChatLine,
  });
  return friends;
}
// 채팅 기록 — 최근 6줄, 12초 뒤 흐려짐 (입력 중이거나 마우스를 올리면 다시 보임)
function addChatLine(name, text, mine) {
  const li = document.createElement('li');
  li.className = mine ? 'mine' : '';
  const who = document.createElement('b');
  who.textContent = name;
  li.append(who, document.createTextNode(text));
  const log = $('#chatLog');
  log.append(li);
  while (log.children.length > 6) log.firstElementChild.remove();
  setTimeout(() => li.classList.add('old'), 12000);
}
// 버튼 이름 · 창 내용 맞추기
function syncFriends() {
  const f = friends;
  const inRoom = !!f?.room;
  $('#btnFriends .lb').textContent = inRoom ? `친구 ${f.count}명` : '친구 초대';
  $('#btnFriends').classList.toggle('on', inRoom);
  $('#fdOut').hidden = inRoom;
  $('#fdIn').hidden = !inRoom;
  if (!inRoom) return;
  $('#fdLink').value = f.inviteLink();
  $('#fdCount').textContent = `${f.count}명`;
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  $('#fdPeople').innerHTML = [`<li><span>${esc(f.name || '친구')}</span><span class="me">나</span></li>`,
    ...f.people.map((n) => `<li><span>${esc(n)}</span><span>🚶</span></li>`)].join('')
    + (f.people.length ? '' : '<li><span style="color:var(--muted);font-weight:400">아직 친구가 없어요. 링크를 보내 주세요</span><span></span></li>');
}
// joinRoom: 초대 링크로 들어온 방 (없으면 '초대 링크 만들기' 화면)
async function openFriends(joinRoom = null) {
  const f = await ensureFriends();
  $('#fdName').value = f.name;
  const invited = !!joinRoom && f.room !== joinRoom;
  $('#fdCreate').hidden = invited;
  $('#fdJoin').hidden = !invited;
  $('#fdJoin').dataset.room = joinRoom ?? '';
  $('#fdLead').textContent = invited ? '친구가 같이 걷자고 초대했어요! 이름을 적고 시작해 보세요'
    : '링크를 받은 친구가 들어오면 같은 지도에서 서로의 캐릭터가 보여요';
  syncFriends();
  if (invited) { $('#fdOut').hidden = false; $('#fdIn').hidden = true; }
  if (!$('#friendDlg').open) $('#friendDlg').showModal();
  if (!f.name) $('#fdName').focus();
}
async function startFriends(room) {
  const f = await ensureFriends();
  f.name = $('#fdName').value.trim() || `친구${Math.floor(Math.random() * 90 + 10)}`;
  $('#fdName').value = f.name;
  f.join(room);
  $('#fdLead').textContent = '링크를 받은 친구가 들어오면 같은 지도에서 서로의 캐릭터가 보여요';
  if (!map?.walking) await toggleWalk(true);
}
function bindFriends() {
  $('#btnFriends').addEventListener('click', () => openFriends());
  $('#fdCreate').addEventListener('click', () => startFriends(friends.newRoom()));
  $('#fdJoin').addEventListener('click', async () => { await startFriends($('#fdJoin').dataset.room); $('#friendDlg').close(); });
  $('#fdName').addEventListener('change', () => { friends?.rename($('#fdName').value); syncFriends(); });
  // 이름 칸에서 Enter: 창을 닫지 않고 지금 보이는 시작 버튼을 누름
  $('#fdName').addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.isComposing) return;
    e.preventDefault();
    if (friends?.room) { friends.rename($('#fdName').value); syncFriends(); return; }
    ($('#fdJoin').hidden ? $('#fdCreate') : $('#fdJoin')).click();
  });
  $('#fdCopy').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText($('#fdLink').value); toast('🔗 초대 링크를 복사했어요'); }
    catch { $('#fdLink').select(); toast('링크를 길게 눌러 복사해 주세요'); }
  });
  if (navigator.share) {
    $('#fdShare').hidden = false;
    $('#fdShare').addEventListener('click', () => {
      navigator.share({ title: '같이 걸어요!', text: '카공지도 3D 맵에서 같이 걸어요', url: $('#fdLink').value }).catch(() => {});
    });
  }
  $('#fdLeave').addEventListener('click', () => { friends?.leave(); toast('방에서 나왔어요'); });
  // 채팅 보내기 — 보낸 뒤에는 입력 칸에서 나와 바로 다시 걸을 수 있게
  $('#chatForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = $('#chatInput');
    const text = input.value.trim();
    // 먼저 입력 칸에서 나가 한글 조합을 끝낸 뒤 비움 (맥에서 마지막 글자가 남는 문제 방지)
    input.blur();
    input.value = '';
    setTimeout(() => { input.value = ''; }, 0);
    if (!text) return;
    const f = await ensureFriends();
    const err = f.room ? await f.say(text) : f.sayLocal(text);   // 혼자면 내 말풍선 · 기록에만
    if (err) { toast(`⚠️ ${err}`); input.value = text; }
  });
  $('#chatInput').addEventListener('focus', () => { held.clear(); $('#chatBox').classList.add('typing'); });
  $('#chatInput').addEventListener('blur', () => $('#chatBox').classList.remove('typing'));
  // 초대 링크로 들어왔으면 바로 안내 창
  const room = new URLSearchParams(location.search).get('room');
  if (room && /^[a-z0-9]{4,12}$/.test(room)) setTimeout(() => openFriends(room), 600);
}

let avatarOf = () => '';
function changeOutfit() {
  if (!map?.walking) return;
  const o = map.walker.setOutfit();
  $('#walkAvatar').src = avatarOf(o);
  pop('👕', `스킨 · ${o.n}`);
}
// 사진 모드 — 화면의 버튼 · 안내를 모두 숨기고 풍경만
function togglePhoto(on) {
  if (state.mode !== 'map' || !map) return;
  on = on ?? !document.body.classList.contains('photo');
  document.body.classList.toggle('photo', on);
  if (on) toast('📷 사진 모드 · Enter 또는 버튼으로 저장, Esc 로 나가기');
}
async function savePhoto() {
  if (!map) return;
  const url = await map.capture();
  const a = document.createElement('a');
  a.href = url;
  a.download = `공부각-성신여대-${new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '')}.jpg`;
  a.click();
  const f = $('#photoFlash');
  f.classList.remove('go'); void f.offsetWidth; f.classList.add('go');
}
// 시간대 (리얼 스트리트)
// 시간대는 테마가 정합니다 (리얼 스트리트 = 한낮 · 네온 = 밤 · 골든아워 = 노을)
function setTime() {}
function syncTimeDock() { setTime(); }
const sound = new StreetSound();
const ambience = new Ambience();
function toggleSound() {
  // 매장 · 스터디 공간 안에서는 잔잔한 소리 · 음악을 켜고 끔
  if (map?.walking && map.walker.room) {
    ambience.mute(!ambience.muted);
    toast(ambience.muted ? '🔈 배경 음악 꺼짐 (B 로 다시 켜기)' : '🎵 배경 음악 켜짐');
    return;
  }
  const on = sound.toggle();
  toast(on ? '🔊 거리 소리 켜짐 (발소리 · 차 소리)' : '🔈 소리 꺼짐');
}

/* ── 라우팅 ─────────────────────────────────────────────── */
function route() {
  const h = location.hash || '#/';
  const isMap = isEmbeddedMap || h.startsWith('#/map');
  const m = h.match(/place\/(\d+)/);
  setMode(isMap ? 'map' : 'web', { push: false });
  if (m && !state.loading && !state.error) openPlace(+m[1], { push: false });
  else closeSheet({ push: false });
}

/* ── 이벤트 연결 ─────────────────────────────────────────── */
function bind() {
  $('#search').addEventListener('input', (e) => { state.keyword = e.target.value; render(); });
  $('#quiet').addEventListener('change', (e) => { state.onlyQuiet = e.target.checked; render(); });
  $('#openNow').addEventListener('change', (e) => { state.openNow = e.target.checked; render(); });
  $('#favOnly').addEventListener('change', (e) => { state.favOnly = e.target.checked; render(); });
  $('#sort').addEventListener('change', (e) => { state.sortBy = e.target.value; render(); });
  $('#catSeg').addEventListener('click', (e) => {
    const b = e.target.closest('[data-cat]'); if (!b) return;
    state.category = b.dataset.cat;
    $$('#catSeg button').forEach((x) => x.setAttribute('aria-pressed', x === b));
    render();
  });
  const dd = $('#tagDD');
  $('button', dd).addEventListener('click', () => { dd.classList.toggle('open'); $('button', dd).setAttribute('aria-expanded', dd.classList.contains('open')); });
  document.addEventListener('click', (e) => { if (!dd.contains(e.target)) dd.classList.remove('open'); });
  $('#tagPick').addEventListener('change', () => { state.tags = $$('#tagPick input:checked').map((i) => i.value); syncTagCount(); render(); });
  $('#tagReset').addEventListener('click', () => { state.tags = []; syncTagCount(); render(); });

  document.addEventListener('click', (e) => {
    const t = e.target;
    const fav = t.closest('[data-fav]');
    if (fav) { e.stopPropagation(); toggleFav(+fav.dataset.fav); return; }
    const untag = t.closest('[data-untag]');
    if (untag) { state.tags = state.tags.filter((x) => x !== untag.dataset.untag); syncTagCount(); render(); return; }
    if (t.closest('[data-back]')) { closeSheet(); return; }
    const jump = t.closest('[data-jump]');
    if (jump) { $(`#${jump.dataset.jump}`, sheetBody)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    const card = t.closest('.card');
    if (card) { openPlace(+card.dataset.id); return; }
    if (t.closest('[data-room]')) { toggleRoom(); return; }
    if (t.closest('[data-seat]')) { map?.walker?.toggleSeat(); return; }
    if (t.closest('[data-board]')) { openBoard(); return; }
    const md = t.closest('[data-memodel]');
    if (md) { deleteMemo(+md.dataset.memodel); return; }
    const ctab = t.closest('[data-ctab]');
    if (ctab) { cafePanel.tab = ctab.dataset.ctab; renderCafePanel(); return; }
    // 메뉴 탭: 메뉴 창을 열고, 이미 메뉴가 열려 있으면 접기
    if (t.closest('#cafeTab')) {
      const showingMenu = !$('#cafeBody').hidden && cafePanel.tab === 'menu';
      if (!showingMenu) { cafePanel.tab = 'menu'; renderCafePanel(); }
      openCafePanel(!showingMenu);
      return;
    }
    if (t.closest('#cafeClose')) { openCafePanel(false); return; }
    const m3 = t.closest('[data-menu3d]');
    if (m3) { openMenu3DAt(+m3.dataset.menu3d); return; }
    const open = t.closest('[data-open]');
    if (open) { if (open.closest('#profilePanel')) setPanel(false); openPlace(+open.dataset.open); return; }
    const go = t.closest('[data-go]');
    if (go) { setMode(go.dataset.go); return; }
    const li = t.closest('.map-list li');
    if (li) { openPlace(+li.dataset.id); return; }
    const fly = t.closest('[data-fly]');
    if (fly) { const id = +fly.dataset.fly; setMode('map').then(() => openPlace(id)); return; }
    const walkto = t.closest('[data-walkto]');
    if (walkto) {
      const id = +walkto.dataset.walkto;
      if (map?.walking) { map.walker.setTarget(id); closeSheet(); syncWalkButtons(); toast(`🧭 ${placeName(id)} 까지 안내 — N 으로 자동 걷기`); }
      else toggleWalk(true, { target: id });
      return;
    }
    const write = t.closest('[data-write]');
    if (write) {
      const doIt = () => { state.writing = true; renderSheet(); };
      if (!state.user) openLogin(doIt); else doIt();
      return;
    }
    if (t.closest('#writeCancel')) { state.writing = false; renderSheet(); return; }
    const copy = t.closest('[data-copy]');
    if (copy) { navigator.clipboard?.writeText(copy.dataset.copy).then(() => toast('주소를 복사했어요'), () => toast(copy.dataset.copy)); return; }
    const fi = t.closest('[data-filter]');
    if (fi && fi.closest('#filterDock')) { const i = +fi.dataset.filter; setFilter(i, { dir: i > state.filter ? 1 : -1 }); return; }
    const fs = t.closest('[data-fstep]');
    if (fs) { const d = +fs.dataset.fstep; setFilter(state.filter + d, { dir: d }); return; }
    if (t.closest('[data-open-help]')) { $('#helpDlg').showModal(); }
    const tm = t.closest('[data-time]');
    if (tm) { setTime(tm.dataset.time); return; }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.matches('.map-list li, .hb-list li, .bmList li')) e.target.click();
  });
  document.addEventListener('submit', (e) => {
    if (e.target.id === 'writeForm') { e.preventDefault(); submitReview(e.target); }
    if (e.target.id === 'memoForm') { e.preventDefault(); postMemo(e.target); }
  });
  $$('.mode-toggle button').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));
  $('#btnCam').addEventListener('click', toggleCamera);
  $('#btnTD').addEventListener('click', toggleTD);
  $('#btnLogin').addEventListener('click', () => openLogin());
  $('#minimap').addEventListener('click', () => openGuide($('#guidePanel').hidden));
  $('#minimap').addEventListener('keydown', (e) => { if (e.key === 'Enter') openGuide($('#guidePanel').hidden); });
  $('#guideClose').addEventListener('click', () => openGuide(false));
  $('#guideList').addEventListener('click', (e) => { const li = e.target.closest('[data-guide]'); if (li) startGuide(+li.dataset.guide); });
  $('#guideList').addEventListener('keydown', (e) => { const li = e.target.closest('[data-guide]'); if (li && e.key === 'Enter') startGuide(+li.dataset.guide); });
  $('#guideMap').addEventListener('click', (e) => {
    const cv = e.currentTarget, r = cv.getBoundingClientRect();
    const x = (e.clientX - r.left) * (cv.width / r.width), y = (e.clientY - r.top) * (cv.height / r.height);
    let best = null;
    for (const p of guidePins) { const d = Math.hypot(p.x - x, p.y - y); if (d < 26 && (!best || d < best.d)) best = { id: p.id, d }; }
    if (best) startGuide(best.id);
  });
  const keyBtn = $('#btnKeys'), keyGuide = $('#keyGuide');
  const setKeys = (on) => { keyGuide.hidden = !on; keyBtn.setAttribute('aria-expanded', on); };
  keyBtn.addEventListener('click', () => setKeys(keyGuide.hidden));
  document.addEventListener('click', (e) => { if (!keyGuide.hidden && !keyGuide.contains(e.target) && e.target !== keyBtn) setKeys(false); });
  $('#profileButton').addEventListener('click', () => setPanel(!document.body.classList.contains('panelOpen')));
  $('#panelClose').addEventListener('click', () => setPanel(false));
  $('#panelBackdrop').addEventListener('click', () => setPanel(false));
  $('#navExplore').addEventListener('click', () => setTimeout(() => $('#search').focus({ preventScroll: true }), 80));
  buildSortMenu();
  $('#btnPomo').addEventListener('click', togglePomo);
  $('#sheetClose').addEventListener('click', () => closeSheet());
  $('#scrim').addEventListener('click', () => closeSheet());
  $('#mapSearch').addEventListener('input', renderMapList);
  $('#sideToggle').addEventListener('click', () => {
    const s = $('#mapSide'); s.classList.toggle('collapsed');
    $('#sideToggle').textContent = s.classList.contains('collapsed') ? '⟩' : '⟨';
  });
  $('#btnTour').addEventListener('click', toggleTour);
  $('#btnWalk').addEventListener('click', () => toggleWalk());
  $('#btnWalkExit').addEventListener('click', () => toggleWalk(false));
  $('#btnView').addEventListener('click', () => toggleView());
  $('#btnAuto').addEventListener('click', toggleAuto);
  // 하단 바 테마 버튼 — 누를 때마다 다음 테마 (목적지는 Tab 키로)
  $('#btnWalkTheme').addEventListener('click', () => setFilter(state.filter + 1, { dir: 1 }));
  $('#btnOutfit').addEventListener('click', changeOutfit);
  bindFriends();
  $('#btnPhoto').addEventListener('click', () => togglePhoto());
  $('#btnShot').addEventListener('click', savePhoto);
  $('#btnPhotoExit').addEventListener('click', () => togglePhoto(false));
  $('#btnReset').addEventListener('click', () => map?.reset());
  $('#btnTop').addEventListener('click', () => map?.topView());
  $('#btnZoomIn').addEventListener('click', () => map?.zoomBy(0.75));
  $('#btnZoomOut').addEventListener('click', () => map?.zoomBy(1.33));
  document.addEventListener('keydown', onKey);
  document.addEventListener('keyup', (e) => { const k = keyOf(e); held.delete(k.length === 1 ? k.toLowerCase() : k); });
  addEventListener('blur', () => held.clear());
  addEventListener('popstate', route);
  addEventListener('hashchange', route);
}

/* ── 시작 ─────────────────────────────────────────────── */
bind();
setFilter(state.filter, { source: 'init' });
buildFilterDock();
syncLogin();
drawPomo();
requestAnimationFrame(keyLoop);
renderHeroBoard();
setInterval(renderHeroBoard, 30000);
load().then(() => { buildControls(); renderMapList(); });
if (new URLSearchParams(location.search).has('td')) toggleTD();

// 디버그 · 터치디자이너 없이 제스처 흉내: window.gbk.input({type:'swipe',dir:'right'})
window.gbk = { input: onInput, setFilter: (i) => setFilter(i), setMode, toggleWalk, get map() { return map; }, get state() { return state; }, get friends() { return friends; } };
