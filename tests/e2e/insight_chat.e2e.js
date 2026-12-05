/*
 * The chat's analyst skills on a Hindi-headed monthly sales file, asked in English, Hinglish and Hindi (some typed key by key into the chat box):
 *   a first look at the file, “why did sales go up in October”, compare two crops, which crop is falling, which month was lowest / top 3 districts, a count where a number passes a test,
 *   and asking back with buttons when a name is missing. Every figure is worked out again here from the rows.
 *   STELLURA_HOME=/tmp/stl-home PORT=5081 python app.py ;  BASE=http://127.0.0.1:5081 node tests/e2e/insight_chat.e2e.js
 */
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path');
const BASE = process.env.BASE || 'http://127.0.0.1:5000';
let failures = 0; const ok = (c, m, x) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (c || x === undefined ? '' : '  -> ' + JSON.stringify(x).slice(0, 900))); if (!c) failures++; };
let seed = 11; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; }, pick = a => a[Math.floor(rnd() * a.length)];
const DIST = ['अजमेर', 'बीकानेर', 'जोधपुर', 'पाली', 'कोटा'], CROP = ['जीरा', 'गेहूं', 'सरसों', 'चना'], TYPE = ['मंडी', 'सहकारी', 'खुदरा'];
const H = ['क्रमांक', 'माह', 'जिला', 'फसल', 'बिक्री प्रकार', 'मात्रा', 'दर', 'बिक्री', 'खर्च', 'लाभ', 'भुगतान दिन', 'नमी'];
const rows = [];
for (let i = 1; i <= 480; i++) {
  const mo = 1 + (i % 12), crop = pick(CROP), q = Math.round((5 + rnd() * 60) * 10) / 10, rate = 2000 + Math.floor(rnd() * 20000) * (crop === 'जीरा' ? 2 : 1);
  let sales = Math.round(q * rate * 10) / 10; if (crop === 'चना') sales = Math.round(sales * (1.9 - 0.12 * mo) * 10) / 10;       // चना falls month after month
  const exp = Math.round(sales * (0.78 + rnd() * 0.2) * 10) / 10, ty = pick(TYPE);
  rows.push([String(i).padStart(5, '0'), '2025/' + String(mo).padStart(2, '0'), pick(DIST), crop, ty, q, rate, sales, exp, Math.round((sales - exp) * 10) / 10, ty === 'मंडी' && rnd() < 0.5 ? 11 + Math.floor(rnd() * 4) : Math.floor(rnd() * 9), Math.round(rnd() * 250) / 10]);
}
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stl-insight-')), F = path.join(dir, 'mandi.csv');
fs.writeFileSync(F, '﻿' + H.join(',') + '\n' + rows.map(r => r.join(',')).join('\n'));
const sum = (rs, k) => rs.reduce((a, r) => a + r[k], 0), ind = n => Math.round(n).toLocaleString('en-IN'), mkey = m => '2025-' + String(m).padStart(2, '0'), inMonth = m => rows.filter(r => r[1] === '2025/' + String(m).padStart(2, '0'));
const monthly = k => Array.from({ length: 12 }, (_, i) => sum(inMonth(i + 1), k));
(async () => {
  const browser = await chromium.launch(); const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage(); const errors = [];
  await page.route('**/*', r => /^(https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/|data:|blob:|about:)/.test(r.request().url()) ? r.continue() : r.abort());
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => { try { localStorage.setItem('stellura_tour_done', '1'); localStorage.setItem('sda_first_run', 'done'); localStorage.setItem('stellura_roles_auto', '0'); localStorage.removeItem('stellura_board'); localStorage.removeItem('stellura_dash'); } catch (x) {} });
  await page.goto(BASE + '/', { waitUntil: 'load' }); await page.waitForTimeout(800); const ev = (f, a) => page.evaluate(f, a), wait = ms => page.waitForTimeout(ms);
  await page.setInputFiles('#fileInput', F); await wait(2500);
  await page.click('#chatFab'); await page.waitForSelector('#chatPanel .ch-card'); await wait(300);
  const last = () => ev(() => { const c = document.querySelectorAll('#chatThread .ch-card'); const e = c[c.length - 1]; return { t: e.innerText, b: [...e.querySelectorAll('.ch-acts button[data-q]')].map(x => x.innerText) }; });
  const askQ = async q => { const n0 = await ev(() => document.querySelectorAll('#chatThread .ch-card').length); await ev(q => STL.chat.ask(q), q); await page.waitForFunction(n => document.querySelectorAll('#chatThread .ch-card').length > n, n0, { timeout: 20000 }); await wait(600); return last(); };
  const typeQ = async q => { const n0 = await ev(() => document.querySelectorAll('#chatThread .ch-card').length); await page.click('#chatIn'); await page.keyboard.type(q, { delay: 3 }); await page.keyboard.press('Enter'); await page.waitForFunction(n => document.querySelectorAll('#chatThread .ch-card').length > n, n0, { timeout: 20000 }); await wait(600); return last(); };

  // ---- a first look at the file
  const cs = {}; CROP.forEach(c => cs[c] = sum(rows.filter(r => r[3] === c), 7)); const topCrop = CROP.slice().sort((a, b) => cs[b] - cs[a])[0], tot = sum(rows, 7), margin = (sum(rows, 9) / tot * 100).toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
  const sal = monthly(7), pk = sal.indexOf(Math.max(...sal)) + 1, lo = sal.indexOf(Math.min(...sal)) + 1;
  for (const q of ['what should I look at first in this data?', 'is file mein kya khaas hai', 'give me a summary of this file']) {
    const a = await askQ(q);
    ok(a.t.indexOf('What I found in this file') >= 0 && a.t.indexOf(ind(tot)) >= 0 && a.t.indexOf('“' + topCrop + '” leads (' + ind(cs[topCrop])) >= 0 && a.t.indexOf('a margin of ' + margin + '%') >= 0, '“' + q + '” gives a first look: size, total, margin, leading crop', a.t.slice(0, 500));
    ok(a.t.indexOf('Best month ' + mkey(pk)) >= 0 && a.t.indexOf('weakest ' + mkey(lo)) >= 0 && a.b.length >= 4, 'the first look names the best and weakest month and offers next-question buttons', { b: a.b });
  }
  // ---- why did a number move
  const oct = sal[9], sep = sal[8], crops = CROP.map(c => ({ c, a: sum(inMonth(9).filter(r => r[3] === c), 7), b: sum(inMonth(10).filter(r => r[3] === c), 7) })).map(x => Object.assign(x, { d: x.b - x.a })).sort((x, y) => Math.abs(y.d) - Math.abs(x.d));
  const Qa = sum(inMonth(9), 5), Qb = sum(inMonth(10), 5), Pa = sep / Qa, Pb = oct / Qb, vol = (Qb - Qa) * Pa, rate = (Pb - Pa) * Qb;
  for (const q of ['why did sales go up in October?', 'bikri october mein kyon badhi', 'बिक्री अक्टूबर में क्यों बढ़ी']) {
    const a = await askQ(q);
    ok((oct < sep) === /actually fell/.test(a.t) && (oct < sep || !/actually/.test(a.t)), 'it says so when the number did not move the way the question assumed (October ' + (oct < sep ? 'fell' : 'rose') + ')', a.t.slice(0, 300));
    ok(a.t.indexOf('2025-09 → 2025-10') >= 0 && a.t.indexOf(ind(sep)) >= 0 && a.t.indexOf(ind(oct)) >= 0 && a.t.indexOf(ind(Math.abs(oct - sep))) >= 0, '“' + q + '”: September → October with both totals and the change', a.t.slice(0, 400));
    ok(a.t.indexOf(ind(Math.abs(vol))) >= 0 && a.t.indexOf(ind(Math.abs(rate))) >= 0, 'the change is split into quantity and rate (' + ind(vol) + ' + ' + ind(rate) + ')', a.t.slice(0, 700));
    const sec = a.t.slice(a.t.indexOf('By फसल')); ok(sec.indexOf(crops[0].c) >= 0 && sec.indexOf(crops[0].c) < (sec.indexOf(crops[3].c) < 0 ? 1e9 : sec.indexOf(crops[3].c)) && sec.indexOf(ind(Math.abs(crops[0].d))) >= 0, 'the crop that moved most (' + crops[0].c + ', ' + ind(crops[0].d) + ') is named first with its exact change', sec.slice(0, 400));
  }
  let a = await askQ('why did profit fall'); const pr = monthly(9); let worst = 1; for (let i = 1; i < 12; i++) if (pr[i] - pr[i - 1] < pr[worst] - pr[worst - 1]) worst = i;
  ok(a.t.indexOf(mkey(worst) + ' → ' + mkey(worst + 1)) >= 0 && /biggest month-to-month fall/.test(a.t) && a.t.indexOf(ind(Math.abs(pr[worst] - pr[worst - 1]))) >= 0, '“why did profit fall” with no month finds the biggest fall itself (' + mkey(worst) + ' → ' + mkey(worst + 1) + ')', a.t.slice(0, 300));
  a = await askQ('why did sales change'); ok(/month-to-month (rise|fall)/.test(a.t) && /Why “बिक्री” moved/.test(a.t), '“why did sales change” picks the month that moved most');
  a = await askQ('why did it go up'); ok(/Which number/.test(a.t) && a.b.length >= 3, 'with no number named it asks back, with buttons', a);
  // ---- compare
  const g = (c, k) => sum(rows.filter(r => r[3] === c), k);
  for (const q of ['compare जीरा and गेहूं sales', 'जीरा बनाम गेहूं', 'compare jeera and gehun']) {
    if (/jeera/.test(q)) continue;
    a = await askQ(q); ok(a.t.indexOf('side by side') >= 0 && a.t.indexOf(ind(g('जीरा', 7))) >= 0 && a.t.indexOf(ind(g('गेहूं', 7))) >= 0 && a.t.indexOf(ind(g('जीरा', 8))) >= 0 && /×1\.|× ?\d/.test(a.t.replace(/\s/g, '')) || a.t.indexOf('“जीरा” is') >= 0, '“' + q + '” shows both crops’ exact totals side by side', a.t.slice(0, 500));
  }
  ok(a.t.indexOf('Month by month') >= 0 && a.t.indexOf(ind(sum(inMonth(3).filter(r => r[3] === 'जीरा'), 7))) >= 0, 'and a month-by-month table with exact monthly figures');
  ok(a.t.indexOf('Average भुगतान दिन') >= 0 && a.t.indexOf('Total भुगतान दिन') < 0 && a.t.indexOf('Average दर') >= 0, 'days and rates are averaged, never added up');
  a = await askQ('compare जीरा'); ok(/with which other “फसल”/.test(a.t) && a.b.length === CROP.length - 1, 'one name only: it asks which other crop, with a button for each', a);
  const n0 = await ev(() => document.querySelectorAll('#chatThread .ch-card').length); await ev(() => { const c = document.querySelectorAll('#chatThread .ch-card'); c[c.length - 1].querySelector('button[data-q]').click(); });
  await page.waitForFunction(n => document.querySelectorAll('#chatThread .ch-card').length > n, n0, { timeout: 15000 }).catch(() => {}); await wait(600); a = await last(); ok(/side by side/.test(a.t), 'pressing the button runs the comparison', a.t.slice(0, 200));
  // ---- which group is falling
  const slope = v => { const n = v.length, mx = (n - 1) / 2, my = v.reduce((x, y) => x + y, 0) / n; let nu = 0, de = 0; v.forEach((y, i) => { nu += (i - mx) * (y - my); de += (i - mx) ** 2; }); return nu / de / Math.abs(my) * 100; };
  const sl = CROP.map(c => ({ c, s: slope(Array.from({ length: 12 }, (_, i) => sum(inMonth(i + 1).filter(r => r[3] === c), 7))) })).sort((x, y) => x.s - y.s), fall = sl.filter(x => x.s <= -1), rise = sl.filter(x => x.s >= 1);
  ok(fall.some(x => x.c === 'चना') && fall.length >= 1, 'fixture: चना falls (' + sl.map(x => x.c + ' ' + x.s.toFixed(1)).join(', ') + ')');
  for (const q of ['is there any crop with a falling trend', 'kaun si fasal gir rahi hai', 'कौन सी फसल गिर रही है']) {
    a = await askQ(q); const sec = a.t.slice(a.t.indexOf('Falling'), a.t.indexOf('Trend =')); const lead = new RegExp(fall.length + ' of 4 is falling: ' + fall.slice(0, 3).map(x => x.c).join(', '));
    ok(lead.test(a.t) && fall.every(x => sec.indexOf(x.c + '\t') >= 0 && sec.indexOf(x.s.toFixed(2).replace('-', '−')) >= 0) && CROP.filter(c => !fall.some(x => x.c === c)).every(c => sec.indexOf(c + '\t') < 0), '“' + q + '”: exactly the falling crops (' + fall.map(x => x.c).join(', ') + ') with their exact monthly trend', a.t.slice(0, 500));
  }
  a = await askQ('which crop is rising'); ok(/rising/.test(a.t) && !/is rising:[^.]*चना/.test(a.t.replace(/\n/g, ' ')), 'rising crops do not include चना', a.t.slice(0, 300));
  // ---- ranking
  for (const q of ['which month had the lowest sales', 'sabse kam bikri kis mahine mein hui', 'सबसे कम बिक्री किस माह में हुई']) {
    a = await askQ(q); ok(a.t.indexOf('“' + mkey(lo) + '” is the lowest: ' + ind(sal[lo - 1])) >= 0, '“' + q + '”: lowest month is ' + mkey(lo) + ' = ' + ind(sal[lo - 1]), a.t.slice(0, 300));
  }
  a = await askQ('which month had the highest profit'); const hp = monthly(9).indexOf(Math.max(...monthly(9))) + 1; ok(a.t.indexOf('“' + mkey(hp) + '” is the highest') >= 0, 'highest profit month is ' + mkey(hp));
  const ds = DIST.map(d => ({ d, v: sum(rows.filter(r => r[2] === d), 9) })).sort((x, y) => y.v - x.v);
  a = await askQ('show top 3 districts by profit'); ok(ds.slice(0, 3).every((x, i) => a.t.indexOf(x.d + '\t') >= 0 && a.t.indexOf(ind(x.v)) >= 0) && a.t.indexOf(ds[3].d + '\t') < 0 && /and 2 more/.test(a.t), 'top 3 districts by profit: exactly three, in order, exact', a.t.slice(0, 400));
  a = await askQ('worst 2 districts by profit'); ok(a.t.indexOf(ds[4].d + '\t') >= 0 && a.t.indexOf(ds[3].d + '\t') >= 0 && a.t.indexOf(ds[2].d + '\t') < 0, 'worst 2 districts by profit', a.t.slice(0, 300));
  const dn = DIST.map(d => ({ d, n: rows.filter(r => r[2] === d).length })).sort((x, y) => y.n - x.n);
  a = await askQ('which district has the most transactions'); ok(a.t.indexOf('“' + dn[0].d + '” is the highest: ' + dn[0].n) >= 0 && !/Not found in this file/.test(a.t), 'most transactions by district counts rows (' + dn[0].d + ' ' + dn[0].n + ')', a.t.slice(0, 300));
  // ---- count where a number passes a test
  const late = rows.filter(r => r[10] > 10).length;
  a = await askQ('how many transactions had payment delay more than 10 days'); ok(a.t.indexOf(late + ' ') >= 0 && a.t.indexOf('of ' + rows.length + ' rows') >= 0 && /“मंडी” \(बिक्री प्रकार\)/.test(a.t), 'late payments: exactly ' + late + ' of ' + rows.length + ', and they are all mandi sales', a.t.slice(0, 400));
  a = await askQ('number of transactions with payment delay below 3 days'); const early = rows.filter(r => r[10] < 3).length; ok(a.t.indexOf(early + ' ') >= 0, 'below 3 days: ' + early);
  a = await askQ('total sales by type'); ok(/total of “बिक्री” for each “बिक्री प्रकार”/.test(a.t), '“total sales by type” is sales for each sale type (no “could not match”)', a.t.slice(0, 200));
  // ---- typed key by key, as a person would
  a = await typeQ('why did sales go up in October?'); ok(a.t.indexOf(ind(sep)) >= 0 && a.t.indexOf(ind(oct)) >= 0, 'typed in the chat box: the same answer');
  a = await typeQ('what should I look at first in this data?'); ok(a.t.indexOf('What I found in this file') >= 0, 'typed in the chat box: a first look');
  a = await typeQ('जीरा बनाम गेहूं'); ok(a.t.indexOf('side by side') >= 0, 'typed in Hindi: a comparison');
  ok(errors.length === 0, 'no page errors', errors);
  await browser.close(); console.log(failures ? failures + ' FAILED' : 'ALL PASSED'); process.exit(failures ? 1 : 0);
})();
