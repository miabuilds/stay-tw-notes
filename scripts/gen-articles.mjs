// 週更記事を作る(毎月 1 回、翌月ぶんをまとめて)。
//   node scripts/gen-articles.mjs scripts/articles-plan/2026-12.json            作る(出来ているものは飛ばす)
//   node scripts/gen-articles.mjs scripts/articles-plan/2026-12.json --titles   既存の題だけ出す(題かぶりの確認)
//   node scripts/gen-articles.mjs <plan> --only <id> --redo                     1 本だけ作り直す
//
// ・本機の claude CLI(購読)で作る。API を直接叩かない。API キーは使わない(環境にあっても外して呼ぶ)
// ・2 段に分ける: ①中国語の本文＋逐字の拼音＋単語 → out/articles-gen/<id>.zh.json
//                ②日英韓越印の訳                    → out/articles-gen/<id>.tr.json
//   どちらも関門(articles-lib.mjs)を通ったものだけ書く。落ちたら理由を付けて作り直させる(最大 4 回)
// ・単語の読みはモデルに作らせない。官方表(tbcl.js)にある語は官方の読み、無い語は本文の読みから組む(build-articles.mjs)
// ・この後: node scripts/build-articles.mjs <plan>
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";
import { ROOT, GEN_DIR, TBCL, LV, CATS, loadOld, loadWeekly, checkZh, checkTr, coverage, hanzi, pubOk, isMonday } from "./articles-lib.mjs";

const args = process.argv.slice(2);
const planFile = args.find((a) => a.endsWith(".json"));
if (!planFile) { console.error("使い方: node scripts/gen-articles.mjs scripts/articles-plan/YYYY-MM.json [--titles] [--only id] [--redo]"); process.exit(1); }
const ONLY = args.includes("--only") ? args[args.indexOf("--only") + 1] : null;
const REDO = args.includes("--redo");
const plan = JSON.parse(fs.readFileSync(path.resolve(planFile), "utf8"));
fs.mkdirSync(GEN_DIR, { recursive: true });

// ── 計画の点検 ──
const old = loadOld(), weekly = loadWeekly();
const planIds = new Set(plan.items.map((x) => x.id));
const taken = [...old, ...weekly.filter((a) => !planIds.has(a.id))];
const titles = taken.map((a) => a.zhTitle);
if (args.includes("--titles")) { console.log(titles.join("\n")); console.log(`\n既存 ${titles.length} 本`); process.exit(0); }
{
  const e = [];
  for (const it of plan.items) {
    if (!/^[a-z0-9-]{3,60}$/.test(it.id || "")) e.push(`id が不正: ${it.id}`);
    if (taken.some((a) => a.id === it.id)) e.push(`id が既存と重複: ${it.id}`);
    if (!pubOk(it.pub)) e.push(`${it.id}: pub が YYYY-MM-DD でない`);
    else if (!isMonday(it.pub)) e.push(`${it.id}: pub ${it.pub} が月曜でない`);
    if (!LV[it.lv]) e.push(`${it.id}: lv は L1-2 か L3-4`);
    if (!CATS[it.cat]) e.push(`${it.id}: cat は ${Object.keys(CATS).join("/")}`);
    if (!String(it.topic || "").trim()) e.push(`${it.id}: topic が空`);
  }
  if (planIds.size !== plan.items.length) e.push("計画の中で id が重複");
  if (e.length) { console.error("計画に問題:\n  " + e.join("\n  ")); process.exit(1); }
}

// ── claude CLI ──
const env = Object.assign({}, process.env, { PATH: `${process.env.HOME}/.local/bin:${process.env.PATH}` });
delete env.ANTHROPIC_API_KEY;   // 購読で動かす。API の額度を使わない
function ask(sys, prompt) {
  return new Promise((res, rej) => {
    const ch = execFile(process.env.CLAUDE_BIN || "claude", ["-p", "--model", "sonnet", "--append-system-prompt", sys],
      { maxBuffer: 64 * 1024 * 1024, timeout: 900000, env, cwd: os.tmpdir() },
      (err, so, se) => (err ? rej(new Error((se || "").slice(0, 300) + " " + err.message.slice(0, 200))) : res(so)));
    ch.stdin.end(prompt);   // 長い語表を付けるので引数でなく stdin で渡す
  });
}
const parse = (t) => { const a = t.indexOf("{"), b = t.lastIndexOf("}"); if (a < 0 || b < a) throw new Error("JSON なし"); return JSON.parse(t.slice(a, b + 1)); };

