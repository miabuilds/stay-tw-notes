// StayTW — 闖關課前小劇場（2026-12 Mia：「StayTW 也可以像 StayJP 那樣弄小劇場」）
// 每一課開始前，熊熊（台灣黑熊）和小藍（台灣藍鵲）用這一課的單字／句型演 3～5 句，看完再進課。可跳過。
//
// 資料：data/pathskit-<lv>.js → window.TWSKIT_DATA[lv][課的 key] = { scene, title, used|focus, lines[{who,act,z,r,t,au}] }
//   r = 逐字讀音 [[拼音, 注音], …]（只算漢字，跟官方詞表對過）；t = 五語翻譯；au = audio/skit/<au>.mp3
//   劇本正本和產生方式看 scripts/skit/pathskit-build.py。資料檔是產出來的，不要手改。
// 聲音：整集先抓下來解碼（零延遲、嘴型照音量動）。右上角一顆聲音開關，用 muted（iPhone 不理 volume）。
//   不記住「關」：每次進來都是開的。背景音樂檔本身就很小聲，有人講話時再壓低。
// 上線開關：LIVE=false 的時候只有開過 ?skit=1 的瀏覽器看得到（給 Mia 核對用）；核對完改 true。
// 用法：TWSkit.on()／TWSkit.ensure(lv)／TWSkit.has(lv,key)／TWSkit.mount(box, lv, key, { onDone })／TWSkit.stop()
const TWSkit = (() => {
  const LIVE = true;
  const VER = { l1: 7 };                       // 資料檔版本；重產後 +1
  const AUDIO_V = 1;
  const GAIN = { talk: 0.22, idle: 0.6 };
  const WIN = 0.04;
  const NAMES = { b: "熊熊", q: "小藍" };
  const UI = {
    ja: { tag: "ミニドラマ", intro: "熊熊（ションション）と小藍（シャオラン）が、このレッスンの言葉で話します。先に見てからレッスンへ（約30秒）。", play: "見る", skip: "スキップしてレッスンへ", skip2: "スキップ", go: "レッスンを始める", again: "もう一度見る", words: "このレッスンの単語", pats: "このレッスンの文型", on: "音声：オン", off: "音声：オフ", snd: "音声" },
    en: { tag: "Mini skit", intro: "Xiongxiong and Xiaolan chat using this lesson's words. Watch first, then start the lesson (about 30 sec).", play: "Watch", skip: "Skip to the lesson", skip2: "Skip", go: "Start the lesson", again: "Watch again", words: "Words in this lesson", pats: "Patterns in this lesson", on: "Sound: on", off: "Sound: off", snd: "Sound" },
    ko: { tag: "미니 드라마", intro: "슝슝과 샤오란이 이번 레슨의 단어로 이야기해요. 먼저 보고 레슨을 시작하세요(약 30초).", play: "보기", skip: "건너뛰고 레슨으로", skip2: "건너뛰기", go: "레슨 시작", again: "다시 보기", words: "이번 레슨 단어", pats: "이번 레슨 문형", on: "소리: 켜짐", off: "소리: 꺼짐", snd: "소리" },
    vi: { tag: "Tiểu phẩm", intro: "Xiongxiong và Xiaolan trò chuyện bằng từ của bài này. Xem trước rồi vào bài học (khoảng 30 giây).", play: "Xem", skip: "Bỏ qua, vào bài học", skip2: "Bỏ qua", go: "Bắt đầu bài học", again: "Xem lại", words: "Từ trong bài này", pats: "Mẫu câu trong bài này", on: "Âm thanh: bật", off: "Âm thanh: tắt", snd: "Âm thanh" },
    id: { tag: "Drama mini", intro: "Xiongxiong dan Xiaolan mengobrol memakai kata-kata pelajaran ini. Tonton dulu, lalu mulai belajar (sekitar 30 detik).", play: "Tonton", skip: "Lewati, mulai belajar", skip2: "Lewati", go: "Mulai belajar", again: "Tonton lagi", words: "Kata di pelajaran ini", pats: "Pola di pelajaran ini", on: "Suara: nyala", off: "Suara: mati", snd: "Suara" },
  };
  const lang = () => { try { const l = twGetLang(); return UI[l] ? l : "en"; } catch (e) { return "en"; } };
  const U = (k) => UI[lang()][k];
  const tr = (o) => (o && (o[lang()] || o.en)) || "";
  const esc = (x) => String(x == null ? "" : x).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const ic = (n, s) => { try { return window.icon(n, { size: s || 16 }); } catch (e) { return ""; } };
  const phon = () => { try { const m = twPhMode(); return m === "py" || m === "both" ? m : "zy"; } catch (e) { return "zy"; } };
  const isHan = (c) => /[㐀-鿿〇]/.test(c);
  const loading = {};
  let cur = null, snd = true;                   // snd 不存：每次開 App 都從「開」開始

  try {
    const m = /[?&]skit=([01])/.exec(location.search);
    if (m) { if (m[1] === "1") localStorage.setItem("stw_skit", "1"); else localStorage.removeItem("stw_skit"); }
  } catch (e) {}
  function on() { if (LIVE) return true; try { return localStorage.getItem("stw_skit") === "1"; } catch (e) { return false; } }

  const data = (lv) => (window.TWSKIT_DATA && window.TWSKIT_DATA[lv]) || null;
  function ensure(lv) {
    if (data(lv)) return Promise.resolve(true);
    if (!VER[lv]) return Promise.resolve(false);
    if (!loading[lv]) loading[lv] = new Promise((res) => {
      const s = document.createElement("script");
      s.src = `data/pathskit-${lv}.js?v=${VER[lv]}`;
      s.onload = () => res(!!data(lv)); s.onerror = () => { delete loading[lv]; res(false); };
      document.head.appendChild(s);
    });
    return loading[lv];
  }
  const ep = (lv, key) => { const d = data(lv); return (d && d[key]) || null; };
  const has = (lv, key) => !!ep(lv, key);

  function css() {
    if (document.getElementById("twSkitCss")) return;
    const st = document.createElement("style"); st.id = "twSkitCss";
    st.textContent = `
.tsk{width:100%;display:flex;flex-direction:column;gap:12px}
.tsk-stage{position:relative;width:100%;max-width:440px;margin:0 auto;aspect-ratio:4/3;border-radius:22px;overflow:hidden;cursor:pointer;box-shadow:0 8px 22px rgba(0,0,0,.14);background:#BFE6FF;flex:none}
@media (max-height:700px){.tsk-stage{aspect-ratio:16/9}}
@media (max-height:600px){.tsk-stage{aspect-ratio:2/1}}
/* 小螢幕或開大字時，說明那段收掉，「看」的按鈕才不用往下滑才按得到 */
@media (max-height:640px){.tsk-info p{display:none}.tsk-info>small{margin-bottom:0}}
html[data-fs="xlarge"] .tsk-info p,html[data-fs="xxlarge"] .tsk-info p{display:none}
html[data-fs="xlarge"] .tsk-info>small,html[data-fs="xxlarge"] .tsk-info>small{margin-bottom:0}
html[data-fs="xlarge"] .tsk,html[data-fs="xxlarge"] .tsk{gap:9px}
.tsk-stage .tsk-bg{position:absolute;inset:0;width:100%;height:100%}
.tsk-cast{position:absolute;left:0;right:0;bottom:3%;height:60%;display:flex;justify-content:space-between;padding:0 8%}
.tsk-ch{position:relative;height:100%;aspect-ratio:1;transition:transform .35s cubic-bezier(.3,1.4,.5,1),filter .3s}
.tsk-body{width:100%;height:100%;transform-origin:50% 95%}
.tsk-body svg,.tsk-body .tsa{width:100%;height:100%;display:block}
.tsk-q .tsk-body{transform:scaleX(-1)}
.tsa .tsa-mo,.tsa .tsa-wu,.tsa .tsa-ec,.tsa .tsa-eb{display:none}
.tsa.talk .tsa-mo{display:inline}.tsa.talk .tsa-mc{display:none}
.tsa.wv .tsa-wu{display:inline}.tsa.wv .tsa-wd{display:none}
.tsa.hp .tsa-ec{display:inline}.tsa.hp .tsa-eo{display:none}
.tsa.bl:not(.hp) .tsa-eb{display:inline}.tsa.bl:not(.hp) .tsa-eo{display:none}
.tsa .tsa-body{animation:tskBreath 3s ease-in-out infinite}
.tsa .tsa-wave{animation:tskWave .5s ease-in-out infinite;transform-origin:102px 92px}
.tsk.paused .tsa .tsa-body,.tsk.paused .tsa .tsa-wave{animation-play-state:paused}
.tsk.playing[data-who="b"] .tsk-q,.tsk.playing[data-who="q"] .tsk-b{filter:saturate(.8) brightness(.96);transform:scale(.94)}
.tsk.playing[data-who="b"] .tsk-b,.tsk.playing[data-who="q"] .tsk-q{transform:scale(1.04)}
.tsk-b .tsk-body.hop{animation:tskHop .45s cubic-bezier(.3,1.6,.5,1)}.tsk-q .tsk-body.hop{animation:tskHopQ .45s cubic-bezier(.3,1.6,.5,1)}
.tsk-b .tsk-body.nod{animation:tskNod .4s ease}.tsk-q .tsk-body.nod{animation:tskNodQ .4s ease}
.tsk-b .tsk-body.shake{animation:tskShake .7s ease}.tsk-q .tsk-body.shake{animation:tskShakeQ .7s ease}
.tsk-b .tsk-body.think{transform:rotate(-7deg)}.tsk-q .tsk-body.think{transform:scaleX(-1) rotate(-7deg)}
.tsk-b .tsk-body.sad{transform:scaleY(.94) translateY(3%)}.tsk-q .tsk-body.sad{transform:scaleX(-1) scaleY(.94) translateY(3%)}
.tsk-body.think,.tsk-body.sad{transition:transform .3s}
.tsk-emo{position:absolute;left:50%;top:-8%;transform:translateX(-50%) scale(0);min-width:32px;height:32px;padding:0 8px;border-radius:16px;background:#fff;color:#1E2430;font:800 19px/32px system-ui,sans-serif;text-align:center;box-shadow:0 3px 8px rgba(0,0,0,.15);opacity:0;pointer-events:none;z-index:2}
.tsk-emo.on{animation:tskEmo 1.6s ease forwards}
.tsk-tag{position:absolute;left:12px;top:12px;padding:4px 11px;border-radius:99px;background:rgba(255,255,255,.9);color:#1E2430;font-size:12px;font-weight:700;max-width:60%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tsk-snd{position:absolute;right:8px;top:8px;width:44px;height:44px;border-radius:50%;border:0;background:rgba(255,255,255,.9);color:#1E2430;display:grid;place-items:center;cursor:pointer;padding:0}
.tsk-snd.off{color:#8A8F99}.tsk-snd.off::after{content:"";position:absolute;width:26px;height:2.5px;background:#E8676B;transform:rotate(-45deg);border-radius:2px}
.tsk-toast{position:absolute;right:10px;top:58px;padding:5px 11px;border-radius:99px;background:rgba(30,36,48,.82);color:#fff;font-size:12.5px;opacity:0;transition:opacity .2s;pointer-events:none;white-space:nowrap}
.tsk-toast.on{opacity:1}
.tsk-paused{position:absolute;inset:0;display:none;place-items:center;background:rgba(0,0,0,.25);color:#fff}
.tsk.paused .tsk-paused{display:grid}
.tsk-dots{display:flex;justify-content:center;gap:6px}
.tsk-dots i{width:8px;height:8px;border-radius:50%;background:var(--bd);transition:all .2s}
.tsk-dots i.on{background:var(--ac)}.tsk-dots i.cur{width:22px;border-radius:99px;background:var(--ac)}
.tsk-sub{min-height:104px;padding:14px 15px;border-radius:18px;background:var(--bg2);border:1px solid var(--bd);opacity:0;transform:translateY(6px);transition:opacity .25s,transform .25s}
.tsk-sub.on{opacity:1;transform:none}
.tsk:not(.playing) .tsk-sub{display:none}
.tsk-who{display:inline-block;font-size:12.5px;font-weight:800;padding:2px 10px;border-radius:99px;margin-bottom:8px;color:#1E2430}
.tsk-who-b{background:#E8C9A0}.tsk-who-q{background:#BBD7FF}
.tsk-z{display:flex;flex-wrap:wrap;align-items:flex-end;row-gap:6px;line-height:1.2}
.tsk-c{display:inline-flex;flex-direction:column;align-items:center;min-width:1.15em;padding:0 1.5px}
.tsk-c i{font-style:normal;font-size:11.5px;line-height:1.25;color:var(--py,var(--tx2));white-space:nowrap}
.tsk-c i.py{font-size:12px}
.tsk-c b{font-size:22px;font-weight:700;color:var(--tx)}
.tsk-w{display:inline-flex;align-items:flex-end}
.tsk-p{font-size:22px;font-weight:700;color:var(--tx);align-self:flex-end}
.tsk-hl b{background:linear-gradient(transparent 58%,rgba(255,201,60,.6) 58%)}
.tsk-tr{font-size:14px;color:var(--tx2);margin-top:8px;line-height:1.55;overflow-wrap:anywhere}
.tsk-info{padding:15px 16px;border-radius:18px;background:var(--bg2);border:1px solid var(--bd)}
.tsk-info>b{display:block;font-size:18px;margin-bottom:2px;color:var(--tx)}
.tsk-info>small{display:block;font-size:13.5px;color:var(--tx2);margin-bottom:8px;overflow-wrap:anywhere}
.tsk-info p{margin:0;font-size:14px;line-height:1.7;color:var(--tx2);overflow-wrap:anywhere}
.tsk-key{display:flex;flex-wrap:wrap;gap:8px;align-items:flex-end}
.tsk-key small{width:100%;font-size:12.5px;color:var(--tx3)}
.tsk-key .tsk-z{padding:6px 10px 5px;border-radius:12px;background:rgba(255,201,60,.2);border:1px solid rgba(255,201,60,.5)}
.tsk-key .tsk-c b{font-size:18px}
.tsk-act{display:flex;flex-direction:column;gap:8px;align-items:stretch}
.tsk-act .btn{width:100%;min-height:50px;display:flex;align-items:center;justify-content:center;gap:8px}
.tsk-skip{border:0;background:none;color:var(--tx2);font:inherit;font-size:14px;min-height:44px;padding:10px;cursor:pointer;text-decoration:underline;text-underline-offset:3px}
@keyframes tskBreath{0%,100%{transform:scale(1)}50%{transform:scale(1.012,.988)}}
@keyframes tskWave{0%,100%{transform:rotate(0)}50%{transform:rotate(-14deg)}}
@keyframes tskHop{0%,100%{transform:translateY(0)}40%{transform:translateY(-14%) scale(1.03,.97)}}
@keyframes tskHopQ{0%,100%{transform:scaleX(-1) translateY(0)}40%{transform:scaleX(-1) translateY(-14%)}}
@keyframes tskNod{0%,100%{transform:rotate(0)}50%{transform:rotate(4deg)}}
@keyframes tskNodQ{0%,100%{transform:scaleX(-1) rotate(0)}50%{transform:scaleX(-1) rotate(4deg)}}
@keyframes tskShake{0%,100%{transform:rotate(0)}20%,60%{transform:rotate(-5deg)}40%,80%{transform:rotate(5deg)}}
@keyframes tskShakeQ{0%,100%{transform:scaleX(-1) rotate(0)}20%,60%{transform:scaleX(-1) rotate(-5deg)}40%,80%{transform:scaleX(-1) rotate(5deg)}}
@keyframes tskEmo{0%{opacity:0;transform:translateX(-50%) scale(.3)}15%{opacity:1;transform:translateX(-50%) scale(1.1)}25%,80%{opacity:1;transform:translateX(-50%) scale(1)}100%{opacity:0;transform:translateX(-50%) scale(.9)}}
@media (prefers-reduced-motion:reduce){.tsk-body,.tsa .tsa-body,.tsa .tsa-wave{animation:none!important}}`;
    document.head.appendChild(st);
  }

  // 台詞 → 逐字標音。hl = 要標亮的詞（這一課的單字／句型）
  function zHtml(z, r, hl) {
    const m = phon(), chars = Array.from(z), mark = new Array(chars.length).fill(false);
    (hl || []).forEach((w) => { let from = 0, at; while (w && (at = z.indexOf(w, from)) >= 0) { const a = Array.from(z.slice(0, at)).length, n = Array.from(w).length; for (let k = 0; k < n; k++) mark[a + k] = true; from = at + w.length; } });
    let k = 0, out = "", last = -1;            // last = 上一個字在 out 裡的起點（標點要黏著它，不要自己掉到下一行）
    chars.forEach((c, i) => {
      if (!isHan(c)) {
        const pz = `<span class="tsk-p">${esc(c)}</span>`;
        if (last >= 0 && !mark[i - 1]) { out = out.slice(0, last) + `<span class="tsk-w">` + out.slice(last) + pz + `</span>`; last = -1; }
        else out += pz;
        return;
      }
      last = out.length;
      const rd = (r && r[k]) || ["", ""]; k++;
      if (mark[i] && !(i && mark[i - 1])) out += `<span class="tsk-w">`;      // 標亮的詞整個包起來，不在詞中間換行
      out += `<span class="tsk-c${mark[i] ? " tsk-hl" : ""}">${m !== "py" ? `<i>${esc(rd[1])}</i>` : ""}${m !== "zy" ? `<i class="py">${esc(rd[0])}</i>` : ""}<b>${esc(c)}</b></span>`;
      if (mark[i] && !mark[i + 1]) out += `</span>`;
    });
    return `<div class="tsk-z" lang="zh-Hant-TW">${out}</div>`;
  }
  // 結尾卡用：從台詞裡找出這個詞的讀音
  function wordHtml(sk, w) {
    for (const ln of sk.lines) {
      const at = ln.z.indexOf(w); if (at < 0) continue;
      const a = Array.from(ln.z.slice(0, at)).filter(isHan).length, n = Array.from(w).filter(isHan).length;
      return zHtml(w, ln.r.slice(a, a + n));
    }
    return "";
  }

  function mount(box, lv, key, opt) {
    stop(); css();
    const sk = ep(lv, key); if (!sk || !window.TWSkitArt) { opt.onDone(); return; }
    const S = cur = { sk, opt, i: -1, state: "title", paused: false, lv, key, box };
    const hl = sk.used || sk.focus || [];
    S.hl = hl;
    const ch = (w) => `<div class="tsk-ch tsk-${w}" data-w="${w}"><div class="tsk-emo"></div><div class="tsk-body">${TWSkitArt.who(w)}</div></div>`;
    box.innerHTML = `<div class="tsk" id="tskRoot">
        <div class="tsk-stage" id="tskStage">
          ${TWSkitArt.scene(sk.scene)}
          <div class="tsk-cast">${ch("b")}${ch("q")}</div>
          <span class="tsk-tag">${esc(U("tag"))}</span>
          <button class="tsk-snd${snd ? "" : " off"}" id="tskSnd" onclick="TWSkit.toggleSound(event)" aria-label="${esc(U("snd"))}">${ic("volume", 20)}</button>
          <span class="tsk-toast" id="tskToast"></span>
          <div class="tsk-paused">${ic("play", 30)}</div>
        </div>
        <div class="tsk-dots" id="tskDots">${sk.lines.map(() => "<i></i>").join("")}</div>
        <div class="tsk-sub" id="tskSub"></div>
        <div class="tsk-info" id="tskInfo"><b lang="zh-Hant-TW">${esc(sk.title.zh)}</b><small>${esc(tr(sk.title))}</small><p>${esc(U("intro"))}</p></div>
        <div class="tsk-act" id="tskAct"><button class="btn primary" onclick="TWSkit.play()">${ic("play", 16)}<span>${esc(U("play"))}</span></button><button class="tsk-skip" onclick="TWSkit.skip()">${esc(U("skip"))}</button></div>
      </div>`;
    S.root = document.getElementById("tskRoot");
    S.el = { b: S.root.querySelector(".tsk-b"), q: S.root.querySelector(".tsk-q") };
    document.getElementById("tskStage").addEventListener("click", (e) => { if (e.target.closest(".tsk-snd")) return; if (S.state === "playing") togglePause(); });
    blinkLoop(S, "b"); blinkLoop(S, "q");
    S.au = new Audio(); S.au.preload = "auto"; S.au.muted = !snd;
    preload(S); loadBgm(S);
    // 畫面被換掉或被藏起來（關掉闖關、切分頁）就停，不然背景音樂會一直播
    const dog = setInterval(() => { if (cur !== S) return clearInterval(dog); if (!S.root.isConnected || S.root.offsetParent === null) { clearInterval(dog); stop(); } }, 400);
    try { box.scrollTop = 0; } catch (e) {}
    try { if (window.gtag) gtag("event", "pathskit_open", { lesson: lv + ":" + key }); } catch (e) {}
  }
  const alive = (S) => cur === S && S.root && S.root.isConnected;
  function wait(S, ms) {
    return new Promise((res) => {
      let left = ms, last = Date.now();
      const tick = () => { if (!alive(S)) return res(false); const now = Date.now(); if (!S.paused) left -= now - last; last = now; if (left <= 0) return res(true); setTimeout(tick, 40); };
      tick();
    });
  }
  const svg = (w) => cur && cur.el[w] && cur.el[w].querySelector(".tsa");   // 12/21 角色改成圖片(.tsa 外框)
  function mouth(w, o) { const s = svg(w); if (s) s.classList.toggle("talk", !!o); }
  function blinkLoop(S, w) {
    const go = () => {
      if (!alive(S)) return;
      const s = svg(w);
      if (s && !S.paused && !s.classList.contains("talk")) { s.classList.add("bl"); setTimeout(() => s.classList.remove("bl"), 130); }
      setTimeout(go, 2200 + Math.random() * 2600);
    };
    setTimeout(go, 800 + Math.random() * 1400);
  }
  function fx(w, cls, ms) { const b = cur && cur.el[w] && cur.el[w].querySelector(".tsk-body"); if (!b) return; b.classList.remove(cls); void b.offsetWidth; b.classList.add(cls); if (ms) setTimeout(() => b.classList.remove(cls), ms); }
  function emo(w, t) { const e = cur.el[w].querySelector(".tsk-emo"); e.textContent = t; e.classList.remove("on"); void e.offsetWidth; e.classList.add("on"); }
  // 動作：wave 揮手、happy 跳、think 歪頭＋?、surprise 跳＋!、sad 垂頭＋…、laugh 抖＋笑眼
  function act(S, w, a) {
    const s = svg(w); if (!s) return;
    s.classList.remove("wv", "hp");
    const b = S.el[w].querySelector(".tsk-body"); b.classList.remove("think", "sad");
    if (a === "wave") { s.classList.add("wv"); setTimeout(() => s.classList.remove("wv"), 1800); }
    if (a === "happy") { fx(w, "hop", 450); s.classList.add("hp"); setTimeout(() => s.classList.remove("hp"), 1400); sfx(S, "hop"); }
    if (a === "laugh") { fx(w, "shake", 700); s.classList.add("hp"); setTimeout(() => s.classList.remove("hp"), 1400); emo(w, "♪"); }
    if (a === "think") { b.classList.add("think"); emo(w, "?"); }
    if (a === "surprise") { fx(w, "hop", 450); emo(w, "!"); sfx(S, "pop"); }
    if (a === "sad") { b.classList.add("sad"); emo(w, "…"); }
  }

  // ── 聲音 ──
  function ctx(S) { try { const AC = window.AudioContext || window.webkitAudioContext; return AC ? (S.ac = S.ac || new AC()) : null; } catch (e) { return null; } }
  function decode(S, buf) {
    return new Promise((res) => {
      const ac = ctx(S); if (!ac) return res(null);
      const ok = (ab) => {
        const d = ab.getChannelData(0), step = Math.max(1, Math.floor(ab.sampleRate * WIN)), env = [];
        for (let i = 0; i < d.length; i += step) { let s = 0; const e = Math.min(d.length, i + step); for (let k = i; k < e; k++) s += d[k] * d[k]; env.push(Math.sqrt(s / (e - i))); }
        const mx = Math.max.apply(null, env) || 1, nv = env.map((x) => x / mx), open = [];
        let run = 0, rest = 0;
        for (let i = 0; i < nv.length; i++) {
          const voiced = nv[i] > 0.08, attack = i > 0 && nv[i] > nv[i - 1] * 1.35 && nv[i] > 0.15;
          if (!voiced) { open.push(false); run = 0; rest = 0; continue; }
          if (rest > 0 && !attack) { open.push(false); rest--; continue; }
          if (run >= 3 && !attack) { open.push(false); run = 0; rest = 1; continue; }
          open.push(true); run++; rest = 0;
        }
        res({ open, dur: ab.duration });
      };
      try { const pr = ac.decodeAudioData(buf, ok, () => res(null)); if (pr && pr.catch) pr.catch(() => res(null)); } catch (e) { res(null); }
    });
  }
  function preload(S) {
    S.sk.lines.forEach((ln, idx) => {
      const p = fetch(`audio/skit/${ln.au}.mp3?v=${AUDIO_V}`).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject())).then((buf) => {
        const url = URL.createObjectURL(new Blob([buf.slice(0)], { type: "audio/mpeg" }));
        return decode(S, buf).then((d) => Object.assign({ url }, d || {}));
      }).catch(() => null);
      (S.ready = S.ready || [])[idx] = p;
      if (idx === 0) p.then((r) => { if (r && cur === S) S.first = r.url; });
    });
  }
  const BGM_LEN = 18.4615;
  function loadBgm(S) {
    const ac = ctx(S); if (!ac) return;
    S.bgmReady = fetch("audio/skit/bgm1.mp3?v=1").then((r) => (r.ok ? r.arrayBuffer() : Promise.reject())).then((buf) => new Promise((res) => { const pr = ac.decodeAudioData(buf, res, () => res(null)); if (pr && pr.catch) pr.catch(() => res(null)); })).catch(() => null);
  }
  function startBgm(S) {
    if (!S.bgmReady) return;
    S.bgmReady.then((buf) => {
      if (!buf || !alive(S) || S.bgm || S.state !== "playing") return;
      const ac = S.ac, src = ac.createBufferSource(), g = ac.createGain();
      src.buffer = buf; src.loop = true;
      const lead = Math.min(0.03, Math.max(0, buf.duration - BGM_LEN));
      src.loopStart = lead; src.loopEnd = Math.min(buf.duration, lead + BGM_LEN);
      g.gain.value = 0; src.connect(g); g.connect(ac.destination); src.start(0, lead);
      S.bgm = { src, g }; bgmLevel(S, S.bgmMode || "idle", 0.5);
    });
  }
  function bgmLevel(S, mode, tc) {
    S.bgmMode = mode; if (!S.bgm) return;
    const v = !snd || mode === "off" ? 0 : GAIN[mode] || 0;
    try { S.bgm.g.gain.setTargetAtTime(v, S.ac.currentTime, tc || 0.15); } catch (e) {}
  }
  function sfx(S, kind) {
    const ac = S.ac; if (!ac || ac.state !== "running" || !snd) return;
    try {
      const t = ac.currentTime, tone = (type, f0, f1, dur, vol, at) => {
        const o = ac.createOscillator(), g = ac.createGain(), s0 = t + (at || 0);
        o.type = type; o.frequency.setValueAtTime(f0, s0); if (f1) o.frequency.exponentialRampToValueAtTime(f1, s0 + dur);
        g.gain.setValueAtTime(0.0001, s0); g.gain.exponentialRampToValueAtTime(vol, s0 + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, s0 + dur);
        o.connect(g); g.connect(ac.destination); o.start(s0); o.stop(s0 + dur + 0.02);
      };
      if (kind === "pop") tone("sine", 520, 980, 0.09, 0.05);
      else if (kind === "hop") tone("sine", 300, 620, 0.12, 0.035);
      else if (kind === "chime") { tone("sine", 1319, 0, 0.5, 0.04); tone("sine", 1568, 0, 0.5, 0.04, 0.12); tone("sine", 2093, 0, 0.9, 0.04, 0.24); }
    } catch (e) {}
  }
  function toggleSound(ev) {
    if (ev) ev.stopPropagation();
    snd = !snd;
    const b = document.getElementById("tskSnd"); if (b) b.classList.toggle("off", !snd);
    const t = document.getElementById("tskToast");
    if (t) { t.textContent = U(snd ? "on" : "off"); t.classList.add("on"); clearTimeout(toggleSound.tm); toggleSound.tm = setTimeout(() => t.classList.remove("on"), 1600); }
    if (cur) { try { cur.au.muted = !snd; } catch (e) {} bgmLevel(cur, cur.bgmMode || "idle"); }
  }

  function say(S, idx) {
    return new Promise((res) => {
      const ln = S.sk.lines[idx], w = ln.who, au = S.au; let done = false, raf = 0, rnd = 0;
      const end = () => {
        if (done) return; done = true; cancelAnimationFrame(raf); clearInterval(rnd);
        au.onended = au.onerror = au.onplaying = null;
        if (alive(S)) mouth(w, false);
        res();
      };
      Promise.race([S.ready[idx], new Promise((r) => setTimeout(() => r(null), 4000))]).then((a) => {
        if (!alive(S)) return end();
        if (!a) {   // 音檔抓不到：不用即時語音頂替（讀音沒驗過），只顯示字幕，嘴巴固定節奏動
          rnd = setInterval(() => { if (!S.paused) { const s = svg(w); mouth(w, !(s && s.classList.contains("talk"))); } }, 140);
          wait(S, 1200 + Array.from(ln.z).length * 260).then(end); return;
        }
        const loop = () => {
          if (done || !alive(S)) return;
          if (!S.paused) mouth(w, a.open ? !!a.open[Math.floor((au.currentTime + 0.03) / WIN)] : Math.floor(au.currentTime / 0.13) % 2 === 0);
          raf = requestAnimationFrame(loop);
        };
        au.onplaying = () => { cancelAnimationFrame(raf); loop(); };
        au.onended = end; au.onerror = end;
        au.muted = !snd; au.src = a.url;
        const pp = au.play(); if (pp && pp.catch) pp.catch(() => {});
        wait(S, ((a.dur || 5) + 3) * 1000).then(end);
      });
    });
  }
  function sub(S, ln) {
    const el = document.getElementById("tskSub"); if (!el) return;
    if (!ln) { el.classList.remove("on"); el.innerHTML = ""; return; }
    el.innerHTML = `<div class="tsk-who tsk-who-${ln.who}" lang="zh-Hant-TW">${NAMES[ln.who]}</div>${zHtml(ln.z, ln.r, S.hl)}<div class="tsk-tr">${esc(tr(ln.t))}</div>`;
    el.classList.remove("on"); void el.offsetWidth; el.classList.add("on");
    try { const bx = S.box, r = el.getBoundingClientRect(), br = bx.getBoundingClientRect(); if (r.bottom > br.bottom - 8) bx.scrollTop += Math.min(r.bottom - br.bottom + 12, r.top - br.top - 8); } catch (e) {}   // 大字時字幕超出畫面就往下帶
  }
  function progress(S) {
    document.querySelectorAll("#tskDots i").forEach((d, k) => { d.classList.toggle("on", k < S.i); d.classList.toggle("cur", k === S.i); });
  }

  async function play() {
    const S = cur; if (!S || S.state === "playing") return;
    try { if (window.TTS) TTS.stop(); } catch (e) {}
    try {   // iPhone：點擊當下先靜音播一下，之後才能自動接著播下一句
      if (S.first) { const a0 = S.au; a0.muted = true; a0.src = S.first; const up = a0.play(); if (up && up.then) up.then(() => { a0.pause(); a0.currentTime = 0; a0.muted = !snd; }).catch(() => { a0.muted = !snd; }); }
      const ac = ctx(S); if (ac && ac.state === "suspended") ac.resume().catch(() => {});
    } catch (e) {}
    S.state = "playing"; S.root.classList.remove("ended"); S.root.classList.add("playing");
    document.getElementById("tskInfo").hidden = true;
    document.getElementById("tskAct").innerHTML = `<button class="tsk-skip" onclick="TWSkit.skip()">${esc(U("skip2"))}</button>`;
    startBgm(S);
    if (!(await wait(S, 400))) return;
    fx("b", "hop", 450); sfx(S, "hop"); if (!(await wait(S, 240))) return;
    fx("q", "hop", 450); sfx(S, "hop"); if (!(await wait(S, 600))) return;
    for (let i = 0; i < S.sk.lines.length; i++) {
      const ln = S.sk.lines[i]; S.i = i; progress(S);
      S.root.dataset.who = ln.who;
      if (ln.act) act(S, ln.who, ln.act); else fx(ln.who, "nod", 400);
      await Promise.race([S.ready[i], new Promise((r) => setTimeout(r, 4000))]);
      if (!alive(S)) return;
      sub(S, ln); bgmLevel(S, "talk", 0.06);
      await say(S, i);
      if (!alive(S)) return;
      bgmLevel(S, "idle", 0.4);
      if (!(await wait(S, 900))) return;
    }
    S.i = S.sk.lines.length; progress(S); delete S.root.dataset.who;
    ["b", "q"].forEach((w) => { const s = svg(w); if (s) s.classList.add("wv", "hp"); const b = S.el[w].querySelector(".tsk-body"); b.classList.remove("think", "sad"); });
    fx("b", "hop", 450); fx("q", "hop", 450); sfx(S, "chime");
    if (!(await wait(S, 600))) return;
    S.state = "ended"; S.root.classList.remove("playing"); S.root.classList.add("ended");
    bgmLevel(S, "off", 0.8);
    const info = document.getElementById("tskInfo"), list = S.sk.used || S.sk.focus || [];
    info.innerHTML = `<div class="tsk-key"><small>${esc(U(S.sk.used ? "words" : "pats"))}</small>${list.map((w) => wordHtml(S.sk, w)).join("")}</div>`;
    info.hidden = false;
    document.getElementById("tskAct").innerHTML = `<button class="btn primary" onclick="TWSkit.done()"><span>${esc(U("go"))}</span></button><button class="tsk-skip" onclick="TWSkit.replay()">${esc(U("again"))}</button>`;
    try { if (window.gtag) gtag("event", "pathskit_done", { lesson: S.lv + ":" + S.key }); } catch (e) {}
  }
  function togglePause() {
    const S = cur; if (!S) return;
    S.paused = !S.paused; S.root.classList.toggle("paused", S.paused);
    try { if (S.paused) S.au.pause(); else if (S.au.src && !S.au.ended && S.au.currentTime > 0) S.au.play().catch(() => {}); } catch (e) {}
    try { if (S.ac) { if (S.paused) S.ac.suspend(); else S.ac.resume(); } } catch (e) {}
  }
  function stop() {
    const S = cur; cur = null; if (!S) return;
    try { S.au.pause(); S.au.removeAttribute("src"); } catch (e) {}
    try { if (S.ac) S.ac.close(); } catch (e) {}
  }
  function replay() { const S = cur; if (!S) return; const { box, lv, key, opt } = S; mount(box, lv, key, opt); play(); }
  function skip() {
    const S = cur; if (!S) return;
    if (S.state !== "ended") { try { if (window.gtag) gtag("event", "pathskit_skip", { lesson: S.lv + ":" + S.key, at: S.i }); } catch (e) {} }
    const f = S.opt.onDone; stop(); f();
  }
  function done() { skip(); }
  return { on, has, ensure, mount, play, replay, skip, done, stop, toggleSound, scenes: () => (window.TWSkitArt ? TWSkitArt.scenes : []) };
})();
if (typeof window !== "undefined") window.TWSkit = TWSkit;
