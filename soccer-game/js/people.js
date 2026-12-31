// Footballers: one skinned mesh per man (three levels of detail), dressed by a shader, moved by motion capture + procedural layers.
import * as T from '../lib/three.module.min.js';
import {NOISE} from './glsl.js';
import {tailor,HEM} from './cloth.js';

const unpack=s=>{const b=atob(s),a=new Uint8Array(b.length);for(let i=0;i<b.length;i++)a[i]=b.charCodeAt(i);return a.buffer};
const PM=window.PEOPLE.meta,PB=unpack(window.PEOPLE.bin);window.PEOPLE.bin=null;
const TA={int16:Int16Array,int8:Int8Array,uint8:Uint8Array,uint16:Uint16Array};
const arr=n=>{const[o,l,t]=PM.idx[n];return new TA[t](PB,o,l)};
const MO=window.MOTION,MB=unpack(MO.bin);MO.bin=null;
export const NBODY=PM.J.length;
const BI={};PM.bones.forEach((b,i)=>BI[b]=i);const NB=PM.bones.length,PAR=PM.par;
const NS=MO.src.length,SI={};MO.src.forEach((s,i)=>SI[s]=i);
// which mocap joint drives which bone
const DRIVE=PM.bones.map(b=>{const m=/^(.+)\.([LR])$/.exec(b);if(!m)return SI[{root:'Hips',spine03:'LowerBack',spine02:'Spine',spine01:'Spine1',neck01:'Neck1',head:'Head',jaw:'Head'}[b]];
  if(m[1]==='eye')return SI.Head;const s=m[2]==='L'?'Left':'Right';
  return SI[s+{clavicle:'Shoulder',shoulder01:'Shoulder',upperarm01:'Arm',upperarm02:'Arm',lowerarm01:'ForeArm',lowerarm02:'ForeArm',wrist:'Hand',upperleg01:'UpLeg',upperleg02:'UpLeg',lowerleg01:'Leg',foot:'Foot'}[m[1]]]});
const CLIPS={};for(const k in MO.clips){const c=MO.clips[k];CLIPS[k]={...c,q:new Int16Array(MB,c.o,c.n*NS*4),h:new Int16Array(MB,c.o+c.n*NS*8,c.n)}}
CLIPS.jump.peak=(()=>{let b=0;CLIPS.jump.h.forEach((v,i)=>{if(v>CLIPS.jump.h[b])b=i});return b/(CLIPS.jump.n-1)*CLIPS.jump.T})();
export {CLIPS};

// ---------- textures shared by everybody
const loader=(u,srgb)=>{const t=new T.Texture(),im=new Image();im.onload=()=>{t.image=im;t.needsUpdate=true};if(srgb)t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;im.src=u;return t};
const TX={headC:loader(PEOPLE.tex.headC),headN:loader(PEOPLE.tex.headN),maskA:loader(PEOPLE.tex.maskA),maskB:loader(PEOPLE.tex.maskB),bodyC:loader(PEOPLE.tex.bodyC),bodyN:loader(PEOPLE.tex.bodyN),eye:loader(PEOPLE.tex.eye,true)};

// ---------- geometry
const attr=(a,n,norm)=>new T.BufferAttribute(a,n,norm);
const RQ=arr('ref'),RF_=Float32Array.from(RQ,v=>v*PM.scale/32767),TL=tailor(RF_,arr('pt'),['I0','I1','I2'].map(arr),arr('si'),arr('sw'),BI);
const more=(a,k,T)=>{const o=new T(TL.N*k);o.set(a);return o},refAll=(()=>{const o=more(RQ,3,Int16Array),f=TL.fit(RF_).p;for(let i=RQ.length;i<o.length;i++)o[i]=Math.round(f[i]*32767/PM.scale);TL.cols.forEach(([v,t],j)=>{const i=(RQ.length/3+j)*3;o[i]=Math.round(RQ[v*3]*(1+.22*t))});return o})();
const shared={ref:attr(refAll,3,true),uv:attr(more(arr('uv'),2,Uint16Array),2,true),si:attr(TL.si,4),sw:attr(TL.sw,4,true),pt:attr(TL.pt,2)};
const idx=TL.I.map(a=>attr(a,1));
const geoCache={};
function geos(k){if(geoCache[k])return geoCache[k];
  const f=a=>{const o=new Float32Array(a.length);for(let i=0;i<a.length;i++)o[i]=a[i]*PM.scale/32767;return o};
  const F=TL.fit(f(arr('P'+k)),PM.J[k][BI['upperleg01.L']][1]/PM.ref.hip,arr('N'+k)),P=attr(F.p,3),N=attr(F.n,3,true);
  const g=idx.map(ix=>{const g=new T.BufferGeometry();g.setAttribute('position',P);g.setAttribute('normal',N);g.setAttribute('aRef',shared.ref);g.setAttribute('uv',shared.uv);g.setAttribute('skinIndex',shared.si);g.setAttribute('skinWeight',shared.sw);g.setAttribute('aPt',shared.pt);g.setIndex(ix);g.boundingSphere=new T.Sphere(new T.Vector3(0,1,0),1e4);return g});
  const e=new T.BufferGeometry(),ep=f(arr('E'+k)),n=ep.length/3,si=new Uint8Array(n*4),sw=new Float32Array(n*4);for(let i=0;i<n;i++){si[i*4]=ep[i*3]>0?BI['eye.L']:BI['eye.R'];sw[i*4]=1}
  e.setAttribute('position',attr(ep,3));e.setAttribute('normal',attr(arr('EN'+k),3,true));e.setAttribute('uv',attr(arr('eyeUV'),2,true));e.setAttribute('skinIndex',attr(si,4));e.setAttribute('skinWeight',attr(sw,4));e.setIndex(attr(arr('eyeT'),1));e.boundingSphere=new T.Sphere(new T.Vector3(),1e4);
  return geoCache[k]={g,e}}
