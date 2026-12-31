// Everybody in the ground who does not play: the crowd (bodies of the game, dressed for the day and photographed into an atlas),
// stewards, photographers, the benches, ball boys, and the banners on the wall.
import * as T from '../lib/three.module.min.js';
import {Man,makeLook} from './people.js';
import {FAR} from './glsl.js';
const V=(x,y,z)=>new T.Vector3(x,y,z),cvs=(w,h,f)=>{const c=document.createElement('canvas');c.width=w;c.height=h;f(c.getContext('2d'),w,h);return c};
let sd=23;const rnd=()=>(sd=sd*16807%2147483647)/2147483647,one=a=>a[rnd()*a.length|0],css=c=>'#'+new T.Color(c).getHexString();
export const ROW1=[8.2,2.1,24,.80,.46],ROW2=[23.5,13.2,25,.78,.60]; // radius, height, rows, depth, rise
export const AISLE=19,DOOR=38;

// ---------- the atlas: NP people, three poses each: at ease, clapping, arms up
const COL=24,CW=80,CH=168,NP=40,ROWS=NP*3/COL,X0=.47,Y0=.20,Y1=Y0+2*X0*CH/CW;
const COATS=[0x14161a,0x1c2434,0x4a4e55,0x8c9096,0xc9c4b8,0x5a4632,0x2a3a5a,0x6b2420,0x2e4a38,0xe2e0da,0x7a6a54,0x1a1a1e];
function atlas(renderer,env,home,away,jp){const rt=new T.WebGLRenderTarget(COL*CW,ROWS*CH,{samples:4,colorSpace:T.SRGBColorSpace});rt.texture.generateMipmaps=true;rt.texture.minFilter=T.LinearMipmapLinearFilter;rt.texture.anisotropy=4;
  const sc=new T.Scene();sc.environment=env;sc.environmentIntensity=.55;sc.add(new T.HemisphereLight(0xffffff,0x59606a,2.1));const dl=new T.DirectionalLight(0xffffff,1.9);dl.position.set(1.2,2.4,2.2);sc.add(dl);
  const cam=new T.OrthographicCamera(-X0,X0,Y1,Y0,.1,10);cam.position.set(0,0,4);
  const old=renderer.getRenderTarget(),oc=new T.Color();renderer.getClearColor(oc);const oa=renderer.getClearAlpha(),ac=renderer.autoClear,tm=renderer.toneMapping,sh=renderer.shadowMap.autoUpdate;renderer.setRenderTarget(rt);renderer.setClearColor(0x000000,1);renderer.clear();renderer.autoClear=false;renderer.toneMapping=T.NoToneMapping;renderer.shadowMap.autoUpdate=false;
  const std=(c,r=.9)=>new T.MeshStandardMaterial({color:c,roughness:r,side:T.DoubleSide}),mesh=(g,m)=>{const x=new T.Mesh(g,m);sc.add(x);return x};
  const ball=new T.SphereGeometry(1,16,10),cap=new T.SphereGeometry(1,16,8,0,6.29,0,1.45),tor=new T.TorusGeometry(.088,.036,8,16),box=new T.BoxGeometry(1,1,1);
  for(let i=0;i<NP;i++){const fan=i<23,vis=!fan&&i<28,L=makeLook(rnd,jp&&!vis?(rnd()<.94?6:undefined):undefined),woman=rnd()<.36;if(woman){L.beard=0;L.hair=1;L.size=.93+rnd()*.03;L.brow=.6}else if(rnd()<.10)L.hair=0;
    if(jp&&!vis&&rnd()<.25)L.hairC=one([0x2a1a12,0x4a3020,0x6a4a30]);else if(rnd()<.12)L.hairC=0x8a8a88;
    const m=new Man(sc,L,{small:true}),k=vis?away.kit:home.kit,coat=one(COATS),shirt=fan||vis?rnd()<.82:false,jac=!shirt,top=jac?(fan&&rnd()<.5?k.c1:coat):k.a;
    m.dress(shirt?{...k,sp:'',k:0x111111}:{a:top,b:top,n:top,no:top,p:'plain',c1:top,c2:top,s:0x16181e,k:0x111111,sp:'',mono:''},'','');m.u.uShort.value.set(one([0x16181e,0x1c2434,0x2c3038,0x3a3a3c,0x5a5648]));
    const sl=jac?top:rnd()<.35?one([0x14161a,0xe8e8e4,k.a]):null;m.gear(sl,true);m.setLod(1);
    const ex=[],put=(o,x,y,z,sx,sy,sz)=>{o.userData.at=[x,y,z];o.scale.set(sx,sy,sz);ex.push(o)};
    if(woman){put(mesh(ball,std(L.hairC,.6)),0,.045,-.030,.098,.150+rnd()*.06,.090)}
    const hat=rnd();if(hat<.16)put(mesh(cap,std(one([k.a,k.c1,0x14161a,0xe8e6e0]))),0,.115,.012,.098,.090,.112);if(hat<.10)put(mesh(box,std(0x14161a)),0,.122,.125,.12,.010,.08);
    if(fan&&rnd()<.42){const c=std(one([k.a,k.c1,k.c2]));put(mesh(tor,c),0,-.060,.012,1,1,1);ex.at(-1).userData.flat=1;put(mesh(box,c),.045,-.19,.105,.055,.24,.02)}
    const sheet=fan&&rnd()<.17?mesh(box,new T.MeshStandardMaterial({map:scarf(k,home),roughness:.9})):null;
    const mode=rnd();for(let r=0;r<3;r++){m.yaw=(rnd()-.5)*.55;m.over=q=>{
        if(r===0){if(mode<.22){q.arm(0,V(.10,-.75,.62),1,.55);q.arm(1,V(-.10,-.75,.62),1,.55)}else if(mode<.36)q.arm(1,V(-.18,-.55,.75),1,1.1)}
        else if(r===1){q.arm(0,V(.16,-.42,.85),1,.55);q.arm(1,V(-.16,-.42,.85),1,.55)}
        else if(sheet){q.arm(0,V(.42,.86,.22),1,.02);q.arm(1,V(-.42,.86,.22),1,.02)}
        else{const a=.25+.45*rnd();q.arm(0,V(a,.95,.22),mode<.5||mode>.75?1:.0,.12);q.arm(1,V(-a,.95,.22),mode>.2?1:.0,.12)}};
      m.animate(.1,0);const H=m.head,c=Math.cos(m.yaw),s=Math.sin(m.yaw);for(const o of ex){const[x,y,z]=o.userData.at;o.position.set(H.x+x*c+z*s,H.y+y,H.z-x*s+z*c);o.rotation.set(o.userData.flat?1.45:0,o.userData.flat?0:m.yaw,0)}
      if(sheet){sheet.visible=r===2;const a=m.handP[0],b=m.handP[1];sheet.position.set((a.x+b.x)/2,(a.y+b.y)/2+.02,(a.z+b.z)/2+.05);sheet.scale.set(Math.max(.5,a.distanceTo(b)+.12),.17,.015);sheet.rotation.set(0,m.yaw,0)}
      const n=i*3+r,x=n%COL,y=n/COL|0;rt.viewport.set(x*CW,y*CH,CW,CH);rt.scissor.set(x*CW,y*CH,CW,CH);rt.scissorTest=true;renderer.setRenderTarget(rt);renderer.render(sc,cam)}
    for(const o of ex){sc.remove(o);o.material.dispose()}if(sheet){sc.remove(sheet);sheet.material.map.dispose();sheet.material.dispose()}m.dispose()}
  rt.viewport.set(0,0,COL*CW,ROWS*CH);rt.scissorTest=false;renderer.setRenderTarget(old);renderer.setClearColor(oc,oa);renderer.autoClear=ac;renderer.toneMapping=tm;renderer.shadowMap.autoUpdate=sh;return rt}
