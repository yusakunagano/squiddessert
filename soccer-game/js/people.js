// Footballers: one skinned mesh per man (three levels of detail), dressed by a shader, moved by motion capture + procedural layers.
import * as T from '../lib/three.module.min.js';
import {NOISE} from './glsl.js';
import {tailor,HEM} from './cloth.js';

const unpack=s=>{const b=atob(s),a=new Uint8Array(b.length);for(let i=0;i<b.length;i++)a[i]=b.charCodeAt(i);return a.buffer};
const PM=window.PEOPLE.meta,PB=unpack(window.PEOPLE.bin);window.PEOPLE.bin=null;
const TA={int16:Int16Array,int8:Int8Array,uint8:Uint8Array,uint16:Uint16Array};
const arr=n=>{const[o,l,t]=PM.idx[n];return new TA[t](PB,o,l)};
const MO=window.MOTION,MB=unpack(MO.bin);MO.bin=null;
export const VIEW={eye:false,tv:false}; // whether the player looks out of the eyes of his man or over his shoulder
export const NBODY=PM.J.length;
const BI={};PM.bones.forEach((b,i)=>BI[b]=i);const NB=PM.bones.length,PAR=PM.par;
const NS=MO.src.length,SI={};MO.src.forEach((s,i)=>SI[s]=i);
// which mocap joint drives which bone
const DRIVE=PM.bones.map(b=>{const m=/^(.+)\.([LR])$/.exec(b);if(!m)return SI[{root:'Hips',spine03:'LowerBack',spine02:'Spine',spine01:'Spine1',neck01:'Neck1',head:'Head',jaw:'Head'}[b]];
  if(m[1]==='eye')return SI.Head;const s=m[2]==='L'?'Left':'Right';
  return SI[s+{clavicle:'Shoulder',shoulder01:'Shoulder',upperarm01:'Arm',upperarm02:'Arm',lowerarm01:'ForeArm',lowerarm02:'ForeArm',wrist:'Hand',upperleg01:'UpLeg',upperleg02:'UpLeg',lowerleg01:'Leg',foot:'Foot'}[m[1]]]});
const CLIPS={};for(const k in MO.clips){const c=MO.clips[k];CLIPS[k]={...c,q:new Int16Array(MB,c.o,c.n*NS*4),h:new Int16Array(MB,c.o+c.n*NS*8,c.n)}}
CLIPS.jump.peak=(()=>{let b=0;CLIPS.jump.h.forEach((v,i)=>{if(v>CLIPS.jump.h[b])b=i});return b/(CLIPS.jump.n-1)*CLIPS.jump.T})();
// every gait counts its phase from the same moment of the stride (left foot foremost), or two blended gaits cancel each other out
{const ahead=(c,i,s)=>{let z=0;for(const n of['UpLeg','Leg']){const o=(i*MO.src.length+MO.src.indexOf(s+n))*4,x=c.q[o]/32767,y=c.q[o+1]/32767,w=c.q[o+3]/32767,zz=c.q[o+2]/32767;z-=2*(y*zz+w*x)}return z};
  for(const k of['walk','jog','run','fast','sprint']){const c=CLIPS[k];let a=0,b=0;for(let i=0;i<c.n;i++){const d=ahead(c,i,'Left')-ahead(c,i,'Right'),t=i/c.n*2*Math.PI;a+=d*Math.cos(t);b+=d*Math.sin(t)}c.p0=((Math.atan2(b,a)/2/Math.PI)+1)%1}}
export {CLIPS};

// ---------- textures shared by everybody
const loader=(u,srgb)=>{const t=new T.Texture(),im=new Image();im.onload=()=>{t.image=im;t.needsUpdate=true};if(srgb)t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;im.src=u;return t};
const TX={headC:loader(PEOPLE.tex.headC),headN:loader(PEOPLE.tex.headN),maskA:loader(PEOPLE.tex.maskA),maskB:loader(PEOPLE.tex.maskB),bodyC:loader(PEOPLE.tex.bodyC),bodyN:loader(PEOPLE.tex.bodyN),eye:loader(PEOPLE.tex.eye,true)};

