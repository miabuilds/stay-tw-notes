#!/usr/bin/env node
// TOCFL 官方考試日程 → data/tocfl-dates.json（examwidget.js 的「下一場 TOCFL」卡讀這個檔）
//
//   node scripts/fetch-tocfl-dates.mjs          抓官網海外場次 + 下面手填的臺灣日程，寫檔
//   node scripts/fetch-tocfl-dates.mjs --dry    只印統計，不寫檔
//
// 海外：https://tocfl.edu.tw/tocfl/index.php/sign_up/entire/list/2 的表格（各地辦事處／學校各辦各的）
// 臺灣：官方每年公告一張 PDF，一年改一次，直接抄在 TW 裡（來源見 SRC.twPdf）。隔年公告後補下一年。
// 只收「聽力閱讀」正式考試（CCCC 兒童、口語、寫作不收）。
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "data/tocfl-dates.json");
const DRY = process.argv.includes("--dry");
const SRC = {
  tw: "https://tocfl.edu.tw/tocfl/index.php/sign_up/tw",
  twPdf: "https://tocfl.edu.tw/tocfl/assets/files/Test%20in%20Taiwan/2027%20Schedule.pdf",
  world: "https://tocfl.edu.tw/tocfl/index.php/sign_up/entire/list/2",
};

// 2027 年臺灣考區定期考試日程表（聽力閱讀・電腦化適性測驗）。d=第一天 d2=第二天 r1/r2=報名起迄 res=成績公告
const TW = [
  { d: "2027-01-09", d2: "2027-01-10", r1: "2026-11-30", r2: "2026-12-11", res: "2027-01-29" },
  { d: "2027-03-06", d2: "2027-03-07", r1: "2027-01-18", r2: "2027-01-29", res: "2027-03-26" },
  { d: "2027-05-15", d2: "2027-05-16", r1: "2027-04-05", r2: "2027-04-16", res: "2027-06-04" },
  { d: "2027-06-26", d2: "2027-06-27", r1: "2027-05-17", r2: "2027-05-28", res: "2027-07-16" },
  { d: "2027-08-07", d2: "2027-08-08", r1: "2027-06-28", r2: "2027-07-09", res: "2027-08-27" },
  { d: "2027-11-06", d2: "2027-11-07", r1: "2027-09-27", r2: "2027-10-08", res: "2027-11-26" },
  { d: "2027-12-18", d2: "2027-12-19", r1: "2027-11-08", r2: "2027-11-19", res: "2028-01-11" },
];

// 官網英文國名 → ISO 3166-1 alpha-2（畫面用 Intl.DisplayNames 轉成各語言國名）
const ISO = {
  "Japan": "JP", "Korea": "KR", "Vietnam": "VN", "Indonesia": "ID", "Thailand": "TH", "United States": "US",
  "Myanmar": "MM", "India": "IN", "Cambodia": "KH", "Malaysia": "MY", "France": "FR", "Poland": "PL",
  "New Zealand": "NZ", "Mongolia": "MN", "Canada": "CA", "Kingdom of Eswatini": "SZ", "Laos": "LA",
  "Czech Republic": "CZ", "Australia": "AU", "Türkiye": "TR", "Argentina": "AR", "Brazil": "BR",
  "Philippines": "PH", "Switzerland": "CH", "Sweden": "SE", "Spain": "ES", "Austria": "AT", "U.K.": "GB",
  "South Africa": "ZA", "St. Lucia": "LC", "Ireland": "IE", "Slovenia": "SI", "Germany": "DE", "Italy": "IT",
  "Netherlands": "NL", "Belgium": "BE", "Hungary": "HU", "Singapore": "SG", "Hong Kong": "HK", "Macau": "MO",
  "Mexico": "MX", "Paraguay": "PY", "Chile": "CL", "Russia": "RU", "Israel": "IL", "Jordan": "JO",
  "Saudi Arabia": "SA", "Belize": "BZ", "Guatemala": "GT", "Honduras": "HN", "Palau": "PW", "Fiji": "FJ",
};

const today = () => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s);
const text = (h) => h.replace(/<!--[\s\S]*?-->/g, "").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();

function parse(html) {
  const rows = [];
  const re = /<tr>\s*<td class="continent_eng">([\s\S]*?)<\/tr>/g;
  let m;
  while ((m = re.exec(html))) {
    const body = m[1].replace(/<!--[\s\S]*?-->/g, "");
    const tds = [...body.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((x) => text(x[1]));
    // tds: 0 國家 1 主辦 2 測驗日期(場次編號) 3 報名日期 4 地點 5 性質 6 費用 7 聯絡
    if (tds.length < 6) continue;
    const d = (tds[2].match(/\d{4}-\d{2}-\d{2}/) || [""])[0];
    const reg = tds[3].match(/(\d{4}-\d{2}-\d{2})\s*~\s*(\d{4}-\d{2}-\d{2})/);
    rows.push({ country: tds[0], d, r1: reg ? reg[1] : "", r2: reg ? reg[2] : "", place: tds[4], kind: tds[5] });
  }
  return rows;
}

// 聽力閱讀正式考試才收。"FM-TOCFL-LR-PR-1" 是官網沒轉成文字的代碼(LR = Listening Reading)
const isLR = (k) => !/CCCC|Speaking|Writing/i.test(k) && (/Listening Reading/i.test(k) || /TOCFL-LR/i.test(k));

async function main() {
  const res = await fetch(SRC.world, { headers: { "User-Agent": "Mozilla/5.0" } });
  if (!res.ok) throw new Error("官網回 " + res.status);
  const rows = parse(await res.text());
  if (rows.length < 100) throw new Error("只解析到 " + rows.length + " 列，官網版面可能改了，不寫檔");

  const t = today(), unknown = new Set(), world = {};
  for (const r of rows) {
    if (!isDate(r.d) || r.d < t || !isLR(r.kind)) continue;
    const cc = ISO[r.country];
    if (!cc) { unknown.add(r.country); continue; }
    // 同一國同一天、同一段報名期間的場次併成一筆，地點列在 p
    const list = (world[cc] = world[cc] || []);
    let e = list.find((x) => x.d === r.d && x.r1 === r.r1 && x.r2 === r.r2);
    if (!e) list.push((e = { d: r.d, r1: r.r1, r2: r.r2, p: [] }));
    if (r.place && !e.p.includes(r.place)) e.p.push(r.place);
  }
  for (const cc of Object.keys(world)) world[cc].sort((a, b) => (a.d + a.r2).localeCompare(b.d + b.r2));

  const out = { updated: t, src: { tw: SRC.tw, world: SRC.world }, tw: TW.filter((x) => (x.d2 || x.d) >= t), world };
  const n = Object.values(world).reduce((s, l) => s + l.length, 0);
  console.log(`官網 ${rows.length} 列 → 今天以後的聽讀場次 ${n} 筆、${Object.keys(world).length} 國；臺灣 ${out.tw.length} 梯次`);
  console.log(Object.entries(world).map(([k, l]) => `${k}:${l.length}`).join(" "));
  if (unknown.size) console.log("⚠️ 沒對到 ISO 的國名（補進 ISO 表）:", [...unknown].join(", "));
  if (!out.tw.length) console.log("⚠️ 臺灣日程已全部過期，補下一年的 TW");
  if (DRY) return;
  fs.writeFileSync(OUT, JSON.stringify(out) + "\n");
  console.log("寫入 " + path.relative(ROOT, OUT) + "（" + fs.statSync(OUT).size + " bytes）");
}
main().catch((e) => { console.error("失敗:", e.message); process.exit(1); });
