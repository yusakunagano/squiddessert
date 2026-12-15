"""みなとドライブ 3D 用モデル (車5種・人・自転車) を Blender で作り models.glb に書き出す。

  blender -b -P build_models.py -- ../models.glb
  # または: pip install bpy して
  python build_models.py ../models.glb

座標: Blender の +Y が車の前 (glTF/three.js では -Z)。単位はメートル。
マテリアル名 (Paint, Glass, Tire, Rim, Head, Tail, Black, Chrome, Plate, Skin, Top, Bottom, Hair, Shoe, Frame)
はゲーム側で差し替える。
"""
import sys, math
import bpy, bmesh

out = sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else (sys.argv[1] if len(sys.argv) > 1 else 'models.glb')

bpy.ops.wm.read_factory_settings(use_empty=True)
MATS = {}
def mat(name, rgb, metal=0.0, rough=0.5):
    if name in MATS: return MATS[name]
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value = (*rgb, 1); b.inputs['Metallic'].default_value = metal; b.inputs['Roughness'].default_value = rough
    MATS[name] = m; return m
for n, c, me, r in [('Paint', (.8, .8, .8), .5, .3), ('Glass', (.05, .07, .09), .6, .05), ('Tire', (.03, .03, .03), 0, .9), ('Rim', (.7, .72, .74), .9, .25),
                    ('Head', (.95, .95, .92), .2, .1), ('Tail', (.5, .02, .02), .1, .2), ('Black', (.02, .02, .02), 0, .7), ('Chrome', (.85, .85, .85), 1, .1),
                    ('Plate', (.92, .92, .85), 0, .5), ('Skin', (.9, .72, .6), 0, .6), ('Top', (.2, .3, .5), 0, .85), ('Bottom', (.15, .15, .2), 0, .85),
                    ('Hair', (.05, .04, .03), 0, .7), ('Shoe', (.1, .1, .1), 0, .6), ('Frame', (.1, .35, .7), .5, .35), ('Indicator', (.9, .45, .05), .1, .2), ('Leaf', (.18, .35, .12), 0, .9), ('Leaf2', (.28, .45, .16), 0, .9), ('Bark', (.3, .22, .15), 0, 1), ('Sakura', (.95, .72, .8), 0, .9), ('Soil', (.25, .18, .12), 0, 1), ('Curb', (.7, .7, .68), 0, .9)]:
    mat(n, c, me, r)

def link(ob):
    bpy.context.scene.collection.objects.link(ob); return ob
def mesh_obj(name, bm):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); return link(bpy.data.objects.new(name, me))
def add_mat(ob, *names):
    for n in names: ob.data.materials.append(MATS[n])
def modifier_apply(ob, mtype, **kw):
    m = ob.modifiers.new('m', mtype)
    for k, v in kw.items(): setattr(m, k, v)
    bpy.context.view_layer.objects.active = ob
    for o in bpy.context.selected_objects: o.select_set(False)
    ob.select_set(True)
    bpy.ops.object.modifier_apply(modifier=m.name)
def smooth(ob):
    for p in ob.data.polygons: p.use_smooth = True

def loft(name, sections, ring_fn, matfn=None, cap=True):
    """sections: list of params; ring_fn(params)->list of (x,z); y from params[0]"""
    bm = bmesh.new(); rings = []
    for s in sections:
        rings.append([bm.verts.new((x, s[0], z)) for x, z in ring_fn(s)])
    n = len(rings[0])
    for i in range(len(rings) - 1):
        for k in range(n):
            if not cap and k == n - 1: continue
            f = bm.faces.new((rings[i][k], rings[i][(k + 1) % n], rings[i + 1][(k + 1) % n], rings[i + 1][k]))
            f.material_index = matfn(i, k) if matfn else 0
    if cap:
        bm.faces.new(list(reversed(rings[0]))).material_index = matfn(-1, -1) if matfn else 0
        bm.faces.new(rings[-1]).material_index = matfn(-2, -2) if matfn else 0
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return mesh_obj(name, bm)

def body_ring(s):
    _, hw, zb, zt = s
    h = zt - zb
    return [(-hw * .9, zb), (-hw, zb + h * .3), (-hw, zb + h * .75), (-hw * .9, zt), (hw * .9, zt), (hw, zb + h * .75), (hw, zb + h * .3), (hw * .9, zb)]

def cab_ring(s):
    _, hb, ht, zb, zt = s
    return [(-hb, zb), (-ht, zt), (ht, zt), (hb, zb)]