const lum=c=>{const x=new T.Color(c).convertLinearToSRGB();return x.r*.3+x.g*.59+x.b*.11};
function scarf(k,t){const x=new T.CanvasTexture(cvs(256,48,g=>{const b=lum(k.a)>.7&&lum(k.c1)<.7?k.c1:k.a,f=lum(b)>.4?0x101418:0xf2f2ee;g.fillStyle=css(b);g.fillRect(0,0,256,48);g.fillStyle=css(f);for(const a of[0,14,228,242])g.fillRect(a,0,8,48);g.font='900 36px "Saira Condensed",Arial';g.textAlign='center';g.textBaseline='middle';g.fillText(t.s,128,26)}));x.colorSpace=T.SRGBColorSpace;return x}

/** where people sit: every row follows the rounded bowl, and the stairs run straight up through all rows */
export function seats(cx,cz,step){const out=[];for(const[r0,h0,rows,dep,rise]of[ROW1,ROW2]){const B=r0+6;for(let r=0;r<rows;r++){const R=B+(r+.45)*dep,h=h0+(r+.5)*rise;let s0=0;
    const run=(len,base,f)=>{const n=Math.round(len/step);for(let i=0;i<n;i++){const t=(i+.5)/n,s=s0+t*base,k=len/base,a=(s%AISLE)*k;if(a<1.25)continue;const d=((s-.55+DOOR/2)%DOOR)-DOOR/2;if(Math.abs(d)<1.9/k&&r>5.6&&r<11.2)continue;out.push([...f(t),h,r,r0===ROW1[0]?0:1,s])}s0+=base};
    const arc=(x,z,a0)=>run(R*Math.PI/2,B*Math.PI/2,t=>{const a=a0+t*Math.PI/2;return[x+Math.cos(a)*R,z+Math.sin(a)*R,Math.cos(a),Math.sin(a)]});
    arc(cx,cz,0);run(2*cx,2*cx,t=>[cx-2*cx*t,cz+R,0,1]);arc(-cx,cz,Math.PI/2);run(2*cz,2*cz,t=>[-cx-R,cz-2*cz*t,-1,0]);arc(-cx,-cz,Math.PI);run(2*cx,2*cx,t=>[-cx+2*cx*t,-cz-R,0,-1]);arc(cx,-cz,Math.PI*1.5);run(2*cz,2*cz,t=>[cx+R,-cz+2*cz*t,1,0])}}return out}

