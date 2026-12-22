"""運転席 (内装) を Blender で作り cockpit.json (バッファ埋め込み glTF) に書き出す。

  python build_cockpit.py ../cockpit.json      # pip install bpy した環境で

座標はゲームと同じ (x=右, y=上, z=後ろ, メートル)。G() で Blender 座標 (x, -z, y) に直す。
頂点カラーに AO (すき間の暗がり) を焼き込む。マテリアル名 C* はゲーム側で質感を差し替える。
ルートは Cockpit (固定) と Wheel (原点=ハンドルの中心, 回転する)。
"""
import sys, math, random, json, struct, base64, os, tempfile
import bpy, bmesh
from mathutils import Vector, Matrix, Euler
from mathutils.bvhtree import BVHTree
out = sys.argv[-1] if sys.argv[-1].endswith('.json') else '../cockpit.json'
bpy.ops.wm.read_factory_settings(use_empty=True)
G = lambda x, y, z: Vector((x, -z, y))
MATS = {}
def mat(n):
    if n not in MATS: MATS[n] = bpy.data.materials.new(n); MATS[n].use_nodes = True
    return MATS[n]
PARTS = {'Cockpit': [], 'Wheel': []}; CUR = 'Cockpit'
def finish(name, bm, m, bevel=0, seg=3, sub=0, smooth=True, xf=None):
    me = bpy.data.meshes.new(name); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me); bm.free(); ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob)
    for k in (m if isinstance(m, (list, tuple)) else [m]): me.materials.append(mat(k))
    bpy.context.view_layer.objects.active = ob
    def ap(t, **kw):
        md = ob.modifiers.new('m', t)
        for a, b in kw.items(): setattr(md, a, b)
        bpy.ops.object.modifier_apply(modifier=md.name)
    if bevel: ap('BEVEL', width=bevel, segments=seg, limit_method='ANGLE', angle_limit=.6)
    if sub: ap('SUBSURF', levels=sub)
    for p in me.polygons: p.use_smooth = smooth
    if smooth and bevel: ap('WEIGHTED_NORMAL', keep_sharp=True)
    if xf: me.transform(xf)
    PARTS[CUR].append(ob); return ob
def XF(loc, rot=(0, 0, 0)):  # ゲーム座標の位置と回転 (three.js の XYZ 順)
    C = Matrix(((1, 0, 0), (0, 0, -1), (0, 1, 0))).to_4x4()
    R = Matrix.Rotation(rot[0], 4, 'X') @ Matrix.Rotation(rot[1], 4, 'Y') @ Matrix.Rotation(rot[2], 4, 'Z')
    return C @ Matrix.Translation(loc) @ R
def rbox(size, loc, m, bevel=.004, rot=(0, 0, 0), seg=3, taper=None):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
        if taper and v.co.y < 0: v.co.x *= taper[0]; v.co.z *= taper[1]
    return finish('b', bm, m, bevel, seg, xf=XF(loc, rot))
def rrect(w, h, r, n=6):
    P = []
    for cx, cy, a0 in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        for k in range(n + 1): a = math.radians(a0 + 90 * k / n); P.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return P
def slab(w, h, r, d, loc, m, rot=(0, 0, 0), bevel=.002, seg=2):  # 角丸の板 (面は +z)
    bm = bmesh.new(); P = rrect(w, h, r); a = [bm.verts.new((x, y, d / 2)) for x, y in P]; b = [bm.verts.new((x, y, -d / 2)) for x, y in P]
    bm.faces.new(a); bm.faces.new(b[::-1]); n = len(P)
    for i in range(n): bm.faces.new((a[i], b[i], b[(i + 1) % n], a[(i + 1) % n]))
    return finish('s', bm, m, bevel, seg, xf=XF(loc, rot))
def ringframe(w, h, r, t, d, loc, m, rot=(0, 0, 0)):  # 角丸の枠
    bm = bmesh.new(); O = rrect(w, h, r); I = rrect(w - 2 * t, h - 2 * t, max(.001, r - t)); n = len(O)
    f = lambda P, z: [bm.verts.new((x, y, z)) for x, y in P]
    a, b, c, e = f(O, d / 2), f(I, d / 2), f(O, -d / 2), f(I, -d / 2)
    for i in range(n):
        j = (i + 1) % n
        for q in ((a[i], a[j], b[j], b[i]), (c[j], c[i], e[i], e[j]), (a[j], a[i], c[i], c[j]), (b[i], b[j], e[j], e[i])): bm.faces.new(q)
    return finish('f', bm, m, min(t, d) * .22, 2, xf=XF(loc, rot))
def loft(rings, m, closed=True, caps=True, sub=0, xf=None):
    bm = bmesh.new(); R = [[bm.verts.new(p) for p in r] for r in rings]; n = len(R[0])
    for i in range(len(R) - 1):
        for k in range(n if closed else n - 1): bm.faces.new((R[i][k], R[i][(k + 1) % n], R[i + 1][(k + 1) % n], R[i + 1][k]))
    if caps and closed: bm.faces.new(R[0][::-1]); bm.faces.new(R[-1])
    return finish('l', bm, m, sub=sub, xf=xf or XF((0, 0, 0)))
def lathe(prof, loc, m, rot=(0, 0, 0), seg=36, sx=1):  # prof: (半径, z)
    return loft([[(r * math.cos(t * math.tau / seg) * sx, r * math.sin(t * math.tau / seg), z) for t in range(seg)] for r, z in prof], m, xf=XF(loc, rot))
