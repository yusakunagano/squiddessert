// ---- input ----
const keys = {};
addEventListener('keydown', e => { keys[e.key.toLowerCase()] = true; if (e.key.toLowerCase() === 'x') keys['drop'] = true; if (e.key === ' ') { e.preventDefault(); serveRequest = true; } });
addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; if (e.key.toLowerCase() === 'x') keys['drop'] = false; });
let touch = null, serveRequest = false;
const NOINP = { mx: 0, my: 0, left: false, right: false, power: false, lob: false, drop: false, slice: false, touch: null };
// この端末の操作（画面の向きのまま。手前=自分側）
function localInput(){
  let mx = 0, my = 0;
  if (keys['arrowleft'] || keys['a']) mx -= 1;
  if (keys['arrowright'] || keys['d']) mx += 1;
  if (keys['arrowup'] || keys['w']) my -= 1;
  if (keys['arrowdown'] || keys['s']) my += 1;
  if (joy.active) { mx = joy.x; my = joy.y; }
  return { mx, my, left: !!(keys['arrowleft'] || keys['a']), right: !!(keys['arrowright'] || keys['d']),
    power: !!(keys['arrowup'] || keys['w'] || keys['power']), lob: !!keys['shift'], drop: !!keys['drop'], slice: !!(keys['cut'] || keys['c']) };
}
// 画面の向きの操作を、その選手のコート上の向きに直す（奥側チームは左右・前後が逆）
function toWorldInput(i, team, tch){
  const o = Object.assign({}, NOINP, i, { touch: tch || null });
  if (team === 1) { o.mx = -i.mx; o.my = -i.my; o.left = i.right; o.right = i.left; }
  return o;
}
cv.addEventListener('touchstart', e => { touch = tennisView.toCourt(e.targetTouches[0]); serveRequest = true; e.preventDefault(); }, { passive: false });
cv.addEventListener('touchmove', e => { touch = tennisView.toCourt(e.targetTouches[0]); e.preventDefault(); }, { passive: false });
cv.addEventListener('touchend', () => { touch = null; });
// iPhoneは拡大禁止の指定を無視するので、試合画面の指の操作をブラウザに渡さない。
{
  const surface='#c,#joy,#pad,#hud,#stamBox,#msg,#gcard',opt={passive:false,capture:true};
  const stop=e=>{if(e.cancelable)e.preventDefault();};
  const play=t=>t===document.body||t===document.documentElement||t.id==='wrap'||!!t.closest?.(surface);
  document.addEventListener('touchstart',e=>{if(play(e.target)||e.touches.length>1&&!e.target.closest?.('button,a,input'))stop(e);},opt);
  document.addEventListener('touchmove',e=>{if(play(e.target)||e.touches.length>1)stop(e);},opt);
  for(const type of ['gesturestart','gesturechange','dblclick'])document.addEventListener(type,stop,opt);
}
cv.addEventListener('mousedown', () => { serveRequest = true; });
// ---- 画面のコントローラー ----
const joy = { active: false, x: 0, y: 0, id: null };
{
  const el = document.getElementById('joy'), knob = document.getElementById('knob'), R = 50;
  const setFrom = (e) => {
    const r = el.getBoundingClientRect();
    let dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
    const d = Math.hypot(dx, dy); if (d > R) { dx *= R / d; dy *= R / d; }
    knob.style.transform = `translate(${dx}px,${dy}px)`;
    joy.x = dx / R; joy.y = dy / R;
    // 左右はコース狙い・サーブの曲げにも使う
    keys['arrowleft'] = joy.x < -0.35; keys['arrowright'] = joy.x > 0.35;
  };
  const end = () => { joy.active = false; joy.x = joy.y = 0; joy.id = null; knob.style.transform = ''; keys['arrowleft'] = keys['arrowright'] = false; };
  el.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); joy.active = true; joy.id = e.pointerId; el.setPointerCapture(e.pointerId); setFrom(e); });
  el.addEventListener('pointermove', e => { if (joy.active && e.pointerId === joy.id) setFrom(e); });
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  const hold = (id, key, onDown) => {
    const b = document.getElementById(id);
    const up = () => { b.classList.remove('on'); if (key) keys[key] = false; };
    b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); b.setPointerCapture(e.pointerId); b.classList.add('on'); if (key) keys[key] = true; if (onDown) onDown(); });
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up);
  };
  hold('bPower', 'power');
  hold('bLob', 'shift');
  hold('bDrop', 'drop');
  hold('bFlat', null, () => { if (human) human.serveKind = 'flat'; serveRequest = true; });
  hold('bSlice', null, () => { if (human) human.serveKind = 'slice'; serveRequest = true; });
  hold('bKick', null, () => { if (human) human.serveKind = 'kick'; serveRequest = true; });
  hold('bCut', 'cut');
  for (const id of ['joy', 'pad']) document.getElementById(id).addEventListener('touchstart', e => e.stopPropagation(), { passive: true });
}
