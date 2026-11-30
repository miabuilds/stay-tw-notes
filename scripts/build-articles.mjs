// gen-articles.mjs が作った素材(out/articles-gen/)を、サイトが読む形に組む。
//   node scripts/build-articles.mjs scripts/articles-plan/2026-12.json [--dry]
//
// やること(ネットにも鍵にも触らない。何度走らせても同じ結果になる):
//   1. 逐字の読みを確定する: 台灣讀音(TW_FIX)・「和」hàn・官方表にある語は官方の読み・一/不 の変調(articles-sandhi.py)
//   2. articles-wYYYY-MM.js を書く(同じ id は入れ替え、pub 順)
//   3. data/reading-ruby.json に段落のルビ(逐字の拼音と注音)を足す
//   4. content-vi.js / content-id.js に越南語・印尼語を足す(英文がキー。既にある訳は上書きしない)
//   5. index.html の ?v= を上げる(変わったファイルだけ)
//   6. 鍵やネットへの書き込みが要る手順(音声・R2・部署)は、打つコマンドを表示するだけ
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { ROOT, GEN_DIR, CATS, LV, loadArrays, alignPara, joinPy, readingDiffs, syl2zy, toNum, fromNum, vocabReading, coverage, hanzi, checkZh } from "./articles-lib.mjs";

const args = process.argv.slice(2);
const planFile = args.find((a) => a.endsWith(".json"));
if (!planFile) { console.error("使い方: node scripts/build-articles.mjs scripts/articles-plan/YYYY-MM.json [--dry]"); process.exit(1); }
const DRY = args.includes("--dry");
const plan = JSON.parse(fs.readFileSync(path.resolve(planFile), "utf8"));
if (!/^\d{4}-\d{2}$/.test(plan.month || "")) { console.error("計画に month(YYYY-MM)が無い"); process.exit(1); }
const outName = `articles-w${plan.month}.js`, constName = `ARTICLES_W${plan.month.replace("-", "_")}`;

// ── 1. 素材を読んで読みを確定 ──
const log = [], built = [], viAdd = {}, idAdd = {};
const missing = [];
for (const it of plan.items) {
  const zf = path.join(GEN_DIR, it.id + ".zh.json"), tf = path.join(GEN_DIR, it.id + ".tr.json");
  if (!fs.existsSync(zf) || !fs.existsSync(tf)) { missing.push(it.id); continue; }
  const zh = JSON.parse(fs.readFileSync(zf, "utf8")), tr = JSON.parse(fs.readFileSync(tf, "utf8"));
  // 本文を手で直した後に訳を作り直していない、を防ぐ(gen-articles は本文が変わった記事だけ訳し直す)
  if (tr._zh !== zh.paras.map((p) => p.z).join("") + zh.vocab.join("")) { console.error(`${it.id}: 本文か単語が訳の後で変わっている。node scripts/gen-articles.mjs ${planFile} で訳を作り直す`); process.exit(1); }
  if (tr.paras.length !== zh.paras.length) { console.error(`${it.id}: 訳の段落数が本文と違う。gen-articles を --only ${it.id} --redo で作り直す`); process.exit(1); }
  const paras = zh.paras.map((p, pi) => {
    const al = alignPara(p.z, p.py);
    if (al.err) { console.error(`${it.id} 段落 ${pi + 1}: ${al.err}`); process.exit(1); }
    // 官方の読みに揃える。何を変えたかは全部ログに残す(最長一致の切り方が外れることがあるので、人が見られるように)
    for (const d of readingDiffs(p.z, al.p)) {
      const c = [...p.z][d.i], from = al.p[d.i];
      let to = d.fix;
      if (!to) {   // 官方の注音 → その字の拼音。声調だけ違う(同じ綴り)場合に限って直す。綴りまで違うものは切り方の誤りの疑いが強いので触らない
        const strip = (s) => s.replace(/[ˊˇˋ˙]/g, "");
        if (strip(syl2zy(from)) !== strip(d.zy)) { log.push(`${it.id} 段落${pi + 1} [見るだけ] ${d.msg}`); continue; }
        // 「每個人」の 個、「看得到」の 得 のように、助詞として軽声で読む字が 個人・得到 に切られることがある。軽声 → 本調 には直さない
        if ("個得的地著了過".includes(c) && toNum(from).endsWith("5")) { log.push(`${it.id} 段落${pi + 1} [見るだけ] ${d.msg}`); continue; }
        const tone = d.zy.includes("˙") ? 5 : d.zy.includes("ˊ") ? 2 : d.zy.includes("ˇ") ? 3 : d.zy.includes("ˋ") ? 4 : 1;
        to = retone(from, tone);
      }
      if (to && to !== from) { al.p[d.i] = to; log.push(`${it.id} 段落${pi + 1} 「${c}」 ${from} → ${to}  (${d.msg})`); }
    }
    return { z: p.z, p: al.p };
  });
  built.push({ it, zh, tr, paras });
}
if (missing.length) { console.error("素材が無い: " + missing.join(", ") + "\n先に node scripts/gen-articles.mjs " + planFile); process.exit(1); }

