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

def car(name, L, W, body, cab, wheels_y, wr, cab_mats=None, extra=None, hlz=None, tlz=None, detail=True):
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
        hz = hlz if hlz else zt_front - .07; tz = tlz if tlz else zt_back - .1
        parts.append(box('hlh', (.4, .09, .13), (sx * (hw - .3), yf - .05, hz), 'Black', bevel=.03))
        parts.append(box('hl', (.34, .1, .09), (sx * (hw - .3), yf - .04, hz + .005), 'Head', bevel=.025))
        parts.append(cyl('proj', .035, .03, (sx * (hw - .22), yf + .01, hz), 'Chrome', axis='Y', seg=12))
        parts.append(box('drl', (.3, .1, .015), (sx * (hw - .31), yf - .035, hz - .05), 'Head'))
        parts.append(box('ind', (.1, .08, .05), (sx * (hw - .08), yf - .07, hz - .03), 'Indicator', bevel=.01))
        parts.append(box('tl', (.34, .08, .12), (sx * (hw - .26), yr + .03, tz), 'Tail', bevel=.02))
        parts.append(box('tlr', (.1, .085, .05), (sx * (hw - .36), yr + .025, tz - .02), 'Head', bevel=.01))
        parts.append(box('refl', (.16, .03, .035), (sx * (hw - .25), yr - .01, body[0][2] + .14), 'Tail'))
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
    if cab and detail:
        nst = len(cab)
        for sx in (-1, 1):  # ウエストモール (窓下のクロームライン)
            parts.append(tube('belt', (sx * (cab[0][1] + .01), cab[0][0] - .05, cab[0][3] + .01), (sx * (cab[-1][1] + .01), cab[-1][0] + .05, cab[-1][3] + .01), .012, 'Chrome', 6))
        # ワイパー
        for sx in (-.35, .25): parts.append(tube('wip', (sx * W * .5, cab[0][0] - .02, cab[0][4] + .02), (sx * W * .5 + .45, cab[0][0] - .18, cab[0][4] + .2), .008, 'Black', 4))
        parts.append(box('hmsl', (.3, .03, .03), (0, cab[-1][0] - .02, cab[-1][4] - .03), 'Tail'))
    if detail:
        for sx in (-1, 1):  # ドアの継ぎ目 + サイドシル
            for y in [cab[0][0] - .05, (cab[1][0] + cab[2][0]) / 2 + .05] if cab else []:
                parts.append(box('seam', (.006, .008, (body[2][3] - body[2][2]) * .8), (sx * (hw + .002), y, (body[2][3] + body[2][2]) / 2 + .02), 'Black'))
            if len(wheels_y) > 1: parts.append(box('sill', (.05, (wheels_y[-1] - wheels_y[0]) - wr * 2.3, .08), (sx * (hw - .02), (wheels_y[-1] + wheels_y[0]) / 2, body[2][2] + .06), 'Black', bevel=.02))
        parts.append(cyl('exh', .035, .14, (-hw * .55, yr + .02, body[0][2] + .02), 'Chrome', axis='Y', seg=12))
        parts.append(box('lip', (W * .8, .12, .03), (0, yf - .03, body[-1][2] + .0), 'Black', bevel=.01))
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


mat('Steel', (.75, .76, .78), .9, .25); mat('Amber', (1.0, .55, .05), .1, .3); mat('Leaf3', (.1, .24, .08), 0, .9)
def cabover(W, yF, cabL=1.75, zb=1.0, cabH=1.95, wrF=.48):
    """日本のキャブオーバー型トラックの運転台 (平らな顔・大きな窓・ミラー・ステップ)"""
    hw = W / 2; yc = yF - cabL / 2; zt = zb + cabH
    p = [box('cab', (W, cabL, cabH), (0, yc, zb + cabH / 2), 'Paint', bevel=.1),
         box('ws', (W * .88, .05, cabH * .42), (0, yF + .01, zb + cabH * .7), 'Glass', bevel=.02),
         box('wsf', (W * .92, .03, .08), (0, yF + .02, zb + cabH * .47), 'Black'),
         box('grille', (W * .7, .05, cabH * .2), (0, yF + .02, zb + cabH * .27), 'Black', bevel=.01),
         box('bump', (W + .04, .22, .32), (0, yF + .06, zb - .1), 'Steel', bevel=.04),
         box('under', (W * .95, .2, .45), (0, yF - .05, zb - .45), 'Black'),
         box('defl', (W * .96, cabL * .6, .4), (0, yc - .12, zt + .18), 'Paint', bevel=.12),
         box('visor', (W * .9, .25, .05), (0, yF + .05, zt - .02), 'Black')]
    for k in range(4): p.append(box('gbar', (W * .66, .055, .02), (0, yF + .03, zb + cabH * .2 + k * .07), 'Steel'))
    for sx in (-1, 1):
        p += [box('sw', (.04, cabL * .5, cabH * .34), (sx * (hw + .005), yF - cabL * .4, zb + cabH * .7), 'Glass'),
              box('hl', (.38, .06, .2), (sx * (hw - .3), yF + .05, zb + .05), 'Head', bevel=.02), box('ind', (.14, .06, .1), (sx * (hw - .07), yF + .05, zb + .05), 'Indicator'),
              box('step1', (.14, .45, .05), (sx * (hw - .05), yF - .75, zb - .35), 'Black'), box('step2', (.12, .45, .05), (sx * (hw - .05), yF - .75, zb - .05), 'Steel'),
              box('dseam', (.006, .01, cabH * .9), (sx * (hw + .004), yF - cabL * .78, zb + cabH * .47), 'Black'),
              box('dh', (.02, .16, .04), (sx * (hw + .01), yF - cabL * .7, zb + cabH * .45), 'Chrome'),
              tube('marm', (sx * hw, yF - .2, zb + cabH * .82), (sx * (hw + .32), yF + .05, zb + cabH * .82), .02, 'Black', 6),
              box('mir', (.07, .14, .42), (sx * (hw + .34), yF + .05, zb + cabH * .68), 'Black', bevel=.02),
              box('mirU', (.06, .2, .14), (sx * (hw + .2), yF + .18, zb + cabH * .45), 'Black', bevel=.02),
              box('well', (.3, wrF * 2.4, wrF * 1.2), (sx * (hw - .15), yF - .55, wrF * 1.25), 'Black')]
    p.append(box('mlamp', (.5, .06, .06), (0, yF + .03, zt - .1), 'Amber'))
    return p

