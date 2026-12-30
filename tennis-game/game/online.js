// ---- オンライン（最大4人）----
// しくみ：部屋を作った人（ホスト）の端末だけが試合を計算し、ほかの人（ゲスト）は操作を送って、ホストから届く試合の様子を表示する。
// つなぎ方：WebRTC（端末どうしの直接通信）。接続情報の受け渡しだけ Firebase（Firestore）の tennisRooms/{4桁} を使う。
// 部屋の書類には、ホストが参加枠ぶん（対戦3・協力1）の offerN を書き、入る人が空いている枠に answerN を1回だけ書き足す。
let online = false;
const net = { role: null, code: null, mode: 'vs', fmt: 'doubles', assign: {}, peers: [], mySlot: 0, unsub: null, ref: null, lastSend: 0, lastIn: 0, members: [] };
const NET_SDK = 'https://www.gstatic.com/firebasejs/12.19.0';
let FB = null;
async function fb(){
  if (FB) return FB;
  const [cfg, A, Au, F] = await Promise.all([import('../../nine-game/firebase-config.js?v=20261024'), import(NET_SDK + '/firebase-app.js'), import(NET_SDK + '/firebase-auth.js'), import(NET_SDK + '/firebase-firestore.js')]);
  const app = A.initializeApp(cfg.firebaseConfig, 'tennis');
  const auth = Au.getAuth(app); if (!auth.currentUser) await Au.signInAnonymously(auth);
  FB = { F, db: F.getFirestore(app), uid: auth.currentUser.uid }; return FB;
}
// テスト用：URLに ?localsig を付けると、Firebase の代わりに同じブラウザ内のタブ同士で受け渡しする
const LOCALSIG = /[?&]localsig/.test(location.search);
const sig = LOCALSIG ? (() => {
  const bc = new BroadcastChannel('tennis-sig'), key = c => 'tennisRoom:' + c, subs = {};
  bc.onmessage = e => { const f = subs[e.data]; if (f) f(JSON.parse(localStorage.getItem(key(e.data)) || 'null')); };
  return {
    async create(code, data){ if (localStorage.getItem(key(code))) throw new Error('used'); localStorage.setItem(key(code), JSON.stringify(data)); },
    async get(code){ return JSON.parse(localStorage.getItem(key(code)) || 'null'); },
    async answer(code, n, sdp){ const d = JSON.parse(localStorage.getItem(key(code)) || 'null'); if (!d || d['answer' + n]) throw new Error('taken'); d['answer' + n] = sdp; localStorage.setItem(key(code), JSON.stringify(d)); bc.postMessage(code); },
    watch(code, f){ subs[code] = f; return () => { delete subs[code]; }; },
    async remove(code){ localStorage.removeItem(key(code)); },
  };
})() : {
  async create(code, data){ const { F, db, uid } = await fb(); await F.setDoc(F.doc(db, 'tennisRooms', code), Object.assign({}, data, { host: uid, createdAt: F.serverTimestamp() })); },
  async get(code){ const { F, db } = await fb(); const s = await F.getDoc(F.doc(db, 'tennisRooms', code)); return s.exists() ? s.data() : null; },
  async answer(code, n, sdp){ const { F, db } = await fb(); await F.updateDoc(F.doc(db, 'tennisRooms', code), { ['answer' + n]: sdp }); },
  watch(code, f){ let u = () => {}; fb().then(({ F, db }) => { u = F.onSnapshot(F.doc(db, 'tennisRooms', code), s => f(s.data() || null)); }); return () => u(); },
  async remove(code){ try { const { F, db } = await fb(); await F.deleteDoc(F.doc(db, 'tennisRooms', code)); } catch (e) {} },
};
function mkPC(){ return new RTCPeerConnection({ iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }] }); }
function iceDone(pc){ return new Promise(r => { if (pc.iceGatheringState === 'complete') return r(); const t = setTimeout(r, 3500); pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); r(); } }); }); }
const lobbyEl = () => document.getElementById('lobby');
function netSt(t){ document.getElementById('netst').innerHTML = t; }
function sendTo(peer, ch, obj){ const c = peer[ch]; if (c && c.readyState === 'open') try { c.send(JSON.stringify(obj)); } catch (e) {} }
function broadcast(ch, obj){ for (const pr of net.peers) if (pr.open) sendTo(pr, ch, obj); }
function setupPeerDC(peer, ch){
  peer[ch.label] = ch;
  ch.onmessage = e => { try { onNetMsg(peer, JSON.parse(e.data)); } catch (err) { console.error(err); } };
  ch.onopen = () => peerReady(peer);
  ch.onclose = () => peerLost(peer);
  peerReady(peer);
}
function peerReady(peer){
  if (peer.open || !peer.u || !peer.r || peer.u.readyState !== 'open' || peer.r.readyState !== 'open') return;
  peer.open = true;
  if (net.role === 'host') { sendTo(peer, 'r', { t: 'welcome', slot: peer.slot }); hostLobbyUpdate(); }
  else { netSt('つながりました。ホストが試合を始めるのを待っています…'); }
}
function peerLost(peer){
  if (!peer.open && !peer.failed) return;
  peer.open = false; peer.failed = true;
  if (net.role === 'host') {
    if (peer.player) { peer.player.isHuman = false; peer.player.inp = null; showMsg('プレイヤー' + (peer.slot + 1) + 'の接続が切れました。CPUが代わりに入ります', 2.5); }
    hostLobbyUpdate();
  } else if (net.role === 'guest') {
    netClose();
    state = 'menu'; players = []; human = null; ball = null;
    menu.classList.remove('hidden'); lobbyEl().classList.add('hidden');
    showMsg('ホストとの接続が切れました', 3);
  }
}
function randCode(){ return String(1000 + Math.floor(Math.random() * 9000)); }

