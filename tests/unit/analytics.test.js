// Forecast, pivot and executive-summary skills: the arithmetic and the sentence reading, no browser needed.
const test = require('node:test');
const assert = require('node:assert/strict');
const { sandbox } = require('./load');
const fs = require('fs'), vm = require('vm'), path = require('path');

function load() {
  const ctx = sandbox([]);
  vm.runInContext('var STL = { chat: { api: {} }, ui: { T: function (a) { return a; }, esc: function (s) { return String(s); } }, agent: {} };', ctx);
  ['web/js/tasks/57-skills.js', 'web/js/tasks/65-skill-analytics.js'].forEach(f => vm.runInContext(fs.readFileSync(path.join(__dirname, '..', '..', f), 'utf8'), ctx, { filename: f }));
  return ctx.STL;
}
const STL = load(), AN = STL.analytics, S = STL.skills;
const plain = x => JSON.parse(JSON.stringify(x));
const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, a + ' vs ' + b);

// a small made-up sales register: 30 months, two regions, two products
function monthRows(n, f) { const rows = []; for (let i = 0; i < n; i++) { const y = 2022 + Math.floor((i + 0) / 12), m = (i % 12) + 1; for (let d = 1; d <= 3; d++) rows.push([`${y}-${String(m).padStart(2, '0')}-${String(d * 9).padStart(2, '0')}`, i % 2 ? 'North' : 'South', d % 2 ? 'Pens' : 'Paper', String(f(i) / 3)]); } return rows; }
const HEAD = ['Order date', 'Region', 'Product', 'Sales'];
function mkctx(rows, extra) {
  const col = (i, o) => Object.assign({ i, name: HEAD[i], words: [], p: { distinct: 5 }, numeric: false, measure: false, date: false, cat: false, catOk: false }, o);
  return Object.assign({ H: HEAD, R: rows, big: false, cat: [col(0, { date: true, p: { distinct: 90, date: true } }), col(1, { cat: true, catOk: true, vals: ['North', 'South'], p: { distinct: 2 } }), col(2, { cat: true, catOk: true, vals: ['Pens', 'Paper'], p: { distinct: 2 } }), col(3, { numeric: true, measure: true, p: { distinct: 80, numeric: true } })] }, extra || {});
}

test('series: months are added up, empty months in the range are kept as gaps, the last day is known', () => {
  const rows = [['2025-01-05', 'a', 'b', '10'], ['2025-01-20', 'a', 'b', '5'], ['2025-03-02', 'a', 'b', '7'], ['2025-04-15', 'a', 'b', '1,000'], ['bad date', 'a', 'b', '3'], ['2025-04-20', 'a', 'b', 'x']];
  const s = plain(AN.series(rows, 0, 3, 'sum'));
  assert.deepEqual(s.points.map(p => p.k), ['2025-01', '2025-02', '2025-03', '2025-04']);
  assert.deepEqual(s.points.map(p => p.y), [15, null, 7, 1000]);
  assert.equal(s.missing, 1); assert.equal(s.lastDay, 15); assert.equal(s.lastDays, 30);
  assert.deepEqual(plain(AN.series(rows, 0, 3, 'count')).points.map(p => p.y), [2, null, 1, 2]);   // the unreadable amount still counts as a row only when counting rows; a bad date never does
  assert.deepEqual(plain(AN.series(rows, 0, 3, 'avg')).points.map(p => p.y), [7.5, null, 7, 1000]);
});

test('forecast: a perfect straight line is continued exactly, with no range', () => {
  const pts = Array.from({ length: 12 }, (_, i) => ({ k: AN_k(i), y: 100 + 10 * i }));
  const f = plain(AN.forecast(pts, 3));
  near(f.slope, 10); near(f.intercept, 100); near(f.sd, 0);
  assert.deepEqual(f.forecast.map(p => Math.round(p.y)), [220, 230, 240]);
  assert.deepEqual(f.forecast.map(p => p.k), ['2026-01', '2026-02', '2026-03']);
  assert.equal(f.direction, 'up'); assert.equal(f.seasonal, false);
  near(f.forecast[0].lo, f.forecast[0].y); near(f.forecast[0].hi, f.forecast[0].y);
});
function AN_k(i) { const t = 2025 * 12 + i; return Math.floor(t / 12) + '-' + String((t % 12) + 1).padStart(2, '0'); }