def heavy_wheels(W, ys, wr, dual):
    p = []
    for y in ys:
        for sx in (-1, 1):
            p += wheel('w', sx * (W / 2 - .18), y, wr, .28)
            if dual and y < 0: p += wheel('w2', sx * (W / 2 - .48), y, wr, .26)
    return p

def chassis(W, y0, y1, h=.75):
    p = [box('frame', (W * .6, y1 - y0, .25), (0, (y0 + y1) / 2, h), 'Black')]
    for sx in (-1, 1):
        p += [tube('guard', (sx * (W / 2 - .04), y0 + 1.0, .65), (sx * (W / 2 - .04), y1 - 2.4, .65), .025, 'Steel', 6),
              tube('guard2', (sx * (W / 2 - .04), y0 + 1.0, .45), (sx * (W / 2 - .04), y1 - 2.4, .45), .025, 'Steel', 6)]
    p += [cyl('fuel', .26, .9, (-W / 2 + .3, y1 - 2.8, .62), 'Steel', axis='Y', seg=16), box('batt', (.4, .6, .35), (W / 2 - .3, y1 - 2.8, .6), 'Black')]
    return p

def rear_lights(W, y, z=.75):
    p = [box('urb', (W * .9, .1, .12), (0, y - .05, .5), 'Black')]
    for sx in (-1, 1): p += [box('tl', (.32, .06, .14), (sx * (W / 2 - .3), y - .03, z), 'Tail', bevel=.01), box('tlr', (.12, .07, .1), (sx * (W / 2 - .55), y - .03, z), 'Head'),
                             box('flap', (.4, .02, .4), (sx * (W / 2 - .33), y + .2, .35), 'Black')]
    return p

def heavy(name, L, W, body_fn, ys, wr=.48, dual=True, cabL=1.75):
    yF = L / 2
    parts = cabover(W, yF, cabL, wrF=wr) + chassis(W, -L / 2, yF - .2) + heavy_wheels(W, ys, wr, dual) + body_fn(W, yF - cabL - .1, -L / 2)
    join(name, parts)

def box_body(W, y1, y0):  # 箱車 (アルミバン)
    Lb = y1 - y0; yc = (y0 + y1) / 2; p = [box('cargo', (W + .1, Lb, 2.5), (0, yc, 2.25), 'Plate', bevel=.03)]
    for k in range(int(Lb / .6)): p += [box('rib', (W + .13, .04, 2.48), (0, y0 + .3 + k * .6, 2.25), 'Steel')]
    p += [box('band', (W + .14, Lb, .22), (0, yc, 1.15), 'Paint'), box('roofr', (W + .14, Lb, .06), (0, yc, 3.5), 'Steel'),
          box('door', (.02, .02, 2.3), (0, y0 - .06, 2.25), 'Black')]
    for sx in (-.3, .3): p.append(tube('lock', (sx, y0 - .07, 1.3), (sx, y0 - .07, 3.2), .015, 'Chrome', 6))
    return p + rear_lights(W, y0)
def dump_body(W, y1, y0):  # ダンプ
    Lb = y1 - y0; yc = (y0 + y1) / 2; zf = 1.25
    p = [box('floor', (W, Lb, .12), (0, yc, zf), 'Paint'), box('wF', (W, .1, 1.0), (0, y1 - .05, zf + .5), 'Paint'), box('wB', (W, .1, .9), (0, y0 + .05, zf + .45), 'Paint'),
         box('prot', (W * .9, .9, .08), (0, y1 + .4, zf + 1.15), 'Paint'), box('sub', (W * .7, Lb, .3), (0, yc, zf - .2), 'Black'), cyl('hyd', .1, .8, (0, y1 - .4, zf - .1), 'Chrome', axis='Z', seg=10)]
    for sx in (-1, 1): p += [box('wS', (.1, Lb, .9), (sx * (W / 2 - .05), yc, zf + .45), 'Paint', bevel=.02), box('rim', (.14, Lb + .1, .08), (sx * (W / 2 - .05), yc, zf + .92), 'Steel')]
    for k in range(4): p += [box('rb', (W + .04, .08, .85), (0, y0 + .5 + k * (Lb - 1) / 3, zf + .45), 'Paint')]
    p += [box('load', (W * .85, Lb * .8, .5), (0, yc, zf + .65), 'Soil')]
    return p + rear_lights(W, y0, .9)
