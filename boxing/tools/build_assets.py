"""Stage 2: muscle detail, skin textures, gloves, boots, trunks -> human.js (all geometry CC0 / generated here)."""
import sys
from build_human import *
from PIL import Image,ImageFilter
from scipy.ndimage import map_coordinates,gaussian_filter,distance_transform_edt
from skimage.measure import marching_cubes
rng=np.random.default_rng(7)
gs=lambda x,s:np.exp(-(x/s)**2)
def ss(a,b,x):t=np.clip((x-a)/(b-a),0,1);return t*t*(3-2*t)
# ---------- geometry: heights in metres
HT=[1.72,1.79,1.80,1.93,1.68,1.72,1.78,1.74,1.90,1.80,1.66,1.83,1.99,1.68,1.74,1.79,1.73,1.76, 1.80,1.81,1.67,1.71,1.93,1.88,1.65,1.64,1.66,1.65,1.67,1.79,1.74,1.70]
Ftri=src[tri]
nbr=[set() for _ in range(nb)]
for a,b,c in Ftri:nbr[a]|={b,c};nbr[b]|={a,c};nbr[c]|={a,b}
from scipy.sparse import csr_matrix
r=[i for i in range(nb) for _ in nbr[i]];c=[j for i in range(nb) for j in nbr[i]];w=[1/len(nbr[i]) for i in range(nb) for _ in nbr[i]]
LAP=csr_matrix((w,(r,c)),shape=(nb,nb))
def smooth(X,n,k=.5):
    for _ in range(n):X=(1-k)*X+k*(LAP@X)
    return X
X0,Y0,Z0=V[:nb].T;AX=np.abs(X0)
headw=ss(5.9,6.4,Y0)*(AX<1.2)
handw=ss(3.4,3.9,AX)*0+(AX>4.05)
footw=Y0<-7.2
def detail(P):
    P=P[:nb].copy();n=normals(P,Ftri)
    # sharpen existing muscle forms (unsharp mask on the surface)
    hi=((P-smooth(P,14))*n).sum(1);hi=np.clip(smooth(hi[:,None],2)[:,0],-.09,.09)
    k=(1-headw)*(1-handw)*(1-footw)*(1-gs(AX-.62,.35)*gs(Y0-3.75,.3)*.6)
    d=.75*hi*k
    # rectus abdominis, linea alba, obliques, serratus
    fr=ss(.1,.5,n[:,2])*(Y0>-.2)*(Y0<4)*(AX<1.3)
    ab=fr*ss(.2,.8,Y0)*(1-ss(3.25,3.5,Y0))
    block=np.zeros(nb)
    for yc,h in((1.35,.42),(2.12,.25),(2.62,.25),(3.08,.22)):block=np.maximum(block,gs(np.abs(Y0-yc)/h,1.05)*gs(np.maximum(0,np.abs(AX-.31)-.13)/.16,1))
    d+=ab*(.075*block-.05*gs(X0,.07)-.035*gs(AX-.66,.08))
    ser=ss(.8,.95,AX)*(1-ss(1.25,1.45,AX))*ss(2.5,2.8,Y0)*(1-ss(3.7,4,Y0))*(n[:,2]>-.3)
    d+=ser*.045*np.sin((Y0-.45*AX)*2*np.pi/.36)
    return P+n*d[:,None]
def finish(P,h):
    y0=P[:nb,1].min();s=h/np.ptp(P[:nb,1]);return s,y0
G=[];JJ=[]
for f,h in zip(FIGHTERS,HT):
    P=body(**f);s,y0=finish(P,h);Q=detail(P);J=joints(P)
    G.append((Q-[0,y0,0])*s);JJ.append((J-[0,y0,0])*s)
G=np.array(G);JJ=np.array(JJ)
# ---------- texture rasteriser
def rastuv(U,t,attr,W,H):
    img=np.zeros((H,W,attr.shape[1]),np.float32);m0=np.zeros((H,W),bool)
    for a,b,c in t:
        x=U[[a,b,c],0]*W;y=(1-U[[a,b,c],1])*H
        x0,x1=int(max(0,x.min()-1)),int(min(W-1,x.max()+1));y0,y1=int(max(0,y.min()-1)),int(min(H-1,y.max()+1))
        if x0>x1 or y0>y1:continue
        X,Y=np.meshgrid(np.arange(x0,x1+1)+.5,np.arange(y0,y1+1)+.5);d=(y[1]-y[2])*(x[0]-x[2])+(x[2]-x[1])*(y[0]-y[2])
        if abs(d)<1e-9:continue
        l0=((y[1]-y[2])*(X-x[2])+(x[2]-x[1])*(Y-y[2]))/d;l1=((y[2]-y[0])*(X-x[2])+(x[0]-x[2])*(Y-y[2]))/d;l2=1-l0-l1
        m=(l0>=-.01)&(l1>=-.01)&(l2>=-.01)
        img[y0:y1+1,x0:x1+1][m]=(l0[...,None]*attr[a]+l1[...,None]*attr[b]+l2[...,None]*attr[c])[m];m0[y0:y1+1,x0:x1+1]|=m
    i=distance_transform_edt(~m0,return_distances=False,return_indices=True)
    return img[i[0],i[1]],m0
