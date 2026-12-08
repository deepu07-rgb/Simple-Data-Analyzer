/*
 * The chat's “analyst” skills: what a person asks an analyst after the first numbers, answered offline from the rows (no AI model, every number is added up by the app).
 *   BRIEF     "what should I look at first?", "tell me something interesting", "give me a summary of this file", "is file mein kya khaas hai"
 *   WHY       "why did sales go up in October?", "bikri october mein kyon badhi", "बिक्री क्यों गिरी"   -> the change between two months, split by crop / district / …, and by quantity vs rate
 *   COMPARE   "compare जीरा and गेहूं", "जीरा vs गेहूं sales"                                        -> side by side: every number, and month by month
 *   DIRECTION "is any crop falling?", "which district is rising month by month"                    -> each group's own trend, falling / steady / rising
 *   RANK      "which month had the lowest sales", "top 5 districts by profit"                      -> a ranked list (months included, a number of rows honoured)
 *   COUNT     "how many transactions had payment delay more than 10 days"                          -> a count of the rows that pass a test on a number
 *   ARRANGE   "arrange this file", "one row per employee", "fix the headers"                         -> previews the Clean steps (merged header, one row per record …), runs them on a tap, Undo
 *   REORDER   "check column F, bring employees with level exactly 10 to the top in alphabetical order" -> previews, moves them to the top (or keeps only them), Undo, Excel / PDF
 *   LOOKUP    "basic pay and pay level of employee ID RJJO200924001769"                              -> the one row with that code, with the fields asked for
 * WHY also goes one level deeper inside the biggest mover, says whether the change is unusual for this file, and keeps the person's own reason as a dashboard note.
 * The figures come from STL.source (55-table-source.js): added up from the rows in a normal file, by the engine over EVERY row in a Large File.
 * Each answer ends with buttons for the next question, and asks back (with buttons) when a name is missing instead of guessing.
 *   STL.insight.read(question, ctx) -> null | {kind, ...}     STL.insight.answer(question, ctx, read, title) -> Promise
 */
