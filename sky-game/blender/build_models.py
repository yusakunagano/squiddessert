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
jet('ally', (.72, .76, .7), (.15, .55, .25), (.25, .55, .8))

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

# ---------- 山のバリエーション（底面 y=0、半径1・高さ1）
def dome(name, mats_z, flat_top=0.0, noise=.08, seg=18, rings=8):
    """丸い丘／台地。flat_top>0 で上が平らなテーブル状"""
    bm = bmesh.new(); verts = []
    for j in range(rings + 1):
        t = j / rings
        if flat_top:  # 台地：急な崖→平らな頂上
            z = min(1, t * 1.6) if t < .62 else 1
            r = 1 - .45 * min(1, t / .62) if t < .62 else (1 - .45) * (1 - (t - .62) / .38)
        else:
            a = t * math.pi / 2; z = math.sin(a); r = math.cos(a)
        ring = []
        for i in range(seg):
            th = 2 * math.pi * i / seg; k = 1 + random.uniform(-noise, noise) * (1 if 0 < j < rings else 0)
            ring.append(bm.verts.new((r * k * math.cos(th), r * k * math.sin(th), z + (random.uniform(-.03, .03) if 0 < j < rings else 0))))
        verts.append(ring)
    for a, b in zip(verts, verts[1:]):
        for i in range(seg): bm.faces.new((a[i], a[(i+1)%seg], b[(i+1)%seg], b[i]))
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.001)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
    ms = [mat(n, c, 0, .95) for n, c in mats_z]
    for m in ms: me.materials.append(m)
    for pl in me.polygons:
        z = pl.center.z; pl.material_index = min(len(ms) - 1, int(z * len(ms) * .999)) if not flat_top else (len(ms)-1 if z > .97 else int(z * (len(ms)-1) * .999) % (len(ms)-1))
    shade_smooth(o, 50)
    return o
dome('hill', [('m_grass', (.25, .45, .2)), ('m_grass2', (.32, .52, .22)), ('m_rock', (.42, .36, .3))])
dome('mesa', [('mesa1', (.62, .32, .2)), ('mesa2', (.75, .45, .28)), ('mesa3', (.55, .28, .18)), ('mesa_top', (.45, .5, .25))], flat_top=1, noise=.05)
dome('island', [('sand', (.88, .8, .55)), ('m_grass', (.25, .45, .2)), ('m_grass2', (.32, .52, .22))], noise=.12)
def rounded_peak():
    o = mountain('mountain_r', True)
    for v in o.data.vertices:  # 頂上を丸め、すそ野を広げる
        z = v.co.z; k = 1 + .35 * (z ** .5) * (1 - z)
        v.co.x *= k; v.co.y *= k
        if z > .8: v.co.z = .8 + (z - .8) * .5
    shade_smooth(o, 35)
    return o
rounded_peak()

# ---------- 雲（もこもこ。半径1程度）
def cloud():
    parts = []
    m = mat('cloud', (1, 1, 1), 0, 1)
    for k in range(9):
        r = random.uniform(.45, .75)
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=r, location=(random.uniform(-1, 1), random.uniform(-.6, .6), random.uniform(-.1, .35)))
        c = bpy.context.active_object; c.scale.z = .7; c.data.materials.append(m); parts.append(c)
    o = join(parts, 'cloud'); shade_smooth(o, 90)
cloud()

# ---------- 船（長さ1＝ 全長10程度で使う。船首 +Y）
def ship():
    mh = mat('hull', (.15, .2, .3), .2, .6); mr = mat('hull_red', (.6, .12, .1), .1, .7); mw = mat('deckhouse', (.92, .92, .9), 0, .6)
    hull = obj_from(loft([(5, .1, .3, .3), (4, .9, .6, 0), (-4, 1, .6, 0), (-5, .8, .5, .1)], 12), 'h', mh)
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, -.35)); k = bpy.context.active_object; k.scale = (1.9, 9, .3); k.data.materials.append(mr)
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, -3, 1)); d = bpy.context.active_object; d.scale = (1.4, 1.6, 1.2); d.data.materials.append(mw)
    bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=.25, depth=1, location=(0, -3.2, 2)); f = bpy.context.active_object; f.data.materials.append(mr)
    parts = [hull, k, d, f]
    for y in (2.5, 1, -.5):
        bpy.ops.mesh.primitive_cube_add(size=1, location=(0, y, .75)); c = bpy.context.active_object; c.scale = (1.4, 1.3, .9)
        c.data.materials.append(mat('container%d' % int(y*2), random.choice([(.8, .4, .1), (.2, .5, .3), (.7, .7, .1), (.3, .4, .7)]), 0, .7)); parts.append(c)
    join(parts, 'ship')
ship()

# ---------- 追尾ミサイル（機首 +Y、長さ2）
def hmissile():
    mb = mat('missile', (.85, .85, .85), .3, .4); mr = mat('hull_red', (.6, .12, .1))
    b = obj_from(loft([(1, .02, .02, 0), (.75, .12, .12, 0), (-.9, .12, .12, 0), (-1, .1, .1, 0)], 10), 'mb', mb); shade_smooth(b)
    parts = [b]
    for a in range(4):
        bpy.ops.mesh.primitive_cube_add(size=1, location=(0, -.8, 0)); f = bpy.context.active_object; f.scale = (.5, .3, .03)
        f.rotation_euler = (0, a * math.pi / 2, 0); f.data.materials.append(mr); parts.append(f)
    bpy.ops.mesh.primitive_cone_add(vertices=8, radius1=.1, depth=.6, location=(0, -1.3, 0), rotation=(-math.pi/2, 0, 0))
    fl = bpy.context.active_object; fl.data.materials.append(mat('flame', (1, .5, .1))); parts.append(fl)
    join(parts, 'hmissile')
hmissile()

# ---------- ボス：空中要塞（全長 約40・翼幅 約44。ゲーム内で5倍）
def boss():
    mb = mat('boss_body', (.22, .23, .27), .6, .45); ma = mat('boss_accent', (.55, .08, .08), .3, .5)
    mn = mat('nozzle', (.12, .12, .14)); mf = mat('flame', (1, .5, .1)); mc = mat('boss_core', (1, .15, .1), emit=(1, .1, .05))
    hull = obj_from(loft([(20, .2, .2, 0), (17, 2.5, 2, 0), (10, 5, 3.5, .2), (-6, 5.5, 3.8, .3), (-15, 4.5, 3, .4), (-19, 3, 2, .5)], 20), 'bh', mb)
    shade_smooth(hull, 35)
    parts = [hull]
    for o in wing(22, 16, 5, 14, 1.2, 6, -.5, .04): o.data.materials.append(mb); parts.append(o)
    for o in wing(8, 6, 2.5, 4, .5, -12, 1.5, .1): o.data.materials.append(ma); parts.append(o)
    for s in (1, -1):
        v = wing(7, 6, 3, 4, .5, -11, 2.5, 0, mirror=False)[0]; v.rotation_euler = (0, math.radians(-90 + s*15), 0); v.location = (s*3, 0, 0)
        v.data.materials.append(ma); parts.append(v)
    for x in (-18, -13, -8, 8, 13, 18):  # エンジン6基
        y = 6 - abs(x) * .62 - 8
        bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=1.3, depth=6, location=(x, y, -1.6), rotation=(math.pi/2, 0, 0))
        e = bpy.context.active_object; e.data.materials.append(mn); parts.append(e)
        bpy.ops.mesh.primitive_cone_add(vertices=12, radius1=1, depth=4, location=(x, y-5, -1.6), rotation=(-math.pi/2, 0, 0))
        f = bpy.context.active_object; f.data.materials.append(mf); parts.append(f)
    # 砲塔（上下）
    for (x, y, z) in [(0, 12, 3.2), (0, 2, 3.8), (0, -8, 3.6), (3.5, 6, -3.2), (-3.5, 6, -3.2), (10, -1, .9), (-10, -1, .9)]:
        bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=1.1, location=(x, y, z)); t = bpy.context.active_object
        t.scale.z = .6; t.data.materials.append(ma); parts.append(t)
        for dx in (-.35, .35):
            bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=.15, depth=2.4, location=(x+dx, y+1.4, z), rotation=(math.pi/2, 0, 0))
            c = bpy.context.active_object; c.data.materials.append(mn); parts.append(c)
    # 艦橋
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, -3, 5.2)); t = bpy.context.active_object; t.scale = (2.5, 5, 2.2); t.data.materials.append(mb); parts.append(t)
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, -1, 5.6)); t = bpy.context.active_object; t.scale = (2.6, 1, .5); t.data.materials.append(mat('canopy', (.25, .55, .8))); parts.append(t)
    # 弱点のコア（腹）
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=2.2, location=(0, 0, -3.6)); c = bpy.context.active_object; c.data.materials.append(mc); parts.append(c)
    join(parts, 'boss')
boss()

# ---------- ボス2：巨大ガンシップ（タンデムローター。機首 +Y。ゲーム内で6倍）
def boss2():
    mb = mat('b2_body', (.32, .36, .24), .3, .55); ma = mat('b2_accent', (.85, .6, .1), .2, .5)
    mn = mat('nozzle', (.12, .12, .14)); mc = mat('boss_core', (1, .15, .1))
    hull = obj_from(loft([(16, .3, .3, -.5), (14, 3, 2.8, -.3), (9, 4, 4, 0), (-9, 4, 4, .2), (-14, 3, 3.2, 1), (-16, 1.5, 1.8, 1.5)], 20), 'b2h', mb)
    shade_smooth(hull, 35)
    can = obj_from(loft([(15.2, .3, .3, .3), (13.5, 2.6, 2, 1), (11, 2.7, 2, 1.6), (9.5, .3, .3, 2.4)], 14), 'b2c', mat('canopy', (.25, .55, .8)))
    parts = [hull, can]
    for y in (11, -12):  # ローター塔
        bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=1.6, depth=3, location=(0, y, 4.8)); t = bpy.context.active_object; t.data.materials.append(mb); parts.append(t)
    for s in (1, -1):
        bpy.ops.mesh.primitive_cube_add(size=1, location=(s*6, 0, -1)); w = bpy.context.active_object; w.scale = (8, 4, .5); w.data.materials.append(mb); parts.append(w)
        for x in (5, 9):  # ガトリング・ロケットポッド
            bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=.9, depth=6, location=(s*x, 1, -2), rotation=(math.pi/2, 0, 0))
            k = bpy.context.active_object; k.data.materials.append(ma); parts.append(k)
        bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=1.2, depth=5, location=(s*4.2, -12, -2.5), rotation=(math.pi/2, 0, 0))
        k = bpy.context.active_object; k.data.materials.append(mn); parts.append(k)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=1.6, location=(0, 13, -3.2)); t = bpy.context.active_object; t.data.materials.append(ma); parts.append(t)
    for dx in (-.5, .5):
        bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=.25, depth=4, location=(dx, 15, -3.2), rotation=(math.pi/2, 0, 0)); c = bpy.context.active_object; c.data.materials.append(mn); parts.append(c)
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=2, location=(0, -2, -4.2)); c = bpy.context.active_object; c.data.materials.append(mc); parts.append(c)
    join(parts, 'boss2')
    bl = []
    for a in range(3):
        bpy.ops.mesh.primitive_cube_add(size=1); b = bpy.context.active_object; b.scale = (12, .9, .15)
        b.location = (6*math.cos(a*2*math.pi/3), 6*math.sin(a*2*math.pi/3), 0); b.rotation_euler = (0, 0, a*2*math.pi/3); b.data.materials.append(mn); bl.append(b)
    join(bl, 'boss2_rotor')
boss2()