NG=rng.random((64,64,64)).astype(np.float32)
def noise(p,f,o=1):
    v=0;a=1;t=0
    for _ in range(o):
        q=np.moveaxis(p*f%64,-1,0);v=v+a*map_coordinates(NG,q.reshape(3,-1),order=1,mode='wrap').reshape(p.shape[:-1]);t+=a;a*=.5;f*=2.03
    return v/t
# groups: head uv island / body uv island ; hands and feet are covered by gloves and boots and are dropped
tu=uv[tri].mean(1);ty=Y0[src[tri]].mean(1);tx=AX[src[tri]].mean(1)
isHead=(tu[:,0]>.635)&(tu[:,1]>.14)&(tu[:,1]<.83)&(ty>5.6)
isMouth=(tu[:,0]>.75)&(tu[:,1]<.14)&(tu[:,0]<.93)&(ty>5.8)
isEar=(tu[:,0]<.16)&(tu[:,1]<.64)&(tu[:,1]>.54)&(ty>6)
print('groups',isHead.sum(),isMouth.sum(),isEar.sum(),'mouth y',ty[isMouth].min() if isMouth.any() else None)
hand=(tx>4.3);foot=ty<-6.45;pelv=(ty<.95)&(ty>-2.4)&(tx<2.3)
_e,_w=(jpos(V,B[b]['head']) for b in('lowerarm01.L','wrist.L'));_m=V[:nb]*np.where(V[:nb,:1]<0,[-1,1,1],1)
wr=((((_m-_e)@(_w-_e))/((_w-_e)@(_w-_e)))[src[tri]].mean(1)>.97)&(tx>3)&(ty<5)
keepT=~(hand|foot|pelv|wr)
H=isHead|isEar|isMouth
uv2=uv.copy()
hv=np.unique(tri[isHead]);uv2[hv,0]=(uv[hv,0]-.635)/.365;uv2[hv,1]=(uv[hv,1]-.145)/.68
ev=np.unique(tri[isEar]);uv2[ev,0]=.02+(uv[ev,0])*1.1*.55;uv2[ev,1]=.02+(uv[ev,1]-.54)*.9        # ears: lower-left free corner
mv=np.unique(tri[isMouth]);uv2[mv,0]=.99+0*uv[mv,0];uv2[mv,1]=.99
pelvT=tri[pelv&~hand&~H];bodyT=tri[keepT&~H];headT=tri[keepT&H]
for nm,t in(('head',headT),):print(nm,'uv range',uv2[np.unique(t)].min(0),uv2[np.unique(t)].max(0),'tris outside',((uv2[t]<-.01)|(uv2[t]>1.01)).any((1,2)).sum())
P0=V[src];n1=normals(G[1],Ftri)
curv=lambda g,n,k:((smooth(g,k)-g)*n).sum(1)  # + in cavities
cv1=np.stack([curv(G[1],n1,3),curv(G[1],n1,12)],1)
attr=np.concatenate([P0,G[1][src],n1[src],cv1[src]],1)
def tonormal(h,pos,strength=1.):
    """height (metres) + 3-D position map -> tangent-space normal map in uv directions"""
    du=np.gradient(pos,axis=1);dv=np.gradient(pos,axis=0)
    lu=np.maximum(np.linalg.norm(du,axis=2),2e-5);lv=np.maximum(np.linalg.norm(dv,axis=2),2e-5)
    gx=np.gradient(h,axis=1)/lu;gy=-np.gradient(h,axis=0)/lv
    n=np.stack([-gx*strength,-gy*strength,np.ones_like(h)],2);n/=np.linalg.norm(n,axis=2,keepdims=True);return n
def jpg(a,q=86):
    b=io.BytesIO();Image.fromarray((np.clip(a,0,1)*255+.5).astype('uint8')).save(b,'JPEG',quality=q,subsampling=0 if a.ndim==3 and q>88 else 2);return 'data:image/jpeg;base64,'+base64.b64encode(b.getvalue()).decode()
TEX={}
def common(M):
    p=M[...,:3];g=M[...,3:6];n=M[...,6:9];c1=np.clip(M[...,9]/.004,-1,1);c2=np.clip(M[...,10]/.018,-1,1)
    base=np.ones(p.shape,np.float32)
    mott=noise(g,60,3)-.5;big=noise(g,14,2)-.5;fine=noise(g,700)-.5
    base*=1+(mott*.16+big*.14+fine*.07)[...,None]
    base*=1+(big*.10)[...,None]*np.array([.6,-.8,-.9])
    cav=np.clip(c1*.55+c2*.6,-1,1)
    base*=1-(np.clip(cav,0,1)*.42)[...,None]*np.array([.75,1.05,1.1])
    base*=1+(np.clip(-cav,0,1)*.12)[...,None]
    pores=(noise(g,900)-.5)*.00022+(noise(g,420)-.5)*.0002
    return p,g,n,base,pores
