/*
 * The chat's “analyst” skills: what a person asks an analyst after the first numbers, answered offline from the rows (no AI model, every number is added up by the app).
 *   BRIEF     "what should I look at first?", "tell me something interesting", "give me a summary of this file", "is file mein kya khaas hai"
 *   WHY       "why did sales go up in October?", "bikri october mein kyon badhi", "बिक्री क्यों गिरी"   -> the change between two months, split by crop / district / …, and by quantity vs rate
 *   COMPARE   "compare जीरा and गेहूं", "जीरा vs गेहूं sales"                                        -> side by side: every number, and month by month
 *   DIRECTION "is any crop falling?", "which district is rising month by month"                    -> each group's own trend, falling / steady / rising
 *   RANK      "which month had the lowest sales", "top 5 districts by profit"                      -> a ranked list (months included, a number of rows honoured)
 *   COUNT     "how many transactions had payment delay more than 10 days"                          -> a count of the rows that pass a test on a number
 * Each answer ends with buttons for the next question, and asks back (with buttons) when a name is missing instead of guessing.
 *   STL.insight.read(question, ctx) -> null | {kind, ...}     STL.insight.answer(question, ctx, read, title) -> Promise
 */
(function (root) {
  'use strict';
  var STL = root.STL, U = STL && STL.ui; if (!STL || !U || !STL.charts || !STL.ask || !STL.ratioGrowth || !STL.ratioGrowth.util) return;
  var CH = STL.charts, A = STL.ask, T = U.T, esc = U.esc, RG = STL.ratioGrowth, K = RG.util, IA = STL.insight = {};
  var plain = K.plain, pos = K.pos, nameIs = K.nameIs, QTYW = ['quantity', 'qty', 'matra', 'मात्रा', 'units', 'volume', 'weight'];

  // ---------------------------------------------------------------- what is being asked
  var BRIEF = /\bwhat\s+(?:should|do|can)\s+i\s+(?:look|check|see|start|focus)|\bwhere\s+(?:should|do)\s+i\s+start|\bsomething\s+interesting|\banything\s+(?:interesting|unusual|odd|important|useful)|\b(?:any|key|main|top)\s+(?:insights?|findings?|highlights?|takeaways?)|\binsights?\b|\b(?:the\s+)?(?:key|main|top)\s+highlights?\b|\b(?:summar(?:y|ise|ize)|overview)\b.*\b(?:file|data|sheet|this|everything)\b|\b(?:file|data|sheet)\b.*\b(?:summar(?:y|ise|ize)|overview)\b|\bgive\s+me\s+(?:a\s+|an\s+)?(?:summary|overview)\b|\bbrief\s+me\b|\bkya\s+(?:dekhna|khaas|khas)|\bkuch\s+(?:khaas|khas|interesting)|\bmukhya\s+baat|\bfile\s+(?:ka\s+)?saransh\b|सारांश|मुख्य\s+बातें|कुछ\s+खास|क्या\s+(?:देखना|खास)|दिलचस्प/i;
  var WHY = /\bwhy\b|\bwhat\s+(?:caused|drove|led\s+to|made|happened\s+to)\b|\breason\s+(?:for|behind)\b|\bkyun\b|\bkyon\b|\bkaran\b|\bwajah\b|\bkaise\s+(?:badh|ghat|gir)|क्यों|कारण|वजह/i;
  var CHANGE = /\b(go|goes|went|gone|going|rise|rises|rose|risen|fall|falls|fell|fallen|drop|drops|dropped|increase[ds]?|decrease[ds]?|up|down|high|higher|low|lower|jump(?:ed)?|spike[ds]?|dip(?:ped)?|decline[ds]?|grew|grow|grown|change[ds]?|improve[ds]?|worsen(?:ed)?|badh\w*|ghat\w*|gir\w*|kam|zyada|jyada)\b|बढ़|घट|कम\b|ज्यादा|ज़्यादा|गिर|उछाल|बदल|तेज़ी|मंदी/i;
  var UPW = /\b(up|rise[ns]?|rose|risen|increase[ds]?|jump(?:ed)?|spike[ds]?|higher|high|grew|grow|improve[ds]?|badh\w*|zyada|jyada)\b|बढ़|ज्यादा|ज़्यादा|उछाल|तेज़ी/i, DOWNW = /\b(down|fall[s]?|fell|fallen|drop(?:s|ped)?|decrease[ds]?|dip(?:ped)?|decline[ds]?|lower|low|ghat\w*|gir\w*|kam)\b|घट|कम\b|गिर|मंदी/i;
  var COMPARE = /\b(compare|compared|comparison|versus|vs\.?|v\/s|difference\s+between|against|tulna)\b|तुलना|बनाम/i;
  var FALLING = /\b(fall|falling|declin\w+|decreas\w+|drop\w*|shrink\w*|downward|downhill|weaken\w*|sinking|ghat\w*|gir\w*)\b|घट|गिरावट|गिर/i, RISING = /\b(rising|growing|increas\w+|upward|uphill|improv\w+|strengthen\w*|badh\w*)\b|बढ़|बढ़त/i;
  var TRENDW = /\b(trend\w*|direction|month\s*by\s*month|over\s+time|monthly|steadily|consistently)\b|रुझान|महीने\s*दर|ट्रेंड/i, ANYW = /\b(any|which|is\s+there|are\s+there|koi|kaun|kaunsa|kaunse)\b|कोई|कौन|कौनसा|कौन-सा/i;
  var HIW = /\b(most|highest|max(?:imum)?|best|top|biggest|largest|greatest|peak|zyada|jyada|adhik|sabse\s+(?:zyada|jyada|adhik|bada)|better|strongest)\b|सबसे\s*(?:ज़्यादा|ज्यादा|अधिक|बड़ा|अच्छा)|अधिकतम|सर्वाधिक/i, LOW = /\b(least|lowest|min(?:imum)?|worst|bottom|smallest|fewest|weakest|kam|sabse\s+(?:kam|chhota|chota))\b|सबसे\s*(?:कम|छोटा|खराब)|न्यूनतम|सबसे\s+कम/i;
  var COUNTW = /\b(how\s+many|number\s+of|count|kitne|kitni|kitna)\b|कितने|कितनी|गिनती|संख्या/i;
  var CMP = [[/\b(?:more\s+than|greater\s+than|higher\s+than|above|over|exceed(?:s|ing)?|beyond|bigger\s+than|longer\s+than|at\s+least)\b|से\s*(?:ज़्यादा|ज्यादा|अधिक|ऊपर)/i, '>'], [/\b(?:less\s+than|lower\s+than|below|under|smaller\s+than|shorter\s+than|at\s+most|within)\b|से\s*(?:कम|नीचे)/i, '<']];
  var ROWW = /\b(transactions?|rows?|records?|entries|entry|orders?|sales\s+entries|lenden|lines?|cases?|deals?|bills?|invoices?|visits?|trips?|people|persons?)\b|लेनदेन|पंक्ति|रिकॉर्ड|प्रविष्टि|बिल/i;

  // ---------------------------------------------------------------- small helpers
  function groupCols(ctx) { return ctx.cat.filter(function (c) { return c.cat && c.catOk && !c.measure && !c.date && c.vals && c.vals.length >= 2 && c.vals.length <= 60; }); }
  function monthKey(v) { var ms = CH.dateMs(v); if (ms === null) return null; var d = new Date(ms); return d.getUTCFullYear() + '-' + ('0' + (d.getUTCMonth() + 1)).slice(-2); }
  var NOSUM = ['day', 'days', 'din', 'दिन', 'rate', 'दर', 'price', 'percent', 'pct', 'ratio', 'moisture', 'humidity', 'नमी', 'age', 'score', 'rating', 'delay', 'देरी', 'temperature', 'speed', 'distance'];      // numbers that are averaged, never added up
  function fnOf(c) { try { if (c.words && c.words.some(function (w) { return NOSUM.some(function (n) { return A.sameWord(w, n); }); })) return 'avg'; return CH.fnFor(c.p) === 'avg' ? 'avg' : 'sum'; } catch (e) { return 'sum'; } }
  function defaultMeasure(ctx) { var ms = K.measures(ctx); return ms.filter(function (c) { return nameIs(c, K.SALEW); })[0] || ms.filter(function (c) { return nameIs(c, K.PROFITW); })[0] || ms.filter(function (c) { return fnOf(c) === 'sum'; })[0] || ms[0] || null; }
  function agg(list, y, fn) { var s = 0, n = 0; list.forEach(function (rd) { var x = CH.num(rd[y]); if (x !== null) { s += x; n++; } }); return fn === 'avg' ? (n ? s / n : null) : s; }
  function fmt(n) { if (n === null || n === undefined || isNaN(n)) return '–'; var a = Math.abs(n); return plain(n, a >= 1000 ? 0 : a >= 100 ? 1 : 2).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, ''); }
  function sgn(n) { return (n >= 0 ? '+' : '−') + fmt(Math.abs(n)); }
  function pct(n) { return RG.fmtPct(n, true); }
  function byKey(rows, keyFn) { var m = {}, order = []; rows.forEach(function (rd) { var k = keyFn(rd); if (k === null || k === undefined || k === '') return; if (!m[k]) { m[k] = []; order.push(k); } m[k].push(rd); }); return { m: m, order: order }; }
  function chip(label, q) { return '<button class="tb-btn" data-q="' + esc(q) + '">' + esc(label) + '</button>'; }
  function chips(list) { return '<div class="ch-acts" style="margin-top:8px;display:flex;flex-wrap:wrap;gap:6px">' + list.map(function (x) { return chip(x[0], x[1]); }).join('') + '</div>'; }
  function bar(v, mx, color) { return '<span style="display:inline-block;height:8px;border-radius:3px;background:' + (color || '#4f7cff') + ';width:' + Math.max(2, Math.round(Math.abs(v) / (mx || 1) * 90)) + 'px;margin-right:6px;vertical-align:middle"></span>'; }
  function used(ctx, n, cols) { return '<div class="ch-used">🧾 ' + esc(T('What this used: ', 'इसमें क्या लिया: ') + plain(n) + T(' rows', ' पंक्तियाँ') + ' · ' + T('columns: ', 'कॉलम: ') + cols.map(function (i) { return '“' + ctx.H[i] + '”'; }).join(', ')) + '</div>'; }
  function table(head, rows, align) {
    return '<div class="ch-tbl"><table style="width:100%;border-collapse:collapse;font-size:12px"><thead><tr>' + head.map(function (h, i) { return '<th style="text-align:' + (align && align[i] || 'left') + '">' + esc(h) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      rows.map(function (r) { return '<tr>' + r.map(function (c, i) { return '<td style="text-align:' + (align && align[i] || 'left') + '">' + (c && c.html !== undefined ? c.html : esc(c)) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>';
  }
  function prep(q, ctx) { return K.prepare(q, ctx); }
  function measureOf(ctx, text, notCols) { var n = K.columnsNamed(ctx, text).filter(function (c) { return !notCols || notCols.indexOf(c.i) < 0; })[0]; return n || null; }
  function groupNamed(ctx, qw) { return groupCols(ctx).filter(function (c) { return pos(c, qw) < 99; }).sort(function (a, b) { return pos(a, qw) - pos(b, qw); }); }
  function askMeasure(ctx, q, say) {      // ask back: which number?
    var ms = K.measures(ctx).slice(0, 6); return { kind: 'ask', say: say, buttons: ms.map(function (c) { return [c.name, q + ' ' + c.name]; }) };
  }

  // ---------------------------------------------------------------- reading the question
  IA.read = function (q, ctx) {
    if (!ctx || !ctx.cat || ctx.big || !ctx.R || !ctx.R.length) return null;
    try { var pl = STL.agent && STL.agent.read ? STL.agent.read(q, ctx) : null; if (pl && pl.ok && pl.command) return null; } catch (e) { /* the agent decides about row actions: colour, filter, delete … */ }
    var raw = String(q || ''), text = prep(raw, ctx), both = raw + ' ' + text, qw = A.words(text), dcs = K.dateCols(ctx), dc = dcs[0] || null;
    if (/\b(add|create|insert|new|naya|nayi|jodo)\s+(a\s+)?(new\s+)?column\b|कॉलम\s*जोड़/i.test(raw)) return null;
    if (/\b(dashboard|headline|chart\s*\d|kpi)\b|डैशबोर्ड|मुख्य\s*संख्या|हेडलाइन/i.test(both)) return null;
    var named = K.columnsNamed(ctx, text), grp = groupNamed(ctx, qw);
    var hasBy = /\b(by|per|for\s+each|each|wise)\b|के\s*अनुसार|अनुसार|के\s*हिसाब|वार\b/i.test(both);

    // BRIEF
    if (BRIEF.test(both) && !named.length && !hasBy) return { kind: 'brief' };

    // COUNT … where a number passes a test
    if (COUNTW.test(both) && (ROWW.test(both) || named.length) && !hasBy) {
      var op = null; CMP.forEach(function (c) { if (!op && (c[0].test(raw) || c[0].test(text))) op = c[1]; });
      var nm = /(?:^|[^\w.])(\d[\d,]*(?:\.\d+)?)(?=\s*(?:days?|din|दिन|%|rs|₹|rupees?|kg|quintals?|units?|times|se\b|से|$|[\s?.!,]))/i.exec(text.replace(/(\d),(\d{3})/g, '$1$2'));
      var tcol = named.filter(function (c) { return nameIs(c, K.SALEW) || true; })[0];
      if (op && nm && tcol) return { kind: 'countwhere', col: tcol.i, op: op, value: parseFloat(nm[1].replace(/,/g, '')), text: raw };
    }

    // WHY — only with a number and a date column to look at over time
    if (dc && WHY.test(both) && CHANGE.test(both)) {
      var y = named.filter(function (c) { return c.i !== dc.i; })[0];
      var mi = K.monthsIn(text), mo = K.monthsIn(raw);
      var months = mi.months.length ? mi.months : mo.months, iso = mi.iso.length ? mi.iso : mo.iso;
      if (!y) return askMeasure(ctx, raw, T('Which number do you want me to explain?', 'किस संख्या का कारण जानना है?'));
      return { kind: 'why', y: y.i, t: dc.i, months: months, iso: iso, up: UPW.test(both) && !DOWNW.test(both), down: DOWNW.test(both) && !UPW.test(both), peak: HIW.test(both) || /\bpeak\b|\bspike|उछाल/i.test(both), trough: LOW.test(both) || /\bdip\b|\blow\b/i.test(both), text: raw };
    }

    // COMPARE two values of one column
    if (COMPARE.test(both) && groupCols(ctx).length) {
      var low = text.toLowerCase(), found = [];
      groupCols(ctx).forEach(function (c) { var hit = c.vals.filter(function (v) { var t = String(v).trim().toLowerCase(); return t.length >= 2 && low.indexOf(t) >= 0; }); if (hit.length) found.push({ col: c, vals: hit }); });
      var two = found.filter(function (f) { return f.vals.length >= 2; })[0];
      if (two) { var ord = two.vals.slice().sort(function (a, b) { return low.indexOf(String(a).toLowerCase()) - low.indexOf(String(b).toLowerCase()); }); return { kind: 'compare', col: two.col.i, a: ord[0], b: ord[1], y: (named.filter(function (c) { return c.i !== two.col.i; })[0] || {}).i }; }
      if (found.length === 1) return { kind: 'ask', say: T('Compare “' + found[0].vals[0] + '” with which other “' + found[0].col.name + '”?', '“' + found[0].vals[0] + '” की तुलना किस अन्य “' + found[0].col.name + '” से करें?'), buttons: found[0].col.vals.filter(function (v) { return v !== found[0].vals[0]; }).slice(0, 6).map(function (v) { return [String(v), 'compare ' + found[0].vals[0] + ' and ' + v]; }) };
    }

    // DIRECTION — which groups are rising or falling
    if (dc && (FALLING.test(both) || RISING.test(both)) && (TRENDW.test(both) || (ANYW.test(both) && grp.length)) && !WHY.test(both)) {
      var yy = named.filter(function (c) { return c.i !== dc.i; })[0] || defaultMeasure(ctx); if (!yy) return null;
      var gs = grp.length ? grp.slice(0, 1) : groupCols(ctx).slice(0, 2);
      if (gs.length) return { kind: 'direction', y: yy.i, t: dc.i, groups: gs.map(function (g) { return g.i; }), want: FALLING.test(both) && !RISING.test(both) ? 'down' : RISING.test(both) && !FALLING.test(both) ? 'up' : 'both' };
    }

    // RANK — “which month had the lowest sales”, “top 5 districts by profit”
    var sup = HIW.test(both) ? 'hi' : LOW.test(both) ? 'lo' : null, topn = /\b(top|bottom|first|last|best|worst)\s+(\d{1,3})\b|\b(\d{1,3})\s+(best|worst|top|bottom)\b/i.exec(both);
    if (sup || topn) {
      var wantMonth = dc && pos(dc, qw) < 99 && !hasBy, gg = wantMonth ? null : grp[0];
      var N = topn ? parseInt(topn[2] || topn[3], 10) : null; if (topn && /bottom|worst|last/i.test(topn[1] || topn[4] || '')) sup = 'lo'; if (topn && !sup) sup = 'hi';
      if ((wantMonth || (gg && (N || (ROWW.test(both) && !named.length)))) && !/\btrend\b/i.test(both)) {
        var ym = named.filter(function (c) { return !(dc && c.i === dc.i); })[0] || null, rows = ROWW.test(both) && !ym;
        if (!ym && !rows) ym = defaultMeasure(ctx);
        if (ym || rows) return { kind: 'rank', by: wantMonth ? dc.i : gg.i, month: !!wantMonth, y: ym ? ym.i : -1, dir: sup || 'hi', n: N };
      }
    }
    return null;
  };

  // ---------------------------------------------------------------- figures
  function monthTotals(ctx, t, y, rows, fn) {
    var g = byKey(rows || ctx.R, function (rd) { return monthKey(rd[t]); }), keys = g.order.slice().sort();
    return { keys: keys, v: keys.map(function (k) { return agg(g.m[k], y, fn); }), rows: g.m };
  }
  function pickPeriod(keys, want, ends) { if (!want) return null; if (typeof want === 'string') return keys.indexOf(want) >= 0 ? want : null; var f = keys.filter(function (k) { return +k.slice(5) === want; }); return f.length ? f[f.length - 1] : null; }

  function whyFigures(ctx, r) {
    var fn = fnOf(ctx.cat[r.y]), mt = monthTotals(ctx, r.t, r.y, ctx.R, fn), keys = mt.keys, val = {}; keys.forEach(function (k, i) { val[k] = mt.v[i]; });
    if (keys.length < 2) return { err: T('There are fewer than two months in “' + ctx.H[r.t] + '”, so there is nothing to compare.', '“' + ctx.H[r.t] + '” में दो से कम महीने हैं, तुलना नहीं हो सकती।') };
    var named = r.iso.length ? r.iso : r.months, A_ = null, B_ = null, how = '';
    var p1 = named[0] !== undefined ? pickPeriod(keys, named[0]) : null, p2 = named[1] !== undefined ? pickPeriod(keys, named[1]) : null;
    if (p1 && p2) { A_ = p1; B_ = p2; how = 'two'; }
    else if (p1) { var i1 = keys.indexOf(p1); if (i1 > 0) { A_ = keys[i1 - 1]; B_ = p1; how = 'prev'; } else { A_ = p1; B_ = keys[1]; how = 'next'; } }
    else {
      var best = null; for (var i = 1; i < keys.length; i++) { var d = val[keys[i]] - val[keys[i - 1]]; if (r.up && d <= 0) continue; if (r.down && d >= 0) continue; if (!best || Math.abs(d) > Math.abs(best.d)) best = { a: keys[i - 1], b: keys[i], d: d }; }
      if (r.peak && !r.down) { var pk = keys.slice().sort(function (a, b) { return val[b] - val[a]; })[0], ip = keys.indexOf(pk); if (ip > 0) best = { a: keys[ip - 1], b: pk }; }
      if (r.trough && !r.up) { var tr = keys.slice().sort(function (a, b) { return val[a] - val[b]; })[0], it = keys.indexOf(tr); if (it > 0) best = { a: keys[it - 1], b: tr }; }
      if (!best) return { err: T('I could not find a month in which this number moved ' + (r.up ? 'up' : 'down') + '.', 'ऐसा कोई महीना नहीं मिला जिसमें यह संख्या ' + (r.up ? 'बढ़ी' : 'घटी') + '।') };
      A_ = best.a; B_ = best.b; how = 'auto';
    }
    var rowsA = mt.rows[A_] || [], rowsB = mt.rows[B_] || [], va = val[A_], vb = val[B_], delta = vb - va;
    var out = { fn: fn, from: A_, to: B_, how: how, a: va, b: vb, delta: delta, pct: va ? delta / Math.abs(va) * 100 : null, nA: rowsA.length, nB: rowsB.length, cols: [], split: null };
    // by each grouping column: who moved the number
    groupCols(ctx).forEach(function (g) {
      var ga = byKey(rowsA, function (rd) { return String(rd[g.i] == null ? '' : rd[g.i]).trim(); }), gb = byKey(rowsB, function (rd) { return String(rd[g.i] == null ? '' : rd[g.i]).trim(); }), names = {}; ga.order.concat(gb.order).forEach(function (k) { names[k] = 1; });
      var items = Object.keys(names).map(function (k) { var x = ga.m[k] ? agg(ga.m[k], r.y, fn) : 0, z = gb.m[k] ? agg(gb.m[k], r.y, fn) : 0; return { name: k, a: x, b: z, d: z - x }; });
      if (items.length < 2) return;
      var totalAbs = items.reduce(function (s, it) { return s + Math.abs(it.d); }, 0) || 1; items.sort(function (p, q2) { return Math.abs(q2.d) - Math.abs(p.d); });
      out.cols.push({ i: g.i, name: g.name, items: items, conc: Math.abs(items[0].d) / totalAbs });
    });
    out.cols.sort(function (p, q2) { return q2.conc - p.conc; }); out.cols = out.cols.slice(0, 3);
    // quantity × rate (when the file has a quantity column next to a money column that adds up)
    var qc = K.measures(ctx).filter(function (c) { return nameIs(c, QTYW) && c.i !== r.y; })[0];
    if (qc && fn === 'sum') {
      var Qa = agg(rowsA, qc.i, 'sum'), Qb = agg(rowsB, qc.i, 'sum');
      if (Qa > 0 && Qb > 0) { var Pa = va / Qa, Pb = vb / Qb; out.split = { q: qc.name, Qa: Qa, Qb: Qb, Pa: Pa, Pb: Pb, vol: (Qb - Qa) * Pa, rate: (Pb - Pa) * Qb }; }
    }
    return out;
  }

  // ---------------------------------------------------------------- the cards
  function say(h) { return '<div class="ch-say">' + h + '</div>'; }
  function head(h) { return '<div class="ch-head-line">' + esc(h) + '</div>'; }

  function answerWhy(q, ctx, r) {
    var H = ctx.H, f = whyFigures(ctx, r), html;
    if (f.err) return say(esc(f.err));
    var yn = H[r.y], dir = f.delta >= 0 ? T('rose', 'बढ़ी') : T('fell', 'घटी');
    html = head(T('Why “' + yn + '” moved: ' + f.from + ' → ' + f.to, '“' + yn + '” क्यों बदली: ' + f.from + ' → ' + f.to)) +
      '<div class="ch-big">' + (f.pct === null ? sgn(f.delta) : pct(f.pct)) + ' <small>(' + fmt(f.a) + ' → ' + fmt(f.b) + ')</small></div>' +
      ((r.up && f.delta < 0) || (r.down && f.delta > 0) ? say('<b>⚠ ' + esc(T('You asked why it went ' + (r.up ? 'up' : 'down') + ', but in this file it actually ' + (f.delta < 0 ? 'fell' : 'rose') + '. Here is what moved it.', 'आपने पूछा कि यह ' + (r.up ? 'क्यों बढ़ी' : 'क्यों घटी') + ', पर इस फ़ाइल में यह असल में ' + (f.delta < 0 ? 'घटी' : 'बढ़ी') + ' है। देखिए किससे बदली।')) + '</b>') : '') +
      say(esc(T('“' + yn + '” ' + dir + ' by ' + fmt(Math.abs(f.delta)) + (f.how === 'auto' ? ' — the biggest month-to-month ' + (f.delta >= 0 ? 'rise' : 'fall') + ' in the file. ' : '. ') + 'Rows: ' + plain(f.nA) + ' → ' + plain(f.nB) + '.',
        '“' + yn + '” ' + fmt(Math.abs(f.delta)) + ' ' + dir + (f.how === 'auto' ? ' — फ़ाइल में महीने-दर-महीने सबसे बड़ा बदलाव। ' : '। ') + 'पंक्तियाँ: ' + plain(f.nA) + ' → ' + plain(f.nB) + '।')));
    if (f.split) {
      var s = f.split, tot = f.delta || 1, vp = s.vol / tot * 100, rp = s.rate / tot * 100;
      html += head(T('Quantity or rate?', 'मात्रा या दर?')) + table([T('Effect', 'असर'), T('Change', 'बदलाव'), T('Share of the change', 'बदलाव का हिस्सा')], [
        [T('More / less “' + s.q + '” (' + fmt(s.Qa) + ' → ' + fmt(s.Qb) + ')', '“' + s.q + '” का ' + (s.Qb >= s.Qa ? 'बढ़ना' : 'घटना') + ' (' + fmt(s.Qa) + ' → ' + fmt(s.Qb) + ')'), { html: '<b>' + esc(sgn(s.vol)) + '</b>' }, { html: bar(vp, 100) + esc(fmt(vp) + '%') }],
        [T('Rate per unit (' + fmt(s.Pa) + ' → ' + fmt(s.Pb) + ')', 'प्रति इकाई दर (' + fmt(s.Pa) + ' → ' + fmt(s.Pb) + ')'), { html: '<b>' + esc(sgn(s.rate)) + '</b>' }, { html: bar(rp, 100, '#e8923a') + esc(fmt(rp) + '%') }]], ['left', 'right', 'left']) +
        say(esc(T('Rate = “' + yn + '” ÷ “' + s.q + '”. ' + (Math.abs(vp) >= Math.abs(rp) ? 'Mostly a change in quantity.' : 'Mostly a change in the rate.'), 'दर = “' + yn + '” ÷ “' + s.q + '”। ' + (Math.abs(vp) >= Math.abs(rp) ? 'ज़्यादातर मात्रा का बदलाव।' : 'ज़्यादातर दर का बदलाव।'))));
    }
    f.cols.forEach(function (c) {
      html += head(T('By ' + c.name, c.name + ' के अनुसार')) + table([c.name, f.from, f.to, T('Change', 'बदलाव'), T('Share of the change', 'बदलाव का हिस्सा')],
        c.items.slice(0, 4).map(function (it) { var sh = f.delta ? it.d / f.delta * 100 : 0; return [it.name, fmt(it.a), fmt(it.b), { html: '<b>' + esc(sgn(it.d)) + '</b>' }, { html: bar(sh, 100, it.d >= 0 ? '#2f9e6e' : '#d6455d') + esc(fmt(sh) + '%') }]; }), ['left', 'right', 'right', 'right', 'left']);
    });
    var top = f.cols[0]; if (top) { var it0 = top.items[0], sh0 = f.delta ? it0.d / f.delta * 100 : 0; html += say('<b>' + esc(T('In short: ', 'संक्षेप में: ') + T('“' + it0.name + '” (' + top.name + ') accounts for ' + fmt(sh0) + '% of the change.', '“' + it0.name + '” (' + top.name + ') का बदलाव में ' + fmt(sh0) + '% हिस्सा है।')) + '</b>'); }
    html += chips([[T('Show “' + yn + '” by month', '“' + yn + '” माह के अनुसार'), 'total ' + yn + ' by ' + H[r.t]]].concat(top ? [[T('Compare the top two ' + top.name, 'शीर्ष दो ' + top.name + ' की तुलना'), 'compare ' + top.items[0].name + ' and ' + top.items[1].name]] : []));
    return html + used(ctx, f.nA + f.nB, [r.y, r.t].concat(f.cols.map(function (c) { return c.i; })));
  }

  function answerCompare(q, ctx, r) {
    var H = ctx.H, rowsOf = function (v) { return ctx.R.filter(function (rd) { return String(rd[r.col] == null ? '' : rd[r.col]).trim().toLowerCase() === String(v).trim().toLowerCase(); }); }, RA = rowsOf(r.a), RB = rowsOf(r.b), ms = K.measures(ctx).filter(function (c) { return !(K.dateCols(ctx)[0] && c.i === K.dateCols(ctx)[0].i); });
    if (r.y !== undefined) ms = ms.filter(function (c) { return c.i === r.y; }).concat(ms.filter(function (c) { return c.i !== r.y; })); else { var d = defaultMeasure(ctx); ms = d ? [d].concat(ms.filter(function (c) { return c.i !== d.i; })) : ms; }
    ms = ms.slice(0, 6); var rowsT = [[T('Rows', 'पंक्तियाँ'), plain(RA.length), plain(RB.length), ratioTxt(RA.length, RB.length)]];
    function ratioTxt(a, b) { return b ? (a >= b ? '×' + fmt(a / b) : '×' + fmt(a / b)) : '–'; }
    ms.forEach(function (c) { var fn = fnOf(c), a = agg(RA, c.i, fn), b = agg(RB, c.i, fn); rowsT.push([(fn === 'avg' ? T('Average ', 'औसत ') : T('Total ', 'कुल ')) + c.name, fmt(a), fmt(b), { html: b ? esc(pct((a / b - 1) * 100)) : '–' }]); });
    var m0 = ms[0], html = head(T('“' + r.a + '” and “' + r.b + '” side by side (' + H[r.col] + ')', '“' + r.a + '” और “' + r.b + '” आमने-सामने (' + H[r.col] + ')')) + table([T('Measure', 'माप'), r.a, r.b, T(r.a + ' vs ' + r.b, r.a + ' बनाम ' + r.b)], rowsT, ['left', 'right', 'right', 'right']);
    if (m0) {
      var a0 = agg(RA, m0.i, fnOf(m0)), b0 = agg(RB, m0.i, fnOf(m0)); if (b0) html += say('<b>' + esc(a0 >= b0 ? T('“' + r.a + '” is ' + fmt(a0 / b0) + '× “' + r.b + '” in ' + (fnOf(m0) === 'avg' ? 'average ' : 'total ') + m0.name + '.', '“' + r.a + '” का ' + m0.name + ' “' + r.b + '” से ' + fmt(a0 / b0) + ' गुना है।') : T('“' + r.b + '” is ' + fmt(b0 / a0) + '× “' + r.a + '” in ' + (fnOf(m0) === 'avg' ? 'average ' : 'total ') + m0.name + '.', '“' + r.b + '” का ' + m0.name + ' “' + r.a + '” से ' + fmt(b0 / a0) + ' गुना है।')) + '</b>');
      var dc = K.dateCols(ctx)[0];
      if (dc) {
        var ta = monthTotals(ctx, dc.i, m0.i, RA, fnOf(m0)), tb = monthTotals(ctx, dc.i, m0.i, RB, fnOf(m0)), keys = ta.keys.concat(tb.keys).filter(function (k, i, a) { return a.indexOf(k) === i; }).sort(), va = {}, vb = {}; ta.keys.forEach(function (k, i) { va[k] = ta.v[i]; }); tb.keys.forEach(function (k, i) { vb[k] = tb.v[i]; });
        var mx = Math.max.apply(null, keys.map(function (k) { return Math.max(va[k] || 0, vb[k] || 0); })) || 1;
        html += head(T('Month by month: ' + m0.name, 'माह-दर-माह: ' + m0.name)) + table([dc.name, r.a, r.b], keys.map(function (k) { return [k, { html: bar(va[k] || 0, mx) + esc(fmt(va[k])) }, { html: bar(vb[k] || 0, mx, '#e8923a') + esc(fmt(vb[k])) }]; }), ['left', 'left', 'left']);
      }
    }
    html += chips([[T('Why the difference?', 'अंतर क्यों?'), 'profit margin by ' + H[r.col]]].filter(function () { return !!K.measures(ctx).filter(function (c) { return nameIs(c, K.PROFITW); })[0]; }));
    return html + used(ctx, RA.length + RB.length, [r.col].concat(ms.map(function (c) { return c.i; })));
  }

  function slope(v) { var n = v.length, mx = (n - 1) / 2, my = v.reduce(function (s, x) { return s + x; }, 0) / n, nu = 0, de = 0; v.forEach(function (y, i) { nu += (i - mx) * (y - my); de += (i - mx) * (i - mx); }); return { slope: de ? nu / de : 0, mean: my }; }
  function directionFigures(ctx, r) {
    var fn = fnOf(ctx.cat[r.y]), out = [];
    r.groups.forEach(function (gi) {
      var g = byKey(ctx.R, function (rd) { return String(rd[gi] == null ? '' : rd[gi]).trim(); });
      var allKeys = monthTotals(ctx, r.t, r.y, ctx.R, fn).keys;
      g.order.forEach(function (k) {
        var mt = monthTotals(ctx, r.t, r.y, g.m[k], fn), val = {}; mt.keys.forEach(function (m, i) { val[m] = mt.v[i]; });
        var series = allKeys.map(function (m) { return val[m] || 0; }); if (series.length < 4) return;
        var s = slope(series), pm = s.mean ? s.slope / Math.abs(s.mean) * 100 : 0, h = Math.floor(series.length / 2), first = series.slice(0, h).reduce(function (a, b) { return a + b; }, 0) / h, last = series.slice(series.length - h).reduce(function (a, b) { return a + b; }, 0) / h;
        out.push({ col: gi, name: k, perMonth: pm, change: first ? (last / first - 1) * 100 : null, first: series[0], last: series[series.length - 1], dir: pm >= 1 ? 'up' : pm <= -1 ? 'down' : 'flat', n: g.m[k].length });
      });
    });
    return out.sort(function (a, b) { return a.perMonth - b.perMonth; });
  }
  function answerDirection(q, ctx, r) {
    var H = ctx.H, items = directionFigures(ctx, r), down = items.filter(function (x) { return x.dir === 'down'; }), up = items.filter(function (x) { return x.dir === 'up'; }).reverse(), flat = items.filter(function (x) { return x.dir === 'flat'; });
    if (!items.length) return say(esc(T('There are too few months to see a direction.', 'दिशा देखने के लिए महीने बहुत कम हैं।')));
    var gname = r.groups.map(function (g) { return H[g]; }).join(' / '), yn = H[r.y];
    var line = function (x) { return [x.name, { html: '<b>' + esc(RG.fmtPct(x.perMonth, true)) + '</b>' + esc(T(' a month', ' प्रति माह')) }, x.change === null ? '–' : pct(x.change), fmt(x.first) + ' → ' + fmt(x.last)]; };
    var sect = function (title, list, color) { return list.length ? head(title) + table([gname, T('Trend', 'रुझान'), T('Second half vs first half', 'दूसरा हिस्सा बनाम पहला'), T('First → last month', 'पहला → आखिरी महीना')], list.map(line), ['left', 'right', 'right', 'right']) : ''; };
    var lead = r.want === 'down' ? (down.length ? T(down.length + ' of ' + items.length + ' is falling: ' + down.slice(0, 3).map(function (x) { return x.name; }).join(', ') + '.', items.length + ' में से ' + down.length + ' गिर रहे हैं: ' + down.slice(0, 3).map(function (x) { return x.name; }).join(', ') + '।') : T('None is falling month by month. The weakest is “' + items[0].name + '” (' + RG.fmtPct(items[0].perMonth, true) + ' a month).', 'कोई भी लगातार नहीं गिर रहा। सबसे कमज़ोर “' + items[0].name + '” (' + RG.fmtPct(items[0].perMonth, true) + ' प्रति माह)।'))
      : r.want === 'up' ? (up.length ? T(up.length + ' of ' + items.length + ' is rising: ' + up.slice(0, 3).map(function (x) { return x.name; }).join(', ') + '.', items.length + ' में से ' + up.length + ' बढ़ रहे हैं: ' + up.slice(0, 3).map(function (x) { return x.name; }).join(', ') + '।') : T('None is rising month by month. The strongest is “' + items[items.length - 1].name + '”.', 'कोई भी लगातार नहीं बढ़ रहा। सबसे मज़बूत “' + items[items.length - 1].name + '”।'))
      : T(up.length + ' rising, ' + down.length + ' falling, ' + flat.length + ' steady.', up.length + ' बढ़ रहे, ' + down.length + ' गिर रहे, ' + flat.length + ' स्थिर।');
    var html = head(T('Direction of “' + yn + '” for each ' + gname, '“' + yn + '” की दिशा, हर ' + gname + ' के लिए')) + say('<b>' + esc(lead) + '</b>') + (r.want !== 'up' ? sect(T('Falling', 'गिरते हुए'), down) : '') + (r.want !== 'down' ? sect(T('Rising', 'बढ़ते हुए'), up) : '') + (r.want === 'both' ? sect(T('Steady', 'स्थिर'), flat) : '') +
      say(esc(T('Trend = the straight-line slope through the monthly totals, as a share of their average. Steady means within ±1% a month.', 'रुझान = मासिक योग की सीधी रेखा की ढलान, औसत के प्रतिशत में। स्थिर यानी ±1% प्रति माह के भीतर।')));
    var worst = down[0] || items[0];
    html += chips([[T('Why did “' + worst.name + '” change?', '“' + worst.name + '” में बदलाव क्यों?'), 'why did ' + yn + ' ' + (worst.dir === 'up' ? 'rise' : 'fall') + ' for ' + worst.name], [T('Show it month by month', 'माह के अनुसार दिखाओ'), 'total ' + yn + ' by ' + H[r.t] + ' and ' + H[r.groups[0]]]]);
    return html + used(ctx, ctx.R.length, [r.y, r.t].concat(r.groups));
  }

  function answerRank(q, ctx, r) {
    var H = ctx.H, fn = r.y >= 0 ? fnOf(ctx.cat[r.y]) : 'sum', g = byKey(ctx.R, function (rd) { return r.month ? monthKey(rd[r.by]) : String(rd[r.by] == null ? '' : rd[r.by]).trim(); }), list = g.order.map(function (k) { return { name: k, v: r.y >= 0 ? agg(g.m[k], r.y, fn) : g.m[k].length, n: g.m[k].length }; });
    list = list.filter(function (x) { return x.v !== null; }); if (r.month) list.sort(function (a, b) { return r.dir === 'lo' ? a.v - b.v : b.v - a.v; }); else list.sort(function (a, b) { return r.dir === 'lo' ? a.v - b.v : b.v - a.v; });
    var tot = list.reduce(function (s, x) { return s + x.v; }, 0), show = list.slice(0, r.n || (r.month ? 12 : 15)), mx = Math.max.apply(null, list.map(function (x) { return Math.abs(x.v); })) || 1;
    var what = r.y >= 0 ? (fn === 'avg' ? T('average ', 'औसत ') : T('total ', 'कुल ')) + H[r.y] : T('number of rows', 'पंक्तियों की संख्या'), w = show[0];
    var html = head(T((r.dir === 'lo' ? 'Lowest ' : 'Highest ') + (r.n ? r.n + ' ' : '') + H[r.by] + ' by ' + what, (r.dir === 'lo' ? 'सबसे कम ' : 'सबसे अधिक ') + (r.n ? r.n + ' ' : '') + H[r.by] + ', ' + what + ' के अनुसार')) +
      say('<b>' + esc(T('“' + w.name + '” is ' + (r.dir === 'lo' ? 'the lowest' : 'the highest') + ': ' + fmt(w.v) + (fn === 'sum' && tot ? ' (' + fmt(w.v / tot * 100) + '% of the total ' + fmt(tot) + ')' : '') + '.', '“' + w.name + '” ' + (r.dir === 'lo' ? 'सबसे कम' : 'सबसे अधिक') + ': ' + fmt(w.v) + (fn === 'sum' && tot ? ' (कुल ' + fmt(tot) + ' का ' + fmt(w.v / tot * 100) + '%)' : '') + '।')) + '</b>') +
      table(['#', H[r.by], what, fn === 'sum' ? T('Share', 'हिस्सा') : T('Rows', 'पंक्तियाँ')], show.map(function (x, i) { return [String(i + 1), x.name, { html: bar(x.v, mx, r.dir === 'lo' ? '#d6455d' : '#4f7cff') + '<b>' + esc(fmt(x.v)) + '</b>' }, fn === 'sum' && tot ? fmt(x.v / tot * 100) + '%' : plain(x.n)]; }), ['left', 'left', 'left', 'right']);
    if (list.length > show.length) html += say(esc(T('… and ' + (list.length - show.length) + ' more. Ask “show all” or name how many you want.', '… और ' + (list.length - show.length) + '। सब देखने के लिए “show all” कहें।')));
    var chs = []; if (r.month && r.y >= 0) chs.push([T('Why was “' + w.name + '” different?', '“' + w.name + '” अलग क्यों?'), 'why did ' + H[r.y] + (r.dir === 'lo' ? ' fall' : ' rise') + ' in ' + w.name]);
    if (!r.month && r.y >= 0) chs.push([T('Compare the top two', 'शीर्ष दो की तुलना'), 'compare ' + show[0].name + ' and ' + (show[1] || show[0]).name]);
    return html + (chs.length ? chips(chs) : '') + used(ctx, ctx.R.length, [r.by].concat(r.y >= 0 ? [r.y] : []));
  }

  function answerCount(q, ctx, r) {
    var H = ctx.H, hits = ctx.R.filter(function (rd) { var x = CH.num(rd[r.col]); return x !== null && (r.op === '>' ? x > r.value : x < r.value); }), nonBlank = ctx.R.filter(function (rd) { return CH.num(rd[r.col]) !== null; }).length;
    var words = r.op === '>' ? T('above', 'से अधिक') : T('below', 'से कम');
    var html = head(T('Rows where “' + H[r.col] + '” is ' + words + ' ' + fmt(r.value), 'वे पंक्तियाँ जहाँ “' + H[r.col] + '” ' + fmt(r.value) + ' ' + words)) + '<div class="ch-big">' + plain(hits.length) + ' <small>' + esc(T('of ' + plain(ctx.R.length) + ' rows (' + fmt(ctx.R.length ? hits.length / ctx.R.length * 100 : 0) + '%)', plain(ctx.R.length) + ' में से (' + fmt(ctx.R.length ? hits.length / ctx.R.length * 100 : 0) + '%)')) + '</small></div>';
    if (nonBlank < ctx.R.length) html += say(esc(T(plain(ctx.R.length - nonBlank) + ' rows have no number in “' + H[r.col] + '” and are not counted either way.', plain(ctx.R.length - nonBlank) + ' पंक्तियों में “' + H[r.col] + '” खाली है, इन्हें नहीं गिना।')));
    var gs = groupCols(ctx).filter(function (c) { return hits.length; }).map(function (c) { var g = byKey(hits, function (rd) { return String(rd[c.i] == null ? '' : rd[c.i]).trim(); }), top = g.order.map(function (k) { return { k: k, n: g.m[k].length }; }).sort(function (a, b) { return b.n - a.n; })[0]; return { c: c, top: top, share: top ? top.n / hits.length : 0 }; }).filter(function (x) { return x.top && x.share >= 0.4; }).sort(function (a, b) { return b.share - a.share; })[0];
    if (gs) html += say(esc(T('Most of them are “' + gs.top.k + '” (' + gs.c.name + '): ' + plain(gs.top.n) + ' rows, ' + fmt(gs.share * 100) + '%.', 'इनमें ज़्यादातर “' + gs.top.k + '” (' + gs.c.name + ') हैं: ' + plain(gs.top.n) + ' पंक्तियाँ, ' + fmt(gs.share * 100) + '%।')));
    html += chips([[T('Show only these rows', 'सिर्फ़ यही पंक्तियाँ दिखाओ'), 'filter rows where ' + H[r.col] + ' ' + (r.op === '>' ? 'above ' : 'below ') + r.value], [T('Average of “' + H[r.col] + '” by ' + (gs ? gs.c.name : 'month'), '“' + H[r.col] + '” का औसत'), 'average ' + H[r.col] + ' by ' + (gs ? gs.c.name : (K.dateCols(ctx)[0] || { name: 'month' }).name)]]);
    return html + used(ctx, ctx.R.length, [r.col]);
  }

  // ---------------------------------------------------------------- the first look at a file
  function briefFigures(ctx) {
    var H = ctx.H, y = defaultMeasure(ctx), dc = K.dateCols(ctx)[0] || null, fn = y ? fnOf(y) : 'sum', out = { y: y, dc: dc, lines: [], chips: [] }, L = out.lines;
    if (!y) return out;
    var yn = y.name, total = agg(ctx.R, y.i, fn);
    L.push({ h: T('The size of it', 'फ़ाइल कितनी बड़ी'), t: T(plain(ctx.R.length) + ' rows, ' + H.length + ' columns.', plain(ctx.R.length) + ' पंक्तियाँ, ' + H.length + ' कॉलम।') + (fn === 'sum' ? ' ' + T('Total “' + yn + '”: ', 'कुल “' + yn + '”: ') + fmt(total) + '.' : ' ' + T('Average “' + yn + '”: ', 'औसत “' + yn + '”: ') + fmt(total) + '.') });
    var prof = K.measures(ctx).filter(function (c) { return nameIs(c, K.PROFITW) && c.i !== y.i; })[0];
    if (prof && nameIs(y, K.SALEW)) { var pv = agg(ctx.R, prof.i, 'sum'), sv = agg(ctx.R, y.i, 'sum'); if (sv) { L.push({ h: T('Profit margin', 'लाभ मार्जिन'), t: T('Total “' + prof.name + '” is ' + fmt(pv) + ' on “' + yn + '” of ' + fmt(sv) + ': a margin of ' + fmt(pv / sv * 100) + '%.', 'कुल “' + prof.name + '” ' + fmt(pv) + ' है, “' + yn + '” ' + fmt(sv) + ' पर: मार्जिन ' + fmt(pv / sv * 100) + '%।') }); out.chips.push([T('Margin by group', 'मार्जिन समूह के अनुसार'), 'profit margin by ' + (groupCols(ctx)[0] || { name: 'month' }).name]); } }
    var gcs = groupCols(ctx).slice(0, 3);
    gcs.forEach(function (g) {
      var G = byKey(ctx.R, function (rd) { return String(rd[g.i] == null ? '' : rd[g.i]).trim(); }), items = G.order.map(function (k) { return { k: k, v: agg(G.m[k], y.i, fn), n: G.m[k].length }; }).sort(function (a, b) { return b.v - a.v; });
      if (items.length < 2) return; var sum = items.reduce(function (s, x) { return s + x.v; }, 0), top = items[0], low = items[items.length - 1], top3 = items.slice(0, 3).reduce(function (s, x) { return s + x.v; }, 0);
      L.push({ h: T('By ' + g.name, g.name + ' के अनुसार'), t: T('“' + top.k + '” leads (' + fmt(top.v) + (fn === 'sum' && sum ? ', ' + fmt(top.v / sum * 100) + '% of the total' : '') + '); “' + low.k + '” is last (' + fmt(low.v) + ').' + (items.length > 4 && fn === 'sum' && sum ? ' The top 3 together are ' + fmt(top3 / sum * 100) + '%.' : ''),
        '“' + top.k + '” सबसे आगे (' + fmt(top.v) + (fn === 'sum' && sum ? ', कुल का ' + fmt(top.v / sum * 100) + '%' : '') + '); “' + low.k + '” सबसे पीछे (' + fmt(low.v) + ')।' + (items.length > 4 && fn === 'sum' && sum ? ' शीर्ष 3 मिलकर ' + fmt(top3 / sum * 100) + '%।' : '')) });
      if (out.chips.length < 4) out.chips.push([T('Total “' + yn + '” by ' + g.name, '“' + yn + '” ' + g.name + ' के अनुसार'), 'total ' + yn + ' by ' + g.name]);
    });
    if (dc) {
      var mt = monthTotals(ctx, dc.i, y.i, ctx.R, fn);
      if (mt.keys.length >= 3) {
        var idx = mt.v.map(function (v, i) { return i; }), pk = idx.slice().sort(function (a, b) { return mt.v[b] - mt.v[a]; })[0], lo = idx.slice().sort(function (a, b) { return mt.v[a] - mt.v[b]; })[0], gr = mt.v[0] ? (mt.v[mt.v.length - 1] / mt.v[0] - 1) * 100 : null;
        L.push({ h: T('Over time', 'समय के साथ'), t: T('From ' + mt.keys[0] + ' to ' + mt.keys[mt.keys.length - 1] + ' “' + yn + '” moved ' + (gr === null ? '' : pct(gr)) + ' (' + fmt(mt.v[0]) + ' → ' + fmt(mt.v[mt.v.length - 1]) + '). Best month ' + mt.keys[pk] + ' (' + fmt(mt.v[pk]) + '), weakest ' + mt.keys[lo] + ' (' + fmt(mt.v[lo]) + ').',
          mt.keys[0] + ' से ' + mt.keys[mt.keys.length - 1] + ' तक “' + yn + '” ' + (gr === null ? '' : pct(gr)) + ' (' + fmt(mt.v[0]) + ' → ' + fmt(mt.v[mt.v.length - 1]) + ')। सबसे अच्छा माह ' + mt.keys[pk] + ' (' + fmt(mt.v[pk]) + '), सबसे कमज़ोर ' + mt.keys[lo] + ' (' + fmt(mt.v[lo]) + ')।') });
        var jump = 0, jk = -1; for (var i = 1; i < mt.v.length; i++) { var d = Math.abs(mt.v[i] - mt.v[i - 1]); if (d > jump) { jump = d; jk = i; } }
        if (jk > 0) out.chips.unshift([T('Why did ' + mt.keys[jk] + ' change?', mt.keys[jk] + ' में बदलाव क्यों?'), 'why did ' + yn + (mt.v[jk] >= mt.v[jk - 1] ? ' rise' : ' fall') + ' in ' + mt.keys[jk]]);
        var dir = gcs[0] ? directionFigures(ctx, { y: y.i, t: dc.i, groups: [gcs[0].i] }) : [], fall = dir.filter(function (x) { return x.dir === 'down'; }), rise = dir.filter(function (x) { return x.dir === 'up'; }).reverse();
        if (fall.length || rise.length) { L.push({ h: T('Direction', 'दिशा'), t: (fall.length ? T('Falling month by month: ', 'लगातार गिरते: ') + fall.slice(0, 3).map(function (x) { return x.name + ' (' + RG.fmtPct(x.perMonth, true) + '/' + T('mo', 'माह') + ')'; }).join(', ') + '. ' : '') + (rise.length ? T('Rising: ', 'बढ़ते: ') + rise.slice(0, 3).map(function (x) { return x.name + ' (' + RG.fmtPct(x.perMonth, true) + '/' + T('mo', 'माह') + ')'; }).join(', ') + '.' : '') }); out.chips.push([T('Which ' + gcs[0].name + ' is falling?', 'कौन-सा ' + gcs[0].name + ' गिर रहा है?'), 'is any ' + gcs[0].name + ' falling in ' + yn + ' month by month']); }
      }
    }
    var gaps = ctx.cat.filter(function (c) { return c.p && c.p.blank && c.p.blank / ctx.R.length >= 0.03; });
    if (gaps.length) L.push({ h: T('Gaps in the data', 'डेटा में खाली'), t: gaps.slice(0, 4).map(function (c) { return '“' + c.name + '”: ' + plain(c.p.blank) + T(' blank', ' खाली'); }).join(' · ') + '. ' + T('Averages skip the blanks.', 'औसत में खाली गिने नहीं गए।') });
    out.chips.push([T('Build a dashboard', 'डैशबोर्ड बनाओ'), 'make a dashboard']);
    return out;
  }
  function answerBrief(q, ctx) {
    var f = briefFigures(ctx); if (!f.lines.length) return say(esc(T('I could not find a number to summarise in this file.', 'इस फ़ाइल में सारांश के लिए कोई संख्या नहीं मिली।')));
    return head(T('What I found in this file', 'इस फ़ाइल में मुझे क्या मिला')) + f.lines.map(function (l, i) { return '<div class="ch-say" style="margin:6px 0"><b>' + (i + 1) + '. ' + esc(l.h) + '</b><br>' + esc(l.t) + '</div>'; }).join('') +
      say(esc(T('Tap one to go deeper:', 'आगे जानने के लिए चुनें:'))) + chips(f.chips.slice(0, 6)) + used(ctx, ctx.R.length, [f.y.i].concat(f.dc ? [f.dc.i] : []));
  }

  // ---------------------------------------------------------------- the entry point used by the chat
  IA.compute = { why: whyFigures, direction: directionFigures, brief: briefFigures };
  IA.answer = function (q, ctx, r, title) {
    var C = STL.chat, html;
    if (r.kind === 'ask') html = say('<b>' + esc(r.say) + '</b>') + chips(r.buttons);
    else if (r.kind === 'why') html = answerWhy(q, ctx, r);
    else if (r.kind === 'compare') html = answerCompare(q, ctx, r);
    else if (r.kind === 'direction') html = answerDirection(q, ctx, r);
    else if (r.kind === 'rank') html = answerRank(q, ctx, r);
    else if (r.kind === 'countwhere') html = answerCount(q, ctx, r);
    else html = answerBrief(q, ctx);
    var card = C.api.addCard(title || q, html); C.api.wire(card); return Promise.resolve();
  };
})(typeof window !== 'undefined' ? window : this);