def tube(pts, r, m, seg=10, xf=None, closed=False):
    P = [Vector(p) for p in pts]; rings = []; up = Vector((0, 1, .013)).normalized(); n = len(P)
    for i, p in enumerate(P):
        d = (P[(i + 1) % n] - P[i - 1]) if closed else (P[min(i + 1, n - 1)] - P[max(i - 1, 0)]); d.normalize()
        a = d.cross(up).normalized() if abs(d.dot(up)) < .98 else d.cross(Vector((1, 0, 0))).normalized(); b = a.cross(d)
        rr = r(i / (n - 1)) if callable(r) else r
        rings.append([tuple(p + a * rr * math.cos(t * math.tau / seg) + b * rr * math.sin(t * math.tau / seg)) for t in range(seg)])
    if closed: rings.append(rings[0])
    return loft(rings, m, caps=not closed, xf=xf)
def stitches(pts, m='CStitch', L=.0075, gap=.0045, r=.0011, xf=None):  # 縫い目
    P = [Vector(p) for p in pts]; bm = bmesh.new(); acc = 0; step = L + gap; nxt = 0
    for a, b in zip(P, P[1:]):
        l = (b - a).length; d = (b - a).normalized()
        while nxt < acc + l:
            c = a + d * (nxt - acc); q = d.to_track_quat('X', 'Z').to_matrix().to_4x4()
            ret = bmesh.ops.create_cube(bm, size=1)
            for v in ret['verts']: v.co = Matrix.Translation(c + d * L / 2) @ q @ Vector((v.co.x * L * (1 if abs(v.co.z) < 1 else 1), v.co.y * r * 2.2, v.co.z * r * 1.6))
            nxt += step
        acc += l
    return finish('st', bm, m, xf=xf or XF((0, 0, 0)))
lerp = lambda a, b, t: a + (b - a) * t
sst = lambda t: 0 if t <= 0 else 1 if t >= 1 else t * t * (3 - 2 * t)

# ================= ダッシュボード本体 (左右に少し回り込む曲面) =================
DX = .82
def crown(x): t = abs(x) / DX; return -.018 * t ** 2, .055 * t ** 2.6      # (高さ, 手前へのせり出し)
def dash_prof(x):
    dy, dz = crown(x); b = math.exp(-((x - .37) / .2) ** 4)                  # b: メーター前のくぼみ (画面の下端を隠さない)
    P = [(-1.04, .892), (-.96, .915), (-.86, .93), (-.76, .937), (-.66, .936 - .056 * b), (-.585, .929 - .046 * b), (-.545, .918 - .022 * b), (-.522, .9045 - .004 * b), (-.513, .888), (-.516, .872), (-.53, .862)]
    return [(x, y + dy, z + dz * sst((z + 1.0) / .4)) for z, y in P]
XS = [lerp(-DX, DX, i / 72) for i in range(73)]
loft([dash_prof(x) for x in XS], 'CDash', closed=False)
def band(P, m, x0=-DX, x1=DX, n=60): return loft([[(x, y + crown(x)[0], z + crown(x)[1]) for z, y in P] for x in [lerp(x0, x1, i / n) for i in range(n + 1)]], m, closed=False)
band([(-.53, .862), (-.535, .857), (-.533, .852)], 'CPiano')
band([(-.5315, .8525), (-.527, .8522), (-.5265, .8488), (-.531, .8485)], 'CAmb')           # 間接照明の細い線
band([(-.533, .849), (-.520, .846), (-.514, .838), (-.513, .815), (-.514, .796), (-.519, .789), (-.53, .786)], 'CWood')
band([(-.532, .787), (-.522, .7865), (-.519, .783), (-.522, .7795), (-.532, .779)], 'CTrim')
# 下側 (やわらかいパッド)
band([(-.533, .779), (-.512, .772), (-.497, .755), (-.49, .725), (-.492, .69), (-.502, .655), (-.52, .625), (-.55, .60), (-.62, .575), (-.75, .56), (-1.0, .55)], 'CDash2')
# 縫い目: ダッシュ前縁と下パッド
line = lambda z, y, x0, x1, n=70: [(x, y + crown(x)[0], z + crown(x)[1]) for x in [lerp(x0, x1, i / n) for i in range(n + 1)]]
stitches(line(-.5665, .9255, -.79, .14)); stitches(line(-.5785, .9293, -.79, .14)); stitches(line(-.5665, .9255, .6, .79)); stitches(line(-.5035, .766, -.79, .17)); stitches(line(-.5035, .766, .57, .79))
# デフロスター (細いスリット), スピーカー, 日射センサー
for k in range(46):
    x = -.62 + k * .0275
    rbox((.021, .003, .026), (x, .9205 + crown(x)[0], -.925), 'CBlack', .001, (-.15, 0, 0), 1)
for sx in (-1, 1):
    lathe([(0, .002), (.052, .002), (.056, 0), (.056, -.01)], (sx * .69, .9215, -.86), 'CMesh', (-math.pi / 2 - .07, 0, 0)); lathe([(.056, 0), (.0575, .0035), (.060, .0035), (.0615, -.004)], (sx * .69, .9215, -.86), 'CDash', (-math.pi / 2 - .07, 0, 0))
lathe([(0, .007), (.006, .006), (.01, .002), (.0105, -.004)], (-.02, .932, -.82), 'CPiano', (-math.pi / 2, 0, 0), 20)

