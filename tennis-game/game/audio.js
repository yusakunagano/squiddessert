// ---- 効果音（WebAudioで合成。音声ファイルは使わない）----
let actx = null;
function audio(){ if (!actx) { try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; } } if (actx.state === 'suspended') actx.resume(); return actx; }
addEventListener('pointerdown', audio, { once: false, passive: true }); addEventListener('keydown', audio, { passive: true });
// 本物の打球音に近づける：ピッチが動く「ピコッ」ではなく、ガットにボールが当たる短い「ボコッ」という破裂音
// ＝ 帯域を絞ったノイズの一瞬のアタック ＋ 低い胴鳴り ＋ ごく短いガットの響き ＋ スタジアムの軽い残響
let noiseBuf = null, verb = null;
function noise(a){ if (!noiseBuf) { noiseBuf = a.createBuffer(1, a.sampleRate * 0.25, a.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } const n = a.createBufferSource(); n.buffer = noiseBuf; return n; }
function out(a){
  if (!verb) { // 軽い残響（短いディレイの繰り返し）
    const dry = a.createGain(), d1 = a.createDelay(0.5), fb = a.createGain(), lp = a.createBiquadFilter(), wet = a.createGain();
    d1.delayTime.value = 0.085; fb.gain.value = 0.32; lp.type = 'lowpass'; lp.frequency.value = 2400; wet.gain.value = 0.18;
    dry.connect(a.destination); dry.connect(d1); d1.connect(lp); lp.connect(fb); fb.connect(d1); lp.connect(wet); wet.connect(a.destination);
    verb = dry;
  }
  return verb;
}
function env(a, g, t, peak, dec){ g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + 0.0015); g.gain.exponentialRampToValueAtTime(0.0001, t + dec); }
function playHit(power = 1){
  const a = actx; if (!a || a.state !== 'running') return;
  const t = a.currentTime, o = out(a), v = Math.min(1.3, power);
  // アタック：中高域のノイズを数ミリ秒だけ
  const n = noise(a), bp = a.createBiquadFilter(), gn = a.createGain();
  bp.type = 'bandpass'; bp.frequency.value = 1100 + 500 * v + Math.random() * 200; bp.Q.value = 0.9;
  env(a, gn, t, 0.9 * v, 0.035); n.connect(bp); bp.connect(gn); gn.connect(o); n.start(t, Math.random() * 0.2); n.stop(t + 0.05);
  // 胴鳴り：低い音を一瞬（ボールのつぶれる感じ）
  const b = a.createOscillator(), gb = a.createGain(); b.type = 'sine'; b.frequency.setValueAtTime(190 + 40 * v, t);
  env(a, gb, t, 0.35 * v, 0.045); b.connect(gb); gb.connect(o); b.start(t); b.stop(t + 0.06);
  // ガットの響き：ごく小さく短い
  const s1 = a.createOscillator(), gs = a.createGain(); s1.type = 'sine'; s1.frequency.value = 520 + Math.random() * 60;
  env(a, gs, t, 0.08 * v, 0.07); s1.connect(gs); gs.connect(o); s1.start(t); s1.stop(t + 0.08);
}
// タイトルとメニューで流す音楽：128BPM、Am-F-C-G の4小節ループ（キック・スネア・ハイハット・ベース・アルペジオ・パッド）
const music = { on: false, timer: null, step: 0, next: 0, bus: null };
function musicStart(song){
  song = song || (document.getElementById('title') && !document.getElementById('title').classList.contains('hidden') ? 'title' : 'menu');
  if (music.on && music.song !== song) musicStop();
  const a = audio(); if (!a || music.on) return; if (a.state !== 'running') { a.resume().then(() => { if (!music.on) musicStart(song); }).catch(() => {}); return; }
  music.song = song; const MENU = song === 'title'; // トップ画面はゆったりした曲、2画面目はテンポの速い曲
  try { if (lsGet('tennis-music', '1') === '0') return; } catch (e) {}
  music.on = true; music.bus = a.createGain(); music.bus.gain.setValueAtTime(0.0001, a.currentTime); music.bus.gain.exponentialRampToValueAtTime(0.22, a.currentTime + 0.8); music.bus.connect(a.destination);
  music.step = 0; music.next = a.currentTime + 0.05;
  const SPB = 60 / (MENU ? 112 : 128) / 4; // 16分音符
  const CH = MENU ? [[48, 52, 55], [57, 60, 64], [53, 57, 60], [55, 59, 62]] : [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]]; // 選手選択：C Am F G（明るくはずむ）／タイトル：Am F C G
  const hz = n => 440 * Math.pow(2, (n - 69) / 12);
  const tone = (type, f, t, d, g, cut) => { const o = a.createOscillator(), e = a.createGain(); o.type = type; o.frequency.value = f; let node = o; if (cut) { const lp = a.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(cut, t); lp.frequency.exponentialRampToValueAtTime(cut * 0.3, t + d); o.connect(lp); node = lp; } e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(g, t + 0.005); e.gain.exponentialRampToValueAtTime(0.0001, t + d); node.connect(e); e.connect(music.bus); o.start(t); o.stop(t + d + 0.02); };
  const nz = (t, d, g, f, type) => { const n = noise(a), bp = a.createBiquadFilter(), e = a.createGain(); bp.type = type; bp.frequency.value = f; e.gain.setValueAtTime(g, t); e.gain.exponentialRampToValueAtTime(0.0001, t + d); n.connect(bp); bp.connect(e); e.connect(music.bus); n.start(t, Math.random() * 0.1); n.stop(t + d + 0.02); };
  const kick = t => { const o = a.createOscillator(), e = a.createGain(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12); e.gain.setValueAtTime(0.9, t); e.gain.exponentialRampToValueAtTime(0.0001, t + 0.28); o.connect(e); e.connect(music.bus); o.start(t); o.stop(t + 0.3); };
  const sched = () => {
    if (!music.on) return;
    while (music.next < a.currentTime + 0.15) {
      const st = music.step, t = music.next, bar = Math.floor(st / 16) % 4, k = st % 16, ch = CH[bar];
      if (k % 4 === 0) kick(t);
      if ((k === 4 || k === 12) || (MENU && k === 14)) { nz(t, 0.16, MENU && k === 14 ? 0.25 : 0.5, 1800, 'bandpass'); tone('triangle', 190, t, 0.08, 0.15); }
      if (k % 2 === 0) nz(t, k % 4 === 2 ? 0.07 : 0.03, k % 4 === 2 ? 0.22 : 0.1, 8000, 'highpass');
      if (k % 2 === 0) tone('sawtooth', hz(ch[0] - 24 + (k % 4 === 2 ? 12 : 0)), t, SPB * 1.8, 0.16, 900);
      if (MENU) { if (k % 2 === 0 || k === 7 || k === 15) tone('triangle', hz(ch[[0, 2, 1, 2, 0, 1, 2, 1][(k >> 1) % 8]] + 24), t, SPB * 1.4, 0.06, 4000); if (k === 6 || k === 14) tone('sine', hz(ch[2] + 36), t, SPB * 2, 0.03); }
      else tone('square', hz(ch[[0, 1, 2, 1][k % 4]] + 12 + (k >= 8 ? 12 : 0)), t, SPB * 0.9, 0.045, 3200);
      if (k === 0) ch.forEach(n => tone('sawtooth', hz(n), t, SPB * 15, 0.035, 1400));
      if (bar === 3 && k >= 12) nz(t, 0.1, 0.25, 1200 + k * 200, 'bandpass'); // つなぎのフィル
      music.step++; music.next += SPB;
    }
  };
  sched(); music.timer = setInterval(sched, 40);
}
function musicStop(){
  if (!music.on) return; music.on = false; clearInterval(music.timer);
  const a = actx, b = music.bus; if (a && b) { b.gain.cancelScheduledValues(a.currentTime); b.gain.setValueAtTime(b.gain.value, a.currentTime); b.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + 0.6); setTimeout(() => b.disconnect(), 800); }
}
function playStep(v){ // 足音：コートをこする短い音（ごく小さく）
  const a = actx; if (!a || a.state !== 'running') return;
  const t = a.currentTime, n = noise(a), f = a.createBiquadFilter(), g = a.createGain();
  f.type = 'bandpass'; f.frequency.value = 500 + Math.random() * 300; f.Q.value = 1.2;
  env(a, g, t, 0.07 * v, 0.04); n.connect(f); f.connect(g); g.connect(out(a)); n.start(t, Math.random() * 0.2); n.stop(t + 0.06);
}
function playCrowd(mine){ // 点が入ったとき：観客のざわめき（ノイズを重ねてふくらませる）
  const a = actx; if (!a || a.state !== 'running') return;
  const t = a.currentTime, dur = 1.6 + Math.random() * 0.4;
  for (let i = 0; i < 3; i++) {
    const n = noise(a); n.loop = true; const bp = a.createBiquadFilter(), g = a.createGain();
    bp.type = 'bandpass'; bp.frequency.value = 450 + i * 380 + Math.random() * 120; bp.Q.value = 0.7;
    const pk = (mine ? 0.16 : 0.1) / (i + 1);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(pk, t + 0.25); g.gain.setValueAtTime(pk, t + 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    n.connect(bp); bp.connect(g); g.connect(out(a)); n.start(t, Math.random() * 0.2); n.stop(t + dur + 0.05);
  }
}
function playBounce(){
  const a = actx; if (!a || a.state !== 'running') return;
  const t = a.currentTime, o = out(a);
  const n = noise(a), lp = a.createBiquadFilter(), gn = a.createGain();
  lp.type = 'lowpass'; lp.frequency.value = 900; env(a, gn, t, 0.35, 0.04);
  n.connect(lp); lp.connect(gn); gn.connect(o); n.start(t, Math.random() * 0.2); n.stop(t + 0.05);
  const b = a.createOscillator(), gb = a.createGain(); b.type = 'sine'; b.frequency.value = 130;
  env(a, gb, t, 0.18, 0.05); b.connect(gb); gb.connect(o); b.start(t); b.stop(t + 0.06);
}