def strokes(W,H,m,ang,n,L,seed):
    """hair strokes in uv space masked by m; ang(y,x)->direction map"""
    r=np.random.default_rng(seed);a=np.zeros((H,W),np.float32);ys,xs=np.where(m>.15);k=r.integers(0,len(ys),n)
    y=ys[k].astype(float);x=xs[k].astype(float);ok=r.random(n)<m[ys[k],xs[k]];y=y[ok];x=x[ok];th=ang[ys[k],xs[k]][ok]+r.normal(0,.22,ok.sum())
    for i in range(L*2):
        yi=np.clip(y.astype(int),0,H-1);xi=np.clip(x.astype(int),0,W-1);a[yi,xi]=np.maximum(a[yi,xi],1-.5*i/(2*L));y+=np.sin(th)*.5;x+=np.cos(th)*.5
    return np.clip(gaussian_filter(a,.55)*1.35,0,1)
# ----- head
W_,H_=1024,1024
M,_=rastuv(uv2,headT,attr,W_,H_);p,g,n,base,h=common(M)
x,y,z=p[...,0],p[...,1],p[...,2];ax=np.abs(x);front=(z>.6)
# lips
lipT=6.61+.085*gs(ax-.055,.075)+.035-.10*ss(.08,.3,ax);lipB=6.605-.13*np.sqrt(np.clip(1-(ax/.29)**2,0,1))
lip=ss(-.012,.012,lipT-y)*ss(-.012,.012,y-lipB)*(1-ss(.255,.285,ax))*front
base=base*(1-lip[...,None])+lip[...,None]*np.array([.98,.72,.72])*(.92+.25*(noise(g*[1,.15,1],900)[...,None]-.5))
h+=lip*(noise(g*[1,.12,1],700)-.5)*.0006
seam=gs(y-6.612,.012)*(ax<.27)*front;base*=1-.6*seam[...,None]
# flush: nose tip, cheeks, ears ; darker eye sockets, nostrils
nose=gs(ax,.17)*gs(y-6.95,.14)*front;chk=gs(ax-.45,.17)*gs(y-7.0,.2)*front
base*=1+(nose*.10+chk*.07)[...,None]*np.array([.7,-.8,-.7])
sock=gs(ax-.31,.2)*gs(y-7.29,.11)*front;base*=1-(sock*.2)[...,None]*np.array([.8,1,.95])
nost=gs(ax-.075,.045)*gs(y-6.83,.035)*(z>1.2)*ss(.2,.7,-n[...,1]);base*=1-.75*nost[...,None]
# wrinkles
wr=front*((gs((y-7.72-.05*np.cos(ax*5)),.012)+gs(y-7.86-.05*np.cos(ax*5),.012)+gs(y-7.99-.04*np.cos(ax*5),.012))*(1-ss(.30,.50,ax))*ss(.38,.62,noise(g,9,2)))*.00013
wr+=front*(gs(x-.055-.02*np.sin(y*9),.012)+gs(x+.055,.012))*gs(y-7.43,.07)*.0002
nl=.17+.16*np.clip((6.95-y)/.4,0,1.2);wr+=front*gs(ax-nl,.018)*ss(6.5,6.62,y)*(1-ss(6.85,6.97,y))*.00024
for a in(-.35,0,.35):wr+=front*gs((y-7.27)-(ax-.45)*a,.008)*ss(.46,.5,ax)*(1-ss(.56,.64,ax))*.0003
h-=wr;base*=1-(wr*380)[...,None]*.5
nmH=tonormal(h,g);TEX['headN']=jpg(nmH*.5+.5,84)
# hair masks (rgb: scalp, brow+lash, moustache) + beard
lineY=8.02-.10*ss(.0,.35,ax)-.005*np.sin(ax*23);side=ss(.42,.62,ax)
hl=np.where(z>.0,(1-side)*lineY+side*(7.52+.9*np.clip(z-.75,0,1)),6.75+.0*z)
hl=np.where((z>.0)&(ax>.55)&(z<.75),7.15,hl)               # sideburn
hl=np.where(z<=-.05,6.62+.35*ss(-.35,-.05,z),hl)
scalp=ss(-.02,.06,y-hl-(noise(g,160)-.5)*.05)*(y>6.5)
earm=np.zeros_like(y);
bt=np.clip((ax-.10)/.44,0,1);by=7.405+.085*np.sin(np.clip(bt,0,1)*2.2)-.02*bt;bw=.027*(1-.72*bt**1.6)+.006
brow=ss(1.5,.25,np.abs(y-by)/bw)*ss(.085,.20,ax)*(1-ss(.44,.555,ax))*front
# local uv directions of the face x/y axes, for hair orientation
def uvdir(d3):
    du=np.gradient(p,axis=1);dv=np.gradient(p,axis=0);return np.arctan2((dv*d3).sum(2)/np.maximum((dv**2).sum(2),1e-9),(du*d3).sum(2)/np.maximum((du**2).sum(2),1e-9))
