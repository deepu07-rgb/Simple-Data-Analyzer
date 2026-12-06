// "One header row, one row per record": a staff list whose column names are written over several rows (with a row of column numbers under them)
// and whose every employee takes TWO rows (the second holds only the NICU ID in brackets). Also: "Yes/No" is English, not an old Hindi font.
const test = require('node:test');
const assert = require('node:assert/strict');
const { sandbox } = require('./load');

const ctx = sandbox(['web/js/tasks/30-messy-file-fixer.js']);
const F = ctx.STL.fix, L = ctx.STL.legacy;
const plain = x => JSON.parse(JSON.stringify(x));
const ids = r => plain(r.steps.map(s => s.id));

// the shape of a department staff list: 4 title rows, 3 header rows, the numbering row, then two rows per employee
function staffList(n) {
  const W = 9, blank = () => Array(W).fill('');
  const titles = [['राजस्थान सरकार — कर्मचारी विवरण'], ['DDO: Test Office, Jodhpur'], [''], ['']].map(r => r.concat(Array(W - 1).fill('')));
  const h1 = ['क्र.सं.', 'कार्मिक का कोड', 'कार्मिक का नाम', 'पे मेट्रिक्स', 'ग्रेड-पे/', 'वर्तमान', 'लिंग', 'BLO', 'होमगार्ड'];
  const h2 = ['', '(EMP.CODE)', '(IN ENGLISH)', '', 'पे लेवल', 'मूल वेतन', '', 'Yes/No', 'Yes/No'];
  const h3 = ['', 'NICU ID', '', '', '', '', '', '', ''];
  const numbering = ['1', '2', '2(a)', '3', '4', '5', '6', '7', '8'];
  const rows = [], levels = ['L10', 'L14', 'L6', 'L10', 'L8'], basic = [36900, 90000, 25500, 45300, 56100];
  for (let i = 0; i < n; i++) {
    rows.push([String(i + 1), 'RJJO20' + String(1000 + i).padStart(8, '0'), 'EMP ' + (i + 1), levels[i % 5], String(3600 + (i % 5) * 600), String(basic[i % 5]), i % 2 ? 'Female' : 'Male', i % 7 ? 'No' : 'Yes', 'No']);
    const b = blank(); b[1] = '(' + (1226000 + i) + ')'; rows.push(b);
  }
  return [].concat(titles, [h1, h2, h3, numbering], rows);
}
const run = (g, id) => plain(F.apply(F.prepare(g[0], g.slice(1)), id ? [id] : ['sectionTitles', 'headerRow', 'stackedRecords']).grid);

test('the header written over several rows becomes one header, and each employee becomes one row', () => {
  const g = staffList(40), out = run(g);
  assert.equal(out.length, 41, 'one header + 40 employees (not 80 rows)');
  assert.deepEqual(out[0].slice(0, 9), ['क्र.सं.', 'कार्मिक का कोड (EMP.CODE)', 'कार्मिक का नाम (IN ENGLISH)', 'पे मेट्रिक्स', 'ग्रेड-पे/पे लेवल', 'वर्तमान मूल वेतन', 'लिंग', 'BLO Yes/No', 'होमगार्ड Yes/No']);
  assert.equal(out[0][9], 'NICU ID', 'the second line of each record is a column of its own');
  assert.equal(out[1][9], '1226000', 'the brackets around the NICU ID are dropped');
  assert.equal(out[40][9], String(1226000 + 39));
  assert.ok(out.every(r => r.length === 10), 'every row has the same number of columns');
});

test('a step finds it, counts the records it joined and is applied without being asked twice', () => {
  const r = F.analyze(F.prepare(staffList(40)[0], staffList(40).slice(1)));
  const st = r.steps.filter(s => s.id === 'stackedRecords')[0];
  assert.ok(st, 'found: ' + JSON.stringify(ids(r)));
  assert.equal(st.count, 40, 'the number of records joined, not the number of rows looked at');
  assert.equal(st.auto, true);
  assert.equal(r.rows, 40);
  assert.ok(st.examples.length >= 2 && st.examples.some(e => /▸/.test(e.before)), 'it shows how a header was joined');
});

test('more than the 400 rows the step looks at to decide: every employee is still joined', () => {
  const g = staffList(900), out = run(g);
  assert.equal(out.length, 901);
  assert.equal(out[900][9], String(1226000 + 899));
});

test('a table that is already one row per record is left alone', () => {
  const g = [['क्र.सं.', 'नाम', 'वेतन', 'लिंग', 'जिला']]; for (let i = 0; i < 20; i++) g.push([String(i + 1), 'नाम ' + i, String(30000 + i), 'M', 'जोधपुर']);
  assert.ok(!ids(F.analyze(g)).includes('stackedRecords'));
});

test('two-row records without a numbering row are not guessed at (a plain list with blank spacer rows stays as it is)', () => {
  const g = [['नाम', 'वेतन', 'जिला', 'लिंग', 'पद']]; for (let i = 0; i < 12; i++) { g.push(['N' + i, '1000', 'जोधपुर', 'M', 'क्लर्क']); g.push(['', '', '', '', '']); }
  assert.ok(!ids(F.analyze(g)).includes('stackedRecords'));
});

test('“Yes/No”, “Male/Female” columns are English, not an old Hindi font', () => {
  assert.equal(L.textLooks(['BLO', 'Yes/No']), false);
  assert.equal(L.textLooks(['Male/Female', 'Urban/Rural']), false);
  assert.equal(L.looks('Yes/No'), false);
  const H = ['a', 'b'], R = [['BLO', 'x'], ['Yes/No', 'y']]; assert.deepEqual(plain(L.columns(H, R)), []);
});

test('real old-font text with a slash in it is still found', () => {
  assert.equal(L.looks('ukSdjh/kkjd'), true);
  assert.equal(L.textLooks(['t;iqj', 'vtesj', 'ftyk']), true);
});
