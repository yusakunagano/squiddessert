import sys  # run with the bpy wheel; OSL needs its bundled oslquery folder on sys.path
import bpy,json,sys,math,re,base64,io,numpy as np
from mathutils import Vector
from PIL import Image
a=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else sys.argv[1:]
SRC,OUT,W,H,SPP=a[0],a[1],int(a[2]),int(a[3]),int(a[4]);VIEW=a[5] if len(a)>5 else 'p'
D=json.load(open(SRC+'.json'));bpy.ops.wm.read_factory_settings(use_empty=True);S=bpy.context.scene
tex=json.loads(re.search(r'window\.HUMAN=(.*);',open('out/human.js').read(),re.S).group(1))['tex']
for k in('maskA','maskB','bodyC','bodyN','headN','eye'):open(f'tx_{k}.jpg','wb').write(base64.b64decode(tex[k].split(',')[1]))
_o,_y=np.array(D['opp'][0]),D['opp'][1];_o[1]=0;_c,_s=math.cos(-_y),math.sin(-_y)
def _n(p):p=np.asarray(p,float).reshape(-1,3)-_o;return np.stack([p[:,0]*_c+p[:,2]*_s,p[:,1],-p[:,0]*_s+p[:,2]*_c],1)
for _k in list(D):
    if isinstance(D[_k],dict) and 'p' in D[_k]:D[_k]['p']=_n(D[_k]['p']).ravel()
_sh=np.array(json.load(open('art_%s.json'%VIEW)).get('push',[0,0,0]))
for _k in('mbody','mglove0','mglove1'):D[_k]["p"]=(np.array(D[_k]["p"]).reshape(-1,3)+_sh).ravel()
# the face gives way round the glove
_g=np.array(D['mglove0']['p']).reshape(-1,3) if True else 0
_q=np.array(D['head']['p']).reshape(-1,3);_c0=_g[_g[:,2]<_g[:,2].min()+.085].mean(0);_d=_q-_c0;_r=np.linalg.norm(_d*np.array([1,1.05,1]),axis=1);_R=.070;_w=np.clip(1-(_r-_R)/.05,0,1)**2
_in=_r<_R;_q[_in]+= (_d[_in]/_r[_in][:,None])*((_R-_r[_in])*.55)[:,None];_ot=~_in&(_w>0);_q[_ot]+=(_d[_ot]/_r[_ot][:,None])*(_w[_ot]*.006)[:,None];D['head']['p']=_q.ravel();print('dent',int(_in.sum()),_c0.round(3),flush=True)
D['headP']=_n(D['headP'])[0];D['gp']=[_n(g)[0] for g in D['gp']]
C=lambda p:np.stack([p[:,0],-p[:,2],p[:,1]],1)
def arr(n,k,m):
    q=np.array(D[n][k],np.float64).reshape(-1,m);return q/65535 if k=='uv' and q.max()>4 and n in('body','head','eye','mbody') else q
def mesh(name,parts,mats,sub,weld=True,flip=False):
    V=[];F=[];UV=[];MI=[];RS=[];o=0
    for j,n in enumerate(parts):
        v=C(arr(n,'p',3));f=np.array(D[n]['i']).reshape(-1,3)+o;V.append(v);F.append(f);o+=len(v);RS.append(arr(n,'rest',3))
        UV.append(arr(n,'uv',2) if D[n]['uv'] else np.zeros((len(v),2)));MI+= [j]*len(f)
    V=np.concatenate(V);F=np.concatenate(F);UV=np.concatenate(UV);RS=np.concatenate(RS);used=np.unique(F)
    if weld:
        _,ix,inv=np.unique(np.round(V,4),axis=0,return_index=True,return_inverse=True);inv=inv.ravel();FW=inv[F];VW=V[ix];RW=RS[ix]
    else:FW,VW,RW=F,V,RS
    ok=(FW[:,0]!=FW[:,1])&(FW[:,1]!=FW[:,2])&(FW[:,0]!=FW[:,2]);FW=FW[ok];F=F[ok];MI=np.array(MI)[ok]
    m=bpy.data.meshes.new(name);m.from_pydata(VW.tolist(),[],FW.tolist());u=m.uv_layers.new(name='uv');u.data.foreach_set('uv',UV[F.ravel()].ravel().astype('f'))
    at=m.attributes.new('rest','FLOAT_VECTOR','POINT');at.data.foreach_set('vector',RW.ravel().astype('f'))
    m.polygons.foreach_set('material_index',MI.astype('i'));m.polygons.foreach_set('use_smooth',[True]*len(FW))
    for q in mats:m.materials.append(q)
    ob=bpy.data.objects.new(name,m);S.collection.objects.link(ob)
    if sub:
        md=ob.modifiers.new('s','SUBSURF');md.levels=md.render_levels=sub;md.uv_smooth='PRESERVE_BOUNDARIES'
    return ob
