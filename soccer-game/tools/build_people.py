"""Builds people.js: footballers (skin, head, shirt, shorts, socks, hands, boots in ONE skinned mesh with three
levels of detail) from the bodies in boxing/human.js + human2.js, which come from the CC0 MakeHuman base mesh.
usage: python3 build_people.py <repo>/boxing <out.js>      needs numpy scipy meshoptimizer fast-simplification"""
import sys,json,re,base64,numpy as np
import scipy.sparse as sp, fast_simplification as fs, meshoptimizer as mo
D,OUT=sys.argv[1:3]
def rd(f,k):
    s=open(D+'/'+f).read();return json.loads(s[s.index(k)+len(k):].rstrip().rstrip(';'))
H=rd('human.js','window.HUMAN=');M=H['meta'];B1=base64.b64decode(H['bin']);X=rd('human2.js','window.HUMAN2=');B2=base64.b64decode(X['bin'])
def arr(n):
    (o,l,t),b=(M['idx'][n],B1) if n in M['idx'] else (X['idx'][n],B2)
    return np.frombuffer(b,dtype=t,count=l,offset=o)
S=2.2/32767
pos0=lambda n:arr(n).reshape(-1,3)*S
nor=lambda n:arr(n).reshape(-1,3)/127
BODIES=[18,31,29,10,0,2,3,9,19,5]          # light, light, light, light, stocky, dark, tall dark, dark, dark, asian
REF=1;BN=M['bones'];bi=BN.index
unit=lambda v:v/np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1e-9)
sst=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
def normals(P,T):
    n=np.zeros_like(P);f=np.cross(P[T[:,1]]-P[T[:,0]],P[T[:,2]]-P[T[:,0]])
    for i in range(3):np.add.at(n,T[:,i],f)
    return unit(n)
def lap(T,n):
    i=np.concatenate([T[:,0],T[:,1],T[:,2],T[:,1],T[:,2],T[:,0]]);j=np.concatenate([T[:,1],T[:,2],T[:,0],T[:,0],T[:,1],T[:,2]])
    A=sp.csr_matrix((np.ones(len(i)),(i,j)),(n,n));A.data[:]=1;return sp.diags(1/np.maximum(np.asarray(A.sum(1)).ravel(),1))@A
def decim(P,T,k,extra):
    """quadric decimation; every other attribute is taken from the nearest original vertex"""
    p,t=fs.simplify(P.astype('f4'),T.astype('i4'),target_count=k);from scipy.spatial import cKDTree
    i=cKDTree(P).query(p)[1];return P[i],t,[e[i] for e in extra]
# the bodies are boxers: lengthen the legs, bring the shoulders in and take some bulk off the limbs
BODY_V=np.unique(np.concatenate([arr('body'),arr('head')]))
def trim(P,J0):
    J=np.array(J0);P=P.copy();hip=J[bi('upperleg01.L')][1];shx=J[bi('upperarm01.L')][0]
    for s_,l in((1,'.L'),(-1,'.R')):
        for a,b,k,lo,hi in(('upperleg01','lowerleg01',.90,.10,1.02),('lowerleg01','foot',.94,-.02,1.1),('upperarm01','lowerarm01',.84,-.12,1.05),('lowerarm01','wrist',.92,-.05,1.1)):
            A,B=J[bi(a+l)],J[bi(b+l)];ax=B-A;q=P-A;t=q@ax/(ax@ax);r=q-t[:,None]*ax;w=((t>lo)&(t<=hi)&(np.linalg.norm(r,axis=1)<.16)&(P[:,0]*s_>.008))*sst(lo,lo+.25,t);P-=r*((1-k)*w)[:,None]
    def warp(X):
        X=X.copy();up=sst(hip-.02,hip+.20,X[:,1]);x=X[:,0];head=sst(J[bi('neck01')][1]-.02,J[bi('neck01')][1]+.03,X[:,1])*(abs(x)<.12)
        X[:,0]=x-np.sign(x)*np.minimum(abs(x),shx)*.135*up*(1-head);X[:,2]=X[:,2]*(1-.05*up*(1-head));lg=np.minimum(X[:,1]-hip,0);X[:,1]=X[:,1]+lg*.075+.075*(hip-J[bi('foot.L')][1]);return X
    return warp(P),warp(J),warp
JJ={};PP={};WP={}
def pos(n):
    k=re.fullmatch(r'P(\d+)',n)
    if not k:return pos0(n)
    k=int(k[1])
    if k not in PP:PP[k],JJ[k],WP[k]=trim(pos0(n),M['J'][k])
    return PP[k]