# ================= メーターフード =================
def arch(w, h, y0, z, p=2.7, n=30):  # 上半分の超楕円
    R = []
    for i in range(n + 1):
        a = math.pi * i / n; c, s = math.cos(a), math.sin(a)
        R.append((.37 + w * math.copysign(abs(c) ** (2 / p), c), y0 + h * abs(s) ** (2 / p), z))
    return R
O = [arch(.150, .012, .915, -.84), arch(.176, .062, .905, -.80), arch(.196, .108, .895, -.74), arch(.206, .143, .885, -.66), arch(.211, .168, .88, -.57), arch(.213, .181, .878, -.515), arch(.2125, .1855, .877, -.500), arch(.209, .1845, .877, -.493), arch(.204, .1795, .877, -.4925), arch(.199, .174, .877, -.498), arch(.194, .168, .877, -.53), arch(.187, .152, .877, -.625)]
loft(O, 'CDash', closed=False)
stitches([(p[0], p[1] + .001, p[2]) for p in arch(.2125, .1815, .878, -.522)][2:-2])
# 奥の黒い面とメーターの縁 (画面そのものはゲーム側で貼る)
slab(.40, .165, .02, .004, (.37, .948, -.632), 'CBlack', (-.30, 0, 0), .0008, 1)
ringframe(.366, .142, .022, .006, .012, (.37, .953, -.619), 'CPiano', (-.30, 0, 0)); ringframe(.352, .128, .018, .0016, .013, (.37, .953, -.619), 'CTrim', (-.30, 0, 0))
rbox((.37, .006, .11), (.37, .884, -.565), 'CDash', .002, (.12, 0, 0))

# ================= ナビ画面 (浮いた薄型) =================
NR = (-.16, .14, 0)
slab(.292, .172, .012, .011, (-.03, 1.0, -.585), 'CPiano', NR, .0025, 3); ringframe(.2935, .1735, .0125, .0012, .0125, (-.03, 1.0, -.5855), 'CTrim', NR)
rbox((.10, .10, .03), (-.032, .925, -.615), 'CPiano', .008, (-.2, .14, 0))
lathe([(0, .006), (.0085, .006), (.0095, .004), (.0095, -.002)], (.1, .925, -.553), 'CTrim', (-.1, .14, 0), 24)

# ================= 吹き出し口 =================
def vent(x, w, h=.05, y=.818):
    dy, dz = crown(x); L = (x, y + dy, -.507 + dz)
    rbox((w, h, .03), (x, y + dy, -.522 + dz), 'CBlack', .003, seg=1); ringframe(w + .008, h + .008, .010, .0045, .014, L, 'CTrim'); ringframe(w, h, .008, .003, .016, L, 'CPiano')
    for k in range(4): rbox((w - .008, .0022, .017), (x, y + dy + (k - 1.5) * h * .215, -.511 + dz), 'CPlastic', .0008, (.32, 0, 0), 2)
    for k in range(5): rbox((.0016, h - .01, .010), (x + (k - 2) * w * .175, y + dy, -.525 + dz), 'CPlastic', .0004, (0, .1, 0), 1)
    rbox((.012, .009, .007), (x, y + dy + h * .107, -.501 + dz), 'CTrim', .002)
vent(-.115, .118); vent(.052, .118); vent(-.68, .13); vent(.69, .13)
# 真ん中の時計/ハザード
slab(.034, .046, .006, .012, (-.032, .818, -.508), 'CPiano', bevel=.002); 
t = tube([(-.032 + .0085 * math.sin(a), .8165 + .0095 * math.cos(a) - .002, -.5015) for a in (0, 2.094, 4.189)], .0009, 'CHazard', 6, closed=True)

# ================= エアコン操作部 =================
CR = (-.20, 0, 0)
slab(.262, .070, .012, .016, (-.032, .716, -.487), 'CPiano', CR, .003, 3); ringframe(.266, .074, .014, .0025, .014, (-.032, .716, -.486), 'CTrim', CR)
for sx in (-1, 1):
    L = (-.032 + sx * .094, .717, -.478)
    lathe([(.0275, 0), (.0275, .004), (.026, .005), (.0245, .005)], L, 'CTrim', CR)
    bm = [(0, .0195), (.0185, .0195), (.0205, .018)]
    loft([[(r * (1 + (.03 if (t % 2 and 0 < i < 4) else 0)) * math.cos(t * math.tau / 72), r * (1 + (.03 if (t % 2 and 0 < i < 4) else 0)) * math.sin(t * math.tau / 72), z) for t in range(72)] for i, (r, z) in enumerate([(.0245, .004), (.0225, .005), (.0222, .016), (.0212, .0185), (.019, .0198), (.0165, .0198), (.016, .0185), (.0005, .0185)])], 'CPlastic', xf=XF(L, CR))
    rbox((.0018, .007, .0012), (L[0] + sx * .004, L[1] + .0155, L[2] + .0165), 'CLed', .0003, CR, 1)
