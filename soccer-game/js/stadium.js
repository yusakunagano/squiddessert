// Pitch, grass, goals, nets, stands, crowd, light. x runs from goal to goal (105 m), z from touchline to touchline (68 m).
import * as T from '../lib/three.module.min.js';
import {NOISE,NOISE2} from './glsl.js';
import {Man,makeLook} from './people.js';
import {paintFlag} from './nations.js';
export const PX=52.5,PZ=34,GW=3.66,GH=2.44,GD=2.1;
const cvs=(w,h,f)=>{const c=document.createElement('canvas');c.width=w;c.height=h;f(c.getContext('2d'),w,h);return c};
let sd=11;const rnd=()=>(sd=sd*16807%2147483647)/2147483647;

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
// colour of the turf at a point; v is the horizontal direction from the eye
vec3 turf(vec2 p,vec2 v,float paint){float s=sin(p.x*3.14159/5.25);float band=clamp(s*8.,-1.,1.);band*=step(abs(p.x),52.5)*step(abs(p.y),34.);
 float lean=band*(v.x*.75+.28);vec3 c=mix(uG1,uG2,.5+.40*lean);
 float a=n2(p*.35)*.6+n2(p*1.7)*.4;c*=.84+.32*a;c=mix(c,c*vec3(1.22,1.05,.62),smoothstep(.62,.86,n2(p*.9+7.))*.35);
 float wear=smoothstep(7.,1.5,length(abs(p)-vec2(50.5,0.)))*smoothstep(.35,.75,n2(p*2.3))*.55+smoothstep(3.,.4,length(abs(p)-vec2(41.5,0.)))*.25;c=mix(c,vec3(.13,.115,.045),wear*.6);
 c=mix(c,vec3(.80,.84,.78),paint*(.80+.2*n2(p*60.)));return c*(1.-.25*uWet);}
`;
const grassTex=()=>{const N=1024,c=cvs(N,N,g=>{g.fillStyle='#767676';g.fillRect(0,0,N,N);for(let i=0;i<46000;i++){const x=rnd()*N,y=rnd()*N,a=rnd()*6.28,l=8+rnd()*20,b=60+rnd()*150|0;g.strokeStyle=`rgba(${b},${b},${b},.8)`;g.lineWidth=1+rnd()*1.6;for(const[ox,oy]of[[0,0],[x>N-30?-N:0,y>N-30?-N:0]]){g.beginPath();g.moveTo(x+ox,y+oy);g.lineTo(x+ox+Math.cos(a)*l,y+oy+Math.sin(a)*l);g.stroke()}}});const t=new T.CanvasTexture(c);t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=16;return t};

export function buildPitch(scene,q,wet,S){const U={uLed:{value:S.lamps?.9:.1},uWet:wet,uG1:{value:new T.Color(.041,.082,.015)},uG2:{value:new T.Color(.074,.138,.024)},tG:{value:grassTex()},uCam:{value:new T.Vector3()},uT:{value:0},uFw:{value:new T.Vector2()},uBalls:{value:new T.Vector4(0,0,0,0)}};
  const m=new T.MeshStandardMaterial({roughness:.95,envMapIntensity:.35});m.onBeforeCompile=s=>{Object.assign(s.uniforms,U);s.vertexShader='varying vec3 vW;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader='varying vec3 vW;uniform sampler2D tG;uniform vec3 uCam;uniform float uLed;'+NOISE+LINES+'\n'+s.fragmentShader.replace('#include <color_fragment>',`vec2 p=vW.xz,e=p-uCam.xz;float dist=length(e);vec2 vd=e/max(dist,.01);float aa=max(length(fwidth(p))*.5,.004);
   float t1=texture2D(tG,p*.62).r,t2=texture2D(tG,p*.17+.3).r,t3=texture2D(tG,mat2(.8,.6,-.6,.8)*p*1.55).r;
   float jag=(t3-.45)*.05*smoothstep(12.,1.,dist);float pt=marks(p+jag,aa);
   vec3 c=turf(p,vd,pt*.93);float det=mix(1.,.45+1.15*(t1*.5+t3*.5),smoothstep(60.,6.,dist)*.95)*(.8+.42*t2);c*=det;
   bool out_=abs(p.x)>57.2||abs(p.y)>38.6;if(out_)c=vec3(.055,.058,.062)*(.8+.4*n2(p*3.));
   diffuseColor.rgb=c;`).replace('#include <roughnessmap_fragment>','float roughnessFactor=mix(.96,.42+.5*t1,uWet*.85);').replace('#include <normal_fragment_maps>','normal=bumpN(normal,-vViewPosition,(t1*.5+t3*.5)*.018*smoothstep(22.,2.,dist));').replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
   {float g=pow(1.-saturate(dot(vec3(0.,1.,0.),normalize(uCam-vW))),4.);reflectedLight.directDiffuse+=reflectedLight.directDiffuse*g*.35;
    float bd=min(57.2-abs(vW.x),38.0-abs(vW.z));reflectedLight.directDiffuse+=diffuseColor.rgb*vec3(.8,.9,1.1)*exp(-max(bd,0.)*.55)*uLed;}`)};
  const f=new T.Mesh(new T.PlaneGeometry(190,150),m);f.rotation.x=-Math.PI/2;f.receiveShadow=true;scene.add(f);
  // blades round the camera, wrapped on a grid that moves with it
  let blades=null;if(q.grass){const n=q.grass,B=5,S=q.grassR*2,g=new T.InstancedBufferGeometry(),v=[],w=[];for(let i=0;i<B;i++){const a=rnd()*6.28,x=(rnd()-.5)*.09,z=(rnd()-.5)*.09,h=.6+rnd()*.6,l=(rnd()-.5)*1.3,d=(rnd()-.5)*1.3;for(const[s,t]of[[-1,0],[1,0],[0,1]]){v.push(x+Math.cos(a)*s*.0024*1.6+l*t*.016,t*h,z+Math.sin(a)*s*.0024*1.6+d*t*.016);w.push(0,1,0)}}
    g.setAttribute('position',new T.Float32BufferAttribute(v,3));g.setAttribute('normal',new T.Float32BufferAttribute(w,3));const o=new Float32Array(n*4);for(let i=0;i<n;i++){o[i*4]=rnd()*S;o[i*4+1]=rnd()*S;o[i*4+2]=rnd();o[i*4+3]=rnd()}g.setAttribute('aO',new T.InstancedBufferAttribute(o,4));g.instanceCount=n;
    const bm=new T.MeshLambertMaterial({side:T.DoubleSide});bm.onBeforeCompile=s=>{Object.assign(s.uniforms,U);s.vertexShader=`attribute vec4 aO;uniform vec3 uCam;uniform vec2 uFw;uniform float uT;uniform vec4 uBalls;varying vec3 vC;varying float vH;\n${NOISE2+LINES}\n`+s.vertexShader.replace('#include <begin_vertex>',`
     vec2 ce=uCam.xz+uFw*${(S*.34).toFixed(2)};vec2 o=mod(aO.xy-ce,${S.toFixed(2)})-${(S/2).toFixed(2)};vec2 p=ce+o;float d=length(o);vec2 e_=p-uCam.xz;float fade=1.-smoothstep(${(S*.12).toFixed(2)},${(S*.49).toFixed(2)},d);
     float ca=cos(aO.z*6.28),sa=sin(aO.z*6.28);vec3 q=position;q.xz=mat2(ca,-sa,sa,ca)*q.xz*(1.+length(e_)*.13);float h=.030*(.7+.6*aO.w)*(.55+.45*fade);float gone=step(fade,.02+.96*aO.z);float band=sign(sin(p.x*.5984));
     float pr=smoothstep(.16,.07,length(p-uBalls.xy));h*=1.-.75*pr;vec3 transformed=vec3(p.x+q.x+band*q.y*.010,q.y*h,p.y+q.z);
     if(gone>.5||abs(p.x)>57.||abs(p.y)>38.4)transformed.y=-1.;
     vC=turf(p,e_/max(length(e_),.01),marks(p,.01))*(.80+.5*aO.w);vH=position.y;`).replace('#include <beginnormal_vertex>','vec3 objectNormal=vec3(0.,1.,0.);');
     s.fragmentShader='varying vec3 vC;varying float vH;\n'+s.fragmentShader.replace('#include <color_fragment>','diffuseColor.rgb=vC*(.86+.80*vH);').replace('#include <normal_fragment_begin>','vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;')};
    blades=new T.Mesh(g,bm);blades.frustumCulled=false;blades.receiveShadow=true;scene.add(blades)}
  return{U,blades}}

