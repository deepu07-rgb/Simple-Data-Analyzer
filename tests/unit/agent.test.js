// The chat agent: plain-language instructions -> a plan (rows, numbers, conditions, action) -> the right rows.
const test = require('node:test');
const assert = require('node:assert/strict');
const { sandbox } = require('./load');
const ctx = sandbox(['web/js/tasks/28-lexicon.js', 'web/js/tasks/29-csv-parse.js', 'web/js/tasks/30-messy-file-fixer.js', 'web/js/tasks/31-merge-anything.js', 'web/js/reports/41-pendency-radar.js', 'web/js/charts/60-chart-engine.js', 'web/js/charts/65-fair-compare.js', 'web/js/charts/66-drivers.js', 'web/js/tasks/37-derive.js', 'web/js/tasks/38-ask.js', 'web/js/tasks/44-hindi-typing.js', 'web/js/tasks/46-agent.js']);
const AG = ctx.STL.agent, A = ctx.STL.ask, plain = x => JSON.parse(JSON.stringify(x));
// columns A..J; I = Amount, E = Score, D = Status
const H = ['ID', 'District', 'Item', 'Status', 'Score', 'Month', 'Qty', 'Rate', 'Amount', 'Remarks'];
const D = ['Ajmer', 'Jaipur', 'Pali', 'Kota'], S = ['Pending', 'Approved', 'Rejected'];
const R = Array.from({ length: 300 }, (_, i) => [String(1000 + i), D[i % 4], ['Tea', 'Sugar', 'Dal'][i % 3], S[(i * 7) % 3], String((i * 37) % 100), '2025-0' + (1 + i % 9), String(1 + (i * 13) % 40), String(10 + i % 7), String(100 + (i * 7919) % 9000), i % 10 ? 'ok' : '']);
R[5][8] = 'n/a';                                                  // a cell without a number
const cat = A.catalog(H, R), C = { H, R, cat };
const read = q => AG.read(q, C), ev = p => AG.evaluate(p, C);
const avg = v => v.reduce((a, b) => a + b, 0) / v.length;

