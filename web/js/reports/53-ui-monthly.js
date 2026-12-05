// =====================================================================
//  MONTHLY REPORT dialog and the one-page PDF  /  मासिक रिपोर्ट — एक पृष्ठ का PDF
//  Choose the date column and the month; the page shows the records, the total, the change from last month, one chart,
//  a table and plain sentences, in English or Hindi. It is drawn here (so Devanagari is shaped by the browser) and turned
//  into an A4 PDF by the local server. Nothing leaves the computer.
//    STL.openMonthly()                          the dialog
//    STL.monthlyPage(res, opts) -> Promise<dataURL>   the page as a picture (A4 portrait, 1240 x 1754)
// =====================================================================
(function () {
  'use strict';
  var STL = window.STL = window.STL || {}, U = STL.ui, H = STL.rep, MR = STL.monthly;
  var T = U.T, esc = U.esc, fmt = U.fmt;
  function $(id) { return document.getElementById(id); }
  function uiLang() { return (typeof uiLanguage !== 'undefined' && uiLanguage === 'hi') ? 'hi' : 'en'; }
  var FONT = "'Noto Sans Devanagari','Mangal','Nirmala UI','Inter','Segoe UI',sans-serif";
  var W = 1240, PH = 1754, M0 = 70;
  var PURPLE = '#6d5bd0', INK = '#1e1b4b', GREY = '#64748b', LINE = '#e2e8f0', SOFT = '#f6f5fd';

  function wrap(ctx, text, maxW, maxLines) {
    var words = String(text).split(/\s+/).filter(Boolean), lines = [], cur = '';
    words.forEach(function (w) {
      var t = cur ? cur + ' ' + w : w;
      if (ctx.measureText(t).width <= maxW) { cur = t; return; }
      if (cur) lines.push(cur); cur = w;
      while (ctx.measureText(cur).width > maxW && cur.length > 1) { var k = cur.length - 1; while (k > 1 && ctx.measureText(cur.slice(0, k)).width > maxW) k--; lines.push(cur.slice(0, k)); cur = cur.slice(k); }
    });
    if (cur) lines.push(cur);
    if (maxLines && lines.length > maxLines) { lines = lines.slice(0, maxLines); lines[maxLines - 1] = lines[maxLines - 1].replace(/\s*\S{0,2}$/, '') + '…'; }
    return lines;
  }
  function one(ctx, text, maxW) { return wrap(ctx, text, maxW, 1)[0] || ''; }
  function rr(ctx, x, y, w, h, r, fill, stroke) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 2; ctx.stroke(); }
  }
  function loadImg(url) { return new Promise(function (res, rej) { var im = new Image(); im.onload = function () { res(im); }; im.onerror = function () { rej(new Error('picture')); }; im.src = url; }); }
  function fonts() {
    if (!document.fonts || !document.fonts.load) return Promise.resolve();
    return Promise.all(['700 30px "Noto Sans Devanagari"', '400 22px "Noto Sans Devanagari"', '700 30px Inter', '400 22px Inter'].map(function (f) { return document.fonts.load(f, 'अaA1').catch(function () {}); }));
  }
  function ymd(d, lang) { return d.getDate() + ' ' + MR.monthShort(d.getMonth() + 1, lang || 'en') + ' ' + d.getFullYear(); }

  // ------------------------------------------------------------ the chart
  function chartUrl(res, lang, w, h) {
    return new Promise(function (resolve, reject) {
      STL.ensureECharts(function () {
        try {
          var div = document.createElement('div'); div.style.cssText = 'position:fixed;left:-20000px;top:0;width:' + w + 'px;height:' + h + 'px;background:#fff'; document.body.appendChild(div);
          var inst = echarts.init(div, null, { renderer: 'canvas', width: w, height: h }), byDay = !res.groups;
          var cats = byDay ? res.days.map(function (d) { return String(d.d); }) : res.groups.map(function (g) { return g.label; }), vals = byDay ? res.days.map(function (d) { return d.value === null || !d.n ? 0 : d.value; }) : res.groups.map(function (g) { return g.value; });
          var fmtV = function (v) { return MR.indian(v, v === Math.round(v) ? 0 : 2); };
          var common = { animation: false, textStyle: { fontFamily: FONT }, grid: byDay ? { left: 20, right: 20, top: 30, bottom: 36, containLabel: true } : { left: 20, right: 130, top: 10, bottom: 10, containLabel: true } };
          var series = [{ type: 'bar', data: vals, itemStyle: { color: PURPLE, borderRadius: byDay ? [4, 4, 0, 0] : [0, 6, 6, 0] }, barMaxWidth: byDay ? 26 : 34, label: { show: !byDay || vals.length <= 16, position: byDay ? 'top' : 'right', fontSize: 16, fontFamily: FONT, color: '#334155', formatter: function (p) { return p.value ? fmtV(p.value) : ''; } } }];
          inst.setOption(byDay ? Object.assign(common, { xAxis: { type: 'category', data: cats, axisLabel: { fontSize: 15, fontFamily: FONT, color: GREY, interval: cats.length > 16 ? 1 : 0 }, axisLine: { lineStyle: { color: LINE } } }, yAxis: { type: 'value', axisLabel: { fontSize: 14, color: GREY, formatter: fmtV }, splitLine: { lineStyle: { color: '#eef0f6' } } }, series: series })
            : Object.assign(common, { yAxis: { type: 'category', inverse: true, data: cats, axisLabel: { fontSize: 17, fontFamily: FONT, color: '#1e293b', width: 250, overflow: 'truncate' }, axisLine: { lineStyle: { color: LINE } }, axisTick: { show: false } }, xAxis: { type: 'value', show: false }, series: series }));
          var url = inst.getDataURL({ pixelRatio: 2, backgroundColor: '#ffffff' }); inst.dispose(); div.remove(); resolve(url);
        } catch (e) { reject(e); }
      });
    });
  }

  // ------------------------------------------------------------ the page
  // opts = { lang, title, source, dateName }
  STL.monthlyPage = function (res, opts) {
    var lang = opts.lang, hi = lang === 'hi', TT = function (a, b) { return hi ? b : a; };
    var mn = MR.monthName(res.y, res.m, lang), pm = /^(\d{4})-(\d{2})$/.exec(res.prevMonth), pn = MR.monthName(+pm[1], +pm[2], lang), f = res.fn, what = res.measure ? res.measure.name : '';
    var sub = f === 'count' ? TT('Records', 'रिकॉर्ड') : (f === 'avg' ? TT('Average ', 'औसत ') : TT('Total ', 'कुल ')) + what;
    var chartTitle = res.groups ? (hi ? res.groupName + ' के अनुसार ' + sub : sub + ' by ' + res.groupName) : (hi ? 'दिन के अनुसार ' + sub + ' — ' + mn : sub + ' by day — ' + mn);
    var story = MR.story(res, lang), cautions = MR.cautions(res, lang);
    return fonts().then(function () {
      var cv = document.createElement('canvas'); cv.width = W; cv.height = PH; var c = cv.getContext('2d'); c.textBaseline = 'alphabetic';
      c.fillStyle = '#fff'; c.fillRect(0, 0, W, PH); c.fillStyle = PURPLE; c.fillRect(0, 0, W, 14);
      var cw = W - 2 * M0;
      // header
      c.fillStyle = PURPLE; c.font = '700 22px ' + FONT; c.fillText(TT('MONTHLY REPORT', 'मासिक रिपोर्ट'), M0, 76);
      c.fillStyle = INK; c.font = '700 46px ' + FONT; c.fillText(one(c, opts.title || TT('Monthly report', 'मासिक रिपोर्ट'), cw - 380), M0, 132);
      c.fillStyle = PURPLE; c.font = '700 40px ' + FONT; var mw = c.measureText(mn).width; c.fillText(mn, W - M0 - mw, 132);
      c.fillStyle = GREY; c.font = '400 21px ' + FONT; c.fillText(one(c, TT('Source: ', 'स्रोत: ') + (opts.source || '') + '  ·  ' + TT('Date column: ', 'तारीख वाला कॉलम: ') + (opts.dateName || '') + '  ·  ' + TT('Prepared: ', 'तैयार: ') + ymd(new Date(), lang), cw), M0, 170);
      c.fillStyle = LINE; c.fillRect(M0, 190, cw, 2);
      // headline numbers
      var tiles = [], ch = f === 'count' ? res.rowsChange : res.change, arrow = function (x) { return x === null || x === undefined ? '–' : (x > 0 ? '▲ ' : x < 0 ? '▼ ' : '') + MR.pct(x); };
      tiles.push({ l: TT('Records', 'रिकॉर्ड'), v: MR.indian(res.rows), s: res.prevRows ? TT('last month: ', 'पिछला माह: ') + MR.indian(res.prevRows) : TT('no records last month', 'पिछले माह कोई रिकॉर्ड नहीं') });
      if (f !== 'count') tiles.push({ l: sub, v: res.total === null ? '–' : MR.indian(res.total), s: res.prevTotal !== null ? TT('last month: ', 'पिछला माह: ') + MR.indian(res.prevTotal) : TT('no value last month', 'पिछले माह का मान नहीं') });
      tiles.push({ l: TT('Change vs last month', 'पिछले माह से बदलाव'), v: arrow(ch), s: ch === null || ch === undefined ? TT('no comparison', 'तुलना नहीं') : TT('compared with ', 'तुलना: ') + pn });
      if (res.groups && res.groups.length) tiles.push({ l: TT('Highest ', 'सबसे अधिक ') + res.groupName, v: res.groups[0].label, s: MR.indian(res.groups[0].value) + (res.groups[0].share !== null ? ' · ' + MR.pct(res.groups[0].share) : ''), small: true });
      else if (res.average !== undefined) tiles.push({ l: TT('Average per record', 'प्रति रिकॉर्ड औसत'), v: MR.indian(res.average, 2), s: '' });
      var tw = (cw - 18 * (tiles.length - 1)) / tiles.length;
      tiles.forEach(function (t, i) {
        var x = M0 + i * (tw + 18), y = 214; rr(c, x, y, tw, 150, 16, SOFT, LINE);
        c.fillStyle = GREY; c.font = '600 20px ' + FONT; c.fillText(one(c, t.l, tw - 32), x + 18, y + 38);
        var size = t.small ? 38 : 52; c.fillStyle = INK; c.font = '700 ' + size + 'px ' + FONT; while (c.measureText(t.v).width > tw - 36 && size > 22) { size -= 2; c.font = '700 ' + size + 'px ' + FONT; }
        c.fillText(t.v, x + 18, y + 98); c.fillStyle = GREY; c.font = '400 19px ' + FONT; c.fillText(one(c, t.s, tw - 32), x + 18, y + 132);
      });
      // budget the rest of the page
      var top = 388, bottom = PH - 150, area = bottom - top, GAP = 22;
      c.font = '400 24px ' + FONT; var sl = []; story.forEach(function (t) { sl.push(wrap(c, '•  ' + t, cw - 24, 2)); });
      var storyLines = sl.reduce(function (t, x) { return t + x.length; }, 0), storyH = 24 + 50 + storyLines * 31 + 8;
      var rowsN = res.groups ? res.groups.length + (res.others ? 1 : 0) + (f === 'sum' ? 1 : 0) : 0, rowH = 40, tableH = res.groups ? 46 + rowsN * rowH + 8 : 0;
      var chartH = area - storyH - tableH - GAP * (res.groups ? 2 : 1);
      if (chartH < 360 && res.groups) {
        var drop = Math.ceil((360 - chartH) / rowH), keep = Math.max(3, res.groups.length - drop), gone = res.groups.slice(keep);
        if (gone.length && f !== 'avg') { var gv = gone.reduce(function (t, g) { return t + g.value; }, 0), gs = gone.reduce(function (t, g) { return t + (g.share || 0); }, 0); res.others = res.others ? { n: res.others.n + gone.length, value: res.others.value + gv, share: res.others.share === null ? null : res.others.share + gs } : { n: gone.length, value: gv, share: gs }; }   // what is not listed is still in "Others", so the rows add up
        res.groups = res.groups.slice(0, keep); rowsN = res.groups.length + (res.others ? 1 : 0) + (f === 'sum' ? 1 : 0); tableH = 46 + rowsN * rowH + 8; chartH = area - storyH - tableH - GAP * 2; }
      chartH = Math.max(320, Math.min(chartH, 640));
      return chartUrl(res, lang, cw - 36, chartH - 64).then(loadImg).then(function (im) {
        var y = top; rr(c, M0, y, cw, chartH, 16, '#fff', LINE);
        c.fillStyle = INK; c.font = '700 25px ' + FONT; c.fillText(one(c, chartTitle, cw - 36), M0 + 18, y + 40); c.drawImage(im, M0 + 18, y + 54, cw - 36, chartH - 64); y += chartH + GAP;
        // sentences
        c.fillStyle = PURPLE; c.font = '700 24px ' + FONT; c.fillText(TT('What the numbers say', 'आँकड़े क्या बताते हैं'), M0, y + 30); y += 70;
        c.fillStyle = '#1e293b'; c.font = '400 24px ' + FONT; sl.forEach(function (ls) { ls.forEach(function (ln, i) { c.fillText(i ? '    ' + ln : ln, M0 + 6, y); y += 31; }); }); y += 8 + GAP - 8;
        // table
        if (res.groups) {
          var cols = [cw * 0.34, cw * 0.17, cw * 0.17, cw * 0.15, cw * 0.17], x0 = M0, heads = [res.groupName, mn, pn, TT('Change', 'बदलाव'), TT('Share', 'हिस्सा')];
          rr(c, M0, y, cw, 40, 8, SOFT); c.fillStyle = PURPLE; c.font = '700 20px ' + FONT;
          var xx = x0 + 14; heads.forEach(function (h, i) { var tx = one(c, h, cols[i] - 20); if (i === 0) c.fillText(tx, xx, y + 27); else c.fillText(tx, xx + cols[i] - 28 - c.measureText(tx).width, y + 27); xx += cols[i]; }); y += 46;
          var lines = res.groups.map(function (g) { return [g.label, MR.indian(g.value), g.prev === null ? '–' : MR.indian(g.prev), g.change === null ? '–' : arrow(g.change), g.share === null ? '–' : MR.pct(g.share)]; });
          if (res.others) lines.push([TT('Others (', 'अन्य (') + res.others.n + ')', MR.indian(res.others.value), '', '', res.others.share === null ? '' : MR.pct(res.others.share)]);
          if (f === 'sum') lines.push([TT('Total', 'कुल योग'), MR.indian(res.total), res.prevTotal === null ? '–' : MR.indian(res.prevTotal), arrow(res.change), '100%'].map(function (t, i) { return t; }));
          lines.forEach(function (ln, r) {
            var last = f === 'sum' && r === lines.length - 1; if (last) { c.fillStyle = LINE; c.fillRect(M0, y - 4, cw, 2); }
            c.font = (last ? '700 ' : '400 ') + '22px ' + FONT; c.fillStyle = INK; xx = x0 + 14;
            ln.forEach(function (t, i) { var tx = one(c, t, cols[i] - 20); if (i === 0) c.fillText(tx, xx, y + 27); else c.fillText(tx, xx + cols[i] - 28 - c.measureText(tx).width, y + 27); xx += cols[i]; });
            if (!last && r < lines.length - 1) { c.fillStyle = '#eef0f6'; c.fillRect(M0, y + rowH - 4, cw, 1); } y += rowH;
          });
        }
        // cautions and footer
        c.fillStyle = GREY; c.font = '400 20px ' + FONT; var cy = PH - 112; cautions.slice(0, 3).forEach(function (t, i) { wrap(c, '※ ' + t, cw, 1).forEach(function (ln) { c.fillText(ln, M0, cy + i * 26); }); });
        c.fillStyle = LINE; c.fillRect(M0, PH - 62, cw, 2); c.fillStyle = '#94a3b8'; c.font = '400 18px ' + FONT;
        c.fillText('Stellura  ·  ' + (opts.source || '') + '  ·  ' + ymd(new Date(), lang), M0, PH - 30); var pg = '1 / 1'; c.fillText(pg, W - M0 - c.measureText(pg).width, PH - 30);
        return cv.toDataURL('image/png');
      });
    });
  };

  // ------------------------------------------------------------ the dialog
  function docName() { var e = $('documentName'); return e ? e.textContent.trim().replace(/\.(xlsx?|csv|tsv|txt)$/i, '') : ''; }
  function post(url, body) {
    return fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(function (r) {
      if (!r.ok) return r.json().then(function (j) { throw new Error(j.error || 'PDF failed'); }, function () { throw new Error('PDF failed'); }); return r.blob();
    });
  }
  STL.openMonthly = function () {
    if (window.BIG && BIG.active) { H.needData(); return; }
    if (!U.hasData()) {
      var o0 = U.overlay('mrDialog', '<div class="prj-h"><b>' + T('Monthly report', 'मासिक रिपोर्ट') + '</b><button id="mrX" aria-label="close">×</button></div><div class="rp-hero"><b>' + T('Open this month\'s file first.', 'पहले इस माह की फ़ाइल खोलें।') + '</b><div class="big-sub">' + T('Excel or CSV with one row per record and a date column.', 'एक्सेल या CSV, जिसमें हर रिकॉर्ड की एक पंक्ति और तारीख वाला कॉलम हो।') + '</div></div><div class="prj-row"><button class="tb-btn primary" id="mrOpen">' + T('Open a file…', 'फ़ाइल खोलें…') + '</button></div>', false);
      $('mrX').onclick = function () { o0.remove(); }; $('mrOpen').onclick = function () { o0.remove(); var fi = $('fileInput'); if (fi) fi.click(); }; return;
    }
    // old-font files are read as Unicode Hindi for the group names
    var lv = STL.chat && STL.chat.legacyView ? STL.chat.legacyView(headers, rawData) : null, HD = lv ? lv.H : headers.slice(), RD = lv ? lv.R : rawData;
    var dcs = MR.dateColumns(HD, RD), guessed = dcs.length > 0, dcOpts = guessed ? dcs : HD.map(function (h, ci) { return { ci: ci, name: String(h), dayFirst: true }; });
    var S = { dc: dcOpts[0].ci, months: [], month: '', sug: null, fig: 0, grp: 'auto', lang: uiLang(), title: docName(), tok: 0, last: null };
    function dcInfo() { return dcOpts.filter(function (d) { return d.ci === S.dc; })[0] || dcOpts[0]; }
    function setDate() { var d = dcInfo(); S.months = MR.months(HD, RD, S.dc, d.dayFirst); S.month = S.months.length ? S.months[S.months.length - 1].key : ''; S.sug = MR.suggest(HD, RD, S.dc); S.fig = 0; S.grp = 'auto'; }
    setDate();
    var o = null;
    function figures() { var L = S.sug.measures.map(function (m) { return { v: 'm' + m.ci, label: (m.fn === 'avg' ? T('Average of ', 'औसत: ') : T('Total of ', 'कुल: ')) + m.name, m: m }; }); L.push({ v: 'count', label: T('Count of records', 'रिकॉर्ड की गिनती'), m: null }); return L; }
    function curFigure() { var L = figures(); return L[Math.min(S.fig, L.length - 1)]; }
    function groupOpts() { var L = S.sug.groups.map(function (g) { return { v: String(g.ci), label: g.name }; }); L.push({ v: 'day', label: T('Day of the month', 'महीने का दिन') }); return L; }
    function curGroup() { var L = groupOpts(); if (S.grp === 'auto') return L[0].v; return S.grp; }
    function opts(list, sel) { return list.map(function (x) { return '<option value="' + esc(x.v) + '"' + (String(x.v) === String(sel) ? ' selected' : '') + '>' + esc(x.label) + '</option>'; }).join(''); }
    function render() {
      var hasMonths = S.months.length > 0;
      var html = '<div class="prj-h"><b>' + T('Monthly report — one page', 'मासिक रिपोर्ट — एक पृष्ठ') + '</b><button id="mrX" aria-label="close">×</button></div>' +
        '<div class="big-note">' + T('Pick the month. You get one A4 page: records, total, change from last month, one chart, a table and plain sentences — ready to print or send.', 'माह चुनें। आपको एक A4 पृष्ठ मिलेगा: रिकॉर्ड, कुल योग, पिछले माह से बदलाव, एक चार्ट, तालिका और सरल वाक्य — छापने या भेजने के लिए तैयार।') + '</div>' +
        (guessed ? '' : '<div class="rp-warn">' + T('I could not find a column of dates by myself. Choose the date column below.', 'मुझे तारीखों वाला कॉलम अपने आप नहीं मिला। नीचे से तारीख वाला कॉलम चुनें।') + '</div>') +
        '<div class="mr-grid"><label class="rp-field"><span>' + T('Date column', 'तारीख वाला कॉलम') + '</span><select id="mrDc" class="big-select">' + opts(dcOpts.map(function (d) { return { v: d.ci, label: d.name }; }), S.dc) + '</select></label>' +
        '<label class="rp-field"><span>' + T('Month', 'माह') + '</span><select id="mrMonth" class="big-select">' + (hasMonths ? S.months.slice().reverse().map(function (m) { return '<option value="' + m.key + '"' + (m.key === S.month ? ' selected' : '') + '>' + esc(MR.monthName(m.y, m.m, S.lang) + ' — ' + fmt(m.n) + ' ' + T('records', 'रिकॉर्ड')) + '</option>'; }).join('') : '<option value="">' + T('(no dates found)', '(कोई तारीख नहीं मिली)') + '</option>') + '</select></label>' +
        (hasMonths ? '<label class="rp-field"><span>' + T('Figure', 'आँकड़ा') + '</span><select id="mrFig" class="big-select">' + opts(figures(), curFigure().v) + '</select></label>' +
        '<label class="rp-field"><span>' + T('Chart by', 'चार्ट किसके अनुसार') + '</span><select id="mrGrp" class="big-select">' + opts(groupOpts(), curGroup()) + '</select></label>' : '') +
        '<label class="rp-field"><span>' + T('Page language', 'पृष्ठ की भाषा') + '</span><select id="mrLang" class="big-select"><option value="en"' + (S.lang === 'en' ? ' selected' : '') + '>English</option><option value="hi"' + (S.lang === 'hi' ? ' selected' : '') + '>हिन्दी</option></select></label>' +
        '<label class="rp-field"><span>' + T('Title on the page', 'पृष्ठ का शीर्षक') + '</span><input id="mrTitle" class="big-input" value="' + esc(S.title) + '"></label></div>' +
        '<div class="mr-prev" id="mrPrev"><div class="big-sub" id="mrState">' + (hasMonths ? T('Drawing the page…', 'पृष्ठ बन रहा है…') : T('No month to show.', 'दिखाने के लिए कोई माह नहीं।')) + '</div></div>' +
        '<div class="prj-row" style="margin-top:10px;flex-wrap:wrap"><button class="tb-btn primary" id="mrPdf"' + (hasMonths ? '' : ' disabled') + '>' + T('Download PDF', 'PDF डाउनलोड करें') + '</button><button class="tb-btn" id="mrPng"' + (hasMonths ? '' : ' disabled') + '>' + T('Picture (PNG)', 'चित्र (PNG)') + '</button><button class="tb-btn" id="mrClose">' + T('Close', 'बंद करें') + '</button></div>';
      o = U.overlay('mrDialog', html, true);
      $('mrX').onclick = $('mrClose').onclick = function () { o.remove(); };
      $('mrDc').onchange = function () { S.dc = +this.value; setDate(); render(); };
      if ($('mrMonth')) $('mrMonth').onchange = function () { S.month = this.value; draw(); };
      if ($('mrFig')) $('mrFig').onchange = function () { S.fig = figures().map(function (x) { return x.v; }).indexOf(this.value); draw(); };
      if ($('mrGrp')) $('mrGrp').onchange = function () { S.grp = this.value; draw(); };
      $('mrLang').onchange = function () { S.lang = this.value; render(); };
      var t; $('mrTitle').oninput = function () { S.title = this.value; clearTimeout(t); t = setTimeout(draw, 350); };
      $('mrPdf').onclick = function () { download('pdf'); }; $('mrPng').onclick = function () { download('png'); };
      if (hasMonths) draw();
    }
    function compute() {
      var d = dcInfo(), g = curGroup(), fig = curFigure();
      return MR.compute(HD, RD, { dateCol: S.dc, dayFirst: d.dayFirst, month: S.month, measure: fig.m, group: g === 'day' ? null : +g, top: 8 });
    }
    function draw() {
      if (!S.month || !$('mrPrev')) return; var tok = ++S.tok, st = $('mrState'); if (st) st.textContent = T('Drawing the page…', 'पृष्ठ बन रहा है…');
      var res; try { res = compute(); } catch (e) { if (st) st.textContent = e.message; return; }
      STL.monthlyPage(res, { lang: S.lang, title: S.title, source: docName(), dateName: dcInfo().name }).then(function (url) {
        if (tok !== S.tok || !$('mrPrev')) return; S.last = { url: url, res: res };
        $('mrPrev').innerHTML = '<img id="mrImg" alt="' + esc(T('Preview of the monthly report page', 'मासिक रिपोर्ट पृष्ठ का पूर्वावलोकन')) + '" src="' + url + '">';
      }).catch(function (e) { if (tok === S.tok && $('mrState')) $('mrState').textContent = T('Could not draw the page: ', 'पृष्ठ नहीं बन सका: ') + e.message; });
    }
    function fileBase() { return 'Monthly-report-' + S.month + (docName() ? '-' + docName().replace(/[^\wऀ-ॿ-]+/g, '_').slice(0, 40) : ''); }
    function save(blob, name) { var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000); }
    function download(kind) {
      if (!S.last) return; var url = S.last.url, res = S.last.res;
      var done = function (name) { if (typeof toast === 'function') toast(T('Downloaded: ', 'डाउनलोड हुआ: ') + name, 'success'); if (STL.logStep) STL.logStep('monthly', { en: 'Monthly report for ' + MR.monthName(res.y, res.m, 'en') + ' (' + kind.toUpperCase() + ')', hi: MR.monthName(res.y, res.m, 'hi') + ' की मासिक रिपोर्ट (' + kind.toUpperCase() + ')' }); };
      if (kind === 'png') { fetch(url).then(function (r) { return r.blob(); }).then(function (b) { save(b, fileBase() + '.png'); done(fileBase() + '.png'); }); return; }
      U.busy(T('Building the PDF…', 'PDF बन रहा है…'));
      post('/api/dashboard/pdf', { title: (S.title || 'Monthly report') + ' — ' + MR.monthName(res.y, res.m, S.lang), pages: [url] }).then(function (b) { U.busy(null); save(b, fileBase() + '.pdf'); done(fileBase() + '.pdf'); })
        .catch(function (e) { U.busy(null); if (typeof toast === 'function') toast(e.message, 'error'); });
    }
    render();
  };

  // ------------------------------------------------------------ doors in
  STL.extraTiles = STL.extraTiles || [];
  STL.extraTiles.push(['📅', 'Monthly report (one page)', 'मासिक रिपोर्ट (एक पृष्ठ)', 'Pick a month: totals, change, one chart, PDF', 'माह चुनें: योग, बदलाव, एक चार्ट, PDF', function () { STL.openMonthly(); }]);
  (STL.actions = STL.actions || []).push({ en: 'Monthly report — one-page PDF for a month', hi: 'मासिक रिपोर्ट — किसी माह का एक पृष्ठ PDF', kw: 'monthly report masik report month summary page pdf one page totals compare last month mahina saransh', run: function () { STL.openMonthly(); }, group: 'Reports' });
})();