print('MG',[(C(_n(g))[0]-C(np.array([D['headP']]))[0]).round(2).tolist() for g in D['mg']]);print('G',[(C(np.array([g]))-C(np.array([D['headP']])))[0].round(2).tolist() for g in D['gp']],flush=True)
S.render.engine='CYCLES';S.cycles.device='CPU';S.cycles.shading_system=True
def mat(n):
    m=bpy.data.materials.new(n);m.use_nodes=True;t=m.node_tree;b=t.nodes.get('Principled BSDF');return m,t,b
def img(t,f,cs):
    n=t.nodes.new('ShaderNodeTexImage');n.image=bpy.data.images.load(bpy.path.abspath(f) if f[0]=='/' else __import__('os').path.abspath(f));n.image.colorspace_settings.name=cs;return n
def osl(t,name,src):
    x=bpy.data.texts.new(name+'.osl');x.write(src);n=t.nodes.new('ShaderNodeScript');n.mode='INTERNAL';n.script=x;n.update();return n
def lin(h):
    q=[(h>>s&255)/255 for s in(16,8,0)];return [c/12.92 if c<.04045 else ((c+.055)/1.055)**2.4 for c in q]
SK=int(a[6],16) if len(a)>6 else 0x5e3c28
def skin(name,colf,cs,nf,mul):
    m,t,b=mat(name);c=img(t,colf,cs);co=c.outputs[0]
    if mul:
        x=t.nodes.new('ShaderNodeMix');x.data_type='RGBA';x.blend_type='MULTIPLY';x.inputs[0].default_value=1;t.links.new(co,x.inputs[6]);x.inputs[7].default_value=(*[v/.70 for v in lin(SK)],1);x.clamp_result=False;co=x.outputs[2]
    o=osl(t,name,'''#include "stdcycles.h"
shader sk(color C=0.5,output color Col=0.5,output float Bump=0,output float Rough=.4,output float Coat=0){
 point p=P; float pore=0; {float q=noise("perlin",p*1500)*.5+noise("perlin",p*3100)*.35; pore=q;}
 float mot=noise("perlin",p*55)*.5+noise("perlin",p*16)*.5; float fine=noise("perlin",p*420);
 Col=C*(1+mot*.16)*color(1+mot*.05,1,1-mot*.05)*(1+fine*.05);
 float big=noise("uperlin",p*11);
 // sweat: round beads of several sizes, plus a wet film
 float bead=0; float sc[3]={210,330,620};
 for(int k=0;k<3;k++){point g=p*sc[k]+k*7.3;point c0=floor(g);for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++)for(int l=-1;l<=1;l++){point c=c0+vector(i,j,l);vector h=cellnoise("cell",c)!=0?vector(cellnoise(c),cellnoise(c+19),cellnoise(c+41)):vector(.5);float keep=cellnoise(c+77);if(keep>.88-.16*big){float d=distance(g,c+h);float r=.20+.22*cellnoise(c+5);if(d<r)bead=max(bead,sqrt(1-d*d/(r*r))*r/sc[k]);}}}
 Bump=pore*.00010+fine*.00012+bead*.75;
 Rough=mix(.44,.30,smoothstep(.35,.75,big))+pore*.10; if(bead>0)Rough=.06;
 Coat=.10+.30*smoothstep(.4,.8,big);if(bead>0)Coat=1;
}'''.replace('cellnoise("cell",c)!=0?vector(cellnoise(c),cellnoise(c+19),cellnoise(c+41)):vector(.5)','vector(cellnoise(c),cellnoise(c+19),cellnoise(c+41))'))
    t.links.new(co,o.inputs['C']);t.links.new(o.outputs['Col'],b.inputs['Base Color']);t.links.new(o.outputs['Rough'],b.inputs['Roughness']);t.links.new(o.outputs['Coat'],b.inputs['Coat Weight']);b.inputs['Coat Roughness'].default_value=.14
    nm=t.nodes.new('ShaderNodeNormalMap');nm.inputs[0].default_value=.55;ni=img(t,nf,'Non-Color');t.links.new(ni.outputs[0],nm.inputs[1])
    bp=t.nodes.new('ShaderNodeBump');bp.inputs['Distance'].default_value=1;t.links.new(o.outputs['Bump'],bp.inputs['Height']);t.links.new(nm.outputs[0],bp.inputs['Normal']);t.links.new(bp.outputs[0],b.inputs['Normal'])
    b.inputs['Subsurface Weight'].default_value=.55;b.inputs['Subsurface Radius'].default_value=(1,.32,.18);b.inputs['Subsurface Scale'].default_value=.006;b.inputs['IOR'].default_value=1.4
    return m
