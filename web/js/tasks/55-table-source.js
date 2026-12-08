/*
 * One way for the chat's analyst answers (profit margin, growth, first look, why, compare, rising / falling, rank, count) to get their figures,
 * whether the file is open in the browser or is a Large File that stays in the engine:
 *   STL.source(ctx) -> { count, total, groups, months, monthGroups, multi }      every method returns a Promise
 *
 *   count(conds)                        -> number of rows that meet the conditions
 *   total(y, fn, conds)                 -> { v, nv }      the sum / average of one number column; nv = rows that really hold a number
 *   groups(g, y, fn, conds)             -> [{ k, v, n }]  one entry per value of column g (y = -1: the number of rows)
 *   months(t, y, fn, conds)             -> { keys, v, n } by calendar month of the date column t, oldest first
 *   monthGroups(t, g, y, fn, conds)     -> { keys, groups: [{ k, v: { '2025-03': 12.5, ... }, n }] }
 *   multi(conds, [{col, fn}])           -> { n, v: [...] }  several figures over the same rows in one go
 *   find(value, cols)                   -> [{ col, row }]   the rows (up to 5) where one of the columns holds exactly this value (an employee ID, a file number)
 *
 * conds: [{ col, op: 'ieq' | 'gt' | 'lt', value }]  (ieq = same text, capitals and spaces around it ignored)
 * In a normal file the figures are added up from the rows in the browser; in a Large File the engine adds them up over EVERY row.
 * Both give the same answer (tests/e2e/insight_big.e2e.js checks it on the same data).
 */