const shellCache={};
// hair near the camera: shells over the scalp
function shells(k){if(shellCache[k])return shellCache[k];const G=geos(k).g[0],I=arr('I0'),pt=arr('pt'),N=16,P=G.attributes.position.array,No=arr('N'+k),uv=arr('uv'),si=arr('si'),sw=arr('sw'),tri=[];
  for(let i=0;i<I.length;i+=3)if([0,1,2].every(j=>pt[I[i+j]*2]===1&&pt[I[i+j]*2+1]>2))tri.push(I[i],I[i+1],I[i+2]);
  const m=new Map(),vs=[];tri.forEach(v=>{if(!m.has(v)){m.set(v,vs.length);vs.push(v)}});const n=vs.length,g=new T.BufferGeometry(),p=new Float32Array(n*N*3),q=new Float32Array(n*N*3),u=new Float32Array(n*N*2),l=new Float32Array(n*N*3),s=new Uint8Array(n*N*4),w=new Float32Array(n*N*4),ix=new Uint32Array(tri.length*N);
  for(let L=0;L<N;L++){vs.forEach((v,i)=>{const o=L*n+i;for(let j=0;j<3;j++){p[o*3+j]=P[v*3+j];q[o*3+j]=No[v*3+j]/127}u[o*2]=uv[v*2]/65535;u[o*2+1]=uv[v*2+1]/65535;l[o*3]=(L+.5)/N;l[o*3+1]=pt[v*2+1]/255;l[o*3+2]=RF_[v*3+1];for(let j=0;j<4;j++){s[o*4+j]=si[v*4+j];w[o*4+j]=sw[v*4+j]/255}});for(let i=0;i<tri.length;i++)ix[L*tri.length+i]=L*n+m.get(tri[i])}
  g.setAttribute('position',attr(p,3));g.setAttribute('normal',attr(q,3));g.setAttribute('uv',attr(u,2));g.setAttribute('aL',attr(l,3));g.setAttribute('skinIndex',attr(s,4));g.setAttribute('skinWeight',attr(w,4));g.setIndex(attr(ix,1));g.boundingSphere=new T.Sphere(new T.Vector3(),1e4);return shellCache[k]=g}

