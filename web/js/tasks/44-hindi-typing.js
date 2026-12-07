// =====================================================================
//  HINDI TYPING AND HINGLISH  /  हिंदी टाइपिंग और हिंग्लिश
//  Offline, rule-based, no model:
//    STL.hindi.toDeva('kitne')            -> 'कितने'      (typing Hindi by sound in English letters)
//    STL.hindi.candidates('jaipur', dict) -> ['जयपुर', 'जैपुर', …]  (words of the open file first)
//    STL.hindi.key('जयपुर') === STL.hindi.key('jaipur')  (a loose consonant "skeleton" used to match the two scripts)
//    STL.hindi.hinglish('ajmer mein sabse zyada bikri kis saman ki', headers, cat)
//         -> { q: 'अजमेर in highest बिक्री which सामान', subs: [...] }   (fed to the question parser)
//    STL.hindi.attach(input, bar)         -> typing modes English / हिंदी (by sound) / ⌨ keyboard for any text box
// =====================================================================
(function (root) {
  'use strict';
  var STL = root.STL = root.STL || {}, H = STL.hindi = {};

  // ------------------------------------------------------------ English letters -> Devanagari
  var CONS = [['cchh', 'च्छ'], ['cch', 'च्छ'], ['chh', 'छ'], ['ksh', 'क्ष'], ['kh', 'ख'], ['gh', 'घ'], ['ch', 'च'], ['jh', 'झ'], ['Th', 'ठ'], ['th', 'थ'], ['Dh', 'ढ'], ['dh', 'ध'], ['ph', 'फ'], ['bh', 'भ'], ['Sh', 'ष'], ['sh', 'श'],
    ['k', 'क'], ['g', 'ग'], ['c', 'च'], ['j', 'ज'], ['T', 'ट'], ['t', 'त'], ['D', 'ड'], ['d', 'द'], ['N', 'ण'], ['n', 'न'], ['p', 'प'], ['f', 'फ़'], ['b', 'ब'], ['m', 'म'],
    ['y', 'य'], ['r', 'र'], ['l', 'ल'], ['v', 'व'], ['w', 'व'], ['s', 'स'], ['h', 'ह'], ['z', 'ज़'], ['q', 'क़'], ['x', 'क्स']];
  // [letters, standing alone, as a sign after a consonant]
  var VOW = [['aa', 'आ', 'ा'], ['ai', 'ऐ', 'ै'], ['au', 'औ', 'ौ'], ['ao', 'आओ', 'ाओ'], ['ou', 'औ', 'ौ'], ['ee', 'ई', 'ी'], ['ii', 'ई', 'ी'], ['oo', 'ऊ', 'ू'], ['uu', 'ऊ', 'ू'],
    ['A', 'आ', 'ा'], ['I', 'ई', 'ी'], ['U', 'ऊ', 'ू'], ['a', 'अ', ''], ['i', 'इ', 'ि'], ['u', 'उ', 'ु'], ['e', 'ए', 'े'], ['o', 'ओ', 'ो'], ['E', 'ए', 'े'], ['O', 'ओ', 'ो']];
  // a consonant joins the one before it (no vowel between) only in these common clusters; otherwise an "a" is heard between them (kitne = कितने, not कित्ने)
  var JOIN2 = { 'र': 1, 'य': 1, 'व': 1, 'ल': 1 };
  var JOIN1 = { 'स': 1, 'श': 1, 'ष': 1 }, AFTER_S = { 'त': 1, 'थ': 1, 'क': 1, 'प': 1, 'ट': 1, 'ठ': 1 };
  // common Hinglish words, written the usual way
  var WORDS = {
    mein: 'में', me: 'में', mai: 'में', hai: 'है', hain: 'हैं', ka: 'का', ki: 'की', ke: 'के', ko: 'को', se: 'से', aur: 'और', ya: 'या', kya: 'क्या', kitne: 'कितने', kitna: 'कितना', kitni: 'कितनी',
    nahi: 'नहीं', nahin: 'नहीं', sabse: 'सबसे', zyada: 'ज़्यादा', jyada: 'ज़्यादा', jada: 'ज़्यादा', kam: 'कम', kaun: 'कौन', kis: 'किस', kaunsa: 'कौन-सा', konsa: 'कौन-सा', mahine: 'महीने', mahina: 'महीना',
    saal: 'साल', sal: 'साल', ausat: 'औसत', kul: 'कुल', jila: 'ज़िला', zila: 'ज़िला', jile: 'ज़िले', zile: 'ज़िले', dikhao: 'दिखाओ', batao: 'बताओ', hisab: 'हिसाब', hisaab: 'हिसाब', anusar: 'अनुसार',
    liye: 'लिए', lie: 'लिए', wala: 'वाला', wale: 'वाले', wali: 'वाली', kab: 'कब', kahan: 'कहाँ', yeh: 'यह', ye: 'ये', woh: 'वह', wo: 'वो', hum: 'हम', aap: 'आप', kripya: 'कृपया',
    dhanyavad: 'धन्यवाद', dhanyawad: 'धन्यवाद', har: 'हर', sirf: 'सिर्फ़', keval: 'केवल', bikri: 'बिक्री', rashi: 'राशि', sankhya: 'संख्या', kyun: 'क्यों', kyon: 'क्यों', kyu: 'क्यों',
    hindi: 'हिंदी', bharat: 'भारत', accha: 'अच्छा', acha: 'अच्छा', achha: 'अच्छा', acchi: 'अच्छी', achhi: 'अच्छी', acche: 'अच्छे', achhe: 'अच्छे', bura: 'बुरा', kharab: 'ख़राब', kharaab: 'ख़राब',
    samasya: 'समस्या', shikayat: 'शिकायत', vibhag: 'विभाग', sthan: 'स्थान', pyar: 'प्यार', sthiti: 'स्थिति', rajya: 'राज्य', rajasthan: 'राजस्थान', gaon: 'गाँव', shahar: 'शहर', mandi: 'मंडी',
    fasal: 'फ़सल', kisan: 'किसान', bhav: 'भाव', daam: 'दाम', dam: 'दाम', keemat: 'कीमत', kimat: 'कीमत', vetan: 'वेतन', karmchari: 'कर्मचारी', adhikari: 'अधिकारी', yojana: 'योजना', yojna: 'योजना',
    labharthi: 'लाभार्थी', vidyalay: 'विद्यालय', chhatra: 'छात्र', prapt: 'प्राप्त', lambit: 'लंबित', nipatan: 'निपटान', aavedan: 'आवेदन', avedan: 'आवेदन', prakar: 'प्रकार', tarikh: 'तारीख़',
    mahila: 'महिला', purush: 'पुरुष', ling: 'लिंग', umar: 'उम्र', umra: 'उम्र', aayu: 'आयु', kshetra: 'क्षेत्र', tehsil: 'तहसील', panchayat: 'पंचायत', varsh: 'वर्ष', maah: 'माह', din: 'दिन',
    hafta: 'हफ़्ता', matra: 'मात्रा', kharid: 'ख़रीद', labh: 'लाभ', nuksan: 'नुकसान', kharch: 'ख़र्च', aay: 'आय', bajat: 'बजट', sabhi: 'सभी', kuch: 'कुछ', bahut: 'बहुत', kaise: 'कैसे', kar: 'कर', karo: 'करो', do: 'दो', diya: 'दिया', gaya: 'गया', tha: 'था', thi: 'थी', the: 'थे', bhi: 'भी', to: 'तो', hi: 'ही', ek: 'एक', saman: 'सामान', samaan: 'सामान'
  };
  function tokens(w) {
    var out = [], i = 0;
    while (i < w.length) {
      var m = null, k;
      for (k = 0; k < VOW.length && !m; k++) if (w.substr(i, VOW[k][0].length) === VOW[k][0]) m = { v: VOW[k], n: VOW[k][0].length };
      if (!m) for (k = 0; k < CONS.length && !m; k++) { var c = CONS[k][0]; if (w.substr(i, c.length) === c || (c.length > 1 && /[TDNS]/.test(c[0]) === false && w.substr(i, c.length).toLowerCase() === c)) m = { c: CONS[k][1], n: c.length }; }
      if (!m) { var lc = w[i].toLowerCase(); for (k = 0; k < CONS.length && !m; k++) if (CONS[k][0] === lc) m = { c: CONS[k][1], n: 1 }; }
      if (!m) { out.push({ o: w[i] }); i++; continue; }
      out.push(m); i += m.n;
    }
    return out;
  }
  // one word in English letters -> Devanagari (shortI: a final "i" stays short, as in राशि)
  H.toDeva = function (word, shortI) {
    var w = String(word || ''); if (!w || /[ऀ-ॿ]/.test(w) || !/[a-z]/i.test(w)) return w;
    var low = w.toLowerCase(); if (!shortI && WORDS[low]) return WORDS[low];
    var tk = tokens(w), out = '', prevC = false;
    for (var i = 0; i < tk.length; i++) {
      var t = tk[i], next = tk[i + 1], prev = tk[i - 1];
      if (t.o !== undefined) { out += t.o; prevC = false; continue; }
      if (t.c) {
        // "n" / "m" after a vowel and before another consonant is the nasal dot: hindi = हिंदी, sambandh = संबंध
        if ((t.c === 'न' || t.c === 'म') && i > 0 && !prevC && next && next.c && next.c !== 'य' && next.c !== 'र' && next.c !== 'ह' && !(t.c === 'म' && next.c === 'म') && !(t.c === 'न' && next.c === 'न')) { out += 'ं'; prevC = false; continue; }
        if (prevC) {
          var pc = prev.c;
          if (JOIN2[t.c] || pc === t.c || (JOIN1[pc] && AFTER_S[t.c])) out += '्';         // क्र, क्या, पत्ता, पुस्तक; otherwise कितने, सबसे
        }
        out += t.c; prevC = true;
      } else {
        var last = i === tk.length - 1, sign = t.v[2];
        if (t.v[0] === 'i' && last && prevC && !shortI) sign = 'ी';                       // a final i is usually long: ki = की, bikri = बिक्री
        if (t.v[0] === 'a' && last && prevC && !shortI && i > 1) sign = 'ा';               // and a final a is आ: zyada = ज़्यादा, kya = क्या
        out += prevC ? sign : t.v[1]; prevC = false;
      }
    }
    return out;
  };
  H.toDevaText = function (text) { return String(text || '').replace(/[A-Za-z]+/g, function (w) { return H.toDeva(w); }); };

  // ------------------------------------------------------------ a loose key that is the same for a word in either script
  var DK = { 'क': 'k', 'ख': 'k', 'क़': 'k', 'ख़': 'k', 'ग': 'g', 'घ': 'g', 'ग़': 'g', 'च': 'c', 'छ': 'c', 'ज': 'j', 'झ': 'j', 'ज़': 'j', 'ट': 't', 'ठ': 't', 'त': 't', 'थ': 't',
    'ड': 'd', 'ढ': 'd', 'द': 'd', 'ध': 'd', 'ड़': 'd', 'ढ़': 'd', 'ङ': 'n', 'ञ': 'n', 'ण': 'n', 'न': 'n', 'ं': 'n', 'ँ': 'n', 'प': 'p', 'फ': 'p', 'फ़': 'p', 'ब': 'b', 'भ': 'b', 'म': 'm',
    'य': '', 'र': 'r', 'ऋ': 'r', 'ृ': 'r', 'ल': 'l', 'व': 'v', 'श': 's', 'ष': 's', 'स': 's', 'ह': 'h' };
  H.key = function (word) {
    var w = String(word || ''), out = '';
    if (/[ऀ-ॿ]/.test(w)) { w = w.normalize ? w.normalize('NFC') : w; for (var i = 0; i < w.length; i++) { var ch = w[i]; if (w[i + 1] === '़') { ch += '़'; i++; } if (DK[ch] !== undefined) out += DK[ch]; } }
    else {
      out = w.toLowerCase().replace(/chh|ch/g, 'c').replace(/kh/g, 'k').replace(/gh/g, 'g').replace(/jh|z/g, 'j').replace(/th/g, 't').replace(/dh/g, 'd').replace(/ph|f/g, 'p').replace(/bh/g, 'b')
        .replace(/sh/g, 's').replace(/w/g, 'v').replace(/q/g, 'k').replace(/x/g, 'ks').replace(/m(?=[pb])/g, 'n').replace(/[aeiouy]/g, '').replace(/[^a-z]/g, '');
    }
    out = out.replace(/(.)\1+/g, '$1');
    return out.length >= 3 && /n$/.test(out) ? out.slice(0, -1) : out;       // a closing nasal is often not written in English letters: gehu = गेहूँ
  };
  function bare(x) { x = String(x); return x.normalize ? x.normalize('NFD').replace(/\u093C/g, '').replace(/[\u0901\u0902]/g, '').replace(/\u0942/g, '\u0941').replace(/\u0940/g, '\u093F') : x; }   // spelling variants that are one word: ू/ु, ी/ि, ँ/ं, nukta
  function lev(a, b) { a = bare(a); b = bare(b); var m = a.length, n = b.length, d = [], i, j; for (i = 0; i <= m; i++) d[i] = [i]; for (j = 0; j <= n; j++) d[0][j] = j; for (i = 1; i <= m; i++) for (j = 1; j <= n; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[m][n]; }
  // a dictionary of Devanagari words (from the open file): { byKey: { key: [word, …] } }
  H.dict = function (texts) {
    var byKey = {}, seen = {};
    (texts || []).forEach(function (t) { String(t == null ? '' : t).split(/[^ऀ-ॿ]+/).forEach(function (w) { if (w.length < 2 || seen[w]) return; seen[w] = 1; var k = H.key(w); if (k.length < 2) return; (byKey[k] = byKey[k] || []).push(w); }); });
    return { byKey: byKey, words: seen, size: Object.keys(seen).length };
  };
  // the Devanagari words a word in English letters may be, best first: the file's own words, then the spelling by sound
  H.candidates = function (roman, dict) {
    var r = String(roman || ''); if (!/^[A-Za-z]+$/.test(r)) return [];
    var main = H.toDeva(r), alt = H.toDeva(r, true), out = [], k = H.key(r);
    if (dict && k.length >= 2 && dict.byKey[k]) dict.byKey[k].slice().sort(function (a, b) { return lev(main, a) - lev(main, b); }).slice(0, 4).forEach(function (w) { out.push(w); });
    [main, alt].forEach(function (w) { if (out.indexOf(w) < 0) out.push(w); });
    if (/ai/.test(r)) { var ay = H.toDeva(r.replace(/ai/g, 'ay')); if (out.indexOf(ay) < 0) out.push(ay); }   // jaipur: जैपुर or जयपुर
    // still typing: words of the file that begin with these sounds (jaip -> जयपुर), offered after the spelling by sound
    if (dict && k.length >= 2 && r.length >= 3) Object.keys(dict.byKey).filter(function (kk) { return kk.length > k.length && kk.indexOf(k) === 0; }).slice(0, 12).forEach(function (kk) { dict.byKey[kk].forEach(function (w) { if (out.indexOf(w) < 0 && out.length < 6) out.push(w); }); });
    return out;
  };

  // ------------------------------------------------------------ Hinglish questions -> words the question parser knows
  // [pattern, replacement]: applied in order to the lower-cased question; Devanagari phrasings that mean the same are included
  var HG = [
    [/(\d[\d,.]*)\s*(saal|sal|varsh|baras|rupaye|rupay|rs|din|dino|mahine|वर्ष|साल|रुपये|दिन|महीने)?\s*(se|say|से)\s*(zyada|jyada|jada|ziada|zyaada|jyaada|adhik|upar|uper|oopar|badi|bada|bade|ज़्यादा|ज्यादा|अधिक|ऊपर|बड़ा|बड़ी|बड़े)(?![a-z])/g, ' above $1 '],
    [/(\d[\d,.]*)\s*(saal|sal|varsh|baras|rupaye|rupay|rs|din|dino|mahine|वर्ष|साल|रुपये|दिन|महीने)?\s*(se|say|से)\s*(kam|kum|neeche|niche|chhota|chota|chhoti|choti|कम|नीचे|छोटा|छोटी)(?![a-z])/g, ' below $1 '],
    [/\bsab(se|si)\s+(zyada|jyada|jada|ziada|adhik|jyaada|zyaada|badha|bada|bade|badi|upar|uper|top)\b|सबसे\s+(ज़्यादा|ज्यादा|अधिक|बड़ा|बड़ी|बड़े)/g, ' highest '],
    [/\bsab(se|si)\s+(kam|chhota|chota|chhoti|choti|neeche|niche|kum)\b|सबसे\s+(कम|छोटा|छोटी|नीचे)/g, ' lowest '],
    [/\b(?:kitna|kitni)\s+(paisa|paise|rashi|raashi|rakam|fees?|shulk|kharch|kharcha|bill|amount|income|aay|vetan|salary)\b/g, ' how much $1 '], [/\b(paisa|paise|rashi|raashi|rakam|fees?|shulk|kharch|kharcha|bill|amount|income|aay|vetan|salary)\s+(?:kitna|kitni)\b/g, ' how much $1 '],
    [/\b(kitne|kitni|kitna|kitnay|kitney)\s+(alag|alag-alag|prakar|tarah)\b|कितने\s+(अलग|प्रकार)/g, ' how many different '],
    [/\b(ke|ki|ka)?\s*(hisab|hisaab|anusar|according)\s*(se)?\b|(के|की|का)?\s*(हिसाब से|अनुसार)/g, ' by '],
    [/\bhar\s+(mahine|mahina|maheene|mahino)\b|हर\s+(महीने|माह)/g, ' monthly '], [/\bhar\s+(din|roz)\b|\b(rozana|roj)\b|हर\s+दिन/g, ' daily '], [/\bhar\s+(saal|sal|varsh)\b|हर\s+(साल|वर्ष)/g, ' trend over the years '],
    [/\b(sambandh\w*|samband\w*|rishta|rishte|relation)\b|संबंध|सम्बन्ध/g, ' relationship '], [/\b(paisa|paise|paisay|paisai)\b/g, ' money '], [/\b(umar|umr|umra)\b/g, ' age '],
    [/\bhar\s+([^\s]+)\s+(ka|ki|ke|me|mein|par)\b/g, ' by $1 '], [/हर\s+([^\s]+)\s+(का|की|के|में|पर)/g, ' by $1 '],
    [/\b(mahine|mahina|maheene|mahino|mahinon)\s*(dar|wise|war|vaar)\s*(mahine|mahina)?\b|महीने\s*(दर|वार)\s*(महीने)?/g, ' monthly trend '],
    [/\b(saal|sal|varsh|baras)\s*(dar|wise|war|vaar)\s*(saal|sal)?\b|साल\s*(दर|वार)\s*(साल)?/g, ' trend over the years '],
    [/\b(pratishat|pratisat|pratishath|percent)\b/g, ' percentage '], [/\b(anupat)\b/g, ' ratio '],
    [/\b(rujhan|trend|badhat|ghatat|samay ke saath|samay ke sath|time ke saath)\b|रुझान|समय के साथ/g, ' trend '],
    [/\b(asamanya|ajeeb|ajib|gadbad|galat value|galat entry|alag hatke)\b|असामान्य|गड़बड़/g, ' unusual values '],
    [/\b(purvanuman|poorvanuman|aage kya hoga|agle mahine|agle mahino|bhavishya)\b|पूर्वानुमान|आगे क्या होगा|अगले महीने/g, ' forecast '],
    [/\b(saransh|saar|nichod|khulasa)\b|सारांश|निचोड़/g, ' key findings '],
    [/\b(samooh|samuh|milte julte|milte-julte)\b|मिलते-जुलते|समूह बनाओ/g, ' clusters '],
    [/\b(bhavna|bhavana|sentiment|feeling|achhi buri|positive negative)\b|भावना/g, ' sentiment of the comments '],
    [/\b(dohra|dohraav|dohrav|do baar|duplicate|repeat)\b|दोहराव|दो बार/g, ' duplicate '],
    [/\b(khali|khaali|bhara nahi|empty|blank)\b|खाली/g, ' empty '],
    [/\b(kyun|kyon|kyu|kyo|kis wajah se|kis karan|kaaran|karan|wajah|kya asar|kya prabhav|kisse judi|kisse juda)\b/g, ' why '],
    [/\b(madhyika|median)\b/g, ' median '], [/\b(ausat|aausat|avg|average|mean|aosat)\b/g, ' average '],
    [/\bkul\s+(kitne|kitni|kitna|kitnay|kitney)\b/g, ' how many '],                                     // “kul kitne karmachari” = how many (not a total)
    [/\b(kul|jod|yog|total|sum|kul milake|kul mila kar|kulyog)\b/g, ' total '],
    // people, pay, gender and dates, the words an office file is asked about
    [/\b(jile|zile|jila|zila|zilon|jilon)\b/g, ' district '], [/\bnaam\b/g, ' name '], [/\bsankhya\b/g, ' how many '], [/\b(sabhi|saare|sare|sabko)\b/g, ' all '], [/\b([a-z])\s+se\s+([a-z])\b/g, '$1 to $2'],
    [/\b(karmachari|karamchari|karmchari|karmachariyon|karmchariyon|karamchariyon|mulazim|mulazimon|kaamgaar|kamgar|vyakti|vyaktiyon|sadasya|sadasyon|logon|log|jawan|jawano|adhikari|adhikariyon)\b/g, ' employees '],
    [/\b(vetan|vetanman|tankhwah|tankhwa|tankhaah|tankha|pagar|pagaar)\b/g, ' salary '],
    [/\b(mahila|mahilayen|mahilaye|mahilayein|mahilao|mahilaon|mahilayon|aurat|auraten|auraton|ladki|ladkiyan|ladkiyon|stree)\b/g, ' female '], [/\b(purush|purushon|mard|ladka|ladke)\b/g, ' male '],
    [/\bsab(?:se|si)\s+(?:purana|purane|puraana|pehla|pehle|pahla)\b/g, ' oldest '], [/\bsab(?:se|si)\s+(?:naya|nayi|naye|nava|aakhri|akhri|latest)\b/g, ' newest '],
    [/\b(?:ke|se)\s+(?:baad|bad)\b/g, ' after '], [/\b(?:ke|se)\s+(?:pehle|pahle|purv)\b/g, ' before '],
    [/\b(?:bharti|bhartee|bharti|bhart|join|joined|niyukt|niyukti|nियुक्त)\s+(?:hue|huye|hue\s+hain|hua|huwe|kiye\s+gaye|kiye\s+gye)\b/g, ' joined '],
    [/\b(kitne|kitni|kitna|kitnay|kitney|ginti|gino|ginती)\b/g, ' how many '],
    [/\b(kaunsa|konsa|kaun sa|kon sa|kaun si|kaunsi|konsi|kaun se|kaun|kon|kis|kisne|kiska|kiski|kiske)\b/g, ' which '],
    [/\b(panktiyan|panktiyaan|pankti|panktiyon|rows|record|records|entries|entry|line|lines)\b/g, ' rows '],
    [/\b(jahan|jaha|jisme|jismein|jinka|jinki|jinke|jinme|jinmein|jo)\b/g, ' where '],
    [/\b(sirf|keval|kewal|only|bas)\b|सिर्फ़|सिर्फ|केवल/g, ' only '],
    [/\b(chart|graph|grafh|chitra|diagram)\s*(banao|bana do|dikhao|dikhaiye|banaiye|bana kar dikhao)?\b|चार्ट|ग्राफ़|ग्राफ/g, ' chart '],
    [/\b(mahine|mahina|maheena|mahino)\b/g, ' month '], [/\b(saal|sal|varsh)\b/g, ' year '],
    [/\b(aur)\b/g, ' and '], [/\b(ya)\b/g, ' or '], [/\b(nahi|nahin|nai|na)\b/g, ' not '],
    [/\b(me|mein|mai|main|mei)\b/g, ' in '],
    [/\b(dikhao|batao|bataiye|dikhaiye|bataye|dikhaye|chahiye|do|karo|kijiye|kariye|banao|bana do|nikalo|nikaliye|pata karo|janna hai|jaanna hai|samjhao|please|plz|zara|jara)\b/g, ' '],
    [/\b(ka|ki|ke|ko|se|hai|hain|he|tha|the|thi|kya|bhi|to|hi|wala|wale|wali|liye|lie|kar|ek|yeh|ye|woh|wo|ab|abhi|is|us|iska|uska|iski|uski|iske|uske|mujhe|hume|hamein|apna|apne|mila|mile|milti|laga|lagi|lage|gaya|gayi|gaye|aayi|aaya|aaye|hua|hui|hue|ilake|ilaka|pe)\b/g, ' ']
  ];
  var KEEPW = { highest: 1, lowest: 1, how: 1, many: 1, different: 1, by: 1, monthly: 1, trend: 1, over: 1, the: 1, years: 1, unusual: 1, values: 1, forecast: 1, key: 1, findings: 1, clusters: 1, sentiment: 1, of: 1, comments: 1, duplicate: 1, empty: 1, why: 1,
    median: 1, average: 1, total: 1, which: 1, rows: 1, where: 1, only: 1, chart: 1, month: 1, year: 1, and: 1, or: 1, not: 1, 'in': 1 };
  // the words of the open file in Latin letters (so "district" or "Ajmer" in an English file are never re-spelled)
  function latinWords(headers, cat) {
    var w = {};
    (headers || []).forEach(function (h) { String(h).toLowerCase().split(/[^a-z0-9]+/).forEach(function (x) { if (x) w[x] = 1; }); });
    (cat || []).forEach(function (c) { (c.vals || []).slice(0, 400).forEach(function (v) { String(v).toLowerCase().split(/[^a-z0-9]+/).forEach(function (x) { if (x) w[x] = 1; }); }); });
    return w;
  }
  H.fileDict = function (headers, cat) {
    var texts = (headers || []).slice(); (cat || []).forEach(function (c) { (c.vals || []).slice(0, 400).forEach(function (v) { texts.push(v); }); });
    return H.dict(texts);
  };
  // does this look like Hinglish (Hindi words in English letters)?
  var HINT = /\b(karmachari|karamchari|karmchari|mulazim|vetan|tankhwah|tankha|pagar|mahila|purush|logon|log|bhart|bharti|purana|naya|baad|pehle|pahle|kitne|kitni|kitna|sabse|zyada|jyada|kaun|kaunsa|konsa|kya|mein|hai|hain|ka|ki|ke|ko|se|ausat|kul|hisab|hisaab|anusar|dikhao|batao|mahine|mahina|saal|kyun|kyon|kis|jahan|jisme|sirf|khali|wala|wali|wale|liye|aur|nahi|nahin|bikri|rashi|zila|jila)\b/i;
  H.isHinglish = function (q) { var m = String(q || '').toLowerCase().match(new RegExp(HINT.source, 'gi')); return !!(m && m.length >= 1 && /[a-z]/i.test(q)); };
  // a word that is itself Hinglish phrasing (asamanya, purvanuman, kitne …) is never taken for a name in the file
  var PHRASE = {};
  function isPhrase(w) { if (PHRASE[w] === undefined) PHRASE[w] = HG.some(function (p) { p[0].lastIndex = 0; var hit = p[0].test(' ' + w + ' '); p[0].lastIndex = 0; return hit; }); return PHRASE[w]; }
  // words with the same meaning that office files use for the same column (umar / aayu, tarikh / tithi / dinank)
  var SAME = [['आयु', 'उम्र', 'उमर', 'वय'], ['तिथि', 'दिनांक', 'तारीख', 'तारीख़'], ['जिला', 'ज़िला', 'जनपद'], ['राशि', 'रकम', 'रक़म'], ['वेतन', 'तनख्वाह', 'तनख़्वाह', 'पगार'],
    ['स्थिति', 'हालत', 'स्टेटस'], ['पद', 'ओहदा'], ['विभाग', 'महकमा'], ['पुरुष', 'आदमी'], ['महिला', 'औरत', 'स्त्री']];
  var SAME_LAT = { chai: 'चाय', chay: 'चाय', chini: 'चीनी', cheeni: 'चीनी', dal: 'दाल', daal: 'दाल', chawal: 'चावल', chaval: 'चावल', gehun: 'गेहूं', gehu: 'गेहूं', doodh: 'दूध', dudh: 'दूध', jeera: 'जीरा', jira: 'जीरा', sarson: 'सरसों', sarso: 'सरसों', chana: 'चना', bajra: 'बाजरा', umar: 'उम्र', umr: 'उम्र', umra: 'उम्र', aayu: 'आयु', ayu: 'आयु', aayuu: 'आयु', tarikh: 'तारीख', tareekh: 'तारीख', tarik: 'तारीख', dinank: 'दिनांक', tithi: 'तिथि', tithee: 'तिथि',
    asweekrit: 'अस्वीकृत', asvikrit: 'अस्वीकृत', aswikrit: 'अस्वीकृत', asweekrut: 'अस्वीकृत', asvikrut: 'अस्वीकृत', asvikar: 'अस्वीकार', aswikar: 'अस्वीकार', nirast: 'निरस्त', nirasth: 'निरस्त', kharij: 'खारिज', khaarij: 'खारिज',
    sweekrit: 'स्वीकृत', svikrit: 'स्वीकृत', swikrit: 'स्वीकृत', sweekrut: 'स्वीकृत', manjoor: 'मंजूर', manjur: 'मंजूर', lambit: 'लंबित', nistarit: 'निस्तारित', purush: 'पुरुष', mahila: 'महिला', mahilaon: 'महिला',
    rakam: 'रकम', raqam: 'रकम', tankhwah: 'तनख्वाह', tankha: 'तनख्वाह', pagar: 'पगार', vetan: 'वेतन', vetn: 'वेतन', halat: 'हालत', status: 'स्टेटस', janpad: 'जनपद', aadmi: 'आदमी', aurat: 'औरत' };
  // English office words asked about a Hindi file ("average basic salary by department")
  var EN_HI = { department: 'विभाग', dept: 'विभाग', departments: 'विभाग', district: 'जिला', districts: 'जिला', post: 'पद', designation: 'पद', salary: 'वेतन', pay: 'वेतन', basic: 'मूल', name: 'नाम',
    employee: 'कर्मचारी', employees: 'कर्मचारी', staff: 'कर्मचारी', date: 'तिथि', appointment: 'नियुक्ति', joining: 'नियुक्ति', leave: 'अवकाश', leaves: 'अवकाश', days: 'दिवस', scheme: 'योजना', schemes: 'योजना',
    status: 'स्थिति', amount: 'राशि', age: 'आयु', gender: 'लिंग', block: 'ब्लॉक', village: 'गाँव', villages: 'गाँव', application: 'आवेदन', applications: 'आवेदन', applicant: 'आवेदक', applicants: 'आवेदक',
    category: 'श्रेणी', caste: 'जाति', allowance: 'भत्ता', dearness: 'महंगाई', tehsil: 'तहसील', office: 'कार्यालय', officer: 'अधिकारी', remarks: 'टिप्पणी', remark: 'टिप्पणी', sanctioned: 'स्वीकृत', approved: 'स्वीकृत',
    rejected: 'निरस्त', pending: 'लंबित', male: 'पुरुष', female: 'महिला', budget: 'बजट', expenditure: 'व्यय', expense: 'व्यय', income: 'आय', code: 'कोड', marks: 'अंक', student: 'छात्र', students: 'छात्र', school: 'विद्यालय', class: 'कक्षा', farmer: 'किसान', farmers: 'किसान' };
  H.enHi = EN_HI;
  function partIn(word, dict) { var w = null; Object.keys(dict.words).some(function (x) { if (x.indexOf(word) === 0 && x.length <= word.length + 3) { w = x; return true; } return false; }); return w; }   // कर्मचारी → कर्मचारियों
  function sameIn(word, dict) {
    if (dict.words[word]) return word;
    for (var i = 0; i < SAME.length; i++) if (SAME[i].indexOf(word) >= 0) for (var j = 0; j < SAME[i].length; j++) if (dict.words[SAME[i][j]]) return SAME[i][j];
    return null;
  }
  // the word of the open file that a word in English letters stands for, or null
  H.fileWord = function (w, dict) {
    var r = fileWord1(w, dict); if (r || w.length < 5) return r;
    var alts = [w.replace(/aon$/, 'a'), w.replace(/iyon$/, 'i'), w.replace(/on$/, ''), w.replace(/ein$/, '')];        // balikaon = बालिका, mahilayein = महिला
    for (var i = 0; i < alts.length; i++) if (alts[i] !== w && alts[i].length >= 4 && (r = fileWord1(alts[i], dict))) return r;
    return null;
  };
  function fileWord1(w, dict) {
    if (!dict || !dict.size) return null;
    var hit = EN_HI[w] ? sameIn(EN_HI[w], dict) || partIn(EN_HI[w], dict) : null;
    if (hit) return hit;
    if (EN_HI[w]) return null;                                                    // an English word whose Hindi the file does not use: left as it is
    var main = H.toDeva(w), alt = H.toDeva(w, true); hit = sameIn(main, dict) || sameIn(alt, dict);
    if (hit) return hit;
    if (SAME_LAT[w] && (hit = sameIn(SAME_LAT[w], dict))) return hit;
    if (SAME_LAT[w] && /[ऀ-ॿ]/.test(SAME_LAT[w]) && /^(a|as|asw|asv|nir|khar|manj)/.test(w) && !dict.words[SAME_LAT[w]]) return SAME_LAT[w];   // a known office word the file does not have: its Hindi spelling (the parser maps अस्वीकृत to निरस्त)
    if (/^[aeiou]/.test(w)) { var k0 = H.key(w), l0 = k0.length >= 2 ? dict.byKey[k0] : null; if (l0 && l0.every(function (x) { return !/^[अआइईउऊएऐओऔ]/.test(x); })) return null; }   // asweekrit is not स्वीकृत: a word that starts with a vowel needs one that does
    var k = H.key(w), list = k.length >= 2 ? dict.byKey[k] : null;
    if (!list || !list.length) return null;
    var endC = !/[aeiou]$/.test(w), tail = function (a) { return endC === /[\u093E-\u094C]$/.test(a) ? 0.5 : 0; };   // sweekrit = स्वीकृत, not स्वीकृति
    var best = list.slice().sort(function (a, b) { return lev(main, a) + tail(a) - lev(main, b) - tail(b); })[0], d = lev(main, best);
    // a close spelling, or the same four-plus consonants in order (sweekrit = स्वीकृत) — but a Hinglish phrasing word only when almost exact
    var uniq = list.length === 1 && w.length >= 5;          // the only word of the file with this sound (samanya = सामान्य): a looser spelling is accepted
    var ok = d <= Math.max(1, Math.floor(best.length / 3)) || (k.length >= 4 && d <= Math.ceil(best.length / 2)) || (uniq && d <= Math.ceil(best.length * 0.65));
    return ok && (!HINT.test(w) || d <= 1) ? best : null;
  }
  // a Hinglish phrasing word typed with one slip (kitns, kult, jyda, salar) is read as the word it nearly is — never a word of the file or one the parser knows
  var TYPO_TARGETS = ['kitne', 'kitni', 'kitna', 'zyada', 'jyada', 'jinki', 'jinke', 'jiski', 'jiske', 'karmachari', 'salary', 'batao', 'dikhao'];
  function fixSlips(q, lat) {
    return q.replace(/[a-z]+/g, function (w) {
      if (w.length < 4 || lat[w] || KEEPW[w] || isPhrase(w) || (STL.ask && STL.ask.knownWord && STL.ask.knownWord(w))) return w;
      if (w.length === 4 && w.slice(0, 3) === 'kul' && w !== 'kuli') return 'kul';                       // kult = kul
      var best = null, bd = 9; TYPO_TARGETS.forEach(function (t) { if (t[0] !== w[0] || Math.abs(t.length - w.length) > 1) return; var d = lev(w, t); if (d < bd) { bd = d; best = t; } });
      return best && bd === 1 && w.length >= 5 ? best : w;
    });
  }
  H.hinglish = function (question, headers, cat) {
    var q0 = String(question || ''), subs = [], lat = latinWords(headers, cat), dict = H.fileDict(headers, cat), hasDeva = dict.size > 0;
    var q = ' ' + q0.toLowerCase().replace(/[?!।,]+/g, ' ').replace(/\b(?!mahin|saal|varsh|baras)([a-z]{3,}?)e?(?:wise|war|vaar)\b/g, ' by $1 ') + ' ';        // blockwise, zilewar = by block, by zila
    q = fixSlips(q, lat);
    // 1. names from the file first: a Hinglish word that is the sound of a Devanagari column name or value becomes that word
    q = q.replace(/[a-z]+/g, function (w) {
      if (lat[w] || w.length < 3) return w;
      if (hasDeva && !isPhrase(w)) {
        var hit = H.fileWord(w, dict);
        if (hit) { subs.push({ from: w, to: hit }); return hit; }
      }
      return w;
    });
    // 2. Hinglish phrasing -> the parser's words (a word of the file is never touched: it has been replaced or is in Latin letters)
    HG.forEach(function (p) { q = q.replace(p[0], function (m) { var a = arguments, t = p[1].replace(/\$1/g, a[1] || ''); var words = m.trim().split(/\s+/); if (words.length === 1 && lat[words[0]] && !KEEPW[words[0]] && !/^\s*(by|in|of|and|or)\s*$/.test(t)) return m; return t; }); });
    q = q.replace(/\s+/g, ' ').trim();
    // 3. word order: Hindi puts the verb last and "which" late; the parser reads words, not order, so only tidy obvious pairs
    q = q.replace(/\bby (\S+) (highest|lowest)\b/, '$2 by $1');
    // words in English letters that are neither a word of the file nor one the parser knows: said, not silently dropped (gehu in a file that has no such word)
    var left = hasDeva ? (q.match(/[a-z]{4,}/g) || []).filter(function (w) { return !lat[w] && !KEEPW[w] && !(STL.ask && STL.ask.knownWord && STL.ask.knownWord(w)) && !/^(highest|lowest|average|median|total|count|rows|percentage|ratio|trend|where|which|year|month|only|chart|each|every|different|many|monthly|forecast|clusters|findings|unusual|values|sentiment|comments|over|years|duplicate|empty|give|gave|most|this|that|file|there|with|falling|rising|show|summary|data|tell|about|what|should|first|look|interesting|compare|versus|between|best|worst|biggest|smallest|least|when|does|from|than|more|less|then|also|please|display|list|have|were|will|would|could|going|went|goes|grew|rose|fell|why|because|reason|insights?|overview|january|february|march|april|june|july|august|september|october|november|december)$/.test(w); }) : [];
    return { q: q, subs: subs, left: left, changed: q !== q0.trim().toLowerCase() };
  };
})(typeof window !== 'undefined' ? window : globalThis);

// =====================================================================
//  typing box: English / हिंदी by sound / ⌨ keyboard
// =====================================================================
(function (root) {
  'use strict';
  var STL = root.STL, H = STL.hindi;
  if (!root.document || !STL.ui) return;
  var U = STL.ui, T = U.T, esc = U.esc;
  var KEYS = [
    ['अ', 'आ', 'इ', 'ई', 'उ', 'ऊ', 'ए', 'ऐ', 'ओ', 'औ', 'ऋ'],
    ['ा', 'ि', 'ी', 'ु', 'ू', 'े', 'ै', 'ो', 'ौ', 'ं', 'ँ', 'ः', '्', '़'],
    ['क', 'ख', 'ग', 'घ', 'च', 'छ', 'ज', 'झ', 'ट', 'ठ', 'ड', 'ढ', 'ण'],
    ['त', 'थ', 'द', 'ध', 'न', 'प', 'फ', 'ब', 'भ', 'म', 'य', 'र', 'ल', 'व'],
    ['श', 'ष', 'स', 'ह', 'क्ष', 'त्र', 'ज्ञ', 'श्र', 'ड़', 'ढ़', 'ज़', 'फ़', '।'],
    ['०', '१', '२', '३', '४', '५', '६', '७', '८', '९']
  ];
  function getMode() { try { return localStorage.getItem('stl_type_mode') || 'en'; } catch (e) { return 'en'; } }
  function setMode(m) { try { localStorage.setItem('stl_type_mode', m); } catch (e) {} }
  function insert(inp, text) {
    var a = inp.selectionStart == null ? inp.value.length : inp.selectionStart, b = inp.selectionEnd == null ? a : inp.selectionEnd;
    inp.value = inp.value.slice(0, a) + text + inp.value.slice(b); inp.selectionStart = inp.selectionEnd = a + text.length; inp.dispatchEvent(new Event('input', { bubbles: true }));
  }
  // the English-letter word just before the cursor
  function wordAt(inp) { var a = inp.selectionStart == null ? inp.value.length : inp.selectionStart, m = /[A-Za-z]+$/.exec(inp.value.slice(0, a)); return m ? { start: a - m[0].length, end: a, w: m[0] } : null; }
  function replaceWord(inp, wd, text) { inp.value = inp.value.slice(0, wd.start) + text + inp.value.slice(wd.end); var p = wd.start + text.length; inp.selectionStart = inp.selectionEnd = p; }

  // attach(input, holder, opts) -> { flush(), mode(), setDict(dict) }
  H.attach = function (inp, holder, opts) {
    opts = opts || {}; var mode = opts.mode || getMode(), dict = opts.dict || null, sugg = [];   // opts.mode: start in this mode; opts.local: do not remember mode changes (grid cells)
    holder.innerHTML = '<div class="hk-bar"><span class="hk-modes" role="group" aria-label="' + esc(T('Typing', 'टाइपिंग')) + '">' +
      '<button type="button" class="hk-m" data-m="en">ABC</button><button type="button" class="hk-m" data-m="hi" title="' + esc(T('Type Hindi by sound in English letters: kitne → कितने', 'अंग्रेज़ी अक्षरों में आवाज़ से हिंदी लिखें: kitne → कितने')) + '">अ ' + T('Hindi', 'हिंदी') + '</button>' +
      '<button type="button" class="hk-m" data-m="kb" title="' + esc(T('Hindi keyboard on screen', 'स्क्रीन पर हिंदी कीबोर्ड')) + '">⌨</button></span><span class="hk-sug"></span></div><div class="hk-kb" style="display:none"></div>';
    var bar = holder.querySelector('.hk-bar'), sugEl = holder.querySelector('.hk-sug'), kb = holder.querySelector('.hk-kb');
    kb.innerHTML = KEYS.map(function (row) { return '<div class="hk-row">' + row.map(function (k) { return '<button type="button" class="hk-k" data-k="' + k + '">' + k + '</button>'; }).join('') + '</div>'; }).join('') +
      '<div class="hk-row"><button type="button" class="hk-k hk-wide" data-k=" ">' + T('space', 'स्पेस') + '</button><button type="button" class="hk-k" data-del="1">⌫</button></div>';
    function paint() {
      bar.querySelectorAll('.hk-m').forEach(function (b) { var on = b.dataset.m === mode || (b.dataset.m === 'hi' && mode === 'kb'); b.classList.toggle('on', b.dataset.m === 'kb' ? mode === 'kb' : on); });
      kb.style.display = mode === 'kb' ? '' : 'none'; inp.setAttribute('lang', mode === 'en' ? 'en' : 'hi'); showSug();
    }
    function showSug() {
      var wd = mode === 'en' ? null : wordAt(inp); sugg = wd ? H.candidates(wd.w, dict) : [];
      sugEl.innerHTML = sugg.length ? sugg.slice(0, 5).map(function (c, i) { return '<button type="button" class="hk-s' + (i ? '' : ' first') + '" data-s="' + i + '">' + esc(c) + '</button>'; }).join('') + '<small class="hk-hint">' + T('space = first', 'स्पेस = पहला') + '</small>' : '';
      sugEl.querySelectorAll('[data-s]').forEach(function (b) { b.onmousedown = function (e) { e.preventDefault(); var w2 = wordAt(inp); if (w2) { replaceWord(inp, w2, sugg[+b.dataset.s] + ' '); showSug(); inp.focus(); } }; });
    }
    function convert() { if (mode === 'en') return false; var wd = wordAt(inp); if (!wd) return false; var c = H.candidates(wd.w, dict); if (!c.length) return false; replaceWord(inp, wd, c[0]); return true; }
    bar.querySelectorAll('.hk-m').forEach(function (b) { b.onclick = function () { mode = b.dataset.m === 'kb' && mode === 'kb' ? 'hi' : b.dataset.m; if (!opts.local) setMode(mode); paint(); inp.focus(); }; });
    kb.querySelectorAll('.hk-k').forEach(function (b) { b.onmousedown = function (e) { e.preventDefault(); if (b.dataset.del) { var a = inp.selectionStart || 0; if (a > 0) { inp.value = inp.value.slice(0, a - 1) + inp.value.slice(a); inp.selectionStart = inp.selectionEnd = a - 1; } } else insert(inp, b.dataset.k); inp.focus(); }; });
    // listen before the box's own Enter handler: the word being typed is changed to Hindi first
    inp.addEventListener('keydown', function (e) {
      if (mode === 'en') return;
      if (e.key === ' ' || e.key === ',' || e.key === '?' || e.key === '।') { if (convert()) { if (e.key === ' ') { e.preventDefault(); insert(inp, ' '); } } showSug(); }
      else if (e.key === 'Enter') { convert(); sugEl.innerHTML = ''; }
    }, true);
    inp.addEventListener('input', showSug);
    paint();
    return { flush: function () { convert(); sugEl.innerHTML = ''; }, mode: function () { return mode; }, setDict: function (d) { dict = d; } };
  };
})(typeof window !== 'undefined' ? window : globalThis);
