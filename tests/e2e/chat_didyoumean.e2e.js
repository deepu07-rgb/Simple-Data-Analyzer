/*
 * When the chat cannot read a question it offers “Did you mean …?” buttons built from the closest column / value names, and an opt-in list of
 * unanswered questions kept on this computer.
 *   STELLURA_HOME=/tmp/stl-home PORT=5082 python app.py ;  BASE=http://127.0.0.1:5082 node tests/e2e/chat_didyoumean.e2e.js
 */
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path');
const BASE = process.env.BASE || 'http://127.0.0.1:5000';
const S = ['Jaipur', 'Kota', 'Ajmer', 'Pali'], It = ['Rice', 'Wheat', 'Sugar', 'Oil', 'Tea'];
const rows = []; for (let i = 0; i < 200; i++) { const q = 1 + (i * 3) % 20, pr = 20 + (i * 29) % 480; rows.push([S[i % 4], It[(i * 3) % 5], q, pr, q * pr, `2025-${String(1 + (i * 7) % 12).padStart(2, '0')}-${String(1 + i % 28).padStart(2, '0')}`]); }
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stl-dym-')), F = path.join(dir, 'shop.csv'); fs.writeFileSync(F, 'Store,Item,Quantity,Price,Total_Bill,Date\n' + rows.map(r => r.join(',')).join('\n'));
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const browser = await chromium.launch(); const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage(); const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => { try { localStorage.setItem('stellura_tour_done', '1'); localStorage.setItem('sda_first_run', 'done'); localStorage.setItem('stellura_roles_auto', '0'); localStorage.removeItem('stellura_unanswered'); localStorage.removeItem('stellura_unanswered_on'); } catch (x) {} });
  await page.goto(BASE + '/', { waitUntil: 'load' }); await page.waitForTimeout(800);
  await page.setInputFiles('#fileInput', F); await page.waitForTimeout(2500); await page.click('#chatFab'); await page.waitForSelector('#chatPanel .ch-card'); await page.waitForTimeout(300);
  await page.waitForFunction(() => STL.chat.ctx, null, { timeout: 15000 });
  const guess = await page.evaluate(() => ({ typo: STL.chat.guesses('what is the totl biil amount', STL.chat.ctx), val: STL.chat.guesses('tell me about jaipor', STL.chat.ctx), none: STL.chat.guesses('qqqq zzzz', STL.chat.ctx) }));
  ok(guess.typo.some(g => /Total_Bill/.test(g[1])), 'a misspelt number name is guessed: ' + JSON.stringify(guess.typo.map(g => g[1])));
  ok(guess.val.some(g => /Jaipur/.test(g[1])), 'a misspelt value is guessed: ' + JSON.stringify(guess.val.map(g => g[1])));
  ok(guess.none.length >= 2 && guess.none.some(g => /look at first/.test(g[1])), 'with no match the first-look button is offered');
  const type = async q => { const n0 = await page.evaluate(() => document.querySelectorAll('#chatThread .ch-card').length); await page.click('#chatIn'); await page.keyboard.type(q, { delay: 3 }); await page.keyboard.press('Enter'); await page.waitForFunction(n => document.querySelectorAll('#chatThread .ch-card').length > n, n0, { timeout: 20000 }); await page.waitForTimeout(900); };
  await type('what about the totl biil of jaipor ?');
  let html = await page.evaluate(() => { const c = document.querySelectorAll('#chatThread .ch-card'); return c[c.length - 1].innerHTML; });
  ok(/Did you mean/.test(html) && /data-q="total Total_Bill"|data-q="total Total_Bill for Jaipur"/.test(html), 'the card shows “Did you mean” buttons');
  ok(!(await page.evaluate(() => localStorage.getItem('stellura_unanswered'))), 'nothing is logged until the person opts in');
  await page.click('#chatThread .ch-card:last-child [data-logon]');
  await type('qqqq zzzz');
  ok(await page.evaluate(() => (JSON.parse(localStorage.getItem('stellura_unanswered') || '[]')).indexOf('qqqq zzzz') >= 0), 'after opting in the unanswered question is kept on this computer');
  const btn = await page.$('#chatThread .ch-card:last-child .ch-acts button[data-q]'); ok(!!btn, 'buttons are present on the next card');
  if (btn) { const n0 = await page.evaluate(() => document.querySelectorAll('#chatThread .ch-card').length); await btn.click(); await page.waitForFunction(n => document.querySelectorAll('#chatThread .ch-card').length > n, n0, { timeout: 20000 }).catch(() => {}); await page.waitForTimeout(1200);
    const t = await page.evaluate(() => { const c = document.querySelectorAll('#chatThread .ch-card'); return c[c.length - 1].innerText; }); ok(/\d/.test(t) && !/could not match/i.test(t), 'pressing a button gives a real answer: ' + t.replace(/\s+/g, ' ').slice(0, 90)); }
  ok(errors.length === 0, 'no page errors ' + errors.join('|'));
  await browser.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})();
