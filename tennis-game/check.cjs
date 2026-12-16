// Run with Node.js. No installed packages or network access required.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const read = file => fs.readFileSync(path.join(__dirname, file), 'utf8');
const entries = [...read('index.html').matchAll(/<script defer src="([^"]+)"/g)].map(m => m[1]);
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
console.log(entries.length, 'scripts and', roster.length, 'players checked');