// ---------- geometry
const attr=(a,n,norm)=>new T.BufferAttribute(a,n,norm);
const RQ=arr('ref'),RF_=Float32Array.from(RQ,v=>v*PM.scale/32767),TL=tailor(RF_,arr('pt'),['I0','I1','I2'].map(arr),arr('si'),arr('sw'),BI,[PM.ref.sh,PM.ref.el]);
const more=(a,k,T)=>{const o=new T(TL.N*k);o.set(a);return o},refAll=(()=>{const o=more(RQ,3,Int16Array),f=TL.fit(RF_).p;for(let i=RQ.length;i<o.length;i++)o[i]=Math.round(f[i]*32767/PM.scale);TL.cols.forEach(([v,t,s],j)=>{if(s)return;const i=(RQ.length/3+j)*3;o[i]=Math.round(RQ[v*3]*(1+.22*t))});return o})();
const shared={ref:attr(refAll,3,true),uv:attr(more(arr('uv'),2,Uint16Array),2,true),si:attr(TL.si,4),sw:attr(TL.sw,4,true),pt:attr(TL.pt,2)};
const idx=TL.I.map(a=>attr(a,1));
const geoCache={};
function geos(k){if(geoCache[k])return geoCache[k];
  const f=a=>{const o=new Float32Array(a.length);for(let i=0;i<a.length;i++)o[i]=a[i]*PM.scale/32767;return o};
  const F=TL.fit(f(arr('P'+k)),PM.J[k][BI['upperleg01.L']][1]/PM.ref.hip,arr('N'+k),[PM.J[k][BI['upperarm01.L']],PM.J[k][BI['lowerarm01.L']]]);
  // a boot is low and narrow over the toes
  {const pt=arr('pt'),s=PM.ht[k]/1.79;for(let i=0;i<pt.length/2;i++)if(pt[i*2]===5){const c=PM.J[k][BI[F.p[i*3]>0?'foot.L':'foot.R']],x=(F.p[i*3]-c[0])/s,y=(F.p[i*3+1]-c[1])/s,z=(F.p[i*3+2]-c[2])/s;if(y>.07)continue;const u=1-sst(.03,.07,y),t=sst(.02,.19,z);F.p[i*3]=c[0]+s*x*(1-(.10+.07*t)*u);F.p[i*3+1]=c[1]+s*(-.088+(y+.088)*(1-.40*t*u));F.p[i*3+2]=c[2]+s*(z-.010*t*u)}}
  const P=attr(F.p,3),N=attr(F.n,3,true);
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
const v3=a=>'vec3('+a.map(x=>x.toFixed(4)).join(',')+')',RF=PM.ref,FAX=(()=>{const d=RF.wr.map((x,i)=>x-RF.el[i]),l=Math.hypot(...d);return d.map(x=>x/l)})();
const KY=HEM-.02,KS=.865; // the shirt's texture: from the hem to the neck
export const WET={value:0},SKIN={value:1}; // rain on cloth and skin; how much light skin throws back under this sky
function material(u){const m=new T.MeshStandardMaterial({roughness:.6,envMapIntensity:.8});m.userData.u=u;
  m.onBeforeCompile=s=>{Object.assign(s.uniforms,u);
    s.vertexShader=`attribute vec3 aRef;attribute vec2 aPt;uniform mat3 uHB;uniform vec3 uHand;varying vec2 vHn;varying vec3 vR;varying vec2 vPt;varying vec2 vUv2;varying float vPart;varying vec3 vRN;uniform vec4 uHair,uArm,uGear;uniform vec3 uFl;
// a hand in its own space (x away from the thumb, y back of the hand, z along the fingers): the fingers close towards the palm, the wrist slims into the arm
vec3 hand_(vec3 l,float c,out float an){float t=smoothstep(-.040,-.050,l.x)*smoothstep(.030,.060,l.z);float z0=.068-.10*max(l.x-.012,0.),L=.090,s=clamp(l.z-z0,0.,L)*(1.-t),B=.058,b=min(s,B);float C=c*(1.+l.x*6.),k=C/B+1e-4;an=k*b;vec3 o=l;
 float f=.62+.38*smoothstep(-.060,.035,l.z);o.xy*=f;o.x*=1.-.12*s/L;
 if(s>0.){float y=o.y,e=l.z-z0-b;o.y=-(1.-cos(an))/k+y*cos(an)-e*sin(an);o.z=z0+sin(an)/k+y*sin(an)+e*cos(an);}
 float q=t*min(c,1.6)*clamp((l.z-.030)/.07,0.,1.);o.x+=.013*q;o.y-=.017*q;o.z-=.004*q;return o;}
`+s.vertexShader.replace('#include <beginnormal_vertex>',`#include <beginnormal_vertex>
vec3 hD_=vec3(0.);vHn=vec2(0.,1.);if(aPt.x>3.5&&aPt.x<4.5&&uHand.z>0.){bool rt=position.x<0.;vec3 l=aRef*2.2;if(rt)l.x=-l.x;float an;vec3 d=(hand_(l,rt?uHand.y:uHand.x,an)-l)*uHand.z;hD_=uHB*d;vec3 n=objectNormal;if(rt){hD_.x=-hD_.x;n.x=-n.x;}n=n*uHB;vHn=vec2(n.y,rt?-1.:1.);n.yz=vec2(n.y*cos(an)-n.z*sin(an),n.z*cos(an)+n.y*sin(an));n=uHB*n;if(rt)n.x=-n.x;objectNormal=n;}`).replace('#include <begin_vertex>',`#include <begin_vertex>
transformed+=hD_;
if(aPt.x<.5&&aRef.y*2.2<.95&&abs(aRef.x)*2.2<.40){float y_=aRef.y*2.2,k_=1.-uGear.x;transformed+=normal*k_*(.0085*exp(-pow((y_-${RF.knee.toFixed(3)}+.155)/.075,2.))*(.55-.75*normal.z)+.0070*exp(-pow((y_-${RF.knee.toFixed(3)}-.20)/.11,2.)));}
vR=aRef*2.2;vPart=aPt.x;vPt=vec2(aPt.y/255.,0.);vUv2=uv;vRN=normal;
if(aPt.x>.5&&aPt.x<1.5)transformed+=normal*uHair.w*vPt.x*${TOPF('vR.y')}*(.62+.25*sin(aRef.x*70.)*sin(aRef.z*60.+aRef.y*50.));
if(aPt.x<.5&&abs(vR.x)>.21&&vR.y>1.04)transformed+=normal*uArm.w*.0045;if(aPt.x<.5&&abs(vR.x)<.40&&vR.y<.95)transformed+=normal*uGear.x*.017*smoothstep(.10,.22,vR.y);
if(aPt.x<.5)transformed-=normal*.016*smoothstep(.045,.075,abs(vR.x))*step(abs(vR.x),.2)*smoothstep(${(RF.neck[1]+.03).toFixed(3)},${(RF.neck[1]-.01).toFixed(3)},vR.y)*step(${(RF.neck[1]-.14).toFixed(3)},vR.y);
if(aPt.x>1.5&&aPt.x<2.5){ // cloth lies on the shoulder and falls from it
 vec3 q_=vec3(abs(vR.x),vR.yz)-${v3(RF.sh)};float g_=exp(-dot(q_,q_)*85.);transformed-=normal*g_*.004;}
if(aPt.x>2.5&&aPt.x<3.5)transformed+=normal*vec3(1.,0.,1.)*(.003*smoothstep(.775,.690,vR.y)-.006*smoothstep(.90,.84,vR.y)*smoothstep(.74,.80,vR.y)); // the legs of the shorts hang straight and open at the hem
if(aPt.x>1.5&&aPt.x<3.5){float lo=aPt.x<2.5?smoothstep(${(RF.neck[1]-.12).toFixed(3)},${(RF.hip-.02).toFixed(3)},vR.y):max(smoothstep(1.0,.68,vR.y),smoothstep(.79,.87,vR.y));
 float a=sin(vR.y*21.+vR.x*9.+uFl.x*11.)*.6+sin(vR.y*13.-vR.z*17.+uFl.x*17.)*.4;transformed+=normal*(a*lo*.013*uFl.y);transformed.z-=lo*lo*.018*uFl.y;}`);
    // what the shirt covers of the shorts is drawn a little further off, so that a raised thigh never pushes them through the cloth
    s.vertexShader=s.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
if(aPt.x>2.5&&aPt.x<3.5){vec4 b_=projectionMatrix*vec4(mvPosition.xyz-vec3(0.,0.,.09*smoothstep(${(HEM-.035).toFixed(3)},${(HEM+.01).toFixed(3)},vR.y)),1.);gl_Position.z=b_.z/b_.w*gl_Position.w;}`);
    s.fragmentShader=`varying vec3 vR;varying vec2 vPt;varying vec2 vUv2;varying float vPart;varying vec3 vRN;
uniform vec3 uSkin,uHairC,uShort,uShort2,uSock,uSock2,uBoot,uBoot2,uGlove;uniform vec4 uHair,uArm,uGear;uniform vec3 uFace;uniform float uWet,uSkinK,uFar,uFade;uniform sampler2D tKit,tHC,tHN,tMA,tMB,tBC;uniform float uSelf;uniform vec3 uFl;
${NOISE}
float part_;float sk_;float cl_;varying vec2 vHn;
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
  if(q.x>.21&&vR.y>1.04){vec3 k_=vec3(q.x*46.,q.y*15.,q.z*46.);float v_=1.-abs(n3(k_)*2.-1.);v_=v_*v_*v_;v_*=v_;bmp_+=v_*.0005*near_;c*=mix(vec3(1.),vec3(.95,.985,1.01),v_*.35);}
  // long sleeves under or instead of the short ones, trousers for everybody who is not playing, tape round a wrist
  vec3 wa=q-${v3(RF.wr)};float wd=dot(wa,${v3(FAX)});
  if(q.x>.21&&vR.y>1.04){if(uArm.w>.5){c=uArm.rgb;sk_=0.;cl_=1.;float f=n3(vec3(vR.x*30.,vR.y*46.,vR.z*30.));c*=.84+.26*f;bmp_=f*.004;rough_=.82;}
   float tp=step(.5,uGear.y)*step(vR.x>0.?.5:1.5,uGear.y);if(tp>.5&&wd<-.012&&wd>-.058){c=vec3(.80,.80,.78)*(.86+.2*n3(vR*vec3(90.,240.,90.)));sk_=0.;cl_=1.;rough_=.9;bmp_=.0012*step(.5,fract(wd*110.));}}
  if(uGear.x>.5&&q.x<.40&&vR.y<.96){c=uShort*(.80+.3*n3(vec3(vR.x*16.,vR.y*9.,vR.z*16.)));sk_=0.;cl_=1.;rough_=.85;bmp_=.010*n3(vec3(vR.x*14.,vR.y*11.,vR.z*14.));}
 }else if(part_<1.5){
  vec3 b=texture2D(tHC,vUv2).rgb,A=texture2D(tMA,vUv2).rgb,B=texture2D(tMB,vUv2).rgb;sk_=1.;
  if(vUv2.x>.975&&(vUv2.y>.975||vUv2.y<.025))c=vec3(.03,.004,.004);else{
  c=uSkin*mix(vec3(dot(b,vec3(.333))),b,.62)*1.24;float mo_=n3(vR*42.)*.6+n3(vR*95.)*.4;c*=mix(vec3(1.),mix(vec3(1.10,.93,.90),vec3(.94,1.,1.02),mo_),.9);c*=1.-.025*smoothstep(.62,.80,n3(vR*380.))*near_;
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
  if(cy>0.&&col<.75)discard;if(sl&&al>.86)discard;
  bool back=vRN.z<0.;float uKY=${KY.toFixed(4)};vec2 k=vec2(vR.x/.84+.5,(vR.y-uKY)/${KS.toFixed(3)});if(back)k.x=1.-k.x;k.x=clamp(k.x,.004,.996)*.5+(back?.5:0.);
  c=texture2D(tKit,k).rgb;float edge=sl?al-.755:-1.;c=mix(c,uSock2,step(0.,edge));if(uGear.z>.5&&sl&&vR.x>0.&&al>.30&&al<.56){float b_=(al-.30)/.26;c=mix(vec3(.80,.62,.03),vec3(.62,.02,.03),step(.33,b_)*step(b_,.67));}{float rim=max(-cy,(col-.75)*.079);c=mix(c,uSock2,smoothstep(.0125,.0110,rim)*step(abs(vR.x),.13));c*=1.-.30*smoothstep(.0035,.0,abs(rim-.0135))*near_;}
  float hem=sl?.80-al:(vR.y-${(HEM-.004).toFixed(3)})*1.4;c*=.72+.28*smoothstep(0.,.012,hem);
  // folds
  float lo=smoothstep(${(RF.neck[1]-.10).toFixed(3)},${(RF.hip+.06).toFixed(3)},vR.y);
  vec3 wq=vR+.05*vec3(n3(vR*9.),n3(vR*9.+4.),n3(vR*9.+8.))+vec3(0.,uFl.x*.004,0.);float side_=abs(vR.x);
  float w1=n3(vec3(wq.x*8.+side_*7.,wq.y*13.-side_*16.,wq.z*8.+3.)),w2=n3(vec3(wq.x*24.,wq.y*9.+side_*10.,wq.z*22.)),w3=n3(vec3(wq.x*30.,wq.y*5.,wq.z*30.));
  float f1=1.-sqrt(pow(w1*2.-1.,2.)+.030),f2=1.-sqrt(pow(w2*2.-1.,2.)+.045);f1*=f1;f2*=f2;float arm_=sl?1.:0.;
  // cloth hangs: long soft pleats that open towards the hem, and a bunch of short ones over the waist
  float pl=n3(vec3(atan(wq.z-.02,wq.x)*4.2+w1*.9,wq.y*2.6,2.+uFl.x*.12)),wb=exp(-pow((vR.y-1.02)/.07,2.));float pf=smoothstep(.30,.70,pl);
  bmp_=(f1*.0044*(.30+.9*lo)+f2*.0018*(.35+lo)+(sl?0.:pf*.0070*lo)+n3(vec3(wq.x*9.,wq.y*44.,wq.z*9.))*.0030*wb)*smoothstep(.016,.004,fw)+w3*.0025*lo;
  c*=.76+.14*w1+.16*f1*(.4+lo*.6)+.06*f2+(sl?0.:(pf-.5)*.24*lo);c*=1.-(sl?0.:.20*smoothstep(.135,.20,side_)*smoothstep(1.42,1.25,vR.y));
  vec2 h=vR.xy*2400.;c*=1.-.16*smoothstep(.0012,.0003,fw)*step(.0,sin(h.x)*sin(h.y));cl_=1.;rough_=.78;c=mix(c,c*.62,uWet*.7);
 }else if(part_<3.5){ // shorts
  if(vR.y<.640||vR.y>.925)discard;c=uShort;float side=smoothstep(.030,.026,abs(vR.z-.02))*step(.11,abs(vR.x));c=mix(c,uShort2,side);c*=.72+.28*smoothstep(.640,.648,vR.y);c=mix(c,uShort2,smoothstep(.708,.707,vR.y)*.0);
  float w1=n3(vec3(vR.x*13.,vR.y*7.,vR.z*13.)),w2=n3(vR*vec3(24.,18.,24.));bmp_=abs(w1-.5)*.026+abs(w2-.5)*.010;c*=.88+.22*smoothstep(0.,.3,abs(w1-.5)+.2*abs(w2-.5));c*=1.-.35*smoothstep(.05,.0,abs(vR.x))*smoothstep(.95,.70,vR.y);c*=1.-.42*smoothstep(${HEM.toFixed(3)}-.060,${HEM.toFixed(3)},vR.y);cl_=1.;rough_=.75;c=mix(c,c*.62,uWet*.7);
 }else if(part_<4.5){
  if(uGlove.r>=0.){c=uGlove*(.85+.2*n3(vR*90.));float palm=step(vR.y,-.006);c=mix(c,vec3(.75),palm*.6);if(vR.z<-.01)c=vec3(.03);rough_=.7;}
  else{float hx=vR.x*vHn.y;c=uSkin*(.90+.16*n3(vR*70.));sk_=1.;float up=smoothstep(-.2,.45,vHn.x);
   c*=mix(vec3(1.),vec3(1.09,.88,.84),smoothstep(.115,.150,vR.z)*.8+(1.-up)*.45);
   // knuckles, creases, tendons, nails
   float kn=exp(-pow((vR.z-.074)/.010,2.));c*=mix(vec3(1.),vec3(1.08,.88,.84),kn*up*.6);float cr=0.;for(int i=0;i<2;i++){float d=vR.z-(i==0?.100:.124)+.35*max(hx-.012,0.);cr+=exp(-d*d*90000.)+.6*exp(-(d-.0035)*(d-.0035)*160000.);}c*=1.-.20*cr*up;
   float td=sin((hx+.003)*172.*(1.-vR.z*2.2));bmp_+=(.0011*smoothstep(.2,1.,td)*smoothstep(.02,.045,vR.z)*smoothstep(.085,.065,vR.z)-.0007*cr)*up;
   for(int i=0;i<5;i++){vec3 n=i==0?vec3(-.0310,.1500,.0060):i==1?vec3(-.0130,.1580,.0062):i==2?vec3(.0075,.1500,.0060):i==3?vec3(.0310,.1300,.0050):vec3(-.0590,.0960,.0075);vec2 e=(vec2(hx,vR.z)-n.xy)/vec2(n.z,.0095);float d=dot(e,e);if(up>.3&&d<1.3){float a=smoothstep(1.15,.85,d);c=mix(c,uSkin*vec3(1.10,.98,.94)+vec3(.05,.035,.03),a*.8);c*=1.-.25*smoothstep(.75,1.,d)*smoothstep(1.3,1.05,d);rough_=mix(rough_,.25,a);}}}
 }else{ // boots: leather, laces, sole, studs' shadow; the sock carries on above the collar
  float col=vR.y-.030-.020*smoothstep(.03,-.05,vR.z);
  if(col>0.){c=uSock*(.92+.08*sin(vR.y*900.)*near_);cl_=1.;rough_=.92;}
  else{c=uBoot;float sw=smoothstep(.007,.004,abs(vR.y+.030-.35*(vR.z-.03)-.25*pow(max(vR.z-.03,0.),1.5)))*step(.018,abs(vR.x))*step(-.02,vR.z)*step(vR.z,.12);c=mix(c,uBoot2,sw);
   float la=smoothstep(.016,.013,abs(vR.x))*step(.03,vR.z)*step(vR.z,.115)*step(-.045,vR.y);c=mix(c,mix(uBoot*.6,uBoot2,step(.0,sin(vR.z*420.))),la);if(vR.y<-.068)c=mix(uBoot2,vec3(.08),.5);if(vR.y<-.082)c=vec3(.03);c*=.55+.45*smoothstep(-.004,-.012,col);rough_=.34;bmp_=.0012*n3(vR*260.)*near_;}
  c=mix(c,vec3(.05,.09,.02),.45*smoothstep(-.055,-.088,vR.y)*n3(vR*60.));
 }
 if(uFade<1.&&uFade<fract(52.98*fract(dot(floor(gl_FragCoord.xy),vec2(.0671,.00584))))+.02)discard; // he stands in front of the lens
 if(uSelf>.5&&(part_>.5&&part_<1.5||part_<.5&&vR.y>${(RF.neck[1]-.10).toFixed(3)}&&abs(vR.x)<.16||part_<3.5&&length(vViewPosition)<(part_<.5&&vR.y>1.04?.14:part_>1.5&&part_<2.5&&abs(vR.x)>.215?.27:uSelf>1.5?(part_<.5?.18:.46):.55)))discard;
 // dyed cloth is never as loud as paint; mud and grass stay on whoever went down
 if(cl_>.5||part_>4.5){float l_=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(l_),c,.92);c=c*.92+.008;c*=1.-.17*smoothstep(.45,1.,l_);}
 if(uFl.z>.01&&part_<5.5&&!(part_>.5&&part_<1.5)&&!(part_>3.5&&part_<4.5)){float rg=part_<.5?(vR.y<.95?.85:.35):part_<2.5?.55*smoothstep(1.25,.95,vR.y):1.;float dn=n3(vR*vec3(8.,6.,8.)+3.)*.55+n3(vR*33.)*.30+n3(vR*120.)*.15;float dm=smoothstep(1.02-uFl.z*.62,1.20-uFl.z*.55,dn+.22*rg)*rg;c=mix(c,mix(vec3(.085,.060,.030),vec3(.065,.085,.022),n3(vR*5.+9.)),dm*.72);}
 if(sk_>0.){c*=mix(vec3(1.),vec3(.95,.865,.79),sk_*smoothstep(.10,.45,uSkin.g));c*=mix(1.,uSkinK,sk_);}if(!gl_FrontFacing)c*=.35;
 diffuseColor.rgb=c;`)
    .replace('#include <roughnessmap_fragment>',`float roughnessFactor=rough_;if(sk_>.5){float sw=n3(vR*55.)*.6+n3(vR*170.)*.4;roughnessFactor=mix(.56,.27,smoothstep(.42,.72,sw)*(.62+.38*uWet));}`)
    .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
 if(sk_>.5&&part_<1.5)bmp_+=(n3(vR*520.)*.0006+n3(vR*230.)*.0006)*near_*(part_>.5?.5:.38);
 normal=bumpN(normal,-vViewPosition,bmp_);`)
    .replace('#include <opaque_fragment>','#include <opaque_fragment>\ngl_FragColor.a=uFar;').replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
 reflectedLight.indirectDiffuse*=1.+.75*sk_;
 if(sk_>.3){float lum=dot(reflectedLight.directDiffuse,vec3(.333))/(dot(diffuseColor.rgb,vec3(.333))+.02);float t=smoothstep(.0,.12,lum)*(1.-smoothstep(.12,.5,lum));reflectedLight.directDiffuse+=diffuseColor.rgb*vec3(.08,.02,.01)*t*sk_;}
 if(cl_>.5){float nv=saturate(dot(normal,normalize(vViewPosition)));reflectedLight.indirectDiffuse+=diffuseColor.rgb*.35*pow(1.-nv,3.);}`);
  };m.customProgramCacheKey=()=>'man1';return m}
const eyeMat=new T.MeshPhysicalMaterial({map:TX.eye,color:new T.Color(.60,.57,.55),roughness:.1,clearcoat:1,clearcoatRoughness:.04,envMapIntensity:1.2});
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
   float sheen=.75+.5*c2_;diffuseColor.rgb=uHairC*(.22+.95*vL.x)*(.7+.55*r*(1.-smoothstep(.6,1.4,px))+.27*smoothstep(.6,1.4,px))*sheen;`).replace('#include <lights_fragment_end>','#include <lights_fragment_end>\nreflectedLight.indirectSpecular*=.20;reflectedLight.directSpecular*=.55;')};m.customProgramCacheKey=()=>'hair2';return m}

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
  const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;
  // phones allow only so much canvas memory in all: as soon as the picture is on the graphics card the drawing is thrown away
  t.onUpdate=()=>{t.onUpdate=null;c.width=c.height=0};return t}

