/*
 * "Fix old-font Hindi text": a Kruti Dev file is turned into real Unicode Hindi in one click (preview first, columns can be
 * unticked, one Undo step), a notice offers it when such a file is opened, and files that are already fine are left alone.
 *   STELLURA_HOME=/tmp/stl-home PORT=5079 python app.py ;  BASE=http://127.0.0.1:5079 node tests/e2e/fixfont.e2e.js
 */
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path');
const { sandbox } = require('../unit/load');
const L = sandbox([]).STL.legacy;
const BASE = process.env.BASE || 'http://127.0.0.1:5000';
let failures = 0; const ok = (c, m, x) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (c || x === undefined ? '' : '  -> ' + JSON.stringify(x).slice(0, 400))); if (!c) failures++; };
const ST = ['राजस्थान', 'उत्तर प्रदेश', 'बिहार', 'पंजाब', 'गुजरात', 'मध्य प्रदेश'], CR = ['गेहूँ', 'चावल', 'बाजरा', 'मक्का', 'सरसों', 'कपास', 'चना', 'जौ'], SE = ['खरीफ', 'रबी', 'जायद'];
const DIST = ['जयपुर', 'कोटा', 'पटना', 'लुधियाना', 'सूरत', 'इंदौर', 'अजमेर', 'जोधपुर'], H = ['राज्य', 'जिला', 'वर्ष', 'मौसम', 'फसल', 'क्षेत्रफल'];
const rows = []; for (let i = 0; i < 240; i++) rows.push([ST[i % 6], DIST[(i * 5) % 8], 1997 + (i % 19), SE[i % 3], CR[(i * 3) % 8], 100 + ((i * 37) % 900)]);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stl-ff-'));
const quote = s => /[",]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
const file = (name, f, hdrToo = true) => { const p = path.join(dir, name); const a = (r, isH) => r.map(c => typeof c === 'number' ? c : (isH && !hdrToo ? c : f(c))).join(','); fs.writeFileSync(p, '﻿' + [a(H, true)].concat(rows.map(r => a(r, false))).join('\r\n')); return p; };
const KRU = file('kru.csv', c => quote(L.fromUnicode(c))), KRU_PLAINHDR = file('kru_hdr_uni.csv', c => quote(L.fromUnicode(c)), false), UNI = file('uni.csv', quote);
const ENG = path.join(dir, 'eng.csv'); fs.writeFileSync(ENG, 'State,District,Year,Amount\n' + rows.map(r => ['Rajasthan', 'Jaipur', r[2], r[5]].join(',')).join('\n'));
(async () => {
  const browser = await chromium.launch(); const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage(); const errors = [];
  await page.route('**/*', r => /^(https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/|data:|blob:|about:)/.test(r.request().url()) ? r.continue() : r.abort());
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => { try { localStorage.setItem('stellura_tour_done', '1'); localStorage.setItem('sda_first_run', 'done'); localStorage.setItem('stellura_roles_auto', '0'); } catch (e) {} });
  await page.goto(BASE + '/', { waitUntil: 'load' }); await page.waitForTimeout(800);
  const ev = (f, a) => page.evaluate(f, a), wait = ms => page.waitForTimeout(ms);
  const load = async f => { await ev(() => document.querySelectorAll('.toast').forEach(t => t.remove())); await page.setInputFiles('#fileInput', f); await wait(2500); };
  const raw = (r, c) => ev(a => rawData[a[0]][a[1]], [r, c]);
  const dlg = () => ev(() => { const d = document.getElementById('ffDialog'); return d ? { text: d.innerText, rows: d.querySelectorAll('.ff-row').length, hdr: !!d.querySelector('#ffHdr'), goDisabled: !!(d.querySelector('#ffGo') || {}).disabled, checked: [...d.querySelectorAll('input[data-g="main"]:checked')].length } : null; });

  // ---------- an old-font file
  await load(KRU);
  ok(await ev(() => !!document.querySelector('.ff-toast .ff-fix')), 'opening an old-font file shows a notice with a "Fix it" button');
  ok((await raw(0, 0)) === L.fromUnicode(ST[0]), 'the file starts in old-font letters', await raw(0, 0));
  await page.click('.ff-toast .ff-fix'); await wait(500);
  let d = await dlg();
  ok(d && /Fix old-font Hindi text/.test(d.text), 'the button opens the dialog', d && d.text.slice(0, 80));
  ok(d.checked === 4, 'four columns found and ticked: state, district, season, crop', d);
  ok(d.hdr, 'the column names are offered too');
  ok(/t;iqj|jktLFkku/.test(d.text) && /राजस्थान|जयपुर/.test(d.text), 'it shows before and after for each column', d.text.slice(0, 300));
  // untick the crop column first: it must stay as it was
  const cropCi = H.indexOf('फसल');
  await page.click('#ffDialog input[data-ci="' + cropCi + '"]'); await wait(100);
  await page.click('#ffGo'); await wait(800);
  ok(await ev(() => /now normal Hindi/.test(document.getElementById('ffDone').innerText)), 'a result line says what was changed', await ev(() => (document.getElementById('ffDone') || {}).innerText));
  ok((await raw(0, 0)) === ST[0] && (await raw(0, 1)) === DIST[0] && (await raw(0, 3)) === SE[0], 'ticked columns are now Unicode Hindi', [await raw(0, 0), await raw(0, 1), await raw(0, 3)]);
  ok((await raw(0, cropCi)) === L.fromUnicode(CR[0]), 'the unticked column is left alone', await raw(0, cropCi));
  ok((await raw(0, 2)) === '1997' || (await raw(0, 2)) === 1997, 'numbers are not touched', await raw(0, 2));
  ok(await ev(() => headers.slice(0, 2).join('|')) === H.slice(0, 2).join('|'), 'the column names became Hindi', await ev(() => headers.join('|')));
  await page.click('#ffClose'); await wait(300);
  ok(await ev(() => !document.getElementById('ffDialog')), 'Close closes the dialog');
  // sorting and searching now work with plain Unicode
  await ev(() => { document.getElementById('searchInput').value = 'राजस्थान'; document.getElementById('searchInput').dispatchEvent(new Event('input', { bubbles: true })); });
  await page.keyboard.press('Enter'); await wait(700);
  ok((await ev(() => getDisplayData().length)) === rows.filter(r => r[0] === 'राजस्थान').length, 'search finds the Hindi word in the converted column');
  await ev(() => { document.getElementById('searchInput').value = ''; document.getElementById('searchInput').dispatchEvent(new Event('input', { bubbles: true })); }); await wait(300);
  // Undo is one step
  await page.keyboard.press('Control+z'); await wait(700);
  ok((await raw(0, 0)) === L.fromUnicode(ST[0]) && (await raw(0, 1)) === L.fromUnicode(DIST[0]), 'one Undo brings every column back to the old font', [await raw(0, 0), await raw(0, 1)]);
  ok(await ev(() => headers[0] === 'jkT;'), 'and the old column names', await ev(() => headers[0]));
  // the second time, only the crop column
  const sc = await ev(() => { const s = STL.fixFont.scan(); return { n: s.cols.length, none: s.none }; });
  ok(sc.n === 4 && !sc.none, 'after Undo the four columns are found again', sc);
  const r2 = await ev(() => STL.fixFont.apply({ cols: STL.fixFont.scan().cols.map(c => c.ci), hdr: true }));
  ok(r2.columns === 4 && r2.cells === 4 * rows.length && r2.names >= 2, 'apply() reports the number of cells, columns and names', r2);
  const again = await ev(() => STL.fixFont.scan()); ok(again.none === true, 'running it again finds nothing more to fix', again);
  ok(await ev(() => STL.cellType.cols().length === 0), 'the grid no longer treats any column as old-font');
  ok(await ev(() => getDisplayData().length) === rows.length, 'all rows are still there');

  // ---------- header in Unicode, body in Kruti (a mixed file)
  await load(KRU_PLAINHDR);
  const mixed = await ev(() => { const s = STL.fixFont.scan(); return { n: s.cols.length, hdr: s.hdr }; });
  ok(mixed.n === 4 && !mixed.hdr, 'a Unicode title row with old-font data: the columns are found, the titles are left alone', mixed);
  await ev(() => STL.fixFont.apply({})); ok((await raw(1, 0)) === ST[1], 'default apply() fixes the detected columns', await raw(1, 0));

  // ---------- files that are already fine
  for (const [name, f] of [['Unicode Hindi', UNI], ['English', ENG]]) {
    await load(f);
    ok(await ev(() => !document.querySelector('.ff-toast')), name + ': no notice is shown');
    await ev(() => STL.fixFont.open()); await wait(300); d = await dlg();
    ok(/No old-font text found/.test(d.text) && d.goDisabled, name + ': the dialog says nothing was found and Fix now is disabled', d && d.text.slice(0, 120));
    await page.click('#ffNo'); await wait(200);
  }

  // ---------- doors in
  await page.click('#p2OverflowBtn'); await page.click('text=Fix old-font Hindi text'); await wait(400);
  ok(!!(await dlg()), 'More → Fix old-font Hindi text opens the dialog');
  await page.click('#ffX'); await wait(200);
  ok(await ev(() => STL.actions.some(a => /Fix old-font/.test(a.en))), 'it can be found with Ctrl+K');
  ok(await ev(() => !!document.querySelector('#hindi-panel button[onclick*="fixFont"]')), 'the Hindi panel has the one-click button');
  // Hindi wording
  await ev(() => setUiLanguage('hi')); await load(KRU); await ev(() => STL.fixFont.open()); await wait(300); d = await dlg();
  ok(/पुराने फ़ॉन्ट का हिंदी ठीक करें/.test(d.text) && /अभी ठीक करें/.test(d.text), 'the dialog speaks Hindi when the app is in Hindi', d.text.slice(0, 120));
  await page.click('#ffX'); await ev(() => setUiLanguage('en'));
  ok(errors.length === 0, 'no JavaScript errors', errors);
  await browser.close(); console.log(failures ? failures + ' FAILED' : 'ALL PASSED'); process.exit(failures ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
