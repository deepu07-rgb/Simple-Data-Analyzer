/*
 * Real-file regression for a department staff list (employee-data-ddo-wise.xlsx): Unicode Hindi, about 3,600 employees, column names over several rows,
 * two rows for every employee. The file is not in the repository (it holds the office's own data and this repository is public);
 * without it this script says SKIP and exits 0.
 *   REAL_DIR=<folder holding the xlsx> BASE=http://127.0.0.1:5000 node tests/real_files/employee.real.js
 * Worked out independently from the file: 3,544 employees; the employee RJJO200924001769 has level L10, grade pay 3,600, basic pay 36,900;
 * 588 employees are at level L10 (and come first, A–Z by name, when asked to); 257 have a basic pay above 55,000.
 */
const { chromium } = require('playwright'); const fs = require('fs');
const d = process.env.REAL_DIR; if (!d) { console.log('SKIP: set REAL_DIR to the folder with employee-data-ddo-wise.xlsx'); process.exit(0); }
const f = fs.existsSync(d) && fs.readdirSync(d).find(x => /employee-data-ddo-wise\.xlsx$/i.test(x)); if (!f) { console.log('SKIP: employee-data-ddo-wise.xlsx not found in ' + d); process.exit(0); }
const FILE = d.replace(/\/$/, '') + '/' + f, BASE = process.env.BASE || 'http://127.0.0.1:5000';
let failures = 0; const ok = (c, m, x) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (c || x === undefined ? '' : '  -> ' + JSON.stringify(x).slice(0, 600))); if (!c) failures++; };
(async () => {
  const b = await chromium.launch(), page = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage(), errs = [];
  page.on('pageerror', e => errs.push(e.message));
  await page.addInitScript(() => { try { localStorage.setItem('stellura_tour_done', '1'); localStorage.setItem('sda_first_run', 'done'); localStorage.setItem('stellura_roles_auto', '0'); } catch (e) {} });
  await page.goto(BASE + '/', { waitUntil: 'load' }); await page.waitForTimeout(900);
  await page.setInputFiles('#fileInput', FILE); await page.waitForTimeout(6000);
  await page.click('#chatFab'); await page.waitForSelector('#chatPanel .ch-card'); await page.waitForTimeout(500);
  const ask = async q => { const n0 = await page.evaluate(() => document.querySelectorAll('#chatThread .ch-card').length); await page.click('#chatIn'); await page.keyboard.type(q, { delay: 2 }); await page.keyboard.press('Enter'); await page.waitForFunction(n => document.querySelectorAll('#chatThread .ch-card').length > n, n0, { timeout: 30000 }); await page.waitForTimeout(2200); return page.evaluate(() => { const c = document.querySelectorAll('#chatThread .ch-card'); return c[c.length - 1].innerText.replace(/\s+/g, ' '); }); };
  const hello = await page.evaluate(() => document.querySelector('#chatThread').innerText);
  ok(!/old Hindi font/i.test(hello), 'the Yes/No columns (BLO, होमगार्ड) are not taken for an old Hindi font', hello.slice(0, 300));
  const t0 = await ask('arrange this file, one row per employee');
  ok(/How I would arrange/.test(t0) && /3,544/.test(t0), 'the chat shows how it would arrange the file (3,544 employees)', t0.slice(0, 500));
  await page.click('[data-arr-go]'); await page.waitForTimeout(5000);
  const shape = await page.evaluate(() => ({ rows: rawData.length, cols: headers.length, last: headers[headers.length - 1] }));
  ok(shape.rows === 3544 && shape.cols === 46 && shape.last === 'NICU ID', '3,544 rows, one header, NICU ID folded into its own column', shape);
  const q1 = await ask('Karmachari ki employee ID has RJJO200924001769 uski basic pay and level grade pay kya hae');
  ok(/36,900/.test(q1) && /3,600/.test(q1) && /\bL10\b/.test(q1), 'Q1: basic pay 36,900, grade pay 3,600, level L10', q1);
  const q2 = await ask('Kul kitns karmachari hae jinki salary level L10 hae');
  ok(/\b588 employees/.test(q2), 'Q2: 588 employees at level L10', q2);
  const q3 = await ask('kult kitne karmachari hae jinki basic salar 55000 se jyada hae');
  ok(/\b257\b.*of 3,544 employees/.test(q3), 'Q3: 257 of 3,544 employees have a basic pay above 55,000', q3);
  const q4 = await ask('check column F where the paymatrix is mentioned i want only those employees list on the top and that too in alphabetical order who have Paymatric Level exactly 10 rearrange the excel so that i can download it in pdf or excel again');
  ok(/\b588 of 3,544 rows have exactly 10 in column F/.test(q4), 'column F, level exactly 10 → 588 rows found', q4);
  await page.click('[data-ro-top]'); await page.waitForTimeout(2500);
  const mv = await page.evaluate(() => { const top = rawData.slice(0, 588); const nm = top.map(r => r[2]); return { allL10: top.every(r => r[5] === 'L10'), next: rawData[588][5], alpha: JSON.stringify(nm) === JSON.stringify(nm.slice().sort((a, z) => a.localeCompare(z, undefined, { sensitivity: 'base', numeric: true }))), rows: rawData.length }; });
  ok(mv.allL10 && mv.next !== 'L10' && mv.alpha && mv.rows === 3544, '588 L10 employees first, A–Z by name, 3,544 rows kept', mv);
  ok(errs.length === 0, 'no page errors ' + errs.join('|'));
  await b.close(); console.log(failures ? failures + ' FAILED' : 'ALL PASSED'); process.exit(failures ? 1 : 0);
})();