def box(name, size, loc, m, bevel=0.0):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts: v.co.x *= size[0]; v.co.y *= size[1]; v.co.z *= size[2]
    ob = mesh_obj(name, bm); ob.location = loc; add_mat(ob, m)
    if bevel: modifier_apply(ob, 'BEVEL', width=bevel, segments=2)
    return ob

def cyl(name, r, depth, loc, m, axis='X', seg=24, bevel=0.0, cap=True):
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=cap, cap_tris=False, segments=seg, radius1=r, radius2=r, depth=depth)
    ob = mesh_obj(name, bm); add_mat(ob, m)
    if axis == 'X': ob.rotation_euler = (0, math.pi / 2, 0)
    elif axis == 'Y': ob.rotation_euler = (math.pi / 2, 0, 0)
    ob.location = loc
    if bevel: modifier_apply(ob, 'BEVEL', width=bevel, segments=3)
    return ob

def tube(name, a, b, r, m, seg=10):
    import mathutils
    a = mathutils.Vector(a); b = mathutils.Vector(b); d = b - a
    ob = cyl(name, r, d.length, (a + b) / 2, m, axis='Z', seg=seg)
    ob.rotation_mode = 'QUATERNION'; ob.rotation_quaternion = d.to_track_quat('Z', 'Y')
    return ob

def join(name, objs):
    for o in bpy.context.selected_objects: o.select_set(False)
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active; ob.name = name; ob.data.name = name
    bpy.context.scene.cursor.location = (0, 0, 0); bpy.ops.object.origin_set(type='ORIGIN_CURSOR')
    return ob

def wheel(name, x, y, wr, tw):
    parts = []
    t = cyl(name + 't', wr, tw, (x, y, wr), 'Tire', seg=28, bevel=.045)
    parts.append(t)
    rim = cyl(name + 'r', wr * .64, tw + .012, (x, y, wr), 'Rim', seg=24)
    parts.append(rim)
    hub = cyl(name + 'h', wr * .2, tw + .03, (x, y, wr), 'Chrome', seg=12)
    parts.append(hub)
    for k in range(5):
        a = k * 2 * math.pi / 5
        s = box(name + 's%d' % k, (.004, wr * .5, .045), (x + math.copysign(tw / 2 + .004, x), y + math.cos(a) * wr * .32, wr + math.sin(a) * wr * .32), 'Black')
        s.rotation_euler = (a + math.pi / 2, 0, 0); parts.append(s)
    return parts

def car(name, L, W, body, cab, wheels_y, wr, cab_mats=None, extra=None):
    hw = W / 2
    b = loft(name + '_body', body, body_ring); add_mat(b, 'Paint')
    modifier_apply(b, 'SUBSURF', levels=2, render_levels=2)
    smooth(b)
    parts = [b]
    if cab:
        nst = len(cab)
        def cm(i, k):
            if cab_mats: return cab_mats(i, k, nst)
            if i < 0: return 1
            if k == 1: return 0 if (i == 1) else 1  # roof between st1 and st2 is paint
            return 1
        c = loft(name + '_cab', cab, cab_ring, cm); add_mat(c, 'Paint', 'Glass')
        modifier_apply(c, 'SUBSURF', levels=2, render_levels=2); smooth(c); parts.append(c)
    zt_front = body[-1][3]; zt_back = body[0][3]
    # wheel wells (black shells) + arch cut
    for y in wheels_y:
        cutter = cyl('cut', wr + .07, W + .4, (0, y, wr), 'Black', seg=28)
        mod = b.modifiers.new('bool', 'BOOLEAN'); mod.object = cutter; mod.operation = 'DIFFERENCE'
        bpy.context.view_layer.objects.active = b; bpy.ops.object.modifier_apply(modifier=mod.name)
        bpy.data.objects.remove(cutter)
        for sx in (-1, 1):
            well = cyl('well', wr + .06, .3, (sx * (hw - .2), y, wr), 'Black', seg=24, cap=False); parts.append(well)
            parts += wheel('w', sx * (hw - .13), y, wr, .22)
    # lights
    yf = body[-1][0]; yr = body[0][0]
    for sx in (-1, 1):
        parts.append(box('hl', (.36, .1, .1), (sx * (hw - .3), yf - .04, zt_front - .07), 'Head', bevel=.02))
        parts.append(box('ind', (.1, .08, .05), (sx * (hw - .08), yf - .07, zt_front - .1), 'Indicator', bevel=.01))
        parts.append(box('tl', (.34, .08, .12), (sx * (hw - .26), yr + .03, zt_back - .1), 'Tail', bevel=.02))
    parts.append(box('grille', (W * .42, .06, .12), (0, yf - .01, zt_front - .2), 'Black', bevel=.01))
    parts.append(box('bumpF', (W * .92, .1, .1), (0, yf + .0, body[-1][2] + .08), 'Black', bevel=.03))
    parts.append(box('bumpR', (W * .92, .1, .1), (0, yr, body[0][2] + .08), 'Black', bevel=.03))
    parts.append(box('plateF', (.33, .02, .16), (0, yf + .03, body[-1][2] + .2), 'Plate'))
    parts.append(box('plateR', (.33, .02, .16), (0, yr - .02, body[0][2] + .3), 'Plate'))
    if cab:
        my = cab[0][0] - .25; mz = cab[0][3] + .1
        for sx in (-1, 1):
            parts.append(box('mir', (.08, .16, .1), (sx * (cab[0][1] + .08), my, mz), 'Paint', bevel=.02))
            parts.append(box('mirB', (.1, .03, .08), (sx * (cab[0][1] + .02), my, mz), 'Black'))
        # door handles / pillars
        for sx in (-1, 1):
            for y in (cab[1][0] - .3, (cab[1][0] + cab[2][0]) / 2 - .3):
                parts.append(box('dh', (.012, .14, .03), (sx * (hw + .005), y, body[2][3] - .12), 'Chrome'))
    if extra: parts += extra()
    ob = join(name, parts)
    return ob

