/*
 * A presentation from one sentence: “make a presentation for the SP about level-wise strength, women's share and basic pay ranges”,
 * “make slides for the director”, “PowerPoint banao”, “SP sahab ke liye presentation banao”, “एसपी के लिए प्रेजेंटेशन बनाओ: जिले के अनुसार कुल राशि”.
 *   1. a slide outline is shown first (what slides you will get)
 *   2. then a numbered plan: make the dashboard (the charts), give it a title, explain it (the findings slide), download it as PowerPoint (and as a PDF if asked)
 *   3. nothing runs until the person taps; one Undo takes back the table changes and the charts of the whole plan
 * “make a presentation from this dashboard” skips the charts and only explains and downloads what is already on the dashboard.
 * The slides themselves come from the dashboard export (cover with headline numbers, “what the data says”, one slide per chart with its plain-language reading and notes);
 * every number is counted by the app from the rows.
 * Sentences about the dashboard alone (“download the dashboard as PDF”, “make a dashboard with …”) are left to the dashboard commands.
 */
(function (root) {
  'use strict';
  var STL = root.STL, C = STL && STL.chat, U = STL && STL.ui, S = STL && STL.skills; if (!STL || !C || !U || !S) return;
  var T = U.T, esc = U.esc, DK = STL.deck = {};

  var MAKE = /\b(make|build|create|prepare|generate|design|draft|put\s+together|give\s+me|i\s+(?:need|want)|need|want|banao|bana\s*do|banado|banaiye|banaye|banana|tayyar|taiyar|tayaar)\b|बना(?:ओ|इए|इये|एं|एँ|ना|दो|दीजिए|दीजिये)|तैयार/i;
  var DECK = /\b(presentations?|power\s?points?|pptx?|slides?|slide\s+decks?|decks?|prezentation|presentesan)\b|प्रेज़?ेंटेशन|प्रेजेन्टेशन|प्रस्तुति|स्लाइड|पावर\s?पॉइंट|पीपीटी/i;
  var DASHW = /\bdash\s?board\b|डैश\s?बोर्ड/i;
  var DLONLY = /^\s*(?:please\s+)?(?:download|export|save|print|send|open)\b/i;
  var BOARD = /\b(?:from|of|using|based\s+on|out\s+of|with)\s+(?:this|the|my|our|current|existing|above|pinned|these)\s+(?:current\s+|existing\s+|pinned\s+)?(?:dash\s?board|charts?|board)\b|(?:इस|मौजूदा|इसी)\s+डैश\s?बोर्ड\s+(?:से|का|के)|dashboard\s+se\b/i;
  var AUD = '(?:(?:sp|dig|ig|dm|ddo|dgp|cm|ceo|boss|collector|director|commissioner|secretary|minister|chairman|chairperson|management|committee|board|council|team|staff|officers?|seniors?|higher\\s*ups?|ministry|department|head|heads|hod|magistrate|inspector|superintendent|manager|managers|leadership|public|everyone|audience|meeting|review|review\\s+meeting|training|session|briefing))';
  var AUD_RE = new RegExp('^(?:the\\s+|our\\s+|my\\s+)?(?:(?:district|deputy|senior|additional|chief|joint|regional|state|divisional|zonal)\\s+){0,2}' + AUD + '(?:\\s+(?:sir|saheb|sahab|sahib|ji))?$', 'i');
  var AUD_ACR = /^(?:the\s+)?[A-Z]{2,5}(?:\s+(?:sir|saheb|sahab|sahib|ji))?$/;
  var NOTWHO = /^(?:me|us|this|that|it|data|file|the data|this file|my data|the file|today|tomorrow|you|them|everyone else)$/i;

  function trimTail(x) { return String(x || '').replace(/^[\s,;:.\-–—]+|[\s,;.\-–—]+$/g, '').replace(/^(?:and|also|plus)\s+/i, '').trim(); }
  // “…, and a PDF too” → pdf flag, and the clause removed from the text
  function takePdf(s) {
    var pdf = /\bpdf\b|पीडीएफ/i.test(s);
    var t = s.replace(/[,;]?\s*(?:and\s+|also\s+|plus\s+)?(?:(?:a\s+|the\s+|one\s+|its\s+)?(?:pdf|पीडीएफ)(?:\s+(?:too|also|as\s+well|copy|version|file))?)(?=\s*(?:[,;.!]|$))/gi, ' ').replace(/[,;]?\s*(?:and\s+)?(?:also\s+)?(?:download|save|export|give|send)\s+(?:it\s+|them\s+)?(?:as\s+|in\s+)?(?:a\s+)?(?:pdf|पीडीएफ)\b/gi, ' ');
    return { pdf: pdf, text: t.replace(/\s+/g, ' ').trim() };
  }
  function whoOf(s) {
    var m, who = null, span = null;
    var re = /\b(?:for|to)\s+((?:the\s+|our\s+|my\s+)?[A-Za-z][A-Za-z.&-]*(?:\s+[A-Za-z.&-]+){0,3}?)(?=\s+(?:about|on|with|showing|covering|that|which|containing|using|from|and|in|regarding|of|having|including|where)\b|\s*[:,;–—]|\s+-\s|\s*$)/gi;
    while ((m = re.exec(s))) { var cand = m[1].trim(); if (NOTWHO.test(cand)) continue; if (AUD_RE.test(cand) || AUD_ACR.test(cand)) { who = cand.replace(/^(?:the|our|my)\s+/i, ''); span = m[0]; break; } }
    if (!who && (m = /([A-Za-z][A-Za-z.&-]*(?:\s+[A-Za-z.&-]+){0,2})\s+ke\s+liye\b/i.exec(s))) { var c2 = m[1].trim(); if (AUD_RE.test(c2) || AUD_ACR.test(c2)) { who = c2; span = m[0]; } }
    if (!who && (m = /([^\s,;:।]+(?:\s+[^\s,;:।]+)?)\s+के\s+लिए/.exec(s))) { var c3 = m[1].trim(); if (/^[A-Za-z.&-]+$/.test(c3) && (AUD_RE.test(c3) || AUD_ACR.test(c3)) || /^(?:एसपी|डीएम|डीआईजी|आईजी|निदेशक|कलेक्टर|कलक्टर|आयुक्त|सचिव|मंत्री|अध्यक्ष|प्रबंधन|समिति|अधिकारियों|साहब|सर)$/.test(c3)) { who = c3; span = m[0]; } }
    return who ? { who: who, span: span } : null;
  }
  // text → { kind: 'new' | 'board', who, title, tail, pdf, steps } or null when the sentence is not a request for a presentation
  DK.parse = function (q) {
    var raw = String(q || '').trim(); if (raw.length < 8 || !DECK.test(raw) || !MAKE.test(raw) || DLONLY.test(raw)) return null;
    var board = BOARD.test(raw);
    if (DASHW.test(raw) && !board) return null;                 // “make a dashboard …”, “download the dashboard as PowerPoint” belong to the dashboard commands
    var p = takePdf(raw), s = p.text, w = whoOf(s), title = null, m;
    if ((m = /\b(?:titled|called|named|title)\s*(?::|=|as|to)?\s*["“'‘]([^"”'’]+)["”'’]/i.exec(s)) || (m = /\b(?:titled|called|named)\s+([^,;:]+?)(?=\s+(?:for|about|on|with|and)\b|\s*[,;:.]|\s*$)/i.exec(s))) { title = trimTail(m[1]); s = s.replace(m[0], ' '); }
    if (w) s = s.replace(w.span, ' ');
    // the topic or the list of charts: after about / on / with / covering / showing / for / a colon or a dash
    var d = DECK.exec(s), after = d ? s.slice(d.index + d[0].length) : s, tail = '';
    var tm = /(?:^|\s)(?:about|on|with|covering|showing|containing|regarding|including|having|for|of|that\s+shows?|which\s+shows?)\s+(.+)$/i.exec(after) || /\s*(?::|\s[-–—]\s)\s*(.+)$/.exec(after) || /(?:^|\s)(?:ke\s+bare\s+mein|ke\s+baare\s+mein|ka|ki|ke)\s+(?:liye\s+)?(.+)$/i.exec(after);
    if (!board && tm) tail = trimTail(tm[1]);
    if (!board && !tail && /[ऀ-ॿ]/.test(after)) { var hm = /(?:बनाओ|बनाइए|बनाइये|बना\s*दो|तैयार\s*करो|तैयार\s*करें)\s*[:\-–]\s*(.+)$/.exec(after) || /[:\-–]\s*(.+)$/.exec(after); if (hm) tail = trimTail(hm[1]); }
    tail = tail.replace(/^(?:a|an|the|me|us|some)\s+/i, '').replace(/\b(?:please|kindly|now|asap)\b\s*$/i, '').trim();
    if (/^(?:this|the)?\s*(?:data|file|sheet|table)$/i.test(tail) || /^(?:इस|इसी)\s+(?:डेटा|फ़ाइल|फाइल)$/.test(tail)) tail = '';
    if (!title && w) title = 'Presentation for ' + w.who;
    var steps = [];
    if (board) { steps.push('explain the dashboard'); }
    else steps.push(/[ऀ-ॿ]/.test(tail) ? 'डैशबोर्ड बनाओ: ' + tail : 'make a dashboard' + (tail ? ' with ' + tail : ''));
    if (title && !board) steps.push('call the dashboard ' + title);
    if (!board) steps.push('explain the dashboard');
    steps.push('download the dashboard as PowerPoint'); if (p.pdf) steps.push('download the dashboard as PDF');
    return { kind: board ? 'board' : 'new', who: w ? w.who : '', title: title || '', tail: tail, pdf: p.pdf, steps: steps };
  };

  function partsOf(tail) { return String(tail || '').split(/\s*[;,]\s*|\s+\band\b\s+|\s+\bplus\b\s+|\s+\baur\b\s+|\s+और\s+/i).map(trimTail).filter(function (x) { return x.length >= 3; }).slice(0, 8); }
  // what the slides will be, in plain words, before anything is built
  DK.outline = function (r, ctx) {
    var D = STL.dashboard, ttl = r.title || (r.kind === 'board' && D && D.get ? (D.get().title || '') : '') || T('the dashboard title (the file name unless you name it)', 'डैशबोर्ड का शीर्षक (नाम न दें तो फ़ाइल का नाम)'), parts = r.kind === 'board' ? (D ? D.titles() : []) : partsOf(r.tail);
    var li = [];
    li.push(T('<b>Slide 1 · Title</b>: “' + esc(ttl) + '”' + (r.who ? ', for ' + esc(r.who) : '') + ', the date and the file name, with up to 4 headline numbers.', '<b>स्लाइड 1 · शीर्षक</b>: “' + esc(ttl) + '”' + (r.who ? ', ' + esc(r.who) + ' के लिए' : '') + ', तारीख़ और फ़ाइल का नाम, और अधिकतम 4 मुख्य संख्याएँ।'));
    li.push(T('<b>Slide 2 · What the data says</b>: written findings, counted from your rows (they are also the speaker notes).', '<b>स्लाइड 2 · डेटा क्या बताता है</b>: आपकी पंक्तियों से गिने गए लिखित निष्कर्ष (वही स्पीकर नोट्स भी हैं)।'));
    if (parts.length) li.push(T('<b>Next slides · one per chart</b>: ' + parts.map(function (x) { return '“' + esc(x) + '”'; }).join(', ') + (r.kind === 'board' ? '' : ' (the exact charts are decided when the dashboard is built)') + ', each with a plain-language reading.', '<b>आगे की स्लाइडें · हर चार्ट की एक</b>: ' + parts.map(function (x) { return '“' + esc(x) + '”'; }).join(', ') + ', हर एक पर सरल भाषा में पढ़त।'));
    else li.push(T('<b>Next slides · one per chart</b>: the charts that matter most in this file (about 4 to 8, chosen by the analyst), each with a plain-language reading.', '<b>आगे की स्लाइडें · हर चार्ट की एक</b>: इस फ़ाइल के सबसे ज़रूरी चार्ट (लगभग 4 से 8), हर एक पर सरल भाषा में पढ़त।'));
    return '<ol class="ch-steps" data-deck-outline="1">' + li.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ol>';
  };

  var sk = {
    name: 'deck',
    read: function (q, ctx) { if (!ctx || !ctx.R || !ctx.R.length) return null; var r = DK.parse(q); return r; },
    answer: function (q, ctx, r, title) {
      var D = STL.dashboard;
      if (r.kind === 'board' && D && !D.count()) return Promise.resolve(void S.card(title, S.head(T('The dashboard is empty', 'डैशबोर्ड खाली है')) + S.say(T('There is nothing on the dashboard to turn into slides. Say, for example, “make a presentation about level-wise strength and pay ranges” and I will build the charts first.', 'डैशबोर्ड पर स्लाइड बनाने लायक कुछ नहीं है। जैसे कहें: “make a presentation about …”, मैं पहले चार्ट बनाऊँगा।'))));
      S.card(T('Slide outline', 'स्लाइड की रूपरेखा'), S.head(T('The presentation: what you will get', 'प्रस्तुति: आपको क्या मिलेगा')) + DK.outline(r, ctx) +
        S.say(T('Charts and numbers come from your rows. You can edit every slide in PowerPoint (the text is real text, not a picture).', 'चार्ट और संख्याएँ आपकी पंक्तियों से आती हैं। हर स्लाइड PowerPoint में बदली जा सकती है (पाठ असली पाठ है, चित्र नहीं)।')));
      var card = S.planCard(q, r.steps, 'deck'), hd = card.querySelector('.ch-head-line'); if (hd) hd.textContent = T('The plan to make the presentation (' + r.steps.length + ' steps)', 'प्रस्तुति बनाने की योजना (' + r.steps.length + ' चरण)');
      return Promise.resolve();
    }
  };
  S.add(sk);
  // a presentation request is checked before the other skills so the “then”-splitting plan or a word like “dashboard” inside the plan steps cannot take it
  S.list = [sk].concat(S.list.filter(function (x) { return x !== sk; }));
})(typeof window !== 'undefined' ? window : globalThis);
