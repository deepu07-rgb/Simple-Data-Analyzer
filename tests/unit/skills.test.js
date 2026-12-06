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

test('clean: English and Hindi twins are the same thing, ticked in advance; a code in brackets is grouped but NOT ticked', () => {
  const CL = load(['web/js/tasks/57-skills.js', 'web/js/tasks/58-skill-clean.js']).clean;
  const g = plain(CL.groups([{ v: 'Constable-कान्सटेबल', n: 1800 }, { v: 'कान्सटेबल', n: 407 }, { v: 'Constable', n: 179 }, { v: 'Constable (2055001091001)', n: 5 }, { v: 'Police inspector', n: 26 }, { v: 'Head Constable', n: 30 }]));
  assert.equal(g.length, 1);
  assert.equal(g[0].members.length, 4);
  assert.equal(g[0].type, 'code'); assert.ok(!CL.SAFE[g[0].type]);
  assert.ok(!g[0].members.some(m => m.v === 'Head Constable'));
  const twins = plain(CL.groups([{ v: 'Constable-कान्सटेबल', n: 1800 }, { v: 'कान्सटेबल', n: 407 }, { v: 'Constable', n: 179 }, { v: 'Clerk', n: 9 }]));
  assert.equal(twins.length, 1); assert.equal(twins[0].type, 'script'); assert.ok(CL.SAFE.script);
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

// ---------------------------------------------------------------- audit
const FILES = ['web/js/tasks/57-skills.js', 'web/js/tasks/60-skill-audit.js', 'web/js/tasks/61-skill-compare.js'];
test('audit: repeated and empty IDs, bad PAN, a pay far from its level, rare spellings, impossible dates', () => {
  const AU = load(FILES).audit;
  const H = ['Employee ID', 'PAN', 'Pay level', 'Basic pay', 'Gender', 'Date of birth'], R = [];
  for (let i = 0; i < 120; i++) R.push(['E' + String(1000 + i), 'ABCDE' + String(1000 + i).slice(0, 4) + 'F', i % 2 ? 'L5' : 'L8', i % 2 ? 24000 + (i % 7) * 500 : 31000 + (i % 7) * 500, i % 2 ? 'Female' : 'Male', '1985-0' + (1 + i % 9) + '-15']);
  R[10][0] = 'E1011';                 // duplicate of row 11
  R[20][0] = '';                      // empty id
  R[30][1] = 'ABCDE12';               // bad PAN
  R[41][3] = 240000;                  // a L5 person paid ten times the others
  R[50][4] = 'Femail';                // a rare spelling
  R[60][5] = '2035-01-01';            // born in the future
  R[70][5] = '2015-05-05';            // aged 10
  R[80][3] = -500;                    // below zero
  const out = JSON.parse(JSON.stringify(AU.run(H, R, new Date('2026-06-01'))));
  const rows = id => out.filter(f => f.id.startsWith(id)).flatMap(f => f.items.map(i => i.row)).sort((a, b) => a - b);
  assert.deepEqual(rows('dup'), [10, 11]);
  assert.deepEqual(rows('miss'), [20]);
  assert.deepEqual(rows('pan'), [30]);
  assert.deepEqual(rows('out'), [41]);
  assert.deepEqual(rows('rare'), [50]);
  assert.deepEqual(rows('date'), [60, 70]);
  assert.deepEqual(rows('neg'), [80]);
});
test('audit: a clean file reports nothing, and a column of repeating levels is not an ID', () => {
  const AU = load(FILES).audit;
  const H = ['Employee ID', 'Pay level', 'Basic pay'], R = [];
  for (let i = 0; i < 100; i++) R.push(['E' + (1000 + i), 'L' + (5 + i % 3), 20000 + (i % 3) * 5000 + (i % 5) * 100]);
  assert.equal(AU.run(H, R, new Date('2026-06-01')).length, 0);
});
test('audit: the sentence reader', () => {
  const SK = load(FILES).skills, ctx = { R: [[1]], H: ['a'], big: false };
  ['check this file for mistakes', 'audit the data', 'find suspicious rows', 'find the errors in this file', 'look for duplicate IDs'].forEach(s => assert.ok(SK.read(s, ctx), s));
  ['check column D where the paymatrix is mentioned i want only those employees list on the top', 'make a dashboard with the number of employees', 'how many employees in column F'].forEach(s => assert.ok(!SK.read(s, ctx) || SK.read(s, ctx).sk.name !== 'audit', s));
});

// ---------------------------------------------------------------- comparison
test('compare: gap within a group only where both sides have 10+ people', () => {
  const CP = load(FILES).compare, R = [];
  for (let i = 0; i < 30; i++) R.push(['M', 'L5', 30000 + i * 100]);
  for (let i = 0; i < 12; i++) R.push(['F', 'L5', 29000 + i * 100]);
  for (let i = 0; i < 40; i++) R.push(['M', 'L8', 50000]);
  for (let i = 0; i < 3; i++) R.push(['F', 'L8', 52000]);
  const g = JSON.parse(JSON.stringify(CP.gap(R, 0, 2, 1, 'M', 'F')));
  const l5 = g.byGroup.find(x => x.group === 'L5'), l8 = g.byGroup.find(x => x.group === 'L8');
  assert.equal(l5.a.n, 30); assert.equal(l5.b.n, 12); assert.ok(l5.ok);
  assert.ok(Math.abs(l5.gap - (29550 - 31450)) < 1e-6);
  assert.equal(l8.b.n, 3); assert.equal(l8.ok, false); assert.equal(l8.gap, null);
  assert.equal(g.overall.a.n, 70); assert.equal(g.overall.b.n, 15);
});
test('compare: spread flags small groups', () => {
  const CP = load(FILES).compare;
  const s = JSON.parse(JSON.stringify(CP.spread({ L5: Array.from({ length: 20 }, (_, i) => 100 + i), L9: [5, 9] })));
  assert.equal(s.find(x => x.group === 'L5').small, false); assert.equal(s.find(x => x.group === 'L5').min, 100);
  assert.equal(s.find(x => x.group === 'L9').small, true); assert.equal(s.find(x => x.group === 'L9').max, 9);
});
