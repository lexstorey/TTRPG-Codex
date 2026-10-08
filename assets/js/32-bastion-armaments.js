/*
  32-bastion-armaments.js — v41.22

  Every mounted weapon at a Bastion is its own emplacement record, and the
  board rendered one full card per record. Five standard ballistas produced
  five identical cards — name, damage, range, crew, a Manned chip and an Edit
  button, repeated verbatim — which is most of a phone screen saying one
  thing. Tideborn Mannor's five filled the sheet before the crew summary was
  even reachable.

  Same fix as the Ship Loadout arcs: group by weapon, then keep every
  emplacement individually addressable as a small numbered unit chip. Five
  cards become one card with five chips, and nothing becomes unreachable —
  tapping a chip opens exactly the emplacement it names.

  Records are untouched. Grouping is a view concern; mounting and unmounting
  still move weapons through the shared ship inventory exactly as before.
*/
(() => {
  'use strict';

  const esc = Utils.esc;
  const emplacements = bastion => (Array.isArray(bastion.emplacements) ? bastion.emplacements : []);

  Components.bastionArmamentsBoard = function(bastion) {
    const rows = emplacements(bastion);
    const crew = App.bastionWeaponCrew(bastion);
    const stationed = Utils.int(bastion.crew);
    const short = crew > stationed;

    // Group by weapon, preserving mount order. Units are numbered WITHIN their
    // group: "Ballista x5" reading 1-5 is obvious, whereas a global mount index
    // would show a lone catapult as "6" and mean nothing to anyone.
    const groups = new Map();
    rows.forEach(e => {
      const key = String(e.weaponId);
      const g = groups.get(key) || { weapon: Utils.getWeapon(e.weaponId), units: [] };
      g.units.push({ e, n: g.units.length + 1 });
      groups.set(key, g);
    });

    const body = [...groups.values()].map(g => {
      const w = g.weapon;
      const manned = g.units.filter(u => u.e.manned).length;
      const idle = g.units.length - manned;
      const groupCrew = manned * Utils.int(w.crew);

      // Chip text says what the mix is; the unit chips below show which is which.
      const status = idle === 0 ? `${manned} manned`
        : manned === 0 ? `${idle} unmanned`
        : `${manned} manned · ${idle} idle`;

      const unit = u => {
        // A named emplacement keeps its label — that is the whole point of
        // having named it. A lone unnamed one says "Edit", because numbering
        // the only member of a group tells you nothing. Everything else gets
        // its position within the group.
        const label = u.e.label ? esc(u.e.label)
          : g.units.length === 1 ? 'Edit'
          : String(u.n);
        const title = `${w.name} — ${u.e.manned ? 'manned' : 'unmanned'}${u.e.notes ? ` — ${u.e.notes}` : ''}`;
        const cls = `barm-unit${u.e.manned ? ' is-manned' : ' is-idle'}`;
        // v41.25: emplacements are editable by anyone now, so every unit is a
        // real button rather than a DM-only one.
        return `<button type="button" class="${cls}" title="${esc(title)}" aria-label="Edit ${esc(title)}" onclick="Forms.bastionArmament('${esc(bastion.id)}','${esc(u.e.id)}')">${label}</button>`;
      };

      // Notes belong to one emplacement, so they can't be folded into the
      // group line — list them against the unit they came from.
      const notes = g.units.filter(u => u.e.notes)
        .map(u => `<small class="barm-note"><b>${u.e.label ? esc(u.e.label) : u.n}</b> ${esc(u.e.notes)}</small>`).join('');

      return `<div class="barm barm-group${manned === 0 ? ' is-idle' : ''}">
        <div class="barm-k">
          <b>${esc(w.name)}${g.units.length > 1 ? ` <span class="barm-x">×${g.units.length}</span>` : ''}</b>
          <small>${esc(w.damage || '—')} · ${esc(w.range || '—')} · crew ${Utils.int(w.crew)}${g.units.length > 1 ? ' each' : ''}${manned ? ` · ${groupCrew} crew mounted` : ''}</small>
          ${notes}
        </div>
        <span class="chip ${idle === 0 ? 'ok' : ''}">${esc(status)}</span>
        <div class="barm-units">${g.units.map(unit).join('')}</div>
      </div>`;
    }).join('');

    return `<details class="compact-board bastion-board" ${Board.attr(`bastion-arms-${bastion.id}`, rows.length > 0)}>
      <summary><span>Armaments</span><span class="chip">${rows.length}</span></summary>
      <div class="board-body">
        <div class="barm-list">${body || '<div class="empty empty-compact">Nothing mounted here yet.</div>'}</div>
        ${rows.length ? `<div class="barm-crew${short ? ' is-short' : ''}">
          <span>Crew to fire everything manned</span><b>${crew} of ${stationed} stationed</b>
          ${short ? '<em>Not enough stationed crew to work every mounted weapon.</em>' : ''}</div>` : ''}
        <div class="list-actions"><button class="button small" onclick="Forms.bastionArmament('${esc(bastion.id)}')">Mount a weapon</button></div>
      </div></details>`;
  };
})();