for k in range(5): rbox((.0185, .0115, .006), (-.032 + (k - 2) * .0225, .7015, -.4785), 'CPlastic', .0022, CR); rbox((.007, .0011, .0006), (-.032 + (k - 2) * .0225, .7045, -.4745), 'CLed', .0002, CR, 1)
# グローブボックス
P = [(-.79, .752), (-.27, .752), (-.255, .74), (-.255, .60), (-.79, .60)]
ringframe(.50, .152, .016, .0022, .006, (-.50, .682, -.484), 'CBlack', (-.02, 0, 0)); slab(.075, .018, .008, .012, (-.50, .738, -.484), 'CTrim', (.1, 0, 0), .003, 2); 
for k in range(4): rbox((.022, .014, .006), (.60 + k * .028, .722, -.483 + crown(.6 + k * .028)[1]), 'CPlastic', .002, (-.05, 0, 0)); rbox((.007, .001, .0006), (.60 + k * .028, .725, -.4795 + crown(.6 + k * .028)[1]), 'CLed', .0002, seg=1)
# エンジンスタート
lathe([(.0185, -.004), (.0185, .003), (.017, .0045), (.0155, .003), (.0145, .003), (.0135, .0045), (0, .005)], (.185, .735, -.489), 'CTrim', (-.1, 0, 0)); lathe([(.0132, .0045), (.0125, .0058), (0, .0062)], (.185, .735, -.489), 'CPiano', (-.1, 0, 0)); rbox((.005, .0012, .0006), (.185, .7405, -.4825), 'CLed', .0002, seg=1)

# ================= センターコンソール =================
CP = [(-.56, .660), (-.50, .640), (-.42, .610), (-.34, .592), (-.2, .580), (-.05, .574), (.0, .574)]
def con_ring(z, y, w=.118):
    return [(-.02 - w - .012, .36, z), (-.02 - w - .008, y - .05, z), (-.02 - w, y - .012, z), (-.02 - w + .012, y, z), (-.02 - w + .024, y + .001, z), (-.02 + w - .024, y + .001, z), (-.02 + w - .012, y, z), (-.02 + w, y - .012, z), (-.02 + w + .008, y - .05, z), (-.02 + w + .012, .36, z)]
CZ = []
for (z0, y0), (z1, y1) in zip(CP, CP[1:]): CZ += [(lerp(z0, z1, k / 4), lerp(y0, y1, k / 4)) for k in range(4)]
loft([con_ring(z, y) for z, y in CZ + [CP[-1]]], 'CDash2', caps=False)
slab(.182, .30, .02, .004, (-.02, .5905, -.235), 'CPiano', (-math.pi / 2 + .05, 0, 0), .0015, 2); ringframe(.186, .304, .022, .002, .006, (-.02, .5905, -.235), 'CTrim', (-math.pi / 2 + .05, 0, 0))
# シフトレバー: ゲート・革のブーツ・ノブ
slab(.07, .125, .014, .008, (-.02, .597, -.295), 'CPlastic', (-math.pi / 2 + .06, 0, 0), .002)
loft([[((.030 - .018 * t + .0022 * math.sin(6 * a + t * 9) * (1 - t)) * math.cos(a) - .02, .600 + .052 * t, (.044 - .030 * t + .0022 * math.sin(5 * a + t * 7) * (1 - t)) * math.sin(a) - .295 + .006 * t) for a in [q * math.tau / 36 for q in range(36)]] for t in [k / 10 for k in range(11)]], 'CLeather', caps=False)
lathe([(.0125, 0), (.0145, .002), (.0145, .006), (.012, .008)], (-.02, .650, -.289), 'CTrim', (-math.pi / 2, 0, 0), 28)
loft([[(-.02 + w * math.copysign(abs(math.cos(a)) ** .8, math.cos(a)), y, -.286 + s + d * math.copysign(abs(math.sin(a)) ** .8, math.sin(a))) for a in [q * math.tau / 32 for q in range(32)]] for y, w, d, s in [(.657, .010, .012, 0), (.664, .0155, .018, 0), (.678, .0195, .0235, .001), (.694, .0215, .027, .002), (.708, .021, .027, .003), (.718, .0175, .023, .004), (.7225, .011, .015, .004), (.7235, .001, .001, .004)]], 'CLeather')
slab(.022, .028, .008, .002, (-.02, .7235, -.282), 'CTrim', (-math.pi / 2, 0, 0), .0006)
# カップホルダー・パーキングブレーキスイッチ
for z in (-.155, -.072):
    lathe([(.0415, .006), (.0415, .009), (.0385, .010), (.0365, .008), (.0355, -.002), (.034, -.045), (0, -.046)], (-.02, .585, z), 'CPlastic', (-math.pi / 2, 0, 0)); lathe([(.0425, .005), (.0425, .0085), (.0405, .0098), (.0390, .0095)], (-.02, .5855, z), 'CTrim', (-math.pi / 2, 0, 0))
for sx in (-1, 1): rbox((.02, .006, .034), (-.02 + sx * .062, .597, -.275), 'CPlastic', .002, (.05, 0, 0))
# アームレスト
rbox((.205, .075, .36), (-.02, .628, .20), 'CLeather', .024, seg=5); stitches([(-.02 - .088, .6665, z) for z in (.05, .35)]); stitches([(-.02 + .088, .6665, z) for z in (.05, .35)]); rbox((.2, .22, .37), (-.02, .48, .2), 'CDash2', .01)

