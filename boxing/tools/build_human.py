"""Builds boxing/human.js from the CC0 MakeHuman base mesh, morph targets and rig.
usage: python3 build_human.py <makehuman checkout>/makehuman/data <out dir>
"""
import sys,json,os,base64,io
import numpy as np
D=sys.argv[1];OUT=sys.argv[2]
T=D+'/targets/'
# ---------- base mesh
V=[];VT=[];F=[];grp=None
for l in open(D+'/3dobjs/base.obj'):
    p=l.split()
    if not p:continue
    if p[0]=='v':V.append([float(x) for x in p[1:4]])
    elif p[0]=='vt':VT.append([float(x) for x in p[1:3]])
    elif p[0]=='g':grp=p[1]
    elif p[0]=='f' and grp=='body':F.append([tuple(int(y)-1 for y in x.split('/')[:2]) for x in p[1:]])
V=np.array(V);VT=np.array(VT)
_c={}
def tgt(name):
    if name not in _c:
        i=[];d=[]
        for l in open(T+name+'.target'):
            p=l.split()
            if len(p)==4 and p[0][0]!='#':i.append(int(p[0]));d.append([float(x) for x in p[1:]])
        _c[name]=(np.array(i,int),np.array(d).reshape(-1,3))
    return _c[name]
def both(n):return ['/'.join([n.split('/')[0],s+'-'+n.split('/')[1]]) for s in 'lr']
PAIR=('cheek/','eyes/','ears/','armslegs/')
def morph(spec):
    P=V.copy()
    for n,w in spec.items():
        for m in (both(n) if n.startswith(PAIR) and 'height-' not in n.replace('eye-height','') and not n.startswith('armslegs/lowerlegs') and not n.startswith('armslegs/upperlegs') else [n]):
            i,d=tgt(m);P[i]+=w*d
    return P
def body(eth,muscle=1.,weight='averageweight',wmix=0.,height=0.,old=0.,ideal=.6,face={}):
    """muscle 0..1 (average..max); wmix>0 toward maxweight, <0 toward minweight"""
    s={}
    def add(n,w):
        if w:s[n]=s.get(n,0)+w
    for e,w in eth.items():
        add(f'macrodetails/{e}-male-young',w*(1-old));add(f'macrodetails/{e}-male-old',w*old)
    we={'averageweight':1-abs(wmix)};we['maxweight' if wmix>0 else 'minweight']=abs(wmix)
    for mu,mw in (('maxmuscle',muscle),('averagemuscle',1-muscle)):
        for wg,ww in we.items():
            k=mw*ww
            if not k:continue
            add(f'macrodetails/universal-male-young-{mu}-{wg}',k*(1-old));add(f'macrodetails/universal-male-old-{mu}-{wg}',k*old)
            add(f'macrodetails/proportions/male-young-{mu}-{wg}-idealproportions',k*ideal)
            add(f'macrodetails/height/male-young-{mu}-{wg}-'+('maxheight' if height>0 else 'minheight'),k*abs(height))
    for k,w in ATH.items():add(k,w)
    for k,w in face.items():add(k,w)
    return morph(s)
# athletic definition on top of the macro shape
ATH={'armslegs/upperarm-shoulder-muscle-incr':.35,'torso/torso-muscle-dorsi-incr':.35,'torso/torso-muscle-pectoral-incr':.12,
 'stomach/stomach-tone-incr':.9,'armslegs/lowerarm-muscle-incr':.35,'armslegs/upperarm-muscle-incr':.2,'neck/neck-scale-horiz-incr':.25,'armslegs/lowerleg-muscle-incr':.2,'pelvis/pelvis-tone-incr':.5}