const _m1=new T.Matrix4(),_m2=new T.Matrix4(),mix3=(a,b,t)=>a+(b-a)*t;const _ik=Array.from({length:9},()=>new T.Vector3()),adf=(a,b)=>{let d=(a-b)%(2*Math.PI);if(d>Math.PI)d-=2*Math.PI;if(d<-Math.PI)d+=2*Math.PI;return d};
// ---------- quaternion helpers on flat arrays
const _v=new T.Vector3(),_v2=new T.Vector3(),_v3=new T.Vector3(),_q=new T.Quaternion(),_q2=new T.Quaternion(),_q3=new T.Quaternion(),_e=new T.Euler();
const clamp=(x,a,b)=>x<a?a:x>b?b:x,sst=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)};
const quat=(x,y,z,o='YXZ')=>new T.Quaternion().setFromEuler(new T.Euler(x,y,z,o));
/** adds clip c at time t (seconds) with weight w into acc (nlerp, hemisphere of the first pose) */
function sample(c,t,w,acc,H){let f=t/c.T*(c.loop?c.n:c.n-1);let i,j;if(c.loop){f=((f%c.n)+c.n)%c.n;i=f|0;j=(i+1)%c.n}else{f=clamp(f,0,c.n-1.001);i=f|0;j=i+1}const a=(1-f%1)*w/32767,b=(f%1)*w/32767,q=c.q;
  for(let s=0;s<NS;s++){const o=s*4,p=i*NS*4+o,r=j*NS*4+o;let x=q[p]*a+q[r]*b,y=q[p+1]*a+q[r+1]*b,z=q[p+2]*a+q[r+2]*b,v=q[p+3]*a+q[r+3]*b;if(x*acc[o]+y*acc[o+1]+z*acc[o+2]+v*acc[o+3]<0){x=-x;y=-y;z=-z;v=-v}acc[o]+=x;acc[o+1]+=y;acc[o+2]+=z;acc[o+3]+=v}
  return H+(c.h[i]*a+c.h[j]*b)*32767/8000}
