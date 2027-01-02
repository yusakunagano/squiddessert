// ---- update ----
function predictAtY(yLine){
  if (Math.abs(ball.vy) < 0.01) return ball.x;
  const t = (yLine - ball.y) / ball.vy;
  return t > 0 ? ball.x + ball.vx * t : ball.x;
}
// 加速度つきの移動：走り出しはゆっくり加速し、止まるときは素早く減速する
const ACC = 14, DEC = 18;
function accelerate(p, dvx, dvy, dt){
  p.mvx = p.mvx || 0; p.mvy = p.mvy || 0;
  const plant = bracePlant(p), kick = bracePush(p); // 踏ん張っている間は体を止め、打った後は強く蹴り返す
  dvx *= 1 - plant; dvy *= 1 - .8 * plant;
  const stm = p.stam ?? 1, fat = 1 - stm; dvx *= 1 - 0.14 * fat; dvy *= 1 - 0.14 * fat; dt *= 1 - 0.3 * fat; // 疲れると足が遅く、動き出しも鈍い
  const ex = dvx - p.mvx, ey = dvy - p.mvy, e = Math.hypot(ex, ey);
  if (e > 1e-6) {
    const speedingUp = Math.hypot(dvx, dvy) > Math.hypot(p.mvx, p.mvy) && (dvx * p.mvx + dvy * p.mvy) >= 0;
    const lim = (speedingUp ? ACC * (1 + .75 * kick) : DEC * (1 + .25 * plant + .3 * kick)) * dt, k = Math.min(1, lim / e);
    p.mvx += ex * k; p.mvy += ey * k;
  }
  p.x += p.mvx * dt; p.y += p.mvy * dt;
}
// ---- 端で踏ん張って打つ ----
// 左右に振られて走ってきた時、打つ直前に外側の足を踏み込んで体を止める。
// braceT = 打点までの時間（打つ前は−）、braceK = 踏ん張りの強さ 0〜1、braceDir = 踏み込む向き（コートの x）
const BRACE_AT = .32, BRACE_END = .62;
const ease01 = v => { v = Math.max(0, Math.min(1, v)); return v * v * (3 - 2 * v); };
function braced(p){ return (p.braceT ?? 9) < BRACE_END ? p.braceK || 0 : 0; }
function bracePlant(p){
  const k = braced(p), t = p.braceT; if (!k) return 0;
  return (t < 0 ? (p.braceStop ? 1 : 0) : 1 - ease01((t - .10) / .10)) * Math.min(1, .35 + .65 * k);
}
function bracePush(p){
  const k = braced(p), t = p.braceT; if (!k || t < .1) return 0;
  return k * ease01((t - .1) / .06) * (1 - ease01((t - .42) / .2));
}
function readBrace(p, dt){
  if ((p.braceT ?? 9) < 9) p.braceT = Math.min(9, p.braceT + dt);
  const coming = state === 'rally' && ball && bounces === 1 && lastHitter && lastHitter.team !== p.team && p.st > .5 && !ball.rolling;
  if (!coming) { if (p.braceT < 0) p.braceT = 9; return; }
  const T = contactIn(p);
  if (p.braceT < 0) { // 打点までの時間は、減速に合わせて読み直す
    if (T !== null && T < BRACE_AT + .1) p.braceT = Math.min(p.braceT + dt * .5, Math.max(p.braceT - dt, -T));
  } else if (T === null || T > BRACE_AT || T < .05 || p.braceHit === rallyHits || p.akPlanned || (p.jumpT ?? 9) < .9 || (p.fallT ?? 9) < FALL_T || Math.abs(p.y) < 5) return;
  const t = T ?? 0, bx = ball.x + ball.vx * t, side = p.braceT < 0 ? p.braceDir : Math.sign(bx - p.x) || 1;
  const v = (p.mvx || 0) * side, room = (bx - p.x) * side, stop = v > 0 ? v * v / (2 * DEC * 1.2) : 0;
  if (!(p.braceT < 0)) {
    const height = ball.z + ball.vz * t - flightG(ball) * t * t / 2, across = Math.abs(p.mvx || 0) / Math.max(.6, Math.hypot(p.mvx || 0, p.mvy || 0));
    if (height > 2 || height < .1 || room < .15) return;
    const edge = ease01((Math.abs(p.x) - .8) / 2.4), fast = ease01((v - 1.3 + .5 * edge) / (2.2 - .7 * edge)) * ease01((across - .45) / .35), far = ease01((room - Math.max(0, v) * t * .6 - .95 + .1 * edge) / .4);
    const k = Math.max(fast * (.72 + .28 * edge), far * .85);
    if (k < .22) return;
    p.braceHit = rallyHits; p.braceT = -t; p.braceK = k; p.braceDir = side; p.braceStop = false;
  }
  // 体が止まる位置からラケットが楽に届くなら、もう止まり始める。まだ遠ければ走り続ける
  const left = room - stop, reach = returnRadius(p);
  if (left < .92 || (t < .13 && left < .76 * reach)) p.braceStop = true;
}
function movePlayer(p, tx, ty, dt, spd){
  const dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy);
  if (d < 0.05) { accelerate(p, 0, 0, dt); return; }
  const v = Math.min(spd, Math.sqrt(2 * DEC * 0.8 * d));
  accelerate(p, dx / d * v, dy / d * v, dt);
}
function clampSide(p){
  const s = sideSign(p.team);
  if (s * p.y < 0.6) p.y = s * 0.6;
  p.y = Math.max(-HL - 4, Math.min(HL + 4, p.y));
  p.x = Math.max(-DW - 2.2, Math.min(DW + 2.2, p.x));
  p.y = Math.max(-HL - 3.6, Math.min(p.y, HL + 3.6));
}

