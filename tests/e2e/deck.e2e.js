/*
 * “Make a presentation …” from one sentence, on a made-up sales register (no real data):
 *   - the slide outline and a numbered plan are shown first, and NOTHING is built until the plan is tapped
 *   - running the plan builds the dashboard, titles it, explains it and downloads a real .pptx (cover with the title, findings slide, one slide per chart)
 *   - one Undo takes the charts of the plan back
 *   - Hinglish and Hindi sentences, “and a PDF too”, “from this dashboard”
 *   - the dashboard's own commands (download as PowerPoint with an empty dashboard, make a dashboard with …) are not taken by the deck skill
 *   STELLURA_HOME=/tmp/stl-home PORT=5092 python app.py ;  BASE=http://127.0.0.1:5092 PY=python3 node tests/e2e/deck.e2e.js
 */
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
const BASE = process.env.BASE || 'http://127.0.0.1:5000', PY = process.env.PY || 'python3';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stl-dk-'));
const rows = [['Order date', 'Region', 'Product', 'Sales']];
for (let i = 0; i < 12; i++) for (let k = 0; k < 4; k++) rows.push([`2023-${String(i + 1).padStart(2, '0')}-${[5, 12, 19, 28][k]}`, k % 2 ? 'North' : 'South', k < 2 ? 'Pens' : 'Paper', String(250 + 12 * i + 5 * (i % 3) + k)]);
const F = path.join(dir, 'sales.csv'); fs.writeFileSync(F, '﻿' + rows.map(r => r.join(',')).join('\n'));
let fails = 0; const ok = (c, m, x) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (c || x === undefined ? '' : '  -> ' + String(x).slice(0, 1200))); if (!c) fails++; };

