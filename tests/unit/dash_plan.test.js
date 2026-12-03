// The dashboard planner ("make a dashboard"): picks the money column as the main number (not a small surcharge),
// a time trend plus hour/weekday charts for date-times, a share chart, and never plans a chart it cannot draw.
const test = require('node:test');
const assert = require('node:assert/strict');
const { sandbox } = require('./load');
const ctx = sandbox(['web/js/tasks/28-lexicon.js', 'web/js/tasks/29-csv-parse.js', 'web/js/tasks/30-messy-file-fixer.js', 'web/js/tasks/31-merge-anything.js', 'web/js/reports/41-pendency-radar.js', 'web/js/charts/60-chart-engine.js', 'web/js/charts/65-fair-compare.js', 'web/js/charts/66-drivers.js', 'web/js/tasks/37-derive.js', 'web/js/tasks/44-hindi-typing.js', 'web/js/tasks/38-ask.js']);
ctx.STL.ui = ctx.STL.ui || {}; ctx.STL.ui.T = ctx.STL.ui.T || ((en) => en);
const fs = require('fs'), vm = require('vm'), path = require('path');
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', '..', 'web/js/tasks/50-dash-planner.js'), 'utf8'), ctx);
const P = ctx.STL.dashPlan, A = ctx.STL.ask;
const HD = ['pickup_time', 'payment_type', 'congestion_fee', 'fare_amount', 'tip_amount'];
const PAY = ['Card', 'Cash', 'Card', 'Card'];
const R = Array.from({ length: 900 }, (_, i) => ['2025-01-' + String(1 + (i % 28)).padStart(2, '0') + ' ' + String((i * 5) % 24).padStart(2, '0') + ':10:00', PAY[i % 4], i % 50 === 0 ? '2.5' : '0', String(8 + (i % 37)), String((i % 7) * 0.8)]);
const cat = A.catalog(HD, R), c = { H: HD, R, cat, big: false };
const plain = x => JSON.parse(JSON.stringify(x));

test('the main number is the fare, not the almost-empty congestion fee', () => {
  const pl = P.plan(c, ''); assert.equal(pl.main.name, 'fare_amount');
});
test('date-times give a trend, hour and weekday charts; text groups give a share chart', () => {
  const pl = plain(P.plan(c, '')), keys = pl.pins.map(p => p.key);
  ['trend', 'hour', 'cat1', 'share1'].forEach(k => assert.ok(keys.includes(k), k + ' in ' + keys));
  assert.equal(pl.pins.find(p => p.key === 'hour').spec.time, 'hour');
  assert.ok(pl.pins.length <= 8); assert.ok(pl.tiles.length >= 2 && pl.tiles.length <= 4);
});
test('“for tips” makes tip_amount the main number', () => {
  const pl = P.plan(c, 'tips'); assert.equal(pl.main.name, 'tip_amount');
});
test('a value named in the focus becomes a filter', () => {
  const pl = plain(P.plan(c, 'cash trips')); assert.ok(pl.filters.some(f => f.value === 'Cash'), JSON.stringify(pl.filters));
});
