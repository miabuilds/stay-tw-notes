// StayTW Study — 破音字（多音字）練習。台灣教育部讀音，逐字核對確保正確。
// 形式: { c:字, r:[ {zy, py, m:{j,e,k}, ex:[常見詞]} ... ] }  每個字至少 2 種讀音。
const POLYPHONE = [
  { c:"還", r:[
    { zy:"ㄏㄨㄢˊ", py:"huán", m:{ j:"返す・返却する", e:"to return / give back", k:"돌려주다" }, ex:["還錢","退還","歸還","償還"] },
    { zy:"ㄏㄞˊ", py:"hái", m:{ j:"まだ・さらに・やはり", e:"still / also / yet", k:"아직 · 또한" }, ex:["還是","還有","還沒","還好"] },
  ]},
  { c:"數", r:[
    { zy:"ㄕㄨˋ", py:"shù", m:{ j:"数・数字", e:"number", k:"수 · 숫자" }, ex:["數字","數學","次數","少數"] },
    { zy:"ㄕㄨˇ", py:"shǔ", m:{ j:"数える", e:"to count", k:"세다" }, ex:["數一數二","數錢","數不清"] },
  ]},
  { c:"樂", r:[
    { zy:"ㄌㄜˋ", py:"lè", m:{ j:"楽しい・喜び", e:"happy / joy", k:"즐겁다" }, ex:["快樂","娛樂","樂趣","歡樂"] },
    { zy:"ㄩㄝˋ", py:"yuè", m:{ j:"音楽", e:"music", k:"음악" }, ex:["音樂","樂器","樂團","樂曲"] },
  ]},
  { c:"重", r:[
    { zy:"ㄓㄨㄥˋ", py:"zhòng", m:{ j:"重い・重要", e:"heavy / important", k:"무겁다 · 중요" }, ex:["重要","重量","嚴重","尊重"] },
    { zy:"ㄔㄨㄥˊ", py:"chóng", m:{ j:"再び・繰り返す", e:"again / repeat", k:"다시 · 거듭" }, ex:["重複","重新","重來","重逢"] },
  ]},
  { c:"長", r:[
    { zy:"ㄔㄤˊ", py:"cháng", m:{ j:"長い・長さ", e:"long / length", k:"길다 · 길이" }, ex:["長度","長短","長期","擅長"] },
    { zy:"ㄓㄤˇ", py:"zhǎng", m:{ j:"育つ・年上・長(かしら)", e:"to grow / senior / chief", k:"자라다 · 어른 · 우두머리" }, ex:["長大","成長","校長","家長"] },
  ]},
  { c:"行", r:[
    { zy:"ㄒㄧㄥˊ", py:"xíng", m:{ j:"歩く・行う・OK", e:"to walk / do / OK", k:"걷다 · 하다 · 괜찮다" }, ex:["行走","旅行","流行","不行"] },
    { zy:"ㄏㄤˊ", py:"háng", m:{ j:"(業種・列)行", e:"row / trade / firm", k:"줄 · 업종 · 상점" }, ex:["銀行","行業","內行","一行"] },
  ]},
  { c:"種", r:[
    { zy:"ㄓㄨㄥˇ", py:"zhǒng", m:{ j:"種類・タネ", e:"kind / seed", k:"종류 · 씨" }, ex:["種類","一種","品種","種子"] },
    { zy:"ㄓㄨㄥˋ", py:"zhòng", m:{ j:"(作物を)植える", e:"to plant / grow", k:"심다" }, ex:["種田","種植","種菜","栽種"] },
  ]},
  { c:"差", r:[
    { zy:"ㄔㄚ", py:"chā", m:{ j:"違い・差", e:"difference", k:"차이" }, ex:["差別","差異","差距","誤差"] },
    { zy:"ㄔㄚˋ", py:"chà", m:{ j:"劣る・足りない", e:"poor / lacking", k:"떨어지다 · 모자라다" }, ex:["差不多","很差","差一點"] },
    { zy:"ㄔㄞ", py:"chāi", m:{ j:"出張・任務", e:"errand / dispatch", k:"출장 · 임무" }, ex:["出差","差事","差遣"] },
  ]},
  { c:"好", r:[
    { zy:"ㄏㄠˇ", py:"hǎo", m:{ j:"よい・大丈夫", e:"good / fine", k:"좋다" }, ex:["好的","很好","好嗎","好吃"] },
    { zy:"ㄏㄠˋ", py:"hào", m:{ j:"好む・~を好きだ", e:"to like / be fond of", k:"좋아하다 · 애호" }, ex:["愛好","嗜好","好奇","好客"] },
  ]},
  { c:"為", r:[
    { zy:"ㄨㄟˊ", py:"wéi", m:{ j:"~になる・~とする", e:"to be / to act as", k:"되다 · ~로 삼다" }, ex:["成為","認為","以為","行為"] },
    { zy:"ㄨㄟˋ", py:"wèi", m:{ j:"~のため", e:"for / because of", k:"~을 위해 · 때문에" }, ex:["因為","為了","為什麼","為此"] },
  ]},
  { c:"教", r:[
    { zy:"ㄐㄧㄠ", py:"jiāo", m:{ j:"(動詞)教える", e:"to teach (verb)", k:"가르치다" }, ex:["教書","教中文","教我"] },
    { zy:"ㄐㄧㄠˋ", py:"jiào", m:{ j:"教育・宗教(名詞)", e:"education / religion (noun)", k:"교육 · 종교" }, ex:["教育","教室","宗教","教練"] },
  ]},
  { c:"中", r:[
    { zy:"ㄓㄨㄥ", py:"zhōng", m:{ j:"真ん中・中", e:"middle / center", k:"가운데 · 중" }, ex:["中間","中國","中午","中文"] },
    { zy:"ㄓㄨㄥˋ", py:"zhòng", m:{ j:"当たる・命中", e:"to hit / win", k:"맞히다 · 당첨" }, ex:["中獎","中毒","命中","中風"] },
  ]},
  { c:"傳", r:[
    { zy:"ㄔㄨㄢˊ", py:"chuán", m:{ j:"伝える・伝わる", e:"to pass on / spread", k:"전하다 · 퍼지다" }, ex:["傳統","傳說","宣傳","傳達"] },
    { zy:"ㄓㄨㄢˋ", py:"zhuàn", m:{ j:"伝記", e:"biography", k:"전기(傳記)" }, ex:["傳記","自傳","列傳"] },
  ]},
  { c:"曲", r:[
    { zy:"ㄑㄩ", py:"qū", m:{ j:"曲がる・曲がっている", e:"bent / crooked", k:"굽다 · 구부러지다" }, ex:["彎曲","曲折","曲線","扭曲"] },
    { zy:"ㄑㄩˇ", py:"qǔ", m:{ j:"曲・歌", e:"song / tune", k:"곡 · 노래" }, ex:["歌曲","樂曲","作曲","曲子"] },
  ]},
  { c:"假", r:[
    { zy:"ㄐㄧㄚˇ", py:"jiǎ", m:{ j:"偽の・仮の", e:"false / fake", k:"거짓 · 가짜" }, ex:["假的","真假","假裝","假設"] },
    { zy:"ㄐㄧㄚˋ", py:"jià", m:{ j:"休み・休暇", e:"holiday / leave", k:"휴가 · 방학" }, ex:["放假","請假","假期","暑假"] },
  ]},
  { c:"空", r:[
    { zy:"ㄎㄨㄥ", py:"kōng", m:{ j:"空(そら)・空っぽ", e:"sky / empty", k:"하늘 · 비다" }, ex:["空氣","天空","空間","太空"] },
    { zy:"ㄎㄨㄥˋ", py:"kòng", m:{ j:"空き・暇", e:"free time / vacancy", k:"틈 · 여가" }, ex:["有空","空閒","空位","抽空"] },
  ]},
  { c:"少", r:[
    { zy:"ㄕㄠˇ", py:"shǎo", m:{ j:"少ない・減らす", e:"few / less", k:"적다 · 줄이다" }, ex:["少冰","少一點","減少","不少"] },
    { zy:"ㄕㄠˋ", py:"shào", m:{ j:"若い", e:"young", k:"젊다" }, ex:["少年","少女","少爺"] },
  ]},
  { c:"得", r:[
    { zy:"ㄉㄜˊ", py:"dé", m:{ j:"得る", e:"to obtain", k:"얻다" }, ex:["得到","獲得","得意"] },
    { zy:"ㄉㄟˇ", py:"děi", m:{ j:"~しなければならない", e:"must / have to", k:"~해야 한다" }, ex:["得走了","得去","總得"] },
    { zy:"˙ㄉㄜ", py:"de", m:{ j:"(助詞)動作の程度", e:"(particle) degree", k:"(조사)" }, ex:["跑得快","做得好"] },
  ]},
  { c:"便", r:[
    { zy:"ㄅㄧㄢˋ", py:"biàn", m:{ j:"便利・~するとすぐ", e:"convenient", k:"편리 · 곧" }, ex:["方便","便利","便當","隨便"] },
    { zy:"ㄆㄧㄢˊ", py:"pián", m:{ j:"(便宜=)安い", e:"cheap (便宜)", k:"싸다(便宜)" }, ex:["便宜"] },
  ]},
  { c:"分", r:[
    { zy:"ㄈㄣ", py:"fēn", m:{ j:"分ける・分(時間/点)", e:"to divide / minute / point", k:"나누다 · 분 · 점" }, ex:["分鐘","十分","分開","分數"] },
    { zy:"ㄈㄣˋ", py:"fèn", m:{ j:"分・身分・縁", e:"share / status / bond", k:"몫 · 신분 · 인연" }, ex:["身分","部分","緣分","水分"] },
  ]},
  { c:"相", r:[
    { zy:"ㄒㄧㄤ", py:"xiāng", m:{ j:"互いに・相", e:"mutual / each other", k:"서로 · 상" }, ex:["互相","相同","相信","相關"] },
    { zy:"ㄒㄧㄤˋ", py:"xiàng", m:{ j:"写真・姿", e:"photo / appearance", k:"사진 · 모습" }, ex:["照相","相片","長相","相機"] },
  ]},
  { c:"都", r:[
    { zy:"ㄉㄡ", py:"dōu", m:{ j:"すべて・みんな", e:"all / both", k:"모두 · 다" }, ex:["都是","都有","全都"] },
    { zy:"ㄉㄨ", py:"dū", m:{ j:"みやこ・都市", e:"capital / metropolis", k:"수도 · 도시" }, ex:["首都","都市"] },
  ]},
  { c:"覺", r:[
    { zy:"ㄐㄩㄝˊ", py:"jué", m:{ j:"感じる・~と思う", e:"to feel / sense", k:"느끼다" }, ex:["覺得","感覺","發覺","知覺"] },
    { zy:"ㄐㄧㄠˋ", py:"jiào", m:{ j:"眠り(睡覺)", e:"sleep (睡覺)", k:"잠(睡覺)" }, ex:["睡覺","午覺"] },
  ]},
  { c:"調", r:[
    { zy:"ㄉㄧㄠˋ", py:"diào", m:{ j:"調子・(異動)調べる", e:"tune / to investigate / transfer", k:"가락 · 조사" }, ex:["音調","聲調","調查","強調"] },
    { zy:"ㄊㄧㄠˊ", py:"tiáo", m:{ j:"整える・調整", e:"to adjust / mix", k:"조절하다" }, ex:["調整","調節","協調","空調"] },
  ]},
  { c:"難", r:[
    { zy:"ㄋㄢˊ", py:"nán", m:{ j:"難しい", e:"difficult", k:"어렵다" }, ex:["困難","難過","難得","很難"] },
    { zy:"ㄋㄢˋ", py:"nàn", m:{ j:"災難・被災", e:"disaster / trouble", k:"재난" }, ex:["災難","難民","苦難"] },
  ]},
];
if (typeof window !== "undefined") window.POLYPHONE = POLYPHONE;