test('forecast: the range is 1.5 times the scatter around the line, never below zero for amounts that are never negative', () => {
  const ys = [10, 14, 9, 15, 11, 16, 12, 17]; const pts = ys.map((y, i) => ({ k: AN_k(i), y }));
  const f = AN.forecast(pts, 2), n = ys.length;
  let sx = 0, sy = 0; ys.forEach((y, i) => { sx += i; sy += y; }); const mx = sx / n, my = sy / n; let sxx = 0, sxy = 0; ys.forEach((y, i) => { sxx += (i - mx) ** 2; sxy += (i - mx) * (y - my); });
  const b = sxy / sxx, a = my - b * mx; let ssr = 0; ys.forEach((y, i) => { ssr += (y - (a + b * i)) ** 2; });
  const sd = Math.sqrt(ssr / (n - 2)); near(f.sd, sd); near(f.band, 1.5 * sd);
  near(f.forecast[0].y, a + b * n); near(f.forecast[0].hi - f.forecast[0].y, 1.5 * sd);
  const low = AN.forecast([{ k: AN_k(0), y: 5 }, { k: AN_k(1), y: 1 }, { k: AN_k(2), y: 6 }, { k: AN_k(3), y: 0 }, { k: AN_k(4), y: 4 }, { k: AN_k(5), y: 0 }, { k: AN_k(6), y: 3 }], 3);
  assert.ok(low.forecast.every(p => p.lo >= 0 && p.y >= 0));
});

test('forecast: a flat, noisy series is called flat; a falling one is called falling; an empty month is skipped', () => {
  const flat = AN.forecast([10, 12, 9, 11, 10, 12, 9, 11].map((y, i) => ({ k: AN_k(i), y })), 1); assert.equal(flat.direction, 'flat');
  const down = AN.forecast([100, 90, 82, 70, 61, 50, 41, 30].map((y, i) => ({ k: AN_k(i), y })), 1); assert.equal(down.direction, 'down');
  const gap = AN.forecast([{ k: AN_k(0), y: 10 }, { k: AN_k(1), y: 20 }, { k: AN_k(2), y: null }, { k: AN_k(3), y: 40 }, { k: AN_k(4), y: 50 }], 1);
  assert.equal(gap.observed, 4); near(gap.forecast[0].y, 60);       // the line 10, 20, (30), 40, 50 goes on to 60
});

test('forecast: a yearly pattern is added only with 24 or more months; 12 or 18 months stay a plain line', () => {
  const seas = [0, 0, 5, 10, 20, 30, 30, 20, 10, 5, 0, 0], make = n => Array.from({ length: n }, (_, i) => ({ k: AN_k(i), y: 100 + 2 * i + seas[i % 12] }));
  assert.equal(AN.forecast(make(18), 1).seasonal, false);
  const f = AN.forecast(make(36), 12); assert.equal(f.seasonal, true);
  f.forecast.forEach((p, h) => { const i = 36 + h; near(p.y, 100 + 2 * i + seas[i % 12], 1e-6); });   // the pattern and the slope are recovered exactly
});

test('forecast chart: an inline svg with the actual line, the dashed forecast and the band', () => {
  const pts = Array.from({ length: 8 }, (_, i) => ({ k: AN_k(i), y: 10 + i * 2 + (i % 2) })), f = AN.forecast(pts, 3), svg = AN.svg(pts, f.forecast);
  assert.match(svg, /^<svg/); assert.match(svg, /data-fc-actual/); assert.match(svg, /data-fc-line/); assert.match(svg, /data-fc-band/); assert.match(svg, /stroke-dasharray/);
  assert.ok(!/NaN|undefined/.test(svg));
});

