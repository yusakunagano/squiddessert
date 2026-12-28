// ---- 3D render (Three.js) ----
// 座標: ゲームの x → three.x, ゲームの y → three.z, 高さ z → three.y
const V3 = THREE.Vector3;
const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true });
renderer.setPixelRatio(Math.min(2, devicePixelRatio));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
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
  scene.background = tex;
  new THREE.TextureLoader().load('img/sky.jpg', t => { t.mapping = THREE.EquirectangularReflectionMapping; t.encoding = renderer.outputEncoding; scene.background = t; }); // 本物の空の写真（360度パノラマ）
}
scene.fog = new THREE.Fog('#cfe3f2', 70, 140);
const camera = new THREE.PerspectiveCamera(45, 1, EDITOR ? 0.05 : 0.5, 300);

// 自分の後ろの目線に近いカメラ。自分の左右の動きに少しついていく
function viewSign(){ return human && human.team === 1 ? -1 : 1; }
let camBase = { fov: 50, y: 6.2, z: HL + 8.5, ly: 0.6, lz: -5 }, camX = 0;
let followDepth=0,followPlayer=null;
// Hold the server's framing through contact, then blend back to the
// live match camera. The swing clock starts when the ball leaves the strings.
const SERVE_PULLBACK = .42;
let serveRig = null;
function frameServe(m, dt){
  const x=human.x*m, z=human.y*m;
  const start=serveRig?.player!==human || serveRig.ball!==ball;
  if(start) serveRig={player:human, ball, x, offset:0, pose:new THREE.PerspectiveCamera()};
  const r=serveRig, close=r.pose;
  const follow=(a,b,rate)=>start ? b : a+(b-a)*(1-Math.exp(-rate*dt));
  r.x=follow(r.x,x,9);
  // Aim just past the hitting shoulder, keeping the receiver visible.
  const shoulder=human.lefty ? -1 : 1;
  const far=players.find(p=>p.team!==human.team && p.role==='back');
  const line=far ? (r.x-far.x*m)*7.8/Math.max(14,z-far.y*m) : r.x*.33;
  r.offset=follow(r.offset,THREE.MathUtils.clamp(line+1.12*shoulder,-3.7,3.7),4);
  close.position.set((r.x+r.offset)*m,1.38,(z+7.8)*m);
  close.lookAt((r.x+.06*shoulder)*m,1.29,z*m);
  close.near=THREE.MathUtils.clamp(z+7.8-HL-2.4,.45,6.3);
}
function serveCameraWeight(m,dt){
  if(serveZoom && human && !replay?.live){
    if(state==='serve' && human===servingPlayer()){
      frameServe(m,dt);
      return 1;
    }
    if(state==='rally' && serveRig?.player===human && human.serveSwing && human.st<SERVE_PULLBACK){
      return 1-THREE.MathUtils.smoothstep(human.st,0,SERVE_PULLBACK);
    }
  }
  serveRig=null;
  return 0;
}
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
  let near=focus&&!replay?Math.max(.5,Math.min(5.55,3.65+retreat,camBase.z+retreat-human.y*m-1.15)):.5;
  const zoom=serveCameraWeight(m,dt);
  // The camera passes through the back row of line judges as it rises.
  if(lowApron.visible !== (zoom>0)){
    for(const {g} of STAFF.people) g.visible=zoom===0 || g.position.z*m<HL;
  }
  lowApron.visible=zoom>0;
  let fov=camBase.fov;
  if(zoom>0){
    const close=serveRig.pose;
    camera.position.lerp(close.position,zoom);
    camera.quaternion.slerp(close.quaternion,zoom);
    near=THREE.MathUtils.lerp(near,close.near,zoom);
    const serveFov=THREE.MathUtils.clamp(2*Math.atan(1.1/(7.8*camera.aspect))*180/Math.PI,36,68);
    fov=THREE.MathUtils.lerp(fov,serveFov,zoom);
  }
  if(camera.near!==near || camera.fov!==fov){
    camera.near=near;
    camera.fov=fov;
    camera.updateProjectionMatrix();
  }
  camera.updateMatrixWorld();
}
// ポーズ編集では、調整パネルと3Dを重ねずに並べる（横長：右にパネル、縦長：下にパネル）
const ED_PANEL_W = 380, ED_PANEL_H = 0.46;
function resize(){
  let w = innerWidth, h = innerHeight;
  if (EDITOR) { if (w >= h) w = Math.max(200, w - ED_PANEL_W); else h = Math.round(h * (1 - ED_PANEL_H)); }
  renderer.setSize(w, h, false); cv.style.width = w + 'px'; cv.style.height = h + 'px';
  camera.aspect = w / h;
  camBase = w >= h ? { fov: 52, y: 3.8, z: HL + 5.8, ly: 0.7, lz: -6 } : { fov: 65, y: 4.6, z: HL + 7.25, ly: 0.6, lz: -3.5 };
  camera.fov = camBase.fov; placeCamera(0);
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);

function replayCamera(){ // 打った人・相手・ボールが入るよう、少し引いて斜め横から追う
  if (!replay || replay.wait > 0 || !replay.live || !ball) return;
  const m = viewSign(), hp = human || players[0], op = players.find(p => p.team !== hp.team) || hp;
  // Cross the net continuously instead of jumping between player centres.
  const bz=Math.max(.5,ball.z);
  const near=Math.abs(ball.y-hp.y),far=Math.abs(ball.y-op.y);
  const weight=THREE.MathUtils.smoothstep(near-far,-6,6);
  const refX=hp.x+(op.x-hp.x)*weight,refY=hp.y+(op.y-hp.y)*weight;
  const span=Math.min(Math.hypot(ball.x-hp.x,ball.y-hp.y),Math.hypot(ball.x-op.x,ball.y-op.y));
  const targetX=ball.x*.68+refX*.32,targetY=ball.y*.68+refY*.32;
  const desired=Math.max(6.5,span*1.1+4);
  const rig=replay.cameraRig??={x:targetX,z:targetY,d:desired};
  const k=1-Math.exp(-Math.min(frameDt,.05)*15);
  rig.x+=(targetX-rig.x)*k;rig.z+=(targetY-rig.z)*k;rig.d+=(desired-rig.d)*k;
  const {x:cx,z:cy,d:dist}=rig;
  camera.fov = 42; camera.updateProjectionMatrix();
  camera.position.set(cx + dist * 0.8 * m, 3 + dist * 0.18, cy + dist * 0.6 * m);
  camera.lookAt(cx, 0.9 + bz * 0.25, cy);
}

const raycaster = new THREE.Raycaster(), groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
function toCourt(t){
  const r = cv.getBoundingClientRect();
  raycaster.setFromCamera({ x: (t.clientX - r.left) / r.width * 2 - 1, y: -((t.clientY - r.top) / r.height * 2 - 1) }, camera);
  const hit = new THREE.Vector3();
  if (!raycaster.ray.intersectPlane(groundPlane, hit)) return { x: 0, y: -HL };
  return { x: hit.x, y: hit.z };
}
