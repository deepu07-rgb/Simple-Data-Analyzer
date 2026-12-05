/* Terms of Use / About screen and the first-run acceptance.
 * The text comes from EULA.md (served at /api/terms), so the app and the installer show the same words.
 * First run: the screen cannot be closed until the person accepts; the choice is kept in localStorage ('stellura_eula_v1' = the accepted version).
 * Automated browsers (navigator.webdriver) skip the first-run screen so test suites are not blocked; tests that need it can set window.__stelluraForceTerms = true. */
var TERMS = (function () {
  var KEY = 'stellura_eula_v1', VERSION = '1.1', accepting = false, loaded = null;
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
  function load() {
    if (loaded) return Promise.resolve(loaded);
    return fetch('/api/terms').then(function (r) { return r.json(); }).then(function (j) { loaded = j.text ? render(j.text) : null; if (j.version) VERSION = j.version; return loaded; })
      .catch(function () { return null; }).then(function (h) { return h || '<p><b>Stellura is free for non-commercial use only.</b> Commercial use is prohibited without written permission from Neeraj Purohit (purohitneeraj87@gmail.com). Your data stays on your computer. The software is provided "as is", without warranty.</p><p><b>Stellura केवल गैर-व्यावसायिक उपयोग के लिए निःशुल्क है।</b> व्यावसायिक उपयोग बिना लिखित अनुमति के निषिद्ध है।</p>'; });
  }
  function accepted() { try { return localStorage.getItem(KEY) === VERSION; } catch (e) { return true; } }
  function show(mode) {
    var m = document.getElementById('termsModal'); if (!m) return;
    accepting = mode === 'accept';
    document.getElementById('termsNote').innerHTML = accepting
      ? (hi() ? 'कृपया उपयोग की शर्तें पढ़ें। जारी रखने के लिए <b>स्वीकार है</b> दबाएँ।' : 'Please read the Terms of Use. Press <b>I Accept</b> to continue.')
      : (hi() ? 'Stellura — संस्करण 2.3 · निःशुल्क, ऑफ़लाइन, केवल गैर-व्यावसायिक उपयोग के लिए।' : 'Stellura — version 2.3 · free, offline, for non-commercial use only.');
    var a = document.getElementById('termsActions');
    a.innerHTML = accepting
      ? '<button class="tb-btn" id="termsDecline">' + (hi() ? 'अस्वीकार' : 'Decline') + '</button><button class="tb-btn primary" id="termsAccept">' + (hi() ? 'स्वीकार है' : 'I Accept') + '</button>'
      : '<button class="tb-btn primary" id="termsClose">' + (hi() ? 'बंद करें' : 'Close') + '</button>';
    m.style.zIndex = accepting ? 100000 : ''; m.classList.add('visible');
    var b = document.getElementById('termsBody'); b.innerHTML = 'Loading…'; load().then(function (h) { b.innerHTML = h; b.scrollTop = 0; });
    if (accepting) {
      document.getElementById('termsAccept').onclick = function () { try { localStorage.setItem(KEY, VERSION); } catch (e) {} accepting = false; m.classList.remove('visible'); m.style.zIndex = ''; };
      document.getElementById('termsDecline').onclick = function () {
        document.getElementById('termsNote').innerHTML = '<b style="color:#b91c1c">' + (hi() ? 'शर्तें स्वीकार किए बिना Stellura का उपयोग नहीं हो सकता। कृपया इस विंडो को बंद कर दें।' : 'Stellura cannot be used without accepting the Terms. Please close this window.') + '</b>';
        try { window.close(); } catch (e) {}
      };
      document.getElementById('termsAccept').focus();
    } else document.getElementById('termsClose').onclick = function () { m.classList.remove('visible'); };
  }
  document.addEventListener('keydown', function (e) { if (accepting && e.key === 'Escape') { e.stopImmediatePropagation(); e.preventDefault(); } }, true);
  document.addEventListener('click', function (e) { if (accepting && e.target && e.target.id === 'termsModal') { e.stopImmediatePropagation(); e.preventDefault(); } }, true);
  function firstRun() { if ((navigator.webdriver && !window.__stelluraForceTerms) || accepted()) return; show('accept'); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(firstRun, 150); }); else setTimeout(firstRun, 150);
  return { open: function () { show('about'); }, accepted: accepted, version: function () { return VERSION; }, KEY: KEY };
})();