// 声調だけ付け替える("hou",4 → "hòu")
function retone(py, tone) { return fromNum(toNum(py).slice(0, -1) + tone); }

// 一・不 の変調(Python 側の共通ルール)
{
  const flat = built.flatMap((b) => b.paras);
  const res = JSON.parse(execFileSync("python3", [path.join(ROOT, "scripts/articles-sandhi.py")], { input: JSON.stringify(flat), maxBuffer: 64 * 1024 * 1024 }).toString());
  let k = 0;
  for (const b of built) for (const p of b.paras) { const r = res[k++]; p.p = r.p; for (const c of r.changes) log.push(`${b.it.id} [一/不] ${c}`); }
}

// ── 2. 記事オブジェクト ──
const ruby = {}, arts = [], stats = [];
const pick = (o) => ({ j: o.j, e: o.e, k: o.k });
const addOv = (o) => { viAdd[o.e.trim()] = o.vi; idAdd[o.e.trim()] = o.id; };
for (const b of built) {
  const { it, zh, tr } = b;
  for (const p of b.paras) {
    const zy = p.p.map((s) => (s ? syl2zy(s) : ""));
    const bad = zy.findIndex((s, i) => p.p[i] && !/^[˙]?[ㄅ-ㄩ]+[ˊˇˋ]?$/.test(s));
    if (bad >= 0) { console.error(`${it.id}: 「${[...p.z][bad]}」の拼音 ${p.p[bad]} を注音に出来ない`); process.exit(1); }
    ruby[p.z] = { p: p.p, z: zy };
  }
  const vocab = zh.vocab.map((w, i) => {
    const r = vocabReading(w, b.paras);
    if (!r) { console.error(`${it.id}: 単語「${w}」の読みが決まらない`); process.exit(1); }
    return { w, zy: r.zy, py: r.py, m: pick(tr.vocab[i]), _src: r.src };
  });
  const a = { id: it.id, pub: it.pub, lv: it.lv, cat: CATS[it.cat], zhTitle: zh.zhTitle, title: pick(tr.title), intro: pick(tr.intro),
    paras: b.paras.map((p, i) => ({ z: p.z, py: joinPy(p.z, p.p), m: pick(tr.paras[i]) })),
    vocab: vocab.map(({ _src, ...v }) => v), note: pick(tr.note) };
  // 確定した読みで、もう一度関門を通す
  const chk = checkZh({ zhTitle: a.zhTitle, paras: b.paras, vocab: zh.vocab }, it.lv);
  if (chk.err.length) { console.error(`${it.id}: 関門 ✗\n  ` + chk.err.join("\n  ")); process.exit(1); }
  [tr.title, tr.intro, tr.note, ...tr.paras, ...tr.vocab].forEach(addOv);
  arts.push(a);
  const cv = coverage(b.paras.map((p) => p.z), zh.vocab, it.lv);
  stats.push({ id: it.id, pub: it.pub, lv: it.lv, zhTitle: a.zhTitle, han: hanzi(b.paras.map((p) => p.z).join("")).length, paras: a.paras.length,
    in: +(cv.in * 100).toFixed(1), all: +(cv.all * 100).toFixed(1), over: cv.over, vocab: vocab.map((v) => `${v.w}${v._src === "tbcl" ? "" : "*"}`), unsure: zh.unsure || [] });
}

// 同じ月のファイルが既にあれば、今回の id を入れ替えて残りは保つ
const outPath = path.join(ROOT, outName);
let all = fs.existsSync(outPath) ? loadArrays(outPath).filter((a) => !arts.some((x) => x.id === a.id)) : [];
all = [...all, ...arts].sort((x, y) => (x.pub < y.pub ? -1 : x.pub > y.pub ? 1 : x.lv < y.lv ? -1 : x.lv > y.lv ? 1 : 0));
const js = `// StayTW Notes — 週更記事 ${plan.month}(毎週月曜 08:00 台湾時間に 2 本: 入門 L1-2 ＋ 中級 L3-4)\n` +
  `// 自動生成 — scripts/build-articles.mjs。手で編集しない(直すときは out/articles-gen/ の素材を直して作り直す)。\n` +
  `// pub の日の 08:00(UTC+8)を過ぎるまで、サイトは一覧にも検索にも出さない(index.html の twArticles)。\n` +
  `const ${constName} = [\n${all.map((a) => JSON.stringify(a)).join(",\n")}\n];\n` +
  `// 頂層の const は window に載らないので、ここで週更記事の置き場に登録する(twArtWeeklyAll が読む)\n` +
  `if (typeof window !== "undefined") { window.${constName} = ${constName}; (window.STW_ART_WEEKLY = window.STW_ART_WEEKLY || []).push(...${constName}); }\n`;

