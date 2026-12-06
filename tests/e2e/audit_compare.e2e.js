/*
 * "Check this file for mistakes" and the honest comparison answers, on a made-up staff list (no real data):
 *   - the audit lists a repeated ID, an empty ID, a bad PAN, a pay ten times its level's, a rare gender spelling, a future birth date;
 *     brings those rows to the top (Undo restores), offers a CSV, and changes nothing by itself
 *   - "compare male and female basic pay at the same level" shows people and averages per level and withholds the gap for a group under 10
 *   - "how much does basic pay vary within each level" shows lowest / middle / highest
 *   STELLURA_HOME=/tmp/stl-home PORT=5090 python app.py ;  BASE=http://127.0.0.1:5090 node tests/e2e/audit_compare.e2e.js
 */
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path');
const BASE = process.env.BASE || 'http://127.0.0.1:5000';
const rows = [['Employee ID', 'PAN', 'Pay level', 'Basic pay', 'Gender', 'Date of birth']];
for (let i = 0; i < 160; i++) {
  const l5 = i % 2 === 0, female = i % 5 === 0 && i < 100 ? true : (l5 ? i % 3 === 0 : i > 150);
  rows.push(['E' + (1000 + i), 'ABCDE' + String(1000 + i).slice(0, 4) + 'F', l5 ? 'L5' : 'L8', String((l5 ? 24000 : 31000) + (i % 7) * 500 - (female && l5 ? 300 : 0)), female ? 'Female' : 'Male', '1985-0' + (1 + i % 9) + '-15']);
}
rows[11][0] = rows[12][0]; rows[21][0] = ''; rows[31][1] = 'ABCDE12'; rows[42][3] = '240000'; rows[51][4] = 'Femail'; rows[61][5] = '2035-01-01';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stl-aud-')), F = path.join(dir, 'staff.csv'); fs.writeFileSync(F, '﻿' + rows.map(r => r.join(',')).join('\n'));
// the expected figures, worked out from the same rows
const data = rows.slice(1), num = x => parseFloat(x);
const grp = lv => data.filter(r => r[2] === lv), mean = a => a.reduce((s, x) => s + x, 0) / a.length;
const n = (lv, g) => grp(lv).filter(r => r[4] === g && num(r[3]) > 0).length;
let fails = 0; const ok = (c, m, x) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (c || x === undefined ? '' : '  -> ' + String(x).slice(0, 900))); if (!c) fails++; };
(async () => {
  const browser = await chromium.launch(); const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage(); const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => { try { localStorage.setItem('stellura_tour_done', '1'); localStorage.setItem('sda_first_run', 'done'); localStorage.setItem('stellura_roles_auto', '0'); } catch (x) {} });
  await page.goto(BASE + '/', { waitUntil: 'load' }); await page.waitForTimeout(800); await page.setInputFiles('#fileInput', F); await page.waitForTimeout(2500);
  await page.evaluate(() => STL.openChat()); await page.waitForSelector('#chatPanel .ch-card'); await page.waitForTimeout(500);
  const ask = async (q, ms) => { const n0 = await page.evaluate(() => document.querySelectorAll('#chatThread .ch-card').length); await page.click('#chatIn'); await page.keyboard.type(q, { delay: 2 }); await page.keyboard.press('Enter'); await page.waitForFunction(n => document.querySelectorAll('#chatThread .ch-card').length > n, n0, { timeout: 30000 }).catch(() => {}); await page.waitForTimeout(ms || 800); };
  const last = () => page.evaluate(() => { const c = document.querySelectorAll('#chatThread .ch-card'); return c.length ? c[c.length - 1].innerText : ''; });
  const ids = () => page.evaluate(() => rawData.map(r => r[0]));
  const before = await ids();

  await ask('check this file for mistakes');
  let t = await last();
  ok(/rows? to look at/.test(t) && /Same Employee ID/.test(t) && /Empty Employee ID/.test(t) && /PAN not in the PAN form/.test(t), 'the audit lists repeated IDs, an empty ID and the bad PAN', t);
  ok(/Basic pay far from the others of the same Pay level/.test(t) && /2,40,000/.test(t), 'a pay ten times its level is found', t);
  ok(/rare spelling in Gender/i.test(t) && /Femail/.test(t), 'the rare spelling of Gender is found', t);
  ok(/future/.test(t) && /2035-01-01/.test(t), 'a birth date in the future is found', t);
  ok(JSON.stringify(await ids()) === JSON.stringify(before), 'the audit changes nothing by itself');
  await page.click('#chatThread .ch-card:last-child [data-au-top]'); await page.waitForTimeout(600);
  const top = await ids();
  ok(top.slice(0, 2).every(x => x === 'E1011') && top.length === before.length && new Set(top).size === new Set(before).size, 'the flagged rows are now the first rows of the table');
  await page.evaluate(() => undoAction()); await page.waitForTimeout(400);
  ok(JSON.stringify(await ids()) === JSON.stringify(before), 'Undo puts the old order back');

  await ask('compare male and female basic pay at the same level', 900);
  t = await last();
  const mL5 = mean(grp('L5').filter(r => r[4] === 'Male').map(r => num(r[3]))), fL5 = mean(grp('L5').filter(r => r[4] === 'Female').map(r => num(r[3])));
  ok(/Female compared with Male, at the same Pay level/.test(t), 'the gender comparison within level is shown', t);
  ok(new RegExp('L5\\s+' + n('L5', 'Male') + '\\s+' + Math.round(mL5).toLocaleString('en-IN') + '\\s+' + n('L5', 'Female') + '\\s+' + Math.round(fL5).toLocaleString('en-IN')).test(t), 'L5: people and averages for each gender match the file', t);
  ok(/not listed/.test(t) === (n('L8', 'Female') < 10 || n('L8', 'Male') < 10) && !/\bL8\s+\d+\s+[\d,]+\s+3\s/.test(t), 'a level with fewer than 10 of a gender shows no gap (it is named as not listed)', t);
  ok(/mixes levels/.test(t), 'the answer says the all-together line mixes levels');

  await ask('how much does basic pay vary within each level', 900);
  t = await last();
  ok(/varies within each Pay level/.test(t) && /Lowest/.test(t) && /Highest/.test(t) && /2,40,000/.test(t), 'the spread per level shows the lowest, middle and highest (with the 2,40,000 outlier)', t);
  ok(errors.length === 0, 'no page errors', errors.join(' | '));
  await browser.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})();
