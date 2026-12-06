/*
 * Saved dashboard recipes: “save this dashboard as Monthly strength”, next month “run my Monthly strength recipe” on the new file.
 * A recipe is the list of SENTENCES that built the dashboard (the chat keeps them as you type), plus the numbers it showed, so that
 * running it on a new file builds the same dashboard from the new rows and says what changed since the last run (L10: 588 → 601).
 * Stored on this computer only (localStorage); no rows of the file are stored, only the sentences and the summary numbers shown on the charts.
 *   save this dashboard as <name> | run my <name> recipe | my recipes | delete recipe <name>
 */
(function (root) {
  'use strict';
  var STL = root.STL, C = STL && STL.chat, U = STL && STL.ui, S = STL && STL.skills; if (!STL || !C || !U || !S || !C.dashCommand) return;
  var T = U.T, esc = U.esc, KEY = 'stellura_recipes', LOGKEY = 'stellura_dash_log', R = STL.recipes = {};
  function load(k, d) { try { var v = JSON.parse(localStorage.getItem(k) || 'null'); return v === null ? d : v; } catch (e) { return d; } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }

  // ---------------------------------------------------------------- what built the dashboard
  var log = load(LOGKEY, []);
  var FRESH = /\b(?:make|build|create|prepare|banao|bana)\b[^.]{0,40}\bdash\s?board\b[^.]*\b(?:with|of|showing|for|having)\b|\bdash\s?board\b[^.]{0,20}\b(?:banao|bana\s+do)\b/i;
  var CLEAR = /\b(clear|empty|reset|delete everything|remove everything|remove all|delete all|start over|wipe)\b/i;
  var NOT_STATE = /\b(download|export|print|pdf|pptx|powerpoint|explain|open|show\s+me|why|what)\b/i;
  var orig = C.dashCommand;
  R.record = function (q, done) {
    var s = String(q || '').trim(); if (!s) return;
    if (CLEAR.test(s) && !/\bfilter/i.test(s)) { log = []; save(LOGKEY, log); return; }
    if (NOT_STATE.test(s) && !FRESH.test(s)) return;
    if (/^\s*(pin|keep|save)\s+(this|it|that)\b|^\s*(add|put|include)\s+(this|it|that)\b|^\s*(dashboard|board)\s+(this|it)\b/i.test(s)) return;   // “this chart” cannot be replayed on another file
    if (FRESH.test(s)) log = [];
    log.push(s); if (log.length > 60) log = log.slice(-60); save(LOGKEY, log);
  };
  C.dashCommand = function (q, ctx) {
    var p = orig.call(C, q, ctx); if (!p) return p;
    return Promise.resolve(p).then(function (x) { try { R.record(q); } catch (e) { /* recording is optional */ } return x; });
  };
  R.log = function () { return log.slice(); };

  // ---------------------------------------------------------------- numbers on the dashboard (to say what changed)
  function snapshot() {
    var D = STL.dashboard, n = D.count(), jobs = [];
    for (var i = 0; i < n; i++) (function (i) { var pin = D.pin(i); jobs.push(Promise.resolve(D.build(pin)).then(function (out) { var cats = (out && out.data && out.data.cats) || []; return { title: D.titles()[i], cats: cats.slice(0, 60).map(function (c) { return [String(c.label), (c.values && c.values[0] !== undefined && c.values[0] !== null) ? Math.round(c.values[0] * 100) / 100 : null]; }) }; }).catch(function () { return { title: D.titles()[i], cats: [] }; })); })(i);
    return Promise.all(jobs).then(function (charts) { return Promise.resolve(D.tileValues()).then(function (tiles) { return { charts: charts, tiles: (tiles || []).map(function (t) { return [String(t.label), String(t.value)]; }) }; }).catch(function () { return { charts: charts, tiles: [] }; }); });
  }
  function num(x) { return x === null || x === undefined ? null : Number(x); }
  R.diff = function (a, b) {                // a = before, b = after → ['L10: 588 → 601', …]
    var out = [], fmt = function (v) { return v === null ? '–' : S.plain(v); };
    (b.tiles || []).forEach(function (t) { var o = (a.tiles || []).filter(function (x) { return x[0] === t[0]; })[0]; if (o && o[1] !== t[1]) out.push({ where: T('Headline', 'मुख्य संख्या'), what: t[0], from: o[1], to: t[1] }); });
    (b.charts || []).forEach(function (ch, i) {
      var oc = (a.charts || []).filter(function (x) { return x.title === ch.title; })[0] || (a.charts || [])[i]; if (!oc) { out.push({ where: ch.title, what: T('new chart', 'नया चार्ट'), from: '', to: '' }); return; }
      var old = {}; oc.cats.forEach(function (c) { old[c[0]] = c[1]; });
      ch.cats.forEach(function (c) { if (!(c[0] in old)) out.push({ where: ch.title, what: c[0], from: T('not there', 'नहीं था'), to: fmt(num(c[1])) }); else if (num(old[c[0]]) !== num(c[1])) out.push({ where: ch.title, what: c[0], from: fmt(num(old[c[0]])), to: fmt(num(c[1])) }); delete old[c[0]]; });
      Object.keys(old).forEach(function (k) { out.push({ where: ch.title, what: k, from: fmt(num(old[k])), to: T('gone', 'नहीं है') }); });
    });
    return out;
  };

  // ---------------------------------------------------------------- the recipes
  function recipes() { var r = load(KEY, []); return Array.isArray(r) ? r : []; }
  function nm(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9ऀ-ॿ ]+/g, ' ').replace(/\s+/g, ' ').trim(); }
  function find(name) { var n = nm(name); if (!n) return null; var all = recipes(); return all.filter(function (r) { return nm(r.name) === n; })[0] || all.filter(function (r) { return nm(r.name).indexOf(n) >= 0 || n.indexOf(nm(r.name)) >= 0; })[0] || null; }
  R.list = recipes; R.find = find;
  function colsUsed(steps) { var seen = {}; steps.forEach(function (s) { var re = /\bcol(?:umn)?\.?\s+([A-Za-z]{1,2})\b/gi, m; while ((m = re.exec(s))) seen[m[1].toUpperCase()] = 1; }); return Object.keys(seen); }
  function ago(ts) { var d = new Date(ts); return isNaN(d) ? '' : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }); }

  var SAVEQ = /\b(?:save|store|remember|keep)\b[^.]{0,30}\b(?:this\s+|the\s+|my\s+)?dash\s?board\b[^.]{0,20}?\b(?:as|called|named|under)\b\s*["“']?([^"”'.]{2,50}?)["”']?\s*(?:recipe)?\s*[.!]?\s*$/i;
  var SAVE2 = /\b(?:save|store)\s+(?:this\s+)?(?:as\s+)?(?:a\s+)?recipe\s+(?:called|named|as)?\s*["“']?([^"”'.]{2,50}?)["”']?\s*[.!]?\s*$/i;
  var RUNQ = /\b(?:run|replay|rebuild|re-?run|apply|refresh|use)\b\s+(?:my\s+|the\s+|saved\s+)?["“']?([^"”'.]{2,50}?)["”']?\s+(?:dash\s?board\s+)?recipe\b/i;
  var RUN2 = /\b(?:run|replay|rebuild|re-?run|refresh)\b\s+(?:my\s+|the\s+|saved\s+)?["“']?([^"”'.]{2,50}?)["”']?\s+dash\s?board\b/i;
  var RUN3 = /\brecipe\s+["“']?([^"”'.]{2,50}?)["”']?\s*(?:chalao|chalao|run|चलाओ|चलाएँ)?\s*[.!]?\s*$/i;
  var LISTQ = /\b(?:my|saved|all|list(?:\s+of)?|show(?:\s+me)?)\s+(?:dash\s?board\s+)?recipes?\b|\brecipes?\s+(?:list|saved)\b|\bwhat\s+recipes\b/i;
  var DELQ = /\b(?:delete|remove|forget|drop)\s+(?:my\s+|the\s+)?(?:dash\s?board\s+)?recipe\s+["“']?([^"”'.]{2,50}?)["”']?\s*[.!]?\s*$|\b(?:delete|remove|forget|drop)\s+(?:my\s+|the\s+)?["“']?([^"”'.]{2,50}?)["”']?\s+recipe\s*[.!]?\s*$/i;

  S.add({
    name: 'recipes',
    read: function (q) {
      var s = String(q || '').trim(), m;
      if ((m = DELQ.exec(s))) return { kind: 'delete', name: (m[1] || m[2]).trim() };
      if ((m = SAVEQ.exec(s)) || (m = SAVE2.exec(s))) return { kind: 'save', name: m[1].trim() };
      if (LISTQ.test(s) && !/\b(run|replay|delete|remove)\b/i.test(s)) return { kind: 'list' };
      if ((m = RUNQ.exec(s)) || (m = RUN3.exec(s))) return { kind: 'run', name: m[1].trim() };
      if ((m = RUN2.exec(s)) && find(m[1])) return { kind: 'run', name: m[1].trim() };
      return null;
    },
    answer: function (q, ctx, r, title) {
      if (r.kind === 'save') return doSave(ctx, r.name, title);
      if (r.kind === 'list') return doList(title);
      if (r.kind === 'delete') return doDelete(r.name, title);
      return doRun(ctx, r.name, title);
    }
  });

  function doSave(ctx, name, title) {
    if (!STL.dashboard.count() && !STL.dashboard.tiles().length) { S.card(title, S.say(T('There is no dashboard to save yet. Build one first, for example “make a dashboard with the number of employees by column F”.', 'अभी कोई डैशबोर्ड नहीं है। पहले एक बनाएँ।'))); return Promise.resolve(); }
    if (!log.length) { S.card(title, S.say(T('This dashboard was not built by sentences in this chat (it came from buttons or an earlier visit), so I have no sentences to save. Ask for it once in words, for example “make a dashboard with …”, and then save it.', 'यह डैशबोर्ड इस चैट के वाक्यों से नहीं बना (बटनों से या पिछली बार से बना), इसलिए सहेजने के लिए वाक्य नहीं हैं। एक बार शब्दों में बनवाएँ और फिर सहेजें।'))); return Promise.resolve(); }
    return snapshot().then(function (snap) {
      var all = recipes(), prev = find(name), steps = log.slice(), cols = {};
      colsUsed(steps).forEach(function (L) { var i = S.colIndex(L); cols[L] = ctx.H[i] === undefined ? '' : String(ctx.H[i]); });
      // the title / subtitle set by hand are part of the recipe too
      var d = STL.dashboard.get(); if (d.title && !steps.some(function (x) { return /\b(title|call|name|rename)\b[^.]*dash\s?board/i.test(x); })) steps.push('call the dashboard ' + d.title);
      var rec = { name: name, steps: steps, cols: cols, snap: snap, saved: Date.now(), ran: 0 };
      if (prev && nm(prev.name) === nm(name)) all = all.filter(function (x) { return x !== prev && nm(x.name) !== nm(name); });
      all.push(rec); all = all.slice(-30);
      var okSave = save(KEY, all);
      var html = (okSave ? S.ok(T('Saved the recipe “' + name + '” (' + steps.length + ' step' + (steps.length === 1 ? '' : 's') + ').', '“' + name + '” नाम से रेसिपी सहेजी (' + steps.length + ' चरण)।')) : '<div class="big-err">' + esc(T('The browser would not store it (storage is full or blocked).', 'ब्राउज़र ने सहेजने नहीं दिया।')) + '</div>') +
        '<ol class="ch-steps">' + steps.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ol>' +
        S.say(T('Next month, open the new file and say “run my ' + name + ' recipe”. It builds the same dashboard from the new rows and tells you what changed. Only these sentences and the totals shown on the charts are kept, on this computer; none of the rows are.', 'अगले महीने नई फ़ाइल खोलकर कहें “run my ' + name + ' recipe”। वही डैशबोर्ड नई पंक्तियों से बनेगा और बताएगा क्या बदला। केवल ये वाक्य और चार्ट के योग इसी कंप्यूटर में रहते हैं; पंक्तियाँ नहीं।'));
      S.card(title, html);
    });
  }
  function doList(title) {
    var all = recipes();
    if (!all.length) { S.card(title, S.say(T('No saved recipes yet. Build a dashboard by typing, then say “save this dashboard as <name>”.', 'अभी कोई रेसिपी नहीं है। टाइप करके डैशबोर्ड बनाएँ, फिर “save this dashboard as <नाम>” कहें।'))); return Promise.resolve(); }
    S.card(title, S.head(T('Your saved dashboard recipes', 'आपकी सहेजी रेसिपी')) + '<ol class="ch-steps">' + all.map(function (r) { return '<li><b>' + esc(r.name) + '</b> — ' + esc(T(r.steps.length + ' steps, saved ' + ago(r.saved) + (r.ran ? ', last run ' + ago(r.ran) : ''), r.steps.length + ' चरण, ' + ago(r.saved) + ' को सहेजी' + (r.ran ? ', अंतिम बार ' + ago(r.ran) : ''))) + '<br><span class="ch-say">' + esc(T('say: run my ' + r.name + ' recipe', 'कहें: run my ' + r.name + ' recipe')) + '</span></li>'; }).join('') + '</ol>');
    return Promise.resolve();
  }
  function doDelete(name, title) {
    var r = find(name); if (!r) { S.card(title, S.say(T('I have no recipe called “' + name + '”.', '“' + name + '” नाम की कोई रेसिपी नहीं है।'))); return Promise.resolve(); }
    save(KEY, recipes().filter(function (x) { return x.name !== r.name; })); S.card(title, S.ok(T('Deleted the recipe “' + r.name + '”.', 'रेसिपी “' + r.name + '” हटा दी।'))); return Promise.resolve();
  }

  function doRun(ctx, name, title) {
    var rec = find(name); if (!rec) { var have = recipes().map(function (x) { return x.name; }); S.card(title, S.say(T('I have no recipe called “' + name + '”.' + (have.length ? ' Saved: ' + have.join(', ') + '.' : ' None is saved yet.'), '“' + name + '” नाम की रेसिपी नहीं है।' + (have.length ? ' सहेजी: ' + have.join(', ') + '।' : '')))); return Promise.resolve(); }
    if (ctx.big) { S.card(title, S.say(T('Recipes run on a table that is open in the editor. Use “Work on a copy” first.', 'रेसिपी संपादक में खुली तालिका पर चलती है।'))); return Promise.resolve(); }
    // do the columns of this file look like the ones the recipe was made on?
    var notes = [], runnable = [];
    rec.steps.forEach(function (st) { var bad = colsUsed([st]).filter(function (L) { return S.colIndex(L) >= ctx.H.length; }); if (bad.length) notes.push(T('Skipped “' + st + '”: this file has no column ' + bad.join(', ') + '.', '“' + st + '” छोड़ा: इस फ़ाइल में कॉलम ' + bad.join(', ') + ' नहीं है।')); else runnable.push(st); });
    Object.keys(rec.cols || {}).forEach(function (L) { var i = S.colIndex(L), was = rec.cols[L], now = ctx.H[i] === undefined ? null : String(ctx.H[i]); if (now !== null && was && nm(was) !== nm(now)) notes.push(T('Column ' + L + ' was “' + was + '” when you saved this; in this file it is “' + now + '”. Check that it is the same thing.', 'कॉलम ' + L + ' सहेजते समय “' + was + '” था; इस फ़ाइल में “' + now + '” है। जाँच लें कि वही है।')); });
    var state0 = JSON.parse(JSON.stringify(STL.boardState())), D = STL.dashboard;
    var card = S.card(title, S.head(T('Running “' + rec.name + '” on this file', '“' + rec.name + '” इस फ़ाइल पर चल रही है')) + '<ol class="ch-steps">' + runnable.map(function (x, n) { return '<li data-rc-step="' + n + '"><span class="rc-s">○</span> ' + esc(x) + '</li>'; }).join('') + '</ol><div data-rc-done></div><style>.rc-s{display:inline-block;width:1.3em}</style>');
    D.clear(); D.setTiles([]); D.clearFilters(); D.set({ title: '', sub: '' });
    var failed = [], i = 0;
    function mark(n, sym) { var li = card.querySelector('[data-rc-step="' + n + '"] .rc-s'); if (li) li.textContent = sym; }
    function next() {
      if (i >= runnable.length) return Promise.resolve();
      var n = i++; mark(n, '…');
      return S.runStep(runnable[n]).then(function (ok) { mark(n, ok ? '✔' : '✖'); if (!ok) failed.push(runnable[n]); }).catch(function () { mark(n, '✖'); failed.push(runnable[n]); }).then(next);
    }
    return next().then(function () { return snapshot(); }).then(function (snap) {
      var diffs = R.diff(rec.snap || {}, snap), all = recipes(), me = all.filter(function (x) { return x.name === rec.name; })[0];
      if (me) { me.snap = snap; me.ran = Date.now(); save(KEY, all); }
      var done = card.querySelector('[data-rc-done]');
      var shown = diffs.slice(0, 40);
      done.innerHTML = S.ok(T('Done: ' + (runnable.length - failed.length) + ' of ' + runnable.length + ' steps, ' + D.count() + ' chart' + (D.count() === 1 ? '' : 's') + ' on the dashboard.', 'पूरा: ' + runnable.length + ' में से ' + (runnable.length - failed.length) + ' चरण, डैशबोर्ड पर ' + D.count() + ' चार्ट।')) +
        notes.map(function (x) { return '<div class="ch-say">⚠ ' + esc(x) + '</div>'; }).join('') + (failed.length ? '<div class="ch-say">⚠ ' + esc(T('Not done: ', 'नहीं हुए: ') + failed.join(' · ')) + '</div>' : '') +
        S.head(T('What changed since the last run' + (rec.ran ? ' (' + ago(rec.ran) + ')' : ' (when saved, ' + ago(rec.saved) + ')'), 'पिछली बार के बाद क्या बदला')) +
        (shown.length ? '<div style="overflow:auto"><table class="ch-tbl"><tr><th>' + esc(T('Where', 'कहाँ')) + '</th><th>' + esc(T('What', 'क्या')) + '</th><th>' + esc(T('Before', 'पहले')) + '</th><th>' + esc(T('Now', 'अब')) + '</th></tr>' + shown.map(function (d) { return '<tr><td>' + esc(d.where) + '</td><td>' + esc(d.what) + '</td><td>' + esc(d.from) + '</td><td>' + esc(d.to) + '</td></tr>'; }).join('') + '</table></div>' + (diffs.length > shown.length ? S.say(T((diffs.length - shown.length) + ' more changes not shown.', (diffs.length - shown.length) + ' और बदलाव नहीं दिखाए।')) : '') : S.say(T('Nothing changed: every number on the dashboard is the same as the last time.', 'कुछ नहीं बदला: डैशबोर्ड की हर संख्या पिछली बार जैसी है।'))) +
        '<div class="ch-acts"><button class="tb-btn primary" data-rc-open="1">' + esc(T('Open the dashboard', 'डैशबोर्ड खोलें')) + '</button><button class="tb-btn" data-rc-back="1">↶ ' + esc(T('Bring back the dashboard I had before', 'पहले वाला डैशबोर्ड लौटाएँ')) + '</button></div>';
      done.querySelector('[data-rc-open]').onclick = function () { D.open(); };
      done.querySelector('[data-rc-back]').onclick = function () { STL.boardRestore(state0); done.insertAdjacentHTML('beforeend', S.say(T('↶ The dashboard you had before is back.', '↶ पहले वाला डैशबोर्ड लौट आया।'))); };
    });
  }
})(typeof window !== 'undefined' ? window : globalThis);