# ---------- ボス3：漆黒の母艦（全翼。機首 +Y。ゲーム内で6倍）
def boss3():
    mb = mat('b3_body', (.08, .08, .11), .7, .3); ma = mat('b3_line', (.2, .9, 1), emit=(.2, .9, 1)); mc = mat('b3_core', (.8, .2, 1), emit=(.8, .2, 1))
    bm = bmesh.new(); outline = [(0, 18), (9, 8), (26, -6), (22, -10), (10, -6), (6, -12), (0, -9), (-6, -12), (-10, -6), (-22, -10), (-26, -6), (-9, 8)]
    top = [bm.verts.new((x, y, 1.2 * (1 - min(1, (abs(x) / 26) ** .7)) + .3)) for x, y in outline]
    bot = [bm.verts.new((x, y, -1.0 * (1 - min(1, (abs(x) / 26) ** .7)) - .3)) for x, y in outline]
    bm.faces.new(top); bm.faces.new(bot[::-1]); n = len(outline)
    for i in range(n):
        j = (i+1) % n; bm.faces.new((top[j], top[i], bot[i], bot[j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    wingobj = obj_from(bm, 'b3w', mb)
    parts = [wingobj]
    hump = obj_from(loft([(14, .3, .3, .5), (8, 4.5, 2.6, 1), (-4, 5, 2.8, 1), (-9, 3, 1.8, .8), (-11, .5, .5, .6)], 20), 'b3h', mb); shade_smooth(hump, 30); parts.append(hump)
    for s in (1, -1):  # 光るライン
        bpy.ops.mesh.primitive_cube_add(size=1, location=(s*13, 1, .95)); l = bpy.context.active_object; l.scale = (18, .35, .1); l.rotation_euler = (0, 0, s*math.radians(-38)); l.data.materials.append(ma); parts.append(l)
        for x in (6, 14):
            bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=1.2, location=(s*x, -2, -1.1)); t = bpy.context.active_object; t.scale.z = .6; t.data.materials.append(mat('b3_turret', (.25, .05, .3), .5, .4)); parts.append(t)
        bpy.ops.mesh.primitive_cylinder_add(vertices=14, radius=1.5, depth=1, location=(s*7, -10.5, 0), rotation=(math.pi/2, 0, 0)); e = bpy.context.active_object; e.data.materials.append(ma); parts.append(e)
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=2.4, location=(0, 0, -2.2)); c = bpy.context.active_object; c.data.materials.append(mc); parts.append(c)
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=1.5, location=(0, 6, 3)); c = bpy.context.active_object; c.data.materials.append(mc); parts.append(c)
    join(parts, 'boss3')
boss3()

# ---------- ミサイル補給アイテム（光る輪の中にミサイル）
def pickup():
    bpy.ops.mesh.primitive_torus_add(major_radius=1.2, minor_radius=.15, major_segments=24, minor_segments=8, rotation=(math.pi/2, 0, 0))
    t = bpy.context.active_object; t.data.materials.append(mat('pickup_ring', (.2, 1, .4), emit=(.2, 1, .4)))
    bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=.22, depth=1.6, rotation=(0, 0, 0)); b = bpy.context.active_object; b.data.materials.append(mat('missile', (.85, .85, .85)))
    bpy.ops.mesh.primitive_cone_add(vertices=10, radius1=.22, depth=.5, location=(0, 0, 1.05)); c = bpy.context.active_object; c.data.materials.append(mat('hull_red', (.6, .12, .1)))
    join([t, b, c], 'pickup')
pickup()

# ================= 世界の名所（底面 y=0。Blender上の寸法×ゲーム内の倍率で使う） =================
def box(loc, size, m, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot); o = bpy.context.active_object; o.scale = size; o.data.materials.append(m); return o
def taper(x0, y0, x1, y1, z0, z1, w0, w1, m):
    """(x0,y0,z0)から(x1,y1,z1)へ伸びる、太さ w0→w1 の角柱"""
    bm = bmesh.new()
    a = [bm.verts.new((x0+dx*w0, y0+dy*w0, z0)) for dx, dy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    b = [bm.verts.new((x1+dx*w1, y1+dy*w1, z1)) for dx, dy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    bm.faces.new(a[::-1]); bm.faces.new(b)
    for i in range(4): j = (i+1) % 4; bm.faces.new((a[i], a[j], b[j], b[i]))
    return obj_from(bm, 't', m)

# ---------- 電波塔（赤白の鉄塔。高さ10）
def radio_tower():
    red, white = mat('tower_red', (.9, .28, .1), .2, .5), mat('tower_white', (.95, .95, .95), .1, .5)
    parts = []
    def W(z): return 1.6 * (1 - z / 10) ** 1.6 + .12   # 高さzでの半幅
    bands = [0, 1.2, 2.4, 3.6, 4.6, 5.6, 6.4, 7.2, 7.9, 8.6]
    for k, (z0, z1) in enumerate(zip(bands, bands[1:])):
        m = red if k % 2 == 0 else white
        for sx in (1, -1):
            for sy in (1, -1):  # 4本の脚
                parts.append(taper(sx*W(z0), sy*W(z0), sx*W(z1), sy*W(z1), z0, z1, .09, .07, m))
        for (ax, ay) in ((1, 0), (0, 1)):  # X字のブレース
            for s in (1, -1):
                w0, w1 = W(z0), W(z1)
                if ax: parts.append(taper(-w0, s*w0, w1, s*w1, z0, z1, .03, .03, m)); parts.append(taper(w0, s*w0, -w1, s*w1, z0, z1, .03, .03, m))
                else: parts.append(taper(s*w0, -w0, s*w1, w1, z0, z1, .03, .03, m)); parts.append(taper(s*w0, w0, s*w1, -w1, z0, z1, .03, .03, m))
    parts.append(box((0, 0, 3.3), (1.9, 1.9, .45), mat('deck', (.25, .25, .27))))       # 大展望台
    parts.append(box((0, 0, 3.3), (1.95, 1.95, .2), mat('canopy', (.25, .55, .8))))
    parts.append(box((0, 0, 6.6), (.9, .9, .3), mat('canopy', (.25, .55, .8))))           # 特別展望台
    bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=.06, depth=1.6, location=(0, 0, 9.4)); a = bpy.context.active_object; a.data.materials.append(white); parts.append(a)
    join(parts, 'radio_tower')
radio_tower()

# ---------- ピラミッド（底辺2×2・高さ1.3、石段つき）
def pyramid():
    m = mat('pyr_stone', (.86, .72, .48), 0, .95); parts = []
    steps = 14
    for i in range(steps):
        w = 2 * (1 - i / steps); parts.append(box((0, 0, 1.3 * (i + .5) / steps), (w, w, 1.3 / steps * 1.02), m))
    parts.append(taper(0, 0, 0, 0, 1.3 * (steps - 1) / steps, 1.3, 2 / steps, .01, mat('pyr_cap', (.95, .82, .4), .6, .3)))
    join(parts, 'pyramid')
pyramid()

# ---------- 凱旋門（幅4.5・奥行2.2・高さ5。中央アーチは幅1.5・高さ3、くぐれる）
def triumph_arch():
    m = mat('arch_stone', (.88, .84, .74), 0, .85); d = mat('arch_dark', (.7, .66, .58), 0, .9); parts = []
    for s in (1, -1):
        parts.append(box((s*1.5, 0, 1.6), (1.5, 2.2, 3.2), m))                  # 柱（両脚）
        parts.append(box((s*1.5, 0, .9), (1.52, 2.22, .1), d))                  # 帯の装飾
        parts.append(box((s*1.5, 1.12, 1.9), (.9, .05, 1.2), d))                 # レリーフ
        parts.append(box((s*1.5, -1.12, 1.9), (.9, .05, 1.2), d))
    parts.append(box((0, 0, 4.1), (4.5, 2.2, 1.8), m))                          # 上部
    parts.append(box((0, 0, 3.75), (4.6, 2.3, .15), d)); parts.append(box((0, 0, 4.95), (4.7, 2.35, .12), d))
    bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=.75, depth=2.2, location=(0, 0, 3.2), rotation=(math.pi/2, 0, 0))
    a = bpy.context.active_object; a.scale = (1, 1, 1); a.data.materials.append(m)
    # アーチの丸み：半円の上側だけを残す
    bm = bmesh.new(); bm.from_mesh(a.data)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.y < -.05], context='VERTS'); bm.to_mesh(a.data); bm.free()
    join(parts, 'triumph_arch')
triumph_arch()

# ---------- 議事堂（白いドームの建物。幅12・奥行3・ドーム頂上 高さ5.6）
def capitol():
    w = mat('marble', (.96, .95, .92), 0, .6); g = mat('marble_shade', (.82, .81, .78), 0, .7); parts = []
    parts.append(box((0, 0, .6), (12, 3, 1.2), w)); parts.append(box((0, 0, 1.25), (12.2, 3.2, .1), g))
    for x in [i * .5 - 1.75 for i in range(8)]:  # 正面の列柱
        bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=.1, depth=1.2, location=(x, 1.7, .6)); c = bpy.context.active_object; c.data.materials.append(w); parts.append(c)
    parts.append(box((0, 1.7, 1.4), (4.2, .5, .3), w))
    bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=1.4, depth=1.4, location=(0, 0, 2)); c = bpy.context.active_object; c.data.materials.append(g); parts.append(c)
    for k in range(16):
        a = k * math.pi * 2 / 16
        bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=.06, depth=1.3, location=(1.5*math.cos(a), 1.5*math.sin(a), 2)); c = bpy.context.active_object; c.data.materials.append(w); parts.append(c)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=12, radius=1.35, location=(0, 0, 2.7)); d = bpy.context.active_object
    bm = bmesh.new(); bm.from_mesh(d.data); bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < -.05], context='VERTS'); bm.to_mesh(d.data); bm.free()
    d.scale.z = 1.4; d.data.materials.append(w); parts.append(d)
    bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=.22, depth=.6, location=(0, 0, 4.9)); c = bpy.context.active_object; c.data.materials.append(w); parts.append(c)
    bpy.ops.mesh.primitive_cone_add(vertices=10, radius1=.25, depth=.5, location=(0, 0, 5.4)); c = bpy.context.active_object; c.data.materials.append(g); parts.append(c)
    for o in parts: shade_smooth(o, 40)
    join(parts, 'capitol')
capitol()

# ---------- 記念塔（白いオベリスク。高さ10）
def obelisk():
    w = mat('marble', (.96, .95, .92)); parts = [taper(0, 0, 0, 0, 0, 9.2, .55, .38, w), taper(0, 0, 0, 0, 9.2, 10, .38, .01, w)]
    join(parts, 'obelisk')
obelisk()

# ================= 宇宙 =================
def asteroid():
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=3, radius=1)
    for v in bm.verts:
        n = v.co.normalized(); k = 1 + .25 * math.sin(n.x*3.1 + 1) * math.cos(n.y*2.7) + random.uniform(-.08, .08)
        v.co = n * k
    o = obj_from(bm, 'asteroid', mat('asteroid', (.42, .38, .34), 0, .95)); o.scale = (1, .8, .9)
    bpy.context.view_layer.objects.active = o; o.select_set(True); bpy.ops.object.transform_apply(scale=True)
asteroid()
def station():
    hull, panel, glow = mat('st_hull', (.85, .86, .9), .6, .35), mat('st_panel', (.1, .15, .45), .8, .2), mat('b3_line', (.2, .9, 1))
    bpy.ops.mesh.primitive_torus_add(major_radius=6, minor_radius=.7, major_segments=40, minor_segments=10); r = bpy.context.active_object; r.data.materials.append(hull)
    parts = [r]
    bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=1.2, depth=8, rotation=(0, 0, 0)); h = bpy.context.active_object; h.data.materials.append(hull); parts.append(h)
    for k in range(4):
        a = k * math.pi / 2
        bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=.2, depth=5.4, location=(3*math.cos(a), 3*math.sin(a), 0), rotation=(math.pi/2, 0, a + math.pi/2)); s = bpy.context.active_object; s.data.materials.append(hull); parts.append(s)
    for z in (4.6, -4.6):
        parts.append(box((0, 0, z), (11, .15, 2.4), panel)); parts.append(box((0, 0, z), (1.2, .4, .4), hull))
    bpy.ops.mesh.primitive_torus_add(major_radius=6, minor_radius=.15, major_segments=40, minor_segments=6, location=(0, 0, .72)); g = bpy.context.active_object; g.data.materials.append(glow); parts.append(g)
    join(parts, 'station')
