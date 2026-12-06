// =====================================================================
//  DASHBOARD  /  डैशबोर्ड
//  The charts you pinned (Studio > "Pin to board") arranged on one page: a title, headline numbers, 1-3 columns,
//  a plain-language reading under each chart and an optional note. One click to PowerPoint (editable text,
//  chart pictures, speaker notes), to PDF (the browser draws every page, so Hindi is exact) or to the printer.
//  It follows the table's filters, and for a Large File every chart is calculated from all rows.
// =====================================================================
(function () {
  'use strict';
  var STL = window.STL = window.STL || {}, U = STL.ui, CH = STL.charts, T = U.T, esc = U.esc;
  function $(id) { return document.getElementById(id); }
  function hi() { return typeof uiLanguage !== 'undefined' && uiLanguage === 'hi'; }
  function isBig() { return !!(window.BIG && BIG.active && BIG.ds); }
  function today() { var d = new Date(), p = function (n) { return (n < 10 ? '0' : '') + n; }; return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); }

  var DEF = { title: '', sub: '', cols: 2, kpi: true, filters: [], tiles: [], findings: [] };
  var B = STL.board = STL.board || { pins: null };
  function loadDash() { if (B.dash) return; try { B.dash = Object.assign({}, DEF, JSON.parse(localStorage.getItem('stellura_dash') || '{}')); } catch (e) { B.dash = Object.assign({}, DEF); } if (!Array.isArray(B.dash.filters)) B.dash.filters = []; if (!Array.isArray(B.dash.tiles)) B.dash.tiles = []; if (!Array.isArray(B.dash.findings)) B.dash.findings = []; }
  function saveDash() { try { localStorage.setItem('stellura_dash', JSON.stringify(B.dash)); } catch (e) {} }
  function pins() { STL.boardLoad(); return B.pins; }
  function savePins() { STL.boardSave(); }

  // the board travels with a saved project
  STL.boardState = function () { STL.boardLoad(); loadDash(); return { pins: B.pins, dash: B.dash }; };
  STL.boardRestore = function (s) { if (!s) return; B.pins = Array.isArray(s.pins) ? s.pins : []; B.dash = Object.assign({}, DEF, s.dash || {}); if (!Array.isArray(B.dash.filters)) B.dash.filters = []; if (!Array.isArray(B.dash.tiles)) B.dash.tiles = []; if (!Array.isArray(B.dash.findings)) B.dash.findings = []; STL.boardSave(); saveDash(); };

  // ---------------------------------------------------------------- dashboard filters: one click on a bar (or a sentence in the chat) narrows every chart and the headline numbers
  function dFilters() { loadDash(); return B.dash.filters; }
  var CROSS = ['bar', 'column', 'pie', 'donut', 'treemap', 'stackedColumn', 'percentColumn'];
  function canCross(p) { var s = p.spec || {}; return CROSS.indexOf(p.type) >= 0 && s.x >= 0 && !s.time && !s.bands; }
  function ownX(pin) { return pin && pin.spec && pin.spec.x >= 0 ? pin.spec.x : -1; }
  function bigFiltersFor(pin) { return dFilters().filter(function (f) { return f.col !== ownX(pin); }).map(function (f) { return { col: f.col, op: 'iin', value: f.values.map(function (v) { return rawVal(f.col, v); }) }; }); }   // a chart grouped by the filtered column keeps showing all its groups
  function rowOk(r, c) {
    var v = String(r[c.col] == null ? '' : r[c.col]);
    if (c.op === 'eqcol') { var a = CH.num(r[c.col]), b = CH.num(r[c.col2]); return a !== null && b !== null && a === b; }
    if (c.op === 'iin') { var t = v.trim().toLowerCase(); return c.values.some(function (x) { return String(x).trim().toLowerCase() === t; }); }
    if (c.op === 'in') return c.values.indexOf(v.trim()) >= 0;
    if (c.op === 'empty') return v.trim() === '';
    if (c.op === 'word') return v.toLowerCase().replace(/[^a-z0-9ऀ-ॿ']+/g, ' ').split(' ').indexOf(c.value) >= 0;
    if (c.op === 'contains') return v.toLowerCase().indexOf(c.value) >= 0;
    return v.trim() === String(c.value).trim();
  }
  function rowsFor(pin) {
    var idx = typeof getDisplayData === 'function' ? getDisplayData() : rawData.map(function (_, i) { return i; });
    var conds = (pin && pin.conds ? pin.conds : []).concat(dFilters().filter(function (f) { return f.col !== ownX(pin); }).map(function (f) { return { col: f.col, op: 'iin', values: f.values }; }));
    var rd = RD(); return conds.length ? idx.filter(function (i) { return conds.every(function (c) { return rowOk(rd[i], c); }); }) : idx;
  }

  // ---------------------------------------------------------------- one chart for a pin, from the current rows
  // a Large File typed in Kruti Dev / DevLys: the engine holds the old-font text, the dashboard shows it (and exports it) as Unicode Hindi
  var LGY = { ds: null, lv: null }, LGS = { raw: null, n: -1, h: '', t: 0, lv: null };
  function legacyFor() {
    if (isBig()) {
      var s = STL.bigCharts.sample; if (!s || s.ds !== BIG.ds) return LGY.ds === BIG.ds ? LGY.lv : null;
      if (LGY.ds !== BIG.ds) LGY = { ds: BIG.ds, lv: STL.chat && STL.chat.legacyView ? STL.chat.legacyView(BIG.headers, s.rows) : null };
      return LGY.lv;
    }
    if (typeof rawData === 'undefined' || !rawData || !STL.chat || !STL.chat.legacyView) return null;
    var hk = headers.join('\u0001'), now = Date.now();   // a small file is read again a moment later, so a typed-in change is seen
    if (LGS.raw === rawData && LGS.n === rawData.length && LGS.h === hk && now - LGS.t < 2500) return LGS.lv;
    LGS = { raw: rawData, n: rawData.length, h: hk, t: now, lv: STL.chat.legacyView(headers, rawData) }; return LGS.lv;
  }
  function rawVal(col, v) { var lv = legacyFor(); return lv && lv.cols.indexOf(col) >= 0 && typeof v === 'string' && /[\u0900-\u097f]/.test(v) && STL.legacy ? STL.legacy.fromUnicode(v) : v; }
  function envFor(pin) { var e = { hi: hi(), text: '#334155', sub: '#64748b', grid: 'rgba(148,163,184,.28)', palette: pin.palette || 'aurora' }, lv = legacyFor(); if (lv) e.legacy = lv; return e; }
  function buildFor(pin) {
    var sp = Object.assign({}, pin.spec, { title: '' });
    return Promise.resolve().then(function () {
      if (isBig()) { return (STL.bigCharts.sample.ds !== BIG.ds ? STL.bigCharts.loadSample() : Promise.resolve()).then(function () { var bf = bigFiltersFor(pin); if (bf.length) sp._filters = (sp._filters || []).concat(bf); return STL.bigCharts.build(pin.type, sp, envFor(pin)); }); }
      var idx = rowsFor(pin);
      var out = CH.build(pin.type, sp, HD(), RD(), idx, envFor(pin)); out.rows = idx.length; return out;
    });
  }
  function rowsOf(out) { return out.big ? out.big.matched : (out.rows || 0); }
  function plainOption(out, forImage) {
    var o = out.option; o.toolbox = undefined; o.brush = undefined; o.title = undefined;
    if (forImage) { if (o.legend && !Array.isArray(o.legend)) o.legend = Object.assign({}, o.legend, { type: 'plain' }); o.animation = false; if (o.dataZoom) o.dataZoom = o.dataZoom.filter(function (z) { return z.type !== 'slider'; }); }
    return o;
  }
  function titleOf(p) { return p.title || (CH.TYPES.filter(function (t) { return t.id === p.type; })[0] || { name: { en: 'Chart', hi: 'चार्ट' } }).name[hi() ? 'hi' : 'en']; }

  // a click on a group of a chart: filter everything to it (a second click on the same group lifts it)
  function toggleFilter(pin, name) {
    var c = ownX(pin); if (c < 0 || name === undefined || name === null) return; name = String(name);
    if (!name || name === '(Others)' || /^[-\d.,\s]+$/.test(name)) return;                       // number-like groups (years, codes) are filtered from the chat: the spelling in the file may differ
    var F = dFilters(), at = F.findIndex(function (f) { return f.col === c; });
    if (at >= 0 && F[at].values.length === 1 && F[at].values[0].toLowerCase() === name.toLowerCase()) F.splice(at, 1);
    else { var rec = { col: c, name: String(HD()[c]), values: [name] }; if (at >= 0) F[at] = rec; else F.push(rec); }
    saveDash(); render();
  }
  // ---------------------------------------------------------------- headline numbers
  // a headline tile chosen by the user or the chat: {label, fn: count|sum|avg|median|distinct|pct, col, cond:{col,value}} - always over every row (and the dashboard filters)
  // a headline number keeps two decimals of a crore or lakh (22.02 Cr, not 22 Cr) so it can be checked against the file's own total
  function tileNum(v) { var a = Math.abs(v), sg = v < 0 ? '−' : ''; if (a >= 1e7) return sg + (a / 1e7).toFixed(2) + (hi() ? ' करोड़' : ' Cr'); if (a >= 1e5) return sg + (a / 1e5).toFixed(2) + (hi() ? ' लाख' : ' L'); return sg + a.toLocaleString('en-IN', { maximumFractionDigits: a < 100 ? 2 : 1 }); }
  function fmtTile(v, fn) { return v === null || v === undefined || isNaN(v) ? '–' : (fn === 'distinct' ? CH.indian(v) : tileNum(v)); }
  function evalTile(t) {
    var label = t.label;
    if (isBig()) {
      var api = STL.bigCharts.api, sc = STL.bigCharts.scope(); sc = Object.assign({}, sc, { filters: (sc.filters || []).concat(bigFiltersFor(null)) });
      var conds = t.cond ? [{ col: t.cond.col, op: 'eq', value: rawVal(t.cond.col, t.cond.value) }] : [];
      var call = function (y, fn, cs) { return api('/api/engine/' + BIG.ds + '/chart', Object.assign({ kind: 'scalar', y: y, fn: fn, conds: cs }, sc)); };
      if (t.fn === 'pct') return Promise.all([call(-1, 'count', conds), call(-1, 'count', [])]).then(function (r) { return { label: label, value: r[1].n ? (Math.round(r[0].n / r[1].n * 1000) / 10) + '%' : '–' }; });
      if (t.fn === 'count') return call(-1, 'count', conds).then(function (r) { return { label: label, value: CH.indian(r.n) }; });
      return call(t.col, t.fn, conds).then(function (r) { return { label: label, value: fmtTile(r.value, t.fn) }; });
    }
    var idx = rowsFor(null), all = idx.length, rd0 = RD(); if (t.cond) idx = idx.filter(function (i) { return rowOk(rd0[i], { col: t.cond.col, op: 'eq', value: t.cond.value }); });
    var v;
    if (t.fn === 'ratio' || t.fn === 'growth') {        // profit margin (total over total) and growth between the first and last month, over the rows the filters leave
      var RG = STL.ratioGrowth; if (!RG) return Promise.resolve({ label: label, value: '–' });
      var rr = t.fn === 'ratio' ? { kind: 'ratio', num: t.col, den: t.col2, by: null, conds: [] } : { kind: 'growth', y: t.col, t: t.tcol, from: t.from, to: t.to, conds: [] };
      var fv = RG.compute(rr, idx.map(function (i) { return rd0[i]; }), { cat: [], H: [] });
      if (t.fn === 'growth' && fv.from && fv.to && fv.from !== fv.to) label = label + ' (' + fv.from + ' → ' + fv.to + ')';
      return Promise.resolve({ label: label, value: fv.value === undefined || fv.value === null ? '–' : RG.fmtPct(fv.value, t.fn === 'growth') });
    }
    if (t.fn === 'pct') return Promise.resolve({ label: label, value: all ? (Math.round(idx.length / all * 1000) / 10) + '%' : '–' });
    if (t.fn === 'count') return Promise.resolve({ label: label, value: CH.indian(idx.length) });
    if (t.fn === 'distinct') { var seen = {}; idx.forEach(function (i) { var x = String(rd0[i][t.col] == null ? '' : rd0[i][t.col]).trim(); if (x) seen[x] = 1; }); return Promise.resolve({ label: label, value: CH.indian(Object.keys(seen).length) }); }
    var nums = []; idx.forEach(function (i) { var x = CH.num(rd0[i][t.col]); if (x !== null) nums.push(x); });
    v = !nums.length ? null : t.fn === 'sum' ? nums.reduce(function (a, b) { return a + b; }, 0) : t.fn === 'median' ? (function () { var q = nums.slice().sort(function (a, b) { return a - b; }); return (q[(q.length - 1) >> 1] + q[q.length >> 1]) / 2; })() : nums.reduce(function (a, b) { return a + b; }, 0) / nums.length;
    return Promise.resolve({ label: label, value: fmtTile(v, t.fn) });
  }
  function kpis() {
    loadDash(); if (B.dash.tiles.length) return Promise.all(B.dash.tiles.map(function (t) { return evalTile(t).catch(function () { return { label: t.label, value: '–' }; }); }));
    return Promise.resolve().then(function () {
      // headline numbers: the rows, then the real measures - an average for rating-like columns (zeros = not rated), a total for amounts
      var pick = function (prof) { return CH.rankMeasures(prof.filter(CH.isMeasure)).slice(0, 3).map(function (n) { var fn = CH.fnFor(n); return { n: n, fn: fn, nz: !!(n.score && n.zeroPct >= 0.01), label: (/^(average|avg|mean|total)\b/i.test(n.name) ? '' : (fn === 'avg' ? T('Average ', 'औसत ') : T('Total of ', 'योग: '))) + n.name + (n.score && n.zeroPct >= 0.01 ? T(' (rated only)', ' (अंकित)') : '') }; }); };
      var fmtv = function (v, fn) { return v === null || v === undefined || isNaN(v) ? '–' : (fn === 'avg' && Math.abs(v) < 1000 ? String(Math.round(v * 100) / 100) : (CH.compact(v, hi()) || '0')); };
      if (isBig()) {
        return STL.bigCharts.loadSample().then(function (s) {
          var picks = pick(CH.profile(BIG.headers, s.rows, s.idx)), api = STL.bigCharts.api, sc = STL.bigCharts.scope(); sc = Object.assign({}, sc, { filters: (sc.filters || []).concat(bigFiltersFor(null)) });
          var base = { kind: 'agg', x: -1, g: -1, g2: -1, maxCats: 1, maxGroups: 2 };
          return Promise.all(picks.map(function (k) { return api('/api/engine/' + BIG.ds + '/chart', Object.assign({}, base, { measures: [{ col: k.n.index, fn: k.fn }], nozero: k.nz }, sc)).then(function (res) { return { label: k.label, value: fmtv(res.rows[0] ? res.rows[0][1] : null, k.fn), matched: res.matched }; }); })).then(function (list) {
            return api('/api/engine/' + BIG.ds + '/chart', Object.assign({}, base, { measures: [{ col: -1, fn: 'count' }] }, sc)).then(function (res) { return [{ label: T('Rows', 'पंक्तियाँ'), value: CH.indian(res.matched) }].concat(list); });
          });
        });
      }
      var idx = rowsFor(null);
      var list = [{ label: T('Rows', 'पंक्तियाँ'), value: CH.indian(idx.length) }];
      var rd1 = RD(); pick(CH.profile(HD(), rd1, idx)).forEach(function (k) {
        var sum = 0, cnt = 0; idx.forEach(function (i) { var x = CH.num(rd1[i][k.n.index]); if (x === null || (k.nz && x === 0)) return; sum += x; cnt++; });
        list.push({ label: k.label, value: fmtv(k.fn === 'avg' ? (cnt ? sum / cnt : null) : sum, k.fn) });
      });
      return list;
    }).catch(function () { return []; });
  }

  // ---------------------------------------------------------------- the screen
  var insts = [];
  function disposeAll() { insts.forEach(function (i) { try { i.dispose(); } catch (e) {} }); insts = []; }
  STL.openDashboard = function () {
    if (!isBig() && !U.hasData()) { toast(T('Open a file first, or try the sample data.', 'पहले फ़ाइल खोलें, या नमूना डेटा आज़माएँ।'), 'info'); return; }
    STL.ensureECharts(function () { loadDash(); STL.boardLoad(); render(); });
  };
  function docName() { var e = $('documentName'); return e ? e.textContent.trim() : ''; }

  function findHtml() {
    var f = B.dash.findings || []; if (!f.length) return '';
    return '<div class="dash-find"><b>' + T('What the data says', 'डेटा क्या बताता है') + '</b><ul>' + f.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div>';
  }
  function filtHtml() {
    var F = dFilters();
    return F.length ? '<span class="dash-filt-l">' + T('Filtered to', 'फ़िल्टर') + '</span>' + F.map(function (f, i) { return '<span class="dash-chip">' + esc(f.name) + ' = ' + esc(f.values.join(', ')) + ' <button data-fx="' + i + '" title="' + esc(T('Remove this filter', 'यह फ़िल्टर हटाएँ')) + '">×</button></span>'; }).join('') + '<button class="tb-btn" id="dbFxAll">' + T('Clear filters', 'फ़िल्टर हटाएँ') + '</button>'
      : '<span class="dash-filt-l dash-hint">' + T('Tip: click a bar or slice to filter the whole dashboard to it.', 'सुझाव: किसी पट्टी या हिस्से पर क्लिक करके पूरे डैशबोर्ड को उसी पर सीमित करें।') + '</span>';
  }
  function render() {
    disposeAll(); var P = pins(), d = B.dash, n = P.length;
    var nm = docName();
    var html = '<div class="prj-h"><b>' + T('Dashboard', 'डैशबोर्ड') + '</b><button id="dbX" aria-label="close">×</button></div>' +
      '<div class="dash-bar">' +
        '<label class="dash-f">' + T('Columns', 'कॉलम') + ' <select id="dbCols" class="big-select"><option value="1">1</option><option value="2">2</option><option value="3">3</option></select></label>' +
        '<label class="dash-f"><input type="checkbox" id="dbKpi"> ' + T('Headline numbers', 'मुख्य संख्याएँ') + '</label>' +
        '<span class="cs-grow"></span>' +
        '<button class="tb-btn" id="dbAdd">✨ ' + T('Add suggested charts', 'सुझाए चार्ट जोड़ें') + '</button>' +
        '<button class="tb-btn" id="dbPrint">🖨 ' + T('Print', 'प्रिंट') + '</button>' +
        '<button class="tb-btn" id="dbPdf">⬇ PDF</button>' +
        '<button class="tb-btn primary" id="dbPpt">⬇ PowerPoint</button>' +
      '</div>' +
      '<div class="dash-page" id="dashPage">' +
        '<input id="dbTitle" class="dash-title" maxlength="120" placeholder="' + esc(T('Dashboard title', 'डैशबोर्ड का शीर्षक')) + '" value="' + esc(d.title || nm || '') + '">' +
        '<input id="dbSub" class="dash-sub" maxlength="160" placeholder="' + esc(T('Office, section, period…', 'कार्यालय, शाखा, अवधि…')) + '" value="' + esc(d.sub || '') + '">' +
        '<div class="dash-filt" id="dashF">' + filtHtml() + '</div>' +
        '<div class="dash-kpis" id="dashK"></div>' + findHtml() +
        (n ? '<div class="dash-grid" id="dashGrid" data-cols="' + d.cols + '" style="--cols:' + d.cols + '">' + P.map(function (p, i) {
          return '<div class="dash-card' + (p.w === 2 ? ' w2' : '') + '" data-i="' + i + '"><div class="dash-card-h"><input class="dash-ct" data-t="' + i + '" value="' + esc(titleOf(p)) + '" maxlength="120">' +
            '<span class="dash-tools"><button data-mv="-1" data-i="' + i + '" title="' + T('Move earlier', 'पहले ले जाएँ') + '"' + (i === 0 ? ' disabled' : '') + '>◀</button><button data-mv="1" data-i="' + i + '" title="' + T('Move later', 'बाद में ले जाएँ') + '"' + (i === n - 1 ? ' disabled' : '') + '>▶</button>' +
            '<button data-wd="' + i + '" title="' + T('Wide / normal', 'चौड़ा / सामान्य') + '">↔</button><button data-op="' + i + '" title="' + T('Open in the Studio', 'स्टूडियो में खोलें') + '">✎</button><button data-rm="' + i + '" title="' + T('Remove', 'हटाएँ') + '">×</button></span></div>' +
            '<div class="dash-chart" id="dc' + i + '"></div><div class="dash-cap" id="dk' + i + '"></div>' +
            '<textarea class="dash-note" data-n="' + i + '" rows="1" placeholder="' + esc(T('Add a note for this chart…', 'इस चार्ट के लिए टिप्पणी जोड़ें…')) + '">' + esc(p.note || '') + '</textarea></div>';
        }).join('') + '</div>' : '<div class="dash-empty"><div>📊</div><p>' + T('No charts yet. Open the Chart Studio, make a chart and press “Pin to board” — or let Stellura start you off.', 'अभी कोई चार्ट नहीं। चार्ट स्टूडियो में चार्ट बनाकर “बोर्ड पर लगाएँ” दबाएँ — या Stellura से शुरुआत करवाएँ।') + '</p><button class="tb-btn primary" id="dbAdd2">✨ ' + T('Add the best charts for this data', 'इस डेटा के सबसे उपयुक्त चार्ट जोड़ें') + '</button></div>') +
        '<div class="dash-foot">Stellura · ' + esc(nm) + ' · ' + today() + '</div>' +
      '</div>';
    var o = U.overlay('dashDialog', html, true); o.querySelector('.stl-box').classList.add('dash-box');
    $('dbCols').value = String(d.cols); $('dbKpi').checked = !!d.kpi;
    wire(o); draw(o);
  }

  function draw(o) {
    var P = pins(), d = B.dash;
    if (d.kpi) kpis().then(function (k) { var el = $('dashK'); if (!el) return; el.innerHTML = k.map(function (x) { return '<div class="dash-kpi"><b>' + esc(x.value) + '</b><span>' + esc(x.label) + '</span></div>'; }).join(''); }); else if ($('dashK')) $('dashK').innerHTML = '';
    P.forEach(function (p, i) {
      buildFor(p).then(function (out) {
        var el = $('dc' + i); if (!el) return;
        var inst = echarts.init(el, null, { renderer: 'canvas' }); insts.push(inst); inst.setOption(plainOption(out, false));
        $('dk' + i).textContent = capLines(p, out).slice(0, 2).join(' ');
        if (canCross(p)) inst.on('click', function (e) { toggleFilter(p, e && e.name); });
        if (window.ResizeObserver) new ResizeObserver(function () { try { inst.resize(); } catch (e) {} }).observe(el);
      }).catch(function (e) { var k = $('dk' + i); if (k) k.textContent = e.message; });
    });
  }

  function wire(o) {
    var d = B.dash, P = pins();
    function close() { disposeAll(); o.remove(); }
    $('dbX').onclick = close;
    o.querySelectorAll('[data-fx]').forEach(function (b) { b.onclick = function () { dFilters().splice(+b.dataset.fx, 1); saveDash(); render(); }; });
    if ($('dbFxAll')) $('dbFxAll').onclick = function () { B.dash.filters = []; saveDash(); render(); };
    $('dbCols').onchange = function () { d.cols = +this.value; saveDash(); render(); };
    $('dbKpi').onchange = function () { d.kpi = this.checked; saveDash(); render(); };
    $('dbTitle').oninput = function () { d.title = this.value; saveDash(); };
    $('dbSub').oninput = function () { d.sub = this.value; saveDash(); };
    var add = function () {
      var idx = isBig() ? STL.bigCharts.sample.idx : (typeof getDisplayData === 'function' ? getDisplayData() : rawData.map(function (_, i) { return i; }));
      var go = function () {
        var rec = CH.recommend(HD(), RD(), idx, 6).slice(0, 4);
        if (!rec.length) { toast(T('Not enough variety in this data to suggest charts.', 'चार्ट सुझाने के लिए इस डेटा में पर्याप्त विविधता नहीं।'), 'info'); return; }
        rec.forEach(function (r) { P.push({ type: r.type, spec: r.spec, palette: 'aurora', title: r.spec.title || r.why.en, ts: Date.now() }); });
        savePins(); render();
      };
      if (isBig() && STL.bigCharts.sample.ds !== BIG.ds) STL.bigCharts.loadSample().then(go).catch(function (e) { toast(e.message, 'error'); }); else go();
    };
    if ($('dbAdd')) $('dbAdd').onclick = add; if ($('dbAdd2')) $('dbAdd2').onclick = add;
    $('dbPpt').onclick = exportPptx; $('dbPdf').onclick = exportPdf; $('dbPrint').onclick = doPrint;
    o.querySelectorAll('[data-t]').forEach(function (e) { e.oninput = function () { P[+e.dataset.t].title = e.value; savePins(); }; });
    o.querySelectorAll('[data-n]').forEach(function (e) { e.oninput = function () { P[+e.dataset.n].note = e.value; savePins(); e.style.height = 'auto'; e.style.height = Math.min(120, e.scrollHeight) + 'px'; }; if (e.value) { e.style.height = Math.min(120, e.scrollHeight) + 'px'; } });
    o.querySelectorAll('[data-mv]').forEach(function (b) { b.onclick = function () { var i = +b.dataset.i, j = i + +b.dataset.mv; if (j < 0 || j >= P.length) return; var t = P[i]; P[i] = P[j]; P[j] = t; savePins(); render(); }; });
    o.querySelectorAll('[data-wd]').forEach(function (b) { b.onclick = function () { var p = P[+b.dataset.wd]; p.w = p.w === 2 ? 1 : 2; savePins(); render(); }; });
    o.querySelectorAll('[data-rm]').forEach(function (b) { b.onclick = function () { P.splice(+b.dataset.rm, 1); savePins(); render(); }; });
    o.querySelectorAll('[data-op]').forEach(function (b) { b.onclick = function () { var p = P[+b.dataset.op]; close(); STL.openChartStudio({ type: p.type, spec: p.spec, palette: p.palette, keepTitle: true }); }; });
  }
  function HD() { var lv = legacyFor(); return lv ? lv.H : (isBig() ? BIG.headers : headers); }
  function RD() { var lv = legacyFor(); return lv ? lv.R : (isBig() ? STL.bigCharts.sample.rows : rawData); }

  // ---------------------------------------------------------------- picture of a chart at an exact size
  // the picture is w x h pixels, but the chart is laid out `zoom` times smaller and drawn sharper, so axis text is as readable on a slide or paper as on screen
  function chartPng(out, w, h, zoom) {
    zoom = zoom || 1; var lw = Math.round(w / zoom), lh = Math.round(h / zoom);
    var div = document.createElement('div'); div.style.cssText = 'position:fixed;left:-20000px;top:0;width:' + lw + 'px;height:' + lh + 'px;background:#fff'; document.body.appendChild(div);
    var inst = echarts.init(div, null, { renderer: 'canvas', width: lw, height: lh });
    var po = plainOption(out, true);
    if (po.legend && !Array.isArray(po.legend) && po.legend.show !== false) {   // a long legend wraps onto several rows: give it the room instead of drawing over the axis labels
      var names = [].concat(po.series || []).map(function (sr) { return String(sr.name || ''); }).filter(Boolean), used = 0, rows = 1; names.forEach(function (nm) { var wd = 34 + 7.2 * nm.length; if (used + wd > lw - 40) { rows++; used = 0; } used += wd; });
      if (rows > 1) {   // small legend text first (most legends then fit on two rows), room under the plot for however many rows are left
        used = 0; var rows2 = 1; names.forEach(function (nm) { var wd = 26 + 5.6 * nm.length; if (used + wd > lw - 30) { rows2++; used = 0; } used += wd; });
        var gr = Array.isArray(po.grid) ? po.grid[0] : (po.grid = po.grid || {}); gr.bottom = Math.max(typeof gr.bottom === 'number' ? gr.bottom : 0, rows2 * 16 + 10); gr.containLabel = true;
        po.legend = Object.assign({}, po.legend, { bottom: 3, itemWidth: 10, itemHeight: 7, itemGap: 8, textStyle: Object.assign({}, po.legend.textStyle, { fontSize: 11 }) });
      }
    }
    var g0 = Array.isArray(po.grid) ? po.grid[0] : po.grid, xa = [].concat(po.xAxis || [])[0], hasLegend = po.legend && !Array.isArray(po.legend) && po.legend.show !== false;
    // the room kept under the plot for the zoom slider (not drawn in a picture) goes back to the plot; axis labels are placed inside the grid, so nothing is cut
    if (g0 && !hasLegend && xa && xa.type === 'category' && typeof g0.bottom === 'number' && g0.bottom >= 44) g0.bottom = Math.max(18, g0.bottom - 28);
    // a picture is shrunk to fit the page, so small axis text (weekday, month, group names) turns tiny: give the category labels a readable size
    [].concat(po.xAxis || [], po.yAxis || []).forEach(function (ax) {
      if (!ax || ax.show === false) return;
      var n = ax.type === 'category' && Array.isArray(ax.data) ? ax.data.length : 99, al = ax.axisLabel = Object.assign({}, ax.axisLabel);
      var want = ax.type === 'category' ? (n <= 8 ? 15 : n <= 14 ? 13 : 12) : 12;
      if (!(al.fontSize >= want)) al.fontSize = want;
      if (ax.type === 'category' && n <= 8 && ax.data.every(function (d) { return String((d && d.value !== undefined) ? d.value : d).length <= 7; })) al.rotate = 0;   // short labels (weekdays) stand upright
    });
    inst.setOption(po);
    var url = inst.getDataURL({ type: 'png', pixelRatio: zoom, backgroundColor: '#ffffff' }); inst.dispose(); div.remove(); return url;
  }
  function rowsText(out) { var n = rowsOf(out); return n ? CH.indian(n) + T(' rows', ' पंक्तियाँ') : ''; }
  function download(blob, name) { var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000); }
  function post(path, body) {
    return fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(function (r) {
      if (!r.ok) return r.json().then(function (j) { throw new Error(j.error || 'Export failed'); });
      return r.blob();
    });
  }
  // a file name from the title: only what Windows forbids is removed, Hindi stays
  STL.dashFileName = function (title, ext) { var base = String(title || '').replace(/[\\/:*?"<>|\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/[. ]+$/, '').slice(0, 80); return (base || 'dashboard') + '.' + ext; };
  function headerInfo() { var d = B.dash; return { title: d.title || docName() || T('Dashboard', 'डैशबोर्ड'), subtitle: d.sub || '' }; }

  // ---------------------------------------------------------------- PowerPoint
  // the written findings (“What the data says”) go into both files; they were written for all rows, so say so when filters are on
  function findingsOut() { var f = B.dash.findings; return Array.isArray(f) ? f.filter(function (x) { return typeof x === 'string' && x.trim(); }).slice(0, 12) : []; }
  function findingsNote() { return (B.dash.filters || []).length ? T('Written for all rows when the dashboard was built; the dashboard filters are not applied to these lines.', 'ये पंक्तियाँ डैशबोर्ड बनते समय सभी पंक्तियों के लिए लिखी गईं; डैशबोर्ड फ़िल्टर इन पर लागू नहीं।') : ''; }
  function exportPptx() {
    var P = pins(); if (!P.length) { toast(T('Pin or add a chart first.', 'पहले कोई चार्ट लगाएँ या जोड़ें।'), 'info'); return; }
    U.busy(T('Building the presentation…', 'प्रस्तुति बन रही है…'));
    Promise.all([Promise.all(P.map(buildFor)), B.dash.kpi ? kpis() : Promise.resolve([])]).then(function (r) {
      var outs = r[0], hd = headerInfo();
      return post('/api/dashboard/pptx', { title: hd.title, subtitle: hd.subtitle, date: today(), source: docName(), lang: hi() ? 'hi' : 'en', kpis: r[1], findings: findingsOut(), findingsNote: findingsNote(),
        slides: P.map(function (p, i) { return { title: titleOf(p), caption: capLines(p, outs[i]).slice(0, 3), note: p.note || '', rows: rowsText(outs[i]), image: chartPng(outs[i], 1660, 1060, 2.2) }; }) });
    }).then(function (blob) { U.busy(null); download(blob, STL.dashFileName(headerInfo().title, 'pptx')); toast(T('Presentation downloaded.', 'प्रस्तुति डाउनलोड हुई।'), 'success'); if (STL.logStep) STL.logStep('dashboard', { en: 'Dashboard exported to PowerPoint', hi: 'डैशबोर्ड PowerPoint में निर्यात' }); })
      .catch(function (e) { U.busy(null); toast(e.message, 'error'); });
  }

  // ---------------------------------------------------------------- PDF: pages are drawn here, so Devanagari is shaped by the browser
  var FONT = "'Noto Sans Devanagari','Mangal','Nirmala UI','Inter','Segoe UI',sans-serif";
  function loadImg(url) { return new Promise(function (res, rej) { var im = new Image(); im.onload = function () { res(im); }; im.onerror = function () { rej(new Error('picture')); }; im.src = url; }); }
  function wrapLines(ctx, text, maxW, maxLines) {
    var words = String(text).split(/\s+/).filter(Boolean), lines = [], cur = '';
    words.forEach(function (w) {
      var t = cur ? cur + ' ' + w : w;
      if (ctx.measureText(t).width <= maxW) { cur = t; return; }
      if (cur) lines.push(cur); cur = w;
      while (ctx.measureText(cur).width > maxW && cur.length > 1) { var k = cur.length - 1; while (k > 1 && ctx.measureText(cur.slice(0, k)).width > maxW) k--; lines.push(cur.slice(0, k)); cur = cur.slice(k); }
    });
    if (cur) lines.push(cur);
    if (lines.length > maxLines) { lines = lines.slice(0, maxLines); lines[maxLines - 1] = lines[maxLines - 1].replace(/\s*\S{0,2}$/, '') + '…'; }
    return lines;
  }
  function roundRect(ctx, x, y, w, h, r, fill, stroke) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 2; ctx.stroke(); } }

  // where every chart goes: pages of rows, charts can be one or two cells wide
  STL.dashLayout = function (items, cols, hasKpi) {
    var W = 1754, H = 1240, M = 70, GAP = 24, FOOT = 52, MIN_ROW = 430, pages = [], cellW = (W - 2 * M - GAP * (cols - 1)) / cols, maxRows = cols === 1 ? 1 : 2;
    var page = null, row = 0, col = 0, perPage = 1;
    // as many rows as fit with a comfortable chart in each (the first page also holds the title and the headline numbers)
    function newPage() {
      var first = pages.length === 0, top = first ? M + 150 + (hasKpi ? 130 : 0) : M + 70, avail = H - M - FOOT - top;
      perPage = Math.max(1, Math.min(maxRows, Math.floor((avail + GAP) / (MIN_ROW + GAP))));
      page = { first: first, top: top, rowH: Math.floor((avail - GAP * (perPage - 1)) / perPage), cards: [] }; pages.push(page); row = 0; col = 0;
    }
    newPage();
    items.forEach(function (it, i) {
      var w = Math.min(it.w === 2 ? 2 : 1, cols);
      if (col + w > cols) { row++; col = 0; }
      if (row >= perPage) newPage();
      page.cards.push({ i: i, row: row, x: Math.round(M + col * (cellW + GAP)), y: page.top + row * (page.rowH + GAP), w: Math.round(w * cellW + (w - 1) * GAP), h: page.rowH });
      col += w;
    });
    // a page that is not full (usually the last) gives its rows the free height, so those charts are not left short
    pages.forEach(function (pg) {
      var used = pg.cards.reduce(function (m, c) { return Math.max(m, c.row + 1); }, 1), avail = H - M - FOOT - pg.top;
      var h = Math.min(760, Math.floor((avail - GAP * (used - 1)) / used)); if (h <= pg.rowH) return;
      pg.rowH = h; pg.cards.forEach(function (c) { c.h = h; c.y = pg.top + c.row * (h + GAP); });
    });
    return { W: W, H: H, M: M, pages: pages };
  };

  // The planner writes one "headline" sentence (note) for a chart; the chart engine's first caption line says the same thing in other words.
  // When the note is the planner's own (not typed by the person) and the two share names / numbers, show it once.
  var STOPW = /^(total|with|that|this|from|rows|have|the|and|for|largest|highest|lowest|together|make|makes|average|share|group|groups)$/;
  function sameFact(a, b) {
    var tk = function (s) { return (String(s).toLowerCase().match(/[\w\u0900-\u097f%.,]{3,}/g) || []).map(function (w) { return w.replace(/[.,]+$/, ''); }).filter(function (w) { return !STOPW.test(w); }); }, ta = tk(a), tb = tk(b), seen = {}, n = 0;
    ta.forEach(function (w) { if (!seen[w] && tb.indexOf(w) >= 0) { seen[w] = 1; n++; } });
    return n >= 2;
  }
  function capLines(p, out) { var c = out.caption || []; return (p.note && p.noteAuto === p.note && c.length && sameFact(c[0], p.note)) ? c.slice(1) : c; }
  function pdfCaption(p, out) { return capLines(p, out).join(' ') + (p.note ? '  ✎ ' + p.note : ''); }
  function exportPdf() {
    var P = pins(); if (!P.length) { toast(T('Pin or add a chart first.', 'पहले कोई चार्ट लगाएँ या जोड़ें।'), 'info'); return; }
    U.busy(T('Building the PDF…', 'PDF बन रहा है…'));
    var d = B.dash, hd = headerInfo();
    var fonts = Promise.all(['700 30px "Noto Sans Devanagari"', '400 22px "Noto Sans Devanagari"', '700 30px Inter', '400 22px Inter'].map(function (f) { return document.fonts && document.fonts.load ? document.fonts.load(f, 'अaA1').catch(function () {}) : null; }));
    Promise.all([Promise.all(P.map(buildFor)), d.kpi ? kpis() : Promise.resolve([]), fonts]).then(function (r) {
      var outs = r[0], k = r[1], L = STL.dashLayout(P, d.cols, k.length > 0), jobs = [];
      var mc = document.createElement('canvas').getContext('2d'); mc.font = '400 20px ' + FONT;
      L.pages.forEach(function (pg) { pg.cards.forEach(function (c) {
        // the whole reading and note go under the chart: the chart gives up height for them (never below a readable size) instead of the text being cut off
        var cap = pdfCaption(P[c.i], outs[c.i]), want = wrapLines(mc, cap, c.w - 32, 12), maxLn = Math.max(3, Math.floor((c.h - 58 - 14 - 250 - 14) / 27));
        c.capLines = want.length > maxLn ? wrapLines(mc, cap, c.w - 32, maxLn) : want;
        var capH = Math.max(92, c.capLines.length * 27 + 18), chartH = c.h - 58 - capH - 14, chartW = c.w - 32; jobs.push(loadImg(chartPng(outs[c.i], chartW, Math.max(120, chartH), chartH < 340 ? 1.1 : 1.45)).then(function (im) { c.img = im; c.cw = chartW; c.ch = Math.max(120, chartH); })); }); });
      return Promise.all(jobs).then(function () { return { outs: outs, k: k, L: L }; });
    }).then(function (s) {
      var L = s.L, pages = [], fo = findingsOut(), nPages = L.pages.length + (fo.length ? 1 : 0);
      L.pages.forEach(function (pg, pn) {
        var cv = document.createElement('canvas'); cv.width = L.W; cv.height = L.H; var ctx = cv.getContext('2d');
        ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, L.W, L.H); ctx.fillStyle = '#6d5bd0'; ctx.fillRect(0, 0, L.W, 14);
        ctx.textBaseline = 'alphabetic';
        if (pg.first) {
          ctx.fillStyle = '#1e1b4b'; ctx.font = '700 48px ' + FONT; var tl = wrapLines(ctx, hd.title, L.W - 2 * L.M, 1); ctx.fillText(tl[0] || '', L.M, L.M + 56);
          ctx.fillStyle = '#64748b'; ctx.font = '400 26px ' + FONT; ctx.fillText(((hd.subtitle ? hd.subtitle + '  ·  ' : '') + today()), L.M, L.M + 104);
          if (s.k.length) { var kw = (L.W - 2 * L.M - 20 * 3) / 4; s.k.slice(0, 4).forEach(function (kp, i) { var x = L.M + i * (kw + 20), y = L.M + 140; roundRect(ctx, x, y, kw, 108, 16, '#f6f5fd', '#e2e8f0'); ctx.fillStyle = '#6d5bd0'; ctx.font = '700 40px ' + FONT; ctx.fillText(wrapLines(ctx, kp.value, kw - 28, 1)[0], x + 18, y + 54); ctx.fillStyle = '#64748b'; ctx.font = '400 21px ' + FONT; ctx.fillText(wrapLines(ctx, kp.label, kw - 28, 1)[0], x + 18, y + 90); }); }
        } else { ctx.fillStyle = '#1e1b4b'; ctx.font = '700 28px ' + FONT; ctx.fillText(wrapLines(ctx, hd.title, L.W - 2 * L.M - 200, 1)[0] || '', L.M, L.M + 38); ctx.fillStyle = '#e2e8f0'; ctx.fillRect(L.M, L.M + 52, L.W - 2 * L.M, 2); }
        pg.cards.forEach(function (c) {
          var p = P[c.i], out = s.outs[c.i];
          roundRect(ctx, c.x, c.y, c.w, c.h, 16, '#ffffff', '#e2e8f0');
          ctx.fillStyle = '#1e1b4b'; ctx.font = '700 25px ' + FONT; ctx.fillText(wrapLines(ctx, titleOf(p), c.w - 32, 1)[0] || '', c.x + 16, c.y + 38);
          ctx.drawImage(c.img, c.x + 16, c.y + 52, c.cw, c.ch);
          ctx.fillStyle = '#475569'; ctx.font = '400 20px ' + FONT;
          var lines = c.capLines;
          lines.forEach(function (ln, i) { ctx.fillText(ln, c.x + 16, c.y + 52 + c.ch + 30 + i * 27); });
        });
        ctx.fillStyle = '#94a3b8'; ctx.font = '400 18px ' + FONT; ctx.fillText('Stellura  ·  ' + docName() + '  ·  ' + today(), L.M, L.H - 30);
        var pn1 = (pn + 1) + ' / ' + nPages; ctx.fillText(pn1, L.W - L.M - ctx.measureText(pn1).width, L.H - 30);
        pages.push(cv.toDataURL('image/png'));
      });
      if (fo.length) {
        var cv2 = document.createElement('canvas'); cv2.width = L.W; cv2.height = L.H; var c2 = cv2.getContext('2d');
        c2.fillStyle = '#ffffff'; c2.fillRect(0, 0, L.W, L.H); c2.fillStyle = '#6d5bd0'; c2.fillRect(0, 0, L.W, 14); c2.textBaseline = 'alphabetic';
        c2.fillStyle = '#1e1b4b'; c2.font = '700 28px ' + FONT; c2.fillText(wrapLines(c2, hd.title, L.W - 2 * L.M - 200, 1)[0] || '', L.M, L.M + 38); c2.fillStyle = '#e2e8f0'; c2.fillRect(L.M, L.M + 52, L.W - 2 * L.M, 2);
        c2.fillStyle = '#6d5bd0'; c2.font = '700 34px ' + FONT; c2.fillText(T('What the data says', 'डेटा क्या बताता है'), L.M, L.M + 112);
        var y2 = L.M + 164; c2.font = '400 24px ' + FONT;
        fo.forEach(function (ft) { var lines = wrapLines(c2, ft, L.W - 2 * L.M - 40, 4); if (y2 + lines.length * 33 > L.H - 90) return; c2.fillStyle = '#6d5bd0'; c2.fillText('•', L.M, y2); c2.fillStyle = '#1e293b'; lines.forEach(function (ln, i) { c2.fillText(ln, L.M + 30, y2 + i * 33); }); y2 += lines.length * 33 + 16; });
        var fn2 = findingsNote(); if (fn2) { c2.fillStyle = '#64748b'; c2.font = '400 20px ' + FONT; wrapLines(c2, fn2, L.W - 2 * L.M, 2).forEach(function (ln, i) { c2.fillText(ln, L.M, L.H - 70 + i * 26); }); }
        c2.fillStyle = '#94a3b8'; c2.font = '400 18px ' + FONT; c2.fillText('Stellura  ·  ' + docName() + '  ·  ' + today(), L.M, L.H - 30); var pn2 = nPages + ' / ' + nPages; c2.fillText(pn2, L.W - L.M - c2.measureText(pn2).width, L.H - 30);
        pages.push(cv2.toDataURL('image/png'));
      }
      return post('/api/dashboard/pdf', { title: hd.title, pages: pages });
    }).then(function (blob) { U.busy(null); download(blob, STL.dashFileName(headerInfo().title, 'pdf')); toast(T('PDF downloaded.', 'PDF डाउनलोड हुआ।'), 'success'); if (STL.logStep) STL.logStep('dashboard', { en: 'Dashboard exported to PDF', hi: 'डैशबोर्ड PDF में निर्यात' }); })
      .catch(function (e) { U.busy(null); toast(e.message, 'error'); });
  }

  function doPrint() {
    document.body.classList.add('dash-printing'); insts.forEach(function (i) { try { i.resize(); } catch (e) {} });
    setTimeout(function () { try { window.print(); } finally { document.body.classList.remove('dash-printing'); } }, 200);
  }

  // ---------------------------------------------------------------- doors in
  (STL.actions || []).push({ en: 'Dashboard from pinned charts (PowerPoint / PDF)', hi: 'पिन किए चार्ट का डैशबोर्ड (PowerPoint / PDF)', kw: 'dashboard report ppt pptx powerpoint pdf print slides presentation pinned charts', run: function () { STL.openDashboard(); }, group: 'Charts' });

  // ---------------------------------------------------------------- what the chat (and any other tool) can do with the dashboard
  function open() { return !!$('dashDialog'); }
  function again() { if (open()) { STL.ensureECharts(function () { render(); }); } }
  STL.dashboard = {
    isOpen: open,
    open: function () { STL.openDashboard(); },
    count: function () { return pins().length; },
    titles: function () { return pins().map(titleOf); },
    add: function (pin) { loadDash(); pins().push(Object.assign({ palette: 'aurora', ts: Date.now() }, pin)); savePins(); again(); return pins().length; },
    remove: function (i) { var P = pins(); if (i < 0 || i >= P.length) return null; var t = titleOf(P[i]); P.splice(i, 1); savePins(); again(); return t; },
    clear: function () { var n = pins().length; B.pins.length = 0; savePins(); again(); return n; },
    set: function (o) { loadDash(); ['title', 'sub', 'cols', 'kpi'].forEach(function (k) { if (o[k] !== undefined) B.dash[k] = o[k]; }); saveDash(); again(); },
    get: function () { loadDash(); return B.dash; },
    filters: function () { return dFilters().slice(); },
    setFilter: function (col, name, values) { var F = dFilters(), at = F.findIndex(function (f) { return f.col === col; }); if (!values || !values.length) { if (at >= 0) F.splice(at, 1); } else if (at >= 0) F[at] = { col: col, name: name, values: values }; else F.push({ col: col, name: name, values: values }); saveDash(); again(); },
    clearFilters: function () { loadDash(); var n = B.dash.filters.length; B.dash.filters = []; saveDash(); again(); return n; },
    suggest: function () {
      var idx = isBig() ? STL.bigCharts.sample.idx : (typeof getDisplayData === 'function' ? getDisplayData() : rawData.map(function (_, i) { return i; }));
      var go = function () { var rec = CH.recommend(HD(), RD(), idx, 6).slice(0, 4); rec.forEach(function (r) { pins().push({ type: r.type, spec: r.spec, palette: 'aurora', title: r.spec.title || r.why.en, ts: Date.now() }); }); savePins(); again(); return rec.length; };
      return isBig() && STL.bigCharts.sample.ds !== BIG.ds ? STL.bigCharts.loadSample().then(go) : Promise.resolve(go());
    },
    canCross: canCross,
    capLines: capLines,
    png: chartPng,
    build: buildFor,
    pin: function (i) { return pins()[i]; },
    update: function (i, patch) { var p = pins()[i]; if (!p) return false; Object.keys(patch).forEach(function (k) { p[k] = patch[k]; }); savePins(); again(); return true; },
    tiles: function () { loadDash(); return B.dash.tiles.slice(); },
    tileValues: function () { return kpis(); },
    setTiles: function (a) { loadDash(); B.dash.tiles = a || []; saveDash(); again(); },
    addTile: function (t) { loadDash(); B.dash.tiles.push(t); saveDash(); again(); return B.dash.tiles.length; },
    removeTile: function (i) { loadDash(); var t = B.dash.tiles.splice(i, 1)[0]; saveDash(); again(); return t ? t.label : null; },
    findings: function () { loadDash(); return B.dash.findings.slice(); },
    setFindings: function (a) { loadDash(); B.dash.findings = a || []; saveDash(); again(); }
  };
})();