// ---------- the one material
const HTOP=(()=>{let t=0;const pt=arr('pt');for(let i=0;i<pt.length/2;i++)if(pt[i*2]===1)t=Math.max(t,RF_[i*3+1]);return t})(),TOPF=y=>`mix(.26,1.,smoothstep(${(HTOP-.115).toFixed(3)},${(HTOP-.045).toFixed(3)},${y}))`; // short at the sides, longer on top
const v3=a=>'vec3('+a.map(x=>x.toFixed(4)).join(',')+')',RF=PM.ref;
const KY=HEM-.02,KS=.865; // the shirt's texture: from the hem to the neck
export const WET={value:0};
function material(u){const m=new T.MeshStandardMaterial({roughness:.6,envMapIntensity:.8});m.userData.u=u;
  m.onBeforeCompile=s=>{Object.assign(s.uniforms,u);
    s.vertexShader=`attribute vec3 aRef;attribute vec2 aPt;varying vec3 vR;varying vec2 vPt;varying vec2 vUv2;varying float vPart;varying vec3 vRN;uniform vec4 uHair;uniform vec3 uFl;
`+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
vR=aRef*2.2;vPart=aPt.x;vPt=vec2(aPt.y/255.,0.);vUv2=uv;vRN=normal;
if(aPt.x>.5&&aPt.x<1.5)transformed+=normal*uHair.w*vPt.x*${TOPF('vR.y')}*(.62+.25*sin(aRef.x*70.)*sin(aRef.z*60.+aRef.y*50.));
if(aPt.x<.5)transformed-=normal*.016*smoothstep(.045,.075,abs(vR.x))*step(abs(vR.x),.2)*smoothstep(${(RF.neck[1]+.03).toFixed(3)},${(RF.neck[1]-.01).toFixed(3)},vR.y)*step(${(RF.neck[1]-.14).toFixed(3)},vR.y);
if(aPt.x>1.5&&aPt.x<2.5){ // cloth lies on the shoulder and falls from it
 vec3 q_=vec3(abs(vR.x),vR.yz)-${v3(RF.sh)};float g_=exp(-dot(q_,q_)*85.);transformed-=normal*g_*.004;}
if(aPt.x>1.5&&aPt.x<3.5){float lo=aPt.x<2.5?smoothstep(${(RF.neck[1]-.12).toFixed(3)},${(RF.hip-.02).toFixed(3)},vR.y):max(smoothstep(1.0,.68,vR.y),smoothstep(.79,.87,vR.y));
 float a=sin(vR.y*21.+vR.x*9.+uFl.x*11.)*.6+sin(vR.y*13.-vR.z*17.+uFl.x*17.)*.4;transformed+=normal*(a*lo*.013*uFl.y);transformed.z-=lo*lo*.018*uFl.y;}`);
    // what the shirt covers of the shorts is drawn a little further off, so that a raised thigh never pushes them through the cloth
    s.vertexShader=s.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
if(aPt.x>2.5&&aPt.x<3.5){vec4 b_=projectionMatrix*vec4(mvPosition.xyz-vec3(0.,0.,.09*smoothstep(${(HEM-.035).toFixed(3)},${(HEM+.01).toFixed(3)},vR.y)),1.);gl_Position.z=b_.z/b_.w*gl_Position.w;}`);
    s.fragmentShader=`varying vec3 vR;varying vec2 vPt;varying vec2 vUv2;varying float vPart;varying vec3 vRN;
uniform vec3 uSkin,uHairC,uShort,uShort2,uSock,uSock2,uBoot,uBoot2,uGlove;uniform vec4 uHair;uniform vec3 uFace;uniform float uWet;uniform sampler2D tKit,tHC,tHN,tMA,tMB,tBC;uniform float uSelf;uniform vec3 uFl;
${NOISE}
float part_;float sk_;float cl_;
`+s.fragmentShader.replace('#include <color_fragment>',`
 part_=floor(vPart+.5);sk_=0.;cl_=0.;float rough_=.6,bmp_=0.;float fw=length(fwidth(vR));float near_=smoothstep(.004,.0008,fw);
 vec3 c=vec3(.5);
 if(part_<.5){ // skin of the body, with socks painted below the knee
  vec3 b=texture2D(tBC,vUv2).rgb;c=uSkin*vec3(dot(b,vec3(.333)))*1.3*(.95+.10*n3(vR*40.));sk_=1.;c*=mix(vec3(1.06,.965,.93),vec3(.98,1.,.99),n3(vR*26.));c*=mix(.55,1.,vPt.x);
  bool leg=abs(vR.x)<.40&&vR.y<${(RF.knee+.25).toFixed(3)};
  vec3 q=vec3(abs(vR.x),vR.yz);
  float d=vR.y-${(RF.knee-.085).toFixed(3)};
  if(leg&&d<0.){sk_=0.;cl_=1.;float band=step(-.055,d)*step(.018,mod(d+.055,.036));c=mix(uSock,uSock2,band);float rib=sin(atan(vR.z-.02,q.x-.16)*70.);c*=.86+.14*rib*near_;c*=1.-.5*smoothstep(-.012,0.,d);bmp_=rib*.0006*near_+.002*n3(vec3(vR.x*20.,vR.y*60.,vR.z*20.));rough_=.92;}
  else {float hairL=leg?smoothstep(.70,.86,n3(vec3(vR.x*700.,vR.y*90.,vR.z*700.)))*near_:0.;c*=1.-.18*hairL;c*=1.-.35*smoothstep(${(RF.hip-.22).toFixed(3)},${(RF.hip-.12).toFixed(3)},vR.y)*step(abs(vR.x),.3)*step(vR.y,${RF.hip.toFixed(3)});}
 }else if(part_<1.5){
  vec3 b=texture2D(tHC,vUv2).rgb,A=texture2D(tMA,vUv2).rgb,B=texture2D(tMB,vUv2).rgb;sk_=1.;
  if(vUv2.x>.975&&(vUv2.y>.975||vUv2.y<.025))c=vec3(.03,.004,.004);else{
  c=uSkin*mix(vec3(dot(b,vec3(.333))),b,.62)*1.24;float mo_=n3(vR*42.)*.6+n3(vR*95.)*.4;c*=mix(vec3(1.),mix(vec3(1.10,.93,.90),vec3(.94,1.,1.02),mo_),.9);c*=1.-.05*smoothstep(.62,.80,n3(vR*380.))*near_;
  c*=vec3(1.)+vec3(.10,-.03,-.04)*(n3(vR*18.)-.5);
  float st=n3(vec3(vUv2*vec2(260.,420.),1.))*.6+n3(vec3(vUv2*vec2(620.,900.),4.))*.4;
  float brow=smoothstep(.25,.7,A.g)*(.55+.45*st)*uFace.x;
  float bd=max(B.r,B.b);float beard=smoothstep(.2,.8,bd)*uFace.y*(.55+.6*st);
  float m=texture2D(tMB,vUv2,2.5).g;float hr=smoothstep(.25,.75,m)*smoothstep(.02,.35,vPt.x)*uHair.x;
  c=mix(c,uHairC*.8,clamp(max(brow*.85,beard),0.,.93));
  vec3 hc=uHairC*(.55+.95*st*st);c=mix(c,hc,hr);sk_=1.-max(hr,beard*.6);bmp_=hr*st*.006;rough_=mix(.52,.72,hr);
  }
 }else if(part_<2.5){ // shirt
  vec3 q=vec3(abs(vR.x),vR.yz),ax=${v3(RF.el)}-${v3(RF.sh)};float al=dot(q-${v3(RF.sh)},ax)/dot(ax,ax);bool sl=q.x>${(RF.sh[0]-.03).toFixed(3)}&&length(q-${v3(RF.sh)}-ax*clamp(al,0.,1.))<.125;
  vec2 nk=vec2(vR.x/.078,(vR.z-${(RF.neck[2]+.005).toFixed(3)})/.080);float col=length(nk)-1.;float cy=vR.y-(${(RF.neck[1]-.012).toFixed(3)}-.055*smoothstep(.0,.09,vR.z-${RF.neck[2].toFixed(3)}));
  if(cy>0.&&col<.75)discard;if(sl&&al>.80)discard;
  bool back=vRN.z<0.;float uKY=${KY.toFixed(4)};vec2 k=vec2(vR.x/.84+.5,(vR.y-uKY)/${KS.toFixed(3)});if(back)k.x=1.-k.x;k.x=clamp(k.x,.004,.996)*.5+(back?.5:0.);
  c=texture2D(tKit,k).rgb;float edge=sl?al-.755:-1.;c=mix(c,uSock2,step(0.,edge));c=mix(c,uSock2,smoothstep(-.017,-.015,cy)*step(abs(vR.x),.13));
  float hem=sl?.80-al:(vR.y-${(HEM-.004).toFixed(3)})*1.4;c*=.72+.28*smoothstep(0.,.012,hem);
  // folds
  float lo=smoothstep(${(RF.neck[1]-.10).toFixed(3)},${(RF.hip+.06).toFixed(3)},vR.y);
  vec3 wq=vR+.05*vec3(n3(vR*9.),n3(vR*9.+4.),n3(vR*9.+8.))+vec3(0.,uFl.x*.004,0.);float side_=abs(vR.x);
  float w1=n3(vec3(wq.x*8.+side_*7.,wq.y*13.-side_*16.,wq.z*8.+3.)),w2=n3(vec3(wq.x*24.,wq.y*9.+side_*10.,wq.z*22.)),w3=n3(vec3(wq.x*30.,wq.y*5.,wq.z*30.));
  float f1=1.-abs(w1*2.-1.),f2=1.-abs(w2*2.-1.);f1*=f1;f2*=f2;float arm_=sl?1.:0.;
  bmp_=(f1*.0070*(.30+.9*lo)+f2*.0024*(.35+lo))*smoothstep(.012,.003,fw)+w3*.004*lo;
  c*=.82+.10*w1+.16*f1*(.4+lo*.6)+.05*f2;
  vec2 h=vR.xy*2400.;c*=1.-.16*smoothstep(.0012,.0003,fw)*step(.0,sin(h.x)*sin(h.y));cl_=1.;rough_=.78;c=mix(c,c*.62,uWet*.7);
 }else if(part_<3.5){ // shorts
  if(vR.y<.682||vR.y>.925)discard;c=uShort;float side=smoothstep(.030,.026,abs(vR.z-.02))*step(.11,abs(vR.x));c=mix(c,uShort2,side);c*=.72+.28*smoothstep(.682,.689,vR.y);c=mix(c,uShort2,smoothstep(.708,.707,vR.y)*.0);
  float w1=n3(vec3(vR.x*13.,vR.y*7.,vR.z*13.)),w2=n3(vR*vec3(24.,18.,24.));bmp_=abs(w1-.5)*.026+abs(w2-.5)*.010;c*=.88+.22*smoothstep(0.,.3,abs(w1-.5)+.2*abs(w2-.5));c*=1.-.35*smoothstep(.05,.0,abs(vR.x))*smoothstep(.95,.70,vR.y);cl_=1.;rough_=.75;c=mix(c,c*.62,uWet*.7);
 }else if(part_<4.5){
  if(uGlove.r>=0.){c=uGlove*(.85+.2*n3(vR*90.));float palm=step(vR.y,-.006);c=mix(c,vec3(.75),palm*.6);if(vR.z<-.01)c=vec3(.03);rough_=.7;}
  else{c=uSkin*.98*(.88+.2*n3(vR*70.));c*=mix(vec3(1.),vec3(1.10,.86,.82),smoothstep(.12,.16,vR.z));sk_=1.;}
 }else{ // boots: leather, laces, sole, studs' shadow; the sock carries on above the collar
  float col=vR.y-.030-.020*smoothstep(.03,-.05,vR.z);
  if(col>0.){c=uSock*(.92+.08*sin(vR.y*900.)*near_);cl_=1.;rough_=.92;}
  else{c=uBoot;float sw=smoothstep(.007,.004,abs(vR.y+.030-.35*(vR.z-.03)-.25*pow(max(vR.z-.03,0.),1.5)))*step(.018,abs(vR.x))*step(-.02,vR.z)*step(vR.z,.12);c=mix(c,uBoot2,sw);
   float la=smoothstep(.016,.013,abs(vR.x))*step(.03,vR.z)*step(vR.z,.115)*step(-.045,vR.y);c=mix(c,mix(uBoot*.6,uBoot2,step(.0,sin(vR.z*420.))),la);if(vR.y<-.068)c=mix(uBoot2,vec3(.08),.5);if(vR.y<-.082)c=vec3(.03);c*=.55+.45*smoothstep(-.004,-.012,col);rough_=.34;bmp_=.0012*n3(vR*260.)*near_;}
  c=mix(c,vec3(.05,.09,.02),.45*smoothstep(-.055,-.088,vR.y)*n3(vR*60.));
 }
 if(uSelf>.5&&(part_>.5&&part_<1.5||part_<.5&&vR.y>${(RF.neck[1]-.10).toFixed(3)}&&abs(vR.x)<.16||part_<3.5&&length(vViewPosition)<(uSelf>1.5?(part_<.5?.18:.46):.55)))discard;
 if(!gl_FrontFacing)c*=.35;
 diffuseColor.rgb=c;`)
    .replace('#include <roughnessmap_fragment>',`float roughnessFactor=rough_;if(sk_>.5){float sw=n3(vR*55.)*.6+n3(vR*170.)*.4;roughnessFactor=mix(.56,.27,smoothstep(.42,.72,sw)*(.62+.38*uWet));}`)
    .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
 if(sk_>.5&&part_<1.5)bmp_+=(n3(vR*520.)*.0006+n3(vR*230.)*.0006)*near_;
 normal=bumpN(normal,-vViewPosition,bmp_);`)
    .replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
 if(sk_>.3){float lum=dot(reflectedLight.directDiffuse,vec3(.333))/(dot(diffuseColor.rgb,vec3(.333))+.02);float t=smoothstep(.0,.12,lum)*(1.-smoothstep(.12,.5,lum));reflectedLight.directDiffuse+=diffuseColor.rgb*vec3(.08,.02,.01)*t*sk_;}
 if(cl_>.5){float nv=saturate(dot(normal,normalize(vViewPosition)));reflectedLight.indirectDiffuse+=diffuseColor.rgb*.35*pow(1.-nv,3.);}`);
  };m.customProgramCacheKey=()=>'man1';return m}