test('forecast sentences: English, Hinglish and Hindi, weeks, tools and unclear measures', () => {
  const ctx = mkctx(monthRows(30, i => 300 + 10 * i)), rd = q => AN.forecastRead(q, ctx);
  let r = plain(rd('forecast the next 3 months of Sales')); assert.deepEqual([r.kind, r.vi, r.di, r.months, r.fn], ['forecast', 3, 0, 3, 'sum']);
  r = plain(rd('please predict average Sales for the next 6 months')); assert.deepEqual([r.kind, r.months, r.fn], ['forecast', 6, 'avg']);
  r = plain(rd('predict next quarter Sales')); assert.equal(r.months, 3);
  r = plain(rd('forecast Sales for the next 2 quarters')); assert.equal(r.months, 6);
  r = plain(rd('forecast Sales for the next year')); assert.equal(r.months, 12);
  r = plain(rd('forecast next month sales')); assert.equal(r.months, 1);
  r = plain(rd('forecast Sales next 40 months')); assert.equal(r.months, 24);                       // never more than 2 years ahead
  r = plain(rd('agle 3 mahine ka Sales ka anuman')); assert.deepEqual([r.kind, r.vi, r.months], ['forecast', 3, 3]);
  r = plain(rd('अगले 3 महीने की Sales का अनुमान')); assert.deepEqual([r.kind, r.vi, r.months], ['forecast', 3, 3]);
  r = plain(rd('अगले दो महीने Sales का पूर्वानुमान')); assert.equal(r.months, 2);
  r = plain(rd('forecast the number of orders next 4 months')); assert.deepEqual([r.kind, r.fn, r.months], ['forecast', 'count', 4]);
  r = plain(rd('forecast Sales next 2 weeks')); assert.equal(r.kind, 'monthly-only');
  assert.equal(rd('open the forecast tool'), null);
  assert.equal(rd('how many orders in North'), null);
  assert.equal(rd('what is the project name'), null);
  assert.equal(rd('forecast the salary budget'), null);                                              // “salary” is not a unit of time; no measure column named and no “next …”: left to the older tool
  assert.equal(AN.forecastRead('forecast Sales next 3 months', Object.assign(mkctx([]), { R: [] })), null);
  assert.equal(AN.forecastRead('forecast Sales next 3 months', Object.assign(mkctx(monthRows(3, i => i)), { big: true })), null);
  const two = mkctx(monthRows(30, i => i)); two.cat.push(Object.assign({}, two.cat[3], { i: 4 })); two.H = HEAD.concat(['Units']);
  r = plain(AN.forecastRead('forecast the next 3 months', two)); assert.equal(r.kind, 'choose'); assert.deepEqual(r.options, [3, 4]);
});

test('pivot: counts, sums and averages with totals; small matrices are complete; big ones keep the biggest and add "Other"', () => {
  const rows = [['n', 'A', 'x', '10'], ['n', 'A', 'y', '20'], ['n', 'B', 'x', '30'], ['s', 'A', 'x', '40'], ['s', 'B', 'y', '50'], ['s', 'B', 'y', '60']];
  const c = plain(AN.pivot(rows, 0, 1, -1, 'count'));
  assert.deepEqual(c.rowKeys, ['n', 's']); assert.deepEqual(c.colKeys, ['A', 'B']);               // the bigger group first (ties by name)
  assert.deepEqual(c.cells, [[2, 1], [1, 2]]); assert.deepEqual(c.rowTot, [3, 3]); assert.deepEqual(c.colTot, [3, 3]); assert.equal(c.grand, 6);
  const s = plain(AN.pivot(rows, 0, 2, 3, 'sum')); assert.deepEqual(s.rowKeys, ['s', 'n']); assert.deepEqual(s.colTot.slice().sort((a, b) => a - b), [80, 130]); assert.equal(s.grand, 210);
  const a = plain(AN.pivot(rows, 0, 2, 3, 'avg')); const xs = a.colKeys.indexOf('x'), ns = a.rowKeys.indexOf('n'); near(a.cells[ns][xs], 20); near(a.rowTot[ns], 20); near(a.grand, 35);
  const many = Array.from({ length: 40 }, (_, i) => ['g' + i, 'k' + (i % 20), 'x', String(i + 1)]);
  const big = plain(AN.pivot(many, 0, 1, 3, 'sum', { maxR: 10, maxC: 5 }));
  assert.equal(big.rowKeys.length, 11); assert.equal(big.colKeys.length, 6); assert.match(big.rowKeys[10], /^Other \(30 more\)$/); assert.equal(big.otherRows, 30); assert.equal(big.totalRows, 40);
  near(big.grand, 820); near(big.rowTot.reduce((x, y) => x + (y || 0), 0), 820); near(big.colTot.reduce((x, y) => x + (y || 0), 0), 820);   // nothing is lost in "Other"
  assert.deepEqual(plain(AN.pivot([['a', '', '1']], 0, 1, -1, 'count').colKeys), ['(blank)']);
});

