// Run with Node.js. No installed packages or network access required.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const read = file => fs.readFileSync(path.join(__dirname, file), 'utf8');
const html = read('index.html');
const entries = [...html.matchAll(/<script defer src="([^"]+)"/g)].map(m => m[1]);
assert.ok(html.includes('src="models/mederer.js"'), 'The Medero model must load before the player rig');
assert.ok(html.indexOf('src="models/mederer.js"') < html.indexOf('src="graphics/player.js"'));
assert.equal(entries.at(-1), 'main.js');
assert.equal(new Set(entries).size, entries.length);
for (const dir of ['game', 'graphics']) {
  for (const file of fs.readdirSync(path.join(__dirname, dir))) {
    if (file.endsWith('.js')) assert.ok(entries.includes(dir + '/' + file), 'Missing script ' + file);
  }
}
for (const file of entries) new vm.Script(read(file), {filename:file});
new vm.Script(entries.map(read).join('\n;\n'));
const ctx = vm.createContext({document:{getElementById:()=>null},location:{search:''}});
for (const file of entries.filter(f => ['game/settings.js','graphics/appearance.js'].includes(f))) {
  vm.runInContext(read(file), ctx, {filename:file});
}
const roster = vm.runInContext('CHARS', ctx);
assert.equal(new Set(roster.map(c=>c.id)).size, roster.length);
for (const c of roster) {
  assert.ok(c.st && c.h > 0 && c.skin && c.shirt && c.hair, c.id);
  if (c.photo) assert.ok(fs.existsSync(path.join(__dirname,c.photo)), c.photo);
}
vm.runInContext(read('game/career.js'), ctx);
assert.equal(vm.runInContext('JP_N', ctx), 100);
assert.equal(vm.runInContext('new Set(JP_NAMES).size >= JP_N - 1', ctx), true);
const table = vm.runInContext('crTable(JP_N, true)', ctx);
assert.equal(table.length, 100);
assert.ok(table.every((row, i) => row.r === i+1 && row.name));
assert.equal(table[99].me, true);

// Sample the plant through approach, contact, braking and recovery, without
// requiring a WebGL context or downloading Three.js in CI.
const motion = vm.createContext({
  THREE:{MathUtils:{clamp:(x,lo,hi)=>Math.min(hi,Math.max(lo,x))}}
});
vm.runInContext(read('graphics/motion.js'), motion);
for (const fps of [30,60,120]) for (const side of [-1,1]) {
  const r={p:{x:0,y:12}}, dt=1/fps;
  let weight=0;
  for(let i=-Math.ceil(.25*fps);i<=Math.ceil(.8*fps);i++){
    const time=i*dt;
    r.p.x=side*(time<0?time*2:Math.min(.13,time*1.2));
    const point={x:side*1.38+Math.min(time,0)*2,y:.57};
    const step=motion.outsidePlant(r,{time,point},true,1,1,dt);
    const next=step?.weight||0;
    assert.ok(Math.abs(next-weight)<=7*dt+1e-6, 'discontinuous transfer of weight');
    if(i===0){
      assert.equal(step.side,side);
      assert.ok(next>.8,'late outside step');
    }
    if(time>0 && time<.15)assert.equal(Math.abs(step.x),0,'support moved after contact');
    weight=next;
  }
  assert.equal(weight,0,'failed to recover');
}
// A crossing shot must be prepared on the side it will reach, not the
// side where the ball happens to be when the opponent hits it.
const court=vm.createContext({G:9.8,NET_H:.914,isServe:false,bounces:0,level:2});
vm.runInContext(read('game/rules.js'),court);
const receiver={isHuman:true,team:0,x:0,y:4};
function incoming(x,z,eta,vx=0){
  const radius=court.returnRadius(receiver,z);
  const vz=z>2.9?-6:-3.6;
  court.ball={x:x-vx*eta,y:4-Math.sqrt(radius*radius-x*x)-10*eta,
    z:z-vz*eta-4.9*eta*eta,vx,vy:10,vz:vz+9.8*eta};
  return court.predictNetContact(receiver);
}
for(const [x,z,t,vx,key] of [[-.75,1.2,.34,-4,'bv'],[.53,.44,.4,0,'fv'],
  [0,1.1,.36,0,'bvc'],[.41,3.17,.69,0,'sm']]){
  const plan=incoming(x,z,t,vx);
  assert.equal(plan?.key,key);
  assert.ok(Math.abs(plan.until-t)<.001 && Math.abs(plan.z-z)<.001);
}
receiver.lefty=true;
assert.equal(incoming(.6,1,.4)?.key,'bv');
assert.equal(incoming(.4,1,.55),null);
court.isServe=true;
assert.equal(incoming(.4,1,.35),null);
court.isServe=false;court.bounces=1;
assert.equal(incoming(.4,1,.35),null);

