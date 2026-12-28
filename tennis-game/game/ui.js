document.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => {
  mode = b.dataset.mode; sel('[data-mode]', b);
  document.getElementById('posBox').classList.toggle('hidden', mode !== 'doubles');
});
document.querySelectorAll('[data-pos]').forEach(b => b.onclick = () => { pos = b.dataset.pos; sel('[data-pos]', b); });

const surfNote = () => { const n = document.getElementById('surfNote'); if (n) n.textContent = surfSel === 'random' ? '試合ごとにハード・クレー・芝からえらぶ' : SURF[surfSel].note; };
setTimeout(surfNote, 0);
document.querySelectorAll('[data-surf]').forEach(b => b.onclick = () => { surfSel = b.dataset.surf; sel('[data-surf]', b); surfNote(); });
document.querySelectorAll('[data-lv]').forEach(b => b.onclick = () => { level = userLv = +b.dataset.lv; sel('[data-lv]', b); });
function sel(q, b){ document.querySelectorAll(q).forEach(x => x.classList.remove('sel')); b.classList.add('sel'); }
document.getElementById('start').onclick = () => { online = false; wipe(() => { if (fmt === 'career') showCareer(); else if (fmt === 'tour' && mode === 'singles' && !myChar.jr) startTournament(); else startMatch(); }); };
// 選手カード（スポーツゲームのカード風。横にスクロールして選ぶ）
function charSVG(c){ // 選手の上半身の絵（髪型・肌・シャツ・ヘアバンドから描く）
  const hc = c.hairC, sk = c.skin, sh = c.shirt, f = c.sex === 'f';
  const hair = {
    short: `<path d="M62 58c0-22 14-34 38-34s38 12 38 34c-6-10-18-14-38-14s-32 4-38 14z" fill="${hc}"/>`,
    crop: `<path d="M64 56c0-18 14-28 36-28s36 10 36 28c-8-8-20-10-36-10s-28 2-36 10z" fill="${hc}"/>`,
    curly: `<g fill="${hc}">${[[66,52],[76,38],[90,30],[106,29],[120,34],[132,46],[136,58],[64,62],[84,40],[112,40]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="11"/>`).join('')}</g>`,
    long: `<path d="M60 60c0-24 16-36 40-36s40 12 40 36v46c-6 6-12 6-14 0V66c-6-8-16-12-26-12s-20 4-26 12v40c-2 6-8 6-14 0z" fill="${hc}"/>`,
    bun: `<circle cx="100" cy="20" r="14" fill="${hc}"/><path d="M62 58c0-22 14-34 38-34s38 12 38 34c-6-10-18-14-38-14s-32 4-38 14z" fill="${hc}"/>`,
    bob: `<path d="M58 62c0-26 16-38 42-38s42 12 42 38v26c-4 4-10 4-12 0V64c-8-8-18-10-30-10s-22 2-30 10v24c-2 4-8 4-12 0z" fill="${hc}"/>`,
  }[c.hair] || '';
  const band = c.band ? `<path d="M62 54c10-6 24-9 38-9s28 3 38 9l-1 8c-10-5-23-8-37-8s-27 3-37 8z" fill="${c.band}"/>` : '';
  return `<svg viewBox="0 0 200 200" class="pv">
    <path d="M30 200c4-40 30-62 70-62s66 22 70 62z" fill="${sh}"/><path d="M80 140l20 22 20-22" fill="none" stroke="rgba(255,255,255,.55)" stroke-width="5"/>
    <rect x="88" y="104" width="24" height="30" rx="8" fill="${sk}"/>
    ${c.hair === 'long' || c.hair === 'bob' ? hair : ''}
    <ellipse cx="100" cy="72" rx="${f ? 33 : 35}" ry="${f ? 38 : 40}" fill="${sk}"/>
    <ellipse cx="66" cy="76" rx="6" ry="9" fill="${sk}"/><ellipse cx="134" cy="76" rx="6" ry="9" fill="${sk}"/>
    ${c.hair === 'long' || c.hair === 'bob' ? `<path d="M64 62c6-14 20-20 36-20s30 6 36 20c-8-6-20-9-36-9s-28 3-36 9z" fill="${hc}"/>` : hair}${band}
    <path d="M80 70q7-4 13 0M107 70q7-4 13 0" stroke="#2a1a10" stroke-width="3" fill="none" stroke-linecap="round"/>
    <circle cx="87" cy="80" r="3.5" fill="#1a1010"/><circle cx="113" cy="80" r="3.5" fill="#1a1010"/>
    <path d="M90 96q10 7 20 0" stroke="#7a3a2a" stroke-width="3" fill="none" stroke-linecap="round"/>
    <g transform="rotate(${c.lefty ? -28 : 28} 100 100)"><ellipse cx="${c.lefty ? 30 : 170}" cy="70" rx="20" ry="27" fill="none" stroke="#e8e8e8" stroke-width="5"/><path d="M${c.lefty ? 30 : 170} 97v40" stroke="#333" stroke-width="7" stroke-linecap="round"/></g>
  </svg>`;
}
{ const grid = document.getElementById('charGrid');
  const tot = c => Object.entries(c.st).reduce((x, [k, y]) => x + (k === 'men' ? 0 : y), 0); // 総合値はメンタルを除いた6つで
  const ovr = c => Math.round(40 + tot(c) * 2); // 総合値（カードの大きな数字）
  const val = n => 40 + n * 11; // 能力1〜5 → 51〜95
  grid.innerHTML = CHARS.map((c, i) => { const o = ovr(c), tier = c.jr ? 'jr' : o >= 83 ? 'gold' : o >= 80 ? 'silver' : 'bronze';
    return `<button class="cc ${tier}${i === 0 ? ' sel' : ''}" data-ch="${i}" style="--sh:${c.shirt}">
      <div class="cTop"><svg class="cBg" viewBox="0 0 200 150" preserveAspectRatio="none"><g fill="rgba(255,255,255,.16)"><path d="M120 0h26L70 150H44z"/><path d="M160 0h12L96 150H84z"/></g><text x="196" y="146" text-anchor="end" font-size="64" font-weight="900" fill="rgba(255,255,255,.18)" font-style="italic">${c.lefty ? 'L' : 'R'}</text></svg><div class="cOvr"><b>${o}</b><span>${c.lefty ? 'LEFT' : 'RIGHT'}</span><span>${c.oneBH ? '1HB' : '2HB'}</span></div>${c.photo ? `<img class="ph" src="${c.photo}" alt="">` : charSVG(c)}</div>
      <div class="cName">${c.name}</div>
      <div class="cMeta">${c.jr ? '学生・' : ''}${c.sex === 'f' ? '女子' : '男子'}・${Math.round(c.h * 100)}cm<br>スタミナ <span class="sta">${'★'.repeat(c.sta || 3)}${'☆'.repeat(5 - (c.sta || 3))}</span></div>
      <div class="cStats">${Object.keys(ST_NAME).map(k => `<div class="${c.st[k] >= 5 ? 'hi' : ''}"><b>${val(c.st[k])}</b><span>${ST_SHORT[k]}</span></div>`).join('')}</div>
      <div class="note">${c.note}</div></button>`; }).join('');
  const pickName = () => { document.getElementById('pickName').textContent = 'あなた：' + myChar.name; };
  pickName();
  { // 立体モーション：中央から離れたカードほど奥へ回り込む
    const cards = [...grid.querySelectorAll('.cc')];
    const upd3d = () => { const r = grid.getBoundingClientRect(), cx = r.left + r.width / 2;
      for (const c of cards) { const b = c.getBoundingClientRect(), d = ((b.left + b.width / 2) - cx) / b.width; const dd = Math.max(-2, Math.min(2, d));
        c.style.setProperty('--ry', (-dd * 16).toFixed(1) + 'deg'); c.style.setProperty('--tz', (-Math.abs(dd) * 40).toFixed(0) + 'px'); c.style.zIndex = 10 - Math.round(Math.abs(dd) * 3); } };
    grid.addEventListener('scroll', () => requestAnimationFrame(upd3d), { passive: true }); addEventListener('resize', upd3d);
    for (const c of cards) {
      c.addEventListener('pointermove', e => { const b = c.getBoundingClientRect(), x = (e.clientX - b.left) / b.width - 0.5, y = (e.clientY - b.top) / b.height - 0.5;
        c.style.setProperty('--py', (x * 18).toFixed(1) + 'deg'); c.style.setProperty('--px', (-y * 14).toFixed(1) + 'deg'); c.style.setProperty('--shine', (100 - (x + 0.5) * 100).toFixed(0) + '%'); });
      c.addEventListener('pointerleave', () => { c.style.setProperty('--py', '0deg'); c.style.setProperty('--px', '0deg'); c.style.setProperty('--shine', '120%'); });
    }
    const show = () => { cards.forEach((c, i) => { c.classList.remove('flyIn'); void c.offsetWidth; c.style.setProperty('--dl', (i * 0.06) + 's'); c.classList.add('flyIn'); }); setTimeout(upd3d, 30); };
    new MutationObserver(() => { if (!document.getElementById('menu').classList.contains('hidden')) show(); }).observe(document.getElementById('menu'), { attributes: true, attributeFilter: ['class'] });
    setTimeout(upd3d, 50);
  }
  grid.querySelectorAll('[data-ch]').forEach(b => b.onclick = () => { myChar = CHARS[+b.dataset.ch]; sel('#charGrid [data-ch]', b); pickName(); b.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' }); }); }
document.querySelectorAll('[data-fmt2]').forEach(b => b.onclick = () => { fmt = b.dataset.fmt2; sel('[data-fmt2]', b); });
document.querySelectorAll('[data-gps]').forEach(b => b.onclick = () => { gamesPerSet = +b.dataset.gps; sel('[data-gps]', b); });
document.querySelectorAll('[data-fmt]').forEach(b => b.onclick = () => { net.fmt = b.dataset.fmt; hostLobbyUpdate(); });
document.getElementById('hostBtn').onclick = () => hostRoom();
document.getElementById('joinBtn').onclick = () => joinRoom();
document.getElementById('lbStart').onclick = () => hostStart();
document.getElementById('lbLeave').onclick = () => leaveLobby();

// 画面切り替え：斜めの帯が横切り、隠れている間に画面を差し替える
function wipe(cb){
  const w = document.getElementById('wipe'); w.classList.remove('go'); void w.offsetWidth; w.classList.add('go');
  setTimeout(cb, 430); setTimeout(() => w.classList.remove('go'), 1050);
}
// The shared play link enters a CPU match without opening a tour or lobby.
const lobbyLink = /[?&](host|join|localsig|room)/.test(location.search);
const quickMatch = !VIEWER && !lobbyLink && new URLSearchParams(location.search).get('play') === 'medero';
{ const t = document.getElementById('title');
  if (VIEWER || lobbyLink || quickMatch) t.classList.add('hidden');
  const go = () => { audio(); musicStart('menu'); wipe(() => { t.classList.add('hidden'); menu.classList.remove('hidden'); }); };
  t.onclick = e => { if (e.target.closest('a') || e.target.closest('#rankOv') || e.target.closest('#tMusic')) return;
    if (!music.on && !e.target.closest('#tPlay') && lsGet('tennis-music', '1') !== '0') { audio(); musicStart(); return; } // 1回目のタップは音楽だけ
    go(); };
  if (!t.classList.contains('hidden')) { try { musicStart(); } catch (e) {} } // 自動再生が許されているブラウザではすぐ流れる
  const kick = () => { if (!t.classList.contains('hidden') || !menu.classList.contains('hidden')) { audio(); if (music.on && actx && actx.state !== 'running') actx.resume(); else musicStart(); } };
  addEventListener('keydown', kick, { once: true });
  document.getElementById('tOnline').onclick = e => { e.preventDefault(); audio(); musicStart('menu'); wipe(() => { t.classList.add('hidden'); menu.classList.remove('hidden'); setTimeout(() => document.getElementById('hostBtn').scrollIntoView({ block: 'center' }), 50); }); };
}
document.getElementById('rpBadge').onclick = document.getElementById('rpSkip').onclick = () => { if (replay) replay.skip = true; };
{ const b = document.getElementById('tMusic'), upd = () => { b.textContent = lsGet('tennis-music', '1') === '0' ? '♪ 音楽 OFF' : '♪ 音楽 ON'; }; upd();
  b.onclick = e => { e.stopPropagation(); audio(); const on = lsGet('tennis-music', '1') === '0'; lsSet('tennis-music', on ? '1' : '0'); upd(); if (on) musicStart(); else musicStop(); }; }
document.getElementById('tRank').onclick = e => { e.preventDefault(); e.stopPropagation(); showRanking(); };
document.getElementById('rankOv').onclick = e => { if (e.target.id === 'rankOv') e.currentTarget.classList.add('hidden'); };
document.getElementById('rkClose').onclick = () => document.getElementById('rankOv').classList.add('hidden');
document.querySelectorAll('[data-rk]').forEach(b => b.onclick = () => { rkTab = b.dataset.rk; renderRanking(); });
function toMenu(){ wipe(toMenu0); }
function toMenu0(){ crEnd(); document.getElementById('stamBox').classList.add('hidden'); musicStart('menu'); state = 'menu'; players = []; human = null; msgEl.textContent = ''; document.getElementById('result').classList.add('hidden'); menu.classList.remove('hidden'); }

const switchCamera = document.getElementById('switchCamera');
let courtLevel = new URLSearchParams(location.search).get('camera') === 'low';
function labelCamera(){
  switchCamera.querySelector('span').textContent = courtLevel ? '通常視点へ' : '低い視点へ';
}
labelCamera();
switchCamera.onclick = () => {
  courtLevel = !courtLevel;
  labelCamera();
  switchCamera.blur();
};

function updateMatchUI(){
  switchCamera.classList.toggle('hidden', VIEWER || !human || state==='menu' || state==='over' || !!replay?.live);
  { const inGame = state !== 'menu' && !!human && !VIEWER; document.getElementById('joy').classList.toggle('hidden', !inGame); document.getElementById('pad').classList.toggle('hidden', !inGame); }
  { const sv = state === 'serve' && human && servingPlayer() === human;
    if (sv !== lastPadServe) { lastPadServe = sv;
      for (const id of ['bPower', 'bLob', 'bDrop', 'bCut']) document.getElementById(id).classList.toggle('hidden', sv);
      for (const id of ['bFlat', 'bSlice', 'bKick']) document.getElementById(id).classList.toggle('hidden', !sv); } }
  // HUD
  if (score) {
    const names = ['0', '15', '30', '40'];
    const [a,b]=score.pts;
    const mt = myTeam(), ot = 1 - mt, cn = t => players.filter(p => p.team === t && p.char).map(p => p.char.name).join('・'), nm = t => online ? (t === 0 ? '青' : '赤') + (t === mt ? '(あなた)' : '') : (cn(t) || (t === 0 ? 'あなた' : 'CPU'));
    const sets = score.sets || [0, 0];
    const stamina=document.getElementById('stamBox'),op=players.find(q=>q.team!==mt);
    const bars=!!(human && op && !online);
    stamina.classList.toggle('hidden',!bars);
    if(bars){
      if(!stamina.children.length)stamina.innerHTML=['体力','相手'].map(label=>`<div class="sb">${label}<div class="bar"><i></i></div></div>`).join('');
      [human,op].forEach((q,i)=>{
        const bar=stamina.children[i].lastElementChild.firstElementChild;
        const level=Math.round((q.stam??1)*100);
        if(bar.dataset.level===String(level))return;
        bar.dataset.level=level;bar.style.width=level+'%';
        bar.style.background=level>60?'#4ade80':level>30?'#facc15':'#ef4444';
      });
    }
    const key=[mt,server,faults,a,b,...sets,...score.games,nm(mt),nm(ot)].join('/');
    if(hud.dataset.score!==key){
      hud.dataset.score=key;
      hud.innerHTML='<div class="scoreHead"><span></span><span>SET</span><span>GAME</span><span>PTS</span></div>';
      for(const team of [mt,ot]){
        const row=document.createElement('div');
        const lead=score.pts[team]-score.pts[1-team];
        const value=Math.min(a,b)>=3?(lead>0?'AD':lead<0?'–':'40'):names[score.pts[team]];
        for(const text of [nm(team),sets[team],score.games[team],value]){
          const cell=document.createElement('span');cell.textContent=text;row.appendChild(cell);
        }
        if(team===server)row.dataset.serve=faults?'②':'●';
        hud.appendChild(row);
      }
    }
  }
}