const eyeMat=new T.MeshPhysicalMaterial({map:TX.eye,roughness:.1,clearcoat:1,clearcoatRoughness:.04,envMapIntensity:1.2});
function hairMat(u){const m=new T.MeshStandardMaterial({roughness:.66,side:T.DoubleSide,envMapIntensity:.45,alphaToCoverage:true});m.onBeforeCompile=s=>{Object.assign(s.uniforms,u);
  s.vertexShader='attribute vec3 aL;varying vec3 vL;varying vec2 vU;uniform vec4 uHair;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvL=aL;vU=uv;float tp='+TOPF('aL.z')+';transformed+=normal*(uHair.w*(.25+1.05*aL.x)+.0015*aL.x)*aL.y*tp;transformed.z+=uHair.w*.55*aL.x*aL.x*aL.y*tp;');
  s.fragmentShader='varying vec3 vL;varying vec2 vU;uniform vec4 uHair;uniform vec3 uHairC;uniform sampler2D tMB;'+NOISE+s.fragmentShader.replace('#include <color_fragment>',`
   float d=smoothstep(.15,.75,texture2D(tMB,vU,1.5).g)*smoothstep(.03,.45,vL.y)*uHair.x;float cl=n3(vec3(vU*46.,2.)),c2_=n3(vec3(vU*110.,5.));bool cu=uHair.y>.5;
   // strands: thin cells, combed further over with every shell, so that from the side they read as hairs and not as dots
   vec2 comb=cu?vec2(sin(vU.y*300.+cl*9.),cos(vU.x*280.+cl*9.))*1.5:(vec2(cl-.5,.55+.5*c2_)*3.4);vec2 g=vU*(cu?vec2(420.):vec2(760.,520.))+vL.x*comb;
   vec2 c=floor(g),f=(fract(g)-.5)*vec2(1.,cu?1.:.72);float r=fract(sin(dot(c,vec2(127.1,311.7)))*43758.5),px=length(fwidth(g));
   float live=step(vL.x,(.45+.55*r)*(.62+.5*cl))*step(r,d*1.05);float strand=smoothstep(.10,-.10,length(f)-(.62-.34*vL.x));
   float a=live*mix(strand,.80-.42*vL.x,smoothstep(.55,1.3,px));if(px>1.1)a=step(vL.x,.72*(.62+.5*cl))*d*(.86-.40*vL.x);
   if(a<.12)discard;diffuseColor.a=a;
   float sheen=.75+.5*c2_;diffuseColor.rgb=uHairC*(.22+.95*vL.x)*(.7+.55*r*(1.-smoothstep(.6,1.4,px))+.27*smoothstep(.6,1.4,px))*sheen;`)};m.customProgramCacheKey=()=>'hair2';return m}

