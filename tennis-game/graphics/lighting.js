// 光の計算：見た目の色（sRGB）を実際の光の量に直してから照らし、最後にフィルム調のカーブで画面の色へ戻す。
// 各素材の模様はこれまでの色のまま書けるように、共通のシェーダー部品だけを差し替える。
THREE.ShaderChunk.lights_physical_fragment=`
  diffuseColor.rgb=pow(max(diffuseColor.rgb,0.),vec3(2.2));
  totalEmissiveRadiance=pow(max(totalEmissiveRadiance,0.),vec3(2.2));
`+THREE.ShaderChunk.lights_physical_fragment;
THREE.ShaderChunk.encodings_fragment=`
  #ifdef STANDARD
    // 色ごとにカーブをかけると原色に寄るので、明るさにかけた結果を少し混ぜる。
    // 仕上げに全体の彩度を少し下げ、鮮やかな色ほど強く抑える。
    vec3 film=max(gl_FragColor.rgb,0.)*.86;
    const vec3 eye=vec3(.25,.65,.1);
    float lum=max(dot(film,eye),.0001);
    vec3 each=film*(2.51*film+.03)/(film*(2.43*film+.59)+.14);
    vec3 whole=film/lum*(lum*(2.51*lum+.03)/(lum*(2.43*lum+.59)+.14));
    film=clamp(mix(each,whole,.25),0.,1.);
    float chroma=max(film.r,max(film.g,film.b))-min(film.r,min(film.g,film.b));
    film=mix(vec3(dot(film,eye)),film,.86-.13*smoothstep(.12,.6,chroma));
    gl_FragColor.rgb=pow(film,vec3(1./2.2));
  #endif
`+THREE.ShaderChunk.encodings_fragment;

// 影：足元はくっきり、体や頭の影は離れるほどぼける。shadow.radius には「深さ1あたりのぼけ幅」を入れる。
{
  const src=THREE.ShaderChunk.shadowmap_pars_fragment,from=src.indexOf('float getShadow('),to=src.indexOf('vec2 cubeToUV');
  THREE.ShaderChunk.shadowmap_pars_fragment=src.slice(0,from)+`
  // 木漏れ日：晴れた会場では、枝葉の影がコートの端にかかる。中央はボールが見やすいように空けておく。
  float leafCell(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
  float leafNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
    return mix(mix(leafCell(i),leafCell(i+vec2(1,0)),f.x),mix(leafCell(i+vec2(0,1)),leafCell(i+vec2(1,1)),f.x),f.y);}
  float leafShade(float kind,vec2 uv){
    if(kind>.12)return 1.;
    vec2 m=(uv-.5)*38.;
    float crown=0.;
    crown=max(crown,1.-length((m-vec2(12.5,-6.4))/vec2(5.2,3.6)));
    crown=max(crown,1.-length((m-vec2(-10.5,4.4))/vec2(5.6,4.2)));
    crown=max(crown,1.-length((m-vec2(3.,8.8))/vec2(7.0,2.8)));
    if(crown<=0.)return 1.;
    float leaf=leafNoise(m*.9)*.50+leafNoise(m*2.6+4.)*.30+leafNoise(m*7.+9.)*.20;
    return 1.-.86*smoothstep(.50,.60,leaf+.42*crown-.06);
  }
  float getShadow(sampler2D shadowMap,vec2 shadowMapSize,float shadowBias,float shadowRadius,vec4 shadowCoord){
    shadowCoord.xyz/=shadowCoord.w;
    float z=shadowCoord.z+shadowBias;vec2 uv=shadowCoord.xy;
    if(uv.x<0.||uv.x>1.||uv.y<0.||uv.y>1.||z>1.)return 1.;
    vec2 texel=1./shadowMapSize;
    float turn=6.2831853*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
    float wide=clamp(shadowRadius*.03,2.*texel.x,9.*texel.x),sum=0.,hits=0.;
    for(int i=0;i<6;i++){
      float a=float(i)*2.3999632+turn;
      float d=unpackRGBAToDepth(texture2D(shadowMap,uv+vec2(cos(a),sin(a))*sqrt((float(i)+.5)/6.)*wide));
      if(d<z){sum+=d;hits+=1.;}
    }
    if(hits<.5)return leafShade(shadowRadius,uv);
    float soft=clamp((z-sum/hits)*shadowRadius,1.1*texel.x,wide),lit=0.;
    for(int i=0;i<14;i++){
      float a=float(i)*2.3999632+turn;
      lit+=texture2DCompare(shadowMap,uv+vec2(cos(a),sin(a))*sqrt((float(i)+.5)/14.)*soft,z);
    }
    return lit/14.*leafShade(shadowRadius,uv);
  }
  `+src.slice(to);
}