# ---------- cars ----------
car('Car_sedan', 4.5, 1.76,
    [(-2.25, .80, .36, .74), (-2.12, .86, .30, .90), (-1.6, .88, .28, .96), (-0.9, .88, .27, .97), (0.9, .88, .27, .95), (1.5, .88, .28, .88), (2.02, .85, .30, .78), (2.25, .78, .36, .64)],
    [(1.2, .80, .76, .92, .95), (0.42, .79, .67, .92, 1.42), (-0.62, .79, .67, .92, 1.44), (-1.3, .80, .73, .92, .99)],
    [-1.38, 1.38], .33)
car('Car_kei', 3.4, 1.48,
    [(-1.7, .70, .32, .95), (-1.62, .74, .29, 1.0), (-1.0, .74, .28, 1.02), (1.0, .74, .28, 1.0), (1.45, .74, .29, .96), (1.7, .70, .32, .82)],
    [(1.62, .72, .70, .9, 1.0), (0.95, .72, .66, .96, 1.74), (-1.55, .72, .66, .96, 1.76), (-1.68, .72, .68, .96, 1.2)],
    [-1.15, 1.15], .28)
car('Car_suv', 4.6, 1.85,
    [(-2.3, .86, .44, 1.0), (-2.2, .92, .40, 1.1), (-1.0, .93, .38, 1.13), (1.2, .93, .38, 1.12), (1.9, .92, .40, 1.02), (2.3, .86, .44, .86)],
    [(1.45, .84, .80, 1.08, 1.12), (0.65, .83, .72, 1.08, 1.8), (-1.7, .83, .72, 1.08, 1.82), (-2.18, .84, .76, 1.08, 1.3)],
    [-1.45, 1.45], .38)
car('Car_van', 4.7, 1.7,
    [(-2.35, .80, .38, 1.0), (-2.28, .85, .35, 1.02), (1.6, .85, .34, 1.02), (2.1, .84, .36, .98), (2.35, .80, .40, .84)],
    [(2.12, .80, .78, .96, 1.02), (1.35, .80, .74, .98, 1.94), (-2.25, .80, .74, .98, 1.96), (-2.3, .80, .76, .98, 1.5)],
    [-1.5, 1.5], .32)

def truck_extra():
    parts = [box('cargo', (2.2, 5.0, 2.6), (0, -1.1, 1.95), 'Plate', bevel=.03), box('chassis', (1.8, 7.0, .3), (0, -.2, .62), 'Black')]
    parts.append(box('cargoband', (2.22, 5.02, .25), (0, -1.1, 1.0), 'Paint'))
    for y in (-2.6, -1.6):
        for sx in (-1, 1): parts += wheel('tw', sx * .95, y, .48, .3)
    return parts
