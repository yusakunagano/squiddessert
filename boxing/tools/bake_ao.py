# Soft contact shadow for the skin: how open the sky is above each vertex, baked with Blender's ray caster.
# usage: python bake_ao.py out/   (needs the bpy wheel; adds the 'ao' array to out/human.js)
import sys,re,json,base64,numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
F=sys.argv[1]+'/human.js';s=open(F).read();i=s.index('window.HUMAN=')+13;D=json.loads(s[i:s.rindex(';')]);B=bytearray(base64.b64decode(D['bin']));X=D['meta']['idx']
A=lambda n:np.frombuffer(bytes(B),dict(int16='<i2',int8='i1',uint8='u1',uint16='<u2')[X[n][2]],X[n][1],X[n][0])
ks=(0,2,9);T=np.concatenate([A('body').reshape(-1,3),A('head').reshape(-1,3)]);out=0
for k in ks:
    P=A(f'P{k}').reshape(-1,3)*2.2/32767;N=A(f'N{k}').reshape(-1,3)/127.;t=BVHTree.FromPolygons(P.tolist(),T.tolist(),all_triangles=True);r=np.random.default_rng(1);d=r.normal(size=(96,3));d/=np.linalg.norm(d,axis=1)[:,None];ao=np.ones(len(P))
    for v in np.unique(T):
        n=N[v]/max(1e-6,np.linalg.norm(N[v]));q=d+n*1.02;q/=np.linalg.norm(q,axis=1)[:,None];o=Vector(P[v]+n*.0016);h=0
        for e in q:
            g=t.ray_cast(o,Vector(e),.16)
            if g[0] is not None:h+=1-(g[3]/.16)**.8
        ao[v]=1-h/len(q)
    out=out+ao/len(ks)
# identical points on both sides of a texture seam get the same value
_,inv=np.unique(np.round(P,4),axis=0,return_inverse=True);inv=inv.ravel();c=np.bincount(inv);out=(np.bincount(inv,out)/c)[inv]
while len(B)%4:B.append(0)
X['ao']=[len(B),len(out),'uint8'];B.extend((np.clip(out,0,1)*255).astype('u1').tobytes());D['bin']=base64.b64encode(bytes(B)).decode()
open(F,'w').write(s[:i]+json.dumps(D,separators=(',',':'))+';');print('ao',out.min(),out.mean())
