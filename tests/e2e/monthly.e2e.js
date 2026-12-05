/*
 * Monthly report: pick a month and get a one-page A4 PDF (records, total, change from last month, one chart, table, sentences),
 * in English or Hindi. Works on a Hindi file, a Kruti Dev file, and says plainly what is missing when there are no dates.
 *   STELLURA_HOME=/tmp/stl-home PORT=5080 python app.py ;  BASE=http://127.0.0.1:5080 node tests/e2e/monthly.e2e.js
 */
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path');
const { sandbox } = require('../unit/load');
const L = sandbox([]).STL.legacy;
const BASE = process.env.BASE || 'http://127.0.0.1:5000';
let failures = 0; const ok = (c, m, x) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (c || x === undefined ? '' : '  -> ' + JSON.stringify(x).slice(0, 400))); if (!c) failures++; };
const D = ['जयपुर', 'जोधपुर', 'कोटा', 'अजमेर', 'सीकर', 'अलवर', 'उदयपुर', 'बीकानेर', 'भरतपुर', 'पाली', 'टोंक'];
let seed = 5; const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
const rows = []; let n = 1; for (const [m, cnt] of [[1, 120], [2, 140], [3, 180]]) for (let i = 0; i < cnt; i++) rows.push([n++, `${String(1 + Math.floor(rnd() * 28)).padStart(2, '0')}/${String(m).padStart(2, '0')}/2025`, D[Math.floor(rnd() * rnd() * 11)], Math.round(500 + rnd() * 9000)]);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stl-mr-')), H = ['क्रम', 'दिनांक', 'जिला', 'राशि'];
const csv = (name, f, head = H) => { const p = path.join(dir, name); fs.writeFileSync(p, '﻿' + [head.map(f).join(',')].concat(rows.map(r => r.map((c, i) => i === 2 ? f(c) : c).join(','))).join('\r\n')); return p; };
const HIN = csv('fees.csv', x => x), KRU = csv('fees_kruti.csv', x => /[ऀ-ॿ]/.test(x) ? L.fromUnicode(x) : x), NODATE = path.join(dir, 'nodate.csv');
fs.writeFileSync(NODATE, 'जिला,राशि\n' + rows.map(r => r[2] + ',' + r[3]).join('\n'));
const mar = rows.filter(r => r[1].endsWith('/03/2025')), feb = rows.filter(r => r[1].endsWith('/02/2025')), sum = a => a.reduce((t, r) => t + r[3], 0);
(async () => {
  const browser = await chromium.launch(); const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 }, acceptDownloads: true }); const page = await ctx.newPage(); const errors = [];
  await page.route('**/*', r => /^(https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/|data:|blob:|about:)/.test(r.request().url()) ? r.continue() : r.abort());
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => { try { localStorage.setItem('stellura_tour_done', '1'); localStorage.setItem('sda_first_run', 'done'); localStorage.setItem('stellura_roles_auto', '0'); } catch (e) {} });
  await page.goto(BASE + '/', { waitUntil: 'load' }); await page.waitForTimeout(800);
  const ev = (f, a) => page.evaluate(f, a), wait = ms => page.waitForTimeout(ms);
  const load = async f => { await ev(() => { document.querySelectorAll('.toast').forEach(t => t.remove()); const d = document.getElementById('mrDialog'); if (d) d.remove(); }); await page.setInputFiles('#fileInput', f); await wait(2500); };
  const openMr = async () => { await ev(() => STL.openMonthly()); };
  const sel = id => ev(i => { const e = document.getElementById(i); return e ? { v: e.value, opts: [...e.options].map(o => o.textContent) } : null; }, id);

  // ---------- doors in (before any file)
  ok(await ev(() => !!([...document.querySelectorAll('.stl-tile b')].find(b => /Monthly report/.test(b.textContent)))), 'the home screen has a Monthly report tile');
  ok(await ev(() => STL.actions.some(a => /Monthly report/.test(a.en))), 'it can be found with Ctrl+K');
  await openMr(); await wait(300);
  ok(await ev(() => /Open this month.s file first/.test(document.getElementById('mrDialog').innerText)), 'with no file open it asks for one (and offers to open it)');
  await page.click('#mrX'); await wait(200);

  // ---------- a Hindi office file
  await load(HIN); await openMr(); await page.waitForSelector('#mrImg', { timeout: 20000 });
  const dc = await sel('mrDc'), mo = await sel('mrMonth'), fg = await sel('mrFig'), gp = await sel('mrGrp');
  ok(dc.opts[0] === 'दिनांक', 'the date column is found by itself', dc);
  ok(mo.opts.length === 3 && /March 2025 — 180/.test(mo.opts[0]) && /January 2025 — 120/.test(mo.opts[2]), 'three months are listed, latest first, with their record counts', mo.opts);
  ok(/राशि/.test(fg.opts[0]) && /^Total of/.test(fg.opts[0]), 'the amount column is the figure to add up', fg.opts);
  ok(gp.opts[0] === 'जिला' && gp.opts.includes('Day of the month'), 'the district is the grouping; day of the month is also offered', gp.opts);
  const dim = await ev(() => new Promise(r => { const i = document.getElementById('mrImg'); const t = new Image(); t.onload = () => r([t.naturalWidth, t.naturalHeight]); t.src = i.src; }));
  ok(dim[0] === 1240 && dim[1] === 1754, 'the page is A4 portrait (1240 x 1754)', dim);
  const src1 = await ev(() => document.getElementById('mrImg').src);
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#mrPdf')]); const f1 = path.join(dir, 'out.pdf'); await dl.saveAs(f1); const pdf = fs.readFileSync(f1);
  ok(pdf.slice(0, 5).toString() === '%PDF-' && pdf.length > 20000, 'Download PDF gives a real PDF file', pdf.length);
  ok(/\/Count 1\b/.test(pdf.toString('latin1')) && /\/MediaBox \[ ?0 0 595/.test(pdf.toString('latin1')), 'it is one A4 page', pdf.toString('latin1').match(/\/MediaBox[^\]]*\]/));
  ok(/^Monthly-report-2025-03/.test(dl.suggestedFilename()), 'the file name carries the month', dl.suggestedFilename());
  // the figures on the page are the right ones: compute with the same module the page uses
  const res = await ev(() => { const dcs = STL.monthly.dateColumns(headers, rawData)[0]; return STL.monthly.compute(headers, rawData, { dateCol: dcs.ci, dayFirst: dcs.dayFirst, month: '2025-03', measure: { ci: 3, fn: 'sum' }, group: 2 }); });
  ok(res.rows === mar.length && res.total === sum(mar) && res.prevTotal === sum(feb), 'the March total and the February total match the file', [res.rows, res.total, res.prevTotal]);
  // another month, another look
  await page.selectOption('#mrMonth', '2025-02'); await ev(() => new Promise(r => setTimeout(r, 1800)));
  ok((await ev(() => document.getElementById('mrImg').src)) !== src1, 'choosing another month redraws the page');
  await page.selectOption('#mrGrp', 'day'); await wait(1800); ok(await ev(() => !!document.getElementById('mrImg')), 'a by-day chart can be drawn');
  await page.selectOption('#mrFig', 'count'); await wait(1800); ok(await ev(() => !!document.getElementById('mrImg')), 'counting records can be drawn');
  // Hindi page
  await page.selectOption('#mrLang', 'hi'); await wait(1800);
  ok(/मार्च 2025|फ़रवरी 2025/.test((await sel('mrMonth')).opts.join(' ')), 'in Hindi the months are written in Hindi', (await sel('mrMonth')).opts);
  const [d2] = await Promise.all([page.waitForEvent('download'), page.click('#mrPdf')]); await d2.saveAs(path.join(dir, 'hi.pdf')); ok(fs.statSync(path.join(dir, 'hi.pdf')).size > 20000, 'the Hindi PDF downloads too');
  const [d3] = await Promise.all([page.waitForEvent('download'), page.click('#mrPng')]); ok(/\.png$/.test(d3.suggestedFilename()), 'the picture (PNG) can be saved too', d3.suggestedFilename());
  await page.click('#mrClose'); await wait(200);

  // ---------- a Kruti Dev file: the district names are read as Hindi on the page
  await load(KRU); await openMr(); await page.waitForSelector('#mrImg', { timeout: 20000 });
  const res2 = await ev(() => { const lv = STL.chat.legacyView(headers, rawData); const dcs = STL.monthly.dateColumns(lv.H, lv.R)[0]; return STL.monthly.compute(lv.H, lv.R, { dateCol: dcs.ci, dayFirst: dcs.dayFirst, month: '2025-03', measure: { ci: 3, fn: 'sum' }, group: 2 }).groups[0].label; });
  ok(/[ऀ-ॿ]/.test(res2) && D.includes(res2), 'a Kruti Dev file: the names on the page are normal Hindi', res2);
  ok((await sel('mrGrp')).opts[0] === 'जिला', 'and the column names too', (await sel('mrGrp')).opts);
  await page.click('#mrClose'); await wait(200);

  // ---------- no dates in the file
  await load(NODATE); await openMr(); await wait(800);
  ok(await ev(() => /could not find a column of dates/.test(document.getElementById('mrDialog').innerText)), 'a file without dates says so plainly');
  ok(await ev(() => document.getElementById('mrPdf').disabled), 'and the PDF button is off until a date column gives some months');
  await page.click('#mrClose'); await wait(200);

  // ---------- from the More menu
  await load(HIN); await page.click('#p2OverflowBtn'); await page.click('text=Monthly report (one-page PDF)'); await page.waitForSelector('#mrImg', { timeout: 20000 });
  ok(true, 'More → Monthly report opens it'); await page.click('#mrClose');
  ok(errors.length === 0, 'no JavaScript errors', errors);
  await browser.close(); console.log(failures ? failures + ' FAILED' : 'ALL PASSED'); process.exit(failures ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