car('Car_truck', 7.5, 2.2,
    [(1.75, 1.05, .55, 1.4), (2.8, 1.08, .52, 1.45), (3.5, 1.05, .55, 1.2), (3.75, 1.0, .6, 1.0)],
    [(3.6, 1.0, .98, 1.35, 1.45), (3.15, 1.0, .96, 1.36, 2.6), (2.0, 1.0, .96, 1.36, 2.62), (1.78, 1.0, .98, 1.36, 2.0)],
    [2.6], .48, extra=truck_extra)

# ---------- human ----------
def sphere(name, r, loc, scale, m, seg=16):
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=seg // 2 + 2, radius=r)
    ob = mesh_obj(name, bm); ob.location = loc; ob.scale = scale; add_mat(ob, m); smooth(ob); return ob

def limb(name, pivot, segs, mats):
    """segs: list of (length, r0, r1, mat) going down from pivot; returns joined object with origin at pivot"""
    parts = []; z = 0
    for (ln, r0, r1, m) in segs:
        bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=12, radius1=r1, radius2=r0, depth=ln)
        ob = mesh_obj('seg', bm); add_mat(ob, m); ob.location = (0, 0, z - ln / 2); smooth(ob); parts.append(ob)
        parts.append(sphere('jt', r1, (0, 0, z - ln), (1, 1, 1), m, 10)); z -= ln
    return parts, z

def human():
    root = link(bpy.data.objects.new('Human', None))
    # torso: pelvis, waist, ribcage, shoulders, neck, collar (a little anatomy so silhouettes read as people)
    torso = [sphere('pelvis', 1, (0, 0, .95), (.165, .105, .11), 'Bottom'), sphere('waist', 1, (0, 0, 1.08), (.15, .095, .1), 'Top'),
             sphere('chest', 1, (0, .005, 1.25), (.18, .115, .17), 'Top'), sphere('sh', 1, (0, 0, 1.39), (.215, .1, .075), 'Top'),
             cyl('neck', .048, .12, (0, 0, 1.49), 'Skin', axis='Z', seg=10), sphere('collar', 1, (0, 0, 1.445), (.075, .065, .03), 'Top')]
    for sx in (-1, 1): torso.append(sphere('butt', 1, (sx * .07, -.04, .9), (.085, .08, .09), 'Bottom'))
    t = join('Torso', torso); t.parent = root
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=16, radius1=.25, radius2=.16, depth=.42)
    sk = mesh_obj('Skirt', bm); add_mat(sk, 'Bottom'); sk.location = (0, 0, .78); smooth(sk); sk = join('Skirt', [sk]); sk.parent = t
    head = [sphere('hd', 1, (0, 0, 1.62), (.095, .11, .12), 'Skin', 20), sphere('jaw', 1, (0, .025, 1.565), (.075, .08, .06), 'Skin', 14),
            sphere('hair', 1, (0, -.018, 1.665), (.104, .118, .1), 'Hair', 20), sphere('nose', .016, (0, .108, 1.605), (1, 1.2, 1), 'Skin', 8)]
    for sx in (-1, 1):
        head.append(sphere('eye', .011, (sx * .036, .097, 1.635), (1, 1, 1), 'Hair', 8)); head.append(sphere('ear', 1, (sx * .095, 0, 1.615), (.015, .025, .032), 'Skin', 8))
        head.append(sphere('brow', 1, (sx * .037, .1, 1.66), (.022, .008, .006), 'Hair', 6))
    hd = join('Head', head); hd.parent = t
    hl = join('HairLong', [sphere('hl', 1, (0, -.06, 1.53), (.11, .07, .15), 'Hair', 16)]); hl.parent = hd
    for side, sx in (('L', -1), ('R', 1)):
        parts, z = limb('arm', None, [(.28, .05, .042, 'Top')], None)
        parts.append(sphere('delt', 1, (0, 0, -.02), (.06, .06, .07), 'Top', 10))
        a = join('Arm' + side, parts); a.location = (sx * .205, 0, 1.4); a.parent = t
        parts, z2 = limb('fore', None, [(.25, .04, .032, 'Skin')], None)
        parts.append(sphere('hand', 1, (0, .005, z2 - .065), (.028, .042, .07), 'Skin', 10))
        parts.append(sphere('thumb', 1, (sx * -.02, .03, z2 - .04), (.012, .012, .03), 'Skin', 6))
        f = join('ForeArm' + side, parts); f.location = (0, 0, z); f.parent = a
        parts, z = limb('leg', None, [(.43, .078, .058, 'Bottom')], None)
        l = join('Leg' + side, parts); l.location = (sx * .09, 0, .9); l.parent = root
        parts, z2 = limb('shin', None, [(.41, .056, .042, 'Bottom')], None)
        parts.append(box('shoe', (.095, .25, .075), (0, .055, z2 - .03), 'Shoe', bevel=.03))
        parts.append(box('sole', (.1, .26, .02), (0, .055, z2 - .07), 'Black', bevel=.008))
        sh = join('Shin' + side, parts); sh.location = (0, 0, z); sh.parent = l
