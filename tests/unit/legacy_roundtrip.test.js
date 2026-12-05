// Kruti Dev / DevLys: Unicode -> legacy -> Unicode must give the same text back, brackets, slashes and quotes included
const test = require('node:test'), assert = require('node:assert');
const { sandbox } = require('./load');
const L = sandbox([]).STL.legacy;

test('punctuation uses its own Kruti Dev keys', () => {
  assert.strictEqual(L.fromUnicode('कपास (रुई)'), 'dikl ¼#bZ½');
  assert.strictEqual(L.fromUnicode('अरहर/तुअर'), 'vjgj@rqvj');
  assert.strictEqual(L.fromUnicode('भाग-1, भाग-2'), 'Hkkx&1] Hkkx&2');
  assert.strictEqual(L.toUnicode('¼ikuh½'), '(पानी)');
});

test('round trip on real crop, state and office words', () => {
  const words = ['अरहर/तुअर', 'कपास (रुई)', 'मटर (सब्ज़ी)', 'सुपारी (कच्ची)', 'काजू (प्रसंस्कृत)', 'अंडमान और निकोबार द्वीपसमूह', 'उत्तर प्रदेश', 'क्षेत्रफल', 'उत्पादन', 'दिनांक 12/03/2024', 'श्री राम, जयपुर', '“उद्धरण” और ‘शब्द’'];
  words.forEach(w => assert.strictEqual(L.toUnicode(L.fromUnicode(w)), w, w));
});

test('English text is left alone', () => {
  assert.strictEqual(L.fromUnicode('Rate (Rs.), 12/03'), 'Rate (Rs.), 12/03');
});

// DevLys 010 files hold the same character codes as Kruti Dev 010 for typed text, so the same table reads both.
// These are everyday words as they are typed on a DevLys / Kruti Dev keyboard; the file never says which of the two fonts it is.
test('everyday words typed with a DevLys / Kruti Dev keyboard are read as Unicode Hindi', () => {
  const typed = { 'jktLFkku': 'राजस्थान', 't;iqj': 'जयपुर', 'ljdkj': 'सरकार', "dqy jkf'k": 'कुल राशि', 'ftyk': 'जिला', 'oxZ': 'वर्ग', 'dk;kZy;': 'कार्यालय', 'ifjek.k': 'परिमाण' };
  Object.keys(typed).forEach(k => assert.strictEqual(L.toUnicode(k), typed[k], k));
});
