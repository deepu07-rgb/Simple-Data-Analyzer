/*
 * Analytics skills for the chat: a month-by-month forecast, a pivot (cross-tab) and a written executive summary.
 *   forecast     “forecast the next 3 months of sales”   “predict next quarter's total amount”   “agle 3 mahine ka sales ka anuman”   “अगले 3 महीने की Sales का अनुमान”
 *                months are added up (or averaged, or the rows counted), a straight line is fitted through them (a yearly pattern is added only when there are 2 years of months),
 *                and the next months are shown with a range, a small chart, a table and a CSV. Fewer than 6 months of history: it says so and does not guess.
 *   pivot        “pivot of region by product”   “cross-tab of level by gender”   “total sales by region and product pivot”   “region product ka pivot banao”
 *                a matrix with row and column totals, a switch to “% of each row”, the biggest groups only (the rest are kept together as “Other”), a CSV.
 *   summary      “executive summary of this data”   “summary for the SP”   “talking points”   “कार्यकारी सारांश”
 *                bullet findings, each counted from the rows (size, biggest groups, totals and averages, the direction month by month, empty cells, repeated rows,
 *                the mistake-check). Copy / add to the dashboard findings. With the AI pack a button asks the local model to put the SAME findings into a paragraph;
 *                the server throws the paragraph away if it contains any number that is not in the findings.
 * Every number is counted by the app from the rows; the model never produces one.
 */