// Test the live timeline, including short exchanges and the switch from
// predicted contact to the recorded impact used for follow-through.
Object.assign(motion,{state:'rally',VIEWER:false,isServe:false,lastHitter:{team:1},
  sideSign:court.sideSign,
  V3:class {
    constructor(x,y,z){Object.assign(this,{x,y,z});}
    clone(){return new this.constructor(this.x,this.y,this.z);}
  }});
for(const key of ['sm','fv','bv','bvc'])for(const duration of [key==='sm'?.73:.48,.26]){
  const p={...receiver,st:5,prep:1,prepType:key};
  const prep={key,x:key==='bv'?-.54:key==='bvc'?0:.54,y:-1,z:key==='sm'?3.1:1.2};
  const sample=fraction=>{
    p.netPrep={...prep,elapsed:duration*fraction,until:duration*(1-fraction)};
    return motion.rallyMotion(p,{});
  };
  const ready=sample(0),set=sample(.52),contact=sample(1);
  assert.equal(ready.drive,0);
  assert.ok(set.drive>0 && set.reach===0 && contact.reach>.99,key+' preparation');
  if(key==='sm')assert.ok(set.pose.l[2]>ready.pose.l[2] && set.pose.h[2]>ready.pose.h[2]);
  else assert.ok(Math.abs(set.pose.tw)>Math.abs(ready.pose.tw));
  Object.assign(p,{netPrep:null,hitPt:contact.point,st:0,shot:key});
  const hit=motion.rallyMotion(p,{});
  assert.deepEqual(hit.pose.h,contact.pose.h);
  p.st=.15;
  assert.ok(motion.rallyMotion(p,{}).reach<contact.reach);
}
// Cross-court pass and a short bounce. The look-ahead must never mutate the
// live ball, and forecasts either side of the first bounce should agree.
vm.runInContext(read('game/simulation.js'),court);
// The same 100 ms run and 100 ms stop at different refresh rates. Check
// both the single viewer step and the four substeps used by a match.
for(const hz of [30,60,120,240,480]){
  const p={};
  for(let i=0;i<hz/10;i++)court.trackMovement(p,1/hz,3/hz,-2/hz);
  assert.ok(Math.abs(p.vxs-3*(1-.92**24))<1e-8);
  assert.ok(Math.abs(p.vys+2*(1-.92**24))<1e-8);
  for(let i=0;i<hz/10;i++)court.trackMovement(p,1/hz,0,0);
  assert.ok(Math.abs(p.mv-(1-.9**24)*.9**24)<1e-8);
}
court.SURF=vm.runInContext('SURF',ctx);
const baseline={team:0,isHuman:true,x:0,y:10};
court.ball={x:.56,y:4.8,z:.69,vx:-3.2,vy:10,vz:2};
assert.ok(court.predictStrokeContact(baseline).x<-.6);
assert.deepEqual(court.predictStrokeContact({...baseline,akPlanned:true}),court.predictStrokeContact(baseline));
for(const side of [-1,1]){
  const p={...baseline,st:5,char:{h:1.85}};
  court.ball={x:side*.84,y:10-Math.sqrt(1.5**2-.84**2)-2,z:1.53,vx:0,vy:10,vz:-1.6};
  p.strokePrep=court.predictStrokeContact(p);
  assert.equal(court.jumpHeight(p,false,false),0,'falling to waist height');
  court.ball.z+=.6;
  p.strokePrep=court.predictStrokeContact(p);
  assert.ok(court.jumpHeight(p,false,false)>0);
  p.strokePrep.until=.075;
  assert.equal(court.jumpHeight(p,true,true),0,'not enough time to take off');
  Object.assign(p,{akSide:side>0?'f':'b',akPlanned:true});
  const ready=vm.runInContext('READY',motion);
  const early=motion.jumpContact(p,ready);
  p.strokePrep.until=0;
  const prepared=motion.jumpContact(p,ready);
  assert.ok(early.reach>0 && early.reach<prepared.reach);
  Object.assign(p,{akPlanned:false,strokePrep:null,shot:side>0?'jk':'bjk',st:0,hitPt:prepared.point});
  const hit=motion.jumpContact(p,prepared.pose);
  assert.equal(hit.reach,1);
  assert.equal(hit.twoHands,side<0);
  assert.deepEqual(hit.point,prepared.point);
}
for(const z of [.29,.98]){
  const p={...baseline,st:5,prep:.9,prepType:'bs1',char:{h:1.85}};
  const swing=t=>{
    p.strokePrep={until:-t,x:-.8,y:-1.24,z};
    return motion.rallyMotion(p,{});
  };
  const set=swing(-.22),drop=swing(-.09),contact=swing(0);
  assert.ok(set.pose.h[2]>drop.pose.h[2] && drop.path.y<contact.path.y);
  assert.equal(contact.pickup>.9,z<.4);
  assert.deepEqual(contact.path,contact.point);
  Object.assign(p,{strokePrep:null,shot:'bs1',st:0,hitPt:contact.point});
  const impact=motion.rallyMotion(p,{});
  assert.deepEqual(impact.pose.h,contact.pose.h);
  p.st=.05;
  const follow=motion.rallyMotion(p,{});
  assert.ok(follow.path.y>impact.path.y && follow.path.z<impact.path.z);
}
for(const surface of Object.keys(court.SURF))for(const spin of [null,'slice','kick']){
  court.surf=surface;
  court.bounces=0;
  const t=.14;
  court.ball={x:-.58,y:6.2,z:t*(4+4.9*t),vx:0,vy:10,vz:-4,spin};
  const saved={...court.ball};
  const early=court.predictStrokeContact(baseline);
  assert.deepEqual(court.ball,saved);
  Object.assign(court.ball,{y:6.2+10*t,z:0,vz:-4-9.8*t});
  court.rebound(court.ball);
  court.bounces=1;
  const late=court.predictStrokeContact(baseline);
  assert.ok(Math.abs(early.until-late.until-t)<1e-6);
  assert.ok(Math.abs(early.z-late.z)<1e-6);
}

