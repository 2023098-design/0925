# ─────────────────────────────────────────────────────────────
# 거리 소품 원형 빌더 (Blender 3.6+) — 웹에서 실제 위치(data/street.json)에 인스턴스로 배치
#
#   /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P blender/build_props.py
#
#   출력 : assets/map/props.glb
#     Prop_Lamp        가로등 (앞 = 블렌더 -Y → 웹 +Z)
#     Prop_Pole · Prop_PoleT   전봇대 · 변압기 달린 전봇대
#     Prop_Tree · Prop_TreePink · Prop_TreeGinkgo   느티나무 · 벚나무 · 은행나무
#     Prop_CarBody · Prop_CarDetail   승용차 (차체만 색을 바꿀 수 있게 분리)
#     Prop_Scooter · Prop_Exit (지하철 출입구) · Prop_Bollard · Prop_Bench
# ─────────────────────────────────────────────────────────────
import bpy, bmesh, math, os, random
from mathutils import Vector, Matrix

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
OUT = os.path.join(ROOT, 'assets', 'map', 'props.glb')
random.seed(7)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def srgb(h):
    h = h.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(((v + 0.055) / 1.055) ** 2.4 if v > 0.04045 else v / 12.92 for v in c)


MATS = {}


def mat(name, hexcol, rough=0.7, metal=0.0, emit=0.0, alpha=1.0):
    if name in MATS:
        return MATS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*srgb(hexcol), 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if emit:
        b.inputs['Emission'].default_value = (*srgb(hexcol), 1)
        b.inputs['Emission Strength'].default_value = emit
    if alpha < 1:
        b.inputs['Alpha'].default_value = alpha
        m.blend_method = 'BLEND'
    MATS[name] = m
    return m


parts = []


def add(prim, name, loc, scale=(1, 1, 1), rot=(0, 0, 0), material=None, **kw):
    getattr(bpy.ops.mesh, prim)(**kw)
    o = bpy.context.active_object
    o.name = name
    o.location = loc
    o.scale = scale
    o.rotation_euler = rot
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    if material:
        o.data.materials.append(material)
    for p in o.data.polygons:
        p.use_smooth = prim in ('primitive_cylinder_add', 'primitive_uv_sphere_add', 'primitive_ico_sphere_add', 'primitive_cone_add')
    parts.append(o)
    return o


def box(name, loc, size, material, bevel=0.0):
    o = add('primitive_cube_add', name, loc, (size[0] / 2, size[1] / 2, size[2] / 2), material=material, size=2)
    if bevel:
        m = o.modifiers.new('b', 'BEVEL')
        m.width = bevel
        m.segments = 2
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.modifier_apply(modifier='b')
    return o


def cyl(name, loc, r, h, material, verts=12, r2=None, rot=(0, 0, 0)):
    if r2 is None:
        return add('primitive_cylinder_add', name, loc, rot=rot, material=material, radius=r, depth=h, vertices=verts)
    return add('primitive_cone_add', name, loc, rot=rot, material=material, radius1=r, radius2=r2, depth=h, vertices=verts)