def tank_body(W, y1, y0):  # タンクローリー
    Lb = y1 - y0; yc = (y0 + y1) / 2; zc = 2.05; r = 1.0
    t = cyl('tank', r, Lb - .4, (0, yc, zc), 'Steel', axis='Y', seg=32); t.scale = (1.12, 1, .95)
    p = [t]
    for e in (y0 + .2, y1 - .2):
        sp = sphere('cap', 1, (0, e, zc), (1.12 * r, .3, .95 * r), 'Steel', 24); p.append(sp)
    p += [box('walk', (.5, Lb - .8, .04), (0, yc, zc + .97), 'Black'), box('sub', (W * .7, Lb, .35), (0, yc, 1.05), 'Black'),
          box('stripe', (.02, Lb - .6, .18), (W * .56, yc, zc), 'Amber'), box('stripe2', (.02, Lb - .6, .18), (-W * .56, yc, zc), 'Amber'),
          box('kiken', (.5, .02, .3), (0, y0 - .14, zc + .3), 'Black'), box('kikenY', (.42, .025, .22), (0, y0 - .15, zc + .3), 'Amber')]
    for k in range(3): p += [cyl('hatch', .22, .1, (0, y0 + 1.2 + k * (Lb - 2.4) / 2, zc + 1.0), 'Steel', axis='Z', seg=14)]
    for z in range(6): p.append(box('lad', (.3, .03, .03), (0, y0 - .02, 1.2 + z * .3), 'Steel'))
    for k in range(4): p.append(box('band', (W * 1.0, .06, .1), (0, y0 + .5 + k * (Lb - 1) / 3, 1.25), 'Black'))
    return p + rear_lights(W, y0)
def tow_body(W, y1, y0):  # レッカー車 (積載ブーム + リフト)
    Lb = y1 - y0; yc = (y0 + y1) / 2
    p = [box('deck', (W, Lb, .15), (0, yc, 1.2), 'Black'), box('rail', (.08, Lb, .25), (W / 2 - .04, yc, 1.4), 'Paint'), box('rail2', (.08, Lb, .25), (-W / 2 + .04, yc, 1.4), 'Paint'),
         box('tbox', (W, 1.0, 1.0), (0, y1 - .5, 1.8), 'Paint', bevel=.04), box('base', (.7, .7, .5), (0, y0 + 1.5, 1.5), 'Paint'),
         tube('boom', (0, y0 + 1.5, 1.7), (0, y0 - .3, 3.0), .12, 'Paint', 8), tube('boom2', (0, y0 - .3, 3.0), (0, y0 - .7, 3.1), .09, 'Steel', 8),
         tube('cable', (0, y0 - .7, 3.05), (0, y0 - .7, 1.2), .012, 'Black', 4), box('hook', (.1, .06, .16), (0, y0 - .7, 1.15), 'Steel'),
         tube('lift', (0, y0 + .4, .65), (0, y0 - 1.0, .45), .07, 'Black', 8), box('lbar', (1.6, .14, .1), (0, y0 - 1.05, .45), 'Amber'),
         tube('ram', (0, y0 + 1.3, 1.3), (0, y0 + .1, 2.55), .06, 'Chrome', 8)]
    for sx in (-1, 1): p += [box('lfork', (.12, .5, .08), (sx * .55, y0 - 1.25, .42), 'Black'), box('wcone', (.12, .3, .3), (sx * (W / 2 - .05), y1 - .5, 2.45), 'Amber')]
    return p + rear_lights(W, y0, .9)
def tow_roof():
    return []


# ---- 追加車種 ----
car('Car_hatch', 3.95, 1.70,
    [(-1.97, .80, .34, .92), (-1.9, .84, .30, .96), (-1.0, .85, .28, .97), (0.9, .85, .28, .94), (1.55, .84, .30, .84), (1.97, .78, .36, .68)],
    [(1.15, .78, .72, .93, .96), (0.3, .77, .64, .93, 1.50), (-1.55, .77, .64, .93, 1.48), (-1.88, .78, .72, .93, 1.05)],
    [-1.25, 1.25], .31)
def minivan_extra():
    return [tube('slide', (sx * .855, -1.6, 1.0), (sx * .855, .35, 1.0), .012, 'Black', 6) for sx in (-1, 1)] + \
           [box('rspoil', (1.4, .25, .05), (0, -2.2, 1.72), 'Paint', bevel=.02)]
car('Car_minivan', 4.75, 1.70,
    [(-2.37, .80, .36, 1.0), (-2.3, .85, .32, 1.04), (1.4, .85, .32, 1.04), (2.05, .84, .34, .95), (2.37, .78, .38, .78)],
    [(2.0, .80, .76, 1.0, 1.03), (1.0, .80, .70, 1.0, 1.85), (-2.2, .80, .70, 1.0, 1.87), (-2.32, .80, .74, 1.0, 1.4)],
    [-1.45, 1.45], .32, extra=minivan_extra)