human()

# ---------- bicycle ----------
def bike():
    root = link(bpy.data.objects.new('Bike', None))
    R = .34
    for nm, y in (('WheelF', .52), ('WheelB', -.52)):
        bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=False, segments=32, radius1=R, radius2=R, depth=.035)
        tire = mesh_obj('tire', bm); add_mat(tire, 'Tire'); tire.rotation_euler = (0, math.pi / 2, 0)
        modifier_apply(tire, 'SOLIDIFY', thickness=.04)
        sp = []
        for k in range(12):
            a = k * math.pi / 6
            sp.append(tube('sp', (0, 0, 0), (0, math.cos(a) * R, math.sin(a) * R), .003, 'Chrome', 4))
        hub = cyl('hub', .03, .08, (0, 0, 0), 'Chrome', seg=10)
        w = join(nm, [tire] + sp + [hub]); w.location = (0, y, R); w.parent = root
    fr = []
    P = {'bb': (0, 0, .3), 'seat': (0, -.12, .85), 'head': (0, .4, .82), 'rear': (0, -.52, R), 'front': (0, .52, R)}
    for a, b in (('bb', 'seat'), ('bb', 'head'), ('seat', 'head'), ('bb', 'rear'), ('seat', 'rear')):
        fr.append(tube('f', P[a], P[b], .02, 'Frame'))
    fr.append(tube('fork', P['head'], P['front'], .016, 'Chrome'))
    fr.append(tube('stem', P['head'], (0, .38, 1.0), .015, 'Chrome'))
    fr.append(tube('bar', (-.27, .36, 1.0), (.27, .36, 1.0), .013, 'Black'))
    fr.append(box('saddle', (.14, .26, .06), (0, -.14, .92), 'Black', bevel=.02))
    fr.append(tube('post', (0, -.12, .85), (0, -.14, .9), .013, 'Chrome'))
    fr.append(box('basket', (.32, .24, .2), (0, .58, .85), 'Chrome'))
    fr.append(box('fender', (.05, .4, .02), (0, -.45, R + .36), 'Frame'))
    j = join('BikeFrame', fr); j.parent = root
    ck = [tube('crank', (0, 0, -.16), (0, 0, .16), .012, 'Chrome'), box('pedL', (.1, .06, .02), (-.09, 0, .16), 'Black'), box('pedR', (.1, .06, .02), (.09, 0, -.16), 'Black'), cyl('ring', .09, .01, (.05, 0, 0), 'Chrome', seg=20)]
    c = join('Crank', ck); c.location = P['bb']; c.parent = root
bike()


