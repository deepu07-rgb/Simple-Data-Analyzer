// Makes docs/Stellura-QuickStart.pdf (one A4 page) from static/guide/quickstart.html.
//   (start the app, then)  NODE_PATH=/opt/node-tools/node_modules BASE=http://127.0.0.1:5000 node tools/make_quickstart_pdf.js
const { chromium } = require('playwright'); const path = require('path');
const BASE = process.env.BASE || 'http://127.0.0.1:5000';
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  await p.goto(BASE + '/static/guide/quickstart.html', { waitUntil: 'networkidle' }); await p.evaluate(() => document.fonts.ready);
  const out = path.join(__dirname, '..', 'docs', 'Stellura-QuickStart.pdf');
  await p.pdf({ path: out, format: 'A4', printBackground: true, margin: { top: 0, right: 0, bottom: 0, left: 0 }, preferCSSPageSize: true });
  console.log('wrote', out); await b.close();
})();