station()

# ---------- 月面：灰色の丘・クレーター・着陸船
dome('moon_hill', [('moon1', (.42, .42, .44)), ('moon2', (.5, .5, .52)), ('moon3', (.58, .58, .6))], noise=.1)
def crater():
    bm = bmesh.new(); seg = 28; prof = [(0, -.12), (.6, -.1), (.85, .05), (1, .14), (1.15, .06), (1.4, 0)]  # 半径1の窪み＋縁
    rings = [[bm.verts.new((r*math.cos(2*math.pi*i/seg), r*math.sin(2*math.pi*i/seg), z + (random.uniform(-.02, .02) if 0 < r < 1.4 else 0))) for i in range(seg)] for r, z in prof]
    for a, b in zip(rings, rings[1:]):
        for i in range(seg): bm.faces.new((a[i], a[(i+1)%seg], b[(i+1)%seg], b[i]))
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.001)
    o = obj_from(bm, 'crater'); o.data.materials.append(mat('moon_dark', (.3, .3, .32), 0, 1)); o.data.materials.append(mat('moon3', (.58, .58, .6)))
    for pl in o.data.polygons: pl.material_index = 0 if pl.center.z < 0 else 1
    shade_smooth(o, 60)
crater()
def lander():
    gold, silver = mat('foil', (.85, .65, .2), .9, .35), mat('st_hull', (.85, .86, .9), .6, .35); parts = []
    bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=1.2, depth=1, location=(0, 0, 1.4)); b = bpy.context.active_object; b.data.materials.append(gold); parts.append(b)
    parts.append(box((0, 0, 2.4), (1.6, 1.4, 1), silver))
    for k in range(4):
        a = k * math.pi / 2 + math.pi / 4
        parts.append(taper(math.cos(a), math.sin(a), 2*math.cos(a), 2*math.sin(a), 1.2, 0.05, .06, .05, silver))
        bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=.3, depth=.08, location=(2*math.cos(a), 2*math.sin(a), .04)); f = bpy.context.active_object; f.data.materials.append(silver); parts.append(f)
    bpy.ops.mesh.primitive_cone_add(vertices=10, radius1=.15, depth=.6, location=(.6, .3, 3.2)); c = bpy.context.active_object; c.data.materials.append(silver); parts.append(c)
    join(parts, 'lander')
lander()

# ---------- スフィンクス（横たわる獅子と人の頭。長さ約7・高さ約3.2、顔は +Y）
def sphinx():
    m = mat('sphinx_stone', (.82, .68, .45), 0, .95); d = mat('sphinx_shade', (.7, .56, .36), 0, .95); parts = []
    parts.append(box((0, -.5, .2), (3.2, 7.6, .4), d))                                   # 岩盤の台座
    body = obj_from(loft([(-3.6, .3, .3, 1.0), (-3, 1.1, .7, 1.0), (-1, 1.3, .9, 1.1), (.8, 1.25, 1.0, 1.25), (1.6, .9, .9, 1.4)], 14), 'body', m)
    shade_smooth(body, 50); parts.append(body)
    for s in (1, -1):  # 前足
        parts.append(box((s*.7, 2.6, .55), (.55, 2.6, .5), m)); parts.append(box((s*.7, -2.6, .55), (.6, 1.4, .55), m))
    parts.append(box((0, 1.75, 2.5), (1.05, .9, 1.3), m))                                 # 頭
    parts.append(taper(0, 1.55, 0, 1.55, 1.8, 3.25, .95, .55, d))                         # 頭巾（ネメス）
    for s in (1, -1): parts.append(box((s*.62, 1.75, 2.05), (.25, .6, 1.1), d))
    parts.append(box((0, 2.22, 2.15), (.25, .1, .35), d))                                 # 鼻・ひげ
    join(parts, 'sphinx')
sphinx()

# ---------- 砂丘（なだらかな砂の丘）
dome('dune', [('dune1', (.86, .7, .45)), ('dune2', (.9, .76, .5)), ('dune3', (.94, .82, .58))], noise=.06)

# ---------- 富士山（裾野の広いなだらかな円錐、雪の冠。半径1・高さ1）
def fuji():
    bm = bmesh.new(); seg = 40; rings = 16; verts = []
    for j in range(rings + 1):
        t = j / rings; z = t
        r = (1 - t) ** 1.9 * .93 + .07 * (1 - t)   # 凹んだ稜線
        if j == rings: r = .06; z = .985          # 火口の縁
        ring = [bm.verts.new(((r * (1 + random.uniform(-.015, .015))) * math.cos(2*math.pi*i/seg), (r * (1 + random.uniform(-.015, .015))) * math.sin(2*math.pi*i/seg), z)) for i in range(seg)]
        verts.append(ring)
    for a, b in zip(verts, verts[1:]):
        for i in range(seg): bm.faces.new((a[i], a[(i+1)%seg], b[(i+1)%seg], b[i]))
    cr = [bm.verts.new((.045*math.cos(2*math.pi*i/seg), .045*math.sin(2*math.pi*i/seg), .95)) for i in range(seg)]
    for i in range(seg): bm.faces.new((verts[-1][i], verts[-1][(i+1)%seg], cr[(i+1)%seg], cr[i]))
    bm.faces.new(cr[::-1])
    o = obj_from(bm, 'fuji')
    for n, c in (('fuji_base', (.22, .34, .2)), ('fuji_rock', (.42, .37, .33)), ('m_snow', (.95, .97, 1))): o.data.materials.append(mat(n, c, 0, .9))
    for pl in o.data.polygons:
        z = pl.center.z + random.uniform(-.04, .04) * (1 if .5 < pl.center.z < .7 else 0)
        pl.material_index = 2 if z > .58 + .05 * math.sin(math.atan2(pl.center.y, pl.center.x) * 7) else (1 if z > .2 else 0)
    shade_smooth(o, 30)
fuji()

# ---------- 万里の長城（長さ1区間の壁と見張り台）
def great_wall():
    st, dk = mat('wall_stone', (.62, .58, .5), 0, .9), mat('wall_dark', (.48, .45, .4), 0, .95)
    parts = [box((0, 0, .5), (.7, 1.02, 1), st), box((0, 0, 1.0), (.62, 1.02, .04), dk)]
    for s in (1, -1):
        for k in range(4): parts.append(box((s*.32, -.375 + k*.25, 1.12), (.06, .13, .2), st))   # 凸凹の胸壁
    join(parts, 'wall_seg')
    parts = [box((0, 0, .8), (1.3, 1.3, 1.6), st), box((0, 0, 1.62), (1.4, 1.4, .06), dk)]
    for s in (1, -1):
        for k in range(3):
            parts.append(box((s*.66, -.45 + k*.45, 1.75), (.08, .22, .22), st)); parts.append(box((-.45 + k*.45, s*.66, 1.75), (.22, .08, .22), st))
        parts.append(box((s*.66, 0, 1.15), (.04, .3, .35), mat('wall_window', (.1, .08, .06))))
    join(parts, 'watchtower')
great_wall()

# ---------- UFO（小型。直径約4）
def ufo():
    hull, glow, dome_m = mat('ufo_hull', (.7, .72, .78), .85, .25), mat('ufo_glow', (.2, 1, .7), emit=(.2, 1, .7)), mat('ufo_dome', (.4, .9, 1), .2, .1)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=10, radius=2); d = bpy.context.active_object; d.scale.z = .28; d.data.materials.append(hull)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=8, radius=.85, location=(0, 0, .35)); t = bpy.context.active_object; t.scale.z = .75; t.data.materials.append(dome_m)
    bpy.ops.mesh.primitive_torus_add(major_radius=1.75, minor_radius=.1, major_segments=24, minor_segments=6); g = bpy.context.active_object; g.data.materials.append(glow)
    bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=.6, depth=.2, location=(0, 0, -.55)); b = bpy.context.active_object; b.data.materials.append(glow)
    o = join([d, t, g, b], 'ufo'); shade_smooth(o, 50)
ufo()

# ---------- ボス4：UFO母船（直径約44）
def ufo_mother():
    hull, dark, glow, core = mat('ufo_hull', (.7, .72, .78)), mat('ufom_dark', (.25, .27, .32), .8, .3), mat('ufo_glow', (.2, 1, .7)), mat('ufom_core', (1, .3, .9), emit=(1, .3, .9))
    parts = []
    bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=16, radius=22); d = bpy.context.active_object; d.scale.z = .2; d.data.materials.append(hull); parts.append(d)
    bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=16, depth=2.5, location=(0, 0, -3)); c = bpy.context.active_object; c.data.materials.append(dark); parts.append(c)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=12, radius=8, location=(0, 0, 3)); t = bpy.context.active_object; t.scale.z = .7; t.data.materials.append(mat('ufo_dome', (.4, .9, 1))); parts.append(t)
    for k in range(16):
        a = k * math.pi * 2 / 16
        bpy.ops.mesh.primitive_uv_sphere_add(segments=10, ring_count=6, radius=1.1, location=(19*math.cos(a), 19*math.sin(a), -.8)); l = bpy.context.active_object; l.data.materials.append(glow); parts.append(l)
    for k in range(4):  # 4方向の砲台
        a = k * math.pi / 2 + math.pi / 4
        bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=2.4, location=(11*math.cos(a), 11*math.sin(a), -4.3)); g = bpy.context.active_object; g.scale.z = .6; g.data.materials.append(dark); parts.append(g)
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=4, location=(0, 0, -4.5)); e = bpy.context.active_object; e.data.materials.append(core); parts.append(e)
    o = join(parts, 'ufo_mother'); shade_smooth(o, 45)
ufo_mother()

# ---------- ボス5：宇宙戦艦（全長約52。機首 +Y）
def dreadnought():
    hull, dark, glow, red = mat('dn_hull', (.55, .58, .64), .7, .35), mat('dn_dark', (.2, .22, .26), .8, .3), mat('b3_line', (.2, .9, 1)), mat('boss_core', (1, .15, .1))
    parts = []
    body = obj_from(loft([(26, .3, .3, 0), (20, 3, 1.6, 0), (8, 6, 3.2, 0), (-14, 6.5, 3.5, .3), (-22, 5.5, 3, .5), (-25, 4, 2.4, .5)], 8), 'dnb', hull); parts.append(body)
    for s in (1, -1):
        parts.append(box((s*8, -4, -.5), (4, 26, 3), dark))                                         # 側面の張り出し
        for y in (6, -2, -10):
            parts.append(box((s*8, y, 1.4), (2.4, 2.4, 1), hull))
            for dx in (-.5, .5): parts.append(box((s*8 + dx, y + 2.2, 1.6), (.3, 3.2, .3), dark))    # 砲身
        for y in (-25.5,):
            bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=2.2, depth=3, location=(s*5, y, 0), rotation=(math.pi/2, 0, 0)); e = bpy.context.active_object; e.data.materials.append(dark); parts.append(e)
            bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=1.7, depth=.4, location=(s*5, y - 1.6, 0), rotation=(math.pi/2, 0, 0)); g = bpy.context.active_object; g.data.materials.append(glow); parts.append(g)
    parts.append(box((0, -8, 5.5), (4, 7, 4), hull)); parts.append(box((0, -6.2, 7.6), (4.2, 1, .7), mat('canopy', (.25, .55, .8))))   # 艦橋
    parts.append(box((0, -9, 9), (.4, .4, 3), dark))
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=2.2, location=(0, 18, -1.2)); c = bpy.context.active_object; c.data.materials.append(red); parts.append(c)
    join(parts, 'dreadnought')
