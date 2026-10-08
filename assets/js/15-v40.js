/*
  15-v40.js — v40.0 linked-secret review and Suggestion Box

  Keeps the current single-row Supabase model. New structures live inside the
  campaign JSON and are normalised by Store.upgradeState, so no SQL migration
  is required.
*/
(() => {
  /* -----------------------------------------------------------------------
     Secret entries that introduce a brand-new Place
     -------------------------------------------------------------------- */
  const allKnownLocationKeys = () => {
    const keys = new Set();
    const add = raw => { const key = Utils.locationKey(raw); if (key) keys.add(key); };
    (state.quests || []).forEach(r => add(r.location));
    (state.npcs || []).forEach(r => add(r.location));
    (state.fleet || []).forEach(r => add(r.location));
    (state.ships || []).forEach(r => { add(r.name); add(r.homePort); });
    (state.locations || []).forEach(r => add(r.name));
    return keys;
  };

  const secretPlaceSources = [
    { action:'saveQuest', collection:'quests', field:'qLocation', kind:'Quest', name:r => r.title || 'Untitled quest' },
    { action:'saveNpc', collection:'npcs', field:'nLocation', kind:'NPC', name:r => r.name || 'Unnamed NPC' },
    { action:'saveShip', collection:'ships', field:'codexShipHomePort', kind:'Ship', name:r => r.name || 'Unnamed ship' }
  ];

  App.openSecretPlaceReview = function(review) {
    const loc = (state.locations || []).find(row => String(row.id) === String(review?.locationId));
    if (!loc || !loc.secret || !Utils.canViewSecret(loc)) return;
    const known = Utils.secretKnownBy(loc);
    const visibility = known.length
      ? known.map(r => String(r.character || '').trim() || r.name).join(', ')
      : 'DM and Dev only';
    App.openSheet('Review new Place', `
      <section class="secret-place-review">
        <div class="secret-place-review-icon" aria-hidden="true">◆</div>
        <div>
          <div class="eyebrow">New linked record</div>
          <h3>${Utils.esc(loc.name || 'Unnamed Place')}</h3>
          <p>The secret ${Utils.esc(review.sourceKind || 'Codex entry')} <b>${Utils.esc(review.sourceName || '')}</b> introduced a new location. A Place record was created as Secret so its name is not exposed to the rest of the table.</p>
        </div>
      </section>
      <div class="secret-place-review-grid">
        <div><span>Record</span><b>Place</b></div>
        <div><span>Visible to</span><b>${Utils.esc(visibility)}</b></div>
      </div>
      <div class="rule-note compact-rule">Keep it Secret to inherit the entry's access, or make the Place public if everyone should know the location exists.</div>
      <div class="form-actions secret-place-review-actions">
        <button type="button" class="button secondary" onclick="Forms.location('${Utils.esc(loc.id)}')">Review details</button>
        <button type="button" class="button" onclick="Actions.makeReviewedPlacePublic('${Utils.esc(loc.id)}')">Make public</button>
        <button type="button" class="button primary" onclick="Modal.close()">Keep Secret</button>
      </div>`);
  };

  Actions.makeReviewedPlacePublic = async function(id) {
    const loc = (state.locations || []).find(row => String(row.id) === String(id));
    if (!loc || !Utils.canViewSecret(loc)) return;
    loc.secret = false;
    loc.visible = true;
    loc.secretKnownBy = [];
    loc.secretCreatedBy = '';
    loc.updatedAt = new Date().toISOString();
    Utils.invalidateDerivedCaches?.();
    Modal.close();
    await Actions.commit('Made linked Place public', { place:loc.name || 'Unnamed Place' });
  };

  const wrapSecretPlaceReview = ({action, collection, field, kind, name}) => {
    const original = Actions[action];
    if (typeof original !== 'function') return;
    Actions[action] = async function(id, ...args) {
      const fieldEl = document.getElementById(field);
      const rawLocation = Utils.tidyLocation(fieldEl?.value || '');
      const locationKey = Utils.locationKey(rawLocation);
      const wasKnown = !locationKey || allKnownLocationKeys().has(locationKey);
      const beforeIds = new Set((state[collection] || []).map(row => String(row.id)));
      const existing = id ? (state[collection] || []).find(row => String(row.id) === String(id)) : null;
      const originalCommit = Actions.commit;
      let review = null;
      Actions.commit = async function(commitAction, details, ...commitArgs) {
        const record = existing || (state[collection] || []).find(row => !beforeIds.has(String(row.id)));
        if (record?.secret && rawLocation && !wasKnown) {
          let place = (state.locations || []).find(loc => Utils.locationKey(loc.name) === locationKey);
          if (!place) {
            place = {
              id:Utils.uid('loc'), name:Utils.tidyLocation(rawLocation), kind:'', region:'', summary:'',
              imageUrl:'', imagePath:'', gallery:[], pinned:false, pinOnly:false,
              secret:true, visible:false,
              secretKnownBy:Utils.normaliseSecretIds(record.secretKnownBy),
              secretCreatedBy:String(record.secretCreatedBy || ''),
              updatedAt:new Date().toISOString()
            };
            state.locations = state.locations || [];
            state.locations.push(place);
            Utils.invalidateDerivedCaches?.();
            review = { locationId:place.id, sourceKind:kind, sourceName:name(record) };
          }
        }
        return originalCommit.call(Actions, commitAction, details, ...commitArgs);
      };
      try {
        const result = await original.call(Actions, id, ...args);
        if (review) setTimeout(() => App.openSecretPlaceReview(review), 0);
        return result;
      } finally {
        Actions.commit = originalCommit;
      }
    };
  };
  secretPlaceSources.forEach(wrapSecretPlaceReview);

  /* -----------------------------------------------------------------------
     JIRRYarrHarr Suggestion Box
     -------------------------------------------------------------------- */
  if (!Array.isArray(DefaultState.suggestions)) DefaultState.suggestions = [];
  const TICKET_TYPES = ['Bug','Feature request','Improvement','Content / Data','Other'];
  const TICKET_PRIORITIES = ['Low','Medium','High','Urgent'];
  const TICKET_STATUSES = ['Submitted','Under review','Planned','In progress','Done','Declined'];
  let suggestionFilter = 'Open';

  const originalUpgrade = Store.upgradeState.bind(Store);
  Store.upgradeState = function(target) {
    originalUpgrade(target);
    if (!Array.isArray(target.suggestions)) target.suggestions = [];
    target.suggestions = target.suggestions.filter(Boolean).map((ticket, index) => ({
      id:String(ticket.id || Utils.uid('suggestion')),
      number:Math.max(1, Utils.int(ticket.number, index + 1)),
      type:TICKET_TYPES.includes(ticket.type) ? ticket.type : 'Feature request',
      priority:TICKET_PRIORITIES.includes(ticket.priority) ? ticket.priority : 'Medium',
      status:TICKET_STATUSES.includes(ticket.status) ? ticket.status : 'Submitted',
      title:String(ticket.title || '').trim(),
      details:String(ticket.details || ''),
      steps:String(ticket.steps || ''),
      device:String(ticket.device || ''),
      anonymous:ticket.anonymous === true,
      createdById:String(ticket.createdById || ''),
      createdDay:Math.max(0, Utils.int(ticket.createdDay, target.campaign?.currentDay || 1)),
      createdAt:String(ticket.createdAt || ''),
      updatedAt:String(ticket.updatedAt || ''),
      appVersion:String(ticket.appVersion || '')
    })).filter(ticket => ticket.title);
    // Repair duplicate/missing sequence numbers while preserving the oldest
    // usable numbers where possible.
    const used = new Set();
    let next = 1;
    target.suggestions.forEach(ticket => {
      while (used.has(next)) next++;
      if (!ticket.number || used.has(ticket.number)) ticket.number = next;
      used.add(ticket.number);
      next = Math.max(next, ticket.number + 1);
    });
  };

  const ticketCode = ticket => `JYH-${String(ticket.number || 0).padStart(3, '0')}`;
  const ticketOwner = ticket => App.rosterEntries().find(r => String(r.id) === String(ticket.createdById));
  const ticketAuthor = ticket => ticket.anonymous ? 'Anonymous' : (ticketOwner(ticket)?.name || 'Unknown player');
  const ticketOpen = ticket => !['Done','Declined'].includes(ticket.status);
  const priorityClass = priority => priority === 'Urgent' ? 'danger' : priority === 'High' ? 'warn' : priority === 'Low' ? '' : 'info';
  const statusClass = status => status === 'Done' ? 'ok' : status === 'Declined' ? 'danger' : status === 'In progress' || status === 'Planned' ? 'info' : status === 'Under review' ? 'warn' : '';

  App.suggestionOpenCount = () => (state.suggestions || []).filter(ticketOpen).length;
  App.canEditSuggestion = function(ticket) {
    if (!ticket) return false;
    if (App.isDM()) return true;
    const current = App.currentRosterEntry();
    return !!current && String(ticket.createdById) === String(current.id) && !['Done','Declined'].includes(ticket.status);
  };

  Components.suggestionTicketRow = function(ticket) {
    return `<button type="button" class="lrow suggestion-ticket-row" onclick="App.openSuggestionTicket('${Utils.esc(ticket.id)}')">
      <span class="suggestion-ticket-key">${Utils.esc(ticketCode(ticket))}</span>
      <span class="lrow-main"><span class="lrow-text">
        <span class="lrow-title">${Utils.esc(ticket.title || 'Untitled ticket')}</span>
        <span class="lrow-sub">${Utils.esc(ticket.type)} · ${Utils.esc(ticketAuthor(ticket))} · Day ${Utils.esc(ticket.createdDay)}</span>
        <span class="suggestion-ticket-chips"><span class="chip ${statusClass(ticket.status)}">${Utils.esc(ticket.status)}</span><span class="chip ${priorityClass(ticket.priority)}">${Utils.esc(ticket.priority)}</span>${ticket.anonymous ? '<span class="chip">Anonymous</span>' : ''}</span>
      </span></span><span class="lrow-end"><span class="lrow-chevron">›</span></span>
    </button>`;
  };

  Components.suggestionBox = function() {
    const all = (state.suggestions || []).slice().sort((a,b) => Number(ticketOpen(b)) - Number(ticketOpen(a)) || (b.number || 0) - (a.number || 0));
    const shown = suggestionFilter === 'All' ? all : suggestionFilter === 'Closed' ? all.filter(t => !ticketOpen(t)) : all.filter(ticketOpen);
    const open = all.filter(ticketOpen).length;
    const done = all.filter(t => t.status === 'Done').length;
    const chip = (value, count) => `<button type="button" class="fchip${suggestionFilter === value ? ' active' : ''}" onclick="App.setSuggestionFilter('${value}')">${value} <span class="fcount">${count}</span></button>`;
    return `<div class="suggestion-hero">
      <div><div class="eyebrow">JIRRYarrHarr Ticket Desk</div><h3>Suggestion Box</h3><p>Log a bug, request a feature, or suggest an improvement. Add enough detail for the DM/Dev to reproduce or assess it.</p></div>
      <button type="button" class="button primary" onclick="Forms.suggestionTicket()">＋ New ticket</button>
    </div>
    <div class="suggestion-metrics"><span><b>${open}</b> open</span><span><b>${done}</b> completed</span><span><b>${all.length}</b> total</span></div>
    <div class="status-chips suggestion-filter" role="tablist" aria-label="Suggestion status filter">${chip('Open',open)}${chip('All',all.length)}${all.length-open ? chip('Closed',all.length-open) : ''}</div>
    <div class="lrow-list suggestion-ticket-list">${shown.map(Components.suggestionTicketRow).join('') || '<div class="empty empty-centered">No tickets in this view.</div>'}</div>`;
  };

  App.openSuggestionBox = function(replace=false) {
    Modal.open('Suggestion Box', Components.suggestionBox(), '', replace ? { replace:true } : {});
  };
  App.setSuggestionFilter = function(value) {
    suggestionFilter = ['Open','All','Closed'].includes(value) ? value : 'Open';
    App.openSuggestionBox(true);
  };

  App.openSuggestionTicket = function(id) {
    const ticket = (state.suggestions || []).find(row => String(row.id) === String(id));
    if (!ticket) return App.toast('That ticket no longer exists.');
    const canEdit = App.canEditSuggestion(ticket);
    const created = ticket.createdAt ? new Date(ticket.createdAt).toLocaleDateString('en-AU', {day:'numeric',month:'short',year:'numeric'}) : `Day ${ticket.createdDay}`;
    App.openSheet(`${ticketCode(ticket)} · ${ticket.title}`, `
      <article class="suggestion-ticket-detail">
        <div class="suggestion-ticket-detail-head"><span class="suggestion-ticket-key">${Utils.esc(ticketCode(ticket))}</span><div class="suggestion-ticket-chips"><span class="chip ${statusClass(ticket.status)}">${Utils.esc(ticket.status)}</span><span class="chip ${priorityClass(ticket.priority)}">${Utils.esc(ticket.priority)}</span></div></div>
        <dl class="suggestion-ticket-facts"><div><dt>Type</dt><dd>${Utils.esc(ticket.type)}</dd></div><div><dt>Submitted by</dt><dd>${Utils.esc(ticketAuthor(ticket))}</dd></div><div><dt>Created</dt><dd>${Utils.esc(created)}</dd></div><div><dt>App version</dt><dd>${Utils.esc(ticket.appVersion || 'Not recorded')}</dd></div></dl>
        <section><h3>Request</h3><div class="notes-box">${Utils.nl(ticket.details || 'No details recorded.')}</div></section>
        ${ticket.steps ? `<section><h3>Steps to reproduce</h3><div class="notes-box">${Utils.nl(ticket.steps)}</div></section>` : ''}
        ${ticket.device ? `<section><h3>Device / browser</h3><div class="notes-box">${Utils.nl(ticket.device)}</div></section>` : ''}
        ${canEdit ? `<div class="form-actions"><button type="button" class="button" onclick="Forms.suggestionTicket('${Utils.esc(ticket.id)}')">Edit ticket</button><button type="button" class="button danger" onclick="Actions.deleteSuggestionTicket('${Utils.esc(ticket.id)}')">Delete</button></div>` : ''}
      </article>`);
  };

  Forms.suggestionTicket = function(id='') {
    const ticket = id ? (state.suggestions || []).find(row => String(row.id) === String(id)) : null;
    if (ticket && !App.canEditSuggestion(ticket)) return App.toast('Only the ticket owner, DM or Dev can edit this ticket.');
    const record = ticket || { type:'Feature request', priority:'Medium', status:'Submitted', title:'', details:'', steps:'', device:'', anonymous:false };
    const options = (values, selected) => values.map(value => `<option value="${Utils.esc(value)}" ${value === selected ? 'selected' : ''}>${Utils.esc(value)}</option>`).join('');
    Modal.open(ticket ? `Edit ${ticketCode(ticket)}` : 'New JIRRYarrHarr Ticket', `
      <div class="modal-form-grid suggestion-form">
        <div><label>Request type</label><select id="suggestionType">${options(TICKET_TYPES, record.type)}</select></div>
        <div><label>Priority</label><select id="suggestionPriority">${options(TICKET_PRIORITIES, record.priority)}</select></div>
        ${App.isDM() && ticket ? `<div class="span-2"><label>Status</label><select id="suggestionStatus">${options(TICKET_STATUSES, record.status)}</select></div>` : ''}
        <div class="span-2"><label>Summary</label><input id="suggestionTitle" maxlength="120" value="${Utils.esc(record.title)}" placeholder="A short, specific title"></div>
        <div class="span-2"><label>What should change?</label><textarea id="suggestionDetails" rows="6" placeholder="Describe the bug, feature, or improvement and why it matters.">${Utils.esc(record.details)}</textarea></div>
        <div class="span-2"><label>Steps to reproduce <span class="field-optional">optional</span></label><textarea id="suggestionSteps" rows="4" placeholder="For bugs: what did you tap, what happened, and what should have happened?">${Utils.esc(record.steps)}</textarea></div>
        <div class="span-2"><label>Device / browser <span class="field-optional">optional</span></label><input id="suggestionDevice" value="${Utils.esc(record.device)}" placeholder="e.g. iPhone Safari, Samsung Chrome, desktop Edge"></div>
        <label class="check-row span-2"><input id="suggestionAnonymous" type="checkbox" ${record.anonymous ? 'checked' : ''}>Submit anonymously</label>
      </div>
      <div class="form-actions"><button type="button" class="button primary" onclick="Actions.saveSuggestionTicket('${Utils.esc(id)}')">${ticket ? 'Save ticket' : 'Submit ticket'}</button></div>`);
  };

  Actions.saveSuggestionTicket = async function(id='') {
    const title = String(document.getElementById('suggestionTitle')?.value || '').trim();
    const details = String(document.getElementById('suggestionDetails')?.value || '').trim();
    if (!title) return App.toast('Add a short summary.');
    if (!details) return App.toast('Add enough detail to understand the request.');
    state.suggestions = state.suggestions || [];
    let ticket = id ? state.suggestions.find(row => String(row.id) === String(id)) : null;
    if (ticket && !App.canEditSuggestion(ticket)) return App.toast('You cannot edit that ticket.');
    const isNew = !ticket;
    const current = App.currentRosterEntry();
    if (!ticket) {
      const nextNumber = state.suggestions.reduce((max,row) => Math.max(max, Utils.int(row.number,0)),0) + 1;
      ticket = { id:Utils.uid('suggestion'), number:nextNumber, createdById:String(current?.id || ''), createdDay:state.campaign.currentDay, createdAt:new Date().toISOString() };
      state.suggestions.push(ticket);
    }
    Object.assign(ticket, {
      type:document.getElementById('suggestionType')?.value || 'Feature request',
      priority:document.getElementById('suggestionPriority')?.value || 'Medium',
      status:App.isDM() && document.getElementById('suggestionStatus') ? document.getElementById('suggestionStatus').value : (ticket.status || 'Submitted'),
      title, details,
      steps:String(document.getElementById('suggestionSteps')?.value || '').trim(),
      device:String(document.getElementById('suggestionDevice')?.value || '').trim(),
      anonymous:!!document.getElementById('suggestionAnonymous')?.checked,
      updatedAt:new Date().toISOString(),
      appVersion:APP_VERSION
    });
    Modal.close();
    await Actions.commit(isNew ? 'Submitted suggestion ticket' : 'Updated suggestion ticket', { ticket:ticketCode(ticket), type:ticket.type, anonymous:ticket.anonymous });
    App.openSuggestionBox();
  };

  Actions.deleteSuggestionTicket = async function(id) {
    const ticket = (state.suggestions || []).find(row => String(row.id) === String(id));
    if (!ticket || !App.canEditSuggestion(ticket)) return;

    state.suggestions = (state.suggestions || []).filter(row => String(row.id) !== String(id));
    Modal.close();
    await Actions.commit('Deleted suggestion ticket', { ticket:ticketCode(ticket) });
    App.openSuggestionBox();
  };
})();
