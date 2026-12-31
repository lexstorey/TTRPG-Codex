// tools/sync/door.ts — v50.0: the cloud function "door" (Supabase Edge Functions, no libraries).
//
// functions/door.js sends two things here: the device's own quiet sign-in (Supabase's token) and the signed
// note Cloudflare Access puts on a request from somebody it has signed in. This checks the note's signature
// with Cloudflare's published keys, that it was made by our team for our site and hasn't run out, and that it
// is a person's; then it lets that device in (codex_let_in, tools/sync/door.sql). It keeps nothing.
//
// TEAM (the name before .cloudflareaccess.com) and TAGS (the site's Application Audience tag, then the
// previews') aren't secret: the login page's own address shows both. If either Access application is made
// again its tag changes: put the new one here and deploy, or set ACCESS_AUD on the function.
// It is deployed without Supabase's own token check, because it does that itself.
const TEAM = "codex-plus";
const TAGS = "0d6ab2955b1ed4db40cb70067777e05f574110dc3efbbb381e9a03eb2c58c682,c72ce9e5808a990eb8c9124cb683479fc3f3f9bd68b01e5e500af6d15185a4b8";
const env = (k: string) => Deno.env.get(k) || "";
const say = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
const no = (why: string) => say({ ok: false, why });
const bytes = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const part = (s: string) => JSON.parse(new TextDecoder().decode(bytes(s)));

// Cloudflare changes its keys every six weeks or so. They are asked for again when one we don't know turns
// up, once a minute at most.
let keys: Record<string, CryptoKey> = {}, asked = 0;
async function keyFor(team: string, kid: string) {
  if (Object.hasOwn(keys, kid)) return keys[kid];
  if (Date.now() - asked < 60_000) throw new Error("a key that wasn't there a moment ago");
  const r = await fetch(`${team}/cdn-cgi/access/certs`, { signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`Cloudflare's keys: ${r.status}`);
  const got: Record<string, CryptoKey> = {};
  for (const k of (await r.json()).keys || []) {
    if (k.kty === "RSA") got[k.kid] = await crypto.subtle.importKey("jwk", { kty: "RSA", n: k.n, e: k.e }, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  }
  keys = got;
  asked = Date.now();
  return Object.hasOwn(keys, kid) ? keys[kid] : null;
}

// Who the note says it is and when it runs out, or null.
async function read(note: string): Promise<{ person: string; until: number } | null> {
  const name = env("ACCESS_TEAM") || TEAM, auds = (env("ACCESS_AUD") || TAGS).split(",").map((x) => x.trim()).filter(Boolean);
  if (!/^[a-z0-9-]+$/.test(name) || !auds.length) throw new Error("ACCESS_TEAM and ACCESS_AUD are not set");
  const team = `https://${name}.cloudflareaccess.com`, [h, p, s, more] = note.split(".");
  if (!h || !p || !s || more !== undefined || note.length > 8000) return null;
  let head, claims, sig;
  try { head = part(h); claims = part(p); sig = bytes(s); } catch { return null; }
  if (head?.alg !== "RS256" || typeof head.kid !== "string") return null;
  const key = await keyFor(env("ACCESS_KEYS") || team, head.kid);
  if (!key || !(await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, sig, new TextEncoder().encode(`${h}.${p}`)))) return null;
  const now = Date.now() / 1000, aud = [claims.aud].flat();
  if (claims.iss !== team || !aud.some((a) => auds.includes(a)) || claims.type !== "app") return null;
  if (!(claims.exp > now) || !((claims.nbf ?? claims.iat ?? 0) <= now + 60)) return null;
  if (typeof claims.sub !== "string" || !claims.sub || !claims.email) return null;      // a person, not a machine's token
  return { person: claims.sub, until: claims.exp };
}

export async function handler(req: Request): Promise<Response> {
  if (req.method !== "POST") return say({ ok: false, why: "method" }, 405);
  const device = req.headers.get("authorization") || "", note = req.headers.get("x-codex-note") || "";
  if (!device || !note) return no("signin");
  try {
    const who = await read(note);
    if (!who) return no("signin");
    const url = env("SUPABASE_URL"), secret = env("SUPABASE_SERVICE_ROLE_KEY"), signal = AbortSignal.timeout(8000);
    const u = await fetch(`${url}/auth/v1/user`, { headers: { apikey: secret, authorization: device }, signal });
    if (!u.ok) { await u.body?.cancel(); return no(u.status < 500 ? "session" : "offline"); }
    const id = (await u.json()).id;
    const r = await fetch(`${url}/rest/v1/rpc/codex_let_in`, {
      method: "POST", signal, headers: { apikey: secret, authorization: `Bearer ${secret}`, "content-type": "application/json" },
      body: JSON.stringify({ p_user: id, p_person: who.person, p_until: new Date(who.until * 1000).toISOString() }),
    });
    if (!r.ok) throw new Error(`codex_let_in: ${r.status} ${await r.text()}`);
    return say(await r.json());
  } catch (e) {
    console.error(e);
    return no("offline");
  }
}
if (import.meta.main) Deno.serve(handler);