dreadnought()

# ---------- スペースシャトル（オービター。機首 +Y、全長約4）と打ち上げ時の姿（外部タンク＋ブースター）
def orbiter(name):
    w, blk = mat('shuttle_white', (.95, .95, .95), .1, .5), mat('shuttle_black', (.08, .08, .09), .2, .6)
    body = obj_from(loft([(2, .02, .02, -.05), (1.6, .3, .28, 0), (1, .42, .4, .05), (-1.6, .45, .42, .05), (-1.9, .4, .38, .05)], 12), 'ob', w); shade_smooth(body)
    parts = [body]
    for o in wing(1.25, 2.2, .35, 1.6, .1, .7, -.25): o.data.materials.append(w); parts.append(o)
    v = wing(1.0, .9, .35, .55, .08, -1.0, .3, mirror=False)[0]; v.rotation_euler = (0, math.radians(-90), 0); v.data.materials.append(w); parts.append(v)
    bpy.ops.mesh.primitive_cone_add(vertices=10, radius1=.06, depth=.4, location=(0, 1.85, -.04), rotation=(-math.pi/2, 0, 0)); n = bpy.context.active_object; n.data.materials.append(blk); parts.append(n)
    parts.append(box((0, 1.4, .3), (.5, .3, .08), blk))
    for x in (-.18, .18, 0):
        bpy.ops.mesh.primitive_cone_add(vertices=8, radius1=.15, radius2=.08, depth=.3, location=(x, -2.0, .15 if x == 0 else -.05), rotation=(math.pi/2, 0, 0)); e = bpy.context.active_object; e.data.materials.append(blk); parts.append(e)
    return join(parts, name)
orbiter('shuttle')
def shuttle_stack():
    o = orbiter('stk_orb'); o.location = (0, 0, .95); bpy.ops.object.transform_apply(location=True)
    tank = obj_from(loft([(2.6, .05, .05, 0), (1.9, .45, .45, 0), (1.4, .6, .6, 0), (-2.2, .6, .6, 0)], 16), 'et', mat('tank_orange', (.85, .45, .15), 0, .8)); shade_smooth(tank)
    parts = [o, tank]
    for s in (1, -1):
        b = obj_from(loft([(2.2, .05, .05, 0), (1.8, .22, .22, 0), (-2.1, .22, .22, 0), (-2.4, .3, .3, 0)], 12), 'srb', mat('shuttle_white', (.95, .95, .95))); b.location = (s*.85, 0, 0); shade_smooth(b); parts.append(b)
    j = join(parts, 'shuttle_stack')
shuttle_stack()

# ---------- 強化ミサイルと、その補給アイテム（金色）
def smissile():
    g, r = mat('smissile_gold', (1, .78, .2), .9, .25), mat('hull_red', (.6, .12, .1))
    b = obj_from(loft([(1.3, .02, .02, 0), (1, .17, .17, 0), (-1.1, .17, .17, 0), (-1.25, .14, .14, 0)], 12), 'smb', g); shade_smooth(b)
    parts = [b]
    for a in range(4):
        parts.append(box((0, -1, 0), (.7, .4, .04), r, rot=(0, a * math.pi / 2, 0)))
        parts.append(box((0, .5, 0), (.4, .25, .03), r, rot=(0, a * math.pi / 2 + math.pi/4, 0)))
    bpy.ops.mesh.primitive_cone_add(vertices=8, radius1=.14, depth=.9, location=(0, -1.7, 0), rotation=(-math.pi/2, 0, 0)); f = bpy.context.active_object; f.data.materials.append(mat('flame', (1, .5, .1))); parts.append(f)
    join(parts, 'smissile')
    bpy.ops.mesh.primitive_torus_add(major_radius=1.3, minor_radius=.17, major_segments=24, minor_segments=8, rotation=(math.pi/2, 0, 0)); t = bpy.context.active_object; t.data.materials.append(mat('spick_ring', (1, .7, .1), emit=(1, .6, .1)))
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=.55); c = bpy.context.active_object; c.data.materials.append(g)
    join([t, c], 'pickup_s')
smissile()

# ================= 自由の女神（作り直し：星形の要塞・台座・衣のひだ・冠・松明・銘板） =================
def fold_loft(sections, segs=32, folds=9, depth=.07, twist=.4):
    """縦方向(z)に積む断面。半径に sin のひだを入れて衣のドレープを表現"""
    bm = bmesh.new(); rings = []
    for k, (z, rx, ry, ox, oy) in enumerate(sections):
        f = depth * (1 - k / max(1, len(sections) - 1)) ** .6
        ring = []
        for i in range(segs):
            th = 2 * math.pi * i / segs; m = 1 + f * math.sin(folds * th + z * twist) + f * .5 * math.sin(folds * 2.3 * th)
            ring.append(bm.verts.new((ox + rx * m * math.cos(th), oy + ry * m * math.sin(th), z)))
        rings.append(ring)
    for a_, b_ in zip(rings, rings[1:]):
        for i in range(segs): bm.faces.new((a_[i], a_[(i+1)%segs], b_[(i+1)%segs], b_[i]))
    bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1])
    return bm
def star_prism(n, r_out, r_in, h, z0, m):
    bm = bmesh.new(); pts = []
    for i in range(2 * n):
        a = math.pi * i / n; r = r_out if i % 2 == 0 else r_in; pts.append((r * math.cos(a), r * math.sin(a)))
    bot = [bm.verts.new((x, y, z0)) for x, y in pts]; top = [bm.verts.new((x, y, z0 + h)) for x, y in pts]
    bm.faces.new(bot[::-1]); bm.faces.new(top)
    for i in range(len(pts)): j = (i+1) % len(pts); bm.faces.new((bot[i], bot[j], top[j], top[i]))
    return obj_from(bm, 'star', m)
def liberty():
    cu = mat('copper', (.38, .63, .53), .35, .5); cu2 = mat('copper_dark', (.27, .5, .42), .35, .55)
    st = mat('pedestal', (.8, .76, .68), 0, .85); st2 = mat('pedestal_dark', (.62, .58, .52), 0, .9); gd = mat('torch_gold', (1, .78, .25), .9, .25)
    fl = mat('flame', (1, .5, .1))
    parts = [star_prism(11, 5.2, 3.6, .7, 0, st2), star_prism(11, 4.6, 3.2, .1, .7, st)]
    # 台座：基部・胴・柱型・上部のコーニス
    parts += [box((0, 0, 1.25), (3.4, 3.4, 1.1), st), box((0, 0, 1.85), (3.6, 3.6, .12), st2), box((0, 0, 2.9), (2.7, 2.7, 2.0), st)]
    for sx in (1, -1):
        for sy in (1, -1): parts.append(box((sx*1.25, sy*1.25, 2.9), (.3, .3, 2.0), st2))
        for side in ((sx*1.37, 0), (0, sx*1.37)):
            parts.append(box((side[0], side[1], 3.25), (.6 if side[0] == 0 else .08, .6 if side[1] == 0 else .08, .7), st2))
    parts += [box((0, 0, 4.0), (3.0, 3.0, .18), st2), box((0, 0, 4.3), (2.3, 2.3, .45), st), box((0, 0, 4.55), (2.0, 2.0, .06), st2)]
    z0 = 4.6
    # 衣（下半身から胸まで）：ひだ入り
    robe = obj_from(fold_loft([(z0, .78, .7, 0, 0), (z0+.6, .72, .64, 0, .03), (z0+1.5, .6, .52, 0, .05), (z0+2.3, .5, .42, 0, .04), (z0+2.75, .44, .36, 0, .02), (z0+3.1, .46, .34, 0, 0), (z0+3.4, .38, .3, 0, 0), (z0+3.6, .18, .16, 0, 0)], 36, 11, .09), 'robe', cu)
    shade_smooth(robe, 60); parts.append(robe)
    # 肩にかかるマント
    cape = obj_from(fold_loft([(z0+2.2, .56, .5, -.02, -.06), (z0+2.9, .55, .46, -.02, -.05), (z0+3.35, .44, .38, 0, -.03), (z0+3.5, .2, .2, 0, 0)], 32, 7, .06), 'cape', cu2)
    shade_smooth(cape, 60); parts.append(cape)
    # 首と頭（顔の凹凸をすこし）
    bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=.12, depth=.3, location=(0, 0, z0+3.7)); n_ = bpy.context.active_object; n_.data.materials.append(cu); parts.append(n_)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=18, ring_count=12, radius=.26, location=(0, 0, z0+4.0)); h = bpy.context.active_object; h.scale = (.9, 1, 1.15); h.data.materials.append(cu); shade_smooth(h, 80); parts.append(h)
    bpy.ops.mesh.primitive_cone_add(vertices=6, radius1=.05, depth=.12, location=(0, .27, z0+3.98), rotation=(-math.pi/2, 0, 0)); ns = bpy.context.active_object; ns.data.materials.append(cu); parts.append(ns)
    bpy.ops.mesh.primitive_torus_add(major_radius=.27, minor_radius=.05, major_segments=20, minor_segments=6, location=(0, 0, z0+4.15)); cr = bpy.context.active_object; cr.data.materials.append(cu); parts.append(cr)
    for k in range(7):  # 冠の7本の光線
        a = math.radians(-75 + k * 25)
        d = Vector((math.sin(a), math.cos(a), .75)).normalized()
        bpy.ops.mesh.primitive_cone_add(vertices=4, radius1=.055, depth=.55, location=(0, 0, 0)); c = bpy.context.active_object
        c.rotation_mode = 'QUATERNION'; c.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(d)
        c.location = Vector((0, 0, z0+4.2)) + d * .52; c.data.materials.append(cu); parts.append(c)
    # 右腕：肩→肘→手を高く掲げる
    sh, el, hd = (.38, 0, z0+3.3), (.62, .05, z0+4.15), (.66, .1, z0+5.05)
    parts.append(taper(sh[0], sh[1], el[0], el[1], sh[2], el[2], .1, .085, cu)); parts.append(taper(el[0], el[1], hd[0], hd[1], el[2], hd[2], .085, .07, cu))
    bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=.07, depth=.5, location=(hd[0], hd[1], hd[2]+.2)); t = bpy.context.active_object; t.data.materials.append(cu); parts.append(t)
    bpy.ops.mesh.primitive_cone_add(vertices=14, radius1=.1, radius2=.2, depth=.22, location=(hd[0], hd[1], hd[2]+.55)); cup = bpy.context.active_object; cup.data.materials.append(cu); parts.append(cup)
    bpy.ops.mesh.primitive_torus_add(major_radius=.24, minor_radius=.03, major_segments=16, minor_segments=4, location=(hd[0], hd[1], hd[2]+.62)); bal = bpy.context.active_object; bal.data.materials.append(cu); parts.append(bal)
    bpy.ops.mesh.primitive_cone_add(vertices=10, radius1=.15, depth=.45, location=(hd[0], hd[1], hd[2]+.88)); f = bpy.context.active_object; f.data.materials.append(gd); parts.append(f)
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=.09, location=(hd[0], hd[1], hd[2]+1.0)); f2 = bpy.context.active_object; f2.data.materials.append(fl); parts.append(f2)
    # 左腕と銘板（胸の前に斜めに抱える）
    parts.append(taper(-.38, 0, -.5, .18, z0+3.25, z0+2.6, .095, .08, cu)); parts.append(taper(-.5, .18, -.3, .38, z0+2.6, z0+2.75, .08, .07, cu))
    tab = box((-.45, .3, z0+2.95), (.12, .42, .75), cu2, rot=(math.radians(-15), math.radians(10), math.radians(20))); parts.append(tab)
    for o in parts:
        if o.type == 'MESH' and o not in (robe, cape, h): shade_smooth(o, 45)
    join(parts, 'liberty')
