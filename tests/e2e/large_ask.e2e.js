/*
 * Accuracy on a staff list (made-up rows): the same file is opened normally and in Large File mode and asked questions whose right answer is worked out here in
 * plain JavaScript — highest / lowest pay, a count with a value AND a number test, years of joining, average by group, male vs female average.
 * Each answer must contain the exact figure; a wrong figure fails (a refusal is not a pass either).
 *   STELLURA_HOME=/tmp/stl-home PORT=5094 python app.py ;  BASE=http://127.0.0.1:5094 node tests/e2e/large_ask.e2e.js
 */
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path');
const BASE = process.env.BASE || 'http://127.0.0.1:5000';
const H = ['Emp ID', 'Name', 'Gender', 'Designation', 'Pay Level', 'District', 'Department', 'Joining Date', 'Basic Pay', 'Status'];
const DIST = ['Jaipur', 'Kota', 'Pali', 'Sikar', 'Alwar', 'Ajmer'], DES = ['Constable', 'Inspector', 'Clerk', 'Head Constable'], LVL = ['L5', 'L6', 'L7', 'L10', 'L11'];
const rows = Array.from({ length: 6000 }, (_, i) => ['RJ' + String(i + 1).padStart(7, '0'), 'Employee ' + (i + 1), i % 5 === 0 ? 'Female' : 'Male', DES[i % 4], LVL[(i * 7) % 5], DIST[(i * 13) % 6], ['Accounts', 'Admin', 'Field'][i % 3],
  (1995 + (i * 11) % 30) + '-' + String(1 + (i % 12)).padStart(2, '0') + '-' + String(1 + (i % 27)).padStart(2, '0'), String(20000 + (i * 37) % 90000 + (i % 7) * 13), 'Active']);
