// ゲーム側から呼ぶ描画処理。入力座標はコート上のメートル単位。
const tennisView = Object.freeze({
  toCourt,
  applySurface,
  cheer(time, call = '', power = .4) { crowdReact(power, time); if (call) flashBoards(call); },
  impact(ball) { return new V3(ball.x, Math.max(0, ball.z) + 0.055, ball.y); },
  serveImpact(ball) { return new V3(ball.x, ball.z + .055, ball.y); },
  servePose() { return SERVE_DROP; },
  backPose(shot) { return POSES[shot].back2; },
  swingStart(p, missed = false) {
    const prepared = (p.prep || 0) > 0.3 && (missed || p.prepType === p.shot);
    return prepared ? prepPose(p) : POSES[p.shot].back2;
  }
});
