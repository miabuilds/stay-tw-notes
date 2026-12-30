/* StayTW — 新功能介紹（2026-12-15 重做）
 *
 * Mia：「我們的 App 打開網頁感還是太強，人家的連新功能通知都那麼絲滑有質感」。
 * 原本是首頁一張條列文字的小卡 → 改成整頁的介紹：從下面滑上來、每頁上半是會動的示意、
 * 左右滑換頁（跟著手指走）、底下點點＋一顆大按鈕，關掉時滑下去。
 *
 * ・NEWS 最前面那筆的 nid 沒看過才出現，看過（按完或關掉）就不再出現。
 * ・今天才第一次來的人不出（他不知道舊版長怎樣）。
 * ・新的介紹加在 NEWS 最前面，nid 用日期；每頁 demo 指定上半要播哪一段示意。
 * ・只動 transform / opacity；系統開了「減少動態效果」就不播循環動畫、換頁不滑動。
 * ・介面不用 emoji、不用原生 alert；高度不用 dvh。
 */
const WhatsNew = (() => {
  const K = "stw_news_seen";
  const esc = (x) => String(x == null ? "" : x).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const L = () => { try { return twGetLang(); } catch (e) { return "ja"; } };

  const UI = {
    ja: { upd: "アップデート", title: "新機能", next: "次へ", done: "OK", close: "閉じる" },
    en: { upd: "Update", title: "What's new", next: "Next", done: "Got it", close: "Close" },
    ko: { upd: "업데이트", title: "새 기능", next: "다음", done: "확인", close: "닫기" },
    vi: { upd: "Cập nhật", title: "Có gì mới", next: "Tiếp", done: "Đã hiểu", close: "Đóng" },
    id: { upd: "Pembaruan", title: "Yang baru", next: "Lanjut", done: "Oke", close: "Tutup" },
  };

  // 最前面是最新的。pages 每頁：demo=上半示意、各語言 [標題, 說明]
  const OLD_NID = "2026-12-21b";
  // 2026-12-26 追蹤 IG(ig-follow.js;日文→@staytw.study、韓文→@staytw.kr;其他語言沒有在更新的帳號、認不得 OPEN_SOCIAL 的舊 App 殼都不出)
  const IGF = (() => { try { return window.IGFollow && IGFollow.usable() ? IGFollow.acc() : null; } catch (e) { return null; } })();
  // 2026-12-29 測驗「手寫」模式(回饋 #69)。放最前面:IG 那則 12/26 看過的人才會看到這則
  const WRITE_NEWS = {
    nid: "2026-12-29",
    go: { ja: "書いてみる", en: "Try it", ko: "써 보기", vi: "Thử ngay", id: "Coba", run: () => { try { setQzMode("write"); switchPanel("quiz"); } catch (e) {} } },
    pages: [
      { demo: "write",
        ja: ["クイズに「手書き」モード", "意味と音声をヒントに、漢字を指で書いてみよう。答え合わせで正しい字と並べて比べられます。「読めるけど書けない」という声から作りました。"],
        en: ["Handwriting mode in the Quiz", "See the meaning, hear the word, and write the characters with your finger. Then compare with the correct characters side by side. Built from a user's suggestion."],
        ko: ["퀴즈에 ‘손글씨’ 모드", "뜻과 소리를 힌트로 손가락으로 한자를 써 보세요. 정답 확인에서 정답과 나란히 비교할 수 있어요. ‘읽을 수는 있는데 못 쓰겠다’는 의견을 듣고 만들었어요."],
        vi: ["Chế độ “Viết tay” trong Kiểm tra", "Nhìn nghĩa, nghe âm rồi dùng ngón tay viết chữ Hán. Sau đó so với chữ đúng đặt ngay bên cạnh. Tính năng này làm theo góp ý của người dùng."],
        id: ["Mode “Tulis tangan” di Kuis", "Lihat artinya, dengar suaranya, lalu tulis hanzinya dengan jari. Setelah itu bandingkan dengan huruf yang benar di sebelahnya. Dibuat dari saran pengguna."] },
    ],
  };
  // 2026-12-30 回饋 #71:「聞いて覚える単語」例文の訳も読み上げ（日英韓だけ録音 → langs）
  const EXMEAN_NEWS = {
    nid: "2026-12-30", langs: ["ja", "en", "ko"],
    pages: [
      { demo: "sound",
        ja: ["例文の訳も読み上げるようになりました", "「聞いて覚える単語」で「意味も読み上げる」をオンにすると、中国語 → 日本語の意味 → 例文 → 例文の訳、の順に流れます。画面を見なくても例文の意味までわかります。"],
        en: ["Example sentences now get read in English too", "In Listen & learn, turn on “Read the meaning aloud too” and you'll hear the Chinese word, its English meaning, the example sentence, and then the sentence's translation. No need to look at the screen."],
        ko: ["예문 뜻도 읽어 줘요", "‘듣기로 단어 외우기’에서 ‘뜻도 읽어 주기’를 켜면 중국어 → 한국어 뜻 → 예문 → 예문 뜻 순서로 들려줘요. 화면을 보지 않아도 예문 뜻까지 알 수 있어요."] },
    ],
  };
  const NEWS = [EXMEAN_NEWS, WRITE_NEWS].concat(IGF ? [{
      nid: "2026-12-26", last: true, title: ({ ja: "お知らせ", ko: "소식" })[L()],
      go: { ja: "フォローする", ko: "팔로우하기", run: () => { try { IGFollow.go("whatsnew"); } catch (e) {} } },
      pages: [
        { demo: "ig", h: IGF.h,
          ja: ["StayTW の Instagram もあります", "ショート動画で、台湾華語のフレーズをひとことずつ紹介しています。@" + IGF.h + " をフォローしてチェックしてみてください。"],
          ko: ["StayTW 인스타그램도 있어요", "짧은 영상으로 대만 중국어 표현을 하나씩 소개해요. @" + IGF.h + " 를 팔로우하고 확인해 보세요."] },
      ],
    }] : []).concat([
    {
      // 2026-12-22 熊改版（ChatGPT 風格新圖、小劇場加背景）＋單字卡左右滑（照 StayJP）
      nid: "2026-12-22",
      pages: [
        { demo: "swipe",
          ja: ["単語カードは左右スワイプで", "覚えた語は右へ、わからない語は左へスワイプ。ボタンを押さなくても、テンポよく次のカードに進めます。タップで裏返すのは今まで通りです。"],
          en: ["Swipe through your flashcards", "Swipe right if you know the word, left if you don't. No buttons needed, so you can keep a quick rhythm. Tapping still flips the card."],
          ko: ["단어 카드를 좌우로 밀어서", "아는 단어는 오른쪽, 모르는 단어는 왼쪽으로 밀어 주세요. 버튼을 누르지 않아도 빠르게 다음 카드로 넘어가요. 탭하면 지금처럼 뒤집혀요."],
          vi: ["Vuốt thẻ từ sang trái hoặc phải", "Biết từ thì vuốt sang phải, chưa biết thì vuốt sang trái. Không cần bấm nút, học nhanh và đều nhịp hơn. Chạm vào thẻ vẫn lật như trước."],
          id: ["Geser kartu kosakata ke kiri atau kanan", "Geser ke kanan kalau sudah tahu, ke kiri kalau belum. Tanpa tombol, jadi ritme belajarmu tetap cepat. Ketuk kartu tetap membaliknya seperti biasa."] },
        { demo: "bear",
          ja: ["クマが新しくなりました", "ロゴ、ホーム、学習パス、レッスン前のミニ劇場のクマを描き直しました。ミニ劇場には背景もつきました。アプリのアイコンは次のアップデートで新しくなります。"],
          en: ["Our bear has a fresh new look", "The bear on the logo, home screen, learning path and pre-lesson skits has been redrawn, and the skits now have backgrounds. The app icon changes in the next app update."],
          ko: ["곰이 새로워졌어요", "로고, 홈, 학습 경로, 레슨 전 미니 상황극의 곰을 새로 그렸어요. 상황극에는 배경도 생겼어요. 앱 아이콘은 다음 앱 업데이트에서 바뀌어요."],
          vi: ["Chú gấu có diện mạo mới", "Chú gấu ở logo, trang chủ, lộ trình học và tiểu phẩm trước bài học đã được vẽ lại, tiểu phẩm giờ có cả hình nền. Biểu tượng ứng dụng sẽ đổi ở bản cập nhật tới."],
          id: ["Beruang kami tampil baru", "Beruang di logo, beranda, jalur belajar, dan sandiwara sebelum pelajaran digambar ulang, dan sandiwaranya kini punya latar. Ikon aplikasi berganti di pembaruan aplikasi berikutnya."] },
      ],
    },
    {
      // 2026-12-21 回饋 #63：聽單字也唸出母語意思（日英韓預錄；越印沒有錄音 → langs で出さない）
      nid: "2026-12-21b", langs: ["ja", "en", "ko"],
      pages: [
        { demo: "sound",
          ja: ["「聞いて覚える単語」で意味も読み上げ", "設定の「意味も読み上げる」をオンにすると、中国語 → 日本語の意味 → 例文の順に流れます。ラジオのように流しっぱなしで、家事や移動中でも覚えられます。"],
          en: ["Listen & learn now reads the meaning too", "Turn on “Read the meaning aloud too” in its settings, and you'll hear the Chinese word, then its English meaning, then the example. Leave it playing like a radio while you do other things."],
          ko: ["‘듣기로 단어 외우기’에서 뜻도 읽어 줘요", "설정에서 ‘뜻도 읽어 주기’를 켜면 중국어 → 한국어 뜻 → 예문 순서로 들려줘요. 라디오처럼 틀어 두고 집안일이나 이동 중에도 외울 수 있어요."] },
      ],
    },
    {
      // 2026-12-21 怡君・語彤の声を華測(TOCFL)聽力錄音ふうの標準発音に(Mia:免費場数の変更は公告しない)
      nid: "2026-12-21",
      pages: [
        { demo: "sound",
          ja: ["AI 会話：怡君と語彤の発音を TOCFL の標準に", "怡君と語彤の声を、TOCFL のリスニング音声のような標準的な台湾華語の発音に変えました。そり舌音（zh・ch・sh・r）と声調がはっきり聞き取れます。"],
          en: ["AI conversation: TOCFL-standard pronunciation for Yijun and Yutong", "Yijun and Yutong now speak standard Taiwan Mandarin, like a TOCFL listening recording: retroflex sounds (zh, ch, sh, r) and tones are clear and easy to follow."],
          ko: ["AI 회화: 이쥔·위퉁의 발음을 TOCFL 표준으로", "이쥔과 위퉁의 목소리를 TOCFL 듣기 음성처럼 표준 대만 중국어 발음으로 바꿨어요. 권설음(zh·ch·sh·r)과 성조가 또렷하게 들려요."],
          vi: ["Hội thoại AI: Yijun và Yutong phát âm chuẩn TOCFL", "Giọng của Yijun và Yutong đã đổi sang phát âm tiếng Trung Đài Loan chuẩn, giống bài nghe TOCFL: âm uốn lưỡi (zh, ch, sh, r) và thanh điệu rõ ràng hơn."],
          id: ["Percakapan AI: pelafalan standar TOCFL untuk Yijun dan Yutong", "Suara Yijun dan Yutong kini memakai pelafalan Mandarin Taiwan standar, seperti rekaman listening TOCFL: bunyi retrofleks (zh, ch, sh, r) dan nadanya terdengar jelas."] },
      ],
    },
    {
      // 2026-12-19 角色聊天(怡君／語彤／阿哲):選情境、表情跟著換、戀愛情境
      nid: "2026-12-19",
      pages: [
        { demo: "chars", web: {"ja": "恋愛シチュエーションもあります。", "en": " There are romance situations too.", "ko": " 연애 상황도 있어요.", "vi": " Có cả tình huống hẹn hò.", "id": " Ada juga situasi romantis."},
          ja: ["キャラクターと会話できます", "AI 会話に、ドリンク店の怡君、大学生の語彤、会社の先輩の阿哲が登場。シチュエーションを選んで話すと、相手の表情も変わります。"],
          en: ["Chat with characters", "AI conversation now has three characters: Yijun at the drink shop, Yutong the student, and A-Zhe at the office. Pick a situation and talk; their expressions change as you chat."],
          ko: ["캐릭터와 대화할 수 있어요", "AI 회화에 음료 가게 직원 이쥔, 대학생 위퉁, 회사 선배 아저가 등장했어요. 상황을 골라 대화하면 상대의 표정도 바뀌어요."],
          vi: ["Trò chuyện với nhân vật", "Hội thoại AI có thêm ba nhân vật: Yijun ở quán trà sữa, Yutong là sinh viên, A-Zhe là đồng nghiệp. Chọn tình huống rồi trò chuyện, nét mặt của họ sẽ thay đổi theo."],
          id: ["Ngobrol dengan karakter", "Percakapan AI kini punya tiga karakter: Yijun di kedai minuman, Yutong si mahasiswi, dan A-Zhe di kantor. Pilih situasi lalu mengobrol, ekspresi mereka ikut berubah."] },
      ],
    },
    {
      // 2026-12-18 Mia：「有更新或修復，user 打開 app 時要跳顯示」。12/15 那則還沒看過的人，下面會接在後面一起看
      nid: "2026-12-18", kind: "fix",
      pages: [
        { demo: "sound",
          ja: ["音声の修正", "音声ファイルの読み込み方を見直し、一部の iPhone で再生が安定しました。今後、音声が再生できないとき（端末に台湾華語の音声がない場合など）は、無音のままにせずメッセージを表示します。"],
          en: ["Audio fixes", "Audio loading was reworked, so playback is more reliable on some iPhones. From now on, if a sentence can't be played (for example, your phone has no Taiwanese Mandarin voice), you'll see a notice instead of silence."],
          ko: ["소리 관련 수정", "음성 파일을 불러오는 방식을 바꿔서 일부 iPhone에서 재생이 더 안정적이에요. 앞으로 소리가 재생되지 않을 때(기기에 대만 중국어 음성이 없는 경우 등)는 조용히 넘어가지 않고 안내가 표시돼요."],
          vi: ["Sửa lỗi âm thanh", "Cách tải tệp âm thanh đã được điều chỉnh nên phát ổn định hơn trên một số iPhone. Từ giờ, nếu một câu không phát được (ví dụ máy không có giọng tiếng Trung Đài Loan), bạn sẽ thấy thông báo thay vì im lặng."],
          id: ["Perbaikan suara", "Cara memuat file audio diperbarui sehingga pemutaran lebih stabil di sebagian iPhone. Mulai sekarang, kalau sebuah kalimat tidak bisa diputar (misalnya ponselmu tidak punya suara Mandarin Taiwan), akan muncul pemberitahuan, bukan hening."] },
        // 2026-12-17 回饋 #61：裏面のまま「次へ」で次の語の答えが一瞬見える
        { demo: "deck",
          ja: ["単語カードの修正", "カードを裏面にしたまま「次へ」を押すと、次の単語の答えが一瞬見えてしまう問題を直しました。次のカードはすぐ表面から表示されます。"],
          en: ["Flashcard fix", "If you tapped Next while a card was showing its back, the next word's answer could flash for a moment. The next card now appears front side up right away."],
          ko: ["단어 카드 수정", "카드를 뒷면으로 둔 채 ‘다음’을 누르면 다음 단어의 답이 잠깐 보이던 문제를 고쳤어요. 이제 다음 카드는 바로 앞면부터 보여요."],
          vi: ["Sửa thẻ từ vựng", "Khi thẻ đang ở mặt sau mà bấm “Sau”, đáp án của từ tiếp theo từng lộ ra trong chốc lát. Giờ thẻ tiếp theo hiện ngay mặt trước."],
          id: ["Perbaikan kartu kata", "Saat kartu sedang menampilkan sisi belakang lalu kamu menekan “Berikutnya”, jawaban kata berikutnya sempat terlihat sekilas. Sekarang kartu berikutnya langsung tampil dari sisi depan."] },
      ],
    },
    {
      nid: "2026-12-15",
      pages: [
        { demo: "skit",
          ja: ["レッスンの前にミニ劇場", "入門レベルの各レッスンの前に、短い会話劇が流れます。これから習うフレーズを、先に場面ごと耳で聞けます。"],
          en: ["A mini skit before each lesson", "Beginner lessons now open with a short scene, so you hear the phrases in a real situation before you study them."],
          ko: ["레슨 전에 미니 상황극", "입문 레벨의 각 레슨 앞에 짧은 대화극이 나와요. 배울 표현을 장면과 함께 먼저 들을 수 있어요."],
          vi: ["Tiểu phẩm ngắn trước mỗi bài", "Mỗi bài ở cấp nhập môn mở đầu bằng một đoạn hội thoại ngắn, để bạn nghe trước các câu sắp học trong tình huống thật."],
          id: ["Sandiwara singkat sebelum pelajaran", "Tiap pelajaran tingkat pemula kini dibuka dengan adegan pendek, jadi kamu mendengar frasanya dalam situasi nyata sebelum belajar."] },
        { demo: "deck",
          ja: ["「学習済み」は正解した語だけ", "カードをめくっただけの語は数えなくなりました。クイズや復習で正解した語だけが「学習済み」になります。"],
          en: ["“Learned” now means you got it right", "Words you only flipped past no longer count. A word is learned once you answer it correctly in a quiz or review."],
          ko: ["맞힌 단어만 ‘학습 완료’", "카드만 넘겨 본 단어는 더 이상 세지 않아요. 퀴즈나 복습에서 맞힌 단어만 학습 완료가 됩니다."],
          vi: ["“Đã học” nghĩa là bạn trả lời đúng", "Những từ bạn chỉ lật qua sẽ không còn được tính. Một từ chỉ được tính là đã học khi bạn trả lời đúng trong bài kiểm tra hoặc ôn tập."],
          id: ["“Sudah dipelajari” berarti kamu menjawab benar", "Kata yang hanya kamu lewati tidak lagi dihitung. Kata dianggap sudah dipelajari setelah kamu menjawabnya dengan benar di kuis atau pengulangan."] },
        { demo: "reset",
          ja: ["最初からやり直せます", "プロフィールのいちばん下に「学習の進み具合をリセット」を追加しました。連続日数とMy単語帳はそのまま残ります。"],
          en: ["Start over whenever you like", "There is now a “Reset my progress” option at the bottom of your profile. Your streak and My words stay as they are."],
          ko: ["처음부터 다시 시작할 수 있어요", "프로필 맨 아래에 ‘학습 진도 초기화’가 생겼어요. 연속 학습 일수와 내 단어장은 그대로 남아요."],
          vi: ["Bắt đầu lại bất cứ lúc nào", "Cuối trang hồ sơ đã có mục “Đặt lại tiến độ học”. Chuỗi ngày học và Sổ từ của tôi vẫn được giữ nguyên."],
          id: ["Mulai dari awal kapan saja", "Di bagian bawah profil kini ada “Reset progres belajar”. Streak dan Kata saya tetap tersimpan."] },
      ],
    },
  ]);

  // langs 指定のある告知は、その言語の画面でだけ出す（使えない機能は告知しない）
  try { const lg = L(); for (let i = NEWS.length - 1; i >= 0; i--) if (NEWS[i].langs && NEWS[i].langs.indexOf(lg) < 0) NEWS.splice(i, 1); } catch (e) {}
  try { if (NEWS[1] && localStorage.getItem(K) !== NEWS[1].nid) { NEWS[0].pages = NEWS[0].last ? NEWS[1].pages.concat(NEWS[0].pages) : NEWS[0].pages.concat(NEWS[1].pages); NEWS[0].kind = ""; } } catch (e) {}
  function seen() { try { return localStorage.getItem(K) || ""; } catch (e) { return ""; } }
  function brandNew() {
    const any = (k) => { try { const v = localStorage.getItem(k); return !!v && v !== "[]" && v !== "{}"; } catch (e) { return false; } };
    return !any("stw_srs") && !any("stw_streak") && !any("stw_checkin") && !any("stw_daylog");
  }
  function latest() { return NEWS[0] || null; }
  function pending() {
    const n = latest(); if (!n) return null;
    if (brandNew()) { try { localStorage.setItem(K, n.nid); } catch (e) {} return null; }
    return seen() !== n.nid ? n : null;
  }
  function markSeen() { const n = latest(); if (!n) return; try { localStorage.setItem(K, n.nid); } catch (e) {} }

  // ───────── 樣式（只注入一次）─────────
  const CSS = `
.wn2{position:fixed;inset:0;z-index:4000;display:flex;align-items:flex-end;justify-content:center;background:rgba(20,16,12,0);transition:background .32s ease;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent}
.wn2.in{background:rgba(20,16,12,.34)}
.wn2-sheet{position:relative;width:100%;max-width:520px;height:100%;background:var(--bg);display:flex;flex-direction:column;overflow:hidden;transform:translate3d(0,100%,0);transition:transform .52s cubic-bezier(.32,.72,0,1);will-change:transform}
.wn2.in .wn2-sheet{transform:none}
.wn2.out .wn2-sheet{transform:translate3d(0,100%,0);transition-duration:.36s;transition-timing-function:cubic-bezier(.4,0,.8,.4)}
@media(min-width:560px){.wn2{align-items:center}.wn2-sheet{height:min(860px,92%);border-radius:28px;box-shadow:0 30px 80px rgba(0,0,0,.22)}}
.wn2-top{flex:none;position:relative;display:flex;align-items:center;justify-content:center;gap:6px;padding:calc(env(safe-area-inset-top) + 18px) 56px 6px;font-size:16px;font-weight:800;color:var(--tx);letter-spacing:.02em}
.wn2-top>svg{width:15px;height:15px;color:var(--ac);animation:wn2Twinkle 2.6s ease-in-out infinite}
.wn2-x{position:absolute;right:10px;top:calc(env(safe-area-inset-top) + 8px);width:44px;height:44px;border:0;background:none;color:var(--tx2);display:flex;align-items:center;justify-content:center;cursor:pointer;border-radius:50%}
.wn2-x svg{width:18px;height:18px}
.wn2-x:active{opacity:.5}
.wn2-view{flex:1;min-height:0;overflow:hidden;touch-action:pan-y}
.wn2-track{display:flex;height:100%;will-change:transform;transition:transform .5s cubic-bezier(.22,1,.36,1)}
.wn2-track.drag{transition:none}
.wn2-page{flex:0 0 100%;min-width:0;height:100%;display:flex;flex-direction:column;overflow:hidden}
.wn2-stage{flex:1;min-height:0;display:flex;align-items:center;justify-content:center;padding:10px 24px 6px}
.wn2-txt{flex:none;padding:10px 26px 14px;min-height:132px}
.wn2-h{font-size:21px;line-height:1.35;font-weight:800;color:var(--tx);letter-spacing:.01em}
.wn2-b{margin-top:10px;font-size:14px;line-height:1.75;color:var(--tx2)}
.wn2-page .wn2-h,.wn2-page .wn2-b{opacity:0;transform:translate3d(0,10px,0);transition:opacity .45s ease,transform .5s cubic-bezier(.22,1,.36,1)}
.wn2-page.on .wn2-h{opacity:1;transform:none;transition-delay:.12s}
.wn2-page.on .wn2-b{opacity:1;transform:none;transition-delay:.2s}
.wn2-dots{flex:none;display:flex;justify-content:center;gap:6px;padding:6px 0 16px}
.wn2-dots i{display:block;height:5px;width:5px;border-radius:3px;background:var(--bd);transition:width .38s cubic-bezier(.22,1,.36,1),background .3s ease}
.wn2-dots i.on{width:18px;background:var(--tx)}
.wn2-foot{flex:none;padding:0 22px calc(env(safe-area-inset-bottom) + 20px)}
.wn2-btn{display:block;width:100%;height:54px;border:0;border-radius:27px;background:var(--tx);color:var(--bg);font:inherit;font-size:16px;font-weight:800;letter-spacing:.04em;cursor:pointer;transition:transform .18s cubic-bezier(.3,1.4,.6,1),opacity .18s ease}
.wn2-btn:active{transform:scale(.965);opacity:.88}
.wn2-btn span{display:inline-block;transition:opacity .16s ease,transform .22s cubic-bezier(.22,1,.36,1)}
.wn2-btn.sw span{opacity:0;transform:translate3d(0,6px,0)}
@keyframes wn2Twinkle{0%,100%{transform:scale(1) rotate(0)}50%{transform:scale(1.22) rotate(18deg)}}

/* 示意共用：一張「手機裡的卡片」 */
.wn2-card{background:var(--bg2);border:1px solid var(--bd);border-radius:22px;box-shadow:0 14px 34px rgba(60,40,20,.10),0 2px 6px rgba(60,40,20,.05)}
.wn2-demo{position:relative;width:min(280px,74%);aspect-ratio:5/6;max-height:100%}
.wn2-page .wn2-demo{opacity:0;transform:translate3d(0,14px,0) scale(.96);transition:opacity .45s ease,transform .6s cubic-bezier(.22,1,.36,1)}
.wn2-page.on .wn2-demo{opacity:1;transform:none}

/* ① 課前小劇場：兩個角色輪流說話 */
.wn2-skit{position:absolute;inset:0;padding:16px 14px;display:flex;flex-direction:column;gap:11px;overflow:hidden}
.wn2-skit .sc{height:40%;border-radius:14px;background:linear-gradient(180deg,#CFE6EE 0%,#EAF3E4 68%,#D9E7C8 100%);position:relative;overflow:hidden;flex:none}
[data-theme="dark"] .wn2-skit .sc{background:linear-gradient(180deg,#27404A 0%,#2D3B33 68%,#26332A 100%)}
.wn2-skit .sc>svg{position:absolute;inset:0;width:100%;height:100%}
.wn2-skit .sc b{position:absolute;bottom:2%;width:27%;display:block}
.wn2-skit .sc b svg{display:block;width:100%;height:auto}
.wn2-skit .sc>img.tsk-bg{position:absolute;inset:0;width:100%;height:100%}
.wn2-skit .sc b .tsa{width:100%;height:auto;aspect-ratio:340/420}
.wn2-skit .sc b.a{left:17%}
.wn2-skit .sc b.c{right:17%}
.wn2-skit .sc b.fb{bottom:-6px;width:44px;height:44px;border-radius:50%;background:#3A3A3C}
.wn2-skit .sc b.fb.c{background:#3E7FB8}
.wn2-skit .bb{max-width:82%;padding:9px 12px;border-radius:15px;font-family:var(--serif);font-size:15px;line-height:1.3;color:var(--tx);background:var(--bg3);opacity:0;transform:translate3d(0,8px,0) scale(.9);transform-origin:0 100%}
.wn2-skit .bb small{display:block;font-family:var(--zhuyin);font-size:9.5px;color:var(--tx2);letter-spacing:.06em;margin-bottom:2px}
.wn2-skit .bb.r{align-self:flex-end;background:var(--ac);color:#fff;transform-origin:100% 100%}
.wn2-skit .bb.r small{color:rgba(255,255,255,.8)}
.wn2-page.on .wn2-skit .bb{animation:wn2Bub 5.4s cubic-bezier(.22,1,.36,1) infinite}
.wn2-page.on .wn2-skit .bb.r{animation-name:wn2Bub2}
.wn2-page.on .wn2-skit .sc b.a{animation:wn2Nod 5.4s ease-in-out infinite}
.wn2-page.on .wn2-skit .sc b.c{animation:wn2Nod2 5.4s ease-in-out infinite}
.wn2-skit.wn2-chars{padding:12px 14px;gap:8px;justify-content:center}
.wn2-chars .fc{display:flex;justify-content:center;align-items:flex-end;gap:5%;margin-bottom:2px;flex:none}
.wn2-chars .fc img{width:25%;height:auto;aspect-ratio:1;border-radius:50%;object-fit:cover;border:3px solid #fff;box-shadow:0 3px 10px rgba(0,0,0,.14);background:var(--bg3)}
.wn2-chars .fc img.m{width:31%}
.wn2-page.on .wn2-chars .fc img{animation:wn2Nod 5.4s ease-in-out infinite}
.wn2-page.on .wn2-chars .fc img.m{animation-name:wn2Nod2}
@keyframes wn2Bub{0%,6%{opacity:0;transform:translate3d(0,8px,0) scale(.9)}14%,84%{opacity:1;transform:none}92%,100%{opacity:0;transform:translate3d(0,-4px,0) scale(.98)}}
@keyframes wn2Bub2{0%,34%{opacity:0;transform:translate3d(0,8px,0) scale(.9)}42%,84%{opacity:1;transform:none}92%,100%{opacity:0;transform:translate3d(0,-4px,0) scale(.98)}}
@keyframes wn2Nod{0%,6%,30%,100%{transform:none}12%,22%{transform:translate3d(0,-5px,0)}17%{transform:translate3d(0,-2px,0)}}
@keyframes wn2Nod2{0%,34%,58%,100%{transform:none}40%,50%{transform:translate3d(0,-5px,0)}45%{transform:translate3d(0,-2px,0)}}

/* ② 答對才算學過：三張單字卡輪流到最前面 */
.wn2-swp{position:absolute;inset:0}
.wn2-swp .wn2-card{position:absolute;inset:6% 9% 16%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px}
.wn2-swp .bk{transform:scale(.94) translate3d(0,10px,0);opacity:.7}
.wn2-swp .zy{font-family:var(--zhuyin);font-size:12px;color:var(--tx2);letter-spacing:.14em}
.wn2-swp .hz{font-family:var(--serif);font-size:46px;line-height:1.1;color:var(--tx)}
.wn2-swp .st{position:absolute;top:14px;left:14px;padding:4px 10px;border:2.5px solid var(--ok,#2E8B57);border-radius:10px;color:var(--ok,#2E8B57);font-weight:700;font-size:15px;transform:rotate(-12deg);opacity:0}
.wn2-swp .hint{position:absolute;left:9%;right:9%;bottom:3%;display:flex;justify-content:space-between;font-size:12px;color:var(--tx2)}
.wn2-page.on .wn2-swp .fr{animation:wn2Swp 3.6s cubic-bezier(.4,0,.2,1) infinite}
.wn2-page.on .wn2-swp .st{animation:wn2SwpSt 3.6s ease infinite}
.wn2-page.on .wn2-swp .bk{animation:wn2SwpBk 3.6s ease infinite}
@keyframes wn2Swp{0%,22%{transform:none;opacity:1}48%{transform:translate3d(28%,0,0) rotate(7deg);opacity:1}64%{transform:translate3d(130%,-4%,0) rotate(18deg);opacity:0}65%,80%{transform:translate3d(0,10px,0) scale(.94);opacity:0}100%{transform:none;opacity:1}}
@keyframes wn2SwpSt{0%,26%{opacity:0}44%,60%{opacity:1}64%,100%{opacity:0}}
@keyframes wn2SwpBk{0%,55%{transform:scale(.94) translate3d(0,10px,0);opacity:.7}70%,92%{transform:none;opacity:1}100%{transform:scale(.94) translate3d(0,10px,0);opacity:.7}}
.wn2-bear{position:absolute;inset:0;overflow:hidden;border-radius:inherit}
.wn2-bear img{position:absolute;display:block;max-width:none}
.wn2-bear .bg{inset:0;width:100%;height:100%;object-fit:cover}
.wn2-bear .ic{left:9%;top:9%;width:30%;height:auto;aspect-ratio:1/1;border-radius:22%;box-shadow:0 6px 16px rgba(0,0,0,.18)}
.wn2-bear .b{left:50%;bottom:5%;width:46%;height:auto;margin-left:-23%;transform-origin:50% 100%}
.wn2-page.on .wn2-bear .b{animation:wn2Nod 5.4s ease-in-out infinite}
.wn2-deck{position:absolute;inset:0}
.wn2-deck .wn2-card{position:absolute;inset:6% 9%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px}
.wn2-deck .zy{font-family:var(--zhuyin);font-size:12px;color:var(--tx2);letter-spacing:.14em}
.wn2-deck .hz{font-family:var(--serif);font-size:46px;line-height:1.1;color:var(--tx)}
.wn2-deck .mk{margin-top:10px;width:34px;height:34px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:var(--bg3);color:var(--tx3)}
.wn2-deck .mk svg{width:18px;height:18px}
.wn2-deck .ok .mk{background:var(--ok);color:#fff}
.wn2-deck .wn2-card:nth-child(1){transform:translate3d(0,0,0);z-index:3}
.wn2-deck .wn2-card:nth-child(2){transform:translate3d(0,-10px,0) scale(.94);z-index:2}
.wn2-deck .wn2-card:nth-child(3){transform:translate3d(0,-20px,0) scale(.88);z-index:1}
.wn2-page.on .wn2-deck .wn2-card{animation:wn2Deck 6.6s cubic-bezier(.45,0,.2,1) infinite}
.wn2-page.on .wn2-deck .wn2-card:nth-child(2){animation-delay:-4.4s}
.wn2-page.on .wn2-deck .wn2-card:nth-child(3){animation-delay:-2.2s}
.wn2-page.on .wn2-deck .ok .mk{animation:wn2Pop 6.6s cubic-bezier(.3,1.5,.6,1) infinite;animation-delay:inherit}
@keyframes wn2Deck{
  0%,24%{transform:translate3d(0,0,0) rotate(0) scale(1);z-index:3}
  31%{transform:translate3d(36%,1%,0) rotate(8deg) scale(.98);z-index:3}
  33.4%{transform:translate3d(36%,1%,0) rotate(8deg) scale(.96);z-index:1}
  41%,57%{transform:translate3d(0,-20px,0) rotate(0) scale(.88);z-index:1}
  66.6%{transform:translate3d(0,-10px,0) rotate(0) scale(.94);z-index:2}
  90%{transform:translate3d(0,-10px,0) rotate(0) scale(.94);z-index:2}
  100%{transform:translate3d(0,0,0) rotate(0) scale(1);z-index:3}
}
@keyframes wn2Pop{0%,3%{transform:scale(.4)}9%,100%{transform:scale(1)}}

/* ③ 重設進度：圓環退回 0 */
.wn2-reset{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px}
.wn2-ring{position:relative;width:62%;aspect-ratio:1}
.wn2-ring svg{width:100%;height:100%;transform:rotate(-90deg)}
.wn2-ring circle{fill:none;stroke-width:9;stroke-linecap:round}
.wn2-ring .bg{stroke:var(--bg3)}
.wn2-ring .fg{stroke:var(--ac);stroke-dasharray:264;stroke-dashoffset:74}
.wn2-ring .n{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:36px;font-weight:800;color:var(--tx);font-variant-numeric:tabular-nums}
.wn2-ring .n.z{opacity:0}
.wn2-reset .keep{display:flex;gap:8px;flex-wrap:wrap;justify-content:center;padding:0 14px}
.wn2-reset .keep span{display:flex;align-items:center;gap:5px;padding:6px 11px;border-radius:999px;background:var(--bg3);color:var(--tx2);font-size:11.5px;font-weight:700}
.wn2-reset .keep svg{width:13px;height:13px;color:var(--ok)}
.wn2-page.on .wn2-ring .fg{animation:wn2Ring 5s cubic-bezier(.5,0,.2,1) infinite}
.wn2-page.on .wn2-ring .n.a{animation:wn2NumA 5s ease infinite}
.wn2-page.on .wn2-ring .n.z{animation:wn2NumZ 5s ease infinite}
@keyframes wn2Ring{0%,28%{stroke-dashoffset:74}52%,86%{stroke-dashoffset:264}100%{stroke-dashoffset:74}}
@keyframes wn2NumA{0%,34%{opacity:1;transform:none}44%,90%{opacity:0;transform:translate3d(0,-8px,0)}100%{opacity:1;transform:none}}
@keyframes wn2NumZ{0%,38%{opacity:0;transform:translate3d(0,8px,0)}50%,86%{opacity:1;transform:none}96%,100%{opacity:0;transform:translate3d(0,8px,0)}}

/* 通用：喇叭＋聲波（修正公告用）*/
.wn2-snd{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:var(--ac)}
.wn2-snd svg{width:46%;max-width:150px;height:auto;overflow:visible}
.wn2-snd .w{opacity:.18}
.wn2-snd .ok{position:absolute;right:16%;bottom:18%;width:38px;height:38px;border-radius:50%;background:var(--ok,#2e9e6b);color:#fff;display:flex;align-items:center;justify-content:center;transform:scale(0)}
.wn2-snd .ok svg{width:20px;max-width:none}
.wn2-page.on .wn2-snd .w1{animation:wn2Wave 3.2s ease-in-out infinite}
.wn2-page.on .wn2-snd .w2{animation:wn2Wave 3.2s ease-in-out .22s infinite}
.wn2-page.on .wn2-snd .w3{animation:wn2Wave 3.2s ease-in-out .44s infinite}
.wn2-page.on .wn2-snd .ok{animation:wn2Pop 3.2s cubic-bezier(.3,1.5,.6,1) infinite}
@keyframes wn2Wave{0%,10%{opacity:.18}28%,60%{opacity:1}86%,100%{opacity:.18}}
@keyframes wn2Pop{0%,34%{transform:scale(0)}48%,90%{transform:scale(1)}100%{transform:scale(0)}}

.wn2-b{white-space:pre-line}
/* 有新版本(native-ui.js 叫 WhatsNew.open):圖示彈進來、版本徽章跳出、熊浮動、星星閃、標籤依序冒出 */
.wn2-ig{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;color:var(--ac)}
.wn2-ig .g{width:42%;max-width:120px;aspect-ratio:1;border-radius:30%;background:var(--ac);color:#fff;display:flex;align-items:center;justify-content:center;box-shadow:0 14px 26px -10px var(--ac)}
.wn2-ig .g svg{width:58%;height:58%}
.wn2-ig b{font-size:17px;font-weight:800;color:var(--tx);letter-spacing:.01em}
.wn2-ig .sp{position:absolute;width:18px;height:18px;color:var(--ac);opacity:.55}
.wn2-ig .sp svg{width:100%;height:100%}
.wn2-ig .s1{left:16%;top:18%}.wn2-ig .s2{right:15%;bottom:20%;width:13px;height:13px}
.wn2-demo{container-type:size}
.wn2-up{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:0 14px}
.wn2-up .rw{display:flex;align-items:flex-end;justify-content:center;gap:24px}
.wn2-up .bx{flex:none;position:relative;height:min(36cqw,42cqh);aspect-ratio:1}
.wn2-up .bx img{width:100%;height:100%;border-radius:23%;box-shadow:0 10px 24px rgba(60,40,20,.22);display:block}
.wn2-up .bx b{position:absolute;right:-16px;top:-10px;padding:3px 10px;border-radius:99px;background:#E5484D;color:#fff;font-size:13px;font-weight:800;box-shadow:0 0 0 3px var(--bg2);transform:scale(0)}
.wn2-up .br{flex:none;height:min(48cqw,56cqh);width:auto;opacity:0}
.wn2-up .sp{position:absolute;width:16px;height:16px;color:#F2B36B;opacity:0}.wn2-up .sp svg{width:100%;height:100%;display:block}
.wn2-up .s1{left:10%;top:14%}.wn2-up .s2{right:9%;top:40%;width:12px;height:12px}.wn2-up .s3{left:16%;top:52%;width:11px;height:11px}
.wn2-up .cp{display:flex;flex-wrap:wrap;justify-content:center;gap:6px}
.wn2-up .cp span{padding:5px 11px;border-radius:999px;background:var(--bg3,var(--line));color:var(--tx2);font-size:12.5px;font-weight:700;opacity:0}
.wn2-page.on .wn2-up .bx{animation:wn2UIn .6s cubic-bezier(.3,1.5,.6,1) .1s both}
.wn2-page.on .wn2-up .bx b{animation:wn2UIn .5s cubic-bezier(.3,1.8,.6,1) .55s both,wn2UPulse 2.4s ease-in-out 1.6s infinite}
.wn2-page.on .wn2-up .br{animation:wn2UHop .7s cubic-bezier(.3,1.4,.6,1) .35s both,wn2UBob 3.2s ease-in-out 1.3s infinite}
.wn2-page.on .wn2-up .sp{animation:wn2USpk 3.2s ease-in-out .8s infinite}.wn2-page.on .wn2-up .s2{animation-delay:1.3s}.wn2-page.on .wn2-up .s3{animation-delay:1.8s}
.wn2-page.on .wn2-up .cp span{animation:wn2UChip .5s cubic-bezier(.3,1.4,.6,1) .75s both}.wn2-page.on .wn2-up .cp span:nth-child(2){animation-delay:.9s}.wn2-page.on .wn2-up .cp span:nth-child(3){animation-delay:1.05s}
@keyframes wn2UIn{0%{transform:scale(0)}100%{transform:scale(1)}}
@keyframes wn2UPulse{0%,100%{transform:scale(1)}50%{transform:scale(1.12)}}
@keyframes wn2UHop{0%{opacity:0;transform:translate3d(0,24px,0)}60%{opacity:1;transform:translate3d(0,-8px,0)}100%{opacity:1;transform:none}}
@keyframes wn2UBob{0%,100%{transform:none}50%{transform:translate3d(0,-6px,0)}}
@keyframes wn2USpk{0%,100%{opacity:0;transform:scale(.3) rotate(0)}30%{opacity:1;transform:scale(1.15) rotate(20deg)}60%{opacity:.9;transform:scale(1) rotate(0)}85%{opacity:0;transform:scale(.6)}}
@keyframes wn2UChip{0%{opacity:0;transform:translate3d(0,10px,0) scale(.9)}100%{opacity:1;transform:none}}
@container (max-height:250px){.wn2-up .cp{display:none}.wn2-up .bx{height:min(36cqw,60cqh)}.wn2-up .br{height:min(48cqw,80cqh)}}
@media(prefers-reduced-motion:reduce){.wn2-up .bx b{transform:none}.wn2-up .br,.wn2-up .cp span{opacity:1}}
.wn2-wr{display:flex;gap:14px;justify-content:center;align-items:center;height:100%}
.wn2-wr .g{position:relative;width:min(34cqw,120px);aspect-ratio:1;border:2px solid var(--bd,#ddd);border-radius:14px;background:var(--bg,#fff);
  background-image:linear-gradient(var(--bd,#ddd),var(--bd,#ddd)),linear-gradient(var(--bd,#ddd),var(--bd,#ddd));background-size:100% 1px,1px 100%;background-position:center;background-repeat:no-repeat;color:var(--tx,#222)}
.wn2-wr .g svg{position:absolute;inset:10%;width:80%;height:80%}
.wn2-wr .s{stroke-dasharray:1;stroke-dashoffset:1;animation:wn2WrS 3.6s infinite}
.wn2-wr .s2{animation-name:wn2WrS2}.wn2-wr .s3{animation-name:wn2WrS3}
@keyframes wn2WrS{0%{stroke-dashoffset:1}12%,88%{stroke-dashoffset:0}100%{stroke-dashoffset:0;opacity:0}}
@keyframes wn2WrS2{0%,14%{stroke-dashoffset:1}30%,88%{stroke-dashoffset:0}100%{stroke-dashoffset:0;opacity:0}}
@keyframes wn2WrS3{0%,32%{stroke-dashoffset:1}46%,88%{stroke-dashoffset:0}100%{stroke-dashoffset:0;opacity:0}}
.wn2-wr .ok{border-color:var(--ok,#2e7d5b);display:flex;align-items:center;justify-content:center;animation:wn2WrOk 3.6s infinite}
.wn2-wr .ok span{font-family:"BiauKai","TW-Kai","Kaiti TC","PingFang TC","Noto Sans TC",sans-serif;font-size:min(24cqw,84px);line-height:1}
.wn2-wr .ok i{position:absolute;right:-8px;top:-8px;width:28px;height:28px;border-radius:50%;background:var(--ok,#2e7d5b);color:#fff;display:flex;align-items:center;justify-content:center}
.wn2-wr .ok i svg{width:17px;height:17px}
@keyframes wn2WrOk{0%,48%{opacity:0;transform:scale(.9)}56%,92%{opacity:1;transform:none}100%{opacity:0}}
@media(prefers-reduced-motion:reduce){.wn2-wr .s{stroke-dashoffset:0}.wn2-wr .ok{opacity:1}}
.wn2-later{display:block;width:100%;margin:8px auto 0;padding:10px 12px;border:0;background:none;font:inherit;font-size:14px;color:var(--tx2);text-align:center;cursor:pointer}
.wn2-later:active{opacity:.5}
.wn2-log{display:block;margin:10px auto 0;padding:6px 12px;font-size:13px;color:var(--tx2);text-align:center;text-decoration:none}
.wn2-log:active{opacity:.5}
@media(prefers-reduced-motion:reduce){
  .wn2-snd .w{opacity:1}.wn2-snd .ok{transform:none}
  .wn2-sheet,.wn2-track,.wn2-page .wn2-demo,.wn2-page .wn2-h,.wn2-page .wn2-b{transition-duration:.01s}
  .wn2 *{animation:none!important}
  .wn2-skit .bb{opacity:1;transform:none}
}
@media(max-height:620px){.wn2-txt{min-height:112px}.wn2-h{font-size:19px}.wn2-b{font-size:13px;line-height:1.65}.wn2-btn{height:50px}}
`;
  function css() {
    if (document.getElementById("wn2-css")) return;
    const s = document.createElement("style"); s.id = "wn2-css"; s.textContent = CSS; document.head.appendChild(s);
  }

  const IC = {
    spark: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2l1.9 6.3a2 2 0 0 0 1.3 1.3L21.5 12l-6.3 2.4a2 2 0 0 0-1.3 1.3L12 22l-1.9-6.3a2 2 0 0 0-1.3-1.3L2.5 12l6.3-2.4a2 2 0 0 0 1.3-1.3z"/></svg>',
    x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    dash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M7 12h10"/></svg>',
  };
  const KEEP = {
    ja: ["連続日数", "My単語帳"], en: ["Streak", "My words"], ko: ["연속 일수", "내 단어장"], vi: ["Chuỗi ngày", "Sổ từ"], id: ["Streak", "Kata saya"],
  };
  const DEMO = {
    ig: (p) => `<div class="wn2-demo wn2-card"><div class="wn2-ig"><span class="g">${(window.IGFollow && IGFollow.icon) || ""}</span><b>@${esc((p && p.h) || "")}</b><i class="sp s1">${IC.spark}</i><i class="sp s2">${IC.spark}</i></div></div>`,
    update: (p) => `<div class="wn2-demo wn2-card"><div class="wn2-up"><i class="sp s1">${IC.spark}</i><i class="sp s2">${IC.spark}</i><i class="sp s3">${IC.spark}</i><div class="rw"><div class="bx"><img src="images/v2/icon-180.png" alt="">${p && p.ver ? `<b>${esc(p.ver)}</b>` : ""}</div><img class="br" src="images/v2/e3-update.webp" alt=""></div><div class="cp">${((p && p.chips) || []).slice(0, 3).map((c) => `<span>${esc(c)}</span>`).join("")}</div></div></div>`,
    chars: () => `<div class="wn2-demo wn2-card"><div class="wn2-skit wn2-chars">
        <div class="fc"><img src="images/chars/yijun.jpg" alt=""><img class="m" src="images/chars/yutong-shy.jpg" alt=""><img src="images/chars/azhe.jpg" alt=""></div>
        <div class="bb"><small>ㄓㄡ ㄇㄛˋ ㄧㄡˇ ㄎㄨㄥˋ ˙ㄇㄚ</small>週末有空嗎？</div>
        <div class="bb r"><small>ㄧㄡˇ ㄚ</small>有啊！</div>
      </div></div>`,
    sound: () => `<div class="wn2-demo wn2-card"><div class="wn2-snd"><svg viewBox="0 0 64 48" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 18h8l12-10v32L14 30H6z" fill="currentColor" stroke="none"/><path class="w w1" d="M34 17a10 10 0 0 1 0 14"/><path class="w w2" d="M41 11a19 19 0 0 1 0 26"/><path class="w w3" d="M48 5a28 28 0 0 1 0 38"/></svg><span class="ok"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span></div></div>`,
    skit: () => {   // 角色和場景用小劇場本來的圖（skit-art.js）；還沒載到就用兩個圓代替
      const A = window.TWSkitArt, art = !!(A && A.who && A.scene);
      return `<div class="wn2-demo wn2-card"><div class="wn2-skit">
        <div class="sc">${art ? A.scene("park") : ""}<b class="a${art ? "" : " fb"}">${art ? A.who("b") : ""}</b><b class="c${art ? "" : " fb"}">${art ? A.who("q") : ""}</b></div>
        <div class="bb"><small>ㄋㄧˇ ㄏㄠˇ</small>你好！</div>
        <div class="bb r"><small>ㄨㄛˇ ㄕˋ ㄒㄧㄠˇ ㄌㄢˊ</small>我是小藍。</div>
      </div></div>`; },
    swipe: () => { const t = (k, d) => { try { return twT(k) || d; } catch (e) { return d; } };
      return `<div class="wn2-demo"><div class="wn2-swp">
        <div class="wn2-card bk"><span class="zy">ㄆㄥˊ ˙ㄧㄡ</span><span class="hz">朋友</span></div>
        <div class="wn2-card fr"><span class="zy">ㄒㄧㄝˋ ˙ㄒㄧㄝ</span><span class="hz">謝謝</span><span class="st">${esc(t("srsG1", "OK"))}</span></div>
        <div class="hint"><span>← ${esc(t("srsG3", ""))}</span><span>${esc(t("srsG1", ""))} →</span></div>
      </div></div>`; },
    bear: () => `<div class="wn2-demo wn2-card"><div class="wn2-bear">
        <img class="bg" src="images/v2/bg-park.webp" alt="">
        <img class="ic" src="images/v2/icon-180.png" alt="">
        <img class="b" src="images/v2/e1-stand-smile.webp" alt="">
      </div></div>`,
    write: () => `<div class="wn2-demo wn2-card"><div class="wn2-wr">
        <div class="g"><svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path class="s s1" pathLength="1" d="M18 40h64"/><path class="s s2" pathLength="1" d="M50 14c0 30-8 56-34 74"/><path class="s s3" pathLength="1" d="M52 46c8 18 18 30 32 40"/></svg></div>
        <div class="g ok"><span>大</span><i>${IC.check}</i></div>
      </div></div>`,
    deck: () => `<div class="wn2-demo"><div class="wn2-deck">
        <div class="wn2-card ok"><span class="zy">ㄒㄧㄝˋ ˙ㄒㄧㄝ</span><span class="hz">謝謝</span><span class="mk">${IC.check}</span></div>
        <div class="wn2-card"><span class="zy">ㄆㄥˊ ˙ㄧㄡ</span><span class="hz">朋友</span><span class="mk">${IC.dash}</span></div>
        <div class="wn2-card ok"><span class="zy">ㄒㄩㄝˊ ㄒㄧㄠˋ</span><span class="hz">學校</span><span class="mk">${IC.check}</span></div>
      </div></div>`,
    reset: () => { const k = KEEP[L()] || KEEP.en; return `<div class="wn2-demo wn2-card"><div class="wn2-reset">
        <div class="wn2-ring"><svg viewBox="0 0 100 100"><circle class="bg" cx="50" cy="50" r="42"/><circle class="fg" cx="50" cy="50" r="42"/></svg><span class="n a">128</span><span class="n z">0</span></div>
        <div class="keep"><span>${IC.check}${esc(k[0])}</span><span>${IC.check}${esc(k[1])}</span></div>
      </div></div>`; },
  };

  // ───────── 開／關 ─────────
  let el = null, idx = 0, total = 0, cur = null;
  function show(force) { return openNews(force ? latest() : pending()); }
  // 自訂的一則(有新版本提醒用):不算「看過公告」;title＝上方標題、done＝按鈕字、later＝下面改成「晚點再說」、onDone/onClose(how) how＝done/later/close
  function open(n) { return openNews(Object.assign({}, n, { custom: true })); }
  function isOpen() { return !!el; }
  function openNews(n) {
    if (!n || el) return false;
    cur = n;
    css();
    const lang = L(), ui = UI[lang] || UI.en;
    total = n.pages.length; idx = 0;
    el = document.createElement("div");
    el.className = "wn2"; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-label", ui.title);
    el.innerHTML = `<div class="wn2-sheet">
      <div class="wn2-top">${esc(n.title || (n.kind === "fix" ? (ui.upd || ui.title) : ui.title))}${IC.spark}<button class="wn2-x" type="button" aria-label="${esc(ui.close)}">${IC.x}</button></div>
      <div class="wn2-view"><div class="wn2-track">${n.pages.map((p, i) => { const c = p[lang] || p.en || p.ja; return `<section class="wn2-page${i === 0 ? "" : ""}" data-i="${i}">
          <div class="wn2-stage">${(DEMO[p.demo] || (() => ""))(p)}</div>
          <div class="wn2-txt"><div class="wn2-h">${esc(c[0])}</div><div class="wn2-b">${esc(c[1] + ((p.web && !window.ReactNativeWebView) ? (p.web[lang] || p.web.en || "") : ""))}</div></div>
        </section>`; }).join("")}</div></div>
      <div class="wn2-dots">${n.pages.map(() => "<i></i>").join("")}</div>
      <div class="wn2-foot"><button class="wn2-btn" type="button"><span></span></button>${n.later ? `<button class="wn2-later" type="button">${esc(n.later)}</button>` : `<a class="wn2-log" href="changelog.html">${esc(({"ja":"更新履歴","en":"Changelog","ko":"업데이트 내역","vi":"Nhật ký cập nhật","id":"Riwayat pembaruan"})[lang] || "更新履歴")} ›</a>`}</div>
    </div>`;
    document.body.appendChild(el);
    el.querySelector(".wn2-x").addEventListener("click", () => close());
    el.querySelector(".wn2-btn").addEventListener("click", () => { if (idx < total - 1) { go(idx + 1); return; } const c = cur; close("done"); if (c && c.custom && c.onDone) { try { c.onDone(); } catch (e) {} } else if (c && c.go && c.go.run) setTimeout(c.go.run, 380); });
    const lt = el.querySelector(".wn2-later"); if (lt) lt.addEventListener("click", () => close("later"));
    el.addEventListener("click", (e) => { if (e.target === el) close(); });
    swipe(el.querySelector(".wn2-view"), el.querySelector(".wn2-track"));
    document.addEventListener("keydown", onKey);
    paint(true);
    // 三頁的文字區取最高的那頁，換頁時上半的示意位置才不會上下跳
    try { let mx = 0; const tx = el.querySelectorAll(".wn2-txt"); tx.forEach((t) => { mx = Math.max(mx, t.offsetHeight); }); tx.forEach((t) => { t.style.minHeight = mx + "px"; }); } catch (e) {}
    // 兩格之後才加 .in，轉場才會跑
    requestAnimationFrame(() => requestAnimationFrame(() => { if (el) el.classList.add("in"); }));
    return true;
  }
  function onKey(e) { if (!el) return; if (e.key === "Escape") close(); else if (e.key === "ArrowRight") go(idx + 1); else if (e.key === "ArrowLeft") go(idx - 1); }
  function paint(first) {
    if (!el) return;
    const ui = UI[L()] || UI.en;
    el.querySelector(".wn2-track").style.transform = `translate3d(${-idx * 100}%,0,0)`;
    el.querySelectorAll(".wn2-page").forEach((p, i) => p.classList.toggle("on", i === idx));
    el.querySelectorAll(".wn2-dots i").forEach((d, i) => d.classList.toggle("on", i === idx));
    const btn = el.querySelector(".wn2-btn"), sp = btn.firstElementChild, label = idx < total - 1 ? ui.next : (cur && (cur.done || (cur.go && (cur.go[L()] || cur.go.en)))) || ui.done;
    if (first || sp.textContent === label) { sp.textContent = label; return; }
    btn.classList.add("sw");
    setTimeout(() => { if (!el) return; sp.textContent = label; btn.classList.remove("sw"); }, 150);
  }
  function go(i) { if (!el) return; i = Math.max(0, Math.min(total - 1, i)); if (i === idx) { paint(); return; } idx = i; paint(); }
  function close(how) {
    if (!el) return;
    const c = cur;
    if (c && c.custom) { try { if (c.onClose) c.onClose(typeof how === "string" ? how : "close"); } catch (e) {} } else markSeen();
    const dead = el; el = null;
    document.removeEventListener("keydown", onKey);
    dead.classList.remove("in"); dead.classList.add("out");
    setTimeout(() => { try { dead.remove(); } catch (e) {} }, 400);
  }
  // 跟著手指左右滑；放開時看距離和速度決定換不換頁，頭尾有阻尼
  function swipe(view, track) {
    let x0 = 0, y0 = 0, dx = 0, t0 = 0, on = false, lock = "";
    const W = () => view.clientWidth || 1;
    view.addEventListener("pointerdown", (e) => { if (e.pointerType === "mouse" && e.button !== 0) return; on = true; lock = ""; x0 = e.clientX; y0 = e.clientY; dx = 0; t0 = Date.now(); });
    view.addEventListener("pointermove", (e) => {
      if (!on) return;
      const mx = e.clientX - x0, my = e.clientY - y0;
      if (!lock) { if (Math.abs(mx) < 6 && Math.abs(my) < 6) return; lock = Math.abs(mx) > Math.abs(my) ? "x" : "y"; if (lock === "x") { track.classList.add("drag"); try { view.setPointerCapture(e.pointerId); } catch (_) {} } }
      if (lock !== "x") return;
      dx = mx;
      if ((idx === 0 && dx > 0) || (idx === total - 1 && dx < 0)) dx *= 0.3;
      track.style.transform = `translate3d(calc(${-idx * 100}% + ${dx}px),0,0)`;
    });
    const end = () => {
      if (!on) return; on = false;
      if (lock !== "x") return;
      track.classList.remove("drag");
      const v = Math.abs(dx) / Math.max(1, Date.now() - t0), far = Math.abs(dx) > W() * 0.22 || v > 0.45;
      go(far ? idx + (dx < 0 ? 1 : -1) : idx);
    };
    view.addEventListener("pointerup", end); view.addEventListener("pointercancel", end);
  }

  // 首頁畫好之後叫一次：有沒看過的介紹、畫面上又沒有別的視窗，就滑上來
  let timer = 0;
  function busy() {
    const sel = ".ob2,#pwBg,#tzTip,#wsBg,#personaBg,#rstBg,.tw-skit,.tour-box,.modal-bg,.quiz-bg,.wb-bg,.tour-bg,.aic-bg";
    for (const x of document.querySelectorAll(sel)) { const cs = getComputedStyle(x); if (cs.display !== "none" && cs.visibility !== "hidden" && x.offsetParent !== null && parseFloat(cs.opacity || "1") > 0.05) return true; }
    return false;
  }
  function maybeShow() {
    if (el || timer || !pending()) return;
    timer = setTimeout(() => { timer = 0; if (!busy()) show(); }, 900);
  }

  /** 首頁原本插小卡的位置：現在不畫卡片，只負責觸發整頁介紹。 */
  function card() { try { maybeShow(); } catch (e) {} return ""; }
  function dismiss() { const c = cur && cur.custom; close(); if (!c) markSeen(); }

  return { card, dismiss, pending, show, close, open, isOpen, busy };
})();
if (typeof window !== "undefined") window.WhatsNew = WhatsNew;   // const 不會自己掛到 window
