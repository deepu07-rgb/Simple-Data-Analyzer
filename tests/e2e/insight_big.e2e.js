/*
 * The analyst answers (first look, why, compare, rising / falling, rank, count, margin, growth) on a LARGE FILE must give the same answer as on a
 * normal file: the same 6,000-row file is asked the same questions twice, once opened normally (rows in the browser) and once in Large File mode
 * (rows stay in the engine, which adds up every row), and the two answers are compared word for word.
 *   STELLURA_HOME=/tmp/stl-home PORT=5083 python app.py ;  BASE=http://127.0.0.1:5083 node tests/e2e/insight_big.e2e.js
 */
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path');
const BASE = process.env.BASE || 'http://127.0.0.1:5000';
const H = ['क्रमांक', 'माह', 'जिला', 'फसल', 'बिक्री प्रकार', 'मात्रा', 'दर', 'बिक्री', 'खर्च', 'लाभ', 'भुगतान दिन', 'नमी'];
const DIST = ['अजमेर', 'बीकानेर', 'जोधपुर', 'पाली', 'जयपुर'], CROP = ['जीरा', 'गेहूं', 'सरसों', 'चना'], TYPE = ['मंडी', 'सहकारी', 'खुदरा'];
let seed = 11; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; }, pick = a => a[Math.floor(rnd() * a.length)];
const rows = []; for (let i = 1; i <= 6000; i++) { const mo = 1 + (i % 12), q = Math.round((5 + rnd() * 60) * 10) / 10, rate = 2000 + Math.floor(rnd() * 20000), s = Math.round(q * rate * 10) / 10, e = Math.round(s * (0.78 + rnd() * 0.2) * 10) / 10;
  rows.push([String(i).padStart(5, '0'), '2025-' + String(mo).padStart(2, '0') + '-' + String(1 + i % 28).padStart(2, '0'), pick(DIST), pick(CROP), pick(TYPE), q, rate, s, e, Math.round((s - e) * 10) / 10, Math.floor(rnd() * 15), Math.round(rnd() * 250) / 10]); }
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stl-big-')), F = path.join(dir, 'mandi.csv'); fs.writeFileSync(F, '﻿' + H.join(',') + '\n' + rows.map(r => r.join(',')).join('\n'));
const QS = ['what should I look at first', 'why did बिक्री go up in October', 'why did बिक्री drop in March', 'compare जीरा and गेहूं', 'is any फसल falling month by month', 'which month had the lowest बिक्री', 'top 3 जिला by लाभ',
  'how many transactions had भुगतान दिन more than 10 days', 'लाभ margin by फसल', 'बिक्री growth from January to December', 'which जिला has the most transactions', 'लाभ margin'];
let fails = 0; const ok = (c, m, x) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (c || x === undefined ? '' : '  -> ' + x)); if (!c) fails++; };
const norm = t => t.replace(/\s+/g, ' ').replace(/⬇ Download/g, '').trim();
async function session(browser, big) {
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage(); const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => { try { localStorage.setItem('stellura_tour_done', '1'); localStorage.setItem('sda_first_run', 'done'); localStorage.setItem('stellura_roles_auto', '0'); } catch (x) {} });
  await page.goto(BASE + '/', { waitUntil: 'load' }); await page.waitForTimeout(800); await page.evaluate(() => { try { _ddSkipTour(); } catch (e) {} });
  if (big) { const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.evaluate(() => BIG.pickFile())]); await fc.setFiles(F); await page.waitForFunction(() => BIG.active && BIG.ds && BIG.total > 0, null, { timeout: 60000 }); await page.waitForTimeout(1500); }
  else { await page.setInputFiles('#fileInput', F); await page.waitForTimeout(2500); }
  await page.evaluate(() => STL.openChat()); await page.waitForSelector('#chatPanel .ch-card'); await page.waitForFunction(() => STL.chat.ctx || true); await page.waitForTimeout(500);
  const out = [];
  for (const q of QS) {
    const n0 = await page.evaluate(() => document.querySelectorAll('#chatThread .ch-card').length);
    await page.click('#chatIn'); await page.keyboard.type(q, { delay: 2 }); await page.keyboard.press('Enter');
    await page.waitForFunction(n => document.querySelectorAll('#chatThread .ch-card').length > n, n0, { timeout: 30000 }).catch(() => {}); await page.waitForTimeout(1500);
    out.push(await page.evaluate(() => { const c = document.querySelectorAll('#chatThread .ch-card'); return c[c.length - 1].innerText; }));
  }
  const isBig = await page.evaluate(() => !!(window.BIG && BIG.active)); return { out, errors, isBig };
}
(async () => {
  const browser = await chromium.launch(); const a = await session(browser, false), b = await session(browser, true);
  ok(!a.isBig && b.isBig, 'one run is a normal file and the other is in Large File mode');
  QS.forEach((q, i) => {
    const x = norm(a.out[i]), y = norm(b.out[i]);
    ok(!/Sorry|could not match/i.test(y) && y.length > 40, 'Large File answers “' + q + '”', y.slice(0, 160));
    ok(x === y, '… and it is the same answer as the normal file', 'normal: ' + x.slice(0, 400) + '\n      large:  ' + y.slice(0, 400));
  });
  ok(a.errors.length + b.errors.length === 0, 'no page errors ' + a.errors.concat(b.errors).join('|'));
  await browser.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})();
