// Measures how well the chat reads questions: rules alone, and rules + the local AI model (if the server has one).
//   STELLURA_MODEL=/path/model.gguf PORT=5065 python app.py ;  BASE=http://127.0.0.1:5065 node tests/eval/chat_eval.js
// A reading is right only if the kind of answer, the columns, the sum/average and every filter value are right.
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path');
const { HINDI, ENGLISH } = require('./chat_questions');
const BASE = process.env.BASE || 'http://127.0.0.1:5000', OUT = process.env.OUT || path.join(os.tmpdir(), 'chat_eval.json');
const lang = q => /[ऀ-ॿ]/.test(q) ? 'hindi' : /\b(kul|kitn|ausat|har|me|ki|ka|ke|hai|hain|sabse|jile|zile|batao|dikhao|mahine|kaun|kis|aur|wale|pe|mariz|umar|aspatal|kya|kaisa|jeeta|wise|wala|jilewar|zilewar)\b/i.test(q) ? 'hinglish' : 'english';
function score(I, g, H) {
  const [q, intent, measure, by, fn, filters] = g;
  if (intent === 'none') return !I ? 'right' : 'wrong';
  if (!I) return 'refused';
  const n = i => (i == null || i < 0) ? null : H[i];
  let ok = I.intent === intent || (intent === 'trend' && I.intent === 'agg_by' && n(I.x) === by);
  if (ok) {
    if (intent === 'agg') ok = n(I.y) === measure;
    else if (intent === 'distinct') ok = n(I.y) === by;
    else if (intent === 'count_by') ok = n(I.x) === by;
    else if (['agg_by', 'top', 'trend'].includes(intent)) ok = n(I.y) === measure && n(I.x) === by;
    else if (intent === 'corr') ok = [n(I.x), n(I.y)].sort().join() === [measure, by].sort().join();
    else if (intent === 'dist') ok = n(I.x) === measure;
  }
  if (ok && ['agg', 'agg_by', 'top', 'trend'].includes(intent) && fn) ok = I.fn === fn;
  if (ok && intent === 'top') ok = (I.sort === 'asc') === /lowest|least|shortest|\bkam\b|कम/i.test(q);
  if (ok) {
    const got = {}; [].concat(I.conds || [], I.vals || []).forEach(c => { if (c.col >= 0 && c.col !== I.x && c.op !== 'word' && c.op !== 'contains') got[H[c.col]] = String(c.value); });
    ok = JSON.stringify(Object.keys(got).sort().map(k => [k, got[k]])) === JSON.stringify(Object.keys(filters).sort().map(k => [k, filters[k]]));
  }
  return ok ? 'right' : 'wrong';
}
(async () => {
  const browser = await chromium.launch(), page = await browser.newPage();
  await page.addInitScript(() => { try { localStorage.setItem('stellura_tour_done', '1'); localStorage.setItem('sda_first_run', 'done'); } catch (e) {} });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stl-eval-')), results = [];
  for (const [label, F] of [['hindi-file', HINDI], ['english-file', ENGLISH]]) {
    const file = path.join(dir, label + '.csv'); fs.writeFileSync(file, '﻿' + [F.headers.join(',')].concat(Array.from({ length: 600 }, (_, i) => F.make(i).join(','))).join('\n'));
    await page.goto(BASE + '/', { waitUntil: 'load' }); await page.waitForTimeout(1200); await page.evaluate(() => { try { _ddSkipTour(); } catch (e) {} });
    await page.setInputFiles('#fileInput', file); await page.waitForTimeout(2500);
    await page.evaluate(() => STL.openChat()); await page.waitForFunction(() => STL.chat.ctx, null, { timeout: 30000 });
    const ai = await page.evaluate(() => STL.chat.ai.check().then(a => ({ available: a.available, model: a.model })));
    for (const g of F.qs) {
      const r = await page.evaluate(async ({ q, useAi }) => {
        const C = STL.chat, ctx = C.ctx; C.last = null;
        const u = C.understand(q, ctx), I = u.res, rules = (!I.intent || I.intent === 'none' || I.conf < 0.6) ? null : { intent: I.intent, x: I.x, y: I.y, fn: I.fn, sort: I.sort, conds: I.conds, vals: I.vals };
        let model = null, secs = null, err = null;
        if (useAi) { try { const t = await C.ai.read(q, ctx); secs = t.seconds; if (t.plan.intent !== 'none') { const J = C.ai.toIntent(ctx, t.plan); model = { intent: J.intent, x: J.x, y: J.y, fn: J.fn, sort: J.sort, conds: J.conds, vals: J.vals }; } } catch (e) { err = e.message; } }
        return { rules, model, secs, err };
      }, { q: g[0], useAi: ai.available });
      const sRules = score(r.rules, g, F.headers), sModel = ai.available ? score(r.model, g, F.headers) : null;
      const both = r.rules ? sRules : (ai.available ? score(r.model, g, F.headers) : sRules);
      results.push({ file: label, q: g[0], lang: lang(g[0]), gold: g.slice(1), rules: sRules, model: sModel, combined: both, secs: r.secs, err: r.err, got: { rules: r.rules, model: r.model } });
      process.stdout.write(sRules[0] + (sModel ? sModel[0] : '') + both[0] + ' ');
    }
    results.model = ai.model;
  }
  await browser.close();
  const sum = (key, f = () => true) => { const R = results.filter(f), c = k => R.filter(x => x[key] === k).length; return `${c('right')}/${R.length} right, ${c('wrong')} wrong, ${c('refused')} refused`; };
  console.log('\n\nmodel:', results.model || 'none');
  for (const key of ['rules', 'model', 'combined']) { if (key === 'model' && !results.model) continue; console.log(`\n${key.toUpperCase()}: ${sum(key)}`); for (const l of ['english', 'hindi', 'hinglish']) console.log(`  ${l}: ${sum(key, x => x.lang === l)}`); }
  const ss = results.filter(x => x.secs != null).map(x => x.secs).sort((a, b) => a - b); if (ss.length) console.log(`\nmodel time per question: median ${ss[ss.length >> 1]} s, slowest ${ss[ss.length - 1]} s`);
  fs.writeFileSync(OUT, JSON.stringify(results, null, 1)); console.log('details:', OUT);
})().catch(e => { console.error(e); process.exit(1); });
