// ---- ツアー：1試合ずつこなして世界ランキングを上げる（ネットのランキングとは別。この端末だけ）----
let career = null;
const CR_KEY = 'tennis-career';
const CR_NAMES = (() => { // 架空の選手100人（毎回同じ顔ぶれ）
  const fam = ['ベルナール','コヴァル','シルバ','タナベ','ミュラー','ロッシ','ノヴァク','カーター','イワノフ','サトウ','ガルシア','フォンテ','リンド','オカダ','マルタン','ペトロフ','クーパー','ヤマモト','ルイス','ハンセン','デュボワ','キム','モレノ','ホフマン','ニールセン','アベ','ブラウン','チェン','ヴェガ','ソレンセン','オルセン','バルガス','ケラー','フジタ','ラーセン','コスタ','ウォルシュ','モリタ','グラント','ベッカー'];
  let sd = 7; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647, out = [];
  while (out.length < 120) { const n = 'ABCDEFGHIJKLMNOPRSTVW'[Math.floor(rnd() * 21)] + '.' + fam[Math.floor(rnd() * fam.length)]; if (!out.includes(n)) out.push(n); }
  return out; })();
const JP_N = 100, WD_N = 100, JP_UP = 5; // 日本ツアーは100人。5位以内に入るとワールドツアーへ
const JP_NAMES = (() => { // 日本ツアーの架空の選手（毎回同じ顔ぶれ）
  const fam = ['佐藤','鈴木','高橋','田中','伊藤','渡辺','山本','中村','小林','加藤','吉田','山田','佐々木','山口','松本','井上','木村','林','斎藤','清水','山崎','森','池田','橋本','阿部','石川','前田','藤田','小川','岡田','後藤','長谷川'];
  const giv = ['翔','蓮','大翔','悠真','陽向','湊','樹','颯','蒼','律','健太','拓海','優','直樹','亮','誠','航','海斗','隼','陸'];
  let sd = 11; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647, out = [];
  while (out.length < 120) { const n = fam[Math.floor(rnd() * fam.length)] + ' ' + giv[Math.floor(rnd() * giv.length)]; if (!out.includes(n)) out.push(n); }
  return out; })();
function crBlank(n){ return { rank: n, best: n, w: 0, l: 0, streak: 0 }; }
function crLoad(){ let d = null; try { d = JSON.parse(localStorage.getItem(CR_KEY)); } catch (e) {}
  if (d && !d.jp) d = { jp: Object.assign(crBlank(JP_N), { best: JP_UP }), wd: { rank: d.rank, best: d.best, w: d.w, l: d.l, streak: d.streak }, open: true, stage: 'wd', last: d.last }; // 前のツアーで遊んでいた人はワールドツアーから
  d = d || { jp: crBlank(JP_N), wd: crBlank(WD_N), open: false, stage: 'jp', last: Date.now() };
  const days = Math.floor((Date.now() - (d.last || Date.now())) / 86400000); // 試合をしないとランキングが下がる（1日ごとに2つ）
  const t = d[d.stage], N = d.stage === 'jp' ? JP_N : WD_N;
  if (days >= 1) { d.decay = Math.min(N - t.rank, days * 2); t.rank = Math.min(N, t.rank + d.decay); d.last += days * 86400000; } else d.decay = 0;
  return d; }
