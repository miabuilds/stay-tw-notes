// 單字卡左右滑（2026-12-21，Mia：照 StayJP 改成左右滑）
// 手勢照 StayJP flashcard.js：卡片跟著手指走、往右滑＝覚えた(known)、往左滑＝わからない(unknown)，
// 放開後飛出去、記進複習（走原本的 fcGrade）、下一張彈進來。點一下照舊翻面；按鈕、鍵盤操作都不變。
(function () {
  const T = (k, d) => { try { const v = twT(k); return v && v !== k ? v : d; } catch (e) { return d; } };
  let busy = false, justDragged = 0;

  function css() {
    if (document.getElementById("fcSwCss")) return;
    const st = document.createElement("style"); st.id = "fcSwCss";
    st.textContent = [
      "#fc{position:relative;touch-action:pan-y;user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;will-change:transform}",
      "#fc.drag{transition:none;cursor:grabbing}",
      "#fc.out{transition:transform .28s cubic-bezier(.4,.1,.7,.4),opacity .28s ease;pointer-events:none}",
      "#fc.in{animation:fcSwIn .3s cubic-bezier(.2,.8,.2,1)}",
      "@keyframes fcSwIn{from{opacity:0;transform:translate3d(0,14px,0) scale(.94)}to{opacity:1;transform:none}}",
      ".fc-stamp{position:absolute;top:20px;z-index:5;padding:5px 14px;border-radius:12px;font-size:17px;font-weight:800;letter-spacing:.04em;opacity:0;pointer-events:none;border:2px solid currentColor;background:var(--bg2)}",
      ".fc-s-yes{left:18px;transform:rotate(-12deg);color:var(--ok)}",
      ".fc-s-no{right:18px;transform:rotate(12deg);color:var(--ac)}",
      ".fc-swhint{text-align:center;font-size:12px;color:var(--tx3);margin:10px 0 0}",
      "@media (prefers-reduced-motion:reduce){#fc.in{animation:none}#fc.out{transition:opacity .2s}}",
    ].join("\n");
    document.head.appendChild(st);
  }

  function stamps(card) {
    if (card.querySelector(".fc-s-yes")) {   // 換語言時更新文字
      card.querySelector(".fc-s-yes").textContent = T("srsG1", "覚えた");
      card.querySelector(".fc-s-no").textContent = T("srsG3", "わからない");
      return;
    }
    const y = document.createElement("div"); y.className = "fc-stamp fc-s-yes"; y.textContent = T("srsG1", "覚えた");
    const n = document.createElement("div"); n.className = "fc-stamp fc-s-no"; n.textContent = T("srsG3", "わからない");
    card.appendChild(y); card.appendChild(n);
    const h = document.createElement("p"); h.className = "fc-swhint"; h.id = "fcSwHint";
    h.textContent = T("fcSwipeHint", "← わからない　スワイプで評価　覚えた →");
    card.insertAdjacentElement("afterend", h);
  }

  function answer(card, grade) {
    if (busy || typeof fcGrade !== "function") return;
    busy = true;
    const w = card.offsetWidth || 320;
    const sy = card.querySelector(".fc-s-yes"), sn = card.querySelector(".fc-s-no");
    card.classList.remove("drag", "in"); card.classList.add("out");
    if (grade === "known") { if (sy) sy.style.opacity = 1; card.style.transform = "translate3d(" + (w * 1.3) + "px,-20px,0) rotate(16deg)"; }
    else { if (sn) sn.style.opacity = 1; card.style.transform = "translate3d(" + (-w * 1.3) + "px,-20px,0) rotate(-16deg)"; }
    card.style.opacity = 0;
    setTimeout(() => {
      try { fcGrade(grade); } catch (e) {}
      card.classList.remove("out"); card.style.transition = "none"; card.style.transform = ""; card.style.opacity = "";
      if (sy) sy.style.opacity = 0; if (sn) sn.style.opacity = 0;
      void card.offsetWidth; card.style.transition = ""; card.classList.add("in");
      busy = false;
    }, 280);
  }

  function bind(card) {
    if (card.dataset.sw) return; card.dataset.sw = "1";
    let pid = null, sx = 0, sy0 = 0, dx = 0, dy = 0, drag = false, t0 = 0, raf = 0, lastX = 0, lastT = 0, vx = 0;
    const sYes = () => card.querySelector(".fc-s-yes"), sNo = () => card.querySelector(".fc-s-no");
    const paint = () => {
      raf = 0;
      const p = Math.min(1, Math.abs(dx) / 110);
      card.style.transform = "translate3d(" + dx + "px," + (dy * .2) + "px,0) rotate(" + (dx * .045) + "deg)";
      const a = sYes(), b = sNo(); if (a) a.style.opacity = dx > 0 ? p : 0; if (b) b.style.opacity = dx < 0 ? p : 0;
    };
    const reset = () => {
      card.classList.remove("drag"); card.style.transition = "transform .3s cubic-bezier(.3,1.4,.5,1)"; card.style.transform = "";
      const a = sYes(), b = sNo(); if (a) a.style.opacity = 0; if (b) b.style.opacity = 0;
      setTimeout(() => { if (!drag) card.style.transition = ""; }, 320);
    };
    card.addEventListener("pointerdown", (e) => {
      if (busy || pid !== null || (e.pointerType === "mouse" && e.button !== 0)) return;
      if (e.target.closest("button,a,input")) return;
      pid = e.pointerId; sx = lastX = e.clientX; sy0 = e.clientY; dx = dy = vx = 0; drag = false; t0 = lastT = performance.now();
      card.classList.remove("in");
    });
    card.addEventListener("pointermove", (e) => {
      if (e.pointerId !== pid) return;
      dx = e.clientX - sx; dy = e.clientY - sy0;
      const now = performance.now();
      if (now - lastT > 16) { vx = (e.clientX - lastX) / (now - lastT); lastX = e.clientX; lastT = now; }
      if (!drag && Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) {
        drag = true; card.classList.add("drag"); card.style.transition = "none";
        try { card.setPointerCapture(pid); } catch (er) {}
      }
      if (drag && !raf) raf = requestAnimationFrame(paint);
    });
    const end = (e, cancelled) => {
      if (e.pointerId !== pid) return;
      pid = null;
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
      if (!drag) return;
      drag = false; justDragged = performance.now();
      const far = Math.abs(dx) > Math.max(64, Math.min(120, card.offsetWidth * .3));
      if (performance.now() - lastT > 90) vx = 0;
      else if (lastT === t0) vx = (e.clientX - sx) / Math.max(1, performance.now() - t0);
      const fast = Math.abs(dx) > 36 && Math.abs(vx) > .45 && (vx > 0) === (dx > 0);
      if (!cancelled && (far || fast)) answer(card, dx > 0 ? "known" : "unknown");
      else reset();
    };
    card.addEventListener("pointerup", (e) => end(e, false));
    card.addEventListener("pointercancel", (e) => end(e, true));
    // 拖完放手時瀏覽器還會送一個 click → 擋掉，不然會順便翻面
    document.addEventListener("click", (e) => {
      if (performance.now() - justDragged < 350 && card.contains(e.target)) { e.stopPropagation(); e.preventDefault(); }
    }, true);
  }

  function init() {
    const card = document.getElementById("fc"); if (!card) return;
    css(); stamps(card); bind(card);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
  window.FcSwipe = { init, refresh: () => { const c = document.getElementById("fc"); if (c) stamps(c); const h = document.getElementById("fcSwHint"); if (h) h.textContent = T("fcSwipeHint", h.textContent); } };
})();
