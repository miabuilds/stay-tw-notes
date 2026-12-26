// 追蹤 IG 入口(2026-12-26):在「我的」頁放一張卡,新功能介紹(whatsnew.js)也會帶過來。
// 每個介面語言對到自己那個語言的 IG 帳號;沒有帳號(或帳號暫停更新)的語言不顯示。
// App 內要殼認得 OPEN_SOCIAL(STAYTW_NATIVE.canOpenSocial)才顯示:WebView 直接開 IG 網址會困在 App 裡的網頁版。
(function () {
  var ACC = {
    ja: { h: 'staytw.study', t: 'StayTW の Instagram', s: 'ショート動画で、台湾華語をひとことずつ', b: 'フォロー' },
    ko: { h: 'staytw.kr', t: 'StayTW 인스타그램', s: '짧은 영상으로 대만 중국어를 한마디씩 배워요', b: '팔로우' }
  };
  var IC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><path d="M17.2 6.8h.01"/></svg>';

  function lang() { try { return (typeof twGetLang === 'function' ? twGetLang() : localStorage.getItem('stw-lang')) || 'ja'; } catch (e) { return 'ja'; } }
  function acc() { return ACC[lang()] || null; }
  function url() { var a = acc(); return a ? 'https://www.instagram.com/' + a.h + '/' : ''; }
  function native() { return window.STAYTW_NATIVE || null; }

  function usable() {
    if (!acc()) return false;
    if (!window.ReactNativeWebView) return true;
    var n = native(); return !!(n && n.canOpenSocial);
  }

  function go(from) {
    var u = url(); if (!u) return;
    try { if (window.gtag) gtag('event', 'ig_follow_click', { from: from, lang: lang() }); } catch (e) {}
    try {
      var n = native();
      if (window.ReactNativeWebView && n && n.canOpenSocial) { ReactNativeWebView.postMessage(JSON.stringify({ type: 'OPEN_SOCIAL', url: u })); return; }
    } catch (e) {}
    window.open(u, '_blank', 'noopener');
  }

  function css() {
    if (document.getElementById('igfCss')) return;
    var s = document.createElement('style'); s.id = 'igfCss';
    s.textContent =
      '.igf-card{display:flex;align-items:center;gap:12px;width:100%;margin:16px 0 0;padding:14px;border:1px solid var(--bd);border-radius:16px;background:var(--bg2);color:var(--tx);text-align:left;font:inherit;cursor:pointer;box-sizing:border-box}' +
      '.igf-card:active{opacity:.75}' +
      '.igf-ic{flex:0 0 44px;width:44px;height:44px;border-radius:12px;background:var(--ac);color:#fff;display:flex;align-items:center;justify-content:center}' +
      '.igf-ic svg{width:24px;height:24px}' +
      '.igf-tx{flex:1;min-width:0}' +
      '.igf-t{display:block;font-size:15px;font-weight:700;line-height:1.35}' +
      '.igf-s{display:block;font-size:12.5px;color:var(--tx2);line-height:1.5;margin-top:2px}' +
      '.igf-go{flex:0 0 auto;padding:8px 14px;border-radius:999px;background:var(--ac);color:#fff;font-size:13px;font-weight:700;white-space:nowrap}';
    document.head.appendChild(s);
  }
  function esc(x) { return String(x).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

  function card() {
    var a = acc(), b = document.createElement('button');
    b.type = 'button'; b.className = 'igf-card'; b.id = 'igfCard'; b.setAttribute('data-nocvt', ''); b.setAttribute('data-l', lang());
    b.innerHTML = '<span class="igf-ic">' + IC + '</span>' +
      '<span class="igf-tx"><span class="igf-t">' + esc(a.t) + '</span><span class="igf-s">' + esc(a.s) + '</span></span>' +
      '<span class="igf-go">' + esc(a.b) + '</span>';
    b.onclick = function () { go('profile'); };
    return b;
  }

  function addToProfile() {
    var box = document.getElementById('pfBody'); if (!box) return;
    var old = document.getElementById('igfCard');
    if (!usable()) { if (old) old.remove(); return; }
    if (old && old.getAttribute('data-l') === lang() && box.contains(old)) return;
    if (old) old.remove();
    var at = box.querySelector('.srs-stats-grid'); if (!at) return;
    css(); at.parentNode.insertBefore(card(), at);
  }

  function init() {
    var box = document.getElementById('pfBody');
    if (box && window.MutationObserver) {
      var busy = 0;
      new MutationObserver(function () {
        if (busy) return; busy = 1;
        setTimeout(function () { busy = 0; try { addToProfile(); } catch (e) {} }, 0);
      }).observe(box, { childList: true, subtree: true });
    }
    try { addToProfile(); } catch (e) {}
  }
  window.IGFollow = { usable: usable, go: go, acc: acc, icon: IC };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