sg=np.sign(x)[...,None]
browS=strokes(W_,H_,brow,uvdir(np.concatenate([sg*1.,.95-1.5*np.clip((ax[...,None]-.10)/.30,0,1),0*sg],2)),5200,5,1)*.72
lash=np.zeros_like(y)
mustM=ss(6.700,6.745,y+.10*ss(.12,.30,ax))*(1-lip)*(1-ss(6.79,6.85,y+.10*ax))*(1-ss(.20,.27,ax))*front
beardM=np.maximum(ss(.27,.33,ax),1-ss(6.44,6.50,y))*(1-ss(6.62,6.80,y-.75*np.clip(ax-.3,0,.3)))*ss(5.98,6.15,y)*(z>.35)*(1-lip)
beardM=np.maximum(beardM,ss(.27,.31,ax)*(1-ss(.36,.42,ax))*(y<6.78)*(y>6.4)*front)
down=uvdir(np.concatenate([sg*.25,-1+0*sg,0*sg],2))
mustS=np.maximum(strokes(W_,H_,mustM,down,5200,5,2)*.85,mustM*.16);beardS=np.maximum(strokes(W_,H_,beardM,down,42000,6,3),beardM*.2)
dots=np.clip((noise(g,1100)-.5)*2.2+.35,0,1)
soft=ss(-.13,.10,y-hl-(noise(g,90)-.5)*.10)*(y>6.5);scalpS=np.maximum(scalp*(.62+.38*dots),np.clip(soft*1.35-(1-dots)*.9,0,1)*.8)
scalp=ss(-.05,.12,y-hl-(noise(g,300)-.5)*.10)*(y>6.5)
TEX['headC']=jpg(base*.7,87);TEX['maskA']=jpg(np.stack([scalpS,browS,mustS],2),85);TEX['maskB']=jpg(np.stack([beardS,scalp,np.maximum(beardM*dots,mustM*(.80+.20*dots))],2),85)
# where to paint blood and bruises: uv of landmarks
def uvat(q,cond=None):
    d=((P0-np.array(q))**2).sum(1);ok=np.zeros(len(src),bool);ok[hv]=True;d[~ok]=9e9;i=d.argmin();return [float(uv2[i,0]),float(1-uv2[i,1])]
LM={k:[uvat([s*q[0],q[1],q[2]]) for s in(1,-1)] for k,q in dict(eyeU=(.31,7.36,1.4),eyeL=(.31,7.18,1.35),cheek=(.45,7.05,1.2),nostril=(.075,6.82,1.45),lip=(.12,6.7,1.5),lipc=(.25,6.6,1.35),chin=(.12,6.3,1.4),brow=(.33,7.43,1.35)).items()}
Image.fromarray((np.clip(base*.7,0,1)*255).astype('uint8')).save(OUT+'/headC.png')
# ----- body
Wb=1024;U=uv.copy();U[:,0]=(uv[:,0])/.77;U[:,1]=(uv[:,1]-.13)/.86
bv=np.unique(bodyT);uv2[bv]=U[bv]
M,_=rastuv(uv2,bodyT,attr,Wb,1024);p,g,n,base,h=common(M);x,y,z=p[...,0],p[...,1],p[...,2];ax=np.abs(x)
nip=[P0[(np.abs(uv-np.array(q)).sum(1)).argmin()] for q in((.325,1-.302),(.435,1-.302))]
for q in nip:
    d=np.linalg.norm(p-q,axis=2);a=1-ss(.10,.135,d);base=base*(1-.8*a[...,None])+.8*a[...,None]*np.array([.72,.50,.48]);h+=a*(noise(g,600)-.5)*.0008+gs(d,.035)*.0025
