/*
 * Terms of Use / EULA screen, the bottom-right developer credit, and the logo:
 *   - first run (a real person, not an automated browser): the Terms screen opens and cannot be closed with Esc or a click outside; Decline keeps it open; Accept closes it and is remembered
 *   - the saved choice survives a reload; a newer version asks again
 *   - About / Terms opens from the footer credit and the More menu and shows the licence text (non-commercial, Neeraj Purohit)
 *   - the credit sits at the bottom right, shows only Neeraj Purohit's email, and the old extra email is gone
 *   - the logo is served and used as the page icon and header mark
 *   STELLURA_HOME=/tmp/stl-home PORT=5073 python app.py ;  BASE=http://127.0.0.1:5073 node tests/e2e/terms.e2e.js
 */
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://127.0.0.1:5000', SHOT = process.env.SHOT || '';
let failures = 0; const ok = (c, m, x) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (c || x === undefined ? '' : '  -> ' + JSON.stringify(x).slice(0, 400))); if (!c) failures++; };
(async () => {
  const browser = await chromium.launch(); const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } }); const page = await ctx.newPage(); const errors = [], external = [];
  await page.route('**/*', r => /^(https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/|data:|blob:|about:)/.test(r.request().url()) ? r.continue() : (external.push(r.request().url()), r.abort()));
  page.on('pageerror', e => errors.push(e.message));
  // pretend to be a person: the Terms screen is skipped for automated browsers unless told otherwise
  await page.addInitScript(() => { window.__stelluraForceTerms = true; try { localStorage.setItem('stellura_tour_done', '1'); localStorage.setItem('sda_first_run', 'done'); localStorage.setItem('stellura_roles_auto', '0'); } catch (x) {} });
  const vis = () => page.evaluate(() => document.getElementById('termsModal').classList.contains('visible'));
  await page.goto(BASE + '/', { waitUntil: 'load' }); await page.waitForTimeout(1200);
  ok(await vis(), 'first run: the Terms screen opens');
  const body = await page.evaluate(() => document.getElementById('termsBody').innerText);
  ok(/non-commercial/i.test(body) && /Neeraj Purohit/.test(body) && /Commercial use of the Software is prohibited/.test(body), 'it shows the licence text: non-commercial only, Neeraj Purohit', body.slice(0, 200));
  ok(/सरल हिन्दी सार/.test(body), 'the Hindi summary is part of it');
  ok(await page.evaluate(() => getComputedStyle(document.getElementById('termsAbout')).display === 'none' && getComputedStyle(document.getElementById('termsTabs')).display !== 'none'), 'on the first-run screen the language tabs show and the About block does not');
  ok(!/DRAFT|\[confirm|confirm\]/i.test(body) && !/Before you publish/.test(body), 'no draft markers or author notes in the shipped text');
  await page.keyboard.press('Escape'); await page.waitForTimeout(200); ok(await vis(), 'Esc does not close it before accepting');
  await page.mouse.click(5, 5); await page.waitForTimeout(200); ok(await vis(), 'a click outside does not close it');
  await page.click('#termsDecline'); await page.waitForTimeout(200); ok(await vis() && /cannot be used without accepting/.test(await page.innerText('#termsNote')), 'Decline keeps the screen and explains');
  ok(await page.evaluate(() => localStorage.getItem('stellura_eula_v1')) === null, 'nothing is remembered until Accept');
  await page.click('#termsAccept'); await page.waitForTimeout(200); ok(!(await vis()), 'Accept closes it');
  ok(await page.evaluate(() => localStorage.getItem('stellura_eula_v1')) === await page.evaluate(() => TERMS.version()), 'the accepted version is remembered');
  await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(1000); ok(!(await vis()), 'after a reload it does not ask again');
  await page.evaluate(() => localStorage.setItem('stellura_eula_v1', '0.9')); await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(1000); ok(await vis(), 'a different (older) accepted version asks again');
  await page.click('#termsAccept'); await page.waitForTimeout(200);
  // ---- credit at the bottom right
  const c = await page.evaluate(() => { const e = document.getElementById('statusCredit'), r = e.getBoundingClientRect(), s = document.getElementById('statusbar').getBoundingClientRect(); return { text: e.innerText, right: r.right, left: r.left, vw: innerWidth, sTop: s.top, sBottom: s.bottom, top: r.top, bottom: r.bottom, mail: (e.querySelector('a[href^="mailto"]') || {}).href }; });
  ok(/Developed by Neeraj Purohit/.test(c.text) && /purohitneeraj87@gmail\.com/.test(c.text), 'status bar credit: Developed by Neeraj Purohit + email', c.text);
  ok(c.mail === 'mailto:purohitneeraj87@gmail.com', 'the email is a mailto link', c.mail);
  ok(c.right > c.vw - 40 && c.top >= c.sTop - 1 && c.bottom <= c.sBottom + 1, 'it is at the bottom-right corner', c);
  const all = await page.evaluate(() => document.documentElement.innerHTML);
  ok(!/rajasthan\.in/i.test(await page.evaluate(() => document.getElementById('statusbar').innerText + [...document.querySelectorAll('.welcome-footer')].map(e => e.innerHTML).join(''))), 'the old extra email (rajasthan.in) is gone from every credit');
  ok(!/Senior Assistant/.test(await page.evaluate(() => document.getElementById('statusbar').innerText + document.querySelector('.welcome-footer').innerText)), 'no "Senior Assistant" in the credits');
  // ---- About from the credit and from the More menu
  await page.click('#statusCredit a[onclick*="TERMS.open"]'); await page.waitForTimeout(400); ok(await vis(), 'About/Terms opens from the footer link');
  ok((await page.innerText('#termsActions')).includes('Close') && !(await page.$('#termsDecline')), 'in About mode there is just Close');
  await page.keyboard.press('Escape'); await page.waitForTimeout(200); ok(!(await vis()), 'Esc closes About');
  await page.click('#p2OverflowBtn'); await page.click('text=About & Terms of Use'); await page.waitForTimeout(400); ok(await vis(), 'About/Terms opens from the More menu');
  // ---- About: version and how to get an update; the Hindi text
  const health = await (await page.request.get(BASE + '/api/health')).json();
  const ab = await page.evaluate(() => ({ t: document.getElementById('termsAbout').innerText, ver: document.getElementById('taVer').textContent, mail: document.getElementById('taMail').href, shown: getComputedStyle(document.getElementById('termsAbout')).display }));
  ok(ab.ver === health.version && /^\d+\.\d+\.\d+$/.test(ab.ver) && /Version/.test(ab.t), 'About shows the version number, the same as the server reports (' + ab.ver + ')', ab);
  ok(/Neeraj Purohit/.test(ab.t) && /non-commercial/.test(ab.t) && /Terms version\s*1\.1/.test(ab.t), 'About shows the developer, the licence and the terms version', ab.t);
  ok(/cannot look for a newer version/.test(ab.t) && /^mailto:purohitneeraj87@gmail\.com\?subject=/.test(ab.mail) && decodeURIComponent(ab.mail).includes('version ' + health.version), 'the update note explains the app is offline and gives an e-mail link that carries the version', ab.mail);
  ok(await page.evaluate(() => document.querySelector('#termsTabs button[data-l=en]').classList.contains('on')), 'the English tab is selected by default');
  // ---- Check my installation
  ok(await page.evaluate(() => { const l = document.getElementById('taTrouble'); return !!l && /troubleshooting\.html$/.test(l.getAttribute('href')) && l.target === '_blank'; }), 'About has a link to the Troubleshooting page');
  await page.click('#taCheck'); await page.waitForSelector('#taCheckOut .tc-head', { timeout: 15000 });
  let ck = await page.evaluate(() => ({ head: document.querySelector('#taCheckOut .tc-head').innerText, items: [...document.querySelectorAll('#taCheckOut .tc-list li')].map(l => l.innerText) }));
  ok(/All good/.test(ck.head) && ck.items.length >= 7 && ck.items.every(t => /^[✔⚠✖ℹ]/.test(t)) && ck.items.some(t => /Python parts/.test(t)) && ck.items.some(t => /saved in/.test(t)), 'Check my installation: all good, with one line per check (files, parts, saving, disk, terms, AI)', ck);
  await page.click('#termsTabs button[data-l="hi"]'); await page.waitForTimeout(500);
  ck = await page.evaluate(() => ({ head: document.querySelector('#taCheckOut .tc-head').innerText, items: [...document.querySelectorAll('#taCheckOut .tc-list li')].map(l => l.innerText) }));
  ok(/सब ठीक है/.test(ck.head) && ck.items.every(t => /[ऀ-ॿ]/.test(t)), 'switching to हिन्दी shows the same check result in Hindi (no new request needed)', ck);
  await page.click('#taCopy'); await page.waitForTimeout(300); ok(/कॉपी हो गया/.test(await page.innerText('#taCopy')), 'Copy report works');
  await page.click('#termsTabs button[data-l="en"]'); await page.waitForTimeout(300);
  await page.route('**/api/selfcheck', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ app_version: '2.3.0', python: '3', platform: 'x', folder: '/x', data_folder: '/y', summary: { ok: 1, warn: 0, fail: 1, info: 0 }, checks: [{ id: 'a', level: 'ok', en: 'Fine.', hi: 'ठीक।' }, { id: 'libs', level: 'fail', en: 'Missing files in static/js: echarts.min.js (charts).', hi: 'static/js में फ़ाइलें नहीं मिलीं: echarts.min.js' }] }) }));
  await page.click('#taCheck'); await page.waitForTimeout(500);
  ck = await page.evaluate(() => ({ head: document.querySelector('#taCheckOut .tc-head').className + ' ' + document.querySelector('#taCheckOut .tc-head').innerText, items: [...document.querySelectorAll('#taCheckOut .tc-list li')].map(l => l.innerText + '|' + l.className) }));
  ok(/tc-fail 1 problem found/.test(ck.head) && /Missing files in static\/js/.test(ck.items[1]) && /tc-fail/.test(ck.items[1]), 'a missing file is shown as a problem, with what to do', ck);
  await page.unroute('**/api/selfcheck');
  await page.click('#termsTabs button[data-l="hi"]'); await page.waitForTimeout(500);
  const hib = await page.evaluate(() => document.getElementById('termsBody').innerText);
  ok(/उपयोग की शर्तें और अंतिम-उपयोगकर्ता लाइसेंस समझौता/.test(hib) && /सॉफ़्टवेयर का व्यावसायिक उपयोग निषिद्ध है/.test(hib) && /नीरज पुरोहित/.test(hib) && /अंग्रेज़ी पाठ/.test(hib), 'the Hindi tab shows the full Hindi agreement (non-commercial, developer, English text prevails)', hib.slice(0, 200));
  ok((hib.match(/^\d+\. /gm) || []).length > 20 || (await page.evaluate(() => document.querySelectorAll('#termsBody h5').length)) >= 14, 'the Hindi text has all 14 sections');
  await page.click('#termsTabs button[data-l="en"]'); await page.waitForTimeout(300);
  ok(/non-commercial/i.test(await page.evaluate(() => document.getElementById('termsBody').innerText)), 'switching back to English works');
  ok((await (await page.request.get(BASE + '/api/terms?lang=hi')).json()).lang === 'hi', '/api/terms?lang=hi serves the Hindi text');
  await page.click('#termsClose'); await page.evaluate(() => { uiLanguage = 'hi'; TERMS.open(); }); await page.waitForTimeout(600);
  ok(await page.evaluate(() => document.querySelector('#termsTabs button[data-l=hi]').classList.contains('on') && /शर्तें/.test(document.getElementById('termsBody').innerText) && /संस्करण/.test(document.getElementById('termsAbout').innerText)), 'with the Hindi interface the Terms and About open in Hindi');
  await page.evaluate(() => { uiLanguage = 'en'; TERMS.open(); }); await page.waitForTimeout(400);
  if (SHOT) await page.screenshot({ path: SHOT + '-terms.png' });
  await page.click('#termsClose'); await page.waitForTimeout(200); if (SHOT) await page.screenshot({ path: SHOT + '-main.png' });
  // ---- logo
  const logo = await page.evaluate(() => ({ icon: (document.querySelector('link[rel=icon]') || {}).href, mark: (document.querySelector('.product-mark img') || {}).src }));
  const r1 = await page.request.get(logo.icon), r2 = await page.request.get(BASE + '/favicon.ico'), r3 = await page.request.get(BASE + '/api/terms');
  ok(r1.ok() && /svg/.test(r1.headers()['content-type'] || ''), 'the logo (SVG) is served and used as the page icon', logo);
  ok(r2.ok() && (await r2.body()).length > 1000 && (await r2.body())[2] === 1, '/favicon.ico serves a real .ico file');
  ok(r3.ok() && /Terms of Use and End-User License/.test((await r3.json()).text), '/api/terms serves EULA.md');
  ok(/product-mark/.test(await page.innerHTML('.product-brand')) && !!logo.mark, 'the header brand uses the logo image');
  ok(external.length === 0 && errors.length === 0, 'no outside requests and no page errors', { external, errors });
  // ---- automated browsers are not blocked (all other suites rely on this)
  const p2 = await (await browser.newContext()).newPage(); await p2.goto(BASE + '/', { waitUntil: 'load' }); await p2.waitForTimeout(1000);
  ok(!(await p2.evaluate(() => document.getElementById('termsModal').classList.contains('visible'))), 'an automated browser (webdriver) is not blocked by the first-run screen');
  await browser.close(); console.log(failures ? failures + ' FAILED' : 'ALL PASSED'); process.exit(failures ? 1 : 0);
})();
