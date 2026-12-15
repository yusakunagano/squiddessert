// ---- ポーズの登録簿と、ポーズ編集（index.html?editor）----
// どの画面でも：保存した手直し（localStorage）をポーズに反映する。ゲームにもそのまま効く
const POSE_PHASES = ['back1', 'back2', 'hit', 'mid', 'fol'];
const PHASE_NAME = { back1: '①テイクバック（高く引く）', back2: '②テイクバック（落とす）', hit: '③打点', mid: '④振り抜き途中', fol: '⑤フィニッシュ' };
const POSE_GROUP = { fvs: 'ギリギリのフォアボレー', bvs: 'ギリギリのバックボレー', fs: 'フォアストローク', fsl: 'フォアスライス', bsl: 'バックスライス', bs: 'バックストローク', bs1: 'バックストローク（片手）', fv: 'フォアボレー', bv: 'バックボレー', bvc: 'バックボレー（正面）', sm: 'サーブ・スマッシュ（打つ）', jk: 'エアK', bjk: 'ジャンプバック' };
const POSE_REG = {};
// 並び順：構え → サーブ（動きの順番どおり）→ 各ショット。編集画面ではグループごとにまとめて表示する
const POSE_GRP_OF = {};
const regPose = (k, name, pose, grp) => { POSE_REG[k] = { name, pose }; POSE_GRP_OF[k] = grp; };
regPose('READY', '構え（後ろ）', READY, '構え');
regPose('READY_NET', '構え（ネット前）', READY_NET, '構え');
regPose('SERVE_DRIB', 'サーブ①ボールをつく', SERVE_DRIB, 'サーブ（順番どおり）');
regPose('SERVE_TROPHY', 'サーブ②トロフィーポーズ', SERVE_TROPHY, 'サーブ（順番どおり）');
regPose('SERVE_DROP','サーブ・ラケットダウン',SERVE_DROP,'サーブ（順番どおり）');
regPose('SERVE_FINISH','サーブ・フィニッシュ',SERVE_FINISH,'サーブ（順番どおり）');
POSES.sm.fol = POSES.sm.mid; // 振り抜き途中とフィニッシュは同じポーズ（④を直せば両方変わる）
[['hit', '③打点'], ['mid', '④振り抜き〜フィニッシュ']].forEach(([ph, n]) => { if (POSES.sm && POSES.sm[ph]) regPose('sm.' + ph, 'サーブ' + n + '（スマッシュと共通）', POSES.sm[ph], 'サーブ（順番どおり）'); });
for (const k of Object.keys(POSE_GROUP)) for (const ph of POSE_PHASES) if (POSES[k] && POSES[k][ph] && !POSE_REG[k + '.' + ph] && !(k === 'sm' && ph === 'fol')) regPose(k + '.' + ph, (k === 'sm' ? 'スマッシュ' : POSE_GROUP[k]) + ' ' + PHASE_NAME[ph], POSES[k][ph], k === 'sm' ? 'スマッシュ（構え）' : POSE_GROUP[k]);
// 体全体の向き（yw）の初期値：フォアは少し右向き、バックは少し左向き（打ち終わりに近いほど正面へ戻る）
{ const YW = { back1: 0.3, back2: 0.35, hit: 0.2, mid: 0.1, fol: 0.05 };
  for (const [k, sg] of [['fs', 1], ['fsl', 1], ['bsl', -1], ['fvs', 1], ['bvs', -1], ['fv', 1], ['jk', 1], ['bs', -1], ['bs1', -1], ['bv', -1], ['bjk', -1]])
    for (const ph of POSE_PHASES) if (POSES[k] && POSES[k][ph] && POSES[k][ph].yw === undefined) POSES[k][ph].yw = sg * YW[ph]; }
