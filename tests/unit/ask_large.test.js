// A staff table like the ones that open in Large File mode (made-up rows): the questions that used to be answered wrongly
// (a column read as a group, a filter dropped, a year read as "how many different dates") must now be read as asked.
const test = require('node:test');
const assert = require('node:assert/strict');
const { sandbox } = require('./load');
const ctx = sandbox(['web/js/tasks/28-lexicon.js', 'web/js/tasks/29-csv-parse.js', 'web/js/tasks/30-messy-file-fixer.js', 'web/js/tasks/31-merge-anything.js', 'web/js/reports/41-pendency-radar.js', 'web/js/charts/60-chart-engine.js', 'web/js/charts/65-fair-compare.js', 'web/js/charts/66-drivers.js', 'web/js/tasks/37-derive.js', 'web/js/tasks/38-ask.js', 'web/js/tasks/44-hindi-typing.js']);
const A = ctx.STL.ask;
const HD = ['Emp ID', 'Name', 'Gender', 'Designation', 'Pay Level', 'District', 'Department', 'Joining Date', 'Basic Pay', 'Status'];
const DIST = ['Jaipur', 'Kota', 'Pali', 'Sikar', 'Alwar', 'Ajmer'], DES = ['Constable', 'Inspector', 'Clerk', 'Head Constable'], LVL = ['L5', 'L6', 'L7', 'L10', 'L11'];
const rows = Array.from({ length: 3000 }, (_, i) => ['RJ' + String(i + 1).padStart(7, '0'), 'Employee ' + (i + 1), i % 5 === 0 ? 'Female' : 'Male', DES[i % 4], LVL[(i * 7) % 5], DIST[(i * 13) % 6], ['Accounts', 'Admin', 'Field'][i % 3],
  (1995 + (i * 11) % 30) + '-' + String(1 + (i % 12)).padStart(2, '0') + '-' + String(1 + (i % 27)).padStart(2, '0'), String(20000 + (i * 37) % 90000), ['Active', 'Retired', 'Transferred'][i % 3 === 0 ? 1 : 0]]);
const cat = A.catalog(HD, rows), ask = q => A.parse(q, HD, rows, cat), name = i => HD[i];
const plain = x => JSON.parse(JSON.stringify(x));

test('“highest / lowest basic pay” is the biggest / smallest pay, not the Pay Level with the biggest total', () => {
  for (const [q, fn] of [['what is the highest basic pay', 'max'], ['what is the lowest basic pay', 'min'], ['who has the highest basic pay', 'max'], ['maximum basic pay', 'max']]) {
    const r = ask(q); assert.equal(r.intent, 'agg', q); assert.equal(r.fn, fn, q); assert.equal(name(r.y), 'Basic Pay', q); assert.equal(r.x, undefined, q);
  }
  const r = ask('lowest basic pay in Jaipur'); assert.equal(r.intent, 'agg'); assert.equal(r.fn, 'min'); assert.deepEqual(plain(r.conds), [{ col: 5, value: 'Jaipur' }]);
  assert.match(ask('who has the highest basic pay').say, /value only/);
});

test('a group question keeps its group: “which district has the highest basic pay” is still by district', () => {
  const r = ask('which district has the highest basic pay'); assert.equal(r.intent, 'top'); assert.equal(name(r.x), 'District');
  const t = ask('top 5 districts by basic pay'); assert.equal(t.intent, 'top'); assert.equal(name(t.x), 'District');
});

test('“which district has the fewest employees” is a ranked count, lowest first', () => {
  const r = ask('which district has the fewest employees'); assert.equal(r.intent, 'top'); assert.equal(name(r.x), 'District'); assert.equal(r.fn, 'count'); assert.equal(r.sort, 'asc');
});

test('“basic pay” does not also name “Pay Level”: no stray second grouping', () => {
  const r = ask('average basic pay by district'); assert.equal(r.intent, 'agg_by'); assert.equal(name(r.y), 'Basic Pay'); assert.equal(name(r.x), 'District'); assert.equal(r.g, undefined);
  const l = ask('pay level wise average basic pay'); assert.equal(l.intent, 'agg_by'); assert.equal(name(l.x), 'Pay Level');
});

