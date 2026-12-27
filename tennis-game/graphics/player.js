// Alpha-tested strands share one draw call with an opaque scalp. The atlas is
// deterministic and never consumes random numbers from the match simulation.
let fiberMap;
function hairFibers(){
  if(fiberMap)return fiberMap;
  const canvas=document.createElement('canvas');
  canvas.width=256;canvas.height=512;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#ffffff';ctx.fillRect(0,0,32,512);
  let seed=24911;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  ctx.lineCap='round';
  for(let i=0;i<245;i++){
    const x=54+177*random(),k=(x-143)/90;
    const end=512*(1-.15*random()-.14*Math.abs(k));
    const c=Math.floor(108+random()*147);
    ctx.strokeStyle='rgb('+c+','+c+','+c+')';
    ctx.lineWidth=1+2.65*random();
    ctx.beginPath();ctx.moveTo(x,-2);
    ctx.bezierCurveTo(x+34*random(),180,x-29*random(),350,x+16*random()-6,end);
    ctx.stroke();
  }
  fiberMap=new THREE.CanvasTexture(canvas);fiberMap.anisotropy=4;
  return fiberMap;
}
const hairShapes=new Map();
function hairShape(style,banded=false,far=false){
  const key=style+(banded?'-band':'')+(far?'-far':'');
  if(hairShapes.has(key))return hairShapes.get(key);
  const pos=[],rgb=[],idx=[],uv=[],tau=Math.PI*2,smooth=THREE.MathUtils.smoothstep;
  const curly=style==='curly'||style==='knot',crop=style==='crop',bob=style==='bob',long=style==='long';
  const volume=crop ? .072:curly ? .186:style==='bun' ? .089:style==='swept'?.082:.114;
  const seed=i=>Math.sin(341.2*Math.sin(i*456.13+.31));
  function scalp(a,t,lift){
    const front=Math.cos(a),back=Math.max(0,-front);
    const cut=1.591-(banded ? .502:crop ? .483:.555)*front+.357*back-.16*Math.exp(-(((front-.015)/.22)**2))+
      (style==='swept'?.18*Math.exp(-(((front-.35)/.23)**2))-.18*back:0)+
      .025*Math.sin(7*a)+.018*Math.sin(13*a)+.03*Math.cos(6*a);
    const u=cut*t,top=Math.sin(u);
    const r=1+volume*(1-.62*t)+lift;
    const x=.889*Math.sin(a)*top*(r+.022);
    const hairline=crop||style==='bun' ? .097:.058;
    const z=.066-front*top*(r+hairline)-.211*back*t**4;
    return [x*(1-.052*back*t**3),Math.cos(u)*r+.017,z];
  }
  function strip(n,sample,solid=false){
    const base=pos.length/3;
    for(let i=0;i<=n;i++){
      for(let j=-1;j<=1;j++){
        const [p,c]=sample(i/n,j);
        // Keep locks that fall behind the ear out of the recessed ear bowl.
        if(p[1]<.2&&p[1]>-.43&&Math.abs(p[2])<.254&&!bob&&!long){
          const ear=smooth(p[1],-.43,-.19)*(1-smooth(p[1],.05,.2))*(1-smooth(Math.abs(p[2]),.056,.254));
          p[0]*=1-.146*ear;
        }
        if(banded){
          const h=p[1]+.084*p[2],r=Math.hypot(p[0]/.86,(p[2]-.064)/1.035);
          const tuck=smooth(h,.147,.335)*(1-smooth(h,.544,.686));
          const limit=.954-.34*(h-.34);
          if(r>limit){const scale=1-tuck*(1-limit/r);p[0]*=scale;p[2]=.064+(p[2]-.064)*scale;}
        }
        pos.push(...p);rgb.push(c,c,c);
        uv.push(solid ? .04:.565+.424*j,1-i/n);
      }
      if(i<n)for(let k=0;k<2;k++){
        const a=base+3*i+k;
        idx.push(a,a+3,a+1,a+1,a+3,a+4);
      }
    }
  }
  const swept=style==='swept';
  const panels=far?16:36;
  for(let i=0;i<panels;i++)strip(far?9:18,(t,j)=>[scalp((i+(j+1)/2)*tau/panels,t,.001),.48],true);
  // Overlapping, swept locks. Tips break up the silhouette above and behind the ears.
  for(let i=0;i<(far?46:178);i++){
    const a=i*2.399963,noise=seed(i),phase=seed(i+321),shade=1.04+.23*seed(i+23);
    const start=i<96 ? .002:.18+.18*phase;
    const end=1.116+(crop ? .027:.062)*noise-(banded ? .127:.054)*Math.max(0,Math.cos(a));
    strip(far?7:15,(t,j)=>{
      const u=start+(end-start)*t;
      const sweep=(crop ? .128:.54)*(1-u)+(.058+.052*phase)*Math.sin(6*u+phase)
        +.086*Math.sin(7*a)*Math.sin(Math.PI*u)+(curly ? .115*Math.sin(16*u+a):0);
      const w=((far ? .145:.089)+.024*noise)*(1-.87*t**4);
      const lift=(swept?.026*Math.sin(a*8+13*u)*Math.sin(Math.PI*u):0)+(.016+.028*phase+.032*(1-j*j)+.018*Math.sin(7*a))*
        Math.sin(u*2.64)+(curly ? .043*Math.sin(14*u+2*a):0);
      return [scalp(a+sweep+j*w,u,lift*(crop ? .51:1)),shade*(j ? .76:1.2)*(.8+.24*Math.sin(u*3.4))];
    });
    if((bob||long)&&Math.cos(a)<.285){
      strip(far?6:12,(t,j)=>{
        const angle=a+(far ? .192:.096)*j*(1-.7*t**5)+.08*Math.sin(t*5+noise);
        const r=1.092+.064*Math.sin(t*5+noise)+(j?0:.032);
        return [[.93*r*Math.sin(angle)*(long?1-.38*t:1),.34-t*((long?2.32:1.58)+.159*noise),
          .09-r*Math.cos(angle)+t*(long ? .38:.05)],shade*(j ? .69:1.15)];
      });
    }
  }
  const bellWave=(t,x)=>Math.sin(Math.PI*t)*(1.04+.45*Math.cos(x*9.2+8*t));
  // A separate front wave crosses the crown instead of converging to a pole.
  if(!crop&&style!=='bun')for(let i=0;i<90;i+=far?4:1){
    const x=i/45-1,s=seed(i+91),q=seed(i+45),k=curly ? .12:.058;
    strip(far?7:17,(t,j)=>{
      const a=(banded ? .81:1.035)-t*(1.69+.32*q)+.092*s;
      const angle=x*1.13+j*.074-(swept?.45:.24)*Math.sin(3*t)+k*.76*Math.sin(9*t+s);
      const r=1.021+(swept?.041*bellWave(t,x):0)+(.094+.043*s+(j?0:.021)+k*.55*Math.sin(t*9+x*4))*Math.sin(t*Math.PI);
      return [[.836*Math.sin(angle)*r,.043+r*Math.cos(a)*Math.cos(angle),
        .061-1.016*r*Math.sin(a)*Math.cos(angle)],(.99+.21*q)*(j ? .84:1.2)];
    });
  }
  for(const side of [-1,1])for(let k=-8;k<=8;k+=far?4:1){
    strip(far?4:8,(t,j)=>{
      const v=k/8,tip=(crop ? .106:long||bob ? .28:.188)+.036*seed(k)-.05*v*v;
      const y=.355-(.355+tip)*t,z=-.299+.082*t+(.116-.058*t)*(v+j*.44);
      const x=.821+.25*(z+.21)-.265*y*y+.057*(1-t)+.016*(1-j*j);
      return [[side*x,y,z],(.81+.18*seed(k))*(j ? .75:1.15)];
    });
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geo.setIndex(idx);geo.computeVertexNormals();hairShapes.set(key,geo);return geo;
}
function sweatBand(color){
  const g=new THREE.CylinderGeometry(1,1,1,84,12,true);
  const p=g.attributes.position,uv=g.attributes.uv,tint=[];
  for(let i=0;i<p.count;i++){
    const a=uv.getX(i)*2*Math.PI,t=uv.getY(i),y=t-.5;
    const pleat=.00065*Math.sin(12*t+2*Math.sin(4*a))+.00037*Math.sin(24*t+5*a);
    const rim=Math.exp(-(((Math.abs(y)-.44)/.042)**2));
    const ease=pleat+.0012*rim-.0078*y;
    p.setXYZ(i,(.087+ease)*Math.sin(a),.033*y+.0019*Math.sin(3*a)+.0009*Math.cos(6*a+3*t),
      .004+(.093+ease)*Math.cos(a));
    const tone=.92-.15*rim+.035*Math.sin(14*t+3*a);
    tint.push(tone,tone,tone);
  }
  g.setAttribute('color',new THREE.Float32BufferAttribute(tint,3));g.computeVertexNormals();
  const mat=M(color,{side:THREE.DoubleSide,roughness:.92,vertexColors:true});
  mat.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec2 bandUV;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nbandUV=uv;');
    shader.fragmentShader='varying vec2 bandUV;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 v=(bandUV-.5)*vec2(17.,1.);
      float mark=abs(abs(v.x-.4*v.y)-.115);
      float stitch=(1.-smoothstep(.044,.064,mark))*(1.-smoothstep(.17,.2,abs(v.y)));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.068,.093,.16),stitch);
      diffuseColor.rgb*=.967+.033*sin(98.*v.y)*sin(142.*v.x);
    `);
  };
  return new THREE.Mesh(g,mat);
}
function applyHair(R){
  if(R.blendHair||!R.head)return;
  const ch=R.p.char||{},style=ch.id==='mederer'&&!R.p.classic?'swept':ch.hair||'short';
  R.hairStyle=style;
  const mat=M(ch.hairC||'#473126',{vertexColors:true,side:THREE.DoubleSide,roughness:.77,map:hairFibers(),alphaTest:.38});
  mat.color.multiplyScalar(style==='swept'?.72:.79);
  const cap=new THREE.Mesh(hairShape(style,!!ch.band),mat);
  cap.castShadow=true;R.head.add(cap);R.scalp=cap;
  if(style==='bun'){
    const knot=new THREE.Mesh(hairShape('knot'),mat);
    knot.position.set(0,.69,.86);knot.scale.setScalar(.57);knot.rotation.x=1.17;R.head.add(knot);R.knot=knot;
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
// Cross sections in head space. More samples on the face than the back of the skull.
// Each row gives height, half width, facial plane and occiput.
const skullSections=[
  [-.932,.002,-.592,-.591],[-.901,.213,-.745,-.3],[-.854,.367,-.789,-.04],
  [-.77,.51,-.81,.27],[-.64,.632,-.805,.56],[-.51,.69,-.844,.77],
  [-.36,.718,-.89,.92],[-.18,.782,-.918,1.02],[.02,.809,-.934,1.068],
  [.22,.817,-.942,1.058],[.42,.794,-.91,.99],[.6,.73,-.823,.89],
  [.76,.62,-.69,.727],[.9,.414,-.463,.51],[.98,.215,-.243,.282],[1.008,.001,-.01,.01]
];
function sampleSection(rows,t){
  let i=0;
  while(i<rows.length-2&&t>rows[i+1][0])i++;
  const a=rows[Math.max(0,i-1)],b=rows[i],c=rows[i+1],d=rows[Math.min(i+2,rows.length-1)];
  const dt=c[0]-b[0],u=(t-b[0])/dt;
  return b.slice(1).map((v,k)=>{
    const l=(c[k+1]-a[k+1])/(c[0]-a[0]),r=(d[k+1]-v)/(d[0]-b[0]);
    return v+(c[k+1]-v)*u*u*(3-2*u)+dt*u*(1-u)*(l*(1-u)-r*u);
  });
}
function portraitGeo(source,ch,far=false){
  if(!faceMeshes.has(source))faceMeshes.set(source,new Map());
  const cache=faceMeshes.get(source),key=ch.id+(far?'-far':'');
  if(cache.has(key))return cache.get(key);
  const [,,,jaw,width]=physique[ch.id]||[1,1,1,1,1];
  const soft=ch.sex==='f'||ch.h<1.55;
  const medero=ch.id==='mederer';
  const bell=(d,w)=>Math.exp(-((d/w)**2)),smooth=THREE.MathUtils.smoothstep;
  const pos=[],uv=[],tint=[],idx=[],geo=new THREE.BufferGeometry();
  // Wind each closed ring without a normal seam.
  function ring(n,connect,flip,vertex){
    const start=pos.length/3;
    for(let k=0;k<n;k++){
      vertex(2*Math.PI*k/n);
      if(!connect)continue;
      const a=start+k,b=start+(k+1)%n;
      if(flip)idx.push(a-n,b-n,a,b-n,b,a);
      else idx.push(a-n,a,b,b,b-n,a-n);
    }
  }
  for(let i=0;i<=84;i+=far?3:1){
    const y=i<6?-.932+i*.032:i<68?-.74+(i-6)*.018:.376+(i-68)*.0395;
    const [w,f,b]=sampleSection(skullSections,y);
    ring(far?32:100,i,false,u=>{
      const a=u-.45*Math.sin(u),cs=Math.cos(a);
      const x=w*Math.sin(a),r=Math.abs(x),front=smooth(cs,.08,.76);
      const arch=bell(r-.324,.186),eye=arch*bell(y-.026,.092);
      const bridge=bell(x,.114)*bell(y+.077,.212);
      const tip=bell(x,.123)*bell(y+.226,.084);
      const wing=bell(r-.12,.067)*bell(y+.257,.064);
      const nostril=bell(r-.093,.046)*bell(y+.288,.021);
      const cheek=bell(r-.448,.202)*bell(y+.165,.156);
      const jowl=bell(r-.434,.183)*bell(y+.423,.18);
      const brow=bell(r-.322,.25)*bell(y-.145+.15*(r-.317),.073);
      const lid=bell(y-.023,.054)*bell(r-.32,.117);
      const lips=bell(x,.237),line=y+.508-(medero?.007:.029)*(r/.24)**2;
      const top=lips*bell(line-.033,.029),bottom=lips*bell(line+.038,.04);
      const chin=bell(x,.28)*bell(y+.751,.144);
      const relief=(soft ? .83:1)*(.088*bridge+.116*tip+.071*wing-.019*nostril)
        +.053*cheek-.02*jowl+.039*brow-.034*eye+.027*lid
        +.014*bell(r-.043,.025)*bell(y+.385,.076)+.046*top+.045*bottom
        +.03*lips*bell(line,.132)+.037*chin-.013*bell(y+.603,.038)*lips;
      const orbit=medero?.019*brow-.022*eye+.014*cheek+.014*chin+.018*bridge-.014*lips*bell(line,.018):0;
      const z=cs>0?f*cs**.87-(relief+orbit)*front:b*(-cs);
      const mandible=smooth(-y,.31,.78);
      pos.push(x*(width+(jaw-1)*mandible),y,z);
      // The original portrait supplies albedo only on the front of the face.
      uv.push(.5-.5*x*(1+.42*smooth(.68-cs,0,.5)),cs<.04?0:.5+.5*(y-.071*mandible**3));
      const shade=front*(.03*eye+.38*nostril+.14*bell(y+.305,.031)*bell(x,.158)
        +.093*lips*bell(line+.097,.027)+.048*jowl)+.16*smooth(-y,.786,.965)
        +.12*bell(y-.385,.092)*(ch.band?1:.14)+.077*bell(cs,.26)+.047*bell(y+.682,.14)*bell(r-.46,.17);
      const flush=.069*cheek+.063*tip+.028*eye;
      const stubble=medero?(.054+.055*bell(y+.42,.087))*smooth(-y,.3,.62)*(1-top-bottom):0;
      tint.push(1-shade-stubble,1-shade-flush-.78*stubble,1-shade-1.05*flush-.55*stubble);
    });
  }
  // Two recessed ear bowls with a rolled helix, split inner ridge and tapered lobe.
  for(const side of [-1,1]){
    const rows=[[.001,.844,.44],[.23,.865,.55],[.38,.901,.75],[.5,.923,.92],
      [.61,.898,.69],[.72,.908,.76],[.81,.95,.98],[.9,.946,.97],[.97,.919,.87],
      [1,.873,.82],[.919,.828,.78],[.531,.767,.8],[.001,.69,.69]];
    rows.forEach(([s,rad,tone],j)=>ring(far?12:36,j,side<0,a=>{
      const up=Math.cos(a)*s,out=Math.sin(a)*s;
      const lobe=bell(up+.7,.28),tragus=bell(out+.32,.18)*bell(up+.17,.25);
      const z=-.018+.145*out*(1+.21*up)+.056*up;
      const y=-.138+.235*up;
      const x=rad+.316*z-.087*lobe-.014+.055*tragus-.046*bell(up-.3,.27)*bell(out,.17);
      pos.push(side*(x+.76*(width-1)),y,z);
      uv.push(.02,.02);
      const v=tone+.22*lobe*(1-tone)+.1*tragus;
      tint.push(v*1.01,v*.85,v*.78);
    }));
  }
  geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(tint,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geo.setIndex(idx);geo.computeVertexNormals();
  cache.set(key,geo);return geo;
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
        const c=document.createElement('canvas'),n=384;
        c.width=c.height=n;
        const ctx=c.getContext('2d',{willReadFrequently:true});
        const [cx,eyes,gap,lips,offset]=portraitFit[ch.id];
        const sx=gap/.65,sy=(lips-eyes)/.535;
        // Correct the foreshortened cheek in the three-quarter portraits.
        const turn=offset/gap;
        const edge=ch.id==='naoko' ? .59:ch.id==='nadare' ? .628:.68;
        ctx.drawImage(im,n/2-cx*n/(2*sx),.486*n-eyes*n/(2*sy),480*n/(2*sx),480*n/(2*sy));
        const src=ctx.getImageData(0,0,n,n).data,out=ctx.createImageData(n,n);
        const base=skin.color.toArray(),smooth=THREE.MathUtils.smoothstep;
        let lo=255,hi=0;
        for(let j=0;j<n;j++)for(let i=0;i<n;i++){
          const x=2*i/n-1,y=1-2*j/n;
          const shift=offset*n/(2*sx)*Math.exp(-9*x*x-14*(y+.22)**2)
            -.35*n*turn*smooth(Math.abs(x),.304,.664);
          // Relax the corners of the smile in the menu photographs.
          const neutral=ch.id==='mederer';
          const mouth=neutral?Math.exp(-48*(y+.504)**2):0;
          const lift=neutral?.031*smooth(Math.abs(x),.12,.34)*mouth:
            .016*smooth(Math.abs(x),.09,.26)*Math.exp(-42*(y+.48)**2);
          const lipsY=Math.round(j-n*lift);
          const k=4*(lipsY*n+Math.min(n-1,Math.max(0,Math.round(i+shift+n*.091*x*mouth)))),dst=4*(j*n+i);
          const fade=1-smooth(Math.hypot(x/edge,(y+.115)/.917),.574,1);
          const mask=fade*(1-smooth(y,.31,.55))*(1-smooth(-y,.629,.9));
          if(mask>.8){lo=Math.min(lo,src[k]);hi=Math.max(hi,src[k]);}
          // Recover fine edges in the irises, eyebrows and lip line. Fade out baked
          // lateral shadows, so the live stadium lights can turn with the athlete.
          const details=Math.max(Math.exp(-10*(Math.abs(x)-.3)**2-48*(y-.061)**2),
            Math.exp(-14*x*x-90*(y+.505)**2));
          const grain=(((i*1217^j*3037^i*j*593)&255)/255-.5)*.031;
          for(let a=0;a<3;a++){
            let tone=base[a];
            if(mask>0){
              const pixel=src[k+a]/255;
              const blur=(src[k+a-12]+src[k+a+12]+src[k+a-12*n]+src[k+a+12*n])/1020;
              const crisp=Math.max(-.12,Math.min(.12,(pixel-blur)*(.28+.86*details)));
              const amount=(.575+.41*details)*(1-.84*mouth*smooth(Math.abs(x),.228,.36));
              const albedo=Math.pow(pixel,.95)+crisp;
              const glare=smooth(src[k+1]/255,.75,.97)*Math.exp(-21*x*x-23*(y+.18)**2);
              tone+=mask*amount*(albedo-base[a])*(1-.83*glare);
            }
            out.data[dst+a]=255*(tone+grain);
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

// Hysteresis prevents geometry switching on consecutive frames near the cutoff.
// Reuse the same materials, textures, transforms and animation at both distances.
function playerDetail(rig,cam){
  const ch=rig.p.char;
  if(!rig.scalp||!ch)return;
  const distance=cam.position.distanceToSquared(rig.head.position);
  const far=distance>(rig.head.userData.far?49:81);
  if(far===!!rig.head.userData.far)return;
  rig.head.userData.far=far;
  rig.scalp.geometry=hairShape(rig.hairStyle,!!ch.band,far);
  if(rig.knot)rig.knot.geometry=hairShape('knot',false,far);
  if(rig.head.userData.hasPortrait)rig.head.geometry=portraitGeo(HEAD_GEO,ch,far);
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
  for(const side of ['R','L']){
    J['scap'+side]=[side==='R'?.061:-.061,1.255,.068];
    B['blade'+side]=['scap'+side,'sho'+side,'f'];
  }
  const v = k => new V3(J[k][0], J[k][1], J[k][2]||0), ref = { f: new V3(0, 0, -1), pR: new V3(0.95, 0, 0.3).normalize(), pL: new V3(-0.95, 0, 0.3).normalize() };
  return { B, v, ref }; })();
const _m0 = new THREE.Matrix4(), _m1 = new THREE.Matrix4(), _q = new THREE.Quaternion();
function frameM(m, d, f){ const y = d.clone().normalize(), z = f.clone().addScaledVector(y, -f.dot(y)); if (z.lengthSq() < 1e-8) z.set(0, 0, 1); z.normalize(); const x = new V3().crossVectors(y, z); return m.makeBasis(x, y, z); }
// Shade garments in bind coordinates so the weave follows the skeleton.
function sportsFabric(material,rig){
  const tension=rig.tension??={value:new THREE.Vector2()};
  const shirt=material.name==='Shirt';
  const matchKit=shirt&&rig.p.char?.id==='mederer'&&!rig.p.classic;
  material.roughness=shirt ? .83:.91;
  material.customProgramCacheKey=()=>matchKit?'medero-kit':shirt?'jersey':'shorts';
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
      float detail=1.-smoothstep(.001,.005,length(fwidth(q)));
      float weave=sin(650.*q.x)*sin(690.*q.y)*detail;
      float stress=clamp(abs(pull)*1.8,0.,1.);
      // Bias the diagonal folds toward the loaded hip. Treat them as
      // relief in the fabric so the bright edge changes with the light.
      float tensionFold=sin(68.*q.y+18.*q.x+33.*pull+3.*sin(12.*q.x+8.*q.z));
      float strain=${shirt?'smoothstep(.87,1.,q.y)*(1.-smoothstep(1.05,1.28,q.y))':'smoothstep(.58,.74,q.y)'};
      float drape=folds*(crease+.41*gather)+strain*(.38+stress)*tensionFold;
      diffuseColor.rgb*=.937+(.055+.039*stress)*drape+.024*weave;
      float hem=abs(q.y-${shirt?'0.856':'0.59'});
      diffuseColor.rgb*=1.-.16*(1.-smoothstep(.002,.008,hem));
      ${shirt?`
      float neck=length(vec2(q.x*.92,q.z*1.13));
      float collar=(1.-smoothstep(.076,.088,neck))*smoothstep(1.291,1.324,q.y);
      float stitch=abs(q.y-1.151-.364*(side-.291));
      float cuff=smoothstep(.221,.24,side)*(1.-smoothstep(.002,.006,stitch));
      float underarm=smoothstep(.132,.163,side)*(1.-smoothstep(1.155,1.26,q.y));
      float raglan=smoothstep(.0,.012,side-.088-1.04*(1.35-q.y))*smoothstep(1.124,1.257,q.y);
      float rib=sin(414.*(q.y+.41*side));
      diffuseColor.rgb*=1.-.51*collar-.22*underarm-(.088+.032*rib)*raglan;
      float stripes=smoothstep(.08,.185,side)*(1.-smoothstep(.214,.25,side));
      float edge=abs(q.y-1.287+.588*(side-.138));
      float insert=(1.-smoothstep(.002,.006,edge))*stripes*smoothstep(.056,.095,abs(q.z));
      vec2 logo=q.z<0.?vec2(q.x+.096,q.y-1.21):vec2(q.x,q.y-1.271);
      float mark=abs(abs(logo.x-.46*logo.y)-.009);
      float ink=(1.-smoothstep(.003,.005,mark))*(1.-smoothstep(.012,.015,abs(logo.y)));
      float vents=smoothstep(.005,.045,q.z)*smoothstep(1.104,1.25,q.y)
        *(1.-smoothstep(.075,.142,side))*(1.-smoothstep(1.24,1.265,q.y));
      diffuseColor.rgb*=1.-.12*vents*(1.+detail*sin(q.x*360.)*cos(q.y*438.));
      ${matchKit?`
      float line=q.y-1.247+.048*cos(q.x*12.);
      float yoke=smoothstep(-.02,.065,line);
      float mesh=smoothstep(.12,.173,side)*(1.-smoothstep(1.12,1.27,q.y));
      float stitchLine=abs(q.y-1.153-.36*(side-.293));
      float trim=smoothstep(.215,.25,side)*(1.-smoothstep(.009,.017,stitchLine));
      diffuseColor.rgb*=1.-.127*yoke-.23*mesh-.12*abs(sin(q.y*216.))*mesh;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.056,.069,.116),max(trim,.84*collar));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.945,.96,.995),max(ink,max(.37*insert,.916*cuff)));
      `:`
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.94,.964,.99),max(ink,max(.61*insert,.87*cuff)));`}
      `:`
      float outer=smoothstep(.146,.18,side);
      float tape=(1.-smoothstep(.005,.012,abs(q.z-.018)))*outer;
      float panel=outer*(1.-smoothstep(.016,.056,abs(q.z-.008)));
      diffuseColor.rgb*=1.-.32*panel;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.79,.86,.98),.87*tape);
      `}
    `).replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
      vec3 tangentX=cross(dy,normal),tangentY=cross(normal,dx);
      float area=dot(dx,tangentX);
      vec3 gradient=dFdx(drape)*tangentX+dFdy(drape)*tangentY;
      normal=normalize(normal-.00121*sign(area)*gradient/max(abs(area),.0000001));
    `);
  };
  return material;
}
function footShadow(g){
  const m=new THREE.Mesh(new THREE.PlaneGeometry(.34,.52),new THREE.MeshBasicMaterial({map:contactMap,transparent:true,depthWrite:false}));
  m.rotation.x=-Math.PI/2;m.renderOrder=3;g.add(m);return m;
}
// Cross sections use the Blender skeleton's bind coordinates, in metres. All
// vertices, joint weights and cloth folds are cached per player, never per frame.
const bodyShapes=new WeakMap();
function athleticShape(source,part,ch,bones){
  let variants=bodyShapes.get(source);
  if(!variants){variants=new Map();bodyShapes.set(source,variants);}
  if(variants.has(ch.id))return variants.get(ch.id);
  const [span,waist,mass]=physique[ch.id]||[1,1,1];
  const female=ch.sex==='f',slim=female||ch.h<1.55;
  const build=1+(mass-1)*.65-(slim ? .055:0);
  const smooth=THREE.MathUtils.smoothstep,bell=(d,w)=>Math.exp(-((d/w)**2));
  const joint=Object.fromEntries(bones.map((b,i)=>[b.name,i]));
  const positions=[],colors=[],indices=[],ids=[],weights=[],axes=[];
  // Rings are continuous around the limb, including across the texture seam.
  function tube(rows,n,flip,sample){
    rows.forEach((row,j)=>{
      const first=positions.length/3;
      for(let k=0;k<n;k++){
        const a=k*Math.PI*2/n;
        sample(row,a,Math.sin(a),Math.cos(a));
        if(j){
          const u=first+k,v=first+(k+1)%n;
          if(flip)indices.push(u-n,v-n,u,v-n,v,u);
          else indices.push(u-n,u,v,v,v-n,u-n);
        }
      }
    });
  }
  function put(x,y,z,b0,b1,w,shade,flush=0,axis=null){
    positions.push(x,y,z);
    colors.push(shade,shade-flush,shade-1.18*flush);
    ids.push(joint[b0],joint[b1],0,0);
    weights.push(1-w,w,0,0);
    if(part==='Skin')axes.push(...(axis||[x,y,z]));
  }
  if(part==='Shirt'){
    // Hem, lower ribs, rib cage, shoulder slope, sewn neckline. The collar is
    // an actual return in the material so its inner edge casts a shadow.
    const chest=slim ? .958:1,mid=waist*(female ? .943:1);
    const profile=[[.84,.166,.116],[.853,.169,.118],[.9,.161,.113],[.96,.15,.105],
      [1.02,.152,.107],[1.093,.168,.116],[1.182,.189,.13],[1.238,.22,.121],
      [1.28,.241,.102],[1.31,.231,.086],[1.33,.184,.075],[1.35,.093,.071]];
    const rows=[.84,.846,.852,.858,...Array.from({length:41},(_,i)=>.865+i*.012),
      1.35,1.354,1.36,1.361,1.343];
    tube(rows,48,false,(y,a,s,c)=>{
      const collar=y>=1.35||y===1.343;
      let [w,d]=sampleSection(profile,collar?1.35:y);
      const high=smooth(y,.96,1.25),side=Math.abs(s);
      w*=mid+(span*chest-mid)*high;
      if(collar){
        const tuck=y===1.343?1:smooth(y,1.35,1.361);
        w-=.026*tuck;d-=.014*tuck;
      }
      const hem=bell(y-.86,.048);
      const wrinkle=bell(y-.94,.105)*(.0034*Math.sin(99*y+5*s+1.7*Math.sin(a*4))
        +.0033*Math.sin(132*y-6*s+2*c))+.0024*hem*Math.cos(13*a);
      const armhole=smooth(y,1.105,1.26)*smooth(side,.55,.98);
      const clav=armhole*(1-smooth(y,1.31,1.36));
      const dip=smooth(y,1.27,1.35)*(.018*Math.max(c,0)**2+.004*(1-side));
      const pec=bell(y-1.189,.066)*bell(side-.47,.32)*Math.max(0,c);
      const x=s*(w+wrinkle);
      const z=-c*(d+wrinkle)+.003*high-(female ? .021:.007)*pec;
      const trap=smooth(y,1.25,1.35)*(.022-.018*side);
      const h=y-dip+trap-.014*clav+.006*s*hem+.005*Math.sin(a*3+.7)*hem;
      const top=y>1.17;
      const seam=collar?(y===1.343 ? .32:y===1.35 ? .52:.69):1;
      const shade=seam*(.98-.24*bell(y-1.142,.074)*side**7-.08*bell(y-.847,.005)
        -.094*bell(y-1.289,.028)*bell(side-.4,.25)+.029*Math.sin(12*a+4*y));
      if(clav>0)put(x,h,z,'chest',s>0?'clavR':'clavL',clav,shade);
      else put(x,h,z,top?'spine':'hips',top?'chest':'spine',
        top?smooth(y,1.17,1.245):smooth(y,.886,.994),shade);
    });
  }
  if(part==='Skin'){
    tube([[1.275,.072,.064],[1.314,.068,.059],[1.355,.069,.061],[1.387,.061,.057],
      [1.418,.055,.055],[1.463,.052,.054],[1.496,.055,.056],[1.537,.063,.06]],32,false,([y,w,d],a,s,c)=>{
      const t=smooth(y,1.32,1.53);
      const muscle=bell(Math.abs(s)-(.36+.61*t),.19)*smooth(c,-.52,.16);
      const r=(slim ? .915:1)*build;
      const shade=.91-.23*t-.093*muscle-.13*bell(y-1.33,.03)-.14*bell(y-1.493,.047)*Math.max(c,0);
      put(s*(w*r+.006*muscle),y,-c*(d*r+.004*muscle+.003*bell(y-1.415,.02))-.005*t,
        'chest','neck',smooth(y,1.31,1.381),shade,.025);
    });
  }
  for(const side of [1,-1]){
    const n=side>0?'R':'L';
    const upper='uarm'+n,lower='farm'+n,thigh='thigh'+n,shin='shin'+n;
    // Inclined lateral axis is perpendicular to the rest arm. Negative t
    // runs from the elbow up to the deltoid, positive t down to the wrist.
    function arm(t,u,z,b0,b1,w,tone,flush){
      const x=.363+.342*t,y=.952-.94*t;
      put(side*(x+.94*u),y+.342*u,z,b0,b1,w,tone,flush,[side*x,y,0]);
    }
    if(part==='Shirt'){
      const sleeve=[[-.398,.002],[-.393,.039],[-.383,.057],[-.367,.068],[-.349,.076],
        [-.32,.076],[-.282,.073],[-.245,.072],[-.225,.071],[-.212,.072],[-.203,.072],
        [-.199,.071],[-.2,.063],[-.214,.061]];
      tube(sleeve,32,side>0,([t,r],a,s,c)=>{
        const gather=bell(t+.242,.049)*(.0037*Math.sin(6*a+t*17)+.0027*Math.sin(117*t+3*a));
        const radius=(r+gather)*Math.min(1.045,build);
        // Ease the top of the sleeve into the shoulder slope.
        const h=t+.006*s*smooth(t,-.26,-.22)+(.007+.012*s)*bell(t+.374,.046);
        const shade=1-.15*bell(t+.2,.002)-.11*bell(t+.215,.003)-.14*Math.max(0,-s);
        arm(h,s*radius-.033*bell(t+.374,.056),-c*radius*1.06,'clav'+n,upper,
          smooth(t,-.392,-.268),shade);
      });
    }
    if(part==='Skin'){
      const arms=[[-.296,.057,.059],[-.256,.058,.062],[-.218,.057,.062],[-.186,.054,.059],[-.156,.053,.059],
        [-.126,.051,.056],[-.092,.046,.051],[-.056,.042,.044],[-.031,.041,.041],
        [-.014,.041,.04],[0,.043,.039],[.013,.043,.04],[.033,.043,.041],
        [.056,.045,.044],[.085,.045,.044],[.119,.042,.043],[.155,.039,.04],
        [.194,.035,.036],[.236,.031,.032],[.282,.028,.028],[.313,.028,.027],
        [.338,.029,.026],[.36,.026,.022],[.373,.013,.014]];
      tube(arms,24,side>0,([t,w,d],a,s,c)=>{
        const bicep=bell(t+.13,.063)*Math.max(c,0),bone=bell(t,.031);
        const tendon=bell(t-.27,.071)*bell(s-.5,.18);
        const u=(w*s+.004*bell(t-.089,.076)+.003*tendon)*build;
        const z=(-c*d-.006*bicep+.009*bone-.003*bell(t-.08,.054))*build;
        const shade=.99-.27*bell(t+.213,.036)-.105*bone-.045*Math.max(-s,0)
          -.05*bell(t-.331,.01)+.034*bicep;
        arm(t,u,z,upper,lower,smooth(t,-.054,.055),shade,.024+.066*bone);
      });
      // Patella, teardrop at the inner quad, outer calf, tibial ridge and Achilles.
      const leg=[[.182,.035,.04],[.218,.041,.045],[.259,.049,.054],[.295,.054,.058],
        [.32,.054,.058],[.351,.05,.051],[.38,.045,.045],[.403,.046,.046],
        [.42,.048,.05],[.436,.048,.049],[.454,.05,.051],[.478,.055,.058],
        [.506,.061,.067],[.54,.067,.075],[.58,.071,.078],[.605,.072,.08],[.64,.06,.065]];
      tube(leg,28,side<0,([y,w,d],a,s,c)=>{
        const axis=.11+(.42-y)*.029;
        const knee=bell(y-.42,.033),calf=bell(y-.3-.021*s,.071);
        const quad=bell(y-.546,.091),vastus=bell(y-.477,.045)*bell(s+.62,.28);
        const ridge=bell(s-.11,.26)*bell(y-.342,.072)*Math.max(c,0);
        const x=axis+build*(w*s+.005*s*quad-.006*vastus+.004*calf*s);
        const z=build*(-d*c+.016*calf-.011*knee*Math.max(c,0)-.004*ridge-.006*quad-.006*vastus);
        const ao=.28*smooth(y,.555,.634)+.065*bell(y-.39,.02)+.075*bell(y-.221,.009);
        const shade=.993-ao-.07*knee-.06*Math.max(-s,0)+.043*ridge;
        put(side*x,y,z,shin,thigh,smooth(y,.363,.477),shade,.021+.071*knee,[side*axis,y,0]);
      });
    }
    if(part==='Socks'){
      const socks=[[.059,.034],[.089,.035],[.116,.038],[.137,.036],[.15,.039],[.162,.038],
        [.176,.041],[.193,.042],[.209,.046],[.216,.047],[.222,.047],[.225,.043]];
      tube(socks,32,side<0,([y,w],a,s,c)=>{
        const r=(w+.0009*Math.cos(14*a))*build;
        const tone=.947-.087*bell(y-.144,.008)-.29*bell(y-.212,.004);
        put(side*(.11+(.42-y)*.029+s*r),y,.004-c*r*1.12,shin,shin,0,tone);
      });
      const cuff=[[.236,.033],[.24,.039],[.245,.04],[.258,.039],[.28,.038],
        [.299,.036],[.306,.036],[.31,.034],[.311,.025]];
      tube(cuff,28,side>0,([t,w],a,s,c)=>{
        const r=(w+.0007*Math.sin(11*a+62*t))*build;
        const shade=.945-.14*bell(t-.245,.004)-.09*bell(t-.303,.005);
        arm(t,r*s,-c*r,lower,lower,0,shade);
      });
    }
    if(part==='Shorts'){
      // Half of a shared waistband opens into a separate loop around each thigh.
      // The inner arc is welded to the centre line until the gusset branches.
      const hem=female ? .606 : .573;
      const rows=[.873,.856,.839,.827,.796,.77,.745,.725,.705,.687,.661,.639,
        ...(female?[]:[.614,.592]),hem+.007,hem,hem+.002,hem+.016];
      tube(rows,44,side>0,(y,a,s,c)=>{
        const inside=s<0,seat=bell(y-.756,.077);
        const t=smooth(.8-y,0,.147);
        const release=smooth(.737-y,0,.094);
        const fold=bell(y-.671,.081)*(.0041*Math.sin(8*a+19*y)+.0031*Math.cos(5*a-48*y));
        const trim=y===hem+.002||y===hem+.016;
        const r=(.095+fold-(trim ? .009:0))*(1+.35*(mass-1));
        const extent=(.167+.032*seat-.038*smooth(y,.804,.854))*waist;
        const x=inside?release*(.105+r*s):extent*s*(1-t)+(.106+r*s)*t;
        const h=inside?Math.min(y,.7+.017*c*c):y;
        const height=h-.009*seat*c+.006*s*t;
        const z=-c*((.112+.019*seat-.041*smooth(y,.806,.855))*(1-t)+(r+.003)*t)+.011*seat;
        const tone=(trim ? .58:.965)-.13*bell(y-hem-.008,.004)-.14*seat*Math.max(-s,0);
        put(side*x,height,z,'hips',thigh,inside?release:t,tone);
      });
    }
  }
  if(female&&part==='Shorts'){
    // Pleated overskirt. Near the split stance, spread the side panels with the
    // thighs while the cloth down the centre remains attached to the pelvis.
    tube([.576,.579,.587,.602,.63,.66,.69,.72,.756,.805,.84,.859],96,false,(y,a,s,c)=>{
      const t=smooth(.812-y,0,.224),out=Math.abs(s);
      const pleat=(.006*Math.sin(a*24)+.004*Math.sin(12*a+1.7))*t;
      const x=s*(.177+.072*t+pleat-.025*smooth(y,.78,.859));
      const z=-c*(.122+.07*t+pleat-.029*smooth(y,.78,.859));
      const shade=.93+.061*t*Math.cos(24*a)-.16*bell(y-.586,.004);
      put(x,y+.006*t*Math.cos(6*a)-.019*t*c*c,z,'hips',s>0?'thighR':'thighL',t*(.21+.57*smooth(out,.025,.58)),shade);
    });
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geo.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(ids,4));
  geo.setAttribute('skinWeight',new THREE.Float32BufferAttribute(weights,4));
  if(axes.length)geo.setAttribute('limbAxis',new THREE.Float32BufferAttribute(axes,3));
  geo.setIndex(indices);geo.computeVertexNormals();geo.computeBoundingSphere();
  variants.set(ch.id,geo);return geo;
}
// Linear skinning loses volume as adjacent bones approach a right angle.
// Restore the radius around the blended axis, leaving joint centres untouched.
function skinResponse(mt){
  mt.roughness=.62;
  mt.customProgramCacheKey=()=>'court-skin';
  mt.onBeforeCompile=shader=>{
    shader.vertexShader='attribute vec3 limbAxis;\n'+shader.vertexShader.replace('#include <skinning_vertex>',`
      #include <skinning_vertex>
      #ifdef USE_SKINNING
        vec4 axis=bindMatrix*vec4(limbAxis,1.);
        vec3 center=(bindMatrixInverse*((boneMatX*axis)*skinWeight.x+(boneMatY*axis)*skinWeight.y)).xyz;
        vec3 radial=transformed-center;
        float radius=length(position-limbAxis)*length(boneMatX[0].xyz);
        float correction=clamp(radius/max(.001,length(radial))-1.,0.,.56);
        transformed+=radial*correction;
      #endif
    `);
    shader.fragmentShader=shader.fragmentShader.replace('#include <tonemapping_fragment>',skinHighlight);
  };
}
const skinHighlight=`
  // A little warm fill through the skin, cooler reflected sky at grazing
  // angles. Roll off each channel before the white highlights clip.
  float edgeLight=1.-max(dot(normal,normalize(vViewPosition)),0.);
  gl_FragColor.rgb*=vec3(1.015,.947,.898);
  gl_FragColor.rgb+=diffuseColor.rgb*vec3(.049,.019,.012)
    +vec3(.057,.069,.08)*edgeLight*edgeLight*edgeLight;
  vec3 high=max(gl_FragColor.rgb-.63,0.);
  gl_FragColor.rgb+=high/(1.+high*2.65)-high;
  #include <tonemapping_fragment>
