/*
 * The chat's skill registry, and the skills that work ACROSS other skills:
 *   - a plan: “arrange the file, then bring level L10 to the top, then make a dashboard with …” is shown as a numbered plan, run step by step
 *     after one tap, and taken back with ONE Undo
 *   - a note from one sentence: “one-page note for the SP: level-wise strength, women's share, basic pay ranges” = dashboard + explanation + PDF
 *   - the activity log: “what did you do?” lists every question, what the chat understood, which columns it used and every change to the table
 * Other files add their own skills with STL.skills.add({ name, read(q, ctx) → r | null, answer(q, ctx, r, title) → Promise }).
 * answer() in 45-chat.js asks the registry first, so a skill must be careful: it answers only a sentence it is sure about.
 */
(function (root) {
  'use strict';
  var STL = root.STL, C = STL && STL.chat, U = STL && STL.ui; if (!STL || !C || !U) return;
  var T = U.T, esc = U.esc, S = STL.skills = STL.skills || { list: [] };
  S.add = function (sk) { S.list = S.list.filter(function (x) { return x.name !== sk.name; }); S.list.push(sk); };
  S.read = function (q, ctx) {
    for (var i = 0; i < S.list.length; i++) { try { var r = S.list[i].read(q, ctx); if (r) return { sk: S.list[i], r: r }; } catch (e) { /* a skill that cannot read the sentence passes it on */ } }
    return null;
  };
  S.answer = function (q, ctx, hit, title) { return Promise.resolve(hit.sk.answer(q, ctx, hit.r, title)); };
  S.card = function (title, html) { var c = C.api.addCard(title, html); C.api.wire(c); return c; };
  S.say = function (x) { return '<div class="ch-say">' + esc(x) + '</div>'; };
  S.head = function (x) { return '<div class="ch-head-line">' + esc(x) + '</div>'; };
  S.ok = function (x) { return '<div class="ch-ok" style="align-self:auto">✔ ' + esc(x) + '</div>'; };
  S.plain = function (n) { return Number(n).toLocaleString('en-IN'); };
  S.letter = function (i) { var s = ''; i++; while (i > 0) { var m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
  S.colIndex = function (letters) { var n = 0; String(letters).toUpperCase().split('').forEach(function (ch) { n = n * 26 + (ch.charCodeAt(0) - 64); }); return n - 1; };
  // the column that says which group a person is in (pay level, designation …): the one the question names, else a pay level / matrix, then a level, then a grade, then a designation
  var TIERS = { level: [/matrix|मेट्रिक्स|मैट्रिक्स|metric/i, /level|लेवल|स्तर/i, /grade|ग्रेड|scale|स्केल/i, /rank|cadre|category|श्रेणी/i, /designation|post\b|पद/i], designation: [/designation|post\b|पद/i, /rank|cadre|category|श्रेणी/i, /matrix|मेट्रिक्स|मैट्रिक्स|level|लेवल|स्तर|grade|ग्रेड/i] };
  S.groupCol = function (ctx, q, okCol) {
    var H = ctx.H.map(String), ask = /\b(designation|post|rank|cadre)\b|पद/i.test(String(q || '')) && !/\b(level|grade|matrix)\b|लेवल|स्तर/i.test(String(q || '')) ? 'designation' : 'level';
    var tiers = TIERS[ask];
    for (var t = 0; t < tiers.length; t++) { for (var i = 0; i < H.length; i++) { if (!tiers[t].test(H[i]) || (okCol && !okCol(i))) continue; return i; } }
    return -1;
  };
  S.undoDepth = function () { try { return undoStack.length; } catch (e) { return 0; } };
  S.undoTo = function (depth) { try { while (undoStack.length > depth) undoAction(); } catch (e) { /* nothing more to undo */ } };

  // ------------------------------------------------------------------ plans: “A, then B, then C”
  var VERB = /^(?:(?:please|now|just|also|and|then)\s+)*(arrange|re-?arrange|organi[sz]e|clean(?:\s*up)?|tidy(?:\s*up)?|merge|fix|bring|move|sort|filter|keep|remove|delete|make|build|create|add|show|draw|plot|chart|find|check|audit|explain|summari[sz]e|download|export|save|open|run|colou?r|highlight|count|compare|list|call|rename|use|set)\b/i;
  var SPLIT = /\s*[,;.]?\s*(?:\band\s+then\b|\bthen\b|\bafter\s+that\b|\bafterwards\b|\bnext\b|\bfinally\b|\blastly\b|\bphir\b|\buske\s+baad\b)\s+/gi;
  function stripPlease(s) { return s.replace(/^\s*(?:please|kindly|can\s+you|could\s+you|i\s+want\s+you\s+to|i\s+want\s+to)\s+/i, '').trim(); }
  S.planSteps = function (q) {
    var s = stripPlease(String(q || '').trim()); if (s.length < 12 || !VERB.test(s)) return null;
    var cuts = [], m; SPLIT.lastIndex = 0;
    while ((m = SPLIT.exec(s))) { var rest = s.slice(m.index + m[0].length); if (VERB.test(rest)) cuts.push({ at: m.index, end: m.index + m[0].length }); if (m[0].length === 0) SPLIT.lastIndex++; }
    if (!cuts.length) return null;
    var steps = [], from = 0; cuts.forEach(function (c) { steps.push(s.slice(from, c.at)); from = c.end; }); steps.push(s.slice(from));
    steps = steps.map(function (x) { return x.replace(/^[\s,;.]+|[\s,;.]+$/g, '').replace(/^(?:and|then)\s+/i, ''); }).filter(function (x) { return x.length >= 3; });
    // “add X” right after a dashboard step belongs to that dashboard
    var dashSeen = false; steps = steps.map(function (x) { var d = /\bdash\s?board\b/i.test(x); var out = x; if (!d && dashSeen && /^(?:add|include|put)\b/i.test(x) && !/\b(headline|kpi)\b/i.test(x)) out = x + ' to the dashboard'; if (d) dashSeen = true; return out; });
    return steps.length >= 2 ? steps : null;
  };
  // “one-page note for the SP: level-wise strength, women's share, basic pay ranges”
  var NOTE = /\b(?:make|prepare|create|give\s+me|generate|write|draft)\b[^:]{0,40}\b(?:report|note|brief|summary|one[- ]?pager)\b[^:]{0,60}?(?::|\s[-–]\s)\s*(.{8,})$/i;
  S.noteSteps = function (q) {
    var s = stripPlease(String(q || '').trim()); var m = NOTE.exec(s); if (!m || /\bdash\s?board\b/i.test(s.slice(0, m.index + 40))) return null;
    var items = m[1].trim().replace(/[.!?]+$/, ''), who = /\b(?:for|to)\s+(?:the\s+)?([A-Za-z][A-Za-z .&-]{1,28}?)(?=\s*(?::|\s[-–]\s))/i.exec(s.slice(0, s.length - m[1].length));
    var steps = ['make a dashboard with ' + items];
    if (who) steps.push('call the dashboard Note for ' + who[1].trim());
    steps.push('explain the dashboard', 'download the dashboard as PDF');
    return steps;
  };
  // these steps ask for a tap on their own card; inside a plan the person has already said yes by running it
  var AUTO = ['[data-do]', '[data-arr-go]', '[data-ro-top]', '[data-cc-go]', '[data-td-go]'];
  function clickAuto(card, step) {
    if (!card) return false; var did = false;
    AUTO.forEach(function (sel) { var b = card.querySelector(sel); if (b && !b.disabled) { b.click(); did = true; } });
    var only = card.querySelector('[data-ro-only]'); if (only && !did && /\b(only|sirf)\b/i.test(step)) { only.click(); did = true; }
    return did;
  }
  function lastCard() { var cs = document.querySelectorAll('#chatThread .ch-card'); return cs.length ? cs[cs.length - 1] : null; }
  // runs one sentence as if it had been typed, taps the confirmations that the person has already agreed to by running the plan; resolves true when the answer shows no error
  S.runStep = function (step) {
    return C.api.context().then(function (ctx) {
      return Promise.resolve(C.api.answer(step, ctx)).then(function () { return new Promise(function (r) { setTimeout(r, 350); }); }).then(function () {
        var clicked = clickAuto(lastCard(), step);
        return new Promise(function (r) { setTimeout(r, clicked ? 1500 : 300); }).then(function () { var cn = lastCard(); return !(cn && cn.querySelector('.big-err')); });
      });
    });
  };
  function runPlan(steps, card, ui) {
    var start = S.undoDepth(), pinsBefore = STL.dashboard ? STL.dashboard.count() : 0, i = 0, failed = [];
    ui.run.disabled = true;
    function mark(n, sym, cls) { var li = card.querySelector('[data-plan-step="' + n + '"] .pl-s'); if (li) { li.textContent = sym; li.className = 'pl-s ' + (cls || ''); } }
    function next() {
      if (i >= steps.length) return Promise.resolve();
      var n = i++, step = steps[n]; mark(n, '…', '');
      return S.runStep(step).then(function (okStep) { if (okStep) mark(n, '✔', 'pl-ok'); else { failed.push(step); mark(n, '✖', 'pl-bad'); } })
      .catch(function () { failed.push(step); mark(n, '✖', 'pl-bad'); }).then(next);
    }
    return next().then(function () {
      var done = card.querySelector('[data-plan-done]');
      var changed = S.undoDepth() - start, pinned = (STL.dashboard ? STL.dashboard.count() : 0) - pinsBefore;
      done.innerHTML = '<div class="ch-ok" style="align-self:auto">' + esc('✔ ' + T('The plan has run: ' + (steps.length - failed.length) + ' of ' + steps.length + ' steps done.', 'योजना चल गई: ' + steps.length + ' में से ' + (steps.length - failed.length) + ' चरण पूरे।')) + '</div>' + (failed.length ? '<div class="ch-say">⚠ ' + esc(T('Not done: ', 'नहीं हुए: ') + failed.join(' · ')) + '</div>' : '') +
        ((changed > 0 || pinned > 0) ? '<button class="tb-btn" data-plan-undo="1">↶ ' + esc(T('Undo the whole plan', 'पूरी योजना पूर्ववत करें')) + '</button>' : '');
      var u = done.querySelector('[data-plan-undo]');
      if (u) u.onclick = function () { S.undoTo(start); try { if (STL.dashboard) { for (var k = STL.dashboard.count() - 1; k >= STL.dashboard.count() - pinned && k >= 0; k--) STL.dashboard.remove(k); } } catch (e) { /* the dashboard keeps its charts */ } C.ctx = null; done.innerHTML = '<div class="ch-say">↶ ' + esc(T('Undone: the table (and any charts the plan added) are back as they were.', 'पूर्ववत: तालिका (और योजना के जोड़े चार्ट) पहले जैसे हैं।')) + '</div>'; };
    });
  }
  function planCard(q, steps, kind) {
    var html = S.head(kind === 'note' ? T('A one-page note, in four steps', 'एक पन्ने का नोट, कुछ चरणों में') : T('Here is my plan (' + steps.length + ' steps)', 'मेरी योजना (' + steps.length + ' चरण)')) +
      '<ol class="ch-steps">' + steps.map(function (s, n) { return '<li data-plan-step="' + n + '"><span class="pl-s">○</span> ' + esc(s) + '</li>'; }).join('') + '</ol>' +
      S.say(T('Nothing runs until you tap. Each step is answered here like a question of its own; one Undo takes back the table changes and the charts of the whole plan.', 'जब तक आप दबाएँ नहीं, कुछ नहीं चलेगा। हर चरण का उत्तर यहीं मिलेगा; एक Undo पूरी योजना की तालिका और चार्ट वापस ले लेता है।')) +
      '<div class="ch-acts"><button class="tb-btn primary" data-plan-run="1">▶ ' + esc(T('Run the plan', 'योजना चलाएँ')) + '</button></div><div data-plan-done></div>' +
      '<style>.pl-s{display:inline-block;width:1.3em}.pl-ok{color:#0f7b5f}.pl-bad{color:#c0392b}</style>';
    var card = S.card(q.length > 60 ? q.slice(0, 57) + '…' : q, html), run = card.querySelector('[data-plan-run]');
    run.onclick = function () { runPlan(steps, card, { run: run }); };
    return card;
  }
  S.planCard = planCard;                       // other skills (the slide deck) show their own steps as a plan that runs after one tap
  S.add({
    name: 'plan',
    read: function (q) {
      var note = S.noteSteps(q); if (note) return { steps: note, kind: 'note' };
      var st = S.planSteps(q); return st ? { steps: st, kind: 'plan' } : null;
    },
    answer: function (q, ctx, r) { planCard(q, r.steps, r.kind); return Promise.resolve(); }
  });

  // ------------------------------------------------------------------ the activity log
  var LOGQ = /\b(what\s+(?:did|have)\s+you\s+(?:do|done|change[d]?)|what\s+have\s+you\s+done|show\s+(?:me\s+)?(?:the\s+)?(?:activity\s+|chat\s+)?log|activity\s+log|audit\s+trail|history\s+of\s+(?:this\s+)?(?:chat|changes)|list\s+(?:all\s+)?(?:the\s+)?changes\s+(?:you|made)|kya\s+kya\s+(?:kiya|badla)|tumne\s+kya\s+kiya)\b|आपने\s+क्या\s+(?:किया|बदला)|क्या\s+क्या\s+(?:किया|बदला)|गतिविधि\s*(?:लॉग|सूची)/i;
  function chatRows() {
    var out = [], th = document.getElementById('chatThread'); if (!th) return out; var q = null;
    Array.prototype.forEach.call(th.children, function (el) {
      if (el.classList.contains('ch-me')) { q = el.textContent; return; }
      if (!el.classList.contains('ch-card')) return;
      var title = (el.querySelector('.prj-h b') || {}).textContent || '', un = el.querySelector('.ch-say'), used = el.querySelector('.ch-used');
      var understood = un && /^(?:I understood|मैं समझा)/.test(un.textContent) ? un.textContent.replace(/^(?:I understood: |मैं समझा: )/, '').slice(0, 220) : '';
      if (q === null && !used && !understood) return;
      out.push({ q: q || title, understood: understood, used: used ? used.textContent.replace(/^🧾\s*(?:What this used: |इसमें क्या लिया: )?/, '').slice(0, 220) : '' }); q = null;
    });
    return out;
  }
  function stepRows() { return (STL.steps || []).map(function (s) { return { time: new Date(s.ts).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }), what: U.TT ? U.TT(s.title) : (s.title && s.title.en) || '', detail: s.detail ? (U.TT ? U.TT(s.detail) : s.detail.en || '') : '' }; }); }
  function csv(rows, head) { return '﻿' + [head].concat(rows).map(function (r) { return r.map(function (x) { x = String(x == null ? '' : x); return /[",\n]/.test(x) ? '"' + x.replace(/"/g, '""') + '"' : x; }).join(','); }).join('\r\n'); }
  S.add({
    name: 'log',
    read: function (q) { return LOGQ.test(String(q || '')) && !/\b(chart|graph|dashboard)\b/i.test(q) ? { } : null; },
    answer: function () {
      var cr = chatRows(), sr = stepRows(); var depth = S.undoDepth();
      var html = S.head(T('What I did in this session', 'इस सत्र में मैंने क्या किया')) +
        S.say(T(cr.length + ' questions answered here and ' + sr.length + ' recorded changes to the table. Every number was counted by the app from the rows; nothing was guessed.', 'यहाँ ' + cr.length + ' प्रश्नों के उत्तर और तालिका में ' + sr.length + ' दर्ज बदलाव। हर संख्या ऐप ने पंक्तियों से गिनी; कुछ अनुमान से नहीं।')) +
        (sr.length ? '<div class="ch-head-line">' + esc(T('Changes to the table', 'तालिका में बदलाव')) + '</div><ol class="ch-steps">' + sr.map(function (s) { return '<li><b>' + esc(s.time) + '</b> ' + esc(s.what) + (s.detail ? ' — ' + esc(s.detail) : '') + '</li>'; }).join('') + '</ol>' : S.say(T('The table has not been changed.', 'तालिका में कोई बदलाव नहीं हुआ।'))) +
        (cr.length ? '<div class="ch-head-line">' + esc(T('Questions and the columns they used', 'प्रश्न और उनमें लिए गए कॉलम')) + '</div><div style="overflow:auto"><table class="ch-tbl"><tr><th>#</th><th>' + esc(T('You asked', 'आपने पूछा')) + '</th><th>' + esc(T('I understood', 'मैं समझा')) + '</th><th>' + esc(T('What it used', 'क्या लिया')) + '</th></tr>' + cr.map(function (r, i) { return '<tr><td>' + (i + 1) + '</td><td>' + esc(r.q.slice(0, 140)) + '</td><td>' + esc(r.understood || '–') + '</td><td>' + esc(r.used || '–') + '</td></tr>'; }).join('') + '</table></div>' : '') +
        '<div class="ch-acts"><button class="tb-btn" data-log-csv="1">⬇ CSV</button>' + (depth ? '<span class="ch-say">' + esc(T(depth + ' step' + (depth === 1 ? '' : 's') + ' can still be undone with Undo.', depth + ' चरण अभी Undo से वापस हो सकते हैं।')) + '</span>' : '') + '</div>';
      var card = S.card(T('Activity log', 'गतिविधि लॉग'), html), b = card.querySelector('[data-log-csv]');
      b.onclick = function () {
        var rows = sr.map(function (s) { return ['change', s.time, s.what, s.detail, '']; }).concat(cr.map(function (r) { return ['question', '', r.q, r.understood, r.used]; }));
        var blob = new Blob([csv(rows, ['kind', 'time', 'what', 'detail', 'columns used'])], { type: 'text/csv;charset=utf-8' }), a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'stellura-activity-log.csv'; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
      };
      return Promise.resolve();
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);
