# Blenderでゲーム用モデルを作り models.glb に書き出す
# 実行: blender -b -P build_models.py -- out.glb   (または bpy モジュールで python build_models.py out.glb)
import bpy, bmesh, math, random, sys
from mathutils import Vector
out = sys.argv[-1] if sys.argv[-1].endswith('.glb') else 'models.glb'
random.seed(7)
bpy.ops.wm.read_factory_settings(use_empty=True)
mats = {}
def mat(name, rgb, metal=0.0, rough=0.6, emit=None):
    if name in mats: return mats[name]
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*rgb, 1); b.inputs['Metallic'].default_value = metal
    b.inputs['Roughness'].default_value = rough
    if emit: b.inputs['Emission Color'].default_value = (*emit, 1); b.inputs['Emission Strength'].default_value = 1.0
    mats[name] = m; return m
def obj_from(bm, name, material=None):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
    if material: me.materials.append(material)
    return o
def join(objs, name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]; bpy.ops.object.join()
    o = bpy.context.active_object; o.name = name
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    return o
def shade_smooth(o, angle=40):
    for p in o.data.polygons: p.use_smooth = True
    try: o.data.set_sharp_from_angle(angle=math.radians(angle))
    except Exception: pass

# ---------- 戦闘機（機首 +Y = three.js の -Z）
def loft(sections, segs=16):
    """sections: [(y, rx, rz, zoff)] の断面を繋いだ胴体"""
    bm = bmesh.new(); rings = []
    for y, rx, rz, zo in sections:
        ring = [bm.verts.new((rx*math.cos(2*math.pi*i/segs), y, zo+rz*math.sin(2*math.pi*i/segs))) for i in range(segs)]
        rings.append(ring)
    for a, b in zip(rings, rings[1:]):
        for i in range(segs):
            bm.faces.new((a[i], a[(i+1)%segs], b[(i+1)%segs], b[i]))
    bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1])
    return bm
def wing(span, root, tip, sweep, thick, y0, z0, dihedral=0.0, mirror=True):
    """台形翼（翼型風に中央が厚い）"""
    objs = []
    for s in ([1, -1] if mirror else [1]):
        bm = bmesh.new()
        pts = [(0, y0, 0), (0, y0-root, 0), (s*span, y0-sweep-tip, span*dihedral), (s*span, y0-sweep, span*dihedral)]
        top = [bm.verts.new((x, y, z0+z+thick*(1 if i in (0,1) else .4)/2)) for i,(x,y,z) in enumerate(pts)]
        bot = [bm.verts.new((x, y, z0+z-thick*(1 if i in (0,1) else .4)/2)) for i,(x,y,z) in enumerate(pts)]
        bm.faces.new(top); bm.faces.new(bot[::-1])
        for i in range(4):
            j = (i+1) % 4; bm.faces.new((top[j], top[i], bot[i], bot[j]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        objs.append(obj_from(bm, 'w'))
    return objs
def jet(name, body, accent, glass):
    mb, ma, mg = mat(name+'_body', body, .3, .4), mat(name+'_accent', accent, .2, .5), mat('canopy', glass, .6, .1)
    mn = mat('nozzle', (.12, .12, .14), .8, .3); mf = mat('flame', (1, .5, .1), emit=(1, .45, .05))
    fus = obj_from(loft([(3.2, .02, .02, 0), (2.6, .28, .26, 0), (1.6, .5, .45, .02), (0, .62, .55, .05),
                         (-1.4, .62, .5, .05), (-2.3, .5, .42, .05), (-2.6, .42, .38, .05)]), 'f', mb)
    shade_smooth(fus)
    can = obj_from(loft([(1.9, .05, .04, .35), (1.3, .3, .3, .42), (.4, .32, .34, .42), (-.3, .2, .2, .45), (-.6, .05, .04, .5)], 12), 'c', mg)
    shade_smooth(can, 80)
    parts = [fus, can]
    for o in wing(3.4, 2.2, .7, 1.6, .16, .4, 0, .04): o.data.materials.append(mb); parts.append(o)
    for o in wing(1.4, .9, .4, .6, .1, -1.6, .05, .1): o.data.materials.append(ma); parts.append(o)
    for s in (1, -1):  # 双垂直尾翼（少し外傾）
        v = wing(1.3, 1.0, .45, .75, .1, -1.3, 0, 0, mirror=False)[0]
        v.rotation_euler = (0, math.radians(-90 + s*20), 0); v.location = (s*.3, 0, .35)
        v.data.materials.append(ma); parts.append(v)
    for s in (1, -1):  # 翼端ミサイル
        bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=.07, depth=1.4, location=(s*3.45, -.4, -.05), rotation=(math.pi/2, 0, 0))
        m = bpy.context.active_object; m.data.materials.append(mat('missile', (.85, .85, .85), .3, .4)); parts.append(m)
    bpy.ops.mesh.primitive_cylinder_add(vertices=14, radius=.38, depth=.35, location=(0, -2.7, .05), rotation=(math.pi/2, 0, 0))
    n = bpy.context.active_object; n.data.materials.append(mn); parts.append(n)
    bpy.ops.mesh.primitive_cone_add(vertices=12, radius1=.3, depth=1.2, location=(0, -3.4, .05), rotation=(-math.pi/2, 0, 0))
    fl = bpy.context.active_object; fl.data.materials.append(mf); parts.append(fl)
    return join(parts, name)
jet('player', (.88, .9, .93), (.1, .45, .9), (.25, .55, .8))
jet('enemy', (.35, .08, .08), (.12, .12, .12), (.9, .6, .1))

# ---------- ビル（底面 y=0、幅・奥行・高さ 1 の単位サイズ。窓の帯つき）
def building(name, wall, kind):
    mw = mat(name+'_wall', wall, .1, .7); mwin = mat('window', (.12, .2, .32), .9, .08, emit=(.18, .26, .4))
    mr = mat('roof', (.3, .3, .32), 0, .9)
    parts = []
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, .5)); b = bpy.context.active_object; b.data.materials.append(mw); parts.append(b)
    floors = 14
    for i in range(floors):  # 窓の帯（少し張り出したガラス）
        z = (i + .55) / floors
        bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, z)); w = bpy.context.active_object
        w.scale = (1.01, 1.01, .45/floors) if kind != 'glass' else (1.005, 1.005, .8/floors)
        w.data.materials.append(mwin); parts.append(w)
    if kind == 'step':  # 屋上の塔屋
        bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 1.03)); t = bpy.context.active_object; t.scale = (.6, .6, .06); t.data.materials.append(mr); parts.append(t)
    else:
        bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 1.005)); t = bpy.context.active_object; t.scale = (1.02, 1.02, .01); t.data.materials.append(mr); parts.append(t)
    return join(parts, name)
