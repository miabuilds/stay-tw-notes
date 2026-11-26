/* StayTW — 讓切分頁像原生 App（2026-11-26 Mia：「還是很有網頁的感覺，尤其點 tab 的時候」）
 * 只包在既有的 switchPanel 外面，不改各分頁自己的程式：
 *   1) 按下去「當下」就有回饋：底部 tab 手指一碰就縮一下、亮起來（原本要等放開、等內容畫完才變色）
 *   2) 先換 tab 的亮燈，再畫內容：亮燈那一格先出現，內容重畫放到下一格
 *   3) 每個主分頁記住自己捲到哪（原本每次切換都捲回最上面）
 *   4) 再點一次目前的分頁 → 滑回最上面（iOS / Android 的共同習慣）
 *   5) 新分頁淡入＋微微上移（原本是瞬間換掉）
 *   6) 按鈕、分頁列不會被長按選字或跳出系統選單；所有按鈕按住時變淡
 *   7) 沒在看的單字總表不留在頁面裡（切分頁變慢的主因，見下面說明）
 * 關掉：localStorage.setItem("stw_nf","off") 後重新整理（出問題時的保險）。
 * 檔尾掛 window.NativeFeel（const 不會自己上 window）。
 */
(function () {
  var OFF = false; try { OFF = localStorage.getItem("stw_nf") === "off"; } catch (e) {}
  if (OFF || typeof window.switchPanel !== "function") { window.NativeFeel = { on: false }; return; }

  var MAIN = ["path", "fc", "quiz", "srs"];          // 底部四個主分頁才記捲動位置;「更多」裡的頁每次從頭看
  var pos = {};                                       // 分頁 → 上次捲到的位置
  var reduce = false; try { reduce = matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) {}

  var css = "" +
    ".bn-item{transition:color .12s ease,transform .12s ease;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}" +
    ".bn-item .bi{transition:transform .16s cubic-bezier(.3,1.5,.6,1)}" +
    ".bn-item.nf-press{transform:scale(.9)}" +
    ".bn-item.on .bi{transform:translateY(-1px) scale(1.08)}" +
    ".bn-item.on .bi svg{stroke-width:2.1}" +
    ".bn-item.on{font-weight:800}" +
    /* 新分頁進場 */
    "@keyframes nfIn{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}" +
    ".panel.nf-in{animation:nfIn .2s cubic-bezier(.2,.8,.2,1) both}" +
    /* 介面元件不給選字/長按選單;內容(例句、文章)照樣可以選 */
    ".hd,.bnav,.tools,.sheet,button{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}" +
    /* 按住變淡(原生按鈕的按壓感);disabled 的不動 */
    "button:not(:disabled):active,.sheet-item:active,.tool-btn:active{opacity:.55;transition:opacity 0s}" +
    "button,.sheet-item,.tool-btn{transition:opacity .18s ease}" +
    /* 單字表上千列:畫面外的列先不排版,捲到才排(打開那頁快很多) */
    "#vList .vcard{content-visibility:auto;contain-intrinsic-size:auto 110px}" +
    (reduce ? ".panel.nf-in{animation:none}.bn-item,.bn-item .bi{transition:none}" : "");
  var st = document.createElement("style"); st.id = "nf-css"; st.textContent = css; document.head.appendChild(st);

  function cur() { var e = document.querySelector(".panel.on"); return e ? e.id.slice(6) : ""; }
  function light(bn) { document.querySelectorAll(".bn-item").forEach(function (x) { x.classList.toggle("on", x.dataset.bn === bn); }); }

  // 7) 單字總表(#vList)一級就有上千列、近萬個元素。它就算沒顯示,瀏覽器每次切分頁都要把它重算一遍,
  //    實測切一次分頁因此多花幾百毫秒(手機更久)。改成:只有「單字表」那頁開著時才把列表畫出來,離開就清空。
  var origList = typeof window.renderList === "function" ? window.renderList : null;
  function listOn() { var e = document.getElementById("panel-list"); return !!(e && e.classList.contains("on")); }
  if (origList) {
    window.renderList = function () {
      if (listOn()) return origList.apply(this, arguments);
      var v = document.getElementById("vList"); if (v && v.firstChild) v.innerHTML = "";     // 沒在看 → 不畫,等打開那頁再畫
    };
    if (!listOn()) { var v0 = document.getElementById("vList"); if (v0) v0.innerHTML = ""; }
  }

  var orig = window.switchPanel;
  function switchPanel(p) {
    var from = cur();
    if (from) pos[from] = window.scrollY || 0;
    if (origList && from === "list" && p !== "list") { var v = document.getElementById("vList"); if (v) v.innerHTML = ""; }
    orig(p);                                           // 原本的切換(裡面會捲回最上面)
    if (origList && p === "list") { try { origList(); } catch (e) {} }
    var el = document.getElementById("panel-" + p);
    if (el && from !== p && !reduce) {
      el.classList.remove("nf-in"); void el.offsetWidth; el.classList.add("nf-in");
      el.addEventListener("animationend", function h() { el.classList.remove("nf-in"); el.removeEventListener("animationend", h); });
    }
    // 回到主分頁 → 放回上次的位置(內容高度不夠就算了);從別頁按「返回」回來也一樣
    if (from !== p && MAIN.indexOf(p) >= 0 && pos[p] > 0) {
      var y = pos[p];
      window.scrollTo(0, y);
      requestAnimationFrame(function () { if (Math.abs((window.scrollY || 0) - y) > 4) window.scrollTo(0, y); });
    }
  }
  window.switchPanel = switchPanel;

  // 底部 tab:手指一碰就回饋;放開時先亮燈、下一格再畫內容
  document.querySelectorAll(".bn-item").forEach(function (b) {
    var press = function () { b.classList.add("nf-press"); };
    var release = function () { b.classList.remove("nf-press"); };
    b.addEventListener("pointerdown", press, { passive: true });
    ["pointerup", "pointercancel", "pointerleave"].forEach(function (ev) { b.addEventListener(ev, release, { passive: true }); });
    b.onclick = function () {
      var bn = b.dataset.bn;
      if (bn === "more") { if (typeof toggleMore === "function") toggleMore(true); return; }
      if (cur() === bn) {                              // 再點一次目前的分頁
        if ((window.scrollY || 0) > 8) { window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" }); pos[bn] = 0; return; }
        window.switchPanel(bn); return;                // 已經在最上面 → 照原本的行為(重設回剛打開的樣子)
      }
      light(bn);                                       // 亮燈先畫
      requestAnimationFrame(function () { window.switchPanel(bn); });
    };
  });

  window.NativeFeel = { on: true, pos: pos };
})();
