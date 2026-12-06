/*
 * The chat panel: beside the page (not on top of it), resizable with the mouse, minimisable, and the contents follow.
 *   - open on a wide screen: the page gets a right margin the width of the chat, so nothing it shows is hidden
 *   - dragging the left edge changes the width (kept between 300px and 70% of the screen) and the page follows; the width is remembered
 *   - the keyboard works on the edge too (arrows), double-click resets
 *   - minimise leaves a small bar, gives the page its full width back, and a click on the bar brings the chat back with the conversation intact
 *   - close gives the width back too; a narrow screen keeps the old overlay (no margin)
 *   - charts and the table inside the chat keep fitting while it is narrowed
 *   STELLURA_HOME=/tmp/stl-home PORT=5091 python app.py ;  BASE=http://127.0.0.1:5091 node tests/e2e/chat_dock.e2e.js
 */
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path');
const BASE = process.env.BASE || 'http://127.0.0.1:5000', SHOT = process.env.SHOT || '';
const rows = [['Name', 'Designation', 'Pay level', 'Basic pay']];
for (let i = 0; i < 60; i++) rows.push(['EMP ' + (i + 1), i % 3 ? 'Constable' : 'Head Constable', i < 20 ? 'L5' : i < 45 ? 'L8' : 'L10', String(20000 + i * 1000)]);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stl-dock-')), F = path.join(dir, 'staff.csv'); fs.writeFileSync(F, '﻿' + rows.map(r => r.join(',')).join('\n'));
let fails = 0; const ok = (c, m, x) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (c || x === undefined ? '' : '  -> ' + String(x).slice(0, 500))); if (!c) fails++; };
(async () => {
  const browser = await chromium.launch(); const errors = [];
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } }); const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => { try { localStorage.setItem('stellura_tour_done', '1'); localStorage.setItem('sda_first_run', 'done'); localStorage.setItem('stellura_roles_auto', '0'); } catch (x) {} });
  await page.goto(BASE + '/', { waitUntil: 'load' }); await page.waitForTimeout(800); await page.setInputFiles('#fileInput', F); await page.waitForTimeout(2500);
  const geo = () => page.evaluate(() => { const p = document.getElementById('chatPanel'); if (!p || p.style.display === 'none') return { open: false, bodyMargin: parseFloat(getComputedStyle(document.body).marginRight) }; const r = p.getBoundingClientRect(); return { open: true, w: Math.round(r.width), left: Math.round(r.left), top: Math.round(r.top), h: Math.round(r.height), min: p.classList.contains('min'), bodyMargin: parseFloat(getComputedStyle(document.body).marginRight), docked: document.body.classList.contains('chat-docked'), pageW: document.documentElement.scrollWidth }; });
  const mainW = await page.evaluate(() => document.body.getBoundingClientRect().width);
  await page.evaluate(() => STL.openChat()); await page.waitForSelector('#chatGrip'); await page.waitForTimeout(500);
  let g = await geo();
  ok(g.docked && g.w >= 380 && g.w <= 460 && Math.abs(g.bodyMargin - g.w) <= 1, 'wide screen: the chat sits beside the page (the page gives up exactly its width)', JSON.stringify(g));
  const narrower = await page.evaluate(() => document.body.getBoundingClientRect().width);
  ok(narrower < mainW - 350 && g.pageW <= 1440, 'the page shrank to the space left, with no sideways scrolling', narrower + ' vs ' + mainW + ' / ' + g.pageW);
  if (SHOT) await page.screenshot({ path: SHOT + '-1-docked.png' });

  // drag the edge to make it wider, then narrower
  const grip = await page.locator('#chatGrip').boundingBox(); const gy = grip.y + grip.height / 2;
  await page.mouse.move(grip.x + 5, gy); await page.mouse.down(); await page.mouse.move(grip.x - 150, gy, { steps: 8 }); await page.mouse.up(); await page.waitForTimeout(200);
  g = await geo(); ok(g.w >= 560 && g.w <= 600 && Math.abs(g.bodyMargin - g.w) <= 1, 'dragging the left edge to the left makes the chat wider and the page follows', JSON.stringify(g));
  ok((await page.evaluate(() => localStorage.getItem('stellura_chat_w'))) === String(g.w), 'the chosen width is remembered');
  const grip2 = await page.locator('#chatGrip').boundingBox();
  await page.mouse.move(grip2.x + 5, gy); await page.mouse.down(); await page.mouse.move(grip2.x + 600, gy, { steps: 8 }); await page.mouse.up(); await page.waitForTimeout(200);
  g = await geo(); ok(g.w === 300, 'it cannot be made narrower than 300px', JSON.stringify(g));
  const grip3 = await page.locator('#chatGrip').boundingBox();
  await page.mouse.move(grip3.x + 5, gy); await page.mouse.down(); await page.mouse.move(100, gy, { steps: 8 }); await page.mouse.up(); await page.waitForTimeout(200);
  g = await geo(); ok(g.w <= Math.round(1440 * 0.7) && g.w >= 1000, 'it cannot take more than 70% of the screen, so the work area is never lost', JSON.stringify(g));
  await page.focus('#chatGrip'); await page.keyboard.press('Home'); await page.waitForTimeout(150); g = await geo(); ok(g.w === 420, 'Home on the edge resets the width', JSON.stringify(g));
  await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(150); const g4 = await geo(); ok(g4.w === 444, 'arrow keys resize it too', JSON.stringify(g4));
  await page.dblclick('#chatGrip'); await page.waitForTimeout(150); g = await geo(); ok(g.w === 420, 'double-click on the edge resets the width', JSON.stringify(g));

  // an answer, then minimise and come back
  await page.click('#chatIn'); await page.keyboard.type('how many in L5'); await page.keyboard.press('Enter'); await page.waitForTimeout(2200);
  const before = await page.evaluate(() => document.querySelectorAll('#chatThread .ch-card').length);
  await page.click('#chatMin'); await page.waitForTimeout(200); g = await geo();
  ok(g.min && g.w <= 330 && g.h < 80 && g.bodyMargin === 0 && !g.docked, 'minimise leaves a small bar and gives the page its full width back', JSON.stringify(g));
  ok(g.left > 1000 && g.top > 700, 'the bar sits at the bottom right', JSON.stringify(g));
  if (SHOT) await page.screenshot({ path: SHOT + '-2-minimised.png' });
  await page.click('#chatPanel .ch-head b'); await page.waitForTimeout(250); g = await geo();
  ok(!g.min && g.docked && g.w === 420, 'a click on the bar brings the chat back, docked at the same width', JSON.stringify(g));
  ok((await page.evaluate(() => document.querySelectorAll('#chatThread .ch-card').length)) === before, 'and the conversation is still there');
  await page.click('#chatMin'); await page.click('#chatMin'); await page.waitForTimeout(200);
  ok(!(await geo()).min, 'the minimise button toggles');

  // a chart inside the chat narrows with the panel
  await page.click('#chatIn'); await page.keyboard.type('pie chart of basic pay by pay level'); await page.keyboard.press('Enter'); await page.waitForTimeout(3500);
  const cw = () => page.evaluate(() => { const c = document.querySelector('#chatThread .ch-chart canvas'); const t = document.getElementById('chatThread'); return c ? { c: Math.round(c.getBoundingClientRect().width), t: t.clientWidth, over: t.scrollWidth > t.clientWidth + 1 } : null; });
  const w1 = await cw(); ok(w1 && !w1.over, 'a chart in the chat fits the panel', JSON.stringify(w1));
  const gg = await page.locator('#chatGrip').boundingBox(); await page.mouse.move(gg.x + 5, gy); await page.mouse.down(); await page.mouse.move(gg.x + 110, gy, { steps: 6 }); await page.mouse.up(); await page.waitForTimeout(500);
  const w2 = await cw(); ok(w2 && w2.c < w1.c - 60 && !w2.over, 'narrowing the chat narrows the chart inside it (no sideways scroll)', JSON.stringify([w1, w2]));
  if (SHOT) await page.screenshot({ path: SHOT + '-3-narrow.png' });

  // close
  await page.click('#chatX'); await page.waitForTimeout(200); g = await geo(); ok(!g.open && g.bodyMargin === 0, 'closing gives the page its full width back', JSON.stringify(g));
  ok(await page.evaluate(() => getComputedStyle(document.getElementById('chatFab')).display !== 'none'), 'the 💬 button comes back');
  await page.evaluate(() => STL.openChat()); await page.waitForTimeout(250); g = await geo(); ok(g.open && g.docked && g.w >= 300, 'and it opens again at the chosen width', JSON.stringify(g));

  // narrow screen: overlay, no margin
  await page.setViewportSize({ width: 760, height: 900 }); await page.waitForTimeout(400); g = await geo();
  ok(g.open && !g.docked && g.bodyMargin === 0 && g.w <= 760, 'on a narrow screen it stays an overlay and never takes the page margin', JSON.stringify(g));
  await page.setViewportSize({ width: 1440, height: 900 }); await page.waitForTimeout(400); g = await geo(); ok(g.docked && g.bodyMargin === g.w, 'back on a wide screen it docks again', JSON.stringify(g));
  ok(errors.length === 0, 'no page errors', errors.join(' | '));
  await browser.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})();
