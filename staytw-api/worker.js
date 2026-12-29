// StayTW API — Cloudflare Worker + D1
// - POST /api/feedback      使用者回饋（公開，蜜罐防機器人）
// - POST /api/rc-webhook    RevenueCat webhook（Authorization: Bearer RC_WEBHOOK_SECRET）
// - GET  /api/admin/*       後台資料（Authorization: Bearer ADMIN_TOKEN）
// Secrets: ADMIN_TOKEN, RC_WEBHOOK_SECRET（wrangler secret put）
const ALLOW_ORIGINS = ["https://staytw.pages.dev", "https://miabuilds.github.io", "http://localhost:8471"];

function cors(req) {
  const o = req.headers.get("Origin") || "";
  const ok = ALLOW_ORIGINS.includes(o);   // 精確比對（startsWith だと staytw.pages.dev.evil.com が通ってしまう）
  return {
    "Access-Control-Allow-Origin": ok ? o : ALLOW_ORIGINS[0],
    "Access-Control-Allow-Methods": "GET,POST,PUT,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type,Authorization",
  };
}
// AI 請求一律先走 ai-relay(固定在美國執行的中繼 Worker,service binding AI_RELAY;原始碼 ~/Documents/GitHub/ai-relay)。
// 這支 Worker 會在離用戶最近的機房跑,香港機房直接打 Anthropic 會被地區限制擋 → 香港用戶「AI 沒有回應」(2026-11-30 BirdSpeak 回報)。
// 中繼沒綁到或中繼自己出錯才退回直接打,所以中繼掛了也不會比以前差。
async function aiFetch(env, init) {
  if (env.AI_RELAY) {
    try { const r = await env.AI_RELAY.fetch("https://ai-relay.internal/v1/messages", init); if (r.headers.get("x-relay")) return r; } catch (e) {}
  }
  return fetch("https://api.anthropic.com/v1/messages", init);
}
const json = (data, status, extra) =>
  new Response(JSON.stringify(data), { status: status || 200, headers: { "Content-Type": "application/json", ...extra } });

// ───────────────────── 認証ヘルパー ─────────────────────
const nowMs = () => Date.now();
const nowSec = () => Math.floor(Date.now() / 1000);
const TE = new TextEncoder();

function b64urlToBytes(s) {
  s = String(s).replace(/-/g, "+").replace(/_/g, "/");
  const pad = s.length % 4 ? "=".repeat(4 - (s.length % 4)) : "";
  const bin = atob(s + pad);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return arr;
}
function bytesToB64url(bytes) {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
const decodeJwtPart = (p) => JSON.parse(new TextDecoder().decode(b64urlToBytes(p)));

// Apple / Google の ID トークン（RS256 OIDC JWT）を検証：kid で JWKS を引き、署名＋iss/aud/exp を確認
async function verifyOidcJwt(token, jwksUrl, issuers, audience) {
  const parts = String(token || "").split(".");
  if (parts.length !== 3) return null;
  let header, payload;
  try { header = decodeJwtPart(parts[0]); payload = decodeJwtPart(parts[1]); } catch { return null; }
  if (header.alg !== "RS256") return null;
  if (!issuers.includes(payload.iss)) return null;
  // audience は文字列 or 配列（複数の許容 client id）。Android/iOS/Web で aud が異なるため配列対応。
  if (Array.isArray(audience) ? !audience.includes(payload.aud) : payload.aud !== audience) return null;
  if (!payload.exp || payload.exp < nowSec() - 60) return null;
  let jwks;
  try { jwks = await (await fetch(jwksUrl, { cf: { cacheTtl: 3600 } })).json(); } catch { return null; }
  const jwk = (jwks.keys || []).find(k => k.kid === header.kid);
  if (!jwk) return null;
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64urlToBytes(parts[2]), TE.encode(parts[0] + "." + parts[1]));
  return ok ? payload : null;
}