# chest hair shadow is per fighter (mask), veins on the arms, muscle striations
arm=ss(1.9,2.3,ax)*(y>1)
v1=np.abs(noise(g*[1,1,1],22,2)-.5);vein=gs(v1,.012)*arm*ss(2.6,3.1,ax);h+=vein*.0011;base*=1-(vein*.10)[...,None]*np.array([1.2,.5,.2])
st=(noise(g@np.array([[.25,0,0],[0,1,0],[0,0,1]]),130)-.5);h+=st*.0006*ss(3.6,4.,y)*(1-ss(5,5.4,y))*(ax<1.6)
h+=(noise(g,45,2)-.5)*.0011
kn=gs(y+3.2,.35)*(z>0);h+=kn*(noise(g*[.3,1,1],140)-.5)*.001
nmB=tonormal(h,g);TEX['bodyN']=jpg(nmB*.5+.5,82);TEX['bodyC']=jpg(base*.7,84)
Image.fromarray((np.clip(base*.7,0,1)*255).astype('uint8')).save(OUT+'/bodyC.png')
eye=Image.open(D+'/eyes/materials/brown_eye.png').convert('RGB').resize((512,512),Image.LANCZOS);TEX['eye']=jpg(np.asarray(eye)/255.,88)
# ---------- eyes
ev3=[];evt=[];ef=[]
for l in open(D+'/eyes/low-poly/low-poly.obj'):
    q=l.split()
    if not q:continue
    if q[0]=='v':ev3.append(0)
    elif q[0]=='vt':evt.append([float(a) for a in q[1:3]])
    elif q[0]=='f':ef.append([tuple(int(a)-1 for a in c.split('/')[:2]) for c in q[1:]])
fit=[];sc=[None]*3;on=False
for l in open(D+'/eyes/low-poly/low-poly.mhclo'):
    q=l.split()
    if len(q)==4 and q[0] in('x_scale','y_scale','z_scale'):sc['xyz'.index(q[0][0])]=(int(q[1]),int(q[2]),float(q[3]))
    if q and q[0]=='verts':on=True;continue
    if on and q and (q[0].isdigit()):fit.append([float(a) for a in q]+[0]*(9-len(q)) if len(q)>1 else [float(q[0]),float(q[0]),float(q[0]),1,0,0,0,0,0])
fit=np.array(fit[:len(ev3)]);EY=[]
for f,hh in zip(FIGHTERS,HT):
    P=body(**f);s,y0=finish(P,hh);k=np.array([abs(P[a,i]-P[b,i])/d for i,(a,b,d) in enumerate(sc)])
    i=fit[:,:3].astype(int);w=fit[:,3:6];q=(P[i]*w[...,None]).sum(1)+fit[:,6:9]*k;EY.append((q-[0,y0,0])*s)
ek={};es=[];eu=[];et=[]
for f in ef:
    ix=[]
    for a,b in f:
        if (a,b) not in ek:ek[a,b]=len(es);es.append(a);eu.append(evt[b])
        ix.append(ek[a,b])
    et+=[[ix[0],ix[j],ix[j+1]] for j in range(1,len(ix)-1)]
es=np.array(es);EYP=np.array(EY)[:,es];eu=np.array(eu);et=np.array(et);EYN=[normals(np.array(EY)[i],es[et])[es] for i in range(len(FIGHTERS))]
print('eyes',len(es),len(et))
# ---------- SDF modelling: gloves, boots, trunks
def smin(a,b,k):q=np.clip(.5+.5*(b-a)/k,0,1);return b*(1-q)+a*q-k*q*(1-q)
def smax(a,b,k):return -smin(-a,-b,k)
def ell(p,c,r):q=(p-np.array(c));r=np.array(r);k0=np.linalg.norm(q/r,axis=-1);k1=np.linalg.norm(q/r**2,axis=-1);return k0*(k0-1)/np.maximum(k1,1e-9)
def cap(p,a,b,ra,rb,sx=(1,1,1)):
    a=np.array(a);b=np.array(b);sx=np.array(sx);q=(p-a)*sx;d=(b-a)*sx;t=np.clip((q@d)/(d@d),0,1);return np.linalg.norm(q-t[...,None]*d,axis=-1)-(ra+(rb-ra)*t)
def mc(fn,lo,hi,st):
    ax_=[np.arange(l,u+st,st) for l,u in zip(lo,hi)];p=np.stack(np.meshgrid(*ax_,indexing='ij'),-1);v,f,_,_=marching_cubes(fn(p),0,spacing=(st,)*3);v=v+lo;e=1e-4
    n=np.stack([fn(v+np.eye(3)[i]*e)-fn(v-np.eye(3)[i]*e) for i in range(3)],1);n/=np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-9);
    fn_=np.cross(v[f[:,1]]-v[f[:,0]],v[f[:,2]]-v[f[:,0]]);
    if (fn_*n[f[:,0]]).sum()<0:f=f[:,::-1]
    return v,n,f
