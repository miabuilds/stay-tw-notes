// Pages Function：staytw.pages.dev/hq/* → Service Binding(HQ) → stayhq Worker（總部 API）。
// 為什麼：StayJP(GitHub Pages)的 KOL 成效頁要讀總部資料，但前端不寫死 *.workers.dev
// （子網域改名過一次全站登入掛掉；中國連不到 workers.dev）。stayhq 本身 CORS 全開。
export async function onRequest(context) {
  const { request, env } = context;
  if (!env.HQ) return new Response(JSON.stringify({ error: "hq_binding_missing" }), { status: 502, headers: { "content-type": "application/json", "access-control-allow-origin": "*" } });
  const url = new URL(request.url);
  const inner = new Request("https://stayhq.internal" + url.pathname.replace(/^\/hq/, "") + url.search, {
    method: request.method,
    headers: request.headers,
    body: (request.method === "GET" || request.method === "HEAD") ? undefined : request.body,
    redirect: "manual",
  });
  const resp = await env.HQ.fetch(inner);
  const headers = new Headers(resp.headers);
  headers.set("x-proxied-by", "pages-fn-hq");
  headers.set("cache-control", "no-store");
  return new Response(resp.body, { status: resp.status, statusText: resp.statusText, headers });
}
