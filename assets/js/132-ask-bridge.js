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
  - Settings › This device › Ask box (115 calls AskBridge.section()).
*/
window.AskBridge = (() => {
  'use strict';
  const KEY = 'codex-ask-bridge';
  const HEALTH_MS = 3000, ASK_MS = 65000, EVERY_MS = 5 * 60 * 1000;
  let status = 'unset', model = '', checking = null, timer = null;
  const listeners = [];

  const read = () => {
    try {
      const v = JSON.parse(localStorage.getItem(KEY) || '{}');
      return { url: String(v.url || ''), secret: String(v.secret || '') };
    } catch (e) { return { url: '', secret: '' }; }
  };
  const configured = () => !!read().url;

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

  function set(next, nextModel) {
    const changed = next !== status || (nextModel ?? model) !== model;
    status = next;
    if (nextModel !== undefined) model = nextModel;
    if (changed) listeners.forEach(fn => { try { fn(status); } catch (e) { /* a listener never breaks the check */ } });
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
    if (r.status === 409) { set('busy'); throw Object.assign(new Error('Someone else’s question is being answered. Try again in a moment.'), { code: 'busy' }); }
    if (r.status === 401) { set('secret', ''); throw Object.assign(new Error('The PC refused this device’s secret.'), { code: 'secret' }); }
    const body = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(body.error ? 'The PC said: ' + body.error + '.' : 'The PC couldn’t answer.'), { code: 'error' });
    return body;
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
    </div>`;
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

  // --- when to check ------------------------------------------------------------------
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && configured()) health(); });
  window.addEventListener('online', () => { if (configured()) health(); });
  if (configured()) { setTimeout(health, 1500); schedule(); }

  return {
    health, ask, save, forget, section, configured,
    status: () => status, model: () => model, ready: () => status === 'ready' || status === 'busy',
    onChange: fn => listeners.push(fn), cleanUrl
  };
})();