mb=skin('body','tx_bodyC.jpg','Non-Color','tx_bodyN.jpg',True);mh=skin('head',SRC+'_head.png','sRGB','tx_headN.jpg',False)
fighter=mesh('skin',['body','head'],[mb,mh],2)
_k=SK;SK=0x8f5f42;mm=skin('mbody','tx_bodyC.jpg','Non-Color','tx_bodyN.jpg',True);SK=_k;mesh('mbody',['mbody'],[mm],2)
me,t,b=mat('eye');n=img(t,'tx_eye.jpg','sRGB');t.links.new(n.outputs[0],b.inputs['Base Color']);b.inputs['Roughness'].default_value=.04;b.inputs['Coat Weight'].default_value=1;b.inputs['Coat Roughness'].default_value=.02
mesh('eye',['eye'],[me],2)
HEADO='''#include "stdcycles.h"
float n3(point p){return noise("uperlin",p);}
float ln(float d,float w){return 1-smoothstep(w,w+.0003,fabs(d));}
'''
GL=HEADO+'''float gs(point p){return p[1]+.010-.010*smoothstep(.10,.18,p[2]);}
shader gl(vector R=0,color Base=0.5,color Trim=.8,output color Col=0,output float Rough=.4,output float Bump=0){
 point p=(point)R;float z=p[2];
 float strap=smoothstep(-.0815,-.0805,z)*(1-smoothstep(-.0328,-.0318,z)),wrap=1-smoothstep(-.1135,-.1125,z),fist=smoothstep(-.012,-.004,z);
 float sd=gs(p),seam=ln(sd,.0006)*fist,wrs=ln(z+.012,.0006);float fr=mod(z*210,1);float st=(ln(sd-.0042,.0004)+ln(sd+.0042,.0004))*(fr>.45)*fist;
 float wear=n3(p*22)*.6+n3(p*60)*.4;Col=Base*(.80+.34*wear);
 float scuff=smoothstep(.58,.78,n3(p*vector(160,160,40))*.55+n3(p*34)*.45)*smoothstep(.07,.16,z);Col=mix(Col,Col*.7+color(.035),scuff*.6);
 float lace=0;if(p[1]<-.02&&z>-.108&&z<-.012){float q=mod((z+.108)/.016,1)-.5;float zz=fabs(fabs(p[0])-fabs(q)*.030);lace=(1-smoothstep(.0020,.0028,zz))*(fabs(p[0])<.016);}
 Col=mix(Col,Trim*(.72+.25*wear),strap*(p[1]>-.018));Col=mix(Col,Trim*.8,min(1,ln(z+.0805,.001)+ln(z+.0328,.001)+ln(z+.1085,.0028)));Col=mix(Col,color(.74,.71,.65),lace);
 Col*=1-.65*max(seam,wrs);Col=mix(Col,Base*1.5+color(.05),min(1,st)*.5);float at=atan2(p[1],p[0]);float band=mod((z+at*.0025)/.011,1);
 Col=mix(Col,color(.70,.68,.63)*(.70+.30*smoothstep(0,.18,band))*(.85+.2*n3(p*900)),wrap);
 float wk=(1-smoothstep(-.015,.035,z))*smoothstep(-.03,-.005,z);
 float cre=fabs(n3(point(p[0]*30,p[1]*30,z*150))-.5)*wk+.40*fabs(n3(p*vector(48,48,70))-.5)*smoothstep(0,.05,z)+.10*fabs(n3(p*160)-.5);
 float gr=0;{point g=p*760;point c0=floor(g);float d1=9,d2=9;for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++)for(int k=-1;k<=1;k++){point c=c0+vector(i,j,k);float d=distance(g,c+vector(cellnoise(c),cellnoise(c+19),cellnoise(c+41)));if(d<d1){d2=d1;d1=d;}else if(d<d2)d2=d;}gr=smoothstep(0,.35,d2-d1);}
 Bump=(1-wrap)*(cre*.0030+gr*.00016)-.0014*exp(-pow(fabs(sd)/.0024,2))*fist-.0014*exp(-pow(fabs(z+.012)/.0026,2))+wrap*(.0010*smoothstep(0,.2,band)+.0002*sin(z*5200)*sin(at*160))+lace*.0012;
 Rough=mix(.30+.20*(wear-.5)+scuff*.25,.92,wrap);}'''