const LEG=.89*1.03,STANCE=[[-.90,.10,0,.08,.09],[-.75,.42,0,.35,.05],[-.40,.96,.30,.78,.13]];

/** the left hand of body k: its axes in the space of the model */
const handB={},handBase=k=>handB[k]??=(()=>{const w=PM.J[k][BI['wrist.L']],l=PM.J[k][BI['lowerarm02.L']],z=new T.Vector3(w[0]-l[0],w[1]-l[1],w[2]-l[2]).normalize(),y=new T.Vector3(.75,.55,-.25);y.addScaledVector(z,-y.dot(z)).normalize();const x=y.clone().cross(z);return new T.Matrix3().set(x.x,y.x,z.x,x.y,y.y,z.y,x.z,y.z,z.z)})();
/** a man of flesh for a card: his own hair, beard, boots and height */
export function lookOf(d,L){if(d.look)Object.assign(L,d.look);if(d.h)L.size=d.h/100/PM.ht[L.body];return L}
const FLOW=x=>({x,vr:0,d:0,dv:0}),melt=(F,x,dt,am,w)=>{const v=(x-F.x)/dt,m=am*dt;F.x=x;F.vr+=clamp(v-F.vr,-m,m);const d0=F.d-(v-F.vr)*dt,u=F.dv+w*d0,E=Math.exp(-w*dt);F.d=(d0+u*dt)*E;F.dv=(F.dv-w*u*dt)*E;return F.d};
// for every joint: how hard it can be speeded up (rad/s2), how fast it turns at most (rad/s), how soon an offset melts
const JL=MO.src.map(n=>n==='Hips'?[110,14,17]:/UpLeg/.test(n)?[300,18,20]:/Leg|Foot/.test(n)?[420,26,22]:/Hand|ForeArm/.test(n)?[230,20,17]:/Arm/.test(n)?[170,16,16]:/Shoulder/.test(n)?[90,10,16]:[80,9,15]);
export class Man{
  constructor(scene,look,o={}){this.o=o;this.scene=scene;this.k=look.body;this.J=PM.J[this.k];this.look=look;const G=geos(this.k);
    this.size=look.size||1;const col=(c)=>({value:new T.Color(c)});
    this.u={uSkin:col(look.skin),uHairC:col(look.hairC),uHair:{value:new T.Vector4(look.hair===0?.25:1,look.curly?1:0,0,[.0015,.007,.014,.030,.045][look.hair??2])},uFace:{value:new T.Vector3(look.brow??.9,look.beard??.12,0)},
      uShort:col(0xffffff),uShort2:col(0),uSock:col(0xffffff),uSock2:col(0),uBoot:col(look.boot??0x111111),uBoot2:col(look.boot2??0xffffff),uGlove:{value:new T.Color(-1,-1,-1)},uFl:{value:new T.Vector3()},uHand:{value:new T.Vector3(.8,.8,PM.ht[look.body]/1.79*.98)},uHB:{value:handBase(look.body)},uArm:{value:new T.Vector4(0,0,0,0)},uGear:{value:new T.Vector4(0,look.tape||0,look.cap?1:0,0)},uWet:WET,uFade:{value:1},uSkinK:SKIN,uFar:{value:0},uSelf:{value:o.self?1:0},
      tKit:{value:null},tHC:{value:TX.headC},tHN:{value:TX.headN},tMA:{value:TX.maskA},tMB:{value:TX.maskB},tBC:{value:TX.bodyC}};
    this.mat=material(this.u);this.mat.side=T.DoubleSide;this.mat.shadowSide=T.DoubleSide;
    this.tex=new Float32Array(NB*16);this.bones=PM.bones.map(()=>new T.Bone());this.skel=new T.Skeleton(this.bones,this.bones.map(()=>new T.Matrix4()));this.skel.update=()=>{};this.skel.computeBoneTexture();
    const mk=(g,m)=>{const s=new T.SkinnedMesh(g,m);s.bindMode='detached';s.bind(this.skel,new T.Matrix4());s.frustumCulled=false;s.matrixAutoUpdate=false;s.castShadow=true;s.receiveShadow=true;scene.add(s);return s};
    this.lod=G.g.map(g=>mk(g,this.mat));this.eyes=mk(G.e,eyeMat);this.eyes.castShadow=false;this.hair=null;if((look.hair??2)>0&&!o.self){this.hair=mk(shells(this.k),hairMat(this.u));this.hair.castShadow=false}
    this.acc=new Float32Array(NS*4);this.Q=new Float32Array(NS*4);this.P=new Float32Array(NB*3);this.BQ=PM.bones.map(()=>new T.Quaternion());
    this.pos=new T.Vector3();this.yaw=0;this.ph=Math.random();this.sp=0;this.ss=0;this.act=null;this.actW=0;this.t=Math.random()*10;
    this.crouch=0;this.stance=0;this.arms=0;this.hipYaw=0;this.lean=0;this.bank=0;this.look_=0;this.lookP=0;this.roll=quat(0,0,0);this.lift=0;this.reach=null;this.reachW=0;this.slide=0;this.hold=0;
    this.head=new T.Vector3();this.foot=[new T.Vector3(),new T.Vector3()];this.handP=[new T.Vector3(),new T.Vector3()];this.setLod(0)}
  dress(k,num,name,gk){const u=this.u;if(u.tKit.value)u.tKit.value.dispose();u.tKit.value=kitTexture(k,num,name,this.o.big?1024:this.o.small?256:512);u.uShort.value.set(k.s);u.uShort2.value.set(k.s2??k.b);u.uSock.value.set(k.k);u.uSock2.value.set(k.k2??k.b);if(gk)u.uGlove.value.set(k.glove??0xf2f2f2);else u.uGlove.value.setRGB(-1,-1,-1)}
  /** long sleeves of this colour (or null); trousers for everybody who does not play */
  gear(sleeve,trousers){if(sleeve!==null&&sleeve!==undefined){const c=new T.Color(sleeve);this.u.uArm.value.set(c.r,c.g,c.b,1)}else this.u.uArm.value.w=0;this.u.uGear.value.x=trousers?1:0}
  /** the body frozen in its present pose, as plain geometry for instances */
  bake(l){const G=geos(this.k).g[l],A=G.attributes,P=A.position.array,N=A.normal.array,M=this.skel.boneMatrices,map=new Map(),p=[],n=[],rf=[],uv=[],pt=[],I=[];
    for(const v of G.index.array){let j=map.get(v);if(j===undefined){j=map.size;map.set(v,j);let x=0,y=0,z=0,a=0,b=0,c=0;const X=P[v*3],Y=P[v*3+1],Z=P[v*3+2],U=N[v*3],W=N[v*3+1],T_=N[v*3+2];for(let k=0;k<4;k++){const w=TL.sw[v*4+k]/255;if(!w)continue;const o=TL.si[v*4+k]*16;x+=w*(M[o]*X+M[o+4]*Y+M[o+8]*Z+M[o+12]);y+=w*(M[o+1]*X+M[o+5]*Y+M[o+9]*Z+M[o+13]);z+=w*(M[o+2]*X+M[o+6]*Y+M[o+10]*Z+M[o+14]);a+=w*(M[o]*U+M[o+4]*W+M[o+8]*T_);b+=w*(M[o+1]*U+M[o+5]*W+M[o+9]*T_);c+=w*(M[o+2]*U+M[o+6]*W+M[o+10]*T_)}
        const q=Math.hypot(a,b,c)||1;p.push(x,y,z);n.push(a/q,b/q,c/q);for(let d=0;d<3;d++)rf.push(A.aRef.array[v*3+d]);uv.push(A.uv.array[v*2],A.uv.array[v*2+1]);pt.push(A.aPt.array[v*2],A.aPt.array[v*2+1])}I.push(j)}
    const g=new T.BufferGeometry();g.setAttribute('position',attr(new Float32Array(p),3));g.setAttribute('normal',attr(new Float32Array(n),3));g.setAttribute('aRef',attr(new Int16Array(rf),3,true));g.setAttribute('uv',attr(new Uint16Array(uv),2,true));g.setAttribute('aPt',attr(new Uint8Array(pt),2));g.setIndex(I);return g}
  /** only the bake is wanted: the moving meshes leave the scene, material and shirt stay */
  frozen(){this.u.uHand.value.z=0;[...this.lod,this.eyes,this.hair].forEach(m=>m&&this.scene.remove(m));this.skel.dispose()}
  setLod(l){this.L=l;this.lod.forEach((m,i)=>m.visible=i===l);this.eyes.visible=l<2&&!this.o.bare;if(this.hair)this.hair.visible=l===0&&!this.o.bare}
  /** bare: the picture is taken from inside his own head, so the head is left out */
  setSelf(v){this.o.self=v;const b=this.o.bare=v&&VIEW.eye;this.u.uSelf.value=b?1:0;this.setLod(this.L)}
  hide(h){if(h){this.lod.forEach(m=>m.visible=false);this.eyes.visible=false;if(this.hair)this.hair.visible=false}else this.setLod(this.L)}
  dispose(){[...this.lod,this.eyes,this.hair].forEach(m=>m&&this.scene.remove(m));this.mat.dispose();this.skel.dispose();if(this.u.tKit.value)this.u.tKit.value.dispose()}
  play(n,o={}){this.act={c:CLIPS[n],n,t:o.from||0,rate:o.rate||1,end:o.end||CLIPS[n].T,mir:o.mir,w:o.w??1,fade:o.fade||.14,upper:o.upper}}
  /** dt seconds; sp ground speed; mv angle of the movement relative to the facing */
  animate(dt,sp,mv=0){this.t+=dt;this.dt=dt;this.drop=0;this.sp=sp;const acc=this.acc;acc.fill(0);
    this.ss+=(sp-this.ss)*Math.min(1,dt*(Math.abs(sp-this.ss)>4?30:11));const C=CLIPS,s=this.ss/this.size;let wI=0,wW=0,wJ=0,wR=0,wF=0,wS=0; // recorded gaits from standing to a flat-out sprint, each blended into the next
    if(s<1.3){wW=sst(.05,1.1,s);wI=1-wW}else if(s<3.1){wJ=(s-1.3)/1.8;wW=1-wJ}else if(s<4){wR=sst(3.1,4,s);wJ=1-wR}else if(s<5){wF=sst(4,5,s);wR=1-wF}else{wS=sst(5,7,s);wF=1-wS}
    const back=Math.cos(mv)<-.35?-1:1;const T_=wI*1.1+wW*C.walk.T+wJ*C.jog.T+wR*C.run.T+wF*C.fast.T+wS*C.sprint.T,vN=Math.max(.6,wW*C.walk.v+wJ*C.jog.v+wR*C.run.v+wF*C.fast.v+wS*C.sprint.v);
    const rate=this.rate_=s<.05?0:clamp(s/vN,.6,1.58)/T_;this.ph=(this.ph+dt*rate*back+1)%1;
    let H=0;if(wI>.001)H=sample(C.idle,this.t,wI,acc,H);if(wW>.001)H=sample(C.walk,(this.ph+C.walk.p0)*C.walk.T,wW,acc,H);if(wJ>.001)H=sample(C.jog,(this.ph+C.jog.p0)*C.jog.T,wJ,acc,H);if(wR>.001)H=sample(C.run,(this.ph+C.run.p0)*C.run.T,wR,acc,H);if(wF>.001)H=sample(C.fast,(this.ph+C.fast.p0)*C.fast.T,wF,acc,H);if(wS>.001)H=sample(C.sprint,(this.ph+C.sprint.p0)*C.sprint.T,wS,acc,H);
    const Q=this.Q;const norm=a=>{for(let i=0;i<NS*4;i+=4){const l=1/Math.hypot(a[i],a[i+1],a[i+2],a[i+3]);a[i]*=l;a[i+1]*=l;a[i+2]*=l;a[i+3]*=l}};norm(acc);Q.set(acc);
    // a footballer sprints with more knee and more elbow than the man in the recording
    const big=.10*wF+.26*wS;if(big>.01)for(const n of['LeftUpLeg','RightUpLeg','LeftArm','RightArm']){const leg=n.includes('Leg');_e.setFromQuaternion(_q.fromArray(Q,SI[n]*4),'YXZ');const a=clamp(_e.x+(leg?.10:0),-1.2,1.2)*big*(leg?1:1.6);
      for(const[b,g]of leg?[[n,1],[n.replace('Up',''),a<0?.35:1.15],[n.replace('UpLeg','Foot'),a<0?.35:1.15]]:[[n,1],[n.replace('Arm','ForeArm'),1.1],[n.replace('Arm','Hand'),1.1]]){const c=SI[b]*4;_q.fromArray(Q,c).premultiply(_q3.setFromAxisAngle(_v.set(1,0,0),a*g)).toArray(Q,c)}}
    const mulA=(names,q)=>{for(const n of names){const o=SI[n]*4;_q.fromArray(Q,o).premultiply(q).toArray(Q,o)}};
    const LOW=['Hips','LeftUpLeg','LeftLeg','LeftFoot','RightUpLeg','RightLeg','RightFoot'],UP=['Spine','Spine1','Neck1','Head','LeftShoulder','LeftArm','LeftForeArm','LeftHand','RightShoulder','RightArm','RightForeArm','RightHand'];
    // legs turn towards the way he goes, the chest stays with the ball
    let h=mv;if(back<0)h=Math.atan2(-Math.sin(mv),-Math.cos(mv));h=clamp(h,-1.25,1.25)*sst(.2,1.5,s);this.hipYaw+=(h-this.hipYaw)*Math.min(1,dt*9);
    if(Math.abs(this.hipYaw)>.01){mulA(LOW,_q2.setFromAxisAngle(_v.set(0,1,0),this.hipYaw));mulA(['LowerBack'],_q2.setFromAxisAngle(_v,this.hipYaw*.5))}
    // the recordings disagree about the trunk: one is bent far over, the next upright. It leans a little more with every gait, up to the sprint
    {const a=(-19*wF+4.5*wS+1*wR)/57.3;if(Math.abs(a)>.003){_q3.setFromAxisAngle(_v.set(1,0,0),a);mulA(UP.filter(n=>n!=='Head'&&n!=='Neck1'),_q3);mulA(['LowerBack'],_q3);mulA(['Hips'],_q3.setFromAxisAngle(_v,a*.6));mulA(['Neck1'],_q3.setFromAxisAngle(_v,a*.6));mulA(['Head'],_q3.setFromAxisAngle(_v,a*.3))}}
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
    {const f=this.fist??=.62+Math.random()*.5,w=this.palm??(sp>5.4?f+1.25:sp>1.4?f+.55:f),h=this.u.uHand.value,k=Math.min(1,dt*7);h.x+=(w*.94-h.x)*k;h.y+=(w*1.06-h.y)*k}
    if(this.trick)this.trick(this);if(this.over)this.over(this);
    this.H=this.flow(Q,H,dt);this.solve()}
  /** limbs have mass. While a movement runs as recorded nothing is changed and nothing lags; but when one movement gives way to another, a joint can only be speeded up or slowed down so fast. What is missing is kept as an offset which then melts away without a jerk in place or in speed */
  flow(Q,H,dt){const F=this.fl??={q:Float32Array.from(Q),vr:new Float32Array(NS*3),d:new Float32Array(NS*3),dv:new Float32Array(NS*3),y:FLOW(0),h:FLOW(H)};
    if(dt>.25||dt<=0){if(dt>0){F.q.set(Q);F.vr.fill(0);F.d.fill(0);F.dv.fill(0);F.h=FLOW(H)}return H}
    const hit=this.act||this.quick?1.5:1;for(let i=0;i<NS;i++){const o=i*4,j=i*3,K=JL[i];_q.fromArray(Q,o).normalize();_q2.fromArray(F.q,o).conjugate();_q.toArray(F.q,o);_q2.premultiply(_q);if(_q2.w<0)_q2.set(-_q2.x,-_q2.y,-_q2.z,-_q2.w);
      const sn=Math.hypot(_q2.x,_q2.y,_q2.z),g=sn>1e-6?2*Math.atan2(sn,_q2.w)/sn/dt:0,tx=_q2.x*g,ty=_q2.y*g,tz=_q2.z*g;let ex=tx-F.vr[j],ey=ty-F.vr[j+1],ez=tz-F.vr[j+2];const el=Math.hypot(ex,ey,ez),m=K[0]*hit*dt,k=el>m?m/el:1;
      let vx=F.vr[j]+ex*k,vy=F.vr[j+1]+ey*k,vz=F.vr[j+2]+ez*k;const vl=Math.hypot(vx,vy,vz),c=vl>K[1]*hit?K[1]*hit/vl:1;vx*=c;vy*=c;vz*=c;F.vr[j]=vx;F.vr[j+1]=vy;F.vr[j+2]=vz;ex=tx-vx;ey=ty-vy;ez=tz-vz;
      const w=K[2],E=Math.exp(-w*dt);let n=0;for(let a=0;a<3;a++){const d0=F.d[j+a]-(a===0?ex:a===1?ey:ez)*dt,v0=F.dv[j+a],u=v0+w*d0,d=(d0+u*dt)*E;F.d[j+a]=d;F.dv[j+a]=(v0-w*u*dt)*E;n+=d*d}
      n=Math.sqrt(n);if(n>1.5){const r=1.5/n;for(let a=0;a<3;a++){F.d[j+a]*=r;F.dv[j+a]*=r}n=1.5}if(n>.0004){const r=Math.sin(n/2)/n;_q2.set(F.d[j]*r,F.d[j+1]*r,F.d[j+2]*r,Math.cos(n/2));_q.premultiply(_q2).toArray(Q,o)}}
    return H+melt(F.h,H,dt,16,14)}
  /** the turn of the whole body, by the same rule */
  turnTo(y,dt){const F=this.fl;if(!F||!(dt>0)||dt>.25||this.o.bare||Math.abs(adf(y,F.y.x))>1.7){if(F)F.y=FLOW(y);this.yaw=y;return}F.y.x=y-adf(y,F.y.x);this.yaw=y+melt(F.y,y,dt,95,17)}
  bend(c0){const c=c0,cu=c0*(1-.45*sst(.3,2.2,this.sp)); // ready to spring: knees and hips folded, weight forward. stance 1: side-on with the left foot ahead, -1: the right one, 0: square (keepers)
    const t=this.stance,a=Math.abs(t),st=(n,q,w=cu)=>{const o=SI[n]*4;_q.fromArray(this.Q,o).slerp(q,w).toArray(this.Q,o)};
    st('Hips',quat(.35-.10*a,-.52*t,0));st('LowerBack',quat(.5-.10*a,-.34*t,0));st('Spine',quat(.55-.12*a,-.20*t,0));st('Spine1',quat(.5-.10*a,-.10*t,0));st('Neck1',quat(.15,0,0));st('Head',quat(-.05,0,0));
    // thigh, shin, foot, turned out, apart: ahead, square, behind
    const go=sst(.25,1.3,this.sp),w=c*(1-go);this.drop=c*.15*go*(1-.5*sst(4,7,this.sp)); // on the move the legs keep stepping and only the hips sink
    for(const[n,s]of[['Left',1],['Right',-1]]){const f=t*s,q=f>0?STANCE[0]:STANCE[2],m=STANCE[1],g=Math.abs(f),v=m.map((x,i)=>x+(q[i]-x)*g);st(n+'UpLeg',quat(v[0],s*v[3]*.75,s*v[4]),w);st(n+'Leg',quat(v[1],s*v[3]*.7,-s*v[4]),w);st(n+'Foot',quat(v[2],s*v[3],0),w)}}
  spread(c){const t=this.stance;c*=1-.85*sst(.8,3.2,this.sp); // on the move the arms swing freely
    for(const i of[0,1]){const s=i?-1:1,f=t*s;this.arm(i,_v.set(s*(.80-.12*f),-.42-.14*f,.34+.30*f),c,.42)}}
  /** point an arm (0 left, 1 right) in direction d (own space); fold bends the elbow forward/up */
  arm(i,d,w,fold=0){const s=i?'Right':'Left',R=PM.ref,sh=i?[-1,1,1]:[1,1,1],rs=_v2.set(R.el[0]-R.sh[0],R.el[1]-R.sh[1],R.el[2]-R.sh[2]).multiply(_v3.fromArray(sh)).normalize();const D=d.clone().normalize();
    _q2.setFromUnitVectors(rs,D);const o=SI[s+'Arm']*4;_q.fromArray(this.Q,o).slerp(_q2,w).toArray(this.Q,o);
    const D2=D.clone().add(new T.Vector3(0,fold*.6,fold)).normalize();rs.set(R.wr[0]-R.el[0],R.wr[1]-R.el[1],R.wr[2]-R.el[2]).multiply(_v3.fromArray(sh)).normalize();_q2.setFromUnitVectors(rs,D2);
    for(const n of['ForeArm','Hand']){const o=SI[s+n]*4;_q.fromArray(this.Q,o).slerp(_q2,w).toArray(this.Q,o)}}
  /** upper arm and forearm each in a direction of its own, given for the left; the right one mirrors it */
  arm2(i,a,f,w){const s=i?'Right':'Left',m=i?-1:1,R=PM.ref,go=(n,p,q,d)=>{const r=_v2.set((q[0]-p[0])*m,q[1]-p[1],q[2]-p[2]).normalize();_q2.setFromUnitVectors(r,_v3.set(d[0]*m,d[1],d[2]).normalize());for(const k of n){const o=SI[s+k]*4;_q.fromArray(this.Q,o).slerp(_q2,w).toArray(this.Q,o)}};go(['Arm'],R.sh,R.el,a);go(['ForeArm','Hand'],R.el,R.wr,f)}
  /** one joint turned to (x,y,z) in his own space, with weight w */
  set(n,x,y,z,w){const o=SI[n]*4;_q.fromArray(this.Q,o).slerp(quat(x,y,z),w).toArray(this.Q,o)}
  leg(s,x,z,shin,w){const n=s>0?'Right':'Left';this.set(n+'UpLeg',x,0,z,w);this.set(n+'Leg',shin,0,z,w);this.set(n+'Foot',shin+.5,0,z,w)}
  slidePose(c){const st=(n,q)=>{const o=SI[n]*4;_q.fromArray(this.Q,o).slerp(q,c).toArray(this.Q,o)};
    st('Hips',quat(-.95,0,.25));st('LowerBack',quat(-.75,0,.2));st('Spine',quat(-.55,0,.12));st('Spine1',quat(-.4,0,.08));st('Neck1',quat(-.1,0,0));st('Head',quat(.05,0,0));
    st('RightUpLeg',quat(-1.42,-.05,0));st('RightLeg',quat(-1.38,-.05,0));st('RightFoot',quat(-.7,-.1,0));st('LeftUpLeg',quat(-1.36,.75,0));st('LeftLeg',quat(1.40,1.05,.15));st('LeftFoot',quat(1.75,1.05,.15));
    this.arm(0,new T.Vector3(.75,-.5,-.55),c,.1);this.arm(1,new T.Vector3(-.8,.25,.1),c,.25)}
  /** what a recording or a mixed pose may get wrong: knees bend only backwards, the crook of the elbow lies in the plane of the arm, the forearm shares the turn of the hand, wrists and ankles have their limits, a raised arm lifts the shoulder */
  joints(again){const BQ=this.BQ,J=this.J,R=this.jr??=[0,1].map(i=>{const e=i?'.R':'.L',b=n=>BI[n+e],d=(a,c)=>new T.Vector3(J[c][0]-J[a][0],J[c][1]-J[a][1],J[c][2]-J[a][2]).normalize(),U=d(b('upperarm01'),b('lowerarm01')),F=d(b('lowerarm01'),b('wrist'));return{u1:b('upperarm01'),u2:b('upperarm02'),f1:b('lowerarm01'),f2:b('lowerarm02'),w:b('wrist'),cl:b('clavicle'),sh:b('shoulder01'),U,F,H:U.clone().cross(F).normalize(),t:b('upperleg01'),t2:b('upperleg02'),s:b('lowerleg01'),f:b('foot'),TH:d(b('upperleg01'),b('lowerleg01')),SH:d(b('lowerleg01'),b('foot'))}});
    for(const r of R){const u=_ik[0].copy(r.U).applyQuaternion(BQ[r.u1]),f=_ik[1].copy(r.F).applyQuaternion(BQ[r.f1]),n=_ik[2].crossVectors(u,f),sn=n.length(),w=sst(.10,.35,sn);
      let tw=0;if(w>0){n.multiplyScalar(1/sn);const h=_ik[3].copy(r.H).applyQuaternion(BQ[r.u1]);h.addScaledVector(u,-h.dot(u)).normalize();tw=clamp(Math.atan2(_ik[4].crossVectors(h,n).dot(u),h.dot(n)),-1.5,1.5)*w}
      if(again)r.a=tw;else r.a=(r.a||0)+(tw-(r.a||0))*Math.min(1,(this.dt||.016)*12);{const a=r.a;BQ[r.u1].premultiply(_q.setFromAxisAngle(u,a*.55));if(r.u2!==undefined)BQ[r.u2].premultiply(_q.setFromAxisAngle(u,a))}
      // hand against forearm: bend at most 65 degrees, and half of the turn belongs to the forearm
      this.cap(BQ[r.f1],BQ[r.w],1.13);_q.copy(BQ[r.f1]).invert().multiply(BQ[r.w]);let t=2*Math.atan2(_q.x*r.F.x+_q.y*r.F.y+_q.z*r.F.z,_q.w);if(t>Math.PI)t-=2*Math.PI;if(t<-Math.PI)t+=2*Math.PI;BQ[r.f2].copy(BQ[r.f1]).multiply(_q.setFromAxisAngle(r.F,clamp(t,-1.6,1.6)*.55));
      const el=_ik[5].copy(u).applyQuaternion(_q.copy(BQ[BI.spine01]).invert()).y,up=sst(-.05,.95,el)*.34;if(up>0&&!again){_q.setFromAxisAngle(_ik[6].set(0,0,1),r===R[0]?up:-up);for(const b of[r.cl,r.sh])if(b!==undefined)BQ[b].multiply(_q)}
      // knee: the shin never in front of the line of the thigh
      const th=_ik[0].copy(r.TH).applyQuaternion(BQ[r.t]),s=_ik[1].copy(r.SH).applyQuaternion(BQ[r.s]),fw=_ik[2].set(0,0,1).applyQuaternion(BQ[r.t]);fw.addScaledVector(th,-fw.dot(th)).normalize();const ax=s.dot(fw);if(ax>.03){const g=_ik[3].copy(s).addScaledVector(fw,.03-ax).normalize();_q.setFromUnitVectors(s,g);BQ[r.s].premultiply(_q);BQ[r.f].premultiply(_q)}
      this.cap(BQ[r.s],BQ[r.f],.95)}}
  /** b may differ from a by at most m radians */
  cap(a,b,m){const d=a.angleTo(b);if(d>m)b.copy(_q3.copy(a).slerp(b,m/d))}
  /** both hands (or one) on a ball: shoulders, elbows and wrists are solved backwards from the palms. grip: {x,y,z world centre, L, R weights, back 0..1: the right palm behind the ball, as in a throw} */
  grab(FK,dy){const g=this.grip,P=this.P,BQ=this.BQ,sz=this.size,c=Math.cos(this.yaw),s=Math.sin(this.yaw),X=g.x-this.pos.x,Z=g.z-this.pos.z,C=new T.Vector3((X*c-Z*s)/sz,(g.y-this.pos.y-this.lift)/sz-dy,(Z*c+X*s)/sz),hb=handBase(this.k).elements;
    for(const i of[0,1]){const w=i?g.R:g.L;if(w<=.01)continue;const r=this.jr[i],m=i?-1:1,bk=i?g.back||0:0,A=(b,o)=>o.set(P[b*3],P[b*3+1],P[b*3+2]);
      const n=_ik[0].set(mix3(m*.90,-.15,bk),mix3(-.30,-.38,bk),mix3(-.10,-.90,bk)).normalize(),z=_ik[1].set(mix3(-m*.10,0,bk),mix3(.50,.92,bk),mix3(.86,-.30,bk));z.addScaledVector(n,-z.dot(n)).normalize();
      const x=_ik[2].crossVectors(n,z),y0=new T.Vector3(hb[3]*m,hb[4],hb[5]),z0=new T.Vector3(hb[6]*m,hb[7],hb[8]),x0=new T.Vector3().crossVectors(y0,z0),q=new T.Quaternion().setFromRotationMatrix(_m1.makeBasis(x,n,z)).multiply(_q.setFromRotationMatrix(_m2.makeBasis(x0,y0,z0)).invert());
      const G=_ik[3].copy(C).addScaledVector(n,.11/sz+.022).addScaledVector(z,-.082),H=A(r.u1,_ik[4]),K=A(r.f1,_ik[5]),N=A(r.w,_ik[6]);G.lerpVectors(N,G,w);const a=K.distanceTo(H),b=N.distanceTo(K),D=G.clone().sub(H);let d=D.length();const M=(a+b)*.985;if(d>M){D.multiplyScalar(M/d);d=M;G.copy(H).add(D)}D.multiplyScalar(1/d);
      const o=new T.Vector3(m*(.55+.5*bk),-.85+.75*bk,-.38).lerp(_ik[7].subVectors(K,H).normalize(),1-w);o.addScaledVector(D,-o.dot(D)).normalize();const l=(a*a-b*b+d*d)/(2*d),K2=H.clone().addScaledVector(D,l).addScaledVector(o,Math.sqrt(Math.max(0,a*a-l*l)));
      _q.setFromUnitVectors(_ik[7].subVectors(K,H).normalize(),_ik[8].subVectors(K2,H).normalize());BQ[r.u1].premultiply(_q);if(r.u2!==undefined)BQ[r.u2].premultiply(_q);
      _q.setFromUnitVectors(_ik[7].subVectors(N,K).normalize(),_ik[8].subVectors(G,K2).normalize());BQ[r.f1].premultiply(_q);BQ[r.f2].premultiply(_q);BQ[r.w].slerp(q,w)}
    this.joints(true);FK()}
  /** a foot that stands stays where it stands until it is lifted: hips, knees and ankles follow it. When the body has turned or drifted too far he takes a step */
  plant(F,FK,dy,leg){const S=this.ft??=[0,1].map(()=>({on:0,x:0,z:0,y:0,ox:0,oz:0,oy:0,st:0,px:0,pz:0,n:0})),dt=this.dt||.016,P=this.P,BQ=this.BQ,sz=this.size,sp=this.sp,c=Math.cos(this.yaw),s=Math.sin(this.yaw);
    const free=Math.abs(this.roll.w)<.9999||this.slide>.01||this.floor||Math.abs(this.lift)>.02||dt>.12,jump=Math.hypot(this.pos.x-(this.lx??1e9),this.pos.z-(this.lz??1e9))>Math.max(1,sp*dt*3);this.lx=this.pos.x;this.lz=this.pos.z;
    const dl=free?0:this.drop||0;let any=dl>.002;const T_=this.tg??=[[0,0,0],[0,0,0]];
    for(const i of[0,1]){const f=F[i],o=S[i],X=P[f*3],Z=P[f*3+2],nx=this.pos.x+(X*c+Z*s)*sz,nz=this.pos.z+(Z*c-X*s)*sz;let h=9;for(const z of[-.07,.19]){_v.set(0,-.088*leg,z*leg).applyQuaternion(BQ[f]);h=Math.min(h,P[f*3+1]+_v.y+dy)}
      const v=Math.hypot(nx-o.px,nz-o.pz)/dt;o.px=nx;o.pz=nz;
      if(free||jump){o.on=0;o.ox=o.oz=o.oy=o.st=0;T_[i][0]=T_[i][1]=T_[i][2]=0;continue}
      if(o.on){const ex=o.x-nx,ez=o.z-nz,e=Math.hypot(ex,ez),y=adf(o.y,this.yaw),still=sp<.7&&!this.act,lim=still?.15:this.act?.30:.11+.022*sp;
        if(h>.06||e>lim*1.9||(e>lim||Math.abs(y)>.5)&&!(still&&S[1-i].st>0)){o.on=0;if(still&&h<.06)o.st=.26}else{o.ox=ex;o.oz=ez;o.oy=y}}
      else if(h<.036&&o.st<=0&&v<Math.max(.8,sp*.38)){o.on=1;o.x=nx+o.ox;o.z=nz+o.oz;o.y=this.yaw+o.oy}
      if(!o.on){const k=Math.exp(-dt*(o.st>0?12:9));o.ox*=k;o.oz*=k;o.oy*=k}
      let up=0;if(o.st>0){o.st=Math.max(0,o.st-dt);up=.065*Math.sin((1-o.st/.26)*Math.PI)}
      const t=T_[i];t[0]=(o.ox*c-o.oz*s)/sz;t[2]=(o.oz*c+o.ox*s)/sz;t[1]=up;if(Math.abs(t[0])+Math.abs(t[2])>.003||up>.001||Math.abs(o.oy)>.01)any=true}
    if(!any)return dy;
    for(const i of[0,1]){const e=i?'.R':'.L',u=BI['upperleg01'+e],k=BI['lowerleg01'+e],f=F[i],t=T_[i],A=(b,o)=>o.set(P[b*3],P[b*3+1],P[b*3+2]);
      const H=A(u,_ik[0]),K=A(k,_ik[1]),N=A(f,_ik[2]),G=_ik[3].set(N.x+t[0],N.y+t[1]+dl,N.z+t[2]),a=K.distanceTo(H),b=N.distanceTo(K),D=_ik[4].subVectors(G,H);let d=D.length();const m=(a+b)*.998;if(d>m){D.multiplyScalar(m/d);d=m;G.copy(H).add(D)}D.multiplyScalar(1/d);
      // the knee stays on the side it was
      const o_=_ik[5].subVectors(K,H),q=_ik[6].subVectors(N,H).normalize();o_.addScaledVector(q,-o_.dot(q));_q.setFromUnitVectors(q,D);o_.applyQuaternion(_q);const w=sst(.03,.005,o_.length());if(w>0){_ik[7].set(0,0,1).applyQuaternion(BQ[u]);o_.addScaledVector(_ik[7],w*.05)}o_.addScaledVector(D,-o_.dot(D)).normalize();
      const l=(a*a-b*b+d*d)/(2*d),hh=Math.sqrt(Math.max(0,a*a-l*l)),K2=_ik[7].copy(H).addScaledVector(D,l).addScaledVector(o_,hh);
      _q.setFromUnitVectors(q.subVectors(K,H).normalize(),_ik[8].subVectors(K2,H).normalize());for(const n of['upperleg01','upperleg02']){const j=BI[n+e];if(j!==undefined)BQ[j].premultiply(_q)}
      _q.setFromUnitVectors(q.subVectors(N,K).normalize(),_ik[8].subVectors(G,K2).normalize());BQ[k].premultiply(_q);
      const y=clamp(S[i].oy,-.7,.7);if(Math.abs(y)>.005){BQ[f].premultiply(_q.setFromAxisAngle(_ik[8].set(0,1,0),y));BQ[k].premultiply(_q.setFromAxisAngle(_ik[8],y*.35))}}
    FK();return dy-dl}
  solve(){const J=this.J,Q=this.Q,P=this.P,BQ=this.BQ,sz=this.size,leg=PM.ht[this.k]/1.79;
    for(let i=0;i<NB;i++)BQ[i].fromArray(Q,DRIVE[i]*4);
    // hanging arms let the shoulders sink; without this the deltoids stand up like pads
    for(const i of[0,1]){const e=i?'.R':'.L',sg=i?1:-1;_v.set(this.J[BI['lowerarm01'+e]][0]-this.J[BI['upperarm01'+e]][0],this.J[BI['lowerarm01'+e]][1]-this.J[BI['upperarm01'+e]][1],this.J[BI['lowerarm01'+e]][2]-this.J[BI['upperarm01'+e]][2]).normalize().applyQuaternion(BQ[BI['upperarm01'+e]]);_v.applyQuaternion(_q.copy(BQ[BI.spine01]).invert());const k=sst(.35,.95,-_v.y)*.22;if(k>0){_q2.setFromAxisAngle(_v2.set(0,0,1),sg*k);for(const n of['clavicle','shoulder01']){const b=BI[n+e];if(b!==undefined)BQ[b].multiply(_q2)}}}
    this.joints();const FKd=()=>{P[0]=0;P[1]=this.H*leg*1.0;P[2]=0;for(let i=1;i<NB;i++){const p=PAR[i];_v.set(J[i][0]-J[p][0],J[i][1]-J[p][1],J[i][2]-J[p][2]).applyQuaternion(BQ[p]);P[i*3]=P[p*3]+_v.x;P[i*3+1]=P[p*3+1]+_v.y;P[i*3+2]=P[p*3+2]+_v.z}};FKd();
    // stand on the soles
    let lo=9;const F=[BI['foot.L'],BI['foot.R']];for(const f of F)for(const z of[-.07,.19]){_v.set(0,-.088*leg,z*leg).applyQuaternion(BQ[f]);lo=Math.min(lo,P[f*3+1]+_v.y)}
    const fl=this.slide>.5||this.lift>.02||this.floor?0:lo>.0?-Math.max(0,lo-.045*sst(2.4,4.2,this.sp)):-lo;let dy=(this.floor?0:lo<0?-lo:fl)*(1-this.slide);dy=this.plant(F,FKd,dy,leg);if(this.grip)this.grab(FKd,dy);
    _q3.setFromAxisAngle(_v2.set(0,1,0),this.yaw);const full=_q3.clone().multiply(this.roll),rolled=Math.abs(this.roll.w)<.9999,py=this.pivot??P[1];
    const M=this.skel.boneMatrices,x0=this.pos.x,y0=this.pos.y+this.lift,z0=this.pos.z;
    let up=0;if(this.slide>0){const d=this.slide*(P[1]-.235);let l=9;for(let i=0;i<NB;i++)P[i*3+1]-=d;for(const f of F)for(const z of[-.07,.19]){_v.set(0,-.088*leg,z*leg).applyQuaternion(BQ[f]);l=Math.min(l,P[f*3+1]+_v.y)}up=Math.max(0,-l-dy)}
    for(let i=0;i<NB;i++){const o=i*16;_q.copy(BQ[i]);_v.set(P[i*3],P[i*3+1]+dy+up,P[i*3+2]);
      if(rolled){_v.y-=py;_v.applyQuaternion(this.roll);_v.y+=py;_q.premultiply(this.roll)}
      _v.multiplyScalar(sz).applyQuaternion(_q3);_v.x+=x0;_v.y+=y0;_v.z+=z0;_q.premultiply(_q3);
      if(i===BI.head)this.head.copy(_v);if(i===F[0])this.foot[0].copy(_v);if(i===F[1])this.foot[1].copy(_v);if(i===BI['wrist.L'])this.handP[0].copy(_v);if(i===BI['wrist.R'])this.handP[1].copy(_v);
      const x=_q.x,y=_q.y,z=_q.z,w=_q.w,a=J[i][0],b=J[i][1],c=J[i][2];
      const m0=(1-2*(y*y+z*z))*sz,m1=2*(x*y+w*z)*sz,m2=2*(x*z-w*y)*sz,m4=2*(x*y-w*z)*sz,m5=(1-2*(x*x+z*z))*sz,m6=2*(y*z+w*x)*sz,m8=2*(x*z+w*y)*sz,m9=2*(y*z-w*x)*sz,m10=(1-2*(x*x+y*y))*sz;
      M[o]=m0;M[o+1]=m1;M[o+2]=m2;M[o+3]=0;M[o+4]=m4;M[o+5]=m5;M[o+6]=m6;M[o+7]=0;M[o+8]=m8;M[o+9]=m9;M[o+10]=m10;M[o+11]=0;M[o+12]=_v.x-(m0*a+m4*b+m8*c);M[o+13]=_v.y-(m1*a+m5*b+m9*c);M[o+14]=_v.z-(m2*a+m6*b+m10*c);M[o+15]=1}
    this.skel.boneTexture.needsUpdate=true;this.u.uFl.value.set(this.t,Math.min(1,this.sp/6+.05),this.dirt||0)}
  /** moves the finished pose (the eyes decide where the body hangs) */
  shift(x,y,z){const M=this.skel.boneMatrices;for(let i=0;i<NB;i++){M[i*16+12]+=x;M[i*16+13]+=y;M[i*16+14]+=z}}
  /** the balls of both feet as they are drawn, also in a replay */
  feet(){const M=this.skel.boneMatrices,k=PM.ht[this.k]/1.79;return['foot.L','foot.R'].map((n,i)=>{const o=BI[n]*16,j=this.J[BI[n]],x=j[0],y=j[1]-.055*k,z=j[2]+.075*k;return this.foot[i].set(M[o]*x+M[o+4]*y+M[o+8]*z+M[o+12],M[o+1]*x+M[o+5]*y+M[o+9]*z+M[o+13],M[o+2]*x+M[o+6]*y+M[o+10]*z+M[o+14])})}
  /** replays store the finished pose */
  snap(){return Float32Array.from(this.skel.boneMatrices)}
  unsnap(m){this.skel.boneMatrices.set(m);this.skel.boneTexture.needsUpdate=true}
}
// left <-> right for clips recorded with the other foot
function mirror(a){const sw=(i,j)=>{for(let k=0;k<4;k++){const t=a[i*4+k];a[i*4+k]=a[j*4+k];a[j*4+k]=t}};MO.src.forEach((n,i)=>{if(n.startsWith('Left'))sw(i,SI['Right'+n.slice(4)])});for(let i=0;i<NS;i++){a[i*4+1]*=-1;a[i*4+2]*=-1}}

