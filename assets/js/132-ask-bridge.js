/*
  132-ask-bridge.js — v47.0, the Ask box, phase 2: Codex+ finds the bridge.

  design/structure/AI-ASSISTANT.md. The bridge is CodexBridge.exe on a PC at the
  table (bridge/ in this repo), behind a Tailscale Funnel HTTPS address. This file
  only knows where it is and whether it answers; nothing asks it anything yet
  (the Ask box is phase 4).

  - Address and secret live in localStorage on this device ('codex-ask-bridge'),
    never in campaign state and never in the cloud.
  - Nothing is sent anywhere until an address is saved.
  - health(): GET <address>/health with the secret, 3 s limit; re-checked on load,
    when the tab comes back, and every 5 minutes while an address is set.
  - status(): unset · checking · ready · busy · nomodel · noollama · secret · off
  - ask(payload): POST <address>/ask, 65 s limit (the bridge's own is 60 s).
  - keeps(), note(body): v48.24, bridge 3.0 keeps a log of questions when /health says log: true;
    POST <address>/note tells it what the person saw and changed (136 writes it).
  - Settings › This device › Ask box (115 calls AskBridge.section()).

  v47.0.1 — shared with the party. "Share with the party" puts the address and
  secret in the campaign (state.campaign.askBridge) **encrypted** with a key made
  from the party password (PBKDF2-SHA256, 250,000 rounds, salt "codex-ask:<slug>",
  AES-GCM). The campaign row is readable with the site's public key, so it must
  never hold them in plain text. A device learns the key when someone types the
  party password at the gate (submitAccess is wrapped) or in the Ask box section,
  and keeps it in localStorage (Campaign.localKey('codex-ask-key')). Changing the
  party password from a device that can read the shared copy shares it again under
  the new one. Only as strong as the party password, which is the campaign's own
  lock anyway. A device's own settings win over the party's.

  v48.8 — a phone that was already signed in when it was shared has no key, so nothing
  showed there. shared() is then 'locked' (or 'stale'), and 134 offers the box anyway,
  with one step in it: the party password, once (unlockWith). Listeners hear about a
  change of shared(). A restored backup never brings, or loses, the party's copy.

  v50.0 — with a cloud, the shared copy (v: 2) is locked with the campaign's own key, which the cloud gives
  only to a device that is in (PartyLock.askKey, codex_ask_key). Nobody types a password for it. A v: 1 copy
  still opens with the party password, and whoever shared it seals it again (sealAgain).
*/
window.AskBridge = (() => {
  'use strict';
  const KEY = 'codex-ask-bridge';
  const HEALTH_MS = 3000, ASK_MS = 65000, EVERY_MS = 5 * 60 * 1000;
  let status = 'unset', model = '', checking = null, timer = null;
  const listeners = [];

  const readLocal = () => {
    try {
      const v = JSON.parse(localStorage.getItem(KEY) || '{}');
      return { url: String(v.url || ''), secret: String(v.secret || '') };
    } catch (e) { return { url: '', secret: '' }; }
  };
  // The party's copy, decrypted into memory only.
  let shared = null, sharedState = 'none', sharedFor = '';
  const read = () => { const own = readLocal(); return own.url ? own : (shared || { url: '', secret: '' }); };
  const source = () => readLocal().url ? 'device' : shared ? 'party' : '';
  const configured = () => !!read().url;

  // --- the party's encrypted copy -------------------------------------------------------
  const enc = t => new TextEncoder().encode(t);
  const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
  const unb64 = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));
  const keyName = () => Campaign.localKey('codex-ask-key');
  const blob = () => (typeof state !== 'undefined' && state && state.campaign && state.campaign.askBridge) || null;

  async function deriveKey(password) {
    const base = await crypto.subtle.importKey('raw', enc(password), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: enc('codex-ask:' + Campaign.slug), iterations: 250000, hash: 'SHA-256' },
      base, { name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
  }
  async function rememberPassword(password) {
    const key = await deriveKey(password);
    try { localStorage.setItem(keyName(), b64(await crypto.subtle.exportKey('raw', key))); } catch (e) { /* this device can't keep it */ }
    return key;
  }
  async function deviceKey() {
    let raw = null;
    try { raw = localStorage.getItem(keyName()); } catch (e) { raw = null; }
    if (!raw) return null;
    try { return await crypto.subtle.importKey('raw', unb64(raw), 'AES-GCM', false, ['encrypt', 'decrypt']); } catch (e) { return null; }
  }
  // v50.0: with a cloud, the key is the campaign's own, kept there and given only to a device that is
  // in it, so nobody types anything (v: 2). Copies sealed under the party password (v: 1) still open
  // on devices that know it, until whoever shared the box opens the app and seals it again.
  const cloudKeyName = () => Campaign.localKey('codex-ask-cloud-key');
  async function cloudKey(afresh) {
    let raw = afresh ? '' : localStorageGet(cloudKeyName());
    if (!raw) {
      if (!PartyLock.on() || !(await PartyLock.inside())) return null;
      const r = await PartyLock.askKey(Campaign.slug);
      if (!r.ok || !r.key) return null;
      raw = r.key;
      try { localStorage.setItem(cloudKeyName(), raw); } catch (e) { /* asked for each visit */ }
    }
    try { return await crypto.subtle.importKey('raw', unb64(raw), 'AES-GCM', false, ['encrypt', 'decrypt']); } catch (e) { return null; }
  }
  async function openShared(b) {
    for (const afresh of [false, true]) {
      const key = await cloudKey(afresh);
      if (key) { try { return await unseal(b, key); } catch (e) { /* an old key: ask for it again */ } }
    }
    return null;
  }
  async function seal(cfg, key, v = 1) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc(JSON.stringify({ url: cfg.url, secret: cfg.secret })));
    return { v, iv: b64(iv), ct: b64(ct) };
  }
  async function unseal(b, key) {
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(b.iv) }, key, unb64(b.ct));
    const v = JSON.parse(new TextDecoder().decode(pt));
    return { url: String(v.url || ''), secret: String(v.secret || '') };
  }
  // Re-read the party's copy when the campaign's changes (cheap: keyed on the ciphertext).
  let reading = 0, missed = 0;
  async function refreshShared(force) {
    const b = blob();
    const id = b && b.ct ? b.ct + '|' + (localStorageGet(keyName()) || '') : '';
    if (!force && id === sharedFor && !(missed && Date.now() - missed > 60000)) return;
    sharedFor = id;
    missed = 0;
    const turn = ++reading;
    const got = b && b.v === 2 ? await openShared(b) : null;
    if (turn !== reading) return;
    const before = JSON.stringify(read()), was = sharedState;
    if (!b || !b.ct) { shared = null; sharedState = 'none'; }
    else if (b.v === 2) { shared = got; sharedState = got ? 'ok' : 'none'; if (!got) missed = Date.now(); }
    else {
      const key = await deviceKey();
      if (!key) { shared = null; sharedState = 'locked'; }
      else {
        try { shared = await unseal(b, key); sharedState = 'ok'; } catch (e) { shared = null; sharedState = 'stale'; }
      }
    }
    if (JSON.stringify(read()) !== before) { status = configured() ? 'checking' : 'unset'; model = ''; schedule(); if (configured()) health(); }
    if (sharedState !== was || JSON.stringify(read()) !== before) tell();
    repaintSection();
    if (b && b.v !== 2) sealAgain(b);
  }
  // Whoever shared it before v50.0 seals it again with the cloud's key, once, so nobody is asked.
  let resealed = false;
  async function sealAgain(b) {
    if (resealed || !b.ct || !PartyLock.on() || !b.by || b.by !== state.settings.playerName || !App._running) return;
    const own = readLocal(), cfg = shared || (own.url ? own : null);
    if (!cfg) return;
    resealed = true;
    const key = await cloudKey(), now = blob();
    if (!key || !now || now.ct !== b.ct) return;
    state.campaign.askBridge = { ...(await seal(cfg, key, 2)), by: b.by, at: new Date().toISOString() };
    await Actions.commit('The Ask box no longer needs the party password');
    refreshShared(true);
  }
  function localStorageGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  const sharedByName = () => { const b = blob(); return b && b.by ? String(App.displayName ? App.displayName(b.by) : b.by) : 'Someone'; };
  const sharedBy = () => Utils.esc(sharedByName());
  const canStop = () => { const b = blob(); return !!(App.isDM && App.isDM()) || (typeof devMode !== 'undefined' && devMode) || (b && b.by && b.by === state.settings.playerName); };
  const onDevice = () => typeof SettingsPages !== 'undefined' && SettingsPages.current() === 'device' && typeof activeScreen !== 'undefined' && activeScreen === 'more';
  function repaintSection() { if (onDevice() && document.getElementById('askStatus') && typeof Render !== 'undefined' && Render.more) Render.more(); }

  // The site is HTTPS, so browsers refuse a plain http:// bridge; localhost is the exception.
  function cleanUrl(raw) {
    let url = String(raw || '').trim().replace(/\/+$/, '');
    if (!url) return '';
    if (!/^[a-z]+:\/\//i.test(url)) url = 'https://' + url;
    let u;
    try { u = new URL(url); } catch (e) { return null; }
    const local = ['localhost', '127.0.0.1'].includes(u.hostname);
    if (u.protocol !== 'https:' && !(local && u.protocol === 'http:')) return null;
    return u.origin + u.pathname.replace(/\/+$/, '');
  }

  // v47.2: who the bridge is answering (first name, from /health or a refused /ask) and how
  // long an answer usually takes today (bridge 2.2+; null before).
  let asking = '';
  let usual = null;
  let room = 0;   // v48.10: characters it can read at once (bridge 2.8+; 0 before)
  let keeps = false;   // v48.24: the PC keeps a log of questions (bridge 3.0+, and it can be switched off)
  let shown = '';
  const tell = () => listeners.forEach(fn => { try { fn(status); } catch (e) { /* a listener never breaks the check */ } });
  function set(next, nextModel) {
    const key = `${asking}|${usual}|${keeps}`;
    const changed = next !== status || (nextModel ?? model) !== model || key !== shown;
    shown = key;
    status = next;
    if (nextModel !== undefined) model = nextModel;
    if (changed) tell();
    paintStatus();
  }

  function timeout(ms) {
    if (typeof AbortSignal !== 'undefined' && AbortSignal.timeout) return AbortSignal.timeout(ms);
    const c = new AbortController();
    setTimeout(() => c.abort(), ms);
    return c.signal;
  }

  async function health() {
    const { url, secret } = read();
    if (!url) { set('unset', ''); return status; }
    if (checking) return checking;
    if (status === 'unset') set('checking');
    checking = (async () => {
      try {
        const r = await fetch(url + '/health', { headers: { Authorization: 'Bearer ' + secret }, cache: 'no-store', signal: timeout(HEALTH_MS) });
        if (r.status === 401) return set('secret', '');
        if (!r.ok) return set('off', '');
        const b = await r.json();
        const m = String(b.model || '');
        asking = b.busy ? String(b.asking || '').slice(0, 40) : '';
        usual = Number.isFinite(b.usual) && b.usual > 0 ? Math.round(b.usual) : null;
        room = Number.isFinite(b.room) && b.room > 0 ? Math.round(b.room) : 0;
        keeps = b.log === true;
        bringKey(b.backup_keys);
        if (b.ok) return set('ready', m);
        if (b.busy) return set('busy', m);
        set(b.ollama === 'no-model' ? 'nomodel' : 'noollama', m);
      } catch (e) {
        set('off', '');
      } finally {
        checking = null;
      }
    })();
    await checking;
    return status;
  }

  async function ask(payload) {
    const { url, secret } = read();
    if (!url) throw Object.assign(new Error('The Ask box isn’t set up on this device.'), { code: 'unset' });
    let r;
    try {
      r = await fetch(url + '/ask', {
        method: 'POST', cache: 'no-store', signal: timeout(ASK_MS),
        headers: { Authorization: 'Bearer ' + secret, 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
    } catch (e) {
      set('off', '');
      throw Object.assign(new Error('The PC didn’t answer. It may be asleep.'), { code: 'off' });
    }
    if (r.status === 409) { const b = await r.json().catch(() => ({})); asking = String(b.asking || '').slice(0, 40); set('busy'); throw Object.assign(new Error('Someone else’s question is being answered. Try again in a moment.'), { code: 'busy' }); }
    if (r.status === 401) { set('secret', ''); throw Object.assign(new Error('The PC refused this device’s secret.'), { code: 'secret' }); }
    const body = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(body.error ? 'The PC said: ' + body.error + '.' : 'The PC couldn’t answer.'), { code: 'error', status: r.status, body });
    return body;
  }

  // v48.24: for the PC's log of questions. Nobody waits on it: one more try, then let it go.
  async function note(body, again = true) {
    const { url, secret } = read();
    if (!url || !keeps) return false;
    try {
      const r = await fetch(url + '/note', {
        method: 'POST', cache: 'no-store', signal: timeout(10000),
        headers: { Authorization: 'Bearer ' + secret, 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      return r.ok;
    } catch (e) {
      if (again) setTimeout(() => note(body, false), 5000);
      return false;
    }
  }

  // v49.0, bridge 3.1: the PC can only back up a campaign it has a key for. When it says it has
  // none for this one, a device that is in the campaign gets one from the cloud and hands it over.
  // It reads this campaign and nothing else, and ends when the party password changes.
  let bringing = false;
  async function bringKey(has) {
    if (bringing || !Array.isArray(has) || has.includes(Campaign.slug) || !PartyLock.on() || !(await PartyLock.inside())) return;
    bringing = true;                      // once a visit is enough; a failure waits for the next
    const { url, secret } = read(), slug = Campaign.slug;
    const made = await PartyLock.backupKey(slug);
    if (!made.ok || !made.key) return;
    try {
      const r = await fetch(url + '/backup-key', {
        method: 'POST', cache: 'no-store', signal: timeout(20000),
        headers: { Authorization: 'Bearer ' + secret, 'Content-Type': 'application/json' },
        body: JSON.stringify({ campaign: slug, key: made.key })
      });
      if (r.ok && (await r.json()).ok) bringing = false;   // it can ask again when the password changes
    } catch (e) { /* the PC went: the next visit brings it */ }
  }

  function schedule() {
    clearInterval(timer);
    timer = configured() ? setInterval(health, EVERY_MS) : null;
  }

  // --- Settings › This device › Ask box ------------------------------------------------
  const WORDS = {
    unset: 'Not set up. Nothing is sent anywhere.',
    checking: 'Checking…',
    ready: m => `Ready · ${m}`,
    busy: m => `Ready · ${m} · answering someone else’s question`,
    nomodel: 'The PC is on, but the model isn’t downloaded yet.',
    noollama: 'The bridge is running, but Ollama isn’t.',
    secret: 'The PC refused the secret. Copy it again from the bridge’s tray icon.',
    off: 'Not reachable. The PC may be asleep, or the bridge isn’t running.'
  };
  const word = () => { const w = WORDS[status]; return typeof w === 'function' ? w(Utils.esc(model)) : w; };

  function paintStatus() {
    const el = document.getElementById('askStatus');
    if (!el) return;
    el.dataset.state = status;
    el.innerHTML = word();
  }

  function section() {
    const { url, secret } = read();
    const esc = Utils.esc;
    return `<div class="st-label">Ask box</div><div class="st-card st-ask">
      <div class="st-row st-row-static"><span class="st-row-text"><span class="st-row-title">Status</span><span class="st-row-sub st-ask-status" id="askStatus" role="status" data-state="${status}">${word()}</span></span></div>
      <div class="st-ask-fields">
        <p class="st-ask-hint">Answers come from the Codex+ bridge on a PC at the table. The address and secret stay on this device.</p>
        <div class="st-field"><label for="askUrl">Bridge address</label><input id="askUrl" type="url" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="https://your-pc.tailnet.ts.net" value="${esc(url)}"></div>
        <div class="st-field"><label for="askSecret">Secret</label><input id="askSecret" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" value="${esc(secret)}"></div>
        <p class="st-ask-error" id="askError" role="alert" hidden></p>
        <div class="st-actions"><button type="button" class="st-btn st-primary" onclick="AskBridge.save()">Save</button>${url ? '<button type="button" class="st-btn" onclick="AskBridge.health()">Check now</button><button type="button" class="st-btn" onclick="AskBridge.forget()">Forget</button>' : ''}</div>
      </div>
      ${partyRows(url)}
    </div>`;
  }

  // The party's copy, under the device's own fields.
  function partyRows(ownUrl) {
    const pwField = (label) => `<div class="st-field"><label for="askPartyPw">${label}</label><input id="askPartyPw" type="password" autocomplete="off" autocapitalize="off" spellcheck="false"></div>`;
    const stop = canStop() ? '<button type="button" class="st-btn st-danger" onclick="AskBridge.stopSharing()">Stop sharing</button>' : '';
    let body = '';
    if (sharedState === 'ok') {
      const same = ownUrl && shared && shared.url === ownUrl && shared.secret === readLocal().secret;
      body = `<p class="st-ask-hint" id="askParty">Shared with the party by ${sharedBy()}. The Ask box shows for everyone${blob()?.v === 2 ? '' : ', and asks each device for the party password once'}.${ownUrl && !same ? ' This device uses its own settings above.' : ''}</p>
        <div class="st-actions">${ownUrl && !same ? '<button type="button" class="st-btn" onclick="AskBridge.share()">Share these instead</button>' : ''}${!ownUrl ? '<button type="button" class="st-btn" onclick="AskBridge.health()">Check now</button>' : ''}${stop}</div>`;
    } else if (sharedState === 'locked') {
      body = `<p class="st-ask-hint" id="askParty">${sharedBy()} shared the Ask box with the party. Type the party password once to use it on this device.</p>
        ${pwField('Party password')}<div class="st-actions"><button type="button" class="st-btn st-primary" onclick="AskBridge.unlock()">Use it here</button>${stop}</div>`;
    } else if (sharedState === 'stale') {
      body = `<p class="st-ask-hint" id="askParty">The party password changed after the Ask box was shared, so this device can't read it. ${ownUrl ? 'Share it again below.' : 'Ask whoever shared it to share it again, or type the new party password.'}</p>
        ${ownUrl ? '' : pwField('Party password')}<div class="st-actions">${ownUrl ? '<button type="button" class="st-btn st-primary" onclick="AskBridge.share()">Share it again</button>' : '<button type="button" class="st-btn st-primary" onclick="AskBridge.unlock()">Use it here</button>'}${stop}</div>`;
    } else if (ownUrl) {
      body = `<p class="st-ask-hint" id="askParty">Share it, and the Ask box shows for everyone. ${PartyLock.on() ? 'The address is kept in the campaign, locked, and only devices that are in the campaign can read it.' : "Each device types the party password once. It's kept in the campaign, encrypted with that password."}</p>
        ${PartyLock.on() || deviceKeyKnown() ? '' : pwField('Party password, to lock it with')}<div class="st-actions"><button type="button" class="st-btn" onclick="AskBridge.share()">Share with the party</button></div>`;
    }
    return body ? `<div class="st-ask-fields st-ask-party">${body}<p class="st-ask-error" id="askPartyError" role="alert" hidden></p></div>` : '';
  }
  const deviceKeyKnown = () => PartyLock.on() || !!localStorageGet(keyName());
  const partyFail = msg => { const e = document.getElementById('askPartyError'); if (e) { e.textContent = msg; e.hidden = false; } return false; };

  // The typed party password, checked against the campaign's own lock first: '' or what's wrong.
  async function wrongWith(pw) {
    if (!pw) return 'Type the party password.';
    if (PartyLock.on()) {
      const r = await PartyLock.enter(Campaign.slug, pw);
      return !r.ok ? (r.why === 'wrong' ? 'That isn’t the party password.' : PartyLock.why(r)) : r.as === 'player' ? '' : 'That’s the DM’s password. This needs the party’s.';
    }
    const expected = Campaign.accessHash();
    return expected && await App.sha256(pw) !== expected ? 'That isn’t the party password.' : '';
  }
  async function typedPassword() {
    const pw = String(document.getElementById('askPartyPw')?.value || '');
    const wrong = await wrongWith(pw);
    return wrong ? partyFail(wrong) && null : rememberPassword(pw);
  }
  // This device learns the key from the password: '' when it can read the party's copy, or why not.
  async function unlockWith(pw) {
    const wrong = await wrongWith(String(pw || ''));
    if (wrong) return wrong;
    await rememberPassword(pw);
    await refreshShared(true);
    return sharedState === 'ok' ? '' : `The party password is right, but this was shared under an older one. Ask ${sharedByName()} to share it again.`;
  }

  async function share() {
    const own = readLocal();
    if (!own.url) return partyFail('Save an address and secret on this device first.');
    const cloud = PartyLock.on();
    const key = cloud ? await cloudKey(true) : (await deviceKey()) || (await typedPassword());
    if (!key) return cloud ? partyFail('The cloud couldn’t be reached. Check the connection and try again.') : false;
    const sealed = await seal(own, key, cloud ? 2 : 1);
    state.campaign.askBridge = { ...sealed, by: state.settings.playerName || '', at: new Date().toISOString() };
    await Actions.commit('Shared the Ask box with the party');
    await refreshShared(true);
    App.toast(`The Ask box is shared with the party.${cloud ? '' : ' Each device asks for the party password once.'}`);
    return true;
  }
  async function unlock() {
    const wrong = await unlockWith(String(document.getElementById('askPartyPw')?.value || ''));
    if (wrong) return partyFail(wrong);
    App.toast('This device can use the party’s Ask box now.');
    return true;
  }
  async function stopSharing() {
    if (!canStop()) return;
    const ok = !App.confirmSheet || await App.confirmSheet({ title: 'Stop sharing the Ask box?', body: 'Devices that use the party’s copy lose the Ask box. Devices with their own settings keep it.', confirmLabel: 'Stop sharing' });
    if (!ok) return;
    delete state.campaign.askBridge;
    await Actions.commit('Stopped sharing the Ask box');
    await refreshShared(true);
  }

  function save() {
    const urlIn = document.getElementById('askUrl'), secretIn = document.getElementById('askSecret'), err = document.getElementById('askError');
    const url = cleanUrl(urlIn?.value), secret = String(secretIn?.value || '').trim();
    const fail = msg => { if (err) { err.textContent = msg; err.hidden = false; } };
    if (url === null) return fail('Use the https:// address the bridge gave you. A plain http:// address is blocked by the browser.');
    if (url && !secret) return fail('Paste the secret too. Right-click the bridge’s tray icon › Copy the secret.');
    try { localStorage.setItem(KEY, JSON.stringify({ url, secret })); } catch (e) { return fail('This device couldn’t store it.'); }
    status = url ? 'checking' : 'unset';
    model = '';
    schedule();
    if (typeof Render !== 'undefined' && Render.more) Render.more();
    App.toast(url ? 'Ask box saved on this device. Checking the PC.' : 'Ask box cleared on this device.');
    health();
  }

  function forget() {
    try { localStorage.removeItem(KEY); } catch (e) { /* optional */ }
    clearInterval(timer);
    timer = null;
    status = 'unset';
    model = '';
    if (typeof Render !== 'undefined' && Render.more) Render.more();
    App.toast('Ask box forgotten on this device.');
  }

  // --- learning the key ------------------------------------------------------------------
  // The gate: remember the key when the party password is right (04b says when it is).
  PartyLock.onEnter(async (slug, pw, r) => {
    if (slug !== Campaign.slug || r.as !== 'player') return;
    await rememberPassword(pw);
    refreshShared(true);
  });
  // A new party password: share again under it, if this device could read the old copy.
  if (typeof SettingsPages !== 'undefined' && typeof SettingsPages.savePassword === 'function') {
    const saveInner = SettingsPages.savePassword;
    SettingsPages.savePassword = async function(...args) {
      const pw = String(document.getElementById('stPw1')?.value || '');
      const readable = sharedState === 'ok' && blob()?.v !== 2 ? shared : null;   // a v: 2 copy has nothing to do with it
      const out = await saveInner.apply(this, args);
      if (pw && out === true) {
        const key = await rememberPassword(pw);
        if (readable) {
          state.campaign.askBridge = { ...(await seal(readable, key)), by: blob()?.by || state.settings.playerName || '', at: new Date().toISOString() };
          await Actions.commit('Shared the Ask box again under the new party password');
        }
        refreshShared(true);
      }
      return out;
    };
  }
  // The party's copy belongs to this campaign, not to a backup of it (or of another one).
  if (typeof Actions !== 'undefined' && typeof Actions.restoreBackupData === 'function') {
    const restoreInner = Actions.restoreBackupData.bind(Actions);
    Actions.restoreBackupData = function(incoming, ...rest) {
      const now = blob(), campaign = { ...((incoming || {}).campaign || {}) };
      if (now) campaign.askBridge = now; else delete campaign.askBridge;
      return restoreInner({ ...incoming, campaign }, ...rest);
    };
  }
  // Someone else shares or stops sharing: the campaign changes under us.
  if (typeof Render !== 'undefined' && typeof Render.all === 'function') {
    const allInner = Render.all.bind(Render);
    Render.all = function(...args) { const out = allInner(...args); refreshShared(false); return out; };
  }

  // --- when to check ------------------------------------------------------------------
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && configured()) health(); });
  window.addEventListener('online', () => { if (configured()) health(); });
  if (configured()) { setTimeout(health, 1500); schedule(); }
  setTimeout(() => refreshShared(true), 0);

  return {
    health, ask, save, forget, section, configured, share, unlock, unlockWith, stopSharing, source, sharedBy: sharedByName, keyKnown: deviceKeyKnown,
    shared: () => sharedState, refreshShared,
    status: () => status, model: () => model, asking: () => asking, usual: () => usual, room: () => room, keeps: () => keeps, note, ready: () => status === 'ready' || status === 'busy',
    onChange: fn => listeners.push(fn), cleanUrl
  };
})();