// ---------- kit: the shirt drawn on a canvas, front half and back half
const css=c=>'#'+new T.Color(c).getHexString();
export function kitTexture(k,num,name,size=512){const c=document.createElement('canvas');c.width=size*2;c.height=size;const g=c.getContext('2d'),S=size/512;g.scale(S,S);
  const X=x=>(x/.84+.5)*512,Y=y=>512-(y-KY)/KS*512;
  for(const back of[0,1]){g.save();g.translate(back*512,0);g.beginPath();g.rect(0,0,512,512);g.clip();g.fillStyle=css(k.a);g.fillRect(0,0,512,512);
    const B=css(k.b);g.fillStyle=B;const x0=X(-.19),x1=X(.19);
    if(k.p==='stripes')for(let i=-3;i<=3;i++)g.fillRect(256+i*62-16,0,32,512);
    else if(k.p==='hoops')for(let i=0;i<9;i++)g.fillRect(0,i*62+8,512,30);
    else if(k.p==='half'){if(!back)g.fillRect(256,0,256,512);else g.fillRect(0,0,256,512)}
    else if(k.p==='sash'&&!back){g.save();g.translate(256,250);g.rotate(-.7);g.fillRect(-500,-34,1000,68);g.restore()}
    else if(k.p==='sleeves'){g.fillRect(0,0,x0+6,512);g.fillRect(x1-6,0,512,512)}
    else if(k.p==='center')g.fillRect(256-44,0,88,512);
    else if(k.p==='pin')for(let i=-9;i<=9;i++)g.fillRect(256+i*20-1.5,0,3,512);
    else if(k.p==='fade'){const q=g.createLinearGradient(0,140,0,512);q.addColorStop(0,css(k.a));q.addColorStop(1,B);g.fillStyle=q;g.fillRect(0,0,512,512)}
    else if(k.p==='seigaiha'){ // the old wave pattern, stronger towards the hem
      const r=30;for(let y=560,n=0;y>-20;y-=r*.5,n++)for(let x=(n%2)*r-r;x<560;x+=r*2){g.globalAlpha=clamp((y-60)/470,.06,1)*.62;g.fillStyle=css(k.a);g.beginPath();g.arc(x,y,r,Math.PI,0);g.fill();g.strokeStyle=B;g.lineWidth=2.6;for(const q of[r-2,r*.68,r*.38]){g.beginPath();g.arc(x,y,q,Math.PI,0);g.stroke()}}g.globalAlpha=1}
    if(k.trim){g.fillStyle=css(k.trim);const h=Y(RF.neck[1]-.27);g.fillRect(x0-1,0,4,h);g.fillRect(x1-3,0,4,h)}
    // jacquard: a faint pattern woven into the cloth
    g.globalAlpha=.05;g.fillStyle='#000';for(let y=0;y<512;y+=16)for(let x=(y/16%2)*8;x<512;x+=16){g.beginPath();g.moveTo(x,y);g.lineTo(x+8,y+4);g.lineTo(x,y+8);g.fill()}g.globalAlpha=1;
    const ink=css(k.n),out=css(k.no??k.a);g.textAlign='center';g.textBaseline='middle';g.lineJoin='round';
    const num_=(t,x,y,s,w)=>{g.font=`800 ${s}px "Saira Condensed","Arial Narrow",Arial,sans-serif`;g.lineWidth=w;g.strokeStyle=out;g.strokeText(t,x,y);g.fillStyle=ink;g.fillText(t,x,y)};
    if(back){num_(name,256,Y(RF.neck[1]-.137),name.length>9?25:31,6);num_(num,256,Y(RF.neck[1]-.325),172,14)}
    else{if(k.sp){num_(k.sp,256,Y(RF.neck[1]-.305),k.sp.length>8?25:31,6);num_(num,X(-.075),Y(RF.neck[1]-.215),30,5)}else num_(num,256,Y(RF.neck[1]-.325),76,8);
      // badge
      const bx=X(.082),by=Y(RF.neck[1]-.21);g.fillStyle=css(k.c1);g.strokeStyle=css(k.c2);g.lineWidth=3;g.beginPath();g.moveTo(bx-15,by-17);g.lineTo(bx+15,by-17);g.quadraticCurveTo(bx+17,by+8,bx,by+21);g.quadraticCurveTo(bx-17,by+8,bx-15,by-17);g.fill();g.stroke();g.fillStyle=css(k.c2);if(k.disc){g.fillStyle=css(k.disc);g.beginPath();g.arc(bx,by-5,8,0,7);g.fill();g.fillStyle=css(k.c2);g.font='800 9px Arial';g.fillText(k.mono,bx,by+9)}else{g.font='800 17px Arial';g.fillText(k.mono,bx,by)}}
    g.restore()}
  const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;return t}

// ---------- quaternion helpers on flat arrays
const _v=new T.Vector3(),_v2=new T.Vector3(),_v3=new T.Vector3(),_q=new T.Quaternion(),_q2=new T.Quaternion(),_q3=new T.Quaternion(),_e=new T.Euler();
const clamp=(x,a,b)=>x<a?a:x>b?b:x,sst=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)};
const quat=(x,y,z,o='YXZ')=>new T.Quaternion().setFromEuler(new T.Euler(x,y,z,o));
/** adds clip c at time t (seconds) with weight w into acc (nlerp, hemisphere of the first pose) */
function sample(c,t,w,acc,H){let f=t/c.T*(c.loop?c.n:c.n-1);let i,j;if(c.loop){f=((f%c.n)+c.n)%c.n;i=f|0;j=(i+1)%c.n}else{f=clamp(f,0,c.n-1.001);i=f|0;j=i+1}const a=(1-f%1)*w/32767,b=(f%1)*w/32767,q=c.q;
  for(let s=0;s<NS;s++){const o=s*4,p=i*NS*4+o,r=j*NS*4+o;let x=q[p]*a+q[r]*b,y=q[p+1]*a+q[r+1]*b,z=q[p+2]*a+q[r+2]*b,v=q[p+3]*a+q[r+3]*b;if(x*acc[o]+y*acc[o+1]+z*acc[o+2]+v*acc[o+3]<0){x=-x;y=-y;z=-z;v=-v}acc[o]+=x;acc[o+1]+=y;acc[o+2]+=z;acc[o+3]+=v}
  return H+(c.h[i]*a+c.h[j]*b)*32767/8000}
const LEG=.89*1.03;

