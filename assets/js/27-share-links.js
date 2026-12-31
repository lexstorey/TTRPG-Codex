/*
  27-share-links.js — v41.8 Share button on codex sheets

  Every codex sheet gets a Share button that hands over a link straight to that
  entry. On a phone this opens the native share sheet (WhatsApp, Discord,
  Messages); on desktop it copies to the clipboard.

    https://.../#/e/<campaign>/<type>/<id>

  The campaign slug is in the link on purpose. Record ids are only unique
  within a campaign, so without it a link would open the wrong entry — or
  nothing — for someone sitting in a different campaign.

  How it hooks in
  ---------------
  Each App.openX() opener ends with App.openSheet(title, cardHtml). Rather than
  editing every card builder, the openers record which record they are about to
  show and a wrapper on openSheet injects the button into the HTML before it is
  rendered. That matters: the button becomes part of the sheet's own markup, so
  it survives Modal's back-navigation history the same as Edit and Delete.

  Following a link
  ----------------
  The hash is read once at boot, stashed, and cleared with replaceState — never
  pushState — so the single history guard in 22-device-back.js is untouched and
  the device Back button keeps behaving exactly as it does now.

  A recipient who has never opened the app goes campaign -> password -> profile
  and lands on the entry. A recipient already in a different campaign is asked
  before switching, rather than being yanked out of their session.

  Not a bypass: a link still needs the campaign password and a crew profile. It
  is a shortcut for people already at the table.
*/
(() => {
  'use strict';

  const ROUTE = '#/e/';
  // Types with their own sheet opener, dispatched through App.openCodexReference.
  const SHAREABLE = {
    npc:      { label: 'NPC',    opener: 'openNpc',      find: id => (state.npcs || []).find(r => String(r.id) === id) },
    quest:    { label: 'quest',  opener: 'openQuest',    find: id => (state.quests || []).find(r => String(r.id) === id) },
    ship:     { label: 'ship',   opener: 'openShip',     find: id => (state.ships || []).find(r => String(r.id) === id) },
    location: { label: 'place',  opener: 'openLocation', find: id => (state.locations || []).find(r => String(r.id) === id) },
    holding:  { label: 'holding',opener: 'openHolding',  find: id => (state.fleet || []).find(r => String(r.id) === id) }
  };
  // v42.63: later types register here (91-gods.js). A type whose sheet already
  // draws its own Share (recordSheet) adds itself after this file has wrapped
  // the openers, so it never gets a second button.
  App.shareableTypes = SHAREABLE;

  // --- building and sharing a link ----------------------------------------
  App.shareUrlFor = function(type, id) {
    const base = `${location.origin}${location.pathname}`;
    return `${base}${ROUTE}${encodeURIComponent(Campaign.slug)}/${encodeURIComponent(type)}/${encodeURIComponent(id)}`;
  };

  App.shareRecord = async function(type, id) {
    const def = SHAREABLE[type];
    if (!def) return;
    const record = def.find(String(id));
    const name = record ? (record.name || record.title || def.label) : def.label;
    const url = App.shareUrlFor(type, id);

    // Native share sheet first — on a phone this is what "send it to someone"
    // actually means, and it costs nothing to fall back from.
    if (navigator.share) {
      try { await navigator.share({ title: name, text: `${name} — ${Campaign.displayName()}`, url }); return; }
      catch (e) { if (e && e.name === 'AbortError') return; /* fall through to copy */ }
    }
    try {
      await navigator.clipboard.writeText(url);
      App.toast(`Link to ${name} copied.`);
    } catch (e) {
      // Older iOS Safari and any non-secure context land here.
      Modal.open('Share link', `<div class="form-grid">
        <div class="row-sub">Copy this link to ${Utils.esc(name)}. ${PartyLock.door() && !PartyLock.locked() ? 'It opens for anyone who can sign in to Codex+.' : "It needs this campaign's password to open."}</div>
        <div><label>Link</label><input id="shareLinkField" value="${Utils.esc(url)}" readonly onclick="this.select()"></div>
      </div><div class="form-actions"><button class="button secondary" onclick="Modal.close()">Done</button></div>`);
      setTimeout(() => document.getElementById('shareLinkField')?.select(), 0);
    }
  };

  // --- putting the button on the sheet ------------------------------------
  const shareButton = (type, id) => `<button class="button secondary share-sheet-btn" onclick="App.shareRecord(decodeURIComponent(${Utils.jsArg(type)}), decodeURIComponent(${Utils.jsArg(id)}))">Share</button>`;

  // Action rows this button knows how to join, most specific first. Each is a
  // grid of buttons and nothing else, so the first </div> after the opener is
  // reliably the row's own closing tag.
  //
  // v41.24: the Bastion and Fleet sheets use .holding-detail-actions, which
  // wasn't listed, so Share fell through to its own appended row — a
  // half-width button sitting flush against the bottom of a full-width "Edit
  // Bastion", with no gap between them. Joining the real row instead makes it
  // a sibling of Edit/Delete and inherits that grid's spacing and sizing.
  const ACTION_ROWS = [
    '<div class="rs-action-row">',          // v42.45: the shared record sheet
    '<div class="npc-detail-actions">',
    '<div class="ship-detail-actions holding-detail-actions">',
    '<div class="ship-detail-actions">'
  ];

  function injectShare(html, ref) {
    const button = shareButton(ref.type, ref.id);
    const text = String(html);
    for (const marker of ACTION_ROWS) {
      const at = text.lastIndexOf(marker);
      if (at === -1) continue;
      const close = text.indexOf('</div>', at);
      if (close === -1) continue;
      // v42.45: land before the destructive button rather than after it, so a
      // row reads Edit · Share · Delete and Delete is always last.
      // Attribute order varies between sheets (`type="button"` often comes
      // first), so match the tag rather than one exact string.
      const row = text.slice(at, close);
      const match = /<button[^>]*class="[^"]*\bdanger\b/.exec(row);
      const where = match ? at + match.index : close;
      return text.slice(0, where) + button + text.slice(where);
    }
    // Any sheet without a known row still gets a Share button of its own.
    return `${text}<div class="npc-detail-actions share-only-actions">${button}</div>`;
  }

  let pendingSheetRef = null;
  Object.entries(SHAREABLE).forEach(([type, def]) => {
    const original = App[def.opener];
    if (typeof original !== 'function') return;
    App[def.opener] = function(id, ...rest) {
      const previous = pendingSheetRef;
      pendingSheetRef = { type, id: String(id) };
      try { return original.call(App, id, ...rest); }
      finally { pendingSheetRef = previous; }
    };
  });

  const originalOpenSheet = App.openSheet.bind(App);
  App.openSheet = function(title, html, ...rest) {
    const ref = pendingSheetRef;
    // Only the sheet the opener is directly responsible for gets the button:
    // a chained sheet opened from inside it must not inherit the wrong ref.
    pendingSheetRef = null;
    return originalOpenSheet(title, ref ? injectShare(html, ref) : html, ...rest);
  };

  // --- following a link ---------------------------------------------------
  function parseHash(raw) {
    const hash = String(raw || '');
    if (!hash.startsWith(ROUTE)) return null;
    const parts = hash.slice(ROUTE.length).split('/').filter(Boolean).map(decodeURIComponent);
    if (parts.length !== 3) return null;
    const [slug, type, id] = parts;
    if (!Campaign.normalizeSlug(slug) || !SHAREABLE[type] || !id) return null;
    return { slug: Campaign.normalizeSlug(slug), type, id };
  }

  let pendingLink = null;

  function captureLink() {
    const ref = parseHash(location.hash);
    if (!ref) return null;
    pendingLink = ref;
    // replaceState, never pushState: 22-device-back.js keeps exactly one guard
    // entry on the session history and pushing here would desync it.
    try { history.replaceState(history.state, '', location.pathname + location.search); }
    catch (e) { /* history throttled — the hash is harmless once consumed */ }
    return ref;
  }

  function openPendingLink() {
    const ref = pendingLink;
    if (!ref) return;
    pendingLink = null;

    if (ref.slug !== Campaign.slug) {
      const entry = Campaign.registry().find(row => row.slug === ref.slug);
      const name = entry ? entry.name : ref.slug;
      Modal.open('Open shared link', `<div class="form-grid">
        <div class="row-sub">That link points at <b>${Utils.esc(name)}</b>, and you're in <b>${Utils.esc(Campaign.displayName())}</b>. Switching reloads the app${PartyLock.seat(ref.slug) ? '' : " and asks for that campaign's password"}.</div>
      </div><div class="form-actions"><button class="button primary" onclick="Campaign.select(decodeURIComponent(${Utils.jsArg(ref.slug)}))">Switch and open</button><button class="button secondary" onclick="Modal.close()">Stay here</button></div>`);
      return;
    }

    const def = SHAREABLE[ref.type];
    const record = def && def.find(ref.id);
    if (!record) return App.toast('That entry no longer exists, or has not synced to this device yet.');

    // A list never renders a row for a record this profile cannot see, so a
    // link must not become the one way in. Same rule, applied at the one
    // entry point that skips the list.
    if (typeof Utils.canViewSecret === 'function' && !Utils.canViewSecret(record)) {
      return App.toast('That entry is not shared with your profile.');
    }
    App.openCodexReference(ref.type, ref.id);
  }

  // Capture before anything else runs, so the link survives the campaign
  // picker, the password gate and the profile gate.
  captureLink();
  window.addEventListener('hashchange', () => { if (captureLink()) openPendingLink(); });

  // If the link names a campaign and this device has not chosen one yet, take
  // the link's word for it — a recipient following a link should not be asked
  // to guess which campaign it belongs to.
  if (pendingLink && !Campaign.isSelected()) Campaign.select(pendingLink.slug, { reload: false });

  const originalStartApp = App.startApp.bind(App);
  App.startApp = function(...args) {
    const result = originalStartApp(...args);
    if (pendingLink) setTimeout(openPendingLink, 0);
    return result;
  };
})();
