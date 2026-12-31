/* web-v45.7: the campaign bar (design/shell/Main, Day, Switch; design/shared/Sync;
   design/structure step 3 item 1).

   One row at the top of every screen: the campaign's name ▾ · Day N · Anchored
   (only with the Ship module) · the cloud. Each opens its own sheet:
     name   → the campaigns list (Switch board): every campaign on this device's
              registry, New campaign, Campaign setup (DM), Settings, Deleted
              campaigns (dev mode)
     Day    → Pass time (Day board): the date, Pass 1 day · Several days…, the
              Anchored switch (Ship), what passing a day does, the 24-hour
              count, and Set the day directly
     cloud  → what the sync state means and what to do (Sync board)
   The sheets sit UNDER the bar, so the bar stays live while one is open: a
   second tap on the same button keeps its sheet, a tap on another switches,
   and the five-tap easter eggs (the Day pill, the cloud for dev mode) still
   count. Anything a sheet starts in a dialog (Several days…, Set the day,
   Settings) closes the sheet first and opens the app's own Modal.

   Render.topSummary (07) used to draw the old helm rail (Pass 1 Day, Custom,
   days left, the anchor tick box); it now paints the bar instead and keeps
   #topSummary only for an easter-egg mode card. The ship's days-left moves to
   Ship's own strip in v45.8; Helm's Supplies tile already shows it.

   Pass time without the Ship module spends no supplies (step 3 item 4, PLAN
   D27): 10's advanceTime checks App.moduleOn('ship'). */