def sports_extra():
    p = [box('wing', (1.5, .3, .03), (0, -2.0, 1.05), 'Paint', bevel=.01)]
    for sx in (-1, 1): p += [box('wst', (.03, .1, .16), (sx * .55, -2.0, .95), 'Black'), cyl('exh2', .045, .14, (sx * .3, -2.21, .3), 'Chrome', axis='Y', seg=12),
                             box('vent', (.25, .05, .1), (sx * .55, 2.15, .4), 'Black', bevel=.02), box('scoop', (.35, .5, .03), (sx * .25, 1.2, .9), 'Black')]
    p.append(box('diff', (1.2, .08, .1), (0, -2.18, .3), 'Black', bevel=.02))
    return p
car('Car_sports', 4.4, 1.82,
    [(-2.2, .86, .30, .78), (-2.1, .91, .26, .86), (-1.2, .91, .24, .88), (0.9, .91, .24, .84), (1.6, .90, .25, .72), (2.2, .82, .28, .55)],
    [(0.9, .80, .74, .84, .86), (0.0, .78, .62, .84, 1.22), (-0.8, .78, .62, .84, 1.22), (-1.85, .82, .76, .84, .88)],
    [-1.35, 1.35], .33, extra=sports_extra, hlz=.62)
def ktruck_extra():
    p = [box('bed', (1.42, 1.95, .06), (0, -.8, .72), 'Black'), box('frame', (1.0, 3.2, .16), (0, 0, .55), 'Black'),
         box('gateB', (1.44, .04, .3), (0, -1.76, .9), 'Paint', bevel=.01), box('guard', (1.3, .05, .05), (0, .2, 1.75), 'Black')]
    for sx in (-1, 1):
        p.append(box('gateS', (.04, 1.95, .3), (sx * .72, -.8, .9), 'Paint', bevel=.01))
        p.append(box('tl2', (.12, .06, .14), (sx * .62, -1.79, .72), 'Tail'))
    for k in range(5): p.append(tube('gbar', (-.6 + k * .3, .2, 1.05), (-.6 + k * .3, .2, 1.75), .01, 'Chrome', 4))
    return p
car('Car_ktruck', 3.39, 1.47,
    [(0.2, .72, .33, 1.0), (0.3, .74, .30, 1.02), (1.5, .74, .30, 1.0), (1.7, .70, .34, .85)],
    [(1.62, .72, .70, .98, 1.0), (1.3, .72, .66, .98, 1.78), (0.32, .72, .66, .98, 1.78), (0.25, .72, .68, .98, 1.2)],
    [-1.0, 1.05], .27, extra=ktruck_extra, tlz=.72, detail=False)
def taxi_extra():
    return [box('andon', (.45, .18, .16), (0, -.1, 1.53), 'Head', bevel=.04), box('andonB', (.5, .22, .03), (0, -.1, 1.45), 'Black'),
            box('kuusha', (.22, .03, .07), (.45, 1.15, 1.0), 'Tail'), box('stripe', (1.79, 2.6, .05), (0, -.2, .72), 'Black')]
car('Car_taxi', 4.7, 1.70,
    [(-2.35, .78, .36, .76), (-2.22, .84, .30, .92), (-1.6, .85, .28, .97), (-0.9, .85, .27, .98), (0.9, .85, .27, .96), (1.5, .85, .28, .88), (2.1, .82, .30, .78), (2.35, .76, .36, .64)],
    [(1.25, .78, .74, .93, .96), (0.45, .77, .66, .93, 1.45), (-0.65, .77, .66, .93, 1.46), (-1.38, .78, .72, .93, 1.0)],
    [-1.4, 1.4], .32, extra=taxi_extra)
def bus_extra():
    p = []
    for sx in (-1, 1):
        p.append(box('bwin', (.02, 8.6, 1.05), (sx * 1.25, -.35, 1.95), 'Glass'))
        for k in range(9): p.append(box('bpil', (.03, .08, 1.06), (sx * 1.262, -4.6 + k * 1.05, 1.95), 'Black'))
        p.append(box('bstripe', (.02, 10.3, .14), (sx * 1.252, 0, 1.25), 'Indicator'))
        p.append(box('bmir', (.06, .1, .32), (sx * 1.45, 5.15, 2.25), 'Black')); p.append(tube('bmarm', (sx * 1.24, 5.2, 2.6), (sx * 1.45, 5.15, 2.4), .02, 'Black', 6))
    p += [box('bwsh', (2.3, .02, 1.45), (0, 5.26, 1.85), 'Glass'), box('bdest', (1.7, .03, .26), (0, 5.27, 2.75), 'Head'), box('brear', (1.8, .02, .7), (0, -5.27, 2.2), 'Glass'),
          box('bdoor', (.03, 1.0, 1.95), (-1.255, 4.0, 1.3), 'Glass'), box('bdoor2', (.03, 1.0, 1.95), (-1.255, -.6, 1.3), 'Glass'), box('bac', (1.6, 2.4, .25), (0, -1.0, 3.12), 'Plate', bevel=.05),
          box('bgr', (1.4, .04, .3), (0, 5.27, .7), 'Black')]
    return p
car('Car_bus', 10.5, 2.49,
    [(-5.25, 1.2, .35, 2.95), (-5.15, 1.245, .32, 3.02), (-4.7, 1.245, .32, 3.05), (4.6, 1.245, .32, 3.05), (5.12, 1.245, .32, 3.0), (5.25, 1.2, .36, 2.9)],
    None, [-3.0, 2.95], .5, extra=bus_extra, hlz=.68, tlz=.9, detail=False)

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

