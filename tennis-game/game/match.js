// ---- game state ----
// team 0 = player side (bottom, y>0), team 1 = CPU (top, y<0)
let players = [], ball, state = 'menu', timer = 0;
let score, server, serveSide, faults, lastHitter, bounces, isServe, rallyHits, human;
const SPEED = [3.7, 4.15, 4.8, 5.1, 5.35];

function mkPlayer(team, role, isHuman, color){
  return { team, role, isHuman, color, x: 0, y: 0, hx: 0, hy: 0, cool: 0, swing: 0 };
}
function startMatch(){
  if (document.activeElement) document.activeElement.blur();
  surf = surfSel === 'random' ? ['hard', 'clay', 'grass'][Math.floor(Math.random() * 3)] : surfSel;
  try { tennisView.applySurface(); } catch (e) {}
  musicStop(); menu.classList.add('hidden'); document.getElementById('bracket').classList.add('hidden'); document.getElementById('result').classList.add('hidden');
  players = [];
  // 相手（と味方）は、あなた以外の選手からランダムに選ぶ（トーナメントでは決まった相手）
  const others = shuffle(CHARS.filter(c => c !== myChar && !c.jr));
  const opp = tour && tour.opp ? tour.opp : career && career.opp ? career.opp.char : others[0];
  SETS_TO_WIN = 2; // ツアーも3セットマッチ（2セット先取）
  if (career) level = career.opp.lv; else level = tour ? Math.min(4, userLv + (tour.round || 0)) : userLv; // トーナメントは勝ち進むほど相手が強くなる
  if (mode === 'singles') {
    players.push(human = applyChar(mkPlayer(0, 'back', true, '#2f7cf6'), myChar));
    players.push(applyChar(mkPlayer(1, 'back', false, '#e5483b'), opp));
  } else {
    const pair = career ? [career.opp.char, career.opp.mate] : [others[2], others[3]]; // ツアーでは決まった相手のペア
    players.push(human = applyChar(mkPlayer(0, pos, true, '#2f7cf6'), myChar));
    players.push(applyChar(mkPlayer(0, pos === 'back' ? 'front' : 'back', false, '#7fb2ff'), others.find(c => !career || !career.opp.ids.includes(c.id))));
    players.push(applyChar(mkPlayer(1, 'back', false, '#e5483b'), pair[0]));
    players.push(applyChar(mkPlayer(1, 'front', false, '#ff9a8f'), pair[1]));
  }
  score = { pts: [0, 0], games: [0, 0], sets: [0, 0] }; rec = { won: 0, lost: 0, tech: new Set() };
  const opps = players.filter(p => p.team === 1).map(p => p.char.name).join('・');
  for (const q of players) q.stam = 1;
  if (career) for (const q of players) if (q.team === 1) q.staMul = career.opp.lv >= 3 ? 0.7 : 1;
  showMsg((tour ? tour.roundName + '\n' : career ? `ツアー ${career.opp.rank}位 との対戦\n` : '') + `${myChar.name} vs ${opps}`, 2.2);
  server = 0; faults = 0;
  newPoint();
}
