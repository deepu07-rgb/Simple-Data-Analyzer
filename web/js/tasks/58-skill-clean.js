/*
 * Clean up the codes of a column from the chat: “clean the codes in column F”, “find the variant spellings”, “merge L5-FIXED into L5”.
 * The chat looks at the values of a column (never at numbers), finds the ones that are the same thing written differently and shows them in groups
 * with their counts. Nothing changes until the person ticks what to merge and taps; Undo brings every cell back.
 *   same           capital letters, spaces, hyphens: “Head constable” / “HEAD  CONSTABLE”
 *   code           a code in brackets after the words: “Constable (2055001091001)” / “Constable” — not ticked in advance: two codes may be two different posts
 *   script         the same name in English and Hindi: “Constable-कान्सटेबल” / “Constable” / “कान्सटेबल”
 *   suffix         L5-FIXED / L5, L11c / L11: they MAY be different things (fixed pay is not scale pay), so these are not ticked in advance
 *   spelling       one letter different in a long word with a much rarer twin: “Sub-inspecter” / “Sub-inspector”
 */
(function (root) {
  'use strict';
  var STL = root.STL, C = STL && STL.chat, U = STL && STL.ui, S = STL && STL.skills; if (!STL || !C || !U || !S) return;
  var T = U.T, esc = U.esc, AG = STL.agent;
  var CL = STL.clean = {};

  var DEVA = /[ऀ-ॿ]/, ASCIIW = /[A-Za-z]/;
  function codeless(v) { return String(v).replace(/\s*\((?:[\d\s./-]{3,})\)\s*$/, '').replace(/\s*\[[\d\s./-]{3,}\]\s*$/, '').trim(); }
  function nk(v) { return codeless(v).toLowerCase().replace(/[‐-―_\-\s]+/g, ' ').replace(/[^a-z0-9ऀ-ॿ ]+/g, '').replace(/\s+/g, ' ').trim(); }
  function scriptParts(v) {                    // “Constable-कान्सटेबल” → { en: 'constable', hi: 'कान्सटेबल' }
    var s = codeless(v), m = /^(.*?[A-Za-z0-9.][^ऀ-ॿ]*?)\s*[-–/(]\s*([ऀ-ॿ].*?)\)?$/.exec(s) || /^([ऀ-ॿ].*?)\s*[-–/(]\s*([A-Za-z].*?)\)?$/.exec(s);
    if (!m) return null; var a = m[1], b = m[2]; var en = ASCIIW.test(a) && !DEVA.test(a) ? a : b, hi = DEVA.test(a) ? a : b;
    return ASCIIW.test(en) && DEVA.test(hi) ? { en: nk(en), hi: nk(hi) } : null;
  }
  var SUFFIX = /[\s_-]*(fixed|temp(?:orary)?|ad-?hoc|contract(?:ual)?|regular|new|old|nil|other)\s*$/i;
  function baseOf(v) {
    var s = codeless(v), m = SUFFIX.exec(s); if (m && m.index > 0) return s.slice(0, m.index);
    if (/\d[a-z]$/.test(s)) return s.slice(0, -1);
    return null;
  }
  function lev1(a, b) {                        // one insertion, deletion or substitution apart
    if (a === b) return false; var la = a.length, lb = b.length; if (Math.abs(la - lb) > 1) return false;
    var i = 0; while (i < la && i < lb && a[i] === b[i]) i++;
    if (la === lb) return a.slice(i + 1) === b.slice(i + 1);
    return la > lb ? a.slice(i + 1) === b.slice(i) : b.slice(i + 1) === a.slice(i);
  }
  function penalty(v) { var s = String(v), p = 0; if (codeless(s) !== s.trim()) p += 2; if (baseOf(s) !== null) p += 2; if (DEVA.test(s) && ASCIIW.test(s)) p += 1; if (s !== s.trim() || /\s{2}/.test(s)) p += 1; if (s === s.toUpperCase() && ASCIIW.test(s) && s.length > 3) p += 0.5; return p; }

  // vals: [{ v: 'L5', n: 918 }, …]  →  groups of values that are the same thing: [{ type, members: [{v, n}], canon }]
  CL.groups = function (vals) {
    var items = vals.filter(function (x) { return String(x.v).trim() !== ''; }), parent = items.map(function (_, i) { return i; }), why = {};
    function find(i) { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; }
    function union(i, j, type) { var a = find(i), b = find(j); if (a === b) return; parent[b] = a; why[a] = why[a] || {}; why[a][type] = 1; if (why[b]) Object.keys(why[b]).forEach(function (k) { why[a][k] = 1; }); }
    var byKey = {};
    function link(key, i, type) { if (!key) return; if (byKey[key] !== undefined) union(byKey[key], i, type); else byKey[key] = i; }
    items.forEach(function (x, i) {
      var raw = String(x.v), plainSame = nk(raw), noCode = codeless(raw) !== raw.trim();
      link('nk:' + plainSame, i, noCode ? 'code' : 'same');
      var sp = scriptParts(raw);
      if (sp) { link('en:' + sp.en, i, 'script'); link('hi:' + sp.hi, i, 'script'); }
      else if (!DEVA.test(raw) && ASCIIW.test(raw)) link('en:' + plainSame, i, 'script'); else if (DEVA.test(raw) && !ASCIIW.test(raw)) link('hi:' + plainSame, i, 'script');
    });
    // “L5-FIXED” next to “L5” (only when the plain one is really in the column)
    var plainIdx = {}; items.forEach(function (x, i) { plainIdx[nk(x.v)] = i; });
    items.forEach(function (x, i) { var b = baseOf(x.v); if (b === null) return; var j = plainIdx[nk(b)]; if (j !== undefined && j !== i) union(j, i, 'suffix'); });
    // a long word one letter away from a much more common one
    var words = items.map(function (x, i) { return { i: i, k: nk(x.v), n: x.n }; }).filter(function (w) { return w.k.length >= 7 && !/\d/.test(w.k) && !DEVA.test(w.k); });
    words.forEach(function (a) { words.forEach(function (b) { if (a.i !== b.i && a.n * 5 <= b.n && lev1(a.k, b.k)) union(b.i, a.i, 'spelling'); }); });
    var buckets = {}; items.forEach(function (x, i) { var r = find(i); (buckets[r] = buckets[r] || []).push(x); });
    var out = [];
    Object.keys(buckets).forEach(function (r) {
      var ms = buckets[r]; if (ms.length < 2) return;
      var w = why[r] || {}, type = w.suffix ? 'suffix' : w.spelling ? 'spelling' : w.script ? 'script' : w.code ? 'code' : 'same';
      if ((type === 'same' || type === 'script') && ms.some(function (m) { return codeless(m.v) !== String(m.v).trim(); })) type = 'code';      // a code in brackets (a post code, a DDO code) may tell two posts apart: never merged unless the person ticks it
      var canon = ms.slice().sort(function (a, b) { return penalty(a.v) - penalty(b.v) || b.n - a.n; })[0];
      out.push({ type: type, members: ms.slice().sort(function (a, b) { return b.n - a.n; }), canon: canon.v, cells: ms.reduce(function (s, m) { return s + (m.v === canon.v ? 0 : m.n); }, 0) });
    });
    return out.sort(function (a, b) { return b.cells - a.cells; });
  };
  CL.SAFE = { same: 1, code: 0, script: 1, spelling: 0, suffix: 0 };      // ticked in advance

  function columnValues(ctx, ci) {
    var c = {}; ctx.R.forEach(function (r) { var v = r[ci]; if (v === null || v === undefined) return; v = String(v); if (v.trim() === '') return; c[v] = (c[v] || 0) + 1; });
    return Object.keys(c).map(function (k) { return { v: k, n: c[k] }; });
  }
  function candidateColumns(ctx) {
    return ctx.cat.filter(function (c) { return !c.numeric && !c.date && c.p && c.p.distinct >= 2 && c.p.distinct <= 400; }).map(function (c) { return c.i; });
  }

  var CLEANQ = /\b(clean(?:\s*up)?|tidy(?:\s*up)?|unify|standardi[sz]e|normali[sz]e|fix|find|spot|show)\b[^.]{0,50}\b(codes?|values?|spellings?|variants?|labels?|categories|entries|designations?|levels?|names?\s+written\s+differently|same\s+thing)\b|\bvariant\s+(?:spellings?|codes?|values?)\b|\bwritten\s+(?:in\s+)?(?:different|two)\s+(?:ways|spellings)\b|\bkodes?\s+(?:saaf|theek|sahi)\b/i;
  var MERGEQ = /\bmerge\s+["“']?([^"”']+?)["”']?\s+(?:into|with|to|in)\s+["“']?([^"”']+?)["”']?(?:\s+(?:in|of|from)\s+col(?:umn)?\.?\s+([A-Za-z]{1,2}))?\s*[.!]?\s*$/i;

  S.add({
    name: 'clean',
    read: function (q, ctx) {
      var s = String(q || '').trim(); if (!ctx || !ctx.R || !ctx.R.length) return null;
      if (STL.tidy && STL.tidy.wants(s)) return null;                          // “tidy my data” is the bigger skill (64-skill-tidy.js)
      if (/\b(files?|sheets?|tables?|headers?|cells?|rows?|columns?\s+(?:into|together))\b/i.test(s) && !/\bcol(?:umn)?\.?\s+[A-Za-z]{1,2}\b/i.test(s) && !MERGEQ.test(s)) return null;
      var mm = MERGEQ.exec(s);
      if (mm) { var col = mm[3] ? S.colIndex(mm[3]) : -1; return { kind: 'merge', from: mm[1].trim(), to: mm[2].trim(), col: col }; }
      if (!CLEANQ.test(s) || /\bdash\s?board|\bchart|\bgraph|\bhow\s+many|\bcount\b/i.test(s)) return null;
      var lm = /\bcol(?:umn)?\.?\s+([A-Za-z]{1,2})\b/i.exec(s);
      return { kind: 'find', col: lm ? S.colIndex(lm[1]) : -1 };
    },
    answer: function (q, ctx, r, title) {
      if (ctx.big) return Promise.resolve(void S.card(title, S.say(T('Cleaning values works on the editor. Use “Work on a copy” first.', 'मान ठीक करना संपादक में चलता है। पहले “प्रति पर काम” करें।'))));
      var cols = r.col >= 0 ? [r.col] : candidateColumns(ctx);
      if (r.col >= ctx.H.length) return Promise.resolve(void S.card(title, S.say(T('This file has no column ' + S.letter(r.col) + '.', 'इस फ़ाइल में कॉलम ' + S.letter(r.col) + ' नहीं है।'))));
      var sections = [];
      if (r.kind === 'merge') {
        var from = r.from, to = r.to, hits = [];
        (r.col >= 0 ? [r.col] : candidateColumns(ctx)).forEach(function (ci) { var vs = columnValues(ctx, ci), a = vs.filter(function (x) { return nk(x.v) === nk(from); }), b = vs.filter(function (x) { return nk(x.v) === nk(to); }); if (a.length) hits.push({ col: ci, a: a, b: b }); });
        if (!hits.length) return Promise.resolve(void S.card(title, S.say(T('I found no cell with “' + from + '”' + (r.col >= 0 ? ' in column ' + S.letter(r.col) : '') + '.', '“' + from + '” किसी सेल में नहीं मिला।'))));
        hits.sort(function (x, y) { return y.a.reduce(function (s, m) { return s + m.n; }, 0) - x.a.reduce(function (s, m) { return s + m.n; }, 0); });
        var h = hits[0], members = h.a.concat(h.b.filter(function (m) { return !h.a.some(function (z) { return z.v === m.v; }); }));
        sections.push({ col: h.col, groups: [{ type: 'manual', members: members, canon: h.b.length ? h.b[0].v : to, cells: h.a.reduce(function (s, m) { return s + m.n; }, 0), manual: true }] });
      } else {
        cols.forEach(function (ci) { var g = CL.groups(columnValues(ctx, ci)); if (g.length) sections.push({ col: ci, groups: g.slice(0, 40), total: g.length }); });
        sections.sort(function (a, b) { var f = function (x) { return x.groups.reduce(function (s, g) { return s + g.cells; }, 0); }; return f(b) - f(a); });
        sections = sections.slice(0, r.col >= 0 ? 1 : 4);
      }
      if (!sections.length) return Promise.resolve(void S.card(title, S.head(T('No variants found', 'कोई अलग-अलग लिखे मान नहीं मिले')) + S.say(T('Every value in ' + (r.col >= 0 ? 'column ' + S.letter(r.col) : 'the columns I looked at') + ' is written one way. (Capital letters, spaces, hyphens, codes in brackets, English/Hindi twins and one-letter slips were checked.)', 'हर मान एक ही तरह लिखा है। (अक्षरों का आकार, खाली जगह, हाइफ़न, कोष्ठक के कोड, अंग्रेज़ी/हिंदी जोड़े और एक अक्षर की भूल जाँची गईं।)'))));
      var TYPE = { same: T('same, written differently', 'वही, अलग तरह लिखा'), code: T('has a code in brackets — the codes may differ, check', 'कोष्ठक में कोड — कोड अलग हो सकते हैं, जाँचें'), script: T('English and Hindi', 'अंग्रेज़ी और हिंदी'), suffix: T('may be a different thing — check', 'अलग चीज़ हो सकती है — जाँचें'), spelling: T('one letter different', 'एक अक्षर अलग'), manual: T('as you asked', 'आपके कहे अनुसार') };
      var gid = 0, html = S.head(r.kind === 'merge' ? T('Merge these values', 'ये मान मिलाएँ') : T('Values that look like the same thing', 'ऐसे मान जो एक ही चीज़ लगते हैं')) +
        S.say(T('Tick what to merge. In each group the chosen spelling replaces the others; the count is the number of cells that change. Nothing changes until you tap, and Undo brings every cell back.', 'जो मिलाना है उस पर निशान लगाएँ। हर समूह में चुनी वर्तनी बाक़ी की जगह लेगी; गिनती बदलने वाली सेल की है। दबाने तक कुछ नहीं बदलता, Undo सब लौटा देता है।')) +
        '<style>.cc-g{border:1px solid var(--border,#e2e8f0);border-radius:8px;padding:6px 8px;margin:6px 0}.cc-g label{display:block}.cc-g select{max-width:100%}.cc-t{font-size:11px;opacity:.75}</style>';
      sections.forEach(function (sec) {
        html += '<div class="ch-head-line">' + esc(T('Column ' + S.letter(sec.col) + ' “' + ctx.H[sec.col] + '”', 'कॉलम ' + S.letter(sec.col) + ' “' + ctx.H[sec.col] + '”')) + (sec.total > sec.groups.length ? ' <span class="cc-t">' + esc(T('(first ' + sec.groups.length + ' of ' + sec.total + ' groups)', '(' + sec.total + ' में से पहले ' + sec.groups.length + ')')) + '</span>' : '') + '</div>';
        sec.groups.forEach(function (g) {
          var id = 'ccg' + (gid++), on = r.kind === 'merge' || CL.SAFE[g.type] ? ' checked' : '';
          html += '<div class="cc-g"><label><input type="checkbox" data-cc-col="' + sec.col + '" data-cc-id="' + id + '"' + on + '> <b>' + esc(T('Merge', 'मिलाएँ')) + '</b> ' + g.members.map(function (m) { return esc(m.v) + ' <span class="cc-t">(' + S.plain(m.n) + ')</span>'; }).join(' · ') + '</label>' +
            '<div>→ <select data-cc-to="' + id + '">' + g.members.map(function (m) { return '<option value="' + esc(m.v) + '"' + (m.v === g.canon ? ' selected' : '') + '>' + esc(m.v) + '</option>'; }).join('') + (g.manual && !g.members.some(function (m) { return m.v === g.canon; }) ? '<option value="' + esc(g.canon) + '" selected>' + esc(g.canon) + '</option>' : '') + '</select> <span class="cc-t">' + esc(TYPE[g.type] || '') + ' · ' + esc(T(S.plain(g.cells) + ' cells change', S.plain(g.cells) + ' सेल बदलेंगी')) + '</span></div></div>';
          g.id = id; g.col = sec.col;
        });
      });
      html += '<div class="ch-acts"><button class="tb-btn primary" data-cc-go="1">✔ ' + esc(T('Merge the ticked groups', 'निशान वाले समूह मिलाएँ')) + '</button></div><div data-cc-done></div>';
      var card = S.card(title, html), all = []; sections.forEach(function (s) { s.groups.forEach(function (g) { all.push(g); }); });
      card.querySelector('[data-cc-go]').onclick = function () {
        var byCol = {}, n = 0, groups = 0;
        all.forEach(function (g) {
          var cb = card.querySelector('[data-cc-id="' + g.id + '"]'); if (!cb || !cb.checked) return;
          var to = card.querySelector('[data-cc-to="' + g.id + '"]').value; (byCol[g.col] = byCol[g.col] || {}); g.members.forEach(function (m) { if (m.v !== to) { byCol[g.col][m.v] = to; n += m.n; } }); groups++;
        });
        var done = card.querySelector('[data-cc-done]');
        if (!groups) { done.innerHTML = S.say(T('Nothing is ticked.', 'कुछ भी चुना नहीं गया।')); return; }
        var out; try { out = AG.replaceValues(Object.keys(byCol).map(function (c) { return { col: +c, map: byCol[c] }; }), T('Merged ' + groups + ' groups of variant values', groups + ' समूहों के अलग-अलग मान मिलाए')); } catch (e) { done.innerHTML = '<div class="big-err">' + esc(e.message) + '</div>'; return; }
        C.ctx = null; card.querySelector('[data-cc-go]').disabled = true;
        done.innerHTML = S.ok(T(S.plain(out.cells) + ' cells changed in ' + groups + ' groups.', groups + ' समूहों में ' + S.plain(out.cells) + ' सेल बदलीं।')) + '<button class="tb-btn" data-cc-undo="1">↶ ' + esc(T('Undo', 'पूर्ववत')) + '</button>' + S.say(T('Ask again to see the counts after the merge, for example “number of employees by column F”.', 'मिलाने के बाद की गिनती देखने के लिए फिर पूछें।'));
        done.querySelector('[data-cc-undo]').onclick = function () { if (typeof undoAction === 'function') undoAction(); C.ctx = null; done.innerHTML = S.say(T('↶ Undone: every cell is back as it was.', '↶ पूर्ववत: हर सेल पहले जैसी है।')); card.querySelector('[data-cc-go]').disabled = false; };
      };
      return Promise.resolve();
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);
