/*
 * Comparison answers that stay honest about small groups:
 *   “how much does basic pay vary within each level?”       → for each level: people, lowest, middle, highest (and how many times higher the highest is)
 *   “compare male and female basic pay at the same level”   → for each level: people and average for each gender, and the gap — shown only where both groups have enough people
 * A group of fewer than 10 people is shown with its count but no gap: an average of 3 people says little. The overall average is also given,
 * with the reminder that it mixes levels (more men at a higher level makes the overall gap larger than the gap at the same level).
 */
(function (root) {
  'use strict';
  var STL = root.STL, C = STL && STL.chat, U = STL && STL.ui, S = STL && STL.skills; if (!STL || !C || !U || !S) return;
  var T = U.T, esc = U.esc, CP = STL.compare = {}, MIN = 10;
  function num(v) { if (v === null || v === undefined) return null; var s = String(v).replace(/[,₹\s]/g, ''); return s !== '' && /^[-+]?\d*\.?\d+$/.test(s) ? parseFloat(s) : null; }
  function q(a, p) { var i = (a.length - 1) * p, lo = Math.floor(i), hi = Math.ceil(i); return a[lo] + (a[hi] - a[lo]) * (i - lo); }
  var GENDERH = /gender|sex|लिंग/i, GROUPH = /level|grade|matrix|designation|post\b|scale|rank|cadre|category|पद|स्तर|ग्रेड|श्रेणी/i, PAYH = /basic|pay|salary|wage|amount|vetan|वेतन|मूल/i;
  var M_RE = /^(m|male|man|men|boy|पुरुष|पुरूष|नर)$/i, F_RE = /^(f|female|woman|women|girl|महिला|स्त्री|औरत)$/i;

  CP.spread = function (groups) {            // groups: { name: [numbers] } → rows
    return Object.keys(groups).map(function (g) { var a = groups[g].slice().sort(function (x, y) { return x - y; }), n = a.length; return { group: g, n: n, min: a[0], q1: q(a, 0.25), median: q(a, 0.5), q3: q(a, 0.75), max: a[n - 1], mean: a.reduce(function (s, x) { return s + x; }, 0) / n, small: n < MIN }; });
  };
  CP.gap = function (rows, gi, vi, ci, a, b) {      // rows → { overall:{a,b}, byGroup:[{group, a:{n,mean}, b:{n,mean}, gap, gapPct, ok}] }
    var by = {}, all = { a: [], b: [] };
    rows.forEach(function (r) { var x = num(r[vi]); if (x === null || x <= 0) return; var gv = String(r[gi] == null ? '' : r[gi]).trim(), side = gv === a ? 'a' : gv === b ? 'b' : null; if (!side) return; all[side].push(x); var g = ci >= 0 ? String(r[ci] == null ? '' : r[ci]).trim() : 'All'; if (!g) return; (by[g] = by[g] || { a: [], b: [] })[side].push(x); });
    var mean = function (xs) { return xs.length ? xs.reduce(function (s, x) { return s + x; }, 0) / xs.length : null; };
    var rowsOut = Object.keys(by).map(function (g) { var A = by[g].a, B = by[g].b, ma = mean(A), mb = mean(B), ok = A.length >= MIN && B.length >= MIN; return { group: g, a: { n: A.length, mean: ma }, b: { n: B.length, mean: mb }, ok: ok, gap: ok ? mb - ma : null, gapPct: ok ? (mb - ma) / ma * 100 : null }; });
    return { overall: { a: { n: all.a.length, mean: mean(all.a) }, b: { n: all.b.length, mean: mean(all.b) } }, byGroup: rowsOut };
  };

  function pickCol(ctx, re, words) {
    var H = ctx.H.map(String), L = words && words.length ? words : [];
    for (var k = 0; k < L.length; k++) { var w = L[k].toLowerCase(), i = H.findIndex(function (h) { return h.toLowerCase().indexOf(w) >= 0; }); if (i >= 0) return i; }
    return H.findIndex(function (h) { return re.test(h); });
  }
  function measureCol(ctx, q) {             // the number column the question is about: named in the question, else a pay-like heading (never a “pay level”)
    var H = ctx.H.map(String), low = String(q).toLowerCase(), isNum = function (i) { return ctx.cat[i] && ctx.cat[i].numeric; };
    var named = H.map(function (h, i) { return { h: h.toLowerCase().trim(), i: i }; }).filter(function (x) { return x.h.length >= 3 && isNum(x.i) && low.indexOf(x.h) >= 0; }).sort(function (a, b) { return b.h.length - a.h.length; })[0];
    if (named) return named.i;
    var tiers = [/basic|salary|wage|vetan|वेतन|मूल/i, /amount|income|allowance|भत्ता/i, /pay/i];
    for (var t = 0; t < tiers.length; t++) { var i = H.findIndex(function (h, k) { return isNum(k) && tiers[t].test(h) && !/level|grade|matrix|स्तर|ग्रेड/i.test(h); }); if (i >= 0) return i; }
    return -1;
  }
  function genderCol(ctx) {
    var H = ctx.H.map(String), i = H.findIndex(function (h) { return GENDERH.test(h); }); if (i >= 0) return i;
    var hit = ctx.cat.filter(function (c) { return !c.numeric && c.p && c.p.distinct >= 2 && c.p.distinct <= 4; }).map(function (c) { return c.i; }).filter(function (ci) { var v = {}; ctx.R.forEach(function (r) { v[String(r[ci]).trim()] = 1; }); return Object.keys(v).some(function (x) { return M_RE.test(x); }) && Object.keys(v).some(function (x) { return F_RE.test(x); }); });
    return hit.length ? hit[0] : -1;
  }
  function f(n) { return n === null || n === undefined || isNaN(n) ? '–' : S.plain(Math.round(n)); }

  var GAPQ = /\b(gap|difference|differ(?:s|ence)?|compare|comparison|versus|vs\.?|between|fark|farak|antar)\b|अंतर|फ़र्क|फर्क|तुलना/i;
  var SPREADQ = /\b(spread|vary|varies|variation|variability|range\s+of|how\s+(?:much|widely)\s+(?:does|do|is|are)\b[^.]{0,40}\b(?:vary|differ|spread))\b|कितना\s+(?:अंतर|फ़र्क|फर्क)\s+है/i;
  S.add({
    name: 'compare',
    read: function (q, ctx) {
      var s = String(q || ''); if (!ctx || !ctx.R || !ctx.R.length || ctx.big || /\b(dash\s?board|chart|graph|plot|draw)\b/i.test(s)) return null;
      var gender = /\b(male|female|men|women|man|woman|gender|sex|boys?|girls?|mahila|purush)\b|पुरुष|महिला|लिंग/i.test(s);
      if (gender && GAPQ.test(s) && /\b(pay|salary|basic|wage|vetan|income|amount)\b|वेतन|तनख्वाह/i.test(s) && genderCol(ctx) >= 0) return { kind: 'gap' };
      if (SPREADQ.test(s) && /\b(by|within|across|per|each|every|level|grade|group)\b/i.test(s) && !gender) return { kind: 'spread' };
      return null;
    },
    answer: function (q, ctx, r, title) {
      var vi = measureCol(ctx, q); if (vi < 0) { var nm = ctx.cat.filter(function (c) { return c.numeric; })[0]; vi = nm ? nm.i : -1; }
      if (vi < 0) { S.card(title, S.say(T('I could not find a number column (like basic pay) to compare.', 'तुलना के लिए कोई संख्या वाला कॉलम (जैसे मूल वेतन) नहीं मिला।'))); return Promise.resolve(); }
      var ci = S.groupCol(ctx, q, function (i) { return !(ctx.cat[i] && ctx.cat[i].numeric) && i !== vi; }), measure = String(ctx.H[vi]), note = '';
      var by = /\b(?:within|across|by|per|each|same)\s+(?:the\s+)?(?:same\s+)?([A-Za-z][A-Za-z ]{1,24}?)(?=\s*[,.?]|\s+(?:and|for|of|in|between)\b|$)/i.exec(q);
      if (by && !/^(level|grade|designation|post|rank|gender|sex)$/i.test(by[1].trim())) { var j = ctx.H.map(String).findIndex(function (h, k) { return h.toLowerCase().indexOf(by[1].trim().toLowerCase()) >= 0 && !(ctx.cat[k] || {}).numeric; }); if (j >= 0 && j !== vi) ci = j; }
      if (r.kind === 'spread') {
        if (ci < 0) { S.card(title, S.say(T('Tell me which column to group by, for example “how much does ' + measure + ' vary within each level (column F)”.', 'किस कॉलम से समूह बनाऊँ? जैसे “वेतन हर स्तर में कितना बदलता है”।'))); return Promise.resolve(); }
        var groups = {}; ctx.R.forEach(function (row) { var x = num(row[vi]), g = String(row[ci] == null ? '' : row[ci]).trim(); if (x !== null && x > 0 && g) (groups[g] = groups[g] || []).push(x); });
        var allRows = CP.spread(groups).sort(function (a, b) { return b.n - a.n; }), rows = allRows.filter(function (g) { return !g.small; }).slice(0, 25), hidden = allRows.length - rows.length;
        var html = S.head(T('How ' + measure + ' varies within each ' + ctx.H[ci], measure + ' का ' + ctx.H[ci] + ' के भीतर फैलाव')) + '<div style="overflow:auto"><table class="ch-tbl"><tr><th>' + esc(String(ctx.H[ci])) + '</th><th>' + esc(T('People', 'लोग')) + '</th><th>' + esc(T('Lowest', 'न्यूनतम')) + '</th><th>' + esc(T('Middle', 'बीच का')) + '</th><th>' + esc(T('Highest', 'अधिकतम')) + '</th><th>' + esc(T('Highest ÷ lowest', 'अधिकतम ÷ न्यूनतम')) + '</th></tr>' +
          rows.map(function (g) { return '<tr' + (g.small ? ' style="opacity:.6"' : '') + '><td>' + esc(g.group) + '</td><td>' + S.plain(g.n) + (g.small ? ' ⚠' : '') + '</td><td>' + f(g.min) + '</td><td>' + f(g.median) + '</td><td>' + f(g.max) + '</td><td>' + (g.min > 0 ? (Math.round(g.max / g.min * 100) / 100) + '×' : '–') + '</td></tr>'; }).join('') + '</table></div>' +
          S.say(T('“Middle” is the median. ' + (hidden ? hidden + ' group' + (hidden === 1 ? '' : 's') + ' with fewer than ' + MIN + ' people (or beyond the first 25) are not listed. ' : '') + 'Rows with an empty or zero value are left out.', '“बीच का” माध्यिका है। ' + (hidden ? hidden + ' समूह (' + MIN + ' से कम लोग या पहले 25 के बाद) नहीं दिखाए। ' : '') + 'खाली या शून्य वाली पंक्तियाँ छोड़ी गई हैं।')) +
          '<div class="ch-say">🧾 ' + esc(T('What this used: ' + S.plain(ctx.R.length) + ' rows · columns: “' + ctx.H[ci] + '”, “' + measure + '”', 'इसमें लिया: ' + S.plain(ctx.R.length) + ' पंक्तियाँ · कॉलम: “' + ctx.H[ci] + '”, “' + measure + '”')) + '</div>';
        S.card(title, html); return Promise.resolve();
      }
      // gap between two genders
      var gi = genderCol(ctx), cnt = {}; ctx.R.forEach(function (row) { var v = String(row[gi] == null ? '' : row[gi]).trim(); if (v) cnt[v] = (cnt[v] || 0) + 1; });
      var vals = Object.keys(cnt).sort(function (a, b) { return cnt[b] - cnt[a]; }), A = vals.filter(function (v) { return M_RE.test(v); })[0] || vals[0], B = vals.filter(function (v) { return F_RE.test(v); })[0] || vals.filter(function (v) { return v !== A; })[0];
      if (!A || !B) { S.card(title, S.say(T('I need two groups in column ' + S.letter(gi) + ' to compare, and found only one.', 'तुलना के लिए दो समूह चाहिए, एक ही मिला।'))); return Promise.resolve(); }
      var g = CP.gap(ctx.R, gi, vi, ci, A, B), rowsAll = g.byGroup.sort(function (x, y) { return (y.a.n + y.b.n) - (x.a.n + x.b.n); }), rowsG = rowsAll.filter(function (x) { return x.ok; }).slice(0, 20), tiny = rowsAll.length - rowsG.length;
      var html2 = S.head(T('Average ' + measure + ': ' + B + ' compared with ' + A + (ci >= 0 ? ', at the same ' + ctx.H[ci] : ''), 'औसत ' + measure + ': ' + B + ' की ' + A + ' से तुलना' + (ci >= 0 ? ', एक ही ' + ctx.H[ci] + ' में' : ''))) +
        '<div style="overflow:auto"><table class="ch-tbl"><tr><th>' + esc(ci >= 0 ? String(ctx.H[ci]) : '') + '</th><th>' + esc(A) + ' ' + esc(T('people', 'लोग')) + '</th><th>' + esc(A) + ' ' + esc(T('average', 'औसत')) + '</th><th>' + esc(B) + ' ' + esc(T('people', 'लोग')) + '</th><th>' + esc(B) + ' ' + esc(T('average', 'औसत')) + '</th><th>' + esc(T('Gap (' + B + ' − ' + A + ')', 'अंतर (' + B + ' − ' + A + ')')) + '</th></tr>' +
        rowsG.map(function (x) { return '<tr' + (x.ok ? '' : ' style="opacity:.6"') + '><td>' + esc(x.group) + '</td><td>' + S.plain(x.a.n) + '</td><td>' + f(x.a.mean) + '</td><td>' + S.plain(x.b.n) + '</td><td>' + f(x.b.mean) + '</td><td>' + (x.ok ? (x.gap >= 0 ? '+' : '−') + f(Math.abs(x.gap)) + ' (' + (x.gapPct >= 0 ? '+' : '−') + Math.abs(Math.round(x.gapPct * 10) / 10) + '%)' : '<span class="cc-t">' + esc(T('too few people (under ' + MIN + ')', 'बहुत कम लोग (' + MIN + ' से कम)')) + '</span>') + '</td></tr>'; }).join('') +
        '<tr><td><b>' + esc(T('Everyone together', 'सब मिलाकर')) + '</b></td><td>' + S.plain(g.overall.a.n) + '</td><td>' + f(g.overall.a.mean) + '</td><td>' + S.plain(g.overall.b.n) + '</td><td>' + f(g.overall.b.mean) + '</td><td>' + (g.overall.a.mean && g.overall.b.mean ? (g.overall.b.mean - g.overall.a.mean >= 0 ? '+' : '−') + f(Math.abs(g.overall.b.mean - g.overall.a.mean)) : '–') + '</td></tr></table></div>' +
        S.say(T((tiny ? tiny + ' group' + (tiny === 1 ? '' : 's') + ' where one side has fewer than ' + MIN + ' people are not listed. ' : '') + 'A gap is shown only where both groups have at least ' + MIN + ' people. The “everyone together” line mixes levels: if one group is mostly in higher levels, its overall average is higher even when the gap at the same level is small — read the level rows for a fair comparison. A gap is a difference in the file, not a reason for it.', 'अंतर तभी दिखाया है जब दोनों समूहों में कम से कम ' + MIN + ' लोग हों। “सब मिलाकर” पंक्ति स्तरों को मिलाती है: एक समूह ऊँचे स्तरों में ज़्यादा हो तो उसका कुल औसत ऊँचा दिखेगा चाहे एक ही स्तर में अंतर छोटा हो — निष्पक्ष तुलना के लिए स्तर वाली पंक्तियाँ पढ़ें। अंतर फ़ाइल का अंतर है, कारण नहीं।')) +
        '<div class="ch-say">🧾 ' + esc(T('What this used: ' + S.plain(ctx.R.length) + ' rows · columns: “' + ctx.H[gi] + '”, “' + measure + '”' + (ci >= 0 ? ', “' + ctx.H[ci] + '”' : ''), 'इसमें लिया: ' + S.plain(ctx.R.length) + ' पंक्तियाँ · कॉलम: “' + ctx.H[gi] + '”, “' + measure + '”' + (ci >= 0 ? ', “' + ctx.H[ci] + '”' : ''))) + '</div>';
      S.card(title, html2); return Promise.resolve();
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);
