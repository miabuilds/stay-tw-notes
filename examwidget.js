/* StayTW — 受験日カウントダウン ＋ ホーム画面ウィジェットの案内（2026-11）
 *
 * 1) ExamDay：TOCFL を申し込んだ人が受験日を入れると、ハブに「あと N 日」を出す。
 *    保存は localStorage "stw_exam_day"（YYYY-MM-DD）。App 内では原生に知らせて、ウィジェット「受験日カウントダウン」にも出る。
 * 2) WidgetTip：iOS アプリ（ウィジェット入りの版＝STAYTW_NATIVE.widgets）だけに、
 *    「ホーム画面に置けます」のカードを 1 回だけ出す。設定シートからはいつでも手順を開ける。
 *    ウィジェットは OS の画面から足すもので、アプリ内からは足せない。だから手順を見せる。
 * 文言はこのファイルに 5 言語で持つ（i18n.js を太らせない）。
 */
const ExamWidget = (() => {
  const K_DAY = "stw_exam_day", K_TIP = "stw_widget_tip_seen";
  const esc = (x) => String(x == null ? "" : x).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const L = () => { try { const l = twGetLang(); return S[l] ? l : "en"; } catch (e) { return "en"; } };
  const S = {
    ja: { uY: "年", uM: "月", uD: "日", exUnset: "未設定", exChange: "変更する", exNeed: "年・月・日をすべて選んでください", exPast: "今日より前の日は選べません", exAsk: "TOCFL を申し込みましたか？受験日を入れると、ホームとウィジェットに残り日数が出ます。", exSave: "保存", exLabel: "TOCFL の受験日", exNote: "受験日を入れると、ホームに残り日数が出ます。", exClear: "消す", exLeft: "TOCFL まで", exDays: "日", exToday: "今日が TOCFL の受験日です。落ち着いていきましょう", exSet: "受験日を設定", exSaved: "受験日を保存しました", exCleared: "受験日を消しました",
      wLv: "「今日の一語」のレベル", wLvAuto: "学習中のレベルに合わせる", wLvNote: "ウィジェットに出す単語のレベルです。学習中のレベルと別にできます。変えたあと、ウィジェットに反映されるまで少し時間がかかることがあります。",
      wTitle: "ホーム画面ウィジェット", wSub: "今日の一語・連続学習・受験日カウントダウンをホーム画面に置けます。", wHow: "追加のしかた", wTag: "NEW", wBtn: "追加のしかたを見る",
      wSteps: ["ホーム画面の何もないところを長押しします", "左上の「編集」→「ウィジェットを追加」を押します（古い iOS は左上の「＋」）", "「StayTW」を検索して選びます", "置きたい種類と大きさを選んで「ウィジェットを追加」を押します"], wNote: "3 種類あります：今日の一語／連続学習／受験日カウントダウン。", ok: "閉じる" },
    en: { uY: "Year", uM: "Month", uD: "Day", exUnset: "Not set", exChange: "Change", exNeed: "Please choose the year, month and day", exPast: "Please choose today or a later date", exAsk: "Signed up for TOCFL? Enter your test date and we’ll count down the days on Home and in the widget.", exSave: "Save", exLabel: "TOCFL test date", exNote: "Enter your test date to see the days left on Home.", exClear: "Clear", exLeft: "Until TOCFL", exDays: "days", exToday: "Today is your TOCFL test. You've got this", exSet: "Set test date", exSaved: "Test date saved", exCleared: "Test date cleared",
      wLv: "Word of the Day level", wLvAuto: "Same as my study level", wLvNote: "Choose which level the widget takes its words from. It can be different from the level you are studying. The widget may take a moment to update after you change this.",
      wTitle: "Home Screen widgets", wSub: "Put Word of the Day, your streak, and your test countdown on the Home Screen.", wHow: "How to add", wTag: "NEW", wBtn: "See how to add",
      wSteps: ["Touch and hold an empty area on the Home Screen", "Tap Edit at the top left, then Add Widget (on older iOS, tap the + button)", "Search for “StayTW” and select it", "Pick a widget and size, then tap Add Widget"], wNote: "There are three: Word of the Day, Streak, and Test Countdown.", ok: "Close" },
    ko: { uY: "년", uM: "월", uD: "일", exUnset: "미설정", exChange: "변경", exNeed: "연·월·일을 모두 선택해 주세요", exPast: "오늘 이전 날짜는 선택할 수 없어요", exAsk: "TOCFL에 접수하셨나요? 시험일을 입력하면 홈과 위젯에 남은 날짜가 표시됩니다.", exSave: "저장", exLabel: "TOCFL 시험일", exNote: "시험일을 입력하면 홈에 남은 날짜가 표시됩니다.", exClear: "지우기", exLeft: "TOCFL까지", exDays: "일", exToday: "오늘이 TOCFL 시험일이에요. 차분하게 해 봐요", exSet: "시험일 설정", exSaved: "시험일을 저장했어요", exCleared: "시험일을 지웠어요",
      wLv: "‘오늘의 단어’ 레벨", wLvAuto: "학습 중인 레벨과 같게", wLvNote: "위젯에 나오는 단어의 레벨입니다. 학습 중인 레벨과 다르게 설정할 수 있어요. 변경 후 위젯에 반영되기까지 시간이 조금 걸릴 수 있어요.",
      wTitle: "홈 화면 위젯", wSub: "오늘의 단어, 연속 학습, 시험 카운트다운을 홈 화면에 둘 수 있어요.", wHow: "추가하는 방법", wTag: "NEW", wBtn: "추가하는 방법 보기",
      wSteps: ["홈 화면의 빈 곳을 길게 누릅니다", "왼쪽 위의 ‘편집’ → ‘위젯 추가’를 누릅니다(이전 iOS는 왼쪽 위 ‘+’)", "‘StayTW’를 검색해 선택합니다", "원하는 종류와 크기를 고르고 ‘위젯 추가’를 누릅니다"], wNote: "세 가지가 있어요: 오늘의 단어 / 연속 학습 / 시험 카운트다운.", ok: "닫기" },
    vi: { uY: "Năm", uM: "Tháng", uD: "Ngày", exUnset: "Chưa đặt", exChange: "Thay đổi", exNeed: "Hãy chọn đủ năm, tháng và ngày", exPast: "Hãy chọn hôm nay hoặc ngày sau đó", exAsk: "Bạn đã đăng ký thi TOCFL chưa? Nhập ngày thi để đếm ngược ở Trang chủ và trên tiện ích.", exSave: "Lưu", exLabel: "Ngày thi TOCFL", exNote: "Nhập ngày thi để xem số ngày còn lại ở Trang chủ.", exClear: "Xóa", exLeft: "Đến kỳ thi TOCFL", exDays: "ngày", exToday: "Hôm nay là ngày thi TOCFL. Bình tĩnh làm bài nhé", exSet: "Đặt ngày thi", exSaved: "Đã lưu ngày thi", exCleared: "Đã xóa ngày thi",
      wLv: "Cấp độ của “Từ hôm nay”", wLvAuto: "Giống cấp độ đang học", wLvNote: "Chọn cấp độ từ vựng hiển thị trên tiện ích. Có thể khác với cấp độ bạn đang học. Sau khi đổi, tiện ích có thể cần một lúc để cập nhật.",
      wTitle: "Tiện ích Màn hình chính", wSub: "Đặt Từ hôm nay, chuỗi ngày học và đếm ngược ngày thi ra Màn hình chính.", wHow: "Cách thêm", wTag: "NEW", wBtn: "Xem cách thêm",
      wSteps: ["Chạm và giữ vào chỗ trống trên Màn hình chính", "Chạm Sửa ở góc trên bên trái, rồi Thêm tiện ích (iOS cũ: chạm nút +)", "Tìm “StayTW” và chọn", "Chọn loại và kích cỡ, rồi chạm Thêm tiện ích"], wNote: "Có ba loại: Từ hôm nay / Chuỗi ngày học / Đếm ngược ngày thi.", ok: "Đóng" },
    id: { uY: "Tahun", uM: "Bulan", uD: "Tanggal", exUnset: "Belum diatur", exChange: "Ubah", exNeed: "Pilih tahun, bulan, dan tanggal", exPast: "Pilih hari ini atau tanggal setelahnya", exAsk: "Sudah daftar TOCFL? Isi tanggal ujian, dan sisa harinya akan muncul di Beranda dan widget.", exSave: "Simpan", exLabel: "Tanggal ujian TOCFL", exNote: "Isi tanggal ujian untuk melihat sisa hari di Beranda.", exClear: "Hapus", exLeft: "Menuju TOCFL", exDays: "hari", exToday: "Hari ini ujian TOCFL-mu. Tetap tenang ya", exSet: "Atur tanggal ujian", exSaved: "Tanggal ujian disimpan", exCleared: "Tanggal ujian dihapus",
      wLv: "Level “Kata Hari Ini”", wLvAuto: "Sama dengan level belajar saya", wLvNote: "Pilih level kata yang tampil di widget. Boleh berbeda dari level yang sedang kamu pelajari. Setelah diubah, widget mungkin perlu beberapa saat untuk diperbarui.",
      wTitle: "Widget Layar Utama", wSub: "Taruh Kata Hari Ini, runtun belajar, dan hitung mundur ujian di Layar Utama.", wHow: "Cara menambahkan", wTag: "NEW", wBtn: "Lihat cara menambahkan",
      wSteps: ["Sentuh dan tahan area kosong di Layar Utama", "Ketuk Edit di kiri atas, lalu Tambah Widget (iOS lama: ketuk tombol +)", "Cari “StayTW” lalu pilih", "Pilih jenis dan ukuran, lalu ketuk Tambah Widget"], wNote: "Ada tiga: Kata Hari Ini / Runtun Belajar / Hitung Mundur Ujian.", ok: "Tutup" },
  };
  // 公式日程（data/tocfl-dates.json）まわりの文言
  const S2 = {
    ja: { nxTitle: "次の TOCFL", nxRegion: "受験する場所", regOpen: "申込受付中・{d} まで（あと {n} 日）", regLast: "申込は今日まで", regSoon: "申込は {d} から", regClosed: "申込は締め切りました", nxUse: "この日を受験日にする", nxOfficial: "公式サイトで確認", nxNone: "この地域の次の日程はまだ発表されていません。", nxShow: "公式日程をホームに表示", nxPick: "公式日程から選ぶ", nxNote: "日程は変わることがあります。申込前に公式サイトで確認してください。", nxHide: "非表示にする", nxMore: "ほか {n} 会場" },
    en: { nxTitle: "Next TOCFL", nxRegion: "Where you'll take it", regOpen: "Registration open until {d} ({n} days left)", regLast: "Registration closes today", regSoon: "Registration opens {d}", regClosed: "Registration closed", nxUse: "Set as my test date", nxOfficial: "Check the official site", nxNone: "No upcoming dates have been announced for this region yet.", nxShow: "Show official dates on Home", nxPick: "Pick from official dates", nxNote: "Dates can change. Please confirm on the official site before registering.", nxHide: "Hide", nxMore: "{n} more venues" },
    ko: { nxTitle: "다음 TOCFL", nxRegion: "응시 지역", regOpen: "접수 중 · {d}까지 ({n}일 남음)", regLast: "접수는 오늘까지예요", regSoon: "접수 시작: {d}", regClosed: "접수 마감", nxUse: "이 날을 시험일로 설정", nxOfficial: "공식 사이트에서 확인", nxNone: "이 지역의 다음 일정은 아직 발표되지 않았어요.", nxShow: "공식 일정을 홈에 표시", nxPick: "공식 일정에서 선택", nxNote: "일정은 변경될 수 있어요. 접수 전에 공식 사이트에서 확인해 주세요.", nxHide: "숨기기", nxMore: "외 {n}곳" },
    vi: { nxTitle: "Kỳ thi TOCFL sắp tới", nxRegion: "Nơi thi", regOpen: "Đang nhận đăng ký đến {d} (còn {n} ngày)", regLast: "Hôm nay là hạn đăng ký cuối", regSoon: "Mở đăng ký từ {d}", regClosed: "Đã hết hạn đăng ký", nxUse: "Đặt làm ngày thi của tôi", nxOfficial: "Xem trang chính thức", nxNone: "Khu vực này chưa công bố lịch thi tiếp theo.", nxShow: "Hiện lịch thi chính thức ở Trang chủ", nxPick: "Chọn từ lịch chính thức", nxNote: "Lịch có thể thay đổi. Hãy kiểm tra trang chính thức trước khi đăng ký.", nxHide: "Ẩn", nxMore: "và {n} điểm thi khác" },
    id: { nxTitle: "TOCFL berikutnya", nxRegion: "Lokasi ujian", regOpen: "Pendaftaran dibuka sampai {d} (sisa {n} hari)", regLast: "Pendaftaran ditutup hari ini", regSoon: "Pendaftaran dibuka {d}", regClosed: "Pendaftaran sudah ditutup", nxUse: "Jadikan tanggal ujianku", nxOfficial: "Cek situs resmi", nxNone: "Jadwal berikutnya untuk wilayah ini belum diumumkan.", nxShow: "Tampilkan jadwal resmi di Beranda", nxPick: "Pilih dari jadwal resmi", nxNote: "Jadwal bisa berubah. Cek situs resmi sebelum mendaftar.", nxHide: "Sembunyikan", nxMore: "dan {n} lokasi lain" },
  };
  Object.keys(S2).forEach((l) => Object.assign(S[l], S2[l]));
  const T = (k) => (S[L()] || S.en)[k];

  // ── 受験日 ──
  function getDay() { try { const v = localStorage.getItem(K_DAY) || ""; return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : ""; } catch (e) { return ""; } }
  function todayStr() { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
  /** 残り日数。未設定・過ぎた日は null。当日は 0。 */
  function daysLeft() {
    const v = getDay(); if (!v) return null;
    const p = v.split("-").map(Number), t = new Date();
    const n = Math.round((new Date(p[0], p[1] - 1, p[2]).getTime() - new Date(t.getFullYear(), t.getMonth(), t.getDate()).getTime()) / 864e5);
    return n < 0 ? null : n;
  }
  function tellNative() { try { if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify({ type: "WIDGET_REFRESH" })); } catch (e) {} }
  function setDay(v) {
    v = /^\d{4}-\d{2}-\d{2}$/.test(String(v || "")) ? v : "";
    try { if (v) localStorage.setItem(K_DAY, v); else localStorage.removeItem(K_DAY); } catch (e) {}
    tellNative(); paintSettings();
    try { showToast(v ? T("exSaved") : T("exCleared")); } catch (e) {}
    try { if (typeof PA !== "undefined") PA.render(); } catch (e) {}
  }
  function fmt(v) { const p = v.split("-"); return p[0] + "/" + Number(p[1]) + "/" + Number(p[2]); }

  // ── 公式日程（次の TOCFL）──
  // data/tocfl-dates.json は scripts/fetch-tocfl-dates.mjs が公式サイトから作る。アプリを出し直さずに日程だけ差し替えられる。
  // 受験日を自分で入れた人にはその日のカウントダウンを出す。入れていない人に、地域ごとの「次の回」と申込期間を出す。
  const K_REG = "stw_exam_region", K_HIDE = "stw_exam_official_hide";
  const LOC = { ja: "ja-JP", en: "en-US", ko: "ko-KR", vi: "vi-VN", id: "id-ID" };
  const BASE_REGIONS = ["TW", "JP", "KR", "VN", "ID", "TH", "US"];
  let DATES = null, datesReq = false;
  function loadDates() {
    if (datesReq || typeof fetch === "undefined") return; datesReq = true;
    fetch("data/tocfl-dates.json?d=" + todayStr().replace(/-/g, "")).then((r) => (r.ok ? r.json() : null)).then((j) => {
      if (j && Array.isArray(j.tw) && j.world) { DATES = j; try { if (typeof PA !== "undefined") PA.render(); } catch (e) {} }
    }).catch(() => {});
  }
  function getRegion() {
    let v = ""; try { v = localStorage.getItem(K_REG) || ""; } catch (e) {}
    if (/^[A-Z]{2}$/.test(v)) return v;
    return ({ ja: "JP", ko: "KR", vi: "VN", id: "ID" })[L()] || "TW";
  }
  function setRegion(v) { if (!/^[A-Z]{2}$/.test(String(v || ""))) return; try { localStorage.setItem(K_REG, v); } catch (e) {} try { if (typeof PA !== "undefined") PA.render(); } catch (e) {} paintPicks(); }
  function officialHidden() { try { return localStorage.getItem(K_HIDE) === "1"; } catch (e) { return false; } }
  function hideOfficial() { try { localStorage.setItem(K_HIDE, "1"); } catch (e) {} paintSettings(); try { if (typeof PA !== "undefined") PA.render(); } catch (e) {} }
  function showOfficial() { try { localStorage.removeItem(K_HIDE); } catch (e) {} paintSettings(); try { if (typeof PA !== "undefined") PA.render(); } catch (e) {} }
  function regionName(cc) { try { return new Intl.DisplayNames([LOC[L()] || "en"], { type: "region" }).of(cc) || cc; } catch (e) { return cc; } }
  function regionList() {
    const set = BASE_REGIONS.slice();
    if (DATES) Object.keys(DATES.world).sort().forEach((c) => { if (set.indexOf(c) < 0) set.push(c); });
    const cur = getRegion(); if (set.indexOf(cur) < 0) set.push(cur);
    return set;
  }
  function dObj(v) { const p = v.split("-").map(Number); return new Date(p[0], p[1] - 1, p[2]); }
  function diff(v) { const t = new Date(); return Math.round((dObj(v).getTime() - new Date(t.getFullYear(), t.getMonth(), t.getDate()).getTime()) / 864e5); }
  function md(v, wd) { try { return dObj(v).toLocaleDateString(LOC[L()] || "en-US", wd ? { month: "numeric", day: "numeric", weekday: "short" } : { month: "numeric", day: "numeric" }); } catch (e) { return fmt(v); } }
  /** その地域の今日以降の回。同じ日の会場は 1 つにまとめ、申込期間ごとに subs に分ける。 */
  function groups(cc) {
    if (!DATES) return [];
    const raw = cc === "TW" ? DATES.tw : (DATES.world[cc] || []), t = todayStr(), out = [];
    raw.forEach((x) => {
      if (!x || !/^\d{4}-\d{2}-\d{2}$/.test(x.d || "") || x.d < t) return;
      let g = out.filter((o) => o.d === x.d)[0];
      if (!g) out.push((g = { d: x.d, d2: x.d2 || "", subs: [] }));
      g.subs.push({ r1: x.r1 || "", r2: x.r2 || "", p: x.p || [] });
    });
    return out.sort((a, b) => (a.d < b.d ? -1 : 1));
  }
  /** いちばん近い「まだ申し込める回」。無ければいちばん近い回。 */
  function nextGroup(cc) {
    const gs = groups(cc), t = todayStr();
    return gs.filter((g) => g.subs.some((s) => s.r2 && s.r2 >= t))[0] || gs.filter((g) => g.d > t)[0] || null;   // 今日が試験日で申込も終わっている回は出さない
  }
  function regState(s) {
    const t = todayStr();
    if (!s.r1 || !s.r2) return null;
    if (t < s.r1) return { k: "soon", txt: T("regSoon").replace("{d}", md(s.r1)) };
    if (t > s.r2) return { k: "closed", txt: T("regClosed") };
    const n = diff(s.r2);
    return { k: "open", txt: n === 0 ? T("regLast") : T("regOpen").replace("{d}", md(s.r2)).replace("{n}", n) };
  }
  const JA_KANJI = { "橫": "横", "濱": "浜", "霸": "覇", "廣": "広", "學": "学", "國": "国" };
  function places(p) {
    if (!p || !p.length) return "";
    const sep = /^(ja|ko)$/.test(L()) ? "・" : ", ";
    // 会場名は官方サイトの繁体字のまま届く。日本語 UI では日本の字体に(那霸→那覇、橫濱→横浜、廣島→広島)
    if (L() === "ja") p = p.map((x) => String(x).replace(/[橫濱霸廣學國]/g, (c) => JA_KANJI[c]));
    return p.slice(0, 3).join(sep) + (p.length > 3 ? " " + T("nxMore").replace("{n}", p.length - 3) : "");
  }
  function regLines(g) {
    return `<ul class="ew-nx-l">${g.subs.map((s) => { const st = regState(s), pl = places(s.p); return (st || pl) ? `<li>${pl ? `<span>${esc(pl)}</span>` : ""}${st ? `<em class="${st.k}">${esc(st.txt)}</em>` : ""}</li>` : ""; }).join("")}</ul>`;
  }
  function officialUrl(cc) { return DATES ? (cc === "TW" ? DATES.src.tw : DATES.src.world) : "https://tocfl.edu.tw/"; }
  function regionSelect(id) {
    const cur = getRegion();
    return `<select class="ew-nx-reg"${id ? ` id="${id}"` : ""} aria-label="${esc(T("nxRegion"))}" onchange="ExamWidget.setRegion(this.value)">${regionList().map((c) => `<option value="${c}" ${c === cur ? "selected" : ""}>${esc(regionName(c))}</option>`).join("")}</select>`;
  }
  /** ハブの「次の TOCFL」カード。受験日を入れていない人だけに出す。 */
  function officialCard() {
    loadDates();
    if (!DATES || officialHidden()) return "";
    const cc = getRegion(), g = nextGroup(cc);
    const head = `<div class="ew-nx-h"><b>${esc(T("nxTitle"))}</b>${regionSelect("")}<button class="wn-x" onclick="ExamWidget.hideOfficial()" aria-label="${esc(T("nxHide"))}">✕</button></div>`;
    const link = `<a class="ew-nx-a" href="${esc(officialUrl(cc))}" target="_blank" rel="noopener">${esc(T("nxOfficial"))} ›</a>`;
    if (!g) return `<div class="ew-nx">${head}<p class="ew-nx-none">${esc(T("nxNone"))}</p>${link}</div>`;
    const n = diff(g.d), when = md(g.d, true) + (g.d2 ? "–" + md(g.d2) : "");
    return `<div class="ew-nx">${head}
      <div class="ew-nx-m"><div class="ew-nx-d">${esc(when)}</div><div class="ew-exam-n">${n}<small>${esc(T("exDays"))}</small></div></div>
      ${regLines(g)}
      <button class="btn primary" style="width:100%" onclick="ExamWidget.setDay('${g.d}')">${esc(T("nxUse"))}</button>
      ${link}
      <p class="ew-nx-note">${esc(T("nxNote"))}</p>
    </div>`;
  }
  /** 受験日を入れた人向け：その日が公式日程にあれば、申込期間を 1 行そえる。 */
  function ownRegLine() {
    const v = getDay(); if (!v || !DATES) return "";
    const g = groups(getRegion()).filter((x) => x.d === v || x.d2 === v)[0]; if (!g) return "";
    const live = g.subs.map(regState).filter((st) => st && st.k !== "closed");
    return live.length ? `<div class="ew-exam-r">${esc(live[0].txt)}</div>` : "";
  }
  /** 受験日ダイアログの「公式日程から選ぶ」 */
  function picksHtml() {
    if (!DATES) return "";
    const gs = groups(getRegion()).slice(0, 6);
    return `<div class="ew-pk-h"><span>${esc(T("nxPick"))}</span>${regionSelect("ewReg")}</div>` +
      (gs.length ? `<div class="ew-pk">${gs.map((g) => `<button type="button" onclick="ExamWidget.pick('${g.d}')">${esc(md(g.d, true))}</button>`).join("")}</div>` : `<p class="ew-nx-none">${esc(T("nxNone"))}</p>`);
  }
  function paintPicks() { const el = document.getElementById("ewPicks"); if (el) el.innerHTML = picksHtml(); }
  function pick(v) {
    const p = v.split("-").map(Number), set = (id, n) => { const el = document.getElementById(id); if (el) el.value = String(n); };
    set("ewY", p[0]); set("ewM", p[1]); fixDays(); set("ewD", p[2]);
    const er = document.getElementById("ewErr"); if (er) er.textContent = "";
  }

  // ── ウィジェット案内 ──
  // 小工具「今日一字」要顯示哪一級(2026-12-05 Mia):空字串=跟著學習中的級別。只有帶六級字表的新版 App 才出現這個選項。
  const K_WLV = "stw_widget_level", WLV = ["l1", "l2", "l3", "l4", "l5", "l6"];
  function levelOK() { const n = window.STAYTW_NATIVE; return widgetOK() && !!n.widgetLevels; }
  function getWLevel() { try { const v = localStorage.getItem(K_WLV) || ""; return WLV.indexOf(v) >= 0 ? v : ""; } catch (e) { return ""; } }
  function setWLevel(v) {
    v = WLV.indexOf(v) >= 0 ? v : "";
    try { v ? localStorage.setItem(K_WLV, v) : localStorage.removeItem(K_WLV); } catch (e) {}
    // 馬上告訴 App(它會寫給小工具並叫小工具重畫);App 之後每次開啟也會自己再讀一次
    try { window.ReactNativeWebView.postMessage(JSON.stringify({ type: "WIDGET_PREFS", payload: { lang: twGetLang(), level: v || localStorage.getItem("stw-level") || "l1" } })); } catch (e) {}
  }
  function widgetOK() { const n = window.STAYTW_NATIVE; return !!(n && n.isNativeApp && n.platform === "ios" && n.widgets); }
  function tipSeen() { try { return localStorage.getItem(K_TIP) === "1"; } catch (e) { return true; } }
  function dismissTip() { try { localStorage.setItem(K_TIP, "1"); } catch (e) {} try { if (typeof PA !== "undefined") PA.render(); } catch (e) {} }
  function openHow() {
    try { localStorage.setItem(K_TIP, "1"); } catch (e) {}
    closeHow();
    const m = document.createElement("div"); m.id = "ewHow"; m.className = "ew-ov";
    m.innerHTML = `<div class="ew-dlg" role="dialog" aria-modal="true">
      <h3>${esc(T("wHow"))}</h3>
      <ol class="ew-steps">${T("wSteps").map((x) => `<li>${esc(x)}</li>`).join("")}</ol>
      <p class="ew-note">${esc(T("wNote"))}</p>
      <button class="btn primary" style="width:100%" onclick="ExamWidget.closeHow()">${esc(T("ok"))}</button>
    </div>`;
    m.addEventListener("click", (e) => { if (e.target === m) closeHow(); });
    document.body.appendChild(m);
  }
  /** 受験日だけを入れる小さなダイアログ。ウィジェット「受験日カウントダウン」を押して来た時に原生が開く。 */
  // 日付は <input type="date"> を使わない:iOS のアプリ内ブラウザでは空のとき何も表示されず(ただの空欄に見える)、
  // 幅も枠からはみ出す(2026-11-26 Mia 実機)。年・月・日の 3 つの選択にして、どの端末でも「日付だ」と分かるようにする。
  function ymdHtml(v) {
    const p = v ? v.split("-").map(Number) : [0, 0, 0], y0 = new Date().getFullYear();
    const opt = (n, sel, txt) => `<option value="${n}" ${n === sel ? "selected" : ""}>${txt}</option>`;
    const ys = [y0, y0 + 1, y0 + 2]; if (p[0] && ys.indexOf(p[0]) < 0) ys.unshift(p[0]);
    const col = (id, lab, opts) => `<label class="ew-sel"><span>${esc(lab)}</span><select id="${id}" onchange="ExamWidget.fixDays()"><option value="">—</option>${opts}</select></label>`;
    return `<div class="ew-ymd">` +
      col("ewY", T("uY"), ys.map((y) => opt(y, p[0], y)).join("")) +
      col("ewM", T("uM"), Array.from({ length: 12 }, (_, i) => opt(i + 1, p[1], i + 1)).join("")) +
      col("ewD", T("uD"), Array.from({ length: 31 }, (_, i) => opt(i + 1, p[2], i + 1)).join("")) + `</div>`;
  }
  /** 月を変えたら、その月に無い日(2/30 など)を選べなくする */
  function fixDays() {
    const y = +(document.getElementById("ewY") || {}).value || new Date().getFullYear(), m = +(document.getElementById("ewM") || {}).value || 0;
    const d = document.getElementById("ewD"); if (!d || !m) return;
    const max = new Date(y, m, 0).getDate();
    [...d.options].forEach((o) => { const n = +o.value; if (n) o.disabled = n > max; });
    if (+d.value > max) d.value = String(max);
    const er = document.getElementById("ewErr"); if (er) er.textContent = "";
  }
  /** 受験日だけを入れる小さなダイアログ。ウィジェット「受験日カウントダウン」を押して来た時に原生が開く。 */
  function openSetter() {
    closeHow();
    const v = getDay();
    const m = document.createElement("div"); m.id = "ewHow"; m.className = "ew-ov";
    m.innerHTML = `<div class="ew-dlg" role="dialog" aria-modal="true">
      <h3>${esc(T("exLabel"))}</h3>
      <p class="ew-note" style="margin-bottom:16px">${esc(T("exAsk"))}</p>
      ${ymdHtml(v)}
      <p class="ew-err" id="ewErr"></p>
      <div id="ewPicks">${picksHtml()}</div>
      <div class="ew-row">
        <button class="btn" style="flex:1" onclick="ExamWidget.closeHow()">${esc(T("ok"))}</button>
        <button class="btn primary" style="flex:1" onclick="ExamWidget.saveSetter()">${esc(T("exSave"))}</button>
      </div>
      ${v ? `<button class="ew-clear" style="width:100%;margin-top:12px;min-height:44px" onclick="ExamWidget.setDay('');ExamWidget.closeHow()">${esc(T("exClear"))}</button>` : ""}
    </div>`;
    m.addEventListener("click", (e) => { if (e.target === m) closeHow(); });
    document.body.appendChild(m);
    fixDays(); loadDates();
  }
  function saveSetter() {
    const g = (id) => +(document.getElementById(id) || {}).value || 0, er = document.getElementById("ewErr");
    const y = g("ewY"), mo = g("ewM"), d = g("ewD");
    if (!y || !mo || !d) { if (er) er.textContent = T("exNeed"); return; }
    const v = y + "-" + String(mo).padStart(2, "0") + "-" + String(d).padStart(2, "0");
    if (v < todayStr()) { if (er) er.textContent = T("exPast"); return; }
    setDay(v); closeHow();
  }
  function closeHow() { const m = document.getElementById("ewHow"); if (m) { m.remove(); try { if (typeof PA !== "undefined") PA.render(); } catch (e) {} return true; } return false; }

  /** ハブに差し込むカード（残り日数 ＋ ウィジェット案内）。出すものが無ければ空文字。 */
  function wantsExam() {
    try { return localStorage.getItem("stw_persona") === "exam"; } catch (e) { return false; }
  }
  function card() {
    let out = "";
    const n = daysLeft();
    if (n !== null) {
      out += n === 0
        ? `<div class="ew-exam"><div class="ew-exam-t">${esc(T("exToday"))}</div></div>`
        : `<div class="ew-exam" onclick="ExamWidget.openSetter()"><div class="ew-exam-l"><b>${esc(T("exLeft"))}</b><span>${esc(fmt(getDay()))}</span>${ownRegLine()}</div><div class="ew-exam-n">${n}<small>${esc(T("exDays"))}</small></div></div>`;
      loadDates();
    } else if (wantsExam()) {
      // 首頁精簡(12/22):沒設考試日、目的也不是考試的人,不在首頁放 TOCFL 日程卡(模試頁、設定裡照樣有)
      out += officialCard();
    }
    if (widgetOK() && !tipSeen()) {
      out += `<div class="wn-card">
        <div class="wn-head"><span class="wn-tag">${esc(T("wTag"))}</span><span class="wn-t">${esc(T("wTitle"))}</span>
          <button class="wn-x" onclick="ExamWidget.dismissTip()" aria-label="${esc(T("ok"))}">✕</button></div>
        <ul class="wn-l"><li>${esc(T("wSub"))}</li></ul>
        <button class="wn-go" onclick="ExamWidget.openHow()">${esc(T("wBtn"))} ›</button>
      </div>`;
    }
    return out;
  }

  /** 設定シートの 2 区画（受験日／ウィジェット）を描く。index.html の #setExamSec / #setWidgetSec に入れる。 */
  function paintSettings() {
    const ex = document.getElementById("setExamSec");
    if (ex) {
      const v = getDay();
      // 設定シートでは今の値を見せるだけ。入力は openSetter の小さなダイアログに任せる(入口を 1 つにする)
      ex.innerHTML = `<label>${esc(T("exLabel"))}</label>
        <div class="ew-row"><div class="ew-cur ${v ? "" : "off"}">${esc(v ? fmt(v) : T("exUnset"))}</div>
        <button class="ew-clear" onclick="twCloseSettings();ExamWidget.openSetter()">${esc(v ? T("exChange") : T("exSet"))}</button></div>
        <p class="set-note">${esc(T("exNote"))}</p>${officialHidden() ? `<button class="btn" style="width:100%;margin-top:12px" onclick="ExamWidget.showOfficial()">${esc(T("nxShow"))}</button>` : ""}`;
    }
    const w = document.getElementById("setWidgetSec");
    if (w) {
      w.hidden = !widgetOK();
      if (widgetOK()) w.innerHTML = `<label>${esc(T("wTitle"))}</label>
        <button class="btn" style="width:100%" onclick="ExamWidget.openHow()">${esc(T("wBtn"))}</button>
        <p class="set-note">${esc(T("wSub"))}</p>` + (levelOK() ? `<label for="ewWLv" style="margin-top:14px">${esc(T("wLv"))}</label>
        <div class="ew-sel"><select id="ewWLv" onchange="ExamWidget.setWLevel(this.value)"><option value="">${esc(T("wLvAuto"))}</option>${WLV.map((x, i) => `<option value="${x}" ${getWLevel() === x ? "selected" : ""}>Level ${i + 1}</option>`).join("")}</select></div>
        <p class="set-note" style="margin-top:8px">${esc(T("wLvNote"))}</p>` : "");
    }
  }

  // 見た目（色は全部サイトの CSS 変数。ダークモードもそのまま効く）
  try {
    const st = document.createElement("style");
    st.textContent = `.ew-exam{display:flex;align-items:center;justify-content:space-between;gap:14px;border:1px solid var(--bd);border-radius:16px;background:var(--bg2);padding:14px 16px;cursor:pointer}
.ew-exam-l b{display:block;font-size:14px;color:var(--tx)}.ew-exam-l span{display:block;font-size:12px;color:var(--tx3);margin-top:2px}
.ew-exam-n{font-size:30px;font-weight:800;color:var(--ac);line-height:1;white-space:nowrap}.ew-exam-n small{font-size:13px;font-weight:600;color:var(--tx2);margin-left:4px}
.ew-exam-t{font-size:14px;font-weight:700;color:var(--ac);line-height:1.6}
.ew-row{display:flex;gap:8px;align-items:stretch}
.ew-cur{flex:1;min-width:0;display:flex;align-items:center;background:var(--bg2);border:1px solid var(--bd);border-radius:11px;padding:0 14px;font-size:15px;font-weight:600;color:var(--tx);min-height:46px}
.ew-cur.off{color:var(--tx3);font-weight:400}
.ew-dlg,.ew-dlg *{box-sizing:border-box}
.ew-ymd{display:flex;gap:10px;margin-bottom:6px}
.ew-sel{flex:1;min-width:0;display:block}
.ew-sel:first-child{flex:1.35}
.ew-sel span{display:block;font-size:11.5px;color:var(--tx3);margin:0 0 5px 2px}
.ew-sel select{width:100%;min-width:0;-webkit-appearance:none;appearance:none;background:var(--bg2) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='8' viewBox='0 0 12 8'%3E%3Cpath d='M1 1.5l5 5 5-5' fill='none' stroke='%23999' stroke-width='1.6' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E") no-repeat right 12px center;border:1px solid var(--bd);border-radius:11px;padding:0 30px 0 12px;font:inherit;font-size:16px;font-weight:600;color:var(--tx);height:48px}
.ew-err{min-height:20px;font-size:12.5px;color:var(--ac);margin:4px 0 10px;line-height:1.5}
.ew-clear{background:var(--bg2);border:1px solid var(--bd);border-radius:11px;padding:0 16px;font:inherit;font-size:13.5px;font-weight:600;color:var(--tx2);cursor:pointer;white-space:nowrap}
.ew-ov{position:fixed;inset:0;z-index:400;background:rgba(0,0,0,.5);display:flex;align-items:center;justify-content:center;padding:22px}
.ew-dlg{background:var(--bg);border-radius:18px;padding:22px 20px 18px;max-width:400px;width:100%;max-height:86vh;overflow:auto}
.ew-dlg h3{font-size:17px;margin:0 0 14px;color:var(--tx)}
.ew-steps{margin:0 0 14px;padding:0;list-style:none;counter-reset:ew}
.ew-steps li{counter-increment:ew;position:relative;padding:11px 0 11px 38px;border-bottom:1px solid var(--bd);font-size:14px;line-height:1.6;color:var(--tx)}
.ew-steps li:last-child{border-bottom:0}
.ew-steps li::before{content:counter(ew);position:absolute;left:0;top:11px;width:26px;height:26px;border-radius:50%;background:var(--ac-soft);color:var(--ac);font-weight:800;font-size:13px;display:flex;align-items:center;justify-content:center}
.ew-note{font-size:12.5px;color:var(--tx2);line-height:1.6;margin:0 0 16px}
.ew-exam-r{font-size:12px;color:var(--ac);font-weight:600;margin-top:6px;line-height:1.5}
.ew-nx{border:1px solid var(--bd);border-radius:16px;background:var(--bg2);padding:16px}
.ew-nx,.ew-nx *{box-sizing:border-box}
.ew-nx-h{display:flex;align-items:center;gap:10px;margin-bottom:14px}
.ew-nx-h b{font-size:14px;color:var(--tx);white-space:nowrap}
.ew-nx-h .wn-x{margin-left:auto;flex:none}
.ew-nx-reg{min-width:0;max-width:150px;-webkit-appearance:none;appearance:none;background:var(--bg) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='7' viewBox='0 0 12 8'%3E%3Cpath d='M1 1.5l5 5 5-5' fill='none' stroke='%23999' stroke-width='1.6' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E") no-repeat right 10px center;border:1px solid var(--bd);border-radius:999px;padding:0 26px 0 12px;font:inherit;font-size:13px;font-weight:600;color:var(--tx2);height:32px;text-overflow:ellipsis}
.ew-nx-m{display:flex;align-items:flex-end;justify-content:space-between;gap:14px;margin-bottom:12px}
.ew-nx-d{font-size:20px;font-weight:800;color:var(--tx);line-height:1.25}
.ew-nx-l{list-style:none;margin:0 0 14px;padding:0;border-top:1px solid var(--bd)}
.ew-nx-l:empty{display:none}
.ew-nx-l li{padding:10px 0;border-bottom:1px solid var(--bd);font-size:13px;line-height:1.5}
.ew-nx-l span{display:block;color:var(--tx)}
.ew-nx-l em{display:block;font-style:normal;font-size:12.5px;color:var(--tx3);margin-top:2px}
.ew-nx-l em.open{color:var(--ac);font-weight:700}
.ew-nx-l em.soon{color:var(--tx2);font-weight:600}
.ew-nx-a{display:block;text-align:center;font-size:13px;font-weight:600;color:var(--tx2);text-decoration:none;padding:12px 0 0}
.ew-nx-note{font-size:11.5px;color:var(--tx3);line-height:1.6;margin:10px 0 0;text-align:center}
.ew-nx-none{font-size:13px;color:var(--tx2);line-height:1.6;margin:0}
.ew-pk-h{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:4px 0 10px}
.ew-pk-h span{font-size:12.5px;font-weight:600;color:var(--tx2)}
.ew-pk{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:16px}
.ew-pk button{background:var(--bg2);border:1px solid var(--bd);border-radius:999px;padding:0 14px;height:38px;font:inherit;font-size:13.5px;font-weight:600;color:var(--tx);cursor:pointer}
#ewPicks:empty{display:none}
#ewPicks .ew-nx-none{margin-bottom:16px}`;
    document.head.appendChild(st);
  } catch (e) {}

  return { card, paintSettings, setDay, getDay, daysLeft, openHow, closeHow, dismissTip, widgetOK, openSetter, saveSetter, fixDays, setRegion, hideOfficial, showOfficial, pick, setWLevel, getWLevel };
})();
if (typeof window !== "undefined") window.ExamWidget = ExamWidget;   // const は window に乗らない
