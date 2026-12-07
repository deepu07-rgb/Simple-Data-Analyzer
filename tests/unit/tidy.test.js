// "Tidy my data": what is found, what is ticked in advance, and how the ticked fixes are put together. Made-up data only.
const test = require('node:test');
const assert = require('node:assert/strict');
const { sandbox } = require('./load');

function load() {
  const ctx = sandbox([]);
  const fs = require('fs'), vm = require('vm'), path = require('path');
  vm.runInContext('var STL = { chat: { api: {} }, ui: { T: function (a) { return a; }, esc: function (s) { return String(s); } }, agent: {} };', ctx);
  ['web/js/tasks/57-skills.js', 'web/js/tasks/58-skill-clean.js', 'web/js/tasks/64-skill-tidy.js'].forEach(f => vm.runInContext(fs.readFileSync(path.join(__dirname, '..', '..', f), 'utf8'), ctx, { filename: f }));
  return ctx.STL;
}
const plain = x => JSON.parse(JSON.stringify(x));
const TD = load().tidy;

test('numbers written as text are read, and doubtful ones are not', () => {
  assert.equal(TD.num('₹ 1,20,000/-'), '120000');
  assert.equal(TD.num('Rs. 12,500'), '12500');
  assert.equal(TD.num('(500)'), '-500');
  assert.equal(TD.num('१२३'), '123');
  assert.equal(TD.num(' 12.50 '), '12.50');
  assert.equal(TD.num('1,2'), null);            // not a grouping that exists
  assert.equal(TD.num('12 000'), null);
  assert.equal(TD.num('abc'), null);
  assert.equal(TD.num('3/4/21'), null);
});

test('blank markers: N/A is always one, nil / none are only a "check"', () => {
  assert.equal(TD.blankKind('N/A'), 'safe');
  assert.equal(TD.blankKind(' - '), 'safe');
  assert.equal(TD.blankKind('?'), 'safe');
  assert.equal(TD.blankKind('Nil'), 'check');
  assert.equal(TD.blankKind('not available'), 'check');
  assert.equal(TD.blankKind('Jaipur'), null);
  assert.equal(TD.blankKind('NAMAN'), null);
});

test('dates: the way most of the column is written wins; unclear and impossible dates are left alone', () => {
  const a = TD.analyseDates(['03-04-2021', '15-04-2021', '3/4/21', '2021-04-05', '07-04-2021', '31-02-2021', '5 Apr 2021']);
  assert.equal(a.impossible.length, 1);                       // 31-02
  assert.equal(a.dominant, 'num~dm~-~4~1');                   // dd-mm-yyyy
  const m = a.items.find(x => x.i === 2); assert.deepEqual([m.d, m.m, m.y], [3, 4, 2021]);
  // month-first evidence: a second part above 12
  const b = TD.analyseDates(['04/13/2021', '04/14/2021', '05/06/2021']);
  assert.ok(b.items.every(x => x.ord === 'md'));
  // both orders in one column: the cells that could be either are unclear
  const c = TD.analyseDates(['13/04/2021', '04/13/2021', '05/06/2021']);
  assert.equal(c.unclear.length, 1);
});

const H = ['Name', 'District', 'Pay', 'Mobile', 'Joined', 'Remarks'];
function table() {
  return [
    ['Ram ', 'Jaipur', '₹ 20,000', '9876543210', '03-04-2021', 'ok'],
    ['Sita', 'jaipur', '21000', '9876543211', '15-04-2021', 'N/A'],
    ['Gita', 'Jaipur', '22,000/-', '09876543212', '3/4/21', 'ok'],
    ['Mohan', 'Ajmer', '', '9876543213', '2021-04-05', 'ok'],
    ['Mohan', 'Ajmer', '', '9876543213', '2021-04-05', 'ok'],
    ['', '', '', '', '', ''],
    ['Rita', 'Ajmer', 'N/A', '9876543214', '07-04-2021', 'ok']
  ];
}
const cat = (R) => H.map((h, i) => {
  const d = {}; R.forEach(r => { if (String(r[i]).trim() !== '') d[r[i]] = 1; });
  return { i, name: h, numeric: false, date: false, p: { distinct: Object.keys(d).length } };
});

