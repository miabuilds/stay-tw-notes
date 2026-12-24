// 取消問卷(2026-11-19 Mia)。取消是在 App Store / Google Play 設定裡按的,攔不到那一刻;
// 後端從 RevenueCat 事件知道這個帳號剛取消 → /api/me 帶 cancelAsk → 下次開啟時問一次(答或略過都不再問)。
// 入口:websync.js fetchMe() 之後呼叫 CancelSurvey.maybe(me, session)。不放 emoji、不用原生 alert。
(function () {
  const TX = {
    ja: { t: "解約の理由を教えてください", d: "1 分で終わります。今後の改善に使います(返金や再課金には関係ありません)。", dTrial: "無料体験を解約された理由を教えてください。1 分で終わります。",
      o: { price: "値段が高い", trial_only: "試しただけ・自動課金されたくなかった", level: "内容が自分のレベルに合わない", no_time: "使う時間がない", feature: "欲しい機能がない", bug: "不具合・使いにくい", other_app: "他のアプリを使う", forgot: "同意ボタンを押し忘れた・解約するつもりはなかった", other: "その他" },
      ph: "よければ詳しく教えてください(任意)", send: "送信", skip: "スキップ", thanks: "ありがとうございます。参考にします。" },
    ko: { t: "해지하신 이유를 알려 주세요", d: "1분이면 끝나요. 서비스 개선에만 사용합니다(환불·재결제와는 무관합니다).", dTrial: "무료 체험을 해지하신 이유를 알려 주세요. 1분이면 끝나요.",
      o: { price: "가격이 비싸요", trial_only: "그냥 체험만 해 봤어요 · 자동 결제가 싫었어요", level: "내용이 제 수준에 안 맞아요", no_time: "쓸 시간이 없어요", feature: "원하는 기능이 없어요", bug: "오류가 있거나 쓰기 불편해요", other_app: "다른 앱을 써요", forgot: "동의 버튼을 못 눌렀어요 · 해지할 생각은 없었어요", other: "기타" },
      ph: "자세히 알려 주시면 큰 도움이 돼요(선택)", send: "보내기", skip: "건너뛰기", thanks: "감사합니다. 참고할게요." },
    en: { t: "Why did you cancel?", d: "Takes one minute. We only use this to improve the app (it doesn't affect refunds or billing).", dTrial: "Why did you cancel your free trial? Takes one minute.",
      o: { price: "Too expensive", trial_only: "Just trying it out / didn't want to be charged automatically", level: "Content doesn't match my level", no_time: "No time to use it", feature: "Missing a feature I need", bug: "Bugs or hard to use", other_app: "Using another app", forgot: "I missed the consent step / didn't mean to cancel", other: "Other" },
      ph: "Tell us more (optional)", send: "Send", skip: "Skip", thanks: "Thank you. This helps a lot." },
    vi: { t: "Vì sao bạn hủy gói?", d: "Chỉ mất 1 phút. Chúng tôi chỉ dùng để cải thiện ứng dụng (không ảnh hưởng đến hoàn tiền hay thanh toán).", dTrial: "Vì sao bạn hủy dùng thử miễn phí? Chỉ mất 1 phút.",
      o: { price: "Giá cao", trial_only: "Chỉ dùng thử / không muốn bị tự động trừ tiền", level: "Nội dung không hợp trình độ của tôi", no_time: "Không có thời gian dùng", feature: "Thiếu tính năng tôi cần", bug: "Có lỗi hoặc khó dùng", other_app: "Dùng ứng dụng khác", forgot: "Tôi quên bấm đồng ý / không định hủy", other: "Khác" },
      ph: "Chia sẻ thêm (không bắt buộc)", send: "Gửi", skip: "Bỏ qua", thanks: "Cảm ơn bạn. Chúng tôi sẽ tham khảo." },
    id: { t: "Kenapa kamu berhenti berlangganan?", d: "Cuma 1 menit. Hanya dipakai untuk memperbaiki aplikasi (tidak memengaruhi refund atau tagihan).", dTrial: "Kenapa kamu membatalkan uji coba gratis? Cuma 1 menit.",
      o: { price: "Harganya mahal", trial_only: "Cuma coba-coba / tidak mau ditagih otomatis", level: "Materinya tidak sesuai level saya", no_time: "Tidak ada waktu", feature: "Fitur yang saya butuhkan belum ada", bug: "Ada bug atau sulit dipakai", other_app: "Pakai aplikasi lain", forgot: "Lupa menekan tombol setuju / tidak berniat batal", other: "Lainnya" },
      ph: "Ceritakan lebih lanjut (opsional)", send: "Kirim", skip: "Lewati", thanks: "Terima kasih. Ini sangat membantu." },
  };
  const ORDER = ["price", "trial_only", "level", "no_time", "feature", "bug", "other_app", "forgot", "other"];
  const lang = () => { try { return localStorage.getItem("stw-lang") || "ja"; } catch (e) { return "ja"; } };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  let shown = false, curMe = null;
  function css() {
    if (document.getElementById("cs-css")) return;
    const st = document.createElement("style"); st.id = "cs-css";
    st.textContent = `
.cs-bg{position:fixed;inset:0;z-index:9000;background:rgba(0,0,0,.45);display:flex;align-items:flex-end;justify-content:center;padding:16px;padding-bottom:calc(16px + env(safe-area-inset-bottom,0px))}
@media(min-width:560px){.cs-bg{align-items:center}}
.cs-box{width:100%;max-width:440px;max-height:92vh;overflow:auto;background:var(--bg2,#fff);color:var(--tx,#1c1c1e);border:1px solid var(--bd,#e5decf);border-radius:18px;padding:22px 20px 18px;box-shadow:0 12px 40px rgba(0,0,0,.25)}
.cs-box h3{margin:0 0 8px;font-size:18px;line-height:1.4}
.cs-box p{margin:0 0 12px;font-size:13.5px;line-height:1.6;color:var(--tx2,#6a6a6a)}
.cs-opts{display:flex;flex-direction:column;gap:6px;margin-bottom:12px}
.cs-opt{display:flex;align-items:center;gap:10px;width:100%;text-align:left;padding:9px 14px;border:1px solid var(--bd,#e5decf);border-radius:12px;background:var(--bg,#faf8f3);color:var(--tx,#1c1c1e);font:inherit;font-size:14.5px;line-height:1.4;cursor:pointer}
.cs-opt::before{content:"";flex:none;width:16px;height:16px;border-radius:50%;border:1.5px solid var(--tx3,#a9a9a9);box-sizing:border-box}
.cs-opt.on{border-color:var(--ac,#b8362a)}
.cs-opt.on::before{border:5px solid var(--ac,#b8362a)}
.cs-note{width:100%;box-sizing:border-box;min-height:52px;margin-bottom:14px;padding:10px 12px;border:1px solid var(--bd,#e5decf);border-radius:12px;background:var(--bg,#faf8f3);color:var(--tx,#1c1c1e);font:inherit;font-size:14px;resize:vertical}
.cs-acts{display:flex;gap:10px}
.cs-acts button{flex:1;padding:12px;border-radius:12px;font:inherit;font-size:15px;font-weight:600;cursor:pointer}
.cs-skip{border:1px solid var(--bd,#e5decf);background:transparent;color:var(--tx2,#6a6a6a)}
.cs-send{border:1px solid var(--ac,#b8362a);background:var(--ac,#b8362a);color:#fff}
.cs-send:disabled{opacity:.4;cursor:default}`;
    document.head.appendChild(st);
  }
  function post(session, body) {
    return fetch("/api/cancel-survey", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + session }, body: JSON.stringify(body) }).catch(function () {});
  }
  function open(ask, session) {
    const L = TX[lang()] || TX.en; let pick = "";
    css();
    // 恢復訂閱(檔尾 SubRestore):被商店自動停掉的人不問原因,先告訴他怎麼回來;他說不用了才問原因(那時不列「按錯了」)。
    const R = window.SubRestore, act = !!(curMe && curMe.premium);
    if (R && ask && ask.cr === "PRICE_INCREASE" && !ask._asked) {
      R.show({ lang: lang(), ask: ask, active: act, lapsed: true,
        onGo: () => { post(session, { reason: "forgot", note: "[restore]", lang: lang() }); },
        onNo: () => { open(Object.assign({}, ask, { _asked: 1 }), session); } });
      return;
    }
    const bg = document.createElement("div"); bg.className = "cs-bg"; bg.id = "csBg";
    bg.innerHTML = `<div class="cs-box" role="dialog" aria-modal="true">
      <h3>${esc(L.t)}</h3><p>${esc(ask.trial ? L.dTrial : L.d)}</p>
      <div class="cs-opts">${ORDER.filter((k) => !(k === "forgot" && ask && ask._asked)).map((k) => `<button type="button" class="cs-opt" data-k="${k}">${esc(k === "forgot" && R ? R.label(lang()) : L.o[k])}</button>`).join("")}</div>
      <textarea class="cs-note" id="csNote" maxlength="1000" placeholder="${esc(L.ph)}"></textarea>
      <div class="cs-acts"><button type="button" class="cs-skip" id="csSkip">${esc(L.skip)}</button><button type="button" class="cs-send" id="csSend" disabled>${esc(L.send)}</button></div>
    </div>`;
    document.body.appendChild(bg);
    const close = () => { bg.remove(); };
    bg.querySelectorAll(".cs-opt").forEach((b) => b.addEventListener("click", () => {
      pick = b.dataset.k; bg.querySelectorAll(".cs-opt").forEach((x) => x.classList.toggle("on", x === b)); bg.querySelector("#csSend").disabled = false;
    }));
    bg.querySelector("#csSkip").addEventListener("click", () => { post(session, { skip: true, lang: lang() }); close(); });
    bg.querySelector("#csSend").addEventListener("click", () => {
      if (!pick) return;
      const pr = post(session, { reason: pick, note: bg.querySelector("#csNote").value, lang: lang() }); close();
      if (pick === "forgot" && R) { R.show({ lang: lang(), ask: ask, active: act, lapsed: false }); return; }   // 沒有要取消的人:給恢復的路,不跳限時價
      // 取消後的限時價(winback.js):後端回 winback 就接著告訴他
      try { if (pr && pr.then) pr.then((r) => (r && r.ok ? r.json() : null)).then((d) => { if (d && d.winback && window.Winback) setTimeout(() => Winback.show(d.winback, true), 900); }).catch(() => {}); } catch (e) {}
      try { if (typeof showToast === "function") showToast(L.thanks); } catch (e) {}
    });
  }
  // 測驗/闖關進行中不打斷:等回到面板才跳;最多等 10 分鐘,這次沒跳下次開再問。
  function maybe(me, session) {
    curMe = me || curMe;
    try { if (me && me.winback && !me.cancelAsk && !me.premium && window.Winback) Winback.maybe(me.winback); } catch (e) {}   // 限時價期間內的提醒
    if (shown || !me || !me.cancelAsk || !session) return;
    shown = true; let tries = 0;
    const tick = () => {
      const busy = document.querySelector(".cs-bg, .pw-bg.show, .modal.show, .sheet.show, .lesson-run, .quiz-run");
      if (!busy && document.visibilityState === "visible") return open(me.cancelAsk, session);
      if (++tries < 120) setTimeout(tick, 5000);
    };
    setTimeout(tick, 2500);
  }
  window.CancelSurvey = { maybe: maybe, _open: open };
})();

