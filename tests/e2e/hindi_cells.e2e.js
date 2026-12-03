/*
 * Writing and editing in the grid like Excel, in English, Unicode Hindi and old-font Hindi (Kruti Dev / DevLys):
 * readable display of old-font columns, typing by sound, typing Kruti keys, Enter moves down, paste, search, sort,
 * find & replace, fill down, undo. Data: a crop table of real Indian state, crop and season names in three writings.
 *   STELLURA_HOME=/tmp/stl-home PORT=5060 python app.py ;  BASE=http://127.0.0.1:5060 node tests/e2e/hindi_cells.e2e.js
 */
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path');
const { sandbox } = require('../unit/load');
const L = sandbox([]).STL.legacy;
const BASE = process.env.BASE || 'http://127.0.0.1:5000';
let failures = 0; const ok = (c, m, x) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (c || x === undefined ? '' : '  -> ' + JSON.stringify(x).slice(0, 400))); if (!c) failures++; };
const ST = ['राजस्थान', 'उत्तर प्रदेश', 'बिहार', 'पंजाब', 'गुजरात', 'मध्य प्रदेश'], CR = ['गेहूँ', 'चावल', 'बाजरा', 'मक्का', 'गन्ना', 'सरसों और राई', 'अरहर/तुअर', 'कपास (रुई)'], SE = ['खरीफ', 'रबी', 'पूरा वर्ष'];
const H = ['राज्य', 'जिला', 'वर्ष', 'मौसम', 'फसल', 'क्षेत्रफल'], DIST = ['जयपुर', 'कोटा', 'पटना', 'लुधियाना', 'सूरत', 'इंदौर', 'अलवर', 'भोपाल'];
const rows = []; for (let i = 0; i < 360; i++) rows.push([ST[i % 6], DIST[(i * 5) % 8], 1997 + (i % 19), SE[i % 3], CR[(i * 3) % 8], 100 + ((i * 37) % 900)]);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stl-hc-')), csv = a => [a(H)].concat(rows.map(r => a(r))).join('\n');
const enc = (name, f) => { const p = path.join(dir, name); fs.writeFileSync(p, '﻿' + csv(r => r.map(c => typeof c === 'number' ? c : f(c)).join(',')).replace(/\n/g, '\r\n')); return p; };
const quote = s => /[",]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
const UNI = enc('crop_unicode.csv', quote), KRU = enc('crop_krutidev.csv', c => quote(L.fromUnicode(c)));
const ENG = path.join(dir, 'crop_english.csv'); fs.writeFileSync(ENG, 'State,District,Year,Season,Crop,Area\n' + rows.map((r, i) => ['Rajasthan', 'Jaipur', r[2], 'Kharif', 'Wheat', r[5]].join(',')).join('\n'));
const cnt = (a, v) => a.filter(x => x === v).length;
(async () => {
  const browser = await chromium.launch(); const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage(); const errors = [];
  await page.route('**/*', r => /^(https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/|data:|blob:|about:)/.test(r.request().url()) ? r.continue() : r.abort());
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => { try { localStorage.setItem('stellura_tour_done', '1'); localStorage.setItem('sda_first_run', 'done'); localStorage.setItem('stellura_roles_auto', '0'); localStorage.removeItem('stl_legacy_view'); localStorage.removeItem('stl_type_mode'); } catch (x) {} });
  await page.goto(BASE + '/', { waitUntil: 'load' }); await page.waitForTimeout(800);
  const ev = (f, a) => page.evaluate(f, a), wait = ms => page.waitForTimeout(ms), td = (r, c) => `#vtbody td[data-ri="${r}"][data-ci="${c}"]`;
  const load = async f => { await page.setInputFiles('#fileInput', f); await wait(2500); await ev(() => document.querySelectorAll('.modal-overlay, .stl-modal').forEach(m => { const x = m.querySelector('.close, [data-close], .modal-close'); if (x && getComputedStyle(m).display !== 'none') x.click(); })); };
  const raw = (r, c) => ev(a => rawData[a[0]][a[1]], [r, c]), shown = (r, c) => page.textContent(td(r, c));

  // ======================= old-font file (Kruti Dev) =======================
  await load(KRU);
  ok((await raw(0, 0)) === L.fromUnicode(ST[0]) && !/[ऀ-ॿ]/.test(await raw(0, 0)), 'the Kruti Dev file keeps its old-font text in memory', await raw(0, 0));
  ok((await shown(0, 0)) === ST[0] && (await shown(0, 3)) === SE[0], 'the grid shows old-font cells as readable Hindi (no font needed)', [await shown(0, 0), await shown(0, 3)]);
  ok((await page.textContent('#vthead th:nth-child(3) .col-name')) === H[0], 'the column titles are readable too', await page.textContent('#vthead th:nth-child(3) .col-name'));
  ok(await ev(() => STL.cellType.cols().length === 4), 'four old-font columns found: state, district, season, crop', await ev(() => STL.cellType.cols()));
  await page.click('#ctChip'); await wait(400);
  ok((await shown(0, 0)) === (await raw(0, 0)), 'the switch shows the raw old-font text when wanted', await shown(0, 0));
  await page.click('#ctChip'); await wait(400);
  // search a Unicode word in the old-font text
  await page.fill('#searchInput', 'राजस्थान'); await page.keyboard.press('Enter'); await wait(800);
  ok((await ev(() => getDisplayData().length)) === cnt(rows.map(r => r[0]), 'राजस्थान'), 'searching a Unicode word finds the Kruti Dev cells that hold it', await ev(() => getDisplayData().length));
  await page.fill('#searchInput', ''); await wait(400);
  // sort in the order of the Hindi letters
  await page.dblclick('#vthead th:nth-child(7)'); await wait(600);
  const order = await ev(() => getDisplayData().map(i => STL.cellType.toUnicode(rawData[i][4])));
  ok(order.every((x, k) => k === 0 || order[k - 1] <= x), 'sorting an old-font column puts the Hindi words in Hindi order', order.slice(0, 4));
  await ev(() => { sortCol = -1; renderTableHeader(); renderTable(); });
  // type by sound
  await page.click(td(2, 1)); await page.keyboard.type('ajmer'); await wait(200);
  ok(await ev(() => !!document.querySelector('.ct-pop .hk-s')), 'typing in a cell opens the Hindi bar with suggestions');
  await page.keyboard.press('Enter'); await wait(500);
  ok((await raw(2, 1)) === L.fromUnicode('अजमेर'), 'a word typed by sound is stored in the column\'s own old-font writing', await raw(2, 1));
  ok((await shown(2, 1)) === 'अजमेर', 'and it reads as Hindi in the grid', await shown(2, 1));
  ok((await ev(() => activeCell.ri)) === 3, 'Enter moves down to the next row, as in Excel', await ev(() => activeCell));
  // Kruti keys
  await page.dblclick(td(4, 3)); await wait(300); await page.click('.ct-pop [data-e="raw"]'); await page.keyboard.press('Control+a'); await page.keyboard.type('vkSj'); await wait(200);
  ok((await page.textContent('.ct-prev')).includes('और'), 'typing Kruti keys shows what they read as', await page.textContent('.ct-prev'));
  await page.keyboard.press('Tab'); await wait(400);
  ok((await raw(4, 3)) === 'vkSj' && (await shown(4, 3)) === 'और', 'Kruti keys are stored exactly as typed', await raw(4, 3));
  // an untouched cell keeps its exact text; Escape cancels
  const before = await raw(5, 4);
  await page.dblclick(td(5, 4)); await wait(200); await page.keyboard.press('Enter'); await wait(300);
  ok((await raw(5, 4)) === before, 'opening and leaving a cell without typing changes nothing', await raw(5, 4));
  await page.dblclick(td(5, 4)); await wait(200); await page.keyboard.type('xyz'); await page.keyboard.press('Escape'); await wait(300);
  ok((await raw(5, 4)) === before, 'Escape cancels an edit', await raw(5, 4));
  // numbers in a plain column
  await page.dblclick(td(6, 5)); await wait(200); await page.keyboard.press('Control+a'); await page.keyboard.type('4321'); await page.keyboard.press('Enter'); await wait(300);
  ok((await raw(6, 5)) === '4321', 'numbers type normally beside old-font columns', await raw(6, 5));
  // undo
  await ev(() => undoAction()); await wait(300);
  ok((await raw(6, 5)) !== '4321', 'undo takes back the last edit', await raw(6, 5));
  // paste Unicode Hindi into an old-font column
  await page.click(td(8, 4)); await ev(() => { const dt = new DataTransfer(); dt.setData('text/plain', 'कपास (रुई)'); document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); }); await wait(400);
  ok((await raw(8, 4)) === L.fromUnicode('कपास (रुई)') && (await shown(8, 4)) === 'कपास (रुई)', 'pasting Unicode Hindi into an old-font column keeps the column\'s writing (brackets included)', await raw(8, 4));
  // fill down
  await ev(() => { selectionStart = { ri: 10, ci: 3 }; selectionEnd = { ri: 14, ci: 3 }; activeCell = { ri: 10, ci: 3 }; selectionMode = 'cell'; additionalSelections = []; renderSelection && renderSelection(); });
  await page.keyboard.press('Control+d'); await wait(400);
  ok(await ev(() => [10, 11, 12, 13, 14].every(r => rawData[r][3] === rawData[10][3])), 'Ctrl+D fills a block downwards', await ev(() => [10, 11, 12, 13, 14].map(r => rawData[r][3])));
  // find and replace with Hindi words
  await ev(() => { document.getElementById('findVal').value = 'गेहूँ'; document.getElementById('replaceVal').value = 'गेहूं (मोटा)'; document.getElementById('findCol').value = '4'; });
  const nWheat = await ev(() => rawData.filter(r => r[4] === STL.legacy.fromUnicode('गेहूँ')).length);
  await ev(() => findReplace()); await wait(400);
  ok(await ev(n => rawData.filter(r => r[4] === STL.legacy.fromUnicode('गेहूं (मोटा)')).length === n && n > 0, nWheat), 'Find & Replace works with Hindi words on old-font text (' + nWheat + ' cells)', nWheat);

  // ======================= Unicode Hindi file =======================
  await load(UNI);
  ok(!(await ev(() => STL.cellType.any())) && (await shown(0, 0)) === ST[0], 'a Unicode Hindi file is untouched: no old-font switch');
  await page.click(td(1, 1)); await page.keyboard.type('bhopal'); await wait(200);
  ok((await page.textContent('.ct-pop .hk-s')).includes('भोपाल'), 'the file\'s own words are suggested while typing by sound', await page.textContent('.ct-pop'));
  await page.keyboard.press('Enter'); await wait(400);
  ok((await raw(1, 1)) === 'भोपाल', 'a Unicode column gets Unicode text', await raw(1, 1));
  // paste an old-font word into a Unicode column
  await page.click(td(7, 3)); await ev(() => { const dt = new DataTransfer(); dt.setData('text/plain', '[kjhQ'); document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); }); await wait(400);
  ok((await raw(7, 3)) === 'खरीफ', 'pasting old-font text into a Unicode column turns it into Unicode', await raw(7, 3));
  // keyboard mode
  await page.dblclick(td(9, 2)); await wait(300); await page.click('.ct-pop .hk-m[data-m="kb"]'); await wait(200);
  ok(await ev(() => document.querySelectorAll('.ct-pop .hk-k').length > 20), 'the on-screen Hindi keyboard opens inside the cell editor');
  await page.click('.ct-pop .hk-k >> nth=0'); await wait(200);
  ok((await ev(() => document.querySelector('#vtbody input').value)).length > 0 && await ev(() => !!document.querySelector('#vtbody input')), 'clicking a key types into the cell and keeps the cell open');
  await page.keyboard.press('Escape'); await wait(300);

  // ======================= English file =======================
  await load(ENG);
  await page.dblclick(td(1, 1)); await wait(300);
  ok(!(await ev(() => !!document.querySelector('.ct-enc'))), 'an English file has no old-font controls');
  await page.keyboard.press('Control+a'); await page.keyboard.type('Kota'); await page.keyboard.press('Enter'); await wait(300);
  ok((await raw(1, 1)) === 'Kota' && (await ev(() => activeCell.ri)) === 2, 'English cells edit as before and Enter moves down', await raw(1, 1));
  ok(!errors.length, 'no page errors', errors);
  await browser.close(); console.log(failures ? failures + ' FAILED' : 'ALL PASSED'); process.exit(failures ? 1 : 0);
})();