def zloft(name, secs, matfn, seg=16, sub=1):
    """secs: (z, rx, ry, yoff) ellipse rings stacked in z"""
    bm = bmesh.new(); rings = []
    for (z, rx, ry, yo) in secs:
        rings.append([bm.verts.new((math.cos(t) * rx, yo + math.sin(t) * ry, z)) for t in [2 * math.pi * k / seg for k in range(seg)]])
    for i in range(len(rings) - 1):
        for k in range(seg):
            f = bm.faces.new((rings[i][k], rings[i][(k + 1) % seg], rings[i + 1][(k + 1) % seg], rings[i + 1][k])); f.material_index = matfn(i)
    bm.faces.new(list(reversed(rings[0]))).material_index = matfn(0); bm.faces.new(rings[-1]).material_index = matfn(len(rings) - 2)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = mesh_obj(name, bm)
    if sub: modifier_apply(ob, 'SUBSURF', levels=sub, render_levels=sub)
    smooth(ob); return ob

for n, c in [('Mask', (.95, .95, .95)), ('Bag', (.25, .18, .12)), ('Lip', (.7, .4, .38)), ('EyeW', (.92, .92, .9)), ('Randoseru', (.6, .05, .05))]: mat(n, c, 0, .5)

def human():
    root = link(bpy.data.objects.new('Human', None))
    # 胴体: 骨盤〜胸郭〜肩までを楕円断面で滑らかにつなぐ (上半身は Top、腰から下は Bottom)
    secs = [(.80, .150, .100, -.01), (.88, .168, .110, -.015), (.96, .166, .106, -.005), (1.03, .148, .095, 0), (1.10, .150, .100, .005),
            (1.20, .172, .112, .01), (1.30, .186, .115, .008), (1.38, .19, .1, -.005), (1.43, .15, .085, -.01), (1.465, .07, .06, -.005)]
    t0 = zloft('torsoMain', secs, lambda i: 1 if i < 2 else 0); add_mat(t0, 'Top', 'Bottom')
    torso = [t0, cyl('neck', .05, .13, (0, -.005, 1.5), 'Skin', axis='Z', seg=12), sphere('trap', 1, (0, -.02, 1.44), (.13, .06, .04), 'Top', 12),
             cyl('belt', .158, .035, (0, -.008, 1.0), 'Black', axis='Z', seg=20), sphere('collar', 1, (0, .02, 1.455), (.07, .06, .025), 'Top', 10)]
    for sx in (-1, 1): torso += [sphere('butt', 1, (sx * .068, -.045, .86), (.085, .08, .09), 'Bottom'), box('pocket', (.004, .1, .12), (sx * .168, 0, .9), 'Bottom')]
    t = join('Torso', torso); t.parent = root
    sk = zloft('Skirt', [(.56, .23, .2, 0), (.7, .2, .16, 0), (.86, .165, .115, -.01), (.98, .158, .102, -.005)], lambda i: 0, 16, 1); add_mat(sk, 'Bottom')
    sk = join('Skirt', [sk]); sk.parent = t
    # ジャケットの裾 (上着を着ている人用)
    jk = zloft('Jacket', [(.84, .185, .13, -.005), (1.0, .172, .118, 0), (1.2, .185, .124, .01), (1.38, .2, .112, -.005), (1.44, .14, .09, -.01)], lambda i: 0, 16, 1); add_mat(jk, 'Top')
    jk = join('Jacket', [jk, box('zip', (.01, .004, .55), (0, .123, 1.12), 'Black')]); jk.parent = t
    # 頭: 頭蓋+あご+頬、目 (白目+黒目)、鼻、唇、耳、眉
    head = [sphere('hd', 1, (0, -.005, 1.625), (.092, .108, .118), 'Skin', 24), sphere('jaw', 1, (0, .028, 1.565), (.072, .075, .058), 'Skin', 16),
            sphere('chin', 1, (0, .062, 1.535), (.032, .025, .025), 'Skin', 10), sphere('nose', 1, (0, .1, 1.598), (.016, .022, .026), 'Skin', 10),
            sphere('lip', 1, (0, .087, 1.556), (.024, .01, .008), 'Lip', 8)]
    for sx in (-1, 1):
        head += [sphere('cheek', 1, (sx * .048, .07, 1.59), (.032, .028, .028), 'Skin', 10), sphere('eyeW', 1, (sx * .035, .088, 1.628), (.014, .008, .009), 'EyeW', 10),
                 sphere('iris', .0065, (sx * .035, .095, 1.628), (1, .6, 1), 'Hair', 8), sphere('ear', 1, (sx * .093, -.005, 1.612), (.014, .026, .033), 'Skin', 8),
                 sphere('brow', 1, (sx * .036, .094, 1.65), (.022, .007, .005), 'Hair', 6), sphere('lid', 1, (sx * .035, .09, 1.636), (.016, .007, .004), 'Skin', 8)]
    hd = join('Head', head); hd.parent = t
    # 髪型 (ゲーム側でどれか1つ表示)
    hs = join('Hair', [sphere('hs', 1, (0, -.016, 1.665), (.1, .116, .098), 'Hair', 20), sphere('fr', 1, (0, .06, 1.69), (.08, .05, .035), 'Hair', 12)]); hs.parent = hd
    hl = join('HairLong', [sphere('hl', 1, (0, -.06, 1.52), (.11, .07, .16), 'Hair', 16)]); hl.parent = hd
    hb = join('HairBob', [sphere('hb', 1, (0, -.02, 1.6), (.112, .12, .1), 'Hair', 16)]); hb.parent = hd
    bn = join('HairBun', [sphere('bun', 1, (0, -.1, 1.7), (.05, .05, .05), 'Hair', 12)]); bn.parent = hd
    cp = join('Cap', [sphere('cap', 1, (0, -.01, 1.7), (.104, .118, .07), 'Bag', 16), box('visor', (.16, .1, .012), (0, .12, 1.69), 'Bag', bevel=.005)]); cp.parent = hd
    gl = [tube('br', (-.07, .1, 1.632), (.07, .1, 1.632), .003, 'Black', 4)]
    for sx in (-1, 1): gl += [cyl('lens', .019, .004, (sx * .036, .103, 1.628), 'Black', axis='Y', seg=12), tube('tm', (sx * .07, .1, 1.632), (sx * .093, -.03, 1.63), .003, 'Black', 4)]
    gls = join('Glasses', gl); gls.parent = hd
    mk = join('Mask', [sphere('mk', 1, (0, .07, 1.565), (.07, .04, .045), 'Mask', 12)] + [tube('mks', (sx * .06, .06, 1.57), (sx * .09, 0, 1.61), .002, 'Mask', 4) for sx in (-1, 1)]); mk.parent = hd
    # 鞄類
    sb = join('ShoulderBag', [box('bag', (.08, .28, .22), (.2, .02, .95), 'Bag', bevel=.03), tube('strap', (.2, .02, 1.06), (-.12, .0, 1.44), .012, 'Bag', 4)]); sb.parent = t
    bp = join('Backpack', [box('bp', (.3, .14, .4), (0, -.17, 1.2), 'Bag', bevel=.05)] + [tube('bps', (sx * .1, -.1, 1.4), (sx * .11, .1, 1.1), .012, 'Bag', 4) for sx in (-1, 1)]); bp.parent = t
    rd = join('Randoseru', [box('rd', (.26, .16, .3), (0, -.18, 1.22), 'Randoseru', bevel=.04), box('rdf', (.27, .04, .2), (0, -.27, 1.27), 'Randoseru', bevel=.03),
                            box('rdc', (.06, .01, .04), (0, -.29, 1.17), 'Chrome')] + [tube('rds', (sx * .09, -.1, 1.4), (sx * .1, .1, 1.1), .014, 'Randoseru', 4) for sx in (-1, 1)]); rd.parent = t
    for side, sx in (('L', -1), ('R', 1)):
        parts, z = limb('arm', None, [(.28, .052, .042, 'Top')], None)
        parts.append(sphere('delt', 1, (0, 0, -.025), (.062, .06, .075), 'Top', 10))
        a = join('Arm' + side, parts); a.location = (sx * .205, 0, 1.4); a.parent = t
        parts, z2 = limb('fore', None, [(.25, .04, .03, 'Skin')], None)
        hz = z2 - .055
        parts += [sphere('palm', 1, (0, .004, hz), (.024, .042, .05), 'Skin', 10), sphere('fing', 1, (0, .012, hz - .055), (.021, .036, .04), 'Skin', 10),
                  sphere('thumb', 1, (sx * -.018, .032, hz + .005), (.011, .011, .03), 'Skin', 6)]
        f = join('ForeArm' + side, parts); f.location = (0, 0, z); f.parent = a
        sl = join('Sleeve' + side, [cyl('slv', .045, .2, (0, 0, -.1), 'Top', axis='Z', seg=12)]); sl.parent = f
        if side == 'R':
            cn = join('Cane', [tube('cane', (0, .06, hz - .02), (0, .1, hz - .86), .012, 'Bark', 6), tube('caneh', (0, .0, hz - .01), (0, .1, hz - .02), .014, 'Bark', 6)]); cn.parent = f
            ph = join('Phone', [box('ph', (.072, .01, .15), (0, .04, hz - .02), 'Black', bevel=.006)]); ph.parent = f
        parts, z = limb('leg', None, [(.43, .08, .058, 'Bottom')], None)
        parts.append(sphere('hip', 1, (0, 0, -.03), (.085, .085, .09), 'Bottom', 10))
        l = join('Leg' + side, parts); l.location = (sx * .09, 0, .9); l.parent = root
        parts, z2 = limb('shin', None, [(.41, .057, .04, 'Bottom')], None)
        parts.append(sphere('calf', 1, (0, -.02, -.12), (.055, .058, .1), 'Bottom', 10))
        parts.append(box('shoe', (.095, .24, .075), (0, .05, z2 - .03), 'Shoe', bevel=.03))
        parts.append(sphere('toe', 1, (0, .16, z2 - .045), (.048, .045, .035), 'Shoe', 10))
        parts.append(box('sole', (.1, .28, .02), (0, .06, z2 - .07), 'Black', bevel=.008))
        sh = join('Shin' + side, parts); sh.location = (0, 0, z); sh.parent = l