// ───── 恢復訂閱(2026-12-24)─────  這一段十個站一模一樣(九個共用後端的站＋StayJP),改的時候要一起改(母本 stay-tw-notes/cancelsurvey.js)。
// 兩種人會看到:
//   1. 問卷選了「按錯了・其實沒有要取消」→ 不跳限時價,直接給他恢復的路。
//   2. 商店記的取消原因是 PRICE_INCREASE(韓國等地續訂前要按同意、沒按就被商店自動停掉)→ 不問「為什麼取消」,先告訴他發生什麼事。
// 訂閱還沒到期(active)→ 開商店的訂閱管理頁,把續訂開回來就好,不會多扣款;已經到期 → 開付費牆重新選方案。
// 全程在商店內完成,不導去官網、不寫金額。不放 emoji、不用原生 alert。
(function () {
  const TX = {
    "zh-TW": { tK: "想繼續訂閱嗎？", dK: "你的方案可以用到 {d}，之後不會再扣款。想繼續的話，到期後重新訂閱就可以，學習紀錄都會留著。", okK: "知道了", opt: "按錯了・其實沒有要取消", tA: "要把續訂開回來嗎？", dA: "你的訂閱還在有效期內。到商店的訂閱頁選這個 App、重新開啟續訂，就會照原本的方案繼續，不會多扣款，也不會中斷。", goA: "去重新開啟",
      tB: "要繼續訂閱嗎？", dB: "你的訂閱目前已經停止。想繼續用的話，重新選一個方案就可以。", goB: "看方案",
      tL: "你的訂閱沒有續訂成功", dL: "商店在續訂前需要你按下「同意」，這次沒有按到，所以訂閱被自動停止了，不是你取消的。", no: "先不用", noL: "不用了" },
    "zh-CN": { tK: "想继续订阅吗？", dK: "你的方案可以用到 {d}，之后不会再扣款。想继续的话，到期后重新订阅就可以，学习记录都会保留。", okK: "知道了", opt: "点错了・其实没有要取消", tA: "要把续订开回来吗？", dA: "你的订阅还在有效期内。到商店的订阅页选这个 App、重新开启续订，就会按原来的方案继续，不会多扣款，也不会中断。", goA: "去重新开启",
      tB: "要继续订阅吗？", dB: "你的订阅目前已经停止。想继续用的话，重新选一个方案就可以。", goB: "看方案",
      tL: "你的订阅没有续订成功", dL: "商店在续订前需要你点“同意”，这次没有点到，所以订阅被自动停止了，不是你取消的。", no: "先不用", noL: "不用了" },
    ja: { tK: "サブスクリプションを続けますか？", dK: "現在のプランは {d} までご利用いただけます。その後は請求されません。続けたい場合は、期限が切れたあとにもう一度ご登録ください。学習記録はそのまま残ります。", okK: "わかりました", opt: "間違えて解約した・解約するつもりはなかった", tA: "自動更新を再開しますか？", dA: "ご利用中のプランはまだ有効です。ストアのサブスクリプション画面でこのアプリを選び、更新を再開すると、今のプランのまま続けられます。追加の請求や中断はありません。", goA: "再開しに行く",
      tB: "サブスクリプションを続けますか？", dB: "現在、サブスクリプションは停止しています。続けたい場合は、もう一度プランをお選びください。", goB: "プランを見る",
      tL: "サブスクリプションが更新されませんでした", dL: "更新の前にストアで「同意」を押す必要がありましたが、今回は押されなかったため、自動的に停止されました。お客様が解約したわけではありません。", no: "今はいい", noL: "必要ない" },
    ko: { tK: "구독을 계속할까요?", dK: "현재 플랜은 {d}까지 이용할 수 있고, 그 이후에는 결제되지 않아요. 계속 이용하려면 만료 후 다시 구독하면 됩니다. 학습 기록은 그대로 남아요.", okK: "확인", opt: "실수로 해지했어요 · 해지할 생각은 없었어요", tA: "자동 갱신을 다시 켤까요?", dA: "구독은 아직 이용 기간 중이에요. 스토어의 구독 화면에서 이 앱을 선택해 갱신을 다시 켜면 지금 플랜 그대로 이어집니다. 추가 결제나 중단은 없어요.", goA: "다시 켜러 가기",
      tB: "구독을 계속할까요?", dB: "현재 구독이 중지된 상태예요. 계속 이용하려면 플랜을 다시 선택해 주세요.", goB: "플랜 보기",
      tL: "구독이 갱신되지 않았어요", dL: "갱신 전에 스토어에서 '동의'를 눌러야 하는데, 이번에는 누르지 않아 구독이 자동으로 중지되었어요. 직접 해지하신 것이 아니에요.", no: "괜찮아요", noL: "필요 없어요" },
    en: { tK: "Want to keep your subscription?", dK: "Your plan stays active until {d} and you won't be charged after that. To continue, just subscribe again once it ends. Your study history is kept.", okK: "Got it", opt: "It was a mistake / I didn't mean to cancel", tA: "Turn auto-renewal back on?", dA: "Your subscription is still active. Open the store's subscriptions page, choose this app and turn renewal back on. Your current plan simply continues, with no extra charge and no interruption.", goA: "Open subscriptions",
      tB: "Continue your subscription?", dB: "Your subscription has stopped. To keep using it, just choose a plan again.", goB: "See plans",
      tL: "Your subscription didn't renew", dL: "The store needed you to tap \"Agree\" before renewing. That didn't happen this time, so the subscription was stopped automatically. You didn't cancel it.", no: "Not now", noL: "No thanks" },
    vi: { tK: "Bạn muốn tiếp tục đăng ký?", dK: "Gói của bạn dùng được đến {d}, sau đó sẽ không bị trừ tiền nữa. Nếu muốn dùng tiếp, bạn chỉ cần đăng ký lại sau khi hết hạn. Lịch sử học vẫn được giữ.", okK: "Đã hiểu", opt: "Tôi bấm nhầm / không định hủy", tA: "Bật lại tự động gia hạn?", dA: "Gói của bạn vẫn còn hiệu lực. Mở trang quản lý gói đăng ký của cửa hàng, chọn ứng dụng này và bật lại gia hạn. Gói hiện tại sẽ tiếp tục như cũ, không bị trừ thêm tiền và không bị gián đoạn.", goA: "Mở trang đăng ký",
      tB: "Tiếp tục đăng ký?", dB: "Gói đăng ký của bạn đã dừng. Nếu muốn dùng tiếp, bạn chỉ cần chọn lại gói.", goB: "Xem các gói",
      tL: "Gói của bạn chưa được gia hạn", dL: "Cửa hàng cần bạn bấm \"Đồng ý\" trước khi gia hạn. Lần này chưa bấm nên gói đã tự động dừng, không phải do bạn hủy.", no: "Để sau", noL: "Không cần" },
    id: { tK: "Mau lanjut berlangganan?", dK: "Paketmu masih bisa dipakai sampai {d}, setelah itu tidak ada tagihan lagi. Kalau mau lanjut, tinggal berlangganan lagi setelah masa aktifnya habis. Riwayat belajarmu tetap tersimpan.", okK: "Mengerti", opt: "Salah pencet / tidak berniat batal", tA: "Aktifkan lagi perpanjangan otomatis?", dA: "Langgananmu masih aktif. Buka halaman langganan di toko aplikasi, pilih aplikasi ini, lalu aktifkan lagi perpanjangannya. Paketmu lanjut seperti biasa, tanpa biaya tambahan dan tanpa terputus.", goA: "Buka halaman langganan",
      tB: "Lanjutkan langganan?", dB: "Langgananmu sudah berhenti. Kalau mau lanjut, tinggal pilih paket lagi.", goB: "Lihat paket",
      tL: "Langgananmu tidak diperpanjang", dL: "Toko aplikasi perlu kamu menekan \"Setuju\" sebelum perpanjangan. Kali ini tidak ditekan, jadi langganan berhenti otomatis. Bukan kamu yang membatalkan.", no: "Nanti saja", noL: "Tidak usah" },
    th: { tK: "ต้องการสมัครสมาชิกต่อไหม?", dK: "แพ็กเกจของคุณใช้ได้ถึง {d} หลังจากนั้นจะไม่มีการเรียกเก็บเงินอีก หากต้องการใช้ต่อ สมัครใหม่ได้หลังหมดอายุ ประวัติการเรียนจะยังอยู่ครบ", okK: "รับทราบ", opt: "กดผิด / ไม่ได้ตั้งใจยกเลิก", tA: "เปิดการต่ออายุอัตโนมัติอีกครั้งไหม?", dA: "การสมัครสมาชิกของคุณยังใช้งานได้ เปิดหน้าการสมัครสมาชิกของสโตร์ เลือกแอปนี้ แล้วเปิดการต่ออายุอีกครั้ง แพ็กเกจเดิมจะใช้ต่อได้เลย ไม่มีค่าใช้จ่ายเพิ่มและไม่สะดุด", goA: "เปิดหน้าการสมัครสมาชิก",
      tB: "ต้องการสมัครสมาชิกต่อไหม?", dB: "การสมัครสมาชิกของคุณหยุดไปแล้ว หากต้องการใช้ต่อ เลือกแพ็กเกจอีกครั้งได้เลย", goB: "ดูแพ็กเกจ",
      tL: "การสมัครสมาชิกของคุณไม่ได้ต่ออายุ", dL: "สโตร์ต้องให้คุณกด \"ยินยอม\" ก่อนต่ออายุ ครั้งนี้ไม่ได้กด การสมัครสมาชิกจึงหยุดโดยอัตโนมัติ คุณไม่ได้เป็นคนยกเลิก", no: "ไว้ทีหลัง", noL: "ไม่เป็นไร" },
  };
  const pick = (lg) => { lg = String(lg || ""); return TX[lg] || TX[lg.split("-")[0]] || (/^zh/.test(lg) ? TX["zh-TW"] : TX.en); };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const MANAGE = { APP_STORE: "https://apps.apple.com/account/subscriptions", PLAY_STORE: "https://play.google.com/store/account/subscriptions" };
  function css() {
    if (document.getElementById("sr-css")) return;
    const st = document.createElement("style"); st.id = "sr-css";
    st.textContent = `
.sr-bg{position:fixed;inset:0;z-index:9001;background:rgba(0,0,0,.45);display:flex;align-items:flex-end;justify-content:center;padding:16px;padding-bottom:calc(16px + env(safe-area-inset-bottom,0px));box-sizing:border-box}
@media(min-width:560px){.sr-bg{align-items:center}}
.sr-box{width:100%;max-width:440px;max-height:100%;overflow:auto;box-sizing:border-box;background-color:var(--bg,#fff);background-image:linear-gradient(var(--bg2,#fff),var(--bg2,#fff));color:var(--tx,#1c1c1e);border:1px solid var(--line,#ddd5c0);border-radius:16px;padding:22px 20px 16px;box-shadow:0 12px 40px rgba(0,0,0,.25)}
.sr-box h3{margin:0 0 10px;font-size:18px;line-height:1.4}
.sr-box p{margin:0 0 12px;font-size:14.5px;line-height:1.7;color:var(--tx,#1c1c1e);overflow-wrap:anywhere}
.sr-box p:last-of-type{margin-bottom:18px}
.sr-acts{display:flex;gap:10px}
.sr-acts .btn{flex:1;min-width:0;padding:12px;font-size:15px}
.sr-acts .sr-no{color:var(--tx2,#6a6a6a)}`;
    document.head.appendChild(st);
  }
  function hit(tag) { if (window.SubRestoreHit) { try { window.SubRestoreHit(tag); } catch (e) {} return; } try { fetch("/api/hit", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ path: "/__restore/" + tag }), keepalive: true }).catch(function () {}); } catch (e) {} }
  function openManage(url) {
    try { if (window.ReactNativeWebView) { window.ReactNativeWebView.postMessage(JSON.stringify({ type: "OPEN_STORE", url: url })); return; } } catch (e) {}
    try { const w = window.open(url, "_blank", "noopener"); if (!w) window.location.href = url; } catch (e) { try { window.location.href = url; } catch (e2) {} }
  }
  // o: { lang, ask:{store,cr}, active(訂閱還沒到期), lapsed(被商店自動停掉的), onGo(), onNo(),
  //      until(毫秒;有給 = 還沒到期但開不回續訂,例如官網刷卡的訂閱:只告訴他用到哪天、到期後再訂), untilText, onPlans()(不給就開 Paywall) }
  function show(o) {
    o = o || {};
    if (document.getElementById("srBg")) return;
    const L = pick(o.lang), url = o.active ? MANAGE[String((o.ask && o.ask.store) || "")] : "";
    const keep = !url && o.until > Date.now() ? (o.untilText || (function (d) { return d.getFullYear() + "/" + (d.getMonth() + 1) + "/" + d.getDate(); })(new Date(o.until))) : "";
    css();
    const bg = document.createElement("div"); bg.className = "sr-bg cs-bg"; bg.id = "srBg";
    bg.innerHTML = `<div class="sr-box" role="dialog" aria-modal="true"><h3>${esc(o.lapsed ? L.tL : (url ? L.tA : (keep ? L.tK : L.tB)))}</h3>
      ${o.lapsed ? `<p>${esc(L.dL)}</p>` : ""}<p>${esc(url ? L.dA : (keep ? L.dK.replace("{d}", keep) : L.dB))}</p>
      <div class="sr-acts"><button type="button" class="btn sr-no" id="srNo">${esc(keep ? L.okK : (o.lapsed ? L.noL : L.no))}</button><button type="button" class="btn primary" id="srGo">${esc(url ? L.goA : L.goB)}</button></div></div>`;
    document.body.appendChild(bg);
    const kind = (o.lapsed ? "lapsed" : "mistake") + (url ? "-manage" : (keep ? "-keep" : "-plans"));
    hit("show-" + kind);
    bg.querySelector("#srNo").addEventListener("click", () => { bg.remove(); hit("no-" + kind); try { if (o.onNo) o.onNo(); } catch (e) {} });
    bg.querySelector("#srGo").addEventListener("click", () => {
      bg.remove(); hit("go-" + kind);
      try { if (o.onGo) o.onGo(); } catch (e) {}
      if (url) openManage(url);
      else if (o.onPlans) { try { o.onPlans(); } catch (e) {} }
      else { try { if (window.Paywall && Paywall.show) Paywall.show("restore"); } catch (e) {} }
    });
  }
  window.SubRestore = { show: show, label: (lg) => pick(lg).opt };
})();