// ホスト：部屋を作る（対戦は3枠、協力は1枠）
async function hostRoom(){
  netClose(); net.role = 'host'; net.mySlot = 0; netSt('部屋を準備しています…');
  showLobby();
  try {
    const n = 3, data = { mode: 'vs' };
    for (let i = 1; i <= n; i++) {
      const pc = mkPC(), peer = { slot: i, pc, open: false };
      setupPeerDC(peer, pc.createDataChannel('u', { ordered: false, maxRetransmits: 0 }));
      setupPeerDC(peer, pc.createDataChannel('r'));
      pc.onconnectionstatechange = () => { if (['failed', 'disconnected', 'closed'].includes(pc.connectionState)) peerLost(peer); };
      net.peers.push(peer);
    }
    await Promise.all(net.peers.map(async pr => { await pr.pc.setLocalDescription(await pr.pc.createOffer()); await iceDone(pr.pc); data['offer' + pr.slot] = pr.pc.localDescription.sdp; }));
    let code = null;
    for (let i = 0; i < 8 && !code; i++) { const c = randCode(); try { await sig.create(c, data); code = c; } catch (e) {} }
    if (!code) throw new Error('no code');
    net.code = code;
    net.unsub = sig.watch(code, d => {
      if (!d) return;
      for (const pr of net.peers) {
        const a = d['answer' + pr.slot];
        if (a && !pr.answered) { pr.answered = true; pr.pc.setRemoteDescription({ type: 'answer', sdp: a }).catch(() => {}); }
      }
    });
    hostLobbyUpdate();
  } catch (e) { console.error(e); netSt('部屋を作れませんでした。通信状況を確認してください（オンラインは公開ページでのみ使えます）'); }
}
// ゲスト：部屋に入る
async function joinRoom(){
  const code = document.getElementById('code').value.replace(/\D/g, '');
  if (code.length !== 4) { netSt('4桁の部屋番号を入れてください'); return; }
  netClose(); net.role = 'guest'; showLobby(); netSt('部屋を探しています…');
  try {
    const d = await sig.get(code);
    if (!d) { netSt('部屋' + code + 'が見つかりません。番号を確認してください'); return; }
    net.code = code; net.mode = d.mode || 'vs';
    for (let n = 1; n <= 3; n++) {
      if (!d['offer' + n] || d['answer' + n]) continue;
      const pc = mkPC(), peer = { slot: 0, pc, open: false };
      pc.ondatachannel = e => setupPeerDC(peer, e.channel);
      pc.onconnectionstatechange = () => { if (['failed', 'disconnected', 'closed'].includes(pc.connectionState)) peerLost(peer); };
      await pc.setRemoteDescription({ type: 'offer', sdp: d['offer' + n] });
      await pc.setLocalDescription(await pc.createAnswer()); await iceDone(pc);
      try { await sig.answer(code, n, pc.localDescription.sdp); }
      catch (e) { pc.close(); continue; } // 同時に入った人に取られたら次の枠へ
      net.peers = [peer]; net.mySlot = n;
      netSt('接続しています…');
      setTimeout(() => { if (!peer.open && net.role === 'guest') netSt('つながりませんでした。同じWi-Fiにつなぐと、つながりやすくなります'); }, 20000);
      return;
    }
    netSt('その部屋は満員です');
  } catch (e) { console.error(e); netSt('接続できませんでした。番号と通信状況を確認してください（オンラインは公開ページでのみ使えます）'); }
}
function netClose(){
  if (net.unsub) { net.unsub(); net.unsub = null; }
  if (net.role === 'host' && net.code) sig.remove(net.code);
  for (const pr of net.peers) { try { pr.pc.close(); } catch (e) {} }
  Object.assign(net, { role: null, code: null, peers: [], mySlot: 0, members: [], assign: {} });
  online = false;
}
function showLobby(){ lobbyEl().classList.remove('hidden'); menu.classList.add('hidden'); renderLobby(); }
function leaveLobby(){ netClose(); lobbyEl().classList.add('hidden'); menu.classList.remove('hidden'); }

