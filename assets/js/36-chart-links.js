/*
  36-chart-links.js — v41.34

  1. "I pinned my Bastion chart and it isn't in Pinned Places"
  ------------------------------------------------------------
  Because those are two different flags that happen to share a word:

    location.pinned  ->  the "Pinned Places" section on the Places segment
    map.pinned       ->  sorts a chart first on the Charts segment

  Pinning the chart DID work — it moved to the front of Charts and gained a
  small pin in its subtitle. But the only visible "pinned" heading in the app
  is on Places, which lists locations and never charts, so the pin looked like
  it had done nothing.

  Charts now get their own explicit "Pinned Charts" group with a heading and a
  count, exactly like Places, so pinning has a visible effect where you did it.
  The two lists stay separate — a chart is not a place — but neither is now
  silently sorted.

  2. Linking an emplacement to a marker
  -------------------------------------
  Markers could already link to a facility (pin.facilityId). Emplacements —
  the mounted weapons — had no equivalent, so a chart covered in "Ballista"
  markers had no connection to the twelve ballistae recorded on the Bastion.

  Now pin.emplacementId links the two. The marker keeps whatever label you
  gave it; the link is what ties it to the record, so twelve markers can all
  say "Ballista" and still each point at a different mount.
*/
(() => {
  'use strict';

  const esc = Utils.esc;
  const bastionFor = id => (state.fleet || []).find(r => String(r.id) === String(id));

  /* ==========================================================
     1. Pinned charts get a visible group
     ========================================================== */
  Components.chartGroups = function(maps, heroAllowed) {
    const rows = Array.isArray(maps) ? maps : [];
    const pinned = rows.filter(m => Utils.isPinned(m));
    const rest = rows.filter(m => !Utils.isPinned(m));
    const grid = (list, offset) => `<div class="map-grid">${list.map((m, i) =>
      Components.mapCard(m, heroAllowed && offset + i === 0)).join('')}</div>`;
    if (!pinned.length) return grid(rest, 0);
    return `<section class="place-list-section place-list-section-pinned">
        <div class="place-list-heading"><span>📌 Pinned Charts</span><span class="place-list-count">${pinned.length}</span></div>
        ${grid(pinned, 0)}
      </section>
      ${rest.length ? `<section class="place-list-section">
        <div class="place-list-heading"><span>Other Charts</span><span class="place-list-count">${rest.length}</span></div>
        ${grid(rest, pinned.length)}
      </section>` : ''}`;
  };

  // Render.maps builds its chart grid inline, so swap the rendered markup
  // rather than reproducing the whole screen here.
  const mapsInner = Render.maps.bind(Render);
  Render.maps = function() {
    mapsInner();
    const screen = document.getElementById('screen-maps');
    const grid = screen && screen.querySelector('.map-grid');
    if (!grid || !App.isDM()) return;
    if (grid.closest('.place-list-section')) return;   // already grouped
    const q = String(typeof placeSearchFilter === 'string' ? placeSearchFilter : '').trim().toLowerCase();
    const shown = [...grid.querySelectorAll('.map-card')]
      .map(card => {
        // v44.6: by id. The name text of a locked or secret chart carries its 🔒 or chip, so
        // matching by name dropped those cards whenever any chart was pinned.
        const id = (card.querySelector('.map-card-open')?.getAttribute('onclick') || '').match(/open\('([^']+)'/)?.[1];
        return (state.maps || []).find(m => String(m.id) === String(id));
      })
      .filter(Boolean);
    if (!shown.some(m => Utils.isPinned(m))) return;
    grid.outerHTML = Components.chartGroups(shown, !q);
  };

  /* ==========================================================
     2. Emplacement <-> marker linking
     ========================================================== */
  // Emplacements have no name of their own, so build one that identifies the
  // mount: weapon, its position within its group, and any label.
  App.bastionEmplacementLabel = function(bastion, emplacement) {
    if (!bastion || !emplacement) return '';
    const weapon = Utils.getWeapon(emplacement.weaponId);
    const same = (bastion.emplacements || []).filter(e => String(e.weaponId) === String(emplacement.weaponId));
    const n = same.findIndex(e => String(e.id) === String(emplacement.id)) + 1;
    const base = weapon ? weapon.name : 'Weapon';
    if (emplacement.label) return `${base} — ${emplacement.label}`;
    return same.length > 1 ? `${base} ${n}` : base;
  };

  App.markerForEmplacement = function(bastion, emplacementId) {
    const chart = (state.maps || []).find(m => m.chartType === 'bastion' && String(m.bastionId) === String(bastion.id));
    if (!chart) return null;
    const pin = (chart.pins || []).find(p => String(p.emplacementId || '') === String(emplacementId));
    return pin ? { chart, pin } : null;
  };

  // --- the marker editor gains an emplacement picker ----------------------
  const pinFormInner = Forms.mapPin.bind(Forms);
  Forms.mapPin = function(mapId, pinId) {
    pinFormInner(mapId, pinId);
    const map = (state.maps || []).find(m => String(m.id) === String(mapId));
    if (!map || map.chartType !== 'bastion') return;
    const pin = (map.pins || []).find(p => String(p.id) === String(pinId));
    const bastion = bastionFor(map.bastionId);
    const host = document.querySelector('#modal .form-grid');
    if (!pin || !bastion || !host) return;

    const mounts = bastion.emplacements || [];
    // A mount already claimed by another marker is offered but marked, rather
    // than hidden — you may well be moving the link, and silently omitting it
    // would look like the record had vanished.
    const takenBy = new Map();
    (map.pins || []).forEach(p => {
      if (p.emplacementId && String(p.id) !== String(pinId)) takenBy.set(String(p.emplacementId), p.label || 'another marker');
    });
    const options = mounts.map(e => {
      const label = App.bastionEmplacementLabel(bastion, e);
      const taken = takenBy.get(String(e.id));
      return `<option value="${esc(e.id)}"${String(pin.emplacementId || '') === String(e.id) ? ' selected' : ''}>${esc(label)}${taken ? ` — on ${esc(taken)}` : ''}</option>`;
    }).join('');

    const field = mounts.length
      ? `<div><label for="pinEmplacement">Linked weapon</label>
          <select id="pinEmplacement"><option value="">No linked weapon</option>${options}</select>
          <div class="row-sub">Ties this marker to one mounted weapon on the Bastion. The marker keeps its own label, so several can read “Ballista” and still point at different mounts.</div></div>`
      : `<div class="rule-note compact-rule">No weapons are mounted at this Bastion yet, so there is nothing to link a marker to.</div>`;
    host.insertAdjacentHTML('beforeend', field);
  };

  const pinSaveInner = Actions.saveMapPin.bind(Actions);
  Actions.saveMapPin = async function(mapId, pinId) {
    const map = (state.maps || []).find(m => String(m.id) === String(mapId));
    const pin = map && (map.pins || []).find(p => String(p.id) === String(pinId));
    // Read the field BEFORE the inner save, which closes the modal.
    const el = document.getElementById('pinEmplacement');
    const chosen = el ? String(el.value || '') : null;
    if (pin && chosen !== null) {
      pin.emplacementId = chosen;
      // One marker per mount: clear the link anywhere else on this chart.
      if (chosen) (map.pins || []).forEach(p => {
        if (String(p.id) !== String(pinId) && String(p.emplacementId || '') === chosen) p.emplacementId = '';
      });
    }
    return pinSaveInner(mapId, pinId);
  };

  // --- the marker action sheet says what it is linked to -------------------
  // MapEditor.openPinMenu builds the sheet inline and calls Modal.open itself,
  // so borrow Modal.open for exactly one call rather than doing DOM surgery.
  const menuInner = MapEditor.openPinMenu.bind(MapEditor);
  MapEditor.openPinMenu = function(pinOrId) {
    const map = this.map();
    const pin = typeof pinOrId === 'string' ? this.pin(pinOrId) : pinOrId;
    const bastion = map && map.chartType === 'bastion' ? bastionFor(map.bastionId) : null;
    const mount = bastion && (bastion.emplacements || []).find(e => String(e.id) === String(pin && pin.emplacementId || ''));
    if (!mount) return menuInner(pinOrId);

    const weapon = Utils.getWeapon(mount.weaponId);
    const name = App.bastionEmplacementLabel(bastion, mount);
    const state_ = mount.manned ? `manned · crew ${Utils.int(weapon.crew)}` : 'unmanned';
    const action = `<button class="marker-primary-action" onclick="Forms.bastionArmament('${esc(bastion.id)}','${esc(mount.id)}')"><span aria-hidden="true">⚔</span><b>Open Weapon</b><small>${esc(name)} · ${esc(state_)}</small></button>`;

    const openInner = Modal.open;
    Modal.open = function(title, html) {
      Modal.open = openInner;
      const anchor = '<div class="marker-primary-actions">';
      const patched = String(html).includes(anchor)
        ? String(html).replace(anchor, anchor + action)
        : String(html);
      return openInner.call(Modal, title, patched);
    };
    try { return menuInner(pinOrId); }
    finally { Modal.open = openInner; }
  };

  /* ==========================================================
     The other direction: the emplacement knows its marker
     ========================================================== */
  const armsInner = Components.bastionArmamentsBoard.bind(Components);
  Components.bastionArmamentsBoard = function(bastion) {
    const html = armsInner(bastion);
    const chart = (state.maps || []).find(m => m.chartType === 'bastion' && String(m.bastionId) === String(bastion.id));
    if (!chart) return html;
    const linked = (chart.pins || []).filter(p => p.emplacementId).length;
    if (!linked) return html;
    const total = (bastion.emplacements || []).length;
    const note = `<div class="rule-note compact-rule">${linked} of ${total} mounted weapon${total === 1 ? '' : 's'} placed on the Bastion chart.</div>`;
    const anchor = '<div class="list-actions">';
    const at = html.lastIndexOf(anchor);
    return at === -1 ? html + note : html.slice(0, at) + note + html.slice(at);
  };
})();
