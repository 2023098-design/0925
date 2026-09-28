# ─────────────────────────────────────────────────────────────
# 성신여대 앞 실제 거리 3D 지도 빌더 v2 (Blender 3.6+)
#
#   /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P blender/build_map.py [-- --no-render]
#
#   입력 : blender/cache/street_src.json  실측 건물 윤곽·층수 (tools/prepare_street.py 가 만듦)
#          blender/cache/osm.json         OpenStreetMap — 도로·하천·공원·캠퍼스 (© OpenStreetMap contributors, ODbL)
#          data/street.json               횡단보도 위치
#          data/geo.json                  추천 공간 좌표
#   출력 : assets/map/sungshin_map.glb    웹 3D 지도 (Draco)
#          blender/sungshin_map.blend
#          images/hero.jpg · hero.webp    (썸네일 images/places 는 그대로 둠 — --places 로 다시 렌더)
#
#   메쉬 이름 = 웹에서의 역할
#     Buildings · Buildings_Campus · Spot_<id>   건물 (벽 UV: u=벽 방향 m, v=높이 m / 정점색 R 무작위 G 층수 B 종류 A 상가)
#     Roof_Details                              옥상 물탱크 · 실외기 · 계단실
#     Road_Major · Road_Minor · Road_Path       도로 (UV: u=길이 m, v=폭 0~1)
#     Road_Marks · Crosswalks                   차선 · 횡단보도
#     Sidewalks · Curbs                         인도 (0.15m 높이) · 연석
#     Ground · Base · Rim · Campus · Green · Water · RiverBank · Trees · Trunks
#     Pin_<id> · Anchor_<id> · Label_<key>
# ─────────────────────────────────────────────────────────────
import bpy, bmesh, json, math, os, sys, random, hashlib
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
OSM = os.path.join(HERE, 'cache', 'osm.json')
SRC = os.path.join(HERE, 'cache', 'street_src.json')
GEO = os.path.join(ROOT, 'data', 'geo.json')
STREET = os.path.join(ROOT, 'data', 'street.json')
OUT_GLB = os.path.join(ROOT, 'assets', 'map', 'sungshin_map.glb')
OUT_BLEND = os.path.join(HERE, 'sungshin_map.blend')
OUT_IMG = os.path.join(ROOT, 'images')
RENDER = '--no-render' not in sys.argv
PLACES = '--places' in sys.argv

R = 560.0
FLOOR_H = 3.2
geo = json.load(open(GEO, encoding='utf-8'))
LAT0, LON0 = geo['center']['lat'], geo['center']['lng']
KX = 111320 * math.cos(math.radians(LAT0))
KY = 110540
random.seed(925)


def xy(lat, lon):
    return ((lon - LON0) * KX, (lat - LAT0) * KY)


def t2b(x, z):                  # three.js (x, z) → 블렌더 (X, Y)
    return (x, -z)


def hval(s, a=0.0, b=1.0):
    h = int(hashlib.md5(str(s).encode()).hexdigest()[:8], 16) / 0xffffffff
    return a + (b - a) * h


bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.name = 'SungshinStreet'


def coll(name):
    c = bpy.data.collections.new(name)
    scene.collection.children.link(c)
    return c


C_GROUND, C_ROADS, C_BLD, C_NATURE, C_PINS = [coll(n) for n in ('Ground', 'Roads', 'Buildings', 'Nature', 'Pins')]


def srgb(h):
    h = h.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(((v + 0.055) / 1.055) ** 2.4 if v > 0.04045 else v / 12.92 for v in c)


def mat(name, color, rough=0.85, metal=0.0, emit=None, emit_str=0.0, vcol=False):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*srgb(color), 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if vcol:
        a = nt.nodes.new('ShaderNodeVertexColor')
        a.layer_name = 'Col'
        nt.links.new(a.outputs['Color'], b.inputs['Base Color'])
    if emit:
        b.inputs['Emission'].default_value = (*srgb(emit), 1)
        b.inputs['Emission Strength'].default_value = emit_str
    return m


M = {
    'ground': mat('M_Ground', '#cbc5bb'), 'base': mat('M_Base', '#3b3552', 0.6), 'rim': mat('M_Rim', '#f6b9c9', 0.5),
    'campus': mat('M_Campus', '#d9d3c4'), 'green': mat('M_Green', '#9fc58e'), 'water': mat('M_Water', '#6fa9c9', 0.12),
    'bank': mat('M_Bank', '#a9c79a'), 'road_maj': mat('M_RoadMajor', '#44474c', 0.92), 'road_min': mat('M_RoadMinor', '#8d8a84', 0.95),
    'path': mat('M_Path', '#b9b2a6', 0.95), 'marks': mat('M_Marks', '#ffffff', 0.6, vcol=True), 'cross': mat('M_Cross', '#f2f2ee', 0.6),
    'side': mat('M_Sidewalk', '#b8ad9f', 0.9), 'curb': mat('M_Curb', '#d8d3cb', 0.8),
    'bld': mat('M_Building', '#e9e3d8', 0.85, vcol=True), 'bld_camp': mat('M_BuildingCampus', '#c9a58a', 0.85, vcol=True),
    'roofx': mat('M_RoofDetails', '#bfc3c7', 0.7, vcol=True), 'spot': mat('M_Spot', '#ff6f91', 0.5),
    'leaf': mat('M_Leaf', '#6fae5f', 0.9), 'trunk': mat('M_Trunk', '#7a5a42', 0.9),
    'pin_study': mat('M_PinStudy', '#7b61ff', 0.35, emit='#7b61ff', emit_str=0.6),
    'pin_cafe': mat('M_PinCafe', '#ff6f91', 0.35, emit='#ff6f91', emit_str=0.6),
    'pin_dessert': mat('M_PinDessert', '#ffb347', 0.35, emit='#ffb347', emit_str=0.6),
    'station': mat('M_Station', '#4aa3ff', 0.3, emit='#4aa3ff', emit_str=0.8),
}