// 部屋は1種類（最大4人）。そろってから、各自が「青／赤」「後衛／前衛」の枠をタップして選ぶ。空いた枠はCPU。
// 枠の名前：b0=青後衛, f0=青前衛, b1=赤後衛, f1=赤前衛（シングルスは b0 と b1 だけ）
const SLOT_ORDER = ['b0', 'b1', 'f0', 'f1'];
const SLOT_NAME = { b0: '青チーム 後衛', f0: '青チーム 前衛', b1: '赤チーム 後衛', f1: '赤チーム 前衛' };
function slotsFor(fmt){ return fmt === 'singles' ? ['b0', 'b1'] : SLOT_ORDER; }
function autoAssign(){
  // 抜けた人の枠を外し、まだ枠のない人を空いている枠に入れる
  const seats = net.members.map(m => m.seat), ok = slotsFor(net.fmt);
  for (const k of Object.keys(net.assign)) if (!seats.includes(+k) || !ok.includes(net.assign[k])) delete net.assign[k];
  for (const sd of seats) {
    if (net.assign[sd]) continue;
    const used = Object.values(net.assign), free = ok.find(x => !used.includes(x));
    if (free) net.assign[sd] = free;
  }
}
function planFromAssign(){
  const bySlot = {}; for (const [sd, sl] of Object.entries(net.assign)) bySlot[sl] = +sd;
  return slotsFor(net.fmt).map(sl => ({ slot: sl in bySlot ? bySlot[sl] : -1, team: +sl[1], role: sl[0] === 'b' ? 'back' : 'front' }));
}
function hostLobbyUpdate(){
  if (net.role !== 'host') return;
  // つながった順に 1,2,3 を詰めた「参加番号」を付ける
  const conn = net.peers.filter(p => p.open);
  conn.forEach((p, i) => { p.seat = i + 1; });
  net.members = [{ seat: 0, name: 'ホスト' }].concat(conn.map(p => ({ seat: p.seat, name: 'プレイヤー' + (p.seat + 1) })));
  if (net.members.length > 2 && net.fmt === 'singles') net.fmt = 'doubles';
  autoAssign();
  broadcast('r', { t: 'lobby', members: net.members, fmt: net.fmt, code: net.code, assign: net.assign });
  for (const p of conn) sendTo(p, 'r', { t: 'you', seat: p.seat });
  renderLobby();
}
function pickSlot(seat, sl){
  if (!slotsFor(net.fmt).includes(sl)) return;
  if (Object.entries(net.assign).some(([k, v]) => v === sl && +k !== seat)) return; // ほかの人がいる枠には入れない
  net.assign[seat] = sl; hostLobbyUpdate();
}
function lobbyKind(){
  const teams = Object.values(net.assign).map(v => +v[1]);
  if (teams.length < 2) return '';
  return teams.every(t => t === teams[0]) ? '協力（人どうしが同じチームでCPUと戦う）' : '対戦（人どうしが分かれて戦う）';
}
function renderLobby(){
  const el = lobbyEl(); if (!el) return;
  const host = net.role === 'host', me = host ? 0 : net.mySeat;
  document.getElementById('lbCode').textContent = net.code || '----';
  const cnt = Math.max(1, net.members.length);
  document.getElementById('lbMode').textContent = lobbyKind();
  let html = '';
  for (const t of [0, 1]) {
    html += `<div class="lbTeam t${t}"><b>${t === 0 ? '青チーム' : '赤チーム'}</b>`;
    for (const sl of slotsFor(net.fmt).filter(x => +x[1] === t)) {
      const who = Object.entries(net.assign).find(([, v]) => v === sl);
      const m = who && net.members.find(x => x.seat === +who[0]);
      const mine = who && +who[0] === me;
      const label = (net.fmt === 'singles' ? '' : (sl[0] === 'b' ? '後衛：' : '前衛：')) + (m ? m.name + (mine ? '（あなた）' : '') : 'CPU（空き）');
      html += `<button class="slot${mine ? ' mine' : ''}${m && !mine ? ' taken' : ''}" data-slot="${sl}">${label}</button>`;
    }
    html += '</div>';
  }
  document.getElementById('lbSeats').innerHTML = html;
  document.querySelectorAll('#lbSeats [data-slot]').forEach(b => b.onclick = () => {
    if (host) pickSlot(0, b.dataset.slot);
    else broadcast('r', { t: 'pick', slot: b.dataset.slot });
  });
  document.getElementById('lbFmt').classList.toggle('hidden', !host);
  document.querySelector('[data-fmt="singles"]').disabled = cnt > 2;
  document.querySelectorAll('[data-fmt]').forEach(b => b.classList.toggle('sel', b.dataset.fmt === net.fmt));
  document.getElementById('lbStart').classList.toggle('hidden', !host);
  document.getElementById('lbStart').disabled = cnt < 2;
  if (host) netSt(net.code ? (cnt < 2 ? 'ほかの人は「部屋に入る」でこの番号を入れてください（最大4人）' : `${cnt}人そろいました。入りたい枠をタップして選び、「試合開始」を押してください`) : '部屋を準備しています…');
}

