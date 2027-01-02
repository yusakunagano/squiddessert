// ---- 3D render (Three.js) ----
// 座標: ゲームの x → three.x, ゲームの y → three.z, 高さ z → three.y
const V3 = THREE.Vector3;
const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true });
renderer.setPixelRatio(Math.min(2, devicePixelRatio));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
const SKIES = {}; let skyKind = 'day';
{ // 空（グラデーションと雲）：高解像度で、雲は小さな玉を重ねて輪郭を出す
  const W = 2048, H = 1024, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 0, H);
  grd.addColorStop(0, '#2a74cc'); grd.addColorStop(0.55, '#79b4ea'); grd.addColorStop(1, '#dcedfa');
  g.fillStyle = grd; g.fillRect(0, 0, W, H);
  const puff = (x, y, r, a) => { const rg = g.createRadialGradient(x, y, 0, x, y, r); rg.addColorStop(0, `rgba(255,255,255,${a})`); rg.addColorStop(0.6, `rgba(255,255,255,${a * 0.6})`); rg.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = rg; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); };
  for (let i = 0; i < 11; i++) { // ふんわりした積雲：横長の楕円に玉を敷き、底は平らに、上はもこもこ
    const cx = Math.random() * W, cy = 140 + Math.random() * 380, w = 160 + Math.random() * 240, h = w * (0.32 + Math.random() * 0.15);
    g.save(); g.filter = 'blur(3px)';
    for (let k = 0; k < 55; k++) {
      const u = (Math.random() - .5) * 2, top = Math.sqrt(1 - u * u);
      const x = cx + u * w, y = cy - Math.random() * h * top, r = (0.25 + 0.35 * top) * h * (0.7 + Math.random() * 0.5);
      puff(x, Math.min(y, cy - r * 0.35), r, 0.5);
    }
    g.globalCompositeOperation = 'source-atop'; // 下側に薄い影
    const sh = g.createLinearGradient(0, cy - h, 0, cy + h * 0.3); sh.addColorStop(0, 'rgba(255,255,255,0)'); sh.addColorStop(1, 'rgba(150,175,205,.35)');
    g.restore();
  }
  const tex = new THREE.CanvasTexture(c); tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false; tex.anisotropy = 4;
  SKIES.fallback = tex;
  new THREE.TextureLoader().load('img/sky.jpg', t => { t.mapping = THREE.EquirectangularReflectionMapping; t.encoding = renderer.outputEncoding; SKIES.day = t; delete SKIES.night; delete SKIES.dusk; setSky(skyKind); }); // 本物の空の写真（360度パノラマ）
}
// 夕方と夜の空は、同じ空の写真に色を重ねて作る。写真が読めるまではグラデーションだけ。
function setSky(kind){
  skyKind=kind;
  if(kind==='day'){scene.background=SKIES.day||SKIES.fallback;return;}
  if(!SKIES[kind]){
    const c=document.createElement('canvas');c.width=1536;c.height=768;
    const g=c.getContext('2d'),fill=(stops,mode='source-over')=>{
      const ramp=g.createLinearGradient(0,0,0,c.height*.56);
      stops.forEach((color,i)=>ramp.addColorStop(i/(stops.length-1),color));
      g.globalCompositeOperation=mode;g.fillStyle=ramp;g.fillRect(0,0,c.width,c.height);
    };
    const night=kind==='night',stops=night?['#03060f','#0a1428','#24304a']:['#7484ad','#b3aec6','#f3cdb0'];
    fill(stops);
    if(SKIES.day)try{
      g.globalCompositeOperation='source-over';
      g.drawImage(SKIES.day.image,0,0,c.width,c.height);
      fill(['#808080','#808080'],'saturation');
      fill(night?['#0b1428','#131f38','#33405c']:['#8da2d2','#c8cbe4','#ffe3cd'],'multiply');
      if(!night)fill(['rgba(150,170,215,.42)','rgba(205,205,228,.45)','rgba(255,214,184,.62)']);
      c.getContext('2d').getImageData(0,0,1,1);
    }catch(e){fill(stops);}
    const map=new THREE.CanvasTexture(c);map.mapping=THREE.EquirectangularReflectionMapping;
    map.generateMipmaps=false;map.minFilter=THREE.LinearFilter;
    SKIES[kind]=map;
  }
  scene.background=SKIES[kind];
}
scene.fog = new THREE.Fog('#cfe3f2', 70, 140);
const camera = new THREE.PerspectiveCamera(45, 1, EDITOR ? 0.05 : 0.5, 300);

