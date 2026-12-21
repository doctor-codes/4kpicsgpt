const encoder = new TextEncoder();
function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json; charset=utf-8", ...headers } });
}
function b64url(bytes) {
  let s = btoa(String.fromCharCode(...bytes));
  return s.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}
async function sign(value, secret) {
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64url(new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(value))));
}
async function makeSession(secret) {
  const payload = b64url(encoder.encode(JSON.stringify({ exp: Date.now() + 7 * 86400000, nonce: crypto.randomUUID() })));
  return payload + "." + await sign(payload, secret);
}
function cookie(value, maxAge = 604800) {
  return `shreyas_admin=${value}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=${maxAge}`;
}
async function isAdmin(request, env) {
  const match = (request.headers.get("Cookie") || "").match(/(?:^|;\s*)shreyas_admin=([^;]+)/);
  if (!match || !env.SESSION_SECRET) return false;
  const [payload, signature] = match[1].split(".");
  if (!payload || !signature) return false;
  try {
    if (await sign(payload, env.SESSION_SECRET) !== signature) return false;
    const normalized = payload.replace(/-/g, "+").replace(/_/g, "/");
    const raw = atob(normalized + "=".repeat((4 - normalized.length % 4) % 4));
    return JSON.parse(raw).exp > Date.now();
  } catch { return false; }
}
function unauthorized() { return json({ error: "Please sign in again." }, 401); }
function safeText(value, max = 500) { return String(value || "").trim().slice(0, max); }
function safeImageUrl(value) {
  try {
    const u = new URL(String(value || "").trim());
    if (u.protocol !== "https:") return null;
    if (u.username || u.password) return null;
    return u.href;
  } catch { return null; }
}
async function login(request, env) {
  try {
    const body = await request.json();
    if (!env.ADMIN_PASSWORD || !env.SESSION_SECRET) return json({ error: "Admin is not configured. Add ADMIN_PASSWORD and SESSION_SECRET as encrypted secrets." }, 503);
    const supplied = String(body.password || ""), expected = String(env.ADMIN_PASSWORD);
    const a = encoder.encode(supplied), b = encoder.encode(expected);
    let diff = a.length ^ b.length;
    for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a[i] || 0) ^ (b[i] || 0);
    if (diff !== 0) return json({ error: "Incorrect password." }, 401);
    return json({ ok: true }, 200, { "Set-Cookie": cookie(await makeSession(env.SESSION_SECRET)) });
  } catch { return json({ error: "Invalid request." }, 400); }
}
async function photos(request, env) {
  const url = new URL(request.url);
  if (request.method === "GET") {
    const admin = url.searchParams.get("admin") === "1";
    if (admin && !await isAdmin(request, env)) return unauthorized();
    try {
      const q = admin
        ? await env.DB.prepare("SELECT id,image_url,title,category,location,description,published,featured,created_at FROM photos ORDER BY created_at DESC").all()
        : await env.DB.prepare("SELECT id,image_url,title,category,location,description,published,featured,created_at FROM photos WHERE published=1 ORDER BY featured DESC, created_at DESC").all();
      return json((q.results || []).map(p => ({ ...p, published: !!p.published, featured: !!p.featured, url: p.image_url })),
        200, { "Cache-Control": admin ? "no-store" : "public, max-age=60" });
    } catch { return json({ error: "Photo database is not configured. Check the DB binding and schema." }, 500); }
  }
  if (request.method === "POST") {
    if (!await isAdmin(request, env)) return unauthorized();
    try {
      const b = await request.json(), imageUrl = safeImageUrl(b.image_url);
      if (!imageUrl) return json({ error: "Enter a valid HTTPS image URL." }, 400);
      const id = crypto.randomUUID();
      await env.DB.prepare("INSERT INTO photos (id,image_url,title,category,location,description,published,featured,created_at) VALUES (?,?,?,?,?,?,?,?,?)")
        .bind(id, imageUrl, safeText(b.title, 100) || "Untitled photograph", safeText(b.category, 40),
          safeText(b.location, 100), safeText(b.description, 500), b.published ? 1 : 0, b.featured ? 1 : 0, Date.now()).run();
      return json({ ok: true, id });
    } catch { return json({ error: "Could not save photograph. Check the DB binding and schema." }, 500); }
  }
  if (request.method === "PATCH") {
    if (!await isAdmin(request, env)) return unauthorized();
    try {
      const b = await request.json();
      if (!b.id) return json({ error: "Missing photo ID." }, 400);
      const old = await env.DB.prepare("SELECT image_url,title,category,location,description,published,featured FROM photos WHERE id=?").bind(String(b.id)).first();
      if (!old) return json({ error: "Photograph not found." }, 404);
      const imageUrl = b.image_url === undefined ? old.image_url : safeImageUrl(b.image_url);
      if (!imageUrl) return json({ error: "Enter a valid HTTPS image URL." }, 400);
      await env.DB.prepare("UPDATE photos SET image_url=?,title=?,category=?,location=?,description=?,published=?,featured=? WHERE id=?")
        .bind(imageUrl, b.title === undefined ? old.title : safeText(b.title,100),
          b.category === undefined ? old.category : safeText(b.category,40),
          b.location === undefined ? old.location : safeText(b.location,100),
          b.description === undefined ? old.description : safeText(b.description,500),
          b.published === undefined ? old.published : (b.published ? 1 : 0),
          b.featured === undefined ? old.featured : (b.featured ? 1 : 0), String(b.id)).run();
      return json({ ok: true });
    } catch { return json({ error: "Could not update photograph." }, 500); }
  }
  if (request.method === "DELETE") {
    if (!await isAdmin(request, env)) return unauthorized();
    try {
      const id = url.searchParams.get("id");
      if (!id) return json({ error: "Missing photo ID." }, 400);
      await env.DB.prepare("DELETE FROM photos WHERE id=?").bind(id).run();
      return json({ ok: true });
    } catch { return json({ error: "Could not delete photograph." }, 500); }
  }
  return json({ error: "Method not allowed." }, 405);
}
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/login" && request.method === "POST") return login(request, env);
    if (url.pathname === "/api/logout" && request.method === "POST") return json({ ok: true }, 200, { "Set-Cookie": cookie("", 0) });
    if (url.pathname === "/api/photos") return photos(request, env);
    return env.ASSETS.fetch(request);
  }
};
