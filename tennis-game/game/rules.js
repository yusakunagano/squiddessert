// Stretch without committing to a swing. Keep the incoming ball live on a miss.
function stretchForBall(p, target, time, limit=1.55){
  p.shot=sideOf(p,target.x)==='f'?'reachF':'reachB';
  const dx=target.x-p.x,dy=target.y-p.y;
  const k=Math.min(1,limit/Math.max(.01,Math.hypot(dx,dy)));
  p.hitPt=tennisView.impact({x:p.x+dx*k,y:p.y+dy*k,z:target.z});
  p.serveSwing=false; p.prep=0; p.st=-time;
  p.lungeDir=Math.sign((target.x-p.x)*sideSign(p.team))||1;
  p.lungeT=.24-time; p.tag=''; p.label=0;
}
function dropOffFrame(b,side){
  Object.assign(b,{vx:Math.sign(b.vx||b.x||1)*.8,vy:-side*1.55,vz:-.6,
    curve:0,g:G,top:0,side:0,spin:null,smash:false,approach:false,frameDrop:true});
}
function frameTouch(p){
  stretchForBall(p,ball,0,Math.max(.2,Math.hypot(ball.x-p.x,ball.y-p.y)-.155));
  dropOffFrame(ball,sideSign(p.team));
  lastHitter=p; isServe=false; bounces=0; rallyHits++;
  hitFrom={x:ball.x,y:ball.y};
  p.cool=.4; p.tag='フレーム'; p.label=.85;
  playHit(.6, ball, 'frame');
}
function stepFrameDrop(b,dt){
  b.x+=b.vx*dt;b.y+=b.vy*dt;
  b.vz-=G*dt;b.z+=b.vz*dt;
  if(b.z>0)return false;
  b.z=0;
  if(!b.rolling){b.rolling=true;b.vz=-b.vz*.17;return true;}
  b.vz=0;
  const drag=Math.max(0,1-1.45*dt/Math.max(.001,Math.hypot(b.vx,b.vy)));
  b.vx*=drag;b.vy*=drag;
  return false;
}
// ラケットの先でなんとか当てる：フレームに当たって飛んでいく／ふんわり浮く／当たるけどコントロールしきれない
function tipHit(p, reach){
  hit(p, reach * 1.3);
  const s = sideSign(p.team), W2 = mode === 'doubles' ? DW : SW, q = Math.random(), z = Math.max(ball.z, 0.4);
  let tx, ty, t, tag;
  if (q < 0.3) { tx = (Math.random() - .5) * 2 * (W2 + 4); ty = -s * (Math.random() < 0.5 ? 1 + Math.random() * 3 : 9 + Math.random() * 8); t = 0.7 + Math.random() * 0.4; tag = 'フレーム！'; }
  else if (q < 0.82) { tx = (Math.random() - .5) * 2 * (W2 - 0.8); ty = -s * (2.5 + Math.random() * 5); t = 1.5 + Math.random() * 0.3; tag = 'ふんわり…'; }
  else { tx = (Math.random() - .5) * 2 * (W2 + 0.6); ty = -s * (5 + Math.random() * 8); t = 0.8 + Math.random() * 0.3; tag = 'コントロールできない！'; }
  const v = launch(ball.x, ball.y, z, tx, ty, t); Object.assign(ball, v); ball.z = z; ball.curve = 0; ball.spin = null; ball.approach = false;
  p.lungeT = 0; p.lungeDir = Math.sign((ball.x - p.x) * s) || 1; p.tag = tag; p.label = 1.1;
  const sd = sideOf(p, ball.x); p.shot = (bounces === 0 && Math.abs(p.y) < 8) ? (sd === 'f' ? 'fvs' : 'bvs') : p.shot;
}
function sideSign(team){ return team === 0 ? 1 : -1; }
// フォア側かバック側か（左利きは逆）
function sideOf(p, bx){ return ((bx - p.x) * sideSign(p.team) * (p.lefty ? -1 : 1) >= 0) ? 'f' : 'b'; }
const shotKey = (p, k) => (p.oneBH && k === 'bs') ? 'bs1' : k; // 片手バックの選手
function myTeam(){ return human ? human.team : 0; }
// オフラインは「あなた／CPU」、オンラインは「青チーム／赤チーム」（自分のチームには（あなた）を付ける）
function teamName(t){
  if (!online) { if (t === 0) return 'あなた'; const n = players.filter(p => p.team === 1 && p.char).map(p => p.char.name); return n.length ? n.join('・') : 'CPU'; }
  return t === 0 ? '青チーム' : '赤チーム';
}
function servingPlayer(){ return players.find(p => p.team === server && p.role === 'back'); }

