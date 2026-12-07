// =====================================================================
//  Chat agent: plain-language instructions that DO something to the table
//  ("take the first 100 rows, average of column I, and where column E is above that, colour column D blue").
//
//  An instruction is read into a small PLAN, never into code:
//    scope  - which rows (all / first N / last N / rows a..b; in the order shown on screen)
//    lets   - numbers worked out first (average, total, min, max, median, count of a column over the scope)
//    conds  - which rows qualify (column above / below / equal to a number, a worked-out value, another column,
//             a value of the file, empty / not empty, contains)
//    action - what to do with them: colour cells or whole rows, bold, show only these rows, add a Yes/No
//             column, write a value, delete rows, sort, download, or just count and report
//  The plan is shown back in plain words with the real numbers BEFORE anything changes; the person presses
//  "Do it", and the change is one Undo step and one line in the steps log. Columns may be named by their
//  Excel letter (column D), by name, or in Hindi / Hinglish. Pure functions (read, evaluate, describe) are
//  separate from the part that changes the grid, so they can be tested without a browser.
// =====================================================================
(function (root) {
  'use strict';
  var STL = root.STL = root.STL || {};
  var AG = STL.agent = {};
  function s(x) { return x == null ? '' : String(x); }
  function num(v) {
    if (STL.charts && STL.charts.num) return STL.charts.num(v);
    var t = s(v).replace(/[,₹\s]/g, ''); return t === '' || isNaN(+t) ? null : +t;
  }
  var DEV_DIGITS = /[०-९]/g;
  function asciiDigits(t) { return t.replace(DEV_DIGITS, function (d) { return String(d.charCodeAt(0) - 0x966); }); }
  function bare(t) { t = s(t); return t.normalize ? t.normalize('NFD').replace(/़/g, '').normalize('NFC') : t; }
  function lowName(t) { return bare(t).toLowerCase().replace(/[_\-.]+/g, ' ').replace(/\s+/g, ' ').trim(); }
  // the same normalising, one character at a time, keeping where each character came from
  function normMap(t) {
    var out = '', map = [];
    for (var i = 0; i < t.length; i++) {
      var c = t[i], n = c === '\u093C' ? '' : (c.normalize ? c.normalize('NFD').replace(/\u093C/g, '').normalize('NFC') : c).toLowerCase().replace(/[_\-.]/g, ' ');
      for (var k = 0; k < n.length; k++) { out += n[k]; map.push(i); }
    }
    map.push(t.length);
    return { s: out, at: function (k) { return map[Math.min(k, map.length - 1)]; } };
  }
  function esc(t) { return s(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  // ------------------------------------------------------------------ column letters
  AG.letter = function (i) { var t = ''; i = i + 1; while (i > 0) { var m = (i - 1) % 26; t = String.fromCharCode(65 + m) + t; i = Math.floor((i - 1) / 26); } return t; };
  function letterIdx(L) { L = L.toUpperCase(); var n = 0; for (var k = 0; k < L.length; k++) n = n * 26 + (L.charCodeAt(k) - 64); return n - 1; }
  var NOT_LETTER = { OF: 1, IN: 1, ME: 1, KA: 1, KI: 1, KE: 1, SE: 1, IS: 1, TO: 1, AT: 1, ON: 1, BY: 1, AS: 1, OR: 1, IF: 1, BE: 1, NO: 1, KO: 1, PE: 1, HE: 1, HO: 1, AN: 1, ID: 1 };

  // ------------------------------------------------------------------ colours (6-digit hex so the Excel export keeps them)
  var COLORS = [
    [/\b(blue|neela|neeli|nila|nili|neelaa)\b|नीला|नीली|नीले/i, 'blue', '#9DC3E6', '#1F4E9E'],
    [/\b(red|laal|lal)\b|लाल/i, 'red', '#F4B6B6', '#C00000'],
    [/\b(green|hara|hari|hare)\b|हरा|हरी|हरे/i, 'green', '#B7E1CD', '#1E7B34'],
    [/\b(yellow|peela|peeli|pila|pili)\b|पीला|पीली|पीले/i, 'yellow', '#FFF2A8', '#9C6500'],
    [/\b(orange|narangi|santri)\b|नारंगी/i, 'orange', '#FFD8A8', '#C55A11'],
    [/\b(pink|gulabi)\b|गुलाबी/i, 'pink', '#F9C6DE', '#B0306A'],
    [/\b(purple|violet|baingani|jamuni)\b|बैंगनी|जामुनी/i, 'purple', '#D9C8F5', '#6A3FB5'],
    [/\b(gr[ae]y|grey|slaty|dhoosar)\b|स्लेटी|धूसर/i, 'grey', '#D9D9D9', '#404040']
  ];
  var COLOR_HI = { blue: 'नीला', red: 'लाल', green: 'हरा', yellow: 'पीला', orange: 'नारंगी', pink: 'गुलाबी', purple: 'बैंगनी', grey: 'स्लेटी' };
  function findColor(t) { for (var i = 0; i < COLORS.length; i++) if (COLORS[i][0].test(t)) return { name: COLORS[i][1], bg: COLORS[i][2], fg: COLORS[i][3] }; return null; }

  // words of the instruction itself: never a column on their own ("above" is not the column "Above Avg")
  var CMDWORD = {}; ('above below over under more less than equal equals greater lower higher least most average mean median total maximum minimum count number value values ' +
    'where when which with without from into rows records entries first last take check find show only colour color highlight paint mark bold delete remove write sort order ' +
    'column columns table file data sheet blue green yellow orange pink purple grey gray whole entire empty blank contains every each same then also that this those these them ' +
    'jahan wahan pehle pehli aakhri ausat karo hatao likho dikhao zyada jyada sirf').split(' ').forEach(function (w) { CMDWORD[w] = 1; });
  // ------------------------------------------------------------------ where the text names a column
  var COLWORD = '(?:columns?|colum|coloumn|colmn|cols?|कॉलम|कालम|कोलम|stambh|स्तंभ)';
  AG.refs = function (text, H) {
    var out = [], taken = [];
    function free(a, b) { return !taken.some(function (t) { return a < t[1] && b > t[0]; }); }
    function add(col, a, b, how) { if (col < 0 || col >= H.length || !free(a, b)) return; taken.push([a, b]); out.push({ col: col, at: a, end: b, how: how }); }
    var m, re;
    // "column D", "col D", "कॉलम D", "column 100 E" (a stray number before the letter)
    re = new RegExp(COLWORD + '\\s*(?:no\\.?\\s*|number\\s*)?(?:\\d+\\s+)?([A-Za-z]{1,2})(?![A-Za-z\\u0900-\\u097F])', 'gi');
    while ((m = re.exec(text))) { var L = m[1].toUpperCase(); if (NOT_LETTER[L] || (m[1].length === 1 && m[1] === 'a' && !/^\s*(?:column|col)/i.test(m[0]))) continue; add(letterIdx(L), m.index, m.index + m[0].length, 'letter'); }
    // "D column", "E कॉलम" (capital letters only, so "add a column" is not column A)
    re = new RegExp('(?:^|[^A-Za-z])([A-Z]{1,2})\\s*' + COLWORD, 'g');
    while ((m = re.exec(text))) { if (NOT_LETTER[m[1]]) continue; var a = m.index + m[0].indexOf(m[1]); add(letterIdx(m[1]), a, m.index + m[0].length, 'letter'); }
    // by name: the longest names first, so "Bill Amount" wins over "Amount"
    var nm = normMap(text), low = nm.s, order = H.map(function (h, i) { return i; }).sort(function (x, y) { return s(H[y]).length - s(H[x]).length; });
    order.forEach(function (i) {
      var n = lowName(H[i]); if (n.length < 2) return;
      var from = 0, k;
      while ((k = low.indexOf(n, from)) >= 0) {
        var before = k === 0 ? ' ' : low[k - 1], after = low[k + n.length] || ' ';
        if (!/[a-z0-9\u0900-\u097F]/.test(before) && !/[a-z0-9]/.test(after)) add(i, nm.at(k), nm.at(k + n.length), 'name');
        from = k + n.length;
      }
    });
    // one word of a longer name, when only that column has it ("amount" for Bill_Amount)
    var words = {}; H.forEach(function (h, i) { lowName(h).split(' ').forEach(function (w) { if (w.length >= 4) (words[w] = words[w] || []).push(i); }); });
    re = /[a-z\u0900-\u097F]{4,}/g;
    while ((m = re.exec(low))) { var c = words[m[0]]; if (c && c.length === 1 && !CMDWORD[m[0]]) add(c[0], nm.at(m.index), nm.at(m.index + m[0].length), 'word'); }
    return out.sort(function (x, y) { return x.at - y.at; });
  };

  // ------------------------------------------------------------------ reading an instruction
  var AGG = [
    [/\b(av[ae]r[ae]?ge?|avg|averge|avrage|avarage|averages|mean|ausat|ausatan)\b|औसत/i, 'avg'],
    [/\b(sum|total|kul|jod|yog)\b|योग|कुल|जोड़/i, 'sum'],
    [/\b(max|maximum|highest|largest|sabse zyada|sabse jyada|adhiktam)\b|अधिकतम/i, 'max'],
    [/\b(min|minimum|lowest|smallest|nyuntam)\b|न्यूनतम/i, 'min'],
    [/\b(median|madhyika|madhyak)\b|माध्यिका|माध्यक/i, 'median']
  ];
  var CMP = [
    // English: column … above / more than … value
    { re: /(?:is\s+|are\s+|was\s+)?(?:greater\s+than\s+or\s+equal\s+to|at\s+least|>=|≥|not\s+less\s+than)/gi, op: 'ge' },
    { re: /(?:is\s+|are\s+|was\s+)?(?:less\s+than\s+or\s+equal\s+to|at\s+most|<=|≤|not\s+more\s+than)/gi, op: 'le' },
    { re: /(?:is\s+|are\s+|was\s+)?(?:above|greater\s+than|more\s+than|higher\s+than|bigger\s+than|over|exceeds?|exceeding|>)/gi, op: 'gt' },
    { re: /(?:is\s+|are\s+|was\s+)?(?:below|less\s+than|lower\s+than|smaller\s+than|under|<)/gi, op: 'lt' },
    { re: /(?:is\s+|are\s+)?(?:not\s+equal\s+to|!=|≠|is\s+not)\s/gi, op: 'ne' },
    { re: /(?:is\s+|are\s+)?(?:equal\s+to|equals|=)/gi, op: 'eq' },
    // Hindi / Hinglish: value se zyada / से अधिक (the value comes before "se")
    { re: /(?:se|से)\s+(?:zyada|jyada|jada|adhik|upar|bada|badi|bade|uppar)\b|(?:से)\s*(?:ज़्यादा|ज्यादा|अधिक|ऊपर|बड़ा|बड़ी|बड़े)/gi, op: 'gt', pre: true },
    { re: /(?:se|से)\s+(?:kam|neeche|niche|chhota|chota|chhoti)\b|(?:से)\s*(?:कम|नीचे|छोटा|छोटी|छोटे)/gi, op: 'lt', pre: true },
    { re: /(?:ke|के)\s+(?:barabar|baraabar)\b|के\s*बराबर/gi, op: 'eq', pre: true }
  ];
  var REFWORD = /^\s*(?:that|it|this|the\s+average|average|avg|mean|the\s+mean|the\s+value|that\s+value|that\s+number|is|us|usse|isse|उस|इस|उससे|इससे|औसत|ausat)\b/i;
  var REFWORD_PRE = /(?:that|it|this|average|avg|mean|us|is|उस|इस|औसत|ausat)\s*$/i;

  function blank(t, a, b) { return t.slice(0, a) + t.slice(a, b).replace(/[^\n]/g, ' ') + t.slice(b); }

  AG.scope = function (t) {
    var m, R = '(?:rows?|records?|entries|entry|lines?|pankti(?:yon|yan|yaan|yo)?|panktiyon|line|row\\s*s|पंक्ति(?:यों|याँ|यां|यो)?|पंक्तियों|रिकॉर्ड|रिकार्ड|एंट्री)';
    if ((m = new RegExp('\\b(?:rows?|पंक्ति(?:यों|याँ)?)\\s*(\\d+)\\s*(?:to|-|–|se|से|till|tak)\\s*(\\d+)(?:\\s*(?:tak|तक))?', 'i').exec(t)))
      return { kind: 'range', from: +m[1], to: +m[2], at: m.index, end: m.index + m[0].length };
    if ((m = new RegExp('(?:\\bfirst|\\btop|\\bpehl[ei]|\\bpahl[ei]|\\bshuru\\s+ki|\\bstarting|पहली|पहले|शुरू\\s*की|शुरुआती)\\s*(\\d+)\\s*' + R, 'i').exec(t)))
      return { kind: 'first', n: +m[1], at: m.index, end: m.index + m[0].length };
    if ((m = new RegExp('(?:\\blast|\\bbottom|\\baakhir[ie]|\\bakhir[ie]|\\bantim|आख़िरी|आखिरी|अंतिम)\\s*(\\d+)\\s*' + R, 'i').exec(t)))
      return { kind: 'last', n: +m[1], at: m.index, end: m.index + m[0].length };
    if ((m = new RegExp('(\\d+)\\s*' + R + '\\s*(?:from\\s+(?:the\\s+)?top|upar\\s+se|ऊपर\\s+से)', 'i').exec(t)))
      return { kind: 'first', n: +m[1], at: m.index, end: m.index + m[0].length };
    return { kind: 'all' };
  };

  var UNFILTER = /\b(show|bring\s+back|display)\s+(?:me\s+)?(?:all|every|the\s+whole|the\s+full)\s*(?:the\s+)?(?:rows?|data|table|file|records?)?(?:\s+again)?\b|\b(clear|remove|reset|cancel|undo|hatao|hata\s*do)\s+(?:the\s+|all\s+)?(?:filters?|filtering)\b|\bfilters?\s+(hatao|hata\s*do|clear|remove|band\s+karo)\b|\b(sab|saari|sari|sabhi|poori|puri)\s+(?:rows?|panktiyan|panktiya|data|file|table)?\s*(?:wapas\s+)?(dikhao|dikha\s*do)\b|सभी\s*(?:पंक्तियाँ|पंक्तियां|रिकॉर्ड|डेटा)?\s*(?:वापस\s*)?दिखा|सारी\s*(?:पंक्तियाँ|पंक्तियां)?\s*दिखा|फ़िल्टर\s*हटा|फिल्टर\s*हटा/i;
  AG.UNFILTER = UNFILTER;
  function actionOf(t, low) {
    if (UNFILTER.test(t)) return { kind: 'unfilter' };
    if (/\b(remove|clear|hatao|hata\s+do|mita\s*do|undo)\b.{0,25}\b(highlight|colou?rs?|formatting|rang)\b|रंग\s*(?:हटा|मिटा)/i.test(t)) return { kind: 'clear' };
    if (/\b(delete|remove|drop|erase|hatao|hata\s*do|mitao|mita\s*do)\b|हटाओ|हटा\s*दो|हटाएँ|मिटाओ|मिटा\s*दो/i.test(t)) return { kind: 'delete' };
    if (/\b(sort|arrange|order\s+by|kram\s+me|kram\s+se|tartib)\b|क्रम\s*(?:में|से)|छाँटो/i.test(t)) return { kind: 'sort', dir: /\b(desc|descending|largest\s+first|highest\s+first|bade\s+se\s+chhota|ghatte|zyada\s+se\s+kam)\b|घटते|बड़े\s*से\s*छोटे/i.test(t) ? 'desc' : 'asc' };
    if (/\b(bold|mota|gehra|gaadha)\b|मोटा|बोल्ड|गहरा/i.test(t)) return { kind: 'bold' };
    if (/\b(highlight|colou?r|paint|shade|fill\s+colou?r|rang|rango|rangna|rang\s+do)\b|रंग|रंगो|रंग\s*दो|हाइलाइट/i.test(t) || (findColor(t) && /\b(karo|kar\s+do|kardo|make|mark|turn)\b|करो|कर\s*दो|करें/i.test(t))) return { kind: 'color' };
    if (/\b(add|create|make|new|naya|nayi|banao|bana\s+do|jodo)\b[^.]{0,30}\b(column|col|kolam)\b|नया\s*कॉलम|कॉलम\s*(?:जोड़|बनाओ)|\b(flag|label|tag)\b|\bmark\s+(?:them|these|those|rows?)?\s*(?:as|with)\b/i.test(t)) return { kind: 'flag' };
    if (/\b(set|write|put|enter|replace\s+with|likho|likh\s+do|daalo|daal\s+do|bhar\s+do|bharo)\b|लिखो|लिख\s*दो|लिखें|भरो|डालो/i.test(t)) return { kind: 'set' };
    if (/\b(show\s+only|only\s+show|filter|keep\s+only|sirf\s+.{0,40}\s*dikhao|sirf\s+ye|bas\s+.{0,40}dikhao)\b|केवल\s.{0,40}दिखा|सिर्फ़?\s.{0,40}दिखा|फ़िल्टर|फिल्टर/i.test(t)) return { kind: 'filter' };
    if (/\b(download|export|save\s+as|excel\s+me|csv)\b|डाउनलोड|सहेज/i.test(t)) return { kind: 'download' };
    if (/\b(how\s+many|count|kitne|kitni|ginti|gino)\b|कितने|कितनी|गिनती|गिनो/i.test(t)) return { kind: 'count' };
    return null;
  }

  // "add a column Total = Qty * Rate", "Qty aur Rate ka guna", "Amount ka 10 percent"
  var OPS = [[/^\s*(?:\*|x|×|times|multiplied\s+by|into|guna|गुणा)\s*$/i, 'mul'], [/^\s*(?:\/|÷|divided\s+by|by|bhag|भाग)\s*$/i, 'div'], [/^\s*(?:\+|plus|jod|जोड़)\s*$/i, 'add'], [/^\s*(?:-|−|minus|ghata|घटा)\s*$/i, 'sub']];
  // the name given to a new column: "new column Remarks", "column called Follow up", "नए कॉलम टिप्पणी में"
  var NEWCOL_EN = /\b(?:(?:a|the)\s+)?(?:new\s+)?(?:column|col|kolam)\s+(?:called\s+|named\s+)?["'“]?([A-Za-z\u0900-\u097F][\w\u0900-\u097F]*(?:[ _][A-Za-z\u0900-\u097F][\w\u0900-\u097F]*)?)["'”]?(?=\s+(?:with|where|for|jahan|and|aur|if|when|marking|having|containing|whose)\b|\s*$|\s*[,.;])/i;
  var NEWCOL_HI = /(?:नए|नया|नई|new|naya|naye|nayi)\s+(?:कॉलम|कालम|column|kolam)\s+["'“]?([\u0900-\u097FA-Za-z][\w\u0900-\u097F]*(?:[ _][\u0900-\u097FA-Za-z][\w\u0900-\u097F]*)?)["'”]?\s+(?:में|me|mein|in)(?=\s|$)/i;
  var COLSTOP = /^(with|where|for|and|called|named|in|to|of|the|a|jodo|banao|जोड़ो|जोड़ें|बनाओ|में|का|की|के|which|that|for)$/i;
  function readCalc(t, raw, refs, ctx) {
    // ("विभाग" holds "भाग": the Hindi words must stand alone)
    if (!/\b(add|new|create|make|naya|nayi|banao|column\s+(?:called|named))\b|नया|बनाओ|=|\b(guna|ghata|bhag)\b|(?:^|[^\u0900-\u097F])(?:गुणा|भाग|घटा)(?![\u0900-\u097F])/i.test(t)) return null;
    var textCol = function (r) { var c = ctx && ctx.cat && ctx.cat[r.col]; return !!(c && !c.numeric && !c.date); };
    for (var i = 0; i < refs.length; i++) {
      var a = refs[i], rest = t.slice(a.end), b = refs[i + 1], op = null, other = null, used = [a];
      if (textCol(a)) continue;                                                // arithmetic needs numbers: "average salary by department" is a question
      if (b && textCol(b)) b = null;
      var mn = /^\s*(\*|x|×|times|multiplied\s+by|into|\/|÷|divided\s+by|\+|plus|-|−|minus)\s*(-?\d+(?:\.\d+)?)\b/i.exec(rest);
      if (b && b.at - a.end <= 22) { var mid = t.slice(a.end, b.at); OPS.forEach(function (o) { if (!op && o[0].test(mid)) op = o[1]; }); if (op) { other = { col: b.col }; used.push(b); } }
      if (!op && mn) { OPS.forEach(function (o) { if (!op && o[0].test(mn[1])) op = o[1]; }); other = { value: +mn[2] }; }
      if (!op && b && /^\s*(?:aur|and|और)\s*$/i.test(t.slice(a.end, b.at))) {        // "Qty aur Rate ka guna", "Qty और Rate का अंतर"
        var after = t.slice(b.end, b.end + 30), w = /^\s*(?:ka|ki|का|की)?\s*(guna|gunaa|product|गुणा|गुणनफल|jod|joda|yog|sum|जोड़|योग|antar|difference|अंतर|bhag|भाग)/i.exec(after);
        if (w) { op = /guna|product|गुणा|गुणनफल/i.test(w[1]) ? 'mul' : /jod|yog|sum|जोड़|योग/i.test(w[1]) ? 'add' : /antar|difference|अंतर/i.test(w[1]) ? 'sub' : 'div'; other = { col: b.col }; used.push(b); }
      }
      if (!op) { var pc = /^\s*(?:ka|ki|का|की|of)?\s*(\d+(?:\.\d+)?)\s*(?:%|percent|pratishat|प्रतिशत)/i.exec(rest) || null; var pb = /(\d+(?:\.\d+)?)\s*(?:%|percent|pratishat|प्रतिशत)\s*(?:of|ka|का)\s*$/i.exec(t.slice(Math.max(0, a.at - 20), a.at)); if (pc || pb) { op = 'mul'; other = { value: +(pc || pb)[1] / 100 }; } }
      if (op) {
        var nm = /\b(?:called|named|name|naam)\s+"?([^",.;=]+?)"?(?=\s*(?:=|as|where|with|jahan|$|[",.;]))/i.exec(raw) || /(?:column|col|कॉलम)\s+"?([A-Za-z\u0900-\u097F][\w\u0900-\u097F ]{0,25}?)"?\s*=/i.exec(raw) || /"([^"]{1,40})"/.exec(raw);
        var eqAt = t.lastIndexOf('=', a.at), from = eqAt >= 0 && a.at - eqAt <= 4 ? eqAt : a.at, to = Math.max(used[used.length - 1].end, mn ? a.end + mn.index + mn[0].length : 0, pc ? a.end + pc.index + pc[0].length : 0);
        return { action: { kind: 'calc', a: a.col, op: op, b: other, name: nm ? nm[1].trim() : null }, refs: used, span: [from, to] };
      }
    }
    return null;
  }

  // "add a column Age Group with below 18, 18 to 59 and 60 and above" / "आयु के समूह: 18 से कम, 18-59, 60 और अधिक"
  function readBands(t, raw, refs, ctx) {
    if (!/\b(group|groups|band|bands|bucket|buckets|categor(?:y|ies)|ranges?|class(?:es)?|slabs?|varg|samooh|samuh|shreni)\b|समूह|श्रेणी|वर्ग|स्लैब/i.test(t)) return null;
    var N = '(\\d[\\d,]*(?:\\.\\d+)?)', specs = [], taken = [];
    var pats = [
      [new RegExp(N + '\\s*(?:to|-|–|se|से|till|tak)\\s*' + N + '(?!\\s*(?:%|percent))', 'gi'), function (m) { return { lo: +m[1].replace(/,/g, ''), hi: +m[2].replace(/,/g, '') }; }],
      [new RegExp('(?:below|under|less\\s+than|upto|up\\s+to|<)\\s*' + N, 'gi'), function (m) { return /up\s*to/i.test(m[0]) ? { lo: null, hi: +m[1].replace(/,/g, '') } : { lo: null, hi: +m[1].replace(/,/g, ''), hiEx: true }; }],
      [new RegExp(N + '\\s*(?:se|से)\\s*(?:kam|कम|neeche|नीचे)', 'gi'), function (m) { return { lo: null, hi: +m[1].replace(/,/g, ''), hiEx: true }; }],
      [new RegExp(N + '\\s*(?:\\+|and\\s+above|and\\s+over|or\\s+more|and\\s+more|or\\s+above|aur\\s+(?:usse\\s+)?(?:zyada|adhik|upar)|और\\s*(?:उससे\\s*)?(?:अधिक|ज़्यादा|ज्यादा|ऊपर))', 'gi'), function (m) { return { lo: +m[1].replace(/,/g, ''), hi: null }; }],
      [new RegExp('(?:above|over|more\\s+than|>)\\s*' + N, 'gi'), function (m) { return { lo: +m[1].replace(/,/g, ''), hi: null, loEx: true }; }],
      [new RegExp(N + '\\s*(?:se|से)\\s*(?:zyada|jyada|adhik|upar|ज़्यादा|ज्यादा|अधिक|ऊपर)', 'gi'), function (m) { return { lo: +m[1].replace(/,/g, ''), hi: null, loEx: true }; }]
    ];
    pats.forEach(function (pt) { var m; pt[0].lastIndex = 0; while ((m = pt[0].exec(t))) { var a = m.index, b = a + m[0].length; if (taken.some(function (x) { return a < x[1] && b > x[0]; })) continue; taken.push([a, b]); var sp = pt[1](m); sp.at = a; specs.push(sp); } });
    if (specs.length < 2) return null;
    specs.sort(function (x, y) { var a = x.lo == null ? -Infinity : x.lo, b = y.lo == null ? -Infinity : y.lo; return a - b || x.at - y.at; });
    var hi = /[ऀ-ॿ]/.test(raw), fmtN = function (x) { return String(x); };
    specs.forEach(function (b) {
      b.label = b.lo == null ? (hi ? fmtN(b.hi) + (b.hiEx ? ' से कम' : ' तक') : (b.hiEx ? 'Below ' : 'Up to ') + fmtN(b.hi))
        : b.hi == null ? (hi ? fmtN(b.lo) + (b.loEx ? ' से अधिक' : ' और अधिक') : (b.loEx ? 'Above ' + fmtN(b.lo) : fmtN(b.lo) + ' and above'))
        : fmtN(b.lo) + '–' + fmtN(b.hi);
    });
    var numRef = refs.filter(function (r) { var c = ctx.cat && ctx.cat[r.col]; return c ? c.numeric : true; })[0];
    var nm = /\b(?:column|col|kolam)\s+(?:called\s+|named\s+)?"?([A-Za-z\u0900-\u097F][\w\u0900-\u097F ]{0,30}?)"?\s*(?:with|having|for|:|=|using|by|from|banao|jodo|where)\b/i.exec(raw) || /\b(?:called|named)\s+"?([^",.;:]{1,30}?)"?\s*(?:with|having|for|:|=|using|by|from|$)/i.exec(raw) || /"([^"]{1,40})"/.exec(raw);
    var dflt = numRef && ctx.H ? s(ctx.H[numRef.col]) + (hi ? ' समूह' : ' group') : null;
    return { kind: 'band', col: numRef ? numRef.col : null, bands: specs.map(function (b) { return { lo: b.lo, hi: b.hi, loEx: !!b.loEx, hiEx: !!b.hiEx, label: b.label }; }), name: nm ? nm[1].trim() : dflt, refAt: numRef ? numRef.at : null, spans: taken };
  }
  // "days between Applied_On and Sanctioned_On", "Sanctioned_On minus Applied_On" (two dates): the number of days
  function isDateCol(ctx, c) { var k = ctx.cat && ctx.cat[c]; return !!(k && k.date); }

  // Read one instruction. ctx = { H, R, cat } (cat: STL.ask catalog, optional; used for values like "Pending")
  AG.read = function (text, ctx) {
    var H = ctx.H, raw = asciiDigits(s(text)).replace(/[“”"']/g, function (c) { return c === "'" ? "'" : '"'; });
    var notes = [], t = raw;
    // roman spellings of Devanagari names ("rashi" -> राशि), using the file's own words
    if (/[a-z]/i.test(t) && H.some(function (h) { return /[ऀ-ॿ]/.test(h); }) && STL.hindi && STL.hindi.hinglish) {
      try { (STL.hindi.hinglish(t, H, ctx.cat).subs || []).forEach(function (x) { if (x.to) t = t.replace(new RegExp('(^|[^a-z])' + x.from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![a-z])', 'i'), function (_, p) { return p + x.to; }); }); } catch (e) { /* only a help */ }
    }
    var scope = AG.scope(t); if (scope.at != null) t = blank(t, scope.at, scope.end);
    // quoted text is a value, not a column or a keyword
    var quoted = []; t = t.replace(/"([^"]{1,80})"|“([^”]{1,80})”|(?:^|\s)'([^']{1,80})'(?=\s|$|[,.;।])/g, function (m0, q1, q2, q3) { var q = q1 || q2 || q3, pre = m0.slice(0, m0.indexOf(q) - 1); quoted.push(q); return pre + '"' + Array(q.length + 1).join(' ') + '"'; });
    var low = t.toLowerCase(), refs = AG.refs(t, H), used = {};
    var action = actionOf(t, low), calc = null, band = action && action.kind === 'unfilter' ? null : readBands(t, raw, refs, ctx);
    if (band) { action = band; if (band.refAt != null) used[band.refAt] = 'calc'; band.spans.forEach(function (sp) { t = blank(t, sp[0], sp[1]); }); delete band.spans; }
    else if (!action || action.kind !== 'unfilter') calc = readCalc(t, raw, refs, ctx);
    var dm = !band && /\b(?:days?|din)\s+(?:between|from|beech|bich)\b|के\s*बीच\s*(?:के\s*)?दिन|\bdays?\s+(?:taken|to)\b/i.exec(t), dr = refs.filter(function (r) { return isDateCol(ctx, r.col); });
    if (dm && dr.length >= 2 && !calc) calc = { action: { kind: 'calc', a: dr[1].col, op: 'sub', b: { col: dr[0].col }, days: true, name: null }, refs: [dr[0], dr[1]], span: [Math.min(dm.index, dr[0].at), dr[1].end] };
    if (calc) {
      if (calc.action.op === 'sub' && calc.action.b && calc.action.b.col != null && isDateCol(ctx, calc.action.a) && isDateCol(ctx, calc.action.b.col)) calc.action.days = true;
      if (calc.action.days && !calc.action.name) { var dn = /\b(?:column|col)\s+(?:called\s+|named\s+)?"?([A-Za-z\u0900-\u097F][\w\u0900-\u097F]{0,30})"?\s*(?:=|with|as)/i.exec(raw); calc.action.name = dn ? dn[1] : 'Days'; }
      if (!action || ['flag', 'set', 'count'].indexOf(action.kind) >= 0 || dm) action = calc.action;
      calc.refs.forEach(function (r) { used[r.at] = 'calc'; }); t = blank(t, calc.span[0], calc.span[1]);
    }
    var rowWord = /\b(whole|entire|full|poori|puri|sari|saari)\s+(rows?|lines?|pankti)\b|पूरी\s*(?:पंक्ति|लाइन|row)|\brows?\s+(?:in|me|ko)\b|\bthe\s+rows?\b|\b(highlight|colou?r|mark|bold)\s+(?:the\s+)?rows?\b|\brows?\s+(?:where|jahan|jinme|jisme)\b|पंक्तियों\s*को|पंक्ति\s*को|(?:वहाँ|वहां|उस|उन)\s*(?:की\s*)?(?:पूरी\s*)?पंक्ति|पंक्ति(?:याँ|यां)?\s*(?:लाल|पीली|पीला|हरी|हरा|नीली|नीला|मोटी|मोटा|हाइलाइट)|\bpankti(?:yan|yaan)?\s+(?:lal|laal|peeli|pili|hari|neeli|rang)|\b(them|those|these|unhe|unhein|unko|inhe|inhein|inko)\b|उन्हें|उनको|इन्हें|इनको/i.test(t);

    // 1. numbers to work out first: "average of column I", "column I का औसत"
    var lets = [];
    AGG.forEach(function (g) {
      var re = new RegExp(g[0].source, 'gi'), m;
      while ((m = re.exec(t))) {
        var a = m.index, b = a + m[0].length;
        var after = refs.filter(function (r) { return r.at >= b && r.at - b <= 22 && /^[\s\wऀ-ॿ]*$/.test(t.slice(b, r.at)) && !/\b(above|below|than|se)\b/i.test(t.slice(b, r.at)); })[0];
        var before = refs.filter(function (r) { return r.end <= a && a - r.end <= 12 && /^\s*(?:ka|ki|ke|का|की|के|'s|’s)?\s*$/i.test(t.slice(r.end, a)); }).pop();
        var r = before || after; if (!r) continue;
        if (lets.some(function (l) { return l.col === r.col && l.fn === g[1]; })) continue;
        lets.push({ id: 'v' + (lets.length + 1), fn: g[1], col: r.col, at: a });
        used[r.at] = 'let';
      }
    });

    // 2. which rows qualify
    var conds = [], cmpTaken = [];
    CMP.forEach(function (c) {
      var re = new RegExp(c.re.source, 'gi'), m;
      while ((m = re.exec(t))) {
        var a = m.index, b = a + m[0].length;
        if (cmpTaken.some(function (x) { return a < x[1] && b > x[0]; })) continue;
        cmpTaken.push([a, b]);
        var col = null, value = null, ref = null, col2 = null;
        if (!c.pre) {
          var cr = refs.filter(function (r) { return r.end <= a && a - r.end <= 40 && used[r.at] !== 'let'; }).pop() || refs.filter(function (r) { return r.end <= a && a - r.end <= 40; }).pop();
          col = cr ? cr.col : null; if (cr) used[cr.at] = used[cr.at] || 'cond';
          var rest = t.slice(b), mn = /^\s*(?:rs\.?|₹|inr)?\s*(-?\d[\d,]*(?:\.\d+)?)/i.exec(rest), r2 = refs.filter(function (r) { return r.at >= b && r.at - b <= 14; })[0];
          if (mn) {
            value = +mn[1].replace(/,/g, '');
            var e2 = b + mn.index + mn[0].length, unit = /^\s*(?:years?|yrs?|saal|sal|varsh|वर्ष|साल|rs\.?|rupees?|रुपये|days?|din|दिन|months?|mahine|महीने|marks?|ank|अंक)?\s*(?:of|ki|ka|ke|की|का|के)?\s*(?:the\s+)?$/i;
            var ra = refs.filter(function (r) { return r.at >= e2 && r.at - e2 <= 24 && unit.test(t.slice(e2, r.at)) && (!ctx.cat || !ctx.cat[r.col] || ctx.cat[r.col].numeric); })[0];
            var crNum = cr && (!ctx.cat || !ctx.cat[cr.col] || ctx.cat[cr.col].numeric);
            if (ra && (!cr || !crNum)) { if (cr && used[cr.at] === 'cond') delete used[cr.at]; col = ra.col; used[ra.at] = 'cond'; }
          }
          else if (r2 && !REFWORD.test(rest)) { col2 = r2.col; used[r2.at] = 'cond2'; }
          else if (REFWORD.test(rest) || /\baverage\b|औसत/i.test(rest.slice(0, 20))) ref = true;
          else if (/^\s*"/.test(rest)) value = quoted.shift();
        } else {
          var h0 = Math.max(0, a - 40), head = t.slice(h0, a), mp = /(-?\d[\d,]*(?:\.\d+)?)\s*(?:years?|yrs?|saal|sal|varsh|वर्ष|साल|rs\.?|rupaye|rupees?|रुपये|din|days?|दिन|mahine|months?|महीने|ank|marks?|अंक)?\s*$/i.exec(head);
          if (mp) value = +mp[1].replace(/,/g, ''); else if (REFWORD_PRE.test(head)) ref = true;
          var crs = refs.filter(function (r) { return r.end <= a && used[r.at] !== 'let'; }), cr2 = crs.pop();
          if (cr2 && mp && cr2.end > h0 + head.lastIndexOf(mp[1])) cr2 = crs.pop();
          var isNum = function (r) { return !ctx.cat || !ctx.cat[r.col] || ctx.cat[r.col].numeric; };
          if (!cr2 || (!isNum(cr2) && mp)) { var ra2 = refs.filter(function (r) { return r.at >= b && r.at - b <= 16 && isNum(r) && /^[\s:,-]*$/.test(t.slice(b, r.at)); })[0]; if (ra2) cr2 = ra2; }   // "80 वर्ष से अधिक आयु": the column after
          col = cr2 ? cr2.col : null; if (cr2) used[cr2.at] = used[cr2.at] || 'cond';
        }
        conds.push({ col: col, op: c.op, value: value, ref: ref, col2: col2, at: a });
      }
    });
    // "is empty" / "khali" ; "contains"
    var me;
    if ((me = /\b(is\s+)?(empty|blank|khali|khaali)\b|खाली/i.exec(t))) { var cre = refs.filter(function (r) { return r.end <= me.index && me.index - r.end <= 30; }).pop(); conds.push({ col: cre ? cre.col : null, op: /\bnot\s+(empty|blank)\b/i.test(t) ? 'filled' : 'empty', at: me.index }); if (cre) used[cre.at] = 'cond'; }
    if ((me = /\b(contains|containing|includes|has\s+the\s+word|mein\s+likha)\b|में\s*लिखा/i.exec(t)) && quoted.length) { var cr3 = refs.filter(function (r) { return r.end <= me.index; }).pop(); conds.push({ col: cr3 ? cr3.col : null, op: 'contains', value: quoted.shift(), at: me.index }); if (cr3) used[cr3.at] = 'cond'; }
    // values of the file: "where Status is Pending", "jaipur ki rows"
    var tn = normMap(t);
    if (ctx.cat) ctx.cat.forEach(function (c) {
      if (!c.vals) return; c.vals.forEach(function (v) {
        var lv = lowName(v); if (lv.length < 2 || /^\d+$/.test(lv)) return;
        var kk = tn.s.indexOf(lv); if (kk < 0) return;
        var be = kk === 0 ? ' ' : tn.s[kk - 1], af = tn.s[kk + lv.length] || ' ', k = tn.at(kk);
        if (/^[a-z ]+$/.test(lv) && /[a-z0-9]/i.test(af)) {                                   // “inspectors”, “constables”, “SIs”: the value with a plural ending
          var tail = tn.s.slice(kk + lv.length, kk + lv.length + 3), aft = function (n) { return tn.s[kk + lv.length + n] || ' '; };
          if (tail[0] === 's' && !/[a-z0-9]/i.test(aft(1))) af = ' ';
          else if (tail.slice(0, 2) === 'es' && !/[a-z0-9]/i.test(aft(2))) af = ' ';
        }
        if (/[a-z0-9ऀ-ॿ]/i.test(be) || /[a-z0-9]/i.test(af)) return;
        if (refs.some(function (r) { return r.how !== 'letter' && Math.abs(r.at - k) < 2; })) return;
        if (conds.some(function (x) { return x.col === c.i && x.op === 'eq' && x.value != null; })) return;
        var ex = conds.filter(function (x) { return x.col === c.i && x.op === 'eq' && x.value == null && !x.ref && x.col2 == null; })[0];
        if (ex) ex.value = v; else conds.push({ col: c.i, op: 'eq', value: v, at: k, fromValue: true });
      });
    });
    // words that mean a value of the file: "अस्वीकृत" when the file says “निरस्त”, "approved" for “स्वीकृत”, "sanctioned" for “Approved”
    if (ctx.cat && STL.ask && STL.ask.synHits) STL.ask.synHits(ctx.cat, t, []).forEach(function (h) {
      if (conds.some(function (x) { return x.col === h.col && x.op === 'eq' && x.value != null; })) return;
      var at = t.toLowerCase().indexOf(h.word); if (at < 0) at = 0;
      var ex = conds.filter(function (x) { return x.col === h.col && x.op === 'eq' && x.value == null && !x.ref && x.col2 == null; })[0];
      if (ex) ex.value = h.value; else conds.push({ col: h.col, op: 'eq', value: h.value, at: at, fromValue: true, syn: h.word });
      // the word itself ("sanctioned" ~ Sanctioned_On) and the column named just before it ("स्थिति अस्वीकृत") belong to this condition
      refs.forEach(function (r) { if ((r.at <= at && r.end >= at) || (r.col === h.col && r.end <= at && at - r.end <= 24)) used[r.at] = used[r.at] || 'cond'; });
    });
    // "above average" with no number worked out first: the average of that same column
    conds.forEach(function (c) {
      if (!c.ref) return;
      var l = lets.filter(function (x) { return x.col !== c.col; })[0] || lets[0];
      if (!l && c.col != null) { l = { id: 'v' + (lets.length + 1), fn: /\b(median|madhyika)\b/i.test(t) ? 'median' : 'avg', col: c.col, implicit: true }; lets.push(l); }
      c.ref = l ? l.id : null;
    });
    conds = conds.filter(function (c) { return c.col != null; });
    // numbers worked out but never used by a condition only confuse the preview ("column E average number above that")
    if (conds.some(function (c) { return c.ref; })) lets = lets.filter(function (l) { return conds.some(function (c) { return c.ref === l.id; }); });

    // 3. the action and the column it acts on
    var act = action || (conds.length || lets.length || scope.kind !== 'all' ? { kind: lets.length && !conds.length ? 'report' : 'count' } : null);
    if (!act) return { ok: false, command: false };
    var color = findColor(t);
    if (act.kind === 'color' && !color) color = { name: 'yellow', bg: '#FFF2A8', fg: '#9C6500' };
    if (act.kind === 'color' || act.kind === 'bold') act.font = /\b(font|text|letters?|akshar|likhawat)\b|अक्षर|लिखावट/i.test(t) && act.kind === 'color';
    if (act.kind === 'color') act.color = color;
    var free = refs.filter(function (r) { return !used[r.at]; });
    if (['color', 'bold', 'set', 'sort'].indexOf(act.kind) >= 0) {
      // "in column D", "D में", "column D ko" — a column not used by the numbers or the conditions
      var tgt = free.length ? free[free.length - 1] : null;
      if (act.kind === 'sort' && !tgt) tgt = refs[refs.length - 1] || null;
      if (tgt && rowWord && act.kind !== 'sort' && act.kind !== 'set' && conds.some(function (c) { return c.col === tgt.col; })) tgt = null;   // "colour the rows where Status …": Status is the condition, not the target
      if (tgt) act.cols = [tgt.col];
      else if (rowWord || act.kind === 'bold' && !conds.length) act.row = true;
      else { var cc = conds.filter(function (c) { return c.col != null; })[0]; if (cc) act.cols = [cc.col]; }
      if (rowWord && !tgt && act.kind !== 'sort' && act.kind !== 'set') { act.row = true; delete act.cols; }
    }
    if (act.kind === 'unfilter' && conds.some(function (c) { return c.fromValue && c.value != null; }) && !/\b(filters?|again|whole|full|table|file|data|rows?)\b/i.test(t)) act = { kind: 'filter' };   // “show all inspectors” is a filter, “show all rows” brings everything back
    if (act.kind === 'sort' || act.kind === 'unfilter') lets = lets.filter(function (l) { return conds.some(function (c) { return c.ref === l.id; }); });
    if (act.kind === 'set') {
      var mv = quoted.length ? quoted.shift() : null;
      if (mv == null) { var wm = /\b(?:write|put|enter|fill(?:\s+in)?|type)\s+(.{1,40}?)\s+(?:in|into|under|for)\s+(?:the\s+)?(?:column|col\b|cells?\b|[A-Za-z\u0900-\u097F_])/i.exec(raw) || /(?:^|\s)(?:me|mein|में)\s+(.{1,40}?)\s+(?:likho|likh\s+do|bharo|daalo|लिखो|लिख\s*दो|लिखें|भरो|डालो)/i.exec(raw); if (wm) mv = wm[1].replace(/^["'“]|["'”]$/g, '').trim(); }
      // "… टिप्पणी कॉलम में 'जाँच करें' लिखो", "write 'check' in remarks": a column the file does not have is added — never written over another column
      // "in a new column Remarks", "नए कॉलम टिप्पणी में": always a new column
      var nn0 = NEWCOL_EN.exec(raw) || NEWCOL_HI.exec(raw);
      if (nn0 && /\b(new|naya|nayi|naye)\b|नए|नया|नई/i.test(nn0[0]) && !COLSTOP.test(nn0[1].split(/\s+/)[0])) { act.newCol = nn0[1].trim().replace(/\s+/g, '_'); delete act.cols; delete act.row; }
      var nc = act.newCol ? null : /(?:^|\s)([\u0900-\u097FA-Za-z_][\w\u0900-\u097F_]*(?:\s[\u0900-\u097FA-Za-z_][\w\u0900-\u097F_]*)?)\s+(?:कॉलम|कालम|column|kolam)\s+(?:में|me|mein|par|पर)(?=\s|$)/i.exec(raw) || /\b(?:in|into|under)\s+(?:the\s+|a\s+)?(?:new\s+)?(?:column\s+)?["'“]?([A-Za-z\u0900-\u097F_][\w\u0900-\u097F_]*(?:\s[A-Za-z\u0900-\u097F_][\w\u0900-\u097F_]*)?)["'”]?\s*(?:column)?\s*(?=$|where|for|jahan|[,.;])/i.exec(raw);
      if (nc && ctx && ctx.H) {
        var FILL = /^(the|a|an|new|naya|nayi|नया|नए|नई|वहाँ|वहां|wahan|waha|उस|उन|इन|us|un|in|ke|ki|ka|के|की|का|column|कॉलम)$/i;
        var ws = nc[1].split(/\s+/).filter(function (w) { return !FILL.test(w); }), want = ws.join(' '), key = function (x) { return s(x).toLowerCase().replace(/[_\s]+/g, ' ').trim(); };
        var EH = (STL.hindi && STL.hindi.enHi) || {}, has = function (w) { var k = key(w), k2 = EH[k] ? key(EH[k]) : null; return !!k && ctx.H.some(function (h) { var kh = key(h); return kh === k || kh.indexOf(k) >= 0 || (k2 && kh.indexOf(k2) >= 0); }); };
        var exists = !want || has(want) || ws.some(has) || /^[A-Z]{1,2}$/.test(want);
        if (!exists && want && !/^(those|these|them|rows?|it|that|this|उन|इन|पंक्ति)/i.test(want)) { act.newCol = want.replace(/\s+/g, '_'); delete act.cols; delete act.row; }
        else if (exists && want && !/^[A-Z]{1,2}$/.test(want)) {                    // "in the Status column": that column, even when the agent did not see its name
          var hitIs = ctx.H.map(function (h, i) { return i; }).filter(function (i) { var kh = key(ctx.H[i]); return [want].concat(ws).some(function (w) { var k = key(w), k2 = EH[k] ? key(EH[k]) : null; return kh === k || kh.indexOf(k) >= 0 || (k2 && kh.indexOf(k2) >= 0); }); });
          if (hitIs.length === 1) { act.cols = [hitIs[0]]; delete act.row; }
        }
      }
      if (mv == null) { var mm = /\b(?:to|as|with|=)\s+([^\s,.;]+)\s*$/i.exec(raw) || /\b(?:to|as|with|=)\s+([^\s,.;]+)/i.exec(raw); if (mm) mv = mm[1]; }
      act.value = mv;
    }
    if (act.kind === 'flag') {
      var nm = /\b(?:called|named|name|naam)\s+"?([^",.;]+?)"?(?=\s+(?:where|for|jahan|jaha|jisme|jinme|with|marking|that|which|and|aur|if|when)\b|[",.;]|$)/i.exec(raw), lab = /\bmark\s+(?:them|these|those|rows?)?\s*(?:as|with)\s+"?([^",.;]+)"?/i.exec(raw);
      // "write 'check' in a new column Remarks", "add a column Remarks with 'check'", "नए कॉलम टिप्पणी में 'जाँच' लिखो": the name is the word after "column", the quoted text is what to write
      var cn = NEWCOL_EN.exec(raw) || NEWCOL_HI.exec(raw), cnName = cn && !COLSTOP.test(cn[1].split(/\s+/)[0]) ? cn[1].trim() : null;
      var writes = /\b(write|put|enter|fill|likho|likh\s+do|bharo|daalo|with|having|containing)\b|लिखो|लिख\s*दो|लिखें|भरो|डालो|के\s+साथ/i.test(raw);
      act.name = nm ? nm[1].trim() : cnName || (quoted.length ? quoted.shift() : null);
      var said = (nm || cnName) && writes && quoted.length ? quoted.shift() : null;
      act.yes = lab ? lab[1].trim() : said != null ? said : 'Yes'; act.no = lab || said != null ? '' : 'No';
    }
    return { ok: true, command: (!!action && action.kind !== 'count') || scope.kind !== 'all' || refs.some(function (r) { return r.how === 'letter'; }), scope: scope, lets: lets, conds: conds, action: act, text: s(text), notes: notes };
  };

  // ------------------------------------------------------------------ checking a plan against the file
  AG.check = function (plan, ctx) {
    var H = ctx.H, prob = [];
    plan.lets.forEach(function (l) { if (l.col == null || l.col < 0 || l.col >= H.length) prob.push('which column to work out'); });
    plan.conds.forEach(function (c) {
      if (c.col == null) prob.push('which column the condition is about');
      if (['gt', 'ge', 'lt', 'le'].indexOf(c.op) >= 0 && c.value == null && !c.ref && c.col2 == null) prob.push('what to compare “' + H[c.col] + '” with');
      if (c.op === 'eq' && c.value == null && !c.ref && c.col2 == null) prob.push('which value of “' + H[c.col] + '”');
    });
    var a = plan.action;
    if (a.kind === 'color' || a.kind === 'bold') { if (!a.row && !(a.cols && a.cols.length)) prob.push('which column to ' + (a.kind === 'bold' ? 'make bold' : 'colour')); }
    if (a.kind === 'set') { if (!(a.cols && a.cols.length) && !a.newCol) prob.push('which column to write in'); if (a.value == null || a.value === '') prob.push('what to write (put it in quotes, e.g. "Done")'); }
    if (a.kind === 'sort' && !(a.cols && a.cols.length)) prob.push('which column to sort by');
    if (a.kind === 'calc' && (a.a == null || !a.b)) prob.push('which two columns to calculate with');
    if (a.kind === 'band' && (a.col == null || !(a.bands && a.bands.length >= 2))) prob.push('which number column and which groups (e.g. “below 18, 18 to 59, 60 and above”)');
    if (!plan.conds.length && /\b(where|whose|jahan|jaha|jisme|jismein|jinme|jinmein|jinka|jinki|jiska|jiski)\b|जहाँ|जहां|जिनमें|जिसमें|जिनका|जिनकी|जिसका|जिसकी/i.test(plan.text || '') && AG.changes(plan)) prob.push('which rows (I could not match the condition after “where” to this file)');
    else if (['delete', 'flag', 'filter', 'set'].indexOf(a.kind) >= 0 && !plan.conds.length && plan.scope.kind === 'all') prob.push('which rows (a condition such as “where column E is above 500”)');
    return prob;
  };

  // ------------------------------------------------------------------ working it out (no change to the file)
  function reduce(v, fn) {
    if (!v.length) return null;
    if (fn === 'sum') return v.reduce(function (a, b) { return a + b; }, 0);
    if (fn === 'max') return Math.max.apply(null, v); if (fn === 'min') return Math.min.apply(null, v);
    if (fn === 'median') { var q = v.slice().sort(function (a, b) { return a - b; }); return (q[(q.length - 1) >> 1] + q[q.length >> 1]) / 2; }
    return v.reduce(function (a, b) { return a + b; }, 0) / v.length;
  }
  // order: rawData indices in the order shown on screen
  AG.evaluate = function (plan, ctx, order) {
    var R = ctx.R; order = order || R.map(function (_, i) { return i; });
    var sc = plan.scope, rows = order;
    if (sc.kind === 'first') rows = order.slice(0, sc.n);
    else if (sc.kind === 'last') rows = order.slice(Math.max(0, order.length - sc.n));
    else if (sc.kind === 'range') rows = order.slice(Math.max(0, Math.min(sc.from, sc.to) - 1), Math.max(sc.from, sc.to));
    var vals = {}, letInfo = [];
    plan.lets.forEach(function (l) {
      var v = []; rows.forEach(function (ri) { var x = num(R[ri][l.col]); if (x !== null) v.push(x); });
      vals[l.id] = l.fn === 'count' ? v.length : reduce(v, l.fn);
      letInfo.push({ id: l.id, fn: l.fn, col: l.col, value: vals[l.id], n: v.length, skipped: rows.length - v.length });
    });
    var noNum = 0;
    var test = function (ri) {
      return plan.conds.every(function (c) {
        var cell = s(R[ri][c.col]).trim();
        if (c.op === 'empty') return cell === ''; if (c.op === 'filled') return cell !== '';
        if (c.op === 'contains') return cell.toLowerCase().indexOf(s(c.value).toLowerCase()) >= 0;
        var other = c.ref ? vals[c.ref] : c.col2 != null ? num(R[ri][c.col2]) : c.value;
        if ((c.op === 'eq' || c.op === 'ne') && typeof other === 'string' && num(other) === null) { var same = bare(cell).toLowerCase() === bare(other).toLowerCase(); return c.op === 'eq' ? same : !same; }
        var a = num(cell), b = typeof other === 'number' ? other : num(other);
        if (a === null || b === null) { if (a === null && cell !== '') noNum++; return false; }
        switch (c.op) { case 'gt': return a > b; case 'ge': return a >= b; case 'lt': return a < b; case 'le': return a <= b; case 'eq': return Math.abs(a - b) < 1e-9; case 'ne': return Math.abs(a - b) >= 1e-9; }
        return false;
      });
    };
    var hits = plan.conds.length ? rows.filter(test) : rows.slice();
    return { rows: rows, hits: hits, lets: letInfo, vals: vals, noNumber: noNum, total: order.length };
  };

  // ------------------------------------------------------------------ saying it in words
  var FN = { avg: ['average', 'औसत'], sum: ['total', 'कुल योग'], max: ['highest value', 'सबसे बड़ा मान'], min: ['lowest value', 'सबसे छोटा मान'], median: ['median', 'माध्यिका'], count: ['count of numbers', 'संख्याओं की गिनती'] };
  var OP = { gt: ['is above', 'से अधिक है'], ge: ['is at least', 'के बराबर या अधिक है'], lt: ['is below', 'से कम है'], le: ['is at most', 'के बराबर या कम है'], eq: ['is', 'है'], ne: ['is not', 'नहीं है'], empty: ['is empty', 'खाली है'], filled: ['is not empty', 'खाली नहीं है'], contains: ['contains', 'में लिखा है'] };
  AG.colName = function (H, i) { return 'column ' + AG.letter(i) + ' (“' + H[i] + '”)'; };
  function colHi(H, i) { return 'कॉलम ' + AG.letter(i) + ' (“' + H[i] + '”)'; }
  function fmt(x) { if (x == null || isNaN(x)) return '—'; var r = Math.abs(x) >= 100 ? Math.round(x * 100) / 100 : Math.round(x * 10000) / 10000; return r.toLocaleString('en-IN'); }
  AG.fmt = fmt;
  AG.describe = function (plan, ctx, res, hi) {
    var H = ctx.H, steps = [], sc = plan.scope, L = hi ? 1 : 0;
    steps.push(sc.kind === 'first' ? [ 'Take the first ' + sc.n + ' rows' , 'पहली ' + sc.n + ' पंक्तियाँ लें'][L] : sc.kind === 'last' ? ['Take the last ' + sc.n + ' rows', 'आख़िरी ' + sc.n + ' पंक्तियाँ लें'][L] : sc.kind === 'range' ? ['Take rows ' + sc.from + ' to ' + sc.to, 'पंक्ति ' + sc.from + ' से ' + sc.to + ' तक लें'][L] : ['Use all ' + fmt(res ? res.total : ctx.R.length) + ' rows', 'सभी ' + fmt(res ? res.total : ctx.R.length) + ' पंक्तियाँ लें'][L]);
    if (ctx.view) steps[0] += ' ' + ctx.view[L];
    if (sc.kind !== 'all' && res && res.rows.length < (sc.n || 0)) steps[0] += [' (the file has only ' + res.rows.length + ')', ' (फ़ाइल में केवल ' + res.rows.length + ' हैं)'][L];
    plan.lets.forEach(function (l) {
      var info = res && res.lets.filter(function (x) { return x.id === l.id; })[0];
      steps.push([(l.implicit ? 'Work out the ' : 'Work out the ') + FN[l.fn][0] + ' of ' + AG.colName(H, l.col), colHi(H, l.col) + ' का ' + FN[l.fn][1] + ' निकालें'][L] + (info ? ' = ' + fmt(info.value) + [' (from ' + info.n + ' numbers' + (info.skipped ? '; ' + info.skipped + ' cells without a number left out' : '') + ')', ' (' + info.n + ' संख्याओं से' + (info.skipped ? '; बिना संख्या वाले ' + info.skipped + ' सेल छोड़े' : '') + ')'][L] : ''));
    });
    if (plan.conds.length) {
      var cs = plan.conds.map(function (c) {
        var other = c.ref ? (function () { var l = plan.lets.filter(function (x) { return x.id === c.ref; })[0]; return l ? ['that ' + FN[l.fn][0] + ' (' + fmt(res ? res.vals[c.ref] : null) + ')', 'उस ' + FN[l.fn][1] + ' (' + fmt(res ? res.vals[c.ref] : null) + ')'][L] : '?'; })()
          : c.col2 != null ? (hi ? colHi(H, c.col2) : AG.colName(H, c.col2)) : c.value != null ? (typeof c.value === 'number' ? fmt(c.value) : '“' + c.value + '”') : '';
        return hi ? colHi(H, c.col) + ' ' + (other ? other + ' ' : '') + OP[c.op][1] : AG.colName(H, c.col) + ' ' + OP[c.op][0] + (other ? ' ' + other : '');
      });
      steps.push(['Find the rows where ', 'वे पंक्तियाँ खोजें जहाँ '][L] + cs.join([' and ', ' और '][L]) + (res ? [' → ' + fmt(res.hits.length) + ' of ' + fmt(res.rows.length) + ' rows', ' → ' + fmt(res.rows.length) + ' में से ' + fmt(res.hits.length) + ' पंक्तियाँ'][L] : ''));
      if (res && res.noNumber) steps.push([res.noNumber + ' cells had text instead of a number and were not counted', res.noNumber + ' सेल में संख्या के बजाय पाठ था, उन्हें नहीं गिना'][L]);
    }
    var a = plan.action, tgt = a.newCol ? ['a new column “' + a.newCol + '”', 'नए कॉलम “' + a.newCol + '”'][L] : a.row ? ['the whole row', 'पूरी पंक्ति'][L] : (a.cols || []).map(function (c) { return hi ? colHi(H, c) : AG.colName(H, c); }).join(', ');
    var who = plan.conds.length ? ['in those rows', 'उन पंक्तियों में'][L] : ['in these rows', 'इन पंक्तियों में'][L];
    var act = {
      color: [(a.font ? 'Colour the text of ' : 'Colour ') + tgt + ' ' + (a.color ? a.color.name : '') + ' ' + who, who + ' ' + tgt + (a.font ? ' के अक्षर ' : ' को ') + (a.color ? COLOR_HI[a.color.name] : '') + ' रंग दें'],
      bold: ['Make ' + tgt + ' bold ' + who, who + ' ' + tgt + ' को मोटा (bold) करें'],
      filter: ['Show only those rows in the table (Clear filters brings the rest back)', 'तालिका में केवल वही पंक्तियाँ दिखाएँ (फ़िल्टर हटाने पर बाकी वापस)'],
      delete: ['Delete those rows from the table', 'उन पंक्तियों को तालिका से हटाएँ'],
      flag: ['Add a column “' + (a.name || 'Result') + '” with “' + (a.yes || 'Yes') + '” for those rows' + (a.no ? ' and “' + a.no + '” for the others' : ''), 'नया कॉलम “' + (a.name || 'Result') + '” जोड़ें: उन पंक्तियों में “' + (a.yes || 'Yes') + '”' + (a.no ? ', बाकी में “' + a.no + '”' : '')],
      set: ['Write “' + s(a.value) + '” in ' + tgt + ' ' + who, who + ' ' + tgt + ' में “' + s(a.value) + '” लिखें'],
      sort: ['Sort the table by ' + tgt + (a.dir === 'desc' ? ', largest first' : ', smallest first'), 'तालिका को ' + tgt + ' से ' + (a.dir === 'desc' ? 'बड़े से छोटे' : 'छोटे से बड़े') + ' क्रम में लगाएँ'],
      download: ['Download those rows as an Excel file', 'उन पंक्तियों को एक्सेल फ़ाइल में डाउनलोड करें'],
      clear: ['Remove the colours and bold ' + (plan.conds.length || plan.scope.kind !== 'all' ? who : 'from the whole table'), (plan.conds.length || plan.scope.kind !== 'all' ? who : 'पूरी तालिका से') + ' रंग और bold हटाएँ'],
      calc: (function () { if (a.days) return ['Add a column “' + (a.name || calcName(H, a)) + '” = days from ' + AG.colName(H, a.b.col) + ' to ' + AG.colName(H, a.a) + (plan.conds.length || plan.scope.kind !== 'all' ? ' ' + who : ' for every row'), 'नया कॉलम “' + (a.name || calcName(H, a)) + '” = ' + colHi(H, a.b.col) + ' से ' + colHi(H, a.a) + ' तक के दिन']; var sym = { mul: '×', div: '÷', add: '+', sub: '−' }[a.op], rhs = a.b ? (a.b.col != null ? (hi ? colHi(H, a.b.col) : AG.colName(H, a.b.col)) : String(a.b.value)) : '?';
        return ['Add a column “' + (a.name || calcName(H, a)) + '” = ' + AG.colName(H, a.a) + ' ' + sym + ' ' + rhs + (plan.conds.length || plan.scope.kind !== 'all' ? ' ' + who : ' for every row'), 'नया कॉलम “' + (a.name || calcName(H, a)) + '” = ' + colHi(H, a.a) + ' ' + sym + ' ' + rhs + (plan.conds.length || plan.scope.kind !== 'all' ? ' ' + who : ' (हर पंक्ति में)')]; })(),
      count: ['Count them (nothing is changed)', 'गिनें (कुछ नहीं बदलेगा)'],
      unfilter: ['Show all rows of the table again (remove the filter)', 'तालिका की सभी पंक्तियाँ फिर से दिखाएँ (फ़िल्टर हटाएँ)'],
      band: (function () { if (a.kind !== 'band') return ['', '']; var bl = (a.bands || []).map(function (b) { return '“' + b.label + '”'; }).join(', ');
        return ['Add a column “' + (a.name || H[a.col] + ' group') + '” that puts each row of ' + AG.colName(H, a.col) + ' in a group: ' + bl, 'नया कॉलम “' + (a.name || H[a.col] + ' group') + '” जोड़ें जो ' + colHi(H, a.col) + ' के अनुसार हर पंक्ति को समूह में रखे: ' + bl]; })(),
      report: ['Show the result (nothing is changed)', 'परिणाम दिखाएँ (कुछ नहीं बदलेगा)']
    }[a.kind];
    if (act) steps.push(act[L]);
    return steps;
  };
  function calcName(H, a) { var sym = { mul: '×', div: '÷', add: '+', sub: '−' }[a.op]; return s(H[a.a]) + ' ' + sym + ' ' + (a.b && a.b.col != null ? s(H[a.b.col]) : a.b ? a.b.value : ''); }
  function dms(v) { var P = STL.pend; if (v == null || String(v).trim() === '') return null; return P && P.parseDate ? P.parseDate(v, false) : null; }
  AG.calcValue = function (a, row) {
    if (a.days) { var d1 = dms(row[a.a]), d2 = dms(row[a.b.col]); return d1 === null || d2 === null ? '' : String(Math.round((d1 - d2) / 864e5)); }
    var x = num(row[a.a]), y = a.b.col != null ? num(row[a.b.col]) : a.b.value; if (x === null || y === null) return '';
    var v = a.op === 'mul' ? x * y : a.op === 'div' ? (y === 0 ? null : x / y) : a.op === 'add' ? x + y : x - y;
    return v === null || !isFinite(v) ? '' : String(Math.round(v * 100) / 100);
  };
  AG.bandValue = function (a, row) {
    var x = num(row[a.col]); if (x === null) return '';
    for (var i = 0; i < a.bands.length; i++) { var b = a.bands[i]; if ((b.lo == null || x >= b.lo) && (b.hi == null || x <= b.hi)) return b.label; }
    return '';
  };
  AG.changes = function (plan) { return ['count', 'report'].indexOf(plan.action.kind) < 0; };

  // ------------------------------------------------------------------ doing it (the grid; one Undo step)
  function grid() {
    // the grid's globals are script-level `let`s in the app's other scripts: reach them by name
    /* global rawData, headers, colTypes, filteredData, sortCol, sortDir, getDisplayData, pushUndo, renderTable, renderTableHeader, showTable, autoSave, populatePanelSelects, updateStatus, executeExcelExport,
       cellFonts, cellBold, cellItalic, cellUnderline, cellFontSize, cellFontColor, cellBgColor, cellAlignments, cellWraps, cellNumFormats, cellComments, cellFormulaMeta */
    return typeof rawData !== 'undefined' && typeof headers !== 'undefined';
  }
  function formatMaps() {
    return [cellFonts, cellBold, cellItalic, cellUnderline, cellFontSize, cellFontColor, cellBgColor, cellAlignments, cellWraps, cellNumFormats, cellComments, cellFormulaMeta].filter(Boolean);
  }
  // after rows are deleted, move every cell format to the row's new position
  function rekeyRows(keep) {
    var pos = {}, k = 0; keep.forEach(function (old) { pos[old] = k++; });
    formatMaps().forEach(function (m) {
      Object.keys(m).forEach(function (key) {
        var p = key.split(':'), ri = +p[0], np = pos[ri];
        var v = m[key]; delete m[key];
        if (np !== undefined) m[np + ':' + p.slice(1).join(':')] = v;
      });
    });
  }
  AG.order = function () { try { return getDisplayData(); } catch (e) { return rawData.map(function (_, i) { return i; }); } };
  // how the screen is ordered or filtered, said in the plan (rows are taken as shown)
  AG.view = function () {
    try {
      var bits = [[], []];
      if (filteredData) { bits[0].push('only the ' + fmt(getDisplayData().length) + ' rows the filter shows'); bits[1].push('केवल फ़िल्टर में दिख रही ' + fmt(getDisplayData().length) + ' पंक्तियाँ'); }
      if (sortCol >= 0 && headers[sortCol] != null) { bits[0].push('in the order shown (sorted by “' + headers[sortCol] + '”)'); bits[1].push('स्क्रीन के क्रम में (“' + headers[sortCol] + '” से क्रमित)'); }
      return bits[0].length ? ['(' + bits[0].join(', ') + ')', '(' + bits[1].join(', ') + ')'] : null;
    } catch (e) { return null; }
  };
  AG.apply = function (plan, ctx, res) {
    if (!grid()) throw new Error('No table is open.');
    var a = plan.action, H = headers, hits = res.hits, out = { changed: 0 };
    pushUndo();
    var cols = a.row ? H.map(function (_, i) { return i; }) : (a.cols || []);
    if (a.kind === 'color') {
      var map = a.font ? cellFontColor : cellBgColor, c = a.font ? a.color.fg : a.color.bg;
      hits.forEach(function (ri) { cols.forEach(function (ci) { map[ri + ':' + ci] = c; out.changed++; }); });
    } else if (a.kind === 'bold') {
      hits.forEach(function (ri) { cols.forEach(function (ci) { cellBold[ri + ':' + ci] = true; out.changed++; }); });
    } else if (a.kind === 'clear') {
      var rs = {}; (plan.conds.length || plan.scope.kind !== 'all' ? hits : rawData.map(function (_, i) { return i; })).forEach(function (ri) { rs[ri] = 1; });
      [cellBgColor, cellFontColor, cellBold].forEach(function (m) { Object.keys(m).forEach(function (key) { if (rs[+key.split(':')[0]]) { delete m[key]; out.changed++; } }); });
    } else if (a.kind === 'set') {
      if (a.newCol) { var nn = a.newCol, k2 = 2; while (headers.indexOf(nn) >= 0) nn = a.newCol + '_' + k2++; headers.push(nn); if (typeof colTypes !== 'undefined') colTypes.push('text'); rawData.forEach(function (r) { r.push(''); }); cols = [headers.length - 1]; out.newCol = cols[0]; out.name = nn; }
      hits.forEach(function (ri) { cols.forEach(function (ci) {
        var v = s(a.value); if (ctx.legacyCols && ctx.legacyCols.indexOf(ci) >= 0 && /[ऀ-ॿ]/.test(v) && STL.legacy) v = STL.legacy.fromUnicode(v);   // a Kruti Dev column keeps its font
        rawData[ri][ci] = v; delete cellFormulaMeta[ri + ':' + ci]; out.changed++; }); });
    } else if (a.kind === 'flag') {
      var name = a.name || 'Result', n = 2; while (headers.indexOf(name) >= 0) name = (a.name || 'Result') + ' ' + n++;
      var inScope = {}; res.rows.forEach(function (ri) { inScope[ri] = 1; }); var hit = {}; hits.forEach(function (ri) { hit[ri] = 1; });
      headers.push(name); if (typeof colTypes !== 'undefined') colTypes.push('text');
      rawData.forEach(function (r, ri) { r.push(hit[ri] ? s(a.yes || 'Yes') : (inScope[ri] ? s(a.no) : '')); });
      out.changed = hits.length; out.newCol = headers.length - 1; out.name = name;
    } else if (a.kind === 'calc') {
      var cname = a.name || calcName(H, a), k2 = 2; while (headers.indexOf(cname) >= 0) cname = (a.name || calcName(H, a)) + ' ' + k2++;
      var take = {}; hits.forEach(function (ri) { take[ri] = 1; });
      headers.push(cname); if (typeof colTypes !== 'undefined') colTypes.push('number');
      rawData.forEach(function (r, ri) { r.push(take[ri] ? AG.calcValue(a, r) : ''); });
      out.changed = hits.length; out.newCol = headers.length - 1; out.name = cname;
    } else if (a.kind === 'delete') {
      var del = {}; hits.forEach(function (ri) { del[ri] = 1; });
      var keep = rawData.map(function (_, i) { return i; }).filter(function (i) { return !del[i]; });
      rekeyRows(keep);
      rawData = rawData.filter(function (_, i) { return !del[i]; });
      filteredData = null; out.changed = hits.length;
    } else if (a.kind === 'filter') {
      filteredData = hits.slice().sort(function (x, y) { return x - y; }); out.changed = hits.length;
    } else if (a.kind === 'unfilter') {
      out.changed = filteredData ? rawData.length - filteredData.length : 0; filteredData = null;
      try { if (typeof activeFilters !== 'undefined') activeFilters = {}; } catch (e) { /* older builds */ }
    } else if (a.kind === 'band') {
      var bname = a.name || (H[a.col] + ' group'), k3 = 2; while (headers.indexOf(bname) >= 0) bname = (a.name || (H[a.col] + ' group')) + ' ' + k3++;
      var tk = {}; hits.forEach(function (ri) { tk[ri] = 1; });
      headers.push(bname); if (typeof colTypes !== 'undefined') colTypes.push('text');
      rawData.forEach(function (r, ri) { r.push(tk[ri] ? AG.bandValue(a, r) : ''); });
      out.changed = hits.length; out.newCol = headers.length - 1; out.name = bname;
    } else if (a.kind === 'sort') {
      sortCol = a.cols[0]; sortDir = a.dir === 'desc' ? 'desc' : 'asc';
    }
    if (a.kind === 'flag' || a.kind === 'calc' || a.kind === 'delete' || a.kind === 'band') { showTable(); try { populatePanelSelects(); } catch (e) { /* panel lists are optional */ } }
    else { try { renderTableHeader(); } catch (e) { /* header */ } renderTable(); try { updateStatus(); } catch (e) { /* status bar */ } }
    try { autoSave(); } catch (e) { /* storage full is reported by autoSave */ }
    if (STL.logStep) try { var d = AG.describe(plan, ctx, res, false), dh = AG.describe(plan, ctx, res, true); STL.logStep('agent', { en: 'Chat instruction', hi: 'बातचीत निर्देश' }, { en: d.join('; '), hi: dh.join('; ') }, { plan: JSON.parse(JSON.stringify(plan)) }); } catch (e) { /* the log is a help */ }
    return out;
  };
  // the matching rows as an Excel file (through the app's own export, so colours and Hindi are kept)
  AG.download = function (hits, name) {
    if (typeof executeExcelExport !== 'function') throw new Error('Excel export is not available here.');
    var keep = filteredData, fn = document.getElementById('excelFilename');
    if (fn) fn.value = (name || 'rows').replace(/[\\/:*?"<>|]+/g, '_').slice(0, 60);
    filteredData = hits.slice().sort(function (x, y) { return x - y; });   // the export reads the visible rows straight away
    try { executeExcelExport(); } finally { filteredData = keep; renderTable(); }
  };
  // put the rows in a new order (or keep only some of them): order = the old row numbers, in the new order. One Undo step; colours, bold, comments move with their rows.
  AG.reorder = function (order, why) {
    if (!grid()) throw new Error('No table is open.');
    pushUndo(); rekeyRows(order);
    var old = rawData; rawData = order.map(function (i) { return old[i]; });
    filteredData = null; try { sortCol = -1; } catch (e) { /* older builds */ }
    showTable(); try { populatePanelSelects(); } catch (e) { /* panel lists are optional */ }
    try { autoSave(); } catch (e) { /* storage full is reported by autoSave */ }
    if (STL.logStep) try { STL.logStep('agent', { en: 'Rearranged the rows', hi: 'पंक्तियाँ नए क्रम में रखीं' }, { en: why || '', hi: why || '' }, {}); } catch (e) { /* the log is optional */ }
    return { rows: rawData.length };
  };
  // replace values in some columns: changes = [{ col, map: { 'L5-FIXED': 'L5' } }] (the cell text must match exactly). One Undo step.
  AG.replaceValues = function (changes, why) {
    if (!grid()) throw new Error('No table is open.');
    pushUndo(); var cells = 0;
    changes.forEach(function (ch) { var map = ch.map || {}; rawData.forEach(function (r) { var v = r[ch.col]; if (v === null || v === undefined) return; var k = String(v); if (Object.prototype.hasOwnProperty.call(map, k) && map[k] !== k) { r[ch.col] = map[k]; cells++; } }); });
    filteredData = null; showTable(); try { populatePanelSelects(); } catch (e) { /* panel lists are optional */ }
    try { autoSave(); } catch (e) { /* storage full is reported by autoSave */ }
    if (STL.logStep) try { STL.logStep('agent', { en: 'Merged variant values', hi: 'अलग-अलग लिखे मान मिलाए' }, { en: why || '', hi: why || '' }, {}); } catch (e) { /* the log is optional */ }
    return { cells: cells };
  };
  // set many cells at once and (optionally) keep only some rows: changes = [{ r, c, v }] with the OLD row numbers, keep = old row numbers to keep, in order. One Undo step.
  AG.setCells = function (changes, why, keep) {
    if (!grid()) throw new Error('No table is open.');
    pushUndo(); var n = 0, removed = 0;
    changes.forEach(function (x) { var row = rawData[x.r]; if (!row || x.c < 0) return; while (row.length <= x.c) row.push(''); row[x.c] = x.v; try { delete cellFormulaMeta[x.r + ':' + x.c]; } catch (e) { /* older builds */ } n++; });
    if (keep && keep.length < rawData.length) { removed = rawData.length - keep.length; rekeyRows(keep); var old = rawData; rawData = keep.map(function (i) { return old[i]; }); try { sortCol = -1; } catch (e) { /* older builds */ } }
    filteredData = null; showTable(); try { populatePanelSelects(); } catch (e) { /* panel lists are optional */ }
    try { autoSave(); } catch (e) { /* storage full is reported by autoSave */ }
    if (STL.logStep) try { STL.logStep('agent', { en: 'Tidied the data', hi: 'डेटा साफ़ किया' }, { en: why || '', hi: why || '' }, {}); } catch (e) { /* the log is optional */ }
    return { cells: n, rows: removed };
  };
  AG.esc = esc;
})(typeof window !== 'undefined' ? window : globalThis);
