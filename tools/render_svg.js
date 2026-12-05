// Renders SVG files to transparent PNGs with the headless browser (the only dependency): node tools/render_svg.js out_dir size file.svg [file2.svg ...]
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
(async () => {
  const [out, sz, ...files] = process.argv.slice(2), size = +sz; fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
  for (const f of files) {
    const svg = fs.readFileSync(f, 'utf8');
    await p.setContent('<html><body style="margin:0;background:transparent">' + svg.replace(/width="\d+" height="\d+"/, 'width="' + size + '" height="' + size + '"') + '</body></html>');
    await p.screenshot({ path: path.join(out, path.basename(f, '.svg') + '-' + size + '.png'), omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
  }
  await b.close();
})();
