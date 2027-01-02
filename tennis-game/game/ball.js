// ボールの物理：回転による落ち方、コートでの弾み方、転がり、打つタイミングの予測
// top は回転の表面速度（m/s）。＋がトップスピン、−がアンダースピン。
const flightG = b => b.g || G;

// Spin put on the ball by each stroke.
const SPIN = {
  fs: 9.5, bs: 8, bs1: 8, fsl: -7, bsl: -7.5, fv: -2.5, bv: -3.5, bvc: -2.5, fvs: -3, bvs: -3.5,
  jk: 6, bjk: 6, sm: 1.5, lob: 3, drop: -8, flat: 1.5, slice: 3, kick: 11
};

// Topspin pulls the ball down, so it can clear the net by more and still land in.
// Keep the flight time, and let the spin shape the arc. The rise is capped so a
// slower rally ball does not turn into a lob.
function spinGravity(top, z, t){
  if (top <= 0) return G + .27 * top;
  const cap = (2.15 - z * .5) * 8 / (t * t);
  return Math.max(G, Math.min(G + .62 * top, cap));
}

// Ball meeting the court. Friction works against the slip between the bottom of
// the ball and the ground: heavy topspin hardly slips, so it keeps its pace and
// jumps, while a sliced ball skids, slows and stays low.
function bounceBall(b, S, live = true){
  const down = Math.max(0, -b.vz), pace = Math.hypot(b.vx, b.vy), top = b.top || 0;
  let e = Math.max(.42, S.e - .017 * Math.max(0, down - 4));
  if (top < 0) e *= 1 + .03 * top;
  const slip = pace - top;
  const loss = Math.sign(slip) * Math.min(.355 * Math.abs(slip), S.mu * (1 + e) * down);
  // The first bounce also takes off the pace lost to air drag on the way in.
  const keep = Math.max(0, pace - loss) * (live ? .9 * S.pace : .97) / Math.max(.01, pace);
  b.vx = b.vx * keep; b.vy = b.vy * keep;
  b.vz = down * e;
  b.top = top + loss * 1.8;
  if (b.side) { b.vx += b.side * S.mu; b.side = 0; }
  b.g = G; b.curve = 0;
  return b;
}

// Let a ball that is out of play bounce, roll and come to rest off the back wall.
const WALL_X = 7.85, WALL_Y = 15.85, WALL_Z = 1.1;
function looseBall(b, dt){
  if (b.z <= 0) {
    b.z = 0;
    if (b.vz < -1) bounceBall(b, SURF[surf], false);
    else {
      b.vz = 0;
      const v = Math.hypot(b.vx, b.vy), k = Math.max(0, 1 - (surf === 'hard' ? .55 : 1.25) * dt / Math.max(.01, v));
      b.vx *= k; b.vy *= k; b.top = v * k;
    }
  }
  wallBall(b);
}
function wallBall(b){
  if (b.z > WALL_Z) return;
  if (Math.abs(b.y) > WALL_Y && b.y * b.vy > 0) { b.y = Math.sign(b.y) * WALL_Y; b.vy *= -.34; b.vx *= .7; b.top = 0; }
  if (Math.abs(b.x) > WALL_X && b.x * b.vx > 0) { b.x = Math.sign(b.x) * WALL_X; b.vx *= -.34; b.vy *= .7; b.top = 0; }
}

// Where the ball will land, and how it will leave the court after that.
function bouncePoint(){
  const g = flightG(ball), t = (ball.vz + Math.sqrt(Math.max(0, ball.vz * ball.vz + 2 * g * ball.z))) / g;
  return { x: ball.x + ball.vx * t, y: ball.y + ball.vy * t, t, vz: ball.vz - g * t };
}
function afterBounce(){
  const at = bouncePoint();
  const b = bounceBall({ vx: ball.vx + (ball.curve || 0) * at.t, vy: ball.vy, vz: at.vz, top: ball.top, side: ball.side }, SURF[surf]);
  return { ...at, vx: b.vx, vy: b.vy, vz: b.vz };
}

// 打点：体の少し前まで引きつけて打つ。届く範囲に入った瞬間ではなく、
// 横を通る直前まで待つ。次に弾む前、低くなりすぎる前には必ず打つ。
// Seconds until the racket should meet the ball (0 = now), or null when it
// passes out of reach. The swing animation reads the same plan.
function contactIn(p){
  const r = returnRadius(p) * (ball.smash ? .95 : 1), s = sideSign(p.team), g = flightG(ball);
  const x = ball.x - p.x, y = ball.y - p.y, vx = ball.vx - (p.vxs || 0), vy = ball.vy - (p.vys || 0);
  const a = vx * vx + vy * vy, b = x * vx + y * vy, c = x * x + y * y - r * r;
  if (a < .01) return c < 0 ? 0 : null;
  const disc = b * b - a * c;
  if (disc < 0) return null;
  const enter = (-b - Math.sqrt(disc)) / a, leave = (-b + Math.sqrt(disc)) / a;
  if (leave < 0) return null;
  const first = Math.max(0, enter);
  // Overheads and high balls keep the earliest contact.
  if (ball.z + ball.vz * first - g * first * first / 2 > 2.3) return first;
  const depth = -s * y, closing = s * vy, ideal = bounces ? .5 : .72;
  let t = closing > .5 ? (depth - ideal) / closing : first;
  t = Math.max(first, Math.min(t, leave - .03));
  // Never let the ball drop to the shoelaces while waiting for it.
  const low = bounces ? .42 : .3;
  const fall = ball.vz * ball.vz + 2 * g * (ball.z - low);
  const until = fall < 0 ? 0 : (ball.vz + Math.sqrt(fall)) / g;
  return Math.max(first, Math.min(t, until));
}
