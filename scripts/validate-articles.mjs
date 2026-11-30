// 週更記事(articles-w*.js に入っている pub つきの記事)をまとめて点検する。1 つでも落ちたら exit 1。
//   node scripts/validate-articles.mjs                 全部
//   node scripts/validate-articles.mjs --month 2026-12 その月のファイルだけ
//   node scripts/validate-articles.mjs --require-audio 音声が 1 本でも欠けていたら落とす(部署の直前に使う)
//
// 見るもの: 形(id・pub は月曜・lv・分類・1 週に入門 1 ＋中級 1)／本文の関門(繁体字・大陸用語・台語・字数・級内率)／
//           拼音は 1 字 1 音節・台灣讀音・官方表の読み／単語の読みが官方表どおり／日英韓＋越印の訳／
//           全段落にルビ(data/reading-ruby.json)／封面(600×600)と出典／音声(audio/manifest.json)は 有・無 を数える／index.html の <script>
import fs from "node:fs";
import path from "node:path";
import { ROOT, TBCL, LV, CATS, zyNorm, loadOld, loadWeekly, weeklyFiles, alignPara, checkZh, checkTr, coverage, hanzi, pubOk, isMonday, syl2zy } from "./articles-lib.mjs";

const args = process.argv.slice(2);
const MONTH = args.includes("--month") ? args[args.indexOf("--month") + 1] : null;
const NEED_AUDIO = args.includes("--require-audio");
const old = loadOld();
const weekly = loadWeekly().filter((a) => !MONTH || a._file === `articles-w${MONTH}.js`);
if (!weekly.length) { console.error("週更記事が 1 本も無い" + (MONTH ? `(articles-w${MONTH}.js)` : "")); process.exit(1); }

const ruby = JSON.parse(fs.readFileSync(path.join(ROOT, "data/reading-ruby.json"), "utf8"));
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "audio/manifest.json"), "utf8"));
const VI = new Function(fs.readFileSync(path.join(ROOT, "content-vi.js"), "utf8") + "\nreturn STW_VI_CONTENT;")();
const ID = new Function(fs.readFileSync(path.join(ROOT, "content-id.js"), "utf8") + "\nreturn STW_ID_CONTENT;")();
const credits = fs.readFileSync(path.join(ROOT, "images/articles/CREDITS.md"), "utf8");
const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
const CAT_E = new Set(Object.values(CATS).map((c) => c.e));

// JPEG の縦横(SOF マーカー)
function jpegSize(file) {
  const b = fs.readFileSync(file); if (b[0] !== 0xff || b[1] !== 0xd8) return null;
  for (let i = 2; i + 9 < b.length;) {
    if (b[i] !== 0xff) { i++; continue; }
    const m = b[i + 1];
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { h: b.readUInt16BE(i + 5), w: b.readUInt16BE(i + 7) };
    i += 2 + b.readUInt16BE(i + 2);
  }
  return null;
}