def join(name, objs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    o = bpy.context.active_object
    o.name = name
    o.data.name = name
    parts.clear()
    return o


GRAY = mat('P_MetalGray', '#5b6066', 0.5, 0.6)
CONC = mat('P_Concrete', '#a9a8a2', 0.95)
LAMP = mat('P_LampGlow', '#fff1cf', 0.3, emit=0.0)
DARK = mat('P_Dark', '#1d1f22', 0.6)
GLASS = mat('P_Glass', '#2b3a48', 0.08, 0.2)
WHITE = mat('P_White', '#f2f2ee', 0.5)
HEAD = mat('P_Headlight', '#fff8e6', 0.2, emit=0.0)
TAIL = mat('P_Taillight', '#c0392b', 0.3, emit=0.0)
BARK = mat('P_Bark', '#6d5140', 0.95)
TRANS = mat('P_Transformer', '#7d8084', 0.6, 0.3)
LINE4 = mat('P_Line4', '#00a5de', 0.4)
EXITG = mat('P_ExitGlass', '#9fc0d6', 0.05, 0.1, alpha=0.45)

# 가로등 — 회색 기둥 · 곡선 팔 · LED 등기구
g = [cyl('pole', (0, 0, 3.75), 0.1, 7.5, GRAY, r2=0.075),
     box('base', (0, 0, 0.25), (0.34, 0.34, 0.5), GRAY),
     box('arm', (0, -0.95, 7.55), (0.08, 1.9, 0.08), GRAY),
     box('arm2', (0, -0.45, 7.3), (0.06, 0.9, 0.06), GRAY),
     box('head', (0, -1.85, 7.5), (0.34, 0.8, 0.14), GRAY, 0.02),
     box('glow', (0, -1.85, 7.42), (0.28, 0.7, 0.04), LAMP)]
join('Prop_Lamp', g)

# 전봇대 · 변압기
for name, tr in (('Prop_Pole', False), ('Prop_PoleT', True)):
    g = [cyl('p', (0, 0, 5.25), 0.17, 10.5, CONC, r2=0.12, verts=10),
         box('arm', (0, 0, 9.5), (1.9, 0.12, 0.12), CONC),
         box('arm2', (0, 0, 8.7), (1.3, 0.1, 0.1), CONC)]
    for x in (-0.8, -0.3, 0.3, 0.8):
        g.append(cyl('ins', (x, 0, 9.66), 0.05, 0.2, WHITE, verts=6))
    for k in range(4):
        g.append(box('step', (0.12 if k % 2 else -0.12, 0, 2.5 + k * 0.9), (0.24, 0.04, 0.04), GRAY))
    if tr:
        g.append(cyl('tr', (0.38, 0, 7.6), 0.3, 1.0, TRANS, verts=12))
        g.append(cyl('tr2', (-0.38, 0, 7.6), 0.3, 1.0, TRANS, verts=12))
    join(name, g)


# 나무 — 줄기 + 잎 덩어리 여러 개 (정점색으로 명암)
def tree(name, leaf_hex, shape):
    leaf = mat(f'P_Leaf_{name}', leaf_hex, 0.9)
    g = [cyl('trunk', (0, 0, 1.7), 0.2, 3.4, BARK, r2=0.13, verts=8)]
    g.append(cyl('br1', (0.4, 0, 3.4), 0.07, 1.3, BARK, verts=6, rot=(0, 0.6, 0)))
    g.append(cyl('br2', (-0.35, 0.2, 3.5), 0.07, 1.3, BARK, verts=6, rot=(0.4, -0.6, 0)))
    blobs = [(0, 0, 4.9, 2.1), (1.2, 0.3, 4.4, 1.5), (-1.1, -0.2, 4.5, 1.6), (0.2, 1.1, 4.6, 1.5), (-0.2, -1.1, 4.4, 1.5), (0.1, 0.1, 6.1, 1.4)]
    if shape == 'tall':
        blobs = [(0, 0, 4.6, 1.5), (0, 0, 6.0, 1.3), (0, 0, 7.2, 0.9), (0.6, 0.2, 5.2, 1.0), (-0.6, -0.2, 5.4, 1.0)]
    for i, (x, y, z, r) in enumerate(blobs):
        o = add('primitive_ico_sphere_add', f'leaf{i}', (x, y, z), (r, r, r * 0.86), material=leaf, subdivisions=2, radius=1)
        for v in o.data.vertices:
            v.co += Vector((random.uniform(-0.12, 0.12), random.uniform(-0.12, 0.12), random.uniform(-0.1, 0.1))) * r
        g.append(o)
    ob = join(name, g)
    # 잎 정점색: 아래쪽 어둡게 · 위쪽 밝게 (가짜 앰비언트 오클루전)
    ca = ob.data.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
    for i, v in enumerate(ob.data.vertices):
        k = max(0.55, min(1.1, 0.55 + (v.co.z - 3.0) / 5.0))
        ca.data[i].color = (k, k, k, 1)


tree('Prop_Tree', '#5f9e4c', 'round')
tree('Prop_TreePink', '#f2b6c8', 'round')
tree('Prop_TreeGinkgo', '#9cc24a', 'tall')

# 승용차 — 차체(색 바뀜) + 유리 · 바퀴 · 등(고정)
body = mat('P_CarPaint', '#ffffff', 0.25, 0.3)
g = [box('lower', (0, 0, 0.62), (1.8, 4.35, 0.62), body, 0.12),
     box('cabin', (0, 0.25, 1.18), (1.62, 2.3, 0.55), body, 0.1)]
join('Prop_CarBody', g)
g = [box('glassF', (0, -0.88, 1.2), (1.5, 0.05, 0.46), GLASS),
     box('glassR', (0, 1.38, 1.2), (1.5, 0.05, 0.44), GLASS),
     box('glassL', (-0.815, 0.25, 1.2), (0.03, 2.05, 0.4), GLASS),
     box('glassRt', (0.815, 0.25, 1.2), (0.03, 2.05, 0.4), GLASS),
     box('hl1', (-0.6, -2.17, 0.72), (0.4, 0.04, 0.14), HEAD), box('hl2', (0.6, -2.17, 0.72), (0.4, 0.04, 0.14), HEAD),
     box('tl1', (-0.65, 2.17, 0.78), (0.35, 0.04, 0.12), TAIL), box('tl2', (0.65, 2.17, 0.78), (0.35, 0.04, 0.12), TAIL),
     box('plate', (0, -2.18, 0.5), (0.5, 0.02, 0.12), WHITE)]
for sx in (-0.82, 0.82):
    for sy in (-1.35, 1.35):
        g.append(cyl('wheel', (sx, sy, 0.34), 0.34, 0.24, DARK, verts=14, rot=(0, math.pi / 2, 0)))
join('Prop_CarDetail', g)

# 스쿠터
sc = mat('P_ScooterPaint', '#ffffff', 0.35, 0.2)
g = [box('deck', (0, 0, 0.42), (0.36, 1.3, 0.12), sc, 0.04), box('seat', (0, 0.3, 0.78), (0.32, 0.7, 0.14), DARK, 0.04),
     box('rear', (0, 0.35, 0.58), (0.36, 0.9, 0.34), sc, 0.08), box('front', (0, -0.58, 0.72), (0.34, 0.18, 0.7), sc, 0.06),
     box('bar', (0, -0.62, 1.12), (0.62, 0.05, 0.05), DARK), cyl('fw', (0, -0.62, 0.24), 0.24, 0.1, DARK, verts=12, rot=(0, math.pi / 2, 0)),
     cyl('rw', (0, 0.58, 0.24), 0.24, 0.12, DARK, verts=12, rot=(0, math.pi / 2, 0))]
join('Prop_Scooter', g)

# 지하철 출입구 (유리 캐노피 · 4호선 하늘색 띠)
g = [box('roof', (0, 0, 2.62), (2.9, 4.7, 0.16), GRAY), box('band', (0, -2.34, 2.42), (2.9, 0.06, 0.28), LINE4),
     box('glassL', (-1.4, 0.1, 1.3), (0.04, 4.4, 2.5), EXITG), box('glassR', (1.4, 0.1, 1.3), (0.04, 4.4, 2.5), EXITG),
     box('glassB', (0, 2.3, 1.3), (2.8, 0.04, 2.5), EXITG)]
for sx in (-1.4, 1.4):
    for sy in (-2.3, 2.3):
        g.append(box('post', (sx, sy, 1.3), (0.08, 0.08, 2.6), GRAY))
join('Prop_Exit', g)

# 볼라드 · 벤치
join('Prop_Bollard', [cyl('b', (0, 0, 0.45), 0.1, 0.9, GRAY, verts=10), cyl('bt', (0, 0, 0.92), 0.11, 0.06, WHITE, verts=10)])
join('Prop_Bench', [box('seat', (0, 0, 0.45), (1.6, 0.42, 0.06), mat('P_Wood', '#9a6b45', 0.8)), box('back', (0, 0.2, 0.72), (1.6, 0.05, 0.36), MATS['P_Wood']),
                    box('l1', (-0.7, 0, 0.22), (0.06, 0.4, 0.44), GRAY), box('l2', (0.7, 0, 0.22), (0.06, 0.4, 0.44), GRAY)])

for o in bpy.data.objects:
    o.location = (0, 0, 0)
os.makedirs(os.path.dirname(OUT), exist_ok=True)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_apply=True, export_yup=True, export_colors=True,
                          export_cameras=False, export_lights=False)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, 'props.blend'), compress=True)
print('PROPS', os.path.getsize(OUT), sorted(o.name for o in bpy.data.objects))