// ホスト：試合開始
function hostStart(){
  const cnt = net.members.length; if (cnt < 2 || online) return;
  if (document.activeElement) document.activeElement.blur(); // スペースキーでボタンがもう一度押されないように
  autoAssign();
  const plan = planFromAssign();
  online = true;
  buildPlayersFromPlan(plan, 0);
  for (const pr of net.peers) { pr.player = players.find(p => p.seat === pr.seat && pr.open) || null; }
  broadcast('r', { t: 'start', plan, level });
  if (net.unsub) { net.unsub(); net.unsub = null; }
  if (net.code) { sig.remove(net.code); net.code = null; } // 試合が始まったら部屋の書類は消す
  lobbyEl().classList.add('hidden');
  score = { pts: [0, 0], games: [0, 0], sets: [0, 0] }; server = 0; faults = 0;
  newPoint();
}
const TEAMCOL = [['#2f7cf6', '#7fb2ff'], ['#e5483b', '#ff9a8f']];
function buildPlayersFromPlan(plan, mySeat){
  players = []; human = null;
  mode = plan.length === 2 ? 'singles' : 'doubles';
  for (const s of plan) {
    const p = mkPlayer(s.team, s.role, s.slot >= 0, TEAMCOL[s.team][s.role === 'back' ? 0 : 1]);
    p.seat = s.slot;
    if (s.slot === mySeat) human = p;
    players.push(p);
  }
  menu.classList.add('hidden');
}

