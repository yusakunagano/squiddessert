"""人のモデル (頭3種・髪9種・服7種・ズボン/スカート・手・靴・傘) を作り human.json に書き出す。

  pip install bpy scikit-image
  python build_human.py ../human.json

頭・髪・手は距離関数 (SDF) で盛り削りしてから面にする。服は断面をつないだ筒にしわを足す。
関節の位置と名前はゲームの歩行アニメに合わせる: Human > Torso > (Head, ArmL/R > ForeArmL/R), LegL/R > ShinL/R
座標: +Y が顔の向き, +Z が上, 足もとが原点, 身長 約1.74m。
"""
import sys, math, json, struct, base64, os, tempfile
import numpy as np, bpy, bmesh
from skimage.measure import marching_cubes
from mathutils import Vector, Matrix
OUT = sys.argv[1]; bpy.ops.wm.read_factory_settings(use_empty=True)
MATS = {}
def mat(n):
    if n not in MATS: MATS[n] = bpy.data.materials.new(n)
    return MATS[n]
def link(o): bpy.context.scene.collection.objects.link(o); return o
def sel(obs):
    for o in bpy.context.selected_objects: o.select_set(False)
    for o in obs: o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
def apply(ob, t, **kw):
    sel([ob]); m = ob.modifiers.new('m', t)
    for k, v in kw.items(): setattr(m, k, v)
    bpy.ops.object.modifier_apply(modifier=m.name)
def obj(V, F, m, uvf=None, smooth=True, mi=None):
    me = bpy.data.meshes.new('m'); me.from_pydata([tuple(map(float, v)) for v in V], [], [tuple(map(int, f)) for f in F]); ob = link(bpy.data.objects.new('m', me))
    for n in (m if isinstance(m, (list, tuple)) else [m]): me.materials.append(mat(n))
    if mi is not None:
        for p, k in zip(me.polygons, mi): p.material_index = k
    for p in me.polygons: p.use_smooth = smooth
    ob['uv'] = 0; setuv(ob, uvf); return ob
def setuv(ob, uvf=None):
    me = ob.data; uv = me.uv_layers.get('UV') or me.uv_layers.new(name='UV')
    for p in me.polygons:
        n = p.normal
        for li in p.loop_indices:
            c = me.vertices[me.loops[li].vertex_index].co
            uv.data[li].uv = uvf(c, n) if uvf else ((c.y, c.z) if abs(n.x) > abs(n.y) and abs(n.x) > abs(n.z) else (c.x, c.z) if abs(n.y) > abs(n.z) else (c.x, c.y))
def join(name, obs, parent=None, loc=None):
    sel(obs)
    if len(obs) > 1: bpy.ops.object.join()
    o = obs[0]; o.name = name; o.data.name = name
    if parent: o.parent = parent
    if loc: o.location = loc
    return o
def xf(ob, loc=(0, 0, 0), rot=None, sc=None):
    M = Matrix.Translation(loc)
    if rot: M = M @ Matrix.Rotation(rot[0], 4, 'X') @ Matrix.Rotation(rot[1], 4, 'Y') @ Matrix.Rotation(rot[2], 4, 'Z')
    if sc: M = M @ Matrix.Diagonal((*sc, 1))
    ob.data.transform(M); return ob

# ================= SDF =================
class G3:
    def __init__(s, lo, hi, h):
        s.lo, s.h = np.array(lo, float), h; ax = [np.arange(a, b + h, h, dtype=np.float32) for a, b in zip(lo, hi)]; s.x, s.y, s.z = np.meshgrid(*ax, indexing='ij', sparse=True)
        s.ax = np.abs(s.x)
def ell(g, c, r, sym=False):
    x = g.ax if sym else g.x; a, b, d = (x - c[0]) / r[0], (g.y - c[1]) / r[1], (g.z - c[2]) / r[2]; k0 = np.sqrt(a * a + b * b + d * d); k1 = np.sqrt((a / r[0]) ** 2 + (b / r[1]) ** 2 + (d / r[2]) ** 2) + 1e-9; return k0 * (k0 - 1) / k1
def cap(g, a, b, r0, r1=None, sym=False):
    r1 = r0 if r1 is None else r1; x = g.ax if sym else g.x; pa = (x - a[0], g.y - a[1], g.z - a[2]); ba = np.subtract(b, a); L = float(ba @ ba); h = np.clip((pa[0] * ba[0] + pa[1] * ba[1] + pa[2] * ba[2]) / L, 0, 1)
    return np.sqrt((pa[0] - ba[0] * h) ** 2 + (pa[1] - ba[1] * h) ** 2 + (pa[2] - ba[2] * h) ** 2) - (r0 + (r1 - r0) * h)
