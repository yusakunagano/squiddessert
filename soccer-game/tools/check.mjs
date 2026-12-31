// Plays matches without graphics and checks that the football is sane: node tools/check.mjs [matches]
import {Match} from '../js/match.js';import {TEAMS} from '../js/teams.js';
let sd=+process.argv[3]||7;const rnd=()=>(sd=sd*16807%2147483647)/2147483647;const N=+process.argv[2]||6;const tot={};let bad=0;
for(let g=0;g<N;g++){const m=new Match({home:TEAMS[(g*7+(+process.argv[3]||0)*5)%TEAMS.length],away:TEAMS[(g*7+(+process.argv[3]||0)*5+11)%TEAMS.length],my:0,halfLen:150,rnd});m.user.user=false; // everybody is played by the computer
  const c={};let stuck=0,lx=0;for(let i=0;i<60*420&&m.state!=='full';i++){m.step(1/60);for(const e of m.ev){c[e.n]=(c[e.n]||0)+1;if(e.n==='dead')c['·'+e.type]=(c['·'+e.type]||0)+1}m.ev=[];if(m.state==='half')m.second();if(m.state==='goal'&&m.st>1)m.kickoff(1-m.goals.at(-1).t);
    const b=m.ball;if(![b.x,b.y,b.z,b.vx,m.P[3].x].every(Number.isFinite)){console.log('NaN',i);bad=1;break}if(Math.abs(b.x-lx)<.002&&m.state==='play'&&!b.held)stuck++;else{if(stuck>300){console.log('stuck',(stuck/60).toFixed(1),'s at',b.x.toFixed(1),b.z.toFixed(1));bad=1}stuck=0}lx=b.x}
  tot.g=(tot.g||0)+m.score[0]+m.score[1];tot.s=(tot.s||0)+m.shots[0]+m.shots[1];tot.o=(tot.o||0)+m.on[0]+m.on[1];
  console.log(m.T[0].s,m.score.join('-'),m.T[1].s,'shots',m.shots,'on',m.on,'poss',Math.round(m.poss[0]/(m.poss[0]+m.poss[1])*100)+'%',JSON.stringify(c));if(m.state!=='full'){console.log('did not finish',m.state,m.dead);bad=1}}
{const m=new Match({home:TEAMS[0],away:TEAMS[1],my:0,mode:'pk',rnd});let u=0;for(let i=0;i<60*400&&m.state!=='full';i++){m.inp.yaw=Math.PI/2+(rnd()-.5)*.4;m.inp.pitch=-.05+rnd()*.1;if(m.pk.me&&m.pk.ph==='set'&&m.pk.t>1)m.userKick('shoot',.6);if(!m.pk.me&&m.pk.ph==='fly'&&m.pk.t>.2)m.userDive((rnd()-.5)*6,1);m.step(1/60);m.ev=[]}console.log('PK',m.state,JSON.stringify(m.pk.s));if(m.state!=='full')bad=1}
console.log('SUM goals',tot.g,'shots',tot.s,'on',tot.o,'in',N,'matches');process.exit(bad);