def Jof(k):pos(f'P{k}');return JJ[k]
SI=arr('skinI').reshape(-1,4);SW=arr('skinW').reshape(-1,4);UV=arr('uv').reshape(-1,2);AO=arr('ao')
JR=Jof(REF);PR=pos(f'P{REF}');NR=nor(f'N{REF}')
hipY=JR[bi('upperleg01.L')][1];kneeY=JR[bi('lowerleg01.L')][1];shA=JR[bi('upperarm01.L')];elA=JR[bi('lowerarm01.L')];nk=JR[bi('neck01')]
q=PR*[1,1,1];q=np.stack([abs(PR[:,0]),PR[:,1],PR[:,2]],1);ax=elA-shA;L=np.linalg.norm(ax);al=(q-shA)@ax/L**2
armw=(SW*np.isin(SI,[i for i,b in enumerate(BN) if re.match('upperarm|lowerarm|wrist',b)])).sum(1)/255;arm=(armw>.5)&(al>-.05)
bT=np.concatenate([arr('body'),arr('pelv')]).reshape(-1,3);hT=arr('head').reshape(-1,3)
# ---- skin that the kit hides is thrown away
hid=np.where(arm,al<.70,((PR[:,1]<nk[1]-.075)|((abs(PR[:,0])>.068)&(PR[:,1]<nk[1]-.028)|(PR[:,2]<nk[2]-.055)&(PR[:,1]<nk[1]-.01)))&(PR[:,1]>hipY-.17));skT=bT[~hid[bT].all(1)]
# ---- shirt: the torso and upper arms, welded, inflated and ironed
key=np.unique(PR.round(5),axis=0,return_inverse=True)[1].ravel();first=np.zeros(key.max()+1,int);first[key[::-1]]=np.arange(len(key))[::-1]
inS=np.where(arm,al<.95,(PR[:,1]>hipY-.135)&(PR[:,1]<nk[1]+.055));sT=bT[inS[bT].all(1)];sT=first[key[sT]];sT=sT[(sT[:,0]!=sT[:,1])&(sT[:,1]!=sT[:,2])&(sT[:,0]!=sT[:,2])]
sv,st=np.unique(sT,return_inverse=True);sT=st.reshape(-1,3);Lm=lap(sT,len(sv))
def subdiv(T,n):
    e=np.sort(np.concatenate([T[:,[0,1]],T[:,[1,2]],T[:,[2,0]]]),1);u,i=np.unique(e,axis=0,return_inverse=True);i=i.ravel()+n;k=len(T);a,b,c=i[:k],i[k:2*k],i[2*k:]
    return u,np.concatenate([np.stack([T[:,0],a,c],1),np.stack([a,T[:,1],b],1),np.stack([c,b,T[:,2]],1),np.stack([a,b,c],1)])
def shirt(k):
    P=pos(f'P{k}')[sv].copy();J=Jof(k);r=PR[sv];a=al[sv];ar=arm[sv];n0=normals(P,sT)
    drop=sst(shA[1]-.10,hipY-.02,r[:,1])*(~ar)          # cloth falls from the chest, so it stands off further down
    off=np.where(ar,.006+.026*sst(.05,.75,a),.007+.030*drop+.052*sst(hipY+.10,hipY-.06,r[:,1]))*(1-.75*sst(nk[1]-.05,nk[1]+.02,r[:,1]))
    base=P.copy()
    for _ in range(34):P=P+.55*((Lm@P)-P)*(.35+.65*(1-sst(nk[1]-.03,nk[1]+.02,r[:,1])))[:,None]
    n=normals(P,sT);P=P+n*off[:,None]
    # below the chest the cloth hangs as a tube instead of following the waist
    yc=shA[1]-.13;b=(~ar)&(abs(r[:,1]-yc)<.03);zc=(P[b,2].max()+P[b,2].min())/2;A=abs(P[b,0]).max();B=(P[b,2].max()-P[b,2].min())/2
    ph=np.arctan2(P[:,0]/A,(P[:,2]-zc)/B);w=sst(yc+.02,yc-.14,r[:,1])*(~ar)*.88;rad=np.hypot(P[:,0]/A,(P[:,2]-zc)/B);t=np.maximum(rad,.965+.022*np.cos(ph*7+1));k_=1+(t/np.maximum(rad,.2)-1)*w;P[:,0]*=k_;P[:,2]=zc+(P[:,2]-zc)*k_
    d=((base-P)*n).sum(1);P=P+n*np.maximum(d+.004,0)[:,None]   # never inside the body
    for _ in range(2):P=P+.4*((Lm@P)-P)
    return P