A,C,S='african','caucasian','asian'
FIGHTERS=[
 dict(eth={C:.75,A:.25},muscle=.9,wmix=.18,height=-.15,face={'head/head-square':.5,'chin/chin-width-incr':.45,'nose/nose-width2-incr':.5,'nose/nose-hump-incr':.5,'nose/nose-scale-horiz-incr':.35,'eyebrows/eyebrows-trans-forward':.6,'eyebrows/eyebrows-trans-down':.5,'forehead/forehead-trans-forward':.2,'neck/neck-scale-horiz-incr':.4,'cheek/cheek-volume-incr':.3,'chin/chin-prominent-incr':.3},old=.12),
 dict(eth={A:1},muscle=1,wmix=-.05,height=0,face={'head/head-rectangular':.3,'chin/chin-prominent-incr':.4,'chin/chin-bones-incr':.5,'cheek/cheek-bones-incr':.6,'eyebrows/eyebrows-trans-forward':.6,'eyebrows/eyebrows-angle-down':.4,'eyebrows/eyebrows-trans-down':.4,'cheek/cheek-inner-decr':.4},old=.1),
 dict(eth={A:.75,C:.25},muscle=.8,wmix=-.2,height=.05,face={'head/head-oval':.5,'cheek/cheek-bones-incr':.4,'nose/nose-scale-horiz-decr':.3,'chin/chin-width-decr':.3,'eyes/eye-scale-incr':.2,'eyebrows/eyebrows-trans-forward':.25}),
 dict(eth={A:.9,C:.1},muscle=.7,wmix=-.35,height=.5,face={'head/head-rectangular':.6,'head/head-scale-vert-incr':.25,'cheek/cheek-bones-incr':.6,'cheek/cheek-inner-decr':.6,'nose/nose-scale-vert-incr':.3,'chin/chin-height-incr':.35,'chin/chin-prominent-incr':.3,'eyebrows/eyebrows-trans-forward':.4,'eyebrows/eyebrows-trans-down':.3},old=.08),
 dict(eth={S:.65,C:.15,A:.2},muscle=1,wmix=-.1,height=-.4,face={'head/head-round':.3,'head/head-square':.25,'cheek/cheek-bones-incr':.5,'nose/nose-width2-incr':.35,'nose/nose-scale-horiz-incr':.3,'chin/chin-width-incr':.25,'eyebrows/eyebrows-trans-forward':.35}),
 dict(eth={S:1},muscle=.85,wmix=-.2,height=-.2,face={'head/head-oval':.3,'chin/chin-width-decr':.15,'chin/chin-prominent-incr':.2,'nose/nose-scale-horiz-decr':.15,'nose/nose-scale-depth-incr':.15,'eyebrows/eyebrows-trans-forward':.15,'cheek/cheek-inner-decr':.25}),
 dict(eth={S:.7,C:.3},muscle=.9,wmix=-.05,height=0), # the player
 # short, thick-necked and barrel-chested pressure fighter
 dict(eth={A:.85,C:.15},muscle=1,wmix=.34,height=-.35,face={'head/head-square':.35,'head/head-round':.25,'neck/neck-scale-horiz-incr':1.0,'cheek/cheek-volume-incr':.35,'chin/chin-width-incr':.4,'nose/nose-width2-incr':.4,'nose/nose-scale-horiz-incr':.3,'eyebrows/eyebrows-trans-forward':.5,'eyebrows/eyebrows-trans-down':.35,'forehead/forehead-trans-forward':.15,'torso/torso-muscle-pectoral-incr':.35,'armslegs/upperarm-muscle-incr':.45,'armslegs/upperarm-shoulder-muscle-incr':.5}),
 # tall, long-limbed, smooth-muscled heavyweight who fights off the back foot
 dict(eth={A:.7,C:.3},muscle=.85,wmix=.02,height=.4,face={'head/head-oval':.55,'cheek/cheek-bones-incr':.25,'cheek/cheek-volume-incr':.2,'chin/chin-width-incr':.1,'nose/nose-width2-incr':.2,'eyes/eye-scale-incr':.15,'eyebrows/eyebrows-trans-forward':.15}),
 # --- second eight (invented faces; only the body type follows the fighting style)
 # sleek all-rounder
 dict(eth={A:.8,C:.2},muscle=.85,wmix=-.16,height=.12,face={'head/head-oval':.35,'head/head-rectangular':.25,'chin/chin-prominent-incr':.2,'nose/nose-scale-vert-incr':.2,'mouth/mouth-scale-horiz-incr':.25,'eyebrows/eyebrows-trans-forward':.2}),
 # small, loose and wiry trickster
 dict(eth={C:.6,S:.4},muscle=.7,wmix=-.28,height=-.45,face={'head/head-triangular':.35,'chin/chin-width-decr':.35,'nose/nose-hump-incr':.35,'nose/nose-scale-vert-incr':.35,'nose/nose-scale-depth-incr':.3,'eyes/eye-scale-incr':.25,'mouth/mouth-scale-horiz-incr':.35,'cheek/cheek-bones-incr':.2}),
 # raw-boned brawler
 dict(eth={A:1},muscle=.95,wmix=.08,height=.18,face={'head/head-rectangular':.4,'head/head-diamond':.25,'chin/chin-width-incr':.45,'chin/chin-bones-incr':.6,'nose/nose-width2-incr':.55,'nose/nose-scale-horiz-incr':.4,'eyebrows/eyebrows-trans-forward':.75,'eyebrows/eyebrows-trans-down':.55,'cheek/cheek-bones-incr':.5,'mouth/mouth-lowerlip-volume-incr':.4},old=.12),
 # giant heavyweight
 dict(eth={A:.9,C:.1},muscle=.95,wmix=.22,height=.72,face={'head/head-square':.45,'head/head-scale-vert-incr':.2,'chin/chin-width-incr':.3,'chin/chin-height-incr':.3,'nose/nose-scale-horiz-incr':.25,'neck/neck-scale-horiz-incr':.6,'eyebrows/eyebrows-trans-forward':.35,'cheek/cheek-volume-incr':.15,'torso/torso-muscle-pectoral-incr':.2,'armslegs/upperarm-muscle-incr':.25}),
 # compact southpaw with thick calves and shoulders
 dict(eth={S:.95,C:.05},muscle=1,wmix=-.02,height=-.45,face={'head/head-square':.3,'head/head-round':.2,'cheek/cheek-bones-incr':.35,'cheek/cheek-volume-incr':.2,'nose/nose-scale-horiz-incr':.35,'nose/nose-scale-depth-decr':.15,'chin/chin-prominent-decr':.1,'mouth/mouth-scale-vert-incr':.25,'armslegs/lowerleg-muscle-incr':.5,'armslegs/upperarm-shoulder-muscle-incr':.3}),
 # neat, lean defensive master
 dict(eth={A:.75,C:.25},muscle=.95,wmix=-.22,height=-.12,face={'head/head-round':.35,'head/head-oval':.2,'chin/chin-width-decr':.1,'nose/nose-width2-incr':.25,'mouth/mouth-scale-horiz-decr':.15,'eyebrows/eyebrows-trans-up':.3,'cheek/cheek-volume-incr':.1}),
 # graceful flurry puncher
 dict(eth={A:.65,C:.35},muscle=.8,wmix=-.12,height=-.02,face={'head/head-triangular':.2,'head/head-oval':.3,'cheek/cheek-bones-incr':.3,'chin/chin-prominent-incr':.3,'nose/nose-scale-horiz-decr':.15,'nose/nose-point-up':.3,'mouth/mouth-scale-horiz-incr':.2,'eyes/eye-scale-incr':.1}),
 # sturdy body puncher
 dict(eth={C:.5,S:.5},muscle=.85,wmix=.06,height=-.22,face={'head/head-square':.4,'chin/chin-width-incr':.3,'nose/nose-scale-horiz-incr':.25,'nose/nose-hump-incr':.25,'cheek/cheek-volume-incr':.3,'eyebrows/eyebrows-trans-forward':.4,'eyebrows/eyebrows-angle-down':.25,'neck/neck-scale-horiz-incr':.35}),
 # the trainer: an older ex-fighter who has filled out
 dict(eth={C:.8,A:.2},muscle=.55,wmix=.42,height=-.05,ideal=.3,old=.55,face={'head/head-round':.3,'head/head-square':.2,'nose/nose-width2-incr':.5,'nose/nose-hump-incr':.4,'cheek/cheek-volume-incr':.35,'chin/chin-width-incr':.25,'eyebrows/eyebrows-trans-forward':.35,'neck/neck-scale-horiz-incr':.4,'stomach/stomach-tone-incr':-.7}),
 # --- third group (invented faces again), kept in human2.js
 # 18 upright, handsome all-round puncher
 dict(eth={C:.7,S:.3},muscle=.85,wmix=-.16,height=.10,face={'head/head-oval':.45,'chin/chin-width-incr':.15,'chin/chin-prominent-incr':.25,'nose/nose-scale-horiz-decr':.2,'eyes/eye-scale-incr':.15,'cheek/cheek-bones-incr':.25,'eyebrows/eyebrows-trans-forward':.25}),
 # 19 wide-shouldered athlete with fast hands
 dict(eth={A:.85,C:.15},muscle=1,wmix=-.10,height=.08,face={'head/head-square':.2,'head/head-oval':.25,'cheek/cheek-bones-incr':.35,'nose/nose-scale-horiz-incr':.2,'mouth/mouth-scale-horiz-incr':.2,'eyebrows/eyebrows-angle-down':.2,'torso/torso-muscle-pectoral-incr':.3,'armslegs/upperarm-shoulder-muscle-incr':.35}),
 # 20 lean, neat technician
 dict(eth={S:1},muscle=.8,wmix=-.26,height=-.42,face={'head/head-oval':.5,'chin/chin-width-decr':.3,'cheek/cheek-bones-incr':.3,'nose/nose-scale-vert-incr':.15,'eyebrows/eyebrows-angle-up':.2,'mouth/mouth-scale-horiz-decr':.15}),
 # 21 slippery little southpaw
 dict(eth={A:.7,C:.3},muscle=.8,wmix=-.2,height=-.22,face={'head/head-triangular':.25,'head/head-oval':.25,'nose/nose-width2-incr':.35,'nose/nose-scale-horiz-incr':.2,'chin/chin-prominent-decr':.2,'eyes/eye-scale-incr':.25,'eyebrows/eyebrows-trans-up':.35,'cheek/cheek-inner-decr':.3}),
 # 22 enormous, thick-armed slugger
 dict(eth={A:.9,C:.1},muscle=.9,wmix=.42,height=.5,face={'head/head-round':.4,'head/head-square':.35,'neck/neck-scale-horiz-incr':.9,'cheek/cheek-volume-incr':.4,'chin/chin-width-incr':.45,'nose/nose-width2-incr':.5,'nose/nose-scale-horiz-incr':.35,'eyebrows/eyebrows-trans-forward':.5,'armslegs/upperarm-muscle-incr':.6,'armslegs/upperarm-shoulder-muscle-incr':.45},old=.15),
 # 23 sculpted cruiser-sized warrior
 dict(eth={A:.95,C:.05},muscle=1,wmix=.10,height=.32,face={'head/head-rectangular':.3,'head/head-square':.25,'chin/chin-prominent-incr':.3,'chin/chin-bones-incr':.35,'nose/nose-scale-horiz-incr':.25,'cheek/cheek-bones-incr':.4,'neck/neck-scale-horiz-incr':.6,'torso/torso-muscle-pectoral-incr':.45,'armslegs/upperarm-shoulder-muscle-incr':.4}),
 # 24 small, slim textbook boxer
 dict(eth={C:.55,S:.45},muscle=.8,wmix=-.3,height=-.5,face={'head/head-oval':.3,'head/head-diamond':.25,'chin/chin-width-decr':.2,'nose/nose-scale-depth-incr':.2,'nose/nose-hump-incr':.2,'eyebrows/eyebrows-trans-forward':.2,'cheek/cheek-bones-incr':.3}),
 # 25 stocky whirlwind with a cloud of hair
 dict(eth={S:.9,C:.1},muscle=.95,wmix=-.04,height=-.55,face={'head/head-square':.35,'head/head-diamond':.2,'cheek/cheek-bones-incr':.5,'chin/chin-width-incr':.2,'eyebrows/eyebrows-trans-forward':.45,'eyebrows/eyebrows-trans-down':.25,'nose/nose-scale-horiz-incr':.25}),
 # 26 hard, sinewy southpaw body puncher
 dict(eth={S:.8,A:.2},muscle=.95,wmix=-.12,height=-.48,face={'head/head-diamond':.35,'cheek/cheek-bones-incr':.6,'cheek/cheek-inner-decr':.35,'nose/nose-width2-incr':.35,'nose/nose-scale-horiz-incr':.3,'mouth/mouth-scale-vert-incr':.3,'mouth/mouth-lowerlip-volume-incr':.3}),
 # 27 tireless rusher
 dict(eth={S:1},muscle=.85,wmix=.0,height=-.5,face={'head/head-round':.45,'cheek/cheek-volume-incr':.3,'nose/nose-width2-incr':.45,'nose/nose-scale-depth-decr':.2,'chin/chin-width-incr':.25,'eyebrows/eyebrows-angle-up':.15,'neck/neck-scale-horiz-incr':.35}),
 # 28 cocky showman
 dict(eth={S:.9,C:.1},muscle=.85,wmix=-.2,height=-.38,face={'head/head-triangular':.35,'head/head-diamond':.15,'chin/chin-prominent-incr':.3,'chin/chin-width-decr':.2,'eyebrows/eyebrows-angle-down':.35,'eyebrows/eyebrows-trans-forward':.3,'mouth/mouth-scale-horiz-incr':.25,'nose/nose-point-up':.2}),
 # 29 square-jawed, granite-chinned stalker
 dict(eth={S:.5,C:.5},muscle=.9,wmix=-.06,height=.06,face={'head/head-square':.35,'head/head-rectangular':.2,'chin/chin-width-incr':.35,'chin/chin-bones-incr':.3,'nose/nose-width2-incr':.25,'eyebrows/eyebrows-trans-forward':.35,'cheek/cheek-bones-incr':.3,'neck/neck-scale-horiz-incr':.4}),
 # 30 thick-necked counter puncher
 dict(eth={C:.85,S:.15},muscle=1,wmix=.10,height=-.12,face={'head/head-round':.3,'head/head-square':.3,'neck/neck-scale-horiz-incr':.85,'chin/chin-width-incr':.3,'cheek/cheek-volume-incr':.2,'nose/nose-scale-horiz-incr':.2,'nose/nose-hump-incr':.3,'eyebrows/eyebrows-trans-forward':.4,'armslegs/upperarm-muscle-incr':.4,'armslegs/upperarm-shoulder-muscle-incr':.35}),
 # 31 light-footed southpaw who works the angles
 dict(eth={C:1},muscle=.85,wmix=-.2,height=-.25,face={'head/head-oval':.35,'head/head-square':.2,'chin/chin-width-incr':.1,'chin/chin-prominent-incr':.2,'nose/nose-scale-vert-incr':.2,'nose/nose-point-down':.2,'cheek/cheek-bones-incr':.3,'cheek/cheek-inner-decr':.2,'eyebrows/eyebrows-trans-forward':.3,'eyebrows/eyebrows-angle-down':.15}),
]
# ---------- skeleton: collapse 163 bones to the ones we animate
rig=json.load(open(D+'/rigs/default.mhskel'));B=rig['bones']
KEEP=['root','spine03','spine02','spine01','neck01','head','jaw','eye.L','eye.R']
for s in 'LR':KEEP+=[b+'.'+s for b in('clavicle','shoulder01','upperarm01','upperarm02','lowerarm01','lowerarm02','wrist','upperleg01','upperleg02','lowerleg01','foot')]
def anc(b):
    if b.startswith('breast'):return 'spine01'
    while b not in KEEP:b=B[b]['parent']
    return b