// ── ① 中国語 ──
const wordList = (max) => Object.keys(TBCL).filter((w) => TBCL[w][0] <= max).join(" ");
const SYS_ZH = `你是台灣華語（台灣的國語）教材的作者，替外國學習者寫短文。讀者是住在台灣或來台灣旅行的外國人。

硬性規定：
1. 只寫台灣華語。不用台語（閩南語）的詞、諺語、台羅拼音；不用中國大陸的說法（地鐵→捷運、出租車→計程車、視頻→影片、軟件→軟體、外賣→外送、空調→冷氣、自行車→腳踏車）。全部用繁體字。第二人稱一律寫「你」，不寫「妳」。
2. 內容必須是事實，而且是長期穩定、大家都知道的常識。不可以編造數字、價格、日期、法規、統計、店名、人名。沒有把握的細節就不要寫。不寫「最近」「今年」這種會過期的說法。
3. 本文（z）只能有漢字和全形標點（，。！？；：、「」）。不用阿拉伯數字、英文字母、括號註解、破折號；數字寫成國字（一〇一、十二月三十一日）。不用兒化。每段最後用句號、驚嘆號或問號結束。
4. 語氣自然，像台灣人寫給朋友看的介紹，不要教科書腔，不要條列，不要每段都用同一個句型開頭。
5. py：和 z 一一對應，每個漢字一個音節、標聲調符號、音節之間用空格，標點留在原位。用台灣的讀音：連接詞「和」讀 hàn、垃圾 lè sè、認識 rèn shì、星期 xīng qí、企業 qì yè。「一」「不」寫變調後實際的讀音（一個 yí ge、一起 yì qǐ、不要 bú yào；第一、一月、一〇一 讀本調 yī）。輕聲不標調（我們 wǒ men、的 de、了 le）。破音字照文意判斷（還是 hái shì、覺得 jué de、睡覺 shuì jiào、得到 dé dào、長大 zhǎng dà、音樂 yīn yuè、快樂 kuài lè、便宜 pián yí、方便 fāng biàn、都 dōu、地方 dì fāng、慢慢地 màn màn de、重要 zhòng yào、暖和 nuǎn huo）。
6. vocab：6 到 10 個本文裡出現過的詞（以兩到四個字的詞為主，不要整句、不要單純的專有地名），優先選超出指定級別的詞。只給詞本身，不要給讀音和意思。
7. unsure：把本文中「可能因年份、縣市或店家而不同」的敘述逐條列出來給編輯查證；沒有就給空陣列。

只輸出一個 JSON 物件，前後不要有任何說明文字或 \`\`\`：
{"zhTitle":"主標：副標","paras":[{"z":"…","py":"…"}],"vocab":["詞","詞"],"unsure":["…"]}`;

function promptZh(it) {
  const sp = LV[it.lv];
  return `請寫一篇短文。

主題：${it.topic}
上架日：${it.pub}（文章內容要適合這個時間讀，但不要寫出年份）
可以寫的內容（以這些為主，可以取捨，不要超出太多）：${it.notes || "（無）"}

級別：${it.lv}（TOCFL ${sp.max - 1}–${sp.max} 級的學習者讀得懂）
長度：全文漢字 ${sp.han[0] + 20}–${sp.han[1] - 20} 個（不含標點），分成 ${sp.paras[0]}–${sp.paras[1]} 段${it.lv === "L1-2" ? "，句子要短，一句一個意思，多用「我、你、很、因為、所以、可以、要」這種基本的詞" : "，可以用複句和連接詞（雖然…但是、不但…而且、除了…以外），但不要用成語和書面語"}。
用詞：${Math.round(sp.in * 100) + 5}% 以上的字要來自下面這張「${sp.max} 級以內詞表」。主題需要、但不在詞表裡的詞可以用，但每一個都要放進 vocab（最多 10 個），所以級外詞要少、要挑。
題目：zhTitle 用「主標：副標」的形式，不可以和下面任何一篇既有文章的題目或切入點重複。

【既有文章的題目】
${titles.join("\n")}

【${sp.max} 級以內詞表（官方 TBCL）】
${wordList(sp.max)}`;
}

async function genZh(it) {
  const f = path.join(GEN_DIR, it.id + ".zh.json");
  if (fs.existsSync(f) && !(REDO && (!ONLY || ONLY === it.id))) return JSON.parse(fs.readFileSync(f, "utf8"));
  let fb = "", last = null;
  for (let t = 1; t <= 4; t++) {
    try {
      const o = parse(await ask(SYS_ZH, promptZh(it) + fb));
      o.vocab = (o.vocab || []).map((v) => (typeof v === "string" ? v : v.w));
      const { err, warn } = checkZh(o, it.lv, { readingsFixable: true });
      if (err.length) { last = o; throw new Error(err.join("\n")); }
      const cv = coverage(o.paras.map((p) => p.z), o.vocab, it.lv);
      const out = { id: it.id, zhTitle: o.zhTitle, paras: o.paras.map((p) => ({ z: p.z, py: p.py })), vocab: o.vocab, unsure: o.unsure || [], _warn: warn, _tries: t };
      fs.writeFileSync(f, JSON.stringify(out, null, 1));
      console.log(`[zh] ${it.id} OK(${t} 回目) 漢字 ${hanzi(o.paras.map((p) => p.z).join("")).length} / 級内 ${(cv.in * 100).toFixed(1)}%`);
      return out;
    } catch (e) {
      console.error(`[zh] ${it.id} ${t} 回目 ✗ ${e.message.split("\n").slice(0, 6).join(" | ").slice(0, 600)}`);
      fb = `\n\n【上一次的稿子沒有通過檢查，請修正後重新輸出完整的 JSON】\n問題：\n${e.message}` + (last ? `\n\n上一次的稿子：\n${JSON.stringify(last)}` : "");
    }
  }
  return null;
}