const pay = r => +r[8], yr = r => +r[7].slice(0, 4), avg = a => a.reduce((s, x) => s + x, 0) / a.length;
const P = rows.map(pay), F = rows.filter(r => r[2] === 'Female'), M = rows.filter(r => r[2] === 'Male');
const byD = {}; rows.forEach(r => (byD[r[5]] = byD[r[5]] || []).push(pay(r)));
const Q = [
  ['what is the highest basic pay', { ints: [Math.max(...P)] }],
  ['what is the lowest basic pay', { ints: [Math.min(...P)] }],
  ['how many female employees have basic pay more than 40000', { ints: [F.filter(r => pay(r) > 40000).length] }],
  ['how many employees earn less than 20000', { ints: [P.filter(x => x < 20000).length] }],
  ['which district has the fewest employees', { ints: [Math.min(...DIST.map(d => byD[d].length))] }],
  ['how many people get more than 1 lakh', { ints: [P.filter(x => x > 100000).length] }],
  ['how many employees have basic pay between 30000 and 40000', { ints: [P.filter(x => x >= 30000 && x <= 40000).length] }],
  ['how many people draw salary above the average', { ints: [P.filter(x => x > avg(P)).length] }],
  ['top 3 designations by number of employees', { ints: Object.values(rows.reduce((m, r) => (m[r[3]] = (m[r[3]] || 0) + 1, m), {})).sort((a, b) => b - a).slice(0, 3) }],
  ['is there any pay difference between male and female employees', { nums: [avg(M.map(pay)), avg(F.map(pay))] }],
  ['how many female employees in Jaipur', { ints: [F.filter(r => r[5] === 'Jaipur').length] }],
  ['tell me the headcount of Kota', { ints: [rows.filter(r => r[5] === 'Kota').length] }],      // must not carry “female” or “Jaipur” over from the question before
  ['give me the gender split', { ints: [F.length, M.length] }],
  ['which place has least staff', { ints: [Math.min(...DIST.map(d => byD[d].length))], words: [DIST.slice().sort((a, b) => byD[a].length - byD[b].length)[0]] }],
  ['how many employees have the same basic pay as employee RJ0000500', { ints: [rows.filter(r => r[8] === rows[499][8]).length] }],
  ['which designation has more than 1400 employees', { words: DES.filter(d => rows.filter(r => r[3] === d).length > 1400) }],
  ['how many districts have fewer than 1000 employees', { ints: [DIST.filter(d => byD[d].length < 1000).length] }],
  ['districts with average basic pay above ' + Math.round(avg(P)), { words: DIST.filter(d => avg(byD[d]) > Math.round(avg(P))) }],
  ['what is the pay range', { ints: [Math.min(...P), Math.max(...P)] }],
  ['who has the highest basic pay', { ints: [Math.max(...P)], words: [rows.find(r => pay(r) === Math.max(...P))[1]] }],
  ['how many joined in 2010', { ints: [rows.filter(r => yr(r) === 2010).length] }],
  ['how many employees joined after 2015', { ints: [rows.filter(r => yr(r) > 2015).length] }],
  ['how many employees joined before 2005', { ints: [rows.filter(r => yr(r) < 2005).length] }],
  ['average basic pay by district', { nums: DIST.map(d => avg(byD[d])) }],
  ['compare male and female average basic pay', { nums: [avg(M.map(pay)), avg(F.map(pay))] }],
  // inclusive limits, "A or B" lists, "neither … nor", year ranges, and filters on range / extreme questions
  ['how many employees have basic pay at least 60000', { ints: [P.filter(x => x >= 60000).length] }],
  ['how many employees have basic pay up to 30000', { ints: [P.filter(x => x <= 30000).length] }],
  ['how many employees are in Pay Level L5 or L6', { ints: [rows.filter(r => r[4] === 'L5' || r[4] === 'L6').length] }],
  ['how many employees are in Jaipur and Kota', { ints: [rows.filter(r => r[5] === 'Jaipur' || r[5] === 'Kota').length] }],
  ['how many employees are neither in Jaipur nor Kota', { ints: [rows.filter(r => r[5] !== 'Jaipur' && r[5] !== 'Kota').length] }],
  ['how many employees joined in 2010 or later', { ints: [rows.filter(r => yr(r) >= 2010).length] }],
  ['how many employees joined between 2008 and 2012', { ints: [rows.filter(r => yr(r) >= 2008 && yr(r) <= 2012).length] }],
  ['what is the pay range of constables', { ints: [Math.min(...rows.filter(r => r[3] === 'Constable').map(pay)), Math.max(...rows.filter(r => r[3] === 'Constable').map(pay))] }],
  ['highest basic pay in Kota', { ints: [Math.max(...byD.Kota)] }],
  ['how many columns are there', { ints: [H.length] }]
];
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stl-lask-')), FILE = path.join(dir, 'staff.csv'); fs.writeFileSync(FILE, '﻿' + H.join(',') + '\n' + rows.map(r => r.join(',')).join('\n'));
let fails = 0; const ok = (c, m, x) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (c || x === undefined ? '' : '  -> ' + String(x).slice(0, 500))); if (!c) fails++; };
const numsIn = t => (t.replace(/(?<=\d),(?=\d)/g, '').match(/\d+(?:\.\d+)?/g) || []).map(Number);
async function session(browser, big) {
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage(); const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => { try { localStorage.setItem('stellura_tour_done', '1'); localStorage.setItem('sda_first_run', 'done'); localStorage.setItem('stellura_roles_auto', '0'); } catch (x) {} });
  await page.goto(BASE + '/', { waitUntil: 'load' }); await page.waitForTimeout(800); await page.evaluate(() => { try { _ddSkipTour(); } catch (e) {} });
  if (big) { const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.evaluate(() => BIG.pickFile())]); await fc.setFiles(FILE); await page.waitForFunction(() => BIG.active && BIG.ds && BIG.total > 0, null, { timeout: 60000 }); await page.waitForTimeout(1500); }
  else { await page.setInputFiles('#fileInput', FILE); await page.waitForTimeout(2500); }
  await page.evaluate(() => STL.openChat()); await page.waitForSelector('#chatPanel .ch-card'); await page.waitForTimeout(500);
  const out = [];
  for (const [q] of Q) {
    const n0 = await page.evaluate(() => document.querySelectorAll('#chatThread .ch-card').length);
    await page.click('#chatIn'); await page.keyboard.type(q, { delay: 2 }); await page.keyboard.press('Enter');
    await page.waitForFunction(n => document.querySelectorAll('#chatThread .ch-card').length > n, n0, { timeout: 30000 }).catch(() => {}); await page.waitForTimeout(1500);
    out.push(await page.evaluate(() => { const c = document.querySelectorAll('#chatThread .ch-card'); return c[c.length - 1].innerText.replace(/\s+/g, ' '); }));
  }
  return { out, errors, isBig: await page.evaluate(() => !!(window.BIG && BIG.active)) };
}
(async () => {
  const browser = await chromium.launch(); const a = await session(browser, false), b = await session(browser, true);
  ok(!a.isBig && b.isBig, 'one run is a normal file and the other is in Large File mode');
  [['normal file', a], ['Large File', b]].forEach(([label, s]) => Q.forEach(([q, want], i) => {
    const t = s.out[i], ns = numsIn(t), miss = [];
    (want.ints || []).forEach(v => { if (!ns.includes(v)) miss.push('int ' + v); });
    (want.words || []).forEach(w => { if (!t.toLowerCase().includes(String(w).toLowerCase())) miss.push('word ' + w); });
    (want.nums || []).forEach(v => { if (!ns.some(x => Math.abs(x - v) <= Math.abs(v) * 0.0005 + 0.006)) miss.push('num ' + v.toFixed(2)); });
    ok(!miss.length, label + ': “' + q + '”', 'missing ' + miss.join(', ') + ' in: ' + t.slice(0, 300));
  }));
  ok(a.errors.length + b.errors.length === 0, 'no page errors ' + a.errors.concat(b.errors).join('|'));
  await browser.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})();
