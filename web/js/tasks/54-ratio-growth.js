/*
 * Two questions every office asks of a sales or accounts file, answered by the chat and usable as dashboard headline numbers:
 *   RATIO   "profit margin", "profit as a percentage of sales", "kul munafa kul bikri ka pratishat", "लाभ मार्जिन"
 *           = the total of one column divided by the total of another, in per cent (optionally by a grouping: "profit margin by crop")
 *   GROWTH  "sales growth from January to December", "how much did sales grow", "बिक्री वृद्धि जनवरी से दिसंबर"
 *           = the total of a column in one period against another (the first and last period by default, or the months named)
 * Every number is added up from the rows by the app. A margin is total profit over total sales, never an average of row margins.
 *   STL.ratioGrowth.read(question, ctx) -> null | {kind:'ratio'|'growth', ...}      what was asked, or null when it is another question
 *   STL.ratioGrowth.compute(read, rows, ctx) -> {value, ...}                         the figures
 *   STL.ratioGrowth.answer(question, ctx, read) -> Promise                           a card in the chat
 */
(function (root) {
  'use strict';
  var STL = root.STL, U = STL && STL.ui; if (!STL || !U || !STL.charts || !STL.ask) return;
  var CH = STL.charts, A = STL.ask, T = U.T, esc = U.esc, RG = STL.ratioGrowth = {};
  var MARGIN = /\bmargins?\b|मार्जिन/i;
  var PCT_OF = /\bas\s+(?:a\s+)?(?:percent(?:age)?|per\s*cent|%|share|fraction)\s+of\b|\b(?:percent(?:age)?|per\s*cent)\s+of\b|%\s+of\b|\bratio\s+of\b|\bdivided\s+by\b|\bper\s+(?:rupee|₹)\b|\bpratishat\b|\bfeesdi\b|प्रतिशत|फीसदी|अनुपात|\bka\s+anupat\b/i;
  var GROWTH = /\b(growth|grew|grow|growing|increase[ds]?|rise[ns]?|rose|jump(?:ed)?|vriddhi|vridhi|badhotari|badhoti|badhat|badha)\b|वृद्धि|बढ़ोतरी|बढ़त|बढ़ा|बढ़ी|इज़ाफ़ा|इजाफा/i;
  var BY = /\b(by|per|for each|each|every|wise|wize)\b|के अनुसार|अनुसार|वार|हर\s/i;
  var PROFITW = ['profit', 'margin', 'gain', 'munafa', 'labh', 'लाभ', 'मुनाफा', 'मुनाफ़ा'], SALEW = ['sale', 'sales', 'revenue', 'turnover', 'income', 'bikri', 'बिक्री', 'आय'];
  var MONTHS = { jan: 1, january: 1, 'जनवरी': 1, feb: 2, february: 2, 'फरवरी': 2, 'फ़रवरी': 2, mar: 3, march: 3, 'मार्च': 3, apr: 4, april: 4, 'अप्रैल': 4, may: 5, 'मई': 5, jun: 6, june: 6, 'जून': 6, jul: 7, july: 7, 'जुलाई': 7,
    aug: 8, august: 8, 'अगस्त': 8, sep: 9, sept: 9, september: 9, 'सितंबर': 9, 'सितम्बर': 9, oct: 10, october: 10, 'अक्टूबर': 10, 'अक्तूबर': 10, nov: 11, november: 11, 'नवंबर': 11, 'नवम्बर': 11, dec: 12, december: 12, 'दिसंबर': 12, 'दिसम्बर': 12 };
  function words(c) { return A.words(c.name); }
  function nameIs(c, list) { return words(c).some(function (w) { return list.some(function (l) { return A.sameWord(w, l); }); }); }
  function num(v) { return CH.num(v); }
  function plain(n, d) { return n === null || n === undefined || isNaN(n) ? '–' : Number(n).toLocaleString('en-IN', { maximumFractionDigits: d == null ? 0 : d, minimumFractionDigits: d == null ? 0 : d }); }
  function pos(c, qw) { var p = 99; words(c).forEach(function (w) { qw.forEach(function (q, k) { if ((q === w || A.sameWord(q, w)) && k < p) p = k; }); }); return p; }
  function measures(ctx) { return ctx.cat.filter(function (c) { return c.measure && !c.date; }); }
  function dateCols(ctx) { return ctx.cat.filter(function (c) { return c.date; }); }

  // the question in the file's own words (Hinglish and Hindi spellings turned into the file's column names)
  function prepare(q, ctx) {
    var t = String(q || '');
    try { if (/[a-z]/i.test(t) && STL.hindi && STL.hindi.hinglish && ctx.cat) { var h = STL.hindi.hinglish(t, ctx.H, ctx.cat); if (h && h.q) t = h.q; } } catch (e) { /* as typed */ }
    return t;
  }
  function columnsNamed(ctx, text) {          // measures the question talks about, in the order they are written
    var qw = A.words(text), seen = {};
    return measures(ctx).filter(function (c) { return pos(c, qw) < 99; }).filter(function (c) { return !seen[c.i] && (seen[c.i] = 1); }).sort(function (a, b) { return pos(a, qw) - pos(b, qw); });
  }

  // months named in a sentence (“in October”, “from 2025-01 to 2025-12”), for the other chat skills too
  function monthsIn(text) {
    var low = String(text || '').toLowerCase(), picks = [];
    Object.keys(MONTHS).forEach(function (k) { var re = new RegExp(/[a-z]/.test(k) ? '\\b' + k + '\\b' : k, 'i'), m = re.exec(low); if (m) picks.push({ at: m.index, m: MONTHS[k] }); });
    picks.sort(function (a, b) { return a.at - b.at; });
    var months = picks.filter(function (p, i) { return picks.findIndex(function (z) { return z.m === p.m; }) === i; }).map(function (p) { return p.m; });
    var iso = (low.match(/\b((?:19|20)\d\d)[\/\-.](\d{1,2})\b/g) || []).map(function (s) { var m = /(\d{4})[\/\-.](\d{1,2})/.exec(s); return m[1] + '-' + ('0' + m[2]).slice(-2); });
    return { months: months, iso: iso };
  }
  RG.util = { prepare: prepare, columnsNamed: columnsNamed, pos: pos, measures: measures, dateCols: dateCols, plain: plain, nameIs: nameIs, monthsIn: monthsIn, SALEW: SALEW, PROFITW: PROFITW, MONTHS: MONTHS };

  RG.read = function (q, ctx) {
    if (!ctx || !ctx.cat || (ctx.big && ctx.legacy) || !ctx.R || !ctx.R.length) return null;
    var raw = String(q || ''), text = prepare(raw, ctx), isMargin = MARGIN.test(raw), isPct = PCT_OF.test(raw) || PCT_OF.test(text), isGrowth = GROWTH.test(raw) || GROWTH.test(text);
    if (!isMargin && !isPct && !isGrowth) return null;
    if (/\b(add|create|insert|new|naya|nayi|jodo)\s+(a\s+)?(new\s+)?column\b|कॉलम\s*जोड़/i.test(raw)) return null;        // that is the formula builder
    var named = columnsNamed(ctx, text), qw = A.words(text);
    var by = null;
    if (BY.test(raw) || BY.test(text)) {      // "… by crop": the first grouping column named that is not a number being added up
      var g = ctx.cat.filter(function (c) { return !c.measure && !c.date && c.vals && pos(c, qw) < 99; }).sort(function (a, b) { return pos(a, qw) - pos(b, qw); })[0];
      if (g) by = g.i;
    }
    var P = STL.dashPlan, conds = [];
    try { conds = (P && P.findValues ? P.findValues(ctx, text) : []).filter(function (v) { return v.col !== by; }).map(function (v) { return { col: v.col, value: v.value, name: v.name }; }); } catch (e) { conds = []; }
    if (isGrowth && !isMargin) {
      var dcs = dateCols(ctx); if (!dcs.length) return null;
      var tcol = dcs.slice().sort(function (a, b) { return pos(a, qw) - pos(b, qw); })[0];
      var y = named.filter(function (c) { return c.i !== tcol.i; })[0] || measures(ctx).filter(function (c) { return nameIs(c, SALEW); })[0] || null;
      if (!y) return null;
      var picks = [], low = text.toLowerCase();
      Object.keys(MONTHS).forEach(function (k) { var re = new RegExp(/[a-z]/.test(k) ? '\\b' + k + '\\b' : k, 'i'), m = re.exec(low); if (m) picks.push({ at: m.index, m: MONTHS[k] }); });
      picks.sort(function (a, b) { return a.at - b.at; });
      var months = picks.filter(function (p, i) { return picks.findIndex(function (z) { return z.m === p.m; }) === i; }).map(function (p) { return p.m; });
      var iso = (low.match(/\b((?:19|20)\d\d)[\/\-.](\d{1,2})\b/g) || []).map(function (s) { var m = /(\d{4})[\/\-.](\d{1,2})/.exec(s); return m[1] + '-' + ('0' + m[2]).slice(-2); });
      return { kind: 'growth', y: y.i, t: tcol.i, from: iso[0] || (months[0] ? { month: months[0] } : null), to: iso[1] || (months[1] ? { month: months[1] } : null), conds: conds, by: null, text: raw };
    }
    // a ratio
    var num_ = null, den = null;
    var profit = measures(ctx).filter(function (c) { return nameIs(c, PROFITW); })[0], sale = measures(ctx).filter(function (c) { return nameIs(c, SALEW) && (!profit || c.i !== profit.i); })[0];
    if (isMargin && !isPct) { num_ = profit; den = sale; }
    else {
      var two = named.slice(0, 2);
      if (two.length === 2) { num_ = two[0]; den = two[1]; }
      else if (isMargin) { num_ = profit; den = sale; }
    }
    if (!num_ || !den || num_.i === den.i) return null;
    return { kind: 'ratio', num: num_.i, den: den.i, by: by, conds: conds, margin: isMargin, text: raw };
  };

  function keep(ctx, rd, conds) { return conds.every(function (c) { return String(rd[c.col] == null ? '' : rd[c.col]).trim().toLowerCase() === String(c.value).trim().toLowerCase(); }); }
  RG.compute = function (r, rows, ctx) {
    rows = rows || ctx.R;
    var use = rows.filter(function (rd) { return keep(ctx, rd, r.conds || []); });
    if (r.kind === 'ratio') {
      var sum = function (list, c) { var s = 0, n = 0; list.forEach(function (rd) { var x = num(rd[c]); if (x !== null) { s += x; n++; } }); return { s: s, n: n }; };
      var a = sum(use, r.num), b = sum(use, r.den), out = { kind: 'ratio', num: a.s, den: b.s, rows: use.length, value: b.s ? a.s / b.s * 100 : null, groups: [] };
      if (r.by !== null && r.by !== undefined) {
        var m = {}, order = []; use.forEach(function (rd) { var k = String(rd[r.by] == null ? '' : rd[r.by]).trim() || '—'; if (!m[k]) { m[k] = []; order.push(k); } m[k].push(rd); });
        out.groups = order.map(function (k) { var x = sum(m[k], r.num), y = sum(m[k], r.den); return { name: k, num: x.s, den: y.s, rows: m[k].length, value: y.s ? x.s / y.s * 100 : null }; }).sort(function (p, q) { return (q.value || 0) - (p.value || 0); });
      }
      return out;
    }
    // growth: totals by month, then two of them
    var by = {}, keys = [];
    use.forEach(function (rd) { var ms = CH.dateMs(rd[r.t]), x = num(rd[r.y]); if (ms === null || x === null) return; var d = new Date(ms), k = d.getUTCFullYear() + '-' + ('0' + (d.getUTCMonth() + 1)).slice(-2); if (by[k] === undefined) { by[k] = 0; keys.push(k); } by[k] += x; });
    keys.sort();
    var pick = function (want, dflt) { if (!want) return dflt; if (typeof want === 'string') return by[want] !== undefined ? want : null; var f = keys.filter(function (k) { return +k.slice(5) === want.month; }); return f.length ? f[dflt === keys[0] ? 0 : f.length - 1] : null; };
    var k1 = pick(r.from, keys[0]), k2 = pick(r.to, keys[keys.length - 1]);
    if (r.from && !r.to && k1 && typeof r.from === 'object') { k2 = keys[keys.length - 1]; }
    var res = { kind: 'growth', months: keys.map(function (k) { return { k: k, v: by[k] }; }), from: k1, to: k2, rows: use.length };
    if (k1 && k2 && k1 !== k2) { res.a = by[k1]; res.b = by[k2]; res.value = res.a ? (res.b / res.a - 1) * 100 : null; res.change = res.b - res.a; }
    return res;
  };
  // the same figures through STL.source, so a Large File (which stays in the engine) is added up over every row
  RG.computeAsync = function (r, ctx) {
    var S = STL.source(ctx), conds = (r.conds || []).map(function (c) { return { col: c.col, op: 'ieq', value: c.value }; });
    if (r.kind === 'ratio') {
      return Promise.all([S.multi(conds, [{ col: r.num, fn: 'sum' }, { col: r.den, fn: 'sum' }]), r.by !== null && r.by !== undefined ? S.groups(r.by, r.num, 'sum', conds) : [], r.by !== null && r.by !== undefined ? S.groups(r.by, r.den, 'sum', conds) : []]).then(function (x) {
        var a = x[0].v[0], b = x[0].v[1], out = { kind: 'ratio', num: a, den: b, rows: x[0].n, value: b ? a / b * 100 : null, groups: [] };
        if (r.by !== null && r.by !== undefined) {
          var dn = {}; x[2].forEach(function (g) { dn[g.k] = g; });
          out.groups = x[1].map(function (g) { var d = dn[g.k] ? dn[g.k].v : 0; return { name: g.k || '—', num: g.v, den: d, rows: g.n, value: d ? g.v / d * 100 : null }; }).sort(function (p, q) { return (q.value || 0) - (p.value || 0); });
        }
        return out;
      });
    }
    return Promise.all([S.months(r.t, r.y, 'sum', conds), S.count(conds)]).then(function (x) {
      var keys = x[0].keys, by = {}; keys.forEach(function (k, i) { by[k] = x[0].v[i]; });
      var pick = function (want, dflt) { if (!want) return dflt; if (typeof want === 'string') return by[want] !== undefined ? want : null; var f = keys.filter(function (k) { return +k.slice(5) === want.month; }); return f.length ? f[dflt === keys[0] ? 0 : f.length - 1] : null; };
      var k1 = pick(r.from, keys[0]), k2 = pick(r.to, keys[keys.length - 1]);
      if (r.from && !r.to && k1 && typeof r.from === 'object') { k2 = keys[keys.length - 1]; }
      var res = { kind: 'growth', months: keys.map(function (k) { return { k: k, v: by[k] }; }), from: k1, to: k2, rows: x[1] };
      if (k1 && k2 && k1 !== k2) { res.a = by[k1]; res.b = by[k2]; res.value = res.a ? (res.b / res.a - 1) * 100 : null; res.change = res.b - res.a; }
      return res;
    });
  };
  RG.fmtPct = function (v, signed) { return v === null || v === undefined || isNaN(v) ? '–' : (signed && v >= 0 ? '+' : (v < 0 ? '−' : '')) + plain(Math.abs(v), 2) + '%'; };

  // ---------------------------------------------------------------- the chat card
  RG.answer = function (q, ctx, r, title) {
    return RG.computeAsync(r, ctx).then(function (f) { return RG.render(q, ctx, r, title, f); }, function (e) { var c = STL.chat.api.addCard(title || q, '<div class="big-err">' + esc(e && e.message || String(e)) + '</div>'); STL.chat.api.wire(c); });
  };
  RG.render = function (q, ctx, r, title, f) {
    var C = STL.chat, H = ctx.H, card, filt = (r.conds || []).map(function (c) { return '“' + c.name + '” = “' + c.value + '”'; });
    var used = '<div class="ch-used">🧾 ' + esc(T('What this used: ', 'इसमें क्या लिया: ') + plain(f.rows) + T(' rows', ' पंक्तियाँ') + (filt.length ? ' · ' + T('only where ', 'केवल जहाँ ') + filt.join(', ') : '') + ' · ' + T('columns: ', 'कॉलम: ') +
      (r.kind === 'ratio' ? '“' + H[r.num] + '”, “' + H[r.den] + '”' : '“' + H[r.y] + '”, “' + H[r.t] + '”')) + '</div>';
    if (r.kind === 'ratio') {
      var say = T('Total “' + H[r.num] + '” divided by total “' + H[r.den] + '”, in per cent' + (r.by !== null && r.by !== undefined ? ', for each “' + H[r.by] + '”' : '') + '.', 'कुल “' + H[r.num] + '” ÷ कुल “' + H[r.den] + '”, प्रतिशत में' + (r.by !== null && r.by !== undefined ? ', हर “' + H[r.by] + '” के लिए' : '') + '।');
      var html = '<div class="ch-say">' + T('I understood: ', 'मैं समझा: ') + esc(say) + '</div><div class="ch-head-line">' + esc(r.margin ? T('Overall profit margin', 'कुल लाभ मार्जिन') : T(H[r.num] + ' as a share of ' + H[r.den], H[r.num] + ' का ' + H[r.den] + ' में हिस्सा')) + '</div>' +
        '<div class="ch-big">' + RG.fmtPct(f.value) + ' <small>(' + plain(f.num) + T(' of ', ' / ') + plain(f.den) + ')</small></div>';
      if (f.groups.length) {
        var mx = Math.max.apply(null, f.groups.map(function (g) { return g.value || 0; })) || 1;
        html += '<div class="ch-tbl"><table style="width:100%;border-collapse:collapse;font-size:12px"><thead><tr><th style="text-align:left">' + esc(H[r.by]) + '</th><th style="text-align:right">' + esc(H[r.num]) + '</th><th style="text-align:right">' + esc(H[r.den]) + '</th><th style="text-align:left;min-width:130px">%</th></tr></thead><tbody>' +
          f.groups.map(function (g) { return '<tr><td>' + esc(g.name) + '</td><td style="text-align:right">' + plain(g.num) + '</td><td style="text-align:right">' + plain(g.den) + '</td><td><span style="display:inline-block;height:8px;border-radius:3px;background:#4f7cff;width:' + Math.round((g.value || 0) / mx * 80) + 'px;margin-right:6px;vertical-align:middle"></span><b>' + RG.fmtPct(g.value) + '</b></td></tr>'; }).join('') + '</tbody></table></div>';
        var top = f.groups[0], low = f.groups[f.groups.length - 1];
        html += '<div class="ch-say">' + esc(T('Highest: ' + top.name + ' (' + RG.fmtPct(top.value) + '); lowest: ' + low.name + ' (' + RG.fmtPct(low.value) + ').', 'सबसे अधिक: ' + top.name + ' (' + RG.fmtPct(top.value) + '); सबसे कम: ' + low.name + ' (' + RG.fmtPct(low.value) + ')।')) + '</div>';
      }
      card = C.api.addCard(title || q, html + used);
    } else {
      var ok = f.value !== undefined, h2 = ok ? '<div class="ch-head-line">' + esc(T('Growth in total ' + H[r.y] + ', ' + f.from + ' to ' + f.to, 'कुल ' + H[r.y] + ' में वृद्धि, ' + f.from + ' से ' + f.to)) + '</div><div class="ch-big">' + RG.fmtPct(f.value, true) + ' <small>(' + plain(f.a) + ' → ' + plain(f.b) + ')</small></div>' +
        '<div class="ch-say">' + esc(T(f.from + ': ' + plain(f.a) + ' · ' + f.to + ': ' + plain(f.b) + ' · change ' + (f.change >= 0 ? '+' : '−') + plain(Math.abs(f.change)), f.from + ': ' + plain(f.a) + ' · ' + f.to + ': ' + plain(f.b) + ' · अंतर ' + (f.change >= 0 ? '+' : '−') + plain(Math.abs(f.change)))) + '</div>' : '<div class="ch-say">' + esc(T('I could not find two different months to compare in “' + H[r.t] + '”.', '“' + H[r.t] + '” में तुलना के लिए दो अलग महीने नहीं मिले।')) + '</div>';
      card = C.api.addCard(title || q, h2 + (ok ? '<div class="ch-say">' + esc(T('Months in the file: ', 'फ़ाइल के महीने: ') + f.months.map(function (m) { return m.k; }).join(', ')) + '</div>' : '') + used);
    }
    C.api.wire(card); return Promise.resolve();
  };
})(typeof window !== 'undefined' ? window : this);
