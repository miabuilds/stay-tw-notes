/* StayTW — 新手「每天幾分鐘 → 你的專屬計畫」(2026-11-17 Mia:「有啥可以先做的 做吧」)
 *
 * 為什麼:11/10 診斷 KR/TW 的付費牆「看到的人會買,但很少人碰到」。iOS 教育類前段班
 *   (PictureThis/Simply Piano/Headway/Learna…)都是「問幾題 → 給一份專屬計畫 → 計畫頁就是付費牆」。
 * 流程:pickPersona(目的) → 這裡兩步 → TOUR(原本的 4 步導覽)。跳過目的的人不出(不打擾)。
 *
 * 誠實原則:
 *  - 天數用真的課數算(data/lessons-*.json 的課數,下面 LESSONS),免費 = 1 天 2 課(lessons.js DAILY_FREE)。
 *  - Premium 一課約 3 分鐘 → 每天 分鐘/3 課。選 5 分鐘的人 Premium 也只有 2 課/天 → 不放比較,直接說免費版剛好夠。
 *  - 可以關、可以先免費。App 內不寫價格(價格只在原生付費牆);網頁點下去走 Paywall.show("onboard")。
 * 量測:看到計畫頁 → hits /__paywall/onboard_plan;點 Premium → /__paywall/onboard(網頁由 Paywall.show 記,App 由這裡記)。
 */
