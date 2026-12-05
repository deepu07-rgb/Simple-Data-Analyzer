/*
 * Hindi dashboard commands with details, on a Hindi sheet (जिला, सामान, मात्रा, राशि):
 *   "डैशबोर्ड बनाओ: जिले के अनुसार कुल राशि, सामान के अनुसार कुल मात्रा"  → exactly those two charts
 *   "जिले के अनुसार कुल राशि और औसत मात्रा का डैशबोर्ड तैयार करो"       → details before the word, joined by “और”
 *   "अजमेर के लिए डैशबोर्ड बनाओ"                                        → the planned dashboard, filtered to Ajmer
 *   "डैशबोर्ड बनाओ" alone still builds the automatic dashboard
 *   STELLURA_HOME=/tmp/stl-home PORT=5075 python app.py ;  BASE=http://127.0.0.1:5075 node tests/e2e/hindi_dashboard.e2e.js
 */
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path');
const BASE = process.env.BASE || 'http://127.0.0.1:5000';
let failures = 0; const ok = (c, m, x) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (c || x === undefined ? '' : '  -> ' + JSON.stringify(x).slice(0, 700))); if (!c) failures++; };
let seed = 29; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; }, pick = a => a[Math.floor(rnd() * a.length)];
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stl-hd-')), F1 = path.join(dir, 'hindi.csv');
const D = ['अजमेर', 'जयपुर', 'पाली', 'नागौर'], I = ['चीनी', 'अरहर दाल', 'मसाले', 'चाय पत्ती'];
const rows = Array.from({ length: 600 }, () => [pick(D), pick(I), 5 + Math.floor(rnd() * 190), 1000 + Math.floor(rnd() * 59000)]);
fs.writeFileSync(F1, 'जिला,सामान,मात्रा,राशि\n' + rows.map(r => r.join(',')).join('\n'));
(async () => {
  const browser = await chromium.launch(); const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage(); const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => { try { localStorage.setItem('stellura_tour_done', '1'); localStorage.setItem('sda_first_run', 'done'); localStorage.setItem('stellura_roles_auto', '0'); localStorage.setItem('stl_type_mode', 'en'); } catch (x) {} });
  await page.goto(BASE + '/', { waitUntil: 'load' }); await page.waitForTimeout(800); const ev = (f, a) => page.evaluate(f, a), wait = ms => page.waitForTimeout(ms);
  await page.setInputFiles('#fileInput', F1); await wait(2500);
  await page.click('#chatFab'); await page.waitForSelector('#chatPanel .ch-card'); await wait(300);
  const askQ = async q => { const n0 = await ev(() => document.querySelectorAll('#chatThread .ch-card').length); await ev(q => STL.chat.ask(q), q); await page.waitForFunction(n => document.querySelectorAll('#chatThread .ch-card').length > n, n0, { timeout: 60000 }); await wait(2500); return ev(() => { const c = document.querySelectorAll('#chatThread .ch-card'); return c[c.length - 1].innerText; }); };
  const reset = () => ev(() => { STL.board.pins = []; STL.board.dash = null; });
  const pinsOf = () => ev(() => STL.board.pins.map(p => ({ x: (p.spec || {}).x, ys: ((p.spec || {}).ys || []).map(y => [y.col, y.fn]), title: p.title })));
  await reset(); let t = await askQ('डैशबोर्ड बनाओ'); ok(await ev(() => STL.board.pins.length >= 2), 'plain “डैशबोर्ड बनाओ” still builds the automatic dashboard', t.slice(0, 300));
  await reset(); t = await askQ('डैशबोर्ड बनाओ: जिले के अनुसार कुल राशि, सामान के अनुसार कुल मात्रा'); let pn = await pinsOf();
  ok(pn.length === 2 && pn[0].x === 0 && pn[0].ys[0][0] === 3 && pn[1].x === 1 && pn[1].ys[0][0] === 2, 'details after the word: exactly the two named charts (राशि by जिला, मात्रा by सामान)', { pn, t: t.slice(0, 300) });
  await reset(); t = await askQ('जिले के अनुसार कुल राशि और औसत मात्रा का डैशबोर्ड तैयार करो'); pn = await pinsOf();
  ok(pn.length === 2 && pn.every(p => p.x === 0) && pn[0].ys[0][0] === 3 && pn[1].ys[0][0] === 2 && pn[1].ys[0][1] === 'avg', 'details before the word, two charts joined by “और”: total राशि and average मात्रा, both by जिला', { pn, t: t.slice(0, 300) });
  await reset(); t = await askQ('अजमेर के लिए डैशबोर्ड बनाओ'); const fl = await ev(() => STL.dashboard.filters().map(f => f.values.join('|')));
  ok(fl.indexOf('अजमेर') >= 0 && (await ev(() => STL.board.pins.length)) >= 2, 'a topic (“अजमेर के लिए”) plans a dashboard filtered to Ajmer', { fl, t: t.slice(0, 300) });
  ok(errors.length === 0, 'No JavaScript errors', errors);
  await browser.close(); fs.rmSync(dir, { recursive: true, force: true }); console.log(failures ? failures + ' FAILED' : 'ALL PASSED'); process.exit(failures ? 1 : 0);
})().catch(x => { console.error(x); process.exit(1); });
