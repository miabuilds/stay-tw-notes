// StayTW — 闖關課前小劇場的角色和場景
// 2026-12-21 改版：原本的純向量圖(Mia:「太醜」)換成 ChatGPT 風格的插圖(images/v2/)。
// 角色：熊熊（b，台灣黑熊，手上一杯珍珠奶茶）、小藍（q，台灣藍鵲）。
//   每個角色 4 張對齊好的圖：n 平常／talk 張嘴／happy 笑眼／wave 揮手，外層 .tsa 切 class 就換（跟舊版一樣的 class）：
//   .talk 張嘴、.hp 笑眼、.wv 舉手揮（.bl 眨眼沒有對應圖，忽略）
// 場景：1200×900（4:3），地板大約從 70% 開始。顏色固定，不跟深淺色主題變。
const TWSkitArt = (() => {
  const V = "images/v2/";
  const FR = ["n", "talk", "happy", "wave"];
  function css() {
    if (typeof document === "undefined" || document.getElementById("tsaCss")) return;
    const st = document.createElement("style"); st.id = "tsaCss";
    st.textContent = [
      ".tsa{position:relative;display:block;width:100%;height:100%}",
      ".tsa .tsa-body{position:absolute;inset:0;transform-origin:50% 96%}",
      ".tsa img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;object-position:50% 100%;visibility:hidden;-webkit-user-drag:none;user-select:none;pointer-events:none}",
      ".tsa .f-n{visibility:visible}",
      ".tsa.talk .f-talk{visibility:visible}.tsa.talk .f-n{visibility:hidden}",
      ".tsa.wv .f-wave{visibility:visible}.tsa.wv .f-n,.tsa.wv .f-talk{visibility:hidden}",
      ".tsa.hp .f-happy{visibility:visible}.tsa.hp .f-n,.tsa.hp .f-talk,.tsa.hp .f-wave{visibility:hidden}",
      "img.tsk-bg{object-fit:cover;object-position:50% 100%}",
    ].join("\n");
    document.head.appendChild(st);
  }
  function char(key, cls) {
    css();
    return `<div class="tsa ${cls}" aria-hidden="true"><div class="tsa-body">${FR.map((f) =>
      `<img class="f-${f}" src="${V}skit-${key}-${f}.webp" alt="" decoding="async" draggable="false">`).join("")}</div></div>`;
  }
  const S = ["street", "classroom", "restaurant", "nightmarket", "room", "store", "home", "park", "farm", "shop", "station"];
  const scene = (name) => { css(); return `<img class="tsk-bg" src="${V}bg-${S.indexOf(name) >= 0 ? name : "park"}.webp" alt="" aria-hidden="true" draggable="false">`; };
  const who = (w) => (w === "q" ? char("magpie", "tsa-q") : char("bear", "tsa-b"));
  return { who, scene, scenes: S.slice() };
})();
if (typeof window !== "undefined") window.TWSkitArt = TWSkitArt;
