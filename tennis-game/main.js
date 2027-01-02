try { if (THREE.GLTFLoader && window.PROPS_GLB_B64) new THREE.GLTFLoader().parse(Uint8Array.from(atob(window.PROPS_GLB_B64), ch => ch.charCodeAt(0)).buffer, '', gl => { PROPS = gl.scene; applyProps(); }); } catch (e) {}

resize();

if (VIEWER) viewerSetup();
else if (quickMatch) {
  const index = CHARS.findIndex(c => c.id === 'mederer');
  document.querySelector(`#charGrid [data-ch="${index}"]`).click();
  document.querySelector('[data-fmt2="match"]').click();
  startMatch();
  // Avoid rendering the whole roster while the first point is in progress.
  const onMenu = new MutationObserver(() => {
    if (menu.classList.contains('hidden')) return;
    onMenu.disconnect();
    makePortraits();
  });
  onMenu.observe(menu, {attributes: true, attributeFilter: ['class']});
} else setTimeout(makePortraits, 0);

let last = performance.now(), evenDt = 1 / 60;
function replayFrame(dt){
  const r = replay, el = document.getElementById('rpBadge');
  if (!r.live) { r.live = { ps: players.map(p => RP_KEYS.map(k => p[k])), b: [ball.x, ball.y, ball.z], fov: camera.fov }; el.classList.remove('hidden'); document.getElementById('rpSkip').classList.remove('hidden'); msgEl.style.visibility = 'hidden'; }
  if (serveRequest) { serveRequest = false; r.skip = true; } // スペースキーでも飛ばせる
  r.motionScale = .45;
  r.t += dt * r.motionScale;
  let acc = 0, i = 0; while (i < r.frames.length - 1 && acc + r.frames[i].dt < r.t) { acc += r.frames[i].dt; i++; }
  const f = r.frames[i], apply = (fr) => { players.forEach((p, j) => { const a = fr.ps[j]; if (a) RP_KEYS.forEach((k, n) => { p[k] = a[n]; }); }); ball.x = fr.b[0]; ball.y = fr.b[1]; ball.z = fr.b[2]; };
  apply(f);
  // Sample between captured frames for smooth 0.45x playback. Timers that reset
  // at contact and discrete state (shot, grip, labels) stay on their own frame.
  const next=r.frames[i+1];
  if(next){
    const mix=Math.min(1,Math.max(0,(r.t-acc)/Math.max(.0001,f.dt)));
    const clocks=['st','jumpT','lungeT','fallT','braceT'];
    players.forEach((p,j)=>{
      const a=f.ps[j],b=next.ps[j];
      if(!a||!b)return;
      RP_KEYS.forEach((key,n)=>{
        if(!Number.isFinite(a[n])||!Number.isFinite(b[n]))return;
        if(clocks.includes(key)){
          if(b[n]<a[n]||b[n]-a[n]>.12)return;
        }else if(!['x','y','vxs','vys','walk','mv','prep'].includes(key))return;
        p[key]=a[n]+mix*(b[n]-a[n]);
      });
    });
    for(const [n,key] of ['x','y','z'].entries())ball[key]+=mix*(next.b[n]-f.b[n]);
  }
  if (r.t >= r.len || r.skip) { apply(r.live); camera.fov = r.live.fov; camera.updateProjectionMatrix(); replay = null; el.classList.add('hidden'); document.getElementById('rpSkip').classList.add('hidden'); msgEl.style.visibility = ''; timer = 0.4; }
}
function loop(now){
  let dt = Math.min(0.05, (now - last) / 1000); last = now;
  // 画面の更新間隔の細かなばらつきをならす（動きがカクつかないように）
  evenDt += (dt - evenDt) * (Math.abs(dt - evenDt) > .012 ? 1 : .15); dt = evenDt; frameDt = dt;
  const steps = 4;
  crowdCheer(); soundArena();
  if (VIEWER) viewerUpdate(dt);
  else if (net.role === 'guest' && online) guestFrame(dt, now);
  else if (replay && replay.wait <= 0) replayFrame(dt);
  else if (!window.__freeze) {
    // Capture the midpoint from the existing physics substeps, without extra draws.
    for(let i=1;i<=steps;i++){
      update(dt/steps);
      if(i===steps/2 || i===steps)rpRecord(dt/2);
    }
    if(replay){replay.wait-=dt;timer=Math.max(timer,.5);}
  }
  hostSendState(now);
  render3d();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