(function (root) {
  'use strict';
  var STL = root.STL, C = STL && STL.chat, U = STL && STL.ui, S = STL && STL.skills; if (!STL || !C || !U || !S) return;
  var T = U.T, esc = U.esc, AN = STL.analytics = {};

  // ------------------------------------------------------------------ small helpers
  function num(v) { if (v === null || v === undefined) return null; var s = String(v).replace(/[,₹\s]/g, ''); return s !== '' && /^[-+]?\d*\.?\d+(e[-+]?\d+)?$/i.test(s) ? parseFloat(s) : null; }
  function blank(v) { return v === null || v === undefined || String(v).trim() === ''; }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function mlabel(k) { var p = String(k).split('-'); return MON[+p[1] - 1] + ' ' + p[0]; }
  function addMonths(k, h) { var p = String(k).split('-'), t = (+p[0]) * 12 + (+p[1] - 1) + h; return Math.floor(t / 12) + '-' + pad((t % 12) + 1); }
  function monthIndex(k) { var p = String(k).split('-'); return (+p[0]) * 12 + (+p[1] - 1); }
  function mean(a) { return a.length ? a.reduce(function (s, x) { return s + x; }, 0) / a.length : 0; }
  function median(a) { if (!a.length) return 0; var b = a.slice().sort(function (x, y) { return x - y; }), m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; }
  function fmt(v) { if (v === null || v === undefined || isNaN(v)) return '–'; var a = Math.abs(v); return a >= 100 ? S.plain(Math.round(v)) : Number(v).toLocaleString('en-IN', { maximumFractionDigits: 1 }); }
  function pct(v) { return (Math.round(v * 10) / 10).toLocaleString('en-IN', { maximumFractionDigits: 1 }) + '%'; }
  function csvText(rows) { return '﻿' + rows.map(function (r) { return r.map(function (x) { x = String(x == null ? '' : x); return /[",\n]/.test(x) ? '"' + x.replace(/"/g, '""') + '"' : x; }).join(','); }).join('\r\n'); }
  function download(name, text) {
    var b = new Blob([text], { type: 'text/csv;charset=utf-8' }), a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function copyText(text) {
    try { if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text).catch(function () { return legacyCopy(text); }); } catch (e) { /* fall back */ }
    return Promise.resolve(legacyCopy(text));
  }
  function legacyCopy(text) { try { var t = document.createElement('textarea'); t.value = text; t.style.position = 'fixed'; t.style.opacity = '0'; document.body.appendChild(t); t.select(); var ok = document.execCommand('copy'); t.remove(); return ok; } catch (e) { return false; } }
  function dateMsOf(v) {
    var CH = STL.charts; if (CH && CH.dateMs) return CH.dateMs(v);
    var s = String(v == null ? '' : v).trim(), m;
    if ((m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(s))) return Date.UTC(+m[1], +m[2] - 1, +m[3]);
    if ((m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/.exec(s))) return Date.UTC(+m[3], +m[2] - 1, +m[1]);
    return null;
  }

  // ------------------------------------------------------------------ which columns does the sentence name?
  function nz(s) { return String(s == null ? '' : s).replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().replace(/[_\-\/.]+/g, ' ').replace(/[^a-z0-9ऀ-ॿ ]+/g, ' ').replace(/\s+/g, ' ').trim(); }
  function stem(w) { return w.length > 3 && /ies$/.test(w) ? w.slice(0, -3) + 'y' : w.length > 3 && /(ses|xes|ches|shes)$/.test(w) ? w.slice(0, -2) : w.length > 3 && /s$/.test(w) && !/ss$/.test(w) ? w.slice(0, -1) : w; }
  var GENERIC = { id: 1, no: 1, number: 1, code: 1, name: 1, the: 1, of: 1, a: 1, an: 1 };
  // the columns named in a sentence, in the order they are named: [{ i, at, exact }]
  AN.mentions = function (q, H) {
    var nq = nz(q), words = nq ? nq.split(' ') : [], sw = words.map(stem), padded = ' ' + nq + ' ', out = [], byCol = {};
    H.forEach(function (h, i) {
      var nh = nz(h); if (!nh) return; var at = padded.indexOf(' ' + nh + ' '), exact = at >= 0, pos = -1;
      if (exact) pos = padded.slice(0, at + 1).split(' ').length - 2;
      else {
        var hw = nh.split(' ').filter(function (w) { return !GENERIC[w] && w.length >= 2; }).map(stem); if (!hw.length || (hw.length === 1 && hw[0].length < 3)) return;
        var idx = hw.map(function (w) { return sw.indexOf(w); }); if (idx.some(function (x) { return x < 0; })) return; pos = Math.min.apply(null, idx);
      }
      byCol[i] = { i: i, at: Math.max(pos, 0), exact: exact, len: nh.length }; out.push(byCol[i]);
    });
    var m = /\bcol(?:umn)?\.?\s+([A-Za-z]{1,2})\b/i.exec(q); if (m) { var ci = S.colIndex(m[1]); if (ci >= 0 && ci < H.length && !byCol[ci]) out.push({ i: ci, at: 0, exact: true, len: 99 }); }
    // a longer header that contains a shorter one wins (“order date” over “date”)
    out = out.filter(function (a) { return !out.some(function (b) { return b !== a && b.len > a.len && nz(H[b.i]).indexOf(nz(H[a.i])) >= 0; }); });
    return out.sort(function (a, b) { return a.at - b.at || b.len - a.len; });
  };
  // the same sentence read again after the Hinglish words are turned into English (“agle 3 mahine ka sales ka anuman”)
  function readings(q, ctx) {
    var out = [String(q || '')];
    try { var HI = STL.hindi; if (HI && HI.hinglish && /[a-z]/i.test(q)) { var h = HI.hinglish(q, ctx.H, ctx.cat); if (h && h.changed && h.q) out.push(h.q); } } catch (e) { /* the plain sentence is still read */ }
    return out;
  }
  function mentionsAll(q, ctx) {
    var seen = {}, out = []; readings(q, ctx).forEach(function (r) { AN.mentions(r, ctx.H.map(String)).forEach(function (m) { if (!seen[m.i]) { seen[m.i] = 1; out.push(m); } }); });
    return out;
  }
  function isMeasure(c) { return !!c && (c.measure || (c.numeric && !(c.p && (c.p.year || c.p.unique)))); }
  function isCat(c) { return !!c && !c.numeric && !c.date && (c.cat || c.catOk) && c.p && c.p.distinct >= 2 && c.p.distinct <= 400; }

  // ------------------------------------------------------------------ month by month series and the straight-line forecast
  // rows → { points: [{ k:'2025-03', y, n }], missing, lastDay, lastDays } ; fn: sum | avg | count; empty months in the range are kept (y null)
  AN.series = function (rows, di, vi, fn, toMs) {
    toMs = toMs || dateMsOf; var by = {}, keys = [], lastKey = null, lastDay = 0;
    rows.forEach(function (r) {
      var ms = toMs(r[di]); if (ms === null || ms === undefined || isNaN(ms)) return; var d = new Date(ms), k = d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1);
      var x = fn === 'count' ? 1 : num(r[vi]); if (x === null) return;
      if (!by[k]) { by[k] = { s: 0, n: 0, day: 0 }; keys.push(k); } by[k].s += x; by[k].n++; if (d.getUTCDate() > by[k].day) by[k].day = d.getUTCDate();
    });
    if (!keys.length) return { points: [], missing: 0, lastDay: 0, lastDays: 0 };
    keys.sort(); var first = keys[0], last = keys[keys.length - 1], pts = [], span = monthIndex(last) - monthIndex(first) + 1, miss = 0;
    for (var h = 0; h < span; h++) { var k2 = addMonths(first, h), b = by[k2]; if (!b) { miss++; pts.push({ k: k2, y: null, n: 0 }); } else pts.push({ k: k2, y: fn === 'avg' ? b.s / b.n : b.s, n: b.n }); }
    var ld = by[last], ly = +last.split('-')[0], lm = +last.split('-')[1];
    return { points: pts, missing: miss, lastDay: ld.day, lastDays: new Date(Date.UTC(ly, lm, 0)).getUTCDate() };
  };
  function fit(xs, ys) {
    var n = xs.length, mx = mean(xs), my = mean(ys), sxx = 0, sxy = 0; for (var i = 0; i < n; i++) { sxx += (xs[i] - mx) * (xs[i] - mx); sxy += (xs[i] - mx) * (ys[i] - my); }
    var b = sxx ? sxy / sxx : 0; return { a: my - b * mx, b: b };
  }
  // points: [{k, y}] (y may be null for an empty month) → the line, the scatter around it and the next n months
  AN.forecast = function (points, n, opts) {
    opts = opts || {}; n = Math.max(1, Math.min(24, n | 0 || 3));
    var xs = [], ys = [], ks = []; points.forEach(function (p, i) { if (p.y !== null && p.y !== undefined) { xs.push(i); ys.push(p.y); ks.push(p.k); } });
    if (xs.length < 2) return null;
    var seasonal = xs.length >= 24 && points.length >= 24 && opts.seasonal !== false, seas = {}, f = fit(xs, ys), i;
    if (seasonal) {
      var res = {}, cnt = {}; for (i = 0; i < xs.length; i++) { var m = ks[i].split('-')[1], r0 = ys[i] - (f.a + f.b * xs[i]); res[m] = (res[m] || 0) + r0; cnt[m] = (cnt[m] || 0) + 1; }
      var okS = Object.keys(cnt).length === 12 && Object.keys(cnt).every(function (m2) { return cnt[m2] >= 2; });
      if (okS) { var tot = 0; Object.keys(res).forEach(function (m2) { seas[m2] = res[m2] / cnt[m2]; tot += seas[m2]; }); Object.keys(seas).forEach(function (m2) { seas[m2] -= tot / 12; }); var d2 = ys.map(function (y, j) { return y - seas[ks[j].split('-')[1]]; }); f = fit(xs, d2); } else seasonal = false;
    }
    var fitted = xs.map(function (x, j) { return f.a + f.b * x + (seasonal ? seas[ks[j].split('-')[1]] : 0); });
    var ssr = 0, sst = 0, my = mean(ys); for (i = 0; i < xs.length; i++) { ssr += (ys[i] - fitted[i]) * (ys[i] - fitted[i]); sst += (ys[i] - my) * (ys[i] - my); }
    var sd = xs.length > 2 ? Math.sqrt(ssr / (xs.length - 2)) : 0, band = 1.5 * sd, allNonNeg = ys.every(function (y) { return y >= 0; });
    var last = points[points.length - 1].k, out = [];
    for (var h = 1; h <= n; h++) { var k = addMonths(last, h), idx = points.length - 1 + h, y = f.a + f.b * idx + (seasonal ? seas[k.split('-')[1]] : 0), lo = y - band, hi = y + band; if (allNonNeg && lo < 0) lo = 0; if (allNonNeg && y < 0) y = 0; out.push({ k: k, y: y, lo: lo, hi: hi }); }
    var span = xs[xs.length - 1] - xs[0], change = f.b * span, dir = Math.abs(change) < sd || f.b === 0 ? 'flat' : f.b > 0 ? 'up' : 'down';
    if (sd === 0 && f.b !== 0) dir = f.b > 0 ? 'up' : 'down';
    return { slope: f.b, intercept: f.a, sd: sd, band: band, seasonal: seasonal, r2: sst ? 1 - ssr / sst : 1, mean: my, observed: xs.length, direction: dir, slopePct: my ? f.b / Math.abs(my) * 100 : 0, forecast: out, fitted: fitted };
  };
  // a small chart (no libraries): actual line, dashed forecast, shaded range
  AN.svg = function (hist, fc) {
    var W = 560, Hh = 220, L = 58, R = 12, Tp = 12, B = 30, all = hist.map(function (p) { return p.y; }).filter(function (y) { return y !== null; }).concat(fc.map(function (p) { return p.lo; }), fc.map(function (p) { return p.hi; }), fc.map(function (p) { return p.y; }));
    var lo = Math.min.apply(null, all), hi = Math.max.apply(null, all); if (hi === lo) { hi += 1; lo -= 1; }
    var n = hist.length + fc.length, X = function (i) { return L + (W - L - R) * (n > 1 ? i / (n - 1) : 0.5); }, Y = function (v) { return Tp + (Hh - Tp - B) * (1 - (v - lo) / (hi - lo)); };
    var segs = [], cur = []; hist.forEach(function (p, i) { if (p.y === null) { if (cur.length) segs.push(cur); cur = []; } else cur.push(X(i).toFixed(1) + ',' + Y(p.y).toFixed(1)); }); if (cur.length) segs.push(cur);
    var li = hist.length - 1, lastY = null; for (var j = hist.length - 1; j >= 0; j--) if (hist[j].y !== null) { li = j; lastY = hist[j].y; break; }
    var fpts = [X(li).toFixed(1) + ',' + Y(lastY).toFixed(1)].concat(fc.map(function (p, i) { return X(hist.length + i).toFixed(1) + ',' + Y(p.y).toFixed(1); }));
    var up = [X(li).toFixed(1) + ',' + Y(lastY).toFixed(1)].concat(fc.map(function (p, i) { return X(hist.length + i).toFixed(1) + ',' + Y(p.hi).toFixed(1); })), dn = fc.map(function (p, i) { return X(hist.length + i).toFixed(1) + ',' + Y(p.lo).toFixed(1); }).reverse();
    var tick = function (i) { return X(i).toFixed(1); };
    return '<svg viewBox="0 0 ' + W + ' ' + Hh + '" width="100%" role="img" aria-label="forecast chart" style="max-width:560px;font:10px sans-serif">' +
      '<line x1="' + L + '" y1="' + Y(lo).toFixed(1) + '" x2="' + (W - R) + '" y2="' + Y(lo).toFixed(1) + '" stroke="currentColor" opacity=".25"/><line x1="' + L + '" y1="' + Y(hi).toFixed(1) + '" x2="' + (W - R) + '" y2="' + Y(hi).toFixed(1) + '" stroke="currentColor" opacity=".12"/>' +
      '<text x="' + (L - 4) + '" y="' + (Y(hi) + 4).toFixed(1) + '" text-anchor="end" fill="currentColor">' + esc(fmt(hi)) + '</text><text x="' + (L - 4) + '" y="' + (Y(lo) + 4).toFixed(1) + '" text-anchor="end" fill="currentColor">' + esc(fmt(lo)) + '</text>' +
      '<polygon data-fc-band="1" points="' + up.concat(dn).join(' ') + '" fill="#2563eb" opacity=".15"/>' +
      segs.map(function (s) { return s.length > 1 ? '<polyline data-fc-actual="1" points="' + s.join(' ') + '" fill="none" stroke="#2563eb" stroke-width="2"/>' : '<circle cx="' + s[0].split(',')[0] + '" cy="' + s[0].split(',')[1] + '" r="2.5" fill="#2563eb"/>'; }).join('') +
      '<polyline data-fc-line="1" points="' + fpts.join(' ') + '" fill="none" stroke="#2563eb" stroke-width="2" stroke-dasharray="5 4"/>' +
      '<text x="' + tick(0) + '" y="' + (Hh - 10) + '" text-anchor="start" fill="currentColor">' + esc(mlabel(hist[0].k)) + '</text><text x="' + tick(hist.length - 1) + '" y="' + (Hh - 10) + '" text-anchor="middle" fill="currentColor">' + esc(mlabel(hist[hist.length - 1].k)) + '</text><text x="' + tick(n - 1) + '" y="' + (Hh - 10) + '" text-anchor="end" fill="currentColor">' + esc(mlabel(fc[fc.length - 1].k)) + '</text></svg>';
  };

  // ------------------------------------------------------------------ the forecast skill
  var WORDN = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, ek: 1, do: 2, teen: 3, char: 4, chaar: 4, paanch: 5, panch: 5, chhe: 6, chah: 6, chhah: 6, saat: 7, aath: 8, nau: 9, das: 10, 'एक': 1, 'दो': 2, 'तीन': 3, 'चार': 4, 'पाँच': 5, 'पांच': 5, 'छह': 6, 'छः': 6, 'सात': 7, 'आठ': 8, 'नौ': 9, 'दस': 10, 'ग्यारह': 11, 'बारह': 12 };
  var FC_STRONG = /\b(forecasts?|forecasting|predict(?:ion|ions|s|ed)?|projections?|anuman|anumaan|poorvanuman|purvanuman|poorvaanuman)\b|अनुमान|पूर्वानुमान|भविष्यवाणी|फोरकास्ट|प्रोजेक्शन/i;
  var FC_WEAK = /\b(project|projected|estimate|estimated)\b/i;
  var FUTURE = /\b(next|coming|upcoming|future|ahead|following|agle|agli|aage|aane\s+wale|aagami|aane\s+waale)\b|अगले|अगली|आगामी|आने\s+वाले|आगे/i;
  var UNIT = new RegExp('(\\d+|\\b(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|ek|do|teen|chaar|char|paanch|panch|chhe|chah|chhah|saat|aath|nau|das)\\b|एक|दो|तीन|चार|पाँच|पांच|छह|छः|सात|आठ|नौ|दस|ग्यारह|बारह)?\\s*(\\b(?:months?|mahine|mahina|mahinon|quarters?|quarterly|timahi|years?|yrs?|saal|sal|varsh|weeks?|hafte|hafta|days?|din)\\b|महीने|महीना|महीनों|महिने|तिमाही|साल|वर्ष|हफ्ते|सप्ताह|दिन)', 'i');
  var TOOLWORD = /\b(open|tool|dialog|window|screen|menu|button)\b|\bdash\s?board\b|डैशबोर्ड/i;
  function unitOf(s) {
    var m = UNIT.exec(s); if (!m) return null; var w = m[2].toLowerCase(), n = m[1] ? (/^\d+$/.test(m[1]) ? +m[1] : WORDN[m[1].toLowerCase()] || WORDN[m[1]]) : null;
    var kind = /^(month|mahin|महीन|महिन)/.test(w) ? 'month' : /^(quarter|timahi|तिमाही)/.test(w) ? 'quarter' : /^(year|yr|saal|sal|varsh|साल|वर्ष)/.test(w) ? 'year' : /^(week|hafta|hafte|हफ्त|सप्ताह)/.test(w) ? 'week' : 'day';
    if (n === null || n === undefined) n = /s$|mahine|mahinon|महीने|महीनों|hafte|हफ्ते|timahi|तिमाही/i.test(w) && !/^timahi$|^तिमाही$/i.test(w) ? 3 : 1;   // “next months” = 3, “next month / next quarter” = 1
    return { kind: kind, n: n };
  }
  AN.forecastRead = function (q, ctx) {
    var s = String(q || ''); if (!ctx || !ctx.R || !ctx.R.length || ctx.big || TOOLWORD.test(s)) return null;
    var strong = FC_STRONG.test(s), weak = FC_WEAK.test(s) && FUTURE.test(s); if (!strong && !weak) return null;
    var u = unitOf(s), future = FUTURE.test(s), ment = mentionsAll(s, ctx), cols = ctx.cat;
    var named = ment.filter(function (m) { return isMeasure(cols[m.i]); })[0], countish = /\b(number\s+of|count|how\s+many|kitne|kitni|applications?|cases?|entries|rows|records)\b|संख्या|कितने|कितनी/i.test(s);
    if (!named && !(future && u) && !countish) return null;
    var n = u && u.n ? u.n : 3, months = u ? (u.kind === 'quarter' ? n * 3 : u.kind === 'year' ? n * 12 : n) : n;
    if (u && (u.kind === 'week' || u.kind === 'day')) return { kind: 'monthly-only' };
    var di = (ment.filter(function (m) { return cols[m.i] && cols[m.i].date; })[0] || {}).i; if (di === undefined) { var dc = cols.filter(function (c) { return c.date; })[0]; di = dc ? dc.i : -1; }
    var fn = /\b(average|avg|mean|ausat)\b|औसत/i.test(s) ? 'avg' : 'sum', vi = named ? named.i : -1, inferred = false;
    if (vi < 0 && !countish) { var ms = cols.filter(function (c) { return c.measure; }); if (ms.length === 1) { vi = ms[0].i; inferred = true; } else return { kind: 'choose', di: di, months: months, fn: fn, options: ms.slice(0, 6).map(function (c) { return c.i; }) }; }
    if (vi < 0) fn = 'count';
    return { kind: 'forecast', di: di, vi: vi, fn: fn, months: Math.min(24, months), asked: n, unit: u ? u.kind : 'month', inferred: inferred };
  };

  function fnWords(fn, name) { return fn === 'count' ? [T('the number of rows', 'पंक्तियों की संख्या'), 'count'] : fn === 'avg' ? [T('the average ' + name, 'औसत ' + name), 'avg'] : [T('the total ' + name, 'कुल ' + name), 'sum']; }
  S.add({
    name: 'forecast',
    read: function (q, ctx) { return AN.forecastRead(q, ctx); },
    answer: function (q, ctx, r, title) {
      if (r.kind === 'monthly-only') return Promise.resolve(void S.card(title, S.head(T('I forecast month by month', 'मैं महीने-दर-महीने अनुमान लगाता हूँ')) + S.say(T('Daily and weekly forecasts are not built in. Ask for months, for example “forecast the next 3 months of sales”.', 'दैनिक और साप्ताहिक अनुमान अभी नहीं हैं। महीनों में पूछें, जैसे “forecast the next 3 months of sales”।'))));
      if (r.kind === 'choose') {
        if (r.di < 0) return Promise.resolve(void S.card(title, S.head(T('A forecast needs dates', 'अनुमान के लिए तारीख़ चाहिए')) + S.say(T('This file has no date column, so I cannot say what comes next month by month.', 'इस फ़ाइल में तारीख़ का कॉलम नहीं है, इसलिए महीने-दर-महीने आगे का अनुमान नहीं लग सकता।'))));
        return Promise.resolve(void S.card(title, S.head(T('Forecast which number?', 'किस संख्या का अनुमान?')) + S.say(T('I did not find which column you want forecast. Tap one:', 'मुझे नहीं मिला कि किस कॉलम का अनुमान चाहिए। एक चुनें:')) +
          '<div class="ch-acts">' + r.options.map(function (i) { return '<button class="tb-btn" data-q="' + esc('forecast the next ' + r.months + ' months of ' + (r.fn === 'avg' ? 'average ' : '') + ctx.H[i]) + '">' + esc(ctx.H[i]) + '</button>'; }).join('') + '</div>'));
      }
      if (r.di < 0) return Promise.resolve(void S.card(title, S.head(T('A forecast needs dates', 'अनुमान के लिए तारीख़ चाहिए')) + S.say(T('This file has no date column, so I cannot add up months. Open Tools to mark a column as a date, or ask for something that does not need dates.', 'इस फ़ाइल में तारीख़ का कॉलम नहीं है, इसलिए महीने नहीं जोड़ सकता।'))));
      var name = r.vi >= 0 ? String(ctx.H[r.vi]) : '', ser = AN.series(ctx.R, r.di, r.vi, r.fn), pts = ser.points, got = pts.filter(function (p) { return p.y !== null; }).length;
      if (got < 6) return Promise.resolve(void S.card(title, S.head(T('Too little history to forecast', 'अनुमान के लिए इतिहास बहुत कम')) + S.say(T('I found ' + got + ' month' + (got === 1 ? '' : 's') + ' with a value in “' + ctx.H[r.di] + '”. A straight-line forecast needs at least 6 months, otherwise it would be a guess.', '“' + ctx.H[r.di] + '” में मुझे ' + got + ' महीनों के मान मिले। सीधी रेखा का अनुमान कम से कम 6 महीनों पर टिकता है, वरना वह अंदाज़ा होगा।'))));
      if (ser.missing > 0.25 * pts.length) return Promise.resolve(void S.card(title, S.head(T('The months have big gaps', 'महीनों में बड़े अंतराल हैं')) + S.say(T(ser.missing + ' of the ' + pts.length + ' months between the first and last date have no rows at all, so a line through them would mislead. Fill the gaps or ask for a shorter period.', pts.length + ' में से ' + ser.missing + ' महीनों में कोई पंक्ति नहीं है, इसलिए उन पर रेखा खींचना भ्रामक होगा।'))));
      var f = AN.forecast(pts, r.months); if (!f) return Promise.resolve();
      var lbl = fnWords(r.fn, name)[0], hist = pts.slice(-Math.min(pts.length, 36)), tail = pts.slice(-6);
      var dirTxt = f.direction === 'flat' ? T('There is no clear rise or fall: the monthly values wander around ' + fmt(f.mean) + '.', 'कोई साफ़ बढ़त या गिरावट नहीं: मासिक मान लगभग ' + fmt(f.mean) + ' के आसपास घूमते हैं।')
        : T('The straight line ' + (f.direction === 'up' ? 'rises' : 'falls') + ' by about ' + fmt(Math.abs(f.slope)) + ' a month (' + pct(Math.abs(f.slopePct)) + ' of the monthly average).', 'सीधी रेखा हर महीने लगभग ' + fmt(Math.abs(f.slope)) + ' ' + (f.direction === 'up' ? 'बढ़ती' : 'घटती') + ' है (मासिक औसत का ' + pct(Math.abs(f.slopePct)) + ')।');
      var notes = [];
      if (r.unit === 'quarter' || r.unit === 'year') notes.push(T('Asked for ' + r.asked + ' ' + r.unit + (r.asked === 1 ? '' : 's') + ': shown as ' + r.months + ' months.', r.months + ' महीनों के रूप में दिखाया गया।'));
      if (r.inferred) notes.push(T('You did not name a column, so I used the only number column: “' + name + '”.', 'आपने कॉलम नहीं बताया, इसलिए एकमात्र संख्या वाला कॉलम “' + name + '” लिया।'));
      if (r.fn !== 'avg' && ser.lastDay < ser.lastDays - 3) notes.push(T('The last month (' + mlabel(pts[pts.length - 1].k) + ') has rows only up to day ' + ser.lastDay + ', so it may be incomplete and pull the line down.', 'आख़िरी महीने (' + mlabel(pts[pts.length - 1].k) + ') की पंक्तियाँ केवल ' + ser.lastDay + ' तारीख़ तक हैं, इसलिए वह अधूरा हो सकता है और रेखा को नीचे खींच सकता है।'));
      if (ser.missing) notes.push(T(ser.missing + ' month' + (ser.missing === 1 ? ' has' : 's have') + ' no rows and ' + (ser.missing === 1 ? 'is' : 'are') + ' left out of the line.', ser.missing + ' महीनों में पंक्तियाँ नहीं हैं; उन्हें रेखा से बाहर रखा गया।'));
      notes.push(f.seasonal ? T('With ' + f.observed + ' months of history a yearly pattern (some months always higher) is added to the line.', f.observed + ' महीनों के इतिहास से सालाना पैटर्न (कुछ महीने हमेशा ऊँचे) रेखा में जोड़ा गया।') : T('Less than 2 years of months, so no yearly pattern is added.', '2 साल से कम के महीने हैं, इसलिए सालाना पैटर्न नहीं जोड़ा गया।'));
      var rowsHtml = tail.map(function (p) { return '<tr><td>' + esc(mlabel(p.k)) + '</td><td>' + esc(p.y === null ? '–' : fmt(p.y)) + '</td><td>' + esc(T('actual', 'वास्तविक')) + '</td></tr>'; }).join('') + f.forecast.map(function (p) { return '<tr data-fc-row="1" style="font-weight:600"><td>' + esc(mlabel(p.k)) + '</td><td>' + esc(fmt(p.y)) + ' <span class="cc-t">(' + esc(fmt(p.lo)) + ' – ' + esc(fmt(p.hi)) + ')</span></td><td>' + esc(T('forecast', 'अनुमान')) + '</td></tr>'; }).join('');
      var html = S.head(T('Next ' + r.months + ' month' + (r.months === 1 ? '' : 's') + ' of ' + lbl, 'अगले ' + r.months + ' महीनों का अनुमान: ' + lbl)) +
        S.say(T('From ' + got + ' months (' + mlabel(pts[0].k) + ' to ' + mlabel(pts[pts.length - 1].k) + ') of “' + ctx.H[r.di] + '”. ' + (r.fn === 'count' ? 'Each month is the number of rows.' : r.fn === 'avg' ? 'Each month is the average of “' + name + '”.' : 'Each month is the total of “' + name + '”.'), '“' + ctx.H[r.di] + '” के ' + got + ' महीनों (' + mlabel(pts[0].k) + ' से ' + mlabel(pts[pts.length - 1].k) + ') से।')) +
        '<div data-fc-chart="1">' + AN.svg(hist, f.forecast) + '</div>' +
        '<div class="ch-say">' + esc(T('Solid line: what happened. Dashed line: the forecast. Shaded band: the range.', 'ठोस रेखा: जो हुआ। टूटी रेखा: अनुमान। छायादार पट्टी: दायरा।')) + '</div>' + S.say(dirTxt) +
        '<div style="overflow:auto"><table class="ch-tbl"><tr><th>' + esc(T('Month', 'महीना')) + '</th><th>' + esc(lbl) + '</th><th></th></tr>' + rowsHtml + '</table></div>' +
        '<div class="ch-say">⚠ ' + esc(T('This is a straight-line projection from the past months, not a promise. The range is ±1.5 × the usual scatter of the months around the line; it is not a probability.', 'यह पिछले महीनों से खिंची सीधी रेखा का अनुमान है, वादा नहीं। दायरा रेखा के आसपास महीनों के सामान्य बिखराव का ±1.5 गुना है; यह संभावना नहीं है।')) + '</div>' +
        notes.map(function (x) { return '<div class="ch-say">' + esc(x) + '</div>'; }).join('') + '<div class="ch-acts"><button class="tb-btn" data-fc-csv="1">⬇ CSV</button></div>';
      var card = S.card(title, html);
      card.querySelector('[data-fc-csv]').onclick = function () { download('stellura-forecast.csv', csvText([[T('Month', 'महीना'), lbl, 'type', 'low', 'high']].concat(pts.map(function (p) { return [mlabel(p.k), p.y === null ? '' : Math.round(p.y * 100) / 100, 'actual', '', '']; })).concat(f.forecast.map(function (p) { return [mlabel(p.k), Math.round(p.y * 100) / 100, 'forecast', Math.round(p.lo * 100) / 100, Math.round(p.hi * 100) / 100]; })))); };
      if (STL.logStep) try { STL.logStep('analytics', { en: 'Forecast of ' + lbl, hi: 'अनुमान: ' + lbl }, { en: r.months + ' months from ' + got + ' months of “' + ctx.H[r.di] + '”', hi: '' }); } catch (e) { /* the log is a help */ }
      return Promise.resolve();
    }
  });

  // ------------------------------------------------------------------ pivot
  // rows: table rows; ri / ci = the two grouping columns; vi = the number column (-1 = count rows); fn sum | avg | count
  AN.pivot = function (rows, ri, ci, vi, fn, opts) {
    opts = opts || {}; var maxR = opts.maxR || 30, maxC = opts.maxC || 15, cell = {}, rs = {}, cs = {}, tot = { s: 0, n: 0 };
    function key(v) { return blank(v) ? '(blank)' : String(v).trim(); }
    function bump(o, k, x) { var b = o[k] || (o[k] = { s: 0, n: 0 }); b.s += x; b.n++; }
    rows.forEach(function (r) {
      var x = fn === 'count' ? 1 : num(r[vi]); if (x === null) return; var a = key(r[ri]), b = key(r[ci]);
      bump(rs, a, x); bump(cs, b, x); bump(cell, a + '\u0001' + b, x); tot.s += x; tot.n++;
    });
    var weight = function (o, k) { return fn === 'avg' ? o[k].n : Math.abs(o[k].s); };
    function top(o, cap) { var ks = Object.keys(o).sort(function (p, q) { return weight(o, q) - weight(o, p) || (p < q ? -1 : 1); }); return ks.length > cap ? { keep: ks.slice(0, cap), rest: ks.slice(cap) } : { keep: ks, rest: [] }; }
    var R = top(rs, maxR), K = top(cs, maxC), rowKeys = R.keep.slice(), colKeys = K.keep.slice(), rowMem = R.keep.map(function (k) { return [k]; }), colMem = K.keep.map(function (k) { return [k]; });
    if (R.rest.length) { rowKeys.push('Other (' + R.rest.length + ' more)'); rowMem.push(R.rest); } if (K.rest.length) { colKeys.push('Other (' + K.rest.length + ' more)'); colMem.push(K.rest); }
    function agg(rk, ck) { var s = 0, n = 0; rk.forEach(function (a) { ck.forEach(function (b) { var c = cell[a + '\u0001' + b]; if (c) { s += c.s; n += c.n; } }); }); return { s: s, n: n }; }
    var val = function (b) { return b.n === 0 ? null : fn === 'avg' ? b.s / b.n : b.s; }, allR = Object.keys(rs), allC = Object.keys(cs);
    var cells = rowMem.map(function (rm) { return colMem.map(function (cm) { return val(agg(rm, cm)); }); });
    var rowTot = rowMem.map(function (rm) { return val(agg(rm, allC)); }), colTot = colMem.map(function (cm) { return val(agg(allR, cm)); });
    return { rowKeys: rowKeys, colKeys: colKeys, cells: cells, rowTot: rowTot, colTot: colTot, grand: val(tot), n: tot.n, fn: fn, totalRows: Object.keys(rs).length, totalCols: Object.keys(cs).length, otherRows: R.rest.length, otherCols: K.rest.length };
  };
  var PIVQ = /\bpivots?\b|\bcross\s?-?\s?tabs?\b|\bcrosstabs?\b|\btwo[-\s]way\s+table\b|\b(?:table|matrix)\s+of\b[^.]{0,60}\bby\b[^.]{0,60}\band\b|पिवट|पिवोट|क्रॉस\s?टैब/i;
  AN.pivotRead = function (q, ctx) {
    var s = String(q || ''); if (!ctx || !ctx.R || !ctx.R.length || ctx.big || /\b(open|tool|dialog|window|menu)\b|\bdash\s?board\b|\b(chart|graph|plot)\b/i.test(s)) return null;
    var base = s.replace(/\b(?:table|matrix)\b/gi, ' '), pv = PIVQ.test(s); if (!pv) return null;
    var ment = mentionsAll(s, ctx), cats = ment.filter(function (m) { return isCat(ctx.cat[m.i]); }), meas = ment.filter(function (m) { return isMeasure(ctx.cat[m.i]) && !isCat(ctx.cat[m.i]); });
    if (cats.length < 2) return null;
    var ri = cats[0].i, ci = cats[1].i, vi = meas.length ? meas[0].i : -1, fn = vi < 0 ? 'count' : (/\b(average|avg|mean|ausat)\b|औसत/i.test(base) ? 'avg' : 'sum');
    return { ri: ri, ci: ci, vi: vi, fn: fn };
  };
  function pivotHtml(P, rn, cn, mode, vlabel) {
    var cellText = function (v) { return v === null ? '–' : fmt(v); }, h = '<tr><th>' + esc(rn) + ' ↓ / ' + esc(cn) + ' →</th>' + P.colKeys.map(function (k) { return '<th>' + esc(k) + '</th>'; }).join('') + '<th>' + esc(T('Total', 'कुल')) + '</th></tr>';
    P.rowKeys.forEach(function (a, i) {
      var rt = P.rowTot[i]; h += '<tr><td><b>' + esc(a) + '</b></td>' + P.cells[i].map(function (v) { return '<td>' + esc(mode === 'row' ? (v === null || !rt ? '–' : pct(v / rt * 100)) : cellText(v)) + '</td>'; }).join('') + '<td><b>' + esc(mode === 'row' ? (rt ? '100%' : '–') : cellText(rt)) + '</b></td></tr>';
    });
    h += '<tr><td><b>' + esc(T('Total', 'कुल')) + '</b></td>' + P.colTot.map(function (v) { return '<td><b>' + esc(mode === 'row' ? (v === null || !P.grand ? '–' : pct(v / P.grand * 100)) : cellText(v)) + '</b></td>'; }).join('') + '<td><b>' + esc(mode === 'row' ? '100%' : cellText(P.grand)) + '</b></td></tr>';
    return '<table class="ch-tbl" data-pv-table="1">' + h + '</table>';
  }
  S.add({
    name: 'pivot',
    read: function (q, ctx) { return AN.pivotRead(q, ctx); },
    answer: function (q, ctx, r, title) {
      var rn = String(ctx.H[r.ri]), cn = String(ctx.H[r.ci]), vn = r.vi >= 0 ? String(ctx.H[r.vi]) : '', P = AN.pivot(ctx.R, r.ri, r.ci, r.vi, r.fn);
      if (!P.n) return Promise.resolve(void S.card(title, S.say(T('There are no usable rows for this pivot (the number column “' + vn + '” has no numbers).', 'इस पिवट के लिए उपयोगी पंक्तियाँ नहीं हैं।'))));
      var vlabel = r.fn === 'count' ? T('number of rows', 'पंक्तियों की संख्या') : (r.fn === 'avg' ? T('average ', 'औसत ') : T('total ', 'कुल ')) + vn, canPct = r.fn !== 'avg' && P.cells.every(function (row) { return row.every(function (v) { return v === null || v >= 0; }); });
      var notes = []; if (P.otherRows) notes.push(T('Showing the ' + (P.rowKeys.length - 1) + ' biggest of ' + P.totalRows + ' values of “' + rn + '”; the other ' + P.otherRows + ' are added together as “Other”.', '“' + rn + '” के ' + P.totalRows + ' में से सबसे बड़े ' + (P.rowKeys.length - 1) + ' दिखाए गए; बाकी ' + P.otherRows + ' “Other” में जोड़े गए।'));
      if (P.otherCols) notes.push(T('Showing the ' + (P.colKeys.length - 1) + ' biggest of ' + P.totalCols + ' values of “' + cn + '”; the other ' + P.otherCols + ' are added together as “Other”.', '“' + cn + '” के ' + P.totalCols + ' में से सबसे बड़े ' + (P.colKeys.length - 1) + ' दिखाए गए; बाकी ' + P.otherCols + ' “Other” में जोड़े गए।'));
      var chartQ = (r.fn === 'count' ? 'number of rows' : (r.fn === 'avg' ? 'average ' : 'total ') + vn) + ' by ' + rn + ' and ' + cn + ' as stacked chart';
      var html = S.head(T('Pivot: ' + vlabel + ' by ' + rn + ' and ' + cn, 'पिवट: ' + rn + ' और ' + cn + ' के अनुसार ' + vlabel)) + S.say(T(S.plain(P.n) + ' rows counted. Every cell is added up from your rows.', S.plain(P.n) + ' पंक्तियाँ गिनी गईं। हर खाना आपकी पंक्तियों से जोड़ा गया है।')) +
        '<div style="overflow:auto" data-pv-wrap="1">' + pivotHtml(P, rn, cn, 'values', vlabel) + '</div>' + notes.map(function (x) { return '<div class="ch-say">' + esc(x) + '</div>'; }).join('') +
        '<div class="ch-acts">' + (canPct ? '<button class="tb-btn" data-pv-mode="row">% ' + esc(T('of each row', 'हर पंक्ति का')) + '</button>' : '') + '<button class="tb-btn" data-pv-mode="values" style="display:none">123 ' + esc(T('Values', 'मान')) + '</button><button class="tb-btn" data-pv-csv="1">⬇ CSV</button>' +
        (P.otherRows || P.otherCols ? '' : '<button class="tb-btn" data-q="' + esc(chartQ) + '">📊 ' + esc(T('Stacked chart', 'स्टैक्ड चार्ट')) + '</button>') + '</div>';
      var card = S.card(title, html), wrap = card.querySelector('[data-pv-wrap]'), bv = card.querySelector('[data-pv-mode="values"]'), br = card.querySelector('[data-pv-mode="row"]');
      function mode(m) { wrap.innerHTML = pivotHtml(P, rn, cn, m, vlabel); if (br) br.style.display = m === 'row' ? 'none' : ''; bv.style.display = m === 'row' ? '' : 'none'; }
      if (br) br.onclick = function () { mode('row'); }; bv.onclick = function () { mode('values'); };
      card.querySelector('[data-pv-csv]').onclick = function () {
        download('stellura-pivot.csv', csvText([[rn + ' \\ ' + cn].concat(P.colKeys).concat([T('Total', 'कुल')])].concat(P.rowKeys.map(function (a, i) { return [a].concat(P.cells[i].map(function (v) { return v === null ? '' : Math.round(v * 100) / 100; })).concat([P.rowTot[i] === null ? '' : Math.round(P.rowTot[i] * 100) / 100]); })).concat([[T('Total', 'कुल')].concat(P.colTot.map(function (v) { return v === null ? '' : Math.round(v * 100) / 100; })).concat([P.grand === null ? '' : Math.round(P.grand * 100) / 100])])));
      };
      if (STL.logStep) try { STL.logStep('analytics', { en: 'Pivot: ' + rn + ' by ' + cn, hi: 'पिवट: ' + rn + ' / ' + cn }, { en: vlabel, hi: '' }); } catch (e) { /* the log is a help */ }
      return Promise.resolve();
    }
  });

  // ------------------------------------------------------------------ executive summary
  var PAYH = /pay|salary|basic|wage|amount|vetan|वेतन|मूल|राशि|sales|revenue|total/i;
  // every fact is { id, en, hi } and is counted from the rows
  AN.facts = function (ctx, opts) {
    opts = opts || {}; var H = ctx.H.map(String), R = ctx.R, cat = ctx.cat, F = [], N = R.length;
    function add(id, en, hi) { F.push({ id: id, en: en, hi: hi || en }); }
    add('size', 'The file has ' + S.plain(N) + ' rows and ' + H.length + ' columns.', 'फ़ाइल में ' + S.plain(N) + ' पंक्तियाँ और ' + H.length + ' कॉलम हैं।');
    // the biggest groups
    var gi = -1; try { gi = S.groupCol({ H: H }, 'level', function (i) { return isCat(cat[i]); }); } catch (e) { gi = -1; }
    if (gi < 0) { var gc = cat.filter(function (c) { return isCat(c) && c.p.distinct <= 40; })[0]; gi = gc ? gc.i : -1; }
    var groups = null;
    if (gi >= 0) {
      var cnt = {}, filled = 0; R.forEach(function (r) { var v = r[gi]; if (blank(v)) return; var k = String(v).trim(); cnt[k] = (cnt[k] || 0) + 1; filled++; });
      var ks = Object.keys(cnt).sort(function (a, b) { return cnt[b] - cnt[a] || (a < b ? -1 : 1); }); groups = { col: gi, cnt: cnt, ks: ks, filled: filled };
      if (ks.length >= 2 && filled) {
        var top = ks.slice(0, 3).map(function (k) { return '“' + k + '” ' + S.plain(cnt[k]) + ' (' + pct(cnt[k] / filled * 100) + ')'; }).join(', ');
        add('groups', 'By ' + H[gi] + ' there are ' + ks.length + ' different values; the biggest are ' + top + '.', H[gi] + ' के ' + ks.length + ' अलग-अलग मान हैं; सबसे बड़े ' + top + '।');
      }
    }
    // totals and averages of the main number columns
    var meas = cat.filter(function (c) { return c.measure; }).sort(function (a, b) { return (PAYH.test(H[b.i]) ? 1 : 0) - (PAYH.test(H[a.i]) ? 1 : 0) || a.i - b.i; }).slice(0, 2);
    meas.forEach(function (c) {
      var xs = []; R.forEach(function (r) { var x = num(r[c.i]); if (x !== null) xs.push(x); }); if (xs.length < 3) return; var sum = xs.reduce(function (s, x) { return s + x; }, 0), mn = Math.min.apply(null, xs), mx = Math.max.apply(null, xs);
      add('measure' + c.i, '“' + H[c.i] + '”: total ' + fmt(sum) + ', average ' + fmt(sum / xs.length) + ', middle value ' + fmt(median(xs)) + ', from ' + fmt(mn) + ' to ' + fmt(mx) + ' (' + S.plain(xs.length) + ' rows have a number).', '“' + H[c.i] + '”: कुल ' + fmt(sum) + ', औसत ' + fmt(sum / xs.length) + ', मध्य मान ' + fmt(median(xs)) + ', ' + fmt(mn) + ' से ' + fmt(mx) + ' तक (' + S.plain(xs.length) + ' पंक्तियों में संख्या है)।');
      if (groups && groups.ks.length >= 2 && groups.ks.length <= 60) {
        var by = {}; R.forEach(function (r) { var g = blank(r[gi]) ? null : String(r[gi]).trim(), x = num(r[c.i]); if (g === null || x === null) return; (by[g] = by[g] || []).push(x); });
        var big = Object.keys(by).filter(function (g) { return by[g].length >= 5; }).map(function (g) { return { g: g, m: mean(by[g]), n: by[g].length }; }).sort(function (a, b) { return b.m - a.m; });
        if (big.length >= 2) add('spread' + c.i, 'Average “' + H[c.i] + '” is highest for “' + big[0].g + '” (' + fmt(big[0].m) + ', ' + S.plain(big[0].n) + ' rows) and lowest for “' + big[big.length - 1].g + '” (' + fmt(big[big.length - 1].m) + ', ' + S.plain(big[big.length - 1].n) + ' rows), among ' + H[gi] + ' groups with at least 5 rows.', 'औसत “' + H[c.i] + '” सबसे ऊँचा “' + big[0].g + '” (' + fmt(big[0].m) + ') और सबसे नीचा “' + big[big.length - 1].g + '” (' + fmt(big[big.length - 1].m) + ') के लिए है (' + H[gi] + ' के वे समूह जिनमें कम से कम 5 पंक्तियाँ हैं)।');
      }
    });
    // the direction month by month
    var dc = cat.filter(function (c) { return c.date; })[0];
    if (dc) {
      var mi = meas.length ? meas[0].i : -1, ser = AN.series(R, dc.i, mi, mi >= 0 ? 'sum' : 'count'), got = ser.points.filter(function (p) { return p.y !== null; }).length;
      if (got >= 6 && ser.missing <= 0.25 * ser.points.length) {
        var f = AN.forecast(ser.points, 1), what = mi >= 0 ? 'total “' + H[mi] + '”' : 'number of rows', whatHi = mi >= 0 ? 'कुल “' + H[mi] + '”' : 'पंक्तियों की संख्या', span = mlabel(ser.points[0].k) + ' to ' + mlabel(ser.points[ser.points.length - 1].k), spanHi = mlabel(ser.points[0].k) + ' से ' + mlabel(ser.points[ser.points.length - 1].k);
        if (f) add('trend', f.direction === 'flat' ? 'Month by month (' + span + ') the ' + what + ' shows no clear rise or fall.' : 'Month by month (' + span + ') the ' + what + ' is ' + (f.direction === 'up' ? 'rising' : 'falling') + ' by about ' + pct(Math.abs(f.slopePct)) + ' of the monthly average each month.',
          f.direction === 'flat' ? 'महीने-दर-महीने (' + spanHi + ') ' + whatHi + ' में कोई साफ़ बढ़त या गिरावट नहीं है।' : 'महीने-दर-महीने (' + spanHi + ') ' + whatHi + ' हर महीने मासिक औसत के लगभग ' + pct(Math.abs(f.slopePct)) + ' से ' + (f.direction === 'up' ? 'बढ़' : 'घट') + ' रहा है।');
      }
    }
    // empty cells and repeated rows
    var empt = H.map(function (h, i) { var b = 0; R.forEach(function (r) { if (blank(r[i])) b++; }); return { i: i, b: b, p: N ? b / N * 100 : 0 }; }).filter(function (x) { return x.p >= 5; }).sort(function (a, b) { return b.p - a.p; });
    if (empt.length) add('blanks', empt.length + ' column' + (empt.length === 1 ? ' is' : 's are') + ' empty in at least 5% of rows; the emptiest ' + (empt.length === 1 ? 'is' : 'are') + ' ' + empt.slice(0, 3).map(function (x) { return '“' + H[x.i] + '” (' + pct(x.p) + ')'; }).join(', ') + '.', empt.length + ' कॉलम कम से कम 5% पंक्तियों में खाली हैं; सबसे खाली ' + empt.slice(0, 3).map(function (x) { return '“' + H[x.i] + '” (' + pct(x.p) + ')'; }).join(', ') + '।');
    else add('blanks', 'No column is empty in more than 5% of its rows.', 'कोई कॉलम 5% से ज़्यादा पंक्तियों में खाली नहीं है।');
    if (N <= 100000) { var seen = {}, dup = 0; R.forEach(function (r) { var k = JSON.stringify(r); if (seen[k]) dup++; else seen[k] = 1; }); if (dup) add('dups', S.plain(dup) + ' row' + (dup === 1 ? ' is an exact repeat' : 's are exact repeats') + ' of another row.', S.plain(dup) + ' पंक्तियाँ किसी दूसरी पंक्ति की हूबहू नकल हैं।'); }
    if (STL.audit && STL.audit.run) try {
      var au = STL.audit.run(ctx.H, R), pts = au.reduce(function (s, a) { return s + a.items.length; }, 0);
      if (pts) add('audit', 'The mistake check found ' + S.plain(pts) + ' cell' + (pts === 1 ? '' : 's') + ' to look at in ' + au.length + ' kind' + (au.length === 1 ? '' : 's') + ' of problem, for example “' + au[0].title.en + '”.', 'गलती-जाँच में ' + au.length + ' तरह की समस्याओं में ' + S.plain(pts) + ' जगहें देखने लायक मिलीं, जैसे “' + au[0].title.hi + '”।');
    } catch (e) { /* the audit is optional */ }
    return F;
  };
  var SUMQ = /\bexecutive\s+(?:summary|brief|note)\b|\bmanagement\s+summary\b|\bsummary\s+(?:for|to)\s+(?:the\s+|my\s+)?(?:boss|sp|dig|ig|dm|director|commissioner|collector|head|management|ceo|minister|seniors?|officer|chief|secretary)\b|\b(?:bullet|bulleted)\s+(?:summary|points)\b|\bkey\s+points\s+(?:for|to)\b|\btalking\s+points\b|\b(?:write|draft|prepare|make)\s+(?:me\s+)?(?:a\s+|an\s+)?(?:short\s+)?(?:briefing|brief|summary\s+note)\b|कार्यकारी\s+सारांश|प्रबंधन\s+सारांश|\b(?:karyakari|executive)\s+saransh\b|\b(?:boss|sahab|sahib|saheb)\s+ke\s+liye\s+(?:summary|saransh)\b|\bbullet\s+points?\s+(?:mein|me)\b/i;
  AN.summaryRead = function (q, ctx) {
    var s = String(q || ''); if (!ctx || !ctx.R || !ctx.R.length || /\bdash\s?board\b|डैशबोर्ड|\b(chart|graph|plot)\b/i.test(s)) return null; return SUMQ.test(s) ? {} : null;
  };
  S.add({
    name: 'summary',
    read: function (q, ctx) { return AN.summaryRead(q, ctx); },
    answer: function (q, ctx, r, title) {
      var F = AN.facts(ctx), lines = F.map(function (f) { return T(f.en, f.hi); }), list = '<ul class="ch-steps" data-sum-list="1">' + lines.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>';
      var html = S.head(T('Executive summary', 'कार्यकारी सारांश')) + S.say(T('Every line is counted from the rows by the app. Nothing is guessed.', 'हर पंक्ति ऐप ने आपकी पंक्तियों से गिनी है। कुछ अनुमान से नहीं।')) + list +
        '<div class="ch-acts"><button class="tb-btn" data-sum-copy="1">⧉ ' + esc(T('Copy', 'कॉपी')) + '</button>' + (STL.dashboard ? '<button class="tb-btn" data-sum-dash="1">📊 ' + esc(T('Add to the dashboard findings', 'डैशबोर्ड के निष्कर्षों में जोड़ें')) + '</button>' : '') + '<button class="tb-btn" data-sum-ai="1" style="display:none">🤖 ' + esc(T('Polish wording with the AI', 'AI से शब्द सँवारें')) + '</button></div><div data-sum-out="1"></div>';
      var card = S.card(title, html), out = card.querySelector('[data-sum-out]'), plain = lines.map(function (x) { return '• ' + x; }).join('\n');
      card.querySelector('[data-sum-copy]').onclick = function () { copyText(plain).then(function (ok) { out.innerHTML = S.ok(ok === false ? T('Select the text and copy it (copying is blocked here).', 'पाठ चुनकर कॉपी करें (यहाँ कॉपी रुकी है)।') : T('Copied.', 'कॉपी हो गया।')); }); };
      var bd = card.querySelector('[data-sum-dash]'); if (bd) bd.onclick = function () { try { STL.dashboard.setFindings((STL.dashboard.findings() || []).concat(lines)); out.innerHTML = S.ok(T('Added to the dashboard findings (they appear on its findings slide).', 'डैशबोर्ड के निष्कर्षों में जोड़ दिया (वे उसकी निष्कर्ष स्लाइड पर दिखेंगे)।')); } catch (e) { out.innerHTML = '<div class="big-err">' + esc(e.message) + '</div>'; } };
      var ba = card.querySelector('[data-sum-ai]');
      try { if (C.ai && C.ai.check) C.ai.check().then(function (a) { if (a && a.available && ba) ba.style.display = ''; }); } catch (e) { /* the model is optional */ }
      if (ba) ba.onclick = function () {
        ba.disabled = true; out.innerHTML = S.say(T('The local AI model is wording the findings (a few seconds)…', 'स्थानीय AI मॉडल निष्कर्षों को शब्द दे रहा है (कुछ सेकंड)…'));
        fetch('/api/ai/narrate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ facts: lines, lang: /[ऀ-ॿ]/.test(lines.join('')) ? 'hi' : 'en' }) })
          .then(function (x) { return x.json().then(function (j) { return { ok: x.ok, j: j }; }); })
          .then(function (x) {
            ba.disabled = false;
            if (!x.ok || !x.j.text) { out.innerHTML = '<div class="ch-say">⚠ ' + esc(x.j && x.j.error ? x.j.error : T('The AI could not word this.', 'AI इसे शब्द नहीं दे सका।')) + '</div>'; return; }
            out.innerHTML = '<div class="ch-ai" data-sum-ai-text="1" style="border-left:3px solid #2563eb;padding:6px 10px;margin:6px 0">🤖 <b>' + esc(T('Worded by the local AI model', 'स्थानीय AI मॉडल के शब्दों में')) + '</b><br>' + esc(x.j.text) + '</div><div class="ch-say">' + esc(T('Every number in this paragraph is also in the findings above; the app checked that. The bullets above stay the reference.', 'इस अनुच्छेद की हर संख्या ऊपर के निष्कर्षों में भी है; ऐप ने यह जाँचा। ऊपर के बिंदु ही आधार रहेंगे।')) + '</div><div class="ch-acts"><button class="tb-btn" data-sum-copy-ai="1">⧉ ' + esc(T('Copy this paragraph', 'यह अनुच्छेद कॉपी करें')) + '</button></div>';
            out.querySelector('[data-sum-copy-ai]').onclick = function () { copyText(x.j.text); };
          }).catch(function (e) { ba.disabled = false; out.innerHTML = '<div class="ch-say">⚠ ' + esc(e.message) + '</div>'; });
      };
      if (STL.logStep) try { STL.logStep('analytics', { en: 'Executive summary', hi: 'कार्यकारी सारांश' }, { en: F.length + ' findings', hi: F.length + ' निष्कर्ष' }); } catch (e) { /* the log is a help */ }
      return Promise.resolve();
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);
