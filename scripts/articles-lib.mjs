// 週更記事(articles-w*.js)の共通部品。gen-articles / build-articles / validate-articles が使う。
//   ・読みと級の正本は tbcl.js(官方 TBCL)。モデルに読みを作らせない語は、ここで官方の読みに差し替える
//   ・関門(簡体字・大陸用語・台語・拼音の音節数・日本語/韓国語の訳語)は gen-vocab.mjs と同じ考え方
import fs from "node:fs";
import path from "node:path";

export const ROOT = path.resolve(import.meta.dirname, "..");
export const GEN_DIR = path.join(ROOT, "out/articles-gen");
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");

// ── 官方表 ──
export const TBCL = new Function(read("tbcl.js") + "\nreturn STW_TBCL;")();
export const zyNorm = (s) => String(s || "").replace(/\u4e00/g, "ㄧ").trim().split(/\s+/).filter(Boolean)
  .map((t) => t.replace(/^(.+)˙$/, "˙$1")).join(" ");
const SIMP = new Set([...JSON.parse(read("data/tbcl/simplified-only.json"))]);
const SYL = new Set(JSON.parse(read("data/tbcl/pinyin-syllables.json")));

// ── 級の仕様 ──
// han=漢字数(句読点を除く) / paras=段落数 / max=その級までを「級内」と数える
// in=級内の字の割合の下限 / all=級内＋単語表で説明した語まで入れた割合の下限
export const LV = {
  "L1-2": { max: 2, han: [220, 320], paras: [3, 4], in: 0.8, all: 0.9, label: "入門(TOCFL 1〜2 級)" },
  "L3-4": { max: 4, han: [550, 750], paras: [4, 5], in: 0.85, all: 0.92, label: "中級(TOCFL 3〜4 級)" },
};
// 分類は index.html の twArtGroup が 6 つにまとめる。ここの e はその対応表にある名前を使う
export const CATS = {
  food: { j: "食べもの", e: "Food & Drink", k: "음식" },
  fest: { j: "祭り・信仰", e: "Festivals & Belief", k: "명절·신앙" },
  life: { j: "暮らし・遊び", e: "Life & Culture", k: "생활·여가" },
  soc: { j: "社会", e: "Society & Systems", k: "사회" },
  hist: { j: "歴史・文化", e: "Culture", k: "역사·문화" },
  nat: { j: "自然・旅", e: "Nature & Travel", k: "자연·여행" },
};
// 官方表に無い地名など。級内として数える(固有名詞を「難しい語」に数えると割合が歪む)
export const NAMES = ["台灣", "台北", "新北", "台中", "台南", "高雄", "基隆", "宜蘭", "花蓮", "台東", "一〇一"];

// ── 既存の記事 ──
export function loadArrays(file) {
  const src = fs.readFileSync(file, "utf8");
  const names = [...src.matchAll(/const\s+(ARTICLES_[A-Z0-9_]+)\s*=/g)].map((m) => m[1]);
  if (!names.length) return [];
  const got = new Function("window", `${src}\nreturn {${names.map((n) => `${n}:${n}`).join(",")}};`)({});
  return names.flatMap((n) => got[n]);
}
export const oldFiles = () => fs.readdirSync(ROOT).filter((f) => /^articles-\d+\.js$/.test(f)).sort((a, b) => parseInt(a.slice(9)) - parseInt(b.slice(9)));
export const weeklyFiles = () => fs.readdirSync(ROOT).filter((f) => /^articles-w\d{4}-\d{2}\.js$/.test(f)).sort();
export const loadOld = () => oldFiles().flatMap((f) => loadArrays(path.join(ROOT, f)));
export const loadWeekly = () => weeklyFiles().flatMap((f) => loadArrays(path.join(ROOT, f)).map((a) => Object.assign({ _file: f }, a)));

