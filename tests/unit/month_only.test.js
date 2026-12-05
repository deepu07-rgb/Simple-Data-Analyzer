// A month on its own ("2025/01", "Jan 2025", "जनवरी 2025") is the first day of that month, so month-wise files get a real trend.
const test = require('node:test');
const assert = require('node:assert/strict');
const { sandbox } = require('./load');

const ctx = sandbox(['web/js/tasks/30-messy-file-fixer.js', 'web/js/tasks/31-merge-anything.js', 'web/js/reports/41-pendency-radar.js', 'web/js/charts/60-chart-engine.js']);
const CH = ctx.STL.charts;
const ms = (y, m) => Date.UTC(y, m - 1, 1);

test('year/month in every common spelling is the first of that month', () => {
  for (const v of ['2025/01', '2025-01', '2025.01', '01/2025', '1-2025', 'Jan 2025', 'January 2025', 'jan-25', "Jan'25", '2025 Jan', 'जनवरी 2025', '२०२५/०१']) assert.equal(CH.dateMs(v), ms(2025, 1), v);
  assert.equal(CH.dateMs('2025/12'), ms(2025, 12));
  assert.equal(CH.dateMs('Sept 2024'), ms(2024, 9));
  assert.equal(CH.dateMs('दिसंबर 2023'), ms(2023, 12));
});

test('full dates still win, and things that are not months stay text', () => {
  assert.equal(CH.dateMs('2025/01/15'), Date.UTC(2025, 0, 15));
  for (const v of ['2025/13', '2025/00', '13/2025', 'Foo 2025', 'अजमेर', '12.5', '2025', '', null, 'Jan 1850', 'march madness 2025 results']) assert.equal(CH.dateMs(v), null, String(v));
});

test('a month-by-month column is recognised as a date column', () => {
  const H = ['माह', 'बिक्री'], R = [];
  for (let m = 1; m <= 12; m++) for (let k = 0; k < 5; k++) R.push(['2025/' + String(m).padStart(2, '0'), 100 + m + k]);
  const p = CH.profile(H, R, R.map((_, i) => i));
  assert.equal(p[0].date, true);
  assert.equal(!!p[1].date, false);
});
