// The chat skills that need no browser: splitting a sentence into plan steps, and finding values that are the same thing written differently.
const test = require('node:test');
const assert = require('node:assert/strict');
const { sandbox } = require('./load');

function load(files) {
  const ctx = sandbox([]);
  const fs = require('fs'), vm = require('vm'), path = require('path');
  vm.runInContext('var STL = { chat: { api: {} }, ui: { T: function (a) { return a; }, esc: function (s) { return String(s); } }, agent: {} };', ctx);
  files.forEach(f => vm.runInContext(fs.readFileSync(path.join(__dirname, '..', '..', f), 'utf8'), ctx, { filename: f }));
  return ctx.STL;
}
const plain = x => JSON.parse(JSON.stringify(x));

test('plan steps: split only at "then" followed by an action', () => {
  const S = load(['web/js/tasks/57-skills.js']).skills;
  assert.deepEqual(plain(S.planSteps('arrange this file, then bring Female to the top, then download it')).length, 3);
  assert.equal(S.planSteps('make a dashboard with level wise count, then 20,000 to 40,000, then 40,000 to 60,000'), null);
  assert.equal(S.planSteps('how many employees in column F'), null);
});

test('note macro builds a dashboard, a title, an explanation and a PDF', () => {
  const S = load(['web/js/tasks/57-skills.js']).skills;
  const st = plain(S.noteSteps('prepare a one-page note for the SP: level-wise strength, women share, basic pay ranges'));
  assert.ok(st && st.length >= 3);
  assert.match(st[0], /dashboard/i);
  assert.ok(st.some(x => /pdf/i.test(x)));
});

test('clean: levels with FIXED / c suffixes are grouped, but not ticked in advance', () => {
  const CL = load(['web/js/tasks/57-skills.js', 'web/js/tasks/58-skill-clean.js']).clean;
  const g = plain(CL.groups([{ v: 'L5', n: 918 }, { v: 'L5-FIXED', n: 348 }, { v: 'L11', n: 575 }, { v: 'L11c', n: 2 }, { v: 'L10', n: 588 }, { v: 'L10-FIXED', n: 1 }, { v: 'L8', n: 915 }]));
  assert.equal(g.length, 3);
  const l5 = g.find(x => x.members.some(m => m.v === 'L5-FIXED'));
  assert.equal(l5.canon, 'L5'); assert.equal(l5.type, 'suffix');
  assert.equal(g.find(x => x.members.some(m => m.v === 'L11c')).canon, 'L11');
  assert.equal(CL.SAFE.suffix, 0);
});

test('clean: English and Hindi twins and codes in brackets are the same thing, ticked in advance', () => {
  const CL = load(['web/js/tasks/57-skills.js', 'web/js/tasks/58-skill-clean.js']).clean;
  const g = plain(CL.groups([{ v: 'Constable-कान्सटेबल', n: 1800 }, { v: 'कान्सटेबल', n: 407 }, { v: 'Constable', n: 179 }, { v: 'Constable (2055001091001)', n: 5 }, { v: 'Police inspector', n: 26 }, { v: 'Head Constable', n: 30 }]));
  assert.equal(g.length, 1);
  assert.equal(g[0].members.length, 4);
  assert.ok(CL.SAFE[g[0].type]);
  assert.ok(!g[0].members.some(m => m.v === 'Head Constable'));
});

test('clean: capital letters, spaces and a one-letter slip', () => {
  const CL = load(['web/js/tasks/57-skills.js', 'web/js/tasks/58-skill-clean.js']).clean;
  const g = plain(CL.groups([{ v: 'Head Constable', n: 300 }, { v: 'HEAD  CONSTABLE', n: 4 }, { v: 'Sub-inspector', n: 100 }, { v: 'Sub-inspecter', n: 2 }, { v: 'Clerk', n: 10 }, { v: 'Peon', n: 10 }]));
  assert.equal(g.length, 2);
  assert.equal(g.find(x => x.members.some(m => m.v === 'HEAD  CONSTABLE')).canon, 'Head Constable');
  assert.equal(g.find(x => x.members.some(m => m.v === 'Sub-inspecter')).canon, 'Sub-inspector');
});

test('clean: nothing is merged that is merely similar', () => {
  const CL = load(['web/js/tasks/57-skills.js', 'web/js/tasks/58-skill-clean.js']).clean;
  assert.equal(CL.groups([{ v: 'L1', n: 4 }, { v: 'L2', n: 2 }, { v: 'L3', n: 3 }, { v: 'Male', n: 10 }, { v: 'Female', n: 10 }]).length, 0);
});
