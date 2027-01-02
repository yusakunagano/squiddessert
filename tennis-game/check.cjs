// Run with Node.js. No installed packages or network access required.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const read = file => fs.readFileSync(path.join(__dirname, file), 'utf8');
const html = read('index.html');
const entries = [...html.matchAll(/<script defer src="([^"]+)"/g)].map(m => m[1]);
assert.ok(html.includes('src="models/human.js"'), 'The bodies must load before the player rig');
assert.ok(html.indexOf('src="models/human.js"') < html.indexOf('src="graphics/body.js"'));
assert.ok(entries.indexOf('graphics/body.js') < entries.indexOf('graphics/player.js'));
assert.ok(html.includes('src="models/face.js"'), 'The heads must load before the player rig');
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
const faces = vm.createContext({window:{}});
vm.runInContext(read('models/face.js'), faces);
for (const c of roster) assert.ok(faces.window.FACES.heads[c.id], 'Missing head ' + c.id);
console.log(entries.length, 'scripts and', roster.length, 'players checked');
