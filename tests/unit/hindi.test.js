// Hindi typing by sound, matching words across the two scripts, and Hinglish questions read by the question parser.
const test = require('node:test');
const assert = require('node:assert/strict');
const { sandbox } = require('./load');
const ctx = sandbox(['web/js/tasks/28-lexicon.js', 'web/js/tasks/29-csv-parse.js', 'web/js/tasks/30-messy-file-fixer.js', 'web/js/tasks/31-merge-anything.js', 'web/js/reports/41-pendency-radar.js', 'web/js/charts/60-chart-engine.js', 'web/js/charts/65-fair-compare.js', 'web/js/charts/66-drivers.js', 'web/js/tasks/37-derive.js', 'web/js/tasks/38-ask.js', 'web/js/tasks/44-hindi-typing.js']);
const H = ctx.STL.hindi, A = ctx.STL.ask;

test('typing by sound gives the usual spelling', () => {
  const want = { kitne: 'कितने', bikri: 'बिक्री', hindi: 'हिंदी', sabse: 'सबसे', zyada: 'ज़्यादा', ajmer: 'अजमेर', kul: 'कुल', ausat: 'औसत', dikhao: 'दिखाओ', kya: 'क्या', pustak: 'पुस्तक', kisne: 'किसने', patta: 'पत्ता', accha: 'अच्छा', sankhya: 'संख्या', bharat: 'भारत' };
  for (const [r, d] of Object.entries(want)) assert.equal(H.toDeva(r), d, r);
  assert.equal(H.toDeva('rashi', true), 'रशि');                                    // the short-i spelling is offered too
  assert.equal(H.toDevaText('ajmer mein kul'), 'अजमेर में कुल');
  assert.equal(H.toDeva('अजमेर'), 'अजमेर'); assert.equal(H.toDeva('123'), '123');
});
test('one key for a word in either script', () => {
  [['jaipur', 'जयपुर'], ['ajmer', 'अजमेर'], ['zila', 'ज़िला'], ['jila', 'जिला'], ['chini', 'चीनी'], ['rashi', 'राशि'], ['matra', 'मात्रा'], ['nagaur', 'नागौर'], ['arhar', 'अरहर'], ['saman', 'सामान']]
    .forEach(([r, d]) => assert.equal(H.key(r), H.key(d), r + ' / ' + d));
  assert.notEqual(H.key('pali'), H.key('जयपुर'));
});
test('the file’s own words are offered first, and still-typing words are completed', () => {
  const d = H.dict(['जिला', 'अजमेर', 'जयपुर', 'पाली', 'चीनी', 'अरहर दाल', 'मसाले', 'राशि']);
  assert.equal(H.candidates('jaipur', d)[0], 'जयपुर');
  assert.equal(H.candidates('dal', d)[0], 'दाल');
  assert.equal(H.candidates('rashi', d)[0], 'राशि');
  assert.ok(H.candidates('jaip', d).indexOf('जयपुर') > 0, 'completion offered after the spelling by sound');
  assert.equal(H.candidates('अजमेर', d).length, 0);
});