// the roof leaves a rounded opening; where the low sun does not come through it there is shade
const ROOF=`float roofSun(vec3 p,vec3 s){if(p.y>33.)return 1.;vec3 q=p+s*((33.5-p.y)/s.y);float d=length(max(abs(q.xz)-vec2(${(PX-6).toFixed(1)},${(PZ-6).toFixed(1)}),0.))-19.;return 1.-smoothstep(-.9,.9,d);}`;
T.ShaderChunk.lights_pars_begin+='\n'+ROOF;
T.ShaderChunk.lights_fragment_begin=T.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );',`getDirectionalLightInfo( directionalLight, directLight );
  #if UNROLLED_LOOP_INDEX == 0
  {vec3 sw_=directionalLight.direction*mat3(viewMatrix);if(sw_.y<.62)directLight.color*=roofSun(cameraPosition-vViewPosition*mat3(viewMatrix),sw_);}
  #endif`);

export function buildGoals(scene){const out=[];const post=new T.MeshStandardMaterial({color:0xf4f4f4,roughness:.35});
  const net=cvs(128,128,(g)=>{g.clearRect(0,0,128,128);g.strokeStyle='rgba(255,255,255,.95)';g.lineWidth=5;g.beginPath();for(const a of[0,64,128]){g.moveTo(a,0);g.lineTo(a,128);g.moveTo(0,a);g.lineTo(128,a)}g.stroke()});
  const nt=new T.CanvasTexture(net);nt.wrapS=nt.wrapT=T.RepeatWrapping;nt.anisotropy=16;nt.colorSpace=T.SRGBColorSpace;
  for(const s of[-1,1]){const G=new T.Group();G.position.x=s*PX;const cyl=(l,x,y,z,ax,r=.06,mt=post)=>{const m=new T.Mesh(new T.CylinderGeometry(r,r,l,20),mt);m.position.set(x,y,z);if(ax==='z')m.rotation.x=Math.PI/2;if(ax==='x')m.rotation.z=Math.PI/2;m.castShadow=true;m.receiveShadow=true;G.add(m);return m};
    cyl(GH+.06,0,GH/2+.03,GW+.06);cyl(GH+.06,0,GH/2+.03,-GW-.06);cyl(GW*2+.24,0,GH+.06,0,'z');const dk=new T.MeshStandardMaterial({color:0x9aa0a4,roughness:.5});cyl(GH*.9,s*GD,GH*.45,GW+.2,0,.03,dk);cyl(GH*.9,s*GD,GH*.45,-GW-.2,0,.03,dk);cyl(GW*2+.3,s*GD,.03,0,'z',.03,dk);cyl(GD,s*GD/2,.03,GW+.06,'x',.03,dk);cyl(GD,s*GD/2,.03,-GW-.06,'x',.03,dk);
    // net: back+roof as one sheet, and two sides; pushed out in the shader where the ball hits
    const u={uHit:{value:new T.Vector4(0,1,0,0)},uDir:{value:new T.Vector3(s,0,0)},uT:{value:0}},nm=new T.MeshStandardMaterial({map:nt,transparent:true,side:T.DoubleSide,roughness:.9,depthWrite:false,alphaTest:.02});nm.onBeforeCompile=sh=>{Object.assign(sh.uniforms,u);sh.vertexShader='uniform vec4 uHit;uniform vec3 uDir;uniform float uT;\n'+sh.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      {float d=distance(position,uHit.xyz);transformed+=uDir*uHit.w*(exp(-d*d*1.1)+.22*exp(-d*.7)*sin(d*7.-uT*16.));transformed+=vec3(${s}.*.02,0.,.012)*sin(uT*1.3+position.z*1.7+position.y*2.);}`)};
    const sheet=(f,nu,nv,lu,lv)=>{const g=new T.PlaneGeometry(1,1,nu,nv),p=g.attributes.position,uv=g.attributes.uv;for(let i=0;i<p.count;i++){const a=uv.getX(i),b=uv.getY(i),q=f(a,b);p.setXYZ(i,...q);uv.setXY(i,a*lu/.24,b*lv/.24)}g.computeVertexNormals();const m=new T.Mesh(g,nm);m.castShadow=false;G.add(m)};
    const prof=b=>{const L1=.95,L2=GD-.95+.3,L3=GH;const t=b*(L1+L2+L3);if(t<L1)return[t,GH];if(t<L1+L2){const k=(t-L1)/L2;return[.95+(GD-.95)*k,GH-.42*k*k]}const k=(t-L1-L2)/L3;return[GD-.06*Math.sin(k*3.14),(GH-.42)*(1-k)]};
    sheet((a,b)=>{const[x,y]=prof(b);return[s*x,y-.05*Math.sin(a*3.14)*(b<.5?1:0),(a-.5)*(GW*2+.12)]},60,40,7.4,5);
    for(const z of[-1,1])sheet((a,b)=>{const x=a*GD,top=x<.95?GH:GH-.42*((x-.95)/(GD-.95))**2;return[s*x,top*b,z*(GW+.06)]},16,18,GD,GH);
    scene.add(G);out.push({g:G,u,side:s,amp:0,v:0})}
  return{list:out,hit(s,x,y,z,sp){const n=out[s<0?0:1];n.u.uHit.value.set(x-s*PX,y,z,0);n.v=Math.min(9,sp*.42)},side(z){},update(dt){for(const n of out){n.u.uT.value+=dt;n.v+=(-n.amp*95-n.v*5.5)*dt;n.amp+=n.v*dt;n.amp=Math.max(-.15,Math.min(.75,n.amp));n.u.uHit.value.w=n.amp}}}}

/** rounded rectangle round the pitch, r metres outside the lines: returns points with outward normals */
function ring(r,step){const cx=PX-6,cz=PZ-6,R=r+6,o=[];const seg=(x0,z0,x1,z1,nx,nz)=>{const l=Math.hypot(x1-x0,z1-z0),n=Math.max(1,Math.round(l/step));for(let i=0;i<n;i++)o.push([x0+(x1-x0)*i/n,z0+(z1-z0)*i/n,nx,nz])},arc=(x,z,a0)=>{const n=Math.max(4,Math.round(R*1.5708/step));for(let i=0;i<n;i++){const a=a0+i/n*1.5708;o.push([x+Math.cos(a)*R,z+Math.sin(a)*R,Math.cos(a),Math.sin(a)])}};
  seg(-cx,cz+R,-cx+2*cx,cz+R,0,1);o.length=0;seg(cx,-cz-R+0,-cx,-cz-R,0,-1);arc(-cx,-cz,-1.5708-1.5708);o.length=0;
  arc(cx,cz,0);seg(cx,cz+R,-cx,cz+R,0,1);arc(-cx,cz,1.5708);seg(-cx-R,cz,-cx-R,-cz,-1,0);arc(-cx,-cz,3.1416);seg(-cx,-cz-R,cx,-cz-R,0,-1);arc(cx,-cz,4.7124);seg(cx+R,-cz,cx+R,cz,1,0);return o}
function sweep(prof,mat,scene,o={}){const n=ring(0,o.step||6),P=[],U=[],I=[],m=prof.length;const N=ring(0,o.step||6).length;const pts=prof.map(([r])=>{const a=n.map(([x,z,nx,nz])=>[x+nx*r,z+nz*r]);return a});let ac=0;for(let i=0;i<=N;i++){const k=i%N;if(i)ac+=Math.hypot(pts[0][k][0]-pts[0][(i-1)%N][0],pts[0][k][1]-pts[0][(i-1)%N][1]);let v=0;for(let j=0;j<m;j++){if(j)v+=Math.hypot(prof[j][0]-prof[j-1][0],prof[j][1]-prof[j-1][1]);P.push(pts[j][k][0],prof[j][1],pts[j][k][1]);U.push(ac,v)}}
  for(let i=0;i<N;i++)for(let j=0;j<m-1;j++){const a=i*m+j,b=a+m;I.push(a,b,a+1,a+1,b,b+1)}let g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('uv',new T.Float32BufferAttribute(U,2));g.setIndex(I);if(o.flat)g=g.toNonIndexed();g.computeVertexNormals();const h=new T.Mesh(g,mat);h.receiveShadow=!!o.sh;scene.add(h);return h}

export function buildStands(scene,renderer,home,away,q,env){const out={uB:{value:1}};const seat=new T.Color(home.kit.seat??home.kit.c1).lerp(new T.Color(0x20242c),.45).multiplyScalar(.75);
  const stand=new T.MeshStandardMaterial({roughness:.9,side:T.DoubleSide});stand.onBeforeCompile=s=>{s.uniforms.uS={value:seat};s.vertexShader='varying vec2 vQ;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvQ=uv;');s.fragmentShader='varying vec2 vQ;uniform vec3 uS;\n'+s.fragmentShader.replace('#include <color_fragment>',`float r=fract(vQ.y/.92),a=fract(vQ.x/.55);float se=step(.35,r)*step(.10,a);vec3 c=mix(vec3(.07,.072,.076),uS*(.25+.5*r),se);float ai=step(fract(vQ.x/19.),.055);c=mix(c,vec3(.10,.10,.10)*(.6+.6*step(.5,fract(vQ.y/.46))),ai);diffuseColor.rgb=c;`)};
  const T1=[8.2,1.5,24,.80,.46],T2=[23.5,13.2,25,.78,.60];// r0,h0,rows,depth,rise
  const line=(t)=>[[t[0],t[1]],[t[0]+t[2]*t[3],t[1]+t[2]*t[4]]];sweep(line(T1),stand,scene);sweep(line(T2),stand,scene);
  const conc=new T.MeshStandardMaterial({color:0x3a3d42,roughness:.9,side:T.DoubleSide}),dark=new T.MeshStandardMaterial({color:0x15171b,roughness:.8,side:T.DoubleSide});
  sweep([[8.2,0],[8.2,1.5]],conc,scene);sweep([[T1[0]+T1[2]*T1[3],T1[1]+T1[2]*T1[4]],[29,T1[1]+T1[2]*T1[4]],[29,11.4],[23.5,11.4],[23.5,13.2]],dark,scene);
  // ribbon board on the balcony
  const names=['NORDAIR','オリーバ','KAISER BIER','みなと銀行','FJORD OIL','VOLTA MOTORS','ソラノ航空','CAFFÈ LUNA','TULIPA','ALPINA WATCH','ゆうひ食品','ORBIT MOBILE'];
  const led=(h,w=4096)=>{const c=cvs(w,h,(g)=>{const sl=w/12;names.forEach((n,i)=>{const cs=[['#0a1a6a','#fff'],['#c81428','#fff'],['#f4c20c','#101010'],['#0a7a4a','#fff'],['#101418','#ff8a1c'],['#f2f4f6','#10307a']][i%6];g.fillStyle=cs[0];g.fillRect(i*sl,0,sl,h);g.fillStyle=cs[1];g.font=`900 ${h*.62}px "Saira Condensed","Arial Narrow","Hiragino Sans","Noto Sans JP",sans-serif`;g.textAlign='center';g.textBaseline='middle';g.fillText(n,i*sl+sl/2,h*.54,sl*.88)})});const t=new T.CanvasTexture(c);t.wrapS=T.RepeatWrapping;t.colorSpace=T.SRGBColorSpace;t.anisotropy=16;return t};
  const lt=led(96),rt=led(64);const ledM=(t,rep,b,flip)=>{const u={uO:{value:0}};const m=new T.MeshBasicMaterial({map:t,side:T.DoubleSide});m.onBeforeCompile=s=>{s.uniforms.uO=u.uO;s.uniforms.uB=out.uB;s.vertexShader=s.vertexShader.replace('#include <uv_vertex>',`#include <uv_vertex>\nvMapUv=vec2(${flip?'-':''}uv.x/${rep.toFixed(1)}+uO,uv.y/${b.toFixed(2)});`).replace('void main() {','uniform float uO;\nvoid main() {');s.fragmentShader=s.fragmentShader.replace('void main() {','uniform float uB;\nvoid main() {').replace('#include <map_fragment>',`#include <map_fragment>\n{vec2 g=vMapUv*vec2(${(rep/.03).toFixed(0)}.,${(b/.03).toFixed(0)}.);float f=length(fwidth(g));vec2 q=fract(g)-.5;diffuseColor.rgb*=uB*mix(1.,1.5*smoothstep(.5,.2,length(q)),smoothstep(.8,.2,f));}`)};m.customProgramCacheKey=()=>'led'+rep+b+flip;return[m,u.uO]};
  const[rm,ro]=ledM(rt,60,.95);sweep([[23.42,12.1],[23.42,13.05]],rm,scene);out.leds=[ro];
  // boards by the pitch
  const[bm,bo]=ledM(lt,54,.95,true);out.leds.push(bo);const bb=(x0,z0,x1,z1)=>{const l=Math.hypot(x1-x0,z1-z0),g=new T.PlaneGeometry(l,.95);const uv=g.attributes.uv;for(let i=0;i<uv.count;i++)uv.setXY(i,-uv.getX(i)*l,uv.getY(i)*.95);const m=new T.Mesh(g,bm);m.position.set((x0+x1)/2,.49,(z0+z1)/2);m.rotation.y=Math.atan2(-(z1-z0),x1-x0);scene.add(m);const k=new T.Mesh(new T.BoxGeometry(l,1,.12),dark);k.position.copy(m.position);k.rotation.y=m.rotation.y;k.translateZ(-.09);k.castShadow=true;scene.add(k)};
  bb(-PX,-PZ-4,PX,-PZ-4);bb(PX,PZ+4.2,-PX+0,PZ+4.2);bb(-PX-4.8,PZ,-PX-4.8,-PZ);bb(PX+4.8,-PZ,PX+4.8,PZ);
  // roof
  const roofU=new T.MeshStandardMaterial({color:0x2a2e34,roughness:.7,side:T.DoubleSide,metalness:.2});roofU.onBeforeCompile=s=>{s.vertexShader='varying vec2 vQ;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvQ=uv;');s.fragmentShader='varying vec2 vQ;\n'+s.fragmentShader.replace('#include <color_fragment>','float t=step(fract(vQ.x/7.),.05)+step(fract(vQ.y/5.),.05);diffuseColor.rgb*=1.+1.4*min(t,1.);')};
  sweep([[13,33.5],[30,35.5],[47,33],[47,0]],roofU,scene);sweep([[13,33.5],[13,35.1],[30,37]],dark,scene);
  const strip=new T.MeshBasicMaterial({color:new T.Color(1.6,1.75,2.0),side:T.DoubleSide});out.strip=strip;
  // floodlights: banks of lamps along the edge of the roof
  const lampG=new T.CircleGeometry(.5,14),n=ring(13.2,2.1).filter((p,i)=>i%18<11);const lm=new T.InstancedMesh(lampG,strip,n.length*2),M4=new T.Matrix4(),Qn=new T.Quaternion(),E=new T.Euler();n.forEach(([x,z,nx,nz],i)=>{for(const j of[0,1]){const v=new T.Vector3(-nx,-.8,-nz).normalize();Qn.setFromUnitVectors(new T.Vector3(0,0,1),v);M4.compose(new T.Vector3(x-nx*.15*j,33.3-j*.95+.6,z-nz*.15*j),Qn,new T.Vector3(1,1,1));lm.setMatrixAt(i*2+j,M4)}});scene.add(lm);out.lamps=lm;
  const glT=new T.CanvasTexture(cvs(128,128,g=>{const r=g.createRadialGradient(64,64,0,64,64,64);r.addColorStop(0,'rgba(255,255,255,1)');for(let i=1;i<=20;i++){const t=i/20;r.addColorStop(t,`rgba(200,220,255,${(.5*Math.exp(-t*7)*(1-t)).toFixed(4)})`)};g.fillStyle=r;g.fillRect(0,0,128,128)}));
  out.glow=[];const clusters=[];ring(13,2.1).forEach((p,i)=>{if(i%18===5)clusters.push(p)});clusters.forEach(([x,z,nx,nz])=>{const s=new T.Sprite(new T.SpriteMaterial({map:glT,blending:T.AdditiveBlending,depthWrite:false,transparent:true,opacity:.75,fog:false}));s.position.set(x-nx,33,z-nz);s.scale.set(30,17,1);scene.add(s);out.glow.push(s)});
  // screens
  out.screen=cvs(1024,512,()=>{});out.screenT=new T.CanvasTexture(out.screen);out.screenT.colorSpace=T.SRGBColorSpace;for(const s of[-1,1]){const m=new T.Mesh(new T.PlaneGeometry(17,8.5),new T.MeshBasicMaterial({map:out.screenT,color:new T.Color(1.1,1.1,1.1)}));m.position.set(s*(PX+20),27.2,0);m.rotation.y=-s*Math.PI/2;m.rotation.order='YXZ';m.rotation.x=.12;scene.add(m);const k=new T.Mesh(new T.BoxGeometry(17.8,9.3,.5),dark);k.position.copy(m.position);k.position.x+=s*.35;k.rotation.copy(m.rotation);scene.add(k)}
  // dugouts and corner flags
  const glass=new T.MeshPhysicalMaterial({color:0x9ab4c4,transparent:true,opacity:.28,roughness:.1,side:T.DoubleSide});for(const s of[-1,1]){const G=new T.Group();const c=new T.Mesh(new T.CylinderGeometry(1.5,1.5,9,18,1,true,Math.PI*.95,Math.PI*.62),glass);c.rotation.z=Math.PI/2;c.position.y=.75;G.add(c);const b=new T.Mesh(new T.BoxGeometry(8.8,.45,.6),new T.MeshStandardMaterial({color:home.kit.a,roughness:.6}));b.position.set(0,.45,.6);G.add(b);G.position.set(s*13,0,PZ+6);scene.add(G)}
  out.flags=[];for(const x of[-1,1])for(const z of[-1,1]){const p=new T.Mesh(new T.CylinderGeometry(.018,.018,1.5,8),new T.MeshStandardMaterial({color:0xf0e040}));p.position.set(x*PX,.75,z*PZ);p.castShadow=true;scene.add(p);const f=new T.Mesh(new T.PlaneGeometry(.42,.3,8,1),new T.MeshStandardMaterial({color:0xe03020,side:T.DoubleSide}));f.position.set(x*PX,1.34,z*PZ);f.userData.p=f.geometry.attributes.position.array.slice();scene.add(f);out.flags.push(f)}
  // the crowd: men from the game, dressed, photographed into an atlas (row 0 sitting, row 1 arms up)
  const C=32,TW=64,TH=96,rtg=new T.WebGLRenderTarget(C*TW,TH*2,{samples:4,colorSpace:T.SRGBColorSpace});rtg.texture.generateMipmaps=true;rtg.texture.minFilter=T.LinearMipmapLinearFilter;
  const sc=new T.Scene();sc.environment=env;sc.environmentIntensity=.6;sc.add(new T.HemisphereLight(0xffffff,0x606870,1.8));const dl=new T.DirectionalLight(0xffffff,1.8);dl.position.set(1,3,2);sc.add(dl);const cam=new T.OrthographicCamera(-.46,.46,1.98,.60,.1,10);cam.position.set(0,0,4);
  const old=renderer.getRenderTarget(),oc=new T.Color();renderer.getClearColor(oc);const oa=renderer.getClearAlpha();renderer.setRenderTarget(rtg);renderer.setClearColor(0x202020,0);renderer.clear();const ac=renderer.autoClear,tm=renderer.toneMapping,sh=renderer.shadowMap.autoUpdate;renderer.autoClear=false;renderer.toneMapping=T.NoToneMapping;
  const casual=[0x14161a,0x2a3a5a,0x7a8088,0x1c3a74,0x9a2018,0xd8dcd8,0x6a4020,0x1a6a4a];
  for(let i=0;i<C;i++){const L=makeLook(rnd);const m=new Man(sc,L);const kit=i<15?home.kit:i<21?away.kit:{a:casual[i%8],b:casual[(i+3)%8],n:casual[i%8],no:casual[i%8],p:'plain',c1:casual[i%8],c2:casual[i%8],s:0x1a1c22,k:0x111111,sp:'',mono:''};m.dress(kit,'','');for(const r of[0,1]){m.yaw=(rnd()-.5)*.7;if(r){m.arm(0,new T.Vector3(.4,1,.2),0);}m.animate(.1,0);if(r){m.arm(0,new T.Vector3(.35+.3*rnd(),1,.25),1,.1);m.arm(1,new T.Vector3(-.35-.3*rnd(),1,.25),1,.1);m.solve()}m.setLod(1);rtg.viewport.set(i*TW,r*TH,TW,TH);rtg.scissor.set(i*TW,r*TH,TW,TH);rtg.scissorTest=true;renderer.setRenderTarget(rtg);renderer.render(sc,cam)}m.dispose()}
  rtg.viewport.set(0,0,C*TW,TH*2);rtg.scissorTest=false;renderer.setRenderTarget(old);renderer.setClearColor(oc,oa);renderer.autoClear=ac;renderer.toneMapping=tm;
  const pos=[];for(const t of[T1,T2])for(let r=0;r<t[2];r++){const rr=t[0]+(r+.45)*t[3],h=t[1]+(r+.5)*t[4];ring(rr,.56/q.crowd).forEach(([x,z,nx,nz],i,all)=>{const f=i/all.length;if((i*.56/q.crowd)%19<1.1)return;if(rnd()<.045)return;const aw=x<-PX&&z>2;pos.push([x+(rnd()-.5)*.12,h,z+(rnd()-.5)*.12,aw?15+rnd()*6|0:rnd()<.62?rnd()*15|0:21+rnd()*11|0,Math.atan2(-nx,-nz),aw?1:0])})}
  const cg=new T.InstancedBufferGeometry(),pl=new T.PlaneGeometry(.92,1.38);cg.index=pl.index;cg.setAttribute('position',pl.attributes.position);cg.setAttribute('uv',pl.attributes.uv);cg.setAttribute('normal',pl.attributes.normal);const A=new Float32Array(pos.length*4),B=new Float32Array(pos.length*4);pos.forEach((p,i)=>{A.set([p[0],p[1],p[2],p[3]],i*4);B.set([p[4],rnd(),rnd(),p[5]],i*4)});cg.setAttribute('aA',new T.InstancedBufferAttribute(A,4));cg.setAttribute('aB',new T.InstancedBufferAttribute(B,4));cg.instanceCount=pos.length;
  const cu=out.crowd={tA:{value:rtg.texture},uT:{value:0},uEx:{value:new T.Vector2(.1,.1)},uL:{value:1},uSun:{value:new T.Vector4(0,1,0,0)},uF:{value:new T.Vector4(0,0,0,0)}};
  const cm=new T.ShaderMaterial({uniforms:cu,side:T.DoubleSide,vertexShader:`attribute vec4 aA,aB;uniform float uT;uniform vec2 uEx;varying vec2 vU;varying vec3 vS;varying float vF;uniform vec4 uSun,uF;${ROOF}
void main(){float ex=aB.w>.5?uEx.y:uEx.x;float on=smoothstep(aB.y-.12,aB.y+.12,ex);float j=abs(sin(uT*(5.5+aB.z*2.5)+aB.y*40.))*on;
   float up=step(.5,on)*step(.45,fract(aB.z*7.+uT*.35*(.5+aB.y)));vU=vec2((aA.w+uv.x)/32.,(uv.y+up)/2.);vec3 p=position;p.y+=.10+on*.18+j*.16+.02*sin(uT*1.7+aB.y*60.);vec2 tc=cameraPosition.xz-aA.xz;float an=atan(tc.x,tc.y);float c=cos(an),s=sin(an);p=vec3(p.x*c+p.z*s,p.y,-p.x*s+p.z*c);p.x+=.03*sin(uT*.9+aB.z*50.);float sec=fract(sin(floor(atan(aA.z,aA.x)*9.)*17.3+step(12.,aA.y)*5.)*43.7);
    vec3 tint=mix(vec3(1.05,1.,.92),vec3(.92,.98,1.08),aB.z);float lit=mix((1.15-.75*smoothstep(1.,30.,aA.y))*(.75+.4*sec),mix(.60,1.9,roofSun(aA.xyz+vec3(0.,.6,0.),uSun.xyz)),uSun.w);
    vS=tint*(.45+.75*aB.y*aB.y)*lit*mix(.35,1.,smoothstep(.02,.55,uv.y));vF=1.-exp(-pow(length(cameraPosition-aA.xyz)*uF.w,2.));gl_Position=projectionMatrix*viewMatrix*vec4(p+aA.xyz,1.);}`,
   fragmentShader:`uniform sampler2D tA;uniform float uL;uniform vec4 uF;varying vec2 vU;varying vec3 vS;varying float vF;void main(){vec4 c=texture2D(tA,vU);if(c.a<.4)discard;gl_FragColor=vec4(mix(c.rgb/max(c.a,.01)*vS*uL,uF.rgb,vF),1.);}`});
  const cr=new T.Mesh(cg,cm);cr.frustumCulled=false;scene.add(cr);out.count=pos.length;
  // flags of the nation: many on poles, one great sheet drawn over the end behind the goal
  if(home.flag){const ft=new T.CanvasTexture(paintFlag(home.flag));ft.colorSpace=T.SRGBColorSpace;ft.anisotropy=8;const fm=new T.MeshStandardMaterial({map:ft,side:T.DoubleSide,roughness:.9,emissive:0xffffff,emissiveMap:ft,emissiveIntensity:.10}),pm=new T.MeshStandardMaterial({color:0xd8d8d8});
    const own=pos.filter(p=>!p[5]&&p[1]<13);for(let i=0;i<34;i++){const p=own[(i*own.length/34+7)|0],s=i%4===0?1.8:1.05;const f=new T.Mesh(new T.PlaneGeometry(1.5*s,s,8,1),fm);f.position.set(p[0],p[1]+1.55+s*.6,p[2]);f.rotation.y=p[4]+(rnd()-.5)*.5;f.userData.p=f.geometry.attributes.position.array.slice();f.userData.w=1.5*s;f.userData.o=rnd()*9;scene.add(f);out.flags.push(f);const q=new T.Mesh(new T.CylinderGeometry(.016,.016,1.4+s*1.1,6),pm);q.position.set(p[0]-Math.cos(f.rotation.y)*.75*s,p[1]+1.0+s*.55,p[2]+Math.sin(f.rotation.y)*.75*s);scene.add(q)}
    const gw=21,gh=14,big=new T.Mesh(new T.PlaneGeometry(gw,gh,20,8),fm),sl=Math.atan2(.46,.80);big.rotation.order='YXZ';big.rotation.y=-Math.PI/2;big.rotation.x=-(Math.PI/2-sl);big.position.set(PX+8.2+gh/2*Math.cos(sl)+1.6,1.5+(gh/2*Math.cos(sl)+1.6)*.575+1.35,0);scene.add(big);const bp=big.geometry.attributes.position,b0=bp.array.slice();out.sheet=t=>{for(let i=0;i<bp.count;i++)bp.array[i*3+2]=.16*Math.sin(b0[i*3]*.8+t*2.1)+.12*Math.sin(b0[i*3+1]*1.3-t*1.7);bp.needsUpdate=true}}
  // phones flashing in the dark
  out.update=(t,dt,ex,exA)=>{cu.uT.value=t;cu.uEx.value.x+=(ex-cu.uEx.value.x)*Math.min(1,dt*3);cu.uEx.value.y+=(exA-cu.uEx.value.y)*Math.min(1,dt*3);out.leds[0].value=t*.012;out.leds[1].value=Math.floor(t/9)*.25+Math.min(1,(t%9)*1.4)*.25;if(out.sheet)out.sheet(t);for(const f of out.flags){const a=f.geometry.attributes.position,p=f.userData.p;if(f.userData.w){const w=f.userData.w,o=t+f.userData.o;f.rotation.z=.16*Math.sin(o*2.6);for(let i=0;i<a.count;i++){const x=p[i*3]+w/2;a.array[i*3+2]=Math.sin(o*7-x*5)*.10*x/w}a.needsUpdate=true;continue}for(let i=0;i<a.count;i++){const x=p[i*3]+.21;a.array[i*3]=x*.96;a.array[i*3+2]=Math.sin(t*7-x*11)*.05*x/.42}a.needsUpdate=true}};
  return out}

export const SKIES={night:{sun:[-55,62,-42],sunC:0xf4f7ff,sunI:3.3,sun2:[58,60,44],sun2I:1.5,fill:.42,hemi:[0x9fb4d8,0x24361c,.55],top:0x03050c,hor:0x182130,expo:1.34,lamps:1,crowd:.42,env:.5,fog:.0026},
  day:{sun:[-14,50,66],sunC:0xffe2b8,sunI:6.2,sun2:[58,60,-44],sun2I:0,fill:0,hemi:[0xc4d8f4,0x5a6a40,2.7],top:0x1f58ac,hor:0xb4cee2,expo:.98,lamps:0,crowd:.62,env:.7,fog:.0014},
  rain:{sun:[-55,62,-42],sunC:0xeaf0ff,sunI:2.7,sun2:[58,60,44],sun2I:1.5,fill:.42,hemi:[0x9fb0d0,0x243a1e,.7],top:0x0a0d14,hor:0x252d3a,expo:1.34,lamps:1,crowd:.38,env:.8,fog:.0050,rain:1}};
export function buildSky(scene,renderer,k,q){const S=SKIES[k];const m=new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms:{a:{value:new T.Color(S.top)},b:{value:new T.Color(S.hor)},s:{value:new T.Vector3(...S.sun).normalize()},d:{value:S.lamps?0:1}},vertexShader:'varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:NOISE+`uniform vec3 a,b,s;uniform float d;varying vec3 v;void main(){vec3 n=normalize(v);float h=max(n.y,0.);vec3 c=mix(b,a,pow(h,.55));vec2 q=n.xz/(h+.18);float f=0.,w=.5;vec2 p=q*2.2;for(int i=0;i<5;i++){f+=w*n2(p);p=p*2.1+3.;w*=.5;}float cl=smoothstep(.48,.78,f)*smoothstep(.02,.3,h);c=mix(c,d>.5?vec3(.92,.94,.97)*(.75+.4*smoothstep(.8,.5,f)):b*1.3,cl*(d>.5?.85:.5));float u=max(dot(n,s),0.);c+=d*(vec3(1.,.9,.7)*(pow(u,900.)*14.+pow(u,18.)*.35));gl_FragColor=vec4(c,1.);}`});
  const sky=new T.Mesh(new T.SphereGeometry(400,32,20),m);scene.add(sky);
  // surroundings for reflections
  const es=new T.Scene();es.add(new T.Mesh(new T.SphereGeometry(50,24,16),new T.MeshBasicMaterial({color:new T.Color(S.hor).multiplyScalar(S.lamps?1.1:1),side:T.BackSide})));const fl=new T.Mesh(new T.CircleGeometry(48,24),new T.MeshBasicMaterial({color:S.lamps?0x1e3a14:0x4a7a30}));fl.rotation.x=-Math.PI/2;fl.position.y=-2;es.add(fl);const bm=new T.MeshBasicMaterial({color:new T.Color(1,1,1).multiplyScalar(S.lamps?16:3)});for(let i=0;i<10;i++){const p=new T.Mesh(new T.BoxGeometry(9,1.6,.4),bm),an=i/10*6.28;p.position.set(Math.cos(an)*38,19,Math.sin(an)*38);p.lookAt(0,0,0);es.add(p)}
  const pm=new T.PMREMGenerator(renderer),env=pm.fromScene(es,.03).texture;scene.environment=env;scene.environmentIntensity=S.env;scene.fog=new T.FogExp2(S.hor,S.fog);
  scene.add(new T.HemisphereLight(...S.hemi));const L=[];const mk=(p,i,shadow)=>{const l=new T.DirectionalLight(S.sunC,i);l.userData.o=new T.Vector3(...p);if(shadow){l.castShadow=true;l.shadow.mapSize.set(q.shadow,q.shadow);const c=l.shadow.camera,r=q.shadowR;c.left=-r;c.right=r;c.top=r;c.bottom=-r;c.near=20;c.far=190;l.shadow.normalBias=.035;l.shadow.bias=-.0005;l.shadow.radius=S.lamps?2.2:1.4}scene.add(l);scene.add(l.target);L.push(l);return l};
  mk(S.sun,S.sunI,true);if(S.sun2I)mk(S.sun2,S.sun2I,q.shadow2);if(S.fill){mk([55,58,-46],S.fill,false);mk([-55,58,46],S.fill,false)}
  // rain
  let rain=null;if(S.rain){const n=q.low?1200:3000,g=new T.BufferGeometry(),p=new Float32Array(n*6),a=new Float32Array(n*2);for(let i=0;i<n;i++){const x=rnd()*24,y=rnd()*12,z=rnd()*24;p.set([x,y,z,x,y,z],i*6);a[i*2]=0;a[i*2+1]=1}g.setAttribute('position',new T.BufferAttribute(p,3));g.setAttribute('e',new T.BufferAttribute(a,1));const rm=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{t:{value:0},c:{value:new T.Vector3()}},vertexShader:'attribute float e;uniform float t;uniform vec3 c;varying float a;void main(){vec3 p=position;p.y-=t*(9.+fract(position.x*7.)*2.);p.x+=t*.8;p=mod(p-c,vec3(24.,12.,24.))-vec3(12.,4.,12.)+c;p.y+=e*.32;p.x-=e*.03;a=(1.-e*.7)*smoothstep(12.,3.,length(p-c));gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}',fragmentShader:'varying float a;void main(){gl_FragColor=vec4(.75,.82,.95,a*.28);}'});rain=new T.LineSegments(g,rm);rain.frustumCulled=false;scene.add(rain)}
  return{S,L,env,rain,follow(p,f){for(const l of L){const o=l.userData.o;const cx=Math.round((p.x+f.x*q.shadowR*.55)*4)/4,cz=Math.round((p.z+f.z*q.shadowR*.55)*4)/4;l.target.position.set(cx,0,cz);l.position.set(cx+o.x,o.y,cz+o.z)}},update(t,cam){sky.position.copy(cam);if(rain){rain.material.uniforms.t.value=t;rain.material.uniforms.c.value.copy(cam)}}}}

