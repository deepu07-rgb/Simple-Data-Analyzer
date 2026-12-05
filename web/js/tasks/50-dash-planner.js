/*
 * The analyst behind "make a dashboard": reads the open file (or a 4,000-row sample of a Large File), decides what matters
 * and builds a dashboard that tells a story, not just charts:
 *   - headline tiles (rows, the main total / average, the commonest group's share)
 *   - a trend with the right grain for the dates (days for a month of data, months for years), the busiest hours and weekdays when the dates carry times
 *   - the best grouping for the main number, the shares, the spread, a relationship only when it is really there
 *   - a written line under every chart, and a short "What the data says" list: concentration, peaks, trend, data-quality warnings
 * Every number is calculated by the app from the rows (the Large File engine for big files); nothing is guessed.
 */
(function (root) {
  'use strict';
  var STL = root.STL, U = STL && STL.ui; if (!STL || !U || !STL.charts) return;
  var CH = STL.charts, T = U.T, P = STL.dashPlan = {};
  function norm(x) { return String(x == null ? '' : x).toLowerCase().replace(/[_\-\/]+/g, ' ').replace(/[^a-z0-9ऀ-ॿ ]+/g, ' ').replace(/\s+/g, ' ').trim(); }
  var STOP = /^(a|an|the|of|for|on|in|by|and|or|with|to|from|my|me|us|our|this|that|these|those|about|please|dashboard|board|analysis|analyse|analyze|report|overview|summary|make|build|create|prepare|show|give|need|want|full|complete|good|best|nice|simple|detailed|whole|all|data|file|insights?|trends?|view|page|chart|charts|graph|graphs|per|each|every|wise)$/i;
  var ROWN = /^(trips?|rides?|orders?|transactions?|visits?|tickets?|bookings?|complaints?|claims?|incidents?|rows?|records?|entries|entry|cases?|customers?|people|persons?|students?|patients?|applications?|applicants?|accounts?|items?|sales|calls?|requests?)$/i;
  function tokens(text) { return norm(text).split(' ').filter(function (w) { return w.length >= 3 && !STOP.test(w); }); }
  function measureTokens(text) { return tokens(text).filter(function (w) { return !ROWN.test(w); }); }   // “credit card trips” counts trips; it does not choose trip_distance as the number
  function stem(w) { return w.replace(/(ies)$/, 'y').replace(/(es|s)$/, ''); }
  // columns whose name the text talks about ("tips" -> tip_amount, "payment" -> payment_type), best match first
  P.findCols = function (ctx, text, only) {
    var raw = tokens(text), tk = raw.map(stem), out = [];
    ctx.cat.forEach(function (c) {
      if (only && !only(c)) return; var ws = norm(c.name).split(' ').filter(function (w) { return w.length >= 3; }).map(stem), hit = 0;
      ws.forEach(function (w) { if (tk.some(function (t) { return t === w || (t.length >= 4 && w.length >= 4 && (t.indexOf(w) === 0 || w.indexOf(t) === 0)) ; })) hit++; else if (STL.ask && STL.ask.sameWord && raw.some(function (r) { return STL.ask.sameWord(r, w); })) hit++; });
      if (hit) out.push({ c: c, score: hit / Math.max(1, ws.length) + hit * 0.01 });
    });
    return out.sort(function (a, b) { return b.score - a.score; }).map(function (x) { return x.c; });
  };
  P.findValues = function (ctx, text) {
    var t = ' ' + norm(text) + ' ', hits = [];
    ctx.cat.forEach(function (c) { if (!c.vals) return; var best = null;
      c.vals.forEach(function (v) { var vv = norm(v); if (!vv || (c.numeric && /^\d+$/.test(vv))) return; if (t.indexOf(' ' + vv + ' ') >= 0 && (best === null || vv.length > norm(best).length)) best = v; });
      if (best !== null) hits.push({ col: c.i, name: ctx.H[c.i], value: best }); });
    return hits;
  };

  function dayMs(s) { var m = /^\s*(\d{4})-(\d{2})-(\d{2})/.exec(String(s)); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) : NaN; }
  // what the dates look like: how many days they span, and whether they carry a time of day
  function dateInfo(ctx, col) {
    var lo = Infinity, hi = -Infinity, n = 0, timed = 0, hrs = {};
    ctx.R.forEach(function (r) { var v = r[col]; if (v == null || v === '') return; var d = dayMs(v); if (isNaN(d)) return; n++; if (d < lo) lo = d; if (d > hi) hi = d; var m = /[ T](\d{1,2}):\d{2}/.exec(String(v)); if (m) { timed++; hrs[m[1]] = 1; } });
    var days = n ? Math.round((hi - lo) / 864e5) + 1 : 0;
    return { n: n, days: days, timed: n > 0 && timed / n > 0.5 && Object.keys(hrs).length > 1 };
  }
  function grainFor(days) { return days <= 75 ? 'day' : days <= 900 ? 'month' : days <= 365 * 6 ? 'quarter' : 'year'; }
  var GRAIN = { day: ['per day', 'प्रतिदिन'], month: ['per month', 'प्रति माह'], quarter: ['per quarter', 'प्रति तिमाही'], year: ['per year', 'प्रति वर्ष'] };
  function pearson(R, a, b) {
    var xs = [], ys = []; R.forEach(function (r) { var x = CH.num(r[a]), y = CH.num(r[b]); if (x !== null && y !== null) { xs.push(x); ys.push(y); } }); var n = xs.length; if (n < 30) return 0;
    var mx = xs.reduce(function (s, v) { return s + v; }, 0) / n, my = ys.reduce(function (s, v) { return s + v; }, 0) / n, sxy = 0, sxx = 0, syy = 0;
    for (var i = 0; i < n; i++) { sxy += (xs[i] - mx) * (ys[i] - my); sxx += (xs[i] - mx) * (xs[i] - mx); syy += (ys[i] - my) * (ys[i] - my); } return sxx && syy ? sxy / Math.sqrt(sxx * syy) : 0;
  }
  function fmt(v) { return v === null || v === undefined || isNaN(v) ? '–' : (Math.abs(v) >= 1000 ? CH.compact(v, typeof uiLanguage !== 'undefined' && uiLanguage === 'hi') : String(Math.round(v * 100) / 100)); }
  function pc(a, b) { return b ? Math.round(a / b * 1000) / 10 : 0; }

  // ------------------------------------------------------------ one line about a built chart
  function insight(pin, out, ctx) {
    var d = out && out.data; if (!d || !d.cats || !d.cats.length) return null;
    var fn = pin.spec && pin.spec.ys && pin.spec.ys[0] ? pin.spec.ys[0].fn : 'count', name = pin.spec && pin.spec.ys && pin.spec.ys[0] && pin.spec.ys[0].col >= 0 ? ctx.H[pin.spec.ys[0].col] : T('rows', 'पंक्तियाँ');
    var cats = d.cats.map(function (c) { return { l: c.label, v: c.values && c.values.length ? +c.values[0] : +c.total }; }).filter(function (c) { return !isNaN(c.v) && c.l !== '(Others)'; });
    if (!cats.length) return null;
    var sum = cats.reduce(function (s, c) { return s + c.v; }, 0), time = !!(pin.spec && pin.spec.time && pin.spec.time !== 'none');
    if (time) {
      var med = cats.map(function (c) { return c.v; }).sort(function (a, b) { return a - b; })[cats.length >> 1], body = cats.filter(function (c, i) { return !((i === 0 || i === cats.length - 1) && cats.length > 4 && c.v < 0.25 * med); });   // a half-empty first or last period is not a trend
      if (pin.spec.time === 'hour' || pin.spec.time === 'weekday') { var top = body.slice().sort(function (a, b) { return b.v - a.v; }), low = top[top.length - 1]; return T('Peak: ' + top[0].l + ' (' + fmt(top[0].v) + '), quietest: ' + low.l + ' (' + fmt(low.v) + ').', 'चरम: ' + top[0].l + ' (' + fmt(top[0].v) + '), सबसे शांत: ' + low.l + ' (' + fmt(low.v) + ')।'); }
      if (body.length < 4) return null;
      var k = Math.max(1, Math.floor(body.length / 3)), a = body.slice(0, k).reduce(function (s, c) { return s + c.v; }, 0) / k, b = body.slice(-k).reduce(function (s, c) { return s + c.v; }, 0) / k, ch = a ? (b - a) / a * 100 : 0, pk = body.slice().sort(function (x, y) { return y.v - x.v; })[0];
      return T('Peak ' + pk.l + ' (' + fmt(pk.v) + '). ' + (Math.abs(ch) < 5 ? 'Broadly flat' : (ch > 0 ? 'Rising' : 'Falling') + ' ' + Math.abs(Math.round(ch)) + '%') + ' from the first third to the last third of the period.', 'चरम ' + pk.l + ' (' + fmt(pk.v) + ')। ' + (Math.abs(ch) < 5 ? 'लगभग स्थिर' : (ch > 0 ? 'बढ़त ' : 'गिरावट ') + Math.abs(Math.round(ch)) + '%') + ' पहले तिहाई से आख़िरी तिहाई तक।');
    }
    if (cats.length < 2) return null;
    var sorted = cats.slice().sort(function (x, y) { return y.v - x.v; });
    if (fn === 'avg' || fn === 'median') { var hi2 = sorted[0], lo2 = sorted[sorted.length - 1]; return T(hi2.l + ' has the highest average ' + name + ' (' + fmt(hi2.v) + '), ' + lo2.l + ' the lowest (' + fmt(lo2.v) + ')' + (lo2.v > 0 ? ' — ' + (Math.round(hi2.v / lo2.v * 10) / 10) + '× apart.' : '.'), hi2.l + ' का औसत ' + name + ' सबसे अधिक (' + fmt(hi2.v) + '), ' + lo2.l + ' का सबसे कम (' + fmt(lo2.v) + ')।'); }
    if (fn === 'pct') return T(sorted[0].l + ' has the highest rate (' + fmt(sorted[0].v) + '%), ' + sorted[sorted.length - 1].l + ' the lowest (' + fmt(sorted[sorted.length - 1].v) + '%).', sorted[0].l + ' की दर सबसे अधिक (' + fmt(sorted[0].v) + '%)।');
    var t1 = sorted[0], t3 = sorted.slice(0, 3).reduce(function (s, c) { return s + c.v; }, 0), n = (out.big && out.big.plan ? cats.length : cats.length);
    return T(t1.l + ' leads with ' + pc(t1.v, sum) + '% of the ' + (fn === 'count' ? 'rows' : 'total ' + name) + (cats.length >= 6 ? '; the top 3 together make ' + pc(t3, sum) + '%.' : '.'), t1.l + ' का हिस्सा ' + pc(t1.v, sum) + '% है' + (cats.length >= 6 ? '; शीर्ष 3 मिलकर ' + pc(t3, sum) + '%।' : '।'));
  }

  // ------------------------------------------------------------ data-quality lines, from the exact column statistics
  function quality(ctx, mains) {
    var out = [], prof = root.BIG && BIG.active && BIG.profile ? BIG.profile.columns : null, total = ctx.big ? BIG.total : ctx.R.length;
    if (prof) {
      prof.forEach(function (c0) {
        var c = Object.assign({}, c0, { name: ctx.H && ctx.H[c0.index] != null ? ctx.H[c0.index] : c0.name });   // the names as the file is read (an old-font file shows them in Unicode Hindi)
        if (c.type === 'number' && mains.indexOf(c.index) >= 0) {
          if (c.min < 0) out.push(T('“' + c.name + '” has negative values (lowest ' + fmt(c.min) + ') — refunds or entry errors; check them before trusting totals.', '“' + c.name + '” में ऋणात्मक मान हैं (न्यूनतम ' + fmt(c.min) + ') — जाँचें।'));
          if (c.avg > 0 && c.max > 40 * c.avg) out.push(T('“' + c.name + '” goes up to ' + fmt(c.max) + ' while the average is ' + fmt(c.avg) + ' — a few extreme values (likely errors) can distort totals and averages.', '“' + c.name + '” अधिकतम ' + fmt(c.max) + ' तक जाता है जबकि औसत ' + fmt(c.avg) + ' है — कुछ चरम मान कुल/औसत बिगाड़ सकते हैं।'));
        }
        if (c.empty / total >= 0.05 && c.empty < total) out.push(T('“' + c.name + '” is blank in ' + pc(c.empty, total) + '% of the rows.', '“' + c.name + '” ' + pc(c.empty, total) + '% पंक्तियों में खाली है।'));
      });
    } else {
      ctx.cat.forEach(function (c) { var p = c.p; if (!p) return; if (mains.indexOf(c.i) >= 0 && p.numeric && p.min < 0) out.push(T('“' + c.name + '” has negative values (lowest ' + fmt(p.min) + ').', '“' + c.name + '” में ऋणात्मक मान हैं।')); if (p.fill !== undefined && p.fill <= 0.95 && p.fill > 0) out.push(T('“' + c.name + '” is blank in ' + Math.round((1 - p.fill) * 100) + '% of the rows.', '“' + c.name + '” ' + Math.round((1 - p.fill) * 100) + '% पंक्तियों में खाली है।')); });
    }
    return out.slice(0, 3);
  }

  // the main number of a file is the money / quantity people care about, not a small surcharge or an almost-empty column
  var MONEY = /\b(fare|amount|price|revenue|sales?|sale|cost|income|salary|wage|profit|spend|spent|payment|paid|expenditure|budget|marks?|score|quantity|qty|units?|production|area|yield|turnover|value|total)\b/, MINOR = /\b(tax|fee|fees|surcharge|toll|tolls|tip|tips|extra|mta|improvement|congestion|airport|discount|rate|ratio|pct|percent|lat|lon|latitude|longitude)\b/;
  function mainFirst(nums, focus) {
    var asked = focus ? measureTokens(focus).map(stem) : [];
    var sc = function (p) { var n = norm(p.name), s = 0, ws = n.split(' ').map(stem); if (asked.some(function (t) { return ws.indexOf(t) >= 0; })) s += 5; if (MONEY.test(n)) s += 2; if (MINOR.test(n)) s -= 2; if (p.zeroPct > 0.5) s -= 3; return s; };
    return nums.map(function (p, i) { return { p: p, i: i, s: sc(p) }; }).sort(function (a, b) { return b.s - a.s || a.i - b.i; }).map(function (x) { return x.p; });
  }

  // ------------------------------------------------------------ the plan
  // focus: the words after “dashboard for/of …” (“tips by payment type”, “fares”, “credit card trips”)
  P.plan = function (ctx, focus) {
    var H = ctx.H, R = ctx.R, idx = R.map(function (_, i) { return i; }), prof = CH.profile(H, R, idx), byIdx = {}; prof.forEach(function (p) { byIdx[p.index] = p; });
    var nums = mainFirst(CH.rankMeasures(prof.filter(CH.isMeasure)), focus), dates = prof.filter(function (p) { return p.date && !p.numeric; }), cats = CH.groupColumns(prof, nums, R, idx);
    var fnFor = CH.fnFor, avgy = CH.avgy, filters = [], notes = [];
    // the focus: values become filters, a measure becomes the main number, a category the main grouping
    var vals = focus ? P.findValues(ctx, focus) : [];
    vals.forEach(function (v) { filters.push(v); });
    var fm = focus ? P.findCols(ctx, measureTokens(focus).join(' '), function (c) { return nums.some(function (p) { return p.index === c.i; }); }) : [];
    var fd = focus ? P.findCols(ctx, focus, function (c) { return cats.some(function (p) { return p.index === c.i; }) && !vals.some(function (v) { return v.col === c.i; }); }) : [];
    var n1 = fm.length ? byIdx[fm[0].i] : nums[0], n2 = nums.filter(function (p) { return !n1 || p.index !== n1.index; })[0];
    var catsOrdered = fd.length ? [byIdx[fd[0].i]].concat(cats.filter(function (p) { return p.index !== fd[0].i; })) : cats.filter(function (p) { return !vals.some(function (v) { return v.col === p.index; }); });
    var c1 = catsOrdered[0], c2 = catsOrdered[1], d1 = dates[0], pins = [], tiles = [];
    var nz = function (p) { return p && p.score && p.zeroPct >= 0.01; };
    var preName = function (p) { return (fnFor(p) === 'avg' ? T('Average ', 'औसत ') : T('Total ', 'कुल ')) + p.name; };
    function add(type, spec, title, key) { pins.push({ type: type, spec: spec, title: title, palette: 'aurora', ts: Date.now(), key: key }); }
    // time
    if (d1) {
      var di = dateInfo(ctx, d1.index), g = grainFor(di.days), y1 = n1 ? [{ col: n1.index, fn: fnFor(n1) }] : [{ col: -1, fn: 'count' }], nm = n1 ? preName(n1) : T('Rows', 'पंक्तियाँ');
      if (di.days >= 3) add('line', { x: d1.index, ys: y1, time: g, sort: 'label', noZero: n1 ? !!nz(n1) : false, smooth: true }, nm + ' ' + T(GRAIN[g][0], GRAIN[g][1]), 'trend');
      if (di.timed && di.days >= 2) add('column', { x: d1.index, ys: n1 ? [{ col: n1.index, fn: avgy(n1) ? 'avg' : 'sum' }] : [{ col: -1, fn: 'count' }], time: 'hour', sort: 'label' }, (n1 ? (avgy(n1) ? T('Average ', 'औसत ') : T('Total ', 'कुल ')) + n1.name : T('Rows', 'पंक्तियाँ')) + ' ' + T('by hour of day', 'दिन के घंटे के अनुसार'), 'hour');
      if (di.days >= 14) add('column', { x: d1.index, ys: y1, time: 'weekday', sort: 'label', labelOrder: 'weekday' }, nm + ' ' + T('by weekday', 'सप्ताह के दिन के अनुसार'), 'weekday');
    }
    // the best groupings of the main number
    if (c1 && n1) add('column', { x: c1.index, ys: [{ col: n1.index, fn: fnFor(n1) }], sort: 'desc', topN: 10, noZero: !!nz(n1), minRows: avgy(n1) ? 20 : 0 }, preName(n1) + ' — ' + c1.name, 'cat1');
    if (c1) add(c1.distinct <= 7 ? 'donut' : 'bar', { x: c1.index, ys: [{ col: -1, fn: 'count' }], sort: 'desc', topN: 10 }, T('Rows by ', 'पंक्तियाँ — ') + c1.name, 'share1');
    if (c2 && n1) add('bar', { x: c2.index, ys: [{ col: n1.index, fn: fnFor(n1) }], sort: 'desc', topN: 10, noZero: !!nz(n1), minRows: avgy(n1) ? 20 : 0 }, preName(n1) + ' — ' + c2.name, 'cat2');
    if (c1 && c2 && n1 && c1.distinct <= 8 && c2.distinct <= 8) add('stackedColumn', { x: c1.index, g: c2.index, ys: [{ col: n1.index, fn: fnFor(n1) }], sort: 'desc', maxGroups: 8 }, c1.name + ' × ' + c2.name, 'cross');
    if (n2 && c1 && !fm.length) add('column', { x: c1.index, ys: [{ col: n2.index, fn: fnFor(n2) }], sort: 'desc', topN: 10, noZero: !!nz(n2), minRows: avgy(n2) ? 20 : 0 }, preName(n2) + ' — ' + c1.name, 'cat1b');
    if (n1) add('histogram', { xnum: n1.index, noZero: !!nz(n1) }, T('How ', '') + n1.name + T(' is spread', ' कैसे फैला है'), 'hist');
    if (n1 && n2) { var r = pearson(R, n1.index, n2.index); if (Math.abs(r) >= 0.5) add('scatter', { xnum: n2.index, ynum: n1.index, trend: true }, n2.name + T(' vs ', ' बनाम ') + n1.name, 'scatter'); }
    pins = pins.slice(0, 8);
    // headline tiles: rows, the main total / average, a second number, the commonest group's share
    tiles.push({ label: T('Rows', 'पंक्तियाँ'), fn: 'count' });
    if (n1) tiles.push({ label: preName(n1), fn: fnFor(n1) === 'avg' ? 'avg' : 'sum', col: n1.index });
    if (n1 && fnFor(n1) !== 'avg') tiles.push({ label: T('Average ', 'औसत ') + n1.name, fn: 'avg', col: n1.index });
    if (n2 && tiles.length < 4) tiles.push({ label: preName(n2), fn: fnFor(n2) === 'avg' ? 'avg' : 'sum', col: n2.index });
    var mains = [n1, n2].filter(Boolean).map(function (p) { return p.index; });
    return { pins: pins, tiles: tiles, filters: filters, main: n1, dim: c1, date: d1, mains: mains, focusUsed: { measure: fm.length ? fm[0].name : null, dim: fd.length ? fd[0].name : null, values: vals } };
  };

  // build every chart once (to write what it shows), keep those that work, and add the findings
  P.build = function (ctx, focus) {
    var D = STL.dashboard, plan = P.plan(ctx, focus), kept = [], finds = [], tail = Promise.resolve();
    plan.filters.forEach(function (v) { D.setFilter(v.col, v.name, [v.value]); });
    var done = plan.pins.map(function (pin) { return D.build(pin).then(function (out) { return { pin: pin, out: out }; }).catch(function () { return null; }); });
    return Promise.all(done).then(function (res) {
      res.filter(Boolean).forEach(function (r) {
        var t = insight(r.pin, r.out, ctx); if (t) { r.pin.note = t; r.pin.noteAuto = t; if (['cat1', 'trend', 'hour', 'cat2', 'share1'].indexOf(r.pin.key) >= 0) r.pin.find = t; }
        kept.push(r.pin);
      });
      // the shares of the commonest group, as a tile
      var share = res.filter(Boolean).filter(function (r) { return r.pin.key === 'share1'; })[0];
      if (share && share.out.data && share.out.data.cats.length) { var top = share.out.data.cats[0]; if (top && top.label !== '(Others)' && share.pin.spec.x >= 0) plan.tiles.push({ label: top.label + T(' — share of rows', ' — पंक्तियों का हिस्सा'), fn: 'pct', cond: { col: share.pin.spec.x, value: top.raw && Object.keys(top.raw)[0] ? Object.keys(top.raw)[0] : top.label } }); }
      ['trend', 'cat1', 'hour', 'cat2', 'share1', 'weekday'].forEach(function (k) { var p = kept.filter(function (x) { return x.key === k; })[0]; if (p && p.find) finds.push(p.title + ': ' + p.find); });
      quality(ctx, plan.mains).forEach(function (q) { finds.push('⚠ ' + q); });
      return { pins: kept, tiles: plan.tiles.slice(0, 4), findings: finds.slice(0, 8), plan: plan };
    });
  };

  // re-read every chart now on the dashboard (after filters or edits) and write the notes and findings again
  P.refresh = function (ctx) {
    var D = STL.dashboard, pins = []; for (var i = 0; i < D.count(); i++) pins.push(D.pin(i));
    return Promise.all(pins.map(function (pin) { return D.build(pin).then(function (out) { return { pin: pin, out: out }; }).catch(function () { return null; }); })).then(function (res) {
      var finds = [], mains = [];
      res.filter(Boolean).forEach(function (r, i) { var t = insight(r.pin, r.out, ctx); if (t) { r.pin.note = t; r.pin.noteAuto = t; finds.push(r.pin.title + ': ' + t); } ((r.pin.spec || {}).ys || []).forEach(function (y) { if (y.col >= 0 && mains.indexOf(y.col) < 0) mains.push(y.col); }); });
      quality(ctx, mains).forEach(function (q) { finds.push('⚠ ' + q); });
      D.setFindings(finds.slice(0, 8)); pins.forEach(function (p, i) { D.update(i, { note: p.note, noteAuto: p.noteAuto }); });
      return D.tiles().length ? Promise.all(D.tiles().map(function () { return null; })).then(function () { return { pins: pins, tiles: [], findings: finds.slice(0, 8) }; }) : { pins: pins, tiles: [], findings: finds.slice(0, 8) };
    });
  };
})(typeof window !== 'undefined' ? window : globalThis);
