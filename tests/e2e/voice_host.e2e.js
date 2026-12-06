/*
 * Speech typing lent by a host page (the claude.ai artifact blocks the microphone for the app inside it, so the page around it
 * listens and sends the words in as messages):
 *   - the app announces itself; once the host says "available", 🎤 goes through the host and the browser's own recogniser is NOT used
 *   - words that arrive are cleaned the same way (Hindi numbers, column letters, office words) and put in the box, NOT sent
 *   - the language button decides "hi" or "en"; a refusal from the host is explained in plain words
 *   STELLURA_HOME=/tmp/stl-home PORT=5091 python app.py ;  BASE=http://127.0.0.1:5091 node tests/e2e/voice_host.e2e.js
 */
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path');
const BASE = process.env.BASE || 'http://127.0.0.1:5000';
const rows = [['Name', 'Designation', 'Pay level', 'Basic pay']];
for (let i = 0; i < 60; i++) rows.push(['EMP ' + (i + 1), i % 3 ? 'Constable' : 'Head Constable', i < 20 ? 'L5' : i < 45 ? 'L8' : 'L10', String(20000 + i * 1000)]);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stl-vhost-')), F = path.join(dir, 'staff.csv'); fs.writeFileSync(F, '﻿' + rows.map(r => r.join(',')).join('\n'));
let fails = 0; const ok = (c, m, x) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (c || x === undefined ? '' : '  -> ' + String(x).slice(0, 600))); if (!c) fails++; };
const HOST = `<!doctype html><meta charset=utf8><iframe id=f src="${BASE}/" style="width:1400px;height:900px;border:0"></iframe><script>
window.log=[]; window.reply={text:'कॉलम डी में पचपन हज़ार से ज़्यादा',deny:null};
const f=document.getElementById('f'), to=m=>f.contentWindow.postMessage(Object.assign({stlHost:'dictation'},m),'*');
addEventListener('message',ev=>{ if(ev.source!==f.contentWindow) return; const d=ev.data||{}; if(!d.stlApp) return; window.log.push(d);
  if(d.stlApp==='hello'&&window.offer!==false) to({type:'available',value:true});
  if(d.stlApp==='dictation-start'){ if(window.reply.deny){ to({type:'error',code:window.reply.deny}); return; }
    to({type:'state',state:'starting'}); setTimeout(()=>to({type:'state',state:'listening'}),30); setTimeout(()=>to({type:'partial',text:'कॉलम डी'}),80);
    setTimeout(()=>to({type:'final',text:window.reply.text}),150); setTimeout(()=>to({type:'state',state:'idle',reason:'viewer_stopped'}),220); } });
</script>`;
(async () => {
  const browser = await chromium.launch(); const errors = [];
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } }); const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message));
  await ctx.addInitScript(() => { try { localStorage.setItem('stellura_tour_done', '1'); localStorage.setItem('sda_first_run', 'done'); localStorage.setItem('stellura_roles_auto', '0'); } catch (x) {}
    window.__starts = 0; class Fake { start() { window.__starts++; } stop() {} } window.SpeechRecognition = Fake; window.webkitSpeechRecognition = Fake; });
  await page.route(BASE + '/__host', r => r.fulfill({ contentType: 'text/html', body: HOST }));
  await page.goto(BASE + '/__host', { waitUntil: 'load' }); await page.waitForTimeout(1500);
  const fr = page.frames().find(x => x !== page.mainFrame()); await fr.waitForLoadState('load'); await fr.setInputFiles('#fileInput', F); await page.waitForTimeout(2500);
  await fr.evaluate(() => STL.openChat()); await fr.waitForSelector('#chatMic'); await page.waitForTimeout(400);
  const inVal = () => fr.evaluate(() => document.getElementById('chatIn').value), strip = () => fr.evaluate(() => (document.getElementById('chatVoice') || {}).innerText || '');
  ok((await page.evaluate(() => window.log.some(m => m.stlApp === 'hello'))), 'the app announces itself to the host page');
  ok(await fr.evaluate(() => STL.voice.host.ok), 'the host said it can listen');

  await fr.click('#chatMic'); await page.waitForTimeout(700);
  const L = await page.evaluate(() => window.log.filter(m => m.stlApp === 'dictation-start'));
  ok(L.length === 1 && L[0].language === 'hi', 'the tap asks the host to listen in Hindi (no consent card of our own: the platform asks)', JSON.stringify(L));
  ok(await fr.evaluate(() => window.__starts) === 0, 'the browser’s own recogniser is not used when a host listens');
  ok(await inVal() === 'column D में 55000 से ज़्यादा', 'the words are cleaned like the browser’s speech: Hindi numbers and column letters', await inVal());
  ok(/Heard: कॉलम डी/.test(await strip()), 'what was heard is shown', await strip());
  ok((await fr.evaluate(() => document.querySelectorAll('#chatThread .ch-me').length)) === 0, 'it is NOT sent by itself');

  await fr.click('#chatLang'); await page.waitForTimeout(150); await fr.click('#chatMic'); await page.waitForTimeout(700);
  ok((await page.evaluate(() => window.log.filter(m => m.stlApp === 'dictation-start').pop().language)) === 'en', 'the EN button asks for English');

  await page.evaluate(() => { window.reply.deny = 'not_granted'; }); await fr.click('#chatMic'); await page.waitForTimeout(500);
  ok(/not allowed/i.test(await strip()) && /Permissions/.test(await strip()), 'a refusal is explained, with where to change it', await strip());
  await page.evaluate(() => { window.reply.deny = 'no_gesture'; }); await fr.click('#chatMic'); await page.waitForTimeout(500);
  ok(/bar at the top/.test(await strip()), 'if the page will not take the tap, the person is pointed to the bar button', await strip());
  await page.evaluate(() => { window.reply.deny = 'unavailable'; }); await fr.click('#chatMic'); await page.waitForTimeout(500);
  ok(/not offered/.test(await strip()), 'an unavailable language is explained', await strip());

  ok(errors.length === 0, 'no page errors', errors.join(' | '));
  await browser.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})();
