// StayTW Study — 付費牆＋每日免費額度（StayJP「內容免費、工具計次」模式）
// ・内容（単語リスト・文法・フレーズ閲覧）は永久無料
// ・練習ツールは1日の無料枠つき → 使い切ると Paywall モーダル
// ・解鎖状態の出所（優先順）:
//     1. iOS ネイティブ（WebView から window.stwSetEntitled(true) を注入 / postMessage）
//     2. Firestore users/{uid}.premium（ログイン時に sync.js が反映）
//     3. localStorage "stw_premium"
// ・iOS シェル内では「アップグレード」→ ReactNativeWebView.postMessage({type:"OPEN_PAYWALL"})
//   単体 Web では「iOS アプリで解鎖」の案内を表示（Web 決済はやらない方針）
const Paywall = (() => {
  const QUOTA_KEY = "stw_quota";
  // 1日の無料枠。2026-09 に線を引き直した。
  //
  // 前は quiz3/speak2/writing1/aiscore1/ytsquiz1 と細かく数えていたが、
  // 小さな「ダメ」が一日に何度も出るだけで、転換にはつながっていなかった
  // (課金画面が出るのは全訪問の 3%、そのほとんどが苛立った瞬間)。やめた。
  //
  // 今の考え方:
  //   ・元手のかからないもの(クイズ・発音採点＝端末内の LCS 比較)は無制限で無料。
  //     発音採点はこのアプリで一番「おっ」と言われる所なので、絶対に閉じない。
  //   ・毎日きちんとやる人にだけ効く 1 つ(復習)と、区切りの 1 つ(模試)だけ 1 日 1 回。
  //   ・呼ぶたびに本当にお金がかかるもの(作文の AI 採点・AI 会話)と、
  //     答え合わせ(影片測驗)は Premium 限定。LIMITS に無い=0 回なので枠は書かない。
  const LIMITS = { srs: 1, exam: 1 };
  const SRS_FREE_CARDS = 10;
  // 買い切りは年額の 2.2 倍しか取れていなかった（原価は永久に続くのに）。年額の約 3 倍へ。
  // 2026-11-26 起月費調漲(NT$299 等值,日幣 ¥1,500);日期到了自動換
  const PRICES = { monthly: Date.now() >= Date.parse("2026-11-26T00:00:00+08:00") ? "¥1,500" : "¥980", yearly: "¥5,800", lifetime: "¥17,800" };
  // 単語帳（★）の無料上限。辞書を引く人＝いちばん多い層が自然に Premium に出会う接点。
  const FAV_FREE_MAX = 20;
  // ストアの出し分け。以前は誰に対しても App Store を開いていたので、Android と PC の人には
  // 「買う手段が存在しない」状態だった（＝ web の売上がゼロだった理由）。
  const STORE_IOS = "https://apps.apple.com/app/id6794272037";
  const STORE_ANDROID = "https://play.google.com/store/apps/details?id=com.staytw.app";
  const ANDROID_LIVE = true;    // 2026-10-09 Play 正式公開
  function device() {
    const ua = (typeof navigator !== "undefined" && navigator.userAgent) || "";
    if (/android/i.test(ua)) return "android";
    if (/iphone|ipad|ipod/i.test(ua)) return "ios";
    return "desktop";
  }

  function today() { return new Date().toISOString().split("T")[0]; }
  function load() {
    try {
      const q = JSON.parse(localStorage.getItem(QUOTA_KEY)) || {};
      if (q.date !== today()) return { date: today(), counts: {} };
      return q;
    } catch (e) { return { date: today(), counts: {} }; }
  }
  function save(q) { localStorage.setItem(QUOTA_KEY, JSON.stringify(q)); }

  // ★ Web 無料公開フラグ：以前は Web 全解放だったが、iOS アプリ公開後は Web でも
  //   無料枠を適用し、上限に達したら「アプリで解鎖」へ誘導する（課金は App 内 IAP のみ）。
  //   コンテンツ（単語・文法・フレーズ・注音・辞書）は gate() を通さないので常に無料。
  const PREVIEW_FREE = false;
  // 無料開放するアカウント（メールのハッシュで判定。生メールを公開JSに載せないため）
  const WHITELIST_HASHES = ["81d521e5"];
  function fnv1a(s) { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(16).padStart(8, "0"); }
  function isWhitelisted() {
    try {
      const u = JSON.parse(localStorage.getItem("stw_user") || "null");
      const email = u && u.email ? String(u.email).trim().toLowerCase() : "";
      return !!email && WHITELIST_HASHES.includes(fnv1a(email));
    } catch (e) { return false; }
  }
  function isPremium() {
    // Web は課金導線が無いので常に全解放（集客ファネル）。iOS アプリ内だけ課金を強制する。
    if (PREVIEW_FREE && !(typeof window !== "undefined" && window.ReactNativeWebView)) return true;
    if (isWhitelisted()) return true;                       // 指定アカウントは常に解鎖
    if (typeof window !== "undefined" && window.__STW_ENTITLED) return true;
    return localStorage.getItem("stw_premium") === "1";
  }
  // ネイティブ / sync.js から呼ばれる
  function setEntitled(on) {
    if (on) localStorage.setItem("stw_premium", "1");
    else localStorage.removeItem("stw_premium");
    if (typeof window !== "undefined") window.__STW_ENTITLED = !!on;
    document.querySelectorAll(".pw-quota").forEach(el => el.remove());
    close();
  }

  function used(feature) { return load().counts[feature] || 0; }
  function left(feature) { return Math.max(0, (LIMITS[feature] || 0) - used(feature)); }

  // gate: 枠が残っていれば消費して実行、無ければ Paywall を表示
  function gate(feature, fn) {
    if (isPremium()) { fn(); return true; }
    const q = load();
    const n = q.counts[feature] || 0;
    if (n >= (LIMITS[feature] || 0)) { show(feature); return false; }
    q.counts[feature] = n + 1;
    save(q);
    fn();
    return true;
  }


  // ツールのホーム画面に出すバッジ。3 通りある:
  //   枠があるもの → 残り回数 / Premium のみ → その旨 / 無料で無制限 → 何も出さない
  function quotaBadge(feature) {
    if (isPremium()) return "";
    if (PRO_ONLY.indexOf(feature) >= 0) return `<div class="pw-quota pro">${twT("pwProOnly")}</div>`;
    if (!LIMITS[feature]) return "";
    return `<div class="pw-quota">${twT("pwQuotaLeft")}: <b>${left(feature)} / ${LIMITS[feature]}</b></div>` + (feature === "srs" ? srsFreeNote() : "");
  }
  // 複習不是「付費才有」：免費每天 1 次、每次最多 SRS_FREE_CARDS 張。以前只寫「今日の無料枠 1 / 1」，
  // 有人以為複習整個要付費（2026-12-05 Threads 留言「Why is SRS behind a paywall」）→ 在複習頁直接寫清楚。
  const SRS_NOTE = {
    ja: "無料プラン：復習は1日1回、1回につき最大{n}枚まで。Premiumなら制限なし。",
    en: "Free plan: 1 review session a day, up to {n} cards each time. Premium removes the limit.",
    ko: "무료 플랜: 복습은 하루 1회, 한 번에 최대 {n}장까지. Premium은 제한이 없어요.",
    vi: "Gói miễn phí: mỗi ngày 1 lượt ôn tập, mỗi lượt tối đa {n} thẻ. Premium không giới hạn.",
    id: "Paket gratis: 1 sesi ulasan per hari, maksimal {n} kartu per sesi. Premium tanpa batas.",
  };
  function srsFreeNote() {
    let l = "ja"; try { l = twGetLang(); } catch (e) {}
    return `<div class="pw-quota-note" style="font-size:12.5px;line-height:1.7;color:var(--tx3);margin-top:6px">${(SRS_NOTE[l] || SRS_NOTE.en).replace("{n}", String(SRS_FREE_CARDS))}</div>`;
  }

  const isNative = () => typeof window !== "undefined" && !!window.ReactNativeWebView;

  // 付費牆被看到幾次 = 轉換漏斗的分母。記到 hits(path=/__paywall/<feature>) 與 GA4 事件，後台「熱門路徑」就看得到。
  function track(feature) {
    try { fetch("/api/hit", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ path: "/__paywall/" + feature, ref: location.pathname, app: !!(window.STAYTW_NATIVE && window.STAYTW_NATIVE.isNativeApp) }) }); } catch (e) {}
    try { if (typeof gtag === "function") gtag("event", "paywall_shown", { feature }); } catch (e) {}
  }

  // 限時優惠(2026-11-10 Mia):App 內首次開啟 72 小時(既有用戶更新後一次性 72 小時)年費/買斷改賣約 9 折的商品。
  //   時間與「商店真的給得出限時商品」都由原生判斷,確認後才注入 STAYTW_NATIVE.offerEndsAt(舊版 App、iOS 商品未過審 → 沒有值 → 這裡什麼都不出)。
  //   金額不寫在這裡(各國商店價不同),點進原生付費牆看實價。
  function nativeOffer() {
    const n = (typeof window !== "undefined") && window.STAYTW_NATIVE;
    if (!n || !n.offerEndsAt || isPremium()) return null;
    const left = n.offerEndsAt - Date.now();
    return left > 0 ? { left, kind: n.offerKind } : null;
  }
  function fmtRough(ms) {
    const h = Math.floor(ms / 3600e3);
    return h >= 24 ? twT("offerDH").replace("{d}", Math.floor(h / 24)).replace("{h}", h % 24) : h >= 1 ? twT("offerH").replace("{h}", h) : twT("offerM").replace("{m}", Math.max(1, Math.floor(ms / 60e3)));
  }
  function offerCard() {
    const o = nativeOffer(); if (!o) return "";
    return `<button class="tw-offer" onclick="Paywall.offerOpen()">
      <span class="tw-offer-ic">${icon("clock", { size: 20 })}</span>
      <span class="tw-offer-tx"><b>${twT("offerTitle")}</b><small>${twT("offerSub").replace("{t}", fmtRough(o.left))}</small></span>
      <span class="tw-offer-go">${twT("offerGo")}</span></button>`;
  }
  function offerOpen() { track("offer"); openNative(); }
  // 原生確認有限時商品後會呼叫這個 → 首頁重畫,卡片才出現
  if (typeof window !== "undefined") window.stwOfferUpdate = function () {
    try { if (document.getElementById("panel-path")?.classList.contains("on") && typeof PA !== "undefined" && PA.render) PA.render(); } catch (e) {}
  };

  // 「機能一覧」だけの paywall は効かない。ネイティブ側（src/components/Paywall.tsx）は
  // 実価格・月あたり・51%・無料試用まで出しているのに、web はどれも無かったので揃える。
  const TRIAL_DAYS = 7;                                   // App Store Connect の introductory offer（2026-09-16 設定）と一致
  const YEARLY_PER_MONTH = "¥483";                        // 5,800 / 12（切り上げ）
  // その人がすでに積んだもの（語数・連続日数）を出す。止めるのが惜しくなる方が、機能を並べるより強い。
  function investedLine() {
    let words = 0, streak = 0;
    try { words = Object.keys(JSON.parse(localStorage.getItem("stw_srs") || "{}")).length; } catch (e) {}
    try { streak = (typeof getStreak === "function" ? getStreak().cur : 0) || 0; } catch (e) {}
    if (words < 5) return "";                             // 始めたばかりの人に出しても白々しい
    const t = streak > 0 ? twT("pwInvestedBoth").replace("{w}", words).replace("{d}", streak)
                         : twT("pwInvested").replace("{w}", words);
    return `<p class="pw-invested">${t}</p>`;
  }

  // 闖關の壁の中身:今日の成果と、次の課・残りの量
  function lessonsContext() {
    try {
      const lv = (typeof currentLevel !== "undefined") ? currentLevel : "l1";
      const pk = (typeof LS !== "undefined" && LS.peek) ? LS.peek(lv) : null;
      if (!pk) return "";
      const today = new Date().toISOString().split("T")[0];
      let w = 0; try { const d = JSON.parse(localStorage.getItem("stw_srs") || "{}"); for (const k in d) if (d[k] && d[k].lastReview === today && k.indexOf(":g#") < 0) w++; } catch (e) {}
      const used = LS.quota ? LS.quota().used : 0;
      const e = (x) => String(x == null ? "" : x).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
      const nx = pk.next;
      const prev = nx ? (nx.ws.length ? nx.ws.join("・") : nx.gs.join("・")) : "";
      return `<div class="pw-ls">
        <div class="pw-ls-today">${icon("check", { size: 16 })} ${e(twT("pwLsToday").replace("{l}", used).replace("{w}", w))}</div>
        ${nx ? `<div class="pw-ls-next"><span>${e(twT("pwLsNext"))}</span><b>${e(nx.title)}</b>${prev ? `<em>${e(prev)}…</em>` : ""}</div>` : ""}
        <div class="pw-ls-rest">${e(twT("pwLsRest").replace("{n}", pk.rest).replace("{g}", pk.restG))}</div>
      </div>`;
    } catch (err) { return ""; }
  }

  // Premium だけのもの。枠が「0 回」なのではなく、そもそも枠という考え方ではない。
  const PRO_ONLY = ["writing", "aiscore", "ytsquiz", "article", "provocab", "lessons"];

  function lsHitNow() { try { const qq = LS.quota(); return qq.used >= qq.free; } catch (e) { return true; } }
  function show(feature) {
    const bg = document.getElementById("pwBg");
    if (!bg) return;
    track(feature);
    const featName = { quiz: twT("toolQuiz"), srs: twT("toolSrs"), exam: twT("toolExam"), speak: twT("toolSpeak"), writing: twT("toolWrite"), aiscore: twT("wrAiScore"), listen: twT("lsTitle"), fav: twT("pwFavName"), ytsquiz: twT("ytsQzTitle"), ytshadow: twT("toolYts"), provocab: twT("pwProVocab"), lessons: twT("pwLessons"), aichat: twT("toolAiChat") }[feature] || "";
    const desc = feature === "onboard" ? ((window.OnboardPlan && OnboardPlan.pwDesc()) || "")
      : feature === "article" ? twT("pwContentHit")
      : feature === "myvocab" ? twT("pwMyVocabHit").replace("{n}", String((typeof MyVocab !== "undefined" && MyVocab.FREE_MAX) || 10))
      : feature === "fav" ? twT("pwFavHit").replace("{n}", String(FAV_FREE_MAX))
      // Premium 限定のものに「今日の無料枠を使い切りました」と出すのは嘘。枠ではなく線。
      : feature === "lessons" && !lsHitNow() ? twT("pwLessonsMore").replace(/\{n\}/g, String((typeof LS !== "undefined" && LS.quota) ? LS.quota().free : 2))
      : feature === "lessons" ? twT("pwLessonsHit").replace(/\{n\}/g, String((typeof LS !== "undefined" && LS.quota) ? LS.quota().free : 2))
      : PRO_ONLY.indexOf(feature) >= 0 ? twT("pwProHit").replace("{f}", featName)
      : twT("pwLimitHit").replace("{f}", featName);
    // 闖關の壁(曝光の 6 割)は機能一覧ではなく「今日やったこと → 次に待っている課 → 今すぐ続ける」で見せる。
    // 2 課やり終えた直後=いちばん乗っている時に出る壁なので、その勢いを切らない選択肢として Premium を置く
    // 今日のぶんを使い切っていない人が自分で「Premium を見る」を押したときは、「今日の 2 課おつかれさま」は嘘になる(2026-12-06 実測)
    let lsHit = false; try { const qq = LS.quota(); lsHit = qq.used >= qq.free; } catch (e) {}
    const lsCtx = feature === "lessons" && lsHit ? lessonsContext() : "";
    document.getElementById("pwBox").innerHTML = `
      <button class="qclose" style="float:right" onclick="Paywall.close()">✕</button>
      <div style="text-align:center;padding:8px 0 4px">
        <img class="il" src="images/il/05_premium.webp" alt="" width="110" height="110" style="width:110px;height:110px;display:block;margin:0 auto">
        <h3 style="font-family:var(--serif);font-size:21px;font-weight:700;margin:10px 0 4px">${lsCtx ? twT("pwLsTitle") : twT("pwTitle")}</h3>
        <p style="font-size:13.5px;color:var(--tx2)">${lsCtx ? twT("pwLsChoice").replace(/\{n\}/g, String((typeof LS !== "undefined" && LS.quota) ? LS.quota().free : 2)) : desc}</p>
      </div>
      ${lsCtx || investedLine()}
      <ul class="pw-benefits">
        <li>✓ ${twT("pwB1")}</li>
        <li>✓ ${twT("pwB2")}</li>
        <li>✓ ${twT("pwB3")}</li>
        <li>✓ ${twT("pwB4")}</li>
      </ul>
      <div class="pw-plans">
        <div class="pw-plan" data-plan="monthly"><b>${PRICES.monthly}</b><span>${twT("pwMonthly")}</span></div>
        <div class="pw-plan hot" data-plan="yearly"><span class="pw-tag">${twT("pwBest")}</span><b>${PRICES.yearly}</b><span>${twT("pwYearly")}</span>
          <em class="pw-per">${twT("pwPerMonth").replace("{p}", YEARLY_PER_MONTH)}</em></div>
        <div class="pw-plan" data-plan="lifetime"><b>${PRICES.lifetime}</b><span>${twT("pwLifetime")}</span></div>
      </div>
      ${!isNative() && window.NewYear && NewYear.payLine ? NewYear.payLine(() => { if (bg.classList.contains("show")) show(feature); }) : ""}
      <p class="pw-trial">${icon("gift",{size:15})} ${twT("pwTrial").replace("{n}", String(TRIAL_DAYS))}</p>
      ${isNative() && nativeOffer() ? `<p class="pw-trial tw-offer-line">${icon("clock",{size:15})} ${twT("offerTitle")}・${twT("offerSub").replace("{t}", fmtRough(nativeOffer().left))}</p>` : ""}
      ${isNative() ? `<button class="btn primary" style="width:100%;padding:13px" onclick="Paywall.openNative()">${twT("pwCtaNative")}</button>` : webCta()}
      ${feature === "fav" || feature === "article" || feature === "myvocab" || feature === "onboard" || lsCtx ? "" : `<p style="text-align:center;font-size:12px;color:var(--tx3);margin-top:10px">${twT("pwTomorrow")}</p>`}`;
    wirePlans(bg);
    bg.classList.add("show");
  }
  // 2026-12-25 Mia:「這頁不能選,點過買下頁才能選」→ 方案卡直接可以點。網頁:開結帳並選好那個方案;App 內:開商店付費牆(Apple 3.1.1,App 內不走網頁金流)
  function wirePlans(bg) {
    try {
      bg.querySelectorAll(".pw-plans .pw-plan[data-plan]").forEach((el) => {
        el.style.cursor = "pointer"; el.setAttribute("role", "button"); el.tabIndex = 0;
        const go = () => { if (isNative()) openNative(); else if (window.StayPay) StayPay.open(el.dataset.plan); };
        el.onclick = go; el.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); } };
      });
    } catch (e) {}
  }

  function close() { document.getElementById("pwBg")?.classList.remove("show"); }
  function openNative() {
    try { window.ReactNativeWebView.postMessage(JSON.stringify({ type: "OPEN_PAYWALL", lang: twGetLang() })); } catch (e) {}
  }
  // Web の CTA。iPhone なら App Store、Android は（公開後）Play、まだなら待機リスト、PC は両方案内。
  // 網頁直接購買(綠界網頁版,共用 staypay):只在一般瀏覽器出現;App 內(WebView)絕不出現(Apple 3.1.1)。網頁只賣年費(一次付清)與終身。
  const WEB_BUY = { ja: ["Web で購入(カード・ATM・コンビニ)", "年額は一括払い・自動更新なし、買い切りは一度きり。支払い後すぐ Web で解鎖。"], en: ["Buy on the web (card / ATM / store)", "Yearly is a one-time payment with no auto-renewal; lifetime is pay once. Unlocks on the web right after payment."], ko: ["웹에서 구매(카드·ATM·편의점)", "연간은 일시불·자동 갱신 없음, 평생은 한 번 결제. 결제 후 웹에서 바로 해제."], vi: ["Mua trên web (thẻ / ATM / cửa hàng)", "Gói năm trả một lần không tự gia hạn; gói trọn đời trả một lần. Mở khóa trên web ngay sau khi thanh toán."], id: ["Beli di web (kartu / ATM / minimarket)", "Tahunan dibayar sekali tanpa perpanjangan otomatis; seumur hidup bayar sekali. Terbuka di web segera setelah pembayaran."], zh: ["網頁直接購買（信用卡／ATM／超商）", "年費一次付清不自動續扣、終身付一次；付款後網頁立即解鎖。"] };
  function webBuyBtn() {
    if (isNative()) return "";
    const t = WEB_BUY[twGetLang()] || WEB_BUY.en;
    return `<button class="btn primary" style="width:100%;padding:13px;margin-bottom:8px" onclick="if(window.StayPay)StayPay.open()">${t[0]}</button>
      <p style="font-size:12px;color:var(--tx3);margin:0 0 12px">${t[1]}</p>`;
  }
  function webCta() {
    const d = device();
    const label = d === "android" ? (ANDROID_LIVE ? twT("pwCtaAndroid") : twT("pwCtaAndroidSoon")) : twT("pwCtaIos");
    const note = d === "desktop" ? twT("pwWebNoteDesktop") : twT("pwWebNote");
    const sub = (d !== "android" && !ANDROID_LIVE)
      ? `<p style="font-size:12px;margin-top:6px"><a href="javascript:void(0)" onclick="Paywall.androidWait()" style="color:var(--ac)">${twT("pwAndroidWaitLink")}</a></p>` : "";
    return webBuyBtn() + `<div style="text-align:center">
        <button class="btn primary" style="width:100%;padding:13px" onclick="Paywall.openStore()">${label}</button>
        <p style="font-size:12px;color:var(--tx3);margin-top:8px">${note}</p>${sub}
      </div>`;
  }
  function openStore() {
    const d = device();
    if (d === "android") { if (ANDROID_LIVE) window.open(STORE_ANDROID, "_blank"); else androidWait(); return; }
    window.open(STORE_IOS, "_blank");
  }
  // Play 版がまだ無い間、Android の人を取りこぼさないためのメール待機リスト（/api/subscribe に貯める）。
  function androidWait() {
    const bg = document.getElementById("pwBg"), box = document.getElementById("pwBox");
    if (!bg || !box) return;
    box.innerHTML = `
      <button class="qclose" style="float:right" onclick="Paywall.close()">✕</button>
      <div style="text-align:center;padding:8px 0 4px">
        <img src="images/v2/e1-stand-smile.webp" alt="" style="width:66px;height:auto">
        <h3 style="font-family:var(--serif);font-size:20px;font-weight:700;margin:10px 0 4px">${twT("pwAndroidTitle")}</h3>
        <p style="font-size:13.5px;color:var(--tx2);margin-bottom:12px">${twT("pwAndroidDesc")}</p>
      </div>
      <input id="pwAwMail" type="email" inputmode="email" autocomplete="email" placeholder="you@example.com"
             style="width:100%;padding:12px;border:1px solid var(--line);border-radius:10px;background:var(--bg2);color:var(--tx);font:inherit;font-size:15px">
      <button class="btn primary" style="width:100%;padding:13px;margin-top:10px" onclick="Paywall.androidWaitSend()">${twT("pwAndroidCta")}</button>
      <p id="pwAwMsg" style="text-align:center;font-size:12px;color:var(--tx3);margin-top:10px">${twT("pwAndroidNote")}</p>`;
    bg.classList.add("show");
    try { document.getElementById("pwAwMail").focus(); } catch (e) {}
  }
  async function androidWaitSend() {
    const el = document.getElementById("pwAwMail"), msg = document.getElementById("pwAwMsg");
    const email = (el && el.value || "").trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { if (msg) { msg.textContent = twT("pwAndroidBad"); msg.style.color = "var(--ac)"; } return; }
    let ok = false;
    try {
      const r = await fetch("/api/subscribe", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, lang: (typeof twGetLang === "function" ? twGetLang() : ""), source: "android_wait" }) });
      ok = r.ok;
    } catch (e) {}
    if (!ok) { if (msg) { msg.textContent = twT("pwAndroidFail"); msg.style.color = "var(--ac)"; } return; }
    if (msg) { msg.textContent = twT("pwAndroidThanks"); msg.style.color = "var(--tx3)"; }
    if (el) el.style.display = "none";
    document.querySelector("#pwBox .btn.primary")?.remove();
  }

  // ネイティブ側から window.stwSetEntitled(true/false) を注入して呼ぶ
  if (typeof window !== "undefined") window.stwSetEntitled = setEntitled;

  return { gate, isPremium, setEntitled, quotaBadge, left, show, close, openNative, openStore, nativeOffer, offerCard, offerOpen, androidWait, androidWaitSend, device, ANDROID_LIVE, LIMITS, SRS_FREE_CARDS, FAV_FREE_MAX };
})();
// ★重要：Paywall は const 宣言なので window に自動では乗らない。renderProfile / twUpgrade が
//   window.Paywall で判定・呼び出しており、undefined だと「アップグレード無反応」になる（TTS/STW_WEB と同じ罠）。
if (typeof window !== "undefined") window.Paywall = Paywall;

// ── 網頁直接購買(綠界網頁版,五站共用 staypay):只在一般瀏覽器載入;App 內(WebView)不載、不出現任何網頁價(Apple 3.1.1)
if (typeof window !== "undefined" && !window.ReactNativeWebView && !(window.STAYTW_NATIVE && window.STAYTW_NATIVE.isNativeApp)) {
  window.STAYPAY_CFG = { product: "staytw", name: "StayTW", sessionKey: "stw_session", api: "/pay", app: "/?app=1", lang: () => twGetLang(), login: () => { if (window.STW_WEB) STW_WEB.login(); }, refundUrl: "/refund?lang=" + twGetLang() };
  const _sp = document.createElement("script"); _sp.src = "webpay.js?v=6"; _sp.async = true; document.head.appendChild(_sp);
}