// ── 文字と拼音 ──
export const HAN = /[\u3400-\u9fff\u3007]/;                 // 〇 も 1 字 1 音節
export const hanzi = (s) => [...String(s)].filter((c) => HAN.test(c));
const ZH_PUNCT = "，。！？；：、「」『』（）…—～·《》〈〉";
const MARK = { "\u0304": 1, "\u0301": 2, "\u030c": 3, "\u0300": 4 };
const TM = { a: "āáǎà", e: "ēéěè", i: "īíǐì", o: "ōóǒò", u: "ūúǔù", "ü": "ǖǘǚǜ" };
// "lǜ" → "lv4" / "de" → "de5"
export function toNum(py) {
  let tone = 5, base = "";
  for (const c of String(py).toLowerCase().normalize("NFD")) { if (MARK[c]) tone = MARK[c]; else base += c; }
  return base.normalize("NFC").replace(/ü/g, "v") + tone;
}
// "lv4" → "lǜ"
export function fromNum(num) {
  const m = /^([a-zü]+)([1-5])$/.exec(String(num).replace(/v/g, "ü"));
  if (!m) return num;
  const b = m[1], t = +m[2];
  if (t === 5) return b;
  const put = (i) => b.slice(0, i) + TM[b[i]][t - 1] + b.slice(i + 1);
  for (const v of "aoe") if (b.includes(v)) return put(b.indexOf(v));
  for (const p of ["iu", "ui"]) if (b.includes(p)) return put(b.indexOf(p) + 1);
  for (let i = 0; i < b.length; i++) if ("iuü".includes(b[i])) return put(i);
  return b;
}
const plainSyl = (py) => toNum(py).slice(0, -1);
export const isSyl = (py) => { const p = plainSyl(py); return SYL.has(p) || SYL.has(p.replace(/v/g, "ü")) || SYL.has(p.replace(/v/g, "u:")); };

// py2zy.js(サイトと同じ変換)をそのまま使う
const _w = {}; new Function("window", read("py2zy.js"))(_w);
export const py2zy = (py) => _w.py2zy(py) || "";
// サイトの py2zy は文字列を受けて音節ごとに空白区切りで返す。1 音節だけ渡す
export const syl2zy = (py) => String(py2zy(py)).trim();

// 台灣讀音の修正表。正本は scripts/tw-readings.py の TW_FIX(Python 側と二重に持たない)
export const TW_FIX = (() => {
  const src = read("scripts/tw-readings.py"); const s = src.slice(src.indexOf("TW_FIX = {"), src.indexOf("AUDIT_SKIP"));
  const o = {}; for (const m of s.matchAll(/"(.)":\s*\("([a-z]+\d)","([a-z]+\d)"\)/g)) o[m[1]] = [m[2], m[3]];
  return o;
})();

// 段落の拼音を漢字に 1 対 1 で割り当てる。返り値 { p:[逐字の拼音 or ""], err }
export function alignPara(z, py) {
  const toks = String(py).split(/[^a-zA-Zāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜüńňǹ]+/).filter(Boolean);
  const hz = hanzi(z);
  for (const t of toks) if (!isSyl(t)) return { err: `拼音「${t}」が 1 音節でない(1 字 1 音節・空白区切りで書く)` };
  if (toks.length !== hz.length) return { err: `拼音の音節数 ${toks.length} ≠ 漢字数 ${hz.length}:「${z.slice(0, 14)}…」` };
  let i = 0; const p = [...z].map((c) => (HAN.test(c) ? toks[i++].toLowerCase() : ""));
  return { p };
}
// 逐字の拼音 → 段落の py 欄(既存記事と同じ書式:「nà me「 juàn cūn」 jué duì」)
export function joinPy(z, p) {
  let s = ""; [...z].forEach((c, i) => { if (p[i]) s += (s && !s.endsWith(" ") ? " " : "") + p[i]; else s += c; });
  return s.trim();
}

// ── 語の切り出し(最長一致)と級内率 ──
const MAXW = Math.max(...Object.keys(TBCL).map((w) => [...w].length), 4);
export function segment(text, extra = []) {
  const ex = new Set(extra); const cs = [...text]; const out = [];
  for (let i = 0; i < cs.length;) {
    if (!HAN.test(cs[i])) { i++; continue; }
    let hit = null;
    for (let n = Math.min(MAXW, cs.length - i); n >= 2 && !hit; n--) { const w = cs.slice(i, i + n).join(""); if (ex.has(w) || TBCL[w]) hit = w; }
    if (!hit) hit = cs[i];
    out.push({ w: hit, i }); i += [...hit].length;
  }
  return out;
}
export function coverage(paras, vocabWords, lv) {
  const max = LV[lv].max, voc = new Set(vocabWords), names = new Set(NAMES);
  let total = 0, cin = 0, cvoc = 0; const over = new Map();
  for (const z of paras) for (const t of segment(z, [...voc, ...names])) {
    const n = [...t.w].length; total += n;
    const L = TBCL[t.w] ? TBCL[t.w][0] : 0;
    if (voc.has(t.w)) cvoc += n;                       // 単語表で説明した語(級内でもここに数える)
    else if (names.has(t.w) || (L && L <= max)) cin += n;
    else over.set(t.w, (over.get(t.w) || 0) + 1);
  }
  // 単語表に載せた級内の語は「級内」に戻す(級内率を低く見せないため)
  let vocIn = 0;
  for (const z of paras) for (const t of segment(z, [...voc, ...names])) if (voc.has(t.w) && TBCL[t.w] && TBCL[t.w][0] <= max) vocIn += [...t.w].length;
  return { total, in: (cin + vocIn) / total, all: (cin + cvoc) / total,
    over: [...over.keys()].map((w) => ({ w, lv: TBCL[w] ? TBCL[w][0] : 0, n: over.get(w) })) };
}

