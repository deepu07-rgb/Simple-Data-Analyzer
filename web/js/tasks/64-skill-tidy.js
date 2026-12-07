/*
 * “Tidy my data”: finds what is untidy in the open table, shows each fix with before → after examples, and changes ONLY what the person ticks (one Undo takes it all back).
 *   spaces        extra, leading, trailing or invisible spaces                       “ Jaipur ” → “Jaipur”                      ticked
 *   blank markers N/A, -, ?, nan, null, nil, “not available” → an empty cell          ticked for N/A, -, ? …; “nil / none / unknown” only in number and date columns
 *   numbers       “₹ 12,000”, “12000/-”, “(500)” → 12000, 12000, -500                 ticked (not for ID / phone / code columns)
 *   dates         3/4/21, 03-04-2021, 3 Apr 2021 → the way most of the column is written   ticked; cells that cannot be read are left alone and listed
 *   variants      the same thing written differently (rules: 58-skill-clean.js; the local AI model adds spelling slips, abbreviations, Hindi/Hinglish twins)   rules’ safe groups ticked, the AI’s never
 *   blanks        empty cells: leave (default), copy the cell above (merged-cell look), “Not available”, the most common value, the median, zero      only on request
 *   rows          completely empty rows (ticked) and exact duplicate rows (not ticked)
 * The model sees only the distinct values of a few text columns with their counts, and may only pair values that are really in that column; it never writes a value of its own.
 * Every change is counted by the app; nothing happens until the person taps “Tidy the ticked fixes”.
 */
