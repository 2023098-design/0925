# ─────────────────────────────────────────────────────────────
# 거리 데이터 준비 — 실제 성신여대 앞 거리를 3D 지도로 옮기기 위한 전처리
#
#   python3 tools/prepare_street.py <참고 HTML> <osm.json>
#
#   입력 : _reference/pixel_street_0.html  (사용자가 준 「성신여대 픽셀 거리」 — 건물 윤곽·층수, 간판, 차양,
#                                           가로수, 가로등, 전봇대·전선, 주차된 차, 스쿠터, 횡단보도, 역 출구)
#          blender/cache/osm.json          (OpenStreetMap — 참고 데이터 범위 밖의 건물, 도로 이름)
#   출력 : blender/cache/street_src.json   (Blender 가 쓰는 건물 윤곽 — 블렌더 좌표 X 동, Y 북)
#          data/street.json                (웹이 쓰는 소품 · 간판 · 도로 이름 — three.js 좌표 x 동, z 남)
#          data/geo.json                   (추천 공간 좌표를 참고 데이터의 정확한 값으로 갱신)
# ─────────────────────────────────────────────────────────────
import base64, json, math, os, re, sys
import numpy as np
import cv2
from shapely.geometry import Polygon, Point, LineString
from shapely.strtree import STRtree
from shapely.validation import make_valid

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REF = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, '_reference', 'pixel_street_0.html')
OSM = sys.argv[2] if len(sys.argv) > 2 else os.path.join(ROOT, 'blender', 'cache', 'osm.json')
geo = json.load(open(os.path.join(ROOT, 'data', 'geo.json'), encoding='utf-8'))
LAT0, LON0 = geo['center']['lat'], geo['center']['lng']
KX = 111320 * math.cos(math.radians(LAT0))
KY = 110540
R = 560.0

# 참고 데이터 좌표계: 원점 = 성신여대입구역, x 동쪽, z 남쪽 (최소제곱으로 구한 변환)
REF_LNG0, REF_LAT0, REF_KX, REF_KY = 127.01654374, 37.59272008, 88207.07, 110956.47


def ref2ll(xr, zr):
    return REF_LAT0 - zr / REF_KY, REF_LNG0 + xr / REF_KX


def ll2ours(lat, lng):
    return ((lng - LON0) * KX, -(lat - LAT0) * KY)      # three.js x, z


def ref2ours(xr, zr):
    return ll2ours(*ref2ll(xr, zr))


def r2(v):
    return round(float(v), 2)


src = open(REF, encoding='utf-8').read()


def grab(name):
    i = src.find('const ' + name + '=')
    j = src.index('=', i) + 1
    depth = 0
    for k in range(j, len(src)):
        c = src[k]
        if c in '{[':
            depth += 1
        elif c in '}]':
            depth -= 1
            if depth == 0:
                return json.loads(src[j:k + 1])


D = grab('D')
PR = grab('PR')
vox = re.search(r"const VOX='([^']+)'", src).group(1)

# ── 건물 ────────────────────────────────────────────────────
blds = []
polys = []
for kind, floors, flat in D['blds']:
    pts = [ref2ours(flat[i], flat[i + 1]) for i in range(0, len(flat), 2)]
    if len(pts) < 3:
        continue
    pg = make_valid(Polygon(pts))
    if pg.geom_type != 'Polygon':
        pg = max(getattr(pg, 'geoms', [pg]), key=lambda g: g.area if g.geom_type == 'Polygon' else 0)
        if pg.geom_type != 'Polygon':
            continue
    if pg.area < 6:
        continue
    blds.append({'src': 'ref', 'kind': kind, 'floors': max(1, floors), 'poly': [[r2(x), r2(-z)] for x, z in pg.exterior.coords[:-1]]})
    polys.append(pg)

# 채움 건물: 참고 데이터의 1.5m 복셀 격자에만 있는 건물 → 윤곽선 추출
bin_ = base64.b64decode(vox)
N = D['vx'] * D['vz']
grid = np.zeros(N, dtype=np.uint16)
p = k = 0


def rd():
    global p
    n = sh = 0
    while True:
        b = bin_[p]
        p += 1
        n += (b & 127) << sh
        sh += 7
        if not b & 128:
            return n


while k < N and p < len(bin_):
    v = rd()
    r = rd()
    grid[k:min(N, k + r)] = v
    k += r
