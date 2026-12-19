/* StayTW — 量詞單元（必學基礎「量詞」節の本体）
 * データは measure.js（scripts/gen-measure.py が作る。読みは検証済み語彙から）。
 * 練習は「名詞を見て量詞を選ぶ」。選ぶ → 送出 → 解説 → 自分で次へ（自動で進めない）。
 * 誤答は MEASURE_UNIT.safe から、その名詞に使える量詞(ok)を除いて出す。
 */
const MWU = (() => {
  let grp = 1, quiz = null;
  const T = (k) => (typeof twT === "function" ? twT(k) : k);
  const esc = (s) => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const mean = (o) => { const k = (typeof twMKey === "function" ? twMKey() : "j"); return (o && (o[k] || o.e || o.j)) || ""; };
  const ph = (zy, py) => (typeof twPhPair === "function" ? twPhPair(zy, py, "｜") : esc(py));
  const say = (w) => { if (typeof speakZh === "function") speakZh(w); };
  const SPK = `<svg viewBox="0 0 24 24" class="ic" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.3 8.7a4.5 4.5 0 0 1 0 6.6"/></svg>`;
  const items = () => (typeof MEASURE_UNIT !== "undefined" ? MEASURE_UNIT.items : []);

  function css() {
    if (document.getElementById("mwuCss")) return;
    const s = document.createElement("style"); s.id = "mwuCss";
    s.textContent = `
.mwu-grp{display:flex;gap:8px;margin:0 0 16px}
.mwu-g{flex:1;background:var(--bg2);border:1px solid var(--line);border-radius:12px;padding:10px 6px;font:inherit;font-size:12.5px;color:var(--tx2);cursor:pointer;line-height:1.4}
.mwu-g b{display:block;font-size:14px;color:var(--tx)}
.mwu-g.on{border-color:var(--ac);background:var(--ac-soft,#fdf2f0)}
.mwu-g.on b{color:var(--ac)}
.mwu-list{display:grid;gap:12px}
.mwu-card{background:var(--bg2);border:1px solid var(--line);border-radius:16px;padding:16px 16px 14px}
.mwu-head{display:flex;align-items:center;gap:14px}
.mwu-ch{flex:0 0 58px;height:58px;border-radius:14px;background:var(--ac-soft,#fdf2f0);color:var(--ac);font-family:var(--serif);font-size:32px;font-weight:700;display:flex;align-items:center;justify-content:center;border:0;cursor:pointer}
.mwu-info{min-width:0;flex:1}
.mwu-rd{font-size:13.5px;color:var(--py);font-weight:600}
.mwu-m{font-size:13px;color:var(--tx2);line-height:1.55;margin-top:3px}
.mwu-ns{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px}
.mwu-n{background:var(--bg);border:1px solid var(--line);border-radius:12px;padding:9px 12px;font:inherit;color:var(--tx);cursor:pointer;text-align:left;min-width:0}
.mwu-n:active{transform:scale(.97)}
.mwu-nw{font-family:var(--serif);font-size:17px;font-weight:700;display:flex;align-items:center;gap:6px}
.mwu-nw .ic{width:14px;height:14px;color:var(--tx3);flex:0 0 auto}
.mwu-nw em{font-style:normal;color:var(--ac)}
.mwu-nr{font-size:11.5px;color:var(--py);margin-top:3px}
.mwu-nm{font-size:11.5px;color:var(--tx3);margin-top:2px}
.mwu-q{font-family:var(--serif);font-size:30px;font-weight:700;margin:16px 0 6px;letter-spacing:.04em}
.mwu-q i{font-style:normal;display:inline-block;min-width:1.5em;border-bottom:3px solid var(--ac);color:var(--ac);margin:0 .12em;line-height:1.15}
.mwu-qm{font-size:14px;color:var(--tx2);margin-bottom:20px}
.ess-opt.sel{border-color:var(--ac);background:var(--ac-soft,#fdf2f0)}
.mwu-why{font-size:13px;color:var(--tx2);margin-top:10px;line-height:1.6;text-align:left}
.mwu-why b{color:var(--tx)}
@media (max-width:380px){.mwu-ch{flex-basis:50px;height:50px;font-size:27px}.mwu-g{font-size:11.5px}}
`;
    document.head.appendChild(s);
  }

  // 節タブ(数字/量詞/時間…)は ESS 側が作った HTML をそのまま頭に置く
  function render(el, tabsHtml) {
    css(); quiz = null;
    const list = items().filter((u) => u.g === grp);
    el.innerHTML = `${tabsHtml}
      <div class="ess-note">${esc(T("ess_note_mw"))}</div>
      <div class="mwu-grp">${[1, 2, 3].map((g) =>
        `<button class="mwu-g${g === grp ? " on" : ""}" onclick="MWU.group(${g})"><b>${esc(T("mwG" + g))}</b>${esc(T("mwG" + g + "s"))}</button>`).join("")}</div>
      <div class="mwu-list">${list.map((u) => `
        <div class="mwu-card">
          <div class="mwu-head">
            <button class="mwu-ch" onclick="MWU.say('${esc(u.w)}')" aria-label="${esc(u.w)}">${esc(u.w)}</button>
            <div class="mwu-info"><div class="mwu-rd">${ph(u.zy, u.py)}</div><div class="mwu-m">${esc(mean(u.m))}</div></div>
          </div>
          <div class="mwu-ns">${u.ns.map((n) => `
            <button class="mwu-n" onclick="MWU.say('${esc(n.w)}')">
              <div class="mwu-nw">${hl(n.w, u.w)}${SPK}</div>
              <div class="mwu-nr">${ph(n.zy, n.py)}</div>
              ${mean(n.m) ? `<div class="mwu-nm">${esc(mean(n.m))}</div>` : ""}
            </button>`).join("")}</div>
        </div>`).join("")}</div>
      <div class="ess-actions"><button class="btn primary" onclick="MWU.startQuiz()">${esc(T("mwQuizBtn"))}</button></div>`;
    el._mwuTabs = tabsHtml;
  }
  // 句の中の量詞だけ色を付ける(一「杯」水)
  function hl(w, mw) { const i = w.indexOf(mw); return i < 0 ? esc(w) : esc(w.slice(0, i)) + "<em>" + esc(mw) + "</em>" + esc(w.slice(i + mw.length)); }
  const body = () => document.getElementById("essBody");
  function group(g) { grp = g; render(body(), body()._mwuTabs || ""); }

  // ── 練習:名詞 → 量詞。出題は q:1 の名詞だけ(答えがはっきり決まるもの) ──
  const TOTAL = 10;
  function pool() {
    const out = [];
    items().forEach((u) => u.ns.forEach((n) => { if (n.q) out.push({ mw: u, n }); }));
    return out;
  }
  function startQuiz() {
    const p = pool().sort(() => Math.random() - 0.5).slice(0, TOTAL);
    if (p.length < 4) return;
    quiz = { p, i: 0, ok: 0, sel: null, done: false, opts: null };
    draw();
  }
  function draw() {
    const q = quiz.p[quiz.i];
    const bad = new Set([q.mw.w, ...(q.n.ok || [])]);
    const wrong = MEASURE_UNIT.safe.filter((m) => !bad.has(m)).sort(() => Math.random() - 0.5).slice(0, 3);
    quiz.opts = [q.mw.w, ...wrong].sort(() => Math.random() - 0.5); quiz.sel = null; quiz.done = false;
    body().innerHTML = `<div class="ess-quiz">
      <div class="ess-q-prog">${quiz.i + 1} / ${quiz.p.length}　✓ ${quiz.ok}</div>
      <p class="ess-q-hint">${esc(T("mwQuizHint"))}</p>
      <div class="mwu-q">一<i>&nbsp;</i>${esc(q.n.n)}</div>
      <div class="mwu-qm">${esc(mean(q.n.m))}</div>
      <div class="ess-q-opts">${quiz.opts.map((o) =>
        `<button class="ess-opt" data-w="${esc(o)}" onclick="MWU.pick('${esc(o)}')">${esc(o)}</button>`).join("")}</div>
      <div class="ess-actions" id="mwuAct">
        <button class="btn" data-nav-back onclick="MWU.back()">${esc(T("essBack"))}</button>
        <button class="btn primary" id="mwuSubmit" disabled onclick="MWU.submit()">${esc(T("mwSubmit"))}</button></div>
      <div class="ess-q-fb" id="essFb"></div>
    </div>`;
  }
  function pick(w) {
    if (!quiz || quiz.done) return;
    quiz.sel = w;
    document.querySelectorAll(".ess-opt").forEach((b) => b.classList.toggle("sel", b.dataset.w === w));
    const s = document.getElementById("mwuSubmit"); if (s) s.disabled = false;
  }
  function submit() {
    if (!quiz || quiz.done || !quiz.sel) return;
    quiz.done = true;
    const q = quiz.p[quiz.i], ok = quiz.sel === q.mw.w;
    if (ok) quiz.ok++;
    document.querySelectorAll(".ess-opt").forEach((b) => {
      b.disabled = true; b.classList.remove("sel");
      if (b.dataset.w === q.mw.w) b.classList.add("ok");
      else if (b.dataset.w === quiz.sel) b.classList.add("ng");
    });
    const blank = document.querySelector(".mwu-q i"); if (blank) blank.textContent = q.mw.w;
    const act = document.getElementById("mwuAct"); if (act) act.style.display = "none";
    say(q.n.w);
    const picked = items().find((u) => u.w === quiz.sel);
    const last = quiz.i >= quiz.p.length - 1;
    const ic = (n) => (typeof icon === "function" ? icon(n, { size: 17 }) : "");
    document.getElementById("essFb").innerHTML = `<div class="qz-fb ${ok ? "ok" : "ng"}">
      <div style="font-weight:700;font-size:15px">${ok ? ic("check") : ic("x")} ${esc(T(ok ? "qzRight" : "qzWrong"))}</div>
      <div style="margin-top:8px"><b style="font-family:var(--serif);font-size:21px">${hl(q.n.w, q.mw.w)}</b>（${ph(q.n.zy, q.n.py)}）
        <button class="tts-btn" style="width:26px;height:26px;vertical-align:middle;margin-left:5px" onclick="MWU.say('${esc(q.n.w)}')">${SPK}</button></div>
      <div class="mwu-why"><b>${esc(q.mw.w)}</b>：${esc(mean(q.mw.m))}</div>
      ${!ok && picked ? `<div class="mwu-why" style="padding-top:9px;border-top:1px solid var(--line)">${esc(T("qzYourPick"))}<b>${esc(picked.w)}</b>：${esc(mean(picked.m))}</div>` : ""}
      <div style="margin-top:16px;text-align:center"><button class="btn primary" onclick="MWU.next()">${esc(T(last ? "essSeeResult" : "quizNext"))} ›</button></div>
    </div>`;
    document.getElementById("essFb").scrollIntoView({ block: "nearest", behavior: "smooth" });
  }
  function next() {
    quiz.i++;
    if (quiz.i >= quiz.p.length) {
      body().innerHTML = `<div class="ess-quiz"><div class="ess-done">${quiz.ok} / ${quiz.p.length}</div>
        <div class="ess-actions"><button class="btn primary" onclick="MWU.startQuiz()">${esc(T("essAgain"))}</button>
        <button class="btn" data-nav-back onclick="MWU.back()">${esc(T("essBack"))}</button></div></div>`;
    } else draw();
  }
  function back() { quiz = null; if (typeof ESS !== "undefined") ESS.go("mw"); }
  return { render, group, say, startQuiz, pick, submit, next, back };
})();
if (typeof window !== "undefined") window.MWU = MWU;   // const は window に乗らない
