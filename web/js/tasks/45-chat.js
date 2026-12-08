// =====================================================================
//  CHAT WITH YOUR DATA  /  डेटा से बातचीत
//  A side panel with a conversation. Each question (English, Hindi, or Hinglish typed in English letters)
//  is understood by rules (STL.hindi.hinglish -> STL.ask.parse); the answer is COMPUTED by the app from the rows
//  (in the browser, or by the engine over every row of a large file) and shown as a card: the number, a chart,
//  a table, what was used, and a Download menu. Follow-ups use the last question ("only Jaipur", "as a pie").
//  Nothing leaves the computer. When the rules cannot read a question, the optional local AI model may be asked
//  to read it into a plan (STL.chat.ai); the model never produces a number.
// =====================================================================
(function (root) {
  'use strict';
  var STL = root.STL;
  if (!root.document || !STL.ui || !STL.ask || !STL.hindi) return;
  var U = STL.ui, T = U.T, esc = U.esc, A = STL.ask, HI = STL.hindi;
  function $(id) { return document.getElementById(id); }
  function CH() { return STL.charts; }
  function fmt(n, d) { return CH().indian(Math.round(n * Math.pow(10, d || 0)) / Math.pow(10, d || 0), d || 0); }
  function num2(x) { return x === null || x === undefined || !isFinite(x) ? '–' : fmt(x, Math.abs(x) < 100 ? 2 : 0); }
  function isHi() { return T('0', '1') === '1'; }
  function big() { return !!(root.BIG && BIG.active && BIG.ds); }
  var C = STL.chat = { msgs: [], last: null, ctx: null, charts: [] };

  // ------------------------------------------------------------ what the open file holds (rebuilt when the file changes)
  function sig() { return big() ? 'B' + BIG.ds : 'S' + (typeof headers !== 'undefined' ? headers.join('\u0001') : '') + '|' + (typeof rawData !== 'undefined' ? rawData.length : 0); }
  // ---- old Hindi fonts: columns typed in Kruti Dev / DevLys are read as Unicode Hindi (a shadow copy; the table itself is not changed)
  var EN_HDR = /^(s\.?\s*no\.?|sr\.?\s*no\.?|sl\.?\s*no\.?|id|no\.?|date|name|code|amount|total|status|remarks?)$/i;
  function legacyView(H, R) {
    var L = STL.legacy; if (!L || !H || !R) return null;
    // columns added later in Unicode ("आयु समूह") do not stop the old-font headers from being read
    var cols = L.columns(H, R), named = H.map(String).filter(function (h) { return h && !/^[\d\s._-]*$/.test(h); }), plain = named.filter(function (h) { return !/[ऀ-ॿ]/.test(h); });
    var hdr = plain.length >= 2 && plain.length > named.length / 2 && L.textLooks(plain);
    if (!cols.length && !hdr) return null;
    var memo = {}, conv = function (v) { if (memo[v] === undefined) memo[v] = L.toUnicode(v); return memo[v]; };
    var H2 = H.map(function (h) { h = String(h == null ? '' : h); return !hdr || /[ऀ-ॿ]/.test(h) || EN_HDR.test(h.trim()) || /^[\d\s._-]*$/.test(h) ? h : h.split('_').map(function (x) { return x ? conv(x) : x; }).join('_'); });
    var R2 = R.map(function (r) { var x = r.slice(); cols.forEach(function (c) { var v = x[c]; if (typeof v === 'string' && v.trim() && !/[ऀ-ॿ]/.test(v) && !/^[\d\s.,:/-]+$/.test(v)) x[c] = conv(v); }); return x; });
    return { H: H2, R: R2, cols: cols, hdr: hdr, conv: conv };
  }
  C.legacyView = legacyView;
  // Large File mode: the engine holds the old-font text, so the exact values it returns are read as Unicode (and remembered, to ask the engine in its own spelling)
  function legacyValues(lv, V) {
    lv.back = {}; var out = {};
    Object.keys(V || {}).forEach(function (k) { var v = V[k]; if (!v || !v.values || lv.cols.indexOf(+k) < 0) { out[k] = v; return; }
      var b = lv.back[k] = {}; out[k] = Object.assign({}, v, { values: v.values.map(function (x) { var raw = String(x[0]), u = (raw.trim() && !/[ऀ-ॿ]/.test(raw) && !/^[\d\s.,:/-]+$/.test(raw)) ? lv.conv(raw) : raw; b[u] = raw; return [u].concat(x.slice(1)); }) }); });
    return out;
  }
  function rawConds(ctx, conds) {
    var bk = ctx.big && ctx.legacy && ctx.legacy.back; if (!bk) return conds;
    return (conds || []).map(function (c) { var m = bk[c.col]; if (!m) return c; var f = function (v) { return m[v] !== undefined ? m[v] : v; };
      return c.op === 'in' ? Object.assign({}, c, { values: c.values.map(f) }) : (c.value !== undefined ? Object.assign({}, c, { value: f(c.value) }) : c); });
  }
  // the table as the chat reads it right now (used again when an instruction is carried out)
  function liveView(cat) { var lv = !big() && typeof rawData !== 'undefined' ? legacyView(headers, rawData) : null; return lv ? { H: lv.H, R: lv.R, cat: cat, legacyCols: lv.cols } : { H: headers, R: rawData, cat: cat }; }
  // turn the file itself into Unicode (one Undo step)
  C.convertLegacy = function () {
    var lv = legacyView(headers, rawData); if (!lv) return 0;
    try { pushUndo(); } catch (e) { /* undo is optional */ }
    var n = 0; rawData.forEach(function (r, ri) { lv.cols.forEach(function (c) { if (r[c] !== lv.R[ri][c]) { r[c] = lv.R[ri][c]; n++; } }); });
    if (lv.hdr) lv.H.forEach(function (h, i) { if (headers[i] !== h) { headers[i] = h; n++; } });
    try { showTable(); } catch (e) { try { renderTable(); } catch (e2) { /* table */ } }
    try { autoSave(); } catch (e) { /* storage */ }
    C.ctx = null; return n;
  };
  function context() {
    if (C.ctx && C.ctx.sig === sig()) return Promise.resolve(C.ctx);
    if (!big() && !U.hasData()) return Promise.reject(new Error(T('Open a file first — then ask me anything about it.', 'पहले फ़ाइल खोलें — फिर उसके बारे में कुछ भी पूछें।')));
    var make = function (H, R, lv) {
      var cat = A.catalog(H, R), fin = function () { C.ctx = { sig: sig(), H: H, R: R, big: big(), cat: cat, dict: HI.fileDict(H, cat), legacy: lv || null }; if (C.typer) C.typer.setDict(C.ctx.dict); C.last = null; C.lastAgent = null; return C.ctx; };
      if (!big()) return Promise.resolve(fin());
      var ids = cat.filter(function (c) { return c.catOk && c.p.distinct >= 2; }).map(function (c) { return c.i; }).slice(0, 60);
      return STL.bigCharts.values(ids, 1501).then(function (V) { A.refine(cat, lv ? legacyValues(lv, V) : V, BIG.total); return fin(); }).catch(fin);
    };
    if (big()) {
      var go = function () { var S = STL.bigCharts.sample.rows, lv = legacyView(BIG.headers, S); return make(lv ? lv.H : BIG.headers, lv ? lv.R : S, lv); };
      return STL.bigCharts.sample.ds !== BIG.ds ? STL.bigCharts.loadSample().then(go) : go();
    }
    var lv = legacyView(headers, rawData);
    return make(lv ? lv.H : headers, lv ? lv.R : rawData, lv);
  }

  // ------------------------------------------------------------ understanding: rules first (Hinglish -> parser words), with the last question for follow-ups
  var FOLLOW = /^\s*(and|aur|ab|sirf|only|just|what about|how about|for|usme|usmein|unme|unmein|isme|ismein|inme|inmein|phir|fir)\b|^\s*(केवल|सिर्फ़|सिर्फ|अब|और|इसमें|उसमें|इनमें|उनमें|फिर)/i;
  var AS_TYPE = [[/\b100 ?%|\bpercent(age)? stacked\b/i, 'percentColumn'], [/\bstack(ed)?\b|स्टैक/i, 'stackedColumn'], [/\bheat ?map\b|हीटमैप/i, 'heatmap'], [/\b(donut|doughnut)\b|डोनट/i, 'donut'], [/\barea\s+(chart|graph|plot)\b|\bas\s+(an?\s+)?area\b|एरिया चार्ट/i, 'area'],
    [/\b(pie|gol|पाई)\b|पाई चार्ट|गोल/i, 'pie'], [/\b(line|rekha)\b|रेखा/i, 'line'], [/\b(bar|horizontal|pattी)\b|पट्टी/i, 'bar'], [/\b(column|khamba|vertical)\b|स्तंभ/i, 'column'], [/\btreemap\b/i, 'treemap'], [/\b(table|talika|list|soochi|suchi)\b|तालिका|सूची/i, 'table']];
  function wantType(q) {
    var m = /\b(100\s*%\s*stacked|percent(?:age)?\s+stacked|stacked|bar|column|pie|donut|doughnut|line|area|heat\s*map|treemap)\s+(?:chart|graph|plot|diagram)\b/i.exec(q);   // "pie chart of area by season": the word before "chart" is the type, whatever the columns are called
    if (m) { var w = m[1].replace(/\s+/g, ' '); for (var j = 0; j < AS_TYPE.length; j++) if (AS_TYPE[j][0].test(w + ' chart')) return AS_TYPE[j][1]; }
    for (var i = 0; i < AS_TYPE.length; i++) if (AS_TYPE[i][0].test(q)) return AS_TYPE[i][1]; return null; }
  // "make a bar chart of …", "draw a pie of …", "… ka chart banao": the drawing words are taken out before the question is read (the type is kept)
  var CHART_CMD = /\b(?:please\s+)?(?:make|draw|create|plot|show|give|build|prepare|generate|banao|bana\s+do|dikhao)?\s*(?:me\s+)?(?:an?\s+|the\s+)?(?:100\s*%\s*|horizontal\s+|vertical\s+|grouped\s+|percent(?:age)?\s+)?(?:stacked\s+)?(?:bar|column|pie|donut|doughnut|line|area|heat\s*map|treemap|stacked)?\s*(?:chart|graph|plot|diagram|grafh)\b\s*(?:of|for|showing|with|on)?|(?:का|की|के)?\s*(?:बार|स्तंभ|पाई|रेखा|लाइन)?\s*(?:चार्ट|ग्राफ़|ग्राफ)\s*(?:बनाओ|बनाएँ|बनाइए|दिखाओ|दिखाएँ)?/gi;
  C.stripChart = function (q) { var t = String(q || '').replace(CHART_CMD, ' ').replace(/\s+/g, ' ').trim(); return t.length >= 3 ? t : String(q || ''); };
  C.understand = function (q, ctx) {
    var said = String(q || '').trim(), raw = C.stripChart(said), roman = /[a-z]/i.test(raw), hasDeva = /[ऀ-ॿ]/.test(raw);
    var nq = raw, read = null;
    if (roman && (HI.isHinglish(raw) || ctx.dict.size)) { var h = HI.hinglish(raw, ctx.H, ctx.cat); if (h.changed) { nq = h.q; read = h; } }
    // “employees other than Jaipur”: a row noun with an exclusion and no question word is a count
    if (/^\s*(?:the\s+)?(?:employees?|staff|people|persons?|workers?)\b/i.test(nq) && /\b(?:other\s+than|except|excluding|apart\s+from|besides|not\s+in|not\s+from|without)\b/i.test(nq) && !/\b(how\s+many|number\s+of|count|total|average|median|list|show|name|names)\b/i.test(nq)) nq = 'how many ' + nq;
    if (/\b(total|average|median)\b/.test(nq)) nq = nq.replace(/\bhow many\b/g, ' ').replace(/\s+/g, ' ').trim();
    var res = A.parse(nq, ctx.H, ctx.R, ctx.cat);
    if (nq !== raw && (!res.intent || res.intent === 'none' || res.conf < 0.6)) { var r0 = A.parse(raw, ctx.H, ctx.R, ctx.cat); if (r0.conf > res.conf) { res = r0; nq = raw; read = null; } }
    var follow = false, onlyType = wantType(said);
    if (C.last) {
      var shortQ = A.words(said).filter(function (w) { return !/^(show|it|this|that|me|as|a|an|the|in|please|instead|now|make|draw|chart|graph|ise|ise|isko|ko|mein|me|banao|dikhao|इसे|को|में|बनाओ|दिखाओ)$/.test(w); }).length <= 4, noCols = !(res.cols && res.cols.length) || (res.vals && res.vals.length && res.cols.length === res.vals.length);
      // "as a pie" / "पाई चार्ट में दिखाओ": the same answer, drawn another way
      if (onlyType && noCols && shortQ && ['count_by', 'agg_by', 'top', 'trend', 'cross'].indexOf(C.last.res.intent) >= 0) return { res: C.last.res, nq: C.last.nq, read: read, follow: true, type: onlyType, base: C.last };
      var adds = (res.vals && res.vals.length) || (res.cols && res.cols.length);
      if (onlyType && noCols && shortQ) return { res: { intent: 'none', conf: 0, say: T('That answer is not a chart. Ask for a figure by group, for example “… by …”, and then ask for a pie or a table.', 'वह उत्तर चार्ट नहीं है। किसी समूह के अनुसार आँकड़ा पूछें, जैसे “… के अनुसार …”, फिर पाई या तालिका माँगें।') }, nq: raw, read: read, follow: false, type: null };
      var ownQ = (res.intent === 'count' && res.conf >= 0.8 && !FOLLOW.test(raw)) || (/^\s*(?:the\s+)?(?:employees?|staff|people|persons?|workers?|karmachari\w*|कर्मचारी)\b/i.test(raw) && !FOLLOW.test(raw));              // "जोधपुर में स्वीकृत आवेदन" is a question of its own
      if ((FOLLOW.test(raw) && adds) || (!ownQ && shortQ && res.vals && res.vals.length && (res.intent === 'none' || res.conf < 0.6 || noCols))) {
        // the new question names another value of a column the old one had (Jaipur → Kota): the old value is dropped, not kept beside the new one
        var oldQ = C.last.nq; (res.vals || []).forEach(function (nv) { ((C.last.res && C.last.res.vals) || []).forEach(function (ov) { if (ov.col === nv.col && String(ov.value).toLowerCase() !== String(nv.value).toLowerCase()) oldQ = oldQ.replace(new RegExp('(^|[^\\w])' + String(ov.value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![\\w])', 'ig'), '$1 '); }); });
        var r2 = A.parse(oldQ + ' ' + nq, ctx.H, ctx.R, ctx.cat);
        if (r2.conf >= 0.6 && r2.intent !== 'none') { res = r2; nq = oldQ + ' ' + nq; follow = true; }
      }
    }
    return { res: res, nq: nq, read: read, follow: follow, type: onlyType };
  };

  // ------------------------------------------------------------ computing (never by a model)
  function rowsWhere(R, conds) {
    var C2 = CH();
    return R.map(function (_, i) { return i; }).filter(function (i) { var r = R[i]; return (conds || []).every(function (c) {
      var v = String(r[c.col] == null ? '' : r[c.col]); if (c.op === 'eqcol') { var a1 = C2.num(r[c.col]), b1 = C2.num(r[c.col2]); return a1 !== null && b1 !== null && a1 === b1; }
      if (c.op === 'neq') return v.trim().toLowerCase() !== String(c.value).trim().toLowerCase(); if (c.op === 'in') return c.values.indexOf(v.trim()) >= 0;
      if (c.op === 'empty') return v.trim() === ''; if (c.op === 'years') { var ms = C2.dateMs(r[c.col]); if (ms === null) return false; var yy = new Date(ms).getUTCFullYear(); return (c.value == null || yy >= c.value) && (c.value2 == null || yy <= c.value2); } if (c.op === 'word') return v.toLowerCase().replace(/[^a-z0-9ऀ-ॿ']+/g, ' ').split(' ').indexOf(c.value) >= 0; if (c.op === 'contains') return v.toLowerCase().indexOf(c.value) >= 0; return v.trim() === String(c.value).trim();
    }); });
  }
  function reduce(v, fn) { if (!v.length) return null; if (fn === 'max') return v.reduce(function (a, b) { return b > a ? b : a; }, v[0]); if (fn === 'min') return v.reduce(function (a, b) { return b < a ? b : a; }, v[0]); if (fn === 'sum') return v.reduce(function (a, b) { return a + b; }, 0); if (fn === 'median') { var s = v.slice().sort(function (a, b) { return a - b; }); return (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2; } return v.reduce(function (a, b) { return a + b; }, 0) / v.length; }
  function fnWord(fn) { return fn === 'max' ? T('Highest', 'सबसे ज़्यादा') : fn === 'min' ? T('Lowest', 'सबसे कम') : fn === 'sum' ? T('Total', 'कुल') : fn === 'median' ? T('Median', 'माध्यिका') : fn === 'count' ? T('Rows', 'पंक्तियाँ') : fn === 'pct' ? T('Share', 'हिस्सा') : T('Average', 'औसत'); }
  function condText(ctx, conds) { return (conds || []).map(function (c) { return '“' + ctx.H[c.col] + '” ' + (c.op === 'neq' ? '≠ “' + c.value + '”' : c.op === 'years' ? T('in the years ', 'वर्षों में ') + (c.value == null ? '…' : c.value) + '–' + (c.value2 == null ? '…' : c.value2) : c.op === 'in' ? T('is one of ', 'इनमें से: ') + c.values.map(function (v) { return '“' + v + '”'; }).join(', ') : '= “' + c.value + '”'); }).join(T(' and ', ' और ')); }
  function bigFilter(c) { return c.op === 'in' ? { col: c.col, op: 'iin', value: c.values } : { col: c.col, op: 'ieq', value: c.value }; }   // (conditions are put in the file's own spelling first: rawConds)

  function scalar(ctx, I) {
    if (I.intent === 'share') {
      var cnt = function (cs) { return ctx.big ? STL.bigCharts.scalar(-1, 'count', rawConds(ctx, cs)).then(function (r) { return r.n; }) : Promise.resolve(rowsWhere(ctx.R, cs).length); };
      return Promise.all([cnt(I.conds), cnt(I.base || [])]).then(function (a) { return { value: a[1] ? a[0] / a[1] * 100 : null, part: a[0], n: a[1], total: ctx.big ? BIG.total : ctx.R.length, conds: I.base || [] }; });
    }
    var conds = (I.conds || []).filter(function (c) { return c.col !== I.y || I.intent === 'count'; });
    if (ctx.big) {
      return STL.bigCharts.scalar(I.intent === 'count' ? -1 : I.y, I.intent === 'count' ? 'count' : (I.intent === 'distinct' ? 'distinct' : I.fn), rawConds(ctx, conds)).then(function (r) {
        return { value: I.intent === 'count' ? r.n : r.value, n: r.n, total: r.total, conds: conds };
      });
    }
    var idx = rowsWhere(ctx.R, conds), C2 = CH();
    if (I.intent === 'count') return Promise.resolve({ value: idx.length, n: idx.length, total: ctx.R.length, conds: conds });
    if (I.intent === 'distinct') { var seen = {}, k = 0, filled = 0; idx.forEach(function (i) { var v = String(ctx.R[i][I.y] == null ? '' : ctx.R[i][I.y]).trim(); if (v === '') return; filled++; if (!seen[v]) { seen[v] = 1; k++; } }); return Promise.resolve({ value: k, n: filled, total: ctx.R.length, conds: conds }); }
    var v = []; idx.forEach(function (i) { var x = C2.num(ctx.R[i][I.y]); if (x !== null) v.push(x); });
    return Promise.resolve({ value: reduce(v, I.fn), n: v.length, total: ctx.R.length, conds: conds });
  }
  function chartSpec(I) {
    var yc = I.y >= 0 && I.fn !== 'count' ? { col: I.y, fn: I.fn } : { col: -1, fn: 'count' };
    if (I.intent === 'count_by') return { type: I._bands ? 'column' : 'bar', spec: Object.assign({ x: I.x, ys: [{ col: -1, fn: 'count' }], sort: I.sort === 'asc' ? 'asc' : I.sort === 'natural' ? 'natural' : 'desc', topN: I.topN || 0 }, I._bands ? { bands: I._bands.n, _bands: I._bands, sort: 'label' } : {}) };
    if (I.intent === 'trend') return { type: I.grain === 'hour' || I.grain === 'weekday' ? 'column' : 'line', spec: { x: I.x, ys: [yc], g: I.g >= 0 ? I.g : undefined, time: C.ctx.cat[I.x] && C.ctx.cat[I.x].date ? (I.grain || 'month') : undefined, sort: 'label', labelOrder: I.grain === 'weekday' ? 'weekday' : undefined } };
    if (I.intent === 'cross') return { type: 'stackedColumn', spec: { x: I.x, g: I.g, ys: [yc], sort: 'desc', maxGroups: 10, topN: I.topN || 0 } };
    if (I.intent === 'corr') return { type: 'scatter', spec: { xnum: I.x, ynum: I.y, trend: true } };
    if (I.intent === 'dist') return { type: 'histogram', spec: { xnum: I.x } };
    return { type: 'column', spec: { x: I.x, ys: [I.yCat ? { col: I.y, fn: 'pct', op: '=', value: I.yCat.value } : { col: I.y, fn: I.fn }], sort: I.sort === 'asc' ? 'asc' : I.sort === 'natural' ? 'natural' : 'desc', topN: I.topN || (I.intent === 'top' ? 12 : 0), minRows: I.fn === 'avg' || I.yCat ? 20 : 0 } };
  }
  function grouped(ctx, I, type) {
    var cs = chartSpec(I), conds = (I.extraConds || []).concat(I.gvals ? [{ col: I.g, op: 'in', values: I.gvals }] : []), env = { hi: isHi(), legacy: ctx.big && ctx.legacy ? ctx.legacy : null };
    type = type && type !== 'table' ? type : cs.type;
    if (I.intent === 'cross' && ['pie', 'donut', 'treemap', 'line', 'area'].indexOf(type) >= 0) type = cs.type;   // two groupings need columns or a heat map
    if (I.intent !== 'cross' && I.intent !== 'trend' && ['stackedColumn', 'percentColumn', 'heatmap'].indexOf(type) >= 0) type = cs.type;
    if (I.intent === 'trend' && ['line', 'area', 'column', 'bar', 'stackedColumn'].indexOf(type) < 0) type = cs.type;
    if (ctx.big) {
      var spec = Object.assign({}, cs.spec, { _filters: rawConds(ctx, conds).map(bigFilter) });
      return STL.bigCharts.build(type, spec, env).then(function (out) {
        out.type = type; out.spec = spec; out.n = out.data ? out.data.rowsUsed : null; out.conds = conds;
        if (out.data && out.data.cats) return out;
        return STL.bigCharts.build(cs.type, spec, env).then(function (t2) { out.data = t2.data; if (out.n == null && t2.data) out.n = t2.data.rowsUsed; return out; });
      });
    }
    var idx = rowsWhere(ctx.R, conds);
    return Promise.resolve().then(function () {
      var out = CH().build(type, cs.spec, ctx.H, ctx.R, idx, env); out.type = type; out.spec = cs.spec; out.n = idx.length; out.conds = conds;
      if (!(out.data && out.data.cats)) { var t2 = CH().build(cs.type, cs.spec, ctx.H, ctx.R, idx, env); out.data = t2.data; }      // a heat map has no groups list: the table uses the columns version
      return out;
    });
  }

  // ------------------------------------------------------------ the panel
  var CSS = '#chatPanel{position:fixed;top:0;right:0;bottom:0;width:min(var(--chat-w,420px),100vw);z-index:9000;background:var(--card-bg,#fff);color:var(--text-primary,#0f172a);border-left:1px solid var(--border,#e2e8f0);box-shadow:-12px 0 32px rgba(15,23,42,.16);display:flex;flex-direction:column;font-size:14px}' +
    '#chatPanel .ch-head{display:flex;align-items:center;gap:8px;padding:12px 14px;border-bottom:1px solid var(--border,#e2e8f0);background:linear-gradient(135deg,#6d5bd0,#14a38b);color:#fff}' +
    '#chatPanel .ch-head b{font-size:15px;flex:1}#chatPanel .ch-head button{background:rgba(255,255,255,.18);color:#fff;border:0;border-radius:8px;padding:5px 9px;cursor:pointer;font-size:13px}' +
    '#chatGrip{position:absolute;left:-5px;top:0;bottom:0;width:11px;cursor:ew-resize;z-index:2;touch-action:none;background:transparent}#chatGrip::after{content:"";position:absolute;left:4px;top:50%;width:3px;height:44px;margin-top:-22px;border-radius:2px;background:var(--border,#cbd5e1);opacity:.9}#chatGrip:hover::after,#chatGrip:focus-visible::after,body.chat-resizing #chatGrip::after{background:#6d5bd0}#chatGrip:focus-visible{outline:2px solid #6d5bd0;outline-offset:-2px}' +
    'body.chat-docked{margin-right:var(--chat-w,420px)}body.chat-docked #app{width:auto}body.chat-docked .document-meta{display:none}body.chat-resizing{user-select:none;cursor:ew-resize}body.chat-resizing iframe{pointer-events:none}' +
    '#chatPanel.min{top:auto;left:auto;right:18px;bottom:18px;width:min(320px,calc(100vw - 36px))!important;height:auto;border:1px solid var(--border,#e2e8f0);border-radius:14px;overflow:hidden;box-shadow:0 8px 28px rgba(15,23,42,.28)}#chatPanel.min #chatThread,#chatPanel.min #chatFoot,#chatPanel.min #chatGrip{display:none}#chatPanel.min .ch-head{cursor:pointer}#chatPanel{min-width:0}' +
    '#chatPanel .ch-card,#chatThread{min-width:0}#chatPanel .ch-card{overflow-x:auto;overflow-wrap:anywhere;flex-shrink:0}#chatPanel .ch-me{flex-shrink:0}#chatPanel .ch-head button:focus-visible{outline:2px solid #fff;outline-offset:1px}' +
    '@media (max-width:599px){#chatGrip{display:none}}' +
    '#chatThread{flex:1;overflow:auto;padding:14px;display:flex;flex-direction:column;gap:10px;background:var(--bg-primary,#f8fafc)}' +
    '.ch-me{align-self:flex-end;max-width:85%;background:#6d5bd0;color:#fff;padding:8px 12px;border-radius:14px 14px 4px 14px;white-space:pre-wrap;word-break:break-word}' +
    '.ch-card{align-self:stretch;background:var(--card-bg,#fff);border:1px solid var(--border,#e2e8f0);border-radius:14px 14px 14px 4px;padding:10px 12px;box-shadow:0 1px 3px rgba(15,23,42,.06)}' +
    '.ch-card .prj-h{display:flex;align-items:center;gap:6px;margin:-2px 0 6px}.ch-card .prj-h b{font-size:13px;color:#6d5bd0;flex:1}' +
    '.ch-big{font-size:26px;font-weight:800;color:#0f766e;margin:4px 0}.ch-say{font-size:12px;color:var(--text-muted,#64748b)}.ch-used{font-size:11.5px;color:var(--text-muted,#64748b);margin-top:6px;border-top:1px dashed var(--border,#e2e8f0);padding-top:5px}' +
    '.ch-card .prj-h .dl-btn{font-size:12px!important;padding:3px 9px!important;height:auto!important;line-height:1.4!important;margin:0!important}' +
    '.ch-ai{color:#b45309}.ch-steps{margin:6px 0 4px 18px;padding:0;font-size:13px}.ch-steps li{margin:2px 0}.ch-ok{color:#0f766e;font-weight:700;align-self:center}.ch-danger{background:#b91c1c!important;border-color:#b91c1c!important}.ch-head-line{font-weight:700;margin:4px 0}.ch-acts{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}.ch-acts .tb-btn{font-size:12px}' +
    '.ch-chart{height:280px;margin-top:6px}.ch-tbl{width:100%;border-collapse:collapse;font-size:12.5px;margin-top:6px}.ch-tbl td,.ch-tbl th{border-bottom:1px solid var(--border,#eef2f7);padding:4px 6px;text-align:left}.ch-tbl td.num{text-align:right;font-variant-numeric:tabular-nums}' +
    '#chatFoot{border-top:1px solid var(--border,#e2e8f0);padding:8px 10px 10px;background:var(--card-bg,#fff)}#chatRow{display:flex;gap:6px;align-items:flex-end;flex-wrap:wrap}' +
    '#chatIn{flex:1 1 150px;min-width:150px;resize:none;min-height:42px;max-height:120px;border:1px solid var(--border,#cbd5e1);border-radius:10px;padding:10px;font:15px/1.4 inherit;background:var(--bg-primary,#fff);color:inherit;font-family:inherit}' +
    '#chatSend{height:42px;min-width:56px;border:0;border-radius:10px;background:#6d5bd0;color:#fff;font-size:18px;cursor:pointer}' +
    '.hk-bar{display:flex;align-items:center;gap:8px;margin-bottom:6px;flex-wrap:wrap}.hk-modes{display:inline-flex;border:1px solid var(--border,#cbd5e1);border-radius:8px;overflow:hidden}' +
    '.hk-m{border:0;background:transparent;padding:4px 10px;cursor:pointer;font-size:12.5px;color:inherit}.hk-m.on{background:#6d5bd0;color:#fff}.hk-sug{display:flex;gap:4px;flex-wrap:wrap;align-items:center}' +
    '.hk-s{border:1px solid #c7bff0;background:#f4f2ff;color:#3b2f91;border-radius:7px;padding:2px 8px;cursor:pointer;font-size:14px}.hk-s.first{border-color:#6d5bd0;font-weight:700}.hk-hint{color:var(--text-muted,#94a3b8);font-size:11px}' +
    '.hk-kb{margin-bottom:6px;padding:6px;border:1px solid var(--border,#e2e8f0);border-radius:10px;background:var(--bg-primary,#f8fafc)}.hk-row{display:flex;flex-wrap:wrap;gap:3px;margin-bottom:3px}' +
    '.hk-k{min-width:30px;height:30px;border:1px solid var(--border,#cbd5e1);border-radius:6px;background:var(--card-bg,#fff);cursor:pointer;font-size:16px;color:inherit}.hk-wide{flex:1}' +
    '#chatFab{position:fixed;right:18px;bottom:18px;z-index:8000;border:0;border-radius:28px;padding:12px 18px;background:linear-gradient(135deg,#6d5bd0,#14a38b);color:#fff;font-weight:700;font-size:14px;box-shadow:0 8px 24px rgba(109,91,208,.35);cursor:pointer}' +
    '.ch-ex{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}.ch-ex button{border:1px solid var(--border,#cbd5e1);background:var(--card-bg,#fff);border-radius:16px;padding:4px 10px;font-size:12.5px;cursor:pointer;color:inherit}';
  function ensureCss() { if (!$('chatCss')) { var s = document.createElement('style'); s.id = 'chatCss'; s.textContent = CSS; document.head.appendChild(s); } }

  // ------------------------------------------------------------ size, dock and minimise
  // On a wide screen the chat sits BESIDE the page (the page gets a right margin the width of the chat) instead of on top of it;
  // the person drags the left edge to choose the width, or minimises it to a small bar. On a narrow screen it stays an overlay.
  var WKEY = 'stellura_chat_w', DEFW = 420, MINW = 300, DOCKFROM = 900, pendingResize = 0;
  function lget(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lset(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* the width is just not remembered */ } }
  function clampW(w) { var max = Math.max(MINW, Math.round(window.innerWidth * 0.7)); return Math.max(MINW, Math.min(max, Math.round(w) || DEFW)); }
  C.width = function () { return clampW(+lget(WKEY) || DEFW); };
  function tellLayout() {
    if (pendingResize) return;
    pendingResize = requestAnimationFrame(function () {
      pendingResize = 0;
      (C.charts || []).forEach(function (c) { try { c.resize(); } catch (e) { /* a disposed chart */ } });
      try { window.dispatchEvent(new Event('resize')); } catch (e) { /* old browser */ }
    });
  }
  C.layout = function () {
    var p = $('chatPanel'); if (!p) return;
    var open = p.style.display !== 'none', min = p.classList.contains('min'), w = C.width();
    document.documentElement.style.setProperty('--chat-w', w + 'px');
    p.style.width = min ? '' : Math.min(w, window.innerWidth) + 'px';
    var dock = open && !min && window.innerWidth >= DOCKFROM, was = document.body.classList.contains('chat-docked');
    document.body.classList.toggle('chat-docked', dock);
    if (dock !== was || dock) tellLayout();
  };
  function setMin(on) {
    var p = $('chatPanel'); if (!p) return; p.classList.toggle('min', on);
    var b = $('chatMin'); if (b) { b.textContent = on ? '▢' : '▁'; b.title = on ? T('Open the chat', 'चैट खोलें') : T('Minimise', 'छोटा करें'); b.setAttribute('aria-label', on ? 'restore' : 'minimise'); }
    C.layout(); if (!on) { scrollDown(); var i = $('chatIn'); if (i) i.focus(); }
  }
  function gripWire(p) {
    var g = $('chatGrip'); if (!g) return;
    var dragW = 0;
    function setW(w) { dragW = clampW(w); document.documentElement.style.setProperty('--chat-w', dragW + 'px'); p.style.width = Math.min(dragW, window.innerWidth) + 'px'; tellLayout(); }
    g.addEventListener('pointerdown', function (e) {
      if (e.button !== 0) return; e.preventDefault(); try { g.setPointerCapture(e.pointerId); } catch (x) { /* older browser */ }
      document.body.classList.add('chat-resizing'); dragW = 0;
      var move = function (ev) { setW(window.innerWidth - ev.clientX); };
      var up = function () { g.removeEventListener('pointermove', move); g.removeEventListener('pointerup', up); g.removeEventListener('pointercancel', up); document.body.classList.remove('chat-resizing'); if (dragW) lset(WKEY, String(dragW)); C.layout(); };
      g.addEventListener('pointermove', move); g.addEventListener('pointerup', up); g.addEventListener('pointercancel', up);
    });
    g.addEventListener('dblclick', function () { lset(WKEY, String(DEFW)); C.layout(); });
    g.addEventListener('keydown', function (e) {
      var d = e.key === 'ArrowLeft' ? 24 : e.key === 'ArrowRight' ? -24 : 0; if (e.key === 'Home') { lset(WKEY, String(DEFW)); C.layout(); e.preventDefault(); return; }
      if (d) { e.preventDefault(); lset(WKEY, String(clampW(C.width() + d))); C.layout(); }
    });
  }
  window.addEventListener('resize', function () { var p = $('chatPanel'); if (p && !pendingResize) C.layout(); });

  STL.openChat = function (q) {
    ensureCss(); var p = $('chatPanel');
    try { C.ai.check().then(function (a) { if (a.available && !C.ai.warmed) { C.ai.warmed = true; fetch('/api/ai/warm', { method: 'POST' }).catch(function () {}); } }); } catch (e) { /* the model is optional */ }   // load the AI model while the person types the first question
    if (!p) {
      p = document.createElement('div'); p.id = 'chatPanel'; p.setAttribute('role', 'dialog'); p.setAttribute('aria-label', 'Chat');
      p.innerHTML = '<div class="ch-head"><span style="font-size:20px">💬</span><b>' + T('Chat with your data', 'डेटा से बातचीत') + '</b><button id="chatNew" title="' + esc(T('New conversation', 'नई बातचीत')) + '">↺</button><button id="chatMin" title="' + esc(T('Minimise', 'छोटा करें')) + '" aria-label="minimise">▁</button><button id="chatX" title="' + esc(T('Close', 'बंद करें')) + '" aria-label="close">×</button></div><div id="chatGrip" role="separator" aria-orientation="vertical" tabindex="0" title="' + esc(T('Drag to resize (double-click to reset)', 'खींचकर आकार बदलें (रीसेट के लिए डबल-क्लिक)')) + '" aria-label="resize chat"></div>' +
        '<div id="chatThread"></div><div id="chatFoot"><div id="chatType"></div><div id="chatRow"><textarea id="chatIn" rows="1" lang="hi" placeholder="' + esc(T('Ask in English, हिंदी or Hinglish — e.g. “jile ke hisab se kul rashi”', 'अंग्रेज़ी, हिंदी या हिंग्लिश में पूछें — जैसे “ज़िले के अनुसार कुल राशि”')) + '"></textarea><button id="chatSend" aria-label="send">➤</button></div></div>';
      document.body.appendChild(p);
      var inp = $('chatIn');
      C.typer = HI.attach(inp, $('chatType'));
      inp.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } });
      inp.addEventListener('input', function () { inp.style.height = 'auto'; inp.style.height = Math.min(120, inp.scrollHeight) + 'px'; });
      $('chatSend').onclick = function () { C.typer.flush(); send(); };
      $('chatX').onclick = function (e) { e.stopPropagation(); p.classList.remove('min'); p.style.display = 'none'; var f = $('chatFab'); if (f) f.style.display = ''; C.layout(); };
      $('chatMin').onclick = function (e) { e.stopPropagation(); setMin(!p.classList.contains('min')); };
      p.querySelector('.ch-head').addEventListener('click', function (e) { if (p.classList.contains('min') && !e.target.closest('button')) setMin(false); });
      gripWire(p);
      $('chatNew').onclick = function () { C.charts.forEach(function (c) { try { c.dispose(); } catch (e) {} }); C.charts = []; C.last = null; $('chatThread').innerHTML = ''; welcome(); };
      welcome();
    }
    p.style.display = 'flex'; p.classList.remove('min'); var fab = $('chatFab'); if (fab) fab.style.display = 'none'; C.layout();
    setTimeout(function () { var i = $('chatIn'); if (i) i.focus(); }, 30);
    if (q) { $('chatIn').value = q; send(); }
  };
  function scrollDown() { var th = $('chatThread'); if (th) th.scrollTop = th.scrollHeight; }
  function addMe(text) { var d = document.createElement('div'); d.className = 'ch-me'; d.textContent = text; $('chatThread').appendChild(d); scrollDown(); }
  function addCard(title, html) {
    var d = document.createElement('div'); d.className = 'ch-card'; d.innerHTML = '<div class="prj-h"><b>' + esc(title) + '</b></div>' + html; $('chatThread').appendChild(d);
    if (STL.dl && STL.dl.attach) STL.dl.attach(d, title);
    scrollDown(); return d;
  }
  function examples(ctx) {
    var ex = []; try { ex = A.examples(ctx.H, ctx.R, ctx.cat).slice(0, 4); } catch (e) {}
    var c = ctx.cat, m = c.filter(function (x) { return x.measure; })[0], g = c.filter(function (x) { return x.cat && !x.numeric; })[0];
    if (m && g) ex.push(g.name + ' ' + T('wise total ', 'के अनुसार कुल ') + m.name);
    return ex.slice(0, 5);
  }
  function exChips(list) { return '<div class="ch-ex">' + list.map(function (e) { return '<button data-q="' + esc(e) + '">' + esc(e) + '</button>'; }).join('') + '</div>'; }
  function wire(card) {
    card.querySelectorAll('[data-q]').forEach(function (b) { b.onclick = function () { $('chatIn').value = b.dataset.q; send(); }; });
  }
  function legacyNote(ctx) {
    if (!ctx.legacy) return '';
    var names = ctx.legacy.cols.map(function (c) { return ctx.H[c]; }).slice(0, 6).join(', ');
    return '<div class="ch-say" style="margin-top:6px;color:#b45309">🔤 ' + esc(T('This file is typed in an old Hindi font (Kruti Dev / DevLys)' + (ctx.legacy.hdr ? ', column names too' : '') + '. I read it as Unicode Hindi' + (names ? ' (' + names + ')' : '') + ', so you can ask in Hindi, Hinglish, English — or type in Kruti Dev. Your file is not changed.',
      'यह फ़ाइल पुराने हिंदी फ़ॉन्ट (कृतिदेव / देवलिस) में है' + (ctx.legacy.hdr ? ', कॉलम नाम भी' : '') + '। मैं इसे यूनिकोड हिंदी में पढ़ता हूँ' + (names ? ' (' + names + ')' : '') + ', इसलिए हिंदी, हिंग्लिश, अंग्रेज़ी — या कृतिदेव में भी पूछें। आपकी फ़ाइल नहीं बदली गई।')) + '</div>' +
      (ctx.big ? '' : '<div class="ch-acts"><button class="tb-btn" data-legacy="1">' + esc(T('Convert the file to Unicode Hindi', 'फ़ाइल को यूनिकोड हिंदी में बदलें')) + '</button></div>');
  }
  function welcome() {
    context().then(function (ctx) {
      var card = addCard(T('Hello!', 'नमस्ते!'), '<div>' + T('Ask me about <b>' + esc(($('documentName') || {}).textContent || 'your file') + '</b> — ' + fmt(ctx.big ? BIG.total : ctx.R.length) + ' rows, ' + ctx.H.length + ' columns. Type in English, in हिंदी, or in Hinglish (<i>kul rashi kitni hai</i>). Use <b>अ Hindi</b> below to type Hindi by sound, or ⌨ for a Hindi keyboard.', '<b>' + esc(($('documentName') || {}).textContent || 'आपकी फ़ाइल') + '</b> के बारे में पूछें — ' + fmt(ctx.big ? BIG.total : ctx.R.length) + ' पंक्तियाँ, ' + ctx.H.length + ' कॉलम। अंग्रेज़ी, हिंदी या हिंग्लिश (<i>kul rashi kitni hai</i>) में लिखें। नीचे <b>अ हिंदी</b> से आवाज़ के अनुसार हिंदी लिखें, या ⌨ से हिंदी कीबोर्ड।') + '</div><div class="ch-say" style="margin-top:6px">' + T('Every number is counted from your rows by the app — nothing is guessed, nothing leaves this computer.', 'हर संख्या ऐप आपकी पंक्तियों से गिनता है — कुछ भी अनुमान नहीं, कुछ भी इस कंप्यूटर से बाहर नहीं जाता।') + '</div>' + legacyNote(ctx) + exChips(examples(ctx)));
      var cv = card.querySelector('[data-legacy]');
      if (cv) cv.onclick = function () { var n = C.convertLegacy(); cv.parentNode.innerHTML = '<span class="ch-ok">✔ ' + esc(T(fmt(n) + ' cells and names changed to Unicode Hindi. Undo brings the old font back.', fmt(n) + ' सेल और नाम यूनिकोड हिंदी में बदले। Undo से पुराना फ़ॉन्ट वापस आ जाएगा।')) + '</span>'; };
      wire(card);
    }).catch(function (e) { addCard(T('Hello!', 'नमस्ते!'), '<div>' + esc(e.message) + '</div>'); });
  }

  // ------------------------------------------------------------ one question -> one answer card
  // a question typed with a Kruti Dev / DevLys keyboard ("ftyk okj dqy jkf'k") is read as Unicode Hindi
  C.legacyQuestion = function (q, ctx) {
    var L = STL.legacy; if (!L || !ctx || !ctx.legacy || /[ऀ-ॿ]/.test(q) || !/^[\x20-\x7e\u00a0-\u00ff\u2018-\u201e\u2020-\u2030]+$/.test(q) || HI.isHinglish(q)) return null;
    var words = q.trim().split(/\s+/), u = L.toUnicode(q);
    if (!/[ऀ-ॿ]/.test(u)) return null;
    // plain lower-case words ("sakal vetan nikalo") are Hinglish unless what they turn into is Hindi this file or a question uses
    var marks = /[;'`\[\]{}~|\\\/&^]|[a-z][A-Z]|\b(gS|gSa|esa|dk|dh|ds|vkSj|ls|dks|fdrus|dqy)\b/.test(q);
    var dict = HI && HI.fileDict ? HI.fileDict(ctx.H, ctx.cat) : null, COMMON = /^(का|की|के|में|है|हैं|और|से|को|कुल|वार|औसत|कितने|कितनी|कितना|सबसे|किस|कौन|क्या|दिखाओ|बताओ|जहाँ|जिनमें|वाले|वाली|लिए|अनुसार|प्रति|हर)$/;
    var known = u.split(/[^ऀ-ॿ]+/).filter(function (w) { return w.length >= 2 && (COMMON.test(w) || (dict && dict.words && Object.keys(dict.words).some(function (x) { return x === w || (w.length >= 3 && x.indexOf(w) === 0); }))); });
    var all = u.split(/[^ऀ-ॿ]+/).filter(function (w) { return w.length >= 2; });
    return (marks && (L.looks(q) || L.textLooks(words) || known.length)) || (all.length && known.length >= Math.max(1, Math.ceil(all.length / 2))) ? u : null;
  };
  function send() {
    var inp = $('chatIn'), q = inp.value.trim(); if (!q) return; inp.value = ''; inp.style.height = 'auto'; addMe(q);
    if (STL.voice && STL.voice.applyGlossary) { var gq = STL.voice.applyGlossary(q); if (gq !== q) { var gn = document.createElement('div'); gn.className = 'ch-say'; gn.style.alignSelf = 'flex-end'; gn.textContent = T('📖 Read with your office words as: ', '📖 आपके कार्यालय के शब्दों से पढ़ा: ') + gq; $('chatThread').appendChild(gn); q = gq; } }
    context().then(function (ctx) {
      var uq = C.legacyQuestion(q, ctx);
      if (uq) { var n = document.createElement('div'); n.className = 'ch-say'; n.style.alignSelf = 'flex-end'; n.textContent = T('🔤 Read from Kruti Dev / DevLys typing as: ', '🔤 कृतिदेव / देवलिस टाइपिंग से पढ़ा: ') + uq; $('chatThread').appendChild(n); q = uq; }
      return answer(q, ctx);
    }).catch(function (e) { failed(q, e); });
  }
  // something broke while answering: never a bare JavaScript message and never a card left saying “Counting…”; say so plainly and offer questions that do work
  function failed(q, e) {
    try { if (window.console) console.error('chat:', e); } catch (x) { /* no console */ }
    try { var cs = document.querySelectorAll('#chatThread .ch-card'), last = cs[cs.length - 1]; if (last && /Counting…|गिनती हो रही है…/.test(last.textContent) && last.textContent.length < 240) last.parentNode.removeChild(last); } catch (x) { /* nothing to tidy */ }
    return context().then(function (ctx) { return examples(ctx); }, function () { return []; }).then(function (ex) {
      var card = addCard(T('I could not answer that one', 'इसका उत्तर नहीं दे सका'), '<div class="ch-say">' + esc(T('Something went wrong while reading “' + q + '”. Nothing in your file was changed. Try again with the column name in the sentence, or tap one of these:', '“' + q + '” को पढ़ते समय कुछ गड़बड़ हुई। आपकी फ़ाइल में कुछ नहीं बदला। वाक्य में कॉलम का नाम डालकर फिर कोशिश करें, या इनमें से कोई दबाएँ:')) + '</div>' + (ex.length ? exChips(ex) : '') +
        '<details style="margin-top:6px"><summary class="ch-say" style="cursor:pointer">' + esc(T('Technical detail', 'तकनीकी जानकारी')) + '</summary><div class="ch-say">' + esc(e && e.message ? e.message : String(e)) + '</div></details>');
      wire(card);
    });
  }
  C.ask = function (q) { STL.openChat(); $('chatIn').value = q; send(); };
  C.api = { context: function () { return context(); }, answer: function (q, ctx) { return answer(q, ctx, null, false); }, addCard: function (t, h) { return addCard(t, h); }, wire: function (c) { return wire(c); }, draw: function (ctx, I, u, title, type) { return drawGrouped(ctx, I, u, title, type); } };   // for the dashboard and the analyst skills commands (49-chat-dashboard.js)
  function usedLine(ctx, n, conds, cols, extra) {
    var bits = [];
    if (n !== null && n !== undefined) bits.push(T(fmt(n) + ' rows', fmt(n) + ' पंक्तियाँ') + (ctx.big ? T(' (every row of the file)', ' (फ़ाइल की हर पंक्ति)') : ''));
    if (conds && conds.length) bits.push(T('only where ', 'केवल जहाँ ') + condText(ctx, conds));
    if (cols && cols.length) bits.push(T('columns: ', 'कॉलम: ') + cols.map(function (c) { return '“' + ctx.H[c] + '”'; }).join(', '));
    if (extra) bits.push(extra);
    return '<div class="ch-used">🧾 ' + T('What this used: ', 'इसमें क्या लिया: ') + esc(bits.join(' · ')) + '</div>';
  }
  function understoodLine(u) {
    return '<div class="ch-say">' + T('I understood: ', 'मैं समझा: ') + esc(u.res.say || '') + (u.follow ? ' <i>(' + T('with your last question', 'आपके पिछले प्रश्न के साथ') + ')</i>' : '') +
      (u.read && u.read.left && u.read.left.length ? '<br><b>⚠ ' + T('Not found in this file, so not used: ', 'इस फ़ाइल में नहीं मिले, इसलिए उपयोग नहीं हुए: ') + esc(u.read.left.join(', ')) + '</b>' : '') +
      (u.read && u.read.subs.length ? '<br>' + T('Words matched to the file: ', 'फ़ाइल से मिलाए शब्द: ') + esc(u.read.subs.map(function (s) { return s.from + ' → ' + s.to; }).join(', ')) : '') +
      (u.ai ? '<br><span class="ch-ai">🤖 ' + T('Read by the local AI model (' + esc(u.ai.model || '') + ', ' + u.ai.seconds + ' s). Please check this is what you meant — the numbers below are still counted by the app from your rows.', 'स्थानीय AI मॉडल ने पढ़ा (' + esc(u.ai.model || '') + ', ' + u.ai.seconds + ' सेकंड)। जाँच लें कि आपका यही मतलब था — नीचे की संख्याएँ फिर भी ऐप ने आपकी पंक्तियों से गिनी हैं।') + '</span>' : '') + '</div>';
  }
  function answer(q, ctx, pre, noDays) {
    var title0 = q.length > 60 ? q.slice(0, 57) + '…' : q;
    // an instruction that does something to the table ("colour column D blue where …") goes to the agent
    var sk0 = !pre && STL.skills ? STL.skills.read(q, ctx) : null; if (sk0) return STL.skills.answer(q, ctx, sk0, title0);          // plans, notes, the activity log, code clean-up, audits, comparisons, recipes (57-…-skills files)
    var dc = !pre && C.dashCommand ? C.dashCommand(q, ctx) : null; if (dc) return dc;
    C.lastOut = null;   // a new question: “add this to the dashboard” must pin THIS answer's chart, never an older one (a forecast or a key-driver answer is not a chart)           // “make a dashboard with …”, “add this to the dashboard”, “filter the dashboard to Cash”
    // “profit margin”, “profit as a percentage of sales”, “sales growth from January to December”: a ratio or a change between periods, never a plain total
    var ia = !pre && STL.insight ? STL.insight.read(q, ctx) : null; if (ia) return STL.insight.answer(q, ctx, ia, title0);          // analyst skills: first look, why, compare, direction, rank
    var rg = !pre && STL.ratioGrowth ? STL.ratioGrowth.read(q, ctx) : null; if (rg) return STL.ratioGrowth.answer(q, ctx, rg, title0);
    var plan = !pre && STL.agent ? STL.agent.read(q, ctx) : null;
    // "average days between applied on and sanctioned on by district" is a question (the agent would add a column and stop there)
    var dq0 = !pre && !noDays && !/\b(add|create|insert|new|naya|nayi|jodo)\b|जोड़ो|नया/i.test(q) && /\b(average|avg|mean|median|total|max|maximum|min|minimum|how long|by|wise|per|each)\b|औसत|कुल|अनुसार|वार/i.test(q) ? daysQuestion(q, ctx) : null;
    if (dq0) return daysAnswer(q, ctx, dq0, title0);
    // "DA 55% jodo", "add HRA 10% of basic", "retirement date nikalo", "= [Basic] * 0.5 as DA": a ready formula
    var fx0 = !pre && formulaAsked(q, ctx); if (fx0) return formulaAnswer(q, ctx, fx0, title0);
    if (plan && plan.ok && (plan.command || C.lastAgent && follows(plan))) return agentAnswer(q, ctx, plan, title0);
    var u = pre || C.understand(q, ctx), I = u.res, title = title0;
    // a follow-up that only changes the drawing
    if (u.base && u.type) return drawGrouped(ctx, u.base.res, u, title, u.type);
    // "how many applicants are above 80 years of age", "average amount where age is below 18": conditions with numbers are read by the agent
    if (plan && plan.ok && plan.conds.length && plan.conds.every(function (c) { return c.value != null && c.value !== '' || c.ref || c.col2 != null || c.op === 'empty' || c.op === 'filled'; }) && ['count', 'report'].indexOf(plan.action.kind) >= 0 && (!I.intent || I.intent === 'none' || I.conf < 0.6 || plan.conds.some(function (c) { return c.op && c.op !== 'eq'; }))) return agentAnswer(q, ctx, plan, title0);
    // "average days between applied on and sanctioned on by district": the days are a column to add first
    var dq = !noDays && daysQuestion(q, ctx); if (dq && (!I.intent || I.intent === 'none' || I.conf < 0.6 || I.y !== dq.have)) return daysAnswer(q, ctx, dq, title0);
    if (I.final) return notUnderstood(q, ctx, u, title);                                    // a clear "not this way" (a range of years) is said, not handed to the model to guess
    if (!I.intent || I.intent === 'none' || I.conf < 0.6) return C.ai.check().then(function () { return C.ai.available && !u.base && !C.ai.noRetry ? askModel(q, ctx, u, title) : notUnderstood(q, ctx, u, title); });
    if (I.intent === 'share' && !yCatOf(I)) return notUnderstood(q, ctx, u, title);          // a share of nothing in particular (the question named no value) is not an answer
    C.last = { q: q, nq: u.nq, res: I };
    var vals = (I.vals || []).map(function (v) { return { col: v.col, value: v.value }; });
    if (I.intent === 'agg' || I.intent === 'count' || I.intent === 'distinct' || I.intent === 'share') {
      var card = addCard(title, understoodLine(u) + '<div class="ch-say">' + T('Counting…', 'गिनती हो रही है…') + '</div>');
      return scalar(ctx, I).then(function (r) {
        if (I.intent === 'share' || I.share) {
          var yc = yCatOf(I); if (!yc) { card.parentNode && card.parentNode.removeChild(card); return notUnderstood(q, ctx, u, title); }
          var pc = I.intent === 'share' ? r.value : (r.total ? r.value / r.total * 100 : null), part = I.intent === 'share' ? r.part : r.value, of = I.intent === 'share' ? r.n : r.total;
          card.innerHTML = '<div class="prj-h"><b>' + esc(title) + '</b></div>' + understoodLine(u) + '<div class="ch-head-line">' + esc(T('Share where “' + ctx.H[yc.col] + '” is “' + yc.value + '”', '“' + ctx.H[yc.col] + '” = “' + yc.value + '” का हिस्सा')) + '</div>' +
            '<div class="ch-big">' + (pc === null ? '–' : (Math.round(pc * 10) / 10) + '%') + ' <small>(' + fmt(part) + T(' of ', ' / ') + fmt(of) + T(' rows', ' पंक्तियाँ') + ')</small></div>' + usedLine(ctx, of, I.intent === 'share' ? I.base : [], [yc.col]) +
            '<div class="ch-acts">' + chip(T('By group', 'समूह के अनुसार'), rateByQ(ctx, I)) + '</div>';
          if (STL.dl && STL.dl.attach) STL.dl.attach(card, title); wire(card); scrollDown(); return;
        }
        var who = /\b(employees?|karmachari\w*|karamchari\w*|staff|workers?)\b|कर्मचारी|कार्मिक/i.test(String(title || '')) ? [T(' employees', ' कर्मचारी'), T('Number of employees (one per row)', 'कर्मचारियों की संख्या (हर पंक्ति एक कर्मचारी)')] : null;      // asked about people: the rows are the people
        var head = I.intent === 'count' ? fmt(r.value) + (who ? who[0] : T(' rows', ' पंक्तियाँ')) + (r.total ? ' <small>(' + (Math.round(r.value / r.total * 1000) / 10) + '% ' + T('of ', '/ ') + fmt(r.total) + ')</small>' : '')
          : I.intent === 'distinct' ? fmt(r.value) + T(' different values', ' अलग-अलग मान') : num2(r.value);
        var lab = I.intent === 'count' ? (who ? who[1] : T('Number of rows', 'पंक्तियों की संख्या')) : I.intent === 'distinct' ? T('Different values of “' + ctx.H[I.y] + '”', '“' + ctx.H[I.y] + '” के अलग-अलग मान') : fnWord(I.fn) + ' — ' + ctx.H[I.y];
        card.innerHTML = '<div class="prj-h"><b>' + esc(title) + '</b></div>' + understoodLine(u) + '<div class="ch-head-line">' + esc(lab) + '</div><div class="ch-big">' + head + '</div>' + usedLine(ctx, r.n, r.conds, I.intent === 'count' ? [] : [I.y]) +
          '<div class="ch-acts">' + (I.intent === 'agg' ? chip(T('By group', 'समूह के अनुसार'), byGroupQ(ctx, I)) : '') + '</div>';
        if (STL.dl && STL.dl.attach) STL.dl.attach(card, title); wire(card); scrollDown();
      });
    }
    if (['count_by', 'agg_by', 'top', 'trend', 'corr', 'dist', 'cross'].indexOf(I.intent) >= 0) {
      I.extraConds = I.conds && (I.intent === 'cross' || I.intent === 'trend' || I.intent === 'count_by' || (I.intent === 'top' && I.y < 0)) ? I.conds : vals.filter(function (v) { return v.col !== I.x && v.col !== I.y && v.col !== I.g; });
      return drawGrouped(ctx, I, u, title, u.type);
    }
    // the rest open a full tool: the answer is a short note and a button
    var open = toolFor(I), card2 = addCard(title, understoodLine(u) + '<div class="ch-acts">' + (open ? '<button class="tb-btn primary" data-open="1">' + esc(open[0]) + '</button>' : '') + choicesHtml(I, q) + '</div>');
    if (open) card2.querySelector('[data-open]').onclick = open[1];
    wire(card2);
    return Promise.resolve();
  }
  function chip(label, q) { return q ? '<button class="tb-btn" data-q="' + esc(q) + '">' + esc(label) + '</button>' : ''; }
  function yCatOf(I) { return I.yCat || (I.conds && I.conds[0]) || (I.vals && I.vals[0]) || null; }          // the value a share is about (“Female” in “percentage of female employees”)
  function rateByQ(ctx, I) { var yc = yCatOf(I); if (!yc) return ''; var g = ctx.cat.filter(function (c) { return c.cat && !c.numeric && c.i !== yc.col && !(I.conds || []).some(function (x) { return x.col === c.i && x !== yc; }); })[0]; return g ? 'percentage of ' + yc.value + ' by ' + ctx.H[g.i] : ''; }
  // ---- days between two date columns: offered as a new column, then the question is answered with it
  function dateCols(ctx) { return ctx.cat.filter(function (c) { return c.date; }); }
  function daysQuestion(q, ctx) {
    if (!/\b(days?|din|time taken|how long|duration)\b|दिन|समय लगा|अवधि/i.test(q) || !STL.agent) return null;
    var refs = STL.agent.refs(q, ctx.H).filter(function (r) { return ctx.cat[r.col] && ctx.cat[r.col].date; });
    var ds = refs.filter(function (r, i) { return refs.findIndex(function (x) { return x.col === r.col; }) === i; });
    if (ds.length < 2) { var all = dateCols(ctx); if (ds.length === 1 || all.length !== 2 || !/\b(taken|to sanction|to approve|to decide|lagе|lage|laga)\b|लगे|लगा/i.test(q)) return null; ds = all.map(function (c) { return { col: c.i }; }); }
    var a = ds[0].col, b = ds[1].col, name = 'Days_' + String(ctx.H[a]).replace(/[^A-Za-z0-9ऀ-ॿ]+/g, '_').slice(0, 14) + '_to_' + String(ctx.H[b]).replace(/[^A-Za-z0-9ऀ-ॿ]+/g, '_').slice(0, 14);
    var have = ctx.H.indexOf(name);
    var rest = q.replace(/\b(?:number of\s+)?days?\s+(?:taken\s+)?(?:between|from)\s+.+?\s+(?:and|to|till|until)\s+(?:the\s+)?/i, ' ').replace(new RegExp(String(ctx.H[b]).replace(/[_\s]+/g, '[_\\s]+'), 'i'), ' ' + name + ' ');
    return { a: a, b: b, name: name, have: have >= 0 ? have : -2, ask: /\b(by|per|each|wise|for each|in each)\b|वार|अनुसार/i.test(q) ? rest : 'average ' + name };
  }
  function daysAnswer(q, ctx, dq, title) {
    if (dq.have >= 0) return answer(dq.ask.indexOf(dq.name) >= 0 ? dq.ask : 'average ' + dq.name, ctx, null, true);
    var card = addCard(title, '<div>' + T('To answer this I first need the number of days from “' + ctx.H[dq.a] + '” to “' + ctx.H[dq.b] + '” in each row.', 'इसके लिए पहले हर पंक्ति में “' + ctx.H[dq.a] + '” से “' + ctx.H[dq.b] + '” तक के दिन चाहिए।') + '</div>' +
      '<div class="ch-acts"><button class="tb-btn primary" data-days="1">➕ ' + esc(T('Add column “' + dq.name + '” and answer', 'कॉलम “' + dq.name + '” जोड़ें और उत्तर दें')) + '</button></div>');
    card.querySelector('[data-days]').onclick = function () {
      if (ctx.big) { card.querySelector('.ch-acts').innerHTML = '<span class="ch-say">' + T('In Large File mode, add it with Calculated column in the Large File view.', 'बड़ी फ़ाइल मोड में इसे बड़ी फ़ाइल दृश्य के “गणना कॉलम” से जोड़ें।') + '</span>'; return; }
      var AGx = STL.agent, plan = { ok: true, scope: { kind: 'all' }, lets: [], conds: [], action: { kind: 'calc', a: dq.b, op: 'sub', b: { col: dq.a }, days: true, name: dq.name }, text: q, notes: [] };
      var C3 = liveView(ctx.cat), r2 = AGx.evaluate(plan, C3, AGx.order()), out = AGx.apply(plan, C3, r2);
      card.querySelector('.ch-acts').innerHTML = '<span class="ch-ok">✔ ' + esc(T('Column “' + out.name + '” added', 'कॉलम “' + out.name + '” जोड़ा')) + '</span><button class="tb-btn" data-undo="1">↶ ' + T('Undo', 'पूर्ववत') + '</button>';
      card.querySelector('[data-undo]').onclick = function () { if (typeof undoAction === 'function') undoAction(); card.querySelector('.ch-acts').innerHTML = '<span class="ch-say">↶ ' + T('Undone.', 'पूर्ववत किया।') + '</span>'; };
      context().then(function (c2) { var d2 = daysQuestion(q, c2); return answer(d2 && d2.have >= 0 ? (d2.ask.indexOf(d2.name) >= 0 ? d2.ask : 'average ' + d2.name) : 'average ' + out.name, c2, null, true); });
    };
    wire(card); return Promise.resolve();
  }
  // ------------------------------------------------------------ ready formulas from the chat
  var NOT_FX = /\b(chart|graph|plot|pie|bar|line|by|wise|per|each|how many|average|avg|mean|count|show|list|which|kitne|kitna|dikhao|batao)\b|चार्ट|ग्राफ|वार|अनुसार|कितने|कितना|औसत|दिखाओ|दिखाएँ|बताओ|कौन/i;
  var AGENTISH = /\b(group|groups|band|bands|bucket|slab|where|whose|jahan|jinme|colou?r|filter|sort|delete|remove|hatao)\b|समूह|वर्ग|स्लैब|जहाँ|जहां|जिनमें|जिनका|रंग|लाल|पीला|हरा|छाँटो|हटाओ|क्रम में/i;
  function formulaAsked(q, ctx) {
    var FX = STL.fx; if (!FX || ctx.big || typeof headers === 'undefined' || !headers.length) return null;
    var f; try { f = FX.fromText(q, headers, rawData); } catch (e) { return null; }
    if (!f) return null;
    if (f.expr) return f;                                                     // written out by the user
    if (NOT_FX.test(q.replace(/\b(per\s*cent|percent)\b/gi, '')) || AGENTISH.test(q)) return null;
    return f;
  }
  function formulaAnswer(q, ctx, f, title) {
    var FX = STL.fx, H2 = FX.view(headers), hi = /[ऀ-ॿ]/.test(q) || (typeof uiLanguage !== 'undefined' && uiLanguage === 'hi'), b, err = '';
    if (f.tpl) {
      if (f.fit.missing.length) {
        var c0 = addCard(title, '<div>' + esc(T('For “' + f.tpl.t.en + '” I need a column like: ', '“' + f.tpl.t.hi + '” के लिए ऐसा कॉलम चाहिए: ') + f.fit.missing.map(function (m) { return T(m.t.en, m.t.hi); }).join(', ')) + '</div>' +
          '<div class="ch-acts"><button class="tb-btn primary" data-fx="1">🧮 ' + T('Choose the columns', 'कॉलम चुनें') + '</button></div>');
        c0.querySelector('[data-fx]').onclick = function () { STL.openFormulas({ tpl: f.tpl.id, params: f.params }); };
        return Promise.resolve();
      }
      b = FX.build(f.tpl, f.fit.cols, f.params, H2, hi);
    } else b = { expr: f.expr, name: f.name };
    var pv = null; try { pv = FX.preview(b.expr, headers, rawData, 5, H2); } catch (e) { err = e.message; }
    var head = '<div class="ch-say">' + T('Ready formula: ', 'तैयार सूत्र: ') + '<b>' + esc(f.tpl ? T(f.tpl.t.en, f.tpl.t.hi) : T('your formula', 'आपका सूत्र')) + '</b>' + (f.tpl ? ' — ' + esc(T(f.tpl.d.en, f.tpl.d.hi)) : '') + '</div>' +
      '<div class="ch-head-line"><code>' + esc(b.name) + ' = ' + esc(b.expr) + '</code></div>';
    if (err) { var ce = addCard(title, head + '<div class="big-err">' + esc(err) + '</div><div class="ch-acts"><button class="tb-btn" data-fx="1">🧮 ' + T('Fix it in Ready formulas', 'तैयार सूत्र में ठीक करें') + '</button></div>'); ce.querySelector('[data-fx]').onclick = function () { STL.openFormulas({ own: true, expr: b.expr }); }; return Promise.resolve(); }
    var tbl = '<table class="ch-tbl"><tr>' + pv.cols.map(function (c) { return '<th>' + esc(H2[c]) + '</th>'; }).join('') + '<th>→ ' + esc(b.name) + '</th></tr>' + pv.rows.map(function (r) { return '<tr>' + r.vals.map(function (v) { return '<td>' + esc(v) + '</td>'; }).join('') + '<td><b>' + esc(r.out) + '</b></td></tr>'; }).join('') + '</table>';
    var card = addCard(title, head + '<div class="ch-say">' + T('First rows, worked out:', 'पहली पंक्तियाँ, गणना सहित:') + '</div>' + tbl +
      '<div class="ch-say">' + esc(T('The new column is filled for all ' + fmt(rawData.length) + ' rows and stays up to date when a number changes.', 'नया कॉलम सभी ' + fmt(rawData.length) + ' पंक्तियों में भरेगा और कोई संख्या बदलने पर अपने-आप अपडेट रहेगा।')) + '</div>' +
      '<div class="ch-acts"><button class="tb-btn primary" data-do="1">➕ ' + esc(T('Add column “' + b.name + '”', 'कॉलम “' + b.name + '” जोड़ें')) + '</button><button class="tb-btn" data-fx="1">✏ ' + T('Change the formula', 'सूत्र बदलें') + '</button></div>');
    card.querySelector('[data-fx]').onclick = function () { STL.openFormulas(f.tpl ? { tpl: f.tpl.id, params: b.params } : { own: true, expr: b.expr }); };
    card.querySelector('[data-do]').onclick = function () {
      var acts = card.querySelector('.ch-acts');
      try {
        var out = FX.add({ name: b.name, expr: b.expr, live: true });
        acts.innerHTML = '<span class="ch-ok">✔ ' + esc(T('Column “' + out.name + '” added (' + fmt(rawData.length) + ' rows)', 'कॉलम “' + out.name + '” जोड़ा (' + fmt(rawData.length) + ' पंक्तियाँ)')) + '</span><button class="tb-btn" data-undo="1">↶ ' + T('Undo', 'पूर्ववत') + '</button>' +
          chip(T('Total of ' + out.name, out.name + ' का योग'), 'total ' + out.name);
        acts.querySelector('[data-undo]').onclick = function () { FX.untrack(out.name); if (typeof undoAction === 'function') undoAction(); acts.innerHTML = '<span class="ch-say">↶ ' + T('Undone.', 'पूर्ववत किया।') + '</span>'; };
        wire(card);
      } catch (e) { acts.innerHTML = '<div class="big-err">' + esc(e.message) + '</div>'; }
    };
    scrollDown(); return Promise.resolve();
  }
  function byGroupQ(ctx, I) { var g = ctx.cat.filter(function (c) { return c.cat && !c.numeric && c.i !== I.y; })[0]; return g ? (I.fn === 'sum' ? 'total ' : I.fn === 'median' ? 'median ' : 'average ') + ctx.H[I.y] + ' by ' + ctx.H[g.i] : ''; }
  function choicesHtml(I, q) {
    if (I.intent === 'pick_value') return (I.choices || []).map(function (v) { return chip(v, q + ' ' + v); }).join('');
    if (I.intent === 'ask_y' && I.choices) return I.choices.map(function (c) { return chip(c, q + ' ' + c); }).join('');
    return '';
  }
  function toolFor(I) {
    var show = T('Show me', 'दिखाएँ'), op = T('Open it', 'खोलें');
    if (I.intent === 'why') return [show, function () { STL.openDrivers({ y: I.y, yCat: I.yCat || null }); }];
    if (I.intent === 'fair') return [show, function () { STL.openFair({ y: I.y, f: I.f, yCat: I.yCat || undefined }); }];
    if (I.intent === 'change' || I.intent === 'why_change') return [T('Add the change and explain it', 'बदलाव जोड़ें और समझाएँ'), function () { STL.addColumn({ a: I.pair.after, op: 'minus', b: I.pair.before, name: I.pair.name }, function (ni) { STL.openDrivers({ y: ni }); }); }];
    if (I.intent === 'missing') return [T('Show the checks', 'जाँच दिखाएँ'), function () { STL.openDrivers({}); }];
    if (I.intent === 'tool') { var f = { merge: STL.openMerge, dups: (big() && STL.openRepeats ? STL.openRepeats : STL.openDuplicates), clean: STL.openFixer, link: STL.openLink, summary: STL.openSummary, words: STL.openWords, outliers: STL.openOutliers, forecast: STL.openForecast, clusters: STL.openClusters, findings: STL.openFindings, tagging: STL.openTagging }[I.tool]; return f ? [op, function () { f(); }] : null; }
    return null;
  }
  function fnOf(I) { return I.intent === 'count_by' || I.y < 0 || I.y === undefined || I.fn === 'count' ? 'count' : (I.yCat ? 'pct' : I.fn); }
  function showV(fn, x) { return x === null || x === undefined ? '–' : fn === 'pct' ? (Math.round(x * 10) / 10) + '%' : (fn === 'count' ? fmt(x) : num2(x)); }
  function whatOf(ctx, I, fn) { return fn === 'count' ? T('rows', 'पंक्तियाँ') : fn === 'pct' ? T('share where “' + ctx.H[I.yCat.col] + '” is “' + I.yCat.value + '”', '“' + ctx.H[I.yCat.col] + '” = “' + I.yCat.value + '” का हिस्सा') : fnWord(fn).toLowerCase() + ' ' + ctx.H[I.y]; }
  function multi(data) { return !!(data && data.series && data.series.length > 1); }
  function headline(ctx, I, data) {
    var cats = (data && data.cats || []).filter(function (c) { return !c.isOthers; }); if (!cats.length) return '';
    var fn = fnOf(I), many = multi(data), v = function (c) { return many && fn !== 'avg' && fn !== 'pct' && fn !== 'median' ? c.total : (c.values ? c.values[0] : c.total); }, show = function (x) { return showV(fn, x); };
    if (I.intent === 'trend') {
      var a = cats[0], b = cats[cats.length - 1], pk = cats.slice().sort(function (x, y) { return v(y) - v(x); })[0];
      return T('From ' + a.label + ' (' + show(v(a)) + ') to ' + b.label + ' (' + show(v(b)) + '); peak ' + pk.label + ' (' + show(v(pk)) + ')', a.label + ' (' + show(v(a)) + ') से ' + b.label + ' (' + show(v(b)) + ') तक; सबसे ऊँचा ' + pk.label + ' (' + show(v(pk)) + ')') + (many ? T(' — all lines together', ' — सभी रेखाएँ मिलाकर') : '') + '.';
    }
    if (I.intent === 'cross') {
      var top = cats.slice().sort(function (x, y) { return y.total - x.total; })[0], si = 0; (top.values || []).forEach(function (x, i) { if ((x || 0) > (top.values[si] || 0)) si = i; });
      return T('Biggest: ' + top.label + ' (' + show(top.total) + ' in all); in it, “' + data.series[si].name + '” is the largest part (' + show(top.values[si]) + ').', 'सबसे बड़ा: ' + top.label + ' (कुल ' + show(top.total) + '); उसमें “' + data.series[si].name + '” सबसे बड़ा हिस्सा (' + show(top.values[si]) + ')।');
    }
    var sorted = cats.slice().sort(function (x, y) { return v(y) - v(x); }), hi = sorted[0], lo = sorted[sorted.length - 1], what = whatOf(ctx, I, fn);
    if (I.sort === 'asc') return T('Lowest: ', 'सबसे कम: ') + lo.label + ' (' + show(v(lo)) + ')' + (cats.length > 1 ? T('; highest: ', '; सबसे अधिक: ') + hi.label + ' (' + show(v(hi)) + ')' : '') + ' — ' + what;
    return T('Highest: ', 'सबसे अधिक: ') + hi.label + ' (' + show(v(hi)) + ')' + (cats.length > 1 ? T('; lowest: ', '; सबसे कम: ') + lo.label + ' (' + show(v(lo)) + ')' : '') + ' — ' + what;
  }
  // the answer as rows: one value per group, or a pivot (groups down, the split across, with totals) when there are several series
  function grid(ctx, I, data) {
    var fn = fnOf(I), cats = data && data.cats || [], many = multi(data), add = fn === 'count' || fn === 'sum';
    var head = [I.x >= 0 ? ctx.H[I.x] : ''].concat(many ? data.series.map(function (s0) { return s0.name; }).concat(add ? [T('Total', 'कुल')] : []) : [I.intent === 'count_by' || fn === 'count' ? T('Rows', 'पंक्तियाँ') : fn === 'pct' ? T('% ', '% ') + ctx.H[I.yCat.col] + ' = ' + I.yCat.value : fnWord(fn) + ' ' + (ctx.H[I.y] || '')]);
    var body = cats.map(function (c) { return [c.label].concat(many ? c.values.concat(add ? [c.total] : []) : [c.values ? c.values[0] : c.total]); });
    if (many && add && body.length > 1) { var tot = [T('Total', 'कुल')]; for (var j = 1; j < head.length; j++) tot.push(body.reduce(function (acc, r) { return acc + (r[j] || 0); }, 0)); body.push(tot); }
    return { head: head, body: body, fn: fn };
  }
  function tableHtml(ctx, I, data, all) {
    var g = grid(ctx, I, data); if (!g.body.length) return '';
    var lim = all ? g.body.length : Math.min(12, g.body.length), wide = g.head.length > 2;
    return '<div style="overflow-x:auto"><table class="ch-tbl">' + '<tr>' + g.head.map(function (h, i) { return '<th' + (i ? ' class="num"' : '') + '>' + esc(h) + '</th>'; }).join('') + '</tr>' +
      g.body.slice(0, lim).map(function (r, ri) { var tot = wide && ri === g.body.length - 1 && r[0] === T('Total', 'कुल'); return '<tr' + (tot ? ' style="font-weight:700"' : '') + '>' + r.map(function (x, i) { return i ? '<td class="num">' + showV(g.fn, x) + '</td>' : '<td>' + esc(x) + '</td>'; }).join('') + '</tr>'; }).join('') + '</table></div>' +
      (g.body.length > lim ? '<div class="ch-say">' + T('and ' + (g.body.length - lim) + ' more — ', 'और ' + (g.body.length - lim) + ' — ') + '<a href="#" data-all="1">' + T('show all', 'सब दिखाएँ') + '</a></div>' : '');
  }
  function csvOf(ctx, I, data) {
    var g = grid(ctx, I, data), rows = [g.head].concat(g.body);
    return '﻿' + rows.map(function (r) { return r.map(function (x) { x = String(x == null ? '' : x); return /[",\n]/.test(x) ? '"' + x.replace(/"/g, '""') + '"' : x; }).join(','); }).join('\r\n');
  }
  function drawGrouped(ctx, I, u, title, type) {
    var card = addCard(title, understoodLine(u) + '<div class="ch-say">' + T('Working it out…', 'हिसाब लगाया जा रहा है…') + '</div>');
    return grouped(ctx, I, type).then(function (out) {
      var asTable = type === 'table', id = 'chc' + Date.now() + Math.floor(Math.random() * 1000), cols = [I.x, I.y, I.g].filter(function (c) { return c !== undefined && c >= 0; });
      card.innerHTML = '<div class="prj-h"><b>' + esc(title) + '</b></div>' + understoodLine(u) + '<div class="ch-head-line">' + esc(headline(ctx, I, out.data)) + '</div>' +
        (asTable ? '' : '<div class="ch-chart" id="' + id + '"></div>') + '<div class="ch-tbl-wrap">' + tableHtml(ctx, I, out.data, asTable) + '</div>' +
        (out.caption && out.caption.length ? '<div class="ch-say">' + esc(out.caption.join(' ')) + '</div>' : '') + usedLine(ctx, out.n, out.conds, cols) +
        '<div class="ch-acts"><button class="tb-btn" data-studio="1">📊 ' + T('Open in Chart Studio', 'चार्ट स्टूडियो में खोलें') + '</button>' + (out.data && out.data.cats && out.data.cats.length ? '<button class="tb-btn" data-csv="1">⬇ CSV</button>' : '') +
        (['count_by', 'agg_by', 'top'].indexOf(I.intent) >= 0 ? chip(T('As a pie', 'पाई चार्ट'), 'as a pie') + chip(T('As a table', 'तालिका'), 'as a table') : '') + (asTable ? '' : chip('➕ ' + T('Add to the dashboard', 'डैशबोर्ड में जोड़ें'), 'add this to the dashboard')) +
        (I.intent === 'cross' ? chip(T('Side by side', 'साथ-साथ'), 'as a column chart') + chip(T('100% bars', '100% पट्टियाँ'), 'as 100% stacked') + chip(T('Heat map', 'हीट मैप'), 'as a heatmap') : '') + '</div>';
      if (STL.dl && STL.dl.attach) STL.dl.attach(card, title);
      card.querySelector('[data-studio]').onclick = function () { STL.openChartStudio({ type: out.type, spec: out.spec }); };
      var cv = card.querySelector('[data-csv]'); if (cv) cv.onclick = function () { var b = new Blob([csvOf(ctx, I, out.data)], { type: 'text/csv;charset=utf-8' }), a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = (title.replace(/[\\/:*?"<>|]+/g, '_') || 'answer') + '.csv'; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500); };
      var all = card.querySelector('[data-all]'); if (all) all.onclick = function (e) { e.preventDefault(); card.querySelector('.ch-tbl-wrap').innerHTML = tableHtml(ctx, I, out.data, true); };
      wire(card); C.lastOut = out; if (I._title) out.title = I._title;
      if (!asTable) STL.ensureECharts(function () { var el = $(id); if (!el) return; var inst = echarts.init(el, null, { renderer: 'canvas' }); var o = out.option; if (o.toolbox) o.toolbox = { show: false }; inst.setOption(o); C.charts.push(inst); scrollDown(); });
      scrollDown();
    }).catch(function (e) { card.innerHTML = '<div class="prj-h"><b>' + esc(title) + '</b></div>' + understoodLine(u) + '<div class="big-err">' + esc(e.message) + '</div>'; });
  }
  // ------------------------------------------------------------ "Did you mean …?" — closest guesses when nothing matched
  // Words of the question are matched to column names and to the listed values of the file (a small spelling slip is allowed);
  // each match is turned into a plain question the chat already answers. Nothing is calculated until the person presses one.
  function lev1(a, b) { var m = a.length, n = b.length, d = [], i, j; for (i = 0; i <= m; i++) d[i] = [i]; for (j = 1; j <= n; j++) d[0][j] = j; for (i = 1; i <= m; i++) for (j = 1; j <= n; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[m][n]; }
  function closeWord(w, t) {
    w = String(w).toLowerCase(); t = String(t).toLowerCase(); if (w.length < 3 || t.length < 3) return false;
    if (w === t || w.indexOf(t) === 0 || t.indexOf(w) === 0 && w.length >= 4) return true;
    try { if (A.sameWord(w, t)) return true; } catch (e) {}
    var lim = Math.max(w.length, t.length) >= 7 ? 2 : 1; return Math.abs(w.length - t.length) <= lim && lev1(w, t) <= lim;
  }
  C.guesses = function (q, ctx) {
    var STOP = /^(what|whats|the|about|tell|show|give|with|from|this|that|which|how|many|much|are|for|and|was|were|did|does|can|you|please|all|any|get|let|total)$/, words = String(q || '').toLowerCase().split(/[^a-z0-9ऀ-ॿ]+/).filter(function (w) { return w.length >= 3 && !STOP.test(w); }), cat = ctx.cat || [], out = [], seen = {};
    function add(label, ask) { if (!seen[ask] && out.length < 4) { seen[ask] = 1; out.push([label, ask]); } }
    var ms = cat.filter(function (c) { return c.measure; }), gs = cat.filter(function (c) { return c.cat && c.catOk && !c.measure && !c.date && c.vals && c.vals.length >= 2 && c.vals.length <= 60; }), dc = cat.filter(function (c) { return c.date; })[0];
    var m0 = ms[0], g0 = gs[0];
    var colHit = cat.filter(function (c) { var nw = String(c.name).toLowerCase().split(/[^a-z0-9ऀ-ॿ]+/).filter(Boolean); return nw.some(function (n) { return words.some(function (w) { return closeWord(w, n); }); }); });
    var valHit = []; gs.forEach(function (g) { (g.vals || []).some(function (v) { var t = String(v).trim(); if (t.length >= 2 && words.some(function (w) { return closeWord(w, t.toLowerCase()); })) { valHit.push({ g: g, v: t }); return true; } return false; }); });
    colHit.forEach(function (c) {
      if (c.measure) { add(T('Total ', 'कुल ') + c.name, 'total ' + c.name); add(T('Average ', 'औसत ') + c.name, 'average ' + c.name); if (g0 && g0.i !== c.i) add(c.name + T(' by ', ' के अनुसार ') + g0.name, 'total ' + c.name + ' by ' + g0.name); if (dc && dc.i !== c.i) add(T('Monthly ', 'मासिक ') + c.name, 'monthly ' + c.name); }
      else if (c.cat && !c.date && gs.indexOf(c) >= 0) { if (m0) add(m0.name + T(' by ', ' के अनुसार ') + c.name, 'total ' + m0.name + ' by ' + c.name); add(T('How many rows in each ', 'हर ') + c.name + T('', ' में कितनी पंक्तियाँ'), 'count by ' + c.name); }
    });
    valHit.forEach(function (h) { if (m0) add(T('Total ', 'कुल ') + m0.name + T(' for ', ' — ') + h.v, 'total ' + m0.name + ' for ' + h.v); add(T('How many rows have ', 'कितनी पंक्तियाँ: ') + h.v, 'how many ' + h.v); });
    if (!out.length && m0) { add(T('A first look at this data', 'इस डेटा पर पहली नज़र'), 'what should I look at first'); add(T('Total ', 'कुल ') + m0.name, 'total ' + m0.name); if (g0) add(m0.name + T(' by ', ' के अनुसार ') + g0.name, 'total ' + m0.name + ' by ' + g0.name); }
    return out;
  };
  // an opt-in list of the questions the chat could not answer, kept only on this computer (the question text only, never the rows)
  var LOGKEY = 'stellura_unanswered', LOGON = 'stellura_unanswered_on';
  function logOn() { try { return localStorage.getItem(LOGON) === '1'; } catch (e) { return false; } }
  function logList() { try { return JSON.parse(localStorage.getItem(LOGKEY) || '[]'); } catch (e) { return []; } }
  function logAdd(q) { if (!logOn()) return; try { var l = logList(); if (l.indexOf(q) < 0) l.push(q); localStorage.setItem(LOGKEY, JSON.stringify(l.slice(-200))); } catch (e) {} }
  C.unanswered = { on: logOn, list: logList, add: logAdd, set: function (v) { try { localStorage.setItem(LOGON, v ? '1' : '0'); } catch (e) {} }, clear: function () { try { localStorage.removeItem(LOGKEY); } catch (e) {} } };
  function logHtml() {
    return '<div class="ch-say" style="margin-top:8px;font-size:11.5px;opacity:.85"><label style="cursor:pointer"><input type="checkbox" data-logon' + (logOn() ? ' checked' : '') + '> ' + T('Keep a list of questions I could not answer, on this computer only (no data is saved)', 'जिन सवालों का जवाब नहीं मिला उनकी सूची इसी कंप्यूटर पर रखें (कोई डेटा सेव नहीं होता)') + '</label>' +
      (logList().length ? ' · <a href="#" data-logdl>' + T('Download the list', 'सूची डाउनलोड करें') + ' (' + logList().length + ')</a> · <a href="#" data-logclr>' + T('Clear', 'मिटाएँ') + '</a>' : '') + '</div>';
  }
  function wireLog(card) {
    var cb = card.querySelector('[data-logon]'); if (cb) cb.onchange = function () { C.unanswered.set(cb.checked); };
    var dl = card.querySelector('[data-logdl]'); if (dl) dl.onclick = function (e) { e.preventDefault(); var b = new Blob([logList().join('\n') + '\n'], { type: 'text/plain;charset=utf-8' }), a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'stellura-unanswered-questions.txt'; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500); };
    var cl = card.querySelector('[data-logclr]'); if (cl) cl.onclick = function (e) { e.preventDefault(); C.unanswered.clear(); cl.parentNode.querySelector('[data-logdl]') && (cl.parentNode.querySelector('[data-logdl]').remove()); cl.remove(); };
  }
  function notUnderstood(q, ctx, u, title, aiTried) {
    var dm = []; try { dm = C.guesses(q, ctx); } catch (e) {} logAdd(q);
    var card = addCard(title, '<div>' + esc(u.res.say && u.res.intent === 'none' && u.res.say !== 'I could not match your words to this file.' ? u.res.say : T('I could not match your words to this file, so I did not calculate anything.', 'मैं आपके शब्द इस फ़ाइल से नहीं मिला सका, इसलिए कुछ नहीं गिना।')) + '</div>' +
      (aiTried ? '<div class="ch-say" style="margin-top:6px">🤖 ' + esc(aiTried) + '</div>' : '') +
      (dm.length ? '<div class="ch-say" style="margin-top:8px"><b>' + T('Did you mean:', 'क्या आपका मतलब यह था:') + '</b></div><div class="ch-acts" style="display:flex;flex-wrap:wrap;gap:6px;margin-top:4px">' + dm.map(function (g) { return chip(g[0], g[1]); }).join('') + '</div>' : '') +
      '<div class="ch-say" style="margin-top:6px">' + T('Use a column name from the file, for example one of these:', 'फ़ाइल के किसी कॉलम का नाम लिखें, जैसे इनमें से कोई:') + ' ' + esc(ctx.H.slice(0, 8).join(', ')) + '</div>' + choicesHtml(u.res, q) + exChips((u.res.examples && u.res.examples.length ? u.res.examples : examples(ctx))) + logHtml());
    wire(card); wireLog(card);
    return Promise.resolve();
  }

  // ------------------------------------------------------------ the optional local AI model (quantized, runs on this computer)
  // It is asked only when the rules above could not read the question. It sees the column names and the
  // listed values of the file (never the rows) and returns a plan: what to count, by which column, for which
  // values. The server keeps the plan to real columns and values; the app then counts the answer itself.
  C.ai = { available: false, model: null, checked: null };
  C.ai.check = function () {
    if (!C.ai.checked) C.ai.checked = fetch('/api/ai/status').then(function (r) { return r.json(); }).then(function (st) { C.ai.available = !!st.available; C.ai.model = st.model; return C.ai; }).catch(function () { return C.ai; });
    return C.ai.checked;
  };
  function aiCols(ctx) {
    return ctx.cat.map(function (c) {
      var num = c.p.numeric && (c.measure || !c.vals);
      return { name: c.name, kind: c.p.date ? 'date' : num ? 'number' : 'category', values: (c.vals || []).slice(0, 40) };
    });
  }
  C.ai.body = function (q, ctx) {
    var hints = [];
    if (/[a-z]/i.test(q)) try { (HI.hinglish(q, ctx.H, ctx.cat).subs || []).forEach(function (x) { hints.push(x.from + ' = ' + x.to); }); } catch (e) { /* hints only help */ }
    return { question: q, columns: aiCols(ctx), hints: hints.join(', ') };
  };
  C.ai.read = function (q, ctx) {
    return fetch('/api/ai/read', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(C.ai.body(q, ctx)) })
      .then(function (r) { return r.json(); }).then(function (r) { if (r.error) throw new Error(r.error); return r; });
  };
  // every column of the plan is one the question mentions (by name, a synonym or one of its values); a trend may use the date column
  C.ai.grounded = function (p, rres, ctx) {
    var ok = {}; (rres && rres.cols || []).forEach(function (n) { ok[n] = 1; }); (rres && rres.vals || []).forEach(function (v) { if (ctx.H[v.col] != null) ok[ctx.H[v.col]] = 1; });
    var need = [p.measure, p.intent === 'trend' ? null : p.by].concat((p.filters || []).map(function (f) { return f.column; }));
    return need.every(function (c) { return c == null || ok[c]; });
  };
  C.ai.toIntent = function (ctx, p) {
    var ix = function (n) { return n == null ? -1 : ctx.H.indexOf(n); }, m = ix(p.measure), b = ix(p.by);
    var conds = (p.filters || []).map(function (f) { return { col: ix(f.column), value: f.value }; }).filter(function (c) { return c.col >= 0; });
    var I = { intent: p.intent, fn: p.fn || 'avg', sort: p.sort === 'asc' ? 'asc' : 'desc', conds: conds, vals: conds.slice(), conf: 1, ai: true };
    if (p.intent === 'agg') I.y = m; else if (p.intent === 'distinct') I.y = b; else if (p.intent === 'count_by') I.x = b;
    else if (p.intent === 'agg_by' || p.intent === 'top' || p.intent === 'trend') { I.y = m; I.x = b; }
    else if (p.intent === 'corr') { I.y = m; I.x = b; } else if (p.intent === 'dist') I.x = m;
    var q = function (i) { return '“' + ctx.H[i] + '”'; }, fe = { sum: 'total', avg: 'average', median: 'median' }[I.fn], fh = { sum: 'कुल', avg: 'औसत', median: 'माध्यिका' }[I.fn];
    var say = {
      agg: [fe ? 'the ' + fe + ' of ' + q(I.y) : '', fh + ' ' + q(I.y)], count: ['the number of rows', 'पंक्तियों की संख्या'],
      distinct: ['how many different values ' + q(I.y) + ' has', q(I.y) + ' के अलग-अलग मान कितने हैं'],
      count_by: ['the number of rows for each ' + q(I.x), 'हर ' + q(I.x) + ' की पंक्तियाँ'],
      agg_by: ['the ' + fe + ' of ' + q(I.y) + ' for each ' + q(I.x), 'हर ' + q(I.x) + ' का ' + fh + ' ' + q(I.y)],
      top: ['which ' + q(I.x) + ' has the ' + (I.sort === 'asc' ? 'lowest ' : 'highest ') + fe + ' ' + q(I.y), 'किस ' + q(I.x) + ' का ' + fh + ' ' + q(I.y) + (I.sort === 'asc' ? ' सबसे कम' : ' सबसे अधिक') + ' है'],
      trend: ['the ' + fe + ' of ' + q(I.y) + ' over ' + q(I.x), q(I.x) + ' के साथ ' + fh + ' ' + q(I.y)],
      corr: ['whether ' + q(I.y) + ' and ' + q(I.x) + ' move together', 'क्या ' + q(I.y) + ' और ' + q(I.x) + ' साथ बदलते हैं'],
      dist: ['how ' + q(I.x) + ' is spread', q(I.x) + ' का फैलाव']
    }[I.intent] || ['', ''];
    I.say = T('You want ' + say[0], 'आप ' + say[1] + ' जानना चाहते हैं') + (conds.length ? T(', only where ', ', केवल जहाँ ') + condText(ctx, conds) : '') + '.';
    return I;
  };
  // The model may only put the question into one plain sentence; the rules then read THAT sentence and the app counts the answer.
  // Always shown first, with Yes / No, because a rewrite is a bigger guess than a plan. A rewritten sentence is never sent back to the model.
  function askRewrite(q, ctx, u, title, r) {
    var card = addCard(title, '<div>🤖 ' + T('I read your question as:', 'मैंने आपका प्रश्न इस तरह पढ़ा:') + '<br><b>“' + esc(r.plan.sentence) + '”</b></div>' +
      '<div class="ch-acts"><button class="tb-btn primary" data-yes="1">✔ ' + T('Yes, answer this', 'हाँ, इसका उत्तर दें') + '</button><button class="tb-btn" data-nope="1">' + T('No', 'नहीं') + '</button></div>' +
      '<div class="ch-say">' + T('Read by the local AI model (' + esc(r.model || '') + ', ' + r.seconds + ' s). The numbers are still counted by the app from your rows.', 'स्थानीय AI मॉडल ने पढ़ा। संख्याएँ फिर भी ऐप आपकी पंक्तियों से गिनता है।') + '</div>');
    card.querySelector('[data-yes]').onclick = function () {
      card.querySelector('.ch-acts').remove(); C.ai.noRetry = true;
      var done = function () { C.ai.noRetry = false; };
      return Promise.resolve(answer(r.plan.sentence, ctx, null, false)).then(done, done);
    };
    card.querySelector('[data-nope]').onclick = function () { card.querySelector('.ch-acts').innerHTML = '<span class="ch-say">' + T('Then please say it another way, or name the columns.', 'तब कृपया दूसरे तरीके से लिखें, या कॉलम का नाम लिखें।') + '</span>'; };
    scrollDown(); return Promise.resolve();
  }
  function askModel(q, ctx, u, title) {
    var card = addCard(title, '<div class="ch-say">🤖 ' + T('The built-in rules could not read this, so the local AI model is reading it (a few seconds)…', 'नियम इसे नहीं पढ़ सके, इसलिए स्थानीय AI मॉडल पढ़ रहा है (कुछ सेकंड)…') + '</div>');
    return C.ai.read(q, ctx).then(function (r) {
      card.remove();
      if (!r.plan || r.plan.intent === 'none') return notUnderstood(q, ctx, u, title, T('The local AI model could not read it either' + (r.problems && r.problems.length ? ' (' + r.problems.join('; ') + ')' : '') + '.', 'स्थानीय AI मॉडल भी इसे नहीं पढ़ सका।'));
      if (r.plan.intent === 'rewrite') return askRewrite(q, ctx, u, title, r);
      var I = C.ai.toIntent(ctx, r.plan), pre = { res: I, nq: q, read: null, follow: false, type: wantType(q), ai: r };
      if (C.ai.grounded(r.plan, u.res, ctx)) return answer(q, ctx, pre);
      // the model chose a column the question does not mention: ask before answering
      var c2 = addCard(title, '<div>🤖 ' + T('I am not sure I read this right. Did you mean:', 'मुझे पक्का नहीं कि मैंने सही पढ़ा। क्या आपका मतलब है:') + '</div><div class="ch-head-line">' + esc(I.say) + '</div>' +
        '<div class="ch-acts"><button class="tb-btn primary" data-yes="1">✔ ' + T('Yes, show it', 'हाँ, दिखाएँ') + '</button><button class="tb-btn" data-nope="1">' + T('No', 'नहीं') + '</button></div>');
      c2.querySelector('[data-yes]').onclick = function () { c2.querySelector('.ch-acts').remove(); answer(q, ctx, pre); };
      c2.querySelector('[data-nope]').onclick = function () { c2.querySelector('.ch-acts').innerHTML = '<span class="ch-say">' + T('Then please name the column, for example: ', 'तब कृपया कॉलम का नाम लिखें, जैसे: ') + esc(ctx.H.slice(0, 4).join(', ')) + '</span>'; };
      scrollDown(); return Promise.resolve();
    }).catch(function (e) { card.remove(); return notUnderstood(q, ctx, u, title, T('The local AI model is not working: ', 'स्थानीय AI मॉडल नहीं चल रहा: ') + e.message); });
  }


  // ------------------------------------------------------------ the agent: instructions that change the table
  // Read -> shown back in words with the real numbers and a few matching rows -> "Do it" -> one Undo step.
  var AG = STL.agent, ACTS = ['color', 'bold', 'filter', 'delete', 'flag', 'set', 'download', 'clear'];   // a follow-up may reuse the last rows for these
  function follows(plan) { return plan.conds.length === 0 && plan.scope.kind === 'all' && !plan.lets.length && ACTS.indexOf(plan.action.kind) >= 0; }
  function stepsHtml(steps) { return '<ol class="ch-steps">' + steps.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ol>'; }
  function sampleHtml(ctx, plan, res, order) {
    if (!res.hits.length) return '';
    var pos = {}; order.forEach(function (ri, k) { pos[ri] = k + 1; });
    var cols = []; plan.lets.forEach(function (l) { cols.push(l.col); }); plan.conds.forEach(function (c) { if (c.col != null) cols.push(c.col); if (c.col2 != null) cols.push(c.col2); });
    (plan.action.cols || []).forEach(function (c) { cols.push(c); }); cols = cols.filter(function (c, i) { return c != null && c < ctx.H.length && cols.indexOf(c) === i; }).slice(0, 4);
    if (!cols.length) cols = ctx.H.map(function (_, i) { return i; }).slice(0, 4);
    var rows = res.hits.slice(0, 5).map(function (ri) { return '<tr><td>' + pos[ri] + '</td>' + cols.map(function (c) { return '<td>' + esc(ctx.R[ri][c]) + '</td>'; }).join('') + '</tr>'; }).join('');
    return '<table class="ch-tbl"><tr><th>' + T('Row', 'पंक्ति') + '</th>' + cols.map(function (c) { return '<th>' + AG.letter(c) + ' · ' + esc(ctx.H[c]) + '</th>'; }).join('') + '</tr>' + rows + '</table>' +
      (res.hits.length > 5 ? '<div class="ch-say">' + T('… and ' + fmt(res.hits.length - 5) + ' more', '… और ' + fmt(res.hits.length - 5)) + '</div>' : '');
  }
  function agentAnswer(q, ctx, plan, title) {
    if (ctx.big) {
      addCard(title, '<div>' + T('This file is open in Large File mode (' + fmt(BIG.total) + ' rows): it is read through the engine and cannot be coloured or edited cell by cell.', 'यह फ़ाइल बड़ी फ़ाइल मोड में खुली है (' + fmt(BIG.total) + ' पंक्तियाँ): इसे इंजन से पढ़ा जाता है, सेल-दर-सेल रंगा या बदला नहीं जा सकता।') + '</div><div class="ch-say" style="margin-top:6px">' +
        T('Ask questions about it here (totals, counts, “by …”), or filter it in the Large File view and use “Open in table” for a part of it — then I can colour and edit that part.', 'यहाँ प्रश्न पूछें (कुल, गिनती, “… के अनुसार”), या बड़ी फ़ाइल दृश्य में फ़िल्टर करके उसका एक हिस्सा “तालिका में खोलें” — फिर मैं उस हिस्से को रंग और बदल सकता हूँ।') + '</div>');
      return Promise.resolve();
    }
    var C2 = { H: ctx.H, R: ctx.R, cat: ctx.cat, view: AG.view() }, hi = isHi();
    if (plan.action.kind === 'unfilter') {                                                     // nothing to check: every row is shown again at once
      var was = typeof filteredData !== 'undefined' && filteredData ? filteredData.length : null, o0 = AG.apply(plan, liveView(ctx.cat), { hits: [], rows: [], lets: [] });
      var cu = addCard(title, '<div class="ch-ok">✔ ' + esc(was === null ? T('All ' + fmt(rawData.length) + ' rows are already shown.', 'सभी ' + fmt(rawData.length) + ' पंक्तियाँ पहले से दिख रही हैं।') : T('Showing all ' + fmt(rawData.length) + ' rows again (the filter showed ' + fmt(was) + ').', 'सभी ' + fmt(rawData.length) + ' पंक्तियाँ फिर दिख रही हैं (फ़िल्टर में ' + fmt(was) + ' थीं)।')) + '</div>');
      wire(cu); C.lastAgent = null; return Promise.resolve(o0);
    }
    if (C.lastAgent && follows(plan)) { var b = C.lastAgent.plan; plan = Object.assign({}, b, { action: plan.action, text: q }); if (!plan.action.cols && !plan.action.row) { if (b.action.cols) plan.action.cols = b.action.cols; else plan.action.row = true; } plan.followed = true; }
    var probs = AG.check(plan, C2);
    if (probs.length) {
      var c0 = addCard(title, '<div>' + T('I understood this much:', 'मैं इतना समझा:') + '</div>' + stepsHtml(AG.describe(plan, C2, null, hi)) +
        '<div class="big-err">' + T('I still need to know: ', 'मुझे अभी यह जानना है: ') + esc(probs.join('; ')) + '. ' + T('Nothing was changed.', 'कुछ नहीं बदला गया।') + '</div>' +
        '<div class="ch-say" style="margin-top:6px">' + T('For example: ', 'उदाहरण: ') + '<i>' + esc(T('take the first 100 rows, average of column I, and where column E is above that colour column D blue', 'पहली 100 पंक्तियों में कॉलम I का औसत निकालो और जहाँ कॉलम E उससे अधिक हो वहाँ कॉलम D को नीला करो')) + '</i></div>');
      wire(c0); return Promise.resolve();
    }
    var order = AG.order(), res = AG.evaluate(plan, C2, order), steps = AG.describe(plan, C2, res, hi), kind = plan.action.kind;
    var head = '<div>' + (plan.followed ? '<i>' + T('Same rows as your last instruction.', 'आपके पिछले निर्देश वाली पंक्तियाँ।') + '</i> ' : '') + (AG.changes(plan) ? T('Here is what I will do:', 'मैं यह करूँगा:') : T('Here is what I worked out:', 'मैंने यह निकाला:')) + '</div>' + stepsHtml(steps);
    if (!AG.changes(plan)) {
      var big = kind === 'report' && res.lets.length ? res.lets.map(function (l) { return '<div class="ch-head-line">' + esc((hi ? { avg: 'औसत', sum: 'कुल', max: 'अधिकतम', min: 'न्यूनतम', median: 'माध्यिका' } : { avg: 'Average', sum: 'Total', max: 'Highest', min: 'Lowest', median: 'Median' })[l.fn] + ' — ' + AG.letter(l.col) + ' · ' + ctx.H[l.col]) + '</div><div class="ch-big">' + num2(l.value) + '</div>'; }).join('')
        : '<div class="ch-big">' + fmt(res.hits.length) + T(' rows', ' पंक्तियाँ') + ' <small>(' + T('of ', '/ ') + fmt(res.rows.length) + ')</small></div>';
      var c1 = addCard(title, head + big + (kind === 'count' ? sampleHtml(ctx, plan, res, order) : '') +
        '<div class="ch-acts">' + (res.hits.length && plan.conds.length ? chip(T('Show only these rows', 'केवल ये पंक्तियाँ दिखाएँ'), 'show only them') + chip(T('Colour them yellow', 'इन्हें पीला करें'), 'colour them yellow') : '') + '</div>');
      if (STL.dl && STL.dl.attach) STL.dl.attach(c1, title); wire(c1); C.lastAgent = { plan: plan }; scrollDown(); return Promise.resolve();
    }
    if (!res.hits.length && kind !== 'sort' && kind !== 'clear') {
      var c2 = addCard(title, head + '<div class="big-err">' + T('No row matches, so nothing was changed.', 'कोई पंक्ति मेल नहीं खाती, इसलिए कुछ नहीं बदला।') + '</div>'); wire(c2); return Promise.resolve();
    }
    var danger = kind === 'delete', card = addCard(title, head + sampleHtml(ctx, plan, res, order) +
      (danger ? '<div class="big-err">' + T(fmt(res.hits.length) + ' rows will be removed from the table. You can undo it.', fmt(res.hits.length) + ' पंक्तियाँ तालिका से हटेंगी। आप इसे पूर्ववत (Undo) कर सकते हैं।') + '</div>' : '') +
      '<div class="ch-acts"><button class="tb-btn primary' + (danger ? ' ch-danger' : '') + '" data-do="1">✔ ' + T('Do it', 'करें') + '</button><button class="tb-btn" data-no="1">' + T('Cancel', 'रद्द करें') + '</button></div>');
    C.lastAgent = { plan: plan };
    card.querySelector('[data-no]').onclick = function () { card.querySelector('.ch-acts').innerHTML = '<span class="ch-say">' + T('Cancelled — nothing was changed.', 'रद्द — कुछ नहीं बदला।') + '</span>'; };
    card.querySelector('[data-do]').onclick = function () {
      var acts = card.querySelector('.ch-acts');
      try {
        // the table may have changed since the preview: work it out again on what is there now
        var C3 = liveView(ctx.cat), o2 = AG.order(), r2 = AG.evaluate(plan, C3, o2);
        if (kind === 'download') { AG.download(r2.hits, title); acts.innerHTML = '<span class="ch-say">⬇ ' + T('The Excel file is being made.', 'एक्सेल फ़ाइल बन रही है।') + '</span>'; return; }
        var out = AG.apply(plan, C3, r2);
        var what = { color: T(fmt(out.changed) + ' cells coloured', fmt(out.changed) + ' सेल रंगे गए'), bold: T(fmt(out.changed) + ' cells made bold', fmt(out.changed) + ' सेल मोटे किए'), clear: T(fmt(out.changed) + ' cell formats removed', fmt(out.changed) + ' सेल का रंग/bold हटाया'),
          set: T(fmt(out.changed) + ' cells written', fmt(out.changed) + ' सेल में लिखा'), flag: T('Column “' + out.name + '” added (' + fmt(out.changed) + ' rows marked)', 'कॉलम “' + out.name + '” जोड़ा (' + fmt(out.changed) + ' पंक्तियाँ चिह्नित)'),
          calc: T('Column “' + out.name + '” added (' + fmt(out.changed) + ' rows)', 'कॉलम “' + out.name + '” जोड़ा (' + fmt(out.changed) + ' पंक्तियाँ)'),
          delete: T(fmt(out.changed) + ' rows deleted', fmt(out.changed) + ' पंक्तियाँ हटाई गईं'), filter: T('Showing ' + fmt(out.changed) + ' rows', fmt(out.changed) + ' पंक्तियाँ दिख रही हैं'), sort: T('Table sorted', 'तालिका क्रम में लगाई') }[kind];
        acts.innerHTML = '<span class="ch-ok">✔ ' + esc(what) + '</span><button class="tb-btn" data-undo="1">↶ ' + T('Undo', 'पूर्ववत') + '</button>' +
          (['color', 'bold', 'set', 'flag', 'calc'].indexOf(kind) >= 0 ? '<button class="tb-btn" data-xl="1">⬇ ' + T('Excel with these changes', 'इन बदलावों के साथ एक्सेल') + '</button>' : '') +
          (kind === 'filter' ? '<button class="tb-btn" data-all="1">' + T('Show all rows again', 'सभी पंक्तियाँ फिर दिखाएँ') + '</button>' : (r2.hits.length && kind !== 'delete' && kind !== 'sort' ? chip(T('Show only these rows', 'केवल ये पंक्तियाँ दिखाएँ'), 'show only them') : ''));
        acts.querySelector('[data-undo]').onclick = function () { if (typeof undoAction === 'function') undoAction(); acts.innerHTML = '<span class="ch-say">↶ ' + T('Undone.', 'पूर्ववत किया।') + '</span>'; };
        var xl = acts.querySelector('[data-xl]'); if (xl) xl.onclick = function () { if (typeof showExportExcelDialog === 'function') showExportExcelDialog(); };
        var al = acts.querySelector('[data-all]'); if (al) al.onclick = function () { filteredData = null; renderTable(); try { updateStatus(); } catch (e) { /* status */ } al.remove(); };
        wire(card);
      } catch (e) { acts.innerHTML = '<div class="big-err">' + esc(e.message) + '</div>'; }
    };
    scrollDown();
    return Promise.resolve();
  }

  // ------------------------------------------------------------ entry points
  if (STL.actions) STL.actions.push({ en: 'Chat with your data (English, हिंदी, Hinglish)', hi: 'डेटा से बातचीत (अंग्रेज़ी, हिंदी, हिंग्लिश)', kw: 'chat ask question talk baat cheet poochho sawal hinglish hindi bot assistant', run: function () { STL.openChat(); }, group: 'Analyse' });
  function fab() {
    if ($('chatFab')) return; ensureCss(); var b = document.createElement('button'); b.id = 'chatFab'; b.type = 'button'; b.innerHTML = '💬 ' + T('Chat', 'बातचीत'); b.title = T('Chat with your data', 'डेटा से बातचीत');
    b.onclick = function () { STL.openChat(); }; document.body.appendChild(b);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fab); else fab();
})(typeof window !== 'undefined' ? window : globalThis);