# ---- shorts
tP,tT=pos('trunkP'),arr('trunkT').reshape(-1,3).astype(int);tP2,tT2,(tI,tW)=decim(tP,tT,4200,[arr('trunkI').reshape(-1,4),arr('trunkW').reshape(-1,4)])
def shorts(k):
    f=M['fit'][k];p=tP2*[f[0],1,1];p[:,1]=(p[:,1]-f[4])*f[1]+f[3];p[:,2]=(p[:,2]-f[6])*f[2]+f[5]
    dy=Jof(k)[bi('upperleg01.L')][1]-M['J'][k][bi('upperleg01.L')][1];top=sst(f[3]-.03,f[3]+.06,p[:,1]);p[:,0]*=.93-.11*top;p[:,2]=(p[:,2]-.02)*(.96-.17*top)+.02;p[:,1]+=dy
    return p
# ---- hands and boots: rigid
hP,hT2,_=decim(pos('handP'),arr('handT').reshape(-1,3).astype(int),1500,[]);oP,oT,_=decim(pos('bootP'),arr('bootT').reshape(-1,3).astype(int),2000,[])
def basis(f,u):z=unit(f);y=unit(u-(u@z)*z);return np.stack([np.cross(y,z),y,z],1)
def hand(k,s):
    J=Jof(k);l='.L' if s>0 else '.R';w=J[bi('wrist'+l)];A=basis(w-J[bi('lowerarm02'+l)],np.array([s*.75,.55,-.25]));m=hP*[-s,1,1] if s>0 else hP
    return w+(m*M['ht'][k]/1.79*.98)@A.T
def boot(k,s):
    J=Jof(k);c=J[bi('foot'+('.L' if s>0 else '.R'))];t=sst(.02,.075,oP[:,1]);sh=np.stack([1-.46*t,np.ones(len(t)),1-.42*t],1);q=(oP*sh+np.stack([0*t,.045*sst(.05,.14,oP[:,1]),-.006*t],1))*[s,1,1]*M['ht'][k]/1.79;return c+q
flip=lambda T:T[:,[0,2,1]]
# ---- one mesh
hv,ht=np.unique(hT,return_inverse=True);kv,kt=np.unique(skT,return_inverse=True);ht=ht.reshape(-1,3);kt=kt.reshape(-1,3)
from PIL import Image;import io
mk=np.asarray(Image.open(io.BytesIO(base64.b64decode(H['tex']['maskB'].split(',')[1]))).convert('RGB').resize((256,256)))[...,1]/255
import scipy.ndimage as nd
mk=nd.gaussian_filter(mk,3)
def hairmask():
    u=np.clip((UV[hv]/65535*256).astype(int),0,255);m=mk[255-u[:,1],u[:,0]];m2=mk[u[:,1],u[:,0]];return m,m2
ref=arr('ref').reshape(-1,3).astype(float)*9/32767;rh=ref[hv];hm=hairmask()[0]*((rh[:,1]>7.2)|((rh[:,2]<.1)&(rh[:,1]>6.6)))*(~((UV[hv]/65535<.16).all(1)))*sst(6.6,7.5,rh[:,1])
ear=(abs(rh[:,0])>.68)&(rh[:,1]<7.5)&(abs(rh[:,2])<.5);hm=hm*(~ear);print('hair',hm.max(),(hm>.5).sum(),[x.max() for x in hairmask()],rh.min(0),rh.max(0))
sk1=lambda n,b:(np.tile(np.array([[bi(b),0,0,0]],'uint8'),(n,1)),np.tile(np.array([[255,0,0,0]],'uint8'),(n,1)))
parts=[];T=[];off=0
def add(name,t,refp,uv,si,sw,part,a2):
    global off
    n=len(refp);T.append(t+off);parts.append(dict(n=n,ref=refp,uv=uv,si=si,sw=sw,part=np.full(n,part),a2=a2,name=name));off+=n
z2=lambda n:np.zeros((n,2),'uint16')
add('skin',kt,PR[kv],UV[kv],SI[kv],SW[kv],0,AO[kv]);add('head',ht,PR[hv],UV[hv],SI[hv],SW[hv],1,np.round(hm*255))
shR=shirt(REF);add('shirt',sT,shR,z2(len(sv)),SI[sv],SW[sv],2,np.round((normals(shR,sT)[:,2]*.5+.5)*255))
add('shorts',tT2,tP2,z2(len(tP2)),tI,tW,3,np.full(len(tP2),255))
for s,l in((1,'.L'),(-1,'.R')):
    add('hand'+l,flip(hT2) if s>0 else hT2,hP*[-s,1,1],z2(len(hP)),*sk1(len(hP),'wrist'+l),4,np.full(len(hP),255))
for s,l in((1,'.L'),(-1,'.R')):
    w=np.round(255*sst(.015,.10,oP[:,1])).astype('uint8');bsi=np.tile(np.array([[bi('foot'+l),bi('lowerleg01'+l),0,0]],'uint8'),(len(oP),1));bsw=np.stack([255-w,w,w*0,w*0],1)
    add('boot'+l,oT if s>0 else flip(oT),oP*[s,1,1],z2(len(oP)),bsi,bsw,5,np.full(len(oP),255))
