/*
 * Saved dashboard recipes, on made-up staff lists (no real data):
 *   month 1: build a dashboard by typing, save it as a recipe
 *   month 2: open the new file, "run my … recipe" -> the same dashboard from the new rows, and what changed (e.g. L5: 40 → 52)
 *   also: "my recipes" lists it, a file without the columns reports what it skipped, "delete recipe" removes it
 *   STELLURA_HOME=/tmp/stl-home PORT=5089 python app.py ;  BASE=http://127.0.0.1:5089 node tests/e2e/recipes.e2e.js
 */
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path');
const BASE = process.env.BASE || 'http://127.0.0.1:5000';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stl-rec-'));
function csv(name, levels, extraCols) {
  const rows = [['Name', 'Pay level', 'Basic pay', 'Gender'].concat(extraCols ? [] : [])];
  levels.forEach((lv, i) => rows.push(['EMP ' + (i + 1), lv, String(20000 + (i % 10) * 3000), i % 4 === 0 ? 'Female' : 'Male']));
  const f = path.join(dir, name); fs.writeFileSync(f, '﻿' + rows.map(r => r.join(',')).join('\n')); return f;
}
const rep = (lv, n) => Array(n).fill(lv);
const A = csv('jan.csv', [].concat(rep('L5', 40), rep('L8', 30), rep('L10', 20), rep('L11', 10)));
const B = csv('feb.csv', [].concat(rep('L5', 52), rep('L8', 30), rep('L10', 18), rep('L11', 10), rep('L12', 3)));
const Wide = path.join(dir, 'narrow.csv'); fs.writeFileSync(Wide, 'a,b\n1,2\n3,4\n');
let fails = 0; const ok = (c, m, x) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (c || x === undefined ? '' : '  -> ' + String(x).slice(0, 900))); if (!c) fails++; };
(async () => {
  const browser = await chromium.launch(); const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage(); const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => { try { if (!sessionStorage.getItem('rec_init')) { localStorage.clear(); sessionStorage.setItem('rec_init', '1'); } localStorage.setItem('stellura_tour_done', '1'); localStorage.setItem('sda_first_run', 'done'); localStorage.setItem('stellura_roles_auto', '0'); } catch (x) {} });
  await page.goto(BASE + '/', { waitUntil: 'load' }); await page.waitForTimeout(800); await page.setInputFiles('#fileInput', A); await page.waitForTimeout(2500);
  await page.evaluate(() => STL.openChat()); await page.waitForSelector('#chatPanel .ch-card'); await page.waitForTimeout(500);
  const ask = async (q, ms) => { const n0 = await page.evaluate(() => document.querySelectorAll('#chatThread .ch-card').length); await page.click('#chatIn'); await page.keyboard.type(q, { delay: 2 }); await page.keyboard.press('Enter'); await page.waitForFunction(n => document.querySelectorAll('#chatThread .ch-card').length > n, n0, { timeout: 30000 }).catch(() => {}); await page.waitForTimeout(ms || 900); };
  const last = () => page.evaluate(() => { const c = document.querySelectorAll('#chatThread .ch-card'); return c.length ? c[c.length - 1].innerText : ''; });

  // ---- month 1
  await ask('save this dashboard as Empty one');
  ok(/no dashboard to save/i.test(await last()), 'saving with no dashboard says so');
  await ask('make a dashboard with the number of employees by column B', 4000);
  await ask('add the total number of employees as a headline number', 2500);
  await ask('add average column C by column B to the dashboard', 3000);
  await ask('call the dashboard Strength report', 1500);
  const pins1 = await page.evaluate(() => STL.dashboard.count());
  ok(pins1 === 2, 'two charts built by typing', pins1);
  await ask('save this dashboard as Monthly strength', 2500);
  let t = await last();
  ok(/Saved the recipe .Monthly strength/.test(t) && /make a dashboard/.test(t) && /Strength report/.test(t), 'the recipe is saved with its sentences and the title', t);
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('stellura_recipes') || '[]'));
  ok(stored.length === 1 && stored[0].steps.length === 4 && !/EMP \d/.test(JSON.stringify(stored)), 'only sentences and totals are stored, none of the rows', JSON.stringify(stored).slice(0, 500));
  await ask('my recipes', 800);
  ok(/Monthly strength/.test(await last()), '"my recipes" lists it');

  // ---- month 2: another file, same layout
  await page.setInputFiles('#fileInput', B); await page.waitForTimeout(3000);
  await page.evaluate(() => { const b = document.querySelector('[data-no],#chatPanel'); });
  await ask('run my Monthly strength recipe', 1000);
  await page.waitForFunction(() => /What changed since/.test(document.getElementById('chatThread').innerText), null, { timeout: 60000 }).catch(() => {});
  t = await page.evaluate(() => { const c = document.querySelectorAll('#chatThread [data-rc-done]'); return c.length ? c[c.length - 1].closest('.ch-card').innerText : ''; });
  ok(/Done: 4 of 4 steps/.test(t), 'every step of the recipe ran on the new file', t);
  ok(/L5\s+40\s+52/.test(t), 'what changed: L5 40 → 52', t);
  ok(/L10\s+20\s+18/.test(t) && /L12\s+not there\s+3/.test(t), 'what changed: L10 20 → 18 and the new level L12 (3)', t);
  ok(/Employees\s+100\s+113/.test(t) || /100\s+113/.test(t), 'the headline number moved 100 → 113', t);
  const after = await page.evaluate(() => ({ n: STL.dashboard.count(), title: STL.dashboard.get().title }));
  ok(after.n === 2 && after.title === 'Strength report', 'the new dashboard has the same two charts and title', JSON.stringify(after));

  // run again: nothing changed
  await ask('run my Monthly strength recipe', 1000);
  await page.waitForFunction(() => document.querySelectorAll('#chatThread [data-rc-done]').length >= 2 && /Nothing changed/.test(document.getElementById('chatThread').innerText), null, { timeout: 60000 }).catch(() => {});
  ok(/Nothing changed/.test(await page.evaluate(() => document.getElementById('chatThread').innerText)), 'running it again on the same file says nothing changed');

  // ---- a file without the columns
  await page.setInputFiles('#fileInput', Wide); await page.waitForTimeout(2500);
  await ask('run my Monthly strength recipe', 1000);
  await page.waitForFunction(() => /What changed since/.test(Array.from(document.querySelectorAll('#chatThread [data-rc-done]')).pop().innerText), null, { timeout: 60000 }).catch(() => {});
  t = await page.evaluate(() => Array.from(document.querySelectorAll('#chatThread [data-rc-done]')).pop().closest('.ch-card').innerText);
  ok(/Skipped|was .Pay level|⚠/.test(t), 'a file with other columns is warned about, not silently run', t);

  // ---- delete
  await ask('delete recipe Monthly strength', 800);
  ok(/Deleted the recipe/.test(await last()) && (await page.evaluate(() => JSON.parse(localStorage.getItem('stellura_recipes') || '[]').length)) === 0, 'delete removes it');
  await ask('run my Monthly strength recipe', 800);
  ok(/no recipe called/i.test(await last()), 'running a deleted recipe says there is none');
  ok(errors.length === 0, 'no page errors', errors.join(' | '));
  await browser.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})();
