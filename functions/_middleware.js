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


async function mergedMovies(context) {
  const { request, env } = context;
  if (env.LTX_KV) {
    const cached = await env.LTX_KV.get("merged-movies-v3");
    if (cached) return new Response(cached, { headers: { "content-type": "application/json; charset=utf-8", "cache-control": "public, max-age=1800" } });
  }
  const origin = new URL(request.url).origin;
  const get = async (path) => {
    const r = await env.ASSETS.fetch(new Request(origin + path));
    return r.ok ? r.json() : null;
  };
  const base = await get("/data/movies.json");
  if (!base) return null;
  const seen = new Set(base.items.map((i) => i.code));
  const parts = await Promise.all([1,2,3,4,5,6].map((n) => get(`/data/backfill-${n}.json`)));
  for (const part of parts) {
    if (!part) continue;
    for (const it of part.items) {
      if (!seen.has(it.code)) { seen.add(it.code); base.items.push(it); }
    }
  }
  const linkParts = await Promise.all([1,2,3,4].map((n) => get(`/data/links-${n}.json`)));
  const linkMap = Object.assign({}, ...linkParts.filter(Boolean));
  for (const it of base.items) {
    if (!it.link && !(it.links && it.links.length) && linkMap[it.code]) {
      it.link = linkMap[it.code];
      it.links = [linkMap[it.code]];
      it.linkType = linkMap[it.code].startsWith("ed2k://") ? "ed2k" : "magnet";
      it.linkPending = false;
      it.pending = false;
    }
  }
  base.items.sort((a, b) => (b.added_at || 0) - (a.added_at || 0));
  const counts = new Map();
  for (const i of base.items) for (const a of i.actors || []) counts.set(a, (counts.get(a) || 0) + 1);
  base.actors = [...counts.entries()].sort((x, y) => y[1] - x[1]).map((e) => e[0]);
  for (const it of base.items) {
    if (it.link && !it.links) it.links = [it.link];
    if (!it.links) it.links = [];
    if (!it.pending_links) it.pending_links = [];
    delete it.url; delete it.rawScore;
    if (!it.pending) delete it.pending;
    if (!it.linkPending) delete it.linkPending;
    if (!it.missing) delete it.missing;
    if (!it.waiting) delete it.waiting;
    if (it.series && !it.series.length) delete it.series;
    if (it.lists && !it.lists.length) delete it.lists;
    if (it.comments && !it.comments.length) delete it.comments;
    if (it.people && !it.people.length) delete it.people;
    if (it.likers && !it.likers.length) delete it.likers;
  }
  const body = JSON.stringify(base);
  if (env.LTX_KV) context.waitUntil(env.LTX_KV.put("merged-movies-v3", body, { expirationTtl: 1800 }));
  return new Response(body, { headers: { "content-type": "application/json; charset=utf-8", "cache-control": "public, max-age=1800" } });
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
    if (url.pathname === "/data/movies.json") {
      try {
        const merged = await mergedMovies(context);
        if (merged) return merged;
      } catch (e) {
        return new Response("merge error: " + String(e && e.message || e), { status: 500 });
      }
    }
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
