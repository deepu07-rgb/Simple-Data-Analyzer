/*
 * The printable quick-start card (Hindi + English, one A4 page): opens from More, shows the logo and the credit,
 * fits one page when printed, and every shortcut printed on it really exists in the app.
 *   STELLURA_HOME=/tmp/stl-home PORT=5078 python app.py ;  BASE=http://127.0.0.1:5078 node tests/e2e/quickstart.e2e.js
 */
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://127.0.0.1:5000';
let failures = 0; const ok = (c, m, x) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (c || x === undefined ? '' : '  -> ' + JSON.stringify(x).slice(0, 400))); if (!c) failures++; };
(async () => {
  const browser = await chromium.launch(); const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } }); const page = await ctx.newPage(); const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => { localStorage.setItem('stellura_tour_done', '1'); localStorage.setItem('sda_first_run', 'done'); });
  const wait = ms => page.waitForTimeout(ms);
  await page.goto(BASE + '/', { waitUntil: 'load' }); await wait(2500);
  await page.click('#p2OverflowBtn');
  const [card] = await Promise.all([ctx.waitForEvent('page'), page.click('text=Printable quick-start card')]);
  await card.waitForLoadState('networkidle'); await card.evaluate(() => document.fonts.ready);
  ok(/\/static\/guide\/quickstart\.html$/.test(card.url()), 'More → Printable quick-start card opens the card in a new tab', card.url());
  const txt = await card.evaluate(() => document.body.innerText);
  ok(/Neeraj Purohit/.test(txt) && /purohitneeraj87@gmail\.com/.test(txt), 'the card carries the developer credit exactly as required');
  ok(!/Senior Assistant/i.test(txt), 'the credit has no designation');
  ok(/[ऀ-ॿ]/.test(txt) && /Quick start/.test(txt) && /व्यावसायिक उपयोग निषिद्ध/.test(txt), 'both languages are present, with the non-commercial notice');
  const logo = await card.evaluate(() => { const i = document.querySelector('header img'); return { ok: i.complete && i.naturalWidth > 0, w: i.naturalWidth }; });
  ok(logo.ok, 'the logo loads', logo);
  const fit = await card.evaluate(() => { const p = document.querySelector('.page'); return { client: p.clientHeight, scroll: p.scrollHeight, mm: p.clientHeight / 96 * 25.4 }; });
  ok(fit.scroll <= fit.client + 1, 'nothing overflows the A4 page (no content cut off)', fit);
  await card.emulateMedia({ media: 'print' });
  ok(await card.evaluate(() => getComputedStyle(document.querySelector('.noprint')).display === 'none'), 'the on-screen Print hint is hidden when printing');
  // The printed shortcuts are real
  const src = await (await ctx.request.get(BASE + '/')).text();
  for (const k of ["case 'o'", "case 's'", "case 'z'", "case 'f'", "case '/'"]) ok(src.includes(k), 'the app handles the shortcut printed on the card: ' + k);
  const pdf = await ctx.request.get(BASE + '/static/guide/quickstart.html'); ok(pdf.ok(), 'the card is served by the app');
  ok(errors.length === 0, 'no JavaScript errors', errors);
  await browser.close(); console.log(failures ? failures + ' FAILED' : 'ALL PASSED'); process.exit(failures ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