function crSave(d){ try { localStorage.setItem(CR_KEY, JSON.stringify({ jp: d.jp, wd: d.wd, open: d.open, stage: d.stage, last: d.last })); } catch (e) {} }
function crTable(rank, jp){ const t = [], N = jp ? JP_N : WD_N, names = jp ? JP_NAMES : CR_NAMES; let k = 0; for (let r = 1; r <= N; r++) t.push(r === rank ? { r, me: true, name: myChar.name + '（あなた）' } : { r, name: names[k++] }); return t; }
function showCareer(){
  const d = crLoad(); crSave(d); career = { d };
  const jp = d.stage === 'jp', t = d[d.stage], N = jp ? JP_N : WD_N;
  // 相手：自分より少し上〜すぐ下の選手
  const lo = Math.max(1, t.rank - 6), hi = Math.min(N, t.rank + 2), cand = crTable(t.rank, jp).filter(x => !x.me && x.r >= lo && x.r <= hi);
  const o = cand[Math.floor(Math.random() * cand.length)], [base, base2] = shuffle(CHARS.filter(c => c !== myChar && !c.jr));
  const two = mode === 'doubles', near = crTable(t.rank, jp).filter(x => !x.me && x.r !== o.r).sort((a, b) => Math.abs(a.r - o.r) - Math.abs(b.r - o.r))[0]; // ダブルスでは順位の近い選手と組んでくる
  // 日本ツアー：えらんだ強さ（やさしい・ふつう・つよい）を基準に、上位ほど少し強い。ワールドツアー：強さはランキングだけで決まる
  const lv = jp ? Math.max(0, Math.min(3, userLv + (o.r <= 10 ? 1 : 0) - (o.r > 60 && userLv > 0 ? 1 : 0))) : (o.r > 60 ? 1 : o.r > 35 ? 2 : o.r > 10 ? 3 : 4);
  career.opp = { rank: o.r, name: o.name, lv, char: Object.assign({}, base, { name: o.name }), mate: Object.assign({}, base2, { name: near.name }), ids: [base.id, base2.id] };
  const el = document.getElementById('bracket'); menu.classList.add('hidden'); el.classList.remove('hidden');
  const rows = crTable(t.rank, jp).filter(x => jp || Math.abs(x.r - t.rank) <= 5 || x.r <= 3);
  const tabs = d.open ? `<div class="row crTabs"><button data-st="jp" class="${jp ? '' : 'sub'}">日本ツアー</button><button data-st="wd" class="${jp ? 'sub' : ''}">ワールドツアー</button></div>` : '';
  const goal = jp ? (d.open ? '<div class="crGoal">ワールドツアーに挑戦できます！</div>' : `<div class="crGoal">${JP_UP}位以内に入るとワールドツアーへ！</div>`) : '';
  el.innerHTML = `${tabs}<div class="crHead"><small>${jp ? 'JAPAN TOUR' : 'ACE OPEN WORLD TOUR'}</small><h1>${jp ? '日本ランキング' : '世界ランキング'}</h1><div class="crRank"><b>${t.rank}</b><span>位</span></div>
      <div class="crStat">${t.w}勝 ${t.l}敗　最高 ${t.best}位${t.streak > 1 ? `　🔥${t.streak}連勝中` : ''}</div>${d.decay ? `<div class="crDecay">試合をしていない間に ${d.decay} 位さがりました</div>` : ''}${goal}</div>
    <div class="round crList${jp ? ' jpList' : ''}">${rows.map((x, i) => `${i > 0 && x.r - rows[i - 1].r > 1 ? '<div class="crGap">⋮</div>' : ''}<div class="mt${x.me ? ' me' : ''}${x.r === o.r ? ' opp' : ''}"><span>${x.r}位</span><span>${x.name}</span><span>${x.r === o.r ? '次の相手' : ''}</span></div>`).join('')}</div>
    <div>${two ? 'ダブルス　' : ''}次の相手：<b>${o.name}${two ? '・' + near.name : ''}</b>（${o.r}位${two ? '・' + near.r + '位' : ''}${jp ? '・CPU ' + LV_NAME[lv] : ''}）　3セットマッチ（2セット先取・1セット${gamesPerSet}ゲーム）</div>
    ${jp ? '' : '<div class="crGoal" style="opacity:.75;font-size:12px">ワールドツアーには強さの設定はありません。上位の選手ほど強くなります</div>'}
    <div class="row"><button id="brGo">試合開始 <svg class="chev" viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg></button><button id="brQuit" class="sub">やめる</button></div>`;
  if (jp) {
    const list = el.querySelector('.jpList'), me = list.querySelector('.me');
    list.scrollTop = me.offsetTop - (list.clientHeight - me.offsetHeight) / 2;
  }
  document.getElementById('brGo').onclick = () => { el.classList.add('hidden'); startMatch(); };
  document.getElementById('brQuit').onclick = () => { crEnd(); el.classList.add('hidden'); toMenu(); };
  el.querySelectorAll('[data-st]').forEach(b => b.onclick = () => { if (d.stage === b.dataset.st) return; d.stage = b.dataset.st; crSave(d); showCareer(); });
}
function crEnd(){ level = userLv; career = null; SETS_TO_WIN = 2; }
function crAfter(won){ // 勝てば上がり、連勝でさらに上がる。負けると少し下がる
  const d = career.d, o = career.opp, jp = d.stage === 'jp', t = d[d.stage], N = jp ? JP_N : WD_N, before = t.rank, wasOpen = d.open;
  if (won) {
    t.streak++; t.w++;
    let gain = 2 + Math.min(6, t.streak) + Math.max(0, t.rank - o.rank) * 0.6 + (t.rank > 50 ? 2 : 0);
    if (t.rank <= 30) gain *= 0.6;
    if (t.rank <= 10) gain = Math.min(gain, 2);
    gain = Math.max(1, Math.round(gain)); t.rank = Math.max(1, t.rank - gain); }
  else { t.streak = 0; t.l++; t.rank = Math.min(N, t.rank + 1 + (o.rank > t.rank ? 2 : 0) + (t.rank <= 10 ? 1 : 0)); }
  t.best = Math.min(t.best, t.rank); d.last = Date.now();
  const promoted = jp && !wasOpen && t.rank <= JP_UP; if (promoted) { d.open = true; d.stage = 'wd'; } // 日本で5位以内 → ワールドツアーへ
  crSave(d);
  return { before, after: t.rank, jp, promoted }; }