// ── 内容の関門 ──
// 大陸の言い方 → 台湾の言い方。本文に出たら落とす
export const MAINLAND = { "地鐵": "捷運", "出租車": "計程車", "視頻": "影片", "軟件": "軟體", "硬件": "硬體", "信息": "訊息/資訊", "網絡": "網路",
  "公交": "公車", "打車": "叫車/搭計程車", "土豆": "馬鈴薯", "西紅柿": "番茄", "酸奶": "優格", "二維碼": "QR 碼/條碼", "移動支付": "行動支付",
  "鼠標": "滑鼠", "打印": "列印", "博客": "部落格", "激光": "雷射", "方便麵": "泡麵", "塑料": "塑膠", "靠譜": "可靠", "給力": "厲害", "立馬": "馬上",
  "小伙伴": "朋友", "外賣": "外送", "快遞": "宅配", "超市": "超市", "服務員": "店員/服務生", "衛生間": "洗手間/廁所", "幼兒園": "幼稚園", "短信": "簡訊",
  "互聯網": "網路", "智能": "智慧", "數據": "資料", "空調": "冷氣", "自行車": "腳踏車", "公交車": "公車", "奶酪": "起司", "菠蘿": "鳳梨", "晚上好": "晚安", "早上好": "早安" };
delete MAINLAND["超市"];   // 台湾でも普通に使う
// 台語(閩南語)の語。台湾華語の教材なので本文に入れない
export const HOKKIEN = ["歹勢", "呷", "阮", "毋", "袂", "啥物", "好康", "古錐", "尪", "迌", "俗擱大碗", "凍蒜", "趴趴走", "厝", "薑母", "揪", "逗陣", "水噹噹", "甲意", "代誌", "鬥陣", "踅", "哩賀"];
const KANA = /[\u3040-\u30ff]/, HANGUL = /[가-힯]/, CJK = /[\u3400-\u9fff]/;
const TRAD_ONLY = "們這說麼兒歡會對關圖樣發號學國體幾與爲從裡於";
const LANGS = ["j", "e", "k", "vi", "id"];