(function (root) {
  'use strict';
  var STL = root.STL; if (!STL || !STL.charts) return;
  var CH = STL.charts, OTHERS = '(Others)', BLANK = '(blank)';

  function monthKey(v) { var ms = CH.dateMs(v); if (ms === null) return null; var d = new Date(ms); return d.getUTCFullYear() + '-' + ('0' + (d.getUTCMonth() + 1)).slice(-2); }
  function text(v) { return String(v == null ? '' : v).trim(); }
  function agg(list, y, fn) {
    if (y === undefined || y < 0 || fn === 'count') return list.length;
    if (fn === 'median' || fn === 'min' || fn === 'max') { var v = []; list.forEach(function (rd) { var x = CH.num(rd[y]); if (x !== null) v.push(x); }); if (!v.length) return null; if (fn === 'min') return v.reduce(function (a, b) { return b < a ? b : a; }, v[0]); if (fn === 'max') return v.reduce(function (a, b) { return b > a ? b : a; }, v[0]); v.sort(function (a, b) { return a - b; }); return (v[(v.length - 1) >> 1] + v[v.length >> 1]) / 2; }
    var s = 0, n = 0; list.forEach(function (rd) { var x = CH.num(rd[y]); if (x !== null) { s += x; n++; } }); return fn === 'avg' ? (n ? s / n : null) : s;
  }
  function meets(rd, c) {
    if (c.op === 'between') { var bx = CH.num(rd[c.col]); return bx !== null && bx >= c.value && bx <= c.value2; }
    if (c.op === 'gt' || c.op === 'lt' || c.op === 'gte' || c.op === 'lte') { var x = CH.num(rd[c.col]); return x !== null && (c.op === 'gt' ? x > c.value : c.op === 'lt' ? x < c.value : c.op === 'gte' ? x >= c.value : x <= c.value); }
    return text(rd[c.col]).toLowerCase() === text(c.value).toLowerCase();
  }
  function keep(rows, conds) { return conds && conds.length ? rows.filter(function (rd) { return conds.every(function (c) { return meets(rd, c); }); }) : rows; }
  function byKey(rows, keyFn) { var m = {}, order = []; rows.forEach(function (rd) { var k = keyFn(rd); if (k === null || k === undefined || k === '') return; if (!m[k]) { m[k] = []; order.push(k); } m[k].push(rd); }); return { m: m, order: order }; }

  // ---------------------------------------------------------------- a file open in the browser
  function local(ctx) {
    var R = ctx.R, P = function (v) { return Promise.resolve(v); };
    return {
      big: false, rows: R.length,
      count: function (conds) { return P(keep(R, conds).length); },
      total: function (y, fn, conds) { var rows = keep(R, conds), nv = 0; rows.forEach(function (rd) { if (CH.num(rd[y]) !== null) nv++; }); return P({ v: agg(rows, y, fn), nv: nv }); },
      groups: function (g, y, fn, conds) { var G = byKey(keep(R, conds), function (rd) { return text(rd[g]); }); return P(G.order.map(function (k) { return { k: k, v: agg(G.m[k], y, fn), n: G.m[k].length }; })); },
      months: function (t, y, fn, conds) {
        var G = byKey(keep(R, conds), function (rd) { return monthKey(rd[t]); }), keys = G.order.slice().sort();
        return P({ keys: keys, v: keys.map(function (k) { return agg(G.m[k], y, fn); }), n: keys.map(function (k) { return G.m[k].length; }) });
      },
      monthGroups: function (t, g, y, fn, conds) {
        var RR = keep(R, conds), G = byKey(RR, function (rd) { return text(rd[g]); }), keys = byKey(RR, function (rd) { return monthKey(rd[t]); }).order.slice().sort();
        return P({ keys: keys, groups: G.order.map(function (k) { var M = byKey(G.m[k], function (rd) { return monthKey(rd[t]); }), v = {}; M.order.forEach(function (mk) { v[mk] = agg(M.m[mk], y, fn); }); return { k: k, v: v, n: G.m[k].length }; }) });
      },
      multi: function (conds, ms) { var rows = keep(R, conds); return P({ n: rows.length, v: ms.map(function (m) { return agg(rows, m.col, m.fn); }) }); },
      find: function (value, cols) {
        var v = text(value).toLowerCase(), hits = [], w = ctx.H.length, list = cols && cols.length ? cols : null;
        for (var ri = 0; ri < R.length && hits.length < 5; ri++) {
          for (var k = 0; k < (list ? list.length : w); k++) { var c = list ? list[k] : k; if (text(R[ri][c]).toLowerCase() === v) { hits.push({ col: c, row: R[ri].slice(0, w) }); break; } }
        }
        return P(hits);
      }
    };
  }

  // ---------------------------------------------------------------- a Large File: the engine adds up every row
  function engine(ctx) {
    var BC = STL.bigCharts, B = root.BIG;
    function url() { return '/api/engine/' + B.ds + '/chart'; }
    function body(extra, conds) {
      var sc = BC.scope(), f = sc.filters.slice();
      (conds || []).forEach(function (c) { f.push({ col: c.col, op: c.op, value: c.value, value2: c.value2 }); });
      return Object.assign({ kind: 'agg', maxCats: 5000, maxGroups: 60, rank: 'label' }, extra, { search: sc.search, filters: f });
    }
    function measure(y, fn) { return y === undefined || y < 0 || fn === 'count' ? { col: -1, fn: 'count' } : { col: y, fn: fn === 'avg' ? 'avg' : 'sum' }; }
    function num(v, fn) { return v === null || v === undefined ? (fn === 'avg' ? null : 0) : Number(v); }
    function call(extra, conds) { return BC.api(url(), body(extra, conds)); }
    return {
      big: true, rows: B.matched !== undefined && B.matched !== null ? B.matched : B.total,
      count: function (conds) { return call({ measures: [{ col: -1, fn: 'count' }] }, conds).then(function (r) { return r.matched; }); },
      total: function (y, fn, conds) {
        var sc = BC.scope(), f = sc.filters.slice(); (conds || []).forEach(function (c) { f.push({ col: c.col, op: c.op, value: c.value, value2: c.value2 }); });
        return BC.api(url(), { kind: 'scalar', y: y, fn: fn === 'avg' || fn === 'median' || fn === 'min' || fn === 'max' ? fn : 'sum', conds: [], search: sc.search, filters: f }).then(function (r) { return { v: num(r.value, fn), nv: r.n }; });
      },
      groups: function (g, y, fn, conds) {
        return call({ x: g, measures: [measure(y, fn), { col: -1, fn: 'count' }] }, conds).then(function (r) {
          return r.rows.filter(function (row) { return row[0] !== BLANK && row[0] !== OTHERS && row[0] !== ''; }).map(function (row) { return { k: row[0], v: (y === undefined || y < 0 || fn === 'count') ? Number(row[2]) : num(row[1], fn), n: Number(row[2]) }; });
        });
      },
      months: function (t, y, fn, conds) {
        return call({ x: t, time: 'month', measures: [measure(y, fn), { col: -1, fn: 'count' }] }, conds).then(function (r) {
          var rows = r.rows.filter(function (row) { return /^\d{4}-\d{2}$/.test(row[0]); }).sort(function (a, b) { return a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0; });
          return { keys: rows.map(function (x) { return x[0]; }), v: rows.map(function (x) { return (y === undefined || y < 0 || fn === 'count') ? Number(x[2]) : num(x[1], fn); }), n: rows.map(function (x) { return Number(x[2]); }) };
        });
      },
      monthGroups: function (t, g, y, fn, conds) {
        return call({ x: t, time: 'month', g: g, measures: [measure(y, fn), { col: -1, fn: 'count' }] }, conds).then(function (r) {
          var keys = {}, G = {}, order = [];
          r.rows.forEach(function (row) {
            var mk = row[0], gk = row[1]; if (!/^\d{4}-\d{2}$/.test(mk)) return; keys[mk] = 1;
            if (gk === BLANK || gk === '' || gk === OTHERS) return;
            if (!G[gk]) { G[gk] = { k: gk, v: {}, n: 0 }; order.push(gk); }
            G[gk].v[mk] = (y === undefined || y < 0 || fn === 'count') ? Number(row[3]) : num(row[2], fn); G[gk].n += Number(row[3]);
          });
          return { keys: Object.keys(keys).sort(), groups: order.map(function (k) { return G[k]; }) };
        });
      },
      find: function (value, cols) {      // the first column (of the likely ID columns) that holds this exact value, with up to 5 of its rows
        var list = (cols && cols.length ? cols : ctx.H.map(function (_, i) { return i; })).slice(0, 8), out = [];
        return list.reduce(function (p, c) {
          return p.then(function () {
            if (out.length) return null;
            return BC.api('/api/engine/' + B.ds + '/rows', { offset: 0, limit: 5, count: true, filters: [{ col: c, op: 'ieq', value: value }] }).then(function (r) { (r.rows || []).forEach(function (row) { out.push({ col: c, row: row.slice(0, ctx.H.length).map(function (x) { return x === null || x === undefined ? '' : x; }) }); }); });
          });
        }, Promise.resolve()).then(function () { return out; });
      },
      multi: function (conds, ms) {
        var cols = ms.map(function (m) { return measure(m.col, m.fn); }).slice(0, 6);
        return call({ measures: cols }, conds).then(function (r) {
          var row = r.rows[0] || []; return { n: r.matched, v: ms.map(function (m, i) { return i < 6 ? num(row[1 + i], m.fn) : null; }) };
        });
      }
    };
  }

  STL.source = function (ctx) { return ctx && ctx.big && root.BIG && root.BIG.active && STL.bigCharts ? engine(ctx) : local(ctx); };
  STL.source.monthKey = monthKey;
})(typeof window !== 'undefined' ? window : this);
