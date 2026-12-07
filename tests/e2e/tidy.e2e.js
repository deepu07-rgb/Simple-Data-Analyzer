/*
 * “Tidy my data” and “how healthy is my data”, on a made-up messy staff list (no real data); the AI model's answer is stubbed.
 *   1. the card lists spaces, N/A markers, text numbers, mixed dates and variant spellings; the safe ones are ticked, the guesses are not
 *   2. nothing ticked → nothing changes; the ticked fixes change exactly those cells; phone numbers are never turned into numbers; ONE Undo restores every cell and row
 *   3. empty cells are only filled when asked ("copy the cell above" for merged-looking group names)
 *   4. the stubbed AI model adds a suggestion (unticked, marked 🤖); it is applied only when ticked
 *   5. the health score rises after tidying
 *   6. inside a plan ("tidy my data, then count rows by District") the safe fixes run by themselves
 *   STELLURA_HOME=/tmp/stl-home PORT=5091 python app.py ;  BASE=http://127.0.0.1:5091 node tests/e2e/tidy.e2e.js
 */
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path');
const BASE = process.env.BASE || 'http://127.0.0.1:5000';
const D = ['Jaipur', 'Jaipur', 'jaipur', 'Ajmer', 'Ajmer', 'Kota', 'Kota', 'Jodhpur', 'Jodhpur', 'Jodhpr'], Z = ['North', '', '', 'South', '', '', 'East', '', '', 'West'];
const q = s => /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
const rows = [['Name', 'District', 'Pay', 'Mobile', 'Joined', 'Remarks', 'Zone']];
for (let i = 0; i < 60; i++) {
  const pay = i % 7 === 0 ? 'N/A' : i % 3 === 0 ? '₹ ' + (20000 + i * 100).toLocaleString('en-US') : i % 3 === 1 ? String(20000 + i * 100) : (20000 + i * 100).toLocaleString('en-US') + '/-';
  const day = String(1 + (i % 27)).padStart(2, '0'), joined = i % 5 === 0 ? '2021-04-' + day : i % 5 === 1 ? String(1 + (i % 27)) + '/4/21' : day + '-04-2021';
  rows.push(['EMP ' + (i + 1) + (i % 4 === 0 ? '  ' : ''), D[i % 10], pay, '98765432' + String(10 + i), joined, i % 9 === 0 ? 'N/A' : ['Posted at HQ', 'On leave', 'Transferred out', 'Training course'][i % 4], Z[i % 10]]);
}
rows.push(['', '', '', '', '', '', '']);                       // an empty row
rows.push(rows[2].slice());                                    // a repeated row
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stl-tidy-')), F = path.join(dir, 'messy.csv'); fs.writeFileSync(F, '﻿' + rows.map(r => r.map(q).join(',')).join('\n'));
let fails = 0; const ok = (c, m, x) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (c || x === undefined ? '' : '  -> ' + String(x).slice(0, 700))); if (!c) fails++; };
(async () => {
  const browser = await chromium.launch(); const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage(); const errors = []; let aiCalls = 0;
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => { try { localStorage.setItem('stellura_tour_done', '1'); localStorage.setItem('sda_first_run', 'done'); localStorage.setItem('stellura_roles_auto', '0'); } catch (x) {} });
  await page.route('**/api/ai/status', r => r.fulfill({ json: { available: true, model: 'stub.gguf', backend: 'stub' } }));
  await page.route('**/api/ai/warm', r => r.fulfill({ json: { started: true } }));
  await page.route('**/api/ai/tidy', async r => { aiCalls++; const body = JSON.parse(r.request().postData()); const has = body.columns.some(c => c.name === 'District');
    await r.fulfill({ json: { merges: has ? [{ column: 'District', from: 'Jodhpr', to: 'Jodhpur' }] : [], blanks: [], seconds: 1, model: 'stub.gguf' } }); });
  await page.goto(BASE + '/', { waitUntil: 'load' }); await page.waitForTimeout(800); await page.setInputFiles('#fileInput', F); await page.waitForTimeout(2500);
  await page.evaluate(() => STL.openChat()); await page.waitForSelector('#chatPanel .ch-card'); await page.waitForTimeout(500);
  const ask = async (s, ms) => { const n0 = await page.evaluate(() => document.querySelectorAll('#chatThread .ch-card').length); await page.click('#chatIn'); await page.keyboard.type(s, { delay: 2 }); await page.keyboard.press('Enter'); await page.waitForFunction(n => document.querySelectorAll('#chatThread .ch-card').length > n, n0, { timeout: 30000 }).catch(() => {}); await page.waitForTimeout(ms || 900); };
  const last = () => page.evaluate(() => { const c = document.querySelectorAll('#chatThread .ch-card'); return c.length ? c[c.length - 1].innerText.replace(/\s+/g, ' ') : ''; });
  const grid = () => page.evaluate(() => JSON.stringify(rawData));
  const col = i => page.evaluate(i => rawData.map(r => r[i]), i);
  const L = '#chatThread .ch-card:last-child ';
  await page.evaluate(() => { rawData.forEach((r, i) => { if (i % 4 === 0) r[0] = r[0] + '  '; }); rawData.splice(30, 0, headers.map(() => '')); STL.chat.ctx = null; });      // the file reader trims and drops empty lines; put trailing spaces and an empty row back
  const orig = await grid(), n0 = JSON.parse(orig).length, d0 = await page.evaluate(() => STL.skills.undoDepth());

  // ---- 1. the card
  await ask('tidy my data', 1500);
  let t = await last();
  ok(/Tidy up the data/.test(t) && /Extra spaces/.test(t) && /Numbers written as text/.test(t) && /Dates written in different ways/.test(t) && /no data/i.test(t), 'the tidy card lists spaces, text numbers, dates and “no data” markers', t);
  const tick = await page.evaluate(() => Array.from(document.querySelectorAll('#chatThread .ch-card:last-child [data-td-id]')).map(b => ({ id: b.dataset.tdId, on: b.checked, row: b.closest('.td-r').innerText.replace(/\s+/g, ' ') })));
  const pay = tick.find(x => /Pay/.test(x.row) && /plain numbers/.test(x.row)), mob = tick.find(x => /Mobile/.test(x.row) && /plain numbers/.test(x.row)), dt = tick.find(x => /Joined/.test(x.row));
  ok(pay && pay.on, 'Pay written as text is ticked', JSON.stringify(tick.map(x => x.row)));
  ok(!mob, 'the Mobile column is never offered as numbers');
  ok(dt && dt.on && /DD|dd|-/.test(dt.row), 'the mixed dates are ticked', dt && dt.row);
  const jod = tick.find(x => /Jodhpr/.test(x.row)); ok(jod && !jod.on, 'a one-letter spelling slip is NOT ticked in advance (the rules only guess)', JSON.stringify(jod));
  const jai = tick.find(x => /jaipur/.test(x.row) && /Jaipur/.test(x.row)); ok(jai && jai.on, 'Jaipur / jaipur (capital letters only) is ticked', JSON.stringify(jai));
  ok(await page.evaluate(() => /Empty cells/.test(document.querySelector('#chatThread .ch-card:last-child').innerText)), 'empty cells are offered as a decision, not a default');
  ok(/\d+ cell\(s\) will change/.test(await page.evaluate(() => document.querySelector('#chatThread .ch-card:last-child [data-td-sum]').innerText)), 'a live count says how many cells will change');
  const fillSel = await page.evaluate(() => Array.from(document.querySelectorAll('#chatThread .ch-card:last-child [data-td-fill]')).map(s => ({ c: +s.dataset.tdFill, v: s.value })));
  ok(fillSel.find(x => x.c === 6 && x.v === 'down') && !fillSel.find(x => x.c !== 6 && x.v !== 'leave'), 'only the merged-looking Zone column defaults to “copy the cell above”; every other empty column stays empty', JSON.stringify(fillSel));

  // ---- 2. nothing ticked → nothing changes; then the ticked fixes
  await page.evaluate(() => { document.querySelectorAll('#chatThread .ch-card:last-child [data-td-id]').forEach(b => { b.checked = false; }); document.querySelectorAll('#chatThread .ch-card:last-child [data-td-fill]').forEach(s => { s.value = 'leave'; }); document.querySelectorAll('#chatThread .ch-card:last-child [data-td-empty],#chatThread .ch-card:last-child [data-td-dupes]').forEach(b => { b.checked = false; }); });
  await page.click(L + '[data-td-go]'); await page.waitForTimeout(400);
  ok(await grid() === orig, 'with nothing ticked the table is untouched');
  await page.evaluate(() => { document.querySelectorAll('#chatThread .ch-card:last-child [data-td-id]').forEach(b => { b.checked = !/Jodhpr/.test(b.closest('.td-r').innerText); }); document.querySelector('#chatThread .ch-card:last-child [data-td-empty]').checked = true; document.querySelectorAll('#chatThread .ch-card:last-child [data-td-fill]').forEach(s => { s.value = +s.dataset.tdFill === 6 ? 'down' : 'leave'; }); });
  await page.evaluate(() => document.querySelector('#chatThread .ch-card:last-child').dispatchEvent(new Event('change', { bubbles: true })));
  await page.click(L + '[data-td-go]'); await page.waitForTimeout(700);
  t = await last(); ok(/cells changed/.test(t) && /rows? removed/.test(t), 'the fixes ran and say how many cells and rows changed', t);
  const R = JSON.parse(await grid());
  const pays = R.map(r => r[2]); ok(pays.every(p => p === '' || /^\d+(\.\d+)?$/.test(p)), 'every Pay is a plain number or empty (the N/A markers became empty)', JSON.stringify(pays.slice(0, 12)));
  ok(R.every(r => r[0] === String(r[0]).trim()), 'no name has a leading or trailing space');
  ok(R.every(r => r[5] !== 'N/A'), 'N/A in Remarks is gone');
  const dts = R.map(r => r[4]).filter(Boolean); ok(new Set(dts.map(d => d.replace(/\d/g, '9'))).size === 1, 'all dates are written one way: ' + [...new Set(dts.map(d => d.replace(/\d/g, '9')))].join(','));
  ok(R.every(r => /^98765432\d\d$/.test(r[3]) || r[3] === ''), 'phone numbers are exactly as they were');
  ok(R.length === n0 - 1, 'the one empty row was removed and the repeated row was kept (it was not ticked): ' + R.length + ' of ' + n0);
  ok(R.every(r => r[6] !== ''), 'Zone: the empty cells copied the group name above');
  ok(R.some(r => r[1] === 'Jodhpr'), 'the unticked spelling slip is still there');
  ok(!R.some(r => r[1] === 'jaipur'), 'jaipur became Jaipur');
  await page.click(L + '[data-td-undo]'); await page.waitForTimeout(600);
  ok(await grid() === orig, 'ONE Undo brings back every cell and the removed row, exactly');

  // ---- 3. the stubbed AI model adds a suggestion, unticked
  aiCalls = 0; await ask('clean up this file', 2500);
  const ai = await page.evaluate(() => Array.from(document.querySelectorAll('#chatThread .ch-card:last-child [data-td-aibox] [data-td-id]')).map(b => ({ on: b.checked, row: b.closest('.td-r').innerText.replace(/\s+/g, ' ') })));
  ok(aiCalls >= 1 && ai.length === 1 && !ai[0].on && /🤖/.test(ai[0].row) && /Jodhpr/.test(ai[0].row), 'the AI model’s suggestion appears marked 🤖 and is not ticked', JSON.stringify(ai));
  t = await last(); ok(/AI review finished/.test(t), 'the card says the AI review finished', t.slice(-300));
  await page.evaluate(() => { document.querySelectorAll('#chatThread .ch-card:last-child [data-td-id]').forEach(b => { b.checked = false; }); document.querySelector('#chatThread .ch-card:last-child [data-td-aibox] [data-td-id]').checked = true; document.querySelectorAll('#chatThread .ch-card:last-child [data-td-fill]').forEach(s => { s.value = 'leave'; }); const e = document.querySelector('#chatThread .ch-card:last-child [data-td-empty]'); if (e) e.checked = false; });
  await page.click(L + '[data-td-go]'); await page.waitForTimeout(600);
  const dist = await col(1); ok(!dist.includes('Jodhpr') && dist.filter(x => x === 'Jodhpur').length === 18, 'ticking the AI suggestion merged Jodhpr into Jodhpur and nothing else', JSON.stringify([...new Set(dist)]));
  await page.click(L + '[data-td-undo]'); await page.waitForTimeout(500); ok(await grid() === orig, 'Undo again');

  // ---- 4. the health score
  await ask('how healthy is my data', 1200); t = await last();
  const s0 = +(/(\d+)\s*\/\s*100/.exec(t) || [])[1]; ok(s0 > 0 && s0 < 100 && /Filled cells/.test(t) && /Columns that cost the most points/.test(t), 'the health card shows a score and the columns that cost points: ' + s0, t);
  await ask('tidy my data', 1200); await page.evaluate(() => document.querySelector('#chatThread .ch-card:last-child [data-td-empty]').checked = true); await page.click(L + '[data-td-go]'); await page.waitForTimeout(600);
  await ask('how healthy is my data', 1200); t = await last(); const s1 = +(/(\d+)\s*\/\s*100/.exec(t) || [])[1];
  ok(s1 > s0, 'the score rises after tidying (' + s0 + ' → ' + s1 + ')');
  await page.evaluate(d => STL.skills.undoTo(d), d0); await page.waitForTimeout(300);
  { const g = JSON.parse(await grid()), o = JSON.parse(orig), d = []; for (let i = 0; i < Math.max(g.length, o.length); i++) if (JSON.stringify(g[i]) !== JSON.stringify(o[i])) d.push(i + ':' + JSON.stringify(g[i]) + ' vs ' + JSON.stringify(o[i])); ok(d.length === 0, 'back to the original after the health check and a second tidy (' + g.length + ' vs ' + o.length + ' rows)', d.slice(0, 3).join(' | ')); }

  // ---- 5. inside a plan the safe fixes run by themselves
  await ask('tidy my data, then count rows by District', 500);
  await page.click('#chatThread [data-plan-run]'); await page.waitForTimeout(6000);
  const R2 = JSON.parse(await grid()); ok(R2.map(r => r[2]).every(p => p === '' || /^\d+(\.\d+)?$/.test(p)), 'the plan tidied the Pay column by itself');
  t = await page.evaluate(() => document.querySelector('#chatThread [data-plan-done]').innerText); ok(/2 of 2 steps done/.test(t), 'both steps of the plan ran', t);
  await page.click('#chatThread [data-plan-undo]'); await page.waitForTimeout(500); ok(await grid() === orig, 'one Undo takes back the whole plan');

  // ---- 6. the same request in Hinglish and Hindi, and a health check in Hinglish
  for (const [phrase, re] of [['data saaf karo', /Tidy up the data/], ['डेटा साफ़ करो', /Tidy up the data/], ['file ka data kitna saaf hai', /How healthy is this data/], ['डेटा कितना साफ़ है', /How healthy is this data/]]) {
    await ask(phrase, 1200); t = await last(); ok(re.test(t), 'understood: ' + phrase, t);
  }
  ok(await grid() === orig, 'asking changed nothing in the table');
  ok(errors.length === 0, 'no page errors ' + errors.join('|'));
  await browser.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})();
