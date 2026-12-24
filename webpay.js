// StayPay — 網頁直接購買(綠界網頁版結帳)前端。五站共用同一支,設定由各站 paywall.js 先放在 window.STAYPAY_CFG:
//   { product:"pollytalk", sessionKey:"sen_session", api:"https://staypay.getclockin.workers.dev",
//     app:"/", lang:()=>"zh", login:()=>SenSync.login(), name:"PollyTalk", refundUrl:"/refund.html" }
//   monthlyNote(選填):「月費請在 App 內訂閱」那行改成這段字;false＝不顯示(還沒有 App 的站,例:Igelchen)
// 規則:
//   ・App(WebView)內絕對不出現(Apple 3.1.1):isNative() 一律 return
//   ・網頁賣年費(一次付清,不自動續扣)與終身;後端 /api/plans 有回 monthly 的站(2026-11-30 起 TW/KR/TH/BirdSpeak/Ajolito)再多一張月費卡:
//     綠界信用卡定期定額,每月自動扣同額;同意文字要寫明自動續扣、金額、怎麼取消。沒回 monthly 的站照舊顯示「月費請在 App 內訂閱」
//   ・月費訂閱者的「管理/取消」畫面:StayPay.manage()(各站設定頁放入口;網址帶 ?sub=1 也會開)。取消=不再扣款,已付當期用到到期
//   ・正本在 staypay/web/webpay.js,改完複製到各站並 bump paywall.js 裡的 ?v=
//   ・不用原生 alert/confirm,視窗都畫在 #pwBg/#pwBox(沒有就自己建一個)
//   ・付完綠界會導回 ?paid=1&no=…(信用卡)或 ?paid=back&no=…(ATM/超商取號後、或按返回);這裡重抓 /api/me 解鎖
(function () {
  if (window.StayPay) return;
  var C = window.STAYPAY_CFG || {};
  var API = (C.api || "/pay").replace(/\/$/, "");
  var KEY_LAST = "staypay_last_no", KEY_REF = "staypay_ref", KEY_UNTIL = (C.product || "x") + "_web_prem_until", KEY_SET = (C.product || "x") + "_web_prem_set";
  var isNative = function () { return !!window.ReactNativeWebView || !!(window.STAYTW_NATIVE && window.STAYTW_NATIVE.isNativeApp); };
  var ls = { get: function (k) { try { return localStorage.getItem(k) || ""; } catch (e) { return ""; } }, set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} }, del: function (k) { try { localStorage.removeItem(k); } catch (e) {} } };
  var token = function () { return ls.get(C.sessionKey || ""); };
  var lang = function () { try { var l = C.lang ? C.lang() : "zh"; return String(l || "zh").slice(0, 2); } catch (e) { return "zh"; } };
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var fmt = function (n) { return "NT$" + Number(n).toLocaleString("en-US"); };
  // 推薦碼:輸入框、或連結 ?ref=CODE 帶進來,存 localStorage(跨站共用一組碼:總部 partners)。大寫英數、最多 20 字
  var normRef = function (s) { return String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 20); };
  var refCode = function () { return normRef(ls.get(KEY_REF)); };

  // ── 文案(網站語言找不到就用英文;StayKR/TH/PollyTalk/Igelchen 介面是中文,TW 是外國人用)──
  var I = {
    zh: { failTitle: "月費這次沒有扣款成功", failBody: "常見原因是卡片過期、額度不足或被銀行擋下。Premium 可以用到 {d};下個月扣款日會再自動試一次,扣成功就會恢復。卡片已經換了的話,請先取消目前的訂閱,再重新訂一次並填新的卡片。", failBodyEnded: "常見原因是卡片過期、額度不足或被銀行擋下。Premium 已在 {d} 到期;下個月扣款日會再自動試一次,扣成功就會恢復。卡片已經換了的話,請先取消目前的訂閱,再重新訂一次並填新的卡片。", failManage: "管理月費訂閱", failOk: "知道了", monthlyName: "月費", monthlyNote: "每月自動扣款,隨時可取消", perMonth: "/月", subMonthly: "月費用信用卡每月自動扣款,付款在綠界安全頁面完成。", consentMonthly: "我已滿 18 歲,並了解這是自動續訂方案:今天扣 {p},之後每個月同一天自動從這張信用卡扣 {p},直到我取消為止。可隨時在本站「管理月費訂閱」取消,取消後不再扣款,已付的當期可以用到到期日。數位內容付款後立即開通,不適用七日鑑賞期(詳見退款政策)。", mgLink: "管理月費訂閱", mgTitle: "管理月費訂閱", mgActive: "訂閱中 · 每月 {p}", mgNext: "下次扣款日約 {d}", mgCancelBtn: "取消訂閱", mgConfirm: "確定要取消嗎?取消後不會再扣款,Premium 可以用到 {d}。", mgYes: "確定取消", mgNo: "繼續訂閱", mgDone: "已取消,之後不會再扣款。Premium 可以用到 {d}。", mgCancelled: "已取消 · Premium 可用到 {d}", mgNone: "這個帳號目前沒有網頁月費訂閱。在 App 內訂閱的方案,請到 App Store 或 Google Play 的訂閱設定管理。", mgTooSoon: "訂閱剛成立,扣款約定還在建立中,請約 10 分鐘後再按一次取消。", mgFail: "取消沒有成功,請稍後再試,或用「意見回饋」聯絡我們。", alreadySub: "你已經訂閱月費了。", alreadyPrem: "你目前已經是 Premium,不需要再訂月費。", title: "網頁直接購買", sub: "信用卡、ATM 轉帳、超商代碼都可以,付款在綠界安全頁面完成。", yearly: "年費", lifetime: "終身", yearlyNote: "一次付清 12 個月,不會自動續扣", lifetimeNote: "付一次,一直用", family: "家族價", launch: "新朋友限時", list: "原價", monthly: "月費方案請在 App 內訂閱。", taxId: "統一編號(選填,報帳用)", consent: "我已滿 18 歲,並了解這是數位內容,付款後立即開通,開通後不適用七日鑑賞期(詳見退款政策)。", pay: "前往綠界付款", loginFirst: "請先登入再購買", login: "登入", processing: "處理中…", needConsent: "請先勾選同意", badTax: "統一編號格式不正確", err: "系統忙碌中,請稍後再試", priceChanged: "價格已更新,請重新確認", paid: "付款成功,Premium 已開通!", pending: "付款處理中,入帳後會自動開通。", atmTitle: "ATM 轉帳資訊", cvsTitle: "超商繳費代碼", bank: "銀行代碼", account: "虛擬帳號", code: "繳費代碼", amount: "金額", expire: "繳費期限", atmNote: "繳費完成後(通常幾分鐘內)重新整理頁面就會開通。", barNote: "超商條碼不是即時入帳，繳費後約 1～5 個工作天才會開通（超商代碼、ATM、信用卡通常幾分鐘內）。開通後重新整理頁面就會看到。", close: "關閉", refund: "退款政策", cancel: "先不用", refLabel: "推薦碼(選填)", refApply: "套用", refOk: "推薦碼已套用,年費、買斷再打 9 折", refBad: "查無此推薦碼,請確認後再輸入。", refSelf: "這是你自己的推薦碼,請分享給別人。", refTag: "推薦碼價", refClear: "清除" },
    en: { failTitle: "This month's payment did not go through", failBody: "This usually means the card expired, hit its limit or was declined by the bank. Premium stays on until {d}; we will try again automatically on next month's billing date and it resumes once the charge succeeds. If you have a new card, cancel the current subscription and subscribe again with the new card.", failBodyEnded: "This usually means the card expired, hit its limit or was declined by the bank. Premium ended on {d}; we will try again automatically on next month's billing date and it resumes once the charge succeeds. If you have a new card, cancel the current subscription and subscribe again with the new card.", failManage: "Manage monthly plan", failOk: "Got it", monthlyName: "Monthly", monthlyNote: "Charged automatically every month, cancel anytime", perMonth: "/mo", subMonthly: "The monthly plan is charged to your credit card automatically each month. Payment is completed on ECPay's secure page.", consentMonthly: "I am 18+ and understand this is an auto-renewing plan: {p} is charged today, then {p} is charged to this card automatically on the same day every month until I cancel. I can cancel anytime under \"Manage monthly plan\" on this site; after cancelling there are no further charges and the period already paid stays active until it ends. Digital content is unlocked immediately after payment; the 7-day cooling-off period does not apply (see refund policy).", mgLink: "Manage monthly plan", mgTitle: "Manage monthly plan", mgActive: "Active · {p} per month", mgNext: "Next charge around {d}", mgCancelBtn: "Cancel subscription", mgConfirm: "Cancel the subscription? You will not be charged again, and Premium stays on until {d}.", mgYes: "Yes, cancel", mgNo: "Keep subscription", mgDone: "Cancelled. You will not be charged again. Premium stays on until {d}.", mgCancelled: "Cancelled · Premium until {d}", mgNone: "This account has no monthly plan bought on the web. Plans bought in the app are managed in your App Store or Google Play subscriptions.", mgTooSoon: "The subscription was just created and is still being set up. Please try cancelling again in about 10 minutes.", mgFail: "Cancelling did not go through. Please try again later or contact us via feedback.", alreadySub: "You already have a monthly plan.", alreadyPrem: "You already have Premium, no monthly plan needed.", title: "Buy on the web", sub: "Credit card, ATM transfer or convenience-store code. Payment is completed on ECPay's secure page.", yearly: "Yearly", lifetime: "Lifetime", yearlyNote: "One payment for 12 months, no auto-renewal", lifetimeNote: "Pay once, use forever", family: "Family price", launch: "New-member offer", list: "List price", monthly: "Monthly plan is available in the app.", taxId: "Taiwan tax ID (optional)", consent: "I am 18+ and understand this is digital content unlocked immediately after payment; the 7-day cooling-off period does not apply (see refund policy).", pay: "Pay with ECPay", loginFirst: "Please sign in first", login: "Sign in", processing: "Processing…", needConsent: "Please tick the consent box", badTax: "Invalid tax ID", err: "Something went wrong, please try again", priceChanged: "Price updated, please check again", paid: "Payment received. Premium is unlocked!", pending: "Payment is being processed. Premium unlocks automatically once confirmed.", atmTitle: "ATM transfer details", cvsTitle: "Convenience-store payment code", bank: "Bank code", account: "Account", code: "Code", amount: "Amount", expire: "Pay by", atmNote: "After paying, reload the page (usually within minutes) and Premium will be on.", barNote: "Convenience-store barcode payments are not instant: Premium turns on about 1–5 business days after you pay (store codes, ATM and cards usually take minutes). Reload the page once it is on.", close: "Close", refund: "Refund policy", cancel: "Not now", refLabel: "Referral code (optional)", refApply: "Apply", refOk: "Code applied: 10% off yearly and lifetime", refBad: "Code not found, please check and try again.", refSelf: "That is your own code. Share it with someone else.", refTag: "Referral price", refClear: "Clear" },
    ja: { failTitle: "今月の月額決済ができませんでした", failBody: "カードの有効期限切れ・利用限度額・カード会社による拒否などが主な原因です。Premium は {d} まで使えます。来月の決済日に自動でもう一度決済を試み、成功すれば再開されます。カードを替えた場合は、いまの登録を解約してから、新しいカードで登録し直してください。", failBodyEnded: "カードの有効期限切れ・利用限度額・カード会社による拒否などが主な原因です。Premium は {d} に終了しました。来月の決済日に自動でもう一度決済を試み、成功すれば再開されます。カードを替えた場合は、いまの登録を解約してから、新しいカードで登録し直してください。", failManage: "月額プランの管理", failOk: "わかりました", monthlyName: "月額", monthlyNote: "毎月自動で決済、いつでも解約可", perMonth: "/月", subMonthly: "月額プランはクレジットカードで毎月自動決済されます。支払いは ECPay(綠界)の安全なページで行います。", consentMonthly: "18 歳以上で、自動更新プランであることを理解しました:本日 {p} が決済され、以後は解約するまで毎月同じ日にこのカードから {p} が自動で決済されます。本サイトの「月額プランの管理」からいつでも解約でき、解約後は決済されず、支払い済みの期間は期限まで利用できます。デジタルコンテンツのため支払い後すぐに利用開始となり、7 日間のクーリングオフは適用されません(返金ポリシー参照)。", mgLink: "月額プランの管理", mgTitle: "月額プランの管理", mgActive: "登録中 · 毎月 {p}", mgNext: "次回の決済日は {d} ごろ", mgCancelBtn: "解約する", mgConfirm: "解約しますか?今後は決済されず、Premium は {d} まで使えます。", mgYes: "解約する", mgNo: "続ける", mgDone: "解約しました。今後は決済されません。Premium は {d} まで使えます。", mgCancelled: "解約済み · Premium は {d} まで", mgNone: "このアカウントには Web で登録した月額プランがありません。アプリ内で登録したプランは App Store / Google Play の定期購入から管理してください。", mgTooSoon: "登録直後のため、決済の設定がまだ完了していません。10 分ほどしてからもう一度お試しください。", mgFail: "解約できませんでした。しばらくしてからもう一度お試しいただくか、フィードバックからご連絡ください。", alreadySub: "すでに月額プランに登録しています。", alreadyPrem: "すでに Premium です。月額プランは必要ありません。", title: "Web で購入", sub: "クレジットカード・ATM 振込・コンビニ決済に対応。支払いは ECPay(綠界)の安全なページで行います。", yearly: "年額", lifetime: "買い切り", yearlyNote: "12 か月分を一括払い、自動更新なし", lifetimeNote: "一度払えばずっと使える", family: "ファミリー価格", launch: "新規限定", list: "通常価格", monthly: "月額プランはアプリ内でご登録ください。", taxId: "統一編號(任意・領収用)", consent: "18 歳以上で、デジタルコンテンツのため支払い後すぐ開通し、開通後は 7 日間のクーリングオフが適用されないことを理解しました(返金ポリシー参照)。", pay: "ECPay で支払う", loginFirst: "先にログインしてください", login: "ログイン", processing: "処理中…", needConsent: "同意にチェックしてください", badTax: "統一編號の形式が正しくありません", err: "エラーが発生しました。もう一度お試しください", priceChanged: "価格が更新されました。ご確認ください", paid: "お支払い完了。Premium が有効になりました!", pending: "お支払い処理中です。入金確認後、自動で有効になります。", atmTitle: "ATM 振込先", cvsTitle: "コンビニ支払いコード", bank: "銀行コード", account: "口座番号", code: "支払いコード", amount: "金額", expire: "支払期限", atmNote: "お支払い後(通常数分以内)にページを再読み込みすると有効になります。", barNote: "コンビニのバーコード払いは即時反映されません。お支払いから有効になるまで約 1〜5 営業日かかります(コンビニ番号・ATM・カードは通常数分)。有効になったらページを再読み込みしてください。", close: "閉じる", refund: "返金ポリシー", cancel: "今はしない", refLabel: "紹介コード(任意)", refApply: "適用", refOk: "紹介コード適用:年額・買い切りが 10% OFF", refBad: "紹介コードが見つかりません。ご確認ください。", refSelf: "ご自身の紹介コードは使えません。", refTag: "紹介価格", refClear: "クリア" },
    ko: { failTitle: "이번 달 월간 결제가 완료되지 않았어요", failBody: "카드 유효기간 만료, 한도 초과, 카드사 거절이 주된 원인이에요. Premium은 {d}까지 이용할 수 있어요. 다음 달 결제일에 자동으로 다시 결제를 시도하며, 성공하면 다시 이용할 수 있어요. 카드를 바꾸셨다면 현재 구독을 해지한 뒤 새 카드로 다시 구독해 주세요.", failBodyEnded: "카드 유효기간 만료, 한도 초과, 카드사 거절이 주된 원인이에요. Premium은 {d}에 종료되었어요. 다음 달 결제일에 자동으로 다시 결제를 시도하며, 성공하면 다시 이용할 수 있어요. 카드를 바꾸셨다면 현재 구독을 해지한 뒤 새 카드로 다시 구독해 주세요.", failManage: "월간 플랜 관리", failOk: "확인", monthlyName: "월간", monthlyNote: "매월 자동 결제, 언제든 해지 가능", perMonth: "/월", subMonthly: "월간 플랜은 신용카드로 매월 자동 결제됩니다. 결제는 ECPay(綠界) 보안 페이지에서 진행됩니다.", consentMonthly: "만 18세 이상이며 자동 갱신 플랜임을 이해했습니다: 오늘 {p}이(가) 결제되고, 이후 해지할 때까지 매월 같은 날 이 카드에서 {p}이(가) 자동 결제됩니다. 이 사이트의 \"월간 플랜 관리\"에서 언제든 해지할 수 있으며, 해지 후에는 결제되지 않고 이미 결제한 기간은 만료일까지 이용할 수 있습니다. 디지털 콘텐츠로 결제 후 즉시 개통되며 7일 청약철회가 적용되지 않습니다(환불 정책 참고).", mgLink: "월간 플랜 관리", mgTitle: "월간 플랜 관리", mgActive: "구독 중 · 매월 {p}", mgNext: "다음 결제일은 {d}경", mgCancelBtn: "구독 해지", mgConfirm: "해지하시겠어요? 더 이상 결제되지 않으며 Premium은 {d}까지 이용할 수 있습니다.", mgYes: "해지하기", mgNo: "계속 구독", mgDone: "해지되었습니다. 더 이상 결제되지 않습니다. Premium은 {d}까지 이용할 수 있습니다.", mgCancelled: "해지됨 · Premium {d}까지", mgNone: "이 계정에는 웹에서 구독한 월간 플랜이 없습니다. 앱에서 구독한 플랜은 App Store 또는 Google Play 구독 설정에서 관리해 주세요.", mgTooSoon: "방금 구독하여 결제 설정이 아직 진행 중입니다. 약 10분 후에 다시 해지해 주세요.", mgFail: "해지에 실패했습니다. 잠시 후 다시 시도하거나 피드백으로 문의해 주세요.", alreadySub: "이미 월간 플랜을 구독 중입니다.", alreadyPrem: "이미 Premium입니다. 월간 플랜이 필요하지 않습니다.", title: "웹에서 구매", sub: "신용카드, ATM 이체, 편의점 결제 가능. 결제는 ECPay(綠界) 보안 페이지에서 진행됩니다.", yearly: "연간", lifetime: "평생", yearlyNote: "12개월 일시불, 자동 갱신 없음", lifetimeNote: "한 번 결제로 평생 사용", family: "패밀리 가격", launch: "신규 한정", list: "정가", monthly: "월간 플랜은 앱에서 구독해 주세요.", taxId: "통일번호(선택)", consent: "만 18세 이상이며, 디지털 콘텐츠로 결제 후 즉시 개통되고 개통 후에는 7일 청약철회가 적용되지 않음을 이해합니다(환불 정책 참고).", pay: "ECPay로 결제", loginFirst: "먼저 로그인해 주세요", login: "로그인", processing: "처리 중…", needConsent: "동의에 체크해 주세요", badTax: "통일번호 형식이 올바르지 않습니다", err: "오류가 발생했습니다. 다시 시도해 주세요", priceChanged: "가격이 변경되었습니다. 다시 확인해 주세요", paid: "결제 완료! Premium이 활성화되었습니다.", pending: "결제 처리 중입니다. 입금 확인 후 자동으로 활성화됩니다.", atmTitle: "ATM 이체 정보", cvsTitle: "편의점 결제 코드", bank: "은행 코드", account: "계좌번호", code: "결제 코드", amount: "금액", expire: "결제 기한", atmNote: "결제 후(보통 몇 분 내) 페이지를 새로고침하면 활성화됩니다.", barNote: "편의점 바코드 결제는 즉시 반영되지 않습니다. 결제 후 활성화까지 약 1~5영업일이 걸립니다(편의점 코드·ATM·카드는 보통 몇 분). 활성화되면 페이지를 새로고침하세요.", close: "닫기", refund: "환불 정책", cancel: "다음에", refLabel: "추천 코드(선택)", refApply: "적용", refOk: "추천 코드 적용: 연간·평생 10% 할인", refBad: "추천 코드를 찾을 수 없습니다. 다시 확인해 주세요.", refSelf: "본인의 추천 코드는 사용할 수 없습니다.", refTag: "추천가", refClear: "지우기" },
  };
  I.vi = I.en; I.id = I.en; I.th = I.en; I.es = I.en;
  var T = function (k) { var L = I[lang()] || I.en; return L[k] || I.en[k] || k; };
  var TF = function (k, v) { return T(k).replace(/\{p\}/g, v.p || "").replace(/\{d\}/g, v.d || ""); };
  var PLAN_OK = { monthly: 1, yearly: 1, lifetime: 1 };
  var fmtDate = function (ms) { try { return new Date(Number(ms)).toLocaleDateString(lang() === "zh" ? "zh-TW" : lang(), { year: "numeric", month: "short", day: "numeric" }); } catch (e) { return new Date(Number(ms)).toISOString().slice(0, 10); } };

  // ── 視窗(優先用付費牆的 #pwBg/#pwBox;pricing.html 之類沒有就自建)──
  function box() {
    var bg = document.getElementById("pwBg"), bx = document.getElementById("pwBox");
    if (bg && bx) return { bg: bg, box: bx, show: function () { bg.classList.add("show"); }, hide: function () { bg.classList.remove("show"); } };
    bg = document.getElementById("spBg");
    if (!bg) {
      bg = document.createElement("div"); bg.id = "spBg";
      bg.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:9998;display:none;align-items:flex-end;justify-content:center;padding:0";
      bg.innerHTML = '<div id="spBox" style="background:var(--bg,#fff);color:var(--tx,#222);width:100%;max-width:480px;max-height:92vh;overflow:auto;border-radius:18px 18px 0 0;padding:18px 18px 28px;box-shadow:0 -10px 40px rgba(0,0,0,.25);font:15px/1.6 system-ui,-apple-system,sans-serif"></div>';
      bg.addEventListener("click", function (e) { if (e.target === bg) hide(); });
      document.body.appendChild(bg);
    }
    bx = document.getElementById("spBox");
    return { bg: bg, box: bx, show: function () { bg.style.display = "flex"; }, hide: function () { bg.style.display = "none"; } };
  }
  function hide() { var b = box(); b.hide(); }
  function toast(msg) { try { if (typeof showToast === "function") { showToast(msg); return; } } catch (e) {} try { if (window.showToast) { window.showToast(msg); return; } } catch (e) {} var t = document.createElement("div"); t.textContent = msg; t.style.cssText = "position:fixed;left:50%;bottom:28px;transform:translateX(-50%);background:#222;color:#fff;padding:11px 18px;border-radius:12px;z-index:9999;font-size:14px;max-width:90%"; document.body.appendChild(t); setTimeout(function () { t.remove(); }, 3500); }
  var btnStyle = "width:100%;padding:13px;border-radius:12px;border:none;font:inherit;font-weight:700;cursor:pointer;background:var(--ac,#e8503a);color:#fff;font-size:15px";
  var ghostStyle = "width:100%;padding:11px;border-radius:12px;border:1px solid var(--line,var(--bd,#ddd));font:inherit;cursor:pointer;background:transparent;color:var(--tx2,#555);margin-top:8px";

  // ── 購買視窗 ──
  var plans = null, chosen = "lifetime";
  function open(preselect) {
    if (isNative()) return;
    chosen = PLAN_OK[preselect] ? preselect : "lifetime";
    var b = box();
    b.box.innerHTML = '<p style="text-align:center;padding:30px 0;color:var(--tx3,#888)">' + esc(T("processing")) + "</p>";
    b.show();
    var tok = token();
    var rc = refCode();
    fetch(API + "/api/plans?product=" + encodeURIComponent(C.product) + (rc ? "&ref=" + encodeURIComponent(rc) : ""), { headers: tok ? { Authorization: "Bearer " + tok } : {} })
      .then(function (r) { return r.json(); })
      .then(function (d) { if (!d || !d.plans) throw new Error("plans"); plans = d; if (!d.plans[chosen] || (chosen === "monthly" && d.sub)) chosen = d.plans.yearly ? "yearly" : Object.keys(d.plans)[0];   /* 有些 App 不賣終身;已訂月費的人不再出月費卡 */ render(); })
      .catch(function (e) { try { console.error("[StayPay] open failed", e); } catch (_) {} b.box.innerHTML = '<p style="text-align:center;padding:30px 0">' + esc(T("err")) + '</p><button style="' + ghostStyle + '" onclick="StayPay.close()">' + esc(T("close")) + "</button>"; });
  }
  function planCard(k) {
    var p = plans.plans[k], sel = chosen === k;
    var fam = !!p.family, launch = !!p.launch, ref = !!p.ref;
    var was = ref ? (p.base_twd || p.list_twd) : p.list_twd, strike = (fam || launch || ref) && Number(was) > Number(p.twd);
    return '<label style="display:flex;align-items:center;gap:12px;padding:12px 14px;border:2px solid ' + (sel ? "var(--ac,#e8503a)" : "var(--line,var(--bd,#ddd))") + ';border-radius:14px;cursor:pointer;margin-bottom:10px">' +
      '<input type="radio" name="spPlan" value="' + k + '" ' + (sel ? "checked" : "") + ' onchange="StayPay.pick(\'' + k + '\')" style="width:18px;height:18px;accent-color:var(--ac,#e8503a)">' +
      '<span style="flex:1"><b style="font-size:16px">' + esc(T(k === "monthly" ? "monthlyName" : k)) + '</b>' + (fam || launch || ref ? ' <span style="font-size:11px;background:var(--ac,#e8503a);color:#fff;border-radius:999px;padding:2px 8px;vertical-align:middle">' + esc(ref ? T("refTag") : fam ? (plans.sale ? ({ zh: "新年優惠", ja: "新年セール", ko: "새해 세일", vi: "Ưu đãi năm mới", id: "Promo Tahun Baru" }[lang()] || "New Year sale") : T("family")) : T("launch")) + "</span>" : "") +
      '<br><span style="font-size:12.5px;color:var(--tx3,#888)">' + esc(T(k + "Note")) + "</span></span>" +
      '<span style="text-align:right;white-space:nowrap"><b style="font-size:18px">' + esc(fmt(p.twd)) + "</b>" + (k === "monthly" ? '<span style="font-size:12px;color:var(--tx3,#888)">' + esc(T("perMonth")) + "</span>" : "") + (strike ? '<br><s style="font-size:12px;color:var(--tx3,#888)">' + esc(fmt(was)) + "</s>" : "") + "</span></label>";
  }
  function render() {
    var b = box(), tok = token();
    var html = '<button class="qclose" style="float:right;border:none;background:none;font-size:18px;cursor:pointer;color:var(--tx3,#888)" onclick="StayPay.close()">✕</button>' +
      '<h3 style="font-size:20px;font-weight:700;margin:4px 0 6px">' + esc(T("title")) + "</h3>" +
      '<p style="font-size:13px;color:var(--tx2,#555);margin:0 0 14px">' + esc(T(chosen === "monthly" ? "subMonthly" : "sub")) + "</p>" +
      (plans.plans.lifetime ? planCard("lifetime") : "") + (plans.plans.yearly ? planCard("yearly") : "") +
      (plans.plans.monthly
        ? (plans.sub ? '<p style="font-size:12.5px;margin:0 0 12px"><a href="#" onclick="StayPay.manage();return false" style="color:var(--ac,#e8503a);font-weight:600">' + esc(T("mgLink")) + "</a></p>" : planCard("monthly"))
        : (C.monthlyNote === false ? "" : '<p style="font-size:12px;color:var(--tx3,#888);margin:0 0 12px">' + esc(C.monthlyNote || T("monthly")) + "</p>"));
    html += refRow();
    if (!tok) {
      html += '<p style="text-align:center;font-size:14px;margin:6px 0 10px">' + esc(T("loginFirst")) + "</p>" +
        '<button style="' + btnStyle + '" onclick="StayPay.login()">' + esc(T("login")) + "</button>";
    } else {
      html += '<input id="spTax" inputmode="numeric" maxlength="8" placeholder="' + esc(T("taxId")) + '" style="width:100%;padding:11px 12px;border:1px solid var(--line,var(--bd,#ddd));border-radius:10px;background:var(--bg2,#fafafa);color:inherit;font:inherit;font-size:14px;margin-bottom:10px">' +
        '<label style="display:flex;gap:8px;align-items:flex-start;font-size:12.5px;color:var(--tx2,#555);line-height:1.55;margin-bottom:12px"><input id="spConsent" type="checkbox" style="margin-top:3px;width:16px;height:16px;flex:none;accent-color:var(--ac,#e8503a)"><span>' + esc(chosen === "monthly" ? TF("consentMonthly", { p: fmt(plans.plans.monthly.twd) }) : T("consent")) + (C.refundUrl ? ' <a href="' + esc(C.refundUrl) + '" target="_blank" style="color:var(--ac,#e8503a)">' + esc(T("refund")) + "</a>" : "") + "</span></label>" +
        '<button id="spPay" style="' + btnStyle + '" onclick="StayPay.start()">' + esc(T("pay")) + "</button>";
    }
    html += '<button style="' + ghostStyle + '" onclick="StayPay.close()">' + esc(T("cancel")) + "</button>" +
      '<p id="spMsg" style="text-align:center;font-size:12.5px;color:var(--ac2,#c0392b);margin:10px 0 0;min-height:1em"></p>';
    b.box.innerHTML = html;
    b.show();
  }
  function pick(k) { chosen = k; if (plans) render(); }
  // ── 推薦碼列:輸入 → 套用(重抓 /api/plans 讓後端算價);已套用就顯示綠字 + 清除
  function refRow() {
    var r = plans && plans.ref, cur = refCode();
    var inputStyle = "flex:1;min-width:0;padding:10px 12px;border:1px solid var(--line,var(--bd,#ddd));border-radius:10px;background:var(--bg2,#fafafa);color:inherit;font:inherit;font-size:14px;text-transform:uppercase";
    var applyStyle = "flex:none;padding:10px 14px;border-radius:10px;border:1px solid var(--ac,#e8503a);background:transparent;color:var(--ac,#e8503a);font:inherit;font-weight:700;cursor:pointer;font-size:14px";
    var html = '<div style="display:flex;gap:8px;align-items:center;margin:0 0 6px"><input id="spRef" value="' + esc(cur) + '" placeholder="' + esc(T("refLabel")) + '" autocapitalize="characters" autocomplete="off" maxlength="20" style="' + inputStyle + '" onkeydown="if(event.key===\'Enter\'){event.preventDefault();StayPay.applyRef();}">';
    html += (r && r.ok && cur) ? '<button type="button" style="' + applyStyle + '" onclick="StayPay.clearRef()">' + esc(T("refClear")) + "</button>" : '<button type="button" style="' + applyStyle + '" onclick="StayPay.applyRef()">' + esc(T("refApply")) + "</button>";
    html += "</div>";
    var note = "", color = "var(--tx3,#888)";
    if (r && cur) { if (r.ok) { note = T("refOk"); color = "#16A34A"; } else { note = r.reason === "self" ? T("refSelf") : T("refBad"); color = "var(--ac2,#c0392b)"; } }
    html += '<p id="spRefMsg" style="font-size:12.5px;color:' + color + ';margin:0 0 12px;min-height:1em">' + esc(note) + "</p>";
    return html;
  }
  function applyRef() {
    var el = document.getElementById("spRef"), code = normRef(el && el.value);
    if (!code) { clearRef(); return; }
    ls.set(KEY_REF, code);
    open(chosen);
  }
  function clearRef() { ls.del(KEY_REF); open(chosen); }
  function login() {
    try { sessionStorage.setItem("staypay_resume", chosen); } catch (e) {}
    hide();
    try { if (C.login) C.login(); } catch (e) {}
    // 登入完(同頁換 token)就把購買視窗再打開;最多等 3 分鐘
    var n = 0, t = setInterval(function () { if (token()) { clearInterval(t); open(chosen); } else if (++n > 180) clearInterval(t); }, 1000);
  }
  var busy = false;
  function start(plan) {
    if (isNative()) return;
    if (plan) chosen = PLAN_OK[plan] ? plan : "lifetime";
    if (!plans) { open(chosen); return; }   // 從 pricing 頁直接呼叫:先開視窗讓人確認
    var tok = token(); if (!tok) { login(); return; }
    var msg = document.getElementById("spMsg"), consent = document.getElementById("spConsent"), taxEl = document.getElementById("spTax"), payBtn = document.getElementById("spPay");
    if (!consent || !consent.checked) { if (msg) msg.textContent = T("needConsent"); return; }
    var tax = (taxEl && taxEl.value || "").replace(/\D/g, "");
    if (tax && tax.length !== 8) { if (msg) msg.textContent = T("badTax"); return; }
    if (busy) return; busy = true;
    if (payBtn) { payBtn.disabled = true; payBtn.textContent = T("processing"); }
    var p = plans.plans[chosen];
    fetch(API + "/api/create", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + tok },
      body: JSON.stringify({ product: C.product, plan: chosen, expected_twd: p.twd, tax_id: tax, lang: lang(), ref: (plans.ref && plans.ref.ok) ? plans.ref.code : "" }) })
      .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, status: r.status, d: d }; }); })
      .then(function (x) {
        if (!x.ok) {
          busy = false; if (payBtn) { payBtn.disabled = false; payBtn.textContent = T("pay"); }
          if (x.d && (x.d.error === "already_subscribed" || x.d.error === "already_premium")) { if (msg) msg.textContent = T(x.d.error === "already_subscribed" ? "alreadySub" : "alreadyPrem"); return; }
          if (x.status === 409) { if (msg) msg.textContent = T("priceChanged"); plans = null; setTimeout(function () { open(chosen); }, 1200); return; }
          if (x.status === 401) { if (msg) msg.textContent = T("loginFirst"); return; }
          if (x.d && (x.d.error === "bad_ref" || x.d.error === "self_ref")) { ls.del(KEY_REF); if (msg) msg.textContent = x.d.error === "self_ref" ? T("refSelf") : T("refBad"); plans = null; setTimeout(function () { open(chosen); }, 1500); return; }
          if (msg) msg.textContent = (x.d && (x.d.reason || x.d.error)) || T("err");
          return;
        }
        ls.set(KEY_LAST, x.d.merchantTradeNo || "");
        if (chosen === "monthly") { ls.set(KEY_SUB, "1"); ls.del(KEY_SUBDAY); }
        var f = document.createElement("form"); f.method = "POST"; f.action = x.d.endpoint; f.style.display = "none";
        Object.keys(x.d.params).forEach(function (k) { var i = document.createElement("input"); i.type = "hidden"; i.name = k; i.value = String(x.d.params[k]); f.appendChild(i); });
        document.body.appendChild(f); f.submit();
      })
      .catch(function () { busy = false; if (payBtn) { payBtn.disabled = false; payBtn.textContent = T("pay"); } if (msg) msg.textContent = T("err"); });
  }

  // ── 管理月費訂閱(取消)。不用原生 confirm:確認也畫在同一個視窗 ──
  var mgSub = null;
  function mgShell(body) {
    var b = box();
    b.box.innerHTML = '<button class="qclose" style="float:right;border:none;background:none;font-size:18px;cursor:pointer;color:var(--tx3,#888)" onclick="StayPay.close()">✕</button>' +
      '<h3 style="font-size:20px;font-weight:700;margin:4px 0 14px">' + esc(T("mgTitle")) + "</h3>" + body +
      '<p id="spMsg" style="text-align:center;font-size:12.5px;color:var(--ac2,#c0392b);margin:10px 0 0;min-height:1em"></p>';
    b.show();
  }
  function nextCharge(sub) {   // 上次扣成功那天的「下個月同一天」;這期沒扣到(失敗中)就再往後推到未來那一次
    var d = new Date(Number(sub.last_charge_at || sub.paid_at || Date.now())), day = d.getDate(), n = 0;
    do { d.setDate(1); d.setMonth(d.getMonth() + 1); d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); } while (d.getTime() < Date.now() && ++n < 24);
    return d.getTime();
  }
  function mgRender() {
    var s = mgSub, closeBtn = '<button style="' + ghostStyle + '" onclick="StayPay.close()">' + esc(T("close")) + "</button>";
    if (!s) { mgShell('<p style="font-size:14px;color:var(--tx2,#555);margin:0 0 14px;line-height:1.7">' + esc(T("mgNone")) + "</p>" + closeBtn); return; }
    if (s.sub_status !== "active") { mgShell('<p style="font-size:15px;margin:0 0 14px;line-height:1.7">' + esc(TF("mgCancelled", { d: fmtDate(s.granted_until) })) + "</p>" + closeBtn); return; }
    var failing = Number(s.fail_count) > 0;
    mgShell('<div style="border:1px solid var(--line,var(--bd,#ddd));border-radius:14px;padding:14px 16px;margin-bottom:14px"><b style="font-size:16px">' + esc(TF("mgActive", { p: fmt(s.amount) })) + '</b><br><span style="font-size:13px;color:var(--tx3,#888)">' + esc(TF("mgNext", { d: fmtDate(nextCharge(s)) })) + "</span>" +
      (failing ? '<p style="font-size:13px;line-height:1.65;color:var(--ac2,#c0392b);margin:10px 0 0"><b>' + esc(T("failTitle")) + "</b><br>" + esc(failText(s)) + "</p>" : "") + "</div>" +
      '<button style="' + ghostStyle + ';margin-top:0;color:var(--ac2,#c0392b)" onclick="StayPay.cancelAsk()">' + esc(T("mgCancelBtn")) + "</button>" + closeBtn);
  }
  function manage() {
    if (isNative()) return;
    var tok = token(); if (!tok) { try { if (C.login) C.login(); } catch (e) {} return; }
    mgShell('<p style="text-align:center;padding:20px 0;color:var(--tx3,#888)">' + esc(T("processing")) + "</p>");
    fetch(API + "/api/sub?product=" + encodeURIComponent(C.product), { headers: { Authorization: "Bearer " + tok } })
      .then(function (r) { return r.json(); })
      .then(function (d) { mgSub = (d && d.sub) || null; mgRender(); })
      .catch(function () { mgShell('<p style="text-align:center;padding:20px 0">' + esc(T("err")) + '</p><button style="' + ghostStyle + '" onclick="StayPay.close()">' + esc(T("close")) + "</button>"); });
  }
  function cancelAsk() {
    if (!mgSub) return;
    mgShell('<p style="font-size:15px;margin:0 0 16px;line-height:1.7">' + esc(TF("mgConfirm", { d: fmtDate(mgSub.granted_until) })) + "</p>" +
      '<button id="spNo" style="' + btnStyle + '" onclick="StayPay.manage()">' + esc(T("mgNo")) + "</button>" +
      '<button id="spYes" style="' + ghostStyle + ';color:var(--ac2,#c0392b)" onclick="StayPay.cancelDo()">' + esc(T("mgYes")) + "</button>");
  }
  var cancelling = false;
  function cancelDo() {
    var tok = token(); if (!tok || cancelling) return; cancelling = true;
    var yes = document.getElementById("spYes"), msg = document.getElementById("spMsg");
    if (yes) { yes.disabled = true; yes.textContent = T("processing"); }
    fetch(API + "/api/cancel", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + tok }, body: JSON.stringify({ product: C.product }) })
      .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d }; }); })
      .then(function (x) {
        cancelling = false;
        if (x.ok && x.d && x.d.ok) {
          var until = x.d.until || (mgSub && mgSub.granted_until);
          mgShell('<p style="font-size:15px;margin:0 0 16px;line-height:1.7">' + esc(TF("mgDone", { d: fmtDate(until) })) + '</p><button style="' + btnStyle + '" onclick="StayPay.close()">' + esc(T("close")) + "</button>");
          return;
        }
        if (yes) { yes.disabled = false; yes.textContent = T("mgYes"); }
        if (msg) msg.textContent = T(x.d && x.d.error === "too_soon" ? "mgTooSoon" : "mgFail");
      })
      .catch(function () { cancelling = false; if (yes) { yes.disabled = false; yes.textContent = T("mgYes"); } if (msg) msg.textContent = T("mgFail"); });
  }

  // ── 月費扣款失敗提醒(網頁才出;App 內不提網頁付款)。同一次失敗按過「知道了」就不再跳 ──
  var KEY_SUB = "staypay_sub_" + (C.product || "x"), KEY_SUBDAY = "staypay_subchk_" + (C.product || "x"), KEY_FAILSEEN = "staypay_failseen_" + (C.product || "x");
  function failText(s) { var ended = Number(s.granted_until || 0) < Date.now(); return TF(ended ? "failBodyEnded" : "failBody", { d: fmtDate(s.granted_until) }); }
  function failNotice(s) {
    mgSub = s;
    mgShell('<p style="font-size:16px;font-weight:700;margin:0 0 8px">' + esc(T("failTitle")) + '</p><p style="font-size:14px;line-height:1.7;color:var(--tx2,#555);margin:0 0 16px">' + esc(failText(s)) + "</p>" +
      '<button style="' + btnStyle + '" onclick="StayPay.failSeen();StayPay.manage()">' + esc(T("failManage")) + "</button>" +
      '<button style="' + ghostStyle + '" onclick="StayPay.failSeen();StayPay.close()">' + esc(T("failOk")) + "</button>");
  }
  function failSeen() { if (mgSub && mgSub.last_fail_at) ls.set(KEY_FAILSEEN, String(mgSub.last_fail_at)); }
  // 一天最多問一次,而且只問「這台裝置訂過月費」或「有登入但目前不是 Premium」的人(扣款失敗後 Premium 會掉,換裝置也問得到),不增加一般訪客的請求量
  function checkSub(force) {
    var tok = token(); if (!tok || isNative()) return;
    var day = new Date().toISOString().slice(0, 10);
    if (!force && ls.get(KEY_SUBDAY) === day) return;
    var prem = false; try { prem = !!(window.Paywall && Paywall.isPremium()); } catch (e) {}
    if (!force && ls.get(KEY_SUB) !== "1" && prem) return;
    ls.set(KEY_SUBDAY, day);
    fetch(API + "/api/sub?product=" + encodeURIComponent(C.product), { headers: { Authorization: "Bearer " + tok } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        var s = d && d.sub;
        if (!s || s.sub_status !== "active") { ls.del(KEY_SUB); return; }
        ls.set(KEY_SUB, "1");
        if (Number(s.fail_count) > 0 && s.last_fail_at && ls.get(KEY_FAILSEEN) !== String(s.last_fail_at)) {
          var b = document.getElementById("pwBg"), open1 = (b && b.classList.contains("show")) || (document.getElementById("spBg") && document.getElementById("spBg").style.display === "flex");
          if (!open1) failNotice(s);   // 別蓋掉使用者正在看的視窗
        }
      }).catch(function () {});
  }

  // ── 付完回來 ──
  function applyEntitled(me) {
    var on = !!(me && (me.entitled || me.premium));
    if (on && window.Paywall && Paywall.setEntitled) {
      try { if (!Paywall.isPremium()) Paywall.setEntitled(true); } catch (e) {}
      if (me.premiumUntil) { ls.set(KEY_UNTIL, String(me.premiumUntil)); ls.set(KEY_SET, "1"); }
    }
    return on;
  }
  function fetchMe() {
    var tok = token(); if (!tok) return Promise.resolve(null);
    return fetch("/api/me", { headers: { Authorization: "Bearer " + tok } }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
  }
  function showPayInfo(o) {
    var b = box(), info = o.pay_info || {}, isAtm = /ATM/i.test(info.type || o.payment_type || "");
    var rows = isAtm
      ? [[T("bank"), info.bank_code], [T("account"), info.v_account]]
      : [[T("code"), info.payment_no || [info.barcode1, info.barcode2, info.barcode3].filter(Boolean).join(" ")]];
    rows.push([T("amount"), fmt(info.amount || o.amount)]); if (info.expire_date) rows.push([T("expire"), info.expire_date]);
    b.box.innerHTML = '<button style="float:right;border:none;background:none;font-size:18px;cursor:pointer;color:var(--tx3,#888)" onclick="StayPay.close()">✕</button>' +
      '<h3 style="font-size:20px;font-weight:700;margin:4px 0 12px">' + esc(isAtm ? T("atmTitle") : T("cvsTitle")) + "</h3>" +
      rows.map(function (r) { return '<div style="display:flex;justify-content:space-between;gap:12px;padding:10px 0;border-bottom:1px solid var(--line,var(--bd,#eee))"><span style="color:var(--tx3,#888)">' + esc(r[0]) + '</span><b style="font-size:17px;letter-spacing:.5px;user-select:all">' + esc(r[1]) + "</b></div>"; }).join("") +
      '<p style="font-size:12.5px;color:var(--tx2,#555);margin:12px 0 14px">' + esc(T(/BARCODE/i.test(info.type || o.payment_type || "") ? "barNote" : "atmNote")) + "</p>" +
      '<button style="' + btnStyle + '" onclick="StayPay.close()">' + esc(T("close")) + "</button>";
    b.show();
  }
  function onReturn() {
    var q; try { q = new URLSearchParams(location.search); } catch (e) { return; }
    var paid = q.get("paid"), no = q.get("no") || ls.get(KEY_LAST), buy = q.get("buy");
    // KOL 連結 ?ref=CODE:先記起來,之後開購買視窗自動套用(沒登入也先存)
    var refQ = normRef(q.get("ref")); if (refQ) ls.set(KEY_REF, refQ);
    if (paid) {
      q.delete("paid"); q.delete("no");
      try { history.replaceState(null, "", location.pathname + (q.toString() ? "?" + q.toString() : "") + location.hash); } catch (e) {}
      var tok = token();
      var afterMe = function (me) {
        if (applyEntitled(me)) { toast(T("paid")); ls.del(KEY_LAST); return; }
        if (!no || !tok) { toast(T("pending")); return; }
        fetch(API + "/api/status?no=" + encodeURIComponent(no), { headers: { Authorization: "Bearer " + tok } }).then(function (r) { return r.ok ? r.json() : null; }).then(function (o) {
          if (o && o.status === "paid") { fetchMe().then(function (m2) { applyEntitled(m2); toast(T("paid")); }); ls.del(KEY_LAST); }
          else if (o && o.status === "awaiting" && o.pay_info) showPayInfo(o);
          else toast(T("pending"));
        }).catch(function () { toast(T("pending")); });
      };
      // 信用卡 callback 跟瀏覽器導回幾乎同時,等一下再問,免得先問到還沒開通
      setTimeout(function () { fetchMe().then(afterMe); }, paid === "1" ? 1500 : 200);
      return;
    }
    if (q.get("sub") && !isNative()) {
      q.delete("sub");
      try { history.replaceState(null, "", location.pathname + (q.toString() ? "?" + q.toString() : "") + location.hash); } catch (e) {}
      setTimeout(manage, 600);
      return;
    }
    if (buy && !isNative()) {
      q.delete("buy");
      try { history.replaceState(null, "", location.pathname + (q.toString() ? "?" + q.toString() : "") + location.hash); } catch (e) {}
      setTimeout(function () { token() ? open(buy) : (chosen = buy, login()); }, 600);
      return;
    }
    // 平常開頁:網頁買的年費到期就收回(只收回我們自己設的);有登入但本機沒 Premium 旗標 → 問一次後端(TH/EN/ES 的網頁原本不會問)
    var until = Number(ls.get(KEY_UNTIL) || 0);
    if (ls.get(KEY_SET) === "1" && until && until < Date.now() && window.Paywall && Paywall.setEntitled) { ls.del(KEY_SET); ls.del(KEY_UNTIL); ls.del("staypay_me_day");   /* 月費續扣後後端到期日已往後推:收回的同時馬上再問一次後端,有續到就立刻恢復 */ try { Paywall.setEntitled(false); } catch (e) {} }
    if (token() && window.Paywall && !Paywall.isPremium()) {
      var d = new Date().toISOString().slice(0, 10);
      if (ls.get("staypay_me_day") !== d) { ls.set("staypay_me_day", d); fetchMe().then(applyEntitled); }
    }
    setTimeout(checkSub, 2500);
  }

  window.StayPay = { open: open, start: start, pick: pick, login: login, close: hide, onReturn: onReturn, isNative: isNative, applyRef: applyRef, clearRef: clearRef, manage: manage, cancelAsk: cancelAsk, cancelDo: cancelDo, failSeen: failSeen, checkSub: checkSub, t: T };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", onReturn); else onReturn();
})();