# ---------- sport bike (ロードバイク) & motorcycle ----------
def bike_sport():
    root = link(bpy.data.objects.new('BikeSport', None)); R = .35
    for nm, y in (('WheelF', .5), ('WheelB', -.5)):
        bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=False, segments=32, radius1=R, radius2=R, depth=.023)
        tire = mesh_obj('tire', bm); add_mat(tire, 'Tire'); tire.rotation_euler = (0, math.pi / 2, 0); modifier_apply(tire, 'SOLIDIFY', thickness=.025)
        rim = cyl('rim', R - .03, .03, (0, 0, 0), 'Chrome', seg=24); rim.scale = (1, 1, 1)
        bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=False, segments=24, radius1=R - .035, radius2=R - .035, depth=.035)
        dr = mesh_obj('deep', bm); add_mat(dr, 'Black'); dr.rotation_euler = (0, math.pi / 2, 0); modifier_apply(dr, 'SOLIDIFY', thickness=.06)
        hub = cyl('hub', .025, .07, (0, 0, 0), 'Chrome', seg=10)
        sp = [tube('sp', (0, 0, 0), (0, math.cos(k * math.pi / 8) * (R - .09), math.sin(k * math.pi / 8) * (R - .09)), .002, 'Chrome', 4) for k in range(16)]
        w = join(nm, [tire, dr, hub] + sp); w.location = (0, y, R); w.parent = root
    P = {'bb': (0, 0, .29), 'seat': (0, -.16, .78), 'head': (0, .4, .8), 'rear': (0, -.5, R), 'front': (0, .5, R)}
    fr = [tube('f', P[a], P[b], .022 if a == 'bb' else .016, 'Frame') for a, b in (('bb', 'seat'), ('bb', 'head'), ('seat', 'head'), ('bb', 'rear'), ('seat', 'rear'))]
    fr += [tube('fork', P['head'], P['front'], .014, 'Frame'), tube('stem', P['head'], (0, .47, .86), .013, 'Black'), tube('bar', (-.2, .47, .86), (.2, .47, .86), .012, 'Black')]
    for sx in (-1, 1): fr += [tube('drop', (sx * .2, .47, .86), (sx * .2, .55, .78), .012, 'Black'), tube('drop2', (sx * .2, .55, .78), (sx * .2, .5, .72), .012, 'Black')]
    fr += [box('saddle', (.11, .27, .04), (0, -.2, .86), 'Black', bevel=.015), tube('post', (0, -.16, .78), (0, -.19, .85), .012, 'Chrome'), cyl('bottle', .035, .2, (0, .12, .52), 'Indicator', axis='Z', seg=10)]
    j = join('BikeFrame', fr); j.parent = root
    ck = [tube('crank', (0, 0, -.17), (0, 0, .17), .011, 'Chrome'), box('pedL', (.09, .05, .015), (-.08, 0, .17), 'Black'), box('pedR', (.09, .05, .015), (.08, 0, -.17), 'Black'), cyl('ring', .1, .008, (.05, 0, 0), 'Chrome', seg=24)]
    c = join('Crank', ck); c.location = P['bb']; c.parent = root
bike_sport()
def moto():
    root = link(bpy.data.objects.new('Moto', None)); R = .3
    for nm, y in (('WheelF', .7), ('WheelB', -.68)):
        bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=False, segments=32, radius1=R, radius2=R, depth=.11)
        tire = mesh_obj('tire', bm); add_mat(tire, 'Tire'); tire.rotation_euler = (0, math.pi / 2, 0); modifier_apply(tire, 'SOLIDIFY', thickness=.08); smooth(tire)
        rim = cyl('rim', R - .08, .08, (0, 0, 0), 'Rim', seg=20)
        disc = cyl('disc', .14, .01, (.05, 0, 0), 'Chrome', seg=20)
        w = join(nm, [tire, rim, disc]); w.location = (0, y, R); w.parent = root
    b = [box('engine', (.32, .45, .3), (0, .02, .42), 'Black', bevel=.04), box('tank', (.3, .45, .2), (0, .2, .8), 'Frame', bevel=.07),
         box('seat', (.27, .55, .1), (0, -.3, .82), 'Black', bevel=.04), box('tail', (.2, .35, .12), (0, -.62, .82), 'Frame', bevel=.04),
         box('cowl', (.34, .18, .26), (0, .62, .95), 'Frame', bevel=.06), box('screen', (.26, .04, .16), (0, .6, 1.15), 'Glass', bevel=.02),
         box('hl', (.14, .04, .1), (0, .72, .92), 'Head', bevel=.02), box('tl', (.12, .03, .05), (0, -.8, .84), 'Tail', bevel=.01),
         tube('fork', (0, .58, 1.0), (0, .7, R), .028, 'Chrome'), tube('swing', (0, -.05, .42), (0, -.68, R), .03, 'Black'),
         tube('bar', (-.32, .5, 1.06), (.32, .5, 1.06), .016, 'Black'), cyl('muff', .045, .5, (.16, -.4, .45), 'Chrome', axis='Y', seg=12),
         tube('fr1', (0, .58, 1.0), (0, -.1, .7), .03, 'Black')]
    for sx in (-1, 1): b.append(box('mir', (.07, .02, .05), (sx * .3, .5, 1.25), 'Chrome')); b.append(tube('mst', (sx * .26, .5, 1.06), (sx * .3, .5, 1.23), .007, 'Black'))
    j = join('BikeFrame', b); j.parent = root
    c = join('Crank', [box('peg', (.5, .05, .03), (0, 0, 0), 'Black')]); c.location = (0, -.15, .38); c.parent = root
moto()

