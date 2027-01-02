// Local coordinates for moving objects, continuous world coordinates for landscapes.
Flight.worlds=(()=>{
 const F=Flight;
 const surfaces={
  sandstone:`
   float layer=p.y*.44+sin(p.z*.09)*.45+coarse.r*.71+fine.r*.14;
   float seam=smoothstep(.04,.21,abs(fract(layer)-.5));
   float strata=.5+.5*sin(layer*1.51+sin(layer*.65)*1.2);
   vec3 rock=mix(vec3(.36,.095,.038),vec3(.93,.56,.29),strata*.59+.38*coarse.g);
   float fluting=texture(weatherTile,p.zy*vec2(.004,.00041)).r;
   diffuseColor.rgb=rock*(.63+.37*seam)*(.51+.54*fluting+.22*fine.g);
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.85,.55,.31)*(.63+.42*grain),smoothstep(.57,.91,upward));
   diffuseColor.rgb*=.53+.47*smoothstep(0.,12.,p.y+fine.r);`,
  dune:`
   float crest=p.x*.47+p.z*.23+coarse.r*4.;
   float waves=.5+.5*sin(crest*7.+sin(p.z*.71)*2.);
   float wind=sin(p.x*.038+p.z*.022+coarse.g*1.6)*.5+.5;
   diffuseColor.rgb=mix(vec3(.62,.32,.123),vec3(.99,.78,.45),wind*.52+.45*coarse.g);
   diffuseColor.rgb*=.86+.16*grain+.095*waves*(1.-smoothstep(18.,85.,distance(cameraPosition,p)));`,
  masonry:`
   vec2 face=vec2(abs(surfaceNormal.x)>.65?p.z:p.x,p.y);
   vec2 block=face*vec2(.72,1.42);block.x+=.5*mod(floor(block.y),2.);
   float tint=texture(weatherTile,(floor(block)+.5)/256.).g;
   vec2 joint=abs(fract(block)-.5);
   float grout=smoothstep(.421,.49,max(joint.x,joint.y))*(1.-smoothstep(.4,1.7,length(fwidth(block))));
   diffuseColor.rgb*=(.72+.32*tint+.23*grain)*(1.-grout*.48*(1.-abs(upward)));
   diffuseColor.rgb*=.63+.37*smoothstep(0.,4.,p.y+coarse.g);`,
  talus:`
   float fissure=abs(coarse.x+.18*grain-.64);
   float dust=smoothstep(.23,.68,upward+.43*(fine.r-.5));
   vec3 stone=mix(vec3(.14,.137,.16),vec3(.54,.52,.51),fine.r*.74+coarse.g*.26);
   diffuseColor.rgb=mix(stone,vec3(.63,.62,.59),dust*.54)*(.55+.61*grain+.19*coarse.r)*(.63+.37*smoothstep(.01,.08,fissure));`,
  glacier:`
   float veins=abs(fine.x*.32+coarse.g+.11*grain-.72);
   float snow=smoothstep(.18,.72,upward+.51*coarse.r+.17*grain);
   vec3 ice=mix(vec3(.018,.19,.34),vec3(.26,.8,.9),coarse.r);
   ice+=vec3(.4,.72,.76)*(1.-smoothstep(.004,.028,veins));
   diffuseColor.rgb=mix(ice,vec3(.81,.93,1.)*(.77+.27*grain),snow);
   diffuseColor.rgb+=vec3(.04,.24,.32)*(1.-snow)*smoothstep(1.,17.,p.y);`,
  reef:`
   vec2 q=p.xz+vec2(p.y*.67,p.y*.31);
   float caustic=texture(weatherTile,q*.003+vec2(t*.001,.0)).r+texture(weatherTile,q*.005-t*.0008).g;
   float line=1.-smoothstep(.01,.13,abs(caustic-.95));
   diffuseColor.rgb*=.68+.41*grain;
   diffuseColor.rgb+=vec3(.18,.52,.54)*line*(.4+.6*coarse.r);`,
  metal:`
   float strip=fract(p.y*.36+coarse.r*.025);
   float oxide=smoothstep(.49,.81,fine.g*.42+coarse.r*.69);
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.39,.155,.06),oxide*.68);
   diffuseColor.rgb*=.58+.26*grain+.22*smoothstep(.012,.054,strip);
   diffuseColor.rgb+=vec3(.19,.17,.12)*smoothstep(.96,.998,strip);`,
  tile:`
   float course=fract((p.y+.22*(p.x+p.z))*3.);
   float rib=sin((p.x+p.z)*22.)*.5+.5;
   diffuseColor.rgb*=(.65+.47*course)*(.73+.27*rib);
   diffuseColor.rgb+=vec3(.12,.17,.22)*smoothstep(.81,.98,course);`,
  blossom:`
   float sun=clamp(.36+.51*upward+.38*fine.x,0.,1.);
   diffuseColor.rgb=mix(vec3(.48,.093,.17),vec3(1.,.82,.84),sun)*(.81+.29*grain);`,
  avenue:`
   float x=abs(p.x);
   float stripe=1.-smoothstep(.046,.13,min(abs(x-4.34),x));
   stripe*=max(step(3.,x),step(.55,fract(p.z*.11)));
   diffuseColor.rgb=vec3(.18,.203,.22)*(.69+.46*grain);
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.89,.82,.61),stripe);
   diffuseColor.rgb+=.18*smoothstep(4.47,4.57,x);`,
  meadow:`
   vec2 plot=floor(p.xz/vec2(13.,23.));
   float parcel=texture(weatherTile,(plot+.5)/256.).r;
   float row=.5+.5*sin(p.x*3.+sin(p.z*.07));
   diffuseColor.rgb=mix(vec3(.084,.182,.095),vec3(.58,.55,.23),parcel*.58+coarse.g*.34);
   diffuseColor.rgb*=.69+.29*grain+.14*row;`
 };
 function detail(m,kind,clock){
  if(['talus','sandstone','reef'].includes(kind))m.relief='CRAG';
  if(kind==='meadow')m.relief='GRASS';
  if(kind==='masonry')m.relief='MASONRY';
  m.onBeforeCompile=sh=>{
   sh.uniforms.t=clock;
   sh.fragmentShader='uniform sampler2D weatherTile;uniform float t;\n'+sh.fragmentShader.replace('#include <color_fragment>',`
    vec3 p=worldPoint;
    float upward=normalize(surfaceNormal).y;
    vec2 qSurface=p.xz+vec2(.63,-.4)*p.y;
    vec2 coarse=texture(weatherTile,qSurface*.00091).rg;
    vec2 fine=texture(weatherTile,qSurface*.0075+coarse*.007).rg;
    float grain=texture(weatherTile,qSurface*.045).g;
    {${surfaces[kind]}}
   `).replace('#include <normal_fragment_maps>',`
    normal+=mat3(viewMatrix)*vec3(fine.x-.5,grain-.5,fine.y-.5)*${['talus','glacier','sandstone'].includes(kind)?'.48':'.115'};`)
  };
  return m
 }
 function finish(m,clock){
  const n=m.name;
  if(/^(sphinx_|pyr_stone|sag_stone|sag_dark|wall_stone|wall_dark|ishigaki|ver_wall|castle_white|pagoda_wall|arch_dark|marble)/.test(n))detail(m,'masonry',clock);
  else if(/^dune/.test(n))detail(m,'dune',clock);
  else if(/^(moon|asteroid|fuji_)/.test(n))detail(m,'talus',clock);
  else if(/^(ice_mid|m_snow)$/.test(n))detail(m,'glacier',clock);
  else if(/^coral_/.test(n))detail(m,'reef',clock);
  else if(/^(fac_tank|fac_wall|fac_roof|park_steel|steel|st_hull|tower_red|tower_white)$/.test(n))detail(m,'metal',clock);
  else if(/^(castle_roof|kawara|ver_roof)$/.test(n))detail(m,'tile',clock);
  else if(n==='sakura_pink')detail(m,'blossom',clock);
  else return false;
  return true
 }
 // Ruled rock face with an uneven rim, a cap and two end faces closing the bends.
 function bluff(high,variant){
  const positions=[],indices=[],cols=high?20:11,levels=high?24:14;
  function patch(w,h,fn){
   const base=positions.length/3;
   for(let j=0;j<=h;j++)for(let i=0;i<=w;i++){
    positions.push(...fn(i/w,j/h));const k=base+j*(w+1)+i;
    if(i&&j)indices.push(k-w-2,k,k-1,k-w-2,k-w-1,k)
   }
  }
  function face(u,v){
   const a=u*5.4+variant*1.87,y=v+.007*Math.sin(a*4+v*7);
   const erosion=.005*Math.sin(a*2+y*4)+.006*Math.sin(a*4+y*1.7);
   const shelf=.006*Math.tanh(5*Math.sin(33*y+Math.sin(a)))+.002*Math.sin(y*101+a);
   return [-.501+erosion+shelf+.028*Math.pow(v,5),y*(.99+.036*Math.sin(a)+.021*Math.sin(5*a)),(u-.5)*1.03]
  }
  patch(cols,levels,face);
  patch(cols,1,(u,v)=>{const a=face(u,1);return [a[0]+v,a[1],a[2]]});
  for(const edge of [0,1])patch(1,levels,(u,v)=>{const a=face(edge,v);return [a[0]+u,a[1],a[2]]});
  const g=new F.BufferGeometry();
  g.setAttribute('position',new F.Float32BufferAttribute(positions,3));g.setIndex(indices);g.computeVertexNormals();return g
 }
 // One instanced draw for each shared rock mesh, with no change to obstacle sizes.
 function stone(high,ice){
  const g=new F.SphereGeometry(1,high?21:13,high?15:9),a=g.attributes.position.array;
  for(let i=0;i<a.length;i+=3){
   const x=a[i],y=a[i+1],z=a[i+2];
   const r=.91+.093*Math.sin(6*x+3*y)*Math.cos(7*z-4*y)+.05*Math.sin(17*x-3*z+y*13);
   a[i]=x*r;a[i+1]=ice?(y+1)*.53*r:y*r;a[i+2]=z*r
  }
  g.computeVertexNormals();return g
 }
 // A camera-relative repeating volume in a single draw. Positions remain
 // world-anchored as the aircraft passes snow, petals, dust or bubbles.
 function drift(scene,clock,high){
  const data=[];
  for(let i=0;i<(high?820:340);i++)
   data.push((i*.618034)%1,(i*.414214)%1,(i*.7548777)%1);
  const geo=new F.BufferGeometry();
  geo.setAttribute('position',new F.Float32BufferAttribute(data,3));
  const mode={value:0};
  const mat=new F.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{time:clock,mode},
   vertexShader:`uniform float time,mode;
    varying float fade,phase;
    void main(){
     float seed=position.x*103.;
     vec3 box=vec3(98.,65.,125.);
     vec3 p=position*box;
     phase=seed+time*(1.+position.z);
     float fall=mode==11.?-3.:mode==13.?2.:mode==12.?-1.8:.27;
     p+=vec3(time*(mode==6.?7.:1.4)+sin(phase)*1.6,fall*time+cos(phase)*.7,0.);
     vec3 d=mod(p-cameraPosition+vec3(49.,32.5,117.),box)-vec3(49.,32.5,117.);
     float depth=length(d);
     vec4 eye=viewMatrix*vec4(cameraPosition+d,1.);
     fade=smoothstep(4.,14.,depth)*(1.-smoothstep(63.,101.,depth));
     gl_Position=projectionMatrix*eye;
     gl_PointSize=clamp((mode==12.?119.:mode==13.?98.:66.)*(.5+position.y)/max(2.,-eye.z),1.,10.);
    }`,
   fragmentShader:`uniform float mode;varying float fade,phase;
    void main(){
     vec2 p=gl_PointCoord*2.-1.;
     if(mode==12.)p.x*=1.4+.58*sin(phase);
     float r=length(p),a=(1.-smoothstep(.29,1.,r))*fade;
     vec3 c=vec3(.96,.99,1.);
     if(mode==12.)c=vec3(1.,.67,.79);
     if(mode==13.){a*=.31+.67*smoothstep(.25,.66,r);c=vec3(.48,.93,1.);}
     if(mode==6.){c=vec3(1.,.79,.5);a*=.43;}
     gl_FragColor=vec4(c,a*.87);
    }`});
  const points=new F.Points(geo,mat);points.visible=false;points.renderOrder=3;scene.add(points);
  return zone=>{mode.value=zone;points.visible=[6,11,12,13].includes(zone)}
 }
 return {detail,finish,bluff,stone,drift}
})();