// ---- トーナメント（8人）と、試合後の表彰 ----
let tour = null; // { slots:[8人], round:0..2, results:[[勝者...]], opp, roundName }
const ROUND_NAME = ['準々決勝', '準決勝', '決勝'];
function startTournament(){
  const others = shuffle(CHARS.filter(c => c !== myChar && !c.jr));
  tour = { slots: [myChar, ...others], round: 0, alive: [myChar, ...others] };
  showBracket();
}
function roundPairs(list){ const p = []; for (let i = 0; i < list.length; i += 2) p.push([list[i], list[i + 1]]); return p; }
function showBracket(){
  const el = document.getElementById('bracket'); menu.classList.add('hidden'); el.classList.remove('hidden');
  const pairs = roundPairs(tour.alive), me = pairs.find(q => q.includes(myChar));
  tour.opp = me[0] === myChar ? me[1] : me[0]; tour.roundName = ROUND_NAME[tour.round];
  el.innerHTML = `<h1 style="margin:0">🏟️ トーナメント</h1><h2 style="margin:0">${tour.roundName}</h2>
    <div class="round">${pairs.map(q => `<div class="mt${q.includes(myChar) ? ' me' : ''}"><span>${q[0].name}${q[0] === myChar ? '（あなた）' : ''}</span><span>vs</span><span>${q[1].name}${q[1] === myChar ? '（あなた）' : ''}</span></div>`).join('')}</div>
    <div>次の相手：<b>${tour.opp.name}</b>　${tour.opp.note}</div>
    <div class="row"><button id="brGo">試合開始</button><button id="brQuit" class="sub">やめる</button></div>`;
  document.getElementById('brGo').onclick = () => { el.classList.add('hidden'); startMatch(); };
  document.getElementById('brQuit').onclick = () => { tour = null; el.classList.add('hidden'); toMenu(); };
}
// ゲーム／セットが終わるたびの切り替え画面（斜めの帯がすべり込み、大きな文字がたたきつけられる）
function gameCard(big, line, score, mine){
  if (online && net.role !== 'host') return false;
  const el = document.getElementById('gcard');
  el.className = mine ? 'mine' : 'opp';
  el.innerHTML = `<i class="gb1"></i><i class="gb2"></i><div class="gIn"><div class="gBig" data-t="${big}">${big}</div><div class="gLine">${line}</div><div class="gSc">${score}</div></div>`;
  void el.offsetWidth; el.classList.add('show'); msgEl.textContent = '';
  if (mine) playCrowd(true, .8);
  clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('show'), 2500);
  return true;
}
function confetti(){
  const el = document.getElementById('result'), cols = ['#f2d43d', '#ff4fa3', '#2fbf71', '#3a7bd5', '#ff8a1f', '#ffffff'];
  for (let i = 0; i < 90; i++) { const c = document.createElement('i'); c.className = 'confetti'; c.style.left = Math.random() * 100 + '%'; c.style.background = cols[i % cols.length]; c.style.animationDuration = (2.5 + Math.random() * 2.5) + 's'; c.style.animationDelay = Math.random() * 1.2 + 's'; el.appendChild(c); }
}
// 試合のスコア：勝ち・取ったゲームと点・取られた点・使った技の数に、CPUの強さ・選手の弱さ・試合の長さで倍率をかける
function matchScore(won){
  const me = myTeam(), games = (score.hist || []).reduce((a, g) => a + g[me], 0) + score.games[me];
  const setsLost = score.sets ? score.sets[1 - me] : 0, r = rec || { won: 0, lost: 0, tech: new Set() };
  const rows = [];
  if (won) rows.push(['勝利', 4000]);
  if (won && setsLost === 0) rows.push(['セットを取られずに勝利', 2500]);
  else if (setsLost) rows.push([`取られたセット ×${setsLost}`, -setsLost * 800]);
  rows.push([`取ったゲーム ×${games}`, games * 150]);
  rows.push([`取ったポイント ×${r.won}`, r.won * 20]);
  rows.push([`取られたポイント ×${r.lost}`, -r.lost * 70]);
  if (r.lost === 0 && r.won > 0) rows.push(['完封（1点も取られない）', 3000]);
  rows.push([`使った技 ${r.tech.size}種類`, r.tech.size * 150]);
  const plus = rows.reduce((a, x) => a + Math.max(0, x[1]), 0);
  const raw = Math.max(Math.round(plus * 0.3), rows.reduce((a, x) => a + x[1], 0)); // 減点が大きくても、取った分の3割は残す
  const tot = Object.values(myChar.st).reduce((a, b) => a + b, 0);
  const mults = [
    ['選手 ' + myChar.name, +(1 + Math.max(0, 23 - tot) * 0.12).toFixed(2)], // 弱い選手ほど大きい（キッズは×2.8）
    ['CPU ' + LV_NAME[level], [0.6, 1, 1.5, 2, 2.6][level]],
    [`1セット${gamesPerSet}ゲーム`, { 1: 1, 3: 1.6, 6: 2.5 }[gamesPerSet] || 1],
  ];
  if (mode === 'doubles') mults.push(['ダブルス', 0.9]);
  if (!won) mults.push(['負け', 0.5]);
  const mul = mults.reduce((a, x) => a * x[1], 1);
  return { score: Math.round(raw * mul), raw, rows, mults, mul, tech: [...r.tech].map(k => TECH_NAME[k] || k) };
}
// 試合が終わったとき：勝てばトロフィー、負ければ「残念でした」
function matchOver(won){
  const el = document.getElementById('result'), sc = score.sets ? `セット ${score.sets[myTeam()]}-${score.sets[1 - myTeam()]}` : '';
  const me = myTeam(), hist = (score.hist || []).map(g => `<td>${g[me]}</td>`).join(''), histO = (score.hist || []).map(g => `<td>${g[1 - me]}</td>`).join('');
  const board = `<table class="rBoard"><tr><th>${teamName(me)}</th>${hist}<td class="rs">${score.sets ? score.sets[me] : ''}</td></tr><tr><th>${teamName(1 - me)}</th>${histO}<td class="rs">${score.sets ? score.sets[1 - me] : ''}</td></tr></table>`;
  const ms = matchScore(won), fmtN = n => n.toLocaleString('ja-JP');
  const scorePanel = `<div class="rScore">
      <div class="rsHead"><span>SCORE</span><b id="rsNum">0</b></div>
      <ul class="rsRows">${ms.rows.map(([k, v], i) => `<li style="--d:${1.6 + i * 0.12}s"><span>${k}</span><b class="${v < 0 ? 'neg' : ''}">${v < 0 ? '−' : '+'}${fmtN(Math.abs(v))}</b></li>`).join('')}</ul>
      <div class="rsMul">${ms.mults.map(([k, v]) => `<span>${k} <b>×${v}</b></span>`).join('')}</div>
      ${ms.tech.length ? `<div class="rsTech">${ms.tech.map(t => `<i>${t}</i>`).join('')}</div>` : ''}
      <div class="rsRank" id="rsRank"></div>
      <div class="rsSubmit hidden" id="rsSubmit"><input id="rsName" maxlength="12" placeholder="ランキングの名前"><button id="rsSend">登録</button><button id="rsAnon" class="sub">名無しで登録</button></div>
    </div>`;
  const page = (kind, word, sub, icon, btn) => `<div class="rRays"></div><div class="rFlash"></div><div class="rStripe"></div>
    <div class="rIn ${kind}"><div class="rHero">${vsPics(kind)}<div class="rIcon">${icon}</div><div class="rWord" data-t="${word}">${word}</div><div class="rSub">${sub}</div>${board}</div>
    ${scorePanel}
    <div class="row">${btn}<button id="rsRankBtn" class="sub">ランキング</button></div></div>`;
  const toM = '<button id="rsMenu">メニューへ</button>';
  function vsPics(kind){ // 自分と相手の写真（負けた側は色を落とす）
    const opp = (tour && tour.opp) || ((players.find(q => q.team !== me) || {}).char) || null;
    const pic = (c, cls) => c ? `<div class="rPic ${cls}">${c.photo ? `<img src="${c.photo}" alt="">` : ''}<span>${c.name}</span></div>` : '';
    const lose = kind === 'lose';
    return `<div class="rPics">${pic(myChar, lose ? 'down' : 'up')}<b class="rVs">VS</b>${pic(opp, lose ? 'up' : 'down')}</div>`;
  }
  let win = won;
  if (tour) {
    // ほかの試合はランダムに勝者を決める
    const pairs = roundPairs(tour.alive), next = [];
    for (const q of pairs) next.push(q.includes(myChar) ? (won ? myChar : tour.opp) : q[Math.random() < 0.5 ? 0 : 1]);
    const rName = tour.roundName;
    if (!won) { el.innerHTML = page('lose', 'DEFEAT', `${rName}で ${tour.opp.name} に敗退`, '😤', toM); tour = null; }
    else if (next.length === 1) { el.innerHTML = page('champ', 'CHAMPION', `${myChar.name} がトーナメント優勝！`, '🏆', toM); tour = null; }
    else { tour.alive = next; tour.round++; el.innerHTML = page('win', 'VICTORY', `${rName} 突破！ 次は ${ROUND_NAME[tour.round]}`, '🎾', '<button id="rsNext">次へ <svg class="chev" viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg></button>'); win = 'round'; }
  } else if (career) {
    const r = crAfter(!!won), diff = r.before - r.after, ch = diff > 0 ? `${r.before}位 → <b>${r.after}位</b>（${diff}位アップ）` : diff < 0 ? `${r.before}位 → <b>${r.after}位</b>（${-diff}位ダウン）` : `${r.after}位のまま`;
    const btn = '<button id="crNext">ツアーへ <svg class="chev" viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg></button><button id="crQuit" class="sub">メニューへ</button>';
    const lbl = (r.jp ? '日本ランキング ' : '世界ランキング ') + ch + (r.promoted ? '<br>🎉 日本ツアー5位以内！ <b>ワールドツアー</b>に進出！' : '');
    el.innerHTML = won ? page('win', 'VICTORY', lbl, r.promoted ? '🌏' : '📈', btn) : page('lose', 'DEFEAT', lbl, '📉', btn);
    win = won ? 'round' : false;
  } else {
    el.innerHTML = won ? page('champ', 'VICTORY', `${myChar.name} の勝利！`, '🏆', toM) : page('lose', 'DEFEAT', `${teamName(1)} に敗れました`, '😤', toM);
  }
  el.className = win === true ? 'rwin' : win === 'round' ? 'rwin' : 'rlose';
  if (win) { setTimeout(confetti, 600); playCrowd(true, 1); setTimeout(() => playCrowd(true, 1), 1600); }
  el.classList.remove('hidden');
  countUp(document.getElementById('rsNum'), ms.score, 1.5 + ms.rows.length * 0.12);
  rankAfterMatch({ score: ms.score, won: !!won, char: myChar.id, level, gps: gamesPerSet });
  document.getElementById('rsRankBtn').onclick = () => showRanking();
  const m = document.getElementById('rsMenu'); if (m) m.onclick = () => toMenu();
  const n = document.getElementById('rsNext'); if (n) n.onclick = () => { el.classList.add('hidden'); state = 'menu'; showBracket(); };
  const cn = document.getElementById('crNext'); if (cn) cn.onclick = () => { el.classList.add('hidden'); state = 'menu'; showCareer(); };
  const cq = document.getElementById('crQuit'); if (cq) cq.onclick = () => { crEnd(); toMenu(); };
}
function countUp(el, to, delay){
  const t0 = performance.now() + delay * 1000, dur = 1100;
  const f = now => { const k = Math.max(0, Math.min(1, (now - t0) / dur)); el.textContent = Math.round(to * (1 - Math.pow(1 - k, 3))).toLocaleString('ja-JP'); if (k < 1 && el.isConnected) requestAnimationFrame(f); else if (k >= 1) el.classList.add('done'); };
  requestAnimationFrame(f);
}