def glove(p):
    # padded fist: long oval, flattened back, fingers rolled under, thumb sewn along the side, long cuff, hand wrap showing below it
    x,y,z=p[...,0],p[...,1],p[...,2]
    d=smin(cap(p,(0,.002,.028),(0,.005,.108),.043,.056,(.97,1,1)),ell(p,(-.002,-.002,.128),(.062,.057,.058)),.03)
    d=smax(d,y-.052,.03)
    d=smin(d,ell(p,(-.003,-.038,.108),(.050,.026,.048)),.010)
    d=smin(d,ell(p,(-.002,-.030,.045),(.038,.026,.040)),.018)
    th=smin(cap(p,(.034,-.010,.020),(.055,-.014,.074),.020,.0195),cap(p,(.055,-.014,.074),(.050,-.021,.112),.0195,.0155),.012);d=smin(d,th,.0075)
    cf=cap(p,(0,0,-.115),(0,0,.015),.052,.0405,(1,1.08,1));cf=smax(cf,-(z+.112),.007);d=smin(d,cf,.020)
    d=d-.0022*ss(-.082,-.079,z)*(1-ss(-.034,-.031,z))         # wrist strap
    d=d-.0016*gs(z+.109,.004)                                   # rolled edge
    wr=cap(p,(0,0,-.15),(0,0,-.09),.0535,.044,(1,1.06,1));wr=smax(wr,-(z+.148),.004)
    return np.minimum(d,wr)
gv,gn,gf=mc(glove,np.array([-.085,-.09,-.165]),np.array([.1,.085,.205]),.005)
def hand(p): # referee's hand in a thin glove: z along the fingers, y = back of the hand, x = thumb side
    d=smin(ell(p,(0,0,.050),(.041,.017,.050)),cap(p,(0,0,-.03),(0,0,.02),.027,.027,(.9,1.15,1)),.02)
    for x,l,c in((.030,.066,.02),(.0105,.076,.025),(-.009,.070,.03),(-.028,.054,.034)):
        a=(x*.95,0,.082);b=(x*1.02,-c*.35,.082+l*.52);e=(x*1.04,-c*1.25,.082+l*.98);f=smin(cap(p,a,b,.0098,.0090),cap(p,b,e,.0090,.0076),.004);d=smin(d,f,.006)
    th=smin(cap(p,(.026,-.004,.022),(.052,-.010,.058),.0135,.011),cap(p,(.052,-.010,.058),(.057,-.014,.088),.011,.0088),.005)
    return smin(d,th,.010)
hv,hn,hf=mc(hand,np.array([-.06,-.065,-.065]),np.array([.08,.045,.18]),.0052)
def boot(p):
    d=smin(ell(p,(0,-.045,.115),(.044,.034,.085)),ell(p,(0,-.035,-.018),(.036,.050,.050)),.05);d=smin(d,cap(p,(0,-.03,.0),(0,-.02,.09),.040,.036),.03)
    sh=cap(p,(0,-.02,-.012),(0,.15,-.02),.042,.063,(1.05,1,1));sh=smax(sh,p[...,1]-.145,.004);d=smin(d,sh,.03)
    sole=np.maximum(np.abs(p[...,1]+.078)-.009,np.minimum(ell(p*[1,0,1],(0,0,.115),(.050,1,.093)),ell(p*[1,0,1],(0,0,-.005),(.041,1,.066))));d=np.minimum(smax(d,-(p[...,1]+.078),.004),sole)
    return d-.001
bov,bon,bof=mc(boot,np.array([-.075,-.1,-.1]),np.array([.075,.165,.225]),.0062)
top=(bov[bof].mean(1)[:,1]>.143);bof=bof[~top]
# trunks, fitted to fighter 1 then scaled per fighter
R_=G[1];J=JJ[1];kp=KEEP;hipy=J[kp.index('upperleg01.L'),1];kny=J[kp.index('lowerleg01.L'),1];hx=J[kp.index('upperleg01.L'),0];kx=J[kp.index('lowerleg01.L'),0]
wy=hipy+.155;hem=kny+.075;cro=hipy-.07
def ext(i):
    Q=G[i];jy=JJ[i][kp.index('upperleg01.L'),1];ys=Q[(np.abs(Q[:,1]-jy)<.05)&(np.abs(Q[:,0])<.3)];yw=Q[(np.abs(Q[:,1]-jy-.13)<.02)&(np.abs(Q[:,0])<.25)];return np.abs(ys[:,0]).max(),ys[:,2].min(),ys[:,2].max(),np.abs(yw[:,0]).max(),yw[:,2].min(),yw[:,2].max()