/** a man of flesh for a card: his own hair, beard, boots and height */
export function lookOf(d,L){if(d.look)Object.assign(L,d.look);if(d.h)L.size=d.h/100/PM.ht[L.body];return L}
export class Man{
  constructor(scene,look,o={}){this.o=o;this.scene=scene;this.k=look.body;this.J=PM.J[this.k];this.look=look;const G=geos(this.k);
    this.size=look.size||1;const col=(c)=>({value:new T.Color(c)});
    this.u={uSkin:col(look.skin),uHairC:col(look.hairC),uHair:{value:new T.Vector4(look.hair===0?.25:1,look.curly?1:0,0,[.0015,.007,.014,.030,.045][look.hair??2])},uFace:{value:new T.Vector3(look.brow??.9,look.beard??.12,0)},
      uShort:col(0xffffff),uShort2:col(0),uSock:col(0xffffff),uSock2:col(0),uBoot:col(look.boot??0x111111),uBoot2:col(look.boot2??0xffffff),uGlove:{value:new T.Color(-1,-1,-1)},uFl:{value:new T.Vector3()},uWet:WET,uSelf:{value:o.self?1:0},
      tKit:{value:null},tHC:{value:TX.headC},tHN:{value:TX.headN},tMA:{value:TX.maskA},tMB:{value:TX.maskB},tBC:{value:TX.bodyC}};
    this.mat=material(this.u);this.mat.side=T.DoubleSide;this.mat.shadowSide=T.DoubleSide;
    this.tex=new Float32Array(NB*16);this.bones=PM.bones.map(()=>new T.Bone());this.skel=new T.Skeleton(this.bones,this.bones.map(()=>new T.Matrix4()));this.skel.update=()=>{};this.skel.computeBoneTexture();
    const mk=(g,m)=>{const s=new T.SkinnedMesh(g,m);s.bindMode='detached';s.bind(this.skel,new T.Matrix4());s.frustumCulled=false;s.matrixAutoUpdate=false;s.castShadow=true;s.receiveShadow=true;scene.add(s);return s};
    this.lod=G.g.map(g=>mk(g,this.mat));this.eyes=mk(G.e,eyeMat);this.eyes.castShadow=false;this.hair=null;if((look.hair??2)>0&&!o.self){this.hair=mk(shells(this.k),hairMat(this.u));this.hair.castShadow=false}
    this.acc=new Float32Array(NS*4);this.Q=new Float32Array(NS*4);this.P=new Float32Array(NB*3);this.BQ=PM.bones.map(()=>new T.Quaternion());
    this.pos=new T.Vector3();this.yaw=0;this.ph=Math.random();this.sp=0;this.act=null;this.actW=0;this.t=Math.random()*10;
    this.crouch=0;this.arms=0;this.hipYaw=0;this.lean=0;this.bank=0;this.look_=0;this.lookP=0;this.roll=quat(0,0,0);this.lift=0;this.reach=null;this.reachW=0;this.slide=0;this.hold=0;
    this.head=new T.Vector3();this.foot=[new T.Vector3(),new T.Vector3()];this.handP=[new T.Vector3(),new T.Vector3()];this.setLod(0)}
  dress(k,num,name,gk){const u=this.u;if(u.tKit.value)u.tKit.value.dispose();u.tKit.value=kitTexture(k,num,name,this.o.big?1024:512);u.uShort.value.set(k.s);u.uShort2.value.set(k.s2??k.b);u.uSock.value.set(k.k);u.uSock2.value.set(k.k2??k.b);if(gk)u.uGlove.value.set(k.glove??0xf2f2f2);else u.uGlove.value.setRGB(-1,-1,-1)}
  setLod(l){this.L=l;this.lod.forEach((m,i)=>m.visible=i===l);this.eyes.visible=l===0&&!this.o.self;if(this.hair)this.hair.visible=l===0&&!this.o.self}
  setSelf(v){this.o.self=v;this.u.uSelf.value=v?1:0;this.setLod(this.L)}
  hide(h){if(h){this.lod.forEach(m=>m.visible=false);this.eyes.visible=false;if(this.hair)this.hair.visible=false}else this.setLod(this.L)}
  dispose(){[...this.lod,this.eyes,this.hair].forEach(m=>m&&this.scene.remove(m));this.mat.dispose();this.skel.dispose();if(this.u.tKit.value)this.u.tKit.value.dispose()}
  play(n,o={}){this.act={c:CLIPS[n],n,t:o.from||0,rate:o.rate||1,end:o.end||CLIPS[n].T,mir:o.mir,w:o.w??1,fade:o.fade||.14,upper:o.upper}}
  /** dt seconds; sp ground speed; mv angle of the movement relative to the facing */
  animate(dt,sp,mv=0){this.t+=dt;this.sp=sp;const acc=this.acc;acc.fill(0);
    const C=CLIPS,s=sp/this.size;let wI=0,wW=0,wJ=0,wR=0;
    if(s<1.3){wW=sst(.05,1.1,s);wI=1-wW}else if(s<3.1){wJ=(s-1.3)/1.8;wW=1-wJ}else{wR=clamp((s-3.1)/2.2,0,1);wJ=1-wR}
    const back=Math.cos(mv)<-.35?-1:1;const T_=wI*1.1+wW*C.walk.T+wJ*C.jog.T+wR*C.run.T,vN=Math.max(.6,wW*C.walk.v+wJ*C.jog.v+wR*C.run.v);
    const rate=s<.05?0:clamp(s/vN,.6,1.42)/T_;this.ph=(this.ph+dt*rate*back+1)%1;
    let H=0;if(wI>.001)H=sample(C.idle,this.t,wI,acc,H);if(wW>.001)H=sample(C.walk,this.ph*C.walk.T,wW,acc,H);if(wJ>.001)H=sample(C.jog,this.ph*C.jog.T,wJ,acc,H);if(wR>.001)H=sample(C.run,this.ph*C.run.T,wR,acc,H);
    const Q=this.Q;const norm=a=>{for(let i=0;i<NS*4;i+=4){const l=1/Math.hypot(a[i],a[i+1],a[i+2],a[i+3]);a[i]*=l;a[i+1]*=l;a[i+2]*=l;a[i+3]*=l}};norm(acc);Q.set(acc);
    // sprinting: a longer stride than the recorded one
    const boost=sst(4.2,7.6,s)*.30;if(boost>0)for(const n of['LeftUpLeg','RightUpLeg','LeftArm','RightArm']){const o=SI[n]*4;_q.fromArray(Q,o);_q2.fromArray(Q,SI.Hips*4).invert().premultiply(_q);_e.setFromQuaternion(_q,'YXZ');_q3.setFromAxisAngle(_v.set(1,0,0),(_e.x)*boost*(n.includes('Leg')?.9:.6));_q.premultiply(_q3);_q.toArray(Q,o)}
    const mulA=(names,q)=>{for(const n of names){const o=SI[n]*4;_q.fromArray(Q,o).premultiply(q).toArray(Q,o)}};
    const LOW=['Hips','LeftUpLeg','LeftLeg','LeftFoot','RightUpLeg','RightLeg','RightFoot'],UP=['Spine','Spine1','Neck1','Head','LeftShoulder','LeftArm','LeftForeArm','LeftHand','RightShoulder','RightArm','RightForeArm','RightHand'];
    // legs turn towards the way he goes, the chest stays with the ball
    let h=mv;if(back<0)h=Math.atan2(-Math.sin(mv),-Math.cos(mv));h=clamp(h,-1.25,1.25)*sst(.2,1.5,s);this.hipYaw+=(h-this.hipYaw)*Math.min(1,dt*9);
    if(Math.abs(this.hipYaw)>.01){mulA(LOW,_q2.setFromAxisAngle(_v.set(0,1,0),this.hipYaw));mulA(['LowerBack'],_q2.setFromAxisAngle(_v,this.hipYaw*.5))}
    let lift=0;
    if(this.crouch>.01)this.bend(this.crouch);
    // the action on top
    const A=this.act;if(A){A.t+=dt*A.rate;const w=A.w*Math.min(sst(0,A.fade,A.t-(A.from||0)+.02),sst(0,.22,A.end-A.t));acc.fill(0);let h2=sample(A.c,A.t,1,acc,0);if(A.mir)mirror(acc);norm(acc);
      for(let i=0;i<NS;i++){const o=i*4,n=MO.src[i];if(A.upper&&/Leg|Foot|Hips|LowerBack/.test(n))continue;_q.fromArray(Q,o);_q2.fromArray(acc,o);_q.slerp(_q2,w).toArray(Q,o)}if(!A.upper)H+=(h2-H)*w;if(A.t>=A.end)this.act=null}
    if(this.arms>.01)this.spread(this.arms);
    if(this.slide>.01)this.slidePose(this.slide);
    if(this.lean||this.bank){mulA(UP,_q2.copy(quat(this.lean*.7,0,this.bank*.6)));mulA(['LowerBack'],quat(this.lean*.4,0,this.bank*.4));mulA(['Hips'],quat(this.lean*.2,0,this.bank*.3))}
    // eyes on the ball
    if(this.look_||this.lookP){const y=clamp(this.look_,-1.25,1.25),p=clamp(this.lookP,-.5,.75);mulA(['Neck1'],quat(p*.4,y*.45,0));mulA(['Head'],quat(p*.8,y*.85,0));mulA(['Spine1'],quat(0,y*.12,0))}
    if(this.trick)this.trick(this);if(this.over)this.over(this);this.H=H;this.solve()}
  bend(c){ // ready to spring: knees and hips folded, weight forward
    const st=(n,q)=>{const o=SI[n]*4;_q.fromArray(this.Q,o).slerp(q,c).toArray(this.Q,o)};
    st('Hips',quat(.35,0,0));st('LowerBack',quat(.5,0,0));st('Spine',quat(.55,0,0));st('Spine1',quat(.5,0,0));st('Neck1',quat(.15,0,0));st('Head',quat(-.05,0,0));
    st('LeftUpLeg',quat(-.75,.25,.05));st('RightUpLeg',quat(-.75,-.25,-.05));st('LeftLeg',quat(.42,.2,-.06));st('RightLeg',quat(.42,-.2,.06));st('LeftFoot',quat(0,.35,0));st('RightFoot',quat(0,-.35,0))}
  spread(c){this.arm(0,_v.set(.85,-.1,.42),c,.45);this.arm(1,_v.set(-.85,-.1,.42),c,.45)}
  /** point an arm (0 left, 1 right) in direction d (own space); fold bends the elbow forward/up */
  arm(i,d,w,fold=0){const s=i?'Right':'Left',R=PM.ref,sh=i?[-1,1,1]:[1,1,1],rs=_v2.set(R.el[0]-R.sh[0],R.el[1]-R.sh[1],R.el[2]-R.sh[2]).multiply(_v3.fromArray(sh)).normalize();const D=d.clone().normalize();
    _q2.setFromUnitVectors(rs,D);const o=SI[s+'Arm']*4;_q.fromArray(this.Q,o).slerp(_q2,w).toArray(this.Q,o);
    const D2=D.clone().add(new T.Vector3(0,fold*.6,fold)).normalize();rs.set(R.wr[0]-R.el[0],R.wr[1]-R.el[1],R.wr[2]-R.el[2]).multiply(_v3.fromArray(sh)).normalize();_q2.setFromUnitVectors(rs,D2);
    for(const n of['ForeArm','Hand']){const o=SI[s+n]*4;_q.fromArray(this.Q,o).slerp(_q2,w).toArray(this.Q,o)}}
  /** one joint turned to (x,y,z) in his own space, with weight w */
  set(n,x,y,z,w){const o=SI[n]*4;_q.fromArray(this.Q,o).slerp(quat(x,y,z),w).toArray(this.Q,o)}
  leg(s,x,z,shin,w){const n=s>0?'Right':'Left';this.set(n+'UpLeg',x,0,z,w);this.set(n+'Leg',shin,0,z,w);this.set(n+'Foot',shin+.5,0,z,w)}
  slidePose(c){const st=(n,q)=>{const o=SI[n]*4;_q.fromArray(this.Q,o).slerp(q,c).toArray(this.Q,o)};
    st('Hips',quat(-.95,0,.25));st('LowerBack',quat(-.75,0,.2));st('Spine',quat(-.55,0,.12));st('Spine1',quat(-.4,0,.08));st('Neck1',quat(-.1,0,0));st('Head',quat(.05,0,0));
    st('RightUpLeg',quat(-1.42,-.05,0));st('RightLeg',quat(-1.38,-.05,0));st('RightFoot',quat(-.7,-.1,0));st('LeftUpLeg',quat(-1.25,.75,0));st('LeftLeg',quat(.55,1.15,.5));st('LeftFoot',quat(.6,1.1,.5));
    this.arm(0,new T.Vector3(.75,-.5,-.55),c,.1);this.arm(1,new T.Vector3(-.8,.25,.1),c,.25)}
  solve(){const J=this.J,Q=this.Q,P=this.P,BQ=this.BQ,sz=this.size,leg=PM.ht[this.k]/1.79;
    for(let i=0;i<NB;i++)BQ[i].fromArray(Q,DRIVE[i]*4);
    // hanging arms let the shoulders sink; without this the deltoids stand up like pads
    for(const i of[0,1]){const e=i?'.R':'.L',sg=i?1:-1;_v.set(this.J[BI['lowerarm01'+e]][0]-this.J[BI['upperarm01'+e]][0],this.J[BI['lowerarm01'+e]][1]-this.J[BI['upperarm01'+e]][1],this.J[BI['lowerarm01'+e]][2]-this.J[BI['upperarm01'+e]][2]).normalize().applyQuaternion(BQ[BI['upperarm01'+e]]);_v.applyQuaternion(_q.copy(BQ[BI.spine01]).invert());const k=sst(.35,.95,-_v.y)*.22;if(k>0){_q2.setFromAxisAngle(_v2.set(0,0,1),sg*k);for(const n of['clavicle','shoulder01']){const b=BI[n+e];if(b!==undefined)BQ[b].multiply(_q2)}}}
    const FKd=()=>{P[0]=0;P[1]=this.H*leg*1.0;P[2]=0;for(let i=1;i<NB;i++){const p=PAR[i];_v.set(J[i][0]-J[p][0],J[i][1]-J[p][1],J[i][2]-J[p][2]).applyQuaternion(BQ[p]);P[i*3]=P[p*3]+_v.x;P[i*3+1]=P[p*3+1]+_v.y;P[i*3+2]=P[p*3+2]+_v.z}};FKd();
    // stand on the soles
    let lo=9;const F=[BI['foot.L'],BI['foot.R']];for(const f of F)for(const z of[-.07,.19]){_v.set(0,-.088*leg,z*leg).applyQuaternion(BQ[f]);lo=Math.min(lo,P[f*3+1]+_v.y)}
    const fl=this.slide>.5||this.lift>.02||this.floor?0:lo>.0?-Math.max(0,lo-(this.sp>3?.045:0)):-lo;const dy=(this.floor?0:lo<0?-lo:fl)*(1-this.slide);
    _q3.setFromAxisAngle(_v2.set(0,1,0),this.yaw);const full=_q3.clone().multiply(this.roll),rolled=Math.abs(this.roll.w)<.9999,py=this.pivot??P[1];
    const M=this.skel.boneMatrices,x0=this.pos.x,y0=this.pos.y+this.lift,z0=this.pos.z;
    if(this.slide>0)for(let i=0;i<NB;i++)P[i*3+1]-=this.slide*(P[1]-.20)*(i?1:0);if(this.slide>0)P[1]-=this.slide*(P[1]-.20);
    for(let i=0;i<NB;i++){const o=i*16;_q.copy(BQ[i]);_v.set(P[i*3],P[i*3+1]+dy,P[i*3+2]);
      if(rolled){_v.y-=py;_v.applyQuaternion(this.roll);_v.y+=py;_q.premultiply(this.roll)}
      _v.multiplyScalar(sz).applyQuaternion(_q3);_v.x+=x0;_v.y+=y0;_v.z+=z0;_q.premultiply(_q3);
      if(i===BI.head)this.head.copy(_v);if(i===F[0])this.foot[0].copy(_v);if(i===F[1])this.foot[1].copy(_v);if(i===BI['wrist.L'])this.handP[0].copy(_v);if(i===BI['wrist.R'])this.handP[1].copy(_v);
      const x=_q.x,y=_q.y,z=_q.z,w=_q.w,a=J[i][0],b=J[i][1],c=J[i][2];
      const m0=(1-2*(y*y+z*z))*sz,m1=2*(x*y+w*z)*sz,m2=2*(x*z-w*y)*sz,m4=2*(x*y-w*z)*sz,m5=(1-2*(x*x+z*z))*sz,m6=2*(y*z+w*x)*sz,m8=2*(x*z+w*y)*sz,m9=2*(y*z-w*x)*sz,m10=(1-2*(x*x+y*y))*sz;
      M[o]=m0;M[o+1]=m1;M[o+2]=m2;M[o+3]=0;M[o+4]=m4;M[o+5]=m5;M[o+6]=m6;M[o+7]=0;M[o+8]=m8;M[o+9]=m9;M[o+10]=m10;M[o+11]=0;M[o+12]=_v.x-(m0*a+m4*b+m8*c);M[o+13]=_v.y-(m1*a+m5*b+m9*c);M[o+14]=_v.z-(m2*a+m6*b+m10*c);M[o+15]=1}
    this.skel.boneTexture.needsUpdate=true;this.u.uFl.value.set(this.t,Math.min(1,this.sp/6+.05),0)}
  /** moves the finished pose (the eyes decide where the body hangs) */
  shift(x,y,z){const M=this.skel.boneMatrices;for(let i=0;i<NB;i++){M[i*16+12]+=x;M[i*16+13]+=y;M[i*16+14]+=z}}
  /** replays store the finished pose */
  snap(){return Float32Array.from(this.skel.boneMatrices)}
  unsnap(m){this.skel.boneMatrices.set(m);this.skel.boneTexture.needsUpdate=true}
}
// left <-> right for clips recorded with the other foot
function mirror(a){const sw=(i,j)=>{for(let k=0;k<4;k++){const t=a[i*4+k];a[i*4+k]=a[j*4+k];a[j*4+k]=t}};MO.src.forEach((n,i)=>{if(n.startsWith('Left'))sw(i,SI['Right'+n.slice(4)])});for(let i=0;i<NS;i++){a[i*4+1]*=-1;a[i*4+2]*=-1}}