// 届いたメッセージ
function onNetMsg(peer, m){
  if (net.role === 'host') {
    const p = peer.player;
    if (m.t === 'i' && p && p.isHuman) p.inp = toWorldInput(m.i, p.team, null);
    else if (m.t === 'sv' && p && p.isHuman) { p.serveReq = true; if (m.k) p.serveKind = m.k; }
    else if (m.t === 'pick' && !online && peer.seat) pickSlot(peer.seat, m.slot);
    return;
  }
  // ゲスト
  if (m.t === 'welcome') { /* 枠が決まった */ }
  else if (m.t === 'you') { net.mySeat = m.seat; renderLobby(); }
  else if (m.t === 'lobby') { net.members = m.members; net.fmt = m.fmt; net.code = m.code; net.assign = m.assign || {}; renderLobby(); netSt(`${m.members.length}人が部屋にいます。ホストが試合を始めるのを待っています…`); }
  else if (m.t === 'start') {
    online = true; level = m.level;
    buildPlayersFromPlan(m.plan, net.mySeat);
    lobbyEl().classList.add('hidden');
    score = { pts: [0, 0], games: [0, 0], sets: [0, 0] }; server = 0; faults = 0;
    ball = { x: 0, y: 0, z: 1, vx: 0, vy: 0, vz: 0, live: false };
    state = 'serve';
  }
  else if (m.t === 's') applySnapshot(m);
}
// ホスト → ゲスト：試合の様子（1秒に30回）
const R3 = v => Math.round(v * 1000) / 1000;
function hostSendState(now){
  if (net.role !== 'host' || !online || now - net.lastSend < 33) return;
  net.lastSend = now;
  const P = players.map(p => [R3(p.x), R3(p.y), R3(p.vxs || 0), R3(p.walk || 0), R3(p.mv || 0), R3(Math.min(p.st ?? 9, 9)), p.shot || '', R3(p.prep || 0), p.prepType || '', R3(Math.max(-1, p.label || 0)), p.tag || '', R3(Math.min(p.jumpT ?? 9, 9)), p.serveSwing ? 1 : 0, p.isHuman ? 1 : 0, R3(Math.min(p.lungeT ?? 9, 9)), p.lungeDir || 1, p.jumpAmp ?? 0.5, R3(p.vys || 0), R3(Math.min(p.fallT ?? 9, 9)),p.hitPt && (p.shot?.startsWith('reach') || (!p.serveSwing && p.st<.8 && /^(sm|fv|bv|fs|bs|jk|bjk)/.test(p.shot))) ? p.hitPt.toArray() : null,
    p.netPrep ? [R3(p.netPrep.until),R3(p.netPrep.x),R3(p.netPrep.y),R3(p.netPrep.z),R3(p.netPrep.elapsed)] : null,
    p.strokePrep ? [R3(p.strokePrep.until),R3(p.strokePrep.x),R3(p.strokePrep.y),R3(p.strokePrep.z)] : null,
    p.compact?1:0,p.akPlanned?p.akSide:'']);
  broadcast('u', { t: 's', st: state, tm: R3(timer), to: tossing ? 1 : 0, tt: R3(tossT), tc: R3(tossTc), sv: server, ss: serveSide, f: faults, sc: [score.pts[0], score.pts[1], score.games[0], score.games[1], score.sets[0], score.sets[1]], b: ball ? [R3(ball.x), R3(ball.y), R3(ball.z)] : null, m: msgEl.textContent, P });
}
function applySnapshot(m){
  if (!players.length) return;
  state = m.st === 'dead' || m.st === 'rally' || m.st === 'serve' || m.st === 'over' ? m.st : state;
  timer = m.tm; tossing = !!m.to; tossT = m.tt; tossTc = m.tc ?? tossTc; server = m.sv; serveSide = m.ss; faults = m.f;
  score = { pts: [m.sc[0], m.sc[1]], games: [m.sc[2], m.sc[3]], sets: [m.sc[4] || 0, m.sc[5] || 0] };
  if (m.b && ball) { ball.tx = m.b[0]; ball.ty = m.b[1]; ball.tz = m.b[2]; if (ball.x === undefined || Math.hypot(ball.x - m.b[0], ball.y - m.b[1]) > 3) { ball.x = m.b[0]; ball.y = m.b[1]; ball.z = m.b[2]; } }
  if (msgEl.textContent !== m.m) { msgEl.textContent = m.m; msgTimer = 999; }
  m.P.forEach((a, i) => {
    const p = players[i]; if (!p) return;
    p.tx = a[0]; p.ty = a[1]; if (p.x === 0 && p.y === 0) { p.x = a[0]; p.y = a[1]; }
    if (a[5] < 0.1 && (p.st ?? 9) > 0.3 && (!a[6].startsWith('reach')||a[10]==='フレーム')) playHit(a[10]==='フレーム'?.25:1);
    p.vxs = a[2]; p.walk = a[3]; p.mv = a[4]; p.st = a[5]; p.shot = a[6]; p.prep = a[7]; p.prepType = a[8]; p.label = a[9]; p.tag = a[10]; p.jumpT = a[11]; p.serveSwing = !!a[12];
    if (p !== human) p.isHuman = !!a[13];
    p.lungeT = a[14]; p.lungeDir = a[15]; p.jumpAmp = a[16]; p.vys = a[17]; p.fallT = a[18]; if(a[19])p.hitPt=tennisView.impact({x:a[19][0],y:a[19][2],z:a[19][1]-.055});
    p.netPrep=a[20]?{key:p.prepType,until:a[20][0],x:a[20][1],y:a[20][2],z:a[20][3],elapsed:a[20][4]}:null;
    p.strokePrep=a[21]?{until:a[21][0],x:a[21][1],y:a[21][2],z:a[21][3]}:null;
    p.compact=!!a[22];
    p.akPlanned=!!a[23];p.akSide=a[23];
  });
}
// ゲスト：毎フレーム、届いた位置へなめらかに寄せ、アニメーションの時間を進め、操作を送る
function guestFrame(dt, now){
  const k = 1 - Math.exp(-dt * 18);
  for (const p of players) {
    if (p.tx !== undefined) { p.x += (p.tx - p.x) * k; p.y += (p.ty - p.y) * k; }
    if(p.strokePrep)p.strokePrep.until=Math.max(0,p.strokePrep.until-dt);
    if(p.netPrep){
      p.netPrep.until=Math.max(0,p.netPrep.until-dt);
      p.netPrep.elapsed+=dt;
    }
    p.st = (p.st ?? 9) + dt; p.jumpT = (p.jumpT ?? 9) + dt; p.lungeT = (p.lungeT ?? 9) + dt; p.fallT = (p.fallT ?? 9) + dt; p.label = (p.label || 0) - dt;
  }
  if (ball && ball.tx !== undefined) { const kb = 1 - Math.exp(-dt * 30); ball.x += (ball.tx - ball.x) * kb; ball.y += (ball.ty - ball.y) * kb; ball.z += (ball.tz - ball.z) * kb; }
  if (state === 'serve' || state === 'rally' || state === 'dead') {
    if (now - net.lastIn > 33) { net.lastIn = now; broadcast('u', { t: 'i', i: localInput() }); }
    if (serveRequest) { broadcast('r', { t: 'sv', k: human && human.serveKind }); if (human) human.serveKind = null; }
  }
  if (state === 'over' && serveRequest) { leaveLobby(); state = 'menu'; players = []; human = null; ball = null; msgEl.textContent = ''; }
  serveRequest = false;
}
