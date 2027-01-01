// The pitch: turf baked blade by blade (turf.js), mowing, paint, wear, real blades round the camera, and the dark under boots and ball.
import * as T from '../lib/three.module.min.js';
import {NOISE,NOISE2,FAR} from './glsl.js';
let sd=5;const rnd=()=>(sd=sd*16807%2147483647)/2147483647;

const LINES=`
float ln_(float d,float w,float a){return 1.-smoothstep(w-a,w+a,abs(d));}
float seg_(vec2 p,vec2 c,vec2 h,float a){vec2 d=abs(p-c)-h;return 1.-smoothstep(-a,a,max(d.x,d.y));}
float marks(vec2 p,float a){vec2 q=abs(p);float w=.06,m=0.;
 m=max(m,seg_(q,vec2(26.25,34.),vec2(26.31,w),a));m=max(m,seg_(q,vec2(52.5,17.),vec2(w,17.06),a));m=max(m,seg_(q,vec2(0.,17.),vec2(w,17.),a));
 m=max(m,ln_(length(p)-9.15,w,a));m=max(m,1.-smoothstep(.12-a,.12+a,length(p)));
 m=max(m,seg_(q,vec2(44.25,20.16),vec2(8.25,w),a));m=max(m,seg_(q,vec2(36.,10.08),vec2(w,10.14),a));
 m=max(m,seg_(q,vec2(49.75,9.16),vec2(2.75,w),a));m=max(m,seg_(q,vec2(47.,4.58),vec2(w,4.64),a));
 m=max(m,1.-smoothstep(.12-a,.12+a,length(q-vec2(41.5,0.))));m=max(m,ln_(length(q-vec2(41.5,0.))-9.15,w,a)*step(q.x,36.));
 m=max(m,ln_(length(q-vec2(52.5,34.))-1.,w,a)*step(q.x,52.5)*step(q.y,34.));return m;}
uniform float uWet;uniform vec3 uG1,uG2;
float in2_(vec2 p){return step(abs(p.x),52.5)*step(abs(p.y),34.);}
// the turf without its blades: mowing, patches, wear. v is the horizontal direction from the eye
vec3 turf(vec2 p,vec2 v){float in_=step(abs(p.x),52.5)*step(abs(p.y),34.);float band=clamp(sin(p.x*.598399)*10.,-1.,1.),b2=clamp(sin(p.y*.554398)*10.,-1.,1.);
 float lean=in_*(band*(v.x*.74+.30)+b2*v.y*.20);vec3 c=mix(uG1,uG2,.5+.44*lean);
 float a=n2(p*.31)*.6+n2(p*1.5)*.4;c*=.86+.28*a;c=mix(c,c*vec3(1.26,1.04,.60),smoothstep(.58,.90,n2(p*.83+7.))*.34);
 float wr=smoothstep(7.,1.5,length(abs(p)-vec2(50.5,0.)))*smoothstep(.30,.72,n2(p*2.3))*.62+smoothstep(3.,.4,length(abs(p)-vec2(41.5,0.)))*.25+smoothstep(.80,.97,n2(p*1.9+31.))*.16*in_;
 return mix(c,vec3(.150,.120,.050),wr*.55);}
`;
const image=(u,srgb,an)=>{const t=new T.Texture(),im=new Image();im.onload=()=>{t.image=im;t.needsUpdate=true};t.wrapS=t.wrapT=T.RepeatWrapping;if(srgb)t.colorSpace=T.SRGBColorSpace;t.anisotropy=an;im.src=u;return t};
let TT=null;const tex=()=>TT??={c:image(window.TURF.c,true,16),h:image(window.TURF.h,false,8)};