# ================= ドア =================
for sx in (-1, 1):
    X = lambda d: sx * (.865 - d)
    prof = [(1.005, .0), (1.004, .035), (.998, .055), (.985, .064), (.955, .062), (.90, .050), (.83, .048), (.795, .055), (.775, .082), (.762, .098), (.748, .102), (.73, .098), (.715, .078), (.70, .055), (.64, .048), (.52, .055), (.44, .058), (.40, .04)]
    zs = [lerp(-.98, .95, k / 44) for k in range(45)]
    def q(y, d, z):  # アームレストは前方で細くなる
        a = sst((z + .52) / .22) * (1 - sst((z - .5) / .2)); bump = max(0, d - .055) if .70 < y < .80 else 0
        return (X(d - bump * (1 - a)), y - .02 * sst((-z - .35) / .6), z)
    def grid(i0, i1, m): loft([[q(y, d, z) for y, d in prof[i0:i1 + 1]] for z in zs], m, closed=False)
    grid(0, 5, 'CDash'); grid(5, 7, 'CDash2'); grid(7, 13, 'CLeather'); grid(13, 17, 'CDash2')
    stitches([q(.7655, .0965, z) for z in [lerp(-.28, .5, k / 30) for k in range(31)]], xf=XF((0, 0, 0)))
    stitches([q(.990, .0635, z) for z in [lerp(-.9, .9, k / 60) for k in range(61)]])
    # トリム帯・間接照明・ドアハンドル
    loft([[(X(.051 + .004 * math.sin(math.pi * k / 4)), .893 - .036 * k / 4 - .02 * sst((-z - .35) / .6), z) for k in range(5)] for z in [lerp(-.62, .7, k / 30) for k in range(31)]], 'CWood', closed=False)
    tube([(X(.0525), .852 - .02 * sst((-z - .35) / .6), z) for z in [lerp(-.62, .7, k / 30) for k in range(31)]], .0016, 'CAmb', 6)
    rbox((.012, .044, .125), (X(.052), .925, -.30), 'CBlack', .005); tube([(X(.054), .925, -.35), (X(.068), .926, -.335), (X(.073), .926, -.30), (X(.069), .925, -.262), (X(.060), .925, -.25)], .0062, 'CTrim', 12)
    # 窓スイッチ
    rbox((.052, .006, .17), (X(.078), .7705, -.13), 'CPiano', .002)
    for k in range(2):
        for j in range(2 if sx > 0 else 1): rbox((.018, .009, .028), (X(.066 + j * .024), .776, -.17 + k * .042), 'CPlastic', .003, (.12, 0, 0))
    # スピーカー
    lathe([(0, .002), (.07, .002), (.075, 0), (.075, -.02)], (X(.052), .56, -.42), 'CMesh', (0, -sx * math.pi / 2, 0)); lathe([(.075, 0), (.077, .004), (.081, .004), (.083, -.006)], (X(.051), .56, -.42), 'CTrim', (0, -sx * math.pi / 2, 0))
    # 窓枠のゴム
    tube([(sx * .845, 1.004, z) for z in [lerp(-.95, .95, k / 20) for k in range(21)]], .007, 'CRubber', 8)
    # Aピラー: 薄い三角断面 + 外側の黒いゴム
    A, B = Vector((sx * .8635, .944, -.965)), Vector((sx * .725, 1.47, -.30)); n = 24; rs = []; rr = []
    for k in range(n + 1):
        t = k / n; c = A.lerp(B, t); c.y += .028 * math.sin(math.pi * t); w = lerp(.036, .040, t)
        d = (B - A).normalized(); s = Vector((sx * 1, .2, .25)); s = (s - d * s.dot(d)).normalized(); u = d.cross(s)
        rs.append([tuple(c + s * w * math.copysign(abs(math.cos(a)) ** .8, math.cos(a)) + u * .021 * math.copysign(abs(math.sin(a)) ** .8, math.sin(a))) for a in [j * math.tau / 20 for j in range(20)]]); rr.append(tuple(c - s * (w + .001)))
    loft(rs, 'CHead'); tube(rr, .0055, 'CRubber', 8); 
    # Bピラー, シートベルト, アシストグリップ
    loft([[(sx * (.80 - .08 * t) + a * .001 * 0, y, z) for z, a in ((.60, 0), (.62, 1), (.76, 1), (.78, 0))] for t, y in [(k / 10, lerp(.98, 1.5, k / 10)) for k in range(11)]], 'CHead', closed=False)
    rbox((.012, .034, .05), (sx * .735, 1.36, .66), 'CPlastic', .005); loft([[(sx * lerp(.728, .74, t), lerp(1.35, .6, t), .66 + o) for o in (-.024, .024)] for t in [k / 12 for k in range(13)]], 'CBelt', closed=False)
    tube([(sx * .70, 1.462, -.02), (sx * .688, 1.44, 0), (sx * .682, 1.432, .05), (sx * .682, 1.432, .13), (sx * .688, 1.44, .18), (sx * .70, 1.462, .2)], .0085, 'CPlastic', 12)

