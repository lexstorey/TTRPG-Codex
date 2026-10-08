/*
  35-bastion-visibility.js — v41.33

  Two things your players asked for, and one control for you.

  1. You could not see which facilities a Bastion had
  ---------------------------------------------------
  The card said "2/2 special" and nothing else. To learn WHICH two, you had to
  open the Bastion, then open Manage Special Facilities — an editing sheet that
  shows all 24 candidates with the two you own marked by a small tick. That is
  a picker being used as a list, which is why it was hard to read.

  The installed facilities are now named on the card itself, and the sheet
  leads with a plain list of what you have before the orders boards.

  2. "Make the next turn be today"
  --------------------------------
  Record Early Turn takes the turn now but leaves the schedule alone. This
  instead moves the due day to today, so the normal turn button becomes
  available and the cycle re-bases from here. DM/dev only, and it refuses to
  move the date backwards into a day that has already passed.
*/
(() => {
  'use strict';

  const esc = Utils.esc;
  const int = n => Utils.int(n);

  /* ==========================================================
     1a. Facility names on the card
     ========================================================== */
  // Kept to a strip of chips rather than a list: the card is a summary, and
  // three names plus a count answers "what have we got here" at a glance.
  Components.bastionFacilityStrip = function(bastion, facilities, cap) {
    const list = Array.isArray(facilities) ? facilities : [];
    if (!list.length) {
      const free = Math.max(0, int(cap));
      return `<div class="bfac-strip is-empty">${free
        ? `No special facilities yet — ${free} slot${free === 1 ? '' : 's'} free`
        : 'No special facilities yet'}</div>`;
    }
    const show = list.slice(0, 3);
    const rest = list.length - show.length;
    return `<div class="bfac-strip">${show.map(f =>
      `<span class="bfac-chip"><span class="bfac-dot ob-${esc(String(f.order || '').toLowerCase())}" aria-hidden="true"></span>${esc(f.name)}</span>`
    ).join('')}${rest > 0 ? `<span class="bfac-chip is-more">+${rest} more</span>` : ''}</div>`;
  };

  /* ==========================================================
     1b. A plain "what you have" list on the Bastion sheet
     ========================================================== */
  Components.bastionInstalledFacilities = function(bastion) {
    const level = App.currentBastionLevel ? App.currentBastionLevel() : int(state.bastionLevel) || 5;
    const live = (bastion.specialFacilities || []).filter(f => (f.status || 'Active') !== 'Retired');
    const cap = App.bastionFacilityCap ? App.bastionFacilityCap(level) : live.length;
    const rows = live.map(f => {
      const locked = Number(f.level || 5) > level;
      const sub = [f.space, f.order, locked ? `Needs level ${f.level}` : ''].filter(Boolean).join(' · ');
      return `<button type="button" class="lrow bfac-installed${locked ? ' is-locked' : ''}"
          onclick="App.openBastionFacility('${esc(bastion.id)}','${esc(f.id)}')">
        <span class="lrow-main lrow-open"><span class="lrow-text">
          <span class="lrow-title">${esc(f.name)}</span>
          <span class="lrow-sub">${esc(sub)}</span>
        </span><span class="lrow-end"><span class="lrow-chevron">›</span></span></span>
      </button>`;
    }).join('');
    const free = Math.max(0, int(cap) - live.length);
    return `<section class="bfac-installed-wrap">
      <div class="section-title sub"><h2>Special facilities</h2><span class="hint">${live.length} of ${cap}</span></div>
      <div class="lrow-list">${rows || '<div class="empty empty-compact empty-centered">None built here yet.</div>'}</div>
      <div class="list-actions">
        <button class="button small" onclick="Forms.manageBastionFacilities('${esc(bastion.id)}')">${live.length ? 'Add or change facilities' : 'Add a facility'}</button>
        ${free ? `<span class="bfac-free">${free} slot${free === 1 ? '' : 's'} free</span>` : ''}
      </div>
    </section>`;
  };

  // Opening a facility from the list should show its rules, not the picker.
  App.openBastionFacility = function(bastionId, facilityId) {
    const bastion = (state.fleet || []).find(r => String(r.id) === String(bastionId));
    const facility = bastion && (bastion.specialFacilities || []).find(f => String(f.id) === String(facilityId));
    if (!facility) return;
    if (typeof Components.bastionFacilityDetail === 'function') {
      return App.openSheet(facility.name || 'Facility', Components.bastionFacilityDetail(bastion, facility));
    }
    if (facility.catalogueId) return Forms.bastionFacilityInfo(facility.catalogueId);
  };

  // The Bastion sheet is a grid, and a grid applies its `gap` between items
  // even when an item has zero height. Six boards render empty for a Bastion
  // with nothing in them, contributing 96px of nothing in the middle of the
  // sheet — the blank band. CSS cannot see "this rendered to nothing", so
  // measure once after paint and take them out of the layout.
  App.pruneEmptyBastionBoards = function() {
    const card = document.querySelector('.bastion-detail-card, .holding-detail-card');
    if (!card) return;
    card.querySelectorAll('.compact-board').forEach(board => {
      board.style.display = '';
      if (board.getBoundingClientRect().height < 2) board.style.display = 'none';
    });
  };

  // Slot it into the Bastion sheet ahead of the closing actions, the same way
  // the armaments board attaches.
  const detailInner = Components.bastionDetailCard.bind(Components);
  Components.bastionDetailCard = function(bastion) {
    const html = detailInner(bastion);
    const block = Components.bastionInstalledFacilities(bastion);
    const anchor = '<details class="compact-board bastion-board"';
    const at = html.indexOf(anchor);
    requestAnimationFrame(() => App.pruneEmptyBastionBoards());
    return at === -1 ? html + block : html.slice(0, at) + block + html.slice(at);
  };

  /* ==========================================================
     2. Set the next Bastion turn to today
     ========================================================== */
  App.bastionTurnDueToday = function() {
    const today = int(state.campaign.currentDay);
    const due = int(state.bastionNextTurnDay);
    return { today, due, alreadyDue: due <= today };
  };

  Forms.setBastionTurnToday = function() {
    if (!App.isDM()) return App.toast('Only the DM or Dev can move the turn schedule.');
    const { today, due, alreadyDue } = App.bastionTurnDueToday();
    const every = Math.max(1, int(state.bastionTurnIntervalDays) || 7);
    Modal.open('Make the Turn Due Today', `<div class="form-grid">
      <div class="rule-note compact-rule">The next Bastion Turn is currently due on <b>Day ${due}</b>; today is <b>Day ${today}</b>.
        ${alreadyDue
          ? 'It is already due, so this would change nothing.'
          : `This moves it to today, so the turn can be taken now. The ${every}-day cycle re-bases from here — the following turn would fall on <b>Day ${today + every}</b>.`}</div>
      <div class="rule-note compact-rule">Unlike Record Early Turn, this changes the schedule itself rather than taking a turn out of sequence.</div>
    </div><div class="form-actions">
      <button class="button primary" ${alreadyDue ? 'disabled' : ''} onclick="Actions.setBastionTurnToday()">Set to Day ${today}</button>
      <button class="button secondary" onclick="Modal.close()">Cancel</button>
    </div>`);
  };

  Actions.setBastionTurnToday = async function() {
    if (!App.isDM()) return;
    const { today, due, alreadyDue } = App.bastionTurnDueToday();
    if (alreadyDue) { Modal.close(); return App.toast('The turn is already due.'); }
    state.bastionNextTurnDay = today;
    Modal.close();
    await Actions.commit('Set the Bastion turn due today', { from: `Day ${due}`, to: `Day ${today}` });
    App.toast(`Bastion turn is now due on Day ${today}.`);
  };

  // The control lives beside Change Level, where the other schedule-shaped
  // Bastion settings already are, rather than buried in app Settings.
  const bannerInner = Components.bastionScheduleBanner
    ? Components.bastionScheduleBanner.bind(Components) : null;
  if (bannerInner) {
    Components.bastionScheduleBanner = function() {
      const html = bannerInner();
      if (!App.isDM() || !html) return html;
      const { alreadyDue } = App.bastionTurnDueToday();
      if (alreadyDue) return html;
      const anchor = '<div class="bastion-schedule-actions">';
      const button = `<button class="button small secondary" onclick="Forms.setBastionTurnToday()">Due Today</button>`;
      return html.includes(anchor) ? html.replace(anchor, anchor + button) : html;
    };
  }
})();
