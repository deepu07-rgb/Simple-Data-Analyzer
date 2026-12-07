/*
 * The optional AI model in the chat, with the model's answers stubbed (no model needed here):
 *  - a question the rules cannot read goes to the model;
 *  - a "rewrite" is shown as one sentence and only answered after “Yes”; the rewritten sentence is NEVER sent to the model again;
 *  - "No" does nothing; an unreadable plan ends in the usual “did not understand” card.
 *   STELLURA_HOME=/tmp/stl-home PORT=5083 python app.py ;  BASE=http://127.0.0.1:5083 node tests/e2e/ai_rewrite.e2e.js
 */
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path');
const BASE = process.env.BASE || 'http://127.0.0.1:5000';
const D = ['Ajmer', 'Jaipur', 'Kota'], rows = [['Name', 'District', 'Basic pay']];
for (let i = 0; i < 60; i++) rows.push(['EMP ' + (i + 1), D[i % 3], String(20000 + (i % 12) * 5000)]);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stl-airw-')), F = path.join(dir, 'staff.csv'); fs.writeFileSync(F, '﻿' + rows.map(r => r.join(',')).join('\n'));
const above50k = rows.slice(1).filter(r => +r[2] > 50000).length;
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const browser = await chromium.launch(); const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage(); const errors = []; let reads = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => { try { localStorage.setItem('stellura_tour_done', '1'); localStorage.setItem('sda_first_run', 'done'); localStorage.setItem('stellura_roles_auto', '0'); } catch (x) {} });
  await page.route('**/api/ai/status', r => r.fulfill({ json: { available: true, model: 'stub.gguf', backend: 'stub' } }));
  await page.route('**/api/ai/warm', r => r.fulfill({ json: { started: true } }));
  await page.route('**/api/ai/read', async r => {
    const q = JSON.parse(r.request().postData()).question; reads.push(q);
    const plan = /zzz-none/.test(q) ? { intent: 'none' } : { intent: 'rewrite', measure: null, fn: 'sum', by: null, filters: [], sort: 'desc', sentence: 'how many rows have Basic pay more than 50000' };
    await r.fulfill({ json: { plan, raw: plan, problems: [], seconds: 1.2, model: 'stub.gguf' } });
  });
  await page.goto(BASE + '/', { waitUntil: 'load' }); await page.waitForTimeout(800);
  await page.setInputFiles('#fileInput', F); await page.waitForTimeout(2500); await page.evaluate(() => STL.openChat()); await page.waitForTimeout(500);
  const last = () => page.evaluate(() => { const c = document.querySelectorAll('#chatThread .ch-card'); return c.length ? c[c.length - 1].innerText.replace(/\s+/g, ' ') : ''; });
  const type = async q => { const n0 = await page.evaluate(() => document.querySelectorAll('#chatThread .ch-card').length); await page.fill('#chatIn', q); await page.keyboard.press('Enter');
    await page.waitForFunction(n => document.querySelectorAll('#chatThread .ch-card').length > n, n0, { timeout: 8000 }).catch(() => {}); await page.waitForTimeout(800); };
  ok(await page.evaluate(() => fetch('/api/ai/status').then(r => r.json()).then(j => j.available)), 'the stub model is switched on');
  await type('zq xvv wibble');                       // nonsense for the rules; the stub answers "rewrite"
  let t = await last();
  ok(/I read your question as/.test(t) && /Basic pay more than 50000/.test(t), 'the rewrite is shown as one sentence: ' + t.slice(0, 120));
  ok(reads.length === 1, 'the model was asked once');
  await page.click('#chatThread .ch-card:last-child [data-nope]'); await page.waitForTimeout(300);
  t = await last(); ok(/say it another way/i.test(t) && reads.length === 1, 'No: nothing is calculated and the model is not asked again');
  await type('zq xvv wibble');
  await page.click('#chatThread .ch-card:last-child [data-yes]'); await page.waitForTimeout(1500);
  t = await last();
  ok(new RegExp('\\b' + above50k + '\\b').test(t), 'Yes: the app counts it itself from the rows (' + above50k + '): ' + t.slice(0, 160));
  ok(reads.length === 2, 'the rewritten sentence was not sent to the model again (' + reads.length + ' asks)');
  await type('zzz-none please');
  t = await last(); ok(/could not (read|match)|did not understand|not match/i.test(t), 'an unreadable plan ends in the normal “not understood” card: ' + t.slice(0, 120));
  ok(errors.length === 0, 'no page errors ' + errors.join('|'));
  await browser.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})();