test('years against a date column: in / after / before / between / since are counted over the dates', () => {
  const y = (q) => { const r = ask(q); assert.equal(r.intent, 'count', q); const c = r.conds.find(x => x.op === 'years'); assert.ok(c, q); assert.equal(name(c.col), 'Joining Date'); return [c.value, c.value2]; };
  assert.deepEqual(y('how many joined in 2010'), [2010, 2010]);
  assert.deepEqual(y('how many joined after 2015'), [2016, null]);
  assert.deepEqual(y('how many employees joined before 2005'), [null, 2004]);
  assert.deepEqual(y('how many employees joined between 2008 and 2012'), [2008, 2012]);
  assert.deepEqual(y('how many joined since 2018'), [2018, null]);
  const f = ask('how many female employees joined in 2010'); assert.equal(f.conds.length, 2); assert.ok(f.conds.some(c => c.value === 'Female'));
  const a = ask('average basic pay of those who joined after 2015'); assert.equal(a.intent, 'agg'); assert.equal(a.fn, 'avg'); assert.equal(name(a.y), 'Basic Pay'); assert.ok(a.conds.some(c => c.op === 'years' && c.value === 2016));
});

test('a year in a question that is not about dates is left alone', () => {
  const r = ask('how many different joining dates'); assert.equal(r.intent, 'distinct');
});

test('“not retired” / “except Jaipur” leave the value OUT; where that cannot be honoured the question is refused, never answered without the “not”', () => {
  const n = ask('how many are not retired'); assert.equal(n.intent, 'count'); assert.deepEqual(plain(n.conds), [{ col: 9, op: 'neq', value: 'Retired' }]);
  const e = ask('how many employees except Jaipur'); assert.deepEqual(plain(e.conds), [{ col: 5, op: 'neq', value: 'Jaipur' }]);
  const plainQ = ask('how many retired'); assert.deepEqual(plain(plainQ.conds), [{ col: 9, value: 'Retired' }]);
  const a = ask('average basic pay not retired'); assert.equal(a.intent, 'none'); assert.ok(a.final); assert.match(a.say, /not Retired/);
});

test('split / breakdown of one column counts its values; “place” and “staff” are district and rows', () => {
  for (const q of ['give me the gender split', 'breakdown of gender', 'gender composition']) { const r = ask(q); assert.equal(r.intent, 'count_by', q); assert.equal(name(r.x), 'Gender', q); }
  const t = ask('which place has least staff'); assert.equal(t.intent, 'top'); assert.equal(name(t.x), 'District'); assert.equal(t.sort, 'asc');
  assert.equal(ask('pay distribution').intent, 'dist');                                  // a number's spread is still a histogram
});

test('“L5 or L6” and “Jaipur and Kota” are one list of values; “neither … nor” is a not-in list', () => {
  const r = ask('how many employees are in Pay Level L5 or L6'); const c = (r.conds || [])[0]; assert.ok(c, 'cond'); assert.equal(name(c.col), 'Pay Level'); assert.equal(c.op, 'in'); assert.deepEqual(plain(c.values).slice().sort(), ['L5', 'L6']);
  const d = ask('how many employees are in Jaipur and Kota'); const dc = (d.conds || [])[0]; assert.ok(dc, 'cond'); assert.equal(dc.op, 'in'); assert.deepEqual(plain(dc.values).slice().sort(), ['Jaipur', 'Kota']);
  const n = ask('how many employees are neither in Jaipur nor Kota'); const ns = plain(n.conds || []); assert.equal(ns.length, 2); assert.ok(ns.every(x => x.op === 'neq' && name(x.col) === 'District'), JSON.stringify(ns));
});

test('“2010 or later” / “2005 or earlier” are year limits that include that year', () => {
  const a = ask('how many employees joined in 2010 or later'); const ac = a.conds[0]; assert.equal(name(ac.col), 'Joining Date'); assert.equal(ac.op, 'years'); assert.equal(ac.value, 2010); assert.equal(ac.value2, null);
  const b = ask('how many employees joined in 2005 or earlier'); const bc = b.conds[0]; assert.equal(bc.value, null); assert.equal(bc.value2, 2005);
});

test('“maximum / minimum <number> by <group>” keeps max / min instead of falling back to total', () => {
  const r = ask('maximum basic pay by district'); assert.equal(r.fn, 'max'); assert.equal(name(r.x), 'District');
  const m = ask('minimum basic pay by designation'); assert.equal(m.fn, 'min'); assert.equal(name(m.x), 'Designation');
});
