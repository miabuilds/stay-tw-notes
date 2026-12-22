// 喇叭重複播放（2026-12-05 用戶許願：想重聽某幾句都要一直按）
// 設定裡選 1／2／3／5 次或「一直播」。只管「使用者自己按喇叭」那一下；自動播放、答完重念、對話播放器照舊只念一次。
// 做法：包住 TTS.speak／TTS.stop。重複中再按同一顆喇叭、按別的喇叭、按停止、換頁（各頁本來就會叫 TTS.stop）都會停。
// 這支檔案各 App 共用，要改請每一站一起改。
(function () {
  if (typeof window === "undefined" || !window.TTS || window.TTS.__rep) return;
  var TTS = window.TTS; TTS.__rep = 1;
  var KEY = "tts_repeat_n", OPTS = [1, 2, 3, 5, 0];   // 0 = 一直播
  var BTN = '.tts-btn,[onclick*="TTS.speak"],[onclick*="tkPlay"],[onclick*="speakZh"],[onclick*="LS.say"]';
  var TX = {
    zh: { label: "按喇叭重複播放", t: "{n} 次", inf: "一直播", note: "按句子或單字旁的喇叭時，自動重複念這麼多次。選「一直播」會念到你再按一次喇叭、或按「停止」為止。", stop: "停止", cnt: "第 {i} 次" },
    "zh-CN": { label: "按喇叭重复播放", t: "{n} 次", inf: "一直播", note: "按句子或单词旁的喇叭时，自动重复念这么多次。选“一直播”会念到你再按一次喇叭、或按“停止”为止。", stop: "停止", cnt: "第 {i} 次" },
    en: { label: "Repeat when I tap the speaker", t: "{n}×", inf: "Loop", note: "Tapping a speaker button plays the audio this many times. Loop keeps playing until you tap the speaker again or tap Stop.", stop: "Stop", cnt: "Play {i}" },
    ja: { label: "スピーカーを押したときのリピート", t: "{n}回", inf: "ずっと", note: "スピーカーボタンを押すと、この回数だけ繰り返し再生します。「ずっと」は、もう一度スピーカーを押すか「停止」を押すまで続きます。", stop: "停止", cnt: "{i}回目" },
    ko: { label: "스피커를 눌렀을 때 반복 재생", t: "{n}번", inf: "계속", note: "스피커 버튼을 누르면 이 횟수만큼 반복해서 들려줍니다. ‘계속’은 스피커를 다시 누르거나 ‘정지’를 누를 때까지 재생됩니다.", stop: "정지", cnt: "{i}번째" },
    vi: { label: "Lặp lại khi bấm nút loa", t: "{n} lần", inf: "Lặp mãi", note: "Khi bấm nút loa, âm thanh sẽ tự phát lại đủ số lần này. “Lặp mãi” sẽ phát cho đến khi bạn bấm loa lần nữa hoặc bấm “Dừng”.", stop: "Dừng", cnt: "Lần {i}" },
    id: { label: "Ulangi saat tombol speaker ditekan", t: "{n}×", inf: "Terus", note: "Saat tombol speaker ditekan, audio diputar sebanyak ini. “Terus” akan diputar sampai kamu menekan speaker lagi atau menekan “Stop”.", stop: "Stop", cnt: "Ke-{i}" },
    th: { label: "เล่นซ้ำเมื่อกดปุ่มลำโพง", t: "{n} ครั้ง", inf: "เล่นวน", note: "เมื่อกดปุ่มลำโพง เสียงจะเล่นซ้ำตามจำนวนครั้งนี้ “เล่นวน” จะเล่นไปเรื่อย ๆ จนกว่าจะกดลำโพงอีกครั้งหรือกด “หยุด”", stop: "หยุด", cnt: "ครั้งที่ {i}" },
  };
  function lang() {
    var l = String(document.documentElement.lang || "").toLowerCase();
    if (l === "zh-cn" || l.indexOf("zh-hans") === 0) return "zh-CN";
    var k = l.slice(0, 2);
    return TX[k] ? k : "zh";
  }
  function tx() { return TX[lang()]; }
  function getN() { try { var v = parseInt(localStorage.getItem(KEY), 10); return OPTS.indexOf(v) >= 0 ? v : 1; } catch (e) { return 1; } }
  function setN(v) { try { localStorage.setItem(KEY, String(v)); } catch (e) {} paintRow(); }

  // ── 「這一下是使用者按喇叭」的記號：click 的捕獲階段先記下，同一輪事件結束就清掉 ──
  var tap = false;
  document.addEventListener("click", function (e) {
    var el = e.target && e.target.closest && e.target.closest(BTN);
    if (!el) {
      // 重複中按了別的地方（下一題、翻卡、換頁）＝不想再聽這句了 → 停。按提示上的「停止」由它自己處理
      if (cur && !(e.target && e.target.closest && e.target.closest(".rep-pill,[data-set-rep]"))) stopAll();
      return;
    }
    tap = true; setTimeout(function () { tap = false; }, 0);
  }, true);

  var cur = null, tok = 0, gapT = 0, wdT = 0;
  var orig = TTS.speak, origStop = TTS.stop;
  function end() { tok++; cur = null; clearTimeout(gapT); clearTimeout(wdT); pill(); }
  function stopAll() { end(); try { origStop.call(TTS); } catch (e) {} }
  TTS.stop = function () { end(); return origStop.apply(TTS, arguments); };
  TTS.speak = function (text, rate, onend, vo) {
    var user = tap; tap = false;
    // 重複中再按同一顆喇叭 = 停
    if (cur && user && !onend && cur.text === text) { end(); try { origStop.call(TTS); } catch (e) {} return; }
    end();
    var total = getN();
    if (!user || onend || total === 1 || !text) return orig.call(TTS, text, rate, onend, vo);
    var my = ++tok; cur = { text: text, i: 0, total: total };
    (function play() {
      if (my !== tok || !cur) return;
      cur.i++; pill();
      // 保險：別的地方（自動播放、答完重念）直接接手播放時，這邊的結束通知不會來；等太久就自己收掉，不留一顆卡住的提示
      clearTimeout(wdT); wdT = setTimeout(function () { if (my === tok) end(); }, Math.max(15000, String(text).length * 450));
      orig.call(TTS, text, rate, function () {
        if (my !== tok || !cur) return;
        if (total && cur.i >= total) { end(); return; }
        gapT = setTimeout(play, 650);
      }, vo);
    })();
  };
  document.addEventListener("visibilitychange", function () { if (document.hidden && cur) { end(); try { origStop.call(TTS); } catch (e) {} } });

  // ── 重複中的小提示（畫面下方中間；可以按停止）──
  var CSS = ".rep-pill{position:fixed;left:50%;transform:translateX(-50%);bottom:calc(env(safe-area-inset-bottom,0px) + 84px);z-index:2147483000;display:flex;align-items:center;gap:10px;padding:7px 8px 7px 14px;border-radius:999px;background:rgba(34,34,38,.94);color:#fff;font-size:13px;line-height:1;box-shadow:0 4px 16px rgba(0,0,0,.22);white-space:nowrap;max-width:calc(100vw - 32px)}" +
    ".rep-pill svg{width:15px;height:15px;flex:none;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}" +
    ".rep-pill button{appearance:none;border:0;border-radius:999px;background:#fff;color:#222;font:inherit;font-weight:700;padding:7px 13px;cursor:pointer}" +
    ".rep-seg{flex-wrap:wrap}";
  var pillEl = null, cssDone = false;
  function css() { if (cssDone) return; cssDone = true; var s = document.createElement("style"); s.textContent = CSS; document.head.appendChild(s); }
  function pill() {
    if (!cur) { if (pillEl) { pillEl.remove(); pillEl = null; } return; }
    css();
    if (!pillEl) {
      pillEl = document.createElement("div"); pillEl.className = "rep-pill"; pillEl.setAttribute("role", "status");
      pillEl.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17 2l4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/></svg><span></span><button type="button"></button>';
      pillEl.querySelector("button").addEventListener("click", function (e) { e.stopPropagation(); end(); try { origStop.call(TTS); } catch (x) {} });
      document.body.appendChild(pillEl);
    }
    var t = tx();
    pillEl.querySelector("span").textContent = cur.total ? cur.i + " / " + cur.total : t.cnt.replace("{i}", cur.i);
    pillEl.querySelector("button").textContent = t.stop;
  }

  // ── 設定裡的那一列：插在「答完題再念一次正解」下面（各站設定頁同一個結構）──
  var rowLang = "";
  function paintRow() {
    var lab = document.getElementById("repRow"), seg = document.getElementById("repSeg"), note = document.getElementById("repNote");
    if (!lab) {
      var a = document.querySelector("[data-set-as]") || document.querySelector(".set-sec [data-set-rate]"); if (!a) return;
      var s0 = a.closest(".set-seg") || a.parentNode, after = s0;
      if (s0.nextElementSibling && s0.nextElementSibling.classList.contains("set-note")) after = s0.nextElementSibling;
      css();
      // 三個元素直接放進設定區塊（跟其他列同一層，才吃得到各站原本的 label／set-seg／set-note 樣式）
      lab = document.createElement("label"); lab.id = "repRow"; lab.style.marginTop = "12px";
      seg = document.createElement("div"); seg.id = "repSeg"; seg.className = "set-seg rep-seg";
      note = document.createElement("p"); note.id = "repNote"; note.className = "set-note";
      var par = after.parentNode, ref = after.nextSibling;
      par.insertBefore(lab, ref); par.insertBefore(seg, ref); par.insertBefore(note, ref);
    }
    var l = lang(), t = TX[l], n = getN();
    if (rowLang !== l) {
      rowLang = l;
      lab.textContent = t.label; note.textContent = t.note;
      seg.innerHTML = OPTS.map(function (v) {
        return '<button type="button" data-set-rep="' + v + '">' + (v ? t.t.replace("{n}", v) : t.inf) + "</button>";
      }).join("");
      seg.querySelectorAll("[data-set-rep]").forEach(function (b) { b.addEventListener("click", function () { setN(+b.dataset.setRep); }); });
    }
    seg.querySelectorAll("[data-set-rep]").forEach(function (b) { b.classList.toggle("on", +b.dataset.setRep === n); });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", paintRow); else paintRow();
  // 切換介面語言後，下一次點畫面時把這一列換成新語言
  document.addEventListener("click", function () { if (rowLang && rowLang !== lang()) paintRow(); }, true);

  window.TTSRepeat = { get: getN, set: setN, stop: function () { end(); try { origStop.call(TTS); } catch (e) {} }, paint: paintRow };
})();
