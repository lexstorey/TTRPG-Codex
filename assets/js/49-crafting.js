/*
  49-crafting.js — v41.80  Crafting

  A crafting TIMER, not a crafting system. D&D Beyond owns the rules and the
  materials; this tracks days worked and tells you when something is ready.

  HOW A PROJECT WORKS
  -------------------
  You give it a name, a magic tier, the number of days it takes and, if someone
  is helping, a tick that halves them. Days are logged by hand with + Days,
  because people do not craft every day — or, if a project has "count every day"
  ticked, each day passed on the helm rail counts itself.

  When the days are in, the card turns gold and the item can be CLAIMED by a
  player (it lands in their Player Items at the tier it was built at) or sent to
  SHIP LOOT. Either way the project moves to Finished, keeping who made it, what
  it cost and how long it took.

  Everyone can create and tick their own projects; who created each one is
  recorded. Only the DM can delete somebody else's.

  The calendar gets the projected finish date, worked out from the days left, so
  the Crafting block on that screen answers "when is my sword ready?" without
  duplicating anything into a calendar event.
*/
(() => {
  'use strict';

  const SCREEN = 'crafting';
  const esc = s => Utils.esc(s);
  const list = () => (state.crafting = Array.isArray(state.crafting) ? state.crafting : []);
  const byId = id => list().find(p => String(p.id) === String(id)) || null;
  const me = () => state.settings.playerName || '';
  // v41.86: anyone can edit or abandon any project. Crafting is a shared table
  // job — someone rolls, someone else logs it — and the crafter is still
  // recorded on the card either way.
  const canManage = () => true;

  /* v41.87: assistants, not a halving tick. Characters combine their efforts,
     so the time is divided by the NUMBER OF CHARACTERS working on it — the
     crafter plus their assistants. Normally one assistant; the DM may allow
     more. Rounded up, so 50 days between three is 17, not 16.66.
     `help: true` from before this is read as a single assistant, which is what
     halving meant, so old projects keep the same number of days. */
  App.craftCrafters = p => {
    const assistants = p && p.assistants !== undefined
      ? Math.max(0, Utils.int(p.assistants, 0))
      : (p?.help ? 1 : 0);
    return 1 + assistants;
  };
  App.craftDaysNeeded = p => {
    const raw = Math.max(1, Utils.int(p?.days, 1));
    return Math.max(1, Math.ceil(raw / App.craftCrafters(p)));
  };

  // The 5e crafting table. Picking a tier fills these in; both stay editable.
  const CRAFT_TABLE = Object.freeze({
    common:      { days: 5,   cost: 50 },
    uncommon:    { days: 10,  cost: 200 },
    rare:        { days: 50,  cost: 2000 },
    'very-rare': { days: 125, cost: 20000 },
    legendary:   { days: 250, cost: 100000 }
  });
  App.craftDefaultsFor = tier => CRAFT_TABLE[String(tier || '')] || null;
  App.craftDaysLeft = p => Math.max(0, App.craftDaysNeeded(p) - Math.max(0, Utils.int(p?.daysWorked, 0)));
  App.craftDone = p => p && p.status !== 'finished' && App.craftDaysLeft(p) === 0;
  App.craftActive = () => list().filter(p => p.status !== 'finished');
  App.craftFinished = () => list().filter(p => p.status === 'finished');
  // Worked out, never stored: the day it is ready if it is worked on daily
  // from today onward.
  App.craftFinishDay = p => Utils.int(state.campaign?.currentDay, 0) + App.craftDaysLeft(p);

  const rarityChip = p => {
    const meta = More.rarityMeta(p.rarity || 'mundane');
    return `<span class="chip craft-rarity ${esc(meta.cls)}">${esc(meta.label)}</span>`;
  };

  // ---- the screen ----------------------------------------------------------
  const projectCard = p => {
    const needed = App.craftDaysNeeded(p);
    const worked = Math.max(0, Math.min(needed, Utils.int(p.daysWorked, 0)));
    const left = App.craftDaysLeft(p);
    const pct = needed ? Math.round((worked / needed) * 100) : 0;
    const ready = App.craftDone(p);
    const finished = p.status === 'finished';
    const mine = canManage(p);
    return `<article class="card craft-card${ready ? ' is-ready' : ''}${finished ? ' is-finished' : ''}">
      <div class="craft-head">
        <div class="craft-title">${esc(p.name || 'Unnamed project')}</div>
        <div class="craft-chips">${rarityChip(p)}${App.craftCrafters(p) > 1 ? `<span class="chip">${App.craftCrafters(p)} crafters</span>` : ''}${p.auto ? '<span class="chip">Auto</span>' : ''}</div>
      </div>
      <div class="craft-meta">${esc(App.displayName(p.crafter) || p.crafter || 'Unknown crafter')}${p.cost ? ` · ${esc(Utils.gp ? Utils.gp(p.cost) : `${p.cost} gp`)}` : ''}${p.createdDay ? ` · started day ${esc(p.createdDay)}` : ''}</div>
      ${p.notes ? `<p class="craft-notes">${esc(p.notes)}</p>` : ''}
      ${finished
        ? `<div class="craft-done-line">${p.claimedBy ? `Claimed by ${esc(App.displayName(p.claimedBy) || p.claimedBy)}` : 'Sent to ship loot'}${p.finishedDay ? ` on day ${esc(p.finishedDay)}` : ''}</div>`
        : `<div class="craft-bar" role="img" aria-label="${worked} of ${needed} days worked"><span style="width:${pct}%"></span></div>
           <div class="craft-progress"><span>${worked} / ${needed} days worked</span><span>${pct}%</span></div>
           <div class="craft-sub">${App.craftCrafters(p) > 1 ? `${Math.max(1, Utils.int(p.days, 1))} days split between ${App.craftCrafters(p)} \u00b7 ` : ''}${ready ? 'Ready to claim' : `${left} day${left === 1 ? '' : 's'} left \u00b7 ready day ${App.craftFinishDay(p)} if worked daily`}</div>`}
      ${finished ? '' : ready
        ? `<div class="craft-actions">
             <button class="button" onclick="Forms.claimCraft('${esc(p.id)}')">Claim…</button>
             <button class="button secondary" onclick="Actions.craftToShipLoot('${esc(p.id)}')">To ship loot</button>
             ${mine ? `<button class="button small secondary" onclick="Forms.craftProject('${esc(p.id)}')">Edit</button>` : ''}
           </div>`
        : `<div class="craft-actions">
             <input type="number" inputmode="numeric" min="1" value="1" id="craftDays_${esc(p.id)}" aria-label="Days to add to ${esc(p.name || 'project')}" class="craft-day-input">
             <button class="button" onclick="Actions.addCraftDays('${esc(p.id)}')">+ Days</button>
             ${mine ? `<button class="button small secondary" onclick="Forms.craftProject('${esc(p.id)}')">Edit</button>
             <button class="button small danger" onclick="Actions.abandonCraftConfirm('${esc(p.id)}')">Abandon</button>` : ''}
           </div>`}
    </article>`;
  };

  Render.crafting = function() {
    const root = document.getElementById('screen-crafting');
    if (!root) return;
    const active = App.craftActive();
    const ready = active.filter(App.craftDone);
    const finished = App.craftFinished().slice().reverse();
    root.innerHTML = `<section class="screen-head">
        <div class="section-title"><h2>Crafting</h2></div>
        <div class="summary-strip">
          ${Components.metric('In progress', active.length - ready.length, 'projects')}
          ${Components.metric('Ready', ready.length, 'to claim')}
          ${Components.metric('Finished', finished.length, 'all time')}
        </div>
        <div class="button-row"><button class="button primary" onclick="Forms.craftProject()">New project</button></div>
      </section>
      <section class="craft-grid">
        ${active.length ? active.map(projectCard).join('') : '<div class="empty">No projects on the go. Start one and tick days off as you work.</div>'}
      </section>
      ${finished.length ? `<details class="card craft-finished-board">
        <summary class="section-title"><h3>Finished</h3><span class="hint">${finished.length}</span></summary>
        <div class="craft-grid">${finished.map(projectCard).join('')}</div>
      </details>` : ''}`;
  };

  // ---- create / edit -------------------------------------------------------
  Forms.craftProject = function(id = '') {
    const p = id ? byId(id) : { name:'', rarity:'', days:0, assistants:0, auto:false, cost:0, notes:'', crafter: me() };
    if (id && !p) return;
    const rarities = [['mundane','Mundane'],['common','Common'],['uncommon','Uncommon'],['rare','Rare'],['very-rare','Very Rare'],['legendary','Legendary'],['artifact','Artifact']];
    const crafters = App.playerNames().map(n =>
      `<option value="${esc(n)}"${String(p.crafter || me()) === n ? ' selected' : ''}>${esc(App.displayName(n) || n)}</option>`).join('');
    Modal.open(id ? 'Edit project' : 'New project', `<div class="modal-form-grid">
      <div class="span-2"><label for="craftName">Item</label><input id="craftName" value="${esc(p.name || '')}" placeholder="e.g. +1 Cutlass" autocomplete="off" autocapitalize="words" maxlength="80"></div>
      <div class="span-2"><label for="craftRarity">Magic tier</label><select id="craftRarity" onchange="Forms.craftRarityChanged(this)">${[['', 'Pick a tier…']].concat(rarities).map(([v, l]) => `<option value="${v}"${String(p.rarity || '') === v ? ' selected' : ''}>${l}</option>`).join('')}</select>
        <div class="field-help">Picking a tier fills in the days and cost below. Change either if your table does it differently.</div></div>
      <div><label for="craftDaysNeeded">Days to complete</label><input id="craftDaysNeeded" type="number" inputmode="numeric" min="1" value="${esc(Utils.int(p.days, 0) || '')}" oninput="this.dataset.touched='1'; Forms.craftSplitNote()"></div>
      <div><label for="craftCost">Cost (gp)</label><input id="craftCost" type="number" inputmode="numeric" min="0" value="${esc(Utils.int(p.cost, 0) || '')}" oninput="this.dataset.touched='1'"></div>
      <div><label for="craftCrafter">Crafter</label><select id="craftCrafter">${crafters}</select></div>
      <div><label for="craftAssistants">Assistants</label><input id="craftAssistants" type="number" inputmode="numeric" min="0" max="20" value="${esc(App.craftCrafters(p) - 1)}" oninput="Forms.craftSplitNote()">
        <div class="field-help">Everyone working on it splits the days. Normally one assistant; the DM may allow more.</div></div>
      <label class="check-row span-2"><input id="craftAuto" type="checkbox" ${p.auto ? 'checked' : ''}>Work on this every day \u2014 days tick off by themselves as time passes</label>
      <div class="span-2"><label for="craftNotes">Notes</label><textarea id="craftNotes" rows="3" maxlength="2000">${esc(p.notes || '')}</textarea></div>
      <div class="span-2 row-sub">Days worked are kept as you log them, so changing the total later never loses the work already done.</div>
      <div class="span-2 row-sub" id="craftSplitNote"></div>
    </div><div class="form-actions">
      <button class="button primary" onclick="Actions.saveCraftProject('${esc(id)}')">${id ? 'Save project' : 'Start project'}</button>
      ${id && canManage(p) ? `<button class="button danger" onclick="Actions.abandonCraftConfirm('${esc(id)}')">Abandon</button>` : ''}
      <button class="button secondary" onclick="Modal.close()">Cancel</button>
    </div>`);
    Forms.craftSplitNote();
  };

  // Fills the two numbers from the tier, unless they have been typed in by
  // hand in this form — the same "leave what they touched alone" rule the
  // Consumable box uses.
  Forms.craftRarityChanged = function(sel) {
    const defaults = App.craftDefaultsFor(sel?.value);
    const days = document.getElementById('craftDaysNeeded');
    const cost = document.getElementById('craftCost');
    if (defaults) {
      if (days && !days.dataset.touched) days.value = defaults.days;
      if (cost && !cost.dataset.touched) cost.value = defaults.cost;
    }
    Forms.craftSplitNote();
  };
  // Says what the assistants actually buy, in days, as the numbers change.
  Forms.craftSplitNote = function() {
    const note = document.getElementById('craftSplitNote');
    if (!note) return;
    const raw = Math.max(0, Utils.int(document.getElementById('craftDaysNeeded')?.value, 0));
    const crafters = 1 + Math.max(0, Utils.int(document.getElementById('craftAssistants')?.value, 0));
    note.textContent = raw && crafters > 1
      ? `${raw} days split between ${crafters} crafters is ${Math.max(1, Math.ceil(raw / crafters))} days each.`
      : '';
  };

  Actions.saveCraftProject = async function(id = '') {
    const name = String(document.getElementById('craftName')?.value || '').trim().slice(0, 80);
    if (!name) return Forms.flagField('craftName', 'Give it a name.');
    if (!String(document.getElementById('craftRarity')?.value || '')) {
      return Forms.flagField('craftRarity', 'Pick a tier — it fills in the days and cost.');
    }
    const days = Utils.int(document.getElementById('craftDaysNeeded')?.value, 0);
    if (days < 1) return Forms.flagField('craftDaysNeeded', 'At least 1 day.');
    const existing = id ? byId(id) : null;
    if (id && !existing) return;
    const p = existing || { id: Utils.uid('craft'), daysWorked: 0, status: 'active', createdDay: Utils.int(state.campaign?.currentDay, 0) };
    Object.assign(p, {
      name, days,
      rarity: String(document.getElementById('craftRarity')?.value || 'uncommon'),
      crafter: String(document.getElementById('craftCrafter')?.value || me()),
      cost: Math.max(0, Utils.int(document.getElementById('craftCost')?.value, 0)),
      assistants: Math.max(0, Utils.int(document.getElementById('craftAssistants')?.value, 0)),
      auto: !!document.getElementById('craftAuto')?.checked,
      notes: String(document.getElementById('craftNotes')?.value || '').trim().slice(0, 2000)
    });
    delete p.help;                       // v41.87: superseded by assistants
    if (!existing) list().push(p);
    Modal.close();
    await Actions.commit(existing ? 'Edited crafting project' : 'Started crafting project', { name });
  };

  // ---- logging days --------------------------------------------------------
  Actions.addCraftDays = async function(id) {
    const p = byId(id);
    if (!p) return;
    const input = document.getElementById(`craftDays_${id}`);
    const add = Math.max(1, Utils.int(input?.value, 1));
    p.daysWorked = Math.max(0, Utils.int(p.daysWorked, 0)) + add;
    const left = App.craftDaysLeft(p);
    await Actions.commit('Logged crafting days', { name: p.name });
    App.toast(left ? `${add} day${add === 1 ? '' : 's'} on ${p.name} — ${left} to go.` : `${p.name} is ready to claim.`);
  };

  // Called from Actions.advanceTime for projects with "count every day" on.
  App.craftAutoAdvance = function(days) {
    const n = Math.max(0, Utils.int(days, 0));
    if (!n) return 0;
    let touched = 0;
    App.craftActive().forEach(p => {
      if (!p.auto || App.craftDaysLeft(p) === 0) return;
      p.daysWorked = Math.max(0, Utils.int(p.daysWorked, 0)) + n;
      touched++;
    });
    return touched;
  };

  // ---- finishing -----------------------------------------------------------
  Forms.claimCraft = function(id) {
    const p = byId(id);
    if (!p) return;
    const opts = App.playerNames().map(n =>
      `<option value="${esc(n)}"${String(p.crafter || '') === n ? ' selected' : ''}>${esc(App.displayName(n) || n)}</option>`).join('');
    Modal.open(`Claim ${p.name || 'item'}`, `<div class="form-grid">
      <div class="row-sub">It lands in that player's items at <b>${esc(More.rarityMeta(p.rarity || 'mundane').label)}</b>, and the project moves to Finished.</div>
      <div><label for="claimWho">Goes to</label><select id="claimWho">${opts}</select></div>
    </div><div class="form-actions">
      <button class="button primary" onclick="Actions.claimCraft('${esc(id)}')">Claim it</button>
      <button class="button secondary" onclick="Modal.close()">Cancel</button>
    </div>`);
  };

  const finish = (p, extra) => {
    Object.assign(p, { status: 'finished', finishedDay: Utils.int(state.campaign?.currentDay, 0) }, extra);
  };

  Actions.claimCraft = async function(id) {
    const p = byId(id);
    if (!p) return;
    const owner = String(document.getElementById('claimWho')?.value || p.crafter || me());
    state.playerItems = state.playerItems || [];
    state.playerItems.push({
      id: Utils.uid('pitem'), owner, name: p.name || 'Crafted item', type: 'Other',
      rarity: p.rarity || 'mundane', price: Math.max(0, Utils.int(p.cost, 0)), qty: 1,
      note: `Crafted by ${App.displayName(p.crafter) || p.crafter || 'someone'}.`
    });
    finish(p, { claimedBy: owner });
    Modal.close();
    await Actions.commit('Claimed crafted item', { name: p.name, owner });
    App.toast(`${p.name} is now in ${App.displayName(owner) || owner}'s items.`);
  };

  Actions.craftToShipLoot = async function(id) {
    const p = byId(id);
    if (!p) return;
    state.loot = state.loot || [];
    state.loot.push({
      id: Utils.uid('loot'), name: p.name || 'Crafted item', type: 'Other',
      rarity: p.rarity || 'mundane', price: Math.max(0, Utils.int(p.cost, 0)), qty: 1,
      note: `Crafted by ${App.displayName(p.crafter) || p.crafter || 'someone'}.`
    });
    finish(p, { claimedBy: '' });
    await Actions.commit('Crafted item to ship loot', { name: p.name });
    App.toast(`${p.name} added to ship loot.`);
  };

  Actions.abandonCraftConfirm = async function(id) {
    const p = byId(id);
    if (!p) return;
    if (!await App.confirmSheet({
      title: `Abandon “${p.name}”?`,
      body: `${Math.max(0, Utils.int(p.daysWorked, 0))} day${Utils.int(p.daysWorked, 0) === 1 ? '' : 's'} of work goes with it.`,
      note: 'Materials are not tracked here, so nothing is refunded — settle that at the table.',
      confirmLabel: 'Abandon project'
    })) return;
    state.crafting = list().filter(x => String(x.id) !== String(id));
    Modal.close();
    await Actions.commit('Abandoned crafting project', { name: p.name });
  };

  // ---- the calendar side ---------------------------------------------------
  // Wrapped, not edited. Projected finishes are worked out from the days left,
  // so nothing is duplicated into a calendar event and nothing drifts.
  const calendarInner = Render.calendar;
  Render.calendar = function() {
    calendarInner.apply(this, arguments);
    const root = document.getElementById('screen-calendar');
    if (!root || root.querySelector('.craft-calendar-board')) return;
    const active = App.craftActive();
    if (!active.length) return;
    const rows = active.slice()
      .sort((a, b) => App.craftDaysLeft(a) - App.craftDaysLeft(b))
      .map(p => {
        const left = App.craftDaysLeft(p);
        return `<button type="button" class="lrow craft-cal-row" onclick="App.go('crafting')">
          <span class="lrow-main"><span class="lrow-title">${esc(p.name || 'Project')}</span>
            <span class="lrow-sub">${esc(App.displayName(p.crafter) || p.crafter || '')} · ${left ? `${left} day${left === 1 ? '' : 's'} of work left` : 'ready to claim'}</span></span>
          <span class="lrow-end"><span class="chip${left ? '' : ' ok'}">${left ? `Day ${App.craftFinishDay(p)}` : 'Ready'}</span></span>
        </button>`;
      }).join('');
    root.insertAdjacentHTML('beforeend', `<section class="card craft-calendar-board">
      <div class="section-title"><h3>Crafting</h3><span class="hint">projected finish</span></div>
      <div class="lrow-list">${rows}</div>
      <div class="rule-note compact-rule">Worked out from the days still to do, assuming work every day from today. Logging days moves these.</div>
    </section>`);
  };

  // ---- screen and nav registration ----------------------------------------
  App.NAV_DEFS[SCREEN] = {
    label: 'Crafting', screen: SCREEN,
    icon: '<path d="M14 3l7 7-3 3-7-7z"></path><path d="M11 6L4 13v7h7l7-7"></path>'
  };
  // Put it beside the other campaign screens in every layout, the way Favour
  // adds itself, so it is reachable without customising the bar first.
  // v41.82: right of Spoils and left of Codex, which is where it belongs in the
  // flow — make a thing, then claim it into Spoils.
  App.craftNavInsert = listIn => {
    const out = (Array.isArray(listIn) ? listIn : []).filter(k => k !== SCREEN);
    const after = out.indexOf('treasure');
    const before = out.indexOf('codex');
    const at = after >= 0 ? after + 1
      : before >= 0 ? before
      : (out.indexOf('more') >= 0 ? out.indexOf('more') : out.length);
    out.splice(at, 0, SCREEN);
    return out;
  };
  const addToTemplate = App.craftNavInsert;
  Object.values(App.NAV_TEMPLATES || {}).forEach(tpl => {
    if (tpl && Array.isArray(tpl.shown)) tpl.shown = addToTemplate(tpl.shown);
  });

  /* v41.82: a saved bar is per player and predates this tab, so adding it to
     the templates alone left everyone having to add it by hand. This inserts
     it into each saved layout once, in the same slot, and leaves the rest of
     their layout exactly as they arranged it. Stamped so it happens once —
     if someone then hides Crafting, it stays hidden.
     Same shape as the nav reset in 31-menu-customiser.js, minus the wiping. */
  const INSERT_STAMP = 'v41.82-crafting-slot';
  if (typeof Store !== 'undefined' && typeof Store.upgradeState === 'function') {
    const upgradeInner = Store.upgradeState;
    Store.upgradeState = function(target) {
      upgradeInner(target);
      if (!target || !target.campaign) return;
      // v41.87: a halving tick is one assistant. Convert in place so the days
      // work out the same, and drop the old flag.
      (target.crafting || []).forEach(pr => {
        if (!pr || pr.assistants !== undefined) return;
        pr.assistants = pr.help ? 1 : 0;
        delete pr.help;
      });
      if (target.campaign.craftNavStamp === INSERT_STAMP) return;
      const prefs = target.userPrefs;
      let touched = 0;
      if (prefs && typeof prefs === 'object' && !Array.isArray(prefs)) {
        Object.values(prefs).forEach(p => {
          const nav = p && p.nav;
          if (!nav || !Array.isArray(nav.shown) || nav.shown.includes(SCREEN)) return;
          nav.shown = App.craftNavInsert(nav.shown);
          if (Array.isArray(nav.order) && !nav.order.includes(SCREEN)) nav.order = App.craftNavInsert(nav.order);
          touched++;
        });
      }
      target.campaign.craftNavStamp = INSERT_STAMP;
      if (touched) App._navSignature = '';   // force the bar to redraw
    };
  }
})();
