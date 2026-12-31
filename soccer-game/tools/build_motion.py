"""Bakes motion.js from the CMU Graphics Lab Motion Capture Database (free for any use; mocap.cs.cmu.edu).
usage: python3 build_motion.py <cmu-mocap checkout>/data <out.js>
Every clip becomes 30 fps world-space bone rotations (relative to the rest pose of the MakeHuman rig,
facing +Z) plus the height of the hips. Loops start on the left foot strike so that they can be blended."""
import sys,json,base64,glob,os
import numpy as np
from scipy.spatial.transform import Rotation as R, Slerp
D=sys.argv[1];OUT=sys.argv[2]
HERE=os.path.dirname(os.path.abspath(__file__))
SRC=['Hips','LowerBack','Spine','Spine1','Neck1','Head']+[s+b for s in('Left','Right') for b in('Shoulder','Arm','ForeArm','Hand','UpLeg','Leg','Foot')]
def bvh(n):
    f=glob.glob(f'{D}/**/{n}.bvh',recursive=True)[0];L=open(f).read().split('\n');nm=[];off=[];par=[];ch=[];st=[];i=0
    while not L[i].startswith('MOTION'):
        t=L[i].split()
        if t and t[0] in('ROOT','JOINT'):nm.append(t[1]);par.append(st[-1] if st else -1);cur=len(nm)-1;ch.append([]);off.append(None)
        elif t and t[0]=='End':cur=-9
        elif t and t[0]=='{':st.append(cur)
        elif t and t[0]=='}':st.pop();
        elif t and t[0]=='OFFSET' and st[-1]>=0:off[st[-1]]=[float(x) for x in t[1:]]
        elif t and t[0]=='CHANNELS':ch[st[-1]]=t[2:]
        i+=1
    M=np.array([[float(x) for x in l.split()] for l in L[i+3:] if l.strip()]);W={};P={};c=0
    for j,n_ in enumerate(nm):
        k=len(ch[j]);d=M[:,c:c+k];c+=k;rc=[q for q in range(k) if 'rot' in ch[j][q]]
        r=R.from_euler(''.join(ch[j][q][0] for q in rc),d[:,rc],degrees=True);p=par[j]
        W[n_]=r if p<0 else W[nm[p]]*r
        P[n_]=d[:,:3] if p<0 else P[nm[p]]+W[nm[p]].apply(np.array(off[j]))
    return W,P,dict(zip(nm,off))
# target rest directions (average rig)
JT=json.load(open(HERE+'/rest.json'))
def unit(v):v=np.array(v,float);return v/np.linalg.norm(v)
def arc(a,b):
    a,b=unit(a),unit(b);c=np.cross(a,b);return R.from_quat(np.append(c,1+a@b)/np.linalg.norm(np.append(c,1+a@b)))
CH={}
for s in('Left','Right'):CH[s+'Arm']=s+'ForeArm';CH[s+'ForeArm']=s+'Hand';CH[s+'UpLeg']=s+'Leg';CH[s+'Leg']=s+'Foot'
def clip(n,a=0,b=None,mirror=False):
    W,P,O=bvh(n);Q={}
    for s in SRC:
        w=W[s]
        if s in CH:q=w*arc(JT[s],O[CH[s]])
        elif s.endswith('Hand'):q=w*arc(JT[s],O[s[:-4]+'HandIndex1'])
        elif s.endswith('Shoulder'):q=w*w[0].inv()
        else:q=w*w[0].inv()
        Q[s]=q
    k=slice(1,None);leg=np.linalg.norm(P['LeftUpLeg'][5]-P['LeftLeg'][5])+np.linalg.norm(P['LeftLeg'][5]-P['LeftFoot'][5])
    u=(JT['leg'])/leg
    return {s:Q[s][k] for s in SRC},{s:P[s][k]*u for s in('Hips','LeftFoot','RightFoot','LeftToeBase','RightToeBase','Head','LeftHand')}
