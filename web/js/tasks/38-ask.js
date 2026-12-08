// =====================================================================
//  ASK IN YOUR OWN WORDS  /  अपने शब्दों में पूछें
//  "What affects burnout?"  "Does a paid subscription change GPA?"  "Average GPA by year"  "How many are Strict Ban?"
//  Offline and rule-based (no internet, no model): the question is matched to the columns and values of the open file, and to one of the
//  tools the app already has. It always says what it understood, before anything is shown, and offers the other readings.
//    STL.ask.parse(question, headers, rows)  -> { intent, y, f, by, value, fn, cols, say, alt, conf }
//    STL.ask.examples(headers, rows)         -> ["What affects …?", …]
// =====================================================================
(function (root) {
  'use strict';
  var STL = root.STL = root.STL || {}, A = STL.ask = {};
  function s(v) { return v == null ? '' : String(v); }

  // ------------------------------------------------------------ words
  var STOP = {}; ('a an the of in on at to for from by with and or is are was were be been do does did can could will would should it its this that these those my our your their me we you they them i what which who whom how why when where whether any some all each every per than then there here as about into over under between among if not no yes please show tell give find me us get want need like using use used also more most much many very just only own words ' +
    'सबसे अधिक ज़्यादा ज्यादा कम किस का की के है हैं था थे थी को से में पर और या क्या कौन कैसे कितना कितने कितनी क्यों यह वह ये वे मेरे हमारे ने भी तो ही कि जो').split(' ').forEach(function (w) { if (w) STOP[w] = 1; });
  var KEEP = { 'no': 1, 'yes': 1 };
  Object.keys(STOP).forEach(function (w) { if (/[ऀ-ॿ]/.test(w)) STOP[stem(w)] = 1; });
  function stem(w) { if (w.length > 3 && /[ऀ-ॿ]/.test(w)) return w.replace(/(ाओं|ाओ|ाएँ|ाएं|ियाँ|ियां|ियों|ओं|ों)$/, '').replace(/[ािीुूेैोौंँ]+$/, ''); if (w.length > 5 && /ies$/.test(w)) return w.slice(0, -3) + 'y'; if (w.length > 5 && /(ing|ed)$/.test(w)) return w.replace(/(ing|ed)$/, ''); if (w.length > 3 && /s$/.test(w) && !/ss$/.test(w)) return w.slice(0, -1); return w; }
  A.words = function (t) { t = s(t); if (/[ऀ-ॿ]/.test(t) && t.normalize) t = t.normalize('NFD').replace(/\u093C/g, '').normalize('NFC'); return t.replace(/\b(PU)(?=[A-Z][a-z])/g, 'Pickup ').replace(/\b(DO)(?=[A-Z][a-z])/g, 'Dropoff ').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2').toLowerCase().split(/[^a-z0-9ऀ-ॿ]+/).filter(Boolean); };
  var SYN = [['amount', 'राशि', 'रकम', 'खर्च', 'खर्चा', 'पैसा', 'पैसे', 'money', 'spend', 'spent', 'spending', 'expense', 'expenditure', 'earn', 'earns', 'earning', 'earned', 'revenue', 'billing', 'bill', 'bills', 'rupees', 'rupee', 'rupaye', 'paisa', 'paise', 'kharch', 'kharcha', 'kharche'], ['gpa', 'grade', 'marks', 'अंक'], ['hour', 'hr', 'time', 'duration', 'usage', 'घंटे', 'घंटा'], ['burnout', 'burn', 'exhaustion', 'exhausted', 'tired', 'stress', 'थकान', 'बर्नआउट'], ['skill', 'ability', 'competence', 'कौशल'], ['paid', 'premium', 'subscription', 'pay', 'payment', 'भुगतान', 'bhugtan'],
    ['major', 'course', 'subject', 'stream', 'branch', 'विषय'], ['year', 'class', 'वर्ष'], ['salary', 'pay', 'income', 'wage', 'वेतन', 'तनख्वाह', 'तनख़्वाह', 'पगार', 'vetan', 'tankhwah', 'tankha', 'pagar'], ['age', 'old', 'older', 'oldest', 'आयु', 'उम्र', 'umar', 'umr'], ['price', 'cost', 'rate', 'कीमत', 'दर', 'bhav', 'भाव'], ['sale', 'revenue', 'turnover', 'बिक्री', 'bikri', 'sell', 'sells', 'sold', 'selling', 'earn', 'earned', 'earns', 'earning', 'earnings'], ['rating', 'review', 'stars', 'रेटिंग'], ['city', 'town', 'शहर'], ['gender', 'sex', 'लिंग'], ['loudness', 'loud', 'louder', 'loudest', 'volume'], ['duration', 'length', 'long', 'longer'], ['tempo', 'speed', 'bpm', 'faster', 'slower'], ['energy', 'energetic'], ['dance', 'danceability', 'danceable'],
    // office and mandi words: an English or Hinglish question finds a Hindi column and the other way round
    ['designation', 'post', 'rank', 'padnam', 'पद', 'पदनाम', 'ओहदा'], ['gender', 'sex', 'ling', 'लिंग'], ['crop', 'fasal', 'फसल'], ['district', 'zila', 'jila', 'जिला', 'place', 'sthan'], ['month', 'mahina', 'mahine', 'maah', 'माह', 'महीना', 'मास'], ['profit', 'margin', 'gain', 'munafa', 'nafa', 'labh', 'laabh', 'लाभ', 'मुनाफा', 'मुनाफ़ा'],
    ['quantity', 'qty', 'matra', 'मात्रा'], ['day', 'din', 'दिन', 'delay', 'delays', 'deri', 'देरी', 'wait', 'waiting'], ['moisture', 'humidity', 'nami', 'नमी'], ['type', 'kind', 'prakar', 'प्रकार'], ['serial', 'krmank', 'क्रमांक']];
  var SYNOF = {}; SYN.forEach(function (g, i) { g.forEach(function (w) { (SYNOF[stem(w)] = SYNOF[stem(w)] || []).push(i); }); });
  A.sameWord = function (a, b) { a = stem(String(a || '').toLowerCase()); b = stem(String(b || '').toLowerCase()); return a === b || syn(a, b); };   // sales = बिक्री, crop = फसल
  A.knownWord = function (w) { return !!SYNOF[stem(String(w || '').toLowerCase())]; };   // a word the synonym list knows (expenditure, crop, munafa) is not “missing from the file”
  function syn(a, b) { var x = SYNOF[a], y = SYNOF[b]; return !!(x && y && x.some(function (i) { return y.indexOf(i) >= 0; })); }

  // ------------------------------------------------------------ what the file holds
  A.catalog = function (headers, rows, prof) {
    var C = STL.charts, idx = rows.length > 6000 ? rows.filter(function (_, i) { return i % Math.ceil(rows.length / 6000) === 0; }) : rows, cols = [];
    prof = prof || C.profile(headers, rows, rows.map(function (_, i) { return i; }));
    headers.forEach(function (h, i) {
      var p = prof[i], ws = A.words(h).map(stem).filter(function (w) { return !STOP[w]; }), vals = null;
      var idName = !!(p.numeric && !p.unique && !p.serial && !p.year && ws.length >= 2 && ws[ws.length - 1] === 'id' && p.distinct >= 2 && p.distinct <= 1500 && p.distinct <= 0.2 * Math.max(p.filled, 1));   // PULocationID, DepartmentID, StateID: a number that names a place or a group, not an amount
      var capV = p.year ? 80 : ((!p.numeric || idName) && p.distinct > 40 && p.distinct <= 1500 && p.distinct <= 0.2 * Math.max(p.filled, 1) ? 1500 : 40);   // a column of 124 crops or 646 districts is a category too, with its values known
      if (!p.date && !p.list && !p.unique && p.distinct >= 2 && p.distinct <= capV && (!p.numeric || p.lowInt || p.flag || p.year || idName)) { var seen = {}, k = 0; vals = []; for (var r = 0; r < idx.length && vals.length < capV + 1; r++) { var v = s(idx[r][i]).trim(); if (v && !seen[v]) { seen[v] = 1; vals.push(v); } } }
      var tl = 0, tn = 0; if (!p.numeric) for (var r0 = 0; r0 < Math.min(idx.length, 400); r0++) { var sv = s(idx[r0][i]); if (sv) { tl += sv.length; tn++; } }
      var catOk = !p.date && !p.list && !p.unique && (!p.numeric || p.lowInt || p.flag || p.year || idName); cols.push({ i: i, name: h, catOk: catOk, idName: idName, words: ws, p: p, avgLen: tn ? tl / tn : 0, measure: !!(p.numeric && !p.year && !p.unique && !p.serial && !p.idLike && !p.lowInt && !p.code && !idName), numeric: !!p.numeric && !p.unique && !p.serial && !p.idLike, cat: !!vals, vals: vals, date: !!p.date });
    });
    var df = {}; cols.forEach(function (c) { var seen = {}; c.words.forEach(function (w) { if (!seen[w]) { seen[w] = 1; df[w] = (df[w] || 0) + 1; } }); }); cols.df = df;
    return cols;
  };
  // large file: the real values (and how many there are) of every column the sample took for a category, counted over EVERY row
  A.refine = function (cat, V, total) {
    cat.forEach(function (c) { var v = V && V[c.i]; if (!v) return; var capV = c.p && c.p.year ? 80 : (c.p && (!c.p.numeric || c.idName) && total && v.distinct > 40 && v.distinct <= 1500 && v.distinct <= 0.2 * total && !(c.avgLen >= 30) ? 1500 : 40);   // as in catalog(): a column of 124 crops is a category with its values known
      c.vals = (v.distinct >= 2 && v.distinct <= capV && c.catOk) ? v.values.map(function (x) { return x[0]; }) : null; c.cat = !!c.vals; });
    return cat;
  };
  // how well does the question talk about this column?  0 .. 1
  function prefix(a, b) { var i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++; return i; }
  function nameScore(col, qw, df, rareMax) {
    if (!col.words.length) return { sc: 0, pos: 99 }; var hit = 0, pos = 99, rare = 0, toks = [];
    var cw = col.words.length > 1 && col.words[col.words.length - 1] === 'id' && qw.indexOf('id') < 0 ? col.words.slice(0, -1) : col.words;   // “vendor” is the column VendorID
    cw.forEach(function (w) { var best = 0, at = 99; if (/^\d+$/.test(w) && cw.length > 1) return; qw.forEach(function (q, k) { var sc = q === w ? 1 : (syn(q, w) ? 0.85 : ((q.length >= 4 && w.length >= 4 && (q.indexOf(w) === 0 || w.indexOf(q) === 0)) ? 0.7 : (prefix(q, w) >= 4 && prefix(q, w) >= 0.6 * Math.min(q.length, w.length) ? 0.65 : 0))); if (sc > best) { best = sc; at = k; } }); if (best) { hit += best; toks.push(at); if (at < pos) pos = at; if ((df[w] || 1) <= (rareMax || 2) && (w.length >= 3 || (w.length >= 2 && /[ऀ-ॿ]/.test(w))) && best >= 0.85) rare = Math.max(rare, best); } });
    var cover = hit / cw.length, phrase = cw.length >= 2 && (' ' + qw.join(' ') + ' ').indexOf(' ' + cw.join(' ') + ' ') >= 0 ? 0.05 : 0;   // “fare amount” is fare_amount, not total_amount, in “total fare amount”
    return { sc: (rare ? Math.max(cover, 0.6 + 0.4 * cover) : cover) + phrase, pos: pos, cover: cover, toks: toks, phrase: phrase > 0 };                  // one distinctive word of the name (burnout, gpa) is enough; common words (level, score) need most of the name
  }
  function valueHits(cols, qtext, qw) {                                                                // "strict ban", "High", "STEM": a value of a column named in the question
    var out = []; var t = ' ' + qtext.toLowerCase().replace(/[_\-\/]+/g, ' ').replace(/[^a-z0-9ऀ-ॿ ]+/g, ' ').replace(/\s+/g, ' ') + ' ';
    cols.forEach(function (c) { if (!c.vals) return; c.vals.forEach(function (v) { var vv = v.toLowerCase().replace(/[_\-\/]+/g, ' ').replace(/[^a-z0-9ऀ-ॿ ]+/g, ' ').replace(/\s+/g, ' ').trim(); if (!vv || vv.length < 2 || (c.numeric && /^\d+$/.test(vv) && !(c.p && c.p.year))) return; var at = t.indexOf(' ' + vv + ' '); if (at < 0 && vv.length >= 2 && /^[a-z ]+$/.test(vv)) { var p1 = t.indexOf(' ' + vv + 's '), p2 = t.indexOf(' ' + vv + 'es '); at = p1 >= 0 ? p1 : p2; }   /* “inspectors”, “constables” */ if (at >= 0) out.push({ col: c.i, value: v, pos: t.slice(0, at).split(' ').length - 1, len: vv.length }); }); });
    // a single distinctive word of a value ("debugging" for “Debugging/Troubleshooting”) when no other value carries it
    var idx = {}; cols.forEach(function (c) { if (!c.vals) return; c.vals.forEach(function (v) { var seen = {}; A.words(v).map(stem).forEach(function (w) { if (w.length < 4 || seen[w] || (c.numeric && /^\d+$/.test(w))) return; seen[w] = 1; (idx[w] = idx[w] || []).push({ col: c.i, value: v }); }); }); });
    qw.forEach(function (w, k) { var e = idx[w]; if (e && cols.some(function (c) { return c.words.indexOf(w) >= 0; })) return;   // a word of a column's own name (year in Crop_Year) is that column, not a value (Whole Year)
      if (e && e.length === 1 && !out.some(function (o) { return o.col === e[0].col && o.value === e[0].value; }) && !out.some(function (o) { return o.col === e[0].col; })) out.push({ col: e[0].col, value: e[0].value, pos: k, len: w.length }); });
    return out;
  }


  // words that mean a value of the file without being it: "approval" / "sanctioned" -> Approved, "rejection" -> Rejected, "महिला" <-> Female
  var VALSYN = [
    ['approved', 'approve', 'approval', 'approvals', 'sanctioned', 'sanction', 'sanctions', 'accepted', 'acceptance', 'granted', 'passed', 'स्वीकृत', 'मंजूर', 'मंज़ूर', 'मंजूरी', 'मंज़ूरी', 'स्वीकार'],
    ['rejected', 'reject', 'rejection', 'rejections', 'denied', 'refused', 'declined', 'अस्वीकृत', 'अस्वीकार', 'निरस्त', 'खारिज', 'ख़ारिज'],
    ['pending', 'pendency', 'waiting', 'लंबित', 'विचाराधीन', 'प्रक्रियाधीन'],
    ['completed', 'complete', 'disposed', 'closed', 'resolved', 'निस्तारित', 'पूर्ण', 'निपटाए', 'निपटारा'],
    ['male', 'males', 'men', 'man', 'boys', 'पुरुष', 'आदमी'], ['female', 'females', 'women', 'woman', 'ladies', 'girls', 'महिला', 'महिलाएँ', 'महिलाओं', 'स्त्री', 'औरत'],
    ['urban', 'शहरी'], ['rural', 'ग्रामीण'], ['yes', 'हाँ', 'हां'], ['active', 'सक्रिय'], ['inactive', 'निष्क्रिय']];
  var VSOF = {}; VALSYN.forEach(function (g, i) { g.forEach(function (w) { VSOF[w] = i; }); });
  var DATEW = /^(on|date|dt|dated|तिथि|दिनांक|तारीख|तारीख़|की)$/;
  function synHits(cols, q, have) {
    var tk = A.words(q), out = [];
    tk.forEach(function (w, k) {
      var gi = VSOF[w]; if (gi === undefined || DATEW.test(tk[k + 1] || '') || (tk[k - 1] === 'of' && DATEW.test(tk[k - 2] || ''))) return;
      var homes = [];
      cols.forEach(function (c) { if (!c.vals || c.numeric) return; c.vals.forEach(function (v) { var lv = String(v).trim().toLowerCase(); if (VSOF[lv] === gi || (lv.normalize && VSOF[lv.normalize('NFC')] === gi)) homes.push({ col: c.i, value: v }); }); });
      var cols1 = homes.filter(function (h, i) { return homes.findIndex(function (x) { return x.col === h.col; }) === i; });
      if (cols1.length !== 1 || have.some(function (v) { return v.col === cols1[0].col && v.value === cols1[0].value; })) return;
      out.push({ col: cols1[0].col, value: cols1[0].value, pos: k, len: w.length, syn: true, word: w });
    });
    return out;
  }

  A.synHits = function (cols, q, have) { return synHits(cols, q, have || []); };
  // “STATUS 5”, “gender M”, “ID 5001711”: a short code or a number written right after the column's own name is that column's value
  var FILL = { is: 1, are: 1, was: 1, were: 1, of: 1, equal: 1, equals: 1, to: 1, as: 1, being: 1, has: 1, have: 1, with: 1, code: 1, value: 1, the: 1, a: 1, an: 1, at: 1, in: 1, for: 1, 'है': 1, 'हैं': 1 };
  function yearOf(cols, tok) { return /^(18|19|20|21)\d\d$/.test(tok) && cols.some(function (c) { return c.p && c.p.year && c.vals && c.vals.indexOf(tok) >= 0; }); }   // is this number a value of the file's year column?
  function adjacentHits(cols, q) {
    var tk = A.words(q), out = [];
    cols.forEach(function (c) {
      if (!c.words.length) return; var hw = A.words(c.name).map(stem).filter(function (w) { return !STOP[w]; }); if (!hw.length) return;
      for (var k = 0; k < tk.length; k++) {
        if (hw.indexOf(stem(tk[k])) < 0) continue;
        var j = k + 1; while (j < tk.length && FILL[tk[j]]) j++; if (j >= tk.length) continue;
        var tok = tk[j], hit = null;
        if (c.vals) { var lc = tok.toLowerCase(); for (var m = 0; m < c.vals.length; m++) { if (String(c.vals[m]).trim().toLowerCase() === lc) { hit = c.vals[m]; break; } } }
        else if (/^\d{3,}$/.test(tok) && !(c.p && (c.p.date || c.p.year)) && !yearOf(cols, tok)) hit = tok;                        // an ID, a code, an amount named exactly
        if (hit !== null) { out.push({ col: c.i, value: String(hit).trim(), pos: j, len: String(hit).length, adj: true }); break; }
      }
    });
    return out;
  }

  // ------------------------------------------------------------ intents
  var RX = {
    clean: /\b(clean (up )?(the )?(file|data|sheet)|tidy|messy|fix the (file|data)|साफ़|सफाई)/i,
    dups: /duplicate|entered twice|same (case|person|record) (twice|again)|दोहराव|डुप्लीकेट/i,
    words: /\b(commonest|common|frequent|most used|top)\s+words\b|\bkey ?words\b|\bword (count|frequency|cloud)\b|\bwhich words\b|\bwords?\b.*\b(go with|stand out|differ between)|शब्द/i,
    contain: /\b(contain|contains|containing|mention|mentions|mentioning|include|includes|including|with the word|has the word|having the word|word)\s+(?:the\s+)?(?:words?\s+)?["“']?([A-Za-z0-9ऀ-ॿ']+)/i,
    link: /\b(link|lookup|vlookup|match|attach|bring)\b.*\b(files?|sheets?|tables?|columns?)\b|\bvlookup\b|दो फ़ाइलें ID|आईडी से जोड़/i,
    smartOut: /\b(unusual|outliers?|anomal\w*|abnormal|suspicious|fishy)\b|असामान्य|संदिग्ध/i,
    smartFc: /\b(forecast|predict(ion)?|next (few )?(month|year|quarter)s?|projection)\b|पूर्वानुमान|अगले (कुछ )?महीने/i,
    smartCl: /\b(cluster(s|ing)?|segments?|segmentation|kinds of (customers|people|rows))\b|मिलते-जुलते समूह|समूहों में बाँट/i,
    smartTag: /\b(sentiment|feelings?|tag(ging)?|categori[sz]e|classify)\b.*\b(comments?|text|feedback|complaints?|reviews?|remarks?)\b|\b(comments?|text|feedback|complaints?|reviews?)\b.*\b(sentiment|positive or negative|tag|categori[sz]e)\b|\bsentiment\b|भावना|टिप्पणी.*टैग/i,
    smartFn: /\b(summary of (the|this) (file|data)|what does (the|this) (file|data) say|key findings|insights?|overview of (the|this) (file|data))\b|फ़ाइल का सार|मुख्य निष्कर्ष/i,
    summary: /\bone row (for|per) (each|every)\b|\b(summari[sz]e|roll up)\b.*\b(per|by|for each)\b|\bper (person|customer|applicant|id)\b.*\b(summary|total|history)\b|हर (व्यक्ति|आईडी) की एक/i,
    merge: /\b(combine|merge|join|stack)\b.*\b(files?|sheets?|tables?)\b|फ़ाइलें जोड़/i,
    missing: /missing|blank|empty|null|\b(?:have|has|with|having)\s+(?:no|nil|without)\b|\bwithout\b|\bnot\s+(?:filled|entered|recorded|given)\b|कमी|खाली|रिक्त|दर्ज नहीं|भरा नहीं/i,
    why: /\b(what|which)\b.*\b(affect|influence|drive|decide|determine|cause|explain|matter|relate|lead to|go(es)? with|predict|behind)|\bwhy\b|\breasons?\b|\bfactors?\b|\bdepends?\b|\bwhat makes\b|\bdrivers?\b|कारण|क्यों|प्रभावित|निर्भर|तय करता|किससे जुड़ा/i,
    fair: /\b(does|do|did|is|are|will|can)\b.*\b(affect|impact|influence|change|improve|increase|reduce|raise|lower|decrease|differ|different|better|worse|higher|lower|matter|help|hurt)\b|\b(do|does|did|are|is)\b.*\b(get|have|make|earn|give|receive|score)\b.*\b(more|less|higher|lower|fewer|better|worse)\b|\beffect of\b|\bimpact of\b|\bdifference (between|in|of)\b|\bcompare|\bversus\b|\bvs\.?\b|\breal difference|\bsignificant|तुलना|अंतर|असर|प्रभाव डाल|बढ़ाता|घटाता/i,
    top: /\b(highest|lowest|biggest|smallest|largest|best|worst|top|bottom|most|least|fewest|maximum|minimum)\b|सबसे (अधिक|ज़्यादा|ज्यादा|कम|बड़ा|छोटा)|सर्वाधिक|न्यूनतम/i,
    agg: /\b(average|mean|typical|typically|usually|normally|total|sum|median|avg)\b|औसत|कुल|योग|माध्यिका/i,
    distinct: /\b(different|distinct|unique|separate)\b|अलग/i,
    count: /\bhow many\b|\bnumber of\b|\bcount\b|\b(share|percentage|percent|proportion|fraction|%)\s+of\s+(the\s+)?(rows|records|entries|people|persons|cases|applicants|customers|students|employees|accounts|months)\b|कितने|कितनी|गिनती/i,
    trend: /\btrend|over time|monthly|per month|by month|\bdaily\b|per day|by day|each day|every day|day\s*-?\s*wise|\bhourly\b|per hour|by hour|each hour|hour of (the )?day|by weekday|per weekday|each weekday|day of (the )?week|by date\b|per date\b|दैनिक|प्रतिदिन|दिनवार|हर दिन|\bmonth by\b|each month|every month|month\s*-?\s*wise|over the years|timeline|रुझान|समय के साथ|ट्रेंड|महीने के अनुसार|महीनेवार|महीने वार|माहवार|माह वार|मासिक|हर महीने|हर माह|प्रति माह/i,
    // year / quarter steps: a trend only when the file has real dates and no column called "Year of study"
    years: /\byearly\b|\bannual(ly)?\b|per year|by year|each year|every year|year\s*-?\s*wise|quarterly|by quarter|quarter\s*-?\s*wise|financial year wise|\bfy\s*-?\s*wise|वर्षवार|वर्ष वार|सालवार|साल वार|वार्षिक|हर साल|हर वर्ष|प्रति वर्ष|वर्ष के अनुसार|साल के अनुसार|तिमाही/i,
    dist: /\bspread\b|\bdistribution\b|\bhistogram\b|how are .* distributed|वितरण|फैलाव/i,
    corr: /\bgo(?:es)?\s+(?:with|together)\b|\bmove(?:s)?\s+(?:with|together)\b|\bvar(?:y|ies)\s+with\b|\bsambandh|\brelationship\b|\bcorrelat|\bscatter(?:\s*plot|\s*chart|\s*graph)?\b|\brelationship\b|\brelated\b|\bgo together\b|\bconnected\b|\blink between\b|सहसंबंध|संबंध/i,
    change: /\b(improv(e|ed|es|ement)?|gain(s|ed)?|grew|grow|progress|how much .*chang|what chang|chang(e|ed) in|before and after)\b|पहले और बाद|सुधार|बदलाव/i,
    by: /\b(by|per|for each|in each|across|wise)\b|-wise|(?<!परि)वार(?=\s|$|[?।])|के अनुसार|अनुसार|के हिसाब से|हर|प्रत्येक/i
  };
  // words that name the rows themselves: “how many patients” counts rows even when a column is called Patient_Type
  var ROWNOUN = /^(headcount|strength|manpower|workforce|staff|personnel|row|record|entr|people|person|patient|applicant|application|beneficiar|farmer|citizen|household|famil|consumer|customer|client|member|student|employee|worker|user|case|trip|ride|order|transaction|visit|ticket|booking|complaint|claim|incident)\w*$/;
  var BAD = /^(high|yes|true|1|severe|bad|fail|failed|churn|churned|default|defaulted|positive|critical|poor|late|dropout|risk|y)$/i;
  function pickValue(col, hint) { if (hint) return hint; var v = (col.vals || []).filter(function (x) { return BAD.test(x); })[0]; return v || null; }
  function sayList(a) { return a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1] : a[0] || ''; }

  A.parse = function (question, headers, rows, cat) {
    var q = s(question).trim().replace(/([ऀ-ॿ]{2,})वार(?=[\s?।]|$)/g, function (m0, a) { return a === 'परि' ? m0 : a + ' वार'; }), hi = /[ऀ-ॿ]/.test(q); cat = cat || A.catalog(headers, rows);   // जिलेवार = जिले वार
    if (/कितन[ाीे]/.test(q) && RX.agg.test(q) && !/गिनती|how many|\bcount\b|number of/i.test(q)) q = q.replace(/कितन[ाीे]/g, ' ').replace(/\s+/g, ' ').trim();
    var qw = A.words(q).map(stem).filter(function (w) { return !STOP[w] || KEEP[w]; });
    var res = { q: q, intent: null, conf: 0, cols: [], alt: [], hi: hi };
    if (!q) return res;
    // columns named in the question, best first, in the order they were mentioned
    var named = cat.map(function (c) { var n = nameScore(c, qw, cat.df || {}, Math.max(2, Math.round(cat.length * 0.2))); return { c: c, sc: n.sc, pos: n.pos, cover: n.cover, toks: n.toks, phrase: n.phrase }; }).filter(function (x) { return x.sc >= 0.5; });
    var bm0 = RX.by.exec(q), byL = bm0 ? A.words(q.slice(0, bm0.index)).map(stem) : null, byR = bm0 ? A.words(q.slice(bm0.index + bm0[0].length)).map(stem) : null;   // “sales BY type”: the word before “by” is one column, the word after it another
    // when one matched column's words contain another's ("Study Hours" / "Hours"), the longer, fuller match wins
    named = named.filter(function (x) { return !named.some(function (y) { return y !== x && y.sc >= x.sc && y.c.words.length > x.c.words.length && x.c.words.every(function (w) { return y.c.words.indexOf(w) >= 0; }) && y.pos <= x.pos + 3 && !(byL && x.c.words.every(function (w) { return byL.some(function (l) { return l === w || syn(l, w); }); }) && y.c.words.some(function (w) { return x.c.words.indexOf(w) < 0 && byR.some(function (r) { return r === w || syn(r, w); }); })) && !(qw.filter(function (q) { return x.c.words.some(function (w) { return q === w || syn(q, w); }); }).length >= 2); }); });   // “sales by sale type” names both बिक्री and बिक्री प्रकार: the word is said twice, so the short name is kept
    // "number of employees by district": "employees" means the rows, not the column “कर्मचारी_का_नाम” / “Employee_ID”
    var isRowNoun = function (w) { return ROWNOUN.test(w) || /^(आवेदन|आवेदक|मामल|प्रकरण|कर्मचार|व्यक्ति|लाभार्थ|किसान|छात्र)/.test(w); };
    named = named.filter(function (x) { return !(x.toks && x.toks.length && x.toks.every(function (k) { return isRowNoun(qw[k] || ''); }) && /(^|[_\s])(नाम|name|कोड|code|id|संख्या|number|no|क्रमांक)($|[_\s])/i.test(x.c.name)); });
    // “how many trips per day”, “trips by weekday”: “trips” counts the rows, it is not the column trip_distance
    var countW = /\b(how many|number of|count|no\.? of)\b|कितने|संख्या/i.test(q), aggW = /\b(total|sum|average|avg|mean|median|max|maximum|min|minimum|highest|lowest|largest|smallest)\b|कुल|औसत/i.test(q);
    named = named.filter(function (x) { return !(x.toks && x.toks.length && x.cover < 0.99 && x.toks.every(function (k) { return isRowNoun(qw[k] || ''); }) && (countW || !aggW)); });
    named.sort(function (a, b) { return b.sc - a.sc || a.pos - b.pos; });
    // “sales” is the column बिक्री; it must not also name बिक्री प्रकार, which matches only through that one shared word (“sale type” still names it: both words match)
    named = named.filter(function (y) { return !(y.toks && y.toks.length && y.cover < 0.6 && y.c.words.length > 1 && named.some(function (x) { return x !== y && x.cover >= 0.8 && x.cover > y.cover + 0.3 && x.c.words.length <= y.c.words.length && x.toks && x.toks.length && y.toks.every(function (k) { return x.toks.indexOf(k) >= 0; }); })); });
    // two numbers share a word (“total fare amount”: total_amount, fare_amount): the one the question names better wins
    named = named.filter(function (y, yi) { return !named.some(function (x, xi) { return xi < yi && x.phrase && !y.phrase && x.sc >= y.sc && x.c.measure && y.c.measure && (x.toks || []).some(function (k) { return (y.toks || []).indexOf(k) >= 0; }); }); });
    // “total fare by payment type”: “total” asks for a sum; it must not pick total_amount over fare_amount when another number is named by a real word
    var AGGTOK = /^(total|sum|average|avg|mean|median|max|maximum|min|minimum|count|number|overall|net|gross)$/i;
    named = named.filter(function (y) { return !(y.c.measure && y.toks && y.toks.length && y.toks.every(function (k) { return AGGTOK.test(qw[k] || ''); }) && named.some(function (x) { return x !== y && x.c.measure && (x.toks || []).some(function (k) { return !AGGTOK.test(qw[k] || ''); }); })); });
    // “pickup location”: PULocationID names both words, DOLocationID only the shared one — the better-named group column wins
    named = named.filter(function (y) { return !(y.c.cat && y.toks && named.some(function (x) { return x !== y && x.c.cat && x.sc >= y.sc + 0.1 && x.toks.length > y.toks.length && y.toks.every(function (k) { return x.toks.indexOf(k) >= 0; }); })); });
    var hasPair = STL.derive ? STL.derive.pairs(headers, STL.charts.profile(headers, rows, rows.slice(0, 3000).map(function (_, i) { return i; }))) : [], alts = [];
    // "GPA" matches both Pre_ and Post_: unless the question says pre / before, the end of the pair is meant
    hasPair.forEach(function (pr) { var a = named.filter(function (x) { return x.c.i === pr.after; })[0], b = named.filter(function (x) { return x.c.i === pr.before; })[0]; if (a && b && a.sc >= b.sc) { named = named.filter(function (x) { return x !== b; }); alts.push({ col: b.c, word: qw[b.pos] }); } });
    var vals = valueHits(cat, q, qw), adj = adjacentHits(cat, q);
    adj.forEach(function (a) {                                                          // “Pay Level L5 or L6”: the value named right after the column wins, the other values of that column stay as its siblings
      var rest = vals.filter(function (v) { return v.col === a.col && String(v.value).toLowerCase() !== String(a.value).toLowerCase(); });
      vals = vals.filter(function (v) { return v.col !== a.col; }); vals.push(a); rest.forEach(function (v) { vals.push(v); });
    });
    synHits(cat, q, vals).forEach(function (h) { vals.push(h); });
    vals.sort(function (a, b) { return b.len - a.len; });
    var byPos = function (a, b) { return a.pos - b.pos; };
    var cols = named.slice(0, 4).sort(byPos).map(function (x) { return x.c; });
    // a value ("High", "Strict Ban") names its column too
    var vcols = []; vals.forEach(function (v) { if (!vcols.some(function (x) { return x.col === v.col; }) && !vals.some(function (w) { return w !== v && w.len > v.len && w.pos <= v.pos && w.col === v.col; })) vcols.push(v); });
    // “how many are not retired”, “except Jaipur”: a value said after a “not” is a value to leave OUT, never one to count
    var esc0 = function (t) { return String(t).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); };
    vcols.forEach(function (v) { var w = String(v.word || v.value); try { if (new RegExp('(?:\\b(?:not|non|except|excluding|exclude|other\\s+than|apart\\s+from|without|besides|neither)\\s+(?:the\\s+|a\\s+|an\\s+|in\\s+|from\\s+)?(?:\\w+\\s+)?' + esc0(w) + '(?![\\w])|' + esc0(w) + '\\s+(?:ko\\s+)?(?:chhod|chod)\\w*|' + esc0(w) + '\\s+को\\s+छोड़\\w*)', 'i').test(q)) v.neg = true; } catch (e) { /* no negation */ } });
    var negV = vcols.filter(function (v) { return v.neg; });
    res.vals = vcols;
    vcols.forEach(function (v) { var c = cat[v.col]; if (!cols.some(function (x) { return x.i === c.i; })) cols.push(c); });
    res.cols = cols.map(function (c) { return c.name; });
    var H = function (c) { return c.name; }, meas = cols.filter(function (c) { return c.measure; }), nums = cols.filter(function (c) { return c.numeric; }), cats = cols.filter(function (c) { return c.cat; });
    // a column named in the question can be the “by” column even with many values (artist, year, district): text with repeats, or whole numbers like a year
    var byM = /\b(?:by|per|for each|in each|for every|in every|each|across)\s+([\w()%.]+)/i.exec(q) || /([\w()%.]+)[\s-]*wise\b/i.exec(q), byTok = byM ? byM[1].toLowerCase().replace(/[^a-z0-9]/g, '') : '';
    var byCol = byTok.length >= 3 ? cols.filter(function (c) { var nm = c.name.toLowerCase().replace(/[^a-z0-9]/g, ''); return nm === byTok || (byTok.length >= 4 && nm.indexOf(byTok) === 0) || c.words.indexOf(stem(byTok)) >= 0; })[0] : null;       // the column written right after “by” (or before “wise”)
    if (!byCol) { var hb = /([ऀ-ॿ_]+)\s*(?:वार|के अनुसार|के हिसाब से|अनुसार)/.exec(q) || /(?:हर|प्रत्येक)\s+([ऀ-ॿ_]+)/.exec(q); if (hb) { var ht = stem(hb[1].replace(/_/g, ' ').trim().split(/\s+/).pop()); byCol = cols.filter(function (c) { return c.words.indexOf(ht) >= 0; })[0] || null; } }
    var topM = /\b(?:top|bottom|first|best|worst|highest|lowest|biggest|smallest)\s+(\d{1,3})\b|(?:शीर्ष|टॉप|पहले|सबसे ऊपर के)\s*(\d{1,3})/i.exec(q), topN = topM ? +(topM[1] || topM[2]) : 0;
    if (topN) res.topN = topN;
    var gcols = cols.filter(function (c) { return !c.cat && !c.date && c.p && !c.p.unique && !c.p.serial && c.p.distinct >= 2 && ((!c.numeric && c.p.distinct < 0.95 * Math.max(c.p.filled, 1)) || (c.numeric && c.p.allInt && c.p.distinct <= 120)); });
    var valOf = function (c) { var v = vcols.filter(function (x) { return x.col === c.i; })[0]; return v ? v.value : null; };
    res.named = named;
    // one year ("in 2010") filters the year column; a range of years is not understood here, so it is said rather than answered for all years
    var ycol = cat.filter(function (c) { return c.p && c.p.year && c.vals; }), ytok = ycol.length === 1 ? (q.match(/\b(?:18|19|20|21)\d\d\b/g) || []).filter(function (y) { return ycol[0].vals.indexOf(y) >= 0; }) : [];
    if (ytok.length >= 2 || (ytok.length === 1 && /\b(since|after|before|until|till|upto|onwards|between|from)\b|के बाद|से पहले|से लेकर/i.test(q))) return done({ intent: 'none', conf: 0, final: true, say: 'I can answer for one year at a time (for example “in ' + ytok[0] + '”). For a range of years, use Filter on “' + ycol[0].name + '” or ask for the trend over the years.' });
    function done(o) {
      for (var k in o) res[k] = o[k];
      var used = [o.y, o.f, o.x].filter(function (v) { return v != null && v >= 0; }); res.alts = [];
      used.forEach(function (ci) { var me = named.filter(function (x) { return x.c.i === ci; })[0]; if (!me) return;
        named.forEach(function (x) { var sh = x.toks.filter(function (k) { return me.toks.indexOf(k) >= 0; })[0]; if (x !== me && sh !== undefined && used.indexOf(x.c.i) < 0 && !res.alts.some(function (z) { return z.col === x.c; })) res.alts.push({ col: x.c, word: qw[sh] }); });
        alts.forEach(function (al) { if (al.word === qw[me.pos] || true) { if (!res.alts.some(function (z) { return z.col === al.col; })) res.alts.push(al); } }); });
      res.alts = res.alts.map(function (z) { var nm = z.col.name.replace(/_/g, ' '), re = new RegExp('\\b' + (z.word || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\w*', 'i'); return { name: z.col.name, q: z.word && re.test(q) ? q.replace(re, nm) : q + ' ' + nm }; }).slice(0, 3);
      return res;
    }
    // ---- a year said against a date column: "how many joined in 2010 / after 2015 / before 2005 / between 2008 and 2012" (counted over the dates, never read as "how many different dates")
    function isAgg0n() { return RX.agg.test(q) && meas.length > 0; }
    var YR = q.match(/\b(?:19|20)\d\d\b/g), dateCols = cat.filter(function (c) { return c.date; }), yc0 = cols.filter(function (c) { return c.date; })[0] || (dateCols.length === 1 ? dateCols[0] : null);
    if (YR && yc0 && !ycol.length && !RX.by.test(q) && !RX.trend.test(q) && (RX.count.test(q) || countW || (aggW && meas.length && /\b(joined|join|hired|appointed|after|before|since|between|during|in)\b|के बाद|से पहले/i.test(q)))) {
      var y1 = +YR[0], y2 = +YR[YR.length - 1], lo = null, hi = null, lab;
      if (/\bbetween\b|\bfrom\b[^.]*\bto\b|\b(?:19|20)\d\d\s*(?:-|to|and|से)\s*(?:19|20)\d\d\b/i.test(q) && YR.length >= 2) { lo = Math.min(y1, y2); hi = Math.max(y1, y2); lab = 'is in ' + lo + '–' + hi; }
      else if (/\b(?:or|and)\s+(?:later|after|onwards?|above|newer|more\s+recent)\b/i.test(q)) { lo = y1; lab = 'is ' + y1 + ' or later'; }
      else if (/\b(?:or|and)\s+(?:earlier|before|prior|older|below)\b/i.test(q)) { hi = y1; lab = 'is ' + y1 + ' or earlier'; }
      else if (/\b(after|post|beyond|later than)\b|के बाद/i.test(q)) { lo = y1 + 1; lab = 'is after ' + y1; }
      else if (/\b(since|from|onwards?)\b/i.test(q)) { lo = y1; lab = 'is ' + y1 + ' or later'; }
      else if (/\b(before|prior to|earlier than)\b|से पहले/i.test(q)) { hi = y1 - 1; lab = 'is before ' + y1; }
      else if (/\b(till|until|upto|up to|by)\b/i.test(q)) { hi = y1; lab = 'is ' + y1 + ' or earlier'; }
      else { lo = y1; hi = y1; lab = 'is in ' + y1; }
      var fnY = /\b(total|sum)\b|कुल|योग/i.test(q) ? 'sum' : (/median|माध्यिका/i.test(q) ? 'median' : (/\b(average|mean|avg)\b|औसत/i.test(q) ? 'avg' : null)), ycond = { col: yc0.i, op: 'years', value: lo, value2: hi }, others = vcols.filter(function (v) { return v.col !== yc0.i; }).map(function (v) { return { col: v.col, value: v.value }; }), ysay = '“' + yc0.name + '” ' + lab + (others.length ? ' and ' + others.map(function (v) { return '“' + headers[v.col] + '” = “' + v.value + '”'; }).join(' and ') : '');
      if (aggW && meas.length && fnY) return done({ intent: 'agg', y: meas[0].i, fn: fnY, conds: others.concat([ycond]), conf: 0.8, say: 'You want the ' + ({ sum: 'total', avg: 'average', median: 'median' }[fnY]) + ' of “' + meas[0].name + '” where ' + ysay + '.' });
      if (!aggW) return done({ intent: 'count', conds: others.concat([ycond]), conf: 0.85, say: 'You want to count the rows where ' + ysay + '.' });
    }
    if (negV.length && !(RX.count.test(q) && !RX.by.test(q) && !isAgg0n())) return done({ intent: 'none', conf: 0, final: true, say: 'I cannot use “not ' + negV[0].value + '” in this kind of question yet, so I did not answer it (an answer that ignored the “not” would be wrong). Ask for the rows you do want, for example “how many ' + (negV[0].value) + '” and the total, or use Filter.' });
    // ---- quick routes to existing tools
    // ---- how many are empty / missing in a column
    if (RX.missing.test(q) && (RX.count.test(q) || /\bhow many\b/i.test(q)) && cols.length) {
      var mc = (named.slice().sort(function (a, b) { return b.sc - a.sc || a.pos - b.pos; })[0] || { c: cols.slice().sort(byPos)[0] }).c;                  // the column the question names best
      return done({ intent: 'count', conds: [{ col: mc.i, op: 'empty', value: '' }], conf: 0.85, say: 'You want to count the rows where “' + mc.name + '” is empty.' });
    }
    if (RX.words.test(q) && !RX.count.test(q)) return done({ intent: 'tool', tool: 'words', conf: 0.9, say: 'You want to see which words a text column uses.' });
    if (RX.summary.test(q)) return done({ intent: 'tool', tool: 'summary', conf: 0.9, say: 'You want one row for each person or ID.' });
    if (RX.link.test(q) && !RX.merge.test(q)) return done({ intent: 'tool', tool: 'link', conf: 0.9, say: 'You want to bring columns from another file, matched by a shared column.' });
    if (RX.merge.test(q)) return done({ intent: 'tool', tool: 'merge', conf: 0.9, say: 'You want to combine files.' });
    if (RX.smartOut.test(q)) return done({ intent: 'tool', tool: 'outliers', conf: 0.9, say: 'You want to find unusual values.' });
    if (RX.smartFc.test(q)) return done({ intent: 'tool', tool: 'forecast', conf: 0.9, say: 'You want a forecast of the next months.' });
    if (RX.smartCl.test(q)) return done({ intent: 'tool', tool: 'clusters', conf: 0.9, say: 'You want groups of similar rows.' });
    if (RX.smartTag.test(q)) return done({ intent: 'tool', tool: 'tagging', conf: 0.9, say: 'You want to tag comments by topic and feeling.' });
    if (RX.smartFn.test(q)) return done({ intent: 'tool', tool: 'findings', conf: 0.9, say: 'You want the file described in words.' });
    if (RX.dups.test(q)) return done({ intent: 'tool', tool: 'dups', conf: 0.9, say: 'You want to find rows entered twice.' });
    if (RX.clean.test(q) && !cols.length) return done({ intent: 'tool', tool: 'clean', conf: 0.85, say: 'You want to tidy the file.' });
    if (RX.missing.test(q) && /how many|which|where|any|find|check|कितने|कौन/i.test(q) && !RX.why.test(q)) return done({ intent: 'missing', conf: 0.8, say: cols.length ? 'You want to know what is missing in ' + sayList(cols.map(H)) + '.' : 'You want to know what is missing in the file.', f: cols[0] ? cols[0].i : -1 });
    // ---- change (before / after)
    var haveChange = /\bchange/i.test(q) && cols.some(function (c) { return hasPair.some(function (p) { return p.name === c.name; }); });          // the change column is already in the file: it is an ordinary number
    if (RX.change.test(q) && hasPair.length && !haveChange && !(cols.length && cols.every(function (c) { return !hasPair.some(function (p) { return p.before === c.i || p.after === c.i; }); }) && meas.length > 1)) {
      var pr = hasPair[0], why = RX.why.test(q) || /what (affect|drive|decide)/i.test(q);
      return done({ intent: why ? 'why_change' : 'change', pair: pr, conf: 0.85, say: why ? 'You want to know what affects the change from “' + headers[pr.before] + '” to “' + headers[pr.after] + '”.' : 'You want to know how much “' + headers[pr.after] + '” changed from “' + headers[pr.before] + '”.' });
    }
    // ---- rates: "approval rate by district", "percentage of rejected applications in each scheme", "rejection rate in Jaipur"
    var RATE = /\b(rates?|ratio|percentage|percent|pct|proportion|share)\b|%|प्रतिशत|अनुपात|हिस्सा|(^|\s)दर($|\s)/i, grpOk = function (c) { return (c.cat || gcols.indexOf(c) >= 0) && !valOf(c) && !c.date; };
    var isAgg0 = RX.agg.test(q), fn0 = /\b(total|sum)\b|कुल|योग/i.test(q) ? 'sum' : (/median|माध्यिका/i.test(q) ? 'median' : (/\b(average|mean|avg)\b|औसत/i.test(q) ? 'avg' : null));
    var lowQ = /\b(lowest|smallest|least|minimum|worst|bottom|fewest)\b|सबसे कम|न्यूनतम/i.test(q), condSay = function (list) { return list.map(function (v) { return '“' + headers[v.col] + '” = “' + v.value + '”'; }).join(' and '); };
    if (RATE.test(q) && vcols.length && !RX.why.test(q) && !(meas.length && isAgg0)) {
      var OUTN = /status|result|outcome|decision|stage|state|remark|स्थिति|परिणाम|निर्णय|अवस्था/i;
      var oc2 = vcols.filter(function (v) { return v.syn; })[0] || vcols.filter(function (v) { return OUTN.test(headers[v.col]); })[0] || vcols.slice().sort(byPos)[0];
      var rg = (byCol && byCol.i !== oc2.col && grpOk(byCol) ? byCol : null) || cols.filter(function (c) { return c.i !== oc2.col && grpOk(c) && !c.numeric; })[0] || null;
      var rest = vcols.filter(function (v) { return v !== oc2 && (!rg || v.col !== rg.i); }).map(function (v) { return { col: v.col, value: v.value }; }), ocCond = { col: oc2.col, value: oc2.value };
      if (rg) return done({ intent: RX.top.test(q) && !RX.by.test(q) ? 'top' : 'agg_by', y: oc2.col, yCat: ocCond, x: rg.i, fn: 'pct', sort: lowQ ? 'asc' : 'desc', conf: 0.85, say: 'You want the share of rows where “' + headers[oc2.col] + '” is “' + oc2.value + '”, for each “' + rg.name + '”' + (rest.length ? ', only where ' + condSay(rest) : '') + '.' });
      if (!rest.length) return done({ intent: 'count', share: true, conds: [ocCond], conf: 0.85, say: 'You want the share of all rows where “' + headers[oc2.col] + '” is “' + oc2.value + '”.' });
      return done({ intent: 'share', conds: rest.concat([ocCond]), base: rest, y: oc2.col, yCat: ocCond, conf: 0.85, say: 'You want the share of rows where “' + headers[oc2.col] + '” is “' + oc2.value + '”' + (rest.length ? ', among the rows where ' + condSay(rest) : ', among all rows') + '.' });
    }
    // ---- two groupings at once: "status by district", "pivot of district and scheme", "compare male and female applicants in each scheme"
    var multiV = {}; vals.forEach(function (v) { var l = multiV[v.col] = multiV[v.col] || []; if (l.indexOf(v.value) < 0) l.push(v.value); });
    var gvCol = Object.keys(multiV).filter(function (k) { return multiV[k].length >= 2; }).map(Number)[0];
    var PIV = /\bpivot|cross ?-?tab|crosstab|\bstack(ed)?\b|matrix|heat ?map|split (by|into)|broken? down by|break ?-?down|side by side|grouped (bar|column)|100 ?%/i;
    var two = cols.filter(function (c) { return grpOk(c) && (!c.numeric || (!isAgg0 && !meas.length && !RX.top.test(q))); });   // "total tool diversity by use case": a number named with total is the measure
    if (!RX.why.test(q) && !RX.trend.test(q) && (gvCol !== undefined || (two.length >= 2 && (PIV.test(q) || RX.by.test(q))))) {
      var xg = null, gg = null;
      if (gvCol !== undefined) { gg = cat[gvCol]; xg = (byCol && byCol !== gg && grpOk(byCol) ? byCol : null) || two.filter(function (c) { return c !== gg; })[0] || null; }
      else if (/\bpivot|cross/i.test(q) || !byCol || two.indexOf(byCol) < 0) { xg = two[0]; gg = two[1]; }
      else { xg = byCol; gg = two.filter(function (c) { return c !== byCol; })[0]; }
      if (xg && gg) {
        var cm0 = meas[0] && (isAgg0 || RX.top.test(q)) ? meas[0] : null, cfn = cm0 ? (fn0 || STL.charts.fnFor(cm0.p)) : 'count';
        var cx = vcols.filter(function (v) { return v.col !== gg.i && v.col !== xg.i; }).map(function (v) { return { col: v.col, value: v.value }; });
        return done({ intent: 'cross', x: xg.i, g: gg.i, y: cm0 ? cm0.i : -1, fn: cfn, gvals: gvCol !== undefined ? multiV[gvCol] : null, conds: cx, conf: 0.85,
          say: 'You want ' + (cm0 ? 'the ' + ({ sum: 'total', avg: 'average', median: 'median' }[cfn] || 'total') + ' of “' + cm0.name + '”' : 'the number of rows') + ' for each “' + xg.name + '”, split by “' + gg.name + '”' + (gvCol !== undefined ? ' (' + multiV[gvCol].join(', ') + ')' : '') + (cx.length ? ', only where ' + condSay(cx) : '') + '.' });
      }
    }
    // ---- why / what affects
    if (RX.why.test(q) && (cols.filter(function (c) { return c.measure || c.cat; }).length < 2 || !RX.fair.test(q.replace(RX.why, ' ')))) {
      var byName = named.slice().sort(function (a, b) { return a.pos - b.pos; }).map(function (x) { return x.c; }).filter(function (c) { return c.measure || c.cat; });
      var y = byName[0] || cats.filter(function (c) { return valOf(c); })[0] || meas[0] || cols[0] || null;
      if (!y) return done({ intent: 'ask_y', conf: 0.3, say: 'Which column would you like to understand?' });
      if (y.cat && (!y.numeric || (y.p.lowInt && y.vals.length <= 4))) { var vv = pickValue(y, valOf(y)); if (vv) return done({ intent: 'why', y: y.i, yCat: { col: y.i, value: vv }, conf: valOf(y) ? 0.9 : 0.75, say: 'You want to know what goes with how often “' + y.name + '” is “' + vv + '”.' }); return done({ intent: 'pick_value', y: y.i, conf: 0.4, say: 'Which value of “' + y.name + '” do you mean?', choices: y.vals.slice(0, 8) }); }
      return done({ intent: 'why', y: y.i, conf: 0.85, say: 'You want to know what goes with “' + y.name + '”.' });                // (a 1-10 scale is a number, not a category)
    }
    // ---- is a difference real / does X affect Y
    if (RX.fair.test(q) && !RX.top.test(q.replace(/\bhigher|lower|better|worse\b/g, ' ')) ) {
      var fy = null, ff = null, ordered = cols.slice().sort(byPos), onOn = /\b(effect|impact|affect|influence)s?( of)?\b.*\bon\b/i.test(q) || /\b(affect|influence|impact|improve|reduce|increase|raise|lower|change|help|hurt|get|have|make|earn|give|receive|score)s?\b/i.test(q);
      var ymeas = ordered.filter(function (c) { return c.measure; });
      if (valOf(ordered.filter(function (c) { return c.cat; })[0] || {}) !== null && ymeas.length) { fy = ymeas[ymeas.length - 1]; ff = ordered.filter(function (c) { return c.cat && c !== fy; })[0] || null; }
      if (!fy && ymeas.length) fy = onOn || ymeas.length === 1 ? ymeas[ymeas.length - 1] : ymeas[0];
      if (fy) ff = ff || ordered.filter(function (c) { return c !== fy && (c.cat || c.numeric); })[0] || null;
      if (!fy && ordered.length >= 2 && ordered.some(function (c) { return c.cat && (!c.numeric || c.p.lowInt) && !c.vals.every(function (v) { return /^\d+$/.test(v); }); })) {   // a text outcome ("does a ban change burnout")
        var oc = ordered.filter(function (c) { return c.cat && BAD.test((c.vals || []).join(' ').split(' ').filter(function (x) { return BAD.test(x); })[0] || ''); })[0];
        var other = ordered.filter(function (c) { return c !== oc; })[0];
        if (oc && other) { var ov = pickValue(oc, valOf(oc)); return done({ intent: 'fair', y: oc.i, yCat: { col: oc.i, value: ov }, f: other.i, conf: 0.8, say: 'You want to know whether “' + other.name + '” really makes a difference to how often “' + oc.name + '” is “' + ov + '” (compared fairly).' }); }
      }
      // Hindi: “X का Y पर असर” = the effect of X on Y (X is the group, Y the measure)
      var hiP = /(\S.*?)\s+(?:का|की|के)\s+(.+?)\s+पर\s+(?:क्या\s+)?(?:असर|प्रभाव)/.exec(q);
      if (hiP) { var g1 = A.words(hiP[1]).map(stem), g2 = A.words(hiP[2]).map(stem), hit = function (c, g) { return c.words.some(function (w) { return g.indexOf(w) >= 0; }); };
        var ov = function (c, g) { return c.words.filter(function (w) { return g.indexOf(w) >= 0; }).length; }, best = function (list, g) { return list.slice().sort(function (a, b) { return ov(b, g) - ov(a, g); })[0]; };
        var cy = best(cat.filter(function (c) { return hit(c, g2) && !hit(c, g1) && (c.measure || c.numeric); }), g2) || best(cat.filter(function (c) { return hit(c, g2); }), g2), cx = best(cat.filter(function (c) { return hit(c, g1) && c !== cy; }), g1);
        if (cy && cx) { fy = cy; ff = cx; } }
      if (fy && ff) return done({ intent: 'fair', y: fy.i, f: ff.i, conf: 0.85, say: 'You want to know whether “' + ff.name + '” really makes a difference to “' + fy.name + '” (compared fairly).' });
      if (fy) return done({ intent: 'ask_f', y: fy.i, conf: 0.4, say: 'What do you want to compare “' + fy.name + '” across?' });
    }
    // ---- trend
    // “माह के अनुसार कुल बिक्री”, “by <the date column's own name>”: a grouping by a date column is a trend over time
    var dateBy = cat.some(function (c) { if (!c.date) return false; var n = String(c.name).toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[_\s]+/g, '[_\\s]+'); try { return new RegExp('(?:^|[^a-zऀ-ॿ])' + n + '\\s*(?:के\\s+(?:अनुसार|हिसाब\\s+से|आधार\\s+पर)|वार|wise)|(?:^|[^a-zऀ-ॿ])' + n + '\\s+(?:by|wise)\\b|\\b(?:by|per|each|every)\\s+' + n + '(?![a-zऀ-ॿ])', 'i').test(q.toLowerCase()); } catch (e) { return false; } });
    if (RX.trend.test(q) || dateBy || (RX.years.test(q) && cat.some(function (c) { return c.date; }) && !named.some(function (x) { return x.cover >= 0.99 && !x.c.date && /year|वर्ष|साल|session|सत्र/i.test(x.c.name); }) && !(/\b(in|of)\s+each\s+year\b/i.test(q) && cat.some(function (c) { return !c.date && /^(year|वर्ष|साल)/i.test(c.name); })))) {
      var dc = cols.filter(function (c) { return c.date; })[0] || cat.filter(function (c) { return c.date; })[0] || cat.filter(function (c) { return /(^|[_ ])(year|month|date|week|day|period|season|quarter|time)s?($|[_ ])/i.test(c.name); })[0];
      // "वर्ष वार": the time word does not name “सेवा_वर्ष”
      var timeOnly = named.filter(function (x) { return x.toks && x.toks.length && x.toks.every(function (k) { return /^(year|yearly|month|monthly|quarter|वर्ष|साल|माह|महीन|मासिक|वार्षिक|तिमाही)/i.test(qw[k] || ''); }); }).map(function (x) { return x.c; });
      var ym = meas.filter(function (c) { return c !== dc && timeOnly.indexOf(c) < 0; })[0] || null, tg = (byCol && byCol !== dc && grpOk(byCol) ? byCol : null) || cols.filter(function (c) { return c !== dc && grpOk(c) && !c.numeric && c !== ym; })[0] || null;
      if (tg && (valOf(tg) || timeOnly.indexOf(tg) >= 0)) tg = null;
      var tfn = ym ? (fn0 || STL.charts.fnFor(ym.p)) : 'count';
      // "year wise", "वर्ष वार", "वित्तीय वर्ष वार", "quarterly": the step of time
      var grain = /\bhour(ly)?\b|hour of (the )?day|घंटे/i.test(q) ? 'hour' : /weekday|day of (the )?week/i.test(q) ? 'weekday' : /\bdaily\b|per day|by day|each day|every day|day\s*-?\s*wise|by date\b|per date\b|दैनिक|प्रतिदिन|दिनवार|हर दिन/i.test(q) ? 'day' : /financial year|वित्तीय वर्ष|\bfy\b/i.test(q) ? 'fy' : /quarter|तिमाही/i.test(q) ? 'quarter' : /\byear|annual|वर्ष|साल|वार्षिक/i.test(q) && !/month|महीन|माह|मासिक/i.test(q) ? 'year' : undefined;
      if (dc) return done({ intent: 'trend', grain: grain, x: dc.i, y: ym ? ym.i : -1, fn: tfn, g: tg ? tg.i : undefined, conds: vcols.filter(function (v) { return !tg || v.col !== tg.i; }).map(function (v) { return { col: v.col, value: v.value }; }), conf: 0.8,
        say: 'You want to see how ' + (ym ? 'the ' + ({ sum: 'total', avg: 'average', median: 'median' }[tfn] || '') + ' “' + ym.name + '”' : 'the number of rows') + ' moves over “' + dc.name + '”' + (grain ? ' (' + { year: 'year by year', fy: 'financial year by financial year', quarter: 'quarter by quarter', day: 'day by day', hour: 'by hour of the day', weekday: 'by day of the week' }[grain] + ')' : '') + (tg ? ', one line for each “' + tg.name + '”' : '') + (vcols.length ? ', only where ' + condSay(vcols) : '') + '.' });
    }
    // ---- relationship between two numbers
    if (RX.corr.test(q) && nums.length >= 2) return done({ intent: 'corr', x: nums[0].i, y: nums[1].i, conf: 0.8, say: 'You want to see whether “' + nums[0].name + '” and “' + nums[1].name + '” go together.' });
    // ---- "gender split", "split of designation", "breakdown of status": how many rows for each value of that one column
    if (/\b(split|breakdown|break-down|composition|makeup|proportions?|mix)\b|\b(?:distribution)\s+of\b/i.test(q) && !meas.length && !RX.by.test(q) && !byCol) {
      var sc1 = named.slice().sort(function (a, b) { return b.sc - a.sc || a.pos - b.pos; }).map(function (x) { return x.c; }).filter(function (c) { return c.cat || gcols.indexOf(c) >= 0; })[0];
      if (sc1) return done({ intent: 'count_by', x: sc1.i, y: -1, fn: 'count', sort: 'desc', conds: vcols.filter(function (v) { return v.col !== sc1.i; }).map(function (v) { return { col: v.col, value: v.value }; }), conf: 0.8, say: 'You want the number of rows for each “' + sc1.name + '”.' });
    }
    // ---- distribution
    if (RX.dist.test(q) && nums.length) return done({ intent: 'dist', x: nums[0].i, conf: 0.85, say: 'You want to see how “' + nums[0].name + '” is spread.' });
    // ---- how many different … (distinct values of a column)
    var plainMany = RX.count.test(q) && !RX.by.test(q) && !RX.distinct.test(q) && !vcols.length && named.length && !((named[0].toks || []).length && named[0].toks.every(function (k) { return ROWNOUN.test(qw[k] || ""); })) && !/\b(rows?|records?|entries|people|persons|cases|applicants?|bills?|students?)\b|पंक्त|पंक्ति|प्रविष्टि|बिल|रिकॉर्ड/i.test(q) && named.length && (named[0].c.cat || (named[0].c.p && !named[0].c.numeric && !named[0].c.p.unique)) && !/\b(empty|blank|missing)\b|खाली|रिक्त/i.test(q);
    if ((RX.distinct.test(q) && RX.count.test(q)) || plainMany) {
      var dcol = plainMany ? named.slice().sort(function (a, b) { return b.sc - a.sc || a.pos - b.pos; })[0] : named.filter(function (x) { return !valOf(x.c); }).sort(byPos)[0];
      if (!dcol) return done({ intent: 'none', conf: 0, say: 'I could not tell which column to count the different values of. Say its name, for example “how many different ' + (cat[0] ? cat[0].name : 'ID') + '”.' });
      return done({ intent: 'distinct', y: dcol.c.i, conds: vcols.filter(function (v) { return v.col !== dcol.c.i; }).map(function (v) { return { col: v.col, value: v.value }; }), conf: 0.85, say: 'You want to count how many different values “' + dcol.c.name + '” has' + (vcols.length ? ' among the rows where ' + vcols.filter(function (v) { return v.col !== dcol.c.i; }).map(function (v) { return '“' + headers[v.col] + '” = “' + v.value + '”'; }).join(' and ') : '') + '.' });
    }
    // ---- never answer a different question: a number or a word that was not understood stops the answer
    var used = {}; vcols.forEach(function (v) { A.words(v.value).forEach(function (w) { used[w] = 1; }); if (v.word) used[v.word] = used[stem(v.word)] = 1; }); if (topN) used[String(topN)] = 1; cols.forEach(function (c) { A.words(c.name).forEach(function (w) { used[w] = 1; }); });
    var lost = A.words(q).filter(function (w) { return /^\d+$/.test(w) && !used[w]; });
    if (lost.length && (RX.count.test(q) || RX.agg.test(q)) && !/\b(top|bottom|first|last|next|previous|past|worst|best)\b/i.test(q)) {
      var homes = cat.filter(function (c) { return c.vals && c.vals.some(function (v) { return String(v).trim() === lost[0]; }); }).slice(0, 4);
      return done({ intent: 'none', conf: 0, say: 'I could not tell which column “' + lost[0] + '” belongs to, so I did not count anything.' + (homes.length ? ' Put the column name before it' : ''), examples: homes.map(function (c) { return 'How many rows have ' + c.name.replace(/_/g, ' ') + ' ' + lost[0] + '?'; }) });
    }
    // ---- counts
    if (RX.count.test(q)) {
      var cover = function (c) { var n = named.filter(function (x) { return x.c === c; })[0]; return n ? n.cover : 0; };
      var gb = cats.filter(function (c) { return !valOf(c); }).sort(function (a, b) { return cover(b) - cover(a); })[0] || gcols[0], fv = vcols, cm = RX.contain.exec(q), wcond = null;
      var same = /\b(equal|equals|same|identical|match)\b|बराबर|समान|एक जैसे/i.test(q), mm = named.filter(function (x) { return x.c.measure || x.c.numeric; }).sort(function (a, b) { return b.sc - a.sc || a.pos - b.pos; }).slice(0, 2).sort(byPos);
      if (same && mm.length === 2 && !fv.length) {                                                // “in how many rows is the maximum price equal to the minimum price”
        used[mm[0].c.name.toLowerCase()] = 1;
        return done({ intent: 'count', conds: [{ col: mm[0].c.i, op: 'eqcol', col2: mm[1].c.i, value: '' }], conf: 0.8, say: 'You want to count the rows where “' + mm[0].c.name + '” equals “' + mm[1].c.name + '”.' });
      }
      if (cm && !/^(the|a|an|word|words|all|any)$/i.test(cm[2])) {                                  // "how many rows contain happy": the text column holds this word
        var isTxt = function (c) { return !c.cat && !c.numeric && !c.date && !c.p.serial && !c.p.unique && c.avgLen >= 12; }, tcol = cols.filter(isTxt)[0] || cat.filter(isTxt).sort(function (a, b) { return b.avgLen - a.avgLen; })[0] || cat.filter(function (c) { return !c.cat && !c.numeric && !c.date && /text|comment|remark|description|feedback|complaint|message|note|review|reason/i.test(c.name); })[0] || cat.filter(function (c) { return !c.catOk && !c.numeric && !c.date; }).sort(function (a, b) { return b.p.distinct - a.p.distinct; })[0];
        if (tcol) { wcond = { col: tcol.i, value: cm[2].toLowerCase(), op: 'word' }; used[cm[2].toLowerCase()] = 1; }
      }

      if (RX.by.test(q) && gb) return done({ intent: 'count_by', x: gb.i, conf: 0.85, say: 'You want to count rows for each “' + gb.name + '”.' });
      var GEN = /^(row|record|entry|entrie|people|person|case|applic|applicant|application|total|number|count|file|data|line|item|there|exist|exists|tabl|sheet|column|one|everyone|everybody|customer|client|member|student|employee|worker)\w*$/;
      var GENH = /^(पंक्त|पंक्ति|रिकॉर्ड|रिकार्ड|प्रविष्टि|एंट्री|लोग|व्यक्ति|आवेदन|मामल|प्रकरण|संख्य|कुल)/;
      var left = A.words(q).map(stem).filter(function (w) { return !STOP[w] && !GEN.test(w) && !GENH.test(w) && !/^\d+$/.test(w) && !used[w] && !named.some(function (x) { return x.c.words.indexOf(w) >= 0; }) && !/^(count|different|distinct|unique)$/.test(w) && !isRowNoun(w); });
      if (!fv.length && !wcond && left.length) return done({ intent: 'none', conf: 0, say: 'I could not match “' + left.slice(0, 3).join(' ') + '” to a column or a value of this file, so I did not count anything.' });
      // several values of ONE column in a sentence: “L5 or L6”, “Jaipur and Kota” (any of them), “neither retired nor suspended” (none of them)
      var cc = [], parts = [], joined = /\b(or|and|aur|ya|nor)\b|[,&\/]/i.test(q), none = /\bneither\b/i.test(q);
      fv.forEach(function (v) {
        var sib = []; vals.forEach(function (w) { if (w.col === v.col && String(w.value).toLowerCase() !== String(v.value).toLowerCase() && !sib.some(function (x) { return String(x).toLowerCase() === String(w.value).toLowerCase(); }) && !vals.some(function (z) { return z !== w && z.col === w.col && String(z.value).length > String(w.value).length && String(z.value).toLowerCase().indexOf(String(w.value).toLowerCase()) >= 0; })) sib.push(w.value); });
        var hdr = '“' + headers[v.col] + '”';
        if (joined && sib.length && !v.neg && !none) { cc.push({ col: v.col, op: 'in', values: [v.value].concat(sib) }); parts.push(hdr + ' is “' + [v.value].concat(sib).join('” or “') + '”'); }
        else if (none && sib.length) { [v.value].concat(sib).forEach(function (x) { cc.push({ col: v.col, op: 'neq', value: x }); parts.push(hdr + ' ≠ “' + x + '”'); }); }
        else { cc.push(v.neg ? { col: v.col, op: 'neq', value: v.value } : { col: v.col, value: v.value }); parts.push(hdr + ' ' + (v.neg ? '≠' : '=') + ' “' + v.value + '”'); }
      });
      if (wcond) { cc.push(wcond); parts.push('“' + headers[wcond.col] + '” contains the word “' + wcond.value + '”'); }
      return done({ intent: 'count', conds: cc, conf: 0.85, say: parts.length ? 'You want to count the rows where ' + parts.join(' and ') + '.' : 'You want to count the rows.' });
    }
    // ---- "category wise applications", "applications by district": rows for each group, when no number is named
    if (RX.by.test(q) && !RX.agg.test(q) && !meas.length && !(RX.top.test(q) && nums.length)) {
      var gb2 = (byCol && grpOk(byCol) ? byCol : null) || cols.filter(function (c) { return grpOk(c) && !c.numeric; })[0] || cols.filter(grpOk)[0];
      if (gb2) return done({ intent: RX.top.test(q) ? 'top' : 'count_by', x: gb2.i, y: -1, fn: 'count', sort: lowQ ? 'asc' : 'desc', conds: vcols.filter(function (v) { return v.col !== gb2.i; }).map(function (v) { return { col: v.col, value: v.value }; }), conf: 0.75, say: 'You want to count rows for each “' + gb2.name + '”' + (vcols.length ? ', only where ' + condSay(vcols.filter(function (v) { return v.col !== gb2.i; })) : '') + '.' });
    }
    // ---- highest / lowest
    var g0 = function (oc) { return cats.filter(function (c) { return c !== oc && !valOf(c) && !c.numeric; })[0] || cat.filter(function (c) { return c.cat && !c.numeric && c !== oc && c.vals.length <= 12; })[0]; };
    // “which crop …”: the column whose name the question says best (Crop) comes before one that only shares a word (Crop_Year), and a year column is a group only when nothing else is named
    var gPref = function (m0) {
      var cv = function (c) { var n = named.filter(function (x) { return x.c === c; })[0]; return n ? n.cover : 0; };
      return cols.filter(function (c) { return c !== m0 && !c.p.year && !c.measure && !valOf(c) && (c.cat || gcols.indexOf(c) >= 0) && cv(c) > 0; }).sort(function (a, b) { return cv(b) - cv(a); })[0] || null;
    };
    // "what is the highest basic pay", "lowest salary in Jaipur", "who has the maximum pay": the biggest / smallest value of ONE number (not the group with the biggest total)
    var MX = /\b(highest|maximum|max|largest|biggest|greatest|top)\b|अधिकतम/i.test(q), MN = /\b(lowest|minimum|min|smallest|least)\b|न्यूनतम/i.test(q);
    if ((MX !== MN) && meas.length && !topN && !RX.by.test(q) && !byCol && !/\b(which|each|every|per|wise|average|total|sum|how many|count|number of)\b|हर |प्रत्येक|कौन सा|कौन सी|कितने/i.test(q) && !cols.some(function (c) { return c.cat && !c.numeric && !valOf(c); })) {
      var mx = meas[0], mxc = vcols.filter(function (v) { return v.col !== mx.i; }).map(function (v) { return { col: v.col, value: v.value }; });
      return done({ intent: 'agg', y: mx.i, fn: MX ? 'max' : 'min', conds: mxc, conf: 0.85, say: 'You want the ' + (MX ? 'highest' : 'lowest') + ' value of “' + mx.name + '”' + (mxc.length ? ' for the rows where ' + condSay(mxc) : '') + '.' + (/\bwho\b|कौन/i.test(q) ? ' This gives the value only; to see the person, filter the rows on it.' : '') });
    }
    var isTop = RX.top.test(q), isAgg = RX.agg.test(q), fn = /\b(total|sum)\b|कुल|योग/i.test(q) ? 'sum' : (/median|माध्यिका/i.test(q) ? 'median' : 'avg');
    if (isTop || isAgg) {
      var m = meas[0] || nums.filter(function (c) { return !c.cat && !c.p.year; })[0] || nums.filter(function (c) { return !c.p.year; })[0] || null, g = (byCol && byCol !== m && (byCol.cat || gcols.indexOf(byCol) >= 0) ? byCol : null) || gPref(m) || cats.filter(function (c) { return c !== m && !valOf(c); })[0] || gcols.filter(function (c) { return c !== m; })[0] || null;
      var oc = cats.filter(function (c) { return !c.numeric && c.vals && c.vals.some(function (v) { return BAD.test(v); }); })[0];
      if (!m && oc && g0(oc)) { var ov = pickValue(oc, valOf(oc)); return done({ intent: isTop ? 'top' : 'agg_by', y: oc.i, yCat: { col: oc.i, value: ov }, x: g0(oc).i, fn: 'pct', sort: /\b(lowest|smallest|least|minimum)\b/i.test(q) ? 'asc' : 'desc', conf: 0.75, say: 'You want to see how often “' + oc.name + '” is “' + ov + '” for each “' + g0(oc).name + '”.' }); }
      // "कुल कितने कर्मचारी हैं": the row noun is not a column to group by ("कर्मचारी_का_नाम")
      if (!m && !isTop && !topN && !RX.by.test(q) && !byCol && qw.some(function (w) { return ROWNOUN.test(w) || /^(आवेदन|आवेदक|पंक्त|पंक्ति|मामल|प्रकरण|कर्मचार|व्यक्ति|लाभार्थ|किसान|छात्र)/.test(w); })) return done({ intent: 'count', conds: vcols.map(function (v) { return { col: v.col, value: v.value }; }), conf: 0.8, say: vcols.length ? 'You want to count the rows where ' + condSay(vcols) + '.' : 'You want to count the rows.' });
      if (!m && g && (topN || RX.count.test(q) || qw.some(function (w) { return ROWNOUN.test(w) || /^(आवेदन|आवेदक|पंक्त|पंक्ति|मामल|प्रकरण|कर्मचार|व्यक्ति|लाभार्थ|किसान|छात्र)/.test(w); }))) return done({ intent: 'top', x: g.i, y: -1, fn: 'count', sort: lowQ ? 'asc' : 'desc', conf: 0.75, say: 'You want the ' + (topN ? topN + ' ' : '') + '“' + g.name + '” with the ' + (lowQ ? 'fewest' : 'most') + ' rows' + (vcols.filter(function (v) { return v.col !== g.i; }).length ? ', only where ' + condSay(vcols.filter(function (v) { return v.col !== g.i; })) : '') + '.' });
      var rowsAsked = qw.some(function (w) { return ROWNOUN.test(w) || /^(आवेदन|आवेदक|पंक्त|पंक्ति|मामल|प्रकरण|कर्मचार|व्यक्ति|लाभार्थ|किसान|छात्र)/.test(w); });
      if (!m && !isTop && rowsAsked) return done({ intent: 'count', conds: vcols.map(function (v) { return { col: v.col, value: v.value }; }), conf: 0.8, say: vcols.length ? 'You want to count the rows where ' + condSay(vcols) + '.' : 'You want to count the rows.' });   // "कुल कितने आवेदन हैं", "total applications"
      if (!m) { var anyM = cat.filter(function (c) { return c.measure; }); return done({ intent: 'ask_y', conf: 0.3, say: 'Which number do you mean?', choices: anyM.slice(0, 6).map(function (c) { return c.name; }) }); }
      if (g && (RX.by.test(q) || isTop)) { var low = /\b(lowest|smallest|least|worst|minimum|bottom)\b|सबसे कम|न्यूनतम/i.test(q), fnX = /\b(maximum|max)\b|अधिकतम/i.test(q) ? 'max' : /\b(minimum|min)\b|न्यूनतम/i.test(q) ? 'min' : null, fnG = fnX || (m.p && STL.charts.avgy(m.p) ? 'avg' : (isAgg ? fn : STL.charts.fnFor(m.p))); return done({ intent: isTop ? 'top' : 'agg_by', y: m.i, x: g.i, fn: fnG, sort: low ? 'asc' : 'desc', conf: 0.85, say: (isTop ? (low ? 'You want to see which “' + g.name + '” has the lowest ' : 'You want to see which “' + g.name + '” has the highest ') : 'You want the ' + (fnG === 'sum' ? 'total ' : (fnG === 'median' ? 'median ' : 'average ')) + 'of ') + '“' + m.name + '”' + (isTop ? '.' : ' for each “' + g.name + '”.') }); }
      return done({ intent: 'agg', y: m.i, fn: isAgg ? fn : 'avg', conds: vcols.filter(function (v) { return v.col !== m.i; }).map(function (v) { return { col: v.col, value: v.value }; }), conf: 0.85, say: 'You want the ' + (fn === 'sum' ? 'total' : (fn === 'median' ? 'median' : 'average')) + ' of “' + m.name + '”' + (vcols.length ? ' for the rows where ' + vcols.map(function (v) { return '“' + headers[v.col] + '” = “' + v.value + '”'; }).join(' and ') : '') + '.' });
    }
    // "how much money did the Jaipur store make", "what did Pali spend on rice", "Jaipur sales": a number is named, values of the file are named and there is no “by”: that number, for those rows
    var howMuch = /\bhow much\b|\bkitn[aie]\b|कितना|कितनी/i.test(q);
    if (meas.length && !RX.by.test(q) && !topN && !byCol && (vcols.length || howMuch)) {
      var mA = meas[0], fnQ = mA.p && STL.charts.avgy(mA.p) ? 'avg' : STL.charts.fnFor(mA.p), cq = vcols.filter(function (v) { return v.col !== mA.i; });
      return done({ intent: 'agg', y: mA.i, fn: fnQ, conds: cq.map(function (v) { return { col: v.col, value: v.value }; }), conf: 0.8, say: 'You want the ' + (fnQ === 'sum' ? 'total' : 'average') + ' of “' + mA.name + '”' + (cq.length ? ' for the rows where ' + cq.map(function (v) { return '“' + headers[v.col] + '” = “' + v.value + '”'; }).join(' and ') : '') + '.' });
    }
    // ---- only column names, no verb: best guess = how it differs by group
    if (cols.length === 1 && cols[0].measure) return done({ intent: 'dist', x: cols[0].i, conf: 0.5, say: 'I think you want to see “' + cols[0].name + '”.' });
    if (cols.length >= 2) { var mm = meas[0], gg = (byCol && byCol !== mm && byCol.cat ? byCol : null) || cols.filter(function (c) { return c !== mm && c.cat && !valOf(c); })[0] || cols.filter(function (c) { return c !== mm && c.cat; })[0], cvF = gg ? vcols.filter(function (v) { return v.col !== gg.i && (!mm || v.col !== mm.i); }) : []; if (mm && gg) { var cvr = function (c) { var n = named.filter(function (x) { return x.c === c; })[0]; return n ? n.sc : 0; }, sure = RX.by.test(q) && cvr(mm) >= 0.6 && cvr(gg) >= 0.6;   // "area by season": both columns named in full and a "by"
      return done({ intent: 'agg_by', y: mm.i, x: gg.i, fn: STL.charts.fnFor(mm.p), sort: 'desc', conds: cvF.map(function (v) { return { col: v.col, value: v.value }; }), conf: sure || cvF.length ? 0.7 : 0.5, say: (sure ? 'You want ' : 'I think you want ') + '“' + mm.name + '” for each “' + gg.name + '”' + (cvF.length ? ', only where ' + condSay(cvF) : '') + '.' }); } }
    // "जोधपुर में स्वीकृत आवेदन", "approved applications in jodhpur": values of the file and a word for the rows = how many
    if (vcols.length && !meas.length && qw.some(function (w) { return ROWNOUN.test(w) || /^(आवेदन|आवेदक|मामल|प्रकरण|कर्मचार|व्यक्ति|लाभार्थ|किसान|छात्र)/.test(w); })) return done({ intent: 'count', conds: vcols.map(function (v) { return { col: v.col, value: v.value }; }), conf: 0.8, say: 'You want to count the rows where ' + condSay(vcols) + '.' });
    return done({ intent: 'none', conf: 0, say: 'I could not match your words to this file.' });
  };

  // a few questions this file can answer, to start from
  A.examples = function (headers, rows, cat) {
    cat = cat || A.catalog(headers, rows); var out = [], C = STL.charts, nm = function (c) { return c.name.replace(/_/g, ' '); };
    var meas = cat.filter(function (c) { return c.measure; }); meas = C.rankMeasures(meas.map(function (c) { return Object.assign({}, c.p, { c: c }); })).map(function (p) { return p.c; });
    var cats = cat.filter(function (c) { return c.cat && !c.numeric && c.vals.length <= 12; });
    var oc = cat.filter(function (c) { return c.cat && c.vals.length <= 6 && c.vals.some(function (v) { return BAD.test(v) && !/^\d+$/.test(v); }); }), OR = STL.drivers && STL.drivers.NAME_OUTCOMECAT, outc = oc.filter(function (c) { return OR && OR.test(c.name); })[0] || oc[0];
    if (meas[0]) out.push('What affects ' + nm(meas[0]) + '?');
    if (outc) out.push('What affects ' + nm(outc) + ' ' + outc.vals.filter(function (v) { return BAD.test(v) && !/^\d+$/.test(v); })[0] + '?');
    if (meas[0] && cats[0]) out.push('Does ' + nm(cats[0]) + ' change ' + nm(meas[0]) + '?');
    if (meas[0] && cats[0]) out.push('Average ' + nm(meas[0]) + ' by ' + nm(cats[0]));
    if (cats[0] && cats[0].vals[0]) out.push('How many rows have ' + nm(cats[0]) + ' ' + cats[0].vals[0] + '?');
    return out.slice(0, 5);
  };
})(typeof window !== 'undefined' ? window : globalThis);

// =====================================================================
//  The screen
// =====================================================================
(function (root) {
  'use strict';
  var STL = root.STL, A = STL.ask;
  if (!root.document || !STL.ui) return;
  var U = STL.ui, T = U.T, esc = U.esc, fmt = U.fmt;
  function $(id) { return document.getElementById(id); }
  var S = null;

  STL.openAsk = function (preset) {
    if (!U.hasData() && !(root.BIG && BIG.active)) { toast(T('Open a file first', 'पहले फ़ाइल खोलें'), 'info'); return; }
    var big = !!(root.BIG && BIG.active), H = big ? BIG.headers : headers, R = big ? (STL.bigCharts && STL.bigCharts.sample ? STL.bigCharts.sample.rows : []) : rawData;
    var go = function () {
      if (big) R = STL.bigCharts.sample.rows;                                                              // the sample is read only after it has been loaded
      var cat = A.catalog(H, R), fin = function () { S = { H: H, R: R, big: big, cat: cat, q: preset || '', res: null }; S.ex = A.examples(H, R, S.cat); draw(); if (S.q) run(S.q); };
      if (!big) { fin(); return; }
      var ids = cat.filter(function (c) { return c.catOk && c.p.distinct >= 2; }).map(function (c) { return c.i; }).slice(0, 60);
      STL.bigCharts.values(ids, 1501).then(function (V) { A.refine(cat, V, BIG.total); fin(); }).catch(fin);
    };
    if (big && STL.bigCharts && STL.bigCharts.sample.ds !== BIG.ds) STL.bigCharts.loadSample().then(go).catch(function (e) { toast(e.message, 'error'); }); else go();
  };
  function draw() {
    var html = '<div class="prj-h"><b>💬 ' + T('Ask in your own words', 'अपने शब्दों में पूछें') + '</b><button id="akX" aria-label="close">×</button></div>' +
      '<div class="big-note">' + T('Type a question about your data, like you would ask a person. Nothing leaves your computer.', 'अपने डेटा के बारे में ऐसे प्रश्न लिखें जैसे किसी व्यक्ति से पूछते हैं। कुछ भी आपके कंप्यूटर से बाहर नहीं जाता।') + '</div>' +
      '<div class="prj-row" style="gap:8px"><input id="akQ" class="big-input" style="flex:1;font-size:16px;padding:10px" placeholder="' + esc(T('For example: What affects burnout?', 'उदाहरण: बर्नआउट को क्या प्रभावित करता है?')) + '" value="' + esc(S.q) + '"><button class="tb-btn primary" id="akGo">' + T('Ask', 'पूछें') + '</button></div>' +
      '<div class="prj-sub">' + T('Try one of these', 'इनमें से कोई आज़माएँ') + '</div><div class="prj-row" style="flex-wrap:wrap;gap:6px">' + S.ex.map(function (e, i) { return '<button class="tb-btn" data-ex="' + i + '">' + esc(e) + '</button>'; }).join('') + '</div>' +
      '<div id="akOut" style="margin-top:12px"></div>';
    var o = U.overlay('askDialog', html, true); o.querySelector('.stl-box').classList.add('fr-box');
    $('akX').onclick = function () { o.remove(); }; $('akGo').onclick = function () { run($('akQ').value); };
    $('akQ').onkeydown = function (e) { if (e.key === 'Enter') run($('akQ').value); }; setTimeout(function () { var i = $('akQ'); if (i) i.focus(); }, 50);
    o.querySelectorAll('[data-ex]').forEach(function (b) { b.onclick = function () { $('akQ').value = S.ex[+b.dataset.ex]; run(S.ex[+b.dataset.ex]); }; });
  }
  function colName(i) { return S.H[i]; }
  // an average of a column of codes (label 0-5, status 1-4) means little: say so
  function codeNote(i) { var c = S.cat && S.cat[i]; return c && c.p && c.p.lowInt ? T('(“' + colName(i) + '” looks like a code with a few values, so an average means little; ask “how often …” instead.) ', '(“' + colName(i) + '” कुछ मानों वाला कोड लगता है, इसलिए औसत का अर्थ कम है; “कितनी बार …” पूछें।) ') : ''; }
  function nums(col) { var C = STL.charts, out = []; S.R.forEach(function (r) { var x = C.num(r[col]); if (x !== null) out.push(x); }); return out; }
  function rowsWhere(conds) {
    return S.R.filter(function (r) { return (conds || []).every(function (c) {
      var v = String(r[c.col] == null ? '' : r[c.col]); if (c.op === 'eqcol') { var a1 = STL.charts.num(r[c.col]), b1 = STL.charts.num(r[c.col2]); return a1 !== null && b1 !== null && a1 === b1; } if (c.op === 'empty') return v.trim() === ''; if (c.op === 'word') return v.toLowerCase().replace(/[^a-z0-9ऀ-ॿ']+/g, ' ').split(' ').indexOf(c.value) >= 0; if (c.op === 'contains') return v.toLowerCase().indexOf(c.value) >= 0; return v.trim() === c.value;
    }); });
  }
  function mean(a) { return a.length ? a.reduce(function (x, y) { return x + y; }, 0) / a.length : null; }
  function f2(x) { return STL.charts.indian(Math.round(x * 100) / 100, Math.abs(x) < 100 ? 2 : 0); }

  function run(q) {
    S.q = q; var out = $('akOut'); if (!out) return; var res = A.parse(q, S.H, S.R, S.cat); S.res = res;
    if (!q.trim()) { out.innerHTML = ''; return; }
    var say = res.say ? esc(res.hi ? T(res.say, res.say) : T(res.say, hiSay(res))) : '';
    var body = '', btns = '';
    var open = function (label, fn) { btns += '<button class="tb-btn primary" data-act="' + (acts.push(fn) - 1) + '">' + esc(label) + '</button>'; }, acts = S.acts = [];
    var C = STL.charts, I = res;
    try {
      if (I.intent === 'why') open(T('Show me', 'दिखाएँ'), function () { close(); STL.openDrivers({ y: I.y, yCat: I.yCat || null }); });
      else if (I.intent === 'fair') open(T('Show me', 'दिखाएँ'), function () { close(); STL.openFair({ y: I.y, f: I.f, yCat: I.yCat || undefined }); });
      else if (I.intent === 'why_change') {
        open(T('Add the change and explain it', 'बदलाव जोड़ें और समझाएँ'), function () { close(); STL.addColumn({ a: I.pair.after, op: 'minus', b: I.pair.before, name: I.pair.name }, function (ni) { STL.openDrivers({ y: ni }); }); });
      } else if (I.intent === 'change') {
        var pr = I.pair, d = []; S.R.forEach(function (r) { var a = C.num(r[pr.after]), b = C.num(r[pr.before]); if (a !== null && b !== null) d.push(a - b); });
        if (d.length && !S.big) body = '<div class="fr-verdict" style="border-color:#14a38b"><b>' + esc(T('On average ' + colName(pr.after) + ' is ' + f2(Math.abs(mean(d))) + (mean(d) >= 0 ? ' higher' : ' lower') + ' than ' + colName(pr.before) + '. ', 'औसतन ' + colName(pr.after) + ', ' + colName(pr.before) + ' से ' + f2(Math.abs(mean(d))) + (mean(d) >= 0 ? ' अधिक' : ' कम') + ' है। ')) + fmt(Math.round(d.filter(function (x) { return x > 0; }).length / d.length * 1000) / 10) + esc(T('% of rows went up.', '% पंक्तियों में बढ़ोतरी हुई।')) + '</b></div>';
        open(T('Add the change as a column', 'बदलाव को कॉलम बनाएँ'), function () { close(); STL.addColumn({ a: pr.after, op: 'minus', b: pr.before, name: pr.name }, function (ni) { STL.openDrivers({ y: ni }); }); });
      } else if ((I.intent === 'agg' || I.intent === 'count' || I.intent === 'distinct') && S.big) {
        var conds = (I.conds || []).filter(function (c) { return c.col !== I.y; }); out.innerHTML = '<div class="big-note" style="border-color:#6d5bd0"><b>' + T('I understood: ', 'मैं यह समझा: ') + '</b>' + esc(res.say) + '</div><div class="big-note">' + T('Counting every row…', 'हर पंक्ति गिनी जा रही है…') + '</div>';
        STL.bigCharts.scalar(I.intent === 'count' ? -1 : I.y, I.intent === 'count' ? 'count' : (I.intent === 'distinct' ? 'distinct' : I.fn), conds).then(function (r) {
          var txt = I.intent === 'distinct' ? fmt(r.value) + T(' different values of ', ' अलग-अलग मान: ') + colName(I.y) + '<p>' + esc(T('counted over ' + fmt(r.n) + ' filled rows, every row of the file', fmt(r.n) + ' भरी पंक्तियों में, फ़ाइल की हर पंक्ति')) + '</p>' : I.intent === 'count' ? fmt(r.n) + T(' of ' + fmt(r.total) + ' rows', ' / ' + fmt(r.total) + ' पंक्तियाँ') + (r.total ? ' (' + (r.n / r.total < 0.01 ? Math.round(r.n / r.total * 10000) / 100 : Math.round(r.n / r.total * 1000) / 10) + '%)' : '') : (I.fn === 'sum' ? T('Total ', 'कुल ') : (I.fn === 'median' ? T('Median ', 'माध्यिका ') : T('Average ', 'औसत '))) + colName(I.y) + ': ' + (r.value === null ? '–' : f2(r.value)) + '<p>' + esc(codeNote(I.y) + T('from ' + fmt(r.n) + ' rows, every row of the file counted', fmt(r.n) + ' पंक्तियों से, फ़ाइल की हर पंक्ति गिनी गई')) + '</p>';
          if ($('akOut') && S.q === q) $('akOut').innerHTML = '<div class="big-note" style="border-color:#6d5bd0"><b>' + T('I understood: ', 'मैं यह समझा: ') + '</b>' + esc(res.say) + '</div><div class="fr-verdict" style="border-color:#14a38b"><b>' + txt + '</b></div>';
        }).catch(function (e) { if ($('akOut')) $('akOut').innerHTML += '<div class="big-err">' + esc(e.message) + '</div>'; });
        return;
      } else if (I.intent === 'agg' && !S.big) {
        var rows = rowsWhere(I.conds), v = []; rows.forEach(function (r) { var x = C.num(r[I.y]); if (x !== null) v.push(x); }); var val = I.fn === 'sum' ? v.reduce(function (a, b) { return a + b; }, 0) : (I.fn === 'median' ? (v.sort(function (a, b) { return a - b; }), v.length ? (v[(v.length - 1) >> 1] + v[v.length >> 1]) / 2 : null) : mean(v));
        body = '<div class="fr-verdict" style="border-color:#14a38b"><b>' + esc((I.fn === 'sum' ? T('Total ', 'कुल ') : (I.fn === 'median' ? T('Median ', 'माध्यिका ') : T('Average ', 'औसत '))) + colName(I.y) + ': ') + (val === null ? '–' : f2(val)) + '</b><p>' + esc(T('from ' + fmt(v.length) + ' rows', fmt(v.length) + ' पंक्तियों से')) + '</p></div>';
        open(T('Show it by group', 'समूह के अनुसार दिखाएँ'), function () { close(); var g = S.cat.filter(function (c) { return c.cat && !c.numeric && c.i !== I.y; })[0]; STL.openChartStudio(g ? { type: 'column', spec: { x: g.i, ys: [{ col: I.y, fn: I.fn }], sort: 'desc' } } : undefined); });
      } else if (I.intent === 'distinct' && !S.big) {
        var seenD = {}, nD = 0, filled = 0; rowsWhere(I.conds).forEach(function (r) { var v = String(r[I.y] == null ? '' : r[I.y]).trim(); if (v === '') return; filled++; if (!seenD[v]) { seenD[v] = 1; nD++; } });
        body = '<div class="fr-verdict" style="border-color:#14a38b"><b>' + fmt(nD) + esc(T(' different values of ', ' अलग-अलग मान: ') + colName(I.y)) + '</b><p>' + esc(T('counted over ' + fmt(filled) + ' filled rows', fmt(filled) + ' भरी पंक्तियों में')) + '</p></div>';
      } else if (I.intent === 'count' && !S.big) {
        var n = rowsWhere(I.conds).length; body = '<div class="fr-verdict" style="border-color:#14a38b"><b>' + fmt(n) + esc(T(' of ' + fmt(S.R.length) + ' rows', ' / ' + fmt(S.R.length) + ' पंक्तियाँ')) + (S.R.length ? ' (' + (Math.round(n / S.R.length * 1000) / 10) + '%)' : '') + '</b></div>';
      } else if (I.intent === 'count_by' || I.intent === 'agg_by' || I.intent === 'top') {
        var spec = I.intent === 'count_by' ? { x: I.x, ys: [{ col: -1, fn: 'count' }], sort: 'desc' } : { x: I.x, ys: [I.yCat ? { col: I.y, fn: 'pct', op: '=', value: I.yCat.value } : { col: I.y, fn: I.fn }], sort: I.sort === 'asc' ? 'asc' : 'desc', topN: I.intent === 'top' ? 12 : 0, minRows: I.fn === 'avg' || I.yCat ? 20 : 0 };
        open(T('Show me', 'दिखाएँ'), function () { close(); STL.openChartStudio({ type: I.intent === 'count_by' ? 'bar' : 'column', spec: spec }); });
      } else if (I.intent === 'trend') open(T('Show me', 'दिखाएँ'), function () { close(); STL.openChartStudio({ type: 'line', spec: { x: I.x, ys: [{ col: I.y, fn: I.fn }], time: S.cat[I.x].date ? 'month' : undefined, sort: 'label' } }); });
      else if (I.intent === 'corr') open(T('Show me', 'दिखाएँ'), function () { close(); STL.openChartStudio({ type: 'scatter', spec: { xnum: I.x, ynum: I.y, trend: true } }); });
      else if (I.intent === 'dist') open(T('Show me', 'दिखाएँ'), function () { close(); STL.openChartStudio({ type: 'histogram', spec: { xnum: I.x } }); });
      else if (I.intent === 'tool') open(T('Open it', 'खोलें'), function () { close(); ({ merge: STL.openMerge, dups: (S.big && STL.openRepeats ? STL.openRepeats : STL.openDuplicates), clean: STL.openFixer, link: STL.openLink, summary: STL.openSummary, words: STL.openWords, outliers: STL.openOutliers, forecast: STL.openForecast, clusters: STL.openClusters, findings: STL.openFindings, tagging: STL.openTagging }[I.tool] || function () {})(); });
      else if (I.intent === 'missing') open(T('Show the checks', 'जाँच दिखाएँ'), function () { close(); STL.openDrivers({}); });
      else if (I.intent === 'pick_value') (I.choices || []).forEach(function (v) { open(v, function () { run(q + ' ' + v); }); });
      else if (I.intent === 'ask_y' && I.choices) I.choices.forEach(function (c) { open(c, function () { run(q + ' ' + c); }); });
    } catch (e) { body = '<div class="big-err">' + esc(e.message) + '</div>'; }
    var alt = '';
    if (res.alts && res.alts.length) alt += '<div class="prj-sub">' + T('Did you mean a different column?', 'क्या आपका मतलब कोई और कॉलम था?') + '</div><div class="prj-row" style="flex-wrap:wrap;gap:6px">' + res.alts.map(function (a, i) { return '<button class="tb-btn" data-alt="' + i + '">' + esc(a.name) + '</button>'; }).join('') + '</div>';
    S.exShown = res.examples && res.examples.length ? res.examples : S.ex;
    if (res.intent === 'none' || res.conf < 0.6) alt = '<div class="prj-sub">' + T('Maybe one of these?', 'शायद इनमें से कोई?') + '</div><div class="prj-row" style="flex-wrap:wrap;gap:6px">' + S.exShown.map(function (e, i) { return '<button class="tb-btn" data-ex="' + i + '">' + esc(e) + '</button>'; }).join('') + '</div>';
    out.innerHTML = '<div class="big-note" style="border-color:#6d5bd0"><b>' + T('I understood: ', 'मैं यह समझा: ') + '</b>' + (say || esc(T('I could not match your words to this file.', 'मैं आपके शब्द इस फ़ाइल से नहीं मिला सका।'))) + '</div>' + body + '<div class="prj-row" style="gap:8px;margin-top:8px;flex-wrap:wrap">' + btns + '</div>' + alt +
      (res.intent === 'none' ? '<div class="big-note">' + T('Tip: use the names of the columns, for example “average ' + (S.cat[0] ? S.cat[0].name : 'column') + ' by …”.', 'सुझाव: कॉलम के नाम का उपयोग करें, जैसे “… के अनुसार औसत …”।') + '</div>' : '');
    out.querySelectorAll('[data-alt]').forEach(function (b) { b.onclick = function () { var a = res.alts[+b.dataset.alt]; $('akQ').value = a.q; run(a.q); }; });
    out.querySelectorAll('[data-act]').forEach(function (b) { b.onclick = function () { S.acts[+b.dataset.act](); }; });
    out.querySelectorAll('[data-ex]').forEach(function (b) { b.onclick = function () { var e = S.exShown[+b.dataset.ex]; $('akQ').value = e; run(e); }; });
  }
  function hiSay(r) { return r.say; }
  function close() { var d = $('askDialog'); if (d) d.remove(); }
  (STL.actions || []).push({ en: 'Ask in your own words (type a question)', hi: 'अपने शब्दों में पूछें (प्रश्न लिखें)', kw: 'ask question type what affects why does how many average explain prashn poochho sawal', run: function () { STL.openAsk(); }, group: 'Analyse' });
})(typeof window !== 'undefined' ? window : globalThis);
