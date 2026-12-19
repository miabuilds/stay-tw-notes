// ai-consent.js — 第一次用 AI 功能前的「資料傳送同意」視窗(Apple 5.1.1(i)/5.1.2(i):要說清楚送什麼、送給誰、先取得同意)。
// 用法:AIConsent.has() 為 false 時先 await AIConsent.ensure() → true 才呼叫 AI;拒絕回 false。同意只存本機 localStorage,沒有送到伺服器。
// index.html 和 speak-chat.html 共用;語言讀 localStorage stw-lang(ja/en/ko/vi/id),沒有就用日文。
(function (root) {
  var KEY = "stw_ai_consent_v1";
  function lang() { try { var l = localStorage.getItem("stw-lang") || "ja"; return TXT[l] ? l : "en"; } catch (e) { return "ja"; } }
  function isNative() { return !!root.ReactNativeWebView; }
  var TXT = {
    ja: {
      "title": "AI 機能は入力内容を外部に送信します",
      "body": "AI 機能（AI 会話、作文の AI 採点、単語帳の AI 検索）を使うと、StayTW は<b>あなたが入力・発話した文（音声はテキストに変換済み）、自分で設定した場面、その会話の内容</b>を StayTW のサーバー経由で <b>Anthropic（Claude 言語モデル）</b> に送信し、返答・訂正・講評を生成します。AI の返答（中国語）は音声合成のため <b>Microsoft Azure Speech</b> / <b>ElevenLabs</b>（利用できない場合は Google Cloud Text-to-Speech）に送られます。",
      "b1": "録音ファイル、メールアドレス、アカウント識別子を Anthropic に送ることはありません。会話内容は当サービスのサーバーに保存しません。",
      "b2n": "アプリ内の音声は iOS／Android のシステム音声認識機能でテキスト化され、StayTW が録音を受け取ることはありません。",
      "b2w": "ウェブ版の音声はブラウザ内蔵の音声認識機能（Google や Apple などブラウザ提供元のサービス）でテキスト化され、StayTW が録音を受け取ることはありません。",
      "b3": "Anthropic API の規約により、送信内容はモデルの学習には使われません。",
      "b4a": "詳しくは",
      "b4l": "プライバシーポリシー・AI 機能と第三者サービス",
      "b4b": "をご覧ください。",
      "no": "今はしない",
      "yes": "同意して始める"
    },
    en: {
      "title": "AI features send what you type to outside services",
      "body": "When you use AI features (AI conversation, AI writing score, AI lookup in My Words), StayTW sends <b>the sentences you type or say (speech is converted to text first), any custom scene you set, and the content of that conversation</b> through StayTW's server to <b>Anthropic (Claude language model)</b> to generate replies, corrections and feedback. The AI's Chinese replies are sent to <b>Microsoft Azure Speech</b> / <b>ElevenLabs</b> (or Google Cloud Text-to-Speech when it is unavailable) to produce audio.",
      "b1": "We never send recordings, your email or any account identifier to Anthropic. Conversations are not stored on our server.",
      "b2n": "In the app, speech is turned into text by the iOS / Android system speech recognition. StayTW never receives the recording.",
      "b2w": "On the web, speech is turned into text by your browser's built-in speech recognition (provided by the browser vendor, such as Google or Apple). StayTW never receives the recording.",
      "b3": "Under Anthropic's API terms, what is sent is not used to train models.",
      "b4a": "See",
      "b4l": "Privacy Policy: AI features and third-party services",
      "b4b": ".",
      "no": "Not now",
      "yes": "I agree, continue"
    },
    ko: {
      "title": "AI 기능은 입력한 내용을 외부로 전송합니다",
      "body": "AI 기능(AI 회화, 작문 AI 채점, 단어장 AI 검색)을 사용하면 StayTW는 <b>입력하거나 말한 문장(음성은 먼저 텍스트로 변환), 직접 설정한 상황, 해당 대화 내용</b>을 StayTW 서버를 거쳐 <b>Anthropic(Claude 언어 모델)</b>에 보내 답변·교정·피드백을 생성합니다. AI 답변(중국어)은 음성 합성을 위해 <b>Microsoft Azure Speech</b> / <b>ElevenLabs</b>(사용할 수 없을 때는 Google Cloud Text-to-Speech)로 전송됩니다.",
      "b1": "녹음 파일, 이메일, 계정 식별 정보는 Anthropic으로 전송하지 않습니다. 대화 내용은 저희 서버에 저장하지 않습니다.",
      "b2n": "앱에서는 iOS/Android 시스템 음성 인식 기능이 음성을 텍스트로 바꾸며, StayTW는 녹음을 받지 않습니다.",
      "b2w": "웹 버전에서는 브라우저 내장 음성 인식 기능(Google, Apple 등 브라우저 제공사의 서비스)이 음성을 텍스트로 바꾸며, StayTW는 녹음을 받지 않습니다.",
      "b3": "Anthropic API 약관에 따라 전송된 내용은 모델 학습에 사용되지 않습니다.",
      "b4a": "자세한 내용은",
      "b4l": "개인정보 처리방침·AI 기능 및 제3자 서비스",
      "b4b": "를 참고하세요.",
      "no": "나중에",
      "yes": "동의하고 시작"
    },
    vi: {
      "title": "Tính năng AI sẽ gửi nội dung bạn nhập ra dịch vụ bên ngoài",
      "body": "Khi bạn dùng các tính năng AI (hội thoại AI, chấm bài viết bằng AI, tra từ bằng AI trong Từ của tôi), StayTW sẽ gửi <b>các câu bạn gõ hoặc nói (giọng nói được chuyển thành văn bản trước), tình huống bạn tự đặt và nội dung cuộc hội thoại đó</b> qua máy chủ của StayTW đến <b>Anthropic (mô hình ngôn ngữ Claude)</b> để tạo câu trả lời, sửa lỗi và nhận xét. Câu trả lời tiếng Trung của AI được gửi đến <b>Microsoft Azure Speech</b> / <b>ElevenLabs</b> (hoặc Google Cloud Text-to-Speech khi dịch vụ này không khả dụng) để tạo âm thanh.",
      "b1": "Chúng tôi không gửi bản ghi âm, email hay thông tin nhận dạng tài khoản cho Anthropic. Nội dung hội thoại không được lưu trên máy chủ của chúng tôi.",
      "b2n": "Trong ứng dụng, giọng nói được chuyển thành văn bản bằng tính năng nhận dạng giọng nói của hệ thống iOS / Android. StayTW không nhận bản ghi âm.",
      "b2w": "Trên web, giọng nói được chuyển thành văn bản bằng tính năng nhận dạng giọng nói có sẵn của trình duyệt (do nhà cung cấp trình duyệt như Google hoặc Apple cung cấp). StayTW không nhận bản ghi âm.",
      "b3": "Theo điều khoản API của Anthropic, nội dung được gửi không dùng để huấn luyện mô hình.",
      "b4a": "Xem thêm tại",
      "b4l": "Chính sách quyền riêng tư: tính năng AI và dịch vụ bên thứ ba",
      "b4b": ".",
      "no": "Để sau",
      "yes": "Tôi đồng ý, tiếp tục"
    },
    id: {
      "title": "Fitur AI mengirim apa yang kamu ketik ke layanan luar",
      "body": "Saat kamu memakai fitur AI (percakapan AI, penilaian tulisan oleh AI, pencarian kata dengan AI di Kata Saya), StayTW mengirim <b>kalimat yang kamu ketik atau ucapkan (suara diubah menjadi teks lebih dulu), situasi yang kamu buat sendiri, dan isi percakapan tersebut</b> melalui server StayTW ke <b>Anthropic (model bahasa Claude)</b> untuk membuat balasan, koreksi, dan ulasan. Balasan AI dalam bahasa Mandarin dikirim ke <b>Microsoft Azure Speech</b> / <b>ElevenLabs</b> (atau Google Cloud Text-to-Speech jika tidak tersedia) untuk dibuatkan audio.",
      "b1": "Kami tidak mengirim rekaman, email, atau pengenal akun apa pun ke Anthropic. Isi percakapan tidak disimpan di server kami.",
      "b2n": "Di aplikasi, suara diubah menjadi teks oleh fitur pengenalan suara sistem iOS / Android. StayTW tidak menerima rekamannya.",
      "b2w": "Di web, suara diubah menjadi teks oleh fitur pengenalan suara bawaan browser (disediakan oleh pembuat browser, seperti Google atau Apple). StayTW tidak menerima rekamannya.",
      "b3": "Sesuai ketentuan API Anthropic, isi yang dikirim tidak dipakai untuk melatih model.",
      "b4a": "Lihat",
      "b4l": "Kebijakan Privasi: fitur AI dan layanan pihak ketiga",
      "b4b": ".",
      "no": "Nanti saja",
      "yes": "Saya setuju, lanjut"
    }
  };
  function T(k) { var t = TXT[lang()] || TXT.ja; return t[k] != null ? t[k] : TXT.ja[k]; }
  function has() { try { return localStorage.getItem(KEY) === "1"; } catch (e) { return false; } }
  function remember() { try { localStorage.setItem(KEY, "1"); } catch (e) {} }
  var pending = null;
  function ensure() {
    if (has()) return Promise.resolve(true);
    if (pending) return pending;
    pending = new Promise(function (resolve) {
      var bg = document.createElement("div");
      bg.setAttribute("data-nocvt", "1");
      bg.style.cssText = "position:fixed;inset:0;z-index:100000;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;padding:20px";
      var box = document.createElement("div");
      box.style.cssText = "background:var(--bg,#fff);color:var(--tx,#222);border-radius:16px;max-width:420px;width:100%;max-height:90vh;overflow:auto;padding:20px 20px 16px;box-shadow:0 20px 60px rgba(0,0,0,.3);font-size:14.5px;line-height:1.7";
      box.innerHTML =
        '<div style="font-size:17px;font-weight:800;margin-bottom:8px">' + T("title") + "</div>" +
        "<div>" + T("body") + "</div>" +
        '<ul style="margin:10px 0 0 18px;padding:0;color:var(--tx2,#666);font-size:13.5px">' +
          "<li>" + T("b1") + "</li>" +
          "<li>" + T(isNative() ? "b2n" : "b2w") + "</li>" +
          "<li>" + T("b3") + "</li>" +
          "<li>" + T("b4a") + ' <a href="privacy.html?v=ai#third-party" target="_blank" rel="noopener" style="color:var(--ac,#e8503a)">' + T("b4l") + "</a>" + T("b4b") + "</li>" +
        "</ul>" +
        '<div style="display:flex;gap:10px;margin-top:16px">' +
          '<button id="aicNo" style="flex:1;padding:12px;border-radius:12px;border:1px solid var(--line,#ddd);background:none;color:var(--tx2,#666);font-size:15px;cursor:pointer">' + T("no") + "</button>" +
          '<button id="aicYes" style="flex:1.4;padding:12px;border-radius:12px;border:0;background:var(--ac,#e8503a);color:#fff;font-weight:800;font-size:15px;cursor:pointer">' + T("yes") + "</button>" +
        "</div>";
      bg.appendChild(box); document.body.appendChild(bg);
      function close(ok) { try { bg.remove(); } catch (e) {} pending = null; if (ok) remember(); resolve(!!ok); }
      box.querySelector("#aicYes").onclick = function () { close(true); };
      box.querySelector("#aicNo").onclick = function () { close(false); };
    });
    return pending;
  }
  root.AIConsent = { ensure: ensure, has: has, reset: function () { try { localStorage.removeItem(KEY); } catch (e) {} } };
})(window);
