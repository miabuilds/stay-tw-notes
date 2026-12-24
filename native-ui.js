// StayTW ネイティブアプリ(RN WebView)向けの補助。純ブラウザでは何もしない。
//  1) STAYTW_studyDone(): 学習完了 → 原生に STUDY_DONE を送る(1日1回まで)。
//     原生 web.tsx が recordStudyCompleted()+maybeAskForReview() → expo-store-review で評価依頼。
//  2) 新版更新提醒: /app-version.json の latest と App が注入した STAYTW_NATIVE.appVersion を比べ、
//     古ければ画面下部に閉じられるバーを出す。force 未満なら全画面で更新を強制。
// 文言は i18n.js の updNew / updBtn / updLater / updForceTitle / updForceDesc(5言語)。
(function () {
  var STORE = {
    ios: 'https://apps.apple.com/app/id6794272037',
    android: 'https://play.google.com/store/apps/details?id=com.staytw.app'   // 2026-10-09 公開
  };
  function T(k, d) { try { var v = (typeof twT === 'function') ? twT(k) : null; return (v && v !== k) ? v : d; } catch (e) { return d; } }
  function native() { var n = window.STAYTW_NATIVE; return (n && n.isNativeApp) ? n : null; }

  // ── 1) 学習完了 → 評価タイミングの通知(1日1回)──
  window.STAYTW_studyDone = function () {
    try {
      if (!window.ReactNativeWebView || !native()) return;
      var k = 'stw_review_signal_day', d = new Date().toISOString().slice(0, 10);
      if (localStorage.getItem(k) === d) return;
      localStorage.setItem(k, d);
      window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'STUDY_DONE' }));
    } catch (e) {}
  };

  // ── 2) 新版更新提醒 ──
  function cmpVer(a, b) {
    var pa = String(a).split('.').map(Number), pb = String(b).split('.').map(Number);
    for (var i = 0; i < Math.max(pa.length, pb.length); i++) {
      var x = pa[i] || 0, y = pb[i] || 0;
      if (x !== y) return x < y ? -1 : 1;
    }
    return 0;
  }
  function openStore(url) {
    try { if (window.ReactNativeWebView) { window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'OPEN_STORE', url: url })); return; } } catch (e) {}
    try { window.location.href = url; } catch (e) {}
  }
  function initUpdateCheck() {
    try {
      var n = native(); if (!n) return;
      var cur = n.appVersion, platform = n.platform;
      if (!cur || cur === '?' || !STORE[platform]) return;
      fetch('/app-version.json?t=' + Date.now(), { cache: 'no-store' })
        .then(function (r) { return r.json(); })
        .then(function (cfg) {
          var force = cfg && cfg.force;
          if (force && cmpVer(cur, force) < 0) { showForce(STORE[platform]); return; }
          var latest = cfg && cfg.latest && cfg.latest[platform];
          if (!latest || cmpVer(cur, latest) >= 0) return;
          askUpdate(STORE[platform], latest, platform, (cfg.notes || {})[latest]);
        })
        .catch(function () {});
    } catch (e) {}
  }
  var FONT = '-apple-system,BlinkMacSystemFont,"Hiragino Sans","PingFang TC","Noto Sans TC",sans-serif';
  function showForce(storeUrl) {
    if (document.getElementById('stwForceUpd')) return;
    var m = document.createElement('div'); m.id = 'stwForceUpd';
    m.style.cssText = 'position:fixed;inset:0;z-index:2147483600;background:rgba(24,20,17,.94);display:flex;align-items:center;justify-content:center;padding:24px;font:500 15px/1.7 ' + FONT;
    var card = document.createElement('div');
    card.style.cssText = 'background:#fff;color:#1C1C1E;border-radius:18px;max-width:340px;width:100%;padding:24px 22px;text-align:center';
    var img = document.createElement('img'); img.src = 'images/v2/e3-update.webp'; img.alt = ''; img.style.cssText = 'width:84px;height:auto;margin-bottom:10px';
    var h = document.createElement('div'); h.style.cssText = 'font-size:17px;font-weight:800;margin-bottom:6px'; h.textContent = T('updForceTitle', '最新版に更新してください');
    var p = document.createElement('div'); p.style.cssText = 'font-size:13.5px;color:#6A6A6A;margin-bottom:16px'; p.textContent = T('updForceDesc', 'このバージョンには更新しないと直らない問題があります。30秒ほどで終わります。');
    var b = document.createElement('button'); b.textContent = T('updBtn', '更新する');
    b.style.cssText = 'width:100%;background:#B8362A;color:#fff;border:0;padding:13px;border-radius:12px;font-weight:800;font-size:15px;cursor:pointer';
    b.onclick = function () { openStore(storeUrl); };
    card.appendChild(img); card.appendChild(h); card.appendChild(p); card.appendChild(b); m.appendChild(card);
    (document.body || document.documentElement).appendChild(m);
  }
  // 2026-12-24 Mia：更新提醒改成整頁滑上來(跟新功能公告同一套)，寫出這版有什麼，一顆按鈕直接開商店。
  //   ・按「晚點再說」或關掉 → 3 天後再提醒；同一版最多 4 次。記錄 stw_app_update：{ v, n, until }
  //   ・首頁被別的視窗蓋著就等一下再試；公告元件沒載到才退回舊的底部橫條
  //   ・之後出新版只改 app-version.json：latest 改版號、notes 加一筆(chips 最多三個短字、lines 條列；Android 沒有的用 chips_android / lines_android)
  var UPD_KEY = 'stw_app_update', UPD_UI = {
    ja: { tag: '新しいバージョン', h: 'StayTW {v} にアップデートできます', lead: 'このバージョンの内容：', cta: 'アップデートする', later: 'あとで' },
    en: { tag: 'Update available', h: 'StayTW {v} is ready', lead: 'In this version:', cta: 'Update now', later: 'Later' },
    ko: { tag: '새 버전', h: 'StayTW {v} 업데이트가 나왔어요', lead: '이번 버전:', cta: '업데이트하기', later: '나중에' },
    vi: { tag: 'Có bản mới', h: 'Đã có StayTW {v}', lead: 'Trong bản này:', cta: 'Cập nhật', later: 'Để sau' },
    id: { tag: 'Versi baru', h: 'StayTW {v} sudah tersedia', lead: 'Di versi ini:', cta: 'Perbarui', later: 'Nanti saja' }
  };
  function updLang() { try { var l = twGetLang(); return UPD_UI[l] ? l : 'en'; } catch (e) { return 'en'; } }
  function updLoad() { var v = null; try { v = JSON.parse(localStorage.getItem(UPD_KEY) || 'null'); } catch (e) {} return (v && typeof v === 'object') ? v : {}; }
  function updDay(n) { var d = new Date(); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function updGa(ev, p) { try { if (typeof gtag === 'function') gtag('event', ev, p || {}); } catch (e) {} }
  function showSheet(storeUrl, latest, platform, notes, isDemo) {
    var W = window.WhatsNew; if (!W || !W.open || W.isOpen()) return false;
    var l = updLang(), ui = UPD_UI[l], note = (notes && (notes[l] || notes.en)) || {}, and = platform === 'android';
    var chips = (and && note.chips_android) || note.chips || [], lines = (and && note.lines_android) || note.lines || [];
    var body = lines.length ? ui.lead + '\n' + lines.map(function (x) { return '・' + x; }).join('\n') : '';
    var page = { demo: 'update', ver: latest, chips: chips }; page[l] = [ui.h.replace('{v}', latest), body]; page.en = page[l];
    var ok = W.open({ title: ui.tag, later: ui.later, done: ui.cta, pages: [page],
      onDone: function () { if (!isDemo) openStore(storeUrl); },
      onClose: function (how) {
        if (isDemo) return;
        var s = updLoad(), same = s.v === latest;
        try { localStorage.setItem(UPD_KEY, JSON.stringify({ v: latest, n: (same ? (s.n || 0) : 0) + 1, until: updDay(how === 'done' ? 1 : 3) })); } catch (e) {}
        updGa(how === 'done' ? 'app_update_go' : 'app_update_later', { v: latest, platform: platform });
      } });
    if (ok) { if (!isDemo) updGa('app_update_show', { v: latest, platform: platform }); }
    return ok;
  }
  function askUpdate(storeUrl, latest, platform, notes) {
    var s = updLoad();
    if (s.v === latest) { if ((s.n || 0) >= 4) return; if (s.until && updDay(0) < s.until) return; }
    var tries = 0;
    (function attempt() {
      var W = window.WhatsNew;
      if (!W || !W.open) { if (++tries < 4) setTimeout(attempt, 3000); else showBar(storeUrl, latest); return; }
      var clear = false; try { clear = !document.hidden && !W.isOpen() && !W.busy(); } catch (e) {}
      if (clear && showSheet(storeUrl, latest, platform, notes, false)) return;
      if (++tries < 8) setTimeout(attempt, 15000);
    })();
  }
  // 預覽(寫說明、檢查版面用):STAYTW_updatePreview('1.0.12','ios')
  window.STAYTW_updatePreview = function (v, platform) {
    return fetch('/app-version.json?t=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (cfg) { return showSheet('', v, platform || 'ios', (cfg.notes || {})[v], true); });
  };
  function showBar(storeUrl, latest) {
    if (document.getElementById('stwUpdBar')) return;
    var bar = document.createElement('div'); bar.id = 'stwUpdBar'; bar.setAttribute('role', 'dialog');
    bar.style.cssText = 'position:fixed;left:12px;right:12px;bottom:calc(14px + env(safe-area-inset-bottom));z-index:2147483000;background:#2F5D7A;color:#fff;border-radius:14px;padding:12px 14px;display:flex;align-items:center;gap:10px;box-shadow:0 8px 30px rgba(0,0,0,.28);font:500 15px/1.4 ' + FONT;
    var msg = document.createElement('div'); msg.style.cssText = 'flex:1;min-width:0'; msg.textContent = T('updNew', '新しいバージョンがあります');
    var up = document.createElement('button'); up.textContent = T('updBtn', '更新する');
    up.style.cssText = 'flex:none;background:#B8362A;color:#fff;border:0;padding:9px 18px;border-radius:999px;font-weight:700;font-size:14px;cursor:pointer';
    up.onclick = function () { openStore(storeUrl); };
    var later = document.createElement('button'); later.textContent = T('updLater', 'あとで');
    later.style.cssText = 'flex:none;background:transparent;color:#cdd6e0;border:0;padding:9px 8px;font:inherit;cursor:pointer';
    later.onclick = function () { try { localStorage.setItem('stw_update_dismissed', latest); } catch (e) {} bar.remove(); };
    bar.appendChild(msg); bar.appendChild(up); bar.appendChild(later);
    (document.body || document.documentElement).appendChild(bar);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initUpdateCheck);
  else initUpdateCheck();
})();
