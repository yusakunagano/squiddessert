// ---- 効果音（WebAudioで合成。音声ファイルは使わない）----
let actx = null;
function audio(){ if (!actx) { try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; } } if (actx.state === 'suspended') actx.resume(); return actx; }
addEventListener('pointerdown', audio, { once: false, passive: true }); addEventListener('keydown', audio, { passive: true });
// 本物の打球音に近づける：ピッチが動く「ピコッ」ではなく、ガットにボールが当たる短い「ボコッ」という破裂音
// ＝ 帯域を絞ったノイズの一瞬のアタック ＋ 低い胴鳴り ＋ ごく短いガットの響き ＋ スタジアムの軽い残響
let noiseBuf = null, verb = null;
function noise(a){ if (!noiseBuf) { noiseBuf = a.createBuffer(1, a.sampleRate * 0.25, a.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } const n = a.createBufferSource(); n.buffer = noiseBuf; return n; }
function out(a){
  if (!verb) { // 会場の響き：最初に客席からの反射、続いてゆっくり消える残響
    const len = Math.floor(a.sampleRate * 1.5), ir = a.createBuffer(2, len, a.sampleRate), conv = a.createConvolver();
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch); let low = 0;
      for (let i = 0; i < len; i++) { const t = i / a.sampleRate, cut = .16 + .5 * Math.exp(-t * 5); low += ((Math.random() * 2 - 1) - low) * cut; d[i] = t < .03 ? 0 : low * Math.exp(-t * 4.6) * .5; }
      for (const [t, g] of [[.043, .8], [.061, -.55], [.083, .5], [.112, -.34], [.147, .26]]) d[Math.floor((t + ch * .0037) * a.sampleRate)] += g;
    }
    conv.buffer = ir;
    const dry = a.createGain(), wet = a.createGain(); wet.gain.value = .3;
    dry.connect(a.destination); dry.connect(conv); conv.connect(wet); wet.connect(a.destination);
    verb = dry;
  }
  return verb;
}
// 音の場所：左右、距離による小ささ・こもり・遅れ（遠いコートの音は一瞬あとに届く）
function placed(a, at){
  const o = out(a);
  if (!at || typeof viewSign !== 'function' || state === 'menu') return { o, late: 0, far: 0 };
  const s = viewSign(), depth = Math.max(0, HL + 5 - at.y * s), far = Math.min(1, depth / 34);
  const g = a.createGain(), lp = a.createBiquadFilter(); g.gain.value = 1 / (1 + 1.25 * far * far + .35 * far);
  lp.type = 'lowpass'; lp.frequency.value = 15000 * Math.pow(.26, far); g.connect(lp);
  if (a.createStereoPanner) { const p = a.createStereoPanner(); p.pan.value = Math.max(-.7, Math.min(.7, at.x * s / 9)) * (1 - .4 * far); lp.connect(p); p.connect(o); }
  else lp.connect(o);
  return { o: g, late: depth / 343, far };
}
function env(a, g, t, peak, dec){ g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + 0.0015); g.gain.exponentialRampToValueAtTime(0.0001, t + dec); }
// kind: '' 平らな当たり、slice 切る音、volley 短く乾いた音、serve 高く鋭い音、frame わくに当たる音
function playHit(power = 1, at = null, kind = ''){
  const a = actx; if (!a || a.state !== 'running') return;
  const { o, late } = placed(a, at), t = a.currentTime + late, v = Math.min(1.35, power), jitter = .95 + Math.random() * .1;
  const burst = (type, f, q, peak, dec, when = 0) => { const n = noise(a), b = a.createBiquadFilter(), g = a.createGain(); b.type = type; b.frequency.value = f * jitter; b.Q.value = q; env(a, g, t + when, peak, dec); n.connect(b); b.connect(g); g.connect(o); n.start(t + when, Math.random() * .15); n.stop(t + when + dec + .02); };
  const ring = (f, peak, dec, drop = 1) => { const w = a.createOscillator(), g = a.createGain(); w.type = 'sine'; w.frequency.setValueAtTime(f * jitter, t); if (drop !== 1) w.frequency.exponentialRampToValueAtTime(f * jitter * drop, t + dec); env(a, g, t, peak, dec); w.connect(g); g.connect(o); w.start(t); w.stop(t + dec + .02); };
  if (kind === 'frame') { burst('bandpass', 2100, 2.5, .5, .02); ring(870, .22, .09); ring(1930, .1, .06); ring(210, .2, .04); return; }
  const slice = kind === 'slice', volley = kind === 'volley', serve = kind === 'serve';
  burst('bandpass', (slice ? 1900 : volley ? 1500 : 1050) + 620 * v, .8, (slice ? .48 : .95) * v, volley ? .022 : slice ? .05 : .032); // ガットに当たる瞬間
  burst('highpass', 3600, .5, (serve ? .34 : .2) * v, .011);
  if (slice) burst('bandpass', 3000, .9, .13 * v, .095, .004); // ボールの表面をこする音
  ring((serve ? 235 : volley ? 225 : 180) + 45 * v, (slice ? .2 : .42) * v, volley ? .036 : .052, .72); // 胴鳴り
  ring(serve ? 610 : 480 + 60 * Math.random(), .1 * v, volley ? .05 : .085); // ガットの響き
  if (v > 1.05) { ring(92, .34 * (v - .8) * 2, .1, .7); burst('lowpass', 520, .7, .4 * (v - .7), .06); } // 強打の重み
}
// 踏み込んだ足音：いつもの足音を少し強く、低くしたもの
function playStomp(v, at = null){
  const a = actx; if (!a || a.state !== 'running') return;
  const { o, late } = placed(a, at), t = a.currentTime + late, on = footing(), n = noise(a), f = a.createBiquadFilter(), g = a.createGain();
  f.type = 'lowpass'; f.frequency.value = on === 'clay' ? 900 : on === 'grass' ? 420 : 620; env(a, g, t, .16 * v, .06); n.connect(f); f.connect(g); g.connect(o); n.start(t, Math.random() * .15); n.stop(t + .08);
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
const footing = () => typeof surf === 'string' ? surf : 'hard';
function playStep(v, at = null){ // 足音：ハードはゴム底、クレーは砂、芝は鈍い音
  const a = actx; if (!a || a.state !== 'running') return;
  const { o, late } = placed(a, at), t = a.currentTime + late, on = footing(), n = noise(a), f = a.createBiquadFilter(), g = a.createGain();
  f.type = 'bandpass'; f.frequency.value = (on === 'clay' ? 1500 : on === 'grass' ? 260 : 520) + Math.random() * 300; f.Q.value = on === 'clay' ? .5 : 1.2;
  env(a, g, t, (on === 'grass' ? .12 : .085) * v, on === 'clay' ? .06 : .04); n.connect(f); f.connect(g); g.connect(o); n.start(t, Math.random() * 0.15); n.stop(t + 0.08);
}
// 急に止まる・切り返す時：ハードは「キュッ」、クレーは「ザーッ」と滑る、芝はこする音
let lastSkid = 0;
function playSkid(v, at = null){
  const a = actx; if (!a || a.state !== 'running' || a.currentTime - lastSkid < .22) return;
  lastSkid = a.currentTime;
  const { o, late } = placed(a, at), t = a.currentTime + late, on = footing();
  if (on === 'hard') {
    const len = .055 + .07 * Math.random() * v, base = 880 + 520 * Math.random(), g = a.createGain(), bp = a.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = base * 2.1; bp.Q.value = 1.1;
    for (const k of [1, 1.013]) { const w = a.createOscillator(); w.type = 'sawtooth'; w.frequency.setValueAtTime(base * k * .8, t); w.frequency.linearRampToValueAtTime(base * k * 1.18, t + len * .35); w.frequency.linearRampToValueAtTime(base * k * .96, t + len); w.connect(bp); w.start(t); w.stop(t + len + .03); }
    g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(.05 * v, t + .012); g.gain.setValueAtTime(.045 * v, t + len * .7); g.gain.linearRampToValueAtTime(.0001, t + len + .02);
    bp.connect(g); g.connect(o); return;
  }
  const len = on === 'clay' ? .2 + .28 * v : .12 + .1 * v, n = noise(a), f = a.createBiquadFilter(), g = a.createGain(); n.loop = true;
  f.type = 'bandpass'; f.Q.value = .6; f.frequency.setValueAtTime(on === 'clay' ? 2100 : 700, t); f.frequency.linearRampToValueAtTime(on === 'clay' ? 1050 : 420, t + len);
  g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime((on === 'clay' ? .11 : .07) * v, t + .03); g.gain.exponentialRampToValueAtTime(.0001, t + len);
  n.connect(f); f.connect(g); g.connect(o); n.start(t, Math.random() * .15); n.stop(t + len + .02);
}
function playBounce(speed = 14, at = null){
  const a = actx; if (!a || a.state !== 'running') return;
  const { o, late } = placed(a, at), t = a.currentTime + late, on = footing(), v = Math.max(.12, Math.min(1.25, speed / 16));
  const n = noise(a), lp = a.createBiquadFilter(), gn = a.createGain();
  lp.type = 'lowpass'; lp.frequency.value = on === 'hard' ? 1250 : on === 'clay' ? 950 : 620; env(a, gn, t, (on === 'grass' ? .3 : .42) * v, on === 'grass' ? .05 : .036);
  n.connect(lp); lp.connect(gn); gn.connect(o); n.start(t, Math.random() * 0.15); n.stop(t + 0.07);
  const b = a.createOscillator(), gb = a.createGain(), f = on === 'grass' ? 96 : on === 'clay' ? 128 : 152; b.type = 'sine'; b.frequency.setValueAtTime(f * 1.25, t); b.frequency.exponentialRampToValueAtTime(f * .8, t + .06);
  env(a, gb, t, .24 * v, .06); b.connect(gb); gb.connect(o); b.start(t); b.stop(t + 0.08);
  if (on !== 'hard') { const r = noise(a), h = a.createBiquadFilter(), g = a.createGain(); h.type = 'highpass'; h.frequency.value = on === 'clay' ? 2600 : 1800; env(a, g, t, .06 * v, on === 'clay' ? .07 : .045); r.connect(h); h.connect(g); g.connect(o); r.start(t, Math.random() * .1); r.stop(t + .09); }
}

// ---- 観客の声と拍手。大勢のざわめきと手拍子を計算で作り、繰り返し流す ----
const arena = { made: 0, beds: {}, level: {}, on: false };
// 遠くの大勢の声：音程のある声は作らず、息のような短いざわめきを何百も重ねる（1人ずつの声は聞き分けられない）
function addMurmur(d, rate, o){
  const N = d.length;
  for (let k = 0; k < o.count; k++) {
    const f = o.low * Math.pow(o.high / o.low, Math.random()), len = o.len[0] + Math.random() * (o.len[1] - o.len[0]), n = len * rate | 0, at = Math.random() * N | 0;
    const w = 2 * Math.PI * f / rate, r = Math.exp(-Math.PI * f * o.wide / rate), c1 = 2 * r * Math.cos(w), c2 = -r * r, gain = (.35 + .65 * Math.random()) * (1 - r) * Math.pow(o.low / f, .5);
    let y1 = 0, y2 = 0;
    for (let i = 0; i < n; i++) { const y = Math.random() * 2 - 1 + c1 * y1 + c2 * y2; y2 = y1; y1 = y; const e = Math.sin(Math.PI * i / n); d[(at + i) % N] += y * e * e * gain; }
  }
}
function evenOut(d, peak){ let m = 0, sum = 0; for (const v of d) { m = Math.max(m, Math.abs(v)); sum += v * v; } const k = peak / Math.max(.001, Math.sqrt(sum / d.length)); for (let i = 0; i < d.length; i++) d[i] = Math.tanh(d[i] * k); }
const ARENA_JOBS = [
  a => { arena.beds.talk = a.createBuffer(1, 22050 * 6, 22050); },
  ...Array.from({ length: 6 }, () => () => addMurmur(arena.beds.talk.getChannelData(0), 22050, { count: 110, low: 230, high: 950, wide: .7, len: [.12, .5] })),
  () => evenOut(arena.beds.talk.getChannelData(0), .13),
  a => { arena.beds.clap = a.createBuffer(1, 22050 * 5, 22050); },
  ...Array.from({ length: 6 }, () => () => { // 拍手：大勢が、それぞれ不ぞろいにたたく短い音
    const d = arena.beds.clap.getChannelData(0), N = d.length;
    for (let p = 0; p < 55; p++) {
      const pace = 3 + Math.random() * 2.4, w = 2 * Math.PI * (850 + 1300 * Math.random()) / 22050, k = .86 + .05 * Math.random(), c1 = 2 * k * Math.cos(w), c2 = -k * k, near = .2 + .8 * Math.random() ** 2;
      for (let t = Math.random() / pace; t < 5; t += (.72 + .56 * Math.random()) / pace) { const s = t * 22050 | 0, g = near * (.5 + .5 * Math.random()); let y1 = 0, y2 = 0; for (let i = 0; i < 260; i++) { const y = (Math.random() - .5) * Math.exp(-i / 48) + c1 * y1 + c2 * y2; y2 = y1; y1 = y; d[(s + i) % N] += y * g; } }
    }
  }),
  () => evenOut(arena.beds.clap.getChannelData(0), .14),
  a => { arena.beds.cheer = a.createBuffer(1, 22050 * 5, 22050); },
  ...Array.from({ length: 6 }, () => () => addMurmur(arena.beds.cheer.getChannelData(0), 22050, { count: 60, low: 420, high: 1900, wide: .8, len: [.5, 1.4] })),
  () => evenOut(arena.beds.cheer.getChannelData(0), .13),
];
// 重い計算は少しずつ。準備ができしだい会場の音が始まる
function makeArena(){
  const a = actx; if (!a || arena.made >= ARENA_JOBS.length) return;
  ARENA_JOBS[arena.made++](a);
  if (arena.made >= ARENA_JOBS.length) startArena(a);
}
function startArena(a){
  arena.bus = a.createGain(); arena.bus.gain.value = 1; arena.bus.connect(out(a));
  for (const [name, cut] of [['talk', 2600], ['clap', 5200], ['cheer', 3600]]) {
    const g = arena.level[name] = a.createGain(); g.gain.value = 0; g.connect(arena.bus);
    for (const [side, rate] of [[-.75, .96], [.75, 1.05]]) { // 左右のスタンド
      const n = a.createBufferSource(), lp = a.createBiquadFilter(); n.buffer = arena.beds[name]; n.loop = true; n.playbackRate.value = rate; lp.type = 'lowpass'; lp.frequency.value = cut; n.connect(lp);
      if (a.createStereoPanner) { const p = a.createStereoPanner(); p.pan.value = side; lp.connect(p); p.connect(g); } else lp.connect(g);
      n.start(0, Math.random() * n.buffer.duration);
    }
  }
}
// 毎フレーム：サーブの前は静まり、ラリーが続くとざわつき、点が入ると沸く
function soundArena(){
  const a = actx; if (!a || a.state !== 'running') return;
  const playing = state !== 'menu' && !!ball && !(typeof VIEWER !== 'undefined' && VIEWER);
  if (playing || arena.made) makeArena();
  if (!arena.bus) return;
  const t = a.currentTime, set = (name, v, time) => arena.level[name].gain.setTargetAtTime(v, t, time);
  if (!playing || document.hidden) { set('talk', 0, .3); set('clap', 0, .3); set('cheer', 0, .3); return; }
  const e = crowd.energy || 0, quiet = state === 'serve' ? (tossing ? .1 : .3) : state === 'rally' ? .16 + Math.min(.3, Math.max(0, rallyHits - 5) * .035) : .85;
  set('talk', .20 * Math.max(quiet, e), state === 'dead' ? .35 : .6);
  set('clap', .4 * Math.pow(e, 1.25), e > .1 ? .16 : .45);
  set('cheer', .30 * Math.max(0, e - .38) * 1.6, e > .1 ? .14 : .4);
}
// 点が入ったとき。miss はミスで決まった点（ため息）
function playCrowd(mine, power = .6, miss = false){
  crowdReact(Math.max(power, .2));
}
