"""まわりの車 (14車種 + パトカー) を Blender で作る。

  python build_cars.py ../cars.json                 # 全車種
  python build_cars.py ../cars.json sedan kei       # 一部だけ (確認用)

車体は「上面の線・肩の線・下面の線・幅」から張った1枚の曲面。窓・ライト・グリル・ドアの継ぎ目は
その面を輪郭どおりに切って材質を分けるので、段差やすき間が出ない。
Car_xxx = 近くで見る用, CarLo_xxx = 遠く用 (軽い)。座標: +Y が前, +Z が上, メートル。
"""
import sys, math, json, struct, base64, os, tempfile
A_ = sys.argv[1:]; OUT = A_[0]; ONLY = set(A_[1:])
HERE = os.path.dirname(os.path.abspath(__file__)); S_ = open(os.path.join(HERE, 'build_models.py')).read()
sys.argv = ['x', OUT]
exec(S_[:S_.index('# ---------- cars ----------')])                       # 共通の道具 (box, cyl, tube, join ...)
exec(S_[S_.index("mat('Steel'"):S_.index('# ---- 追加車種 ----')])         # トラックの荷台
exec(S_[S_.index('def sphere('):S_.index('def limb(')])
from mathutils import Vector
from mathutils.bvhtree import BVHTree
for n in ('Lens', 'NPlate', 'PBlack', 'Seat', 'RedP', 'RedL'): mat(n, (.05, .05, .05), .1, .2)
ORDER = ['Paint', 'Glass', 'Black', 'Lens', 'Head', 'Tail', 'Indicator', 'Chrome', 'PBlack', 'Steel', 'RedP', 'RedL']; MI = {n: i for i, n in enumerate(ORDER)}
sst = lambda t: 0 if t <= 0 else 1 if t >= 1 else t * t * (3 - 2 * t)
lerp = lambda a, b, t: a + (b - a) * t

class Curve:  # 単調3次補間 + 角を少し丸める
    def __init__(s, P, sm=0.0):
        s.P = sorted(P); s.sm = sm; X = [p[0] for p in s.P]; Y = [p[1] for p in s.P]; n = len(X)
        d = [(Y[i + 1] - Y[i]) / (X[i + 1] - X[i]) for i in range(n - 1)]; m = [d[0]] + [0 if d[i - 1] * d[i] <= 0 else 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]) for i in range(1, n - 1)] + [d[-1]]
        s.X, s.Y, s.m = X, Y, m
    def raw(s, x):
        X = s.X
        if x <= X[0]: return s.Y[0]
        if x >= X[-1]: return s.Y[-1]
        i = 0
        while X[i + 1] < x: i += 1
        h = X[i + 1] - X[i]; t = (x - X[i]) / h; a, b = s.Y[i], s.Y[i + 1]
        return (2 * t ** 3 - 3 * t * t + 1) * a + (t ** 3 - 2 * t * t + t) * h * s.m[i] + (-2 * t ** 3 + 3 * t * t) * b + (t ** 3 - t * t) * h * s.m[i + 1]
    def __call__(s, x):
        if not s.sm: return s.raw(x)
        return sum(s.raw(x + s.sm * k) * w for k, w in ((-1, .1), (-.5, .22), (0, .36), (.5, .22), (1, .1)))

# ---- 2次元の輪郭 ----
def area(P): return sum(P[i - 1][0] * P[i][1] - P[i][0] * P[i - 1][1] for i in range(len(P))) / 2
def ccw(P): return P if area(P) > 0 else P[::-1]
def fillet(P, r, n=4):
    P = ccw(P); Q = []; L = len(P)
    for i in range(L):
        a, b, c = Vector(P[i - 1]), Vector(P[i]), Vector(P[(i + 1) % L]); rr = r[i] if isinstance(r, (list, tuple)) else r
        d1, d2 = (a - b), (c - b); k = min(rr, d1.length * .45, d2.length * .45); p, q = b + d1.normalized() * k, b + d2.normalized() * k
        if k < .002 or d1.normalized().dot(d2.normalized()) < -.985: Q.append(tuple(b)); continue
        for j in range(n + 1): t = j / n; Q.append(tuple(p * (1 - t) ** 2 + b * 2 * t * (1 - t) + q * t * t))
    return Q
def inset(P, d):
    P = ccw(P); Q = []; L = len(P)
    for i in range(L):
        a, b, c = Vector(P[i - 1]), Vector(P[i]), Vector(P[(i + 1) % L]); u = (b - a); v = (c - b)
        if u.length < 1e-6 or v.length < 1e-6: continue
        u.normalize(); v.normalize(); n1, n2 = Vector((-u.y, u.x)), Vector((-v.y, v.x)); m = n1 + n2
        if m.length < 1e-3: continue
        m.normalize(); Q.append(tuple(b + m * d / max(.35, m.dot(n1))))
    return Q
def strip(pts, w):
    P = [Vector(p) for p in pts]; L, R = [], []
    for i, p in enumerate(P):
        d = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized(); n = Vector((-d.y, d.x)) * w / 2; L.append(tuple(p + n)); R.append(tuple(p - n))
    return ccw(L + R[::-1])
def circ(cx, cy, r, n=14): return [(cx + r * math.cos(k * math.tau / n), cy + r * math.sin(k * math.tau / n)) for k in range(n)]
def inside(P, u, v):
    r = False; j = len(P) - 1
    for i in range(len(P)):
        (a, b), (c, d) = P[i], P[j]
        if (b > v) != (d > v) and u < (c - a) * (v - b) / (d - b) + a: r = not r
        j = i
    return r
AX = {'x': (1, 2), 'y': (0, 2), 'z': (0, 1)}

