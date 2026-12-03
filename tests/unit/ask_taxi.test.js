// A trip-records table (VendorID, pickup time, trip_distance, fare_amount, tip_amount, total_amount, payment_type):
// "fare amount" is the fare column and not total_amount, "vendor" finds VendorID, "per day / by hour / by weekday"
// are time trends, and "trips" counts rows instead of picking trip_distance.
const test = require('node:test');
const assert = require('node:assert/strict');
const { sandbox } = require('./load');
const ctx = sandbox(['web/js/tasks/28-lexicon.js', 'web/js/tasks/29-csv-parse.js', 'web/js/tasks/30-messy-file-fixer.js', 'web/js/tasks/31-merge-anything.js', 'web/js/reports/41-pendency-radar.js', 'web/js/charts/60-chart-engine.js', 'web/js/charts/65-fair-compare.js', 'web/js/charts/66-drivers.js', 'web/js/tasks/37-derive.js', 'web/js/tasks/44-hindi-typing.js', 'web/js/tasks/38-ask.js']);
const A = ctx.STL.ask;
const HD = ['VendorID', 'tpep_pickup_datetime', 'trip_distance', 'fare_amount', 'tip_amount', 'total_amount', 'payment_type'];
const PAY = ['Credit card', 'Cash', 'No charge'];
const rows = Array.from({ length: 1500 }, (_, i) => [String(1 + (i % 2)), '2025-01-' + String(1 + (i % 28)).padStart(2, '0') + ' ' + String(i % 24).padStart(2, '0') + ':' + String((i * 7) % 60).padStart(2, '0') + ':00', (1 + (i % 9) * 0.7).toFixed(2), (5 + (i % 40)).toFixed(2), ((i % 6) * 0.9).toFixed(2), (8 + (i % 55)).toFixed(2), PAY[i % 3]]);
const cat = A.catalog(HD, rows), ask = q => A.parse(q, HD, rows, cat);

test('“total fare amount by payment type” uses fare_amount, not total_amount', () => {
  const r = ask('total fare amount by payment type'); assert.equal(HD[r.y], 'fare_amount'); assert.equal(HD[r.x], 'payment_type');
});
test('“average tip amount by vendor” groups by VendorID', () => {
  const r = ask('average tip amount by vendor'); assert.equal(HD[r.y], 'tip_amount'); assert.equal(HD[r.x], 'VendorID');
});
test('“how many trips per day” is a daily count trend', () => {
  const r = ask('how many trips per day'); assert.equal(r.intent, 'trend'); assert.equal(HD[r.x], 'tpep_pickup_datetime'); assert.equal(r.fn, 'count'); assert.match(r.time || r.mode || r.grain || JSON.stringify(r), /day/);
});
test('“trips by hour” and “by weekday” are time-of-day / weekday trends', () => {
  const h = ask('how many trips by hour'); assert.equal(h.intent, 'trend'); assert.match(JSON.stringify(h), /hour/);
  const w = ask('average fare amount by weekday'); assert.equal(w.intent, 'trend'); assert.match(JSON.stringify(w), /weekday/);
});
test('“total fare by payment type”: total is the sum, the number is fare_amount, not total_amount', () => {
  const r = ask('total fare by payment type'); assert.equal(HD[r.y], 'fare_amount'); assert.equal(HD[r.x], 'payment_type');
  const r2 = ask('total amount by payment type'); assert.equal(HD[r2.y], 'total_amount');
});