// 自分の後ろの目線に近いカメラ。自分の左右の動きに少しついていく
function viewSign(){ return human && human.team === 1 ? -1 : 1; }
let camBase = { fov: 50, y: 6.2, z: HL + 8.5, ly: 0.6, lz: -5 }, camX = 0;
let followDepth=0,followPlayer=null;
function placeCamera(tx){
  if (VIEWER) { if (window.__vwReady) viewerCamera(); return; }
  const m=viewSign(), portrait=camera.aspect<1;
  const focus=portrait && human && state!=='menu';
  const dt=Math.min(.05,frameDt);
  const x=focus?human.x*m*.91:tx;
  const depth=focus?THREE.MathUtils.clamp(human.y*m-HL-.55,-2.6,2.8):0;
  const z=depth<0?depth*.62:depth;
  if(followPlayer!==human){camX=x;followDepth=z;followPlayer=human;}
  camX+=(x-camX)*(1-Math.exp(-(portrait?8:5)*dt));
  followDepth+=(z-followDepth)*(1-Math.exp(-(z>followDepth?9:3)*dt));
  const retreat=portrait?followDepth:0;
  camera.position.set(camX*m,camBase.y,(camBase.z+retreat)*m);
  if(focus){
    const pitch=.353+.044*Math.min(0,retreat);
    camera.lookAt(camX*.22*m,camBase.y-16*Math.tan(pitch),(camBase.z+retreat-16)*m);
  }else camera.lookAt(camX*.35*m,camBase.ly,camBase.lz*m);
  // Exclude the rail behind the baseline as the tracking camera moves into the stands.
  const near=focus&&!replay?Math.max(.5,Math.min(5.55,3.65+retreat,camBase.z+retreat-human.y*m-1.15)):.5;
  if(camera.near!==near){camera.near=near;camera.updateProjectionMatrix();}
  camera.updateMatrixWorld();
}
// ポーズ編集では、調整パネルと3Dを重ねずに並べる（横長：右にパネル、縦長：下にパネル）
const ED_PANEL_W = 380, ED_PANEL_H = 0.46;
function resize(){
  let w = innerWidth, h = innerHeight;
  if (EDITOR) { if (w >= h) w = Math.max(200, w - ED_PANEL_W); else h = Math.round(h * (1 - ED_PANEL_H)); }
  renderer.setSize(w, h, false); cv.style.width = w + 'px'; cv.style.height = h + 'px';
  camera.aspect = w / h;
  camBase = w >= h ? { fov: 48, y: 5.3, z: HL + 7.9, ly: 0.5, lz: -3.2 } : { fov: 65, y: 4.6, z: HL + 7.25, ly: 0.6, lz: -3.5 };
  camera.fov = camBase.fov; placeCamera(0);
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);

function replayCamera(){ // 打った人・相手・ボールが入るよう、少し引いて斜め横から追う
  if (!replay || replay.wait > 0 || !replay.live || !ball) return;
  const m = viewSign();
  // 打つ選手を1人ずつ追い、ボールが相手に近づいたら中継のようにカメラを切り替える。
  const bz=Math.max(.5,ball.z),away=p=>Math.hypot(ball.x-p.x,ball.y-p.y);
  const near=players.reduce((a,b)=>away(b)<away(a)?b:a);
  if(!players.includes(replay.subject))replay.subject=near;
  else if(away(near)<away(replay.subject)-5){replay.subject=near;replay.cameraRig=null;}
  const who=replay.subject;
  const pull=(a,b)=>b+THREE.MathUtils.clamp((a-b)*.25,-.6,.6);
  const targetX=pull(ball.x,who.x),targetY=pull(ball.y,who.y);
  const desired=THREE.MathUtils.clamp(away(who)*.3+3.6,4,5.2)*(camera.aspect<1?1.35:1);
  const rig=replay.cameraRig??={x:targetX,z:targetY,d:desired};
  const k=1-Math.exp(-Math.min(frameDt,.05)*9);
  rig.x+=(targetX-rig.x)*k;rig.z+=(targetY-rig.z)*k;rig.d+=(desired-rig.d)*k;
  const {x:cx,z:cy,d:dist}=rig;
  // ネット側の低い位置から、打つ選手の顔と体を大きく写す。後ろの客席はぼかす。
  camera.fov = 38; camera.updateProjectionMatrix();
  const ahead=-Math.tanh(cy/5)*.72;
  const eyeX=THREE.MathUtils.clamp(cx+dist*.68*m,-6.6,6.6);
  camera.position.set(eyeX, .62 + dist * .14, cy + dist * ahead);
  camera.lookAt(cx, .98 + Math.min(2,bz) * .16, cy);
  rig.focus=dist+1.6;
}

const raycaster = new THREE.Raycaster(), groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
function toCourt(t){
  const r = cv.getBoundingClientRect();
  raycaster.setFromCamera({ x: (t.clientX - r.left) / r.width * 2 - 1, y: -((t.clientY - r.top) / r.height * 2 - 1) }, camera);
  const hit = new THREE.Vector3();
  if (!raycaster.ray.intersectPlane(groundPlane, hit)) return { x: 0, y: -HL };
  return { x: hit.x, y: hit.z };
}