# ================= 天井・サンバイザー・ルームランプ =================
loft([[(x, 1.505 + .018 * (1 - (x / .76) ** 2) - .045 * sst((-z - .12) / .22) - .08 * sst((abs(x) - .64) / .12), z) for x in [lerp(-.76, .76, k / 30) for k in range(31)]] for z in [lerp(-.335, 1.1, k / 34) for k in range(35)]], 'CHead', closed=False)
tube([(x, 1.462 - .012 * (x / .74) ** 2 - .05 * sst((abs(x) - .64) / .12), -.338) for x in [lerp(-.74, .74, k / 30) for k in range(31)]], .024, 'CHead', 12)
for sx in (-1, 1): slab(.375, .155, .035, .017, (sx * .39, 1.448, -.225), 'CVisor', (-math.pi / 2 + .20, 0, 0), .006, 4); tube([(sx * .56, 1.452, -.305), (sx * .21, 1.452, -.305)], .0048, 'CPlastic', 8); slab(.11, .05, .006, .0015, (sx * .39, 1.4375, -.21), 'CPlate', (math.pi / 2 + .20, 0, 0), .0004, 1)
slab(.15, .10, .02, .02, (0, 1.468, -.19), 'CPlastic', (math.pi / 2, 0, 0), .005)
for sx in (-1, 1): slab(.045, .05, .008, .004, (sx * .04, 1.457, -.185), 'CLens', (math.pi / 2, 0, 0), .001, 1)
# バックミラー (鏡面はゲーム側)
MR = (0, .32, 0)
slab(.252, .076, .030, .020, (0, 1.405, -.345), 'CPlastic', MR, .008, 5); ringframe(.250, .074, .029, .0022, .012, (.0032, 1.405, -.3355), 'CPiano', MR); tube([(0, 1.41, -.355), (0, 1.43, -.385), (0, 1.455, -.40)], .0095, 'CPlastic', 12); rbox((.075, .05, .035), (0, 1.462, -.40), 'CPlastic', .012, (.5, 0, 0), 4)
# フロントガラスの黒いふち (セラミック) 上下
def ws(x, t): return (x, lerp(.912, 1.475, t) - .02 * (x / .8) ** 2 * (1 - t), lerp(-1.05, -.37, t) + .10 * (x / .8) ** 2 * (1 - t) + .03 * (x / .8) ** 2 * t)
for t0, t1 in ((0, .035), (.975, 1.0)): loft([[ws(x * lerp(1, .86, t), t) for x in [lerp(-.86, .86, k / 40) for k in range(41)]] for t in (t0, t1)], 'CFrit', closed=False)

# カウルトップと止まっているワイパー
loft([[(x, y - .02 * (x / .8) ** 2, z + .10 * (x / .8) ** 2) for x in [lerp(-.86, .86, k / 40) for k in range(41)]] for y, z in ((.905, -1.05), (.897, -1.09), (.885, -1.13), (.86, -1.16))], 'CPlastic', closed=False)
for x0, x1 in ((-.62, .02), (.02, .66)): tube([(x, .922 - .02 * (x / .8) ** 2 + .012 * (x1 - x) , -1.075 + .10 * (x / .8) ** 2) for x in [lerp(x0, x1, k / 14) for k in range(15)]], .005, 'CRubber', 6); tube([(x1 - .02, .90, -1.11), (lerp(x0, x1, .5), .931 - .02 * (lerp(x0, x1, .5) / .8) ** 2, -1.078 + .1 * (lerp(x0, x1, .5) / .8) ** 2)], .0055, 'CBlack', 8)
# ================= シート・床・ペダル =================
def seat(cx):
    n = 40
    def ring(w, d, c, y, bol):  # 背もたれ/座面の断面 (サイドが盛り上がる)
        R = []
        for q in range(n):
            a = q * math.tau / n; ca, sa = math.cos(a), math.sin(a); x = w * math.copysign(abs(ca) ** .6, ca); z = d * math.copysign(abs(sa) ** .7, sa)
            if sa < 0: z -= bol * sst((abs(x) / w - .55) / .3)
            R.append((cx + x, y, c + z))
        return R
    tilt = lambda y: .50 + (y - .55) * .32
    loft([ring(w, d, tilt(y), y, b) for y, w, d, b in [(.50, .20, .05, .02), (.54, .235, .065, .04), (.65, .25, .07, .055), (.80, .255, .068, .06), (.95, .25, .062, .055), (1.08, .225, .055, .035), (1.14, .19, .046, .01), (1.165, .15, .03, 0)]], 'CSeat', sub=1)
    loft([[(cx + w * math.copysign(abs(math.cos(a)) ** .6, math.cos(a)), y + h * math.copysign(abs(math.sin(a)) ** .7, math.sin(a)) + (.035 * sst((abs(math.cos(a)) - .6) / .3) if math.sin(a) > -.1 else 0), z) for a in [q * math.tau / n for q in range(n)]] for z, w, y, h in [(-.03, .20, .475, .035), (.0, .235, .485, .06), (.1, .25, .485, .072), (.3, .25, .475, .072), (.48, .24, .47, .068), (.55, .2, .47, .05)]], 'CSeat', sub=1)
    rbox((.27, .19, .095), (cx, 1.285, .725), 'CSeat', .04, (.12, 0, 0), 5)
    for s in (-1, 1): tube([(cx + s * .055, 1.13, .69), (cx + s * .055, 1.22, .715)], .006, 'CTrim', 10)
    for s in (-1, 1): stitches([(cx + s * .135, y, tilt(y) - (.071 if y < .9 else .062)) for y in [lerp(.6, 1.05, k / 20) for k in range(21)]], gap=.006)
seat(-.40); 
# 運転席は座面の前側だけ見える
loft([[(.37 + w * math.copysign(abs(math.cos(a)) ** .6, math.cos(a)), y + h * math.copysign(abs(math.sin(a)) ** .7, math.sin(a)) + (.035 * sst((abs(math.cos(a)) - .6) / .3) if math.sin(a) > -.1 else 0), z) for a in [q * math.tau / 40 for q in range(40)]] for z, w, y, h in [(-.03, .20, .475, .035), (.0, .235, .485, .06), (.1, .25, .485, .072), (.3, .25, .475, .072)]], 'CSeat', sub=1)
loft([[(x, .30 + .30 * sst((-z - .72) / .35) , z) for x in [lerp(-.84, .84, k / 28) for k in range(29)]] for z in [lerp(-1.08, 1.0, k / 34) for k in range(35)]], 'CCarpet', closed=False)
for cx in (.40, -.40): slab(.44, .46, .04, .012, (cx, .312, -.45), 'CMat', (-math.pi / 2, 0, 0), .004, 2)
rbox((.05, .115, .012), (.52, .40, -.80), 'CTrim', .006, (-.5, 0, 0)); rbox((.105, .062, .014), (.36, .43, -.77), 'CTrim', .008, (-.35, 0, 0)); rbox((.02, .25, .02), (.36, .54, -.80), 'CBlack', .004, (.2, 0, 0)); rbox((.07, .16, .02), (.18, .40, -.80), 'CTrim', .01, (-.6, 0, 0))
for px, py, pz, w, r, n in ((.52, .40, -.80, .036, -.5, 5), (.36, .43, -.77, .088, -.35, 3), (.18, .40, -.80, .055, -.6, 5)):
    for k in range(n): o = (k - (n - 1) / 2) * .019; rbox((w, .007, .004), (px, py + o * math.cos(r) + .003, pz + o * math.sin(r) + .008), 'CRubber', .0015, (r, 0, 0), 1)