const OnboardPlan = (() => {
  const LESSONS = { l1: 80, l2: 112, l3: 126, l4: 256, l5: 397, l6: 544 };   // 2026-11-17 data/lessons-l*.json
  const FREE_PER_DAY = 2;
  const MINS = [5, 10, 15, 20];
  const TX = {
    ja: { q: "1 日どのくらい勉強しますか？", qd: "あとで設定から変えられます。", m: "{n} 分", lv: ["気軽に", "ふつう", "しっかり", "集中"],
      pt: "あなたの学習プラン", goal: "目的", start: "スタート", per: "{m} 分 ≈ 約 {l} 課", daily: "1 日", skip: "スキップ",
      fin: "Level {lv} をクリアするまで({c} 課・{w} 語)", pre: "Premium", free: "無料版", days: "約 {d} 日", eq: "1 日 {m} 分なら無料版(1 日 {f} 課)でちょうど足ります。",
      more: "Premium でできること", b1: "レッスンが 1 日 2 課まで → 無制限", b2: "記事すべて・上級単語", b3: "復習・模試が回数無制限",
      cta: "Premium でこのプランを始める", ctaFree: "まず無料ではじめる", note: "月額プランは 7 日間無料で試せます。いつでも解約できます。",
      pw: "あなたのプランを最短で。レッスン・復習・模試を回数制限なしで。", per_: { travel: "旅行・短期滞在", live: "台湾で暮らす・働く", exam: "TOCFL・試験対策" } },
    en: { q: "How much time per day?", qd: "You can change this later in Settings.", m: "{n} min", lv: ["Casual", "Regular", "Serious", "Intense"],
      pt: "Your learning plan", goal: "Goal", start: "Start at", per: "{m} min ≈ {l} lessons", daily: "Daily", skip: "Skip",
      fin: "To finish Level {lv} ({c} lessons · {w} words)", pre: "Premium", free: "Free", days: "~{d} days", eq: "At {m} min a day, the free plan ({f} lessons a day) is all you need.",
      more: "What Premium adds", b1: "Lessons: 2 a day → unlimited", b2: "All articles + advanced vocabulary", b3: "Unlimited reviews & mock exams",
      cta: "Follow this plan with Premium", ctaFree: "Start free first", note: "The monthly plan comes with a 7-day free trial. Cancel anytime.",
      pw: "Reach your goal faster — unlimited lessons, reviews and mock exams.", per_: { travel: "Travel / short stay", live: "Living or working in Taiwan", exam: "TOCFL / exams" } },
    ko: { q: "하루에 얼마나 공부할까요?", qd: "나중에 설정에서 바꿀 수 있어요.", m: "{n}분", lv: ["가볍게", "보통", "열심히", "집중"],
      pt: "나만의 학습 플랜", goal: "목표", start: "시작", per: "{m}분 ≈ {l}과", daily: "하루", skip: "건너뛰기",
      fin: "Level {lv} 끝내기까지 ({c}과 · {w}단어)", pre: "Premium", free: "무료", days: "약 {d}일", eq: "하루 {m}분이면 무료 버전(하루 {f}과)으로 충분해요.",
      more: "Premium으로 할 수 있는 것", b1: "레슨 하루 2과 → 무제한", b2: "모든 글 + 고급 단어", b3: "복습·모의고사 횟수 무제한",
      cta: "Premium으로 이 플랜 시작", ctaFree: "먼저 무료로 시작", note: "월간 플랜은 7일 무료 체험이 있어요. 언제든 해지할 수 있어요.",
      pw: "목표까지 가장 빠르게 — 레슨·복습·모의고사 무제한.", per_: { travel: "여행·단기 체류", live: "대만에서 생활·일하기", exam: "TOCFL·시험 대비" } },
    vi: { q: "Mỗi ngày bạn học bao lâu?", qd: "Bạn có thể đổi sau trong Cài đặt.", m: "{n} phút", lv: ["Nhẹ nhàng", "Bình thường", "Nghiêm túc", "Tập trung"],
      pt: "Kế hoạch học của bạn", goal: "Mục tiêu", start: "Bắt đầu từ", per: "{m} phút ≈ {l} bài", daily: "Mỗi ngày", skip: "Bỏ qua",
      fin: "Để học xong Level {lv} ({c} bài · {w} từ)", pre: "Premium", free: "Miễn phí", days: "~{d} ngày", eq: "Với {m} phút mỗi ngày, bản miễn phí ({f} bài/ngày) là đủ.",
      more: "Premium có thêm", b1: "Bài học: 2 bài/ngày → không giới hạn", b2: "Tất cả bài đọc + từ vựng nâng cao", b3: "Ôn tập & thi thử không giới hạn",
      cta: "Theo kế hoạch này với Premium", ctaFree: "Bắt đầu miễn phí trước", note: "Gói tháng có 7 ngày dùng thử miễn phí. Hủy bất cứ lúc nào.",
      pw: "Đạt mục tiêu nhanh nhất — bài học, ôn tập, thi thử không giới hạn.", per_: { travel: "Du lịch / lưu trú ngắn", live: "Sống hoặc làm việc ở Đài Loan", exam: "TOCFL / thi cử" } },
    id: { q: "Berapa lama belajar per hari?", qd: "Bisa diubah nanti di Pengaturan.", m: "{n} menit", lv: ["Santai", "Biasa", "Serius", "Intens"],
      pt: "Rencana belajarmu", goal: "Tujuan", start: "Mulai dari", per: "{m} menit ≈ {l} pelajaran", daily: "Per hari", skip: "Lewati",
      fin: "Untuk menyelesaikan Level {lv} ({c} pelajaran · {w} kata)", pre: "Premium", free: "Gratis", days: "~{d} hari", eq: "Dengan {m} menit per hari, versi gratis ({f} pelajaran/hari) sudah cukup.",
      more: "Yang ditambahkan Premium", b1: "Pelajaran: 2 per hari → tanpa batas", b2: "Semua artikel + kosakata lanjutan", b3: "Review & ujian simulasi tanpa batas",
      cta: "Ikuti rencana ini dengan Premium", ctaFree: "Mulai gratis dulu", note: "Paket bulanan ada uji coba gratis 7 hari. Bisa batal kapan saja.",
      pw: "Capai tujuanmu paling cepat — pelajaran, review, dan ujian simulasi tanpa batas.", per_: { travel: "Wisata / tinggal singkat", live: "Tinggal atau bekerja di Taiwan", exam: "TOCFL / ujian" } },
    zh: { q: "每天想學多久？", qd: "之後可以在設定裡改。", m: "{n} 分鐘", lv: ["輕鬆", "普通", "認真", "衝刺"],
      pt: "你的學習計畫", goal: "目標", start: "從這裡開始", per: "{m} 分鐘 ≈ {l} 課", daily: "每天", skip: "略過",
      fin: "學完 Level {lv}（{c} 課・{w} 個單字）", pre: "Premium", free: "免費版", days: "約 {d} 天", eq: "每天 {m} 分鐘的話，免費版（每天 {f} 課）剛好夠用。",
      more: "Premium 多了什麼", b1: "闖關每天 2 課 → 不限課數", b2: "全部文章＋進階單字", b3: "複習、模擬考不限次數",
      cta: "用 Premium 照這個計畫走", ctaFree: "先用免費版開始", note: "月費方案可以免費試用 7 天，隨時可以取消。",
      pw: "用最短的時間達成目標：闖關、複習、模擬考都不限次數。", per_: { travel: "旅行・短期停留", live: "在台灣生活・工作", exam: "TOCFL・考試" } },
  };
  const L = () => TX[(typeof twGetLang === "function" && twGetLang()) || "ja"] || TX.en;
  const isNative = () => typeof window !== "undefined" && !!window.ReactNativeWebView;
  const esc = (x) => String(x == null ? "" : x).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const fill = (s, o) => String(s).replace(/\{(\w+)\}/g, (_, k) => (o[k] != null ? o[k] : ""));
  const ic = (n, s) => (typeof window.icon === "function" ? window.icon(n, { size: s || 16 }) : "");
  function hit(path) {
    try { fetch("/api/hit", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ path, ref: location.pathname, app: !!(window.STAYTW_NATIVE && window.STAYTW_NATIVE.isNativeApp) }) }); } catch (e) {}
  }
  const ga = (ev, p) => { try { if (typeof gtag === "function") gtag("event", ev, p || {}); } catch (e) {} };

  let persona = "", mins = 0, bg = null;
  function css() {
    if (document.getElementById("obPlanCss")) return;
    const s = document.createElement("style"); s.id = "obPlanCss";
    s.textContent = `
#obPlanBg .quiz-box{max-width:420px;text-align:center;padding:22px 20px 18px}
.obp-h{font-family:var(--serif);font-size:20px;font-weight:700;margin:6px 0 4px;color:var(--tx)}
.obp-d{font-size:13px;color:var(--tx2);margin:0 0 18px}
.obp-mins{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.obp-min{display:flex;flex-direction:column;align-items:center;gap:4px;padding:16px 8px;border:1px solid var(--bd);border-radius:14px;background:var(--bg2);cursor:pointer;font-family:inherit;color:var(--tx)}
.obp-min b{font-size:18px;font-weight:700}
.obp-min span{font-size:12px;color:var(--tx2)}
.obp-min:active{background:var(--ac-soft)}
@media(hover:hover){.obp-min:hover{border-color:var(--ac);background:var(--ac-soft)}}
.obp-sum{display:flex;flex-direction:column;gap:0;text-align:left;border:1px solid var(--line);border-radius:14px;background:var(--bg2);margin:0 0 16px}
.obp-row{display:flex;justify-content:space-between;gap:12px;padding:11px 14px;font-size:13.5px;border-bottom:1px solid var(--line)}
.obp-row:last-child{border-bottom:0}
.obp-row span{color:var(--tx2)}
.obp-row b{color:var(--tx);font-weight:700;text-align:right}
.obp-fin{font-size:13px;color:var(--tx2);text-align:left;margin:0 0 10px}
.obp-bars{display:flex;flex-direction:column;gap:10px;margin:0 0 18px}
.obp-bar{display:grid;grid-template-columns:72px 1fr 64px;align-items:center;gap:10px;font-size:13px;text-align:left}
.obp-track{height:10px;border-radius:999px;background:var(--bg3);overflow:hidden}
.obp-fill{height:100%;border-radius:999px;background:var(--tx3)}
.obp-bar.pre .obp-fill{background:var(--ac)}
.obp-bar.pre b,.obp-bar.pre em{color:var(--ac)}
.obp-bar em{font-style:normal;font-weight:700;text-align:right;color:var(--tx2)}
.obp-eq{font-size:13px;color:var(--tx2);background:var(--bg3);border-radius:10px;padding:10px 12px;margin:0 0 18px;text-align:left;line-height:1.55}
.obp-more{text-align:left;margin:0 0 18px}
.obp-more h4{font-size:13.5px;font-weight:700;margin:0 0 8px;color:var(--tx)}
.obp-more li{list-style:none;display:flex;align-items:center;gap:8px;font-size:13px;color:var(--tx2);padding:6px 0}
.obp-more li svg{color:var(--ac);flex:none}
.obp-cta{width:100%;padding:13px;margin:0 0 10px}
.obp-free{width:100%;padding:11px;background:transparent;border:0;color:var(--tx2);font:inherit;font-size:14px;cursor:pointer}
.obp-note{font-size:11.5px;color:var(--tx3);margin:8px 0 0;line-height:1.5}`;
    document.head.appendChild(s);
  }
  // ───────── 整頁滑上來的兩步驟(2026-12-18 Mia:新手彈窗改成跟更新公告一樣的顯示方式、加動畫但不要卡;StayKR 同款)─────────
  // 只動 transform / opacity;開了「減少動態效果」就不播。高度不用 dvh。
  const OB_CSS = `
.ob2{position:fixed;inset:0;z-index:3900;display:flex;align-items:flex-end;justify-content:center;background:rgba(20,16,12,0);transition:background .32s ease;-webkit-tap-highlight-color:transparent}
.ob2.in{background:rgba(20,16,12,.34)}
.ob2-sheet{position:relative;width:100%;max-width:520px;height:100%;background:var(--bg);display:flex;flex-direction:column;overflow:hidden;transform:translate3d(0,100%,0);transition:transform .52s cubic-bezier(.32,.72,0,1);will-change:transform}
.ob2.in .ob2-sheet{transform:none}
.ob2.out .ob2-sheet{transform:translate3d(0,100%,0);transition-duration:.36s;transition-timing-function:cubic-bezier(.4,0,.8,.4)}
@media(min-width:560px){.ob2{align-items:center}.ob2-sheet{height:min(860px,92%);border-radius:28px;box-shadow:0 30px 80px rgba(0,0,0,.22)}}
.ob2-top{flex:none;position:relative;display:flex;align-items:center;justify-content:center;padding:calc(env(safe-area-inset-top) + 18px) 56px 10px;font-size:16px;font-weight:800;color:var(--tx);letter-spacing:.02em}
.ob2-x,.ob2-back{position:absolute;top:calc(env(safe-area-inset-top) + 8px);width:44px;height:44px;border:0;background:none;color:var(--tx2);display:flex;align-items:center;justify-content:center;cursor:pointer;border-radius:50%;font:inherit;font-size:17px}
.ob2-x{right:10px}.ob2-back{left:10px;font-size:26px;line-height:1;opacity:0;pointer-events:none;transition:opacity .25s ease}
.ob2-back.on{opacity:1;pointer-events:auto}
.ob2-x:active,.ob2-back:active{opacity:.5}
.ob2-prog{flex:none;height:4px;margin:0 26px 4px;border-radius:99px;background:var(--bg3,var(--line));overflow:hidden}
.ob2-prog i{display:block;height:100%;border-radius:99px;background:var(--ac);transform-origin:0 50%;transform:scaleX(.5);transition:transform .6s cubic-bezier(.22,1,.36,1)}
.ob2-view{flex:1;min-height:0;overflow:hidden}
.ob2-track{display:flex;height:100%;will-change:transform;transition:transform .5s cubic-bezier(.22,1,.36,1)}
.ob2-page{flex:0 0 100%;min-width:0;height:100%;display:flex;flex-direction:column;justify-content:center;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:0 22px calc(env(safe-area-inset-bottom) + 14px);text-align:center}
.ob2-stage{flex:1 0 132px;position:relative;display:flex;align-items:center;justify-content:center;max-height:300px}
.ob2-stage>img{position:relative;animation:ob2Bob 3.4s ease-in-out infinite}
@keyframes ob2Bob{0%,100%{transform:translate3d(0,3px,0)}50%{transform:translate3d(0,-5px,0)}}
@keyframes ob2Pop{from{opacity:0;transform:scale(.3)}to{opacity:1;transform:none}}
.ob2-dial{position:absolute;left:calc(50% + 46px);top:14%;width:64px;height:64px;border-radius:50%;background:var(--bg2);border:2px solid var(--ac);box-shadow:0 6px 16px rgba(0,0,0,.07);opacity:0;transform:scale(.3)}
.ob2-dial i{position:absolute;left:50%;top:50%;width:3px;margin-left:-1.5px;border-radius:3px;background:var(--ac);transform-origin:50% 100%}
.ob2-dial i:nth-child(1){height:22px;margin-top:-22px}.ob2-dial i:nth-child(2){height:15px;margin-top:-15px;background:var(--tx2);transform:rotate(60deg)}
.ob2-dial b{position:absolute;left:50%;top:50%;width:7px;height:7px;margin:-3.5px;border-radius:50%;background:var(--ac)}
.ob2-page.on .ob2-dial{animation:ob2Pop .6s cubic-bezier(.3,1.5,.6,1) .1s both}
.ob2-page.on .ob2-dial i:nth-child(1){animation:ob2Spin 6s linear infinite}
@keyframes ob2Spin{to{transform:rotate(360deg)}}
.ob2-sp{position:absolute;width:10px;height:10px;border-radius:50%;background:var(--ac);opacity:0}
.ob2-sp:nth-child(1){left:calc(50% - 84px);top:22%}.ob2-sp:nth-child(2){left:calc(50% + 78px);top:16%;background:#f5a623}.ob2-sp:nth-child(3){left:calc(50% - 98px);top:60%;background:#f5a623}.ob2-sp:nth-child(4){left:calc(50% + 92px);top:56%}
.ob2-page.on .ob2-sp{animation:ob2Spark 2.4s ease-in-out infinite}
.ob2-page.on .ob2-sp:nth-child(2){animation-delay:.3s}.ob2-page.on .ob2-sp:nth-child(3){animation-delay:.6s}.ob2-page.on .ob2-sp:nth-child(4){animation-delay:.9s}
@keyframes ob2Spark{0%,100%{opacity:0;transform:scale(.2)}45%{opacity:.9;transform:scale(1)}70%{opacity:0;transform:scale(1.5)}}
.ob2-h{flex:none;font-family:var(--serif);font-size:22px;line-height:1.35;font-weight:800;color:var(--tx);margin:4px 0 0}
.ob2-d{flex:none;font-size:14px;line-height:1.7;color:var(--tx2);margin:8px 0 18px}
.ob2-opts{flex:none;display:grid;grid-template-columns:1fr 1fr;gap:10px}
.ob2-opt{position:relative;display:flex;flex-direction:column;align-items:center;gap:4px;min-height:56px;padding:16px 8px;border:1.5px solid var(--line);border-radius:16px;background:var(--bg2);color:var(--tx);font:inherit;cursor:pointer;transition:transform .16s ease,border-color .2s ease,background .2s ease}
.ob2-opt b{font-size:19px;font-weight:700}.ob2-opt span{font-size:12.5px;color:var(--tx2)}
.ob2-opt:active{transform:scale(.97)}
.ob2-opt.sel{border-color:var(--ac);background:var(--ac-soft)}
.ob2-opt .ck{position:absolute;right:8px;top:8px;width:20px;height:20px;border-radius:50%;background:var(--ac);color:#fff;display:flex;align-items:center;justify-content:center;font-size:12px;font-style:normal;transform:scale(0);transition:transform .28s cubic-bezier(.3,1.5,.6,1)}
.ob2-opt.sel .ck{transform:none}
.ob2-skip{flex:none;align-self:center;margin-top:8px;padding:12px 18px;border:0;background:none;color:var(--tx2);font:inherit;font-size:14px;cursor:pointer}
.ob2-page .ob2-h,.ob2-page .ob2-d,.ob2-page .ob2-opt,.ob2-page .ob2-skip,.ob2-page .ob2-in{opacity:0;transform:translate3d(0,12px,0);transition:opacity .45s ease,transform .5s cubic-bezier(.22,1,.36,1),border-color .2s ease,background .2s ease}
.ob2-page.on .ob2-h,.ob2-page.on .ob2-d,.ob2-page.on .ob2-opt,.ob2-page.on .ob2-skip,.ob2-page.on .ob2-in{opacity:1;transform:none}
.ob2-page.on .ob2-h{transition-delay:.1s}.ob2-page.on .ob2-d{transition-delay:.16s}
.ob2-page.on .ob2-opt:nth-child(1),.ob2-page.on .ob2-in:nth-of-type(1){transition-delay:.22s}.ob2-page.on .ob2-opt:nth-child(2),.ob2-page.on .ob2-in:nth-of-type(2){transition-delay:.28s}
.ob2-page.on .ob2-opt:nth-child(3),.ob2-page.on .ob2-in:nth-of-type(3){transition-delay:.34s}.ob2-page.on .ob2-opt:nth-child(4),.ob2-page.on .ob2-in:nth-of-type(4){transition-delay:.4s}
.ob2-page.on .ob2-skip{transition-delay:.46s}
.ob2-page.on .ob2-opt.sel,.ob2-page.on .ob2-opt:active{transition-delay:0s}
.ob2-plan .ob2-stage{flex:0 0 118px}
.ob2-plan .obp-fill{transform-origin:0 50%;transform:scaleX(0);transition:transform 1s cubic-bezier(.22,1,.36,1) .55s}
.ob2-plan.on .obp-fill{transform:none}
.ob2-foot{margin-top:auto;padding-top:12px}
@media(max-height:640px){.ob2-stage{flex-basis:96px}.ob2-h{font-size:20px}.ob2-d{margin-bottom:12px}}
@media(prefers-reduced-motion:reduce){.ob2 *{animation:none!important}.ob2-sheet,.ob2-track,.ob2-prog i,.ob2-page *{transition-duration:.01s!important;transition-delay:0s!important}.ob2-dial{opacity:1;transform:none}}
`;
  let el = null, idx = 0, busyPick = false;
  function sheet() {
    if (el) return el;
    css();
    if (!document.getElementById("ob2Css")) { const st = document.createElement("style"); st.id = "ob2Css"; st.textContent = OB_CSS; document.head.appendChild(st); }
    const t = L();
    el = document.createElement("div");
    el.className = "ob2"; el.id = "ob2"; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-label", t.pt);
    el.innerHTML = `<div class="ob2-sheet">
      <div class="ob2-top"><button class="ob2-back" type="button" aria-label="‹" onclick="OnboardPlan.back()">‹</button><span>${esc(t.pt)}</span><button class="ob2-x" type="button" aria-label="${esc(t.skip)}" onclick="OnboardPlan.free()">✕</button></div>
      <div class="ob2-prog"><i></i></div>
      <div class="ob2-view"><div class="ob2-track"><section class="ob2-page"></section><section class="ob2-page ob2-plan"></section></div></div></div>`;
    document.body.appendChild(el);
    idx = 0;
    requestAnimationFrame(() => requestAnimationFrame(() => { if (el) el.classList.add("in"); }));
    return el;
  }
  function render(i, inner) {
    const root = sheet(), pages = root.querySelectorAll(".ob2-page");
    pages[i].innerHTML = inner; pages[i].scrollTop = 0;
    go(i);
  }
  function go(i) {
    if (!el) return;
    idx = i; busyPick = false;
    el.querySelector(".ob2-track").style.transform = `translate3d(${-i * 100}%,0,0)`;
    el.querySelector(".ob2-prog i").style.transform = `scaleX(${(i + 1) / 2})`;
    el.querySelector(".ob2-back").classList.toggle("on", i > 0);
    const pages = el.querySelectorAll(".ob2-page");
    requestAnimationFrame(() => requestAnimationFrame(() => { pages.forEach((p, k) => p.classList.toggle("on", k === i)); }));
  }
  function back() { if (!el) return false; if (idx > 0) { el.querySelectorAll(".ob2-opt.sel").forEach((x) => x.classList.remove("sel")); go(idx - 1); } else free(); return true; }
  function hide() {
    if (!el) return;
    const dead = el; el = null;
    dead.classList.remove("in"); dead.classList.add("out");
    setTimeout(() => { try { dead.remove(); } catch (e) {} }, 400);
  }

  function start(p) {
    persona = p || "";
    const t = L();
    render(0, `
      <div class="ob2-stage"><span class="ob2-dial" aria-hidden="true"><i></i><i></i><b></b></span><img src="images/v2/e4-plan.webp" alt="" style="width:104px;height:auto"></div>
      <h3 class="ob2-h">${esc(t.q)}</h3>
      <p class="ob2-d">${esc(t.qd)}</p>
      <div class="ob2-opts">${MINS.map((m, i) => `<button class="ob2-opt" type="button" onclick="OnboardPlan.pick(${m}, this)"><b>${esc(fill(t.m, { n: m }))}</b><span>${esc(t.lv[i])}</span><i class="ck" aria-hidden="true">✓</i></button>`).join("")}</div>
      <button class="ob2-skip" type="button" onclick="OnboardPlan.free()">${esc(t.skip)}</button>`);
    ga("onboard_minutes_shown");
  }

  function pick(m, btn) {
    const run = () => {
      mins = m;
      try { localStorage.setItem("stw_ob_min", String(m)); } catch (e) {}
      try { if (typeof setGoalTarget === "function") setGoalTarget(m * 2); } catch (e) {}   // 今日目標(動作數):1 分鐘 ≈ 2 張卡
      ga("onboard_minutes", { minutes: m });
      plan();
    };
    // 點選項:先亮起來打勾,再滑到下一頁
    if (btn && btn.classList) { if (busyPick) return; busyPick = true; btn.classList.add("sel"); setTimeout(run, 300); } else run();
  }

  function plan() {
    const t = L();
    const lv = (typeof currentLevel !== "undefined" && currentLevel) || "l1";
    const n = +String(lv).slice(1) || 1;
    const lessons = LESSONS[lv] || 80;
    const words = { l1: 481, l2: 498, l3: 513, l4: 1474, l5: 2719, l6: 4306 }[lv] || 0;   // lessons-l*.json 的 total
    const prePer = Math.max(FREE_PER_DAY, Math.round(mins / 3));
    const freeDays = Math.ceil(lessons / FREE_PER_DAY), preDays = Math.ceil(lessons / prePer);
    const faster = prePer > FREE_PER_DAY;
    const pct = (d) => Math.max(8, Math.round(d / freeDays * 100));
    const goal = t.per_[persona] || "";
    render(1, `
      <div class="ob2-stage"><i class="ob2-sp"></i><i class="ob2-sp"></i><i class="ob2-sp"></i><i class="ob2-sp"></i><img class="il" src="images/il/10_quiz.webp" alt="" width="96" height="96" style="width:96px;height:96px"></div>
      <div class="obp-sum ob2-in">
        ${goal ? `<div class="obp-row"><span>${esc(t.goal)}</span><b>${esc(goal)}</b></div>` : ""}
        <div class="obp-row"><span>${esc(t.start)}</span><b>Level ${n}</b></div>
        <div class="obp-row"><span>${esc(t.daily)}</span><b>${esc(fill(t.per, { m: mins, l: prePer }))}</b></div>
      </div>
      <div class="ob2-in"><p class="obp-fin">${esc(fill(t.fin, { lv: n, c: lessons, w: words.toLocaleString() }))}</p>
      ${faster ? `<div class="obp-bars">
        <div class="obp-bar pre"><b>${esc(t.pre)}</b><div class="obp-track"><div class="obp-fill" style="width:${pct(preDays)}%"></div></div><em>${esc(fill(t.days, { d: preDays }))}</em></div>
        <div class="obp-bar"><b>${esc(t.free)}</b><div class="obp-track"><div class="obp-fill" style="width:100%"></div></div><em>${esc(fill(t.days, { d: freeDays }))}</em></div>
      </div>` : `<p class="obp-eq">${esc(fill(t.eq, { m: mins, f: FREE_PER_DAY }))}</p>`}</div>
      <div class="obp-more ob2-in"><h4>${esc(t.more)}</h4><ul style="margin:0;padding:0">
        <li>${ic("check")}${esc(t.b1)}</li><li>${ic("check")}${esc(t.b2)}</li><li>${ic("check")}${esc(t.b3)}</li></ul></div>
      <div class="ob2-foot">
        <button class="btn primary obp-cta" onclick="OnboardPlan.premium()">${esc(t.cta)}</button>
        <button class="obp-free" onclick="OnboardPlan.free()">${esc(t.ctaFree)}</button>
        <p class="obp-note">${esc(t.note)}</p></div>`);
    hit("/__paywall/onboard_plan");
    ga("onboard_plan_shown", { minutes: mins, level: lv, faster });
  }

  function tour() { try { setTimeout(() => TOUR.start(), 400); } catch (e) {} }
  function free() { hide(); ga("onboard_free"); tour(); }
  function premium() {
    hide(); ga("onboard_premium");
    if (isNative() && window.Paywall) { hit("/__paywall/onboard"); Paywall.openNative(); tour(); }
    else if (window.Paywall) Paywall.show("onboard");
  }
  const isOpen = () => !!el;
  return { start, pick, free, premium, back, isOpen, pwDesc: () => L().pw };
})();
if (typeof window !== "undefined") window.OnboardPlan = OnboardPlan;

