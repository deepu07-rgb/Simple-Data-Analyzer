// Ready formulas (47-formulas.js): the safe formula reader, office templates, column matching, chat reading
const test = require('node:test'), assert = require('node:assert');
const { sandbox } = require('./load');
const ctx = sandbox(['web/js/charts/60-chart-engine.js', 'web/js/reports/41-pendency-radar.js', 'web/js/tasks/47-formulas.js']);
const FX = ctx.STL.fx;
const run = (expr, H, R) => { const f = FX.compile(expr, H, R); return R.map((r, i) => f.run(r, i)); };

test('arithmetic, precedence, percent, Indian digits and rupee text', () => {
  const H = ['Basic', 'DA'], R = [['56,100', '₹30,855'], ['४४९००', '']];
  assert.deepStrictEqual(run('[Basic] + [DA]', H, R), [86955, '']);           // a missing number gives an empty cell, not a wrong total
  assert.deepStrictEqual(run('ROUND([Basic] * 55 / 100)', H, R), [30855, 24695]);
  assert.deepStrictEqual(run('2 + 3 * 4 ^ 2', H, R), [50, 50]);
  assert.deepStrictEqual(run('[Basic] * 10%', H, R), [5610, 4490]);
  assert.deepStrictEqual(run('[basic] × 2 − 100', H, R), [112100, 89700]);    // names are not case-sensitive; × − work
  assert.deepStrictEqual(run('= [Basic] / 0', H, R), ['', '']);
});
test('IF, IFS, AND, comparisons on text and numbers, text joining', () => {
  const H = ['Marks', 'Name'], R = [[72, 'asha'], [40, 'ravi'], [20, '']];
  assert.deepStrictEqual(run('IF([Marks] >= 33, "Pass", "Fail")', H, R), ['Pass', 'Pass', 'Fail']);
  assert.deepStrictEqual(run('IFS([Marks] >= 60, "First", [Marks] >= 33, "Third", TRUE, "Fail")', H, R), ['First', 'Third', 'Fail']);
  assert.deepStrictEqual(run('PROPER([Name]) & " (" & [Marks] & ")"', H, R), ['Asha (72)', 'Ravi (40)', ' (20)']);
  assert.deepStrictEqual(run('IF(AND([Marks] > 30, NOT(ISBLANK([Name]))), 1, 0)', H, R), [1, 1, 0]);
  assert.deepStrictEqual(run('IF([Name] = "ASHA", "yes", "no")', H, R), ['yes', 'no', 'no']);
});
test('dates: days, years, EDATE, EOMONTH, FY, retirement rule; output keeps the file date style', () => {
  const H = ['DOB', 'From', 'To'], R = [['15/08/1966', '01/04/2025', '15/05/2025'], ['01/07/1970', '10/03/2025', '']];
  assert.deepStrictEqual(run('DAYS([To], [From])', H, R), [44, '']);
  assert.deepStrictEqual(run('[To] - [From]', H, R), [44, '']);
  assert.deepStrictEqual(run('FY([From])', H, R), ['2025-26', '2024-25']);
  assert.deepStrictEqual(run('YEARS([From], [DOB])', H, R), [58, 54]);
  const tp = FX.tpl('retire'), fit = FX.fit(tp, H, R), b = FX.build(tp, fit.cols, {}, H);
  assert.strictEqual(fit.cols.dob, 0);
  const pv = FX.preview(b.expr, H, R, 5);
  assert.deepStrictEqual(pv.rows.map(r => r.out), ['31/08/2026', '30/06/2030']);  // born on the 1st: the month before
  assert.deepStrictEqual(run('EDATE([From], 1)', H, R)[0] !== '', true);
});
test('whole-column functions: TOTAL, share of total, RANK with ties, running total', () => {
  const H = ['Amt'], R = [[50], [30], [20], [50]];
  assert.deepStrictEqual(run('PCTOFTOTAL([Amt])', H, R), [33.333333333, 20, 13.333333333, 33.333333333]);
  assert.deepStrictEqual(run('RANK([Amt])', H, R), [1, 3, 4, 1]);
  assert.deepStrictEqual(run('RUNNINGTOTAL([Amt])', H, R), [50, 80, 100, 150]);
  assert.deepStrictEqual(run('[Amt] / TOTAL([Amt]) * 100', H, R)[2], 13.333333333);
});
test('plain-language mistakes', () => {
  const H = ['Basic Pay', 'DA'];
  assert.throws(() => FX.compile('[Basic] * 2', H, []), /no column called “Basic”.*Basic Pay/);
  assert.throws(() => FX.compile('ROUND([DA] * 2', H, []), /Expected “\)”/);
  assert.throws(() => FX.compile('FOO([DA])', H, []), /do not know the function FOO/);
  assert.throws(() => FX.compile('IF([DA])', H, []), /IF needs a test/);
  assert.throws(() => FX.compile('[DA] $ 2', H, []), /cannot read/);
  assert.deepStrictEqual(Array.from(FX.compile('[D] + 1', ['a', 'b', 'c', 'x'], []).cols), [3]);   // [D] = column D
});
test('templates find the columns of a pay sheet, in English and Hindi', () => {
  const R = [[1, 'A', 56100, 30855, 5610, 3000, 2000], [2, 'B', 44900, 24695, 4490, 2500, 1500], [3, 'C', 67700, 37235, 6770, 4000, 2200]];
  const H = ['S.No', 'Name', 'Basic_Pay', 'DA', 'HRA', 'GPF', 'Income_Tax'];
  const da = FX.fit(FX.tpl('da'), H, R); assert.strictEqual(da.cols.basic, 2);
  assert.strictEqual(FX.build(FX.tpl('da'), da.cols, { rate: 58 }, H).expr, 'ROUND([Basic_Pay] * 58 / 100)');
  const g = FX.fit(FX.tpl('gross'), H, R); assert.deepStrictEqual(Array.from(g.cols.allow), [3, 4]);
  assert.strictEqual(FX.build(FX.tpl('gross'), g.cols, {}, H).expr, '[Basic_Pay] + [DA] + [HRA]');
  const Hh = ['क्रमांक', 'नाम', 'मूल_वेतन', 'महंगाई_भत्ता', 'मकान_किराया_भत्ता', 'सकल_वेतन', 'आयकर'];
  const Rh = R.map(r => [r[0], r[1], r[2], r[3], r[4], r[2] + r[3] + r[4], r[6]]);
  const n = FX.fit(FX.tpl('net'), Hh, Rh); assert.strictEqual(n.cols.gross, 5); assert.deepStrictEqual(Array.from(n.cols.ded), [6]);
  const b = FX.build(FX.tpl('da'), FX.fit(FX.tpl('da'), Hh, Rh).cols, {}, Hh);
  assert.strictEqual(b.expr, 'ROUND([मूल_वेतन] * 55 / 100)'); assert.strictEqual(b.name, 'महंगाई_भत्ता');
  assert.ok(FX.fit(FX.tpl('age'), H, R).missing.length === 1);                        // no date of birth: says what it needs
});
test('the chat reads formula requests in English, Hindi and Hinglish', () => {
  const H = ['Name', 'Basic_Pay', 'DOB'], R = [['a', 56100, '1966-08-15'], ['b', 44900, '1970-07-01'], ['c', 61000, '1980-01-20']];
  let f = FX.fromText('DA 58% jodo', H, R); assert.strictEqual(f.tpl.id, 'da'); assert.strictEqual(f.params.rate, 58);
  f = FX.fromText('add HRA 20% of basic pay', H, R); assert.strictEqual(f.tpl.id, 'hra'); assert.strictEqual(f.params.rate, 20);
  f = FX.fromText('सेवानिवृत्ति तिथि निकालो', H, R); assert.strictEqual(f.tpl.id, 'retire');
  f = FX.fromText('umar nikalo', H, R); assert.strictEqual(f.tpl.id, 'age');
  f = FX.fromText('= ROUND([Basic_Pay] * 0.1) as Bonus', H, R); assert.strictEqual(f.expr, 'ROUND([Basic_Pay] * 0.1)'); assert.strictEqual(f.name, 'Bonus');
  f = FX.fromText('Bonus = [Basic_Pay] * 0.1', H, R); assert.strictEqual(f.name, 'Bonus');
  assert.strictEqual(FX.fromText('average DA by name', H, R), null);
  assert.strictEqual(FX.fromText('how many rows have basic above 50000', H, R), null);
});
test('Kruti Dev column names can be written in Unicode', () => {
  const L = ctx.STL.legacy, H = [L.fromUnicode('मूल_वेतन'.split('_')[0]) + '_' + L.fromUnicode('वेतन'), L.fromUnicode('नाम'), L.fromUnicode('जिला')];
  const v = FX.view(H);
  assert.strictEqual(v[0], 'मूल_वेतन');
  assert.deepStrictEqual(FX.compile('[मूल_वेतन] * 2', H, [[10, 'x', 'y']]).run([10, 'x', 'y'], 0), 20);
});
test('live columns are worked out again, in any order, when a number changes', () => {
  ctx.headers = ['Basic', 'DA', 'Gross']; ctx.rawData = [['100', '', ''], ['200', '', '']];
  ctx.FX_ok = true;
  FX.live = [{ name: 'Gross', expr: '[Basic] + [DA]' }, { name: 'DA', expr: 'ROUND([Basic] * 55 / 100)' }];   // Gross first: needs a second pass
  vmRun('var headers = globalThis.headers, rawData = globalThis.rawData;');
  FX.recalc();
  assert.deepStrictEqual(ctx.rawData.map(r => [r[1], r[2]]), [[55, 155], [110, 310]]);
  ctx.rawData[0][0] = '1000'; FX.recalc();
  assert.deepStrictEqual([ctx.rawData[0][1], ctx.rawData[0][2]], [550, 1550]);
  FX.live = [];
});
function vmRun(src) { require('vm').runInContext(src, ctx); }
