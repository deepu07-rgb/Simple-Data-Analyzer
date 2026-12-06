/*
 * A staff list the way a department keeps it (names of columns over several rows, two rows for every employee), worked only through the chat:
 *   1. "arrange this file" shows what it would do, one tap does it, Undo brings the file back exactly as it was
 *   2. employee ID  -> that employee's basic pay, grade pay and pay level
 *   3. "kul kitne karmachari … level L10"                 (typos and Hinglish)  -> a count of employees
 *   4. "kult kitne karmachari … basic salar 55000 se jyada" (typos and Hinglish) -> a count above a number
 *   5. "column D (the pay level), exactly 10 → on top, A–Z" moves them (Undo, keep-only, Excel download)
 * Every figure is worked out below from the same data that is written to the file. No data of a real office is used.
 *   STELLURA_HOME=/tmp/stl-home PORT=5086 python app.py ;  BASE=http://127.0.0.1:5086 node tests/e2e/employee_chat.e2e.js
 */
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path');
const BASE = process.env.BASE || 'http://127.0.0.1:5000';
const N = 120, W = 9, LEVELS = ['L10', 'L14', 'L6', 'L10', 'L8'], GRADE = [3600, 5400, 2400, 3600, 4200], BASIC = [36900, 90000, 25500, 45300, 56100];
const G = [];
const row = a => a.map(x => /[",\n]/.test(x) ? '"' + String(x).replace(/"/g, '""') + '"' : x).join(',');
G.push(['राजस्थान सरकार — कर्मचारी विवरण'].concat(Array(W - 1).fill('')), ['DDO: Test Office, Jodhpur'].concat(Array(W - 1).fill('')), Array(W).fill(''), Array(W).fill(''));
G.push(['क्र.सं.', 'कार्मिक का कोड', 'कार्मिक का नाम', 'पे मेट्रिक्स', 'ग्रेड-पे/', 'वर्तमान', 'लिंग', 'BLO', 'होमगार्ड']);
G.push(['', '(EMP.CODE)', '(IN ENGLISH)', '', 'पे लेवल', 'मूल वेतन', '', 'Yes/No', 'Yes/No']);
G.push(['', 'NICU ID', '', '', '', '', '', '', '']);
G.push(['1', '2', '2(a)', '3', '4', '5', '6', '7', '8']);
const emp = [];
for (let i = 0; i < N; i++) {
  const lv = i === 7 ? 'L100' : i === 11 ? 'L1' : LEVELS[i % 5], gp = GRADE[i % 5], bp = BASIC[i % 5], id = 'RJJO20' + String(1000 + i).padStart(8, '0');
  emp.push({ id, lv, gp, bp, name: 'EMPLOYEE ' + (i + 1) });
  G.push([String(i + 1), id, 'EMPLOYEE ' + (i + 1), lv, String(gp), String(bp), i % 2 ? 'Female' : 'Male', i % 7 ? 'No' : 'Yes', 'No']);
  const b = Array(W).fill(''); b[1] = '(' + (1226000 + i) + ')'; G.push(b);
}
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stl-emp-')), F = path.join(dir, 'staff.csv'); fs.writeFileSync(F, '﻿' + G.map(row).join('\n'));
const nL10 = emp.filter(e => e.lv === 'L10').length, nOver = emp.filter(e => e.bp > 55000).length, who = emp[37];
const fmt = n => n.toLocaleString('en-IN');
let fails = 0; const ok = (c, m, x) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (c || x === undefined ? '' : '  -> ' + String(x).slice(0, 700))); if (!c) fails++; };
(async () => {
  const browser = await chromium.launch(); const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage(); const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => { try { localStorage.setItem('stellura_tour_done', '1'); localStorage.setItem('sda_first_run', 'done'); localStorage.setItem('stellura_roles_auto', '0'); } catch (x) {} });
  await page.goto(BASE + '/', { waitUntil: 'load' }); await page.waitForTimeout(800); await page.setInputFiles('#fileInput', F); await page.waitForTimeout(2500);
  const shape = () => page.evaluate(() => ({ rows: rawData.length, cols: headers.length }));
  const before = await shape();
  ok(before.rows >= 2 * N, 'the file opens as it is written: two rows for every employee, titles on top', JSON.stringify(before));
  await page.evaluate(() => STL.openChat()); await page.waitForSelector('#chatPanel .ch-card'); await page.waitForTimeout(500);
  const ask = async q => { const n0 = await page.evaluate(() => document.querySelectorAll('#chatThread .ch-card').length); await page.click('#chatIn'); await page.keyboard.type(q, { delay: 3 }); await page.keyboard.press('Enter'); await page.waitForFunction(n => document.querySelectorAll('#chatThread .ch-card').length > n, n0, { timeout: 20000 }); await page.waitForTimeout(1300); return page.evaluate(() => { const c = document.querySelectorAll('#chatThread .ch-card'); return c[c.length - 1].innerText.replace(/\s+/g, ' '); }); };

  // ---- 0. the old-font notice must not appear for "Yes/No" columns
  const hello = await page.evaluate(() => document.querySelector('#chatThread').innerText);
  ok(!/old Hindi font/i.test(hello), 'a Yes/No column is not taken for an old Hindi font', (hello.match(/.{0,80}old Hindi font.{0,120}/i) || [''])[0]);

  // ---- 1. arrange it from the chat
  const t0 = await ask('arrange this file, one row per employee with a single header');
  ok(/How I would arrange this file/.test(t0) && /One header row, one row per record/.test(t0), 'the chat first shows what it would do', t0);
  ok(new RegExp(fmt(N) + '\\b').test(t0) && /Remove title rows/.test(t0), 'with the real number of employees and the title rows', t0);
  ok((await shape()).rows === before.rows, 'and nothing has changed yet');
  await page.click('[data-arr-go]'); await page.waitForTimeout(2500);
  const after = await shape();
  ok(after.rows === N && after.cols === W + 1, 'one tap: one row for every employee, one header, the NICU ID in a column of its own', JSON.stringify(after));
  const hdr = await page.evaluate(() => headers.slice());
  ok(hdr[1] === 'कार्मिक का कोड (EMP.CODE)' && hdr[4] === 'ग्रेड-पे/पे लेवल' && hdr[5] === 'वर्तमान मूल वेतन' && hdr[9] === 'NICU ID', 'the column names are joined from their rows', hdr.join(' | '));
  ok(/Arranged/.test(await page.evaluate(() => document.querySelector('#chatThread [data-arr-done]').innerText)), 'the card says it is done');
  await page.click('[data-arr-undo]'); await page.waitForTimeout(1500);
  ok(JSON.stringify(await shape()) === JSON.stringify(before), 'Undo brings the file back exactly as it was');
  await page.click('[data-arr-go]'); await page.waitForTimeout(2500);
  ok((await shape()).rows === N, 'and it can be arranged again');
  const t1b = await ask('arrange this file');
  ok(/already arranged/i.test(t1b), 'asked again, the chat says it is already arranged', t1b);

  // ---- 2. one employee, found by the ID
  const q1 = await ask('Karmachari ki employee ID has ' + who.id + ' uski basic pay and level grade pay kya hae');
  ok(q1.indexOf(who.name) >= 0 && q1.indexOf(fmt(who.bp)) >= 0 && q1.indexOf(fmt(who.gp)) >= 0 && q1.indexOf(who.lv) >= 0, 'employee ID → basic pay ' + fmt(who.bp) + ', grade pay ' + fmt(who.gp) + ', level ' + who.lv, q1);
  ok(!/Did you mean|could not match/.test(q1), 'no “I could not match” card');
  const q1b = await ask('what is the basic pay of employee RJJO2099999999');
  ok(/No row has/.test(q1b), 'an ID that is not in the file is said not to be there', q1b);

  // ---- 3. how many employees have level L10 (typos: kitns, hae)
  const q2 = await ask('Kul kitns karmachari hae jinki salary level L10 hae');
  ok(new RegExp('\\b' + nL10 + ' employees').test(q2) && /L10/.test(q2) && !/Total — /.test(q2), 'level L10 → ' + nL10 + ' employees (a count, not a total)', q2);

  // ---- 4. basic pay above 55000 (typos: kult, salar)
  const q3 = await ask('kult kitne karmachari hae jinki basic salar 55000 se jyada hae');
  ok(new RegExp('\\b' + nOver + '\\b.*of ' + N + ' employees').test(q3), 'basic pay above 55,000 → ' + nOver + ' of ' + N + ' employees', q3);

  // ---- 4b. a dashboard by chat: levels in order (column D), basic-pay ranges (column F), male / female donut (column G), then more by a sentence each
  const lvOrder = ['L1', 'L6', 'L8', 'L10', 'L14', 'L100'], cnt = v => emp.filter(e => e.lv === v).length;
  await ask('make a dashboard with the number of employees from column D pay matrix level wise from starting to end, then column F basic pay number of employees with basic pay 20,000 to 40,000, then 40,000 to 60,000 till 80,000 to 1,00,000, after that column G a bar donut chart of number of males and females');
  await page.waitForTimeout(7000);
  const cards = await page.evaluate(() => Array.from(document.querySelectorAll('#chatThread .ch-card')).map(c => c.innerText.replace(/\s+/g, ' ')));
  const dash1 = await page.evaluate(() => ({ n: STL.dashboard.count(), titles: STL.dashboard.titles() }));
  ok(dash1.n === 3, 'one sentence builds the 3 charts that were asked for', JSON.stringify(dash1));
  const lvCard = cards.filter(c => /by .*\(column D\)/.test(c))[0] || '', pos = lvOrder.map(v => lvCard.search(new RegExp('\\b' + v + ' ' + cnt(v) + '\\b')));
  ok(pos.every((p, i) => p >= 0 && (i === 0 || p > pos[i - 1])), 'column D: every level with its own count, from the first to the last (L1, L6, L8, L10, L14, L100)', lvCard.slice(0, 600));
  const inR = (a, b) => emp.filter(e => e.bp >= a && e.bp < b).length, bandCard = cards.filter(c => /ranges of column F/.test(c))[0] || '';
  ok(new RegExp('20,000–40,000 ' + inR(20000, 40000) + ' 40,000–60,000 ' + inR(40000, 60000) + ' 60,000–80,000 ' + inR(60000, 80000) + ' 80,000–1,00,000 ' + inR(80000, 100001)).test(bandCard), 'column F: the ranges 20,000 to 1,00,000 with their counts (an empty range shows 0)', bandCard.slice(0, 700));
  const gCard = cards.filter(c => /by .*\(column G\)/.test(c))[0] || '';
  ok(new RegExp('Female ' + emp.filter((e, i) => i % 2).length + '\\b').test(gCard) && new RegExp('Male ' + emp.filter((e, i) => !(i % 2)).length + '\\b').test(gCard), 'column G: males and females counted', gCard.slice(0, 500));
  ok(await page.evaluate(() => STL.dashboard.pin(2).type) === 'donut', 'and drawn as a donut, as asked');
  await ask('add average column F by column D to the dashboard'); await page.waitForTimeout(3500);
  await ask('add the total number of employees as a headline number');
  const dash2 = await page.evaluate(() => ({ n: STL.dashboard.count(), tiles: STL.dashboard.tiles().map(t => t.label) }));
  ok(dash2.n === 4 && dash2.tiles.some(l => /Employees/.test(l)), 'a fourth chart (average basic pay by level) and a headline number “Employees” are added by a sentence each', JSON.stringify(dash2));

  // ---- 5. “column D (pay level; F in the real file), level exactly 10 → on top, A–Z, then download” (L100 and L1 are not level 10)
  const q4 = await ask('check column D where the paymatrix is mentioned i want only those employees list on the top and that too in alphabetical order who have Paymatric Level exactly 10 rearrange the excel so that i can download it in pdf or excel again');
  ok(new RegExp('\\b' + nL10 + ' of ' + N + ' rows have exactly 10 in column D').test(q4) && /Matched values: "L10"/.test(q4) && !/L100|"L1"/.test(q4), 'column D, exactly 10 → ' + nL10 + ' rows (L100 and L1 are not level 10)', q4);
  ok((await shape()).rows === N && true, 'the preview changes nothing yet');
  const before2 = await page.evaluate(() => rawData.map(r => r[2]).join('|'));
  await page.click('[data-ro-top]'); await page.waitForTimeout(1500);
  const moved = await page.evaluate(() => ({ lv: rawData.map(r => r[3]), nm: rawData.map(r => r[2]), serial: rawData.map(r => r[0]) }));
  const top = moved.nm.slice(0, nL10), sortedTop = top.slice().sort((a, z) => a.localeCompare(z, undefined, { sensitivity: 'base', numeric: true }));
  ok(moved.lv.slice(0, nL10).every(v => v === 'L10') && moved.lv.slice(nL10).every(v => v !== 'L10'), 'every L10 employee is on top, nobody else is among them');
  ok(JSON.stringify(top) === JSON.stringify(sortedTop), 'and they are in alphabetical order by name', top.slice(0, 5).join(', '));
  const restBefore = before2.split('|').filter(n => !top.includes(n));
  ok(JSON.stringify(moved.nm.slice(nL10)) === JSON.stringify(restBefore), 'the others follow in their old order');
  ok(moved.serial.length === N && new Set(moved.nm).size === N, 'no employee is lost or doubled');
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }).catch(() => null), page.click('[data-ro-xls]')]);
  ok(dl && /\.xlsx$/.test(dl.suggestedFilename()), 'it can be downloaded as Excel from the same card', dl && dl.suggestedFilename());
  await page.click('[data-ro-undo]'); await page.waitForTimeout(1200);
  ok((await page.evaluate(() => rawData.map(r => r[2]).join('|'))) === before2, 'Undo brings the old order back');
  await page.click('[data-ro-only]'); await page.waitForTimeout(1200);
  ok((await shape()).rows === nL10 && await page.evaluate(() => rawData.every(r => r[3] === 'L10')), '“Keep only these” leaves just the ' + nL10 + ' L10 employees');
  const q5 = await ask('bring employees with level exactly 99 to the top in alphabetical order, column D');
  ok(/No row has exactly “99”/.test(q5), 'a level nobody has is said so, with the values that exist', q5);

  ok(errors.length === 0, 'no page errors ' + errors.join('|'));
  await browser.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})();