human()
heavy('Car_truck', 7.5, 2.2, box_body, [2.6, -2.3])
heavy('Car_dump', 6.6, 2.3, dump_body, [2.15, -1.4, -2.45])
heavy('Car_tanker', 8.5, 2.3, tank_body, [3.1, -2.6, -3.6])
heavy('Car_tow', 7.2, 2.2, tow_body, [2.45, -2.4])
# レッカー車の屋根の回転灯 (別オブジェクトにせず後から足す)
_t = bpy.data.objects['Car_tow']; _lb = box('lbarr', (1.3, .3, .14), (0, 3.6 - .9, 1.0 + 1.95 + .45), 'Amber', bevel=.04); join('Car_tow', [_t, _lb])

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

def scooter():  # 原付スクーター (配達ボックス付き)
    root = link(bpy.data.objects.new('Scooter', None)); R = .24
    for nm, y in (('WheelF', .6), ('WheelB', -.55)):
        bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=False, segments=28, radius1=R, radius2=R, depth=.09)
        tire = mesh_obj('tire', bm); add_mat(tire, 'Tire'); tire.rotation_euler = (0, math.pi / 2, 0); modifier_apply(tire, 'SOLIDIFY', thickness=.07); smooth(tire)
        rim = cyl('rim', R - .07, .07, (0, 0, 0), 'Rim', seg=18)
        w = join(nm, [tire, rim]); w.location = (0, y, R); w.parent = root
    b = [box('floor', (.3, .5, .06), (0, .05, .3), 'Black', bevel=.02), box('body', (.34, .62, .34), (0, -.38, .55), 'Frame', bevel=.1),
         box('seat', (.28, .55, .09), (0, -.35, .77), 'Black', bevel=.04), box('legsh', (.36, .12, .55), (0, .42, .6), 'Frame', bevel=.06),
         box('apron', (.3, .25, .2), (0, .55, .4), 'Frame', bevel=.06), box('hcov', (.4, .16, .12), (0, .5, 1.0), 'Frame', bevel=.05),
         box('hl', (.13, .04, .07), (0, .59, 1.0), 'Head', bevel=.02), box('tl', (.14, .03, .05), (0, -.72, .66), 'Tail', bevel=.01),
         tube('fork', (0, .5, .9), (0, .6, R), .025, 'Chrome'), tube('bar', (-.33, .47, 1.03), (.33, .47, 1.03), .014, 'Black'),
         cyl('muff', .04, .35, (.14, -.45, .3), 'Chrome', axis='Y', seg=10), box('rack', (.3, .32, .02), (0, -.72, .84), 'Chrome'),
         box('dbox', (.42, .4, .38), (0, -.72, 1.05), 'Plate', bevel=.03), box('dboxs', (.43, .41, .06), (0, -.72, 1.0), 'Frame')]
    for sx in (-1, 1): b += [box('mir', (.06, .02, .05), (sx * .27, .46, 1.24), 'Chrome'), tube('mst', (sx * .24, .47, 1.03), (sx * .27, .46, 1.22), .006, 'Black'),
                             box('ind', (.05, .04, .03), (sx * .17, .57, 1.0), 'Indicator')]
    j = join('BikeFrame', b); j.parent = root
    c = join('Crank', [box('peg', (.05, .05, .03), (0, 0, 0), 'Black')]); c.location = (0, 0, .3); c.parent = root