// ───────── 前面兩個視窗(目的、拼音/注音)也換成整頁滑上來(2026-12-18 Mia:「其他就順眼一起改吧」)─────────
// 這兩個視窗的內容寫在 index.html(#personaBg、#phonBg),這裡只換外觀和進場動畫,不動它們的邏輯。
// 選完換下一個時,前一個先留在底下半秒(.obx-linger),新的從下面滑上來蓋住,中間不會閃出首頁;後面沒有東西接就滑下去。
(function () {
  if (typeof document === "undefined") return;
  const st = document.createElement("style"); st.id = "obxCss";
  st.textContent = `
#personaBg,#phonBg{padding:0;align-items:flex-end;background:rgba(20,16,12,.34)}
#personaBg .quiz-box,#phonBg .quiz-box{width:100%;max-width:520px !important;height:100%;max-height:none;border-radius:0;border:0;box-shadow:none;background:var(--bg);padding:calc(env(safe-area-inset-top) + 24px) 22px calc(env(safe-area-inset-bottom) + 18px);display:flex;flex-direction:column;justify-content:center;overflow-y:auto;will-change:transform}
#personaBg.show .quiz-box,#phonBg.show .quiz-box{animation:obxUp .52s cubic-bezier(.32,.72,0,1) both}
@media(min-width:560px){#personaBg,#phonBg{align-items:center}#personaBg .quiz-box,#phonBg .quiz-box{height:min(860px,92%);border-radius:28px}}
#personaBg.obx-linger,#phonBg.obx-linger{display:flex !important}
#personaBg.obx-linger .quiz-box,#phonBg.obx-linger .quiz-box{animation:none}
#personaBg.obx-leave .quiz-box,#phonBg.obx-leave .quiz-box{animation:obxDown .36s cubic-bezier(.4,0,.8,.4) both}
@keyframes obxUp{from{transform:translate3d(0,100%,0)}to{transform:none}}
@keyframes obxDown{from{transform:none}to{transform:translate3d(0,100%,0)}}
@keyframes obxIn{from{opacity:0;transform:translate3d(0,12px,0)}to{opacity:1;transform:none}}
@keyframes obxBob{0%,100%{transform:translate3d(0,3px,0)}50%{transform:translate3d(0,-5px,0)}}
#personaBox>img{width:104px !important;align-self:center;margin-bottom:10px !important;animation:obxBob 3.4s ease-in-out infinite}
#personaBox>h3,#phonBox>h3{font-size:22px !important;line-height:1.35}
#personaBox>p,#phonBox>p{font-size:14px !important;line-height:1.7;margin-bottom:18px !important}
#personaBg.show h3,#personaBg.show p,#personaBg.show .persona-opt,#personaBg.show .persona-skip,#phonBg.show h3,#phonBg.show p,#phonBg.show .persona-opt{animation:obxIn .5s cubic-bezier(.22,1,.36,1) both}
#personaBg.show h3,#phonBg.show h3{animation-delay:.14s}#personaBg.show p,#phonBg.show p{animation-delay:.2s}
#personaBg.show .persona-opt:nth-child(1),#phonBg.show .persona-opt:nth-child(1){animation-delay:.26s}
#personaBg.show .persona-opt:nth-child(2),#phonBg.show .persona-opt:nth-child(2){animation-delay:.32s}
#personaBg.show .persona-opt:nth-child(3),#phonBg.show .persona-opt:nth-child(3){animation-delay:.38s}
#personaBg.show .persona-skip{animation-delay:.46s}
#personaBg .persona-opt,#phonBg .persona-opt{border-width:1.5px;border-radius:16px;transition:transform .16s ease}
#personaBg .persona-opt:active,#phonBg .persona-opt:active{transform:scale(.97)}
#personaBg.obx-linger *,#phonBg.obx-linger *{animation:none !important}
@media(prefers-reduced-motion:reduce){#personaBg *,#phonBg *,#personaBg .quiz-box,#phonBg .quiz-box{animation:none !important}}
`;
  (document.head || document.documentElement).appendChild(st);
  const wrap = (name, id) => {
    const orig = window[name]; if (typeof orig !== "function" || orig._obx) return;
    const fn = function () {
      const el = document.getElementById(id), was = !!(el && el.classList.contains("show"));
      const r = orig.apply(this, arguments);
      if (el && was && !el.classList.contains("show")) {
        const next = !!document.querySelector("#phonBg.show,#personaBg.show") || !!(window.OnboardPlan && OnboardPlan.isOpen());
        el.classList.add("obx-linger"); if (!next) el.classList.add("obx-leave");
        setTimeout(() => el.classList.remove("obx-linger", "obx-leave"), next ? 560 : 360);
      }
      return r;
    };
    fn._obx = 1; window[name] = fn;
  };
  // pickPersona / pickPhon 定義在比這支晚的行內程式裡,等頁面讀完再包
  const run = () => { wrap("pickPersona", "personaBg"); wrap("pickPhon", "phonBg"); };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", run); else run();
})();
