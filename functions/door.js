/*
  functions/door.js — v50.0, /door: Cloudflare's sign-in, handed on to the cloud.

  Cloudflare Access stands in front of the whole site, and puts a signed note (a JWT) on every request it
  lets through. Only the site's server side can read it, which is what this small Pages Function is for:
    POST  the app asks for this device to be let in. Its own quiet sign-in and Cloudflare's note go to the
          cloud, which checks both (tools/sync/door.ts) and answers {ok, until} or {ok: false, why}.
          The page never sees the note.
    GET   somebody's sign-in has run out: Cloudflare asks for their email on the way here, and this sends
          them on to the app.
  Without Access in front there is no note, and it says so ('nodoor'). Nothing else on the site runs code,
  so everything else is served as before.
*/
const CLOUD = 'https://zoaoavxefcuwrmvlipyc.supabase.co/functions/v1/door';
const say = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

export async function onRequest({ request, env }) {
  if (request.method === 'GET' || request.method === 'HEAD') return new Response(null, { status: 302, headers: { location: '/', 'cache-control': 'no-store' } });
  if (request.method !== 'POST') return say({ ok: false, why: 'method' }, 405);
  const note = request.headers.get('cf-access-jwt-assertion'), device = request.headers.get('authorization') || '';
  if (!note) return say({ ok: false, why: 'nodoor' });
  if (!/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/.test(device)) return say({ ok: false, why: 'session' });
  try {
    const r = await fetch((env && env.DOOR_CLOUD) || CLOUD, { method: 'POST', headers: { authorization: device, 'x-codex-note': note }, signal: AbortSignal.timeout(12000) });
    const b = await r.json();
    return say({ ok: b.ok === true, why: String(b.why || ''), until: b.until || null });
  } catch (e) {
    return say({ ok: false, why: 'offline' });
  }
}