class MeshBuf:
    """정점 · 면 · 면별 UV · 정점색을 모아 한 번에 메쉬로"""

    def __init__(self):
        self.v, self.f, self.uv, self.c = [], [], [], []
        self.has_uv = self.has_c = False

    def add(self, verts, faces, uvs=None, col=None):
        o = len(self.v)
        self.v.extend(verts)
        self.f.extend([tuple(i + o for i in fc) for fc in faces])
        if uvs is not None:
            self.has_uv = True
            self.uv.extend(uvs)
        else:
            self.uv.extend([[(0, 0)] * len(fc) for fc in faces])
        if col is not None:
            self.has_c = True
            if isinstance(col[0], (list, tuple)):
                self.c.extend(col)
            else:
                self.c.extend([col] * len(verts))
        else:
            self.c.extend([(1, 1, 1, 1)] * len(verts))

    def build(self, name, material, collection, smooth=False):
        if not self.f:
            return None
        me = bpy.data.meshes.new(name)
        me.from_pydata(self.v, [], self.f)
        if self.has_uv:
            ul = me.uv_layers.new(name='UVMap')
            k = 0
            for p, fuv in zip(me.polygons, self.uv):
                for li, uv in zip(p.loop_indices, fuv):
                    ul.data[li].uv = uv
        if self.has_c:
            ca = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
            for i, c in enumerate(self.c):
                ca.data[i].color = c
        me.validate(clean_customdata=False)
        me.update()
        for p in me.polygons:
            p.use_smooth = smooth
        me.materials.append(material)
        ob = bpy.data.objects.new(name, me)
        collection.objects.link(ob)
        return ob


# ── 공용 기하 도구 ─────────────────────────────────────────
def inside(p, r=R):
    return p[0] * p[0] + p[1] * p[1] <= r * r


def area2(poly):
    return sum(poly[i][0] * poly[i - 1][1] - poly[i - 1][0] * poly[i][1] for i in range(len(poly))) / 2


def ccw(poly):
    if len(poly) > 1 and tuple(poly[0]) == tuple(poly[-1]):
        poly = poly[:-1]
    return poly[::-1] if area2(poly) < 0 else poly


def centroid(poly):
    return (sum(p[0] for p in poly) / len(poly), sum(p[1] for p in poly) / len(poly))


def pip(pt, poly):
    x, y = pt
    c = False
    j = len(poly) - 1
    for i in range(len(poly)):
        xi, yi = poly[i]
        xj, yj = poly[j]
        if ((yi > y) != (yj > y)) and (x < (xj - xi) * (y - yi) / ((yj - yi) or 1e-9) + xi):
            c = not c
        j = i
    return c


_CLIP = [(math.cos(k * 2 * math.pi / 160) * R, math.sin(k * 2 * math.pi / 160) * R) for k in range(160)]


def clip_poly_circle(poly):
    out = ccw(list(poly))
    for i in range(len(_CLIP)):
        a, b = _CLIP[i], _CLIP[(i + 1) % len(_CLIP)]
        inp, out = out, []
        if not inp:
            break
        side = lambda p: (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) >= 0

        def inter(p, q):
            x1, y1, x2, y2 = p[0], p[1], q[0], q[1]
            x3, y3, x4, y4 = a[0], a[1], b[0], b[1]
            den = (x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4) or 1e-12
            t = ((x1 - x3) * (y3 - y4) - (y1 - y3) * (x3 - x4)) / den
            return (x1 + t * (x2 - x1), y1 + t * (y2 - y1))
        for j in range(len(inp)):
            cur, prv = inp[j], inp[j - 1]
            if side(cur):
                if not side(prv):
                    out.append(inter(prv, cur))
                out.append(cur)
            elif side(prv):
                out.append(inter(prv, cur))
    return out


def _cross(a, b, r):
    ax, ay = a
    dx, dy = b[0] - ax, b[1] - ay
    A = dx * dx + dy * dy
    B = 2 * (ax * dx + ay * dy)
    Cc = ax * ax + ay * ay - r * r
    disc = max(0, B * B - 4 * A * Cc)
    ts = [(-B + math.sqrt(disc)) / (2 * A), (-B - math.sqrt(disc)) / (2 * A)] if A else [0]
    ts = [t for t in ts if -1e-6 <= t <= 1 + 1e-6] or [0]
    return (ax + dx * ts[0], ay + dy * ts[0])