scooter()

def bus_stop():  # バス停 (上屋+ベンチ+標識ポール)。原点は上屋中央、+Y が車道側
    p = [box('roof', (3.6, 1.5, .08), (0, .1, 2.45), 'Chrome', bevel=.02), box('back', (3.4, .03, 1.6), (0, -.55, 1.3), 'Glass'),
         box('side', (.03, 1.0, 1.6), (-1.7, -.1, 1.3), 'Glass'), box('bench', (2.2, .38, .05), (0, -.32, .45), 'Bark', bevel=.01),
         box('benchB', (2.2, .04, .3), (0, -.5, .65), 'Bark'), box('ad', (1.1, .05, 1.5), (1.15, -.53, 1.25), 'Head', bevel=.01)]
    for sx in (-1.75, 1.75):
        for y in (-.55, .7): p.append(cyl('post', .04, 2.42, (sx, y, 1.21), 'Chrome', axis='Z', seg=10))
    for sx in (-.9, .9): p.append(box('bl', (.05, .3, .4), (sx, -.32, .23), 'Chrome'))
    join('BusStop', p)
    q = [cyl('pole', .04, 2.5, (0, 0, 1.25), 'Chrome', axis='Z', seg=12), cyl('base', .25, .12, (0, 0, .06), 'Curb', axis='Z', seg=16),
         cyl('disc', .3, .04, (0, 0, 2.3), 'Plate', axis='Y', seg=28), cyl('ring', .31, .03, (0, 0, 2.3), 'Indicator', axis='Y', seg=28),
         box('tt', (.42, .06, .55), (0, 0, 1.45), 'Plate', bevel=.01)]
    join('BusPole', q)
bus_stop()

# ---------- trees / plants ----------
import random
random.seed(7)
def blob(name, r, loc, m, rough=.25, sub=1):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=r)
    for v in bm.verts:
        k = 1 + random.uniform(-rough, rough); v.co *= k
    ob = mesh_obj(name, bm); ob.location = loc; add_mat(ob, m); smooth(ob); return ob