liberty()

# ================= 日本：大仏・五重塔・城・桜 =================
def daibutsu():
    br = mat('bronze', (.32, .44, .38), .65, .45); br2 = mat('bronze_dark', (.24, .34, .3), .65, .5); st = mat('pedestal_dark', (.62, .58, .52))
    parts = []
    for k, (r, z, h) in enumerate([(6.2, .3, .6), (5.4, .85, .5), (4.8, 1.2, .3)]):  # 蓮台
        bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=r, depth=h, location=(0, 0, z)); c = bpy.context.active_object; c.data.materials.append(st if k == 0 else br2); parts.append(c)
    for k in range(16):  # 蓮の花びら
        a = k * math.pi / 8
        bpy.ops.mesh.primitive_uv_sphere_add(segments=10, ring_count=6, radius=1, location=(4.9*math.cos(a), 4.9*math.sin(a), 1.25)); pe = bpy.context.active_object
        pe.scale = (.5, 1.1, .35); pe.rotation_euler = (0, 0, a + math.pi/2); pe.data.materials.append(br2); parts.append(pe)
    def ell(loc, sc, m=br, seg=24):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=seg//2, radius=1, location=loc); o = bpy.context.active_object; o.scale = sc; o.data.materials.append(m); parts.append(o); return o
    ell((0, .4, 2.3), (4.4, 3.0, 1.3))                 # 組んだ脚
    ell((-1.6, 1.8, 2.5), (1.4, .9, .55)); ell((1.6, 1.8, 2.5), (1.4, .9, .55))   # 膝
    ell((0, .2, 4.9), (2.7, 1.9, 2.9))                 # 胴
    ell((0, -.2, 6.2), (3.1, 2.0, 1.4), br2)           # 肩と衣
    ell((0, 1.7, 3.1), (1.3, .7, .5), br2)             # 法界定印の手
    ell((0, .3, 8.0), (1.55, 1.6, 1.85))               # 頭
    ell((0, .2, 9.7), (.85, .85, .7))                  # 肉髻
    for s in (1, -1): ell((s*1.55, .3, 7.6), (.3, .45, 1.1), br2)   # 長い耳
    for zr in range(5):  # 螺髪（巻き毛）
        z = 8.4 + zr * .32; rr = math.sqrt(max(0, 1 - ((z - 8.0) / 1.9) ** 2)) * 1.55
        n = max(6, int(rr * 9))
        for i in range(n):
            a = 2 * math.pi * i / n
            bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=.17, location=(rr*math.cos(a), .3 + rr*1.03*math.sin(a), z)); c = bpy.context.active_object; c.data.materials.append(br2); parts.append(c)
    ell((0, 1.85, 7.85), (.2, .3, .4))                 # 鼻
    ell((0, 1.78, 8.55), (.09, .05, .09), mat('torch_gold', (1, .78, .25)))   # 白毫
    for s in (1, -1): ell((s*.55, 1.65, 8.2), (.35, .08, .08), br2)  # 伏せた目
    o = join(parts, 'daibutsu'); shade_smooth(o, 50)
daibutsu()

def jp_roof(w, z, m, lift=.35):
    """反りのある瓦屋根（四隅が少し上がる）"""
    bm = bmesh.new(); h = w * .22
    e = [bm.verts.new((sx*w/2, sy*w/2, z + lift*.3)) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    mid = [bm.verts.new((sx*w/2*.98, sy*w/2*.98, z)) for sx, sy in ((0, -1), (1, 0), (0, 1), (-1, 0))]
    top = [bm.verts.new((sx*w*.18, sy*w*.18, z + h)) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    for i in range(4):
        j = (i+1) % 4
        bm.faces.new((e[i], mid[i], top[i])); bm.faces.new((mid[i], e[j], top[j])); bm.faces.new((mid[i], top[j], top[i]))
    bm.faces.new(top); bm.faces.new([e[0], mid[3], e[3], mid[2], e[2], mid[1], e[1], mid[0]])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return obj_from(bm, 'roof', m)
def pagoda():
    wood, wall, roof, gold = mat('pagoda_red', (.62, .16, .1), 0, .7), mat('pagoda_wall', (.92, .88, .78), 0, .8), mat('kawara', (.2, .22, .25), .3, .6), mat('torch_gold', (1, .78, .25))
    parts = [box((0, 0, .25), (4.4, 4.4, .5), mat('pedestal_dark', (.62, .58, .52)))]
    z = .5
    for k in range(5):
        w = 3.0 - k * .32
        parts.append(box((0, 0, z + .55), (w, w, 1.1), wood))
        for s in (1, -1): parts.append(box((0, s*(w/2 + .01), z + .55), (w*.5, .02, .7), wall)); parts.append(box((s*(w/2 + .01), 0, z + .55), (.02, w*.5, .7), wall))
        parts.append(jp_roof(w + 2.0, z + 1.1, roof))
        z += 1.55
    bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=.08, depth=3.2, location=(0, 0, z + 1.4)); sp = bpy.context.active_object; sp.data.materials.append(gold); parts.append(sp)
    for k in range(9):
        bpy.ops.mesh.primitive_torus_add(major_radius=.25, minor_radius=.05, major_segments=12, minor_segments=4, location=(0, 0, z + .5 + k * .22)); r = bpy.context.active_object; r.data.materials.append(gold); parts.append(r)
    join(parts, 'pagoda')
pagoda()

def jcastle():
    stn, white, roof, gold, dark = mat('ishigaki', (.55, .53, .5), 0, .95), mat('castle_white', (.96, .96, .94), 0, .7), mat('castle_roof', (.28, .36, .38), .3, .5), mat('torch_gold', (1, .78, .25)), mat('wall_window', (.1, .08, .06))
    parts = [taper(0, 0, 0, 0, 0, 2.2, 3.4, 2.7, stn)]   # 石垣
    z = 2.2; w = 5.0
    for k in range(4):
        parts.append(box((0, 0, z + .55), (w, w * .8, 1.1), white))
        for s in (1, -1):
            for i in range(3): parts.append(box(((i - 1) * w * .28, s * (w * .4 + .01), z + .6), (.25, .02, .3), dark))
        parts.append(jp_roof(w + .9, z + 1.1, roof, .25))
        if k in (1, 2):  # 千鳥破風（三角の妻）
            for s in (1, -1):
                bm = bmesh.new(); a_ = [bm.verts.new((x, s*(w*.45+.35), z + 1.1 + y)) for x, y in ((-.9, 0), (.9, 0), (0, .8))]
                b_ = [bm.verts.new((x, s*(w*.25), z + 1.1 + y)) for x, y in ((-.9, 0), (.9, 0), (0, .8))]
                bm.faces.new(a_); bm.faces.new(b_[::-1]); bm.faces.new((a_[0], a_[2], b_[2], b_[0])); bm.faces.new((a_[1], b_[1], b_[2], a_[2]))
                bmesh.ops.recalc_face_normals(bm, faces=bm.faces); parts.append(obj_from(bm, 'gab', roof))
        z += 1.45; w *= .78
    for s in (1, -1):  # 鯱
        bpy.ops.mesh.primitive_cone_add(vertices=6, radius1=.18, depth=.6, location=(s*.9, 0, z + .3)); c = bpy.context.active_object; c.data.materials.append(gold); parts.append(c)
    join(parts, 'jcastle')
jcastle()

def sakura():
    bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=.1, depth=.7, location=(0, 0, .35)); t = bpy.context.active_object; t.data.materials.append(mat('trunk', (.4, .25, .12)))
    parts = [t]
    for k in range(5):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=random.uniform(.35, .5), location=(random.uniform(-.4, .4), random.uniform(-.4, .4), random.uniform(.85, 1.2)))
        l = bpy.context.active_object; l.data.materials.append(mat('sakura_pink', (1, .72, .82), 0, .8)); parts.append(l)
    join(parts, 'sakura')
sakura()

# ================= 北極：氷の山・氷山 =================
def ice_peak():
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=False, segments=10, radius1=1, radius2=0, depth=1)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=2, use_grid_fill=True)
    for v in bm.verts:
        v.co.z += .5; h = v.co.z
        if .02 < h < .98:
            r = Vector((v.co.x, v.co.y, 0))
            if r.length > 1e-4: v.co += r.normalized() * random.uniform(-.18, .12) * (1 - h)
            v.co.z += random.uniform(-.05, .05)
    o = obj_from(bm, 'ice_peak')
    for n, c in (('ice_deep', (.45, .62, .78)), ('ice_mid', (.7, .84, .95)), ('m_snow', (.95, .97, 1))): o.data.materials.append(mat(n, c, .1, .35))
    for pl in o.data.polygons:
        pl.material_index = 2 if pl.center.z > .55 or pl.normal.z > .55 else (1 if pl.center.z > .2 else 0)
ice_peak()
def iceberg():
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=1, radius=1)
    for v in bm.verts:
        v.co.x *= random.uniform(.8, 1.3); v.co.y *= random.uniform(.8, 1.3)
        v.co.z = max(-.4, min(.55, v.co.z * .8)) + random.uniform(-.05, .05)
    o = obj_from(bm, 'iceberg'); o.data.materials.append(mat('ice_mid', (.7, .84, .95))); o.data.materials.append(mat('m_snow', (.95, .97, 1)))
    for pl in o.data.polygons: pl.material_index = 1 if pl.normal.z > .7 else 0
iceberg()

# ================= ラスボス：氷の巨神（エイ型の巨大機。機首 +Y、全長約46・翼幅約64） =================
def lastboss():
    hull, dark, ice, core = mat('lb_hull', (.78, .86, .95), .7, .25), mat('lb_dark', (.12, .16, .24), .8, .3), mat('lb_ice', (.55, .85, 1), .1, .05, emit=(.2, .5, .9)), mat('lb_core', (.3, .8, 1), emit=(.3, .8, 1))
    parts = []
    body = obj_from(loft([(24, .4, .4, 0), (18, 5, 2.4, 0), (6, 9, 4.2, .4), (-8, 9.5, 4.4, .6), (-18, 6, 3, .8), (-23, 2.5, 1.6, .9)], 24), 'lbb', hull); shade_smooth(body, 35); parts.append(body)
    for o in wing(32, 22, 6, 18, 1.4, 10, 0, .05): o.data.materials.append(hull); parts.append(o)
    for o in wing(16, 10, 3, 9, .8, -6, .6, .12): o.data.materials.append(dark); parts.append(o)
    for s in (1, -1):  # 尾
        parts.append(taper(s*3, -18, s*6, -36, .5, 1.5, .9, .3, dark))
        for k in range(6):  # 翼の氷の結晶
            x = s*(6 + k*4.2); y = 6 - k*3.2
            bpy.ops.mesh.primitive_cone_add(vertices=5, radius1=.9, depth=4 + k*.6, location=(x, y, 2.6 + k*.25)); c = bpy.context.active_object
            c.rotation_euler = (random.uniform(-.3, .1), s*random.uniform(.1, .4), 0); c.data.materials.append(ice); parts.append(c)
        for y in (-14, -9):
            bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=2, depth=4, location=(s*7, y-4, 0), rotation=(math.pi/2, 0, 0)); e = bpy.context.active_object; e.data.materials.append(dark); parts.append(e)
            bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=1.6, depth=.4, location=(s*7, y-6.1, 0), rotation=(math.pi/2, 0, 0)); g = bpy.context.active_object; g.data.materials.append(core); parts.append(g)
    for k in range(5):  # 背中の結晶の尾根
        bpy.ops.mesh.primitive_cone_add(vertices=6, radius1=1.4, depth=5 - k*.5, location=(0, 8 - k*5, 5.5)); c = bpy.context.active_object; c.data.materials.append(ice); parts.append(c)
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=3.4, location=(0, 17, .2)); c = bpy.context.active_object; c.data.materials.append(core); parts.append(c)
    for s in (1, -1):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=1.5, location=(s*10, 4, -2.4)); t = bpy.context.active_object; t.scale.z = .6; t.data.materials.append(dark); parts.append(t)
    join(parts, 'lastboss')