const M = (color, opt = {}) => new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.75, metalness: 0 }, opt));

// ライト：空からの光、影を作る主光、反対側からの照明
const skyLight=new THREE.HemisphereLight('#ffffff','#888888',1);
const rimLight=new THREE.DirectionalLight('#ffffff',1);
const sun = new THREE.DirectionalLight('#ffffff', 1);
scene.add(skyLight,rimLight,sun);
// ナイトセッションでは反対側の照明も選手の影を落とす。手前の選手のまわりだけを描いて軽くする。
rimLight.shadow.mapSize.set(1024,1024);
Object.assign(rimLight.shadow.camera,{left:-3.4,right:3.4,top:3.4,bottom:-3.4,near:1,far:60});
rimLight.shadow.bias=-.0004;rimLight.shadow.normalBias=.015;
scene.add(rimLight.target);
function aimSecondShadow(player){
  if(!rimLight.castShadow||!player)return;
  const target=rimLight.target.position;
  rimLight.position.sub(target);target.set(player.x,.6,player.y);rimLight.position.add(target);
}
sun.castShadow = true;
const shadowSize=Math.min(renderer.capabilities.maxTextureSize,innerWidth<700?2048:3072);
sun.shadow.mapSize.set(shadowSize,shadowSize);
Object.assign(sun.shadow.camera, { left:-19,right:19,top:19,bottom:-19, near: 1, far: 110 });
sun.shadow.bias=-.00012;
sun.shadow.normalBias=.012;

// 会場ごとの時間帯。ハードはナイトセッション、クレーは夕方、芝は晴れた午後。
const MOODS={
  hard:{sky:'night',fog:['#0a1220',46,150],hemi:['#c3d0ee','#6c7f92',.47],
    key:['#fff1dc',1.78,17,17,-11],rim:['#e2ecff',.72,-15,13,17],
    soft:.05,crowd:['#cfdcff',.42,.6,6.2],flash:1},
  clay:{sky:'dusk',fog:['#c7bfcb',60,170],hemi:['#cdd4f0','#a27a69',.60],
    key:['#ffd9b0',1.95,-20,12.5,7],rim:['#b9c8f5',.55,14,10,-14],
    soft:.034,crowd:['#ffe2cc',.66,.72,6.5],flash:.35},
  grass:{sky:'day',fog:['#cfe3f2',70,140],hemi:['#c9deff','#8f9078',.46],
    key:['#ffeccc',2.35,-15,23,9],rim:['#c0dbff',.4,6,4,-9],
    soft:.022,crowd:['#fff6e6',.9,.55,5.4]}
};
// 描画が遅い端末では、解像度→2つ目の影の順に軽くする。効果がなければ（省電力の30fps制限など）元に戻す。
const frameGuard={time:0,frames:0,level:0,before:0,light:false,off:false};
function guardFrameRate(){
  const g=frameGuard;
  if(g.off||VIEWER||replay||state==='menu'||state==='over'||document.hidden){g.time=g.frames=0;return;}
  g.time+=frameDt;
  if(++g.frames<100)return;
  const mean=g.time/g.frames;g.time=g.frames=0;
  const ratios=[2,1.5,1.2].map(r=>Math.min(r,devicePixelRatio||1));
  const apply=()=>{renderer.setPixelRatio(ratios[Math.min(g.level,2)]);renderer.setSize(cv.clientWidth,cv.clientHeight,false);};
  if(g.before&&mean>g.before*.92){g.level--;apply();g.off=true;return;}
  if(mean<.023){g.before=0;return;}
  if(g.level<2){g.before=mean;g.level++;apply();}
  else{g.light=g.off=true;rimLight.castShadow=false;}
}
function setMood(kind){
  const mood=MOODS[kind];
  setSky(mood.sky);
  rimLight.castShadow=kind==='hard'&&!frameGuard.light;
  sun.shadow.radius=109*mood.soft/38;rimLight.shadow.radius=59*mood.soft/6.8;
  scene.fog.color.set(mood.fog[0]);scene.fog.near=mood.fog[1];scene.fog.far=mood.fog[2];
  const hue=(target,hex)=>target.set(hex).convertGammaToLinear(2.2);
  hue(skyLight.color,mood.hemi[0]);hue(skyLight.groundColor,mood.hemi[1]);skyLight.intensity=mood.hemi[2];
  for(const [light,[color,power,x,y,z]] of [[sun,mood.key],[rimLight,mood.rim]]){
    hue(light.color,color);light.intensity=power;
    light.position.set(x,y,z).add(light.target.position);
  }
}
