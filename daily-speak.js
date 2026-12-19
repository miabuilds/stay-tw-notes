// StayTW — 今日のひとこと練習(毎日 3 文)。
// 生活会話(life.js)の「自分が言う」文から、日付で決まる 3 文を出す。AI は使わない・無料。
//   App  = 端末の音声認識で採点(SPK.diff を借りる。基準を二つ作らない)
//   Web  = ブラウザの認識は不安定なので採点なし。聞いて、声に出して、自分で「言った」を押す
// 状態は localStorage "stw_dspeak" = {d:今日, done:[0/1×3], streak, last:最後に 3 文終えた日}
// life.js / life-tr.js / py2zy.js は開いたときに読む(ホームを重くしない)。
const DSP = (() => {
  const K = "stw_dspeak", N = 3;
  const L = {
    ja: { t:"今日の 3 文", sub:"聞いて、声に出すだけ。1 分で終わります", start:"はじめる", cont:"つづける", doneCard:"今日の分は完了",
      listen:"お手本を聞く", tap:"押して言う", listening:"聞いています…", noHeard:"聞き取れませんでした。もう一度", noMic:"マイクが使えません。設定で許可してください",
      score:"言えた {n}%", heard:"認識", again:"もう一度言う", next:"次の文", finish:"完了", said:"声に出して言った", web:"発音の判定はアプリで使えます",
      doneH:"今日の 3 文、言えました", streak:"{n} 日連続", doneB:"明日はまた別の 3 文が出ます", close:"閉じる", load:"読み込み中…", fail:"読み込めませんでした。通信を確認してもう一度" },
    en: { t:"Today's 3 sentences", sub:"Listen, then say it out loud. Takes a minute.", start:"Start", cont:"Continue", doneCard:"Done for today",
      listen:"Listen", tap:"Tap and say it", listening:"Listening…", noHeard:"Didn't catch that. Try again", noMic:"Can't use the mic. Allow it in Settings",
      score:"You said {n}%", heard:"Heard", again:"Say it again", next:"Next sentence", finish:"Finish", said:"I said it out loud", web:"Pronunciation scoring is available in the app",
      doneH:"You said today's 3 sentences", streak:"{n}-day streak", doneB:"Three new sentences tomorrow", close:"Close", load:"Loading…", fail:"Couldn't load. Check your connection and try again" },
    ko: { t:"오늘의 3문장", sub:"듣고 소리 내어 말하기. 1분이면 끝나요", start:"시작", cont:"이어서", doneCard:"오늘 분량 완료",
      listen:"듣기", tap:"눌러서 말하기", listening:"듣는 중…", noHeard:"못 들었어요. 다시 한 번", noMic:"마이크를 쓸 수 없어요. 설정에서 허용해 주세요",
      score:"{n}% 말했어요", heard:"인식", again:"다시 말하기", next:"다음 문장", finish:"완료", said:"소리 내어 말했어요", web:"발음 판정은 앱에서 쓸 수 있어요",
      doneH:"오늘의 3문장을 말했어요", streak:"{n}일 연속", doneB:"내일은 새로운 3문장이 나와요", close:"닫기", load:"불러오는 중…", fail:"불러오지 못했어요. 연결을 확인하고 다시 시도해 주세요" },
    vi: { t:"3 câu hôm nay", sub:"Nghe rồi nói to. Chỉ mất 1 phút.", start:"Bắt đầu", cont:"Tiếp tục", doneCard:"Hôm nay đã xong",
      listen:"Nghe mẫu", tap:"Nhấn để nói", listening:"Đang nghe…", noHeard:"Chưa nghe rõ. Thử lại nhé", noMic:"Không dùng được micro. Hãy cho phép trong Cài đặt",
      score:"Nói đúng {n}%", heard:"Nhận được", again:"Nói lại", next:"Câu tiếp theo", finish:"Xong", said:"Tôi đã nói to", web:"Chấm phát âm có trong ứng dụng",
      doneH:"Bạn đã nói xong 3 câu hôm nay", streak:"{n} ngày liên tiếp", doneB:"Ngày mai sẽ có 3 câu mới", close:"Đóng", load:"Đang tải…", fail:"Không tải được. Kiểm tra kết nối rồi thử lại" },
    id: { t:"3 kalimat hari ini", sub:"Dengar, lalu ucapkan. Cuma 1 menit.", start:"Mulai", cont:"Lanjut", doneCard:"Hari ini selesai",
      listen:"Dengar", tap:"Ketuk lalu ucapkan", listening:"Mendengarkan…", noHeard:"Tidak terdengar. Coba lagi", noMic:"Mikrofon tidak bisa dipakai. Izinkan di Pengaturan",
      score:"Terucap {n}%", heard:"Terdengar", again:"Ucapkan lagi", next:"Kalimat berikutnya", finish:"Selesai", said:"Sudah saya ucapkan", web:"Penilaian pelafalan tersedia di aplikasi",
      doneH:"3 kalimat hari ini selesai diucapkan", streak:"{n} hari berturut-turut", doneB:"Besok ada 3 kalimat baru", close:"Tutup", load:"Memuat…", fail:"Gagal memuat. Periksa koneksi lalu coba lagi" },
  };
  const lang = () => { try { return (typeof twGetLang === "function" ? twGetLang() : "") || "en"; } catch (e) { return "en"; } };
  const T = (k) => (L[lang()] || L.en)[k] || L.en[k] || k;
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
  const ic = (n, s) => { try { return icon(n, { size: s || 18 }); } catch (e) { return ""; } };
  const isNative = () => !!(window.STAYTW_NATIVE && window.STAYTW_NATIVE.isNativeApp);
  const nPost = (o) => { try { window.ReactNativeWebView && window.ReactNativeWebView.postMessage(JSON.stringify(o)); } catch (e) {} };

  // ── 日付と状態 ──
  const ymd = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  const today = () => ymd(new Date());
  const yesterday = () => { const d = new Date(); d.setDate(d.getDate() - 1); return ymd(d); };
  const dayNo = () => { const d = new Date(); return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000); };
  function load() {
    let s = null; try { s = JSON.parse(localStorage.getItem(K) || "null"); } catch (e) {}
    if (!s || typeof s !== "object") s = { streak: 0, last: "" };
    if (s.d !== today() || !Array.isArray(s.done)) { s.d = today(); s.done = [0, 0, 0]; }
    // 昨日も今日もやっていなければ連続は切れている(表示用。保存は完了時)
    if (s.last !== today() && s.last !== yesterday()) s.streak = 0;
    return s;
  }
  const save = (s) => { try { localStorage.setItem(K, JSON.stringify(s)); } catch (e) {} };
  const nDone = (s) => s.done.filter(Boolean).length;

  // ── 今日の 3 文 ──
  const strip = (z) => String(z).replace(/[，。！？；：、,.!?;:\s（）()「」『』…—～]/g, "");
  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  let POOL = null;
  function pool() {
    if (POOL) return POOL;
    const out = [];
    (window.LIFE ? LIFE.scenes : []).forEach((sc) => sc.lines.forEach((ln) => {
      const n = strip(ln.z).length;
      if (ln.w === "y" && n >= 3 && n <= 14) out.push({ z: ln.z, py: ln.py, m: ln.m, sc: sc.name });
    }));
    const r = rng(20261219);   // 並びは固定(日によって変わらない)。日付は開始位置だけを決める
    for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); const t = out[i]; out[i] = out[j]; out[j] = t; }
    return (POOL = out);
  }
  function picks() { const p = pool(); if (!p.length) return []; const s = (dayNo() * N) % p.length; return [0, 1, 2].map((k) => p[(s + k) % p.length]); }
  const tr = (m) => { if (!m) return ""; const l = lang(); if (m[l]) return m[l]; const TR = (window.LIFE_TR || {})[l]; return (TR && TR[m.en]) || m.en || m.ja || ""; };
  const phon = (py) => {
    let zy = ""; try { zy = (typeof py2zy === "function") ? py2zy(py) : ""; } catch (e) {}
    try { if (typeof twPhPair === "function") return twPhPair(zy, py, "<br>"); } catch (e) {}
    return esc(py);
  };

  // ── 読み込み ──
  function script(src, ok) {
    return new Promise((res, rej) => {
      if (ok()) return res();
      const s = document.createElement("script"); s.src = src; s.onload = () => res(); s.onerror = () => rej(new Error(src));
      document.head.appendChild(s);
    });
  }
  function ensure() {
    return Promise.all([
      script("life.js?v=1", () => !!window.LIFE || (typeof LIFE !== "undefined")),
      script("life-tr.js?v=1", () => !!window.LIFE_TR).catch(() => {}),
      script("py2zy.js?v=2", () => typeof window.py2zy === "function").catch(() => {}),
    ]).then(() => { try { if (!window.LIFE && typeof LIFE !== "undefined") window.LIFE = LIFE; } catch (e) {} try { SPK.loadPyMap(); } catch (e) {} });
  }

  // ── 見た目(一度だけ注入) ──
  const CSS = `
.dsp-card{display:flex;align-items:center;gap:14px;width:100%;text-align:left;background:var(--bg2);border:1px solid var(--line);border-radius:16px;padding:15px 17px;cursor:pointer;font-family:inherit;color:var(--tx)}
#panel-path .dsp-card{border-radius:22px;border:2px solid var(--line);box-shadow:0 4px 0 var(--line)}
.dsp-card-ic{flex:none;width:46px;height:46px;border-radius:50%;background:var(--ac-soft);color:var(--ac);display:flex;align-items:center;justify-content:center}
.dsp-card.done .dsp-card-ic{background:color-mix(in srgb,var(--ok) 16%,transparent);color:var(--ok)}
.dsp-card-m{flex:1;min-width:0}
.dsp-card-t{font-size:15.5px;font-weight:800;line-height:1.35}
.dsp-card-s{font-size:12.5px;color:var(--tx2);margin-top:3px;line-height:1.5}
.dsp-pips{display:flex;gap:5px;margin-top:8px}
.dsp-pips i{display:block;width:22px;height:5px;border-radius:3px;background:var(--line)}
.dsp-pips i.on{background:var(--ok)}
.dsp-card-go{flex:none;font-size:13px;font-weight:800;color:var(--ac);white-space:nowrap}
.dsp{position:fixed;inset:0;z-index:3900;display:flex;align-items:flex-end;justify-content:center;background:rgba(20,16,12,0);transition:background .32s ease;-webkit-tap-highlight-color:transparent}
.dsp.in{background:rgba(20,16,12,.34)}
.dsp-sheet{position:relative;width:100%;max-width:520px;height:100%;background:var(--bg);display:flex;flex-direction:column;overflow:hidden;transform:translate3d(0,100%,0);transition:transform .52s cubic-bezier(.32,.72,0,1)}
.dsp.in .dsp-sheet{transform:none}
.dsp.out .dsp-sheet{transform:translate3d(0,100%,0);transition-duration:.34s}
@media(min-width:560px){.dsp{align-items:center}.dsp-sheet{height:min(820px,92%);border-radius:28px;box-shadow:0 30px 80px rgba(0,0,0,.22)}}
.dsp-top{flex:none;position:relative;text-align:center;padding:calc(env(safe-area-inset-top) + 18px) 56px 8px;font-size:16px;font-weight:800;color:var(--tx)}
.dsp-x{position:absolute;right:10px;top:calc(env(safe-area-inset-top) + 8px);width:44px;height:44px;border:0;background:none;color:var(--tx2);display:flex;align-items:center;justify-content:center;cursor:pointer;border-radius:50%}
.dsp-bar{flex:none;display:flex;gap:6px;justify-content:center;padding:4px 24px 10px}
.dsp-bar i{display:block;flex:1;max-width:72px;height:5px;border-radius:3px;background:var(--line)}
.dsp-bar i.on{background:var(--ok)}
.dsp-bar i.cur{background:var(--ac)}
.dsp-body{flex:1;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:10px 22px calc(env(safe-area-inset-bottom) + 26px);text-align:center}
.dsp-sc{display:inline-block;font-size:12px;font-weight:700;color:var(--tx2);background:var(--bg2);border:1px solid var(--line);border-radius:999px;padding:4px 12px;margin-top:8px}
.dsp-z{font-family:var(--serif);font-size:29px;font-weight:700;line-height:1.5;margin-top:22px;color:var(--tx);word-break:break-word}
.dsp-z span.hit{color:var(--ok)}
.dsp-z span.miss{color:var(--ac)}
.dsp-ph{font-family:var(--zhuyin);font-size:14px;color:var(--ac2);margin-top:10px;line-height:1.9}
.dsp-tr{font-size:14.5px;color:var(--tx2);margin-top:12px;line-height:1.7}
.dsp-listen{margin-top:22px;display:inline-flex;align-items:center;gap:7px}
.dsp-mic{display:flex;align-items:center;justify-content:center;width:84px;height:84px;margin:26px auto 0;border-radius:50%;border:0;background:var(--ac);color:#fff;cursor:pointer;box-shadow:0 8px 20px color-mix(in srgb,var(--ac) 34%,transparent)}
.dsp-mic.rec{animation:dspPulse 1.2s ease-in-out infinite}
@keyframes dspPulse{50%{box-shadow:0 0 0 16px var(--ac-soft)}}
.dsp-st{font-size:13px;color:var(--tx2);margin-top:12px;min-height:20px;line-height:1.6}
.dsp-res{margin:20px auto 0;max-width:360px;background:var(--bg2);border:1px solid var(--line);border-radius:16px;padding:15px 17px}
.dsp-meter{height:8px;border-radius:4px;background:var(--line);overflow:hidden}
.dsp-meter i{display:block;height:100%;border-radius:4px;background:var(--ok)}
.dsp-res.ng .dsp-meter i{background:var(--ac)}
.dsp-n{font-size:15px;font-weight:800;margin-top:10px;color:var(--tx)}
.dsp-h{font-size:12.5px;color:var(--tx3);margin-top:5px;line-height:1.6;word-break:break-word}
.dsp-acts{display:flex;flex-wrap:wrap;gap:10px;justify-content:center;margin-top:22px}
.dsp-note{font-size:12.5px;color:var(--tx3);margin-top:16px;line-height:1.6}
.dsp-fin{padding-top:56px}
.dsp-fin-ic{width:84px;height:84px;margin:0 auto;border-radius:50%;background:color-mix(in srgb,var(--ok) 16%,transparent);color:var(--ok);display:flex;align-items:center;justify-content:center}
.dsp-fin-h{font-size:21px;font-weight:800;line-height:1.4;margin-top:22px;color:var(--tx)}
.dsp-fin-s{display:inline-flex;align-items:center;gap:6px;font-size:15px;font-weight:800;color:var(--ac);margin-top:14px}
.dsp-fin-b{font-size:14px;color:var(--tx2);margin-top:12px;line-height:1.7}
`;
  function css() { if (document.getElementById("dspCss")) return; const s = document.createElement("style"); s.id = "dspCss"; s.textContent = CSS; document.head.appendChild(s); }

  // ── ホームのカード ──
  function card() {
    css();
    const s = load(), n = nDone(s), done = n >= N;
    return `<button class="dsp-card${done ? " done" : ""}" id="dspCard" onclick="DSP.open()">
      <span class="dsp-card-ic">${ic(done ? "check" : "mic", 22)}</span>
      <span class="dsp-card-m">
        <span class="dsp-card-t" style="display:block">${esc(done ? T("doneCard") : T("t"))}</span>
        <span class="dsp-card-s" style="display:block">${esc(done ? (s.streak > 1 ? T("streak").replace("{n}", s.streak) : T("doneB")) : T("sub"))}</span>
        <span class="dsp-pips">${[0, 1, 2].map((k) => `<i class="${s.done[k] ? "on" : ""}"></i>`).join("")}</span>
      </span>
      ${done ? "" : `<span class="dsp-card-go">${esc(n ? T("cont") : T("start"))} ›</span>`}
    </button>`;
  }
  function refreshCard() { const c = document.getElementById("dspCard"); if (c) c.outerHTML = card(); }

  // ── 練習画面 ──
  let items = [], idx = 0, tried = false, recording = false, recFinal = "", recTimer = null;
  const root = () => document.getElementById("dspRoot");
  const body = () => document.getElementById("dspBody");
  function bar() {
    const s = load(), b = document.getElementById("dspBar"); if (!b) return;
    b.innerHTML = [0, 1, 2].map((k) => `<i class="${s.done[k] ? "on" : (k === idx ? "cur" : "")}"></i>`).join("");
  }
  function open() {
    css(); close(true);
    const el = document.createElement("div"); el.className = "dsp"; el.id = "dspRoot";
    el.innerHTML = `<div class="dsp-sheet" role="dialog" aria-modal="true">
      <div class="dsp-top">${esc(T("t"))}<button class="dsp-x" onclick="DSP.close()" aria-label="${esc(T("close"))}">${ic("x", 18) || "×"}</button></div>
      <div class="dsp-bar" id="dspBar"></div>
      <div class="dsp-body" id="dspBody"><p class="dsp-note">${esc(T("load"))}</p></div></div>`;
    document.body.appendChild(el);
    requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add("in")));
    ensure().then(() => {
      items = picks();
      if (!items.length) throw new Error("empty");
      const s = load(), first = s.done.indexOf(0);
      if (first < 0) { finish(); return; }
      idx = first; show();
    }).catch(() => { if (body()) body().innerHTML = `<p class="dsp-note">${esc(T("fail"))}</p>`; });
  }
  function close(now) {
    stopRec(); try { TTS.stop(); } catch (e) {}
    const el = root(); if (!el) return;
    if (now === true) { el.remove(); return; }
    el.classList.add("out"); el.classList.remove("in");
    setTimeout(() => { try { el.remove(); } catch (e) {} }, 360);
    refreshCard();
  }
  const say = () => { try { speakZh(items[idx].z); } catch (e) {} };

  function show() {
    const it = items[idx]; if (!it || !body()) return;
    tried = false; bar();
    body().innerHTML = `
      <div class="dsp-sc">${esc(tr(it.sc))}</div>
      <div class="dsp-z" id="dspZ">${esc(it.z)}</div>
      <div class="dsp-ph">${phon(it.py)}</div>
      <div class="dsp-tr">${esc(tr(it.m))}</div>
      <div><button class="btn dsp-listen" onclick="DSP.say()">${ic("volume", 17)} ${esc(T("listen"))}</button></div>
      ${isNative()
        ? `<button class="dsp-mic" id="dspMic" onclick="DSP.mic()" aria-label="${esc(T("tap"))}">${ic("mic", 34)}</button>
           <div class="dsp-st" id="dspSt">${esc(T("tap"))}</div>`
        : ""}
      <div id="dspRes"></div>
      <div class="dsp-acts" id="dspActs">${isNative() ? "" : `<button class="btn primary" onclick="DSP.said()">${esc(T("said"))}</button>`}</div>
      ${isNative() ? "" : `<p class="dsp-note">${esc(T("web"))}</p>`}`;
    body().scrollTop = 0;
    setTimeout(say, 350);
  }
  const nextLabel = () => (load().done.indexOf(0) < 0 ? T("finish") : T("next"));
  function mark() { const s = load(); s.done[idx] = 1; save(s); bar(); }
  // Web:採点なし。自分で「言った」を押す → 次へのボタンを出す(勝手に進めない)
  function said() {
    mark();
    const a = document.getElementById("dspActs");
    if (a) a.innerHTML = `<button class="btn primary" onclick="DSP.next()">${esc(nextLabel())} ›</button>`;
  }
  function next() {
    stopRec(); try { TTS.stop(); } catch (e) {}
    const s = load(), n = s.done.indexOf(0);
    if (n < 0) { finish(); return; }
    idx = n; show();
  }
  function finish() {
    const s = load();
    if (s.last !== today()) {
      s.streak = (s.last === yesterday() ? (s.streak || 0) : 0) + 1; s.last = today(); save(s);
      try { window.STAYTW_studyDone && window.STAYTW_studyDone(); } catch (e) {}
    }
    idx = -1; bar();
    if (!body()) return;
    body().innerHTML = `<div class="dsp-fin">
      <div class="dsp-fin-ic">${ic("check", 40)}</div>
      <div class="dsp-fin-h">${esc(T("doneH"))}</div>
      ${s.streak > 1 ? `<div class="dsp-fin-s">${ic("fire", 17)} ${esc(T("streak").replace("{n}", s.streak))}</div>` : ""}
      <div class="dsp-fin-b">${esc(T("doneB"))}</div>
      <div class="dsp-acts"><button class="btn primary" onclick="DSP.close()">${esc(T("close"))}</button></div>
    </div>`;
    refreshCard();
  }

  // ── 録音(App だけ。原生の音声認識に橋渡し。lessons.js と同じ流儀) ──
  function st(txt, on) {
    const b = document.getElementById("dspMic"), t = document.getElementById("dspSt");
    if (b) b.classList.toggle("rec", !!on);
    if (t) t.textContent = txt;
  }
  function stopRec() { if (!recording) return; clearTimeout(recTimer); nPost({ type: "SPEECH_STOP" }); }
  function startRec() {
    try { TTS.stop(); } catch (e) {}
    recFinal = ""; recording = true; st(T("listening"), true);
    clearTimeout(recTimer);
    recTimer = setTimeout(() => nPost({ type: "SPEECH_STOP" }), 8000);
    window.stwSpeechResult = (t, isFinal) => { if (isFinal) { if (t) recFinal = t; } else if (t) st("… " + t, true); };
    window.stwSpeechEnd = (err) => {
      recording = false; clearTimeout(recTimer);
      if (recFinal) { st(T("tap"), false); result(recFinal); return; }
      st(T(err === "not-allowed" ? "noMic" : "noHeard"), false);
      // 認識できなくても閉じ込めない:声に出したなら自分で進める
      const a = document.getElementById("dspActs");
      if (a && !tried) a.innerHTML = `<button class="btn" onclick="DSP.said()">${esc(T("said"))}</button>`;
    };
    nPost({ type: "SPEECH_START", lang: "zh-TW" });
  }
  function mic() { if (recording) stopRec(); else startRec(); }
  async function result(heard) {
    const it = items[idx]; if (!it) return;
    let r = null;
    try { await SPK.loadPyMap(); r = SPK.diff(it.z, heard); } catch (e) {}
    const sc = r ? r.score : 0, ok = sc >= 60;
    tried = true; mark();
    const z = document.getElementById("dspZ");
    if (z && r) {   // 句読点は元の文のまま、漢字だけ色を付ける
      let k = 0;
      z.innerHTML = [...it.z].map((c) => { const h = r.chars[k]; if (h && h.c === c) { k++; return `<span class="${h.hit ? "hit" : "miss"}">${esc(c)}</span>`; } return esc(c); }).join("");
    }
    const box = document.getElementById("dspRes");
    if (box) box.innerHTML = `<div class="dsp-res ${ok ? "ok" : "ng"}">
      <div class="dsp-meter"><i style="width:${sc}%"></i></div>
      <div class="dsp-n">${esc(T("score").replace("{n}", sc))}</div>
      <div class="dsp-h">${esc(T("heard"))}: ${esc(heard)}</div></div>`;
    const a = document.getElementById("dspActs");
    if (a) a.innerHTML = `<button class="btn primary" onclick="DSP.next()">${esc(nextLabel())} ›</button>`;
    st(T("again"), false);
  }

  return { card, open, close, say, said, next, mic, _result: result, _picks: picks, _ensure: ensure };
})();
if (typeof window !== "undefined") window.DSP = DSP;