// ── ② 訳 ──
const SYS_TR = `你是台灣華語學習 App 的翻譯。把一篇繁體中文短文翻成日文(j)、英文(e)、韓文(k)、越南文(vi)、印尼文(id)。讀者是正在學中文的外國人，翻譯是給他們對照用的。

規定：
1. 忠實翻譯，不增加原文沒有的事實、數字、年份。語氣自然，日文用です・ます體，韓文用해요體，越南文要有完整的聲調符號，印尼文用標準書面語。
2. title：zhTitle 的翻譯。intro：一到兩句的導言，告訴讀者這篇在講什麼、為什麼有趣（只能根據本文內容）。
3. paras：每一段一個物件，順序和段數必須和原文完全一樣。
4. vocab：每個詞一個簡短的辭典式釋義（幾個字，不要寫成句子）。j 必須是日本人看得懂的日文（含假名，或很短的日文漢語詞，例如「發票」要寫「レシート」）；k 必須是韓文；不可以把中文原詞直接照抄當釋義。
5. note：一到兩句的小補充，說明本文某個詞或說法在台灣怎麼用（例如什麼場合說、和哪個詞很像）。不要加入新的數字、年份、統計。
6. 所有欄位都不可以出現 < > 和反引號。中文原詞要引用時用「」。

只輸出一個 JSON 物件，前後不要有任何說明文字或 \`\`\`：
{"title":{"j":"","e":"","k":"","vi":"","id":""},"intro":{…},"paras":[{"j":"","e":"","k":"","vi":"","id":""}],"vocab":[{"w":"詞","j":"","e":"","k":"","vi":"","id":""}],"note":{…}}`;

async function genTr(it, zh) {
  const f = path.join(GEN_DIR, it.id + ".tr.json");
  if (fs.existsSync(f) && !(REDO && (!ONLY || ONLY === it.id))) {
    const o = JSON.parse(fs.readFileSync(f, "utf8"));
    if (o._zh === zh.paras.map((p) => p.z).join("") + zh.vocab.join("")) return o;   // 本文が変わっていたら訳し直す
  }
  const base = `請翻譯下面這篇文章（級別 ${it.lv}）。\n\n` + JSON.stringify({ zhTitle: zh.zhTitle, paras: zh.paras.map((p) => p.z), vocab: zh.vocab }, null, 1);
  let fb = "";
  for (let t = 1; t <= 4; t++) {
    try {
      const o = parse(await ask(SYS_TR, base + fb));
      const err = checkTr(o, zh.paras.length, zh.vocab);
      if (err.length) throw new Error(err.join("\n"));
      const out = { id: it.id, title: o.title, intro: o.intro, paras: o.paras, vocab: o.vocab, note: o.note, _zh: zh.paras.map((p) => p.z).join("") + zh.vocab.join("") };
      fs.writeFileSync(f, JSON.stringify(out, null, 1));
      console.log(`[tr] ${it.id} OK(${t} 回目)`);
      return out;
    } catch (e) {
      console.error(`[tr] ${it.id} ${t} 回目 ✗ ${e.message.split("\n").slice(0, 5).join(" | ").slice(0, 500)}`);
      fb = `\n\n【上一次的輸出沒有通過檢查，請修正後重新輸出完整的 JSON】\n問題：\n${e.message}`;
    }
  }
  return null;
}

// ── 実行(同時に PAR 本まで) ──
const PAR = Number(process.env.PAR || 3);
const todo = plan.items.filter((it) => !ONLY || it.id === ONLY);
const failed = [];
const q = todo.slice();
await Promise.all(Array.from({ length: PAR }, async () => {
  while (q.length) {
    const it = q.shift();
    const zh = await genZh(it); if (!zh) { failed.push(it.id + "(本文)"); continue; }
    const tr = await genTr(it, zh); if (!tr) failed.push(it.id + "(訳)");
  }
}));
console.log(`\n完了 ${todo.length - failed.length}/${todo.length}` + (failed.length ? `  失敗: ${failed.join(", ")}` : ""));
console.log("次: node scripts/build-articles.mjs " + planFile);
process.exit(failed.length ? 1 : 0);
