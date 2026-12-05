// Monthly report: reading dates the way Indian offices write them, listing months, totals and comparison with last month, groups, sentences
const test = require('node:test'), assert = require('node:assert/strict');
const { sandbox } = require('./load');
const ctx = sandbox(['web/js/tasks/30-messy-file-fixer.js', 'web/js/charts/60-chart-engine.js', 'web/js/reports/44-monthly-report.js']);
const MR = ctx.STL.monthly, plain = x => JSON.parse(JSON.stringify(x));

test('dates: day first by default, month first only when the file proves it', () => {
  assert.deepEqual(plain(MR.parseDate('05/03/2024')), { y: 2024, m: 3, d: 5 });
  assert.deepEqual(plain(MR.parseDate('05/03/2024', false)), { y: 2024, m: 5, d: 3 });
  assert.deepEqual(plain(MR.parseDate('25-03-24')), { y: 2024, m: 3, d: 25 });
  assert.deepEqual(plain(MR.parseDate('2024-03-05 14:30:00')), { y: 2024, m: 3, d: 5 });
  assert.deepEqual(plain(MR.parseDate('5 Mar 2024')), { y: 2024, m: 3, d: 5 });
  assert.deepEqual(plain(MR.parseDate('March 5, 2024')), { y: 2024, m: 3, d: 5 });
  assert.deepEqual(plain(MR.parseDate('05.03.2024')), { y: 2024, m: 3, d: 5 });
  assert.deepEqual(plain(MR.parseDate('March 2024')), { y: 2024, m: 3, d: 1 });
  assert.deepEqual(plain(MR.parseDate(45356)), { y: 2024, m: 3, d: 5 });                    // an Excel serial number
  assert.deepEqual(plain(MR.parseDate('०५/०३/२०२४')), { y: 2024, m: 3, d: 5 });               // Hindi digits
  assert.deepEqual(plain(MR.parseDate('5 मार्च 2024')), { y: 2024, m: 3, d: 5 });
  assert.deepEqual(plain(MR.parseDate('12 फ़रवरी 2024')), { y: 2024, m: 2, d: 12 });
  assert.deepEqual(plain(MR.parseDate('1 अक्तूबर 2023')), { y: 2023, m: 10, d: 1 });
  ['31/02/2024', 'abc', '', null, '13/13/2024', '2024', 'Rs 5,000', '1234567'].forEach(v => assert.equal(MR.parseDate(v), null, String(v)));
});

// three months of a district fee register, dd/mm/yyyy, a few bad dates, one empty amount
const D = ['जयपुर', 'कोटा', 'अजमेर', 'सीकर'];
const H = ['क्रम', 'दिनांक', 'जिला', 'राशि', 'विवरण'], R = [];
let n = 1;
const add = (d, m, y, dist, amt) => R.push([n++, `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`, dist, amt, 'x' + n]);
for (let d = 1; d <= 28; d++) { add(d, 1, 2024, D[d % 4], 1000 + d); add(d, 2, 2024, D[(d + 1) % 4], 2000 + d); }
for (let d = 1; d <= 31; d++) add(d, 3, 2024, D[d % 4], 3000 + d * 10);
R.push([n++, 'तारीख नहीं', 'जयपुर', 500, 'bad']); R.push([n++, '10/03/2024', 'कोटा', '', 'empty amount']);