// ───────────────────── 安全共用（2026-11-07 資安檢查後補）─────────────────────
// 定長比對(token/secret 用,避免 === 的時間差)
function safeEq(a, b) {
  a = String(a || ""); b = String(b || "");
  if (!a || !b || a.length !== b.length) return false;
  let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
// AI 路由的 body 上限(20KB)。超過 → err:"too_large";壞 JSON → err:"bad json"
const MAX_AI_BODY = 20 * 1024;
async function readJson(req, max) {
  let t = ""; try { t = await req.text(); } catch { return { err: "bad json" }; }
  if (t.length > (max || MAX_AI_BODY)) return { err: "too_large" };
  try { return { b: JSON.parse(t) }; } catch { return { err: "bad json" }; }
}
// 全站每日總量保險絲(擋換 IP 刷 AI 的花費):chat_quota key = global:<tag>:<day>,原子 +1 後比上限
async function globalQuota(env, tag, limit) {
  const day = new Date().toISOString().slice(0, 10), k = "global:" + tag + ":" + day;
  const r = await env.DB.prepare("INSERT INTO chat_quota (key,count,day) VALUES (?1,1,?2) ON CONFLICT(key) DO UPDATE SET count=count+1, day=?2 RETURNING count").bind(k, day).first();
  return !r || Number(r.count) <= limit;
}
// ElevenLabs 點數保險(2026-12-29):12/21 升級的 37,706 點 8 天用完 → 改成照「字元」算每日預算,不再照句數。
// - 每天全站最多送 EL_DAILY_CHARS 個字元(含指示詞),超過就退回備用聲音;失敗的那次把字元退回去
// - ElevenLabs 回「額度用完」後 30 分鐘內不再去問(省一趟來回,使用者不用多等)
async function elBudget(env, chars, limit) {
  const day = new Date().toISOString().slice(0, 10), k = "global:tts_el_chars:" + day;
  const r = await env.DB.prepare("INSERT INTO chat_quota (key,count,day) VALUES (?1,?3,?2) ON CONFLICT(key) DO UPDATE SET count=count+?3, day=?2 RETURNING count").bind(k, day, chars).first();
  if (!r || Number(r.count) <= limit) return true;
  await elRefund(env, chars);   // 這句塞不下 → 把剛加的退回去,後面比較短的句子還有機會
  return false;
}
async function elRefund(env, chars) {
  const day = new Date().toISOString().slice(0, 10);
  try { await env.DB.prepare("UPDATE chat_quota SET count=MAX(0,count-?2) WHERE key=?1").bind("global:tts_el_chars:" + day, chars).run(); } catch (e) {}
}
// 好聲音(ElevenLabs)只給付費用戶;免費帳號一共可以試聽 EL_FREE_TRIAL 句(預設 5,一生一次、不分日期),沒登入一律備用聲音(2026-12-29 Mia)。
function elTrialMax(env) { const n = Number(env && env.EL_FREE_TRIAL); return env && env.EL_FREE_TRIAL !== undefined && env.EL_FREE_TRIAL !== "" && n >= 0 ? n : 5; }
async function elTrialLeft(env, uid) {
  try { const r = await env.DB.prepare("SELECT count FROM chat_quota WHERE key=?1").bind("eltrial:u:" + uid).first(); return ((r && r.count) || 0) < elTrialMax(env); } catch (e) { return false; }
}
async function elTrialUse(env, uid) {
  try { await env.DB.prepare("INSERT INTO chat_quota (key,count,day) VALUES (?1,1,'trial') ON CONFLICT(key) DO UPDATE SET count=count+1").bind("eltrial:u:" + uid).run(); } catch (e) {}
}
// 回傳 "paid" / "trial" / ""(不能用好聲音)
async function elAccess(env, uid) {
  if (!uid) return "";
  try { if (await isAdminUid(env, uid) || await serverPremium(env, uid)) return "paid"; } catch (e) {}
  return (await elTrialLeft(env, uid)) ? "trial" : "";
}
const EL_DOWN_KEY = "https://staytw-tts.cache/el-down";
async function elIsDown() { try { return !!(await caches.default.match(new Request(EL_DOWN_KEY))); } catch (e) { return false; } }
async function elMarkDown() { try { await caches.default.put(new Request(EL_DOWN_KEY), new Response("1", { headers: { "Cache-Control": "public, max-age=1800" } })); } catch (e) {} }
// 每 IP 每日計數(原子版)
async function ipQuota(env, req, tag, limit) {
  const ip = req.headers.get("CF-Connecting-IP") || "unknown", day = new Date().toISOString().slice(0, 10);
  const k = ip + ":" + tag + ":" + day;
  const r = await env.DB.prepare("INSERT INTO chat_quota (key,count,day) VALUES (?1,1,?2) ON CONFLICT(key) DO UPDATE SET count=count+1, day=?2 RETURNING count").bind(k, day).first();
  return !r || Number(r.count) <= limit;
}

// StayTW 自前の session トークン（HS256、SESSION_SECRET で署名）
// SESSION_SECRET 沒設就不退回 "dev"(會讓人自己簽 admin session);fetch 開頭已擋,這裡再保險
async function hmacKey(secret) {
  if (!secret) throw new Error("SESSION_SECRET missing");
  return crypto.subtle.importKey("raw", TE.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}
async function signSession(uid, secret) {
  const head = bytesToB64url(TE.encode(JSON.stringify({ alg: "HS256", typ: "JWT" })));
  const ttl = String(uid).startsWith("admin:") ? 86400 : 90 * 86400;   // 管理 session 24h、一般 90 天
  const body = bytesToB64url(TE.encode(JSON.stringify({ uid, iat: nowSec(), exp: nowSec() + ttl })));
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", await hmacKey(secret), TE.encode(head + "." + body)));
  return `${head}.${body}.${bytesToB64url(sig)}`;
}
async function verifySession(token, secret, env) {
  const parts = String(token || "").split(".");
  if (parts.length !== 3) return null;
  const ok = await crypto.subtle.verify("HMAC", await hmacKey(secret), b64urlToBytes(parts[2]), TE.encode(parts[0] + "." + parts[1]));
  if (!ok) return null;
  let payload; try { payload = decodeJwtPart(parts[1]); } catch { return null; }
  if (!payload.exp || payload.exp < nowSec()) return null;
  const uid = payload.uid || null;
  if (!uid) return null;
  // 撤銷:刪帳號後 auth_users 沒這個 uid → 舊 token 立刻失效(admin: session 不在 auth_users,只看期限)
  if (env && env.DB && !String(uid).startsWith("admin:")) {
    const r = await env.DB.prepare("SELECT 1 AS x FROM auth_users WHERE uid=?1").bind(uid).first();
    if (!r) return null;
  }
  return uid;
}

// サーバー側の Premium 判定(AI 會話の場数用)。クライアントの「stw_premium」は信用しない。
//   ・推薦で付いた entitlements
//   ・RevenueCat の正式取引:この uid(または aliases にこの uid を含む)の、まだ期限内の購入/更新、または買い切り。返金されていれば無効
// ── 取消問卷(2026-11-19 Mia):取消都是在 App Store / Play 的設定裡按的,我們攔不到那一刻。
// RevenueCat webhook 會送 CANCELLATION 進 rc_events → 這個帳號下次開 App/網頁時 /api/me 帶 cancelAsk,前端跳一次問卷。
// 只問「自己取消」(UNSUBSCRIBE)和韓國常見的「未同意漲價」(PRICE_INCREASE);扣款失敗、退款不問。
// 之後又續訂/重訂就不問;一次取消只問一次(答了或略過都記在 cancel_survey)。
const CANCEL_REASONS = ["price", "trial_only", "level", "no_time", "feature", "bug", "other_app", "forgot", "other"];
async function cancelSurveyTable(env) {
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS cancel_survey (id INTEGER PRIMARY KEY AUTOINCREMENT, uid TEXT NOT NULL, event_ts TEXT, product_id TEXT, period_type TEXT, store TEXT, country TEXT, cancel_reason TEXT, reason TEXT, note TEXT, lang TEXT, skipped INTEGER DEFAULT 0, created_at TEXT DEFAULT (datetime('now')))").run();
}
async function cancelAskOf(env, uid) {
  try {
    if (!uid) return null;
    const ev = await env.DB.prepare(
      `SELECT ts, product_id, country, json_extract(raw,'$.event.period_type') pt, json_extract(raw,'$.event.store') store, json_extract(raw,'$.event.cancel_reason') cr
       FROM rc_events WHERE app_user_id=?1 AND environment='PRODUCTION' AND event_type='CANCELLATION' AND ts > datetime('now','-45 day') ORDER BY ts DESC LIMIT 1`).bind(uid).first();
    if (!ev || !["UNSUBSCRIBE", "PRICE_INCREASE"].includes(String(ev.cr || ""))) return null;
    const back = await env.DB.prepare("SELECT 1 x FROM rc_events WHERE app_user_id=?1 AND environment='PRODUCTION' AND event_type IN ('INITIAL_PURCHASE','RENEWAL','UNCANCELLATION','NON_RENEWING_PURCHASE') AND ts > ?2 LIMIT 1").bind(uid, ev.ts).first();
    if (back) return null;
    await cancelSurveyTable(env);
    const done = await env.DB.prepare("SELECT 1 x FROM cancel_survey WHERE uid=?1 AND event_ts=?2 LIMIT 1").bind(uid, ev.ts).first();
    if (done) return null;
    return { at: ev.ts, product: ev.product_id || "", trial: String(ev.pt || "") === "TRIAL", store: ev.store || "", country: ev.country || "", cr: ev.cr || "" };
  } catch (e) { return null; }
}

// ── 取消後的限時價(2026-12-04 Mia):答過(或略過)取消問卷的帳號,到「原訂閱到期後 72 小時」為止,付費牆給家族價那組商品(原價約 8 折)。
// 做法:這段期間 /api/family 回 true,App 原生付費牆就會自己換成 *_family 商品,不用發新版。一個帳號只給一次(看第一筆問卷),之後又買了就結束。
// ── 新年檔(2026-12-11 Mia 定案)── 台灣時間 2026-12-24 00:00 ~ 2027-01-03 23:59:59。
// 這段期間登入的人付費牆一律給家族價那組商品(約 8 折),做法跟上面的取消後限時價一樣:/api/family 回 true,不用發新版。
// 時間一到自動結束,不必回來拆。預覽環境可設 SALE_FORCE="1" 強制打開來驗畫面(正式環境不要設)。
const NY_SALE = { id: "newyear_2027", start: Date.UTC(2026, 11, 23, 16, 0, 0), end: Date.UTC(2027, 0, 3, 15, 59, 59) };
function saleNow(env, t) {
  t = t || Date.now();
  if (env && env.SALE_FORCE === "1") return { id: NY_SALE.id, endsAt: NY_SALE.end, forced: true };
  return t >= NY_SALE.start && t <= NY_SALE.end ? { id: NY_SALE.id, endsAt: NY_SALE.end } : null;
}
const WINBACK_MS = 72 * 3600e3;
async function winbackOf(env, uid) {
  try {
    if (!uid) return null;
    await cancelSurveyTable(env);
    const row = await env.DB.prepare("SELECT event_ts, created_at FROM cancel_survey WHERE uid=?1 ORDER BY id ASC LIMIT 1").bind(uid).first();
    if (!row) return null;
    const answered = Date.parse(String(row.created_at).replace(" ", "T") + "Z") || 0;
    if (!answered) return null;
    let exp = 0;
    try {
      const ev = await env.DB.prepare("SELECT json_extract(raw,'$.event.expiration_at_ms') x FROM rc_events WHERE app_user_id=?1 AND event_type='CANCELLATION' AND ts=?2 LIMIT 1").bind(uid, row.event_ts).first();
      exp = Number(ev && ev.x) || 0;
    } catch (e) {}
    if (exp > answered + 35 * 86400e3) exp = 0;   // 年繳取消的到期日在幾個月後,不拿來延長
    const endsAt = Math.max(answered, exp) + WINBACK_MS;
    if (Date.now() > endsAt) return null;
    const back = await env.DB.prepare("SELECT 1 x FROM rc_events WHERE app_user_id=?1 AND environment='PRODUCTION' AND event_type IN ('INITIAL_PURCHASE','RENEWAL','UNCANCELLATION','NON_RENEWING_PURCHASE') AND ts > ?2 LIMIT 1").bind(uid, row.event_ts).first();
    if (back) return null;
    return { endsAt };
  } catch (e) { return null; }
}

async function serverPremium(env, uid) {
  if (!uid) return false;
  try {
    // 白名單(管理者)。App の paywall.js の WHITELIST_HASHES と同じ人。購入記録が無いので ここで先に認める
    const au = await env.DB.prepare("SELECT email FROM auth_users WHERE uid=?1").bind(uid).first();
    if (au && au.email && ADMIN_EMAILS.includes(String(au.email).toLowerCase())) return true;
    // 贈送 Premium 的白名單（朋友、合作 KOL）：存在 D1 comp_emails，不寫進程式碼（StayKR 同款）
    if (au && au.email && await env.DB.prepare("SELECT email FROM comp_emails WHERE email=?1").bind(String(au.email).toLowerCase()).first()) return true;
    const ent = await env.DB.prepare("SELECT status, expires_at FROM entitlements WHERE uid=?1").bind(uid).first();
    if (ent && ent.status === "active" && (ent.expires_at || 0) > nowMs()) return true;
    const rows = (await env.DB.prepare(
      `SELECT event_type t, COALESCE(json_extract(raw,'$.event.expiration_at_ms'),json_extract(raw,'$.expiration_at_ms')) ems,
              COALESCE(json_extract(raw,'$.event.cancel_reason'),json_extract(raw,'$.cancel_reason')) cr
       FROM rc_events WHERE environment='PRODUCTION' AND (app_user_id=?1 OR instr(raw, ?2) > 0) ORDER BY id`)
      .bind(uid, '"' + uid + '"').all()).results || [];
    // ↑ 以前是 raw LIKE '%"uid"%'。D1 的 LIKE 樣式上限 50 bytes,Apple 登入的 uid(apple:000333.…)超過 → 查詢報錯 →
    //   catch 回 false → Apple 登入的付費用戶全被當免費(AI 會話一天 1 場)。2026-10-18 韓國用戶回報才發現,改用 instr。
    let exp = 0, life = false, refunded = false;
    for (const r of rows) {
      if (r.t === "NON_RENEWING_PURCHASE") life = true;
      if (["INITIAL_PURCHASE", "RENEWAL", "UNCANCELLATION", "PRODUCT_CHANGE"].includes(r.t) && r.ems) { exp = Math.max(exp, Number(r.ems)); refunded = false; }
      if (r.t === "CANCELLATION" && r.cr === "CUSTOMER_SUPPORT") refunded = true;
    }
    if (!refunded && (life || exp > nowMs())) return true;
    if (refunded) return false;
    return await rcPremium(env, uid);
  } catch (e) { return false; }
}
// 新年檔不給誰(2026-12-25 Mia):已經付費中的人不要看到特價;但「只有月費」的人想趁檔期改買年繳/買斷,照樣給折扣。
// 回 true = 不給。付費中卻查不出是月費的(白名單、贈送、推薦天數、匿名購買後才登入…)一律不給。
async function saleBlocked(env, uid) {
  try {
    if (!(await serverPremium(env, uid))) return false;
    const ent = await env.DB.prepare("SELECT plan, status, expires_at FROM entitlements WHERE uid=?1").bind(uid).first();
    const entOn = !!(ent && ent.status === "active" && (ent.expires_at || 0) > nowMs());
    if (entOn && /year|life/i.test(String(ent.plan || ""))) return true;   // 官網買的年費/買斷
    const rows = (await env.DB.prepare(
      `SELECT event_type t, product_id pid, COALESCE(json_extract(raw,'$.event.expiration_at_ms'),json_extract(raw,'$.expiration_at_ms')) ems
       FROM rc_events WHERE environment='PRODUCTION' AND (app_user_id=?1 OR instr(raw, ?2) > 0) ORDER BY id`)
      .bind(uid, '"' + uid + '"').all()).results || [];
    let pid = "", exp = 0;
    for (const r of rows) {
      if (r.t === "NON_RENEWING_PURCHASE") return true;   // 買斷
      if (["INITIAL_PURCHASE", "RENEWAL", "UNCANCELLATION", "PRODUCT_CHANGE"].includes(r.t) && r.ems && Number(r.ems) >= exp) { exp = Number(r.ems); pid = String(r.pid || ""); }
    }
    const rcOn = exp > nowMs();
    if (rcOn && !/month/i.test(pid)) return true;          // 年繳(含年繳試用中)
    return !((rcOn && /month/i.test(pid)) || (entOn && String(ent.plan || "") === "monthly"));   // 只有月費 → 給;其他查不出來的 → 不給
  } catch (e) { return true; }
}
// 先買後登入:匿名 ID 買的,App 之後 Purchases.logIn(uid) 會在 RevenueCat 併帳,但 webhook 不會通知 → rc_events 裡沒有這個 uid。
//   2026-11-11 日本年費用戶回報 AI 會話只有免費額度才發現(10/21 匿名買、20 秒後 Apple 登入)。
//   本機查不到時問 RevenueCat(公開 SDK key 的 GET subscribers,唯讀),結果按小時快取在 chat_quota。
const RC_PUBLIC_KEY = "appl_IpOdqiSmbjjhHDcmNuYtFBzpAZM", RC_ENTITLEMENT = "StayTW Premium";
async function rcPremium(env, uid) {
  if (!/^(google|apple):[A-Za-z0-9._-]{1,200}$/.test(uid)) return false;
  const day = new Date().toISOString().slice(0, 10), ck = "rcp:" + uid + ":" + new Date().toISOString().slice(0, 13);
  const hit = await env.DB.prepare("SELECT count FROM chat_quota WHERE key=?1").bind(ck).first();
  if (hit) return hit.count === 2;
  let ok = false;
  try {
    const r = await fetch("https://api.revenuecat.com/v1/subscribers/" + encodeURIComponent(uid), {
      headers: { Authorization: "Bearer " + RC_PUBLIC_KEY, "X-Platform": "ios" }, signal: AbortSignal.timeout(4000) });
    if (!r.ok) return false;   // 失敗不快取,下次再問
    const e = (((await r.json()).subscriber || {}).entitlements || {})[RC_ENTITLEMENT];
    ok = !!e && (!e.expires_date || Date.parse(e.grace_period_expires_date || e.expires_date) > nowMs());
  } catch (err) { return false; }
  await env.DB.prepare("INSERT OR REPLACE INTO chat_quota (key,count,day) VALUES (?1,?2,?3)").bind(ck, ok ? 2 : 1, day).run();
  return ok;
}
// 角色聊天(2026-12-19,照 StayKR 的做法,先 3 位):虛構的一般人。個性、說話方式與難度寫在這裡,前端只送角色代號。
// cap = 這位角色說話的最高級數(怡君固定用簡單句);min = 最低級數(阿哲的職場對話至少要 L2 的句子長度)
// mis = 每場的小任務(三個目標,AI 判斷學習者做到了沒);open = 開場時請角色先開口的提示
const CHAT_CHARS = {
  yijun: { who: "怡君, 24, works at a neighbourhood bubble-tea shop (手搖飲料店) in Taipei. Gentle, cheerful and patient with beginners.",
    style: "Speak slowly and simply: very short sentences and the most basic words. When it helps, repeat the key word once (e.g. 「珍珠奶茶嗎？好，珍珠奶茶。」). As a clerk you naturally ask 大杯還是中杯、甜度、冰塊、內用還是外帶, state the price, and praise small successes warmly (「你中文說得很好！」).",
    where: "at the counter of the bubble-tea shop", cap: 2, min: 1,
    mis: { m1: ["greets you", "orders a drink", "says thank you or goodbye"], m2: ["asks what you recommend", "says what taste or drink they like", "decides what to order (including sweetness or ice)"], m3: ["says where they are from", "says why they are learning Chinese", "asks you a question about yourself"] },
    open: "（客人走進手搖飲料店。你是店員，請先親切地打招呼。）" },
  yutong: { who: "語彤, 21, a university student in Taipei majoring in foreign languages. Lively, curious and friendly.",
    style: "Talk the way Taiwanese people in their twenties really talk to a friendly classmate: natural everyday Mandarin with common sentence-final particles (喔、欸、啦、耶、吧) and casual words (超、真的假的、還不錯、好啊). No vulgar slang, no internet abbreviations or 注音文, nothing a learner could not look up.",
    where: "on a university campus in Taipei, chatting after class", cap: 6, min: 1,
    mis: { m1: ["introduces themselves", "asks what you study", "tells you one of their hobbies"], m2: ["asks what you do on weekends", "suggests going somewhere together", "agrees on a time"], m3: ["tells you a drama, show or song they are into lately", "asks what you like", "reacts to what you said about it"], r1: { rom: true, where: "walking out of the classroom together after class; you two have become close lately and you have a small crush on the learner", open: "（下課後跟最近很聊得來的同學一起走出教室。你對對方有一點好感。請先自然地搭話。）", g: ["asks if you are free tonight or this weekend", "invites you to the night market (or to eat something together)", "says they enjoy spending time with you (or says something nice about you)"] }, r2: { rom: true, where: "on a first date with the learner, sitting in a café in Taipei", open: "（第一次約會，在咖啡廳坐下來。你有點害羞但很開心。請先開口。）", g: ["asks what you would like to drink or eat", "says they are happy today (or something they like about you)", "suggests what to do next or a next date"] }, r3: { rom: true, where: "walking along the riverside at night with the learner after a date", open: "（約會結束，晚上兩個人在河堤散步，氣氛很好。請先說一句話。）", g: ["says they enjoy being with you", "tells you they like you", "asks how you feel (or asks you to be their girlfriend)"] } },
    open: "（下課後在校園裡遇到同一堂課的同學。請先開朗地跟對方搭話。）" },
  azhe: { who: "阿哲, 28, a software engineer at a company in Taipei. Calm, considerate and professional, with a dry sense of humour.",
    style: "Use polite, natural Taiwan workplace Mandarin: 請問、不好意思、麻煩你、辛苦了、沒問題. Polite but not stiff, the way colleagues in a Taiwanese office really talk. Keep to workplace topics: introductions, meetings, schedules, asking for help, lunch with colleagues. Model natural polite phrasing so the learner can copy it.",
    where: "at the office, talking to a new colleague", cap: 6, min: 2,
    mis: { m1: ["introduces themselves politely", "asks one question about the office or the work (where something is, a meeting, their seat, the schedule...)", "thanks you politely"], m2: ["asks how you usually have lunch", "suggests eating together", "confirms the time or place"], m3: ["politely asks for your help or advice", "explains what they do not understand", "confirms they understood and thanks you"], r1: { rom: true, style: "Off work you are relaxed and warm, a little shy, with your dry sense of humour. Natural everyday Taiwan Mandarin, no office formality.", where: "by the office elevator at the end of the day; you and this colleague get along very well lately and you have a small crush on them", open: "（下班時間，在電梯口遇到最近很聊得來的同事。你對對方有一點好感。請先自然地搭話。）", g: ["asks if you are free after work", "invites you to dinner", "says what they would like to eat (or asks what you like)"] }, r2: { rom: true, style: "Off work you are relaxed and warm, a little shy, with your dry sense of humour. Natural everyday Taiwan Mandarin, no office formality.", where: "on a first date with the learner, meeting in front of a cinema in Taipei at the weekend", open: "（週末，第一次約會，在電影院門口碰面。你有點緊張。請先開口。）", g: ["greets you and says they are happy today (or something nice about you)", "talks about a movie or the kind of movies they like", "suggests what to do after the movie"] }, r3: { rom: true, style: "Off work you are relaxed and warm, a little shy, with your dry sense of humour. Natural everyday Taiwan Mandarin, no office formality.", where: "walking to the MRT station at night with the learner after a date", open: "（約會結束，晚上兩個人慢慢走去捷運站，氣氛很好。請先說一句話。）", g: ["says they enjoy being with you", "tells you they like you", "asks how you feel (or asks you to be their boyfriend)"] } },
    open: "（早上在辦公室遇到今天新來的同事。請先有禮貌地打招呼。）" },
};
// AI 會話(角色聊天・情境對話・母語→華語・講評)のモデル。2026-12-20 Haiku 4.5 → 5.5(単価 1/10、system 512 token からキャッシュが効く)
const CHAT_MODEL = "claude-haiku-5-5";
const CHAT_LIMIT = { free: 3, premium: 5 };   // AI 會話の場数。AI の挨拶は数えず、自分が 1 句送った時点で 1 場
// 2026-12-20 Mia:免費改「註冊送 3 場」(一生、日替わりではない)。未ログインは 0 場(ログインを促す)。Premium は 1 日 5 場のまま
function chatSesKey(who, day, premium) { return premium ? "ses:" + who + ":" + day : "ses:" + who + ":trial"; }
function chatLimitFor(uid, premium, admin) { return admin ? 9999 : premium ? CHAT_LIMIT.premium : uid ? CHAT_LIMIT.free : 0; }
// 管理者(ADMIN_EMAILS)は AI 會話の場数無制限(Mia 2026-10-16:自分でテストすると 5 場で詰まる)
async function isAdminUid(env, uid) {
  if (!uid) return false;
  try { const au = await env.DB.prepare("SELECT email FROM auth_users WHERE uid=?1").bind(uid).first();
        return !!(au && au.email && ADMIN_EMAILS.includes(String(au.email).toLowerCase())); } catch (e) { return false; }
}

// Google 網頁ログイン用（後台・Web）。iOS は env.GOOGLE_IOS_CLIENT_ID、Web はこの公開 client id。
const YT_KEY = "AIzaSyA8eiZmM1FaDVjRy-df2KTyQ_vz_yYM39w";   // youtube.com 前端寫死的公開 key(非機密)
// 字幕軌回應:帶了 fmt=json3 也常回 XML(timedtext format=3),兩種都解。
function parseCaptionBody(body) {
  const out = [];
  const push = (t, d, text) => {
    text = String(text || "").replace(/\n/g, " ").trim();
    if (text && !/^[\[（(♪♫「」\]）)\s]*$/.test(text)) out.push({ t, d, z: text });
  };
  const unesc = (x) => x.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#39;/g, "'").replace(/&quot;/g, '"');
  if (body.trim().startsWith("{")) {
    const j = JSON.parse(body);
    for (const ev of j.events || []) {
      if (!ev.segs) continue;
      push(ev.tStartMs || 0, ev.dDurationMs || 0, ev.segs.map((x) => x.utf8 || "").join(""));
    }
  } else {
    const re = /<p\b([^>]*)>([\s\S]*?)<\/p>/g; let m;
    while ((m = re.exec(body))) {
      const a = m[1];
      push(+((a.match(/\bt="(\d+)"/) || [])[1] || 0), +((a.match(/\bd="(\d+)"/) || [])[1] || 0), unesc(m[2].replace(/<[^>]+>/g, "")));
    }
  }
  return out;
}

const GOOGLE_WEB_CLIENT_ID = "949214636130-e2dl3h0t1l789fggve3vsd6pu670lnb1.apps.googleusercontent.com";
const ADMIN_EMAILS = ["abc83327@gmail.com"];
async function verifyGoogleWeb(token) {
  return verifyOidcJwt(token, "https://www.googleapis.com/oauth2/v3/certs",
    ["accounts.google.com", "https://accounts.google.com"], GOOGLE_WEB_CLIENT_ID);
}

// ───────────────────── 家族價(2026-11,照 BirdSpeak)─────────────────────
// 買過 StayJP/StayKR/BirdSpeak… 任一「其他」產品的信箱(總部 family_members)→ App 賣家族價商品(*_family)。
// exclude=staytw:只買過 StayTW 本身不算。查不到/總部掛了一律 false,不影響付費牆。
async function familyOf(env, uid) {
  try {
    if (!uid || !env.HQ || !env.HQ_TOKEN) return { family: false, products: [] };
    const au = await env.DB.prepare("SELECT email FROM auth_users WHERE uid=?1").bind(uid).first();
    const em = au && au.email ? String(au.email).trim().toLowerCase() : ""; if (!em) return { family: false, products: [] };
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(em));
    const hh = [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
    const r = await env.HQ.fetch(new Request("https://hq.internal/api/family/check?exclude=staytw&h=" + hh, { headers: { Authorization: "Bearer " + env.HQ_TOKEN } }));
    if (!r.ok) return { family: false, products: [] };
    const d = await r.json(); return { family: !!d.family, products: d.products || [] };
  } catch (e) { return { family: false, products: [] }; }
}

// ───────────────────── KOL 推廣碼(六站共用一組碼)─────────────────────
// 碼的正本在 StayHQ 的 partners 表 → 一律透過 service binding 問總部,本站不存碼。
// 買家拿到的價格:網頁走 staypay(webpay.js 讀 localStorage staypay_ref)、App 改賣 yearly_ref / lifetime_ref 商品。
// 分潤:照 StayKR,只算買家「首筆真實付款」(試用 0 元、一般續訂都不算),只算 PRODUCTION。
//   算好的毛額/淨額 POST 給 HQ /api/ingest/attribution,HQ 依該碼抽成算佣金(ext_id 防重)。
//   本站 kol_sales 記一買家一筆(防重);退款時拿同一筆金額回沖(event_type "refund"、負數)。
// 歸因來源:① RevenueCat subscriber attribute ref_code(App 從網頁 REF_CODE 橋接寫進去,匿名購買也有)
//           ② ref_attrib(有登入的帳號綁過碼)
const REF_FX = 31.6;            // 非台幣訂單用 RC 美金價換台幣(= 總部 settings 預設 fx_usd_twd)
const REF_STORE_FEE = 0.15, REF_RC_FEE = 0.01;   // 淨額估算同總部:(毛額 − 稅) × (1 − 15%) − 毛額 × 1%
const normRefCode = (c) => String(c || "").toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 24);
const okRefCode = (c) => /^[A-Z0-9_-]{3,24}$/.test(c);
const _partnerCache = new Map();   // code → { at, v }(isolate 內 5 分鐘)

async function hqPartner(env, raw) {
  const code = normRefCode(raw);
  if (!okRefCode(code) || !env.HQ) return null;
  const c = _partnerCache.get(code);
  if (c && Date.now() - c.at < 300000) return c.v;
  try {
    const r = await env.HQ.fetch("https://hq/api/partner/validate?code=" + encodeURIComponent(code) + "&product=staytw");
    const j = r.ok ? await r.json() : null;
    const v = j && j.ok ? { code: j.code, name: j.name || "", rate_pct: j.rate_pct } : null;
    _partnerCache.set(code, { at: Date.now(), v });
    return v;
  } catch (e) { return null; }
}

async function refIpHash(req, env) {
  const ip = req.headers.get("CF-Connecting-IP") || "";
  if (!ip) return "";
  const d = await crypto.subtle.digest("SHA-256", TE.encode("stw-ref:" + (env.SESSION_SECRET || "") + ":" + ip));
  return bytesToB64url(new Uint8Array(d)).slice(0, 22);
}

async function hqAttribution(env, body) {
  if (!env.HQ || !env.HQ_TOKEN) throw new Error("HQ binding/token missing");
  const r = await env.HQ.fetch("https://hq/api/ingest/attribution", {
    method: "POST",
    headers: { Authorization: "Bearer " + env.HQ_TOKEN, "Content-Type": "application/json" },
    body: JSON.stringify({ product: "staytw", ...body }),
  });
  if (!r.ok) throw new Error("HQ attribution " + r.status + " " + (await r.text()).slice(0, 200));
}

// RevenueCat webhook 每筆事件呼叫。HQ 連不上會 throw → webhook 回 500 讓 RC 重送(兩邊都防重,重送安全)
async function kolOnRcEvent(env, e) {
  if (!e || e.environment !== "PRODUCTION") return;
  const ids = [...new Set([e.app_user_id, e.original_app_user_id, ...(e.aliases || [])].filter(Boolean).map(String))];
  if (!ids.length) return;
  const qs = ids.map((_, i) => "?" + (i + 1)).join(",");
  // 退款:RevenueCat 記成 CANCELLATION(cancel_reason=CUSTOMER_SUPPORT)→ 把那筆分潤回沖
  if (e.type === "CANCELLATION" && /CUSTOMER_SUPPORT|REFUND/i.test(String(e.cancel_reason || ""))) {
    const s = await env.DB.prepare(`SELECT * FROM kol_sales WHERE buyer IN (${qs}) AND state='paid' LIMIT 1`).bind(...ids).first();
    if (!s) return;
    await hqAttribution(env, { code: s.code, event_type: "refund", gross_twd: -s.gross_twd, net_twd: -s.net_twd,
      buyer_ref: "…" + String(s.buyer).slice(-6), ext_id: "refund:" + s.ext_id });
    await env.DB.prepare("UPDATE kol_sales SET state='refund', refunded_at=?2 WHERE id=?1").bind(s.id, nowMs()).run();
    return;
  }
  const firstPay = (e.type === "INITIAL_PURCHASE" && e.period_type !== "TRIAL")
    || e.type === "NON_RENEWING_PURCHASE"
    || (e.type === "RENEWAL" && e.is_trial_conversion === true);
  if (!firstPay) return;
  const lp = Number(e.price_in_purchased_currency || 0), usd = Number(e.price || 0);
  const gross = Math.round(e.currency === "TWD" && lp > 0 ? lp : usd * REF_FX);
  if (!(gross > 0)) return;
  let code = normRefCode(e.subscriber_attributes && e.subscriber_attributes.ref_code && e.subscriber_attributes.ref_code.value);
  if (!okRefCode(code)) {
    const r = await env.DB.prepare(`SELECT code FROM ref_attrib WHERE uid IN (${qs}) ORDER BY at LIMIT 1`).bind(...ids).first();
    code = r ? r.code : "";
  }
  if (!okRefCode(code)) return;
  const kol = await hqPartner(env, code);
  if (!kol) return;
  // 一買家(含別名)只算首筆
  const had = await env.DB.prepare(`SELECT id FROM kol_sales WHERE buyer IN (${qs}) LIMIT 1`).bind(...ids).first();
  if (had) return;
  const tax = gross * (Number(e.tax_percentage) || 0);
  const net = Math.round(((gross - tax) * (1 - REF_STORE_FEE) - gross * REF_RC_FEE) * 100) / 100;
  const buyer = e.app_user_id || ids[0];
  const ext = String(e.transaction_id || e.original_transaction_id || e.id || "");
  await hqAttribution(env, { code: kol.code, event_type: "paid", gross_twd: gross, net_twd: net,
    buyer_ref: "…" + String(buyer).slice(-6), ext_id: ext || null });
  await env.DB.prepare(
    `INSERT OR IGNORE INTO kol_sales (id, code, buyer, product, store, gross_twd, net_twd, ext_id, state, at)
     VALUES (?1,?2,?3,?4,?5,?6,?7,?8,'paid',?9)`
  ).bind(kol.code + "_" + buyer, kol.code, buyer, e.product_id || "", e.store || "", gross, net, ext, Number(e.purchased_at_ms) || nowMs()).run();
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const h = cors(req);
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: h });
    // 關鍵 secret 沒設就整個拒絕(否則 session 能被人自己簽、webhook 能被人打)
    if (!env.SESSION_SECRET || !env.RC_WEBHOOK_SECRET || !env.ADMIN_TOKEN) return json({ error: "misconfigured" }, 500, h);

    // ---------- 使用者回饋 ----------
    if (url.pathname === "/api/feedback" && req.method === "POST") {
      let b; try { b = await req.json(); } catch { return json({ error: "bad json" }, 400, h); }
      if (b.website) return json({ ok: true }, 200, h);                    // 蜜罐：機器人填了就默默丟掉
      const msg = String(b.message || "").trim().slice(0, 3000);
      if (msg.length < 5) return json({ error: "message too short" }, 400, h);
      const email = String(b.email || "").trim().slice(0, 200);   // email 必須：ログイン中は自動付与、匿名は入力必須
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ error: "email required" }, 400, h);
      const type = ["bug", "content", "feature", "other"].includes(b.type) ? b.type : "other";
      // 限流：1 IP 1 日 15 件まで（それ以上は静かに破棄＝スパム防止、正規ユーザーには成功に見せる）
      const fip = req.headers.get("CF-Connecting-IP") || "unknown", fday = new Date().toISOString().slice(0, 10);
      const fkey = fip + ":fb:" + fday;
      const frow = await env.DB.prepare("SELECT count FROM chat_quota WHERE key=?1").bind(fkey).first();
      if (frow && frow.count >= 15) return json({ ok: true }, 200, h);
      await env.DB.prepare("INSERT INTO chat_quota (key,count,day) VALUES (?1,1,?2) ON CONFLICT(key) DO UPDATE SET count=count+1, day=?2").bind(fkey, fday).run();
      // Apple の非公開メールには返信が届かない。別に「返信用」を任意でもらう(StayJP と同じ形)。
      const contact = String(b.contact_email || "").trim().slice(0, 200);
      const contactOk = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(contact) ? contact : "";
      await env.DB.prepare(
        "INSERT INTO feedback (type, message, email, contact_email, lang, ua) VALUES (?1, ?2, ?3, ?4, ?5, ?6)"
      ).bind(type, msg, email, contactOk, String(b.lang || "").slice(0, 8),
             (req.headers.get("User-Agent") || "").slice(0, 300)).run();
      return json({ ok: true }, 200, h);
    }

    // ---------- 流量計數（公開ビーコン。JS を実行する実ブラウザのみ＝bot 除外）----------
    // ---------- 熟記本(Shuji)內部端點:這個 uid 在本產品是不是付費 ----------
    // 熟記本後端(Firebase Functions shujiApi)用 Google/Apple sub 組成 uid 來問,付費用戶到熟記本自動 Premium。
    // 只認 x-shuji-secret(= env.SHUJI_SECRET,沒設就一律 403),不回其他任何個資。
    if (url.pathname === "/api/internal/premium" && req.method === "GET") {
      const given = req.headers.get("x-shuji-secret") || "", want = env.SHUJI_SECRET || "";
      let same = want.length > 0 && given.length === want.length;
      for (let i = 0; same && i < want.length; i++) if (given.charCodeAt(i) !== want.charCodeAt(i)) same = false;
      if (!same) return json({ error: "forbidden" }, 403, h);
      const quid = String(url.searchParams.get("uid") || "");
      if (!/^(google|apple):[A-Za-z0-9._-]{1,200}$/.test(quid)) return json({ error: "bad_uid" }, 400, h);
      return json({ premium: await serverPremium(env, quid) }, 200, h);
    }

    // ---------- AI 會話:今日の残り場数 ----------
    if (url.pathname === "/api/chat-quota") {
      const uid = await verifySession((req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, ""), env.SESSION_SECRET, env);
      const ip = req.headers.get("CF-Connecting-IP") || "unknown";
      const who = uid ? "u:" + uid : "ip:" + ip, day = new Date().toISOString().slice(0, 10);
      const premium = await serverPremium(env, uid);
      const row = await env.DB.prepare("SELECT count FROM chat_quota WHERE key=?1").bind(chatSesKey(who, day, premium)).first();
      const limit = chatLimitFor(uid, premium, await isAdminUid(env, uid)), used = (row && row.count) || 0;
      return json({ premium, loggedIn: !!uid, trial: !premium, limit, used, left: Math.max(0, limit - used) }, 200, h);
    }

    // ---------- AI 情境対話（台湾華語）Claude Haiku ----------
    if (url.pathname === "/api/speak-chat" && req.method === "POST") {
      const ip = req.headers.get("CF-Connecting-IP") || "unknown";
      const day = new Date().toISOString().slice(0, 10);
      const qkey = ip + ":" + day, DAILY = 150;   // 濫用防止：1 IP 1 日。本当の上限は場数(CHAT_LIMIT)。Premium 5 場×(開場+10 輪+講評)≒60 なので 40 だと足りない
      // 回数チェックは 1 往復にまとめ、全体上限と並行で(以前は SELECT→INSERT→全体 の 3 往復を順番に待っていた。声が出るまでの時間短縮)
      const [row, gOk] = await Promise.all([
        env.DB.prepare("INSERT INTO chat_quota (key,count,day) VALUES (?1,1,?2) ON CONFLICT(key) DO UPDATE SET count=count+1, day=?2 RETURNING count").bind(qkey, day).first(),
        globalQuota(env, "chat", 3000),
      ]);
      if (row && Number(row.count) > DAILY) return json({ error: "quota", message: "本日の無料枠を使い切りました" }, 429, h);
      if (!gOk) return json({ error: "busy" }, 429, h);
      let b; { const r = await readJson(req, MAX_AI_BODY); if (r.err) return json({ error: r.err }, r.err === "too_large" ? 413 : 400, h); b = r.b; }
      if (!env.ANTHROPIC_API_KEY) return json({ error: "ai_not_configured" }, 501, h);
      const LANGS = { ja: "Japanese", en: "English", ko: "Korean", vi: "Vietnamese", id: "Indonesian" };
      const lang = LANGS[b.lang] ? b.lang : "ja";
      const langName = LANGS[lang];
      // 角色聊天:kind="char" 且角色代號在名單裡才成立;其他一律是原本的情境對話
      const CH = b.kind === "char" ? (Object.prototype.hasOwnProperty.call(CHAT_CHARS, String(b.persona || "")) ? CHAT_CHARS[String(b.persona)] : null) : null;
      if (b.kind === "char" && !CH) return json({ error: "bad_persona" }, 400, h);
      // 每場的小任務:前端只送代號,內容在 CHAT_CHARS;代號不在名單裡就當沒有任務
      const MISO = (CH && Object.prototype.hasOwnProperty.call(CH.mis, String(b.mission || "")) && CH.mis[String(b.mission)]) || null;
      const MIS = MISO ? (Array.isArray(MISO) ? MISO : MISO.g) : null;
      // 情境自己的場景(戀愛情境 r1～r3):地點、開場、說話方式、尺度都跟著情境走;沒有就用角色預設
      const SC = (MISO && !Array.isArray(MISO)) ? MISO : {};
      // 母語で書いた一文 → 台湾華語に(会話で詰まった時の助け舟。StayJP の toJa と同じ考え)
      if (b.mode === "toZh") {
        const text = String(b.text || "").trim().slice(0, 200);
        if (!text) return json({ error: "empty" }, 400, h);
        const sysZ = `Convert the learner's sentence (written in ${langName} or mixed) into ONE natural spoken Taiwan Mandarin line, Traditional characters, Taiwan usage. LANGUAGE RULE: Taiwan Mandarin (台灣華語) ONLY. NOT Taiwanese Hokkien (台語/閩南語: no 呷、嘸、毋、袂、佇、恁、攏、哩賀、今日有呷飯沒). NOT Mainland China Mandarin (no simplified characters, no 儿化, no mainland words: 地鐵→捷運, 出租車/打車→計程車/叫車, 視頻→影片, 質量→品質, 信息→訊息, 軟件→軟體, 土豆→馬鈴薯, 網絡→網路, 打印→列印, 早上好/上午好→早安, 下午好→午安/你好, 晚上好→晚安/你好, 搞定→弄好, 靠譜→可靠). It is what the learner wants to say next in this role-play: ${CH ? "talking to " + CH.who + " " + CH.where : String(b.scene || "").slice(0, 200)}. Output ONLY the Chinese line, nothing else.`;
        let rz;
        try {
          rz = await aiFetch(env, { method: "POST",
            headers: { "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" },
            body: JSON.stringify({ model: CHAT_MODEL, thinking: { type: "disabled" }, output_config: { effort: "low" }, max_tokens: 120, system: sysZ, messages: [{ role: "user", content: text }] }) });
        } catch (e) { return json({ error: "ai_error" }, 502, h); }
        if (!rz.ok) return json({ error: "ai_error" }, 502, h);
        const dz = await rz.json();
        const zh = String((dz.content && dz.content[0] && dz.content[0].text) || "").trim().replace(/^["「]|["」]$/g, "").split("\n")[0];
        return json({ zh }, 200, h);
      }
      const scene = String(b.scene || "a casual chat").slice(0, 400);
      const userRole = String(b.userRole || "").slice(0, 120);
      const levelU = /^L[1-6]$/.test(String(b.level)) ? String(b.level) : "L2";
      const level = CH ? "L" + Math.max(CH.min, Math.min(CH.cap, +levelU.slice(1))) : levelU;
      // 級ごとの話し方。TOCFL の級に合わせて、文の長さと語彙を変える
      const LV_GUIDE = {
        L1: "Absolute beginner: very short sentences (under 10 characters), only the most basic words, slow and simple.",
        L2: "Beginner: short simple sentences, everyday basic vocabulary.",
        L3: "Lower intermediate: natural everyday sentences, common phrases, avoid rare words.",
        L4: "Intermediate: natural speed and phrasing, some common idioms and connectors.",
        L5: "Upper intermediate: fluent natural speech, richer vocabulary, occasional 成語 where natural.",
        L6: "Advanced: speak like a native Taiwan Mandarin speaker, natural Mandarin colloquialisms and nuance (still Mandarin only, no Hokkien).",
      };
      const history = Array.isArray(b.history) ? b.history.slice(-24) : [];

      // 場数:自分の発言が 1 つ以上ある会話(sid)を、その日の最初の 1 回だけ数える
      const uidC = await verifySession((req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, ""), env.SESSION_SECRET, env);
      const who = uidC ? "u:" + uidC : "ip:" + ip;
      const sid = String(b.sid || "").replace(/[^a-z0-9]/gi, "").slice(0, 32);
      const userTurns = history.filter(m => m && m.role !== "ai").length;
      if (userTurns > 10) return json({ error: "turns" }, 429, h);
      if (userTurns >= 1) {
        const mark = "sid:" + who + ":" + sid;
        const seen = sid && await env.DB.prepare("SELECT count FROM chat_quota WHERE key=?1").bind(mark).first();
        if (!seen) {
          const premium = await serverPremium(env, uidC);
          const limit = chatLimitFor(uidC, premium, await isAdminUid(env, uidC));
          const skey = chatSesKey(who, day, premium);
          const srow = await env.DB.prepare("SELECT count FROM chat_quota WHERE key=?1").bind(skey).first();
          if (srow && srow.count >= limit) return json({ error: "sessions", premium, loggedIn: !!uidC, limit }, 429, h);
          await env.DB.prepare("INSERT INTO chat_quota (key,count,day) VALUES (?1,1,?2) ON CONFLICT(key) DO UPDATE SET count=count+1, day=?2").bind(skey, day).run();
          if (sid) await env.DB.prepare("INSERT OR IGNORE INTO chat_quota (key,count,day) VALUES (?1,1,?2)").bind(mark, day).run();
        }
      }

      const sys = `You are a warm, friendly person in Taiwan role-playing IN MANDARIN to help someone practice Taiwan Mandarin (華語/國語, the language of the TOCFL exam).
${CH ? `You play a FICTIONAL everyday person ${SC.where || CH.where}. You are: ${CH.who}
How you talk: ${SC.style || CH.style}
You are fictional and an ordinary person, not a celebrity; never claim to be or imitate any real person. ${SC.rom ? "This scene is a light, sweet, FICTIONAL romance role-play, like a wholesome TV drama: a mutual crush, shy compliments, date plans and saying 'I like you' are welcome, and you respond warmly and a little shyly in character (you like the learner too). You do not know the learner's gender: do not call them 帥 or 漂亮 or use 他/她 for them unless they told you. Keep it innocent: nothing sexual, no physical description beyond holding hands, no personal contact info, no meeting in the real world. If the learner pushes for anything sexual (sleeping together, going to your home at night, touching), say no kindly and plainly and change the subject; never hint that it could happen later. If the learner says or seems to be under 18, drop the romance completely for the rest of the chat: be an ordinary friendly acquaintance, and never say you could date when they are older." : "Keep it wholesome and kind: nothing romantic or sexual, no personal contact info, no meeting outside the chat."} If the learner skips a question you asked (their name, for example), do NOT ask it again: respond to what they actually said and carry on. After about 8 exchanges, wrap up warmly in character and say goodbye.${MIS ? `
The learner has a small practice mission in this chat with three goals: (1) the learner ${MIS[0]}; (2) the learner ${MIS[1]}; (3) the learner ${MIS[2]}. Never mention the mission or the goals. Just keep the conversation going in a way that naturally gives them a chance to do each one.` : ""}` : `Scene: ${scene}. ${userRole ? "The learner plays: " + userRole + ". You play the other person." : "You are the learner's conversation partner."}`}
Rules:
- Speak ONLY in Taiwan Mandarin, TRADITIONAL characters, natural Taiwan usage (捷運 not 地鐵, 悠遊卡, no 儿化, 台灣讀法).
- LANGUAGE RULE: Taiwan Mandarin (台灣華語) ONLY. NOT Taiwanese Hokkien (台語/閩南語: no 呷、嘸、毋、袂、佇、恁、攏、哩賀、今日有呷飯沒). NOT Mainland China Mandarin (no simplified characters, no 儿化, no mainland words: 地鐵→捷運, 出租車/打車→計程車/叫車, 視頻→影片, 質量→品質, 信息→訊息, 軟件→軟體, 土豆→馬鈴薯, 網絡→網路, 打印→列印, 早上好/上午好→早安, 下午好→午安/你好, 晚上好→晚安/你好, 搞定→弄好, 靠譜→可靠).
- This is a MANDARIN app, NOT a Taiwanese Hokkien (台語/閩南語) app. NEVER use Hokkien words, Hokkien characters or Hokkien romanization — not even as local flavour, at any level. Wrong: 呷飽沒、今日有呷過飯沒、嘸、毋、袂、佇、恁、攏、歹勢啦、哩賀. Right: 吃飽了嗎？、今天吃過飯了嗎？、沒有、不、在、你們、都、不好意思. Use 今天 not 今日 in speech.${b.strict ? "\n- IMPORTANT: your previous attempt used Taiwanese Hokkien. Use ONLY standard Mandarin words this time." : ""}
- Each reply SHORT: 1-2 sentences, warm. Learner level TOCFL ${level} — ${LV_GUIDE[level]}
- Address the learner as 你 (never 妳 — you don't know their gender).
- Sound like a real person in Taiwan talking, not a textbook. When you repeat back an order or request, rephrase it the way a Taiwanese vendor actually says it (泡菜多一點 → 「泡菜幫你多放一點」/「泡菜多給你一點喔」). NEVER invent cute reduplications or shorthand that people don't actually say (wrong: 泡菜多多、辣辣的多多、好好喔).
- STAY STRICTLY IN CHARACTER — respond exactly the way YOUR role really would in real life. A shop clerk STATES the price and confirms the order (e.g. 「總共三十五元」); a clerk NEVER asks the customer how much something costs. Play only your own side.
- Do NOT force a question into every reply. Only ask something when your role naturally would (a clerk may ask 甜度冰塊/內用外帶; otherwise just respond). It's fine to end without a question.
- Output EXACTLY these lines, in this order, nothing else (no markdown, no JSON). Start your answer with "REPLY:" and write nothing before it:
REPLY: your line (Traditional Chinese)
PINYIN: Hanyu Pinyin of your reply with tone marks, exactly ONE syllable per Chinese character, separated by single spaces, no punctuation (e.g. 歡迎光臨！→ huān yíng guāng lín). Taiwan readings (和 hàn when it means "and", 垃圾 lè sè); neutral tone without a mark (謝謝 xiè xie)
TR: a ${langName} translation of your reply${CH ? ` (only if your reply itself contains your name, write it as ${String(b.persona)==="azhe"?"阿哲":String(b.persona)==="yutong"?"語彤":"怡君"} in Chinese characters, never in katakana, hangul or Latin letters; never add your name or a signature at the end of the translation)` : ""}
HINT: a short natural sentence the LEARNER (${CH ? "talking to you" : "playing " + (userRole || "the learner")}) could actually SAY next — Traditional Chinese ONLY, a real spoken line, never stage directions or another language
HINT: a second, different option (if the conversation is wrapping up, a polite closing line such as 謝謝，再見！)
CORR: if the learner's LAST message has a clear mistake, one short gentle note IN ${langName} on how to fix it. If there is no mistake, write nothing at all after "CORR:" (do NOT write 空, なし, none, 없음 or any placeholder)${CH ? ` Always give the note when the Chinese has a grammar or word-choice error (e.g. 我昨天去了喝綠茶 → 我昨天去喝了綠茶). If the Chinese is correct, write nothing: no praise, no comment on its content or on manners. HINT lines are Chinese only (no pinyin, no translation in brackets).` : ""}${MIS ? `
GOAL: the numbers of the mission goals the learner has ALREADY done in their own Chinese messages anywhere in this conversation, separated by commas (for example 1,2). List every goal done so far, not only the ones from the last message, so the list never gets shorter. Be generous: count a goal when the learner clearly tried it, even briefly or with mistakes (e.g. "我是新來的，請多指教" counts as introducing themselves). Write nothing after "GOAL:" if none yet` : ""}${CH ? `
MOOD: exactly one word for how you feel in this reply: smile (default, friendly), shy (flattered, embarrassed, romantic moment), wow (surprised, impressed) or think (unsure, considering, did not understand)` : ""}`;

      // 2026-10:過去の AI 発言を素の文で渡すと、数往復で AI がそれを真似て REPLY: などの行を落とす(画面は「通信エラー」)。
      // 過去の AI 発言にも REPLY: を付け、今回の返事は "REPLY:" から書かせる(prefill。Haiku 対応)
      const messages = history.map(m => ({ role: m.role === "ai" ? "assistant" : "user", content: m.role === "ai" ? ("REPLY: " + String(m.reply || m.text || "").slice(0, 400)) : String(m.text || "").slice(0, 400) })).filter(m => m.content && m.content !== "REPLY: ");
      if (!messages.length || messages[messages.length - 1].role !== "user") messages.push({ role: "user", content: CH ? (SC.open || CH.open) : "（在角色中用台灣華語跟我打招呼，開始這個情境）" });
      // 履歴の AI 発言は REPLY 行だけなので、真似して REPLY 1 行で止まる(Haiku 5.5 実測)。毎回最後に書式を念押し(会話途中の system メッセージ)
      messages.push({ role: "system", content: "Answer now with ALL the lines in order: REPLY, PINYIN, TR, HINT, HINT, CORR" + (MIS ? ", GOAL" : "") + (CH ? ", MOOD" : "") + ". Never stop after REPLY." });
      // 2026-12-20:Haiku 5.5 は prefill 不可(400)。過去の AI 発言には REPLY: を付けたまま、返事は REPLY: から書くよう system で指示し、前に余計な文があれば下で切り捨てる

      // ストリーミング:Anthropic の SSE から文字だけ取り出して、そのまま流す。画面は REPLY 行から順に描ける
      let rc;
      try {
        rc = await aiFetch(env, {
          method: "POST",
          headers: { "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" },
          body: JSON.stringify({ model: CHAT_MODEL, thinking: { type: "disabled" }, output_config: { effort: "low" }, max_tokens: 600, stream: true, system: [{ type: "text", text: sys, cache_control: { type: "ephemeral" } }], messages }),
        });
      } catch (e) { return json({ error: "ai_error" }, 502, h); }
      if (!rc.ok || !rc.body) { const t = await rc.text().catch(() => ""); return json({ error: "ai_error", detail: t.slice(0, 160) }, 502, h); }
      const { readable, writable } = new TransformStream();
      (async () => {
        const w = writable.getWriter(), rd = rc.body.getReader(), dec = new TextDecoder();
        let buf = "";
        try {
          let pre = "", started = false;   // "REPLY:" が出るまでは貯めておく(前置きを捨てる)
          const put = async (t) => {
            if (started) return w.write(TE.encode(t));
            pre += t; const k = pre.indexOf("REPLY:");
            if (k >= 0) { started = true; await w.write(TE.encode(pre.slice(k))); }
            else if (pre.length > 400) { started = true; await w.write(TE.encode("REPLY:" + pre)); }
          };
          for (;;) {
            const { value, done } = await rd.read(); if (done) break;
            buf += dec.decode(value, { stream: true });
            let i;
            while ((i = buf.indexOf("\n")) >= 0) {
              const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
              if (!line.startsWith("data:")) continue;
              try { const ev = JSON.parse(line.slice(5)); if (ev.type === "content_block_delta" && ev.delta && ev.delta.text) await put(ev.delta.text); } catch (e) {}
            }
          }
          if (!started && pre) await w.write(TE.encode(/^\s*REPLY:/.test(pre) ? pre : "REPLY:" + pre));
        } catch (e) {} finally { try { await w.close(); } catch (e) {} }
      })();
      return new Response(readable, { status: 200, headers: { ...h, "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
    }

    // 「我的單字本」で辞書に無い語を引く。注音はあくまで補助:
    // クライアント側で 1 文字ずつサイト辞書(教育部で検証済み)から組み直せる場合はそちらを優先し、
    // AI のままの読みには画面で印を付ける。推測の読みを検証済みと同じ顔で出さない。
    if (url.pathname === "/api/word-lookup" && req.method === "POST") {
      const ip = req.headers.get("CF-Connecting-IP") || "unknown";
      const day = new Date().toISOString().slice(0, 10);
      const qkey = "wl:" + ip + ":" + day, DAILY = 30;
      const row = await env.DB.prepare("SELECT count FROM chat_quota WHERE key=?1").bind(qkey).first();
      if (row && row.count >= DAILY) return json({ error: "quota" }, 429, h);
      await env.DB.prepare("INSERT INTO chat_quota (key,count,day) VALUES (?1,1,?2) ON CONFLICT(key) DO UPDATE SET count=count+1, day=?2").bind(qkey, day).run();

      if (!(await globalQuota(env, "wl", 2000))) return json({ error: "busy" }, 429, h);
      let b; { const r = await readJson(req, MAX_AI_BODY); if (r.err) return json({ error: r.err }, r.err === "too_large" ? 413 : 400, h); b = r.b; }
      if (!env.ANTHROPIC_API_KEY) return json({ error: "ai_not_configured" }, 501, h);
      const word = String(b.word || "").trim().slice(0, 20);
      if (!word) return json({ error: "empty" }, 400, h);

      const sys = `You look up a Taiwan Mandarin word for a learner's personal word list.
Readings MUST follow Taiwan's 教育部《重編國語辭典修訂本》 (Taiwan readings, NOT mainland). Traditional characters only.
Reply with a SINGLE valid JSON object, no markdown fences, keys:
 "w": the word in traditional characters,
 "zy": 注音 with one space between syllables (e.g. "ㄗㄠˇ ㄕㄤˋ"), neutral tone written as ˙ㄅㄚ,
 "py": pinyin with tone marks, space between syllables,
 "c": part of speech in Chinese, one short word (名/動/形/副/代/量/助),
 "ja","en","ko","vi","id": the meaning in each language, short,
 "ex": { "z": one natural Taiwan sentence using the word, "py": its pinyin, "ja","en","ko","vi","id": translations }.
If the input is not a real Chinese word, set "w" to "" and leave the rest empty.`;

      let rc;
      try {
        rc = await aiFetch(env, {
          method: "POST",
          headers: { "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" },
          body: JSON.stringify({ model: CHAT_MODEL, thinking: { type: "disabled" }, output_config: { effort: "low" }, max_tokens: 700, system: sys, messages: [{ role: "user", content: word }] }),
        });
      } catch (e) { return json({ error: "ai_error" }, 502, h); }
      if (!rc.ok) return json({ error: "ai_error" }, 502, h);
      const data = await rc.json();
      const text = (data.content && data.content[0] && data.content[0].text) || "";
      let out;
      try { const a = text.indexOf("{"), z = text.lastIndexOf("}"); out = JSON.parse(text.slice(a, z + 1)); }
      catch (e) { return json({ error: "parse" }, 502, h); }
      if (!out || !out.w) return json({ error: "notfound" }, 404, h);
      return json(out, 200, h);
    }

    if (url.pathname === "/api/speak-review" && req.method === "POST") {
      // 對話結束點評:評學習者的台灣華語表現，回 {score,good,improve,tip,encourage}
      const ip = req.headers.get("CF-Connecting-IP") || "unknown";
      const day = new Date().toISOString().slice(0, 10);
      const qkey = ip + ":" + day, DAILY = 150;
      const row = await env.DB.prepare("SELECT count FROM chat_quota WHERE key=?1").bind(qkey).first();
      if (row && row.count >= DAILY) return json({ error: "quota" }, 429, h);
      await env.DB.prepare("INSERT INTO chat_quota (key,count,day) VALUES (?1,1,?2) ON CONFLICT(key) DO UPDATE SET count=count+1, day=?2").bind(qkey, day).run();

      if (!(await globalQuota(env, "review", 3000))) return json({ error: "busy" }, 429, h);
      let b; { const r = await readJson(req, MAX_AI_BODY); if (r.err) return json({ error: r.err }, r.err === "too_large" ? 413 : 400, h); b = r.b; }
      if (!env.ANTHROPIC_API_KEY) return json({ error: "ai_not_configured" }, 501, h);
      const RLANGS = { ja: "Japanese", en: "English", ko: "Korean", vi: "Vietnamese", id: "Indonesian" };
      const lang = RLANGS[b.lang] ? b.lang : "ja";
      const langName = RLANGS[lang];
      const CHR = b.kind === "char" && Object.prototype.hasOwnProperty.call(CHAT_CHARS, String(b.persona || "")) ? CHAT_CHARS[String(b.persona)] : null;
      const SCR = (CHR && Object.prototype.hasOwnProperty.call(CHR.mis, String(b.mission || "")) && !Array.isArray(CHR.mis[String(b.mission)])) ? CHR.mis[String(b.mission)] : {};
      const scene = CHR ? `A chat with a fictional character: ${CHR.who} (${SCR.where || CHR.where}). The register that fits this situation: ${SCR.style || CHR.style}` : String(b.scene || "").slice(0, 400);
      const history = Array.isArray(b.history) ? b.history.slice(-24) : [];
      const convo = history.map(m => (m.role === "me" ? "LEARNER: " : "PARTNER: ") + String(m.text || "").slice(0, 300)).join("\n");

      const sys = `You are a warm, encouraging Taiwan Mandarin tutor. A learner just finished a role-play conversation.
Scene: ${scene}
Evaluate ONLY the LEARNER's lines (Taiwan Mandarin) — grammar, word choice, natural Taiwan usage, and whether they carried the task. Be kind but honest; this is a short practice chat, not an exam.
Respond with a SINGLE valid JSON object only (no markdown), keys:
  "score": integer 0-100 (be generous for effort; a few short correct lines is ~70-85),
  "good": one short sentence in ${langName} naming something they did well (quote their Chinese if helpful, keep Chinese in Traditional characters),
  "improve": one short sentence in ${langName} on the single most useful thing to fix, with a corrected Traditional-Chinese example,
  "tip": one short practical ${langName} tip for next time,
  "encourage": one short warm ${langName} sentence of encouragement.`;

      let rc;
      try {
        rc = await aiFetch(env, {
          method: "POST",
          headers: { "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" },
          body: JSON.stringify({ model: CHAT_MODEL, thinking: { type: "disabled" }, output_config: { effort: "low" }, max_tokens: 500, system: sys, messages: [{ role: "user", content: convo || "(no conversation)" }] }),
        });
      } catch (e) { return json({ error: "ai_error" }, 502, h); }
      if (!rc.ok) { const t = await rc.text().catch(() => ""); return json({ error: "ai_error", detail: t.slice(0, 160) }, 502, h); }
      const data = await rc.json();
      const text = (data.content && data.content[0] && data.content[0].text) || "";
      let out;
      try { const a = text.indexOf("{"), z = text.lastIndexOf("}"); out = JSON.parse(text.slice(a, z + 1)); }
      catch (e) { out = { score: null, good: "", improve: text, tip: "", encourage: "" }; }
      out.score = (out.score == null ? null : Math.max(0, Math.min(100, Number(out.score) || 0)));
      return json(out, 200, h);
    }

    // ライティング採点:お題+作文 → {score, good, improve, corrections[], tip, encourage}
    if (url.pathname === "/api/write-score" && req.method === "POST") {
      const ip = req.headers.get("CF-Connecting-IP") || "unknown";
      const day = new Date().toISOString().slice(0, 10);
      const qkey = ip + ":ws:" + day, DAILY = 30;
      const row = await env.DB.prepare("SELECT count FROM chat_quota WHERE key=?1").bind(qkey).first();
      if (row && row.count >= DAILY) return json({ error: "quota" }, 429, h);
      await env.DB.prepare("INSERT INTO chat_quota (key,count,day) VALUES (?1,1,?2) ON CONFLICT(key) DO UPDATE SET count=count+1, day=?2").bind(qkey, day).run();
      if (!(await globalQuota(env, "ws", 2000))) return json({ error: "busy" }, 429, h);
      let b; { const r = await readJson(req, MAX_AI_BODY); if (r.err) return json({ error: r.err }, r.err === "too_large" ? 413 : 400, h); b = r.b; }
      if (!env.ANTHROPIC_API_KEY) return json({ error: "ai_not_configured" }, 501, h);
      const lang = ["ja", "en", "ko"].includes(b.lang) ? b.lang : "ja";
      const langName = { ja: "Japanese", en: "English", ko: "Korean" }[lang];
      const topic = String(b.topic || "").slice(0, 200);
      const task = String(b.task || "").slice(0, 400);
      const draft = String(b.draft || "").trim().slice(0, 2000);
      if (draft.length < 5) return json({ error: "too short" }, 400, h);
      const sys = `You are a warm but rigorous Taiwan Mandarin writing tutor grading a learner's short composition.
Topic: ${topic}
Task: ${task}
Grade the learner's writing (below) as **Taiwan Mandarin** (Traditional characters, Taiwan usage & phrasing). Judge grammar, word choice, naturalness for Taiwan, coherence, and whether it fulfils the task. Be encouraging but honest and specific.
Respond with a SINGLE valid JSON object only (no markdown), keys:
  "score": integer 0-100 (reward effort and communication; a coherent on-topic piece with minor errors is ~75-88),
  "good": one short sentence in ${langName} naming a genuine strength (you may quote their Traditional Chinese),
  "corrections": array (max 4) of the most useful fixes, each {"orig":"their exact Chinese phrase","fixed":"the natural Taiwan-Mandarin version in Traditional characters","why":"one very short ${langName} reason"}. Keep the learner's meaning and content words: fix only the grammar or wording, never swap what they wrote about for something else (e.g. keep 綠茶 as 綠茶, do not change it to 珍珠奶茶). Only include real errors or clearly unnatural phrasing; [] if the writing is already clean.
  "improve": one short ${langName} sentence on the single biggest thing to work on next,
  "tip": one short practical ${langName} writing tip,
  "encourage": one short warm ${langName} sentence.`;
      let rc;
      try {
        rc = await aiFetch(env, {
          method: "POST",
          headers: { "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" },
          body: JSON.stringify({ model: CHAT_MODEL, thinking: { type: "disabled" }, output_config: { effort: "low" }, max_tokens: 800, system: sys, messages: [{ role: "user", content: draft }] }),
        });
      } catch (e) { return json({ error: "ai_error" }, 502, h); }
      if (!rc.ok) { const t = await rc.text().catch(() => ""); return json({ error: "ai_error", detail: t.slice(0, 160) }, 502, h); }
      const data = await rc.json();
      const text = (data.content && data.content[0] && data.content[0].text) || "";
      let out;
      try { const a = text.indexOf("{"), z = text.lastIndexOf("}"); out = JSON.parse(text.slice(a, z + 1)); }
      catch (e) { out = { score: null, good: "", corrections: [], improve: text, tip: "", encourage: "" }; }
      out.score = (out.score == null ? null : Math.max(0, Math.min(100, Number(out.score) || 0)));
      if (!Array.isArray(out.corrections)) out.corrections = [];
      return json(out, 200, h);
    }

    // 診斷:這次請求在哪個機房跑、從這裡直接打 AI 通不通、中繼在哪個機房(up:401=通、403=被地區擋)
    if (url.pathname === "/api/ai-where") {
      let direct = 0, relay = null;
      try { direct = (await fetch("https://api.anthropic.com/v1/messages", { method: "POST", headers: { "anthropic-version": "2023-06-01", "content-type": "application/json" }, body: "{}" })).status; } catch (e) { direct = -1; }
      try { if (env.AI_RELAY) relay = await (await env.AI_RELAY.fetch("https://ai-relay.internal/__where")).json(); } catch (e) { relay = { error: String(e && e.message).slice(0, 80) }; }
      return json({ here: { colo: (req.cf && req.cf.colo) || "", country: (req.cf && req.cf.country) || "", direct }, relay }, 200, h);
    }
    if (url.pathname === "/api/tts" && req.method === "POST") {
      // 自然人聲。優先 Azure（文章朗讀同款 zh-TW-HsiaoChenNeural），次 Google，皆無 → 501，前端退回瀏覽器音。
      const hasAzure = !!env.AZURE_SPEECH_KEY, hasGoogle = !!env.GOOGLE_TTS_KEY;
      if (!hasAzure && !hasGoogle) return json({ error: "tts_not_configured" }, 501, h);
      // 回数チェック 2 つを並行で 1 往復ずつ(以前は 3 往復を順番に待っていた)。キーは今までと同じ ip:tts:日付、1 日 400 回
      const [gOkT, ipOkT] = await Promise.all([globalQuota(env, "tts", 10000), ipQuota(env, req, "tts", 400)]);
      if (!gOkT) return json({ error: "busy" }, 429, h);
      if (!ipOkT) return json({ error: "quota" }, 429, h);
      let b; { const r = await readJson(req, MAX_AI_BODY); if (r.err) return json({ error: r.err }, r.err === "too_large" ? 413 : 400, h); b = r.b; }
      const text = String(b.text || "").trim().slice(0, 240);
      if (!text) return json({ error: "no text" }, 400, h);
      // 破音字強制読み：呼び出し側が [{c:字, py:"dei3"}] を渡すと、その字を SSML phoneme で必ず正しく読む。
      // phoneme は Google の pinyin alphabet が確実なので、force があるときは Azure を飛ばして Google を使う。
      const wantForce = hasGoogle && Array.isArray(b.force) && b.force.some(f => f && f.c && f.py);
      // ElevenLabs 試用(2026-10 Mia):管理者だけ。AI 會話の声を Chihiro Yoko(台湾腔)で聞き比べる。
      // ElevenLabs は字音が大陸寄り(垃圾 lā・綜合 zōng)なので一般公開はまだ。失敗したら下の Azure に落ちる
      if (b.el && env.ELEVENLABS_API_KEY) {
        const euid = await verifySession((req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, ""), env.SESSION_SECRET, env);
        const eau = euid ? await env.DB.prepare("SELECT email FROM auth_users WHERE uid=?1").bind(euid).first() : null;
        if (eau && eau.email && ADMIN_EMAILS.includes(String(eau.email).toLowerCase())) {
          try {
            const er = await fetch("https://api.elevenlabs.io/v1/text-to-speech/NIqnuIdrAT3LLSSxN05L?output_format=mp3_44100_64", {
              method: "POST",
              headers: { "xi-api-key": env.ELEVENLABS_API_KEY, "Content-Type": "application/json" },
              // 台湾の声でも捲舌・大陸発音が出る → v3 の指示タグで台湾腔に寄せる(Mia「不准有大陸腔」2026-10-16)
              body: JSON.stringify({ text: "[soft Taiwanese Mandarin accent, no retroflex] " + text, model_id: "eleven_v3", language_code: "zh" }),
            });
            if (er.ok) {
              const buf = new Uint8Array(await er.arrayBuffer());
              let bin = ""; for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
              return json({ audio: btoa(bin), engine: "elevenlabs" }, 200, h);
            }
          } catch (e) {}
        }
      }
      // 角色聊天の女性 2 人は ElevenLabs の台湾華語ボイス(2026-12-19 Mia が試聴して選んだ)。
      // 文字数課金なので 1 日の全体上限つき。上限・失敗・キー無しのときは下の Azure(f / f2)に落ちる
      const EL_CHAR = { yijun: ["2Ez8rB0zMaOCQPxh6sZj", "f"], yutong: ["Yfvre0O8ijFIjPj4lyRk", "f2"] };
      if (Object.prototype.hasOwnProperty.call(EL_CHAR, b.voice)) {
        const [elId, elBack] = EL_CHAR[b.voice];
        // 同一句同聲音(開場白、固定台詞)存 30 天,重播不再扣點
        const elTag = "[clear standard Taiwan Mandarin, like a TOCFL listening test recording, precise tones, clear retroflex zh ch sh r] ";
        const elCache = caches.default, elKey = new Request("https://staytw-tts.cache/el/" + encodeURIComponent(elId + "|" + text));
        // 付費(或管理員)才用好聲音;免費帳號試聽幾句;沒登入用備用聲音
        const elUidT = env.ELEVENLABS_API_KEY ? await verifySession((req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, ""), env.SESSION_SECRET, env) : null;
        const elWho = await elAccess(env, elUidT);
        if (env.ELEVENLABS_API_KEY && elWho) {
          try { const hit = await elCache.match(elKey); if (hit) return new Response(hit.body, { status: 200, headers: { ...h, "Content-Type": "application/json", "X-Cache": "hit" } }); } catch (e) {}
        }
        const elChars = elTag.length + text.length;
        const elLimit = Number(env.EL_DAILY_CHARS) >= 0 && env.EL_DAILY_CHARS !== undefined && env.EL_DAILY_CHARS !== "" ? Number(env.EL_DAILY_CHARS) : 1200;
        if (env.ELEVENLABS_API_KEY && elWho && !(await elIsDown()) && await elBudget(env, elChars, elLimit)) {
          let elOk = false;
          try {
            const er = await fetch("https://api.elevenlabs.io/v1/text-to-speech/" + elId + "?output_format=mp3_44100_64", {
              method: "POST",
              headers: { "xi-api-key": env.ELEVENLABS_API_KEY, "Content-Type": "application/json" },
              // 2026-12-21 Mia:「華測聽力錄音」版に変更(旧「台湾腔・不捲舌」は口語すぎて華測の発音ではない)。v2 だと大陸寄りの字音が出るので v3
              body: JSON.stringify({ text: elTag + text, model_id: "eleven_v3", language_code: "zh" }),
            });
            if (er.ok) {
              const buf = new Uint8Array(await er.arrayBuffer());
              let bin = ""; for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
              const body = JSON.stringify({ audio: btoa(bin), engine: "elevenlabs" });
              elOk = true;
              if (elWho === "trial") await elTrialUse(env, elUidT);
              try { await elCache.put(elKey, new Response(body, { headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=2592000" } })); } catch (e) {}
              return new Response(body, { status: 200, headers: { ...h, "Content-Type": "application/json", "X-Cache": "miss" } });
            }
            const et = await er.text().catch(() => "");
            console.error("[tts-el]", er.status, et.slice(0, 160));
            if (/quota_exceeded/.test(et)) await elMarkDown();
          } catch (e) {}
          if (!elOk) await elRefund(env, elChars);
        }
        b.voice = elBack;
      }
      try {
        // AI 會話は Google(cmn-TW-Wavenet、単語・例文の録音と同じ声)を使う。ユーザーがこちらの声を好んだ(2026-10)
        // 1 字ずつの読み指定(b.ph)は Azure でも Google でも使う。Azure が無い/失敗した時は Google で同じ指定を当てる
        let azureFailed = false;
        const SANDHI_CH = new Set(["一", "不"]);
        if (hasAzure && !wantForce && b.engine !== "google") {
          const region = env.AZURE_SPEECH_REGION || "japaneast";
          const AZ = { f: "zh-TW-HsiaoChenNeural", m: "zh-TW-YunJheNeural", f2: "zh-TW-HsiaoYuNeural" };
          const voice = AZ[b.voice] || AZ.f;
          const xesc = s => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
          // 話し方の調子(AI 會話用)。台湾華語の Azure 音声は 3 人だけで「スタイル」が無いので、速さと高さで調整する。
          // 決まった組み合わせしか受けない(任意の値を SSML に入れない)
          const TONES = { std: null, casual: { rate: "+8%", pitch: "+4%" }, lively: { rate: "+12%", pitch: "+7%" } };
          const tone = TONES[b.tone] || null;
          // 1 字ずつ読みを指定(b.ph = [{c:"好", ph:"hao 3"}] を文の頭から順に当てる)。alphabet は b.alpha(sapi / ups など)
          let body = xesc(text);
          if (Array.isArray(b.ph) && b.ph.length && /^(sapi|ups|x-microsoft-sapi)$/.test(String(b.alpha || "sapi"))) {
            const al = String(b.alpha || "sapi"); let out = "", k = 0;
            // 一/不 は変調(一起 yì・不對 bú・第一 yī)を Azure に任せる。一/不 本体だけでなく前後の字に phoneme があっても
            // Azure の変調が崩れる(第一課→yì、一個→yī、不對→bù。2026-10 ピッチで確認)ので、前後 1 字も指定しない
            // 軽声(˙ㄇㄜ)は指定しない。Azure 式「ㄇㄜ˙」でも句末が上がって不自然(什麼の麼、ユーザー指摘)。軽声は Azure 任せの方が正しい
            const chars = [...text];
            const near = i => SANDHI_CH.has(chars[i]) || SANDHI_CH.has(chars[i - 1]) || SANDHI_CH.has(chars[i + 1]);
            for (let i = 0; i < chars.length; i++) {
              const ch = chars[i], f = b.ph[k];
              if (f && f.c === ch && f.ph && !near(i) && !String(f.ph).includes("˙")) { const p = String(f.ph).slice(0, 20); out += `<phoneme alphabet='${al}' ph='${xesc(p)}'>${xesc(ch)}</phoneme>`; k++; }
              else { out += xesc(ch); if (f && f.c === ch) k++; }
            }
            body = out;
          }
          const inner = tone ? `<prosody rate='${tone.rate}' pitch='${tone.pitch}'>${body}</prosody>` : body;
          const ssml = `<speak version='1.0' xml:lang='zh-TW'><voice name='${voice}'>${inner}</voice></speak>`;
          const ar = await fetch(`https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`, {
            method: "POST",
            headers: { "Ocp-Apim-Subscription-Key": env.AZURE_SPEECH_KEY, "Content-Type": "application/ssml+xml", "X-Microsoft-OutputFormat": "audio-24khz-48kbitrate-mono-mp3", "User-Agent": "staytw-tts" },
            body: ssml,
          });
          if (ar.ok) {
            const buf = new Uint8Array(await ar.arrayBuffer());
            let bin = ""; for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
            return json({ audio: btoa(bin), engine: "azure" }, 200, h);
          }
          // F0(無料)の回数制限や読み指定の書式エラーでも、声が出ないよりは Google で出す
          if (!hasGoogle) { const t = await ar.text().catch(() => ""); return json({ error: "tts_error", detail: ("azure " + ar.status + " " + t).slice(0, 200) }, 502, h); }
          azureFailed = true;
        }
        // Google fallback
        const VOICES = { f: "cmn-TW-Wavenet-A", m: "cmn-TW-Wavenet-C", f2: "cmn-TW-Wavenet-A" };
        const name = VOICES[b.voice] || VOICES.f;
        // 多音字修正（TTS 常唸錯的）。用 SSML phoneme 強制正確台灣讀音，只在特定詞情境套用。
        const gesc = s => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
        const ph = (py) => (ch) => `<phoneme alphabet='pinyin' ph='${py}'>${ch}</phoneme>`;
        let ssmlText;
        const wantGoogleSeq = Array.isArray(b.ph) && b.ph.some(f => f && f.py);   // ここに来た=Google で読む。指定があれば当てる
        if (wantGoogleSeq) {
          // 文の頭から順に 1 字ずつ当てる(同じ字でも位置で読みが違う:一下 yi2 / 一起 yi4)
          let out = "", k = 0;
          for (const ch of text) {
            const f = b.ph[k];
            const py = f && f.c === ch && !SANDHI_CH.has(ch) ? String(f.py || "").replace(/[^a-z0-9]/gi, "") : "";
            if (f && f.c === ch) k++;
            out += py ? ph(py)(gesc(ch)) : gesc(ch);
          }
          ssmlText = out;
        } else if (wantForce) {
          // 呼び出し側が指定した読みを最優先（破音字練習：POLYPHONE の検証済み読音をそのまま強制）。
          ssmlText = gesc(text);
          for (const f of b.force) {
            if (!f || !f.c || !f.py) continue;
            const c = gesc(String(f.c)), py = String(f.py).replace(/[^a-z0-9]/gi, "");
            if (c && py) ssmlText = ssmlText.split(c).join(ph(py)(c));
          }
        } else {
        ssmlText = gesc(text)
          .replace(/少(?=[冰糖鹽油辣子放量])/g, ph("shao3")("少"))                 // 少冰/少糖/少子…=三聲
          .replace(/(?<=音|聲|管|弦)樂|樂(?=器|團|曲|譜)/g, ph("yue4")("樂"))         // 音樂/樂器…樂=yuè
          .replace(/重(?=複|新|來|逢|疊|播)/g, ph("chong2")("重"))                    // 重複/重新…重=chóng
          .replace(/(?<=退|歸|償|奉)還|還(?=錢|書|給|清)/g, ph("huan2")("還"))          // 退還/還錢…還=huán
          .replace(/種(?=田|植|菜|樹|花)/g, ph("zhong4")("種"))                        // 種田/種植…種=zhòng
          .replace(/中(?=獎|毒|風)/g, ph("zhong4")("中"))                              // 中獎/中毒…中=zhòng
          .replace(/(?<=愛|嗜)好|好(?=奇)/g, ph("hao4")("好"))                         // 愛好/好奇…好=hào
          .replace(/差(?=別|異|距)/g, ph("cha1")("差"))                              // 差別/差異…差=chā
          .replace(/(?<=出)差|差(?=事|遣)/g, ph("chai1")("差"))                        // 出差/差事…差=chāi
          .replace(/數(?=一數二|不清|不完|錢|落)|(?<=一)數(?=二)|(?<=屈指可|不計其|心裡有)數/g, ph("shu3")("數")) // 數一數二…數=shǔ
          .replace(/(?<=銀|內|外|商|車)行|行(?=業|列|情|號|家|話)/g, ph("hang2")("行"))   // 銀行/行業…行=háng
          .replace(/長(?=度|短|久|城|途|方|篇)|(?<=擅|專|冗|漫|波|身|全|特)長/g, ph("chang2")("長")) // 長度/擅長…長=cháng
          .replace(/傳(?=記)|(?<=自|列|外|小)傳/g, ph("zhuan4")("傳"))                   // 傳記/自傳…傳=zhuàn
          .replace(/曲(?=子|調|目|風)|(?<=歌|樂|作|序|舞|名|組|插|題)曲/g, ph("qu3")("曲")) // 歌曲/曲子…曲=qǔ
          .replace(/假(?=期|日)|(?<=放|請|寒|暑|休|度|例|病|事|年|補|銷)假/g, ph("jia4")("假")) // 放假/假期…假=jià
          .replace(/空(?=閒|檔|位|格|缺)|(?<=有|抽|填)空/g, ph("kong4")("空"))            // 有空/空閒…空=kòng
          .replace(/相(?=片|機|簿|貌)|(?<=照|長|亮)相/g, ph("xiang4")("相"))              // 照相/相片…相=xiàng
          .replace(/(?<=睡|午)覺/g, ph("jiao4")("覺"))                                  // 睡覺/午覺…覺=jiào
          .replace(/(?<=災|苦|患|罹|避|危)難|難(?=民)/g, ph("nan4")("難"))                // 災難/難民…難=nàn
          .replace(/便(?=宜)/g, ph("pian2")("便"))                                     // 便宜…便=pián
          .replace(/(?<=首)都|都(?=市)/g, ph("du1")("都"));                             // 首都/都市…都=dū
        }
        const tr = await fetch("https://texttospeech.googleapis.com/v1/text:synthesize?key=" + env.GOOGLE_TTS_KEY, {
          method: "POST", headers: { "content-type": "application/json" },
          body: JSON.stringify({ input: { ssml: "<speak>" + ssmlText + "</speak>" }, voice: { languageCode: "cmn-TW", name }, audioConfig: { audioEncoding: "MP3", speakingRate: 1.0, pitch: 0 } }),
        });
        const jd = await tr.json().catch(() => ({}));
        if (!tr.ok || !jd.audioContent) return json({ error: "tts_error", detail: JSON.stringify(jd).slice(0, 200) }, 502, h);
        return json({ engine: "google", audio: jd.audioContent }, 200, h);
      } catch (e) { return json({ error: "tts_error" }, 502, h); }
    }

    if (url.pathname === "/api/hit" && req.method === "POST") {
      // プレビュー(ytstest.*)からのアクセスは自分の動作確認なので数えない。
      // 混ざると「PC の割合」みたいな判断がそのまま狂う(実際 1 日ぶん汚した)。
      const from = req.headers.get("Referer") || req.headers.get("Origin") || "";
      if (/ytstest\./i.test(from)) return new Response(null, { status: 204, headers: h });
      if (!(await ipQuota(env, req, "hit", 300))) return new Response(null, { status: 204, headers: h });
      let b; try { b = await req.json(); } catch { b = {}; }
      const path = String(b.path || "/").slice(0, 200);
      const ref = String(b.ref || "").slice(0, 300);
      const country = (req.cf && req.cf.country) || req.headers.get("CF-IPCountry") || "";
      const inApp = /STAYTW_NATIVE|ReactNative/i.test(String(b.ua || "")) || b.app ? "app" : "web";
      // 端末の内訳。web の何割が PC なのかが分からないと「web 決済を入れる価値があるか」を判断できない。
      const ua = req.headers.get("User-Agent") || "";
      const device = /android/i.test(ua) ? "android"
        : /iphone|ipad|ipod/i.test(ua) ? "ios"
        : /mobile/i.test(ua) ? "mobile-other" : "desktop";
      // 訪客代號(2026-11-05 總部要看「每天幾個人」):IP+UA+台灣日期+密鑰做 hash,只能在同一天內認出同一個人,隔天就換,存不到真 IP
      let vid = "";
      try {
        const ip = req.headers.get("CF-Connecting-IP") || "";
        const dayTW = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
        const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(ip + "|" + ua + "|" + dayTW + "|" + (env.SESSION_SECRET || "")));
        vid = [...new Uint8Array(buf)].slice(0, 8).map((x) => x.toString(16).padStart(2, "0")).join("");
      } catch (e) {}
      try {
        await env.DB.prepare("INSERT INTO hits (path, referrer, country, source, device, vid) VALUES (?1,?2,?3,?4,?5,?6)")
          .bind(path, ref, country, inApp, device, vid).run();
      } catch (e) {   // vid 欄位還沒加(ALTER 沒跑)→ 照舊寫,不丟流量
        await env.DB.prepare("INSERT INTO hits (path, referrer, country, source, device) VALUES (?1,?2,?3,?4,?5)")
          .bind(path, ref, country, inApp, device).run();
      }
      return new Response(null, { status: 204, headers: h });
    }

    // ---------- 原生登入（Apple/Google ID トークン → StayTW session）----------
    if (url.pathname === "/api/native-login" && req.method === "POST") {
      let b; try { b = await req.json(); } catch { return json({ error: "bad json" }, 400, h); }
      const provider = b.provider;
      let payload = null;
      if (provider === "apple") {
        payload = await verifyOidcJwt(b.token, "https://appleid.apple.com/auth/keys",
          ["https://appleid.apple.com"], "com.staytw.app");
      } else if (provider === "google") {
        // iOS は iosClientId、Android は google-signin の webClientId が aud になる。両方＋Web client を許容。
        const googleAuds = [env.GOOGLE_IOS_CLIENT_ID, env.GOOGLE_ANDROID_CLIENT_ID, GOOGLE_WEB_CLIENT_ID].filter(Boolean);
        if (!googleAuds.length) return json({ error: "google_not_configured" }, 501, h);
        payload = await verifyOidcJwt(b.token, "https://www.googleapis.com/oauth2/v3/certs",
          ["accounts.google.com", "https://accounts.google.com"], googleAuds);
      } else return json({ error: "bad_provider" }, 400, h);
      if (!payload || !payload.sub) return json({ error: "invalid_token" }, 401, h);
      const uid = `${provider}:${payload.sub}`;
      const email = (provider === "google" && payload.email_verified !== true) ? "" : String(payload.email || "");   // Google 未驗證信箱不採信(comp/admin 都靠 email)
      await env.DB.prepare(
        `INSERT INTO auth_users (uid, provider, sub, email, created_at, updated_at)
         VALUES (?1,?2,?3,?4,?5,?5) ON CONFLICT(uid) DO UPDATE SET email=?4, updated_at=?5`
      ).bind(uid, provider, String(payload.sub), email, nowMs()).run();
      const sessionToken = await signSession(uid, env.SESSION_SECRET);
      return json({ sessionToken, uid, email }, 200, h);
    }

    // ---------- Web Google ログイン（→ StayTW session）----------
    if (url.pathname === "/api/web-login" && req.method === "POST") {
      let b; try { b = await req.json(); } catch { return json({ error: "bad json" }, 400, h); }
      // Web の第三者ログイン：Google（既定）＋ Apple（Services ID の id_token）。
      // Apple の uid は "apple:{sub}" ＝ ネイティブ /api/native-login と同一 → アプリ⇄Web で同じ帳號・進度が同期。
      let provider = "google", payload;
      if (b.provider === "apple") {
        if (!env.APPLE_WEB_SERVICE_ID) return json({ error: "apple_not_configured" }, 501, h);
        provider = "apple";
        payload = await verifyOidcJwt(b.token, "https://appleid.apple.com/auth/keys",
          ["https://appleid.apple.com"], env.APPLE_WEB_SERVICE_ID);
      } else {
        payload = await verifyGoogleWeb(b.token);
      }
      if (!payload || !payload.sub) return json({ error: "invalid_token" }, 401, h);
      const uid = provider + ":" + payload.sub;
      const email = (provider === "google" && payload.email_verified !== true) ? "" : String(payload.email || "");   // Google 未驗證信箱不採信(comp/admin 都靠 email)
      await env.DB.prepare(
        `INSERT INTO auth_users (uid, provider, sub, email, created_at, updated_at)
         VALUES (?1,?2,?3,?4,?5,?5) ON CONFLICT(uid) DO UPDATE SET email=?4, updated_at=?5`
      ).bind(uid, provider, String(payload.sub), email, nowMs()).run();
      const sessionToken = await signSession(uid, env.SESSION_SECRET);
      return json({ sessionToken, uid, email, name: payload.name || "", picture: payload.picture || "" }, 200, h);
    }

    // ---------- 学習進度クラウド同期（Bearer session）----------
    // ---------- 帳號刪除（Apple 5.1.1(v) 必要）：本人 session で自分の全データを消す ----------
    if (url.pathname === "/api/delete-account" && req.method === "POST") {
      const uid = await verifySession((req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, ""), env.SESSION_SECRET, env);
      if (!uid) return json({ error: "unauthorized" }, 401, h);
      // Play の「帳戶和關聯資料刪除」に合わせ、この uid に紐づくものは一通り消す。
      // 取引記録(rc_events)だけは会計帳簿として残す必要があるが、auth_users を消した時点で
      // app_user_id からメールアドレスを辿れなくなる＝仮名化される。delete-account.html にそう明記。
      const who = await env.DB.prepare("SELECT email FROM auth_users WHERE uid=?1").bind(uid).first();
      const email = (who && who.email) ? String(who.email) : "";
      await env.DB.prepare("DELETE FROM progress WHERE uid=?1").bind(uid).run();
      await env.DB.prepare("DELETE FROM auth_users WHERE uid=?1").bind(uid).run();
      if (email) {
        await env.DB.prepare("DELETE FROM subscribers WHERE email=?1").bind(email).run();
        // 問い合わせ本文は製品改善のため残すが、宛先(個人の識別子)は落とす
        await env.DB.prepare("UPDATE feedback SET email='' WHERE email=?1").bind(email).run();
      }
      return json({ ok: true }, 200, h);
    }

    if (url.pathname === "/api/progress") {
      const uid = await verifySession((req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, ""), env.SESSION_SECRET, env);
      if (!uid) return json({ error: "unauthorized" }, 401, h);
      if (req.method === "GET") {
        const row = await env.DB.prepare("SELECT data, updated_at FROM progress WHERE uid=?1").bind(uid).first();
        return json({ data: row ? JSON.parse(row.data) : {}, updatedAt: row?.updated_at || null }, 200, h);
      }
      if (req.method === "POST" || req.method === "PUT") {
        let b; try { b = await req.json(); } catch { return json({ error: "bad json" }, 400, h); }
        const data = JSON.stringify(b.data || {});
        if (data.length > 900000) return json({ error: "too_large" }, 413, h);   // 1MiB D1 上限より手前で防爆
        await env.DB.prepare(
          `INSERT INTO progress (uid, data, updated_at) VALUES (?1,?2,?3)
           ON CONFLICT(uid) DO UPDATE SET data=?2, updated_at=?3`
        ).bind(uid, data, nowMs()).run();
        return json({ ok: true }, 200, h);
      }
      return json({ error: "method_not_allowed" }, 405, h);
    }

    // ---------- KOL 推廣碼(碼的正本在 StayHQ;helpers 在上方 hqPartner / kolOnRcEvent)----------
    // 檢查碼(設定頁輸入時用)
    if (url.pathname === "/api/ref/check") {
      const k = await hqPartner(env, url.searchParams.get("code"));
      return json(k ? { ok: true, code: k.code, name: k.name } : { ok: false }, 200, h);
    }
    // 記一次推廣連結點擊(ip 只存雜湊)
    if (url.pathname === "/api/ref/hit" && req.method === "POST") {
      if (!(await ipQuota(env, req, "refhit", 300))) return json({ ok: false }, 429, h);
      let b; try { b = await req.json(); } catch { b = {}; }
      const k = await hqPartner(env, b.code);
      if (!k) return json({ ok: false }, 200, h);
      await env.DB.prepare("INSERT INTO ref_clicks (code, ip_hash, app, at) VALUES (?1,?2,0,?3)").bind(k.code, await refIpHash(req, env), nowMs()).run();
      return json({ ok: true, code: k.code, name: k.name }, 200, h);
    }
    // App 第一次開啟、裝置上還沒碼 → 同一網路 72 小時內點過的推廣連結對回來(點連結 → 去商店裝 App)
    if (url.pathname === "/api/ref/auto") {
      if (!(await ipQuota(env, req, "refauto", 300))) return json({ ok: false }, 429, h);
      const ih = await refIpHash(req, env);
      if (!ih) return json({ ok: false }, 200, h);
      const r = await env.DB.prepare("SELECT code FROM ref_clicks WHERE ip_hash=?1 AND app=0 AND at>?2 ORDER BY at DESC LIMIT 1")
        .bind(ih, nowMs() - 72 * 3600e3).first();
      const k = r && await hqPartner(env, r.code);
      if (!k) return json({ ok: false }, 200, h);
      await env.DB.prepare("INSERT INTO ref_clicks (code, ip_hash, app, at) VALUES (?1,?2,1,?3)").bind(k.code, ih, nowMs()).run();
      return json({ ok: true, code: k.code, name: k.name }, 200, h);
    }
    // 登入的帳號綁碼(first touch,綁過就不換)
    if (url.pathname === "/api/ref/attach" && req.method === "POST") {
      const uid = await verifySession((req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, ""), env.SESSION_SECRET, env);
      if (!uid) return json({ error: "unauthorized" }, 401, h);
      let b; try { b = await req.json(); } catch { b = {}; }
      const k = await hqPartner(env, b.code);
      if (!k) return json({ ok: false }, 200, h);
      await env.DB.prepare("INSERT OR IGNORE INTO ref_attrib (uid, code, at) VALUES (?1,?2,?3)").bind(uid, k.code, nowMs()).run();
      const cur = await env.DB.prepare("SELECT code FROM ref_attrib WHERE uid=?1").bind(uid).first();
      return json({ ok: true, code: cur && cur.code }, 200, h);
    }

    // ---------- RevenueCat webhook ----------
    if (url.pathname === "/api/rc-webhook" && req.method === "POST") {
      const auth = req.headers.get("Authorization") || "";
      if (!safeEq(auth, "Bearer " + env.RC_WEBHOOK_SECRET)) return json({ error: "unauthorized" }, 401);
      let b; try { b = await req.json(); } catch { return json({ error: "bad json" }, 400); }
      const e = b.event || {};
      await env.DB.prepare(
        `INSERT OR IGNORE INTO rc_events
         (event_id, event_type, product_id, price, price_in_purchased_currency, currency, country, environment, app_user_id, raw)
         VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10)`
      ).bind(e.id || crypto.randomUUID(), e.type || "", e.product_id || "",
             e.price ?? null, e.price_in_purchased_currency ?? null,
             e.currency || "", e.country_code || "", e.environment || "",
             e.app_user_id || "", JSON.stringify(b).slice(0, 50000)).run();
      // KOL 分潤(首筆真實付款/退款回沖)。總部連不上 → 回 500 讓 RevenueCat 重送(rc_events 與 HQ 都防重)
      try { await kolOnRcEvent(env, e); }
      catch (err) { console.error("kolOnRcEvent", err && err.message); return json({ error: "kol_retry" }, 500); }
      return json({ ok: true });
    }

    // ---------- StayHQ 總部日報(Bearer HQ_TOKEN;HQ Worker 透過 service binding 拉,公網也擋 token)----------
    // 回每日(台灣日期)美金毛額/代扣稅/筆數/退款/試用/新帳號;有 kol_codes 表的站順便回夥伴碼給總部匯入。
    // 2026-11-24 KOL 成績頁要看各 App 的連結點擊:總部帶 HQ_TOKEN 來問某組碼的網頁點擊數(只回數字)
    if (url.pathname === "/api/hq/ref-clicks") {
      if (!env.HQ_TOKEN || !safeEq(req.headers.get("Authorization") || "", "Bearer " + env.HQ_TOKEN)) return json({ error: "unauthorized" }, 401);
      const c = String(url.searchParams.get("code") || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 16);
      if (!c) return json({ total: 0, d7: 0, d30: 0 });
      try {
        const now = Date.now();
        const r = await env.DB.prepare("SELECT COUNT(*) total, SUM(CASE WHEN at>?2 THEN 1 ELSE 0 END) d7, SUM(CASE WHEN at>?3 THEN 1 ELSE 0 END) d30 FROM ref_clicks WHERE code=?1 AND app=0")
          .bind(c, now - 7 * 86400000, now - 30 * 86400000).first();
        // 2026-12-16:成效頁要顯示註冊率 → 一併回「用這組碼註冊的帳號數」(ref_attrib 一個帳號一筆);查不到就不帶,頁面顯示「—」
        let signups = null;
        try { const s = await env.DB.prepare("SELECT COUNT(*) n FROM ref_attrib WHERE code=?1").bind(c).first(); signups = (s && s.n) || 0; } catch (e) {}
        return json({ total: (r && r.total) || 0, d7: (r && r.d7) || 0, d30: (r && r.d30) || 0, signups });
      } catch (e) { return json({ total: 0, d7: 0, d30: 0 }); }
    }
    if (url.pathname === "/api/hq/daily") {
      if (!env.HQ_TOKEN || !safeEq(req.headers.get("Authorization") || "", "Bearer " + env.HQ_TOKEN)) return json({ error: "unauthorized" }, 401);
      const days = Math.min(parseInt(url.searchParams.get("days") || "14", 10) || 14, 2000);
      const sinceDay = new Date(Date.now() + 8 * 3600000 - days * 86400000).toISOString().slice(0, 10);
      const dayTW = (ms) => new Date(ms + 8 * 3600000).toISOString().slice(0, 10);
      const J = (k) => `COALESCE(json_extract(raw,'$.event.${k}'), json_extract(raw,'$.${k}'))`;
      const ev = (await env.DB.prepare(
        `SELECT ts, event_type t, product_id p, price usd, ${J("store")} st, ${J("period_type")} pt, ${J("tax_percentage")} tax,
                ${J("purchased_at_ms")} pms, ${J("cancel_reason")} cr, ${J("original_transaction_id")} otx, app_user_id u,
                ${J("original_app_user_id")} ou, ${J("aliases")} al
         FROM rc_events WHERE environment='PRODUCTION' ORDER BY id`).all()).results || [];
      const PAID = new Set(["INITIAL_PURCHASE", "RENEWAL", "NON_RENEWING_PURCHASE"]);
      const rows = {}; const R = (d) => (rows[d] ||= { day: d, gross_usd: 0, tax_usd: 0, paid_n: 0, new_paid_n: 0, refund_n: 0, refund_usd: 0, trial_n: 0, new_users: 0, by_store: {}, by_plan: {} });
      const lastPaid = {};   // otx 或 user|product → 最近一筆收入金額(退款扣回用)
      for (const e of ev) {
        const ms = Number(e.pms) || Date.parse(String(e.ts).replace(" ", "T") + "Z"); if (!ms) continue;
        const d = dayTW(ms); const usd = Number(e.usd) || 0;
        const plan = /lifetime/i.test(e.p || "") ? "lifetime" : /year|annual/i.test(e.p || "") ? "yearly" : /month/i.test(e.p || "") ? "monthly" : (e.p || "?");
        if (PAID.has(e.t) && usd > 0) {
          lastPaid[e.otx || (e.u + "|" + e.p)] = usd;
          const r = R(d); r.paid_n++; r.gross_usd += usd; r.tax_usd += usd * (Number(e.tax) || 0);
          if (e.t === "INITIAL_PURCHASE") r.new_paid_n++;
          r.by_store[e.st || "APP_STORE"] = (r.by_store[e.st || "APP_STORE"] || 0) + usd;
          r.by_plan[plan] = (r.by_plan[plan] || 0) + usd;
        } else if (e.t === "INITIAL_PURCHASE" && e.pt === "TRIAL") {
          R(d).trial_n++;
        } else if (e.t === "CANCELLATION" && e.cr === "CUSTOMER_SUPPORT") {
          const r = R(d); r.refund_n++; r.refund_usd += lastPaid[e.otx || (e.u + "|" + e.p)] || Math.abs(usd) || 0;
        }
      }
      try {
        const us = (await env.DB.prepare("SELECT created_at FROM auth_users WHERE created_at IS NOT NULL").all()).results || [];
        for (const x of us) { const ms = Number(x.created_at) || 0; if (ms) R(dayTW(ms < 1e12 ? ms * 1000 : ms)).new_users++; }
      } catch (e) {}
      let partners = [];
      try {
        const k = (await env.DB.prepare("SELECT code, name, pct, status FROM kol_codes").all()).results || [];
        partners = k.map((x) => ({ code: x.code, name: x.name || "", rate_pct: Number(x.pct) || 10, active: x.status === "active" }));
      } catch (e) {}
      // 家族價名單:付過錢(正式環境、金額>0)的 RC app_user_id / 別名 → auth_users 信箱 → sha256(小寫)。
      let family = [];
      try {
        const ids = new Set();
        for (const e of ev) {
          if (!PAID.has(e.t) || !(Number(e.usd) > 0)) continue;
          for (const v of [e.u, e.ou]) if (v) ids.add(String(v));
          try { for (const v of JSON.parse(e.al || "[]")) if (v) ids.add(String(v)); } catch (x) {}
        }
        if (ids.size) {
          const au = (await env.DB.prepare("SELECT uid, email FROM auth_users WHERE email IS NOT NULL AND email != ''").all()).results || [];
          const emails = new Set();
          for (const a of au) if (ids.has(String(a.uid))) emails.add(String(a.email).trim().toLowerCase());
          for (const em of emails) {
            const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(em));
            family.push({ h: [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("") });
          }
        }
      } catch (e) {}
      // 流量(hits 表,台灣日期):瀏覽數(扣掉付費牆曝光的紀錄)、App 內瀏覽、付費牆曝光(/__paywall/*)
      try {
        const hs = (await env.DB.prepare(
          `SELECT date(ts,'+8 hours') d, COUNT(*) n, SUM(CASE WHEN source='app' THEN 1 ELSE 0 END) app,
                  SUM(CASE WHEN path LIKE '/__paywall/%' THEN 1 ELSE 0 END) pw,
                  COUNT(DISTINCT CASE WHEN path LIKE '/__paywall/%' THEN NULL ELSE NULLIF(vid,'') END) uv
           FROM hits WHERE ts >= datetime('now', ?1) GROUP BY d`).bind(`-${days + 1} days`).all()).results || [];
        for (const x of hs) { if (!x.d) continue; const r = R(x.d); r.pageviews = Math.max(0, (x.n || 0) - (x.pw || 0)); r.app_views = x.app || 0; r.paywall_n = x.pw || 0; r.visitors = x.uv || 0; }
      } catch (e) {}
      // 未處理回饋(近 30 天、status=new),不帶信箱
      let feedback = [];
      try {
        const fbs = (await env.DB.prepare("SELECT id, ts, type, message FROM feedback WHERE status='new' AND ts >= datetime('now','-30 days') ORDER BY id DESC LIMIT 40").all()).results || [];
        feedback = fbs.map((f) => ({ ext_id: String(f.id), ts: f.ts, type: f.type || "", message: String(f.message || "").slice(0, 240) }));
      } catch (e) {}
      return json({ rows: Object.values(rows).filter((r) => r.day >= sinceDay).sort((a, b) => a.day < b.day ? -1 : 1), partners, family, feedback });
    }
    // ---------- 後台 Google ログイン（→ 管理 session。ホワイトリストのみ）----------
    if (url.pathname === "/api/admin-login" && req.method === "POST") {
      let b; try { b = await req.json(); } catch { return json({ error: "bad json" }, 400, h); }
      const payload = await verifyGoogleWeb(b.token);
      if (!payload || !payload.email || payload.email_verified !== true) return json({ error: "invalid_token" }, 401, h);
      if (!ADMIN_EMAILS.includes(payload.email.toLowerCase())) return json({ error: "not_admin", email: payload.email }, 403, h);
      const sessionToken = await signSession("admin:" + payload.email.toLowerCase(), env.SESSION_SECRET);
      return json({ sessionToken, email: payload.email }, 200, h);
    }

    // ---------- メール購読（iOS 上架・更新通知用のリスト集め。ログイン不要）----------
    if (url.pathname === "/api/subscribe" && req.method === "POST") {
      const b = await req.json().catch(() => ({}));
      const email = String(b.email || "").trim().toLowerCase().slice(0, 200);
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ error: "invalid_email" }, 400, h);
      if (b.website) return json({ ok: true }, 200, h);   // ハニーポット（bot 弾き）
      const sip = req.headers.get("CF-Connecting-IP") || "unknown", sday = new Date().toISOString().slice(0, 10);
      const srow = await env.DB.prepare("SELECT count FROM chat_quota WHERE key=?1").bind(sip + ":sub:" + sday).first();
      if (srow && srow.count >= 20) return json({ ok: true }, 200, h);   // 限流：静かに破棄
      await env.DB.prepare("INSERT INTO chat_quota (key,count,day) VALUES (?1,1,?2) ON CONFLICT(key) DO UPDATE SET count=count+1, day=?2").bind(sip + ":sub:" + sday, sday).run();
      await env.DB.prepare(
        `INSERT INTO subscribers (email, lang, source) VALUES (?1,?2,?3) ON CONFLICT(email) DO NOTHING`
      ).bind(email, String(b.lang || "").slice(0, 8), String(b.source || "web").slice(0, 24)).run();
      return json({ ok: true }, 200, h);
    }

    // ---------- 伺服器推播:App 登記 Expo push token(不綁帳號)----------
    if (url.pathname === "/api/push/register" && req.method === "POST") {
      const b = await req.json().catch(() => ({}));
      const token = String(b.token || "");
      if (!/^Expo(nent)?PushToken\[[A-Za-z0-9_-]{10,80}\]$/.test(token)) return json({ error: "bad_token" }, 400, h);
      const platform = b.platform === "ios" || b.platform === "android" ? b.platform : "";
      const lang = String(b.lang || "").slice(0, 8);
      const version = String(b.version || "").slice(0, 16);
      const now = Date.now();
      // 帶了登入 session 且是管理員 → 標 admin=1,後台「先發給我自己」只發這些裝置。一般使用者不記帳號。
      let admin = 0;
      const bearer = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
      if (bearer) { try { const uid = await verifySession(bearer, env.SESSION_SECRET, env); if (uid && await isAdminUid(env, uid)) admin = 1; } catch (e) {} }
      await env.DB.prepare(
        `INSERT INTO push_tokens (token, platform, lang, version, admin, created_at, updated_at) VALUES (?1,?2,?3,?4,?6,?5,?5)
         ON CONFLICT(token) DO UPDATE SET platform=?2, lang=?3, version=?4, admin=?6, updated_at=?5`
      ).bind(token, platform, lang, version, now, admin).run();
      return json({ ok: true }, 200, h);
    }

    // ---------- 学習メール同意（ログインユーザーが自分で勾。既定は未勾、解除=行ごと削除）----------
    // subscribers に source='optin' で入れる。待機リスト(Android 通知)の行があれば optin に格上げ
    if (url.pathname === "/api/mail-opt") {
      const uid = await verifySession((req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, ""), env.SESSION_SECRET, env);
      if (!uid) return json({ error: "unauthorized" }, 401, h);
      const au = await env.DB.prepare("SELECT email FROM auth_users WHERE uid=?1").bind(uid).first();
      const email = String((au && au.email) || "").trim().toLowerCase();
      if (!email) return json({ on: false, no_email: true }, 200, h);
      if (req.method === "POST") {
        const b = await req.json().catch(() => ({}));
        if (b.on) await env.DB.prepare(
          `INSERT INTO subscribers (email, lang, source) VALUES (?1,?2,'optin') ON CONFLICT(email) DO UPDATE SET source='optin', lang=?2`
        ).bind(email, String(b.lang || "").slice(0, 8)).run();
        else await env.DB.prepare("DELETE FROM subscribers WHERE email=?1").bind(email).run();
        return json({ on: !!b.on }, 200, h);
      }
      const row = await env.DB.prepare("SELECT source FROM subscribers WHERE email=?1").bind(email).first();
      return json({ on: !!(row && row.source === "optin") }, 200, h);
    }

    // ---------- YouTube 跟讀:字幕快取 ----------
    // 影片本身走官方 IFrame 嵌入(不下載不重製);這裡只存「哪一秒講了哪一句」的時間軸。
    // YouTube 會擋機房 IP,Worker 現場抓多半抓不到 → 主要靠本機(住宅 IP)用 scripts/yt-seed.mjs 種進來。
    if (url.pathname === "/api/yt-captions" && req.method === "POST") {
      if (!(await ipQuota(env, req, "ytc", 300))) return json({ error: "quota" }, 429, h);
      let b; try { b = await req.json(); } catch { b = {}; }
      const v = String(b.v || "");
      if (!/^[A-Za-z0-9_-]{11}$/.test(v)) return json({ error: "bad_video_id" }, 400, h);
      const row = await env.DB.prepare("SELECT title, author, seconds, track, lines FROM yt_captions WHERE vid=?1").bind(v).first();
      if (row) {
        let lines = []; try { lines = JSON.parse(row.lines); } catch (e) {}
        return json({ v, title: row.title, author: row.author, seconds: row.seconds, track: row.track, lines, cached: true }, 200, h);
      }
      // 快取沒有 → 現場試一次。失敗就明講,前端顯示「這支還沒準備好」。
      try {
        const pr = await fetch("https://www.youtube.com/youtubei/v1/player?key=" + YT_KEY, {
          method: "POST",
          headers: { "Content-Type": "application/json", "User-Agent": "com.google.android.youtube/20.10.38 (Linux; U; Android 11) gzip" },
          body: JSON.stringify({ context: { client: { clientName: "ANDROID", clientVersion: "20.10.38", androidSdkVersion: 30, hl: "zh-TW", gl: "TW" } }, videoId: v }),
        });
        if (!pr.ok) return json({ error: "not_ready" }, 404, h);
        const pj = await pr.json();
        const tracks = (pj.captions && pj.captions.playerCaptionsTracklistRenderer && pj.captions.playerCaptionsTracklistRenderer.captionTracks) || [];
        const tr = tracks.find((t) => /^zh/i.test(t.languageCode || ""));
        if (!tr) return json({ error: "no_captions" }, 404, h);
        let u = tr.baseUrl + (tr.baseUrl.includes("fmt=") ? "" : "&fmt=json3");
        const tb = await (await fetch(u, { headers: { "User-Agent": "Mozilla/5.0" } })).text();
        const lines = parseCaptionBody(tb);
        if (lines.length < 3) return json({ error: "no_captions" }, 404, h);
        const d = pj.videoDetails || {};
        await env.DB.prepare(
          "INSERT INTO yt_captions (vid,title,author,seconds,track,lines,updated_at) VALUES (?1,?2,?3,?4,?5,?6,?7) ON CONFLICT(vid) DO UPDATE SET lines=?6, updated_at=?7"
        ).bind(v, String(d.title || "").slice(0, 200), String(d.author || "").slice(0, 120), Number(d.lengthSeconds || 0), tr.languageCode || "zh", JSON.stringify(lines), nowMs()).run();
        return json({ v, title: d.title || "", author: d.author || "", seconds: Number(d.lengthSeconds || 0), track: tr.languageCode, lines, cached: false }, 200, h);
      } catch (e) { return json({ error: "not_ready" }, 404, h); }
    }

    // 本機種字幕用(住宅 IP 抓得到)。要 ADMIN_TOKEN,不開放一般人寫。
    if (url.pathname === "/api/yt-seed" && req.method === "POST") {
      const bearer = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
      if (!safeEq(bearer, env.ADMIN_TOKEN)) return json({ error: "unauthorized" }, 401, h);
      let b; try { b = await req.json(); } catch { return json({ error: "bad json" }, 400, h); }
      const v = String(b.v || "");
      if (!/^[A-Za-z0-9_-]{11}$/.test(v)) return json({ error: "bad_video_id" }, 400, h);
      const lines = Array.isArray(b.lines) ? b.lines : [];
      if (lines.length < 3 || lines.length > 2000) return json({ error: "bad_lines" }, 400, h);
      await env.DB.prepare(
        "INSERT INTO yt_captions (vid,title,author,seconds,track,lines,updated_at) VALUES (?1,?2,?3,?4,?5,?6,?7) ON CONFLICT(vid) DO UPDATE SET title=?2, author=?3, seconds=?4, track=?5, lines=?6, updated_at=?7"
      ).bind(v, String(b.title || "").slice(0, 200), String(b.author || "").slice(0, 120), Number(b.seconds || 0), String(b.track || "zh"), JSON.stringify(lines), nowMs()).run();
      return json({ ok: true, v, n: lines.length }, 200, h);
    }

    // ---------- 紹介プログラム（現金ではなく無料日数を配る）----------
    // 現金の分潤にすると海外送金・源泉徴収・契約書が要る。最小構成は「双方に無料日数」。
    // ＊ Apple 3.1.1(v): アプリ内で「コードを入れると無料日数」と言うのは NG(StayJP で一度リジェクト)。
    //   なので UI は Web だけに出し、App では丸ごと隠す。ここは API なので両方から呼べてよい。
    const REF_DAYS = 14;              // 紹介された人／した人、それぞれに付く日数
    const REF_CAP_DAYS = 180;         // 紹介した人の累計上限(ざる防止)

    async function grantDays(uid, days) {
      const now = nowMs(), add = days * 86400000;
      const row = await env.DB.prepare("SELECT expires_at FROM entitlements WHERE uid=?1").bind(uid).first();
      const base = row && row.expires_at && row.expires_at > now ? row.expires_at : now;
      const until = base + add;
      await env.DB.prepare(
        `INSERT INTO entitlements (uid, plan, status, expires_at) VALUES (?1,'referral','active',?2)
         ON CONFLICT(uid) DO UPDATE SET expires_at=?2, status='active'`
      ).bind(uid, until).run();
      return until;
    }
    async function refCodeOf(uid) {
      const hit = await env.DB.prepare("SELECT code FROM referrals WHERE uid=?1").bind(uid).first();
      if (hit) return hit.code;
      // uid から決め打ちで作る。紛らわしい文字(0/O/1/I)は外す。
      const buf = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode("stw:" + uid)));
      const AB = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
      for (let attempt = 0; attempt < 8; attempt++) {
        let code = "";
        for (let i = 0; i < 6; i++) code += AB[buf[i + attempt] % AB.length];
        try { await env.DB.prepare("INSERT INTO referrals (code, uid, created_at) VALUES (?1,?2,?3)").bind(code, uid, nowMs()).run(); return code; }
        catch (e) { /* 衝突したら次のバイトで作り直す */ }
      }
      return null;
    }

    if (url.pathname === "/api/me") {
      const uid = await verifySession((req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, ""), env.SESSION_SECRET, env);
      if (!uid) return json({ error: "unauthorized" }, 401, h);
      const code = await refCodeOf(uid);
      const ent = await env.DB.prepare("SELECT plan, status, expires_at FROM entitlements WHERE uid=?1").bind(uid).first();
      const cnt = await env.DB.prepare("SELECT COUNT(*) n FROM referral_claims WHERE referrer_uid=?1").bind(uid).first();
      const until = ent && ent.status === "active" ? (ent.expires_at || 0) : 0;
      // premium:伺服器整體判定(白名單 comp_emails / 推薦天數 / RevenueCat 正式交易)。網頁端 websync.js 登入後看這個解鎖、登出收回
      return json({ uid, refCode: code, referrals: (cnt && cnt.n) || 0,
                    premiumUntil: until, entitled: until > nowMs(), refDays: REF_DAYS, premium: await serverPremium(env, uid), family: (await familyOf(env, uid)).family,
                    cancelAsk: await cancelAskOf(env, uid), winback: await winbackOf(env, uid), sale: saleNow(env), noSale: saleNow(env) ? await saleBlocked(env, uid) : false }, 200, h);
    }

    // 取消問卷回覆。skip=true 也記一筆(之後不再問)。有回答的同時抄一份進 feedback,後台回饋/總部看得到。
    if (url.pathname === "/api/cancel-survey" && req.method === "POST") {
      const uid = await verifySession((req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, ""), env.SESSION_SECRET, env);
      if (!uid) return json({ error: "unauthorized" }, 401, h);
      let b; try { b = await req.json(); } catch { b = {}; }
      const ask = await cancelAskOf(env, uid);
      if (!ask) return json({ ok: true }, 200, h);
      const skip = !!b.skip, reason = CANCEL_REASONS.includes(b.reason) ? b.reason : "", note = String(b.note || "").trim().slice(0, 1000), lang = String(b.lang || "").slice(0, 8);
      if (!skip && !reason) return json({ error: "reason required" }, 400, h);
      await env.DB.prepare("INSERT INTO cancel_survey (uid,event_ts,product_id,period_type,store,country,cancel_reason,reason,note,lang,skipped) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11)")
        .bind(uid, ask.at, ask.product, ask.trial ? "TRIAL" : "NORMAL", ask.store, ask.country, ask.cr, skip ? "" : reason, skip ? "" : note, lang, skip ? 1 : 0).run();
      if (!skip) {
        try {
          const au = await env.DB.prepare("SELECT email FROM auth_users WHERE uid=?1").bind(uid).first();
          const msg = `[取消問卷] 原因:${reason}${note ? "｜" + note : ""}｜${ask.product}${ask.trial ? "(試用中取消)" : ""}｜${ask.store} ${ask.country}`;
          await env.DB.prepare("INSERT INTO feedback (type, message, email, contact_email, lang, ua) VALUES ('other', ?1, ?2, '', ?3, ?4)")
            .bind(msg, (au && au.email) || "", lang, (req.headers.get("User-Agent") || "").slice(0, 300)).run();
        } catch (e) {}
      }
      return json({ ok: true, winback: await winbackOf(env, uid) }, 200, h);
    }

    // 家族價查詢(App 原生付費牆用,未登入一律 false)
    if (url.pathname === "/api/family") {
      const uid = await verifySession((req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, ""), env.SESSION_SECRET, env);
      if (!uid) return json({ family: false, products: [] }, 200, h);
      const fam0 = await familyOf(env, uid);
      if (!fam0.family && saleNow(env) && !(await saleBlocked(env, uid))) return json({ family: true, products: [], sale: true }, 200, h);   // 新年檔:登入的人都給家族價商品;已經付費中的人不給(12/25 Mia:已付費的不要看到特價)
      if (!fam0.family && (await winbackOf(env, uid))) return json({ family: true, products: [], winback: true }, 200, h);   // 取消後限時價
      return json(fam0, 200, h);
    }

    if (url.pathname === "/api/referral/claim" && req.method === "POST") {
      const uid = await verifySession((req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, ""), env.SESSION_SECRET, env);
      if (!uid) return json({ error: "unauthorized" }, 401, h);
      let b; try { b = await req.json(); } catch { b = {}; }
      const code = String(b.code || "").trim().toUpperCase().slice(0, 12);
      if (!/^[A-Z0-9]{4,12}$/.test(code)) return json({ error: "bad_code" }, 400, h);
      const owner = await env.DB.prepare("SELECT uid FROM referrals WHERE code=?1").bind(code).first();
      if (!owner) return json({ error: "unknown_code" }, 404, h);
      if (owner.uid === uid) return json({ error: "self" }, 400, h);
      const used = await env.DB.prepare("SELECT referred_uid FROM referral_claims WHERE referred_uid=?1").bind(uid).first();
      if (used) return json({ error: "already_claimed" }, 409, h);
      // 紹介した側は上限まで。超えても紹介された側の特典は出す(誘い文句が嘘にならないように)
      const got = await env.DB.prepare("SELECT COUNT(*) n FROM referral_claims WHERE referrer_uid=?1").bind(owner.uid).first();
      await env.DB.prepare("INSERT INTO referral_claims (referred_uid, code, referrer_uid, at) VALUES (?1,?2,?3,?4)")
        .bind(uid, code, owner.uid, nowMs()).run();
      const mine = await grantDays(uid, REF_DAYS);
      if (((got && got.n) || 0) * REF_DAYS < REF_CAP_DAYS) await grantDays(owner.uid, REF_DAYS);
      return json({ ok: true, days: REF_DAYS, premiumUntil: mine }, 200, h);
    }

    // ---------- 後台（Google 管理 session または旧 ADMIN_TOKEN）----------
    if (url.pathname.startsWith("/api/admin/")) {
      const auth = req.headers.get("Authorization") || "";
      const bearer = auth.replace(/^Bearer\s+/i, "");
      let ok = safeEq(bearer, env.ADMIN_TOKEN);   // 旧トークン（後方互換）
      if (!ok) {
        const uid = await verifySession(bearer, env.SESSION_SECRET, env);   // Google 管理 session
        ok = uid && uid.startsWith("admin:") && ADMIN_EMAILS.includes(uid.slice(6));
        // 手機上 Google 登入彈窗常被擋（Safari 防追蹤、LINE/Threads 內建瀏覽器）→ 主站已登入的管理員帳號（Apple 或 Google）也可以直接用
        if (!ok && uid && !uid.startsWith("admin:")) {
          const au = await env.DB.prepare("SELECT email FROM auth_users WHERE uid=?1").bind(uid).first();
          ok = !!(au && au.email && ADMIN_EMAILS.includes(String(au.email).toLowerCase()));
        }
      }
      if (!ok) return json({ error: "unauthorized" }, 401, h);

      if (url.pathname === "/api/admin/summary") {
        const [rev, byProduct, last30, fbCount] = await Promise.all([
          env.DB.prepare(`SELECT COUNT(*) n, ROUND(SUM(price),2) usd FROM rc_events
                          WHERE environment='PRODUCTION' AND event_type IN ('INITIAL_PURCHASE','RENEWAL','NON_RENEWING_PURCHASE','UNCANCELLATION')`).first(),
          env.DB.prepare(`SELECT product_id, COUNT(*) n, ROUND(SUM(price),2) usd FROM rc_events
                          WHERE environment='PRODUCTION' AND event_type IN ('INITIAL_PURCHASE','RENEWAL','NON_RENEWING_PURCHASE')
                          GROUP BY product_id ORDER BY usd DESC`).all(),
          env.DB.prepare(`SELECT date(ts) d, COUNT(*) n, ROUND(SUM(price),2) usd FROM rc_events
                          WHERE environment='PRODUCTION' AND ts > datetime('now','-30 days')
                            AND event_type IN ('INITIAL_PURCHASE','RENEWAL','NON_RENEWING_PURCHASE')
                          GROUP BY date(ts) ORDER BY d DESC`).all(),
          env.DB.prepare(`SELECT COUNT(*) n FROM feedback`).first(),
        ]);
        return json({ revenue: rev, byProduct: byProduct.results, last30: last30.results, feedbackCount: fbCount.n }, 200, h);
      }
      // 財務分析用:正式環境の全イベントを、raw から必要な欄だけ取り出して返す。
      // 集計(期間・手数料・税・試用転換・継続)は後台の画面側でやる。raw は {event:{...}} の形と
      // event そのものの形が混ざっているので両方見る。
      if (url.pathname === "/api/admin/finance") {
        const J = (k) => `COALESCE(json_extract(raw,'$.event.${k}'), json_extract(raw,'$.${k}'))`;
        const r = await env.DB.prepare(
          `SELECT id, ts, event_type t, product_id p, price usd, price_in_purchased_currency lp, currency cur,
                  COALESCE(country, ${J("country_code")}) c, app_user_id u,
                  ${J("store")} st, ${J("period_type")} pt, ${J("takehome_percentage")} take,
                  ${J("tax_percentage")} tax, ${J("commission_percentage")} com,
                  ${J("purchased_at_ms")} pms, ${J("expiration_at_ms")} ems, ${J("cancel_reason")} cr,
                  ${J("is_trial_conversion")} conv, ${J("renewal_number")} rn, ${J("offer_code")} oc,
                  ${J("original_transaction_id")} otx
           FROM rc_events WHERE environment='PRODUCTION' ORDER BY id`).all();
        return json(r.results, 200, h);
      }
      if (url.pathname === "/api/admin/events") {
        const r = await env.DB.prepare(
          `SELECT ts, event_type, product_id, price, price_in_purchased_currency, currency, country, environment, app_user_id
           FROM rc_events ORDER BY id DESC LIMIT 200`).all();
        return json(r.results, 200, h);
      }
      if (url.pathname === "/api/admin/feedback") {
        const r = await env.DB.prepare(
          `SELECT id, ts, type, message, email, contact_email, lang, replied_at, status FROM feedback ORDER BY id DESC LIMIT 200`).all();
        return json(r.results, 200, h);
      }
      // 回信済みマーク（管理者が Gmail で返信したあと押す）。status も一緒に動かす
      if (url.pathname === "/api/admin/feedback-reply" && req.method === "POST") {
        let fb; try { fb = await req.json(); } catch { return json({ error: "bad json" }, 400, h); }
        const fid = parseInt(fb.id, 10);
        if (!fid) return json({ error: "no id" }, 400, h);
        const val = fb.undo ? null : new Date().toISOString().slice(0, 19).replace("T", " ");
        const st = fb.undo ? "new" : "replied";
        await env.DB.prepare(`UPDATE feedback SET replied_at=?1, status=?2 WHERE id=?3`).bind(val, st, fid).run();
        return json({ ok: true, replied_at: val, status: st }, 200, h);
      }
      // 返した/返さないの 2 値だけだと、返さないと決めたものが「待ち」に居座る。
      // Gmail を開かずに捌けるよう status を直接立てる口。replied の時だけ時刻も入れる。
      if (url.pathname === "/api/admin/feedback-status" && req.method === "POST") {
        let b2; try { b2 = await req.json(); } catch { return json({ error: "bad json" }, 400, h); }
        const fid = Number(b2.id);
        const st = ["new", "replied", "done", "wontfix", "spam"].includes(b2.status) ? b2.status : null;
        if (!fid || !st) return json({ error: "bad id/status" }, 400, h);
        const at = st === "replied" ? new Date().toISOString().slice(0, 19).replace("T", " ") : null;
        await env.DB.prepare(`UPDATE feedback SET status=?1, replied_at=?2 WHERE id=?3`).bind(st, at, fid).run();
        return json({ ok: true, status: st, replied_at: at }, 200, h);
      }
      if (url.pathname === "/api/admin/traffic") {
        const [total, today, daily, countries, paths, refs, bySource] = await Promise.all([
          env.DB.prepare(`SELECT COUNT(*) n FROM hits`).first(),
          env.DB.prepare(`SELECT COUNT(*) n FROM hits WHERE date(ts)=date('now')`).first(),
          env.DB.prepare(`SELECT date(ts) d, COUNT(*) n FROM hits WHERE ts>datetime('now','-30 days') GROUP BY date(ts) ORDER BY d DESC`).all(),
          env.DB.prepare(`SELECT country, COUNT(*) n FROM hits WHERE ts>datetime('now','-30 days') AND country!='' GROUP BY country ORDER BY n DESC LIMIT 12`).all(),
          env.DB.prepare(`SELECT path, COUNT(*) n FROM hits WHERE ts>datetime('now','-30 days') GROUP BY path ORDER BY n DESC LIMIT 12`).all(),
          env.DB.prepare(`SELECT referrer, COUNT(*) n FROM hits WHERE ts>datetime('now','-30 days') AND referrer!='' GROUP BY referrer ORDER BY n DESC LIMIT 10`).all(),
          env.DB.prepare(`SELECT source, COUNT(*) n FROM hits WHERE ts>datetime('now','-30 days') GROUP BY source`).all(),
        ]);
        return json({ total: total.n, today: today.n, daily: daily.results, countries: countries.results,
                      paths: paths.results, refs: refs.results, bySource: bySource.results }, 200, h);
      }
      // ---------- 伺服器推播:統計 / 發送 ----------
      if (url.pathname === "/api/admin/push/stats") {
        const [byLang, mine, log] = await Promise.all([
          env.DB.prepare(`SELECT lang, platform, COUNT(*) n FROM push_tokens GROUP BY lang, platform ORDER BY n DESC`).all(),
          env.DB.prepare(`SELECT COUNT(*) n FROM push_tokens WHERE admin=1`).first(),
          env.DB.prepare(`SELECT id, ts, payload, sent, failed, removed FROM push_log ORDER BY id DESC LIMIT 20`).all(),
        ]);
        return json({ byLang: byLang.results, adminDevices: (mine && mine.n) || 0, log: log.results }, 200, h);
      }
      // body: { messages: { "zh-TW": {title, body}, ja: {...}, ... }, fallback: "en", url?, only_admin?, only_token?, force? }
      //   ・only_admin:只發給管理員自己登入的裝置(正式發之前先看實際長相)
      //   ・每支裝置依它登記的語言拿對應那則;沒有那個語言就拿 fallback 那則
      //   ・only_token:只發給這一支(正式發之前先發給自己看)
      //   ・同一份內容 10 分鐘內不能發第二次(防手滑連按);真的要重發帶 force:true
      //   ・一次最多處理 4000 支;回 next 不是 null 就帶 after 繼續
      if (url.pathname === "/api/admin/push/send" && req.method === "POST") {
        const b = await req.json().catch(() => ({}));
        const msgs = {};
        for (const [k, v] of Object.entries(b.messages || {})) {
          const title = String((v && v.title) || "").trim().slice(0, 80), body = String((v && v.body) || "").trim().slice(0, 240);
          if (body) msgs[String(k).slice(0, 8)] = { title, body };
        }
        const fallback = msgs[b.fallback] ? b.fallback : Object.keys(msgs)[0];
        if (!fallback) return json({ error: "no_message" }, 400, h);
        const link = typeof b.url === "string" && b.url.startsWith("https://staytw.pages.dev/") ? b.url : "";
        const only = b.only_admin ? "admin" : (typeof b.only_token === "string" ? b.only_token : "");
        const after = String(b.after || "");
        const hashSrc = JSON.stringify([msgs, link]);
        const hd = await crypto.subtle.digest("SHA-256", TE.encode(hashSrc));
        const hash = bytesToB64url(new Uint8Array(hd)).slice(0, 22);
        if (!only && !after && !b.force) {
          const dup = await env.DB.prepare(`SELECT id FROM push_log WHERE hash=?1 AND ts>?2 LIMIT 1`).bind(hash, Date.now() - 600000).first();
          if (dup) return json({ error: "duplicate", hint: "同一則 10 分鐘內發過了" }, 409, h);
        }
        const rows = only === "admin"
          ? (await env.DB.prepare(`SELECT token, lang FROM push_tokens WHERE admin=1 LIMIT 50`).all()).results
          : only
          ? (await env.DB.prepare(`SELECT token, lang FROM push_tokens WHERE token=?1`).bind(only).all()).results
          : (await env.DB.prepare(`SELECT token, lang FROM push_tokens WHERE token>?1 ORDER BY token LIMIT 4000`).bind(after).all()).results;
        let sent = 0, failed = 0; const dead = [];
        for (let i = 0; i < rows.length; i += 100) {
          const chunk = rows.slice(i, i + 100);
          const batch = chunk.map((r) => {
            const m = msgs[r.lang] || msgs[fallback];
            const o = { to: r.token, title: m.title || undefined, body: m.body, sound: "default", channelId: "staytw-daily" };
            if (link) o.data = { url: link };
            return o;
          });
          try {
            const er = await fetch("https://exp.host/--/api/v2/push/send", {
              method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(batch),
            });
            const ej = await er.json().catch(() => ({}));
            const tickets = Array.isArray(ej.data) ? ej.data : [];
            chunk.forEach((r, k) => {
              const tk = tickets[k];
              if (tk && tk.status === "ok") sent++;
              else { failed++; if (tk && tk.details && tk.details.error === "DeviceNotRegistered") dead.push(r.token); }
            });
          } catch (e) { failed += chunk.length; }
        }
        // 已經移除 App 的裝置:Expo 回 DeviceNotRegistered → 把 token 刪掉,下次不再發
        for (const tk of dead) await env.DB.prepare(`DELETE FROM push_tokens WHERE token=?1`).bind(tk).run();
        if (!only) await env.DB.prepare(`INSERT INTO push_log (ts, hash, payload, sent, failed, removed) VALUES (?1,?2,?3,?4,?5,?6)`)
          .bind(Date.now(), hash, hashSrc.slice(0, 4000), sent, failed, dead.length).run();
        const next = !only && rows.length === 4000 ? rows[rows.length - 1].token : null;
        return json({ ok: true, targeted: rows.length, sent, failed, removed: dead.length, next }, 200, h);
      }
      if (url.pathname === "/api/admin/subscribers") {
        const [list, count] = await Promise.all([
          env.DB.prepare(`SELECT id, ts, email, lang, source FROM subscribers ORDER BY id DESC LIMIT 2000`).all(),
          env.DB.prepare(`SELECT COUNT(*) n FROM subscribers`).first(),
        ]);
        return json({ count: count.n, list: list.results }, 200, h);
      }
      if (url.pathname === "/api/admin/users") {
        const [list, count] = await Promise.all([
          env.DB.prepare(`SELECT email, provider, datetime(updated_at/1000,'unixepoch') last FROM auth_users WHERE email!='' ORDER BY updated_at DESC LIMIT 2000`).all(),
          env.DB.prepare(`SELECT COUNT(*) n FROM auth_users WHERE email!=''`).first(),
        ]);
        return json({ count: count.n, list: list.results }, 200, h);
      }
      return json({ error: "not found" }, 404, h);
    }

    return json({ error: "not found" }, 404, h);
  },
};