def U(a, b, k=.01): h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h)
def S(a, b, k=.01): return -U(-a, b, k)
def I(a, b, k=.01): return -U(-a, -b, k)
def mesh(g, d, m, tris, uvf=None):
    d = np.broadcast_to(d, (g.x.shape[0], g.y.shape[1], g.z.shape[2])); V, F, _, _ = marching_cubes(np.array(d, np.float32), 0.0); ob = obj(V * g.h + g.lo, F[:, ::-1], m)
    bm = bmesh.new(); bm.from_mesh(ob.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(ob.data); bm.free()
    apply(ob, 'SMOOTH', factor=.4, iterations=2); r = tris / max(1, len(ob.data.polygons))
    if r < 1: apply(ob, 'DECIMATE', ratio=r, use_symmetry=False)
    for p in ob.data.polygons: p.use_smooth = True
    setuv(ob, uvf); return ob

# ---- 頭 ----
def face_uv(c, n):  # 正面から投影。横や後ろは端の無地の部分を使う
    u = (c.x + .1) / .2; v = (c.z - 1.48) / .28
    if c.y < .022: u = .004 if c.x < 0 else .996
    return (min(.996, max(.004, u)), min(.996, max(.004, v)))
def head(kind):
    F, K = kind == 'F', kind == 'K'; g = G3((-.105, -.13, 1.405), (.105, .13, 1.765), .0021); j = .86 if F else .90 if K else 1.0
    d = ell(g, (0, -.014, 1.650), (.0775, .0985, .0915 if not K else .096)); d = U(d, ell(g, (0, .018, 1.600), (.0665 * (.97 if F else 1), .078, .078)), .03)
    d = U(d, ell(g, (0, .030, 1.553), (.0530 * j, .057, .047)), .026); d = U(d, cap(g, (.050 * j, -.004, 1.563), (.014, .072, 1.523 + (.004 if F or K else 0)), .016, .013, True), .022)   # あごの線
    d = U(d, ell(g, (0, .073, 1.524 + (.005 if F or K else 0)), (.019 if F or K else .024, .017, .015)), .016)
    d = U(d, ell(g, (.043, .056, 1.588), (.023, .021, .017), True), .018)                                        # ほお骨
    d = U(d, ell(g, (.0330 * j, .046, 1.556), (.0270, .0300, .0360), True), .020)                                    # ほおの肉
    d = U(d, cap(g, (.012, .0875, 1.6415), (.044, .073, 1.6435), .0075 if not (F or K) else .0055, None, True), .013)      # 眉の骨
    d = S(d, ell(g, (.0315, .104, 1.6225), (.0195, .0165, .0125), True), .012)                                      # 眼窩
    d = U(d, ell(g, (.0315, .0705, 1.6205), (.0172, .0170, .0150), True), .004)                                      # まぶた
    d = S(d, ell(g, (.0315, .0905, 1.6200), (.0145, .0125, .0050 if not (F or K) else .0060), True), .0018)                  # 目の開き
    nb = .0062 if F or K else .0075; nt = .092 if K else .1015 if F else .1045
    d = U(d, cap(g, (0, .0845, 1.6270), (0, nt, 1.5885), nb, .0088 if not K else .008), .010); d = U(d, ell(g, (.0098, .0895, 1.5835), (.0070, .0095, .0062), True), .005)     # 鼻
    d = S(d, ell(g, (.0056, .0965, 1.5775), (.0034, .0050, .0040), True), .0025)
    lip = .0062 if F else .0050; d = U(d, cap(g, (0, .0880, 1.5580), (.0235, .0735, 1.5535), lip, .0030, True), .010); d = U(d, cap(g, (0, .0862, 1.5470), (.0200, .0740, 1.5505), lip * 1.18, .003, True), .010)   # 唇
    d = S(d, cap(g, (0, .0965, 1.5533), (.0245, .0790, 1.5535), .0015, .0009, True), .0025); d = S(d, ell(g, (0, .0915, 1.5365), (.016, .006, .0045)), .006)
    e = ell(g, (.0800, -.006, 1.612), (.0065, .0165, .0290), True); e = U(e, cap(g, (.0835, -.012, 1.634), (.0790, .002, 1.588), .0055, .0045, True), .006); e = S(e, ell(g, (.0885, .000, 1.612), (.0060, .0085, .0165), True), .004); d = U(d, e, .006)   # 耳
    nr = .0455 if F else .040 if K else .0530; n = cap(g, (0, -.022, 1.40), (0, -.014, 1.565), nr * 1.06, nr * .95); d = U(d, n, .020)
    if not (F or K): d = U(d, ell(g, (0, .034, 1.492), (.008, .009, .011)), .012)                                        # のど
    ob = mesh(g, d, 'Skin', 2300, face_uv); P = [ob]
    for s in (-1, 1):
        V, Fc = [], []; n = 10; c = (s * .0315, .0708, 1.6203)   # 眼球 (前半分だけ, 正面から投影した目のテクスチャ)
        for i in range(4):
            a = i * .42
            for k in range(n): t = k * math.tau / n; V.append((c[0] + .0150 * math.sin(a) * math.cos(t), c[1] + .0150 * math.cos(a), c[2] + .0150 * math.sin(a) * math.sin(t)))
        for i in range(3):
            for k in range(n): Fc.append((i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k))
        P.append(obj(V, Fc, 'Eye', lambda q, nn, c=c: (.5 + (q.x - c[0]) / .032, .5 + (q.z - c[2]) / .032)))
    return P

# ---- 髪 ----
def hair(kind):
    lo = 1.16 if kind == 'Long' else 1.36 if kind == 'Pony' else 1.46; g = G3((-.135, -.21 if kind in ('Pony', 'Bun') else -.165, lo), (.135, .135, 1.80), .0032 if kind == 'Long' else .0027)
    x, y, z, ax = g.x, g.y, g.z, g.ax; th = np.arctan2(x, y + .02); el_ = np.arctan2(z - 1.64, np.sqrt(x * x + (y + .02) ** 2)); rnd = np.sin(th * 7.3 + 1.7) * .5 + np.sin(th * 3.1 - .8) * .5
    hl = 1.700 + .006 * np.sin(x * 60)   # 生え際の高さ
    def shell(rx, ry, rz, c=(0, -.018, 1.655)): return ell(g, c, (rx, ry, rz))
    def facecut(top, side_y, low, back):  # 顔の部分をくりぬき、もみあげと襟足で切る
        front = np.where(y > side_y, top + (ax / .075) ** 2 * -.022 - z, np.where(y > side_y - .045, low - z, back + .02 * np.clip((y + .10) / .07, 0, 1) - z)); return front
    def cut(d, c, k=.007): return I(d, c, k)
    if kind == 'Short': d = shell(.0875, .1100, .1010); d = U(d, ell(g, (.018, .062, 1.722), (.052, .034, .026)), .02); d = cut(d, facecut(1.698, .040, 1.592, 1.535)); a = .0042
    elif kind == 'Part': d = shell(.0890, .1120, .1030); d = U(d, ell(g, (-.022, .058, 1.728), (.056, .040, .028)), .02); d = S(d, cap(g, (.036, .10, 1.735), (.040, -.03, 1.770), .006), .008); d = cut(d, facecut(1.702, .044, 1.598, 1.540)); a = .0032
    elif kind == 'Crop': d = shell(.0835, .1045, .0965); d = cut(d, facecut(1.706, .036, 1.606, 1.560)); a = .0016
    elif kind == 'Thin':   # 頭頂部が薄い
        d = shell(.0855, .1070, .0960); d = cut(d, facecut(1.70, .020, 1.600, 1.545)); d = S(d, ell(g, (0, .030, 1.768), (.058, .110, .060)), .010); a = .0022
    elif kind == 'Bob': d = shell(.0960, .1180, .1040); d = U(d, ell(g, (0, -.030, 1.600), (.1000, .0980, .078)), .03); d = cut(d, np.where(y > .030, np.where(ax > .062, 1.545 - z, 1.668 - z), 1.532 - z)); d = S(d, ell(g, (0, .075, 1.580), (.0665, .085, .092)), .006); a = .0030
    elif kind == 'Long':
        d = shell(.0930, .1160, .1040); b = ell(g, (0, -.052, 1.475), (.1030, .060, .255)); d = U(d, b, .035); d = U(d, cap(g, (.080, .020, 1.640), (.088, .030, 1.340), .017, .010, True), .022)
        d = cut(d, np.where(y > .030, np.where(ax > .060, 1.30 - z, 1.690 - .30 * ax - z), 1.225 + .015 * np.sin(x * 90) - z)); d = S(d, ell(g, (0, .078, 1.590), (.0640, .085, .105)), .006); d = S(d, cap(g, (0, -.012, 1.30), (0, -.010, 1.54), .060, .052), .006); a = .0034
    elif kind in ('Pony', 'Bun'):
        d = shell(.0855, .1080, .0985); d = cut(d, facecut(1.700, .036, 1.606, 1.552))
        if kind == 'Pony': d = U(d, cap(g, (0, -.115, 1.690), (0, -.148, 1.655), .020, .028), .012); d = U(d, cap(g, (0, -.150, 1.650), (0, -.135, 1.430), .030, .010), .02)
        else: d = U(d, ell(g, (0, -.115, 1.715), (.040, .036, .038)), .010)
        a = .0026
    elif kind == 'Perm':
        d = shell(.0990, .1200, .1090); d = cut(d, facecut(1.690, .040, 1.585, 1.535)); d = d + .0065 * np.sin(x * 150 + 2 * np.sin(z * 90)) * np.sin(y * 150 + 1) * np.sin(z * 150 + 2 * np.sin(x * 80)); a = .0
    if a: d = d + a * (np.sin(th * 26 + 3 * rnd + z * 25) * .55 + np.sin(th * 47 + 5 * rnd - z * 40) * .45) * np.clip(1.4 - np.abs(el_), .25, 1)
    return mesh(g, d, 'Hair', {'Long': 2400, 'Bob': 2000, 'Perm': 2200, 'Pony': 1900, 'Crop': 1100, 'Thin': 1300}.get(kind, 1800), lambda c, n: (math.atan2(c.x, c.y + .02) * .10, c.z))

# ---- 手 (右手, 手首が原点, 指は下, 手のひらは体側=-x) ----
def hand():
    g = G3((-.05, -.065, -.215), (.05, .075, .03), .0021); d = cap(g, (0, 0, .02), (0, .002, -.03), .0215, .022); d = U(d, ell(g, (0, .004, -.062), (.0135, .0385, .042)), .018)
    for y, l, r in ((-.029, .052, .0068), (-.010, .064, .0078), (.010, .068, .0080), (.030, .061, .0078)): m = (-.006, y, -.098 - l * .42); d = U(d, cap(g, (0, y * .95, -.088), m, r * 1.1, r), .005); d = U(d, cap(g, m, (-.021, y * .96, -.098 - l), r, r * .8), .003)
    d = U(d, cap(g, (-.004, .030, -.040), (-.014, .053, -.076), .0110, .0085), .010); d = U(d, cap(g, (-.014, .053, -.076), (-.021, .054, -.103), .0085, .0068), .004); return mesh(g, d, 'Skin', 440)

# ================= 布 (断面をつないだ筒) =================
def noise(a, z, s): return math.sin(a * 2 + s + 1.7 * math.sin(z * 21 + s)) * .5 + math.sin(a * 3 - 1.3 * s + z * 33) * .3 + math.sin(a * 5 + 2.1 * s - z * 55) * .2
def tube(secs, m, seg=22, sub=4, fold=0, fz=60, seed=0, env=None, p=2.0, capb=False, capt=False, matf=None, gap=None, thick=0):
    """secs: (z, rx, ry, cx, cy)。fold: しわの深さ, env(t): しわの強さ, p: 断面の角ばり"""
    R = []; n = len(secs); f = lambda i: secs[max(0, min(n - 1, i))]
    for i in range(n - 1):
        for k in range(sub):
            t = k / sub; R.append([.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3) for a, b, c, d in zip(f(i - 1), f(i), f(i + 1), f(i + 2))])
    R.append(list(secs[-1])); V, F, mi = [], [], []; L = len(R)
    for i, (z, rx, ry, cx, cy) in enumerate(R):
        e = env(i / (L - 1)) if env else 1
        for k in range(seg):
            a = k * math.tau / seg
            if gap: w_ = max(.0, gap(z)); a = math.pi / 2 + w_ + (math.tau - 2 * w_) * k / (seg - 1)
            c, s_ = math.cos(a), math.sin(a); q = fold * e * (math.sin(z * fz + 2.2 * noise(a, z, seed)) * .6 + noise(a, z, seed + 3) * .6)
            V.append((cx + (rx + q) * math.copysign(abs(c) ** (2 / p), c), cy + (ry + q) * math.copysign(abs(s_) ** (2 / p), s_), z))
    for i in range(L - 1):
        for k in range(seg):
            if gap and k == seg - 1: continue
            F.append((i * seg + k, i * seg + (k + 1) % seg, (i + 1) * seg + (k + 1) % seg, (i + 1) * seg + k)); mi.append(matf(R[i][0], (k + .5) * math.tau / seg) if matf else 0)
    if capb: V.append((R[0][3], R[0][4], R[0][0])); F += [(len(V) - 1, (k + 1) % seg, k) for k in range(seg)]; mi += [0] * seg
    if capt: V.append((R[-1][3], R[-1][4], R[-1][0])); b = (L - 1) * seg; F += [(len(V) - 1, b + k, b + (k + 1) % seg) for k in range(seg)]; mi += [0] * seg
    up = R[0][0] < R[-1][0]; F = F if up else [f_[::-1] for f_ in F]; rm = sum(r[1] for r in R) / L
    ob = obj(V, F, m, None, True, mi); me = ob.data; uv = me.uv_layers['UV']
    for p_ in me.polygons:
        vs = [me.loops[l].vertex_index for l in p_.loop_indices]; ks = [v % seg for v in vs]; wrap = max(ks) - min(ks) > seg / 2
        for l, v, k in zip(p_.loop_indices, vs, ks): uv.data[l].uv = ((k + (seg if wrap and k == 0 else 0)) / seg * math.tau * rm, me.vertices[v].co.z)
    if thick: apply(ob, 'SOLIDIFY', thickness=thick, offset=-1)
    return ob