// 中国語の部分(題・段落・単語)を調べる。err は落とす、warn は人が見る
// opt.readingsFixable: 台灣讀音・「和」の読み違いを落とさず warn にする(build-articles が機械的に直せるので、作り直させない)
export function checkZh(a, lv, opt = {}) {
  const sp = LV[lv], err = [], warn = [];
  if (!sp) return { err: ["lv が範囲外: " + lv], warn };
  const zt = String(a.zhTitle || "");
  if (!zt || hanzi(zt).length < 3 || hanzi(zt).length > 22) err.push("zhTitle の長さが範囲外: " + zt);
  const paras = Array.isArray(a.paras) ? a.paras : [];
  if (paras.length < sp.paras[0] || paras.length > sp.paras[1]) err.push(`段落数 ${paras.length}(${sp.paras[0]}〜${sp.paras[1]} にする)`);
  const all = paras.map((p) => String(p.z || "")).join("");
  const n = hanzi(all).length;
  if (n < sp.han[0] || n > sp.han[1]) err.push(`漢字数 ${n}(${sp.han[0]}〜${sp.han[1]} にする)`);
  const text = zt + all + (a.vocab || []).map((v) => (typeof v === "string" ? v : v.w)).join("");
  for (const c of new Set(text)) if (SIMP.has(c)) err.push(`簡体字「${c}」`);
  if (text.includes("妳")) err.push("「妳」は使わない(你 に統一)");
  for (const w in MAINLAND) if (text.includes(w)) err.push(`大陸の言い方「${w}」→ 台湾では「${MAINLAND[w]}」`);
  for (const w of HOKKIEN) if (text.includes(w)) err.push(`台語の語「${w}」は使わない`);
  if (/[<>`"'\\]/.test(zt + all)) err.push("題・本文に < > ` \" ' \\ を入れない");
  paras.forEach((p, i) => {
    const z = String(p.z || "");
    const bad = [...z].filter((c) => !HAN.test(c) && !ZH_PUNCT.includes(c));
    if (bad.length) err.push(`段落 ${i + 1} に漢字と全形句読点以外の文字: ${[...new Set(bad)].join(" ")}(数字は漢数字、英字は使わない)`);
    if (!/[。！？」]$/.test(z)) err.push(`段落 ${i + 1} が句点で終わっていない`);
    if (p.py !== undefined || p.p) {
      const al = p.p ? { p: p.p } : alignPara(z, p.py);
      if (al.err) err.push(`段落 ${i + 1}: ${al.err}`);
      else {
        if (al.p.length !== [...z].length) err.push(`段落 ${i + 1}: 逐字の読みの長さが違う`);
        for (const d of readingDiffs(z, al.p)) (d.hard && !opt.readingsFixable ? err : warn).push(`段落 ${i + 1}: ${d.msg}`);
      }
    }
  });
  const voc = (a.vocab || []).map((v) => (typeof v === "string" ? v : v.w));
  if (voc.length < 6 || voc.length > 10) err.push(`単語 ${voc.length} 個(6〜10 にする)`);
  if (new Set(voc).size !== voc.length) err.push("単語が重複している");
  for (const w of voc) {
    if (!w || [...w].some((c) => !HAN.test(c))) err.push(`単語「${w}」に漢字以外が入っている`);
    else if (!all.includes(w)) err.push(`単語「${w}」が本文に無い`);
    else if ([...w].length > 6) err.push(`単語「${w}」が長すぎる(語を載せる。句は載せない)`);
  }
  if (!err.length || n) {
    const cv = coverage(paras.map((p) => String(p.z || "")), voc, lv);
    const multi = cv.over.filter((o) => [...o.w].length >= 2);
    if (cv.in < sp.in) err.push(`級内(${sp.max} 級まで)の字が ${(cv.in * 100).toFixed(1)}% しかない(${sp.in * 100}% 以上にする)。級外の語: ${cv.over.map((o) => o.w + (o.lv ? `(${o.lv}級)` : "")).join(" ")}`);
    else if (cv.all < sp.all) err.push(`級外で単語表にも無い語が多い(説明済み込みで ${(cv.all * 100).toFixed(1)}%、${sp.all * 100}% 以上にする)。易しい語に言い換えるか単語表に入れる: ${cv.over.map((o) => o.w).join(" ")}`);
    if (multi.length) warn.push("級外で単語表に無い語: " + multi.map((o) => o.w + (o.lv ? `(${o.lv}級)` : "(表外)")).join(" "));
  }
  return { err, warn };
}

// 逐字の読みを官方表・台灣讀音と照らす。hard=必ず直す / そうでないものは人が見る
//   ・TW_FIX の「大陸の読み」になっている字
//   ・官方表にある 2 字以上の語(最長一致)で、読みが官方と違う。一・不 は文脈で変調するので声調の違いは見ない
//   ・「和」が単独の語(〜と)なのに hàn でない
export function readingDiffs(z, p) {
  const out = []; const cs = [...z];
  cs.forEach((c, i) => { if (p[i] && TW_FIX[c] && toNum(p[i]) === TW_FIX[c][0]) out.push({ hard: true, i, fix: fromNum(TW_FIX[c][1]), msg: `「${c}」の読み ${p[i]} は大陸の読み。台湾は ${fromNum(TW_FIX[c][1])}` }); });
  for (const t of segment(z, NAMES)) {
    const n = [...t.w].length;
    if (n === 1) { if (t.w === "和" && p[t.i] && p[t.i] !== "hàn") out.push({ hard: true, i: t.i, fix: "hàn", msg: `「和」(〜と)は官方表どおり hàn(文中 ${p[t.i]})` }); continue; }
    const off = TBCL[t.w]; if (!off) continue;
    const zy = zyNorm(off[1]).split(" "); if (zy.length !== n) continue;
    for (let k = 0; k < n; k++) {
      const c = cs[t.i + k], got = syl2zy(p[t.i + k] || "");
      const strip = (s) => s.replace(/[ˊˇˋ˙]/g, "");
      if (got === zy[k]) continue;
      if ((c === "一" || c === "不") && strip(got) === strip(zy[k])) continue;
      out.push({ hard: false, i: t.i + k, zy: zy[k], msg: `「${t.w}」の「${c}」: 文中 ${p[t.i + k]}(${got}) ／ 官方 ${zy[k]}` });
    }
  }
  return out;
}

// 訳の部分を調べる
export function checkTr(a, nParas, vocabWords) {
  const err = [];
  const need = (o, where, kind) => {
    if (!o || typeof o !== "object") { err.push(where + " が無い"); return; }
    for (const l of LANGS) {
      const s = String(o[l] || "").trim();
      if (!s) { err.push(`${where}.${l} が空`); continue; }
      if (/[<>`]/.test(s)) err.push(`${where}.${l} に < > \` を入れない`);
    }
    const j = String(o.j || "").trim(), k = String(o.k || ""), e = String(o.e || ""), vi = String(o.vi || ""), id = String(o.id || "");
    if (kind === "word") {
      // かなが有れば日本語。無ければ短い漢語(銀行・医者)だけ許す(gen-vocab と同じ関門)
      const tradOnly = [...j].some((c) => TRAD_ONLY.includes(c));
      if (tradOnly || (!KANA.test(j) && (/[:：;；，]/.test(j) || j.length > 6))) err.push(`${where}.j が日本語の訳語でない: ${j}`);
    } else if (!KANA.test(j)) err.push(`${where}.j にかなが無い`);
    if (!HANGUL.test(k)) err.push(`${where}.k がハングルでない: ${k.slice(0, 20)}`);
    if (!/[a-zA-Z]/.test(e)) err.push(`${where}.e が英語でない`);
    for (const [l, s] of [["vi", vi], ["id", id]]) {
      if (!/[a-zA-Z]/.test(s)) err.push(`${where}.${l} がラテン文字でない`);
      if (KANA.test(s) || HANGUL.test(s)) err.push(`${where}.${l} に日本語/韓国語が混ざっている`);
    }
    if (kind !== "word" && vi.length > 30 && !/[ăâđêôơưàáảãạèéẻẽẹìíỉĩịòóỏõọùúủũụỳýỷỹỵấầẩẫậắằẳẵặếềểễệốồổỗộớờởỡợứừửữự]/i.test(vi)) err.push(`${where}.vi に声調記号が無い`);
    if (kind !== "word" && vi && vi === id) err.push(`${where} の vi と id が同じ`);
    if (kind !== "word" && e && (e === vi || e === id)) err.push(`${where} の vi/id が英語のまま`);
  };
  need(a.title, "title"); need(a.intro, "intro"); need(a.note, "note");
  if (!Array.isArray(a.paras) || a.paras.length !== nParas) err.push(`paras の数 ${a.paras && a.paras.length} ≠ 本文 ${nParas}`);
  else a.paras.forEach((m, i) => need(m, `paras[${i}]`));
  const vs = Array.isArray(a.vocab) ? a.vocab : [];
  if (vs.length !== vocabWords.length || vs.some((v, i) => v.w !== vocabWords[i])) err.push("vocab の語と順番が本文側と違う");
  else vs.forEach((v) => need(v, `vocab[${v.w}]`, "word"));
  return err;
}

// 単語の読み。官方表にあればそれ、無ければ本文の読み(最初に出た所)から組む
export function vocabReading(w, paras) {
  const off = TBCL[w];
  if (off) return { zy: zyNorm(off[1]), py: String(off[2]).replace(/\s+/g, ""), src: "tbcl", lv: off[0] };
  for (const p of paras) {
    const at = p.z.indexOf(w); if (at < 0) continue;
    const cs = [...p.z]; let ci = [...p.z.slice(0, at)].length;
    const syl = [...w].map((_, k) => p.p[ci + k]);
    if (syl.some((s) => !s)) continue;
    // 語として引くので、文中での 一・不 の変調はそのまま(官方表も変調後で載せている)
    const py = syl.map((s, k) => (k && /^[aeoāáǎàēéěèōóǒò]/.test(s) ? "'" : "") + s).join("");
    return { zy: syl.map(syl2zy).join(" "), py, src: "text", lv: 0 };
  }
  return null;
}

export const pubOk = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s + "T08:00:00+08:00"));
export const isMonday = (s) => new Date(s + "T08:00:00+08:00").getUTCDay() === 1;   // 台湾 08:00 = UTC 00:00