(function (root) {
  'use strict';
  var STL = root.STL, C = STL && STL.chat, U = STL && STL.ui, S = STL && STL.skills; if (!STL || !C || !U || !S) return;
  var T = U.T, esc = U.esc, AG = STL.agent, CL = STL.clean, TD = STL.tidy = {};

  var IDHEAD = /(^|[^a-z])(id|code|pan|aadhaa?r|uan|pf|a\/c|account|mobile|phone|contact|ifsc|pin|zip|roll|ref|reg|sr|serial|sl)([^a-z]|$)|कोड|आईडी|पैन|आधार|खाता|मोबाइल|फोन|क्रमांक|पिन/i;
  function legacyOf(ctx) { return ctx.legacyCols || (ctx.legacy && ctx.legacy.cols) || []; }
  TD.legacyOf = legacyOf;
  function blank(v) { return v === null || v === undefined || String(v).trim() === ''; }
  function ascii(s) { return String(s).replace(/[०-९]/g, function (d) { return '०१२३४५६७८९'.indexOf(d); }); }
  function str(v) { return v === null || v === undefined ? '' : String(v); }
  function plain(n) { return Number(n).toLocaleString('en-IN'); }
  function short(s, n) { s = String(s); return s.length > (n || 28) ? s.slice(0, (n || 28) - 1) + '…' : s; }
  function show(s) { return '“' + short(String(s).replace(/\n/g, '↵'), 30) + '”'; }

  // ------------------------------------------------------------------ small readers (pure)
  TD.spaces = function (v) { return str(v).replace(/[\u200b-\u200d\ufeff]/g, '').replace(/[ \t\u00a0\u3000]+/g, ' ').replace(/ ?\n ?/g, '\n').trim(); };
  var SAFE_TOK = /^(?:n\/?a|n\.a\.?|#n\/?a|nan|null|-+|[—–]+|\?+|\.+|x{2,})$/i;
  var CHECK_TOK = /^(?:nil|none|unknown|not\s+(?:available|applicable|known|given)|लागू\s+नहीं|उपलब्ध\s+नहीं|ज्ञात\s+नहीं)$/i;
  TD.blankKind = function (v) { var s = str(v).trim(); if (!s || s.length > 24) return null; return SAFE_TOK.test(s) ? 'safe' : CHECK_TOK.test(s) ? 'check' : null; };
  var GROUPED = /^\d{1,3}(?:,\d{2})*,\d{3}(?:\.\d+)?$|^\d{1,3}(?:,\d{3})+(?:\.\d+)?$/;
  // a number written as text → the plain number as text ("₹ 1,20,000/-" → "120000", "(500)" → "-500"); null when it is not clearly a number
  TD.num = function (v) {
    var s = ascii(str(v)).replace(/\s+/g, ' ').trim(), neg = false, m; if (!s) return null;
    if ((m = /^\((.+)\)$/.exec(s))) { neg = true; s = m[1].trim(); }
    s = s.replace(/^(?:rs\.?|inr|₹)\s*/i, '').replace(/\s*(?:\/-|\/=|rs\.?|inr|₹|only)$/i, '').trim();
    if (s.charAt(0) === '-' || s.charAt(0) === '−') { neg = !neg; s = s.slice(1).trim(); } else if (s.charAt(0) === '+') s = s.slice(1).trim();
    s = s.replace(/^(?:rs\.?|inr|₹)\s*/i, '');
    if (/\s/.test(s)) return null;
    if (s.indexOf(',') >= 0) { if (!GROUPED.test(s)) return null; s = s.replace(/,/g, ''); }
    if (!/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(s) || s.replace('.', '').length > 15) return null;
    if (s.charAt(0) === '.') s = '0' + s;
    return (neg && Number(s) !== 0 ? '-' : '') + s;
  };
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], MONNUM = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
  var MONRE = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
  var R_NUM = /^(\d{1,2})([\/\-.])(\d{1,2})\2(\d{4}|\d{2})$/, R_YMD = /^(\d{4})([\/\-.])(\d{1,2})\2(\d{1,2})$/;
  var R_DMON = new RegExp('^(\\d{1,2})(?:st|nd|rd|th)?([ \\-/.]*)' + MONRE + '([ \\-/.,]*)(\\d{4}|\\d{2})$', 'i');
  var R_MOND = new RegExp('^' + MONRE + '\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4})$', 'i');
  function fixYear(y, len) { if (len === 4) return y; var now = new Date().getFullYear() % 100; return y > now ? 1900 + y : 2000 + y; }
  function dim(m, y) { return [31, (y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0)) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1]; }
  // → null (not a date) | { fam, ... }; for the numeric 3/4/21 form the day and month are decided by the column (see analyse)
  TD.parseDate = function (v) {
    var s = ascii(str(v)).trim(), m; if (!s || s.length > 24) return null;
    if ((m = R_NUM.exec(s))) return { fam: 'num', a: +m[1], b: +m[3], y: fixYear(+m[4], m[4].length), yl: m[4].length, sep: m[2], pad: m[1].length === 2 && m[3].length === 2 ? 1 : 0 };
    if ((m = R_YMD.exec(s))) return { fam: 'ymd', d: +m[4], m: +m[3], y: +m[1], yl: 4, sep: m[2], pad: m[3].length === 2 && m[4].length === 2 ? 1 : 0 };
    if ((m = R_DMON.exec(s))) return { fam: 'dmon', d: +m[1], m: MONNUM[m[3].slice(0, 3).toLowerCase()], y: fixYear(+m[5], m[5].length), yl: m[5].length, sep: m[2] + '|' + m[4], pad: m[1].length === 2 ? 1 : 0 };
    if ((m = R_MOND.exec(s))) return { fam: 'mond', d: +m[2], m: MONNUM[m[1].slice(0, 3).toLowerCase()], y: +m[3], yl: 4, sep: '', pad: 0 };
    return null;
  };
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function dateKey(p) { return [p.fam, p.ord || '', p.sep, p.yl, p.pad].join('~'); }
  function dateOut(key, d, m, y) {
    var k = key.split('~'), fam = k[0], ord = k[1], sep = k[2], yl = +k[3], pd = k[4] === '1', yy = yl === 2 ? String(y).slice(-2) : String(y), dd = pd ? pad2(d) : String(d), mm = pd ? pad2(m) : String(m);
    if (fam === 'num') return (ord === 'md' ? mm : dd) + sep + (ord === 'md' ? dd : mm) + sep + yy;
    if (fam === 'ymd') return y + sep + mm + sep + dd;
    if (fam === 'dmon') { var sp = sep.split('|'); return dd + sp[0] + MONTHS[m - 1] + sp[1] + yy; }
    return MONTHS[m - 1] + ' ' + d + ', ' + y;
  }
  // one column of cell texts → how its dates are written: { keys: {key: n}, dominant, items: [{ i, key, d, m, y, ok }], unclear, impossible, share }
  TD.analyseDates = function (cells) {
    var parsed = [], a12 = 0, b12 = 0, nonblank = 0;
    cells.forEach(function (v, i) { if (blank(v)) return; nonblank++; var p = TD.parseDate(v); if (p) { p.i = i; parsed.push(p); if (p.fam === 'num') { if (p.a > 12) a12++; if (p.b > 12) b12++; } } });
    var colOrd = b12 > 0 && a12 === 0 ? 'md' : (a12 > 0 && b12 === 0) || (a12 === 0 && b12 === 0) ? 'dm' : null, keys = {}, items = [], unclear = [], impossible = [];
    parsed.forEach(function (p) {
      if (p.fam === 'num') { p.ord = p.a > 12 ? 'dm' : p.b > 12 ? 'md' : colOrd; if (!p.ord) { unclear.push(p.i); return; } p.d = p.ord === 'dm' ? p.a : p.b; p.m = p.ord === 'dm' ? p.b : p.a; }
      if (!p.m || p.m < 1 || p.m > 12 || p.d < 1 || p.d > dim(p.m, p.y)) { impossible.push(p.i); return; }
      p.key = dateKey(p); keys[p.key] = (keys[p.key] || 0) + 1; items.push(p);
    });
    var dom = null; Object.keys(keys).forEach(function (k) { if (dom === null || keys[k] > keys[dom]) dom = k; });
    return { keys: keys, dominant: dom, items: items, unclear: unclear, impossible: impossible, share: nonblank ? parsed.length / nonblank : 0, nonblank: nonblank };
  };
  TD.dateExample = function (key) { return dateOut(key, 5, 3, 2024); };

  // ------------------------------------------------------------------ what is untidy (pure): returns proposals
  // ctx = { H, R, cat, legacyCols }.  A proposal: { id, op, col, tick, source, count, ex: [[from, to]], cells: [{ r, v }] | null, … }
  var PRI = { space: 1, blank: 2, aiblank: 2, number: 3, date: 3, map: 4, aimap: 4 };
  TD.analyse = function (ctx, opts) {
    opts = opts || {}; var H = ctx.H, R = ctx.R, out = [], skip = {}, nid = 0; legacyOf(ctx).forEach(function (c) { skip[c] = 1; });
    function add(p) { p.id = 'td' + (nid++); out.push(p); return p; }
    var cols = []; for (var c = 0; c < H.length; c++) if (!skip[c] && (opts.col === undefined || opts.col < 0 || opts.col === c)) cols.push(c);
    cols.forEach(function (c) {
      var name = String(H[c]), cells = new Array(R.length), n = 0, i;
      for (i = 0; i < R.length; i++) { cells[i] = R[i][c]; if (!blank(cells[i])) n++; }
      if (!n) return;
      // spaces
      var sp = []; for (i = 0; i < R.length; i++) { if (blank(cells[i])) { if (str(cells[i]) !== '') sp.push({ r: i, v: '' }); continue; } var t = TD.spaces(cells[i]); if (t !== str(cells[i])) sp.push({ r: i, v: t }); }
      if (sp.length) add({ op: 'space', col: c, tick: true, source: 'rules', count: sp.length, cells: sp, ex: sp.slice(0, 3).map(function (x) { return [str(cells[x.r]), x.v]; }) });
      // numbers and dates are read on the text with spaces already fixed
      var clean = new Array(R.length); for (i = 0; i < R.length; i++) clean[i] = blank(cells[i]) ? '' : TD.spaces(cells[i]);
      var nums = [], numOk = 0, zeroLead = false; for (i = 0; i < R.length; i++) { if (clean[i] === '') continue; var x = TD.num(clean[i]); if (x !== null) { numOk++; if (/^0\d/.test(x)) zeroLead = true; nums.push({ r: i, x: x }); } }
      var da = TD.analyseDates(clean), isDate = da.share >= 0.6 && da.items.length >= 3, isNum = !isDate && numOk >= 0.7 * n && numOk >= 2;
      // blank markers
      var bm = {}, bn = 0, tickBm = true; for (i = 0; i < R.length; i++) { if (clean[i] === '') continue; var k = TD.blankKind(clean[i]); if (k) { bm[clean[i]] = (bm[clean[i]] || 0) + 1; bn++; if (k === 'check' && !isNum && !isDate) tickBm = false; } }
      if (bn && bn < n) {
        var bc = []; for (i = 0; i < R.length; i++) if (clean[i] !== '' && TD.blankKind(clean[i])) bc.push({ r: i, v: '' });
        add({ op: 'blank', col: c, tick: tickBm, source: 'rules', count: bc.length, cells: bc, ex: Object.keys(bm).slice(0, 4).map(function (t) { return [t + ' (' + bm[t] + ')', T('empty', 'खाली')]; }) });
      }
      // numbers stored as text
      if (isNum && !IDHEAD.test(name) && !zeroLead) {
        var chg = [], bad = 0; nums.forEach(function (o) { if (o.x !== str(cells[o.r])) chg.push({ r: o.r, v: o.x }); }); for (i = 0; i < R.length; i++) if (clean[i] !== '' && TD.num(clean[i]) === null && !TD.blankKind(clean[i])) bad++;
        if (chg.length) add({ op: 'number', col: c, tick: true, source: 'rules', count: chg.length, cells: chg, left: bad, ex: chg.slice(0, 3).map(function (o) { return [str(cells[o.r]), o.v]; }) });
      }
      // dates written in more than one way
      if (isDate && da.dominant) {
        var dc = [], dom = da.dominant; da.items.forEach(function (p) { if (p.key !== dom) dc.push({ r: p.i, v: dateOut(dom, p.d, p.m, p.y) }); });
        if (dc.length) add({ op: 'date', col: c, tick: true, source: 'rules', count: dc.length, cells: dc, target: TD.dateExample(dom), left: da.unclear.length + da.impossible.length, leftRows: da.unclear.concat(da.impossible).slice(0, 5), ex: dc.slice(0, 3).map(function (o) { return [str(cells[o.r]), o.v]; }) });
      }
    });
    // the same thing written differently (rules)
    if (CL && !opts.noVariants) {
      var catCols = (ctx.cat || []).filter(function (cc) { return !skip[cc.i] && !cc.numeric && !cc.date && cc.p && cc.p.distinct >= 2 && cc.p.distinct <= 400 && (opts.col === undefined || opts.col < 0 || opts.col === cc.i); }), secs = [];
      catCols.forEach(function (cc) { var g = CL.groups(TD.values(R, cc.i, true)); if (g.length) secs.push({ col: cc.i, groups: g.slice(0, 30), cells: g.reduce(function (s, x) { return s + x.cells; }, 0) }); });
      secs.sort(function (a, b) { return b.cells - a.cells; }); secs.slice(0, 8).forEach(function (sec) { sec.groups.forEach(function (g) { add({ op: 'map', col: sec.col, tick: !!CL.SAFE[g.type], source: 'rules', type: g.type, members: g.members.map(function (m) { return m.v; }), counts: g.members.map(function (m) { return m.n; }), canon: g.canon, count: g.cells }); }); });
    }
    return out;
  };
  TD.values = function (R, ci, trimmed) { var c = {}; R.forEach(function (r) { var v = r[ci]; if (v === null || v === undefined) return; v = String(v); if (v.trim() === '') return; if (trimmed) v = TD.spaces(v); c[v] = (c[v] || 0) + 1; }); return Object.keys(c).map(function (k) { return { v: k, n: c[k] }; }); };

  // empty cells worth a decision: { col, blanks, kind: 'number'|'text', pattern: 'merged'|'', median, mode }
  TD.blanks = function (ctx, opts) {
    opts = opts || {}; var H = ctx.H, R = ctx.R, out = [], skip = {}; legacyOf(ctx).forEach(function (c) { skip[c] = 1; });
    for (var c = 0; c < H.length; c++) {
      if (skip[c] || (opts.col !== undefined && opts.col >= 0 && opts.col !== c)) continue;
      var vals = [], bl = [], i; for (i = 0; i < R.length; i++) { var v = R[i][c], t = blank(v) || TD.blankKind(v) === 'safe' ? '' : TD.spaces(v); if (t === '') bl.push(i); else vals.push(t); }
      if (!bl.length || !vals.length) continue;
      var nums = vals.map(TD.num).filter(function (x) { return x !== null; }), isNum = nums.length >= 0.8 * vals.length, cnt = {}, top = null;
      vals.forEach(function (t) { cnt[t] = (cnt[t] || 0) + 1; if (top === null || cnt[t] > cnt[top]) top = t; });
      var distinct = Object.keys(cnt).length, runs = 0, prev = false; bl.forEach(function (r, k) { if (k === 0 || bl[k - 1] !== r - 1) runs++; });
      var firstFilled = !blank(R[0][c]) && TD.blankKind(R[0][c]) !== 'safe', merged = !isNum && firstFilled && distinct <= 60 && runs >= 3 && bl.length / runs >= 1.8;
      if (bl.length > 0.6 * R.length && !merged) continue;       // mostly empty: not worth a decision (a group name written once for many rows is the exception)
      var med = null; if (isNum) { var xs = nums.map(Number).sort(function (a, b) { return a - b; }), m = xs.length >> 1; med = xs.length % 2 ? xs[m] : (xs[m - 1] + xs[m]) / 2; }
      out.push({ col: c, name: String(H[c]), blanks: bl.length, kind: isNum ? 'number' : 'text', merged: merged, median: med, mode: !isNum && distinct <= 60 ? top : null, rows: bl });
    }
    return out;
  };
  // rows that are completely empty, and rows that repeat an earlier one exactly
  TD.rowsOf = function (ctx, cur) {
    var R = ctx.R, empty = [], dup = [], seen = {}; cur = cur || function (r, c) { return R[r][c]; };
    for (var r = 0; r < R.length; r++) {
      var key = [], any = false; for (var c = 0; c < R[r].length; c++) { var v = cur(r, c); if (!blank(v)) { any = true; key.push(TD.spaces(v).toLowerCase()); } else key.push(''); }
      if (!any) { empty.push(r); continue; }
      var k = key.join('\u0001'); if (R[r].length > 1 && key.filter(function (x) { return x !== ''; }).length >= 2) { if (seen[k] !== undefined) dup.push(r); else seen[k] = r; }
    }
    return { empty: empty, dup: dup };
  };

  // ------------------------------------------------------------------ putting the ticked fixes together (pure)
  // sel = { on: { id: true }, to: { id: 'value' }, fill: { col: 'leave'|'down'|'label'|'mode'|'median'|'zero' }, empty: bool, dupes: bool, label: 'Not available' }
  TD.collect = function (ctx, props, sel, blanks) {
    var R = ctx.R, work = {}, i;
    function cur(r, c) { var k = r + ':' + c; return Object.prototype.hasOwnProperty.call(work, k) ? work[k] : R[r][c]; }
    var ordered = props.filter(function (p) { return sel.on[p.id]; }).sort(function (a, b) { return PRI[a.op] - PRI[b.op]; });
    ordered.forEach(function (p) {
      if (p.cells) { p.cells.forEach(function (x) { work[x.r + ':' + p.col] = x.v; }); return; }
      var to = (sel.to && sel.to[p.id]) || p.canon, set = {}; p.members.forEach(function (m) { set[m] = 1; set[TD.spaces(m)] = 1; });
      for (var r = 0; r < R.length; r++) { var v = cur(r, p.col); if (blank(v)) continue; var s = String(v); if ((set[s] || set[TD.spaces(s)]) && s !== to) work[r + ':' + p.col] = to; }
    });
    var dead = {}, keep = null, removed = 0;
    if (sel.empty || sel.dupes) { var ro = TD.rowsOf(ctx, cur); if (sel.empty) ro.empty.forEach(function (r) { dead[r] = 1; }); if (sel.dupes) ro.dup.forEach(function (r) { dead[r] = 1; }); }
    removed = Object.keys(dead).length;
    if (removed) { keep = []; for (i = 0; i < R.length; i++) if (!dead[i]) keep.push(i); }
    (blanks || []).forEach(function (b) {
      var how = sel.fill && sel.fill[b.col]; if (!how || how === 'leave') return; var last = null;
      for (var r = 0; r < R.length; r++) {
        if (dead[r]) continue; var v = cur(r, b.col); if (!blank(v)) { last = v; continue; }
        var nv = how === 'down' ? last : how === 'label' ? (sel.label || 'Not available') : how === 'mode' ? b.mode : how === 'median' ? (b.median === null ? null : String(b.median)) : how === 'zero' ? '0' : null;
        if (nv !== null && nv !== undefined && str(nv) !== '') work[r + ':' + b.col] = nv;
      }
    });
    var changes = []; Object.keys(work).forEach(function (k) { var p = k.split(':'), r = +p[0], c = +p[1]; if (dead[r]) return; if (str(work[k]) !== str(R[r][c])) changes.push({ r: r, c: c, v: work[k] }); });
    return { changes: changes, keep: keep, removed: removed };
  };

  // ------------------------------------------------------------------ the sentence
  var WHOLE = /\b(tidy|clean(?:se)?|fix|repair|sort\s*out|neaten|polish|prepare|prep)\b[^.]{0,40}\b(data|file|sheet|table|spreadsheet|records?|everything|formatting|format|mess)\b|\b(?:fix|handle|fill|find|show|check|treat|remove|deal\s+with)\b[^.]{0,30}\b(?:missing|blank|empty)\s+(?:values?|cells?|data|entries|fields|spaces?)\b|\bmissing\s+(?:values?|data)\b|\bmessy\b|\buntidy\b|\bbadly\s+formatted\b|\bformatting\s+(?:is\s+)?(?:wrong|bad|messy|inconsistent|not\s+(?:right|perfect|proper))|\bmake\s+(?:this|the|my)\s+(?:data|file|sheet|table)\s+(?:neat|clean|tidy|proper|ready)|\bdata\s+(?:cleaning|cleanup|clean-up|cleansing)\b|\bsmart\s+(?:clean|tidy)\b|\bnumbers?\s+(?:stored\s+)?as\s+text|\bdates?\s+(?:in\s+)?(?:different|mixed|wrong|various)\s+formats?|\b(?:data|file|sheet)\s+(?:saaf|theek|sahi)\s+kar|\b(?:saaf|theek|sahi)\s+kar(?:o|na|dijiye|do)?\b[^.]{0,20}\b(?:data|file|sheet)\b|\bkhali\s+(?:cells?|jagah|khane|sell)|\bdata\s+(?:ganda|kharab|gadbad)|डेटा\s+(?:साफ़|साफ|ठीक|सही)|फ़ाइल\s+(?:साफ़|ठीक)|खाली\s+(?:सेल|खाने|जगह)|अधूरा\s+डेटा|गंदा\s+डेटा|\btidy\s+up\b/i;
  var NOT = /\bdash\s?board|\bchart|\bgraph|\bhow\s+many|\bcount\b|\bcodes?\b[^.]{0,20}\bcol(?:umn)?\.?\s+[A-Za-z]{1,2}\b|\bvariant|\bmerge\b|\bunique\b|\bduplicate\s+(?:ids?|codes?)\b/i;
  TD.wants = function (q) { var s = String(q || ''); return WHOLE.test(s) && !NOT.test(s) && !/\b(?:files?|sheets?)\b[^.]{0,30}\b(?:together|into one|merge)/i.test(s); };

  // ------------------------------------------------------------------ the card
  function opName(op) { return { space: T('Extra spaces', 'फालतू खाली जगह'), blank: T('Markers that mean “no data”', '“डेटा नहीं” के चिह्न'), number: T('Numbers written as text', 'टेक्स्ट में लिखी संख्याएँ'), date: T('Dates written in different ways', 'अलग-अलग तरह लिखी तारीख़ें'), map: T('The same thing written differently', 'एक ही चीज़ अलग-अलग लिखी') }[op]; }
  function mapType(t) { return { same: T('same, written differently', 'वही, अलग तरह लिखा'), code: T('has a code in brackets — check', 'कोष्ठक में कोड — जाँचें'), script: T('English and Hindi', 'अंग्रेज़ी और हिंदी'), suffix: T('may be a different thing — check', 'अलग चीज़ हो सकती है — जाँचें'), spelling: T('one letter different', 'एक अक्षर अलग'), ai: T('suggested by the AI model — check', 'AI मॉडल का सुझाव — जाँचें') }[t]; }
  function colLabel(ctx, c) { return T('Column ' + S.letter(c) + ' “' + ctx.H[c] + '”', 'कॉलम ' + S.letter(c) + ' “' + ctx.H[c] + '”'); }
  function exHtml(ex) { return ex && ex.length ? '<div class="td-ex">' + ex.map(function (e) { return esc(show(e[0])) + ' → ' + esc(show(e[1])); }).join(' · ') + '</div>' : ''; }

  function propRow(ctx, p) {
    if (p.op === 'map') {
      var opts = p.members.slice(); if (opts.indexOf(p.canon) < 0) opts.push(p.canon);
      return '<div class="td-r"><label><input type="checkbox" data-td-id="' + p.id + '"' + (p.tick ? ' checked' : '') + '> ' + (p.source === 'ai' ? '🤖 ' : '') + p.members.map(function (m, k) { return esc(show(m)) + (p.counts ? ' <span class="td-t">(' + plain(p.counts[k]) + ')</span>' : ''); }).join(' · ') + '</label>' +
        '<div>→ <select data-td-to="' + p.id + '">' + opts.map(function (m) { return '<option value="' + esc(m) + '"' + (m === p.canon ? ' selected' : '') + '>' + esc(m) + '</option>'; }).join('') + '</select> <span class="td-t">' + esc(mapType(p.source === 'ai' ? 'ai' : p.type) || '') + (p.count ? ' · ' + esc(T(plain(p.count) + ' cells', plain(p.count) + ' सेल')) : '') + '</span></div></div>';
    }
    var lead = p.op === 'space' ? T('Remove extra spaces', 'फालतू जगह हटाएँ') : p.op === 'blank' ? T('Make these empty', 'इन्हें खाली करें') : p.op === 'number' ? T('Write as plain numbers', 'सादी संख्या लिखें') : T('Write all as ' + p.target, 'सब ' + p.target + ' जैसे लिखें');
    var extra = p.op === 'number' && p.left ? T(' · ' + p.left + ' cell(s) that are not numbers stay as they are', ' · ' + p.left + ' सेल जो संख्या नहीं हैं वैसी ही रहेंगी') : p.op === 'date' && p.left ? T(' · ' + p.left + ' cell(s) are not real or clear dates (e.g. 31/02, or 03/04 with no way to tell day from month) and stay as they are', ' · ' + p.left + ' सेल असली/स्पष्ट तारीख़ नहीं हैं और वैसी ही रहेंगी') : '';
    return '<div class="td-r"><label><input type="checkbox" data-td-id="' + p.id + '"' + (p.tick ? ' checked' : '') + '> <b>' + esc(colLabel(ctx, p.col)) + '</b>: ' + esc(lead) + ' <span class="td-t">(' + esc(T(plain(p.count) + ' cells', plain(p.count) + ' सेल')) + ')</span></label>' + exHtml(p.ex) + (extra ? '<div class="td-t">' + esc(extra.replace(/^ · /, '')) + '</div>' : '') + '</div>';
  }
  function fillRow(ctx, b) {
    var o = [['leave', T('Leave empty (recommended)', 'खाली रहने दें (सुझाव)')], ['down', T('Copy the cell above', 'ऊपर वाली सेल की नकल')]];
    if (b.kind === 'text') o.push(['label', T('Write “Not available”', '“उपलब्ध नहीं” लिखें')]); if (b.mode !== null) o.push(['mode', T('Most common value: ' + short(b.mode, 20), 'सबसे आम मान: ' + short(b.mode, 20))]);
    if (b.kind === 'number') { if (b.median !== null) o.push(['median', T('Median: ' + plain(Math.round(b.median * 100) / 100) + ' (a guess)', 'माध्यिका: ' + plain(Math.round(b.median * 100) / 100) + ' (अनुमान)')]); o.push(['zero', T('Zero', 'शून्य')]); }
    var dflt = b.merged ? 'down' : 'leave';
    return '<div class="td-r"><div><b>' + esc(colLabel(ctx, b.col)) + '</b>: ' + esc(T(plain(b.blanks) + ' empty cells', plain(b.blanks) + ' खाली सेल')) + (b.merged ? ' <span class="td-t">' + esc(T('— looks like merged cells: the name is written once for a group of rows', '— मर्ज की हुई सेल जैसा: नाम समूह की पहली पंक्ति में ही लिखा है')) + '</span>' : '') + '</div>' +
      '<select data-td-fill="' + b.col + '">' + o.map(function (x) { return '<option value="' + x[0] + '"' + (x[0] === dflt ? ' selected' : '') + '>' + esc(x[1]) + '</option>'; }).join('') + '</select></div>';
  }
  var CSS = '<style>.td-r{border:1px solid var(--border,#e2e8f0);border-radius:8px;padding:6px 8px;margin:5px 0}.td-r label{display:block}.td-t{font-size:11px;opacity:.75}.td-ex{font-size:12px;opacity:.85;margin:2px 0 0 22px;word-break:break-word}.td-r select{max-width:100%}.td-sum{font-weight:600;margin:8px 0}.td-ai{font-size:12px;margin:6px 0}</style>';

  function pickAiColumns(ctx, props) {
    var done = {}; props.forEach(function (p) { if (p.op === 'map') done[p.col] = (done[p.col] || 0) + 1; });
    var names = {}; ctx.H.forEach(function (h) { names[String(h)] = (names[String(h)] || 0) + 1; });
    var skip = {}; legacyOf(ctx).forEach(function (c) { skip[c] = 1; });
    var cand = (ctx.cat || []).filter(function (c) { return !skip[c.i] && !c.numeric && !c.date && c.p && c.p.distinct >= 3 && c.p.distinct <= 300 && names[String(ctx.H[c.i])] === 1 && !IDHEAD.test(String(ctx.H[c.i])); }).map(function (c) {
      var vals = TD.values(ctx.R, c.i, true).sort(function (a, b) { return b.n - a.n; }), rare = vals.filter(function (x) { return x.n <= 2; }).length;
      return { col: c.i, name: String(ctx.H[c.i]), vals: vals.length > 70 ? vals.slice(0, 45).concat(vals.slice(-25)) : vals, score: rare + vals.length / 10 };
    });
    cand.sort(function (a, b) { return b.score - a.score; }); return cand.slice(0, 9);
  }
  function reviewWithAi(card, ctx, props, ui) {
    var cols = pickAiColumns(ctx, props); if (!cols.length) { ui.ai.innerHTML = ''; return; }
    var chunks = []; for (var i = 0; i < cols.length; i += 3) chunks.push(cols.slice(i, i + 3)); var k = 0, found = 0, stopped = false;
    ui.stop.style.display = ''; ui.stop.onclick = function () { stopped = true; };
    function line(t) { ui.ai.textContent = t; }
    function next() {
      if (stopped || k >= chunks.length) { ui.stop.style.display = 'none'; line('🤖 ' + (stopped ? T('AI review stopped. ', 'AI जाँच रोकी गई। ') : T('AI review finished. ', 'AI जाँच पूरी हुई। ')) + (found ? T(found + ' suggestion(s) added below, none ticked.', found + ' सुझाव नीचे जोड़े गए, कोई चुना नहीं।') : T('Nothing more to suggest.', 'और कोई सुझाव नहीं।'))); return Promise.resolve(); }
      var ch = chunks[k++]; line('🤖 ' + T('The local AI model is reading column ' + k + ' of ' + chunks.length + ' groups… (about half a minute each)', 'स्थानीय AI मॉडल समूह ' + k + ' / ' + chunks.length + ' पढ़ रहा है… (हर एक में लगभग आधा मिनट)'));
      return fetch('/api/ai/tidy', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ columns: ch.map(function (c) { return { name: c.name, values: c.vals }; }) }) })
        .then(function (r) { return r.json(); }).then(function (r) {
          if (r.error) throw new Error(r.error);
          var byName = {}; ch.forEach(function (c) { byName[c.name] = c; }); var html = '', newProps = [];
          (r.merges || []).forEach(function (m) {
            var c = byName[m.column]; if (!c) return;
            if (props.some(function (p) { return p.op === 'map' && p.col === c.col && p.members.indexOf(m.from) >= 0 && p.members.indexOf(m.to) >= 0; })) return;      // the rules already found it
            var n = function (v) { var x = c.vals.filter(function (z) { return z.v === v; })[0]; return x ? x.n : 0; };
            var p = { id: 'td' + (900 + props.length), op: 'map', col: c.col, tick: false, source: 'ai', members: [m.from], counts: [n(m.from)], canon: m.to, count: n(m.from) }; props.push(p); newProps.push(p);
          });
          (r.blanks || []).forEach(function (b) {
            var c = byName[b.column]; if (!c || props.some(function (p) { return p.op === 'blank' && p.col === c.col && p.ex.some(function (e) { return e[0].indexOf(b.value + ' (') === 0; }); })) return;
            var cells = []; for (var rr = 0; rr < ctx.R.length; rr++) if (TD.spaces(ctx.R[rr][c.col]) === b.value) cells.push({ r: rr, v: '' });
            if (!cells.length) return; var p = { id: 'td' + (900 + props.length), op: 'aiblank', col: c.col, tick: false, source: 'ai', count: cells.length, cells: cells, ex: [[b.value + ' (' + cells.length + ')', T('empty', 'खाली')]] }; props.push(p); newProps.push(p);
          });
          newProps.forEach(function (p) { html += p.op === 'map' ? propRow(ctx, p) : propRow(ctx, { op: 'blank', id: p.id, col: p.col, tick: false, count: p.count, ex: p.ex }).replace('<b>', '🤖 <b>'); });
          if (html) { ui.aiBox.insertAdjacentHTML('beforeend', html); found += newProps.length; ui.aiHead.style.display = ''; ui.refresh(); }
        }).catch(function (e) { stopped = true; ui.stop.style.display = 'none'; line('🤖 ' + T('The AI review could not run (' + e.message + '). The fixes above are still complete.', 'AI जाँच नहीं चल सकी (' + e.message + ')। ऊपर के सुधार पूरे हैं।')); return 'x'; })
        .then(function (x) { if (x !== 'x') return next(); });
    }
    return next();
  }

  function readSel(card, blanks) {
    var sel = { on: {}, to: {}, fill: {}, empty: false, dupes: false, label: T('Not available', 'उपलब्ध नहीं') };
    Array.prototype.forEach.call(card.querySelectorAll('[data-td-id]'), function (b) { if (b.checked) sel.on[b.getAttribute('data-td-id')] = true; });
    Array.prototype.forEach.call(card.querySelectorAll('[data-td-to]'), function (s) { sel.to[s.getAttribute('data-td-to')] = s.value; });
    Array.prototype.forEach.call(card.querySelectorAll('[data-td-fill]'), function (s) { sel.fill[+s.getAttribute('data-td-fill')] = s.value; });
    var e = card.querySelector('[data-td-empty]'), d = card.querySelector('[data-td-dupes]'); sel.empty = !!(e && e.checked); sel.dupes = !!(d && d.checked); return sel;
  }

  TD.answer = function (q, ctx, r, title) {
    if (ctx.big) return Promise.resolve(void S.card(title, S.say(T('Tidying works on the editor. Use “Work on a copy” first.', 'डेटा साफ़ करना संपादक में चलता है। पहले “प्रति पर काम” करें।'))));
    if (r.col >= ctx.H.length) return Promise.resolve(void S.card(title, S.say(T('This file has no column ' + S.letter(r.col) + '.', 'इस फ़ाइल में कॉलम ' + S.letter(r.col) + ' नहीं है।'))));
    var props = TD.analyse(ctx, { col: r.col }), blanks = TD.blanks(ctx, { col: r.col }), ro = r.col >= 0 ? { empty: [], dup: [] } : TD.rowsOf(ctx), legacy = legacyOf(ctx).length;
    var html = S.head(T('Tidy up the data', 'डेटा साफ़ करें')) + CSS + S.say(T('Each fix shows what it would change. Ticked fixes are the safe ones; the others need your decision. Nothing changes until you tap “Tidy”, and Undo brings every cell back.', 'हर सुधार दिखाता है कि क्या बदलेगा। निशान वाले सुरक्षित हैं; बाक़ी आपके निर्णय के लिए। “साफ़ करें” दबाने तक कुछ नहीं बदलता, और Undo हर सेल लौटा देता है।'));
    if (legacy) html += S.say(T(legacy + ' column(s) in an old Hindi font were left out; fix the font first (“fix the Hindi text”).', legacy + ' पुराने हिंदी फ़ॉन्ट वाले कॉलम छोड़े गए; पहले फ़ॉन्ट ठीक करें।'));
    var none = !props.length && !blanks.length && !ro.empty.length && !ro.dup.length;
    if (none) html += S.head(T('The rules found nothing to fix', 'नियमों को कुछ ठीक करने को नहीं मिला')) + S.say(T('I checked spaces, “N/A”-type markers, numbers written as text, mixed date formats, the same value written differently, empty cells, empty rows and repeated rows.', 'मैंने खाली जगह, “N/A” जैसे चिह्न, टेक्स्ट में लिखी संख्याएँ, अलग-अलग तारीख़ें, एक ही मान की अलग वर्तनी, खाली सेल, खाली और दोहराई पंक्तियाँ जाँचीं।'));
    ['space', 'blank', 'number', 'date'].forEach(function (op) {
      var ps = props.filter(function (p) { return p.op === op; }); if (!ps.length) return;
      html += '<div class="ch-head-line">' + esc(opName(op)) + '</div>' + ps.map(function (p) { return propRow(ctx, p); }).join('');
    });
    var maps = props.filter(function (p) { return p.op === 'map'; });
    if (maps.length) { html += '<div class="ch-head-line">' + esc(opName('map')) + '</div>'; var lastCol = -1; maps.forEach(function (p) { if (p.col !== lastCol) { html += '<div class="td-t" style="margin-top:4px">' + esc(colLabel(ctx, p.col)) + '</div>'; lastCol = p.col; } html += propRow(ctx, p); }); }
    html += '<div data-td-aihead style="display:none"><div class="ch-head-line">🤖 ' + esc(T('Suggested by the local AI model (check each one)', 'स्थानीय AI मॉडल के सुझाव (हर एक जाँचें)')) + '</div><div data-td-aibox></div></div>';
    if (blanks.length) html += '<div class="ch-head-line">' + esc(T('Empty cells — you decide', 'खाली सेल — आप तय करें')) + '</div>' + blanks.slice(0, 12).map(function (b) { return fillRow(ctx, b); }).join('') + (blanks.length > 12 ? S.say(T('(' + (blanks.length - 12) + ' more columns with empty cells are not shown.)', '(खाली सेल वाले ' + (blanks.length - 12) + ' और कॉलम नहीं दिखाए।)')) : '') + S.say(T('The app never makes up a value: it only copies one that is already in the column, or writes the label you chose.', 'ऐप कोई मान खुद नहीं गढ़ता: वह कॉलम में पहले से मौजूद मान की नकल करता है, या आपका चुना लेबल लिखता है।'));
    if (ro.empty.length || ro.dup.length) {
      html += '<div class="ch-head-line">' + esc(T('Rows', 'पंक्तियाँ')) + '</div>';
      if (ro.empty.length) html += '<div class="td-r"><label><input type="checkbox" data-td-empty="1" checked> ' + esc(T('Remove ' + plain(ro.empty.length) + ' completely empty row(s)', plain(ro.empty.length) + ' पूरी तरह खाली पंक्ति हटाएँ')) + '</label></div>';
      if (ro.dup.length) html += '<div class="td-r"><label><input type="checkbox" data-td-dupes="1"> ' + esc(T('Remove ' + plain(ro.dup.length) + ' repeated row(s) (exact copies; the first one stays)', plain(ro.dup.length) + ' दोहराई पंक्ति हटाएँ (हूबहू नकल; पहली रहेगी)')) + '</label></div>';
    }
    html += '<div class="td-sum" data-td-sum></div><div class="td-ai" data-td-ai></div><div class="ch-acts"><button class="tb-btn primary" data-td-go="1">✔ ' + esc(T('Tidy the ticked fixes', 'निशान वाले सुधार करें')) + '</button><button class="tb-btn" data-td-stop="1" style="display:none">' + esc(T('Stop the AI review', 'AI जाँच रोकें')) + '</button></div><div data-td-done></div>';
    var card = S.card(title, html), sum = card.querySelector('[data-td-sum]'), go = card.querySelector('[data-td-go]');
    function refresh() { var s = readSel(card, blanks), out = TD.collect(ctx, props, s, blanks); sum.textContent = T(plain(out.changes.length) + ' cell(s) will change' + (out.removed ? ' and ' + plain(out.removed) + ' row(s) will be removed' : ''), plain(out.changes.length) + ' सेल बदलेंगी' + (out.removed ? ' और ' + plain(out.removed) + ' पंक्ति हटेंगी' : '')); }
    card.addEventListener('change', refresh); refresh();
    go.onclick = function () {
      var s = readSel(card, blanks), out = TD.collect(ctx, props, s, blanks), done = card.querySelector('[data-td-done]');
      if (!out.changes.length && !out.removed) { done.innerHTML = S.say(T('Nothing is ticked, so nothing changed.', 'कुछ चुना नहीं गया, इसलिए कुछ नहीं बदला।')); return; }
      var res, fixes = Object.keys(s.on).length + (s.empty ? 1 : 0) + (s.dupes ? 1 : 0) + Object.keys(s.fill).filter(function (k) { return s.fill[k] !== 'leave'; }).length;
      try { res = AG.setCells(out.changes, T(plain(out.changes.length) + ' cells in ' + fixes + ' fixes' + (out.removed ? ', ' + out.removed + ' rows removed' : ''), plain(out.changes.length) + ' सेल, ' + fixes + ' सुधार' + (out.removed ? ', ' + out.removed + ' पंक्तियाँ हटीं' : '')), out.keep); } catch (e) { done.innerHTML = '<div class="big-err">' + esc(e.message) + '</div>'; return; }
      C.ctx = null; go.disabled = true; Array.prototype.forEach.call(card.querySelectorAll('input,select'), function (x) { x.disabled = true; });
      done.innerHTML = S.ok(T(plain(res.cells) + ' cells changed' + (res.rows ? ' and ' + plain(res.rows) + ' rows removed' : '') + ' in ' + fixes + ' fixes.', plain(res.cells) + ' सेल बदलीं' + (res.rows ? ' और ' + plain(res.rows) + ' पंक्तियाँ हटीं' : '') + ', ' + fixes + ' सुधार।')) + '<button class="tb-btn" data-td-undo="1">↶ ' + esc(T('Undo', 'पूर्ववत')) + '</button>' + S.say(T('Ask “how healthy is my data” to see what is left.', 'बचा हुआ देखने के लिए पूछें “मेरा डेटा कितना ठीक है”।'));
      done.querySelector('[data-td-undo]').onclick = function () { if (typeof undoAction === 'function') undoAction(); C.ctx = null; done.innerHTML = S.say(T('↶ Undone: every cell and row is back as it was.', '↶ पूर्ववत: हर सेल और पंक्ति पहले जैसी है।')); go.disabled = false; Array.prototype.forEach.call(card.querySelectorAll('input,select'), function (x) { x.disabled = false; }); refresh(); };
    };
    C.ai.check().then(function () { if (C.ai.available && r.col < 0) reviewWithAi(card, ctx, props, { ai: card.querySelector('[data-td-ai]'), stop: card.querySelector('[data-td-stop]'), aiBox: card.querySelector('[data-td-aibox]'), aiHead: card.querySelector('[data-td-aihead]'), refresh: refresh }); });
    return Promise.resolve();
  };

  S.add({
    name: 'tidy',
    read: function (q, ctx) {
      var s = String(q || '').trim(); if (!ctx || !ctx.R || !ctx.R.length || !TD.wants(s)) return null;
      var lm = /\bcol(?:umn)?\.?\s+([A-Za-z]{1,2})\b|\bकॉलम\s+([A-Za-z]{1,2})\b/i.exec(s);
      return { col: lm ? S.colIndex(lm[1] || lm[2]) : -1 };
    },
    answer: function (q, ctx, r, title) { return TD.answer(q, ctx, r, title); }
  });
})(typeof window !== 'undefined' ? window : globalThis);
