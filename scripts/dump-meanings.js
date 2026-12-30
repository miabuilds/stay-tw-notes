// 列出所有單字的 j/e/k 意思（給「聽單字也唸出意思」產音檔用）。node scripts/dump-meanings.js [--ex] > out.json
const fs = require("fs"), vm = require("vm"), path = require("path");
const ROOT = path.join(__dirname, "..");
const EX = process.argv.includes("--ex");
const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
const files = [...html.matchAll(/src="(vocab-l\d[^"?]*\.js)/g)].map(m => m[1]);
let src = files.map(f => fs.readFileSync(path.join(ROOT, f), "utf8")).join("\n;\n").replace(/^(const|let) /gm, "var ");
const ctx = { window: {}, console }; ctx.self = ctx.window; vm.createContext(ctx);
vm.runInContext(src, ctx);
const out = { j: {}, e: {}, k: {} };
const seen = new Set();
for (const k of Object.keys(ctx)) {
  const a = ctx[k]; if (!Array.isArray(a)) continue;
  for (const v of a) {
    if (!v || !v.w || !v.m || seen.has(v)) continue; seen.add(v);
    // --ex:改列例句的翻譯(2026-12-30 回饋 #71:例句唸完也唸母語意思),只列中文例句有的
    const src = EX ? (v.ex && v.ex.z ? v.ex : null) : v.m; if (!src) continue;
    for (const L of ["j", "e", "k"]) { const t = src[L]; if (t) out[L][t] = 1; }
  }
}
const r = {}; for (const L in out) r[L] = Object.keys(out[L]);
process.stdout.write(JSON.stringify(r));