// Check the heel strike and release on both ends of the court and for both
// dominant hands. Slight body motion must not drag the front shoe along.
for(const fps of [30,60,120])for(const sg of [-1,1])for(const hand of [-1,1]){
  const rig={p:{x:0,y:sg*10}},dt=1/fps;
  let anchor;
  for(let i=-Math.floor(.32*fps);i<.72*fps;i++){
    const time=i*dt;
    rig.p.x=.21*time;
    const step=motion.groundStep(rig,{time,oneHand:true,forehand:false,depth:0,pickup:0},1,sg,hand,0,dt);
    if(time<-.12 && time>-.19)assert.ok(step.roll<0);
    if(time>=-.055 && time<.18){
      anchor??=step.x;
      assert.equal(step.side,-sg*hand);
      assert.equal(step.weight,1);
      assert.equal(step.x,anchor);
      if(time>.08)assert.ok(step.heel>.95);
    }
  }
  assert.equal(rig.ground,null);
}
// The outside foot should hold until the first recovery step. A pass
// beyond reach should release the anchor even if the forecast disappears.
for(const fps of [30,60,120])for(const sg of [-1,1])for(const hand of [-1,1]){
  const side=sg*hand,dt=1/fps;
  const r={p:{x:0,y:10*sg}};
  let anchor;
  for(let i=-Math.floor(.26*fps);i<=Math.ceil(.4*fps);i++){
    const t=i*dt;
    r.p.x=side*2.1*Math.min(t,0);
    const m={time:t,forehand:true,point:{x:r.p.x+side*1.26,z:r.p.y-sg*.65}};
    const g={vx:side*(t<0?2.1:0),vz:0,load:0};
    r.brakeStep=motion.lateralStep(r,t<.13?m:null,g,1,sg,hand,dt);
    if(t>=-.03 && t<=.1){
      const step=r.brakeStep;
      anchor??=step.x;
      assert.equal(step.x,anchor);
      assert.equal(step.load,1);
      assert.equal(step.side,side);
    }
  }
  assert.equal(r.brakeStep,null);
}

