/* 角色聊天(2026-12-19,照 StayKR 的做法,先 3 位):顯示用的字都在這裡。
 * 人設、說話方式與難度在後端(staytw-api/worker.js 的 CHAT_CHARS),前端只送角色代號與任務代號。
 * 圖:images/chars/<代號>-bg.webp(直式全螢幕背景)、images/chars/<代號>.jpg(圓形頭像)。
 *     還沒放圖或載入失敗時,頭像顯示名字第一個字的色塊、背景顯示角色的代表色,功能不受影響。
 * voice / tone 是 /api/tts 的代號(f=曉臻、f2=曉雨、m=雲哲;tone=std/casual/lively)。 */
(function () {
  var CH_CHARS = {
    yijun: { n: "怡君", zy: "ㄧˊ ㄐㄩㄣ", py: "Yíjūn", voice: "yijun", tone: "std", c: "#E9A6A0",
      tx: {
        ja: { nm: "怡君", d: "24歳・ドリンクスタンドの店員", one: "やさしくて丁寧。ゆっくり話して、大事な言葉をくり返してくれる", tag: "初心者向け",
          scene: "午後3時、路地のドリンクスタンド。カウンターの向こうで怡君がカップを並べています。あなたに気づいて、にっこり笑いました。",
          mis: [{ t: "ドリンクを注文する", g: ["あいさつする", "ドリンクを1杯注文する", "お礼かさよならを言う"] },
            { t: "おすすめを聞く", g: ["おすすめを聞く", "好きな味を伝える", "注文を決める（甘さ・氷も）"] },
            { t: "自分のことを話す", g: ["出身を言う", "中国語を学ぶ理由を言う", "彼女に質問を1つする"] }] },
        en: { nm: "Yijun", d: "24 · Bubble tea shop clerk", one: "Gentle and patient. Speaks slowly and repeats the key words", tag: "Great for beginners",
          scene: "Three in the afternoon at a little bubble tea shop down the lane. Yijun is lining up cups behind the counter. She notices you and smiles.",
          mis: [{ t: "Order a drink", g: ["Say hello", "Order a drink", "Say thanks or goodbye"] },
            { t: "Ask for a recommendation", g: ["Ask what she recommends", "Say what flavours you like", "Decide your order (sweetness and ice too)"] },
            { t: "Talk about yourself", g: ["Say where you're from", "Say why you're learning Chinese", "Ask her a question"] }] },
        ko: { nm: "이쥔", d: "24세 · 음료 가게 직원", one: "다정하고 친절해요. 천천히 말하고 중요한 말은 다시 말해 줘요", tag: "초보자 추천",
          scene: "오후 3시, 골목의 작은 음료 가게. 카운터 뒤에서 이쥔이 컵을 정리하고 있어요. 당신을 보고 환하게 웃습니다.",
          mis: [{ t: "음료 주문하기", g: ["인사하기", "음료 한 잔 주문하기", "고맙다고 하거나 작별 인사하기"] },
            { t: "추천 받기", g: ["추천 메뉴 물어보기", "좋아하는 맛 말하기", "주문 정하기 (당도・얼음도)"] },
            { t: "내 이야기 하기", g: ["어디에서 왔는지 말하기", "중국어를 배우는 이유 말하기", "그녀에게 질문 하나 하기"] }] },
        vi: { nm: "Yijun", d: "24 tuổi · Nhân viên quán trà sữa", one: "Dịu dàng, kiên nhẫn. Nói chậm và nhắc lại từ quan trọng", tag: "Hợp với người mới",
          scene: "Ba giờ chiều, quán trà sữa nhỏ trong hẻm. Yijun đang xếp ly sau quầy. Thấy bạn, cô ấy mỉm cười.",
          mis: [{ t: "Gọi một ly nước", g: ["Chào hỏi", "Gọi một ly nước", "Nói cảm ơn hoặc tạm biệt"] },
            { t: "Nhờ gợi ý", g: ["Hỏi cô ấy gợi ý món gì", "Nói vị bạn thích", "Chọn món (cả độ ngọt và đá)"] },
            { t: "Kể về bản thân", g: ["Nói bạn đến từ đâu", "Nói vì sao bạn học tiếng Trung", "Hỏi cô ấy một câu"] }] },
        id: { nm: "Yijun", d: "24 tahun · Pegawai toko boba", one: "Lembut dan sabar. Bicara pelan dan mengulang kata penting", tag: "Cocok untuk pemula",
          scene: "Jam tiga sore di toko boba kecil di gang. Yijun sedang menata gelas di balik konter. Dia melihatmu dan tersenyum.",
          mis: [{ t: "Pesan minuman", g: ["Menyapa", "Memesan satu minuman", "Bilang terima kasih atau pamit"] },
            { t: "Minta rekomendasi", g: ["Tanya rekomendasinya", "Bilang rasa yang kamu suka", "Tentukan pesanan (termasuk gula dan es)"] },
            { t: "Cerita tentang dirimu", g: ["Bilang kamu dari mana", "Bilang kenapa belajar bahasa Mandarin", "Ajukan satu pertanyaan kepadanya"] }] },
      } },
    yutong: { n: "語彤", zy: "ㄩˇ ㄊㄨㄥˊ", py: "Yǔtóng", voice: "yutong", tone: "std", c: "#9CC3E6",
      tx: {
        ja: { nm: "語彤", d: "21歳・大学生", one: "元気で好奇心いっぱい。台湾の若者のふだんの話し方", tag: "日常会話",
          scene: "授業が終わって、キャンパスは人でいっぱい。図書館の前で、同じ授業の語彤が手を振りながら近づいてきました。",
          mis: [{ t: "新しい友達と知り合う", g: ["自己紹介する", "専攻を聞く", "自分の趣味を1つ言う"] },
            { t: "週末の約束をする", g: ["週末何をするか聞く", "一緒に出かけようと誘う", "時間を決める"] },
            { t: "最近ハマっているもの", g: ["最近見ているドラマや聴いている曲を言う", "彼女の好きなものを聞く", "彼女の話にリアクションする"] }] },
        en: { nm: "Yutong", d: "21 · University student", one: "Lively and curious. Talks the way young people in Taiwan really do", tag: "Everyday chat",
          scene: "Class just ended and the campus is buzzing. In front of the library, Yutong from your class waves and walks over.",
          mis: [{ t: "Make a new friend", g: ["Introduce yourself", "Ask what she studies", "Share one of your hobbies"] },
            { t: "Plan the weekend", g: ["Ask what she does on weekends", "Suggest going somewhere together", "Agree on a time"] },
            { t: "What you're into lately", g: ["Mention a show or song you're into", "Ask what she likes", "React to what she says"] }] },
        ko: { nm: "위퉁", d: "21세 · 대학생", one: "밝고 호기심이 많아요. 대만 젊은 사람들이 평소에 쓰는 말투", tag: "일상 대화",
          scene: "수업이 끝나고 캠퍼스가 북적입니다. 도서관 앞에서 같은 수업을 듣는 위퉁이 손을 흔들며 다가옵니다.",
          mis: [{ t: "새 친구 사귀기", g: ["자기소개하기", "전공 물어보기", "내 취미 하나 말하기"] },
            { t: "주말 약속 잡기", g: ["주말에 뭐 하는지 물어보기", "같이 가자고 제안하기", "시간 정하기"] },
            { t: "요즘 빠진 것", g: ["요즘 보는 드라마나 듣는 노래 말하기", "그녀가 좋아하는 것 물어보기", "그녀의 말에 반응하기"] }] },
        vi: { nm: "Yutong", d: "21 tuổi · Sinh viên đại học", one: "Năng động, tò mò. Nói chuyện như giới trẻ Đài Loan thường ngày", tag: "Trò chuyện hằng ngày",
          scene: "Vừa tan học, sân trường đông người. Trước thư viện, Yutong học cùng lớp vẫy tay rồi bước lại gần.",
          mis: [{ t: "Làm quen bạn mới", g: ["Giới thiệu bản thân", "Hỏi cô ấy học ngành gì", "Kể một sở thích của bạn"] },
            { t: "Hẹn cuối tuần", g: ["Hỏi cuối tuần cô ấy làm gì", "Rủ cùng đi đâu đó", "Chốt thời gian"] },
            { t: "Dạo này mê gì", g: ["Kể phim hoặc bài hát bạn đang mê", "Hỏi cô ấy thích gì", "Đáp lại điều cô ấy nói"] }] },
        id: { nm: "Yutong", d: "21 tahun · Mahasiswi", one: "Ceria dan penasaran. Bicara seperti anak muda Taiwan sehari-hari", tag: "Obrolan sehari-hari",
          scene: "Kuliah baru selesai dan kampus ramai. Di depan perpustakaan, Yutong, teman sekelasmu, melambaikan tangan dan menghampirimu.",
          mis: [{ t: "Kenalan dengan teman baru", g: ["Perkenalkan diri", "Tanya dia kuliah jurusan apa", "Sebutkan satu hobimu"] },
            { t: "Janjian akhir pekan", g: ["Tanya kegiatannya di akhir pekan", "Ajak pergi bareng", "Sepakati waktunya"] },
            { t: "Lagi suka apa", g: ["Sebutkan drama atau lagu yang lagi kamu suka", "Tanya dia suka apa", "Tanggapi ceritanya"] }] },
      } },
    azhe: { n: "阿哲", zy: "ㄚ ㄓㄜˊ", py: "Ā Zhé", voice: "m", tone: "casual", c: "#A9C7A0",
      tx: {
        ja: { nm: "阿哲", d: "28歳・エンジニア", one: "落ち着いていて頼れる先輩。職場の丁寧な言い方を練習", tag: "職場・丁寧な表現",
          scene: "朝9時のオフィス。みんなが席についたところです。隣の席の阿哲があなたに気づいて、立ち上がって会釈しました。",
          mis: [{ t: "出社1日目", g: ["丁寧に自己紹介する", "仕事のことを1つ質問する", "丁寧にお礼を言う"] },
            { t: "ランチに誘う", g: ["ふだんの昼ごはんを聞く", "一緒に食べようと誘う", "時間か場所を確認する"] },
            { t: "仕事を教えてもらう", g: ["丁寧に声をかける", "わからないところを伝える", "確認してお礼を言う"] }] },
        en: { nm: "A-Zhe", d: "28 · Software engineer", one: "Calm and dependable. Practise polite workplace Mandarin with him", tag: "Work & polite speech",
          scene: "Nine in the morning at the office, everyone just settling in. A-Zhe at the next desk notices you, stands up and nods hello.",
          mis: [{ t: "First day at work", g: ["Introduce yourself politely", "Ask one work question", "Thank him politely"] },
            { t: "Lunch plans", g: ["Ask how he usually has lunch", "Suggest eating together", "Confirm the time or place"] },
            { t: "Ask for help", g: ["Politely ask for help", "Explain what you don't understand", "Confirm and thank him"] }] },
        ko: { nm: "아저", d: "28세 · 엔지니어", one: "차분하고 든든해요. 직장에서 쓰는 공손한 표현을 연습해요", tag: "직장・공손한 표현",
          scene: "아침 9시 사무실, 모두 막 자리에 앉았습니다. 옆자리 아저가 당신을 보고 일어나 인사합니다.",
          mis: [{ t: "첫 출근", g: ["공손하게 자기소개하기", "업무에 대해 하나 물어보기", "공손하게 감사 인사하기"] },
            { t: "점심 약속", g: ["평소 점심을 어떻게 먹는지 물어보기", "같이 먹자고 제안하기", "시간이나 장소 확인하기"] },
            { t: "업무 물어보기", g: ["공손하게 말 걸기", "모르는 부분 설명하기", "확인하고 감사 인사하기"] }] },
        vi: { nm: "A-Zhe", d: "28 tuổi · Kỹ sư phần mềm", one: "Điềm tĩnh, đáng tin. Luyện cách nói lịch sự nơi công sở", tag: "Công sở & lịch sự",
          scene: "Chín giờ sáng ở văn phòng, mọi người vừa ngồi vào chỗ. A-Zhe ngồi bàn bên thấy bạn, đứng dậy gật đầu chào.",
          mis: [{ t: "Ngày đầu đi làm", g: ["Giới thiệu bản thân lịch sự", "Hỏi một việc về công việc", "Cảm ơn lịch sự"] },
            { t: "Rủ ăn trưa", g: ["Hỏi anh ấy thường ăn trưa thế nào", "Rủ ăn cùng", "Xác nhận giờ hoặc chỗ"] },
            { t: "Nhờ chỉ việc", g: ["Mở lời nhờ giúp một cách lịch sự", "Nói chỗ bạn chưa hiểu", "Xác nhận lại và cảm ơn"] }] },
        id: { nm: "A-Zhe", d: "28 tahun · Insinyur perangkat lunak", one: "Tenang dan bisa diandalkan. Latihan bahasa sopan di kantor", tag: "Kantor & bahasa sopan",
          scene: "Jam sembilan pagi di kantor, semua baru duduk. A-Zhe di meja sebelah melihatmu, berdiri, lalu mengangguk menyapa.",
          mis: [{ t: "Hari pertama kerja", g: ["Perkenalkan diri dengan sopan", "Tanya satu hal soal pekerjaan", "Ucapkan terima kasih dengan sopan"] },
            { t: "Ajak makan siang", g: ["Tanya biasanya dia makan siang bagaimana", "Ajak makan bareng", "Pastikan waktu atau tempatnya"] },
            { t: "Minta bantuan", g: ["Minta tolong dengan sopan", "Jelaskan bagian yang belum kamu pahami", "Pastikan lagi dan ucapkan terima kasih"] }] },
      } },
  };
  var CH_UI = {
    ja: { title: "キャラクターと話す", sub: "相手を選んで、小さなミッションに挑戦", mis: "今日のミッション", done: "ミッション達成！", fic: "キャラクターはすべて架空の人物です（AI）" },
    en: { title: "Chat with a character", sub: "Pick someone and try a small mission", mis: "Today's mission", done: "Mission complete!", fic: "All characters are fictional (AI)" },
    ko: { title: "캐릭터와 대화", sub: "상대를 고르고 작은 미션에 도전해 보세요", mis: "오늘의 미션", done: "미션 달성!", fic: "캐릭터는 모두 가상의 인물입니다 (AI)" },
    vi: { title: "Trò chuyện với nhân vật", sub: "Chọn một người và thử một nhiệm vụ nhỏ", mis: "Nhiệm vụ hôm nay", done: "Hoàn thành nhiệm vụ!", fic: "Tất cả nhân vật đều là hư cấu (AI)" },
    id: { title: "Ngobrol dengan karakter", sub: "Pilih lawan bicara dan coba misi kecil", mis: "Misi hari ini", done: "Misi selesai!", fic: "Semua karakter adalah fiktif (AI)" },
  };
  // ── 2026-12-19 Mia:「讓大家可以選情境…戀愛的也要」→ 語彤、阿哲各加三個戀愛情境(r1～r3)。
  //    進角色前先選情境;代號送後端,場景設定與尺度在 worker.js 的 CHAT_CHARS(純愛劇程度,不涉及性、不給聯絡方式)。
  //    每筆:t=情境名、g=三個小目標、sc=這個情境自己的開場旁白(沒有就用角色預設的 scene)
  var ROM = {
    yutong: {
      ja: [{ t: "夜市に誘ってみる", sc: "最近よく話すようになった語彤。授業のあと、二人で教室を出ます。ちょっと気になる存在です。", g: ["今夜か週末ひまか聞く", "夜市に誘う", "一緒にいると楽しいと伝える"] },
        { t: "初めてのデート", sc: "初めてのデート。台北のカフェで向かい合って座りました。語彤も少し照れているようです。", g: ["何を飲むか聞く", "今日うれしいと伝える", "次の予定を提案する"] },
        { t: "気持ちを伝える", sc: "デートの帰り、夜の川沿いを二人で歩いています。いい雰囲気です。", g: ["一緒にいると楽しいと言う", "好きだと伝える", "彼女の気持ちを聞く"] }],
      en: [{ t: "Ask her to the night market", sc: "You and Yutong have been talking a lot lately. After class, you walk out together. You kind of like her.", g: ["Ask if she's free tonight or this weekend", "Invite her to the night market", "Say you enjoy spending time with her"] },
        { t: "First date", sc: "Your first date. You sit down across from each other at a café in Taipei. Yutong looks a little shy too.", g: ["Ask what she'd like to drink", "Tell her you're happy today", "Suggest what to do next"] },
        { t: "Tell her how you feel", sc: "After the date, the two of you walk along the riverside at night. The mood is just right.", g: ["Say you love being with her", "Tell her you like her", "Ask how she feels"] }],
      ko: [{ t: "야시장 가자고 해 보기", sc: "요즘 부쩍 가까워진 위퉁. 수업이 끝나고 둘이 같이 교실을 나섭니다. 조금 신경 쓰이는 사람이에요.", g: ["오늘 밤이나 주말에 시간 있는지 묻기", "야시장에 가자고 하기", "같이 있으면 즐겁다고 말하기"] },
        { t: "첫 데이트", sc: "첫 데이트. 타이베이의 카페에 마주 앉았습니다. 위퉁도 조금 수줍어 보여요.", g: ["뭐 마실지 물어보기", "오늘 기분 좋다고 말하기", "다음에 뭐 할지 제안하기"] },
        { t: "마음 전하기", sc: "데이트가 끝나고, 밤에 강변을 둘이 걷고 있습니다. 분위기가 좋아요.", g: ["같이 있으면 좋다고 말하기", "좋아한다고 말하기", "그녀의 마음 물어보기"] }],
      vi: [{ t: "Rủ cô ấy đi chợ đêm", sc: "Dạo này bạn và Yutong nói chuyện với nhau nhiều. Tan học, hai người cùng ra khỏi lớp. Bạn hơi thích cô ấy.", g: ["Hỏi tối nay hoặc cuối tuần cô ấy rảnh không", "Rủ đi chợ đêm", "Nói rằng ở bên cô ấy rất vui"] },
        { t: "Buổi hẹn đầu tiên", sc: "Buổi hẹn đầu tiên. Hai người ngồi đối diện nhau trong một quán cà phê ở Đài Bắc. Yutong cũng hơi ngại.", g: ["Hỏi cô ấy muốn uống gì", "Nói hôm nay bạn rất vui", "Gợi ý lát nữa đi đâu"] },
        { t: "Nói ra tình cảm", sc: "Sau buổi hẹn, hai người đi dạo bên bờ sông buổi tối. Không khí rất dễ chịu.", g: ["Nói bạn thích ở bên cô ấy", "Nói bạn thích cô ấy", "Hỏi cô ấy nghĩ sao"] }],
      id: [{ t: "Ajak dia ke pasar malam", sc: "Akhir-akhir ini kamu dan Yutong sering ngobrol. Selesai kuliah, kalian keluar kelas bersama. Kamu agak suka padanya.", g: ["Tanya dia ada waktu malam ini atau akhir pekan", "Ajak ke pasar malam", "Bilang kamu senang bersamanya"] },
        { t: "Kencan pertama", sc: "Kencan pertama. Kalian duduk berhadapan di sebuah kafe di Taipei. Yutong juga terlihat agak malu.", g: ["Tanya dia mau minum apa", "Bilang kamu senang hari ini", "Usulkan mau ke mana setelah ini"] },
        { t: "Ungkapkan perasaan", sc: "Selesai kencan, kalian berjalan di tepi sungai pada malam hari. Suasananya pas.", g: ["Bilang kamu senang bersamanya", "Bilang kamu suka padanya", "Tanya perasaannya"] }],
    },
    azhe: {
      ja: [{ t: "仕事のあと、ごはんに誘う", sc: "最近よく話すようになった同僚の阿哲。退勤時間、エレベーターの前でばったり会いました。ちょっと気になる存在です。", g: ["このあと時間があるか聞く", "晩ごはんに誘う", "何が食べたいか話す"] },
        { t: "初めてのデート", sc: "週末、初めてのデート。台北の映画館の前で待ち合わせです。阿哲も少し緊張しているようです。", g: ["あいさつして、今日うれしいと伝える", "好きな映画の話をする", "映画のあとの予定を提案する"] },
        { t: "気持ちを伝える", sc: "デートの帰り、夜の道を二人で駅まで歩いています。いい雰囲気です。", g: ["一緒にいると楽しいと言う", "好きだと伝える", "彼の気持ちを聞く"] }],
      en: [{ t: "Ask him to dinner after work", sc: "You and your colleague A-Zhe have been getting along really well lately. At the end of the day you run into him by the elevator. You kind of like him.", g: ["Ask if he's free after work", "Invite him to dinner", "Talk about what you'd like to eat"] },
        { t: "First date", sc: "The weekend, your first date. You meet in front of a cinema in Taipei. A-Zhe looks a little nervous too.", g: ["Greet him and say you're happy today", "Talk about movies you like", "Suggest what to do after the movie"] },
        { t: "Tell him how you feel", sc: "After the date, the two of you walk to the station at night. The mood is just right.", g: ["Say you love being with him", "Tell him you like him", "Ask how he feels"] }],
      ko: [{ t: "퇴근 후 저녁 먹자고 하기", sc: "요즘 부쩍 가까워진 동료 아저. 퇴근 시간, 엘리베이터 앞에서 마주쳤습니다. 조금 신경 쓰이는 사람이에요.", g: ["퇴근 후에 시간 있는지 묻기", "저녁 먹자고 하기", "뭐 먹고 싶은지 이야기하기"] },
        { t: "첫 데이트", sc: "주말, 첫 데이트. 타이베이의 영화관 앞에서 만났습니다. 아저도 조금 긴장한 것 같아요.", g: ["인사하고 오늘 기분 좋다고 말하기", "좋아하는 영화 이야기하기", "영화 끝나고 뭐 할지 제안하기"] },
        { t: "마음 전하기", sc: "데이트가 끝나고, 밤길을 둘이서 역까지 걷고 있습니다. 분위기가 좋아요.", g: ["같이 있으면 좋다고 말하기", "좋아한다고 말하기", "그의 마음 물어보기"] }],
      vi: [{ t: "Rủ anh ấy ăn tối sau giờ làm", sc: "Dạo này bạn và anh đồng nghiệp A-Zhe nói chuyện rất hợp. Hết giờ làm, bạn gặp anh ấy trước thang máy. Bạn hơi thích anh ấy.", g: ["Hỏi tan làm anh ấy rảnh không", "Rủ đi ăn tối", "Nói bạn muốn ăn gì"] },
        { t: "Buổi hẹn đầu tiên", sc: "Cuối tuần, buổi hẹn đầu tiên. Hai người gặp nhau trước rạp chiếu phim ở Đài Bắc. A-Zhe cũng hơi hồi hộp.", g: ["Chào và nói hôm nay bạn rất vui", "Nói về phim bạn thích", "Gợi ý xem phim xong đi đâu"] },
        { t: "Nói ra tình cảm", sc: "Sau buổi hẹn, hai người đi bộ ra ga vào buổi tối. Không khí rất dễ chịu.", g: ["Nói bạn thích ở bên anh ấy", "Nói bạn thích anh ấy", "Hỏi anh ấy nghĩ sao"] }],
      id: [{ t: "Ajak dia makan malam sepulang kerja", sc: "Akhir-akhir ini kamu dan rekan kerjamu, A-Zhe, makin akrab. Jam pulang kantor, kamu bertemu dia di depan lift. Kamu agak suka padanya.", g: ["Tanya dia ada waktu sepulang kerja", "Ajak makan malam", "Bicarakan mau makan apa"] },
        { t: "Kencan pertama", sc: "Akhir pekan, kencan pertama. Kalian bertemu di depan bioskop di Taipei. A-Zhe juga terlihat agak gugup.", g: ["Sapa dia dan bilang kamu senang hari ini", "Bicarakan film yang kamu suka", "Usulkan mau ke mana setelah nonton"] },
        { t: "Ungkapkan perasaan", sc: "Selesai kencan, kalian berjalan ke stasiun pada malam hari. Suasananya pas.", g: ["Bilang kamu senang bersamanya", "Bilang kamu suka padanya", "Tanya perasaannya"] }],
    },
  };
  Object.keys(ROM).forEach(function (k) {
    CH_CHARS[k].ids = ["m1", "m2", "m3", "r1", "r2", "r3"];
    Object.keys(ROM[k]).forEach(function (l) { CH_CHARS[k].tx[l].mis = CH_CHARS[k].tx[l].mis.concat(ROM[k][l]); });
  });
  var UI2 = {
    ja: { lock: "前のシチュエーションを達成すると開きます", pick: "シチュエーションを選ぶ", rom: "恋愛", romnote: "恋愛シチュエーションはフィクションの会話練習です" },
    en: { lock: "Finish the previous one to unlock", pick: "Pick a situation", rom: "Romance", romnote: "Romance situations are fictional conversation practice" },
    ko: { lock: "이전 상황을 끝내면 열려요", pick: "상황 고르기", rom: "연애", romnote: "연애 상황은 가상의 회화 연습입니다" },
    vi: { lock: "Hoàn thành tình huống trước để mở", pick: "Chọn tình huống", rom: "Hẹn hò", romnote: "Tình huống hẹn hò là hội thoại hư cấu để luyện nói" },
    id: { lock: "Selesaikan situasi sebelumnya untuk membuka", pick: "Pilih situasi", rom: "Romantis", romnote: "Situasi romantis adalah latihan percakapan fiktif" },
  };
  Object.keys(UI2).forEach(function (l) { for (var x in UI2[l]) CH_UI[l][x] = UI2[l][x]; });
  var MIS_IDS = ["m1", "m2", "m3"];   // 順序對應 tx.mis 的三筆,也是送給後端的代號
  window.CH_CHARS = CH_CHARS; window.CH_UI = CH_UI; window.CH_MIS_IDS = MIS_IDS;
})();
