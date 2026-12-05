/*
 * A Hindi-headed sales file with months written as 2025/01 (the "Mandi Bazaar" shape), driven only by English / Hinglish / Hindi chat:
 *   English words find Hindi columns (sales -> बिक्री, crop -> फसल, expenditure -> खर्च), months are a real timeline, a profit margin is total profit
 *   over total sales, growth compares two months, and the dashboard is built from the chat (headline numbers included).
 *   STELLURA_HOME=/tmp/stl-home PORT=5081 python app.py ;  BASE=http://127.0.0.1:5081 node tests/e2e/mandi_chat.e2e.js
 */
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path');
const BASE = process.env.BASE || 'http://127.0.0.1:5000';
let failures = 0; const ok = (c, m, x) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (c || x === undefined ? '' : '  -> ' + JSON.stringify(x).slice(0, 700))); if (!c) failures++; };
let seed = 5; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; }, pick = a => a[Math.floor(rnd() * a.length)];
const DIST = ['अजमेर', 'बीकानेर', 'जोधपुर', 'पाली'], CROP = ['जीरा', 'गेहूं', 'सरसों', 'चना'], TYPE = ['मंडी', 'सहकारी', 'खुदरा'];
const H = ['क्रमांक', 'माह', 'जिला', 'फसल', 'बिक्री प्रकार', 'मात्रा', 'दर', 'बिक्री', 'खर्च', 'लाभ', 'भुगतान दिन', 'नमी'];
const rows = [];
for (let i = 1; i <= 360; i++) {
  const mo = 1 + (i % 12), q = Math.round((5 + rnd() * 60) * 10) / 10, rate = 2000 + Math.floor(rnd() * 20000), sales = Math.round(q * rate * 10) / 10, exp = Math.round(sales * (0.78 + rnd() * 0.2) * 10) / 10;
  rows.push([String(i).padStart(5, '0'), '2025/' + String(mo).padStart(2, '0'), pick(DIST), pick(CROP), pick(TYPE), q, rate, sales, exp, Math.round((sales - exp) * 10) / 10, rnd() < 0.06 ? '' : Math.floor(rnd() * 15), Math.round(rnd() * 250) / 10]);
}
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stl-mandi-')), F = path.join(dir, 'mandi.csv');
fs.writeFileSync(F, '﻿' + H.join(',') + '\n' + rows.map(r => r.join(',')).join('\n'));
const sum = (rs, k) => rs.reduce((a, r) => a + r[k], 0), ind = n => Math.round(n).toLocaleString('en-IN');
(async () => {
  const browser = await chromium.launch(); const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage(); const errors = [];
  await page.route('**/*', r => /^(https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/|data:|blob:|about:)/.test(r.request().url()) ? r.continue() : r.abort());
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => { try { localStorage.setItem('stellura_tour_done', '1'); localStorage.setItem('sda_first_run', 'done'); localStorage.setItem('stellura_roles_auto', '0'); localStorage.removeItem('stellura_board'); localStorage.removeItem('stellura_dash'); } catch (x) {} });
  await page.goto(BASE + '/', { waitUntil: 'load' }); await page.waitForTimeout(800); const ev = (f, a) => page.evaluate(f, a), wait = ms => page.waitForTimeout(ms);
  await page.setInputFiles('#fileInput', F); await wait(2500);
  await page.click('#chatFab'); await page.waitForSelector('#chatPanel .ch-card'); await wait(300);
  const askQ = async q => { const n0 = await ev(() => document.querySelectorAll('#chatThread .ch-card').length); await ev(q => STL.chat.ask(q), q); await page.waitForFunction(n => document.querySelectorAll('#chatThread .ch-card').length > n, n0, { timeout: 20000 }); await wait(700); return ev(() => { const c = document.querySelectorAll('#chatThread .ch-card'), k = c[c.length - 1]; return { t: k.innerText, canvas: !!k.querySelector('canvas') }; }); };

  // ---- months are a timeline
  ok(await ev(() => !!STL.charts.profile(headers, rawData, rawData.map((_, i) => i))[1].date), '“2025/01” style months are read as a date column');
  let a = await askQ('total profit by month'); const months = [...new Set(rows.map(r => r[1]))].sort();
  ok(/how the total “लाभ” moves over “माह”/.test(a.t) && (tb => months.every((m, i) => i === 0 || tb.indexOf(m.replace('/', '-')) > tb.indexOf(months[i - 1].replace('/', '-'))))(a.t.slice(a.t.indexOf('माह\tTotal'))), 'profit by month is a trend in calendar order', a.t.slice(0, 300));
  ok(months.every(m => { const mm = m.replace('/', '-'); const t = ind(sum(rows.filter(r => r[1] === m), 9)); return a.t.indexOf(mm) >= 0 && a.t.indexOf(t) >= 0; }), 'every month total equals an independent sum');

  // ---- English words find the Hindi columns
  a = await askQ('show total sales by crop'); const sc = {}; CROP.forEach(c => sc[c] = sum(rows.filter(r => r[3] === c), 7));
  ok(/for each “फसल”\./.test(a.t) && !/बिक्री प्रकार/.test(a.t.split('\n')[2] || '') && CROP.every(c => a.t.indexOf(ind(sc[c])) >= 0), '“sales by crop” groups by फसल only and every crop total is exact', a.t.slice(0, 300));
  a = await askQ('total expenditure by district'); const ed = {}; DIST.forEach(d => ed[d] = sum(rows.filter(r => r[2] === d), 8));
  ok(/total of “खर्च” for each “जिला”/.test(a.t) && DIST.every(d => a.t.indexOf(ind(ed[d])) >= 0) && !/Not found in this file/.test(a.t), '“expenditure by district” finds खर्च and जिला, with no “not found” warning', a.t.slice(0, 300));
  a = await askQ('average payment days by sale type'); const pd = rows.filter(r => r[10] !== '' && r[4] === 'मंडी').map(r => r[10]);
  ok(/average of “भुगतान दिन” for each “बिक्री प्रकार”/.test(a.t) && a.t.indexOf((Math.round(pd.reduce((x, y) => x + y, 0) / pd.length * 100) / 100).toFixed(2).replace(/0$/, '').replace(/\.$/, '')) >= 0, 'average payment days by sale type is exact (blank cells left out)', a.t.slice(0, 300));
  a = await askQ('total sales by sale type'); ok(/total of “बिक्री” for each “बिक्री प्रकार”/.test(a.t), '“sales by sale type” still means the बिक्री प्रकार column', a.t.slice(0, 200));
  a = await askQ('kul munafa fasal ke hisab se'); ok(/total of “लाभ” for each “फसल”/.test(a.t) && !/Not found in this file/.test(a.t), 'Hinglish “kul munafa fasal ke hisab se” works', a.t.slice(0, 250));

  // ---- Hindi and Hinglish “by month”
  for (const q of ['माह के अनुसार कुल बिक्री', 'maah ke hisab se kul bikri']) { a = await askQ(q); ok(/how the total “बिक्री” moves over “माह”/.test(a.t) && a.t.indexOf(ind(sum(rows.filter(r => r[1] === '2025/05'), 7))) >= 0, '“' + q + '” is a month-by-month trend', a.t.slice(0, 200)); }

  // ---- profit margin and growth
  const margin = sum(rows, 9) / sum(rows, 7) * 100, f2 = x => (Math.round(Math.abs(x) * 100) / 100).toFixed(2);
  a = await askQ('what is the profit margin');
  ok(a.t.indexOf(f2(margin) + '%') >= 0 && /total “लाभ” divided by total “बिक्री”/i.test(a.t), 'profit margin = total profit ÷ total sales = ' + f2(margin) + '%', a.t.slice(0, 250));
  a = await askQ('profit margin by crop');
  ok(CROP.every(c => a.t.indexOf(f2(sum(rows.filter(r => r[3] === c), 9) / sum(rows.filter(r => r[3] === c), 7) * 100) + '%') >= 0), 'profit margin by crop lists every crop with its own margin', a.t.slice(0, 400));
  a = await askQ('profit margin for जीरा'); const jr = rows.filter(r => r[3] === 'जीरा');
  ok(a.t.indexOf(f2(sum(jr, 9) / sum(jr, 7) * 100) + '%') >= 0 && a.t.indexOf(jr.length + ' rows') >= 0, 'margin for one crop uses only that crop’s rows', a.t.slice(0, 300));
  a = await askQ('kul munafa ka kul bikri se pratishat'); ok(a.t.indexOf(f2(margin) + '%') >= 0, 'Hinglish “… ka … se pratishat” is the same ratio');
  const m1 = sum(rows.filter(r => r[1] === '2025/01'), 7), m12 = sum(rows.filter(r => r[1] === '2025/12'), 7), g = (m12 / m1 - 1) * 100;
  a = await askQ('sales growth from January to December'); ok(a.t.indexOf((g >= 0 ? '+' : '−') + f2(g) + '%') >= 0 && /2025-01/.test(a.t) && /2025-12/.test(a.t), 'growth January → December = ' + g.toFixed(2) + '%', a.t.slice(0, 300));
  a = await askQ('बिक्री वृद्धि जनवरी से दिसंबर'); ok(a.t.indexOf((g >= 0 ? '+' : '−') + f2(g) + '%') >= 0, 'the same in Hindi');
  const m3 = sum(rows.filter(r => r[1] === '2025/03'), 7), m9 = sum(rows.filter(r => r[1] === '2025/09'), 7), g2 = (m9 / m3 - 1) * 100;
  a = await askQ('growth in sales from March to September'); ok(a.t.indexOf((g2 >= 0 ? '+' : '−') + f2(g2) + '%') >= 0 && /2025-03/.test(a.t) && /2025-09/.test(a.t), 'two named months are compared (March → September)', a.t.slice(0, 250));

  // ---- the dashboard, built by chat
  for (const q of ['call the dashboard Mandi test', 'add total quantity as a headline number', 'add total sales as a headline number', 'add profit margin as a headline number', 'add sales growth from January to December as a headline number', 'add average payment days as a headline number', 'remove the Rows headline number', 'kul munafa ko headline mein jodo', 'औसत भुगतान दिन को मुख्य संख्या में जोड़ो']) await askQ(q);
  await askQ('make a dashboard with total sales and total profit by month, total sales by crop, total sales by district');
  ok(await ev(() => STL.dashboard.count()) === 4, 'a list with “total sales and total profit by month” makes four charts', await ev(() => STL.dashboard.titles()));
  ok(await ev(() => STL.dashboard.titles().join('|')) === 'Total sales by month|Total profit by month|Total sales by crop|Total sales by district', 'the first piece took the “by month” of the second', await ev(() => STL.dashboard.titles()));
  await ev(() => STL.dashboard.open()); await wait(2500);
  const k = await ev(() => [...document.querySelectorAll('.dash-kpi')].map(e => e.innerText.replace(/\s+/g, ' ')).join(' | ')), kd = await ev(() => document.querySelector('.dash-kpis, #dashKpis') ? document.querySelector('.dash-kpis, #dashKpis').innerText.replace(/\s+/g, ' ') : '');
  const kt = k || kd;
  ok(/कुल मात्रा/.test(kt) && /कुल बिक्री/.test(kt) && /औसत भुगतान दिन/.test(kt), 'headline numbers carry Hindi names for Hindi columns', kt);
  ok(/कुल लाभ(?! मार्जिन)/.test(kt) && (kt.match(/औसत भुगतान दिन/g) || []).length === 2, 'Hinglish “kul munafa ko headline mein jodo” and Hindi “… मुख्य संख्या में जोड़ो” each add a tile (sum / average)', kt);
  ok(!/Rows|पंक्तियाँ/.test(kt), 'the Rows headline number was removed', kt);
  ok(kt.indexOf(f2(margin) + '%') >= 0, 'the margin headline number is ' + f2(margin) + '%', kt);
  ok(kt.indexOf((g >= 0 ? '+' : '−') + f2(g) + '%') >= 0 && /2025-01 → 2025-12/.test(kt), 'the growth headline number is ' + g.toFixed(2) + '% and names its two months', kt);
  const cr = sum(rows, 7) / 1e7; ok(kt.indexOf(cr.toFixed(2) + ' Cr') >= 0, 'a crore keeps two decimals (' + cr.toFixed(2) + ' Cr), not a rounded 2 Cr', kt);
  ok(errors.length === 0, 'no page errors', errors);
  await browser.close(); console.log(failures ? failures + ' FAILED' : 'ALL PASSED'); process.exit(failures ? 1 : 0);
})();