`;
// Load the one-piece prototype alongside the shared rig. On failure, keep the
// standard character and its controls available, including in the motion viewer.
let MEDERER_GLB=null;
let loadingMedero=!!(window.MEDERER_GLB_B64 && THREE.GLTFLoader && THREE.SkeletonUtils);
// Sculpt in bind space once. Keep the very ends of the limbs unchanged
// where the skin meets a sleeve, sweatband, hem or sock.
function mederoAnatomy(geometry){
  const {position:p,color}=geometry.attributes,axis=p.clone();
  const bell=(x,w)=>Math.exp(-((x/w)**2));
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i),side=Math.sign(x);
    const front=-z,outer=Math.abs(x);
    let shape=0,shade=0,flush=0;
    if(y<.61){
      const mid=.11+(.42-y)*.029,lateral=outer-mid;
      axis.setXYZ(i,side*mid,y,0);
      const quad=bell(y-.506,.047),patella=bell(y-.425,.025);
      const calf=bell(y-.311-.24*lateral,.057);
      const tendon=bell(lateral+.014,.015)*bell(y-.342,.08);
      shape=.077*quad+.055*calf+.083*tendon*bell(front-.044,.026)
        +.065*patella*bell(lateral,.027)-.038*bell(y-.387,.021);
      shade=.17*bell(y-.565,.027)+.11*bell(y-.391,.013)
        +.09*bell(y-.427,.047)*bell(front+.039,.024)
        +.084*bell(y-.22,.012)+.072*bell(lateral+.046,.019);
      flush=.057*patella+.022*calf;
    }else if(outer>.2){
      const t=(outer-.363)*.342-(y-.952)*.94;
      const lateral=.94*(outer-.363)+.342*(y-.952);
      axis.setXYZ(i,side*(.363+.342*t),.952-.94*t,0);
      const flexor=bell(t-.091,.066);
      const biceps=bell(t+.126,.05)*bell(front-.049,.042);
      const triceps=bell(t+.113,.061)*bell(front+.041,.042);
      shape=.11*biceps+.12*triceps+flexor*(.049+.102*bell(lateral-.022,.022))
        +.061*bell(t-.18,.047)*bell(lateral+.003,.012);
      shade=.16*bell(t+.184,.021)+.09*bell(t,.024)
        +.079*bell(t-.232,.015)+.078*bell(lateral+.026,.018);
      flush=.08*bell(t,.029)+.028*flexor;
    }else{
      shade=.18*bell(y-1.47,.057)+.12*bell(y-1.37,.017);
    }
    p.setXYZ(i,x+(x-axis.getX(i))*shape,y+(y-axis.getY(i))*shape,z*(1+shape));
    color.setXYZ(i,color.getX(i)*(1-shade),color.getY(i)*(1-shade-flush),
      color.getZ(i)*(1-shade-.9*flush));
  }
  geometry.setAttribute('limbAxis',axis);
  geometry.computeVertexNormals();
}
if(loadingMedero){
  const complete=gltf=>{
    loadingMedero=false;
    MEDERER_GLB=gltf?.scene||null;
    if(!MEDERER_GLB)return;
    MEDERER_GLB.traverse(mesh=>{
      if(!mesh.isSkinnedMesh||mesh.material.name!=='Skin')return;
      mederoAnatomy(mesh.geometry);
    });
  };
  try{
    const bytes=Uint8Array.from(atob(window.MEDERER_GLB_B64),c=>c.charCodeAt(0));
    new THREE.GLTFLoader().parse(bytes.buffer,'',complete,()=>complete(null));
  }catch{complete(null);}
}
function setBody(R){
  if(R.body||!R.g)return;
  const p=R.p,ch=p.char||{},medero=ch.id==='mederer'&&!p.classic;
  if(medero&&loadingMedero)return;
  const prototype=medero&&MEDERER_GLB;
  if(!prototype&&!BODY_GLB)return;
  const sc=THREE.SkeletonUtils.clone(prototype||BODY_GLB);
  let sm=null;
  sc.traverse(o => { if (o.isSkinnedMesh) sm = o; if (o.isMesh) { o.castShadow = true; o.receiveShadow=true; o.frustumCulled = false;
    if(!prototype && o.isSkinnedMesh && !Array.isArray(o.material))o.geometry=athleticShape(o.geometry,o.material.name,ch,o.skeleton.bones);
    const fix = mt => { const c = { Skin: ch.skin || '#f0c8a6', Shirt: ch.shirt || p.color || '#f4f4f4', Shorts: R.g.userData.shortsC || '#1d2b5a', Socks: '#f4f4f4' }[mt.name]; if (c) { mt = mt.clone(); mt.color.set(c);
        if(mt.name==='Shirt'||mt.name==='Shorts')sportsFabric(mt,R);
        mt.vertexColors=true;
        if(mt.name==='Skin')skinResponse(mt);
        if(mt.name==='Socks'&&prototype)knitBands(mt);
      } return mt; };
    o.material = Array.isArray(o.material) ? o.material.map(fix) : fix(o.material); } });
  if (!sm) return;
  R.g.add(sc); sc.updateMatrixWorld(true); const root = new THREE.Group(); R.g.add(root);
  const bones = {}; for (const b of sm.skeleton.bones) { root.attach(b); bones[b.name] = { b, q0: b.quaternion.clone(), s0: b.scale.clone() }; }
  for (const [n, [a, c, rk]] of Object.entries(BODY_REST.B)) if (bones[n]) { const d0 = BODY_REST.v(c).sub(BODY_REST.v(a)); bones[n].inv0 = frameM(new THREE.Matrix4(), d0, BODY_REST.ref[rk]).invert(); bones[n].len0 = d0.length(); }
  R.body = { sc, sm, bones, medero:!!prototype };
  const hide = [R.torso, R.belly, R.chest, R.neck, ...R.ua, ...R.fa, ...R.sleeves, ...R.shoulders, ...R.traps, ...R.elbows, ...R.th, ...R.sh, ...R.knees, ...R.hands];
  hide.push(R.hips); for (const m of hide) if (m) m.visible = false; }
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
    const y=.063+.009*L+(f===3 ? .006:0);
    const path=open?[[0,0,1],[.012,0,1.03],[.027,-.001,.91],[.033,-.002,.99],
      [.049,-.006,.86],[.054,-.008,.89],[.066,-.013,.75],[.071,-.016,.46],[.073,-.017,.1]]:
      [[0,0,1],[.012,-.003,1.04],[.017,-.017,.94],[.017,-.029,1],
      [.009,-.04,.9],[-.004,-.046,.87],[-.017,-.042,.73],[-.022,-.038,.48],[-.024,-.036,.1]];
    rings(path.map(([dy,dz,r],j)=>[x+(open?x*.48*j/8:f===3 ? .007*Math.sin(j*Math.PI/10):0),y+dy*L,.009+dz*L,w*r,w*r,j===3||j===5 ? .89:1]));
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
function knitBands(mat){
  mat.roughness=.94;
  mat.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 knit;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nknit=position;');
    shader.fragmentShader='varying vec3 knit;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      // Keep the trim on the calf, above the reinforced heel section.
      float line=min(abs(knit.y-.182),abs(knit.y-.194));
      float stripe=1.-smoothstep(.002,.004+min(.008,fwidth(knit.y)),line);
      float rib=cos(knit.x*1140.)*cos(knit.z*980.);
      diffuseColor.rgb*=.91+.048*rib*(1.-smoothstep(.001,.004,fwidth(knit.x)));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.078,.106,.175),stripe);
    `);
  };
}
// Bake the shade of the lacing channel, ankle opening, heel counter and
// two-part outsole into the shared shoe vertices. No extra material passes.
function finishShoe(model){
  model.traverse(m=>{
    if(!m.isMesh)return;
    const mat=m.material,sole=mat.name==='Sole';
    if(!sole && mat.name!=='Upper')return;
    const p=m.geometry.attributes.position;
    const tint=new THREE.BufferAttribute(new Float32Array(p.count*3),3);
    const smooth=THREE.MathUtils.smoothstep;
    for(let i=0;i<p.count;i++){
      const x=Math.abs(p.getX(i)),y=p.getY(i),z=p.getZ(i);
      const opening=1-smooth(Math.hypot(x/.05,(z+.038)/.061),.54,.94);
      const laces=(1-smooth(x,.014,.033))*smooth(z,-.015,.028)*(1-smooth(z,.074,.10));
      const heel=(1-smooth(z,-.059,-.026))*smooth(y,-.022,.016);
      const rand=Math.sin(528*x+92*y)*Math.cos(572*z);
      const shade=sole?.135+.71*smooth(y-.048*z,-.047,-.036):
        .807-.29*heel-.34*opening-.19*laces+.047*rand+.088*smooth(y,-.027,-.009);
      tint.setXYZ(i,.976*shade,shade,shade*1.026);
    }
    m.geometry.setAttribute('color',tint);
    mat.vertexColors=true;mat.roughness=sole?.94:.71;
  });
}
function setShoeModel(sg, p){ // Blenderで作った靴に差し替える（ラインの色はチームで変える）
  while (sg.children.length) sg.remove(sg.children[0]);
  const m = SHOE_GLB.clone(true); // つま先は +z（今までの靴と同じ向き）
  m.traverse(o => { if (!o.isMesh) return; o.castShadow = true;
    const fix = mt => { if (mt.name === 'Accent') { mt = mt.clone(); mt.color.set(p.team === 0 ? '#2f6fd6' : '#d23a2a'); } return mt; };
    o.material = Array.isArray(o.material) ? o.material.map(fix) : fix(o.material); });
  sg.add(m); }
