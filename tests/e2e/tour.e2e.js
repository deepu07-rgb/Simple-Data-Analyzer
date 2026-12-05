/*
 * First run as a real person: the Terms screen comes first, and only after "I Accept" the Quick-start tour opens (6 cards).
 * The tour can be switched to हिन्दी on its own card, is not shown again after it is finished, and can be opened again from More → Quick start.
 *   STELLURA_HOME=/tmp/stl-home PORT=5077 python app.py ;  BASE=http://127.0.0.1:5077 node tests/e2e/tour.e2e.js
 */
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://127.0.0.1:5000';
let failures = 0; const ok = (c, m, x) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (c || x === undefined ? '' : '  -> ' + JSON.stringify(x).slice(0, 400))); if (!c) failures++; };
(async () => {
  const browser = await chromium.launch(); const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage(); const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => { window.__stelluraForceTerms = true; });   // act like a person (no automation shortcut)
  const ev = (f, a) => page.evaluate(f, a), wait = ms => page.waitForTimeout(ms);
  const tour = () => ev(() => ({ on: document.getElementById('dd-tour-overlay').classList.contains('active'), title: (document.getElementById('dd-tour-title') || {}).textContent, dots: document.querySelectorAll('.dd-tour-dot').length }));
  await page.goto(BASE + '/', { waitUntil: 'load' }); await wait(2500);
  ok(await ev(() => document.getElementById('termsModal').classList.contains('visible')), 'first run: the Terms screen is open');
  ok(!(await tour()).on, 'the tour does not start while the Terms screen is waiting');
  await page.click('#termsAccept'); await wait(2000);
  let t = await tour(); ok(t.on && /Welcome to Stellura/.test(t.title) && t.dots === 6, "after I Accept the Quick-start tour opens (6 cards)", t);
  await page.click('.dd-tour-btns .dd-tour-skip[title]'); await wait(500);
  t = await tour(); ok(/Stellura में आपका स्वागत है/.test(t.title) && (await ev(() => uiLanguage)) === 'hi', 'the language button on the card switches the tour (and the app) to हिन्दी', t);
  const bodies = [];
  for (let i = 0; i < 6; i++) { bodies.push(await ev(() => document.querySelector('.dd-tour-body').textContent)); await page.click('.dd-tour-next'); await wait(250); }
  ok(!(await tour()).on, 'pressing the last button closes the tour');
  ok(bodies.every(b => /[ऀ-ॿ]/.test(b)) && bodies.some(b => /डैशबोर्ड बनाओ/.test(b)) && bodies.some(b => /कृतिदेव/.test(b)), 'all 6 Hindi cards are in Hindi and mention the dashboard command and old-font reading', bodies.map(b => b.slice(0, 30)));
  ok(await ev(() => localStorage.getItem('sda_first_run')) === 'done', 'finishing is remembered');
  await page.reload({ waitUntil: 'load' }); await wait(2500); ok(!(await tour()).on, 'after a reload the tour is not shown again');
  await page.click('#p2OverflowBtn'); await page.click('text=Quick start'); await wait(600);
  t = await tour(); ok(t.on, 'More → Quick start opens it again', t);
  await page.keyboard.press('Escape'); await wait(300); ok(!(await tour()).on, 'Esc closes it');
  ok(errors.length === 0, 'No JavaScript errors', errors);
  await ev(() => setUiLanguage('en'));
  await browser.close(); console.log(failures ? failures + ' FAILED' : 'ALL PASSED'); process.exit(failures ? 1 : 0);
})().catch(x => { console.error(x); process.exit(1); });
