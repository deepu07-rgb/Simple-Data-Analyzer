// A long real-style table (State, District, Crop_Year, Season, Crop, Area, Production): a YEAR column is not an amount,
// "in 2010" filters, a year range is refused with guidance, and Hinglish crop names (gehu) find the Hindi value.
const test = require('node:test');
const assert = require('node:assert/strict');
const { sandbox } = require('./load');
const ctx = sandbox(['web/js/tasks/28-lexicon.js', 'web/js/tasks/29-csv-parse.js', 'web/js/tasks/30-messy-file-fixer.js', 'web/js/tasks/31-merge-anything.js', 'web/js/reports/41-pendency-radar.js', 'web/js/charts/60-chart-engine.js', 'web/js/charts/65-fair-compare.js', 'web/js/charts/66-drivers.js', 'web/js/tasks/37-derive.js', 'web/js/tasks/44-hindi-typing.js', 'web/js/tasks/38-ask.js']);
const A = ctx.STL.ask, CH = ctx.STL.charts, H = ctx.STL.hindi;
const plain = x => JSON.parse(JSON.stringify(x));
const HD = ['State_Name', 'District_Name', 'Crop_Year', 'Season', 'Crop', 'Area', 'Production'];
const STATES = ['Rajasthan', 'Punjab', 'Bihar', 'Gujarat'], SEAS = ['Kharif', 'Rabi', 'Whole Year'], CROPS = ['Wheat', 'Rice', 'Maize', 'Bajra', 'Cotton(lint)', 'Sugarcane'];
const rows = []; for (let i = 0; i < 1800; i++) rows.push([STATES[i % 4], 'D' + (i % 17), String(1997 + (i % 19)), SEAS[i % 3], CROPS[(i * 7) % 6], String(100 + ((i * 37) % 900)), String(50 + ((i * 53) % 1500))]);
const cat = A.catalog(HD, rows), ask = q => A.parse(q, HD, rows, cat);

test('a year column is a year, not an amount to add up', () => {
  const p = CH.profile(HD, rows, rows.map((_, i) => i));
  assert.equal(p[2].year, true); assert.equal(!!p[5].year, false); assert.equal(CH.isMeasure(p[2]), false); assert.equal(CH.isMeasure(p[5]), true);
});
test('“highest total area” picks Area, never the Crop_Year column', () => {
  const r = ask('which crop has the highest total area'); assert.equal(HD[r.y], 'Area'); assert.equal(HD[r.x], 'Crop');
});
test('“in 2010” filters the year', () => {
  const r = ask('total production of rice in 2010'); assert.equal(HD[r.y], 'Production');
  const c = plain(r.conds || []); assert.ok(c.some(x => HD[x.col] === 'Crop_Year' && String(x.value) === '2010'), JSON.stringify(c)); assert.ok(c.some(x => HD[x.col] === 'Crop' && x.value === 'Rice'), JSON.stringify(c));
});
test('a range of years is not answered with a wrong number', () => {
  const r = ask('total production between 2005 and 2008'); assert.equal(r.intent, 'none'); assert.ok(r.final); assert.ok(r.say);
});
test('Hinglish words the file does not have are listed, not silently dropped', () => {
  const H2 = ['राज्य', 'फसल', 'क्षेत्रफल'], R2 = Array.from({ length: 60 }, (_, i) => [['राजस्थान', 'पंजाब'][i % 2], ['गेहूँ', 'चावल', 'मक्का'][i % 3], String(100 + i)]), c2 = A.catalog(H2, R2);
  const r = H.hinglish('rajasthan me xyzzy ka kul kshetrafal', H2, c2);
  assert.ok(r.left.indexOf('xyzzy') >= 0, JSON.stringify(plain(r.left))); assert.ok(r.q.indexOf('राजस्थान') >= 0, r.q);
});
test('Hinglish “gehu” has the same key as गेहूँ, “chaval” as चावल', () => {
  assert.equal(H.key('gehu'), H.key('गेहूँ')); assert.equal(H.key('rajasthan'), H.key('राजस्थान'));
});
