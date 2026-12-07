// The presentation skill: which sentences it takes, the plan it builds, and that it stays out of the way of the dashboard commands.
const test = require('node:test');
const assert = require('node:assert/strict');
const { sandbox } = require('./load');
const fs = require('fs'), vm = require('vm'), path = require('path');

function load() {
  const ctx = sandbox([]);
  vm.runInContext('var STL = { chat: { api: {} }, ui: { T: function (a) { return a; }, esc: function (s) { return String(s); } }, agent: {} };', ctx);
  ['web/js/tasks/57-skills.js', 'web/js/tasks/58-skill-clean.js', 'web/js/tasks/65-skill-analytics.js', 'web/js/tasks/66-skill-deck.js'].forEach(f => vm.runInContext(fs.readFileSync(path.join(__dirname, '..', '..', f), 'utf8'), ctx, { filename: f }));
  return ctx.STL;
}
const STL = load(), DK = STL.deck, S = STL.skills, plain = x => JSON.parse(JSON.stringify(x));

test('English: audience, charts, title and PDF are read from the sentence', () => {
  let r = plain(DK.parse('make a presentation for the SP about level-wise strength, women\'s share and basic pay ranges'));
  assert.equal(r.kind, 'new'); assert.equal(r.who, 'SP'); assert.equal(r.pdf, false);
  assert.deepEqual(r.steps, ['make a dashboard with level-wise strength, women\'s share and basic pay ranges', 'call the dashboard Presentation for SP', 'explain the dashboard', 'download the dashboard as PowerPoint']);
  r = plain(DK.parse('prepare slides for the district magistrate: total sales by region, average sales by product, and a PDF too'));
  assert.equal(r.who, 'district magistrate'); assert.equal(r.pdf, true);
  assert.equal(r.steps[0], 'make a dashboard with total sales by region, average sales by product');
  assert.equal(r.steps[r.steps.length - 1], 'download the dashboard as PDF'); assert.equal(r.steps[r.steps.length - 2], 'download the dashboard as PowerPoint');
  r = plain(DK.parse('make a PowerPoint'));
  assert.deepEqual(r.steps, ['make a dashboard', 'explain the dashboard', 'download the dashboard as PowerPoint']);
  r = plain(DK.parse('create a presentation titled "Q3 Review" for the DIG'));
  assert.equal(r.title, 'Q3 Review'); assert.equal(r.who, 'DIG'); assert.ok(r.steps.includes('call the dashboard Q3 Review'));
  r = plain(DK.parse('make a presentation for tips'));
  assert.equal(r.who, ''); assert.equal(r.tail, 'tips'); assert.equal(r.steps[0], 'make a dashboard with tips');
  r = plain(DK.parse('I want a slide deck on pending cases by district and PDF'));
  assert.equal(r.pdf, true); assert.equal(r.steps[0], 'make a dashboard with pending cases by district');
  r = plain(DK.parse('make a presentation for this data')); assert.equal(r.tail, ''); assert.equal(r.who, ''); assert.equal(r.steps[0], 'make a dashboard');
});

test('Hinglish and Hindi', () => {
  let r = plain(DK.parse('SP sahab ke liye presentation banao'));
  assert.equal(r.kind, 'new'); assert.equal(r.who, 'SP sahab'); assert.equal(r.steps[0], 'make a dashboard');
  r = plain(DK.parse('powerpoint banao'));
  assert.deepEqual(r.steps, ['make a dashboard', 'explain the dashboard', 'download the dashboard as PowerPoint']);
  r = plain(DK.parse('एसपी के लिए प्रेजेंटेशन बनाओ: जिले के अनुसार कुल राशि'));
  assert.equal(r.who, 'एसपी'); assert.equal(r.steps[0], 'डैशबोर्ड बनाओ: जिले के अनुसार कुल राशि');
  r = plain(DK.parse('स्लाइड बनाओ')); assert.equal(r.steps[0], 'make a dashboard');
});

test('from the dashboard that is already there: no new charts', () => {
  const r = plain(DK.parse('make a presentation from this dashboard'));
  assert.equal(r.kind, 'board'); assert.deepEqual(r.steps, ['explain the dashboard', 'download the dashboard as PowerPoint']);
  assert.deepEqual(plain(DK.parse('make slides from the dashboard and a PDF too')).steps, ['explain the dashboard', 'download the dashboard as PowerPoint', 'download the dashboard as PDF']);
});

test('sentences that are not a request for a presentation are left alone', () => {
  ['download the dashboard as PowerPoint', 'download the dashboard as PDF', 'export slides', 'make a dashboard with total sales by region', 'make a dashboard with sales by region and download as powerpoint',
    'how many slides are there', 'total sales by region', 'open the presentation', 'what is a presentation', 'add this to the dashboard', 'explain the dashboard'].forEach(q => assert.equal(DK.parse(q), null, q));
});

test('the deck skill is asked first: neither the "then" plan nor another skill takes the sentence', () => {
  const ctx = { R: [['x']], H: ['a'], cat: [] }, first = q => { const h = S.read(q, ctx); return h && h.sk.name; };
  assert.equal(S.list[0].name, 'deck');
  assert.equal(first('make a presentation about sales, then add a pie chart and download it'), 'deck');
  assert.equal(first('make a presentation about merge and clean up of codes'), 'deck');
  assert.notEqual(first('download the dashboard as PDF'), 'deck');
  assert.equal(S.read('make a presentation for the SP', { R: [], H: [], cat: [] }), null);       // no table open: nothing to build from
});

test('outline: names the slides the export really makes', () => {
  const r = DK.parse('make a presentation for the SP about total sales by region, average sales by product'), html = DK.outline(r, {});
  assert.match(html, /Slide 1 · Title/); assert.match(html, /Presentation for SP/); assert.match(html, /Slide 2 · What the data says/);
  assert.match(html, /“total sales by region”, “average sales by product”/);
  assert.match(DK.outline(DK.parse('make a presentation'), {}), /about 4 to 8/);
});