// Split before the opponent hits, absorb after impact. A sprint, a
// committed swing and an opponent reaching in vain must not add a hop.
const returner={team:1},server={team:0,st:9};
Object.assign(motion,{state:'serve',server:0,tossT:1.2,tossTc:1.28,tossing:true});
assert.ok(Math.abs(motion.opponentStrike(returner)+.08)<1e-6);
assert.equal(motion.opponentStrike(server),9);
motion.state='rally';
motion.players=[returner,server,{team:0,netPrep:{until:.23}},{team:1,strokePrep:{until:.01}}];
server.strokePrep={until:.12};
assert.equal(motion.opponentStrike(returner),-.12);
delete server.strokePrep;
assert.equal(motion.opponentStrike(returner),-.23);
motion.players=[returner,server];
Object.assign(server,{st:.04,shot:'fs'});
assert.equal(motion.opponentStrike(returner),.04);
server.shot='reachB';
assert.equal(motion.opponentStrike(returner),9);
assert.ok(motion.splitStep(-.14,0,0).flex>.04);
assert.ok(motion.splitStep(-.03,0,0).hop>.02);
assert.ok(motion.splitStep(.13,0,0).flex>.07);
for(const step of [motion.splitStep(.13,0,0),motion.splitStep(0,4,0),motion.splitStep(0,0,1)])
  assert.equal(step.hop,0);

// Three exchanges with no reset. Both ends must agree on the exact
// position of the ball as it changes direction.
vm.runInContext(read('graphics/viewer.js'),motion);
Object.assign(motion,{EDITOR:false,VIEWER:true,HL:11.885,rigs:[],ball:{},CHARS:roster,
  mkPlayer:team=>({team}),applyChar:ctx.applyChar,movePlayer:court.movePlayer,trackMovement:court.trackMovement});
for(const fps of [30,60,120])for(const lefty of [false,true]){
  motion.human={team:0,lefty};
  motion.vwStart('flow');
  let count=0;
  for(let i=1;i<=6*fps;i++){
    motion.viewerUpdate(1/fps);
    const b=motion.ball;
    assert.ok(b.z>=-1e-6 && Number.isFinite(b.x+b.y+b.z));
    const hitter=motion.players[1-count%2];
    if(i%fps===Math.round(.2*fps)){
      assert.ok(hitter.prep>.5 && hitter.previewTime<0,'early preparation on both ends');
      assert.ok(Math.abs(motion.opponentStrike(motion.players[count%2])+.2)<1e-6);
    }
    if(i%fps!==Math.round(.4*fps))continue;
    const q=hitter.hitPt;
    assert.ok(Math.hypot(q.x-b.x,q.y-.055-b.z,q.z-b.y)<1e-6);
    assert.equal(hitter.shot,['fs','fs','bs','bs1','fs','fs'][count]);
    if(hitter.team===1)assert.ok(Math.abs(Math.abs(q.x-hitter.x)-.86)<.09);
    count++;
  }
  assert.equal(count,6);
  motion.vwStart('wide');
  assert.equal(motion.players.length,1);
  for(const key of ['jk','bjk']){
    motion.vwStart(key);
    for(let i=1;i<=.9*fps;i++)motion.viewerUpdate(1/fps);
    const p=motion.human,b=motion.ball,q=p.hitPt;
    assert.equal(p.shot,key);
    assert.ok(Math.abs(p.jumpT-.27)<1e-6);
    assert.equal(Math.sign(q.x),(lefty?-1:1)*(key==='jk'?1:-1));
    assert.ok(Math.hypot(q.x-b.x,q.y-.055-b.z,q.z-b.y)<1e-6);
  }
}
console.log(entries.length, 'scripts and', roster.length, 'players checked');
