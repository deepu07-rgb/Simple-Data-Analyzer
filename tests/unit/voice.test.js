// Spoken Hindi / English questions: what is made of the recogniser's text before it reaches the box (no microphone is needed for any of this).
const test = require('node:test');
const assert = require('node:assert/strict');
const { sandbox } = require('./load');
const fs = require('fs'), vm = require('vm'), path = require('path');

function load() {
  const ctx = sandbox([]);
  const store = {}; ctx.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } };
  vm.runInContext('var STL = {};', ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', '..', 'web/js/tasks/62-voice.js'), 'utf8'), ctx, { filename: '62-voice.js' });
  return ctx.STL.voice;
}
const V = load();

test('Hindi number words become numbers', () => {
  const cases = [
    ['पचपन हज़ार', '55000'], ['पचपन हजार', '55000'], ['दो लाख', '200000'], ['डेढ़ लाख', '150000'], ['ढाई सौ', '250'], ['साढ़े तीन हज़ार', '3500'],
    ['बाईस हज़ार पाँच सौ', '22500'], ['एक करोड़', '10000000'], ['पंद्रह', '15'], ['निन्यानवे', '99'], ['एक सौ बीस', '120'], ['तीन सौ पचास', '350'],
    ['दो लाख पचास हज़ार', '250000'], ['सवा लाख', '125000'], ['55 हज़ार', '55000'], ['२ लाख', '200000'], ['४५०००', '45000'], ['५५,०००', '55,000'],
  ];
  cases.forEach(([a, b]) => assert.equal(V.numbers(a), b, a));
});
test('English number words, Indian style', () => {
  assert.equal(V.numbers('fifty five thousand'), '55000'); assert.equal(V.numbers('two lakh'), '200000'); assert.equal(V.numbers('one lakh twenty thousand'), '120000');
  assert.equal(V.numbers('twenty five'), '25'); assert.equal(V.numbers('three hundred'), '300');
});
test('a lone small number word is left alone unless it follows level / column / top', () => {
  assert.equal(V.numbers('एक से ज़्यादा'), 'एक से ज़्यादा'); assert.equal(V.numbers('I want one chart'), 'I want one chart');
  assert.equal(V.numbers('level दस'), 'level 10'); assert.equal(V.numbers('top five'), 'top 5'); assert.equal(V.numbers('टॉप दस'), 'टॉप 10');
});
test('numbers inside a whole question', () => {
  assert.equal(V.numbers('कितने कर्मचारियों का वेतन पचपन हज़ार से ज़्यादा है'), 'कितने कर्मचारियों का वेतन 55000 से ज़्यादा है');
  assert.equal(V.numbers('basic pay between 20 thousand and 40 thousand'), 'basic pay between 20000 and 40000');
  assert.equal(V.numbers('लेवल दस में कितने लोग'), 'लेवल 10 में कितने लोग');
  assert.equal(V.numbers('दो तीन'), 'दो तीन');                 // two separate small words are not a number
});
test('spoken column letters and levels', () => {
  assert.equal(V.letters('कॉलम एफ में कितने'), 'column F में कितने');
  assert.equal(V.letters('column ef by column H'), 'column F by column H');
  assert.equal(V.letters('कॉलम एच का औसत कॉलम जी के हिसाब से'), 'column H का औसत column G के हिसाब से');
  assert.equal(V.letters('कॉलम सी'), 'column C'); assert.equal(V.letters('column see'), 'column C'); assert.equal(V.letters('column f'), 'column F');
  assert.equal(V.letters('एल 10 में'), 'L10 में'); assert.equal(V.letters('level L 5'), 'level L5');
});
test('a word one letter from a word of the file is corrected, never when two are equally close', () => {
  const vocab = { words: { constable: 'Constable', inspector: 'inspector', designation: 'Designation', level: 'Level' }, phrases: [] };
  assert.equal(V.snap('how many constible are there', vocab), 'how many Constable are there');
  assert.equal(V.snap('designaton wise count', vocab), 'Designation wise count');
  assert.equal(V.snap('how many are there', vocab), 'how many are there');
  const tie = { words: { canter: 'canter', center: 'center' }, phrases: [] };
  assert.equal(V.snap('conter', tie), 'conter');
});
test('"L 10" spoken apart is the file’s "L10"', () => {
  const vocab = { words: { l10: 'L10' }, phrases: [] };
  assert.equal(V.glue('how many in L 10 level', vocab), 'how many in L10 level');
  assert.equal(V.glue('how many in L 11', vocab), 'how many in L 11');
});
test('the alternative that uses the file’s words wins, but a much more confident one is not overturned by one word', () => {
  const vocab = V.vocab(['Designation', 'Pay level', 'Basic pay'], [['Constable', 'L5', '20000'], ['Head Constable', 'L8', '30000']], [{ i: 0, name: 'Designation', numeric: false, p: { distinct: 2 } }]);
  const ranked = V.pick([{ t: 'kitne constable pay level', c: 0.5 }, { t: 'kitne console paid label', c: 0.6 }], vocab);
  assert.equal(ranked[0].t, 'kitne constable pay level');
  const ranked2 = V.pick([{ t: 'total basic pay', c: 0.95 }, { t: 'total basic pay in constable', c: 0.4 }], vocab);
  assert.equal(ranked2[0].t, 'total basic pay');
});
test('office glossary: taught once, applied to what is said or typed, never to the teaching sentence', () => {
  V.teach('bal', 'basic pay'); V.teach('एलवन', 'L1');
  assert.equal(V.applyGlossary('average bal by level'), 'average basic pay by level');
  assert.equal(V.applyGlossary('Bal?'), 'basic pay?');
  assert.equal(V.applyGlossary('verbal'), 'verbal');
  assert.equal(V.applyGlossary('teach: bal means basic salary'), 'teach: bal means basic salary');
  assert.ok(V.forget('bal')); assert.equal(V.applyGlossary('average bal'), 'average bal');
  assert.equal(V.teach('x', 'x'), false);
});
test('the whole clean-up on a spoken Hindi question', () => {
  const vocab = V.vocab(['Employee ID', 'Designation', 'Pay level', 'Basic pay'], [['E1', 'Constable', 'L5', '20000']], [{ i: 1, name: 'Designation', numeric: false, p: { distinct: 1 } }]);
  assert.equal(V.clean('कॉलम एफ में पचपन हज़ार से ज़्यादा कितने', vocab), 'column F में 55000 से ज़्यादा कितने');
  assert.equal(V.clean('column H basic pay  डेढ़ लाख से कम', vocab), 'column H basic pay 150000 से कम');
});