def ball(c, r, m, seg=12):
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=max(6, seg * 2 // 3), radius=1); me = bpy.data.meshes.new('b'); bm.to_mesh(me); bm.free(); ob = link(bpy.data.objects.new('b', me)); me.materials.append(mat(m))
    for p in me.polygons: p.use_smooth = True
    xf(ob, c, None, r if isinstance(r, tuple) else (r,) * 3); setuv(ob); return ob
def box(size, c, m, bev=.004, rot=None, seg=2):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); me = bpy.data.meshes.new('x'); bm.to_mesh(me); bm.free(); ob = link(bpy.data.objects.new('x', me)); me.materials.append(mat(m)); xf(ob, (0, 0, 0), None, size)
    if bev: apply(ob, 'BEVEL', width=bev, segments=seg)
    for p in me.polygons: p.use_smooth = True
    apply(ob, 'WEIGHTED_NORMAL'); xf(ob, c, rot); setuv(ob); return ob
def rod(pts, r, m, seg=8):
    V, F = [], []; P = [Vector(p) for p in pts]; n = len(P)
    for i, p in enumerate(P):
        d = (P[min(i + 1, n - 1)] - P[max(i - 1, 0)]).normalized(); a = d.cross(Vector((.013, 1, .02))).normalized() if abs(d.y) < .95 else d.cross(Vector((1, 0, 0))).normalized(); b = a.cross(d); rr = r[i] if isinstance(r, (list, tuple)) else r
        V += [tuple(p + (a * math.cos(t) + b * math.sin(t)) * rr) for t in [k * math.tau / seg for k in range(seg)]]
    for i in range(n - 1): F += [(i * seg + k, (i + 1) * seg + k, (i + 1) * seg + (k + 1) % seg, i * seg + (k + 1) % seg) for k in range(seg)]
    F += [tuple(range(seg)), tuple(reversed(range((n - 1) * seg, n * seg)))]; ob = obj(V, F, m); bm = bmesh.new(); bm.from_mesh(ob.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(ob.data); bm.free(); return ob
def patch(pts, m, off, surf):  # 服の表面に沿う薄い板 (襟・前立てなど)。pts: (角度, z) の帯 左右ペア
    V, F = [], []
    for (a0, z0), (a1, z1) in pts:
        for t in (0, .5, 1): V.append(surf(a0 + (a1 - a0) * t, z0 + (z1 - z0) * t, off * (1 if t == .5 else .55)))
    for i in range(len(pts) - 1):
        for k in (0, 1): F.append((i * 3 + k, i * 3 + k + 1, i * 3 + k + 4, i * 3 + k + 3))
    ob = obj(V, F, m); bm = bmesh.new(); bm.from_mesh(ob.data); bm.normal_update()
    c = sum((f.normal.dot(Vector((f.calc_center_median().x, f.calc_center_median().y, 0))) for f in bm.faces))
    if c < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
    bm.to_mesh(ob.data); bm.free(); return ob

root = link(bpy.data.objects.new('Human', None)); H_ = math.pi / 2
# 胴: 腰(ズボン側)
pel = [tube([(.745, .060, .070, 0, -.010), (.775, .115, .098, 0, -.012), (.81, .150, .110, 0, -.014), (.86, .163, .116, 0, -.016), (.93, .164, .112, 0, -.010), (1.0, .156, .102, 0, -.002), (1.04, .150, .098, 0, 0)], 'Bottom', 24, 3, .0015, 80, 2, capb=True), tube([(.985, .1605, .1065, 0, -.003), (1.018, .1575, .1035, 0, -.001)], 'Belt', 24, 1), box((.036, .006, .028), (0, .1045, 1.002), 'Metal', .002)]
T = join('Torso', pel, root)
def TS(w=0, d=0, wa=0, lo=.94): return [(lo, .177 + w, .121 + d, 0, -.007), (1.0, .165 + w + wa * .5, .111 + d, 0, -.002), (1.08, .154 + w + wa, .104 + d, 0, .004), (1.18, .166 + w + wa * .4, .114 + d, 0, .008), (1.28, .182 + w, .122 + d, 0, .006), (1.355, .194 + w, .116 + d, 0, -.002), (1.405, .180 + w, .100 + d * .8, 0, -.010), (1.440, .146 + w * .8, .082 + d * .6, 0, -.016), (1.462, .094 + w * .5, .068 + d * .4, 0, -.016), (1.478, .066 + w * .2, .061 + d * .2, 0, -.014)]
def interp(S_, z):
    for a, b in zip(S_, S_[1:]):
        if a[0] <= z <= b[0]: t = (z - a[0]) / (b[0] - a[0]); return [u + (v - u) * t for u, v in zip(a, b)]
    return list(S_[0] if z < S_[0][0] else S_[-1])
def surf(S_): return lambda a, z, o: (lambda q: (q[3] + (q[1] + o) * math.cos(a), q[4] + (q[2] + o) * math.sin(a), z))(interp(S_, z))
efold = lambda t: .35 + .9 * math.exp(-((t - .18) / .16) ** 2) + .5 * math.exp(-((t - .72) / .10) ** 2)
def collar(m, r=.058, h=.034, sp=.008, op=.28, y=-.014, z=1.470):  # 立って折り返した襟
    V, F = [], []; n = 22; pr = [(r, 0), (r + .002, h), (r + .008, h + .003), (r + .016 + sp, h * .28), (r + .018 + sp, h * .1)]
    for k in range(n + 1):
        a = H_ + op / 2 + (math.tau - op) * k / n; f = 1 - math.sin(a) ** 3 * .5 if math.sin(a) > 0 else 1
        for i, (q, w) in enumerate(pr): dz = -.030 * max(0, math.sin(a)) ** 6 * (1 if i > 2 else .4); V.append((q * 1.06 * math.cos(a), y + q * 1.02 * math.sin(a), z + w * (.75 if math.sin(a) > .8 else 1) + dz))
    for k in range(n):
        for i in range(len(pr) - 1): F.append((k * 5 + i, (k + 1) * 5 + i, (k + 1) * 5 + i + 1, k * 5 + i + 1))
    ob = obj(V, F, m); apply(ob, 'SOLIDIFY', thickness=.003, offset=0); return ob
def buttons(S_, zs, m='Button', a=H_, o=.006, r=.0055): f = surf(S_); return [ball(f(a, z, o), (r, .002, r), m, 8) for z in zs]
# 1 Tシャツ/カットソー
s1 = TS(.004, .004); tee = join('OutTee', [tube(s1, 'Top', 26, 3, .0042, 62, 1, efold), tube([(1.470, .068, .064, 0, -.014), (1.483, .063, .060, 0, -.013)], 'Top', 20, 1, thick=.004)], T)
# 2 シャツ/ブラウス (襟・前立て・ボタン・胸ポケット)
s2 = TS(.006, .006); f2 = surf(s2); shirt = join('OutShirt', [tube(s2, 'Top', 26, 3, .0045, 58, 5, efold), collar('Top'), patch([((H_ - .10, z), (H_ + .10, z)) for z in [.945 + .035 * k for k in range(16)]], 'Top', .004, f2), patch([((H_ - .85, z), (H_ - .42, z)) for z in (1.245, 1.28, 1.315)], 'Top', .004, f2)] + buttons(s2, [1.0 + .075 * k for k in range(6)]), T)
# 3 スーツ (Vゾーンに白シャツとネクタイ, ラペル, 裾)
s3 = TS(.012, .012, .004, .86); s3[0] = (.86, .200, .140, 0, -.008); s3.insert(1, (.93, .188, .130, 0, -.006)); f3 = surf(s3); vz = lambda z: max(0, (z - 1.16) / .30) * .62
sh = TS(.002, .002, 0, 1.10)[3:]; sh.insert(0, (1.12, .158, .108, 0, .006))
suit = [tube(s3, 'Top', 40, 4, .0030, 45, 8, efold, gap=vz), tube(sh, 'Inner', 26, 2), collar('Inner', .057, .036, .004, .22)]
for s in (-1, 1):
    L_ = [((H_ - s * vz(z) * .96, z), (H_ - s * (vz(z) + .06 + .42 * math.sin(math.pi * min(1, max(0, (z - 1.13) / .28)) ** .8)), z + .012)) for z in [1.15 + .022 * k for k in range(13)]]; suit.append(patch(L_, 'Top', .009, f3)); suit.append(patch([((H_ - s * 1.10, .985), (H_ - s * .60, .985)), ((H_ - s * 1.10, 1.012), (H_ - s * .60, 1.012))], 'Top', .006, f3))
suit += [collar('Top', .066, .022, .012, 1.0), patch([((H_ - .02, .87 + .05 * k), (H_ + .045, .87 + .05 * k)) for k in range(7)], 'Top', .004, f3)] + buttons(s3, [1.055, 1.150], 'Button', H_, .010, .0075)
suit = join('OutSuit', suit, T)
tie = join('Tie', [rod([(0, .070, 1.476), (0, .086, 1.455), (0, .112, 1.40), (0, .127, 1.30), (0, .128, 1.18), (0, .122, 1.13)], [.011, .009, .013, .017, .020, .004], 'Tie', 8)], suit); 
for v in tie.data.vertices: v.co.y = v.co.y - .5 * (v.co.y - .10) if False else v.co.y
# 4 パーカー (フード・ポケット・ひも)
s4 = TS(.016, .018, .008, .90); s4[0] = (.90, .160, .110, 0, -.006); f4 = surf(s4); hood = [tube(s4, 'Top', 28, 3, .0062, 48, 11, efold), tube([(.892, .158, .108, 0, -.006), (.945, .166, .115, 0, -.006)], 'Top', 28, 1, thick=.004)]
gh = G3((-.14, -.16, 1.38), (.14, .10, 1.56), .004); hd = U(ell(gh, (0, -.075, 1.455), (.105, .055, .055)), cap(gh, (.060, .020, 1.480), (.085, -.050, 1.480), .022, .028, True), .03); hd = S(hd, cap(gh, (0, -.010, 1.40), (0, -.018, 1.60), .062, .066), .010); hood.append(mesh(gh, hd, 'Top', 900))
hood += [patch([((H_ - .72 + .10 * abs(t), z), (H_ + .72 - .10 * abs(t), z)) for t, z in ((0, .965), (0, 1.0), (1, 1.04), (2.6, 1.085), (3.2, 1.105))], 'Top', .008, f4)] + [rod([f4(H_ - s * .33, 1.452, .012), f4(H_ - s * .22, 1.40, .010), f4(H_ - s * .20, 1.32, .008)], .0028, 'Inner', 5) for s in (-1, 1)]; hoodie = join('OutHood', hood, T)
# 5 コート (膝上丈・ボタン・ベルト)
s5 = TS(.018, .018, .002, .70); s5[0] = (.70, .215, .160, 0, -.008); s5.insert(1, (.86, .196, .142, 0, -.008)); f5 = surf(s5)
coat = [tube(s5, 'Top', 30, 3, .0040, 24, 14, efold), collar('Top', .066, .040, .022, .7), patch([((H_ - .06, .71 + .05 * k), (H_ + .16, .71 + .05 * k)) for k in range(15)], 'Top', .007, f5), tube([(1.035, .180, .127, 0, .002), (1.075, .176, .126, 0, .004)], 'Top', 28, 1, thick=.004), box((.05, .010, .05), (.015, .133, 1.055), 'Button', .004)] + buttons(s5, [.82, .92, 1.15, 1.25, 1.35], 'Button', H_ + .05, .010, .009)
for s in (-1, 1): coat.append(patch([((H_ - s * (.18 + .1 * k), 1.30 + .05 * k), (H_ - s * (.62 - .03 * k), 1.315 + .042 * k)) for k in range(4)], 'Top', .012, f5)); coat.append(patch([((H_ - s * 1.15, .90), (H_ - s * .75, .92)), ((H_ - s * 1.15, .925), (H_ - s * .75, .945))], 'Top', .008, f5))
coat = join('OutCoat', coat, T)
# 6 ダウン (横にふくらむ)
s6 = TS(.026, .030, .010, .88); s6[0] = (.88, .170, .120, 0, -.006); f6 = surf(s6); dn = tube(s6, 'Top', 28, 6, 0)
for v in dn.data.vertices:
    c = v.co; k = abs(math.sin((c.z - .88) * math.pi / .072)) ** .55 * .017 - .006; r = math.hypot(c.x, c.y) or 1; w = 1 if c.z < 1.42 else .4; c.x += c.x / r * k * w + .002 * math.sin(c.z * 90 + c.y * 60); c.y += c.y / r * k * w
down = join('OutDown', [dn, tube([(1.455, .080, .076, 0, -.014), (1.500, .074, .072, 0, -.010), (1.530, .070, .068, 0, -.006)], 'Top', 20, 2, thick=.008), patch([((H_ - .035, .885 + .04 * k), (H_ + .035, .885 + .04 * k)) for k in range(15)], 'Zip', .014, f6)], T)
# 7 ニット/カーディガン (Vネック前あき, 中に白)
s7 = TS(.013, .013, .004, .88); s7[0] = (.88, .196, .138, 0, -.007); f7 = surf(s7); v7 = lambda z: .10 + max(0, (z - 1.24) / .22) * .5
card = join('OutCardi', [tube(s7, 'Top', 40, 3, .0046, 40, 19, efold, gap=v7), tube(TS(.002, .003, 0, .94), 'Inner', 24, 2)] + [patch([((H_ - s * v7(z) * .92, z), (H_ - s * (v7(z) + .10), z)) for z in [.885 + .045 * k for k in range(13)]], 'Top', .005, f7) for s in (-1, 1)] + buttons(s7, [.95, 1.03, 1.11, 1.19], 'Button', H_ - .17, .008, .007), T)
# スカート (フレア / タイト / プリーツ)
def pleat(ob, n, am, z1=.96):
    for v in ob.data.vertices: c = v.co; k = max(0, min(1, (z1 - c.z) / .3)); a = math.atan2(c.y, c.x); q = am * k * (math.sin(a * n)); r = math.hypot(c.x, c.y); c.x += c.x / r * q; c.y += c.y / r * q
sA = tube([(.46, .265, .225, 0, 0), (.62, .232, .190, 0, -.004), (.80, .192, .145, 0, -.010), (.94, .168, .114, 0, -.008), (1.02, .157, .105, 0, -.001)], 'Bottom', 48, 3, 0); pleat(sA, 9, .016); join('SkirtFlare', [sA], T)
join('SkirtTight', [tube([(.50, .172, .130, 0, 0), (.66, .180, .134, 0, -.004), (.84, .180, .126, 0, -.014), (.94, .172, .116, 0, -.010), (1.02, .158, .105, 0, -.001)], 'Bottom', 26, 3, .0015, 50, 3)], T)
sP = tube([(.50, .235, .190, 0, 0), (.70, .212, .165, 0, -.006), (.88, .180, .128, 0, -.010), (1.02, .158, .105, 0, -.001)], 'Bottom', 72, 3, 0); pleat(sP, 18, .009, 1.0); join('SkirtPleat', [sP], T)
# --- 頭・髪・小物 ---
hd0 = link(bpy.data.objects.new('Head', None)); hd0.parent = T
for k in 'MFK': join('Face' + k, head(k), hd0)
for k in ('Short', 'Part', 'Crop', 'Thin', 'Bob', 'Long', 'Pony', 'Bun', 'Perm'): join('Hair' + k, [hair(k)], hd0)
g = G3((-.125, -.15, 1.63), (.125, .21, 1.80), .003); d = ell(g, (0, -.014, 1.690), (.0930, .1140, .0760)); d = I(d, 1.690 - g.z, .004); br = S(ell(g, (0, .110, 1.6935), (.080, .080, .0075)), ell(g, (0, -.014, 1.690), (.088, .108, .30)), .004); d = U(d, br, .004); join('Cap', [mesh(g, d, 'Bag', 1100), ball((0, -.014, 1.767), (.008, .008, .005), 'Bag', 8)], hd0)
g = G3((-.125, -.15, 1.60), (.125, .13, 1.81), .003); d = ell(g, (0, -.018, 1.680), (.0960, .1180, .1010)); d = I(d, 1.668 - g.z + .02 * np.clip(-g.y * 6, 0, 1) * -1, .006); d = d + .0012 * np.sin(np.arctan2(g.x, g.y) * 60); join('Beanie', [mesh(g, d, 'Bag', 1200), tube([(1.655, .0965, .118, 0, -.018), (1.695, .0975, .119, 0, -.018)], 'Bag', 24, 1, thick=.006)], hd0)
gl = []
for s in (-1, 1):
    n = 20; gl.append(rod([(s * .0325 + .0215 * math.copysign(abs(math.cos(a)) ** .75, math.cos(a)), .0935 - .10 * (.0215 * abs(math.cos(a)) if s * math.cos(a) > 0 else 0), 1.6195 + .0165 * math.copysign(abs(math.sin(a)) ** .75, math.sin(a))) for a in [k * math.tau / n for k in range(n + 1)]], .0014, 'Frame', 5)); gl.append(rod([(s * .054, .089, 1.6240), (s * .0745, .066, 1.6250), (s * .0835, -.004, 1.6300), (s * .083, -.020, 1.617)], .0014, 'Frame', 5))
join('Glasses', gl + [rod([(-.011, .0945, 1.623), (0, .0965, 1.625), (.011, .0945, 1.623)], .0014, 'Frame', 5)], hd0)
g = G3((-.09, -.02, 1.49), (.09, .13, 1.62), .003); face = U(ell(g, (0, .026, 1.566), (.0665, .0745, .068)), ell(g, (0, .080, 1.592), (.020, .034, .030)), .035); d = np.abs(face) - .003; d = I(d, .025 - g.y, .004); d = I(d, np.abs(g.z - 1.556 - .012 * np.clip(1 - g.ax / .05, 0, 1)) - .042 + .16 * np.clip(g.ax - .035, 0, 1), .004)
d = d + .0008 * np.sin(g.z * 420); join('Mask', [mesh(g, d, 'MaskC', 900)] + [rod([(s * .060, .040, z0), (s * .078, .008, (z0 + 1.612) / 2 + .004), (s * .085, -.016, z1)], .0011, 'MaskC', 4) for s in (-1, 1) for z0, z1 in ((1.580, 1.634), (1.545, 1.592))], hd0)
# レインコートのフード (自転車)
g = G3((-.14, -.17, 1.42), (.14, .13, 1.82), .004); d = ell(g, (0, -.018, 1.645), (.108, .130, .130)); d = U(d, cap(g, (0, -.03, 1.46), (0, -.03, 1.60), .098, .092), .04); d = S(d, ell(g, (0, .085, 1.600), (.075, .110, .108)), .010); d = S(d, ell(g, (0, -.014, 1.63), (.094, .115, .118)), .01); d = I(d, 1.445 - g.z, .01); join('RainHood', [mesh(g, d, 'Rain', 1300)], hd0)
rc = tube([(.60, .250, .200, 0, .02), (.80, .222, .170, 0, .006), (1.05, .200, .145, 0, .004), (1.28, .212, .150, 0, .004), (1.39, .214, .128, 0, -.006), (1.445, .150, .100, 0, -.014), (1.485, .088, .085, 0, -.014)], 'Rain', 28, 4, .0065, 30, 23); join('RainCoat', [rc], T)
# --- かばん ---
sg = lambda P, r=.010, m='Bag': rod(P, r, m, 6)
join('ShoulderBag', [box((.085, .30, .22), (.235, .02, .93), 'Bag', .022, None, 3), box((.090, .305, .12), (.238, .02, .99), 'Bag', .020, None, 3), box((.012, .03, .03), (.285, .02, .93), 'Metal', .004), sg([(.225, .03, 1.03), (.20, .085, 1.15), (.08, .148, 1.28), (-.06, .118, 1.40), (-.125, .03, 1.472)], .009), sg([(-.125, .03, 1.472), (-.10, -.07, 1.455), (.05, -.142, 1.30), (.19, -.10, 1.12), (.225, .0, 1.03)], .009)], T)
join('Backpack', [box((.30, .15, .40), (0, -.205, 1.21), 'Bag', .050, None, 4), box((.24, .05, .20), (0, -.290, 1.13), 'Bag', .022, None, 3), rod([(-.12, -.272, 1.33), (0, -.284, 1.355), (.12, -.272, 1.33)], .003, 'Metal', 4)] + [sg([(s * .09, -.13, 1.42), (s * .105, -.06, 1.462), (s * .115, .04, 1.450), (s * .125, .125, 1.33), (s * .150, .100, 1.18), (s * .170, -.02, 1.08), (s * .13, -.14, 1.06)], .012) for s in (-1, 1)], T)
join('Randoseru', [box((.25, .16, .30), (0, -.205, 1.22), 'Randoseru', .035, None, 4), box((.262, .050, .30), (0, -.284, 1.225), 'Randoseru', .024, None, 3), box((.03, .012, .03), (0, -.312, 1.09), 'Metal', .003), rod([(-.05, -.18, 1.375), (0, -.18, 1.40), (.05, -.18, 1.375)], .006, 'Randoseru', 6)] + [sg([(s * .08, -.13, 1.40), (s * .10, -.05, 1.462), (s * .115, .05, 1.444), (s * .125, .125, 1.32), (s * .150, .09, 1.17), (s * .16, -.05, 1.09)], .013, 'Randoseru') for s in (-1, 1)], T)
# --- 腕・手 ---
for side, sx in (('L', -1), ('R', 1)):
    dl = lambda r, zt=0: [(.052, r * .22, r * .30, -sx * .034, -.006), (.040, r * .62, r * .72, -sx * .026, -.006), (.012, r * .92, r * 1.0, -sx * .012, -.004), (-.035, r * 1.0, r * 1.06, -sx * .002, -.002)]
    skinA = tube([(-.10, .044, .047, 0, 0), (-.16, .041, .044, 0, 0), (-.23, .038, .040, 0, 0), (-.285, .036, .039, 0, 0)], 'Skin', 10, 1); el = ball((0, -.004, -.283), (.0365, .039, .036), 'Skin', 8)
    A = link(bpy.data.objects.new('Arm' + side, None)); A.parent = T; A.location = (sx * .186, 0, 1.385)
    join('SlvShort' + side, [tube(dl(.051) + [(-.08, .0515, .055, 0, 0), (-.14, .0515, .055, sx * .002, 0), (-.185, .052, .056, sx * .003, 0)], 'Top', 14, 2, .0032, 60, sx + 4, capt=False, thick=0), skinA, el], A)
    join('SlvLong' + side, [tube(dl(.0525) + [(-.09, .0510, .055, 0, 0), (-.17, .0480, .051, 0, 0), (-.24, .0460, .049, 0, 0), (-.292, .0452, .048, 0, -.001)], 'Top', 14, 2, .0040, 85, sx + 9, lambda t: .5 + 1.1 * max(0, t - .55)), ball((0, -.004, -.285), (.0455, .0482, .044), 'Top', 10)], A)
    join('SlvPuff' + side, [(lambda o: ([setattr(v.co, a, getattr(v.co, a) * (1 + .13 * abs(math.sin(v.co.z * math.pi / .062)) ** .6)) for v in o.data.vertices for a in ('x', 'y')], o)[1])(tube(dl(.064) + [(-.09, .064, .068, 0, 0), (-.17, .061, .064, 0, 0), (-.24, .058, .061, 0, 0), (-.292, .055, .058, 0, 0)], 'Top', 14, 4, .001, 85, 3)), ball((0, -.004, -.285), (.056, .058, .050), 'Top', 10)], A)
    Fa = link(bpy.data.objects.new('ForeArm' + side, None)); Fa.parent = A; Fa.location = (0, 0, -.28)
    h = hand()
    if sx < 0:
        for v in h.data.vertices: v.co.x *= -1
        h.data.flip_normals()
    xf(h, (0, .002, -.245)); join('Hand' + side, [h], Fa)
    join('FaSkin' + side, [tube([(.01, .035, .038, 0, 0), (-.05, .037, .040, 0, .002), (-.12, .032, .034, 0, .002), (-.19, .025, .027, 0, .002), (-.245, .0215, .0235, 0, .002)], 'Skin', 12, 2)], Fa)
    lf = [(.012, .0465, .049, 0, 0), (-.05, .0450, .0475, 0, .001), (-.12, .0415, .044, 0, .002), (-.19, .0375, .040, 0, .002), (-.232, .0355, .038, 0, .002), (-.246, .0335, .036, 0, .002)]
    join('FaLong' + side, [tube(lf, 'Top', 14, 2, .0036, 90, sx + 13, lambda t: 1.3 - t), tube([(-.225, .0370, .0395, 0, .002), (-.250, .0365, .039, 0, .002)], 'Top', 14, 1, thick=.004)], Fa)
    join('FaPuff' + side, [(lambda o: ([setattr(v.co, a, getattr(v.co, a) * (1 + .14 * abs(math.sin(v.co.z * math.pi / .062)) ** .6)) for v in o.data.vertices for a in ('x', 'y')], o)[1])(tube([(.012, .054, .057, 0, 0), (-.06, .053, .056, 0, .001), (-.14, .049, .052, 0, .002), (-.21, .044, .047, 0, .002), (-.25, .036, .039, 0, .002)], 'Top', 14, 4, .001, 90, 5))], Fa)
    if side == 'R':
        join('Cane', [rod([(-.02, -.03, -.335), (-.02, .02, -.318), (-.02, .06, -.322), (-.02, .075, -.35), (-.02, .10, -1.10)], [.010, .010, .010, .009, .008], 'Wood', 8), ball((-.02, .10, -1.105), .013, 'Belt', 8)], Fa)
        join('Phone', [box((.010, .074, .150), (-.034, .010, -.345), 'Belt', .006), box((.002, .068, .142), (-.0395, .010, -.345), 'Screen', 0)], Fa)
    else: join('Tote', [box((.10, .34, .30), (0, .01, -.62), 'Bag', .03, None, 3), rod([(.02, -.08, -.48), (.012, -.03, -.36), (0, .01, -.335), (.012, .05, -.36), (.02, .10, -.48)], .007, 'Bag', 6)], Fa)
    # --- 脚 ---
    L_ = link(bpy.data.objects.new('Leg' + side, None)); L_.parent = root; L_.location = (sx * .09, 0, .9)
    join('Pant' + side, [tube([(.04, .070, .090, -sx * .006, -.012), (-.02, .086, .102, 0, -.012), (-.10, .087, .098, 0, -.008), (-.22, .078, .086, 0, -.002), (-.34, .069, .075, 0, .002), (-.44, .064, .070, 0, .002)], 'Bottom', 16, 2, .0036, 48, sx + 20, lambda t: 1.1 - .9 * math.sin(math.pi * t)), ball((0, .002, -.432), (.0645, .0700, .060), 'Bottom', 10)], L_)
    join('BareLeg' + side, [tube([(0, .078, .090, 0, -.010), (-.12, .073, .080, 0, -.004), (-.26, .060, .066, 0, .002), (-.38, .052, .058, 0, .004), (-.44, .050, .054, 0, .003)], 'Leg', 16, 3), ball((0, .004, -.432), (.050, .055, .048), 'Leg', 12)], L_)
    Sh = link(bpy.data.objects.new('Shin' + side, None)); Sh.parent = L_; Sh.location = (0, 0, -.43)
    join('PantShin' + side, [tube([(.015, .0635, .069, 0, .002), (-.08, .0625, .071, 0, -.004), (-.18, .0600, .068, 0, -.006), (-.29, .0560, .062, 0, -.004), (-.37, .0545, .060, 0, -.002), (-.410, .0560, .064, 0, .002)], 'Bottom', 16, 3, .0042, 62, sx + 27, lambda t: .4 + 1.5 * max(0, t - .5) + .8 * max(0, .2 - t)), tube([(-.30, .034, .037, 0, -.004), (-.42, .031, .036, 0, -.006)], 'Sock', 12, 1)], Sh)
    join('BareShin' + side, [tube([(.01, .049, .053, 0, .003), (-.06, .050, .057, 0, -.008), (-.14, .0510, .061, 0, -.014), (-.24, .042, .049, 0, -.010), (-.34, .031, .036, 0, -.006), (-.41, .030, .036, 0, -.006)], 'Leg', 16, 3)], Sh)
    gs = G3((-.07, -.10, -.475), (.07, .22, -.36), .003); sole = lambda k: np.maximum(np.maximum(U(ell(gs, (0, .115, -.4555), (.048 * k, .085, .06)), ell(gs, (0, -.022, -.4555), (.038 * k, .060, .06)), .06), -.470 - gs.z), gs.z + .444)
    up = U(ell(gs, (0, .110, -.446), (.0445, .076, .034)), ell(gs, (0, -.018, -.430), (.036, .055, .050)), .040); up = U(up, cap(gs, (0, -.010, -.42), (0, .070, -.432), .036, .034), .03); up = np.maximum(up, -.452 - gs.z); snk = S(up, ell(gs, (0, -.008, -.372), (.030, .036, .035)), .006)
    lace = [rod([(-.022, .035 + .017 * k, -.4035 - .0065 * k), (0, .038 + .017 * k, -.3965 - .0065 * k), (.022, .035 + .017 * k, -.4035 - .0065 * k)], .0026, 'Lace', 3) for k in range(4)]
    join('Sneaker' + side, [mesh(gs, snk, 'Shoe', 400), mesh(gs, sole(1.04), 'Sole', 160)] + lace, Sh)
    lt = U(ell(gs, (0, .125, -.448), (.0385, .080, .028)), ell(gs, (0, -.018, -.432), (.034, .053, .044)), .040); lt = U(lt, cap(gs, (0, -.010, -.425), (0, .065, -.438), .033, .030), .03); lt = np.maximum(lt, -.456 - gs.z); lt = S(lt, ell(gs, (0, -.008, -.378), (.029, .034, .030)), .005); join('Leather' + side, [mesh(gs, lt, 'ShoeL', 420), mesh(gs, sole(.92), 'Belt', 140)], Sh)
    pm = U(ell(gs, (0, .118, -.452), (.036, .074, .021)), ell(gs, (0, -.026, -.434), (.029, .040, .032)), .030); pm = S(pm, ell(gs, (0, .026, -.412), (.0255, .064, .030)), .004); pm = U(pm, ell(gs, (0, .040, -.462), (.030, .110, .010)), .008); pm = np.maximum(pm, -.470 - gs.z); join('Pumps' + side, [mesh(gs, pm, 'ShoeL', 460), rod([(0, -.045, -.445), (0, -.048, -.470)], [.014, .010], 'ShoeL', 8)], Sh)
# --- 傘 (原点=にぎる位置, 上へ伸びる) ---
um = link(bpy.data.objects.new('Umbrella', None)); n, m = 8, 6; V, F = [], []; R_, HT, ZT = .56, .24, .80
for i in range(m + 1):
    t = i / m
    for k in range(n * 4):
        a = k * math.tau / (n * 4); q = abs(math.sin(k % 4 / 4 * math.pi)); r = R_ * t * (1 - .075 * q * t); V.append((r * math.cos(a), r * math.sin(a), ZT - HT * t ** 1.9 - .035 * q * t * (1 - t) + .018 * q * t ** 4))
for i in range(m):
    for k in range(n * 4): F.append((i * 32 + k, (i + 1) * 32 + k, (i + 1) * 32 + (k + 1) % 32, i * 32 + (k + 1) % 32))
join('UmbCloth', [obj(V, F, 'Cloth')], um)
rib = lambda t, a: (R_ * t * math.cos(a), R_ * t * math.sin(a), ZT - HT * t ** 1.9 - .006)
fr = [rod([(0, 0, -.06), (0, 0, ZT + .05)], [.0045, .0040], 'Metal', 8), rod([(0, 0, -.20), (0, 0, .02)], .011, 'Grip', 8), rod([(0, 0, -.20), (.004, 0, -.225), (.022, 0, -.243), (.044, 0, -.238), (.054, 0, -.215)], .011, 'Grip', 8)]
for k in range(n): a = k * math.tau / n; fr += [rod([rib(t, a) for t in (0, .33, .66, .85, 1.02)], .0022, 'Metal', 4), rod([(0, 0, ZT - .30), rib(.5, a)], .0018, 'Metal', 4)]
join('UmbFrame', fr, um)
# 遠く用: 同じ部品を約1/5に減らしたもの (名前は Lo__元の名前)
lo = link(bpy.data.objects.new('HumanLo', None))
for o in [o for o in bpy.data.objects if o.type == 'MESH']:
    q = link(bpy.data.objects.new('Lo__' + o.name, o.data.copy())); q.data.name = q.name; q.parent = lo; apply(q, 'TRIANGULATE'); apply(q, 'DECIMATE', ratio=min(1, max(.16, 60 / max(1, len(q.data.polygons)))))
tot = {o.name: len(o.data.polygons) if all(len(p.vertices) == 3 for p in o.data.polygons) else sum(len(p.vertices) - 2 for p in o.data.polygons) for o in bpy.data.objects if o.type == 'MESH'}; print('TRIS', tot, sum(tot.values()))
tmp = os.path.join(tempfile.mkdtemp(), 'h.glb'); bpy.ops.export_scene.gltf(filepath=tmp, export_format='GLB', export_yup=True, export_apply=True)
b = open(tmp, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); o = 20 + n; bn = struct.unpack('<I', b[o:o + 4])[0]
j['buffers'][0]['uri'] = 'data:application/octet-stream;base64,' + base64.b64encode(b[o + 8:o + 8 + bn]).decode(); open(OUT, 'w').write(json.dumps(j, separators=(',', ':'))); print('WROTE', os.path.getsize(OUT) // 1024, 'KB')
