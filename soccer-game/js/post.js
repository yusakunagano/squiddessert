// HDR render target -> bloom -> tone mapping, lens, grain
import * as T from '../lib/three.module.min.js';
const VS='varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}';
export function makePost(r,q){const o={type:T.HalfFloatType,colorSpace:T.LinearSRGBColorSpace};const rt=new T.WebGLRenderTarget(4,4,{...o,samples:q.msaa}),bl=[0,1,2,3].map(()=>[new T.WebGLRenderTarget(4,4,{...o,depthBuffer:false}),new T.WebGLRenderTarget(4,4,{...o,depthBuffer:false})]);
  const sc=new T.Scene(),cam=new T.OrthographicCamera(-1,1,1,-1,0,1),quad=new T.Mesh(new T.PlaneGeometry(2,2));quad.frustumCulled=false;sc.add(quad);const mat=(u,f)=>new T.ShaderMaterial({uniforms:u,vertexShader:VS,fragmentShader:f,depthTest:false,depthWrite:false});
  const down=mat({t:{value:null},p:{value:new T.Vector2()},k:{value:0}},`uniform sampler2D t;uniform vec2 p;uniform float k;varying vec2 v;void main(){vec3 c=vec3(0.);for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)c+=min(texture2D(t,v+vec2(x,y)*p).rgb,vec3(12.));c/=9.;if(k>.5){float l=max(c.r,max(c.g,c.b));c*=smoothstep(.85,2.2,l);}gl_FragColor=vec4(c,1.);}`);
  const blur=mat({t:{value:null},p:{value:new T.Vector2()}},`uniform sampler2D t;uniform vec2 p;varying vec2 v;void main(){vec3 c=texture2D(t,v).rgb*.196;c+=(texture2D(t,v+p*1.41).rgb+texture2D(t,v-p*1.41).rgb)*.297;c+=(texture2D(t,v+p*3.29).rgb+texture2D(t,v-p*3.29).rgb)*.094;gl_FragColor=vec4(c,1.);}`);
  const U={t:{value:rt.texture},b0:{value:bl[0][0].texture},b1:{value:bl[1][0].texture},b2:{value:bl[2][0].texture},b3:{value:bl[3][0].texture},e:{value:1},time:{value:0},blur:{value:0},fade:{value:0},sat:{value:1.04},asp:{value:1.6}};
  const fin=mat(U,`uniform sampler2D t,b0,b1,b2,b3;uniform float e,time,blur,fade,sat,asp;varying vec2 v;
   vec3 aces(vec3 x){mat3 a=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777),b=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);x=a*x;x=(x*(x+.0245786)-.000090537)/(x*(.983729*x+.432951)+.238081);return clamp(b*x,0.,1.);}
   float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
   void main(){vec2 d=v-.5;float r2=dot(d*vec2(1.,1./asp),d*vec2(1.,1./asp))*1.6;vec3 c;
    if(blur>.01){c=vec3(0.);float j=h(v*917.+time);for(int i=0;i<8;i++){float k=(float(i)+j)/8.;c+=texture2D(t,v-d*k*blur*smoothstep(.05,.5,r2)*.16).rgb;}c/=8.;}else c=texture2D(t,v).rgb;
    float ca=r2*.0022;c.r=mix(c.r,texture2D(t,v+d*ca).r,.8);c.b=mix(c.b,texture2D(t,v-d*ca).b,.8);
    c+=texture2D(b0,v).rgb*.05+texture2D(b1,v).rgb*.055+texture2D(b2,v).rgb*.06+texture2D(b3,v).rgb*.07;
    c*=e*(1.-.42*smoothstep(.12,.62,r2));c=aces(c*1.12);float l=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(l),c,sat);c=pow(c,vec3(1./2.2));c+=(h(v*1231.+fract(time)*17.)-.5)*.022*(1.-l*.6);c*=1.-fade;gl_FragColor=vec4(c,1.);}`);
  const pass=(m,to)=>{quad.material=m;r.setRenderTarget(to);r.render(sc,cam)};let W=0,H=0;
  return{U,size(w,h){W=w;H=h;rt.setSize(w,h);bl.forEach((p,i)=>p.forEach(t=>t.setSize(Math.max(2,w>>(i+2)),Math.max(2,h>>(i+2)))));U.asp.value=w/h},
    render(scene,cam_){r.setRenderTarget(rt);r.clear();r.render(scene,cam_);const au=r.shadowMap.autoUpdate;r.shadowMap.autoUpdate=false;let src=rt;for(let i=0;i<4;i++){const[a,b]=bl[i];down.uniforms.t.value=src.texture;down.uniforms.p.value.set(1/src.width,1/src.height);down.uniforms.k.value=i?0:1;pass(down,a);blur.uniforms.t.value=a.texture;blur.uniforms.p.value.set(1/a.width,0);pass(blur,b);blur.uniforms.t.value=b.texture;blur.uniforms.p.value.set(0,1/a.height);pass(blur,a);src=a}pass(fin,null);r.shadowMap.autoUpdate=au}}}