// ---------- looks: skin, hair, build
export const SKINS=[0xd6a07f,0xc99070,0xb67d5a,0x96613f,0x6b4229,0x4a2c1b,0xd2a07c];
export function makeLook(rnd,tone){const t=tone??[0,0,1,1,2,3,4,5][rnd()*8|0],light=[0,1,2,3,4],dark=[5,6,7,8],jp=t===6,b=jp?[9,9,0,1,3][rnd()*5|0]:t>=3?dark[rnd()*4|0]:light[rnd()*5|0];
  const hc=jp?[0x0c0a09,0x0c0a09,0x14100d,0x2a1c14,0x4a3220][rnd()*5|0]:t<2?[0x17100b,0x2a1a10,0x4b3018,0x7a5528,0xa8854a][rnd()*5|0]:0x0b0806;
  return{body:b,skin:SKINS[t],size:.985+rnd()*.05,hair:[1,1,2,2,2,3][rnd()*6|0],curly:jp?rnd()<.08:t>=3||rnd()<.2,hairC:hc,beard:rnd()<(jp?.12:.35)?.75:rnd()*(jp?.18:.35),brow:.8+rnd()*.2,boot:[0x111111,0xf4f4f0,0xe8481c,0xd6f01c,0x18b4e8,0xe81c6a][rnd()*6|0],boot2:[0xffffff,0x111111][rnd()*2|0]}}
