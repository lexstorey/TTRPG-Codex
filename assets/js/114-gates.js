/* web-v46.0: the way in (design/settings/Main, Password, Who, DMLock;
   design/structure step 8).

   The four gates keep their markup, ids and flows (26's picker, 05's access
   and player gates, 13's DM lock); this file adds what the boards show and
   60-gates.css draws them as full-screen pages:
     Choose a campaign  the Codex+ icon; each campaign with its badge and
                        "Last opened …" (stamped on this device whenever a
                        campaign opens, under shackles-last-opened), and the
                        DM's name for the one this device has loaded
     Party password     the campaign's badge and name, a Password label, a
                        show-password eye, the field marked when it's wrong
     Who's playing?     a tile per player with their portrait or initial,
                        and the DM as its own "Take the DM seat" card; 13's
                        inline DM form is hidden, since the card leads to
                        the DM password page (13's lock gate)
     DM password        the lock in a brass disc and whose seat it is
   The version sits at the foot of the campaign list, as on the board. */
(() => {
  const esc = s => Utils.esc(s);
  const PALETTE = ['#8fb3a0', '#c79a8a', '#a9a3c9', '#d4b483', '#9fb7cf', '#c9a3b5', '#d7a985', '#9db58a'];
  const tint = key => { let h = 0; for (const ch of String(key)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return PALETTE[h % PALETTE.length]; };
  const initialOf = name => String(name || '').replace(/^the\s+/i, '').trim().charAt(0).toUpperCase() || '?';
  const LAST = 'shackles-last-opened';
  const readLast = () => { try { return JSON.parse(localStorage.getItem(LAST) || '{}') || {}; } catch (e) { return {}; } };
  const when = iso => {
    const t = Date.parse(iso || '');
    if (!Number.isFinite(t)) return 'Not opened on this device yet';
    const d = new Date(t), now = new Date();
    const days = Math.floor((new Date(now.getFullYear(), now.getMonth(), now.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 86400000);
    if (days <= 0) return 'Last opened today';
    if (days === 1) return 'Last opened yesterday';
    if (days < 7) return `Last opened ${d.toLocaleDateString(undefined, { weekday: 'long' })}`;
    return `Last opened in ${d.toLocaleDateString(undefined, { month: 'long' })}`;
  };

  // --- Choose a campaign ------------------------------------------------------
  function decoratePicker() {
    const gate = document.getElementById('campaignGate');
    const grid = document.getElementById('campaignChoiceGrid');
    if (!gate || !grid) return;
    const panel = gate.querySelector('.player-panel');
    if (panel && !panel.querySelector('.gate-logo')) panel.insertAdjacentHTML('afterbegin', '<img class="gate-logo" src="favicon.svg" alt="" width="72" height="72">');
    const last = readLast();
    const loaded = Campaign.isSelected() ? Campaign.slug : '';
    const dm = loaded && typeof App.dmRosterEntry === 'function' ? App.dmRosterEntry() : null;
    const rows = Campaign.registry();
    grid.querySelectorAll('.campaign-choice').forEach((btn, i) => {
      if (btn.dataset.gateDone === '1') return;
      const r = rows[i];
      if (!r) return;
      btn.dataset.gateDone = '1';
      const name = r.name || r.slug;
      const sub = [when(last[r.slug]), r.slug === loaded && dm ? `DM: ${esc(App.displayName ? App.displayName(dm.name) || dm.name : dm.name)}` : ''].filter(Boolean).join(' · ');
      btn.innerHTML = `<span class="gate-badge" style="background:${r.slug === loaded ? '#c18a2a' : tint(r.slug)}" aria-hidden="true">${esc(initialOf(name))}</span>
        <span class="gate-camp-text"><span class="gate-camp-name">${esc(name)}</span><span class="gate-camp-sub">${sub}</span></span>
        <span class="chev" aria-hidden="true">&rsaquo;</span>`;
    });
    // Anyone can start a campaign (D15; design/settings/Main).
    if (!gate.querySelector('.gate-new-campaign') && typeof NewCampaign !== 'undefined') grid.insertAdjacentHTML('afterend', `<button type="button" class="gate-new-campaign" onclick="NewCampaign.open()">${typeof Components !== 'undefined' && Components.icon ? Components.icon('plus', { size: 18 }) : '+'} Start a new campaign</button>`);
    if (panel && !panel.querySelector('.gate-version')) panel.insertAdjacentHTML('beforeend', `<p class="gate-version">${esc(typeof APP_VERSION !== 'undefined' ? APP_VERSION : '')}</p>`);
  }
  const openPicker = App.openCampaignPicker;
  App.openCampaignPicker = function(...args) {
    const out = openPicker.apply(this, args);
    decoratePicker();
    // 26 re-renders the list when the registry refreshes in the background.
    const grid = document.getElementById('campaignChoiceGrid');
    if (grid && !grid.dataset.gateWatch) {
      grid.dataset.gateWatch = '1';
      new MutationObserver(() => decoratePicker()).observe(grid, { childList: true });
    }
    return out;
  };

  // Stamp the campaign as opened on this device.
  const startApp = App.startApp;
  App.startApp = function(...args) {
    try { const last = readLast(); last[Campaign.slug] = new Date().toISOString(); localStorage.setItem(LAST, JSON.stringify(last)); } catch (e) { /* optional */ }
    return startApp.apply(this, args);
  };

  // --- Party password -----------------------------------------------------------
  function decorateAccess() {
    const gate = document.getElementById('accessGate');
    const panel = gate?.querySelector('.player-panel');
    const form = document.getElementById('accessForm');
    if (!panel || !form) return;
    const name = Campaign.displayName();
    let head = panel.querySelector('.gate-head');
    if (!head) {
      panel.insertAdjacentHTML('afterbegin', '<div class="gate-head"><span class="gate-badge gate-badge-lg" aria-hidden="true"></span></div>');
      head = panel.querySelector('.gate-head');
    }
    head.querySelector('.gate-badge').textContent = initialOf(name);
    const eyebrow = document.getElementById('accessGateTitle');
    if (eyebrow) eyebrow.textContent = name;
    const input = document.getElementById('accessPassword');
    if (input && !form.querySelector('.gate-field')) {
      input.insertAdjacentHTML('beforebegin', '<label class="gate-label" for="accessPassword">Password</label>');
      const wrap = document.createElement('div');
      wrap.className = 'gate-field';
      input.parentNode.insertBefore(wrap, input);
      wrap.appendChild(input);
      wrap.insertAdjacentHTML('beforeend', `<button type="button" class="gate-eye" aria-label="Show the password" aria-pressed="false" onclick="App.toggleGatePassword(this)">${Components.icon('eye', 20)}</button>`);
      input.setAttribute('placeholder', '');
    }
  }
  App.toggleGatePassword = function(btn) {
    const input = btn.parentNode.querySelector('input');
    if (!input) return;
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    btn.setAttribute('aria-pressed', show ? 'true' : 'false');
    btn.setAttribute('aria-label', show ? 'Hide the password' : 'Show the password');
    input.focus();
  };
  if (typeof App.openAccessGate === 'function') {
    const openAccess = App.openAccessGate;
    App.openAccessGate = function(...args) { decorateAccess(); return openAccess.apply(this, args); };
  }
  // The field is marked while the error shows (the board's red outline).
  const errorWatch = (errId, inputId) => {
    const err = document.getElementById(errId), input = document.getElementById(inputId);
    if (!err || !input) return;
    new MutationObserver(() => input.setAttribute('aria-invalid', err.hidden ? 'false' : 'true')).observe(err, { attributes: true, attributeFilter: ['hidden'] });
    input.setAttribute('aria-describedby', errId);
  };

  // --- Who's playing? ------------------------------------------------------------------
  function face(entry, name) {
    // The same portrait the Table screen's coin rows use (07).
    const r = App.rosterFor ? App.rosterFor(name) : entry;
    const src = r && App.rosterPrimarySrc ? App.rosterPrimarySrc(r) : '';
    return src ? `<span class="gate-face"><img src="${esc(Utils.safeImageUrl ? Utils.safeImageUrl(src) : src)}" alt="" loading="lazy"></span>`
      : `<span class="gate-face" style="background:${tint(name)}" aria-hidden="true">${esc(initialOf(name))}</span>`;
  }
  function decoratePlayers() {
    const grid = document.getElementById('playerChoiceGrid');
    if (!grid) return;
    const dm = typeof App.dmRosterEntry === 'function' ? App.dmRosterEntry() : null;
    const roster = typeof App.rosterEntries === 'function' ? App.rosterEntries() : (state.roster || []);
    const byName = new Map(roster.map(r => [r.name, r]));
    const names = App.crewProfiles();
    const players = names.filter(n => !dm || n !== dm.name);
    grid.innerHTML = players.map(n => `<button type="button" class="player-choice gate-player" onclick="App.selectPlayer(decodeURIComponent(${Utils.jsArg(n)}))">${face(byName.get(n), n)}<span class="gate-player-name">${esc(App.displayName ? App.displayName(n) || n : n)}</span></button>`).join('')
      || '<div class="empty empty-centered">No party profiles yet. The DM adds them in Settings › Campaign setup.</div>';
    let card = document.getElementById('gateDmCard');
    if (dm && names.includes(dm.name)) {
      if (!card) {
        grid.insertAdjacentHTML('afterend', '<button type="button" class="gate-dm-card" id="gateDmCard"></button>');
        card = document.getElementById('gateDmCard');
      }
      card.setAttribute('onclick', `App.selectPlayer(decodeURIComponent(${Utils.jsArg(dm.name)}))`);
      card.innerHTML = `<span class="gate-dm-lock" aria-hidden="true">${Components.icon('lock', 18)}</span><span class="gate-camp-text"><span class="gate-camp-name">${esc(App.displayName ? App.displayName(dm.name) || dm.name : dm.name)} · DM</span><span class="gate-camp-sub">Take the DM seat</span></span><span class="chev" aria-hidden="true">&rsaquo;</span>`;
      card.hidden = false;
    } else if (card) card.hidden = true;
    const dmForm = document.getElementById('playerGateDmForm');
    if (dmForm) dmForm.hidden = true;
    const help = document.querySelector('#playerGate .player-help');
    if (help) help.textContent = 'Remembered for a week. Change it any time in Settings › You.';
  }
  const openPlayers = App.openPlayerGate;
  App.openPlayerGate = function(...args) {
    const out = openPlayers.apply(this, args);
    decoratePlayers();
    setTimeout(() => document.querySelector('#playerChoiceGrid button, #gateDmCard')?.focus(), 0);
    return out;
  };

  // --- DM password ----------------------------------------------------------------------
  function decorateDmLock() {
    const gate = document.getElementById('dmLockGate');
    const crest = gate?.querySelector('.gate-crest');
    if (!crest) return;
    if (!crest.querySelector('.gate-lock')) {
      const svg = crest.querySelector('svg');
      if (svg) svg.remove();
      crest.insertAdjacentHTML('afterbegin', `<span class="gate-lock" aria-hidden="true">${Components.icon('lock', 28)}</span><span class="gate-seat"></span>`);
      const input = document.getElementById('dmLockPassword');
      if (input && !gate.querySelector('label[for="dmLockPassword"]')) { input.insertAdjacentHTML('beforebegin', '<label class="gate-label" for="dmLockPassword">DM password</label>'); input.setAttribute('placeholder', ''); }
      gate.querySelector('.player-help svg')?.remove();
    }
    // v46.10: before the cloud copy arrives state is null, and this ran at boot.
    const dm = typeof App.dmRosterEntry === 'function' && typeof state !== 'undefined' && state ? App.dmRosterEntry() : null;
    crest.querySelector('.gate-seat').textContent = dm ? `${App.displayName ? App.displayName(dm.name) || dm.name : dm.name} · DM` : 'DM';
  }
  if (typeof App.openDmLock === 'function') {
    const openLock = App.openDmLock;
    App.openDmLock = function(...args) { decorateDmLock(); return openLock.apply(this, args); };
  }

  const boot = () => { decorateAccess(); decorateDmLock(); errorWatch('accessError', 'accessPassword'); errorWatch('dmLockError', 'dmLockPassword'); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
