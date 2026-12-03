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
          if (C.lastOut && C.lastOut.type !== 'table') { pinLast(nice(q)); done.push(q); } else failed.push(q);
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
    if (!pin) { say(T('Dashboard', 'डैशबोर्ड'), '<div>' + esc(T('There is no chart to add yet. Ask for a chart first (for example “total fare by payment type”), then say “add this to the dashboard”.', 'जोड़ने के लिए अभी कोई चार्ट नहीं है। पहले चार्ट माँगें (जैसे “कुल किराया भुगतान प्रकार के अनुसार”), फिर कहें “इसे डैशबोर्ड में जोड़ें”।')) + '</div>'); return false; }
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

  C.dashCommand = function (q, ctx) {
    var s = q.trim(), low = s.toLowerCase(), on = DASH.test(s);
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
    if (/\b(headline|kpi|key|top)\s+(numbers?|figures?|tiles?|cards?)\b/i.test(s)) { var hide = /\b(hide|remove|no|without|turn off|drop|disable)\b/i.test(s); D().set({ kpi: !hide }); say(T('Dashboard', 'डैशबोर्ड'), '<div class="ch-ok" style="align-self:auto">✔ ' + esc(hide ? T('Headline numbers are hidden.', 'मुख्य संख्याएँ छिपी हैं।') : T('Headline numbers are shown.', 'मुख्य संख्याएँ दिख रही हैं।')) + '</div>', openBtn()); return Promise.resolve(); }
    // what is on it
    if (/\b(what|which|list|how many|show me what|tell me what)\b.*\b(on|in|inside|are|is)\b.*\b(dashboard|board)\b/i.test(s) || /\b(dashboard|board)\s+(contents?|status|summary)\b/i.test(s)) {
      var ts = D().titles(), fl = D().filters();
      say(T('Dashboard', 'डैशबोर्ड'), '<div>' + esc(state()) + '</div>' + (ts.length ? '<ol class="ch-steps">' + ts.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ol>' : '') + (fl.length ? '<div class="ch-say">' + esc(T('Filtered to: ', 'फ़िल्टर: ') + fl.map(function (f) { return f.name + ' = ' + f.values.join(', '); }).join('; ')) + '</div>' : ''), openBtn()); return Promise.resolve();
    }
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
    // build a dashboard: with a list of charts, or from the best charts for this data
    if (/\b(make|build|create|prepare|design|generate|set up|setup|start|give me|need|want)\b/i.test(s) && !/\b(add|pin|put|include)\b.*\b(to|on|in)\b.*\b(dashboard|board)\b/i.test(s)) {
      var tail = (/\b(?:dash\s?board|board)\b\s*(?:with|of|showing|containing|that shows|which shows|for|on|about|:|-)?\s*(.*)$/i.exec(s) || [])[1] || '';
      tail = tail.replace(/^(with|of|showing|containing|that shows|which shows|for|on|about|:|-)\s+/i, '').trim();
      if (/^(the best|best|suggested|good|some|a few|me|us|it|please|automatically|quickly|from this file|of this file|for this file|from this data|for this data|for me|now)\b/i.test(tail) && tail.split(/\s+/).length <= 5 || !tail) tail = '';
      var qs = tail.split(/\s*[;,]\s*|\s+\band\b\s+|\s+\bplus\b\s+|\s+\balso\b\s+/i).map(function (x) { return x.trim(); }).filter(function (x) { return x.length >= 3; });
      if (!qs.length) {
        return D().suggest().then(function (n) { say(T('Dashboard', 'डैशबोर्ड'), '<div class="ch-ok" style="align-self:auto">✔ ' + esc(n ? T('Added the ' + n + ' best charts for this data. ', 'इस डेटा के लिए ' + n + ' सबसे अच्छे चार्ट जोड़े। ') + state() : T('There is not enough variety in this data to suggest charts. Tell me the charts you want, for example “make a dashboard with total fare by payment type and trips by vendor”.', 'चार्ट सुझाने के लिए इस डेटा में पर्याप्त विविधता नहीं। मुझे बताएँ कौन-से चार्ट चाहिए।')) + '</div>', openBtn()); if (n) D().open(); });
      }
      say(T('Dashboard', 'डैशबोर्ड'), '<div class="ch-say">' + esc(T('Building the dashboard: ' + qs.length + ' chart' + (qs.length === 1 ? '' : 's') + '. Each is drawn here first, then pinned.', 'डैशबोर्ड बन रहा है: ' + qs.length + ' चार्ट। हर एक पहले यहाँ बनता है, फिर जुड़ता है।')) + '</div>');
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
      if (!D().count()) { say(T('Dashboard', 'डैशबोर्ड'), '<div>' + esc(T('The dashboard is empty. Say for example “make a dashboard with total fare by payment type and trips by vendor”, or “make a dashboard” to start from the best charts for this data.', 'डैशबोर्ड खाली है। जैसे कहें: “make a dashboard with …”, या “make a dashboard” — इस डेटा के सबसे अच्छे चार्ट से शुरू होगा।')) + '</div>'); return Promise.resolve(); }
      D().open(); say(T('Dashboard', 'डैशबोर्ड'), '<div class="ch-ok" style="align-self:auto">✔ ' + esc(T('Dashboard opened. ', 'डैशबोर्ड खुल गया। ') + state() + ' ' + T('Click a bar or slice to filter everything to it.', 'किसी पट्टी या हिस्से पर क्लिक करके सब कुछ उसी पर सीमित करें।')) + '</div>', openBtn()); return Promise.resolve();
    }
    return null;
  };
})(typeof window !== 'undefined' ? window : globalThis);