lastboss()

# ================= 巨大戦艦ボス（海に浮かぶ。機首 +Y、全長約60） =================
def battleship():
    hull, deck, red, gun, dark, win = mat('bs_hull', (.42, .45, .5), .5, .45), mat('bs_deck', (.55, .45, .32), 0, .8), mat('bs_red', (.55, .12, .1), 0, .7), mat('bs_gun', (.3, .32, .36), .6, .4), mat('lb_dark', (.12, .16, .24)), mat('bs_light', (1, .8, .3), emit=(1, .7, .2))
    parts = []
    h = obj_from(loft([(31, .3, 2.4, .6), (26, 3.2, 2.6, .3), (14, 5.2, 2.8, 0), (-14, 5.2, 2.8, 0), (-26, 4.2, 2.6, .1), (-30, 3, 2.4, .3)], 20), 'hull', hull); shade_smooth(h, 35); parts.append(h)
    parts.append(box((0, -1, -1.6), (9.6, 54, 1.2), red))
    parts.append(box((0, -1, 1.6), (9.4, 52, .3), deck))
    parts += [box((0, -2, 3.5), (6, 14, 3.6), hull), box((0, -1, 6.5), (4.4, 8, 2.6), hull), box((0, 0, 9.2), (3, 4.5, 2.8), hull), box((0, .4, 9.6), (3.1, .2, .5), win)]
    bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=.25, depth=6, location=(0, 0, 13.5)); m_ = bpy.context.active_object; m_.data.materials.append(dark); parts.append(m_)
    bpy.ops.mesh.primitive_cylinder_add(vertices=14, radius=1.6, depth=5, location=(0, -8, 7)); f = bpy.context.active_object; f.scale.y = 1.4; f.rotation_euler.x = .15; f.data.materials.append(hull); parts.append(f)
    def turret(y, rev, n=3, sc=1.0):
        bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=2.2*sc, depth=1.6*sc, location=(0, y, 2.6)); t = bpy.context.active_object; t.data.materials.append(gun); parts.append(t)
        parts.append(box((0, y, 3.4*sc/1.0), (3.6*sc, 3.2*sc, 1.4*sc), gun))
        for k in range(n):
            x = (k - (n-1)/2) * .9*sc; d = 1 if not rev else -1
            bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=.22*sc, depth=6*sc, location=(x, y + d*4.2*sc, 3.5), rotation=(math.pi/2 - d*.08, 0, 0)); b = bpy.context.active_object; b.data.materials.append(dark); parts.append(b)
    turret(18, False); turret(11.5, False, 3, .9); turret(-16, True); turret(-22.5, True, 3, .85)
    for s in (1, -1):  # 副砲・機銃・ミサイル発射筒
        for y in (6, 1, -4, -9):
            parts.append(box((s*4.3, y, 2.4), (1.2, 1.4, .8), gun))
            bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=.12, depth=2.4, location=(s*5.3, y, 2.5), rotation=(0, math.pi/2, 0)); b = bpy.context.active_object; b.data.materials.append(dark); parts.append(b)
        for y in (-26, -24): parts.append(box((s*2.2, y, 2.4), (1.4, 1.4, 1.2), red))
    join(parts, 'battleship')
battleship()

# ================= 海底：魚・クジラ・エイ・サメ・潜水艇・サンゴ・海藻・深海ボス（機首 +Y） =================
def fin(pts, m, th=.04):
    """平らなひれ：(x,y,z) の多角形を少し厚みをつけて作る"""
    bm = bmesh.new(); a = [bm.verts.new((x - th, y, z)) for x, y, z in pts]; b = [bm.verts.new((x + th, y, z)) for x, y, z in pts]
    bm.faces.new(a); bm.faces.new(b[::-1])
    for i in range(len(pts)): j = (i+1) % len(pts); bm.faces.new((a[i], a[j], b[j], b[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); return obj_from(bm, 'fin', m)
def two_tone(o, top, bottom, cut=0.0):
    o.data.materials.append(top); o.data.materials.append(bottom)
    for pl in o.data.polygons: pl.material_index = 0 if pl.center.z > cut else 1
def fish():
    top, belly, finm = mat('fish_back', (.15, .32, .5), .5, .3), mat('fish_belly', (.85, .88, .9), .7, .25), mat('fish_fin', (.9, .7, .2), .2, .5)
    b = obj_from(loft([(1, .02, .02, 0), (.75, .14, .22, 0), (.3, .18, .3, 0), (-.3, .12, .2, 0), (-.7, .04, .07, 0)], 12), 'fb'); two_tone(b, top, belly); shade_smooth(b, 60)
    t = fin([(0, -.65, 0), (0, -1.05, .35), (0, -.95, 0), (0, -1.05, -.35)], finm, .015)
    d = fin([(0, .3, .28), (0, -.2, .45), (0, -.3, .2)], finm, .015)
    for o in (b,): pass
    bpy.ops.mesh.primitive_uv_sphere_add(segments=8, ring_count=6, radius=.05, location=(.11, .72, .05)); e1 = bpy.context.active_object; e1.data.materials.append(mat('lb_dark', (.12, .16, .24)))
    bpy.ops.mesh.primitive_uv_sphere_add(segments=8, ring_count=6, radius=.05, location=(-.11, .72, .05)); e2 = bpy.context.active_object; e2.data.materials.append(mat('lb_dark', (.12, .16, .24)))
    join([b, t, d, e1, e2], 'fish')
fish()
def hfin(pts, z, m, th=.08):
    """水平なひれ：(x,y) の多角形を z の高さに、上下に厚みをつけて作る"""
    bm = bmesh.new(); a = [bm.verts.new((x, y, z + th*(1 - min(1, abs(x)/3)))) for x, y in pts]; b = [bm.verts.new((x, y, z - th*(1 - min(1, abs(x)/3)))) for x, y in pts]
    bm.faces.new(a); bm.faces.new(b[::-1])
    for i in range(len(pts)): j = (i+1) % len(pts); bm.faces.new((a[i], a[j], b[j], b[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); return obj_from(bm, 'hfin', m)
def whale():
    """ザトウクジラ：流線形の胴、長い胸びれ、横に広がる尾びれ、頭のこぶ"""
    top, belly = mat('fishw_back', (.2, .25, .32), .1, .55), mat('fishw_belly', (.75, .76, .78), .1, .6)
    secs = [(5.2, .15, .1, -.35), (5.0, .55, .35, -.3), (4.5, 1.0, .7, -.2), (3.6, 1.45, 1.05, -.05), (2.4, 1.7, 1.35, .05), (1.0, 1.75, 1.45, .1),
            (-.5, 1.6, 1.35, .15), (-2.0, 1.25, 1.05, .2), (-3.2, .8, .7, .2), (-4.2, .45, .42, .2), (-5.0, .25, .28, .2), (-5.5, .15, .18, .2)]
    b = obj_from(loft(secs, 32), 'wb'); two_tone(b, top, belly, -.25); shade_smooth(b, 70)
    sub = b.modifiers.new('s', 'SUBSURF'); sub.levels = 1
    parts = [b]
    fl = hfin([(0, -5.3), (.9, -5.9), (2.4, -6.6), (2.9, -7.0), (2.0, -6.95), (.9, -6.75), (0, -6.3), (-.9, -6.75), (-2.0, -6.95), (-2.9, -7.0), (-2.4, -6.6), (-.9, -5.9)], .2, top, .1)
    parts.append(fl)
    for sd in (1, -1):
        pf = hfin([(sd*1.3, 2.9), (sd*2.4, 2.2), (sd*4.4, .2), (sd*5.0, -.6), (sd*4.2, -.4), (sd*2.2, 1.4), (sd*1.3, 2.2)], -.7, belly, .07)
        pf.rotation_euler.y = sd*.35; parts.append(pf)
    d = fin([(0, -2.4, 1.0), (0, -3.0, 1.45), (0, -3.5, .75)], top, .1); parts.append(d)
    for k in range(14):  # 頭のこぶ
        x, y = random.uniform(-.5, .5), random.uniform(3.6, 5.0)
        bpy.ops.mesh.primitive_uv_sphere_add(segments=6, ring_count=4, radius=.09, location=(x, y, .55 - (y - 3.6)*.25)); o = bpy.context.active_object; o.data.materials.append(top); parts.append(o)
    for sd in (1, -1):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=8, ring_count=6, radius=.08, location=(sd*1.05, 4.2, -.1)); e = bpy.context.active_object; e.data.materials.append(mat('lb_dark', (.12, .16, .24))); parts.append(e)
    for o in parts:
        bpy.context.view_layer.objects.active = o
        for md in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=md.name)
    join(parts, 'whale')
whale()
def manta():
    top, belly = mat('ray_back', (.12, .14, .18), .1, .5), mat('ray_belly', (.85, .85, .82), .1, .6)
    bm = bmesh.new(); pts = []
    for i in range(24):
        a = 2 * math.pi * i / 24; x = math.cos(a); y = math.sin(a)
        r = 1 if abs(x) < .2 else 1
        pts.append((x * 2.6 * (1 - .25 * abs(y)), y * 1.2 + (.6 if abs(x) > .6 else 0) * (-.5 if y < 0 else .2), 0))
    top_v = [bm.verts.new((x, y, .08 + .3 * (1 - min(1, abs(x) / 2.6)) ** 2)) for x, y, _ in pts]
    bot_v = [bm.verts.new((x, y, -.1 * (1 - min(1, abs(x) / 2.6)))) for x, y, _ in pts]
    c1 = bm.verts.new((0, 0, .45)); c2 = bm.verts.new((0, 0, -.15))
    for i in range(24): j = (i+1) % 24; bm.faces.new((top_v[i], top_v[j], c1)); bm.faces.new((bot_v[j], bot_v[i], c2)); bm.faces.new((top_v[j], top_v[i], bot_v[i], bot_v[j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); o = obj_from(bm, 'mb'); two_tone(o, top, belly, 0); shade_smooth(o, 70)
    tail = taper(0, -1.1, 0, -4, 0, 0, .06, .01, top)
    horns = [fin([(s*.35, 1.1, .05), (s*.55, 1.6, .05), (s*.2, 1.25, .05)], top, .05) for s in (1, -1)]
    join([o, tail] + horns, 'manta')
manta()
def shark():
    top, belly = mat('fishs_back', (.38, .42, .48), .2, .45), mat('fishs_belly', (.88, .88, .86), .1, .5)
    b = obj_from(loft([(2.2, .03, .03, -.05), (1.9, .25, .25, -.05), (1.2, .45, .5, 0), (0, .5, .55, 0), (-1.2, .3, .32, .05), (-2, .1, .12, .1)], 16), 'sb'); two_tone(b, top, belly, -.1); shade_smooth(b, 50)
    d = fin([(0, .4, .45), (0, -.4, 1.3), (0, -.5, .4)], top, .04)
    t = fin([(0, -1.9, .1), (0, -2.8, 1.0), (0, -2.4, .1), (0, -2.6, -.5)], top, .03)
    pf = [fin([(s*.4, .9, -.25), (s*1.4, .1, -.6), (s*.4, .4, -.3)], top, .04) for s in (1, -1)]
    join([b, d, t] + pf, 'shark')
shark()
def minisub():
    body, glass, red = mat('sub_body', (.85, .7, .15), .5, .4), mat('sub_glass', (.2, .5, .7), .2, .1), mat('bs_red', (.55, .12, .1))
    b = obj_from(loft([(1.6, .1, .1, 0), (1.3, .6, .6, 0), (0, .75, .75, 0), (-1.2, .6, .6, 0), (-1.8, .2, .2, 0)], 16), 'sub', body); shade_smooth(b, 50)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=.45, location=(0, 1.2, .2)); g = bpy.context.active_object; g.data.materials.append(glass)
    parts = [b, g, box((0, -.2, .8), (.4, .9, .5), body), fin([(0, -1.4, 0), (0, -2.1, .7), (0, -2.1, -.7)], red, .05)]
    for s in (1, -1): parts.append(box((s*.85, -1.5, 0), (.6, .3, .06), red))
    bpy.ops.mesh.primitive_torus_add(major_radius=.3, minor_radius=.05, location=(0, -1.9, 0), rotation=(math.pi/2, 0, 0)); parts.append(bpy.context.active_object); parts[-1].data.materials.append(mat('bs_gun', (.3, .32, .36)))
    join(parts, 'minisub')
minisub()
def coral(name, col):
    m = mat(name, col, 0, .8); parts = []
    def branch(x, y, z, dx, dy, dz, r, d):
        L = .55 * (.8 ** d); ex, ey, ez = x + dx*L, y + dy*L, z + dz*L
        parts.append(taper(x, y, ex, ey, z, ez, r, r*.75, m))
        if d < 4:
            for k in range(2 if d else 4):
                a = random.uniform(0, 6.28); sp = random.uniform(.3, .7)
                nd = Vector((dx + math.cos(a)*sp, dy + math.sin(a)*sp, dz)).normalized()
                branch(ex, ey, ez, nd.x, nd.y, nd.z, r*.75, d+1)
    branch(0, 0, 0, 0, 0, 1, .12, 0)
    join(parts, name)
coral('coral_a', (.95, .4, .35)); coral('coral_b', (.95, .75, .3))
def coral_brain():
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=1, location=(0, 0, .2)); o = bpy.context.active_object; o.scale.z = .6
    for v in o.data.vertices: v.co *= 1 + .06 * math.sin(v.co.x * 14) * math.sin(v.co.y * 14)
    o.data.materials.append(mat('coral_c', (.6, .45, .75), 0, .9)); o.name = 'coral_c'
coral_brain()
def kelp():
    m = mat('kelp', (.25, .45, .15), 0, .7); parts = []
    for k in range(3):
        x0, y0 = random.uniform(-.3, .3), random.uniform(-.3, .3); h = random.uniform(.8, 1.0)
        bm = bmesh.new(); n = 10; L = []; R_ = []
        for i in range(n + 1):
            t = i / n; z = t * h; x = x0 + .06 * math.sin(t * 7 + k); w = .05 * math.sin(t * math.pi) + .01
            L.append(bm.verts.new((x - w, y0, z))); R_.append(bm.verts.new((x + w, y0, z)))
        for i in range(n): bm.faces.new((L[i], R_[i], R_[i+1], L[i+1]))
        parts.append(obj_from(bm, 'kp', m))
    o = join(parts, 'kelp')
kelp()
def abyss():
    """深海の巨大要塞：機械じかけのチョウチンアンコウ"""
    hull, dark, glow, tooth = mat('ab_hull', (.18, .22, .26), .8, .35), mat('lb_dark', (.12, .16, .24)), mat('ab_glow', (.3, 1, .9), emit=(.3, 1, .9)), mat('ab_tooth', (.85, .85, .8), .3, .3)
    parts = []
    b = obj_from(loft([(12, 2, 3, -1), (10, 7, 6, 0), (5, 9, 8, .5), (-2, 8, 7, .5), (-8, 5, 4.5, .3), (-13, 2, 2, .2)], 24), 'abb', hull); shade_smooth(b, 35); parts.append(b)
    parts.append(box((0, 11, -3.5), (12, 3, 1.6), dark))   # 下あご
    for k in range(9):
        x = (k - 4) * 1.3
        bpy.ops.mesh.primitive_cone_add(vertices=4, radius1=.45, depth=2.2, location=(x, 11.6, -2.2)); t = bpy.context.active_object; t.data.materials.append(tooth); parts.append(t)
        bpy.ops.mesh.primitive_cone_add(vertices=4, radius1=.45, depth=2, location=(x, 11.4, 1.0), rotation=(math.pi, 0, 0)); t = bpy.context.active_object; t.data.materials.append(tooth); parts.append(t)
    parts.append(taper(0, 7, 0, 14, 6, 11, .35, .2, dark)); parts.append(taper(0, 14, 0, 18, 11, 9, .2, .15, dark))
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=1.4, location=(0, 18, 8.6)); l = bpy.context.active_object; l.data.materials.append(glow); parts.append(l)
    for s in (1, -1):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=1.3, location=(s*6, 8, 3)); e = bpy.context.active_object; e.data.materials.append(glow); parts.append(e)
        parts.append(fin([(s*8, 2, 0), (s*15, -4, 2), (s*14, -8, -1), (s*8, -4, 0)], dark, .3))
        for y in (2, -3):  # 魚雷発射管
            bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=1, depth=5, location=(s*8.2, y, -3), rotation=(math.pi/2, 0, 0)); c = bpy.context.active_object; c.data.materials.append(dark); parts.append(c)
        for k in range(4): parts.append(box((s*9.05, 4 - k*3, 1), (.3, 1.6, .6), glow))
    parts.append(fin([(0, -12, 1), (0, -19, 7), (0, -17, 0), (0, -19, -6)], dark, .3))
    parts.append(fin([(0, 4, 7), (0, -6, 11), (0, -9, 5)], dark, .25))
    join(parts, 'abyss')
