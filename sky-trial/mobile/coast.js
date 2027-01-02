// Coastal flight study. All meshes, paint and surface maps are generated locally.
Flight.coast=(()=>{
 const F=Flight;
 function mesh(pos,idx,uv){
  const g=new F.BufferGeometry();
  g.setAttribute('position',new F.Float32BufferAttribute(pos,3));
  if(uv)g.setAttribute('uv',new F.Float32BufferAttribute(uv,2));
  g.setIndex(idx);g.computeVertexNormals();return g
 }
 // Top projection in airframe coordinates. Paint is baked once with mipmaps.
 function livery(){
  const c=document.createElement('canvas');c.width=c.height=1024;
  const p=c.getContext('2d');p.translate(512,512);p.scale(128,128);
  p.fillStyle='#c1cccf';p.fillRect(-4,-4,8,8);
  for(const side of [-1,1]){
   p.save();p.scale(side,1);
   function path(points,fill,stroke,width=.012){
    p.beginPath();for(const [x,y] of points)p.lineTo(x,y);
    if(fill){p.fillStyle=fill;p.fill()}
    if(stroke){p.strokeStyle=stroke;p.lineWidth=width;p.stroke()}
   }
   path([[0,-4],[.39,-1],[.29,1.6],[.12,3],[0,3]],'#273c4c');
   path([[.42,-2],[.68,-.89],[3.7,1.15],[3.7,2],[.7,-.35]],'#233649');
   path([[.65,-.88],[3.7,1.18],[3.7,1.41],[.72,-.69]],'#ff7522');
   path([[.4,1.65],[2.7,2.29],[2.7,3.5],[.4,3.5]],'#223343');
   p.fillStyle='#ef5c13';p.fillRect(3.04,-1,.22,4);p.fillRect(1.68,2,.19,1);
   for(let i=0;i<12;i++){
    const z=-2.8+i*.43;
    path([[0,z],[.66,z],[1.13,z+.27],[2.5,z+.36],[3.5,z+.35]],null,'#384453aa');
    path([[0,z+.021],[.66,z+.021],[1.13,z+.291],[2.5,z+.381]],null,'#ffffff80');
   }
   for(let i=0;i<6;i++){
    const x=.46+i*.51;
    path([[x,-1.2],[x,1.02],[x+.19,1.2],[x+.19,2.8]],null,'#34445299');
    p.fillStyle='#313846aa';
    for(let j=0;j<33;j++)p.fillRect(x+.024,j*.074-.87,.015,.015)
   }
   for(let i=0;i<7;i++){p.fillStyle='#1e2933';p.fillRect(.49,.25+i*.067,.26,.028)}
   p.fillStyle='#203146';p.beginPath();p.arc(2.38,1,.22,0,Math.PI*2);p.fill();
   path([[2.38,.81],[2.5,1.14],[2.38,1.05],[2.26,1.14]],'#fff3cd');
   p.restore()
  }
  return c
 }
 function fighter(time){
  const jet=new F.Group();jet.scale.setScalar(.85);
  function shell(material){
   const pos=[],idx=[],uv=[];
   // Elliptical frames from nose to tail, with optional sweep and dihedral.
   function loft(frames,n=20,axis=0){
    const start=pos.length/3;
    frames.forEach(([z,x,y,r,h],j)=>{
     for(let k=0;k<n;k++){
      const a=k*Math.PI*2/n,b=r*Math.cos(a),d=h*Math.sin(a);
      const X=x+(axis===0?b:axis===2?d:0),Y=y+(axis===2?0:d),Z=z+(axis?b:0);
      pos.push(X,Y,Z);uv.push(.5+X/8,.5+Z/8);
      if(j){const u=start+j*n+k,v=start+j*n+(k+1)%n;idx.push(u-n,v-n,u,u,v-n,v)}
     }
    })
   }
   function build(){jet.add(new F.Mesh(mesh(pos,idx,uv),material))}
   return {loft,build}
  }
  const paint=new F.MeshStandardMaterial({metalness:.57,roughness:.32,envMapIntensity:.69});
  paint.paintMap=livery();
  paint.onBeforeCompile=sh=>{
   sh.fragmentShader='uniform sampler2D paintMap;\n'+sh.fragmentShader.replace('#include <color_fragment>',
    'diffuseColor.rgb*=texture(paintMap,texCoord).rgb;')
  };
  const hull=shell(paint),metal=shell(new F.MeshStandardMaterial({color:0x384655,metalness:.74,roughness:.31,envMapIntensity:1.25}));
  const glass=shell(new F.MeshStandardMaterial({color:0x183448,metalness:.69,roughness:.15,envMapIntensity:2.6}));
  const stripe=shell(new F.MeshStandardMaterial({color:0xfa6015,roughness:.38,emissive:0x411100}));
  const hot=shell(new F.MeshBasicMaterial({color:0xffefa3}));
  hull.loft([[-3.85,0,-.12,.008,.008],[-3,0,-.05,.24,.22],[-2.25,0,0,.34,.32],[-1.45,0,0,.49,.4],[-.74,0,.02,.76,.43],[.38,0,.04,1.11,.34],[1.65,0,.03,.95,.23],[2.58,0,.02,.1,.04],[2.9,0,0,.005,.005]],36);
  glass.loft([[-2.35,0,.25,.03,.04],[-2.04,0,.31,.21,.21],[-1.61,0,.37,.285,.32],[-1.2,0,.39,.31,.34],[-.62,0,.4,.265,.21],[-.21,0,.39,.04,.025]]);
  metal.loft([[-1.29,0,.39,.31,.35],[-1.24,0,.39,.32,.356]]);
  for(const s of [-1,1]){
   hull.loft([[.04,.38*s,0,1.92,.165],[.37,1.24*s,.01,1.18,.114],[1.04,2.68*s,.08,.57,.055],[1.41,3.49*s,.16,.32,.032],[1.42,3.51*s,.16,.31,.002]],16,1);
   hull.loft([[2,.59*s,0,.86,.08],[2.54,1.96*s,-.14,.36,.033],[2.55,1.99*s,-.14,.34,.004]],12,1);
   metal.loft([[1.74,.86*s,.08,.91,.085],[2.24,1.21*s,1.26,.44,.043]],14,2);
   stripe.loft([[2.24,1.21*s,1.26,.446,.045],[2.34,1.26*s,1.47,.36,.019],[2.34,1.26*s,1.48,.35,.001]],14,2);
   const x=.52*s;
   hull.loft([[-1.39,x,-.02,.03,.04],[-.7,x,-.08,.4,.31],[.72,x,.03,.47,.42],[1.64,x,.05,.414,.4],[2.19,x,.05,.37,.36]]);
   metal.loft([[2.15,x,.05,.38,.37],[2.36,x,.05,.4,.39],[2.41,x,.05,.355,.35],[2.78,x,.05,.32,.32],[2.82,x,.05,.285,.285],[2.72,x,.05,.26,.26]],32);
   hot.loft([[2.74,x,.05,.26,.26],[2.75,x,.05,.001,.001]]);
   const flame=new F.Mesh(meshJet(),new F.ShaderMaterial({transparent:true,depthWrite:false,blending:F.AdditiveBlending,uniforms:{time},
    vertexShader:`varying float t;uniform float time;void main(){
     vec3 p=position;t=p.z;p.z*=1.55+.11*sin(time*41.);gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
    fragmentShader:`varying float t;void main(){
     vec3 c=mix(vec3(1.,.52,.095),vec3(.21,.46,1.),smoothstep(.1,.75,t));
     gl_FragColor=vec4(c,(1.-t)*(.62+.2*cos(t*32.)));}`}));
   flame.position.set(x,.05,2.8);jet.add(flame)
  }
  for(const section of [hull,metal,glass,stripe,hot])section.build();
  return jet
 }
 function meshJet(){
  const pos=[],idx=[];
  for(let j=0;j<=12;j++)for(let k=0;k<16;k++){
   const a=k*Math.PI/8,t=j/12,r=(.263+.025*Math.sin(t*24))*(1-t*t);
   pos.push(r*Math.cos(a),r*Math.sin(a),t);
   const i=j*16+k,l=j*16+(k+1)%16;
   if(j)idx.push(i-16,l-16,i,i,l-16,l)
  }
  return mesh(pos,idx)
 }
 // Repeatable canopy clusters anchored to the actual ridge vertices.
 function forest(surface,high,variant,tower){
  const pos=[],idx=[],uv=[],p=surface.attributes.position.array;
  let state=79+variant;
  const rand=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296);
  const count=tower?(high?99:36):(high?192:62);
  for(let i=0;i<count;i++){
   const k=3*Math.floor((.31+.66*rand())*p.length/3);
   const x=p[k],z=p[k+2],y=p[k+1];
   if(tower&&y<.64)continue;
   const w=(.027+.058*rand())*(high?1:1.3),h=tower?w*.44:w*1.15,t=rand(),start=pos.length/3;
   for(let j=0;j<4;j++)for(let a=0;a<6;a++){
    const angle=(a+t)*Math.PI/3,r=w*[.24,1,.79,.01][j]*(.62+.72*rand());
    pos.push(x+r*Math.cos(angle),y+h*[-.62,.03,.59,.93][j],z+r*Math.sin(angle));uv.push(j/3,t);
    const u=start+j*6+a,v=start+j*6+(a+1)%6;
    if(j)idx.push(u-6,u,v-6,v-6,u,v)
   }
  }
  const mat=new F.MeshStandardMaterial({color:0x274b30,roughness:1});
  mat.onBeforeCompile=sh=>{
   sh.fragmentShader='uniform sampler2D weatherTile;\n'+sh.fragmentShader.replace('#include <color_fragment>',`
    vec2 q=(worldPoint.xz+worldPoint.y*vec2(.48,-.72));
    vec2 leaf=texture(weatherTile,q*.016).rg;
    float light=texCoord.x*.53+texCoord.y*.26+leaf.x*.38;
    diffuseColor.rgb=mix(vec3(.018,.115,.105),vec3(.47,.62,.22),light*light);
    float twig=texture(weatherTile,q*.073).r;
    diffuseColor.rgb*=(.53+.69*leaf.y+.32*twig);
    diffuseColor.rgb+=vec3(.24,.15,.04)*smoothstep(.41,.94,light)*leaf.y;
   `).replace('#include <normal_fragment_maps>',`
    normal+=mat3(viewMatrix)*vec3(leaf.x-.5,leaf.y-.5,twig-.5)*1.26;`)
  };
  return {geo:mesh(pos,idx,uv),mat,m:new F.Matrix4()}
 }
 function limestone(surface){
  surface.relief='CRAG';surface.color.set(0x6b7960);
  surface.onBeforeCompile=sh=>{
   sh.fragmentShader='uniform sampler2D weatherTile;\n'+sh.fragmentShader.replace('#include <color_fragment>',`
    vec2 cliff=vec2(worldPoint.x+worldPoint.z*.67,worldPoint.y+worldPoint.z*.13);
    vec2 top=texture(weatherTile,worldPoint.xz*.022).rg;
    float slope=smoothstep(.15,.86,abs(surfaceNormal.y));
    vec2 bed=texture(weatherTile,cliff*vec2(.00071,.0022)).rg;
    vec2 grain=texture(weatherTile,cliff*vec2(.009,.004)+bed*.009).rg;
    grain=mix(grain,top,slope);
    bed=mix(bed,texture(weatherTile,worldPoint.xz*.0031).rg,slope);
    float detail=mix(texture(weatherTile,cliff*.045).r,texture(weatherTile,worldPoint.xz*.072).r,slope);
    float stratum=fract(cliff.y*.29+bed.y*.41+grain.x*.14);
    float seam=smoothstep(.01,.14,stratum);
    float fissure=smoothstep(.09,.39,grain.x+.34*(bed.x-.5));
    vec3 stone=mix(vec3(.13,.14,.15),vec3(.76,.69,.52),bed.x*.6+.4*grain.y);
    stone*=(.67+.52*detail)*(.64+.36*seam)*(.55+.45*fissure);
    float growth=smoothstep(.39,.78,surfaceNormal.y*.71+grain.y*.24+bed.y*.38);
    vec3 moss=mix(vec3(.03,.11,.065),vec3(.3,.46,.105),grain.x*bed.y+.18*detail);
    diffuseColor.rgb=mix(stone,moss,growth*smoothstep(.6,3.3,worldPoint.y));
    diffuseColor.rgb*=.51+.49*smoothstep(.4,2.8,worldPoint.y+grain.y);
   `).replace('#include <normal_fragment_maps>',`
    normal+=mat3(viewMatrix)*vec3(grain.x-.5,detail-.5,grain.y-.5)*.39;`)
  }
 }
 // Each strip keeps the world positions of the last few wing-tip samples.
 function ribbons(scene){
  return [-1,1].map(side=>{
   const size=17,track=[],pos=[],idx=[],uv=[];
   for(let i=0;i<size;i++){
    track.push(new F.Vector3());
    pos.push(0,0,0,0,0,0);uv.push(i/(size-1),0,i/(size-1),1);
    const j=i*2;if(i)idx.push(j-2,j-1,j,j,j-1,j+1)
   }
   const geo=mesh(pos,idx,uv);
   const mat=new F.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{strength:{value:0}},
    vertexShader:`varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 v;uniform float strength;void main(){
     float a=sin(v.y*3.14159)*(1.-v.x);
     gl_FragColor=vec4(.91,.96,1.,a*a*strength);
    }`});
   const strip=new F.Mesh(geo,mat);strip.visible=false;scene.add(strip);
   let active=false;
   return (plane,enabled,dt)=>{
    const p=plane.position,a=plane.rotation.z,b=plane.rotation.x;
    const tip=track.pop(),dx=side*2.98;
    tip.set(p.x+dx*Math.cos(a),p.y+dx*Math.sin(a)+.14-1.2*Math.sin(b),p.z+1.28);
    if(!active||!enabled||Math.abs(tip.z-track[0].z)>10)for(const q of track)q.copy(tip);
    track.unshift(tip);active=enabled;
    const opacity=mat.uniforms.strength;
    opacity.value+=(Math.min(.86,.065+Math.abs(a)*.88+Math.abs(b)*.4)-opacity.value)*Math.min(1,dt*9);
    strip.visible=enabled;
    if(!enabled)return;
    const attr=geo.attributes.position;
    for(let i=0;i<size;i++){
     const q=track[i],w=.049+i*.014,j=i*6;
     attr.array[j]=q.x-w;attr.array[j+3]=q.x+w;
     attr.array[j+1]=attr.array[j+4]=q.y+i*.009;
     attr.array[j+2]=attr.array[j+5]=q.z;
    }
    attr.needsUpdate=true
   }
  })
 }
 return {fighter,forest,limestone,ribbons}
})();