def clip_line_circle(pts, r=R):
    pieces, cur = [], []
    for i, p in enumerate(pts):
        if inside(p, r):
            if not cur and i > 0:
                cur.append(_cross(pts[i - 1], p, r))
            cur.append(p)
        elif cur:
            cur.append(_cross(cur[-1], p, r))
            pieces.append(cur)
            cur = []
    if len(cur) > 1:
        pieces.append(cur)
    return [c for c in pieces if len(c) > 1]


def offset_line(pts, off):
    """폴리라인을 옆으로 off 만큼 평행 이동 (왼쪽 +)"""
    n = len(pts)
    out = []
    for i in range(n):
        p = Vector((*pts[i], 0))
        if i == 0:
            d = Vector((*pts[1], 0)) - p
        elif i == n - 1:
            d = p - Vector((*pts[i - 1], 0))
        else:
            d1 = (p - Vector((*pts[i - 1], 0))).normalized()
            d2 = (Vector((*pts[i + 1], 0)) - p).normalized()
            d = d1 + d2
            if d.length < 1e-6:
                d = d1
        d.normalize()
        nrm = Vector((-d.y, d.x, 0))
        sc = 1.0
        if 0 < i < n - 1:
            d1 = (p - Vector((*pts[i - 1], 0))).normalized()
            sc = min(1 / max(0.35, nrm.dot(Vector((-d1.y, d1.x, 0)))), 2.2)
        out.append((p.x + nrm.x * off * sc, p.y + nrm.y * off * sc))
    return out


def ribbon(buf, pts, width, z, uvs=True, col=None, caps=False, z_top=None):
    """폴리라인 → 띠. UV u=길이(m) v=0(왼쪽)~1(오른쪽). z_top 을 주면 높이 있는 띠(인도)"""
    n = len(pts)
    if n < 2:
        return
    L = offset_line(pts, width / 2)
    Rr = offset_line(pts, -width / 2)
    acc = [0.0]
    for i in range(1, n):
        acc.append(acc[-1] + math.dist(pts[i], pts[i - 1]))
    zz = z if z_top is None else z_top
    verts = [(x, y, zz) for x, y in L] + [(x, y, zz) for x, y in Rr]
    faces = [(i, n + i, n + i + 1, i + 1) for i in range(n - 1)]
    fuv = [[(acc[i], 0), (acc[i], 1), (acc[i + 1], 1), (acc[i + 1], 0)] for i in range(n - 1)]
    buf.add(verts, faces, fuv if uvs else None, col)
    if caps and width > 3:
        for i in (0, n - 1):
            cx, cy = pts[i]
            seg = 12
            ring = [(cx + math.cos(k * 2 * math.pi / seg) * width / 2, cy + math.sin(k * 2 * math.pi / seg) * width / 2, zz) for k in range(seg)]
            buf.add(ring, [tuple(range(seg))], [[(acc[i], 0.5)] * seg] if uvs else None, col)


def raised_ribbon(buf, pts, width, z0, z1):
    """윗면 + 양옆 벽이 있는 띠 (인도 · 연석)"""
    n = len(pts)
    if n < 2:
        return
    L = offset_line(pts, width / 2)
    Rr = offset_line(pts, -width / 2)
    acc = [0.0]
    for i in range(1, n):
        acc.append(acc[-1] + math.dist(pts[i], pts[i - 1]))
    verts = [(x, y, z1) for x, y in L] + [(x, y, z1) for x, y in Rr] + [(x, y, z0) for x, y in L] + [(x, y, z0) for x, y in Rr]
    faces, uvs = [], []
    for i in range(n - 1):
        faces.append((i, n + i, n + i + 1, i + 1))
        uvs.append([(acc[i], 0), (acc[i], 1), (acc[i + 1], 1), (acc[i + 1], 0)])
        faces.append((2 * n + i, i, i + 1, 2 * n + i + 1))
        uvs.append([(acc[i], -0.1), (acc[i], 0), (acc[i + 1], 0), (acc[i + 1], -0.1)])
        faces.append((n + i, 3 * n + i, 3 * n + i + 1, n + i + 1))
        uvs.append([(acc[i], 1), (acc[i], 1.1), (acc[i + 1], 1.1), (acc[i + 1], 1)])
    buf.add(verts, faces, uvs)


def flat_poly(buf, poly, z, col=None):
    poly = ccw(poly)
    if len(poly) < 3:
        return
    buf.add([(x, y, z) for x, y in poly], [tuple(range(len(poly)))], [[(x, y) for x, y in poly]], col)


# ── 데이터 읽기 ────────────────────────────────────────────
osm = json.load(open(OSM, encoding='utf-8'))
nodes = {e['id']: xy(e['lat'], e['lon']) for e in osm['elements'] if e['type'] == 'node'}
ways = {e['id']: e for e in osm['elements'] if e['type'] == 'way'}
pois = [e for e in osm['elements'] if e['type'] == 'node' and 'tags' in e]
src = json.load(open(SRC, encoding='utf-8'))
street = json.load(open(STREET, encoding='utf-8'))
core = [c for c in src.get('core', [])]


def pts_of(w):
    return [nodes[n] for n in w['nodes'] if n in nodes]


