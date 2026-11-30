#!/usr/bin/env node
// data/tocfl-practice.json 的機器檢查：結構、根據句真的在原文裡、選項不重複、空格數對得上、沒混進簡體字。
//   node scripts/check-tocfl-practice.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const data = JSON.parse(fs.readFileSync(path.join(ROOT, "data/tocfl-practice.json"), "utf8"));
let simp = [];
try { const j = JSON.parse(fs.readFileSync(path.join(ROOT, "data/tbcl/simplified-only.json"), "utf8")); simp = typeof j === "string" ? [...j] : Array.isArray(j) ? j : Object.keys(j); simp = simp.filter((c) => /[\u4e00-\u9fff]/.test(c)); } catch (e) { console.log("（沒有 data/tbcl/simplified-only.json，略過簡體字檢查）"); }
const errs = [], ids = new Set(), count = {};
const bad = (id, m) => errs.push(id + "：" + m);
for (const s of data.sets) {
  if (ids.has(s.id)) bad(s.id, "id 重複"); ids.add(s.id);
  if (!/^[ABC]$/.test(s.band) || !/^[LR]$/.test(s.skill)) bad(s.id, "band/skill 不對");
  if (!s.id.startsWith(s.band + "-" + s.skill + "-")) bad(s.id, "id 跟 band/skill 對不上");
  const isL = s.skill === "L";
  if (isL !== ["dialog", "talk"].includes(s.type) || (!isL && !["para", "cloze", "notice", "read"].includes(s.type))) bad(s.id, "type 不對：" + s.type);
  const body = isL ? s.lines.map((l) => l[1]).join("\n") : s.text;
  if (!body) bad(s.id, "沒有內文");
  if (isL) s.lines.forEach((l) => { if (!/^[MFN]$/.test(l[0]) || !l[1]) bad(s.id, "lines 格式不對"); });
  const cloze = s.type === "para" || s.type === "cloze";
  if (cloze) {
    const n = (s.text.match(/（\d+）/g) || []).length;
    if (n !== s.qs.length) bad(s.id, `空格 ${n} 個、題目 ${s.qs.length} 題`);
    s.qs.forEach((q, i) => { if (!s.text.includes("（" + (i + 1) + "）")) bad(s.id, "找不到空格（" + (i + 1) + "）"); });
    if (s.type === "para") { if (!Array.isArray(s.bank) || new Set(s.bank).size !== s.bank.length) bad(s.id, "bank 有問題"); if (new Set(s.qs.map((q) => q.ans)).size !== s.qs.length) bad(s.id, "para 每個詞只能用一次"); }
  }
  s.qs.forEach((q, i) => {
    const tag = s.id + " Q" + (i + 1), opts = s.type === "para" ? s.bank : q.opts;
    if (!Array.isArray(opts) || opts.length < 4) return bad(tag, "選項不足");
    if (new Set(opts).size !== opts.length) bad(tag, "選項重複");
    if (!(q.ans >= 0 && q.ans < opts.length)) bad(tag, "ans 超出範圍");
    if (!q.why) bad(tag, "沒有詳解");
    if (!cloze) { if (!q.q) bad(tag, "沒有題目"); if (!q.ev || !body.includes(q.ev)) bad(tag, "根據句不在原文裡：" + q.ev); }
    count[s.band + s.skill] = (count[s.band + s.skill] || 0) + 1;
  });
  const all = JSON.stringify(s);
  for (const ch of simp) if (ch.length === 1 && all.includes(ch)) bad(s.id, "疑似簡體字：" + ch);
}
console.log("題數：", Object.entries(count).map(([k, v]) => k + "=" + v).join(" "), "｜合計", Object.values(count).reduce((a, b) => a + b, 0));
if (errs.length) { console.log("✗ " + errs.length + " 個問題\n" + errs.join("\n")); process.exit(1); }
console.log("✓ 全部通過");