let gtime = 0;
function update(dt){
  gtime += dt;
  if (msgTimer > 0 && msgTimer < 900) { msgTimer -= dt; if (msgTimer <= 0 && state !== 'serve') msgEl.textContent = ''; }
  if (state === 'menu' || state === 'over') { if (state === 'over' && serveRequest && online) { serveRequest = false; if (online) netClose(); state = 'menu'; menu.classList.remove('hidden'); msgEl.textContent = ''; } serveRequest = false; return; }

  for (const p of players) readBrace(p, dt);
  // 人が操作する選手（この端末の自分＋オンラインの仲間・相手）
  if (human) { human.inp = toWorldInput(localInput(), human.team, touch); if (serveRequest) human.serveReq = true; }
  const hs0 = 4.25;
  for (const hp of players) {
    if (!hp.isHuman) continue;
    if ((hp.fallT ?? 9) < FALL_T) { accelerate(hp, 0, 0, dt); continue; } // 転んでいる間は動けない
    const I = hp.inp || NOINP, mx = I.mx, my = I.my, sg = sideSign(hp.team), hs = hs0 * (0.85 + 0.05 * stK(hp, 'spd')); // 足の速さ
    if (state === 'serve' && servingPlayer() === hp) {
      hp.x += mx * hs * dt * 0.5;
      const lim = sg * serveSide > 0 ? [0.3, SW] : [-SW, -0.3];
      hp.x = Math.max(lim[0], Math.min(lim[1], hp.x)); hp.y = sg * (HL + 0.4);
    } else if (I.touch) {
      movePlayer(hp, I.touch.x, I.touch.y, dt, hs);
    } else if (mx || my) {
      const l = Math.hypot(mx, my), sc = Math.min(1, l) / l; accelerate(hp, mx * sc * hs, my * sc * hs, dt);
    } else accelerate(hp, 0, 0, dt);
    clampSide(hp);
  }

  for (const p of players) {
    const d = Math.hypot(p.x - (p.px ?? p.x), p.y - (p.py ?? p.y));
    if (d < 0.5 && dt > 0) { p.vxs = (p.vxs || 0) * 0.92 + ((p.x - (p.px ?? p.x)) / dt) * 0.08; p.vys = (p.vys || 0) * 0.92 + ((p.y - (p.py ?? p.y)) / dt) * 0.08; }
    p.px = p.x; p.py = p.y;
    if (d < 0.5) { p.walk = (p.walk || 0) + d * 3.8; p.mv = (p.mv || 0) * 0.9 + (d / dt > 0.5 ? 1 : 0) * 0.1; }
  }
  for (const p of players) {
    if ((p.fallT ?? 9) < FALL_T && (p.fallT ?? 9) + dt >= FALL_T) p.x += sideSign(p.team) * (p.lungeDir || 1) * 1.05 * Math.sin(0.85 * 1.3); // 立ち上がった場所へ
    p.cool -= dt; p.swing -= dt; p.label = (p.label || 0) - dt; p.st = (p.st ?? 9) + dt; p.jumpT = (p.jumpT ?? 9) + dt; p.lungeT = (p.lungeT ?? 9) + dt; p.fallT = (p.fallT ?? 9) + dt;
    { const fv = -(p.vys || 0) * sideSign(p.team); p.fwdRun = fv > 1.2 ? (p.fwdRun || 0) + fv * dt : Math.max(0, (p.fwdRun || 0) - dt * 4); } // 前に長く走った距離
    if (p.jumpT > 0.9) p.akPlanned = false;
    // 打つ前の準備動作（テイクバック）
    let target = 0;
    if (state === 'serve' && p === servingPlayer()) { target = tossing ? 1 : 0; p.prepType = 'sm'; }
    else if (state === 'rally' && lastHitter && lastHitter.team !== p.team && !(isServe && bounces === 0 && false) && p.st > 0.5) {
      const d = Math.hypot(ball.x - p.x, ball.y - p.y);
      const coming = (ball.y - p.y) * ball.vy < 0 || d < 1.6;
      if (coming && d < 14) {
        // 相手が打ったらすぐ肩を入れ、引いたまま動く。全力で追う間は腕を振って走り、近づいてから引く
        const chase = Math.max(0, Math.min(1, (Math.hypot(p.mvx || 0, p.mvy || 0) - 2.6) / 1.6)) * Math.max(0, Math.min(1, (d - 4) / 4));
        target = Math.max(0, Math.min(1, 1 - (d - 2) / 9)) * (1 - .7 * chase);
        // Commit to the side where the ball will arrive, not where it is now.
        const sd = !p.isHuman && p.pickHit === rallyHits && !bounces ? p.pick : sideOf(p, bounces ? ball.x + ball.vx * (contactIn(p) ?? 0) : predictAtY(p.y));
        p.prepType = ball.z > 2.8 && ball.vz < 3 && bounces === 0 ? 'sm' : (bounces === 0 && Math.abs(p.y) < 8 && Math.abs(ball.x - p.x) < 0.35) ? 'bvc' : sd + (bounces === 0 && Math.abs(p.y) < 8 ? 'v' : 's');
        p.prepType = shotKey(p, p.prepType);
        if (p.isHuman && p.inp && p.inp.slice && p.prepType[1] === 's') p.prepType = sd === 'f' ? 'fsl' : 'bsl'; // スライスの構え
        // エアK：バウンド後に肩の高さへ弾んだフォア側の球が良い位置に来たら、跳び上がって打つ
        const lat = Math.abs(ball.x - p.x);
        // 跳んでから少し遅れて（頂点を過ぎたあたりで）打てるよう、ボールが届く約0.4秒前に跳ぶ
        const vc = -((ball.x - p.x) * ball.vx + (ball.y - p.y) * ball.vy) / Math.max(0.1, d), tti = contactIn(p) ?? (d - 1.2) / Math.max(0.5, vc);
        const longRun = (p.fwdRun || 0) > 3; // 前へ長く走ってきた
        const approach = longRun || Math.abs(p.y) < HL - 2.5 || -(p.vys || 0) * sideSign(p.team) > 1.0; // 前に出て打つ（アプローチ）
        if (bounces === 1 && ball.z > (longRun ? 0.85 : approach ? 1.1 : 1.3) && d < 4 && tti < 0.42 && lat > 0.3 && lat < 1.5 && (p.jumpT ?? 9) > 1.2 && p.akDecided !== rallyHits) {
          p.akDecided = rallyHits;
          const akMul = (p.char && p.char.airK) || 1;
          const chance = akMul * (longRun ? (p.isHuman ? 1 : 0.85) : p.isHuman ? (approach ? 0.95 : 0.8) : [0.2, 0.35, 0.5, 0.6, 0.7][level] * (approach ? 1.8 : 1));
          if (Math.random() < chance) { p.jumpT = 0; p.jumpAmp = 0.5; p.akPlanned = true; p.akSide = sd; }
        }
      }
    }
    p.prep = (p.prep || 0) + (target - (p.prep || 0)) * Math.min(1, dt * 10);
    // サーブ：トスの間はトロフィーポーズ（左手を上に伸ばし、ラケットを立てて構える）を保ち、打つ直前にラケットを背中に落とす

  }

  if (state === 'serve') {
    const sp = servingPlayer(), sg = sideSign(sp.team);
    timer += dt;
    aiMove(dt);
    if (!tossing) {
      // サーブ前に左手でボールを地面に3回つく。そのあと横向きに構える
      if (sp.isHuman && sp.serveReq) serveQueued = true;
      // サーブを打つまで、ずっとボールをつき続ける
      const q = dribbleQ(timer);
      if (sp.lhW) { ball.x = sp.lhW[0]; ball.y = sp.lhW[1]; ball.z = 0.06 + Math.max(0, sp.lhW[2] - 0.13) * q; } else { ball.x = sp.x + 0.4 * sg * (sp.lefty ? -1 : 1); ball.y = sp.y - sg * 0.38; ball.z = 0.06 + 0.5 * q; } // 左手の真下でつく
      ball.vx = ball.vy = ball.vz = 0;
      const caught = dribblePause(timer) || (q > 0.9 && ((timer % DRIB_CYCLE) % 0.5) / 0.5 > 0.5); // ボールが手に戻ってきた瞬間だけトスに移る
      if (timer >= 0.5 && caught && (sp.isHuman ? serveQueued : timer > DRIB + 0.5)) {
        serveQueued = false;
        // トス：右肩の少し前へ真上に投げ上げる
        // サーブの種類で、トスの位置とフォームを変える（SERVE_TOSS / SERVE_FORMS）
        if (!sp.isHuman) sp.serveKind = ['flat', 'slice', 'kick'][Math.floor(Math.random() * 3)];
        beginToss(sp,sp.serveKind); showMsg('',0);
      }
    } else if(advanceToss(sp,dt)){
      tossing=false; serve(sp);
    }
    serveRequest = false; for (const q of players) q.serveReq = false;
    return;
  }
  serveRequest = false; for (const q of players) q.serveReq = false;

  if (state === 'dead') {
    timer -= dt;
    stepBall(dt, true);
    aiMove(dt);
    if (timer <= 0) {
      if (pendingSecondServe) { pendingSecondServe = false; const keep = faults; newPoint(); faults = keep; showMsg('', 0); }
      else { faults = 0; newPoint(); }
    }
    return;
  }

  // rally
  aiMove(dt);
  stepBall(dt, false);
  if (state !== 'rally') return;

  if(ball.frameDrop)return;
  // A clean return by either doubles partner takes priority over a frame touch.
  let edge=null;
  for (const p of players) {
    if (p.cool > 0 || lastHitter === null) continue;
    if (lastHitter.team === p.team) continue;
    if (isServe && bounces === 0) continue; // must let serve bounce
    if (sideSign(p.team) * ball.y < 0) continue;
    const reach = returnRadius(p); // ボレーは横に踏み込んで手を伸ばせば届く（ギリギリだと浮いたチャンスボールになる）
    const d = Math.hypot(ball.x - p.x, ball.y - p.y);
    if (d < reach * (ball.smash ? 0.95 : 1) && ball.z < 3.55 && !(contactIn(p) > dt * .5)) { hit(p, reach); return; } // スマッシュは少し高い球・遠い球まで届く
    // Predict closest approach before the ball passes the player's shoulder.
    const dx=ball.x-p.x,dy=ball.y-p.y;
    const vx=ball.vx-(p.vxs||0),vy=ball.vy-(p.vys||0);
    const until=-(dx*vx+dy*vy)/Math.max(.01,vx*vx+vy*vy);
    const gap=Math.hypot(dx+vx*until,dy+vy*until)-reach;
    const z=ball.z+ball.vz*until-flightG(ball)*until*until/2;
    if(until< -dt || until>.18 || z<.08 || z>2.35 || gap<0 || gap>.55)continue;
    if(p.reachTry!==rallyHits){
      p.reachTry=rallyHits;
      stretchForBall(p,{x:ball.x+ball.vx*until,y:ball.y+ball.vy*until,z},Math.max(0,until),reach-.1);
    }
    if(until>dt*.5 || ball.smash || p.tipTry===rallyHits || d>reach+.135)continue;
    p.tipTry=rallyHits;
    if(!edge||gap<edge.gap)edge={p,reach,gap};
  }
  if(edge){
    if(edge.gap<.045)tipHit(edge.p,edge.reach);
    else frameTouch(edge.p);
  }
}

