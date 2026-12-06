/*
 * Build and run a dashboard by talking to the chat (English; the words डैशबोर्ड / dashboard are both understood):
 *   "make a dashboard with total fare by payment type, trips by vendor and average tip by vendor"
 *   "add this to the dashboard"          "add average fare by day to the dashboard"
 *   "filter the dashboard to Cash"       "clear the dashboard filters"
 *   "call the dashboard NYC taxi, January 2025"      "use 3 columns"      "hide the headline numbers"
 *   "remove the last chart from the dashboard"       "what is on the dashboard"
 *   "open the dashboard"                 "download the dashboard as PDF / PowerPoint"
 * Every chart is drawn in the chat first (so it can be checked), then pinned; the dashboard itself is the usual
 * Dashboard page (pinned charts, headline numbers, filters by a click on a bar, PDF / PowerPoint).
 */
(function (root) {
  'use strict';
  var STL = root.STL, C = STL.chat, U = STL.ui;
  if (!STL || !C || !U) return;
  var T = U.T, esc = U.esc;
  var DASH = /\b(dash\s?board|board)\b|डैशबोर्ड|डैश ?बोर्ड/i;
  var NUM = { one: 1, two: 2, three: 3 };
  function norm(x) { return String(x == null ? '' : x).toLowerCase().replace(/[_\-\/]+/g, ' ').replace(/[^a-z0-9ऀ-ॿ ]+/g, ' ').replace(/\s+/g, ' ').trim(); }
  function D() { return STL.dashboard; }
  function say(title, html, acts) {
    var card = C.api.addCard(title, html + (acts ? '<div class="ch-acts">' + acts + '</div>' : ''));
    card.querySelectorAll('[data-dash-open]').forEach(function (b) { b.onclick = function () { D().open(); }; });
    C.api.wire(card); return card;
  }
  var OPEN = '<button class="tb-btn primary" data-dash-open="1">📊 ' + '__OPEN__' + '</button>';
  function openBtn() { return OPEN.replace('__OPEN__', esc(T('Open the dashboard', 'डैशबोर्ड खोलें'))); }
  function state() { var n = D().count(); return T('The dashboard has ' + n + ' chart' + (n === 1 ? '' : 's') + '.', 'डैशबोर्ड में ' + n + ' चार्ट हैं।'); }

  // ---- a chart answered in the chat is pinned (what it showed, the filters it used, a readable title)
  function pinLast(title) {
    var out = C.lastOut; if (!out || !out.spec || !out.type) return null;
    var pin = { type: out.type, spec: JSON.parse(JSON.stringify(out.spec)), title: title };
    if (!out.big) pin.conds = JSON.parse(JSON.stringify(out.conds || []));   // in the Large File engine the filters are already part of the spec
    D().add(pin); return pin;
  }
  function nice(s) { s = String(s || '').replace(/^\s*(and|then|also|plus)\s+/i, '').replace(/[.?!]+$/, '').trim(); return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }
  // run several questions one after the other: each is drawn in the chat, then pinned
  function runList(ctx, qs) {
    var done = [], failed = [];
    return qs.reduce(function (p, q) {
      return p.then(function () {
        C.lastOut = null;
        return C.api.answer(q, ctx).then(function () {
          if (C.lastOut && C.lastOut.type !== 'table') { pinLast(C.lastOut.title || nice(q)); done.push(q); } else failed.push(q);
        }).catch(function () { failed.push(q); });
      });
    }, Promise.resolve()).then(function () { return { done: done, failed: failed }; });
  }
  function report(r, openAfter) {
    var html = '<div class="ch-ok" style="align-self:auto">✔ ' + esc(r.done.length ? T('Added ' + r.done.length + ' chart' + (r.done.length === 1 ? '' : 's') + ' to the dashboard. ', 'डैशबोर्ड में ' + r.done.length + ' चार्ट जोड़े। ') + state() : T('Nothing was added. ', 'कुछ नहीं जुड़ा। ')) + '</div>' +
      (r.failed.length ? '<div class="ch-say">⚠ ' + esc(T('These did not make a chart, so they were not added: ', 'इनसे चार्ट नहीं बना, इसलिए नहीं जोड़े: ') + r.failed.join(' · ')) + '</div>' : '');
    say(T('Dashboard', 'डैशबोर्ड'), html, openBtn());
    if (openAfter && r.done.length) D().open();
  }
  function pinNow(title) {
    var pin = pinLast(title);
    if (!pin) { say(T('Dashboard', 'डैशबोर्ड'), '<div>' + esc(T('There is no chart in the last answer to add (a number, a table, a forecast or a list of drivers is not a chart). Ask for a chart first (for example “total fare by payment type”), then say “add this to the dashboard”.', 'जोड़ने के लिए अभी कोई चार्ट नहीं है। पहले चार्ट माँगें (जैसे “कुल किराया भुगतान प्रकार के अनुसार”), फिर कहें “इसे डैशबोर्ड में जोड़ें”।')) + '</div>'); return false; }
    say(T('Dashboard', 'डैशबोर्ड'), '<div class="ch-ok" style="align-self:auto">✔ ' + esc(T('Added “' + pin.title + '” to the dashboard. ', '“' + pin.title + '” डैशबोर्ड में जुड़ गया। ') + state()) + '</div>', openBtn()); return true;
  }

  // ---- filter by a value named in the sentence
  function findValues(ctx, text) {
    var t = ' ' + norm(text) + ' ', hits = [];
    ctx.cat.forEach(function (c) { if (!c.vals) return; var best = null;
      c.vals.forEach(function (v) { var vv = norm(v); if (!vv || (c.numeric && /^\d+$/.test(vv))) return; if (t.indexOf(' ' + vv + ' ') >= 0 && (!best || vv.length > norm(best).length)) best = v; });
      if (best !== null) hits.push({ col: c.i, name: ctx.H[c.i], value: best }); });
    var mentioned = hits.filter(function (h) { return t.indexOf(' ' + norm(h.name) + ' ') >= 0; });   // “payment type cash”: the column named in the sentence decides when one value sits in two columns
    var seen = {}; return hits.filter(function (h) { if (seen[h.col]) return false; seen[h.col] = 1; return true; }).filter(function (h) { return mentioned.length ? true : true; });
  }

  function docName() { var e = document.getElementById('documentName'); return e ? e.textContent.trim() : ''; }
  // the analyst plans and builds the whole dashboard
  function planDashboard(ctx, focus) {
    var had = D().count();
    say(T('Dashboard', 'डैशबोर्ड'), '<div class="ch-say">' + esc(T('Reading the file to decide what matters' + (focus ? ' for “' + focus + '”' : '') + '… every number is calculated from your rows.', 'यह तय करने के लिए फ़ाइल पढ़ी जा रही है कि क्या ज़रूरी है' + (focus ? ' (“' + focus + '”)' : '') + '… हर संख्या आपकी पंक्तियों से गिनी जाती है।')) + '</div>');
    return STL.dashPlan.build(ctx, focus).then(function (r) {
      if (!r.pins.length) { say(T('Dashboard', 'डैशबोर्ड'), '<div>' + esc(T('This file does not have enough variety (a number and a grouping, or a date) to plan a dashboard automatically. Tell me the charts you want: “make a dashboard with total … by …, …”.', 'इस फ़ाइल में डैशबोर्ड अपने-आप बनाने जितनी विविधता नहीं है। बताएँ कौन-से चार्ट चाहिए: “make a dashboard with total … by …, …”।')) + '</div>'); return; }
      D().clear(); r.pins.forEach(function (p) { D().add(p); });
      D().setTiles(r.tiles); D().setFindings(r.findings);
      var ttl = (docName() || T('Dashboard', 'डैशबोर्ड')).replace(/\.(csv|xlsx?|tsv|parquet)$/i, '') + (focus ? ' — ' + focus : ''); D().set({ title: ttl, cols: r.pins.length >= 5 ? 3 : 2, kpi: true });
      var f = r.plan.focusUsed, used = [];
      if (f.measure) used.push(T('main number: ', 'मुख्य संख्या: ') + f.measure); if (f.dim) used.push(T('main grouping: ', 'मुख्य समूह: ') + f.dim); if (f.values.length) used.push(T('filtered to ', 'सीमित: ') + f.values.map(function (v) { return v.name + ' = ' + v.value; }).join(', '));
      say(T('Dashboard', 'डैशबोर्ड'), '<div class="ch-ok" style="align-self:auto">✔ ' + esc(T('Built a dashboard with ' + r.tiles.length + ' headline numbers and ' + r.pins.length + ' charts' + (had ? ' (replacing the earlier one)' : '') + '.', r.tiles.length + ' मुख्य संख्याओं और ' + r.pins.length + ' चार्ट वाला डैशबोर्ड बना' + (had ? ' (पुराने की जगह)' : '') + '।')) + '</div>' +
        (used.length ? '<div class="ch-say">' + esc(used.join(' · ')) + '</div>' : '') +
        '<ol class="ch-steps">' + r.pins.map(function (p) { return '<li><b>' + esc(p.title) + '</b>' + (p.note ? '<br><span class="ch-say">' + esc(p.note) + '</span>' : '') + '</li>'; }).join('') + '</ol>' +
        (r.findings.length ? '<div class="ch-head-line">' + esc(T('What the data says', 'डेटा क्या बताता है')) + '</div><ul class="ch-steps">' + r.findings.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : '') +
        '<div class="ch-say">' + esc(T('Click a bar or slice on the dashboard to filter everything to it. You can keep talking: “filter the dashboard to Cash”, “make chart 2 a pie”, “add average fare as a headline number”, “remove the last chart”, “explain the dashboard”, “download the dashboard as PDF”.', 'डैशबोर्ड पर किसी पट्टी/हिस्से पर क्लिक करें, सब कुछ उसी पर सीमित हो जाएगा। बातचीत जारी रखें: “filter the dashboard to …”, “make chart 2 a pie”, “remove the last chart”, “explain the dashboard”, “download the dashboard as PDF”।')) + '</div>', openBtn());
      D().open();
    });
  }
  function explainCard(r) {
    if (!r || !r.pins.length) { say(T('Dashboard', 'डैशबोर्ड'), '<div>' + esc(T('The dashboard is empty, so there is nothing to explain yet.', 'डैशबोर्ड खाली है, समझाने को कुछ नहीं।')) + '</div>'); return; }
    say(T('Dashboard', 'डैशबोर्ड'), '<div class="ch-head-line">' + esc(T('What the dashboard says', 'डैशबोर्ड क्या कहता है')) + '</div>' +
      (r.tiles.length ? '<div class="ch-say">' + esc(r.tiles.map(function (t) { return t.label + ': ' + t.value; }).join(' · ')) + '</div>' : '') +
      '<ol class="ch-steps">' + r.pins.map(function (p) { return '<li><b>' + esc(p.title) + '</b>' + (p.note ? ' — ' + esc(p.note) : '') + '</li>'; }).join('') + '</ol>' +
      (r.findings.length ? '<ul class="ch-steps">' + r.findings.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : ''), openBtn());
  }
  // ---- headline tiles by sentence
  function addTile(ctx, s) {
    var s0 = s;                                                                                       // the words as typed: the file's-own-language rewrite below may turn “share” or “employees” into Hindi words
    try { if (/[a-z]/i.test(s) && STL.hindi && STL.hindi.hinglish && ctx.cat) { var hg = STL.hindi.hinglish(s, ctx.H, ctx.cat); if (hg && hg.q) s = hg.q; } } catch (e) { /* the sentence is used as typed */ }   // “kul bikri ko headline mein jodo”: the file's own Hindi words
    var P = STL.dashPlan, sx = s0 + ' ' + s, fn = /\b(distinct|unique|different)\b/i.test(sx) ? 'distinct' : /\b(share|percent|percentage|proportion|%)\b/i.test(sx) ? 'pct' : /\bmedian\b|माध्यिका/i.test(sx) ? 'median' : /\b(average|avg|mean|ausat)\b|औसत/i.test(sx) ? 'avg' : /\b(total|sum|kul)\b|कुल|योग/i.test(sx) && !/\b(how many|number of|count)\b/i.test(sx) ? 'sum' : /\b(how many|number of|count|rows)\b/i.test(sx) ? 'count' : /\b(total|sum|kul)\b|कुल|योग/i.test(sx) ? 'sum' : null;
    var rgq = STL.ratioGrowth ? STL.ratioGrowth.read(s, ctx) : null;                  // “profit margin”, “sales growth from January to December” are headline numbers of their own
    if (rgq && !rgq.by) {
      var rt = rgq.kind === 'ratio' ? { fn: 'ratio', col: rgq.num, col2: rgq.den, label: (rgq.margin ? (/[ऀ-ॿ]/.test(ctx.H[rgq.num]) ? 'कुल लाभ मार्जिन' : 'Overall profit margin') : ctx.H[rgq.num] + T(' as % of ', ' का % ') + ctx.H[rgq.den]) } : { fn: 'growth', col: rgq.y, tcol: rgq.t, from: rgq.from, to: rgq.to, label: /[ऀ-ॿ]/.test(ctx.H[rgq.y]) ? ctx.H[rgq.y] + ' में वृद्धि' : 'Growth in ' + ctx.H[rgq.y] };
      if (rgq.conds && rgq.conds[0]) { rt.cond = { col: rgq.conds[0].col, value: rgq.conds[0].value }; rt.label += ' (' + rgq.conds[0].value + ')'; }
      var cur0 = D().tiles(); if (!cur0.length) D().setTiles([{ fn: 'count', label: T('Rows', 'पंक्तियाँ') }]);
      D().addTile(rt); say(T('Dashboard', 'डैशबोर्ड'), '<div class="ch-ok" style="align-self:auto">✔ ' + esc(T('Added the headline number “' + rt.label + '”.', 'मुख्य संख्या “' + rt.label + '” जुड़ी।')) + '</div>', openBtn()); return Promise.resolve();
    }
    var vals = P.findValues(ctx, s), meas = P.findCols(ctx, s, function (c) { return c.measure; })[0], any = P.findCols(ctx, s, function (c) { return !c.measure && c.p && !c.p.date; })[0];
    var t = null, tx = T; if (fn === 'count' && meas && /\btotal\s+number\s+of\b/i.test(sx) && !vals[0] && meas.p && !(meas.p.date)) fn = 'sum';      // “total number of passengers” where passengers is a column of numbers: its total
    if (fn === 'pct' && vals[0]) t = { fn: 'pct', cond: { col: vals[0].col, value: vals[0].value }, label: vals[0].value + (/\b(employees?|karmachari\w*|staff|workers?|people)\b|कर्मचारी|कार्मिक/i.test(sx) ? T(' — share of employees', ' — कर्मचारियों का हिस्सा') : T(' — share of rows', ' — पंक्तियों का हिस्सा'))};
    else if (fn === 'count' || (!fn && !meas && vals[0])) { var ppl = /\b(employees?|karmachari\w*|staff|workers?|people)\b|कर्मचारी|कार्मिक/i.test(sx); t = vals[0] ? { fn: 'count', cond: { col: vals[0].col, value: vals[0].value }, label: (ppl ? T('Employees: ', 'कर्मचारी: ') : T('Rows: ', 'पंक्तियाँ: ')) + vals[0].value } : { fn: 'count', label: ppl ? T('Employees (total)', 'कर्मचारी (कुल)') : T('Rows', 'पंक्तियाँ') }; }
    else if (fn === 'distinct' && (any || meas)) { var dc = (any || meas); t = { fn: 'distinct', col: dc.i, label: T('Different ', 'अलग ') + dc.name }; }
    else if (meas) { var f2 = fn || (meas.p && STL.charts.fnFor(meas.p) === 'avg' ? 'avg' : 'sum'); t = { fn: f2, col: meas.i, label: (/[ऀ-ॿ]/.test(meas.name) ? (f2 === 'avg' ? 'औसत ' : f2 === 'median' ? 'माध्यिका ' : 'कुल ') : (f2 === 'avg' ? 'Average ' : f2 === 'median' ? 'Median ' : 'Total ')) + meas.name }; if (vals[0]) { t.cond = { col: vals[0].col, value: vals[0].value }; t.label += ' (' + vals[0].value + ')'; } }
    if (!t) { say(T('Dashboard', 'डैशबोर्ड'), '<div>' + esc(T('I could not tell which number you want as a headline. Try: “add average tip amount as a headline number”, “add the share of Cash as a headline number”, “add the number of rows as a headline”.', 'मैं समझ नहीं पाया कौन-सी संख्या चाहिए। जैसे: “add average tip amount as a headline number”, “add the share of Cash as a headline number”।')) + '</div>'); return Promise.resolve(); }
    var cur = D().tiles(); if (!cur.length) { cur = [{ fn: 'count', label: T('Rows', 'पंक्तियाँ') }]; D().setTiles(cur); }
    D().addTile(t); say(T('Dashboard', 'डैशबोर्ड'), '<div class="ch-ok" style="align-self:auto">✔ ' + esc(T('Added the headline number “' + t.label + '”.', 'मुख्य संख्या “' + t.label + '” जुड़ी।')) + '</div>', openBtn()); return Promise.resolve();
  }
  function dropTile(s) {
    var ts = D().tiles(), words = norm(s.replace(/\b(remove|delete|drop|take|off|get|rid|of|the|headline|kpi|tile|big|number|from|dashboard|board|my)\b/gi, ' ')).split(' ').filter(function (w) { return w.length >= 3; });
    var at = /\blast\b/i.test(s) ? ts.length - 1 : /\bfirst\b/i.test(s) ? 0 : ts.findIndex(function (t) { var n2 = norm(t.label); return words.length && words.every(function (w) { return n2.indexOf(w) >= 0; }); });
    if (at < 0 || at >= ts.length) { say(T('Dashboard', 'डैशबोर्ड'), '<div>' + esc(T('Which headline number? The dashboard shows: ', 'कौन-सी संख्या? डैशबोर्ड में हैं: ') + (ts.map(function (t) { return t.label; }).join(' · ') || T('the automatic ones', 'अपने-आप चुनी गई'))) + '</div>'); return Promise.resolve(); }
    var g = D().removeTile(at); say(T('Dashboard', 'डैशबोर्ड'), '<div class="ch-ok" style="align-self:auto">✔ ' + esc(T('Removed the headline number “' + g + '”.', 'मुख्य संख्या “' + g + '” हटाई।')) + '</div>', openBtn()); return Promise.resolve();
  }
  // ---- one chart: which, and what to change
  var ORD = { first: 0, second: 1, third: 2, fourth: 3, fifth: 4, sixth: 5, seventh: 6, eighth: 7 };
  function chartAt(s) {
    var P = D().titles(), mm;
    if (/\b(last|latest|newest|recent)\b/i.test(s)) return P.length - 1;
    if ((mm = /\b(first|second|third|fourth|fifth|sixth|seventh|eighth)\b/i.exec(s))) return ORD[mm[1].toLowerCase()];
    if ((mm = /(?:chart|graph|no\.?|#)\s*(\d+)|\b(\d+)(?:st|nd|rd|th)?\s+(?:chart|graph)/i.exec(s))) return +(mm[1] || mm[2]) - 1;
    var words = norm(s.replace(/\b(make|change|turn|set|convert|show|display|rename|retitle|call|title|name|the|chart|graph|into|to|a|an|as|pie|donut|bar|column|line|area|wide|wider|bigger|larger|full|width|top|only|on|in|dashboard|board|my|this|that|please|of|for|from|with|bars?|items?|categories|groups?|\d+)\b/gi, ' ')).split(' ').filter(function (w) { return w.length >= 3; });
    return P.findIndex(function (tt) { var n2 = norm(tt); return words.length && words.every(function (w) { return n2.indexOf(w) >= 0; }); });
  }
  var TYPES = { pie: 'pie', donut: 'donut', doughnut: 'donut', bar: 'bar', column: 'column', line: 'line', area: 'area', stacked: 'stackedColumn', treemap: 'treemap', heatmap: 'heatmap' };
  function editChart(ctx, s) {
    var mt = /\b(?:make|change|turn|convert|show|display|draw|set)\b.*?\b(?:to|into|as|a|an)\s+(?:a\s+|an\s+)?(pie|donut|doughnut|bar|column|line|area|stacked|treemap|heat\s?map)\b/i.exec(s) || /\b(pie|donut|doughnut|bar|column|line|area|treemap|heat\s?map)\s+(?:chart|graph)\b/i.exec(s);
    var mr = /\b(?:rename|retitle|call|title|name)\b\s+(?:the\s+)?(?:(?:first|second|third|fourth|fifth|last|latest|chart\s*\d+|\d+(?:st|nd|rd|th)?\s+chart)\b\s*(?:chart|graph)?\s*)(?:to|as|:|-|=)?\s*["“'‘]?(.+?)["”'’]?\s*[.!]?\s*$/i.exec(s);
    var mw = /\b(wide|wider|bigger|larger|full width|double width|narrow|narrower|smaller|normal width)\b/i.exec(s), mn = /\b(?:top|first)\s+(\d+)\b/i.exec(s);
    if (!(mt || mr || (mw && /\b(chart|graph|first|second|third|last)\b/i.test(s)) || (mn && /\b(chart|graph)\b/i.test(s)))) return null;
    if (/\b(make|build|create|prepare|design|generate|draw)\b.*\b(dash\s?board|board)\b.*\b(with|of|showing|containing|for)\b/i.test(s) && !/\b(?:chart|graph)\s*(?:no\.?\s*|#)?\d+\b|\b(?:first|second|third|fourth|fifth|sixth|last)\s+(?:chart|graph)\b/i.test(s)) return null;   // “make a dashboard with a heatmap of …” builds charts
    var at = chartAt(s); if (at < 0 || at >= D().count()) { var P = D().titles(); say(T('Dashboard', 'डैशबोर्ड'), '<div>' + esc(T('Which chart? Say “chart 2” or “the last chart”. The dashboard has: ', 'कौन-सा चार्ट? “chart 2” या “the last chart” कहें। डैशबोर्ड में हैं: ') + P.map(function (x, i) { return (i + 1) + '. ' + x; }).join(' · ')) + '</div>'); return Promise.resolve(); }
    var pin = D().pin(at), patch = {}, did = [];
    if (mr && mr[1]) { patch.title = mr[1].trim(); did.push(T('renamed to “' + patch.title + '”', 'नाम बदलकर “' + patch.title + '”')); }
    else if (mt) { var ty = TYPES[mt[1].toLowerCase().replace(/\s+/g, '')]; var okFrom = ['column', 'bar', 'pie', 'donut', 'treemap', 'line', 'area', 'stackedColumn'].indexOf(pin.type) >= 0 && ['column', 'bar', 'pie', 'donut', 'treemap', 'line', 'area'].indexOf(ty) >= 0;
      if (ty === 'heatmap' || ty === 'stackedColumn') okFrom = pin.spec && pin.spec.g >= 0;
      if (!okFrom || !ty) { say(T('Dashboard', 'डैशबोर्ड'), '<div>' + esc(T('A “' + pin.type + '” chart cannot be shown as a ' + mt[1] + ' — it is a different kind of picture (for example a spread or a relationship). Charts of totals by group can become a bar, column, pie, donut, treemap or line.', '“' + pin.type + '” चार्ट को ' + mt[1] + ' में नहीं दिखाया जा सकता।')) + '</div>'); return Promise.resolve(); }
      patch.type = ty; did.push(T('now a ' + mt[1] + ' chart', 'अब ' + mt[1] + ' चार्ट')); }
    if (mw) { var narrow = /narrow|smaller|normal/i.test(mw[1]); patch.w = narrow ? 1 : 2; did.push(narrow ? T('normal width', 'सामान्य चौड़ाई') : T('full width', 'पूरी चौड़ाई')); }
    if (mn && !mt && !mr) { var sp = JSON.parse(JSON.stringify(pin.spec || {})); if (sp.x >= 0 && !sp.time) { sp.topN = +mn[1]; patch.spec = sp; did.push(T('top ' + mn[1] + ' only', 'केवल शीर्ष ' + mn[1])); } }
    if (!did.length) return null;
    D().update(at, patch); say(T('Dashboard', 'डैशबोर्ड'), '<div class="ch-ok" style="align-self:auto">✔ ' + esc(T('Chart ' + (at + 1) + ' “' + (patch.title || pin.title) + '”: ' + did.join(', ') + '.', 'चार्ट ' + (at + 1) + ' “' + (patch.title || pin.title) + '”: ' + did.join(', ') + '।')) + '</div>', openBtn()); return Promise.resolve();
  }

  // “डैशबोर्ड बनाओ” (typed in Unicode, or with a Kruti Dev / DevLys keyboard and read as Unicode) starts the automatic dashboard, like “make a dashboard”
  // The words around the dashboard word that carry no chart detail (Hindi has no \b, so the edges are trimmed word by word).
  var HI_EDGE = /^(?:जिसमें|जिसमे|में|के\s+साथ|के\s+लिए|लिए|का|की|के|से|पर|को|एक|नया|नई|पूरा|पूरी|कृपया|ज़रा|अब|मुझे|हमें|मेरे|इस|फ़ाइल|फाइल|डेटा|चार्ट|ग्राफ़)(?=\s|$)\s*/;
  var HI_END = /\s*(?:^|\s)(?:हो|हों|चाहिए|चाहिये|दिखे|दिखाए|दिखाएँ|दिखाओ|दिखाइए|रहे|रहें|का|की|के|में|से|पर|को|लिए)$/;
  function hindiDetail(s) {
    var d = s.replace(/डै?श\s?बोर्ड|डेश\s?बोर्ड/g, ' ').replace(/बना(?:ओ|इए|इये|एं|एँ|ना|दो|दीजिए|दीजिये|कर)|तैयार\s*(?:करो|करें|कीजिए|कीजिये|कर\s*दो)|तैयार\s*कर/g, ' ').replace(/[:\-–—।.!?]+/g, ' ').replace(/\s+/g, ' ').trim(), before;
    do { before = d; d = d.replace(HI_EDGE, '').replace(HI_END, '').trim(); } while (d !== before && d);
    return d;
  }
  // “डैशबोर्ड बनाओ” starts the automatic dashboard; with details (“डैशबोर्ड बनाओ: जिले के अनुसार कुल बिल राशि, ग्राहक प्रकार के अनुसार बिलों की संख्या”) the details are kept, so it builds those charts (or plans for that topic)
  function hindiMake(s) {
    if (!(/डै?श\s?बोर्ड|डेश\s?बोर्ड/.test(s) && /बना(?:ओ|इए|इये|एं|एँ|ना|दो|दीजिए|दीजिये|कर)|तैयार\s*(?:करो|करें|कीजिए|कीजिये|कर\s*दो)|तैयार\s*कर/.test(s)) || /हटा|मिटा|साफ़?|खाली/.test(s)) return s;
    var d = hindiDetail(s);
    return d.length >= 3 ? 'make a dashboard with ' + d : 'make a dashboard';
  }
  C.dashCommand = function (q, ctx) {
    var s = hindiMake(q.trim()), low = s.toLowerCase(), on = DASH.test(s) || /\b(?:add|put|include|insert|create|remove|delete|drop|hide|jodo|jod\s+do|dalo|daalo|rakho|hatao)\b[^.]*\b(?:headline|kpi)\b|(?:headline|kpi|हेडलाइन|मुख्य\s*संख्या)[^.]*(?:जोड़|डालो|रखो|हटाओ|हटा\s*दो|\b(?:jodo|jod\s+do|dalo|daalo|rakho|hatao|hata\s+do)\b)|(?:जोड़|डालो|रखो|हटाओ)[^.]*(?:headline|kpi|हेडलाइन|मुख्य\s*संख्या)/i.test(s) || (D().count() > 0 && /\b(?:chart|graph)\s*(?:no\.?\s*|#)?\d+\b|\b(?:first|second|third|fourth|fifth|sixth|last|latest)\s+(?:chart|graph)\b|\b(?:headline|kpi|tile|big number)s?\b/i.test(s));
    var pinThis = /^\s*(pin|keep|save)\s+(this|it|that)(\s+(chart|graph))?\s*[.!]?\s*$/i.test(s) || /^\s*(add|put|include)\s+(this|it|that)(\s+(chart|graph))?\s+(to|on|in)\s+(the\s+)?(my\s+)?(dashboard|board)\s*[.!]?\s*$/i.test(s) || /^\s*(dashboard|board)\s+(this|it)\s*$/i.test(s);
    if (!on && !pinThis) return null;
    if (pinThis) { pinNow(nice(C.last && C.last.q ? C.last.q : 'Chart')); return Promise.resolve(); }
    var m;
    // clear filters / clear all
    if (/\b(clear|remove|reset|drop|lift|undo|show all)\b.*\bfilters?\b|\bunfilter\b|\bno filters?\b/i.test(s)) { var n = D().clearFilters(); say(T('Dashboard', 'डैशबोर्ड'), '<div class="ch-ok" style="align-self:auto">✔ ' + esc(n ? T('Filters cleared: every chart shows all the rows again.', 'फ़िल्टर हट गए: हर चार्ट फिर सभी पंक्तियाँ दिखाता है।') : T('There were no filters on the dashboard.', 'डैशबोर्ड पर कोई फ़िल्टर नहीं था।')) + '</div>', openBtn()); return Promise.resolve(); }
    if (/\b(clear|empty|reset|delete everything|remove everything|remove all|delete all|start over|wipe)\b/i.test(s) && !/\bfilter/i.test(s)) { var k = D().clear(); say(T('Dashboard', 'डैशबोर्ड'), '<div class="ch-ok" style="align-self:auto">✔ ' + esc(T('Removed ' + k + ' chart' + (k === 1 ? '' : 's') + '. The dashboard is empty.', k + ' चार्ट हटाए। डैशबोर्ड खाली है।')) + '</div>'); return Promise.resolve(); }
    // title / subtitle
    m = /\b(?:title|name|call|rename|heading|headline)\s+(?:the\s+|my\s+|this\s+)?(?:dashboard|board)\s*(?:to|as|:|-|=)?\s*["“'‘]?(.+?)["”'’]?\s*[.!]?\s*$/i.exec(s) || /\b(?:set|change|make)\s+(?:the\s+)?(?:dashboard|board)\s+title\s*(?:to|as|:|-|=)?\s*["“'‘]?(.+?)["”'’]?\s*[.!]?\s*$/i.exec(s) || /\bcall\s+it\s+["“'‘]?(.+?)["”'’]?\s*[.!]?\s*$/i.exec(s);
    if (m && !/^sub/i.test(m[1])) { D().set({ title: m[1].trim() }); say(T('Dashboard', 'डैशबोर्ड'), '<div class="ch-ok" style="align-self:auto">✔ ' + esc(T('The dashboard is called “' + m[1].trim() + '”.', 'डैशबोर्ड का शीर्षक “' + m[1].trim() + '” है।')) + '</div>', openBtn()); return Promise.resolve(); }
    m = /\b(?:subtitle|sub-title|sub title|subheading|caption|tagline)\s*(?:of|for)?\s*(?:the\s+)?(?:dashboard|board)?\s*(?:to|as|:|-|=)\s*["“'‘]?(.+?)["”'’]?\s*[.!]?\s*$/i.exec(s);
    if (m) { D().set({ sub: m[1].trim() }); say(T('Dashboard', 'डैशबोर्ड'), '<div class="ch-ok" style="align-self:auto">✔ ' + esc(T('Subtitle set: “' + m[1].trim() + '”.', 'उप-शीर्षक: “' + m[1].trim() + '”।')) + '</div>', openBtn()); return Promise.resolve(); }
    // columns
    m = /\b([123]|one|two|three)\s+(?:chart\s+)?(?:columns?|across|per row|a row)\b/i.exec(s) || /\bcolumns?\s*(?:=|:|to)?\s*([123])\b/i.exec(s);
    if (m && /\b(use|set|make|show|with|in|change|arrange|layout|put)\b/i.test(s)) { var cn = NUM[m[1].toLowerCase()] || +m[1]; D().set({ cols: cn }); say(T('Dashboard', 'डैशबोर्ड'), '<div class="ch-ok" style="align-self:auto">✔ ' + esc(T('The dashboard now has ' + cn + ' column' + (cn === 1 ? '' : 's') + '.', 'डैशबोर्ड में अब ' + cn + ' कॉलम हैं।')) + '</div>', openBtn()); return Promise.resolve(); }
    // headline numbers
    if (/\b(headline|kpi|key|top)\s+(numbers?|figures?|tiles?|cards?)\b/i.test(s) && /\b(numbers|figures|tiles|cards)\b/i.test(s) && !/\b(add|put|include|insert|create|last|first)\b/i.test(s)) { var hide = /\b(hide|remove|no|without|turn off|drop|disable)\b/i.test(s); D().set({ kpi: !hide }); say(T('Dashboard', 'डैशबोर्ड'), '<div class="ch-ok" style="align-self:auto">✔ ' + esc(hide ? T('Headline numbers are hidden.', 'मुख्य संख्याएँ छिपी हैं।') : T('Headline numbers are shown.', 'मुख्य संख्याएँ दिख रही हैं।')) + '</div>', openBtn()); return Promise.resolve(); }
    // what is on it
    if (/\b(what|which|list|how many|show me what|tell me what)\b.*\b(on|in|inside|are|is)\b.*\b(dashboard|board)\b/i.test(s) || /\b(dashboard|board)\s+(contents?|status|summary)\b/i.test(s)) {
      var ts = D().titles(), fl = D().filters();
      say(T('Dashboard', 'डैशबोर्ड'), '<div>' + esc(state()) + '</div>' + (ts.length ? '<ol class="ch-steps">' + ts.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ol>' : '') + (fl.length ? '<div class="ch-say">' + esc(T('Filtered to: ', 'फ़िल्टर: ') + fl.map(function (f) { return f.name + ' = ' + f.values.join(', '); }).join('; ')) + '</div>' : ''), openBtn()); return Promise.resolve();
    }
    // explain / summarise
    if (/\b(explain|summari[sz]e|summary|insights?|findings?|what does|what do|tell me about|interpret|narrate|read out|key takeaways?|takeaways?|so what)\b/i.test(s) || /\brefresh\b.*\b(findings?|insights?)\b/i.test(s)) {
      return STL.dashPlan.refresh(ctx).then(function (r) { explainCard(r); });
    }
    // headline tiles
    if (/\b(headline|kpi|tile|big number|key (?:number|figure)s?)\b|हेडलाइन|मुख्य\s*संख्या/i.test(s) && /\b(add|put|show|include|make|create|insert|want|jodo|jod\s+do|dalo|daalo|rakho|dikhao)\b|जोड़|डालो|रखो|दिखाओ/i.test(s) && !/\b(hide|remove|delete|drop)\b/i.test(s) && !/\b(numbers?|figures?|tiles?)\s+(on|off)\b/i.test(s)) return addTile(ctx, s);
    if (/\b(remove|delete|drop|take off|get rid of)\b/i.test(s) && /\b(headline|kpi|tile|big number)\b/i.test(s)) return dropTile(s);
    // change one chart: type, title, width, how many bars
    var ed = editChart(ctx, s); if (ed) return ed;
    // remove one chart
    if (/\b(remove|delete|drop|take (?:\w+ )?off|get rid of|undo)\b/i.test(s) && /\bchart|graph|last|first|latest|\bno\.?\s*\d|#\s*\d|\b\d+(st|nd|rd|th)\b/i.test(s) && !/\bfilter/i.test(s)) {
      var P = D().titles(), at = -1, mm;
      if (/\b(last|latest|newest|recent)\b/i.test(s)) at = P.length - 1; else if (/\bfirst\b/i.test(s)) at = 0;
      else if ((mm = /(?:chart|graph|no\.?|#)\s*(\d+)|\b(\d+)(?:st|nd|rd|th)?\s+(?:chart|graph)/i.exec(s))) at = +(mm[1] || mm[2]) - 1;
      else { var words = norm(s.replace(/\b(remove|delete|drop|take|off|get|rid|of|undo|the|from|dashboard|board|chart|graph|my|this)\b/gi, ' ')).split(' ').filter(function (w) { return w.length >= 3; }); at = P.findIndex(function (tt) { var n2 = norm(tt); return words.length && words.every(function (w) { return n2.indexOf(w) >= 0; }); }); }
      if (at < 0 || at >= P.length) { say(T('Dashboard', 'डैशबोर्ड'), '<div>' + esc(T('I could not tell which chart you mean. The dashboard has: ', 'मैं समझ नहीं पाया कि कौन-सा चार्ट। डैशबोर्ड में हैं: ') + (P.length ? P.map(function (x, i) { return (i + 1) + '. ' + x; }).join(' · ') : T('no charts', 'कोई चार्ट नहीं'))) + '</div>'); return Promise.resolve(); }
      var gone = D().remove(at); say(T('Dashboard', 'डैशबोर्ड'), '<div class="ch-ok" style="align-self:auto">✔ ' + esc(T('Removed “' + gone + '”. ', '“' + gone + '” हटाया। ') + state()) + '</div>', openBtn()); return Promise.resolve();
    }
    // filter to a value
    if (/\b(filter|only|just|restrict|limit|focus|narrow|show|keep)\b/i.test(s) && /\b(to|for|on|where|with|only|just|=|is|are)\b/i.test(s) && !/\b(make|build|create|prepare|generate|add|pin|put|include)\b/i.test(s)) {
      var rest = s.replace(DASH, ' '), hits = findValues(ctx, rest);
      if (!hits.length) { var ex = ctx.cat.filter(function (c) { return c.vals; }).slice(0, 4).map(function (c) { return ctx.H[c.i] + ' ' + c.vals[0]; }); say(T('Dashboard', 'डैशबोर्ड'), '<div>' + esc(T('I could not find a value of this file in your sentence, so the dashboard is not filtered. Try for example: filter the dashboard to ', 'आपके वाक्य में इस फ़ाइल का कोई मान नहीं मिला, इसलिए डैशबोर्ड फ़िल्टर नहीं हुआ। जैसे: filter the dashboard to ') + (ex[0] || '…')) + '</div>' + (ex.length ? '<div class="ch-say">' + esc(T('Other examples: ', 'और उदाहरण: ') + ex.slice(1).join(' · ')) + '</div>' : '')); return Promise.resolve(); }
      hits.forEach(function (h) { D().setFilter(h.col, h.name, [h.value]); });
      say(T('Dashboard', 'डैशबोर्ड'), '<div class="ch-ok" style="align-self:auto">✔ ' + esc(T('Every chart and headline number is now filtered to: ', 'हर चार्ट और मुख्य संख्या अब इन पर सीमित है: ') + hits.map(function (h) { return h.name + ' = ' + h.value; }).join(', ')) + '</div><div class="ch-say">' + esc(T('A chart grouped by the filtered column keeps showing all its groups. Say “clear the dashboard filters” to undo.', 'फ़िल्टर वाले कॉलम से समूहित चार्ट अपने सभी समूह दिखाता रहता है। हटाने के लिए “clear the dashboard filters” कहें।')) + '</div>', openBtn());
      return Promise.resolve();
    }
    // open / export
    if (/\b(download|export|save|print|get)\b/i.test(s) && /\b(pdf|power ?point|pptx?|slides?|print|printout)\b/i.test(s)) {
      var which = /pdf/i.test(s) ? '#dbPdf' : /power|ppt|slide/i.test(s) ? '#dbPpt' : '#dbPrint';
      if (!D().count()) { say(T('Dashboard', 'डैशबोर्ड'), '<div>' + esc(T('The dashboard is empty. Add some charts first.', 'डैशबोर्ड खाली है। पहले कुछ चार्ट जोड़ें।')) + '</div>'); return Promise.resolve(); }
      D().open(); setTimeout(function () { var b = document.querySelector(which); if (b) b.click(); }, 2500);
      say(T('Dashboard', 'डैशबोर्ड'), '<div class="ch-ok" style="align-self:auto">✔ ' + esc(T('Opening the dashboard and preparing the file…', 'डैशबोर्ड खोलकर फ़ाइल तैयार हो रही है…')) + '</div>'); return Promise.resolve();
    }
    // build a dashboard: from a list of charts you name, or planned by the analyst for the whole file / a topic ("for tips", "for credit card trips")
    if (/\b(make|build|create|prepare|design|generate|set up|setup|start|give me|need|want|draw)\b/i.test(s) && !/\b(add|pin|put|include)\b.*\b(to|on|in)\b.*\b(dashboard|board)\b/i.test(s)) {
      var tail = (/\b(?:dash\s?board|board)\b\s*(?:with|of|showing|containing|that shows|which shows|for|on|about|:|-)?\s*(.*)$/i.exec(s) || [])[1] || '';
      var pre = (/\b(?:make|build|create|prepare|design|generate|draw)\s+(?:me\s+|us\s+)?(?:a|an|the)?\s*(.*?)\s*\b(?:dash\s?board|board)\b/i.exec(s) || [])[1] || '';
      tail = tail.replace(/^(with|of|showing|containing|that shows|which shows|for|on|about|:|-)\s+/i, '').trim();
      var BL = [];                                                                                   // “10,000 to 20,000, 20,000 to 40,000 … till 1,80,000 to 2,00,000” is ONE chart (number bands), not several
      tail = tail.replace(/(\d)(?:,(?=\d{2,3}(?!\d)))+/g, function (m0, d0) { return m0.replace(/,/g, ''); });
      var PR = '\\d+(?:\\.\\d+)?\\s*(?:to|-|–|—|se|से)\\s*\\d+(?:\\.\\d+)?';
      tail = tail.replace(new RegExp(PR + '(?:\\s*(?:[,;]|and|then|till|until|upto|up to|\\.{2,}|…)*\\s*' + PR + ')+', 'gi'), function (m0) { BL.push(m0); return ' \u0001' + (BL.length - 1) + '\u0001 '; });
      var unBL = function (x) { return x.replace(/\u0001(\d+)\u0001/g, function (m0, i0) { return BL[+i0]; }).replace(/\s+/g, ' ').trim(); };
      var chartish = /\b(by|per|over|vs|versus|against|trend|distribution|share|split|breakdown|compare)\b|\b(total|sum|average|avg|mean|median|number of|count|how many|highest|lowest|top)\b|के अनुसार|अनुसार|कुल|औसत|मध्यिका|संख्या|कितने|सर्वाधिक|न्यूनतम|प्रवृत्ति|रुझान|हिस्सा|वितरण/i;
      var listy = tail && chartish.test(tail);
      var focus = (listy ? '' : tail) || pre; focus = focus.replace(/^(the best|best|suggested|good|some|a few|me|us|it|please|automatically|quickly|from this file|of this file|for this file|from this data|for this data|for me|now|new|full|complete|whole)\b[\s,]*/i, '').trim();
      var qs = listy ? tail.split(/\s*[;,]\s*|\s+\band\b\s+|\s+\bplus\b\s+|\s+\balso\b\s+|\s+\bthen\b\s+|\s+\bafter\s+that\b\s+|\s+\bnext\b\s+|\s+\banother\s+(?:chart|graph|card)\b\s*|\s+तथा\s+|\s+और\s+(?=(?:कुल|औसत|मध्यिका|संख्या|कितने|सर्वाधिक|न्यूनतम)(?:\s|$))/i).map(unBL).filter(function (x) { return x.length >= 3; }) : [];
      // “… by payment type and weekday, average fare by rate code”: a piece that is not a chart of its own (no “by / per / total / trips…”) belongs to the one before it
      var own = /\bcol(?:umn)?\.?\s+[A-Za-z]\b|\b(by|per|over|vs|versus|against|trend|distribution|share|split|breakdown|compare|total|sum|average|avg|mean|median|number of|count|how many|highest|lowest|top|trips?|rows?|pie|bar|column|line|heat\s?map|scatter|histogram|donut|treemap)\b|के अनुसार|अनुसार|कुल|औसत|मध्यिका|संख्या|कितने|सर्वाधिक|न्यूनतम|प्रवृत्ति|रुझान|हिस्सा|वितरण|पाई|बार|लाइन/i;
      // Hindi: “जिले के अनुसार कुल राशि और औसत मात्रा” — the second chart has no “के अनुसार” of its own, so it takes the group of the one before
      var hiGroup = '';
      qs = qs.map(function (x) {
        var g = /^(.+?)\s+के अनुसार\s+\S/.exec(x);
        if (g) { hiGroup = g[1]; return x; }
        return hiGroup && /^(?:कुल|औसत|मध्यिका|संख्या|सर्वाधिक|न्यूनतम)\s/.test(x) && !/अनुसार/.test(x) ? x + ' ' + hiGroup + ' के अनुसार' : x;
      });
      qs = qs.reduce(function (acc, x) { if (acc.length && !own.test(x)) acc[acc.length - 1] += ' and ' + x; else acc.push(x); return acc; }, []);
      // “total sales and total profit by month”: the first piece has no grouping of its own, so it takes the “by month” of the piece after it
      for (var qi = qs.length - 2; qi >= 0; qi--) {
        if (!/\b(by|per|for each|each|wise|over|trend|vs|versus)\b|अनुसार|वार/i.test(qs[qi]) && /\b(total|sum|average|avg|mean|median|count|highest|lowest)\b/i.test(qs[qi])) { var gm = /\s+(?:by|per)\s+.+$/i.exec(qs[qi + 1]); if (gm) qs[qi] += gm[0]; }
      }
      if (!qs.length) return planDashboard(ctx, focus);
      say(T('Dashboard', 'डैशबोर्ड'), '<div class="ch-say">' + esc(T('Building the dashboard: ' + qs.length + ' chart' + (qs.length === 1 ? '' : 's') + '. Each is drawn here first, then pinned.', 'डैशबोर्ड बन रहा है: ' + qs.length + ' चार्ट। हर एक पहले यहाँ बनता है, फिर जुड़ता है।')) + '</div>');
      var had = D().count(), fresh = /\b(make|build|create|prepare|design|generate|draw|set up|setup|start|new)\b/i.test(s);   // “make a dashboard with …” starts a new one; “add … to the dashboard” adds
      if (had && fresh) { D().clear(); D().setTiles([]); D().setFindings([]); say(T('Dashboard', 'डैशबोर्ड'), '<div class="ch-say">' + esc(T('Starting a new dashboard (the earlier ' + had + ' chart' + (had === 1 ? '' : 's') + ' are replaced). To keep them, say “add … to the dashboard” instead.', 'नया डैशबोर्ड शुरू हो रहा है (पहले के ' + had + ' चार्ट बदल जाएँगे)। उन्हें रखना हो तो “add … to the dashboard” कहें।')) + '</div>'); }
      return runList(ctx, qs).then(function (r) { report(r, true); });
    }
    // add (a chart question) to the dashboard
    m = /^\s*(?:please\s+)?(?:add|put|pin|include|show|keep|place|drop)\s+(.+?)\s+(?:to|on|in|onto|into)\s+(?:the\s+|my\s+|this\s+)?(?:dash\s?board|board)\s*[.!?]*\s*$/i.exec(s) || /^\s*(?:on|in|to)\s+(?:the\s+|my\s+)?(?:dash\s?board|board)\s*[,:\-]?\s*(?:add|put|pin|show)?\s*(.+)$/i.exec(s) || /^\s*(?:dash\s?board|board)\s*[:\-]\s*(.+)$/i.exec(s);
    if (m) {
      var inner = m[1].trim();
      if (/^(this|it|that)(\s+(chart|graph))?$/i.test(inner) || /^(the\s+)?(last|previous|above)\s+(chart|graph|one)$/i.test(inner)) { pinNow(nice(C.last && C.last.q ? C.last.q : 'Chart')); return Promise.resolve(); }
      var items = inner.split(/\s*;\s*|\s*,\s*(?=\w+\s+\w+)/).map(function (x) { return x.trim(); }).filter(Boolean);
      return runList(ctx, items).then(function (r) { report(r, false); });
    }
    // “open / show the dashboard” and everything else that names it
    if (/\b(open|show|view|display|see|go to|launch|bring up|take me to|let me see)\b/i.test(s) || /^\s*(the\s+)?(dash\s?board|board)\s*[.!?]*\s*$/i.test(s) || /डैशबोर्ड/.test(s)) {
      if (!D().count()) { say(T('Dashboard', 'डैशबोर्ड'), '<div>' + esc(T('The dashboard is empty. Say for example “make a dashboard with total fare by payment type and trips by vendor”, or “make a dashboard” to start from the best charts for this data.', 'डैशबोर्ड खाली है। जैसे कहें: “डैशबोर्ड बनाओ” — इस डेटा के सबसे अच्छे चार्ट से शुरू होगा — या “make a dashboard with …”।')) + '</div>'); return Promise.resolve(); }
      D().open(); say(T('Dashboard', 'डैशबोर्ड'), '<div class="ch-ok" style="align-self:auto">✔ ' + esc(T('Dashboard opened. ', 'डैशबोर्ड खुल गया। ') + state() + ' ' + T('Click a bar or slice to filter everything to it.', 'किसी पट्टी या हिस्से पर क्लिक करके सब कुछ उसी पर सीमित करें।')) + '</div>', openBtn()); return Promise.resolve();
    }
    return null;
  };
})(typeof window !== 'undefined' ? window : globalThis);