building('bld_a', (.55, .6, .68), 'flat')
building('bld_b', (.75, .7, .6), 'step')
building('bld_c', (.3, .38, .48), 'glass')
building('bld_d', (.62, .62, .62), 'step')

# ---------- 山（底面 y=0、半径1・高さ1。ノイズで起伏、高い所は雪）
def mountain(name, snow):
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=False, segments=14, radius1=1, radius2=0, depth=1)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=3, use_grid_fill=True)
    for v in bm.verts:
        v.co.z += .5
        h = v.co.z
        if 0.02 < h < .98:
            n = random.uniform(-.13, .13) * (1 - h)
            r = Vector((v.co.x, v.co.y, 0))
            if r.length > 1e-4: v.co += r.normalized() * n
            v.co.z += random.uniform(-.04, .04)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
    rock, grass, white = mat('m_rock', (.42, .36, .3), 0, .95), mat('m_grass', (.25, .45, .2), 0, .95), mat('m_snow', (.95, .97, 1), 0, .6)
    for m in (grass, rock, white): me.materials.append(m)
    for p in me.polygons:
        z = p.center.z
        p.material_index = 2 if (snow and z > .68) else (0 if z < .25 else 1)
    return o
mountain('mountain', True)
mountain('rock', False)

# ---------- 橋（長さ80・幅6・厚み2 の単位で、中心原点。トラス付き）
def bridge():
    ms = mat('steel', (.75, .2, .15), .6, .4); md = mat('deck', (.25, .25, .27), 0, .8)
    parts = []
    bpy.ops.mesh.primitive_cube_add(size=1); d = bpy.context.active_object; d.scale = (80, 6, 1); d.data.materials.append(md); parts.append(d)
    for s in (1, -1):
        bpy.ops.mesh.primitive_cube_add(size=1, location=(0, s*2.9, .9)); r = bpy.context.active_object; r.scale = (80, .25, .25); r.data.materials.append(ms); parts.append(r)
        for i in range(17):
            x = -40 + i * 5
            bpy.ops.mesh.primitive_cube_add(size=1, location=(x + 1.25, s*2.9, .5)); t = bpy.context.active_object
            t.scale = (.2, .2, 3.4); t.rotation_euler = (0, math.radians(45 if i % 2 else -45), 0); t.data.materials.append(ms); parts.append(t)
    o = join(parts, 'bridge')
    return o
bridge()