function stepBall(dt, dead){
  if(ball.frameDrop){
    if(stepFrameDrop(ball,dt) && !dead){
      playBounce(4, ball);
      pointTo(1-lastHitter.team,'フレーム');
    }
    return;
  }
  const prevY = ball.y;
  ball.x += ball.vx * dt; ball.y += ball.vy * dt;
  ball.vz -= flightG(ball) * dt; ball.z += ball.vz * dt;
  if (ball.curve && bounces === 0) ball.vx += ball.curve * dt;
  if (!dead && !lastHitter) return;
  if (dead) { const loud = ball.z <= 0 && ball.vz < -1.2 ? -ball.vz * 1.6 : 0; looseBall(ball, dt); if (loud) playBounce(loud, ball); return; }
  // net
  if (prevY * ball.y < 0 || ball.y === 0) {
    if (ball.z < NET_H && Math.abs(ball.x) < DW + 0.9) {
      ball.vy *= -0.08; ball.vx *= 0.2; ball.vz *= .3; ball.g = G; ball.top = 0; ball.curve = 0;
      ball.y = Math.sign(prevY) * 0.05;
      if (isServe) fault('ネット'); else pointTo(1 - lastHitter.team, 'ネット');
      return;
    }
  }
  if (ball.z <= 0) {
    ball.z = 0;
    playBounce(Math.hypot(ball.vz, .4 * Math.hypot(ball.vx, ball.vy)), ball);
    bounceBall(ball, SURF[surf]); ball.spin = null;
    bounces++;
    const opp = 1 - lastHitter.team;
    if (bounces === 1) {
      if (isServe) { if (!inServiceBox(ball.x, ball.y, opp)) { fault('アウト'); return; } }
      else if (!inCourt(ball.x, ball.y, opp)) { pointTo(opp, 'アウト'); return; }
    } else if (bounces >= 2) {
      pointTo(lastHitter.team, isServe && rallyHits === 0 ? 'サービスエース' : 'ツーバウンド');
      return;
    }
  }
  if (Math.abs(ball.y) > HL + 8 || Math.abs(ball.x) > 12 || ball.z < WALL_Z && (Math.abs(ball.y) > WALL_Y || Math.abs(ball.x) > WALL_X)) {
    if (bounces === 0) { if (isServe) fault('アウト'); else pointTo(1 - lastHitter.team, 'アウト'); }
    else pointTo(lastHitter.team, 'エース');
  }
}