const POSE_KEYS_ALL = ['h', 'l', 'yw', 'tw', 'bend', 'cr', 'sl', 'sr', 'kl', 'kr', 'eu', 'hy', 'hp', 'wr', 'wl', 'er', 'el', 'wf'];
const clonePose = (o) => JSON.parse(JSON.stringify(o));
const POSE_DEFAULT = {}; for (const k in POSE_REG) POSE_DEFAULT[k] = clonePose(POSE_REG[k].pose);
function applyPoseData(target, data){ for (const key of POSE_KEYS_ALL) { if (key in data) target[key] = Array.isArray(data[key]) ? data[key].slice() : data[key]; else if (!['h', 'r', 'l'].includes(key)) delete target[key]; } }
let poseEdits = {};
try { poseEdits = JSON.parse(localStorage.getItem('tennisPoseEdits') || '{}') || {}; } catch (e) { poseEdits = {}; }
for (const k in poseEdits) if (POSE_REG[k]) applyPoseData(POSE_REG[k].pose, poseEdits[k]);
// コピー用の文章：ポーズ名をつけて、直したポーズごとに並べる
function poseEditsText(){
  const keys = Object.keys(poseEdits);
  if (!keys.length) return '（まだ直したポーズはありません）';
  return 'テニスゲームのポーズの手直し：\n' + keys.map(k => `■ ${POSE_REG[k] ? POSE_REG[k].name : k}（${k}）\n` + JSON.stringify(poseEdits[k])).join('\n');
}
function savePoseEdits(){ try { localStorage.setItem('tennisPoseEdits', JSON.stringify(poseEdits)); } catch (e) {} }

