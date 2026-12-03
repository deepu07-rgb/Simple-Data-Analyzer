// =====================================================================
//  READY FORMULAS  /  तैयार सूत्र
//  Office formulas that fill a column for every row and keep it right: when a cell they use changes (typing, paste, the chat,
//  a fix), the column is worked out again — a "live" column, as in Excel. Written with column names in brackets:
//      ROUND([मूल_वेतन] * 55 / 100)      DAYS(TODAY(), [Applied_On])      IF([Marks] >= 33, "Pass", "Fail")
//  No eval: a small parser reads the formula, so a mistake gives a plain message, never a broken page.
//    STL.fx.compile(expr, headers, rows)  -> { run(row, ri) -> value, cols:[i…] }      (throws Error with a plain message)
//    STL.fx.templates                     -> ready formulas (pay, dates, marks, money, general)
//    STL.fx.fit(tpl, headers, rows)       -> { cols:{key: i}, missing:[need…] }      the columns of this file it would use
//    STL.fx.build(tpl, cols, params, H)   -> { expr, name }
//    STL.fx.add({ name, expr, live, rows }) / STL.fx.recalc() / STL.fx.fromText(text, H, R) / STL.openFormulas(preset)
// =====================================================================
(function (root) {
  'use strict';
  var STL = root.STL = root.STL || {};
  var FX = STL.fx = { live: [] };
  var DAY = 86400000;
  function s(v) { return v == null ? '' : String(v); }

  // ------------------------------------------------------------ values
  function num(v) {
    if (typeof v === 'number') return isFinite(v) ? v : null;
    var t = s(v).replace(/[०-९]/g, function (c) { return String(c.charCodeAt(0) - 0x0966); }).replace(/[₹,\s]|rs\.?|inr/gi, '').trim();
    if (!t || !/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?%?$/i.test(t)) return null;
    var n = parseFloat(t); return /%$/.test(t) ? n / 100 : n;
  }
  function parseDate(v) {
    if (v && typeof v === 'object' && v.ms != null) return v.ms;
    if (typeof v === 'number') return v >= 20000 && v <= 80000 ? Date.UTC(1899, 11, 30) + v * DAY : null;   // an Excel date number
    var t = s(v).trim(), r = STL.pend && STL.pend.parseDate ? STL.pend.parseDate(t, true) : null;
    if (r !== null && r !== undefined) return r;
    var m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(t) || null, ok = function (y, mo, d) { var x = new Date(Date.UTC(y, mo - 1, d)); return x.getUTCMonth() === mo - 1 && x.getUTCDate() === d ? x.getTime() : null; };
    if (m) return ok(+m[1], +m[2], +m[3]);
    m = /^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})$/.exec(t); return m ? (ok(+m[3], +m[2], +m[1]) || ok(+m[3], +m[1], +m[2])) : null;
  }
  function D(ms) { return ms == null || !isFinite(ms) ? '' : { ms: ms }; }
  function isD(x) { return !!(x && typeof x === 'object' && x.ms != null); }
  function blank(x) { return x === '' || x == null; }
  function today() { var d = new Date(); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()); }
  function ymd(ms) { var d = new Date(ms); return [d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()]; }
  function addMonths(ms, n) { var a = ymd(ms), y = a[0], m = a[1] - 1 + n, yy = y + Math.floor(m / 12), mm = ((m % 12) + 12) % 12, last = new Date(Date.UTC(yy, mm + 1, 0)).getUTCDate(); return Date.UTC(yy, mm, Math.min(a[2], last)); }
  function eom(ms, n) { var a = ymd(addMonths(Date.UTC(ymd(ms)[0], ymd(ms)[1] - 1, 1), n)); return Date.UTC(a[0], a[1], 0); }
  function fullMonths(a, b) { var x = ymd(a), y = ymd(b), m = (x[0] - y[0]) * 12 + (x[1] - y[1]); if (x[2] < y[2]) m--; return m; }   // whole months from b to a
  function asNum(x) { if (isD(x)) return x.ms / DAY; if (typeof x === 'boolean') return x ? 1 : 0; return num(x); }
  function asText(x) { return isD(x) ? fmtDate(x.ms) : typeof x === 'boolean' ? (x ? 'TRUE' : 'FALSE') : typeof x === 'number' ? String(clean(x)) : s(x); }
  function clean(n) { return Math.round(n * 1e9) / 1e9; }
  function truthy(x) { if (typeof x === 'boolean') return x; if (blank(x)) return false; var n = asNum(x); return n !== null ? n !== 0 : !/^(false|no|नहीं|0)$/i.test(s(x).trim()); }
  var DATE_STYLE = 'iso';
  function fmtDate(ms) { var a = ymd(ms), p = function (n) { return (n < 10 ? '0' : '') + n; }; return DATE_STYLE === 'iso' ? a[0] + '-' + p(a[1]) + '-' + p(a[2]) : p(a[2]) + DATE_STYLE + p(a[1]) + DATE_STYLE + a[0]; }
  function out(x) { if (isD(x)) return fmtDate(x.ms); if (typeof x === 'number') return isFinite(x) ? clean(x) : ''; if (typeof x === 'boolean') return x ? 'TRUE' : 'FALSE'; return x == null ? '' : x; }
  FX.num = num;

  // ------------------------------------------------------------ reading a formula
  function tokens(src) {
    var t = [], i = 0, m, re = /\s*(?:(\d+(?:\.\d+)?|\.\d+)|"([^"]*)"|'([^']*)'|“([^”]*)”|\[([^\]]+)\]|([A-Za-z_ऀ-ॿ][\wऀ-ॿ.]*)|(<=|>=|<>|!=|==|[-+*\/^%&=<>(),×÷−]))/y;
    src = s(src).replace(/^\s*=/, '');
    while (i < src.length) {
      re.lastIndex = i; m = re.exec(src);
      if (!m) { if (/^\s*$/.test(src.slice(i))) break; throw new Error('I cannot read “' + src.slice(i, i + 12).trim() + '”. Use [Column name], numbers, + − × ÷, and functions like ROUND( ).'); }
      i = re.lastIndex;
      if (m[1] !== undefined) t.push({ k: 'n', v: parseFloat(m[1]) });
      else if (m[2] !== undefined || m[3] !== undefined || m[4] !== undefined) t.push({ k: 's', v: m[2] !== undefined ? m[2] : m[3] !== undefined ? m[3] : m[4] });
      else if (m[5] !== undefined) t.push({ k: 'c', v: m[5].trim() });
      else if (m[6] !== undefined) t.push({ k: 'id', v: m[6] });
      else t.push({ k: 'op', v: { '×': '*', '÷': '/', '−': '-', '==': '=', '!=': '<>' }[m[7]] || m[7] });
    }
    return t;
  }
  function parse(src) {
    var tk = tokens(src), p = 0;
    function peek(v) { var x = tk[p]; return x && x.k === 'op' && (v === undefined || x.v === v); }
    function eat(v) { if (!peek(v)) throw new Error('Expected “' + v + '”' + (tk[p] ? ' before “' + (tk[p].v) + '”' : ' at the end') + '.'); p++; }
    function cmp() { var a = cat(); while (peek() && /^(=|<>|<|>|<=|>=)$/.test(tk[p].v)) { var o = tk[p++].v; a = { t: 'b', o: o, a: a, b: cat() }; } return a; }
    function cat() { var a = add(); while (peek('&')) { p++; a = { t: 'b', o: '&', a: a, b: add() }; } return a; }
    function add() { var a = mul(); while (peek('+') || peek('-')) { var o = tk[p++].v; a = { t: 'b', o: o, a: a, b: mul() }; } return a; }
    function mul() { var a = pow(); while (peek('*') || peek('/')) { var o = tk[p++].v; a = { t: 'b', o: o, a: a, b: pow() }; } return a; }
    function pow() { var a = un(); while (peek('^')) { p++; a = { t: 'b', o: '^', a: a, b: un() }; } return a; }
    function un() { if (peek('-')) { p++; return { t: 'neg', a: un() }; } if (peek('+')) { p++; return un(); } var a = prim(); while (peek('%')) { p++; a = { t: 'b', o: '/', a: a, b: { t: 'n', v: 100 } }; } return a; }
    function prim() {
      var x = tk[p];
      if (!x) throw new Error('The formula ends too early.');
      if (x.k === 'n') { p++; return { t: 'n', v: x.v }; }
      if (x.k === 's') { p++; return { t: 's', v: x.v }; }
      if (x.k === 'c') { p++; return { t: 'c', name: x.v }; }
      if (x.k === 'id') {
        p++; var nm = x.v.toUpperCase();
        if (peek('(')) { p++; var args = []; if (!peek(')')) { args.push(cmp()); while (peek(',')) { p++; args.push(cmp()); } } eat(')'); return { t: 'f', name: ALIAS[x.v] || ALIAS[nm] || nm, args: args }; }
        if (nm === 'TRUE' || nm === 'FALSE') return { t: 'bool', v: nm === 'TRUE' };
        return { t: 'c', name: x.v, bare: true };                        // a column name written without brackets
      }
      if (peek('(')) { p++; var e = cmp(); eat(')'); return e; }
      throw new Error('Unexpected “' + x.v + '”.');
    }
    var ast = cmp(); if (p < tk.length) throw new Error('I do not understand “' + tk[p].v + '” here.');
    return ast;
  }
  var ALIAS = { 'योग': 'SUM', 'जोड़': 'SUM', 'औसत': 'AVERAGE', 'AVG': 'AVERAGE', 'यदि': 'IF', 'अगर': 'IF', 'आज': 'TODAY', 'गोल': 'ROUND', 'न्यूनतम': 'MIN', 'अधिकतम': 'MAX', 'दिन': 'DAYS', 'वर्ष': 'YEARS', 'IIF': 'IF', 'NOW': 'TODAY', 'DATEDIF': 'DATEDIF' };

  // ------------------------------------------------------------ columns
  function key(n) { return s(n).toLowerCase().replace(/[_\s.\-]+/g, ' ').trim(); }
  function resolver(H, H2) {
    var a = {}, b = {}; (H || []).forEach(function (h, i) { if (a[key(h)] === undefined) a[key(h)] = i; }); (H2 || []).forEach(function (h, i) { if (b[key(h)] === undefined) b[key(h)] = i; });
    return function (name, bare) {
      var k = key(name), i = a[k] !== undefined ? a[k] : b[k];
      if (i === undefined && /^[A-Z]{1,2}$/.test(name) && !bare) { i = name.split('').reduce(function (acc, ch) { return acc * 26 + ch.charCodeAt(0) - 64; }, 0) - 1; if (i >= H.length) i = undefined; }   // [D] = column D
      if (i === undefined) throw new Error(bare ? 'I do not know “' + name + '”. Put column names in square brackets, e.g. [' + (H2 || H)[0] + '].' : 'There is no column called “' + name + '”. The columns are: ' + (H2 || H).slice(0, 12).join(', ') + (H.length > 12 ? ' …' : '') + '.');
      return i;
    };
  }
  // the Unicode reading of old-font (Kruti Dev) column names, so [मूल_वेतन] works on a Kruti Dev file
  FX.view = function (H) {
    var L = STL.legacy; if (!L || !H) return H;
    var named = H.map(String).filter(function (h) { return h && !/^[\d\s._-]*$/.test(h); }), plain = named.filter(function (h) { return !/[ऀ-ॿ]/.test(h); });
    if (plain.length < 2 || plain.length <= named.length / 2 || !L.textLooks(plain)) return H;
    return H.map(function (h) { h = s(h); return /[ऀ-ॿ]/.test(h) || /^(s\.?\s*no\.?|sr\.?\s*no\.?|id|no\.?|date|name|code|amount|total|status|remarks?)$/i.test(h.trim()) || /^[\d\s._-]*$/.test(h) ? h : h.split('_').map(function (x) { return x ? L.toUnicode(x) : x; }).join('_'); });
  };

  // ------------------------------------------------------------ working it out
  var FN = {
    ROUND: function (a) { var x = asNum(a[0]), n = a.length > 1 ? asNum(a[1]) || 0 : 0; if (x === null) return ''; var f = Math.pow(10, n); return Math.round(x * f + (x >= 0 ? 1e-9 : -1e-9)) / f; },
    ROUNDUP: function (a) { var x = asNum(a[0]), n = a.length > 1 ? asNum(a[1]) || 0 : 0; if (x === null) return ''; var f = Math.pow(10, n); return (x >= 0 ? Math.ceil(clean(x * f)) : -Math.ceil(clean(-x * f))) / f; },
    ROUNDDOWN: function (a) { var x = asNum(a[0]), n = a.length > 1 ? asNum(a[1]) || 0 : 0; if (x === null) return ''; var f = Math.pow(10, n); return (x >= 0 ? Math.floor(clean(x * f)) : -Math.floor(clean(-x * f))) / f; },
    CEILING: function (a) { var x = asNum(a[0]), m = a.length > 1 ? asNum(a[1]) : 1; if (x === null || !m) return ''; return Math.ceil(clean(x / m)) * m; },
    FLOOR: function (a) { var x = asNum(a[0]), m = a.length > 1 ? asNum(a[1]) : 1; if (x === null || !m) return ''; return Math.floor(clean(x / m)) * m; },
    INT: function (a) { var x = asNum(a[0]); return x === null ? '' : Math.floor(x); },
    ABS: function (a) { var x = asNum(a[0]); return x === null ? '' : Math.abs(x); },
    SQRT: function (a) { var x = asNum(a[0]); return x === null || x < 0 ? '' : Math.sqrt(x); },
    MOD: function (a) { var x = asNum(a[0]), y = asNum(a[1]); return x === null || !y ? '' : x - y * Math.floor(x / y); },
    SUM: function (a) { var t = 0, any = false; a.forEach(function (v) { var x = asNum(v); if (x !== null) { t += x; any = true; } }); return any ? t : ''; },
    AVERAGE: function (a) { var t = 0, n = 0; a.forEach(function (v) { var x = asNum(v); if (x !== null) { t += x; n++; } }); return n ? t / n : ''; },
    MIN: function (a) { var v = a.map(asNum).filter(function (x) { return x !== null; }); return v.length ? Math.min.apply(null, v) : ''; },
    MAX: function (a) { var v = a.map(asNum).filter(function (x) { return x !== null; }); return v.length ? Math.max.apply(null, v) : ''; },
    AND: function (a) { return a.every(truthy); }, OR: function (a) { return a.some(truthy); }, NOT: function (a) { return !truthy(a[0]); },
    ISBLANK: function (a) { return blank(a[0]) || s(a[0]).trim() === ''; }, ISNUMBER: function (a) { return asNum(a[0]) !== null && !isD(a[0]); },
    TODAY: function () { return D(today()); },
    DATE: function (a) { var y = asNum(a[0]), m = asNum(a[1]), d = asNum(a[2]); return y === null || m === null || d === null ? '' : D(Date.UTC(y, m - 1, d)); },
    DATEVALUE: function (a) { return D(parseDate(a[0])); },
    DAYS: function (a) { var e = parseDate(a[0]), b = parseDate(a[1]); return e === null || b === null ? '' : Math.round((e - b) / DAY); },
    YEARS: function (a) { var e = parseDate(a[0]), b = parseDate(a[1]); return e === null || b === null ? '' : Math.floor(fullMonths(e, b) / 12); },
    MONTHS: function (a) { var e = parseDate(a[0]), b = parseDate(a[1]); return e === null || b === null ? '' : fullMonths(e, b); },
    DATEDIF: function (a) { var b = parseDate(a[0]), e = parseDate(a[1]), u = s(a[2]).toUpperCase(); if (e === null || b === null) return ''; return u === 'Y' ? Math.floor(fullMonths(e, b) / 12) : u === 'M' ? fullMonths(e, b) : Math.round((e - b) / DAY); },
    EDATE: function (a) { var d = parseDate(a[0]), n = asNum(a[1]); return d === null || n === null ? '' : D(addMonths(d, Math.trunc(n))); },
    EOMONTH: function (a) { var d = parseDate(a[0]), n = a.length > 1 ? asNum(a[1]) : 0; return d === null || n === null ? '' : D(eom(d, Math.trunc(n))); },
    DAY: function (a) { var d = parseDate(a[0]); return d === null ? '' : ymd(d)[2]; },
    MONTH: function (a) { var d = parseDate(a[0]); return d === null ? '' : ymd(d)[1]; },
    YEAR: function (a) { var d = parseDate(a[0]); return d === null ? '' : ymd(d)[0]; },
    FY: function (a) { var d = parseDate(a[0]); if (d === null) return ''; var x = ymd(d), y = x[1] >= 4 ? x[0] : x[0] - 1; return y + '-' + String((y + 1) % 100).padStart(2, '0'); },
    LEFT: function (a) { return asText(a[0]).slice(0, a.length > 1 ? asNum(a[1]) : 1); },
    RIGHT: function (a) { var t = asText(a[0]), n = a.length > 1 ? asNum(a[1]) : 1; return n ? t.slice(-n) : ''; },
    MID: function (a) { return asText(a[0]).substr((asNum(a[1]) || 1) - 1, asNum(a[2]) || 0); },
    LEN: function (a) { return asText(a[0]).length; }, UPPER: function (a) { return asText(a[0]).toUpperCase(); }, LOWER: function (a) { return asText(a[0]).toLowerCase(); },
    TRIM: function (a) { return asText(a[0]).replace(/\s+/g, ' ').trim(); },
    PROPER: function (a) { return asText(a[0]).toLowerCase().replace(/(^|[\s\-.'])([a-z])/g, function (m, p, c) { return p + c.toUpperCase(); }); },
    CONCAT: function (a) { return a.map(asText).join(''); },
    TEXT: function (a) { var x = a[0], f = s(a[1]); if (isD(x) || parseDate(x) !== null && /d|y/i.test(f)) { var ms = isD(x) ? x.ms : parseDate(x), q = ymd(ms), p = function (n) { return (n < 10 ? '0' : '') + n; }; return f.replace(/yyyy/i, q[0]).replace(/mm/i, p(q[1])).replace(/dd/i, p(q[2])); } var n = asNum(x); return n === null ? asText(x) : (STL.charts && STL.charts.indian ? STL.charts.indian(n, /0\.0+/.test(f) ? f.split('.')[1].length : 0) : String(n)); }
  };
  FX.functions = Object.keys(FN).concat(['IF', 'IFS', 'TOTAL', 'COLAVG', 'COLMAX', 'COLMIN', 'RANK', 'RUNNINGTOTAL', 'PCTOFTOTAL']).sort();
  var COLFN = { TOTAL: 1, COLAVG: 1, COLMAX: 1, COLMIN: 1, RANK: 1, RUNNINGTOTAL: 1, PCTOFTOTAL: 1 };

  FX.compile = function (expr, H, R, H2) {
    var ast = parse(expr), find = resolver(H, H2 || FX.view(H)), used = [], pre = [];
    (function walk(n) {
      if (!n) return;
      if (n.t === 'c') { n.i = find(n.name, n.bare); if (used.indexOf(n.i) < 0) used.push(n.i); return; }
      if (n.t === 'f') {
        if (!FN[n.name] && !COLFN[n.name] && n.name !== 'IF' && n.name !== 'IFS') throw new Error('I do not know the function ' + n.name + '( ). Some that work: ROUND, IF, SUM, MIN, MAX, DAYS, YEARS, EDATE, EOMONTH, TODAY, TOTAL, RANK.');
        n.args.forEach(walk);
        if (COLFN[n.name]) { if (!n.args[0] || n.args[0].t !== 'c') throw new Error(n.name + '( ) needs a column in brackets, e.g. ' + n.name + '([' + (H2 || H)[0] + ']).'); pre.push(n); }
        if (n.name === 'IF' && (n.args.length < 2 || n.args.length > 3)) throw new Error('IF needs a test, a value if yes, and (optionally) a value if not: IF([Marks] >= 33, "Pass", "Fail").');
        return;
      }
      if (n.t === 'b') { walk(n.a); walk(n.b); } if (n.t === 'neg') walk(n.a);
    })(ast);
    // whole-column numbers (totals, ranks) are worked out once
    pre.forEach(function (n) {
      var ci = n.args[0].i, vals = (R || []).map(function (r) { return num(r[ci]); });
      var ok = vals.filter(function (x) { return x !== null; }), tot = ok.reduce(function (a, b) { return a + b; }, 0);
      if (n.name === 'TOTAL') n.k = tot; else if (n.name === 'COLAVG') n.k = ok.length ? tot / ok.length : '';
      else if (n.name === 'COLMAX') n.k = ok.length ? Math.max.apply(null, ok) : ''; else if (n.name === 'COLMIN') n.k = ok.length ? Math.min.apply(null, ok) : '';
      else if (n.name === 'PCTOFTOTAL') { n.tot = tot; }
      else if (n.name === 'RANK') { var asc = n.args[1] && /^(asc|low|छोटा|कम)/i.test(s(n.args[1].v)), sorted = ok.slice().sort(function (a, b) { return asc ? a - b : b - a; }), first = {}; sorted.forEach(function (v, k) { if (first[v] === undefined) first[v] = k + 1; }); n.rank = first; }
      else if (n.name === 'RUNNINGTOTAL') { var acc = 0; n.run = vals.map(function (x) { if (x !== null) acc += x; return acc; }); }
    });
    function ev(n, row, ri) {
      switch (n.t) {
        case 'n': return n.v; case 's': return n.v; case 'bool': return n.v;
        case 'c': { var v = row[n.i]; if (blank(v) || s(v).trim() === '') return ''; var x = num(v); if (x !== null) return x; var d = /\d/.test(s(v)) && /[-\/.]/.test(s(v)) ? parseDate(v) : null; return d !== null ? D(d) : s(v); }
        case 'neg': { var a0 = asNum(ev(n.a, row, ri)); return a0 === null ? '' : -a0; }
        case 'f': {
          if (n.name === 'IF') return truthy(ev(n.args[0], row, ri)) ? ev(n.args[1], row, ri) : (n.args[2] ? ev(n.args[2], row, ri) : '');
          if (n.name === 'IFS') { for (var k = 0; k + 1 < n.args.length; k += 2) if (truthy(ev(n.args[k], row, ri))) return ev(n.args[k + 1], row, ri); return ''; }
          if (n.name === 'TOTAL' || n.name === 'COLAVG' || n.name === 'COLMAX' || n.name === 'COLMIN') return n.k;
          if (n.name === 'PCTOFTOTAL') { var pv = num(row[n.args[0].i]); return pv === null || !n.tot ? '' : pv / n.tot * 100; }
          if (n.name === 'RANK') { var rv = num(row[n.args[0].i]); return rv === null ? '' : n.rank[rv]; }
          if (n.name === 'RUNNINGTOTAL') return n.run[ri] !== undefined ? n.run[ri] : '';
          return FN[n.name](n.args.map(function (a) { return ev(a, row, ri); }));
        }
        case 'b': {
          var A = ev(n.a, row, ri), B = ev(n.b, row, ri);
          if (n.o === '&') return asText(A) + asText(B);
          if (/^(=|<>|<|>|<=|>=)$/.test(n.o)) {
            var an = asNum(A), bn = asNum(B), c;
            if (an !== null && bn !== null && !(blank(A) || blank(B))) c = an < bn ? -1 : an > bn ? 1 : 0;
            else { var at = asText(A).trim().toLowerCase(), bt = asText(B).trim().toLowerCase(); c = at < bt ? -1 : at > bt ? 1 : 0; }
            return { '=': c === 0, '<>': c !== 0, '<': c < 0, '>': c > 0, '<=': c <= 0, '>=': c >= 0 }[n.o];
          }
          if (blank(A) || blank(B)) return '';                                 // a missing number gives an empty cell, not a wrong 0
          if (isD(A) && isD(B) && n.o === '-') return Math.round((A.ms - B.ms) / DAY);
          if (isD(A) && (n.o === '+' || n.o === '-') && asNum(B) !== null && !isD(B)) return D(A.ms + (n.o === '+' ? 1 : -1) * Math.round(asNum(B)) * DAY);
          var x1 = asNum(A), x2 = asNum(B); if (x1 === null || x2 === null) return '';
          if (n.o === '+') return x1 + x2; if (n.o === '-') return x1 - x2; if (n.o === '*') return x1 * x2;
          if (n.o === '/') return x2 === 0 ? '' : x1 / x2; if (n.o === '^') return Math.pow(x1, x2);
        }
      }
      return '';
    }
    return { cols: used, run: function (row, ri) { try { return out(ev(ast, row, ri)); } catch (e) { return ''; } } };
  };
  function styleFrom(R, cols) {                                        // dates come out the way the file writes them
    DATE_STYLE = 'iso';
    for (var k = 0; k < cols.length; k++) for (var r = 0; r < Math.min(R.length, 50); r++) {
      var v = s(R[r][cols[k]]).trim(); if (!v) continue;
      if (/^\d{4}-\d{1,2}-\d{1,2}/.test(v)) return; var m = /^\d{1,2}([\/.\-])\d{1,2}\1\d{4}$/.exec(v); if (m) { DATE_STYLE = m[1]; return; }
    }
  }

  // ------------------------------------------------------------ ready formulas
  var RX = {
    basic: /basic|मूल.?वेतन|मूल_वेतन|^pay$|pay.?(in.?)?(level|matrix)?$|मूल|वेतन|salary|पे\b/i,
    da: /(^|[\s_])da([\s_]|$)|dearness|महंगाई|मँहगाई/i, hra: /\bhra\b|(^|_)hra(_|$)|house.?rent|मकान.?किराया/i,
    allow: /allowance|भत्ता|(^|[\s_])(ta|cca|ma)([\s_]|$)/i, gross: /gross|सकल|कुल.?वेतन|total.?pay|total.?salary/i,
    ded: /deduction|कटौती|gpf|nps|cpf|tds|income.?tax|आयकर|(^|[\s_])(it|pt|gis|sgis|lic)([\s_]|$)|बीमा|recovery|वसूली/i,
    dob: /dob|birth|जन्म/i, doj: /doj|join|appoint|नियुक्ति|ज्वाइन|भर्ती/i,
    start: /appl|received|start|from|filed|registered|आवेदन|प्राप्ति|प्रारंभ|दर्ज|date|तिथि|दिनांक/i, end: /sanction|approv|decid|dispos|close|end|to\b|complet|स्वीकृति|निस्तार|निपटान|समाप्ति|बंद/i,
    marks: /marks|score|obtained|प्राप्तांक|अंक|percent|प्रतिशत/i, maxm: /max|full|total.?marks|पूर्णांक|अधिकतम/i,
    amount: /amount|price|value|cost|fee|राशि|रकम|मूल्य|कीमत|शुल्क|बिल|bill|salary|वेतन|pay/i, any: /./
  };
  function T2(en, hi) { return { en: en, hi: hi }; }
  FX.templates = [
    { id: 'da', group: 'pay', t: T2('DA — Dearness Allowance', 'महंगाई भत्ता (DA)'), d: T2('Basic pay × DA rate %, rounded to the rupee.', 'मूल वेतन × DA दर %, रुपये में पूर्णांकित।'),
      say: /(^|[\s_])da([\s_%]|$)|dearness|mahangai|mehngai|महंगाई|मँहगाई/i, needs: [{ key: 'basic', rx: RX.basic, kind: 'num', t: T2('Basic pay', 'मूल वेतन') }], params: [{ key: 'rate', t: T2('DA rate %', 'DA दर %'), def: 55 }],
      expr: function (c, p) { return 'ROUND(' + c.basic + ' * ' + p.rate + ' / 100)'; }, name: T2('DA', 'महंगाई_भत्ता'), out: 'da' },
    { id: 'hra', group: 'pay', t: T2('HRA — House Rent Allowance', 'मकान किराया भत्ता (HRA)'), d: T2('Basic pay × HRA rate % (30 / 20 / 10 by city class).', 'मूल वेतन × HRA दर % (शहर श्रेणी अनुसार 30 / 20 / 10)।'),
      say: /\bhra\b|house.?rent|makan.?kiraya|मकान.?किराया/i, needs: [{ key: 'basic', rx: RX.basic, kind: 'num', t: T2('Basic pay', 'मूल वेतन') }], params: [{ key: 'rate', t: T2('HRA rate %', 'HRA दर %'), def: 10 }],
      expr: function (c, p) { return 'ROUND(' + c.basic + ' * ' + p.rate + ' / 100)'; }, name: T2('HRA', 'मकान_किराया_भत्ता'), out: 'hra' },
    { id: 'gross', group: 'pay', t: T2('Gross pay', 'सकल वेतन'), d: T2('Basic pay plus every allowance column (DA, HRA, other भत्ता).', 'मूल वेतन + हर भत्ते का कॉलम (DA, HRA, अन्य भत्ता)।'),
      say: /gross|sakal|सकल/i, needs: [{ key: 'basic', rx: RX.basic, kind: 'num', t: T2('Basic pay', 'मूल वेतन') }, { key: 'allow', rx: RX.allow, kind: 'num', many: true, also: [RX.da, RX.hra], t: T2('Allowances', 'भत्ते') }],
      expr: function (c) { return [c.basic].concat(c.allow || []).join(' + '); }, name: T2('Gross_Pay', 'सकल_वेतन'), out: 'gross' },
    { id: 'nps', group: 'pay', t: T2('NPS / GPF deduction', 'NPS / GPF कटौती'), d: T2('Rate % of (Basic + DA) — NPS is 10%.', '(मूल वेतन + DA) का दर % — NPS 10% है।'),
      say: /\bnps\b|\bgpf\b|\bcpf\b|pension contribution|अंशदान/i, needs: [{ key: 'basic', rx: RX.basic, kind: 'num', t: T2('Basic pay', 'मूल वेतन') }, { key: 'da', rx: RX.da, kind: 'num', optional: true, t: T2('DA', 'महंगाई भत्ता') }], params: [{ key: 'rate', t: T2('Rate %', 'दर %'), def: 10 }],
      expr: function (c, p) { return 'ROUND((' + c.basic + (c.da ? ' + ' + c.da : '') + ') * ' + p.rate + ' / 100)'; }, name: T2('NPS', 'NPS_कटौती'), out: 'ded' },
    { id: 'net', group: 'pay', t: T2('Net pay', 'शुद्ध वेतन (नेट)'), d: T2('Gross pay minus every deduction column.', 'सकल वेतन − हर कटौती का कॉलम।'),
      say: /net.?(pay|salary)|take.?home|shuddh|शुद्ध.?वेतन|नेट.?वेतन|हाथ में/i, needs: [{ key: 'gross', rx: RX.gross, kind: 'num', t: T2('Gross pay', 'सकल वेतन') }, { key: 'ded', rx: RX.ded, kind: 'num', many: true, t: T2('Deductions', 'कटौतियाँ') }],
      expr: function (c) { return c.gross + (c.ded || []).map(function (x) { return ' - ' + x; }).join(''); }, name: T2('Net_Pay', 'शुद्ध_वेतन'), out: 'net' },
    { id: 'increment', group: 'pay', t: T2('Annual increment (3%)', 'वार्षिक वेतन वृद्धि (3%)'), d: T2('New basic = basic × (1 + rate %), raised to the next ₹100 (7th Pay Commission rounding).', 'नया मूल वेतन = मूल वेतन × (1 + दर %), अगले ₹100 तक (7वाँ वेतन आयोग)।'),
      say: /increment|वेतन.?वृद्धि|vetan.?vriddhi|annual.?raise/i, needs: [{ key: 'basic', rx: RX.basic, kind: 'num', t: T2('Basic pay', 'मूल वेतन') }], params: [{ key: 'rate', t: T2('Rate %', 'दर %'), def: 3 }],
      expr: function (c, p) { return 'CEILING(' + c.basic + ' * (1 + ' + p.rate + ' / 100), 100)'; }, name: T2('Basic_after_increment', 'वृद्धि_के_बाद_मूल_वेतन') },
    { id: 'age', group: 'dates', t: T2('Age today (years)', 'आज की आयु (वर्ष)'), d: T2('Completed years from the date of birth to today.', 'जन्म तिथि से आज तक पूरे वर्ष।'),
      say: /\bage\b|aayu|umar|उम्र|आयु/i, needs: [{ key: 'dob', rx: RX.dob, kind: 'date', t: T2('Date of birth', 'जन्म तिथि') }],
      expr: function (c) { return 'YEARS(TODAY(), ' + c.dob + ')'; }, name: T2('Age', 'आयु') },
    { id: 'retire', group: 'dates', t: T2('Retirement date', 'सेवानिवृत्ति तिथि'), d: T2('Last day of the month in which the person turns the retirement age (born on the 1st: the month before).', 'उस माह का अंतिम दिन जिसमें सेवानिवृत्ति आयु पूरी हो (1 तारीख़ को जन्म: पिछला माह)।'),
      say: /retire|superannuation|sevanivritti|सेवानिवृत्ति|सेवा.?निवृत्ति|रिटायर/i, needs: [{ key: 'dob', rx: RX.dob, kind: 'date', t: T2('Date of birth', 'जन्म तिथि') }], params: [{ key: 'age', t: T2('Retirement age', 'सेवानिवृत्ति आयु'), def: 60 }],
      expr: function (c, p) { return 'IF(DAY(' + c.dob + ') = 1, EOMONTH(EDATE(' + c.dob + ', ' + p.age + ' * 12), -1), EOMONTH(EDATE(' + c.dob + ', ' + p.age + ' * 12), 0))'; }, name: T2('Retirement_Date', 'सेवानिवृत्ति_तिथि') },
    { id: 'service', group: 'dates', t: T2('Years of service', 'सेवा के वर्ष'), d: T2('Completed years from the joining date to today.', 'नियुक्ति तिथि से आज तक पूरे वर्ष।'),
      say: /service|seva|सेवा.?(अवधि|के वर्ष|काल)|experience|अनुभव/i, needs: [{ key: 'doj', rx: RX.doj, kind: 'date', t: T2('Joining date', 'नियुक्ति तिथि') }],
      expr: function (c) { return 'YEARS(TODAY(), ' + c.doj + ')'; }, name: T2('Years_of_Service', 'सेवा_वर्ष') },
    { id: 'pending', group: 'dates', t: T2('Days pending (till today)', 'लंबित दिन (आज तक)'), d: T2('Days from the start date to today, only for rows not yet closed (no end date).', 'प्रारंभ तिथि से आज तक के दिन, केवल उन पंक्तियों में जो अभी बंद नहीं हुईं (समाप्ति तिथि नहीं)।'),
      say: /pending.?(days|since)|days.?pending|since how many days|kitne din se|लंबित.?दिन|कितने दिन से|pendency/i, needs: [{ key: 'start', rx: RX.start, kind: 'date', t: T2('Start date', 'प्रारंभ तिथि') }, { key: 'end', rx: RX.end, kind: 'date', optional: true, t: T2('End date (empty = still open)', 'समाप्ति तिथि (खाली = अभी खुला)') }],
      expr: function (c) { return c.end ? 'IF(ISBLANK(' + c.end + '), DAYS(TODAY(), ' + c.start + '), "")' : 'DAYS(TODAY(), ' + c.start + ')'; }, name: T2('Days_Pending', 'लंबित_दिन') },
    { id: 'taken', group: 'dates', t: T2('Days taken', 'लगे दिन'), d: T2('Days from the start date to the end date.', 'प्रारंभ तिथि से समाप्ति तिथि तक के दिन।'),
      say: /days.?taken|time.?taken|kitne din lage|लगे.?दिन|कितने दिन लगे/i, needs: [{ key: 'start', rx: RX.start, kind: 'date', t: T2('Start date', 'प्रारंभ तिथि') }, { key: 'end', rx: RX.end, kind: 'date', t: T2('End date', 'समाप्ति तिथि') }],
      expr: function (c) { return 'DAYS(' + c.end + ', ' + c.start + ')'; }, name: T2('Days_Taken', 'लगे_दिन') },
    { id: 'fy', group: 'dates', t: T2('Financial year', 'वित्तीय वर्ष'), d: T2('April–March year of a date, e.g. 2025-26.', 'तिथि का अप्रैल–मार्च वर्ष, जैसे 2025-26।'),
      say: /financial.?year|\bfy\b|vittiya|वित्तीय.?वर्ष/i, needs: [{ key: 'start', rx: RX.start, kind: 'date', t: T2('Date', 'तिथि') }],
      expr: function (c) { return 'FY(' + c.start + ')'; }, name: T2('Financial_Year', 'वित्तीय_वर्ष') },
    { id: 'pct', group: 'marks', t: T2('Percentage (marks)', 'प्रतिशत (अंक)'), d: T2('Marks obtained ÷ maximum marks × 100, two decimals.', 'प्राप्तांक ÷ पूर्णांक × 100, दो दशमलव।'),
      say: /percentage|pratishat|प्रतिशत/i, needs: [{ key: 'marks', rx: RX.marks, kind: 'num', t: T2('Marks obtained', 'प्राप्तांक') }, { key: 'maxm', rx: RX.maxm, kind: 'num', optional: true, t: T2('Maximum marks (or a fixed number)', 'पूर्णांक (या एक संख्या)') }], params: [{ key: 'max', t: T2('Maximum marks if no column', 'पूर्णांक (कॉलम न हो तो)'), def: 100 }],
      expr: function (c, p) { return 'ROUND(' + c.marks + ' / ' + (c.maxm || p.max) + ' * 100, 2)'; }, name: T2('Percentage', 'प्रतिशत') },
    { id: 'result', group: 'marks', t: T2('Pass / Fail', 'उत्तीर्ण / अनुत्तीर्ण'), d: T2('Pass when the marks reach the pass mark.', 'उत्तीर्णांक तक अंक हों तो उत्तीर्ण।'),
      say: /pass.?(or|\/)?.?fail|result|parinam|परिणाम|उत्तीर्ण|पास.?फेल/i, needs: [{ key: 'marks', rx: RX.marks, kind: 'num', t: T2('Marks or %', 'अंक या %') }], params: [{ key: 'pass', t: T2('Pass mark', 'उत्तीर्णांक'), def: 33 }],
      expr: function (c, p, hi) { return 'IF(' + c.marks + ' >= ' + p.pass + ', "' + (hi ? 'उत्तीर्ण' : 'Pass') + '", "' + (hi ? 'अनुत्तीर्ण' : 'Fail') + '")'; }, name: T2('Result', 'परिणाम') },
    { id: 'division', group: 'marks', t: T2('Division (First / Second / Third)', 'श्रेणी (प्रथम / द्वितीय / तृतीय)'), d: T2('60% and above First, 45% Second, 33% Third, below that Fail.', '60% व अधिक प्रथम, 45% द्वितीय, 33% तृतीय, उससे कम अनुत्तीर्ण।'),
      say: /division|shreni|श्रेणी|डिवीजन/i, needs: [{ key: 'marks', rx: RX.marks, kind: 'num', t: T2('Percentage', 'प्रतिशत') }],
      expr: function (c, p, hi) { var L = hi ? ['प्रथम', 'द्वितीय', 'तृतीय', 'अनुत्तीर्ण'] : ['First', 'Second', 'Third', 'Fail']; return 'IFS(' + c.marks + ' >= 60, "' + L[0] + '", ' + c.marks + ' >= 45, "' + L[1] + '", ' + c.marks + ' >= 33, "' + L[2] + '", ' + c.marks + ' >= 0, "' + L[3] + '")'; }, name: T2('Division', 'श्रेणी') },
    { id: 'gst', group: 'money', t: T2('GST amount', 'GST राशि'), d: T2('Amount × GST rate %, two decimals.', 'राशि × GST दर %, दो दशमलव।'),
      say: /\bgst\b|जीएसटी|\btax\b.*\d|कर.?राशि/i, needs: [{ key: 'amount', rx: RX.amount, kind: 'num', t: T2('Amount', 'राशि') }], params: [{ key: 'rate', t: T2('GST rate %', 'GST दर %'), def: 18 }],
      expr: function (c, p) { return 'ROUND(' + c.amount + ' * ' + p.rate + ' / 100, 2)'; }, name: T2('GST', 'GST_राशि') },
    { id: 'share', group: 'general', t: T2('Share of the column total (%)', 'कॉलम के कुल में हिस्सा (%)'), d: T2('Each row as a percentage of the whole column.', 'हर पंक्ति पूरे कॉलम का कितना प्रतिशत।'),
      say: /share.?of.?(the.?)?total|percent(age)?.?of.?(the.?)?total|kul ka pratishat|कुल.?का.?(प्रतिशत|हिस्सा)/i, needs: [{ key: 'amount', rx: RX.amount, kind: 'num', t: T2('Number column', 'संख्या कॉलम') }],
      expr: function (c) { return 'ROUND(PCTOFTOTAL(' + c.amount + '), 2)'; }, name: T2('Share_%', 'हिस्सा_%') },
    { id: 'rank', group: 'general', t: T2('Rank (1 = highest)', 'रैंक (1 = सबसे अधिक)'), d: T2('Position of each row when the column is sorted, highest first.', 'कॉलम को बड़े से छोटे क्रम में रखने पर हर पंक्ति का स्थान।'),
      say: /\brank\b|ranking|रैंक|क्रमांक.?(दो|लगाओ)|स्थान/i, needs: [{ key: 'amount', rx: RX.amount, kind: 'num', t: T2('Number column', 'संख्या कॉलम') }],
      expr: function (c) { return 'RANK(' + c.amount + ')'; }, name: T2('Rank', 'रैंक') },
    { id: 'running', group: 'general', t: T2('Running total', 'चालू योग'), d: T2('Total so far, row by row in the file order.', 'फ़ाइल के क्रम में अब तक का योग।'),
      say: /running.?total|cumulative|chalu.?yog|संचयी|चालू.?योग/i, needs: [{ key: 'amount', rx: RX.amount, kind: 'num', t: T2('Number column', 'संख्या कॉलम') }],
      expr: function (c) { return 'RUNNINGTOTAL(' + c.amount + ')'; }, name: T2('Running_Total', 'चालू_योग') },
    { id: 'roundto', group: 'general', t: T2('Round to the nearest 10 / 100', 'निकटतम 10 / 100 तक पूर्णांकन'), d: T2('Rounds a number to the nearest step (1, 10, 100 …).', 'संख्या को निकटतम चरण (1, 10, 100 …) तक।'),
      say: /round(ed)?.?(off|to)|purnank|पूर्णांक(न|ित)|राउंड/i, needs: [{ key: 'amount', rx: RX.amount, kind: 'num', t: T2('Number column', 'संख्या कॉलम') }], params: [{ key: 'step', t: T2('Nearest', 'निकटतम'), def: 10 }],
      expr: function (c, p) { return 'ROUND(' + c.amount + ' / ' + p.step + ') * ' + p.step; }, name: T2('Rounded', 'पूर्णांकित') }
  ];
  FX.tpl = function (id) { return FX.templates.filter(function (t) { return t.id === id; })[0] || null; };

  // which columns of this file a ready formula would use
  function profile(H, R) { try { return STL.charts.profile(H, R, R.slice(0, 3000).map(function (_, i) { return i; })); } catch (e) { return H.map(function () { return {}; }); } }
  function kindOk(p, kind, R, i) {
    if (kind === 'num') return !!(p.numeric && !p.unique && !p.serial && !p.idLike) || !!(p.numeric && p.distinct > 5);
    if (kind !== 'date') return true;
    if (p.date) return true;
    var n = 0, ok = 0; for (var r = 0; r < R.length && n < 60; r++) { var v = R[r][i]; if (v === '' || v == null) continue; n++; if (typeof v !== 'number' && /\d/.test(s(v)) && parseDate(v) !== null) ok++; }
    return n > 0 && ok / n >= 0.8;
  }
  FX.fit = function (tp, H, R, prof, H2) {
    H2 = H2 || FX.view(H); prof = prof || profile(H, R);
    var cols = {}, missing = [], taken = {};
    tp.needs.forEach(function (nd) {
      var cand = H2.map(function (h, i) { return i; }).filter(function (i) { return !taken[i] && kindOk(prof[i] || {}, nd.kind, R, i) && (nd.rx.test(H2[i]) || nd.rx.test(H[i]) || (nd.also || []).some(function (r) { return r.test(H2[i]); })); });
      if (nd.key === 'end') cand = cand.filter(function (i) { return i !== cols.start; });
      if (nd.key === 'start' && tp.needs.some(function (x) { return x.key === 'end'; })) { var notEnd = cand.filter(function (i) { return !RX.end.test(H2[i]); }); if (notEnd.length) cand = notEnd; }
      if (nd.key === 'basic') { var exact = cand.filter(function (i) { return /basic|मूल/i.test(H2[i]); }); if (exact.length) cand = exact; cand = cand.filter(function (i) { return !RX.da.test(H2[i]) && !RX.hra.test(H2[i]) && !RX.gross.test(H2[i]) && !RX.ded.test(H2[i]) && !/net|शुद्ध|after|बाद/i.test(H2[i]); }); }
      if (nd.key === 'allow' || nd.key === 'ded') cand = cand.filter(function (i) { return i !== cols.basic && i !== cols.gross && !/net|शुद्ध/i.test(H2[i]); });
      if (nd.many) { if (cand.length) { cols[nd.key] = cand; cand.forEach(function (i) { taken[i] = 1; }); } else if (!nd.optional && nd.key !== 'allow') missing.push(nd); }
      else if (cand.length) { cols[nd.key] = cand[0]; taken[cand[0]] = 1; }
      else if (!nd.optional) missing.push(nd);
    });
    return { cols: cols, missing: missing };
  };
  FX.build = function (tp, cols, params, H2, hi) {
    var ref = function (i) { return '[' + H2[i] + ']'; }, c = {};
    Object.keys(cols).forEach(function (k) { var v = cols[k]; c[k] = Array.isArray(v) ? v.map(ref) : (v == null || v < 0 ? null : ref(v)); });
    var p = {}; (tp.params || []).forEach(function (x) { p[x.key] = params && params[x.key] != null && params[x.key] !== '' ? params[x.key] : x.def; });
    var nm = hi || H2.some(function (h) { return /[ऀ-ॿ]/.test(h); }) ? tp.name.hi : tp.name.en;
    return { expr: tp.expr(c, p, hi || H2.some(function (h) { return /[ऀ-ॿ]/.test(h); })), name: nm, params: p };
  };

  // ------------------------------------------------------------ adding a column, and keeping it up to date
  function grid() { return typeof rawData !== 'undefined' && typeof headers !== 'undefined' && headers.length; }
  function uniqueName(n) { var b = n, k = 2; while (headers.indexOf(n) >= 0) n = b + '_' + k++; return n; }
  FX.preview = function (expr, H, R, n, H2) { var f = FX.compile(expr, H, R, H2); styleFrom(R, f.cols); return { cols: f.cols, rows: R.slice(0, n || 6).map(function (r, ri) { return { ri: ri, vals: f.cols.map(function (c) { return r[c]; }), out: f.run(r, ri) }; }) }; };
  // opts: { name, expr, live (default true), rows: null = all | [row indexes], into: column index to overwrite (optional) }
  FX.add = function (opts) {
    if (!grid()) throw new Error('Open a file first.');
    var H2 = FX.view(headers), f = FX.compile(opts.expr, headers, rawData, H2); styleFrom(rawData, f.cols);
    try { pushUndo(); } catch (e) { /* undo is optional */ }
    var only = opts.rows ? {} : null; (opts.rows || []).forEach(function (ri) { only[ri] = 1; });
    var ci = opts.into != null && opts.into >= 0 ? opts.into : -1, name = ci >= 0 ? headers[ci] : uniqueName(opts.name || 'Result'), n = 0;
    if (ci < 0) { headers.push(name); if (typeof colTypes !== 'undefined') colTypes.push('number'); rawData.forEach(function (r) { r.push(''); }); ci = headers.length - 1; }
    rawData.forEach(function (r, ri) { if (only && !only[ri]) return; var v = f.run(r, ri); if (r[ci] !== v) { r[ci] = v; n++; } if (typeof cellFormulaMeta !== 'undefined') delete cellFormulaMeta[ri + ':' + ci]; });
    if (typeof colTypes !== 'undefined') colTypes[ci] = rawData.some(function (r) { return typeof r[ci] === 'string' && r[ci] !== '' && num(r[ci]) === null; }) ? 'text' : 'number';
    if (opts.live !== false && !opts.rows) { FX.live = FX.live.filter(function (l) { return l.name !== name; }); FX.live.push({ name: name, expr: opts.expr }); save(); }
    try { if (typeof showTable === 'function') showTable(); if (typeof populatePanelSelects === 'function') populatePanelSelects(); } catch (e) { /* panels */ }
    autoSaveRaw();
    if (STL.logStep) try { STL.logStep('formula', { en: 'Formula column', hi: 'सूत्र कॉलम' }, { en: name + ' = ' + opts.expr, hi: name + ' = ' + opts.expr }, {}); } catch (e) { /* log */ }
    return { name: name, col: ci, changed: n, live: opts.live !== false && !opts.rows };
  };
  // the chat agent's calculated columns are kept up to date too
  FX.track = function (name, calc) { if (!name || !calc) return; FX.live = FX.live.filter(function (l) { return l.name !== name; }); FX.live.push({ name: name, calc: calc }); save(); };
  FX.untrack = function (name) { FX.live = FX.live.filter(function (l) { return l.name !== name; }); save(); };
  var busy = false;
  FX.recalc = function () {
    if (busy || !grid() || !FX.live.length) return 0;
    busy = true; var changed = 0;
    try {
      var H2 = FX.view(headers);
      // a column that uses another formula column (Gross uses DA) is right after a second pass, whatever the order
      for (var pass = 0, before = -1; pass < 4 && changed !== before; pass++) { before = changed;
      FX.live.forEach(function (l) {
        var ci = headers.indexOf(l.name); if (ci < 0) return;
        var run;
        if (l.calc && STL.agent && STL.agent.calcValue) run = function (r) { return STL.agent.calcValue(l.calc, r); };
        else { try { var f = FX.compile(l.expr, headers, rawData, H2); if (f.cols.indexOf(ci) >= 0) return; styleFrom(rawData, f.cols); run = f.run; } catch (e) { return; } }   // a column that was renamed away: left as it is
        rawData.forEach(function (r, ri) { if (r.length <= ci) return; var v = run(r, ri); if (String(r[ci]) !== String(v)) { r[ci] = v; changed++; } });
      });
      }
    } finally { busy = false; }
    return changed;
  };
  function sigOf() { return grid() ? headers.length + '|' + headers.slice(0, 6).join('\u0001') : ''; }
  function save() { try { localStorage.setItem('stl_fx_live', JSON.stringify({ sig: sigOf(), live: FX.live })); } catch (e) { /* storage */ } }
  function restore() { try { var o = JSON.parse(localStorage.getItem('stl_fx_live') || 'null'); if (o && o.sig === sigOf()) FX.live = o.live || []; } catch (e) { /* storage */ } }
  var rawAuto = null;
  function autoSaveRaw() { try { (rawAuto || root.autoSave)(); } catch (e) { /* storage */ } }
  // every change in the app ends with autoSave(): that is when the live columns are worked out again
  function hook() {
    if (rawAuto || typeof root.autoSave !== 'function') return;
    rawAuto = root.autoSave;
    root.autoSave = function () {
      var n = 0; try { n = FX.recalc(); } catch (e) { /* never block saving */ }
      if (n) setTimeout(function () { try { renderTable(); } catch (e) { /* table */ } }, 0);
      return rawAuto.apply(this, arguments);
    };
    restore();
  }
  if (root.document) { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', hook); else hook(); }

  // ------------------------------------------------------------ the chat: "DA 55% jodo", "add HRA 10% of basic", "retirement date nikalo", "= [Basic] * 0.5 as DA"
  var ACT = /\b(add|apply|calculate|compute|work out|create|make|put|fill|lagao|laga do|jodo|jod do|nikalo|nikal do|banao|bana do|formula|column)\b|जोड़ो|जोड़ें|जोड़|लगाओ|लगाएँ|निकालो|निकालें|बनाओ|गणना|सूत्र|कॉलम/i;
  FX.fromText = function (text, H, R, H2) {
    var q = s(text).trim(); H2 = H2 || FX.view(H);
    // a formula written out: "= [Basic] * 0.5", "formula [मूल_वेतन]*0.55 as DA", "DA = ROUND([Basic]*55/100)"
    var fm = /(?:^|\s)(?:formula|सूत्र)?\s*(?:([A-Za-zऀ-ॿ][\wऀ-ॿ %]{0,30}?)\s*)?=\s*(.*[\[(].*)$/i.exec(q);
    if (fm && /\[[^\]]+\]|\b[A-Z]{2,}\s*\(/.test(fm[2])) {
      var tail = /\s+(?:as|named|called|naam|नाम|के रूप में)\s+["“]?([^"”]+?)["”]?\s*$/i.exec(fm[2]), ex = tail ? fm[2].slice(0, tail.index) : fm[2];
      var nm = tail ? tail[1] : (fm[1] && !/^(add|column|new|naya|formula|सूत्र|कॉलम|नया)$/i.test(fm[1].trim()) ? fm[1].replace(/^(add|new|naya|column|कॉलम|नया)\s+/i, '').trim() : 'Result');
      return { expr: ex.trim(), name: nm.replace(/\s+/g, '_') };
    }
    if (!ACT.test(q)) return null;
    var tp = FX.templates.filter(function (t) { return t.say.test(q); })[0]; if (!tp) return null;
    // "average DA by district" asks about a column that is already there
    var fit = FX.fit(tp, H, R, null, H2), p = {}, pm = /(\d+(?:\.\d+)?)\s*(?:%|percent|per cent|pratishat|प्रतिशत)/i.exec(q), nm2 = /(\d+(?:\.\d+)?)/.exec(q);
    (tp.params || []).forEach(function (x, k) { if (k === 0 && (pm || nm2)) p[x.key] = +((pm || nm2)[1]); });
    return { tpl: tp, fit: fit, params: p };
  };
})(typeof window !== 'undefined' ? window : globalThis);

// =====================================================================
//  The Ready formulas dialog
// =====================================================================
(function (root) {
  'use strict';
  var STL = root.STL, FX = STL.fx;
  if (!root.document || !STL.ui) return;
  var U = STL.ui, T = U.T, esc = U.esc;
  function $(id) { return document.getElementById(id); }
  var GROUPS = [['all', 'All', 'सभी'], ['pay', 'Pay & allowances', 'वेतन व भत्ते'], ['dates', 'Dates & age', 'तिथि व आयु'], ['marks', 'Marks & results', 'अंक व परिणाम'], ['money', 'Money & tax', 'राशि व कर'], ['general', 'General', 'सामान्य'], ['own', 'Write your own', 'अपना सूत्र']];
  function tt(o) { return T(o.en, o.hi); }
  function selectedRows() { try { return typeof selectedRows !== 'undefined' && root.selectedRows && root.selectedRows.size ? Array.from(root.selectedRows) : null; } catch (e) { return null; } }
  STL.openFormulas = function (preset) {
    if (!U.hasData()) { if (typeof toast === 'function') toast(T('Open a file first.', 'पहले फ़ाइल खोलें।'), 'info'); return; }
    var H = headers, R = rawData, H2 = FX.view(H), prof;
    try { prof = STL.charts.profile(H, R, R.slice(0, 3000).map(function (_, i) { return i; })); } catch (e) { prof = H.map(function () { return {}; }); }
    var St = { group: preset && preset.own ? 'own' : 'all', q: '', tpl: preset && preset.tpl ? FX.tpl(preset.tpl) : null, cols: null, params: (preset && preset.params) || {}, name: '', expr: preset && preset.expr || '', live: true, rows: 'all' };
    function fitOf(tp) { return FX.fit(tp, H, R, prof, H2); }
    function draw() {
      var list = FX.templates.filter(function (tp) { return (St.group === 'all' || tp.group === St.group) && (!St.q || (tp.t.en + ' ' + tp.t.hi + ' ' + tp.d.en + ' ' + tp.d.hi).toLowerCase().indexOf(St.q.toLowerCase()) >= 0); })
        .map(function (tp) { return { tp: tp, fit: fitOf(tp) }; }).sort(function (a, b) { return a.fit.missing.length - b.fit.missing.length; });
      var html = '<div class="prj-h"><b>🧮 ' + T('Ready formulas', 'तैयार सूत्र') + '</b><button id="fxX" aria-label="close">×</button></div>' +
        '<div class="big-note">' + T('Pick a formula: the columns of your file are filled in for you. The new column is worked out for every row, and stays right when you change a number later.', 'सूत्र चुनें: आपकी फ़ाइल के कॉलम अपने-आप भर जाते हैं। नया कॉलम हर पंक्ति के लिए बनता है, और बाद में कोई संख्या बदलें तो अपने-आप सही रहता है।') + '</div>' +
        '<div class="fx-tabs">' + GROUPS.map(function (g) { return '<button class="fx-tab' + (St.group === g[0] ? ' on' : '') + '" data-g="' + g[0] + '">' + esc(T(g[1], g[2])) + '</button>'; }).join('') + '</div>';
      if (St.group !== 'own') {
        html += '<input id="fxQ" class="big-input" style="width:100%;margin:6px 0" placeholder="' + esc(T('Search: DA, retirement, percentage …', 'खोजें: महंगाई, सेवानिवृत्ति, प्रतिशत …')) + '" value="' + esc(St.q) + '">' +
          '<div class="fx-list">' + list.map(function (x) {
            var ok = !x.fit.missing.length, uses = Object.keys(x.fit.cols).map(function (k) { var v = x.fit.cols[k]; return (Array.isArray(v) ? v : [v]).map(function (i) { return H2[i]; }).join(' + '); }).join(', ');
            return '<button class="fx-card' + (ok ? '' : ' off') + (St.tpl === x.tp ? ' on' : '') + '" data-t="' + x.tp.id + '"><b>' + esc(tt(x.tp.t)) + '</b><span>' + esc(tt(x.tp.d)) + '</span><i>' + esc(ok ? T('Uses: ', 'लेगा: ') + uses : T('Needs a column like: ', 'ऐसा कॉलम चाहिए: ') + x.fit.missing.map(function (m) { return tt(m.t); }).join(', ')) + '</i></button>';
          }).join('') + '</div>';
      }
      html += '<div id="fxEd"></div>';
      var o = U.overlay('fxDialog', html, true); o.querySelector('.stl-box').classList.add('fr-box');
      $('fxX').onclick = function () { o.remove(); };
      o.querySelectorAll('[data-g]').forEach(function (b) { b.onclick = function () { St.group = b.getAttribute('data-g'); if (St.group === 'own') St.tpl = null; draw(); }; });
      var qi = $('fxQ'); if (qi) qi.oninput = function () { St.q = qi.value; var pos = qi.selectionStart; draw(); var q2 = $('fxQ'); q2.focus(); try { q2.setSelectionRange(pos, pos); } catch (e) { /* caret */ } };
      o.querySelectorAll('[data-t]').forEach(function (b) { b.onclick = function () { St.tpl = FX.tpl(b.getAttribute('data-t')); St.cols = null; St.params = {}; St.expr = ''; St.name = ''; draw(); }; });
      editor();
    }
    function editor() {
      var ed = $('fxEd'); if (!ed) return;
      if (!St.tpl && St.group !== 'own') { ed.innerHTML = ''; return; }
      var tp = St.tpl, opts = H2.map(function (h, i) { return '<option value="' + i + '">' + esc(String.fromCharCode(65 + (i % 26)) + (i >= 26 ? Math.floor(i / 26) : '') + ' · ' + h) + '</option>'; }).join('');
      var html = '<div class="fx-ed">';
      if (tp) {
        if (!St.cols) St.cols = fitOf(tp).cols;
        html += '<div class="fx-row">' + tp.needs.map(function (nd) {
          var v = St.cols[nd.key];
          if (nd.many) return '<label class="rp-field wide"><span>' + esc(tt(nd.t)) + '</span><select multiple size="3" class="big-select" data-need="' + nd.key + '">' + H2.map(function (h, i) { return '<option value="' + i + '"' + ((v || []).indexOf(i) >= 0 ? ' selected' : '') + '>' + esc(h) + '</option>'; }).join('') + '</select></label>';
          return '<label class="rp-field"><span>' + esc(tt(nd.t)) + '</span><select class="big-select" data-need="' + nd.key + '">' + (nd.optional ? '<option value="-1">' + esc(T('— none —', '— कोई नहीं —')) + '</option>' : '') + opts.replace('value="' + v + '"', 'value="' + v + '" selected') + '</select></label>';
        }).join('') + (tp.params || []).map(function (x) { return '<label class="rp-field"><span>' + esc(tt(x.t)) + '</span><input class="big-input" type="number" step="any" data-param="' + x.key + '" value="' + esc(St.params[x.key] != null ? St.params[x.key] : x.def) + '"></label>'; }).join('') + '</div>';
        var b = FX.build(tp, St.cols, St.params, H2); if (!St.exprEdited) St.expr = b.expr; if (!St.nameEdited) St.name = b.name;
      } else if (!St.expr) St.expr = '';
      html += '<label class="rp-field wide"><span>' + esc(T('Formula (you can change it)', 'सूत्र (आप बदल सकते हैं)')) + '</span><textarea id="fxE" class="big-sql" rows="2" spellcheck="false" placeholder="ROUND([' + esc(H2[0]) + '] * 10 / 100)">' + esc(St.expr) + '</textarea></label>' +
        '<div class="fx-chips">' + H2.slice(0, 40).map(function (h) { return '<button class="fx-chip" data-ins="[' + esc(h) + ']">' + esc(h) + '</button>'; }).join('') + ['ROUND( )', 'IF( , , )', 'DAYS( , )', 'YEARS(TODAY(), )', 'SUM( )', 'MIN( )', 'MAX( )', 'TODAY()'].map(function (f) { return '<button class="fx-chip fn" data-ins="' + esc(f) + '">' + esc(f) + '</button>'; }).join('') + '</div>' +
        '<div class="fx-row"><label class="rp-field"><span>' + esc(T('New column name', 'नए कॉलम का नाम')) + '</span><input id="fxN" class="big-input" value="' + esc(St.name || T('Result', 'परिणाम')) + '"></label>' +
        '<label class="rp-field"><span>' + esc(T('Rows', 'पंक्तियाँ')) + '</span><select id="fxR" class="big-select"><option value="all">' + esc(T('Every row', 'हर पंक्ति')) + '</option>' + (typeof filteredData !== 'undefined' && filteredData ? '<option value="shown"' + (St.rows === 'shown' ? ' selected' : '') + '>' + esc(T('Only the rows shown now (' + filteredData.length + ')', 'केवल अभी दिख रही पंक्तियाँ (' + filteredData.length + ')')) + '</option>' : '') + (root.selectedRows && root.selectedRows.size ? '<option value="sel"' + (St.rows === 'sel' ? ' selected' : '') + '>' + esc(T('Only the selected rows (' + root.selectedRows.size + ')', 'केवल चुनी पंक्तियाँ (' + root.selectedRows.size + ')')) + '</option>' : '') + '</select></label>' +
        '<label class="fx-live"><input type="checkbox" id="fxL"' + (St.live ? ' checked' : '') + '> ' + esc(T('Keep it up to date when the data changes', 'डेटा बदलने पर अपने-आप अपडेट रखें')) + '</label></div>' +
        '<div id="fxP"></div><div class="ch-acts"><button class="tb-btn primary" id="fxGo">➕ ' + esc(T('Add the column', 'कॉलम जोड़ें')) + '</button></div></div>';
      ed.innerHTML = html;
      ed.querySelectorAll('[data-need]').forEach(function (sel) { sel.onchange = function () { var k = sel.getAttribute('data-need'); St.cols[k] = sel.multiple ? Array.from(sel.selectedOptions).map(function (x) { return +x.value; }) : +sel.value; St.exprEdited = false; St.nameEdited = false; editor(); }; });
      ed.querySelectorAll('[data-param]').forEach(function (inp) { inp.onchange = function () { St.params[inp.getAttribute('data-param')] = inp.value; St.exprEdited = false; St.nameEdited = false; editor(); }; });
      ed.querySelectorAll('[data-ins]').forEach(function (b) { b.onclick = function () { var ta = $('fxE'), a = ta.selectionStart, z = ta.selectionEnd, ins = b.getAttribute('data-ins'); ta.value = ta.value.slice(0, a) + ins + ta.value.slice(z); ta.focus(); var c = a + (ins.indexOf('( ') >= 0 ? ins.indexOf('( ') + 1 : ins.length); ta.setSelectionRange(c, c); St.expr = ta.value; St.exprEdited = true; preview(); }; });
      $('fxE').oninput = function () { St.expr = this.value; St.exprEdited = true; preview(); };
      $('fxN').oninput = function () { St.name = this.value; St.nameEdited = true; };
      $('fxR').onchange = function () { St.rows = this.value; St.live = St.rows === 'all' && St.live; var l = $('fxL'); l.checked = St.live; l.disabled = St.rows !== 'all'; };
      $('fxL').onchange = function () { St.live = this.checked; };
      $('fxGo').onclick = function () {
        try {
          var rows = St.rows === 'shown' && filteredData ? filteredData.slice() : St.rows === 'sel' && root.selectedRows ? Array.from(root.selectedRows) : null;
          var r = FX.add({ name: (St.name || 'Result').trim().replace(/\s+/g, '_'), expr: St.expr, live: St.live && !rows, rows: rows });
          $('fxP').innerHTML = '<div class="ch-ok">✔ ' + esc(T('Column “' + r.name + '” added' + (r.live ? ' — it will stay up to date.' : '.'), 'कॉलम “' + r.name + '” जोड़ा' + (r.live ? ' — यह अपने-आप अपडेट रहेगा।' : '।'))) + '</div>';
          if (typeof toast === 'function') toast(T('Column added: ', 'कॉलम जोड़ा: ') + r.name, 'success');
        } catch (e) { $('fxP').innerHTML = '<div class="big-err">' + esc(e.message) + '</div>'; }
      };
      preview();
    }
    function preview() {
      var el = $('fxP'); if (!el) return;
      if (!St.expr.trim()) { el.innerHTML = '<div class="ch-say">' + esc(T('Write a formula with column names in [brackets], e.g. ROUND([Basic] * 55 / 100).', 'कॉलम नाम [कोष्ठक] में लिखें, जैसे ROUND([मूल_वेतन] * 55 / 100)।')) + '</div>'; return; }
      try {
        var pv = FX.preview(St.expr, H, R, 6, H2);
        el.innerHTML = '<table class="ch-tbl"><tr>' + pv.cols.map(function (c) { return '<th>' + esc(H2[c]) + '</th>'; }).join('') + '<th>→ ' + esc(St.name || T('Result', 'परिणाम')) + '</th></tr>' +
          pv.rows.map(function (r) { return '<tr>' + r.vals.map(function (v) { return '<td>' + esc(v) + '</td>'; }).join('') + '<td><b>' + esc(r.out) + '</b></td></tr>'; }).join('') + '</table>';
      } catch (e) { el.innerHTML = '<div class="big-err">' + esc(e.message) + '</div>'; }
    }
    draw();
  };
  var CSS = '.fx-tabs{display:flex;flex-wrap:wrap;gap:4px;margin:8px 0}.fx-tab{border:1px solid var(--border,#cbd5e1);background:var(--card-bg,#fff);color:inherit;border-radius:16px;padding:4px 11px;cursor:pointer;font-size:12.5px}.fx-tab.on{background:#6d5bd0;color:#fff;border-color:#6d5bd0}' +
    '.fx-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:6px;max-height:34vh;overflow:auto;padding:2px}.fx-card{display:flex;flex-direction:column;gap:2px;text-align:left;border:1px solid var(--border,#e2e8f0);background:var(--card-bg,#fff);color:inherit;border-radius:10px;padding:8px 10px;cursor:pointer}' +
    '.fx-card b{font-size:13px}.fx-card span{font-size:12px;color:var(--text-secondary,#475569)}.fx-card i{font-size:11.5px;color:#0f766e;font-style:normal}.fx-card.off{opacity:.55}.fx-card.off i{color:#b45309}.fx-card.on{border-color:#6d5bd0;box-shadow:0 0 0 2px rgba(109,91,208,.25)}' +
    '.fx-ed{margin-top:10px;border-top:1px dashed var(--border,#e2e8f0);padding-top:10px;display:flex;flex-direction:column;gap:8px}.fx-row{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:8px;align-items:end}' +
    '.fx-chips{display:flex;flex-wrap:wrap;gap:4px;max-height:70px;overflow:auto}.fx-chip{border:1px solid #c7bff0;background:#f4f2ff;color:#3b2f91;border-radius:7px;padding:2px 7px;cursor:pointer;font-size:12px}.fx-chip.fn{border-color:#a7f3d0;background:#ecfdf5;color:#065f46}.fx-live{font-size:12.5px;display:flex;gap:6px;align-items:center}';
  function css() { if (!$('fxCss')) { var st = document.createElement('style'); st.id = 'fxCss'; st.textContent = CSS; document.head.appendChild(st); } }
  var open0 = STL.openFormulas; STL.openFormulas = function (p) { css(); return open0(p); };
  if (STL.actions) STL.actions.push({ en: 'Ready formulas (DA, HRA, net pay, age, retirement, %, pass/fail …)', hi: 'तैयार सूत्र (महंगाई भत्ता, HRA, शुद्ध वेतन, आयु, सेवानिवृत्ति, %, परिणाम …)', kw: 'formula sutra ready template da hra gross net pay salary age retirement service pending days percentage pass fail division gst rank running total round', run: function () { STL.openFormulas(); }, group: 'Columns' });
  // a button in the Formulas panel
  function button() {
    var p = $('formulas-panel'); if (!p || $('fxOpenBtn')) return;
    var b = document.createElement('button'); b.id = 'fxOpenBtn'; b.type = 'button'; b.className = 'tb-btn primary'; b.style.cssText = 'margin:8px 0;width:100%';
    b.innerHTML = '🧮 ' + T('Ready office formulas — DA, HRA, net pay, age, retirement …', 'तैयार सूत्र — महंगाई भत्ता, HRA, शुद्ध वेतन, आयु, सेवानिवृत्ति …'); b.onclick = function () { STL.openFormulas(); };
    p.insertBefore(b, p.children[1] || null);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', button); else button();
})(typeof window !== 'undefined' ? window : globalThis);