(function (root) {
  'use strict';
  var STL = root.STL, U = STL && STL.ui; if (!STL || !U || !STL.charts || !STL.ask || !STL.ratioGrowth || !STL.ratioGrowth.util) return;
  var CH = STL.charts, A = STL.ask, T = U.T, esc = U.esc, RG = STL.ratioGrowth, K = RG.util, IA = STL.insight = {};
  var plain = K.plain, pos = K.pos, nameIs = K.nameIs, QTYW = ['quantity', 'qty', 'matra', 'मात्रा', 'units', 'volume', 'weight'];

  // ---------------------------------------------------------------- what is being asked
  var BRIEF = /\bwhat\s+(?:should|do|can)\s+i\s+(?:look|check|see|start|focus)|\bwhere\s+(?:should|do)\s+i\s+start|\bsomething\s+interesting|\banything\s+(?:interesting|unusual|odd|important|useful)|\b(?:any|key|main|top)\s+(?:insights?|findings?|highlights?|takeaways?)|\binsights?\b|\b(?:the\s+)?(?:key|main|top)\s+highlights?\b|\b(?:summar(?:y|ise|ize)|overview)\b.*\b(?:file|data|sheet|this|everything)\b|\b(?:file|data|sheet)\b.*\b(?:summar(?:y|ise|ize)|overview)\b|\bgive\s+me\s+(?:a\s+|an\s+)?(?:summary|overview)\b|\bbrief\s+me\b|\bwhat\s+(?:stands\s+out|does\s+(?:this|the)\s+(?:data|file|sheet)\s+(?:say|show|tell))|\b(?:big|whole)\s+picture\b|\bwalk\s+me\s+through\b|\bfirst\s+look\b|\bwhat(?:'s|\s+is)\s+in\s+(?:this|the)\s+(?:file|data|sheet)\b|\bdescribe\s+(?:this|the)\s+(?:data|file|sheet)\b|\bdata\s+(?:mein|me)\s+kya\s+(?:dikh|hai|khaas)|\b(?:is\s+)?(?:data|file)\s+ke\s+(?:baare|bare)\s+(?:mein|me)\b|\bkya\s+(?:dekhna|khaas|khas)|\bkuch\s+(?:khaas|khas|interesting)|\bmukhya\s+baat|\bfile\s+(?:ka\s+)?saransh\b|सारांश|मुख्य\s+बातें|कुछ\s+खास|क्या\s+(?:देखना|खास)|दिलचस्प|(?:डेटा|फ़ाइल|फाइल)\s+के\s+बारे\s+में|डेटा\s+में\s+क्या/i;
  var WHY = /\bwhy\b|\bwhat\s+(?:caused|drove|led\s+to|made|happened\s+to)\b|\breason\s+(?:for|behind)\b|\bwhat(?:'s|\s+is)\s+behind\b|\bhow\s+come\b|\bwhat\s+happened\b|\bkyun\b|\bkyon\b|\bkaran\b|\bwajah\b|\bkaise\s+(?:badh|ghat|gir)|क्यों|कारण|वजह/i;
  var CHANGE = /\b(go|goes|went|gone|going|rise|rises|rose|risen|fall|falls|fell|fallen|drop|drops|dropped|increase[ds]?|decrease[ds]?|up|down|high|higher|low|lower|jump(?:ed)?|spike[ds]?|dip(?:ped)?|decline[ds]?|grew|grow|grown|change[ds]?|improve[ds]?|worsen(?:ed)?|badh\w*|ghat\w*|gir\w*|kam|zyada|jyada)\b|बढ़|घट|कम(?=\s|$|[?.!,])|ज्यादा|ज़्यादा|गिर|उछाल|बदल|तेज़ी|मंदी/i;
  var UPW = /\b(up|rise[ns]?|rose|risen|increase[ds]?|jump(?:ed)?|spike[ds]?|higher|high|grew|grow|improve[ds]?|badh\w*|zyada|jyada)\b|बढ़|ज्यादा|ज़्यादा|उछाल|तेज़ी/i, DOWNW = /\b(down|fall[s]?|fell|fallen|drop(?:s|ped)?|decrease[ds]?|dip(?:ped)?|decline[ds]?|lower|low|ghat\w*|gir\w*|kam)\b|घट|कम(?=\s|$|[?.!,])|गिर|मंदी/i;
  var COMPARE = /\b(compare|compared|comparison|versus|vs\.?|v\/s|difference\s+between|against|tulna|muqabla|mukabla|muqabala)\b|तुलना|बनाम|मुकाबला/i;
  var FALLING = /\b(fall|falling|declin\w+|decreas\w+|drop\w*|shrink\w*|downward|downhill|weaken\w*|sinking|down|ghat\w*|gir\w*)\b|घट|गिरावट|गिर/i, RISING = /\b(rising|growing|increas\w+|upward|uphill|improv\w+|strengthen\w*|up|badh\w*)\b|बढ़|बढ़त/i;
  var TRENDW = /\b(trend\w*|direction|month\s*by\s*month|over\s+time|monthly|steadily|consistently)\b|रुझान|महीने\s*दर|ट्रेंड/i, ANYW = /\b(any|which|is\s+there|are\s+there|koi|kaun|kaunsa|kaunse|kis|kisi)\b|कोई|कौन|किस|कौनसा|कौन-सा/i;
  var HIW = /\b(most|highest|max(?:imum)?|best|top|biggest|largest|greatest|peak|zyada|jyada|adhik|sabse\s+(?:zyada|jyada|adhik|bada|achha|accha|achchha|acha)|better|strongest)\b|शीर्ष|टॉप|सबसे\s*(?:ज़्यादा|ज्यादा|अधिक|बड़ा|अच्छा)|अधिकतम|सर्वाधिक/i, LOW = /\b(least|lowest|min(?:imum)?|worst|bottom|smallest|fewest|weakest|kam|sabse\s+(?:kam|chhota|chota))\b|सबसे\s*(?:कम|छोटा|खराब)|न्यूनतम|सबसे\s+कम/i;
  // a value named in the question (a designation, a district …) becomes a filter, whatever number it is asked about
  function valueConds(raw, ctx, skip) { var out = []; try { ((A.parse(raw, ctx.H, ctx.R, ctx.cat) || {}).vals || []).forEach(function (v) { if (skip.indexOf(v.col) < 0 && !out.some(function (x) { return x.col === v.col; })) out.push({ col: v.col, op: 'ieq', value: v.value }); }); } catch (e) { /* no value filters */ } return out; }
  var BARECOUNT = /^\s*(?:the\s+)?(?:employees?|staff|people|persons?|workers?|karmachari\w*|कर्मचारी)\s+(?:with|having|whose|earning|drawing|paid|getting)\b/i;      // “employees with basic pay between 30000 and 35000”: a count
  var EARNW = /\b(earn\w*|draw|draws|drawing|paid|gets?|getting|receive\w*)\b/i;
  var COUNTW = /\b(how\s+many|number\s+of|count|kitne|kitni|kitna)\b|कितने|कितनी|गिनती|संख्या/i;
  // “at least 100000” and “up to 20000” include the number itself; “above” and “below” do not
  var CMP = [[/\b(?:at\s+least|no\s+less\s+than|not\s+less\s+than|minimum\s+of)\b/i, '>='], [/\b(?:at\s+most|up\s*to|no\s+more\s+than|not\s+more\s+than|maximum\s+of|within)\b/i, '<='],
    [/\b(?:more\s+than|greater\s+than|higher\s+than|above|over|exceed(?:s|ing)?|beyond|bigger\s+than|longer\s+than)\b|से\s*(?:ज़्यादा|ज्यादा|अधिक|ऊपर)/i, '>'], [/\b(?:less\s+than|fewer\s+than|lower\s+than|below|under|smaller\s+than|shorter\s+than)\b|से\s*(?:कम|नीचे)/i, '<'],
    [/\b(?:exactly|equal\s+to|equals?|precisely)\b/i, '=']];
  var OPNAME = { '>': 'gt', '<': 'lt', '>=': 'gte', '<=': 'lte' };
  var ARRANGE = /\b(?:one\s+row\s+per|single\s+header|merge\s+(?:the\s+)?headers?|fix\s+(?:the\s+)?(?:headers?|heading|layout|format)|data\s+arrang\w*|excel\s+(?:skill|arrang\w*)|(?:make|set)\s+(?:this|the|my)\s+(?:file|data|sheet|excel)\s+(?:ready|proper|usable|clean|tidy|right))\b|\b(?:arrange|re-?arrange|organi[sz]e|restructure|reshape|re-?format)\s+(?:this|the|my|whole|entire)?\s*(?:whole\s+|entire\s+)?(?:file|data|sheet|excel|table|records?)\b(?!.*\b(?:by|according|ascending|descending|alphabet\w*|order)\b)|(?:फ़?ाइल|डेटा|शीट)\s*(?:को\s*)?(?:व्यवस्थित|सजाओ)|व्यवस्थित\s*करो/i;
  var ONTOP = /\b(?:on|at|to|in)\s+(?:the\s+)?top\b|\btop\s+of\s+(?:the\s+)?(?:list|sheet|file|table|excel)\b|\b(?:sabse\s+)?(?:upar|uper|oopar|pehle|shuru)\b|ऊपर|सबसे\s+पहले|शुरू\s+में|\bfirst\b/i;
  var ORDERW = /\b(?:alphabet\w*|a\s*(?:to|-|→)\s*z|sort\w*|arrange\w*|rearrange\w*|re-?order\w*|order)\b|वर्णानुक्रम|क्रम/i;
  var PEOPLEW = /\b(employees?|staff|people|persons?|workers?|logo|karmachari\w*|karamchari\w*|headcount|strength|manpower)\b|कर्मचारी|लोग/i;
  var ROWW = /\b(transactions?|rows?|records?|entries|entry|orders?|sales\s+entries|lenden|lines?|cases?|deals?|bills?|invoices?|visits?|trips?|people|persons?)\b|लेनदेन|पंक्ति|रिकॉर्ड|प्रविष्टि|बिल/i;

  // ---------------------------------------------------------------- small helpers
  function groupCols(ctx) { return ctx.cat.filter(function (c) { return c.cat && c.catOk && !c.measure && !c.date && c.vals && c.vals.length >= 2 && c.vals.length <= 60; }); }
  var NOSUM = ['day', 'days', 'din', 'दिन', 'rate', 'दर', 'price', 'percent', 'pct', 'ratio', 'moisture', 'humidity', 'नमी', 'age', 'score', 'rating', 'delay', 'देरी', 'temperature', 'speed', 'distance'];      // numbers that are averaged, never added up
  function fnOf(c) { try { if (c.words && c.words.some(function (w) { return NOSUM.some(function (n) { return A.sameWord(w, n); }); })) return 'avg'; return CH.fnFor(c.p) === 'avg' ? 'avg' : 'sum'; } catch (e) { return 'sum'; } }
  function defaultMeasure(ctx) { var ms = K.measures(ctx); return ms.filter(function (c) { return nameIs(c, K.SALEW); })[0] || ms.filter(function (c) { return nameIs(c, K.PROFITW); })[0] || ms.filter(function (c) { return fnOf(c) === 'sum'; })[0] || ms[0] || null; }
  function fmt(n) { if (n === null || n === undefined || isNaN(n)) return '–'; var a = Math.abs(n); return plain(n, a >= 1000 ? 0 : a >= 100 ? 1 : 2).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, ''); }
  function sgn(n) { return (n >= 0 ? '+' : '−') + fmt(Math.abs(n)); }
  function pct(n) { return RG.fmtPct(n, true); }
  function chip(label, q) { return '<button class="tb-btn" data-q="' + esc(q) + '">' + esc(label) + '</button>'; }
  function chips(list) { return '<div class="ch-acts" style="margin-top:8px;display:flex;flex-wrap:wrap;gap:6px">' + list.map(function (x) { return chip(x[0], x[1]); }).join('') + '</div>'; }
  function bar(v, mx, color) { return '<span style="display:inline-block;height:8px;border-radius:3px;background:' + (color || '#4f7cff') + ';width:' + Math.max(2, Math.round(Math.abs(v) / (mx || 1) * 90)) + 'px;margin-right:6px;vertical-align:middle"></span>'; }
  function used(ctx, n, cols) { return '<div class="ch-used">🧾 ' + esc(T('What this used: ', 'इसमें क्या लिया: ') + plain(n) + T(' rows', ' पंक्तियाँ') + ' · ' + T('columns: ', 'कॉलम: ') + cols.map(function (i) { return '“' + ctx.H[i] + '”'; }).join(', ')) + '</div>'; }
  function table(head, rows, align) {
    return '<div class="ch-tbl"><table style="width:100%;border-collapse:collapse;font-size:12px"><thead><tr>' + head.map(function (h, i) { return '<th style="text-align:' + (align && align[i] || 'left') + '">' + esc(h) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      rows.map(function (r) { return '<tr>' + r.map(function (c, i) { return '<td style="text-align:' + (align && align[i] || 'left') + '">' + (c && c.html !== undefined ? c.html : esc(c)) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>';
  }
  function prep(q, ctx) { return K.prepare(q, ctx); }
  function measureOf(ctx, text, notCols) { var n = K.columnsNamed(ctx, text).filter(function (c) { return !notCols || notCols.indexOf(c.i) < 0; })[0]; return n || null; }
  function groupNamed(ctx, qw) { return groupCols(ctx).filter(function (c) { return pos(c, qw) < 99; }).sort(function (a, b) { return pos(a, qw) - pos(b, qw); }); }
  function askMeasure(ctx, q, say) {      // ask back: which number?
    var ms = K.measures(ctx).slice(0, 6); return { kind: 'ask', say: say, buttons: ms.map(function (c) { return [c.name, q + ' ' + c.name]; }) };
  }

  // ---------------------------------------------------------------- reading the question
  IA.read = function (q, ctx) {
    if (!ctx || !ctx.cat || (ctx.big && ctx.legacy) || !ctx.R || !ctx.R.length) return null;
    try { var rd = reorderRead(String(q || ''), prep(String(q || ''), ctx), ctx); if (rd) return rd; } catch (e) { /* not a reorder question */ }      // before a row command can take “sort” for its own
    try { var cr = chartReqRead(String(q || ''), prep(String(q || ''), ctx), ctx); if (cr) return cr; } catch (e) { /* not a chart request */ }      // “column F … level wise”, “column H … 10,000 to 20,000 …”, “column I … male and female … donut”
    if (ARRANGE.test(String(q || '')) && STL.tidyPreview && !/\b(chart|graph|dashboard|column\s+named)\b/i.test(String(q || ''))) return { kind: 'arrange', text: String(q || '') };      // arranging the file, before a row command can take “arrange” for a sort
    try { var pl = STL.agent && STL.agent.read ? STL.agent.read(q, ctx) : null; if (pl && pl.ok && pl.command && !WHY.test(String(q || ''))) return null; } catch (e) { /* the agent decides about row actions: colour, filter, delete … */ }
    var raw = String(q || ''), text = prep(raw, ctx), both = raw + ' ' + text, qw = A.words(text), dcs = K.dateCols(ctx), dc = dcs[0] || null;
    if (/\b(add|create|insert|new|naya|nayi|jodo)\s+(a\s+)?(new\s+)?column\b|कॉलम\s*जोड़/i.test(raw)) return null;
    if (/\b(dashboard|headline|chart\s*\d|kpi)\b|डैशबोर्ड|मुख्य\s*संख्या|हेडलाइन/i.test(both)) return null;
    var named = K.columnsNamed(ctx, text), grp = groupNamed(ctx, qw);
    var hasBy = /\b(by|per|for\s+each|each|wise)\b|के\s*अनुसार|अनुसार|के\s*हिसाब|वार\b/i.test(both);

    // BRIEF
    if (BRIEF.test(both) && !named.length && !hasBy) return { kind: 'brief' };

    // RANGE: “what is the pay range”, “range of basic pay”, “minimum and maximum basic pay”: lowest, highest, middle and average of one number
    if (/\b(range|spread|min(?:imum)?\s+(?:and|&|to)\s+max(?:imum)?|lowest\s+(?:and|to)\s+highest|smallest\s+(?:and|to)\s+(?:largest|biggest))\b|न्यूनतम\s+और\s+अधिकतम/i.test(raw) && !hasBy && !/\bage\s+range|\bbands?\b|\bbuckets?\b/i.test(raw)) {
      var rm = named.filter(function (c) { return c.measure; })[0] || (K.measures(ctx).length === 1 ? K.measures(ctx)[0] : null); if (rm) return { kind: 'range', col: rm.i, text: raw, conds: valueConds(raw, ctx, [rm.i]) };
    }
    // HOW MANY COLUMNS: “how many columns are there”, “kitne column hain”
    if (/\b(?:how\s+many|number\s+of|count\s+of)\s+(?:columns|fields|headings|headers)\b|\bcolumns?\s+(?:count|kitne)\b|कितने\s+कॉलम|कॉलम\s+की\s+संख्या/i.test(raw) && !hasBy) return { kind: 'colcount', text: raw };
    // WHICH YEAR HAD THE MOST / FEWEST JOININGS: “which year had the highest recruitment”
    if (dc && !hasBy && /\b(?:which|what)\s+year\b|कौन\s+सा\s+(?:साल|वर्ष)/i.test(raw) && (HIW.test(both) !== LOW.test(both)) && /\b(?:recruit\w*|hir(?:ed|es|ing)|join\w*|appoint\w*|bharti|intake)\b|भर्ती|नियुक्त/i.test(raw)) return { kind: 'yearrank', col: dc.i, dir: HIW.test(both) ? 'hi' : 'lo', text: raw, conds: valueConds(raw, ctx, [dc.i]) };
    // THE EARLIEST / LATEST DATE: “latest joining year”, “senior most employee joined in which year”, “when did the first person join”
    if (dc && !hasBy && !COUNTW.test(both) && /\b(latest|last|most\s+recent|newest|junior\s*most|earliest|first|oldest|senior\s*most|pehla|pehle|aakhri|akhri)\b/i.test(raw) && /\b(join\w*|hir(?:ed|ing)|appoint\w*|recruit\w*|bharti|date|year|when)\b|भर्ती|नियुक्त/i.test(raw) && !/\b(top|bottom|first|last)\s+\d/i.test(raw)) {
      var late = /\b(latest|last|most\s+recent|newest|junior\s*most|aakhri|akhri)\b/i.test(raw); return { kind: 'dateext', col: dc.i, fn: late ? 'max' : 'min', text: raw, conds: valueConds(raw, ctx, [dc.i]) };
    }
    // SAME VALUE AS ONE ROW: “how many employees have the same basic pay as employee RJ0000500”
    var UNITF = function (t) { return t.replace(/(\d),(\d{3})/g, '$1$2').replace(/(\d+(?:\.\d+)?)\s*(lakhs?|lacs?|लाख|crores?|करोड़|cr|thousand|hazaar|hazar|हज़ार|हजार|k)\b/gi, function (m0, n, u) { u = u.toLowerCase(); return String(Math.round(parseFloat(n) * (/^(lakh|lac|लाख)/.test(u) ? 1e5 : /^(crore|करोड़|cr)/.test(u) ? 1e7 : 1e3) * 1000) / 1000); }); };
    if (/\b(same|equal|identical|matching)\b[^.?]*\b(as|to|with|like)\b|\bbarabar\b|बराबर|समान/i.test(raw) && !hasBy) {
      var sid = idTokens(raw).filter(function (t) { return /[A-Za-z]/.test(t) && /\d/.test(t) && t.length >= 6; })[0], smc = named.filter(function (c) { return !IDHEAD.test(String(c.name)); })[0];
      if (sid && smc) return { kind: 'samevalue', token: sid, col: smc.i, text: raw };
    }
    // A FIGURE OVER THE ROWS THAT PASS A TEST ON THE SAME NUMBER: “average basic pay of employees earning at least 50000”, “total pay of those above 1 lakh”
    var awf = explicitFn(both), awm = named.filter(function (c) { return c.measure; });
    if (awf && awm.length === 1 && !hasBy && !/^\s*(?:which|what)\b|^\s*\w+\s+(?:with|having|where|whose)\b/i.test(raw) && !COUNTW.test(both) && !/\b(?:above|over|more\s+than|below|under|less\s+than)\s+(?:the\s+)?(?:average|avg|mean|median)\b/i.test(both)) {
      var awop = null; CMP.forEach(function (c) { if (!awop && (c[0].test(raw) || c[0].test(text))) awop = c[1]; });
      var awn = /(?:^|[^\w.])(\d[\d,]*(?:\.\d+)?)(?=\s|$|[?.!,])/.exec(UNITF(raw));
      if (awop && awn) return { kind: 'aggwhere', col: awm[0].i, fn: awf, op: awop, value: parseFloat(awn[1].replace(/,/g, '')), text: raw, conds: valueConds(raw, ctx, [awm[0].i]) };
    }
    // WHO HAS THE HIGHEST / LOWEST (a big file: the people skill reads only the rows in the editor): the value, then the people who hold it
    if (ctx.big && /\b(who|which\s+(?:employee|person|worker|staff)|kaun|kiska|kiski)\b|कौन|किसका|किसकी/i.test(raw) && (HIW.test(both) || LOW.test(both)) && HIW.test(both) !== LOW.test(both) && !hasBy && !/\b(top|bottom)\s+\d|\b(first|last)\s+\d/i.test(both)) {
      var xm = named.filter(function (c) { return c.measure; })[0]; if (xm) return { kind: 'extreme', col: xm.i, fn: HIW.test(both) ? 'max' : 'min', text: raw, conds: valueConds(raw, ctx, [xm.i]) };
    }
    // HAVING: “which designation has more than 20000 employees”, “how many districts have above 5000 staff”, “districts with average basic pay below 30000”
    var hgrp = grp.length ? grp : named.filter(function (c) { return c.cat && !c.measure && !c.date && c.vals && c.vals.length >= 2 && c.vals.length <= 60; });
    if (hgrp.length && !hasBy && /\b(which|what|list|show|name|kaun|kaunse|kon|how\s+many|kitne|kitni)\b|कौन|कितने|कितनी|^\s*(?:the\s+)?\w+\s+(?:with|having|where|whose)\b/i.test(both)) {
      var hop = null; CMP.forEach(function (c) { if (!hop && (c[0].test(raw) || c[0].test(text))) hop = c[1]; });
      var hnm = /(?:^|[^\w.])(\d[\d,]*(?:\.\d+)?)(?=\s*(?:$|[\s?.!,]))/.exec(UNITF(text)), hmeas = named.filter(function (c) { return c.measure && c.i !== hgrp[0].i; })[0], hfn = /\b(average|avg|mean)\b|औसत/i.test(both) ? 'avg' : /\b(total|sum)\b|कुल/i.test(both) ? 'sum' : null;
      var hrows = ROWW.test(both) || PEOPLEW.test(both) || /\b(?:number|count|no\.?)\s+of\b/i.test(both);
      if (hop && hnm && ((hrows && !hmeas) || (hmeas && hfn))) {      // a number column named without “average / total” is a test on that number (female employees with basic pay above 40000), not on a group

        var hvs = []; try { ((A.parse(raw, ctx.H, ctx.R, ctx.cat) || {}).vals || []).forEach(function (v) { if (v.col !== hgrp[0].i && !hvs.some(function (x) { return x.col === v.col; })) hvs.push({ col: v.col, op: 'ieq', value: v.value }); }); } catch (e) { /* no value filters */ }
        return { kind: 'having', g: hgrp[0].i, y: hmeas && hfn && !(hrows && !hmeas) ? hmeas.i : -1, fn: hmeas && hfn ? hfn : 'count', op: hop, value: parseFloat(hnm[1].replace(/,/g, '')), howmany: /\b(how\s+many|kitne|kitni)\b|कितने|कितनी/i.test(both), conds: hvs, text: raw };
      }
    }

    // COUNT … where a number passes a test
    var soleNum = K.measures(ctx).length === 1 ? K.measures(ctx)[0] : null;      // one number column: “employees earn less than 20000” can only mean that one
    var yearsAsked = /\b(?:19|20)\d{2}\s*(?:and|to|-|–)\s*(?:19|20)\d{2}\b/.test(raw) && dc && /\b(join\w*|hire\w*|hired|recruit\w*|appoint\w*|bharti|retire\w*|born|year|years|saal|sal)\b|भर्ती|नियुक्त|वर्ष|साल/i.test(raw);      // “joined between 2008 and 2012”: years of a date column, not a pay limit
    if ((COUNTW.test(both) || BARECOUNT.test(raw)) && (ROWW.test(both) || named.length || (soleNum && (PEOPLEW.test(both) || EARNW.test(both)))) && !hasBy && !yearsAsked) {
      var op = null; CMP.forEach(function (c) { if (!op && (c[0].test(raw) || c[0].test(text))) op = c[1]; });
      // “1 lakh”, “2.5 crore”, “50 thousand”, “50k”, “1 लाख”: the number is written with its unit
      var UNIT = function (t) { return t.replace(/(\d),(\d{3})/g, '$1$2').replace(/(\d+(?:\.\d+)?)\s*(lakhs?|lacs?|लाख|crores?|करोड़|cr|thousand|hazaar|hazar|हज़ार|हजार|k)\b/gi, function (m0, n, u) { u = u.toLowerCase(); return String(Math.round(parseFloat(n) * (/^(lakh|lac|लाख)/.test(u) ? 1e5 : /^(crore|करोड़|cr)/.test(u) ? 1e7 : 1e3) * 1000) / 1000); }); };
      var ut = UNIT(text), bw = /\bbetween\s+(\d+(?:\.\d+)?)\s*(?:and|to|-|–)\s*(\d+(?:\.\d+)?)\b|\b(\d+(?:\.\d+)?)\s*(?:se|से)\s*(\d+(?:\.\d+)?)\s*(?:ke|के)?\s*(?:beech|bich|बीच|tak|तक)\b/i.exec(UNIT(raw)) || /\bbetween\s+(\d+(?:\.\d+)?)\s*(?:and|to|-|–)\s*(\d+(?:\.\d+)?)\b/i.exec(ut);
      var nm = bw ? null : /(?:^|[^\w.])(\d[\d,]*(?:\.\d+)?)(?=\s*(?:days?|din|दिन|%|rs|₹|rupees?|kg|quintals?|units?|times|se\b|से|$|[\s?.!,]))/i.exec(ut);
      var tcol = named.filter(function (c) { return nameIs(c, K.SALEW) || true; })[0] || (soleNum && (ROWW.test(both) || PEOPLEW.test(both) || EARNW.test(both)) ? soleNum : null);      // “how many employees earn less than 20000”: the file has one number column, so that is the one
      // “female employees with basic pay above 40000”: a value of another column named in the sentence is part of the test (it was dropped before, which counted everyone)
      var vcs = []; try { ((A.parse(raw, ctx.H, ctx.R, ctx.cat) || {}).vals || []).forEach(function (v) { if (tcol && v.col !== tcol.i && !vcs.some(function (x) { return x.col === v.col; })) vcs.push({ col: v.col, op: 'ieq', value: v.value }); }); } catch (e) { /* no value filters */ }
      // “how many people draw salary above the average”: the limit is a figure counted from the file (average / median), then the rows are counted against it
      var sm = /\b(?:above|over|more\s+than|higher\s+than|greater\s+than|exceed\w*|below|under|less\s+than|lower\s+than)\s+(?:the\s+|its\s+|their\s+)?(average|avg|mean|median)\b/i.exec(both);
      if (sm && tcol && !nm && !bw) return { kind: 'countwhere', col: tcol.i, op: /\b(?:below|under|less|lower)/i.test(sm[0]) ? '<' : '>', stat: /median/i.test(sm[1]) ? 'median' : 'avg', text: raw, conds: vcs };
      if (bw && tcol) { var b1 = parseFloat(bw[1] || bw[3]), b2 = parseFloat(bw[2] || bw[4]); return { kind: 'countwhere', col: tcol.i, op: 'between', value: Math.min(b1, b2), value2: Math.max(b1, b2), text: raw, conds: vcs }; }
      if (op && nm && tcol) return { kind: 'countwhere', col: tcol.i, op: op, value: parseFloat(nm[1].replace(/,/g, '')), text: raw, conds: vcs };
    }

    // LOOKUP — “the employee with ID RJJO200924001769: what is the basic pay?”: one row found by the code in the question
    if (!COUNTW.test(both) && !hasBy) {
      var lk = lookupRead(raw, text, ctx, named); if (lk) return lk;
    }

    // WHY — only with a number and a date column to look at over time
    if (dc && WHY.test(both) && (CHANGE.test(both) || /\bwhat\s+happened\s+to\b/i.test(both))) {
      var y = named.filter(function (c) { return c.i !== dc.i; })[0];
      var mi = K.monthsIn(text), mo = K.monthsIn(raw);
      var months = mi.months.length ? mi.months : mo.months, iso = mi.iso.length ? mi.iso : mo.iso;
      if (!y) return askMeasure(ctx, raw, T('Which number do you want me to explain?', 'किस संख्या का कारण जानना है?'));
      return { kind: 'why', y: y.i, t: dc.i, months: months, iso: iso, up: UPW.test(both) && !DOWNW.test(both), down: DOWNW.test(both) && !UPW.test(both), peak: HIW.test(both) || /\bpeak\b|\bspike|उछाल/i.test(both), trough: LOW.test(both) || /\bdip\b|\blow\b/i.test(both), text: raw };
    }

    // COMPARE two values of one column
    if (COMPARE.test(both) && groupCols(ctx).length) {
      var low = text.toLowerCase(), found = [];
      groupCols(ctx).forEach(function (c) { var hit = c.vals.filter(function (v) { var t = String(v).trim().toLowerCase(); return t.length >= 2 && low.indexOf(t) >= 0; }); if (hit.length) found.push({ col: c, vals: hit }); });
      var two = found.filter(function (f) { return f.vals.length >= 2; })[0];
      if (two) { var ord = two.vals.slice().sort(function (a, b) { return low.indexOf(String(a).toLowerCase()) - low.indexOf(String(b).toLowerCase()); }); return { kind: 'compare', col: two.col.i, a: ord[0], b: ord[1], y: (named.filter(function (c) { return c.i !== two.col.i; })[0] || {}).i }; }
      if (found.length === 1) return { kind: 'ask', say: T('Compare “' + found[0].vals[0] + '” with which other “' + found[0].col.name + '”?', '“' + found[0].vals[0] + '” की तुलना किस अन्य “' + found[0].col.name + '” से करें?'), buttons: found[0].col.vals.filter(function (v) { return v !== found[0].vals[0]; }).slice(0, 6).map(function (v) { return [String(v), 'compare ' + found[0].vals[0] + ' and ' + v]; }) };
    }

    // DIRECTION — which groups are rising or falling
    if (dc && (FALLING.test(both) || RISING.test(both)) && (TRENDW.test(both) || (ANYW.test(both) && grp.length)) && !WHY.test(both)) {
      var yy = named.filter(function (c) { return c.i !== dc.i; })[0] || defaultMeasure(ctx); if (!yy) return null;
      var gs = grp.length ? grp.slice(0, 1) : groupCols(ctx).slice(0, 2);
      if (gs.length) return { kind: 'direction', y: yy.i, t: dc.i, groups: gs.map(function (g) { return g.i; }), want: FALLING.test(both) && !RISING.test(both) ? 'down' : RISING.test(both) && !FALLING.test(both) ? 'up' : 'both' };
    }

    // RANK — “which month had the lowest sales”, “top 5 districts by profit”
    var sup = HIW.test(both) ? 'hi' : LOW.test(both) ? 'lo' : null, topn = /\b(top|bottom|first|last|best|worst)\s+(\d{1,3})\b|\b(\d{1,3})\s+(best|worst|top|bottom)\b|(शीर्ष|टॉप)\s*(\d{1,3})/i.exec(both);
    if (sup || topn) {
      var wantMonth = dc && pos(dc, qw) < 99 && !hasBy, gg = wantMonth ? null : grp[0];
      var N = topn ? parseInt(topn[2] || topn[3] || topn[6], 10) : null; if (topn && /bottom|worst|last/i.test(topn[1] || topn[4] || '')) sup = 'lo'; if (topn && !sup) sup = 'hi';
      if ((wantMonth || (gg && (N || (ROWW.test(both) && !named.length)))) && !/\btrend\b/i.test(both)) {
        var ym = named.filter(function (c) { return !(dc && c.i === dc.i); })[0] || null, rows = (ROWW.test(both) || PEOPLEW.test(both) || /\b(?:number|count|no\.?)\s+of\b|\bhow\s+many\b|कितने|संख्या/i.test(both)) && !ym;      // “top 3 designations by number of employees” counts people; it is not a pay total
        if (!ym && !rows) ym = defaultMeasure(ctx);
        if (ym || rows) return { kind: 'rank', by: wantMonth ? dc.i : gg.i, month: !!wantMonth, y: ym ? ym.i : -1, dir: sup || 'hi', n: N, fn: explicitFn(both) };
      }
    }
    return null;
  };

  // ---------------------------------------------------------------- figures
  function pickPeriod(keys, want, ends) { if (!want) return null; if (typeof want === 'string') return keys.indexOf(want) >= 0 ? want : null; var f = keys.filter(function (k) { return +k.slice(5) === want; }); return f.length ? f[f.length - 1] : null; }

  // is this change big for this file? it is set against every other month-to-month change in the same totals
  function swingOf(keys, v, A_, B_) {
    var ia = keys.indexOf(A_), ib = keys.indexOf(B_); if (ib !== ia + 1 || keys.length < 5) return null;
    var ch = []; for (var i = 1; i < keys.length; i++) { if (v[i - 1]) ch.push({ i: i, p: (v[i] - v[i - 1]) / Math.abs(v[i - 1]) * 100 }); }
    if (ch.length < 4) return null;
    var abs = ch.map(function (c) { return Math.abs(c.p); }).sort(function (a, b) { return a - b; }), med = abs.length % 2 ? abs[(abs.length - 1) / 2] : (abs[abs.length / 2 - 1] + abs[abs.length / 2]) / 2;
    var me = ch.filter(function (c) { return c.i === ib; })[0]; if (!me) return null;
    var mine = Math.abs(me.p), rank = ch.filter(function (c) { return Math.abs(c.p) > mine; }).length + 1, ratio = med ? mine / med : null;
    return { pct: me.p, typical: med, rank: rank, of: ch.length, ratio: ratio, level: ratio === null ? 'normal' : ratio >= 3 && rank <= 2 ? 'unusual' : ratio >= 1.5 ? 'larger' : 'normal' };
  }
  function whyFigures(ctx, r) {
    var S = STL.source(ctx), fn = fnOf(ctx.cat[r.y]);
    return S.months(r.t, r.y, fn).then(function (mt) {
      var keys = mt.keys, val = {}, cnt = {}; keys.forEach(function (k, i) { val[k] = mt.v[i]; cnt[k] = mt.n[i]; });
      if (keys.length < 2) return { err: T('There are fewer than two months in “' + ctx.H[r.t] + '”, so there is nothing to compare.', '“' + ctx.H[r.t] + '” में दो से कम महीने हैं, तुलना नहीं हो सकती।') };
      var named = r.iso.length ? r.iso : r.months, A_ = null, B_ = null, how = '';
      var p1 = named[0] !== undefined ? pickPeriod(keys, named[0]) : null, p2 = named[1] !== undefined ? pickPeriod(keys, named[1]) : null;
      if (p1 && p2) { A_ = p1; B_ = p2; how = 'two'; }
      else if (p1) { var i1 = keys.indexOf(p1); if (i1 > 0) { A_ = keys[i1 - 1]; B_ = p1; how = 'prev'; } else { A_ = p1; B_ = keys[1]; how = 'next'; } }
      else {
        var best = null; for (var i = 1; i < keys.length; i++) { var d = val[keys[i]] - val[keys[i - 1]]; if (r.up && d <= 0) continue; if (r.down && d >= 0) continue; if (!best || Math.abs(d) > Math.abs(best.d)) best = { a: keys[i - 1], b: keys[i], d: d }; }
        if (r.peak && !r.down) { var pk = keys.slice().sort(function (a, b) { return val[b] - val[a]; })[0], ip = keys.indexOf(pk); if (ip > 0) best = { a: keys[ip - 1], b: pk }; }
        if (r.trough && !r.up) { var tr = keys.slice().sort(function (a, b) { return val[a] - val[b]; })[0], it = keys.indexOf(tr); if (it > 0) best = { a: keys[it - 1], b: tr }; }
        if (!best) return { err: T('I could not find a month in which this number moved ' + (r.up ? 'up' : 'down') + '.', 'ऐसा कोई महीना नहीं मिला जिसमें यह संख्या ' + (r.up ? 'बढ़ी' : 'घटी') + '।') };
        A_ = best.a; B_ = best.b; how = 'auto';
      }
      var va = val[A_], vb = val[B_], delta = vb - va;
      var out = { fn: fn, from: A_, to: B_, how: how, a: va, b: vb, delta: delta, pct: va ? delta / Math.abs(va) * 100 : null, nA: cnt[A_] || 0, nB: cnt[B_] || 0, cols: [], split: null };
      out.swing = swingOf(keys, mt.v, A_, B_);
      var gc = groupCols(ctx), qc = K.measures(ctx).filter(function (c) { return nameIs(c, QTYW) && c.i !== r.y; })[0], needQ = qc && fn === 'sum';
      return Promise.all(gc.map(function (g) { return S.monthGroups(r.t, g.i, r.y, fn); }).concat(needQ ? [S.months(r.t, qc.i, 'sum')] : [])).then(function (res) {
        gc.forEach(function (g, gi) {        // by each grouping column: who moved the number
          var items = res[gi].groups.filter(function (x) { return x.v[A_] !== undefined || x.v[B_] !== undefined; }).map(function (x) { var p = x.v[A_] === undefined || x.v[A_] === null ? 0 : x.v[A_], z = x.v[B_] === undefined || x.v[B_] === null ? 0 : x.v[B_]; return { name: x.k, a: p, b: z, d: z - p }; });
          if (items.length < 2) return;
          var totalAbs = items.reduce(function (s, it) { return s + Math.abs(it.d); }, 0) || 1; items.sort(function (p, q2) { return Math.abs(q2.d) - Math.abs(p.d); });
          out.cols.push({ i: g.i, name: g.name, items: items, conc: Math.abs(items[0].d) / totalAbs });
        });
        out.cols.sort(function (p, q2) { return q2.conc - p.conc; }); out.cols = out.cols.slice(0, 3);
        if (needQ) {       // quantity × rate (when the file has a quantity column next to a money column that adds up)
          var qm = res[gc.length], ia = qm.keys.indexOf(A_), ib = qm.keys.indexOf(B_), Qa = ia >= 0 ? qm.v[ia] : 0, Qb = ib >= 0 ? qm.v[ib] : 0;
          if (Qa > 0 && Qb > 0) { var Pa = va / Qa, Pb = vb / Qb; out.split = { q: qc.name, Qa: Qa, Qb: Qb, Pa: Pa, Pb: Pb, vol: (Qb - Qa) * Pa, rate: (Pb - Pa) * Qb }; }
        }
        var c0 = out.cols[0], it0 = c0 && c0.items[0], others = gc.filter(function (g) { return c0 && g.i !== c0.i; });
        if (!c0 || !others.length || !delta || Math.abs(it0.d / delta) < 0.25 || (out.swing && out.swing.level === 'normal')) return out;       // an ordinary wobble has no one cause to dig into
        // one level deeper: inside the biggest mover, which other group moved it
        var cond = [{ col: c0.i, op: 'ieq', value: it0.name }];
        return Promise.all(others.map(function (g) { return S.monthGroups(r.t, g.i, r.y, fn, cond); })).then(function (dr) {
          var best = null;
          others.forEach(function (g, k) {
            var items = dr[k].groups.filter(function (x) { return x.v[A_] !== undefined || x.v[B_] !== undefined; }).map(function (x) { var p = x.v[A_] == null ? 0 : x.v[A_], z = x.v[B_] == null ? 0 : x.v[B_]; return { name: x.k, a: p, b: z, d: z - p }; });
            if (items.length < 2) return; var tot = items.reduce(function (s, x) { return s + Math.abs(x.d); }, 0) || 1; items.sort(function (p, q2) { return Math.abs(q2.d) - Math.abs(p.d); });
            var conc = Math.abs(items[0].d) / tot; if (!best || conc > best.conc) best = { name: g.name, items: items, conc: conc, parent: { col: c0.name, value: it0.name, d: it0.d } };
          });
          out.drill = best; return out;
        });
      });
    });
  }

  // ---------------------------------------------------------------- the cards
  function say(h) { return '<div class="ch-say">' + h + '</div>'; }
  function head(h) { return '<div class="ch-head-line">' + esc(h) + '</div>'; }

  function ordinal(n) { return (STL.ui && STL.ui.T && /^hi/.test(typeof uiLanguage !== 'undefined' ? uiLanguage : '')) ? String(n) : n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : { 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th'); }
  function answerWhy(q, ctx, r) { return whyFigures(ctx, r).then(function (f) { return renderWhy(q, ctx, r, f); }); }
  function renderWhy(q, ctx, r, f) {
    var H = ctx.H, html;
    if (f.err) return say(esc(f.err));
    var yn = H[r.y], dir = f.delta >= 0 ? T('rose', 'बढ़ी') : T('fell', 'घटी');
    html = head(T('Why “' + yn + '” moved: ' + f.from + ' → ' + f.to, '“' + yn + '” क्यों बदली: ' + f.from + ' → ' + f.to)) +
      '<div class="ch-big">' + (f.pct === null ? sgn(f.delta) : pct(f.pct)) + ' <small>(' + fmt(f.a) + ' → ' + fmt(f.b) + ')</small></div>' +
      ((r.up && f.delta < 0) || (r.down && f.delta > 0) ? say('<b>⚠ ' + esc(T('You asked why it went ' + (r.up ? 'up' : 'down') + ', but in this file it actually ' + (f.delta < 0 ? 'fell' : 'rose') + '. Here is what moved it.', 'आपने पूछा कि यह ' + (r.up ? 'क्यों बढ़ी' : 'क्यों घटी') + ', पर इस फ़ाइल में यह असल में ' + (f.delta < 0 ? 'घटी' : 'बढ़ी') + ' है। देखिए किससे बदली।')) + '</b>') : '') +
      say(esc(T('“' + yn + '” ' + dir + ' by ' + fmt(Math.abs(f.delta)) + (f.how === 'auto' ? ' — the biggest month-to-month ' + (f.delta >= 0 ? 'rise' : 'fall') + ' in the file. ' : '. ') + 'Rows: ' + plain(f.nA) + ' → ' + plain(f.nB) + '.',
        '“' + yn + '” ' + fmt(Math.abs(f.delta)) + ' ' + dir + (f.how === 'auto' ? ' — फ़ाइल में महीने-दर-महीने सबसे बड़ा बदलाव। ' : '। ') + 'पंक्तियाँ: ' + plain(f.nA) + ' → ' + plain(f.nB) + '।')));
    if (f.swing) {
      var sw = f.swing, lvl = { normal: T('within the normal swing of this file', 'इस फ़ाइल के सामान्य उतार-चढ़ाव के भीतर'), larger: T('bigger than usual', 'सामान्य से बड़ा'), unusual: T('unusual for this file', 'इस फ़ाइल के लिए असामान्य') }[sw.level];
      html += say((sw.level === 'unusual' ? '⚠ ' : sw.level === 'larger' ? '▲ ' : '✓ ') + esc(T('Is this unusual? ' + RG.fmtPct(sw.pct, true) + ' is ' + lvl + ': in this file the typical month-to-month change is ±' + fmt(sw.typical) + '%, and this is the ' + ordinal(sw.rank) + ' biggest of ' + sw.of + ' changes.',
        'क्या यह असामान्य है? ' + RG.fmtPct(sw.pct, true) + ' ' + lvl + ': इस फ़ाइल में महीने-दर-महीने सामान्य बदलाव ±' + fmt(sw.typical) + '% है, और यह ' + sw.of + ' बदलावों में ' + sw.rank + ' नंबर का सबसे बड़ा है।')));
    }
    if (f.split) {
      var s = f.split, tot = f.delta || 1, vp = s.vol / tot * 100, rp = s.rate / tot * 100;
      html += head(T('Quantity or rate?', 'मात्रा या दर?')) + table([T('Effect', 'असर'), T('Change', 'बदलाव'), T('Share of the change', 'बदलाव का हिस्सा')], [
        [T('More / less “' + s.q + '” (' + fmt(s.Qa) + ' → ' + fmt(s.Qb) + ')', '“' + s.q + '” का ' + (s.Qb >= s.Qa ? 'बढ़ना' : 'घटना') + ' (' + fmt(s.Qa) + ' → ' + fmt(s.Qb) + ')'), { html: '<b>' + esc(sgn(s.vol)) + '</b>' }, { html: bar(vp, 100) + esc(fmt(vp) + '%') }],
        [T('Rate per unit (' + fmt(s.Pa) + ' → ' + fmt(s.Pb) + ')', 'प्रति इकाई दर (' + fmt(s.Pa) + ' → ' + fmt(s.Pb) + ')'), { html: '<b>' + esc(sgn(s.rate)) + '</b>' }, { html: bar(rp, 100, '#e8923a') + esc(fmt(rp) + '%') }]], ['left', 'right', 'left']) +
        say(esc(T('Rate = “' + yn + '” ÷ “' + s.q + '”. ' + (Math.abs(vp) >= Math.abs(rp) ? 'Mostly a change in quantity.' : 'Mostly a change in the rate.'), 'दर = “' + yn + '” ÷ “' + s.q + '”। ' + (Math.abs(vp) >= Math.abs(rp) ? 'ज़्यादातर मात्रा का बदलाव।' : 'ज़्यादातर दर का बदलाव।'))));
    }
    f.cols.forEach(function (c) {
      html += head(T('By ' + c.name, c.name + ' के अनुसार')) + table([c.name, f.from, f.to, T('Change', 'बदलाव'), T('Share of the change', 'बदलाव का हिस्सा')],
        c.items.slice(0, 4).map(function (it) { var sh = f.delta ? it.d / f.delta * 100 : 0; return [it.name, fmt(it.a), fmt(it.b), { html: '<b>' + esc(sgn(it.d)) + '</b>' }, { html: bar(sh, 100, it.d >= 0 ? '#2f9e6e' : '#d6455d') + esc(fmt(sh) + '%') }]; }), ['left', 'right', 'right', 'right', 'left']);
    });
    var top = f.cols[0]; if (top) { var it0 = top.items[0], sh0 = f.delta ? it0.d / f.delta * 100 : 0; html += say('<b>' + esc(T('In short: ', 'संक्षेप में: ') + T('“' + it0.name + '” (' + top.name + ') accounts for ' + fmt(sh0) + '% of the change.', '“' + it0.name + '” (' + top.name + ') का बदलाव में ' + fmt(sh0) + '% हिस्सा है।')) + '</b>'); }
    if (f.drill && f.drill.items.length) {
      var dl = f.drill, dsh = dl.parent.d ? dl.items[0].d / dl.parent.d * 100 : 0;
      html += head(T('Inside “' + dl.parent.value + '” (' + dl.parent.col + '): by ' + dl.name, '“' + dl.parent.value + '” (' + dl.parent.col + ') के भीतर: ' + dl.name + ' के अनुसार')) + table([dl.name, f.from, f.to, T('Change', 'बदलाव'), T('Share of “' + dl.parent.value + '”', '“' + dl.parent.value + '” का हिस्सा')],
        dl.items.slice(0, 3).map(function (it) { var sh = dl.parent.d ? it.d / dl.parent.d * 100 : 0; return [it.name, fmt(it.a), fmt(it.b), { html: '<b>' + esc(sgn(it.d)) + '</b>' }, { html: bar(sh, 100, it.d >= 0 ? '#2f9e6e' : '#d6455d') + esc(fmt(sh) + '%') }]; }), ['left', 'right', 'right', 'right', 'left']) +
        say('<b>' + esc(T('Going deeper: “' + dl.items[0].name + '” (' + dl.name + ') inside “' + dl.parent.value + '” is ' + fmt(dsh) + '% of that group’s change.', 'और गहराई में: “' + dl.parent.value + '” के भीतर “' + dl.items[0].name + '” (' + dl.name + ') उस समूह के बदलाव का ' + fmt(dsh) + '% है।')) + '</b>');
    }
    html += say(esc(T('The file shows what changed, not why people did it. If you know the reason (a festival, a rate change, a new order), you can keep it with the chart:', 'फ़ाइल बताती है क्या बदला, लोगों ने ऐसा क्यों किया यह नहीं। अगर आपको कारण पता है (त्योहार, दर में बदलाव, नया ऑर्डर), तो उसे चार्ट के साथ रख सकते हैं:')) +
      '<div class="ch-why-note" style="margin-top:6px"><textarea data-why-text rows="2" style="width:100%;box-sizing:border-box" placeholder="' + esc(T('Your reason, in your own words…', 'आपका कारण, अपने शब्दों में…')) + '"></textarea><button class="tb-btn" data-why-save="1" style="margin-top:4px">✎ ' + esc(T('Save my reason as a dashboard note', 'मेरा कारण डैशबोर्ड नोट के रूप में सहेजें')) + '</button> <span class="ch-say" data-why-done></span></div>');
    r._after = function (card) {
      var b = card.querySelector('[data-why-save]'), t = card.querySelector('[data-why-text]'), d = card.querySelector('[data-why-done]'); if (!b) return;
      b.onclick = function () {
        var note = (t.value || '').trim(); if (!note) { d.textContent = T('Write the reason first.', 'पहले कारण लिखें।'); return; }
        var title = T('Why “' + yn + '” moved: ' + f.from + ' → ' + f.to, '“' + yn + '” क्यों बदली: ' + f.from + ' → ' + f.to);
        STL.dashboard.add({ type: 'line', spec: { x: r.t, ys: [{ col: r.y, fn: f.fn }], time: 'month', sort: 'label' }, title: title, note: note });
        d.innerHTML = esc(T('Saved on the dashboard (' + STL.dashboard.count() + ' charts). ', 'डैशबोर्ड पर सहेजा (' + STL.dashboard.count() + ' चार्ट)। ')) + '<a href="#" data-why-open>' + esc(T('Open the dashboard', 'डैशबोर्ड खोलें')) + '</a>';
        var o = d.querySelector('[data-why-open]'); if (o) o.onclick = function (e) { e.preventDefault(); STL.dashboard.open(); }; b.disabled = true;
      };
    };
    html += chips([[T('Show “' + yn + '” by month', '“' + yn + '” माह के अनुसार'), 'total ' + yn + ' by ' + H[r.t]]].concat(top ? [[T('Compare the top two ' + top.name, 'शीर्ष दो ' + top.name + ' की तुलना'), 'compare ' + top.items[0].name + ' and ' + top.items[1].name]] : []));
    return html + used(ctx, f.nA + f.nB, [r.y, r.t].concat(f.cols.map(function (c) { return c.i; })));
  }

  function answerCompare(q, ctx, r) {
    var H = ctx.H, S = STL.source(ctx), want = /\b(average|avg|mean)\b|औसत/i.test(q) ? 'avg' : /\b(total|sum)\b|कुल/i.test(q) ? 'sum' : null, fnC = function (c) { return want || (/pay|salary|wage|vetan|income|earning|वेतन|तनख्वाह|आय/i.test(c.name) && !/\b(total|sum|bill)\b|कुल/i.test(q) ? 'avg' : fnOf(c)); },      // two groups of different size: their pay is compared per person, a total only when asked
      cA = [{ col: r.col, op: 'ieq', value: r.a }], cB = [{ col: r.col, op: 'ieq', value: r.b }], dc = K.dateCols(ctx)[0], ms = K.measures(ctx).filter(function (c) { return !(dc && c.i === dc.i); });
    if (r.y !== undefined) ms = ms.filter(function (c) { return c.i === r.y; }).concat(ms.filter(function (c) { return c.i !== r.y; })); else { var d = defaultMeasure(ctx); ms = d ? [d].concat(ms.filter(function (c) { return c.i !== d.i; })) : ms; }
    ms = ms.slice(0, 6); var spec = ms.map(function (c) { return { col: c.i, fn: fnC(c) }; }), m0 = ms[0];
    return Promise.all([S.multi(cA, spec), S.multi(cB, spec), m0 && dc ? S.months(dc.i, m0.i, fnC(m0), cA) : null, m0 && dc ? S.months(dc.i, m0.i, fnC(m0), cB) : null]).then(function (res) {
      var MA = res[0], MB = res[1], nA = MA.n, nB = MB.n, rowsT = [[T('Rows', 'पंक्तियाँ'), plain(nA), plain(nB), ratioTxt(nA, nB)]];
      function ratioTxt(a, b) { return b ? '×' + fmt(a / b) : '–'; }
      ms.forEach(function (c, i) { var fn = fnC(c), a = MA.v[i], b = MB.v[i]; rowsT.push([(fn === 'avg' ? T('Average ', 'औसत ') : T('Total ', 'कुल ')) + c.name, fmt(a), fmt(b), { html: b ? esc(pct((a / b - 1) * 100)) : '–' }]); });
      var html = head(T('“' + r.a + '” and “' + r.b + '” side by side (' + H[r.col] + ')', '“' + r.a + '” और “' + r.b + '” आमने-सामने (' + H[r.col] + ')')) + table([T('Measure', 'माप'), r.a, r.b, T(r.a + ' vs ' + r.b, r.a + ' बनाम ' + r.b)], rowsT, ['left', 'right', 'right', 'right']);
      if (m0) {
        var a0 = MA.v[0], b0 = MB.v[0]; if (b0) html += say('<b>' + esc(a0 >= b0 ? T('“' + r.a + '” is ' + fmt(a0 / b0) + '× “' + r.b + '” in ' + (fnC(m0) === 'avg' ? 'average ' : 'total ') + m0.name + '.', '“' + r.a + '” का ' + m0.name + ' “' + r.b + '” से ' + fmt(a0 / b0) + ' गुना है।') : T('“' + r.b + '” is ' + fmt(b0 / a0) + '× “' + r.a + '” in ' + (fnC(m0) === 'avg' ? 'average ' : 'total ') + m0.name + '.', '“' + r.b + '” का ' + m0.name + ' “' + r.a + '” से ' + fmt(b0 / a0) + ' गुना है।')) + '</b>');
        if (dc) {
          var ta = res[2], tb = res[3], keys = ta.keys.concat(tb.keys).filter(function (k, i, a) { return a.indexOf(k) === i; }).sort(), va = {}, vb = {}; ta.keys.forEach(function (k, i) { va[k] = ta.v[i]; }); tb.keys.forEach(function (k, i) { vb[k] = tb.v[i]; });
          var mx = Math.max.apply(null, keys.map(function (k) { return Math.max(va[k] || 0, vb[k] || 0); })) || 1;
          html += head(T('Month by month: ' + m0.name, 'माह-दर-माह: ' + m0.name)) + table([dc.name, r.a, r.b], keys.map(function (k) { return [k, { html: bar(va[k] || 0, mx) + esc(fmt(va[k])) }, { html: bar(vb[k] || 0, mx, '#e8923a') + esc(fmt(vb[k])) }]; }), ['left', 'left', 'left']);
        }
      }
      html += chips([[T('Why the difference?', 'अंतर क्यों?'), 'profit margin by ' + H[r.col]]].filter(function () { return !!K.measures(ctx).filter(function (c) { return nameIs(c, K.PROFITW); })[0]; }));
      return html + used(ctx, nA + nB, [r.col].concat(ms.map(function (c) { return c.i; })));
    });
  }

  function slope(v) { var n = v.length, mx = (n - 1) / 2, my = v.reduce(function (s, x) { return s + x; }, 0) / n, nu = 0, de = 0; v.forEach(function (y, i) { nu += (i - mx) * (y - my); de += (i - mx) * (i - mx); }); return { slope: de ? nu / de : 0, mean: my }; }
  function directionFigures(ctx, r) {
    var S = STL.source(ctx), fn = fnOf(ctx.cat[r.y]);
    return S.months(r.t, r.y, fn).then(function (all) {
      return Promise.all(r.groups.map(function (gi) { return S.monthGroups(r.t, gi, r.y, fn); })).then(function (mgs) {
        var out = [];
        mgs.forEach(function (mg, ix) {
          mg.groups.forEach(function (g) {
            var series = all.keys.map(function (m) { return g.v[m] || 0; }); if (series.length < 4) return;
            var s = slope(series), pm = s.mean ? s.slope / Math.abs(s.mean) * 100 : 0, h = Math.floor(series.length / 2), first = series.slice(0, h).reduce(function (a, b) { return a + b; }, 0) / h, last = series.slice(series.length - h).reduce(function (a, b) { return a + b; }, 0) / h;
            out.push({ col: r.groups[ix], name: g.k, perMonth: pm, change: first ? (last / first - 1) * 100 : null, first: series[0], last: series[series.length - 1], dir: pm >= 1 ? 'up' : pm <= -1 ? 'down' : 'flat', n: g.n });
          });
        });
        return out.sort(function (a, b) { return a.perMonth - b.perMonth; });
      });
    });
  }
  function answerDirection(q, ctx, r) { return Promise.all([directionFigures(ctx, r), STL.source(ctx).count([])]).then(function (x) { return renderDirection(q, ctx, r, x[0], x[1]); }); }
  function renderDirection(q, ctx, r, items, nRows) {
    var H = ctx.H, down = items.filter(function (x) { return x.dir === 'down'; }), up = items.filter(function (x) { return x.dir === 'up'; }).reverse(), flat = items.filter(function (x) { return x.dir === 'flat'; });
    if (!items.length) return say(esc(T('There are too few months to see a direction.', 'दिशा देखने के लिए महीने बहुत कम हैं।')));
    var gname = r.groups.map(function (g) { return H[g]; }).join(' / '), yn = H[r.y];
    var line = function (x) { return [x.name, { html: '<b>' + esc(RG.fmtPct(x.perMonth, true)) + '</b>' + esc(T(' a month', ' प्रति माह')) }, x.change === null ? '–' : pct(x.change), fmt(x.first) + ' → ' + fmt(x.last)]; };
    var sect = function (title, list, color) { return list.length ? head(title) + table([gname, T('Trend', 'रुझान'), T('Second half vs first half', 'दूसरा हिस्सा बनाम पहला'), T('First → last month', 'पहला → आखिरी महीना')], list.map(line), ['left', 'right', 'right', 'right']) : ''; };
    var lead = r.want === 'down' ? (down.length ? T(down.length + ' of ' + items.length + ' is falling: ' + down.slice(0, 3).map(function (x) { return x.name; }).join(', ') + '.', items.length + ' में से ' + down.length + ' गिर रहे हैं: ' + down.slice(0, 3).map(function (x) { return x.name; }).join(', ') + '।') : T('None is falling month by month. The weakest is “' + items[0].name + '” (' + RG.fmtPct(items[0].perMonth, true) + ' a month).', 'कोई भी लगातार नहीं गिर रहा। सबसे कमज़ोर “' + items[0].name + '” (' + RG.fmtPct(items[0].perMonth, true) + ' प्रति माह)।'))
      : r.want === 'up' ? (up.length ? T(up.length + ' of ' + items.length + ' is rising: ' + up.slice(0, 3).map(function (x) { return x.name; }).join(', ') + '.', items.length + ' में से ' + up.length + ' बढ़ रहे हैं: ' + up.slice(0, 3).map(function (x) { return x.name; }).join(', ') + '।') : T('None is rising month by month. The strongest is “' + items[items.length - 1].name + '”.', 'कोई भी लगातार नहीं बढ़ रहा। सबसे मज़बूत “' + items[items.length - 1].name + '”।'))
      : T(up.length + ' rising, ' + down.length + ' falling, ' + flat.length + ' steady.', up.length + ' बढ़ रहे, ' + down.length + ' गिर रहे, ' + flat.length + ' स्थिर।');
    var html = head(T('Direction of “' + yn + '” for each ' + gname, '“' + yn + '” की दिशा, हर ' + gname + ' के लिए')) + say('<b>' + esc(lead) + '</b>') + (r.want !== 'up' ? sect(T('Falling', 'गिरते हुए'), down) : '') + (r.want !== 'down' ? sect(T('Rising', 'बढ़ते हुए'), up) : '') + (r.want === 'both' ? sect(T('Steady', 'स्थिर'), flat) : '') +
      say(esc(T('Trend = the straight-line slope through the monthly totals, as a share of their average. Steady means within ±1% a month.', 'रुझान = मासिक योग की सीधी रेखा की ढलान, औसत के प्रतिशत में। स्थिर यानी ±1% प्रति माह के भीतर।')));
    var worst = down[0] || items[0];
    html += chips([[T('Why did “' + worst.name + '” change?', '“' + worst.name + '” में बदलाव क्यों?'), 'why did ' + yn + ' ' + (worst.dir === 'up' ? 'rise' : 'fall') + ' for ' + worst.name], [T('Show it month by month', 'माह के अनुसार दिखाओ'), 'total ' + yn + ' by ' + H[r.t] + ' and ' + H[r.groups[0]]]]);
    return html + used(ctx, nRows, [r.y, r.t].concat(r.groups));
  }

  function answerRank(q, ctx, r) {
    var S = STL.source(ctx), fn = r.y >= 0 ? (r.fn || fnOf(ctx.cat[r.y])) : 'sum', got = r.month ? S.months(r.by, r.y, fn).then(function (mt) { return mt.keys.map(function (k, i) { return { name: k, v: mt.v[i], n: mt.n[i] }; }); }) : S.groups(r.by, r.y, fn).then(function (gl) { return gl.map(function (x) { return { name: x.k, v: x.v, n: x.n }; }); });
    return Promise.all([got, S.count([])]).then(function (x) { return renderRank(q, ctx, r, fn, x[0], x[1]); });
  }
  function renderRank(q, ctx, r, fn, list, nRows) {
    var H = ctx.H;
    list = list.filter(function (x) { return x.v !== null; }); if (r.month) list.sort(function (a, b) { return r.dir === 'lo' ? a.v - b.v : b.v - a.v; }); else list.sort(function (a, b) { return r.dir === 'lo' ? a.v - b.v : b.v - a.v; });
    var tot = list.reduce(function (s, x) { return s + x.v; }, 0), show = list.slice(0, r.n || (r.month ? 12 : 15)), mx = Math.max.apply(null, list.map(function (x) { return Math.abs(x.v); })) || 1;
    var what = r.y >= 0 ? (fn === 'avg' ? T('average ', 'औसत ') : fn === 'median' ? T('median ', 'माध्यिका ') : fn === 'max' ? T('highest ', 'सबसे ज़्यादा ') : fn === 'min' ? T('lowest ', 'सबसे कम ') : T('total ', 'कुल ')) + H[r.y] : T('number of rows', 'पंक्तियों की संख्या'), w = show[0];
    var html = head(T((r.dir === 'lo' ? 'Lowest ' : 'Highest ') + (r.n ? r.n + ' ' : '') + H[r.by] + ' by ' + what, (r.dir === 'lo' ? 'सबसे कम ' : 'सबसे अधिक ') + (r.n ? r.n + ' ' : '') + H[r.by] + ', ' + what + ' के अनुसार')) +
      say('<b>' + esc(T('“' + w.name + '” is ' + (r.dir === 'lo' ? 'the lowest' : 'the highest') + ': ' + fmt(w.v) + (fn === 'sum' && tot ? ' (' + fmt(w.v / tot * 100) + '% of the total ' + fmt(tot) + ')' : '') + '.', '“' + w.name + '” ' + (r.dir === 'lo' ? 'सबसे कम' : 'सबसे अधिक') + ': ' + fmt(w.v) + (fn === 'sum' && tot ? ' (कुल ' + fmt(tot) + ' का ' + fmt(w.v / tot * 100) + '%)' : '') + '।')) + '</b>') +
      table(['#', H[r.by], what, fn === 'sum' ? T('Share', 'हिस्सा') : T('Rows', 'पंक्तियाँ')], show.map(function (x, i) { return [String(i + 1), x.name, { html: bar(x.v, mx, r.dir === 'lo' ? '#d6455d' : '#4f7cff') + '<b>' + esc(fmt(x.v)) + '</b>' }, fn === 'sum' && tot ? fmt(x.v / tot * 100) + '%' : plain(x.n)]; }), ['left', 'left', 'left', 'right']);
    if (list.length > show.length) html += say(esc(T('… and ' + (list.length - show.length) + ' more. Ask “show all” or name how many you want.', '… और ' + (list.length - show.length) + '। सब देखने के लिए “show all” कहें।')));
    var chs = []; if (r.month && r.y >= 0) chs.push([T('Why was “' + w.name + '” different?', '“' + w.name + '” अलग क्यों?'), 'why did ' + H[r.y] + (r.dir === 'lo' ? ' fall' : ' rise') + ' in ' + w.name]);
    if (!r.month && r.y >= 0) chs.push([T('Compare the top two', 'शीर्ष दो की तुलना'), 'compare ' + show[0].name + ' and ' + (show[1] || show[0]).name]);
    return html + (chs.length ? chips(chs) : '') + used(ctx, nRows, [r.by].concat(r.y >= 0 ? [r.y] : []));
  }

  // ---------------------------------------------------------------- one row, found by its ID
  var IDHEAD = /\b(id|code|no|number|num|emp|ppo|pan|aadhaar|aadhar|ref|file|sr)\b|कोड|आईडी|संख्या|क्रम|नंबर|संकेत/i, GENERIC = ['employee', 'employees', 'karmachari', 'कर्मचारी', 'कार्मिक', 'id', 'code', 'कोड', 'number', 'नंबर', 'record', 'row', 'of', 'the', 'and', 'for', 'with', 'uski', 'uska', 'iski', 'iska', 'detail', 'details', 'pay', 'पे', 'का', 'की', 'के', 'in', 'is', 'has', 'what', 'show', 'tell', 'me'];
  function idTokens(raw) {
    var m = String(raw || '').match(/[A-Za-z0-9ऀ-ॿ][A-Za-z0-9ऀ-ॿ\-_\/.]{3,}[A-Za-z0-9]/g) || [];
    return m.filter(function (t) { return /\d/.test(t) && t.length >= 5 && !/^\d{4}[-\/.]\d{1,2}([-\/.]\d{1,2})?$/.test(t) && !/^\d{1,3}(,\d{3})+$/.test(t); }).filter(function (t, i, a) { return a.indexOf(t) === i; });
  }
  function idCols(ctx) { var c = ctx.H.map(function (h, i) { return IDHEAD.test(String(h)) ? i : -1; }).filter(function (i) { return i >= 0; }); return c; }
  function lookupRead(raw, text, ctx, named) {
    var toks = idTokens(raw); if (!toks.length) return null;
    var wantsRecord = /\b(id|code|number|emp|employee|karmachari|record|details?|file|ppo|pan)\b|कोड|आईडी|कर्मचारी|कार्मिक|नंबर/i.test(raw + ' ' + text) || named.length > 0;      // “what is the basic pay of RJ0002000”: the column named is the field wanted
    if (ctx.big) { var tk = toks.filter(function (t) { return /[A-Za-z]/.test(t) && /\d/.test(t) && t.length >= 6; })[0]; return tk && wantsRecord ? { kind: 'lookup', token: tk, text: raw, ask: text, hit: null } : null; }
    var S = STL.source(ctx), found = null;
    for (var i = 0; i < toks.length && !found; i++) {
      var low = toks[i].toLowerCase();
      for (var ri = 0; ri < ctx.R.length && !found; ri++) { var row = ctx.R[ri]; for (var c = 0; c < ctx.H.length; c++) { if (String(row[c] == null ? '' : row[c]).trim().toLowerCase() === low) { found = { token: toks[i], col: c }; break; } } }
    }
    if (found) return { kind: 'lookup', token: found.token, text: raw, ask: text, hit: found.col };
    var idLike = toks.filter(function (t) { return /[A-Za-z]/.test(t) && /\d/.test(t) && t.length >= 8; })[0];
    return idLike && wantsRecord ? { kind: 'lookup', token: idLike, text: raw, ask: text, hit: -1 } : null;
  }
  function shown(ctx, i, v) { var t = String(v == null ? '' : v).trim(); if (t === '') return T('(blank)', '(खाली)'); var isNum = /^-?[1-9]\d{3,8}(\.\d+)?$|^-?\d+\.\d+$/.test(t) || (ctx.cat[i] && ctx.cat[i].measure && /^-?\d+(\.\d+)?$/.test(t)); return isNum && !IDHEAD.test(String(ctx.H[i])) ? plain(parseFloat(t), t.indexOf('.') >= 0 ? 2 : 0) : t; }      // amounts get their commas; an ID or a code stays as written
  function answerLookup(q, ctx, r) {
    var S = STL.source(ctx), H = ctx.H, cols = r.hit !== null && r.hit >= 0 ? [r.hit] : idCols(ctx);
    return S.find(r.token, cols).then(function (hits) {
      if (!hits.length && r.hit === null && cols.length) return S.find(r.token, null);
      return hits;
    }).then(function (hits) {
      if (!hits.length) return say('<b>' + esc(T('No row has “' + r.token + '” in it.', '“' + r.token + '” किसी पंक्ति में नहीं मिला।')) + '</b>') + say(esc(T('I looked for exactly this text (capitals and spaces do not matter). Check the spelling of the ID, or ask for the column to see how it is written, e.g. “show ' + (H[0] || 'ID') + '”.', 'मैंने ठीक यही पाठ खोजा (बड़े-छोटे अक्षर और खाली जगह मायने नहीं रखते)। ID की वर्तनी जाँचें।')));
      var qw = A.words(r.ask), hitCol = hits[0].col;
      var nameCol = ctx.H.map(function (h, i) { return /\bname\b|नाम/i.test(String(h)) && !/pan|father|पिता|पति/i.test(String(h)) ? i : -1; }).filter(function (i) { return i >= 0; })[0];
      // the fields the question asks for: every column whose name has a word of the question (the ID column itself and plain filler words do not count)
      var score = ctx.cat.map(function (c) {
        if (c.i === hitCol) return null; var ws = A.words(c.name), n = 0;
        ws.forEach(function (w) { if (GENERIC.some(function (g) { return A.sameWord(g, w); })) return; if (qw.some(function (z) { return z === w || A.sameWord(z, w); })) n++; });
        return n && n / Math.max(1, ws.length) >= 0.25 ? { i: c.i, n: n, at: pos(c, qw) } : null;      // “मूल” alone does not make a long address column a pay column
      }).filter(function (x) { return !!x; });
      if (/\b(level|lvl)\b|लेवल|\bgrade\b|ग्रेड/i.test(r.text + ' ' + r.ask)) ctx.H.forEach(function (h, i) { if (!score.some(function (x) { return x.i === i; }) && i !== hitCol) { var sample = hits[0].row[i]; if (/^L-?\d{1,2}$/i.test(String(sample).trim())) score.push({ i: i, n: 1, at: 98 }); } });
      score.sort(function (a, b) { return a.at - b.at || b.n - a.n; }); var asked = score.slice(0, 6).map(function (x) { return x.i; });
      var html = '', multi = hits.length > 1;
      hits.slice(0, 3).forEach(function (h, k) {
        var row = h.row, title = nameCol !== undefined && String(row[nameCol] || '').trim() ? String(row[nameCol]).trim() : null;
        html += head(T((multi ? 'Row ' + (k + 1) + ': ' : 'Found: ') + H[h.col] + ' = ' + r.token, (multi ? 'पंक्ति ' + (k + 1) + ': ' : 'मिला: ') + H[h.col] + ' = ' + r.token)) + (title ? '<div class="ch-big" style="font-size:20px">' + esc(title) + '</div>' : '');
        if (asked.length) html += table([T('What you asked', 'जो आपने पूछा'), T('Value', 'मान')], asked.map(function (i) { return [H[i], { html: '<b>' + esc(shown(ctx, i, row[i])) + '</b>' }]; }), ['left', 'left']);
        else html += say(esc(T('I found the row but could not tell which fields you want, so here it is in full:', 'पंक्ति मिल गई, पर कौन-से फ़ील्ड चाहिए यह समझ नहीं आया, इसलिए पूरी पंक्ति:')));
        var rest = H.map(function (hh, i) { return { i: i, v: String(row[i] == null ? '' : row[i]).trim() }; }).filter(function (x) { return x.v && asked.indexOf(x.i) < 0; });
        if (rest.length) html += '<details style="margin-top:6px"' + (asked.length ? '' : ' open') + '><summary style="cursor:pointer">' + esc(T('The whole record (' + rest.length + ' more fields)', 'पूरा रिकॉर्ड (' + rest.length + ' और फ़ील्ड)')) + '</summary>' + table([T('Field', 'फ़ील्ड'), T('Value', 'मान')], rest.map(function (x) { return [H[x.i], x.v]; }), ['left', 'left']) + '</details>';
      });
      if (multi) html += say(esc(T(hits.length + ' rows hold this value in “' + H[hits[0].col] + '”.', hits.length + ' पंक्तियों में यह मान “' + H[hits[0].col] + '” में है।')));
      return html + used(ctx, hits.length, [hitCol].concat(asked));
    });
  }

  // ---------------------------------------------------------------- arrange the file (the Clean steps, from the chat)
  function answerArrange(q, ctx, r) {
    var pv = STL.tidyPreview();
    if (!pv.ok) return Promise.resolve(say(esc(pv.big ? T('Arranging works on the editor. Use “Work on a copy” first.', 'व्यवस्थित करना संपादक में चलता है। पहले “प्रति पर काम करें” उपयोग करें।') : T('Open a file first.', 'पहले फ़ाइल खोलें।'))));
    if (!pv.steps.length) return Promise.resolve(head(T('This file is already arranged', 'यह फ़ाइल पहले से व्यवस्थित है')) + say(esc(T('One header row, one row per record, nothing to merge or remove (' + plain(pv.before.rows) + ' rows, ' + pv.before.cols + ' columns).', 'एक हेडर पंक्ति, हर रिकॉर्ड की एक पंक्ति, जोड़ने या हटाने को कुछ नहीं (' + plain(pv.before.rows) + ' पंक्तियाँ, ' + pv.before.cols + ' कॉलम)।'))));
    var rows = pv.steps.map(function (s) {
      var ex = (s.examples || []).slice(0, 1).map(function (e) { return esc(String(e.before).slice(0, 70)) + (e.after !== '' ? ' → <b>' + esc(String(e.after).slice(0, 70)) + '</b>' : ' <em>' + esc(T('(removed)', '(हटाया जाएगा)')) + '</em>'); }).join('');
      return [{ html: '<b>' + esc(U.TT(s.title)) + '</b><div class="big-sub" style="font-size:11px">' + esc(U.TT(s.detail)) + '</div>' }, { html: (s.auto ? '✓ ' : '○ ') + esc(plain(s.count)) }, { html: ex || '–' }];
    });
    r._pv = pv;
    var html = head(T('How I would arrange this file', 'मैं इस फ़ाइल को ऐसे व्यवस्थित करूँगा')) +
      '<div class="ch-big">' + esc(plain(pv.before.rows)) + ' × ' + pv.before.cols + ' → ' + esc(plain(pv.after.rows)) + ' × ' + pv.after.cols + ' <small>' + esc(T('rows × columns, before → after (if every step is applied)', 'पंक्तियाँ × कॉलम, पहले → बाद (सभी चरण लागू होने पर)')) + '</small></div>' +
      table([T('Step', 'चरण'), T('Fixes', 'सुधार'), T('Example', 'उदाहरण')], rows, ['left', 'right', 'left']) +
      say(esc(T('✓ steps are run by “Arrange it now”; ○ steps (if any) wait for you in the review window. Nothing changes until you tap, and Undo brings the file back exactly as it was.', '✓ वाले चरण “अभी व्यवस्थित करें” से चलते हैं; ○ वाले चरण (यदि हों) समीक्षा विंडो में आपका इंतज़ार करते हैं। टैप करने तक कुछ नहीं बदलता, और पूर्ववत करने पर फ़ाइल ठीक पहले जैसी हो जाती है।'))) +
      '<div class="ch-acts" data-arr-acts style="margin-top:8px;display:flex;flex-wrap:wrap;gap:6px">' + (pv.auto.length ? '<button class="tb-btn primary" data-arr-go="1">✨ ' + esc(T('Arrange it now', 'अभी व्यवस्थित करें')) + '</button>' : '') + '<button class="tb-btn" data-arr-review="1">' + esc(T('Review step by step', 'चरण-दर-चरण देखें')) + '</button></div><div class="ch-say" data-arr-done></div>';
    r._after = function (card) {
      var go = card.querySelector('[data-arr-go]'), rv = card.querySelector('[data-arr-review]'), done = card.querySelector('[data-arr-done]');
      if (rv) rv.onclick = function () { STL.openFixer(); };
      if (go) go.onclick = function () {
        go.disabled = true; var out; try { out = STL.tidyNow(); } catch (e) { done.textContent = e.message; go.disabled = false; return; }
        done.innerHTML = '<span class="ch-ok">✔ ' + esc(T('Arranged: ' + plain(out.before.rows) + ' × ' + out.before.cols + ' → ' + plain(out.after.rows) + ' × ' + out.after.cols + ' (rows × columns).', 'व्यवस्थित हुआ: ' + plain(out.before.rows) + ' × ' + out.before.cols + ' → ' + plain(out.after.rows) + ' × ' + out.after.cols + ' (पंक्तियाँ × कॉलम)।')) + '</span> <button class="tb-btn" data-arr-undo="1">↶ ' + esc(T('Undo', 'पूर्ववत')) + '</button> <button class="tb-btn" data-q="' + esc(T('what should I look at first?', 'is file mein kya khaas hai')) + '">' + esc(T('What should I look at first?', 'पहले क्या देखें?')) + '</button>';
        var u = done.querySelector('[data-arr-undo]'); if (u) u.onclick = function () { if (typeof undoAction === 'function') undoAction(); done.innerHTML = '<span class="ch-say">↶ ' + esc(T('Undone: the file is back as it was.', 'पूर्ववत: फ़ाइल पहले जैसी हो गई।')) + '</span>'; go.disabled = false; };
        C_wire(card);
      };
    };
    return Promise.resolve(html);
  }
  function C_wire(card) { try { STL.chat.api.wire(card); } catch (e) { /* the buttons still work */ } }


  // ---------------------------------------------------------------- a chart of one named column: “number of employees by column F, level wise”, “column H … 10,000 to 20,000, 20,000 to 40,000 …”, “column I … male and female … donut”
  function indianLess(t) { return t.replace(/\d{1,3}(?:,\d{2,3})+(?!\d)/g, function (m) { return m.replace(/,/g, ''); }); }
  var PAIR = /(\d+(?:\.\d+)?)\s*(?:to|-|–|—|se|से|and)\s*(\d+(?:\.\d+)?)/gi;
  function bandEdges(raw) {               // “10000 to 20000, 20000 to 40000, 40000 to 60000 till 180000 to 200000” → 10000, 20000, 40000, 60000, 80000 … 200000 (after “till” the last step goes on)
    var parts = indianLess(raw).split(/\b(?:till|until|upto|up\s+to|so\s+on|and\s+so\s+on)\b|\.{2,}|…/i), edges = [], used = 0;
    parts.forEach(function (p, pi) {
      var m, first = true; PAIR.lastIndex = 0;
      while ((m = PAIR.exec(p))) {
        var a = parseFloat(m[1]), b = parseFloat(m[2]); if (!(b > a)) continue; used++;
        if (!edges.length) { edges.push(a, b); first = false; continue; }
        var last = edges[edges.length - 1];
        if (a < last - 1e-9) { first = false; continue; }                                  // overlaps what is already there
        if (a > last + 1e-9 && first && pi > 0 && edges.length >= 2) { var step = last - edges[edges.length - 2]; for (var v = last + step; v < a - 1e-9; v += step) edges.push(Math.round(v * 1e6) / 1e6); }
        if (a > edges[edges.length - 1] + 1e-9) edges.push(a);
        edges.push(b); first = false;
      }
    });
    return used >= 1 && edges.length >= 3 ? edges : null;
  }
  function chartReqRead(raw, text, ctx) {
    var both = raw + ' ' + text;
    if (/\b(dashboard|make\s+a\s+dashboard)\b|डैशबोर्ड/i.test(raw) || ONTOP.test(both) && ORDERW.test(both)) return null;
    var lm = /\bcol(?:umn)?\.?\s+([A-Za-z]{1,2})\b/i.exec(raw); if (!lm) return null;
    var col = colIndex(lm[1]); if (col >= ctx.H.length) return null;
    var edges = bandEdges(raw), genders = /\bmales?\b|\bfemales?\b|\bman\b|\bwomen\b|पुरुष|पुरूष|महिला/i.test(raw) && /\bfemales?\b|महिला|स्त्री/i.test(raw);
    var typeW = /\b(donut|doughnut|dognut|donat|dounut)\b/i.exec(raw) ? 'donut' : /\bpie\b/i.test(raw) ? 'pie' : /\bcolumn\s+chart\b|\bvertical\b/i.test(raw) ? 'column' : /\bbar\b/i.test(raw) ? 'bar' : null;
    var chartish = typeW || /\b(chart|graph|plot|visual|wise|bands?|ranges?|slabs?|brackets?|distribution|breakdown)\b|\b(?:by|per|for\s+each|each)\s+col(?:umn)?\.?\s+[A-Za-z]{1,2}\b|\btop\s+\d+\b/i.test(both) || edges || genders;
    if (!chartish) return null;
    var fnm = /\b(average|avg|mean)\b|औसत/i.test(raw) ? 'avg' : /\b(total|sum)\b|कुल/i.test(raw) ? 'sum' : /\b(maximum|max|highest)\b/i.test(raw) ? 'max' : /\b(minimum|min|lowest)\b/i.test(raw) ? 'min' : null;
    if (fnm && !/\bnumber\s+of\b|\bhow\s+many\b|\bcount\b/i.test(raw)) {                // “average basic pay by column F”, “average column H by column F”: a figure of one column for each value of another
      var gm = /\b(?:by|per|for\s+each|wise)\s+col(?:umn)?\.?\s+([A-Za-z]{1,2})\b/i.exec(raw); if (!gm) return null;
      var grp = colIndex(gm[1]), others = []; raw.replace(/\bcol(?:umn)?\.?\s+([A-Za-z]{1,2})\b/gi, function (m0, l0) { var c0 = colIndex(l0); if (c0 !== grp && c0 < ctx.H.length) others.push(c0); return m0; });
      var ms = others.length ? others[0] : (K.columnsNamed(ctx, text).filter(function (c) { return c.i !== grp && c.numeric !== false; })[0] || {}).i;
      if (grp < 0 || grp >= ctx.H.length || ms === undefined || ms < 0) return null;
      var Hh = ctx.H.map(String), fw = { avg: T('Average', 'औसत'), sum: T('Total', 'कुल'), max: T('Highest', 'सबसे ऊँचा'), min: T('Lowest', 'सबसे नीचा') }[fnm];
      var nat2 = /\b(level|lvl|grade|from\s+(?:the\s+)?(?:start|starting|beginning|first).*(?:end|last))\b/i.test(both) || (ctx.cat[grp] && ctx.cat[grp].vals && ctx.cat[grp].vals.length > 2 && ctx.cat[grp].vals.every(function (v) { return /\d/.test(v); }));
      var I2 = { intent: 'agg_by', x: grp, y: ms, fn: fnm, conf: 1, conds: [], vals: [], topN: (/\btop\s+(\d{1,2})\b/i.exec(raw) || [])[1] ? +(/\btop\s+(\d{1,2})\b/i.exec(raw))[1] : 0, sort: nat2 ? 'natural' : 'desc' };
      var t2 = T(fw + ' ' + Hh[ms] + ' by ' + Hh[grp] + ' (column ' + gm[1].toUpperCase() + ')', Hh[grp] + ' के अनुसार ' + fw + ' ' + Hh[ms]); I2._title = t2;
      return { kind: 'chartreq', I: I2, type: typeW || 'column', title: t2, say: T(fw.toLowerCase() + ' of “' + Hh[ms] + '” for each value of column ' + gm[1].toUpperCase() + ' “' + Hh[grp] + '”', '“' + Hh[ms] + '” का ' + fw + ' हर “' + Hh[grp] + '” के लिए'), text: raw };
    }
    if (/\bwhere\b|\bexactly\b/i.test(raw) && !edges) return null;
    var H = ctx.H.map(String), letter = lm[1].toUpperCase(), who = /\b(employees?|karmachari\w*|karamchari\w*|staff|workers?|people|persons?)\b|कर्मचारी|कार्मिक/i.test(raw), noun = who ? T('employees', 'कर्मचारी') : genders ? T('people', 'लोग') : T('rows', 'पंक्तियाँ');
    var nat = !!(/\b(level|lvl|grade|from\s+(?:the\s+)?(?:start|starting|beginning|first).*(?:end|last)|serial|sequence|in\s+order)\b/i.test(both) || (!edges && ctx.cat[col] && ctx.cat[col].vals && ctx.cat[col].vals.length > 2 && ctx.cat[col].vals.every(function (v) { return /\d/.test(v); })));
    var I = { intent: 'count_by', x: col, y: -1, fn: 'count', conf: 1, conds: [], vals: [], topN: (/\btop\s+(\d{1,2})\b/i.exec(raw) || [])[1] ? +(/\btop\s+(\d{1,2})\b/i.exec(raw))[1] : 0, sort: /\b(ascending|lowest\s+first|smallest\s+first)\b/i.test(raw) ? 'asc' : nat ? 'natural' : 'desc' };
    var title, say;
    if (edges) {
      var b = CH.bandsFromEdges(edges); b.strict = true; I._bands = b; I.sort = 'natural';
      title = T('Number of ' + noun + ' by ' + H[col] + ' (' + b.labels[0].split('–')[0] + ' to ' + b.labels[b.n - 1].split('–')[1] + ')', H[col] + ' के अनुसार ' + noun + ' की संख्या (' + b.labels[0].split('–')[0] + ' से ' + b.labels[b.n - 1].split('–')[1] + ')');
      say = T('the number of ' + noun + ' in each of the ' + b.n + ' ranges of column ' + letter + ' “' + H[col] + '”: ' + b.labels.slice(0, 3).join(', ') + (b.n > 3 ? ' … ' + b.labels[b.n - 1] : ''), 'कॉलम ' + letter + ' “' + H[col] + '” की ' + b.n + ' श्रेणियों में ' + noun + ' की संख्या');
    } else {
      title = T((I.topN ? 'Top ' + I.topN + ': ' : '') + 'Number of ' + noun + ' by ' + H[col] + ' (column ' + letter + ')', H[col] + ' (कॉलम ' + letter + ') के अनुसार ' + noun + ' की संख्या');
      say = T('the number of ' + noun + ' for each value of column ' + letter + ' “' + H[col] + '”' + (nat ? ', in order from the first to the last' : ''), 'कॉलम ' + letter + ' “' + H[col] + '” के हर मान पर ' + noun + ' की संख्या' + (nat ? ', पहले से आख़िरी क्रम में' : ''));
    }
    var type = typeW || (edges || nat ? 'column' : genders ? 'donut' : 'bar');
    I._title = title;
    return { kind: 'chartreq', I: I, type: type, title: title, say: say, text: raw };
  }

  // ---------------------------------------------------------------- bring the rows that match to the top, in A–Z order
  function colIndex(letters) { var n = 0; String(letters).toUpperCase().split('').forEach(function (ch) { n = n * 26 + (ch.charCodeAt(0) - 64); }); return n - 1; }
  function valueMatcher(tok) {            // “exactly 10” also finds L10 and L-10 (a pay level), never L100 or L1; “L10” finds only L10
    var t = String(tok).trim().toLowerCase().replace(/\s+/g, '');
    var digits = /^\d+$/.test(t) ? String(parseInt(t, 10)) : null, re = digits ? new RegExp('^[a-z]{0,2}[-\\s]?0*' + digits + '$', 'i') : null;
    return function (v) { var x = String(v == null ? '' : v).trim().toLowerCase().replace(/\s+/g, ''); return x === t || (re ? re.test(x) : false); };
  }
  function nameColumn(ctx) {
    var H = ctx.H.map(String), ok = function (h) { return !/pan\b|father|पिता|पति|spouse|mother|माता|code|कोड/i.test(h); };
    var en = H.map(function (h, i) { return /\bname\b/i.test(h) && ok(h) ? i : -1; }).filter(function (i) { return i >= 0; });
    var pref = en.filter(function (i) { return /english/i.test(H[i]); })[0];
    if (pref !== undefined) return pref; if (en.length) return en[0];
    var hi = H.map(function (h, i) { return /नाम/.test(h) && ok(h) ? i : -1; }).filter(function (i) { return i >= 0; });
    return hi.length ? hi[0] : -1;
  }
  function reorderRead(raw, text, ctx) {
    var both = raw + ' ' + text;
    if (!ONTOP.test(both) || !ORDERW.test(both) && !/\b(only|list)\b/i.test(both) && !/\b(?:bring|move|put|shift|push)\b[^.]{0,80}\b(?:to|at|on)\s+(?:the\s+)?top\b/i.test(both)) return null;
    if (/\b(chart|graph|dashboard|how\s+many|count|average|total)\b|कितने/i.test(both)) return null;
    // which value: “exactly 10”, “level 10”, “L10”
    var vm = /(?:exactly|equal(?:s)?(?:\s+to)?|level|lvl|is|=)\s+["'“]?([A-Za-z]{0,2}-?\d{1,4})["'”]?(?![\d\w])/i.exec(raw) || /\b([A-Za-z]-?\d{1,3})\b/.exec(raw);
    if (!vm) return null; var value = vm[1];
    // which column: “column F”, or the one named (pay matrix …)
    var col = -1, lm = /\bcol(?:umn)?\.?\s+([A-Za-z]{1,2})\b/i.exec(raw);
    if (lm) { col = colIndex(lm[1]); if (col >= ctx.H.length) return { kind: 'ask', say: T('This file has no column ' + lm[1].toUpperCase() + '.', 'इस फ़ाइल में कॉलम ' + lm[1].toUpperCase() + ' नहीं है।'), buttons: [] }; }
    if (col < 0 && /pay\s*-?\s*matr\w*|matric|metrics?|paymat\w*|मेट्रिक्स|मैट्रिक्स/i.test(both)) col = ctx.H.map(String).findIndex(function (h) { return /मेट्रिक्स|मैट्रिक्स|matrix|metrics|pay\s*level/i.test(h); });
    if (col < 0) { var qw = A.words(text), hit = ctx.cat.filter(function (c) { return pos(c, qw) < 99; }).sort(function (a, b) { return pos(a, qw) - pos(b, qw); }); if (hit.length) col = hit[0].i; }
    if (col < 0) return null;
    return { kind: 'reorder', col: col, value: value, sortCol: nameColumn(ctx), only: /\b(only|sirf|keep\s+only)\b|केवल|सिर्फ़/i.test(raw) && !/\b(top|upar)\b|ऊपर/i.test(raw), text: raw };
  }
  function answerReorder(q, ctx, r) {
    var H = ctx.H, R = ctx.R, test = valueMatcher(r.value), idx = [], vals = {};
    R.forEach(function (row, i) { var v = row[r.col]; if (test(v)) { idx.push(i); var k = String(v).trim(); vals[k] = (vals[k] || 0) + 1; } });
    var cn = r.sortCol >= 0 ? H[r.sortCol] : null;
    if (!idx.length) {
      var c = {}; R.forEach(function (row) { var k = String(row[r.col] == null ? '' : row[r.col]).trim(); if (k) c[k] = (c[k] || 0) + 1; });
      var top = Object.keys(c).sort(function (a, b) { return c[b] - c[a]; }).slice(0, 8);
      return Promise.resolve(head(T('No row has exactly “' + r.value + '” in “' + H[r.col] + '”', '“' + H[r.col] + '” में ठीक “' + r.value + '” किसी पंक्ति में नहीं')) + say(esc(T('The values in this column are, for example: ', 'इस कॉलम के मान, जैसे: ') + top.join(', ') + '.')));
    }
    var cmp = function (a, b) { return String(R[a][r.sortCol] == null ? '' : R[a][r.sortCol]).trim().localeCompare(String(R[b][r.sortCol] == null ? '' : R[b][r.sortCol]).trim(), undefined, { sensitivity: 'base', numeric: true }); };
    var sorted = idx.slice(); if (r.sortCol >= 0) sorted.sort(function (a, b) { return cmp(a, b) || a - b; });
    var rest = []; var inSet = {}; idx.forEach(function (i) { inSet[i] = 1; }); R.forEach(function (_, i) { if (!inSet[i]) rest.push(i); });
    var letter = (function (n) { var s = ''; n++; while (n > 0) { var m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; })(r.col);
    var vlist = Object.keys(vals).map(function (k) { return '“' + k + '” (' + plain(vals[k]) + ')'; }).join(', ');
    var sample = sorted.slice(0, 5).map(function (i) { return [String(R[i][r.sortCol >= 0 ? r.sortCol : 0] == null ? '' : R[i][r.sortCol >= 0 ? r.sortCol : 0]), String(R[i][r.col])]; });
    r._plan = { order: sorted.concat(rest), only: sorted, why: T('Rows with “' + H[r.col] + '” = ' + r.value + ' moved to the top' + (cn ? ', sorted A–Z by “' + cn + '”' : ''), '“' + H[r.col] + '” = ' + r.value + ' वाली पंक्तियाँ ऊपर' + (cn ? ', “' + cn + '” के अनुसार A–Z' : '')) };
    var html = head(T('Bring the matching rows to the top', 'मेल खाती पंक्तियाँ ऊपर लाएँ')) +
      '<div class="ch-big">' + esc(plain(idx.length)) + ' <small>' + esc(T('of ' + plain(R.length) + ' rows have exactly ' + r.value + ' in column ' + letter + ' “' + H[r.col] + '”', plain(R.length) + ' में से पंक्तियों में कॉलम ' + letter + ' “' + H[r.col] + '” में ठीक ' + r.value + ' है')) + '</small></div>' +
      say(esc(T('Matched values: ', 'मिले मान: ') + vlist.replace(/[“”]/g, '"') + T('. “Exactly” means other values such as a longer number are not included.', '। “ठीक” का मतलब है कि दूसरे मान (जैसे लंबी संख्या) शामिल नहीं हैं।'))) +
      (cn ? say(esc(T('They will be listed A–Z by “' + cn + '” and placed first; the other ' + plain(rest.length) + ' rows follow in their present order.', 'इन्हें “' + cn + '” के अनुसार A–Z क्रम में सबसे ऊपर रखा जाएगा; बाक़ी ' + plain(rest.length) + ' पंक्तियाँ अपने क्रम में नीचे आएँगी।'))) : say(esc(T('I found no name column, so they keep their present order and are placed first.', 'नाम का कॉलम नहीं मिला, इसलिए वे अपने क्रम में सबसे ऊपर रखी जाएँगी।')))) +
      table([cn || T('First rows', 'पहली पंक्तियाँ'), H[r.col]], sample, ['left', 'left']) +
      '<div class="ch-acts" style="margin-top:8px;display:flex;flex-wrap:wrap;gap:6px"><button class="tb-btn primary" data-ro-top="1">⬆ ' + esc(T('Move them to the top', 'ऊपर ले आएँ')) + '</button><button class="tb-btn" data-ro-only="1">' + esc(T('Keep only these ' + plain(idx.length) + ' (remove the rest)', 'सिर्फ़ ये ' + plain(idx.length) + ' रखें (बाक़ी हटाएँ)')) + '</button></div><div class="ch-say" data-ro-done></div>';
    r._after = function (card) {
      var done = card.querySelector('[data-ro-done]'), acts = card.querySelectorAll('[data-ro-top],[data-ro-only]');
      function run(order, msg) {
        var out; try { out = STL.agent.reorder(order, r._plan.why); } catch (e) { done.textContent = e.message; return; }
        acts.forEach(function (b) { b.disabled = true; });
        done.innerHTML = '<span class="ch-ok">✔ ' + esc(msg + ' (' + plain(out.rows) + T(' rows now)', ' पंक्तियाँ अब)')) + '</span> <button class="tb-btn" data-ro-undo="1">↶ ' + esc(T('Undo', 'पूर्ववत')) + '</button> <button class="tb-btn" data-ro-xls="1">⬇ Excel</button> <button class="tb-btn" data-ro-pdf="1">⬇ PDF</button>';
        done.querySelector('[data-ro-undo]').onclick = function () { if (typeof undoAction === 'function') undoAction(); done.innerHTML = '<span class="ch-say">↶ ' + esc(T('Undone: the rows are back in their old order.', 'पूर्ववत: पंक्तियाँ पुराने क्रम में लौट आईं।')) + '</span>'; acts.forEach(function (b) { b.disabled = false; }); };
        done.querySelector('[data-ro-xls]').onclick = function () { if (typeof executeExcelExport === 'function') executeExcelExport(); };
        done.querySelector('[data-ro-pdf]').onclick = function () { if (typeof showExportPDFDialog === 'function') showExportPDFDialog(); };
      }
      var t = card.querySelector('[data-ro-top]'), o = card.querySelector('[data-ro-only]');
      if (t) t.onclick = function () { run(r._plan.order, T('Done: matching rows are at the top', 'हो गया: मेल खाती पंक्तियाँ ऊपर हैं')); };
      if (o) o.onclick = function () { run(r._plan.only, T('Done: only the matching rows are kept', 'हो गया: सिर्फ़ मेल खाती पंक्तियाँ रखीं')); };
    };
    return Promise.resolve(html + used(ctx, R.length, [r.col].concat(r.sortCol >= 0 ? [r.sortCol] : [])));
  }

  function answerCount(q, ctx, r) {
    var S = STL.source(ctx), base = r.conds || [], cond = [r.op === 'between' ? { col: r.col, op: 'between', value: r.value, value2: r.value2 } : r.op === '=' ? { col: r.col, op: 'between', value: r.value, value2: r.value } : { col: r.col, op: OPNAME[r.op] || 'lt', value: r.value }].concat(base), gcs = groupCols(ctx).filter(function (c) { return !base.some(function (b) { return b.col === c.i; }); });
    var sayBase = base.length ? ' ' + T('(among rows where ', '(उन पंक्तियों में जहाँ ') + base.map(function (b) { return '“' + ctx.H[b.col] + '” = “' + b.value + '”'; }).join(T(' and ', ' और ')) + ')' : '';
    var pre = r.stat ? S.total(r.col, r.stat, base).then(function (t) { r.value = t.v; cond[0] = { col: r.col, op: OPNAME[r.op] || 'lt', value: t.v }; }) : Promise.resolve();
    return pre.then(function () { return Promise.all([S.count(cond), S.count(base), S.total(r.col, 'sum', base)]); }).then(function (x) {
      var nHits = x[0], nAll = x[1], nonBlank = x[2].nv;
      return (nHits ? Promise.all(gcs.map(function (c) { return S.groups(c.i, -1, 'count', cond); })) : Promise.resolve([])).then(function (gl) {
        var H = ctx.H, words = r.op === 'between' ? T('between', 'के बीच') : r.op === '=' ? T('exactly', 'ठीक') : r.op === '>=' ? T('at least', 'कम से कम') : r.op === '<=' ? T('at most', 'अधिकतम') : r.op === '>' ? T('above', 'से अधिक') : T('below', 'से कम'), vtxt = r.op === 'between' ? fmt(r.value) + T(' and ', ' और ') + fmt(r.value2) : fmt(r.value);
        var ppl = /\b(employees?|karmachari\w*|karamchari\w*|staff|workers?)\b|कर्मचारी|कार्मिक/i.test(q + ' ' + (r.text || '')), noun = ppl ? T('employees', 'कर्मचारी') : T('rows', 'पंक्तियाँ');
        var html = head(ppl ? T('Employees where “' + H[r.col] + '” is ' + words + ' ' + vtxt, 'वे कर्मचारी जहाँ “' + H[r.col] + '” ' + vtxt + ' ' + words) : T('Rows where “' + H[r.col] + '” is ' + words + ' ' + vtxt, 'वे पंक्तियाँ जहाँ “' + H[r.col] + '” ' + vtxt + ' ' + words)) + '<div class="ch-big">' + plain(nHits) + ' <small>' + esc(T('of ' + plain(nAll) + ' ' + noun + ' (' + fmt(nAll ? nHits / nAll * 100 : 0) + '%)', plain(nAll) + ' में से (' + fmt(nAll ? nHits / nAll * 100 : 0) + '%)')) + '</small></div>';
        if (base.length) html += say(esc(sayBase.trim()));
        if (nonBlank < nAll) html += say(esc(T(plain(nAll - nonBlank) + ' rows have no number in “' + H[r.col] + '” and are not counted either way.', plain(nAll - nonBlank) + ' पंक्तियों में “' + H[r.col] + '” खाली है, इन्हें नहीं गिना।')));
        var gs = gcs.map(function (c, i) { var top = (gl[i] || []).slice().sort(function (a, b) { return b.n - a.n; })[0]; return { c: c, top: top ? { k: top.k, n: top.n } : null, share: top && nHits ? top.n / nHits : 0 }; }).filter(function (z) { return z.top && z.share >= 0.4; }).sort(function (a, b) { return b.share - a.share; })[0];
        if (gs) html += say(esc(T('Most of them are “' + gs.top.k + '” (' + gs.c.name + '): ' + plain(gs.top.n) + ' rows, ' + fmt(gs.share * 100) + '%.', 'इनमें ज़्यादातर “' + gs.top.k + '” (' + gs.c.name + ') हैं: ' + plain(gs.top.n) + ' पंक्तियाँ, ' + fmt(gs.share * 100) + '%।')));
        html += chips((r.op === 'between' ? [] : [[T('Show only these rows', 'सिर्फ़ यही पंक्तियाँ दिखाओ'), 'filter rows where ' + H[r.col] + ' ' + (r.op === '>' ? 'above ' : r.op === '<' ? 'below ' : r.op === '>=' ? 'at least ' : r.op === '<=' ? 'up to ' : 'exactly ') + r.value]]).concat([[T('Average of “' + H[r.col] + '” by ' + (gs ? gs.c.name : 'month'), '“' + H[r.col] + '” का औसत'), 'average ' + H[r.col] + ' by ' + (gs ? gs.c.name : (K.dateCols(ctx)[0] || { name: 'month' }).name)]]));
        return html + used(ctx, nAll, [r.col]);
      });
    });
  }

  // ---------------------------------------------------------------- the first look at a file
  function briefFigures(ctx) {
    var H = ctx.H, S = STL.source(ctx), y = defaultMeasure(ctx), dc = K.dateCols(ctx)[0] || null, fn = y ? fnOf(y) : 'sum', out = { y: y, dc: dc, lines: [], chips: [] }, L = out.lines;
    if (!y) return Promise.resolve(out);
    var yn = y.name, prof = K.measures(ctx).filter(function (c) { return nameIs(c, K.PROFITW) && c.i !== y.i; })[0], wantMargin = prof && nameIs(y, K.SALEW), gcs = groupCols(ctx).slice(0, 3);
    return Promise.all([S.count([]), S.total(y.i, fn), wantMargin ? S.multi([], [{ col: prof.i, fn: 'sum' }, { col: y.i, fn: 'sum' }]) : null, Promise.all(gcs.map(function (g) { return S.groups(g.i, y.i, fn); })), dc ? S.months(dc.i, y.i, fn) : null,
      dc && gcs[0] ? directionFigures(ctx, { y: y.i, t: dc.i, groups: [gcs[0].i] }) : null]).then(function (res) {
      var nRows = res[0], total = res[1].v, mg = res[2], groupLists = res[3], mt = res[4], dir = res[5] || [];
      L.push({ h: T('The size of it', 'फ़ाइल कितनी बड़ी'), t: T(plain(nRows) + ' rows, ' + H.length + ' columns.', plain(nRows) + ' पंक्तियाँ, ' + H.length + ' कॉलम।') + (fn === 'sum' ? ' ' + T('Total “' + yn + '”: ', 'कुल “' + yn + '”: ') + fmt(total) + '.' : ' ' + T('Average “' + yn + '”: ', 'औसत “' + yn + '”: ') + fmt(total) + '.') });
      if (mg) { var pv = mg.v[0], sv = mg.v[1]; if (sv) { L.push({ h: T('Profit margin', 'लाभ मार्जिन'), t: T('Total “' + prof.name + '” is ' + fmt(pv) + ' on “' + yn + '” of ' + fmt(sv) + ': a margin of ' + fmt(pv / sv * 100) + '%.', 'कुल “' + prof.name + '” ' + fmt(pv) + ' है, “' + yn + '” ' + fmt(sv) + ' पर: मार्जिन ' + fmt(pv / sv * 100) + '%।') }); out.chips.push([T('Margin by group', 'मार्जिन समूह के अनुसार'), 'profit margin by ' + (groupCols(ctx)[0] || { name: 'month' }).name]); } }
      gcs.forEach(function (g, gi) {
        var items = groupLists[gi].map(function (x) { return { k: x.k, v: x.v, n: x.n }; }).sort(function (a, b) { return b.v - a.v; });
        if (items.length < 2) return; var sum = items.reduce(function (s, x) { return s + x.v; }, 0), top = items[0], low = items[items.length - 1], top3 = items.slice(0, 3).reduce(function (s, x) { return s + x.v; }, 0);
        L.push({ h: T('By ' + g.name, g.name + ' के अनुसार'), t: T('“' + top.k + '” leads (' + fmt(top.v) + (fn === 'sum' && sum ? ', ' + fmt(top.v / sum * 100) + '% of the total' : '') + '); “' + low.k + '” is last (' + fmt(low.v) + ').' + (items.length > 4 && fn === 'sum' && sum ? ' The top 3 together are ' + fmt(top3 / sum * 100) + '%.' : ''),
          '“' + top.k + '” सबसे आगे (' + fmt(top.v) + (fn === 'sum' && sum ? ', कुल का ' + fmt(top.v / sum * 100) + '%' : '') + '); “' + low.k + '” सबसे पीछे (' + fmt(low.v) + ')।' + (items.length > 4 && fn === 'sum' && sum ? ' शीर्ष 3 मिलकर ' + fmt(top3 / sum * 100) + '%।' : '')) });
        if (out.chips.length < 4) out.chips.push([T('Total “' + yn + '” by ' + g.name, '“' + yn + '” ' + g.name + ' के अनुसार'), 'total ' + yn + ' by ' + g.name]);
      });
      if (dc && mt && mt.keys.length >= 3) {
        var idx = mt.v.map(function (v, i) { return i; }), pk = idx.slice().sort(function (a, b) { return mt.v[b] - mt.v[a]; })[0], lo = idx.slice().sort(function (a, b) { return mt.v[a] - mt.v[b]; })[0], gr = mt.v[0] ? (mt.v[mt.v.length - 1] / mt.v[0] - 1) * 100 : null;
        L.push({ h: T('Over time', 'समय के साथ'), t: T('From ' + mt.keys[0] + ' to ' + mt.keys[mt.keys.length - 1] + ' “' + yn + '” moved ' + (gr === null ? '' : pct(gr)) + ' (' + fmt(mt.v[0]) + ' → ' + fmt(mt.v[mt.v.length - 1]) + '). Best month ' + mt.keys[pk] + ' (' + fmt(mt.v[pk]) + '), weakest ' + mt.keys[lo] + ' (' + fmt(mt.v[lo]) + ').',
          mt.keys[0] + ' से ' + mt.keys[mt.keys.length - 1] + ' तक “' + yn + '” ' + (gr === null ? '' : pct(gr)) + ' (' + fmt(mt.v[0]) + ' → ' + fmt(mt.v[mt.v.length - 1]) + ')। सबसे अच्छा माह ' + mt.keys[pk] + ' (' + fmt(mt.v[pk]) + '), सबसे कमज़ोर ' + mt.keys[lo] + ' (' + fmt(mt.v[lo]) + ')।') });
        var jump = 0, jk = -1; for (var i = 1; i < mt.v.length; i++) { var d = Math.abs(mt.v[i] - mt.v[i - 1]); if (d > jump) { jump = d; jk = i; } }
        if (jk > 0) out.chips.unshift([T('Why did ' + mt.keys[jk] + ' change?', mt.keys[jk] + ' में बदलाव क्यों?'), 'why did ' + yn + (mt.v[jk] >= mt.v[jk - 1] ? ' rise' : ' fall') + ' in ' + mt.keys[jk]]);
        var fall = dir.filter(function (x) { return x.dir === 'down'; }), rise = dir.filter(function (x) { return x.dir === 'up'; }).reverse();
        if (fall.length || rise.length) { L.push({ h: T('Direction', 'दिशा'), t: (fall.length ? T('Falling month by month: ', 'लगातार गिरते: ') + fall.slice(0, 3).map(function (x) { return x.name + ' (' + RG.fmtPct(x.perMonth, true) + '/' + T('mo', 'माह') + ')'; }).join(', ') + '. ' : '') + (rise.length ? T('Rising: ', 'बढ़ते: ') + rise.slice(0, 3).map(function (x) { return x.name + ' (' + RG.fmtPct(x.perMonth, true) + '/' + T('mo', 'माह') + ')'; }).join(', ') + '.' : '') }); out.chips.push([T('Which ' + gcs[0].name + ' is falling?', 'कौन-सा ' + gcs[0].name + ' गिर रहा है?'), 'is any ' + gcs[0].name + ' falling in ' + yn + ' month by month']); }
      }
      var sampleN = ctx.R.length || 1, gaps = ctx.cat.filter(function (c) { return c.p && c.p.blank && c.p.blank / sampleN >= 0.03; });
      if (gaps.length) L.push({ h: T('Gaps in the data', 'डेटा में खाली'), t: gaps.slice(0, 4).map(function (c) { return '“' + c.name + '”: ' + (ctx.big ? T('about ', 'लगभग ') + fmt(c.p.blank / sampleN * 100) + '%' : plain(c.p.blank)) + T(' blank', ' खाली'); }).join(' · ') + '. ' + T('Averages skip the blanks.', 'औसत में खाली गिने नहीं गए।') });
      out.chips.push([T('Build a dashboard', 'डैशबोर्ड बनाओ'), 'make a dashboard']); out.n = nRows;
      return out;
    });
  }
  function answerBrief(q, ctx) {
    return briefFigures(ctx).then(function (f) {
      if (!f.lines.length) return say(esc(T('I could not find a number to summarise in this file.', 'इस फ़ाइल में सारांश के लिए कोई संख्या नहीं मिली।')));
      return head(T('What I found in this file', 'इस फ़ाइल में मुझे क्या मिला')) + f.lines.map(function (l, i) { return '<div class="ch-say" style="margin:6px 0"><b>' + (i + 1) + '. ' + esc(l.h) + '</b><br>' + esc(l.t) + '</div>'; }).join('') +
        say(esc(T('Tap one to go deeper:', 'आगे जानने के लिए चुनें:'))) + chips(f.chips.slice(0, 6)) + used(ctx, f.n, [f.y.i].concat(f.dc ? [f.dc.i] : []));
    });
  }

  // the figure the question names for each group: “average”, “total”, “median”, “maximum”, “minimum” (a plain “highest” is only the order)
  function explicitFn(t) { return /\b(average|avg|mean)\b|औसत/i.test(t) ? 'avg' : /\b(total|sum)\b|कुल|योग/i.test(t) ? 'sum' : /median|माध्यिका/i.test(t) ? 'median' : /\b(maximum|max)\b|अधिकतम/i.test(t) ? 'max' : /\b(minimum|min)\b|न्यूनतम/i.test(t) ? 'min' : null; }
  function condSay(ctx, cd) { return cd && cd.length ? ' — ' + cd.map(function (c) { return String(c.value); }).join(', ') : ''; }
  function answerRange(q, ctx, r) {
    var S = STL.source(ctx), H = ctx.H;
    var cd = r.conds || [];
    return Promise.all([S.total(r.col, 'min', cd), S.total(r.col, 'max', cd), S.total(r.col, 'median', cd), S.total(r.col, 'avg', cd)]).then(function (x) {
      if (x[0].v === null || x[0].v === undefined) return say('<b>' + esc(T('“' + H[r.col] + '” has no numbers.', '“' + H[r.col] + '” में कोई संख्या नहीं।')) + '</b>');
      return head(T('Range of “' + H[r.col] + '”', '“' + H[r.col] + '” का दायरा') + condSay(ctx, cd)) + '<div class="ch-big">' + esc(fmt(x[0].v)) + ' – ' + esc(fmt(x[1].v)) + '</div>' +
        table([T('Measure', 'माप'), T('Value', 'मान')], [[T('Lowest', 'सबसे कम'), fmt(x[0].v)], [T('Middle (median)', 'बीच का (माध्यिका)'), fmt(x[2].v)], [T('Average', 'औसत'), fmt(x[3].v)], [T('Highest', 'सबसे ज़्यादा'), fmt(x[1].v)]], ['left', 'right']) +
        used(ctx, x[0].nv !== undefined ? x[0].nv : (ctx.big && root.BIG ? root.BIG.total : ctx.R.length), [r.col].concat(cd.map(function (c) { return c.col; })));
    });
  }
  function answerDateExt(q, ctx, r) {
    var S = STL.source(ctx), H = ctx.H, cd = r.conds || [];
    return S.months(r.col, -1, 'count', cd).then(function (m) {
      var keys = (m.keys || []).filter(function (k, i) { return (m.n ? m.n[i] : 1) > 0; }); if (!keys.length) return say('<b>' + esc(T('“' + H[r.col] + '” has no dates.', '“' + H[r.col] + '” में कोई तारीख़ नहीं।')) + '</b>');
      var k = r.fn === 'max' ? keys[keys.length - 1] : keys[0], yr = k.slice(0, 4);
      return head(T((r.fn === 'max' ? 'Latest' : 'Earliest') + ' “' + H[r.col] + '”', (r.fn === 'max' ? 'सबसे नई' : 'सबसे पुरानी') + ' “' + H[r.col] + '”') + condSay(ctx, cd)) + '<div class="ch-big">' + esc(yr) + ' <small>' + esc(T('(month ' + k + ')', '(माह ' + k + ')')) + '</small></div>' +
        used(ctx, ctx.big && root.BIG ? root.BIG.total : ctx.R.length, [r.col].concat(cd.map(function (c) { return c.col; })));
    });
  }
  function answerColCount(q, ctx, r) {
    var H = ctx.H; return Promise.resolve(head(T('Columns in this file', 'इस फ़ाइल के कॉलम')) + '<div class="ch-big">' + plain(H.length) + ' <small>' + esc(T('columns', 'कॉलम')) + '</small></div>' +
      table(['#', T('Column', 'कॉलम')], H.slice(0, 60).map(function (h, i) { return [String(i + 1), String(h)]; }), ['left', 'left']) + used(ctx, ctx.big && root.BIG ? root.BIG.total : ctx.R.length, []));
  }
  function answerYearRank(q, ctx, r) {
    var S = STL.source(ctx), H = ctx.H, cd = r.conds || [];
    return S.months(r.col, -1, 'count', cd).then(function (m) {
      var by = {}, order = []; (m.keys || []).forEach(function (k, i) { var y = k.slice(0, 4), n = (m.n ? m.n[i] : m.v[i]) || 0; if (!(y in by)) { by[y] = 0; order.push(y); } by[y] += n; });
      var list = order.map(function (y) { return { y: y, n: by[y] }; }).filter(function (x) { return x.n > 0; }); if (!list.length) return say('<b>' + esc(T('“' + H[r.col] + '” has no dates.', '“' + H[r.col] + '” में कोई तारीख़ नहीं।')) + '</b>');
      list.sort(function (a, b) { return r.dir === 'lo' ? a.n - b.n : b.n - a.n; }); var w = list[0], show = list.slice(0, 5);
      return head(T((r.dir === 'lo' ? 'Fewest' : 'Most') + ' rows by year of “' + H[r.col] + '”', (r.dir === 'lo' ? 'सबसे कम' : 'सबसे अधिक') + ' — “' + H[r.col] + '” का वर्ष') + condSay(ctx, cd)) + '<div class="ch-big">' + esc(w.y) + ' <small>' + esc(T(plain(w.n) + ' rows', plain(w.n) + ' पंक्तियाँ')) + '</small></div>' +
        table([T('Year', 'वर्ष'), T('Rows', 'पंक्तियाँ')], show.map(function (x) { return [x.y, plain(x.n)]; }), ['left', 'right']) + used(ctx, list.reduce(function (s0, x) { return s0 + x.n; }, 0), [r.col].concat(cd.map(function (c) { return c.col; })));
    });
  }
  function answerAggWhere(q, ctx, r) {
    var S = STL.source(ctx), H = ctx.H, cd = [r.op === '=' ? { col: r.col, op: 'between', value: r.value, value2: r.value } : { col: r.col, op: OPNAME[r.op], value: r.value }].concat(r.conds || []);
    return Promise.all([S.total(r.col, r.fn, cd), S.count(cd)]).then(function (x) {
      var nm = { avg: T('Average', 'औसत'), sum: T('Total', 'कुल'), median: T('Median', 'माध्यिका'), max: T('Highest', 'सबसे ज़्यादा'), min: T('Lowest', 'सबसे कम') }[r.fn], opw = { '>': T('above', 'से अधिक'), '<': T('below', 'से कम'), '>=': T('at least', 'कम से कम'), '<=': T('at most', 'अधिकतम'), '=': T('exactly', 'ठीक') }[r.op];
      if (x[0].v === null || x[0].v === undefined) return say('<b>' + esc(T('No row has “' + H[r.col] + '” ' + opw + ' ' + fmt(r.value) + '.', 'कोई पंक्ति नहीं जहाँ “' + H[r.col] + '” ' + fmt(r.value) + ' ' + opw + '।')) + '</b>');
      return head(T(nm + ' of “' + H[r.col] + '” where it is ' + opw + ' ' + fmt(r.value) + condSay(ctx, r.conds), '“' + H[r.col] + '” का ' + nm + ', जहाँ वह ' + fmt(r.value) + ' ' + opw + condSay(ctx, r.conds))) + '<div class="ch-big">' + esc(fmt(x[0].v)) + '</div>' +
        say(esc(T('over ' + plain(x[1]) + ' rows that meet this.', plain(x[1]) + ' पंक्तियों पर, जो इस शर्त को पूरा करती हैं।'))) + used(ctx, x[1], [r.col].concat((r.conds || []).map(function (c) { return c.col; })));
    });
  }
  function answerSame(q, ctx, r) {
    var S = STL.source(ctx), H = ctx.H, cols = idCols(ctx);
    return S.find(r.token, cols.length ? cols : null).then(function (hits) {
      if (!hits.length) return say('<b>' + esc(T('No row has “' + r.token + '” in it.', '“' + r.token + '” किसी पंक्ति में नहीं मिला।')) + '</b>');
      var row = hits[0].row, v = String(row[r.col] == null ? '' : row[r.col]).trim();
      if (v === '') return say('<b>' + esc(T('“' + H[r.col] + '” is empty for ' + r.token + ', so there is nothing to match.', '“' + H[r.col] + '” ' + r.token + ' के लिए खाली है, इसलिए मिलान नहीं हो सकता।')) + '</b>');
      return S.count([{ col: r.col, op: 'ieq', value: v }]).then(function (n) {
        return head(T('Rows where “' + H[r.col] + '” is the same as for ' + r.token, 'वे पंक्तियाँ जहाँ “' + H[r.col] + '” वही है जो ' + r.token + ' का है')) + '<div class="ch-big">' + plain(n) + ' <small>' + esc(T('rows have “' + H[r.col] + '” = ' + v, 'पंक्तियों में “' + H[r.col] + '” = ' + v)) + '</small></div>' +
          say(esc(T('That includes ' + r.token + ' itself, so ' + plain(Math.max(0, n - 1)) + ' others share it.', 'इसमें ' + r.token + ' खुद भी है, यानी ' + plain(Math.max(0, n - 1)) + ' और के पास यही मान है।'))) + used(ctx, n, [r.col]);
      });
    });
  }
  function answerExtreme(q, ctx, r) {
    var S = STL.source(ctx), H = ctx.H, hi = r.fn === 'max';
    var cd = r.conds || [];
    return S.total(r.col, r.fn, cd).then(function (t) {
      if (t.v === null || t.v === undefined) return say('<b>' + esc(T('“' + H[r.col] + '” has no numbers.', '“' + H[r.col] + '” में कोई संख्या नहीं।')) + '</b>');
      return S.find(String(t.v), [r.col]).then(function (hits0) {
        var hits = hits0.filter(function (h) { return cd.every(function (c) { return String(h.row[c.col] == null ? '' : h.row[c.col]).trim().toLowerCase() === String(c.value).trim().toLowerCase(); }); });
        var idc = idCols(ctx)[0], nmc = ctx.H.map(function (h, i) { return /\bname\b|नाम/i.test(String(h)) && !/pan|father|पिता|पति/i.test(String(h)) ? i : -1; }).filter(function (i) { return i >= 0; })[0];
        var show = []; [idc, nmc, r.col].concat(groupCols(ctx).slice(0, 3).map(function (c) { return c.i; })).forEach(function (i) { if (i !== undefined && i >= 0 && show.indexOf(i) < 0) show.push(i); });
        var html = head(T((hi ? 'Highest' : 'Lowest') + ' “' + H[r.col] + '”', (hi ? 'सबसे ज़्यादा' : 'सबसे कम') + ' “' + H[r.col] + '”') + condSay(ctx, cd)) + '<div class="ch-big">' + esc(fmt(t.v)) + '</div>';
        if (hits.length) html += table(show.map(function (i) { return H[i]; }), hits.map(function (h) { return show.map(function (i) { return String(h.row[i] == null ? '' : h.row[i]); }); })) + (hits.length >= 5 ? say(esc(T('Up to 5 people are shown; more may hold the same value.', 'अधिकतम 5 लोग दिखाए गए हैं; और के पास भी यही मान हो सकता है।'))) : '');
        else html += say(esc(T('I could not find who holds this value (it may be written with decimals).', 'यह मान किसके पास है यह नहीं मिला (शायद दशमलव में लिखा है)।')));
        return html + used(ctx, ctx.big && root.BIG ? root.BIG.total : ctx.R.length, [r.col]);
      });
    });
  }
  function answerHaving(q, ctx, r) {
    var S = STL.source(ctx), H = ctx.H, words = { '>': T('more than', 'से अधिक'), '<': T('fewer than', 'से कम'), '>=': T('at least', 'कम से कम'), '<=': T('at most', 'अधिकतम'), '=': T('exactly', 'ठीक') }[r.op];
    return S.groups(r.g, r.y, r.fn, r.conds).then(function (list) {
      var all = list.filter(function (x) { return x.v !== null && x.v !== undefined && !isNaN(x.v); }), hit = all.filter(function (x) { return r.op === '>' ? x.v > r.value : r.op === '<' ? x.v < r.value : r.op === '>=' ? x.v >= r.value : r.op === '<=' ? x.v <= r.value : x.v === r.value; }).sort(function (a, b) { return r.op === '>' ? b.v - a.v : a.v - b.v; });
      var what = r.fn === 'count' ? T('rows', 'पंक्तियाँ') : (r.fn === 'avg' ? T('average ', 'औसत ') : T('total ', 'कुल ')) + H[r.y];
      var html = head(T('“' + H[r.g] + '” with ' + what + ' ' + words + ' ' + fmt(r.value), '“' + H[r.g] + '” जिनमें ' + what + ' ' + fmt(r.value) + ' ' + words)) + '<div class="ch-big">' + plain(hit.length) + ' <small>' + esc(T('of ' + plain(all.length) + ' ' + H[r.g] + ' values', plain(all.length) + ' में से')) + '</small></div>';
      if (hit.length) html += table([H[r.g], what.charAt(0).toUpperCase() + what.slice(1)], hit.slice(0, 40).map(function (x) { return [x.k, { html: '<b>' + esc(fmt(x.v)) + '</b>' }]; }), ['left', 'right']);
      else html += say(esc(T('No ' + H[r.g] + ' value passes this test.', 'कोई ' + H[r.g] + ' मान इस शर्त पर खरा नहीं उतरता।')));
      return html + used(ctx, ctx.big && root.BIG ? root.BIG.total : ctx.R.length, [r.g].concat(r.y >= 0 ? [r.y] : []));
    });
  }

  // ---------------------------------------------------------------- the entry point used by the chat
  IA.compute = { why: whyFigures, direction: directionFigures, brief: briefFigures };
  IA.answer = function (q, ctx, r, title) {
    var C = STL.chat, work;
    if (r.kind === 'ask') work = Promise.resolve(say('<b>' + esc(r.say) + '</b>') + chips(r.buttons));
    else if (r.kind === 'why') work = answerWhy(q, ctx, r);
    else if (r.kind === 'compare') work = answerCompare(q, ctx, r);
    else if (r.kind === 'direction') work = answerDirection(q, ctx, r);
    else if (r.kind === 'rank') work = answerRank(q, ctx, r);
    else if (r.kind === 'countwhere') work = answerCount(q, ctx, r);
    else if (r.kind === 'lookup') work = answerLookup(q, ctx, r);
    else if (r.kind === 'samevalue') work = answerSame(q, ctx, r);
    else if (r.kind === 'range') work = answerRange(q, ctx, r);
    else if (r.kind === 'dateext') work = answerDateExt(q, ctx, r);
    else if (r.kind === 'colcount') work = answerColCount(q, ctx, r);
    else if (r.kind === 'aggwhere') work = answerAggWhere(q, ctx, r);
    else if (r.kind === 'yearrank') work = answerYearRank(q, ctx, r);
    else if (r.kind === 'extreme') work = answerExtreme(q, ctx, r);
    else if (r.kind === 'having') work = answerHaving(q, ctx, r);
    else if (r.kind === 'arrange') work = answerArrange(q, ctx, r);
    else if (r.kind === 'chartreq') { C.last = { q: r.title, nq: r.title, res: r.I }; return C.api.draw(ctx, r.I, { res: { say: r.say } }, r.title, r.type); }
    else if (r.kind === 'reorder') work = answerReorder(q, ctx, r);
    else work = answerBrief(q, ctx);
    return work.then(function (html) { var card = C.api.addCard(title || q, html); C.api.wire(card); if (r._after) r._after(card); }, function (e) { var card = C.api.addCard(title || q, '<div class="big-err">' + esc(e && e.message || String(e)) + '</div>'); C.api.wire(card); });
  };
})(typeof window !== 'undefined' ? window : this);