export function buildPitch(scene,q,wet,S){const TX=tex(),NF=q.low?14:30,M=window.TURF.mean,feet=Array.from({length:NF},()=>new T.Vector4(0,0,0,1));
  const U={uLed:{value:S.lamps?.9:.1},uWet:wet,uG1:{value:new T.Color(...(S.g1||[.043,.081,.018]))},uG2:{value:new T.Color(...(S.g2||[.088,.143,.033]))},tG:{value:TX.c},tH:{value:TX.h},uFar:FAR,uCam:{value:new T.Vector3()},uT:{value:0},uFw:{value:new T.Vector2()},uBalls:{value:new T.Vector4(0,0,0,0)},uFt:{value:feet}};
  const m=new T.MeshStandardMaterial({roughness:.95,envMapIntensity:.30});m.onBeforeCompile=s=>{Object.assign(s.uniforms,U);s.vertexShader='varying vec3 vW;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader=`varying vec3 vW;uniform sampler2D tG,tH;uniform vec3 uCam;uniform float uLed,uFar;uniform vec4 uFt[${NF}];`+NOISE+LINES+'vec3 slope_;float dist_;\n'+s.fragmentShader.replace('#include <color_fragment>',`vec2 p=vW.xz,e=p-uCam.xz;float dist=length(vW-uCam);dist_=dist;vec2 vd=e/max(length(e),.01);vec2 px_=dFdx(p),py_=dFdy(p);float aa=max(length(abs(px_)+abs(py_))*.5,.004);
   // the same square of turf laid in two directions, so that it never repeats to the eye
   bool m_=n2(p*1.15)>.5;mat2 R=mat2(.8,.6,-.6,.8);vec2 uv_=m_?R*p/1.61+.37:p/${window.TURF.size.toFixed(3)};float sc_=m_?1./1.61:1./${window.TURF.size.toFixed(3)};if(m_){px_=R*px_;py_=R*py_;}
   vec3 g=textureGrad(tG,uv_,px_*sc_,py_*sc_).rgb/vec3(${M.map(x=>x.toFixed(5)).join(',')});vec3 hh=textureGrad(tH,uv_,px_*sc_,py_*sc_).xyz;vec2 sl=(hh.yz-.5)*2.;if(m_)sl=sl*R;
   float near=smoothstep(34.,3.,dist);g=mix(vec3(1.),g,mix(1.12,.95,smoothstep(2.,14.,dist)));g*=mix(1.,.58+.84*hh.x,near*.8);
   float mid=n2(p*5.3)*.5+n2(p*11.7)*.5;vec3 c=turf(p,vd)*max(g,0.)*(1.+(mid-.5)*.44*smoothstep(4.,16.,dist)*smoothstep(75.,18.,dist));
   if(dist<30.){vec2 k=p*1.7,ci=floor(k);float h=h2(ci+.5),h1=h2(ci+9.5);vec2 o=(fract(k)-.5)-.5*(vec2(h1,fract(h1*57.))-.5);float an=h1*6.28;o=mat2(cos(an),-sin(an),sin(an),cos(an))*o;float dv=step(.86,h)*(1.-smoothstep(.02,.075,length(o*vec2(.55,1.5))+.05*(n2(p*31.)-.5)))*smoothstep(30.,16.,dist)*in2_(p);c=mix(c,vec3(.085,.060,.032)*(.6+.8*n2(p*70.)),dv*.75);}
   float pt=marks(p+sl*.012*near,aa);c=mix(c,vec3(.76,.80,.74)*(.62+.42*min(g.g,1.6)),pt*mix(1.,smoothstep(.10,.42,hh.x),near)*.95);
   slope_=vec3(sl*near,near);
   if(abs(p.x)>57.2||abs(p.y)>38.6){c=vec3(.060,.062,.066)*(.8+.4*n2(p*3.));slope_=vec3(0.);}
   diffuseColor.rgb=c*(1.-.25*uWet);`).replace('#include <roughnessmap_fragment>','float roughnessFactor=mix(mix(.97,.62,slope_.z),.55,uWet*.85);').replace('#include <normal_fragment_maps>','normal=normalize((viewMatrix*vec4(slope_.x*.75,1.,slope_.y*.75,0.)).xyz);').replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
   {float gz=pow(1.-saturate(dot(vec3(0.,1.,0.),normalize(uCam-vW))),4.);reflectedLight.directDiffuse+=reflectedLight.directDiffuse*gz*vec3(.16,.30,.08);reflectedLight.directSpecular*=vec3(.20,.28,.12)*(1.+uWet*1.6);
    float bd=min(57.2-abs(vW.x),38.0-abs(vW.z));reflectedLight.directDiffuse+=diffuseColor.rgb*vec3(.8,.9,1.1)*exp(-max(bd,0.)*.55)*uLed;
    // under every boot, body and the ball the light of the sky does not arrive
    if(dist_<46.){float oc=1.;for(int i=0;i<${NF};i++){vec4 f=uFt[i];if(f.z>0.){vec2 d=vW.xz-f.xy;oc*=1.-f.z*exp(-dot(d,d)*f.w);}}reflectedLight.directDiffuse*=oc;reflectedLight.indirectDiffuse*=oc*oc;}}`).replace('#include <opaque_fragment>','#include <opaque_fragment>\ngl_FragColor.a=uFar*(.92+.08*smoothstep(12.,46.,dist_));')};
  const f=new T.Mesh(new T.PlaneGeometry(190,150),m);f.rotation.x=-Math.PI/2;f.receiveShadow=true;scene.add(f);
  // blades round the camera, wrapped on a grid that moves with it
  let blades=null;if(q.grass){const n=q.grass,B=6,S_=q.grassR*2,hi=!q.low&&q.ao,g=new T.InstancedBufferGeometry(),v=[],w=[],ix=[];
    for(let i=0;i<B;i++){const a=rnd()*6.28,x=(rnd()-.5)*.085,z=(rnd()-.5)*.085,h=.62+rnd()*.5,l=(rnd()-.5)*1.5,d=(rnd()-.5)*1.5,W=hi?.0021:.0030,o=v.length/3,add=(s,t)=>{v.push(x+Math.cos(a)*s*W+l*t*t*.017,t*h,z+Math.sin(a)*s*W+d*t*t*.017);w.push(l*.45,1,d*.45)};add(-1,0);add(1,0);if(hi){add(-.86,.55);add(.86,.55);add(0,1);ix.push(o,o+1,o+2,o+1,o+3,o+2,o+2,o+3,o+4)}else{add(0,1);ix.push(o,o+1,o+2)}}
    g.setAttribute('position',new T.Float32BufferAttribute(v,3));g.setAttribute('normal',new T.Float32BufferAttribute(w,3));g.setIndex(ix);const o=new Float32Array(n*4);for(let i=0;i<n;i++){o[i*4]=rnd()*S_;o[i*4+1]=rnd()*S_;o[i*4+2]=rnd();o[i*4+3]=rnd()}g.setAttribute('aO',new T.InstancedBufferAttribute(o,4));g.instanceCount=n;
    const bm=new T.MeshLambertMaterial({side:T.DoubleSide});bm.onBeforeCompile=s=>{Object.assign(s.uniforms,U);s.vertexShader=`attribute vec4 aO;uniform vec3 uCam;uniform vec2 uFw;uniform float uT;uniform vec4 uBalls;varying vec3 vC;varying vec2 vH;\n${NOISE2+LINES}\n`+s.vertexShader.replace('#include <begin_vertex>',`
     vec2 ce=uCam.xz+uFw*${(S_*.36).toFixed(2)};vec2 o=mod(aO.xy-ce,${S_.toFixed(2)})-${(S_/2).toFixed(2)};vec2 p=ce+o;float d=length(o);vec2 e_=p-uCam.xz;float ed=length(e_);
     // towards the rim the blades sink into the painted turf, one after the other, and nothing pops
     float fade=1.-smoothstep(${(S_*.10).toFixed(2)},${(S_*.49).toFixed(2)},d);float k=smoothstep(aO.z*.82,aO.z*.82+.18,fade);
     float ca=cos(aO.z*40.),sa=sin(aO.z*40.);vec3 q=position;q.xz=mat2(ca,-sa,sa,ca)*q.xz*(1.+ed*.10);float h=.0295*(.62+.62*aO.w)*k;float band=sign(sin(p.x*.598399));
     float pr=smoothstep(.17,.07,length(p-uBalls.xy));h*=1.-.75*pr;vec3 transformed=vec3(p.x+q.x+band*q.y*.009,q.y*h,p.y+q.z);
     if(k<.02||abs(p.x)>57.||abs(p.y)>38.4)transformed.y=-1.;
     float pt=marks(p,.012);vec3 tc=turf(p,e_/max(ed,.01));tc*=mix(vec3(1.),vec3(.72+.75*aO.w,.78+.52*aO.w,.70+.5*aO.w),k);vC=mix(tc,vec3(.70,.74,.68),pt*.92)*(1.-.25*uWet);float fr=smoothstep(1.4,5.5,ed);vC*=mix(1.06,1.22,fr)*(1.+uWet*mix(.10,.42,fr));vH=vec2(mix(.42,position.y,k),fr);`).replace('#include <beginnormal_vertex>','vec3 objectNormal=normalize(vec3(normal.x,1.,normal.z));');
     s.fragmentShader='varying vec3 vC;varying vec2 vH;\n'+s.fragmentShader.replace('#include <color_fragment>','diffuseColor.rgb=vC*(mix(.40,.92,vH.y)+mix(1.32,.32,vH.y)*vH.x);').replace('#include <normal_fragment_begin>','vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;')};
    blades=new T.Mesh(g,bm);blades.frustumCulled=false;blades.receiveShadow=true;scene.add(blades)}
  /** the dark under things: a list of [x, z, strength, tightness] */
  return{U,blades,contact(L){for(let i=0;i<NF;i++){const e=L[i];if(e)feet[i].set(e[0],e[1],e[2],e[3]);else feet[i].z=0}},max:NF}}
