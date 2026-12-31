/* web-v46.0.1: a new campaign in four steps, and its first steps
   (design/settings/NewName, NewPassword, NewModules, NewCalendar, FirstRun;
   PLAN D15: no templates, start blank, anyone can create one and becomes
   its DM; design/structure step 8).

   The flow is a full-screen page like the gates: Name · Password (and an
   optional DM password) · Modules · Calendar (only when Calendar is on, with
   the date of campaign day 1). Create writes the registry entry, keeps the
   choices on this device (shackles-pending-setup, keyed by slug), lets this
   device in (the access and player cookies for that campaign) and opens it.
   The first time that campaign opens here, its state is made blank before
   the app starts (as 108's import waits for a campaign's first open): no
   records, the creator as its only profile and its DM, the chosen modules,
   calendar and start date, day 1. Until now a new campaign opened as a copy
   of the Shackles sample (its quests, people, chart and the seven Shackles
   profiles), which is what 26's "it starts empty" message promised it
   wasn't.

   The Codex of that campaign shows "Set up your campaign": made · the first
   chart (Maps) · the party (Table) · the ship (with Ship on), each ticked
   from the data, with Hide this (state.campaign.setupCard). Any empty Codex
   says so, with Add a person and Add a place. */
const NewCampaign = (() => {
  const esc = s => Utils.esc(s);
  const icon = (n, s = 20) => Components.icon(n, { size: s });
  const PENDING = 'shackles-pending-setup';
  const readPending = () => { try { return JSON.parse(localStorage.getItem(PENDING) || '{}') || {}; } catch (e) { return {}; } };
  const writePending = p => { try { localStorage.setItem(PENDING, JSON.stringify(p)); } catch (e) { /* tiny; optional */ } };
  let d = null;

  function fresh() {
    return { step: 1, name: '', lockOn: !PartyLock.door(), pw: '', dmOn: false, dmPw: '', ship: false, holdings: false, calendar: true, crafting: true, preset: 'golarion', start: null, busy: false, error: '' };
  }
  const steps = () => d.calendar ? ['Name', 'Password', 'Modules', 'Calendar'] : ['Name', 'Password', 'Modules'];
  const presetOf = id => (Calendar.PRESETS || {})[id] || null;
  const startOf = id => { const p = presetOf(id); return p && p.start ? { ...p.start } : { y: 1, m: 0, d: 1 }; };

  function open() {
    d = fresh();
    let el = document.getElementById('newCampaignFlow');
    if (!el) {
      el = document.createElement('div');
      el.id = 'newCampaignFlow';
      el.className = 'nc-flow';
      el.setAttribute('role', 'dialog');
      el.setAttribute('aria-modal', 'true');
      el.setAttribute('aria-labelledby', 'ncTitle');
      document.body.appendChild(el);
    }
    if (document.getElementById('modalBackdrop')?.classList.contains('active')) Modal.close();
    if (typeof CampaignBar !== 'undefined' && CampaignBar.isOpen()) CampaignBar.close({ restoreFocus: false });
    el.hidden = false;
    document.body.classList.add('nc-open');
    render();
  }
  function close() {
    const el = document.getElementById('newCampaignFlow');
    if (el) { el.hidden = true; el.innerHTML = ''; }
    document.body.classList.remove('nc-open');
    d = null;
  }

  function canNext() {
    if (d.step === 1) return d.name.trim().length > 0;
    if (d.step === 2) return (!d.lockOn || d.pw.length >= PartyLock.MIN) && (!d.dmOn || (d.dmPw.length >= 4 && d.dmPw !== d.pw));
    return true;
  }
  function render() {
    const el = document.getElementById('newCampaignFlow');
    if (!el || !d) return;
    const list = steps(), n = list.length, i = d.step;
    const last = i === n;
    const name = d.name.trim();
    const sw = (key, label, sub, ic, extra = '') => `<div class="nc-mod${d[key] ? ' is-on' : ''}"><div class="nc-mod-row">${icon(ic, 22)}<span class="nc-mod-text"><span class="nc-mod-name">${label}</span><span class="nc-mod-sub">${sub}</span></span><button type="button" class="st-switch" role="switch" aria-checked="${!!d[key]}" aria-label="${esc(label)}" onclick="NewCampaign.set('${key}', ${!d[key]})"><span></span></button></div>${extra}</div>`;
    let body = '';
    if (i === 1) body = `<h1 class="nc-title" id="ncTitle">What’s it called?</h1><p class="nc-help">The name everyone sees at the top. You can change it later.</p>
      <label class="nc-label" for="ncName">Campaign name</label><input class="nc-input" id="ncName" autocomplete="off" value="${esc(d.name)}" oninput="NewCampaign.field('name', this.value)">
      <div class="nc-preview"><span class="gate-badge" style="background:#c79a8a" aria-hidden="true">${esc((name.replace(/^the\s+/i, '').charAt(0) || '?').toUpperCase())}</span><span class="gate-camp-text"><span class="gate-camp-name">${esc(name || 'Your campaign')}</span><span class="gate-camp-sub">You’ll be its DM</span></span></div>`;
    else if (i === 2) body = `<h1 class="nc-title" id="ncTitle">${PartyLock.door() ? 'Who can open it?' : 'A party password'}</h1><p class="nc-help">${PartyLock.door() ? 'Everyone who can sign in to Codex+, unless you put a password on it. You can change this in Settings.' : 'Tell it to the people at your table. They type it once, and their device stays signed in. You can change it in Settings.'}</p>
      ${PartyLock.door() ? sw('lockOn', 'A party password', 'Each device types it once', 'lock') : ''}
      ${!d.lockOn ? '' : `<label class="nc-label" for="ncPw">Password</label><input class="nc-input" id="ncPw" autocomplete="new-password" value="${esc(d.pw)}" oninput="NewCampaign.field('pw', this.value)">`}
      ${d.lockOn && d.pw && d.pw.length < PartyLock.MIN ? `<p class="nc-warn">At least ${PartyLock.MIN} characters.</p>` : ''}
      <div class="nc-mod${d.dmOn ? ' is-on' : ''}"><div class="nc-mod-row"><span class="nc-mod-text"><span class="nc-mod-name">A DM password too</span><span class="nc-mod-sub">So only you can take the DM seat</span></span><button type="button" class="st-switch" role="switch" aria-checked="${d.dmOn}" aria-label="A DM password too" onclick="NewCampaign.set('dmOn', ${!d.dmOn})"><span></span></button></div></div>
      ${d.dmOn ? `<label class="nc-label" for="ncDmPw">DM password</label><input class="nc-input" id="ncDmPw" type="password" autocomplete="new-password" value="${esc(d.dmPw)}" oninput="NewCampaign.field('dmPw', this.value)">` : ''}`;
    else if (i === 3) body = `<h1 class="nc-title" id="ncTitle">What does it use?</h1><p class="nc-help">Turn on what your game needs. Anything off stays hidden, and you can change it later.</p>
      ${sw('ship', 'Ship', 'A party ship: helm, stores, loadout, the Anchored switch', 'ship-wheel')}
      ${sw('holdings', 'Holdings', 'Bastions the party owns, and their turns', 'castle')}
      ${sw('calendar', 'Calendar', 'Dates, festivals and events', 'calendar-days', d.calendar ? `<div class="st-parts nc-parts"><button type="button" class="st-part${d.crafting ? ' is-on' : ''}" aria-pressed="${d.crafting}" onclick="NewCampaign.set('crafting', ${!d.crafting})">${d.crafting ? '✓' : ''}Crafting</button></div>` : '')}`;
    else {
      const ids = Calendar.presetIds ? Calendar.presetIds() : ['golarion', 'harptos', 'simple'];
      const more = ids.filter(id => !['golarion', 'harptos', 'simple'].includes(id));
      const isMore = more.includes(d.preset);
      const opt = (id, title, sub) => `<button type="button" class="nc-opt${d.preset === id ? ' is-on' : ''}" role="radio" aria-checked="${d.preset === id}" onclick="NewCampaign.preset('${id}')"><span class="nc-radio" aria-hidden="true"></span><span class="nc-mod-text"><span class="nc-mod-name">${title}</span><span class="nc-mod-sub">${sub}</span></span></button>`;
      const p = presetOf(d.preset);
      const st = d.start || startOf(d.preset);
      const months = p && p.months ? p.months : [];
      body = `<h1 class="nc-title" id="ncTitle">Which calendar?</h1><p class="nc-help">Its months, weekdays and festivals.</p>
        <div class="nc-opts" role="radiogroup" aria-label="Calendar">
          ${opt('golarion', 'Golarion', 'Absalom Reckoning, Pathfinder’s holy days')}
          ${opt('harptos', 'Forgotten Realms', 'Harptos, its tendays and festivals')}
          ${opt('simple', 'Simple days', 'Day 1, day 2… for any other setting')}
          ${more.length ? `<div class="nc-opt nc-more${isMore ? ' is-on' : ''}"><span class="nc-radio" aria-hidden="true"></span><span class="nc-mod-text"><label class="nc-mod-name" for="ncMore">More calendars</label><select id="ncMore" class="nc-select" onchange="NewCampaign.preset(this.value)"><option value="">Eberron, Exandria, Greyhawk and ${more.length - 3} more</option>${more.map(id => `<option value="${esc(id)}"${d.preset === id ? ' selected' : ''}>${esc((presetOf(id) || {}).label || id)}</option>`).join('')}</select></span></div>` : ''}
        </div>
        ${d.preset !== 'simple' && months.length ? `<div class="nc-label">Day 1 of the campaign is</div><div class="nc-date">
          <input class="nc-input" id="ncDay" inputmode="numeric" aria-label="Day of the month" value="${esc(st.d)}" oninput="NewCampaign.date('d', this.value)">
          <select class="nc-input nc-select" id="ncMonth" aria-label="Month" onchange="NewCampaign.date('m', this.value)">${months.map((m, k) => `<option value="${k}"${k === st.m ? ' selected' : ''}>${esc(m.name || m)}</option>`).join('')}</select>
          <input class="nc-input" id="ncYear" inputmode="numeric" aria-label="Year" value="${esc(st.y)}" oninput="NewCampaign.date('y', this.value)">
        </div>` : ''}`;
    }
    el.innerHTML = `<div class="nc-page">
      <div class="nc-head"><button type="button" class="nc-link" onclick="${i === 1 ? 'NewCampaign.close()' : 'NewCampaign.back()'}">${i === 1 ? 'Cancel' : '‹ Back'}</button><span class="nc-head-title">New campaign</span><span class="nc-count">${i} of ${n}</span></div>
      <div class="nc-steps" aria-hidden="true">${list.map((s, k) => `<span class="nc-step${k < i ? ' is-done' : ''}${k === i - 1 ? ' is-now' : ''}"><span class="nc-bar"></span>${esc(s)}</span>`).join('')}</div>
      <div class="nc-body">${body}</div>
      <div class="nc-foot">${last && d.error ? `<p class="nc-error" role="alert">${esc(d.error)}</p>` : ''}<button type="button" class="nc-next" id="ncNext" ${canNext() && !d.busy ? '' : 'disabled'} aria-busy="${!!d.busy}" onclick="NewCampaign.next()">${last ? (d.busy ? `Creating ${esc(name)}…` : `Create ${esc(name)}`) : 'Next'}</button></div>
    </div>`;
    setTimeout(() => {
      const f = el.querySelector('.nc-body input, .nc-body button');
      if (f && !el.contains(document.activeElement)) f.focus({ preventScroll: true });
    }, 0);
  }

  // Typing keeps focus; only the Next button and the preview follow along.
  function field(key, value) {
    d[key] = value;
    const next = document.getElementById('ncNext');
    if (next) next.disabled = !canNext();
    if (key === 'name') {
      const prev = document.querySelector('#newCampaignFlow .nc-preview');
      if (prev) {
        const n = value.trim();
        prev.querySelector('.gate-badge').textContent = (n.replace(/^the\s+/i, '').charAt(0) || '?').toUpperCase();
        prev.querySelector('.gate-camp-name').textContent = n || 'Your campaign';
      }
    }
  }
  function set(key, value) {
    d[key] = value;
    if (key === 'calendar' && !value) d.crafting = false;
    if (key === 'calendar' && value) d.crafting = true;
    render();
    document.querySelector(`#newCampaignFlow [aria-label="${{ dmOn: 'A DM password too', lockOn: 'A party password' }[key] || ''}"]`)?.focus();
  }
  function preset(id) { if (!id) return; d.preset = id; d.start = null; render(); }
  function date(part, value) {
    d.start = d.start || startOf(d.preset);
    d.start[part] = Math.max(part === 'm' ? 0 : 1, Utils.int(value, part === 'm' ? 0 : 1));
  }
  function back() { if (d.step > 1 && !d.busy) { d.step--; d.error = ''; render(); } }
  async function next() {
    if (!canNext()) return;
    if (d.step < steps().length) { d.step++; render(); return; }
    await create();
  }

  // v46.10: the cloud calls are timed. On the live site Create did nothing: a refused
  // or unanswered registry write showed its toast under this full-screen flow, so the
  // reason now shows here, above the button.
  const WAIT_MS = 15000;
  const timed = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(Object.assign(new Error('timeout'), { timeout: true })), ms))]);
  function reason(e) {
    if (e && e.timeout) return 'The cloud didn’t answer in 15 seconds, so nothing was created. Check the connection and try again.';
    const msg = String((e && (e.message || e.details || e.hint || e.code)) || e || '').trim();
    if (/not connected/i.test(msg)) return 'This device isn’t connected to the cloud, so the campaign couldn’t be added to the list. Nothing was created.';
    return `The cloud refused the new campaign, so nothing was created. Try again; if it happens again, this is what it said: ${msg || 'no reason given'}.`;
  }

  async function create() {
    if (d.busy) return;
    d.busy = true; d.error = ''; render();
    const name = d.name.trim();
    const dmNamed = String(state?.settings?.playerName || '').trim() || 'DM';
    if (PartyLock.on()) {
      const base = Campaign.normalizeSlug(name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40).replace(/^-+|-+$/g, '')) || 'campaign';
      const r = await timed(PartyLock.create({ slug: base, name, password: d.lockOn ? d.pw : '', dmPassword: d.dmOn ? d.dmPw : '' }), WAIT_MS).catch(e => ({ ok: false, why: 'offline', e }));
      if (!d) return;
      if (!r.ok) {
        d.busy = false;
        d.error = r.why === 'outside' ? 'New campaigns start from a device that is already in one. Open a campaign with its password, then start this one from Settings.' : r.e ? reason(r.e) : PartyLock.why(r);
        render();
        document.querySelector('#newCampaignFlow .nc-error')?.scrollIntoView?.({ block: 'nearest' });
        return;
      }
      return begin(r.slug, dmNamed);
    }
    try {
      if (App.fetchCampaignRegistry) { try { await timed(App.fetchCampaignRegistry(), WAIT_MS); } catch (e) { /* offline or slow: the cached list */ } }
      const rows = Campaign.registry();
      const base = Campaign.normalizeSlug(name.toLowerCase().replace(/[^a-z0-9]+/g, '-')) || 'campaign';
      let slug = base, k = 2;
      while (rows.some(r => r.slug === slug) || slug === LEGACY_CAMPAIGN_SLUG) slug = `${base}-${k++}`;
      const hash = await App.sha256(d.pw);
      const next = rows.concat([{ slug, name, accessHash: hash, createdAt: new Date().toISOString() }]);
      if (typeof CLOUD_ON_LOCALHOST !== 'undefined' && CLOUD_ON_LOCALHOST && !DEFAULT_CLOUD_URL) Campaign.cacheRegistry(next); else await timed(App.saveCampaignRegistry(next), WAIT_MS);
      // This device is in: the new campaign's access cookie.
      App.setCookie(`${ACCESS_COOKIE}::${slug}`, hash, ACCESS_TTL_HOURS);
      begin(slug, dmNamed);
    } catch (e) {
      console.warn('New campaign not created', e);
      if (!d) return;
      d.busy = false; d.error = reason(e); render();
      document.querySelector('#newCampaignFlow .nc-error')?.scrollIntoView?.({ block: 'nearest' });
    }
  }
  // It's on the list: keep what it uses for its first open, and go there.
  function begin(slug, dmName) {
      const pending = readPending();
      pending[slug] = {
        dmName, dmPassword: d.dmOn && !PartyLock.on() ? d.dmPw : '', dmOn: !!d.dmOn,
        features: { ship: !!d.ship, fleet: !!d.ship, favour: !!d.ship, bastions: !!d.holdings, calendar: !!d.calendar, crafting: !!(d.calendar && d.crafting) },
        calendar: d.calendar ? d.preset : 'simple', calendarStart: d.calendar && d.preset !== 'simple' ? (d.start || startOf(d.preset)) : null
      };
      writePending(pending);
      App.setCookie(`${PLAYER_COOKIE}::${slug}`, dmName, PLAYER_TTL_HOURS);
      close();
      Campaign.select(slug);
  }

  // --- the first open: a blank campaign ---------------------------------------------
  const EMPTY_LISTS = ['timeEvents', 'quests', 'npcs', 'ships', 'pcs', 'fleet', 'handouts', 'orgs', 'gods', 'ties', 'tieTags', 'beyond', 'territories', 'crafting', 'log', 'plotHooks',
    'loot', 'playerItems', 'sessions', 'gameDates', 'dayPasses', 'documents', 'customFestivals', 'hiddenFestivals', 'locations', 'maps', 'suggestions', 'bastionTurns', 'weaponInventory'];
  const EMPTY_MAPS = ['factionColours', 'diceBacklog', 'logTurns', 'playerCoins', 'userPrefs', 'captainFavor'];
  function blank(setup) {
    EMPTY_LISTS.forEach(k => { if (Array.isArray(state[k])) state[k] = []; });
    EMPTY_MAPS.forEach(k => { if (state[k] && typeof state[k] === 'object') state[k] = {}; });
    state.councilHeadNpcId = '';
    (state.officers || []).forEach(o => { o.name = ''; });
    state.ship.name = '';
    const id = String(setup.dmName).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'dm';
    state.roster = [{ id, name: setup.dmName, character: '', aliases: [], role: 'dm', photos: [], primaryPhotoId: '', imageUrl: '', imagePath: '', active: true, ...(setup.dmPassword ? { dmPassword: setup.dmPassword } : {}) }];
    state.campaign.currentDay = 1;
    state.campaign.currentHour = 0;
    state.campaign.features = { ...(state.campaign.features || {}), ...setup.features };
    state.campaign.calendar = setup.calendar;
    if (setup.calendarStart) state.campaign.calendarStart = setup.calendarStart; else delete state.campaign.calendarStart;
    state.campaign.codexCategories = {};
    state.campaign.setupCard = true;
    state.campaign.favourOwnerId = '';
    state.bastionNextTurnDay = 1 + (Utils.int(state.bastionTurnIntervalDays) || 7);
    state.dutiesResetDay = 1;
    state.settings.playerName = setup.dmName;
  }
  const startApp = App.startApp;
  App.startApp = async function(...args) {
    let first = null;
    const pending = readPending();
    const setup = pending[Campaign.slug];
    if (setup && !Campaign.isLegacy()) {
      try {
        blank(setup);
        if ((setup.dmPassword || setup.dmOn) && App.markDmUnlocked) App.markDmUnlocked(state.roster[0]);
        delete pending[Campaign.slug];
        writePending(pending);
        Store.saveLocal();
        // v49.0: once the app has started. Any sooner the cloud isn't connected yet, and the new
        // campaign stayed on this device until somebody changed something.
        first = () => {
          const done = Actions.commit('Set up the campaign');
          // v46.11: no Undo for this one. Undoing it would bring back the sample
          // campaign the blank one was made from.
          App._commitUndoPending = null;
          if (UndoHistory.peekLabel() === 'Set up the campaign') { UndoHistory.stack.shift(); UndoHistory.persist(); }
          done.then(() => App.toast(`${Campaign.displayName()} is ready. You’re its DM.`));
        };
      } catch (e) { console.warn('New campaign setup failed', e); }
    }
    const out = await startApp.apply(this, args);
    if (first) first();
    return out;
  };

  // --- first steps, and an empty Codex ----------------------------------------------------
  function firstSteps() {
    if (!state.campaign?.setupCard || state.campaign?.setupHidden || !(App.isDM && App.isDM())) return '';
    const ship = App.featureEnabled('ship');
    const charts = (state.maps || []).length > 0;
    const party = App.activeRoster().length > 1;
    const named = !!String(state.ship?.name || '').trim();
    const items = [
      { done: true, title: 'Make the campaign', sub: `${esc(Calendar.preset ? Calendar.preset().label : '')}${App.featureEnabled('bastions') ? ' · Holdings' : ''}${App.featureEnabled('crafting') ? ' · Crafting on' : ''}` },
      { done: charts, title: 'Add your first chart', sub: 'A world map or a town; markers come later', go: 'Maps', call: "AppNav.openGroup('maps')" },
      { done: party, title: 'Add the party', sub: PartyLock.door() && !PartyLock.locked() ? 'A profile for each player' : 'A profile for each player, then share the name and password', go: 'Table', call: 'Forms.crewManager()' },
      ship ? { done: named, title: 'Name the ship', sub: 'Its name, crew and stores', go: 'Ship', call: "AppNav.openGroup('ship')" } : null
    ].filter(Boolean);
    const done = items.filter(x => x.done).length;
    if (done === items.length) return '';
    return `<section class="nc-card" aria-label="Set up your campaign">
      <div class="nc-card-head"><h2>Set up your campaign</h2><span>${done} of ${items.length}</span></div>
      <div class="nc-card-bar"><span style="width:${Math.round(done / items.length * 100)}%"></span></div>
      ${items.map(x => `<${x.done || !x.call ? 'div' : 'button type="button"'} class="nc-item${x.done ? ' is-done' : ''}" ${!x.done && x.call ? `onclick="${x.call}"` : ''}>
        <span class="nc-tick" aria-hidden="true">${x.done ? icon('check', 16) : ''}</span>
        <span class="nc-mod-text"><span class="nc-mod-name">${esc(x.title)}${x.done ? '<span class="sr-only"> (done)</span>' : ''}</span><span class="nc-mod-sub">${x.sub}</span></span>
        ${!x.done && x.go ? `<span class="nc-go">${esc(x.go)} ›</span>` : ''}</${x.done || !x.call ? 'div' : 'button'}>`).join('')}
      <div class="nc-card-foot">${ship ? '<span></span>' : '<span>Ship is off, so there’s no ship to add.</span>'}<button type="button" class="cb-link" onclick="NewCampaign.hideSteps()">Hide this</button></div>
    </section>`;
  }
  function emptyCodex() {
    if ((state.npcs || []).some(n => n && n.id && n.name && n.secret !== true)) return '';   // v49.6: most of the time, one look is enough
    let rows = [];
    try { rows = Utils.codexOverviewRecords(); } catch (e) { return ''; }
    if (rows.length) return '';
    return `<section class="nc-empty">${icon('file-text', 28)}<h2>The Codex is empty</h2><p>People, places and quests appear here as you add them.</p>
      <div class="nc-empty-actions"><button type="button" class="nc-next nc-small" onclick="Forms.npc()">Add a person</button><button type="button" class="st-btn" onclick="Forms.location()">Add a place</button></div></section>`;
  }
  function decorateCodex() {
    const body = document.getElementById('codexOverviewBody');
    if (!body || activeScreen !== 'codex') return;
    body.querySelector('.nc-card')?.remove();
    body.querySelector('.nc-empty')?.remove();
    const html = firstSteps() + emptyCodex();
    if (html) body.insertAdjacentHTML('afterbegin', html);
  }
  async function hideSteps() {
    state.campaign.setupHidden = true;
    await Actions.commit('Hid the setup steps');
  }
  ['refreshCodexOverviewBody', 'setCodexOverviewType'].forEach(fn => {
    if (typeof App[fn] !== 'function') return;
    const inner = App[fn].bind(App);
    App[fn] = function(...args) { const out = inner(...args); decorateCodex(); return out; };
  });
  const renderAll = Render.all;
  Render.all = function(...args) { const out = renderAll.apply(this, args); decorateCodex(); return out; };

  // Anyone can start a campaign (D15); 26's old form opens the flow.
  Forms.createCampaign = open;
  App.startNewCampaign = open;
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && d && !document.getElementById('newCampaignFlow')?.hidden) { e.preventDefault(); d.step > 1 ? back() : close(); } });
  return { open, close, back, next, set, field, preset, date, hideSteps, readPending };
})();
