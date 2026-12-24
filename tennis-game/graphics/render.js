// ラベル（HTML）
const labelLayer = document.createElement('div');
labelLayer.style.cssText = 'position:absolute;inset:0;pointer-events:none;overflow:hidden';
document.getElementById('wrap').appendChild(labelLayer);
function labelFor(R){
  if (!R.label) {
    R.label = document.createElement('div');
    R.label.style.cssText = 'position:absolute;transform:translate(-50%,-100%);font:bold 15px sans-serif;text-shadow:0 0 3px #000,0 1px 3px #000;white-space:nowrap;text-align:center';
    labelLayer.appendChild(R.label);
  }
  return R.label;
}
const tmpV = new V3();
let lastPadServe = null, frameDt = 1 / 60;
// 選手カードの絵：試合と同じ3Dの選手を、ライトを当てて正面ななめから撮る
async function makePortraits(){
  await Promise.all(CHARS.filter(c=>portraitFit[c.id]).map(c=>portraitMap(c,{color:new THREE.Color(c.skin||SKIN)})));
  try {
    const W0 = 512, rd = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); rd.setSize(W0, W0); rd.setPixelRatio(1);
    const st = new THREE.Scene();
    st.add(new THREE.HemisphereLight('#ffffff', '#55606c', 0.55));
    const key = new THREE.DirectionalLight('#fff4e0', 0.85); key.position.set(2, 3, -3); st.add(key);
    const rim = new THREE.DirectionalLight('#bfe0ff', 0.6); rim.position.set(-2.5, 2, 2); st.add(rim);
    const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
    const keepDt = frameDt; frameDt = 1;
    document.querySelectorAll('#charGrid [data-ch]').forEach(b => {
      const c = CHARS[+b.dataset.ch], p = applyChar(mkPlayer(0, 'back', false, c.shirt), c);
      const R = buildRig(p); scene.remove(R.g); st.add(R.g);
      for (let i = 0; i < 30; i++) updateRig(R);
      const hy = (c.h || 1.8) / 1.8;
      cam.position.set(0.75, 1.6 * hy, -2.3); cam.lookAt(0, 1.3 * hy, 0);
      rd.render(st, cam); st.remove(R.g);
      const img = new Image(); img.className = 'p3'; img.src = rd.domElement.toDataURL();
      const svg = b.querySelector('.pv'); if (svg) svg.replaceWith(img);
    });
    frameDt = keepDt; rd.dispose();
  } catch (e) { console.warn('portrait', e); }
}
function render3d(){
  // 選手リグの同期
  for (let i = rigs.length - 1; i >= 0; i--) if (!players.includes(rigs[i].p)) { scene.remove(rigs[i].g); rigs[i].label && rigs[i].label.remove(); rigs.splice(i, 1); }
  for (const p of players) if (!rigs.find(r => r.p === p)) rigs.push(buildRig(p));
  if(!VIEWER){placeCamera(human ? human.x * .45 * viewSign() : 0); replayCamera();camera.updateMatrixWorld();}
  const viewWidth=cv.clientWidth,viewHeight=cv.clientHeight;
  for (const R of rigs) {
    if (state === 'over' && R.p.throwT !== undefined) { R.p.throwT += frameDt; R.p.st += frameDt; } // 試合後の投げつけは、試合の計算が止まっても動かす
    if(!VIEWER||!vw.frozen)updateRig(R);
    { const q = R.p, st = Math.floor((q.walk || 0) / Math.PI); if (R.stepN !== undefined && st !== R.stepN && (q.mv || 0) > 0.35 && !replay && (state === 'rally' || state === 'serve')) playStep((q === human ? 1 : 0.45) * Math.min(1, q.mv)); R.stepN = st; }
    if(VIEWER)continue;
    const p = R.p, el = labelFor(R);
    tmpV.copy(R.head.position);tmpV.y+=.36;tmpV.project(camera);
    const sx = (tmpV.x + 1) / 2 * viewWidth, sy = (1 - tmpV.y) / 2 * viewHeight;
    let html = '';
    if (p.label > 0) {
      const col = p.tag === '詰まった！' ? '#ff6b6b' : p.tag === '正面…' ? '#c9c9c9' : p.tag ? '#ff9f1c' : (p.shot === 'jk' || p.shot === 'bjk') ? '#ff3b3b' : p.shot === 'sm' ? '#ff5fd2' : p.shot && p.shot[0] === 'b' ? '#5fd0ff' : '#ffd23f';
      html += `<div style="color:${col};opacity:${Math.min(1, p.label * 2)};transform:translateY(${-(0.9 - p.label) * 20}px)">${p.serveSwing && (p.st ?? 9) < 1.2 ? p.tag : (SHOT_NAME[p.shot] || '') + (p.tag ? ' ' + p.tag : '')}</div>`;
    }
    if (p === human) html += '<svg class="chev pMark" viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg>';
    else if (online && p.isHuman) html += `<div style="color:#fff;font-size:12px;opacity:.85">P${p.seat + 1}</div>`;
    else if (!online && p.char) html += `<div style="color:#fff;font-size:11px;opacity:.8">${p.char.name}</div>`;
    if(R.lastLabel!==html){el.innerHTML=html;R.lastLabel=html;}
    el.style.left = sx + 'px'; el.style.top = sy + 'px';
  }
  if (ball) {
    ballMesh.position.set(ball.x, Math.max(0, ball.z) + 0.055, ball.y);
    trackBall(ball);
    ballBlob.position.set(ball.x, 0.05, ball.y);
    ballBlob.material.opacity = .68/(1+ball.z*1.3); ballBlob.scale.setScalar(1+ball.z*.42);
  }

  if(VIEWER)placeCamera(0);
  for(const rig of rigs)playerDetail(rig,camera);
  claySpray.tick(Math.min(.05,frameDt));
  STAFF.updateBoard?.();
  renderer.render(scene, camera);
  updateMatchUI();
}