export function makeBall(scene){const g=new T.IcosahedronGeometry(.11,5),m=new T.MeshPhysicalMaterial({roughness:.32,clearcoat:.35,clearcoatRoughness:.3});
  // 12 pentagons joined by curved panels
  const v=[],f=(1+Math.sqrt(5))/2;for(const a of[-1,1])for(const b of[-f,f])v.push([0,a,b],[a,b,0],[b,0,a]);const V=v.map(p=>{const l=Math.hypot(...p);return`vec3(${p.map(x=>(x/l).toFixed(5)).join(',')})`});
  m.onBeforeCompile=s=>{s.vertexShader='varying vec3 vO;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvO=position;');s.fragmentShader='varying vec3 vO;\n'+NOISE+s.fragmentShader.replace('#include <color_fragment>',`vec3 n=normalize(vO);float a=-1.,b=-1.;vec3 A=vec3(0.),B=vec3(0.);${V.map(p=>`{float d=dot(n,${p});if(d>a){b=a;B=A;a=d;A=${p};}else if(d>b){b=d;B=${p};}}`).join('')}
    float ang=acos(clamp(a,-1.,1.));vec3 e=normalize(cross(A,vec3(.31,.52,.79)));float th=atan(dot(n,cross(A,e)),dot(n,e));float star=ang-(.30+.085*cos(th*5.+1.));float seam=min(abs(a-b)*.9,abs(ang-.40)*1.2);float ee=fwidth(ang)*1.2+.004;
    vec3 c=vec3(.88);c=mix(c,vec3(.015,.03,.16),1.-smoothstep(-ee,ee,star));c=mix(c,vec3(.80,.06,.10),(1.-smoothstep(.012,.012+ee,abs(star-.045))));c*=.62+.38*smoothstep(0.,.014+ee,seam);c*=.93+.07*n3(n*180.);diffuseColor.rgb=c;`)};
  const b=new T.Mesh(g,m);b.castShadow=true;b.receiveShadow=true;scene.add(b);return b}
