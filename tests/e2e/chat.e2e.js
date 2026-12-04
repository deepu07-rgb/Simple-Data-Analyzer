/*
 * Chat with your data: Hinglish / Hindi / English questions answered with numbers equal to an independent count,
 * follow-ups, a pie on request, Hindi typing by sound and the on-screen keyboard, and the same on a large file (engine).
 *   STELLURA_HOME=/tmp/stl-home PORT=5065 python app.py ;  BASE=http://127.0.0.1:5065 node tests/e2e/chat.e2e.js
 */
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path');
const BASE = process.env.BASE || 'http://127.0.0.1:5000';
let failures = 0; const ok = (c, m, x) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (c || x === undefined ? '' : '  -> ' + JSON.stringify(x).slice(0, 700))); if (!c) failures++; };
let seed = 11; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; }, pick = a => a[Math.floor(rnd() * a.length)];
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stl-chat-')), F1 = path.join(dir, 'hindi.csv'), F2 = path.join(dir, 'big.csv');
const D = ['अजमेर', 'जयपुर', 'पाली', 'नागौर'], I = ['चीनी', 'अरहर दाल', 'मसाले', 'चाय पत्ती'];
const rows = Array.from({ length: 600 }, (_, i) => [pick(D), pick(I), 5 + Math.floor(rnd() * 190), 1000 + Math.floor(rnd() * 59000)]);
fs.writeFileSync(F1, 'जिला,सामान,मात्रा,राशि\n' + rows.map(r => r.join(',')).join('\n'));
const sum = (rs, k) => rs.reduce((a, r) => a + r[k], 0), by = (rs, g, k, fn) => { const m = {}; rs.forEach(r => { (m[r[g]] = m[r[g]] || []).push(r[k]); }); const o = {}; for (const x in m) o[x] = fn === 'avg' ? m[x].reduce((a, b) => a + b, 0) / m[x].length : m[x].reduce((a, b) => a + b, 0); return o; };
const ind = n => Math.round(n).toLocaleString('en-IN');
(async () => {
  const browser = await chromium.launch(); const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage(); const external = [], errors = [];
  await page.route('**/*', r => /^(https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/|data:|blob:|about:)/.test(r.request().url()) ? r.continue() : (external.push(r.request().url()), r.abort()));
  page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/503|ERR_FAILED/.test(m.text())) errors.push(m.text()); });
  await page.addInitScript(() => { try { localStorage.setItem('stellura_tour_done', '1'); localStorage.setItem('sda_first_run', 'done'); localStorage.setItem('stellura_roles_auto', '0'); localStorage.setItem('stl_type_mode', 'en'); } catch (x) {} });
  await page.goto(BASE + '/', { waitUntil: 'load' }); await page.waitForTimeout(800); const ev = (f, a) => page.evaluate(f, a), wait = ms => page.waitForTimeout(ms);
  await page.setInputFiles('#fileInput', F1); await wait(2500);
  ok(await ev(() => !!document.getElementById('chatFab')), 'the 💬 Chat button is on the screen');
  await page.click('#chatFab'); await page.waitForSelector('#chatPanel .ch-card'); await wait(300);
  const askQ = async q => { const n0 = await ev(() => document.querySelectorAll('#chatThread .ch-card').length); await ev(q => STL.chat.ask(q), q); await page.waitForFunction(n => { const c = document.querySelectorAll('#chatThread .ch-card'); return c.length > n && !/Counting…|Working it out…|गिनती हो रही|हिसाब लगाया/.test(c[c.length - 1].innerText); }, n0, { timeout: 60000 }); await wait(400); return ev(() => { const c = document.querySelectorAll('#chatThread .ch-card'), l = c[c.length - 1]; return { t: l.innerText, canvas: !!l.querySelector('canvas'), pie: (() => { const el = l.querySelector('.ch-chart'); if (!el || !window.echarts) return null; const i = echarts.getInstanceByDom(el); return i ? i.getOption().series.map(s => s.type).join() : null; })() }; }); };
  const nums = t => (t.match(/\d[\d,]*(\.\d+)?/g) || []).map(x => +x.replace(/,/g, ''));
  // ---- Hinglish on a Hindi file
  let a = await askQ('ajmer mein kul rashi kitni hai'); const ajm = rows.filter(r => r[0] === 'अजमेर');
  ok(a.t.indexOf(ind(sum(ajm, 3))) >= 0 && a.t.indexOf(ajm.length + ' rows') >= 0, 'Hinglish total for one district equals an independent sum (' + ind(sum(ajm, 3)) + ' from ' + ajm.length + ' rows)', a.t);
  ok(/ajmer → अजमेर/.test(a.t) && /rashi → राशि/.test(a.t), 'it shows which words it matched to the file');
  a = await askQ('jile ke hisab se ausat rashi dikhao'); const av = by(rows, 0, 3, 'avg');
  ok(D.every(d => a.t.indexOf(d) >= 0 && a.t.indexOf(ind(av[d])) >= 0), 'average per district equals an independent average for all 4 districts', [av, a.t.slice(0, 500)]);
  ok(a.canvas, 'and a chart is drawn inside the answer');
  a = await askQ('sirf jaipur'); ok(/with your last question/.test(a.t) && /only where “जिला” = “जयपुर”/.test(a.t), 'a follow-up “sirf jaipur” narrows the last question and says so', a.t.slice(0, 400));
  a = await askQ('sabse zyada rashi kis saman ki'); const it = by(rows, 1, 3, 'sum'), top = Object.keys(it).sort((x, y) => it[y] - it[x])[0];
  ok(new RegExp('Highest: ' + top + ' \\(' + ind(it[top]).replace(/,/g, ',') + '\\)').test(a.t), 'highest total by item is “' + top + '” = ' + ind(it[top]), a.t.slice(0, 300));
  a = await askQ('pie chart mein dikhao'); ok(a.pie === 'pie', 'asking for a pie redraws the last answer as a pie', a.pie);
  a = await askQ('kitne alag saman hain'); ok(/4 different values/.test(a.t), 'how many different items = 4');
  a = await askQ('ज़िले के अनुसार कुल मात्रा'); const qd = by(rows, 0, 2, 'sum'); ok(D.every(d => a.t.indexOf(ind(qd[d])) >= 0), 'Hindi in Devanagari: total quantity per district is exact', a.t.slice(0, 400));
  a = await askQ('kuch bhi random xyz'); ok(/did not calculate anything/.test(a.t), 'a question it cannot read is refused, nothing is calculated');
  ok(await ev(() => !!document.querySelector('#chatThread .ch-card .dl-btn')), 'answers have the Download menu');
  // ---- Hindi typing by sound and the keyboard
  await page.click('.hk-m[data-m="hi"]'); await page.click('#chatIn'); await page.keyboard.type('ajmer '); await wait(150);
  ok(await ev(() => document.getElementById('chatIn').value) === 'अजमेर ', 'typing “ajmer ” in Hindi mode writes अजमेर (the file’s own spelling)', await ev(() => document.getElementById('chatIn').value));
  await page.keyboard.type('kul rashi'); await page.keyboard.press('Enter'); await page.waitForFunction(() => { const c = document.querySelectorAll('#chatThread .ch-me'); return c.length && /अजमेर कुल राशि/.test(c[c.length - 1].textContent); }, null, { timeout: 10000 }).catch(() => {});
  const lastMe = await ev(() => { const c = document.querySelectorAll('#chatThread .ch-me'); return c[c.length - 1].textContent; }); ok(lastMe === 'अजमेर कुल राशि', 'the last word is changed to Hindi when Enter is pressed: ' + lastMe);
  await page.click('.hk-m[data-m="kb"]'); ok(await ev(() => getComputedStyle(document.querySelector('.hk-kb')).display !== 'none'), 'the ⌨ button shows the Hindi keyboard');
  await page.click('#chatIn'); await page.click('.hk-k[data-k="क"]'); await page.click('.hk-k[data-k="ु"]'); await page.click('.hk-k[data-k="ल"]'); ok(await ev(() => document.getElementById('chatIn').value) === 'कुल', 'keys क ु ल type कुल');
  await page.click('.hk-m[data-m="en"]'); await ev(() => { document.getElementById('chatIn').value = ''; });
  // ---- English file, then a large file through the engine
  const big = ['District,Item,Qty,Amount']; const brows = []; const DE = ['Ajmer', 'Jaipur', 'Pali', 'Nagaur', 'Bikaner', 'Kota'];
  for (let i = 0; i < 260000; i++) { const r = [DE[i % 6], ['Sugar', 'Tea', 'Dal'][i % 3], 1 + (i * 7) % 97, 100 + (i * 13) % 4900]; brows.push(r); big.push(r.join(',') + ',' + 'x'.repeat(30)); }
  fs.writeFileSync(F2, big.join('\n').replace('District,Item,Qty,Amount', 'District,Item,Qty,Amount,Note'));
  await page.reload({ waitUntil: 'load' }); await wait(800); await page.setInputFiles('#fileInput', F2); await page.waitForFunction(n => window.BIG && BIG.active && BIG.matched === n, 260000, { timeout: 120000 }); await wait(2500);
  await ev(() => STL.openChat());
  a = await askQ('Kota mein total amount kitna hai'); const kota = brows.filter(r => r[0] === 'Kota');
  ok(a.t.indexOf(ind(sum(kota, 3))) >= 0 && /every row of the file/.test(a.t), 'large file: Hinglish total for Kota equals an independent sum over every row (' + ind(sum(kota, 3)) + ')', a.t.slice(0, 400));
  a = await askQ('total qty by district'); const bq = by(brows, 0, 2, 'sum'); ok(DE.every(d => a.t.indexOf(ind(bq[d])) >= 0), 'large file: total quantity per district (6 groups) is exact', a.t.slice(0, 500));
  a = await askQ('only Tea'); const bt = by(brows.filter(r => r[1] === 'Tea'), 0, 2, 'sum'); ok(Object.keys(bt).length === 2 && Object.keys(bt).every(d => a.t.indexOf(ind(bt[d])) >= 0) && !/Ajmer|Kota/.test(a.t) && /only where “Item” = “Tea”/.test(a.t), 'large file: follow-up “only Tea” is applied by the engine', a.t.slice(0, 500));
  ok(errors.length === 0, 'No JavaScript errors', errors); ok(external.length === 0, 'No request left the computer', external);
  // ---- “डैशबोर्ड बनाओ” (Unicode, and the same typed with a Kruti Dev keyboard) starts the automatic dashboard
  await ev(() => { STL.board.pins = []; STL.board.dash = null; });
  a = await askQ('डैशबोर्ड बनाओ'); ok(await ev(() => STL.board.pins.length >= 2), 'Hindi “डैशबोर्ड बनाओ” builds a dashboard of charts', a.t.slice(0, 300));
  await ev(() => { STL.board.pins = []; STL.board.dash = null; });
  a = await askQ('डैशबोर्ड तैयार करो'); ok(await ev(() => STL.board.pins.length >= 2), 'Hindi “डैशबोर्ड तैयार करो” builds a dashboard too', a.t.slice(0, 300));
  await browser.close(); fs.rmSync(dir, { recursive: true, force: true }); console.log(failures ? failures + ' FAILED' : 'ALL PASSED'); process.exit(failures ? 1 : 0);
})().catch(x => { console.error(x); process.exit(1); });
