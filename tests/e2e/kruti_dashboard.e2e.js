/*
 * Click a bar on a dashboard built from an OLD-FONT (Kruti Dev) Hindi file: everything is filtered to that group, and the numbers equal an independent
 * calculation. Small file (read in the browser) and large file (read by the engine, which compares the file's own old-font spelling).
 *   STELLURA_HOME=/tmp/stl-home PORT=5076 python app.py ;  BASE=http://127.0.0.1:5076 node tests/e2e/kruti_dashboard.e2e.js
 */
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path');
const { sandbox } = require('../unit/load');
const L = sandbox([]).STL.legacy;
const BASE = process.env.BASE || 'http://127.0.0.1:5000';
let failures = 0; const ok = (c, m, x) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (c || x === undefined ? '' : '  -> ' + JSON.stringify(x).slice(0, 600))); if (!c) failures++; };
const ST = ['राजस्थान', 'उत्तर प्रदेश', 'बिहार', 'पंजाब', 'गुजरात', 'मध्य प्रदेश'], CR = ['गेहूँ', 'चावल', 'बाजरा', 'मक्का', 'गन्ना', 'सरसों', 'चना', 'कपास'];
const H = ['राज्य', 'फसल', 'वर्ष', 'क्षेत्रफल'], quote = s => /[",]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stl-kd-'));
const mk = (name, n, pad) => { const rows = []; for (let i = 0; i < n; i++) rows.push([ST[i % 6], CR[(i * 3 + (i >> 3)) % 8], 1997 + (i % 19), 100 + ((i * 37) % 900)]);
  const cell = c => typeof c === 'number' ? c : quote(L.fromUnicode(c)), head = (pad ? H.concat(['टिप्पणी']) : H).map(cell).join(','), body = rows.map(r => r.map(cell).join(',') + (pad ? ',' + 'x'.repeat(30) : ''));   // a padding column makes the file big enough for the engine
  const p = path.join(dir, name); fs.writeFileSync(p, '\ufeff' + [head].concat(body).join('\r\n')); return { p, rows }; };
const small = mk('kruti_small.csv', 360), big = mk('kruti_big.csv', 260000, true);
const group = (rows, key, val) => { const m = {}; rows.forEach(r => { m[r[key]] = (m[r[key]] || 0) + r[val]; }); return m; };
(async () => {
  const browser = await chromium.launch(); const page = await (await browser.newContext({ viewport: { width: 1500, height: 1000 } })).newPage(); const errors = [];
  page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/503|ERR_FAILED/.test(m.text())) errors.push(m.text()); });
  await page.addInitScript(() => { try { localStorage.setItem('stellura_tour_done', '1'); localStorage.setItem('sda_first_run', 'done'); localStorage.setItem('stellura_roles_auto', '0'); localStorage.removeItem('stl_legacy_view'); } catch (x) {} });
  const ev = (f, a) => page.evaluate(f, a), wait = ms => page.waitForTimeout(ms);
  async function run(label, file, rows, isBig) {
    await page.goto(BASE + '/', { waitUntil: 'load' }); await wait(800);
    await page.setInputFiles('#fileInput', file.p);
    if (isBig) await page.waitForFunction(n => window.BIG && BIG.active && BIG.matched === n, rows.length, { timeout: 150000 }).catch(async e => { console.log('BIG state', await ev(() => JSON.stringify({ a: window.BIG && BIG.active, m: window.BIG && BIG.matched, t: window.BIG && BIG.total, h: window.BIG && BIG.headers }))); throw e; }); else await page.waitForFunction(n => typeof rawData !== 'undefined' && rawData.length === n, rows.length, { timeout: 30000 });
    await wait(2500);
    ok(isBig ? await ev(() => BIG.active) : !/[ऀ-ॿ]/.test(await ev(() => rawData[0][0])), label + ': the file really is in the old font (raw cells hold no Devanagari)');
    await page.click('#chatFab'); await page.waitForSelector('#chatPanel .ch-card'); await wait(300);
    const n0 = await ev(() => document.querySelectorAll('#chatThread .ch-card').length);
    await ev(() => STL.chat.ask('डैशबोर्ड बनाओ: राज्य के अनुसार कुल क्षेत्रफल, फसल के अनुसार कुल क्षेत्रफल'));
    await page.waitForFunction(n => document.querySelectorAll('#chatThread .ch-card').length > n, n0, { timeout: 90000 }); await wait(3500);
    ok((await ev(() => STL.board.pins.length)) === 2, label + ': the Hindi sentence built the two charts', await ev(() => STL.board.pins.map(p => p.title)));
    await ev(() => STL.dashboard.open()); await wait(2500);
    const where = await ev(async () => { const inst = echarts.getInstanceByDom(document.getElementById('dc0')), o = inst.getOption(), cat = o.xAxis && o.xAxis[0] && o.xAxis[0].type === 'category';
      const labels = (cat ? o.xAxis[0].data : o.yAxis[0].data).map(d => typeof d === 'object' ? d.value : d), at = labels.indexOf('राजस्थान'), r = document.getElementById('dc0').getBoundingClientRect();
      if (at < 0) return { labels };
      const val = (o.series[0].data.map(d => typeof d === 'object' ? d.value : d))[at] / 2;   // the middle of the bar
      const px = cat ? inst.convertToPixel({ xAxisIndex: 0 }, labels[at]) : inst.convertToPixel({ xAxisIndex: 0 }, val), py = cat ? inst.convertToPixel({ yAxisIndex: 0 }, val) : inst.convertToPixel({ yAxisIndex: 0 }, labels[at]);
      return { x: r.left + px, y: r.top + py, labels }; });
    ok(where.x !== undefined, label + ': the first chart shows the state as readable Hindi (राजस्थान)', where.labels);
    await page.mouse.click(where.x, where.y); await wait(3500);
    const f = await ev(() => STL.dashboard.filters().map(f => ({ name: f.name, values: f.values })));
    ok(f.length === 1 && f[0].values[0] === 'राजस्थान', label + ': clicking the bar filters the dashboard to राजस्थान (shown in Unicode)', f);
    const exp = group(rows.filter(r => r[0] === 'राजस्थान'), 1, 3);
    const got = await ev(() => { const o = echarts.getInstanceByDom(document.getElementById('dc1')).getOption(), cat = o.xAxis && o.xAxis[0] && o.xAxis[0].type === 'category', labs = (cat ? o.xAxis[0].data : o.yAxis[0].data).map(d => typeof d === 'object' ? d.value : d), ser = o.series[0].data.map(d => typeof d === 'object' ? d.value : d), m = {}; labs.forEach((l, i) => { m[l] = ser[i]; }); return m; });
    const same = Object.keys(exp).length === Object.keys(got).length && Object.keys(exp).every(k => Math.round(got[k]) === exp[k]);
    ok(same, label + ': the other chart now shows exactly the crops of राजस्थान with the exact totals (' + Object.keys(exp).length + ' crops)', { exp, got });
    await page.mouse.click(where.x, where.y); await wait(3000);
    ok((await ev(() => STL.dashboard.filters().length)) === 0, label + ': a second click on the same bar lifts the filter');
  }
  if (!process.env.ONLY_BIG) await run('small Kruti Dev file', small, small.rows, false);
  await run('large Kruti Dev file (engine)', big, big.rows, true);
  ok(errors.length === 0, 'No JavaScript errors', errors);
  await browser.close(); fs.rmSync(dir, { recursive: true, force: true }); console.log(failures ? failures + ' FAILED' : 'ALL PASSED'); process.exit(failures ? 1 : 0);
})().catch(x => { console.error(x); process.exit(1); });