mw=json.load(open(D+'/rigs/default_weights.mhw'))['weights']
W=np.zeros((len(V),len(KEEP)))
for b,l in mw.items():
    a=KEEP.index(anc(b))
    for i,w in l:W[int(i),a]+=w
def jpos(P,n):return P[rig['joints'][n]].mean(0)
def joints(P):return np.array([jpos(P,B[b]['head']) for b in KEEP])
par=[-1 if B[b]['parent'] is None else KEEP.index(anc(B[b]['parent'])) for b in KEEP]
# ---------- split vertices by uv, triangulate
nb=max(v for f in F for v,_ in f)+1
key={};src=[];uv=[];tri=[]
for f in F:
    ix=[]
    for v,t in f:
        if (v,t) not in key:key[v,t]=len(src);src.append(v);uv.append(VT[t])
        ix.append(key[v,t])
    tri.append([ix[0],ix[1],ix[2]]);
    if len(ix)==4:tri.append([ix[0],ix[2],ix[3]])
src=np.array(src);uv=np.array(uv);tri=np.array(tri)
def normals(P,t,n=None):
    N=np.zeros((n or len(P),3));fn=np.cross(P[t[:,1]]-P[t[:,0]],P[t[:,2]]-P[t[:,0]])
    for k in range(3):np.add.at(N,t[:,k],fn)
    return N/np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-12)
if __name__=='__main__':
    Ps=[body(**f) for f in FIGHTERS]
    for i,P in enumerate(Ps):
        b=P[:nb];print(i,'height',np.ptp(b[:,1])/10,'joints ok')
    np.savez(OUT+'/stage1.npz',Ps=np.array(Ps),W=W[:nb],src=src,uv=uv,tri=tri,J=np.array([joints(P) for P in Ps]),par=par,keep=KEEP)
    print(len(src),len(tri),'maxinf',(W[:nb]>0).sum(1).max());print(dict(zip(KEEP,np.round(joints(Ps[1])/10,3).tolist())))