grid = grid.reshape(D['vz'], D['vx'])
NB = len(D['blds'])
VS, X0, Z0 = D['VS'], D['X0'], D['Z0']
ids = np.unique(grid[grid > NB])
for vid in ids:
    ys, xs = np.nonzero(grid == vid)
    if len(xs) < 4:
        continue
    x0, y0 = xs.min(), ys.min()
    mask = np.zeros((ys.max() - y0 + 3, xs.max() - x0 + 3), np.uint8)
    mask[ys - y0 + 1, xs - x0 + 1] = 255
    cs, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    for c in cs:
        c = cv2.approxPolyDP(c, 0.7, True).reshape(-1, 2)
        if len(c) < 3:
            continue
        # 격자 칸 모서리 좌표로 (윤곽선은 칸 중심 기준 → 반 칸 바깥으로)
        pts = [ref2ours(X0 + (cx + x0 - 1 + 0.5) * VS, Z0 + (cy + y0 - 1 + 0.5) * VS) for cx, cy in c]
        pg = make_valid(Polygon(pts)).buffer(0.6, join_style=2)
        if pg.geom_type != 'Polygon' or pg.area < 12:
            continue
        floors = int(D['fill'][vid - NB - 1]) if vid - NB - 1 < len(D['fill']) else 2
        # 참고 데이터의 채움 블록은 격자 모양 가짜 건물이라 쓰지 않습니다 (범위 밖은 OSM 실제 건물 사용)
        pass

# 참고 데이터 범위 (three.js 좌표)
corners = [ref2ours(X0, Z0), ref2ours(X0 + D['vx'] * VS, Z0 + D['vz'] * VS)]
bx0, bx1 = sorted([corners[0][0], corners[1][0]])
bz0, bz1 = sorted([corners[0][1], corners[1][1]])

# 참고 데이터 건물 핵심 구역 (이 안에는 절차적 채움 건물을 넣지 않음)
from shapely.ops import unary_union
ref_polys = list(polys)
ref_tree = STRtree(ref_polys)
core = unary_union([q.buffer(22) for q in ref_polys]).buffer(-12)
core_list = [core] if core.geom_type == 'Polygon' else list(core.geoms)
core_out = [[[r2(x), r2(-z)] for x, z in c.exterior.coords[:-1]] for c in core_list if c.area > 2000]

# 범위 밖은 OSM 건물
osm = json.load(open(OSM, encoding='utf-8'))
nodes = {e['id']: (e['lat'], e['lon']) for e in osm['elements'] if e['type'] == 'node'}
ways = [e for e in osm['elements'] if e['type'] == 'way']
n_osm = 0
for w in ways:
    t = w.get('tags', {})
    if 'building' not in t:
        continue
    pts = [ll2ours(*nodes[n]) for n in w['nodes'] if n in nodes]
    if len(pts) < 4:
        continue
    pg = make_valid(Polygon(pts))
    if pg.geom_type != 'Polygon' or pg.area < 6:
        continue
    # 참고 데이터(실측 윤곽)와 겹치면 건너뜀
    hit = False
    for i in ref_tree.query(pg):
        if ref_polys[i].intersection(pg).area > 0.2 * pg.area:
            hit = True
            break
    if hit:
        continue
    lv = t.get('building:levels')
    try:
        floors = max(1, int(float(lv))) if lv else 0
    except ValueError:
        floors = 0
    blds.append({'src': 'osm', 'kind': 2 if t.get('building') in ('university', 'school') else 0, 'floors': floors,
                 'poly': [[r2(x), r2(-z)] for x, z in pg.exterior.coords[:-1]]})
    polys.append(pg)
    n_osm += 1

# ── 벽에 붙이기 (간판 · 차양 · 입구) ──────────────────────
tree = STRtree(polys)


def snap(x, z, a, maxd=4.5):
    pt = Point(x, z)
    best = None
    for i in tree.query(pt.buffer(maxd)):
        pg = polys[i]
        d = pg.exterior.distance(pt)
        if d <= maxd and (best is None or d < best[0]):
            best = (d, pg)
    if best is None:
        return None
    pg = best[1]
    ring = pg.exterior
    s = ring.project(pt)
    q = ring.interpolate(s)
    q2 = ring.interpolate(min(ring.length, s + 0.3))
    q1 = ring.interpolate(max(0, s - 0.3))
    ex, ez = q2.x - q1.x, q2.y - q1.y
    L = math.hypot(ex, ez) or 1
    nx, nz = ez / L, -ex / L                               # 모서리 법선
    if pg.contains(Point(q.x + nx * 0.2, q.y + nz * 0.2)):
        nx, nz = -nx, -nz                                  # 바깥쪽으로
    return q.x, q.y, math.atan2(nx, nz)


def inside(x, z, pad=0):
    return x * x + z * z < (R - pad) ** 2


out = {'note': '실제 거리 소품 위치 — 「성신여대 픽셀 거리」 참고 데이터 · OpenStreetMap', 'signs': [], 'awnings': [], 'trees': [], 'lights': [],
       'poles': [], 'wires': [], 'cars': [], 'scooters': [], 'crosswalks': [], 'exits': [], 'campus': [], 'roads': [], 'lanes': []}
