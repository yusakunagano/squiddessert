// ---- モーション確認モード（index.html?viewer）：1人だけをコートに立たせ、ボタンで各動作を再生し、ドラッグで360度回して見る ----
const vw = { az: 0.6, el: 0.25, dist: 5.5, act: 'ready', t: 0, speed: 1, loop: true, ph: 0, drag: null };
const rallyHitsAt=[1.4,3.4,5.4];
const VW_ACTS = [
  ['flow','連続ラリー'],
  ['pickup','前へ走って拾う'], ['recover','バックからの戻り'],
  ['receive','リターン待ち'], ['ready', '構え（後ろ）'], ['net', '構え（ネット前）'], ['runR', '右へ走る'], ['runL', '左へ走る'], ['runF', '前へ走る'],
  ['miss','届かないボレー'], ['rim','フレーム'], ['rhythm','打って戻る'], ['wide','走って拾う'], ['footwork','切り返し'], ['side', 'サイドステップ'], ['fs', 'フォアストローク'], ['bs', 'バックストローク'], ['bs1','片手バック'], ['fsl', 'フォアスライス'], ['bsl', 'バックスライス'], ['fv', 'フォア・ミドル'], ['fvlow','フォア・ロー'], ['bv', 'バックボレー'], ['bvc', 'バックボレー（正面）'], ['fvs', 'ギリギリのボレー'],
  ['sm', 'スマッシュ'], ['jk', 'エアK'], ['bjk', 'ジャンプバック'], ['serveF', 'フラットサーブ'], ['serveS', 'スライスサーブ'], ['serveK', 'キックサーブ'],
  ['reach', 'ギリギリで返す'], ['whiff', '届かない（空振り）'], ['fall', '転ぶ'],
];
const VW_LEN = { flow:6.94, pickup:2.64, recover:2.48, rhythm:2.42, wide:2.52, miss:2.1,rim:2.85, receive:3, footwork:4.8, fvs: 1.8, ready: 2, net: 2, runR: 2, runL: 2, runF: 2, side: 2, fs: 1.8, bs: 1.8, bs1:2, fvlow: 1.6, fv: 1.6, bv: 1.6, bvc: 1.6, fsl: 1.8, bsl: 1.8, sm: 1.8, jk: 1.9, bjk: 1.9, serveF: 5.2, serveS: 5.2, serveK: 5.2, reach: 1.6, whiff: 1.6, fall: 2.2 };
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
  }else if (!EDITOR && ['flow','rally','net','medero','rhythm','wide','miss','rim','receive','footwork','hands','body','serve','fs','bs','fv','fvlow','bv','sm','jk','bjk','fall','bs1'].includes(demo)) {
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
    if(demo==='bjk'||demo==='jk')jumpCamera(demo);
    if(demo==='sm'){vw.az=3.55;vw.ly=1.25;vw.dist=innerHeight>innerWidth?4.65:5.05}
    if(demo==='miss'||demo==='rim'){vw.az=3.48;vw.ly=.9;vw.dist=innerHeight>innerWidth?6.9:4.1;}
    if(demo==='fv'||demo==='fvlow'){vw.az=1.48;vw.el=.085;vw.ly=.9;vw.dist=innerHeight>innerWidth?5.95:3.7}
    if(demo==='bv'){vw.az=Math.PI;vw.ly=1.03;vw.dist=innerHeight>innerWidth?3.95:3.55}
    if(demo==='fs'||demo==='receive'){vw.az=3.55;vw.ly=1.1;vw.dist=innerHeight>innerWidth?3.7:3.5}
    if(lawn){vw.az=.12;vw.el=.23;vw.ly=1.24;vw.dist=5.5;}
    if(demo==='rhythm'){vw.az=.16;vw.el=.15;vw.ly=1;vw.dist=innerHeight>innerWidth?6.6:4.65;}
    if(demo==='medero')mederoReview();
    else if(demo==='footwork'||demo==='wide')footworkReview(demo);
    else if(demo==='flow'){
      footworkReview('flow',[
        ['flow','連続',.13,1.01,5.32],
        ['rhythm','フォア',3.52,1.05,5.12],
        ['bs1','バック',3.29,1.03,4.48],
        ['wide','ワイド',3.41,.91,5.35]
      ]);
    }
    else if(demo==='rally'){
      footworkReview('bs1',[
        ['bs1','片手バック',3.29,1.03,4.48],
        ['pickup','前で拾う',-1.92,.84,5.12],
        ['recover','打って戻る',.28,.95,5.21],
        ['rhythm','フォア',3.72,1.03,5.09]
      ]);
      document.querySelector('[data-sp="0.5"]').click();
    }
    else if(demo==='net'){
      vw.netReview=true;
      footworkReview('sm',[
        ['sm','スマッシュ',3.95,1.54,5.4],
        ['fv','フォア',3.95,1.04,4.45],
        ['fvlow','ロー',4.26,.91,4.68],
        ['bv','バック',2.37,1.04,4.6],
        ['bvc','正面',3.56,1.04,4.2]
      ]);
      document.querySelector('[data-sp="0.5"]').click();
    }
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
function footworkReview(initial,customDrills){
  applyChar(human, CHARS.find(c=>c.id==='mederer'));
  const box=document.getElementById('vwPanel');
  const link=box.querySelector('.vwHead a');
  link.href='?play=medero';
  link.textContent='試合へ →';
  const bar=document.createElement('div');
  bar.className='vwDrills';
  const drills=customDrills||[
    ['serveF','サーブ',-.21,1.36,4.85],
    ['footwork','切り返し',3.32,.94,4.25],
    ['wide','拾う',3.45,.94,5.6],
    ['runF','前進',1.9,.92,3.93],
    ['side','横移動',3.82,.92,4.0]
  ];
  const select=act=>{
    const drill=drills.find(d=>d[0]===act);
    if(act==='jk'||act==='bjk')jumpCamera(act);
    else if(drill){
      vw.az=drill[2]; vw.ly=drill[3]; vw.el=act==='flow'?.157:.085;
      vw.dist=drill[4]*Math.max(1,.45*innerHeight/innerWidth);
    }
    for(const b of bar.querySelectorAll('[data-drill]'))b.setAttribute('aria-pressed',String(b.dataset.drill===act));
  };
  for(const [act,name] of drills){
    const b=document.createElement('button');
    b.type='button';b.textContent=name;b.dataset.drill=act;
    b.onclick=()=>box.querySelector('[data-act='+act+']').click();
    bar.appendChild(b);
  }
  if(initial==='flow'){
    const speed=document.createElement('button'),pause=document.createElement('button');
    speed.type=pause.type='button';
    speed.id='vwRate';pause.id='vwContact';
    bar.classList.add('vwPlayback');
    bar.append(speed,pause);
    vw.refreshPlayback=()=>{
      const available=drills.some(([act])=>act===vw.act)||vw.act==='jk'||vw.act==='bjk';
      speed.hidden=pause.hidden=!available;
      bar.classList.toggle('vwPlayback',available);
      speed.textContent=vw.speed===1?'1×':vw.speed===.5?'½×':'¼×';
      speed.setAttribute('aria-label','再生速度 '+vw.speed+'倍。タップで変更');
      pause.textContent=vw.frozen?'再生':vw.stopAt?'取消':'打点で停止';
      pause.setAttribute('aria-pressed',String(!!(vw.frozen||vw.stopAt)));
    };
    speed.onclick=()=>{
      const next=vw.speed===1?.5:vw.speed===.5?.25:1;
      box.querySelector('[data-sp="'+next+'"]').click();
    };
    box.addEventListener('click',e=>{
      if(e.target.closest('[data-sp]'))vw.refreshPlayback();
    });
    pause.onclick=()=>{
      if(vw.frozen || vw.stopAt){
        vw.frozen=false;vw.stopAt=null;
      }else{
        const hits=vw.act==='flow'?rallyHitsAt:vw.act==='jk'||vw.act==='bjk'?[.9]:[.8];
        const next=hits.find(t=>t>vw.t+1e-8);
        if(!next)vwStart(vw.act);
        vw.stopAt=next||hits[0];
      }
      vw.refreshPlayback();
    };
  }
  box.addEventListener('click',event=>{
    const act=event.target.closest('[data-act]')?.dataset.act;
    if(act)select(act);
  });
  box.after(bar);
  bar.querySelector('[data-drill='+initial+']').click();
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
  p.previewSplit=.12;
  p.akPlanned=false;p.akSide=null;
  p.stam=1;p.lastVx=0;
  p.mvx=p.mvy=0; p.previewContact=null;p.previewTime=null;p.hitPt=null;p.netPrep=p.strokePrep=null;p.compact=false;
  Object.assign(p, { x: 0, y: HL - 2, mv: 0, walk: 0, vxs: 0, vys: 0, st: 9, prep: 0, prepType: null, shot: null, jumpT: 9, lungeT: 9, fallT: 9, label: 0, tag: '', serveSwing: false, fromPose: null });
  state = 'rally'; tossing = false; timer = 0; tossT = 0; ball.x = 99;
}
function vwStart(act){
  server=act==='receive'?1:0;
  vw.act=act;vw.t=0;vw.fired={};
  if(vw.refreshPlayback){
    vw.stopAt=null;vw.frozen=false;vw.refreshPlayback();
  }
  vwReset(human);
  if(act==='flow'){
    const partner=vw.partner??=applyChar(mkPlayer(1,'back',false),CHARS.find(c=>c.id==='cinnamon'));
    vwReset(partner);
    partner.x=-.74;partner.y=-HL+.2;
    players=[human,partner];
  }else if(vw.partner)players=[human];
  if(['net','side','fvlow','fv','bv','bvc','sm','fvs'].includes(act))human.y=3.2;
  // A new drill starts at a different court position.
  for(const r of rigs){
    r.driveWidth=r.outside=r.brakeStep=r.ground=r.gait=r.plants=r.sm=r.bendPlane=r.lastGrip=r.drivePlant=r.netStep=null;
    r.settle=1;r.strideY=r.runBlend=r.armPhase=r.counter=r.readStep=r.splitWidth=0;
  }
}
// Show the far player's return on the same clock as the split step. The
// ball follows two parabolas joined at the bounce, slowing on the court.
function vwExchange(target,dt,hitAt,frame){
  const other=vw.partner;
  const near=new V3(target.x+target.side,target.height,target.y-target.z);
  const elapsed=Math.abs(dt+1)<1e-8?0:dt+1;
  // The feeder recovers after every shot, then changes sides on the
  // opponent's reply. Use the same destination on either side of impact.
  const index=rallyHitsAt.indexOf(hitAt)+(dt>=0?1:0);
  const passing=index===rallyHitsAt.length;
  const back=index===1;
  const x=passing?-Math.sign(target.side)*3.6:back?1.96:index===0?-1.6:-2.14;
  const far=new V3(x,1.01,other.y+1.12);
  const time=dt>=0?elapsed-2:elapsed;
  const recover=time>.19;
  const start=other.x;
  movePlayer(other,recover?0:passing?Math.sign(x)*2.54:x+(back?-.86:.86),other.y,frame,3.72);
  trackMovement(other,frame,other.x-start,0);
  other.previewContact=passing?null:far;
  other.previewTime=time;
  other.previewSplit=dt<-.48?hitAt-2:hitAt;
  other.prepType=back?'bs':'fs';
  other.prep=!passing&&time<0?serveEase((time+.52)/.39):0;
  other.st=passing||time<0?9:time;
  other.shot=passing||time<0?null:other.prepType;
  other.hitPt=other.shot?far:null;
  const incoming=elapsed>=0 && dt<0;
  const from=incoming?far:near,to=incoming?near:far;
  const t=incoming?elapsed:dt<0?elapsed+1:dt;
  const bounce=.69,u=t-bounce;
  const travel=(t-.32*Math.max(0,u))/(bounce+.68*(1-bounce));
  ball.x=from.x+(to.x-from.x)*travel;
  ball.y=from.z+(to.z-from.z)*travel;
  ball.z=u<=0 ? (1-t/bounce)*(from.y-.055)-4.9*t*u
    : u*((to.y-.055)/(1-bounce)+4.9*(1-bounce-u));
}
function vwOnce(key){ if (vw.fired[key]) return false; vw.fired[key] = true; return true; }
function viewerUpdate(dt){
  if (EDITOR || vw.frozen) return; // ポーズ編集中は止めたまま
  // Draw the contact frame once before freezing both rigs. The viewer
  // camera stays live, so the stance can be inspected from any angle.
  if(vw.stopAt && vw.t>=vw.stopAt-1e-8){
    vw.stopAt=null;vw.frozen=true;vw.refreshPlayback();
    return;
  }
  const p = human, a = vw.act;
  dt*=vw.speed;
  if(vw.stopAt)dt=Math.min(dt,vw.stopAt-vw.t);
  vw.t+=dt;
  const t=vw.t,frame=dt;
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
  const stroke = (shot, prepType, hitAt, target) => {
    p.prepType = prepType;
    // Repeated 1/30 and 1/120 steps can land a few ulps before impact.
    const dt=Math.abs(t-hitAt)<1e-8?0:t-hitAt;
    p.previewTime=dt;
    if(shot==='sm'){
      const hand=p.lefty?-1:1;
      const q=p.previewContact=p.hitPt||new V3(p.x+.39*hand,3.035,p.y-.59);
      ball.x=q.x-dt*hand*(dt<0?.9:4);
      ball.y=q.z-Math.abs(dt)*(dt<0?7:26);
      ball.z=q.y-.055-(dt<0?4.7:5.2)*dt-4.9*dt*dt;
      if(dt>.37)ball.x=99;
      if(dt>=0)p.hitPt=q;
    }else if(target){
      // Bounce towards a fixed spot on the court as the player closes in.
      // Before impact the rig needs the offset at the end of the approach.
      const {x,y,z,height,side}=target;
      p.previewContact=new V3(p.x+side,height,p.y-z);
      if(a==='flow')vwExchange(target,dt,hitAt,frame);
      else{
        const bounce=shot==='jk'||shot==='bjk'?.56:a==='pickup'?.34:.31;
        const rise=(height-.055)/bounce+4.9*bounce;
        const u=dt+bounce;
        ball.x=x+side+dt*Math.sign(side)*(dt<0?.78:-3.2);
        ball.y=y-z+dt*(dt<0?(a==='pickup'?5:12):-16);
        ball.z=dt>=0?height-.055+dt*(4.4-4.9*dt)
          :u>=0?u*(rise-4.9*u):u*(-rise*1.48-4.9*u);
        if(u<-.33||dt>.45)ball.x=99;
      }
      if(dt>=0 && !p.hitPt)p.hitPt=new V3(x+side,height,y-z);
    }else{
      const volley=shot[1]==='v',wide=a==='wide',stretch=a==='fvs';
      const dx=shot==='bvc'?0:(shot[0]==='f'?1:-1)*(p.lefty?-1:1)*(wide?1.38:stretch?1.25:volley?.68:.84);
      const q=p.previewContact=p.hitPt||new V3(p.x+dx,wide?.57:a==='fvlow'?.42:volley?1.32:1.02,p.y-(a==='fvlow'?.96:volley?.77:shot==='bs1'?1.22:.56));
      ball.x=q.x-dt*(wide&&dt>0?4.7:1.3)*(p.lefty?-1:1);ball.y=q.z-Math.abs(dt)*14;
      ball.z=q.y-.055+dt*(dt<0?(volley?-1:1.6):3.1)-4.9*dt*dt;
      if(dt<(volley?-.49:-.26)||dt>.35)ball.x=99;
      if(dt>=0){
        if((wide||stretch)&&!p.hitPt){p.lungeT=dt;p.lungeDir=Math.sign(dx);}
        p.hitPt=q;
      }
    }
    if (dt < 0) {
      const lead=shot==='sm'?.73:shot[1]==='v'?.48:0;
      p.prep=target?serveEase((dt+.5)/.39):lead?serveEase((dt+lead)/(lead*.8)):Math.min(1,t/(hitAt*.8));
    }
    else if (vwOnce('hit')) { p.shot = shot; p.fromPose = prepPose(p); p.prep = 0; p.st = dt; p.label = 1.1; p.tag = ''; }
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
    case 'flow':
    case 'wide':
    case 'pickup':
    case 'recover':
    case 'rhythm':
    case 'footwork': {
      const x=p.x,z=p.y;
      if(a==='flow'){
        // One running sequence: no reset of the gait, feet or upper body
        // between balls. Each feed has a fixed impact point on the court.
        const index=Math.min(2,Math.max(0,Math.floor((t-.4+1e-8)/2))),hitAt=rallyHitsAt[index];
        const back=index===1,wide=index===2,key=back?'bs1':'fs';
        const side=(back?-1:1)*(p.lefty?-1:1);
        if(vwOnce('feed'+index)){
          delete vw.fired.hit;
          p.hitPt=null;
        }
        p.previewSplit=t<hitAt+.48?hitAt-1:wide?null:hitAt+1;
        // Step forward to take the shorter second ball.
        // Start the last, wider chase a little earlier.
        const target={x:side*(wide?2.37:1.71),y:HL-2-(back?.68:wide?.39:0),
          side:side*(wide?1.27:.86),z:wide?.53:1.16,height:wide?.63:back?.91:1.01};
        const chase=t>hitAt-(wide?.84:.78) && t<hitAt+(wide?.25:.16);
        movePlayer(p,chase?target.x:0,chase?target.y:HL-2,dt,3.62);
        stroke(key,key,hitAt,target);
      }else if(a==='pickup'||a==='recover'){
        const short=a==='pickup',hand=p.lefty?-1:1;
        if(!short&&t>1.5)p.previewSplit=1.79;
        const contact=short?1.2:1;
        const target={x:hand*(short?-.99:-1.46),y:HL-2-(short?2.84:.14),
          side:hand*(short?-.58:-.84),z:short?1.32:.92,height:short?.34:.99};
        const start=t<.19,reset=t>contact+.17;
        movePlayer(p,start||reset?0:target.x,start?HL-2:target.y,dt,short?3.52:3.23);
        const key=short?'bs1':'bs';
        stroke(key,key,contact,target);
      }else if(a==='wide'){
        const target=t<.18||t>1.14?0:(p.lefty?-1:1)*1.94;
        movePlayer(p,target,HL-2,dt,3.3);
      }else if(a==='rhythm'||a==='footwork'){
        const target=a==='rhythm'?(t<.18?0:t<.96?(p.lefty?-1:1)*1.48:0):t<.34?0:t<1.39?1.85:t<2.91?-1.85:t<3.62?-.82:0;
        movePlayer(p,target,HL-2,dt,3.3);
      }else{
        // Match acceleration, braking and changes of direction in live play.
        const v=t<.12||t>1.53?0:a==='side'?1.65:3.3;
        const sign=a==='runL'||(a==='side'&&t>.81)?-1:1;
        accelerate(p,a==='runF'?0:sign*v,a==='runF'?-v:0,dt);
      }
      trackMovement(p,dt,p.x-x,p.y-z);
      if(a==='rhythm'||a==='wide')stroke('fs','fs',.8);
      break;
    }
    case 'fvlow': stroke('fv','fv',.8); break;
    case 'fs': case 'bs1': case 'bs': case 'fsl': case 'bsl': case 'fv': case 'bv': case 'bvc': case 'sm': stroke(a, a, 0.8); break;
    case 'jk': case 'bjk': {
      const side=(a==='jk'?.84:-.84)*(p.lefty?-1:1);
      stroke(a,a==='jk'?'fs':'bs',.9,{x:p.x,y:p.y,side,z:1.24,height:1.875});
      const time=p.previewTime;
      p.akPlanned=time>=-.27 && time<0;
      p.akSide=a==='jk'?'f':'b';
      p.strokePrep=p.akPlanned?{until:-time,x:side,y:-1.24,z:1.82}:null;
      if(time>=-.27){p.jumpT=time+.27;p.jumpAmp=.42;}
      break;
    }
    case 'fvs': stroke('fvs','fv',.8); break;
    case 'reach': if (t >= 0.3 && vwOnce('hit')) { p.shot = 'fs'; p.fromPose = POSES.fs.back2; p.st = 0; p.lungeT = 0; p.lungeDir = 1; p.label = 1.1; p.tag = 'ギリギリ…'; } break;
    case 'whiff': if (t >= 0.3 && vwOnce('hit')) { p.shot = 'fs'; p.fromPose = POSES.fs.back2; p.st = 0; p.lungeT = 0; p.lungeDir = 1; p.label = 1.1; p.tag = '届かない…'; } break;
    case 'fall': if(p.fallT>=FALL_T&&p.fallT<9)p.x=1.05*Math.sin(1.105); if (t >= 0.2 && vwOnce('hit')) { p.shot = 'fs'; p.fromPose = POSES.fs.back2; p.st = 0; p.lungeT = 0; p.lungeDir = 1; p.fallT = 0; p.label = 1.1; p.tag = 'コケた！'; } break;
    case 'serveF': case 'serveS': case 'serveK': {
      // サーブの種類でトスの位置が変わる（キック＝頭の真上、フラット＝少し前、スライス＝右前）
      const off = a === 'serveK' ? [0.0, 0.0] : a === 'serveF' ? [0.18, 0.22] : [0.35, 0.38];
      const nm = a === 'serveK' ? 'キックサーブ' : a === 'serveF' ? 'フラットサーブ' : 'スライスサーブ';
      // ボールつき（3回）→ トス → 落ちてきたところで打つ
      const sg = 1;
      if (!tossing && p.st > 5) {
        state = 'serve'; timer = t;
        const q = dribbleQ(timer);
        if (p.lhW) { ball.x = p.lhW[0]; ball.y = p.lhW[1]; ball.z = 0.06 + Math.max(0, p.lhW[2] - 0.13) * q; } else { ball.x = p.x + 0.4 * sg; ball.y = p.y - sg * 0.38; ball.z = 0.06 + 0.5 * q; }
        if (t >= DRIB + 0.3 && vwOnce('toss')) {
          beginToss(p,off);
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
  if (!a.startsWith('run') && !['side','footwork','rhythm','wide','pickup','recover','flow'].includes(a)) { p.mv = Math.max(0, (p.mv || 0) - dt * 6); p.vxs *= 0.9; p.vys *= 0.9; }
}
function jumpCamera(act){
  vw.az=Math.PI+(act==='jk'?.46:-.46)*(human.lefty?-1:1);
  vw.ly=1.2;vw.el=.11;vw.dist=5.25*Math.max(1,.45*innerHeight/innerWidth);
}
function viewerCamera(){
  if(vw.portrait && human){
    const model=rigs.find(r=>r.p===human);
    if(model){model.racket.visible=vw.act!=='ready';model.handle.visible=vw.act!=='ready';}
  }
  const p = human || { x: 0, y: HL - 2 }, cx = vw.act==='flow'?p.x*1.115:vw.act==='wide'?p.x*.74+(p.lefty?-1:1)*.81:vw.act==='rhythm'?1.08:(vw.act==='miss'||vw.act==='rim')?1.08:vw.act==='fall'?.72:p.x*(vw.act==='footwork'?.83:1), cz = p.y, cy = vw.ly ?? 1.0;
  camera.position.set(cx + Math.sin(vw.az) * Math.cos(vw.el) * vw.dist, cy + Math.sin(vw.el) * vw.dist, cz + Math.cos(vw.az) * Math.cos(vw.el) * vw.dist);
  if(vw.act==='jk'||vw.act==='bjk'){
    const x=(vw.act==='jk'?.23:-.23)*(p.lefty?-1:1);
    camera.position.x+=x;
    camera.position.z-=.31;
    camera.lookAt(cx+x,cy,cz-.31);
    return;
  }
  if(vw.act==='pickup'||vw.act==='bs1'){
    const lead=vw.act==='pickup'?.68:.42;
    camera.position.z-=lead;
    camera.lookAt(cx,cy,cz-lead);
    return;
  }
  if(vw.netReview && ['sm','fv','fvlow','bv'].includes(vw.act)){
    const x=(vw.act==='bv'?-.2:.22)*(p.lefty?-1:1);
    camera.position.x+=x;
    camera.position.z-=.26;
    camera.lookAt(cx+x,cy,cz-.26);
    return;
  }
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
