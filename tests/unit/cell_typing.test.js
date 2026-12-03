// Hindi in the grid (48-cell-typing.js): which columns are old-font, how they are shown, searched, sorted, pasted and replaced
const test = require('node:test'), assert = require('node:assert');
const vm = require('vm'), { sandbox } = require('./load');
const ctx = sandbox(['web/js/tasks/48-cell-typing.js']), L = ctx.STL.legacy, CT = ctx.STL.cellType;
const k = s => L.fromUnicode(s);
const H = ['राज्य', 'जिला', 'वर्ष', 'फसल'].map(k), ST = ['राजस्थान', 'पंजाब', 'बिहार'], DI = ['जयपुर', 'लुधियाना', 'पटना'], CR = ['गेहूँ', 'चावल', 'बाजरा'];
const R = []; for (let i = 0; i < 40; i++) R.push([k(ST[i % 3]), k(DI[i % 3]), String(2000 + i % 9), k(CR[i % 3])]);
vm.runInContext('var headers, rawData;', ctx); ctx.headers = H; ctx.rawData = R;

test('old-font columns are found, numbers are left alone', () => {
  assert.deepStrictEqual(Array.from(CT.cols()), [0, 1, 3]);
  assert.ok(CT.isLegacy(0) && !CT.isLegacy(2));
});
test('a column of single names that reads like English is found in a mostly old-font file', () => {
  assert.ok(CT.isLegacy(1), k('जयपुर') + ' ' + k('लुधियाना'));
});
test('display: readable Hindi for old-font cells, numbers and plain columns unchanged', () => {
  ctx.localStorage = { getItem: () => 'unicode', setItem() {} };
  assert.strictEqual(CT.show(0, R[0][0]), 'राजस्थान');
  assert.strictEqual(CT.show(2, '2004'), '2004');
  assert.strictEqual(CT.show(0, '1254.50'), '1254.50');            // "." is a Kruti letter: numbers must never be read as text
  assert.strictEqual(CT.head(3, H[3]), 'फसल');
});
test('search finds old-font cells by a Unicode word, and a Unicode word by its Kruti spelling', () => {
  assert.ok(CT.has(R[0][0], 0, 'राजस्थान'));
  assert.ok(CT.has(R[0][0], 0, R[0][0].toLowerCase()));
  assert.ok(!CT.has(R[1][0], 0, 'राजस्थान'));
});
test('sort key puts old-font words in Hindi order', () => {
  const words = ['बिहार', 'अलवर', 'पंजाब', 'कोटा'].map(k).sort((a, b) => (CT.sortKey(0, a) < CT.sortKey(0, b) ? -1 : 1));
  assert.deepStrictEqual(words.map(CT.toUnicode), ['अलवर', 'कोटा', 'पंजाब', 'बिहार']);
});
test('paste lands in the column\'s own writing', () => {
  assert.strictEqual(CT.fit(0, 'कपास (रुई)'), k('कपास (रुई)'));
  assert.strictEqual(CT.fit(0, 'plain'), 'plain');
  assert.strictEqual(CT.fit(2, '2010'), '2010');
});
test('replace works on old-font cells with Hindi words', () => {
  assert.strictEqual(CT.replaceCell(3, k('गेहूँ'), 'गेहूँ', 'गेहूं (मोटा)', false), k('गेहूं (मोटा)'));
  assert.strictEqual(CT.replaceCell(3, k('चावल'), 'गेहूँ', 'x', false), null);
  assert.strictEqual(CT.replaceCell(2, '2004', '2004', 'x', false), undefined);   // an ordinary column: the normal replace runs
});