def cloth(name,src,base,trim,coat,parts,sub,arg=None):
    m,t,b=mat(name);o=osl(t,name,src);an=t.nodes.new('ShaderNodeAttribute');an.attribute_name='rest';t.links.new(an.outputs['Vector'],o.inputs['R']);o.inputs['Base'].default_value=(*base,1);o.inputs['Trim'].default_value=(*trim,1)
    t.links.new(o.outputs['Col'],b.inputs['Base Color']);t.links.new(o.outputs['Rough'],b.inputs['Roughness']);bp=t.nodes.new('ShaderNodeBump');bp.inputs['Distance'].default_value=1;t.links.new(o.outputs['Bump'],bp.inputs['Height']);t.links.new(bp.outputs[0],b.inputs['Normal']);b.inputs['Coat Weight'].default_value=coat;b.inputs['Coat Roughness'].default_value=.22
    return mesh(name,parts,[m],sub)
for i in(0,1):cloth('glove%d'%i,GL,lin(0xa80c12),lin(0xe8e2d4),.45,['glove%d'%i],2)
for i in(0,1):cloth('mglove%d'%i,GL,lin(0x0d2f8e),lin(0xe8e2d4),.45,['mglove%d'%i],2)
wy,hem,hy=D['trunkM']
TR=HEADO+'''shader tk(vector R=0,color Base=0.5,color Trim=.8,output color Col=0,output float Rough=.4,output float Bump=0){point p=(point)R;float y=p[1];
 float band=smoothstep(WY-.050,WY-.0495,y);float side=(fabs(p[2]-.02)<.026)*(fabs(p[0])>.11);Col=mix(Base,Trim,max(band,side));Col*=1-.35*band*smoothstep(.55,1,sin((y-WY)*900));Rough=mix(.34,.7,band);Bump=band*.0008*sin((y-WY)*900)+.0008*n3(p*60);}'''.replace('WY','%.4f'%wy)