# ステアリングコラム
T = .42
def onaxis(d): return (.37, .9 - d * math.sin(T) , -.43 - d * math.cos(T))
loft([[(p[0] + w * math.copysign(abs(math.cos(a)) ** .7, math.cos(a)), p[1] + h * math.copysign(abs(math.sin(a)) ** .7, math.sin(a)) * math.cos(T), p[2] - h * math.sin(a) * math.sin(T)) for a in [q * math.tau / 32 for q in range(32)]] for p, w, h in [(onaxis(.05), .040, .040), (onaxis(.055), .052, .050), (onaxis(.09), .058, .056), (onaxis(.17), .064, .066), (onaxis(.24), .07, .08)]], 'CPlastic')
for sx in (-1, 1):  # ウインカー/ワイパーレバー
    b = Vector(onaxis(.072)); P = [b + Vector((sx * d, .012 + d * .10, d * .05)) for d in (.04, .08, .12, .15, .168)]
    tube([tuple(p) for p in P], lambda t: .0065 + .003 * sst((t - .4) / .4), 'CPlastic', 14); e = P[-1]; tube([tuple(P[-2] + (e - P[-2]) * .2), tuple(P[-2] + (e - P[-2]) * .45)], .0102, 'CTrim', 14)

# ================= ハンドル (原点中心, +z が運転者側) =================
CUR = 'Wheel'; Rm = .178; I = XF((0, 0, 0)); N = 112
def rim_r(a): return Rm - .009 * sst((-math.sin(a) - .86) / .12)     # 下側をわずかに平らに
rings = []
for k in range(N):
    a = k * math.tau / N; g = 1 + .10 * (math.exp(-((math.sin(a) - .30) / .16) ** 2) if abs(math.cos(a)) > .5 else 0)   # 10時10分の握り
    c = Vector((math.cos(a), math.sin(a), 0)) * rim_r(a); u = Vector((math.cos(a), math.sin(a), 0)); w = Vector((0, 0, 1))
    rings.append([tuple(c + u * .0142 * g * math.cos(t) + w * .0168 * g * math.sin(t)) for t in [q * math.tau / 18 for q in range(18)]])
loft(rings + [rings[0]], 'CLeather', caps=False, xf=I)
stitches([(math.cos(a) * (rim_r(a) - .0139), math.sin(a) * (rim_r(a) - .0139), .004) for a in [k * math.tau / 160 for k in range(161)]], L=.006, gap=.004, xf=I)
for a in (.62, math.pi - .62, -.62, math.pi + .62):  # 革の継ぎ目
    c = Vector((math.cos(a), math.sin(a), 0)); tube([tuple(c * (rim_r(a) + .0147 * math.cos(t)) + Vector((0, 0, .0173 * math.sin(t)))) for t in [q * math.tau / 24 for q in range(24)]], .0009, 'CBlack', 5, closed=True, xf=I)
