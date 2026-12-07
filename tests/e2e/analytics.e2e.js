/*
 * The analytics chat skills on a made-up sales register (no real data): a month-by-month forecast, a pivot and an executive summary,
 * in English, Hinglish and Hindi, every figure checked against numbers worked out here from the same rows.
 *   - forecast: the next 3 months (straight line through the monthly totals), the same from a Hinglish and a Hindi sentence, an average, weeks (said no),
 *     too little history (said no), a half-finished last month (warned), the CSV
 *   - pivot: counts, sums, % of each row, CSV, the stacked-chart button
 *   - executive summary: the findings, add to the dashboard findings, the AI wording button (the server is stubbed here; a refusal is shown, not hidden)
 *   - the first-look and plain counting questions are still answered by their own skills
 *   STELLURA_HOME=/tmp/stl-home PORT=5091 python app.py ;  BASE=http://127.0.0.1:5091 node tests/e2e/analytics.e2e.js
 */
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path');
const BASE = process.env.BASE || 'http://127.0.0.1:5000';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stl-an-'));
const pad = n => String(n).padStart(2, '0');
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function register(months, lastDays) {
  const rows = [['Order date', 'Region', 'Product', 'Sales']], totals = [], cnt = { 'North|Pens': 0, 'North|Paper': 0, 'South|Pens': 0, 'South|Paper': 0 }, sums = { 'North|Pens': 0, 'North|Paper': 0, 'South|Pens': 0, 'South|Paper': 0 };
  for (let i = 0; i < months; i++) {
    const y = 2022 + Math.floor(i / 12), m = (i % 12) + 1, v = 250 + 12 * i + 5 * (i % 3); let t = 0;
    const days = i === months - 1 && lastDays ? lastDays : [5, 12, 19, 28];
    days.forEach((d, k) => { const reg = k % 2 ? 'North' : 'South', pr = k < 2 ? 'Pens' : 'Paper'; rows.push([`${y}-${pad(m)}-${pad(d)}`, reg, pr, String(v)]); t += v; cnt[reg + '|' + pr]++; sums[reg + '|' + pr] += v; });
    totals.push({ k: `${y}-${pad(m)}`, y: t });
  }
  return { rows, totals, cnt, sums };
}
function write(name, d) { const f = path.join(dir, name); fs.writeFileSync(f, '﻿' + d.rows.map(r => r.join(',')).join('\n')); return f; }
function ols(ys) { const n = ys.length, mx = (n - 1) / 2, my = ys.reduce((s, y) => s + y, 0) / n; let sxx = 0, sxy = 0; ys.forEach((y, i) => { sxx += (i - mx) ** 2; sxy += (i - mx) * (y - my); }); const b = sxy / sxx, a = my - b * mx; let ssr = 0; ys.forEach((y, i) => { ssr += (y - (a + b * i)) ** 2; }); return { a, b, sd: Math.sqrt(ssr / (n - 2)) }; }
const ind = n => Math.round(n).toLocaleString('en-IN');
const A = register(18), B = register(4), Cc = register(12, [1, 2, 3, 4]);
const FA = write('a.csv', A), FB = write('b.csv', B), FC = write('c.csv', Cc);
const fitA = ols(A.totals.map(t => t.y)), nxt = h => fitA.a + fitA.b * (A.totals.length - 1 + h);
let fails = 0; const ok = (c, m, x) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (c || x === undefined ? '' : '  -> ' + String(x).slice(0, 1200))); if (!c) fails++; };