// ── 練習模組 ──
const POLY = (() => {
  let deck = [], qi = 0, score = 0, total = 0;
  const box = () => document.getElementById("polyBox");
  const shuf = a => a.map(x => [Math.random(), x]).sort((p, q) => p[0] - q[0]).map(p => p[1]);

  // ── 収藏（破音字ごと。localStorage "stw_poly_fav" = 字の配列）──
  const PF_KEY = "stw_poly_fav";
  const pfGet = () => { try { return JSON.parse(localStorage.getItem(PF_KEY)) || []; } catch (e) { return []; } };
  const pfHas = c => pfGet().includes(c);
  function pfToggle(c) { const a = pfGet(), i = a.indexOf(c); if (i >= 0) a.splice(i, 1); else a.push(c); try { localStorage.setItem(PF_KEY, JSON.stringify(a)); } catch (e) {} return i < 0; }
  const favBtn = c => `<button class="poly-fav-btn" onclick="event.stopPropagation();POLY.fav('${c}')" aria-label="収藏" style="background:none;border:none;cursor:pointer;font-size:20px;padding:2px 6px;color:${pfHas(c) ? "var(--ac)" : "var(--tx3)"}">${pfHas(c) ? "★" : "♡"}</button>`;
  // 破音字1字の詳細（読音ごとに zy/py/意味/例詞<svg viewBox="0 0 24 24" class="ic"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.3 8.7a4.5 4.5 0 0 1 0 6.6"/></svg>）＋収藏ボタン。
  function polyDetail(p) {
    const mk = twMKey();
    const rows = p.r.map(r => `<div class="poly-r">
      <div class="poly-r-h"><b>${r.zy}</b> <span style="color:var(--tx3)">${r.py}</span> — ${r.m[mk] || r.m.e || r.m.j}</div>
      <div class="poly-r-ex">${r.ex.map(w => `<button class="poly-ex" onclick="POLY.say('${w}','${p.c}','${r.py}')">${w} <svg viewBox="0 0 24 24" class="ic"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.3 8.7a4.5 4.5 0 0 1 0 6.6"/></svg></button>`).join("")}</div></div>`).join("");
    return `<div class="poly-card"><div class="poly-card-h"><b style="font-size:26px">${p.c}</b>${favBtn(p.c)}</div>${rows}</div>`;
  }
  // 一覧 / 収藏だけ。fav=true で収藏のみ。
  let _listFav = false;
  function list(fav) {
    _listFav = !!fav;
    const arr = fav ? POLYPHONE.filter(p => pfHas(p.c)) : POLYPHONE;
    const body = arr.length ? arr.map(polyDetail).join("") : `<p style="color:var(--tx2);text-align:center;margin:30px 12px">${twT("polyFavEmpty")}</p>`;
    box().innerHTML = `<div class="aq-wrap"><div class="poly-list-top">
      <button class="btn" data-nav-back onclick="POLY.home()">‹ ${twT("polyTitle")}</button>
      <div class="poly-seg"><button class="${!fav ? "on" : ""}" onclick="POLY.list(false)">${twT("polyAll")} (${POLYPHONE.length})</button><button class="${fav ? "on" : ""}" onclick="POLY.list(true)">★ ${pfGet().length}</button></div>
    </div><div class="poly-list">${body}</div></div>`;
  }
  function fav(c) {
    const now = pfToggle(c);
    if (typeof showToast === "function") showToast(now ? twT("favAdded") : twT("favRemoved"));
    // 表示中のボタンを更新（一覧なら再描画、詳解ならその場更新）
    document.querySelectorAll(".poly-fav-btn").forEach(b => { if ((b.getAttribute("onclick") || "").indexOf("'" + c + "'") >= 0) { b.textContent = pfHas(c) ? "★" : "♡"; b.style.color = pfHas(c) ? "var(--ac)" : "var(--tx3)"; } });
    const lt = document.querySelector(".poly-list-top"); if (lt) list(_listFav);   // 収藏一覧は件数・絞り込みを更新
  }

  function home() {
    box().innerHTML = `<div class="poly-home">
      <div class="poly-hero">破</div>
      <h2 class="poly-h">${twT("polyTitle")}</h2>
      <p class="poly-sub">${twT("polySub")}</p>
      <button class="btn primary" onclick="POLY.start()">${twT("polyStart")}</button>
      <div class="poly-home-links">
        <button class="btn" onclick="POLY.list(false)">${twT("polyAll")} (${POLYPHONE.length})</button>
        <button class="btn" onclick="POLY.list(true)">★ ${twT("polySaved")} (${pfGet().length})</button>
      </div>
      ${(typeof WrongBook!=="undefined" && WrongBook.forLevel("poly").length) ? `<div><button class="wb-link" onclick="openWrongBook('poly')">${twT("wbReview")} (${WrongBook.forLevel("poly").length})</button></div>` : ""}
    </div>`;
  }
  function render() { home(); }

  function start() {
    // 每題:挑一個字、挑一個讀音、用該讀音的一個常見詞出題
    const items = shuf(POLYPHONE.filter(p => p.r.length >= 2)).slice(0, 12).map(p => {
      const ri = Math.floor(Math.random() * p.r.length);
      const word = p.r[ri].ex[Math.floor(Math.random() * p.r[ri].ex.length)];
      return { p, ri, word, opts: shuf(p.r.map((r, i) => i)) };
    });
    deck = items; qi = 0; score = 0; total = items.length;
    q();
  }
  function q() {
    if (qi >= deck.length) return done();
    const it = deck[qi], p = it.p;
    const wordHtml = it.word.split("").map(ch => ch === p.c ? `<b class="poly-hi">${ch}</b>` : ch).join("");
    box().innerHTML = `<div class="aq-wrap">
      <div style="font-size:13px;color:var(--tx3);display:flex;justify-content:space-between;align-items:center">${qi+1} / ${deck.length}　✓ ${score}<button class="btn sm" data-nav-back onclick="POLY.home()" aria-label="close">✕</button></div>
      <div class="poly-word" onclick="POLY.say('${it.word}','${p.c}','${p.r[it.ri].py}')">${wordHtml} <button class="tts-btn" style="width:30px;height:30px;font-size:13px" onclick="event.stopPropagation();POLY.say('${it.word}','${p.c}','${p.r[it.ri].py}')"><svg viewBox="0 0 24 24" class="ic"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.3 8.7a4.5 4.5 0 0 1 0 6.6"/></svg></button></div>
      <div class="ex-prompt">${twT("polyAsk").replace("%c", p.c)}</div>
      <div class="qz-opts zy" id="polyOpts">${it.opts.map(oi => `<button class="qz-opt" data-i="${oi}" data-ok="${oi===it.ri}" onclick="POLY.answer(${oi})">${p.r[oi].zy}</button>`).join("")}</div>
      <div id="polyFb"></div></div>`;
  }
  function answer(oi) {
    const it = deck[qi], p = it.p, mk = twMKey(), ok = oi === it.ri;
    document.querySelectorAll("#polyOpts .qz-opt").forEach(b => { b.disabled = true; if (b.dataset.ok === "true") b.classList.add("ok"); });
    if (ok) score++;
    else {
      document.querySelectorAll("#polyOpts .qz-opt")[it.opts.indexOf(oi)].classList.add("ng");
      if (typeof WrongBook !== "undefined") WrongBook.add({ type: "poly", lv: "poly", word: it.word, q: it.word, correct: p.c + "＝" + p.r[it.ri].zy + "（" + p.r[it.ri].py + "）", detail: (p.r[it.ri].m[mk] || p.r[it.ri].m.j) });
    }
    // 詳解:列出這個字的所有讀音 + 例詞 + <svg viewBox="0 0 24 24" class="ic"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.3 8.7a4.5 4.5 0 0 1 0 6.6"/></svg>
    const rows = p.r.map((r, i) => `<div class="poly-r ${i===it.ri?'cur':''}">
      <div class="poly-r-h"><b>${r.zy}</b> <span style="color:var(--tx3)">${r.py}</span> — ${r.m[mk] || r.m.j}</div>
      <div class="poly-r-ex">${r.ex.map(w => `<button class="poly-ex" onclick="POLY.say('${w}','${p.c}','${r.py}')">${w} <svg viewBox="0 0 24 24" class="ic"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.3 8.7a4.5 4.5 0 0 1 0 6.6"/></svg></button>`).join("")}</div></div>`).join("");
    document.getElementById("polyFb").innerHTML = `<div class="qz-fb ${ok?'ok':'ng'}">
      <div style="font-weight:700;font-size:15px">${ok ? icon("check",{size:17}) : icon("x",{size:17})} ${ok ? twT("qzRight") : twT("qzWrong")}</div>
      <div style="margin:8px 0 4px">${twT("polyIn").replace("%w", it.word)}<b style="font-size:20px">${p.c}</b> ＝ <b style="font-size:20px;color:var(--ac)">${p.r[it.ri].zy}</b>（${p.r[it.ri].py}）${favBtn(p.c)}</div>
      <div style="text-align:left;margin-top:10px">${rows}</div>
      <div style="margin-top:14px"><button class="btn primary" onclick="POLY.next()">${twT("quizNext")} ›</button></div></div>`;
    say(it.word, p.c, p.r[it.ri].py);
  }
  function next() { qi++; q(); }
  function done() {
    const nWrong = (typeof WrongBook !== "undefined") ? WrongBook.forLevel("poly").length : 0;
    box().innerHTML = `<div class="aq-wrap"><p style="color:var(--tx2);margin:26px 0 8px">${twT("quizDone")}</p>
      <div class="qz-big">${score} / ${total}</div>
      <div style="margin-top:20px;display:flex;gap:10px;justify-content:center;flex-wrap:wrap">
        <button class="btn primary" onclick="POLY.start()">${twT("quizRetry")}</button>
        <button class="btn" onclick="POLY.render()">${twT("startOver")||"OK"}</button></div>
      ${nWrong?`<div><button class="wb-link" onclick="openWrongBook('poly')">${twT("wbReview")} (${nWrong})</button></div>`:""}</div>`;
  }
  // 破音字要唸對:走 /api/tts,並把「該字的檢証済み読音」用 force 強制(SSML phoneme)。失敗退回瀏覽器音。
  // py(注音資料の diacritic 拼音,例"děi")→ Google phoneme 用の番号調("dei3")。
  function toneNum(py) {
    if (!py) return "";
    const T = { "̄": 1, "́": 2, "̌": 3, "̀": 4 };
    let tone = 5, base = "";
    for (const ch of String(py).normalize("NFD")) { if (T[ch]) tone = T[ch]; else base += ch; }
    base = base.normalize("NFC").toLowerCase().replace(/ü/g, "v").replace(/['’]/g, "");
    return base ? base + tone : "";
  }
  let _pa = null;
  async function say(w, ch, py) {
    const force = (ch && py) ? [{ c: ch, py: toneNum(py) }] : undefined;
    try {
      const r = await fetch("/api/tts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: w, force }) });
      if (r.ok) { const d = await r.json(); if (d.audio) { if (!_pa) _pa = new Audio(); _pa.src = "data:audio/mp3;base64," + d.audio; _pa.play().catch(() => { if (typeof speakZh === "function") speakZh(w); }); return; } }
    } catch (e) {}
    if (typeof speakZh === "function") speakZh(w);
  }
  return { render, home, start, q, answer, next, say, list, fav };
})();
if (typeof window !== "undefined") window.POLY = POLY;
if (typeof window !== "undefined") window.POLYPHONE = POLYPHONE;

// ── 文章裡點單一個字時用：字典只收一個讀音，文章裡念另一個音時，照「字＋注音」查這裡的意思。
//    (POLYPHONE 已有的字不用重複寫；注音的輕聲符號一律放前面)
const POLY_SENSE = {
  "著": { "˙ㄓㄜ": { j:"〜ている（動作・状態の持続）", e:"-ing; marks an ongoing action or state", k:"~하고 있다 (동작·상태의 지속)" },
          "ㄓㄨㄛˊ": { j:"着る・身につける（穿著）", e:"to wear; attire (穿著)", k:"입다 · 옷차림 (穿著)" } },
  "地": { "ㄉㄧˋ": { j:"土地・場所・地面", e:"land; place; ground", k:"땅 · 장소" },
          "˙ㄉㄜ": { j:"(形容詞＋地)副詞を作る助詞", e:"adverbial particle (like -ly)", k:"부사를 만드는 조사" } },
  "和": { "ㄏㄜˊ": { j:"〜と；穏やか・平和（台湾では接続詞を ㄏㄢˋ とも読む）", e:"and; harmony, peace (the word for “and” is also read ㄏㄢˋ in Taiwan)", k:"~와; 평화 (대만에서는 접속사를 ㄏㄢˋ로도 읽음)" } },
  "的": { "ㄉㄧˋ": { j:"的（まと）・目的", e:"target; aim (目的)", k:"과녁 · 목적" } },
  "了": { "ㄌㄧㄠˇ": { j:"終わる；(動詞＋不了)〜しきれない；了解", e:"to finish; (verb + 不了) cannot; to understand (了解)", k:"끝내다; (동사+不了) ~할 수 없다; 이해" } },
  "吧": { "ㄅㄚ": { j:"バー（酒吧）", e:"bar (酒吧)", k:"바 (酒吧)" } },
  "啦": { "ㄌㄚ": { j:"(啦啦隊)チアリーダー", e:"(啦啦隊) cheerleading squad", k:"(啦啦隊) 치어리더" } },
  "幾": { "ㄐㄧ": { j:"ほとんど（幾乎）", e:"almost (幾乎)", k:"거의 (幾乎)" } },
  "甚": { "ㄕㄣˋ": { j:"非常に；〜さえ（甚至）", e:"very; even (甚至)", k:"매우; 심지어 (甚至)" } },
  "應": { "ㄧㄥˋ": { j:"応じる・応える（供應・答應・應援）", e:"to respond; to answer (供應, 答應)", k:"응하다 · 대답하다" } },
  "盛": { "ㄕㄥˋ": { j:"盛ん・盛大", e:"flourishing; grand", k:"성대하다 · 번성하다" } },
  "陸": { "ㄌㄨˋ": { j:"陸・大陸；続々と（陸續）", e:"land; one after another (陸續)", k:"육지; 잇따라 (陸續)" } },
  "當": { "ㄉㄤˋ": { j:"〜とみなす；その（當天＝当日）", e:"to treat as; that very (當天 = that day)", k:"~로 여기다; 바로 그 (當天)" } },
  "處": { "ㄔㄨˇ": { j:"処理する；付き合う（相處）", e:"to handle; to get along (相處)", k:"처리하다; 지내다 (相處)" } },
  "切": { "ㄑㄧㄝˋ": { j:"切実・身近（親切・真切）；すべて（一切）", e:"close; earnest (親切); all (一切)", k:"간절하다 · 친절; 모든 (一切)" } },
  "弄": { "ㄌㄨㄥˋ": { j:"路地（巷弄）", e:"lane; alley (巷弄)", k:"골목 (巷弄)" } },
  "累": { "ㄌㄟˇ": { j:"積み重ねる（累積）", e:"to accumulate (累積)", k:"쌓다 (累積)" } },
  "挑": { "ㄊㄧㄠˇ": { j:"挑む・挑発する（挑戰）", e:"to challenge; to provoke (挑戰)", k:"도전하다 (挑戰)" } },
  "倒": { "ㄉㄠˋ": { j:"注ぐ・捨てる；逆さ・逆に", e:"to pour; to dump; upside down, reverse", k:"따르다 · 버리다; 거꾸로" } },
  "角": { "ㄐㄩㄝˊ": { j:"役・役柄（角色）", e:"role (角色)", k:"역할 (角色)" } },
  "背": { "ㄅㄟ": { j:"背負う（背包＝リュック）", e:"to carry on one’s back (背包 = backpack)", k:"짊어지다 (背包 = 배낭)" } },
  "率": { "ㄕㄨㄞˋ": { j:"率いる；率直", e:"to lead; frank (直率)", k:"이끌다; 솔직하다" } },
  "沒": { "ㄇㄛˋ": { j:"沈む・現れては消える（出沒・沒落）", e:"to sink; to disappear (出沒, 沒落)", k:"가라앉다 · 사라지다 (出沒 · 沒落)" } },
  "繫": { "ㄒㄧˋ": { j:"つなぐ・保つ（維繫）", e:"to connect; to maintain (維繫)", k:"잇다 · 유지하다 (維繫)" } },
  "炮": { "ㄆㄠˋ": { j:"爆竹（鞭炮）；大砲", e:"firecracker (鞭炮); cannon", k:"폭죽 (鞭炮); 대포" } },
  "將": { "ㄐㄧㄤˋ": { j:"将・武将", e:"general; commander", k:"장수" } },
  "要": { "ㄧㄠ": { j:"要求する（要求）", e:"to demand (要求)", k:"요구하다 (要求)" } },
  "晃": { "ㄏㄨㄤˋ": { j:"揺れる（搖晃）", e:"to sway; to shake (搖晃)", k:"흔들리다 (搖晃)" } },
  "比": { "ㄅㄧˋ": { j:"(比比皆是)至る所にある", e:"(比比皆是) to be everywhere", k:"(比比皆是) 어디에나 있다" } },
  "撒": { "ㄙㄚˇ": { j:"まく・振りかける", e:"to sprinkle; to scatter", k:"뿌리다" } },
  "結": { "ㄐㄧㄝ": { j:"(結實)丈夫だ；実を結ぶ", e:"(結實) sturdy; to bear fruit", k:"(結實) 튼튼하다; 열매를 맺다" } },
  "答": { "ㄉㄚ": { j:"(答應)承諾する・返事をする", e:"(答應) to agree; to respond", k:"(答應) 승낙하다" } },
  "露": { "ㄌㄨˋ": { j:"露；屋外の（露天）", e:"dew; open-air (露天)", k:"이슬; 노천 (露天)" } },
  "省": { "ㄒㄧㄥˇ": { j:"省みる（反省）", e:"to reflect on oneself (反省)", k:"반성하다 (反省)" } },
  "稍": { "ㄕㄠˋ": { j:"(稍息)休め（号令）", e:"(稍息) “at ease” (drill command)", k:"(稍息) 쉬어 (구령)" } },
  "磅": { "ㄆㄤˊ": { j:"(磅礴)雄大だ", e:"(磅礴) majestic", k:"(磅礴) 웅장하다" } },
  "橫": { "ㄏㄥˋ": { j:"横暴だ（蠻橫）", e:"overbearing; unruly (蠻橫)", k:"횡포하다 (蠻橫)" } },
  "盡": { "ㄐㄧㄣˇ": { j:"できる限り（盡量・想盡辦法）", e:"as … as possible; to the utmost (盡量)", k:"가능한 한 (盡量)" } },
  "漂": { "ㄆㄧㄠˋ": { j:"(漂亮)きれいだ", e:"(漂亮) pretty", k:"(漂亮) 예쁘다" } },
  "號": { "ㄏㄠˊ": { j:"泣き叫ぶ（哀號）", e:"to wail (哀號)", k:"울부짖다 (哀號)" } },
  "喝": { "ㄏㄜˋ": { j:"大声で叫ぶ（吆喝）", e:"to shout (吆喝)", k:"외치다 (吆喝)" } },
  "縫": { "ㄈㄥˋ": { j:"すき間・縫い目（縫隙）", e:"gap; seam (縫隙)", k:"틈 · 솔기 (縫隙)" } },
  "擔": { "ㄉㄢˋ": { j:"荷・重荷（重擔）", e:"load; burden (重擔)", k:"짐 · 부담 (重擔)" } },
  "與": { "ㄩˋ": { j:"参加する（參與）", e:"to take part in (參與)", k:"참여하다 (參與)" } },
  "更": { "ㄍㄥ": { j:"変える・新しくする（更新）", e:"to change; to renew (更新)", k:"바꾸다 · 갱신하다 (更新)" } },
  "勁": { "ㄐㄧㄣˋ": { j:"力・こし（嚼勁＝歯ごたえ）", e:"strength; (嚼勁) chewiness", k:"힘; (嚼勁) 쫄깃함" } },
};
if (typeof window !== "undefined") window.POLY_SENSE = POLY_SENSE;