function newPoint(){
  const totalPts = score.pts[0] + score.pts[1];
  serveSide = totalPts % 2 === 0 ? 1 : -1; // 1 = deuce side (right from server's view)
  for (const p of players) {
    const s = sideSign(p.team);
    // x from each player's perspective: right side = +x for team0, -x for team1
    if (p.role === 'back') { p.x = s * serveSide * 1.5 * (p.team === server ? 1 : 2.2); p.y = s * (HL + (p.team === server ? 0.4 : 0.6)); }
    else { p.x = -s * serveSide * 2.5; p.y = s * 3.5; }
    p.tipTry = p.reachTry = -1; p.hx = p.x; p.hy = p.y; p.cool = 0; p.mvx = p.mvy = 0; p.netRush = false;
  }
  if (mode === 'singles') {
    const r = players.find(p => p.team !== server);
    r.x = sideSign(r.team) * serveSide * 2.5;
  }
  const sp = servingPlayer();
  ball = { x: sp.x, y: sp.y, z: 1.0, vx: 0, vy: 0, vz: 0, live: false };
  bounces = 0; isServe = true; lastHitter = null; rallyHits = 0;
  state = 'serve'; timer = 0;
  showMsg('', 0);
}

let msgTimer = 0;
function showMsg(t, dur){ msgEl.textContent = t; msgTimer = dur; }

