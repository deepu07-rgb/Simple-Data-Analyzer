/*
 * The chat agent does things to the table from plain-language instructions (English, Hindi, Hinglish):
 * the plan is shown with the real numbers, "Do it" changes exactly the right cells, Undo puts it back,
 * deleting rows keeps colours on the right rows, and the colours go into the Excel export.
 *   STELLURA_HOME=/tmp/stl-home PORT=5065 python app.py ;  BASE=http://127.0.0.1:5065 node tests/e2e/agent.e2e.js
 */
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path');
const BASE = process.env.BASE || 'http://127.0.0.1:5000';
let failures = 0; const ok = (c, m, x) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (c || x === undefined ? '' : '  -> ' + JSON.stringify(x).slice(0, 700))); if (!c) failures++; };
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stl-agent-')), F = path.join(dir, 'office.csv');
// columns A..J: D = Status, E = Score, G = Qty, I = Amount
const H = ['ID', 'District', 'Item', 'Status', 'Score', 'Month', 'Qty', 'Rate', 'Amount', 'Remarks'];
const DS = ['Ajmer', 'Jaipur', 'Pali', 'Kota'], S = ['Pending', 'Approved', 'Rejected'];
const R = Array.from({ length: 10000 }, (_, i) => [String(1000 + i), DS[i % 4], ['Tea', 'Sugar', 'Dal'][i % 3], S[(i * 7) % 3], String(100 + (i * 3701) % 9000), '2025-0' + (1 + i % 9), String(1 + (i * 13) % 40), String(10 + i % 7), String(100 + (i * 7919) % 9000), i % 10 ? 'ok' : '']);
fs.writeFileSync(F, H.join(',') + '\n' + R.map(r => r.join(',')).join('\n'));
const avg = v => v.reduce((a, b) => a + b, 0) / v.length;
(async () => {
  const browser = await chromium.launch(); const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage(); const errors = [], exports = [];
  await page.route('**/*', r => /^(https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/|data:|blob:|about:)/.test(r.request().url()) ? r.continue() : r.abort());
  page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/503|ERR_FAILED/.test(m.text())) errors.push(m.text()); });
  page.on('request', q => { if (/\/api\/export\/excel/.test(q.url())) try { exports.push(JSON.parse(q.postData())); } catch (e) { /* not json */ } });
  await page.addInitScript(() => { try { localStorage.setItem('stellura_tour_done', '1'); localStorage.setItem('sda_first_run', 'done'); localStorage.setItem('stellura_roles_auto', '0'); localStorage.setItem('stl_type_mode', 'en'); } catch (x) {} });
  await page.goto(BASE + '/', { waitUntil: 'load' }); await page.waitForTimeout(800); const ev = (f, a) => page.evaluate(f, a), wait = ms => page.waitForTimeout(ms);
  await page.setInputFiles('#fileInput', F); await wait(2500);
  ok(await ev(() => rawData.length) === 10000, 'a 10,000-row file is open in the table');
  await page.click('#chatFab'); await page.waitForSelector('#chatPanel .ch-card'); await wait(300);
  const say = async q => { const n0 = await ev(() => document.querySelectorAll('#chatThread .ch-card').length); await page.fill('#chatIn', q); await page.click('#chatSend'); await page.waitForFunction(n => document.querySelectorAll('#chatThread .ch-card').length > n, n0, { timeout: 30000 }); await wait(300); return ev(() => { const c = document.querySelectorAll('#chatThread .ch-card'); return c[c.length - 1].innerText; }); };
  const doIt = async () => { await ev(() => { const c = document.querySelectorAll('#chatThread .ch-card'); c[c.length - 1].querySelector('[data-do]').click(); }); await wait(500); return ev(() => { const c = document.querySelectorAll('#chatThread .ch-card'); return c[c.length - 1].innerText; }); };
  const bg = () => ev(() => JSON.parse(JSON.stringify(cellBgColor)));

  // 1. the example, typed in the chat box
  const first = R.slice(0, 100), m = avg(first.map(r => +r[8])), want = first.map((r, i) => i).filter(i => +R[i][4] > m);
  let t = await say('take first 100 rows and take average of column I and check the column E average number above that highlight in blue colour in Colum D');
  ok(/first 100 rows/.test(t) && t.indexOf(m.toLocaleString('en-IN', { maximumFractionDigits: 2 })) >= 0, 'the plan names the first 100 rows and the average of column I (' + m + ')', t);
  ok(t.indexOf(want.length + ' of 100 rows') >= 0, 'and the number of rows where E is above it (' + want.length + ')', t);
  ok(/Colour column D \(“Status”\) blue/.test(t) && /Do it/.test(t), 'and what it will do, with a Do it button — nothing changed yet', t);
  ok(Object.keys(await bg()).length === 0, 'nothing is coloured before Do it');
  t = await doIt(); let b = await bg();
  ok(Object.keys(b).length === want.length && want.every(i => b[i + ':3'] === '#9DC3E6'), 'Do it colours exactly those ' + want.length + ' cells of column D blue', [Object.keys(b).length, t]);
  const shown = await ev(i => { const td = document.querySelector('td[data-ri="' + i + '"][data-ci="3"]'); return td ? getComputedStyle(td).backgroundColor : null; }, want[0]);
  ok(shown === 'rgb(157, 195, 230)', 'the table shows the blue cell', shown);
  await ev(() => { const c = document.querySelectorAll('#chatThread .ch-card'); c[c.length - 1].querySelector('[data-undo]').click(); }); await wait(400);
  ok(Object.keys(await bg()).length === 0, 'Undo removes the colours');

  // 2. Hindi, then a Hinglish follow-up on the same rows
  t = await say('पहली 100 पंक्तियों में कॉलम I का औसत निकालो और जहाँ कॉलम E उससे अधिक हो वहाँ कॉलम D को नीला करो');
  ok(t.indexOf(want.length + ' of 100 rows') >= 0 || t.indexOf('100 में से ' + want.length) >= 0, 'the same instruction in Hindi finds the same ' + want.length + ' rows', t);
  await doIt(); b = await bg(); ok(want.every(i => b[i + ':3'] === '#9DC3E6'), 'and colours them');
  t = await say('ab inhe laal karo'); ok(/Same rows as your last instruction|पिछले निर्देश/.test(t), 'a follow-up “ab inhe laal karo” uses the same rows', t);
  await doIt(); b = await bg(); ok(want.every(i => b[i + ':0'] === '#F4B6B6' && b[i + ':9'] === '#F4B6B6'), 'and colours those whole rows red');

  // 3. colours go into the Excel export
  await ev(() => { const c = document.querySelectorAll('#chatThread .ch-card'); c[c.length - 1].querySelector('[data-xl]').click(); }); await wait(500);
  await ev(() => executeExcelExport()); await wait(1500);
  const x = exports[exports.length - 1];
  ok(x && x.cellBgColor && Object.values(x.cellBgColor).filter(v => v === '#F4B6B6').length === want.length * 10, 'the Excel export carries the colours', x ? Object.keys(x.cellBgColor || {}).length : 'no export');

  // 4. delete rows: colours stay with their rows
  const rej = R.filter(r => r[3] === 'Rejected').length, id0 = R[want[want.length - 1]][0];
  t = await say('delete rows where Status is Rejected');
  ok(t.indexOf(rej.toLocaleString('en-IN') + ' rows will be removed') >= 0, 'deleting asks first and says how many rows (' + rej + ')', t);
  await doIt();
  ok(await ev(() => rawData.length) === 10000 - rej, 'the rows are deleted');
  const kept = await ev(id => { const i = rawData.findIndex(r => r[0] === id); return i < 0 ? 'deleted' : cellBgColor[i + ':0'] || null; }, id0);
  ok(kept === '#F4B6B6' || kept === 'deleted', 'a coloured row keeps its colour after the rows above it are deleted', kept);
  const stray = await ev(() => Object.keys(cellBgColor).filter(k => { const ri = +k.split(':')[0]; return ri >= rawData.length; }).length);
  ok(stray === 0, 'no colour is left on a row that no longer exists', stray);
  await ev(() => undoAction()); await wait(300); ok(await ev(() => rawData.length) === 10000, 'Undo brings the rows back');

  // 5. add a column, write a value, show only, sort, ask for what is missing
  const mE = avg(R.map(r => +r[4]));
  t = await say('add a column called Above Avg where Score is above average'); await doIt();
  const col = await ev(() => headers.indexOf('Above Avg'));
  ok(col === 10 && await ev(c => rawData.filter(r => r[c] === 'Yes').length, col) === R.filter(r => +r[4] > mE).length, 'a new Yes/No column marks the rows above the average Score');
  t = await say('write "Check" in column J where Amount is above 9000'); await doIt();
  const nCheck = await ev(() => rawData.filter(r => r[9] === 'Check').length), wCheck = R.filter(r => +r[8] > 9000).length;
  ok(nCheck === wCheck, 'a value is written in column J of the matching rows (' + wCheck + ')', [nCheck, wCheck, t]);
  t = await say('show only rows where Qty is less than 10'); await doIt();
  ok(await ev(() => getDisplayData().length) === R.filter(r => +r[6] < 10).length, 'show only: the table shows just those rows');
  await ev(() => { filteredData = null; renderTable(); });
  t = await say('sort by Amount descending'); await doIt();
  ok(await ev(() => { const d = getDisplayData(); return +rawData[d[0]][8] >= +rawData[d[1]][8] && +rawData[d[0]][8] === Math.max(...rawData.map(r => +r[8] || 0)); }), 'sort by Amount, largest first');
  t = await say('write in column J where Amount is above 9000');
  ok(/I still need to know/.test(t) && /what to write/.test(t) && !/Do it/.test(t), 'when something is missing it asks instead of guessing', t);
  t = await say('first 50 rows ka total Amount');
  ok(/sorted by “Amount”/.test(t), 'when the table is sorted, the plan says the rows are taken in the order shown', t);
  const top50 = R.map(r => +r[8]).sort((a, b) => b - a).slice(0, 50).reduce((a, b) => a + b, 0);
  ok(t.indexOf(top50.toLocaleString('en-IN')) >= 0, 'and the total is of the first 50 rows on screen (the 50 largest)', [top50, t]);
  await ev(() => { sortCol = -1; renderTableHeader(); renderTable(); });
  t = await say('first 50 rows ka total Amount');
  ok(t.indexOf(R.slice(0, 50).reduce((a, r) => a + +r[8], 0).toLocaleString('en-IN')) >= 0, 'a number over the first 50 rows is reported without changing anything', t);
  t = await say('average Amount by District');
  ok(/for each “District”|each “District”/.test(t) || /District/.test(t) && !/Do it/.test(t), 'a plain question still gets an answer, not an action', t.slice(0, 200));

  ok(errors.length === 0, 'no errors in the page', errors);
  await browser.close(); fs.rmSync(dir, { recursive: true, force: true });
  console.log(failures ? failures + ' FAILED' : 'ALL PASSED'); process.exit(failures ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
