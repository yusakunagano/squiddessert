const RK = { name: 'tennis-name', mine: 'tennis-mine', col: 'tennisPlays', size: 100, weekMin: 10, anon: '名無しさん' };
let rkTab = 'all', rkLast = null, rkLastId = null, rkCache = {};
function lsGet(k, d){ try { const v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } }
function lsSet(k, v){ try { localStorage.setItem(k, v); } catch (e) {} }
function rkDayStart(){ const j = new Date(Date.now() + 9 * 3600e3); return new Date(Date.UTC(j.getUTCFullYear(), j.getUTCMonth(), j.getUTCDate())); }
function rkWeekSince(){ return new Date(rkDayStart().getTime() - 6 * 86400e3 - 9 * 3600e3); }
async function rkWeekRows(){
  const h = rkCache.week; if (h && Date.now() - h.at < 180000) return h.rows;
  const { F, db } = await fb();
  const snap = await F.getDocs(F.query(F.collection(db, RK.col), F.where('createdAt', '>=', rkWeekSince()), F.limit(2000)));
  const rows = snap.docs.map(d => ({ id: d.id, v: d.data() })).sort((a, b) => b.v.score - a.v.score);
  rkCache.week = { at: Date.now(), rows }; return rows;
}
function rkMineAdd(e){
  let rows = []; try { rows = JSON.parse(lsGet(RK.mine, '[]')) || []; } catch (x) {}
  const at = Date.now(); rows.push({ ...e, at }); rows.sort((a, b) => b.score - a.score || a.at - b.at); rows = rows.slice(0, 10);
  lsSet(RK.mine, JSON.stringify(rows)); const i = rows.findIndex(r => r.at === at); rkLast = at; return i < 0 ? 0 : i + 1;
}
async function rkSubmit(name, e){
  const box = document.getElementById('rsRank'), form = document.getElementById('rsSubmit');
  if (form) form.classList.add('hidden');
  lsSet(RK.name, name);
  box.textContent = `「${name}」でランキングに登録中…`;
  try {
    const { F, db, uid } = await fb();
    const ref = F.doc(F.collection(db, RK.col));
    await F.setDoc(ref, { name, score: e.score, char: e.char, won: e.won, level: e.level, gps: e.gps, uid, createdAt: F.serverTimestamp() });
    rkLastId = ref.id; rkCache = {};
    const [rows, cnt] = await Promise.all([rkWeekRows(), F.getCountFromServer(F.query(F.collection(db, RK.col), F.where('score', '>', e.score)))]);
    const wk = rows.length >= RK.weekMin ? rows.filter(r => r.v.score > e.score).length + 1 : null, all = cnt.data().count + 1;
    if (!box.isConnected) return;
    box.innerHTML = `<span class="ok">「${name}」で登録しました</span>` + (wk ? `<span>週間 <b class="${wk <= 10 ? 'top' : ''}">${wk}位</b></span>` : '') + `<span>総合 <b class="${all <= 10 ? 'top' : ''}">${all}位</b></span>` + `<a href="#" id="rsRename">名前を変える</a>`;
    document.getElementById('rsRename').onclick = ev => { ev.preventDefault(); const n = prompt('次の試合から使う名前（12文字まで）', lsGet(RK.name, '')); if (n && n.trim()) lsSet(RK.name, n.trim().slice(0, 12)); };
  } catch (x) { console.error(x); if (box.isConnected) { box.textContent = 'ランキングに登録できませんでした（' + (x.code || x.name || 'error') + '）。'; if (form) form.classList.remove('hidden'); } }
}
function rankAfterMatch(e){
  const box = document.getElementById('rsRank'), place = rkMineAdd(e);
  if (place === 1) box.innerHTML = '<span class="ok">自己ベスト更新！</span>'; else if (place > 1) box.innerHTML = `<span>自分の記録で ${place}位</span>`;
  if (!(e.score > 0)) { box.innerHTML += '<span>0点はランキングに載りません</span>'; return; }
  const saved = lsGet(RK.name, '');
  if (saved) { rkSubmit(saved, e); return; }
  const form = document.getElementById('rsSubmit'); form.classList.remove('hidden');
  const go = n => { n = (n || '').trim().slice(0, 12); if (!n) { document.getElementById('rsName').focus(); return; } rkSubmit(n, e); };
  document.getElementById('rsSend').onclick = () => go(document.getElementById('rsName').value);
  document.getElementById('rsAnon').onclick = () => go(RK.anon);
}
const CROWN = ['#f5c542', '#c9ced6', '#d08a4a'];
async function showRanking(){
  const ov = document.getElementById('rankOv'), wt = document.querySelector('[data-rk="weekly"]'); ov.classList.remove('hidden');
  wt.classList.add('hidden'); if (rkTab === 'weekly') rkTab = 'all';
  renderRanking();
  try { const w = await rkWeekRows(); if (w.length >= RK.weekMin) { wt.classList.remove('hidden'); if (rkTab === 'all' && !ov.dataset.seen) { rkTab = 'weekly'; renderRanking(); } } } catch (e) {}
  ov.dataset.seen = 1;
}
async function renderRanking(){
  const list = document.getElementById('rkList'), st = document.getElementById('rkStatus'), want = rkTab;
  document.querySelectorAll('[data-rk]').forEach(b => b.classList.toggle('on', b.dataset.rk === rkTab));
  list.innerHTML = ''; st.textContent = '読み込み中…'; st.classList.remove('hidden');
  const nameOf = id => (CHARS.find(c => c.id === id) || {}).name || '';
  const draw = (rows, mine) => {
    if (!rows.length) { st.textContent = mine ? 'まだ記録がありません。試合をするとここに残ります。' : 'まだ誰も登録していません。最初の1人になろう！'; return; }
    st.classList.add('hidden'); let pos = 0, prev = null;
    rows.forEach((r, i) => { const v = r.v || r; if (v.score !== prev) { pos = i + 1; prev = v.score; }
      const li = document.createElement('li'); li.className = (pos <= 3 ? 'top ' : '') + ((mine ? v.at === rkLast : r.id === rkLastId) ? 'me' : '');
      const d = v.at ? new Date(v.at) : null;
      li.innerHTML = `<span class="pos">${pos <= 3 ? `<i style="background:${CROWN[pos - 1]}">${pos}</i>` : pos}</span><span class="who"></span><span class="chr">${nameOf(v.char)}${v.won ? '' : '（負け）'}</span><span class="pts">${(v.score || 0).toLocaleString('ja-JP')}</span>`;
      li.querySelector('.who').textContent = mine ? (d ? `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` : '') : v.name;
      list.appendChild(li); });
  };
  if (want === 'mine') { let rows = []; try { rows = JSON.parse(lsGet(RK.mine, '[]')) || []; } catch (x) {} draw(rows, true); return; }
  try {
    let rows;
    if (want === 'weekly') rows = (await rkWeekRows()).slice(0, RK.size);
    else { const h = rkCache.all; if (h && Date.now() - h.at < 180000) rows = h.rows; else { const { F, db } = await fb(); const snap = await F.getDocs(F.query(F.collection(db, RK.col), F.orderBy('score', 'desc'), F.limit(RK.size))); rows = snap.docs.map(d => ({ id: d.id, v: d.data() })); rkCache.all = { at: Date.now(), rows }; } }
    if (want === rkTab) draw(rows, false);
  } catch (x) { console.error(x); if (want === rkTab) st.textContent = 'ランキングを読み込めませんでした（' + (x.code || x.name || 'error') + '）。'; }
}