// ── 3〜4. ルビ・越印の訳 ──
const rubyPath = path.join(ROOT, "data/reading-ruby.json");
const R = JSON.parse(fs.readFileSync(rubyPath, "utf8"));
// 前回この月のファイルに入っていて、今回は無くなった段落(本文を直した)のルビは消す
let rubyGone = 0;
if (fs.existsSync(outPath)) for (const a of loadArrays(outPath)) for (const p of a.paras) if (!ruby[p.z] && R[p.z] && !all.some((x) => x.paras.some((q) => q.z === p.z))) { delete R[p.z]; rubyGone++; }
let rubyNew = 0; for (const z in ruby) { if (JSON.stringify(R[z]) !== JSON.stringify(ruby[z])) rubyNew++; R[z] = ruby[z]; }
const ovChanged = {};
function overlay(file, name, add, label) {
  const p = path.join(ROOT, file), src = fs.readFileSync(p, "utf8");
  const cur = new Function(src + `\nreturn ${name};`)();
  let n = 0; for (const k in add) if (cur[k] === undefined && add[k]) { cur[k] = add[k]; n++; }
  ovChanged[file] = n;
  if (n && !DRY) fs.writeFileSync(p, src.slice(0, src.indexOf("\n") + 1) + `const ${name}=` + JSON.stringify(cur) + `;\nif(typeof window!=="undefined")window.${name}=${name};\n`);
  return n;
}

const prevJs = fs.existsSync(outPath) ? fs.readFileSync(outPath, "utf8") : "";
if (!DRY) {
  if (js !== prevJs) fs.writeFileSync(outPath, js);
  if (rubyNew || rubyGone) fs.writeFileSync(rubyPath, JSON.stringify(R));
  fs.writeFileSync(path.join(GEN_DIR, `_report-${plan.month}.json`), JSON.stringify(stats, null, 1));
  fs.writeFileSync(path.join(GEN_DIR, `_readings-${plan.month}.txt`), log.join("\n") + "\n");
}
const nVi = overlay("content-vi.js", "STW_VI_CONTENT", viAdd, "vi"), nId = overlay("content-id.js", "STW_ID_CONTENT", idAdd, "id");

// ── 5. index.html の ?v= ──
const bumps = [];
if (!DRY) {
  const ip = path.join(ROOT, "index.html"); let html = fs.readFileSync(ip, "utf8"); const before = html;
  const bump = (re, why) => { html = html.replace(re, (m, a, v, z) => { bumps.push(`${why}: v=${v} → v=${+v + 1}`); return a + (+v + 1) + z; }); };
  if (js !== prevJs) {
    if (html.includes(`src="${outName}?v=`)) bump(new RegExp(`(src="${outName.replace(/\./g, "\\.")}\\?v=)(\\d+)(")`), outName);
    else if (html.includes("<!-- WEEKLY-ARTICLES -->")) {   // 新しい月のファイル: 目印の前に <script> を足す
      html = html.replace("<!-- WEEKLY-ARTICLES -->", `<script src="${outName}?v=1"></script>\n<!-- WEEKLY-ARTICLES -->`); bumps.push(`${outName}: <script> を追加(v=1)`);
    } else console.log(`\n★ index.html に目印 <!-- WEEKLY-ARTICLES --> が無い。<script src="${outName}?v=1"></script> を articles-20.js の後ろに手で足す`);
  }
  if (rubyNew || rubyGone) bump(/(data\/reading-ruby\.json\?v=)(\d+)(")/, "reading-ruby.json");
  if (nVi || nId) bump(/(src="content-'\+l\+'\.js\?v=)(\d+)(")/, "content-vi/id.js");
  if (html !== before) fs.writeFileSync(ip, html);
}

// ── 報告 ──
console.log(`\n${DRY ? "[dry] " : ""}${outName}: ${all.length} 本(今回 ${arts.length} 本)／ルビ ${rubyNew} 段落／越 +${nVi}・印 +${nId}`);
for (const s of stats) console.log(`  ${s.pub} ${s.lv}  ${s.zhTitle}  漢字 ${s.han}・${s.paras} 段  級内 ${s.in}%(単語表込み ${s.all}%)  単語 ${s.vocab.length}`);
console.log(`\n読みを直した所 ${log.length} 件 → out/articles-gen/_readings-${plan.month}.txt(必ず目で見る)`);
if (bumps.length) console.log("index.html: " + bumps.join(" / "));
console.log(`
残りの手順(鍵・ネットが要るのでここでは走らせない):
  1) 封面    node scripts/fetch-article-cover.mjs <id> "<英語の検索語>"   → 候補を見て --pick N
  2) 音声    GOOGLE_TTS_KEY=… TTS_RPM=40 WORKERS=1 python3 scripts/tts-regen-articles.py     (新しい段落と単語だけ作る)
  3) 点検    node scripts/validate-articles.mjs
  4) 目で確認 python3 -m http.server 8765 → http://localhost:8765/index.html?artpreview=1
  5) 責任者の OK が出てから: sh scripts/audio-sync-r2.sh → sh scripts/build-dist.sh → wrangler pages deploy(CONTENT-SCHEDULE.md)`);