test('the date column and the months are found', () => {
  const dc = MR.dateColumns(H, R); assert.equal(dc[0].ci, 1); assert.equal(dc[0].dayFirst, true);
  const ms = MR.months(H, R, 1, true); assert.deepEqual(plain(ms.map(m => [m.key, m.n])), [['2024-01', 28], ['2024-02', 28], ['2024-03', 32]]);
  assert.equal(MR.dateColumns(H, R).some(c => c.ci === 3), false, 'an amount column is not a date column');
});
test('a file that writes month first is recognised', () => {
  const rows = [['03/25/2024', 1], ['03/26/2024', 2], ['04/01/2024', 3], ['04/02/2024', 4]];
  const dc = MR.dateColumns(['Date', 'Qty'], rows); assert.equal(dc[0].dayFirst, false);
  assert.deepEqual(plain(MR.months(['Date', 'Qty'], rows, 0, false).map(m => m.key)), ['2024-03', '2024-04']);
});
test('suggestions: the amount is the figure, the district is the grouping', () => {
  const sg = MR.suggest(H, R, 1);
  assert.equal(sg.measures[0].name, 'राशि'); assert.equal(sg.measures[0].fn, 'sum');
  assert.ok(sg.groups.some(g => g.name === 'जिला'));
});
test('one month: total, count, comparison with last month, groups', () => {
  const res = MR.compute(H, R, { dateCol: 1, dayFirst: true, month: '2024-03', measure: { ci: 3, fn: 'sum' }, group: 2 });
  let tot = 0; for (let d = 1; d <= 31; d++) tot += 3000 + d * 10;
  assert.equal(res.rows, 32); assert.equal(res.total, tot); assert.equal(res.prevRows, 28);
  let prev = 0; for (let d = 1; d <= 28; d++) prev += 2000 + d;
  assert.equal(res.prevTotal, prev); assert.ok(Math.abs(res.change - (tot - prev) / prev * 100) < 1e-9);
  assert.equal(res.undated, 1, 'the unreadable date is counted aside, not in the month'); assert.equal(res.blanks, 1, 'the empty amount is reported');
  assert.equal(res.groups.length, 4); assert.equal(res.groups.reduce((t, g) => t + g.value, 0), tot);
  assert.ok(res.groups[0].value >= res.groups[1].value, 'biggest first'); assert.ok(Math.abs(res.groups.reduce((t, g) => t + g.share, 0) - 100) < 1e-6);
  assert.ok(res.groups.every(g => g.prev !== null), 'each district has a last-month value');
  assert.equal(res.days.length, 31); assert.equal(res.days[9].value, 3100, 'day 10 holds its own amount (the empty one adds nothing)');
  const first = MR.compute(H, R, { dateCol: 1, dayFirst: true, month: '2024-01', measure: { ci: 3, fn: 'sum' } });
  assert.equal(first.prevRows, 0); assert.equal(first.change, null);
});
test('average and count modes', () => {
  const av = MR.compute(H, R, { dateCol: 1, dayFirst: true, month: '2024-02', measure: { ci: 3, fn: 'avg' }, group: 2 });
  assert.ok(Math.abs(av.total - (2000 * 28 + 406) / 28) < 1e-9); assert.equal(av.groups[0].share, null, 'a share of averages means nothing');
  const ct = MR.compute(H, R, { dateCol: 1, dayFirst: true, month: '2024-02', measure: null, group: 2 });
  assert.equal(ct.total, 28); assert.equal(ct.fn, 'count');
});
test('more groups than fit: the rest is one line, and the total still adds up', () => {
  const rows = []; for (let i = 0; i < 40; i++) rows.push(['0' + (1 + i % 9) + '/04/2024', 'G' + (i % 12), 100 + i]);
  const res = MR.compute(['d', 'g', 'a'], rows, { dateCol: 0, dayFirst: true, month: '2024-04', measure: { ci: 2, fn: 'sum' }, group: 1, top: 5 });
  assert.equal(res.groups.length, 5); assert.equal(res.groupCount, 12); assert.equal(res.others.n, 7);
  assert.ok(Math.abs(res.groups.reduce((t, g) => t + g.value, 0) + res.others.value - res.total) < 1e-9);
});
test('sentences in English and in Hindi', () => {
  const res = MR.compute(H, R, { dateCol: 1, dayFirst: true, month: '2024-03', measure: { ci: 3, fn: 'sum' }, group: 2 });
  const en = MR.story(res, 'en').join(' '), hi = MR.story(res, 'hi').join(' ');
  assert.match(en, /Total राशि for March 2024/); assert.match(en, /higher than February 2024/); assert.match(en, /Highest जिला/); assert.match(en, /Busiest day/);
  assert.match(hi, /मार्च 2024 का कुल राशि/); assert.match(hi, /फ़रवरी 2024/); assert.match(hi, /अधिक/); assert.match(hi, /सबसे अधिक/);
  const c = MR.cautions(res, 'en').join(' '); assert.match(c, /could not be read/); assert.match(c, /check them/);
  assert.match(MR.story(MR.compute(H, R, { dateCol: 1, dayFirst: true, month: '2024-01', measure: { ci: 3, fn: 'sum' } }), 'en').join(' '), /no records for December 2023/);
  assert.equal(MR.indian(1234567), '12,34,567'); assert.equal(MR.monthName(2024, 10, 'hi'), 'अक्तूबर 2024');
});