def build(k):
    P=pos(f'P{k}');N=nor(f'N{k}');J=Jof(k);f=M['fit'][k];ps=[];ns=[]
    p=P[kv].copy();n=N[kv];r=PR[kv]
    sock=sst(kneeY-.075,kneeY-.095,r[:,1])*(abs(r[:,0])<.4);p=p+n*(.0045*sock)[:,None]
    sl=.022*sst(hipY-.36,hipY-.27,r[:,1])*(r[:,1]<hipY-.05)*(~arm[kv]);p=p-n*sl[:,None]
    ps.append(p);ns.append(n);ps.append(P[hv]);ns.append(N[hv])
    q=shirt(k);ps.append(q);ns.append(normals(q,sT));q=shorts(k);ps.append(q);ns.append(normals(q,tT2))
    for s in(1,-1):q=hand(k,s);ps.append(q);ns.append(normals(q,flip(hT2) if s>0 else hT2))
    for s in(1,-1):q=boot(k,s);ps.append(q);ns.append(normals(q,oT if s>0 else flip(oT)))
    return np.concatenate(ps),np.concatenate(ns)
BIN=bytearray();IDX={}
def put(n,a,t):
    while len(BIN)%4:BIN.append(0)
    a=np.asarray(a).astype(t).ravel();IDX[n]=[len(BIN),len(a),a.dtype.name];BIN.extend(a.tobytes())
cat=lambda k:np.concatenate([p[k] for p in parts])
q16=lambda p:np.round(p/S);q8=lambda n:np.round(n*127)
P0,N0=build(REF);full=np.concatenate(T)
def lod(rat,err):
    o=[]
    for t,p in zip(T,parts):
        ind=t.astype('uint32').ravel();r=rat.get(p['name'].split('.')[0],rat['*']);dst=np.zeros(len(ind),'uint32')
        n=mo.simplify(dst,ind,P0.astype('f4').copy(),index_count=len(ind),vertex_count=len(P0),target_index_count=int(len(ind)*r)//3*3,target_error=err);o.append(dst[:n])
    return np.concatenate(o)
L1=lod({'head':.30,'hand':.35,'boot':.35,'shorts':.4,'shirt':.6,'*':.4},.05);L2=lod({'head':.06,'hand':.10,'boot':.12,'shorts':.10,'shirt':.18,'*':.10},.3)
print('verts',off,'tris',len(full),len(L1)//3,len(L2)//3,{p['name']:(p['n'],len(t)) for p,t in zip(parts,T)})
put('ref',q16(cat('ref')),'<i2');put('uv',cat('uv'),'<u2');put('si',cat('si'),'u1');put('sw',cat('sw'),'u1');put('pt',np.stack([cat('part'),cat('a2')],1),'u1')
put('I0',full,'<u2');put('I1',L1,'<u2');put('I2',L2,'<u2');put('eyeUV',arr('eyeUV'),'<u2');put('eyeT',arr('eyeT'),'<u2')
for i,k in enumerate(BODIES):
    P,N=build(k);put(f'P{i}',q16(P),'<i2');put(f'N{i}',q8(N),'i1');put(f'E{i}',q16(WP[k](pos0(f'E{k}'))),'<i2');put(f'EN{i}',arr(f'EN{k}'),'i1')
def tex(k,q=82):
    im=Image.open(io.BytesIO(base64.b64decode(H['tex'][k].split(',')[1]))).convert('RGB')
    if k in('bodyC','bodyN'):im=im.resize((512,512),Image.LANCZOS)
    if k=='eye':im=im.resize((256,256),Image.LANCZOS)
    b=io.BytesIO();im.save(b,'JPEG',quality=q);return 'data:image/jpeg;base64,'+base64.b64encode(b.getvalue()).decode()
meta=dict(bones=BN,par=M['par'],J=[np.round(Jof(k),5).tolist() for k in BODIES],ht=[M['ht'][k] for k in BODIES],idx=IDX,scale=2.2,
 ref=dict(hip=hipY,knee=kneeY,sh=shA.tolist(),el=elA.tolist(),neck=nk.tolist(),wr=JR[bi('wrist.L')].tolist()))
open(OUT,'w').write('// Footballers, generated by tools/build_people.py. Bodies derived from the CC0 MakeHuman base mesh (makehumancommunity.org).\nwindow.PEOPLE='+json.dumps(dict(meta=meta,tex={k:tex(k) for k in('headC','headN','maskA','maskB','bodyC','bodyN','eye')},bin=base64.b64encode(bytes(BIN)).decode()),separators=(',',':'))+';\n')
