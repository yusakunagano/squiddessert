const cv = document.getElementById('c');
const EDITOR = /[?&]editor/.test(location.search); // ポーズ編集モード
const VIEWER = EDITOR || /[?&]viewer/.test(location.search); // モーション確認モード（ポーズ編集もこの仕組みを使う）
const hud = document.getElementById('hud'), msgEl = document.getElementById('msg');
const menu = document.getElementById('menu');

// ---- court constants (meters) ----
const HL = 11.885, DW = 5.485, SW = 4.115, SL = 6.4, NET_H = 0.914, G = 9.8;
const VIEW_W = 16;

// ---- settings ----
let mode = 'singles', pos = 'back', level = 1, userLv = 1;
const LV_NAME = ['やさしい', 'ふつう', 'つよい', '鬼', '世界トップ'];
// ---- 選手（実在の名選手をもじった架空のキャラクター）----
// 能力は 1〜5。歴史的な名選手（メデロ・フェルナンデス・ペトロビッチ）は合計18と少し高め、ほかは15〜17。
// 能力1つあたりの効き目は小さめにしてあるので、だれかが一方的に勝つことはない
// spd=足の速さ, str=ストローク, srv=サーブ, con=ミスの少なさ, net=前進力（ネットに詰めてくる）, vol=ボレーのうまさ, men=メンタル（負けている時ほど力を出す）
const CHARS = [
  { id: 'mederer', sta: 4, name: 'メデロ', sex: 'm', h: 1.85, lefty: false, oneBH: true, st: { spd: 3, str: 4, srv: 4, con: 3, net: 4, vol: 5, men: 4 }, note: '前に出るのが好き。サーブとネットプレーがうまい。片手バック。' },
  { id: 'cinnamon', sta: 4, name: 'グリーン', sex: 'm', h: 1.91, lefty: false, oneBH: false, st: { spd: 3, str: 5, srv: 3, con: 3, net: 2, vol: 2, men: 3 }, note: '長身から打つ、伸びのある強いストローク。' },
  { id: 'nadare', sta: 5, name: 'フェルナンデス', sex: 'm', h: 1.85, lefty: true, oneBH: false, st: { spd: 5, str: 4, srv: 2, con: 5, net: 2, vol: 3, men: 5 }, note: '左利き。足が速く、粘り強くてミスが少ない。' },
  { id: 'alcaros', sta: 4, name: 'ガルシア', sex: 'm', h: 1.83, lefty: false, oneBH: false, st: { spd: 5, str: 4, srv: 3, con: 2, net: 3, vol: 4, men: 4 }, note: '足が速くて何でもできる。前にも出てくる。' },
  { id: 'shakovic', sta: 5, name: 'ペトロビッチ', sex: 'm', h: 1.88, lefty: false, oneBH: false, st: { spd: 4, str: 4, srv: 3, con: 5, net: 2, vol: 3, men: 5 }, note: 'とにかくミスが少ない、鉄壁の守り。' },
  { id: 'nishikigoi', sta: 3, name: '西本', sex: 'm', h: 1.78, lefty: false, oneBH: false, st: { spd: 4, str: 3, srv: 2, con: 3, net: 3, vol: 3, men: 4 }, airK: 1.6, note: '足が速く、ジャンプして打つエアKが得意。' },
  { id: 'naoko', sta: 3, name: '京本さやか', sex: 'f', h: 1.80, lefty: false, oneBH: false, st: { spd: 2, str: 4, srv: 5, con: 2, net: 2, vol: 2, men: 3 }, note: '強烈なサーブと強いストローク。' },
  { id: 'kimiko', sta: 4, name: '伊吹きみか', sex: 'f', h: 1.63, lefty: false, oneBH: false, st: { spd: 3, str: 3, srv: 2, con: 4, net: 4, vol: 5, men: 4 }, note: '小柄だがミスが少なく、前に出てボレーもうまい。' },
  // 学生チャンピオン：プロより弱い。自分で選んで遊ぶだけで、相手やトーナメントには出てこない
  { id: 'univ', sta: 3, jr: true, name: '大学生チャンプ', sex: 'm', h: 1.80, lefty: false, oneBH: false, st: { spd: 3, str: 3, srv: 3, con: 2, net: 2, vol: 2, men: 3 }, note: '大学の全国チャンピオン。バランスよくまとまっている。' },
  { id: 'hs', sta: 3, jr: true, name: '高校生チャンプ', sex: 'f', h: 1.66, lefty: false, oneBH: false, st: { spd: 3, str: 2, srv: 2, con: 2, net: 2, vol: 1, men: 2 }, note: '高校の全国チャンピオン。足を使って粘る。' },
  { id: 'kids', sta: 2, jr: true, name: 'キッズチャンプ', sex: 'm', h: 1.38, lefty: false, oneBH: false, st: { spd: 2, str: 1, srv: 1, con: 2, net: 1, vol: 1, men: 2 }, note: 'キッズ大会のチャンピオン。勝てたらすごい！' },
];
const ST_NAME = { spd: '足の速さ', str: 'ストローク', srv: 'サーブ', con: 'ミスの少なさ', net: '前進力', vol: 'ボレー', men: 'メンタル' };
const ST_SHORT = { spd: '足の速さ', str: 'ストローク', srv: 'サーブ', con: '安定感', net: '前進力', vol: 'ボレー', men: 'メンタル' };
let myChar = CHARS[0], fmt = 'career', gamesPerSet = 1; // fmt: 'match'（1試合）/ 'tour'（トーナメント）
let SETS_TO_WIN = 2;
const stK = (p, k) => p && p.char ? (p.char.st[k] ?? 3) : 3; // 能力（キャラ未設定は 3＝ふつう）
// メンタル：セットを取られている・ゲーム差が開いている・ポイントで追い込まれている時ほど、メンタルが高い選手は力を出し、低い選手は崩れる
function clutchK(p){ if (!p || !score || !score.games) return 0; const t = p.team, o = 1 - t; let c = 0;
  if ((score.sets[o] || 0) > (score.sets[t] || 0)) c += 0.5;
  const gd = score.games[o] - score.games[t]; if (gd >= 2) c += 0.25 + 0.15 * Math.min(3, gd - 2);
  if (score.pts[o] - score.pts[t] >= 2 && score.pts[o] >= 3) c += 0.3;
  return Math.min(1, c) * (stK(p, 'men') - 3) / 2; }
function shuffle(a){ for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function applyChar(p, c){ p.char = c; p.color = c.shirt; p.lefty = c.lefty; p.oneBH = c.oneBH; return p; }
// コートの種類：はずみ方・球の速さ・スピンの効き方がちがう
const SURF = {
  hard: { name: 'ハード', out: '#27506d', inn: '#305e89', bz: 1, keep: 1, kick: 1, slice: 1, run: 1, note: 'クセが少ない標準のコート' },
  clay: { name: 'クレー', out: '#b06b4d', inn: '#a25e42', bz: 1.12, keep: 0.84, kick: 1.15, slice: 0.95, run: 0.94, note: '高くはずんで球が遅くなる。キックがよく跳ね、ラリーが長い' },
  grass: { name: '芝', out: '#3b5a35', inn: '#42653b', bz: 0.74, keep: 1.12, kick: 0.85, slice: 1.15, run: 1, note: '低くすべって速い。スライスが伸び、サーブが決まりやすい' },
};
let surf = 'hard', surfSel = 'random';
