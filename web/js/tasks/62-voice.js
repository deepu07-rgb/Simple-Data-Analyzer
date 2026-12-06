/*
 * Speaking to the chat, in Hindi, English or both  /  बोलकर पूछना
 *
 * What the microphone can and cannot do — said plainly, because office staff will rely on it:
 *   - The words are recognised by the BROWSER's speech service (Chrome / Edge). Unless the browser can do it on this computer (recent Chrome with the Hindi
 *     language pack), the sound is sent to the browser's company to be turned into text. This is the one thing in Stellura that can leave the computer, so the
 *     mic is OFF until the person agrees, and the file's rows are never sent. Typing Hindi by sound (अ Hindi) stays fully offline.
 *   - Speech recognition is never perfect. So the app never sends a spoken question by itself: the text appears in the box, to read, correct and send.
 *     Everything below exists to make that text as right as it can be, using only what is on this computer:
 *       1. it asks the browser for several alternative readings and picks the one that uses the most words from THIS file (column names, designations, levels…)
 *       2. Hindi number words become numbers: “पचपन हज़ार” → 55000, “डेढ़ लाख” → 150000, “साढ़े तीन हज़ार” → 3500, Devanagari digits → 0-9
 *       3. “कॉलम एफ” → “column F”, “एल दस” → “L10”
 *       4. a word that is one letter away from a word in the file is corrected to the file's spelling (never a guess when two words are equally close)
 *       5. an office glossary the person teaches once: “teach: bal means basic pay” (stored on this computer only)
 *   - It cannot be tested here with a real voice: the unit tests cover steps 2-5 and a stand-in recogniser covers the screen.
 */