# ---------- trees / plants ----------
import random
random.seed(7)
def blob(name, r, loc, m, rough=.25, sub=1):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=r)
    for v in bm.verts:
        k = 1 + random.uniform(-rough, rough); v.co *= k
    ob = mesh_obj(name, bm); ob.location = loc; add_mat(ob, m); smooth(ob); return ob
def tree(name, leaf, h=4.5, crown=1.8):
    parts = [cyl('trunk', .13, h * .65, (0, 0, h * .32), 'Bark', axis='Z', seg=10)]
    for k in range(3):
        a = k * 2.1; parts.append(tube('br', (0, 0, h * .5), (math.cos(a) * .7, math.sin(a) * .7, h * .78), .06, 'Bark', 6))
    for k in range(9):
        a = random.uniform(0, 6.28); d = random.uniform(0, crown * .55)
        parts.append(blob('lf', crown * random.uniform(.45, .7), (math.cos(a) * d, math.sin(a) * d, h * .72 + random.uniform(-.3, .9)), random.choice(leaf)))
    ob = join(name, parts); return ob
tree('Tree_street', ['Leaf', 'Leaf2'])
tree('Tree_big', ['Leaf', 'Leaf2'], 6.5, 2.6)
tree('Tree_sakura', ['Sakura', 'Sakura', 'Leaf2'], 4.8, 2.2)
def conifer():
    parts = [cyl('trunk', .12, 1.5, (0, 0, .75), 'Bark', axis='Z', seg=8)]
    for i, (r, z) in enumerate([(1.4, 1.4), (1.15, 2.3), (.9, 3.1), (.6, 3.8), (.35, 4.4)]):
        bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=14, radius1=r, radius2=0.05, depth=1.3)
        for v in bm.verts: v.co.x *= random.uniform(.9, 1.1); v.co.y *= random.uniform(.9, 1.1)
        o = mesh_obj('c', bm); add_mat(o, 'Leaf'); o.location = (0, 0, z); smooth(o); parts.append(o)
    join('Tree_conifer', parts)
conifer()
def shrub():  # 植え込み (sidewalk planter, 4m long)
    parts = [box('planter', (.7, 4.0, .35), (0, 0, .175), 'Curb', bevel=.02), box('soil', (.6, 3.9, .05), (0, 0, .34), 'Soil')]
    for k in range(10):
        parts.append(blob('sh', random.uniform(.32, .45), (random.uniform(-.1, .1), -1.8 + k * .4, .55), random.choice(['Leaf', 'Leaf2']), .2, 1))
    join('Shrub', parts)
shrub()
def bush():
    join('Bush', [blob('b%d' % k, random.uniform(.4, .6), (random.uniform(-.4, .4), random.uniform(-.4, .4), .4), random.choice(['Leaf', 'Leaf2']), .25, 1) for k in range(4)])
bush()


# ---------- street props (自販機・カーブミラー・室外機・のぼり・看板・植木鉢・門柱) ----------
for n, c, me, r in [('VendBody', (.92, .93, .94), .1, .35), ('VendLight', (1, 1, 1), 0, .3), ('VendRed', (.75, .06, .06), .1, .35), ('Orange', (.95, .42, .05), .1, .45),
                    ('MirrorFace', (.9, .9, .9), 1, .03), ('Steel', (.55, .57, .6), .7, .4), ('Nobori', (.85, .1, .08), 0, .9), ('Nobori2', (.1, .3, .75), 0, .9),
                    ('Board', (.12, .14, .13), 0, .8), ('Pot', (.55, .28, .16), 0, .8), ('Block', (.62, .6, .56), 0, .95), ('Can1', (.1, .35, .8), .3, .4), ('Can2', (.85, .75, .1), .3, .4), ('Can3', (.15, .6, .3), .3, .4)]:
    mat(n, c, me, r)
def vending():
    p = [box('body', (.95, .72, 1.83), (0, 0, .915), 'VendBody', bevel=.02), box('top', (.97, .74, .1), (0, 0, 1.83), 'VendRed', bevel=.01),
         box('win', (.8, .02, .9), (0, .36, 1.27), 'Glass'), box('back', (.78, .02, .86), (0, .3, 1.27), 'VendLight'),
         box('slot', (.82, .03, .22), (0, .365, .58), 'Board'), box('out', (.6, .05, .2), (0, .36, .24), 'Black', bevel=.01),
         box('coin', (.12, .02, .2), (.3, .37, .85), 'Steel'), box('btns', (.78, .015, .04), (0, .37, .76), 'VendRed')]
    for row in range(3):
        for k in range(8):
            p.append(cyl('can', .03, .11, (-.33 + k * .094, .33, .93 + row * .3), ['Can1', 'Can2', 'Can3', 'VendRed'][(k + row) % 4], axis='Z', seg=8))
    join('Vending', p)
