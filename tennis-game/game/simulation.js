// ---- update ----
function predictAtY(yLine){
  if (Math.abs(ball.vy) < 0.01) return ball.x;
  const t = (yLine - ball.y) / ball.vy;
  return t > 0 ? ball.x + ball.vx * t : ball.x;
}
function bouncePoint(){
  // solve z(t)=0
  const a = -0.5 * G, b = ball.vz, c = ball.z;
  const t = (-b - Math.sqrt(b * b - 4 * a * c)) / (2 * a);
  return { x: ball.x + ball.vx * t, y: ball.y + ball.vy * t, t };
}
// The preview uses a private copy of the ball, so the same court and spin
// response can be used to prepare the feet before a short ball bounces.
function rebound(b){
  const S=SURF[surf], kick=b.spin==='kick', slice=b.spin==='slice';
  if(kick){
    const apex=1.82*S.kick;
    b.vz=Math.min(-b.vz*.77*Math.sqrt(S.kick),Math.sqrt(2*G*apex));
  }else b.vz*=-(slice?.42:.62)*S.bz;
  const keep=Math.min(.95,(slice?.58*S.slice:kick?.79:b.volley?.55:.68)*S.keep);
  b.vx*=keep; b.vy*=keep; b.spin=null;
}

// Find the first reachable ball rather than changing sides as a diagonal
// shot crosses the player. Keep tracking the contact after takeoff too.
function predictStrokeContact(p){
  if(ball.frameDrop || ball.vy*sideSign(p.team)<=0)return null;
  const px=p.vxs||0,py=p.vys||0,limit=.46;
  let x=ball.x-p.x,y=ball.y-p.y,z=ball.z;
  let vx=ball.vx,vy=ball.vy,vz=ball.vz,lead=0;
  if(!bounces){
    const bounce=(vz+Math.sqrt(Math.max(0,vz*vz+2*G*z)))/G;
    const before=!isServe && Math.abs(p.y)>=8 &&
      Math.hypot(x+(vx-px)*bounce,y+(vy-py)*bounce)<returnRadius(p,1)*(ball.smash?.95:1);
    if(bounce<=limit && !before){
      lead=bounce;
      const curve=(ball.curve||0)*lead;
      x+=(vx-px+curve*.5)*lead;
      y+=(vy-py)*lead;
      const after={vx:vx+curve,vy,vz:vz-G*lead,spin:ball.spin,volley:ball.volley};
      rebound(after);
      vx=after.vx;vy=after.vy;vz=after.vz;z=0;
    }else if(isServe||Math.abs(p.y)<8)return null;
  }
  vx-=px;vy-=py;
  const speed2=vx*vx+vy*vy, toward=x*vx+y*vy;
  const radius=returnRadius(p,z,bounces||lead>0)*(ball.smash?.95:1);
  const gap=x*x+y*y-radius*radius;
  const disc=toward*toward-speed2*gap;
  if(speed2<.01||disc<0||toward>=0)return null;
  const t=Math.max(0,(-toward-Math.sqrt(disc))/speed2);
  const height=z+(vz-.5*G*t)*t;
  if(lead+t>limit || height<=0 || height>2.9)return null;
  return {until:lead+t,x:x+vx*t,y:y+vy*t,z:height};
}
// A ball above the shoulder now may already be waist-high on arrival.
// Avoid launching late, or when a diagonal pass will jam the hitting arm.
function jumpHeight(p,longRun,approach){
  const shot=p.strokePrep;
  if(!shot || shot.until<.15 || shot.until>.32 || Math.abs(shot.x)<.32 || Math.abs(shot.x)>1.5)return 0;
  const scale=(p.char?.h||1.8)/1.8;
  if(shot.z<(longRun?1.1:approach?1.18:1.26)*scale)return 0;
  return Math.min(.5,Math.max(.2,shot.z-1.36*scale));
}
// 加速度つきの移動：走り出しはゆっくり加速し、止まるときは素早く減速する
const ACC = 20, DEC = 26;
function accelerate(p, dvx, dvy, dt){
  p.mvx = p.mvx || 0; p.mvy = p.mvy || 0;
  const stm = p.stam ?? 1, fat = 1 - stm; dvx *= 1 - 0.14 * fat; dvy *= 1 - 0.14 * fat; dt *= 1 - 0.3 * fat; // 疲れると足が遅く、動き出しも鈍い
  const ex = dvx - p.mvx, ey = dvy - p.mvy, e = Math.hypot(ex, ey);
  if (e > 1e-6) {
    const speedingUp = Math.hypot(dvx, dvy) > Math.hypot(p.mvx, p.mvy) && (dvx * p.mvx + dvy * p.mvy) >= 0;
    const lim = (speedingUp ? ACC : DEC) * dt, k = Math.min(1, lim / e);
    p.mvx += ex * k; p.mvy += ey * k;
  }
  p.x += p.mvx * dt; p.y += p.mvy * dt;
}
function movePlayer(p, tx, ty, dt, spd){
  const dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy);
  if (d < 0.05) { accelerate(p, 0, 0, dt); return; }
  const v = Math.min(spd, Math.sqrt(2 * DEC * 0.8 * d));
  accelerate(p, dx / d * v, dy / d * v, dt);
}
// Use elapsed seconds for the shoulder turn and running blend. One time
// constant for the viewer and live play, including all four physics steps.
function trackMovement(p,dt,dx,dy){
  const d=Math.hypot(dx,dy);
  if(dt<=0 || d>=.5)return;
  const velocity=1-Math.pow(.92,240*dt);
  const blend=1-Math.pow(.9,240*dt);
  p.vxs=(p.vxs||0)*(1-velocity)+dx/dt*velocity;
  p.vys=(p.vys||0)*(1-velocity)+dy/dt*velocity;
  p.walk=(p.walk||0)+d*3.8;
  p.mv=(p.mv||0)*(1-blend)+(d/dt>.5?blend:0);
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

  // 人が操作する選手（この端末の自分＋オンラインの仲間・相手）
  if (human) { human.inp = toWorldInput(localInput(), human.team, touch); if (serveRequest) human.serveReq = true; }
  const hs0 = 3.3;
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
    trackMovement(p,dt,p.x-(p.px??p.x),p.y-(p.py??p.y));
    p.px = p.x; p.py = p.y;
  }
  for (const p of players) {
    if ((p.fallT ?? 9) < FALL_T && (p.fallT ?? 9) + dt >= FALL_T) p.x += sideSign(p.team) * (p.lungeDir || 1) * 1.05 * Math.sin(0.85 * 1.3); // 立ち上がった場所へ
    p.cool -= dt; p.swing -= dt; p.label = (p.label || 0) - dt; p.st = (p.st ?? 9) + dt; p.jumpT = (p.jumpT ?? 9) + dt; p.lungeT = (p.lungeT ?? 9) + dt; p.fallT = (p.fallT ?? 9) + dt;
    { const fv = -(p.vys || 0) * sideSign(p.team); p.fwdRun = fv > 1.2 ? (p.fwdRun || 0) + fv * dt : Math.max(0, (p.fwdRun || 0) - dt * 4); } // 前に長く走った距離
    if (p.jumpT > 0.9) p.akPlanned = false;
    // 打つ前の準備動作（テイクバック）
    let target = 0;
    const incoming=state==='rally' && lastHitter && lastHitter.team!==p.team;
    const previous=p.netPrep;
    p.netPrep=incoming && p.st>.16 && p.fallT>=FALL_T ? predictNetContact(p) : null;
    p.strokePrep=null;
    if (state === 'serve' && p === servingPlayer()) { target = tossing ? 1 : 0; p.prepType = 'sm'; }
    else if(p.netPrep){
      p.prepType=p.netPrep.key;
      // A quick exchange may leave less time than a full preparation.
      // Keep the turn already made if a moving player adjusts the contact.
      p.netPrep.elapsed=previous ? previous.elapsed+dt : 0;
      target=Math.min(1,1.45-p.netPrep.until/(p.prepType==='sm'?.52:.34));
    }else if (incoming && p.st > 0.5) {
      const d = Math.hypot(ball.x - p.x, ball.y - p.y);
      const coming = (ball.y - p.y) * ball.vy < 0 || d < 1.6;
      if(coming && d<11 && p.fallT>=FALL_T)p.strokePrep=predictStrokeContact(p);
      if (coming && d < 11 && (p.strokePrep || isServe || bounces || (Math.abs(p.y)>=8 && ball.z<=2.9))) {
        target = Math.max(0, Math.min(1, 1 - (d - 1.6) / 6)); // 早めにテイクバックし、引いたまま動く
        const sd = sideOf(p, p.strokePrep?p.x+p.strokePrep.x:ball.x);
        p.prepType = shotKey(p, sd+'s');
        if (p.isHuman && p.inp && p.inp.slice && p.prepType[1] === 's') p.prepType = sd === 'f' ? 'fsl' : 'bsl'; // スライスの構え
        // 打点に合わせて踏み切り、低い球は地上で処理する。
        const longRun = (p.fwdRun || 0) > 3; // 前へ長く走ってきた
        const approach = longRun || Math.abs(p.y) < HL - 2.5 || -(p.vys || 0) * sideSign(p.team) > 1.0; // 前に出て打つ（アプローチ）
        const lift=bounces===1 && d<4 && p.jumpT>1.2 && p.akDecided!==rallyHits && jumpHeight(p,longRun,approach);
        if (lift) {
          p.akDecided = rallyHits;
          const akMul = (p.char && p.char.airK) || 1;
          const chance = akMul * (longRun ? (p.isHuman ? 1 : 0.85) : p.isHuman ? (approach ? 0.95 : 0.8) : [0.2, 0.35, 0.5, 0.6, 0.7][level] * (approach ? 1.8 : 1));
          if (Math.random() < chance) { p.jumpT = 0; p.jumpAmp = lift; p.akPlanned = true; p.akSide = sd; }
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
        // サーブの種類でトスの位置を変える：キック＝頭の真上、フラット＝少し前、スライス＝今までどおり右前
        if (!sp.isHuman) sp.serveKind = ['flat', 'slice', 'kick'][Math.floor(Math.random() * 3)];
        const k2 = sp.serveKind, off = k2 === 'kick' ? [0.0, 0.0] : k2 === 'flat' ? [0.18, 0.22] : k2 === 'slice' ? [0.35, 0.38] : [0.25, 0.3];
        beginToss(sp,off); showMsg('',0);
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
    if (d < reach * (ball.smash ? 0.95 : 1) && ball.z < 3.55) { hit(p, reach); return; } // スマッシュは少し高い球・遠い球まで届く
    // Predict closest approach before the ball passes the player's shoulder.
    const dx=ball.x-p.x,dy=ball.y-p.y;
    const vx=ball.vx-(p.vxs||0),vy=ball.vy-(p.vys||0);
    const until=-(dx*vx+dy*vy)/Math.max(.01,vx*vx+vy*vy);
    const gap=Math.hypot(dx+vx*until,dy+vy*until)-reach;
    const z=ball.z+ball.vz*until-G*until*until/2;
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
      playBounce();
      pointTo(1-lastHitter.team,'フレーム');
    }
    return;
  }
  const prevY = ball.y;
  ball.x += ball.vx * dt; ball.y += ball.vy * dt;
  ball.vz -= G * dt; ball.z += ball.vz * dt;
  if (ball.curve && bounces === 0) ball.vx += ball.curve * dt;
  if (!dead && !lastHitter) return;
  if (dead) { if (ball.z < 0) { ball.z = 0; ball.vz = -ball.vz * 0.5; ball.vx *= .8; ball.vy *= .8; } return; }
  // net
  if (prevY * ball.y < 0 || ball.y === 0) {
    if (ball.z < NET_H && Math.abs(ball.x) < DW + 0.9) {
      ball.vy *= -0.15; ball.vx *= 0.2;
      ball.y = Math.sign(prevY) * 0.05;
      if (isServe) fault('ネット'); else pointTo(1 - lastHitter.team, 'ネット');
      return;
    }
  }
  if (ball.z <= 0) {
    ball.z = 0; ball.curve = 0;
    rebound(ball);
    bounces++; playBounce();
    const opp = 1 - lastHitter.team;
    if (bounces === 1) {
      if (isServe) { if (!inServiceBox(ball.x, ball.y, opp)) { fault('アウト'); return; } }
      else if (!inCourt(ball.x, ball.y, opp)) { pointTo(opp, 'アウト'); return; }
    } else if (bounces >= 2) {
      pointTo(lastHitter.team, isServe && rallyHits === 0 ? 'サービスエース' : 'ツーバウンド');
      return;
    }
  }
  if (Math.abs(ball.y) > HL + 8 || Math.abs(ball.x) > 12) {
    if (bounces === 0) { if (isServe) fault('アウト'); else pointTo(1 - lastHitter.team, 'アウト'); }
    else pointTo(lastHitter.team, 'エース');
  }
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
      const lineY = (p.role === 'front' || p.netRush) ? s * 3.2 : s * (HL - 0.3);
      if (p.role === 'front' || p.netRush) {
        tx = predictAtY(lineY); ty = lineY;
        // if lob over head, retreat
        if (ball.vz > 6) ty = s * 6;
      } else {
        const bp = bouncePoint();
        if (bounces === 0 && s * bp.y > 0 && s * bp.y < HL - 3) {
          // short ball: move up to it
          tx = bp.x + ball.vx * 0.35; ty = bp.y + ball.vy * 0.35;
        } else if (bounces === 0) { tx = predictAtY(lineY); ty = lineY; }
        else { tx = ball.x + ball.vx * 0.25; ty = ball.y + ball.vy * 0.25; }
        // in doubles, back leaves volleys within partner's reach
        const front = mates.find(q => q !== p && q.role === 'front');
        if (front && bounces === 0 && Math.abs(predictAtY(front.y) - front.x) < 1.0 && ball.vz < 4) { tx = p.hx * 0.3 + tx * 0.7; }
      }
    } else {
      // recover to formation, shading toward ball
      const bx = ball.x * 0.4;
      if (p.role === 'front' || p.netRush) { tx = bx * 0.8; ty = s * 3.5; }
      else { tx = bx; ty = s * (HL - 0.3); }
      if (mode === 'doubles' && p.role === 'back') tx = bx * 0.6;
    }
    if ((p.fallT ?? 9) < FALL_T) { accelerate(p, 0, 0, dt); clampSide(p); continue; }
    movePlayer(p, tx, ty, dt, spdAI * (0.85 + 0.05 * stK(p, 'spd')));
    clampSide(p);
  }
}