// ---------- looks: skin, hair, build
export const SKINS=[0xe2b196,0xd29c7c,0xbd8460,0x96613f,0x6b4229,0x4a2c1b,0xdcab88];
export function makeLook(rnd,tone){const t=tone??[0,0,1,1,2,3,4,5][rnd()*8|0],light=[0,1,2,3,4],dark=[5,6,7,8],jp=t===6,b=jp?[9,9,0,1,3][rnd()*5|0]:t>=3?dark[rnd()*4|0]:light[rnd()*5|0];
  const hc=jp?[0x0c0a09,0x0c0a09,0x14100d,0x2a1c14,0x4a3220][rnd()*5|0]:t<2?[0x17100b,0x2a1a10,0x4b3018,0x7a5528,0xa8854a][rnd()*5|0]:0x0b0806;
  return{body:b,skin:SKINS[t],size:.985+rnd()*.05,hair:[1,1,2,2,2,3][rnd()*6|0],curly:jp?rnd()<.08:t>=3||rnd()<.2,hairC:hc,beard:rnd()<(jp?.12:.35)?.75:rnd()*(jp?.18:.35),brow:.8+rnd()*.2,boot:[0x111111,0xf4f4f0,0xe8481c,0xd6f01c,0x18b4e8,0xe81c6a][rnd()*6|0],boot2:[0xffffff,0x111111][rnd()*2|0]}}
