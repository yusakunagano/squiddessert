// One mesh per hairstyle. Local coordinates follow the scaled head, front = -Z.
const hairShapes=new Map();
function hairShape(style,banded=false){
  const key=style+(banded?'-band':'');
  if(hairShapes.has(key))return hairShapes.get(key);
  const pos=[],rgb=[],idx=[],tau=Math.PI*2;
  const curly=style==='curly'||style==='knot',short=style==='crop',bob=style==='bob',long=style==='long';
  const volume=short?.042:curly?.19:.118;
  function strand(a,t,lift){
    const front=Math.cos(a),back=Math.max(0,-front);
    const edge=1.55-.16*Math.exp(-(((front-.04)/.19)**2))+.038*Math.sin(23*a)+.026*Math.cos(41*a)+.065*Math.sin(3*a+.5)-.54*front+.24*back+.04*Math.sin(5*a)+.018*Math.sin(13*a);
    const u=t*edge, wave=curly?.045*Math.sin(17*a+18*t):.014*Math.cos(11*a-5*t);
    const r=1.015+volume*(1-.72*t)+wave*Math.sin(u)+lift;
    const x=Math.sin(a)*Math.sin(u)*r,z=-front*Math.sin(u)*(r+.065);
    return [x,Math.cos(u)*r+.02,z+.065];
  }
  function strip(n,sample){
    let base=pos.length/3;
    for(let i=0;i<=n;i++){
      for(let j=-1;j<=1;j++){
        const [p,c]=sample(i/n,j);
        if(banded){
          const h=p[1]+.08*p[2],r=Math.hypot(p[0],p[2]);
          const tuck=THREE.MathUtils.smoothstep(h,.185,.275)*(1-THREE.MathUtils.smoothstep(h,.63,.76));
          const limit=.874-.42*(h-.44);
          if(r>limit){const scale=1-tuck*(1-limit/r);p[0]*=scale;p[2]*=scale;}
        }
        pos.push(...p);rgb.push(c,c,c);
      }
      if(i<n){for(let k=0;k<2;k++){
        const a=base+3*i+k;
        idx.push(a,a+3,a+1,a+1,a+3,a+4);
      }}
    }
  }
  for(let i=0;i<48;i++)strip(14,(t,j)=>[strand((i+(j+1)/2)*tau/48,t,0),.66]);
  for(let i=0;i<144;i++){
    const a=i*tau/144, seed=Math.sin(i*38.14);
    const shade=.84+.155*Math.sin(11*a)+.13*Math.sin(i*16.4)+.075*seed;
    strip(16,(t,j)=>{
      const u=.015+t*(1.014+.043*seed);
      const sweep=(short?.13:.63)*(1-t)+(.065+.07*seed)*Math.sin(6*t+seed)
        +.085*Math.sin(7*a)*Math.sin(Math.PI*t);
      const w=(.052+.022*seed)*(1-t**4);
      const p=strand(a+sweep+j*w,u,(j?-.003:.024+.018*seed)*Math.sin(t*2.65)+.029*Math.sin(9*a)*Math.sin(t*3.14));
      return [p,shade*(j?.9:1.03)*(.73+.27*Math.sin(t*2.8))];
    });
    if((bob||long)&&Math.cos(a)<.27){
      strip(10,(t,j)=>{
        const angle=a+.055*j*(1-t**6)+.07*Math.sin(t*5+seed);
        const r=1.08+.055*Math.sin(t*5+seed)+(j?0:.032);
        return [[r*Math.sin(angle)*(long?1-.38*t:1),.33-t*((long?2:1.39)+.13*seed),.09-r*Math.cos(angle)+t*(long?.38:.05)],shade*(j?.64:1)];
      });
    }
  }
  // Fine broken silhouettes share the scalp material and draw call.
  if(!short)for(let i=0;i<76;i++){
    const a=i*2.39996,phase=Math.sin(i*42.13);
    strip(7,(t,j)=>{
      const u=.22+.22*phase+.55*t;
      return [strand(a+.45*(1-u)+.11*Math.sin(5*u+phase)+j*.009*(1-t),
        u,.008+(.047+.029*phase)*Math.sin(Math.PI*t)),.79+.16*phase];
    });
  }
  // Tapered locks in front of the ears, sharing the scalp draw call.
  if(style!=='knot')for(const side of [-1,1])for(let k=-7;k<=7;k++){
    strip(10,(t,j)=>{
      const strand=k/7,tip=(short?.155:long||bob?.355:.26)+.027*Math.sin(k*7);
      const y=.37-(.37+tip)*t,z=-.29+.067*t+(.143-.085*t)*(strand+j*.16)*(1-t**9);
      const x=.888+.31*(z+.22)-.52*y*y+.138*(1-t)**3+.012*(1-j*j);
      return [[side*x,y,z],(.83+.12*Math.sin(k*4))*(j?.88:1.09)];
    });
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
  geo.setIndex(idx);geo.computeVertexNormals();hairShapes.set(key,geo);return geo;
}
function applyHair(R){
  if(R.blendHair||!R.head)return;
  const ch=R.p.char||{},style=ch.hair||'short';
  const mat=M(ch.hairC||'#473126',{vertexColors:true,side:THREE.DoubleSide,roughness:.69});
  const cap=new THREE.Mesh(hairShape(style,!!ch.band),mat);
  cap.castShadow=true;R.head.add(cap);
  if(style==='bun'){
    const knot=new THREE.Mesh(hairShape('knot'),mat);
    knot.position.set(0,.69,.86);knot.scale.setScalar(.57);knot.rotation.x=1.17;R.head.add(knot);
  }
  for(const h of [R.hair,R.hairB,R.hairX])if(h)h.visible=false;
  R.blendHair=true;
}
// 選手の3D人形
const SKIN = '#e2b48c';
const PHOTO_FACE = true;
// Eye midpoint, eye spacing, lip line and horizontal nose offset in the 480px portraits.
const portraitFit={
  mederer:[240,172,44,220,1],cinnamon:[246,137,45,184,5],
  nadare:[241,133,45,187,-3],alcaros:[242,161,47,212,-2],
  shakovic:[251,129,43,178,5],nishikigoi:[248,151,48,204,1],
  naoko:[260,145,40,192,6],kimiko:[248,139,44,189,2],
  univ:[246,132,43,178,3],hs:[251,154,44,207,4],kids:[248,167,46,216,-2]
};
const loadedPortraits=new Map(),portraitCache=new Map(),faceMeshes=new WeakMap();
// Shoulder span, waist, limb mass, jaw, cheek width. Independent of gameplay reach.
const physique={
  mederer:[1.02,1,.97,1,.98],cinnamon:[.97,.95,.9,.92,.97],
  nadare:[1.05,1.03,1.15,1.07,1.01],alcaros:[1.04,.98,1.12,1.04,1.02],
  shakovic:[1,.94,.93,.91,.94],nishikigoi:[.98,.99,1,.97,1],
  naoko:[.96,1,1.02,.96,1.03],kimiko:[.94,.93,.9,.89,.99],
  univ:[1,.98,.94,.98,1],hs:[.94,.94,.89,.92,.98],kids:[.91,.94,.82,.97,1.04]
};
function portraitGeo(source,ch){
  if(!faceMeshes.has(source))faceMeshes.set(source,new Map());
  const cache=faceMeshes.get(source);
  if(cache.has(ch.id))return cache.get(ch.id);
  const [,,,mandible,width]=physique[ch.id]||[1,1,1,1,1];
  const bell=(d,w)=>Math.exp(-((d/w)**2));
  const geo=source.clone(),p=geo.attributes.position,uv=new Float32Array(p.count*2);
  const tint=new Float32Array(p.count*3);
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    // Fade out before the ears. Keep the UV seam entirely in the plain skin margin.
    // Round the chin and keep the cheekbones wider than the jaw.
    const jaw=THREE.MathUtils.smoothstep(-y,.28,1);
    const r=Math.abs(x),front=THREE.MathUtils.smoothstep(-z,.33,.81);
    const socket=bell(r-.325,.19)*bell(y-.028,.099);
    const brow=bell(r-.31,.263)*bell(y-.163,.076);
    const cheek=bell(r-.43,.205)*bell(y+.185,.15);
    const bridge=bell(x,.102)*bell(y+.063,.235);
    const chin=bell(x,.32)*bell(y+.779,.167);
    const lip=bell(x,.255)*bell(y+.506,.069);
    const ear=bell(r-.936,.083)*bell(y+.169,.192);
    const cavity=bell(r-.953,.11)*bell(y+.162,.14)*bell(z-.009,.098);
    const helix=bell(r-.963,.078)*bell(y+.195,.242)*bell(z-.007,.15);
    const occlusion=.17*socket+.11*bell(x,.17)*bell(y+.29,.039)+.15*bell(y+.91,.19);
    tint.set([1-occlusion-.29*cavity,1-occlusion-.45*cavity-.11*helix,
      1-occlusion-.40*cavity-.1*helix],3*i);
    const shape=front*(.047*socket-.033*brow-.05*cheek-.034*bridge-.045*chin-.044*lip);
    p.setXYZ(i,x*(width+(.134+mandible-1)*jaw)-Math.sign(x)*.043*ear,
      y+.086*jaw*jaw+.038*bell(y+1.1,.12),z+shape);
    const temple=THREE.MathUtils.smoothstep(z,-.65,-.28);
    uv[2*i]=.5-.5*x*(1+.48*temple);
    uv[2*i+1]=z>.15?0:.5+.5*y;
  }
  geo.computeVertexNormals();
  geo.setAttribute("color",new THREE.BufferAttribute(tint,3));
  geo.setAttribute('uv',new THREE.BufferAttribute(uv,2));
  cache.set(ch.id,geo);return geo;
}
function portraitMap(ch,skin){
  if(portraitCache.has(ch.photo))return portraitCache.get(ch.photo);
  const task=new Promise(resolve=>{
    const im=new Image();
    // The preview host redirects JPEGs to a CORS-enabled asset domain.
    im.crossOrigin="anonymous";
    im.onerror=()=>resolve(null);
    im.onload=()=>{
      try{
        const c=document.createElement('canvas'),n=256;
        c.width=c.height=n;
        const ctx=c.getContext('2d',{willReadFrequently:true});
        const [cx,eyes,gap,lips,offset]=portraitFit[ch.id];
        const sx=gap/.65,sy=(lips-eyes)/.535;
        ctx.drawImage(im,n/2-cx*n/(2*sx),.486*n-eyes*n/(2*sy),480*n/(2*sx),480*n/(2*sy));
        const src=ctx.getImageData(0,0,n,n).data,out=ctx.createImageData(n,n);
        const base=skin.color.toArray(),smooth=THREE.MathUtils.smoothstep;
        let lo=255,hi=0;
        for(let j=0;j<n;j++)for(let i=0;i<n;i++){
          const x=2*i/n-1,y=1-2*j/n;
          const shift=offset*n/(2*sx)*Math.exp(-9*x*x-14*(y+.22)**2);
          // Relax the corners of the smile in the menu photographs.
          const lipsY=Math.round(j-.016*n*smooth(Math.abs(x),.09,.26)*Math.exp(-42*(y+.48)**2));
          const k=4*(lipsY*n+Math.min(n-1,Math.max(0,Math.round(i+shift)))),dst=4*(j*n+i);
          const fade=1-smooth(Math.hypot(x/.83,(y+.14)/.88),.61,1);
          const mask=.96*fade*(1-smooth(y,.37,.56))*(1-smooth(-y,.61,.88));
          if(mask>.8){lo=Math.min(lo,src[k]);hi=Math.max(hi,src[k]);}
          for(let a=0;a<3;a++){
            const tone=Math.pow(src[k+a]/255,.95);
            out.data[dst+a]=255*(base[a]*(1-mask)+mask*(.1*base[a]+.9*tone));
          }
          out.data[dst+3]=255;
        }
        if(hi<65||hi-lo<24)return resolve(null);
        ctx.putImageData(out,0,0);
        const map=new THREE.CanvasTexture(c);map.anisotropy=4;
        loadedPortraits.set(ch.photo,map);resolve(map);
      }catch(e){resolve(null);}
    };
    im.src=ch.photo;
  });
  portraitCache.set(ch.photo,task);return task;
}