for xr, zr, a, w, y, name, cat in PR['signs']:
    x, z = ref2ours(xr, zr)
    sn = snap(x, z, a)
    if sn:
        out['signs'].append([r2(sn[0]), r2(sn[1]), round(sn[2], 3), r2(w), r2(y), name, cat])
for xr, zr, a, w, ci in PR['awn']:
    x, z = ref2ours(xr, zr)
    sn = snap(x - math.sin(a) * 0.7, z - math.cos(a) * 0.7, a)
    if sn:
        out['awnings'].append([r2(sn[0]), r2(sn[1]), round(sn[2], 3), r2(min(w, 6.5)), ci])
for xr, zr in PR['trees']:
    x, z = ref2ours(xr, zr)
    out['trees'].append([r2(x), r2(z)])
for xr, zr, a in PR['lights']:
    x, z = ref2ours(xr, zr)
    out['lights'].append([r2(x), r2(z), round(a, 3)])
for xr, zr in PR['poles']:
    x, z = ref2ours(xr, zr)
    out['poles'].append([r2(x), r2(z)])
out['wires'] = PR['wires']
for xr, zr, a, ci in PR['cars']:
    x, z = ref2ours(xr, zr)
    out['cars'].append([r2(x), r2(z), round(a, 3), ci])
for xr, zr, a in PR['scoot']:
    x, z = ref2ours(xr, zr)
    out['scooters'].append([r2(x), r2(z), round(a, 3)])
for xr, zr, a, L in PR['cross']:
    x, z = ref2ours(xr, zr)
    out['crosswalks'].append([r2(x), r2(z), round(a, 3), r2(L)])
for n, xr, zr in D['exits']:
    x, z = ref2ours(xr, zr)
    out['exits'].append([n, r2(x), r2(z)])
for n, xr, zr in D['campus']:
    x, z = ref2ours(xr, zr)
    out['campus'].append([n, r2(x), r2(z)])
gx, gz = ref2ours(*D['gate'])
out['gate'] = [r2(gx), r2(gz), D['gate_dir']]
sx, sz = ref2ours(*D['station'])
out['station'] = [r2(sx), r2(sz)]

# 도로 이름 (현재 위치 표지판) · 차가 다니는 차선
MAJOR = {'primary', 'secondary', 'tertiary'}
for w in ways:
    t = w.get('tags', {})
    hw = t.get('highway')
    if not hw or hw in ('footway', 'steps', 'path', 'service', 'track', 'cycleway', 'busway') or t.get('tunnel') == 'yes':
        continue
    pts = [ll2ours(*nodes[n]) for n in w['nodes'] if n in nodes]
    pts = [q for q in pts if inside(*q)]
    if len(pts) < 2:
        continue
    line = [[r2(x), r2(z)] for x, z in pts]
    if t.get('name'):
        out['roads'].append([t['name'], hw, line])
    if hw in MAJOR:
        out['lanes'].append([hw, int(t.get('lanes', '2') or 2) if str(t.get('lanes', '2')).isdigit() else 2, t.get('oneway') == 'yes', line])

# 추천 공간: 참고 데이터의 정확한 좌표 · 입구
name2 = {p['name']: p for p in D['places']}
seed = json.load(open(os.path.join(ROOT, 'seed', 'places.json'), encoding='utf-8'))
for gp in geo['places']:
    sp = next(s for s in seed if s['id'] == gp['id'])
    rp = name2.get(sp['name'])
    if not rp:
        continue
    gp['lat'], gp['lng'] = round(rp['ll'][0], 7), round(rp['ll'][1], 7)
    dx, dz = ref2ours(*rp['door'])
    gp['door'] = [r2(dx), r2(dz)]
geo['note'] = '좌표는 실제 건물 위치 기준 추정값입니다. 정확한 위치는 naver 링크로 확인하세요.'
st = next(l for l in geo['landmarks'] if l['key'] == 'station')
st['lat'], st['lng'] = round(REF_LAT0, 7), round(REF_LNG0, 7)

os.makedirs(os.path.join(ROOT, 'blender', 'cache'), exist_ok=True)
json.dump({'buildings': blds, 'core': core_out, 'ref_bbox': [r2(bx0), r2(bz0), r2(bx1), r2(bz1)]}, open(os.path.join(ROOT, 'blender', 'cache', 'street_src.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
json.dump(out, open(os.path.join(ROOT, 'data', 'street.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
json.dump(geo, open(os.path.join(ROOT, 'data', 'geo.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=2)
from collections import Counter
print('buildings', Counter(b['src'] for b in blds), 'osm', n_osm, '| signs', len(out['signs']), '/', len(PR['signs']),
      'awnings', len(out['awnings']), '/', len(PR['awn']), 'roads', len(out['roads']), 'lanes', len(out['lanes']))
print('ref bbox', bx0, bz0, bx1, bz1)
