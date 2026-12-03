// Questions an office analyst asks of a Hindi pay sheet, in Hindi, English and Hinglish (found in the chat test on a DevLys file)
const test = require('node:test'), assert = require('node:assert');
const { sandbox } = require('./load');
const ctx = sandbox(['web/js/charts/60-chart-engine.js', 'web/js/reports/41-pendency-radar.js', 'web/js/tasks/30-messy-file-fixer.js', 'web/js/tasks/33-value-groups.js', 'web/js/tasks/37-derive.js', 'web/js/tasks/38-ask.js', 'web/js/tasks/44-hindi-typing.js', 'web/js/tasks/46-agent.js']);
const A = ctx.STL.ask, HI = ctx.STL.hindi, AG = ctx.STL.agent;
const H = ['कर्मचारी_कोड', 'कर्मचारी_का_नाम', 'पद', 'विभाग', 'जिला', 'मूल_वेतन', 'नियुक्ति_तिथि', 'अवकाश_दिवस', 'सेवा_वर्ष'];
const P = ['लिपिक', 'चपरासी', 'सहायक अभियंता', 'कनिष्ठ अभियंता'], V = ['शिक्षा विभाग', 'स्वास्थ्य विभाग', 'जल संसाधन विभाग'], J = ['जयपुर', 'जोधपुर', 'अजमेर', 'कोटा'];
const N = ['सुनीता वर्मा', 'रमेश मीणा', 'पूजा शर्मा', 'राधा बैरवा', 'अमित सिंह', 'सीता देवी', 'मोहन लाल', 'गीता कुमारी', 'राकेश जैन', 'कमला मीणा', 'विनोद गुप्ता', 'सरिता यादव'];
const R = []; for (let i = 0; i < 240; i++) R.push(['E' + (5000 + i), N[(i * 7) % N.length], P[i % 4], V[i % 3], J[(i * 5) % 4], String(20000 + (i * 397) % 45000), (1995 + i % 30) + '-0' + (1 + i % 9) + '-1' + (i % 9), String(i % 31), String(1 + i % 30)]);
const cat = A.catalog(H, R);
function ask(q) { let nq = q; if (/[a-z]/i.test(q)) { const h = HI.hinglish(q, H, cat); if (h.changed) nq = h.q; } const r = A.parse(nq, H, R, cat); return { r, x: r.x != null && r.x >= 0 ? H[r.x] : undefined, y: r.y != null && r.y >= 0 ? H[r.y] : undefined }; }

test('“how many employees in all” counts the rows; the row noun is not the name column', () => {
  assert.strictEqual(ask('कुल कितने कर्मचारी हैं').r.intent, 'count');
  const b = ask('number of employees by district'); assert.strictEqual(b.r.intent, 'count_by'); assert.strictEqual(b.x, 'जिला');
  const c = ask('विभाग वार कर्मचारियों की संख्या'); assert.strictEqual(c.x, 'विभाग');
});
test('English words on a Hindi file', () => {
  const a = ask('average basic salary by department'); assert.strictEqual(a.r.intent, 'agg_by'); assert.strictEqual(a.y, 'मूल_वेतन'); assert.strictEqual(a.x, 'विभाग');
  const b = ask('total leave days by post'); assert.strictEqual(b.y, 'अवकाश_दिवस'); assert.strictEqual(b.x, 'पद'); assert.strictEqual(b.r.fn, 'sum');
});
test('year-wise counts over a date column, not over “सेवा_वर्ष”', () => {
  for (const q of ['वर्ष वार कर्मचारी', 'नियुक्ति तिथि के अनुसार वर्ष वार कर्मचारी', 'year wise employees']) {
    const a = ask(q); assert.strictEqual(a.r.intent, 'trend', q + ' ' + JSON.stringify(a.r.say)); assert.strictEqual(a.x, 'नियुक्ति_तिथि', q); assert.strictEqual(a.r.grain, 'year', q); assert.strictEqual(a.r.g, undefined, q); assert.strictEqual(a.r.y, -1, q);
  }
  assert.strictEqual(ask('तिमाही वार कर्मचारी').r.grain, 'quarter');
});
test('“most leave days in which department” is a top question, and the agent does not take it', () => {
  const a = ask('सबसे ज़्यादा अवकाश दिवस किस विभाग में'); assert.strictEqual(a.r.intent, 'top'); assert.strictEqual(a.x, 'विभाग'); assert.strictEqual(a.y, 'अवकाश_दिवस');
});
test('the agent: “विभाग” holds “भाग” but is not a division; text columns are never divided', () => {
  const p = AG.read('average basic salary by department', { H, R, cat });
  assert.ok(!(p.ok && p.action && p.action.kind === 'calc'), JSON.stringify(p.action));
  const q = AG.read('नया कॉलम बोनस = मूल वेतन * 0.1 जोड़ो', { H, R, cat });
  assert.strictEqual(q.action.kind, 'calc'); assert.strictEqual(q.action.op, 'mul');
});
test('“write … in a column” never writes over another column: a missing column is added, a named one is used', () => {
  const C = { H, R, cat };
  let p = AG.read("जहाँ विभाग शिक्षा विभाग है वहाँ टिप्पणी कॉलम में 'जाँच करें' लिखो", C);
  assert.strictEqual(p.action.kind, 'set'); assert.strictEqual(p.action.newCol, 'टिप्पणी'); assert.strictEqual(p.action.value, 'जाँच करें'); assert.ok(!p.action.cols);
  p = AG.read("where district is jaipur write 'check' in remarks", C);
  assert.strictEqual(p.action.newCol, 'remarks'); assert.strictEqual(p.action.value, 'check');
  p = AG.read('write "OK" in the post column where district is jaipur', C);
  assert.deepStrictEqual(Array.from(p.action.cols), [2]); assert.strictEqual(p.action.newCol, undefined);
});
test('a new column is named by the word after “column”; the quoted text is what goes in it', () => {
  const C = { H, R, cat };
  for (const q of ["where district is jaipur write 'check' in a new column Remarks", "where district is jaipur write 'check' in new column called Remarks", "add a column Remarks with 'check' where district is jaipur"]) {
    const a = AG.read(q, C).action; assert.strictEqual(a.kind, 'flag', q); assert.strictEqual(a.name, 'Remarks', q); assert.strictEqual(a.yes, 'check', q); assert.strictEqual(a.no, '', q);
  }
  const h = AG.read("जहाँ जिला जयपुर है वहाँ नए कॉलम टिप्पणी में 'जाँच' लिखो", C).action;
  assert.strictEqual(h.newCol, 'टिप्पणी'); assert.strictEqual(h.value, 'जाँच'); assert.ok(!h.cols);    // never written into जिला
  const m = AG.read('mark jaipur rows in a new column called Follow up', C).action;
  assert.strictEqual(m.name, 'Follow up'); assert.strictEqual(m.yes, 'Yes'); assert.strictEqual(m.no, 'No');
});