function headDeform(g, r){ const pa = g.attributes.position;
  for (let i = 0; i < pa.count; i++) { let x = pa.getX(i) / r, y = pa.getY(i) / r, z = pa.getZ(i) / r;
    const low = y < 0 ? Math.pow(-y, 1.5) : 0; // 下へいくほど細く（あご）
    x *= 0.88 * (1 - 0.3 * low); z *= (z < 0 ? 0.97 : 1.06) * (1 - 0.14 * low);
    if (z > 0 && y > -0.2) z *= 1.04; // 後頭部
    if (y < -0.55) z -= 0.07 * low; // あごを少し前へ
    pa.setXYZ(i, x * r, y * r, z * r); }
  g.computeVertexNormals(); return g; }
let HEAD_GEO = headDeform(new THREE.SphereGeometry(1, 28, 20), 1); // 写真がある選手は、顔に写真を貼る
const geoCyl = new THREE.CylinderGeometry(1, 1, 1, 20);
const geoSph = new THREE.SphereGeometry(1, 20, 14);
const geoCylT = new THREE.CylinderGeometry(0.68, 1, 1, 20), geoCylT2 = new THREE.CylinderGeometry(0.8, 1, 1, 20); // 先に向けて細くなる（太もも→ひざ、ふくらはぎ→足首）
function limbMesh(r, mat, geo){ const m = new THREE.Mesh(geo || geoCyl, mat); m.userData.r = r; m.castShadow = true; return m; }
function setLimbMesh(m, a, b){ const d = new V3().subVectors(b, a); m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(new V3(0, 1, 0), d.normalize()); }
function setLimb(m, a, b){
  const d = new V3().subVectors(b, a), len = d.length();
  m.position.copy(a).addScaledVector(d, 0.5);
  m.scale.set(m.userData.r, Math.max(0.001, len), m.userData.r);
  m.quaternion.setFromUnitVectors(new V3(0, 1, 0), d.normalize());
}
function ball3(r, mat){ const m = new THREE.Mesh(geoSph, mat); m.scale.setScalar(r); m.castShadow = true; return m; }
const rigs = [];
// Blenderで作ったラケット（読み込めたら、円や棒で作ったラケットと差し替える。読めなければ今までのまま）
let RACKET_GLB = null, SHOE_GLB = null, BODY_GLB = null;
// ---- Blenderで作った骨入りの体：今までの関節の位置に、骨を1本ずつ合わせて動かす ----
const BODY_REST = (() => { const J = { pelvis: [0, 0.78], belly: [0, 0.93], chest: [0, 1.18], neck0: [0, 1.34], neck1: [0, 1.54], clav: [0, 1.30] };
  for (const [s, n] of [[1, 'R'], [-1, 'L']]) Object.assign(J, { ['sho' + n]: [0.24 * s, 1.29], ['elb' + n]: [0.363 * s, 0.952], ['wri' + n]: [0.483 * s, 0.623], ['hip' + n]: [0.1 * s, 0.78], ['kne' + n]: [0.11 * s, 0.42], ['ank' + n]: [0.12 * s, 0.08] });
  const B = { hips: ['pelvis', 'belly', 'f'], spine: ['belly', 'chest', 'f'], chest: ['chest', 'neck0', 'f'], neck: ['neck0', 'neck1', 'f'] };
  for (const n of 'RL') Object.assign(B, { ['clav' + n]: ['clav', 'sho' + n, 'f'], ['uarm' + n]: ['sho' + n, 'elb' + n, 'p' + n], ['farm' + n]: ['elb' + n, 'wri' + n, 'p' + n], ['thigh' + n]: ['hip' + n, 'kne' + n, 'f'], ['shin' + n]: ['kne' + n, 'ank' + n, 'f'] });
  const v = k => new V3(J[k][0], J[k][1], 0), ref = { f: new V3(0, 0, -1), pR: new V3(0.95, 0, 0.3).normalize(), pL: new V3(-0.95, 0, 0.3).normalize() };
  return { B, v, ref }; })();