(async () => {
  const browser = await chromium.launch(); const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true })).newPage(); const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => { try { localStorage.setItem('stellura_tour_done', '1'); localStorage.setItem('sda_first_run', 'done'); localStorage.setItem('stellura_roles_auto', '0'); } catch (x) {} });
  await page.goto(BASE + '/', { waitUntil: 'load' }); await page.waitForTimeout(800); await page.setInputFiles('#fileInput', F); await page.waitForTimeout(2500);
  await page.evaluate(() => STL.openChat()); await page.waitForSelector('#chatPanel .ch-card'); await page.waitForTimeout(500);
  const cards = () => page.evaluate(() => document.querySelectorAll('#chatThread .ch-card').length);
  const ask = async (q, ms, wantCards) => { const n0 = await cards(); await page.click('#chatIn'); await page.keyboard.type(q, { delay: 2 }); await page.keyboard.press('Enter'); await page.waitForFunction(([n, w]) => document.querySelectorAll('#chatThread .ch-card').length >= n + w, [n0, wantCards || 1], { timeout: 30000 }).catch(() => {}); await page.waitForTimeout(ms || 800); };
  const last = (back) => page.evaluate(b => { const c = document.querySelectorAll('#chatThread .ch-card'); return c.length > (b || 0) ? c[c.length - 1 - (b || 0)].innerText : ''; }, back);
  const steps = () => page.evaluate(() => Array.from(document.querySelectorAll('#chatThread .ch-card:last-child [data-plan-step]')).map(e => e.innerText.replace(/^[○…✔✖]\s*/, '').trim()));
  const pins = () => page.evaluate(() => STL.dashboard.count());

  // ---- English: outline + plan, nothing built yet
  await ask('make a presentation for the SP about total Sales by Region, average Sales by Product', 900, 2);
  let t = await last(1), s = await steps();
  ok(/Slide 1 · Title/.test(t) && /Presentation for SP/.test(t) && /Slide 2 · What the data says/.test(t) && /“total Sales by Region”, “average Sales by Product”/.test(t), 'the slide outline is shown first', t);
  ok(s.length === 4 && /^make a dashboard with total Sales by Region, average Sales by Product$/.test(s[0]) && s[1] === 'call the dashboard Presentation for SP' && s[2] === 'explain the dashboard' && /PowerPoint$/.test(s[3]), 'the plan has four steps: charts, title, explanation, PowerPoint', s.join(' | '));
  ok((await pins()) === 0, 'nothing is built before the plan is tapped');

  // ---- run it: a real .pptx comes down
  const [d] = await Promise.all([page.waitForEvent('download', { timeout: 90000 }), page.click('#chatThread .ch-card:last-child [data-plan-run]')]);
  const pptx = path.join(dir, 'deck.pptx'); await d.saveAs(pptx);
  const doneText = () => page.evaluate(() => { const e = document.querySelectorAll('#chatThread [data-plan-done]'); return e.length ? e[e.length - 1].innerText : ''; });
  await page.waitForFunction(() => { const e = document.querySelectorAll('#chatThread [data-plan-done]'); return e.length && /The plan has run: \d of \d steps done/.test(e[e.length - 1].innerText); }, null, { timeout: 60000 }).catch(() => {});
  t = await doneText();
  ok(/The plan has run: 4 of 4 steps done/.test(t), 'all four steps ran', t);
  ok((await pins()) === 2, 'the dashboard has the two charts that were asked for');
  ok(fs.statSync(pptx).size > 20000 && /\.pptx$/i.test(d.suggestedFilename()), 'a PowerPoint file was downloaded (' + fs.statSync(pptx).size + ' bytes, ' + d.suggestedFilename() + ')');
  const py = `
import sys, json
from pptx import Presentation
p = Presentation(sys.argv[1])
def txt(sl): return ' '.join(s.text_frame.text for s in sl.shapes if s.has_text_frame)
print(json.dumps({'n': len(p.slides), 'cover': txt(p.slides[0]), 'second': txt(p.slides[1]), 'pics': [sum(1 for s in sl.shapes if s.shape_type == 13) for sl in p.slides]}))`;
  let info = {}; try { info = JSON.parse(cp.execFileSync(PY, ['-c', py, pptx], { encoding: 'utf8' })); } catch (e) { info = { err: e.message }; }
  ok(info.n === 4 && /Presentation for SP/.test(info.cover || '') && /What the data says/.test(info.second || '') && info.pics && info.pics[2] === 1 && info.pics[3] === 1, 'the .pptx has a cover titled for the SP, the findings slide and one picture slide per chart', JSON.stringify(info));

  // ---- one Undo takes the plan's charts back
  await page.evaluate(() => { const b = document.querySelectorAll('#chatThread [data-plan-undo]'); b[b.length - 1].click(); }); await page.waitForTimeout(600);
  ok((await pins()) === 0, 'Undo removes the charts the plan added');

  // ---- Hinglish and Hindi sentences: outline and plan only
  await ask('SP sahab ke liye presentation banao', 900, 2); t = await last(1); s = await steps();
  ok(/Presentation for SP sahab/.test(t) && s.length === 4 && s[0] === 'make a dashboard' && s[1] === 'call the dashboard Presentation for SP sahab', 'Hinglish: “SP sahab ke liye presentation banao” gives the outline and the plan', t + ' || ' + s.join(' | '));
  await ask('एसपी के लिए प्रेजेंटेशन बनाओ: क्षेत्र के अनुसार कुल Sales', 900, 2); s = await steps(); t = await last(1);
  ok(s.length === 4 && s[0] === 'डैशबोर्ड बनाओ: क्षेत्र के अनुसार कुल Sales' && /एसपी/.test(s[1]), 'Hindi: the plan keeps the Hindi chart request for the dashboard commands', s.join(' | '));
  await page.evaluate(() => { uiLanguage = 'hi'; });
  await ask('make a presentation', 900, 2); t = await last(1);
  ok(/स्लाइड 1 · शीर्षक/.test(t) && /स्लाइड 2/.test(t), 'in the Hindi screen the outline is in Hindi', t);
  await page.evaluate(() => { uiLanguage = 'en'; });
  await ask('make a presentation about total Sales by Region and a PDF too', 900, 2); s = await steps();
  ok(s.length === 4 && s[0] === 'make a dashboard with total Sales by Region' && /PowerPoint$/.test(s[2]) && /PDF$/.test(s[3]), '“… and a PDF too” adds the PDF step', s.join(' | '));

  // ---- from the dashboard that is already there
  await ask('make a presentation from this dashboard', 900); t = await last();
  ok(/The dashboard is empty/.test(t), 'with an empty dashboard it says so instead of building from nothing', t);
  await ask('make a dashboard with total Sales by Region', 4000, 2); const had = await pins();
  await ask('make a presentation from this dashboard', 900, 2); s = await steps(); t = await last(1);
  ok(had >= 1 && s.length === 2 && s[0] === 'explain the dashboard' && /PowerPoint$/.test(s[1]) && /Slide 1 · Title/.test(t), 'from a dashboard that has charts: only explain and download', s.join(' | ') + ' || ' + t);
  ok((await pins()) === had, 'no charts were added or replaced by the outline and plan');

  // ---- the dashboard commands keep their own sentences
  await page.evaluate(() => STL.dashboard.clear());
  await ask('download the dashboard as PowerPoint', 700); t = await last();
  ok(/The dashboard is empty/.test(t) && !/Slide 1/.test(t), '“download the dashboard as PowerPoint” is answered by the dashboard (empty), not by the deck skill', t);
  await ask('how many rows are in North', 700); t = await last();
  ok(!/Slide 1/.test(t) && /\b24\b/.test(t), 'a counting question is untouched', t);
  ok(errors.length === 0, 'no page errors', errors.join(' | '));
  await browser.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})().catch(e => { console.log('FAIL crash ' + e.message); process.exit(1); });