abyss()

# ================= ヨーロッパ：ベルサイユ宮殿・サグラダ・ファミリア =================
def versailles():
    wall, roof, gold, win, hedge, path, water = mat('ver_wall', (.93, .86, .72), 0, .8), mat('ver_roof', (.32, .35, .4), .4, .5), mat('torch_gold', (1, .78, .25)), mat('wall_window', (.1, .08, .06)), mat('ver_hedge', (.2, .42, .18), 0, .9), mat('ver_path', (.85, .8, .68), 0, .95), mat('ver_water', (.3, .55, .75), .3, .1)
    parts = []
    def wing(cx, cy, w, d, h=2.2, axis='x'):
        parts.append(box((cx, cy, h/2), (w, d, h), wall)); parts.append(box((cx, cy, h + .1), (w + .2, d + .2, .2), wall))
        parts.append(taper(cx - (w/2 - d/2 if axis == 'x' else 0), cy - (0 if axis == 'x' else d/2 - w/2), cx + (w/2 - d/2 if axis == 'x' else 0), cy + (0 if axis == 'x' else d/2 - w/2), h + .2, h + .9, min(w, d)/2 + .05, min(w, d)/2 - .25, roof))
        n = int((w if axis == 'x' else d) / .5)
        for k in range(n):
            t = (k + .5) / n - .5
            for side in (1, -1):
                if axis == 'x': parts.append(box((cx + t*w, cy + side*(d/2 + .01), h*.35), (.18, .02, .5), win)); parts.append(box((cx + t*w, cy + side*(d/2 + .01), h*.75), (.18, .02, .4), win))
                else: parts.append(box((cx + side*(w/2 + .01), cy + t*d, h*.35), (.02, .18, .5), win)); parts.append(box((cx + side*(w/2 + .01), cy + t*d, h*.75), (.02, .18, .4), win))
    wing(0, 0, 14, 2.4)                      # 庭園側の長い正面
    wing(-6, 3.5, 2.4, 6, axis='y'); wing(6, 3.5, 2.4, 6, axis='y')   # 前庭を囲む翼
    wing(-13, -.5, 10, 2, 2, ); wing(13, -.5, 10, 2, 2)                # 南北の長い翼
    parts.append(box((0, 1.4, 2.6), (3, .6, .5), gold)); parts.append(box((0, 6.6, .05), (10, 5, .1), path))
    for x in (-2, 0, 2): parts.append(box((x, 1.22, 1.3), (.25, .25, 2.4), wall))
    # 庭園：刈り込んだ花壇・小道・池
    parts.append(box((0, -9, .03), (30, 14, .06), path))
    for ix in (-3, -2, -1, 1, 2, 3):
        for iy in (0, 1, 2):
            parts.append(box((ix * 4.2 - (.0 if ix > 0 else 0), -4.5 - iy*4.2, .25), (3.4, 3.2, .5), hedge))
    bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=2, depth=.12, location=(0, -8.7, .1)); c = bpy.context.active_object; c.data.materials.append(water); parts.append(c)
    parts.append(box((0, -18, .08), (2.2, 6, .1), water))
    join(parts, 'versailles')
versailles()

def sagrada():
    st, st2, col, green = mat('sag_stone', (.78, .7, .56), 0, .9), mat('sag_dark', (.55, .48, .38), 0, .95), mat('sag_color', (.9, .35, .2), .1, .5), mat('sag_green', (.3, .6, .3), .1, .5)
    parts = [box((0, 0, 1.8), (5, 11, 3.6), st), box((0, 0, 3.7), (5.4, 11.4, .3), st2), box((0, 0, 4.4), (8, 3.2, 2.8), st)]
    for y in range(-5, 6, 1): parts.append(box((2.52, y, 2.2), (.05, .4, 2.6), st2)); parts.append(box((-2.52, y, 2.2), (.05, .4, 2.6), st2))
    def spire(x, y, h, r, cap=col):
        parts.append(taper(x, y, x, y, 0, h, r, r*.32, st))
        for k in range(8):  # 縦の窓の溝と輪
            z = h * (.15 + .1*k)
            bpy.ops.mesh.primitive_torus_add(major_radius=r*(1 - .68*z/h) + .02, minor_radius=.04, major_segments=12, minor_segments=4, location=(x, y, z)); t = bpy.context.active_object; t.data.materials.append(st2); parts.append(t)
        bpy.ops.mesh.primitive_uv_sphere_add(segments=10, ring_count=8, radius=r*.45, location=(x, y, h + r*.3)); b = bpy.context.active_object; b.scale.z = 1.4; b.data.materials.append(cap); parts.append(b)
        bpy.ops.mesh.primitive_cone_add(vertices=8, radius1=r*.2, depth=r*1.2, location=(x, y, h + r*1.2)); c = bpy.context.active_object; c.data.materials.append(cap); parts.append(c)
    for fy in (6, -6):   # 生誕と受難のファサード：4本ずつ
        for i, x in enumerate((-2.4, -.8, .8, 2.4)): spire(x, fy, 9 + (1.5 if i in (1, 2) else 0), .55)
        parts.append(box((0, fy*.95, 2.5), (5.6, 1.2, 5), st2))
        for k in range(3):
            bpy.ops.mesh.primitive_cone_add(vertices=6, radius1=.9 - k*.2, depth=2.5, location=((k - 1) * 1.6, fy*1.05, 5.4)); c = bpy.context.active_object; c.data.materials.append(st); parts.append(c)
    for x, y in ((-3.6, 1.5), (3.6, 1.5), (-3.6, -1.5), (3.6, -1.5)): spire(x, y, 11.5, .7, green)   # 福音書記者の塔
    spire(0, 3.2, 13, .9, st); spire(0, 0, 17, 1.3, col)          # マリアの塔・イエスの塔
    bpy.ops.mesh.primitive_cone_add(vertices=4, radius1=.35, depth=1.6, location=(0, 0, 19.6)); c = bpy.context.active_object; c.data.materials.append(mat('pickup_white', (1, 1, 1), 0, .3)); parts.append(c)
    join(parts, 'sagrada')