let fail = 0, audioHave = 0, audioMiss = 0; const rows = [];
const seenId = new Set(old.map((a) => a.id)), seenTitle = new Set(old.map((a) => a.zhTitle));
for (const a of weekly) {
  const err = [], warn = [];
  // ── 形 ──
  if (!/^[a-z0-9-]{3,60}$/.test(a.id || "")) err.push("id が不正");
  if (seenId.has(a.id)) err.push("id が重複"); seenId.add(a.id);
  if (seenTitle.has(a.zhTitle)) err.push("題が既存と同じ"); seenTitle.add(a.zhTitle);
  if (!pubOk(a.pub)) err.push("pub が YYYY-MM-DD でない: " + a.pub);
  else if (!isMonday(a.pub)) err.push(`pub ${a.pub} が月曜でない`);
  if (!LV[a.lv]) err.push("lv が L1-2 / L3-4 でない: " + a.lv);
  if (!a.cat || !CAT_E.has(a.cat.e)) err.push("cat.e が 6 分類の対応表に無い: " + (a.cat && a.cat.e));
  // ── 本文・読み ──
  const paras = (a.paras || []).map((p) => { const al = alignPara(p.z, p.py); if (al.err) err.push(al.err); return { z: p.z, p: al.p || [] }; });
  const vw = (a.vocab || []).map((v) => v.w);
  if (LV[a.lv] && !err.length) { const c = checkZh({ zhTitle: a.zhTitle, paras, vocab: vw }, a.lv); err.push(...c.err); warn.push(...c.warn); }
  for (const v of a.vocab || []) {
    const off = TBCL[v.w];
    if (off && (v.zy !== zyNorm(off[1]) || v.py !== String(off[2]).replace(/\s+/g, ""))) err.push(`単語「${v.w}」の読みが官方表と違う: ${v.zy}｜${v.py} ／ 官方 ${zyNorm(off[1])}｜${off[2]}`);
    if (String(v.zy || "").split(" ").filter(Boolean).length !== hanzi(v.w).length) err.push(`単語「${v.w}」の注音の音節数が字数と違う: ${v.zy}`);
    if (!/[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/.test(v.py || "")) err.push(`単語「${v.w}」の拼音に声調記号が無い: ${v.py}`);
  }
  // ── ルビ ──
  let noRuby = 0;
  paras.forEach((p, i) => {
    const r = ruby[p.z];
    if (!r || !Array.isArray(r.p) || !Array.isArray(r.z) || r.p.length !== [...p.z].length || r.z.length !== r.p.length) { noRuby++; return; }
    if (p.p.length && r.p.some((s, k) => s !== p.p[k])) err.push(`段落 ${i + 1}: ルビの拼音が本文の py 欄と食い違う`);
    if (r.p.some((s, k) => s && syl2zy(s) !== r.z[k])) err.push(`段落 ${i + 1}: ルビの注音と拼音が食い違う`);
  });
  if (noRuby) err.push(`ルビの無い段落 ${noRuby} 個(build-articles.mjs を走らせる)`);
  // ── 訳(日英韓は記事の中、越印は英文をキーにした疊層)──
  const ov = (m) => (m && typeof m.e === "string" ? Object.assign({}, m, { vi: VI[m.e.trim()], id: ID[m.e.trim()] }) : m);
  err.push(...checkTr({ title: ov(a.title), intro: ov(a.intro), note: ov(a.note), paras: (a.paras || []).map((p) => ov(p.m)),
    vocab: (a.vocab || []).map((v) => Object.assign({ w: v.w }, ov(v.m))) }, paras.length, vw));
  // ── 封面 ──
  const img = path.join(ROOT, "images/articles", a.id + ".jpg");
  if (!fs.existsSync(img)) err.push("封面が無い: images/articles/" + a.id + ".jpg");
  else { const s = jpegSize(img); if (!s || s.w !== 600 || s.h !== 600) err.push(`封面が 600×600 の jpg でない(${s ? s.w + "×" + s.h : "読めない"})`); }
  if (!credits.includes(`| ${a.id} |`)) err.push("封面の出典が images/articles/CREDITS.md に無い");
  // ── 音声 ──
  const need = [...paras.map((p) => p.z), ...vw], miss = need.filter((k) => !manifest[k]);
  audioHave += need.length - miss.length; audioMiss += miss.length;
  if (miss.length && NEED_AUDIO) err.push(`音声が無い ${miss.length}/${need.length}`);
  // ── <script> ──
  if (!html.includes(`src="${a._file}?v=`)) err.push(`index.html に ${a._file} の <script> が無い`);

  const cv = LV[a.lv] && paras.every((p) => p.p.length) ? coverage(paras.map((p) => p.z), vw, a.lv) : null;
  rows.push({ a, err, warn, han: hanzi(paras.map((p) => p.z).join("")).length, cv, audio: `${need.length - miss.length}/${need.length}` });
  if (err.length) fail++;
}
// 1 週に 入門 1 ＋ 中級 1
const byPub = {};
for (const a of weekly) (byPub[a.pub] = byPub[a.pub] || []).push(a.lv);
const weekErr = Object.entries(byPub).filter(([, l]) => l.sort().join(",") !== "L1-2,L3-4").map(([d, l]) => `${d}: ${l.join("＋")}(入門 1 ＋ 中級 1 にする)`);

for (const r of rows.sort((x, y) => (x.a.pub + x.a.lv < y.a.pub + y.a.lv ? -1 : 1))) {
  console.log(`${r.err.length ? "✗" : "✓"} ${r.a.pub} ${r.a.lv} ${r.a.id}  漢字 ${r.han}・${r.a.paras.length} 段` +
    (r.cv ? `  級内 ${(r.cv.in * 100).toFixed(1)}%(単語表込み ${(r.cv.all * 100).toFixed(1)}%)` : "") + `  単語 ${r.a.vocab.length}  音声 ${r.audio}`);
  for (const e of r.err) console.log("    ✗ " + e);
  for (const w of r.warn) console.log("    ・" + w);
}
for (const e of weekErr) console.log("✗ " + e);
console.log(`\n記事 ${weekly.length} 本 ／ 不合格 ${fail} 本${weekErr.length ? ` ／ 週の組み合わせ ✗ ${weekErr.length}` : ""} ／ 音声 有 ${audioHave}・無 ${audioMiss}` +
  (audioMiss && !NEED_AUDIO ? "(音声が無い所は瀏覽器の合成音になる。部署の前に tts-regen-articles.py → --require-audio で再点検)" : ""));
process.exit(fail || weekErr.length ? 1 : 0);
