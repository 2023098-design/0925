# ─────────────────────────────────────────────────────────────
# 길찾기 데이터 만들기 — 성신여대 정문 → 추천 공간마다 걸어가는 길
#
#   python3 tools/build_routes.py
#
#   입력 : blender/cache/osm.json   (OpenStreetMap 도로 · 보도 · 골목 · 계단)
#          data/geo.json             (공간 좌표 · 입구)
#          data/street.json          (성신여대 정문 위치)
#   출력 : data/routes.json          (three.js 좌표 x 동, z 남 · 단위 m)
#
#   외부 API 를 쓰지 않습니다. 실제 골목 그물(도로 + 보도)에서 가장 짧은 길(다익스트라)을 구합니다.
#   numpy · shapely 없이 파이썬 기본 모듈만 씁니다.
# ─────────────────────────────────────────────────────────────
import heapq, json, math, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
geo = json.load(open(os.path.join(ROOT, 'data', 'geo.json'), encoding='utf-8'))
street = json.load(open(os.path.join(ROOT, 'data', 'street.json'), encoding='utf-8'))
osm = json.load(open(os.path.join(ROOT, 'blender', 'cache', 'osm.json'), encoding='utf-8'))

LAT0, LON0 = geo['center']['lat'], geo['center']['lng']
KX = 111320 * math.cos(math.radians(LAT0))
KY = 110540
R = 560.0
WALK_M_PER_MIN = 67          # 걷는 속도 (분당 m, 네이버 도보 기준과 비슷하게)


def ll2ours(lat, lng):
    return ((lng - LON0) * KX, -(lat - LAT0) * KY)


# 사람이 걸을 수 있는 길만
WALKABLE = {'primary', 'primary_link', 'secondary', 'secondary_link', 'tertiary', 'tertiary_link', 'residential',
            'living_street', 'unclassified', 'service', 'footway', 'pedestrian', 'path', 'steps', 'track'}

nodes = {e['id']: ll2ours(e['lat'], e['lon']) for e in osm['elements'] if e['type'] == 'node'}
adj = {}


def add_edge(a, b):
    pa, pb = nodes[a], nodes[b]
    d = math.dist(pa, pb)
    adj.setdefault(a, []).append((b, d))
    adj.setdefault(b, []).append((a, d))


segs = []                     # (a, b) — 출발 · 도착점을 길에 붙일 때 씀
for w in osm['elements']:
    if w['type'] != 'way':
        continue
    t = w.get('tags', {})
    if t.get('highway') not in WALKABLE:
        continue
    if t.get('tunnel') == 'yes' and t.get('highway') in ('primary', 'secondary'):
        continue              # 차만 다니는 지하차도
    if t.get('foot') == 'no' or t.get('access') in ('private', 'no'):
        continue
    ns = [n for n in w['nodes'] if n in nodes]
    for a, b in zip(ns, ns[1:]):
        if math.hypot(*nodes[a]) > R + 80 and math.hypot(*nodes[b]) > R + 80:
            continue
        add_edge(a, b)
        segs.append((a, b))


def snap(x, z):
    """(x, z) 에서 가장 가까운 길 위의 점 → 그 점을 새 노드로 그래프에 끼워 넣음"""
    best = None
    for a, b in segs:
        (ax, az), (bx, bz) = nodes[a], nodes[b]
        dx, dz = bx - ax, bz - az
        L2 = dx * dx + dz * dz or 1e-9
        t = max(0.0, min(1.0, ((x - ax) * dx + (z - az) * dz) / L2))
        px, pz = ax + dx * t, az + dz * t
        d = math.hypot(x - px, z - pz)
        if best is None or d < best[0]:
            best = (d, a, b, px, pz)
    _, a, b, px, pz = best
    nid = ('snap', round(px, 2), round(pz, 2))
    nodes[nid] = (px, pz)
    add_edge(nid, a)
    add_edge(nid, b)
    return nid


def dijkstra(src):
    dist = {src: 0.0}
    prev = {}
    pq = [(0.0, 0, src)]
    k = 1
    while pq:
        d, _, u = heapq.heappop(pq)
        if d > dist.get(u, math.inf):
            continue
        for v, w in adj.get(u, ()):
            nd = d + w
            if nd < dist.get(v, math.inf):
                dist[v] = nd
                prev[v] = u
                heapq.heappush(pq, (nd, k, v))
                k += 1
    return dist, prev


def simplify(pts, eps=0.6):
    """거의 한 줄에 있는 점 줄이기 (Douglas-Peucker)"""
    if len(pts) < 3:
        return pts
    (ax, az), (bx, bz) = pts[0], pts[-1]
    L = math.hypot(bx - ax, bz - az) or 1e-9
    i, dmax = 0, -1
    for k in range(1, len(pts) - 1):
        px, pz = pts[k]
        d = abs((bx - ax) * (az - pz) - (ax - px) * (bz - az)) / L
        if d > dmax:
            i, dmax = k, d
    if dmax <= eps:
        return [pts[0], pts[-1]]
    return simplify(pts[:i + 1], eps)[:-1] + simplify(pts[i:], eps)


gx, gz, _gd = street['gate']
start = snap(gx, gz)
dist, prev = dijkstra(start)

out = {
    'note': '성신여대 정문 → 공간 입구까지 걷는 길 (OpenStreetMap 골목 · 보도 기준, tools/build_routes.py 로 생성)',
    'start': {'name': '성신여대 정문', 'x': round(gx, 2), 'z': round(gz, 2)},
    'walkMetersPerMin': WALK_M_PER_MIN,
    'routes': {},
}
for gp in geo['places']:
    if gp.get('door'):
        dx, dz = gp['door']
    else:
        dx, dz = ll2ours(gp['lat'], gp['lng'])
    end = snap(dx, dz)
    # 끝점이 새로 생겼으니 그 점만 다시 이어서 계산 (끝점 이웃 중 가장 가까운 쪽)
    if end not in dist:
        cand = [(dist[n] + w, n) for n, w in adj[end] if n in dist]
        dist[end], prev[end] = min(cand)
    path = []
    n = end
    while n != start:
        path.append(nodes[n])
        n = prev[n]
    path.append(nodes[start])
    path.reverse()
    pts = [(round(gx, 2), round(gz, 2))] + path + [(round(dx, 2), round(dz, 2))]
    pts = simplify(pts)
    length = sum(math.dist(a, b) for a, b in zip(pts, pts[1:]))
    out['routes'][str(gp['id'])] = {
        'meters': round(length),
        'minutes': max(1, round(length / WALK_M_PER_MIN)),
        'pts': [[round(x, 2), round(z, 2)] for x, z in pts],
    }
    print(gp['id'], round(length), 'm', len(pts), 'pts')

json.dump(out, open(os.path.join(ROOT, 'data', 'routes.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print('saved data/routes.json')
