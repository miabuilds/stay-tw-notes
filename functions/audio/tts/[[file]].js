// /audio/tts/<hash>.mp3 → R2 bucket (binding AUDIO) から配信。URL は従来と同じなので tts.js は無変更。
// R2 に無い / 未バインド → 従来どおり Pages の静的ファイル(ASSETS)へフォールバック（移行期間の保険）。
// 音檔名は md5/sha1 ハッシュ＝内容が変われば名前も変わる → 1 年 immutable キャッシュで OK。
export async function onRequest(context) {
  const { request, env, params } = context;
  const parts = Array.isArray(params.file) ? params.file : [params.file];
  const name = parts.join("/");
  if (!/^[A-Za-z0-9._-]+\.mp3$/.test(name)) return new Response("not found", { status: 404 });
  if (request.method !== "GET" && request.method !== "HEAD") return new Response("method", { status: 405 });

  const cache = caches.default;
  const cacheKey = new Request(new URL(request.url).toString(), { method: "GET" });
  const hit = await cache.match(cacheKey);
  if (hit) return withRange(request, hit);   // 快取命中也要照 Range 切,不然只有第一次請求會是 206

  let res = null;
  if (env.AUDIO) {
    try {
      const obj = await env.AUDIO.get(name);
      if (obj) {
        const h = new Headers();
        h.set("Content-Type", "audio/mpeg");
        h.set("Cache-Control", "public, max-age=31536000, immutable");
        h.set("Accept-Ranges", "bytes");
        h.set("Access-Control-Allow-Origin", "*");
        h.set("x-audio-source", "r2");
        if (obj.httpEtag) h.set("ETag", obj.httpEtag);
        res = new Response(obj.body, { status: 200, headers: h });
      }
    } catch (e) { /* R2 障害時は静的へ */ }
  }
  if (!res) {
    const fb = await env.ASSETS.fetch(request);
    // 無い mp3 は Pages の SPA フォールバック(index.html 200)になるので、audio 以外は 404 にする
    if (fb.status !== 200 || !(fb.headers.get("content-type") || "").startsWith("audio/")) return new Response("not found", { status: 404, headers: { "Cache-Control": "no-store" } });
    res = new Response(fb.body, fb);
    res.headers.set("x-audio-source", "assets");
    res.headers.set("x-audio-r2-bound", env.AUDIO ? "1" : "0");   // 診断用：R2 バインドが来ているか
    res.headers.set("Cache-Control", "public, max-age=31536000, immutable");
  }
  context.waitUntil(cache.put(cacheKey, res.clone()));
  return withRange(request, res);
}

// Safari／iOS 播音檔前會先送 Range: bytes=0-1，回整檔 200 有些裝置會播不出來 → 照 Range 切成 206
async function withRange(request, res) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get("Range") || "");
  if (!m || res.status !== 200) return res;
  const buf = await res.arrayBuffer();
  const size = buf.byteLength;
  let start = m[1] === "" ? Math.max(0, size - (+m[2] || 0)) : +m[1];
  let end = m[1] === "" || m[2] === "" ? size - 1 : Math.min(+m[2], size - 1);
  const h = new Headers(res.headers);
  if (start >= size || start > end) { h.set("Content-Range", `bytes */${size}`); return new Response(null, { status: 416, headers: h }); }
  h.set("Content-Range", `bytes ${start}-${end}/${size}`);
  h.set("Content-Length", String(end - start + 1));
  return new Response(request.method === "HEAD" ? null : buf.slice(start, end + 1), { status: 206, headers: h });
}