// Stand beside the line of the ball, not on it, so there is room to swing.
// Prefer the forehand, and keep the choice until the next shot.
function besideBall(p, x, gap){
  const fh = sideSign(p.team) * (p.lefty ? -1 : 1);
  const fore = x - fh * gap, back = x + fh * gap * .92;
  if (p.pickHit !== rallyHits) { p.pickHit = rallyHits; p.takeAt = .98 + (Math.random() - .42) * .5; p.pick = Math.abs(fore - p.x) < Math.abs(back - p.x) + .5 ? 'f' : 'b'; }
  else if (Math.abs((p.pick === 'f' ? fore : back) - p.x) > Math.abs((p.pick === 'f' ? back : fore) - p.x) + 1) p.pick = p.pick === 'f' ? 'b' : 'f';
  return p.pick === 'f' ? fore : back;
}
// Choose where on the bounced ball's path to hit it. Waist height is best, but
// run wider or deeper when the comfortable spot cannot be reached in time.
function meetBall(p, b, wait, speed, gap){
  const s = sideSign(p.team), air = (b.vz + Math.sqrt(b.vz * b.vz + 2 * G * b.z)) / G;
  let best = null, least = 1e9;
  for (let k = 0; k <= 14; k++) {
    const t = air * .94 * k / 14, z = b.z + b.vz * t - G * t * t / 2;
    const x = b.x + b.vx * t, y = b.y + b.vy * t;
    if (k && (s * y > HL + 3.2 || Math.abs(x) > DW + 2.6)) break;
    const tx = besideBall(p, x, gap), ty = y + s * .5;
    const run = Math.max(0, Math.hypot(tx - p.x, ty - p.y) - .3) / speed + .16;
    const cost = Math.abs(z - p.takeAt) + 5 * Math.max(0, run - wait - t) + .45 * Math.max(0, s * y - HL - 1.2);
    if (cost < least) { least = cost; best = { x: tx, y: ty }; }
  }
  return best;
}