try { if (THREE.GLTFLoader && window.SHOE_GLB_B64) new THREE.GLTFLoader().parse(Uint8Array.from(atob(window.SHOE_GLB_B64), ch => ch.charCodeAt(0)).buffer, '', gl => { SHOE_GLB = gl.scene; finishShoe(SHOE_GLB); for (const R of rigs) if (R.shoes && R.p) for (const sh of R.shoes) setShoeModel(sh, R.p); }); } catch (e) {}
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
  const band=ch.band?sweatBand(ch.band):null;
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
      const mat=M(0xffffff,{map,vertexColors:true,roughness:.58,emissive:0xffffff,emissiveMap:map,emissiveIntensity:.08});
      // Eyelid shading uses the calibrated eye line in the player's own portrait.
      const lid=head.userData.lid={value:0};
      const expressive=ch.id==='mederer'&&!p.classic;
      const effort=expressive?(head.userData.effort={value:new THREE.Vector2()}):null;
      mat.customProgramCacheKey=()=>expressive?'medero-expression':'player-eyelids';
      mat.onBeforeCompile=shader=>{
        shader.uniforms.eyelid=lid;
        if(effort){
          shader.uniforms.exertion=effort;
          // Keep portrait UVs attached to the sculpt. Knit the brows on the
          // load, then relax the lower lip and jaw on the exhale.
          shader.vertexShader='uniform vec2 exertion;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
            #include <begin_vertex>
            float mask=smoothstep(.48,.82,-position.z);
            float brow=(1.-smoothstep(.035,.128,abs(position.y-.147)))
              *(1.-smoothstep(.15,.58,abs(position.x)));
            float jaw=(1.-smoothstep(.15,.565,abs(position.x)))*smoothstep(.491,.64,-position.y);
            float smile=smoothstep(.055,.23,abs(position.x))*(1.-smoothstep(.22,.38,abs(position.x)))
              *(1.-smoothstep(.012,.152,abs(position.y+.485)));
            transformed.y-=mask*((.019+.036*exertion.x)*brow+.049*jaw*exertion.y+.012*smile);
            transformed.x-=mask*.084*position.x*brow*exertion.x;
            transformed.z+=.013*jaw*mask*exertion.y;
          `);
        }
        shader.fragmentShader=(effort?'uniform vec2 exertion;\n':'')+'uniform float eyelid;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
          #include <map_fragment>
          ${effort?`
          vec2 lip=vec2(abs(vUv.x-.5),vUv.y-.244);
          float part=1.-smoothstep(.001,.0065+.006*exertion.y,abs(lip.y+.002+.021*lip.x));
          diffuseColor.rgb*=1.-(.25+.49*exertion.y)*part*(1.-smoothstep(.068,.126,lip.x));
          `:''}
          if(eyelid>0.001){
            vec2 eye=vec2(abs(vUv.x-.5)-.1625,vUv.y-.514);
            float edge=1.-smoothstep(.047,.086,abs(eye.x));
            float line=eye.y+.013-1.9*eye.x*eye.x;
            float cover=edge*(1.-smoothstep(.025,.048,abs(eye.y)));
            vec3 lidColor=texture2D(map,vec2(vUv.x,.466)).rgb;
            lidColor*=.96-.46*(1.-smoothstep(.001,.007,abs(line)));
            diffuseColor.rgb=mix(diffuseColor.rgb,lidColor,cover*eyelid);
          }
        `).replace('#include <tonemapping_fragment>',skinHighlight);
      };
      head.userData.hasPortrait=true;
      head.geometry=portraitGeo(HEAD_GEO,ch,!!head.userData.far);
      head.material=mat;
      head.getObjectByName('features').visible=false;
      if(!HEAD_MODEL)head.userData.onHeadReady=geo=>{head.geometry=portraitGeo(geo,ch,!!head.userData.far);};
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
  palmMaterial.roughness=.82;
  palmMaterial.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <tonemapping_fragment>',skinHighlight);
  };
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