def head_yaw(Q,P,travel):
    """heading of the clip: direction of travel for loops, of the hips otherwise"""
    if travel:d=P['Hips'][-1]-P['Hips'][0]
    else:d=Q['Hips'].apply([0,0,1]).mean(0)
    return np.arctan2(d[0],d[2])
def resample(q,fr):
    n=len(q);return Slerp(np.arange(n),q)(np.clip(fr,0,n-1))
def pack(Q,H,fr,loopblend=0,yaw=0):
    ry=R.from_euler('y',-yaw);A=[]
    for s in SRC:
        q=(ry*resample(Q[s],fr)).as_quat()
        if loopblend: # crossfade the last frames into the ones before the start
            n=len(fr);step=fr[1]-fr[0];pre=(ry*resample(Q[s],fr[0]-step*np.arange(loopblend,0,-1))).as_quat()
            for i in range(loopblend):
                w=(i+1)/(loopblend+1);a=q[n-loopblend+i];b=pre[i];b=b if a@b>0 else -b;c=a*(1-w)+b*w;q[n-loopblend+i]=c/np.linalg.norm(c)
        for i in range(1,len(q)):
            if q[i]@q[i-1]<0:q[i]=-q[i]
        A.append(q)
    return np.stack(A,1),np.interp(fr,np.arange(len(H)),H)
CL={};BIN=bytearray()
def put(name,A,H,**kw):
    n=len(A);o=len(BIN);BIN.extend((np.round(A*32767)).astype('<i2').tobytes());BIN.extend(np.round(H*8000).astype('<i2').tobytes())
    CL[name]=dict(n=n,o=o,**kw);print(name,n,kw)
def loop(name,src,lo,hi,start=2,frames=None):
    Q,P=clip(src);N=len(P['Hips']);v=np.concatenate([Q[s].as_quat()*np.sign(Q[s].as_quat()[:,3:]) for s in SRC],1);best=None
    z=P['LeftFoot'][:,1]
    m=lambda i,j:np.abs(v[i]-v[j]).sum()+np.abs(v[i+3]-v[j+3]).sum()
    for a in range(max(start,14),N-lo-4):
        for L in range(lo,min(hi,N-a-4)):
            e=m(a,a+L)
            if best is None or e<best[0]:best=(e,a,L)
    e,a,L=best
    d=P['Hips'][a+L]-P['Hips'][a];sp=np.hypot(d[0],d[2])/(L/120);yaw=np.arctan2(d[0],d[2])
    # phase zero: left foot furthest ahead of the hips
    f=np.array([np.sin(yaw),0,np.cos(yaw)]);ah=((P['LeftFoot']-P['Hips'])@f)
    s0=a+int(np.argmax(ah[a:a+L]));
    if s0+L+2>=N:s0-=L
    if s0<8:s0=a
    n=frames or int(round(L/4));fr=s0+np.arange(n)*L/n
    A,H=pack(Q,P['Hips'][:,1]-FL(P),fr,3,yaw);put(name,A,H,T=round(L/120,4),v=round(float(sp),3),loop=1)
def FL(P):return np.minimum(P['LeftToeBase'][:,1].min(),P['RightToeBase'][:,1].min())
def shot(name,src,a,b,hit=None,yaw=None,travel=False,**kw):
    Q,P=clip(src);fr=np.arange(a,b,4.)
    y=yaw if yaw is not None else head_yaw({'Hips':Q['Hips'][a:b]},{'Hips':P['Hips'][a:b]},travel)
    A,H=pack(Q,P['Hips'][:,1]-FL(P),fr,0,y);
    if hit is not None:kw['hit']=round((hit-a)/120,3)
    put(name,A,H,T=round((b-a)/120,3),**kw)
if __name__=='__main__' and OUT!='-':
    exec(open(HERE+'/clips.py').read())
    open(OUT,'w').write('// Motion from the CMU Graphics Lab Motion Capture Database (mocap.cs.cmu.edu), baked by tools/build_motion.py\nwindow.MOTION='+json.dumps(dict(src=SRC,clips=CL,bin=base64.b64encode(bytes(BIN)).decode()),separators=(',',':'))+';\n')
    print(len(BIN))
