/* StayTW — 試用後段的首頁卡(2026-11-24 Mia:「都做吧」)
 *
 * 做什麼:月繳試用第 5 天起到結束,在首頁出一張卡:「試用期間你完成了 X 課、練習了 Y 個單字」+ 一個按鈕去看年費(推薦價商品)。
 *
 * 誰知道「這個人在試用、到哪天」:原生 App 從 RevenueCat 讀(entitlement.periodType=TRIAL),
 *   注入 STAYTW_NATIVE.trial = { start, end, willRenew, upgrade:true }(staytw-app app/web.tsx,要 OTA)。
 *   舊版 App 沒注入 → 這裡什麼都不出。一般瀏覽器也不出:試用是在商店開的,網頁另外結帳會跟商店訂閱重複扣款。
 *
 * 誠實原則:
 *  - 數字都是這台裝置的真實紀錄:單字 = stw_srs 裡試用開始後練習過的字(不含文法);
 *    課 = lessons.js 完成時記的時間(stw_ls_log,這版才開始記,之前的課算不到 → 寧可少算)。兩個都是 0 就不出卡。
 *  - 到期日是商店給的真實日期,不做倒數計時、不重來。
 *  - App 內不寫金額、不提代碼/贈送(Apple 3.1.1);按鈕只開原生付費牆,價格在那裡看。
 * 頻率:可以關,關了當天不再出;隔天還在試用後段會再出一次。
 * 量測:看到卡 → /__paywall/trial_card(一天記一次);點按鈕 → /__paywall/trial。
 */
