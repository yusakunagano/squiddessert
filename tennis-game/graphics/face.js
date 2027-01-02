// 選手の頭：人体データの頭（models/face.js）に、写真の肌、動く目、表情、地肌から生える髪を付ける。
// 座標は m で計算し、最後に頭メッシュの拡大率（HEAD_SCALE）で割って渡す。
const HEAD_SCALE=[.094,.1195,.0995];
const faceKit=(()=>{
  let kit=null;
  return ()=>{
    if(kit||!window.FACES)return kit;
    const src=window.FACES,raw=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
    const unit=s=>Float32Array.from(raw(s),v=>v/255);
    const index=new Uint16Array(raw(src.index).buffer),part=raw(src.part),morphs=[];
    for(const name of ['blink','open','strain','smile']){
      const [size,data]=src.morph[name],d=new Int8Array(raw(data).buffer),out=new Float32Array(d.length);
      for(let i=0;i<d.length;i++)out[i]=d[i]/127*size/HEAD_SCALE[i%3];
      const a=new THREE.BufferAttribute(out,3);a.name=name;morphs.push(a);
    }
    return kit={n:src.n,index,part,ao:unit(src.ao),lip:unit(src.lip),rim:unit(src.rim),morphs,src,raw,heads:new Map()};
  };
})();
const faceId=ch=>window.FACES?.heads[ch.id]?ch.id:ch.sex==='f'?'kimiko':'alcaros';
// 生え際の高さ（m）。正面から真後ろまで、頭を上から見た角度ごと。
const HAIRLINE=[[0,.066],[.42,.069],[.72,.058],[.98,.040],[1.16,.020],[1.34,-.004],[1.50,.020],[1.72,.030],[1.98,.004],[2.25,-.040],[2.65,-.062],[3.15,-.066]];
function hairline(a){
  a=Math.abs(a);let i=0;
  while(i<HAIRLINE.length-2&&a>HAIRLINE[i+1][0])i++;
  const [x,y]=HAIRLINE[i],[u,v]=HAIRLINE[i+1],t=THREE.MathUtils.clamp((a-x)/(u-x),0,1);
  return y+(v-y)*t*t*(3-2*t);
}
const aroundHead=(x,z)=>Math.atan2(x,-(z-.012));
function headShape(ch){
  const kit=faceKit(),id=faceId(ch);
  if(!kit)return null;
  if(kit.heads.has(id))return kit.heads.get(id);
  const head=kit.src.heads[id],q=new Int16Array(kit.raw(head.p).buffer),n=kit.n,p=new Float32Array(n*3);
  for(let i=0;i<n*3;i++)p[i]=q[i]*kit.src.unit;
  const smooth=THREE.MathUtils.smoothstep,[ex,ey]=head.eye,pos=new Float32Array(n*3),uv=new Float32Array(n*2),trait=new Float32Array(n*4),ao=new Float32Array(n);
  for(let i=0;i<n;i++){
    let x=p[i*3],y=p[i*3+1],z=p[i*3+2];
    // 首の付け根は体の首の内側へ細めて、つなぎ目を隠す。
    const hidden=(1-smooth(y,-.118,-.088))*smooth(z,-.055,-.02);
    x*=1-.16*hidden;z+=(.018-z)*.16*hidden;
    pos[i*3]=x/HEAD_SCALE[0];pos[i*3+1]=y/HEAD_SCALE[1];pos[i*3+2]=z/HEAD_SCALE[2];
    const side=smooth(z,-.045,-.005),px=x/ex*.325*(1+.5*side),py=.028+(y-ey)*.535/(ey-head.lip);
    uv[i*2]=THREE.MathUtils.clamp(.5-.5*px,.01,.99);uv[i*2+1]=side>.98?.01:THREE.MathUtils.clamp(.5+.5*py,.01,.99);
    const grow=smooth(y-hairline(aroundHead(x,z)),-.012,.016);
    const ear=smooth(Math.abs(x),.0765,.0815)*(y<.032&&y>-.05&&z>-.03&&z<.05?1:0);
    trait[i*4]=kit.part[i]?0:grow*(1-ear);trait[i*4+1]=kit.lip[i];trait[i*4+2]=kit.rim[i];trait[i*4+3]=kit.part[i];
    ao[i]=Math.min(1,.16+kit.ao[i]*1.02);
    const under=1-smooth(y,-.112,-.080);ao[i]+=(Math.max(ao[i],.86)-ao[i])*under;
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.BufferAttribute(pos,3));
  geo.setAttribute('uv',new THREE.BufferAttribute(uv,2));
  geo.setAttribute('trait',new THREE.BufferAttribute(trait,4));
  geo.setAttribute('cavity',new THREE.BufferAttribute(ao,1));
  geo.setIndex(new THREE.BufferAttribute(kit.index,1));
  geo.morphAttributes.position=kit.morphs;geo.morphTargetsRelative=true;
  // 法線はmの形で求め、拡大率の分を戻しておく。
  const real=new THREE.BufferGeometry();real.setAttribute('position',new THREE.BufferAttribute(p,3));real.setIndex(geo.index);real.computeVertexNormals();
  const nn=real.attributes.normal.array.slice();
  for(let i=0;i<n;i++){const v=new V3(nn[i*3]*HEAD_SCALE[0],nn[i*3+1]*HEAD_SCALE[1],nn[i*3+2]*HEAD_SCALE[2]).normalize();v.toArray(nn,i*3);}
  geo.setAttribute('normal',new THREE.BufferAttribute(nn,3));
  geo.computeBoundingSphere();
  const shape={id,geo,p,eye:head.eye,lip:head.lip,skull:skullMap(p,kit)};
  kit.heads.set(id,shape);return shape;
}
// 頭の中心から見た、地肌までの距離の表。髪とヘアバンドを頭の丸みに沿わせる。
const SKULL_C=new V3(0,.014,.012);
function skullMap(p,kit){
  const A=48,B=32,table=new Float32Array((A+1)*(B+1)),dirs=[],radii=[];
  for(let i=0;i<kit.n;i++){
    const x=p[i*3],y=p[i*3+1],z=p[i*3+2];
    if(kit.part[i]||y<-.118||kit.ao[i]<.42)continue;
    if(Math.abs(x)>.0745&&y<.034&&y>-.055&&z>-.035&&z<.055)continue;
    const d=new V3(x,y,z).sub(SKULL_C),r=d.length();dirs.push(d.divideScalar(r));radii.push(r);
  }
  for(let j=0;j<=B;j++)for(let i=0;i<=A;i++){
    const a=i/A*2*Math.PI-Math.PI,e=j/B*Math.PI-Math.PI/2,x=Math.sin(a)*Math.cos(e),y=Math.sin(e),z=-Math.cos(a)*Math.cos(e);
    let sum=0,w=0;
    for(let k=0;k<dirs.length;k++){
      const c=dirs[k].x*x+dirs[k].y*y+dirs[k].z*z;
      if(c<.93)continue;
      const g=1/(.0004+(1-c))**3;sum+=g*radii[k];w+=g;
    }
    table[j*(A+1)+i]=w?sum/w:.1;
  }
  return d=>{
    const u=(Math.atan2(d.x,-d.z)+Math.PI)/(2*Math.PI)*A,v=(Math.asin(THREE.MathUtils.clamp(d.y,-1,1))+Math.PI/2)/Math.PI*B;
    const i=Math.min(A-1,Math.floor(u)),j=Math.min(B-1,Math.floor(v)),f=u-i,g=v-j,at=(a,b)=>table[(j+b)*(A+1)+i+a];
    return (at(0,0)*(1-f)+at(1,0)*f)*(1-g)+(at(0,1)*(1-f)+at(1,1)*f)*g;
  };
}
const bandHeight=a=>.050+.010*Math.cos(a);
const BAND_HALF=.0165;
function headBand(shape,color){
  const mesh=sweatBand(color),n=72,m=8,pos=[],uv=[],tint=[],idx=[],d=new V3();
  for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
    const u=i/n,a=(u-.5)*2*Math.PI,t=j/m-.5,y=bandHeight(a)+2*t*BAND_HALF;
    // 布の厚みと、上下の縁の丸み、ゆるいしわ。
    const edge=Math.max(0,Math.abs(t)*2-.78)/.22,puff=.0076-.0042*edge*edge+.0006*Math.sin(9*a+14*t)+.0005*Math.sin(23*a-9*t);
    const level=y-SKULL_C.y;let r=.085;
    for(let k=0;k<4;k++){d.set(Math.sin(a)*r,level,-Math.cos(a)*r);const len=d.length();r=Math.sqrt(Math.max(.002,shape.skull(d.divideScalar(len))**2-level*level));}
    r+=puff;
    pos.push(Math.sin(a)*r/HEAD_SCALE[0],y/HEAD_SCALE[1],(SKULL_C.z-Math.cos(a)*r)/HEAD_SCALE[2]);
    uv.push(u,t+.5);const s=.95-.20*edge+.03*Math.sin(14*t+3*a);tint.push(s,s,s);
    if(i<n&&j<m){const o=j*(n+1)+i;idx.push(o,o+1,o+n+1,o+1,o+n+2,o+n+1);}
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setAttribute('color',new THREE.Float32BufferAttribute(tint,3));g.setIndex(idx);g.computeVertexNormals();
  mesh.geometry=g;mesh.castShadow=true;return mesh;
}
// 髪型ごとの長さ（上・横・後ろ、m）、ふくらみ、束の幅、くせ、流れ。
const HAIR_CUTS={
  crop:{top:.012,side:.008,back:.008,puff:.002,wide:.0052,wave:0,count:900},
  short:{top:.058,side:.020,back:.024,puff:.011,wide:.0105,wave:.10,count:900,sweep:[.45,.9]},
  swept:{top:.066,side:.028,back:.034,puff:.014,wide:.0110,wave:.30,count:950,sweep:[.35,1]},
  curly:{top:.060,side:.042,back:.046,puff:.020,wide:.0095,wave:1,count:1500,sweep:[0,.2]},
  long:{top:.105,side:.150,back:.165,puff:.012,wide:.0125,wave:.42,count:1000,sweep:[.5,.5],fall:1},
  bob:{top:.120,side:.135,back:.130,puff:.012,wide:.0130,wave:.04,count:1050,sweep:[.7,.12],fall:1},
  bun:{top:.120,side:.115,back:.090,puff:.006,wide:.0115,wave:.03,count:900,tie:[0,.078,.088]}
};
const hairGeos=new Map();
function hairStrands(ch,shape,style,far){
  const key=shape.id+style+(ch.band?'b':'')+(far?'f':'');
  if(hairGeos.has(key))return hairGeos.get(key);
  const cut=HAIR_CUTS[style]||HAIR_CUTS.short,smooth=THREE.MathUtils.smoothstep,lerp=THREE.MathUtils.lerp;
  const pos=[],nor=[],uv=[],rgb=[],way=[],idx=[];
  const rnd=i=>{const v=Math.sin(i*127.1+.7)*43758.5453;return v-Math.floor(v);};
  const tie=cut.tie&&new V3(...cut.tie),down=new V3(0,-1,0);
  const count=Math.round(cut.count*(far?.34:1)),rows=far?4:style==='crop'?3:7,wide=cut.wide*(far?1.75:1);
  const strand=(path,width,shade,seed)=>{
    const base=pos.length/3,side=new V3(),t0=new V3(),out=new V3();
    for(let k=0;k<path.length;k++){
      const t=k/(path.length-1);
      t0.copy(path[Math.min(k+1,path.length-1)]).sub(path[Math.max(0,k-1)]).normalize();
      out.copy(path[k]).sub(SKULL_C).normalize();
      side.crossVectors(t0,out).normalize();
      if(rnd(seed+9)>.5)side.negate();
      const w=width*(1-.55*t*t),roll=(rnd(seed+4)-.5)*.5;
      for(const s of [-1,1]){
        pos.push((path[k].x+side.x*w*s*.5+out.x*roll*w*s*.5)/HEAD_SCALE[0],(path[k].y+side.y*w*s*.5+out.y*roll*w*s*.5)/HEAD_SCALE[1],(path[k].z+side.z*w*s*.5+out.z*roll*w*s*.5)/HEAD_SCALE[2]);
        // 束の面ではなく頭の丸みで光を受けると、かつらのような平たさが出ない。
        nor.push((out.x+side.x*s*.45)*HEAD_SCALE[0],(out.y+side.y*s*.45)*HEAD_SCALE[1],(out.z+side.z*s*.45)*HEAD_SCALE[2]);
        way.push(t0.x,t0.y,t0.z);
        const u=.58+.39*s*(.55+.45*rnd(seed+2));uv.push(u,1-t*.98);
        const c=shade*(.50+.50*smooth(t,0,.45));rgb.push(c,c,c);
      }
      if(k<path.length-1){const o=base+2*k;idx.push(o,o+2,o+1,o+1,o+2,o+3);}
    }
  };
  const d=new V3(),p=new V3(),dir=new V3(),n=new V3();
  let made=0;
  for(let i=0;made<count&&i<count*9;i++){
    // 球面にまんべんなく散らした根元から、生え際の内側だけを使う。
    const gy=1-2*((i*.7548777+.04*rnd(i))%1),ga=6.2831853*((i*.5698403+.04*rnd(i+70))%1),s=Math.sqrt(Math.max(0,1-gy*gy));
    d.set(Math.sin(ga)*s,gy,-Math.cos(ga)*s);
    const r=shape.skull(d);p.copy(d).multiplyScalar(r).add(SKULL_C);
    const a=aroundHead(p.x,p.z),inside=p.y-hairline(a);
    if(inside<.0015+.007*rnd(i+5))continue;
    made++;
    const up=smooth(p.y,.045,.088),rear=smooth(Math.abs(a),1.7,2.5),sd=Math.sign(p.x||1);
    let length=lerp(lerp(cut.side,cut.back,rear),cut.top,up)*(.72+.5*rnd(i+11));
    // 刈り上げ：生え際に近いほど短い。
    if(!cut.fall&&!cut.tie)length*=.30+.70*smooth(inside,0,.040);
    const layer=rnd(i+23),phase=6.283*rnd(i+31),path=[];
    const part=style==='bob'||style==='long'?.020:0;
    for(let k=0;k<rows;k++){
      const t=k/(rows-1);
      n.copy(p).sub(SKULL_C);let R=n.length();n.divideScalar(R);
      const level=p.y;
      if(tie){dir.copy(tie).sub(p);if(dir.length()<.012&&k>1)break;dir.normalize();}
      else if(style==='curly')dir.set(Math.sin(phase+5*t),.25-.9*(1-up)+.5*Math.cos(phase+6*t),Math.cos(phase*1.7+5*t)).normalize();
      else if(cut.fall){
        const over=p.x-part;dir.set(Math.sign(over||1)*(.95*up+.05),-.35-.9*(1-up),.55*up+.18).normalize();
        if(Math.abs(a)<1.1&&level<.06)dir.z+=.9*(1-up);
      }else dir.set(cut.sweep?cut.sweep[0]*(.55+.45*Math.sin(phase))*up:0,-1.05*(1-up)+.20*up,(cut.sweep?cut.sweep[1]:.4)*up+.30*(1-up)).normalize();
      if(cut.wave&&style!=='curly'){dir.x+=cut.wave*.9*Math.sin(phase+7*t);dir.y+=cut.wave*.5*Math.cos(phase*1.3+6*t);}
      const free=cut.fall?smooth(-level,-.01,.06):0;
      dir.lerp(down,.9*free);
      dir.addScaledVector(n,-dir.dot(n)*(1-.55*free)).normalize();
      // 根元は地肌、先は髪型のふくらみの分だけ浮く。ヘアバンドの下では押さえる。
      const skin=shape.skull(n);
      let lift=.0012+cut.puff*(.25+.95*layer)*Math.sin(Math.PI*Math.min(1,.12+.62*t))*(.35+.65*Math.max(up,cut.fall?.8:0,style==='curly'?.85:0));
      if(style==='curly')lift+=.007*Math.sin(phase+9*t)*t;
      if(ch.band){
        const gap=Math.abs(level-bandHeight(a)),press=1-smooth(gap,BAND_HALF*.9,BAND_HALF+.014);
        lift=lerp(lift,.0012,press);
      }
      const want=skin+lift;
      if(R<want||!free)p.copy(n).multiplyScalar(want).add(SKULL_C);
      path.push(p.clone());
      p.addScaledVector(dir,length/(rows-1));
    }
    if(path.length>2)strand(path,wide*(.7+.6*rnd(i+41))*(length<.014?.6:1),.78+.42*rnd(i+51),i);
  }
  if(tie){ // おだんご・結んだ毛先
    const c=new V3(0,.088,.108),R=.029;
    for(let i=0;i<(far?70:220);i++){
      const gy=1-2*rnd(i+900),ga=i*2.39996,s=Math.sqrt(1-gy*gy),q=new V3(Math.sin(ga)*s,gy,Math.cos(ga)*s),axis=new V3(.3,.75,.6).normalize(),path=[];
      for(let k=0;k<(far?3:5);k++){const v=q.clone().applyAxisAngle(axis,k*.42).multiplyScalar(R*(1+.10*rnd(i+77)));path.push(v.add(c));}
      strand(path,wide*.95,.72+.45*rnd(i+33),i+5000);
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(nor,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
  g.setAttribute('way',new THREE.Float32BufferAttribute(way,3));g.setIndex(idx);g.computeBoundingSphere();
  hairGeos.set(key,g);return g;
}
function hairMaterial(color){
  const mat=M(color,{vertexColors:true,side:THREE.DoubleSide,roughness:.86,map:hairFibers(),alphaTest:.36});
  mat.alphaToCoverage=true;
  mat.customProgramCacheKey=()=>'strand-hair';
  mat.onBeforeCompile=shader=>{
    shader.vertexShader='attribute vec3 way;varying vec3 vWay;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvWay=normalize(mat3(modelViewMatrix)*way);');
    // 髪の毛の向きに沿って横に伸びるつや。
    shader.fragmentShader='varying vec3 vWay;\n'+shader.fragmentShader.replace('#include <normal_fragment_begin>','vec3 normal=normalize(vNormal);vec3 geometryNormal=normal;')
      .replace('#include <tonemapping_fragment>',`
      #if NUM_DIR_LIGHTS > 0
        vec3 eyeWay=normalize(vViewPosition),T=normalize(vWay);
        for(int i=0;i<1;i++){
          vec3 L=directionalLights[1].direction,H=normalize(L+eyeWay);
          float s=sqrt(max(0.,1.-pow(dot(T,H),2.))),front=smoothstep(-.1,.4,dot(normal,L));
          gl_FragColor.rgb+=directionalLights[1].color*front*(.014*pow(s,90.)+diffuseColor.rgb*.18*pow(s,14.))*vColor;
        }
      #endif
      #include <tonemapping_fragment>`);
  };
  return mat;
}
const IRIS={mederer:'#6a5136',cinnamon:'#5f7068',shakovic:'#5d7787',nadare:'#4a3420'};
function eyePair(shape,ch){
  const [ex,ey,ez,er]=shape.eye,g=new THREE.BufferGeometry(),pos=[],nor=[],look=[],idx=[],n=14,m=10;
  for(const side of [-1,1]){
    const base=pos.length/3;
    for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
      const t=j/m*1.35,a=i/n*2*Math.PI,x=Math.sin(t)*Math.cos(a),y=Math.sin(t)*Math.sin(a),z=-Math.cos(t);
      pos.push((side*ex+x*er*.985)/HEAD_SCALE[0],(ey+y*er*.985)/HEAD_SCALE[1],(ez+z*er*.985)/HEAD_SCALE[2]);
      nor.push(x*HEAD_SCALE[0],y*HEAD_SCALE[1],z*HEAD_SCALE[2]);look.push(x,y,side);
      if(i<n&&j<m){const o=base+j*(n+1)+i;idx.push(o,o+1,o+n+1,o+1,o+n+2,o+n+1);}
    }
  }
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(nor,3));
  g.setAttribute('look',new THREE.Float32BufferAttribute(look,3));g.setIndex(idx);
  const mat=M('#ffffff',{roughness:.16,side:THREE.DoubleSide}),gaze={value:new THREE.Vector2()},iris={value:new THREE.Color(IRIS[ch.id]||'#3b2517')};
  mat.customProgramCacheKey=()=>'player-eye';
  mat.onBeforeCompile=shader=>{
    shader.uniforms.gaze=gaze;shader.uniforms.iris=iris;
    shader.vertexShader='attribute vec3 look;varying vec3 vLook;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvLook=look;');
    shader.fragmentShader='varying vec3 vLook;uniform vec2 gaze;uniform vec3 iris;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 q=vLook.xy-gaze;float r=length(q),a=atan(q.y,q.x);
      vec3 white=mix(vec3(.80,.765,.735),vec3(.66,.47,.43),smoothstep(.45,.85,abs(vLook.x)));
      float fibre=.5+.5*sin(a*41.+5.*sin(a*7.));
      vec3 ring=iris*(.62+.45*fibre)*(1.+.7*smoothstep(.30,.16,r));
      ring*=1.-.72*smoothstep(.28,.365,r);
      vec3 tone=mix(ring,white,smoothstep(.352,.392,r));
      tone*=smoothstep(.125,.165,r)*.96+.04;
      // 上まぶたの影。
      tone*=1.-.62*smoothstep(-.02,.36,vLook.y);
      diffuseColor.rgb=tone;`);
  };
  const mesh=new THREE.Mesh(g,mat);mesh.userData.gaze=gaze;return mesh;
}
// 写真の目と口を肌で埋め、形のある目と唇に置き換える。
function eraseFeatures(ctx,n){
  const im=ctx.getImageData(0,0,n,n),d=im.data,at=(x,y)=>4*(Math.round((1-y)*n/2)*n+Math.round((x+1)*n/2));
  const mean=(cx,cy,r)=>{const s=[0,0,0];let c=0;for(let y=-r;y<=r;y+=r/4)for(let x=-r;x<=r;x+=r/4){const k=at(cx+x,cy+y);for(let a=0;a<3;a++)s[a]+=d[k+a];c++;}return s.map(v=>v/c);};
  const smooth=THREE.MathUtils.smoothstep;
  const fill=(cx,cy,rx,ry,tones,edge=.62)=>{
    for(let j=0;j<n;j++){const y=1-2*j/n;if(Math.abs(y-cy)>ry)continue;
      for(let i=0;i<n;i++){const x=2*i/n-1,q=Math.hypot((x-cx)/rx,(y-cy)/ry);if(q>=1)continue;
        const w=1-smooth(q,edge,1),t=(x-cx)/rx*.5+.5,u=(y-cy)/ry*.5+.5,k=4*(j*n+i),grain=((i*73^j*151)&15)/15*5-2.5;
        for(let a=0;a<3;a++){const low=tones[0][a]*(1-t)+tones[1][a]*t,high=tones[2][a]*(1-t)+tones[3][a]*t;d[k+a]+=(low*(1-u)+high*u+grain-d[k+a])*w;}
      }}
  };
  // 写真に焼き付いた片側だけの影を左右で均す（光は試合の照明に任せる）。
  const small=document.createElement('canvas'),m=28;small.width=small.height=m;
  const sc=small.getContext('2d',{willReadFrequently:true});sc.imageSmoothingQuality='high';
  const half=document.createElement('canvas');half.width=half.height=m*4;
  const hc=half.getContext('2d');hc.imageSmoothingQuality='high';hc.drawImage(ctx.canvas,0,0,m*4,m*4);sc.drawImage(half,0,0,m,m);
  const low=sc.getImageData(0,0,m,m).data;
  const soft=(x,y,a)=>{x=Math.min(m-1.001,Math.max(0,x*m-.5));y=Math.min(m-1.001,Math.max(0,y*m-.5));const i=x|0,j=y|0,f=x-i,g=y-j,v=(u,w)=>low[4*((j+w)*m+i+u)+a];return (v(0,0)*(1-f)+v(1,0)*f)*(1-g)+(v(0,1)*(1-f)+v(1,1)*f)*g;};
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const k=4*(j*n+i),x=(i+.5)/n,y=(j+.5)/n;
    for(let a=0;a<3;a++){const own=soft(x,y,a),other=soft(1-x,y,a),want=.5*(own+other)*.35+.65*Math.max(own,other);d[k+a]*=Math.min(1.9,Math.max(.75,want/Math.max(12,own)));}
  }
  // 斜め向きの写真で薄くなった側の眉は、濃い側から写す。
  const even=d.slice();
  for(let j=0;j<n;j++){
    const y=1-2*j/n;if(y<.06||y>.34)continue;
    for(let i=0;i<n;i++){
      const x=Math.abs(2*i/n-1),w=.8*smooth(y,.06,.11)*(1-smooth(y,.25,.34))*smooth(x,.05,.12)*(1-smooth(x,.52,.62)),k=4*(j*n+i),o=4*(j*n+n-1-i);
      for(let a=0;a<3;a++)d[k+a]+=(Math.min(even[k+a],even[o+a])-even[k+a])*w;
    }
  }
  for(const s of [-1,1]){
    const below=mean(s*.33,-.135,.045),out=mean(s*.50,-.06,.03);
    const lid=below.map((v,a)=>v*[.93,.86,.84][a]);
    fill(s*.325,.022,.235,.098,s>0?[below,out,lid,lid]:[out,below,lid,lid]);
  }
  const l=mean(-.34,-.40,.05),r=mean(.34,-.40,.05),c=mean(0,-.70,.05),lo=l.map((v,a)=>.5*(v+c[a])),ro=r.map((v,a)=>.5*(v+c[a]));
  fill(0,-.512,.41,.135,[lo,ro,l,r],.70);
  ctx.putImageData(im,0,0);
}
const faceMaps=new Map();
function faceMap(ch,skin){
  const key=ch.id;
  if(faceMaps.has(key))return faceMaps.get(key);
  const task=portraitMap(ch,skin).then(map=>{
    if(!map)return null;
    const n=map.image.width,c=document.createElement('canvas');c.width=c.height=n;
    const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(map.image,0,0);
    try{eraseFeatures(ctx,n);}catch(e){return map;}
    const out=new THREE.CanvasTexture(c);out.anisotropy=4;return out;
  });
  faceMaps.set(key,task);return task;
}
function blankFace(skin){
  const c=document.createElement('canvas');c.width=c.height=4;const ctx=c.getContext('2d');ctx.fillStyle='#'+skin.color.getHexString();ctx.fillRect(0,0,4,4);return new THREE.CanvasTexture(c);
}
// buildRig から呼ぶ。頭・目・髪・ヘアバンドを1つの頭にまとめる。
function sculptHead(R){
  const ch=R.p.char||{},shape=headShape(ch);
  if(!shape)return false;
  const head=R.head,skin=M(ch.skin||SKIN),style=ch.id==='mederer'||ch.id==='kids'?'swept':ch.hair||'short';
  const mat=M('#fbefe6',{map:blankFace(skin),roughness:.50});
  mat.morphTargets=true;
  const hairC={value:new THREE.Color(ch.hairC||'#35241c').multiplyScalar(.62)},lipTone={value:ch.sex==='f'?.62:.40};
  mat.customProgramCacheKey=()=>'player-head';
  mat.onBeforeCompile=shader=>{
    shader.uniforms.hairC=hairC;shader.uniforms.lipTone=lipTone;shader.uniforms.sweat=R.sweat||{value:.3};
    shader.vertexShader='attribute vec4 trait;attribute float cavity;varying vec4 vTrait;varying float vCavity;varying vec3 facePos;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvTrait=trait;vCavity=cavity;facePos=position*vec3(.094,.1195,.0995);');
    shader.fragmentShader='varying vec4 vTrait;varying float vCavity;varying vec3 facePos;uniform vec3 hairC;uniform float lipTone,sweat;\n'+skinNoise+shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      float fine=1.-smoothstep(.0008,.003,length(fwidth(facePos)));
      float blotch=skinTone(facePos*38.)*.6+skinTone(facePos*95.)*.4-.5;
      diffuseColor.rgb*=1.+vec3(.05,.10,.12)*blotch;
      diffuseColor.rgb*=1.+.09*fine*(skinTone(facePos*620.)-.5);
      float lips=smoothstep(.25,.75,vTrait.y);
      diffuseColor.rgb*=mix(vec3(1.),vec3(.93,.66,.64),lips*lipTone*1.5);
      diffuseColor.rgb*=1.-.10*lips*lipTone*(.5+.5*sin(facePos.x*2600.))*fine;
      // まつ毛の生え際
      diffuseColor.rgb*=1.-.80*smoothstep(.30,.95,vTrait.z);
      // 地肌から生える短い毛。生え際は点々と薄くなる。
      float grain=mix(.5,skinTone(facePos*vec3(1100.,300.,1100.)),fine)*.6+skinTone(facePos*170.)*.4;
      float hairy=smoothstep(-.30,.62,vTrait.x*1.62-grain);
      diffuseColor.rgb=mix(diffuseColor.rgb,hairC*(.75+.5*grain),hairy*.95);
      if(vTrait.w>.5)diffuseColor.rgb=vTrait.w>1.5?vec3(.60,.27,.26):vec3(.86,.83,.77);
      diffuseColor.rgb*=mix(vec3(vCavity),vec3(1.),vec3(.34,.10,.06));
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor=clamp(roughnessFactor-.15*lips+.12*blotch-.14*sweat*skinTone(facePos*240.)+.35*hairy,.25,1.);
    `).replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n'+bumpNormal('(blotch*.00012*fine)','1.0'))
    .replace('#include <tonemapping_fragment>',skinHighlight.replace('  #include <tonemapping','  gl_FragColor.rgb*=mix(.30,1.,smoothstep(.16,.50,vCavity))*(vTrait.w>.5?.55:1.);\n  gl_FragColor.rgb+=diffuseColor.rgb*vec3(.11,.085,.075)*(1.-smoothstep(-.125,-.085,facePos.y));\n  #include <tonemapping'));
  };
  head.geometry=shape.geo;head.material=mat;head.updateMorphTargets();
  head.userData.lid={value:0};head.userData.effort={value:new THREE.Vector2()};head.userData.sculpted=true;
  for(const name of ['features','exParts']){const o=head.getObjectByName(name);if(o)o.visible=false;}
  if(ch.photo&&portraitFit[ch.id])faceMap(ch,skin).then(map=>{if(map){mat.map=map;mat.needsUpdate=true;}});
  const eyes=eyePair(shape,ch);head.add(eyes);head.userData.eyes=eyes;
  const hair=new THREE.Mesh(hairStrands(ch,shape,style,false),hairMaterial(ch.hairC||'#473126'));
  hair.castShadow=true;head.add(hair);R.strands=hair;R.hairKit=[ch,shape,style];
  if(ch.band){const band=headBand(shape,ch.band);head.add(band);}
  for(const h of [R.hair,R.hairB,R.hairX,R.band])if(h)h.visible=false;
  R.blendHair=true;return true;
}
const _gazeV=new V3();
function animateFace(R){
  const head=R.head,u=head.userData;
  if(!u.sculpted)return;
  const k=head.morphTargetInfluences,e=u.effort.value;
  k[0]=Math.min(1,.12+u.lid.value*.88+.08*e.x);k[1]=.62*Math.min(1,Math.max(0,e.y));k[2]=Math.min(1,Math.max(0,e.x+.35*e.y));k[3]=.20*(1-Math.min(1,e.x));
  // 目はボールを追う。頭で向ききれない分だけ動かす。
  const g=u.eyes.userData.gaze.value;let gx=0,gy=0;
  if(ball&&!VIEWER){
    _gazeV.set(ball.x,Math.max(0,ball.z),ball.y).sub(head.position);
    if(_gazeV.length()>.5){_gazeV.normalize().applyQuaternion(head.quaternion.clone().invert());if(_gazeV.z<-.2){gx=THREE.MathUtils.clamp(_gazeV.x,-.34,.34);gy=THREE.MathUtils.clamp(_gazeV.y,-.22,.16);}}
  }
  const s=1-Math.exp(-20*Math.min(.05,frameDt));g.x+=(gx-g.x)*s;g.y+=(gy-g.y)*s;
}
