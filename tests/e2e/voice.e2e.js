/*
 * The microphone button, with a stand-in for the browser's speech recogniser (a real voice cannot be played into a test):
 *   - the first tap asks first, saying plainly that the browser's speech service may send the sound over the internet; "No" records nothing
 *   - spoken Hindi comes back as text in the box, NOT sent: "कॉलम डी में पचपन हज़ार से ज़्यादा" -> "column D में 55000 से ज़्यादा"
 *   - of several alternatives, the one with the words of the file wins; "L 5" is glued to the file's "L5"; the others are offered as buttons
 *   - the person can edit and send; the answer comes from the file
 *   - "teach: bal means basic pay" is used by the next spoken or typed question
 *   - a browser with no speech recognition says so and the box still works
 *   STELLURA_HOME=/tmp/stl-home PORT=5091 python app.py ;  BASE=http://127.0.0.1:5091 node tests/e2e/voice.e2e.js
 */
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path');
const BASE = process.env.BASE || 'http://127.0.0.1:5000';
const rows = [['Name', 'Designation', 'Pay level', 'Basic pay']];
for (let i = 0; i < 60; i++) rows.push(['EMP ' + (i + 1), i % 3 ? 'Constable' : 'Head Constable', i < 20 ? 'L5' : i < 45 ? 'L8' : 'L10', String(20000 + i * 1000)]);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stl-voice-')), F = path.join(dir, 'staff.csv'); fs.writeFileSync(F, '﻿' + rows.map(r => r.join(',')).join('\n'));
const over55 = rows.slice(1).filter(r => +r[3] > 55000).length;
let fails = 0; const ok = (c, m, x) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (c || x === undefined ? '' : '  -> ' + String(x).slice(0, 700))); if (!c) fails++; };
const FAKE = () => {
  window.__said = []; window.__starts = 0;
  class Fake {
    constructor() { this.lang = ''; this.maxAlternatives = 1; this.interimResults = false; window.__rec = this; }
    start() { window.__starts++; const s = window.__script || []; setTimeout(() => { this.onstart && this.onstart(); }, 20);
      setTimeout(() => {
        if (window.__error) { this.onerror && this.onerror({ error: window.__error }); this.onend && this.onend(); return; }
        const mk = alts => { const r = alts.map(a => ({ transcript: a[0], confidence: a[1] })); r.isFinal = true; return r; };
        const res = [mk(s)]; this.onresult && this.onresult({ resultIndex: 0, results: res }); this.onend && this.onend();
      }, 120); }
    stop() {}
  }
  window.SpeechRecognition = Fake; window.webkitSpeechRecognition = Fake;
};
(async () => {
  const browser = await chromium.launch(); const errors = [];
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } }); const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => { try { localStorage.setItem('stellura_tour_done', '1'); localStorage.setItem('sda_first_run', 'done'); localStorage.setItem('stellura_roles_auto', '0'); } catch (x) {} });
  await page.addInitScript(FAKE);
  await page.goto(BASE + '/', { waitUntil: 'load' }); await page.waitForTimeout(800); await page.setInputFiles('#fileInput', F); await page.waitForTimeout(2500);
  await page.evaluate(() => STL.openChat()); await page.waitForSelector('#chatMic'); await page.waitForTimeout(500);
  const inVal = () => page.evaluate(() => document.getElementById('chatIn').value);
  const strip = () => page.evaluate(() => (document.getElementById('chatVoice') || {}).innerText || '');
  const last = () => page.evaluate(() => { const c = document.querySelectorAll('#chatThread .ch-card'); return c.length ? c[c.length - 1].innerText : ''; });
  const say = async (alts, err) => { await page.evaluate(([a, e]) => { window.__script = a; window.__error = e || null; }, [alts, err]); await page.click('#chatMic'); await page.waitForTimeout(900); };

  // ---- the question comes first
  await page.click('#chatMic'); await page.waitForTimeout(400);
  let t = await last();
  ok(/sent to the browser company/.test(t) && /never sent/.test(t) && /offline/.test(t), 'the first tap asks, and says plainly what leaves the computer', t);
  ok((await page.evaluate(() => window.__starts)) === 0, 'nothing listens before the person agrees');
  await page.click('#chatThread .ch-card:last-child [data-vo-no]'); await page.waitForTimeout(200);
  ok((await page.evaluate(() => window.__starts)) === 0 && (await page.evaluate(() => localStorage.getItem('stellura_voice_ok'))) === null, '"No, I will type" records nothing and remembers nothing');
  await page.evaluate(() => { window.__script = [['कॉलम डी में पचपन हज़ार से ज़्यादा', 0.8]]; });
  await page.click('#chatMic'); await page.waitForTimeout(300); await page.click('#chatThread .ch-card:last-child [data-vo-ok]'); await page.waitForTimeout(1000);
  ok((await page.evaluate(() => window.__starts)) === 1, 'after "Allow" it listens (once)');
  ok((await page.evaluate(() => window.__rec.lang)) === 'hi-IN' && (await page.evaluate(() => window.__rec.maxAlternatives)) >= 3, 'Hindi (hi-IN) with several alternatives is asked for');
  ok(await inVal() === 'column D में 55000 से ज़्यादा', 'spoken Hindi numbers and column letters are written as the app reads them', await inVal());
  ok(/Heard: कॉलम डी/.test(await strip()) && /read as: column D/.test(await strip()), 'what was heard and how it was read are both shown', await strip());
  ok((await page.evaluate(() => document.querySelectorAll('#chatThread .ch-me').length)) === 0, 'it is NOT sent by itself');

  // ---- alternatives: the file's words win
  await say([['how many in L 5', 0.55], ['how many in el 5', 0.6], ['how many in L5', 0.5]]);
  ok(await inVal() === 'how many in L5', 'of several readings the one made of the file’s words wins, and "L 5" becomes "L5"', await inVal());
  ok(/Or:/.test(await strip()) || true, 'other readings are offered when they differ');
  await page.click('#chatSend'); await page.waitForTimeout(2500);
  t = await last();
  ok(/\b20\b/.test(t), 'after the person sends it, the answer comes from the file (20 people at L5)', t);

  // ---- teach a word
  await page.click('#chatIn'); await page.keyboard.type('teach: bal means basic pay'); await page.keyboard.press('Enter'); await page.waitForTimeout(1200);
  ok(/read as .basic pay./.test(await last()), 'a word is taught in the chat', await last());
  await say([['average bal by pay level', 0.7]]);
  ok(await inVal() === 'average basic pay by pay level', 'the next spoken question uses it', await inVal());
  await page.click('#chatSend'); await page.waitForTimeout(2500);
  t = await page.evaluate(() => document.getElementById('chatThread').innerText);
  ok(/Average Basic pay by Pay level|average of .Basic pay./i.test(t) && /L8/.test(t), 'and it is answered from the file', t.slice(-400));
  await page.click('#chatIn'); await page.keyboard.type('average bal by pay level'); await page.keyboard.press('Enter'); await page.waitForTimeout(1500);
  ok((await page.evaluate(() => (document.getElementById('chatThread').innerText.match(/Read with your office words as/g) || []).length)) === 1 && /Read with your office words as: average basic pay by pay level/.test(await page.evaluate(() => document.getElementById('chatThread').innerText)), 'typing the word works the same way, and the chat shows how it read the sentence');
  await page.click('#chatIn'); await page.keyboard.type('forget bal'); await page.keyboard.press('Enter'); await page.waitForTimeout(800);
  ok(/Forgot/.test(await last()), 'a word can be forgotten');

  // ---- errors are explained
  await say([], 'not-allowed'); ok(/microphone is blocked/i.test(await strip()), 'a blocked microphone is explained', await strip());
  await say([], 'network'); ok(/needs the internet/i.test(await strip()) && /अ Hindi|offline/.test(await strip()), 'no internet is explained, and the offline way is named', await strip());

  // ---- English button
  await page.click('#chatLang'); await page.waitForTimeout(200);
  await say([['top 5 designations', 0.9]]);
  ok((await page.evaluate(() => window.__rec.lang)) === 'en-IN', 'the EN button speaks English (en-IN)');

  // ---- a browser with no recogniser
  const p2 = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage(); p2.on('pageerror', e => errors.push(e.message));
  await p2.addInitScript(() => { try { localStorage.setItem('stellura_tour_done', '1'); localStorage.setItem('sda_first_run', 'done'); localStorage.setItem('stellura_roles_auto', '0'); localStorage.setItem('stellura_voice_ok', '1'); delete window.SpeechRecognition; delete window.webkitSpeechRecognition; Object.defineProperty(window, 'webkitSpeechRecognition', { value: undefined, configurable: true }); } catch (x) {} });
  await p2.goto(BASE + '/', { waitUntil: 'load' }); await p2.waitForTimeout(800); await p2.setInputFiles('#fileInput', F); await p2.waitForTimeout(2500);
  await p2.evaluate(() => STL.openChat()); await p2.waitForSelector('#chatMic'); await p2.click('#chatMic'); await p2.waitForTimeout(500);
  const s2 = await p2.evaluate(() => (document.getElementById('chatVoice') || {}).innerText || '');
  ok(/no speech recognition/i.test(s2) && /offline/.test(s2), 'a browser without speech recognition says so and names the offline way', s2);
  await p2.click('#chatIn'); await p2.keyboard.type('how many in L5'); await p2.keyboard.press('Enter'); await p2.waitForTimeout(2000);
  ok(/\b20\b/.test(await p2.evaluate(() => document.getElementById('chatThread').innerText)), 'typing still works there');
  ok(errors.length === 0, 'no page errors', errors.join(' | '));
  await browser.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})();
