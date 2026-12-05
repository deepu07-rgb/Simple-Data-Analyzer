/* Terms of Use / About screen and the first-run acceptance.
 * The text comes from EULA.md / EULA.hi.md (served at /api/terms?lang=), so the app and the installer show the same words; the person can switch English / हिन्दी.
 * The About view also shows the version and how to get an update (the app is offline, so it cannot check by itself).
 * First run: the screen cannot be closed until the person accepts; the choice is kept in localStorage ('stellura_eula_v1' = the accepted version).
 * Automated browsers (navigator.webdriver) skip the first-run screen so test suites are not blocked; tests that need it can set window.__stelluraForceTerms = true. */
var TERMS = (function () {
  var KEY = 'stellura_eula_v1', VERSION = '1.1', APPV = '', accepting = false, cache = {}, lang = 'en', MAIL = 'purohitneeraj87@gmail.com';
  var hi = function () { return typeof uiLanguage !== 'undefined' && uiLanguage === 'hi'; };
  var esc = function (s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); };
  var inline = function (s) { return esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*(.+?)\*/g, '<i>$1</i>'); };
  function render(md) {                                  // a small markdown subset: headings, lists, rules, paragraphs
    var out = [], list = null, closeList = function () { if (list) { out.push('</' + list + '>'); list = null; } };
    md.split(/\r?\n/).forEach(function (ln) {
      var m;
      if (/^\s*$/.test(ln)) { closeList(); return; }
      if (/^---+\s*$/.test(ln)) { closeList(); out.push('<hr>'); return; }
      if ((m = ln.match(/^(#{1,3})\s+(.*)$/))) { closeList(); out.push('<h' + (m[1].length + 3) + '>' + inline(m[2]) + '</h' + (m[1].length + 3) + '>'); return; }
      if ((m = ln.match(/^\s*(\d+)\.\s+(.*)$/))) { if (list !== 'ol') { closeList(); out.push('<ol>'); list = 'ol'; } out.push('<li>' + inline(m[2]) + '</li>'); return; }
      if ((m = ln.match(/^\s*[-*]\s+(.*)$/))) { if (list !== 'ul') { closeList(); out.push('<ul>'); list = 'ul'; } out.push('<li>' + inline(m[1]) + '</li>'); return; }
      closeList(); out.push('<p>' + inline(ln) + '</p>');
    });
    closeList(); return out.join('');
  }
  var FALLBACK = '<p><b>Stellura is free for non-commercial use only.</b> Commercial use is prohibited without written permission from Neeraj Purohit (purohitneeraj87@gmail.com). Your data stays on your computer. The software is provided "as is", without warranty.</p><p><b>Stellura केवल गैर-व्यावसायिक उपयोग के लिए निःशुल्क है।</b> व्यावसायिक उपयोग बिना लिखित अनुमति के निषिद्ध है।</p>';
  function load(l) {
    if (cache[l]) return Promise.resolve(cache[l]);
    return fetch('/api/terms?lang=' + l).then(function (r) { return r.json(); }).then(function (j) { if (j.version) VERSION = j.version; if (j.app_version) APPV = j.app_version; return j.text ? (cache[l] = render(j.text)) : null; })
      .catch(function () { return null; }).then(function (h) { return h || FALLBACK; });
  }
  function aboutHtml() {
    var h = lang === 'hi', subj = encodeURIComponent('Stellura update request' + (APPV ? ' (version ' + APPV + ')' : ''));
    return '<div class="ta-row"><span>' + (h ? 'संस्करण' : 'Version') + '</span><b id="taVer">' + esc(APPV || '…') + '</b></div>'
      + '<div class="ta-row"><span>' + (h ? 'शर्तों का संस्करण' : 'Terms version') + '</span><b>' + esc(VERSION) + '</b></div>'
      + '<div class="ta-row"><span>' + (h ? 'डेवलपर' : 'Developer') + '</span><b>Neeraj Purohit</b> &middot; <a href="mailto:' + MAIL + '">' + MAIL + '</a></div>'
      + '<div class="ta-row"><span>' + (h ? 'लाइसेंस' : 'Licence') + '</span><b>' + (h ? 'गैर-व्यावसायिक उपयोग के लिए निःशुल्क' : 'Free for non-commercial use') + '</b></div>'
      + '<div class="ta-upd"><b>' + (h ? 'अपडेट की जाँच' : 'Check for updates') + '</b> — '
      + (h ? 'Stellura पूरी तरह ऑफ़लाइन है और अपने-आप इंटरनेट से नहीं जुड़ता, इसलिए वह नया संस्करण खुद नहीं खोज सकता। नया संस्करण पाने के लिए डेवलपर से संपर्क करें; ऊपर लिखा अपना संस्करण साथ बताएँ।'
             : 'Stellura works fully offline and never connects to the internet by itself, so it cannot look for a newer version on its own. To get the latest version, ask the developer and mention the version shown above.')
      + ' <a class="ta-btn" id="taMail" href="mailto:' + MAIL + '?subject=' + subj + '">' + (h ? '✉ अपडेट माँगें' : '✉ Ask for the latest version') + '</a></div>'
      + '<div class="ta-upd"><b>' + (h ? 'इंस्टॉलेशन जाँच' : 'Check my installation') + '</b> — '
      + (h ? 'देखें कि ऐप को चाहिए वाली फ़ाइलें और हिस्से इस कंप्यूटर पर हैं या नहीं। कुछ बाहर नहीं भेजा जाता।' : 'See whether the files and parts the app needs are on this computer. Nothing is sent anywhere.')
      + ' <button type="button" class="ta-btn" id="taCheck">' + (h ? '🔍 जाँचें' : '🔍 Check now') + '</button> <a class="ta-btn" id="taTrouble" href="/static/guide/troubleshooting.html" target="_blank" rel="noopener">' + (h ? '🛠 समस्या समाधान' : '🛠 Troubleshooting') + '</a><div id="taCheckOut"></div></div>';
  }
  function accepted() { try { return localStorage.getItem(KEY) === VERSION; } catch (e) { return true; } }
  function setLang(l) {
    lang = l; document.querySelectorAll('#termsTabs button').forEach(function (b) { b.classList.toggle('on', b.dataset.l === l); b.setAttribute('aria-selected', b.dataset.l === l); });
    if (!accepting) { document.getElementById('termsAbout').innerHTML = aboutHtml(); wireCheck(); }   // the About block follows the chosen language
    var b = document.getElementById('termsBody'); b.innerHTML = 'Loading…';
    load(l).then(function (h) { if (lang === l) { b.innerHTML = h; b.scrollTop = 0; b.lang = l; var v = document.getElementById('taVer'); if (v && APPV) { v.textContent = APPV; var m = document.getElementById('taMail'); if (m) m.href = 'mailto:' + MAIL + '?subject=' + encodeURIComponent('Stellura update request (version ' + APPV + ')'); } } });
  }
  // ---- "Check my installation": the answer is listed in the chosen language; "Copy report" gives plain English text to send to the developer
  var lastCheck = null;
  function renderCheck() {
    var out = document.getElementById('taCheckOut'); if (!out || !lastCheck) return;
    var h = lang === 'hi', r = lastCheck, S = r.summary, icon = { ok: '✔', warn: '⚠', fail: '✖', info: 'ℹ' };
    var head = S.fail ? (h ? S.fail + ' समस्या मिली — नीचे लिखा उपाय करें।' : S.fail + ' problem' + (S.fail > 1 ? 's' : '') + ' found — see what to do below.')
      : S.warn ? (h ? 'सब ठीक है, पर ' + S.warn + ' चेतावनी है।' : 'Everything works, with ' + S.warn + ' warning' + (S.warn > 1 ? 's' : '') + '.') : (h ? 'सब ठीक है — इंस्टॉलेशन पूरी है।' : 'All good — the installation is complete.');
    out.innerHTML = '<div class="tc-head tc-' + (S.fail ? 'fail' : S.warn ? 'warn' : 'ok') + '">' + esc(head) + '</div><ul class="tc-list">'
      + r.checks.map(function (c) { return '<li class="tc-' + c.level + '"><span>' + icon[c.level] + '</span> ' + esc(h ? c.hi : c.en) + '</li>'; }).join('') + '</ul>'
      + '<button type="button" class="ta-btn" id="taCopy">' + (h ? '📋 रिपोर्ट कॉपी करें' : '📋 Copy report') + '</button>';
    try { var ab0 = document.getElementById('termsAbout'); ab0.scrollTop = out.offsetTop - 6; } catch (e) {}   // the result's first line (the verdict) at the top of the block
    document.getElementById('taCopy').onclick = function () {
      var txt = 'Stellura ' + r.app_version + ' — installation check\nPython ' + r.python + ' · ' + r.platform + '\nFolder: ' + r.folder + '\n\n' + r.checks.map(function (c) { return '[' + c.level.toUpperCase() + '] ' + c.en; }).join('\n') + '\n';
      var done = function () { var b = document.getElementById('taCopy'); if (b) b.textContent = h ? '✔ कॉपी हो गया' : '✔ Copied'; };
      try { navigator.clipboard.writeText(txt).then(done, function () { fallbackCopy(txt); done(); }); } catch (e) { fallbackCopy(txt); done(); }
    };
  }
  function fallbackCopy(t) { var a = document.createElement('textarea'); a.value = t; a.style.cssText = 'position:fixed;left:-9999px'; document.body.appendChild(a); a.select(); try { document.execCommand('copy'); } catch (e) {} a.remove(); }
  function wireCheck() {
    var b = document.getElementById('taCheck'); if (!b) return;
    b.onclick = function () {
      var out = document.getElementById('taCheckOut'); out.textContent = lang === 'hi' ? 'जाँच हो रही है…' : 'Checking…';
      fetch('/api/selfcheck').then(function (r) { return r.json(); }).then(function (j) { lastCheck = j; renderCheck(); }).catch(function () { out.textContent = lang === 'hi' ? 'जाँच नहीं हो सकी — ऐप का सर्वर नहीं चल रहा?' : 'The check could not run — is the app server running?'; });
    };
    renderCheck();
  }
  function show(mode) {
    var m = document.getElementById('termsModal'); if (!m) return;
    accepting = mode === 'accept';
    document.getElementById('termsNote').innerHTML = accepting
      ? (hi() ? 'कृपया उपयोग की शर्तें पढ़ें। जारी रखने के लिए <b>स्वीकार है</b> दबाएँ।' : 'Please read the Terms of Use. Press <b>I Accept</b> to continue.')
      : '';
    var ab = document.getElementById('termsAbout'); ab.style.display = accepting ? 'none' : ''; ab.innerHTML = accepting ? '' : aboutHtml();
    var a = document.getElementById('termsActions');
    a.innerHTML = accepting
      ? '<button class="tb-btn" id="termsDecline">' + (hi() ? 'अस्वीकार' : 'Decline') + '</button><button class="tb-btn primary" id="termsAccept">' + (hi() ? 'स्वीकार है' : 'I Accept') + '</button>'
      : '<button class="tb-btn primary" id="termsClose">' + (hi() ? 'बंद करें' : 'Close') + '</button>';
    document.querySelectorAll('#termsTabs button').forEach(function (b) { b.onclick = function () { setLang(b.dataset.l); }; });
    m.style.zIndex = accepting ? 100000 : ''; m.classList.add('visible');
    setLang(hi() ? 'hi' : 'en');
    if (accepting) {
      document.getElementById('termsAccept').onclick = function () { try { localStorage.setItem(KEY, VERSION); } catch (e) {} accepting = false; m.classList.remove('visible'); m.style.zIndex = ''; try { if (typeof _ddInitTour === 'function') _ddInitTour(); } catch (e) {} };
      document.getElementById('termsDecline').onclick = function () {
        document.getElementById('termsNote').innerHTML = '<b style="color:#ff9b9b">' + (hi() ? 'शर्तें स्वीकार किए बिना Stellura का उपयोग नहीं हो सकता। कृपया इस विंडो को बंद कर दें।' : 'Stellura cannot be used without accepting the Terms. Please close this window.') + '</b>';
        try { window.close(); } catch (e) {}
      };
      document.getElementById('termsAccept').focus();
    } else document.getElementById('termsClose').onclick = function () { m.classList.remove('visible'); };
  }
  document.addEventListener('keydown', function (e) { if (accepting && e.key === 'Escape') { e.stopImmediatePropagation(); e.preventDefault(); } }, true);
  document.addEventListener('click', function (e) { if (accepting && e.target && e.target.id === 'termsModal') { e.stopImmediatePropagation(); e.preventDefault(); } }, true);
  function firstRun() { if ((navigator.webdriver && !window.__stelluraForceTerms) || accepted()) return; show('accept'); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(firstRun, 150); }); else setTimeout(firstRun, 150);
  return { open: function () { show('about'); }, accepted: accepted, version: function () { return VERSION; }, appVersion: function () { return APPV; }, KEY: KEY };
})();