// ---- hitting ----
function launch(fromX, fromY, fromZ, tx, ty, t, top = 0, serving = false){
  // ensure ball clears the net
  const g0 = Math.min(G, spinGravity(top, fromZ, t));
  for (let i = 0; i < 25; i++) {
    const vy = (ty - fromY) / t, vz = (0.0 - fromZ + 0.5 * g0 * t * t) / t;
    const tn = -fromY / vy;
    const zn = fromZ + vz * tn - 0.5 * g0 * tn * tn;
    if (tn <= 0 || tn >= t || zn > NET_H + 0.35) break;
    t *= 1.07;
  }
  const g = serving ? G + .4 * top : spinGravity(top, fromZ, t);
  return { vx: (tx - fromX) / t, vy: (ty - fromY) / t, vz: (0.5 * g * t * t - fromZ) / t, g, top, side: 0 };
}
function hit(p, reach = 1.5){
  const s = sideSign(p.team); // opponent court is y with sign -s
  let tx, ty, t, lob = false, power = false, drop = false, slice = false;
  const contact = Math.hypot(ball.x - p.x, ball.y - p.y);
  let jam = Math.max(0, (0.45 - contact) / 0.45); // 近すぎて詰まった度合い
  const vsSmash = !!ball.smash;
  const isSmash = ball.z > 2.9; // 2.5m未満の高めの球はハイボレーにする
  const isVolley = !isSmash && bounces === 0 && Math.abs(p.y) < 8;
  const side = sideOf(p, ball.x);
  const isAirK = !isSmash && !isVolley && p.akPlanned && (p.jumpT ?? 9) < 0.8;
  p.akPlanned = false;
  const bodyVolley = isVolley && Math.abs(ball.x - p.x) < 0.35; // 体の正面に来たボレーはバックボレーでさばく
  p.shot = shotKey(p, isSmash ? 'sm' : isAirK ? (side === 'f' ? 'jk' : 'bjk') : bodyVolley ? 'bvc' : side + (isVolley ? 'v' : 's'));
  const err = [1.6, 1.1, 0.7, 0.5, 0.36][level];
  if (p.isHuman) {
    let aim = 0;
    const I = p.inp || NOINP;
    if (I.left) aim -= 1;
    if (I.right) aim += 1;
    if (I.touch) aim = Math.max(-1, Math.min(1, (I.touch.x - p.x) / 2));
    if (aim === 0) aim = (ball.x - p.x) * 0.8; // natural angle from contact point
    const W = mode === 'doubles' ? DW : SW;
    tx = Math.max(-W + 0.4, Math.min(W - 0.4, aim * (W - 0.8) + (Math.random() - .5) * 0.6));
    ty = -s * (HL - 1.6 - Math.random() * 2.5);
    lob = !!I.lob;
    power = !lob && !!I.power;
    if (power) { tx += (Math.random() - .5) * 1.6; ty -= s * (Math.random() - .3) * 2.2; }
    drop = !lob && !power && !!I.drop;
    slice = !lob && !power && !drop && !!I.slice;
    if (slice) ty = -s * (6.5 + Math.random() * 3.5); // スライスは少し手前に落ちやすい
    if (drop) { ty = -s * (1.3 + Math.random() * 2.2); tx *= 0.7; }
  } else {
    const W = mode === 'doubles' ? DW : SW;
    // aim away from opponents
    const opps = players.filter(o => o.team !== p.team);
    let best = 0, bestScore = -1;
    for (let k = 0; k < 7; k++) {
      const cx = -W + 0.7 + (2 * W - 1.4) * k / 6;
      const d = Math.min(...opps.map(o => Math.abs(o.x - cx)));
      if (d > bestScore) { bestScore = d; best = cx; }
    }
    // Build the point: most balls keep a safe margin, some go for the line.
    const bold = Math.random() < [.2, .25, .32, .38, .45][level] ? 1 : .35 + Math.random() * .4;
    tx = best * bold * [0.5, 0.75, 0.9, 0.94, 0.97][level] + (Math.random() - .5) * err * 2;
    ty = -s * (HL - 1.5 - Math.random() * 4);
    if (p.role === 'front' && Math.abs(p.y) < 5) ty = -s * (4 + Math.random() * 5); // volley angle
    // ダブルス：後衛は時々ストレート（サイドライン沿い）に打って、相手前衛の横を抜く
    if (mode === 'doubles' && p.role === 'back' && Math.random() < 0.3) {
      const sgx = Math.sign(ball.x) || 1;
      tx = sgx * (W - 0.6 - Math.random() * 0.8); ty = -s * (HL - 1.5 - Math.random() * 3);
    }
    // 相手が前に出過ぎたら、時々その頭を越えるロブを打つ
    const netMan = opps.reduce((a, o) => Math.abs(o.y) < Math.abs(a.y) ? o : a, opps[0]);
    const nd = Math.abs(netMan.y);
    const lobChance = nd < 3.5 ? 0.35 : nd < 5.5 ? 0.2 : nd < 7 ? 0.08 : 0.02;
    lob = Math.random() < lobChance && p.role !== 'front';
    if (lob) {
      ty = -s * (HL - 1.2 - Math.random() * 2.5);
      tx = Math.max(-W + 0.8, Math.min(W - 0.8, netMan.x + (netMan.x > 0 ? -1 : 1) * (1 + Math.random() * 2)));
    }
    // small chance of error
    if (Math.random() < [0.16, 0.09, 0.04, 0.025, 0.014][level] * (1.36 - 0.12 * stK(p, 'con'))) { tx *= 1.35; ty *= 1.12; }
  }
  if (isSmash) {
    // スマッシュ：高い打点から叩きつける
    const W = mode === 'doubles' ? DW : SW;
    const opps = players.filter(o => o.team !== p.team);
    tx = (Math.random() - .5) * 2 * (W - 0.8);
    if (!p.isHuman) { const o = opps[0]; tx = o.x > 0 ? -(1 + Math.random() * (W - 1.6)) : 1 + Math.random() * (W - 1.6); }
    else if ((p.inp || NOINP).left) tx = -(W - 1); else if ((p.inp || NOINP).right) tx = W - 1;
    ty = -s * (SL - 1.5 + Math.random() * 4.5);
    lob = false; power = false;
    if (Math.random() < (p.isHuman ? 0.06 : [0.18, 0.1, 0.05, 0.035, 0.022][level])) ty *= 1.5;
  }
  let mishit = false, netMiss = false;
  // ボレー：近くから打たれると反応が間に合わずミスしやすい
  let rush = 0;
  if (bounces === 0 && Math.abs(p.y) < 6.5 && hitFrom) {
    const react = Math.hypot(p.x - hitFrom.x, p.y - hitFrom.y) / Math.max(1, Math.hypot(ball.vx, ball.vy));
    rush = Math.max(0, Math.min(1, (0.75 - react) / 0.45));
  }
  if (isSmash) rush = 0;
  // 近くから打たれた時：60% ふわっとした球 / 20% ネット / 10% ビシッと返す / 10% 大きく詰まる
  let close = '';
  if (rush > 0.25) { const q = Math.random(); close = q < 0.6 ? 'float' : q < 0.8 ? 'net' : q < 0.9 ? 'good' : 'wild'; }
  // 難しい球（近い打ち合い・体の正面・速い球）はミスが出やすい：コースがぶれる／ふわっと浮く／ネットや大きなミス
  if (!close && !isSmash && !lob) {
    const inSpd = Math.hypot(ball.vx, ball.vy);
    let quick = 0;
    if (bounces === 0 && hitFrom) {
      const react = Math.hypot(p.x - hitFrom.x, p.y - hitFrom.y) / Math.max(1, inSpd);
      quick = Math.max(0, Math.min(1, (0.9 - react) / 0.5));
    }
    const lat0 = Math.abs(ball.x - p.x);
    const center = lat0 < 0.35 ? (0.35 - lat0) / 0.35 : 0;
    const fast = Math.max(0, Math.min(1, (inSpd - 21) / 16));
    const slowK = Math.max(0.2, Math.min(1, (inSpd - 8) / 14)); // 緩い球はミスしにくい
    const tired = 1 - (p.stam ?? 1);
    const pressure = Math.min(1, slowK * Math.min(1, Math.max(quick, center * 0.8, fast) + 0.25 * (quick + center + fast - Math.max(quick, center, fast))) + tired * 0.22) * (1 + tired * 0.5) * (1 - 0.35 * clutchK(p)); // 疲れるとミスが増える／追い込まれた時はメンタルで変わる
    const netDuel = isVolley && lastHitter && lastHitter !== p && Math.abs(lastHitter.y) < 6.5 ? 0.11 * (1.3 - 0.1 * stK(p, 'vol')) : 0; // 近い距離のボレー戦は反応が間に合わずミスが出やすい
    if (Math.random() < pressure * 0.5 * (1.36 - 0.12 * stK(p, 'con')) * (slice ? 0.5 : 1) * (isVolley ? 1.3 - 0.1 * stK(p, 'vol') : 1) + netDuel) { // スライスはミスが少ない // ミスの少なさで変わる
      const q = Math.random();
      close = q < 0.45 ? 'ctrl' : q < 0.8 ? 'float' : 'net';
      rush = Math.max(rush, pressure);
    }
  }
  // 近くからのアプローチ（ネットへ詰めてくる強い球）を受けた時：相手が近くて焦り、ミスが出やすい
  if (!close && !isSmash && ball.approach && Math.random() < 0.3 * (1.36 - 0.12 * stK(p, 'con'))) { const q = Math.random(); close = q < 0.45 ? 'ctrl' : q < 0.75 ? 'net' : 'float'; rush = Math.max(rush, 0.6); }
  if (close === 'ctrl') { tx += (Math.random() - .5) * 6 * rush; ty += -s * (Math.random() - .4) * 5 * rush; }
  if ((jam > 0 && Math.random() < (0.15 + jam * 0.45) * Math.max(0.3, Math.min(1.2, (Math.hypot(ball.vx, ball.vy) - 6) / 18)) * (1.36 - 0.12 * stK(p, 'con')) * (slice ? 0.5 : 1)) || close === 'net' || close === 'wild' || (vsSmash && Math.random() < 0.4)) {
    if (close) jam = Math.max(jam, 0.7);
    if (vsSmash) jam = Math.max(jam, 0.9);
    mishit = true; jam = Math.max(jam, rush * 0.8);
    tx += (Math.random() - .5) * 6 * jam + (Math.random() - .5) * 2;
    ty *= 0.45 + Math.random() * 0.95;
    netMiss = close === 'net' || (close !== 'wild' && Math.random() < 0.35);
  }
  let dist = Math.hypot(tx - ball.x, ty - ball.y);
  if (close === 'float') { lob = true; power = false; ty = -s * (4 + Math.random() * 6); tx *= 0.6; }
  let spd = lob ? 11 : (p.isHuman ? (power ? 44 : 25) : [17, 19.5, 23, 25, 27][level]) * (0.9 + 0.04 * stK(p, 'str')); // ストロークの強さ
  if (close === 'float') spd = 8;
  if (mishit) spd *= 0.6;
  // 体の正面より少し横（0.55〜1.2m）で打つと力が伝わる。正面だと弱い球になる
  const lat = Math.abs(ball.x - p.x);
  let pf = lat < 0.3 ? 0.55 : lat < 0.55 ? 0.55 + (lat - 0.3) / 0.25 * 0.45 : 1.0;
  if (lat >= 0.55 && lat <= 1.2) pf = 1.08;
  if (!lob && !isSmash) spd *= pf;
  spd *= 1 + 0.07 * clutchK(p); // メンタルが高いと、負けている時ほど球が強くなる
  if (isVolley && !lob) spd *= 0.79 + 0.03 * stK(p, 'vol'); // ボレーがうまいほど強く鋭い
  if (drop && !isSmash && !mishit) spd = 8.5;
  if (slice && !isSmash && !lob) spd *= 0.72; // スライス：遅めで、弾んだあとは伸びずに低く止まる
  if (slice && !isSmash && !isVolley && !isAirK && !lob) p.shot = side === 'f' ? 'fsl' : 'bsl'; // 上から下へ切るように振る
  // 打点の高さ：低い球は持ち上げるので遅く回転多め、肩の高さは押し込めるので速く平らに
  const lift = isVolley ? Math.max(-1, Math.min(1, (ball.z - 1.25) / .5)) : Math.max(-1, Math.min(1, (ball.z - 1) / .5));
  if (!lob && !drop && !slice && !isSmash && !isAirK) spd *= 1 + (lift > 0 ? .1 : isVolley ? .2 : .1) * lift;
  const weak = pf < 0.8 && !isSmash;
  if (isSmash) spd = (p.isHuman ? 32 : [25, 28, 31, 32, 33][level]) * (mishit ? 0.6 : 1);
  // ギリギリで届いた球：体勢を崩して、ゆるい球で返す
  const stretch = Math.max(0, Math.min(1, (Math.abs(ball.x - p.x) / reach - 0.8) / 0.2)); // 体の横へ大きく外れた球だけ
  // 端で踏ん張れた時は、体が伸びきる手前の球まで、しっかり打ち返せる
  const dug = !isVolley && !isSmash && !isAirK && p.braceHit === rallyHits && (p.braceT ?? 9) < .05 ? p.braceK : 0;
  const lunge = stretch > (dug > .4 ? .55 : .15) && !isSmash && !isAirK;
  if (dug > .4 && !lunge && !lob && !drop && stretch > .15) { spd *= .88; tx *= .85; dist = Math.hypot(tx - ball.x, ty - ball.y); }
  if (lunge) {
    lob = true; power = false; drop = false;
    const W2 = mode === 'doubles' ? DW : SW;
    tx = Math.max(-W2 + 0.8, Math.min(W2 - 0.8, tx * 0.5 + (Math.random() - .5) * 2.5));
    ty = -s * (5 + Math.random() * 5.5);
    dist = Math.hypot(tx - ball.x, ty - ball.y);
    if (dug) p.braceK = 1; // 足を踏ん張ったまま、上体だけ球へ伸ばす
    else { p.lungeT = 0; p.lungeDir = Math.sign((ball.x - p.x) * s) || 1; } // 体を傾ける向き（その人の右=+1）
    if (isVolley) { // ボレーで手を伸ばして何とか当てる：ポヨーンと短く浮く
      p.shot = side === 'f' ? 'fvs' : 'bvs';
      tx = Math.max(-W2 + 0.8, Math.min(W2 - 0.8, ball.x * 0.6 + (Math.random() - .5) * 3));
      ty = -s * (2.5 + Math.random() * 4);
      dist = Math.hypot(tx - ball.x, ty - ball.y);
      p.stretchV = true;
    }
  }
  // ノーバウンドで体から離れた球は、腕を伸ばしてボレー（体を傾けて踏み込む）
  if (isVolley && !lunge && !lob && Math.abs(ball.x - p.x) > 0.6) { p.shot = side === 'f' ? 'fvs' : 'bvs'; p.lungeT = 0; p.lungeDir = Math.sign((ball.x - p.x) * s) || 1; }
  const approachShot = isAirK && (p.fwdRun || 0) > 3; p.fwdRun0 = p.fwdRun || 0;
  if (isAirK && !lob && !drop && !mishit) { spd *= approachShot ? 1.5 : 1.3; ty = -s * (HL - 1.2 - Math.random() * 2); } // 長く走ってきたエアKはさらに強いアプローチショット
  t = dist / spd;
  if (lob) t = Math.max(t, close === 'float' ? 1.4 : lunge ? 1.3 : p.isHuman ? 1.7 : 1.9);
  if (lunge) t = Math.max(t, dist / (8 + Math.random() * 3));
  if (lunge && p.stretchV) { t = Math.max(t, 1.5 + Math.random() * 0.4); p.stretchV = false; } // ギリギリのボレーはふわっと浮いて、相手のチャンスボールに
  const z = Math.max(ball.z, 0.4);
  const top = drop && !isSmash ? SPIN.drop : lob ? SPIN.lob : (SPIN[p.shot] || 0) * (power ? .75 : 1) * (isVolley ? 1 : 1 - .22 * lift);
  const v = launch(ball.x, ball.y, z, tx, ty, t, top);
  Object.assign(ball, v); ball.z = z;
  if (netMiss) ball.vz *= 0.35;
  ball.smash = isSmash && !mishit; ball.curve = 0;
  if (slice && !isSmash && !lob && !mishit) ball.curve = (side === 'f' ? -1 : 1) * s * 1.4; // スライスは少し曲がる（フォアは打った人の左へ、バックは右へ）
  p.fwdRun = 0;
  ball.approach = !lob && !drop && !mishit && !isSmash && (approachShot || (p.fwdRun0 || 0) > 2.5 || (!isVolley && Math.abs(p.y) < 8.5 && spd > 18)); // 前へ詰めながら打った球
  p.volleyAt = isVolley && !lunge ? (z > 1.62 ? 'ハイ' : z < .72 ? 'ロー' : '') : '';
  ball.volley = isVolley; ball.spin = slice && !isSmash ? 'slice' : null;
  techAdd(p, isSmash ? 'smash' : isAirK ? 'airk' : lunge ? (p.shot === 'fvs' || p.shot === 'bvs' ? 'stretchV' : 'reach') : drop ? 'drop' : lob ? 'lob' : slice ? 'slice' : isVolley ? 'volley' : power ? 'power' : 'stroke');
  if (approachShot && !mishit) techAdd(p, 'approach');
  p.tag = approachShot && !mishit ? 'アプローチ！' : lunge ? (p.shot === 'fvs' || p.shot === 'bvs' ? 'なんとか…！' : 'ギリギリ…') : slice && !isSmash ? (p.shot === 'fsl' || p.shot === 'bsl' ? '' : 'スライス') : close === 'ctrl' ? 'ブレた！' : drop && !isSmash ? 'ドロップ' : close === 'float' ? 'ふわっ…' : close === 'good' ? 'ナイス反応！' : mishit ? '詰まった！' : weak ? '正面…' : power ? '強打！' : dug > .5 && !lob && Math.abs(ball.x) > 2.7 ? '踏ん張り！' : '';
  p.compact = isServe && !lob && !power && !drop && !slice && /^(f|b)s/.test(p.shot || ''); // サーブリターン（ボタンなし）はコンパクトに振る
  if ((p.braceT ?? 9) < .05) p.braceT = 0;
  lastHitter = p; bounces = 0; isServe = false; rallyHits++; p.stam = Math.max(0.05, (p.stam ?? 1) - (0.006 + 0.0012 * Math.min(10, rallyHits)) * (1.36 - 0.09 * ((p.char && p.char.sta) || 3)) * (p.staMul || 1)); // 打つたびに少し疲れる（ラリーが長いほど）
  hitFrom = { x: ball.x, y: ball.y };
  p.prepType = p.prepType && p.prepType === p.shot ? p.prepType : p.shot;
  p.fromPose = tennisView.swingStart(p);
  p.swing = 0.25; p.st = 0; p.prep = 0; p.serveSwing = false; p.hitPt = tennisView.impact(ball); // ラケットを打点へ寄せる
  if (!p.isHuman && mode === 'singles' && p.char && !lob && Math.random() < stK(p, 'net') * 0.08) p.netRush = true; // 前に出やすい選手は打ったあとネットへ
  playHit(isSmash ? 1.35 : power || isAirK ? 1.2 : lob || drop || mishit ? .55 : isVolley ? .8 : .85 + Math.min(.25, spd / 130), ball, isSmash ? 'serve' : isVolley ? 'volley' : slice || drop ? 'slice' : '');
  p.label = 0.9;
  for (const q of players) q.cool = 0;
  p.cool = 0.4;
}
function serve(p){
  const s = sideSign(p.team);
  // target: diagonal service box on opponent side
  const boxX = -s * serveSide; // opposite side across
  const W = SW;
  let tx = boxX * (0.6 + Math.random() * (W - 1.2));
  let ty = -s * (SL - 0.7 - Math.random() * 2.2);
  // サーブは内側（センター方向）へ曲がる。内側の矢印を押すと大きく曲がる
  let curveAmt = 2.2, sv = 30;
  const kind = p.serveKind || (p.isHuman ? null : ['flat', 'slice', 'kick'][Math.floor(Math.random() * 3)]);
  if (kind) techAdd(p, kind + 'Serve');
  // サーブの3種類：フラット＝いちばん速いが入りにくい／スライス＝大きく曲がり遅いがよく入る／キック＝山なりでよく跳ねる
  if (kind === 'flat') { curveAmt = 0.4; sv = 41; }        // フラット：速く、ほぼまっすぐ
  else if (kind === 'slice') { curveAmt = 7; sv = 25; }    // スライス：遅めで大きく内側に曲がる
  else if (kind === 'kick') { curveAmt = -1.6; sv = 21; }  // キック：山なりで、弾んでから高く跳ねて外へ逃げる
  p.serveKind = null;
  if (p.isHuman) {
    const L = (p.inp || NOINP).left, Rk = (p.inp || NOINP).right;
    const inward = (boxX > 0 && L) || (boxX < 0 && Rk);
    const outward = (boxX > 0 && Rk) || (boxX < 0 && L);
    if (inward) { curveAmt = Math.max(curveAmt, 6); tx = boxX * (W * 0.55); }
    else if (outward) tx = boxX * (W - 0.5);
  }
  // 入る確率：フラットは入りにくく（約2倍）、スライスはよく入る（約3分の1）
  const faultMul = (kind === 'flat' ? 1.9 : kind === 'slice' ? 0.35 : kind === 'kick' ? 0.7 : 1) * (1 + (stK(p, 'srv') - 3) * 0.08) * (1.24 - 0.08 * stK(p, 'con'));
  sv *= 0.88 + 0.06 * stK(p, 'srv'); // サーブの強さ
  if (Math.random() < (p.isHuman ? 0.12 : [0.3, 0.2, 0.12, 0.09, 0.07][level]) * faultMul) ty -= s * (0.7 + Math.random() * 0.6);
  const ax = -Math.sign(boxX) * curveAmt;
  ball.z = serveContactZ(p);
  const dist = Math.hypot(tx - ball.x, ty - ball.y);
  const top = SPIN[kind] ?? 4;
  let v = launch(ball.x, ball.y, ball.z, tx, ty, dist / sv, top, true);
  { const tf = (v.vz + Math.sqrt(v.vz * v.vz + 2 * v.g * ball.z)) / v.g; // 着地までの時間
    v = launch(ball.x, ball.y, ball.z, tx - 0.5 * ax * tf * tf, ty, dist / sv, top, true); }
  Object.assign(ball, v);
  // Side spin bites when it lands: a slice skids on, a kick jumps back the other way.
  ball.side = kind === 'kick' ? -Math.sign(ax) * 3 : kind === 'slice' ? Math.sign(ax) * 1.5 : 0;
  ball.curve = ax;
  ball.live = true; lastHitter = p; hitFrom = { x: p.x, y: p.y }; bounces = 0; isServe = true;
  p.swing = 0.3; p.cool = 0.5; p.shot = 'sm'; p.prepType = 'sm'; p.fromPose = tennisView.servePose(); p.st = 0; p.prep = 0; p.hitPt = tennisView.serveImpact(ball); ball.smash = false; ball.volley = false; p.serveSwing = true; playHit(kind === 'flat' ? 1.35 : 1.1, ball, 'serve'); ball.spin = kind === 'kick' ? 'kick' : kind === 'slice' ? 'slice' : null; p.label = 1.1; p.tag = kind === 'flat' ? 'フラットサーブ' : kind === 'slice' ? 'スライスサーブ' : kind === 'kick' ? 'キックサーブ' : 'サーブ'; p.jumpT = 0; p.jumpAmp = 0.22;
  state = 'rally'; showMsg('', 0);
}

