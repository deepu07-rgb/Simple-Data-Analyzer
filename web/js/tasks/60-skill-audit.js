/*
 * “Check this file for mistakes”: lists the rows that look wrong, each with the reason, so a person can look at them. Nothing is changed or deleted.
 *   duplicate IDs / codes     the same employee code on two rows
 *   missing IDs               a blank cell in a column of codes
 *   PAN not in the PAN form   5 letters, 4 digits, 1 letter
 *   far from the others       a basic pay far outside the other people of the SAME level (needs 10+ people in that level)
 *   rare spellings            a value used once or twice in a short list (Male, Female, Femail)
 *   negative amounts          a pay or amount below zero
 *   dates that cannot be      a birth date in the future, someone under 18 or over 70, a joining date in the future
 * Every check is plain counting on the rows: no guessing, and the reason is written next to each row.
 */
(function (root) {
  'use strict';
  var STL = root.STL, C = STL && STL.chat, U = STL && STL.ui, S = STL && STL.skills, AG = STL && STL.agent; if (!STL || !C || !U || !S) return;
  var T = U.T, esc = U.esc, AU = STL.audit = {};

  var IDH = /(^|[^a-z])(id|emp(?:loyee)?[\s._-]*(?:id|code|no|number)|code|pan|aadhaa?r|uan|pf|a\/c|account|mobile|phone|ifsc)([^a-z]|$)|कोड|आईडी|पैन|आधार|खाता/i;
  var NOTID = /pin\s*code|pincode|post\s*code|office|district|state|dept|department|designation|post\b|level|grade|category|unit|station|ddo|सर्कल|कार्यालय|जिला|पद/i;
  var PANH = /\bpan\b|पैन/i, PANRE = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
  var PAYH = /pay|salary|basic|wage|amount|vetan|वेतन|मूल|भत्ता|allowance/i, NEGH = /pay|salary|amount|age|count|qty|quantity|total|basic|days|वेतन|उम्र|आयु/i;
  var GROUPH = /level|grade|matrix|post\b|designation|scale|rank|category|cadre|पद|स्तर|ग्रेड|श्रेणी/i;
  var BIRTHH = /birth|dob|जन्म/i, JOINH = /join|appoint|entry|joining|नियुक्ति|कार्यभार/i;

  function num(v) { if (v === null || v === undefined) return null; var s = String(v).replace(/[,₹\s]/g, ''); if (s === '' || !/^[-+]?\d*\.?\d+(e[-+]?\d+)?$/i.test(s)) return null; return parseFloat(s); }
  function pdate(v) {
    var s = String(v == null ? '' : v).trim(), m;
    if ((m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(s))) return new Date(+m[1], +m[2] - 1, +m[3]);
    if ((m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/.exec(s))) return new Date(+m[3], +m[2] - 1, +m[1]);
    return null;
  }
  function quant(a, p) { var i = (a.length - 1) * p, lo = Math.floor(i), hi = Math.ceil(i); return a[lo] + (a[hi] - a[lo]) * (i - lo); }
  function blank(v) { return v === null || v === undefined || String(v).trim() === ''; }

  // rows, headers → [{ id, title:{en,hi}, items:[{ row, why, col }] }]
  AU.run = function (H, R, now) {
    var out = [], n = R.length, today = now || new Date();
    function col(i) { return R.map(function (r) { return r[i]; }); }
    function add(id, en, hi, items) { if (items.length) out.push({ id: id, title: { en: en, hi: hi }, items: items }); }
    var idCols = [];
    H.forEach(function (h, i) {
      var hs = String(h); if (!IDH.test(hs) || NOTID.test(hs)) return;
      var vals = col(i), filled = vals.filter(function (v) { return !blank(v); }), seen = {}; filled.forEach(function (v) { var k = String(v).trim().toLowerCase(); seen[k] = (seen[k] || 0) + 1; });
      var distinct = Object.keys(seen).length; if (filled.length < 5 || distinct / filled.length < 0.9) return;
      idCols.push(i);
      var dup = []; vals.forEach(function (v, r) { if (!blank(v) && seen[String(v).trim().toLowerCase()] > 1) dup.push({ row: r, col: i, why: T('“' + String(v).trim() + '” appears ' + seen[String(v).trim().toLowerCase()] + ' times', '“' + String(v).trim() + '” ' + seen[String(v).trim().toLowerCase()] + ' बार आया') }); });
      add('dup' + i, 'Same ' + hs + ' on more than one row', hs + ' एक से ज़्यादा पंक्तियों में समान', dup);
      var miss = []; vals.forEach(function (v, r) { if (blank(v) && R[r].some(function (c) { return !blank(c); })) miss.push({ row: r, col: i, why: T(hs + ' is empty', hs + ' खाली है') }); });
      add('miss' + i, 'Empty ' + hs, 'खाली ' + hs, miss);
    });
    H.forEach(function (h, i) {
      if (!PANH.test(String(h))) return; var bad = [];
      col(i).forEach(function (v, r) { if (blank(v)) return; var s = String(v).trim().toUpperCase().replace(/\s+/g, ''); if (!PANRE.test(s)) bad.push({ row: r, col: i, why: T('“' + String(v).trim() + '” is not 5 letters + 4 digits + 1 letter', '“' + String(v).trim() + '” 5 अक्षर + 4 अंक + 1 अक्षर नहीं है') }); });
      add('pan' + i, 'PAN not in the PAN form', 'PAN सही रूप में नहीं', bad);
    });
    // far from the others of the same group
    var gH = H.map(String), gi = S.groupCol({ H: H }, 'level', function (i) { if (idCols.indexOf(i) >= 0) return false; var d = {}; col(i).forEach(function (v) { if (!blank(v)) d[String(v)] = 1; }); var k = Object.keys(d).length; return k >= 2 && k <= 60; });
    if (gi >= 0) gH.forEach(function (h, i) {
      if (i === gi || !PAYH.test(h) || idCols.indexOf(i) >= 0) return;
      var nums = col(i).map(num), good = nums.filter(function (x) { return x !== null; }).length; if (good < 0.8 * R.filter(function (r) { return !blank(r[i]); }).length || good < 20) return;
      var groups = {}; R.forEach(function (r, ri) { var g = String(r[gi] == null ? '' : r[gi]).trim(), x = nums[ri]; if (g && x !== null && x > 0) (groups[g] = groups[g] || []).push({ x: x, r: ri }); });
      var items = [];
      Object.keys(groups).forEach(function (g) {
        var arr = groups[g]; if (arr.length < 10) return; var xs = arr.map(function (a) { return a.x; }).sort(function (a, b) { return a - b; }), q1 = quant(xs, 0.25), q3 = quant(xs, 0.75), med = quant(xs, 0.5), iqr = q3 - q1;
        var lo = iqr > 0 ? q1 - 3 * iqr : med * 0.5, hi = iqr > 0 ? q3 + 3 * iqr : med * 2;
        arr.forEach(function (a) { if (a.x < lo || a.x > hi) items.push({ row: a.r, col: i, why: T(S.plain(a.x) + ' in ' + h + ' while the ' + arr.length + ' people with ' + gH[gi] + ' “' + g + '” are mostly between ' + S.plain(Math.round(q1)) + ' and ' + S.plain(Math.round(q3)), S.plain(a.x) + ' (' + h + '): ' + gH[gi] + ' “' + g + '” वाले ' + arr.length + ' लोग ज़्यादातर ' + S.plain(Math.round(q1)) + ' से ' + S.plain(Math.round(q3)) + ' के बीच') }); });
      });
      add('out' + i, h + ' far from the others of the same ' + gH[gi], h + ' उसी ' + gH[gi] + ' के बाक़ी लोगों से बहुत दूर', items);
    });
    // rare spellings in short lists
    H.forEach(function (h, i) {
      if (idCols.indexOf(i) >= 0 || PAYH.test(String(h)) || BIRTHH.test(String(h)) || JOINH.test(String(h)) || /date|तारीख|दिनांक/i.test(String(h))) return; var c = {}, tot = 0; col(i).forEach(function (v) { if (blank(v)) return; var k = String(v).trim(); c[k] = (c[k] || 0) + 1; tot++; });
      var ks = Object.keys(c); if (tot < 50 || ks.length < 2 || ks.length > 12 || ks.some(function (k) { return num(k) !== null || (pdate(k) && !isNaN(pdate(k))); })) return;
      var rare = ks.filter(function (k) { return c[k] <= 2 && c[k] / tot < 0.01; }); if (!rare.length || rare.length === ks.length) return;
      var items = []; col(i).forEach(function (v, r) { if (!blank(v) && rare.indexOf(String(v).trim()) >= 0) items.push({ row: r, col: i, why: T('“' + String(v).trim() + '” is used only ' + c[String(v).trim()] + ' time' + (c[String(v).trim()] === 1 ? '' : 's') + ' in ' + h + ' (the others: ' + ks.filter(function (k) { return rare.indexOf(k) < 0; }).slice(0, 4).join(', ') + ')', '“' + String(v).trim() + '” ' + h + ' में केवल ' + c[String(v).trim()] + ' बार') }); });
      add('rare' + i, 'A rare spelling in ' + h, h + ' में दुर्लभ वर्तनी', items);
    });
    // negatives
    H.forEach(function (h, i) { if (!NEGH.test(String(h))) return; var items = []; col(i).forEach(function (v, r) { var x = num(v); if (x !== null && x < 0) items.push({ row: r, col: i, why: T(S.plain(x) + ' is below zero', S.plain(x) + ' शून्य से कम') }); }); add('neg' + i, 'Below zero: ' + h, 'शून्य से कम: ' + h, items); });
    // dates
    H.forEach(function (h, i) {
      var hs = String(h), b = BIRTHH.test(hs), j = JOINH.test(hs); if (!b && !j) return; var items = [];
      col(i).forEach(function (v, r) { var d = pdate(v); if (!d || isNaN(d)) return; var age = (today - d) / 31557600000;
        if (d > today) items.push({ row: r, col: i, why: T('“' + String(v).trim() + '” is in the future', '“' + String(v).trim() + '” भविष्य की तारीख़') });
        else if (b && (age < 18 || age > 70)) items.push({ row: r, col: i, why: T('born “' + String(v).trim() + '” makes the age ' + Math.floor(age), '“' + String(v).trim() + '” से उम्र ' + Math.floor(age)) }); });
      add('date' + i, 'A date that cannot be right: ' + hs, 'ऐसी तारीख़ जो सही नहीं हो सकती: ' + hs, items);
    });
    return out;
  };

  var AUDITQ = /\b(audit|scan|inspect|validate|check|review|verify)\s+(?:this|the|my|our|whole|entire|all)?\s*(?:file|data|table|sheet|records?|entries)\b|\b(?:check|scan|look)\b[^.]{0,30}\bfor\s+(?:any\s+)?(?:errors?|mistakes?|problems?|issues?|suspicious|wrong|bad|duplicate\s+(?:ids?|codes?))\b|\bsuspicious\b|\bdata\s+(?:quality|audit|check)\b|\bfind\s+(?:the\s+)?(?:errors?|mistakes?|wrong\s+entries|bad\s+rows|bad\s+data)\b|\bkya\s+galat\b|गलत\s+(?:एंट्री|प्रविष्टि|डेटा)|गड़बड़|गलतियाँ|गलतियां/i;

  function csv(rows) { return '﻿' + rows.map(function (r) { return r.map(function (x) { x = String(x == null ? '' : x); return /[",\n]/.test(x) ? '"' + x.replace(/"/g, '""') + '"' : x; }).join(','); }).join('\r\n'); }
  S.add({
    name: 'audit',
    read: function (q, ctx) { var s = String(q || ''); return ctx && ctx.R && ctx.R.length && AUDITQ.test(s) && !/\b(dash\s?board|chart|graph)\b/i.test(s) ? {} : null; },
    answer: function (q, ctx, r, title) {
      if (ctx.big) { S.card(title, S.say(T('Checking for mistakes works on a table open in the editor. Use “Work on a copy” first.', 'गलतियाँ जाँचना संपादक में खुली तालिका पर चलता है।'))); return Promise.resolve(); }
      var found = AU.run(ctx.H, ctx.R), flagged = {};
      found.forEach(function (f) { f.items.forEach(function (it) { (flagged[it.row] = flagged[it.row] || []).push(f.title.en + ' — ' + it.why); }); });
      var rowsFlagged = Object.keys(flagged).map(Number).sort(function (a, b) { return a - b; });
      if (!found.length) { S.card(title, S.head(T('Nothing suspicious found', 'कुछ संदिग्ध नहीं मिला')) + S.say(T('I checked ' + S.plain(ctx.R.length) + ' rows for repeated or empty IDs, PAN form, pay far from others of the same level, rare spellings in short lists, negative amounts and impossible dates. Every check came out clean. (A check only runs on columns it can recognise by their heading.)', S.plain(ctx.R.length) + ' पंक्तियाँ जाँचीं: दोहराई/खाली ID, PAN रूप, उसी स्तर के बाक़ी लोगों से दूर वेतन, दुर्लभ वर्तनी, ऋणात्मक राशि और असंभव तारीख़ें। सब ठीक निकला।'))); return Promise.resolve(); }
      var html = S.head(T(S.plain(rowsFlagged.length) + ' row' + (rowsFlagged.length === 1 ? '' : 's') + ' to look at, in ' + found.length + ' check' + (found.length === 1 ? '' : 's'), S.plain(rowsFlagged.length) + ' पंक्तियाँ देखने लायक, ' + found.length + ' जाँचों में')) +
        S.say(T('These are rows that look wrong, not proof that they are wrong: please look at each. Nothing has been changed. “Row” is the row number in the table.', 'ये वे पंक्तियाँ हैं जो गलत लगती हैं, गलत होने का प्रमाण नहीं: कृपया हर एक देखें। कुछ बदला नहीं गया। “पंक्ति” तालिका की पंक्ति संख्या है।'));
      found.forEach(function (f) {
        html += '<div class="ch-head-line">' + esc(T(f.title.en, f.title.hi)) + ' <span class="cc-t">(' + S.plain(f.items.length) + ')</span></div><div style="overflow:auto"><table class="ch-tbl"><tr><th>' + esc(T('Row', 'पंक्ति')) + '</th><th>' + esc(T('Why', 'क्यों')) + '</th></tr>' +
          f.items.slice(0, 8).map(function (it) { return '<tr><td>' + (it.row + 1) + '</td><td>' + esc(it.why) + '</td></tr>'; }).join('') + '</table></div>' + (f.items.length > 8 ? S.say(T((f.items.length - 8) + ' more, all in the CSV and at the top of the table.', (f.items.length - 8) + ' और, सब CSV और तालिका के ऊपर।')) : '');
      });
      html += '<div class="ch-acts"><button class="tb-btn primary" data-au-top="1">⬆ ' + esc(T('Bring these rows to the top', 'ये पंक्तियाँ ऊपर लाएँ')) + '</button><button class="tb-btn" data-au-csv="1">⬇ CSV</button></div><div data-au-done></div>';
      var card = S.card(title, html);
      card.querySelector('[data-au-top]').onclick = function () {
        var set = {}; rowsFlagged.forEach(function (i) { set[i] = 1; }); var order = rowsFlagged.slice(); for (var i = 0; i < ctx.R.length; i++) if (!set[i]) order.push(i);
        try { AG.reorder(order, T(rowsFlagged.length + ' rows that look wrong brought to the top', rowsFlagged.length + ' संदिग्ध पंक्तियाँ ऊपर लाईं')); C.ctx = null; card.querySelector('[data-au-top]').disabled = true; card.querySelector('[data-au-done]').innerHTML = S.ok(T('The ' + rowsFlagged.length + ' rows are now the first rows of the table. Undo puts the old order back.', rowsFlagged.length + ' पंक्तियाँ अब तालिका की पहली पंक्तियाँ हैं। Undo पुराना क्रम लौटाता है।')); } catch (e) { card.querySelector('[data-au-done]').innerHTML = '<div class="big-err">' + esc(e.message) + '</div>'; }
      };
      card.querySelector('[data-au-csv]').onclick = function () {
        var rows = [['Row', 'Why'].concat(ctx.H.map(String))]; rowsFlagged.forEach(function (i) { rows.push([i + 1, flagged[i].join(' | ')].concat(ctx.R[i])); });
        var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv(rows)], { type: 'text/csv;charset=utf-8' })); a.download = 'rows-to-check.csv'; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
      };
      return Promise.resolve();
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);