export function buildCrowd(scene,renderer,home,away,q,env,PX,PZ,ROOF){const jp=home.id==='jpn'||home.lg==='j',rt=atlas(renderer,env,home,away,jp),tA=rt.texture,pos=[];
  for(const[x,z,nx,nz,h,r,tier,s]of seats(PX-6,PZ-6,.53/q.crowd)){if(rnd()<.022+.03*tier)continue;if(home.flag&&x>PX&&!tier&&Math.abs(z)<11&&r>1&&r<18)continue;const visit=x<-PX&&z>4&&tier===0&&r>3,end=x>PX&&Math.abs(z)<PZ&&!tier,u=rnd();
    const who=visit?23+(rnd()*5|0):u<(end?.94:tier?.62:.70)?rnd()*23|0:28+(rnd()*12|0);pos.push([x+(rnd()-.5)*.10,h,z+(rnd()-.5)*.10,who,Math.atan2(-nx,-nz),visit?1:0,end||visit?1:rnd()<.16?1:0,tier])}
  const g=new T.InstancedBufferGeometry(),pl=new T.PlaneGeometry(2*X0,Y1-Y0);pl.translate(0,(Y0+Y1)/2,0);g.index=pl.index;for(const n of['position','uv','normal'])g.setAttribute(n,pl.attributes[n]);
  const A=new Float32Array(pos.length*4),B=new Float32Array(pos.length*4);pos.forEach((p,i)=>{A.set([p[0],p[1],p[2],p[3]],i*4);B.set([p[6],rnd(),rnd(),p[5]],i*4)});g.setAttribute('aA',new T.InstancedBufferAttribute(A,4));g.setAttribute('aB',new T.InstancedBufferAttribute(B,4));g.instanceCount=pos.length;
  const u={tA:{value:tA},uT:{value:0},uEx:{value:new T.Vector2(.1,.1)},uL:{value:1},uSun:{value:new T.Vector4(0,1,0,0)},uF:{value:new T.Vector4(0,0,0,0)}};
  const m=new T.ShaderMaterial({uniforms:u,side:T.DoubleSide,alphaToCoverage:true,blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.ZeroFactor,blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor/* what is far stays far, also along the outlines */,vertexShader:`attribute vec4 aA,aB;uniform float uT;uniform vec2 uEx;varying vec2 vU;varying vec3 vS;varying float vF;uniform vec4 uSun,uF;${ROOF}
void main(){float ex=aB.w>.5?uEx.y:uEx.x,stand=aB.x;
   // calm: seated, a few clap. The better the moment, the more of them are on their feet with their arms in the air
   float th=aB.y*.92+.04-stand*.22,on=smoothstep(th-.08,th+.08,ex);float beat=uT*(1.5+.9*stand+aB.z*.35)+aB.y*7.,ph=fract(beat);
   float clap=step(.80-.35*stand,fract(aB.z*13.7+floor(uT*.13+aB.y*9.)*.37));float pose=on>.5?(ph<.55+.3*aB.z?2.:1.):(clap>.5&&ph<.5?1.:0.);
   float up=max(on,stand);float jump=on*max(0.,sin(ph*6.283))*.13*(.5+aB.y);
   float n=aA.w*3.+pose;vec2 cell=vec2(mod(n,${COL}.),floor(n/${COL}.));vU=(cell+vec2(uv.x,uv.y))/vec2(${COL}.,${ROWS}.);
   float sz=.94+.12*aB.y;vec3 p=position*vec3(sz*(aB.z<.5&&pose<.5?-1.:1.),sz,1.);p.y+=-.10-.40*(1.-up)+jump+.012*sin(uT*1.6+aB.y*60.);
   vec2 tc=cameraPosition.xz-aA.xz;float an=atan(tc.x,tc.y),c=cos(an),s=sin(an);p=vec3(p.x*c+p.z*s,p.y,-p.x*s+p.z*c);p.x+=.02*sin(uT*.8+aB.z*50.);
   vec3 tint=mix(vec3(1.05,1.,.94),vec3(.94,.98,1.06),aB.z)*(.80+.36*fract(aB.y*17.3));
   float deep=aA.y<13.?smoothstep(2.,13.,aA.y):smoothstep(13.5,29.,aA.y);float lit=mix(1.22-.52*deep,mix(.60,1.75,roofSun(aA.xyz+vec3(0.,.8,0.),uSun.xyz)),uSun.w);
   vS=tint*lit*mix(.30,1.,smoothstep(.10,.58,uv.y+.20*up-.12));vF=1.-exp(-pow(length(cameraPosition-aA.xyz)*uF.w,2.));gl_Position=projectionMatrix*viewMatrix*vec4(p+aA.xyz,1.);}`,
   fragmentShader:`uniform sampler2D tA;uniform float uL;uniform vec4 uF;varying vec2 vU;varying vec3 vS;varying float vF;void main(){vec4 c=texture2D(tA,vU);float k=1.-c.a,a=clamp((k-.42)/max(fwidth(k),.0002)+.5,0.,1.);if(a<.02)discard;gl_FragColor=vec4(mix(c.rgb/max(k,.01)*vS*uL,uF.rgb,vF),a);}`});
  const cr=new T.Mesh(g,m);cr.frustumCulled=false;scene.add(cr);(scene.userData.free??=[]).push(rt);return{u,pos,count:pos.length}}

