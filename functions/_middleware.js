// Password gate: set SITE_PASSWORD in Pages environment variables to enable.
// If SITE_PASSWORD is unset the site stays open (setup window only).
const COOKIE = "site_auth";
const LOGIN_PATH = "/__login";

async function tokenFor(password) {
  const data = new TextEncoder().encode("jasna-ltx:" + password);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function loginPage(error) {
  return new Response(
    `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>需要密码</title>
<style>body{font-family:system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;margin:0;background:#111;color:#eee}
form{display:grid;gap:12px;width:min(320px,86vw)}input,button{height:44px;border-radius:10px;border:1px solid #444;padding:0 14px;font-size:16px}
input{background:#1c1c1c;color:#eee}button{background:#eee;color:#111;border:0;cursor:pointer}
p{color:#f88;margin:0;font-size:14px}</style></head><body>
<form method="post" action="${LOGIN_PATH}">
<h2 style="margin:0">Jasna-LTX</h2>
${error ? "<p>密码不对，再试一次</p>" : ""}
<input type="password" name="password" placeholder="访问密码" autocomplete="current-password" autofocus required>
<button type="submit">进入</button></form></body></html>`,
    { status: error ? 401 : 200, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } }
  );
}

export async function onRequest(context) {
  const { request, env, next } = context;
  const password = env.SITE_PASSWORD;
  if (!password) return next();

  const url = new URL(request.url);
  const expected = await tokenFor(password);

  if (url.pathname === LOGIN_PATH && request.method === "POST") {
    const form = await request.formData();
    if (form.get("password") === password) {
      return new Response(null, {
        status: 302,
        headers: {
          location: "/",
          "set-cookie": `${COOKIE}=${expected}; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=${60 * 60 * 24 * 400}`,
        },
      });
    }
    return loginPage(true);
  }

  const cookie = request.headers.get("cookie") || "";
  const authed = cookie.split(";").some((c) => c.trim() === `${COOKIE}=${expected}`);
  if (authed) {
    const res = await next();
    const ct = res.headers.get("content-type") || "";
    if (ct.includes("text/html")) {
      return new HTMLRewriter()
        .on("body", { element(el) { el.append('<script src="/js/frames.js" defer></script>', { html: true }); } })
        .transform(res);
    }
    return res;
  }

  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/data/")) {
    return new Response("unauthorized", { status: 401, headers: { "cache-control": "no-store" } });
  }
  return loginPage(false);
}
