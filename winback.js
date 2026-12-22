// 取消後的限時價提示(2026-12-04)。後端 /api/me、/api/cancel-survey 回 winback:{endsAt} 的帳號,到 endsAt 為止付費牆是家族價那組商品(約 8 折)。
// 這支只負責「告訴他有這件事」:答完取消問卷當下跳一次;之後期限內每天最多再提醒一次、總共最多三次。不寫金額(各國商店價不同),按鈕開付費牆看實價。
// 不放 emoji、不用原生 alert。
(function () {
  const TX = {
    "zh-TW": { t1: "謝謝你告訴我們", t2: "給你的限時優惠", d: "如果你比較想一次付清、不想被自動扣款：到 {d} 為止，年繳和買斷方案都是限時優惠價（約 8 折）。", dy: "到 {d} 為止，年繳方案是限時優惠價（約 8 折）。", go: "看方案", no: "先不用" },
    "zh-CN": { t1: "谢谢你告诉我们", t2: "给你的限时优惠", d: "如果你更想一次付清、不想被自动扣款：到 {d} 为止，年付和买断方案都是限时优惠价（约 8 折）。", dy: "到 {d} 为止，年付方案是限时优惠价（约 8 折）。", go: "看方案", no: "先不用" },
    ja: { t1: "ご回答ありがとうございます", t2: "期間限定の特別価格", d: "{d}まで、年額プランと買い切りプランを特別価格(約20%オフ)でご利用いただけます。自動更新が気になる方は、買い切りなら一度のお支払いだけです。", dy: "{d}まで、年額プランを特別価格(約20%オフ)でご利用いただけます。", go: "プランを見る", no: "今はいい" },
    ko: { t1: "답변 감사합니다", t2: "기간 한정 특별가", d: "{d}까지 연간 플랜과 평생 이용권을 특별가(약 20% 할인)로 이용할 수 있어요. 자동 결제가 부담된다면 평생 이용권은 한 번만 결제하면 돼요.", dy: "{d}까지 연간 플랜을 특별가(약 20% 할인)로 이용할 수 있어요.", go: "플랜 보기", no: "괜찮아요" },
    en: { t1: "Thanks for telling us", t2: "A limited-time price for you", d: "Until {d}, the yearly and lifetime plans are about 20% off. If you'd rather not be charged automatically, lifetime is a one-time payment.", dy: "Until {d}, the yearly plan is about 20% off.", go: "See plans", no: "Not now" },
    vi: { t1: "Cảm ơn bạn đã chia sẻ", t2: "Ưu đãi có thời hạn dành cho bạn", d: "Đến {d}, gói năm và gói mua đứt được giảm khoảng 20%. Nếu bạn không muốn bị trừ tiền tự động, gói mua đứt chỉ thanh toán một lần.", dy: "Đến {d}, gói năm được giảm khoảng 20%.", go: "Xem các gói", no: "Để sau" },
    id: { t1: "Terima kasih sudah memberi tahu kami", t2: "Harga khusus terbatas untukmu", d: "Sampai {d}, paket tahunan dan paket sekali bayar diskon sekitar 20%. Kalau tidak ingin ditagih otomatis, paket sekali bayar cukup dibayar satu kali.", dy: "Sampai {d}, paket tahunan diskon sekitar 20%.", go: "Lihat paket", no: "Nanti saja" },
  };
  const YEARLY_ONLY = /stayth/.test(location.hostname);   // StayTH 不賣買斷
  function lang() {
    try {
      const L = window.KRLang || window.ENLang || window.THLang;
      const v = (L && L.get && L.get()) || localStorage.getItem("stw-lang") || localStorage.getItem("skr_lang") || localStorage.getItem("sen_lang") || localStorage.getItem("sth_lang") || "";
      if (TX[v]) return v;
      const b = String(v).split("-")[0]; if (TX[b]) return b;
      if (b === "zh") return "zh-TW";
    } catch (e) {}
    return /staytw/.test(location.hostname) ? "ja" : "en";
  }
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const p2 = (n) => (n < 10 ? "0" : "") + n;
  function when(ms) { const d = new Date(ms); return (d.getMonth() + 1) + "/" + d.getDate() + " " + p2(d.getHours()) + ":" + p2(d.getMinutes()); }
  function css() {
    if (document.getElementById("wb-css")) return;
    const st = document.createElement("style"); st.id = "wb-css";
    st.textContent = `
.wbk-bg{position:fixed;inset:0;z-index:9001;background:rgba(0,0,0,.45);display:flex;align-items:flex-end;justify-content:center;padding:16px;padding-bottom:calc(16px + env(safe-area-inset-bottom,0px));box-sizing:border-box}
@media(min-width:560px){.wbk-bg{align-items:center}}
.wbk-box{width:100%;max-width:440px;box-sizing:border-box;background:var(--bg2,#fff);color:var(--tx,#1c1c1e);border:1px solid var(--line,#ddd5c0);border-radius:16px;padding:22px 20px 16px;box-shadow:0 12px 40px rgba(0,0,0,.25)}
.wbk-box h3{margin:0 0 10px;font-size:18px;line-height:1.4}
.wbk-box p{margin:0 0 18px;font-size:14.5px;line-height:1.7;color:var(--tx,#1c1c1e);overflow-wrap:anywhere}
.wbk-acts{display:flex;gap:10px}
.wbk-acts .btn{flex:1;min-width:0;padding:12px;font-size:15px}
.wbk-acts .wbk-no{color:var(--tx2,#6a6a6a)}`;
    document.head.appendChild(st);
  }
  function hit(tag) { try { fetch("/api/hit", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ path: "/__winback/" + tag }), keepalive: true }).catch(function () {}); } catch (e) {} }
  function show(wb, first) {
    if (!wb || !wb.endsAt || Date.now() > wb.endsAt || document.getElementById("wbkBg")) return;
    const L = TX[lang()]; css();
    const bg = document.createElement("div"); bg.className = "wbk-bg"; bg.id = "wbkBg";
    bg.innerHTML = `<div class="wbk-box" role="dialog" aria-modal="true"><h3>${esc(first ? L.t1 : L.t2)}</h3><p>${esc((YEARLY_ONLY ? L.dy : L.d).replace("{d}", when(wb.endsAt)))}</p>
      <div class="wbk-acts"><button type="button" class="btn wbk-no" id="wbkNo">${esc(L.no)}</button><button type="button" class="btn primary" id="wbkGo">${esc(L.go)}</button></div></div>`;
    document.body.appendChild(bg); hit(first ? "first" : "remind");
    try { const s = JSON.parse(localStorage.getItem("wbk_seen") || "{}"); localStorage.setItem("wbk_seen", JSON.stringify({ n: (s.n || 0) + 1, day: new Date().toDateString() })); } catch (e) {}
    bg.querySelector("#wbkNo").addEventListener("click", () => { bg.remove(); });
    bg.querySelector("#wbkGo").addEventListener("click", () => { bg.remove(); try { if (window.Paywall && Paywall.show) Paywall.show("winback"); } catch (e) {} });
  }
  // 之後開 App 的提醒:一天最多一次、總共最多三次(含答完問卷那次);畫面上有別的東西就等,最多等 5 分鐘。
  let queued = false;
  function maybe(wb) {
    if (queued || !wb || !wb.endsAt || Date.now() > wb.endsAt) return;
    try { const s = JSON.parse(localStorage.getItem("wbk_seen") || "{}"); if ((s.n || 0) >= 3 || s.day === new Date().toDateString()) return; } catch (e) { return; }
    queued = true; let tries = 0;
    const busy = () => { try { return !!(window.CancelSurvey && CancelSurvey._busy && CancelSurvey._busy()); } catch (e) { return true; } };
    const tick = () => {
      if (!busy() && document.visibilityState === "visible") return show(wb, false);
      if (++tries < 60) setTimeout(tick, 5000);
    };
    setTimeout(tick, 4000);
  }
  window.Winback = { show: show, maybe: maybe };
})();
