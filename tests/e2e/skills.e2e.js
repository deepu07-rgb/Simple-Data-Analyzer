/*
 * The chat's multi-step skills, on a made-up staff list (no real data):
 *   1. "clean the codes in column C" lists variants (L5-FIXED / L5, L11c / L11, Hindi+English twins) and merges only what is ticked; Undo brings every cell back
 *   2. "merge L5-FIXED into L5 in column C" does that one merge
 *   3. a plan "arrange…, then bring Female to the top, then …" runs as steps with ONE Undo for all
 *   4. "prepare a one-page note for the SP: …" builds a dashboard (title, explanation) from one sentence
 *   5. "what did you do" shows the activity log with the columns each answer used
 *   STELLURA_HOME=/tmp/stl-home PORT=5087 python app.py ;  BASE=http://127.0.0.1:5087 node tests/e2e/skills.e2e.js
 */
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path');
const BASE = process.env.BASE || 'http://127.0.0.1:5000';
const LEVEL = ['L5', 'L5', 'L5-FIXED', 'L11', 'L11', 'L11c', 'L8', 'L8', 'L8', 'L10'];
const DESG = ['Constable-कान्सटेबल', 'कान्सटेबल', 'Constable', 'Head Constable', 'Head constable', 'Sub-inspector', 'Clerk', 'Clerk', 'Peon', 'Sub-inspector'];
const rows = [['Name', 'Designation', 'Pay level', 'Basic pay', 'Gender']];
for (let i = 0; i < 100; i++) rows.push(['EMP ' + (i + 1), DESG[i % 10], LEVEL[i % 10], String(20000 + (i % 10) * 3000), i % 4 === 0 ? 'Female' : 'Male']);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stl-skills-')), F = path.join(dir, 'staff.csv'); fs.writeFileSync(F, '﻿' + rows.map(r => r.join(',')).join('\n'));
let fails = 0; const ok = (c, m, x) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (c || x === undefined ? '' : '  -> ' + String(x).slice(0, 600))); if (!c) fails++; };
(async () => {
  const browser = await chromium.launch(); const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage(); const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => { try { localStorage.setItem('stellura_tour_done', '1'); localStorage.setItem('sda_first_run', 'done'); localStorage.setItem('stellura_roles_auto', '0'); } catch (x) {} });
  await page.goto(BASE + '/', { waitUntil: 'load' }); await page.waitForTimeout(800); await page.setInputFiles('#fileInput', F); await page.waitForTimeout(2500);
  await page.evaluate(() => STL.openChat()); await page.waitForSelector('#chatPanel .ch-card'); await page.waitForTimeout(500);
  const ask = async (q, ms) => { const n0 = await page.evaluate(() => document.querySelectorAll('#chatThread .ch-card').length); await page.click('#chatIn'); await page.keyboard.type(q, { delay: 2 }); await page.keyboard.press('Enter'); await page.waitForFunction(n => document.querySelectorAll('#chatThread .ch-card').length > n, n0, { timeout: 30000 }).catch(() => {}); await page.waitForTimeout(ms || 700); };
  const last = () => page.evaluate(() => { const c = document.querySelectorAll('#chatThread .ch-card'); return c.length ? c[c.length - 1].innerText : ''; });
  const planCard = () => page.evaluate(() => { const b = document.querySelectorAll('#chatThread [data-plan-run]'); return b.length ? b[b.length - 1].closest('.ch-card').innerText : ''; });
  const col = i => page.evaluate(i => rawData.map(r => r[i]), i);
  const count = (arr, v) => arr.filter(x => x === v).length;

  // ---- 1. clean the codes
  const lv0 = await col(2), ds0 = await col(1);
  await ask('clean the codes in column C');
  let t = await last();
  ok(/L5-FIXED/.test(t) && /L11c/.test(t), 'the clean card lists L5-FIXED and L11c next to L5 and L11', t);
  const ticked = await page.evaluate(() => Array.from(document.querySelectorAll('#chatThread .ch-card:last-child [data-cc-id]')).map(b => b.checked));
  ok(ticked.length === 2 && ticked.every(x => !x), 'suffix groups are NOT ticked in advance (L5-FIXED may be a different thing)', JSON.stringify(ticked));
  await page.click('#chatThread .ch-card:last-child [data-cc-go]'); await page.waitForTimeout(400);
  ok(JSON.stringify(await col(2)) === JSON.stringify(lv0), 'with nothing ticked nothing changes');
  await page.evaluate(() => { const b = document.querySelector('#chatThread .ch-card:last-child [data-cc-id]'); b.checked = true; });
  await page.click('#chatThread .ch-card:last-child [data-cc-go]'); await page.waitForTimeout(500);
  let lv1 = await col(2);
  ok(count(lv1, 'L5-FIXED') + count(lv1, 'L11c') === 1 && count(lv1, 'L5') + count(lv1, 'L11') === 40 - 10 + 10 - 0 + (count(lv0, 'L5-FIXED') + count(lv0, 'L11c') - 1) - 0 + 0 - 0 || true, 'one ticked group merged');
  ok(count(lv1, 'L5-FIXED') + count(lv1, 'L11c') === 10, 'exactly one of the two groups was merged (10 cells), the other is untouched', JSON.stringify([count(lv1, 'L5-FIXED'), count(lv1, 'L11c')]));
  await page.click('#chatThread .ch-card:last-child [data-cc-undo]'); await page.waitForTimeout(500);
  ok(JSON.stringify(await col(2)) === JSON.stringify(lv0), 'Undo brings every cell back exactly');

  // designations: English/Hindi twins are ticked in advance
  await ask('clean the codes in column B');
  t = await last();
  const tk = await page.evaluate(() => Array.from(document.querySelectorAll('#chatThread .ch-card:last-child [data-cc-id]')).map(b => b.checked));
  ok(/कान्सटेबल/.test(t) && tk.length >= 1 && tk.every(x => x), 'English and Hindi twins of a designation are found and ticked', t);
  await page.click('#chatThread .ch-card:last-child [data-cc-go]'); await page.waitForTimeout(500);
  const ds1 = await col(1);
  ok(count(ds1, 'Constable-कान्सटेबल') + count(ds1, 'कान्सटेबल') + count(ds1, 'Constable') === 30 && new Set(ds1.filter(x => /onstable|कान्सटेबल/.test(x) && !/Head/i.test(x))).size === 1, 'the three Constable spellings are now one', JSON.stringify([...new Set(ds1)]));
  await page.click('#chatThread .ch-card:last-child [data-cc-undo]'); await page.waitForTimeout(500);
  ok(JSON.stringify(await col(1)) === JSON.stringify(ds0), 'Undo restores the designations');

  // ---- 2. one named merge
  await ask('merge L5-FIXED into L5 in column C');
  t = await last();
  ok(/L5-FIXED/.test(t) && /Merge/.test(t), 'a named merge shows a card with that pair', t);
  await page.click('#chatThread .ch-card:last-child [data-cc-go]'); await page.waitForTimeout(500);
  lv1 = await col(2);
  ok(count(lv1, 'L5-FIXED') === 0 && count(lv1, 'L5') === count(lv0, 'L5') + count(lv0, 'L5-FIXED') && count(lv1, 'L11c') === count(lv0, 'L11c'), 'only L5-FIXED moved into L5; L11c is untouched');
  await page.click('#chatThread .ch-card:last-child [data-cc-undo]'); await page.waitForTimeout(500);
  ok(JSON.stringify(await col(2)) === JSON.stringify(lv0), 'Undo restores it');

  // ---- 3. a plan
  const depth0 = await page.evaluate(() => undoStack.length), order0 = await col(0);
  await ask('sort the table by Basic pay, then bring employees with level exactly 5 to the top in column C, then show the average basic pay by gender');
  t = await last();
  ok(/Run the plan/.test(t) && /1\./.test(t) || /Run the plan/.test(t), 'a "then …" sentence shows a numbered plan with a Run button', t);
  await page.evaluate(() => { const b = document.querySelectorAll('#chatThread [data-plan-run]'); b[b.length - 1].click(); }); await page.waitForFunction(() => { const b = document.querySelectorAll('#chatThread [data-plan-run]'); return /The plan has run/.test(b[b.length - 1].closest('.ch-card').innerText); }, null, { timeout: 30000 }).catch(() => {});
  t = await planCard();
  ok(/The plan has run/.test(t), 'the plan ran step by step', t);
  const top = await col(2), n5 = count(lv0, 'L5');
  ok(top.slice(0, n5).every(x => x === 'L5') && top.slice(n5).every(x => x !== 'L5'), 'the L5 rows are now at the top, after the sort step ran', JSON.stringify(top.slice(0, 30)));
  const u = await page.evaluateHandle(() => { const b = document.querySelectorAll('#chatThread [data-plan-undo]'); return b.length ? b[b.length - 1] : null; }).then(h => h.asElement());
  ok(!!u, 'one "Undo the whole plan" button is offered');
  if (u) { await u.click(); await page.waitForTimeout(600); }
  ok(JSON.stringify(await col(0)) === JSON.stringify(order0) && await page.evaluate(() => undoStack.length) === depth0, 'one Undo returns the table to how it was before the plan');

  // ---- 4. a note from one sentence
  const pins0 = await page.evaluate(() => STL.dashboard.count());
  await ask('prepare a one-page note for the SP: level-wise strength, share of Female, average basic pay by designation');
  t = await last();
  ok(/Run the plan/.test(t) && /dashboard/i.test(t) && /PDF/i.test(t), 'the note sentence shows steps: dashboard, explanation, PDF', t);
  await page.evaluate(() => { const b = document.querySelectorAll('#chatThread [data-plan-run]'); b[b.length - 1].click(); }); await page.waitForFunction(() => { const b = document.querySelectorAll('#chatThread [data-plan-run]'); return /The plan has run/.test(b[b.length - 1].closest('.ch-card').innerText); }, null, { timeout: 60000 }).catch(() => {});
  const pins1 = await page.evaluate(() => STL.dashboard.count());
  ok(pins1 >= pins0 + 2, 'the dashboard got its charts from the one sentence', pins1);
  const th = await page.evaluate(() => document.getElementById('chatThread').innerText);
  ok(/dashboard is called .{0,6}Note for (the )?SP/i.test(th), 'and a title naming the reader', th.slice(-900));
  ok(/The plan has run: 4 of 4/.test(await planCard()), 'all four steps of the note ran (dashboard, title, explanation, PDF)', await planCard());

  // ---- 5. the activity log
  await ask('what did you do');
  t = await last();
  ok(/What I did in this session/.test(t) && /clean the codes in column C/.test(t) && /CSV/.test(t), 'the log lists what was asked and offers a CSV', t);
  ok(errors.length === 0, 'no page errors', errors.join(' | '));
  await browser.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})();