// The receiver pauses in a split step as the other side strikes the ball,
// reads the shot, and only then pushes off.
function splitting(p){
  if (state !== 'rally' || !lastHitter) return false;
  if (lastHitter.team !== p.team) return (lastHitter.st ?? 9) < [.19, .16, .13, .11, .1][level];
  return players.some(o => { if (o.team === p.team) return false; const t = contactIn(o); return t !== null && t < .1; });
}

function aiMove(dt){
  const spdAI = SPEED[level];
  for (const p of players) {
    if (p.isHuman) continue;
    const s = sideSign(p.team);
    let tx = p.hx, ty = p.hy;
    const incoming = state === 'rally' && lastHitter && lastHitter.team !== p.team;
    if (state === 'serve') {
      if (p === servingPlayer()) continue;
      tx = p.hx; ty = p.hy;
    } else if (incoming) {
      const mates = players.filter(q => q.team === p.team);
      // home line
      const lineY = (p.role === 'front' || p.netRush) ? s * 3.2 : s * (HL + 0.9);
      if (p.role === 'front' || p.netRush) {
        tx = besideBall(p, predictAtY(lineY), .55); ty = lineY;
        // if lob over head, retreat
        if (ball.vz > 6) ty = s * 6;
      } else {
        const bp = bounces ? ball : afterBounce();
        if (s * bp.y > 0) {
          const at = meetBall(p, bounces ? ball : { ...bp, z: 0 }, bounces ? 0 : bp.t, spdAI * (.85 + .05 * stK(p, 'spd')), [.6, .68, .76, .8, .82][level]);
          tx = at.x; ty = at.y;
        } else { tx = predictAtY(lineY); ty = lineY; }
        // in doubles, back leaves volleys within partner's reach
        const front = mates.find(q => q !== p && q.role === 'front');
        if (front && bounces === 0 && Math.abs(predictAtY(front.y) - front.x) < 1.0 && ball.vz < 4) { tx = p.hx * 0.3 + tx * 0.7; }
      }
    } else {
      // recover to formation, shading toward ball
      const bx = ball.x * 0.4;
      if (p.role === 'front' || p.netRush) { tx = bx * 0.8; ty = s * 3.5; }
      else { tx = bx; ty = s * (HL + 0.9); }
      if (mode === 'doubles' && p.role === 'back') tx = bx * 0.6;
      // 守る位置に着いたら、ボールの動きに合わせてじりじり動かず、その場で足踏みして待つ
      const off = Math.hypot(tx - p.x, ty - p.y);
      p.onSpot = state === 'rally' && off < (p.onSpot ? .6 : .22);
      if (p.onSpot) { tx = p.x; ty = p.y; }
    }
    if ((p.fallT ?? 9) < FALL_T) { accelerate(p, 0, 0, dt); clampSide(p); continue; }
    if (splitting(p)) { accelerate(p, (p.mvx || 0) * .55, (p.mvy || 0) * .55, dt); clampSide(p); continue; }
    movePlayer(p, tx, ty, dt, spdAI * (0.85 + 0.05 * stK(p, 'spd')));
    clampSide(p);
  }
}
