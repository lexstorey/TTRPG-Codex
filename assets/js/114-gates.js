/* web-v46.0: the way in (design/settings/Main, Password, Who, DMLock; design/structure step 8).
   Since v49.4 it is a book (design/login): 145 draws the book itself and opens it, 81 says where
   everything sits, and this file writes what is on the pages.

   The four gates keep their ids and flows (26's picker, 05's access and player gates, 13's DM lock):
     Which book?        on the first page of Codex+'s own book: a small book per campaign, when this
                        device last opened it (stamped whenever a campaign opens, under
                        shackles-last-opened), and a row to start another
     Party password     under the shut book: a show-password eye, the field marked when it's wrong
     Who’s playing?     on the page: a row per player with their portrait or initial, their own name
                        and their character's, and the DM last (13's inline form stays hidden; the
                        row leads to 13's lock gate)
     The DM’s password  one page on
   The version sits at the foot of the campaign list. */
(() => {
  const esc = s => Utils.esc(s);
  const PALETTE = ['#8fb3a0', '#c79a8a', '#a9a3c9', '#d4b483', '#9fb7cf', '#c9a3b5', '#d7a985', '#9db58a'];
  const tint = key => { let h = 0; for (const ch of String(key)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return PALETTE[h % PALETTE.length]; };
  const initialOf = name => String(name || '').replace(/^the\s+/i, '').trim().charAt(0).toUpperCase() || '?';
  const LAST = 'shackles-last-opened';
  const readLast = () => { try { return JSON.parse(localStorage.getItem(LAST) || '{}') || {}; } catch (e) { return {}; } };
  const when = iso => {
    const t = Date.parse(iso || '');
    if (!Number.isFinite(t)) return '';
    const d = new Date(t), now = new Date();
    const days = Math.floor((new Date(now.getFullYear(), now.getMonth(), now.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 86400000);
    if (days <= 0) return 'Today';
    if (days === 1) return 'Yesterday';
    if (days < 7) return d.toLocaleDateString(undefined, { weekday: 'long' });
    if (days < 14) return 'Last week';
    return d.toLocaleDateString(undefined, { month: 'long', ...(d.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }) });
  };

  // --- Which book? ------------------------------------------------------
  function decoratePicker() {
    const gate = document.getElementById('campaignGate');
    const grid = document.getElementById('campaignChoiceGrid');
    if (!gate || !grid) return;
    const panel = gate.querySelector('.player-panel');
    const last = readLast();
    const loaded = Campaign.isSelected() ? Campaign.slug : '';
    const rows = Campaign.registry();
    grid.querySelectorAll('.campaign-choice').forEach((btn, i) => {
      if (btn.dataset.gateDone === '1') return;
      const r = rows[i];
      if (!r) return;
      btn.dataset.gateDone = '1';
      const name = r.name || r.slug;
      btn.innerHTML = `${BookLogin.cover(r.slug, name)}${last[r.slug] ? `<span class="gate-camp-sub">${esc(when(last[r.slug]))}</span>` : ''}`;
    });
    // Anyone can start a campaign (D15): the last row on the page. 26 redraws the list, so it is
    // put back each time.
    if (!grid.querySelector('.gate-new-campaign') && typeof NewCampaign !== 'undefined') grid.insertAdjacentHTML('beforeend', `<button type="button" class="gate-new-campaign" onclick="NewCampaign.open()">${Components.icon('plus', { size: 22 })}<span>Start a new campaign</span></button>`);
    let back = document.getElementById('campaignGateBack');
    if (panel && !back) {
      panel.insertAdjacentHTML('beforeend', `<button type="button" class="button secondary dm-lock-cancel" id="campaignGateBack" onclick="App.closeCampaignPicker()"></button><p class="gate-version">Codex+ ${esc(typeof APP_VERSION !== 'undefined' ? APP_VERSION : '')}</p>`);
      back = document.getElementById('campaignGateBack');
    }
    if (back) { back.hidden = !loaded; back.textContent = loaded ? `Back to ${Campaign.displayName()}` : ''; }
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
    const eyebrow = document.getElementById('accessGateTitle');
    if (eyebrow) eyebrow.textContent = name;
    const input = document.getElementById('accessPassword');
    if (input && !form.querySelector('.gate-field')) {
      const wrap = document.createElement('div');
      wrap.className = 'gate-field';
      input.parentNode.insertBefore(wrap, input);
      wrap.appendChild(input);
      wrap.insertAdjacentHTML('beforeend', `<button type="button" class="gate-eye" aria-label="Show the password" aria-pressed="false" onclick="App.toggleGatePassword(this)">${Components.icon('eye', { size: 22 })}</button>`);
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
    // At the table people go by their own names; who they play is the line under it.
    const row = (n, face, under) => `${face}<span class="gate-row-text"><span class="gate-player-name">${esc(n)}</span>${under ? `<span class="gate-player-as">${esc(under)}</span>` : ''}</span><span class="gate-welcome">Welcome</span>`;
    const plays = n => { const as = App.displayName(n); return as !== n ? as : ''; };
    const html = players.map(n => `<button type="button" class="player-choice gate-player" onclick="App.selectPlayer(decodeURIComponent(${Utils.jsArg(n)}))">${row(n, face(byName.get(n), n), plays(n))}</button>`).join('')
      || '<div class="empty empty-centered">No party profiles yet. The DM adds them in Settings › Campaign setup.</div>';
    // Asked again while they are already up (the campaign arrives, then the app starts): left as they are.
    if (grid.dataset.names !== html) { grid.innerHTML = html; grid.dataset.names = html; }
    grid.querySelector('.is-picked')?.classList.remove('is-picked');
    let card = document.getElementById('gateDmCard');
    if (dm && names.includes(dm.name)) {
      if (!card) {
        grid.insertAdjacentHTML('afterend', '<button type="button" class="gate-player gate-dm" id="gateDmCard"></button>');
        card = document.getElementById('gateDmCard');
      }
      card.setAttribute('onclick', `App.selectPlayer(decodeURIComponent(${Utils.jsArg(dm.name)}))`);
      card.classList.remove('is-picked');
      card.innerHTML = row(dm.name, `<span class="gate-face gate-dm-lock" aria-hidden="true">${Components.icon('lock', { size: 18 })}</span>`, App.dmHasPassword(dm) ? 'DM, with their own password' : 'DM');
      card.hidden = false;
    } else if (card) card.hidden = true;
    const dmForm = document.getElementById('playerGateDmForm');
    if (dmForm) dmForm.hidden = true;
  }
  const openPlayers = App.openPlayerGate;
  App.openPlayerGate = function(...args) {
    const out = openPlayers.apply(this, args);
    decoratePlayers();
    // The heading, so nobody's name looks chosen before they choose.
    if (!document.activeElement?.closest?.('#playerGate')) setTimeout(() => document.getElementById('playerGateTitle')?.focus({ preventScroll: true }), 0);
    return out;
  };

  // --- DM password ----------------------------------------------------------------------
  function decorateDmLock() {
    const gate = document.getElementById('dmLockGate');
    if (!gate) return;
    // v46.10: before the cloud copy arrives state is null, and this ran at boot.
    const dm = typeof App.dmRosterEntry === 'function' && typeof state !== 'undefined' && state ? App.dmRosterEntry() : null;
    gate.querySelector('.gate-seat').textContent = dm ? dm.name : 'DM';
    // From inside the app it goes back to whoever was playing, not to the names.
    gate.querySelector('.dm-lock-cancel').textContent = App._dmLockReturn && App._dmLockReturn !== dm?.name ? 'Go back' : 'Back to the names';
  }
  if (typeof App.openDmLock === 'function') {
    const openLock = App.openDmLock;
    App.openDmLock = function(...args) { const out = openLock.apply(this, args); decorateDmLock(); return out; };
  }

  const boot = () => { decorateAccess(); decorateDmLock(); errorWatch('accessError', 'accessPassword'); errorWatch('dmLockError', 'dmLockPassword'); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
