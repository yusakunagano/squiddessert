// HDR render target -> bloom -> tone mapping, lens, grain
import * as T from '../lib/three.module.min.js';
const VS='varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}';
export function makePost(r,q){const o={type:T.HalfFloatType,colorSpace:T.LinearSRGBColorSpace};const rt=new T.WebGLRenderTarget(4,4,{...o,samples:q.msaa,...(q.ao?{depthTexture:new T.DepthTexture(4,4,T.UnsignedIntType)}:{})}),ao=q.ao?[0,1].map(()=>new T.WebGLRenderTarget(4,4,{depthBuffer:false})):null,bl=[0,1,2,3].map(()=>[new T.WebGLRenderTarget(4,4,{...o,depthBuffer:false}),new T.WebGLRenderTarget(4,4,{...o,depthBuffer:false})]);
  const sc=new T.Scene(),cam=new T.OrthographicCamera(-1,1,1,-1,0,1),quad=new T.Mesh(new T.PlaneGeometry(2,2));quad.frustumCulled=false;sc.add(quad);const mat=(u,f)=>new T.ShaderMaterial({uniforms:u,vertexShader:VS,fragmentShader:f,depthTest:false,depthWrite:false});
  const down=mat({t:{value:null},p:{value:new T.Vector2()},k:{value:0}},`uniform sampler2D t;uniform vec2 p;uniform float k;varying vec2 v;void main(){vec3 c=vec3(0.);for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)c+=min(texture2D(t,v+vec2(x,y)*p).rgb,vec3(12.));c/=9.;if(k>.5){float l=max(c.r,max(c.g,c.b));c*=smoothstep(.85,2.2,l);}gl_FragColor=vec4(c,1.);}`);
  const blur=mat({t:{value:null},p:{value:new T.Vector2()}},`uniform sampler2D t;uniform vec2 p;varying vec2 v;void main(){vec3 c=texture2D(t,v).rgb*.196;c+=(texture2D(t,v+p*1.41).rgb+texture2D(t,v-p*1.41).rgb)*.297;c+=(texture2D(t,v+p*3.29).rgb+texture2D(t,v-p*3.29).rgb)*.094;gl_FragColor=vec4(c,1.);}`);
  // ambient occlusion: how much of the half-space over each point is taken by things close by
  const DEP='uniform sampler2D dT;uniform vec4 pr;varying vec2 v;float dz(vec2 u){float d=texture2D(dT,u).x*2.-1.;return 2.*pr.z*pr.w/(pr.w+pr.z-d*(pr.w-pr.z));}vec3 vp(vec2 u){return vec3((u*2.-1.)*pr.xy,1.)*dz(u);}\n';
  const dU=ao?{value:rt.depthTexture}:null,prU={value:new T.Vector4()};
  const aoM=ao&&mat({dT:dU,pr:prU,px:{value:new T.Vector2()}},DEP+`uniform vec2 px;
   void main(){vec3 p=vp(v);if(p.z>60.){gl_FragColor=vec4(1.);return;}vec3 l=p-vp(v-vec2(px.x,0.)),r_=vp(v+vec2(px.x,0.))-p,d=p-vp(v-vec2(0.,px.y)),u=vp(v+vec2(0.,px.y))-p;
    vec3 n=normalize(cross(abs(l.z)<abs(r_.z)?l:r_,abs(d.z)<abs(u.z)?d:u));if(dot(n,p)>0.)n=-n;
    float R=.38+p.z*.012,o=0.;vec2 rs=vec2(R/p.z)/pr.xy*.5;rs=min(rs,vec2(.16));float a=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.283;
    for(int i=0;i<12;i++){float k=(float(i)+.5)/12.;float t=a+float(i)*2.399963;vec3 q=vp(v+vec2(cos(t),sin(t))*rs*k)-p;float L=length(q);o+=max(dot(n,q)/(L+.004)-.12,0.)*smoothstep(R*1.6,R*.3,L);}
    gl_FragColor=vec4(vec3(mix(clamp(1.-o/12.*2.3,0.,1.),1.,smoothstep(35.,60.,p.z))),1.);}`);
  const aoB=ao&&mat({t:{value:null},dT:dU,pr:prU,px:{value:new T.Vector2()}},DEP+`uniform sampler2D t;uniform vec2 px;void main(){float z=dz(v),s=0.,w=0.;for(int x=-2;x<=2;x++)for(int y=-2;y<=2;y++){vec2 u=v+vec2(x,y)*px;float k=exp(-abs(dz(u)-z)*14./(1.+z*.15));s+=texture2D(t,u).r*k;w+=k;}gl_FragColor=vec4(vec3(s/w),1.);}`);
  const one=new T.DataTexture(new Uint8Array([255,255,255,255]),1,1);one.needsUpdate=true;
  const U={ao:{value:ao?ao[1].texture:one},mv:{value:new T.Vector2()},t:{value:rt.texture},b0:{value:bl[0][0].texture},b1:{value:bl[1][0].texture},b2:{value:bl[2][0].texture},b3:{value:bl[3][0].texture},e:{value:1},time:{value:0},blur:{value:0},fade:{value:0},sat:{value:.95},asp:{value:1.6}};
  const fin=mat(U,`uniform sampler2D t,b0,b1,b2,b3,ao;uniform vec2 mv;uniform float e,time,blur,fade,sat,asp;varying vec2 v;
   vec3 aces(vec3 x){mat3 a=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777),b=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);x=a*x;x=(x*(x+.0245786)-.000090537)/(x*(.983729*x+.432951)+.238081);return clamp(b*x,0.,1.);}
   float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
   void main(){vec2 d=v-.5;float r2=dot(d*vec2(1.,1./asp),d*vec2(1.,1./asp))*1.6;vec3 c;
    if(blur>.01||dot(mv,mv)>1e-6){c=vec3(0.);float j=h(v*917.+time);for(int i=0;i<8;i++){float k=(float(i)+j)/8.;c+=texture2D(t,v-d*k*blur*smoothstep(.05,.5,r2)*.16+mv*(k-.5)).rgb;}c/=8.;}else c=texture2D(t,v).rgb;
    c*=mix(1.,texture2D(ao,v).r,.85);float ca=r2*.0016;c.r=mix(c.r,texture2D(t,v+d*ca).r,.8);c.b=mix(c.b,texture2D(t,v-d*ca).b,.8);
    c+=texture2D(b0,v).rgb*.05+texture2D(b1,v).rgb*.055+texture2D(b2,v).rgb*.06+texture2D(b3,v).rgb*.07;
    c*=e*(1.-.24*smoothstep(.12,.7,r2));c=aces(c*1.12);float l=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(l),c,sat);c=pow(c,vec3(1./2.2));c+=(h(v*1231.+fract(time)*17.)-.5)*.022*(1.-l*.6);c*=1.-fade;gl_FragColor=vec4(c,1.);}`);
  const pass=(m,to)=>{quad.material=m;r.setRenderTarget(to);r.render(sc,cam)};let W=0,H=0;
  return{U,size(w,h){W=w;H=h;rt.setSize(w,h);if(ao)ao.forEach(t=>t.setSize(Math.max(2,w>>1),Math.max(2,h>>1)));bl.forEach((p,i)=>p.forEach(t=>t.setSize(Math.max(2,w>>(i+2)),Math.max(2,h>>(i+2)))));U.asp.value=w/h},
    render(scene,cam_){r.setRenderTarget(rt);r.clear();r.render(scene,cam_);const au=r.shadowMap.autoUpdate;r.shadowMap.autoUpdate=false;if(ao){const h=Math.tan(cam_.fov*Math.PI/360);prU.value.set(h*cam_.aspect,h,cam_.near,cam_.far);aoM.uniforms.px.value.set(1/W,1/H);pass(aoM,ao[0]);aoB.uniforms.t.value=ao[0].texture;aoB.uniforms.px.value.set(1/ao[0].width,1/ao[0].height);pass(aoB,ao[1])}
      let src=rt;for(let i=0;i<4;i++){const[a,b]=bl[i];down.uniforms.t.value=src.texture;down.uniforms.p.value.set(1/src.width,1/src.height);down.uniforms.k.value=i?0:1;pass(down,a);blur.uniforms.t.value=a.texture;blur.uniforms.p.value.set(1/a.width,0);pass(blur,b);blur.uniforms.t.value=b.texture;blur.uniforms.p.value.set(0,1/a.height);pass(blur,a);src=a}pass(fin,null);r.shadowMap.autoUpdate=au}}}