// ---- point resolution ----
const TECH_NAME = { stroke: 'ストローク', power: '強打', slice: 'スライス', lob: 'ロブ', drop: 'ドロップ', volley: 'ボレー', smash: 'スマッシュ', airk: 'エアK', approach: 'アプローチ', reach: 'ギリギリ返球', stretchV: 'ギリギリボレー', flatServe: 'フラットサーブ', sliceServe: 'スライスサーブ', kickServe: 'キックサーブ', ace: 'サービスエース' };
let replay = null, rpBuf = []; // スロー再生：直前の様子を記録しておき、いい点が入ったらアップでゆっくり見せる
const RP_KEYS = ['x', 'y', 'vxs', 'vys', 'walk', 'mv', 'st', 'shot', 'prep', 'prepType', 'jumpT', 'jumpAmp', 'serveSwing', 'lungeT', 'lungeDir', 'fallT', 'fromPose', 'label', 'tag', 'hitPt', 'serveForm', 'volleyAt', 'braceT', 'braceK', 'braceDir', 'braceStop'];
function rpRecord(dt){
  if (online || !ball || !(state === 'rally' || state === 'serve' || state === 'dead')) return;
  rpBuf.push({ dt, b: [ball.x, ball.y, ball.z], ps: players.map(p => RP_KEYS.map(k => p[k])) }); if (rpBuf.length > 520) rpBuf.shift();
}
function rpStart(){
  let tt = 0, i = rpBuf.length; while (i > 0 && tt < 1.7) { i--; tt += rpBuf[i].dt; }
  const frames = rpBuf.slice(i); if (frames.length < 40) return;
  replay = { frames, t: 0, wait: 0.7, len: tt, live: null }; rpBuf = [];
}
let rec = null; // { won: 自分の取った点, lost: 取られた点, tech: Set }
function techAdd(p, k){ if (rec && p && p.isHuman && !online) rec.tech.add(k); }
function pointTo(team, reason){
  if (state === 'dead') return;
  const winner = lastHitter && lastHitter.team === team; // 相手のミスではない、決めた得点
  // ラリーの長さと決まり方で、観客の沸き方が変わる
  const thrill = Math.min(1, .2 + .05 * Math.min(12, rallyHits) + (winner ? .22 : 0) + (winner && ball.smash ? .12 : 0) + (Math.min(...score.pts) >= 3 ? .1 : 0));
  tennisView.cheer(gtime, winner && /エース$/.test(reason) ? 'ACE!' : winner && reason === 'ツーバウンド' ? 'GREAT SHOT!' : '', thrill); // 点が入ったら観客が少し揺れ、看板が光る
  const goodPt = !online && team === myTeam() && lastHitter && lastHitter.team === team && (reason === 'サービスエース' || reason === 'ツーバウンド' || reason === 'エース'); // 自分たちのウィナー（相手のミスでの得点は除く）
  if (rec && !online) { if (team === myTeam()) { rec.won++; if (reason === 'サービスエース') rec.tech.add('ace'); } else rec.lost++; }
  state = 'dead'; timer = 1.6; ball.live = false;
  playCrowd(team === myTeam(), thrill, !winner); if (goodPt) setTimeout(() => { if (state === 'dead' && (score.pts[0] + score.pts[1]) > 0 && !replay) rpStart(); }, 0); showMsg(reason + '\n' + teamName(team) + 'のポイント' + (team === myTeam() ? '！' : ''), 1.6);
  score.pts[team]++;
  const [a, b] = score.pts;
  if ((a >= 4 || b >= 4) && Math.abs(a - b) >= 2) {
    const w = a > b ? 0 : 1;
    score.games[w]++; score.pts = [0, 0]; server = 1 - server;
    for (const q of players) q.stam = Math.min(1, (q.stam ?? 1) + 0.07); // ゲームの合間に少し休める
    if (!score.sets) score.sets = [0, 0];
    const G = online ? 6 : gamesPerSet, g = score.games[w], o = score.games[1 - w];
    if (G === 1 ? g >= 1 : (g >= G && (g - o >= 2 || g > G))) {
      score.sets[w]++; (score.hist = score.hist || []).push(score.games.slice()); const done = score.sets[w] >= SETS_TO_WIN;
      const setNo = score.sets[0] + score.sets[1];
      if (done) {
        state = 'over'; timer = 0;
        const [s0, s1] = score.sets;
        if (online) showMsg((w === myTeam() ? `🏆 ${teamName(myTeam())}の勝ち！` : `${teamName(w)}の勝ち…`) + `  セット ${s0}-${s1}\nクリック/タップでメニュー`, 999);
        else { showMsg('ゲームセット', 1.2); const won = w === myTeam(); const mad = !won && human && Math.random() < 0.05; if (mad) { human.throwT = 0; human.shot = 'sm'; human.st = 0; human.fromPose = tennisView.backPose('sm'); human.tag = 'くそっ！'; human.label = 2; } setTimeout(() => { if (state === 'over') { msgEl.textContent = ''; matchOver(won); } }, mad ? 2800 : 1200); }
        return;
      }
      score.games = [0, 0];
      if (!gameCard('SET', `${teamName(w)} が第${setNo}セットを獲得`, `セット ${score.sets[myTeam()]} - ${score.sets[1 - myTeam()]}`, w === myTeam())) showMsg(`${teamName(w)}が第${setNo}セットを取りました（セット ${score.sets[myTeam()]}-${score.sets[1 - myTeam()]}）`, 2.2); else timer = 2.9;
      return;
    }
    if (!gameCard('GAME', `${teamName(w)} がゲームを獲得`, `ゲーム ${score.games[myTeam()]} - ${score.games[1 - myTeam()]}`, w === myTeam())) showMsg(teamName(w) + 'がゲームを取りました', 1.6); else timer = 2.9;
  }
}
function fault(reason){
  state = 'dead'; ball.live = false; timer = 1.2;
  faults++;
  if (faults >= 2) { faults = 0; state = 'rally'; pointTo(1 - server, 'ダブルフォルト'); return; }
  showMsg('フォルト（' + reason + '）', 1.2);
  pendingSecondServe = true;
}
let pendingSecondServe = false, hitFrom = null, tossing = false, serveQueued = false, tossT = 0, tossTc = 1.4;
// Scale the reach with the player, keeping the racket length fixed.
function serveContactZ(p){
  return .61+2.12*((p.char?.h||1.8)/1.8)-(p.serveForm==='slice'?.07:p.serveForm==='kick'?.04:0);
}
const FALL_T = 1.85; // 転んでから立ち上がるまでの時間
// トス前は手のひらに乗せ、離した位置から放物線で打点まで運ぶ。
const RELEASE_AT = .31, TOSS_APEX = 3.22;
let tossPath;
// トスの位置（右、前）：フラット＝少し前、スライス＝右前、キック＝頭の上で少し後ろ
const SERVE_TOSS={flat:[.18,.26],slice:[.45,.33],kick:[-.13,-.03]};
function beginToss(p, kind){
  const off=SERVE_TOSS[kind]||[.22,.28];
  p.serveForm=SERVE_TOSS[kind]?kind:'flat';
  const s=sideSign(p.team);
  tossing=true; tossT=0; tossTc=1.28;
  tossPath={x:p.x+s*off[0]*(p.lefty?-1:1), y:p.y-s*off[1]};
  ball.vx=ball.vy=ball.vz=0;
}
function advanceToss(p, dt){
  const path=tossPath;
  tossT+=dt;
  if(!path.release){
    if(p.lhW){
      ball.x=p.lhW[0]; ball.y=p.lhW[1]; ball.z=p.lhW[2]+.01;
    }
    if(tossT<RELEASE_AT)return false;
    const vz=Math.sqrt(2*G*Math.max(.1,TOSS_APEX-ball.z));
    const duration=vz/G+Math.sqrt(2*(TOSS_APEX-serveContactZ(p))/G);
    tossTc=RELEASE_AT+duration;
    path.release={x:ball.x,y:ball.y,z:ball.z,vz};
    ball.vx=(path.x-ball.x)/duration; ball.vy=(path.y-ball.y)/duration;
  }
  // Use the nearest frame for contact, sampling the exact end of the toss.
  if(tossTc-tossT<=dt*.5)tossT=tossTc;
  const r=path.release, t=Math.min(tossT,tossTc)-RELEASE_AT;
  ball.x=r.x+ball.vx*t; ball.y=r.y+ball.vy*t;
  ball.z=r.z+r.vz*t-G*t*t/2; ball.vz=r.vz-G*t;
  return tossT>=tossTc;
}
const DRIB = 1.5; // ボールつきの時間（0.5秒×3回）
// ボールつきのリズム：3回ついて少し間をあけ（ボールを持って止まる）、また3回…をくり返す
const DRIB_CYCLE = DRIB + 0.8;
function dribblePause(t){ return (t % DRIB_CYCLE) >= DRIB; }
function dribbleQ(t){ const c = t % DRIB_CYCLE; if (c >= DRIB) return 1; const f = (c % 0.5) / 0.5; const u = 1 - Math.abs(2 * f - 1); return 1 - u * u; } // 1=手元, 0=地面。手元ではゆっくり、地面で跳ねる瞬間がいちばん速い

function inCourt(x, y, team){ // does (x,y) lie in team's court half?
  const W = mode === 'doubles' ? DW : SW;
  return Math.abs(x) <= W + 0.05 && sideSign(team) * y >= 0 && Math.abs(y) <= HL + 0.05;
}
function inServiceBox(x, y, recvTeam){
  const s = sideSign(recvTeam);
  const boxSign = -sideSign(server) * serveSide; // x-sign of target box
  return s * y >= 0 && s * y <= SL + 0.05 && x * boxSign >= -0.05 && Math.abs(x) <= SW + 0.05;
}

// Time to the same reach circle used by the automatic return.
function returnRadius(p){
  let r=p.isHuman?1.5:[1,1.25,1.45,1.55,1.62][level];
  if(!bounces) r*=ball.z>2.9?.82:1.12;
  return r;
}
