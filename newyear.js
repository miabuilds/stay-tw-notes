// 新年檔首頁卡(2026-12-11 Mia 定案):台灣時間 2026-12-24 00:00 ~ 2027-01-03 23:59:59,StayTW / StayKR / BirdSpeak 三個 App 共用這一支。
// 檔期內後端對「登入的人」一律給家族價那組商品(約 8 折),這支只負責在首頁告訴他有這件事、帶他去看方案。
// 不寫金額(各國商店價不同),按鈕開付費牆看實價。App 內沒登入的人付費牆不會換價 → 卡片改成請他先登入。
// 時間要跟後端 worker.js 的 NY_SALE 一致。不放 emoji、不用原生 alert。時間到自動消失,不用回來拆。
(function () {
  const START = Date.UTC(2026, 11, 23, 16, 0, 0), END = Date.UTC(2027, 0, 3, 15, 59, 59);
  const TX = {
    "zh-TW": { t: "新年優惠：年繳和買斷約 8 折", s: "到 {d} 為止，還剩 {n} 天", last: "今天最後一天，到 {d} 為止", login: "先登入，方案頁才會顯示優惠價", go: "看方案", goLogin: "登入" },
    "zh-CN": { t: "新年优惠：年付和买断约 8 折", s: "到 {d} 为止，还剩 {n} 天", last: "今天最后一天，到 {d} 为止", login: "先登录，方案页才会显示优惠价", go: "看方案", goLogin: "登录" },
    ja: { t: "新年セール：年額・買い切りが約20%オフ", s: "{d}まで（あと{n}日）", last: "本日最終日（{d}まで）", login: "ログインすると、プラン画面にセール価格が表示されます", go: "プランを見る", goLogin: "ログイン" },
    ko: { t: "새해 세일: 연간·평생 이용권 약 20% 할인", s: "{d}까지 ({n}일 남음)", last: "오늘이 마지막 날이에요 ({d}까지)", login: "로그인하면 요금제 화면에 할인가가 표시돼요", go: "요금제 보기", goLogin: "로그인" },
    en: { t: "New Year sale: about 20% off yearly and lifetime", s: "Until {d} ({n} days left)", last: "Last day. Ends {d}", login: "Sign in to see the sale price on the plans screen", go: "See plans", goLogin: "Sign in" },
    vi: { t: "Ưu đãi năm mới: gói năm và gói mua đứt giảm khoảng 20%", s: "Đến {d} (còn {n} ngày)", last: "Hôm nay là ngày cuối (đến {d})", login: "Đăng nhập để thấy giá ưu đãi ở trang gói", go: "Xem gói", goLogin: "Đăng nhập" },
    id: { t: "Promo Tahun Baru: paket tahunan dan sekali bayar diskon sekitar 20%", s: "Sampai {d} (sisa {n} hari)", last: "Hari terakhir (sampai {d})", login: "Masuk untuk melihat harga promo di halaman paket", go: "Lihat paket", goLogin: "Masuk" },
  };
  const SESS = ["stw_session", "skr_session", "sen_session"];
  function lang() {
    try {
      const L = window.KRLang || window.ENLang;
      const v = (L && L.get && L.get()) || localStorage.getItem("stw-lang") || localStorage.getItem("skr_lang") || localStorage.getItem("sen_lang") || "";
      if (TX[v]) return v;
      const b = String(v).split("-")[0]; if (TX[b]) return b;
      if (b === "zh") return "zh-TW";
    } catch (e) {}
    return /staytw/.test(location.hostname) ? "ja" : "en";
  }
  // 預覽用:只有本機或分支預覽網址(xxx.專案.pages.dev)可以用 localStorage ny_force=1 強制顯示;正式網域一律照時間
  function forced() {
    try {
      const h = location.hostname;
      if (!(h === "localhost" || h === "127.0.0.1" || /^[a-z0-9-]+\.[a-z0-9-]+\.pages\.dev$/.test(h))) return false;
      return localStorage.getItem("ny_force") === "1";
    } catch (e) { return false; }
  }
  function on(t) { t = t || Date.now(); return forced() || (t >= START && t <= END); }
  const isNative = () => !!window.ReactNativeWebView;
  function loggedIn() { try { return SESS.some((k) => !!localStorage.getItem(k)); } catch (e) { return false; } }
  function premium() { try { return !!(window.Paywall && Paywall.isPremium && Paywall.isPremium()); } catch (e) { return false; } }
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const p2 = (n) => (n < 10 ? "0" : "") + n;
  function when(ms) { const d = new Date(ms); return (d.getMonth() + 1) + "/" + d.getDate() + " " + p2(d.getHours()) + ":" + p2(d.getMinutes()); }
  function hit(tag) { try { fetch("/api/hit", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ path: "/__newyear/" + tag }), keepalive: true }).catch(function () {}); } catch (e) {} }
  function css() {
    if (document.getElementById("nyc-css")) return;
    const st = document.createElement("style"); st.id = "nyc-css";
    st.textContent = `
.nyc{display:flex;align-items:center;gap:12px;width:100%;box-sizing:border-box;margin:14px 0 0;padding:13px 14px;border:1.5px solid #D9805F;border-radius:14px;background:rgba(217,128,95,.10);color:var(--tx,#1c1c1e);font:inherit;text-align:left;cursor:pointer;-webkit-tap-highlight-color:transparent}
.nyc-ic{color:#C4623F;display:flex;flex:none}
.nyc-tx{flex:1;min-width:0;display:flex;flex-direction:column;gap:3px}
.nyc-tx b{font-size:14.5px;font-weight:700;line-height:1.45;overflow-wrap:anywhere}
.nyc-tx small{font-size:12px;color:var(--tx2,#6a6a6a);line-height:1.5;overflow-wrap:anywhere}
.nyc-go{flex:none;max-width:38%;font-size:13px;font-weight:700;color:#C4623F;text-align:right;overflow-wrap:anywhere}`;
    document.head.appendChild(st);
  }
  const ICON = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M18.4 5.6l-2.8 2.8M8.4 15.6l-2.8 2.8"/></svg>';
  // 首頁那張卡:檔期內、還沒升級才出現。各 App 首頁的樣板裡呼叫 NewYear.card()。
  function card() {
    try {
      if (!on() || premium()) return "";
      const L = TX[lang()]; css();
      const needLogin = isNative() && !loggedIn();
      const days = Math.ceil((END - Date.now()) / 86400e3);
      const line = needLogin ? L.login : (days <= 1 ? L.last : L.s.replace("{n}", String(days))).replace("{d}", when(END));
      try { const k = "ny_seen_day", d = new Date().toDateString(); if (localStorage.getItem(k) !== d) { localStorage.setItem(k, d); hit(needLogin ? "card-login" : "card"); } } catch (e) {}
      return `<button type="button" class="nyc" onclick="NewYear.open()">
        <span class="nyc-ic">${ICON}</span>
        <span class="nyc-tx"><b>${esc(L.t)}</b><small>${esc(line)}</small></span>
        <span class="nyc-go">${esc(needLogin ? L.goLogin : L.go)}</span></button>`;
    } catch (e) { return ""; }
  }
  function open() {
    try {
      if (isNative() && !loggedIn()) {
        hit("tap-login");
        const S = window.SkrSync || window.SenSync || window.STW_WEB;
        if (S && S.login) { S.login(); return; }
      }
      hit("tap");
      if (window.Paywall && Paywall.show) Paywall.show("newyear");
    } catch (e) {}
  }
  window.NewYear = { card: card, open: open, on: on, END: END };
})();