# ── 지면 · 받침 ─────────────────────────────────────────────
def disc(name, r, z, material, collection, seg=160):
    b = MeshBuf()
    ring = [(math.cos(a) * r, math.sin(a) * r, z) for a in [k * 2 * math.pi / seg for k in range(seg)]]
    b.add(ring, [tuple(range(seg))], [[(p[0], p[1]) for p in ring]])
    return b.build(name, material, collection)


disc('Ground', R, 0.0, M['ground'], C_GROUND)
seg = 160
bb = MeshBuf()
top = [(math.cos(k * 2 * math.pi / seg) * (R - 0.4), math.sin(k * 2 * math.pi / seg) * (R - 0.4), -3.0) for k in range(seg)]
bot = [(math.cos(k * 2 * math.pi / seg) * (R - 22), math.sin(k * 2 * math.pi / seg) * (R - 22), -46) for k in range(seg)]
bb.add(top + bot, [(i, seg + i, seg + (i + 1) % seg, (i + 1) % seg) for i in range(seg)] + [tuple(range(2 * seg - 1, seg - 1, -1))])
base_ob = bb.build('Base', M['base'], C_GROUND, smooth=True)
rim = MeshBuf()
ri = [(math.cos(k * 2 * math.pi / seg) * R, math.sin(k * 2 * math.pi / seg) * R, 0.0) for k in range(seg)]
ro = [(math.cos(k * 2 * math.pi / seg) * R, math.sin(k * 2 * math.pi / seg) * R, -3.2) for k in range(seg)]
rim.add(ri + ro, [(i, (i + 1) % seg, seg + (i + 1) % seg, seg + i) for i in range(seg)])
rim_ob = rim.build('Rim', M['rim'], C_GROUND, smooth=True)
for _o in (base_ob, rim_ob):
    _o.visible_shadow = False

# ── 토지 이용 ─────────────────────────────────────────────
b_campus, b_green, b_water = MeshBuf(), MeshBuf(), MeshBuf()
campus_polys = []
for w in ways.values():
    t = w.get('tags', {})
    pts = pts_of(w)
    if len(pts) < 4 or pts[0] != pts[-1] or not any(inside(p, R + 150) for p in pts):
        continue
    poly = clip_poly_circle(pts[:-1])
    if len(poly) < 3:
        continue
    if t.get('amenity') in ('university', 'college', 'school') or t.get('landuse') in ('university', 'school'):
        flat_poly(b_campus, poly, 0.03)
        if '성신' in t.get('name', ''):
            campus_polys.append(pts[:-1])
    elif t.get('leisure') in ('park', 'garden', 'pitch', 'playground') or t.get('landuse') in ('grass', 'forest', 'recreation_ground') or t.get('natural') in ('wood', 'scrub'):
        flat_poly(b_green, poly, 0.06)
    elif t.get('natural') == 'water':
        flat_poly(b_water, poly, 0.1)

# ── 도로 ───────────────────────────────────────────────────
W_MAJ = {'primary': 20, 'primary_link': 9, 'secondary': 15, 'secondary_link': 8, 'tertiary': 11, 'tertiary_link': 7}
W_MIN = {'residential': 6.0, 'unclassified': 6.0, 'living_street': 5.0, 'service': 4.0, 'track': 3.0, 'busway': 7.0}
W_PATH = {'footway': 2.4, 'pedestrian': 4.0, 'path': 2.2, 'steps': 2.4, 'cycleway': 2.4}
SIDE = {'primary': 3.6, 'secondary': 3.0, 'tertiary': 2.4}
b_maj, b_min, b_path, b_bank = MeshBuf(), MeshBuf(), MeshBuf(), MeshBuf()
b_marks, b_side, b_curb = MeshBuf(), MeshBuf(), MeshBuf()
river_lines = []
road_lines = []            # (등급, 폭, 점들) — 채움 건물 · 상가 판정에 사용

# 교차로 노드 (차선 표시를 교차로 안에서 끊기 위해)
use = {}
for w in ways.values():
    hw = w.get('tags', {}).get('highway')
    if hw and hw not in W_PATH:
        for n in set(w['nodes']):
            use[n] = use.get(n, 0) + 1