// ---------- banners the supporters have hung on the wall
export function banners(home){const k=home.kit,jp=home.id==='jpn'||home.lg==='j',P=home.P.slice(1).map(p=>p.n);const W=[...(jp?['共に闘え','勝利を我らに','誇りを胸に','ここが俺たちの家','最後まで走れ','WE ARE WITH YOU','THE 12TH MAN','魂を込めろ','BLUE HEART']:['NEVER ALONE','THE 12TH MAN','OUR CITY OUR CLUB','SEMPRE AVANTI','NORTH STAND','TILL THE END','FAMILIA','ONE LOVE']),...P.slice(0,8),home.n];
  const t=new T.CanvasTexture(cvs(4096,80,(g,w,h)=>{g.fillStyle='#2b2e33';g.fillRect(0,0,w,h);for(let i=0;i<60;i++){g.fillStyle=`rgba(${rnd()<.5?'0,0,0':'255,255,255'},${.02+rnd()*.05})`;g.fillRect(rnd()*w,0,20+rnd()*200,h)}let x=10,i=rnd()*9|0;while(x<w-120){const s=W[i++%W.length],c=one([[k.a,k.n],[k.a,k.n],[0xb4b6b2,k.a],[k.c1,k.c2],[0x14161a,0xc8c8c4],[0xb4b6b2,0x14161a]]),hh=52+rnd()*22,y=4+rnd()*4;g.font=`900 ${hh*.62|0}px "Saira Condensed","Hiragino Sans","Noto Sans JP",Arial,sans-serif`;const wd=g.measureText(s).width+34;if(x+wd>w-10)break;
      g.save();g.translate(x+wd/2,y+hh/2);g.rotate((rnd()-.5)*.006);g.fillStyle=css(c[0]);g.fillRect(-wd/2,-hh/2,wd,hh);const q=g.createLinearGradient(-wd/2,0,wd/2,0);for(let j=0;j<=12;j++)q.addColorStop(j/12,`rgba(0,0,0,${(rnd()*.20).toFixed(2)})`);g.fillStyle=css(c[1]);g.textAlign='center';g.textBaseline='middle';g.fillText(s,0,2);g.fillStyle=q;g.fillRect(-wd/2,-hh/2,wd,hh);g.restore();x+=wd+(rnd()<.7?5:60+rnd()*160)}}));t.wrapS=T.RepeatWrapping;t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;return t}

