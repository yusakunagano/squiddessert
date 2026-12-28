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
console.log(entries.length, 'scripts and', roster.length, 'players checked');