let edPose = null, edKey = 'READY';
const ED_SLIDERS = [ // 並び：右手 → 左手 → 右足 → 左足 → 体（6番目はまとまりの見出し）
  ['h', 0, '右手：左右（＋が右）', -1, 1, '右手・ラケット'], ['h', 1, '右手：前後（＋が前）', -1, 1, '右手・ラケット'], ['h', 2, '右手：高さ', 0.2, 2.5, '右手・ラケット'],
  ['eu', -1, '右ひじを上げる', 0, 1, '右手・ラケット'], ['er', -1, '右ひじを伸ばす（＋）／たたむ（−）', -1, 1, '右手・ラケット'], ['wr', -1, '右手首を回す（手のひら上⇔下、一周できる）', -3.14, 3.14, '右手・ラケット'],
  ['wf', -1, '右手首を上下に曲げる（指を曲げる向き：手のひら側⇔手の甲側）', -1.5, 1.5, '右手・ラケット'],
  ['l', 0, '左手：左右', -1, 1, '左手'], ['l', 1, '左手：前後', -1, 1, '左手'], ['l', 2, '左手：高さ', 0.2, 2.5, '左手'], ['wl', -1, '左手首を回す（手のひら上⇔下、一周できる）', -3.14, 3.14, '左手'], ['el', -1, '左ひじを伸ばす（＋）／たたむ（−）', -1, 1, '左手'],
  ['sr', -1, '右足の前後', -0.6, 0.6, '右足'], ['kr', -1, '右足を上げる', 0, 0.7, '右足'],
  ['sl', -1, '左足の前後', -0.6, 0.6, '左足'], ['kl', -1, '左足を上げる', 0, 0.7, '左足'],
  ['yw', -1, '体全体の向き（足ごと、＋で右向き）', -1.6, 1.6, '体'], ['tw', -1, '上半身のひねり（＋で右を向く）', -2, 2, '体'], ['bend', -1, '前かがみ（＋）／反り（−）', -1.2, 1.2, '体'], ['cr', -1, 'ひざの曲げ（腰を落とす）', -0.1, 0.4, '体'],
  ['hy', -1, '顔の左右（＋で右を向く）', -1.2, 1.2, '体'], ['hp', -1, '顔の上下（＋で下を向く）', -0.8, 0.8, '体'],
];
// 一連の流れの確認：選んでいるポーズのグループ（サーブなら①〜⑤）を順番になめらかにつないで再生する
let edPlay = null; // { keys, t0, seg, loop }
function edPlayPose(){
  const P = edPlay, n = P.keys.length, seg = P.seg, t = ((performance.now() / 1000) - P.t0) / seg; // 1区間 seg 秒（つなぎ 75%＋止め 25%）
  if (n < 2) return POSE_REG[P.keys[0]].pose;
  let i = Math.floor(t); if (i >= n - 1) { if (P.loop) { P.t0 = (performance.now() / 1000) + seg * 0.6; i = n - 1; } else return POSE_REG[P.keys[n - 1]].pose; }
  if (i < 0) return POSE_REG[P.keys[0]].pose;
  const f = Math.min(1, (t - i) / 0.75), a = POSE_REG[P.keys[i]].pose, b = POSE_REG[P.keys[Math.min(n - 1, i + 1)]].pose;
  const cur = document.getElementById('edPlayNow'); if (cur) cur.textContent = '▶ ' + POSE_REG[P.keys[f >= 1 ? Math.min(n - 1, i + 1) : i]].name;
  return lerpPose(a, b, f);
}
function editorSetup(){
  document.body.classList.add('editor');
  const box = document.createElement('div'); box.id = 'edPanel';
  let opts = '', og = null; for (const k in POSE_REG) { const g = POSE_GRP_OF[k] || 'その他'; if (g !== og) { if (og !== null) opts += '</optgroup>'; opts += `<optgroup label="${g}">`; og = g; } opts += `<option value="${k}">${POSE_REG[k].name}</option>`; } if (og !== null) opts += '</optgroup>';
  box.innerHTML = `<div class="vwHead"><b>ポーズを直す</b><a href="?viewer">← モーション確認へ</a></div>
    <div class="edBody">
      <select id="edSel">${opts}</select>
      <div class="vwBtns"><span>見る所</span><button data-cam="4.2,1.0">全身</button><button data-cam="1.5,1.25">上半身</button><button data-cam="0.95,1.45">顔・頭</button><button data-cam="1.2,1.0">腕・手元</button><button data-cam="1.5,0.4">足元</button><button data-zm="0.8">＋寄る</button><button data-zm="1.25">－離れる</button></div>
      <div id="edSliders"></div>
      <label class="edChk"><input type="checkbox" id="edGrip"> 左手をラケットに添える（両手で持つ）</label>
      <div class="vwBtns"><button id="edReset">このポーズを元に戻す</button><button id="edResetAll">全部元に戻す</button></div>
      <div class="vwNote">直した内容はこのブラウザに保存され、ゲームやモーション確認にもすぐ反映されます。下の「コピー」でまとめて写し、チャットに貼り付けて教えてください。</div>
      <div class="vwBtns"><button id="edCopy">直した内容をコピー</button><span id="edMsg"></span></div>
      <textarea id="edOut" readonly rows="4"></textarea>
      <div class="vwHead" style="margin-top:10px"><b>一連の流れを確認</b></div>
      <div class="vwNote">選んでいるポーズのまとまり（サーブなら①〜⑤、ストロークならテイクバック〜フィニッシュ）を順番につないで動かします。</div>
      <div class="vwBtns"><button id="edPlayBtn">▶ 流れを再生</button><button data-esp="0.6" class="on">等速</button><button data-esp="1.2">ゆっくり</button><button data-esp="2.4">とてもゆっくり</button><label class="edChk"><input type="checkbox" id="edLoop" checked> くり返し</label></div>
      <div id="edPlayNow" class="vwNote"></div>
    </div>`;
  document.getElementById('wrap').appendChild(box);
  const sliders = document.getElementById('edSliders');
  sliders.innerHTML = ED_SLIDERS.map(([k, i, n, mn, mx, g], j) => (j === 0 || ED_SLIDERS[j - 1][5] !== g ? `<div class="edGrp" style="margin:8px 0 2px;font-weight:700;color:#f2d43d">${g}</div>` : '') + `<label class="edRow" data-k="${k}"><span>${n}</span><input type="range" min="${mn}" max="${mx}" step="0.01" data-j="${j}"><b></b></label>`).join('');
  const grip = document.getElementById('edGrip');
  const vecOf = (k) => { if (k === 'l' && edPose.l === 'grip') return [edPose.h[0] - 0.02, edPose.h[1] - 0.04, edPose.h[2] - 0.1]; return edPose[k]; };
  const refresh = () => {
    sliders.querySelectorAll('input').forEach(inp => {
      const [k, i] = ED_SLIDERS[+inp.dataset.j];
      const v = i >= 0 ? vecOf(k)[i] : (edPose[k] || 0);
      inp.value = v; inp.nextElementSibling.textContent = (+v).toFixed(2);
      inp.disabled = k === 'l' && edPose.l === 'grip';
    });
    grip.checked = edPose.l === 'grip';
    document.getElementById('edOut').value = poseEditsText();
  };
  const markEdited = () => {
    const d = {}; for (const key of POSE_KEYS_ALL) if (key in edPose) d[key] = Array.isArray(edPose[key]) ? edPose[key].map(v => +(+v).toFixed(2)) : (typeof edPose[key] === 'number' ? +edPose[key].toFixed(2) : edPose[key]);
    poseEdits[edKey] = d; savePoseEdits(); refresh();
  };
  sliders.addEventListener('input', e => {
    const inp = e.target; if (!inp.dataset.j) return;
    const [k, i] = ED_SLIDERS[+inp.dataset.j], v = +inp.value;
    if (i >= 0) { if (k === 'l' && edPose.l === 'grip') return; edPose[k][i] = v; } else edPose[k] = v;
    inp.nextElementSibling.textContent = v.toFixed(2); markEdited();
  });
  grip.onchange = () => { edPose.l = grip.checked ? 'grip' : [edPose.h[0] - 0.02, edPose.h[1] - 0.04, edPose.h[2] - 0.1]; markEdited(); };
  const select = (k) => { edKey = k; edPose = POSE_REG[k].pose; human.sm = null; refresh(); };
  document.getElementById('edSel').onchange = e => select(e.target.value);
  document.getElementById('edReset').onclick = () => { applyPoseData(edPose, POSE_DEFAULT[edKey]); delete poseEdits[edKey]; savePoseEdits(); refresh(); };
  document.getElementById('edResetAll').onclick = () => { if (!confirm('直したポーズを全部元に戻しますか？')) return; for (const k in poseEdits) if (POSE_REG[k]) applyPoseData(POSE_REG[k].pose, POSE_DEFAULT[k]); poseEdits = {}; savePoseEdits(); refresh(); };
  document.getElementById('edCopy').onclick = async () => {
    const txt = poseEditsText();
    try { await navigator.clipboard.writeText(txt); document.getElementById('edMsg').textContent = 'コピーしました'; }
    catch (e) { const t = document.getElementById('edOut'); t.select(); document.execCommand('copy'); document.getElementById('edMsg').textContent = 'コピーしました'; }
  };
  box.querySelectorAll('[data-cam]').forEach(b => b.onclick = () => { const [d, y] = b.dataset.cam.split(',').map(Number); vw.dist = d; vw.ly = y; });
  box.querySelectorAll('[data-zm]').forEach(b => b.onclick = () => { vw.dist = Math.max(0.8, Math.min(14, vw.dist * +b.dataset.zm)); });
  let espSeg = 0.6;
  const stopPlay = () => { edPlay = null; human.sm = null; document.getElementById('edPlayBtn').textContent = '▶ 流れを再生'; document.getElementById('edPlayNow').textContent = ''; };
  document.getElementById('edPlayBtn').onclick = () => {
    if (edPlay) { stopPlay(); return; }
    const g = POSE_GRP_OF[edKey], keys = Object.keys(POSE_REG).filter(k => POSE_GRP_OF[k] === g);
    edPlay = { keys, t0: performance.now() / 1000 + 0.3, seg: espSeg, loop: document.getElementById('edLoop').checked }; human.sm = null;
    document.getElementById('edPlayBtn').textContent = '■ 止める';
  };
  box.querySelectorAll('[data-esp]').forEach(b => b.onclick = () => { espSeg = +b.dataset.esp; if (edPlay) edPlay.seg = espSeg; box.querySelectorAll('[data-esp]').forEach(x => x.classList.toggle('on', x === b)); });
  document.getElementById('edLoop').onchange = e => { if (edPlay) edPlay.loop = e.target.checked; };
  document.getElementById('edSel').addEventListener('change', () => { if (edPlay) stopPlay(); });
  sliders.addEventListener('input', () => { if (edPlay) stopPlay(); });
  select('READY');
  resize();
  vw.dist = 4.2; vw.el = 0.2;
}
