// Shared WebGL 2 programs. Procedural material snippets in the game run before lighting.
Flight.shading = {
 vertexHeader:`
precision highp float;
#define varying out
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec2 uv;
layout(location=3) in vec3 color;
layout(location=4) in mat4 instanceMatrix;
uniform mat4 projectionMatrix,viewMatrix,modelMatrix,modelViewMatrix;
uniform mat3 normalMatrix;
uniform vec3 cameraPosition;
vec3 inverseTransformDirection(vec3 v,mat4 m){return normalize(v*mat3(m));}
`,
 fragmentHeader:`
precision highp float;
precision highp sampler2D;
#define varying in
#define texture2D texture
out vec4 pixel;
#define gl_FragColor pixel
uniform vec3 cameraPosition;
uniform mat4 viewMatrix;
`,
 vertex:`
out vec3 surfaceNormal,worldPoint,vertexTint;
out vec2 texCoord;
uniform float pointScale;
void main(){
 vec3 transformed=position,objectNormal=normal;
 mat4 model=modelMatrix;
 #ifdef USE_INSTANCING
 model*=instanceMatrix;
 #endif
 mat3 axes=mat3(model);
 vec3 scaleSq=vec3(dot(axes[0],axes[0]),dot(axes[1],axes[1]),dot(axes[2],axes[2]));
 surfaceNormal=normalize(axes*(normal/max(scaleSq,vec3(.0000001))));
 vec3 transformedNormal=mat3(viewMatrix)*surfaceNormal;
 #include <begin_vertex>
 #include <worldpos_vertex>
 vertexTint=color;
 texCoord=uv;
 vec4 w=model*vec4(transformed,1.);
 worldPoint=w.xyz;
 vec4 eye=viewMatrix*w;
 gl_Position=projectionMatrix*eye;
 gl_PointSize=clamp(pointScale/max(1.,-eye.z),1.,20.);
}`,
 fragment:`
in vec3 surfaceNormal,worldPoint,vertexTint;
in vec2 texCoord;
uniform vec3 baseColor,emission,skyLight,groundLight,keyLight,lightDir,haze;
uniform vec2 fogRange;
uniform float opacity,metal,rough,environment;
uniform mat4 shadowProjection;
uniform sampler2D shadowDepth;
float visibility(vec3 p){
 #ifdef SHADOWS
 vec3 q=(shadowProjection*vec4(p,1.)).xyz;
 float edge=max(abs(q.x-.5),abs(q.y-.5));
 if(edge>.5)return 1.;
 vec2 stepSize=1./vec2(textureSize(shadowDepth,0));
 float v=0.;
 for(int i=0;i<4;i++){
  vec2 d=vec2(i&1,i>>1)-.5;
  v+=step(q.z-.0006,texture(shadowDepth,q.xy+d*stepSize).r);
 }
 return mix(.25*v,1.,smoothstep(.42,.5,edge));
 #else
 return 1.;
 #endif
}
void main(){
 vec4 diffuseColor=vec4(baseColor,opacity);
 #ifdef VERTEX_TINT
 diffuseColor.rgb*=vertexTint;
 #endif
 #include <color_fragment>
 vec3 c=diffuseColor.rgb;
 #ifndef UNLIT
 vec3 normal=mat3(viewMatrix)*normalize(surfaceNormal);
 #include <normal_fragment_maps>
 vec3 N=normalize(normal*mat3(viewMatrix)),V=normalize(cameraPosition-worldPoint);
 if(dot(N,V)<0.)N=-N;
 vec3 H=normalize(lightDir+V),R=reflect(-V,N);
 float nv=max(dot(N,V),.001),nl=max(dot(N,lightDir),0.);
 float shadow=visibility(worldPoint+N*.17);
 vec3 sky=mix(groundLight,skyLight,N.y*.5+.5);
 vec3 bounce=mix(groundLight*.45,haze,smoothstep(-.22,.2,R.y));
 bounce=mix(bounce,vec3(.095,.25,.5),smoothstep(.05,1.,R.y));
 float a2=pow(max(.23,rough),4.);
 float k=(rough+1.)*(rough+1.)*.125;
 float nh=max(dot(N,H),0.),vh=max(dot(V,H),0.);
 float denom=nh*nh*(a2-1.)+1.;
 float D=a2/(3.14159*denom*denom);
 vec3 f0=mix(vec3(.038),c,metal);
 vec3 F=f0+(1.-f0)*pow(1.-vh,5.);
 vec3 spec=D*F/(4.*mix(nv,1.,k)*mix(nl,1.,k));
 vec3 fres=f0+(max(vec3(1.-rough),f0)-f0)*pow(1.-nv,5.);
 vec3 ambient=c*sky*(.76-.38*metal);
 vec3 direct=(c*(1.-metal*.65)+spec)*keyLight*nl*shadow;
 c=ambient+direct+environment*fres*bounce*(1.-.6*rough)+emission;
 c=pow(max(c,vec3(0.)),vec3(.84));
 #endif
 float dist=length(worldPoint-cameraPosition);
 float air=smoothstep(fogRange.x,fogRange.y,dist);
 c=mix(c,haze,air);
 gl_FragColor=vec4(c,opacity);
 #include <tonemapping_fragment>
}`,
 depthVertex:`
uniform mat4 lightVP;
void main(){
 vec4 p=vec4(position,1.);
 #ifdef USE_INSTANCING
 p=instanceMatrix*p;
 #endif
 gl_Position=lightVP*modelMatrix*p;
}`,
 mirrorVertex:`
out vec3 tint;
out float elevation;
uniform vec3 baseColor,lightDir;
void main(){
 mat4 m=modelMatrix;
 #ifdef USE_INSTANCING
 m*=instanceMatrix;
 #endif
 vec4 p=m*vec4(position,1.);
 elevation=p.y;
 vec3 n=normalize(mat3(m)*normal);
 tint=baseColor*(.52+.4*max(dot(n,lightDir),0.));
 p.y=-p.y;
 gl_Position=projectionMatrix*viewMatrix*p;
}`,
 mirrorFragment:`
in vec3 tint;
in float elevation;
void main(){if(elevation<.12)discard;pixel=vec4(tint,1.);}`,
 spriteVertex:`
layout(location=8) in vec4 centerSize;
layout(location=9) in vec4 spriteTint;
layout(location=10) in vec2 angleHeight;
out vec2 texCoord;
out vec4 tint;
void main(){
 vec4 p=viewMatrix*vec4(centerSize.xyz,1.);
 vec2 wh=vec2(centerSize.w,angleHeight.y);
 float c=cos(angleHeight.x),s=sin(angleHeight.x);
 p.xy+=mat2(c,s,-s,c)*(position.xy*wh);
 gl_Position=projectionMatrix*p;
 texCoord=uv;tint=spriteTint;
}`,
 spriteFragment:`
in vec2 texCoord;
in vec4 tint;
uniform sampler2D imageMap;
void main(){pixel=texture(imageMap,texCoord)*tint;}`,
 screenVertex:`
out vec2 texCoord;
void main(){texCoord=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(texCoord*2.-1.,0.,1.);}`,
 screenFragment:`
in vec2 texCoord;
uniform sampler2D sceneColor;
uniform sampler2D glowMap;
uniform vec2 texel;
uniform float exposure,airflow,clock;
uniform vec4 jets[2];
float plumeMask(vec2 uv,vec4 axis){
 vec2 ratio=vec2(texel.y/texel.x,1.);
 vec2 v=(axis.zw-axis.xy)*ratio,q=(uv-axis.xy)*ratio;
 float f=clamp(dot(q,v)/max(.00001,dot(v,v)),0.,1.);
 float r=length(q-f*v);
 return smoothstep(0.,.24,f)*(1.-smoothstep(.36,1.,f))*(1.-smoothstep(.006,.033,r));
}
void main(){
 vec2 p=texCoord,t=texel;
 #ifndef BLOOM
 if(airflow>0.){
  float m=max(plumeMask(p,jets[0]),plumeMask(p,jets[1]));
  p+=vec2(sin(p.y*656.+clock*29.),cos(p.x*387.-clock*18.))*.00165*m;
 }
 #endif
 vec3 a=texture(sceneColor,p).rgb;
 vec3 l=texture(sceneColor,p-vec2(t.x,0.)).rgb;
 vec3 r=texture(sceneColor,p+vec2(t.x,0.)).rgb;
 vec3 u=texture(sceneColor,p+vec2(0.,t.y)).rgb;
 vec3 d=texture(sceneColor,p-vec2(0.,t.y)).rgb;
 vec3 avg=(l+r+u+d)*.25;
 #ifdef BLOOM
 vec3 c=mix(a,avg,.65);
 pixel=vec4(c*smoothstep(.7,1.,dot(c,vec3(.21,.72,.07))),1.);
 #else
 vec3 c=mix(a,avg,.42*smoothstep(.08,.6,length(a-avg)));
 vec3 glow=texture(glowMap,p).rgb*.4;
 for(int i=0;i<6;i++){
  float angle=float(i)*1.0472;
  glow+=texture(glowMap,p+vec2(cos(angle),sin(angle))*t*9.).rgb*.1;
 }
 c+=glow*.25;
 if(airflow>0.){
  vec2 ray=p-vec2(.5,.56);
  float edge=smoothstep(.34,.66,length(ray));
  c=mix(c,texture(sceneColor,p-.016*ray*airflow).rgb,.38*edge*airflow);
 }
 c*=exposure;
 vec3 film=clamp(c*(2.51*c+.03)/(c*(2.43*c+.59)+.14),0.,1.);
 c=mix(c,film,.42);
 c=mix(vec3(dot(c,vec3(.21,.72,.07))),c,1.1);
 c=(c-.5)*1.06+.50;
 c*=1.-.42*dot(p-.5,p-.5);
 pixel=vec4(c,1.);
 #endif
}`
};
