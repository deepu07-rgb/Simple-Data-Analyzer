/*
 * A bank of ~150 different ways to ask for the analyst skills (first look, why, compare, direction, rank, count), in English, Hinglish and Hindi, plus questions that must
 * NOT be taken for a skill. It checks which skill reads each question (and the month / column / group it picked), not the figures (insight_chat.e2e.js does that).
 *   STELLURA_HOME=/tmp/stl-home PORT=5081 python app.py ;  BASE=http://127.0.0.1:5081 node tests/e2e/insight_phrasings.e2e.js
 */
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path');
const BASE = process.env.BASE || 'http://127.0.0.1:5000';
const H = ['क्रमांक', 'माह', 'जिला', 'फसल', 'बिक्री प्रकार', 'मात्रा', 'दर', 'बिक्री', 'खर्च', 'लाभ', 'भुगतान दिन', 'नमी'];
const DIST = ['अजमेर', 'बीकानेर', 'जोधपुर', 'पाली', 'जयपुर'], CROP = ['जीरा', 'गेहूं', 'सरसों', 'चना'], TYPE = ['मंडी', 'सहकारी', 'खुदरा'];
let seed = 3; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; }, pick = a => a[Math.floor(rnd() * a.length)];
const rows = []; for (let i = 1; i <= 360; i++) { const mo = 1 + (i % 12), q = Math.round((5 + rnd() * 60) * 10) / 10, rate = 2000 + Math.floor(rnd() * 20000), s = Math.round(q * rate * 10) / 10, e = Math.round(s * (0.78 + rnd() * 0.2) * 10) / 10;
  rows.push([String(i).padStart(5, '0'), '2025/' + String(mo).padStart(2, '0'), pick(DIST), pick(CROP), pick(TYPE), q, rate, s, e, Math.round((s - e) * 10) / 10, Math.floor(rnd() * 15), Math.round(rnd() * 250) / 10]); }
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stl-phr-')), F = path.join(dir, 'mandi.csv'); fs.writeFileSync(F, '﻿' + H.join(',') + '\n' + rows.map(r => r.join(',')).join('\n'));
const C = n => H.indexOf(n);
// [question, kind, expectations]   kind: brief | why | compare | direction | rank | countwhere | null (must not be a skill)
const BANK = [
  // ---- first look
  ['what should I look at first', 'brief'], ['where should I start', 'brief'], ['give me an overview of this data', 'brief'], ['summarise this file', 'brief'], ['summarize the data', 'brief'],
  ['tell me something interesting about this data', 'brief'], ['any insights?', 'brief'], ['key findings please', 'brief'], ['what are the main highlights', 'brief'], ['brief me on this sheet', 'brief'],
  ['is there anything interesting here', 'brief'], ['anything unusual in this file', 'brief'], ['what stands out in this data', 'brief'], ['give me the big picture', 'brief'], ['what does this data say', 'brief'],
  ['walk me through this file', 'brief'], ['first look at the data', 'brief'], ['what is in this file', 'brief'], ['describe this data to me', 'brief'],
  ['is file mein kya khaas hai', 'brief'], ['pehle kya dekhna chahiye', 'brief'], ['file ka saransh batao', 'brief'], ['kuch khaas batao', 'brief'], ['data ka overview do', 'brief'], ['mukhya baatein batao', 'brief'], ['kuch interesting hai kya', 'brief'], ['data mein kya dikh raha hai', 'brief'],
  ['इस फ़ाइल का सारांश दो', 'brief'], ['डेटा में क्या खास है', 'brief'], ['सबसे पहले क्या देखना चाहिए', 'brief'], ['मुख्य बातें बताओ', 'brief'], ['कुछ दिलचस्प बताओ', 'brief'], ['इस डेटा के बारे में बताओ', 'brief'],
  // ---- why
  ['why did sales go up in October', 'why', { y: C('बिक्री'), m: 10 }], ['why did sales drop in March', 'why', { y: C('बिक्री'), m: 3 }], ['why did profit fall in November', 'why', { y: C('लाभ'), m: 11 }],
  ['why is sales higher in October', 'why', { y: C('बिक्री'), m: 10 }], ['what caused the jump in sales in October', 'why', { y: C('बिक्री'), m: 10 }], ['what drove the rise in profit in August', 'why', { y: C('लाभ'), m: 8 }],
  ['reason for the fall in sales in February', 'why', { y: C('बिक्री'), m: 2 }], ['explain why sales fell in May', 'why', { y: C('बिक्री'), m: 5 }], ['why were sales low in May', 'why', { y: C('बिक्री'), m: 5 }],
  ['why did expenditure increase in July', 'why', { y: C('खर्च'), m: 7 }], ['why did sales change in December', 'why', { y: C('बिक्री'), m: 12 }], ['why did sales go down from October to November', 'why', { y: C('बिक्री') }],
  ['what happened to sales in October', 'why', { y: C('बिक्री'), m: 10 }], ['why did sales go up', 'why', { y: C('बिक्री') }], ['why did profit fall', 'why', { y: C('लाभ') }], ['how come sales dropped in June', 'why', { y: C('बिक्री'), m: 6 }],
  ['what is behind the rise in sales in October', 'why', { y: C('बिक्री'), m: 10 }], ['why was profit so low in March', 'why', { y: C('लाभ'), m: 3 }], ['why did sales shoot up in October', 'why', { y: C('बिक्री'), m: 10 }],
  ['bikri october mein kyon badhi', 'why', { y: C('बिक्री'), m: 10 }], ['munafa march mein kyon ghata', 'why', { y: C('लाभ'), m: 3 }], ['bikri may mein kam kyon hui', 'why', { y: C('बिक्री'), m: 5 }], ['october ki bikri zyada kyon hai', 'why', { y: C('बिक्री'), m: 10 }],
  ['kharch july mein kyun badha', 'why', { y: C('खर्च'), m: 7 }], ['november mein munafa kyon gira', 'why', { y: C('लाभ'), m: 11 }], ['bikri kyon badhi', 'why', { y: C('बिक्री') }], ['bikri me girawat ka karan kya hai', 'why', { y: C('बिक्री') }],
  ['बिक्री अक्टूबर में क्यों बढ़ी', 'why', { y: C('बिक्री'), m: 10 }], ['मार्च में लाभ क्यों घटा', 'why', { y: C('लाभ'), m: 3 }], ['मई में बिक्री कम क्यों हुई', 'why', { y: C('बिक्री'), m: 5 }], ['खर्च जुलाई में क्यों बढ़ा', 'why', { y: C('खर्च'), m: 7 }],
  ['अक्टूबर की बिक्री ज़्यादा क्यों है', 'why', { y: C('बिक्री'), m: 10 }], ['बिक्री में गिरावट का कारण क्या है', 'why', { y: C('बिक्री') }], ['नवंबर में लाभ कम होने की वजह', 'why', { y: C('लाभ'), m: 11 }],
  // ---- compare
  ['compare जीरा and गेहूं', 'compare', { a: 'जीरा', b: 'गेहूं' }], ['compare जीरा with गेहूं', 'compare', { a: 'जीरा', b: 'गेहूं' }], ['जीरा vs गेहूं', 'compare', { a: 'जीरा', b: 'गेहूं' }], ['जीरा versus गेहूं sales', 'compare', { a: 'जीरा', b: 'गेहूं' }],
  ['difference between जीरा and गेहूं', 'compare', { a: 'जीरा', b: 'गेहूं' }], ['how does जीरा compare to गेहूं', 'compare', { a: 'जीरा', b: 'गेहूं' }], ['जीरा against गेहूं', 'compare', { a: 'जीरा', b: 'गेहूं' }],
  ['compare sales of जीरा and गेहूं', 'compare', { a: 'जीरा', b: 'गेहूं' }], ['compare अजमेर and जयपुर profit', 'compare', { a: 'अजमेर', b: 'जयपुर' }], ['अजमेर vs पाली', 'compare', { a: 'अजमेर', b: 'पाली' }],
  ['jeera aur gehun ki tulna', 'compare', { a: 'जीरा', b: 'गेहूं' }], ['jeera vs gehun', 'compare', { a: 'जीरा', b: 'गेहूं' }], ['ajmer aur jaipur ki tulna karo', 'compare', { a: 'अजमेर', b: 'जयपुर' }], ['jeera ka gehun se muqabla', 'compare', { a: 'जीरा', b: 'गेहूं' }],
  ['जीरा बनाम गेहूं', 'compare', { a: 'जीरा', b: 'गेहूं' }], ['जीरा और गेहूं की तुलना', 'compare', { a: 'जीरा', b: 'गेहूं' }], ['अजमेर और जयपुर की तुलना करो', 'compare', { a: 'अजमेर', b: 'जयपुर' }], ['जीरा की गेहूं से तुलना', 'compare', { a: 'जीरा', b: 'गेहूं' }],
  ['compare जीरा', 'ask'], ['compare mandi and retail sales', 'ask'],
  // ---- rising / falling
  ['is any crop falling', 'direction', { want: 'down' }], ['which crop is declining', 'direction', { want: 'down' }], ['which crops are rising', 'direction', { want: 'up' }], ['is any district falling month by month', 'direction', { want: 'down' }],
  ['are any crops trending down', 'direction', { want: 'down' }], ['which district is growing', 'direction', { want: 'up' }], ['any crop with a decreasing trend', 'direction', { want: 'down' }], ['which crop is dropping', 'direction', { want: 'down' }],
  ['which district is improving month after month', 'direction', { want: 'up' }], ['is there a crop whose sales keep falling', 'direction', { want: 'down' }], ['which crops are on the way up', 'direction', { want: 'up' }], ['are any districts declining', 'direction', { want: 'down' }],
  ['kaun si fasal gir rahi hai', 'direction', { want: 'down' }], ['kaun sa jila badh raha hai', 'direction', { want: 'up' }], ['koi fasal ghat rahi hai kya', 'direction', { want: 'down' }], ['kaunsi fasal badh rahi hai', 'direction', { want: 'up' }], ['kis jile ki bikri ghat rahi hai', 'direction', { want: 'down' }],
  ['कौन सी फसल गिर रही है', 'direction', { want: 'down' }], ['कौन सा जिला बढ़ रहा है', 'direction', { want: 'up' }], ['कोई फसल घट रही है क्या', 'direction', { want: 'down' }], ['किस जिले की बिक्री गिर रही है', 'direction', { want: 'down' }],
  // ---- rank
  ['which month had the lowest sales', 'rank', { month: true, dir: 'lo' }], ['which month had the highest profit', 'rank', { month: true, dir: 'hi' }], ['best month for sales', 'rank', { month: true, dir: 'hi' }], ['worst month for profit', 'rank', { month: true, dir: 'lo' }],
  ['which month made the most money', 'rank', { month: true, dir: 'hi' }], ['lowest sales month', 'rank', { month: true, dir: 'lo' }], ['in which month were sales the highest', 'rank', { month: true, dir: 'hi' }], ['which month was the weakest for sales', 'rank', { month: true, dir: 'lo' }],
  ['top 3 districts by profit', 'rank', { n: 3, dir: 'hi' }], ['bottom 3 crops by sales', 'rank', { n: 3, dir: 'lo' }], ['top 5 crops by sales', 'rank', { n: 5, dir: 'hi' }], ['best 2 districts by profit', 'rank', { n: 2, dir: 'hi' }], ['worst 2 districts by profit', 'rank', { n: 2, dir: 'lo' }],
  ['show me the top 3 crops', 'rank', { n: 3, dir: 'hi' }], ['3 best districts for sales', 'rank', { n: 3, dir: 'hi' }], ['which district has the most transactions', 'rank', { dir: 'hi' }], ['which crop has the fewest transactions', 'rank', { dir: 'lo' }],
  ['sabse kam bikri kis mahine mein hui', 'rank', { month: true, dir: 'lo' }], ['sabse zyada munafa kis mahine mein hua', 'rank', { month: true, dir: 'hi' }], ['top 3 jile munafa ke hisab se', 'rank', { n: 3, dir: 'hi' }], ['sabse achha mahina kaun sa hai', 'rank', { month: true, dir: 'hi' }],
  ['सबसे कम बिक्री किस माह में हुई', 'rank', { month: true, dir: 'lo' }], ['सबसे ज़्यादा लाभ किस महीने में हुआ', 'rank', { month: true, dir: 'hi' }], ['सबसे अच्छा महीना कौन सा है', 'rank', { month: true, dir: 'hi' }], ['शीर्ष 3 जिले लाभ के अनुसार', 'rank', { n: 3, dir: 'hi' }],
  // ---- count where a number passes a test
  ['how many transactions had payment delay more than 10 days', 'countwhere', { col: C('भुगतान दिन'), op: '>', value: 10 }], ['number of transactions with payment delay above 10', 'countwhere', { col: C('भुगतान दिन'), op: '>', value: 10 }],
  ['how many rows have sales below 50000', 'countwhere', { col: C('बिक्री'), op: '<', value: 50000 }], ['how many transactions had quantity above 50', 'countwhere', { col: C('मात्रा'), op: '>', value: 50 }],
  ['how many entries have profit less than 0', 'countwhere', { col: C('लाभ'), op: '<', value: 0 }], ['count transactions where payment delay is over 10 days', 'countwhere', { col: C('भुगतान दिन'), op: '>', value: 10 }],
  ['how many sales were greater than 100000', 'countwhere', { col: C('बिक्री'), op: '>', value: 100000 }], ['how many orders took longer than 12 days to be paid', 'countwhere', { col: C('भुगतान दिन'), op: '>', value: 12 }],
  ['kitne lenden mein bhugtan 10 din se zyada laga', 'countwhere|agent', { col: C('भुगतान दिन'), op: '>', value: 10 }], ['kitni entry mein bikri 50000 se kam hai', 'countwhere|agent', { col: C('बिक्री'), op: '<', value: 50000 }],
  ['कितने लेनदेन में भुगतान दिन 10 से ज्यादा है', 'countwhere|agent', { col: C('भुगतान दिन'), op: '>', value: 10 }],
  // ---- must NOT be taken for a skill (other parts of the chat answer these)
  ['total sales by crop', null], ['average rate', null], ['show profit by district', null], ['how many rows', null], ['what affects sales', null], ['plot sales by month', null], ['make a dashboard', null], ['add total sales as a headline number', null],
  ['colour rows where sales above 1000000 red', null], ['delete rows where profit is below 0', null], ['sales growth from January to December', null], ['profit margin by crop', null], ['total sales', null], ['average payment days by sale type', null],
  ['कुल बिक्री', null], ['जिले के अनुसार कुल लाभ', null], ['kul bikri fasal ke hisab se', null], ['profit trend', null], ['sort by sales', null], ['how many different crops', null], ['top performer', null], ['show only जीरा', null],
];
let fails = 0, total = 0; const byKind = {};
(async () => {
  const browser = await chromium.launch(); const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage(); const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => { try { localStorage.setItem('stellura_tour_done', '1'); localStorage.setItem('sda_first_run', 'done'); localStorage.setItem('stellura_roles_auto', '0'); } catch (x) {} });
  await page.goto(BASE + '/', { waitUntil: 'load' }); await page.waitForTimeout(800);
  await page.setInputFiles('#fileInput', F); await page.waitForTimeout(2500); await page.click('#chatFab'); await page.waitForSelector('#chatPanel .ch-card'); await page.waitForTimeout(400);
  await page.waitForFunction(() => STL.chat.ctx || STL.chat.ask, null, { timeout: 15000 }); await page.evaluate(() => STL.chat.ask('total sales')); await page.waitForTimeout(1200);
  const got = await page.evaluate(qs => qs.map(q => { const ctx = STL.chat.ctx, r = STL.insight.read(q, ctx); return r ? { kind: r.kind, y: r.y, m: (r.iso && r.iso.length ? +r.iso[0].slice(5) : (r.months || [])[0]), a: r.a, b: r.b, want: r.want, month: !!r.month, dir: r.dir, n: r.n, col: r.col, op: r.op, value: r.value, say: r.say } : null; }), BANK.map(b => b[0]));
  BANK.forEach((b, i) => {
    const [q, kind, ex] = b, g = got[i], gk = g ? g.kind : null, kinds = String(kind).split('|'); let ok = kinds.indexOf(String(gk)) >= 0 || (kind === 'countwhere|agent' && gk === null);
    if (ok && ex && g) for (const k of Object.keys(ex)) { const want = ex[k], have = g[k]; if (k === 'm' && want !== undefined && have !== want && have !== undefined) ok = false; else if (k === 'm' && have === undefined && want !== undefined) { /* the biggest change is found when the month is only implied by “from … to …” */ } else if (k !== 'm' && have !== want && !(k === 'month' && want === true && have === true)) ok = false; }
    const lang = /[ऀ-ॿ]/.test(q) ? 'hindi' : /\b(kya|kyon|kyun|kaun|kaunsi|kaunsa|mein|hai|hua|hui|kitne|kitni|bikri|munafa|kharch|jila|jile|fasal|batao|karo|aur|ka|ki|ke|sabse|mahine|mahina|badha|ghata|gir|badh|ghat|dikh|dekhna|khaas|saransh|tulna|pehle)\b/i.test(q) ? 'hinglish' : 'english';
    byKind[kind + ' ' + lang] = byKind[kind + ' ' + lang] || [0, 0]; byKind[kind + ' ' + lang][1]++; total++;
    if (ok) byKind[kind + ' ' + lang][0]++; else { fails++; console.log('FAIL  [' + kind + '] ' + q + '  -> ' + JSON.stringify(g)); }
  });
  console.log('\n' + Object.keys(byKind).map(k => k + ': ' + byKind[k][0] + '/' + byKind[k][1]).join('\n'));
  console.log('\n' + (total - fails) + '/' + total + ' phrasings read as intended');
  if (errors.length) { console.log('FAIL page errors', errors); fails++; }
  await browser.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})();
