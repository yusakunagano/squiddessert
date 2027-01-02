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
    const cut=1.591-(banded ? .502:crop ? .60:.655)*front+.357*back-.16*Math.exp(-(((front-.015)/.22)**2))+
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
      const a=(banded ? .81:.93)-t*(1.69+.32*q)+.092*s;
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
  if(R.blendHair||!R.head||window.HUMAN&&!R.body)return;
  if(sculptHead(R))return;
  const ch=R.p.char||{},style=ch.id==='mederer'&&!R.p.classic?'swept':ch.hair||'short';
  R.hairStyle=style;
  const mat=M(ch.hairC||'#473126',{vertexColors:true,side:THREE.DoubleSide,roughness:.68,map:hairFibers(),alphaTest:.38});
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
  [-.932,.002,-.592,-.591],[-.901,.185,-.745,-.3],[-.854,.325,-.789,-.04],
  [-.77,.456,-.81,.27],[-.64,.578,-.805,.56],[-.51,.655,-.844,.77],
  [-.36,.706,-.89,.92],[-.18,.782,-.918,1.02],[.02,.809,-.934,1.068],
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
  const skinC=new THREE.Color(ch.skin||SKIN).toArray(),hairTint=new THREE.Color(ch.hairC||'#35241c').toArray().map((v,a)=>Math.min(1,1.25*v/skinC[a]));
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
      // 刈り上げ：もみあげから襟足にかけて、短い毛の色を地肌に重ねて生え際をなじませる。
      const nape=-.06-.34*smooth(-cs,.05,.7),burn=bell(cs-.20,.13)*smooth(y,-.30,-.02);
      const fade=ch.h<1.3?0:.74*Math.min(1,Math.max(burn,smooth(.20-cs,0,.16)*smooth(y,nape,nape+.34)));
      const tone=[1-shade-stubble,1-shade-flush-.78*stubble,1-shade-1.05*flush-.55*stubble];
      tint.push(...tone.map((v,a)=>v*(1-fade+fade*hairTint[a])));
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
  if(!rig.scalp&&!rig.strands||!ch)return;
  const distance=cam.position.distanceToSquared(rig.head.position);
  const far=distance>(rig.head.userData.far?49:81);
  if(far===!!rig.head.userData.far)return;
  rig.head.userData.far=far;
  if(rig.head.userData.sculpted){const [c,shape,style]=rig.hairKit;rig.strands.geometry=hairStrands(c,shape,style,far);return;}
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
let RACKET_GLB = null, SHOE_GLB = null;
function footShadow(g){
  const m=new THREE.Mesh(new THREE.PlaneGeometry(.34,.52),new THREE.MeshBasicMaterial({map:contactMap,transparent:true,depthWrite:false}));
  m.rotation.x=-Math.PI/2;m.renderOrder=3;g.add(m);return m;
}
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
const gripHand=humanHand||handSurface(false);
if(!humanHand){
  const spreadHand=handSurface(true);
  gripHand.morphAttributes.position=[spreadHand.attributes.position];
  gripHand.morphAttributes.normal=[spreadHand.attributes.normal];
}
let HEAD_MODEL = false; // Blenderで作った頭（あご・頬骨・鼻・耳が一体）
try { if (THREE.GLTFLoader && window.HEAD_GLB_B64) new THREE.GLTFLoader().parse(Uint8Array.from(atob(window.HEAD_GLB_B64), ch => ch.charCodeAt(0)).buffer, '', gl => { let geo = null; gl.scene.traverse(o => { if (o.isMesh && !geo) geo = o.geometry; }); if (!geo) return;
  HEAD_GEO = geo; HEAD_MODEL = true; for (const R of rigs) if (R.head && !R.head.userData.sculpted) { R.head.geometry = geo; const ready=R.head.userData.onHeadReady; if(ready){ready(geo);delete R.head.userData.onHeadReady;} const ex = R.head.getObjectByName('exParts'); if (ex) ex.visible = false; } }); } catch (e) {}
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
  const head = new THREE.Mesh(HEAD_GEO, skin); head.castShadow = true; head.scale.set(.094,.1195,.0995); // 人らしい形の頭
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
    const fg = new THREE.Group(); fg.name="features"; // 写真の顔がある選手は、読み込みが終わるまで簡単な顔を出さない
    fg.visible=!(ch.photo && portraitFit[ch.id] && PHOTO_FACE); fg.scale.set(1 / 0.115, 1 / 0.132, 1 / 0.115); head.add(fg);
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
      if(head.userData.sculpted)return;
      if(!map){head.getObjectByName('features').visible=true;return;}
      const mat=M('#f3ded1',{map,vertexColors:true,roughness:.58,emissive:'#f3ded1',emissiveMap:map,emissiveIntensity:.08});
      // Eyelid shading uses the calibrated eye line in the player's own portrait.
      const lid=head.userData.lid={value:0};
      const expressive=!p.classic;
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
          // 力んで口が開くと、上の歯がのぞく。
          float open=1.-smoothstep(.55,1.,length(vec2(lip.x/.088,(lip.y+.012)/(.004+.024*exertion.y))));
          open*=smoothstep(.25,.7,exertion.y);
          float teeth=smoothstep(-.016,-.008,lip.y)*(1.-smoothstep(.052,.074,lip.x))*(.86+.14*cos(lip.x*330.));
          diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.16,.055,.05),vec3(.80,.77,.71),teeth),open);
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
  palmMaterial.roughness=.74;
  palmMaterial.color.multiply(new THREE.Color(.95,.865,.80)); // 前腕と同じ日焼け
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