mat('LeafCard', (1, 1, 1), 0, .8); mat('SakuraCard', (1, 1, 1), 0, .8)
def leaf_cards(c, r, m, n=5):
    """葉の房: ランダムな向きの板を重ねる (ゲーム側で葉っぱの透過テクスチャを貼る)"""
    import mathutils
    bm = bmesh.new(); uvl = bm.loops.layers.uv.new('UVMap')
    for k in range(n):
        rot = mathutils.Euler((random.uniform(0, 3.14), random.uniform(0, 3.14), random.uniform(0, 6.28))).to_matrix()
        s_ = r * random.uniform(1.0, 1.25); off = mathutils.Vector((random.uniform(-.3, .3) * r, random.uniform(-.3, .3) * r, random.uniform(-.2, .3) * r))
        vs = [bm.verts.new(mathutils.Vector(c) + off + rot @ mathutils.Vector((x * s_, y * s_, 0))) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        f = bm.faces.new(vs); u0 = random.choice((0, .5)); v0 = random.choice((0, .5))
        for lp, (u, v) in zip(f.loops, ((0, 0), (1, 0), (1, 1), (0, 1))): lp[uvl].uv = (u0 + u * .5, v0 + v * .5)
    ob = mesh_obj('cards', bm); add_mat(ob, m); return ob

def tree(name, leaf, h=4.5, crown=1.8, nclump=34):
    """幹(根張り+テーパー) → 枝分かれ → 枝先に葉の房。外側は明るく内側は暗い葉で立体感を出す"""
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=12, radius1=.11 + h * .02, radius2=.07 + h * .008, depth=h * .62)
    for v in bm.verts: v.co.x += random.uniform(-.012, .012); v.co.y += random.uniform(-.012, .012)
    tr = mesh_obj('trunk', bm); add_mat(tr, 'Bark'); tr.location = (0, 0, h * .31); smooth(tr)
    parts = [tr, cyl('flare', .13 + h * .025, .3, (0, 0, .15), 'Bark', axis='Z', seg=12)]
    tips = []
    nb = random.randint(5, 7)
    for k in range(nb):
        a = k * 6.28 / nb + random.uniform(-.3, .3); z0 = h * random.uniform(.45, .62); L = crown * random.uniform(.55, .85)
        e = (math.cos(a) * L, math.sin(a) * L, z0 + L * random.uniform(.55, .95)); parts.append(tube('br', (0, 0, z0), e, .045 + h * .006, 'Bark', 6))
        for j in range(2):
            a2 = a + random.uniform(-.7, .7); L2 = crown * random.uniform(.25, .4)
            e2 = (e[0] + math.cos(a2) * L2, e[1] + math.sin(a2) * L2, e[2] + L2 * random.uniform(.2, .7)); parts.append(tube('tw', e, e2, .025, 'Bark', 5)); tips.append(e2)
        tips.append(e)
    top = (0, 0, h * .62 + crown * .9); parts.append(tube('ld', (0, 0, h * .55), top, .05, 'Bark', 6)); tips.append(top)
    for i in range(nclump):
        if i < len(tips): c = tips[i]; r = crown * random.uniform(.32, .45)
        else:
            u = random.uniform(0, 6.28); v = random.uniform(-.2, 1); rr_ = random.uniform(.3, 1)
            c = (math.cos(u) * crown * rr_ * math.sqrt(max(0, 1 - v * v)) * 1.05, math.sin(u) * crown * rr_ * math.sqrt(max(0, 1 - v * v)) * 1.05, h * .62 + crown * (.55 + v * .55)); r = crown * random.uniform(.25, .4)
        dist = math.sqrt(c[0] ** 2 + c[1] ** 2 + (c[2] - h * .62 - crown * .55) ** 2) / crown
        m = leaf[0] if dist > .7 else (leaf[1] if dist > .4 else 'Leaf3' if leaf[0] != 'Sakura' else leaf[1])
        if random.random() < .25: m = leaf[2] if len(leaf) > 2 else leaf[1]
        b = blob('lf', r * .62, c, m, .3, 1); b.scale = (1, 1, random.uniform(.7, .9)); parts.append(b)
        parts.append(leaf_cards(c, r, 'SakuraCard' if leaf[0] == 'Sakura' and m == 'Sakura' else 'LeafCard'))
    return join(name, parts)
tree('Tree_street', ['Leaf2', 'Leaf', 'Leaf'], 4.6, 1.7)
tree('Tree_big', ['Leaf2', 'Leaf', 'Leaf'], 6.8, 2.6, 48)
tree('Tree_sakura', ['Sakura', 'Sakura', 'Leaf2'], 4.8, 2.2, 40)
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

for o in [o for o in bpy.data.objects if o.name.startswith('Car_')]: bpy.data.objects.remove(o)  # 車は build_cars.py で作る
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', use_selection=False, export_apply=True, export_yup=True)
print('exported', out)
# アーティファクト配信用に、バッファを埋め込んだ glTF(JSON) も書き出す (models.json)
import json, struct, base64, os
b = open(out, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n])
o = 20 + n; bn = struct.unpack('<I', b[o:o + 4])[0]; binc = b[o + 8:o + 8 + bn]
j['buffers'][0]['uri'] = 'data:application/octet-stream;base64,' + base64.b64encode(binc).decode()
open(os.path.splitext(out)[0] + '.json', 'w').write(json.dumps(j, separators=(',', ':')))