junctions = [nodes[n] for n, c in use.items() if c > 1 and n in nodes]
jgrid = {}
for p in junctions:
    jgrid.setdefault((int(p[0] // 20), int(p[1] // 20)), []).append(p)


def near_junction(p, d):
    gx, gy = int(p[0] // 20), int(p[1] // 20)
    for i in (-1, 0, 1):
        for j in (-1, 0, 1):
            for q in jgrid.get((gx + i, gy + j), ()):
                if (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2 < d * d:
                    return True
    return False


YEL = (*srgb('#f2c230'), 1)
WHT = (*srgb('#f4f4f0'), 1)


def marks_along(pts, off, width, col, dash=None, z=0.24, skip=9):
    """차선 한 줄: 교차로 근처는 비우고, dash=(칠, 빈칸) 이면 점선"""
    line = offset_line(pts, off)
    seg_pts = []
    for a, b in zip(line, line[1:]):
        L = math.dist(a, b)
        steps = max(1, int(L / 1.0))
        for k in range(steps):
            t = k / steps
            seg_pts.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t))
    seg_pts.append(line[-1])
    run, acc, prev = [], 0.0, None
    for p in seg_pts:
        if prev:
            acc += math.dist(p, prev)
        prev = p
        on = not near_junction(p, skip)
        if dash and on:
            on = (acc % (dash[0] + dash[1])) < dash[0]
        if on:
            run.append(p)
        else:
            if len(run) > 1:
                ribbon(b_marks, run, width, z, uvs=False, col=col)
            run = []
    if len(run) > 1:
        ribbon(b_marks, run, width, z, uvs=False, col=col)


for w in ways.values():
    t = w.get('tags', {})
    pts = pts_of(w)
    if t.get('tunnel') in ('yes', 'building_passage') or t.get('layer', '0').startswith('-'):
        continue
    hw = t.get('highway')
    if not (hw or t.get('waterway')):
        continue
    for piece in clip_line_circle(pts):
        if t.get('waterway') in ('river', 'stream', 'canal'):
            river_lines.append(piece)
            ribbon(b_bank, piece, 32, 0.05, caps=True)
            ribbon(b_water, piece, 13, 0.1, caps=True)
        elif hw in W_MAJ:
            wd = W_MAJ[hw]
            ribbon(b_maj, piece, wd, 0.2, caps=True)
            road_lines.append((hw, wd, piece))
            lanes = t.get('lanes')
            lanes = int(lanes) if lanes and lanes.isdigit() else (6 if hw == 'primary' else 4 if hw == 'secondary' else 2)
            oneway = t.get('oneway') == 'yes'
            if not hw.endswith('_link'):
                if not oneway:
                    marks_along(piece, 0.17, 0.13, YEL)
                    marks_along(piece, -0.17, 0.13, YEL)
                half = wd / 2 - 0.45
                marks_along(piece, half, 0.15, WHT, skip=6)
                marks_along(piece, -half, 0.15, WHT, skip=6)
                per = max(1, lanes // (1 if oneway else 2))
                lw = (half * (2 if oneway else 1)) / per
                for k in range(1, per):
                    o = (-half + k * lw) if oneway else k * lw
                    marks_along(piece, o, 0.13, WHT, dash=(3, 5))
                    if not oneway:
                        marks_along(piece, -o, 0.13, WHT, dash=(3, 5))
                sw = SIDE.get(hw)
                if sw:
                    for sgn in (1, -1):
                        off = sgn * (wd / 2 + sw / 2)
                        sp = offset_line(piece, off)
                        raised_ribbon(b_side, sp, sw, 0.0, 0.36)
                        cp = offset_line(piece, sgn * (wd / 2 + 0.11))
                        raised_ribbon(b_curb, cp, 0.24, 0.0, 0.38)
        elif hw in W_MIN:
            ribbon(b_min, piece, W_MIN[hw], 0.16, caps=True)
            road_lines.append((hw, W_MIN[hw], piece))
        elif hw in W_PATH:
            ribbon(b_path, piece, W_PATH[hw], 0.26)

# 횡단보도 (실제 위치)
b_cross = MeshBuf()
for x3, z3, a, w in street.get('crosswalks', []):
    cx, cy = t2b(x3, z3)
    ux, uy = math.cos(a), math.sin(a)          # three (cos a, -sin a) → 블렌더 y 뒤집기
    vx, vy = -uy, ux
    o = -w / 2 + 0.5
    while o < w / 2 - 0.3:
        px, py = cx + ux * o, cy + uy * o
        quad = [(px + ux * sx + vx * sy, py + uy * sx + vy * sy) for sx, sy in ((-0.275, -1.5), (0.275, -1.5), (0.275, 1.5), (-0.275, 1.5))]
        b_cross.add([(q[0], q[1], 0.25) for q in quad], [(0, 1, 2, 3)])
        o += 1.1

b_campus.build('Campus', M['campus'], C_GROUND)
b_green.build('Green', M['green'], C_NATURE)
b_bank.build('RiverBank', M['bank'], C_NATURE)
b_water.build('Water', M['water'], C_NATURE)
b_maj.build('Road_Major', M['road_maj'], C_ROADS)
b_min.build('Road_Minor', M['road_min'], C_ROADS)
b_path.build('Road_Path', M['path'], C_ROADS)
b_marks.build('Road_Marks', M['marks'], C_ROADS)
b_cross.build('Crosswalks', M['cross'], C_ROADS)
b_side.build('Sidewalks', M['side'], C_ROADS)
b_curb.build('Curbs', M['curb'], C_ROADS)

# ── 건물 (실측 윤곽 · 층수) ─────────────────────────────────
places = geo['places']
cats = {}
try:
    for p in json.load(open(os.path.join(ROOT, 'seed', 'places.json'), encoding='utf-8')):
        cats[p['id']] = p['category']
except Exception:
    pass
place_xy = {p['id']: xy(p['lat'], p['lng']) for p in places}
door_xy = {p['id']: t2b(*p['door']) for p in places if p.get('door')}

# 도로 근처 판정 격자 (상가 1층 · 채움 건물용)
CELL = 4.0
NG = int(2 * R / CELL) + 1
roadcell = bytearray(NG * NG)


def gcell(x, y):
    return int((x + R) / CELL), int((y + R) / CELL)


for hw, wd, pts in road_lines:
    for a, b in zip(pts, pts[1:]):
        L = math.dist(a, b)
        for k in range(int(L / 2) + 1):
            t = min(1, k * 2 / max(L, 1e-6))
            x, y = a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t
            rr = int((wd / 2 + 7) / CELL) + 1
            cx, cy = gcell(x, y)
            for i in range(cx - rr, cx + rr + 1):
                for j in range(cy - rr, cy + rr + 1):
                    if 0 <= i < NG and 0 <= j < NG:
                        roadcell[j * NG + i] = max(roadcell[j * NG + i], 2 if hw in W_MAJ else 1)


def near_road(poly):
    best = 0
    for x, y in poly:
        i, j = gcell(x, y)
        if 0 <= i < NG and 0 <= j < NG:
            best = max(best, roadcell[j * NG + i])
    return best


def est_floors(poly, seed):
    a = abs(area2(poly))
    if a > 1500:
        return int(hval(seed, 5, 9))
    if a > 400:
        return int(hval(seed, 3, 7))
    return int(hval(seed, 2, 5))


def building(buf, poly, H, col, parapet=True):
    """bmesh 로 벽 · 옥상 · 난간을 만들고 벽 UV(u=벽 방향 m, v=높이) 계산"""
    bm = bmesh.new()
    vs = [bm.verts.new((x, y, 0)) for x, y in poly]
    try:
        f = bm.faces.new(vs)
    except ValueError:
        bm.free()
        return
    top = H + (0.9 if parapet else 0)
    ex = bmesh.ops.extrude_face_region(bm, geom=[f])
    nv = [e for e in ex['geom'] if isinstance(e, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, verts=nv, vec=(0, 0, top))
    bm.faces.remove(f) if f.is_valid else None
    if parapet:
        topf = [e for e in ex['geom'] if isinstance(e, bmesh.types.BMFace)]
        try:
            bmesh.ops.inset_region(bm, faces=topf, thickness=0.28, depth=0, use_even_offset=True)
            inner = list({v for fc in topf for v in fc.verts})
            # 뾰족한 모서리에서 안쪽 점이 밖으로 튀면(긴 막대처럼 보임) 난간 없이 다시 만들기
            cx, cy = centroid(poly)
            rmax = max(math.dist((cx, cy), p) for p in poly) + 0.05
            if any((not pip((v.co.x, v.co.y), poly)) or math.dist((cx, cy), (v.co.x, v.co.y)) > rmax for v in inner):
                bm.free()
                return building(buf, poly, H, col, parapet=False)
            bmesh.ops.translate(bm, verts=inner, vec=(0, 0, -0.9))
        except Exception:
            pass
    bm.normal_update()
    verts = [tuple(v.co) for v in bm.verts]
    idx = {v: i for i, v in enumerate(bm.verts)}
    faces, uvs = [], []
    for fc in bm.faces:
        n = fc.normal
        loop = [idx[v] for v in fc.verts]
        if abs(n.z) > 0.7:
            fuv = [(v.co.x, v.co.y) for v in fc.verts]
        else:
            tx, ty = -n.y, n.x
            L = math.hypot(tx, ty) or 1
            tx, ty = tx / L, ty / L
            fuv = [(v.co.x * tx + v.co.y * ty, v.co.z) for v in fc.verts]
        faces.append(tuple(loop))
        uvs.append(fuv)
    bm.free()
    buf.add(verts, faces, uvs, col)


b_bld, b_camp, b_roof = MeshBuf(), MeshBuf(), MeshBuf()
footprints = []
spot_of = {}
KIND_B = {0: 0.0, 1: 0.33, 2: 0.66, 3: 0.0}
for k, b in enumerate(src['buildings']):
    poly = ccw([tuple(p) for p in b['poly']])
    if len(poly) < 3:
        continue
    c = centroid(poly)
    if not inside(c, R - 8) or not all(inside(p, R - 2) for p in poly):
        continue
    footprints.append((k, b, poly, c))

# 추천 공간 건물 = 입구 좌표에서 가장 가까운 윤곽
for pid, dpt in door_xy.items():
    best, bd = None, 1e9
    for i, (k, b, poly, c) in enumerate(footprints):
        if abs(c[0] - dpt[0]) > 60 or abs(c[1] - dpt[1]) > 60:
            continue
        if pip(dpt, poly):
            best, bd = i, 0
            break
        d = min(math.dist(dpt, p) for p in poly)
        if d < bd:
            best, bd = i, d
    if best is not None and bd < 12:
        spot_of[best] = pid

roof_of = {}
WT = (*srgb('#e8edf2'), 1)
for i, (k, b, poly, c) in enumerate(footprints):
    floors = b['floors'] or est_floors(poly, k)
    H = floors * FLOOR_H + 0.3
    kind = b.get('kind', 0)
    in_campus = kind == 2 or any(pip(c, cp) for cp in campus_polys)
    nr = near_road(poly)
    shop = 1.0 if (nr and not in_campus and floors <= 9) else 0.0
    col = (hval(k), min(1.0, floors / 10), 0.66 if in_campus else KIND_B.get(kind, 0.0), shop)
    if i in spot_of:
        pid = spot_of[i]
        sb = MeshBuf()
        building(sb, poly, max(H, 7), col)
        cat = cats.get(pid, '카페')
        m = M['pin_study'] if cat == '스터디카페' else (M['pin_dessert'] if cat == '디저트카페' else M['spot'])
        sb.build(f'Spot_{pid}', m, C_BLD)
        roof_of[pid] = max(H, 7)
        continue
    building(b_camp if in_campus else b_bld, poly, H, col)
    # 옥상 설비 (물탱크 · 실외기 · 계단실)
    a = abs(area2(poly))
    if floors >= 3 and a > 70 and pip(c, poly):
        r = random.random
        if r() < 0.55:
            s = 1.6 + r() * 1.2
            h = 2.4
            q = [(c[0] - s, c[1] - s), (c[0] + s, c[1] - s), (c[0] + s, c[1] + s), (c[0] - s, c[1] + s)]
            if all(pip(p, poly) for p in q):
                o = len(b_roof.v)
                building(b_roof, q, h, (0.8, 0.8, 0.78, 1), parapet=False)
                for v in range(o, len(b_roof.v)):
                    x, y, z = b_roof.v[v]
                    b_roof.v[v] = (x, y, z + H)
        if r() < 0.5:
            tx, ty = c[0] + (r() - 0.5) * 3, c[1] + (r() - 0.5) * 3
            segn = 10
            rad = 0.9
            ring0 = [(tx + math.cos(t_) * rad, ty + math.sin(t_) * rad) for t_ in [j * 2 * math.pi / segn for j in range(segn)]]
            if all(pip(p, poly) for p in ring0):
                o = len(b_roof.v)
                building(b_roof, ring0, 1.6, (*srgb('#3f7fbf'), 1) if r() < 0.5 else WT, parapet=False)
                for v in range(o, len(b_roof.v)):
                    x, y, z = b_roof.v[v]
                    b_roof.v[v] = (x, y, z + H + 0.4)
        for _ in range(int(r() * 3)):
            ax, ay = c[0] + (r() - 0.5) * 4, c[1] + (r() - 0.5) * 4
            q = [(ax - 0.45, ay - 0.35), (ax + 0.45, ay - 0.35), (ax + 0.45, ay + 0.35), (ax - 0.45, ay + 0.35)]
            if all(pip(p, poly) for p in q):
                o = len(b_roof.v)
                building(b_roof, q, 0.75, (*srgb('#d9dcdf'), 1), parapet=False)
                for v in range(o, len(b_roof.v)):
                    x, y, z = b_roof.v[v]
                    b_roof.v[v] = (x, y, z + H)

b_bld.build('Buildings', M['bld'], C_BLD)
b_camp.build('Buildings_Campus', M['bld_camp'], C_BLD)
b_roof.build('Roof_Details', M['roofx'], C_BLD)
print('buildings', len(footprints), 'spots', sorted(spot_of.values()))

# ── 나무 (공원 · 성북천 — 거리 가로수는 웹에서 실제 위치로 배치) ─────
b_leaf, b_trunk = MeshBuf(), MeshBuf()


def tree(x, y, s):
    hgt = 3.2 * s
    tw = 0.3 * s
    b_trunk.add([(x - tw, y - tw, 0), (x + tw, y - tw, 0), (x + tw, y + tw, 0), (x - tw, y + tw, 0),
                 (x - tw, y - tw, hgt), (x + tw, y - tw, hgt), (x + tw, y + tw, hgt), (x - tw, y + tw, hgt)],
                [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)])
    r = 2.6 * s
    cz = hgt + r * 0.9
    k = 7
    ring = [(x + math.cos(a) * r, y + math.sin(a) * r, cz) for a in [j * 2 * math.pi / k + s for j in range(k)]]
    b_leaf.add(ring + [(x, y, cz + r * 1.2), (x, y, cz - r * 0.8)], [(j, (j + 1) % k, k) for j in range(k)] + [((j + 1) % k, j, k + 1) for j in range(k)])


for line in river_lines:
    for a, b in zip(line, line[1:]):
        L = math.dist(a, b)
        steps = int(L / 10)
        for sgn in (-1, 1):
            for k in range(steps):
                t = (k + random.random() * 0.4) / max(1, steps)
                x, y = a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t
                dx, dy = (b[0] - a[0]) / L, (b[1] - a[1]) / L
                off = 12 + random.random() * 3
                px, py = x - dy * off * sgn, y + dx * off * sgn
                if inside((px, py), R - 4):
                    tree(px, py, 0.8 + random.random() * 0.5)
for w in ways.values():
    t = w.get('tags', {})
    if t.get('leisure') in ('park', 'garden') or t.get('landuse') in ('grass', 'forest') or t.get('natural') == 'wood':
        pts = pts_of(w)
        if len(pts) < 4:
            continue
        poly = pts[:-1]
        xs, ys = [p[0] for p in poly], [p[1] for p in poly]
        for _ in range(min(70, int(abs(area2(poly)) / 160))):
            px, py = random.uniform(min(xs), max(xs)), random.uniform(min(ys), max(ys))
            if pip((px, py), poly) and inside((px, py), R - 4):
                tree(px, py, 0.8 + random.random() * 0.6)
b_leaf.build('Trees', M['leaf'], C_NATURE)
b_trunk.build('Trunks', M['trunk'], C_NATURE)


# ── 핀 · 앵커 · 라벨 ────────────────────────────────────────
def pin(name, x, y, z, material):
    b = MeshBuf()
    r = 4.2
    k = 20
    ring = [(math.cos(j * 2 * math.pi / k) * r, math.sin(j * 2 * math.pi / k) * r, r * 1.6) for j in range(k)]
    b.add(ring + [(0, 0, 0)], [(j, (j + 1) % k, k) for j in range(k)][::-1])
    vs, fs = [], []
    for ri in range(9):
        th = (ri / 8) * math.pi / 2
        for j in range(k):
            a = j * 2 * math.pi / k
            vs.append((math.cos(a) * r * math.cos(th), math.sin(a) * r * math.cos(th), r * 1.6 + r * math.sin(th)))
    for ri in range(8):
        for j in range(k):
            a0, a1 = ri * k + j, ri * k + (j + 1) % k
            fs.append((a0, a1, a1 + k, a0 + k))
    b.add(vs, fs)
    ob = b.build(name, material, C_PINS, smooth=True)
    ob.location = (x, y, z)
    return ob


for p in places:
    x, y = place_xy[p['id']]
    cat = cats.get(p['id'], '카페')
    m = M['pin_study'] if cat == '스터디카페' else (M['pin_dessert'] if cat == '디저트카페' else M['pin_cafe'])
    pin(f"Pin_{p['id']}", x, y, roof_of.get(p['id'], 12) + 6, m)
    e = bpy.data.objects.new(f"Anchor_{p['id']}", None)
    e.location = (x, y, roof_of.get(p['id'], 12))
    C_PINS.objects.link(e)
for lm in geo['landmarks']:
    e = bpy.data.objects.new(f"Label_{lm['key']}", None)
    e.location = (*xy(lm['lat'], lm['lng']), 2)
    C_PINS.objects.link(e)

# ── 조명 · 카메라 · 월드 ──────────────────────────────────
world = bpy.data.worlds.new('World')
scene.world = world
world.use_nodes = True
bg = world.node_tree.nodes['Background']
bg.inputs['Color'].default_value = (*srgb('#cfe3f5'), 1)
bg.inputs['Strength'].default_value = 0.8
sun_d = bpy.data.lights.new('Sun', 'SUN')
sun_d.energy = 3.4
sun_d.angle = math.radians(3)
sun_d.shadow_cascade_max_distance = 3500
sun_d.shadow_cascade_count = 4
sun = bpy.data.objects.new('Sun', sun_d)
sun.rotation_euler = (math.radians(42), math.radians(8), math.radians(-38))
scene.collection.objects.link(sun)
cam_d = bpy.data.cameras.new('Camera')
cam_d.lens = 50
cam_d.clip_start = 4
cam_d.clip_end = 8000
cam = bpy.data.objects.new('Camera', cam_d)
scene.collection.objects.link(cam)
scene.camera = cam


def look(cam, target, dist, elev, azim):
    t = Vector(target)
    d = Vector((math.cos(math.radians(elev)) * math.sin(math.radians(azim)), -math.cos(math.radians(elev)) * math.cos(math.radians(azim)), math.sin(math.radians(elev))))
    cam.location = t + d * dist
    cam.rotation_euler = (t - cam.location).to_track_quat('-Z', 'Y').to_euler()


look(cam, (0, 0, 0), 1650, 42, 20)

# ── 저장 · 내보내기 ─────────────────────────────────────────
os.makedirs(os.path.dirname(OUT_GLB), exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=OUT_BLEND, compress=True)
bpy.ops.export_scene.gltf(
    filepath=OUT_GLB, export_format='GLB', export_apply=True, export_yup=True,
    export_cameras=False, export_lights=False, export_extras=False, export_colors=True,
    export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=6,
    export_draco_position_quantization=16, export_draco_normal_quantization=8, export_draco_texcoord_quantization=14,
)
print('GLB', os.path.getsize(OUT_GLB), 'bytes')

if RENDER:
    scene.render.engine = 'BLENDER_EEVEE'
    try:
        ee = scene.eevee
        ee.use_gtao = True
        ee.gtao_distance = 8
        ee.use_soft_shadows = True
        ee.shadow_cascade_size = '4096'
        ee.taa_render_samples = 48
    except Exception:
        pass
    for o in (base_ob, rim_ob):
        o.hide_render = False
    scene.view_settings.view_transform = 'Filmic'
    scene.view_settings.look = 'Medium Contrast'
    scene.render.image_settings.file_format = 'JPEG'
    scene.render.image_settings.quality = 88
    scene.render.resolution_x, scene.render.resolution_y = 1600, 1000
    look(cam, (-40, 20, 0), 1350, 48, 18)
    scene.render.filepath = os.path.join(OUT_IMG, 'hero.jpg')
    bpy.ops.render.render(write_still=True)
    if PLACES:
        os.makedirs(os.path.join(OUT_IMG, 'places'), exist_ok=True)
        scene.render.resolution_x, scene.render.resolution_y = 800, 600
        for p in places:
            x, y = place_xy[p['id']]
            look(cam, (x, y, 6), 120, 32, 30 + p['id'] * 23)
            scene.render.filepath = os.path.join(OUT_IMG, 'places', f"{p['id']}.jpg")
            bpy.ops.render.render(write_still=True)
print('DONE')