// ---------- the ways in: a lit doorway in a concrete frame, standing where the rows leave a gap
export function doors(cx,cz){const o=[];for(const[r0,h0,,dep,rise]of[ROW1,ROW2]){const B=r0+6,R=B+6.1*dep,h=h0+6.0*rise,H=5.2*rise;let s0=0;const run=(base,f)=>{for(let s=Math.ceil((s0-.55)/DOOR)*DOOR+.55;s<s0+base;s+=DOOR)o.push([...f((s-s0)/base),h,H]);s0+=base},arc=(x,z,a0)=>run(B*Math.PI/2,t=>{const a=a0+t*Math.PI/2;return[x+Math.cos(a)*R,z+Math.sin(a)*R,Math.cos(a),Math.sin(a)]});
    arc(cx,cz,0);run(2*cx,t=>[cx-2*cx*t,cz+R,0,1]);arc(-cx,cz,Math.PI/2);run(2*cz,t=>[-cx-R,cz-2*cz*t,-1,0]);arc(-cx,-cz,Math.PI);run(2*cx,t=>[-cx+2*cx*t,-cz-R,0,-1]);arc(cx,-cz,Math.PI*1.5);run(2*cz,t=>[cx+R,-cz+2*cz*t,1,0])}
  const t=new T.CanvasTexture(cvs(192,160,(g,w,h)=>{g.fillStyle='#4a4d52';g.fillRect(0,0,w,h);const q=g.createLinearGradient(0,20,0,h);q.addColorStop(0,'#0c0b0a');q.addColorStop(.35,'#3a3226');q.addColorStop(1,'#7a6a4c');g.fillStyle=q;g.fillRect(20,26,w-40,h);g.fillStyle='rgba(0,0,0,.45)';g.beginPath();g.moveTo(20,26);g.lineTo(62,52);g.lineTo(62,h);g.lineTo(20,h);g.moveTo(w-20,26);g.lineTo(w-62,52);g.lineTo(w-62,h);g.lineTo(w-20,h);g.fill();g.fillStyle='#d8f0e0';g.fillRect(w/2-16,8,32,11);g.fillStyle='#0a7a3a';g.fillRect(w/2-14,10,28,7);for(const x of[78,104]){g.fillStyle='#15151a';g.fillRect(x,72,13,h);g.beginPath();g.arc(x+6,66,6,0,7);g.fill()}}));t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return{at:o,t}}

