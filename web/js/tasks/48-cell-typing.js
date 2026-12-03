// =====================================================================
//  WRITING AND EDITING IN THE GRID IN HINDI  /  ग्रिड में हिंदी लिखना और बदलना
//  Old Hindi font text (Kruti Dev, DevLys) looks like English letters (jkT; = राज्य) when the font is not installed.
//  This module makes such columns easy to read, type into and search, as in Excel:
//    * the grid shows the readable Hindi of a Kruti Dev / DevLys column (the file's text is not changed)
//      - where the font is installed, the column is shown in that font instead ("Raw")
//    * double-click or just start typing: a small bar offers typing Hindi by sound (kitne -> कितने), the on-screen keyboard,
//      words from the column itself, and for old-font columns a switch between "Unicode" typing and "Kruti keys"
//      (type the Kruti Dev keys, the Hindi reading is shown under the cell)
//    * what is typed in Unicode is stored back in the column's own encoding, so a Kruti Dev column stays a Kruti Dev column
//    * Enter moves down (Shift+Enter up) as in Excel; paste, search and sort understand both spellings of a word
//  STL.cellType = { cols(), isLegacy(ci), show(ci, v), head(ci, h), style(ci), has(cell, ci, term), sortKey(ci, v), fit(ci, v) }
// =====================================================================
(function (root) {
  'use strict';
  var STL = root.STL = root.STL || {}, CT = STL.cellType = {};
  var DEVA = /[ऀ-ॿ]/, HASLET = /[A-Za-z\u0080-ÿ‘-„†-‰]/;
  var STACK = "'Kruti Dev 010','Krutidev 010','KrutiDev010','Kruti Dev','DevLys 010','Devlys 010','DevLys010','Devlys'";
  var UNI = "'Noto Sans Devanagari','Mangal','Nirmala UI',sans-serif";
  function L() { return STL.legacy; }
  function lang() { try { return root.uiLanguage === 'hi'; } catch (e) { return false; } }
  function T(en, hi) { return lang() ? hi : en; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  // ------------------------------------------------------------ which columns are old-font columns
  var lastT = 0, lastH = null, lastR = null, sig = '', info = { cols: {}, hdr: {}, any: false };
  function numericLike(v) { return /^[\d\s.,:/\-+%()]*$/.test(v); }
  function scan() {
    if (typeof headers === 'undefined' || !headers || !headers.length || !L()) return info;
    var now = Date.now();
    if (now - lastT < 400 && headers === lastH && rawData === lastR) return info;           // asked for every cell while drawing: look again only now and then
    lastT = now; lastH = headers; lastR = rawData;
    var s = headers.join('\u0001') + '#' + rawData.length + '#' + (rawData[0] ? rawData[0].join('|').slice(0, 80) : '');
    if (s === sig) return info;
    sig = s; var cols = {}, hdr = {}, n = 0, text = 0;
    L().columns(headers, rawData).forEach(function (c) { cols[c] = 1; n++; });
    headers.forEach(function (h, c) {
      var k = 0, hasText = false;
      for (var r = 0; r < Math.min(rawData.length, 60) && k < 20; r++) { var v = rawData[r][c]; if (v == null || String(v).trim() === '') continue; k++; if (!numericLike(String(v).trim())) hasText = true; }
      if (hasText) text++;
    });
    var majority = n >= 1 && n >= text / 2;
    if (majority) headers.forEach(function (h, c) {                  // in a mostly old-font file, a column of single names (fupkscjl = निचोबरस) reads like English: judge it by its letters
      if (cols[c]) return;
      var list = [], seen = {}, v, letters = 0, vowels = 0;
      for (var r = 0; r < Math.min(rawData.length, 3000) && list.length < 200; r++) { v = rawData[r][c]; if (v == null) continue; v = String(v).trim(); if (v === '' || seen[v]) continue; seen[v] = 1; list.push(v); }
      if (!list.length || list.some(function (x) { return DEVA.test(x) || numericLike(x); })) return;
      list.forEach(function (x) { var m = x.replace(/[^A-Za-z]/g, ''); letters += m.length; vowels += (m.match(/[aeiouAEIOU]/g) || []).length; });
      if (letters >= 8 && vowels / letters < 0.27) { cols[c] = 1; n++; }
    });
    headers.forEach(function (h, c) {
      h = String(h == null ? '' : h);
      if (!h || DEVA.test(h) || numericLike(h) || !HASLET.test(h)) return;
      if (L().headerLooks(h) || cols[c] || (majority && !/^(id|no|sr|sl|s\.?\s?no|sl\.?\s?no|#)$/i.test(h.trim()))) hdr[c] = 1;
    });
    info = { cols: cols, hdr: hdr, any: n > 0 };
    return info;
  }
  CT.cols = function () { return Object.keys(scan().cols).map(Number); };
  CT.isLegacy = function (ci) { return !!scan().cols[ci]; };
  CT.any = function () { return scan().any; };
  function hasDevaCol(ci) {                                           // a Unicode Hindi column (not an old-font one)
    for (var r = 0; r < Math.min(rawData.length, 200); r++) if (DEVA.test(String(rawData[r][ci] == null ? '' : rawData[r][ci]))) return true;
    return false;
  }

  // ------------------------------------------------------------ is the old font installed on this computer?
  var fontOk = null;
  function fontInstalled() {
    if (fontOk !== null) return fontOk;
    fontOk = false; if (typeof document === 'undefined') return fontOk;
    try {
      var c = document.createElement('canvas').getContext('2d'), t = 'vkSj;gha[kfpDxzbQy{}';
      var w = function (f) { c.font = '40px ' + f; return c.measureText(t).width; };
      ['Kruti Dev 010', 'Krutidev 010', 'KrutiDev010', 'DevLys 010', 'Devlys 010', 'DevLys010'].forEach(function (n) {
        ['monospace', 'serif', 'sans-serif'].forEach(function (b) { if (w('"' + n + '",' + b) !== w(b)) fontOk = true; });
      });
    } catch (e) { fontOk = false; }
    return fontOk;
  }
  CT.fontInstalled = fontInstalled;

  // ------------------------------------------------------------ how a column is shown: auto / unicode / raw
  function viewMode() { try { return localStorage.getItem('stl_legacy_view') || 'auto'; } catch (e) { return 'auto'; } }
  CT.viewMode = viewMode;
  CT.setViewMode = function (m) {
    try { localStorage.setItem('stl_legacy_view', m); } catch (e) { /* fine */ }
    if (typeof renderTableHeader === 'function') renderTableHeader(); if (typeof renderTable === 'function') renderTable(); chip();
  };
  function readable() { var m = viewMode(); return m === 'unicode' || (m === 'auto' && !fontInstalled()); }
  var memo = {}, memoN = 0;
  function uni(v) {
    var m = memo[v]; if (m !== undefined) return m;
    if (memoN > 20000) { memo = {}; memoN = 0; }
    memoN++; return (memo[v] = L().toUnicode(v));
  }
  function convertible(v) { v = String(v); return v !== '' && !DEVA.test(v) && HASLET.test(v) && !numericLike(v); }
  CT.toUnicode = function (v) { v = String(v == null ? '' : v); return convertible(v) ? uni(v) : v; };
  CT.show = function (ci, v) { return readable() && scan().cols[ci] && convertible(v) ? uni(String(v)) : v; };
  CT.head = function (ci, h) { return readable() && scan().hdr[ci] && convertible(h) ? uni(String(h)) : h; };
  CT.style = function (ci) {
    var i = scan(); if (!i.cols[ci] && !i.hdr[ci]) return '';
    return readable() ? 'font-family:' + UNI + ' !important;' : 'font-family:' + STACK + ' !important;';
  };
  // search: a Hindi word typed in Unicode finds the Kruti Dev cells that hold it, and the other way round
  CT.has = function (cell, ci, term) {
    var c = String(cell == null ? '' : cell);
    if (c.toLowerCase().indexOf(term) >= 0) return true;
    if (!scan().cols[ci] || !c) return false;
    if (DEVA.test(term)) return uni(c).indexOf(term) >= 0;
    return convertible(c) && uni(c).toLowerCase().indexOf(term) >= 0;
  };
  // sorting a Kruti Dev column in the order of the Hindi letters, not of the English ones
  CT.sortKey = function (ci, v) { v = String(v == null ? '' : v); return scan().cols[ci] && convertible(v) ? uni(v) : v; };
  // pasted text lands in the column's own writing: Unicode Hindi into an old-font column becomes Kruti Dev, and the other way round
  CT.fit = function (ci, v) {
    v = String(v == null ? '' : v);
    if (scan().cols[ci]) return DEVA.test(v) ? L().fromUnicode(v) : v;
    if (v.length > 1 && !DEVA.test(v) && L().looks(v) && hasDevaCol(ci)) return uni(v);
    return v;
  };

  // find & replace: in an old-font column a Hindi word typed in Unicode is found in (and replaced inside) the old-font text; returns undefined when the ordinary way applies
  CT.replaceCell = function (ci, v, find, replace, matchCase) {
    if (!scan().cols[ci] || !(DEVA.test(find) || DEVA.test(replace))) return undefined;
    var re = function () { return new RegExp(find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), matchCase ? 'g' : 'gi'); };
    v = String(v == null ? '' : v);
    if (DEVA.test(find)) {
      var u = convertible(v) ? uni(v) : v;
      return re().test(u) ? L().fromUnicode(u.replace(re(), function () { return replace; })) : null;
    }
    var rep = DEVA.test(replace) ? L().fromUnicode(replace) : replace;
    return re().test(v) ? v.replace(re(), function () { return rep; }) : null;
  };

  // ------------------------------------------------------------ a small switch to see the file as Unicode or as the old font
  var chipEl = null;
  function chip() {
    if (!CT.any()) { if (chipEl) chipEl.style.display = 'none'; return; }
    if (!chipEl) {
      chipEl = document.createElement('button'); chipEl.type = 'button'; chipEl.id = 'ctChip'; chipEl.className = 'ct-chip';
      chipEl.onclick = function () { var m = viewMode(); CT.setViewMode(readable() ? 'raw' : 'unicode'); };
      document.body.appendChild(chipEl);
    }
    chipEl.style.display = '';
    chipEl.textContent = readable() ? T('कृ Kruti Dev text shown as Hindi — click for raw', 'कृतिदेव पाठ हिंदी में दिख रहा है — मूल देखें') : T('कृ Showing old-font text — click to read as Hindi', 'पुराने फ़ॉन्ट का पाठ — हिंदी में पढ़ें');
    chipEl.title = T('The file is not changed; this only changes how it is shown.', 'फ़ाइल नहीं बदलती; केवल दिखावट बदलती है।');
  }

  // ------------------------------------------------------------ the editor: Hindi typing bar and the preview line
  var open = null;
  function closePop() { if (open) { try { open.pop.remove(); } catch (e) { /* gone */ } open = null; } }
  function dictFor(ci) {                                              // words of this column (in Hindi letters), for suggestions
    var H = STL.hindi; if (!H || !H.dict) return null;
    var seen = {}, texts = [], legacy = CT.isLegacy(ci);
    for (var r = 0; r < Math.min(rawData.length, 6000) && texts.length < 800; r++) {
      var v = String(rawData[r][ci] == null ? '' : rawData[r][ci]); if (!v || seen[v]) continue; seen[v] = 1;
      texts.push(legacy ? CT.toUnicode(v) : v);
    }
    return H.dict(texts);
  }
  function enhance(ri, ci, el) {
    var input = el && el.querySelector && el.querySelector('input'); if (!input) return;
    closePop();
    var legacy = CT.isLegacy(ci), cur = String(rawData[ri][ci] == null ? '' : rawData[ri][ci]);
    var perCell = (typeof cellFonts !== 'undefined' && cellFonts[ri + ':' + ci]) || '';
    var hindi = legacy || hasDevaCol(ci), H = STL.hindi;
    var mode = legacy ? ((/Krutidev|Devlys/i.test(perCell) || (!readable() && fontInstalled())) ? 'raw' : 'uni') : null;   // 'uni' = typing Unicode, 'raw' = typing Kruti Dev keys
    var reading = legacy ? CT.toUnicode(cur) : cur;
    function paintInput() {
      if (!legacy) return;
      input.style.fontFamily = mode === 'raw' ? STACK : UNI;
    }
    if (legacy && mode === 'uni') { input.value = reading; input.select(); }
    paintInput();

    var pop = document.createElement('div'); pop.className = 'ct-pop';
    pop.innerHTML = '<div class="ct-type"></div>' + (legacy ? '<div class="ct-enc"><span class="ct-lab">' + esc(T('This column is old-font Hindi', 'यह कॉलम पुराने फ़ॉन्ट का है')) + '</span>' +
      '<button type="button" class="hk-m" data-e="uni">' + esc(T('Type Hindi (Unicode)', 'हिंदी लिखें (यूनिकोड)')) + '</button><button type="button" class="hk-m" data-e="raw">' + esc(T('Type Kruti keys', 'कृतिदेव कुंजियाँ')) + '</button></div>' : '') +
      '<div class="ct-prev"></div>';
    document.body.appendChild(pop);
    var r = el.getBoundingClientRect(), h = pop.offsetHeight || 90, top = r.bottom + 4;
    if (top + h > window.innerHeight - 8) top = Math.max(8, r.top - h - 4);
    pop.style.left = Math.max(8, Math.min(r.left, window.innerWidth - 420)) + 'px'; pop.style.top = top + 'px';
    pop.addEventListener('mousedown', function (e) { if (e.target.tagName !== 'INPUT') e.preventDefault(); });   // clicking the bar must not end the edit

    var api = null;
    if (H && H.attach) api = H.attach(input, pop.querySelector('.ct-type'), { dict: dictFor(ci), mode: hindi ? (legacy && mode === 'raw' ? 'en' : 'hi') : undefined, local: true });   // typing Kruti keys: the letters are the keys, never re-spelled by sound
    var prev = pop.querySelector('.ct-prev');
    function paintPrev() {
      if (!legacy) { prev.style.display = 'none'; return; }
      prev.style.display = '';
      var v = input.value, shown = mode === 'raw' ? CT.toUnicode(v) : v, hv = (mode === 'uni' && api && api.mode() !== 'en' && H && H.toDevaText) ? H.toDevaText(v) : v;   // a word still being typed is shown as the Hindi it will become
      prev.innerHTML = '<span class="ct-lab">' + esc(mode === 'raw' ? T('Reads as', 'पढ़ा जाएगा') : T('Will be saved as old-font text', 'पुराने फ़ॉन्ट में सहेजा जाएगा')) + '</span> ' +
        (mode === 'raw' ? '<b style="font-family:' + UNI + '">' + esc(shown) + '</b>' : '<span class="ct-code">' + esc(DEVA.test(hv) ? L().fromUnicode(hv) : hv) + '</span>');
    }
    function paintEnc() { pop.querySelectorAll('[data-e]').forEach(function (b) { b.classList.toggle('on', b.dataset.e === mode); }); paintInput(); paintPrev(); }
    pop.querySelectorAll('[data-e]').forEach(function (b) {
      b.onclick = function () {
        if (api) api.flush();
        var to = b.dataset.e; if (to === mode) return;
        input.value = to === 'raw' ? (DEVA.test(input.value) ? L().fromUnicode(input.value) : input.value) : CT.toUnicode(input.value);
        mode = to; var tb = pop.querySelector('.hk-m[data-m="' + (to === 'raw' ? 'en' : 'hi') + '"]'); if (tb) tb.click(); paintEnc(); input.focus();
      };
    });
    input.addEventListener('input', paintPrev);
    paintEnc();

    // what is stored: Unicode typing goes back to the column's own writing; an untouched cell keeps its exact original text
    function prep() {
      if (api) api.flush();
      if (legacy && mode === 'uni') input.value = input.value === reading ? cur : (DEVA.test(input.value) ? L().fromUnicode(input.value) : input.value);
      else if (!legacy && input.value !== cur) input.value = CT.fit(ci, input.value);
    }
    function closeMine() { setTimeout(function () { if (open && open.pop === pop) closePop(); else try { pop.remove(); } catch (e) { /* gone */ } }, 0); }   // only this editor's own bar
    input.addEventListener('blur', function () { prep(); closeMine(); }, true);
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === 'Tab') { prep(); closeMine(); } else if (e.key === 'Escape') closeMine();
    }, true);
    // Enter moves down, Shift+Enter up (the commit itself is the grid's own)
    input.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter') return;
      e.stopPropagation();                                                // the grid's own Enter-opens-editor must not run on the same key press
      var next = ri + (e.shiftKey ? -1 : 1);
      if ((typeof sortCol !== 'undefined' && sortCol >= 0) || filteredData || (typeof searchTerm !== 'undefined' && searchTerm)) {
        var idx = getDisplayData(), at = idx.indexOf(ri); next = at < 0 ? -1 : idx[at + (e.shiftKey ? -1 : 1)];
        if (next === undefined) next = -1;
      }
      if (next >= 0 && next < rawData.length && typeof moveActiveSelection === 'function') setTimeout(function () { moveActiveSelection(next, ci); }, 0);
    });
    open = { pop: pop };
  }
  if (typeof root.editCell === 'function') {
    var origEdit = root.editCell;
    root.editCell = function (ri, ci, el) {
      origEdit.apply(this, arguments);
      try { enhance(ri, ci, el); } catch (e) { if (root.console) console.error('cell typing', e); }
    };
  }

  // ------------------------------------------------------------ keep the switch and the view up to date
  if (typeof root.renderTable === 'function') {
    var origRender = root.renderTable;
    root.renderTable = function () { var r = origRender.apply(this, arguments); try { chip(); } catch (e) { /* fine */ } return r; };
  }

  if (typeof document === 'undefined') return;                         // pure parts above can be tested without a page
  var css = document.createElement('style');
  css.textContent = '.ct-pop{position:fixed;z-index:9000;width:min(420px,calc(100vw - 16px));background:var(--card-bg,#fff);color:var(--text-primary,#0f172a);border:1px solid var(--border,#cbd5e1);border-radius:12px;box-shadow:0 10px 30px rgba(15,23,42,.22);padding:8px 10px;font-size:13px}' +
    '.ct-enc{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:4px;padding-top:6px;border-top:1px solid var(--border,#e2e8f0)}.ct-lab{color:var(--text-muted,#64748b);font-size:11.5px}' +
    '.ct-enc .hk-m{border:1px solid var(--border,#cbd5e1);border-radius:7px}.ct-prev{margin-top:6px;font-size:15px;min-height:20px}.ct-code{font-family:Consolas,monospace;font-size:12px;color:var(--text-muted,#64748b)}' +
    '.ct-chip{position:fixed;left:14px;bottom:42px;z-index:60;border:1px solid #c7bff0;background:#f4f2ff;color:#3b2f91;border-radius:999px;padding:4px 12px;font-size:12px;cursor:pointer;box-shadow:0 2px 8px rgba(15,23,42,.12)}';
  document.head.appendChild(css);
  if (document.readyState !== 'loading') setTimeout(chip, 500);
})(typeof window !== 'undefined' ? window : globalThis);
