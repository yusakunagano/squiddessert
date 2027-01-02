# lay the render over an arena of lamps, haze and out-of-focus crowd
import sys,numpy as np;from PIL import Image,ImageFilter,ImageDraw
src,out,cx,q=sys.argv[1],sys.argv[2],float(sys.argv[3]),int(sys.argv[4]);f=Image.open(src).convert('RGBA');W,H=f.size;S=max(W,H)/1600;r=np.random.default_rng(3)
yy,xx=np.mgrid[0:H,0:W].astype(np.float32);u=xx/W;v=yy/H;ar=W/H
bg=np.zeros((H,W,3),np.float32)
def lamp(x,y,rad,col,g):
    d=np.hypot((u-x)*ar,(v-y))*1.0;return (np.clip(1-(d/rad)**6,0,1)*1.2+g*np.exp(-d/(rad*2.6))*.30)[...,None]*np.array(col)*.8
n=5 if ar<1 else 9
for row,(y,c,rd) in enumerate([(.055,(1,.93,.80),.020),(.125,(.75,.86,1),.013)]):
    for i in range(n):
        x=(i+.5+.25*row)/n;bg+=lamp(x,y+.018*np.sin(i*2.1),rd,c,1.0)
        # beams
        dx=(u-x)*ar;dy=v-y;ang=(i-(n-1)/2)*(.10 if ar<1 else .05);d=np.abs(dx-ang*dy)/(.018+.16*np.maximum(dy,0));bg+=(np.exp(-d**2*1.6)*np.exp(-np.maximum(dy,0)*2.6)*(dy>0)*(.085 if row==0 else .05))[...,None]*np.array(c)
# crowd: bokeh discs low on contrast
cr=Image.new('RGB',(W,H));dw=ImageDraw.Draw(cr)
for i in range(1500):
    x=r.random()*W;y=H*(.30+.42*r.random()**.8);s=S*(7+9*r.random());k=.35+.65*r.random();c=[(70,58,52),(40,48,72),(92,30,30),(60,60,64),(110,96,80)][r.integers(5)];dw.ellipse([x-s,y-s*1.15,x+s,y+s*1.15],fill=tuple(int(t*k) for t in c))
for i in range(26):
    x=r.random()*W;y=H*(.28+.4*r.random());s=S*(5+7*r.random());dw.ellipse([x-s,y-s,x+s,y+s],fill=(235,238,255))
cr=cr.filter(ImageFilter.GaussianBlur(7*S));cr=(np.asarray(cr,np.float32)/255)**2.0;m=np.clip((v-.24)/.12,0,1)*np.clip((.80-v)/.2,0,1);bg+=cr*m[...,None]*.85
# coloured haze behind him
hz=np.exp(-(((u-cx)*ar/.42)**2+((v-.36)/.40)**2));bg+=hz[...,None]*np.array([.05,.06,.09])
bg+=np.exp(-(((u-cx-.45/ar*.6)*ar/.35)**2+((v-.45)/.45)**2))[...,None]*np.array([.12,.04,.012])+np.exp(-(((u-cx+.45/ar*.6)*ar/.35)**2+((v-.45)/.45)**2))[...,None]*np.array([.012,.045,.13])
A=np.asarray(f,np.float32)/255;al=A[...,3:];fg=(A[...,:3])**2.2
im=bg*(1-al)+fg*al
# bloom, haze in front, vignette, floor of the picture falls to black for the text
g=Image.fromarray((np.clip(im,0,1)**(1/2.2)*255).astype('uint8'));b=np.asarray(g.filter(ImageFilter.GaussianBlur(26*S)),np.float32)/255;b2=np.asarray(g.filter(ImageFilter.GaussianBlur(80*S)),np.float32)/255
im=im+.16*np.clip(b**2.2-.10,0,1)+.18*b2**2.2
lo,hi=(.52,.86) if ar<1 else (.70,1.10);t=np.clip((v-lo)/(hi-lo),0,1);im*=(1-.93*t*t*(3-2*t))[...,None]
if ar>1:t=np.clip((.46-u)/.40,0,1);im*=(1-.60*t)[...,None]
im*=(1-.45*np.clip(np.hypot((u-.5)*1.1,v-.45)-.35,0,1)**1.3)[...,None]
o=np.clip(im,0,1)**(1/2.2);o=o+(o-.5)*.10*(1-np.abs(2*o-1));o+=r.normal(0,.010,(H,W,1));Image.fromarray((np.clip(o,0,1)*255).astype('uint8')).save(out,quality=q,optimize=True,progressive=True)