// a Hindi file, asked in Hinglish
const HH = ['जिला', 'सामान', 'मात्रा', 'राशि', 'तारीख'];
let seed = 3; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; }, pick = a => a[Math.floor(rnd() * a.length)];
const R = Array.from({ length: 400 }, (_, i) => [pick(['अजमेर', 'जयपुर', 'पाली', 'नागौर']), pick(['चीनी', 'अरहर दाल', 'मसाले', 'चाय पत्ती']), String(5 + Math.floor(rnd() * 190)), String(1000 + Math.floor(rnd() * 59000)), '2024-' + String(1 + i % 12).padStart(2, '0') + '-05']);
const cat = A.catalog(HH, R);
const ask = q => { const n = H.hinglish(q, HH, cat), q2 = /\b(total|average|median)\b/.test(n.q) ? n.q.replace(/\bhow many\b/g, ' ') : n.q; return A.parse(q2, HH, R, cat); };
const col = n => HH.indexOf(n);
const T = (q, check) => test('Hinglish: “' + q + '”', () => { const r = ask(q); check(r); });
T('ajmer mein kul rashi kitni hai', r => { assert.equal(r.intent, 'agg'); assert.equal(r.fn, 'sum'); assert.equal(r.y, col('राशि')); assert.equal(JSON.stringify(r.conds.map(c => c.value)), '["अजमेर"]'); });
T('jile ke hisab se ausat rashi dikhao', r => { assert.equal(r.intent, 'agg_by'); assert.equal(r.x, col('जिला')); assert.equal(r.y, col('राशि')); assert.equal(r.fn, 'avg'); });
T('har jile ka total rashi', r => { assert.ok(['agg_by', 'top'].includes(r.intent)); assert.equal(r.x, col('जिला')); assert.equal(r.fn, 'sum'); });
T('sabse zyada rashi kis saman ki', r => { assert.equal(r.intent, 'top'); assert.equal(r.x, col('सामान')); assert.equal(r.y, col('राशि')); assert.notEqual(r.sort, 'asc'); });
T('sabse kam matra wala jila', r => { assert.equal(r.intent, 'top'); assert.equal(r.x, col('जिला')); assert.equal(r.y, col('मात्रा')); assert.equal(r.sort, 'asc'); });
T('kitne alag saman hain', r => { assert.equal(r.intent, 'distinct'); assert.equal(r.y, col('सामान')); });
T('jaipur mein kitni rows hain', r => { assert.equal(r.intent, 'count'); assert.equal(JSON.stringify(r.conds.map(c => c.value)), '["जयपुर"]'); });
T('mahine dar mahine rashi', r => { assert.equal(r.intent, 'trend'); assert.equal(r.y, col('राशि')); });
T('rashi kyun kam hai', r => { assert.equal(r.intent, 'why'); assert.equal(r.y, col('राशि')); });
T('asamanya rashi dikhao', r => { assert.equal(r.intent, 'tool'); assert.equal(r.tool, 'outliers'); });
T('agle mahine ka purvanuman', r => { assert.equal(r.intent, 'tool'); assert.equal(r.tool, 'forecast'); });
T('ज़िले के अनुसार कुल मात्रा', r => { assert.ok(['agg_by', 'top'].includes(r.intent)); assert.equal(r.x, col('जिला')); assert.equal(r.y, col('मात्रा')); assert.equal(r.fn, 'sum'); });
T('blah blah xyz', r => assert.ok(r.intent === 'none' || r.conf < 0.6));

// an English file asked in Hinglish: names in English letters are kept as they are
const EH = ['District', 'Item', 'Qty', 'Amount'], ER = R.map(r => [{ 'अजमेर': 'Ajmer', 'जयपुर': 'Jaipur', 'पाली': 'Pali', 'नागौर': 'Nagaur' }[r[0]], r[1] === 'चीनी' ? 'Sugar' : 'Tea', r[2], r[3]]), ecat = A.catalog(EH, ER);
test('Hinglish on an English file keeps the file’s English names', () => {
  const n = H.hinglish('ajmer mein total amount kitna hai', EH, ecat); assert.ok(/ajmer/.test(n.q) && /amount/.test(n.q), n.q);
  const r = A.parse(n.q.replace(/\bhow many\b/g, ' '), EH, ER, ecat); assert.equal(r.intent, 'agg'); assert.equal(r.fn, 'sum'); assert.equal(r.y, 3); assert.equal(JSON.stringify(r.conds.map(c => c.value)), '["Ajmer"]');
  const r2 = A.parse(H.hinglish('district ke hisab se average qty', EH, ecat).q, EH, ER, ecat); assert.equal(r2.intent, 'agg_by'); assert.equal(r2.x, 0); assert.equal(r2.y, 2);
});
