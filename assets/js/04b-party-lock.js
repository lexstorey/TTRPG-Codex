/*
  04b-party-lock.js — v49.0, the party password is checked by the cloud.

  Each device signs in quietly (Supabase's anonymous sign-in: no name, no email), types
  the party password once, and the cloud remembers which campaigns it is in. It answers
  only about those. tools/sync/lock.sql is the cloud's half.

  - The rest of the app asks for a client here (PartyLock.client()): one, shared, signed in.
  - inside(slug)   this device has joined; kept on the device, so it opens with no wifi
  - enter(slug, password) → { ok, as: 'player' | 'dm', why, wait }. The DM's own password
    does both jobs, as it always has at the gate. The passwords are never kept anywhere.
  - list()         the campaigns, and which ones this device is in. Runs on each load; when
                   the cloud says this device is out (the party password changed), the gate
                   asks again. What was changed here stays on the device and is saved after.
  - "Keep me signed in" off: the sign-in lives in this tab only.
  - v50.0: Cloudflare's login can stand in front of the site (Alex: "the cloud their login is
    more safe than ours"). It asks for an email and a code; knock() hands that sign-in on through
    /door (functions/door.js) and the cloud lets this device in for three days, and again each
    day it is used. A campaign then has no password unless somebody puts one on it. outside()
    says this device has to sign in there first. tools/sync/door.sql is the cloud's half.
  - A full localStorage must not sign anyone out: the sign-in falls back to IndexedDB.

  Without a cloud (localhost), nothing here runs but enter(), which checks the way the app
  always did.
*/
const PartyLock = (() => {
  'use strict';
  const KEEP_KEY = 'shackles-keep-signed-in', IN_KEY = 'codex-lock-in', MIN = 8;
  const AGAIN = 'This device has to sign in again', DOOR = '/door', DAY = 86400000;
  const on = () => !!(DEFAULT_CLOUD_URL && DEFAULT_CLOUD_KEY);

  // --- where the sign-in is kept ------------------------------------------------------------
  const keep = () => { try { return localStorage.getItem(KEEP_KEY) !== '0'; } catch (e) { return true; } };
  const db = (mode, fn) => new Promise(done => {
    let r;
    try { r = indexedDB.open('codex-lock', 1); } catch (e) { return done(null); }
    r.onupgradeneeded = () => r.result.createObjectStore('kept');
    r.onerror = r.onblocked = () => done(null);
    r.onsuccess = () => {
      try {
        const tx = r.result.transaction('kept', mode), q = fn(tx.objectStore('kept'));
        tx.oncomplete = () => { r.result.close(); done(q && q.result !== undefined ? q.result : null); };
        tx.onerror = tx.onabort = () => { r.result.close(); done(null); };
      } catch (e) { done(null); }
    };
  });
  const read = (where, k) => { try { return where().getItem(k); } catch (e) { return null; } };
  const drop = (where, k) => { try { where().removeItem(k); } catch (e) { /* nothing there */ } };
  const tab = () => sessionStorage, device = () => localStorage;
  const store = {
    async getItem(k) { return read(tab, k) ?? read(device, k) ?? await db('readonly', s => s.get(k)); },
    async setItem(k, v) {
      if (!keep()) { try { sessionStorage.setItem(k, v); drop(device, k); await db('readwrite', s => s.delete(k)); return; } catch (e) { /* no tab storage: keep it */ } }
      drop(tab, k);
      try { localStorage.setItem(k, v); await db('readwrite', s => s.delete(k)); }
      catch (e) { drop(device, k); await db('readwrite', s => s.put(v, k)); }
    },
    async removeItem(k) { drop(tab, k); drop(device, k); await db('readwrite', s => s.delete(k)); }
  };

  let sb = null;
  function client() {
    if (sb || !on() || !window.supabase?.createClient) return sb;
    try {
      sb = window.supabase.createClient(DEFAULT_CLOUD_URL, DEFAULT_CLOUD_KEY, {
        auth: { storage: store, storageKey: 'codex-lock-session', persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
        global: { headers: { 'x-client-info': 'supabase-js/2.117.3; codex/49' } }
      });
    } catch (e) { console.warn('The cloud client could not start', e); sb = null; }
    return sb;
  }

  // --- which campaigns this device is in ---------------------------------------------------------
  let mine = {}, turn = 0;
  const ready = !on() ? Promise.resolve() : store.getItem(IN_KEY).then(v => { try { mine = { ...JSON.parse(v || '{}'), ...mine }; } catch (e) { /* starts empty */ } });
  const remember = () => store.setItem(IN_KEY, JSON.stringify(mine));
  const seat = (slug = Campaign.slug) => mine[slug] || null;
  async function inside(slug = Campaign.slug) { await ready; return !!mine[slug]; }

  async function rpc(name, args) {
    const c = client();
    if (!c) throw new Error('The cloud isn’t connected');
    const { data, error } = await c.rpc('codex_' + name, args);
    if (error) throw error;
    return data || {};
  }
  async function signIn(afresh) {
    const c = client();
    if (!c) throw new Error('The cloud isn’t connected');
    if (afresh) await c.auth.signOut({ scope: 'local' });
    const { data, error } = await c.auth.getSession();
    if (data?.session) return;
    if (error) throw error;
    const made = await c.auth.signInAnonymously();
    if (made.error) throw made.error;
  }

  // --- Cloudflare's login ---------------------------------------------------------------------------
  let door = false, until = 0, shutOut = '', knocking = null, tried = 0;
  // 'in' · 'out' (Cloudflare wants an email and a code first) · 'none' (it isn't in front of this
  // address) · 'offline'
  function knock() {
    if (knocking) return knocking;
    tried = Date.now();
    const ask = async () => {
      const { data } = await client().auth.getSession();
      const stop = new AbortController(), late = setTimeout(() => stop.abort(), 15000);
      try {
        const r = await fetch(DOOR, { method: 'POST', cache: 'no-store', redirect: 'manual', signal: stop.signal, headers: { Authorization: `Bearer ${data.session.access_token}`, 'X-Requested-With': 'XMLHttpRequest' } });
        if (r.type === 'opaqueredirect' || r.status === 401 || r.status === 403) return { why: 'signin' };
        return /json/.test(r.headers.get('content-type') || '') ? await r.json() : { why: 'nodoor' };
      } finally { clearTimeout(late); }
    };
    knocking = (async () => {
      try {
        await signIn();
        let r = await ask();
        if (!r.ok && r.why === 'session') { await signIn(true); r = await ask(); }
        if (r.ok) { until = Date.parse(r.until) || 0; shutOut = ''; return 'in'; }
        return { signin: 'out', nodoor: 'none' }[r.why] || 'offline';
      } catch (e) { return 'offline'; }
    })();
    knocking.then(() => { knocking = null; });
    return knocking;
  }
  // Used every day, it never runs out: with less than two days left, ask for three more.
  function keepIn() {
    if (!(door || location.protocol === 'https:') || until - Date.now() > 2 * DAY || Date.now() - tried < 600000) return;
    knock();
  }
  const outside = () => shutOut;
  // The page goes away to sign in, and what the cloud last had goes with it: without that, a number
  // changed on this device while it was out loses to the cloud's when the two are joined.
  const BASE_KEY = 'codex-door-base';
  function toLogin() {
    try { if (Store._syncBase && state?.meta?.localAhead) sessionStorage.setItem(BASE_KEY, JSON.stringify({ slug: Campaign.slug, base: Store._syncBase })); } catch (e) { /* no room: entries are still kept */ }
    location.assign(DOOR);
  }
  const load = Store.load;
  Store.load = function(...args) {
    const out = load.apply(this, args);
    try {
      const kept = JSON.parse(sessionStorage.getItem(BASE_KEY) || 'null');
      sessionStorage.removeItem(BASE_KEY);
      if (kept && kept.slug === Campaign.slug && state.meta?.localAhead && !Store._syncBase) Store._syncBase = kept.base;
    } catch (e) { /* as if it weren't there */ }
    return out;
  };

  // --- the password ---------------------------------------------------------------------------------
  const heard = [];
  async function enter(slug, password) {
    if (!on()) return enterHere(password);
    await ready;
    try {
      await signIn();
      let r;
      try { r = await rpc('join', { p_campaign: slug, p_password: password }); }
      catch (e) { if (!['23503', '42501', 'PGRST301', 'PGRST303', '403'].includes(String(e?.code))) throw e; r = { why: 'session' }; }
      // The cloud has tidied this device's old sign-in away: make another, once.
      if (!r.ok && r.why === 'session') { await signIn(true); r = await rpc('join', { p_campaign: slug, p_password: password }); }
      // Pasted out of a chat with a space on the end.
      if (r.why === 'wrong' && password.trim() && password.trim() !== password) {
        password = password.trim();
        r = await rpc('join', { p_campaign: slug, p_password: password });
      }
      if (!r.ok) return r;
      turn++;
      mine[slug] = { ...mine[slug], role: r.role, dmLocked: !!r.dmLocked };
      await remember();
      for (const fn of heard) { try { await fn(slug, password, r); } catch (e) { console.warn(e); } }
      return r;
    } catch (e) {
      console.warn('The password could not be checked', e);
      return { ok: false, why: e?.code === 'anonymous_provider_disabled' ? 'closed' : 'offline' };
    }
  }
  // No cloud (localhost): the password's fingerprint is on the device, as before v49.
  async function enterHere(password) {
    const dm = App.dmRosterEntry?.();
    const as = dm && App.dmHasPassword?.(dm) && password === dm.dmPassword ? 'dm'
      : await App.sha256(password || '') === Campaign.accessHash() ? 'player' : '';
    if (!as) return { ok: false, why: 'wrong' };
    for (const fn of heard) { try { await fn(Campaign.slug, password, { as }); } catch (e) { console.warn(e); } }
    return { ok: true, as };
  }
  const why = r => ({
    wrong: 'That’s not the right password.',
    wait: `Too many wrong tries from here. Try again in ${r?.wait || 15} minute${r?.wait === 1 ? '' : 's'}.`,
    gone: 'This campaign isn’t there any more.',
    closed: 'The cloud isn’t letting new devices in at the moment. Tell Alex.',
    offline: 'The cloud couldn’t be reached. Check the connection and try again.',
    outside: 'This device isn’t allowed to do that. Open the campaign with its password first.',
    short: `Use at least ${MIN} characters.`,
    same: 'The party’s password and the DM’s have to be different.',
    name: 'Give the campaign a name.',
    slug: 'That short name won’t work. Use letters, numbers and hyphens.',
    full: 'There are too many campaigns already.',
    door: 'This device has to sign in again first. Close Codex+ and open it.'
  }[r?.why] || 'That didn’t work. Try again.');

  async function leave(slug = Campaign.slug) {
    if (!on()) return;
    await ready;
    turn++;
    delete mine[slug];
    await remember();
    try { await rpc('leave', { p_campaign: slug }); } catch (e) { /* offline: this device has forgotten it anyway */ }
  }

  // --- the list, and being asked again ---------------------------------------------------------------
  // null when the cloud can't be reached: nobody is signed out for a bad connection.
  async function list() {
    if (!client()) return null;
    await ready;
    const at = turn;
    let rows;
    try {
      const { error } = await client().auth.getSession();
      if (error) return null;
      rows = await rpc('campaigns');
      // Nothing at all: Cloudflare's login is in front, and this device hasn't been let in yet.
      if (Array.isArray(rows) && !rows.length) {
        const k = await knock();
        if (k === 'offline') return null;
        if (k === 'in') rows = await rpc('campaigns');
        shutOut = rows.length ? '' : k === 'none' ? 'none' : 'out';
      } else shutOut = '';
    } catch (e) { return null; }
    if (!Array.isArray(rows)) return null;
    if (shutOut) {
      mine = {};
      await remember();
      askAgain();
      return rows;
    }
    door = rows[0].door === true;
    until = Date.parse(rows[0].until) || 0;
    setTimeout(keepIn, 4000);
    Campaign.cacheRegistry(rows.map(r => ({ slug: r.slug, name: r.name, createdAt: r.createdAt || '' })));
    if (at !== turn) return rows;                                 // joined or left meanwhile: that is newer
    const was = JSON.stringify(mine), here = !!mine[Campaign.slug];
    rows.forEach(r => { if (r.role) mine[r.slug] = { role: r.role, dmLocked: !!r.dmLocked, locked: r.locked !== false }; else delete mine[r.slug]; });
    if (JSON.stringify(mine) !== was) await remember();
    if (here && !mine[Campaign.slug]) askAgain();
    return rows;
  }
  function askAgain() {
    if (!App._running || document.getElementById('accessGate')?.classList.contains('active')) return;
    if (document.getElementById('modalBackdrop')?.classList.contains('active')) Modal.close();
    App.openAccessGate(shutOut ? '' : 'The password has changed, or this device was signed out. Type it again; anything you changed here is kept.');
  }

  // Reads that come back empty ask why before anyone believes them.
  ['fetchCloudRow', 'fetchCloudStamp'].forEach(name => {
    const inner = Store[name];
    Store[name] = async function(...args) {
      if (!on()) return inner.apply(this, args);
      if (!(await inside())) throw new Error(AGAIN);
      let out, failed = null;
      const read = async () => { failed = null; try { out = await inner.apply(this, args); } catch (e) { failed = e; } };
      await read();
      if (out) { keepIn(); return out; }
      const was = until;
      await list();
      if (!mine[Campaign.slug]) throw new Error(AGAIN);
      if (until !== was) await read();                            // let in again just now
      if (failed) throw failed;
      return out;
    };
  });
  const save = Store._saveCloudNow;
  Store._saveCloudNow = async function(...args) {
    if (door && until && until < Date.now()) await knock();
    if (!on() || !cloudReady || await inside()) return save.apply(this, args);
    Store.markLocalAhead();
    Store.saveLocal();
    askAgain();
    return false;
  };

  // --- running a campaign -------------------------------------------------------------------------------
  const ask = async (name, args) => {
    try { return await rpc(name, args); }
    catch (e) { console.warn(name, e); return { ok: false, why: ['42501', '403'].includes(String(e?.code)) ? 'outside' : 'offline' }; }
  };
  async function create({ slug, name, password, dmPassword = '' }) {
    const r = await ask('create', { p_slug: slug, p_name: name, p_password: password, p_dm_password: dmPassword });
    if (r.ok) { turn++; mine[r.slug] = { role: 'dm', dmLocked: !!dmPassword, locked: !door || !!password }; await remember(); await list(); }
    return r;
  }
  async function rename(slug, name) { const r = await ask('rename', { p_campaign: slug, p_name: name }); if (r.ok) await list(); return r; }
  // next '' takes the campaign's lock off (only with Cloudflare's login in front).
  async function setPartyPassword(slug, now, next) {
    const r = await ask('party_password', { p_campaign: slug, p_now: now, p_new: next });
    if (r.ok && mine[slug]) { mine[slug].locked = !!next; await remember(); }
    return r;
  }
  async function setDmPassword(slug, next) {
    const r = await ask('dm_password', { p_campaign: slug, p_new: next });
    if (r.ok) { turn++; mine[slug] = { ...mine[slug], role: 'dm', dmLocked: !!r.dmLocked }; await remember(); }
    return r;
  }
  // Out of everything on this device. Behind Cloudflare's login that is where the sign-in is.
  async function signOut(slug = Campaign.slug) {
    await leave(slug);
    if (!door) return false;
    mine = {};
    await remember();
    try { await client().auth.signOut({ scope: 'local' }); } catch (e) { /* it has forgotten it anyway */ }
    location.assign('/cdn-cgi/access/logout?returnTo=' + encodeURIComponent(location.origin + '/'));
    return true;
  }
  async function setKeep(yes) {
    const c = client(), held = c ? await store.getItem('codex-lock-session') : null;
    try { localStorage.setItem(KEEP_KEY, yes ? '1' : '0'); } catch (e) { /* optional */ }
    if (held) { await store.setItem('codex-lock-session', held); await remember(); }
  }

  return {
    on, client, ready, inside, seat, enter, leave, signOut, list, why, outside, toLogin, door: () => door, locked: (slug = Campaign.slug) => mine[slug]?.locked !== false,
    askKey: slug => ask('ask_key', { p_campaign: slug }),
    create, rename, setPartyPassword, setDmPassword, setKeep, keep, MIN,
    remove: (slug, by) => ask('delete', { p_campaign: slug, p_by: by }), deleted: () => rpc('deleted'),
    restore: slug => ask('restore', { p_campaign: slug }), purge: slug => ask('purge', { p_campaign: slug }),
    backupKey: slug => ask('backup_key', { p_campaign: slug }),
    // Live updates carry the sign-in too, before anything subscribes.
    prepare: async () => { try { await client()?.realtime?.setAuth?.(); } catch (e) { /* the 30-second check covers it */ } },
    onEnter: fn => heard.push(fn)
  };
})();