const _m0 = new THREE.Matrix4(), _m1 = new THREE.Matrix4(), _q = new THREE.Quaternion();
function frameM(m, d, f){ const y = d.clone().normalize(), z = f.clone().addScaledVector(y, -f.dot(y)); if (z.lengthSq() < 1e-8) z.set(0, 0, 1); z.normalize(); const x = new V3().crossVectors(y, z); return m.makeBasis(x, y, z); }
// Shade garments in bind coordinates so the weave follows the skeleton.
function sportsFabric(material,rig){
  const tension=rig.tension??={value:new THREE.Vector2()};
  const shirt=material.name==='Shirt';
  material.roughness=shirt?.83:.91;
  material.customProgramCacheKey=()=>shirt?'jersey':'shorts';
  material.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 clothPos;\n'+shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nclothPos=position;');
    shader.uniforms.tension=tension;
    shader.fragmentShader='uniform vec2 tension; varying vec3 clothPos;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 q=clothPos;
      float side=abs(q.x);
      float pull=tension.x*q.x*1.9+tension.y*(q.z+.05);
      float crease=sin(91.*q.y+sin(q.x*23.+pull*4.)*1.7+q.z*18.+pull*7.);
      float gather=sin(139.*q.y+9.*sin(5.*q.x+pull)+q.z*24.);
      float folds=(1.-smoothstep(.01,.22,abs(q.y-${shirt?'0.93':'0.72'})));
      float weave=sin(650.*q.x)*sin(690.*q.y);
      float stress=clamp(abs(pull)*1.8,0.,1.);
      diffuseColor.rgb*=.96+(.068+.066*stress)*folds*crease+.033*gather*folds+.016*weave;
      float hem=abs(q.y-${shirt?'0.856':'0.59'});
      diffuseColor.rgb*=1.-.16*(1.-smoothstep(.002,.008,hem));
      float seam=abs(side-(${shirt?'0.145 + .16*(q.y-.96)':'0.192'}));
      float panel=smoothstep(.143,.168,side)*(1.-smoothstep(1.14,1.26,q.y));
      diffuseColor.rgb*=1.-.26*panel;
      float piping=(1.-smoothstep(.003,.007,seam))*(1.-smoothstep(1.12,1.24,q.y));
      float cuff=0.;
      ${shirt?`
      float neck=length(vec2(q.x*.93,q.z*1.18));
      float collar=(1.-smoothstep(.071,.085,neck))*smoothstep(1.272,1.31,q.y);
      float stitching=abs(q.y-1.143-.31*(side-.291));
      cuff=smoothstep(.203,.229,side)*(1.-smoothstep(.003,.007,stitching));
      diffuseColor.rgb*=1.-.47*collar;
      diffuseColor.rgb*=1.-.15*(1.-smoothstep(.002,.006,abs(side-.169-.45*(1.26-q.y))))*smoothstep(1.14,1.25,q.y);
      ` : ''}
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.88,.92,.93),.8*max(piping,cuff));
    `);
  };
  return material;
}
function footShadow(g){
  const m=new THREE.Mesh(new THREE.PlaneGeometry(.34,.52),new THREE.MeshBasicMaterial({map:contactMap,transparent:true,depthWrite:false}));
  m.rotation.x=-Math.PI/2;m.renderOrder=3;g.add(m);return m;
}
// Sculpt each bind mesh once. Bone weights and the wrist/ankle pivots stay intact.
const bodyShapes=new WeakMap();
function athleticShape(source,part,ch){
  const [span,waist,mass]=physique[ch.id]||[1,1,1];
  const compact=ch.sex==='f'||ch.h<1.55;
  let variants=bodyShapes.get(source);
  if(!variants){variants=new Map();bodyShapes.set(source,variants);}
  if(variants.has(ch.id))return variants.get(ch.id);
  const geo=source.clone(),pos=geo.attributes.position;
  const bell=(x,c,w)=>Math.exp(-(((x-c)/w)**2));
  const power=compact?.65:1;
  for(let i=0;i<pos.count;i++){
    let x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
    const side=Math.sign(x),r=Math.abs(x);
    if(part==='Shirt'){
      // Shoulder cap, upper back and rib cage taper down into the waistband.
      const upper=bell(y,1.19,.145),chest=bell(y,1.17,.099);
      const sleeve=THREE.MathUtils.smoothstep(r,.175,.255);
      x+=side*power*(.019*upper*Math.min(1,r/.145)*(1-sleeve)+.007*sleeve);
      z*=1+power*(.07+.2*upper+.09*chest*(z<0?1:.4));
      z-=.008*chest*bell(r,.083,.066);
      const trunk=1-THREE.MathUtils.smoothstep(r,.16,.247);
      const hem=bell(y,.88,.058),rib=bell(y,1.05,.15);
      x*=1+trunk*((waist-.92)*rib+.069*hem)+(span-1)*upper;
      z*=1+.108*rib+.06*hem;
      // Sloping trapezius, clavicle hollow, deltoid and cloth drape.
      if(r>.21){
        const armAxis=.24+.365*(1.29-y);
        const cuff=bell(y,1.146,.071)*THREE.MathUtils.smoothstep(r,.21,.25);
        x+=side*(r-armAxis)*.105*cuff;z*=1+.13*cuff;
      }
      y+=bell(y,1.35,.085)*(.021*bell(r,.064,.066)-.022*bell(r,.222,.073));
      z+=.009*bell(y,1.278,.04)*bell(r,.104,.076)*(z<0?1:0);
      z+=.004*trunk*bell(y,.947,.097)*Math.sin(93*y+32*x+Math.sin(40*x));
    }else if(part==='Skin'&&y>1.32){
      x*=.83+.21*bell(y,1.35,.048)+.065*bell(y,1.51,.048);
      z*=.91;z-=.012*THREE.MathUtils.smoothstep(y,1.345,1.51);
      z-=.004*bell(r,.033,.014)*bell(y,1.43,.08);
    }else if(part==='Skin' && r>.22){
      // Distance along the inclined arm in the rest pose, measured from the elbow.
      const t=(r-.363)*.342-(y-.952)*.94;
      const normal=(r-.363)*.94+(y-.952)*.342;
      const biceps=bell(t,-.143,.091),forearm=bell(t,.105,.092);
      const gain=-.115*bell(t,-.202,.053)+(mass-1)*(.65+.35*biceps)+power*(.24*biceps+.18*forearm)
        -.125*bell(t,.005,.047)-.085*bell(t,.283,.062);
      x+=side*normal*gain*.94;y+=normal*gain*.342;
      z=z*(1+gain)-.008*biceps+.009*bell(t,0,.035)-.005*forearm;
    }else if((part==='Skin'&&y<.64)||part==='Socks'){
      const axis=.11+(.42-y)*.029;
      const quad=bell(y,.559,.093),calf=bell(y,.286,.079);
      const gain=(mass-1)*(.42+.42*quad)+power*(.206*quad+.166*calf)
        -.117*bell(y,.413,.044)-.124*bell(y,.15,.044);
      x+=side*(r-axis)*gain;
      z=z*(1+gain)+power*(.015*calf-.009*quad-.012*bell(y,.42,.032));
    }else if(part==='Shorts'){
      z*=1+.092*bell(y,.73,.08);
      z+=.006*Math.sin(61*r+y*17)*bell(y,.66,.071);
      x*=1+.04*bell(y,.802,.064);
      x*=1+.035*bell(y,.615,.055);
    }
    pos.setXYZ(i,x,y,z);
  }
  if(part==='Skin'){
    const tint=new Float32Array(pos.count*3);
    for(let i=0;i<pos.count;i++){
      const x=Math.abs(pos.getX(i)),y=pos.getY(i),z=pos.getZ(i);
      const leg=y<.62,neck=y>1.32;
      const crease=leg?bell(y,.42,.05):neck?0:bell(y,.95,.045);
      const shade=neck?.12+.22*bell(y,1.49,.08)+.09*bell(x,.027,.011):
        leg?.22*bell(y,.61,.062)+.05*bell(y,.27,.025):.24*bell(y,1.14,.066);
      const warmth=.055*crease+.023*bell(z,0,.06);
      tint.set([1-shade,.975-shade-warmth,.96-shade-warmth],i*3);
    }
    geo.setAttribute('color',new THREE.BufferAttribute(tint,3));
  }
  geo.computeVertexNormals();geo.computeBoundingSphere();
  variants.set(ch.id,geo);return geo;
}
function setBody(R){
  if (R.body || !BODY_GLB || !R.g) return;
  const p = R.p, ch = p.char || {}, sc = THREE.SkeletonUtils.clone(BODY_GLB); let sm = null;
  sc.traverse(o => { if (o.isSkinnedMesh) sm = o; if (o.isMesh) { o.castShadow = true; o.receiveShadow=true; o.frustumCulled = false;
    if(o.isSkinnedMesh && !Array.isArray(o.material))o.geometry=athleticShape(o.geometry,o.material.name,ch);
    const fix = mt => { const c = { Skin: ch.skin || '#f0c8a6', Shirt: ch.shirt || p.color || '#f4f4f4', Shorts: R.g.userData.shortsC || '#1d2b5a', Socks: '#f4f4f4' }[mt.name]; if (c) { mt = mt.clone(); mt.color.set(c);
        if(mt.name==='Shirt'||mt.name==='Shorts')sportsFabric(mt,R);
        if(mt.name==='Skin'){mt.vertexColors=!!o.geometry.attributes.color;mt.roughness=.74;} } return mt; };
    o.material = Array.isArray(o.material) ? o.material.map(fix) : fix(o.material); } });
  if (!sm) return;
  R.g.add(sc); sc.updateMatrixWorld(true); const root = new THREE.Group(); R.g.add(root);
  const bones = {}; for (const b of sm.skeleton.bones) { root.attach(b); bones[b.name] = { b, q0: b.quaternion.clone(), s0: b.scale.clone() }; }
  for (const [n, [a, c, rk]] of Object.entries(BODY_REST.B)) if (bones[n]) { const d0 = BODY_REST.v(c).sub(BODY_REST.v(a)); bones[n].inv0 = frameM(new THREE.Matrix4(), d0, BODY_REST.ref[rk]).invert(); bones[n].len0 = d0.length(); }
  R.body = { sc, sm, bones };
  const hide = [R.torso, R.belly, R.chest, R.neck, ...R.ua, ...R.fa, ...R.sleeves, ...R.shoulders, ...R.traps, ...R.elbows, ...R.th, ...R.sh, ...R.knees, ...R.hands];
  if (ch.sex !== 'f') hide.push(R.hips); for (const m of hide) if (m) m.visible = false; }
function driveBody(R, J, ref, hsc){
  for (const [n, [a, c, rk]] of Object.entries(BODY_REST.B)) { const B = R.body.bones[n]; if (!B || !J[a] || !J[c]) continue;
    frameM(_m1, new V3().subVectors(J[c], J[a]), ref[rk]).multiply(B.inv0); _q.setFromRotationMatrix(_m1);
    B.b.quaternion.copy(_q).multiply(B.q0); B.b.position.copy(J[a]); B.b.scale.copy(B.s0).multiplyScalar(hsc); if (B.len0) B.b.scale.y *= J[c].distanceTo(J[a]) / (B.len0 * hsc); } } // 骨の長さを関節の間の長さに合わせる（足首と靴がはなれないように）
// Local X runs along the grip. Each ring follows the bend of a finger.
function handSurface(open){
  const points=[],colors=[],tri=[],N=12;
  function rings(rows){
    const start=points.length/3;
    rows.forEach(([x,y,z,w,d,tone=1],i)=>{
      const prev=rows[Math.max(0,i-1)],next=rows[Math.min(rows.length-1,i+1)];
      const a=Math.atan2(next[2]-prev[2],next[1]-prev[1]);
      for(let k=0;k<N;k++){
        const u=k*Math.PI*2/N,v=Math.sin(u)*d;
        points.push(x+w*Math.cos(u),y-v*Math.sin(a),z+v*Math.cos(a));
        colors.push(tone,tone*.985,tone*.965);
        if(i){
          const q=start+(i-1)*N+k,r=start+(i-1)*N+(k+1)%N;
          tri.push(q,q+N,r,r,q+N,r+N);
        }
      }
    });
    const end=start+(rows.length-1)*N;
    for(let j=1;j<N-1;j++)tri.push(start,start+j,start+j+1,end,end+j+1,end+j);
  }
  rings([[0,-.018,0,.025,.021],[0,.003,0,.031,.024],[0,.033,.004,.039,.023],
    [0,.056,.009,.041,.018],[0,.069,.009,.039,.015],[0,.077,.008,.033,.009]]);
  for(let f=0;f<4;f++){
    const x=(f-1.5)*.0195,L=[.74,.94,1,.91][f],w=.0103*Math.sqrt(L);
    const y=.063+.009*L+(f===3?.006:0);
    const path=open?[[0,0,1],[.012,0,1.03],[.027,-.001,.91],[.033,-.002,.99],
      [.049,-.006,.86],[.054,-.008,.89],[.066,-.013,.75],[.071,-.016,.46],[.073,-.017,.1]]:
      [[0,0,1],[.012,-.003,1.04],[.017,-.017,.94],[.017,-.029,1],
      [.009,-.04,.9],[-.004,-.046,.87],[-.017,-.042,.73],[-.022,-.038,.48],[-.024,-.036,.1]];
    rings(path.map(([dy,dz,r],j)=>[x+(open?x*.48*j/8:f===3?.007*Math.sin(j*Math.PI/10):0),y+dy*L,.009+dz*L,w*r,w*r,j===3||j===5?.89:1]));
  }
  rings(open?[[.015,.012,0,.014,.016],[.03,.034,-.006,.018,.016],[.046,.05,-.015,.014,.014],
    [.057,.067,-.02,.012,.012],[.063,.08,-.021,.009,.009],[.064,.083,-.022,.006,.006],[.065,.085,-.022,.002,.002]]:
    [[.015,.012,0,.014,.016],[.027,.029,-.01,.018,.017],[.037,.04,-.026,.014,.014],
    [.031,.05,-.039,.013,.013],[.01,.06,-.042,.012,.011],[.002,.065,-.041,.008,.008],[-.002,.067,-.04,.002,.002]]);
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geo.setIndex(tri);geo.computeVertexNormals();return geo;
}
const gripHand=handSurface(false),spreadHand=handSurface(true);
gripHand.morphAttributes.position=[spreadHand.attributes.position];
gripHand.morphAttributes.normal=[spreadHand.attributes.normal];
let HEAD_MODEL = false; // Blenderで作った頭（あご・頬骨・鼻・耳が一体）
try { if (THREE.GLTFLoader && window.HEAD_GLB_B64) new THREE.GLTFLoader().parse(Uint8Array.from(atob(window.HEAD_GLB_B64), ch => ch.charCodeAt(0)).buffer, '', gl => { let geo = null; gl.scene.traverse(o => { if (o.isMesh && !geo) geo = o.geometry; }); if (!geo) return;
  HEAD_GEO = geo; HEAD_MODEL = true; for (const R of rigs) if (R.head) { R.head.geometry = geo; const ready=R.head.userData.onHeadReady; if(ready){ready(geo);delete R.head.userData.onHeadReady;} const ex = R.head.getObjectByName('exParts'); if (ex) ex.visible = false; } }); } catch (e) {}
try { if (THREE.GLTFLoader && THREE.SkeletonUtils && window.BODY_GLB_B64) new THREE.GLTFLoader().parse(Uint8Array.from(atob(window.BODY_GLB_B64), ch => ch.charCodeAt(0)).buffer, '', gl => { BODY_GLB = gl.scene; for (const R of rigs) if (R.p && R.g) setBody(R); }); } catch (e) {}
function setShoeModel(sg, p){ // Blenderで作った靴に差し替える（ラインの色はチームで変える）
  while (sg.children.length) sg.remove(sg.children[0]);
  const m = SHOE_GLB.clone(true); // つま先は +z（今までの靴と同じ向き）
  m.traverse(o => { if (!o.isMesh) return; o.castShadow = true;
    const fix = mt => { if (mt.name === 'Accent') { mt = mt.clone(); mt.color.set(p.team === 0 ? '#2f6fd6' : '#d23a2a'); } return mt; };
    o.material = Array.isArray(o.material) ? o.material.map(fix) : fix(o.material); });
  sg.add(m); }
try { if (THREE.GLTFLoader && window.SHOE_GLB_B64) new THREE.GLTFLoader().parse(Uint8Array.from(atob(window.SHOE_GLB_B64), ch => ch.charCodeAt(0)).buffer, '', gl => { SHOE_GLB = gl.scene; for (const R of rigs) if (R.shoes && R.p) for (const sh of R.shoes) setShoeModel(sh, R.p); }); } catch (e) {}
function setRacketModel(rk, p){
  while (rk.children.length) rk.remove(rk.children[0]);
  const m = RACKET_GLB.clone(true);
  m.traverse(o => { if (!o.isMesh) return; o.castShadow = true;
    const fix = mt => { if (mt.name === 'Frame') { mt = mt.clone(); mt.color.set(p.team === 0 ? '#d23a2a' : '#222'); } if (mt.name === 'Strings') { mt = mt.clone(); mt.transparent = true; mt.opacity = 0.75; } return mt; };
    o.material = Array.isArray(o.material) ? o.material.map(fix) : fix(o.material); });
  rk.add(m); }
try { if (THREE.GLTFLoader && window.RACKET_GLB_B64) new THREE.GLTFLoader().parse(Uint8Array.from(atob(window.RACKET_GLB_B64), ch => ch.charCodeAt(0)).buffer, '', gl => { RACKET_GLB = gl.scene; for (const R of rigs) if (R.racket && R.p) setRacketModel(R.racket, R.p); }); } catch (e) {}
// 審判：選手と同じ作りの3D人形を、審判台にコートの方を向いて座らせる
(function buildUmpire(){
  const ox = DW + 1.3, g = new THREE.Group(); scene.add(g);
  const skin = M(SKIN, { roughness: 0.6 }), coat = M('#2c3e66', { roughness: 0.6 }), pants = M('#4a4f58'), shoe = M('#222', { roughness: 0.5 }), shirt = M('#f4f4f4');
  const P = (x, y, z) => new V3(ox + x, y, z);
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.17, 0.5, 16), coat); torso.scale.z = 0.62; torso.position.copy(P(0.12, 2.27, 0)); torso.rotation.y = Math.PI / 2; torso.rotation.z = 0.08;
  const chest = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), coat); chest.scale.set(1, 0.5, 0.62); chest.position.copy(P(0.11, 2.52, 0)); chest.rotation.y = Math.PI / 2;
  const tie = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.22, 0.08), shirt); tie.position.copy(P(-0.02, 2.45, 0));
  const hips = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.19, 0.2, 14), pants); hips.scale.z = 0.7; hips.position.copy(P(0.14, 2.02, 0)); hips.rotation.y = Math.PI / 2;
  const neck = limbMesh(0.05, skin); setLimb(neck, P(0.1, 2.55, 0), P(0.08, 2.68, 0));
  const head = ball3(0.115, skin); head.scale.y = 0.132; // 少し縦長の顔 head.position.copy(P(0.07, 2.78, 0));
  const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.08, 18), M('#f2f2f2')); hat.position.copy(P(0.07, 2.88, 0));
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.012, 22), M('#f2f2f2')); brim.position.copy(P(0.07, 2.845, 0));
  g.add(torso, chest, tie, hips, neck, head, hat, brim);
  for (const sz of [-1, 1]) {
    const sh = P(0.11, 2.52, sz * 0.22), el = P(0.06, 2.24, sz * 0.27), hd = P(-0.2, 2.2, sz * 0.13);
    const ua = limbMesh(0.05, coat), fa = limbMesh(0.04, coat); setLimb(ua, sh, el); setLimb(fa, el, hd);
    const s1 = ball3(0.07, coat); s1.position.copy(sh); const h1 = ball3(0.045, skin); h1.position.copy(hd);
    const hip = P(0.14, 2.0, sz * 0.1), kn = P(-0.3, 2.0, sz * 0.12), ft = P(-0.33, 1.6, sz * 0.12);
    const th = limbMesh(0.075, pants), sn = limbMesh(0.055, pants); setLimb(th, hip, kn); setLimb(sn, kn, ft);
    const k1 = ball3(0.06, pants); k1.position.copy(kn);
    const sho = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.08, 0.11), shoe); sho.position.copy(P(-0.38, 1.57, sz * 0.12));
    g.add(ua, fa, s1, h1, th, sn, k1, sho);
  }
  // 手元のスコアカード
  const card = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.22, 0.3), M('#ffffff')); card.position.copy(P(-0.24, 2.24, 0)); card.rotation.z = -0.5; g.add(card);
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
})();
function buildRig(p){
  const g = new THREE.Group(); scene.add(g);
  const ch = p.char || {};
  const skin = M(ch.skin || SKIN, { roughness: 0.6 }), shirt = M(p.color, { roughness: 0.55 });
  const shorts = M(p.team === 0 ? '#1d2b5a' : '#f4f4f4'), shoe = M('#fafafa', { roughness: 0.4 });
  const hairM = M(ch.hairC || '#3b2a1e', { roughness: 0.9 });
  // 胴体はお腹で2つに分ける：上（胸）はひねり・反り・前かがみで大きく動き、下（お腹）は腰に近い動き
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.165, 0.32, 16), shirt); torso.scale.z = 0.62; torso.castShadow = true;
  const belly = new THREE.Mesh(new THREE.CylinderGeometry(0.168, 0.155, 0.22, 16), shirt); belly.scale.z = 0.64; belly.castShadow = true;
  const chest = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), shirt); chest.scale.set(1, 0.5, 0.62); chest.castShadow = true;
  const hips = new THREE.Mesh(ch.sex === 'f' ? new THREE.CylinderGeometry(0.16, 0.27, 0.28, 16) : new THREE.CylinderGeometry(0.16, 0.19, 0.24, 14), shorts); // 女子はスカート hips.scale.z = 0.7; hips.castShadow = true;
  const neck = limbMesh(0.05, skin);
  const head = new THREE.Mesh(HEAD_GEO, skin); head.castShadow = true; head.scale.set(.099,.126,.105); // 人らしい形の頭
  const hair = new THREE.Mesh(ch.hair === 'curly' ? new THREE.IcosahedronGeometry(0.135, 1) : new THREE.SphereGeometry(ch.hair === 'crop' ? 0.119 : 0.122, 14, 10, 0, Math.PI * 2, 0, Math.PI * (ch.hair === 'crop' ? 0.45 : ch.hair === 'bob' ? 0.68 : 0.55)), hairM);
  // 髪型ごとの追加パーツ：長髪（後ろに垂らす）、おだんご、ボブ。ヘアバンド
  const hairB = ch.hair === 'bob' || ch.hair === 'long' ? null : new THREE.Mesh(new THREE.SphereGeometry(ch.hair === 'curly' ? 0.132 : 0.126, 18, 14, 0, Math.PI, 0, Math.PI * 0.8), hairM); // 後頭部（頭全体をおおう大きさ）
  if (hairB) { hairB.scale.set(1, 1.2, 1.06); hairB.castShadow = true; }
  let hairX = null;
  if (ch.hair === 'long') hairX = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.075, 0.26, 10), hairM);
  else if (ch.hair === 'bun') hairX = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 10), hairM);
  else if (ch.hair === 'bob') hairX = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.135, 0.12, 16, 1, true), hairM);
  const band = ch.band ? new THREE.Mesh(new THREE.CylinderGeometry(.093,.099,.031,56,3,true), M(ch.band,{side:THREE.DoubleSide,roughness:.96})) : null;
  if(band){
    // Press the band into the hair at the temples, close to the forehead in front.
    const a=band.geometry.attributes.position;
    for(let i=0;i<a.count;i++){
      const x=a.getX(i),z=a.getZ(i),y=a.getY(i);
      const front=THREE.MathUtils.smoothstep(z,-.09,-.034);
      a.setXYZ(i,x*1.026,y+.0014*Math.cos(x*56),z+.009*(1-front)-.003*front);
    }
    band.geometry.computeVertexNormals();
  }
  { // 顔：頭の前（ローカル −z）に目・まゆ・口を付ける（頭は半径で縮めてあるので、その分だけ戻す）
    const fg = new THREE.Group(); fg.name="features"; fg.scale.set(1 / 0.115, 1 / 0.132, 1 / 0.115); head.add(fg);
    const eyeM = M('#1a1010', { roughness: 0.4 }), browM = M(ch.hairC || '#3b2a1e'), mouthM = M('#8a3a2c'), whiteM = M('#ffffff', { roughness: 0.3 });
    for (const sx of [-1, 1]) {
      const wht = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), whiteM); wht.scale.set(1, 1.15, 0.5); wht.position.set(sx * 0.04, 0.012, -0.103); fg.add(wht);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.014, 10, 8), eyeM); eye.scale.z = 0.5; eye.position.set(sx * 0.04, 0.01, -0.113); fg.add(eye);
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.009, 0.01), browM); brow.position.set(sx * 0.041, 0.045, -0.104); brow.rotation.z = -sx * 0.12; fg.add(brow);
    }
    const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.0055, 6, 12, Math.PI), mouthM); mouth.rotation.z = Math.PI; mouth.position.set(0, -0.04, -0.106); fg.add(mouth);
  }
  if(ch.photo && portraitFit[ch.id] && PHOTO_FACE){
    const applyPortrait=map=>{
      if(!map)return;
      const mat=M(0xffffff,{map,vertexColors:true,roughness:.76,emissive:0xffffff,emissiveMap:map,emissiveIntensity:.118});
      // Eyelid shading uses the calibrated eye line in the player's own portrait.
      const lid=head.userData.lid={value:0};
      mat.customProgramCacheKey=()=>'player-eyelids';
      mat.onBeforeCompile=shader=>{
        shader.uniforms.eyelid=lid;
        shader.fragmentShader='uniform float eyelid;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
          #include <map_fragment>
          if(eyelid>0.001){
            vec2 eye=vec2(abs(vUv.x-.5)-.1625,vUv.y-.514);
            float edge=1.-smoothstep(.047,.086,abs(eye.x));
            float line=eye.y+.013-1.9*eye.x*eye.x;
            float cover=edge*(1.-smoothstep(.025,.048,abs(eye.y)));
            vec3 lidColor=texture2D(map,vec2(vUv.x,.466)).rgb;
            lidColor*=.96-.46*(1.-smoothstep(.001,.007,abs(line)));
            diffuseColor.rgb=mix(diffuseColor.rgb,lidColor,cover*eyelid);
          }
        `);
      };
      head.geometry=portraitGeo(HEAD_GEO,ch);
      head.material=mat;
      head.getObjectByName('features').visible=false;
      if(!HEAD_MODEL)head.userData.onHeadReady=geo=>{head.geometry=portraitGeo(geo,ch);};
    };
    if(loadedPortraits.has(ch.photo))applyPortrait(loadedPortraits.get(ch.photo));
    else portraitMap(ch,skin).then(applyPortrait);
  }
  { // 耳と三角の鼻（写真の顔の上にも付ける）
    const ex = new THREE.Group(); ex.name = 'exParts'; ex.visible = !HEAD_MODEL; ex.scale.set(1 / 0.115, 1 / 0.132, 1 / 0.115); head.add(ex);
    for (const sx of [-1, 1]) { const ear = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 10), skin); ear.scale.set(0.014, 0.032, 0.023); ear.position.set(sx * 0.127, -0.022, 0.004); ear.rotation.y = sx * 0.35; ear.castShadow = true; ex.add(ear); }
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.017, 0.032, 3), skin); nose.rotation.x = -Math.PI / 2; nose.scale.set(0.85, 1, 1.5); nose.position.set(0, -0.016, -0.124); ex.add(nose); }
  const ua = [limbMesh(0.045, skin), limbMesh(0.045, skin)], sleeves = [limbMesh(0.058, shirt), limbMesh(0.058, shirt)], fa = [limbMesh(0.046, skin, geoCylT), limbMesh(0.046, skin, geoCylT)];
  const palmMaterial=skin.clone();palmMaterial.vertexColors=true;
  palmMaterial.morphTargets=true;palmMaterial.morphNormals=true;
  const fists=[0,1].map(()=>{
    const m=new THREE.Mesh(gripHand,palmMaterial);m.castShadow=true;return m;
  });
  const hands = [ball3(0.04, skin), ball3(0.04, skin)], elbows = [ball3(0.045, skin), ball3(0.045, skin)], shoulders = [ball3(0.06, shirt), ball3(0.06, shirt)], traps = [limbMesh(0.058, shirt), limbMesh(0.058, shirt)];
  const th = [limbMesh(0.078, skin, geoCylT2), limbMesh(0.078, skin, geoCylT2)], sh = [limbMesh(0.06, skin, geoCylT), limbMesh(0.06, skin, geoCylT)], knees = [ball3(0.06, skin), ball3(0.06, skin)];
  const soleM = M('#d9d9d9', { roughness: 0.8 }), accM = M(p.team === 0 ? '#2f6fd6' : '#d23a2a', { roughness: 0.5 }), laceM = M('#ffffff', { roughness: 0.9 });
  const mkShoe = () => { const sg = new THREE.Group(); // ソール・アッパー・つま先・かかと・ライン・ひも
    const add = (geo, mat, sc, pos) => { const m = new THREE.Mesh(geo, mat); m.scale.set(...sc); m.position.set(...pos); m.castShadow = true; sg.add(m); return m; };
    add(geoSph, soleM, [0.06, 0.018, 0.13], [0, -0.034, 0.03]); // ソール（かかとは足首の真下まで）
    add(geoSph, shoe, [0.054, 0.04, 0.11], [0, -0.01, 0.035]); // アッパー
    add(geoSph, shoe, [0.048, 0.028, 0.055], [0, -0.018, 0.11]); // つま先
    add(geoSph, shoe, [0.047, 0.055, 0.045], [0, 0.0, -0.035]); // かかとを高く包む
    const col = add(geoCyl, shoe, [0.045, 0.035, 0.045], [0, 0.04, -0.018]); // 足首をおおう履き口
    add(geoSph, accM, [0.056, 0.016, 0.075], [0, -0.012, 0.0]); // ライン
    add(geoSph, laceM, [0.02, 0.012, 0.045], [0, 0.026, 0.06]); // ひも
    return sg; };
  const shoes = [mkShoe(), mkShoe()];
  const sockMat=M('#efefec',{roughness:.94});
  const cuffs=shoes.map(()=>{
    const m=new THREE.Mesh(new THREE.CylinderGeometry(.038,.034,1,20),sockMat);
    m.castShadow=true;g.add(m);return m;
  });
  // ラケット
  const racket = new THREE.Group();
  const handle = limbMesh(0.0145, M('#e8e8e8', { roughness: 0.8 })); // グリップ（白いテープ）
  const frame = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.012, 6, 28), M(p.team === 0 ? '#d23a2a' : '#222', { roughness: 0.4 })); frame.scale.y = 1.3; frame.castShadow = true;
  const strings = new THREE.Mesh(new THREE.CircleGeometry(0.12, 24), new THREE.MeshStandardMaterial({ color: '#eeeeee', transparent: true, opacity: 0.35, side: THREE.DoubleSide })); strings.scale.y = 1.3;
  racket.add(frame, strings);
  // スロート：柄の先が二股に広がってフレームにつながる形（真ん中に横のブリッジ）
  { const fm = frame.material, seg = (a, b, rad) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, 1, 8), fm); const d = new V3().subVectors(b, a); m.position.copy(a).addScaledVector(d, 0.5); m.scale.y = d.length(); m.quaternion.setFromUnitVectors(new V3(0, 1, 0), d.normalize()); m.castShadow = true; racket.add(m); };
    const top = new V3(0, -0.29, 0);
    for (const sx of [-1, 1]) seg(top, new V3(sx * 0.075, -0.145, 0), 0.011);
    seg(new V3(-0.05, -0.19, 0), new V3(0.05, -0.19, 0), 0.008); }
  if (hairB) g.add(hairB); if (hairX) { hairX.castShadow = true; g.add(hairX); } if (band) g.add(band);
  g.add(...fists, torso, belly, chest, hips, neck, head, hair, ...ua, ...fa, ...hands, ...elbows, ...shoulders, ...traps, ...sleeves, ...th, ...sh, ...knees, ...shoes, handle, racket);
  // 背の低い選手は、骨組みだけでなく体の太さも同じ割合で細くする（キッズが太く見えないように）
  const kW = Math.min(1, (ch.h || 1.8) / 1.8);
  if (kW < 1) for (const c of g.children) { if (c === racket) continue; if (c.userData.r) c.userData.r *= kW; else c.scale.multiplyScalar(kW); }
  if (RACKET_GLB) setRacketModel(racket, p);
  if (SHOE_GLB) for (const sh of shoes) setShoeModel(sh, p);
  g.userData.shortsC = p.team === 0 ? '#1d2b5a' : '#f4f4f4';
  return { cuffs, contacts:shoes.map(()=>footShadow(g)), kW, p, g, hairB, hairX, band, fists, torso, belly, chest, hips, neck, head, hair, ua, fa, hands, elbows, shoulders, traps, sleeves, th, sh, knees, shoes, handle, racket };
}