E=ext(1);print('hip ext',E,'waist',wy,'hem',hem)
def trunks(p):
    x,y,z=p[...,0],p[...,1],p[...,2];t=np.clip((wy-y)/(wy-hem),0,1);tw=np.clip((wy-y)/(wy-hipy),0,1)
    hw=E[3]+.008+(E[0]-E[3]+.018)*ss(0,.8,tw);zc0=(E[4]+E[5])/2;zc1=(E[1]+E[2])/2;zc=zc0+(zc1-zc0)*tw;hd=(E[5]-E[4])/2+.008+((E[2]-E[1])/2-(E[5]-E[4])/2+.010)*ss(0,.8,tw)
    ax=np.abs(x);pel=((ax/hw)**2.3+(np.abs(z-zc)/hd)**2.3)**(1/2.3)*np.minimum(hw,hd)-np.minimum(hw,hd);pel=smax(pel,cro+.02-y,.03)
    tl=np.clip((hipy-y)/(hipy-hem),0,1);lx=hx+.012+(kx-hx)*.9*tl;lr=.102+.032*tl;ld=.116+.034*tl;lz=zc1+.01*tl+(.0)*tl
    ang=np.arctan2(z-lz,ax-lx);fold=(.0065*np.sin(ang*7+np.sin(y*21)*1.1)+.004*np.sin(ang*13+y*17+1))*ss(.05,.9,tl)+.003*np.sin(y*70+ang*2)*gs(tl-.1,.25)
    leg=np.sqrt(((ax-lx)/lr)**2+((z-lz)/ld)**2)*lr-lr-fold;leg=smax(leg,y-hipy-.02,.04)
    d=smin(pel,leg,.075);d=d-.0018*np.sin(np.arctan2(z-zc,x)*46)*gs((wy-y-.055),.022)          # gathers under the waistband
    d=d-.003*(1-ss(.04,.046,wy-y))
    return np.maximum(np.maximum(d,y-wy),hem-y)
tv,tn,tf=mc(trunks,np.array([-.27,hem-.012,-.22]),np.array([.27,wy+.012,.22]),.011)
c_=tv[tf].mean(1);cn=np.abs(np.cross(tv[tf[:,1]]-tv[tf[:,0]],tv[tf[:,2]]-tv[tf[:,0]]));cn=cn[:,1]/np.linalg.norm(cn,axis=1).clip(1e-12)
tf=tf[~((cn>.8)&((c_[:,1]<hem+.006)|(c_[:,1]>wy-.006)))];used=np.unique(tf);re_=np.full(len(tv),-1);re_[used]=np.arange(len(used));tf=re_[tf];tv=tv[used];tn=tn[used]
nn=normals(tv,tf);tn=nn
tw=np.zeros((len(tv),len(KEEP)));leg=ss(hipy+.09,hipy-.19,tv[:,1]);lr=ss(-.035,.035,tv[:,0]);up=ss(hipy+.03,wy,tv[:,1])*.45
i=kp.index;tw[:,i('upperleg01.L')]=leg*lr;tw[:,i('upperleg01.R')]=leg*(1-lr);tw[:,i('spine03')]=(1-leg)*up;tw[:,i('root')]=(1-leg)*(1-up)
FITT=[]
for k in range(len(FIGHTERS)):
    e=ext(k);jy=JJ[k][i('upperleg01.L'),1];FITT.append([max(e[0]/E[0],e[3]/E[3]),(jy-JJ[k][i('lowerleg01.L'),1])/(hipy-kny),max((e[2]-e[1])/(E[2]-E[1]),(e[5]-e[4])/(E[5]-E[4])),float(jy),float(hipy),float((e[1]+e[2])/2),float((E[1]+E[2])/2)])
print('glove',len(gv),len(gf),'boot',len(bov),len(bof),'trunks',len(tv),len(tf))
# ---------- pack
used=np.unique(np.concatenate([bodyT,headT,pelvT]));rm=np.full(len(src),-1);rm[used]=np.arange(len(used));bodyT=rm[bodyT];headT=rm[headT];pelvT=rm[pelvT]
BIN=bytearray();IDX={};BIN2=bytearray();IDX2={};SPLIT=18 # bodies from here on go to human2.js, loaded after the page is up
def put(name,a,dt,two=False):
    B,I=(BIN2,IDX2) if two else (BIN,IDX)
    while len(B)%4:B.append(0)
    a=np.asarray(a).astype(dt);I[name]=[len(B),int(a.size),dt];B.extend(a.tobytes())
def q16(a):return np.round(a/2.2*32767)
def top4(W):
    o=np.argsort(-W,1)[:,:4];v=np.take_along_axis(W,o,1);v/=v.sum(1,keepdims=True);q=np.round(v*255);q[:,0]+=255-q.sum(1);return o,q
su=src[used];o,q=top4(W[:nb][su]);put('skinI',o,'uint8');put('skinW',q,'uint8');put('uv',np.clip(uv2[used],0,1)*65535,'uint16');put('body',bodyT,'uint16');put('head',headT,'uint16');put('pelv',pelvT,'uint16');put('ref',np.clip(P0[used]/9*32767,-32767,32767),'int16')
for k in range(len(FIGHTERS)):put(f'P{k}',q16(G[k][su]),'int16',k>=SPLIT);put(f'N{k}',normals(G[k],Ftri)[su]*127,'int8',k>=SPLIT);put(f'E{k}',q16(EYP[k]),'int16',k>=SPLIT);put(f'EN{k}',EYN[k]*127,'int8',k>=SPLIT)
put('eyeUV',np.clip(eu,0,1)*65535,'uint16');put('eyeT',et,'uint16')
for nme,v,nr,f in(('glove',gv,gn,gf),('hand',hv,hn,hf),('boot',bov,bon,bof),('trunk',tv,tn,tf)):put(nme+'P',q16(v),'int16');put(nme+'N',nr*127,'int8');put(nme+'T',f,'uint16')
o,q=top4(tw);put('trunkI',o,'uint8');put('trunkW',q,'uint8')
inv=np.full(nb,-1)
for a in 'lr':
    ii,dd=tgt('expression/units/caucasian/eye-'+dict(l='left',r='right')[a]+'-closure');mp=np.zeros((nb,3));mp[ii[ii<nb]]=dd[ii<nb];mm=mp[su];j=np.where(np.abs(mm).sum(1)>1e-3)[0];put('cl'+a+'I',j,'uint16');put('cl'+a+'D',np.clip(mm[j]/.6,-1,1)*32767,'int16')