(async () => {
  const browser = await chromium.launch(); const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true })).newPage(); const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => { try { localStorage.setItem('stellura_tour_done', '1'); localStorage.setItem('sda_first_run', 'done'); localStorage.setItem('stellura_roles_auto', '0'); } catch (x) {} });
  await page.goto(BASE + '/', { waitUntil: 'load' }); await page.waitForTimeout(800); await page.setInputFiles('#fileInput', FA); await page.waitForTimeout(2500);
  await page.evaluate(() => STL.openChat()); await page.waitForSelector('#chatPanel .ch-card'); await page.waitForTimeout(500);
  const ask = async (q, ms) => { const n0 = await page.evaluate(() => document.querySelectorAll('#chatThread .ch-card').length); await page.click('#chatIn'); await page.keyboard.type(q, { delay: 2 }); await page.keyboard.press('Enter'); await page.waitForFunction(n => document.querySelectorAll('#chatThread .ch-card').length > n, n0, { timeout: 30000 }).catch(() => {}); await page.waitForTimeout(ms || 800); };
  const last = () => page.evaluate(() => { const c = document.querySelectorAll('#chatThread .ch-card'); return c.length ? c[c.length - 1].innerText : ''; });
  const lastHtml = sel => page.evaluate(s => { const c = document.querySelectorAll('#chatThread .ch-card'); return c.length ? Array.from(c[c.length - 1].querySelectorAll(s)).map(e => e.innerText) : []; }, sel);
  const dl = async sel => { const [d] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }), page.click('#chatThread .ch-card:last-child ' + sel)]); const f = path.join(dir, 'dl-' + Date.now()); await d.saveAs(f); return fs.readFileSync(f, 'utf8'); };

  // ---------------------------------------------------------------- forecast
  await ask('forecast the next 3 months of Sales', 1000);
  let t = await last(); const rowsFc = await lastHtml('[data-fc-row]');
  ok(/Next 3 months of the total Sales/.test(t) && /From 18 months \(Jan 2022 to Jun 2023\)/.test(t), 'the English forecast names the measure, the months used and the history', t);
  ok(rowsFc.length === 3, 'three forecast rows are shown', rowsFc.join(' | '));
  const want = [1, 2, 3].map(h => ind(nxt(h)));
  ok(want.every((w, i) => rowsFc[i] && rowsFc[i].replace(/\s+/g, ' ').includes(w)), 'the 3 forecast values equal the straight line worked out from the same 18 monthly totals (' + want.join(', ') + ')', rowsFc.join(' | '));
  const band = ind(nxt(1) + 1.5 * fitA.sd), lo = ind(nxt(1) - 1.5 * fitA.sd);
  ok(rowsFc[0].includes(band) && rowsFc[0].includes(lo), 'the range is 1.5 × the scatter around the line (' + lo + ' – ' + band + ')', rowsFc[0]);
  ok(/Jul 2023/.test(rowsFc[0]) && /Aug 2023/.test(rowsFc[1]) && /Sep 2023/.test(rowsFc[2]), 'the next months are Jul, Aug and Sep 2023', rowsFc.join(' | '));
  ok(/not a promise/.test(t) && /Less than 2 years of months, so no yearly pattern/.test(t) && new RegExp('rises by about ' + fitA.b.toLocaleString('en-IN', { maximumFractionDigits: 1 }) + ' a month').test(t.replace(/\s+/g, ' ')), 'the card says it is not a promise, that no yearly pattern is added, and the monthly rise', t);
  ok(await page.$('#chatThread .ch-card:last-child svg [data-fc-line]') !== null && await page.$('#chatThread .ch-card:last-child svg [data-fc-band]') !== null, 'a chart with the dashed forecast and the band is drawn');
  const csv = await dl('[data-fc-csv]');
  ok(/Order date|Month/.test(csv.split('\n')[0]) && csv.split('\n').filter(l => /,forecast,/.test(l)).length === 3 && csv.split('\n').filter(l => /,actual,/.test(l)).length === 18, 'the CSV has 18 actual and 3 forecast lines', csv.slice(0, 300));

  await ask('agle 3 mahine ka Sales ka anuman', 1000); t = await last(); const rowsH = await lastHtml('[data-fc-row]');
  ok(rowsH.length === 3 && want.every((w, i) => rowsH[i].includes(w)), 'a Hinglish sentence gives the same three values', t);
  await page.evaluate(() => { uiLanguage = 'hi'; });
  await ask('अगले 3 महीने की Sales का अनुमान', 1000); t = await last(); const rowsD = await lastHtml('[data-fc-row]');
  ok(rowsD.length === 3 && want.every((w, i) => rowsD[i].includes(w)) && /अगले 3 महीनों का अनुमान/.test(t) && /वादा नहीं/.test(t), 'a Hindi sentence gives the same values, in Hindi', t);
  await page.evaluate(() => { uiLanguage = 'en'; });
  await ask('predict average Sales for the next 2 months', 1000); t = await last(); const rowsAv = await lastHtml('[data-fc-row]');
  const avgs = ols(A.totals.map(x => x.y / 4)), av1 = ind(avgs.a + avgs.b * 18);
  ok(rowsAv.length === 2 && rowsAv[0].includes(av1) && /the average Sales/.test(t), 'the average of Sales per month is forecast, not the total', t);
  await ask('forecast Sales for the next 2 weeks', 600); t = await last();
  ok(/month by month/i.test(t) && /Daily and weekly forecasts are not built in/.test(t), 'weeks are politely declined', t);
  await ask('how many rows are in North', 800); t = await last();
  ok(!/forecast/i.test(t) && /\b9\b|\b36\b/.test(t), 'a plain counting question is not taken by the forecast skill', t);

  await page.setInputFiles('#fileInput', FB); await page.waitForTimeout(2500);
  await page.evaluate(() => { STL.chat.ctx = null; });
  await ask('forecast the next 3 months of Sales', 800); t = await last();
  ok(/Too little history to forecast/.test(t) && /found 4 months/.test(t) && /at least 6 months/.test(t), 'four months of history are refused with the reason', t);
  await page.setInputFiles('#fileInput', FC); await page.waitForTimeout(2500);
  await page.evaluate(() => { STL.chat.ctx = null; });
  await ask('forecast Sales next 3 months', 1000); t = await last();
  ok(/may be incomplete and pull the line down/.test(t) && /Dec 2022 \) ?has rows only up to day 4|Dec 2022\) has rows only up to day 4/.test(t.replace(/\s+/g, ' ')), 'a last month that stops at day 4 is flagged as possibly incomplete', t);

  // ---------------------------------------------------------------- pivot (back to the 18-month file)
  await page.setInputFiles('#fileInput', FA); await page.waitForTimeout(2500); await page.evaluate(() => { STL.chat.ctx = null; });
  await ask('pivot of Region by Product', 900); t = await last();
  const cells = await page.evaluate(() => Array.from(document.querySelectorAll('#chatThread .ch-card:last-child [data-pv-table] tr')).map(r => Array.from(r.cells).map(c => c.innerText.trim())));
  const nPens = A.cnt['North|Pens'], nPaper = A.cnt['North|Paper'], sPens = A.cnt['South|Pens'], sPaper = A.cnt['South|Paper'];
  const rowOf = n => cells.find(r => r[0] === n) || [], hdr = cells[0] || [];
  const colI = c => hdr.indexOf(c);
  ok(/Pivot: number of rows by Region and Product/.test(t), 'the pivot card is titled', t);
  ok(rowOf('North')[colI('Pens')] === String(nPens) && rowOf('North')[colI('Paper')] === String(nPaper) && rowOf('South')[colI('Pens')] === String(sPens) && rowOf('South')[colI('Paper')] === String(sPaper), 'the four counts match the file (' + [nPens, nPaper, sPens, sPaper].join('/') + ')', JSON.stringify(cells));
  ok((cells[cells.length - 1] || []).slice(-1)[0] === String(A.rows.length - 1) && rowOf('North').slice(-1)[0] === String(nPens + nPaper), 'row and column totals add up to ' + (A.rows.length - 1), JSON.stringify(cells));
  await page.click('#chatThread .ch-card:last-child [data-pv-mode="row"]'); await page.waitForTimeout(300);
  const pc = await page.evaluate(() => document.querySelector('#chatThread .ch-card:last-child [data-pv-table]').innerText);
  ok(/100%/.test(pc) && new RegExp(((nPens / (nPens + nPaper)) * 100).toLocaleString('en-IN', { maximumFractionDigits: 1 }) + '%').test(pc), '% of each row is shown (rows add to 100%)', pc);
  await page.click('#chatThread .ch-card:last-child [data-pv-mode="values"]'); await page.waitForTimeout(200);
  const pcsv = await dl('[data-pv-csv]');
  ok(pcsv.split('\n').length >= 4 && /Region \\ Product/.test(pcsv), 'the pivot CSV has the matrix', pcsv.slice(0, 200));
  const n0 = await page.evaluate(() => document.querySelectorAll('#chatThread .ch-card').length);
  await page.click('#chatThread .ch-card:last-child [data-q*="as stacked chart"]'); await page.waitForFunction(n => document.querySelectorAll('#chatThread .ch-card').length > n, n0, { timeout: 20000 }).catch(() => {}); await page.waitForTimeout(1500);
  ok(await page.evaluate(() => { const c = document.querySelectorAll('#chatThread .ch-card'); return !!c[c.length - 1].querySelector('.ch-chart'); }), 'the stacked-chart button draws the two-way chart in the chat');
  await ask('total Sales by Region and Product pivot', 900);
  const cs = await page.evaluate(() => Array.from(document.querySelectorAll('#chatThread .ch-card:last-child [data-pv-table] tr')).map(r => Array.from(r.cells).map(c => c.innerText.trim())));
  const h2 = cs[0] || [], r2 = n => cs.find(r => r[0] === n) || [];
  ok(r2('North')[h2.indexOf('Pens')] === ind(A.sums['North|Pens']) && r2('South')[h2.indexOf('Paper')] === ind(A.sums['South|Paper']), 'the sums of Sales match the file', JSON.stringify(cs));
  await ask('Region और Product का पिवट', 900); t = await last();
  ok(/पिवट/.test(t) && (await lastHtml('[data-pv-table]')).length === 1, 'a Hindi sentence gives the pivot', t);
  await ask('Region Product ka pivot banao', 900);
  ok((await lastHtml('[data-pv-table]')).length === 1, 'a Hinglish sentence gives the pivot');

  // ---------------------------------------------------------------- executive summary
  await ask('give me an executive summary of this data', 1200); t = await last();
  ok(/Executive summary/.test(t) && new RegExp('The file has ' + ind(A.rows.length - 1) + ' rows and 4 columns').test(t), 'the summary starts with the size of the file', t);
  const tot = A.totals.reduce((s, x) => s + x.y, 0);
  ok(new RegExp('“Sales”: total ' + ind(tot) + ', average ' + ind(tot / (A.rows.length - 1))).test(t), 'the total and the average of Sales are counted from the rows (' + ind(tot) + ')', t);
  ok(/Month by month \(Jan 2022 to Jun 2023\) the total “Sales” is rising/.test(t), 'the direction month by month is given', t);
  ok(await page.$('#chatThread .ch-card:last-child [data-sum-ai]').then(async h => h ? !(await h.isVisible()) : true), 'without the AI pack the polish button stays hidden');
  await page.click('#chatThread .ch-card:last-child [data-sum-copy]'); await page.waitForTimeout(400);
  ok(/Copied|copy it/.test(await last()), 'Copy answers (copied, or says it is blocked)');
  await page.click('#chatThread .ch-card:last-child [data-sum-dash]'); await page.waitForTimeout(400);
  const finds = await page.evaluate(() => STL.dashboard.findings());
  ok(finds.length >= 4 && finds.some(x => /rows and 4 columns/.test(x)), 'the findings were added to the dashboard findings slide', JSON.stringify(finds).slice(0, 300));
  await page.evaluate(() => STL.dashboard.setFindings([]));
  // the AI wording: the server is stubbed; the button only exists when the model is there
  await page.evaluate(() => { STL.chat.ai.available = true; STL.chat.ai.checked = Promise.resolve(STL.chat.ai); });
  let mode = 'ok';
  await page.route('**/api/ai/narrate', route => { if (mode === 'ok') route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ text: 'The file has ' + ind(A.rows.length - 1) + ' rows in 4 columns.' }) }); else route.fulfill({ status: 422, contentType: 'application/json', body: JSON.stringify({ error: 'The AI wording was thrown away because it used a number that is not in the findings (999).' }) }); });
  await ask('write an executive summary for the SP', 1200);
  ok(await page.$eval('#chatThread .ch-card:last-child [data-sum-ai]', e => e.style.display !== 'none'), 'with the model present the polish button is shown');
  await page.click('#chatThread .ch-card:last-child [data-sum-ai]'); await page.waitForTimeout(800); t = await last();
  ok(/Worded by the local AI model/.test(t) && /The file has [\d,]+ rows in 4 columns/.test(t) && /Every number in this paragraph is also in the findings/.test(t) && /Executive summary/.test(t), 'the AI paragraph is labelled as AI-worded and the original bullets stay', t);
  mode = 'bad'; await page.click('#chatThread .ch-card:last-child [data-sum-ai]'); await page.waitForTimeout(800); t = await last();
  ok(/thrown away because it used a number that is not in the findings/.test(t), 'a refused paragraph is reported, not shown', t);
  // other skills keep their sentences
  await ask('give me a summary of this file', 1500); t = await last();
  ok(/What I found in this file/.test(t) && !/Executive summary/.test(t), 'the plain “summary of this file” is still the first look, not the executive summary', t);
  ok(errors.length === 0, 'no page errors', errors.join(' | '));
  await browser.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})().catch(e => { console.log('FAIL crash ' + e.message); process.exit(1); });