// ---------- people beside the pitch: posed once, frozen, drawn as instances
export function buildStaff(scene,renderer,home,away,q,PX,PZ,out){const jp=home.id==='jpn'||home.lg==='j',M4=new T.Matrix4(),E=new T.Euler(),Q=new T.Quaternion(),all=[];
  const dark={a:0x16181d,b:0x16181d,n:0x16181d,no:0x16181d,p:'plain',c1:0x16181d,c2:0x16181d,s:0x16181d,k:0x16181d,sp:'',mono:''},same=(c,o={})=>({...dark,a:c,b:c,n:c,no:c,c1:c,c2:c,...o});
  const sit=m=>{m.lift=-.40;m.floor=true;m.leg(1,-1.45,-.10,.02,1);m.leg(-1,-1.45,.10,.05,1)};
  const group=(kit,sleeve,pose,at,o={})=>{if(!at.length)return;for(let v=0;v<Math.min(2,at.length);v++){const L=makeLook(rnd,jp&&!o.away?6:undefined);L.size=o.size||1;L.boot=o.boot??[0x1a1b1e,0xe8e8e4][v&1];L.boot2=0x8a8c90;const m=new Man(scene,L,{small:true});m.dress(kit,o.num||'','');renderer.initTexture(m.u.tKit.value);m.gear(sleeve,o.legs!==false);m.over=pose;m.yaw=0;m.animate(.1,0);m.u.uFar=FAR;const mine=at.filter((_,i)=>i%2===v).map(([x,z,yaw,y=0])=>{const s=.96+rnd()*.07;return{x,z,m:new T.Matrix4().compose(V(x,y,z),Q.setFromEuler(E.set(0,yaw,0)),V(s,s,s))}});
      const im=[1,2].map(l=>{const k=new T.InstancedMesh(m.bake(l),m.mat,mine.length);k.castShadow=!!o.shadow;k.receiveShadow=true;k.frustumCulled=false;k.count=0;scene.add(k);return k});m.frozen();all.push({mine,im,shadow:!!o.shadow,key:-1})}};
  // only those the eye can see, and only the close ones with all their detail
  const R2=(q.low?9:20)**2;out.staff=(p,f)=>{for(const g of all){let key=0;const n=[0,0];g.mine.forEach((s,i)=>{const dx=s.x-p.x,dz=s.z-p.z,d=dx*dx+dz*dz,see=dx*f.x+dz*f.z>-1.5||g.shadow&&d<900;s.l=!see?-1:d<R2?0:1;key=(key*3+s.l+1)%1e9});if(key===g.key)continue;g.key=key;for(const s of g.mine)if(s.l>=0)g.im[s.l].setMatrixAt(n[s.l]++,s.m);g.im.forEach((k,l)=>{k.count=n[l];k.visible=n[l]>0;k.instanceMatrix.needsUpdate=true})}};
  const down=m=>{m.arm(0,V(.22,-1,.05),1,.05);m.arm(1,V(-.22,-1,.05),1,.05)},behind=m=>{m.arm(0,V(.30,-.95,-.32),1,-.1);m.arm(1,V(-.30,-.95,-.32),1,-.1)},folded=m=>{m.arm(0,V(.12,-.80,.42),1,.75);m.arm(1,V(-.12,-.80,.42),1,.75)};
  // stewards look at the stands, some at the pitch
  const st=[];for(let i=-3;i<=3;i++)for(const s of[-1,1]){if(s>0&&Math.abs(i)<2)continue;st.push([i*14.5+(rnd()-.5)*3,s*(PZ+6.3),(rnd()<.72?s>0?0:Math.PI:s>0?Math.PI:0)+(rnd()-.5)*.5])}for(const s of[-1,1])for(const z of[-27,-13,14,28])st.push([s*(PX+6.9),z,(rnd()<.72?s*Math.PI/2:-s*Math.PI/2)+(rnd()-.5)*.5]);
  group(same(0xcfe81e,{b:0xb8bcc0,p:'hoops'}),0x1a1c22,behind,st);
  // photographers behind the boards
  const ph=[];for(const s of[-1,1])for(const z of[-21,-18.6,-15.8,-12,-8.2,7.6,9.8,13.4,16.5,20])if(rnd()<.85)ph.push([s*(PX+5.7),z+(rnd()-.5),-s*Math.PI/2+(z>0?.25:-.25)*s]);
  group(same(one([0x2a66c8,0xe06a1c,0x1f8a5a]),{n:0xffffff}),0x24262c,m=>{sit(m);m.arm(0,V(.20,-.18,.90),1,.62);m.arm(1,V(-.20,-.18,.90),1,.62)},ph,{num:'48'});
  {const c=new T.InstancedMesh(new T.CylinderGeometry(.045,.065,.36,10).rotateX(Math.PI/2),new T.MeshStandardMaterial({color:0xd8d8d4,roughness:.5}),ph.length),b=new T.InstancedMesh(new T.BoxGeometry(.16,.12,.09),new T.MeshStandardMaterial({color:0x101114,roughness:.6}),ph.length);ph.forEach(([x,z,yaw],i)=>{const f=V(Math.sin(yaw),0,Math.cos(yaw));Q.setFromEuler(E.set(0,yaw,0));M4.compose(V(x+f.x*.52,1.30,z+f.z*.52),Q,V(1,1,1));c.setMatrixAt(i,M4);M4.compose(V(x+f.x*.30,1.30,z+f.z*.30),Q,V(1,1,1));b.setMatrixAt(i,M4)});for(const o of[c,b]){o.frustumCulled=false;scene.add(o)}}
  // the benches and the two coaches
  for(const[s,t]of[[-1,home],[1,away]]){const ch=[],tc=new T.Color(t.kit.a).multiplyScalar(.8).getHex();for(let i=0;i<7;i++)ch.push([s*13-3.6+i*1.2,PZ+6.45,Math.PI+(rnd()-.5)*.4]);group({...same(tc),n:t.kit.n},tc,m=>{sit(m);folded(m)},ch,{away:s>0});
    group(dark,0x16181d,s<0?folded:m=>{down(m);m.arm(0,V(.35,-.2,.8),1,.35)},[[s*10.5+(rnd()-.5),PZ+2.3,Math.PI+(rnd()-.5)*.6]],{away:s>0,shadow:true});group({...same(tc),n:t.kit.n},tc,folded,[[s*15.5,PZ+3.4,Math.PI+.2]],{away:s>0,shadow:true})}
  // ball boys
  const bk=[];for(const s of[-1,1]){for(const x of[-38,-22,22,38])bk.push([x,s*(PZ+3.0),s>0?Math.PI:0]);for(const z of[-24,24])bk.push([s*(PX+3.6),z,-s*Math.PI/2])}group({...same(home.kit.a),n:home.kit.n,s:0x16181d},home.kit.a,behind,bk,{size:.84})}
