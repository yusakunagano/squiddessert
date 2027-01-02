// The players' bodies: anatomical skin, draped clothes and gripping hands.
// models/human.js holds the bind pose; motion.js supplies the joint positions.
const HUMAN_BONES = (() => {
  const B = { hips:['pelvis','belly','hips'], spine:['belly','chest','spine'], chest:['chest','neck0','chest'], neck:['neck0','neck1','neck'] };
  for (const n of 'RL') Object.assign(B, {
    ['clav'+n]:['clav','sho'+n,'chest'],
    // The upper arm and forearm each have two rolls. The shoulder end follows
    // the collarbone, the elbow end the bend plane, the wrist end the hand.
    ['delt'+n]:['sho'+n,'elb'+n,'delt'+n], ['uarm'+n]:['sho'+n,'elb'+n,'p'+n],
    ['farm'+n]:['elb'+n,'wri'+n,'p'+n], ['wris'+n]:['elb'+n,'wri'+n,'h'+n],
    ['thigh'+n]:['hip'+n,'kne'+n,'k'+n], ['shin'+n]:['kne'+n,'ank'+n,'k'+n]
  });
  return B;
})();
function frameM(m, d, f){
  const y=d.clone().normalize(),z=f.clone().addScaledVector(y,-f.dot(y));
  if(z.lengthSq()<1e-8)z.set(0,0,1);
  z.normalize();return m.makeBasis(new V3().crossVectors(y,z),y,z);
}
const humanKinds={};
// Unpack one figure: attributes are stored channel by channel.
function humanKind(sex){
  if(humanKinds[sex]!==undefined)return humanKinds[sex];
  const src=window.HUMAN?.[sex];
  if(!src)return humanKinds[sex]=null;
  const bytes=Uint8Array.from(atob(src.data),c=>c.charCodeAt(0)).buffer;
  let at=0;
  const take=(T,n)=>{const a=new T(bytes,at,n);at+=n*T.BYTES_PER_ELEMENT;return a;};
  const J=Object.fromEntries(Object.entries(src.joints).map(([k,v])=>[k,new V3(...v)]));
  const parts=src.parts.map(([name,n,faces])=>{
    const q=take(Uint16Array,n*3),nn=take(Int8Array,n*3),c=take(Uint8Array,n*4),k=take(Uint8Array,n*4),w=take(Uint8Array,n*4);
    if(at%2)at++;
    const index=take(Uint16Array,faces*3);
    const p=new Float32Array(n*3),normal=new Float32Array(n*3),shade=new Float32Array(n),slack=new Float32Array(n),tag=new Uint8Array(n),edge=new Float32Array(n);
    const ids=new Uint16Array(n*4),weights=new Float32Array(n*4);
    for(let i=0;i<n;i++){
      for(let a=0;a<3;a++){p[i*3+a]=src.lo[a]+q[a*n+i]/65535*src.size;normal[i*3+a]=nn[a*n+i]/127;}
      for(let a=0;a<4;a++){ids[i*4+a]=k[a*n+i];weights[i*4+a]=w[a*n+i]/255;}
      shade[i]=c[i]/255*1.2;slack[i]=c[n+i]/255*.06;tag[i]=c[2*n+i];edge[i]=c[3*n+i]/255*.06;
    }
    return {name,p,normal,shade,slack,tag,edge,ids,weights,index};
  });
  // Bind orientation of each bone. References are unit vectors across it.
  const ref={};
  for(const n of 'RL'){
    const line=J['wri'+n].clone().sub(J['sho'+n]).normalize(),e=J['elb'+n].clone().sub(J['sho'+n]);
    ref['p'+n]=e.addScaledVector(line,-e.dot(line)).normalize();
    ref['h'+n]=new V3(...src.radial[n]);
    ref['k'+n]=new V3(0,0,-1);
  }
  const bind={};
  for(const [name,[a,b,r]] of Object.entries(HUMAN_BONES)){
    const d=J[b].clone().sub(J[a]);
    bind[name]={a,b,r,length:d.length(),origin:J[a],matrix:frameM(new THREE.Matrix4(),d,ref[r]||new V3(0,0,-1))};
  }
  return humanKinds[sex]={names:src.bones,J,ref,bind,parts,shapes:new Map()};
}
// 筋肉と関節の起伏（m）。[部位, 長さ方向の中心, 向き, 長さ方向の幅, 向きの幅, 高さ]
// 向きは 0=前、+=外側、−=内側、π=後ろ。同じ表を形（頂点）と質感（シェーダー）の両方で使う。
const MUSCLES=[
  // もも：内側広筋・外側広筋・大腿直筋、ひざの皿とまわりのくぼみ、もも裏の溝
  ['leg',.575,-.78,.048,.40,.0062],['leg',.650,1.02,.105,.46,.0050],['leg',.720,.06,.120,.26,.0034],
  ['leg',.545,.02,.022,.34,-.0034],['leg',.497,.0,.026,.44,.0060],['leg',.492,-.92,.030,.24,-.0036],['leg',.492,.92,.030,.24,-.0036],
  ['leg',.452,.0,.020,.20,.0034],['leg',.640,3.14,.110,.24,-.0036],['leg',.505,2.45,.045,.20,.0032],['leg',.505,-2.45,.045,.20,.0032],
  // すね：ふくらはぎの内と外、間の溝、すねの筋、アキレス腱
  ['leg',.368,-2.28,.060,.46,.0070],['leg',.388,2.22,.055,.42,.0058],['leg',.370,3.14,.070,.20,-.0034],
  ['leg',.285,2.9,.022,.80,-.0026],['leg',.355,.52,.085,.24,.0036],['leg',.350,-.16,.095,.13,.0020],['leg',.345,-1.05,.085,.30,-.0022],
  // 上腕：二頭筋・三頭筋と間の溝
  ['uarm',.66,.15,.17,.62,.0050],['uarm',.62,1.72,.20,.24,-.0030],['uarm',.52,2.75,.20,.60,.0046],['uarm',.90,.1,.07,.40,-.0026],
  // 前腕：腕橈骨筋・屈筋・伸筋と手首の腱
  ['farm',.20,.95,.15,.46,.0048],['farm',.25,-.95,.17,.55,.0036],['farm',.30,2.25,.20,.34,.0032],['farm',.36,1.62,.22,.16,-.0024],
  ['farm',.80,-.15,.16,.13,.0016],['farm',.05,2.9,.05,.30,.0034]
];
const limbFrames=(()=>{
  const sho=new V3(.206,1.335,0),elb=new V3(.4475,1.0886,0),wri=new V3(.6333,.8609,-.0599);
  return {uarm:[sho,elb.clone().sub(sho)],farm:[elb,wri.clone().sub(elb)]};
})();
const limbTurn=(a,b)=>{const d=Math.abs(a-b)%(2*Math.PI);return Math.min(d,2*Math.PI-d);};
function muscleRelief(x,y,z,arm){
  x=Math.abs(x);
  let sum=0;
  if(!arm){
    const axis=y>.4953?.1147-.0147*(y-.4953)/.42:.1227-.008*(y-.0935)/.4018;
    const turn=Math.atan2(x-axis,-z);
    for(const [part,at,dir,long,wide,high] of MUSCLES)if(part==='leg')
      sum+=high*Math.exp(-(((y-at)/long)**2)-((limbTurn(turn,dir)/wide)**2));
    return sum;
  }
  for(const part of ['uarm','farm']){
    const [o,d]=limbFrames[part],q=new V3(x,y,z).sub(o),t=q.dot(d)/d.lengthSq();
    if(t<-.2||t>1.2)continue;
    q.addScaledVector(d,-t);
    const turn=Math.atan2(q.x*.714+q.y*.7,-q.z);
    for(const [name,at,dir,long,wide,high] of MUSCLES)if(name===part)
      sum+=high*Math.exp(-(((t-at)/long)**2)-((limbTurn(turn,dir)/wide)**2));
  }
  return sum;
}
const muscleGLSL=`
  float limbTurn(float a,float b){float d=abs(a-b);return min(d,6.2831853-d);}
  float bump2(float a,float b){return exp(-a*a-b*b);}
  float muscles(vec3 p,float arm){
    p.x=abs(p.x);float h=0.,t,a;
    if(arm<.5){
      t=p.y;
      float axis=t>.4953?.1147-.0147*(t-.4953)/.42:.1227-.008*(t-.0935)/.4018;
      a=atan(p.x-axis,-p.z);
      ${MUSCLES.filter(m=>m[0]==='leg').map(([,at,dir,long,wide,high])=>`h+=${high.toFixed(5)}*bump2((t-${at.toFixed(4)})/${long.toFixed(4)},limbTurn(a,${dir.toFixed(3)})/${wide.toFixed(3)});`).join('\n      ')}
    }else{
      vec3 q;
      ${['uarm','farm'].map(part=>{const [o,d]=limbFrames[part],v=n=>`vec3(${n.toArray().map(k=>k.toFixed(5)).join(',')})`;
        return `q=p-${v(o)};t=dot(q,${v(d)})/${d.lengthSq().toFixed(6)};q-=t*${v(d)};a=atan(q.x*.714+q.y*.7,-q.z);
      if(t>-.2&&t<1.2){${MUSCLES.filter(m=>m[0]===part).map(([,at,dir,long,wide,high])=>`h+=${high.toFixed(5)}*bump2((t-${at.toFixed(4)})/${long.toFixed(4)},limbTurn(a,${dir.toFixed(3)})/${wide.toFixed(3)});`).join('')}}`;}).join('\n      ')}
    }
    return h;
  }
`;
const muscleTone=ch=>ch.h<1.55?.25:ch.sex==='f'?.55:ch.jr?.85:1;
// Adjust the shared figure to one player: limb girth, shoulder and waist width.
function humanShapes(kind,ch){
  const key=ch.id||'x';
  if(kind.shapes.has(key))return kind.shapes.get(key);
  const [span,waist,mass]=physique[ch.id]||[1,1,1];
  const smooth=THREE.MathUtils.smoothstep,young=ch.h<1.55;
  const limb=1+(mass-1)*.62-(young?.05:0),tone=muscleTone(ch);
  const isLimb=kind.names.map(n=>/^(delt|uarm|farm|wris|thigh|shin)/.test(n));
  const bind=kind.names.map(n=>kind.bind[n]);
  const out={};
  for(const part of kind.parts){
    const n=part.shade.length,p=part.p.slice(),axis=new Float32Array(n*3),color=new Float32Array(n*3),sway=new Float32Array(n),region=new Float32Array(n),trim=new Float32Array(n*4);
    const v=new V3(),c=new V3(),d=new V3();
    for(let i=0;i<n;i++){
      v.fromArray(p,i*3);c.set(0,0,0);
      let arm=0,limbs=0,neck=0;
      for(let k=0;k<4;k++){
        const w=part.weights[i*4+k],id=part.ids[i*4+k];
        if(!w)continue;
        const b=bind[id],J=kind.J;
        d.copy(J[b.b]).sub(J[b.a]);
        const t=THREE.MathUtils.clamp(v.clone().sub(J[b.a]).dot(d)/d.lengthSq(),-.15,1.1);
        c.addScaledVector(J[b.a].clone().addScaledVector(d,t),w);
        if(isLimb[id])limbs+=w;
        if(/^(delt|uarm|farm|wris)/.test(kind.names[id]))arm+=w;
        if(kind.names[id]==='neck')neck+=w;
      }
      // Girth about the bone axis, then the trunk's width.
      const skin=part.name==='Skin'||part.name==='Socks';
      const g=1+(limb-1)*limbs*(skin?1:.8);
      v.sub(c).multiplyScalar(g).add(c);
      const trunk=(1-limbs)*(1-neck);
      const mid=smooth(v.y,.8,.98)*(1-smooth(v.y,1.05,1.24));
      const top=smooth(v.y,1.08,1.28);
      const wide=1+trunk*((waist-1)*mid*.8+(span-1)*top*.7+(mass-1)*.22);
      v.x*=wide;v.z*=1+trunk*((waist-1)*mid*.6+(mass-1)*.26);
      if(part.name==='Skin'&&limbs>.35){
        // 素肌が見える所だけ筋肉を盛り上げる。服の下になる所では消す。
        const isArm=arm>.35,bare=isArm?1:1-smooth(v.y,.70,.80);
        v.addScaledVector(d.fromArray(part.normal,i*3),.75*tone*bare*muscleRelief(part.p[i*3],part.p[i*3+1],part.p[i*3+2],isArm));
      }
      v.toArray(p,i*3);
      c.lerp(v,1-Math.min(1,limbs*1.15)).toArray(axis,i*3);
      let flush=0;
      if(skin&&part.name==='Skin'){
        for(const s of 'RL'){
          flush+=.075*Math.exp(-((v.distanceTo(kind.J['elb'+s])/.052)**2))*smooth(v.z-kind.J['elb'+s].z,.0,.035);
          const kz=kind.J['kne'+s].z-v.z;
          flush+=.085*Math.exp(-(((v.y-kind.J['kne'+s].y)/.043)**2))*smooth(kz,.015,.045);
        }
        flush+=.03*neck;
      }
      // 首の上端はあごの下に隠れる。濃い影とすき間の明るさをならして、顔とつなげる。
      const s=part.shade[i]+(.80-part.shade[i])*(part.name==='Skin'?neck*smooth(v.y,1.43,1.49):0);
      color[i*3]=s;color[i*3+1]=s*(1-flush*.85);color[i*3+2]=s*(1-flush);
      // Loose cloth trails the body. It is held at the collar and waistband.
      const hang=smooth(part.slack[i],.004,.03);
      sway[i]=part.name==='Shirt'?hang*(arm>.4?.55:.2+.8*(1-smooth(v.y,.86,1.2)))
        :part.name==='Shorts'&&part.tag[i]<9?hang*(1-smooth(v.y,.66,.93)):0;
      region[i]=part.tag[i]>9?2:arm>.35?1:0;
      if(part.name==='Skin')region[i]=arm>.35?1:limbs>.35?0:3;
      // How close each vertex is to a hem, cuff or collar, in metres.
      trim.fill(.06,i*4,i*4+4);
      if(part.tag[i]>0&&part.tag[i]<9)trim[i*4+part.tag[i]-1]=part.edge[i];
    }
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.BufferAttribute(p,3));
    geo.setAttribute('normal',new THREE.BufferAttribute(part.normal,3));
    geo.setAttribute('color',new THREE.BufferAttribute(color,3));
    geo.setAttribute('limbAxis',new THREE.BufferAttribute(axis,3));
    geo.setAttribute('sway',new THREE.BufferAttribute(sway,1));
    geo.setAttribute('region',new THREE.BufferAttribute(region,1));
    geo.setAttribute('trim',new THREE.BufferAttribute(trim,4));
    geo.setAttribute('skinIndex',new THREE.BufferAttribute(part.ids,4));
    geo.setAttribute('skinWeight',new THREE.BufferAttribute(part.weights,4));
    geo.setIndex(new THREE.BufferAttribute(part.index,1));
    geo.computeBoundingSphere();
    out[part.name]=geo;
  }
  kind.shapes.set(key,out);return out;
}
// Linear skinning thins a bent or twisted limb. Restore its girth about the
// posed bone axis, then let slack cloth trail behind the movement.
function limbVertex(shader,rig,cover=''){
  shader.uniforms.clothSway=rig.clothSway;
  shader.uniforms.clothTurn=rig.clothTurn;
  shader.vertexShader=`attribute vec3 limbAxis; attribute float sway; attribute float region; attribute vec4 trim;
    uniform vec3 clothSway; uniform vec4 clothTurn;
    varying vec3 bindPos; varying vec3 bindTurn; varying float bodyRegion; varying vec4 edges;
  `+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nbindPos=position; bindTurn=normal; bodyRegion=region; edges=trim;')
    .replace('#include <skinning_vertex>',`
      #include <skinning_vertex>
      #ifdef USE_SKINNING
        vec4 axis=bindMatrix*vec4(limbAxis,1.);
        vec4 posed=boneMatX*axis*skinWeight.x+boneMatY*axis*skinWeight.y+boneMatZ*axis*skinWeight.z+boneMatW*axis*skinWeight.w;
        vec3 centre=(bindMatrixInverse*posed).xyz;
        vec3 radial=transformed-centre;
        float girth=length(position-limbAxis)*length(boneMatX[0].xyz);
        transformed+=radial*clamp(girth/max(.001,length(radial))-1.,0.,.6);
        vec3 arm=transformed-clothTurn.xyz;
        transformed+=sway*(clothSway+clothTurn.w*vec3(arm.z,0.,-arm.x));
      #endif
    `).replace('#include <project_vertex>',`
      #include <project_vertex>
      ${cover?`// Outer layers win by a few millimetres where a deep bend presses them
      // together, so a flexed thigh never shows through the cloth.
      { vec4 near=projectionMatrix*(mvPosition+vec4(0.,0.,${cover},0.));
        gl_Position.z=near.z/near.w*gl_Position.w; }`:''}
    `);
}
const bodyVaryings='varying vec3 bindPos; varying vec3 bindTurn; varying float bodyRegion; varying vec4 edges;\n';
const bumpNormal=(height,depth)=>`
  { vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
    vec3 tx=cross(dy,normal),ty=cross(normal,dx);
    float area=dot(dx,tx);
    vec3 slope=dFdx(${height})*tx+dFdy(${height})*ty;
    normal=normalize(normal-${depth}*sign(area)*slope/max(abs(area),.0000001)); }
`;
const skinHighlight=`
  // 肌の中を通る光：影に入る境目ほど赤く、明るい面は素の色。反射は空の色をわずかに拾う。
  float edgeLight=1.-max(dot(normal,normalize(vViewPosition)),0.);
  gl_FragColor.rgb*=vec3(.86,.685,.575);
  float lit=dot(gl_FragColor.rgb,vec3(.3,.5,.2));
  float glow=1.-smoothstep(.02,.30,lit/max(.05,dot(diffuseColor.rgb,vec3(.3,.5,.2))));
  gl_FragColor.rgb*=mix(vec3(1.),vec3(1.20,.92,.82),glow);
  gl_FragColor.rgb+=diffuseColor.rgb*vec3(.045,.011,.005)
    +vec3(.85,.93,1.)*(.006+.11*lit)*edgeLight*edgeLight*edgeLight;
  #include <tonemapping_fragment>
`;
const skinNoise=`
  float cell(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}
  float skinTone(vec3 p){
    vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
    return mix(mix(mix(cell(i),cell(i+vec3(1,0,0)),f.x),mix(cell(i+vec3(0,1,0)),cell(i+vec3(1,1,0)),f.x),f.y),
      mix(mix(cell(i+vec3(0,0,1)),cell(i+vec3(1,0,1)),f.x),mix(cell(i+vec3(0,1,1)),cell(i+vec3(1,1,1)),f.x),f.y),f.z);
  }
`;
function skinResponse(mt,rig){
  mt.roughness=.54;
  const ch=rig.p.char||{},cut={value:new THREE.Vector2(muscleTone(ch),ch.sex==='f'||ch.h<1.55?0:1)};
  mt.customProgramCacheKey=()=>'court-skin';
  mt.onBeforeCompile=shader=>{
    limbVertex(shader,rig);
    shader.uniforms.sweat=rig.sweat;shader.uniforms.cut=cut;
    shader.fragmentShader=bodyVaryings+skinNoise+muscleGLSL+'uniform float sweat;uniform vec2 cut;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        // 血色と日焼けのむら、筋肉の溝の影、血管、うぶ毛、毛穴。細かいものは遠くで消える。
        float armed=step(.5,bodyRegion)*(1.-step(1.5,bodyRegion)),limb=1.-step(2.5,bodyRegion);
        float pixel=length(fwidth(bindPos));
        float fine=1.-smoothstep(.0008,.003,pixel),middle=1.-smoothstep(.003,.012,pixel);
        float blotch=skinTone(bindPos*31.)*.62+skinTone(bindPos*83.)*.38-.5;
        float patchy=skinTone(bindPos*vec3(19.,11.,19.)+7.)-.5;
        float muscle=limb*muscles(bindPos,armed)*cut.x;
        float path=skinTone(bindPos*vec3(23.,13.,23.)+3.)+.28*skinTone(bindPos*57.);
        float vein=limb*cut.y*middle*(1.-smoothstep(.0,.055,abs(path-.64)))
          *(armed>.5?smoothstep(.40,.52,abs(bindPos.x)):1.-smoothstep(.40,.47,bindPos.y));
        float down=limb*cut.y*fine*smoothstep(.70,.86,skinTone(vec3(bindPos.x*760.,bindPos.y*120.,bindPos.z*760.)))
          *(armed>.5?smoothstep(.45,.55,abs(bindPos.x)):1.-smoothstep(.50,.64,bindPos.y));
        float sunny=limb*(armed>.5?smoothstep(.30,.52,abs(bindPos.x)):1.-smoothstep(.45,.70,bindPos.y));
        diffuseColor.rgb*=1.+vec3(.06,.13,.15)*blotch+vec3(.05,.15,.19)*patchy*limb;
        diffuseColor.rgb*=mix(vec3(1.),vec3(.95,.865,.80),sunny);
        diffuseColor.rgb*=1.+clamp(muscle*vec3(20.,27.,30.),-.16,.05);
        diffuseColor.rgb*=1.-vec3(.055,.03,.01)*vein-vec3(.20,.22,.22)*down;
        float pore=(skinTone(bindPos*720.)-.5)*fine;
        float bead=skinTone(bindPos*260.);
      `).replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor=clamp(roughnessFactor-.20*sweat*(.4+bead)+.12*blotch,.2,1.);
      `).replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n'+bumpNormal('(muscle*.8+vein*.0007+blotch*.0005*middle+pore*.00018*limb)','1.0'))
      .replace('#include <tonemapping_fragment>',`
        // あごの下へ、胸と地面から返る光。
        gl_FragColor.rgb+=diffuseColor.rgb*vec3(.15,.115,.10)*(1.-limb)*smoothstep(1.39,1.47,bindPos.y);`+skinHighlight);
  };
}
// 布のしわの模様。くり返してつながる1枚に、高さと傾きを入れておく（近くでもなめらかで、計算も軽い）。
const CREASE_TILE=.46;
let creaseMap;
function clothCreases(){
  if(creaseMap)return creaseMap;
  const n=256,height=new Float32Array(n*n);
  const hash=(x,y,s)=>{const v=Math.sin(x*127.1+y*311.7+s*74.7)*43758.5453;return v-Math.floor(v);};
  const noise=(x,y,px,py,s)=>{
    const i=Math.floor(x),j=Math.floor(y),f=x-i,g=y-j,u=f*f*f*(f*(f*6-15)+10),v=g*g*g*(g*(g*6-15)+10);
    const at=(a,b)=>hash(((i+a)%px+px)%px,((j+b)%py+py)%py,s);
    return (at(0,0)*(1-u)+at(1,0)*u)*(1-v)+(at(0,1)*(1-u)+at(1,1)*u)*v;
  };
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const u=x/n,v=y/n,a=noise(u*4,v*4,4,4,1)-.5,b=noise(u*4,v*4,4,4,2)-.5;
    // 斜めに走る大きな折れじわと、その間の細かいしわ。
    const big=Math.abs(noise(u*7+1.5*a+7,v*4+1.3*b+4,7,4,3)-.5)*2,mid=Math.abs(noise(u*13+2.1*b+13,v*9+1.8*a+9,13,9,4)-.5)*2;
    height[y*n+x]=.62*Math.pow(1-big,2.2)+.27*Math.pow(1-mid,1.8)+.11*noise(u*24,v*18,24,18,5);
  }
  const canvas=document.createElement('canvas');canvas.width=canvas.height=n;
  const ctx=canvas.getContext('2d'),im=ctx.createImageData(n,n),h=(x,y)=>height[((y+n)%n)*n+(x+n)%n];
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const k=4*(y*n+x);
    im.data[k]=255*Math.min(1,h(x,y));
    im.data[k+1]=127.5+127.5*Math.max(-1,Math.min(1,(h(x+1,y)-h(x-1,y))*5));
    im.data[k+2]=127.5+127.5*Math.max(-1,Math.min(1,(h(x,y+1)-h(x,y-1))*5));
    im.data[k+3]=255;
  }
  ctx.putImageData(im,0,0);
  creaseMap=new THREE.CanvasTexture(canvas);creaseMap.wrapS=creaseMap.wrapT=THREE.RepeatWrapping;
  creaseMap.flipY=false;creaseMap.anisotropy=4;
  return creaseMap;
}
// 高さ（x）と、服の型の上での傾き（yzw、1mあたり）。正面と側面の2方向から貼って混ぜる。
const creaseGLSL=`
  uniform sampler2D creases;
  vec4 clothFold(vec3 q,vec3 n){
    float s=1./${CREASE_TILE};
    vec2 w=pow(abs(n.zx)+.02,vec2(3.));w/=w.x+w.y;
    vec3 a=texture2D(creases,q.xy*s+step(0.,n.z)*.37).xyz,b=texture2D(creases,q.zy*s+step(0.,n.x)*.53+.21).xyz;
    a.yz=(a.yz-.5)*${(256/CREASE_TILE/5).toFixed(1)};b.yz=(b.yz-.5)*${(256/CREASE_TILE/5).toFixed(1)};
    return vec4(a.x*w.x+b.x*w.y,a.y*w.x,a.z*w.x+b.z*w.y,b.y*w.y);
  }
`;
// Trim, seams and weave are drawn in bind coordinates, so they follow the
// cloth. The folds themselves are in the mesh; twisting adds tension creases.
function sportsFabric(material,rig,name){
  const tension=rig.tension??={value:new THREE.Vector2()};
  const shirt=name==='Shirt',female=rig.p.char?.sex==='f';
  const matchKit=shirt&&rig.p.char?.id==='mederer'&&!rig.p.classic;
    material.roughness=shirt?.80:.86;
  material.side=THREE.DoubleSide;
  material.customProgramCacheKey=()=>(matchKit?'medero-kit':name)+(female?'-f':'');
  material.onBeforeCompile=shader=>{
    limbVertex(shader,rig,shirt?'(.006+.026*(1.-smoothstep(.96,1.05,position.y)))':'.011*(1.-step(1.5,region))');
    shader.uniforms.tension=tension;
    shader.uniforms.creases={value:clothCreases()};
    shader.fragmentShader=bodyVaryings+skinNoise+creaseGLSL+'uniform vec2 tension;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 q=bindPos;
      float side=abs(q.x);
      float detail=1.-smoothstep(.0008,.0032,length(fwidth(q)));
      float weave=sin(1150.*q.x+400.*q.z)*sin(1150.*q.y)*detail;
      float pull=tension.x*q.x*1.9+tension.y*(q.z+.05);
      float stress=clamp(abs(pull)*2.2,0.,1.);
      float crease=sin(64.*q.y+22.*q.x+30.*pull+2.6*sin(11.*q.x+9.*q.z));
      float strain=${shirt?'smoothstep(.88,1.02,q.y)*(1.-smoothstep(1.08,1.28,q.y))*(1.-step(.5,bodyRegion))':'smoothstep(.62,.76,q.y)*(1.-smoothstep(.84,.9,q.y))'};
      float drape=strain*stress*crease;
      // 布の細かいしわ。引っぱられる向きに伸び、わき・腰・股のまわりに集まる。
      vec4 fold=clothFold(q,normalize(bindTurn));
      float bunch=${shirt?'.45+.75*smoothstep(.10,.17,side)*smoothstep(1.02,1.24,q.y)+.55*(1.-smoothstep(.90,1.08,q.y))':'.50+.80*smoothstep(.72,.86,q.y)*(1.-step(1.5,bodyRegion))'};
      diffuseColor.rgb*=.90+.16*fold.x;
      // Doubled stitching beside every sewn edge: hem, cuff, collar, waistband.
      float sewn=min(edges.x,edges.y);
      float seam=1.-smoothstep(.0008,.0022,abs(sewn-.015));
      ${shirt?`
      // Armhole seam, a perforated side panel and a ribbed collar.
      float arms=abs(side-.198-.05*(1.36-q.y));
      seam=max(seam,.4*(1.-smoothstep(.0008,.0024,arms))*step(1.15,q.y));
      float collar=1.-smoothstep(.0145,.0165,edges.z);
      float rib=sin(atan(q.x,q.z-.01)*150.)*detail;
      float panel=smoothstep(.128,.136,side)*(1.-smoothstep(1.20,1.235,q.y))*(1.-step(.5,bodyRegion));
      float holes=detail*step(.72,sin(q.y*880.)*sin(q.z*880.));
      diffuseColor.rgb*=1.-panel*(.075+.12*holes);
      vec2 logo=q.z<0.?vec2(q.x+.088,q.y-1.225):vec2(q.x,q.y-1.315);
      float mark=abs(abs(logo.x-.46*logo.y)-.009);
      float ink=(1.-smoothstep(.003,.0045,mark))*(1.-smoothstep(.0115,.014,abs(logo.y)))*(1.-step(.5,bodyRegion));
      float band=1.-smoothstep(.0135,.0155,edges.y);
      ${matchKit?`
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.056,.069,.116),max(band,.9*collar));
      `:`
      float dark=step(.6,dot(diffuse,vec3(.3,.5,.2)));
      diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.93,.95,.98),vec3(.10,.13,.22),dark),max(band,.85*collar));
      `}
      diffuseColor.rgb*=1.-.10*collar*(.5+.5*rib);
      float light=step(.45,dot(diffuseColor.rgb,vec3(.3,.5,.2)));
      diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.95,.97,1.),vec3(.09,.11,.18),light),ink);
      `:`
      float outer=smoothstep(.09,.11,side)*(1.-step(1.5,bodyRegion));
      float tape=(1.-smoothstep(.0065,.0085,abs(q.z-.012)))*outer;
      diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.86,.90,.98),vec3(.12,.16,.30),step(.5,dot(diffuse,vec3(.3,.5,.2)))),.85*tape);
      ${female?'diffuseColor.rgb*=1.-.35*step(1.5,bodyRegion);':'seam=max(seam,.7*(1.-smoothstep(.0008,.0024,abs(side-.004)))*step(.74,q.y));'}
      `}
      diffuseColor.rgb*=1.-.20*seam;
      // Damp cloth between the shoulder blades and down the chest.
      ${shirt?'float damp=smoothstep(.45,.85,skinTone(q*17.)+.5*smoothstep(1.02,1.24,q.y)*(1.-smoothstep(.05,.13,side))-.2);diffuseColor.rgb*=1.-.28*damp*smoothstep(.2,.9,sweat);':''}
    `).replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n'+bumpNormal('(drape*.0026+weave*.00022-seam*.0007)','1.0')+`
      { // 型の上の傾きを、いまの布の向きに直して面を傾ける。
        vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition),tx=cross(dy,normal),ty=cross(normal,dx);
        float area=dot(dx,tx);vec3 g=fold.yzw*bunch*.0115;
        vec3 slope=dot(g,dFdx(bindPos))*tx+dot(g,dFdy(bindPos))*ty;
        slope*=sign(area)/max(abs(area),.0000001);
        normal=normalize(normal-slope*min(1.,1.1/max(.001,length(slope)))); }
    `)
      .replace('#include <tonemapping_fragment>',`
      // Light through thin cloth, and a soft sheen across the knit.
      float graze=1.-abs(dot(normal,normalize(vViewPosition)));
      gl_FragColor.rgb+=diffuseColor.rgb*(.03+.10*graze*graze*graze)*dot(gl_FragColor.rgb,vec3(.33));
      #include <tonemapping_fragment>`);
    if(shirt){shader.uniforms.sweat=rig.sweat;shader.fragmentShader='uniform float sweat;\n'+shader.fragmentShader;}
  };
  return material;
}
function knitBands(mat,rig){
  mat.roughness=.94;mat.side=THREE.DoubleSide;
  mat.customProgramCacheKey=()=>'knit';
  mat.onBeforeCompile=shader=>{
    limbVertex(shader,rig);
    shader.fragmentShader=bodyVaryings+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float line=min(abs(bindPos.y-.228),abs(bindPos.y-.241));
      float stripe=(1.-smoothstep(.0025,.004,line))*(1.-step(1.5,bodyRegion));
      float close=1.-smoothstep(.0008,.003,length(fwidth(bindPos)));
      float rib=sin((bindPos.x+bindPos.z)*1500.)*close;
      diffuseColor.rgb*=.95+.05*rib;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.078,.106,.175),stripe);
    `).replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n'+bumpNormal('rib','.0004'));
  };
}
function setBody(R){
  if(R.body||!R.g)return;
  const p=R.p,ch=p.char||{},kind=humanKind(ch.sex==='f'?'female':'male');
  if(!kind)return;
  R.clothSway={value:new V3()};R.clothTurn={value:new THREE.Vector4()};R.sweat={value:.35};
  const shapes=humanShapes(kind,ch),group=new THREE.Group(),bones={},list=[];
  for(const name of kind.names){
    const b=new THREE.Bone(),bind=kind.bind[name];
    b.name=name;b.position.copy(bind.origin);b.quaternion.setFromRotationMatrix(bind.matrix);
    group.add(b);list.push(b);bones[name]={b,bind};
  }
  group.updateMatrixWorld(true);
  const skeleton=new THREE.Skeleton(list);
  const colors={Skin:ch.skin||'#f0c8a6',Shirt:ch.shirt||p.color||'#f4f4f4',Shorts:R.g.userData.shortsC||'#1d2b5a',Socks:'#f4f4f4'};
  let sm=null;
  for(const [name,geometry] of Object.entries(shapes)){
    const mt=new THREE.MeshStandardMaterial({color:colors[name],vertexColors:true,skinning:true,metalness:0});
    mt.name=name;
    if(name==='Skin')skinResponse(mt,R);
    else if(name==='Socks')knitBands(mt,R);
    else sportsFabric(mt,R,name);
    // The shirt hangs over the shorts, even where a deep knee bend presses them together.
    if(name==='Shirt'){mt.polygonOffset=true;mt.polygonOffsetFactor=0;mt.polygonOffsetUnits=-5000;}
    const mesh=new THREE.SkinnedMesh(geometry,mt);
    mesh.bind(skeleton,new THREE.Matrix4());
    mesh.castShadow=mesh.receiveShadow=true;mesh.frustumCulled=false;
    group.add(mesh);if(name==='Skin')sm=mesh;
  }
  R.g.add(group);
  R.body={sc:group,sm,bones,kind,medero:ch.id==='mederer'&&!p.classic};
  const hide=[R.torso,R.belly,R.chest,R.neck,R.hips,...R.ua,...R.fa,...R.sleeves,...R.shoulders,...R.traps,...R.elbows,...R.th,...R.sh,...R.knees,...R.hands,...(R.cuffs||[])];
  for(const m of hide)if(m)m.visible=false;
}
const _bodyM=new THREE.Matrix4(),_bodyQ=new THREE.Quaternion(),_bodyT=new THREE.Quaternion();
// J: joint positions. ref: directions across the bones, by reference name.
function driveBody(R,J,ref,hsc){
  const {bones,kind}=R.body,q={};
  const place=(name,quat)=>{
    const {b,bind}=bones[name];
    b.quaternion.copy(quat);b.position.copy(J[bind.a]);
    b.scale.set(hsc,J[bind.b].distanceTo(J[bind.a])/bind.length,hsc);
    q[name]=quat.clone();
  };
  const frame=name=>{
    const {bind}=bones[name];
    return _bodyQ.setFromRotationMatrix(frameM(_bodyM,J[bind.b].clone().sub(J[bind.a]),ref[bind.r]));
  };
  for(const name of ['hips','spine','chest','neck','clavR','clavL','thighR','shinR','thighL','shinL'])place(name,frame(name));
  const rest=name=>_bodyT.setFromRotationMatrix(bones[name].bind.matrix).clone();
  for(const n of ['R','L']){
    // Swing the shoulder from the chest without twist, then give it a share
    // of the elbow's roll, as the head of the humerus turns under the deltoid.
    const trunk=q.chest.clone().multiply(rest('chest').invert());
    const from=kind.J['elb'+n].clone().sub(kind.J['sho'+n]).normalize().applyQuaternion(trunk);
    const to=J['elb'+n].clone().sub(J['sho'+n]).normalize();
    const swing=new THREE.Quaternion().setFromUnitVectors(from,to).multiply(trunk).multiply(rest('delt'+n));
    const elbow=frame('uarm'+n).clone();
    const local=swing.clone().invert().multiply(rollRest(kind,'delt'+n,'uarm'+n,elbow));
    let roll=2*Math.atan2(local.y,local.w);
    roll=Math.atan2(Math.sin(roll),Math.cos(roll));
    // Stay on the same side of a half turn from frame to frame.
    const memory=R.armRoll??={},last=memory[n]??roll;
    if(Math.abs(roll-last)>Math.PI)roll+=Math.sign(last-roll)*2*Math.PI;
    if(Math.abs(roll)>3.6)roll-=Math.sign(roll)*2*Math.PI;
    memory[n]=roll;
    place('delt'+n,swing.clone().multiply(_bodyT.setFromAxisAngle(new V3(0,1,0),roll*.42)));
    place('uarm'+n,elbow);
    const fore=frame('farm'+n).clone();place('farm'+n,fore);
    if(ref['h'+n]){
      const hand=frame('wris'+n).clone();
      const turn=fore.clone().invert().multiply(rollRest(kind,'farm'+n,'wris'+n,hand));
      let twist=2*Math.atan2(turn.y,turn.w);twist=Math.atan2(Math.sin(twist),Math.cos(twist));
      twist=THREE.MathUtils.clamp(twist,-1.9,1.9);
      place('wris'+n,fore.clone().multiply(_bodyT.setFromAxisAngle(new V3(0,1,0),twist)).multiply(relRest(kind,'farm'+n,'wris'+n)));
    }else place('wris'+n,fore.clone().multiply(relRest(kind,'farm'+n,'wris'+n)));
  }
}
// Rest rotation from one bone's frame to another's along the same segment.
function relRest(kind,a,b){
  const cache=kind.rel??={},key=a+b;
  if(!cache[key]){
    const A=new THREE.Quaternion().setFromRotationMatrix(kind.bind[a].matrix),B=new THREE.Quaternion().setFromRotationMatrix(kind.bind[b].matrix);
    cache[key]=A.invert().multiply(B);
  }
  return cache[key];
}
const rollRest=(kind,a,b,pose)=>pose.clone().multiply(relRest(kind,a,b).clone().invert());
// Spring the slack cloth behind the hips. One damped spring for translation
// and one for the turn of the trunk is enough at match distance.
function swingCloth(R,pelvis,yaw,dt){
  const c=R.cloth??={at:pelvis.clone(),v:new V3(),yaw,w:0,last:yaw};
  if(c.at.distanceTo(pelvis)>.8||!(dt>0)){c.at.copy(pelvis);c.v.set(0,0,0);c.yaw=yaw;c.w=0;}
  const steps=Math.max(1,Math.ceil(dt/.012)),h=dt/steps;
  let turn=Math.atan2(Math.sin(yaw-c.yaw),Math.cos(yaw-c.yaw));
  for(let i=0;i<steps;i++){
    c.v.addScaledVector(pelvis.clone().sub(c.at),260*h).multiplyScalar(Math.exp(-13*h));
    c.at.addScaledVector(c.v,h);
    c.w=(c.w+turn*340*h)*Math.exp(-15*h);c.yaw+=c.w*h;turn-=c.w*h;
  }
  const lag=c.at.clone().sub(pelvis);lag.y*=.8;
  R.clothSway.value.copy(lag.clampLength(0,.075)).multiplyScalar(.62);
  R.clothTurn.value.set(pelvis.x,pelvis.y,pelvis.z,THREE.MathUtils.clamp(turn,-.5,.5)*-.55);
}
// Three hand poses share one mesh: a wrapped grip, a relaxed hand, an open one.
const humanHand=(()=>{
  const src=window.HUMAN?.hand;
  if(!src)return null;
  const bytes=Uint8Array.from(atob(src.data),c=>c.charCodeAt(0)).buffer,n=src.count,P=[],N=[];
  let at=0;
  for(let k=0;k<3;k++,at+=n*6){
    const q=new Uint16Array(bytes,at,n*3),a=new Float32Array(n*3);
    for(let i=0;i<n;i++)for(let c=0;c<3;c++)a[i*3+c]=src.lo[c]+q[c*n+i]/65535*src.size;
    P.push(new THREE.BufferAttribute(a,3));
  }
  for(let k=0;k<3;k++,at+=n*3){
    const q=new Int8Array(bytes,at,n*3),a=new Float32Array(n*3);
    for(let i=0;i<n;i++)for(let c=0;c<3;c++)a[i*3+c]=q[c*n+i]/127;
    N.push(new THREE.BufferAttribute(a,3));
  }
  const shade=new Uint8Array(bytes,at,n),color=new Float32Array(n*3);at+=n;if(at%2)at++;
  for(let i=0;i<n;i++){
    const s=shade[i]/255*1.2,y=P[1].getY(i),z=P[1].getZ(i);
    // Knuckles, fingertips and the palm carry more colour.
    const flush=.05*Math.exp(-(((y-.112)/.012)**2))+.06*THREE.MathUtils.smoothstep(y,.16,.19)+.045*THREE.MathUtils.smoothstep(-z,.0,.02);
    color.set([s,s*(1-flush*.8),s*(1-flush)],i*3);
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',P[0]);geo.setAttribute('normal',N[0]);
  geo.setAttribute('color',new THREE.BufferAttribute(color,3));
  geo.setIndex(new THREE.BufferAttribute(new Uint16Array(bytes,at,src.tris*3),1));
  geo.morphAttributes.position=[P[1],P[2]];geo.morphAttributes.normal=[N[1],N[2]];
  return geo;
})();
// 0: wrapped round a handle, .5: relaxed, 1: spread.
function openHand(fist,spread){
  const m=fist.morphTargetInfluences;
  if(m.length<2){m[0]=spread;return;}
  m[1]=Math.max(0,2*spread-1);m[0]=Math.min(2*spread,2-2*spread);
}