const TrialCard = (() => {
  const SHOW_FROM_MS = 4 * 86400e3;   // 試用開始滿 4 天 = 第 5 天起
  const TX = {
    ja: { both: "無料体験中に {l} 課クリア、単語 {w} 語を練習しました", w: "無料体験中に単語 {w} 語を練習しました", l: "無料体験中に {l} 課クリアしました",
      renew: "無料体験は {d} まで。そのあとは月額プランに切り替わります。年額プランは紹介価格で選べます。", end: "無料体験は {d} まで。続けるなら、年額プランを紹介価格で選べます。",
      cta: "年額プランを見る", close: "閉じる" },
    en: { both: "During your trial: {l} lessons done, {w} words practiced", w: "During your trial you practiced {w} words", l: "During your trial you finished {l} lessons",
      renew: "Your free trial runs until {d}, then switches to the monthly plan. The yearly plan is available at the referral price.", end: "Your free trial runs until {d}. To keep going, the yearly plan is available at the referral price.",
      cta: "See the yearly plan", close: "Close" },
    ko: { both: "무료 체험 동안 {l}과를 끝내고 단어 {w}개를 연습했어요", w: "무료 체험 동안 단어 {w}개를 연습했어요", l: "무료 체험 동안 {l}과를 끝냈어요",
      renew: "무료 체험은 {d}까지예요. 그 뒤에는 월간 플랜으로 전환됩니다. 연간 플랜은 추천가로 선택할 수 있어요.", end: "무료 체험은 {d}까지예요. 계속하려면 연간 플랜을 추천가로 선택할 수 있어요.",
      cta: "연간 플랜 보기", close: "닫기" },
    vi: { both: "Trong thời gian dùng thử: xong {l} bài, luyện {w} từ", w: "Trong thời gian dùng thử bạn đã luyện {w} từ", l: "Trong thời gian dùng thử bạn đã học xong {l} bài",
      renew: "Dùng thử miễn phí đến {d}, sau đó chuyển sang gói tháng. Gói năm có giá giới thiệu.", end: "Dùng thử miễn phí đến {d}. Muốn học tiếp, gói năm có giá giới thiệu.",
      cta: "Xem gói năm", close: "Đóng" },
    id: { both: "Selama uji coba: {l} pelajaran selesai, {w} kata dilatih", w: "Selama uji coba kamu melatih {w} kata", l: "Selama uji coba kamu menyelesaikan {l} pelajaran",
      renew: "Uji coba gratis berlaku sampai {d}, lalu beralih ke paket bulanan. Paket tahunan tersedia dengan harga referral.", end: "Uji coba gratis berlaku sampai {d}. Kalau mau lanjut, paket tahunan tersedia dengan harga referral.",
      cta: "Lihat paket tahunan", close: "Tutup" },
    zh: { both: "試用期間你完成了 {l} 課、練習了 {w} 個單字", w: "試用期間你練習了 {w} 個單字", l: "試用期間你完成了 {l} 課",
      renew: "免費試用到 {d} 為止，之後會轉成月費方案。年費方案可以用推薦價。", end: "免費試用到 {d} 為止。想繼續學的話，年費方案可以用推薦價。",
      cta: "看年費方案", close: "關閉" },
  };
  const LOCALE = { ja: "ja-JP", en: "en-US", ko: "ko-KR", vi: "vi-VN", id: "id-ID", zh: "zh-TW" };
  const lang = () => { try { return twGetLang(); } catch (e) { return "ja"; } };
  const L = () => TX[lang()] || TX.en;
  const esc = (x) => String(x == null ? "" : x).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const fill = (s, o) => String(s).replace(/\{(\w+)\}/g, (_, k) => (o[k] != null ? o[k] : ""));
  const ic = (n, s) => (typeof window.icon === "function" ? window.icon(n, { size: s || 16 }) : "");
  const day = () => { const d = new Date(); return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate(); };
  const lsGet = (k) => { try { return localStorage.getItem(k) || ""; } catch (e) { return ""; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
  function hit(path) {
    try { fetch("/api/hit", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ path, ref: location.pathname, app: true }) }); } catch (e) {}
  }
  const ga = (ev, p) => { try { if (typeof gtag === "function") gtag("event", ev, p || {}); } catch (e) {} };

  // 原生注入的試用資訊。沒有 upgrade 旗標 = 這版 App 的付費牆還不能讓試用中的人改買年費 → 不出卡(不放死按鈕)
  function trial() {
    const n = (typeof window !== "undefined") && window.STAYTW_NATIVE;
    const t = n && n.isNativeApp && n.trial;
    if (!t || !t.upgrade) return null;
    const start = +t.start || 0, end = +t.end || 0, now = Date.now();
    if (!start || !end || end <= start || now >= end || now < start + SHOW_FROM_MS) return null;
    return { start, end, willRenew: t.willRenew !== false };
  }
  // 試用開始後的真實紀錄
  function stats(since) {
    let w = 0, l = 0;
    try { const d = JSON.parse(lsGet("stw_srs") || "{}"); for (const k in d) if (d[k] && (+d[k].lastReviewTs || 0) >= since && k.indexOf(":g#") < 0) w++; } catch (e) {}
    try { const g = JSON.parse(lsGet("stw_ls_log") || "{}"); for (const k in g) if ((+g[k] || 0) >= since) l++; } catch (e) {}
    return { w, l };
  }
  function css() {
    if (document.getElementById("twTrialCss")) return;
    const s = document.createElement("style"); s.id = "twTrialCss";
    s.textContent = `
.tw-trial{border:1.5px solid var(--ac);border-radius:16px;background:var(--ac-soft);padding:14px 14px 14px;text-align:left}
.tw-trial-top{display:flex;align-items:flex-start;gap:10px}
.tw-trial-ic{flex:none;display:flex;color:var(--ac);margin-top:2px}
.tw-trial-t{flex:1;min-width:0;font-size:15px;font-weight:700;line-height:1.45;color:var(--tx)}
.tw-trial-x{flex:none;display:flex;align-items:center;justify-content:center;width:32px;height:32px;margin:-6px -6px 0 0;border:0;border-radius:50%;background:transparent;color:var(--tx3);cursor:pointer}
.tw-trial-s{font-size:13px;line-height:1.6;color:var(--tx2);margin:8px 0 14px}
.tw-trial .btn{width:100%;padding:12px}`;
    document.head.appendChild(s);
  }
  // 首頁(PA.render)呼叫;不該出就回空字串
  function card() {
    try {
      const t = trial(); if (!t) return "";
      if (lsGet("stw_trial_card_x") === day()) return "";
      const st = stats(t.start); if (!st.w && !st.l) return "";
      const x = L();
      const title = fill(st.w && st.l ? x.both : st.w ? x.w : x.l, { w: st.w.toLocaleString(), l: st.l });
      let d = ""; try { d = new Date(t.end).toLocaleDateString(LOCALE[lang()] || "en-US", { month: "short", day: "numeric" }); } catch (e) { d = new Date(t.end).toISOString().slice(5, 10); }
      css();
      if (lsGet("stw_trial_card_seen") !== day()) { lsSet("stw_trial_card_seen", day()); hit("/__paywall/trial_card"); ga("trial_card_shown", { words: st.w, lessons: st.l, will_renew: t.willRenew }); }
      return `<div class="tw-trial" id="twTrialCard">
        <div class="tw-trial-top"><span class="tw-trial-ic">${ic("sparkle", 20)}</span><b class="tw-trial-t">${esc(title)}</b>
          <button class="tw-trial-x" onclick="TrialCard.dismiss()" aria-label="${esc(x.close)}">${ic("x", 16)}</button></div>
        <p class="tw-trial-s">${esc(fill(t.willRenew ? x.renew : x.end, { d }))}</p>
        <button class="btn primary" onclick="TrialCard.open()">${esc(x.cta)}</button></div>`;
    } catch (e) { return ""; }
  }
  function dismiss() { lsSet("stw_trial_card_x", day()); ga("trial_card_close"); document.getElementById("twTrialCard")?.remove(); }
  function open() {
    hit("/__paywall/trial"); ga("trial_card_click");
    try { window.ReactNativeWebView.postMessage(JSON.stringify({ type: "OPEN_PAYWALL", intent: "trial", lang: lang() })); } catch (e) {}
  }
  // 原生讀到試用狀態(或狀態變了)會呼叫這個 → 首頁重畫
  if (typeof window !== "undefined") window.stwTrialUpdate = function () {
    try { if (document.getElementById("panel-path")?.classList.contains("on") && typeof PA !== "undefined" && PA.render) PA.render(); } catch (e) {}
  };
  return { card, dismiss, open, _trial: trial, _stats: stats };
})();
if (typeof window !== "undefined") window.TrialCard = TrialCard;