test('pivot sentences: needs the word pivot / cross-tab and two grouping columns', () => {
  const ctx = mkctx(monthRows(4, i => i)), rd = q => AN.pivotRead(q, ctx);
  assert.deepEqual(plain(rd('pivot of Region by Product')), { ri: 1, ci: 2, vi: -1, fn: 'count' });
  assert.deepEqual(plain(rd('cross-tab of Product and Region')), { ri: 2, ci: 1, vi: -1, fn: 'count' });
  assert.deepEqual(plain(rd('total Sales by Region and Product pivot')), { ri: 1, ci: 2, vi: 3, fn: 'sum' });
  assert.deepEqual(plain(rd('average Sales pivot of Product by Region')), { ri: 2, ci: 1, vi: 3, fn: 'avg' });
  assert.deepEqual(plain(rd('Region Product ka pivot banao')), { ri: 1, ci: 2, vi: -1, fn: 'count' });
  assert.deepEqual(plain(rd('Region और Product का पिवट')), { ri: 1, ci: 2, vi: -1, fn: 'count' });
  assert.equal(rd('count by Region and Product'), null);                  // the chat's own two-way chart answers this
  assert.equal(rd('pivot of Region'), null);
  assert.equal(rd('open the pivot tool'), null);
  assert.equal(rd('pivot chart of Region by Product'), null);
});

test('mentions: whole header, plural or singular, column letters; the longer header wins', () => {
  const m = (q, H) => plain(AN.mentions(q, H)).map(x => x.i);
  assert.deepEqual(m('total sales by region', ['Sale', 'Region', 'Order Date']), [0, 1]);
  assert.deepEqual(m('count of order date by month', ['Date', 'Order Date', 'Month']), [1, 2]);
  assert.deepEqual(m('sum of column C', ['a', 'b', 'c']).includes(2), true);
  assert.deepEqual(m('vendor wise trips', ['VendorID', 'Trips']), [0, 1]);
});

test('executive summary: sentences it takes, and the ones it leaves to the first-look and the dashboard commands', () => {
  const ctx = mkctx(monthRows(4, i => i)), rd = q => AN.summaryRead(q, ctx);
  ['give me an executive summary of this data', 'write a summary for the SP', 'prepare talking points for the review meeting', 'bullet summary please', 'कार्यकारी सारांश बनाओ', 'karyakari saransh do', 'boss ke liye summary'].forEach(q => assert.ok(rd(q), q));
  ['give me a summary of this file', 'summarise this file', 'what should I look at first', 'explain the dashboard', 'executive summary dashboard', 'total sales by region'].forEach(q => assert.equal(rd(q), null, q));
});

test('executive summary facts: counted from the rows (size, groups, totals, direction, empty cells, repeats)', () => {
  const rows = monthRows(30, i => 300 + 30 * i); rows.push(rows[0].slice()); for (let k = 0; k < 8; k++) rows.push(['2024-03-0' + (k + 1), '', 'Pens', '']);
  const ctx = mkctx(rows), F = plain(AN.facts(ctx)), by = id => (F.find(f => f.id === id) || {}).en;
  assert.equal(by('size'), 'The file has ' + (rows.length).toLocaleString('en-IN') + ' rows and 4 columns.');
  assert.match(by('groups'), /By Region there are 2 different values.*“South” 46.*“North” 45/);
  const tot = rows.reduce((s, r) => s + (parseFloat(r[3]) || 0), 0);
  assert.match(by('measure3'), new RegExp('“Sales”: total ' + Math.round(tot).toLocaleString('en-IN')));
  assert.match(by('trend'), /Month by month \(Jan 2022 to Jun 2024\) the total “Sales” is rising/);
  assert.match(by('blanks'), /“Region” \(/); assert.match(by('dups'), /1 row is an exact repeat/);
  F.forEach(f => { assert.ok(f.hi && f.en); assert.ok(!/NaN|undefined/.test(f.en + f.hi), f.id); });
});