test('analyse: finds spaces, markers, text numbers and dates, and skips phone numbers', () => {
  const R = table(), props = TD.analyse({ H, R, cat: cat(R) });
  const ops = props.map(p => p.op + ':' + p.col);
  assert.ok(ops.includes('space:0'), 'a trailing space in Name');
  assert.ok(ops.includes('number:2'), 'Pay written with ₹ and commas');
  assert.ok(ops.includes('date:4'), 'mixed dates');
  assert.ok(ops.includes('blank:2'), 'N/A in a number column');
  assert.ok(ops.includes('blank:5'), 'N/A in Remarks');
  assert.ok(!ops.some(o => o.startsWith('number:3')), 'a Mobile column is never turned into numbers');
  const num = props.find(p => p.op === 'number'); assert.equal(num.tick, true);
  assert.deepEqual(plain(num.cells.map(c => c.v)), ['20000', '22000']);
  const dt = props.find(p => p.op === 'date'); assert.deepEqual(plain(dt.cells.map(c => c.v)), ['03-04-2021', '05-04-2021', '05-04-2021']);   // 3/4/21 and the two 2021-04-05
  assert.equal(dt.target, '05-03-2024');
  const mp = props.find(p => p.op === 'map' && p.col === 1); assert.ok(mp && mp.members.includes('jaipur') && mp.canon === 'Jaipur' && mp.tick === true);
});

test('collect: ticked fixes only, in order, and the result is the same as doing them one by one', () => {
  const R = table(), ctx = { H, R, cat: cat(R) }, props = TD.analyse(ctx);
  const on = {}; props.forEach(p => { if (p.tick) on[p.id] = true; });
  const out = TD.collect(ctx, props, { on, to: {}, fill: {}, empty: true, dupes: false }, []);
  const at = (r, c) => (out.changes.find(x => x.r === r && x.c === c) || {}).v;
  assert.equal(at(0, 0), 'Ram');                  // space
  assert.equal(at(0, 2), '20000');                // number
  assert.equal(at(1, 1), 'Jaipur');               // variant
  assert.equal(at(1, 5), '');                     // N/A → empty
  assert.equal(at(6, 2), '');                     // N/A in a number column
  assert.equal(out.removed, 1); assert.deepEqual(plain(out.keep), [0, 1, 2, 3, 4, 6]);   // the empty row
  // nothing ticked: nothing happens
  const none = TD.collect(ctx, props, { on: {}, to: {}, fill: {}, empty: false, dupes: false }, []);
  assert.equal(none.changes.length, 0); assert.equal(none.keep, null);
});

test('empty cells: only filled when asked, and only with a value already in the column or the chosen label', () => {
  const R = [['North', 'a'], ['', 'b'], ['', 'c'], ['South', 'd'], ['', 'e'], ['', 'f'], ['East', 'g'], ['', 'h'], ['', 'i'], ['West', 'j']];
  const ctx = { H: ['Zone', 'Item'], R, cat: [] }, bl = TD.blanks(ctx);
  assert.equal(bl.length, 1); assert.equal(bl[0].merged, true, 'blank cells under a group name look like merged cells');
  const leave = TD.collect(ctx, [], { on: {}, to: {}, fill: {}, empty: false, dupes: false }, bl);
  assert.equal(leave.changes.length, 0);
  const down = TD.collect(ctx, [], { on: {}, to: {}, fill: { 0: 'down' }, empty: false, dupes: false }, bl);
  assert.equal(down.changes.length, 6); assert.equal(down.changes.find(x => x.r === 1).v, 'North'); assert.equal(down.changes.find(x => x.r === 8).v, 'East');
  const lab = TD.collect(ctx, [], { on: {}, to: {}, fill: { 0: 'label' }, label: 'Not available', empty: false, dupes: false }, bl);
  assert.equal(lab.changes.find(x => x.r === 1).v, 'Not available');
  const nums = TD.blanks({ H: ['x'], R: [['10'], [''], ['30'], ['20'], ['']], cat: [] })[0];
  assert.equal(nums.median, 20);
  const med = TD.collect({ H: ['x'], R: [['10'], [''], ['30'], ['20'], ['']], cat: [] }, [], { on: {}, to: {}, fill: { 0: 'median' }, empty: false, dupes: false }, [nums]);
  assert.equal(med.changes.length, 2); assert.equal(med.changes[0].v, '20');
});