# facial expressions: blends of the CC0 expression units, position and normal deltas
def both_(n):return [(n%q,1) for q in('left','right')]
EXPR=dict(glare=[(a,.9) for a,_ in both_('eyebrows-%s-down')],slit=both_('eye-%s-slit'),
 grit=[('mouth-retraction',.2),('mouth-upward-retraction',.22),('mouth-depression-retraction',.75),('neck-platysma',.6)]+[(a,.7) for a,_ in both_('nose-%s-elevation')],
 pain=[(a,.8) for a,_ in both_('eyebrows-%s-inner-up')]+[(a,.55) for a,_ in both_('eyebrows-%s-down')]+[('mouth-depression-retraction',.7),('nose-compression',.2)]+[(a,.6) for a,_ in both_('nose-%s-elevation')],
 open=[('mouth-open',1)],wide=both_('eye-%s-opened-up'))
_e=np.unique(np.sort(np.concatenate([Ftri[:,[0,1]],Ftri[:,[1,2]],Ftri[:,[2,0]]]),1),axis=0);_e=_e[(_e<nb).all(1)]
_dg=np.maximum(np.bincount(_e.ravel(),minlength=nb),1)[:,None]
def relax(D,k):                                    # spread a delta field over the skin so no vertex is left behind
    for _ in range(k):
        q=np.zeros_like(D);np.add.at(q,_e[:,0],D[_e[:,1]]);np.add.at(q,_e[:,1],D[_e[:,0]]);D=.45*D+.55*q/_dg
    return D
B0=np.zeros((nb,3));_ok=src<nb;B0[src[_ok]]=P0[_ok];N0_=normals(B0,Ftri)
for nme,us in EXPR.items():
    mp=np.zeros((nb,3))
    for u,w in us:
        ii,dd=tgt('expression/units/caucasian/'+u);g=ii<nb;mp[ii[g]]+=dd[g]*w
    if nme=='glare':mp=relax(mp,5)*1.5
    # the head/neck seam and everything under it stays put, so that head and body never part
    sm=np.intersect1d(su[bodyT],su[headT]);ds=np.sqrt(((B0[:,None]-B0[sm][None])**2).sum(2)).min(1);hw=np.zeros(nb);hw[su[headT]]=1;mp*=(hw*np.clip(ds/.45,0,1))[:,None]
    mm=mp[su];dn=(normals(B0+mp,Ftri)-N0_)[su];j=np.where((np.abs(mm).sum(1)>2e-3)|(np.abs(dn).sum(1)>.03))[0];mx=float(np.abs(mm).max());EXPR[nme]=mx
    put('x_'+nme+'I',j,'uint16');put('x_'+nme+'D',np.clip(mm[j]/mx,-1,1)*32767,'int16');put('x_'+nme+'N',np.clip(dn[j]/2,-1,1)*127,'int8');print('expr',nme,len(j),round(mx,3))
SC=[float(h/np.ptp(body(**f)[:nb,1])) for f,h in zip(FIGHTERS,HT)]
meta=dict(ex=EXPR,sc=SC,bones=KEEP,par=par,J=np.round(JJ,5).tolist(),idx=IDX,lm=LM,fit=np.round(FITT,5).tolist(),trunk=[wy,hem,hipy],ht=HT)
def cl(o):return float(o) if isinstance(o,(np.floating,)) else int(o)
js='// Generated by tools/build_human.py + build_assets.py. Body derived from the CC0 MakeHuman base mesh (makehumancommunity.org).\nwindow.HUMAN='+json.dumps(dict(meta=meta,tex=TEX,bin=base64.b64encode(bytes(BIN)).decode()),default=cl,separators=(',',':'))+';\n'
open(OUT+'/human.js','w').write(js);open(OUT+'/human2.js','w').write('// More bodies for human.js, generated by the same tools.\nwindow.HUMAN2='+json.dumps(dict(idx=IDX2,bin=base64.b64encode(bytes(BIN2)).decode()),separators=(',',':'))+';');print('human2',len(BIN2)//1024,'KB');print('human.js',len(js)//1024,'KB bin',len(BIN)//1024,{k:len(v)//1024 for k,v in TEX.items()})