(function (root) {
  'use strict';
  var STL = root.STL = root.STL || {}, V = STL.voice = {};

  // ---------------------------------------------------------------- numbers
  var HI_NUM = {};
  ('शून्य 0|एक 1|दो 2|तीन 3|चार 4|पाँच 5|पांच 5|छह 6|छः 6|छै 6|सात 7|आठ 8|नौ 9|दस 10|ग्यारह 11|बारह 12|तेरह 13|चौदह 14|पंद्रह 15|पन्द्रह 15|पंदरह 15|सोलह 16|सत्रह 17|अठारह 18|अट्ठारह 18|उन्नीस 19|बीस 20|इक्कीस 21|बाईस 22|बाइस 22|तेईस 23|तेइस 23|चौबीस 24|पच्चीस 25|छब्बीस 26|सत्ताईस 27|सताईस 27|अट्ठाईस 28|अठाईस 28|उनतीस 29|उन्तीस 29|तीस 30|इकतीस 31|इकत्तीस 31|बत्तीस 32|तैंतीस 33|तेंतीस 33|चौंतीस 34|चौतीस 34|पैंतीस 35|पैतीस 35|छत्तीस 36|सैंतीस 37|सैतीस 37|अड़तीस 38|अड़तिस 38|उनतालीस 39|उन्तालीस 39|चालीस 40|इकतालीस 41|इकतालिस 41|बयालीस 42|तैंतालीस 43|तेतालीस 43|चौवालीस 44|चवालीस 44|पैंतालीस 45|पैतालीस 45|छियालीस 46|सैंतालीस 47|सैतालीस 47|अड़तालीस 48|उनचास 49|उन्चास 49|पचास 50|इक्यावन 51|बावन 52|तिरपन 53|तिरेपन 53|चौवन 54|पचपन 55|छप्पन 56|सत्तावन 57|अट्ठावन 58|अठावन 58|उनसठ 59|साठ 60|इकसठ 61|बासठ 62|तिरसठ 63|तिरेसठ 63|चौंसठ 64|चौसठ 64|पैंसठ 65|पैसठ 65|छियासठ 66|सड़सठ 67|अड़सठ 68|उनहत्तर 69|उन्हत्तर 69|सत्तर 70|इकहत्तर 71|बहत्तर 72|तिहत्तर 73|चौहत्तर 74|पचहत्तर 75|छिहत्तर 76|सतहत्तर 77|अठहत्तर 78|उनासी 79|उन्यासी 79|अस्सी 80|इक्यासी 81|बयासी 82|तिरासी 83|चौरासी 84|पचासी 85|छियासी 86|सत्तासी 87|अट्ठासी 88|अठासी 88|नवासी 89|नब्बे 90|इक्यानवे 91|बानवे 92|बानबे 92|तिरानवे 93|चौरानवे 94|पंचानवे 95|छियानवे 96|सत्तानवे 97|अट्ठानवे 98|अठानवे 98|निन्यानवे 99|निन्यानबे 99').split('|').forEach(function (p) { var a = p.split(' '); HI_NUM[nuk(a[0])] = +a[1]; });
  var HI_MUL = { 'सौ': 100, 'सो': 100, 'हज़ार': 1000, 'हजार': 1000, 'हज़ार': 1000, 'लाख': 100000, 'करोड़': 10000000, 'करोड': 10000000, 'अरब': 1000000000 };
  var HI_MUL_N = {}; Object.keys(HI_MUL).forEach(function (k) { HI_MUL_N[nuk(k)] = HI_MUL[k]; });
  var EN_NUM = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
  var EN_MUL = { hundred: 100, thousand: 1000, lakh: 100000, lakhs: 100000, lac: 100000, lacs: 100000, crore: 10000000, crores: 10000000, million: 1000000 };
  function nuk(s) { return String(s).replace(/़/g, '').replace(/ँ/g, 'ं'); }             // ignore the nukta and chandrabindu: ज़/ज, ड़/ड, पाँच/पांच
  function deva2ascii(s) { return String(s).replace(/[०-९]/g, function (d) { return String(d.charCodeAt(0) - 0x966); }); }
  var CONTEXT = /^(level|lvl|grade|top|column|col|कॉलम|कालम|लेवल|स्तर|ग्रेड|टॉप|एल|l|पहले|पहली|नंबर|number|no)$/i;
  var HALF = { 'डेढ़': 1.5, 'डेढ': 1.5, 'ढाई': 2.5, 'अढ़ाई': 2.5, 'सवा': 1.25 };
  function numTok(t) {          // → { v, kind } | null     kind: 'n' (units/tens), 'm' (multiplier), 'd' (digits), 'h' (a half)
    var k = nuk(t), lo = t.toLowerCase();
    if (/^\d+(?:\.\d+)?$/.test(t)) return { v: parseFloat(t), kind: 'd' };
    if (Object.prototype.hasOwnProperty.call(HI_NUM, k)) return { v: HI_NUM[k], kind: 'n' };
    if (Object.prototype.hasOwnProperty.call(HI_MUL_N, k)) return { v: HI_MUL_N[k], kind: 'm' };
    if (Object.prototype.hasOwnProperty.call(EN_NUM, lo)) return { v: EN_NUM[lo], kind: 'n' };
    if (Object.prototype.hasOwnProperty.call(EN_MUL, lo)) return { v: EN_MUL[lo], kind: 'm' };
    if (Object.prototype.hasOwnProperty.call(HALF, t)) return { v: HALF[t], kind: 'h' };
    return null;
  }
  var PUNCT = /^[,.;:!?()"'“”।]+|[,.;:!?()"'“”।]+$/g;
  V.numbers = function (text) {
    var toks = deva2ascii(text).split(/(\s+)/), out = [], i = 0;
    function isWord(x) { return x !== undefined && x !== '' && !/^\s+$/.test(x); }
    function core(x) { return x.replace(PUNCT, ''); }
    function sade(x) { var k = nuk(core(x)); return k === nuk('साढ़े') || k === nuk('साढे'); }
    function nextWord(j) { while (j < toks.length && !isWord(toks[j])) j++; return j; }
    while (i < toks.length) {
      var t = toks[i];
      if (!isWord(t)) { out.push(t); i++; continue; }
      var c0 = core(t), lead = c0 ? t.slice(0, t.indexOf(c0)) : '', n0 = c0 ? numTok(c0) : null;
      if (!n0 && !sade(t)) { out.push(t); i++; continue; }
      // gather a run of number words: “पचपन हज़ार पाँच सौ”, “साढ़े तीन हज़ार”, “fifty five thousand”, “55 हज़ार”
      var j = i, end = i, total = 0, cur = 0, words = 0, sawMul = false, last = '', tail = t.slice(t.indexOf(c0 || t) + (c0 || t).length);
      while (j < toks.length) {
        j = nextWord(j); if (j >= toks.length) break;
        var c = core(toks[j]), x = c ? numTok(c) : null, half = sade(toks[j]);
        if (half) {
          var k2 = nextWord(j + 1), n2 = k2 < toks.length ? numTok(core(toks[k2])) : null;
          if (!n2 || n2.kind === 'm' || (words > 0 && last !== 'm')) break;
          cur += n2.v + 0.5; words += 2; last = 'n'; end = k2 + 1; tail = toks[k2].slice(toks[k2].indexOf(core(toks[k2])) + core(toks[k2]).length); j = k2 + 1; continue;
        }
        if (!x) break;
        if (x.kind === 'm') { if (x.v === 100) cur = (cur || 1) * 100; else { total += (cur || 1) * x.v; cur = 0; } sawMul = true; last = 'm'; }
        else {
          var first = words === 0, afterMul = last === 'm', tensUnit = last === 'n' && x.kind === 'n' && x.v < 10 && cur % 100 >= 20 && cur % 10 === 0 && /^[a-z]/i.test(c);
          if (!first && !afterMul && !tensUnit) break;
          cur += x.v; last = x.kind === 'h' ? 'h' : 'n';
        }
        words++; end = j + 1; tail = toks[j].slice(toks[j].indexOf(c) + c.length); j++;
      }
      var value = total + cur, onlyDigit = words === 1 && n0 && n0.kind === 'd';
      var prev = ''; for (var b = out.length - 1; b >= 0; b--) if (isWord(out[b])) { prev = out[b].replace(/[^\wऀ-ॿ]/g, ''); break; }
      var convert = !onlyDigit && words > 0 && (sawMul || value >= 10 || words > 1 || CONTEXT.test(prev));
      if (!convert) { out.push(t); i++; continue; }
      out.push(lead + (Math.round(value * 100) / 100) + tail); i = end;
    }
    return out.join('');
  };

  // ---------------------------------------------------------------- spoken column letters and levels
  var LETTER = { 'ए': 'A', 'बी': 'B', 'सी': 'C', 'डी': 'D', 'ई': 'E', 'एफ': 'F', 'एफ़': 'F', 'जी': 'G', 'एच': 'H', 'आई': 'I', 'जे': 'J', 'के': 'K', 'एल': 'L', 'एम': 'M', 'एन': 'N', 'ओ': 'O', 'पी': 'P', 'क्यू': 'Q', 'आर': 'R', 'एस': 'S', 'टी': 'T', 'यू': 'U', 'वी': 'V', 'डब्ल्यू': 'W', 'एक्स': 'X', 'वाई': 'Y', 'जेड': 'Z', 'ज़ेड': 'Z',
    ay: 'A', bee: 'B', be: 'B', see: 'C', sea: 'C', dee: 'D', ee: 'E', ef: 'F', eff: 'F', gee: 'G', aitch: 'H', age: 'H', eye: 'I', jay: 'J', kay: 'K', el: 'L', em: 'M', en: 'N', oh: 'O', pee: 'P', cue: 'Q', are: 'R', ess: 'S', tee: 'T', you: 'U', vee: 'V', ex: 'X', why: 'Y', zed: 'Z' };
  var COLW = '(?:column|columns|col|कॉलम|कालम|कॉलम्न|कोलम|काॅलम|स्तंभ)';
  V.letters = function (text) {
    var re = new RegExp('(^|[\\s,.;:(])' + COLW + '\\s+([^\\s,.;:)]+)', 'gi');
    return String(text).replace(re, function (all, pre, w) { var k = nuk(w), L = Object.prototype.hasOwnProperty.call(LETTER, w) ? LETTER[w] : Object.prototype.hasOwnProperty.call(LETTER, k) ? LETTER[k] : Object.prototype.hasOwnProperty.call(LETTER, w.toLowerCase()) ? LETTER[w.toLowerCase()] : /^[A-Za-z]{1,2}$/.test(w) ? w.toUpperCase() : null; return L ? pre + 'column ' + L : all; })
      .replace(/(^|[\s,.;:(])(?:एल|el|L)\s*[-]?\s*(\d{1,2})(?=$|[\s,.;:?!)])/g, function (all, pre, n) { return pre + 'L' + n; });
  };

  // ---------------------------------------------------------------- the words of THIS file
  function isDeva(s) { return /[ऀ-ॿ]/.test(s); }
  function lev(a, b, max) {            // edit distance, stops early above max
    if (a === b) return 0; var la = a.length, lb = b.length; if (Math.abs(la - lb) > max) return max + 1;
    var prev = [], cur = []; for (var j = 0; j <= lb; j++) prev[j] = j;
    for (var i = 1; i <= la; i++) { cur = [i]; var best = i; for (var k = 1; k <= lb; k++) { cur[k] = Math.min(prev[k] + 1, cur[k - 1] + 1, prev[k - 1] + (a[i - 1] === b[k - 1] ? 0 : 1)); if (cur[k] < best) best = cur[k]; } if (best > max) return max + 1; prev = cur; }
    return prev[lb];
  }
  V.vocab = function (H, R, cat) {         // → { words: {lower: spelling}, phrases: [...] } from the column names and the values of short columns
    var words = {}, phrases = [], addW = function (w) { w = String(w).trim(); if (w.length < 3 || /^\d+$/.test(w)) return; var k = w.toLowerCase(); if (!words[k]) words[k] = w; };
    H.forEach(function (h) { String(h).split(/[^A-Za-z0-9ऀ-ॿ]+/).forEach(addW); if (String(h).trim()) phrases.push(String(h).trim()); });
    (cat || []).forEach(function (c) { if (!c || c.numeric || c.date || !c.p || c.p.distinct > 400) return; var seen = {}; (R || []).forEach(function (r) { var v = r[c.i]; if (v === null || v === undefined) return; v = String(v).trim(); if (!v || v.length > 40 || seen[v]) return; seen[v] = 1; v.split(/[^A-Za-z0-9ऀ-ॿ]+/).forEach(addW); if (Object.keys(seen).length < 120) phrases.push(v); }); });
    return { words: words, phrases: phrases.slice(0, 600) };
  };
  var LEX = 'how many what which show total average sum count number of the by per each wise level column row rows from with only top highest lowest more less than above below between and then make dashboard chart graph add title explain download pdf excel employees employee pay basic gender male female group list sort arrange bring clean merge save run recipe delete audit check file compare gap कितने कितना कितनी कुल औसत जोड़ गिनती संख्या हर का की के में से पर और या सबसे ज़्यादा कम ऊपर नीचे दिखाओ बताओ बनाओ चार्ट डैशबोर्ड कॉलम कर्मचारी वेतन लेवल स्तर महिला पुरुष'.split(/\s+/);
  var LEXSET = {}; LEX.forEach(function (w) { LEXSET[nuk(w)] = 1; });
  function toks(s) { return String(s).toLowerCase().split(/[^a-z0-9ऀ-ॿ]+/).filter(Boolean); }
  V.score = function (alt, vocab) {
    var t = toks(alt.t), hit = 0, known = 0; t.forEach(function (w) { if (vocab.words[w] || vocab.words[nuk(w)]) hit++; else if (LEXSET[nuk(w)]) known++; });
    return (alt.c === undefined || alt.c === null || isNaN(alt.c) ? 0.5 : alt.c) * 10 + hit * 3 + known * 1;
  };
  V.pick = function (alts, vocab) {        // [{t, c}] → the alternatives, best first (ties keep the recogniser's own order)
    return alts.map(function (a, i) { return { t: a.t, c: a.c, i: i, s: V.score(a, vocab) }; }).sort(function (a, b) { return b.s - a.s || a.i - b.i; });
  };
  V.snap = function (text, vocab) {        // a word one letter from a word of the file becomes the file's word, only when exactly one such word exists
    var keys = Object.keys(vocab.words), changed = [];
    var out = String(text).replace(/[A-Za-z0-9ऀ-ॿ]+/g, function (w) {
      var lw = w.toLowerCase(); if (w.length < 5 || /^\d+$/.test(w) || vocab.words[lw] || LEXSET[nuk(lw)]) return w;
      var max = w.length >= 9 ? 2 : 1, best = null, bd = max + 1, tie = false, dv = isDeva(w);
      keys.forEach(function (k) { if (isDeva(k) !== dv || Math.abs(k.length - lw.length) > max) return; var d = lev(lw, k, max); if (d < bd) { bd = d; best = k; tie = false; } else if (d === bd && d <= max) tie = true; });
      if (best && !tie && bd <= max && bd >= 1) { changed.push([w, vocab.words[best]]); return vocab.words[best]; }
      return w;
    });
    V.lastSnap = changed; return out;
  };
  V.glue = function (text, vocab) {        // “L 10” / “head constable” spoken as separate words but written as one in the file
    var set = {}; Object.keys(vocab.words).forEach(function (k) { set[k] = vocab.words[k]; });
    return String(text).replace(/\b([A-Za-z]{1,3})\s+(\d{1,3})\b/g, function (all, a, n) { var k = (a + n).toLowerCase(); return set[k] ? set[k] : all; });
  };

  // ---------------------------------------------------------------- the office glossary
  var GKEY = 'stellura_voice_glossary';
  V.glossary = function () { try { var g = JSON.parse(localStorage.getItem(GKEY) || '{}'); return g && typeof g === 'object' ? g : {}; } catch (e) { return {}; } };
  V.teach = function (said, meant) { said = String(said).trim().toLowerCase(); meant = String(meant).trim(); if (!said || !meant || said === meant.toLowerCase()) return false; var g = V.glossary(); g[said] = meant; try { localStorage.setItem(GKEY, JSON.stringify(g)); return true; } catch (e) { return false; } };
  V.forget = function (said) { var g = V.glossary(), k = String(said).trim().toLowerCase(); if (!(k in g)) return false; delete g[k]; try { localStorage.setItem(GKEY, JSON.stringify(g)); } catch (e) { /* storage blocked */ } return true; };
  V.applyGlossary = function (text) {
    var s = String(text); if (/^\s*(teach|remember|forget|when\s+i\s+say|जब\s+मैं)\b/i.test(s)) return s;
    var g = V.glossary(), keys = Object.keys(g).sort(function (a, b) { return b.length - a.length; });
    keys.forEach(function (k) { var esc = k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); s = s.replace(new RegExp('(^|[\\s,.;:(?!])' + esc + '(?=$|[\\s,.;:)?!])', 'gi'), function (all, pre) { return pre + g[k]; }); });
    return s;
  };

  // the whole clean-up, in the order that matters
  V.clean = function (text, vocab) {
    var s = String(text || '').replace(/\s+/g, ' ').trim();
    s = V.numbers(s); s = V.letters(s); if (vocab) { s = V.glue(s, vocab); s = V.snap(s, vocab); }
    return V.applyGlossary(s);
  };

  if (typeof document === 'undefined') return;
  var C = STL.chat, U = STL.ui, S = STL.skills; if (!C || !U || !S) return;
  var T = U.T, esc = U.esc, OKKEY = 'stellura_voice_ok', LANGKEY = 'stellura_voice_lang', AUTOKEY = 'stellura_voice_auto';
  function get(k, d) { try { var v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } }
  function set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* the choice is just not remembered */ } }
  var SR = function () { return root.SpeechRecognition || root.webkitSpeechRecognition || null; };
  V.supported = function () { return !!SR(); };

  // ---------------------------------------------------------------- teach a word from the chat
  var TEACH1 = /^\s*(?:teach|remember|note)\s*[:,-]?\s*["“']?(.{1,40}?)["”']?\s+(?:means|mean|=|→|ka\s+matlab|का\s+मतलब)\s+["“']?(.{2,60}?)["”']?\s*[.!।]?\s*$/i;
  var TEACH2 = /\bwhen\s+i\s+(?:say|speak|type)\s+["“']?(.{1,40}?)["”']?\s*,?\s*(?:it\s+)?(?:means?|then\s+(?:it\s+)?means?|write|read\s+it\s+as|=)\s+["“']?(.{2,60}?)["”']?\s*[.!।]?\s*$/i;
  var TEACH3 = /जब\s+मैं\s+["“']?(.{1,40}?)["”']?\s+(?:कहूँ|कहूं|बोलूँ|बोलूं|लिखूँ|लिखूं)\s*(?:तो)?\s*["“']?(.{2,60}?)["”']?\s*(?:समझना|समझो|लिखो|पढ़ो)?\s*[.!।]?\s*$/;
  var FORGET = /^\s*(?:forget|unteach|remove)\s+(?:the\s+)?(?:word\s+)?["“']?(.{1,40}?)["”']?\s*(?:from\s+(?:my\s+)?(?:words|glossary))?\s*[.!।]?\s*$/i;
  var LISTG = /\b(?:my|show(?:\s+me)?|list)\s+(?:voice\s+|office\s+)?(?:words|glossary)\b|\bwhat\s+words\s+have\s+i\s+taught\b/i;
  S.add({
    name: 'glossary',
    read: function (q) {
      var s = String(q || ''), m;
      if ((m = TEACH1.exec(s) || TEACH2.exec(s) || TEACH3.exec(s))) return { kind: 'teach', said: m[1], meant: m[2] };
      if (/^\s*(?:forget|unteach)\b/i.test(s) && (m = FORGET.exec(s)) && Object.keys(V.glossary()).length) return { kind: 'forget', said: m[1] };
      if (LISTG.test(s)) return { kind: 'list' };
      return null;
    },
    answer: function (q, ctx, r, title) {
      if (r.kind === 'teach') { var ok = V.teach(r.said, r.meant); S.card(title, ok ? S.ok(T('From now on “' + r.said.trim() + '” is read as “' + r.meant.trim() + '”, whether you say it or type it. Say “forget ' + r.said.trim() + '” to remove it.', 'अब से “' + r.said.trim() + '” को “' + r.meant.trim() + '” पढ़ा जाएगा, बोलें या टाइप करें। हटाने के लिए “forget ' + r.said.trim() + '” कहें।')) : '<div class="big-err">' + esc(T('Could not save the word (storage is blocked or the words are the same).', 'शब्द सहेजा नहीं जा सका।')) + '</div>'); }
      else if (r.kind === 'forget') { S.card(title, V.forget(r.said) ? S.ok(T('Forgot “' + r.said.trim() + '”.', '“' + r.said.trim() + '” हटा दिया।')) : S.say(T('I had no word “' + r.said.trim() + '” in the glossary.', '“' + r.said.trim() + '” शब्दकोश में नहीं था।'))); }
      else { var g = V.glossary(), ks = Object.keys(g); S.card(title, ks.length ? S.head(T('Your office words', 'आपके कार्यालय के शब्द')) + '<ul>' + ks.map(function (k) { return '<li><b>' + esc(k) + '</b> → ' + esc(g[k]) + '</li>'; }).join('') + '</ul>' + S.say(T('They are read this way when you speak or type. Say “forget <word>” to remove one.', 'बोलने या टाइप करने पर इसी तरह पढ़े जाते हैं।')) : S.say(T('No words taught yet. Say, for example, “teach: bal means basic pay”.', 'अभी कोई शब्द नहीं सिखाया। जैसे “teach: bal means basic pay”।'))); }
      return Promise.resolve();
    }
  });

  // ---------------------------------------------------------------- the microphone
  var rec = null, listening = false;
  function strip() { var s = document.getElementById('chatVoice'); if (!s) { var row = document.getElementById('chatRow'); if (!row) return null; s = document.createElement('div'); s.id = 'chatVoice'; s.style.cssText = 'font-size:12.5px;margin:4px 0;display:none;line-height:1.5'; row.parentNode.insertBefore(s, row); } return s; }
  function say(html) { var s = strip(); if (!s) return; s.style.display = html ? '' : 'none'; s.innerHTML = html || ''; }
  function setBtn() { var b = document.getElementById('chatMic'); if (!b) return; b.textContent = listening ? '⏹' : '🎤'; b.style.background = listening ? '#d6456b' : ''; b.style.color = listening ? '#fff' : ''; b.setAttribute('aria-pressed', listening ? 'true' : 'false'); var l = document.getElementById('chatLang'); if (l) l.textContent = get(LANGKEY, 'hi-IN') === 'hi-IN' ? 'हि' : 'EN'; }
  function consent(thenGo) {
    var card = S.card(T('Use the microphone?', 'माइक्रोफ़ोन चलाएँ?'), S.head(T('Before you speak', 'बोलने से पहले')) +
      S.say(T('Speech is turned into text by your browser’s speech service. In Chrome and Edge that usually means the SOUND is sent to the browser company over the internet (unless your browser can do it on this computer). Your file and its rows are never sent. Typing Hindi by sound (अ Hindi) works fully offline and sends nothing. The text appears in the box for you to check before it is sent.', 'बोले हुए शब्द आपके ब्राउज़र की स्पीच सेवा से टेक्स्ट बनते हैं। Chrome और Edge में आम तौर पर इसका मतलब है कि आवाज़ इंटरनेट पर ब्राउज़र की कंपनी को जाती है (जब तक ब्राउज़र इसे इसी कंप्यूटर पर न कर सके)। आपकी फ़ाइल और उसकी पंक्तियाँ कभी नहीं भेजी जातीं। “अ Hindi” से बोलकर-टाइप पूरी तरह ऑफ़लाइन है। टेक्स्ट भेजने से पहले जाँचने के लिए बॉक्स में आता है।')) +
      '<div class="ch-acts"><button class="tb-btn primary" data-vo-ok="1">🎤 ' + esc(T('Allow the microphone', 'माइक्रोफ़ोन की अनुमति')) + '</button><button class="tb-btn" data-vo-no="1">' + esc(T('No, I will type', 'नहीं, टाइप करूँगा')) + '</button></div>');
    card.querySelector('[data-vo-ok]').onclick = function () { set(OKKEY, '1'); card.querySelector('.ch-acts').innerHTML = S.ok(T('Allowed. Tap 🎤 and speak.', 'अनुमति मिली। 🎤 दबाकर बोलें।')); thenGo(); };
    card.querySelector('[data-vo-no]').onclick = function () { card.querySelector('.ch-acts').innerHTML = S.say(T('Fine — nothing is recorded.', 'ठीक है — कुछ रिकॉर्ड नहीं हुआ।')); };
  }
  var ERR = { 'not-allowed': ['The microphone is blocked. Allow it in the address bar of the browser (the lock icon) and try again.', 'माइक्रोफ़ोन बंद है। ब्राउज़र के एड्रेस बार (ताले के निशान) से अनुमति देकर फिर कोशिश करें।'], 'service-not-allowed': ['The browser does not allow speech recognition here.', 'ब्राउज़र यहाँ बोलकर टाइप की अनुमति नहीं देता।'], 'no-speech': ['I heard nothing. Tap 🎤 and speak a little closer.', 'कुछ सुनाई नहीं दिया। 🎤 दबाकर थोड़ा पास से बोलें।'], 'audio-capture': ['No microphone was found.', 'कोई माइक्रोफ़ोन नहीं मिला।'], 'network': ['Speech recognition needs the internet (the browser’s service). Type instead, or use अ Hindi (offline).', 'बोलकर टाइप के लिए इंटरनेट चाहिए। टाइप करें या अ Hindi (ऑफ़लाइन) चलाएँ।'], 'language-not-supported': ['This browser cannot recognise that language. Try the EN button, or type Hindi by sound.', 'यह ब्राउज़र यह भाषा नहीं पहचान सकता। EN बटन आज़माएँ या अ Hindi से टाइप करें।'] };
  function finish(alts) {
    var inp = document.getElementById('chatIn'); if (!inp) return;
    C.api.context().then(function (ctx) { return V.vocab(ctx.H, ctx.R, ctx.cat); }).catch(function () { return { words: {}, phrases: [] }; }).then(function (vocab) {
      var ranked = V.pick(alts, vocab), best = ranked[0], text = V.clean(best.t, vocab), others = ranked.slice(1).map(function (a) { return V.clean(a.t, vocab); }).filter(function (x, i, a) { return x && x !== text && a.indexOf(x) === i; }).slice(0, 3);
      inp.value = text; inp.dispatchEvent(new Event('input')); inp.focus(); try { inp.setSelectionRange(text.length, text.length); } catch (e) { /* not all boxes support it */ }
      say('🎤 ' + esc(T('Heard: ', 'सुना: ')) + '<b>' + esc(best.t) + '</b>' + (text !== best.t ? '<br>→ ' + esc(T('read as: ', 'ऐसे पढ़ा: ')) + '<b>' + esc(text) + '</b>' : '') + '<br><span style="opacity:.8">' + esc(T('Check the words, fix any wrong one, then press ➤. ', 'शब्द जाँचें, गलत हो तो ठीक करें, फिर ➤ दबाएँ। ')) + '</span>' +
        (others.length ? '<br>' + esc(T('Or: ', 'या: ')) + others.map(function (o, i) { return '<button type="button" class="tb-btn" data-vo-alt="' + i + '" style="margin:2px">' + esc(o) + '</button>'; }).join('') : '') +
        '<br><label style="opacity:.85"><input type="checkbox" id="chatVoiceAuto"' + (get(AUTOKEY, '0') === '1' ? ' checked' : '') + '> ' + esc(T('Send by itself after I speak', 'बोलने के बाद अपने-आप भेजें')) + '</label>');
      var s = strip(); s.querySelectorAll('[data-vo-alt]').forEach(function (b) { b.onclick = function () { inp.value = others[+b.dataset.voAlt]; inp.dispatchEvent(new Event('input')); inp.focus(); }; });
      var cb = s.querySelector('#chatVoiceAuto'); if (cb) cb.onchange = function () { set(AUTOKEY, cb.checked ? '1' : '0'); };
      V.last = { heard: best.t, text: text, others: others };
      if (get(AUTOKEY, '0') === '1') { var go = document.getElementById('chatSend'); if (go) go.click(); }
    });
  }
  // ---------------------------------------------------------------- dictation lent by a host page
  // When Stellura is shown inside another page (the claude.ai artifact), the browser blocks the
  // microphone for the inner frame. The host page can then listen for us and send the words as
  // messages: {stlHost:'dictation', type:'available'|'partial'|'final'|'state', ...}. We only
  // ever put the words in the chat box, after the same clean-up as the browser's own speech.
  var host = { ok: false }, hostBuf = [];
  var HOSTERR = { not_granted: ['Dictation was not allowed. Allow it in the page’s Permissions menu, or type instead.', 'बोलकर टाइप की अनुमति नहीं मिली। पेज के Permissions मेनू से अनुमति दें या टाइप करें।'], unavailable: ['Speech typing is not offered for this language or account here. Try the EN button, or type Hindi by sound with अ Hindi.', 'इस भाषा या खाते के लिए यहाँ बोलकर टाइप उपलब्ध नहीं। EN बटन आज़माएँ या अ Hindi से टाइप करें।'], rate_limited: ['Too many dictations at once. Wait a moment and try again.', 'एक साथ बहुत सारे डिक्टेशन हैं। थोड़ी देर बाद फिर कोशिश करें।'], upstream_error: ['The speech service failed. Try again, or type.', 'स्पीच सेवा में गड़बड़ी हुई। फिर कोशिश करें या टाइप करें।'], no_gesture: ['The page did not accept the tap. Press the 🎤 button in the bar at the top of the page instead.', 'पेज ने टैप स्वीकार नहीं किया। पेज के ऊपर की पट्टी का 🎤 बटन दबाएँ।'], dismissed: ['Dictation was not allowed this time. Tap 🎤 again when you are ready.', 'इस बार अनुमति नहीं दी गई। तैयार होने पर 🎤 फिर दबाएँ।'] };
  function hostEnd(reason) {
    var heard = hostBuf.join('').replace(/\s+/g, ' ').trim(); hostBuf = []; listening = false; setBtn();
    if (heard) { if (!document.getElementById('chatIn') && STL.openChat) { try { STL.openChat(); } catch (e) { /* the box may not open */ } } finish([{ t: heard, c: 1 }]); return; }
    var e = HOSTERR[reason]; if (e) say('⚠ ' + esc(T(e[0], e[1]))); else if (strip() && /Listening|सुन रहा/.test(strip().textContent)) say('🎤 ' + esc(T('I heard nothing. Tap 🎤 and speak a little closer.', 'कुछ सुनाई नहीं दिया। 🎤 दबाकर थोड़ा पास से बोलें।')));
  }
  V.hostMessage = function (d) {
    if (!d || d.stlHost !== 'dictation') return;
    if (d.type === 'available') { host.ok = !!d.value; var m = document.getElementById('chatMic'); if (m && host.ok) { m.style.opacity = ''; m.title = T('Speak your question (Hindi or English)', 'बोलकर पूछें (हिंदी या अंग्रेज़ी)'); } return; }
    if (d.type === 'partial') { if (d.text) say('🎤 … ' + esc(d.text)); return; }
    if (d.type === 'final') { hostBuf.push(String(d.text || '')); return; }
    if (d.type === 'error') { hostBuf = []; listening = false; setBtn(); hostEnd(d.code); return; }
    if (d.type === 'state') {
      if (d.state === 'listening') { listening = true; setBtn(); if (!document.getElementById('chatIn') && STL.openChat) { try { STL.openChat(); } catch (e) { /* the box may not open */ } } say('🎤 ' + esc(T('Listening… speak your question.', 'सुन रहा हूँ… अपना प्रश्न बोलें।'))); }
      else if (d.state === 'idle') hostEnd(d.reason === 'stopped' || d.reason === 'viewer_stopped' || d.reason === 'hidden' ? '' : d.reason);
    }
  };
  function hostStart() {
    if (listening) { try { root.parent.postMessage({ stlApp: 'dictation-stop' }, '*'); } catch (e) { /* host gone */ } return; }
    hostBuf = []; say('🎤 ' + esc(T('Starting…', 'शुरू हो रहा है…')));
    try { root.parent.postMessage({ stlApp: 'dictation-start', language: get(LANGKEY, 'hi-IN') === 'hi-IN' ? 'hi' : 'en' }, '*'); } catch (e) { say('⚠ ' + esc(T('Could not reach the page’s dictation.', 'पेज के डिक्टेशन तक नहीं पहुँच सका।'))); }
  }
  V.host = host;
  root.addEventListener('message', function (ev) { if (ev.source === root.parent) V.hostMessage(ev.data); });
  try { if (root.parent) root.parent.postMessage({ stlApp: 'hello' }, '*'); } catch (e) { /* not framed */ }

  function start() {
    if (host.ok) { hostStart(); return; }
    var Ctor = SR(); if (!Ctor) { say('⚠ ' + esc(T('This browser has no speech recognition. Use Chrome or Edge, or type Hindi by sound with the “अ Hindi” button (works offline).', 'इस ब्राउज़र में बोलकर टाइप नहीं है। Chrome या Edge चलाएँ, या “अ Hindi” बटन से टाइप करें (ऑफ़लाइन)।'))); return; }
    if (listening && rec) { try { rec.stop(); } catch (e) { /* already stopped */ } return; }
    rec = new Ctor(); rec.lang = get(LANGKEY, 'hi-IN'); rec.interimResults = true; rec.continuous = false; rec.maxAlternatives = 5;
    // recent Chrome can recognise on this computer (nothing leaves it) and take a list of the file's words as hints; both are only asked for, never required
    try { if ('processLocally' in rec) rec.processLocally = true; } catch (e) { /* not supported */ }
    C.api.context().then(function (ctx) { try { var v = V.vocab(ctx.H, ctx.R, ctx.cat); if ('phrases' in rec && root.SpeechRecognitionPhrase) rec.phrases = v.phrases.slice(0, 200).map(function (p) { return new root.SpeechRecognitionPhrase(p, 5); }); } catch (e) { /* hints are optional */ } }).catch(function () { /* no context */ });
    var finalAlts = null;
    rec.onstart = function () { listening = true; setBtn(); say('🎤 ' + esc(T('Listening… speak your question.', 'सुन रहा हूँ… अपना प्रश्न बोलें।'))); };
    rec.onresult = function (ev) {
      for (var i = ev.resultIndex; i < ev.results.length; i++) { var res = ev.results[i], alts = []; for (var k = 0; k < res.length; k++) alts.push({ t: res[k].transcript, c: res[k].confidence }); if (res.isFinal) finalAlts = alts; else say('🎤 … ' + esc(alts[0].t)); }
    };
    rec.onerror = function (ev) { var e = ERR[ev.error]; say('⚠ ' + esc(e ? T(e[0], e[1]) : T('Speech recognition stopped: ' + ev.error, 'बोलकर टाइप रुक गया: ' + ev.error))); finalAlts = null; };
    rec.onend = function () { listening = false; setBtn(); if (finalAlts) { var a = finalAlts; finalAlts = null; finish(a); } else if (strip() && /Listening|सुन रहा/.test(strip().textContent)) say(''); };
    try { rec.start(); } catch (e) { say('⚠ ' + esc(e.message)); }
  }
  V.start = start;
  function attach() {
    var row = document.getElementById('chatRow'); if (!row || document.getElementById('chatMic')) return;
    var mic = document.createElement('button'); mic.id = 'chatMic'; mic.type = 'button'; mic.title = T('Speak your question (Hindi or English)', 'बोलकर पूछें (हिंदी या अंग्रेज़ी)'); mic.setAttribute('aria-label', 'microphone'); mic.style.cssText = 'min-width:42px;border:1px solid var(--border,#cbd5e1);border-radius:10px;background:var(--bg-primary,#fff);cursor:pointer;font-size:18px';
    var lang = document.createElement('button'); lang.id = 'chatLang'; lang.type = 'button'; lang.title = T('Language you will speak: हिंदी (also understands English words) or English', 'बोलने की भाषा: हिंदी (अंग्रेज़ी शब्द भी) या English'); lang.style.cssText = 'min-width:34px;border:1px solid var(--border,#cbd5e1);border-radius:10px;background:var(--bg-primary,#fff);cursor:pointer;font-size:13px';
    var send = document.getElementById('chatSend'); row.insertBefore(lang, send); row.insertBefore(mic, send);
    mic.onclick = function () { if (host.ok || get(OKKEY, '0') === '1') start(); else consent(function () { start(); }); };
    lang.onclick = function () { set(LANGKEY, get(LANGKEY, 'hi-IN') === 'hi-IN' ? 'en-IN' : 'hi-IN'); setBtn(); say('🎤 ' + esc(get(LANGKEY, 'hi-IN') === 'hi-IN' ? T('Speaking Hindi (English words are fine).', 'हिंदी में बोलें (अंग्रेज़ी शब्द चलेंगे)।') : T('Speaking English.', 'अंग्रेज़ी में बोलें।'))); };
    if (!V.supported() && !host.ok) { mic.title = T('This browser has no speech recognition (use Chrome or Edge)', 'इस ब्राउज़र में बोलकर टाइप नहीं (Chrome/Edge चलाएँ)'); mic.style.opacity = '.5'; }
    setBtn();
  }
  var open0 = STL.openChat; STL.openChat = function () { var r = open0.apply(this, arguments); try { attach(); } catch (e) { /* the box works without the mic */ } return r; };
})(typeof window !== 'undefined' ? window : globalThis);
