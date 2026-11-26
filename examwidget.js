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
      wTitle: "ホーム画面ウィジェット", wSub: "今日の一語・連続学習・受験日カウントダウンをホーム画面に置けます。", wHow: "追加のしかた", wTag: "NEW", wBtn: "追加のしかたを見る",
      wSteps: ["ホーム画面の何もないところを長押しします", "左上の「編集」→「ウィジェットを追加」を押します（古い iOS は左上の「＋」）", "「StayTW」を検索して選びます", "置きたい種類と大きさを選んで「ウィジェットを追加」を押します"], wNote: "3 種類あります：今日の一語／連続学習／受験日カウントダウン。", ok: "閉じる" },
    en: { uY: "Year", uM: "Month", uD: "Day", exUnset: "Not set", exChange: "Change", exNeed: "Please choose the year, month and day", exPast: "Please choose today or a later date", exAsk: "Signed up for TOCFL? Enter your test date and we’ll count down the days on Home and in the widget.", exSave: "Save", exLabel: "TOCFL test date", exNote: "Enter your test date to see the days left on Home.", exClear: "Clear", exLeft: "Until TOCFL", exDays: "days", exToday: "Today is your TOCFL test. You've got this", exSet: "Set test date", exSaved: "Test date saved", exCleared: "Test date cleared",
      wTitle: "Home Screen widgets", wSub: "Put Word of the Day, your streak, and your test countdown on the Home Screen.", wHow: "How to add", wTag: "NEW", wBtn: "See how to add",
      wSteps: ["Touch and hold an empty area on the Home Screen", "Tap Edit at the top left, then Add Widget (on older iOS, tap the + button)", "Search for “StayTW” and select it", "Pick a widget and size, then tap Add Widget"], wNote: "There are three: Word of the Day, Streak, and Test Countdown.", ok: "Close" },
    ko: { uY: "년", uM: "월", uD: "일", exUnset: "미설정", exChange: "변경", exNeed: "연·월·일을 모두 선택해 주세요", exPast: "오늘 이전 날짜는 선택할 수 없어요", exAsk: "TOCFL에 접수하셨나요? 시험일을 입력하면 홈과 위젯에 남은 날짜가 표시됩니다.", exSave: "저장", exLabel: "TOCFL 시험일", exNote: "시험일을 입력하면 홈에 남은 날짜가 표시됩니다.", exClear: "지우기", exLeft: "TOCFL까지", exDays: "일", exToday: "오늘이 TOCFL 시험일이에요. 차분하게 해 봐요", exSet: "시험일 설정", exSaved: "시험일을 저장했어요", exCleared: "시험일을 지웠어요",
      wTitle: "홈 화면 위젯", wSub: "오늘의 단어, 연속 학습, 시험 카운트다운을 홈 화면에 둘 수 있어요.", wHow: "추가하는 방법", wTag: "NEW", wBtn: "추가하는 방법 보기",
      wSteps: ["홈 화면의 빈 곳을 길게 누릅니다", "왼쪽 위의 ‘편집’ → ‘위젯 추가’를 누릅니다(이전 iOS는 왼쪽 위 ‘+’)", "‘StayTW’를 검색해 선택합니다", "원하는 종류와 크기를 고르고 ‘위젯 추가’를 누릅니다"], wNote: "세 가지가 있어요: 오늘의 단어 / 연속 학습 / 시험 카운트다운.", ok: "닫기" },
    vi: { uY: "Năm", uM: "Tháng", uD: "Ngày", exUnset: "Chưa đặt", exChange: "Thay đổi", exNeed: "Hãy chọn đủ năm, tháng và ngày", exPast: "Hãy chọn hôm nay hoặc ngày sau đó", exAsk: "Bạn đã đăng ký thi TOCFL chưa? Nhập ngày thi để đếm ngược ở Trang chủ và trên tiện ích.", exSave: "Lưu", exLabel: "Ngày thi TOCFL", exNote: "Nhập ngày thi để xem số ngày còn lại ở Trang chủ.", exClear: "Xóa", exLeft: "Đến kỳ thi TOCFL", exDays: "ngày", exToday: "Hôm nay là ngày thi TOCFL. Bình tĩnh làm bài nhé", exSet: "Đặt ngày thi", exSaved: "Đã lưu ngày thi", exCleared: "Đã xóa ngày thi",
      wTitle: "Tiện ích Màn hình chính", wSub: "Đặt Từ hôm nay, chuỗi ngày học và đếm ngược ngày thi ra Màn hình chính.", wHow: "Cách thêm", wTag: "NEW", wBtn: "Xem cách thêm",
      wSteps: ["Chạm và giữ vào chỗ trống trên Màn hình chính", "Chạm Sửa ở góc trên bên trái, rồi Thêm tiện ích (iOS cũ: chạm nút +)", "Tìm “StayTW” và chọn", "Chọn loại và kích cỡ, rồi chạm Thêm tiện ích"], wNote: "Có ba loại: Từ hôm nay / Chuỗi ngày học / Đếm ngược ngày thi.", ok: "Đóng" },
    id: { uY: "Tahun", uM: "Bulan", uD: "Tanggal", exUnset: "Belum diatur", exChange: "Ubah", exNeed: "Pilih tahun, bulan, dan tanggal", exPast: "Pilih hari ini atau tanggal setelahnya", exAsk: "Sudah daftar TOCFL? Isi tanggal ujian, dan sisa harinya akan muncul di Beranda dan widget.", exSave: "Simpan", exLabel: "Tanggal ujian TOCFL", exNote: "Isi tanggal ujian untuk melihat sisa hari di Beranda.", exClear: "Hapus", exLeft: "Menuju TOCFL", exDays: "hari", exToday: "Hari ini ujian TOCFL-mu. Tetap tenang ya", exSet: "Atur tanggal ujian", exSaved: "Tanggal ujian disimpan", exCleared: "Tanggal ujian dihapus",
      wTitle: "Widget Layar Utama", wSub: "Taruh Kata Hari Ini, runtun belajar, dan hitung mundur ujian di Layar Utama.", wHow: "Cara menambahkan", wTag: "NEW", wBtn: "Lihat cara menambahkan",
      wSteps: ["Sentuh dan tahan area kosong di Layar Utama", "Ketuk Edit di kiri atas, lalu Tambah Widget (iOS lama: ketuk tombol +)", "Cari “StayTW” lalu pilih", "Pilih jenis dan ukuran, lalu ketuk Tambah Widget"], wNote: "Ada tiga: Kata Hari Ini / Runtun Belajar / Hitung Mundur Ujian.", ok: "Tutup" },
  };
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

  // ── ウィジェット案内 ──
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
      <div class="ew-row">
        <button class="btn" style="flex:1" onclick="ExamWidget.closeHow()">${esc(T("ok"))}</button>
        <button class="btn primary" style="flex:1" onclick="ExamWidget.saveSetter()">${esc(T("exSave"))}</button>
      </div>
      ${v ? `<button class="ew-clear" style="width:100%;margin-top:12px;min-height:44px" onclick="ExamWidget.setDay('');ExamWidget.closeHow()">${esc(T("exClear"))}</button>` : ""}
    </div>`;
    m.addEventListener("click", (e) => { if (e.target === m) closeHow(); });
    document.body.appendChild(m);
    fixDays();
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
  function card() {
    let out = "";
    const n = daysLeft();
    if (n !== null) {
      out += n === 0
        ? `<div class="ew-exam"><div class="ew-exam-t">${esc(T("exToday"))}</div></div>`
        : `<div class="ew-exam" onclick="ExamWidget.openSetter()"><div class="ew-exam-l"><b>${esc(T("exLeft"))}</b><span>${esc(fmt(getDay()))}</span></div><div class="ew-exam-n">${n}<small>${esc(T("exDays"))}</small></div></div>`;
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
        <p class="set-note">${esc(T("exNote"))}</p>`;
    }
    const w = document.getElementById("setWidgetSec");
    if (w) {
      w.hidden = !widgetOK();
      if (widgetOK()) w.innerHTML = `<label>${esc(T("wTitle"))}</label>
        <button class="btn" style="width:100%" onclick="ExamWidget.openHow()">${esc(T("wBtn"))}</button>
        <p class="set-note">${esc(T("wSub"))}</p>`;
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
.ew-note{font-size:12.5px;color:var(--tx2);line-height:1.6;margin:0 0 16px}`;
    document.head.appendChild(st);
  } catch (e) {}

  return { card, paintSettings, setDay, getDay, daysLeft, openHow, closeHow, dismissTip, widgetOK, openSetter, saveSetter, fixDays };
})();
if (typeof window !== "undefined") window.ExamWidget = ExamWidget;   // const は window に乗らない