const CampaignBar = (() => {
  const esc = s => Utils.esc(s);
  const icon = (name, size = 20, label = '') => Components.icon(name, { size, label });
  let open = '';
  let opener = null;
  let sync = { kind: '', text: 'Local', saving: false };

  const shipOn = () => !App.moduleOn || App.moduleOn('ship');
  const calendarOn = () => !App.moduleOn || App.moduleOn('calendar');
  const anchored = () => !!state.settings.scavengeMode;
  const passedIn24h = () => (state.dayPasses || [])
    .filter(p => Date.now() - Date.parse(p.at) < 24 * 3600 * 1000)
    .reduce((s, p) => s + (Number(p.days) || 0), 0);

  // --- the bar itself ------------------------------------------------------
  // The board's bar runs edge to edge; .app pads its children (14px on a
  // phone, 22px wider), so the bar takes that padding back.
  function bleed() {
    const bar = document.querySelector('.campaign-bar');
    const app = bar?.parentElement;
    if (!bar || !app) return;
    const cs = getComputedStyle(app);
    bar.style.marginLeft = `-${parseFloat(cs.paddingLeft) || 0}px`;
    bar.style.marginRight = `-${parseFloat(cs.paddingRight) || 0}px`;
  }
  function paint() {
    bleed();
    const day = Utils.int(state.campaign.currentDay);
    const dayBtn = document.getElementById('cbDay');
    if (dayBtn) {
      const icon0 = dayBtn.querySelector('.cb-day-icon');
      if (icon0 && !icon0.firstChild) icon0.innerHTML = icon('hourglass', 15);
      document.getElementById('cbDayText').textContent = `Day ${day}`;
      const many = passedIn24h() > 1;
      dayBtn.classList.toggle('cb-warn', many);
      dayBtn.setAttribute('aria-label', `Day ${day}, pass time${many ? `. ${passedIn24h()} days passed in the last 24 hours` : ''}`);
    }
    const a = document.getElementById('cbAnchor');
    if (a) {
      a.hidden = !shipOn();
      if (!a.querySelector('svg')) a.insertAdjacentHTML('afterbegin', icon('anchor', 20));
      a.setAttribute('aria-pressed', anchored() ? 'true' : 'false');
      a.title = anchored() ? 'Anchored: time passes without spending supplies' : 'At sea: time spends supplies';
    }
    paintCloud();
    const name = document.getElementById('cbName');
    if (name) name.setAttribute('aria-label', `${Campaign.displayName()}, campaigns`);
    if (open === 'day') renderDay();
    if (open === 'switch') renderSwitch();
  }

  // Five states from the boards, read from what 04 and 05 already report.
  function cloudState() {
    if (sync.saving) return 'saving';
    const t = String(sync.text || '');
    if (sync.kind === 'error') return 'error';
    if (sync.kind === 'waiting') return /offline/i.test(t) ? 'offline' : 'remote';
    if (sync.kind === 'cloud') return 'live';
    return 'local';
  }
  const STATES = {
    live: { name: 'Live', sub: 'Everything is saved and up to date', icon: 'cloud' },
    saving: { name: 'Saving', sub: 'A change is on its way to the cloud', icon: 'cloud' },
    remote: { name: 'Someone else saved', sub: 'Their change is being brought in', icon: 'cloud' },
    offline: { name: 'Offline', sub: 'Changes wait here until you’re back', icon: 'cloud-off' },
    error: { name: 'Couldn’t save', sub: 'Tap the dot for what happened and what to do', icon: 'cloud-off' },
    local: { name: 'This device only', sub: 'No cloud here: changes stay on this device', icon: 'cloud-off' }
  };
  function paintCloud() {
    const pill = document.getElementById('syncPill');
    const slot = pill?.querySelector('.cb-cloud');
    if (!slot) return;
    const s = cloudState();
    if (slot.dataset.state !== s) { slot.dataset.state = s; slot.innerHTML = icon(STATES[s].icon, 20); }
    pill.dataset.state = s;
    if (open === 'sync') renderSync();
  }

  // --- sheets ---------------------------------------------------------------
  // v46.12: a group's channels drop back into the bar when closed (260ms since v46.14); a sheet
  // opened meanwhile cancels the drop.
  let leaveTimer = 0, leaveFx = null, prepTimer = 0, prepped = null;
  // The genie (v46.18, Alex chose "strips"): the list itself squeezes into its button. For
  // the close the sheet is copied into STRIPS bands laid over it; each band is narrowed and
  // moved onto a funnel whose neck is the button (gx centre, gy top, gw half width, in the
  // sheet's pixels) and cut to a trapezoid so the outline stays smooth, while the whole list
  // slides down through the neck and under the bar. The sheet waits, invisible, underneath.
  // Laying out 40 copies costs ~35ms (~140ms on a slow phone), so prep() builds them, hidden,
  // once the sheet has risen; the close only starts the animation.
  const STRIPS = 40, FRAMES = 20;
  const unprep = () => { clearTimeout(prepTimer); if (prepped) { prepped.anims.forEach(a => a.cancel()); prepped.box.remove(); prepped = null; } };
  const sheetKey = r => [r.left, r.top, r.width, r.height].map(v => Math.round(v)).join(',');
  // The neck: the lit button's centre (gx), top (gy) and half width (gw) in the sheet's pixels.
  const neck = sheet => {
    const btn = document.querySelector('.nv-slot.is-on') || document.querySelector('.nv-slot[aria-expanded="true"]');
    const r = sheet.getBoundingClientRect();
    const b = btn ? btn.getBoundingClientRect() : { left: r.left + r.width / 2 - 30, width: 60, top: r.bottom - 40, height: 40 };
    const n = { r, gx: Math.round(b.left + b.width / 2 - r.left), gy: Math.round(b.top + 4 - r.top), gw: Math.round(b.width / 2) };
    n.key = sheetKey(r);
    return n;
  };
  // Builds the strips and their animations, paused on the first frame and invisible.
  const prep = sheet => {
    unprep();
    const n = neck(sheet), { r, gx, gy, gw } = n, w = r.width, h = r.height, sh = h / STRIPS, f = v => v.toFixed(1);
    const box = document.createElement('div');
    box.className = 'cb-genie'; box.setAttribute('aria-hidden', 'true'); box.inert = true;
    box.style.cssText = `position:fixed;left:${r.left}px;top:${r.top}px;width:${w}px;height:${h}px;z-index:145;pointer-events:none;opacity:0;`;
    const copy = sheet.cloneNode(true);
    copy.removeAttribute('id'); copy.querySelectorAll('[id]').forEach(e => e.removeAttribute('id'));
    copy.classList.remove('cb-leaving');
    copy.style.cssText = `position:absolute;left:0;top:0;right:auto;bottom:auto;width:${w}px;height:${h}px;max-height:none;margin:0;transform:none;animation:none;box-shadow:none;`;
    const strips = [];
    for (let i = 0; i < STRIPS; i++) {
      const strip = document.createElement('div');
      strip.style.cssText = `position:absolute;left:0;top:${f(i * sh - 1)}px;width:${w}px;height:${f(sh + 3)}px;overflow:hidden;transform-origin:50% 50%;will-change:transform,clip-path;`;
      const c = copy.cloneNode(true); c.style.top = `${f(1 - i * sh)}px`;
      strip.appendChild(c); box.appendChild(strip); strips.push(strip);
    }
    document.body.appendChild(box);
    box.querySelectorAll('.cb-sheet').forEach(c => { c.scrollTop = sheet.scrollTop; });
    const ramp = (a, z, p) => { const k = Math.min(1, Math.max(0, (p - a) / (z - a))); return k * k * (3 - 2 * k); };
    // the funnel's centre and half width at height y, at progress p
    const at = (y, p) => { const k = ramp(0, .45, p) * Math.pow(Math.min(1, Math.max(0, y / gy)), 2.2); return { c: w / 2 + (gx - w / 2) * k, hw: w / 2 + (gw - w / 2) * k }; };
    const anims = strips.map((strip, i) => {
      const frames = [];
      for (let k = 0; k < FRAMES; k++) {
        const p = k / (FRAMES - 1), d = ramp(.2, 1, p) * gy;
        const y0 = i * sh + d, y1 = y0 + sh, t = at(y0, p), b = at(y1, p);
        // the band is scaled to cover both its edges, then trimmed to the funnel
        const L = Math.min(t.c - t.hw, b.c - b.hw), R = Math.max(t.c + t.hw, b.c + b.hw);
        const cx = (L + R) / 2, sx = Math.max(.001, (R - L) / w);
        const lx = X => f(w / 2 + (X - cx) / sx);
        frames.push({ offset: p, transform: `translate(${f(cx - w / 2)}px, ${f(d)}px) scaleX(${sx.toFixed(4)})`,
          clipPath: `polygon(${lx(t.c - t.hw)}px 0px, ${lx(t.c + t.hw)}px 0px, ${lx(b.c + b.hw)}px 100%, ${lx(b.c - b.hw)}px 100%)`,
          opacity: y0 >= gy ? 0 : 1 });
      }
      const a = strip.animate(frames, { duration: 260, easing: 'cubic-bezier(.35, .55, .4, 1)', fill: 'forwards' });
      a.pause(); a.currentTime = 0;
      return a;
    });
    prepped = { box, anims, n, key: n.key, html: sheet.innerHTML, scroll: sheet.scrollTop };
  };
  // The button is measured when the strips are built: by the close it is pressed (scaled),
  // and it cannot move while the sheet is open.
  const genie = sheet => {
    if (!prepped || prepped.key !== sheetKey(sheet.getBoundingClientRect()) || prepped.html !== sheet.innerHTML || prepped.scroll !== sheet.scrollTop) prep(sheet);
    const { box, anims, n } = prepped; prepped = null;
    box.style.opacity = '1';
    sheet.style.visibility = 'hidden';
    anims.forEach(a => a.play());
    return { box, n, stop() { anims.forEach(a => a.cancel()); box.remove(); sheet.style.visibility = ''; } };
  };
  const calm = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  function show(kind, html, label) {
    const sheet = document.getElementById('cbSheet');
    clearTimeout(leaveTimer); if (leaveFx) { leaveFx.stop(); leaveFx = null; } unprep(); sheet.inert = false; document.getElementById('cbBackdrop').classList.remove('cb-leaving');
    sheet.className = `cb-sheet cb-sheet-${kind}`;
    sheet.setAttribute('aria-label', label);
    sheet.innerHTML = html;
    sheet.hidden = false;
    document.getElementById('cbBackdrop').hidden = false;
    document.body.classList.add('cb-sheet-open');
    if (kind === 'switch') {
      const bar = document.querySelector('.campaign-bar');
      // v45.9: on a desktop the bar is hidden; drop from the sidebar button.
      const anchor = bar && bar.offsetHeight ? bar : (opener && opener.getBoundingClientRect ? opener : null);
      const r = anchor ? anchor.getBoundingClientRect() : null;
      sheet.style.top = `${r ? Math.max(0, r.bottom) + 8 : 64}px`;
      // From 580px it is a 420px card under the name (56's media rule).
      sheet.style.left = r && window.innerWidth >= 580 ? `${Math.round(r.left) + (anchor === bar ? 12 : 0)}px` : '';
    } else if (kind === 'channels') {
      // v45.8: a group's channels rise from the bottom bar, which stays live
      // above the backdrop (56 lifts it while a sheet is open).
      const nav = document.querySelector('.bottom-nav');
      sheet.style.top = ''; sheet.style.left = '';
      sheet.style.bottom = `${nav ? Math.max(0, window.innerHeight - nav.getBoundingClientRect().top) + 8 : 88}px`;
      // v46.18: once it has risen (320ms), build the genie's strips while nothing is moving.
      if (!calm()) prepTimer = setTimeout(() => {
        const go = () => { if (open === 'channels' && !sheet.hidden) prep(sheet); };
        if (window.requestIdleCallback) requestIdleCallback(go, { timeout: 400 }); else go();
      }, 360);
    } else { sheet.style.top = ''; sheet.style.left = ''; }
    if (kind !== 'channels') sheet.style.bottom = '';
  }
  function setExpanded() {
    [['cbName', 'switch'], ['cbDay', 'day'], ['syncPill', 'sync']].forEach(([id, k]) => {
      document.getElementById(id)?.setAttribute('aria-expanded', open === k ? 'true' : 'false');
    });
  }
  function focusFirst() {
    const first = document.querySelector('#cbSheet button, #cbSheet a[href], #cbSheet input');
    if (first) { try { first.focus({ preventScroll: true }); } catch (e) { first.focus(); } }
  }

  function renderDay() {
    const day = Utils.int(state.campaign.currentDay);
    const dated = calendarOn() && !(Calendar.isSimple && Calendar.isSimple());
    const head = dated
      ? `<div class="cb-kicker">Campaign day ${day} · ${esc(Calendar.weekday(day).name)}</div><h2 class="cb-date">${esc(Calendar.formatAR(day))}</h2>`
      : `<h2 class="cb-date">Day ${day}</h2>`;
    const lines = [];
    const crafting = App.partOn ? App.partOn('calendar', 'crafting') : true;
    const holdings = !App.moduleOn || App.moduleOn('holdings');
    const others = [crafting && 'crafting', holdings && 'holdings'].filter(Boolean);
    const othersText = others.length ? others.join(' and ').replace(/^./, c => c.toUpperCase()) : '';
    if (shipOn()) {
      const crew = Utils.n(state.ship.currentCrew), burn = Rules.dailySupplyBurn();
      const plain = burn === Math.round(crew / 10);
      lines.push(anchored()
        ? 'Anchored: no supplies are spent.'
        : `At sea, ${crew} crew eat <b>${burn} ${burn === 1 ? 'supply' : 'supplies'} a day</b>${plain ? ' (1 for every 10 crew)' : ''}.`);
      if (othersText) lines.push(`${othersText} move on either way.`);
    } else lines.push(othersText ? `${othersText} move on.` : `Day ${day + 1} begins.`);
    const n24 = passedIn24h();
    const passes = n24 > 0
      ? `<div class="cb-passes${n24 > 1 ? ' is-warn' : ''}">${n24 > 1 ? icon('triangle-alert', 16) : ''}<span>${n24} day${n24 === 1 ? '' : 's'} passed in the last 24 hours.</span><button type="button" class="cb-link" onclick="CampaignBar.run('Forms.dayPassLog')">Who passed them</button></div>`
      : '';
    const anchor = shipOn()
      ? `<label class="cb-anchored">${icon('anchor', 22)}<span class="cb-anchored-text"><span class="cb-anchored-name">Anchored</span><span class="cb-anchored-sub">Time passes without spending supplies</span></span><input type="checkbox" id="cbAnchoredBox" ${anchored() ? 'checked' : ''} onchange="CampaignBar.setAnchored(this.checked)"></label>`
      : '';
    show('day', `<span class="cb-grabber" aria-hidden="true"></span>
      <div>${head}</div>
      <div class="cb-actions"><button type="button" class="cb-btn cb-primary" id="cbPassOne" onclick="CampaignBar.passDays(1)">Pass 1 day</button><button type="button" class="cb-btn" onclick="CampaignBar.run('Forms.customTime')">Several days…</button></div>
      ${anchor}
      <div class="cb-lines">${lines.map(l => `<span>${l}</span>`).join('')}</div>
      ${passes}
      <button type="button" class="cb-link cb-fix" onclick="CampaignBar.run('Forms.setCampaignTime')">Set the day directly (to fix a mistake)</button>`, 'Pass time');
  }

  const PALETTE = ['#8fb3a0', '#c79a8a', '#a9a3c9', '#d4b483', '#9fb7cf', '#c9a3b5'];
  const tint = slug => { let h = 0; for (const ch of String(slug)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return PALETTE[h % PALETTE.length]; };
  function renderSwitch() {
    const current = Campaign.slug;
    const dm = App.isDM && App.isDM();
    const dev = typeof devMode !== 'undefined' && devMode;
    const modules = (App.GROUPS || []).filter(g => g.module && App.moduleOn(g.module)).map(g => g.label);
    const you = [App.displayName ? App.displayName(state.settings.playerName) : state.settings.playerName, dm ? 'DM' : ''].filter(Boolean).join(' · ');
    const rows = Campaign.registry().map(r => {
      const on = r.slug === current;
      const name = r.name || r.slug;
      const sub = on ? [you, modules.length ? modules.join(', ') : 'Core only'].filter(Boolean).join(' · ') : PartyLock.on() && PartyLock.seat(r.slug) ? 'Opens straight away' : 'Opens with its own password';
      const initial = name.replace(/^the\s+/i, '').charAt(0).toUpperCase() || '?';
      return `<button type="button" class="cb-camp${on ? ' is-on' : ''}" ${on ? 'aria-current="true"' : ''} onclick="${on ? 'CampaignBar.close()' : `App.chooseCampaign(decodeURIComponent(${Utils.jsArg(r.slug)}))`}">
        <span class="cb-camp-badge" style="background:${on ? '#c18a2a' : tint(r.slug)}" aria-hidden="true">${esc(initial)}</span>
        <span class="cb-camp-text"><span class="cb-camp-name">${esc(name)}</span><span class="cb-camp-sub">${esc(sub)}</span></span>
        ${on ? '<span class="cb-camp-on">Open now</span>' : ''}</button>`;
    }).join('');
    const row = (ic, label, sub, call, tag) => `<button type="button" class="cb-row" onclick="CampaignBar.run('${call}')">${icon(ic, 22)}<span class="cb-row-text"><span class="cb-row-name">${label}</span><span class="cb-row-sub">${sub}</span></span>${tag ? `<span class="cb-tag">${tag}</span>` : ''}</button>`;
    show('switch', `<div class="cb-heading">Your campaigns</div>
      <div class="cb-camps">${rows}</div>
      <button type="button" class="cb-camp cb-new" onclick="CampaignBar.run('Forms.createCampaign')"><span class="cb-camp-badge cb-plus" aria-hidden="true">${icon('plus', 18)}</span><span class="cb-camp-name">New campaign</span></button>
      <div class="cb-rule" aria-hidden="true"></div>
      ${dm ? row('settings', 'Campaign setup', 'Modules, Codex categories, calendar', 'Forms.campaignAdmin', 'DM') : ''}
      ${row('users', 'Settings', 'Your profile, this device, sign out', 'CampaignBar.settings', '')}
      ${dev && typeof Forms.deletedCampaigns === 'function' ? row('trash-2', 'Deleted campaigns', 'Kept 30 days in the cloud, then gone', 'Forms.deletedCampaigns', 'Dev') : ''}`, 'Campaigns');
  }

  const ago = iso => {
    const t = Date.parse(iso || '');
    if (!Number.isFinite(t)) return '';
    const mins = Math.max(0, Math.round((Date.now() - t) / 60000));
    if (mins < 1) return 'just now';
    if (mins < 60) return `${mins} minute${mins === 1 ? '' : 's'} ago`;
    const hrs = Math.round(mins / 60);
    if (hrs < 48) return `${hrs} hour${hrs === 1 ? '' : 's'} ago`;
    return `${Math.round(hrs / 24)} days ago`;
  };
  function renderSync() {
    const s = cloudState();
    const ahead = !!state.meta?.localAhead;
    const dm = App.isDM && App.isDM();
    const text = {
      live: ['Everything is saved', 'Everyone sees the same campaign. Changes from the others come in on their own.'],
      saving: ['Saving', 'A change is on its way to the cloud. Keep going; nothing waits for it.'],
      remote: ['Someone else saved', 'Their change comes in when you close what you’re editing, or now.'],
      offline: ['Offline', 'Changes made here are safe on this device and go to the cloud as soon as it’s back online. Everyone else sees them then.'],
      error: ['Couldn’t save', `The last save didn’t reach the cloud (${esc(sync.text || 'sync error')}). Your change is still on this device; try again, and if it keeps failing, check the connection.`],
      local: ['This device only', 'This copy of the app isn’t connected to the cloud, so changes stay here.']
    }[s];
    const waiting = s === 'offline' || s === 'error'
      ? (ahead ? 'Changes are waiting on this device' : 'Nothing is waiting to be saved')
      : STATES[s].sub;
    const actions = [];
    if (s === 'offline' || s === 'error') actions.push(['Try again now', 'CampaignBar.retry', true]);
    if (s === 'remote') actions.push(['Bring it in now', 'CampaignBar.pull', true]);
    if (s === 'live') actions.push(['Check for changes', 'CampaignBar.pull', false]);
    if (dm && s !== 'local') actions.push(['What changed', 'App.openLog', false]);
    const legend = ['live', 'saving', 'remote', 'offline', 'error'].map(k => `<div class="cb-state${k === s ? ' is-now' : ''}" data-state="${k}"><span class="cb-dot" aria-hidden="true"></span><span><span class="cb-state-name">${STATES[k].name}</span><span class="cb-state-sub">${STATES[k].sub}</span></span>${k === s ? '<span class="sr-only">(now)</span>' : ''}</div>`).join('');
    const last = ago(state.meta?.cloudUpdatedAt);
    show('sync', `<span class="cb-grabber" aria-hidden="true"></span>
      <div class="cb-sync-head" data-state="${s}"><span class="cb-sync-badge" aria-hidden="true">${icon(STATES[s].icon, 22)}</span><span><h2 class="cb-sync-title">${text[0]}</h2><span class="cb-sync-sub">${esc(waiting)}</span></span></div>
      <p class="cb-sync-body">${text[1]}</p>
      ${actions.length ? `<div class="cb-actions">${actions.map(([l, c, p]) => `<button type="button" class="cb-btn${p ? ' cb-primary' : ''}" onclick="CampaignBar.run('${c}')">${l}</button>`).join('')}</div>` : ''}
      <div class="cb-heading">What the dot means</div>
      <div class="cb-legend">${legend}</div>
      ${last && s !== 'local' ? `<div class="cb-last">Last saved to the cloud ${esc(last)}</div>` : ''}`, 'Sync');
  }

  // --- public ---------------------------------------------------------------
  const api = {
    paint,
    isOpen: () => !!open,
    current: () => open,
    // v45.8: another part of the shell (111's channel sheet) opens its own
    // content in the same sheet, with the same Escape, Back and focus rules.
    openSheet(kind, html, label, btn) {
      if (document.getElementById('modalBackdrop')?.classList.contains('active')) Modal.close();
      if (!open) opener = btn || document.activeElement;
      open = kind;
      show(kind, html, label);
      setExpanded();
      focusFirst();
    },
    cloudState,
    toggle(kind, btn) {
      // A second tap on the same button keeps its sheet (the five-tap eggs
      // land here); a tap on another button switches sheets.
      if (open === kind) return;
      if (document.getElementById('modalBackdrop')?.classList.contains('active')) Modal.close();
      if (!open) opener = btn || document.activeElement;
      open = kind;
      if (kind === 'day') renderDay();
      else if (kind === 'switch') renderSwitch();
      else renderSync();
      setExpanded();
      focusFirst();
    },
    close({ restoreFocus = true } = {}) {
      if (!open) return;
      open = '';
      const sheet = document.getElementById('cbSheet');
      const backdrop = document.getElementById('cbBackdrop');
      const hide = () => { if (leaveFx) { leaveFx.stop(); leaveFx = null; } unprep(); sheet.hidden = true; sheet.innerHTML = ''; ['--gx', '--gy', '--gw'].forEach(k => sheet.style.removeProperty(k)); sheet.classList.remove('cb-leaving'); backdrop.hidden = true; backdrop.classList.remove('cb-leaving'); };
      clearTimeout(leaveTimer);
      if (sheet.classList.contains('cb-sheet-channels') && !sheet.hidden && !calm()) {
        // v46.16 (Alex: "shrinking, not sucked"): a genie, the sheet poured into its button.
        // v46.17 rounded it; v46.18 squeezes the list itself (genie(), above). --gx is the
        // button's centre, --gy its top and --gw its half width, in the sheet's own pixels.
        try { leaveFx = genie(sheet); } catch (e) { leaveFx = null; document.querySelectorAll('.cb-genie').forEach(g => g.remove()); sheet.style.visibility = ''; }
        const { gx, gy, gw } = leaveFx ? leaveFx.n : neck(sheet);
        sheet.style.setProperty('--gx', `${gx}px`);
        sheet.style.setProperty('--gy', `${gy}px`);   // the neck sits at the button's top edge, so the pour shows
        sheet.style.setProperty('--gw', `${gw}px`);
        sheet.classList.add('cb-leaving'); backdrop.classList.add('cb-leaving');
        sheet.inert = true;
        leaveTimer = setTimeout(() => { sheet.inert = false; hide(); }, 260);
      } else hide();
      document.body.classList.remove('cb-sheet-open');
      setExpanded();
      const back = opener; opener = null;
      if (restoreFocus && back && document.contains(back) && typeof back.focus === 'function') back.focus();
    },
    // Close the sheet, then run the named function (a dialog opens in Modal).
    run(path) {
      api.close({ restoreFocus: false });
      // App, Forms, Store and CampaignBar are top-level consts, not window
      // properties, so the first name is looked up in the global scope.
      const [root, ...rest] = path.split('.');
      const base = root === 'CampaignBar' ? api : Function(`return typeof ${root} === 'undefined' ? undefined : ${root}`)();
      let owner = base, fn = base;
      for (const k of rest) { owner = fn; fn = fn ? fn[k] : undefined; }
      if (typeof fn === 'function') fn.call(owner);
    },
    settings() { App.go('more'); },
    async passDays(n) {
      api.close();
      await Actions.advanceTime(n);
    },
    setAnchored(on) { App.toggleScavengeMode(!!on); },
    toggleAnchored() { App.toggleScavengeMode(!anchored()); },
    retry() { Store.saveCloud(); },
    pull() { Store.pullCloud({ silent: false }); },
    noteSync(kind, text) { sync.kind = kind || ''; sync.text = text || ''; paintCloud(); }
  };

  // --- wiring ---------------------------------------------------------------
  Render.topSummary = function() {
    const overlay = App.effectiveUiOverlay ? App.effectiveUiOverlay() : '';
    const card = App.uiOverlayModeCard ? App.uiOverlayModeCard(overlay) : '';
    const slot = document.getElementById('topSummary');
    if (slot) { slot.innerHTML = card; slot.hidden = !card; }
    paint();
  };
  const updatePill = App.updateSyncPill.bind(App);
  App.updateSyncPill = function(kind, text) {
    updatePill(kind, text);
    // 05 rewrites the class (and normalises Offline): read what it settled
    // on, then put the bar's own class back.
    const pill = document.getElementById('syncPill');
    const settled = String(pill?.className || '').replace(/\bsync-pill\b/, '').trim();
    pill?.classList.add('cb-sync');
    api.noteSync(settled, document.getElementById('syncText')?.textContent || text);
  };
  const saveNow = Store._saveCloudNow.bind(Store);
  Store._saveCloudNow = async function(...args) {
    const live = typeof cloudReady !== 'undefined' && cloudReady;
    if (live) { sync.saving = true; paintCloud(); }
    try { return await saveNow(...args); }
    finally { if (live) { sync.saving = false; paintCloud(); } }
  };
  window.addEventListener('resize', bleed, { passive: true });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && open) { e.preventDefault(); api.close(); }
  });
  return api;
})();
