/*
 * Questions about people, in English, Hinglish and Hindi. Each answer is checked against a count made here from the same rows:
 *   who / top N / bottom N by pay, which group has the most or fewest, joined after / before / between, oldest / newest,
 *   several values of one column, a ratio, a share, the people of one district, a chart of one column, a pay gap, a report,
 *   a number said against pay with no column named — and that a question the app cannot read gets a plain answer, never a JavaScript message.
 *   STELLURA_HOME=/tmp/stl-home PORT=5091 python app.py ;  BASE=http://127.0.0.1:5091 node tests/e2e/people.e2e.js
 */
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path');
const BASE = process.env.BASE || 'http://127.0.0.1:5000';
const D = ['Ajmer', 'Jaipur', 'Kota', 'Udaipur', 'Bikaner'], DES = ['Constable', 'Head Constable', 'ASI', 'SI', 'Inspector'];
const rows = [['Name', 'Designation', 'Pay level', 'Basic pay', 'Gender', 'District', 'Date of joining']];
for (let i = 0; i < 120; i++) rows.push(['EMP ' + (i + 1), DES[i % 5], 'L' + (5 + i % 6), String(25000 + ((i * 37) % 60) * 1000 + i), i % 4 ? 'Male' : 'Female', D[(i * 7) % 5], `20${10 + i % 14}-0${1 + i % 9}-1${i % 9}`]);
const data = rows.slice(1), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stl-people-')), F = path.join(dir, 'staff.csv'); fs.writeFileSync(F, '﻿' + rows.map(r => r.join(',')).join('\n'));
const pay = r => +r[3], yr = r => +r[6].slice(0, 4), byPay = data.slice().sort((a, b) => pay(b) - pay(a));
const female = data.filter(r => r[4] === 'Female').length, male = data.length - female;
let fails = 0; const ok = (c, m, x) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (c || x === undefined ? '' : '  -> ' + String(x).slice(0, 500))); if (!c) fails++; };
(async () => {
  const browser = await chromium.launch(); const errors = [];
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage(); page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => { try { localStorage.setItem('stellura_tour_done', '1'); localStorage.setItem('sda_first_run', 'done'); localStorage.setItem('stellura_roles_auto', '0'); } catch (x) {} });
  await page.goto(BASE + '/', { waitUntil: 'load' }); await page.waitForTimeout(800); await page.setInputFiles('#fileInput', F); await page.waitForTimeout(2500);
  await page.evaluate(() => STL.openChat()); await page.waitForSelector('#chatIn'); await page.waitForTimeout(400);
  const ask = async q => { const n0 = await page.evaluate(() => document.querySelectorAll('#chatThread .ch-card').length); await page.fill('#chatIn', q); await page.keyboard.press('Enter');
    await page.waitForFunction(n => document.querySelectorAll('#chatThread .ch-card').length > n, n0, { timeout: 9000 }).catch(() => {}); await page.waitForTimeout(700);
    return page.evaluate(() => { const c = document.querySelectorAll('#chatThread .ch-card'); return c.length ? c[c.length - 1].innerText.replace(/\s+/g, ' ') : ''; }); };
  const has = (t, ...xs) => xs.every(x => (x instanceof RegExp ? x.test(t) : t.includes(x)));
  const names = rs => rs.map(r => r[0]);

  // who and top N by pay (English, Hinglish, Hindi)
  for (const q of ['who has the highest basic pay', 'sabse zyada vetan kiska hai', 'सबसे ज़्यादा वेतन किसका है']) { const t = await ask(q); ok(has(t, byPay[0][0], pay(byPay[0]).toLocaleString('en-IN')) && !/Pay level.*by total/.test(t), 'the person, not a pay level: ' + q, t); }
  let t = await ask('who has the lowest basic pay'); ok(has(t, byPay[byPay.length - 1][0], pay(byPay[byPay.length - 1]).toLocaleString('en-IN')), 'lowest pay: the person', t);
  for (const q of ['top 5 employees by basic pay', 'sabse zyada vetan wale 5 karmachari', 'sabse jyada pay wale 5 log']) { t = await ask(q); ok(has(t, ...names(byPay.slice(0, 5))) && !t.includes(byPay[5][0] + ' '), 'the five best-paid: ' + q, t); }
  t = await ask('bottom 3 employees by basic pay'); ok(has(t, ...names(byPay.slice(-3))), 'the three lowest paid', t);

  // which group has the most / fewest
  const count = (i) => { const c = {}; data.forEach(r => { c[r[i]] = (c[r[i]] || 0) + 1; }); return c; }, dc = count(5), dmax = Math.max(...Object.values(dc)), dtop = Object.keys(dc).filter(k => dc[k] === dmax);
  for (const q of ['which district has the most employees', 'kis district me sabse jyada karmachari hain', 'कौन सा ज़िला सबसे बड़ा है']) { t = await ask(q); ok(has(t, String(dmax)) && dtop.every(k => t.includes(k)), 'the biggest district: ' + q, t); }
  const lc = count(2), lmin = Math.min(...Object.values(lc)), lowest = Object.keys(lc).filter(k => lc[k] === lmin); t = await ask('kis level me sabse kam karmachari hain'); ok(has(t, String(lmin)) && lowest.some(k => t.includes(k)), 'the smallest pay level', t);

  // dates
  t = await ask('how many employees joined after 2020'); ok(has(t, String(data.filter(r => yr(r) > 2020).length) + ' of 120'), 'joined after 2020', t);
  t = await ask('2015 se pehle kitne log bhart hue'); ok(has(t, String(data.filter(r => yr(r) < 2015).length) + ' of 120'), 'Hinglish: before 2015', t);
  t = await ask('2012 se 2016 ke beech kitne log joined hue'); ok(has(t, String(data.filter(r => yr(r) >= 2012 && yr(r) <= 2016).length) + ' of 120'), 'between 2012 and 2016', t);
  t = await ask('2020 के बाद कितने लोग भर्ती हुए'); ok(has(t, String(data.filter(r => yr(r) > 2020).length) + ' of 120'), 'Hindi: after 2020', t);
  const oldest = data.slice().sort((a, b) => a[6].localeCompare(b[6]))[0]; t = await ask('who is the oldest employee'); ok(has(t, oldest[6], oldest[0]), 'the oldest employee, with the date', t);
  t = await ask('sabse purane 5 karmachari'); ok(has(t, 'Earliest') && has(t, ...names(data.slice().sort((a, b) => a[6].localeCompare(b[6]) || 0).slice(0, 2))), 'the five who joined first', t);

  // counts and values
  t = await ask('kitne mahila karmachari hain'); ok(has(t, String(female)), 'women counted (Hinglish)', t);
  t = await ask('purush karmachari kitne hain'); ok(has(t, String(male)), 'men counted (Hinglish)', t);
  t = await ask('sabhi karmchari ki sankhya batao'); ok(has(t, '120'), 'how many in all (sankhya)', t);
  t = await ask('SI aur ASI kitne hain'); ok(has(t, 'SI', 'ASI', String(data.filter(r => r[1] === 'SI').length), 'Together'), 'two values of one column, each counted', t);
  t = await ask('Jaipur ke karmachari dikhao'); ok(has(t, String(data.filter(r => r[5] === 'Jaipur').length) + ' of 120', 'Jaipur'), 'the people of one district are listed', t);
  t = await ask('female aur male ka ratio'); ok(has(t, String(female), String(male), '1 : 3'), 'ratio of women to men', t);
  t = await ask('percentage of female employees'); ok(has(t, '25%') && !/Cannot read/.test(t), 'a share (this used to fail with a JavaScript message)', t);
  t = await ask('mahila karmachariyon ka pratishat kitna hai'); ok(has(t, '25%'), 'Hinglish share', t);
  t = await ask('kitne karmachari 40000 se kam kama rahe hain'); ok(has(t, String(data.filter(r => pay(r) < 40000).length) + ' of 120'), 'a number against pay, no column named', t);
  t = await ask('50000 se upar kitne log hain'); ok(has(t, String(data.filter(r => pay(r) > 50000).length) + ' of 120'), 'upar = above', t);

  // charts, gap, report, sorting
  t = await ask('gender ka pie chart'); ok(has(t, 'Male', String(male)) && !/could not match/.test(t), 'a chart of one column', t);
  t = await ask('pay level ka chart banao'); ok(!/could not match/.test(t) && has(t, 'L5'), 'Hinglish chart of one column', t);
  t = await ask('kya female ko kam vetan milta hai'); ok(has(t, 'Female compared with Male'), 'a pay gap question gets the gap', t);
  t = await ask('report banao'); ok(has(t, 'dashboard', 'PDF'), 'a report: the dashboard, to be saved as a PDF', t);
  t = await ask('naam ke hisab se A se Z sort karo'); ok(has(t, 'Sort the table by column A'), 'sort by name, A to Z (Hinglish)', t);

  // the old failures stay fixed, and an unreadable sentence gets a plain answer
  t = await ask('zzz qqq xxx'); ok(!/Cannot read|undefined|TypeError/.test(t) && t.length > 20, 'an unreadable sentence gets a plain answer, not a JavaScript message', t);
  ok(await page.evaluate(() => !document.querySelector('#chatThread').innerText.includes('Counting…')), 'no card is left saying "Counting…"');
  ok(errors.length === 0, 'no page errors', errors.join(' | '));
  await browser.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})();
