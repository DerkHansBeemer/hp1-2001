(function () {
  window.HP1Errors = [];
  window.showToast = function (msg) {
    var t = document.getElementById('toast'); if (!t) return;
    t.textContent = msg; t.style.display = 'block';
    clearTimeout(window._tT); window._tT = setTimeout(function () { t.style.display = 'none'; }, 2400);
  };
  function addErr(msg) {
    window.HP1Errors.push('[' + new Date().toLocaleTimeString() + '] ' + String(msg));
    if (window.HP1Errors.length > 30) window.HP1Errors.shift();
    var b = document.getElementById('err-badge');
    if (b) { b.style.display = 'block'; b.textContent = '⚠ FOUT (' + window.HP1Errors.length + ')'; }
  }
  window.onerror = function (m, s, l) { addErr(m + ' @' + l); return false; };
  window.addEventListener('unhandledrejection', function (e) { addErr(e && e.reason ? e.reason.message || e.reason : 'Promise fout'); });
  document.addEventListener('DOMContentLoaded', function () {
    var b = document.getElementById('err-badge'), m = document.getElementById('err-modal'), cl = document.getElementById('btn-err-close');
    if (b) b.onclick = function () {
      var list = document.getElementById('err-list');
      if (list) list.textContent = window.HP1Errors.length ? window.HP1Errors.join('\n') : '0 fouten gedetecteerd.';
      if (m) m.style.display = 'flex';
    };
    if (cl) cl.onclick = function () { if (m) m.style.display = 'none'; };
  });
})();
