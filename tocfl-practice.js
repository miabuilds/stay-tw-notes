/* StayTW — TOCFL 形式の練習（2026-11）
 *
 * 本試験と同じ出題形式のオリジナル問題（data/tocfl-practice.json。公式問題の転載ではない）。
 *   聴解：会話（dialog）・スピーチ／放送（talk）
 *   読解：段落完成（para：空所 5・選択肢 6）・空所補充（cloze）・掲示／メッセージ（notice）・長文（read）
 * 絵を使う形式（看圖回答など）は絵が要るので入れていない。
 *
 * 流れは全サイト共通の約束どおり：選ぶ → 自分で「解答する」→ 解説（根拠・自分の答え）→ 自分で「次へ」。自動で進めない。
 * まちがいは WrongBook に入る。画面は模試と同じ #examBox に描く（戻る＝MockExam.quit と同じ renderExamHome）。
 * 問題の検査：node scripts/check-tocfl-practice.mjs
 * 文言はこのファイルに 5 言語で持つ（i18n.js を太らせない）。
 */
const TocflPractice = (() => {
  const K_HIST = "stw_tp_history";
  const esc = (x) => String(x == null ? "" : x).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const S = {
    ja: { title: "TOCFL 形式の練習", desc: "本試験と同じ出題形式のオリジナル問題です。聴解は会話とスピーチ、読解は空所補充・掲示・長文。", L: "聴解", R: "読解", nQ: "{n}問", last: "前回 {s}/{t}",
      dialog: "会話", talk: "スピーチ・放送", para: "段落完成", cloze: "空所補充", notice: "掲示・メッセージ", read: "長文読解",
      play: "音声を再生", playing: "再生中…", listenHint: "音声を聞いて、正しい答えを選んでください。何回でも聞けます（本試験は 1 回だけ）。", showScript: "聞こえないときは文字で見る", script: "スクリプト",
      blankQ: "（{n}）に入るものを選んでください", submit: "解答する", next: "次の問題", finish: "結果を見る", right: "正解", wrong: "不正解", ansIs: "正解", yours: "あなたの答え", yoursWhy: "この内容は本文・音声と合いません。下の根拠を確認しましょう。",
      evR: "本文の根拠", evL: "音声の根拠", why: "解説", result: "結果", retry: "もう一度", back: "戻る", wrongList: "まちがえた問題", note: "TOCFL の公式問題ではありません。", fail: "問題を読み込めませんでした。通信状況を確認して、もう一度お試しください。", quit: "やめる" },
    en: { title: "TOCFL-style practice", desc: "Original questions in the same formats as the real test: dialogues and talks for listening; fill-in-the-blank, notices and passages for reading.", L: "Listening", R: "Reading", nQ: "{n} questions", last: "Last: {s}/{t}",
      dialog: "Dialogue", talk: "Talk", para: "Complete the paragraph", cloze: "Fill in the blanks", notice: "Notices & messages", read: "Reading comprehension",
      play: "Play audio", playing: "Playing…", listenHint: "Listen and choose the correct answer. You can replay as often as you like (the real test plays once).", showScript: "Can't hear it? Show the script", script: "Script",
      blankQ: "Choose the best fit for ({n})", submit: "Submit", next: "Next", finish: "See results", right: "Correct", wrong: "Incorrect", ansIs: "Answer", yours: "You chose", yoursWhy: "That doesn't match the text or audio. Check the evidence below.",
      evR: "Evidence in the text", evL: "Evidence in the audio", why: "Explanation", result: "Result", retry: "Try again", back: "Back", wrongList: "Questions you missed", note: "These are not official TOCFL questions.", fail: "Couldn't load the questions. Check your connection and try again.", quit: "Quit" },
    ko: { title: "TOCFL 유형 연습", desc: "실제 시험과 같은 형식으로 직접 만든 문제입니다. 듣기는 대화와 담화, 읽기는 빈칸 채우기·안내문·지문.", L: "듣기", R: "읽기", nQ: "{n}문항", last: "지난번 {s}/{t}",
      dialog: "대화", talk: "담화", para: "단락 완성", cloze: "빈칸 채우기", notice: "안내문·메시지", read: "독해",
      play: "음성 재생", playing: "재생 중…", listenHint: "음성을 듣고 알맞은 답을 고르세요. 여러 번 들을 수 있어요(실제 시험은 한 번만).", showScript: "소리가 안 들리면 대본 보기", script: "대본",
      blankQ: "({n})에 들어갈 말을 고르세요", submit: "제출", next: "다음 문제", finish: "결과 보기", right: "정답", wrong: "오답", ansIs: "정답", yours: "내가 고른 답", yoursWhy: "이 내용은 지문·음성과 맞지 않아요. 아래 근거를 확인해 보세요.",
      evR: "지문 속 근거", evL: "음성 속 근거", why: "해설", result: "결과", retry: "다시 풀기", back: "돌아가기", wrongList: "틀린 문제", note: "TOCFL 공식 문제가 아닙니다.", fail: "문제를 불러오지 못했어요. 연결 상태를 확인하고 다시 시도해 주세요.", quit: "그만하기" },
    vi: { title: "Luyện đề theo dạng TOCFL", desc: "Câu hỏi tự biên soạn theo đúng dạng đề thi thật: nghe hội thoại và đoạn nói; đọc điền từ, thông báo và đoạn văn.", L: "Nghe", R: "Đọc", nQ: "{n} câu", last: "Lần trước {s}/{t}",
      dialog: "Hội thoại", talk: "Đoạn nói", para: "Hoàn thành đoạn văn", cloze: "Điền từ", notice: "Thông báo, tin nhắn", read: "Đọc hiểu",
      play: "Phát âm thanh", playing: "Đang phát…", listenHint: "Nghe và chọn đáp án đúng. Bạn có thể nghe lại nhiều lần (thi thật chỉ phát một lần).", showScript: "Không nghe được? Xem lời thoại", script: "Lời thoại",
      blankQ: "Chọn từ phù hợp cho ({n})", submit: "Nộp", next: "Câu tiếp", finish: "Xem kết quả", right: "Đúng", wrong: "Sai", ansIs: "Đáp án", yours: "Bạn chọn", yoursWhy: "Nội dung này không khớp với bài. Hãy xem căn cứ bên dưới.",
      evR: "Căn cứ trong bài đọc", evL: "Căn cứ trong bài nghe", why: "Giải thích", result: "Kết quả", retry: "Làm lại", back: "Quay lại", wrongList: "Câu làm sai", note: "Đây không phải đề chính thức của TOCFL.", fail: "Không tải được câu hỏi. Hãy kiểm tra kết nối rồi thử lại.", quit: "Thoát" },
    id: { title: "Latihan format TOCFL", desc: "Soal buatan kami dengan format yang sama seperti ujian asli: menyimak dialog dan monolog; membaca rumpang, pengumuman, dan teks.", L: "Menyimak", R: "Membaca", nQ: "{n} soal", last: "Terakhir {s}/{t}",
      dialog: "Dialog", talk: "Monolog", para: "Melengkapi paragraf", cloze: "Rumpang", notice: "Pengumuman & pesan", read: "Pemahaman bacaan",
      play: "Putar audio", playing: "Memutar…", listenHint: "Dengarkan lalu pilih jawaban yang benar. Boleh diputar berulang kali (di ujian asli hanya sekali).", showScript: "Tidak terdengar? Lihat naskah", script: "Naskah",
      blankQ: "Pilih yang tepat untuk ({n})", submit: "Kirim", next: "Soal berikutnya", finish: "Lihat hasil", right: "Benar", wrong: "Salah", ansIs: "Jawaban", yours: "Pilihanmu", yoursWhy: "Isi ini tidak sesuai dengan teks atau audio. Lihat buktinya di bawah.",
      evR: "Bukti dalam teks", evL: "Bukti dalam audio", why: "Penjelasan", result: "Hasil", retry: "Ulangi", back: "Kembali", wrongList: "Soal yang salah", note: "Ini bukan soal resmi TOCFL.", fail: "Soal gagal dimuat. Periksa koneksi lalu coba lagi.", quit: "Keluar" },
  };
  const L = () => { try { const l = twGetLang(); return S[l] ? l : "en"; } catch (e) { return "en"; } };
  const T = (k) => (S[L()] || S.en)[k];
  const BANDS = [["A", "入門基礎級"], ["B", "進階高階級"], ["C", "流利精通級"]];
  const WHO = { M: "男", F: "女", N: "" };

  // ── 問題データ ──
  let DATA = null, loading = false;
  function load(cb) {
    if (DATA) { if (cb) cb(true); return; }
    if (loading || typeof fetch === "undefined") return; loading = true;
    fetch("data/tocfl-practice.json?v=1").then((r) => (r.ok ? r.json() : null)).then((j) => {
      loading = false;
      if (j && Array.isArray(j.sets)) { DATA = j; repaintHome(); if (cb) cb(true); } else if (cb) cb(false);
    }).catch(() => { loading = false; if (cb) cb(false); });
  }
  const setsOf = (band, skill) => (DATA ? DATA.sets.filter((s) => s.band === band && s.skill === skill) : []);
  const countOf = (band, skill) => setsOf(band, skill).reduce((n, s) => n + s.qs.length, 0);
  const isCloze = (s) => s.type === "para" || s.type === "cloze";
  const bodyOf = (s) => (s.skill === "L" ? s.lines.map((l) => l[1]).join("") : s.text);

  // ── 履歴 ──
  function history() { try { const h = JSON.parse(localStorage.getItem(K_HIST) || "[]"); return Array.isArray(h) ? h : []; } catch (e) { return []; } }
  function lastOf(band, skill) { const h = history().filter((x) => x.band === band && x.skill === skill); return h[h.length - 1] || null; }

  // ── 模試ホームに出すカード ──
  function homeCard() {
    load();
    const rows = BANDS.map(([b, name]) => {
      const btn = (sk) => {
        const n = countOf(b, sk), la = lastOf(b, sk);
        return `<button class="tp-go" ${DATA && n ? "" : "disabled"} onclick="TocflPractice.open('${b}','${sk}')"><b>${esc(T(sk))}</b><span>${DATA ? esc(T("nQ").replace("{n}", n)) : "…"}</span>${la ? `<em>${esc(T("last").replace("{s}", la.score).replace("{t}", la.total))}</em>` : ""}</button>`;
      };
      return `<div class="tp-band"><div class="tp-band-n">Band ${b}<span>${name}</span></div><div class="tp-band-b">${btn("L")}${btn("R")}</div></div>`;
    }).join("");
    return `<div class="tp-home" id="tpHome"><div class="tp-home-h">${esc(T("title"))}</div><p class="tp-home-d">${esc(T("desc"))}</p>${rows}<p class="tp-home-n">${esc(T("note"))}</p></div>`;
  }
  function repaintHome() { const el = document.getElementById("tpHome"); if (el) el.outerHTML = homeCard(); }
  function open(band, skill) {
    const go = () => start(band, skill);
    try { if (typeof Paywall !== "undefined" && Paywall.gate) return Paywall.gate("exam", go); } catch (e) {}
    go();
  }

  // ── 出題 ──
  let st = null;   // { band, skill, items:[{set, qi, opts, ans}], cur, pick, done, score, wrongs, showScript }
  const shuf = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; } return a; };
  function start(band, skill) {
    load((ok) => {
      const box = document.getElementById("examBox"); if (!box) return;
      if (!ok || !countOf(band, skill)) { box.innerHTML = `<p class="tp-fail">${esc(T("fail"))}</p><button class="btn" data-nav-back onclick="TocflPractice.quit()">${esc(T("back"))}</button>`; return; }
      const items = [];
      setsOf(band, skill).forEach((set) => set.qs.forEach((q, qi) => {
        // 選択肢は毎回並べ替える（データは正解を先頭に書いてあることが多い）
        const src = set.type === "para" ? set.bank : q.opts, order = shuf(src.map((_, i) => i));
        items.push({ set, qi, opts: order.map((i) => src[i]), ans: order.indexOf(q.ans) });
      }));
      st = { band, skill, items, cur: 0, pick: -1, done: false, score: 0, wrongs: [], showScript: false };
      render();
    });
  }

  // ── 音声（会話は 1 行ずつ順に読む。onend が来ない端末でも止まらないよう見張りを付ける）──
  let tok = 0, guard = null, speaking = false;
  function stopAudio() { tok++; clearTimeout(guard); speaking = false; try { if (window.TTS && TTS.stop) TTS.stop(); } catch (e) {} paintPlay(); }
  function playAudio() {
    if (!st) return; if (speaking) { stopAudio(); return; }
    const it = st.items[st.cur], q = it.set.qs[it.qi];
    const parts = it.set.lines.map((l) => l[1]).concat(q.q ? [q.q] : []), my = ++tok;
    let i = 0; speaking = true; paintPlay();
    const step = () => {
      clearTimeout(guard);
      if (my !== tok) return;
      if (i >= parts.length) { speaking = false; paintPlay(); return; }
      const text = parts[i++]; let fired = false;
      const nx = () => { if (fired || my !== tok) return; fired = true; clearTimeout(guard); guard = setTimeout(step, 450); };
      let rate = 1; try { rate = (window.TTS && TTS.getRate && TTS.getRate()) || 1; } catch (e) {}
      guard = setTimeout(nx, Math.min(30000, (2500 + text.length * 450) / rate));
      try { if (window.TTS && TTS.speak) TTS.speak(text, undefined, nx); else nx(); } catch (e) { nx(); }
    };
    step();
  }
  function paintPlay() {
    const b = document.getElementById("tpPlay"); if (!b) return;
    b.classList.toggle("on", speaking);
    const t = document.getElementById("tpPlayT"); if (t) t.textContent = speaking ? T("playing") : T("play");
  }

  // ── 画面 ──
  /** 本文の中の根拠を <mark> にする（解答後だけ） */
  function markEv(text, ev) { const e = esc(text); if (!ev) return e; const k = esc(ev), i = e.indexOf(k); return i < 0 ? e : e.slice(0, i) + "<mark>" + k + "</mark>" + e.slice(i + k.length); }
  function scriptHtml(set, ev) {
    return `<div class="tp-script"><div class="tp-cap">${esc(T("script"))}</div>${set.lines.map((l) => `<p>${WHO[l[0]] ? `<b>${WHO[l[0]]}</b>` : ""}<span>${markEv(l[1], ev)}</span></p>`).join("")}</div>`;
  }
  function clozeHtml(it) {
    // 今の空所を目立たせる。解答済みの空所（この回で通ってきたもの）には正解を入れて見せる。
    const set = it.set; let h = esc(set.text);
    set.qs.forEach((q, i) => {
      const tag = "（" + (i + 1) + "）", src = set.type === "para" ? set.bank : q.opts, word = src[q.ans];
      const filled = i < it.qi || (i === it.qi && st.done);
      h = h.replace(esc(tag), `<span class="tp-bl ${i === it.qi ? "cur" : ""} ${filled ? "fill" : ""}">${filled ? esc(tag + word) : esc(tag)}</span>`);
    });
    return h.replace(/\n/g, "<br>");
  }
  function stimulus(it) {
    const set = it.set, q = set.qs[it.qi];
    if (set.skill === "L") {
      const show = st.done || st.showScript;
      return `<div class="tp-listen"><button class="tp-play" id="tpPlay" onclick="TocflPractice.playAudio()" aria-label="${esc(T("play"))}"><svg viewBox="0 0 24 24" class="ic"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.3 8.7a4.5 4.5 0 0 1 0 6.6"/></svg></button><div class="tp-play-t" id="tpPlayT">${esc(T("play"))}</div><p class="tp-hint">${esc(T("listenHint"))}</p></div>` +
        (show ? scriptHtml(set, st.done ? q.ev : "") + (q.q ? `<div class="tp-q">${esc(q.q)}</div>` : "")
          : `<button class="tp-link" onclick="TocflPractice.showScript()">${esc(T("showScript"))}</button>`);
    }
    if (isCloze(set)) return `<div class="tp-text">${clozeHtml(it)}</div><div class="tp-q">${esc(T("blankQ").replace("{n}", it.qi + 1))}</div>`;
    return `<div class="tp-text ${set.type === "notice" ? "notice" : ""}">${markEv(set.text, st.done ? q.ev : "").replace(/\n/g, "<br>")}</div><div class="tp-q">${esc(q.q)}</div>`;
  }
  function feedback(it) {
    const set = it.set, q = set.qs[it.qi], ok = st.pick === it.ans;
    const ic = (n) => { try { return typeof icon === "function" ? icon(n, { size: 17 }) : ""; } catch (e) { return ""; } };
    let h = `<div class="tp-fb-h">${ok ? ic("check") : ic("x")} ${esc(ok ? T("right") : T("wrong"))}</div>`;
    h += `<dl class="tp-fb-l"><dt>${esc(T("ansIs"))}</dt><dd><b>${esc(it.opts[it.ans])}</b></dd>`;
    if (!ok) h += `<dt>${esc(T("yours"))}</dt><dd>${esc(it.opts[st.pick])}${isCloze(set) ? "" : `<small>${esc(T("yoursWhy"))}</small>`}</dd>`;
    if (q.ev) h += `<dt>${esc(T(set.skill === "L" ? "evL" : "evR"))}</dt><dd class="zh">「${esc(q.ev)}」</dd>`;
    if (q.why) h += `<dt>${esc(T("why"))}</dt><dd class="zh">${esc(q.why)}</dd>`;
    h += `</dl>`;
    const last = st.cur >= st.items.length - 1;
    return `<div class="qz-fb tp-fb ${ok ? "ok" : "ng"}">${h}<button class="btn primary" style="width:100%" onclick="TocflPractice.next()">${esc(last ? T("finish") : T("next"))} ›</button></div>`;
  }
  function render() {
    const box = document.getElementById("examBox"); if (!box || !st) return;
    const it = st.items[st.cur];
    box.innerHTML = `<div class="tp">
      <div class="ex-top"><span class="ex-sec">Band ${st.band}・${esc(T(it.set.type))}</span>
        <span class="tp-count">${st.cur + 1} / ${st.items.length}</span>
        <button class="btn tp-x" data-nav-back onclick="TocflPractice.quit()" aria-label="${esc(T("quit"))}">✕</button></div>
      ${stimulus(it)}
      <div class="qz-opts tp-opts">${it.opts.map((o, i) => {
        const cls = st.done ? (i === it.ans ? "ok" : i === st.pick ? "ng" : "") : (i === st.pick ? "sel" : "");
        return `<button class="qz-opt ${cls}" ${st.done ? "disabled" : ""} onclick="TocflPractice.pick(${i})">${"ABCDEF"[i]}. ${esc(o)}</button>`;
      }).join("")}</div>
      ${st.done ? feedback(it) : `<button class="btn primary tp-submit" ${st.pick < 0 ? "disabled" : ""} onclick="TocflPractice.submit()">${esc(T("submit"))}</button>`}
    </div>`;
    paintPlay();
  }
  function pick(i) { if (!st || st.done) return; st.pick = i; const y = window.scrollY; render(); try { window.scrollTo(0, y); } catch (e) {} }
  function showScript() { if (!st) return; st.showScript = true; render(); }
  function submit() {
    if (!st || st.done || st.pick < 0) return;
    stopAudio();
    const it = st.items[st.cur], set = it.set, q = set.qs[it.qi], ok = st.pick === it.ans;
    st.done = true;
    if (ok) st.score++; else {
      st.wrongs.push(it);
      try {
        if (typeof WrongBook !== "undefined") WrongBook.add({ type: "tocfl-" + set.skill, word: "",
          q: isCloze(set) ? set.text.replace(/\n/g, " ") + "　（" + (it.qi + 1) + "）" : (set.skill === "L" ? bodyOf(set) + "　" : "") + q.q,
          correct: it.opts[it.ans], detail: q.why || "" });
      } catch (e) {}
    }
    try { if (typeof bumpDaily === "function") bumpDaily(); } catch (e) {}
    render();
    const fb = document.querySelector("#examBox .tp-fb"); if (fb) { try { fb.scrollIntoView({ block: "nearest", behavior: "smooth" }); } catch (e) {} }
  }
  function next() {
    if (!st || !st.done) return;
    stopAudio();
    if (st.cur >= st.items.length - 1) return finish();
    st.cur++; st.pick = -1; st.done = false; st.showScript = false;
    render();
    try { const b = document.getElementById("examBox"); if (b) b.scrollIntoView({ block: "start" }); } catch (e) {}
  }
  function finish() {
    const box = document.getElementById("examBox"); if (!box || !st) return;
    const total = st.items.length, pct = Math.round(st.score / total * 100), band = st.band, skill = st.skill;
    try { const h = history(); h.push({ ts: Date.now(), band, skill, score: st.score, total }); localStorage.setItem(K_HIST, JSON.stringify(h.slice(-60))); } catch (e) {}
    try { if (window.STAYTW_studyDone) window.STAYTW_studyDone(); } catch (e) {}
    const wr = st.wrongs.map((it) => {
      const set = it.set, q = set.qs[it.qi];
      return `<li><span>${esc(isCloze(set) ? set.id + "（" + (it.qi + 1) + "）" : q.q)}</span><b>${esc(it.opts[it.ans])}</b></li>`;
    }).join("");
    box.innerHTML = `<div class="tp tp-res">
      <div class="tp-res-c">Band ${band}・${esc(T(skill))}　${esc(T("result"))}</div>
      <div class="qz-big">${st.score} / ${total}</div>
      <div class="tp-res-p">${pct}%</div>
      ${wr ? `<div class="tp-wr"><div class="tp-cap">${esc(T("wrongList"))}</div><ul>${wr}</ul></div>` : ""}
      <div class="tp-res-b"><button class="btn primary" onclick="TocflPractice.open('${band}','${skill}')">${esc(T("retry"))}</button><button class="btn" data-nav-back onclick="TocflPractice.quit()">${esc(T("back"))}</button></div>
      <p class="tp-home-n">${esc(T("note"))}</p>
    </div>`;
    st = null;
  }
  function quit() { stopAudio(); st = null; try { if (typeof renderExamHome === "function") renderExamHome(); } catch (e) {} }
  function active() { return !!st; }

  // 見た目（色は全部サイトの CSS 変数。ダークモードもそのまま効く）
  try {
    const css = document.createElement("style");
    css.textContent = `.tp-home{border:1px solid var(--bd);border-radius:16px;background:var(--bg2);padding:16px;margin:0 0 22px}
.tp-home,.tp-home *,.tp,.tp *{box-sizing:border-box}
.tp-home-h{font-size:16px;font-weight:800;color:var(--tx)}
.tp-home-d{font-size:13px;color:var(--tx2);line-height:1.7;margin:6px 0 14px}
.tp-home-n{font-size:11.5px;color:var(--tx3);line-height:1.6;margin:14px 0 0}
.tp-band{padding:14px 0;border-top:1px solid var(--bd)}
.tp-band-n{font-size:14px;font-weight:800;color:var(--tx);margin-bottom:10px}
.tp-band-n span{font-size:12.5px;font-weight:600;color:var(--tx3);margin-left:8px}
.tp-band-b{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.tp-go{display:block;min-width:0;overflow-wrap:anywhere;text-align:left;background:var(--bg);border:1px solid var(--bd);border-radius:12px;padding:13px 14px;font:inherit;color:var(--tx);cursor:pointer;min-height:64px}
.tp-go:disabled{opacity:.5;cursor:default}
.tp-go b{display:block;font-size:14.5px}
.tp-go span{display:block;font-size:12px;color:var(--tx3);margin-top:3px}
.tp-go em{display:block;font-style:normal;font-size:12px;font-weight:700;color:var(--ac);margin-top:3px}
.tp-count{color:var(--tx3);font-size:13px}
.tp-x{margin-left:auto;padding:4px 12px;font-size:12px}
.tp-text{background:var(--bg2);border:1px solid var(--bd);border-radius:14px;padding:18px;font-size:16.5px;line-height:2.05;color:var(--tx);font-family:var(--serif);margin-bottom:16px}
.tp-text.notice{font-family:inherit;font-size:15.5px;line-height:1.95;border-style:dashed}
.tp-text mark,.tp-script mark{background:var(--ac-soft);color:inherit;border-radius:4px;padding:1px 2px;box-shadow:inset 0 -2px 0 var(--ac)}
.tp-bl{border-bottom:2px solid var(--bd);padding:0 4px;white-space:nowrap;color:var(--tx3)}
.tp-bl.cur{border-color:var(--ac);color:var(--ac);font-weight:700;background:var(--ac-soft);border-radius:4px 4px 0 0}
.tp-bl.fill{color:var(--tx);font-weight:700}
.tp-bl.fill.cur{color:var(--ac)}
.tp-q{font-size:16px;font-weight:700;color:var(--tx);line-height:1.7;margin:0 0 14px}
.tp-listen{text-align:center;padding:10px 0 16px}
.tp-play{width:76px;height:76px;border-radius:50%;border:0;background:var(--ac);color:#fff;cursor:pointer;display:inline-flex;align-items:center;justify-content:center}
.tp-play .ic{width:32px;height:32px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.tp-play.on{animation:tpPulse 1.2s ease-in-out infinite}
@keyframes tpPulse{50%{box-shadow:0 0 0 12px var(--ac-soft)}}
.tp-play-t{font-size:13px;font-weight:700;color:var(--tx2);margin-top:10px}
.tp-hint{font-size:12.5px;color:var(--tx3);line-height:1.7;margin:8px auto 0;max-width:420px}
.tp-link{display:block;margin:0 auto 16px;background:none;border:0;font:inherit;font-size:13px;color:var(--tx2);text-decoration:underline;cursor:pointer;padding:8px}
.tp-script{background:var(--bg2);border:1px solid var(--bd);border-radius:14px;padding:14px 16px;margin-bottom:16px}
.tp-script p{display:flex;gap:10px;margin:0;padding:8px 0;border-bottom:1px solid var(--bd);font-size:15.5px;line-height:1.85;color:var(--tx)}
.tp-script p:last-child{border-bottom:0}
.tp-script p b{flex:none;width:24px;height:24px;border-radius:50%;background:var(--bg);border:1px solid var(--bd);font-size:12px;display:flex;align-items:center;justify-content:center;color:var(--tx2);margin-top:3px}
.tp-cap{font-size:12px;font-weight:700;color:var(--tx3);letter-spacing:.06em;margin-bottom:6px}
.tp-opts .qz-opt{line-height:1.6}
.tp-opts .qz-opt.sel{border-color:var(--ac);background:var(--ac-soft);box-shadow:inset 0 0 0 1px var(--ac)}
.tp-submit{width:100%;margin-top:16px}
.tp-submit:disabled{opacity:.45;cursor:default}
.tp-fb{text-align:left}
.tp-fb-h{font-weight:800;font-size:15.5px}
.tp-fb-l{margin:12px 0 16px}
.tp-fb-l dt{font-size:11.5px;font-weight:700;color:var(--tx3);letter-spacing:.04em;margin-top:12px}
.tp-fb-l dd{margin:3px 0 0;font-size:14.5px;line-height:1.75;color:var(--tx)}
.tp-fb-l dd.zh{font-size:15px}
.tp-fb-l dd small{display:block;font-size:12.5px;color:var(--tx2);margin-top:2px}
.tp-res{text-align:center;padding:16px 0}
.tp-res-c{font-size:14.5px;color:var(--tx2)}
.tp-res-p{font-size:14px;font-weight:700;color:var(--ac);margin:6px 0 20px}
.tp-wr{text-align:left;border-top:1px solid var(--bd);padding-top:16px;margin-bottom:8px}
.tp-wr ul{list-style:none;margin:0;padding:0}
.tp-wr li{padding:10px 0;border-bottom:1px solid var(--bd);font-size:14px;line-height:1.7}
.tp-wr li span{display:block;color:var(--tx2)}
.tp-wr li b{display:block;color:var(--ac)}
.tp-res-b{display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-top:20px}
.tp-fail{font-size:14px;color:var(--tx2);line-height:1.8;margin:0 0 16px}`;
    document.head.appendChild(css);
  } catch (e) {}

  return { homeCard, open, start, pick, submit, next, quit, playAudio, showScript, history, active };
})();
if (typeof window !== "undefined") window.TocflPractice = TocflPractice;   // const は window に乗らない