sagrada()

# ================= 熱気球（しま模様の球皮、バーナー、かご） =================
def balloon():
    cols = [mat('bal_red', (.85, .15, .12), 0, .6), mat('bal_yel', (.98, .8, .15), 0, .6), mat('bal_blu', (.15, .35, .8), 0, .6), mat('bal_wht', (.95, .95, .92), 0, .6)]
    bm = bmesh.new(); segs = 24; prof = [(0, .5), (.2, .9), (.5, 1.9), (.9, 2.6), (1.5, 3.0), (2.2, 3.1), (2.9, 2.9), (3.5, 2.3), (3.9, 1.4), (4.1, .5), (4.15, 0)]
    rings = []
    for z, r in prof:
        rings.append([bm.verts.new((r*math.cos(2*math.pi*i/segs), r*math.sin(2*math.pi*i/segs), z + 1.6)) for i in range(segs)])
    for a_, b_ in zip(rings, rings[1:]):
        for i in range(segs): bm.faces.new((a_[i], a_[(i+1)%segs], b_[(i+1)%segs], b_[i]))
    o = obj_from(bm, 'env')
    for m in cols: o.data.materials.append(m)
    for k, pl in enumerate(o.data.polygons):
        a = math.atan2(pl.center.y, pl.center.x); pl.material_index = int(((a + math.pi) / (2*math.pi)) * 8) % 4
    shade_smooth(o, 60)
    parts = [o, box((0, 0, .3), (.8, .8, .6), mat('trunk', (.4, .25, .12))), box((0, 0, 1.1), (.3, .3, .25), mat('bs_gun', (.3, .32, .36)))]
    for sx in (1, -1):
        for sy in (1, -1): parts.append(taper(sx*.38, sy*.38, sx*.45, sy*.45, .6, 1.7, .02, .02, mat('lb_dark', (.12, .16, .24))))
    join(parts, 'balloon')
balloon()

# ================= 遊園地：観覧車（土台と回る輪は別）・メリーゴーラウンド・フリーフォール・サーカステント =================
PARK = [mat('park_red', (.9, .15, .15), .1, .5), mat('park_yel', (1, .8, .1), .1, .5), mat('park_blu', (.15, .4, .95), .1, .5), mat('park_grn', (.2, .75, .35), .1, .5), mat('park_wht', (.97, .97, .97), .1, .5), mat('park_pnk', (1, .5, .75), .1, .5)]
def ferris():
    st = mat('park_steel', (.85, .87, .9), .6, .35)
    parts = [box((0, 0, .15), (4, 2.6, .3), mat('pedestal_dark', (.62, .58, .52)))]
    for sx in (1, -1):
        for sy in (1, -1): parts.append(taper(sx*1.6, sy*1.0, 0, sy*.35, .3, 6, .12, .1, st))
    join(parts, 'ferris_base')
    parts = []
    for r in (5.2, 4.9):
        bpy.ops.mesh.primitive_torus_add(major_radius=r, minor_radius=.07, major_segments=64, minor_segments=6, rotation=(math.pi/2, 0, 0)); t = bpy.context.active_object; t.data.materials.append(st); parts.append(t)
    n = 16
    for k in range(n):
        a = 2*math.pi*k/n; x, z = 5.05*math.cos(a), 5.05*math.sin(a)
        parts.append(taper(0, 0, x*.97, 0, 0, z*.97, .05, .05, st))
        g = box((x, 0, z - .45), (.6, .55, .55), PARK[k % 6]); parts.append(g)
        parts.append(box((x, 0, z - .1), (.7, .62, .08), PARK[4]))
    bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=.35, depth=1, rotation=(math.pi/2, 0, 0)); h = bpy.context.active_object; h.data.materials.append(PARK[0]); parts.append(h)
    join(parts, 'ferris_wheel')
ferris()
def carousel():
    parts = [taper(0, 0, 0, 0, 0, .3, 3.2, 3.2, PARK[4]), taper(0, 0, 0, 0, .3, 2.6, .25, .25, mat('torch_gold', (1, .78, .25)))]
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=16, radius1=3.4, radius2=0, depth=1.4); o = obj_from(bm, 'canopy')
    for m in (PARK[0], PARK[4]): o.data.materials.append(m)
    for i, pl in enumerate(o.data.polygons): pl.material_index = int((math.atan2(pl.center.y, pl.center.x) + math.pi) / (2*math.pi) * 16) % 2
    o.location.z = 3.3; parts.append(o)
    for k in range(10):
        a = 2*math.pi*k/10; x, y = 2.3*math.cos(a), 2.3*math.sin(a)
        parts.append(taper(x, y, x, y, .3, 2.6, .04, .04, mat('torch_gold', (1, .78, .25))))
        parts.append(box((x, y, 1.1 + .25*(k % 2)), (.25, .7, .45), PARK[(k*2+1) % 6], rot=(0, 0, a)))
    join(parts, 'carousel')
carousel()
def drop_tower():
    st = mat('park_steel', (.85, .87, .9), .6, .35)
    parts = [taper(0, 0, 0, 0, 0, 14, .5, .4, st), box((0, 0, .2), (2.5, 2.5, .4), mat('pedestal_dark', (.62, .58, .52)))]
    bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=1.1, depth=.5, location=(0, 0, 9)); r = bpy.context.active_object; r.data.materials.append(PARK[1]); parts.append(r)
    bpy.ops.mesh.primitive_cone_add(vertices=12, radius1=.7, depth=1.2, location=(0, 0, 14.6)); c = bpy.context.active_object; c.data.materials.append(PARK[0]); parts.append(c)
    join(parts, 'drop_tower')
drop_tower()
def circus():
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=20, radius1=3.6, radius2=.15, depth=2.4); o = obj_from(bm, 'tent')
    for m in (PARK[0], PARK[4]): o.data.materials.append(m)
    for pl in o.data.polygons: pl.material_index = int((math.atan2(pl.center.y, pl.center.x) + math.pi) / (2*math.pi) * 20) % 2
    o.location.z = 3.0
    w = taper(0, 0, 0, 0, 0, 1.8, 3.6, 3.6, PARK[1])
    bpy.ops.mesh.primitive_cone_add(vertices=4, radius1=.3, depth=.6, location=(0, 0, 4.5)); f = bpy.context.active_object; f.data.materials.append(PARK[2])
    join([o, w, f], 'circus')
circus()

# ================= 工場地帯（夜に映える照明つき） =================
FAC_L = mat('fac_light', (1, .75, .4), emit=(1, .7, .35)); FAC_W = mat('fac_win', (1, .85, .55), emit=(1, .8, .45))
def fac_hall():
    wall, roof = mat('fac_wall', (.55, .57, .6), .3, .7), mat('fac_roof', (.35, .38, .42), .4, .6)
    parts = [box((0, 0, 1.5), (8, 5, 3), wall)]
    for k in range(5):  # のこぎり屋根
        y = -2 + k
        bm = bmesh.new(); v = [bm.verts.new(c) for c in ((-4, y - .5, 3), (4, y - .5, 3), (4, y + .5, 3), (-4, y + .5, 3), (-4, y + .5, 3.9), (4, y + .5, 3.9))]
        bm.faces.new((v[0], v[1], v[5], v[4])); bm.faces.new((v[3], v[4], v[5], v[2])); bm.faces.new((v[0], v[4], v[3])); bm.faces.new((v[1], v[2], v[5]))
        parts.append(obj_from(bm, 'saw', roof)); parts.append(box((0, y + .49, 3.45), (7.8, .02, .7), FAC_W))
    for k in range(7):
        parts.append(box((-3 + k, 2.51, 1.9), (.6, .02, .5), FAC_W)); parts.append(box((-3 + k, -2.51, 1.9), (.6, .02, .5), FAC_W))
    join(parts, 'fac_hall')
fac_hall()
def chimney():
    red, wht = mat('park_red', (.9, .15, .15)), mat('park_wht', (.97, .97, .97))
    parts = []
    for k in range(8): parts.append(taper(0, 0, 0, 0, k*1.5, k*1.5 + 1.5, .9 - k*.06, .9 - (k+1)*.06, red if k % 2 else wht))
    bpy.ops.mesh.primitive_torus_add(major_radius=.5, minor_radius=.08, location=(0, 0, 8)); t = bpy.context.active_object; t.data.materials.append(FAC_L); parts.append(t)
    join(parts, 'chimney')
chimney()
def gas_tank():
    st = mat('fac_tank', (.85, .86, .8), .5, .4)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=16, radius=2, location=(0, 0, 3)); o = bpy.context.active_object; o.data.materials.append(st); shade_smooth(o, 80)
    parts = [o]
    for k in range(8):
        a = k * math.pi / 4; parts.append(taper(math.cos(a)*1.9, math.sin(a)*1.9, math.cos(a)*1.9, math.sin(a)*1.9, 0, 3, .08, .08, mat('park_steel', (.85, .87, .9), .6, .35)))
    bpy.ops.mesh.primitive_torus_add(major_radius=2.02, minor_radius=.05, location=(0, 0, 3)); t = bpy.context.active_object; t.data.materials.append(FAC_L); parts.append(t)
    join(parts, 'gas_tank')
gas_tank()
def distill():
    st, dk = mat('park_steel', (.85, .87, .9), .6, .35), mat('lb_dark', (.12, .16, .24))
    parts = [taper(0, 0, 0, 0, 0, 12, .7, .6, st), taper(1.8, 0, 1.8, 0, 0, 8, .5, .5, st)]
    for k in range(6):
        z = 1.5 + k*1.8
        parts.append(box((.9, 0, z), (3.6, 2, .08), dk))
        for sx in (-1, 1):
            for sy in (-1, 1): parts.append(box((.9 + sx*1.75, sy*.95, z - .9), (.05, .05, 1.8), dk))
        bpy.ops.mesh.primitive_torus_add(major_radius=.75, minor_radius=.05, location=(0, 0, z + .3)); t = bpy.context.active_object; t.data.materials.append(FAC_L); parts.append(t)
        parts.append(box((.9, .99, z + .1), (3.4, .03, .08), FAC_L))
    parts.append(taper(-.2, 0, 3, 0, 10, 10.5, .15, .15, dk))
    join(parts, 'distill')
distill()

# ================= 敵の戦車（車体と砲塔は別。砲身は +Y 向き） =================
def tank():
    hull, dark, trk = mat('tank_hull', (.32, .36, .26), .3, .6), mat('lb_dark', (.12, .16, .24)), mat('tank_track', (.15, .15, .14), .4, .8)
    parts = [box((0, 0, .75), (2.6, 4.6, .8), hull), box((0, 1.9, .55), (2.4, 1, .5), hull, rot=(.5, 0, 0))]
    for sx in (1, -1):
        parts.append(box((sx*1.45, 0, .45), (.7, 5, .9), trk))
        for k in range(5):
            bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=.32, depth=.72, location=(sx*1.45, -1.8 + k*.9, .35), rotation=(0, math.pi/2, 0)); w = bpy.context.active_object; w.data.materials.append(dark); parts.append(w)
    parts.append(box((0, -2.1, 1.0), (1.6, .5, .5), dark))
    join(parts, 'tank_body')
    parts = []
    bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=1.05, depth=.7, location=(0, -.2, 0)); t = bpy.context.active_object; t.scale.y = 1.25; t.data.materials.append(hull); parts.append(t)
    parts.append(taper(0, .8, 0, 4.2, .05, .05, .16, .13, dark)); parts.append(box((0, 4.2, .05), (.38, .5, .38), dark))
    parts.append(box((.45, -.6, .5), (.4, .4, .3), dark))
    join(parts, 'tank_turret')
tank()

bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_apply=True, export_yup=True)
print('exported', out)