# ホーンパッド (ふくらんだエアバッグカバー)
def pad(w, h, z, p=3.2, dy=0, n=48): return [(w * math.copysign(abs(math.cos(a)) ** (2 / p), math.cos(a)), dy + h * math.copysign(abs(math.sin(a)) ** (2 / p), math.sin(a)) * (1 - .10 * abs(math.cos(a)) * (math.sin(a) < 0)), z) for a in [q * math.tau / n for q in range(n)]]
loft([pad(.066, .050, -.02), pad(.074, .058, -.010), pad(.0775, .0610, .006), pad(.0765, .0600, .016), pad(.071, .055, .0235), pad(.060, .045, .0285), pad(.040, .030, .0315), pad(.018, .013, .0325), pad(.001, .001, .0327)], 'CDash', xf=I)
tube(pad(.0790, .0625, .009), .0011, 'CBlack', 6, closed=True, xf=I)
lathe([(0, .0350), (.0135, .0345), (.0140, .0355), (.0155, .0355), (.0165, .034), (.017, .029)], (0, 0, 0), 'CTrim', seg=40); lathe([(0, .0358), (.0134, .0352), (.0136, .0340)], (0, 0, 0), 'CPiano', seg=40)
for o in (-.0042, .0002, .0046): tube([(x, o + .0017 * math.sin(x * 620), .0364) for x in [lerp(-.0085, .0085, k / 20) for k in range(21)]], .0008, 'CTrim', 6, xf=I)  # 波の紋章
# スポーク (左右 + 下二股)
def spoke(P, m, xf=I): loft([[(x + w * nx * c, y + w * ny * c, z + d * s) for c, s in [(math.copysign(abs(math.cos(a)) ** .6, math.cos(a)), math.copysign(abs(math.sin(a)) ** .7, math.sin(a))) for a in [q * math.tau / 20 for q in range(20)]]] for x, y, z, w, d, nx, ny in P], m, xf=xf)
for sx in (-1, 1):
    spoke([(sx * .062, .004, .004, .036, .012, 0, 1), (sx * .085, .004, .006, .031, .011, 0, 1), (sx * .115, .005, .006, .026, .0095, 0, 1), (sx * .145, .010, .004, .022, .009, 0, 1), (sx * .170, .014, .001, .021, .009, 0, 1)], 'CPlastic')
    spoke([(sx * .083, .004, .014, .0265, .0040, 0, 1), (sx * .110, .005, .0135, .0225, .0038, 0, 1), (sx * .138, .009, .0105, .0180, .0035, 0, 1)], 'CPiano')
    spoke([(sx * .022, -.052, .002, .013, .009, 1, 0), (sx * .027, -.090, .003, .0105, .008, 1, 0), (sx * .034, -.130, .002, .0095, .0075, 1, 0), (sx * .042, -.163, 0, .013, .008, 1, 0)], 'CTrim')
    for j in range(2):  # スイッチ
        rbox((.018, .0115, .005), (sx * (.098 + j * .022), .0155 + j * .0015, .0165 - j * .0015), 'CPlastic', .0025); rbox((.018, .0115, .005), (sx * (.098 + j * .022), -.0075 + j * .0015, .0165 - j * .0015), 'CPlastic', .0025)
        rbox((.0065, .0011, .0006), (sx * (.098 + j * .022), .0155 + j * .0015, .0193 - j * .0015), 'CLed', .0002, seg=1); rbox((.0011, .0055, .0006), (sx * (.098 + j * .022), -.0075 + j * .0015, .0193 - j * .0015), 'CLed', .0002, seg=1)

# ================= 仕上げ: 細分化 → UV(実寸の箱投影) → AO焼き込み → 材質ごとに結合 =================
random.seed(4); GA = math.pi * (3 - math.sqrt(5)); NR_ = 56
HEMI = [(math.sqrt((i + .5) / NR_) * math.cos(i * GA), math.sqrt((i + .5) / NR_) * math.sin(i * GA), math.sqrt(1 - (i + .5) / NR_)) for i in range(NR_)]
def merged(obs):
    bm = bmesh.new()
    for o in obs: bm.from_mesh(o.data)
    return bm
tot = 0
for root, obs in PARTS.items():
    for o in obs:
        bm = bmesh.new(); bm.from_mesh(o.data)
        for _ in range(3):
            es = [e for e in bm.edges if e.calc_length() > (.055 if root == 'Cockpit' else .03)]
            if not es or len(bm.verts) > 9000: break
            bmesh.ops.subdivide_edges(bm, edges=es, cuts=1, use_grid_fill=True)
        bmesh.ops.triangulate(bm, faces=bm.faces); 
        if o.data.has_custom_normals and not es: bm.free(); continue
        bm.to_mesh(o.data); bm.free()
        for p in o.data.polygons: p.use_smooth = True
    tmp = merged(obs); bvh = BVHTree.FromBMesh(tmp); tmp.free(); R = .55 if root == 'Cockpit' else .07
    e = bpy.data.objects.new(root, None); bpy.context.scene.collection.objects.link(e); by = {}
    for o in obs:
        me = o.data; col = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); uv = me.uv_layers.new(name='UV')
        lit = me.materials[0].name in ('CAmb', 'CLed', 'CHazard', 'CLens')
        for v in me.vertices:
            n = v.normal; q = n.to_track_quat('Z', 'X'); acc = 0; p = v.co + n * .0012
            if not lit:
                for h in HEMI:
                    hit = bvh.ray_cast(p, q @ Vector(h), R)
                    if hit[0] is not None: acc += (1 - hit[3] / R) ** .7
            a = 1 - .92 * min(1, acc / NR_ * 1.15); a = max(.06, a) ** 1.25; col.data[v.index].color = (a, a, a, 1)
        for p in me.polygons:
            n = p.normal; ax = max(range(3), key=lambda i: abs(n[i]))
            for li in p.loop_indices:
                c = me.vertices[me.loops[li].vertex_index].co; uv.data[li].uv = (c.y, c.z) if ax == 0 else (c.x, c.z) if ax == 1 else (c.x, c.y)
        me.color_attributes.active_color = col; by.setdefault(me.materials[0].name, []).append(o)
    for m, L in by.items():
        for o in bpy.context.selected_objects: o.select_set(False)
        for o in L: o.select_set(True)
        bpy.context.view_layer.objects.active = L[0]
        if len(L) > 1: bpy.ops.object.join()
        L[0].name = root + '_' + m; L[0].parent = e; tot += len(L[0].data.polygons)
print('tris', tot)
tmpf = os.path.join(tempfile.mkdtemp(), 'c.glb')
bpy.ops.export_scene.gltf(filepath=tmpf, export_format='GLB', export_yup=True, export_vertex_color='ACTIVE', export_all_vertex_colors=False)
b = open(tmpf, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); o = 20 + n; bn = struct.unpack('<I', b[o:o + 4])[0]
j['buffers'][0]['uri'] = 'data:application/octet-stream;base64,' + base64.b64encode(b[o + 8:o + 8 + bn]).decode()
open(out, 'w').write(json.dumps(j, separators=(',', ':'))); print('wrote', out, os.path.getsize(out) // 1024, 'KB', [k for k in j['meshes'][0]['primitives'][0]['attributes']])
