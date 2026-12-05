/*
 * “Why” goes one level deeper and says whether the change is unusual:
 *   - inside the biggest mover (a district) it names which crop moved it,
 *   - it sets the change against the normal month-to-month swing of the same file (normal / bigger than usual / unusual),
 *   - the person can keep their own reason as a note on a dashboard chart.
 * The file is built so the answers are known: every district × crop sells about 100 a month, except Jodhpur's Cumin in October (1,000).
 *   STELLURA_HOME=/tmp/stl-home PORT=5084 python app.py ;  BASE=http://127.0.0.1:5084 node tests/e2e/insight_why_deeper.e2e.js
 */
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path');
const BASE = process.env.BASE || 'http://127.0.0.1:5000';
const DIST = ['Ajmer', 'Jodhpur', 'Pali'], CROP = ['Cumin', 'Wheat', 'Mustard'], TYPE = ['Mandi', 'Retail'];
const rows = []; let k = 0;
for (let m = 1; m <= 12; m++) for (const d of DIST) for (const c of CROP) for (const t of TYPE) { k++; const wob = ((k * 7) % 11) - 5; let v = 100 + wob; if (m === 10 && d === 'Jodhpur' && c === 'Cumin') v = 1000 + wob; rows.push([`2025-${String(m).padStart(2, '0')}-15`, d, c, t, v]); }
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stl-wd-')), F = path.join(dir, 'sales.csv'); fs.writeFileSync(F, 'Date,District,Crop,Type,Sales\n' + rows.map(r => r.join(',')).join('\n'));
let fails = 0; const ok = (c, m, x) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (c || x === undefined ? '' : '  -> ' + x)); if (!c) fails++; };
(async () => {
  const browser = await chromium.launch(); const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage(); const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => { try { localStorage.setItem('stellura_tour_done', '1'); localStorage.setItem('sda_first_run', 'done'); localStorage.setItem('stellura_roles_auto', '0'); localStorage.removeItem('stellura_board'); localStorage.removeItem('stellura_dash'); } catch (x) {} });
  await page.goto(BASE + '/', { waitUntil: 'load' }); await page.waitForTimeout(800); await page.setInputFiles('#fileInput', F); await page.waitForTimeout(2500);
  await page.evaluate(() => STL.openChat()); await page.waitForSelector('#chatPanel .ch-card'); await page.waitForTimeout(500);
  const ask = async q => { const n0 = await page.evaluate(() => document.querySelectorAll('#chatThread .ch-card').length); await page.click('#chatIn'); await page.keyboard.type(q, { delay: 3 }); await page.keyboard.press('Enter'); await page.waitForFunction(n => document.querySelectorAll('#chatThread .ch-card').length > n, n0, { timeout: 20000 }); await page.waitForTimeout(1200); return page.evaluate(() => { const c = document.querySelectorAll('#chatThread .ch-card'); return c[c.length - 1].innerText.replace(/\s+/g, ' '); }); };
  const t1 = await ask('why did sales go up in October');
  ok(/Inside “Jodhpur” \(District\)/.test(t1), 'it goes inside the biggest mover', t1.slice(0, 700));
  ok(/by Crop/.test(t1) && /“Cumin” \(Crop\) inside “Jodhpur” is (9\d|100)(\.\d+)?%/.test(t1), 'and names the crop that moved it inside that district', (t1.match(/Going deeper[^.]*\./) || [''])[0]);
  ok(/unusual for this file/.test(t1) && /1st biggest of 11 changes/.test(t1), 'a jump this size is called unusual and ranked against the other months', (t1.match(/Is this unusual[^]*?changes\./) || [''])[0]);
  const cards1 = await page.$$('#chatThread .ch-card'), card1 = cards1[cards1.length - 1];
  const t2 = await ask('why did sales change in March');
  ok(/within the normal swing of this file/.test(t2), 'an ordinary month is called within the normal swing', (t2.match(/Is this unusual[^]*?changes\./) || [t2.slice(0, 300)])[0]);
  ok(!/Inside “/.test(t2), 'and there is no deeper drill-down when no single group drives it');
  await (await card1.$('[data-why-text]')).fill('Jodhpur had the Navratri cumin auction in October.'); await (await card1.$('[data-why-save]')).click(); await page.waitForTimeout(600);
  const pin = await page.evaluate(() => { const n = STL.dashboard.count(); return n ? { n, title: STL.dashboard.titles()[n - 1], note: STL.dashboard.pin(n - 1).note, type: STL.dashboard.pin(n - 1).type } : { n }; });
  ok(pin.n === 1 && /Jodhpur had the Navratri cumin auction/.test(pin.note) && pin.type === 'line' && /Why “Sales” moved: 2025-09 → 2025-10/.test(pin.title), 'the person’s reason is kept as a note on a monthly chart on the dashboard', JSON.stringify(pin));
  ok(/Saved on the dashboard/.test(await card1.innerText()), 'the card says it was saved');
  ok(errors.length === 0, 'no page errors ' + errors.join('|'));
  await browser.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})();