vending()
def curve_mirror():  # 鏡の中心は高さ 2.35m (停止線の運転席から屋根に隠れない高さ)
    H = 2.35
    p = [cyl('pole', .04, H + .25, (0, 0, (H + .25) / 2), 'Orange', axis='Z', seg=12)]
    rim = cyl('rim', .55, .07, (0, .06, H), 'Orange', axis='Y', seg=36); face = cyl('face', .5, .02, (0, .1, H), 'MirrorFace', axis='Y', seg=36)
    p += [rim, face, box('arm', (.06, .12, .06), (0, .02, H), 'Orange'), box('hood', (1.1, .16, .05), (0, .1, H + .55), 'Orange')]
    p.append(box('plate', (.5, .02, .14), (0, .04, H - .75), 'Plate'))
    join('CurveMirror', p)
curve_mirror()
def ac_unit():
    p = [box('ac', (.8, .3, .58), (0, 0, .38), 'VendBody', bevel=.015), cyl('grill', .2, .02, (-.12, .155, .38), 'Board', axis='Y', seg=24)]
    for k in range(5): p.append(box('bar', (.42, .01, .008), (-.12, .168, .26 + k * .06), 'Steel'))
    p += [box('legL', (.06, .3, .09), (-.3, 0, .045), 'Steel'), box('legR', (.06, .3, .09), (.3, 0, .045), 'Steel'), tube('pipe', (.36, -.05, .45), (.36, -.12, 1.4), .02, 'VendBody', 6)]
    join('ACUnit', p)
ac_unit()
def nobori(mname, nm):
    p = [cyl('pole', .015, 2.6, (0, 0, 1.3), 'Steel', axis='Z', seg=6), box('cloth', (.45, .01, 1.75), (.24, 0, 1.55), mname),
         tube('top', (0, 0, 2.45), (.47, 0, 2.45), .008, 'Steel', 4), box('base', (.3, .3, .22), (0, 0, .11), 'Black', bevel=.03)]
    join(nm, p)
nobori('Nobori', 'Nobori'); nobori('Nobori2', 'Nobori_b')
def a_sign():
    p = []
    for sy in (-1, 1):
        o = box('bd', (.5, .03, .8), (0, sy * .14, .48), 'Board'); o.rotation_euler = (sy * .2, 0, 0); p.append(o)
        o = box('fr', (.56, .04, .86), (0, sy * .15, .48), 'Pot'); o.rotation_euler = (sy * .2, 0, 0); p.append(o)
    join('ASign', p)
a_sign()
def pots():
    p = []
    for k, (x, r) in enumerate([(-.35, .14), (0, .18), (.35, .12)]):
        p.append(cyl('pot', r, r * 1.6, (x, 0, r * .8), 'Pot', axis='Z', seg=14))
        p.append(blob('pl', r * 1.5, (x, 0, r * 1.6 + r * .9), random.choice(['Leaf', 'Leaf2']), .3, 1))
    join('Pots', p)
pots()
def gate():
    p = [box('pillar', (.4, .4, 1.3), (0, 0, .65), 'Block', bevel=.01), box('cap', (.46, .46, .06), (0, 0, 1.33), 'Curb'),
         box('post', (.3, .1, .28), (0, .23, .95), 'Board', bevel=.01), box('plate', (.24, .015, .08), (0, .205, 1.18), 'Plate'),
         box('lamp', (.12, .06, .12), (0, .22, 1.24), 'VendLight')]
    join('Gate', p)
gate()

bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', use_selection=False, export_apply=True, export_yup=True)
print('exported', out)
# アーティファクト配信用に、バッファを埋め込んだ glTF(JSON) も書き出す (models.json)
import json, struct, base64, os
b = open(out, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n])
o = 20 + n; bn = struct.unpack('<I', b[o:o + 4])[0]; binc = b[o + 8:o + 8 + bn]
j['buffers'][0]['uri'] = 'data:application/octet-stream;base64,' + base64.b64encode(binc).decode()
open(os.path.splitext(out)[0] + '.json', 'w').write(json.dumps(j, separators=(',', ':')))