tk=[int(x,16) for x in a[7].split(',')] if len(a)>7 else [0xf4f0e6,0x101010]
cloth('trunk',TR,lin(tk[0]),lin(tk[1]),.15,['trunk'],1)
# ---- real hair: strands grown from the painted masks
def strands(cond,mask,ch,n,length,rad,dirf,seed,name,seg=6,col=(.004,.003,.0025)):
    r=np.random.default_rng(seed);P=C(arr('head','p',3));F=np.array(D['head']['i']).reshape(-1,3);uv=arr('head','uv',2);ref=np.array(D['ref']).reshape(-1,3)
    c=ref[F].mean(1);F=F[cond(c)];A,B,Q=P[F[:,0]],P[F[:,1]],P[F[:,2]];N=np.cross(B-A,Q-A);ar=np.linalg.norm(N,axis=1);N/=np.maximum(ar,1e-12)[:,None]
    vn=np.zeros_like(P)
    F0=np.array(D['head']['i']).reshape(-1,3);nn=np.cross(P[F0[:,1]]-P[F0[:,0]],P[F0[:,2]]-P[F0[:,0]])
    for k in range(3):np.add.at(vn,F0[:,k],nn)
    vn/=np.maximum(np.linalg.norm(vn,axis=1),1e-12)[:,None]
    k=r.choice(len(F),n,p=ar/ar.sum());u=np.sqrt(r.random(n));v=r.random(n);w=np.stack([1-u,u*(1-v),u*v],1)
    pt=(P[F[k]]*w[...,None]).sum(1);U=(uv[F[k]]*w[...,None]).sum(1);nm=(vn[F[k]]*w[...,None]).sum(1);nm/=np.linalg.norm(nm,axis=1)[:,None];rf=(ref[F[k]]*w[...,None]).sum(1)
    M=np.asarray(Image.open(mask).convert('RGB'),float)[...,ch]/255;hh,ww=M.shape
    y=np.clip(((U[:,1] if VF else 1-U[:,1])*hh).astype(int),0,hh-1);x=np.clip((U[:,0]*ww).astype(int),0,ww-1);keep=r.random(n)<np.clip((M[y,x]-.10)*1.25,0,1);pt,nm,rf=pt[keep],nm[keep],rf[keep];n=len(pt)
    d=dirf(nm,rf,r);L=length(rf,r);pts=np.zeros((n,seg,3));cur=pt-nm*.0004;ax=r.normal(size=(n,3));ax/=np.linalg.norm(ax,axis=1)[:,None];ph=r.random(n)*6.28
    for s in range(seg):
        pts[:,s]=cur;q=s/(seg-1);curl=CURL*np.stack([np.sin(ph+s*1.9),np.cos(ph+s*1.9),np.sin(ph*2+s*1.3)],1);step=d+curl;step/=np.linalg.norm(step,axis=1)[:,None];cur=cur+step*(L/(seg-1))[:,None]
    print(name,'n',n,'uv',U.min(0),U.max(0),flush=True)
    if n==0:return
    h=bpy.data.hair_curves.new(name);h.add_curves([seg]*int(n));h.attributes['position'].data.foreach_set('vector',pts.ravel().astype('f'));rr=np.tile(rad*np.linspace(1,.35,seg),n);(h.attributes.get('radius') or h.attributes.new('radius','FLOAT','POINT')).data.foreach_set('value',rr.astype('f'))
    m=bpy.data.materials.new(name);m.use_nodes=True;tt=m.node_tree;tt.nodes.clear();o=tt.nodes.new('ShaderNodeOutputMaterial');hb=tt.nodes.new('ShaderNodeBsdfHairPrincipled');hb.parametrization='COLOR';hb.inputs['Color'].default_value=(*col,1);hb.inputs['Roughness'].default_value=.45;tt.links.new(hb.outputs[0],o.inputs[0]);h.materials.append(m)
    S.collection.objects.link(bpy.data.objects.new(name,h));print(name,n)
VF=True
CURL=float(a[8]) if len(a)>8 else .9
HL=float(a[9]) if len(a)>9 else .010
sst=lambda a_,b_,x:(lambda t:t*t*(3-2*t))(np.clip((x-a_)/(b_-a_),0,1))
strands(lambda c:(c[:,1]>7.3)|((c[:,2]<.1)&(c[:,1]>6.5))|((abs(c[:,0])>.5)&(c[:,1]>7)&(c[:,2]<.8)),'tx_maskB.jpg',1,260000,lambda f,r:(.0018+HL*sst(7.0,7.7,f[:,1]))*(.6+.6*r.random(len(f))),.00008,lambda n,f,r:n+r.normal(0,.35,n.shape)+np.array([0,0,-.25]),1,'hair')
CC=CURL;CURL=0
def browd(n,f,r):
    s=np.sign(f[:,0]);t=np.stack([s,.35+0*s,.35-.5*np.clip((abs(f[:,0])-.1)/.35,0,1)],1);return t*.9+n*.35+r.normal(0,.12,n.shape)
