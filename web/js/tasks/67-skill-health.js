/*
 * “How healthy is my data?”: a score from 0 to 100 and the reasons, all counted from the rows (nothing guessed, nothing changed).
 *   completeness   how many cells are filled (“N/A”, “-” and spaces count as empty)                                   35 %
 *   format         cells that need a format fix: spaces, text numbers, mixed date styles, “no data” markers            25 %
 *   uniformity     the same thing written differently (L5 / L5-FIXED, Jaipur / jaipur …)                                15 %
 *   uniqueness     rows that repeat an earlier row exactly                                                              10 %
 *   validity       rows the audit marks (duplicate IDs, impossible dates, pay far from the others, …)                  15 %
 * Reuses the finders of the tidy skill (64) and the audit skill (60). One tap sends the person on to “tidy my data”.
 */
(function (root) {
  'use strict';
  var STL = root.STL, C = STL && STL.chat, U = STL && STL.ui, S = STL && STL.skills; if (!STL || !C || !U || !S) return;
  var T = U.T, esc = U.esc, TD = STL.tidy, HL = STL.health = {};
  function blank(v) { return v === null || v === undefined || String(v).trim() === ''; }
  function pct(x) { return Math.round(x * 100); }

  // ctx = { H, R, cat, legacyCols } → { score, grade, parts: {completeness, format, uniformity, uniqueness, validity} (0..1), columns: [{ col, name, filled, fixes }], fixes: [{ col, op, count }], rows, cells }
  HL.score = function (ctx) {
    var H = ctx.H, R = ctx.R, rows = R.length, skip = {}; (TD ? TD.legacyOf(ctx) : []).forEach(function (c) { skip[c] = 1; });
    var props = TD ? TD.analyse(ctx) : [], colInfo = [], filledTot = 0, cellTot = 0, nonblank = 0, i, c;
    for (c = 0; c < H.length; c++) {
      if (skip[c]) continue; var f = 0, nb = 0;
      for (i = 0; i < rows; i++) { var v = R[i][c]; if (!blank(v)) { nb++; if (!(TD && TD.blankKind(v) === 'safe')) f++; } }
      filledTot += f; cellTot += rows; nonblank += nb; colInfo.push({ col: c, name: String(H[c]), filled: rows ? f / rows : 1, fixes: 0, nb: nb });
    }
    var touched = {}, variants = 0, byCol = {};
    props.forEach(function (p) {
      if (p.op === 'map') { variants += p.count; byCol[p.col] = (byCol[p.col] || 0) + p.count; return; }
      (p.cells || []).forEach(function (x) { touched[x.r + ':' + p.col] = 1; }); byCol[p.col] = (byCol[p.col] || 0) + p.count;
    });
    colInfo.forEach(function (ci) { ci.fixes = byCol[ci.col] || 0; });
    var fmt = Object.keys(touched).length, ro = TD ? TD.rowsOf(ctx) : { empty: [], dup: [] };
    var bad = {}; try { if (STL.audit) STL.audit.run(H, R).forEach(function (g) { g.items.forEach(function (it) { bad[it.row] = 1; }); }); } catch (e) { /* the audit is an extra */ }
    var parts = {
      completeness: cellTot ? filledTot / cellTot : 1,
      format: nonblank ? Math.max(0, 1 - fmt / nonblank) : 1,
      uniformity: nonblank ? Math.max(0, 1 - variants / nonblank) : 1,
      uniqueness: rows ? Math.max(0, 1 - ro.dup.length / rows) : 1,
      validity: rows ? Math.max(0, 1 - Object.keys(bad).length / rows) : 1
    };
    var score = Math.round(100 * (0.35 * parts.completeness + 0.25 * parts.format + 0.15 * parts.uniformity + 0.10 * parts.uniqueness + 0.15 * parts.validity));
    // an average hides one broken column in a big file (6 % text numbers + 15 % odd dates still averaged 99): one column that is more than 5 % / 20 % to fix or empty caps the score
    var worst = 0; colInfo.forEach(function (ci) { var share = Math.max(ci.nb ? ci.fixes / ci.nb : 0, 1 - ci.filled); if (share > worst) worst = share; });
    if (worst > 0.2) score = Math.min(score, 74); else if (worst > 0.05) score = Math.min(score, 89);
    var grade = score >= 90 ? 'tidy' : score >= 75 ? 'good' : score >= 55 ? 'attention' : 'messy';
    var fixes = props.map(function (p) { return { col: p.col, op: p.op, count: p.count }; }).sort(function (a, b) { return b.count - a.count; });
    return { score: score, grade: grade, parts: parts, columns: colInfo, fixes: fixes, rows: rows, cells: cellTot, emptyRows: ro.empty.length, dupRows: ro.dup.length, auditRows: Object.keys(bad).length };
  };

  var HEALTHQ = /\b(?:data|file|sheet|table)\s+(?:health|quality\s+score|scorecard|report\s+card)\b|\bhealth\s+(?:check|score|of)\b[^.]{0,20}\b(?:data|file|sheet|table)\b|\bhow\s+(?:clean|tidy|good|healthy|messy|bad|neat|complete)\s+(?:is|are)\s+(?:my|the|this|our)?\s*(?:data|file|sheet|table|records)\b|\bquality\s+score\b|\bscorecard\b|\brate\s+(?:my|the|this)\s+(?:data|file)\b|\bdata\s+kitna\s+(?:saaf|theek|sahi|achha|accha)\b|\bkitna\s+(?:saaf|theek)\s+hai\b[^.]{0,15}\bdata\b|डेटा\s+कितना\s+(?:साफ़|साफ|ठीक|सही)|डेटा\s+(?:स्वास्थ्य|की\s+गुणवत्ता)|डेटा\s+स्कोर/i;
  function opWord(op) { return { space: T('extra spaces', 'फालतू जगह'), blank: T('“no data” markers', '“डेटा नहीं” चिह्न'), aiblank: T('“no data” markers', '“डेटा नहीं” चिह्न'), number: T('text numbers', 'टेक्स्ट संख्याएँ'), date: T('mixed date styles', 'अलग-अलग तारीख़ शैली'), map: T('same thing written differently', 'एक ही चीज़ अलग लिखी'), aimap: T('same thing written differently', 'एक ही चीज़ अलग लिखी') }[op] || op; }
  function gradeText(g) { return { tidy: T('Very tidy', 'बहुत साफ़'), good: T('Good — a few fixes', 'अच्छा — कुछ सुधार'), attention: T('Needs attention', 'ध्यान चाहिए'), messy: T('Messy — worth tidying before you analyse', 'बिखरा — विश्लेषण से पहले साफ़ करें') }[g]; }
  function csv(rows) { return '﻿' + rows.map(function (r) { return r.map(function (x) { x = String(x == null ? '' : x); return /[",\n]/.test(x) ? '"' + x.replace(/"/g, '""') + '"' : x; }).join(','); }).join('\r\n'); }

  S.add({
    name: 'health',
    read: function (q, ctx) { return ctx && ctx.R && ctx.R.length && HEALTHQ.test(String(q || '')) && !/\bdash\s?board|\bchart|\bgraph/i.test(q) ? {} : null; },
    answer: function (q, ctx, r, title) {
      if (ctx.big) return Promise.resolve(void S.card(title, S.say(T('The health score reads the editor’s rows. Use “Work on a copy” first.', 'स्वास्थ्य स्कोर संपादक की पंक्तियाँ पढ़ता है। पहले “प्रति पर काम” करें।'))));
      var h = HL.score(ctx), P = h.parts, cls = h.score >= 90 ? '#0f7b5f' : h.score >= 75 ? '#2563eb' : h.score >= 55 ? '#b7791f' : '#c0392b';
      var bar = function (label, v) { return '<div style="display:flex;align-items:center;gap:8px;margin:3px 0"><span style="width:150px;font-size:12px">' + esc(label) + '</span><span style="flex:1;background:var(--border,#e2e8f0);border-radius:4px;height:8px"><span style="display:block;width:' + pct(v) + '%;height:8px;border-radius:4px;background:' + cls + '"></span></span><b style="width:42px;text-align:right;font-size:12px">' + pct(v) + '%</b></div>'; };
      var worst = h.columns.filter(function (c) { return c.filled < 1 || c.fixes; }).sort(function (a, b) { return (b.fixes + (1 - b.filled) * h.rows) - (a.fixes + (1 - a.filled) * h.rows); }).slice(0, 8);
      var html = S.head(T('How healthy is this data?', 'यह डेटा कितना स्वस्थ है?')) +
        '<div style="display:flex;align-items:center;gap:14px;margin:6px 0"><div style="font-size:42px;font-weight:700;color:' + cls + '">' + h.score + '<span style="font-size:16px;opacity:.7"> / 100</span></div><div><b>' + esc(gradeText(h.grade)) + '</b><div class="ch-say" style="margin:0">' + esc(T(S.plain(h.rows) + ' rows × ' + h.columns.length + ' columns, every number counted from the cells.', S.plain(h.rows) + ' पंक्तियाँ × ' + h.columns.length + ' कॉलम, हर संख्या सेल से गिनी।')) + '</div></div></div>' +
        bar(T('Filled cells', 'भरी सेल'), P.completeness) + bar(T('Tidy formats', 'साफ़ फ़ॉर्मेट'), P.format) + bar(T('Same spelling', 'एक-सी वर्तनी'), P.uniformity) + bar(T('No repeated rows', 'दोहराई पंक्ति नहीं'), P.uniqueness) + bar(T('Rows the audit accepts', 'ऑडिट-मान्य पंक्तियाँ'), P.validity);
      if (worst.length) html += '<div class="ch-head-line">' + esc(T('Columns that cost the most points', 'सबसे ज़्यादा अंक घटाने वाले कॉलम')) + '</div><div style="overflow:auto"><table class="ch-tbl"><tr><th>' + esc(T('Column', 'कॉलम')) + '</th><th>' + esc(T('Filled', 'भरी')) + '</th><th>' + esc(T('What to fix', 'क्या ठीक करें')) + '</th></tr>' +
        worst.map(function (c) { var ops = h.fixes.filter(function (f) { return f.col === c.col; }).map(function (f) { return S.plain(f.count) + ' ' + opWord(f.op); }); return '<tr><td>' + esc(S.letter(c.col) + ' · ' + c.name) + '</td><td>' + pct(c.filled) + '%</td><td>' + esc(ops.join('; ') || '–') + '</td></tr>'; }).join('') + '</table></div>';
      var extra = []; if (h.emptyRows) extra.push(T(S.plain(h.emptyRows) + ' completely empty row(s)', S.plain(h.emptyRows) + ' पूरी खाली पंक्ति')); if (h.dupRows) extra.push(T(S.plain(h.dupRows) + ' repeated row(s)', S.plain(h.dupRows) + ' दोहराई पंक्ति')); if (h.auditRows) extra.push(T(S.plain(h.auditRows) + ' row(s) the audit would look at', S.plain(h.auditRows) + ' पंक्ति जिन्हें ऑडिट देखेगा'));
      if (extra.length) html += S.say(extra.join(' · '));
      html += '<div class="ch-acts"><button class="tb-btn primary" data-hl-tidy="1">🧹 ' + esc(T('Tidy it now', 'अभी साफ़ करें')) + '</button><button class="tb-btn" data-hl-csv="1">⬇ CSV</button></div>' + S.say(T('The score only describes the file; nothing was changed.', 'स्कोर फ़ाइल का हाल बताता है; कुछ बदला नहीं गया।'));
      var card = S.card(title, html);
      card.querySelector('[data-hl-tidy]').onclick = function () { C.api.answer(T('tidy my data', 'डेटा साफ़ करो'), ctx); };
      card.querySelector('[data-hl-csv]').onclick = function () {
        var rows = h.columns.map(function (c) { return [S.letter(c.col), c.name, pct(c.filled) + '%', c.fixes]; });
        var blob = new Blob([csv([['column', 'name', 'filled', 'cells to fix']].concat(rows, [[], ['score', h.score], ['completeness', pct(P.completeness) + '%'], ['format', pct(P.format) + '%'], ['uniformity', pct(P.uniformity) + '%'], ['uniqueness', pct(P.uniqueness) + '%'], ['validity', pct(P.validity) + '%']]))], { type: 'text/csv;charset=utf-8' }), a = document.createElement('a');
        a.href = URL.createObjectURL(blob); a.download = 'stellura-data-health.csv'; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
      };
      return Promise.resolve();
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);