# ---------- 攻撃ヘリ（機首 +Y）。メインローターは別オブジェクトで回す
def heli():
    mb = mat('heli_body', (.3, .36, .22), .2, .6); mg = mat('canopy', (.25, .55, .8)); md = mat('nozzle', (.12, .12, .14))
    body = obj_from(loft([(2.6, .05, .05, -.1), (2.2, .5, .55, -.05), (1.0, .75, .85, 0), (-.6, .7, .8, .05),
                          (-1.4, .35, .4, .2), (-5.2, .12, .14, .35)]), 'hb', mb)
    shade_smooth(body)
    can = obj_from(loft([(2.3, .05, .05, .1), (1.9, .45, .45, .2), (.9, .55, .55, .35), (.3, .05, .05, .55)], 12), 'hc', mg)
    shade_smooth(can, 80)
    parts = [body, can]
    for s in (1, -1):  # スキッド
        bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=.08, depth=3.4, location=(s*.9, .1, -1.1), rotation=(math.pi/2, 0, 0))
        k = bpy.context.active_object; k.data.materials.append(md); parts.append(k)
        for y in (.9, -.7):
            bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=.05, depth=.7, location=(s*.75, y, -.8), rotation=(0, s*.4, 0))
            k = bpy.context.active_object; k.data.materials.append(md); parts.append(k)
        # スタブウイングとロケットポッド
        bpy.ops.mesh.primitive_cube_add(size=1, location=(s*1.2, -.1, -.1)); w = bpy.context.active_object; w.scale = (1.2, .5, .08); w.data.materials.append(mb); parts.append(w)
        bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=.2, depth=1.1, location=(s*1.6, -.1, -.35), rotation=(math.pi/2, 0, 0))
        k = bpy.context.active_object; k.data.materials.append(md); parts.append(k)
    v = wing(1.0, .7, .4, .5, .08, -4.6, .35, 0, mirror=False)[0]; v.rotation_euler = (0, math.radians(-90), 0); v.data.materials.append(mb); parts.append(v)
    bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=.12, depth=.5, location=(0, 0, 1.05)); k = bpy.context.active_object; k.data.materials.append(md); parts.append(k)
    bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=.55, depth=.06, location=(.2, -5.1, .6), rotation=(0, math.pi/2, 0))
    t = bpy.context.active_object; t.data.materials.append(md); parts.append(t)
    join(parts, 'heli')
    bl = []
    for a in range(4):
        bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 0)); b = bpy.context.active_object
        b.scale = (8, .35, .05); b.location = (4*math.cos(a*math.pi/2), 4*math.sin(a*math.pi/2), 0); b.rotation_euler = (0, 0, a*math.pi/2)
        b.data.materials.append(md); bl.append(b)
    join(bl, 'heli_rotor')
heli()

# ---------- 大型爆撃機（全翼機に近い形。機首 +Y）
def bomber():
    mb = mat('bomber_body', (.28, .3, .34), .4, .5); ma = mat('bomber_accent', (.6, .1, .1), .2, .5)
    mn = mat('nozzle', (.12, .12, .14)); mf = mat('flame', (1, .5, .1))
    fus = obj_from(loft([(7, .05, .05, 0), (6, .9, .8, 0), (3, 1.5, 1.3, .1), (-3, 1.5, 1.2, .15), (-7, .9, .7, .4), (-8.5, .3, .3, .5)]), 'bf', mb)
    shade_smooth(fus)
    parts = [fus]
    for o in wing(13, 7, 2, 7, .5, 3, 0, .02): o.data.materials.append(mb); parts.append(o)
    for o in wing(4, 2.5, 1, 2, .2, -6.2, .4, .05): o.data.materials.append(ma); parts.append(o)
    v = wing(3.5, 2.5, 1.2, 2, .2, -5.5, .5, 0, mirror=False)[0]; v.rotation_euler = (0, math.radians(-90), 0); v.data.materials.append(ma); parts.append(v)
    for x in (-8, -4.5, 4.5, 8):  # 主翼下のエンジン4基
        y = 1.0 - abs(x) * .55
        bpy.ops.mesh.primitive_cylinder_add(vertices=14, radius=.55, depth=2.6, location=(x, y, -.7), rotation=(math.pi/2, 0, 0))
        e = bpy.context.active_object; e.data.materials.append(mn); parts.append(e)
        bpy.ops.mesh.primitive_cone_add(vertices=10, radius1=.4, depth=1.4, location=(x, y-2, -.7), rotation=(-math.pi/2, 0, 0))
        f = bpy.context.active_object; f.data.materials.append(mf); parts.append(f)
    join(parts, 'bomber')
bomber()

# ---------- 地上の街：家2種と木（底面 y=0、幅1前後）
def house(name, wall, roofc):
    mw = mat(name+'_wall', wall, 0, .8); mr = mat(name+'_roof', roofc, 0, .7)
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, .35)); b = bpy.context.active_object; b.scale = (1, 1.2, .7); b.data.materials.append(mw)
    bm = bmesh.new()
    pts = [(-.6, -.7, .7), (.6, -.7, .7), (.6, .7, .7), (-.6, .7, .7), (0, -.7, 1.15), (0, .7, 1.15)]
    v = [bm.verts.new(p) for p in pts]
    for f in ((v[0], v[1], v[4]), (v[3], v[5], v[2]), (v[1], v[2], v[5], v[4]), (v[0], v[4], v[5], v[3]), (v[0], v[3], v[2], v[1])): bm.faces.new(f)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    r = obj_from(bm, 'r', mr)
    join([b, r], name)
house('house_a', (.95, .92, .85), (.7, .2, .15))
house('house_b', (.85, .88, .95), (.2, .3, .55))
def tree():
    bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=.08, depth=.5, location=(0, 0, .25)); t = bpy.context.active_object; t.data.materials.append(mat('trunk', (.4, .25, .12)))
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=.45, location=(0, 0, .8)); l = bpy.context.active_object; l.data.materials.append(mat('leaf', (.18, .45, .15), 0, .9))
    join([t, l], 'tree')
tree()

bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_apply=True, export_yup=True)
print('exported', out)