strands(lambda c:(c[:,1]>7.25)&(c[:,1]<7.7)&(c[:,2]>.8),'tx_maskA.jpg',1,60000,lambda f,r:.0060*(.6+.6*r.random(len(f))),.000045,browd,2,'brow',5)
# stubble and moustache
if len(a)>10 and a[10]=='m':strands(lambda c:(c[:,1]>6.6)&(c[:,1]<6.95)&(c[:,2]>1)&(abs(c[:,0])<.3),'tx_maskA.jpg',2,30000,lambda f,r:.0045*(.6+.6*r.random(len(f))),.00004,lambda n,f,r:n*.5+np.stack([np.sign(f[:,0])*.4,0*f[:,0],-1+0*f[:,0]],1)+r.normal(0,.15,n.shape),3,'must',5)
strands(lambda c:(c[:,1]<6.95)&(c[:,1]>5.95)&(c[:,2]>.3),'tx_maskB.jpg',0,70000,lambda f,r:.0011*(.5+.8*r.random(len(f))),.00003,lambda n,f,r:n*.8+np.array([0,0,-.7])+r.normal(0,.2,n.shape),4,'stub',3)
# lashes are left to the texture; sweat flung off by the punch
MG=[C(_n(g))[0] for g in D['mg']];rg=np.random.default_rng(5);HP=C(np.array([D['headP']]))[0];G=[C(np.array([g]))[0] for g in D['gp']]
mg,t,b=mat('drop');b.inputs['Transmission Weight'].default_value=1;b.inputs['Roughness'].default_value=0;b.inputs['IOR'].default_value=1.33
def drops(c,n,spread,dirv,sz,seed):
    r=np.random.default_rng(seed);vs=[];fs=[];bm=[];import bmesh
    b0=bmesh.new();bmesh.ops.create_icosphere(b0,subdivisions=2,radius=1);bv=np.array([v.co[:] for v in b0.verts]);bf=np.array([[v.index for v in f.verts] for f in b0.faces])
    for i in range(n):
        d=r.normal(size=3);d/=np.linalg.norm(d);d=d*.6+np.array(dirv)*.8;d/=np.linalg.norm(d);R=spread[0]+(spread[1]-spread[0])*r.random()**1.6;q=c+d*R+r.normal(0,.02,3);s=sz*(.25+r.random()**3*1.5)
        if spread[1]>.6 and q[1]<HP[1]+.03 and abs(q[0]-HP[0])<.30 and q[2]<HP[2]+.16:continue
        st=1+2.2*r.random();v=bv*s;v=v+np.outer((v@d)*(st-1),d);fs.append(bf+len(bv)*len(vs));vs.append(v+q)
    m=bpy.data.meshes.new('drops');m.from_pydata(np.concatenate(vs).tolist(),[],np.concatenate(fs).tolist());m.polygons.foreach_set('use_smooth',[True]*len(m.polygons));m.materials.append(mg);S.collection.objects.link(bpy.data.objects.new('drops',m))
# ---- light
def area(p,to,size,e,col,name):
    l=bpy.data.lights.new(name,'AREA');l.energy=e;l.color=col;l.size=size;o=bpy.data.objects.new(name,l);o.location=p;o.rotation_euler=(Vector(to)-Vector(p)).to_track_quat('-Z','Y').to_euler();o.visible_camera=False;S.collection.objects.link(o);return o
T=Vector(HP);cfg=json.load(open('art_%s.json'%VIEW))
for q in cfg['lights']:area(T+Vector(q['p']),T+Vector(q.get('t',[0,0,-.15])),q['s'],q['e'],q['c'],'L')
for q in cfg.get('drops',[]):drops({'h':HP,'g0':G[0],'g1':G[1],'m0':MG[0],'m1':MG[1]}[q['at']]+np.array(q.get('o',[0,0,0])),q['n'],q['r'],q['d'],q['s'],q['seed'])
wd=bpy.data.worlds.new('w');S.world=wd;wd.use_nodes=True;wd.node_tree.nodes['Background'].inputs[0].default_value=(*cfg['world'],1);wd.node_tree.nodes['Background'].inputs[1].default_value=1
cam=bpy.data.cameras.new('c');co=bpy.data.objects.new('c',cam);S.collection.objects.link(co);S.camera=co;co.location=T+Vector(cfg['cam']);tg=T+Vector(cfg['look']);co.rotation_euler=(tg-co.location).to_track_quat('-Z','Y').to_euler();cam.lens=cfg['lens'];cam.sensor_fit='VERTICAL';cam.sensor_height=36;cam.clip_start=.01;cam.shift_x=cfg.get('sx',0);cam.shift_y=cfg.get('sy',0)
cam.dof.use_dof=True;cam.dof.focus_distance=(T+Vector(cfg.get('focus',[0,-.09,0]))-co.location).length;cam.dof.aperture_fstop=cfg['f']
S.render.resolution_x=W;S.render.resolution_y=H;S.render.film_transparent=True;S.cycles.film_transparent_glass=True;S.cycles.samples=SPP;S.cycles.use_adaptive_sampling=True;S.cycles.adaptive_threshold=.02;S.cycles.use_denoising=True;S.cycles.denoiser='OPENIMAGEDENOISE';S.cycles.max_bounces=6;S.cycles.transmission_bounces=6;S.cycles.sample_clamp_indirect=4
S.view_settings.view_transform='AgX';S.view_settings.look='AgX - Medium High Contrast';S.view_settings.exposure=cfg.get('ev',0)
S.render.image_settings.file_format='PNG';S.render.image_settings.color_mode='RGBA';S.render.filepath=__import__('os').path.abspath(OUT);import time;t0=time.time();bpy.ops.render.render(write_still=True);print('render',round(time.time()-t0),'s')