test('the example: first 100 rows, average of column I, column E above it, colour column D blue', () => {
  const p = read('take first 100 rows and take average of column I and check the column E average number above that highlight in blue colour in Colum D');
  assert.equal(p.ok, true); assert.equal(p.scope.kind, 'first'); assert.equal(p.scope.n, 100);
  assert.deepEqual(plain(p.lets.map(l => [l.fn, l.col])), [['avg', 8]]);
  assert.equal(p.conds.length, 1); assert.equal(p.conds[0].col, 4); assert.equal(p.conds[0].op, 'gt'); assert.equal(p.conds[0].ref, p.lets[0].id);
  assert.equal(p.action.kind, 'color'); assert.equal(p.action.color.name, 'blue'); assert.deepEqual(plain(p.action.cols), [3]);
  const r = ev(p), first = R.slice(0, 100), nums = first.map(x => +x[8]).filter(x => !isNaN(x)), m = avg(nums);
  assert.ok(Math.abs(r.vals[p.lets[0].id] - m) < 1e-9); assert.equal(r.lets[0].n, 99); assert.equal(r.lets[0].skipped, 1);
  assert.deepEqual(plain(r.hits), first.map((x, i) => i).filter(i => +R[i][4] > m));
  assert.deepEqual(plain(AG.check(p, C)), []);
});
test('the same in Hindi and in Hinglish', () => {
  for (const q of ['पहली 100 पंक्तियों में कॉलम I का औसत निकालो और जहाँ कॉलम E उससे अधिक हो वहाँ कॉलम D को नीला करो',
                   'pehli 100 rows me column I ka average nikalo aur jahan column E usse zyada ho wahan column D ko neela karo']) {
    const p = read(q);
    assert.equal(p.scope.n, 100, q); assert.deepEqual(plain(p.lets.map(l => [l.fn, l.col])), [['avg', 8]], q);
    assert.equal(p.conds[0].col, 4, q); assert.equal(p.conds[0].op, 'gt', q); assert.ok(p.conds[0].ref, q);
    assert.equal(p.action.kind, 'color', q); assert.equal(p.action.color.name, 'blue', q); assert.deepEqual(plain(p.action.cols), [3], q);
  }
});
test('whole rows, a number, a name instead of a letter', () => {
  const p = read('highlight rows where Amount is more than 5000 in red');
  assert.equal(p.action.kind, 'color'); assert.equal(p.action.row, true); assert.equal(p.action.color.name, 'red');
  assert.deepEqual(plain(p.conds.map(c => [c.col, c.op, c.value])), [[8, 'gt', 5000]]);
  assert.equal(ev(p).hits.length, R.filter(x => +x[8] > 5000).length);
});
test('a value of the file is a condition: delete rows where Status is Rejected', () => {
  const p = read('delete rows where Status is Rejected');
  assert.equal(p.action.kind, 'delete'); assert.deepEqual(plain(p.conds.map(c => [c.col, c.op, c.value])), [[3, 'eq', 'Rejected']]);
  assert.equal(ev(p).hits.length, R.filter(x => x[3] === 'Rejected').length);
});
test('show only, sort, count, write a value, add a Yes/No column, report a number', () => {
  let p = read('show only rows where Qty is less than 10'); assert.equal(p.action.kind, 'filter'); assert.deepEqual(plain(p.conds.map(c => [c.col, c.op, c.value])), [[6, 'lt', 10]]);
  p = read('sort by Amount descending'); assert.equal(p.action.kind, 'sort'); assert.equal(p.action.dir, 'desc'); assert.deepEqual(plain(p.action.cols), [8]);
  p = read('how many rows where Score > 80'); assert.equal(p.action.kind, 'count'); assert.equal(ev(p).hits.length, R.filter(x => +x[4] > 80).length);
  p = read('write "Check" in column J where Amount is above 9000'); assert.equal(p.action.kind, 'set'); assert.equal(p.action.value, 'Check'); assert.deepEqual(plain(p.action.cols), [9]);
  p = read('add a column called Above Avg where Score is above average'); assert.equal(p.action.kind, 'flag'); assert.equal(p.action.name, 'Above Avg'); assert.equal(p.lets[0].col, 4); assert.equal(p.lets[0].fn, 'avg');
  const r = ev(p), m = avg(R.map(x => +x[4])); assert.equal(r.hits.length, R.filter(x => +x[4] > m).length);
  p = read('first 50 rows ka total Amount'); assert.equal(p.action.kind, 'report'); assert.equal(p.lets[0].fn, 'sum');
  assert.equal(ev(p).vals[p.lets[0].id], R.slice(0, 50).map(x => +x[8]).filter(x => !isNaN(x)).reduce((a, b) => a + b, 0));
});
test('compare two columns, rows a to b, last N, empty cells', () => {
  let p = read('colour column B green where column E is greater than column G');
  assert.deepEqual(plain(p.conds.map(c => [c.col, c.op, c.col2])), [[4, 'gt', 6]]); assert.deepEqual(plain(p.action.cols), [1]);
  assert.equal(ev(p).hits.length, R.filter(x => +x[4] > +x[6]).length);
  p = read('rows 11 to 20 where Score is at least 50 make bold'); assert.equal(p.scope.kind, 'range'); assert.equal(ev(p).rows.length, 10); assert.equal(p.conds[0].op, 'ge');
  p = read('last 30 rows average of Rate'); assert.equal(p.scope.kind, 'last'); assert.equal(ev(p).vals[p.lets[0].id], avg(R.slice(270).map(x => +x[7])));
  p = read('highlight Remarks yellow where Remarks is empty'); assert.equal(p.conds[0].op, 'empty'); assert.equal(ev(p).hits.length, 30);
});
test('what is missing is asked, not guessed', () => {
  const p = read('write in column J where Amount is above 9000');
  assert.ok(AG.check(p, C).some(x => /what to write/.test(x)));
  const q = read('delete rows'); assert.ok(AG.check(q, C).some(x => /which rows/.test(x)));
});
test('the plan is said back in plain words with the real numbers', () => {
  const p = read('take first 100 rows and take average of column I and where column E is above that colour column D blue');
  const words = AG.describe(p, C, ev(p), false).join(' | ');
  assert.match(words, /first 100 rows/); assert.match(words, /average of column I \(“Amount”\) = /); assert.match(words, /column E \(“Score”\) is above that average/); assert.match(words, /Colour column D \(“Status”\) blue in those rows/);
  assert.match(AG.describe(p, C, ev(p), true).join(' '), /नीला/);
  assert.equal(AG.letter(0), 'A'); assert.equal(AG.letter(25), 'Z'); assert.equal(AG.letter(26), 'AA');
});
test('"add a column" is not column A, and plain questions are not commands', () => {
  const p = read('add a column called Big where Amount is above 8000'); assert.ok(!p.conds.some(c => c.col === 0)); assert.equal(p.action.kind, 'flag');
  assert.equal(read('average amount by district').command, false);
});
// a Hindi file: Hinglish names of Devanagari columns
const HH = ['जिला', 'वस्तु', 'मात्रा', 'राशि'], RR = Array.from({ length: 60 }, (_, i) => [['अजमेर', 'जयपुर'][i % 2], ['चीनी', 'चाय'][i % 2 ? 0 : 1], String(i % 9), String(100 + i * 10)]);
const CH = { H: HH, R: RR, cat: A.catalog(HH, RR) };
test('Hindi file: rashi = राशि, jaipur = जयपुर', () => {
  const p = AG.read('jahan rashi 500 se zyada hai wahan poori row hari karo', CH);
  assert.equal(p.action.kind, 'color'); assert.equal(p.action.row, true); assert.equal(p.action.color.name, 'green');
  assert.deepEqual(plain(p.conds.map(c => [c.col, c.op, c.value])), [[3, 'gt', 500]]);
  assert.equal(AG.evaluate(p, CH).hits.length, RR.filter(x => +x[3] > 500).length);
  const q = AG.read('राशि का औसत निकालो और जिनकी मात्रा 5 से कम है उन्हें लाल करो', CH);
  assert.equal(q.action.kind, 'color'); assert.deepEqual(plain(q.conds.map(c => [c.col, c.op, c.value])), [[2, 'lt', 5]]);
});
test('a calculated column: Total = Qty × Rate, in English and Hinglish, and a percentage', () => {
  let p = read('add a column called Total = Qty * Rate');
  assert.equal(p.action.kind, 'calc'); assert.equal(p.action.a, 6); assert.equal(p.action.op, 'mul'); assert.equal(p.action.b.col, 7); assert.equal(p.action.name, 'Total');
  assert.equal(AG.calcValue(p.action, R[3]), String(+R[3][6] * +R[3][7])); assert.deepEqual(plain(AG.check(p, C)), []);
  assert.equal(ev(p).hits.length, 300, 'every row');
  p = read('Qty aur Rate ka guna naya column banao'); assert.equal(p.action.kind, 'calc'); assert.equal(p.action.op, 'mul'); assert.equal(p.action.b.col, 7);
  p = read('new column Amount ka 18 percent where Status is Approved'); assert.equal(p.action.kind, 'calc'); assert.equal(p.action.b.value, 0.18); assert.equal(p.conds[0].value, 'Approved');
  assert.equal(AG.calcValue(p.action, ['', '', '', '', '', '', '', '', '1000']), '180');
  p = read('add column Per Unit = Amount / Qty'); assert.equal(p.action.op, 'div'); assert.equal(p.action.name, 'Per Unit');
  assert.equal(AG.calcValue(p.action, ['', '', '', '', '', '', '0', '', '50']), '', 'no division by zero');
});
test('a word of the instruction is not a column: "above" is not the column "Above Avg"', () => {
  const H2 = H.concat(['Above Avg']), R2 = R.map(r => r.concat(['Yes'])), C2 = { H: H2, R: R2, cat: A.catalog(H2, R2) };
  const p = AG.read('write "Check" in column J where Amount is above 9000', C2);
  assert.deepEqual(plain(p.action.cols), [9]); assert.deepEqual(plain(p.conds.map(c => [c.col, c.op, c.value])), [[8, 'gt', 9000]]);
});
