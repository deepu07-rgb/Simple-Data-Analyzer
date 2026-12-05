/*
 * Real-file regression for the "Mandi Bazaar" DevLys workbook (Mandi_Bazaat_Data.xlsx): old-font Hindi headers + cells, months written 2025/01.
 * The file is not in the repository (it is the office's own data and this repository is public); without it this script says SKIP and exits 0.
 *   REAL_DIR=<folder holding Mandi_Bazaat_Data.xlsx> BASE=http://127.0.0.1:5000 node tests/real_files/mandi.real.js
 * It checks the eight figures worked out independently from the file, once as exact answers in the chat and once as headline tiles of a dashboard built from chat messages.
 */
const { chromium } = require('playwright'); const fs = require('fs');
const d = process.env.REAL_DIR; if (!d) { console.log('SKIP: set REAL_DIR to the folder with Mandi_Bazaat_Data.xlsx'); process.exit(0); }
const f = fs.existsSync(d) && fs.readdirSync(d).find(x => /Mandi_Baz+a+t_Data\.xlsx$/i.test(x)); if (!f) { console.log('SKIP: Mandi_Bazaat_Data.xlsx not found in ' + d); process.exit(0); }
const FILE = d.replace(/\/$/, '') + '/' + f, BASE = process.env.BASE || 'http://127.0.0.1:5000';
let failures = 0; const ok = (c, m, x) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (c || x === undefined ? '' : '  -> ' + JSON.stringify(x).slice(0, 600))); if (!c) failures++; };
(async () => {
  const b = await chromium.launch(), page = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage(), errs = [];
  page.on('pageerror', e => errs.push(e.message));
  await page.addInitScript(() => { try { localStorage.setItem('stellura_tour_done', '1'); localStorage.setItem('sda_first_run', 'done'); localStorage.setItem('stellura_roles_auto', '0'); localStorage.removeItem('stellura_board'); localStorage.removeItem('stellura_dash'); } catch (e) {} });
  await page.goto(BASE + '/', { waitUntil: 'load' }); const ev = (fn, a) => page.evaluate(fn, a), wait = ms => page.waitForTimeout(ms); await wait(900);
  await page.setInputFiles('#fileInput', FILE); await wait(2500);
  // old-font text: one click converts it
  await page.click('.ff-toast .ff-fix'); await wait(500); await page.click('#ffGo'); await wait(800); await page.click('#ffClose'); await wait(300);
  const H = await ev(() => headers.slice()), n = await ev(() => rawData.length);
  ok(n === 1250 && H.length === 12 && /[ऀ-ॿ]/.test(H.join('')), 'opens with 1,250 rows and 12 columns, headers converted to Hindi', { n, H });
  ok(await ev(() => !!STL.charts.profile(headers, rawData, rawData.map((_, i) => i))[1].date), 'the 2025/MM month column is read as a date');
  await page.click('#chatFab'); await page.waitForSelector('#chatPanel .ch-card'); await wait(300);
  const ask = async q => { const k = await ev(() => document.querySelectorAll('#chatThread .ch-card').length); await ev(q => STL.chat.ask(q), q); await page.waitForFunction(k => document.querySelectorAll('#chatThread .ch-card').length > k, k, { timeout: 20000 }).catch(() => {}); await wait(700); return ev(() => { const c = document.querySelectorAll('#chatThread .ch-card'); return c[c.length - 1].innerText; }); };
  // ---- exact figures in the chat (Indian digit grouping)
  const has = (t, ...xs) => xs.every(x => t.indexOf(x) >= 0);
  let t = await ask('total quantity');             ok(has(t, '27,291'), 'total quantity = 27,290.5 (the chat card rounds to 27,291; the dashboard tile below shows 27,290.5)', t.slice(0, 250));
  t = await ask('total sales');                    ok(has(t, '22,02,05,286'), 'total sales = ₹22,02,05,286.40', t.slice(0, 250));
  t = await ask('total expenditure');              ok(has(t, '18,21,19,599'), 'total expenditure = ₹18,21,19,598.60 (card rounds to 18,21,19,599)', t.slice(0, 250));
  t = await ask('total profit');                   ok(has(t, '3,80,85,687') || has(t, '3,80,85,688'), 'total profit = ₹3,80,85,687.80', t.slice(0, 250));
  t = await ask('average sales');                  ok(has(t, '1,76,164'), 'average sale per transaction = ₹1,76,164.23', t.slice(0, 250));
  t = await ask('average payment days');           ok(has(t, '6.67') || has(t, '6.68'), 'average payment delay = 6.678892 days', t.slice(0, 250));
  t = await ask('what is the profit margin');      ok(has(t, '17.30%'), 'overall profit margin = 17.2955%', t.slice(0, 250));
  t = await ask('sales growth from January to December'); ok(has(t, '68.04%'), 'January-to-December sales growth = 68.0427%', t.slice(0, 250));
  t = await ask('total sales by month');           ok(has(t, '2025-01', '2025-12', '1,41,21,742', '2,37,30,561'), 'sales by month is a calendar-ordered timeline (Jan 1,41,21,742 → Dec 2,37,30,561)', t.slice(0, 300));
  // ---- the dashboard, only from chat messages
  for (const q of ['add total quantity as a headline number', 'add total sales as a headline number', 'कुल खर्च को headline number में जोड़ो', 'kul munafa ko headline mein jodo', 'add average sales as a headline number',
    'औसत भुगतान दिन को मुख्य संख्या में जोड़ो', 'add profit margin as a headline number', 'add sales growth from January to December as a headline number', 'remove the Rows headline number',
    'make a dashboard with total sales and total profit by month, total sales by crop, total sales by district'])
    await ask(q);
  await ev(() => STL.dashboard.open()); await wait(2000);
  const dash = await ev(() => document.getElementById('dashDialog').innerText);
  for (const [w, label] of [['27,290.5', 'quantity'], ['22.02 Cr', 'sales'], ['18.21 Cr', 'expenditure'], ['3.81 Cr', 'profit'], ['1.76 L', 'average sale'], ['6.68', 'payment delay'], ['17.30%', 'margin'], ['+68.04%', 'growth']])
    ok(dash.indexOf(w) >= 0, 'dashboard headline tile for ' + label + ' shows ' + w, dash.slice(0, 400));
  ok(await ev(() => STL.dashboard.count()) === 4, 'four charts were added from the one “make a dashboard with …” message');
  ok(errs.length === 0, 'no page errors', errs);
  await b.close(); console.log(failures ? failures + ' FAILED' : 'ALL PASSED'); process.exit(failures ? 1 : 0);
})();
