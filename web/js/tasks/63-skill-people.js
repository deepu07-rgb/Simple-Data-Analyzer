/*
 * Questions an office asks about its PEOPLE, in English, Hindi or Hinglish, that the general reader did not answer or answered at the wrong level:
 *   who has the lowest / highest pay        “sabse kam vetan kis karmachari ka hai”   → the person (or the tied people), not a pay level
 *   top / bottom N employees by pay          “sabse zyada vetan wale 5 karmachari”      → the N people with their pay
 *   which district has the most / fewest     “kaun sa district sabse bada hai”          → the count in every group, the winner named
 *   joined after / before / in a year        “2020 ke baad kitne log joined hue”        → the count, and who they are
 *   the oldest / newest employee             “sabse purana karmachari kaun hai”         → the person with the earliest / latest joining date
 *   several values of one column             “SI aur ASI kitne hain”                    → a count for each, and the total
 *   a chart of one column                    “gender ka pie chart”, “pay level ka chart banao”
 *   a report                                 “report banao” → the dashboard, to be saved as a PDF
 * Every figure is counted or sorted from the rows. A sentence the skill is not sure about is passed on, never guessed.
 */
(function (root) {
  'use strict';
  var STL = root.STL, C = STL && STL.chat, U = STL && STL.ui, S = STL && STL.skills; if (!STL || !C || !U || !S) return;
  var T = U.T, esc = U.esc, P = STL.people = {};

  // ---------------------------------------------------------------- the sentence in plain English words
  var VOCAB = [
    [/\b(?:karmachari|karamchari|karmchari|karmachariyon|karmchariyon|karamchariyon|mulazim|mulazimon|kaamgaar|kamgar|vyakti|vyaktiyon|sadasya|sadasyon|logon|log|jawan|jawano|adhikari|adhikariyon|staff|personnel|persons?|people|workers?|members?|employees?)\b/g, ' employees '],
    [/\b(?:vetan|vetanman|tankhwah|tankhwa|tankhaah|tankha|pagar|pagaar|salary|salaries|wages?)\b|\bpay\b(?!\s*(?:level|scale|matrix|band|commission))/g, ' salary '],
    [/\b(?:mahila|mahilayen|mahilaye|mahilao|aurat|auraten|ladki|ladkiyan|stree|women|woman|females?)\b/g, ' female '], [/\b(?:purush|purushon|mard|ladka|ladke|men|man|males?)\b/g, ' male '],
    [/\bsab(?:se|si)\s+(?:zyada|jyada|jada|ziada|jyaada|zyaada|adhik|bada|badi|bade|upar|uper)\b|\b(?:maximum|largest|biggest|most|highest|max|top)\b/g, ' highest '],
    [/\bsab(?:se|si)\s+(?:kam|kum|chhota|chota|chhoti|choti|neeche|niche)\b|\b(?:minimum|smallest|fewest|least|lowest|min|bottom)\b/g, ' lowest '],
    [/\bsab(?:se|si)\s+(?:purana|purane|puraana|pehla|pehle|pahla)\b|\b(?:oldest|earliest|senior(?:most)?)\b/g, ' oldest '], [/\bsab(?:se|si)\s+(?:naya|nayi|naye|nava|aakhri|akhri)\b|\b(?:newest|latest|most\s+recent|junior(?:most)?)\b/g, ' newest '],
    [/\b(?:ke|se)\s+(?:baad|bad)\b/g, ' after '], [/\b(?:ke|se)\s+(?:pehle|pahle|purv)\b/g, ' before '], [/\b(?:ke\s+)?(?:beech|bich|bheetar)\b/g, ' between '],
    [/\b(?:kitne|kitni|kitna|kitnay|kitney|ginti|gino|sankhya|sankhyaa|how\s+many|number\s+of|count\s+of|count)\b/g, ' howmany '],
    [/\b(?:anupat|anupaat|ratio)\b/g, ' ratio '], [/\b(?:upar|uper|oopar)\b/g, ' above '], [/\b(?:neeche|niche|nichey)\b/g, ' below '],
    [/\b(?:kaunsa|konsa|kaun\s+sa|kon\s+sa|kaun\s+si|kaunsi|konsi|kaun\s+se|kaun|kon|kis|kiska|kiski|kiske|who|whom|whose|which|what)\b/g, ' which '],
    [/\b(?:jile|zile|jila|zila|zilon|jilon|zilo|districts?)\b/g, ' district '], [/\b(?:padnam|pad|post|posts|designations?|ranks?)\b/g, ' designation '], [/\b(?:grades?|levels?|matrix|स्तर)\b/g, ' level '],
    [/\b(?:ling|sex|genders?)\b/g, ' gender '],
    [/\b(?:bharti|bhartee|bhart|join|joined|joining|niyukt|niyukti|appointed|hired|recruited)\b/g, ' joined '], [/\b(?:hue|huye|hua|huwe|hain|hai|he|ho|gaye|gye|kiye|were|was|are|is|have|has|had|did|do|does)\b/g, ' ']
  ];
  // the same words in Devanagari (longest first); a word that is only a part of a longer word is left alone
  var DEVA = [['सबसे ज़्यादा', 'highest'], ['सबसे ज्यादा', 'highest'], ['सबसे अधिक', 'highest'], ['सबसे बड़ा', 'highest'], ['सबसे बड़ी', 'highest'], ['सबसे बड़े', 'highest'], ['सबसे कम', 'lowest'], ['सबसे छोटा', 'lowest'], ['सबसे छोटी', 'lowest'],
    ['सबसे पुराना', 'oldest'], ['सबसे पुराने', 'oldest'], ['सबसे पुरानी', 'oldest'], ['सबसे नया', 'newest'], ['सबसे नए', 'newest'], ['सबसे नई', 'newest'], ['कर्मचारियों', 'employees'], ['कर्मचारी', 'employees'], ['कार्मिकों', 'employees'], ['कार्मिक', 'employees'], ['लोगों', 'employees'], ['लोग', 'employees'], ['व्यक्ति', 'employees'],
    ['मूल वेतन', 'salary'], ['वेतन', 'salary'], ['तनख़्वाह', 'salary'], ['तनख्वाह', 'salary'], ['पगार', 'salary'], ['महिलाएँ', 'female'], ['महिलाएं', 'female'], ['महिला', 'female'], ['पुरुष', 'male'], ['कितने', 'howmany'], ['कितनी', 'howmany'], ['कितना', 'howmany'], ['संख्या', 'howmany'], ['गिनती', 'howmany'],
    ['कौन सा', 'which'], ['कौनसा', 'which'], ['कौन सी', 'which'], ['कौन से', 'which'], ['किसका', 'which'], ['किसकी', 'which'], ['कौन', 'which'], ['किस', 'which'], ['ज़िले', 'district'], ['ज़िला', 'district'], ['जिले', 'district'], ['जिला', 'district'], ['पदनाम', 'designation'], ['लिंग', 'gender'], ['लेवल', 'level'], ['स्तर', 'level'], ['ग्रेड', 'level'],
    ['के बाद', 'after'], ['से पहले', 'before'], ['के बीच', 'between'], ['भर्ती', 'joined'], ['नियुक्त', 'joined'], ['अनुपात', 'ratio']];
  var DEVA_FILLER = /(^|\s)(?:का|की|के|को|में|से|है|हैं|वाले|वाली|वाला|हुए|हुआ|कृपया|सभी|सारे|बताओ|बताइए|दिखाओ|दिखाइए)(?=\s|$)/g;
  P.norm = function (q) {
    var t = ' ' + String(q || '').toLowerCase().replace(/[?!।,.;:]+/g, ' ') + ' ';
    if (/[ऀ-ॿ]/.test(t)) { DEVA.forEach(function (d) { t = t.split(d[0]).join(' ' + d[1] + ' '); }); t = t.replace(/(^|\s)पद(?=\s|$)/g, ' designation ').replace(DEVA_FILLER, ' ').replace(DEVA_FILLER, ' '); }
    VOCAB.forEach(function (p) { t = t.replace(p[0], p[1]); });
    return t.replace(/\s+/g, ' ').trim();
  };

  // ---------------------------------------------------------------- the file's columns
  function distinct(ctx, i) { var seen = {}, n = 0, v; for (var r = 0; r < ctx.R.length; r++) { v = String(ctx.R[r][i] == null ? '' : ctx.R[r][i]).trim(); if (v !== '' && !seen[v]) { seen[v] = 1; n++; if (n > 80) return n; } } return n; }
  function numCol(ctx, i) { var seen = 0, ok = 0; for (var r = 0; r < ctx.R.length && seen < 200; r++) { var v = String(ctx.R[r][i] == null ? '' : ctx.R[r][i]).replace(/[,₹\s]/g, ''); if (v === '') continue; seen++; if (/^[-+]?\d*\.?\d+$/.test(v)) ok++; } return seen >= 3 && ok / seen >= 0.9; }
  function num(v) { var s = String(v == null ? '' : v).replace(/[,₹\s]/g, ''); return /^[-+]?\d*\.?\d+$/.test(s) ? parseFloat(s) : null; }
  function pdate(v) {
    var s = String(v == null ? '' : v).trim(), m;
    if ((m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(s))) return new Date(+m[1], +m[2] - 1, +m[3]);
    if ((m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/.exec(s))) return new Date(+m[3], +m[2] - 1, +m[1]);
    return null;
  }
  function dateCol(ctx) {
    var best = -1, bestScore = 0;
    ctx.H.forEach(function (h, i) {
      var seen = 0, ok = 0; for (var r = 0; r < ctx.R.length && seen < 100; r++) { var v = ctx.R[r][i]; if (v == null || String(v).trim() === '') continue; seen++; if (pdate(v)) ok++; }
      if (seen < 3 || ok / seen < 0.8) return;
      var s = 1 + (/join|appoint|doj|entry|नियुक्ति|कार्यभार|भर्ती/i.test(h) ? 3 : 0) - (/birth|dob|retire|जन्म|सेवानिवृ/i.test(h) ? 2 : 0);
      if (s > bestScore) { bestScore = s; best = i; }
    });
    return bestScore > 0 ? best : -1;
  }
  var KIND = {
    district: [/district|zila|jila|जिला|ज़िला|जिले/i], designation: [/designation|post\b|rank|cadre|पद/i], level: [/pay\s*level|matrix|level|grade|स्तर|ग्रेड/i], gender: [/gender|sex|लिंग/i],
    name: [/^\s*(?:employee\s*)?name\b|\bname\b|naam|नाम/i, /employee|karmachari|कर्मचारी/i], salary: [/basic\s*pay|basic|salary|wage|vetan|वेतन|मूल/i, /\bpay\b(?!\s*level)|amount|राशि/i]
  };
  function findKind(ctx, kind, skip) {
    var tiers = KIND[kind] || [];
    for (var t = 0; t < tiers.length; t++) for (var i = 0; i < ctx.H.length; i++) { if (skip && skip(i)) continue; if (tiers[t].test(String(ctx.H[i])) && !(kind === 'salary' && /level|स्तर/i.test(ctx.H[i]))) return i; }
    return -1;
  }
  P.salaryCol = function (ctx) { var i = findKind(ctx, 'salary', function (j) { return !numCol(ctx, j); }); return i; };
  // the column a sentence names for "which ___ has the most": by kind word, else any text column whose name is in the sentence
  function groupIn(ctx, t) {
    var kinds = ['district', 'designation', 'level', 'gender'];
    for (var k = 0; k < kinds.length; k++) if (new RegExp('\\b' + kinds[k] + '\\b').test(t)) { var i = findKind(ctx, kinds[k]); if (i >= 0) return i; }
    for (var j = 0; j < ctx.H.length; j++) { var h = String(ctx.H[j]).toLowerCase().trim(); if (h.length >= 3 && !numCol(ctx, j) && distinct(ctx, j) <= 60 && new RegExp('(^|[^a-z0-9])' + h.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?=$|[^a-z0-9])').test(t)) return j; }
    return -1;
  }
  // values of the file's own columns that the sentence mentions (Kota, Female, ASI …): one condition per column
  function valuesIn(ctx, raw) {
    var low = ' ' + String(raw).toLowerCase().replace(/[?!।,.;:]+/g, ' ') + ' ', out = {};
    ctx.H.forEach(function (h, i) {
      if (numCol(ctx, i) || distinct(ctx, i) > 60) return;
      var seen = {}; ctx.R.forEach(function (r) { var v = String(r[i] == null ? '' : r[i]).trim(); if (v.length >= 2 && !seen[v]) { seen[v] = 1; var lv = v.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); if (new RegExp('(^|[^a-z0-9ऀ-ॿ])' + lv + '(?=$|[^a-z0-9ऀ-ॿ])').test(low)) (out[i] = out[i] || []).push(v); } });
    });
    return out;
  }
  function genderWords(ctx, t, vals) {   // “female” / “male” said in words, the file spells it its own way (F, Female, महिला)
    var gi = findKind(ctx, 'gender'); if (gi < 0 || vals[gi]) return;
    var wantF = /\bfemale\b/.test(t), wantM = /\bmale\b/.test(t); if (!wantF && !wantM) return;
    var seen = {}, pick = []; ctx.R.forEach(function (r) { var v = String(r[gi] == null ? '' : r[gi]).trim(); if (v && !seen[v]) { seen[v] = 1; var l = v.toLowerCase(); if (wantF && /^(f|female|woman|women|महिला|स्त्री)$/.test(l)) pick.push(v); if (wantM && /^(m|male|man|men|पुरुष)$/.test(l)) pick.push(v); } });
    if (pick.length) vals[gi] = pick;
  }
  function rowsWhere(ctx, vals) { var keys = Object.keys(vals); return ctx.R.map(function (_, i) { return i; }).filter(function (i) { return keys.every(function (k) { return vals[k].indexOf(String(ctx.R[i][+k] == null ? '' : ctx.R[i][+k]).trim()) >= 0; }); }); }

  // ---------------------------------------------------------------- showing people
  function showCols(ctx, extra) {
    var cols = [], seen = {}; function add(i) { if (i >= 0 && !seen[i]) { seen[i] = 1; cols.push(i); } }
    var nm = findKind(ctx, 'name'); add(nm >= 0 ? nm : 0); add(findKind(ctx, 'designation')); add(findKind(ctx, 'level')); add(findKind(ctx, 'district')); (extra || []).forEach(add);
    return cols.slice(0, 5);
  }
  function table(ctx, idx, cols, cap) {
    var h = '<table class="ch-tbl"><tr>' + cols.map(function (c) { return '<th>' + esc(ctx.H[c]) + '</th>'; }).join('') + '</tr>';
    idx.slice(0, cap).forEach(function (r) { h += '<tr>' + cols.map(function (c) { var v = ctx.R[r][c], n = numCol(ctx, c) && num(v) !== null; return '<td' + (n ? ' class="num"' : '') + '>' + esc(n ? S.plain(num(v)) : v == null ? '' : v) + '</td>'; }).join('') + '</tr>'; });
    h += '</table>'; if (idx.length > cap) h += S.say(T('Showing ' + cap + ' of ' + S.plain(idx.length) + ' rows.', S.plain(idx.length) + ' में से ' + cap + ' पंक्तियाँ दिखाई गई हैं।'));
    return h;
  }
  function pct(a, b) { return b ? (Math.round(a / b * 1000) / 10) + '%' : '–'; }
  function used(ctx, extra) { return '<div class="ch-used">🧾 ' + esc(T('What this used: ', 'यह किस पर आधारित है: ') + S.plain(ctx.R.length) + T(' rows', ' पंक्तियाँ') + (extra ? ' · ' + extra : '')) + '</div>'; }

  // ---------------------------------------------------------------- reading the sentence
  var CHARTW = /\b(?:chart|charts|graph|graphs|plot|diagram|chitra|चार्ट|ग्राफ़|ग्राफ)\b|चार्ट|ग्राफ/i;
  var TYPEW = [[/\bpie\b|पाई/i, 'pie'], [/\bdonut|doughnut|डोनट/i, 'donut'], [/\bbar\b|पट्टी/i, 'bar'], [/\bcolumn\b/i, 'column'], [/\bline\b/i, 'line'], [/\barea\b/i, 'area']];
  function read(q, ctx) {
    if (busy || !ctx || !ctx.H || !ctx.R || ctx.big || !ctx.R.length) return null;
    var raw = String(q || '').trim(); if (raw.length < 4 || raw.length > 220) return null;
    // a column named by its letter (“column G”) is for the general reader; so is anything the skill below does not cover
    if (/\bcolumn\s+[a-z]\b|\bcol(?:umn)?\s*[a-z]\d*\b(?=\s*[:,])/i.test(raw)) return null;
    var t = P.norm(raw), vals = valuesIn(ctx, raw); genderWords(ctx, t, vals);
    var many = /\bhowmany\b/.test(t), dir = /\bhighest\b/.test(t) ? 'high' : /\blowest\b/.test(t) ? 'low' : '', people = /\bemployees\b/.test(t), who = /\bwhich\b/.test(t);
    var Nm = /\b(?:top|bottom|first|last|highest|lowest|oldest|newest)\s+(\d{1,2})\b/.exec(t) || /\b(?:oldest|newest)\s+(\d{1,2})\b/.exec(t) || /\b(\d{1,2})\s+(?:oldest|newest)?\s*employees\b/.exec(t) || /\b(\d{1,2})\s+(?:oldest|newest)\b/.exec(t), N = Nm ? Math.min(50, +Nm[1]) : 0;
    var sal = P.salaryCol(ctx), saidSalary = /\bsalary\b/.test(t) || (sal >= 0 && new RegExp('\\b' + String(ctx.H[sal]).toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b').test(t)), grp = groupIn(ctx, t);
    var yearM = /\b((?:19|20)\d{2})\b/.exec(raw), dcol = dateCol(ctx), earn = /\b(?:earn|earns|earning|earned|kama|kamate|kamata|kamati|kamane)\b/.test(t);

    var chartish = CHARTW.test(raw);
    // a report: the dashboard, to be saved as a PDF
    if (/\breport\b/.test(t) && !/:/.test(raw) && /\b(?:make|prepare|create|generate|banao|bana\s+do|banaiye|chahiye|ek)\b|^\s*report\s*$/i.test(raw) && !/\b(?:monthly|month|weekly)\b/i.test(raw) && ctx.R.length >= 2) return { kind: 'report' };
    // “ek dashboard banao” / “dashboard banao district aur pay level ke saath”
    if (/\bdash\s?board\b/i.test(raw) && /\b(?:banao|bana\s+do|banaiye|dikhao|dikhaiye|chahiye|taiyar|tayyar)\b|ek\s+dashboard/i.test(raw)) { var im = /dash\s?board\s*(?:banao|bana\s+do|banaiye)?\s*(.+?)\s+ke\s+s(?:aath|ath)\b/i.exec(raw); return { kind: 'dashboard', items: im ? im[1] : '' }; }

    // a chart of ONE column
    if (chartish) {
      var rest = ' ' + raw.toLowerCase().replace(/[?!।,.]+/g, ' ') + ' ';
      rest = rest.replace(/\b(?:pie|donut|doughnut|bar|column|line|area|stacked|horizontal|vertical|chart|charts|graph|graphs|plot|diagram|make|draw|create|show|give|build|prepare|generate|banao|bana\s+do|banaiye|dikhao|dikhaiye|chahiye|please|mujhe|me|a|an|the|of|for|ka|ki|ke|ko|wise|by|distribution|breakdown)\b|पाई|चार्ट|ग्राफ़|ग्राफ|का|की|के|बनाओ|दिखाओ/gi, ' ').replace(/\s+/g, ' ').trim();
      if (rest.length >= 2) {
        var ci = -1; ctx.H.forEach(function (h, i) { if (String(h).toLowerCase().trim() === rest) ci = i; });
        if (ci < 0) { var tt = P.norm(rest); ['district', 'designation', 'level', 'gender'].forEach(function (k) { if (ci < 0 && tt === k) ci = findKind(ctx, k); }); }
        if (ci >= 0) { var ty = 'bar'; TYPEW.some(function (x) { if (x[0].test(raw)) { ty = x[1]; return true; } return false; }); return { kind: 'colchart', col: ci, type: ty }; }
      }
    }
    if (chartish) return null;                       // any other sentence about a chart or graph is the general reader’s

    // “how is my data?”, “is there any empty row?”
    if (/\b(?:data|file)\b.*\b(?:kaisa|kaisi|theek|thik|sahi|ok|okay|good)\b|\bhow\s+is\s+(?:my|the)\s+(?:data|file)\b/i.test(raw) && !Object.keys(vals).length) return { kind: 'ask', say: 'A first look at this data' };
    if (/\b(?:khali|blank|empty|missing)\b/i.test(raw) && /\b(?:row|rows|cell|cells|jagah|koi|any|entries|entry)\b/i.test(raw) && !Object.keys(vals).length && !CHARTW.test(raw)) return { kind: 'ask', say: 'check for blanks' };

    // the oldest / newest person (joining date)
    if (dcol >= 0 && (who || (N && people)) && /\b(?:oldest|newest)\b/.test(t) && !many) return { kind: 'extreme', which: /\boldest\b/.test(t) ? 'old' : 'new', dcol: dcol, vals: vals, n: N || 1 };

    // joined after / before / in / between a year
    if (dcol >= 0 && yearM && (many || people || /\bjoined\b/.test(t)) && /\b(?:after|before|since|till|until|between|from|in|during|joined)\b/.test(t) && !/\b(?:average|total|sum)\b/.test(t)) {
      var ys = raw.match(/\b(?:19|20)\d{2}\b/g).map(Number), orLater = /\bor\s+(?:later|after|above|onwards?|newer)\b/.test(t), orEarlier = /\bor\s+(?:earlier|before|prior|older|below)\b/.test(t),
        mode = /\bbetween\b/.test(t) && ys.length >= 2 ? 'between' : orLater || /\bafter\b|\bsince\b/.test(t) ? 'after' : orEarlier || /\bbefore\b|\btill\b|\buntil\b/.test(t) ? 'before' : 'in';
      return { kind: 'year', mode: mode, y1: Math.min.apply(null, ys), y2: Math.max.apply(null, ys), dcol: dcol, vals: vals, sinceIncl: orLater || /\bsince\b|\bfrom\b/.test(t), beforeIncl: orEarlier };
    }

    // just “how many employees”, however it is worded
    if (many && people && !Object.keys(vals).length && !dir && !N && !yearM && t.replace(/\b(?:howmany|employees|all|total|the|are|there|in|file|data|of|me|bata|batao|bataiye|tell|give|show|dikhao|kul|ki|ka|ke)\b/g, '').trim() === '') return { kind: 'ask', say: 'how many employees are there' };
    // a pay gap between women and men: “kya female ko kam vetan milta hai”, “do women earn less”
    if ((saidSalary || earn) && /\b(?:female|male)\b/.test(t) && /\b(?:less|lower|kam|zyada|more|higher|jyada|paid|milta|milte|milti|earn|earns|equal|barabar|fair|unfair|gap|difference|farak|discrimination)\b/.test(t) && !/\b(?:average|total|sum|howmany|each|every)\b/.test(t) && findKind(ctx, 'gender') >= 0 && !N) return { kind: 'gap' };
    // “kitne karmachari 40000 se kam kama rahe hain”: a number said against pay, no column named
    var otherNum = ctx.H.some(function (h, i) { return i !== sal && numCol(ctx, i) && h.length >= 3 && new RegExp('(^|[^a-z0-9])' + String(h).toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?=$|[^a-z0-9])').test(raw.toLowerCase()); });
    var lowS = raw.toLowerCase(), payWord = /\b(?:basic|pay|salar\w*|salry|vetan|tankh\w*|wage\w*|income)\b|वेतन|मूल/i.test(raw), cm = sal >= 0 && people && !otherNum && !/\b(?:at\s+least|at\s+most|up\s*to|no\s+(?:more|less)\s+than|not\s+(?:more|less)\s+than|exactly)\b/i.test(raw) && (earn || who || !payWord) && !(grp >= 0 && !saidSalary && !earn) && ((!saidSalary && (many || who || earn)) || (saidSalary && who && !many)) ? (/(?:^|\s)(\d[\d,]*)\s+(?:se\s+)?(?:(kam|neeche|niche|less|lower|below|under)|(zyada|jyada|upar|uper|above|over|more|higher|adhik))\b/i.exec(lowS) || /\b(?:(below|under|less\s+than|lower\s+than)|(above|over|more\s+than|higher\s+than|at\s+least))\s+(\d[\d,]*)/i.exec(lowS)) : null;
    if (cm && +/(\d[\d,]*)/.exec(cm[0])[1].replace(/,/g, '') >= 1000) { var nums = /(\d[\d,]*)/.exec(cm[0])[1].replace(/,/g, ''); return { kind: 'cmp', sal: sal, op: /\b(?:kam|neeche|niche|less|lower|below|under)\b/i.test(cm[0]) ? 'lt' : 'gt', value: +nums, vals: vals }; }
    // sort in Hinglish: “naam ke hisab se A se Z sort karo”
    var sm = /^(.+?)\s+(?:ke\s+)?(?:hisab|hisaab|anusar|wise)\s+(?:se\s+)?(.*?)\bsort\b|^sort\b.*?\b(?:by|ke\s+hisab\s+se)\s+(.+)$/i.exec(raw);
    if (sm && /\b(?:ke|se|karo|kijiye|kariye)\b/i.test(raw) && !/\b(?:top|bring|upar)\b/i.test(raw)) {
      var nameText = P.norm(sm[1] || '').replace(/\b(?:a to z|z to a|a z|z a)\b/g, '').trim(), ci2 = -1;
      if (/\bname\b|^naam$/.test(P.norm(sm[1] || '').replace(/\bnaam\b/g, 'name')) || /^\s*naam\b/i.test(sm[1] || '')) ci2 = findKind(ctx, 'name');
      if (ci2 < 0 && /\bsalary\b/.test(nameText)) ci2 = P.salaryCol(ctx);
      if (ci2 < 0) { var tx = String(sm[1] || '').toLowerCase().trim(); ctx.H.forEach(function (h, i) { if (ci2 < 0 && tx && String(h).toLowerCase().trim() === tx) ci2 = i; }); }
      var desc = /\bz\s+se\s+a\b|\bz\s+to\s+a\b|bade\s+se\s+chhote|bade\s+se\s+chote|zyada\s+se\s+kam|jyada\s+se\s+kam|descending|ulta/i.test(raw);
      if (ci2 >= 0) return { kind: 'sort', col: ci2, desc: desc };
    }
    // show the people: “Jaipur ke karmachari dikhao”, “show female employees from Jaipur”
    if (Object.keys(vals).length && !many && !dir && !N && !saidSalary && !yearM && /\b(?:show|list|display|give|dikhao|dikhaiye|batao|bataiye|dikha|nikalo|nikaliye)\b|दिखाओ|दिखाइए|दिखाएँ|बताओ|बताइए|सूची/i.test(raw) && !/\b(?:chart|graph|plot|dashboard|sort|top|average|total|count|percent|ratio)\b/i.test(raw)) {
      var leftover = t; Object.keys(vals).forEach(function (k) { vals[k].forEach(function (v) { leftover = leftover.replace(new RegExp('(^|[^a-z0-9])' + String(v).toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?=$|[^a-z0-9])', 'g'), ' '); }); });
      leftover = leftover.replace(/\b(?:ke|ki|ka|ko|me|mein|se|show|list|display|give|me|dikhao|dikhaiye|batao|bataiye|dikha|nikalo|nikaliye|please|all|sabhi|saare|sare|employees|rows|the|of|in|from|and|aur|only|sirf|wale|wali|wala|female|male|district|designation|level|gender)\b/g, ' ').replace(/\s+/g, ' ').trim();
      if (leftover === '' && (people || Object.keys(vals).length >= 1)) return { kind: 'list', vals: vals };
    }

    // who / top N / bottom N by pay
    if (sal >= 0 && saidSalary && dir && !/\b(?:each|every|wise|average|total|sum)\b/.test(t) && !(many && !N) && ((N && (people || grp < 0)) || (who && grp < 0))) return { kind: 'people', dir: dir, n: N || 1, sal: sal, vals: vals };
    // which district / designation … has the most or fewest people
    if (who && grp >= 0 && dir && !saidSalary && !/\b(?:average|total|sum|salary)\b/.test(t) && (people || many || !N)) {
      var gh = String(ctx.H[grp]).toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), left = t.replace(new RegExp('\\b' + gh + '\\b', 'g'), ' ').replace(/\b(?:which|highest|lowest|employees|howmany|district|designation|level|gender|the|has|have|in|of|by|each|are|there|most|fewest|least|rows|row|records|entries|number|count|a|an|file|data|is|biggest|largest|smallest|only|and|aur|ke|ki|ka|me|mein|hisab|se|wise|female|male)\b/g, ' ');
      Object.keys(vals).forEach(function (k) { vals[k].forEach(function (v) { left = left.replace(new RegExp('(^|[^a-z0-9])' + String(v).toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?=$|[^a-z0-9])', 'g'), ' '); }); });
      if (left.replace(/[^a-zऀ-ॿ]+/g, ' ').trim() === '') return { kind: 'group', dir: dir, grp: grp, vals: vals };   // a measure we do not know (sales, transactions) is the general reader’s
    }

    // a ratio of two values: “female aur male ka ratio”, “ratio of SI to ASI”
    var rk = Object.keys(vals).filter(function (k) { return vals[k].length >= 2; });
    if (/\bratio\b/.test(t) && rk.length === 1 && Object.keys(vals).length === 1 && !/\b(?:average|total|salary)\b/.test(t)) return { kind: 'ratio', col: +rk[0], values: vals[rk[0]].slice(0, 2) };

    // several values of one column: “SI aur ASI kitne hain”
    var vk = Object.keys(vals), multi = vk.filter(function (k) { return vals[k].length >= 2; });
    if (many && multi.length === 1 && vk.length === 1 && !/\b(?:average|total|sum|salary|neither|nor|except|excluding|without|other\s+than|not)\b/.test(t)) return { kind: 'multi', col: +multi[0], values: vals[multi[0]] };

    return null;
  }

  // ---------------------------------------------------------------- answering
  // a sentence handed on to the general reader must not be picked up by this skill again
  var busy = false;
  function delegate(sentence, ctx) { busy = true; var p = Promise.resolve(); try { p = Promise.resolve(C.api.answer(sentence, ctx)); } catch (e) { busy = false; throw e; } var done = function () { busy = false; }; p.then(done, done); return p; }
  function answer(q, ctx, r, title) {
    var H = ctx.H;
    if (r.kind === 'report') {
      return Promise.resolve(delegate(T('make a dashboard', 'make a dashboard'), ctx)).then(function () {
        S.card(title, S.ok(T('A report here is the dashboard above, saved as a PDF.', 'यहाँ रिपोर्ट का मतलब ऊपर वाला डैशबोर्ड है, जिसे PDF में सहेजा जाता है।')) + S.say(T('Say “download the dashboard as PDF” to get it as a file, or “explain the dashboard” to add a written summary.', 'फ़ाइल के लिए “download the dashboard as PDF” कहें, या लिखित सार के लिए “explain the dashboard”।')));
      });
    }
    if (r.kind === 'dashboard') return Promise.resolve(delegate('make a dashboard' + (r.items ? ' with ' + String(r.items).replace(/\baur\b/gi, 'and').trim() : ''), ctx));
    if (r.kind === 'ask') return Promise.resolve(delegate(r.say, ctx));
    if (r.kind === 'sort') return Promise.resolve(delegate('sort by ' + H[r.col] + (r.desc ? ' descending' : ' ascending'), ctx));
    if (r.kind === 'cmp') {
      var pool2 = rowsWhere(ctx, r.vals), hit2 = pool2.filter(function (i) { var v = num(ctx.R[i][r.sal]); return v !== null && (r.op === 'lt' ? v < r.value : v > r.value); });
      S.card(title, S.say(T('I understood: count the rows where “' + H[r.sal] + '” is ' + (r.op === 'lt' ? 'below ' : 'above ') + S.plain(r.value) + '.', '“' + H[r.sal] + '” ' + S.plain(r.value) + (r.op === 'lt' ? ' से कम' : ' से अधिक') + ' वाली पंक्तियाँ गिनें।')) + '<div class="ch-big">' + S.plain(hit2.length) + '<span class="ch-say"> ' + esc(T('of ' + S.plain(pool2.length) + ' (' + pct(hit2.length, pool2.length) + ')', S.plain(pool2.length) + ' में से (' + pct(hit2.length, pool2.length) + ')')) + '</span></div>' + (hit2.length ? table(ctx, hit2.slice().sort(function (a, b) { return num(ctx.R[a][r.sal]) - num(ctx.R[b][r.sal]); }), showCols(ctx, [r.sal]), 10) : '') + used(ctx, '“' + H[r.sal] + '”'));
      return Promise.resolve();
    }
    if (r.kind === 'gap') return Promise.resolve(delegate('gender gap in ' + String(H[P.salaryCol(ctx)] || 'pay') + ' at the same level', ctx));
    if (r.kind === 'list') {
      var got = rowsWhere(ctx, r.vals), say2 = Object.keys(r.vals).map(function (k) { return '“' + H[+k] + '” = ' + r.vals[k].join('/'); }).join(T(' and ', ' और '));
      S.card(title, S.say(T('I understood: list the rows where ' + say2 + '.', 'मैंने समझा: ' + say2 + ' वाली पंक्तियाँ दिखाएँ।')) + '<div class="ch-big">' + S.plain(got.length) + '<span class="ch-say"> ' + esc(T('of ' + S.plain(ctx.R.length) + ' (' + pct(got.length, ctx.R.length) + ')', S.plain(ctx.R.length) + ' में से (' + pct(got.length, ctx.R.length) + ')')) + '</span></div>' + (got.length ? table(ctx, got, showCols(ctx, Object.keys(r.vals).map(Number)), 15) : '') + used(ctx));
      return Promise.resolve();
    }
    if (r.kind === 'colchart') {
      var nm = H[r.col], ph = numCol(ctx, r.col) && distinct(ctx, r.col) > 12 ? 'distribution of ' + nm : r.type + ' chart of how many rows in each ' + nm;
      return Promise.resolve(delegate(ph, ctx));
    }
    if (r.kind === 'extreme') {
      var pool3 = rowsWhere(ctx, r.vals).filter(function (i) { return pdate(ctx.R[i][r.dcol]); });
      if (!pool3.length) { S.card(title, S.say(T('No row has a readable date in “' + H[r.dcol] + '”.', '“' + H[r.dcol] + '” में किसी पंक्ति की तारीख़ पढ़ी नहीं जा सकी।'))); return Promise.resolve(); }
      pool3.sort(function (a, b) { var d = pdate(ctx.R[a][r.dcol]) - pdate(ctx.R[b][r.dcol]); return r.which === 'old' ? d : -d; });
      var edgeT = pdate(ctx.R[pool3[0]][r.dcol]).getTime(), show3 = r.n > 1 ? pool3.slice(0, r.n) : pool3.filter(function (i) { return pdate(ctx.R[i][r.dcol]).getTime() === edgeT; }), cs = showCols(ctx, [r.dcol]);
      S.card(title, S.head(T((r.which === 'old' ? 'Earliest' : 'Latest') + ' “' + H[r.dcol] + '”' + (r.n > 1 ? ' — ' + r.n + ' people' : ''), (r.which === 'old' ? 'सबसे पुरानी' : 'सबसे नई') + ' “' + H[r.dcol] + '”' + (r.n > 1 ? ' — ' + r.n + ' लोग' : ''))) + (r.n > 1 ? '' : '<div class="ch-big">' + esc(String(ctx.R[pool3[0]][r.dcol])) + '</div>') + table(ctx, show3, cs, 50) + (r.n === 1 && show3.length > 1 ? S.say(T(show3.length + ' people share this date.', show3.length + ' लोगों की यही तारीख़ है।')) : '') + used(ctx, '“' + H[r.dcol] + '”'));
      return Promise.resolve();
    }
    if (r.kind === 'year') {
      var keep = rowsWhere(ctx, r.vals), conf = Object.keys(r.vals).map(function (k) { return '“' + H[+k] + '” = ' + r.vals[k].join('/'); }), hit = keep.filter(function (i) { var d = pdate(ctx.R[i][r.dcol]); if (!d) return false; var y = d.getFullYear(); return r.mode === 'after' ? (r.sinceIncl ? y >= r.y1 : y > r.y1) : r.mode === 'before' ? (r.beforeIncl ? y <= r.y1 : y < r.y1) : r.mode === 'between' ? (y >= r.y1 && y <= r.y2) : y === r.y1; });
      var said = r.mode === 'after' ? T((r.sinceIncl ? 'in ' + r.y1 + ' or later' : 'after ' + r.y1), (r.sinceIncl ? r.y1 + ' या उसके बाद' : r.y1 + ' के बाद')) : r.mode === 'before' ? (r.beforeIncl ? T('in ' + r.y1 + ' or earlier', r.y1 + ' या उससे पहले') : T('before ' + r.y1, r.y1 + ' से पहले')) : r.mode === 'between' ? T('between ' + r.y1 + ' and ' + r.y2, r.y1 + ' से ' + r.y2 + ' के बीच') : T('in ' + r.y1, r.y1 + ' में');
      var cs2 = showCols(ctx, [r.dcol]);
      S.card(title, S.say(T('I understood: ', 'मैंने समझा: ') + T('count the rows where “' + H[r.dcol] + '” is ' + said + (conf.length ? ' and ' + conf.join(' and ') : '') + '.', '“' + H[r.dcol] + '” ' + said + (conf.length ? ' और ' + conf.join(' और ') : '') + ' वाली पंक्तियाँ गिनें।')) + '<div class="ch-big">' + S.plain(hit.length) + '<span class="ch-say"> ' + esc(T('of ' + S.plain(keep.length) + ' (' + pct(hit.length, keep.length) + ')', S.plain(keep.length) + ' में से (' + pct(hit.length, keep.length) + ')')) + '</span></div>' + (hit.length ? table(ctx, hit, cs2, 15) : '') + used(ctx, '“' + H[r.dcol] + '”'));
      return Promise.resolve();
    }
    if (r.kind === 'people') {
      var pool = rowsWhere(ctx, r.vals).filter(function (i) { return num(ctx.R[i][r.sal]) !== null; });
      if (!pool.length) { S.card(title, S.say(T('No row has a number in “' + H[r.sal] + '”.', '“' + H[r.sal] + '” में किसी पंक्ति में संख्या नहीं है।'))); return Promise.resolve(); }
      pool.sort(function (a, b) { var d = num(ctx.R[a][r.sal]) - num(ctx.R[b][r.sal]); return r.dir === 'high' ? -d : d; });
      var show = pool.slice(0, r.n), edge = num(ctx.R[show[show.length - 1]][r.sal]);
      var tied = r.n === 1 ? pool.filter(function (i) { return num(ctx.R[i][r.sal]) === edge; }) : null; if (tied && tied.length > 1) show = tied;
      var cs3 = showCols(ctx, [r.sal]), word = r.dir === 'high' ? T('highest', 'सबसे अधिक') : T('lowest', 'सबसे कम');
      S.card(title, S.say(T('I understood: the ' + (r.n > 1 ? r.n + ' people with the ' : 'person with the ') + word + ' “' + H[r.sal] + '”', '“' + H[r.sal] + '” ' + word + ' वाले ' + (r.n > 1 ? r.n + ' लोग' : 'व्यक्ति'))) + table(ctx, show, cs3, 50) + (tied && tied.length > 1 ? S.say(T(tied.length + ' people are tied at ' + S.plain(edge) + '.', tied.length + ' लोग ' + S.plain(edge) + ' पर बराबर हैं।')) : '') + used(ctx, '“' + H[r.sal] + '”' + (Object.keys(r.vals).length ? ' · ' + T('only ', 'केवल ') + Object.keys(r.vals).map(function (k) { return r.vals[k].join('/'); }).join(', ') : '')));
      return Promise.resolve();
    }
    if (r.kind === 'group') {
      var inScope = rowsWhere(ctx, r.vals), cnt = {}, order = []; inScope.forEach(function (i) { var v = String(ctx.R[i][r.grp] == null ? '' : ctx.R[i][r.grp]).trim(); if (v === '') return; if (!(v in cnt)) { cnt[v] = 0; order.push(v); } cnt[v]++; });
      order.sort(function (a, b) { return r.dir === 'high' ? cnt[b] - cnt[a] : cnt[a] - cnt[b]; });
      if (!order.length) { S.card(title, S.say(T('“' + H[r.grp] + '” has no values.', '“' + H[r.grp] + '” में कोई मान नहीं।'))); return Promise.resolve(); }
      var topv = cnt[order[0]], winners = order.filter(function (v) { return cnt[v] === topv; }), tot = order.reduce(function (a, v) { return a + cnt[v]; }, 0);
      var line = winners.length === 1 ? T('“' + winners[0] + '” has the ' + (r.dir === 'high' ? 'most' : 'fewest') + ' (' + S.plain(topv) + ' of ' + S.plain(tot) + ', ' + pct(topv, tot) + ').', '“' + winners[0] + '” में सबसे ' + (r.dir === 'high' ? 'ज़्यादा' : 'कम') + ' हैं (' + S.plain(tot) + ' में से ' + S.plain(topv) + ', ' + pct(topv, tot) + ')।') : T(winners.length + ' values of “' + H[r.grp] + '” are tied at ' + S.plain(topv) + ': ' + winners.slice(0, 8).join(', ') + '.', winners.length + ' मान ' + S.plain(topv) + ' पर बराबर हैं: ' + winners.slice(0, 8).join(', ') + '।');
      var body = '<table class="ch-tbl"><tr><th>' + esc(H[r.grp]) + '</th><th>' + esc(T('Rows', 'पंक्तियाँ')) + '</th><th>%</th></tr>' + order.slice(0, 15).map(function (v) { return '<tr><td>' + esc(v) + '</td><td class="num">' + S.plain(cnt[v]) + '</td><td class="num">' + pct(cnt[v], tot) + '</td></tr>'; }).join('') + '</table>' + (order.length > 15 ? S.say(T('Showing 15 of ' + order.length + ' groups.', order.length + ' में से 15 समूह दिखाए गए हैं।')) : '');
      S.card(title, S.say(T('I understood: count the rows in each “' + H[r.grp] + '” and name the ' + (r.dir === 'high' ? 'largest' : 'smallest') + '.', '“' + H[r.grp] + '” के हर मान की पंक्तियाँ गिनकर ' + (r.dir === 'high' ? 'सबसे बड़ा' : 'सबसे छोटा') + ' बताएँ।')) + '<div class="ch-head-line">' + esc(line) + '</div>' + body + used(ctx, '“' + H[r.grp] + '”'));
      return Promise.resolve();
    }
    if (r.kind === 'ratio') {
      var ca = ctx.R.filter(function (x) { return String(x[r.col] == null ? '' : x[r.col]).trim() === r.values[0]; }).length, cb = ctx.R.filter(function (x) { return String(x[r.col] == null ? '' : x[r.col]).trim() === r.values[1]; }).length;
      var g = function (a, b) { while (b) { var tt = a % b; a = b; b = tt; } return a; }, d = g(ca, cb) || 1, ratioText = cb ? (Math.round(ca / cb * 100) / 100) + ' : 1' : '–';
      S.card(title, S.say(T('I understood: compare the number of rows with “' + r.values[0] + '” and “' + r.values[1] + '” in “' + H[r.col] + '”.', '“' + H[r.col] + '” में “' + r.values[0] + '” और “' + r.values[1] + '” की पंक्तियों की तुलना करें।')) + '<div class="ch-big">' + esc(ca ? S.plain(ca / d) + ' : ' + S.plain(cb / d) : '0 : ' + S.plain(cb)) + '</div><table class="ch-tbl"><tr><th>' + esc(H[r.col]) + '</th><th>' + esc(T('Rows', 'पंक्तियाँ')) + '</th><th>%</th></tr><tr><td>' + esc(r.values[0]) + '</td><td class="num">' + S.plain(ca) + '</td><td class="num">' + pct(ca, ca + cb) + '</td></tr><tr><td>' + esc(r.values[1]) + '</td><td class="num">' + S.plain(cb) + '</td><td class="num">' + pct(cb, ca + cb) + '</td></tr></table>' + S.say(T('That is ' + ratioText.replace(' : 1', '') + ' of “' + r.values[0] + '” for every one of “' + r.values[1] + '”.', 'यानी “' + r.values[1] + '” के हर एक पर “' + r.values[0] + '” के ' + ratioText.replace(' : 1', ''))) + used(ctx, '“' + H[r.col] + '”'));
      return Promise.resolve();
    }
    if (r.kind === 'multi') {
      var base = ctx.R.length, rows = r.values.map(function (v) { return [v, ctx.R.filter(function (x) { return String(x[r.col] == null ? '' : x[r.col]).trim() === v; }).length]; }), sum = rows.reduce(function (a, x) { return a + x[1]; }, 0);
      S.card(title, S.say(T('I understood: count the rows for each of these values of “' + H[r.col] + '”.', '“' + H[r.col] + '” के इन मानों में से हर एक की पंक्तियाँ गिनें।')) + '<table class="ch-tbl"><tr><th>' + esc(H[r.col]) + '</th><th>' + esc(T('Rows', 'पंक्तियाँ')) + '</th><th>%</th></tr>' + rows.map(function (x) { return '<tr><td>' + esc(x[0]) + '</td><td class="num">' + S.plain(x[1]) + '</td><td class="num">' + pct(x[1], base) + '</td></tr>'; }).join('') + '<tr><td><b>' + esc(T('Together', 'कुल')) + '</b></td><td class="num"><b>' + S.plain(sum) + '</b></td><td class="num"><b>' + pct(sum, base) + '</b></td></tr></table>' + used(ctx, '“' + H[r.col] + '”'));
      return Promise.resolve();
    }
    return Promise.resolve();
  }
  S.add({ name: 'people', read: read, answer: answer });
})(typeof window !== 'undefined' ? window : globalThis);