class Body:
    """曲面を張り、輪郭で切って材質を分ける"""
    def __init__(s, c, hi):
        s.c = c; s.hi = hi; L, W = c['L'], c['W']; s.hw = W / 2; s.y0, s.y1 = c.get('y0', -L / 2), c.get('y1', L / 2)
        s.top, s.belt, s.bot = Curve(c['top'], c.get('sm', .05)), Curve(c['belt'], .08), Curve(c['bot'], .05); s.wid = Curve(c['wid'], .1); s.bow = Curve(c['bow'], .1)
        s.lean, s.shelf = c.get('lean', .22), c.get('shelf', .04); s.rc = c.get('rc', .085); s.crown = c.get('crown', .03)
        n = 60 if hi else 22; ys = [lerp(s.y0, s.y1, k / 400) for k in range(401)]; acc = [0]
        for a, b in zip(ys, ys[1:]): acc.append(acc[-1] + math.hypot(b - a, 1.3 * (s.top(b) - s.top(a))))
        st = []; j = 0
        for k in range(n + 1):
            t = acc[-1] * k / n
            while j < 399 and acc[j + 1] < t: j += 1
            st.append(lerp(ys[j], ys[j + 1], min(1, (t - acc[j]) / max(1e-9, acc[j + 1] - acc[j]))))
        rings = [[s.warp(x, y, z) for x, z in s.section(y)] for y in st]; rb, rf = rings[0], rings[-1]
        def cap(y, sg, dep):  # 前後の面 (中央へ向かってふくらむ)
            sec = s.section(y); zc = (sec[0][1] + max(p[1] for p in sec)) / 2; R = []
            for q in ((.985, .955, .90, .80, .66, .5, .33, .16, .02) if hi else (.95, .75, .4, .02)):
                e = dep * (1 - q ** 3.2) ** (1 / 1.6); R.append([s.warp(x * q, y + sg * e, zc + (z - zc) * q, y) for x, z in sec])
            return R
        dF, dR = c.get('capF', .07), c.get('capR', .05); rings = cap(s.y0 + dR, -1, dR)[::-1] + [r for r, y in zip(rings, st) if s.y0 + dR - .001 < y < s.y1 - dF + .001] + cap(s.y1 - dF, 1, dF)
        bm = bmesh.new(); V = [[bm.verts.new(p) for p in r] for r in rings]; m = len(V[0])
        for i in range(len(V) - 1):
            for k in range(m): bm.faces.new((V[i][k], V[i][(k + 1) % m], V[i + 1][(k + 1) % m], V[i + 1][k]))
        bm.faces.new(V[0]); bm.faces.new(V[-1]); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
        bm.normal_update(); s.bm = bm; s.src = bm.copy(); s.src.verts.ensure_lookup_table(); s.src.faces.ensure_lookup_table(); s.bvh = BVHTree.FromBMesh(s.src); s.lift = {}
        for f in bm.faces: f.material_index = MI['Black'] if f.normal.z < -.7 else 0
    def warp(s, x, y, z, yb=None):
        y2 = y - s.bow(y if yb is None else yb) * (abs(x) / s.hw) ** 2.6; ax = abs(x)
        if ax > s.hw * .8 and z < s.belt(y) + .02:  # ホイールアーチのふくらみ
            for wy in s.c['wheels']: d = math.hypot(y2 - wy, z - s.c['wr']); x += math.copysign(s.c.get('flare', .014) * math.exp(-((d - s.c['wr'] - .055) / .05) ** 2), x)
        return (x, y2, z)
    def section(s, y):
        zb, zs, zt = s.bot(y), s.belt(y), s.top(y); w = s.hw * s.wid(y); zt = max(zt, zs + .025); h = zt - zs; hi = s.hi; P = []
        P += [(0, zb), (w * .45, zb), (w - .12, zb), (w - .06, zb + .012), (w - .034, zb + .04)] if hi else [(0, zb), (w - .08, zb)]
        n = 13 if hi else 4; cr = s.c.get('crease', .68); z0 = zb + .075
        for k in range(n + 1):
            t = k / n; x = w - .034 * (1 - t) ** 2.4 - .022 * t ** 5; d = t - cr
            if hi: x += .010 * math.exp(-abs(d) / .10) - .012 * math.exp(-((t - .38) / .17) ** 2) + .006 * math.exp(-((t - .06) / .06) ** 2)
            P.append((x, z0 + (zs - z0) * t))
        g = sst(h / .22); xs = w - .022 - s.shelf * g; r = min(s.rc, h * .7); lean = s.lean
        if hi and s.shelf: P.append((w - .034 - s.shelf * .45 * g, zs + .010 * min(1, h / .05)))
        n = 7 if hi else 2; zq = zt - r
        for k in range(n + 1): t = k / n; z = lerp(zs + min(.016, h * .3), zq, t); hh = z - zs; P.append((xs - lean * hh - .10 * lean * hh * hh, z))
        xe, ze = P[-1]; xt = xe - r * (.55 + lean); s.xt = xt; n = 6 if hi else 1; cz = lambda x: zt - s.crown * (x / max(.1, xt)) ** 2
        for k in range(1, n + 1): t = k / (n if hi else 1); a, b, c_ = (xe, ze), (xe - lean * r * .8, cz(xt) + .002), (xt, cz(xt)); P.append(tuple(a[i] * (1 - t) ** 2 + b[i] * 2 * t * (1 - t) + c_[i] * t * t for i in (0, 1)))
        n = 10 if hi else 3
        for k in range(1, n + 1):
            x = xt * (1 - k / n); hood = s.c.get('hood', 0) * (1 - g) if hi else 0; P.append((x, cz(x) + hood * math.exp(-((x - .52 * s.hw) / .05) ** 2)))
        return P + [(-x, z) for x, z in P[-2:0:-1]]
    def region(s, ax, poly, m, pred=None, depth=0, cut=True):
        bm = s.bm; iu, iv = AX[ax]; P = ccw(poly); us = [p[0] for p in P]; vs = [p[1] for p in P]; lo, hi_ = (min(us), min(vs)), (max(us), max(vs)); C = set()
        for f in bm.faces:
            q = [(v.co[iu], v.co[iv]) for v in f.verts]
            if max(a for a, _ in q) < lo[0] or min(a for a, _ in q) > hi_[0] or max(b for _, b in q) < lo[1] or min(b for _, b in q) > hi_[1]: continue
            if pred and not pred(f.calc_center_median(), f.normal): continue
            C.add(f)
        if cut:
            for i in range(len(P)):
                a, b = P[i - 1], P[i]; e0, e1 = (min(a[0], b[0]) - 1e-5, min(a[1], b[1]) - 1e-5), (max(a[0], b[0]) + 1e-5, max(a[1], b[1]) + 1e-5); no = [0, 0, 0]; no[iu], no[iv] = -(b[1] - a[1]), b[0] - a[0]; no = Vector(no)
                if no.length < 1e-6: continue
                co = [0, 0, 0]; co[iu], co[iv] = a; co = Vector(co); no.normalize(); T = []
                for f in C:
                    q = [v.co for v in f.verts]
                    if max(v[iu] for v in q) < e0[0] or min(v[iu] for v in q) > e1[0] or max(v[iv] for v in q) < e0[1] or min(v[iv] for v in q) > e1[1]: continue
                    D = [(v - co).dot(no) for v in q]
                    if min(D) < -1e-4 and max(D) > 1e-4: T.append(f)
                if not T: continue
                C -= set(T); es = {e for f in T for e in f.edges}; vs_ = {v for f in T for v in f.verts}
                r = bmesh.ops.bisect_plane(bm, geom=T + list(es) + list(vs_), dist=1e-5, plane_co=co, plane_no=no); C |= {g for g in r['geom'] if isinstance(g, bmesh.types.BMFace)}
        R = [f for f in C if f.is_valid and inside(P, f.calc_center_median()[iu], f.calc_center_median()[iv])]
        for f in R: f.material_index = MI[m]
        if depth:
            Rs = set(R)
            for v in {v for f in R for v in f.verts}:
                if all(f in Rs for f in v.link_faces): v.co += Vector(depth)
        return R
    def slice(s, ax, val, pred):  # 軸に垂直な面で切っておく (ライトの後ろ端など)
        no = Vector([1 if i == ax else 0 for i in range(3)]); T = [f for f in s.bm.faces if min(v.co[ax] for v in f.verts) < val < max(v.co[ax] for v in f.verts) and pred(f.calc_center_median())]
        if T: bmesh.ops.bisect_plane(s.bm, geom=T + list({e for f in T for e in f.edges}) + list({v for f in T for v in f.verts}), dist=1e-5, plane_co=no * val, plane_no=no)
    def xtop(s, y): s.section(y); return s.xt
    def dlo(s, off):  # 横窓の輪郭: 屋根の線を内側へ off だけ寄せ、肩の線で切る
        P = []
        for k in range(161):
            y = lerp(s.y0 + .1, s.y1 - .1, k / 160); e = .01; d = Vector((e * 2, s.top(y + e) - s.top(y - e))).normalized(); z = s.top(y) - s.crown; u = y - s.bow(y) * ((s.xtop(y) + .03) / s.hw) ** 2.6
            q = (u + d.y * off, z - d.x * off)
            if q[1] > s.belt(q[0]) + .03 and (not P or q[0] > P[-1][0] + .012): P.append(q)
        a, b = P[0], P[-1]; lo = [(lerp(a[0], b[0], k / 8), s.belt(lerp(a[0], b[0], k / 8)) + .028) for k in range(9)]
        return P, lo
    def on(s, x, z, front=True):  # 前/後ろの面の y
        d = Vector((0, -1, 0)) if front else Vector((0, 1, 0)); h = s.bvh.ray_cast(Vector((x, 9 if front else -9, z)), d); return h[0].y if h[0] else (s.y1 if front else s.y0)
    def side(s, y, z): h = s.bvh.ray_cast(Vector((9, y, z)), Vector((-1, 0, 0))); return h[0].x if h[0] else s.hw
    def arches(s):
        bm = s.bm; R = s.c['wr'] + .045
        for wy in s.c['wheels']:
            P = circ(wy, s.c['wr'], R, 34 if s.hi else 12); dead = s.region('x', P, 'Black', lambda c, n: abs(c.x) > s.hw * .5)
            bmesh.ops.delete(bm, geom=dead, context='FACES'); E = [e for e in bm.edges if e.is_boundary and all(abs(math.hypot(v.co.y - wy, v.co.z - s.c['wr']) - R) < .02 and abs(v.co.x) > s.hw * .5 for v in e.verts)]
            r = bmesh.ops.extrude_edge_only(bm, edges=E)
            for v in [g for g in r['geom'] if isinstance(g, bmesh.types.BMVert)]: v.co.x -= math.copysign(.30, v.co.x); d = Vector((0, v.co.y - wy, v.co.z - s.c['wr'])); v.co += d * .06
            for f in [g for g in r['geom'] if isinstance(g, bmesh.types.BMFace)]: f.material_index = MI['Black']; s.lift[f] = 1
    def done(s, name):
        bm = s.bm; bm.normal_update(); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.0008 if s.hi else .004); bmesh.ops.dissolve_limit(bm, angle_limit=.045 if s.hi else .17, verts=bm.verts, edges=bm.edges, delimit={'MATERIAL'})
        bmesh.ops.triangulate(bm, faces=bm.faces); bm.verts.ensure_lookup_table(); bmesh.ops.dissolve_degenerate(bm, dist=1e-5, edges=bm.edges); bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3])
        N = []; bm.normal_update()
        for v in bm.verts:
            loc, no, i, d = s.bvh.find_nearest(v.co); f = s.src.faces[i]; ps = [q.co for q in f.verts]; ws = [1 / (1e-5 + (p - loc).length_squared) for p in ps]
            n = sum((q.normal * w for q, w in zip(f.verts, ws)), Vector()); n.normalize(); N.append(tuple(n) if d < .006 else tuple(v.normal))
        ob = mesh_obj(name, bm); add_mat(ob, *ORDER); smooth(ob); ob.data.normals_split_custom_set_from_vertices(N); s.src.free(); return ob

