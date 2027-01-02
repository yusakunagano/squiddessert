import numpy as np;from PIL import Image,ImageFilter
f=Image.open('pfull_c.jpg').convert('RGB');W,H=f.size;a=np.asarray(f,np.float32)/255
# the arm still travelling: smear along the punch, fading out towards the glove
P=np.pad(a,((0,0),(60,60),(0,0)),'edge');acc=np.zeros_like(a);n=24
for i in range(n):q=60+int((i-n/2)*4);acc+=P[:,q:q+W]/n
xx=np.linspace(0,1,W)[None,:,None];m=np.clip((.36-xx)/.30,0,1);a=a*(1-m)+acc*m
l=a@np.array([.3,.59,.11]);a=l[...,None]+(a-l[...,None])*.86
a=np.clip(a-.045,0,1)*1.10;a=a+(a-.42)*.32*(1-np.abs(2*a-1))
yy=np.linspace(0,1,H)[:,None,None]
a*=1-.80*np.clip((yy-.60)/.38,0,1)*np.clip((.66-xx)/.35,0,1)
a*=1-.35*np.clip((np.hypot((xx-.55),(yy-.47))-.35)/.4,0,1)
sh=Image.fromarray((np.clip(a,0,1)*255).astype('uint8')).filter(ImageFilter.UnsharpMask(2,70,2));sh.save('note_bg.png')
