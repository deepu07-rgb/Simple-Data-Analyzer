// =====================================================================
//  MONTHLY REPORT  /  मासिक रिपोर्ट — the numbers behind the one-page PDF
//  Offices send the same page every month: how many records, the total, how it compares with last month, who is highest, one chart.
//  This module finds the date column, lists the months in the file, and for one month works out those figures and writes the
//  sentences in English or Hindi. It only reads the table (nothing is changed). The page itself is drawn in 53-ui-monthly.js.
//    STL.monthly.parseDate(v, dayFirst)        -> { y, m, d } or null   (dd/mm/yyyy, yyyy-mm-dd, 5 Jan 2024, Excel serial numbers, Hindi digits and month names)
//    STL.monthly.dateColumns(H, R)             -> [{ ci, name, share, dayFirst }]  best first
//    STL.monthly.months(H, R, ci, dayFirst)    -> [{ key:'2024-03', y, m, n }]    oldest first
//    STL.monthly.suggest(H, R, ci)             -> { measures:[{ci,name,fn}], groups:[{ci,name,distinct}] }
//    STL.monthly.compute(H, R, o)              -> the figures of one month (see below)
//    STL.monthly.story(res, lang)              -> the sentences for the page
//    STL.monthly.monthName(y, m, lang), STL.monthly.indian(n)
// =====================================================================
(function (root) {
  'use strict';
  var STL = root.STL = root.STL || {}, M = STL.monthly = {};
  function s(v) { return v == null ? '' : String(v); }
  var MON_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var MON_HI = ['जनवरी', 'फ़रवरी', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुलाई', 'अगस्त', 'सितंबर', 'अक्तूबर', 'नवंबर', 'दिसंबर'];
  var HI_PREFIX = [/^जन/, /^फर/, /^मार/, /^अप्र/, /^मई/, /^जून/, /^जुल/, /^अग/, /^सित/, /^अक्/, /^नव/, /^दिस/];
  M.monthName = function (y, m, lang) { return (lang === 'hi' ? MON_HI : MON_EN)[m - 1] + ' ' + y; };
  M.monthShort = function (m, lang) { return lang === 'hi' ? MON_HI[m - 1] : MON_EN[m - 1].slice(0, 3); };

  function monthFromWord(w) {
    w = s(w).normalize('NFC').trim().replace(/\./g, '');
    if (/^[A-Za-z]+$/.test(w)) { var l = w.toLowerCase(); if (l.length < 3) return 0; for (var i = 0; i < 12; i++) if (MON_EN[i].toLowerCase().indexOf(l) === 0) return i + 1; if (l === 'sept') return 9; return 0; }
    if (/[ऀ-ॿ]/.test(w)) { w = w.replace(/\u095E/g, 'फ').replace(/\u093C/g, ''); for (var j = 0; j < 12; j++) if (HI_PREFIX[j].test(w)) return j + 1; }
    return 0;
  }
  function devDigits(t) { return t.replace(/[०-९]/g, function (c) { return String(c.charCodeAt(0) - 0x966); }); }
  function daysIn(y, m) { return new Date(Date.UTC(y, m, 0)).getUTCDate(); }
  function valid(y, m, d) { return y >= 1900 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= daysIn(y, m); }
  function yy(n) { n = +n; return n < 100 ? (n < 70 ? 2000 + n : 1900 + n) : n; }

  // One cell -> a calendar day. dayFirst (Indian usage) is the default for 05/03/2024.
  M.parseDate = function (v, dayFirst) {
    if (v == null || v === '') return null;
    if (Object.prototype.toString.call(v) === '[object Date]') return isNaN(v) ? null : { y: v.getFullYear(), m: v.getMonth() + 1, d: v.getDate() };
    if (typeof v === 'number') { if (v > 20000 && v < 80000 && Math.abs(v - Math.round(v)) < 1) { var dt = new Date(Math.round((v - 25569) * 86400000)); return { y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, d: dt.getUTCDate() }; } return null; }
    var t = devDigits(s(v).normalize('NFC').trim()), a;
    if (!t || t.length > 40) return null;
    if ((a = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T\s,].*)?$/.exec(t))) return valid(+a[1], +a[2], +a[3]) ? { y: +a[1], m: +a[2], d: +a[3] } : null;
    if ((a = /^(\d{1,2})[-/.\s](\d{1,2})[-/.\s](\d{2}|\d{4})(?:[T\s,].*)?$/.exec(t))) {
      var p = +a[1], q = +a[2], y = yy(a[3]), d = dayFirst === false ? q : p, m = dayFirst === false ? p : q;
      if (!valid(y, m, d) && valid(y, p, q)) { m = p; d = q; } else if (!valid(y, m, d) && valid(y, q, p)) { m = q; d = p; }       // 25/03 can only be day 25
      return valid(y, m, d) ? { y: y, m: m, d: d } : null;
    }
    if ((a = /^(\d{1,2})[-/.\s,]+([A-Za-zऀ-ॿ़.]+)[-/.\s,]+(\d{2}|\d{4})$/.exec(t))) { var mo = monthFromWord(a[2]); return mo && valid(yy(a[3]), mo, +a[1]) ? { y: yy(a[3]), m: mo, d: +a[1] } : null; }
    if ((a = /^([A-Za-z]{3,9}\.?)[-/.\s]+(\d{1,2})(?:st|nd|rd|th)?,?[-/.\s]+(\d{2}|\d{4})$/.exec(t))) { var mo2 = monthFromWord(a[1]); return mo2 && valid(yy(a[3]), mo2, +a[2]) ? { y: yy(a[3]), m: mo2, d: +a[2] } : null; }
    if ((a = /^([A-Za-zऀ-ॿ़.]+)[-/.\s,]+(\d{4})$/.exec(t))) { var mo3 = monthFromWord(a[1]); return mo3 ? { y: +a[2], m: mo3, d: 1 } : null; }   // "March 2024" has no day: counted on the 1st
    return null;
  };

  var DATENAME = /date|dt\b|day|dated|दिनांक|तारीख|तिथि|तिथी|समय|period|month|माह|महीना/i;
  function dayFirstOf(R, ci) {
    var df = null;
    for (var r = 0; r < R.length && r < 800; r++) {
      var a = /^(\d{1,2})[-/.](\d{1,2})[-/.]\d{2,4}/.exec(devDigits(s(R[r][ci]).trim())); if (!a) continue;
      if (+a[1] > 12) return true; if (+a[2] > 12) df = false;
    }
    return df === null ? true : df;
  }
  M.dateColumns = function (H, R) {
    var out = [];
    (H || []).forEach(function (h, ci) {
      var seen = 0, ok = 0, df = dayFirstOf(R, ci), hinted = DATENAME.test(s(h)), numbers = 0;
      for (var r = 0; r < R.length && seen < 600; r++) {
        var v = R[r][ci]; if (v == null || s(v).trim() === '') continue; seen++;
        if (typeof v === 'number' || /^\d{5}(\.0+)?$/.test(s(v).trim())) { if (!hinted) continue; numbers++; v = +v; }      // a plain number is a date only under a date heading
        if (M.parseDate(v, df)) ok++;
      }
      if (seen >= 3 && ok / seen >= 0.7) out.push({ ci: ci, name: s(h), share: ok / seen, dayFirst: df, hinted: hinted });
    });
    return out.sort(function (a, b) { return (b.hinted - a.hinted) || (b.share - a.share) || (a.ci - b.ci); });
  };
  function key(y, m) { return y + '-' + (m < 10 ? '0' + m : m); }
  M.monthKey = key;
  M.months = function (H, R, ci, dayFirst) {
    var cnt = {};
    R.forEach(function (r) { var d = M.parseDate(r[ci], dayFirst); if (d) { var k = key(d.y, d.m); (cnt[k] || (cnt[k] = { key: k, y: d.y, m: d.m, n: 0 })).n++; } });
    return Object.keys(cnt).sort().map(function (k) { return cnt[k]; });
  };
  M.prevKey = function (y, m) { return m === 1 ? key(y - 1, 12) : key(y, m - 1); };

  // ------------------------------------------------------------ numbers
  function indian(n, dec) {
    if (n == null || !isFinite(n)) return '–';
    dec = dec == null ? (Math.abs(n) < 1000 && n !== Math.round(n) ? 2 : 0) : dec;
    var neg = n < 0, t = Math.abs(n).toFixed(dec).split('.'), i = t[0], last3 = i.slice(-3), rest = i.slice(0, -3);
    if (rest) last3 = rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' + last3;
    return (neg ? '-' : '') + last3 + (t[1] ? '.' + t[1] : '');
  }
  M.indian = indian;
  function num(v) {
    if (typeof v === 'number') return isFinite(v) ? v : null;
    if (STL.charts && STL.charts.num) return STL.charts.num(v);
    var t = s(v).replace(/[,\s₹]/g, ''); return t !== '' && /^-?\d+(\.\d+)?$/.test(t) ? +t : null;
  }

  // ------------------------------------------------------------ what to add up, what to group by
  M.suggest = function (H, R, dateCol) {
    var CH = STL.charts, idx = []; for (var i = 0; i < R.length && i < 6000; i++) idx.push(i);
    var out = { measures: [], groups: [] };
    if (CH && CH.profile && CH.isMeasure) {
      var prof = CH.profile(H, R, idx), meas = CH.rankMeasures(prof.filter(function (p) { return CH.isMeasure(p) && p.index !== dateCol; }));
      out.measures = meas.slice(0, 6).map(function (p) { return { ci: p.index, name: p.name, fn: CH.fnFor(p) }; });
      var cats = CH.groupColumns(prof, meas, R, idx).filter(function (p) { return p.index !== dateCol && !p.date; });
      out.groups = cats.slice(0, 8).map(function (p) { return { ci: p.index, name: p.name, distinct: p.distinct }; });
      return out;
    }
    (H || []).forEach(function (h, ci) {                                    // plain fallback: numbers are measures, short text columns are groups
      if (ci === dateCol) return;
      var n = 0, k = 0, d = {}; for (var r = 0; r < R.length && n < 500; r++) { var v = R[r][ci]; if (v == null || s(v).trim() === '') continue; n++; if (num(v) !== null) k++; d[s(v).trim()] = 1; }
      var dn = Object.keys(d).length;
      if (n >= 3 && k / n >= 0.8 && dn > 12) out.measures.push({ ci: ci, name: s(h), fn: 'sum' });
      else if (n >= 3 && k / n < 0.3 && dn >= 2 && dn <= 40) out.groups.push({ ci: ci, name: s(h), distinct: dn });
    });
    return out;
  };

  // ------------------------------------------------------------ one month
  // o = { dateCol, dayFirst, month:'2024-03', measure:{ci,fn}|null (null = count the records), group:ci|null, top:8 }
  M.compute = function (H, R, o) {
    var mk = o.month, a = /^(\d{4})-(\d{2})$/.exec(mk || ''); if (!a) throw new Error('month');
    var y = +a[1], mo = +a[2], pk = M.prevKey(y, mo), me = o.measure || null, fn = me ? me.fn : 'count', top = o.top || 8, nd = daysIn(y, mo);
    var cur = { n: 0, sum: 0, k: 0 }, prev = { n: 0, sum: 0, k: 0 }, undated = 0, blanks = 0, G = {}, GP = {}, day = []; for (var d0 = 0; d0 < nd; d0++) day.push({ n: 0, sum: 0, k: 0 });
    function add(b, v) { b.n++; if (v !== null) { b.sum += v; b.k++; } }
    function value(b) { return fn === 'count' ? b.n : fn === 'avg' ? (b.k ? b.sum / b.k : null) : (b.k || !me ? b.sum : null); }
    R.forEach(function (r) {
      var dt = M.parseDate(r[o.dateCol], o.dayFirst);
      if (!dt) { if (s(r[o.dateCol]).trim() !== '') undated++; return; }
      var k = key(dt.y, dt.m); if (k !== mk && k !== pk) return;
      var v = me ? num(r[me.ci]) : null, isCur = k === mk;
      if (me && v === null && isCur) blanks++;
      add(isCur ? cur : prev, v);
      if (o.group != null) { var g = s(r[o.group]).trim(); if (g !== '') { var T = isCur ? G : GP; add(T[g] || (T[g] = { n: 0, sum: 0, k: 0 }), v); } }
      if (isCur) add(day[dt.d - 1], v);
    });
    var res = { month: mk, y: y, m: mo, prevMonth: pk, fn: fn, measure: me ? { ci: me.ci, name: s(H[me.ci]), fn: me.fn } : null, groupName: o.group != null ? s(H[o.group]) : '',
      rows: cur.n, prevRows: prev.n, total: value(cur), prevTotal: value(prev), undated: undated, blanks: blanks, days: day.map(function (b, i) { return { d: i + 1, n: b.n, value: value(b) }; }) };
    res.change = (res.total !== null && res.prevTotal !== null && res.prevTotal !== 0) ? (res.total - res.prevTotal) / Math.abs(res.prevTotal) * 100 : null;
    res.rowsChange = prev.n ? (cur.n - prev.n) / prev.n * 100 : null;
    if (me && fn === 'sum' && cur.k) res.average = cur.sum / cur.k;
    if (o.group != null) {
      var list = Object.keys(G).map(function (g) { var v = value(G[g]), pv = GP[g] ? value(GP[g]) : null; return { label: g, value: v, prev: pv, n: G[g].n }; }).filter(function (x) { return x.value !== null; });
      list.sort(function (p, q) { return q.value - p.value || (p.label < q.label ? -1 : 1); });
      var sumAll = fn === 'avg' ? null : list.reduce(function (t, x) { return t + x.value; }, 0);
      list.forEach(function (x) { x.share = sumAll ? x.value / sumAll * 100 : null; x.change = (x.prev !== null && x.prev !== 0) ? (x.value - x.prev) / Math.abs(x.prev) * 100 : null; });
      res.groupCount = list.length; res.groups = list.slice(0, top);
      if (fn !== 'avg' && list.length > top) { var rest = list.slice(top), rv = rest.reduce(function (t, x) { return t + x.value; }, 0); res.others = { label: '', value: rv, n: rest.length, share: sumAll ? rv / sumAll * 100 : null }; }
    }
    return res;
  };

  // ------------------------------------------------------------ the sentences
  function pct(x) { return (Math.abs(x) >= 10 ? Math.round(x) : Math.round(x * 10) / 10) + '%'; }
  M.pct = pct;
  M.story = function (res, lang) {
    var hi = lang === 'hi', out = [], mn = M.monthName(res.y, res.m, lang), pm = /^(\d{4})-(\d{2})$/.exec(res.prevMonth), pn = M.monthName(+pm[1], +pm[2], lang), what = res.measure ? res.measure.name : '', f = res.fn;
    var word = f === 'avg' ? (hi ? 'औसत ' : 'Average ') : (f === 'count' ? '' : (hi ? 'कुल ' : 'Total '));
    if (!res.rows) { out.push(hi ? mn + ' में इस फ़ाइल में कोई रिकॉर्ड नहीं है।' : 'There are no records for ' + mn + ' in this file.'); return out; }
    if (f === 'count') out.push(hi ? mn + ' में ' + indian(res.rows) + ' रिकॉर्ड हैं।' : mn + ' has ' + indian(res.rows) + ' records.');
    else out.push(hi ? mn + ' का ' + word + what + ': ' + indian(res.total) + ' (' + indian(res.rows) + ' रिकॉर्ड से)।' : word + what + ' for ' + mn + ': ' + indian(res.total) + ' (from ' + indian(res.rows) + ' records).');
    if (res.prevRows) {
      var ch = f === 'count' ? res.rowsChange : res.change;
      if (ch === null || ch === undefined) out.push(hi ? pn + ' से तुलना संभव नहीं (पिछले माह का मान शून्य या खाली है)।' : 'No comparison with ' + pn + ' is possible (last month\'s value is zero or empty).');
      else if (Math.abs(ch) < 0.05) out.push(hi ? 'यह ' + pn + ' के बराबर है।' : 'This is the same as ' + pn + '.');
      else out.push(hi ? 'यह ' + pn + ' (' + indian(f === 'count' ? res.prevRows : res.prevTotal) + ') से ' + pct(ch) + (ch > 0 ? ' अधिक' : ' कम') + ' है।' : 'This is ' + pct(ch) + (ch > 0 ? ' higher' : ' lower') + ' than ' + pn + ' (' + indian(f === 'count' ? res.prevRows : res.prevTotal) + ').');
    } else out.push(hi ? pn + ' का कोई रिकॉर्ड फ़ाइल में नहीं है, इसलिए तुलना नहीं दी गई।' : 'There are no records for ' + pn + ' in this file, so there is no comparison.');
    if (res.groups && res.groups.length) {
      var g0 = res.groups[0], gl = res.groups[res.groups.length - 1];
      out.push(hi ? res.groupName + ' में सबसे अधिक: ' + g0.label + ' — ' + indian(g0.value) + (g0.share !== null ? ' (' + pct(g0.share) + ')' : '') + '।' : 'Highest ' + res.groupName + ': ' + g0.label + ' — ' + indian(g0.value) + (g0.share !== null ? ' (' + pct(g0.share) + ' of the total)' : '') + '.');
      if (res.groups.length > 2) out.push(hi ? 'सबसे कम (दिखाए गए में): ' + gl.label + ' — ' + indian(gl.value) + '।' : 'Lowest of those shown: ' + gl.label + ' — ' + indian(gl.value) + '.');
    }
    var best = res.days.filter(function (d) { return d.value !== null && d.n; }).sort(function (a, b) { return b.value - a.value; })[0];
    if (best && res.days.filter(function (d) { return d.n; }).length >= 5) out.push(hi ? 'सबसे व्यस्त दिन: ' + best.d + ' ' + MON_HI[res.m - 1] + ' (' + indian(best.value) + ')।' : 'Busiest day: ' + best.d + ' ' + MON_EN[res.m - 1] + ' (' + indian(best.value) + ').');
    return out;
  };
  M.cautions = function (res, lang) {
    var hi = lang === 'hi', c = [];
    if (res.undated) c.push(hi ? indian(res.undated) + ' पंक्तियों में तारीख पढ़ी नहीं जा सकी; वे गिनी नहीं गईं।' : indian(res.undated) + ' rows had a date that could not be read and are not counted.');
    if (res.blanks) c.push(hi ? res.measure.name + ' के ' + indian(res.blanks) + ' खाने खाली हैं।' : indian(res.blanks) + ' cells of ' + (res.measure ? res.measure.name : '') + ' are empty.');
    c.push(hi ? 'आँकड़े फ़ाइल की पंक्तियों से गिने गए हैं; उच्च कार्यालय को भेजने से पहले जाँच लें।' : 'Figures are worked out from the rows of the file; please check them before sending to a higher office.');
    return c;
  };
})(typeof window !== 'undefined' ? window : globalThis);