def lathe(name, prof, m, seg, loc, sx):  # prof: (半径, 外向きの位置)
    bm = bmesh.new(); R = [[bm.verts.new((loc[0] + sx * o, loc[1] + r * math.cos(k * math.tau / seg), loc[2] + r * math.sin(k * math.tau / seg))) for k in range(seg)] for r, o in prof]
    for a, b in zip(R, R[1:]):
        for k in range(seg): bm.faces.new((a[k], a[(k + 1) % seg], b[(k + 1) % seg], b[k]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.normal_update()
    f = max(bm.faces, key=lambda f: f.calc_center_median().x * sx)
    if f.normal.x * sx < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
    ob = mesh_obj(name, bm); add_mat(ob, m); smooth(ob); return ob
def wheel2(x, y, wr, tw, style, hi):
    sx = 1 if x > 0 else -1; h = tw / 2; rr = wr * style.get('rim', .69); seg = 32 if hi else 12; L = (x, y, wr)
    if not hi: return [lathe('t', [(wr - .02, -h), (wr, -h + .03), (wr, h - .03), (rr, h)], 'Tire', seg, L, sx), lathe('r', [(rr, h - .002), (rr * .9, h - .03), (.02, h - .03)], 'Rim', seg, L, sx)]
    p = [lathe('t', [(rr, -h), (wr - .03, -h), (wr - .006, -h + .02), (wr, -h + .035), (wr, h - .035), (wr - .006, h - .018), (wr - .026, h - .002), (wr - .045, h + .003), (rr + .008, h - .004), (rr, h - .012)], 'Tire', seg, L, sx),
         lathe('r', [(rr + .004, h - .006), (rr - .002, h + .001), (rr - .012, h - .002), (rr - .02, h - .03), (rr - .025, -h * .2)], 'Rim', seg, L, sx), lathe('bk', [(rr - .02, h - .10), (.01, h - .10)], 'Tire', 20, L, sx),
         lathe('disc', [(rr * .74, h - .085), (rr * .74, h - .078), (rr * .35, h - .078)], 'Rim', 24, L, sx)]
    n = style.get('n', 5); tw_ = style.get('twin', 0); w = style.get('w', .034); dish = style.get('dish', .02); bm = bmesh.new()
    for k in range(n):
        for o in ((-tw_, tw_) if tw_ else (0,)):
            a = k * math.tau / n + .3; R = [(rr * .16, w * 1.15, h - dish), (rr * .55, w * .85, h - dish * .7 + .004), (rr - .010, w * .95, h - .010)]; prev = None
            for r, ww, z in R:
                aa = a + o * (1 if r > rr * .3 else .5); u = Vector((0, math.cos(aa), math.sin(aa))); t = Vector((0, -u.z, u.y)); X = Vector((sx, 0, 0)); c = Vector(L) + u * r
                q = [bm.verts.new(c + t * f * ww / 2 + X * (z + g)) for f, g in ((-1, -.03), (-.72, 0), (.72, 0), (1, -.03))]
                if prev:
                    for i in range(3): bm.faces.new((prev[i], prev[i + 1], q[i + 1], q[i]))
                prev = q
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.normal_update()
    bad = [f for f in bm.faces if f.normal.x * sx < -.05]
    if bad: bmesh.ops.reverse_faces(bm, faces=bad)
    ob = mesh_obj('sp', bm); add_mat(ob, 'Rim'); p.append(ob)
    p.append(lathe('hub', [(rr * .24, h - dish - .02), (rr * .22, h - dish + .004), (rr * .13, h - dish + .010), (rr * .12, h - dish + .006), (.002, h - dish + .007)], 'Rim', 18, L, sx)); return p

def cab_ring2(s): _, h, a, b = s; return [(-h, a), (-h + .02, b), (0, b + .010), (h - .02, b), (h, a)]
def plate(y, z, back, m='NPlate'):
    bm = bmesh.new(); s = -1 if back else 1; uv = bm.loops.layers.uv.new('UVMap'); q = [bm.verts.new((s * a * .165, y + s * .012, z + b * .0825)) for a, b in ((1, -1), (-1, -1), (-1, 1), (1, 1))]; f = bm.faces.new(q)
    for l, t in zip(f.loops, ((0, 0), (1, 0), (1, 1), (0, 1))): l[uv].uv = t
    ob = mesh_obj('pl', bm); add_mat(ob, m); return ob

def build(name, c, hi, police=False):
    b = Body(c, hi); hw = b.hw; Y1, Y0 = b.y1, b.y0; R = b.region; F = lambda d: (lambda p, n: p.y > Y1 - d); B = lambda d: (lambda p, n: p.y < Y0 + d); parts = []
    sym = lambda P: [P, [(-x, z) for x, z in P]]
    side = lambda p, n: abs(n.x) > .45
    if police: R('x', [(-9, 0), (9, 0)] + [(lerp(9, -9, k / 40), b.belt(lerp(9, -9, k / 40)) - .035) for k in range(41)], 'PBlack', lambda p, n: n.z < .72 and p.z < .93)
    if 'stripe' in c: z0, z1 = c['stripe']; R('x', [(-9, z0), (9, z0), (9, z1), (-9, z1)], 'RedP')
    # --- 下まわりの樹脂 ---
    cl = c.get('clad', .045)
    R('x', [(-9, 0), (9, 0)] + [(lerp(9, -9, k / 30), b.bot(lerp(9, -9, k / 30)) + cl) for k in range(31)], 'Black')
    if c.get('archclad') and hi:
        for wy in c['wheels']: R('x', circ(wy, c['wr'], c['wr'] + .105, 30), 'Black', lambda p, n: abs(p.x) > hw * .8 and p.z < c['wr'] * 2 + .3)
    # --- 横窓 ---
    if c.get('dlo', True):
        up, lo = b.dlo(c.get('pillar', .085)); full = lo[::-1] + up; ya, yb = up[0][0] + c.get('dloR', 0), up[-1][0]; full = ccw(full)
        clipY = lambda P, a, z: [(min(max(u, a), z), v) for u, v in P]
        def window(a, z, m, d):
            Q = []
            for u, v in full:
                q = (min(max(u, a), z), v)
                if not Q or math.hypot(q[0] - Q[-1][0], q[1] - Q[-1][1]) > .004: Q.append(q)
            zs = [v for u, v in Q]
            if max(zs) - min(zs) < .05: return
            R('x', inset(Q, d) if d else Q, m, lambda p, n: abs(n.x) > .3 and p.z > b.belt(p.y) + .012)
        cuts = c['pil']; ed = [ya] + cuts + [yb]
        window(ya, yb, 'Black', 0)
        if hi and c.get('belt_chrome', 1): R('x', strip([(lerp(ya + .02, yb - .03, k / 14), b.belt(lerp(ya, yb, k / 14)) + .03) for k in range(15)], .012), 'Chrome', side)
        # 窓ごと: 実際の屋根線で切り直して傾いた柱に沿わせる
        for a, z in zip(ed, ed[1:]):
            if z - a > .14: 
                Q = [(u, v) for u, v in full]; P = []
                for (u0, v0), (u1, v1) in zip(Q, Q[1:] + Q[:1]):  # 縦線で切り取り
                    for lim, sg in ((a + .028, 1), (z - .028, -1)): pass
                    P.append((u0, v0))
                for lim, sg in ((a + .030, 1), (z - .030, -1)):
                    N = []
                    for i in range(len(P)):
                        p, q = P[i - 1], P[i]; ip, iq = (p[0] - lim) * sg >= 0, (q[0] - lim) * sg >= 0
                        if ip != iq: t = (lim - p[0]) / (q[0] - p[0]); N.append((lim, p[1] + t * (q[1] - p[1])))
                        if iq: N.append(q)
                    P = N
                if len(P) > 2: R('x', inset(P, .016), 'Glass', lambda p, n: abs(n.x) > .3 and p.z > b.belt(p.y) + .012)
    # --- フロントガラス / リアガラス (前後から見た輪郭) ---
    for key, sg in (('ws', 1), ('rw', -1)):
        if key not in c: continue
        ya, yb = c[key]; E = [];
        for k in range(13): y = lerp(ya, yb, k / 12); E.append((b.xtop(y) - .012 + (.0 if k else .01), b.top(y) - (.012 if k > 8 else 0) + (.012 if k == 0 else 0)))
        E = [E[0]] + [e for a, e in zip(E, E[1:]) if e[1] > a[1] + .002]; P = fillet(E + [(-x, z) for x, z in E[::-1]], .05, 3); lo_, hi__ = min(ya, yb) - .5, max(ya, yb) + .25; zlo = E[0][1]
        pr = lambda p, n, sg=sg, lo_=lo_, hi__=hi__: lo_ < p.y < hi__ and n.y * sg > .10 and abs(n.x) < .75 and n.z > -.2
        R('y', P, 'Black', pr); R('y', inset(P, .026), 'Glass', pr)
    # --- 前の顔 ---
    yl = Y1 - c.get('lampY', .50)
    for P in c.get('front', []):
        m, ply, dep = P[0], P[1], (P[2] if len(P) > 2 else 0); lim = c.get('lampY', .5)
        if not hi and m not in ('Head', 'Black', 'Lens', 'Indicator'): continue
        for Q in (sym(ply) if min(p[0] for p in ply) > .001 else [ply]):
            pr = lambda p, n: p.y > Y1 - lim and n.z < .93
            b.slice(1, Y1 - lim, lambda p: min(q[1] for q in ply) - .05 < p.z < max(q[1] for q in ply) + .05); R('y', Q, m, pr)
            if dep and hi: R('y', inset(Q, .012), m, pr, (0, -dep, 0))
    for P in c.get('rear', []):
        m, ply, dep = P[0], P[1], (P[2] if len(P) > 2 else 0); lim = c.get('tailY', .34)
        if not hi and m not in ('Tail', 'Black', 'Lens'): continue
        for Q in (sym(ply) if min(p[0] for p in ply) > .001 else [ply]):
            pr = lambda p, n: p.y < Y0 + lim and n.z < .93
            b.slice(1, Y0 + lim, lambda p: min(q[1] for q in ply) - .05 < p.z < max(q[1] for q in ply) + .05); R('y', Q, m, pr)
            if dep and hi: R('y', inset(Q, .012), m, pr, (0, dep, 0))
    # --- 継ぎ目 ---
    if hi:
        G = .0085; low = lambda y: b.bot(y) + cl + .03; painted = lambda p, n: abs(n.x) > .4
        def seam(ax, pts, pred):
            keep = {f: f.material_index for f in b.bm.faces if f.material_index in (1, 3, 4, 5, 6)}
            for f in R(ax, strip(pts, G), 'Black', pred): pass
        seam_ = lambda ax, pts, pred: R(ax, strip(pts, G), 'Black', lambda p, n: pred(p, n))
        for d in c.get('doors', []): seam_('x', [(d[0], b.belt(d[0]) + .028), (d[1], lerp(low(d[1]), b.belt(d[1]), .55)), (d[2], low(d[2]) + .01)], painted)
        if c.get('doors'): a, z = min(d[2] for d in c['doors']), max(d[2] for d in c['doors']); seam_('x', [(lerp(a, z, k / 8), low(lerp(a, z, k / 8)) + .01) for k in range(9)], painted)
        if 'hoodseam' in c:
            h0, h1, hx = c['hoodseam']; bw = lambda x, y: y - b.bow(y) * (abs(x) / hw) ** 2.6
            up_ = lambda p, n: n.z > .35 and p.y > h0 - .3
            for sx in (-1, 1): seam_('z', [(sx * lerp(hx, hx * .93, k / 8), bw(hx, lerp(h0, h1, k / 8))) for k in range(9)], up_)
            seam_('z', [(lerp(-hx * .93, hx * .93, k / 14), bw(lerp(-hx * .93, hx * .93, k / 14), h1)) for k in range(15)], up_)
        for z, d in c.get('bseam', []):  # バンパーと車体の境目
            seam_('y', [(-hw * 1.2, z), (hw * 1.2, z)], (F(.42) if d > 0 else B(.3)))
        if 'trunk' in c:
            zt, zl, tx = c['trunk']; pr = lambda p, n: p.y < Y0 + c.get('trY', .5) and n.y < -.1
            for sx in (-1, 1): seam_('y', [(sx * tx, zt), (sx * tx * .99, lerp(zt, zl, .7)), (sx * tx * .9, zl)], pr)
            seam_('y', [(-tx * .9, zl), (tx * .9, zl)], pr)
        if 'fuel' in c: fy, fz = c['fuel']; P = fillet([(fy - .08, fz - .07), (fy + .08, fz - .07), (fy + .08, fz + .07), (fy - .08, fz + .07)], .03, 3); seam_('x', P + [P[0]], lambda p, n: p.x < -hw * .7)
        for ax, pts, w_, m, pk in c.get('lines', []): R(ax, strip(pts, w_), m, {'side': side, 'any': None}[pk])
    b.arches(); parts.append(b.done('body'))
    # --- 車輪 ---
    st = c.get('rim', {}); tw = c.get('tw', .20)
    for wy in c['wheels']:
        for sx in (-1, 1): parts += wheel2(sx * (hw - tw / 2 - .012), wy, c['wr'], tw, st, hi)
    for wy in c['wheels']:
        o = cyl('well', c['wr'] + .062, c['W'] - .54, (0, wy, c['wr']), 'Black', seg=20 if hi else 8); lim = c['wr'] - b.bot(wy) - .03
        for v in o.data.vertices:  # 車体の下には出さない (軸は局所Z, 上下は局所X)
            if -v.co.x < -lim: v.co.x = lim
        parts.append(o)
    zb = min(p[1] for p in c['bot']); parts.append(box('under', (c['W'] * .6, (Y1 - Y0) * .86, .22), (0, (Y0 + Y1) / 2, zb + .16), 'Black'))
    # --- 室内 (濃いガラス越しに見える) ---
    if 'seats' in c:
        zbl = b.belt(0); fl = zbl - .28; ya, yb = c['cabin']; parts.append(box('tub', (c['W'] - .2, yb - ya, .1), (0, (ya + yb) / 2, fl), 'Black')); xs = hw * .46
        if hi:
            parts.append(box('dashb', (c['W'] - .26, .34, .14), (0, yb + .02, zbl - .05), 'Black', bevel=.03))
            for y in c['seats']:
                for sx in (-1, 1):
                    o = box('seat', (.44, .13, .62), (sx * xs, y, zbl + .02), 'Black', bevel=.04); o.rotation_euler = (.16, 0, 0); hz_ = min(zbl + .41, b.top(y - .09) - .17); o.location.z = hz_ - .39; parts += [o, box('hr', (.24, .09, .15), (sx * xs, y - .09, hz_), 'Black', bevel=.03)]
            y = c['seats'][0]; o = lathe('sw', [(.165, 0), (.178, .012), (.19, 0), (.178, -.012), (.165, 0)], 'Black', 16, (0, 0, 0), 1); o.rotation_euler = (0, 0, math.pi / 2 ); o.location = (xs, y + .52, zbl + .06); parts.append(o)
    # --- 小物 ---
    pls = []
    if c.get('pF'): pls.append(plate(max(b.on(x, c['pF'] + dz) for x in (-.16, 0, .16) for dz in (-.08, .08)), c['pF'], False))
    if c.get('pR'): pls.append(plate(min(b.on(x, c['pR'] + dz, False) for x in (-.16, 0, .16) for dz in (-.08, .08)), c['pR'], True))
    if 'mir' in c:
        my, mz = c['mir']; mx = b.side(my, mz)
        for sx in (-1, 1):
            o = box('mir', (.21, .11, .135), (sx * (mx + .115), my, mz + .045), 'Paint', bevel=.045 if hi else 0); smooth(o); o.data.transform(__import__('mathutils').Matrix.Shear('XY', 4, (0, 0))); parts.append(o)
            if hi: parts += [box('mirg', (.165, .01, .10), (sx * (mx + .118), my - .053, mz + .045), 'Chrome', bevel=.004), box('mirs', (.12, .05, .03), (sx * (mx + .03), my + .01, mz - .012), 'Black', bevel=.008), box('miri', (.09, .012, .014), (sx * (mx + .15), my + .055, mz + .04), 'Indicator')]
    if hi:
        for y in c.get('handles', []):
            z = b.belt(y) - c.get('hz', .085)
            for sx in (-1, 1): parts.append(box('dh', (.028, .17, .024), (sx * (b.side(y, z) + .010), y, z), c.get('hm', 'Paint'), bevel=.008))
        if 'ws' in c:
            y0, y1 = c['ws']
            for x0, x1 in ((-.50, .02), (.02, .54)):  # ワイパー
                pt = lambda x, t: Vector((x * hw / .85, lerp(y0, y1, t) - b.bow(lerp(y0, y1, t)) * (abs(x)) ** 2.6, b.top(lerp(y0, y1, t)) - b.crown * x * x * 1.2 + .012)); parts.append(tube('wip', pt(x0, .10), pt(x1, .05), .007, 'Black', 5))
        if c.get('fin'): y = c['fin']; o = box('fin', (.035, .16, .06), (0, y, b.top(y) + .02), 'Paint', bevel=.015); parts.append(o)
        for x, z in c.get('exh', []): parts.append(cyl('ex', .034, .12, (x, b.on(x, z + .05, False) + .035, z), 'Chrome', axis='Y', seg=14, cap=False))
        for r in c.get('rails', []):
            for sx in (-1, 1): x = b.xtop(sum(r) / 2) + .012; parts += [tube('rail', (sx * x, r[0], b.top(r[0]) + .025), (sx * x, r[1], b.top(r[1]) + .025), .016, c.get('railm', 'Black'), 8)] + [box('rf', (.03, .08, .05), (sx * x, y, b.top(y)), 'Black') for y in r]
        if 'spoil' in c:
            y, z, w_, d = c['spoil']; z = b.top(y + d * .5) - .022; y -= .02
            S = [(-d * .5, -.052, -.012), (0, -.040, .004), (d * .5, -.050, .008)]; o = loft('spo', [(y + a, w_ / 2 * (1 - .05 * (a < 0)), z + lo, z + hi_) for a, lo, hi_ in S], cab_ring2); add_mat(o, 'Paint'); smooth(o); modifier_apply(o, 'BEVEL', width=.006, segments=2, limit_method='ANGLE'); parts += [o, box('hms', (.34, .012, .016), (0, y - d / 2 - .003, z - .032), 'Tail')]
    if c.get('extra'): parts += c['extra'](b, hi)
    return parts, pls

# ================= 車種 =================
f = fillet
def lampset(x0, x1, z0, z1, style='wide'):
    """薄い切れ長ヘッドライト: 黒いレンズの中に LED ユニットと細いデイライト"""
    zm = (z0 + z1) / 2; h = z1 - z0; o = f([(x0, z0 + h * .30), (x1, z0), (x1 + .10, z1 - h * .05), (x0 + .02, z1 - h * .12)], .03)
    out = [('Lens', o)]; n = 2 if x1 - x0 < .33 else 3
    for k in range(n): t = (k + .7) / (n + .35); out.append(('Head', circ(lerp(x0, x1, t), zm + h * .04, h * .21, 12)))
    out += [('Head', strip([(x0 + .03, z0 + h * .36), (lerp(x0, x1, .5), z0 + h * .20), (x1 - .02, z0 + h * .13)], .014)), ('Indicator', f([(x1 - .015, z0 + h * .3), (x1 + .04, z0 + h * .3), (x1 + .04, z1 - h * .3), (x1 - .015, z1 - h * .3)], .01, 2))]; return out
def bars(w0, w1, z0, z1, n, th=.010, m='Chrome'): return [(m, [(-lerp(w0, w1, t) , lerp(z0, z1, t) - th / 2), (lerp(w0, w1, t), lerp(z0, z1, t) - th / 2), (lerp(w0, w1, t), lerp(z0, z1, t) + th / 2), (-lerp(w0, w1, t), lerp(z0, z1, t) + th / 2)]) for t in [(k + 1) / (n + 1) for k in range(n)]]
def grille(wt, wb, z0, z1, n=4, frame=True, dep=.02): return ([('Chrome', f([(-wb, z0), (wb, z0), (wt, z1), (-wt, z1)], .035))] if frame else []) + [('Black', f([(-wb + .012, z0 + .012), (wb - .012, z0 + .012), (wt - .014, z1 - .012), (-wt + .014, z1 - .012)], .03), dep)] + (bars(wb - .03, wt - .03, z0, z1, n) if n else [])
def intake(wt, wb, z0, z1): return [('Black', f([(-wb, z0), (wb, z0), (wt, z1), (-wt, z1)], .03), .03)]
def fog(x, z): return [('Black', f([(x - .10, z - .055), (x + .09, z - .055), (x + .11, z + .05), (x - .06, z + .05)], .02), .015), ('Head', circ(x + .01, z, .026, 10))]
def tail_h(x0, x1, z0, z1):  # 横長テール
    h = z1 - z0; return [('Tail', f([(x0, z0 + h * .15), (x1, z0), (x1 + .1, z1), (x0 + .02, z1 - h * .05)], .025)), ('Lens', strip([(x0 + .04, z0 + h * .36), (x1 + .1, z0 + h * .30)], .012)), ('Head', f([(x0 + .02, z0 + h * .44), (x0 + .10, z0 + h * .42), (x0 + .10, z0 + h * .64), (x0 + .025, z0 + h * .66)], .008, 2)), ('Indicator', f([(x0 + .115, z0 + h * .42), (x0 + .20, z0 + h * .41), (x0 + .20, z0 + h * .63), (x0 + .115, z0 + h * .64)], .008, 2))]
def tail_v(x0, x1, z0, z1):  # 縦長テール
    h = z1 - z0; return [('Tail', f([(x0 + .03, z0), (x1, z0), (x1 + .1, z1), (x0, z1)], .03)), ('Indicator', f([(x0 + .035, z0 + h * .32), (x1 + .1, z0 + h * .32), (x1 + .1, z0 + h * .47), (x0 + .03, z0 + h * .47)], .008, 2)), ('Head', f([(x0 + .04, z0 + h * .14), (x1 + .1, z0 + h * .14), (x1 + .1, z0 + h * .29), (x0 + .036, z0 + h * .29)], .008, 2))]
def rbump(w, z0, z1): return [('Black', f([(-w, z0 - .1), (w, z0 - .1), (w * .93, z1), (-w * .93, z1)], .04))]
def refl(x, z): return [('Tail', f([(x - .09, z - .016), (x + .09, z - .016), (x + .09, z + .016), (x - .09, z + .016)], .006, 2))]
def pbox(z): return [('Black', f([(-.23, z - .105), (.23, z - .105), (.23, z + .105), (-.23, z + .105)], .02), .012)]
def swage(b0, b1, z0, z1): return []

C = {}
C['sedan'] = dict(L=4.5, W=1.76, wr=.33, wheels=[-1.38, 1.38], lean=.36, shelf=.045,
    top=[(-2.25, .84), (-2.16, .965), (-1.95, 1.005), (-1.62, 1.03), (-.95, 1.335), (-.55, 1.43), (-.1, 1.455), (.25, 1.425), (.62, 1.27), (1.16, .985), (1.3, .955), (1.8, .885), (2.1, .795), (2.25, .66)],
    belt=[(-2.25, .78), (-2.1, .90), (-1.5, .945), (0, .915), (1.0, .885), (1.7, .815), (2.1, .715), (2.25, .60)], bot=[(-2.25, .36), (-2.0, .24), (-1.0, .20), (1.2, .19), (2.05, .20), (2.25, .26)],
    wid=[(-2.25, .93), (-1.9, .985), (-.8, 1), (1.4, .995), (2.0, .965), (2.25, .90)], bow=[(-2.25, -.17), (-1.6, -.12), (-.6, 0), (.3, .06), (1.1, .15), (1.8, .20), (2.25, .32)],
    ws=(1.13, .37), rw=(-1.58, -.78), pil=[-.92, -.10], doors=[(.98, .99, .93), (-.10, -.10, -.10), (-.99, -.95, -.90)], cabin=(-1.2, .85), seats=[-.18, -1.02], hoodseam=(1.22, 2.02, .70), trunk=(1.0, .62, .64), bseam=[],
    front=grille(.40, .46, .46, .66, 4) + lampset(.47, .80, .575, .70) + intake(.60, .52, .25, .38) + fog(.68, .36), rear=rbump(.62, .30, .40) + tail_h(.42, .80, .735, .865) + pbox(.62) + refl(.62, .45), pF=.40, pR=.62, mir=(.72, .945), handles=[.05, -.80], hm='Chrome', fuel=(-1.55, .76), fin=-.72, exh=[(-.55, .29)], rim=dict(n=5, twin=.17, w=.030), hood=.008)
C['police'] = C['sedan']
C['taxi'] = dict(C['sedan'], L=4.7, W=1.70, wr=.32, wheels=[-1.4, 1.4], lean=.28,
    top=[(-2.35, .84), (-2.25, .955), (-2.05, .99), (-1.66, 1.01), (-1.10, 1.37), (-.7, 1.475), (-.1, 1.50), (.30, 1.465), (.62, 1.31), (1.12, 1.0), (1.28, .96), (1.9, .905), (2.2, .82), (2.35, .68)],
    belt=[(-2.35, .78), (-2.2, .89), (-1.5, .935), (0, .925), (1.0, .90), (1.8, .84), (2.2, .74), (2.35, .62)], bot=[(-2.35, .36), (-2.1, .24), (-1.0, .20), (1.2, .19), (2.15, .20), (2.35, .27)],
    wid=[(-2.35, .94), (-2.0, .985), (-.8, 1), (1.5, .995), (2.1, .97), (2.35, .91)], bow=[(-2.35, -.13), (-1.6, -.09), (-.6, 0), (.3, .06), (1.1, .13), (1.9, .16), (2.35, .26)],
    ws=(1.09, .40), rw=(-1.62, -.95), pil=[-1.05, -.08], doors=[(1.0, 1.0, .95), (-.08, -.08, -.08), (-1.10, -1.02, -.93)], hoodseam=(1.22, 2.12, .69), cabin=(-1.3, .85), seats=[-.18, -1.08], fuel=(-1.6, .76),
    front=grille(.44, .44, .50, .70, 6) + [('Lens', f([(.47, .52), (.80, .52), (.86, .71), (.48, .71)], .03)), ('Head', circ(.56, .62, .055)), ('Head', circ(.70, .62, .055)), ('Indicator', f([(.79, .55), (.84, .55), (.84, .69), (.79, .69)], .01, 2))] + intake(.58, .52, .27, .38), rear=rbump(.6, .30, .40) + tail_h(.40, .78, .73, .86) + pbox(.61) + refl(.60, .45), pF=.42, pR=.61, mir=(.74, .955), handles=[.07, -.84], rim=dict(n=8, w=.045, dish=.01), fin=0)
C['taxi'].pop('fin')
C['taxi']['extra'] = lambda b, hi: [box('ab', (.50, .20, .03), (0, -.05, 1.515), 'Black'), box('an', (.44, .15, .13), (0, -.05, 1.59), 'Head', bevel=.04)] + ([box('ku', (.20, .02, .06), (-.42, .93, 1.02), 'Tail')] if hi else [])
C['hatch'] = dict(L=3.95, W=1.70, wr=.31, wheels=[-1.25, 1.25], lean=.27, shelf=.04, tailY=.42, trY=.9,
    top=[(-1.975, .86), (-1.93, 1.0), (-1.86, 1.12), (-1.55, 1.44), (-1.2, 1.495), (-.5, 1.53), (0, 1.52), (.32, 1.455), (.65, 1.28), (1.12, 1.01), (1.25, .975), (1.6, .895), (1.85, .80), (1.975, .66)],
    belt=[(-1.975, .82), (-1.85, .96), (-1.3, .985), (0, .93), (1.0, .89), (1.5, .82), (1.85, .72), (1.975, .60)], bot=[(-1.975, .38), (-1.8, .25), (-.9, .20), (1.1, .19), (1.8, .20), (1.975, .27)],
    wid=[(-1.975, .92), (-1.7, .98), (-.8, 1), (1.2, .995), (1.75, .96), (1.975, .89)], bow=[(-1.975, -.15), (-1.4, -.09), (-.5, 0), (.3, .07), (1.1, .16), (1.6, .20), (1.975, .31)],
    ws=(1.10, .34), rw=(-1.875, -1.57), pil=[-1.10, -.16], doors=[(.94, .95, .90), (-.16, -.16, -.16), (-1.05, -.93, -.80)], cabin=(-1.5, .8), seats=[-.2, -1.0], hoodseam=(1.17, 1.76, .67), trunk=(1.05, .56, .64),
    front=grille(.30, .36, .58, .66, 1, False) + lampset(.42, .74, .61, .77) + intake(.56, .60, .27, .46) + bars(.52, .52, .29, .45, 2, .012, 'Black') + fog(.70, .37), rear=rbump(.62, .32, .45) + tail_v(.60, .78, .80, 1.06) + pbox(.68) + refl(.64, .49), pF=.41, pR=.68, mir=(.70, .955), handles=[-.02, -.80], fuel=(-1.45, .78), rim=dict(n=6, w=.042), spoil=(-1.62, 1.468, 1.16, .20), hood=.007)
C['kei'] = dict(L=3.4, W=1.48, wr=.28, wheels=[-1.15, 1.15], lean=.12, shelf=.02, rc=.10, tw=.16, tailY=.20, trY=.6, pillar=.09,
    top=[(-1.70, .90), (-1.68, 1.10), (-1.62, 1.50), (-1.52, 1.72), (-1.2, 1.775), (-.3, 1.79), (.45, 1.775), (.72, 1.70), (.92, 1.50), (1.22, 1.10), (1.32, 1.035), (1.52, .97), (1.63, .88), (1.70, .72)],
    belt=[(-1.70, .86), (-1.6, .99), (-1.0, 1.0), (.8, .97), (1.3, .93), (1.55, .84), (1.70, .66)], bot=[(-1.70, .36), (-1.55, .24), (-.8, .20), (1.0, .20), (1.55, .21), (1.70, .28)],
    wid=[(-1.7, .95), (-1.5, .99), (-.5, 1), (1.1, 1), (1.5, .975), (1.7, .91)], bow=[(-1.7, -.09), (-1.2, -.06), (-.3, 0), (.7, .06), (1.2, .12), (1.7, .22)],
    ws=(1.21, .74), rw=(-1.67, -1.55), pil=[-1.02, -.06, .84], doors=[(.98, .98, .86), (-.06, -.06, -.06), (-1.10, -1.02, -.84)], cabin=(-1.4, .9), seats=[-.35, -1.05], hoodseam=(1.27, 1.55, .60), trunk=(1.05, .52, .58),
    front=grille(.34, .34, .63, .72, 1, False, .012) + [('Chrome', strip([(-.36, .73), (.36, .73)], .014)), ('Lens', f([(.40, .60), (.64, .60), (.70, .84), (.40, .81)], .05)), ('Head', circ(.51, .715, .066, 16)), ('Head', strip([(.425, .79), (.52, .805), (.64, .81)], .016)), ('Indicator', f([(.62, .64), (.67, .64), (.67, .78), (.62, .78)], .01, 2))] + intake(.48, .50, .28, .42) + fog(.60, .36), rear=rbump(.54, .30, .40) + tail_v(.59, .69, .80, 1.18) + pbox(.68) + refl(.56, .46), pF=.50, pR=.68, mir=(.80, 1.0), handles=[.10, -.86], hz=.11, fuel=(-1.45, .74), rim=dict(n=7, w=.036, rim=.66), hood=.004)
C['suv'] = dict(L=4.6, W=1.85, wr=.38, wheels=[-1.45, 1.45], lean=.25, shelf=.045, clad=.15, archclad=1, flare=.022, tailY=.40, trY=.8, tw=.23,
    top=[(-2.3, 1.0), (-2.26, 1.12), (-2.18, 1.24), (-1.86, 1.60), (-1.5, 1.69), (-.6, 1.745), (.05, 1.73), (.38, 1.66), (.70, 1.48), (1.20, 1.17), (1.34, 1.13), (1.85, 1.07), (2.15, .97), (2.3, .78)],
    belt=[(-2.3, .96), (-2.15, 1.10), (-1.5, 1.14), (0, 1.09), (1.1, 1.055), (1.8, 1.0), (2.15, .89), (2.3, .72)], bot=[(-2.3, .46), (-2.1, .33), (-1.0, .27), (1.2, .27), (2.1, .29), (2.3, .38)],
    wid=[(-2.3, .92), (-2.0, .985), (-.8, 1), (1.5, 1), (2.05, .97), (2.3, .90)], bow=[(-2.3, -.16), (-1.6, -.09), (-.6, 0), (.3, .06), (1.1, .14), (1.9, .18), (2.3, .30)],
    ws=(1.18, .40), rw=(-2.20, -1.86), pil=[-1.28, -.14], doors=[(1.02, 1.03, .92), (-.14, -.14, -.14), (-1.28, -1.10, -.92)], cabin=(-1.8, .9), seats=[-.18, -1.08], hoodseam=(1.24, 2.05, .74), trunk=(1.18, .66, .70),
    front=grille(.46, .38, .55, .86, 5) + lampset(.50, .82, .76, .88) + intake(.52, .46, .38, .50) + [('Black', f([(.60, .48), (.84, .46), (.90, .66), (.66, .64)], .03), .02), ('Head', strip([(.68, .59), (.80, .60)], .022))] + [('Steel', f([(-.36, .335), (.36, .335), (.42, .385), (-.42, .385)], .015))], rear=rbump(.75, .46, .60) + tail_h(.48, .84, .94, 1.06) + [('Tail', strip([(-.5, 1.005), (.5, 1.005)], .022))] + pbox(.80) + refl(.72, .56), pF=.53, pR=.80, mir=(.78, 1.115), handles=[.05, -.92], fuel=(-1.62, .93), rim=dict(n=5, twin=.14, w=.036, rim=.70), rails=[(-1.6, .1)], spoil=(-1.92, 1.655, 1.24, .22), hood=.012, exh=[(-.6, .37), (.6, .37)])
C['minivan'] = dict(L=4.75, W=1.70, wr=.32, wheels=[-1.45, 1.45], lean=.14, shelf=.025, rc=.10, tailY=.34, trY=.7,
    top=[(-2.375, .92), (-2.35, 1.12), (-2.24, 1.60), (-2.10, 1.80), (-1.7, 1.865), (-.5, 1.885), (.55, 1.85), (.90, 1.74), (1.25, 1.47), (1.72, 1.10), (1.86, 1.035), (2.12, .96), (2.28, .86), (2.375, .70)],
    belt=[(-2.375, .88), (-2.25, 1.0), (-1.4, 1.02), (.5, .99), (1.5, .955), (2.0, .88), (2.28, .77), (2.375, .64)], bot=[(-2.375, .38), (-2.2, .25), (-1.0, .19), (1.3, .19), (2.2, .20), (2.375, .28)],
    wid=[(-2.375, .94), (-2.1, .985), (-1, 1), (1.5, 1), (2.1, .97), (2.375, .90)], bow=[(-2.375, -.11), (-1.8, -.07), (-.8, 0), (.8, .06), (1.6, .13), (2.1, .18), (2.375, .29)],
    ws=(1.70, .94), rw=(-2.33, -2.13), pil=[-1.40, -.28, .74, 1.22], doors=[(1.16, 1.18, 1.05), (.20, .20, .20), (-.90, -.90, -.90)], cabin=(-2.0, 1.3), seats=[.05, -.85, -1.65], hoodseam=(1.78, 2.18, .68), trunk=(1.05, .50, .68),
    front=grille(.52, .42, .44, .74, 5) + lampset(.50, .74, .70, .82) + [('Lens', f([(.62, .40), (.76, .38), (.82, .60), (.66, .62)], .03)), ('Head', circ(.72, .50, .036, 12))] + intake(.44, .50, .25, .36), rear=rbump(.6, .32, .42) + tail_v(.65, .77, .88, 1.34) + pbox(.80) + [('Chrome', strip([(-.44, .935), (.44, .935)], .03))] + refl(.62, .47), pF=.36, pR=.80, mir=(1.05, 1.01), handles=[.33, .02], hz=.10, fuel=(-1.95, .82), rim=dict(n=7, w=.040, rim=.68), spoil=(-2.17, 1.80, 1.2, .16), hood=.006,
    lines=[('x', [(-2.15, .925), (-.92, .925)], .014, 'Black', 'side')])
C['van'] = dict(L=4.7, W=1.70, wr=.32, wheels=[-1.5, 1.5], lean=.07, shelf=.0, rc=.11, crease=.80, tailY=.22, trY=.4, hm='Black', belt_chrome=0, pillar=.12,
    top=[(-2.35, .90), (-2.34, 1.2), (-2.30, 1.78), (-2.20, 1.92), (-1.8, 1.965), (0, 1.98), (1.05, 1.96), (1.32, 1.88), (1.55, 1.62), (1.93, 1.10), (2.02, 1.02), (2.22, .95), (2.31, .84), (2.35, .70)],
    belt=[(-2.35, .88), (-2.25, 1.01), (0, 1.02), (1.5, 1.0), (2.05, .94), (2.28, .82), (2.35, .66)], bot=[(-2.35, .40), (-2.2, .30), (-1.0, .24), (1.3, .24), (2.2, .25), (2.35, .32)],
    wid=[(-2.35, .965), (-2.1, .995), (0, 1), (1.7, 1), (2.15, .985), (2.35, .94)], bow=[(-2.35, -.05), (-1.8, -.03), (0, 0), (1.3, .05), (1.9, .10), (2.35, .19)],
    ws=(1.92, 1.34), rw=(-2.335, -2.27), pil=[-1.06, .32, 1.34], doors=[(1.42, 1.42, 1.30), (.36, .36, .36), (-.88, -.88, -.88)], cabin=(-2.1, 1.6), seats=[.45, -.4], trunk=(1.05, .48, .72),
    front=grille(.42, .42, .66, .78, 2, False, .012) + [('Chrome', strip([(-.42, .72), (.42, .72)], .02)), ('Lens', f([(.45, .63), (.76, .63), (.82, .82), (.46, .80)], .03)), ('Head', circ(.57, .72, .058)), ('Head', circ(.70, .72, .045)), ('Indicator', f([(.76, .66), (.81, .66), (.81, .79), (.76, .79)], .01, 2))] + intake(.60, .60, .32, .44), rear=rbump(.82, .36, .56) + tail_v(.72, .80, .80, 1.12) + pbox(.70), pF=.54, pR=.70, mir=(1.42, 1.04), handles=[.52, .18], hz=.12, fuel=(-1.95, .82), rim=dict(n=8, w=.05, dish=.012, rim=.64),
    lines=[('x', [(-2.2, .93), (-.9, .93)], .012, 'Black', 'side')])
# 救急車: 高い屋根・赤い帯・赤色灯
C['ambulance'] = dict(C['van'], L=5.3, W=1.74, wr=.33, wheels=[-1.6, 1.75], pillar=.42, stripe=(.905, 1.005),
    top=[(-2.65, .90), (-2.64, 1.3), (-2.61, 2.0), (-2.52, 2.20), (-2.1, 2.265), (0, 2.285), (.75, 2.27), (1.20, 2.12), (1.62, 1.72), (2.20, 1.10), (2.30, 1.02), (2.50, .95), (2.60, .84), (2.65, .70)],
    belt=[(-2.65, .88), (-2.55, 1.05), (0, 1.06), (1.7, 1.03), (2.33, .94), (2.57, .82), (2.65, .66)], bot=[(-2.65, .40), (-2.5, .30), (-1.0, .24), (1.5, .24), (2.5, .25), (2.65, .32)],
    wid=[(-2.65, .965), (-2.4, .995), (0, 1), (1.9, 1), (2.42, .985), (2.65, .94)], bow=[(-2.65, -.05), (-2.0, -.03), (0, 0), (1.5, .05), (2.15, .10), (2.65, .19)],
    ws=(2.18, 1.45), rw=(-2.635, -2.57), pil=[-1.15, .30, 1.42], doors=[(1.62, 1.62, 1.45), (.34, .34, .34), (-1.0, -1.0, -1.0)], cabin=(-2.3, 1.7), seats=[.40], mir=(1.60, 1.06), fuel=(-2.2, .72), lines=[])
C['sports'] = dict(L=4.4, W=1.82, wr=.33, wheels=[-1.35, 1.35], lean=.50, shelf=.05, flare=.028, crown=.035, crease=.60, tw=.25,
    top=[(-2.2, .80), (-2.12, .915), (-1.95, .945), (-1.5, .985), (-.9, 1.16), (-.45, 1.245), (-.1, 1.26), (.18, 1.225), (.52, 1.07), (.95, .875), (1.1, .85), (1.6, .775), (2.0, .665), (2.2, .52)],
    belt=[(-2.2, .74), (-2.05, .87), (-1.5, .905), (-.6, .85), (.3, .815), (1.0, .805), (1.5, .755), (2.0, .60), (2.2, .46)], bot=[(-2.2, .32), (-2.0, .19), (-1.0, .14), (1.2, .13), (2.0, .13), (2.2, .17)],
    wid=[(-2.2, .92), (-1.8, .995), (-1.2, 1), (-.3, .965), (.8, .97), (1.4, .995), (1.95, .955), (2.2, .86)], bow=[(-2.2, -.20), (-1.5, -.12), (-.6, 0), (.3, .09), (.9, .18), (1.6, .24), (2.2, .40)],
    ws=(.93, .20), rw=(-1.50, -.60), pil=[-.62], doors=[(.72, .74, .68), (-.56, -.54, -.42)], cabin=(-.9, .7), seats=[-.38], hoodseam=(1.02, 1.90, .62), trunk=(.94, .60, .62), pillar=.07,
    front=[('Black', f([(-.50, .20), (.50, .20), (.40, .42), (-.40, .42)], .05), .035)] + bars(.45, .38, .20, .42, 2, .012, 'Black') + [('Black', f([(.58, .20), (.84, .24), (.80, .40), (.64, .36)], .03), .03), ('Lens', f([(.46, .475), (.78, .53), (.90, .66), (.62, .575)], .025)), ('Head', circ(.62, .533, .024, 10)), ('Head', circ(.71, .558, .024, 10)), ('Head', strip([(.50, .488), (.66, .508), (.80, .555)], .012))], rear=[('Black', f([(-.72, .1), (.72, .1), (.62, .36), (-.62, .36)], .04), .02), ('Lens', f([(-.80, .70), (.80, .70), (.86, .80), (-.86, .80)], .02)), ('Tail', strip([(-.84, .755), (.84, .755)], .034))] + pbox(.52), pF=.31, pR=.52, mir=(.50, .87), handles=[-.36], hz=.09, rim=dict(n=5, twin=.20, w=.026, rim=.76, dish=.03), exh=[(-.44, .25), (-.34, .25), (.34, .25), (.44, .25)], hood=.014,
    extra=lambda b, hi: [box('wing', (1.44, .20, .022), (0, -2.05, 1.09), 'Paint', bevel=.008)] + [box('wst', (.03, .11, .15), (sx * .52, -2.03, 1.01), 'Black') for sx in (-1, 1)])
def kt_extra(b, hi):
    p = [box('bed', (1.42, 1.95, .06), (0, -.70, .70), 'Black'), box('frame', (.9, 3.0, .14), (0, -.05, .50), 'Black'), box('gB', (1.44, .035, .30), (0, -1.68, .88), 'Paint', bevel=.008), box('gF', (1.42, .03, .34), (0, .27, .90), 'Paint'), box('rb', (1.3, .08, .10), (0, -1.66, .52), 'Black')]
    for sx in (-1, 1):
        p += [box('gS', (.035, 1.95, .30), (sx * .715, -.70, .88), 'Paint', bevel=.008), box('tl', (.22, .05, .11), (sx * .52, -1.70, .62), 'Tail', bevel=.01), box('fl', (.20, .02, .26), (sx * .60, -1.38, .33), 'Black'), box('fen', (.24, .62, .03), (sx * .61, -1.0, .63), 'Black')] + wheel2(sx * (.735 - .092), -1.0, .27, .16, dict(n=8, w=.04, rim=.62, dish=.01), hi)
        if hi: p += [box('ind', (.07, .055, .10), (sx * .66, -1.70, .62), 'Indicator'), box('rv', (.06, .055, .10), (sx * .43, -1.70, .62), 'Head')] + [box('hook', (.03, .05, .04), (sx * .745, -1.4 + k * .47, .76), 'Steel') for k in range(4)] + [box('rib', (.045, .03, .28), (sx * .718, -1.55 + k * .42, .88), 'Paint') for k in range(5)]
    if hi: p += [tube('g1', (-.6, .24, 1.72), (.6, .24, 1.72), .016, 'Steel', 8)] + [tube('g2', (x, .24, 1.0), (x, .24, 1.72), .012, 'Steel', 6) for x in (-.6, -.3, 0, .3, .6)] + [plate(-1.70, .42 + .32, True, 'NPlate')]
    return p
C['ktruck'] = dict(L=3.39, W=1.47, y0=.30, y1=1.695, wr=.27, wheels=[1.05], lean=.10, shelf=.0, rc=.09, tw=.16, crease=.8, belt_chrome=0, hm='Black', capR=.02, lampY=.35,
    top=[(.30, 1.70), (.34, 1.77), (.6, 1.79), (.95, 1.775), (1.12, 1.70), (1.28, 1.48), (1.50, 1.08), (1.58, 1.01), (1.655, .93), (1.695, .78)], belt=[(.30, .99), (1.1, .985), (1.45, .96), (1.62, .88), (1.695, .72)], bot=[(.30, .34), (.7, .28), (1.5, .28), (1.695, .34)],
    wid=[(.3, 1), (1.3, 1), (1.6, .98), (1.695, .94)], bow=[(.3, 0), (.9, .03), (1.4, .08), (1.695, .15)], ws=(1.49, 1.12), pil=[], doors=[(1.32, 1.30, 1.42), (.42, .42, .42)][1:], cabin=(.4, 1.3), seats=[.55],
    front=[('Black', f([(-.36, .74), (.36, .74), (.36, .82), (-.36, .82)], .02)), ('Lens', f([(.40, .64), (.64, .64), (.70, .86), (.40, .84)], .04)), ('Head', circ(.52, .75, .072, 16)), ('Indicator', f([(.62, .68), (.67, .68), (.67, .82), (.62, .82)], .01, 2))] + intake(.52, .54, .36, .46), pF=.55, mir=(1.24, 1.03), handles=[.58], hz=.12, extra=kt_extra, rim=dict(n=8, w=.04, rim=.62, dish=.01), sm=.04)
def bus_extra(b, hi):
    p = [box('ac', (1.6, 2.6, .24), (0, -1.0, 3.13), 'Plate', bevel=.06), box('ac2', (1.4, 1.0, .16), (0, 2.6, 3.09), 'Plate', bevel=.05)]
    for sx in (-1, 1): p += [box('bmir', (.10, .16, .36), (sx * 1.44, 5.20, 2.15), 'Black', bevel=.03), tube('bma', (sx * 1.18, 5.05, 2.62), (sx * 1.42, 5.24, 2.55), .02, 'Black', 6), tube('bmb', (sx * 1.42, 5.24, 2.55), (sx * 1.44, 5.20, 2.2), .02, 'Black', 6)]
    if hi:
        for k in range(8):
            for sx in (-1, 1): p.append(box('st', (.82, .10, .62), (sx * .70, -4.2 + k * .82, 1.42), 'Seat', bevel=.04))
        p += [tube('hr', (sx * .5, -4.3, 2.55), (sx * .5, 3.4, 2.55), .015, 'Chrome', 6) for sx in (-1, 1)]
    return p + [box('fl', (2.2, 9.4, .05), (0, -.2, .95), 'Black')]
rect = lambda a, z, lo, hi_, r=.05: f([(a, lo), (z, lo), (z, hi_), (a, hi_)], r, 3)
C['bus'] = dict(L=10.5, W=2.49, wr=.5, wheels=[-3.0, 2.95], lean=.03, shelf=0, rc=.22, crease=2, crown=.05, tw=.28, dlo=False, flare=.0, capF=.12, capR=.10, clad=.02, lampY=.40, tailY=.2, sm=.02,
    top=[(-5.25, 2.70), (-5.12, 2.96), (-4.8, 3.03), (4.7, 3.03), (5.08, 2.97), (5.25, 2.78)], belt=[(-5.25, 1.5), (5.25, 1.5)], bot=[(-5.25, .46), (-4.9, .34), (4.9, .32), (5.25, .38)], wid=[(-5.25, .97), (-4.9, 1), (4.9, 1), (5.25, .97)], bow=[(-5.25, -.08), (-4.5, 0), (4.2, 0), (5.25, .20)], pF=.60, pR=.72, extra=bus_extra,
    front=[('Black', f([(-1.12, 1.18), (1.12, 1.18), (1.06, 2.90), (-1.06, 2.90)], .10)), ('Glass', f([(-1.07, 1.24), (1.07, 1.24), (1.02, 2.50), (-1.02, 2.50)], .08)), ('Head', f([(-.78, 2.58), (.78, 2.58), (.78, 2.82), (-.78, 2.82)], .02)), ('Lens', f([(.62, .66), (1.10, .66), (1.14, .92), (.66, .90)], .05)), ('Head', circ(.76, .78, .075, 16)), ('Head', circ(.94, .785, .075, 16)), ('Indicator', f([(1.06, .70), (1.16, .70), (1.16, .88), (1.06, .88)], .02, 2)), ('Black', f([(-.5, .72), (.5, .72), (.5, .84), (-.5, .84)], .02), .015), ('Indicator', strip([(-1.3, 1.08), (1.3, 1.08)], .07))],
    rear=[('Black', f([(-.95, 1.75), (.95, 1.75), (.92, 2.5), (-.92, 2.5)], .06)), ('Glass', f([(-.90, 1.80), (.90, 1.80), (.87, 2.45), (-.87, 2.45)], .05)), ('Head', f([(-.55, 2.6), (.55, 2.6), (.55, 2.76), (-.55, 2.76)], .02)), ('Tail', circ(.98, .98, .075, 14)), ('Indicator', circ(.98, 1.16, .065, 14)), ('Head', circ(.98, .82, .055, 12)), ('Black', f([(-.70, .92), (.70, .92), (.70, 1.45), (-.70, 1.45)], .02), .01), ('Indicator', strip([(-1.3, 1.60), (1.3, 1.60)], .05))] + refl(.9, .60),
    bands=1, rim=dict(n=8, w=.09, rim=.62, dish=.05))
_bh, _bi = {}, 0
def bus_side(b, hi):
    R = b.region; R('x', strip([(-5.0, 1.12), (4.75, 1.12)], .10), 'Indicator', lambda p, n: abs(n.x) > .5); R('x', strip([(-5.0, 1.02), (4.75, 1.02)], .03), 'Chrome' if hi else 'Indicator', lambda p, n: abs(n.x) > .5)
    R('x', rect(-4.75, 4.62, 1.42, 2.56, .08), 'Black', lambda p, n: abs(n.x) > .5); W = [(-4.70 + k * 1.04, -4.70 + k * 1.04 + .98) for k in range(9)]
    for a, z in W: R('x', rect(a, z, 1.47, 2.51, .06), 'Glass', lambda p, n: abs(n.x) > .5)
    for a, z in ((3.62, 4.56), (-1.35, -.35)):  # 左側のドア (前・中)
        L = lambda p, n: n.x < -.5
        R('x', rect(a - .04, z + .04, .46, 2.60, .05), 'Black', L); m = (a + z) / 2; R('x', rect(a, m - .02, .60, 2.52, .05), 'Glass', L); R('x', rect(m + .02, z, .60, 2.52, .05), 'Glass', L)
    if hi:
        for a, z in W: R('x', strip([(a, 2.17), (z, 2.17)], .025), 'Black', lambda p, n: abs(n.x) > .5)
        for y in (-4.2, -2.1, .9, 2.0): R('x', strip([(y, .45), (y, 1.0)], .010), 'Black', lambda p, n: n.x > .5)
C['bus']['pre'] = bus_side
# キャブオーバーのトラック運転台
def cab_spec(W, L, wy):
    yF = L / 2; Z = lambda P: [(yF + y, z) for y, z in P]; hw = W / 2
    return dict(L=L, W=W, y0=yF - 1.78, y1=yF, wr=.48, wheels=[wy], lean=.06, shelf=0, rc=.14, crease=.72, crown=.03, tw=.26, belt_chrome=0, hm='Black', capF=.06, capR=.02, lampY=.45, flare=.02, clad=.10, pillar=.15, sm=.04,
        top=Z([(-1.78, 2.74), (-1.70, 2.84), (-1.0, 2.88), (-.55, 2.86), (-.36, 2.74), (-.12, 1.80), (-.05, 1.62), (-.02, 1.3), (0, 1.0)]), belt=Z([(-1.78, 1.62), (-.5, 1.58), (-.12, 1.52), (0, .95)]), bot=Z([(-1.78, .62), (-1.2, .56), (-.3, .44), (0, .46)]), wid=Z([(-1.78, 1), (-.2, 1), (0, .985)]), bow=Z([(-1.78, 0), (-.9, .02), (-.3, .09), (0, .16)]),
        ws=(yF - .115, yF - .35), pil=[], doors=[(yF - 1.52, yF - 1.52, yF - 1.50)], handles=[yF - 1.36], hz=.16, cabin=(yF - 1.6, yF - .5), seats=[yF - 1.15], pF=.60, rim=dict(n=6, w=.10, rim=.60, dish=.06),
        front=[('Black', f([(-hw * .74, 1.02), (hw * .74, 1.02), (hw * .80, 1.44), (-hw * .80, 1.44)], .06), .02)] + bars(hw * .70, hw * .76, 1.02, 1.44, 4, .022) + [('Lens', f([(hw * .50, .72), (hw * .90, .72), (hw * 1.02, .93), (hw * .52, .91)], .04)), ('Head', circ(hw * .63, .82, .066, 14)), ('Head', circ(hw * .78, .825, .066, 14)), ('Indicator', f([(hw * .90, .76), (hw * .99, .76), (hw * .99, .90), (hw * .90, .90)], .02, 2)), ('Black', f([(-hw * .46, .70), (hw * .46, .70), (hw * .46, .92), (-hw * .46, .92)], .03), .02)])
def cab_extra(W, yF, defl):
    hw = W / 2; p = []
    for sx in (-1, 1): p += [tube('ma', (sx * (hw - .06), yF - .28, 2.55), (sx * (hw + .22), yF - .10, 2.50), .016, 'Black', 6), tube('mb', (sx * (hw + .22), yF - .10, 2.50), (sx * (hw + .22), yF - .10, 1.75), .016, 'Black', 6), box('mi', (.20, .09, .40), (sx * (hw + .22), yF - .09, 2.18), 'Black', bevel=.03), box('miu', (.18, .08, .16), (sx * (hw + .22), yF - .09, 1.85), 'Black', bevel=.03), box('stp', (.12, .42, .04), (sx * (hw - .05), yF - 1.33, .50), 'Steel')]
    p += [box('vis', (W * .84, .20, .03), (0, yF - .28, 2.86), 'Black', bevel=.01)] + [box('ml', (.10, .06, .05), (x, yF - .55, 2.90), 'Amber', bevel=.01) for x in (-.6, 0, .6)]
    if defl:
        b = loft('defl', [(yF - 1.72, W * .43, 2.80, 3.42), (yF - 1.45, W * .43, 2.80, 3.40), (yF - 1.0, W * .41, 2.80, 3.16), (yF - .62, W * .37, 2.80, 2.90)], body_ring); add_mat(b, 'Paint'); modifier_apply(b, 'SUBSURF', levels=1); smooth(b); p.append(b)
    return p
HV = {'truck': (7.5, 2.2, box_body, [2.6, -2.3], 1), 'dump': (6.6, 2.3, dump_body, [2.15, -1.4, -2.45], 0), 'tanker': (8.5, 2.3, tank_body, [3.1, -2.6, -3.6], 0), 'tow': (7.2, 2.2, tow_body, [2.45, -2.4], 0)}
def heavy2(k, hi):
    L, W, fn, ys, df = HV[k]; yF = L / 2; parts, pls = build(k, cab_spec(W, L, ys[0]), hi)
    ch = chassis(W, -L / 2, yF - .2); parts += cab_extra(W, yF, df) + [o for o in ch if not o.name.startswith('guard')] + fn(W, yF - 1.88, -L / 2)
    for o in ch:
        if o.name.startswith('guard'): bpy.data.objects.remove(o)
    ya, yb = max(ys[1:]) + .60, ys[0] - .68  # 巻き込み防止ガードは前後の車輪の間だけ
    for sx in (-1, 1):
        for z in (.42, .62, .82): parts.append(box('grd', (.03, yb - ya, .07), (sx * (W / 2 - .05), (ya + yb) / 2, z), 'Steel'))
        for t in (.08, .5, .92): parts.append(box('grv', (.03, .05, .55), (sx * (W / 2 - .08), lerp(ya, yb, t), .66), 'Black'))
    for o in parts:
        if o.name.startswith(('tank', 'cap', 'fuel')): smooth(o); o.data.set_sharp_from_angle(angle=.7)
    for y in ys[1:]:
        for sx in (-1, 1): parts += wheel2(sx * (W / 2 - .15), y, .48, .26, dict(n=6, w=.10, rim=.60, dish=.10), hi) + [lathe('w2', [(.30, -.12), (.46, -.12), (.48, -.09), (.48, .09), (.46, .12), (.30, .12)], 'Tire', 24 if hi else 10, (sx * (W / 2 - .45), y, .48), sx), box('mg', (.30, 1.12, .03), (sx * (W / 2 - .17), y, 1.0), 'Black')]
    pls.append(plate(-L / 2 - .09, .56, True)); return parts, pls

_b0 = Body.arches
def arches_pre(s):
    if 'pre' in s.c: s.c['pre'](s, s.hi)
    _b0(s)
Body.arches = arches_pre
NAMES = list(C) + list(HV); tot = {}
for k in NAMES:
    BD = {}
    if ONLY and k not in ONLY: continue
    for hi in (True, False):
        parts, pls = heavy2(k, hi) if k in HV else build(k, C[k], hi, k == 'police'); nm = ('Car_' if hi else 'CarLo_') + k
        for o in parts: # 使っていない材質スロットを減らす
            if o.type == 'MESH' and not o.data.materials: add_mat(o, 'Black')
        for o in parts:
            q = o.name.split('.')[0]; BD[q] = BD.get(q, 0) + sum(len(p.vertices) - 2 for p in o.data.polygons)
        if k == 'ambulance':
            for (sx, sy, sz), (x, y, z), m in [((1.42, .34, .05), (0, .72, 2.30), 'Black')] + [((.52, .30, .14), (s * .42, .72, 2.39), 'RedL') for s in (-1, 1)] + [((.28, .28, .12), (0, .72, 2.38), 'Paint')] + [((.22, .10, .10), (s * .62, -2.50, 2.27), 'RedL') for s in (-1, 1)] + [((.03, .10, .09), (s * .80, y, 2.12), 'RedL') for s in (-1, 1) for y in (.2, -1.6)]:
                bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); [setattr(v, 'co', Vector((v.co.x * sx + x, v.co.y * sy + y, v.co.z * sz + z))) for v in bm.verts]; bmesh.ops.bevel(bm, geom=list(bm.edges), offset=min(sx, sy, sz) * .25, segments=2 if hi else 1, affect='EDGES'); ob = mesh_obj('lb', bm); add_mat(ob, m); parts.append(ob)
        if os.environ.get('DBG'): print('BD', nm, sorted(BD.items(), key=lambda a: -a[1])[:9])
        BD = {}
        e = link(bpy.data.objects.new(nm, None)); ob = join(nm + '_m', parts); ob.parent = e; tot[nm] = sum(len(p.vertices) - 2 for p in ob.data.polygons)
        if pls:
            for o in bpy.context.selected_objects: o.select_set(False)
            for o in pls: o.select_set(True)
            bpy.context.view_layer.objects.active = pls[0]
            if len(pls) > 1: bpy.ops.object.join()
            pls[0].name = nm + '_p'; pls[0].parent = e
print('TRIS', tot)
tmpf = os.path.join(tempfile.mkdtemp(), 'c.glb'); bpy.ops.export_scene.gltf(filepath=tmpf, export_format='GLB', export_yup=True, export_apply=True)
b = open(tmpf, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); o = 20 + n; bn = struct.unpack('<I', b[o:o + 4])[0]
j['buffers'][0]['uri'] = 'data:application/octet-stream;base64,' + base64.b64encode(b[o + 8:o + 8 + bn]).decode(); open(OUT, 'w').write(json.dumps(j, separators=(',', ':'))); print('WROTE', os.path.getsize(OUT) // 1024, 'KB')
