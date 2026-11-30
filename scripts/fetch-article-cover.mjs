// 文章の封面を Openverse(CC0 / Public Domain Mark だけ)から探す。読むだけの GET、鍵は要らない。macOS の sips で裁つ。
//   node scripts/fetch-article-cover.mjs <id> "<英語の検索語>" [件数]   候補を out/covers/<id>/N.jpg に 600×600 で保存
//   COVER_SOURCE=flickr / COVER_EXCLUDE=wikimedia を付けると出所を絞れる(Wikimedia が 429 を返す時)
//   node scripts/fetch-article-cover.mjs <id> --pick N                  その候補を images/articles/<id>.jpg に置き、CREDITS.md に出典を足す
// 候補は必ず目で見てから選ぶ: 主題が写っているか／簡体字・日本語・ハングルなど別の言語の看板が写っていないか／人の顔が大写しでないか
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { ROOT } from "./articles-lib.mjs";

const [id, a2, a3] = process.argv.slice(2);
if (!id || !a2) { console.error('使い方: node scripts/fetch-article-cover.mjs <id> "<query>" [件数] ／ <id> --pick N'); process.exit(1); }
const dir = path.join(ROOT, "out/covers", id);
const UA = { "User-Agent": "article-cover-fetch/1.0" };

if (a2 === "--pick") {
  const meta = JSON.parse(fs.readFileSync(path.join(dir, "meta.json"), "utf8")).find((m) => String(m.n) === String(a3));
  if (!meta) { console.error("その番号の候補が無い"); process.exit(1); }
  fs.copyFileSync(path.join(dir, meta.n + ".jpg"), path.join(ROOT, "images/articles", id + ".jpg"));
  const cp = path.join(ROOT, "images/articles/CREDITS.md");
  const cell = (s) => String(s || "-").replace(/\|/g, "/").replace(/\s+/g, " ").trim().slice(0, 60) || "-";
  const row = `| ${id} | ${cell(meta.title)} | ${cell(meta.creator)} | ${meta.license === "cc0" ? "CC0" : "PDM"} | ${meta.landing} |`;
  const lines = fs.readFileSync(cp, "utf8").replace(/\n+$/, "").split("\n").filter((l) => !l.startsWith(`| ${id} |`));
  // 表は id の順。見出し 2 行の後ろで、入るべき位置に差し込む
  const at = lines.findIndex((l, i) => i > lines.findIndex((x) => x.startsWith("|---")) && l.startsWith("| ") && l.slice(2) > id);
  if (at < 0) lines.push(row); else lines.splice(at, 0, row);
  fs.writeFileSync(cp, lines.join("\n") + "\n");
  console.log("置いた: images/articles/" + id + ".jpg\n" + row);
  process.exit(0);
}

const n = Number(a3 || 8);   // 匿名の API は 1 回 20 件まで
const url = `https://api.openverse.org/v1/images/?q=${encodeURIComponent(a2)}&license=cc0,pdm&page_size=20&mature=false` + (process.env.COVER_SOURCE ? `&source=${process.env.COVER_SOURCE}` : "") + (process.env.COVER_EXCLUDE ? `&excluded_source=${process.env.COVER_EXCLUDE}` : "");
// COVER_SOURCE=flickr のように出所を絞れる。Wikimedia は続けて取ると 429 を返すので、1 回断られたらその回はもう叩かない
const res = await fetch(url, { headers: UA });
if (!res.ok) { console.error("Openverse " + res.status); process.exit(1); }
const list = (await res.json()).results || [];
fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
const meta = [], blocked = new Set();
for (const r of list) {
  if (meta.length >= n) break;
  const host = new URL(r.url).host; if (blocked.has(host)) continue;
  if (!["cc0", "pdm"].includes(r.license)) continue;
  if (r.width && r.height && Math.min(r.width, r.height) < 600) continue;      // 小さい絵は引き伸ばさない
  const k = meta.length + 1, raw = path.join(dir, `raw-${k}`), out = path.join(dir, `${k}.jpg`);
  try {
    let im = await fetch(r.url, { headers: UA, signal: AbortSignal.timeout(40000) });
    if (!im.ok) { if (im.status === 429) blocked.add(host); console.log(`   (取れない ${im.status}: ${String(r.title).slice(0, 40)})`); continue; }
    fs.writeFileSync(raw, Buffer.from(await im.arrayBuffer()));
    const info = execFileSync("sips", ["-g", "pixelWidth", "-g", "pixelHeight", raw]).toString();
    const w = +/pixelWidth: (\d+)/.exec(info)[1], h = +/pixelHeight: (\d+)/.exec(info)[1], s = Math.min(w, h);
    if (s < 600) { fs.rmSync(raw); continue; }
    // 裁つ(中央の正方形)→ 縮める、を 2 回に分ける。1 回で両方渡すと縦長の写真が 399×600 のように歪んだ大きさで出た
    execFileSync("sips", ["-c", String(s), String(s), raw, "--out", raw + ".sq"], { stdio: "ignore" });
    execFileSync("sips", ["-z", "600", "600", "-s", "format", "jpeg", "-s", "formatOptions", "82", raw + ".sq", "--out", out], { stdio: "ignore" });
    fs.rmSync(raw); fs.rmSync(raw + ".sq");
    const chk = execFileSync("sips", ["-g", "pixelWidth", "-g", "pixelHeight", out]).toString();
    if (!/pixelWidth: 600/.test(chk) || !/pixelHeight: 600/.test(chk)) { fs.rmSync(out); console.log(`   (600×600 に出来ない: ${String(r.title).slice(0, 40)})`); continue; }
    meta.push({ n: k, title: r.title, creator: r.creator, license: r.license, landing: r.foreign_landing_url, src: r.url });
    console.log(`${k}. [${r.license}] ${String(r.title).slice(0, 60)} — ${r.creator || "-"}  ${r.foreign_landing_url}`);
  } catch (e) { console.log(`   (失敗: ${String(e.message).slice(0, 60)})`); try { fs.rmSync(raw, { force: true }); } catch (_) {} }
}
fs.writeFileSync(path.join(dir, "meta.json"), JSON.stringify(meta, null, 1));
console.log(`\n候補 ${meta.length} 枚 → ${path.relative(ROOT, dir)}/N.jpg(見てから: node scripts/fetch-article-cover.mjs ${id} --pick N)`);
