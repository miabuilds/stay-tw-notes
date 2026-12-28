// 新年檔首頁卡(2026-12-11 Mia 定案):台灣時間 2026-12-24 00:00 ~ 2027-01-03 23:59:59,StayTW / StayKR / BirdSpeak 三個 App 共用這一支。
// 檔期內後端對「登入的人」一律給家族價那組商品(約 8 折),這支只負責在首頁告訴他有這件事、帶他去看方案。
// 首頁卡不寫金額(各國商店價不同),按鈕開付費牆看實價;開 App 跳的通知(檔尾 popup)有在地價才寫金額。App 內沒登入的人付費牆不會換價 → 卡片改成請他先登入。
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
  // App 內沒登入要不要先叫他登入:新版殼(STAYTW_NATIVE.nyGuest,2026-12-28)沒登入也給新年價 → 不用;舊殼付費牆不會換價 → 照舊請他先登入
  function needsLogin() { try { if (window.STAYTW_NATIVE && window.STAYTW_NATIVE.nyGuest) return false; } catch (e) {} return isNative() && !loggedIn(); }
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
      const needLogin = needsLogin();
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
      if (needsLogin()) {
        hit("tap-login");
        const S = window.SkrSync || window.SenSync || window.STW_WEB;
        if (S && S.login) { S.login(); return; }
      }
      hit("tap");
      if (window.Paywall && Paywall.show) Paywall.show("newyear");
    } catch (e) {}
  }

  // ───── 開 App/網頁時跳一次的新年價通知(2026-12-25 Mia:「打開 app 通知就跳新年價,符合該國家價格,點了跳到付費牆」)─────
  // 一天最多一次、整個檔期最多四次;畫面上有別的視窗就等。按「看方案」開付費牆。
  // 金額來源:App 內 = 原生注入的商店在地價 window.__NY_PRICE({yearly:{now,was},lifetime:{now,was}},舊版 App 沒有就不寫金額);
  //          網頁 = 官網結帳後端 /api/plans 的台幣價(官網本來就是台幣結帳)。
  // 不給誰:付費中且不是「只有月費」的人(後端 /api/me 的 noSale;查不到就當不給)。
  const PX = {
    "zh-TW": { h: "新年優惠", y: "年繳", l: "買斷", s: "到 {d} 為止", no: "先不用", note: "實際金額以商店顯示為準" },
    "zh-CN": { h: "新年优惠", y: "年付", l: "买断", s: "到 {d} 为止", no: "先不用", note: "实际金额以商店显示为准" },
    ja: { h: "新年セール", y: "年額プラン", l: "買い切り", s: "{d}まで", no: "今はいい", note: "実際の金額はストアの表示が優先されます" },
    ko: { h: "새해 세일", y: "연간 플랜", l: "평생 이용권", s: "{d}까지", no: "괜찮아요", note: "실제 금액은 스토어 표시가 우선입니다" },
    en: { h: "New Year sale", y: "Yearly", l: "Lifetime", s: "Until {d}", no: "Not now", note: "The price shown in the store applies" },
    vi: { h: "Ưu đãi năm mới", y: "Gói năm", l: "Mua đứt", s: "Đến {d}", no: "Để sau", note: "Giá thực tế theo hiển thị của cửa hàng" },
    id: { h: "Promo Tahun Baru", y: "Tahunan", l: "Sekali bayar", s: "Sampai {d}", no: "Nanti saja", note: "Harga yang berlaku mengikuti toko aplikasi" },
  };
  const PAY = "https://staypay.getclockin.workers.dev";
  const product = () => { const h = location.hostname; return /staykr/.test(h) ? "staykr" : (/birdspeak|pollytalk|stayen/.test(h) ? "pollytalk" : (/staytw/.test(h) ? "staytw" : "")); };
  const session = () => { try { for (const k of SESS) { const v = localStorage.getItem(k); if (v) return v; } } catch (e) {} return ""; };
  const nt = (n) => "NT$" + Number(n).toLocaleString("en-US");
  function popCss() {
    if (document.getElementById("nyp-css")) return;
    const st = document.createElement("style"); st.id = "nyp-css";
    st.textContent = `
.nyp-bg{position:fixed;inset:0;z-index:9002;background:rgba(0,0,0,.45);display:flex;align-items:flex-end;justify-content:center;padding:16px;padding-bottom:calc(16px + env(safe-area-inset-bottom,0px));box-sizing:border-box;animation:nypFade .22s ease-out}
@media(min-width:560px){.nyp-bg{align-items:center}}
.nyp-box{width:100%;max-width:440px;max-height:100%;overflow:auto;box-sizing:border-box;background-color:var(--bg,#fff);background-image:linear-gradient(var(--bg2,#fff),var(--bg2,#fff));color:var(--tx,#1c1c1e);border:1.5px solid #D9805F;border-radius:18px;padding:22px 20px 16px;box-shadow:0 12px 40px rgba(0,0,0,.25);animation:nypUp .32s cubic-bezier(.2,.9,.3,1)}
@keyframes nypFade{from{opacity:0}to{opacity:1}}
@keyframes nypUp{from{transform:translateY(28px);opacity:0}to{transform:none;opacity:1}}
@media(prefers-reduced-motion:reduce){.nyp-bg,.nyp-box{animation:none}}
.nyp-hd{display:flex;align-items:center;gap:8px;color:#C4623F;font-size:13px;font-weight:700;margin:0 0 8px}
.nyp-box h3{margin:0 0 6px;font-size:19px;line-height:1.4;overflow-wrap:anywhere}
.nyp-until{margin:0 0 14px;font-size:13px;color:var(--tx2,#6a6a6a);line-height:1.5}
.nyp-rows{display:flex;flex-direction:column;gap:8px;margin:0 0 12px}
.nyp-row{display:flex;align-items:baseline;justify-content:space-between;gap:10px;padding:11px 14px;border-radius:12px;background:rgba(217,128,95,.10)}
.nyp-row span{font-size:14px;font-weight:600;flex:none}
.nyp-row em{font-style:normal;text-align:right;min-width:0;overflow-wrap:anywhere}
.nyp-row b{font-size:18px;font-weight:800;color:#C4623F}
.nyp-row s{font-size:13px;color:var(--tx2,#6a6a6a);margin-right:8px}
.nyp-note{margin:0 0 14px;font-size:12px;color:var(--tx2,#6a6a6a);line-height:1.5}
.nyp-acts{display:flex;gap:10px}
.nyp-acts .btn{flex:1;min-width:0;padding:12px;font-size:15px}
.nyp-acts .nyp-no{color:var(--tx2,#6a6a6a)}`;
    document.head.appendChild(st);
  }
  // 回 { yearly:{now,was}, lifetime:{now,was} } 或 null(沒有可信的金額)
  function prices() {
    if (isNative()) {
      const p = window.__NY_PRICE;
      return Promise.resolve(p && ((p.yearly && p.yearly.now) || (p.lifetime && p.lifetime.now)) ? p : null);
    }
    const pd = product(); if (!pd) return Promise.resolve(null);
    const s = session();
    return fetch(PAY + "/api/plans?product=" + pd, s ? { headers: { Authorization: "Bearer " + s } } : {}).then((r) => (r.ok ? r.json() : null)).then((d) => {
      if (!d || !d.sale || !d.plans) return null;
      const one = (k) => (d.plans[k] && d.plans[k].twd < d.plans[k].list_twd ? { now: nt(d.plans[k].twd), was: nt(d.plans[k].list_twd) } : null);
      const o = { yearly: one("yearly"), lifetime: one("lifetime") };
      return o.yearly || o.lifetime ? o : null;
    }).catch(() => null);
  }
  // 這個人可不可以看到:沒付費 → 可以;付費中 → 問後端 noSale(只有月費的人可以)
  function allowed() {
    if (!premium()) return Promise.resolve(true);
    const s = session(); if (!s) return Promise.resolve(false);
    return fetch("/api/me", { headers: { Authorization: "Bearer " + s } }).then((r) => (r.ok ? r.json() : null)).then((d) => !!(d && d.noSale === false)).catch(() => false);
  }
  function popBusy() {
    try {
      if (document.visibilityState !== "visible") return true;
      if (document.querySelector(".nyp-bg, .cs-bg, .wbk-bg, .pw-bg.show, .modal.show, .sheet.show")) return true;
      if (window.CancelSurvey && CancelSurvey._busy && CancelSurvey._busy()) return true;
      let el = document.elementFromPoint(window.innerWidth / 2, window.innerHeight / 2);
      for (; el && el !== document.body && el !== document.documentElement; el = el.parentElement) {
        if (getComputedStyle(el).position === "fixed") return true;
      }
    } catch (e) { return true; }
    return false;
  }
  function popShow(pr) {
    if (document.getElementById("nypBg")) return;
    const lg = lang(), L = TX[lg], P = PX[lg]; popCss();
    const needLogin = needsLogin();
    const row = (label, v) => (v && v.now ? '<div class="nyp-row"><span>' + esc(label) + "</span><em>" + (v.was && v.was !== v.now ? "<s>" + esc(v.was) + "</s>" : "") + "<b>" + esc(v.now) + "</b></em></div>" : "");
    const rows = pr && !needLogin ? row(P.y, pr.yearly) + row(P.l, pr.lifetime) : "";
    const bg = document.createElement("div"); bg.className = "nyp-bg"; bg.id = "nypBg";
    bg.innerHTML = '<div class="nyp-box" role="dialog" aria-modal="true"><div class="nyp-hd">' + ICON + "<span>" + esc(P.h) + "</span></div>" +
      "<h3>" + esc(L.t.replace(/^[^:：]*[:：]\s*/, "")) + "</h3>" +
      '<p class="nyp-until">' + esc(needLogin ? L.login : P.s.replace("{d}", when(END))) + "</p>" +
      (rows ? '<div class="nyp-rows">' + rows + "</div>" + (isNative() ? '<p class="nyp-note">' + esc(P.note) + "</p>" : "") : "") +
      '<div class="nyp-acts"><button type="button" class="btn nyp-no" id="nypNo">' + esc(P.no) + '</button><button type="button" class="btn primary" id="nypGo">' + esc(needLogin ? L.goLogin : L.go) + "</button></div></div>";
    document.body.appendChild(bg);
    try { const s = JSON.parse(localStorage.getItem("ny_pop") || "{}"); localStorage.setItem("ny_pop", JSON.stringify({ n: (s.n || 0) + 1, day: new Date().toDateString() })); } catch (e) {}
    hit(needLogin ? "pop-login" : (rows ? "pop-price" : "pop"));
    bg.querySelector("#nypNo").addEventListener("click", () => { bg.remove(); hit("pop-no"); });
    bg.querySelector("#nypGo").addEventListener("click", () => { bg.remove(); hit("pop-tap");
      // App 內已登入:直接開原生付費牆(那裡才是商店實價),不再多經過一層網頁說明
      if (isNative() && !needsLogin() && window.Paywall && Paywall.openNative) { try { Paywall.openNative(); return; } catch (e) {} }
      open();
    });
  }
  let popQueued = false;
  function popup(force) {
    try {
      if (popQueued || !on()) return;
      if (!force) { const s = JSON.parse(localStorage.getItem("ny_pop") || "{}"); if ((s.n || 0) >= 4 || s.day === new Date().toDateString()) return; }
      popQueued = true;
      allowed().then((ok) => {
        if (!ok) return;
        let tries = 0, waited = 0;
        const tick = () => {
          // 新版 App 會先設 __NY_PRICE_WAIT=1、查到商店在地價再補進來:最多等它 12 秒,等不到就照舊不寫金額
          if (isNative() && window.__NY_PRICE_WAIT === 1 && waited < 6) { waited++; return void setTimeout(tick, 2000); }
          if (!popBusy()) return prices().then(popShow);
          if (++tries < 60) setTimeout(tick, 5000);
        };
        tick();
      });
    } catch (e) {}
  }
  try { setTimeout(() => popup(false), 4500); } catch (e) {}
  // ───── 網頁付費牆用的新年價(2026-12-25 Mia:「跳通知特價,點到付費牆是舊價」)─────
  // 付費牆(paywall.js)畫方案時問這裡:有官網新年價就畫新年價。只在瀏覽器用;App 內金額由商店決定。
  // 第一次問會去抓(staypay,沒登入也拿得到;登入的人照帳號算,年繳/買斷付費者拿到的是原價 → null),抓到後呼叫 cb 讓付費牆重畫。
  let webP = null, webKey = null, webCbs = [];
  function webPrice(cb) {
    try {
      if (isNative() || !on()) return null;
      const key = session() || "-";
      if (webKey !== key) {
        webKey = key; webP = null; webCbs = [];
        prices().then((p) => { if (webKey !== key) return; webP = p; const cbs = webCbs; webCbs = []; if (!p) { webKey = null; return; } cbs.forEach((c) => { try { c(); } catch (e) {} }); });
      }
      if (!webP && typeof cb === "function" && webCbs.length < 8) webCbs.push(cb);   // 還在抓:抓到後大家都重畫(首頁升級卡、付費牆)
      return webP;
    } catch (e) { return null; }
  }
  const until = () => { const d = new Date(END); return (d.getMonth() + 1) + "/" + d.getDate(); };
  // 一行字的版本:StayTW 付費牆的方案卡是外幣參考價,不改卡片,在卡片下面加這一行(官網結帳的台幣新年價)
  function payLine(cb) {
    try {
      const p = webPrice(cb); if (!p) return "";
      const P = PX[lang()];
      const one = (label, v) => (v && v.now ? '<span class="nyp-it" style="display:inline-block;white-space:nowrap;margin:0 7px">' + esc(label) + " <s style=\"opacity:.6\">" + esc(v.was) + "</s> <b>" + esc(v.now) + "</b></span>" : "");
      const parts = [one(P.y, p.yearly), one(P.l, p.lifetime)].filter(Boolean).join("");
      return '<p class="nyp-line" style="margin:0 0 12px;padding:10px 12px;border-radius:12px;background:rgba(196,98,63,.1);color:var(--tx,#222);font-size:13.5px;line-height:1.6;text-align:center">' +
        '<b style="color:#C4623F">' + esc(P.h) + "</b> · " + esc(P.s.replace("{d}", when(END))) + "<br>" + parts + "</p>";
    } catch (e) { return ""; }
  }
  window.NewYear = { card: card, open: open, on: on, END: END, popup: popup, webPrice: webPrice, payLine: payLine, until: until };
})();
