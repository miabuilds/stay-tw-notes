// Pages Function：<站>/pay/* → Service Binding(PAY) → staypay Worker（共用綠界結帳）。
// 為什麼：前端不寫死 *.workers.dev（子網域改名過一次全站登入掛掉；中國連不到 workers.dev）。
// 網頁 webpay.js 打 /pay/api/plans、/pay/api/create、/pay/api/status，這裡去掉 /pay 前綴轉給 staypay。
export async function onRequest(context) {
  const { request, env } = context;
  if (!env.PAY) return new Response(JSON.stringify({ error: "pay_binding_missing" }), { status: 502, headers: { "content-type": "application/json" } });
  const url = new URL(request.url);
  const inner = new Request("https://staypay.internal" + url.pathname.replace(/^\/pay/, "") + url.search, {
    method: request.method,
    headers: request.headers,
    body: (request.method === "GET" || request.method === "HEAD") ? undefined : request.body,
    redirect: "manual",
  });
  const resp = await env.PAY.fetch(inner);
  const headers = new Headers(resp.headers);
  headers.set("x-proxied-by", "pages-fn-pay");
  headers.set("cache-control", "no-store");
  return new Response(resp.body, { status: resp.status, statusText: resp.statusText, headers });
}
