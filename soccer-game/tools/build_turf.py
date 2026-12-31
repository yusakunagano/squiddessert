"""Builds turf.js: a square of pitch, 1.28 m wide and tileable, seen from above. About 150,000 blades of grass are laid out one by one
(length, lean, curl, width, colour) and drawn with a depth buffer. Two pictures come out: the colour with the shade between the blades,
and height + slope for the light. Everything is generated here, no photograph is used.
usage: python3 build_turf.py <out.js> [preview.png]      needs numpy scipy pillow"""
import sys,io,base64,numpy as np,scipy.ndimage as nd
from PIL import Image
OUT=sys.argv[1];rs=np.random.default_rng(7);L=1.28;N=2048;px=N/L
lin=lambda c:np.where(np.array(c)/255<=.04045,np.array(c)/255/12.92,((np.array(c)/255+.055)/1.055)**2.4)
srgb=lambda v:np.where(v<=.0031308,v*12.92,1.055*np.maximum(v,1e-9)**(1/2.4)-.055)
def noise(k,s):  # tileable soft noise 0..1
    a=nd.gaussian_filter(rs.random((k,k)),s,mode='wrap');a=(a-a.min())/np.ptp(a);return a
clump=noise(64,1.6);tone=noise(32,1.2);at=lambda a,x,y:a[(y/L*a.shape[0]).astype(int)%a.shape[0],(x/L*a.shape[1]).astype(int)%a.shape[1]]
PAL=lin([[62,104,30],[84,126,40],[104,142,52],[46,84,26],[128,152,70]]);STRAW=lin([[168,156,98],[142,124,74]])
Z=np.zeros(N*N,'f4');C=np.zeros((N*N,3),'f4');C[:]=lin([58,52,30])*.55;NX=np.zeros(N*N,'f4');NY=np.zeros(N*N,'f4')
A=22;W=5;t=np.linspace(0,1,A)[None,:,None];c=np.linspace(-1,1,W)[None,None,:]
def lay(n,h0,lean0,dead):
    global Z
    x=rs.random(n)*L;y=rs.random(n)*L;k=at(clump,x,y);keep=rs.random(n)<.55+.6*k;x=x[keep];y=y[keep];n=len(x);k=at(clump,x,y);q=at(tone,x,y)
    h=np.clip(rs.normal(h0,.0035,n)*(.86+.25*k),.006,.032);m=np.minimum(rs.rayleigh(lean0,n),.030);th=rs.random(n)*2*np.pi;tw=rs.normal(0,.5,n);w=rs.uniform(.0009,.0017,n)
    i=np.clip((q*3+rs.normal(1,1.0,n)).astype(int),0,4);col=PAL[i]*rs.uniform(.78,1.22,n)[:,None]
    s=rs.random(n)<dead;col[s]=STRAW[rs.integers(0,2,s.sum())]*rs.uniform(.6,1.1,s.sum())[:,None]
    e=lambda v:v[:,None,None]
    dx=np.cos(th);dy=np.sin(th);r=e(m)*t**1.7;a=e(tw)*t*t;ux=e(dx)*np.cos(a)-e(dy)*np.sin(a);uy=e(dy)*np.cos(a)+e(dx)*np.sin(a)
    wd=e(w)*(1-.88*t**2.6);X=e(x)+ux*r-uy*c*wd;Y=e(y)+uy*r+ux*c*wd;zz=e(h)*(t-.42*e(m/.030)*t*t)-abs(c)*.0006
    lum=(.55+.62*t)*(1-.16*c*c+.10*(abs(c)<.2));nx=-ux*(.25+.6*e(m/.03))-uy*c*.55;ny=-uy*(.25+.6*e(m/.03))+ux*c*.55
    ix=((Y*px).astype(int)%N)*N+((X*px).astype(int)%N);z=np.broadcast_to(zz,ix.shape).ravel();ix=ix.ravel();o=np.argsort(z,kind='stable');top=np.full(N*N,-1,'i4');top[ix[o]]=o
    p=np.nonzero(top>=0)[0];g=top[p];b=z[g]>Z[p];p=p[b];g=g[b];Z[p]=z[g];C[p]=(col[g//(A*W)]*np.broadcast_to(lum,X.shape).ravel()[g][:,None]);NX[p]=np.broadcast_to(nx,X.shape).ravel()[g];NY[p]=np.broadcast_to(ny,X.shape).ravel()[g]
for _ in range(3):lay(12000,.007,.012,.65)      # thatch, close to the soil
for _ in range(11):lay(13000,.0235,.0085,.025)
Z=Z.reshape(N,N);C=C.reshape(N,N,3);NX=NX.reshape(N,N);NY=NY.reshape(N,N)
# light that does not reach down between the blades
def shade(s,k):return np.exp(-np.maximum(nd.gaussian_filter(Z,s,mode='wrap')-Z,0)/k)
C*=(.10+.90*shade(4,.0066)*shade(14,.0105))[...,None]
half=lambda a:(a[0::2,0::2]+a[1::2,0::2]+a[0::2,1::2]+a[1::2,1::2])/4
C=half(C);Zh=half(Z);NX=half(NX);NY=half(NY);C*=.95/np.quantile(C,.998);mean=C.mean((0,1));print('mean',mean,'height',Zh.mean(),Zh.max(),'contrast',(C.mean(2).std()/C.mean()))
im=Image.fromarray((np.clip(srgb(np.clip(C,0,1)),0,1)*255+.5).astype('uint8'));hn=np.stack([Zh/.030,NX*.5+.5,NY*.5+.5],2);im2=Image.fromarray((np.clip(hn,0,1)*255+.5).astype('uint8'))
def jpg(i,q,sub):
    b=io.BytesIO();i.save(b,'JPEG',quality=q,subsampling=sub,optimize=True);print(len(b.getvalue()));return 'data:image/jpeg;base64,'+base64.b64encode(b.getvalue()).decode()
open(OUT,'w').write('// A square of pitch, generated blade by blade by tools/build_turf.py.\nwindow.TURF={mean:%s,size:%g,c:"%s",h:"%s"};\n'%([round(float(x),5) for x in mean],L,jpg(im,80,2),jpg(im2,76,2)))
if len(sys.argv)>2:
    p=Image.new('RGB',(1536,768));p.paste(im.crop((0,0,768,768)),(0,0));p.paste(im2.crop((0,0,768,768)),(768,0));p.save(sys.argv[2])
