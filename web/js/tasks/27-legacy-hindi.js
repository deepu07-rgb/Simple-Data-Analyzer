// =====================================================================
//  OLD HINDI FONTS: Kruti Dev 010 / DevLys 010  <->  Unicode
//  Offices typed Hindi for years in Kruti Dev or DevLys: the file holds English keyboard characters
//  ("t;iqj") that only look like Hindi in that font. Nothing can search, sort, match or understand
//  them until they are turned into real Unicode Hindi ("जयपुर"). DevLys 010 uses the same character
//  codes as Kruti Dev 010 for typed text, so one table serves both.
//  STL.legacy.toUnicode(s), STL.legacy.fromUnicode(s), STL.legacy.looks(s) (is this Kruti Dev text?),
//  STL.legacy.columns(H, R) (which columns hold it). The old global functions are replaced by these.
// =====================================================================
(function (root) {
  'use strict';
  var STL = root.STL = root.STL || {};

  // Kruti Dev 010 -> Unicode, longest first where order matters (the classic published table, checked word by word).
  var K = [
    ['ñ', '॰'], ['Q+Z', 'QZ+'], ['sas', 'sa'], ['aa', 'a'], [')Z', 'र्द्ध'], ['ZZ', 'Z'], ['‘', '"'], ['’', '"'], ['“', "'"], ['”', "'"],
    ['å', '०'], ['ƒ', '१'], ['„', '२'], ['…', '३'], ['†', '४'], ['‡', '५'], ['ˆ', '६'], ['‰', '७'], ['Š', '८'], ['‹', '९'],
    ['¶+', 'फ़्'], ['d+', 'क़'], ['[+k', 'ख़'], ['[+', 'ख़्'], ['x+', 'ग़'], ['T+', 'ज़्'], ['t+', 'ज़'], ['M+', 'ड़'], ['<+', 'ढ़'], ['Q+', 'फ़'], [';+', 'य़'], ['j+', 'ऱ'], ['u+', 'ऩ'],
    ['Ùk', 'त्त'], ['Ù', 'त्त्'], ['ä', 'क्त'], ['–', 'दृ'], ['—', 'कृ'], ['é', 'न्न'], ['™', 'न्न्'], ['=kk', '=k'], ['f=k', 'f='],
    ['à', 'ह्न'], ['á', 'ह्य'], ['â', 'हृ'], ['ã', 'ह्म'], ['ºz', 'ह्र'], ['º', 'ह्'], ['í', 'द्द'], ['{k', 'क्ष'], ['{', 'क्ष्'], ['=', 'त्र'], ['«', 'त्र्'],
    ['Nî', 'छ्य'], ['Vî', 'ट्य'], ['Bî', 'ठ्य'], ['Mî', 'ड्य'], ['<î', 'ढ्य'], ['|', 'द्य'], ['K', 'ज्ञ'], ['}', 'द्व'],
    ['J', 'श्र'], ['Vª', 'ट्र'], ['Mª', 'ड्र'], ['<ªª', 'ढ्र'], ['Nª', 'छ्र'], ['Ø', 'क्र'], ['Ý', 'फ्र'], ['nzZ', 'र्द्र'], ['æ', 'द्र'], ['ç', 'प्र'], ['Á', 'प्र'], ['xz', 'ग्र'], ['#', 'रु'], [':', 'रू'],
    ['v‚', 'ऑ'], ['vks', 'ओ'], ['vkS', 'औ'], ['vk', 'आ'], ['v', 'अ'], ['b±', 'ईं'], ['Ã', 'ई'], ['bZ', 'ई'], ['b', 'इ'], ['m', 'उ'], ['Å', 'ऊ'], [',s', 'ऐ'], [',', 'ए'], ['\uE002', 'ऋ'],
    ['ô', 'क्क'], ['d', 'क'], ['Dk', 'क'], ['D', 'क्'], ['[k', 'ख'], ['[', 'ख्'], ['x', 'ग'], ['Xk', 'ग'], ['X', 'ग्'], ['Ä', 'घ'], ['?k', 'घ'], ['?', 'घ्'], ['³', 'ङ'],
    ['p', 'च'], ['Pk', 'च'], ['P', 'च्'], ['N', 'छ'], ['t', 'ज'], ['Tk', 'ज'], ['T', 'ज्'], ['>', 'झ'], ['÷', 'झ्'], ['¥', 'ञ'],
    ['ê', 'ट्ट'], ['ë', 'ट्ठ'], ['V', 'ट'], ['B', 'ठ'], ['ì', 'ड्ड'], ['ï', 'ड्ढ'], ['M', 'ड'], ['<', 'ढ'], ['.k', 'ण'], ['.', 'ण्'],
    ['r', 'त'], ['Rk', 'त'], ['R', 'त्'], ['Fk', 'थ'], ['F', 'थ्'], [')', 'द्ध'], ['n', 'द'], ['/k', 'ध'], ['èk', 'ध'], ['/', 'ध्'], ['Ë', 'ध्'], ['è', 'ध्'], ['u', 'न'], ['Uk', 'न'], ['U', 'न्'],
    ['i', 'प'], ['Ik', 'प'], ['I', 'प्'], ['Q', 'फ'], ['¶', 'फ्'], ['c', 'ब'], ['Ck', 'ब'], ['C', 'ब्'], ['Hk', 'भ'], ['H', 'भ्'], ['e', 'म'], ['Ek', 'म'], ['E', 'म्'],
    [';', 'य'], ['¸', 'य्'], ['j', 'र'], ['y', 'ल'], ['Yk', 'ल'], ['Y', 'ल्'], ['G', 'ळ'], ['o', 'व'], ['Ok', 'व'], ['O', 'व्'],
    ["'k", 'श'], ["'", 'श्'], ['"k', 'ष'], ['"', 'ष्'], ['l', 'स'], ['Lk', 'स'], ['L', 'स्'], ['g', 'ह'],
    ['È', 'ीं'], ['z', '्र'],
    ['Ì', 'द्द'], ['Í', 'ट्ट'], ['Î', 'ट्ठ'], ['Ï', 'ड्ड'], ['Ñ', 'कृ'], ['Ò', 'भ'], ['Ó', '्य'], ['Ô', 'ड्ढ'], ['Ö', 'झ्'], ['Ü', 'श्'],
    ['‚', 'ॉ'], ['ks', 'ो'], ['kS', 'ौ'], ['k', 'ा'], ['h', 'ी'], ['q', 'ु'], ['w', 'ू'], ['`', 'ृ'], ['s', 'े'], ['S', 'ै'],
    ['a', 'ं'], ['¡', 'ँ'], ['%', 'ः'], ['W', 'ॉ'], ['•', 'ऽ'], ['·', 'ऽ'], ['~j', '्र'], ['~', '्'], ['\\', '?'], ['+', '़'],
    ['^', '‘'], ['*', '’'], ['Þ', '“'], ['ß', '”'], ['¼', '('], ['½', ')'], ['¿', '{'], ['À', '}'], ['¾', '='], ['A', '।'], ['&', '-'], ['Œ', '॰'], [']', ','], ['@', '/']
  ];
  // the reverse table: for each Unicode piece the plainest Kruti Dev spelling (ASCII first, then shortest)
  var REV = (function () {
    var best = {};
    K.forEach(function (p) {
      var k = p[0], u = p[1];
      if (/[A-Za-z]/.test(u) || /^[=f]/.test(u) || u === k) return;            // helper rows, not real letters
      var ascii = /^[\x20-\x7e]+$/.test(k), cur = best[u];
      if (!cur || (ascii && !cur.ascii) || (ascii === cur.ascii && k.length < cur.k.length)) best[u] = { k: k, ascii: ascii };
    });
    // a few letters have a plainer everyday spelling than the table's first one
    best['ख़'] = { k: '[+k' }; best['ॉ'] = { k: 'kW' }; delete best['कृ']; delete best['दृ']; best['ध'] = { k: '/k' }; best['ध्'] = { k: '/' };
    best['प्र'] = { k: 'iz' }; best['ई'] = { k: 'bZ' }; best['त्त'] = { k: 'Ùk' }; best['श्'] = { k: "'" };
    best['०'] = { k: '0' }; best['१'] = { k: '1' }; best['२'] = { k: '2' }; best['३'] = { k: '3' }; best['४'] = { k: '4' };
    best['५'] = { k: '5' }; best['६'] = { k: '6' }; best['७'] = { k: '7' }; best['८'] = { k: '8' }; best['९'] = { k: '9' };
    delete best['॰']; delete best['‘']; delete best['’']; delete best['“']; delete best['”']; delete best['('];
    delete best[')']; delete best['{']; delete best['}']; delete best['-']; delete best[',']; delete best['/']; delete best['?'];
    return Object.keys(best).filter(function (u) { return /[\u0900-\u097F]/.test(u); }).map(function (u) { return [u, best[u].k]; }).sort(function (a, b) { return b[0].length - a[0].length; });
  })();

  var CONS = '[\\u0915-\\u0939\\u0958-\\u095F]';                          // a consonant (with the nukta forms)
  var MATRA = /[ा-ौंँः़ॅ]/;                          // vowel signs and marks that sit after a consonant
  function isCons(ch) { return !!ch && /[\u0915-\u0939\u0958-\u095F]/.test(ch); }

  function toUnicode(str) {
    if (str == null) return str;
    var s = String(str);
    if (!s || /[ऀ-ॿ]/.test(s) && !/[A-Za-z]{2}/.test(s)) return s;             // already Unicode
    var F = '';
    s = s.replace(/Ç/g, F + 'Ç').replace(/f/g, F);                           // ि is typed BEFORE its consonant
    for (var i = 0; i < K.length; i++) if (s.indexOf(K[i][0]) >= 0) s = s.split(K[i][0]).join(K[i][1]);
    s = s.replace(/Ç/g, '');
    // reph: Kruti Dev types "Z" AFTER the consonant (and its vowel signs) that Unicode writes after र्
    var out = s.split(''), guard = 0;
    for (var z = out.indexOf('Z'); z >= 0 && guard++ < 10000; z = out.indexOf('Z')) {
      var j = z - 1;
      while (j >= 0 && (MATRA.test(out[j]) || out[j] === F)) j--;
      while (j >= 2 && out[j - 1] === '्' && isCons(out[j - 2])) j -= 2;         // back over a half-letter cluster
      if (j < 0 || !isCons(out[j])) { out.splice(z, 1); continue; }
      out.splice(z, 1); out.splice(j, 0, 'र', '्');
    }
    s = out.join('');
    // ि: move it after the whole consonant cluster that follows
    var res = '';
    for (var p = 0; p < s.length; p++) {
      if (s[p] !== F) { res += s[p]; continue; }
      var q = p + 1, grp = '';
      while (q < s.length) {
        if (isCons(s[q])) {
          grp += s[q++];
          if (s[q] === '़') grp += s[q++];
          if (s[q] === '्' && isCons(s[q + 1])) { grp += s[q++]; continue; }
          break;
        }
        break;
      }
      res += grp + 'ि'; p = q - 1;
    }
    return res.replace(/ाॉ/g, 'ॉ').replace(/्ि/g, 'ि').replace(/ाे/g, 'ो').replace(/ाै/g, 'ौ').replace(/अा/g, 'आ').replace(/आे/g, 'ओ').replace(/आै/g, 'औ').replace(/एे/g, 'ऐ').replace(/ंं/g, 'ं');
  }

  var PUNCT = { '(': '¼', ')': '½', '{': '¿', '}': 'À', '/': '@', '-': '&', ',': ']', '?': '\\', '=': '¾', '“': 'Þ', '”': 'ß', '‘': '^', '’': '*' };
  function fromUnicode(str) {
    if (str == null) return str;
    var s = String(str);
    if (!/[ऀ-ॿ]/.test(s)) return s;
    var F = '', R = '';
    // ि goes before its consonant cluster
    s = s.replace(new RegExp('((?:' + CONS + '़?्)*' + CONS + '़?)ि', 'g'), F + '$1');
    // reph: र् + cluster (+ vowel signs) -> cluster + signs + Z
    s = s.replace(new RegExp('र्(' + F + '?(?:' + CONS + '़?्)*' + CONS + '़?[ा-ौंँः]*)', 'g'), '$1' + R);
    // punctuation has its own keys in Kruti Dev ( ) / - , ? = { } and quotes; hide them while the letters are rewritten (the letters use ( ) / , = themselves)
    var held = [];
    s = s.replace(/[(){}\/\-,?=“”‘’"]/g, function (c) { held.push(c); return '\uE100'; });
    for (var i = 0; i < REV.length; i++) if (s.indexOf(REV[i][0]) >= 0) s = s.split(REV[i][0]).join(REV[i][1]);
    var q = 0, k = 0;
    s = s.replace(/\uE100/g, function () { var c = held[k++]; return c === '"' ? (q++ % 2 ? 'ß' : 'Þ') : PUNCT[c]; });
    return s.replace(new RegExp(F, 'g'), 'f').replace(new RegExp(R, 'g'), 'Z');
  }

  // Does a piece of text look like Kruti Dev / DevLys? (letters mixed with ; [ ] { } / | ` ~ inside words,
  // or Latin-1 symbols; typical endings "k", "h", "s" of matras after a consonant letter)
  var COMMON = /^(t;iqj|vtesj|ftyk|jkf'k|uke|;kstuk|fLFkfr|Lohd`r|yafcr|fujLr|efgyk|iq#"k|dqy|vkSj|gS|esa|dk|dh|ds|dks|ls|ij|vk;q|o"kZ|fnukad|ekg|dj|djks|fn\[kkvks|crkvks)$/;
  // letters of typed Kruti Dev: "k" (ा) is very common and real vowels are rare; English is the opposite
  function stats(t) {
    t = String(t).replace(/\b[A-Za-z]{2,}(?:\/[A-Za-z]{2,})+\b/g, function (m) { return m.split('/').every(function (p) { return /^(?:[A-Z][a-z]+|[A-Z]+|[a-z]+)$/.test(p) && /[aeiouAEIOU]/.test(p); }) ? m.replace(/\//g, ' ') : m; });      // “Yes/No”, “Male/Female”, “Urban/Rural” are English, not a font
    var L = t.replace(/[^A-Za-z]/g, ''), n = L.length || 1;
    return { n: L.length, k: (L.match(/k/g) || []).length / n, vow: (L.match(/[aeiouAEIOU]/g) || []).length / n,
      punct: (t.match(/[A-Za-z][;\[\]{}|`~/=+'"][A-Za-z]|[A-Za-z][;\[\]{}|`~/=+]|\.k/g) || []).length,
      latin1: (t.match(/[\u0080-\u00ff\u2018-\u201e\u2020-\u2030]/g) || []).length };
  }
  function looks(v) {
    var t = String(v == null ? '' : v).trim();
    if (t.length < 2 || /[ऀ-ॿ]/.test(t)) return false;
    if (/^[\d\s.,:/-]+$/.test(t) || /@.*\./.test(t) || /^https?:/.test(t)) return false;
    var words = t.split(/[\s_]+/).filter(Boolean);
    if (words.some(function (w) { return COMMON.test(w); }) && words.filter(function (w) { return COMMON.test(w); }).length * 2 >= words.length) return true;
    var st = stats(t);
    if (st.n < 2) return false;
    if (st.latin1 && st.latin1 / t.length > 0.05) return true;
    if (words.every(function (w) { return /^[A-Z][a-z]+$|^[A-Z]+$|^[a-z]+$/.test(w) && !/k[a-z]*k|kk|ks|kS/.test(w); }) && !st.punct) return false;   // plain English words
    if (st.punct) return true;
    return st.k >= 0.12 && st.n >= 4;
  }
  function textLooks(list) {                                    // many cells of one column, judged together
    var t = list.join(' '), st = stats(t), each = list.filter(looks).length;
    if (st.n < 6) return each >= Math.max(1, list.length / 2);
    return st.k >= 0.09 || st.punct / st.n >= 0.04 || each / list.length >= 0.5 || (st.latin1 / Math.max(1, t.length) > 0.03);
  }
  // Columns (and headers) of a table that hold Kruti Dev text: at least a quarter of the filled cells look like it
  function columns(H, R) {
    var out = [];
    (H || []).forEach(function (h, c) {
      var list = [], seen = {};
      for (var r = 0; r < Math.min((R || []).length, 2000) && list.length < 300; r++) {
        var v = R[r] && R[r][c]; if (v == null) continue; v = String(v).trim();
        if (v === '' || seen[v] || /^[\d\s.,:/-]+$/.test(v) || /^[A-Z]{1,4}[-_]?\d+$/.test(v)) continue;
        seen[v] = 1; list.push(v);
      }
      if (list.length && !list.some(function (x) { return /[ऀ-ॿ]/.test(x); }) && textLooks(list)) out.push(c);
    });
    return out;
  }
  function headerLooks(h) { return looks(h); }

  STL.legacy = { toUnicode: toUnicode, fromUnicode: fromUnicode, looks: looks, textLooks: textLooks, columns: columns, headerLooks: headerLooks };
  // the rest of the app calls these global names
  root.convertKrutidevToUnicode = toUnicode;
  root.convertUnicodeToKrutidev = fromUnicode;
})(typeof window !== 'undefined' ? window : globalThis);
