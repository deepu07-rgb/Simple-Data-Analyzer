// =====================================================================
//  FIX OLD-FONT TEXT  /  पुराने फ़ॉन्ट का हिंदी ठीक करें
//  Text typed in Kruti Dev or DevLys is stored as English-looking letters ("t;iqj") that only look like Hindi in that font.
//  Other computers show the letters, and nothing can sort, search or match them. One click turns the columns into real
//  Unicode Hindi ("जयपुर"). The dialog first shows which columns it found and what the text will become; a person can
//  tick or untick columns. The change is one Undo step.
//    STL.fixFont.scan()            -> { big, none, cols:[{ci,name,detected,count,examples}], hdr, hdrNames }   (pure read, nothing is changed)
//    STL.fixFont.apply({cols,hdr}) -> { cells, columns, names }                                                (one Undo step)
//    STL.fixFont.open()            the dialog        STL.fixFont.offer()  a clickable notice after a file is opened
// =====================================================================
(function (root) {
  'use strict';
  var STL = root.STL = root.STL || {}, U = STL.ui || {};
  var T = U.T || function (a) { return a; }, esc = U.esc || function (x) { return String(x); }, fmt = U.fmt || function (n) { return String(n); };
  var DEV = /[ऀ-ॿ]/, PLAIN = /^[\d\s.,:/-]+$/, EN_HDR = /^(s\.?\s*no\.?|sr\.?\s*no\.?|sl\.?\s*no\.?|id|no\.?|date|name|code|amount|total|status|remarks?)$/i;
  function isBig() { return !!(root.BIG && root.BIG.active && root.BIG.ds); }
  function haveTable() { return typeof headers !== 'undefined' && typeof rawData !== 'undefined' && headers.length > 0 && rawData.length > 0; }
  function cellOk(v) { return typeof v === 'string' && v.trim() !== '' && !DEV.test(v) && !PLAIN.test(v); }     // a cell that can be old-font text

  function memoConv() { var m = {}; return function (v) { if (m[v] === undefined) m[v] = STL.legacy.toUnicode(v); return m[v]; }; }

  // Columns that hold old-font text, and the other text columns (which a person may still tick)
  function scan() {
    if (isBig()) return { big: true, cols: [], none: true };
    if (!haveTable() || !STL.legacy) return { empty: true, cols: [], none: true };
    var L = STL.legacy, conv = memoConv(), found = L.columns(headers, rawData), seen = {};
    found.forEach(function (c) { seen[c] = 1; });
    function entry(ci, detected) {
      var count = 0, ex = [], dist = {};
      for (var r = 0; r < rawData.length; r++) {
        var v = rawData[r][ci]; if (!cellOk(v)) continue;
        var u = conv(v); if (u === v) continue; count++;
        if (!dist[v] && ex.length < 3) { dist[v] = 1; ex.push({ before: v, after: u }); }
      }
      return { ci: ci, name: String(headers[ci] == null ? '' : headers[ci]), detected: detected, count: count, examples: ex };
    }
    var cols = found.map(function (c) { return entry(c, true); }).filter(function (e) { return e.count > 0; });
    var others = [];
    headers.forEach(function (h, ci) {
      if (seen[ci] || (typeof colTypes !== 'undefined' && colTypes[ci] && colTypes[ci] !== 'text')) return;
      var e = entry(ci, false); if (e.count === 0) return;
      var n = 0, like = 0; for (var r = 0; r < rawData.length && n < 400; r++) { var v = rawData[r][ci]; if (!cellOk(v)) continue; n++; if (L.looks(v)) like++; }
      if (like > 0 && like >= n * 0.05) others.push(e);                       // some cells look like old-font text: let a person decide (plain English columns are not offered)
    });
    // the column names: only when most of the named columns are old-font words
    var named = headers.map(String).filter(function (h) { return h && !/^[\d\s._-]*$/.test(h); }), plain = named.filter(function (h) { return !DEV.test(h); });
    var hdr = plain.length >= 2 && plain.length > named.length / 2 && L.textLooks(plain), hdrNames = [];
    if (hdr) headers.forEach(function (h, i) { h = String(h == null ? '' : h); if (!DEV.test(h) && !EN_HDR.test(h.trim()) && !/^[\d\s._-]*$/.test(h)) { var u = h.split('_').map(function (x) { return x ? conv(x) : x; }).join('_'); if (u !== h) hdrNames.push({ ci: i, before: h, after: u }); } });
    return { cols: cols, others: others.slice(0, 12), hdr: hdr && hdrNames.length > 0, hdrNames: hdrNames, none: !cols.length && !(hdr && hdrNames.length) };
  }

  // Turn the chosen columns (and, if asked, the column names) into Unicode Hindi: one Undo step
  function apply(o) {
    o = o || {}; var sc = scan(); if (sc.big || sc.empty) return { cells: 0, columns: 0, names: 0 };
    var want = (o.cols || sc.cols.map(function (c) { return c.ci; })), conv = memoConv(), cells = 0, names = 0, done = {};
    try { pushUndo(); } catch (e) { /* undo is optional */ }
    for (var r = 0; r < rawData.length; r++) want.forEach(function (ci) {
      var v = rawData[r][ci]; if (!cellOk(v)) return; var u = conv(v);
      if (u !== v) { rawData[r][ci] = u; cells++; done[ci] = 1; if (typeof cellFonts !== 'undefined' && cellFonts) { var k = r + ':' + ci; if (/Krutidev|Devlys/i.test(cellFonts[k] || '')) delete cellFonts[k]; } }   // the old-font setting would now show real Hindi as rubbish
    });
    if (o.hdr) sc.hdrNames.forEach(function (h) { headers[h.ci] = h.after; names++; });
    try { if (typeof detectTypes === 'function') detectTypes(); } catch (e) { /* types are re-read when the table is drawn */ }
    try { if (typeof populatePanelSelects === 'function') populatePanelSelects(); } catch (e) { /* selects */ }
    try { showTable(); } catch (e) { try { renderTable(); } catch (e2) { /* table */ } }
    try { autoSave(); } catch (e) { /* storage */ }
    if (STL.chat) STL.chat.ctx = null;
    if (STL.logStep) STL.logStep('fixfont', { en: 'Old-font Hindi turned into Unicode (' + fmt(cells) + ' cells)', hi: 'पुराने फ़ॉन्ट का हिंदी यूनिकोड बना (' + fmt(cells) + ' सेल)' });
    return { cells: cells, columns: Object.keys(done).length, names: names };
  }

  // ------------------------------------------------------------------ the dialog
  function lang() { return (typeof uiLanguage !== 'undefined' && uiLanguage === 'hi') ? 'hi' : 'en'; }
  function ex(e) { return '<span class="ff-b">' + esc(e.before) + '</span> <span class="ff-ar">→</span> <span class="ff-a">' + esc(e.after) + '</span>'; }
  function row(e, i, group, checked) {
    return '<label class="ff-row"><input type="checkbox" data-g="' + group + '" data-ci="' + e.ci + '"' + (checked ? ' checked' : '') + '>' +
      '<span class="ff-nm"><b>' + esc(e.name || T('(no name)', '(बिना नाम)')) + '</b> <i>' + fmt(e.count) + ' ' + T('cells', 'सेल') + '</i></span>' +
      '<span class="ff-ex">' + e.examples.slice(0, 2).map(ex).join('<br>') + '</span></label>';
  }
  function open() {
    var sc = scan(), o;
    function close() { var d = document.getElementById('ffDialog'); if (d) d.remove(); }
    var html = '<div class="prj-h"><b>' + T('Fix old-font Hindi text', 'पुराने फ़ॉन्ट का हिंदी ठीक करें') + '</b><button id="ffX" aria-label="close">×</button></div>' +
      '<div class="big-note">' + T('Text typed in Kruti Dev or DevLys shows as English-looking letters (<b>t;iqj</b>) on other computers and cannot be sorted or searched. One click turns it into normal Hindi (<b>जयपुर</b>). Undo (Ctrl+Z) brings the old text back.',
        'कृतिदेव या देवलिस में टाइप किया पाठ दूसरे कंप्यूटर पर अंग्रेज़ी जैसे अक्षरों (<b>t;iqj</b>) में दिखता है और उसे छाँटा या खोजा नहीं जा सकता। एक क्लिक में वह सामान्य हिंदी (<b>जयपुर</b>) बन जाता है। Undo (Ctrl+Z) से पुराना पाठ वापस आ जाता है।') + '</div>';
    if (sc.big) html += '<div class="rp-warn">' + T('This is a Large File. It cannot be changed in place here. Ask questions in Chat — it already reads the old font as Hindi — or open a smaller copy, then use this button.',
      'यह बड़ी फ़ाइल है; इसे यहाँ सीधे नहीं बदला जा सकता। Chat में प्रश्न पूछें — वह पुराने फ़ॉन्ट को हिंदी की तरह पढ़ लेता है — या छोटी प्रति खोलकर यह बटन उपयोग करें।') + '</div>';
    else if (sc.empty) html += '<div class="rp-warn">' + T('Open a file first.', 'पहले फ़ाइल खोलें।') + '</div><div class="prj-row"><button class="tb-btn primary" id="ffOpen">' + T('Open a file…', 'फ़ाइल खोलें…') + '</button></div>';
    else {
      if (sc.none) html += '<div class="rp-hero"><b>✔ ' + T('No old-font text found in this sheet.', 'इस शीट में पुराने फ़ॉन्ट का पाठ नहीं मिला।') + '</b><div class="big-sub">' + T('Its text already looks like normal Hindi or English.', 'इसका पाठ पहले से सामान्य हिंदी या अंग्रेज़ी जैसा है।') + '</div></div>';
      else html += '<div class="prj-sub">' + T('Found in ' + sc.cols.length + ' column' + (sc.cols.length === 1 ? '' : 's'), 'मिला: ' + sc.cols.length + ' कॉलम में') + '</div><div class="ff-list">' + sc.cols.map(function (e, i) { return row(e, i, 'main', true); }).join('') + '</div>';
      if (sc.hdr) html += '<label class="ff-row ff-hdr"><input type="checkbox" id="ffHdr" checked><span class="ff-nm"><b>' + T('Also fix the column names', 'कॉलम नाम भी ठीक करें') + '</b> <i>' + sc.hdrNames.length + '</i></span><span class="ff-ex">' + sc.hdrNames.slice(0, 2).map(ex).join('<br>') + '</span></label>';
      if (sc.others.length) html += '<details class="ff-more"><summary>' + T('Other text columns (not detected as old font)', 'अन्य टेक्स्ट कॉलम (पुराने फ़ॉन्ट के रूप में नहीं मिले)') + '</summary><div class="big-note">' + T('Tick one only if you can see it is old-font text. Check the example first.', 'केवल तब चुनें जब आपको दिखे कि यह पुराने फ़ॉन्ट का पाठ है। पहले उदाहरण देखें।') + '</div>' + sc.others.map(function (e, i) { return row(e, i, 'other', false); }).join('') + '</details>';
      html += '<div class="prj-row" style="margin-top:12px"><button class="tb-btn primary" id="ffGo"' + (sc.none && !sc.others.length ? ' disabled' : '') + '>' + T('Fix now', 'अभी ठीक करें') + '</button><button class="tb-btn" id="ffNo">' + T('Cancel', 'रद्द करें') + '</button></div>';
    }
    o = (U.overlay || function (id, h) { var d = document.createElement('div'); d.id = id; d.className = 'big-busy prj-overlay stl-overlay'; d.innerHTML = '<div class="prj-box stl-box">' + h + '</div>'; document.body.appendChild(d); return d; })('ffDialog', html, false);
    document.getElementById('ffX').onclick = close;
    var no = document.getElementById('ffNo'); if (no) no.onclick = close;
    var op = document.getElementById('ffOpen'); if (op) op.onclick = function () { close(); var fi = document.getElementById('fileInput'); if (fi) fi.click(); };
    var go = document.getElementById('ffGo');
    if (go) go.onclick = function () {
      var cols = [].slice.call(o.querySelectorAll('input[data-ci]:checked')).map(function (x) { return +x.dataset.ci; }), hdrBox = document.getElementById('ffHdr');
      if (!cols.length && !(hdrBox && hdrBox.checked)) { if (typeof toast === 'function') toast(T('Tick at least one column.', 'कम से कम एक कॉलम चुनें।'), 'info'); return; }
      var r = apply({ cols: cols, hdr: !!(hdrBox && hdrBox.checked) });
      o.querySelector('.prj-box').innerHTML = '<div class="prj-h"><b>' + T('Fix old-font Hindi text', 'पुराने फ़ॉन्ट का हिंदी ठीक करें') + '</b><button id="ffX2" aria-label="close">×</button></div>' +
        '<div class="rp-hero" id="ffDone"><b>✔ ' + T(fmt(r.cells) + ' cells in ' + r.columns + ' column' + (r.columns === 1 ? '' : 's') + (r.names ? ' and ' + r.names + ' column names' : '') + ' are now normal Hindi.', fmt(r.cells) + ' सेल (' + r.columns + ' कॉलम' + (r.names ? ' और ' + r.names + ' कॉलम नाम' : '') + ') अब सामान्य हिंदी में हैं।') + '</b>' +
        '<div class="big-sub">' + T('You can now sort, search and share the file. Undo (Ctrl+Z) brings the old font back.', 'अब आप फ़ाइल को छाँट, खोज और साझा कर सकते हैं। Undo (Ctrl+Z) से पुराना फ़ॉन्ट वापस आ जाएगा।') + '</div></div>' +
        '<div class="prj-row"><button class="tb-btn primary" id="ffClose">' + T('Close', 'बंद करें') + '</button><button class="tb-btn" id="ffUndo">' + T('Undo this', 'यह वापस लें') + '</button></div>';
      document.getElementById('ffX2').onclick = close; document.getElementById('ffClose').onclick = close;
      document.getElementById('ffUndo').onclick = function () { try { undoAction(); } catch (e) { /* nothing */ } close(); };
    };
    return sc;
  }

  // ------------------------------------------------------------------ a clickable notice after a file is opened
  function offer() {
    if (isBig() || !haveTable() || !STL.legacy) return false;
    var cols = STL.legacy.columns(headers, rawData); if (!cols.length) return false;
    var names = cols.slice(0, 3).map(function (c) { return headers[c]; }).join(', '), box = document.getElementById('toast-container'); if (!box) return false;
    var t = document.createElement('div'); t.className = 'toast info ff-toast';
    t.innerHTML = '<span>' + esc(T('Old Hindi font (Kruti Dev / DevLys) found in: ' + names + '.', 'पुराने हिंदी फ़ॉन्ट (कृतिदेव / देवलिस) का पाठ मिला: ' + names + '।')) + '</span> <button class="tb-btn ff-fix">' + esc(T('Fix it', 'ठीक करें')) + '</button>';
    box.appendChild(t);
    t.querySelector('.ff-fix').onclick = function () { t.remove(); open(); };
    setTimeout(function () { t.style.opacity = '0'; t.style.transition = 'opacity .3s'; setTimeout(function () { t.remove(); }, 300); }, 10000);
    return true;
  }

  STL.fixFont = { scan: scan, apply: apply, open: open, offer: offer };
  (STL.actions = STL.actions || []).push({ en: 'Fix old-font Hindi text (Kruti Dev / DevLys → Unicode)', hi: 'पुराने फ़ॉन्ट का हिंदी ठीक करें (कृतिदेव / देवलिस → यूनिकोड)', kw: 'kruti dev krutidev devlys unicode convert old font hindi fix kritidev font badlo theek', run: open, group: 'Hindi' });
  STL.extraTiles = STL.extraTiles || [];
})(typeof window !== 'undefined' ? window : globalThis);