test('repeated rows are found after the spaces are fixed, and the first copy stays', () => {
  const R = [['Ram', 'a'], ['Ram ', 'a'], ['Sita', 'b']];
  const ctx = { H: ['n', 'm'], R, cat: [] }, props = TD.analyse(ctx), on = {}; props.forEach(p => { on[p.id] = true; });
  const out = TD.collect(ctx, props, { on, to: {}, fill: {}, empty: false, dupes: true }, []);
  assert.deepEqual(plain(out.keep), [0, 2]); assert.equal(out.removed, 1);
});

test('what the person types: whole-table tidy-up phrases are taken, column-code cleaning is left to the older skill', () => {
  const yes = ['tidy my data', 'clean up this file', 'fix the formatting', 'handle the missing values', 'my data is messy', 'fill blank cells in column F', 'dates in different formats', 'numbers stored as text',
    'data saaf karo', 'file theek karo', 'khali cells bharo', 'डेटा साफ़ करो', 'खाली सेल देखो'];
  yes.forEach(q => assert.ok(TD.wants(q), q));
  const no = ['clean the codes in column C', 'merge L5-FIXED into L5', 'make a dashboard of the data', 'how many rows have missing', 'show a chart of the file', 'merge the two files together'];
  no.forEach(q => assert.ok(!TD.wants(q), q));
});

// ---- the health score
function loadHealth() {
  const ctx = sandbox([]);
  const fs = require('fs'), vm = require('vm'), path = require('path');
  vm.runInContext('var STL = { chat: { api: {} }, ui: { T: function (a) { return a; }, esc: function (s) { return String(s); } }, agent: {} };', ctx);
  ['web/js/tasks/57-skills.js', 'web/js/tasks/58-skill-clean.js', 'web/js/tasks/60-skill-audit.js', 'web/js/tasks/64-skill-tidy.js', 'web/js/tasks/67-skill-health.js'].forEach(f => vm.runInContext(fs.readFileSync(path.join(__dirname, '..', '..', f), 'utf8'), ctx, { filename: f }));
  return ctx.STL.health;
}
test('health: a tidy table scores high, a messy one lower, and every part is between 0 and 1', () => {
  const HL = loadHealth();
  const tidy = []; for (let i = 0; i < 30; i++) tidy.push(['P' + i, i % 2 ? 'Jaipur' : 'Ajmer', String(20000 + i * 100), '2021-04-' + String(1 + (i % 28)).padStart(2, '0')]);
  const t = HL.score({ H: ['Name', 'District', 'Pay', 'Joined'], R: tidy, cat: [] });
  assert.ok(t.score >= 95, 'tidy score ' + t.score);
  const R = table(), m = HL.score({ H, R, cat: cat(R) });
  assert.ok(m.score < t.score && m.score >= 0 && m.score <= 100, 'messy score ' + m.score);
  Object.values(m.parts).forEach(v => assert.ok(v >= 0 && v <= 1));
  assert.equal(m.emptyRows, 1); assert.equal(m.dupRows, 1);
  assert.ok(m.fixes.some(f => f.op === 'number') && m.fixes.some(f => f.op === 'date'));
});

test('health: one badly broken column keeps a big file from scoring “very tidy”', () => {
  const HL = loadHealth(), R = [];
  for (let i = 0; i < 400; i++) R.push(['P' + i, i % 2 ? 'Jaipur' : 'Ajmer', String(20000 + i), i % 7 === 0 ? '2021-04-' + String(1 + (i % 28)).padStart(2, '0') : String(1 + (i % 28)).padStart(2, '0') + '-04-2021']);
  const h = HL.score({ H: ['Name', 'District', 'Pay', 'Joined'], R, cat: [] });
  assert.ok(h.score <= 89 && h.grade !== 'tidy', 'score ' + h.score + ' ' + h.grade);          // 1 date in 7 is written another way
});
