// ---- モーション確認モード（index.html?viewer）：1人だけをコートに立たせ、ボタンで各動作を再生し、ドラッグで360度回して見る ----
const vw = { az: 0.6, el: 0.25, dist: 5.5, act: 'ready', t: 0, speed: 1, loop: true, ph: 0, drag: null };
const VW_ACTS = [
  ['receive','リターン待ち'], ['ready', '構え（後ろ）'], ['net', '構え（ネット前）'], ['runR', '右へ走る'], ['runL', '左へ走る'], ['runF', '前へ走る'],
  ['miss','届かないボレー'], ['rim','フレーム'], ['rhythm','打って戻る'], ['footwork','切り返し（左右）'], ['footback','切り返し（前後）'], ['side', 'サイドステップ'], ['fs', 'フォアストローク'], ['bs', 'バックストローク'], ['bs1','片手バック'], ['fslow','フォア・低い球'], ['fshigh','フォア・高い球'], ['bslow','バック・低い球'], ['bshigh','バック・高い球'], ['fsl', 'フォアスライス'], ['bsl', 'バックスライス'], ['fv', 'フォア・ミドル'], ['fvlow','フォア・ロー'], ['fvhigh','フォア・ハイ'], ['bv', 'バックボレー'], ['bvlow','バック・ロー'], ['bvhigh','バック・ハイ'], ['bvc', 'バックボレー（正面）'], ['fvs', 'ギリギリのボレー'],
  ['sm', 'スマッシュ'], ['jk', 'エアK'], ['bjk', 'ジャンプバック'], ['serveF', 'フラットサーブ'], ['serveS', 'スライスサーブ'], ['serveK', 'キックサーブ'],
  ['wideF','端で踏ん張る（フォア）'], ['wideB','端で踏ん張る（バック）'], ['reach', 'ギリギリで返す'], ['whiff', '届かない（空振り）'], ['fall', '転ぶ'],
];
const VW_LEN = { rhythm:2.42, miss:2.1,rim:2.85, receive:3, footwork:3.6, footback:3.6, fvs: 1.8, ready: 2, net: 2, runR: 2, runL: 2, runF: 2, side: 2, fs: 1.8, bs: 1.8, bs1:2, fslow:1.8, fshigh:1.8, bslow:1.8, bshigh:1.8, fvhigh:1.6, bvlow:1.6, bvhigh:1.6, fvlow: 1.6, fv: 1.6, bv: 1.6, bvc: 1.6, fsl: 1.8, bsl: 1.8, sm: 1.8, jk: 1.9, bjk: 1.9, serveF: 5.2, serveS: 5.2, serveK: 5.2, wideF: 2.7, wideB: 2.7, reach: 1.6, whiff: 1.6, fall: 2.2 };
function viewerSetup(){
  document.getElementById('menu').classList.add('hidden');
  hud.classList.add('hidden');
  if (!EDITOR) {
  const box = document.createElement('div'); box.id = 'vwPanel';
  box.innerHTML = '<div class="vwHead"><b>モーション確認</b><button id="vwFold">▲ たたむ</button><a href="?">← ゲームに戻る</a></div>' +
    '<div class="vwBody"><div class="vwBtns">' + VW_ACTS.map(([k, n]) => `<button data-act="${k}">${n}</button>`).join('') + '</div>' +
    '<div class="vwBtns"><span>速さ</span><button data-sp="1" class="on">等速</button><button data-sp="0.5">1/2</button><button data-sp="0.25">1/4</button><button id="vwLoop" class="on">くり返し</button></div>' +
    '<div class="vwNote">画面をドラッグで回転、ホイール／2本指で拡大・縮小</div><a href="?editor">ポーズを細かく直す（パーツごとに調整）→</a></div>';
  document.getElementById('wrap').appendChild(box);
  box.querySelectorAll('[data-act]').forEach(b => b.onclick = () => { vwStart(b.dataset.act); box.querySelectorAll('[data-act]').forEach(x => x.classList.toggle('on', x === b)); });
  box.querySelectorAll('[data-sp]').forEach(b => b.onclick = () => { vw.speed = +b.dataset.sp; box.querySelectorAll('[data-sp]').forEach(x => x.classList.toggle('on', x === b)); });
  // ボタンをたためるように（スマホでは最初からたたんでおく）
  const fold = document.getElementById('vwFold'), setFold = f => { box.classList.toggle('folded', f); fold.textContent = f ? '▼ ボタンを表示' : '▲ たたむ'; };
  fold.onclick = () => setFold(!box.classList.contains('folded'));
  setFold(innerWidth < 600);
  document.getElementById('vwLoop').onclick = e => { vw.loop = !vw.loop; e.target.classList.toggle('on', vw.loop); };
  }
  // 1人だけ（サーブの確認のため後衛・自分のサーブ）
  mode = 'singles';
  players = [mkPlayer(0, 'back', true, '#2f7cf6')]; human = players[0];
  score = { pts: [0, 0], games: [0, 0], sets: [0, 0] }; server = 0; serveSide = 1; faults = 0;
  ball = { x: 99, y: 0, z: 0, vx: 0, vy: 0, vz: 0, live: false };
  // カメラの回転（ドラッグ）と拡大（ホイール・ピンチ）
  const pts = new Map();
  cv.addEventListener('pointerdown', e => { pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', e => {
    const q = pts.get(e.pointerId); if (!q) return;
    if (pts.size === 1) { vw.az -= (e.clientX - q.x) * 0.008; vw.el = Math.max(-0.1, Math.min(1.35, vw.el + (e.clientY - q.y) * 0.006)); }
    else if (pts.size === 2) { const o = [...pts.entries()].find(([k]) => k !== e.pointerId)[1]; const d0 = Math.hypot(q.x - o.x, q.y - o.y), d1 = Math.hypot(e.clientX - o.x, e.clientY - o.y); if (d0 > 0) vw.dist = Math.max(0.8, Math.min(14, vw.dist * d0 / d1)); }
    q.x = e.clientX; q.y = e.clientY;
  });
  const up = e => pts.delete(e.pointerId);
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', e => { e.preventDefault(); vw.dist = Math.max(0.8, Math.min(14, vw.dist * (e.deltaY > 0 ? 1.1 : 0.9))); }, { passive: false });
  const demo=new URLSearchParams(location.search).get('viewer');
  if(!EDITOR && demo==='face'){
    const id=new URLSearchParams(location.search).get('player');
    applyChar(human,CHARS.find(c=>c.id===id)||myChar);
    vwStart('ready');vw.portrait=true;vw.az=Math.PI+.45;vw.el=.025;vw.dist=.86;
  }else if (!EDITOR && ['medero','rhythm','miss','rim','receive','footwork','hands','body','serve','fs','bs','fv','fvlow','bv','sm','jk','bjk','fall','bs1'].includes(demo)) {
    human.char={...myChar,shirt:human.color};
    ballMesh.scale.setScalar(.53);
    const lawn=new URLSearchParams(location.search).get('court')==='grass';
    if(lawn)surf='grass';else if(demo==='rhythm'||new URLSearchParams(location.search).get('court')==='clay')surf='clay';
    applySurface();
    vw.az=.78; vw.el=.065; vw.ly=1.47;
    sun.target.position.set(0,0,HL-2); scene.add(sun.target);
    sun.position.z+=HL-2;
    Object.assign(sun.shadow.camera,{left:-8,right:8,top:8,bottom:-8});
    sun.shadow.camera.updateProjectionMatrix();
    vw.dist=innerHeight>innerWidth?4.22:4.85;
    if(demo!=='serve'){vw.ly=1.07;vw.az=2.87;vw.dist=innerHeight>innerWidth?4.3:3.5}
    if(demo==='bs'){vw.az=3.25;vw.ly=1.04;vw.dist=innerHeight>innerWidth?4.15:3.6}
    if(demo==='fall'||demo==='bs1'){vw.az=demo==='bs1'?2.53:3.48;vw.ly=.93;vw.dist=innerHeight>innerWidth?(demo==='fall'?5.1:4.4):4.8}
    if(demo==='bjk'){vw.az=3.92;vw.ly=1.22;vw.dist=innerHeight>innerWidth?4.7:5}
    if(demo==='jk'){vw.az=4.12;vw.ly=1.19;vw.dist=innerHeight>innerWidth?4.65:4.9}
    if(demo==='sm'){vw.az=3.55;vw.ly=1.25;vw.dist=innerHeight>innerWidth?4.65:5.05}
    if(demo==='miss'||demo==='rim'){vw.az=3.48;vw.ly=.9;vw.dist=innerHeight>innerWidth?6.9:4.1;}
    if(demo==='fv'||demo==='fvlow'){vw.az=1.48;vw.el=.085;vw.ly=.9;vw.dist=innerHeight>innerWidth?5.95:3.7}
    if(demo==='bv'){vw.az=Math.PI;vw.ly=1.03;vw.dist=innerHeight>innerWidth?3.95:3.55}
    if(demo==='fs'||demo==='receive'){vw.az=3.55;vw.ly=1.1;vw.dist=innerHeight>innerWidth?3.7:3.5}
    if(lawn){vw.az=.12;vw.el=.23;vw.ly=1.24;vw.dist=5.5;}
    if(demo==='rhythm'){vw.az=.16;vw.el=.15;vw.ly=1;vw.dist=innerHeight>innerWidth?6.6:4.65;}
    if(demo==='medero')mederoReview();
    else if(demo==='footwork')footworkReview();
    else if(demo==='hands'){
      vwStart('ready');vw.hands=true;vw.az=3.86;vw.el=.15;vw.dist=.93;
    }else if(demo==='body'){
      vw.az=3.64;vw.el=.045;vw.dist=innerHeight>innerWidth?3.06:4.6;vw.ly=.94;
      vwStart('ready');
    }else document.querySelector('[data-act='+(demo==='serve'?'serveF':demo)+']').click();
  } else vwStart('ready');
  if (EDITOR) editorSetup();
  window.__vwReady = true;
}
function footworkReview(){
  applyChar(human, CHARS.find(c=>c.id==='mederer'));
  const box=document.getElementById('vwPanel');
  const link=box.querySelector('.vwHead a');
  link.href='?play=medero';
  link.textContent='試合へ →';
  const bar=document.createElement('div');
  bar.className='vwDrills';
  const drills=[
    ['serveF','サーブ',-.21,1.36,4.85],
    ['footwork','切り返し',3.32,.94,4.25],
    ['runF','前進',1.9,.92,3.93],
    ['side','横移動',3.82,.92,4.0]
  ];
  const select=act=>{
    const drill=drills.find(d=>d[0]===act);
    if(drill){
      vw.az=drill[2]; vw.ly=drill[3]; vw.el=.085;
      vw.dist=drill[4]*Math.max(1,.45*innerHeight/innerWidth);
    }
    for(const b of bar.children)b.setAttribute('aria-pressed',String(b.dataset.drill===act));
  };
  for(const [act,name] of drills){
    const b=document.createElement('button');
    b.type='button';b.textContent=name;b.dataset.drill=act;
    b.onclick=()=>box.querySelector('[data-act='+act+']').click();
    bar.appendChild(b);
  }
  box.addEventListener('click',event=>{
    const act=event.target.closest('[data-act]')?.dataset.act;
    if(act)select(act);
  });
  box.after(bar);
  bar.querySelector('[data-drill=footwork]').click();
}
// On-court A/B study. Only the visible rig animates. Re-simulate to the same
// timestamp on a swap so contact, camera and playback speed stay comparable.
function mederoReview(){
  const ch=CHARS.find(c=>c.id==='mederer');
  applyChar(human,ch);
  vw.review=true;
  vw.az=2.53;vw.ly=.99;vw.el=.062;vw.dist=innerWidth<innerHeight?3.78:3.28;
  vwStart('fs');
  const panel=document.createElement('div');
  panel.id='medero-review';
  panel.style.cssText='position:absolute;z-index:6;bottom:calc(16px + env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);display:flex;gap:4px;background:#071a24e8;border:1px solid #ffffff42;border-radius:16px;padding:5px;box-shadow:0 6px 18px #08192e33';
  const buttons={};
  function item(id,label,action){
    const b=document.createElement('button');
    b.type='button';b.textContent=label;
    b.style.cssText='white-space:nowrap;padding:0 13px;height:42px;border:0;border-radius:11px;color:#fff;background:transparent;font:bold 14px system-ui;touch-action:manipulation';
    b.onclick=action;
    buttons[id]=b;panel.append(b);
  }
  function highlight(id,on){
    const b=buttons[id];
    b.style.background=on?'#f2d43d':'transparent';b.style.color=on?'#142216':'#fff';
    b.setAttribute('aria-pressed',String(!!on));
  }
  function refresh(){
    highlight('new',!human.classic);
    highlight('old',human.classic);
    highlight('pause',vw.frozen);
    buttons.pause.textContent=vw.frozen?'再生':'打点で停止';
  }
  function seek(t){
    const r=rigs.find(r=>r.p===human);
    if(!r)return;
    const speed=vw.speed,dt=frameDt,paused=vw.frozen;
    vw.frozen=false;vw.speed=1;vwStart('fs');
    r.sm=null;r.plants=null;r.drivePlant=null;r.bendPlane=null;r.lastGrip=null;
    const steps=Math.round(t*60);
    frameDt=1/60;
    for(let i=0;i<steps;i++){viewerUpdate(frameDt);updateRig(r);}
    vw.speed=speed;vw.frozen=paused;frameDt=dt;
  }
  let other;
  function select(classic){
    if(classic===!!human.classic)return;
    const i=rigs.findIndex(r=>r.p===human);
    if(i<0)return;
    const prior=rigs[i];
    if(!other){
      const q=applyChar(mkPlayer(0,'back',true,ch.shirt),ch);
      q.classic=true;
      other=buildRig(q);
    }
    prior.g.visible=false;
    rigs[i]=other;other.g.visible=true;
    players[0]=human=other.p;
    other=prior;
    seek(vw.t);
    refresh();
  }
  item('new','新モデル',()=>select(false));
  item('old','前回版',()=>select(true));
  item('pause','打点で停止',()=>{
    if(vw.act!=='fs')vwStart('fs');
    if(!vw.frozen)seek(.8);
    vw.frozen=!vw.frozen;refresh();
  });
  const box=document.querySelector('#vwPanel');
  box.addEventListener('click',e=>{
    if(!e.target.closest('[data-act]'))return;
    vw.frozen=false;
    panel.hidden=vw.act!=='fs';
    panel.style.display=panel.hidden?'none':'flex';
    refresh();
  });
  document.querySelector('#wrap').append(panel);
  document.querySelector('[data-act=fs]').classList.add('on');
  document.querySelector('[data-sp="0.5"]').click();
  refresh();
}
function vwReset(p){
  p.mvx=p.mvy=0; p.previewContact=null;p.hitPt=null;p.compact=false;
  Object.assign(p, { x: 0, y: HL - 2, mv: 0, walk: 0, vxs: 0, vys: 0, st: 9, prep: 0, prepType: null, shot: null, jumpT: 9, lungeT: 9, fallT: 9, braceT: 9, braceK: 0, label: 0, tag: '', serveSwing: false, fromPose: null });
  state = 'rally'; tossing = false; timer = 0; tossT = 0; ball.x = 99;
}
function vwStart(act){
  server=act==='receive'?1:0;
  vw.act=act;vw.t=0;vw.fired={};vw.hitAt=/^wide/.test(act)?1.16:.8;
  vwReset(human);
  if(['net','side','bvc'].includes(act)||/^[fb]v(low|high)?$/.test(act))human.y=3.2;
  // A new drill starts at a different court position.
  const r=rigs.find(r=>r.p===human);
  if(r){
    r.gait=r.plants=r.sm=r.bendPlane=r.lastGrip=r.drivePlant=null;
    r.settle=1;r.strideY=r.runBlend=r.armPhase=r.counter=0;
  }
}
function vwOnce(key){ if (vw.fired[key]) return false; vw.fired[key] = true; return true; }
function viewerUpdate(dt){
  if (EDITOR || vw.frozen) return; // ポーズ編集中は止めたまま
  const p = human, a = vw.act; dt *= vw.speed; vw.t += dt; const t = vw.t;
  if (t > VW_LEN[a]) { if (vw.loop) vwStart(a); return; }
  p.st += dt; p.jumpT += dt; p.lungeT += dt; p.fallT += dt; p.label -= dt;
  { // 体力：走るほど減り、ポイントの合間に少し戻る
    if (p.stam === undefined) p.stam = 1;
    const v = Math.hypot(p.mvx || 0, p.mvy || 0);
    const staK = (1.36 - 0.09 * ((p.char && p.char.sta) || 3)) * (p.staMul || 1), vx = p.mvx || 0;
    if (state === 'rally') { p.stam -= dt * (0.0025 + 0.013 * Math.min(1, v / 7) + 0.014 * Math.min(1, Math.abs(vx) / 6)) * staK; // スタミナが多い選手ほど減りにくい。左右に走るほど多く減る
      if (Math.abs(vx) > 2 && p.lastVx !== undefined && Math.sign(vx) !== Math.sign(p.lastVx) && Math.abs(p.lastVx) > 2) p.stam -= 0.006 * staK; // 左右に振られて切り返すとさらに減る
      if (Math.abs(vx) > 2) p.lastVx = vx; }
    else if (state === 'dead' || state === 'serve') p.stam += dt * (0.014 + 0.003 * ((p.char && p.char.sta) || 3));
    p.stam = Math.max(0.05, Math.min(1, p.stam)); }
  const label = (txt) => { if (vwOnce('lb')) { p.label = 1.2; p.tag = ''; } };
  // 打つまで準備（テイクバック）→ スイング
  const stroke = (shot, prepType, hitAt) => {
    p.prepType = prepType;
    if(shot!=='sm'){
      const volley=shot[1]==='v',dx=shot==='bvc'?0:(shot[0]==='f'?1:-1)*(p.lefty?-1:1)*(volley?.68:.84);
      const q=p.previewContact=new V3(p.x+dx,/low$/.test(a)?(volley?.42:.5):/high$/.test(a)?(volley?1.98:1.55):volley?1.32:1.02,
        p.y-(volley?/low$/.test(a)?.9:/high$/.test(a)?.6:.77:.56));
      const dt=t-hitAt;
      ball.x=q.x-dt*1.3;ball.y=q.z-Math.abs(dt)*14;
      ball.z=q.y-.055+dt*(dt<0?(volley?-1:1.6):3.1)-4.9*dt*dt;
      if(dt<-.26||dt>.35)ball.x=99;
      if(dt>=0)p.hitPt=q;
    }
    if (t < hitAt) p.prep = Math.min(1, t / (hitAt * 0.8));
    else if (vwOnce('hit')) { p.shot = shot; p.fromPose = prepPose(p); p.prep = 0; p.st = t-hitAt; p.label = 1.1; p.tag = ''; }
  };
  switch (a) {
    case 'miss': case 'rim': {
      const rim=a==='rim', x=rim?1.75:2.1;
      if(t<.8){
        Object.assign(ball,{x,y:p.y+(t-.8)*9,z:1.04,vx:0,vy:9,vz:0,rolling:false,frameDrop:false});
        if(t>=.62 && vwOnce('reach'))stretchForBall(p,{x,y:p.y,z:1.04},.8-t,1.58);
      }else if(rim){
        if(vwOnce('rim')){
          Object.assign(ball,{x,y:p.y,z:1.04});
          stretchForBall(p,ball,0,x-.155);dropOffFrame(ball,1);
        }else stepFrameDrop(ball,dt);
      }else ball.y+=9*dt;
      break;
    }
    case 'receive': state='serve'; break;
    case 'runL': case 'runR': case 'runF': case 'side':
    case 'rhythm':
    case 'footwork': case 'footback': {
      const x=p.x,z=p.y;
      if(a==='footback'){
        accelerate(p,0,(t<.3?0:t<.98?-1:t<2.06?1:t<2.72?-1:0)*3.9,dt);
      }else if(a==='footwork'){
        accelerate(p,(t<.3?0:t<.98?1:t<2.06?-1:t<2.72?1:0)*3.9,0,dt);
      }else if(a==='rhythm'){
        const target=t<.18?0:t<.96?1.48:0;
        movePlayer(p,target,HL-2,dt,3.8);
      }else{
        // Match acceleration, braking and changes of direction in live play.
        const v=t<.12||t>1.53?0:a==='side'?1.65:3.3;
        const sign=a==='runL'||(a==='side'&&t>.81)?-1:1;
        accelerate(p,a==='runF'?0:sign*v,a==='runF'?-v:0,dt);
      }
      const vx=(p.x-x)/Math.max(.001,dt),vz=(p.y-z)/Math.max(.001,dt);
      const speed=Math.hypot(vx,vz);
      p.vxs=vx;p.vys=vz;p.walk+=speed*dt*3.8;
      p.mv+=((speed>.35?1:0)-p.mv)*(1-Math.exp(-18*dt));
      if(a==='rhythm'){
        stroke('fs','fs',.8);
        // Keep the outbound path independent of the player's recovery.
        if(t>=.8)ball.x=p.hitPt.x-(t-.8)*1.3;
      }
      break;
    }
    case 'wideF': case 'wideB': {
      // 端へ走る → 外側の足で踏ん張って打つ → 蹴り返して戻る
      const shot=a==='wideF'?'fs':p.oneBH?'bs1':'bs',way=(a==='wideF'?1:-1)*(p.lefty?-1:1),hitAt=vw.hitAt,x=p.x,left=hitAt-t;
      p.prepType=shot;
      const q=p.previewContact=new V3(way*(shot==='fs'?3.5:3.32),.96,HL-2.52),dt2=t-hitAt;
      ball.x=q.x+dt2*(dt2<0?way*4.5:-way*7);ball.y=q.z-Math.abs(dt2)*(dt2<0?13:19);ball.z=q.y-.055+dt2*(dt2<0?1.2:3.4)-4.9*dt2*dt2;
      if(ball.z<0)ball.z=Math.abs(ball.z)*.7;
      if(dt2<-.55||dt2>.7)ball.x=99;
      if(dt2>=0)p.hitPt=q;
      if(left<=.31&&left>0){if(vwOnce('brace')){p.braceT=-left;p.braceK=1;p.braceDir=way;p.braceStop=false;}if(left<.25)p.braceStop=true;}
      if(p.braceT<9)p.braceT+=dt;
      if(t<hitAt)p.prep=serveEase((t-.3)/.5);
      else if(vwOnce('hit')){p.shot=shot;p.fromPose=prepPose(p);p.prep=0;p.st=dt2;p.braceT=dt2;p.label=1.1;p.tag='踏ん張り！';}
      if(t<hitAt+.1)accelerate(p,(t<.2?0:way)*4.4,0,dt);else movePlayer(p,0,HL-2,dt,4.4);
      const vx=(p.x-x)/Math.max(.001,dt);
      p.vxs=vx;p.vys=0;p.walk+=Math.abs(vx)*dt*3.8;p.mv+=((Math.abs(vx)>.35?1:0)-p.mv)*(1-Math.exp(-18*dt));
      break;
    }
    case 'runR': run(3.3, 0, 3.3); break;
    case 'runL': run(-3.3, 0, 3.3); break;
    case 'runF': run(0, -3.3, 3.3); break;
    case 'side': run(Math.sin(t * 2.2) > 0 ? 1.6 : -1.6, 0, 1.6); break;
    case 'fvlow': case 'fvhigh': case 'bvlow': case 'bvhigh': stroke(a.slice(0,2),a.slice(0,2),.8); break;
    case 'fslow': case 'fshigh': stroke('fs','fs',.8); break;
    case 'bslow': case 'bshigh': { const back=p.oneBH?'bs1':'bs'; stroke(back,back,.8); break; }
    case 'fs': case 'bs1': case 'bs': case 'fsl': case 'bsl': case 'fv': case 'bv': case 'bvc': case 'sm': stroke(a, a, 0.8); break;
    case 'jk': case 'bjk':
      p.prepType = a === 'jk' ? 'fs' : 'bs';
      if (t < 0.5) p.prep = Math.min(1, t / 0.4);
      if (t >= 0.5 && vwOnce('jump')) { p.jumpT = 0; p.jumpAmp = 0.6; }
      if (t >= 0.9 && vwOnce('hit')) { p.shot = a; p.fromPose = prepPose(p); p.prep = 0; p.st = 0; p.label = 1.1; p.tag = ''; }
      break;
    case 'fvs': if (t < 0.5) { p.prepType = 'fv'; p.prep = Math.min(1, t / 0.4); } else if (vwOnce('hit')) { p.shot = 'fvs'; p.fromPose = prepPose(p); p.prep = 0; p.st = 0; p.lungeT = 0; p.lungeDir = 1; p.label = 1.1; p.tag = 'なんとか…！'; } break;
    case 'reach': if (t >= 0.3 && vwOnce('hit')) { p.shot = 'fs'; p.fromPose = POSES.fs.back2; p.st = 0; p.lungeT = 0; p.lungeDir = 1; p.label = 1.1; p.tag = 'ギリギリ…'; } break;
    case 'whiff': if (t >= 0.3 && vwOnce('hit')) { p.shot = 'fs'; p.fromPose = POSES.fs.back2; p.st = 0; p.lungeT = 0; p.lungeDir = 1; p.label = 1.1; p.tag = '届かない…'; } break;
    case 'fall': if(p.fallT>=FALL_T&&p.fallT<9)p.x=1.05*Math.sin(1.105); if (t >= 0.2 && vwOnce('hit')) { p.shot = 'fs'; p.fromPose = POSES.fs.back2; p.st = 0; p.lungeT = 0; p.lungeDir = 1; p.fallT = 0; p.label = 1.1; p.tag = 'コケた！'; } break;
    case 'serveF': case 'serveS': case 'serveK': {
      // サーブの種類でトスの位置が変わる（キック＝頭の真上、フラット＝少し前、スライス＝右前）
      const nm = a === 'serveK' ? 'キックサーブ' : a === 'serveF' ? 'フラットサーブ' : 'スライスサーブ';
      // ボールつき（3回）→ トス → 落ちてきたところで打つ
      const sg = 1;
      if (!tossing && p.st > 5) {
        state = 'serve'; timer = t;
        const q = dribbleQ(timer);
        if (p.lhW) { ball.x = p.lhW[0]; ball.y = p.lhW[1]; ball.z = 0.06 + Math.max(0, p.lhW[2] - 0.13) * q; } else { ball.x = p.x + 0.4 * sg; ball.y = p.y - sg * 0.38; ball.z = 0.06 + 0.5 * q; }
        if (t >= DRIB + 0.3 && vwOnce('toss')) {
          beginToss(p,{serveF:'flat',serveS:'slice',serveK:'kick'}[a]);
        }
      } else if (tossing) {
        if(advanceToss(p,dt)){
          tossing = false; state = 'rally';
          p.shot = 'sm'; p.prepType = 'sm'; p.fromPose = SERVE_DROP; p.st = 0; p.hitPt = tennisView.serveImpact(ball); p.serveSwing = true; p.jumpT = 0; p.jumpAmp = 0.22; p.label = 1.1; p.tag = nm;
          ball.vx = 0; ball.vy = -28; ball.vz = -3;
        }
      } else { ball.x += ball.vx * dt; ball.y += ball.vy * dt; ball.vz -= G * dt; ball.z = Math.max(0, ball.z + ball.vz * dt); }
      break;
    }
  }
  if (!a.startsWith('run') && a !== 'side' && a !== 'footwork' && a !== 'footback' && a !== 'rhythm') { p.mv = Math.max(0, (p.mv || 0) - dt * 6); p.vxs *= 0.9; p.vys *= 0.9; }
}
function viewerCamera(){
  if(vw.portrait && human){
    const model=rigs.find(r=>r.p===human);
    if(model){model.racket.visible=vw.act!=='ready';model.handle.visible=vw.act!=='ready';}
  }
  const p = human || { x: 0, y: HL - 2 }, cx = vw.act==='rhythm'?1.08:(vw.act==='miss'||vw.act==='rim')?1.08:vw.act==='fall'?.72:p.x*(vw.act==='footwork'?.83:1), cz = p.y, cy = vw.ly ?? 1.0;
  camera.position.set(cx + Math.sin(vw.az) * Math.cos(vw.el) * vw.dist, cy + Math.sin(vw.el) * vw.dist, cz + Math.cos(vw.az) * Math.cos(vw.el) * vw.dist);
  if(vw.review&&vw.act==='fs'){
    camera.position.x+=.161;
    camera.lookAt(cx+.161,cy,cz);
    return;
  }
  const rig=vw.act==='ready'&&(vw.portrait||vw.hands)&&rigs.find(r=>r.p===p);
  if(rig){
    const target=vw.hands?rig.fists[0].position.clone().lerp(rig.fists[1].position,.5):rig.head.position;
    camera.position.add(target).sub(new V3(cx,cy,cz));
    camera.lookAt(target);
  }else camera.lookAt(cx, cy, cz);
}
