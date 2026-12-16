/*
  39-fleet.js — v41.45  Fleet

  Fleet leaves Holdings and becomes its own screen carrying two things:

    * "Player Vessels" — state.fleet, the ships the party owns. Same records, same
      cards, same forms; they simply live here now instead of in a Holdings tab.
    * The fleet combat sheet — state.fleetSheet: fleet name, doctrine,
      significant characters, one flagship, any number of squadrons.

  WHY TWO STORES RATHER THAN ONE
  ------------------------------
  state.fleet answers "what do we own" and is edited between sessions.
  fleetSheet answers "how is this battle going" and is edited every round. A
  squadron of six ships would otherwise have to invent six ownership records or
  give up its HP pool. Keeping them apart also means this whole feature is
  additive: nothing about the existing fleet records changed.

  THE DAMAGE MODEL
  ----------------
  The rules say damage is applied to one ship at a time, a ship is destroyed at
  0, and the squadron's damage dice fall as ships are lost. Tracking six hulls
  individually gives the DM bookkeeping for no information, because the rules
  never care WHICH ship dies — only how many are left. So:

      maxHp        = shipCount x perShipHp(shipType)
      shipsAfloat  = ceil(hp / perShipHp)      capped at shipCount
      damage dice  = 1 (1-2 afloat), 2 (3-4), 3 (5-6)
      damage bonus = +1 per die                 (v41.67: was a flat +1)

  One pool, and ships-afloat and the dice fall out of it exactly as the rules
  describe. Enter a hit, watch a ship go, watch the dice step down.

  v41.67: the flagship is a squadron of exactly one ship. It carries the same
  ship type and armament as a squadron, so its hits, movement and damage are
  derived the same way instead of being typed in by hand.

  WHY THIS FILE LOADS LAST
  ------------------------
  Render.holdings is defined in 23-bastions.js and REDEFINED in
  24-bastion-ux.js, which wins. This module loads after both and wraps whatever
  won, so the Fleet tab can be pulled out of Holdings without editing either
  file. Forms.fleet and Actions.saveFleet are likewise last redefined in
  23-bastions.js and are reused here untouched, not reimplemented.
*/
(() => {
  'use strict';

  const esc = s => Utils.esc(s);
  const sheet = () => {
    if (!state.fleetSheet || typeof state.fleetSheet !== 'object' || Array.isArray(state.fleetSheet)) {
      state.fleetSheet = Utils.clone(DefaultState.fleetSheet);
    }
    const fs = state.fleetSheet;
    if (!Array.isArray(fs.characters)) fs.characters = [];
    if (!Array.isArray(fs.squadrons)) fs.squadrons = [];
    if (!fs.flagship || typeof fs.flagship !== 'object') fs.flagship = Utils.clone(DefaultState.fleetSheet.flagship);
    Fleet.normalizeFlagship(fs.flagship);
    return fs;
  };

  // Ship classes, straight from the fleet rules.
  const SHIP_TYPES = Object.freeze({
    light:    { label: 'Light',    hp: 10, move: 2, eg: 'Keelboat, Longship' },
    moderate: { label: 'Moderate', hp: 15, move: 3, eg: 'Junk, Sailing Ship' },
    heavy:    { label: 'Heavy',    hp: 20, move: 2, eg: 'Galley, Warship' }
  });
  // v41.67: the damage bonus scales with the dice (2d8 + 2, 3d8 + 3), so the
  // option text states the die and the rule rather than a single-die example.
  const ARMAMENTS = Object.freeze({
    light:  { label: 'Light',  die: 4, text: 'd4, +1 per die' },
    medium: { label: 'Medium', die: 6, text: 'd6, +1 per die' },
    heavy:  { label: 'Heavy',  die: 8, text: 'd8, +1 per die' }
  });

  const DOCTRINES = Object.freeze([
    { id:'line',     name:'Line of Battle',  text:'Squadrons gain +1 Attack and +1 Defence while adjacent to another allied squadron.' },
    { id:'quarters', name:'General Quarters',text:'All squadrons gain +1 to attack rolls.' },
    { id:'control',  name:'Damage Control',  text:'All squadrons gain +1 Defence. The first time each squadron is hit each round, it reduces that damage by 1.' },
    { id:'warded',   name:'Warded Fleet',    text:'All squadrons reduce incoming damage by 1 per attack.' },
    { id:'gunners',  name:'Master Gunners',  text:'Once per round, one squadron may increase all damage dice one step (d4 > d6 > d8), to a maximum of d8.' },
    { id:'close',    name:'Close for Action',text:'Squadrons gain +1 damage per damage die on boarding attacks.' },
    { id:'press',    name:'Press of Sail',   text:'+1 damage on ranged attacks; squadrons also suffer +1 damage from all incoming ranged attacks.' },
    { id:'helm',     name:'Master the Helm', text:'All squadrons gain +1 movement and one additional 45-degree turn.' },
    { id:'longgun',  name:'Long Gun',        text:'Increase the maximum range to 1200 ft (4 squares).' },
    { id:'repairs',  name:'Running Repairs', text:'At the end of each round, one damaged squadron regains 5 HP (cannot exceed maximum).' }
  ]);
  const doctrineById = id => DOCTRINES.find(d => d.id === String(id || '')) || null;

  // --- derived squadron numbers -------------------------------------------
  const Fleet = {
    perShipHp(sq) { return (SHIP_TYPES[sq?.shipType] || SHIP_TYPES.moderate).hp; },
    shipCount(sq) { return Math.max(1, Math.min(6, Number(sq?.shipCount) || 1)); },
    maxHp(sq) { return Fleet.perShipHp(sq) * Fleet.shipCount(sq); },
    hp(sq) {
      const max = Fleet.maxHp(sq);
      const raw = Number(sq?.hp);
      return Math.max(0, Math.min(max, Number.isFinite(raw) ? raw : max));
    },
    shipsAfloat(sq) {
      const hp = Fleet.hp(sq);
      if (hp <= 0) return 0;
      return Math.min(Fleet.shipCount(sq), Math.ceil(hp / Fleet.perShipHp(sq)));
    },
    diceCount(sq) {
      const afloat = Fleet.shipsAfloat(sq);
      if (afloat <= 0) return 0;
      if (afloat <= 2) return 1;
      if (afloat <= 4) return 2;
      return 3;
    },
    damageText(sq) {
      const n = Fleet.diceCount(sq);
      if (!n) return 'Destroyed';
      const arm = ARMAMENTS[sq?.armament] || ARMAMENTS.medium;
      return `${n}d${arm.die} + ${n}`;
    },
    movement(sq) {
      const override = String(sq?.movement || '').trim();
      if (override) return override;
      return `${(SHIP_TYPES[sq?.shipType] || SHIP_TYPES.moderate).move} squares`;
    },
    destroyed(sq) { return Fleet.shipsAfloat(sq) <= 0; },
    // Every squadron back to full. Used by "Reset battle".
    restoreAll() {
      sheet().squadrons.forEach(sq => { sq.hp = Fleet.maxHp(sq); });
      const fs = sheet();
      fs.flagship.hp = Fleet.maxHp(fs.flagship);
    },
    // v41.67: the flagship is a one-ship squadron. Before this it held typed-in
    // maxHp and damage strings; a record without a ship type is one of those.
    // Its type is inferred from the old max where that matches a class, damage
    // already taken carries over, and the hand-typed fields go. Idempotent: a
    // record that already has a valid type only has shipCount pinned to 1.
    normalizeFlagship(f) {
      if (!f || typeof f !== 'object') return f;
      if (!SHIP_TYPES[f.shipType]) {
        const oldMax = Math.max(0, Number(f.maxHp) || 0);
        const type = Object.keys(SHIP_TYPES).find(k => SHIP_TYPES[k].hp === oldMax) || 'moderate';
        const newMax = SHIP_TYPES[type].hp;
        const oldHp = Math.max(0, Math.min(oldMax, Number(f.hp) || 0));
        f.shipType = type;
        f.hp = oldMax > 0 ? Math.max(0, newMax - (oldMax - oldHp)) : newMax;
        delete f.maxHp;
        delete f.damage;
      }
      if (!ARMAMENTS[f.armament]) f.armament = 'medium';
      f.shipCount = 1;
      return f;
    }
  };
  window.Fleet = Fleet;
  // v46.1: 117 names the chosen doctrine on the Fleet board.
  Fleet.doctrines = () => DOCTRINES.slice();

  // --- who can do what -----------------------------------------------------
  // The fleet belongs to the party, so players run it. Deleting a squadron or
  // the flagship is destructive and stays with the DM, like every other delete.
  const canEdit = () => true;
  const canDelete = () => App.isDM();

  // --- name resolution for admiral / commodore / characters ----------------
  // A link can point at a Codex NPC or at a crew roster member. Stored as an
  // id (npc:<id> or crew:<name>); free text is still allowed and stored raw in
  // the *Name field, so nothing is lost if the NPC is later deleted.
  function personOptions(selected) {
    const npcs = (state.npcs || []).filter(n => n && n.name)
      .slice().sort((a, b) => a.name.localeCompare(b.name));
    // v41.74: someone who left the campaign is not offered for new commands.
    const crew = (state.roster || []).filter(r => r && r.name && (App.rosterIsActive ? App.rosterIsActive(r) : r.active !== false))
      .slice().sort((a, b) => a.name.localeCompare(b.name));
    const sel = String(selected || '');
    const opt = (v, label) => `<option value="${esc(v)}"${sel === v ? ' selected' : ''}>${esc(label)}</option>`;
    return [
      opt('', '— none —'),
      npcs.length ? `<optgroup label="Codex NPCs">${npcs.map(n => opt(`npc:${n.id}`, n.name)).join('')}</optgroup>` : '',
      crew.length ? `<optgroup label="Crew">${crew.map(r => opt(`crew:${r.name}`, App.displayName?.(r.name) || r.name)).join('')}</optgroup>` : ''
    ].join('');
  }
  function personName(link, fallback) {
    const raw = String(link || '');
    if (raw.startsWith('npc:')) {
      const npc = (state.npcs || []).find(n => String(n.id) === raw.slice(4));
      if (npc) return npc.name;
    }
    if (raw.startsWith('crew:')) {
      const name = raw.slice(5);
      return App.displayName?.(name) || name;
    }
    return String(fallback || '');
  }
  // A linked person becomes a tappable chip that opens their entry over the
  // Fleet screen. v41.75: player characters link too, and both open the record
  // itself — Components.npcDetailCard never existed, so this used to fall back
  // to the whole Codex NPC list.
  function personChip(link, fallback) {
    const label = personName(link, fallback);
    if (!label) return '<span class="fleet-person-empty">Unassigned</span>';
    const raw = String(link || '');
    if (raw.startsWith('npc:')) {
      const npc = (state.npcs || []).find(n => String(n.id) === raw.slice(4));
      if (npc) return `<button type="button" class="fleet-person-link" onclick="Fleet.openNpc('${esc(npc.id)}')">${esc(label)}</button>`;
    }
    if (raw.startsWith('crew:')) {
      const r = (App.rosterEntries?.() || []).find(x => x && x.name === raw.slice(5) && x.role !== 'dm');
      if (r) return `<button type="button" class="fleet-person-link" onclick="Fleet.openCrew('${esc(r.id)}')">${esc(label)}</button>`;
    }
    return `<span class="fleet-person">${esc(label)}</span>`;
  }
  Fleet.openNpc = function(id) {
    const npc = (state.npcs || []).find(n => String(n.id) === String(id));
    if (!npc) return App.toast('That NPC is no longer in the Codex.');
    if (typeof App.openNpc === 'function') App.openNpc(npc.id);
    else App.go('npcs');
  };
  Fleet.openCrew = function(id) {
    if (typeof App.openRosterProfile === 'function') App.openRosterProfile(String(id));
    else App.toast('That profile is no longer in the party.');
  };

  // --- the screen ----------------------------------------------------------
  Render.fleet = function() {
    const host = document.getElementById('screen-fleet');
    if (!host) return;
    const fs = sheet();
    const vessels = (state.fleet || []).filter(f => (f.kind || '').toLowerCase() === 'ship');
    const doctrine = doctrineById(fs.doctrine);
    const squads = fs.squadrons;
    const afloatTotal = squads.reduce((n, sq) => n + Fleet.shipsAfloat(sq), 0);
    const activeSquads = squads.filter(sq => !Fleet.destroyed(sq)).length;

    host.innerHTML = `
      <div class="screen-title">
        <div><h2>Fleet</h2><p class="screen-intro">${fs.name ? esc(fs.name) : 'The party\u2019s fleet, its doctrine and its order of battle.'}</p></div>
        <div class="button-row"><button class="button small secondary" onclick="Forms.fleetSheet()">Fleet details</button></div>
      </div>
      <div class="tile-grid">
        ${Components.metric('Squadrons', activeSquads, `${squads.length} on the sheet`)}
        ${Components.metric('Ships afloat', afloatTotal, 'across all squadrons')}
        ${Components.metric('Player Vessels', vessels.length, 'tracked ships')}
      </div>
      ${doctrineCard(fs, doctrine)}
      ${charactersCard(fs)}
      ${flagshipCard(fs)}
      ${squadronsSection(squads)}
      ${vesselsSection(vessels)}`;
  };

  function doctrineCard(fs, doctrine) {
    return `<section class="card fleet-card">
      <div class="section-title"><h3>Doctrine</h3><span class="hint">${doctrine ? 'one only, fleet-wide' : 'not chosen'}</span></div>
      ${doctrine
        ? `<div class="fleet-doctrine"><div class="fleet-doctrine-name">${esc(doctrine.name)}</div><p class="fleet-doctrine-text">${esc(doctrine.text)}</p></div>`
        : '<div class="empty">No doctrine chosen. A fleet picks one and cannot change it.</div>'}
      <div class="button-row"><button class="button small secondary" onclick="Forms.fleetDoctrine()">${doctrine ? 'Change doctrine' : 'Choose doctrine'}</button></div>
      ${doctrine ? '<div class="rule-note compact-rule">If the flagship is destroyed, the fleet loses its doctrine immediately.</div>' : ''}
    </section>`;
  }

  function charactersCard(fs) {
    const rows = fs.characters.map(c => `<div class="fleet-person-row">
      <div class="fleet-person-row-body">
        <div class="fleet-person-row-name">${personChip(c.link, c.name)}</div>
        ${c.notes ? `<div class="fleet-person-row-note">${esc(c.notes)}</div>` : ''}
      </div>
      <button type="button" class="button small secondary" onclick="Forms.fleetCharacter('${esc(c.id)}')">Edit</button>
    </div>`).join('');
    // v41.75: the rows are a grid now, so nine people no longer fill a screen.
    // Still direct children of the card, which is what 44-reorder drags.
    return `<section class="card fleet-card fleet-characters">
      <div class="section-title"><h3>Significant characters</h3><span class="hint">${fs.characters.length}</span></div>
      ${rows || '<div class="empty">Nobody listed yet. Captains, officers, spellcasters — anyone who sways how the fleet fights.</div>'}
      <div class="button-row"><button class="button small secondary" onclick="Forms.fleetCharacter('')">Add character</button></div>
    </section>`;
  }

  // v41.67: a one-ship squadron. Same derived numbers as squadronCard, and the
  // same Damage / Heal pair, with the admiral in the commodore's place.
  function flagshipCard(fs) {
    const f = fs.flagship;
    const named = String(f.name || '').trim();
    const type = SHIP_TYPES[f.shipType] || SHIP_TYPES.moderate;
    const maxHp = Fleet.maxHp(f);
    const hp = Fleet.hp(f);
    const sunk = Fleet.destroyed(f);
    return `<section class="card fleet-card fleet-flagship${sunk ? ' is-destroyed' : ''}">
      <div class="section-title"><h3>Flagship</h3><span class="hint">${named ? (sunk ? 'destroyed' : 'command unit') : 'not set'}</span></div>
      ${named ? `
        <div class="fleet-flagship-name">${esc(named)}${sunk ? ' <span class="chip warn">Destroyed</span>' : ''}</div>
        <div class="fleet-squadron-config">${esc(type.label)} ship \u00b7 ${esc((ARMAMENTS[f.armament] || ARMAMENTS.medium).label)} guns</div>
        <div class="fleet-person-row-name">Admiral: ${personChip(f.admiralNpcId, f.admiralName)}</div>
        ${hpBar('flagship', hp, maxHp, sunk)}
        <div class="fleet-stat-grid">
          ${stat('Movement', Fleet.movement(f))}
          ${stat('Hits', `${hp} / ${maxHp}`)}
          ${stat('DV', f.dv || '—')}
          ${stat('AV', f.av || '—')}
          ${stat('Damage', Fleet.damageText(f))}
        </div>
        ${f.notes ? `<p class="fleet-notes">${esc(f.notes)}</p>` : ''}
        ${quickButtons('Fleet.promptDamageFlagship', '', 'flagship')}
        ${sunk ? '<div class="rule-note compact-rule">The flagship is destroyed, so the fleet has lost its doctrine.</div>' : ''}
      ` : '<div class="empty">No flagship yet. A fleet has exactly one.</div>'}
      <div class="button-row"><button class="button small secondary" onclick="Forms.fleetFlagship()">${named ? 'Edit flagship' : 'Set flagship'}</button></div>
    </section>`;
  }

  // v41.67: Damage and Heal, each asking for the amount. Fixed 1 and 5 steps
  // went: damage comes off dice, so an exact 1 or 5 is rarely what was rolled.
  function quickButtons(fn, id, label) {
    const arg = id ? `'${esc(id)}',` : '';
    return `<div class="fleet-quick" role="group" aria-label="Adjust ${esc(label)} hits">
      <button type="button" class="button small secondary" onclick="${fn}(${arg}1)">Damage</button>
      <button type="button" class="button small secondary" onclick="${fn}(${arg}-1)">Heal</button>
    </div>`;
  }

  function stat(label, value) {
    return `<div class="fleet-stat"><div class="fleet-stat-label">${esc(label)}</div><div class="fleet-stat-value">${esc(value)}</div></div>`;
  }

  // The bar is decorative; the numbers beside it carry the same information in
  // text, so nothing here depends on reading a colour.
  function hpBar(key, hp, max, destroyed, note = '') {
    const pct = max > 0 ? Math.round((hp / max) * 100) : 0;
    return `<div class="fleet-hp">
      <div class="fleet-hp-track"><div class="fleet-hp-fill${destroyed ? ' is-out' : ''}" style="width:${pct}%"></div></div>
      <div class="fleet-hp-line">
        <span class="fleet-hp-text">${hp} / ${max} HP${destroyed ? ' \u2014 destroyed' : ''}</span>
        ${note ? `<span class="fleet-afloat">${esc(note)}</span>` : ''}
      </div>
    </div>`;
  }

  function squadronsSection(squads) {
    const cards = squads.map(sq => squadronCard(sq)).join('');
    return `<section class="fleet-squadrons">
      <div class="section-title"><h3>Squadrons</h3><span class="hint">${squads.length}</span></div>
      ${cards || '<div class="empty">No squadrons yet. Each holds 2\u20136 ships of one type.</div>'}
      <div class="button-row"><button class="button small primary" onclick="Forms.fleetSquadron('')">Add squadron</button>
      ${squads.length ? '<button class="button small secondary" onclick="Fleet.resetBattle()">Reset battle</button>' : ''}</div>
    </section>`;
  }

  function squadronCard(sq) {
    const type = SHIP_TYPES[sq.shipType] || SHIP_TYPES.moderate;
    const max = Fleet.maxHp(sq);
    const hp = Fleet.hp(sq);
    const afloat = Fleet.shipsAfloat(sq);
    const total = Fleet.shipCount(sq);
    const dead = Fleet.destroyed(sq);
    const lost = total - afloat;
    return `<section class="card fleet-card fleet-squadron${dead ? ' is-destroyed' : ''}">
      <div class="fleet-squadron-head">
        <div>
          <div class="fleet-squadron-name">${esc(sq.name || 'Squadron')}${dead ? ' <span class="chip warn">Destroyed</span>' : ''}</div>
          <div class="fleet-squadron-config">${total} \u00d7 ${esc(type.label)} \u00b7 ${esc((ARMAMENTS[sq.armament] || ARMAMENTS.medium).label)} guns</div>
        </div>
        <button type="button" class="button small secondary" onclick="Forms.fleetSquadron('${esc(sq.id)}')">Edit</button>
      </div>
      <div class="fleet-person-row-name">Commodore: ${personChip(sq.commodoreLink, sq.commodoreName)}</div>
      ${hpBar(sq.id, hp, max, dead, `${afloat} of ${total} afloat${lost > 0 ? ` \u00b7 ${lost} lost` : ''}`)}
      <div class="fleet-stat-grid">
        ${stat('Movement', Fleet.movement(sq))}
        ${stat('Hits', `${hp} / ${max}`)}
        ${stat('DV', sq.dv || '—')}
        ${stat('AV', sq.av || '—')}
        ${stat('Damage', Fleet.damageText(sq))}
      </div>
      ${dead ? '<div class="rule-note compact-rule">Leave the token on the mat: a destroyed squadron becomes an obstacle and gives cover.</div>' : ''}
      ${quickButtons('Fleet.promptDamage', sq.id, sq.name || 'squadron')}
      ${specialShips(sq)}
      ${sq.notes ? `<p class="fleet-notes">${esc(sq.notes)}</p>` : ''}
    </section>`;
  }

  // Individual hulls are not tracked, but a squadron can still name the ships
  // that matter and point at their Codex entries.
  function specialShips(sq) {
    const ids = Array.isArray(sq.specialShipIds) ? sq.specialShipIds : [];
    const ships = ids.map(id => (state.ships || []).find(s => String(s.id) === String(id))).filter(Boolean);
    return `<details class="fleet-special">
      <summary>Notable ships <span class="fcount">${ships.length}</span></summary>
      <div class="fleet-special-body">
        ${ships.length
          ? ships.map(s => `<button type="button" class="fleet-person-link" onclick="Fleet.openShip('${esc(s.id)}')">${esc(s.name)}</button>`).join('')
          : '<div class="empty">No named ships in this squadron.</div>'}
        <div class="button-row"><button class="button small secondary" onclick="Forms.fleetSquadronShips('${esc(sq.id)}')">Choose ships</button></div>
      </div>
    </details>`;
  }
  Fleet.openShip = function(id) {
    const ship = (state.ships || []).find(s => String(s.id) === String(id));
    if (!ship) return App.toast('That ship is no longer in the Codex.');
    if (typeof App.openShip === 'function') App.openShip(ship.id);
    else App.go('ships');
  };

  function vesselsSection(vessels) {
    return `<section class="fleet-vessels">
      <div class="section-title"><h3>Player Vessels</h3><span class="hint">${vessels.length} tracked ship${vessels.length === 1 ? '' : 's'}</span></div>
      <div class="holding-grid">${vessels.map(v => Components.holdingCard(v)).join('') || '<div class="empty">No fleet ships yet.</div>'}</div>
      <div class="button-row"><button class="button small secondary" onclick="Forms.fleet('', 'Ship')">Add ship</button></div>
    </section>`;
  }

  // --- live damage ---------------------------------------------------------
  Fleet.damage = async function(id, amount) {
    const sq = sheet().squadrons.find(s => String(s.id) === String(id));
    if (!sq) return;
    const before = Fleet.shipsAfloat(sq);
    const max = Fleet.maxHp(sq);
    sq.hp = Math.max(0, Math.min(max, Fleet.hp(sq) - Number(amount || 0)));
    const after = Fleet.shipsAfloat(sq);
    Store.saveLocal();
    Render.fleet();
    Fleet.repaintBattle();
    if (after < before) {
      const lost = before - after;
      App.toast(after === 0
        ? `${sq.name || 'Squadron'} destroyed.`
        : `${lost} ship${lost === 1 ? '' : 's'} lost \u2014 damage now ${Fleet.damageText(sq)}.`);
    }
    Fleet.queueCommit();
  };
  // v41.47: was a native prompt(). It ignored the app's design language, and on
  // a phone it is a cramped OS dialog with no context. This is a normal modal
  // with a number pad, and separate Damage / Repair buttons so nobody has to
  // remember that a minus sign means healing.
  // v41.67: sign picks the mode (1 damage, -1 heal); the card's two buttons
  // open the same modal in one mode or the other, so it has one action.
  Fleet.promptDamage = function(id, sign = 1) {
    const sq = sheet().squadrons.find(s => String(s.id) === String(id));
    if (!sq) return;
    Forms.fleetDamage('squadron', id, sq.name || 'this squadron', sign);
  };
  Fleet.promptDamageFlagship = function(sign = 1) {
    const f = sheet().flagship;
    Forms.fleetDamage('flagship', '', f.name || 'the flagship', sign);
  };
  // v46.36 (Dave): the note said "At 0 hits the flagship is destroyed", which read as if
  // it would take no more. It now says what is left, and what this hit leaves, as you type.
  const target = (kind, id) => kind === 'flagship' ? sheet().flagship : sheet().squadrons.find(s => String(s.id) === String(id));
  const hitsLine = (x, kind, hp) => {
    const max = Fleet.maxHp(x), probe = { ...x, hp };
    if (kind === 'flagship') return `${hp} of ${max} hits${hp <= 0 ? ' · sunk, and the fleet loses its doctrine' : ''}`;
    return `${hp} of ${max} hits · ${Fleet.shipsAfloat(probe)} of ${Fleet.shipCount(x)} ships afloat`;
  };
  Fleet.previewDamage = function(kind, id, sign) {
    const x = target(kind, id), out = document.getElementById('fleetDmgAfter');
    if (!x || !out) return;
    const n = Math.abs(Number(document.getElementById('fleetDmgAmount')?.value || 0)) || 0;
    if (!n) { out.textContent = ''; return; }
    const hp = Math.max(0, Math.min(Fleet.maxHp(x), Fleet.hp(x) - n * Number(sign)));
    const lost = kind === 'flagship' ? 0 : Fleet.shipsAfloat(x) - Fleet.shipsAfloat({ ...x, hp });
    out.textContent = `After: ${hitsLine(x, kind, hp)}${lost > 0 ? ` (${lost} sunk)` : lost < 0 ? ` (${-lost} back in the line)` : ''}`;
  };
  Forms.fleetDamage = function(kind, id, label, sign = 1) {
    const heal = Number(sign) < 0;
    const x = target(kind, id);
    const now = x ? hitsLine(x, kind, Fleet.hp(x)) : '';
    const per = kind === 'flagship' || !x ? '' : ` Every ${Fleet.perShipHp(x)} hits lost sinks a ship.`;
    Modal.open(heal ? 'Repair' : 'Damage', `<div class="form-grid">
      <div class="row-sub">${heal ? `How many hits does <b>${esc(label)}</b> get back?` : `How much damage did you roll against <b>${esc(label)}</b>?`}</div>
      <div><label for="fleetDmgAmount">Amount</label>
        <input id="fleetDmgAmount" type="number" inputmode="numeric" min="0" value="" autocomplete="off" oninput="Fleet.previewDamage('${esc(kind)}','${esc(id)}',${heal ? -1 : 1})"></div>
      <div class="rule-note compact-rule fleet-dmg-now"><b>Now: ${esc(now)}</b>${heal ? '' : esc(per)}<div id="fleetDmgAfter" aria-live="polite"></div></div>
    </div><div class="form-actions">
      <button class="button primary" onclick="Actions.applyFleetDamage('${esc(kind)}','${esc(id)}',${heal ? -1 : 1})">${heal ? 'Repair' : 'Apply damage'}</button>
      <button class="button secondary" onclick="Modal.dismiss()">Cancel</button>
    </div>`);
    setTimeout(() => document.getElementById('fleetDmgAmount')?.focus(), 60);
  };
  Actions.applyFleetDamage = function(kind, id, sign) {
    const raw = String(document.getElementById('fleetDmgAmount')?.value || '').trim();
    const n = Math.abs(Number(raw));
    if (!raw || !Number.isFinite(n) || !n) return App.toast('Enter an amount first.');
    Modal.close();
    if (kind === 'flagship') Fleet.damageFlagship(n * Number(sign));
    else Fleet.damage(id, n * Number(sign));
  };
  Fleet.damageFlagship = async function(amount) {
    const f = sheet().flagship;
    const before = Fleet.hp(f);
    f.hp = Math.max(0, Math.min(Fleet.maxHp(f), before - Number(amount || 0)));
    Store.saveLocal();
    Render.fleet();
    Fleet.repaintBattle();
    if (f.hp <= 0 && before > 0) App.toast('Flagship destroyed \u2014 the fleet loses its doctrine.');
    Fleet.queueCommit();
  };
  // Hits land in bursts during a round. Committing on every tap would spam the
  // log and the sync queue, so the durable write is debounced; saveLocal above
  // means nothing is lost if the tab closes first.
  // v46.36: Ship › Battle › Fleet shows the hits too; without this it caught up only
  // when the debounced commit below re-rendered everything.
  Fleet.repaintBattle = function() {
    if (typeof Battle !== 'undefined' && document.querySelector('#screen-overview .sbt-screen')) Battle.render();
  };
  let commitTimer = null;
  Fleet.queueCommit = function() {
    clearTimeout(commitTimer);
    commitTimer = setTimeout(() => { Actions.commit('Fleet damage'); }, 2500);
  };
  Fleet.resetBattle = async function() {

    Fleet.restoreAll();
    await Actions.commit('Reset fleet battle');
    Render.fleet();
    App.toast('Fleet restored to full strength.');
  };

  // --- forms ---------------------------------------------------------------
  Forms.fleetSheet = function() {
    const fs = sheet();
    Modal.open('Fleet details', `<div class="form-grid">
      <div><label for="fleetName">Fleet name</label><input id="fleetName" value="${esc(fs.name)}" placeholder="e.g. The Chelish Blockade" autocomplete="off" maxlength="60"></div>
    </div><div class="form-actions">
      <button class="button primary" onclick="Actions.saveFleetSheet()">Save</button>
      <button class="button secondary" onclick="Modal.close()">Cancel</button>
    </div>`);
  };
  Actions.saveFleetSheet = async function() {
    sheet().name = String(document.getElementById('fleetName')?.value || '').trim().slice(0, 60);
    Modal.close();
    await Actions.commit('Edited fleet details');
    Render.fleet();
  };

  Forms.fleetDoctrine = function() {
    const fs = sheet();
    const rows = DOCTRINES.map(d => `<label class="fleet-doctrine-option">
      <input type="radio" name="fleetDoctrine" value="${esc(d.id)}"${fs.doctrine === d.id ? ' checked' : ''}>
      <span><span class="fleet-doctrine-name">${esc(d.name)}</span><span class="fleet-doctrine-text">${esc(d.text)}</span></span>
    </label>`).join('');
    Modal.open('Choose doctrine', `<div class="form-grid">
      <div class="row-sub">A fleet picks one doctrine and it applies to every squadron. By the rules it cannot be changed once chosen \u2014 the app lets you correct a mistake, but that is on you and your DM.</div>
      <div class="fleet-doctrine-list">${rows}</div>
    </div><div class="form-actions">
      <button class="button primary" onclick="Actions.saveFleetDoctrine()">Save</button>
      <button class="button secondary" onclick="Modal.close()">Cancel</button>
    </div>`);
  };
  Actions.saveFleetDoctrine = async function() {
    const picked = document.querySelector('input[name="fleetDoctrine"]:checked');
    sheet().doctrine = picked ? String(picked.value) : '';
    Modal.close();
    await Actions.commit('Set fleet doctrine', { doctrine: doctrineById(sheet().doctrine)?.name || 'none' });
    Render.fleet();
  };

  Forms.fleetCharacter = function(id) {
    const fs = sheet();
    const c = id ? fs.characters.find(x => String(x.id) === String(id)) : null;
    if (id && !c) return;
    Modal.open(c ? 'Edit character' : 'Add character', `<div class="form-grid">
      <div><label for="fcLink">Who</label><select id="fcLink">${personOptions(c?.link)}</select>
        <div class="row-sub">Pick a Codex NPC or a party member, or leave this on none and type a name below.</div></div>
      <div><label for="fcName">Name if not linked</label><input id="fcName" value="${esc(c?.name || '')}" autocomplete="off" maxlength="60"></div>
      <div><label for="fcNotes">Notes</label><textarea id="fcNotes" rows="3" maxlength="400">${esc(c?.notes || '')}</textarea></div>
    </div><div class="form-actions">
      <button class="button primary" onclick="Actions.saveFleetCharacter('${esc(id || '')}')">Save</button>
      ${c && canDelete() ? `<button class="button danger" onclick="Actions.deleteFleetCharacter('${esc(c.id)}')">Delete</button>` : ''}
      <button class="button secondary" onclick="Modal.close()">Cancel</button>
    </div>`);
  };
  Actions.saveFleetCharacter = async function(id) {
    const fs = sheet();
    const link = String(document.getElementById('fcLink')?.value || '');
    const name = String(document.getElementById('fcName')?.value || '').trim().slice(0, 60);
    const notes = String(document.getElementById('fcNotes')?.value || '').trim().slice(0, 400);
    if (!link && !name) return App.toast('Pick someone or type a name.');
    const existing = id ? fs.characters.find(x => String(x.id) === String(id)) : null;
    if (existing) Object.assign(existing, { link, name, notes });
    else fs.characters.push({ id: Utils.uid('fchar'), link, name, notes });
    Modal.close();
    await Actions.commit(existing ? 'Edited fleet character' : 'Added fleet character', { name: personName(link, name) });
    Render.fleet();
  };
  Actions.deleteFleetCharacter = async function(id) {
    if (!canDelete()) return App.toast('Only the DM can delete.');
    const fs = sheet();
    const c = fs.characters.find(x => String(x.id) === String(id));
    if (!c) return;
    fs.characters = fs.characters.filter(x => String(x.id) !== String(id));
    Modal.close();
    await Actions.commit('Removed fleet character');
    Render.fleet();
  };

  // v41.67: laid out like the squadron form, minus the ship count. Hits and
  // damage are derived from type and armament, so they are no longer fields.
  Forms.fleetFlagship = function() {
    const f = sheet().flagship;
    const typeOpts = Object.entries(SHIP_TYPES).map(([k, v]) =>
      `<option value="${k}"${f.shipType === k ? ' selected' : ''}>${esc(v.label)} \u2014 ${v.hp} HP (${esc(v.eg)})</option>`).join('');
    const armOpts = Object.entries(ARMAMENTS).map(([k, v]) =>
      `<option value="${k}"${f.armament === k ? ' selected' : ''}>${esc(v.label)} \u2014 ${esc(v.text)}</option>`).join('');
    Modal.open('Flagship', `<div class="form-grid">
      <div><label for="fsName">Ship name</label><input id="fsName" value="${esc(f.name)}" autocomplete="off" maxlength="60"></div>
      <div><label for="fsType">Ship type</label><select id="fsType">${typeOpts}</select></div>
      <div><label for="fsArm">Armament</label><select id="fsArm">${armOpts}</select></div>
      <div><label for="fsAdmiral">Admiral</label><select id="fsAdmiral">${personOptions(f.admiralNpcId)}</select></div>
      <div><label for="fsAdmiralName">Admiral name if not linked</label><input id="fsAdmiralName" value="${esc(f.admiralName || '')}" autocomplete="off" maxlength="60"></div>
      <div><label for="fsMove">Movement override</label><input id="fsMove" value="${esc(f.movement || '')}" placeholder="blank = from ship type" autocomplete="off" maxlength="30"></div>
      <div><label for="fsDv">Defense Value</label><input id="fsDv" value="${esc(f.dv || '')}" placeholder="crew average, rounded down" autocomplete="off" maxlength="20"></div>
      <div><label for="fsAv">Attack Value</label><input id="fsAv" value="${esc(f.av || '')}" placeholder="e.g. +6" autocomplete="off" maxlength="20"></div>
      <div><label for="fsNotes">Notes</label><textarea id="fsNotes" rows="2" maxlength="400">${esc(f.notes || '')}</textarea></div>
      <div class="rule-note compact-rule">The flagship is a squadron of one ship: hits come from its type and damage from its armament. It coordinates rather than fights, and does not normally attack. If it is destroyed the fleet loses its doctrine immediately.</div>
    </div><div class="form-actions">
      <button class="button primary" onclick="Actions.saveFleetFlagship()">Save</button>
      <button class="button secondary" onclick="Modal.close()">Cancel</button>
    </div>`);
  };
  Actions.saveFleetFlagship = async function() {
    const f = sheet().flagship;
    const val = id => String(document.getElementById(id)?.value || '').trim();
    const prevMax = Fleet.maxHp(f);
    const prevHp = Fleet.hp(f);
    Object.assign(f, {
      name: val('fsName').slice(0, 60),
      shipType: SHIP_TYPES[val('fsType')] ? val('fsType') : f.shipType,
      armament: ARMAMENTS[val('fsArm')] ? val('fsArm') : f.armament,
      admiralNpcId: val('fsAdmiral'),
      admiralName: val('fsAdmiralName').slice(0, 60),
      movement: val('fsMove').slice(0, 30),
      dv: val('fsDv').slice(0, 20),
      av: val('fsAv').slice(0, 20),
      notes: val('fsNotes').slice(0, 400)
    });
    // Changing type mid-battle keeps the damage already taken, as squadrons do.
    const newMax = Fleet.maxHp(f);
    if (newMax !== prevMax) f.hp = Math.max(0, newMax - (prevMax - prevHp));
    Modal.close();
    await Actions.commit('Edited flagship', { ship: f.name });
    Render.fleet();
  };

  Forms.fleetSquadron = function(id) {
    const fs = sheet();
    const sq = id ? fs.squadrons.find(s => String(s.id) === String(id)) : null;
    if (id && !sq) return;
    const typeOpts = Object.entries(SHIP_TYPES).map(([k, v]) =>
      `<option value="${k}"${(sq?.shipType || 'moderate') === k ? ' selected' : ''}>${esc(v.label)} \u2014 ${v.hp} HP each (${esc(v.eg)})</option>`).join('');
    const armOpts = Object.entries(ARMAMENTS).map(([k, v]) =>
      `<option value="${k}"${(sq?.armament || 'medium') === k ? ' selected' : ''}>${esc(v.label)} \u2014 ${esc(v.text)}</option>`).join('');
    const countOpts = [2, 3, 4, 5, 6].map(n =>
      `<option value="${n}"${Fleet.shipCount(sq || {}) === n ? ' selected' : ''}>${n} ships</option>`).join('');
    Modal.open(sq ? 'Edit squadron' : 'Add squadron', `<div class="form-grid">
      <div><label for="sqName">Squadron name</label><input id="sqName" value="${esc(sq?.name || '')}" autocomplete="off" maxlength="60"></div>
      <div><label for="sqType">Ship type</label><select id="sqType">${typeOpts}</select></div>
      <div><label for="sqCount">Ships</label><select id="sqCount">${countOpts}</select>
        <div class="row-sub">A squadron holds 2\u20136 ships, all of the same type.</div></div>
      <div><label for="sqArm">Armament</label><select id="sqArm">${armOpts}</select></div>
      <div><label for="sqCommodore">Commodore</label><select id="sqCommodore">${personOptions(sq?.commodoreLink)}</select></div>
      <div><label for="sqCommodoreName">Commodore name if not linked</label><input id="sqCommodoreName" value="${esc(sq?.commodoreName || '')}" autocomplete="off" maxlength="60"></div>
      <div><label for="sqMove">Movement override</label><input id="sqMove" value="${esc(sq?.movement || '')}" placeholder="blank = from ship type" autocomplete="off" maxlength="30"></div>
      <div><label for="sqDv">Defense Value</label><input id="sqDv" value="${esc(sq?.dv || '')}" placeholder="crew average, rounded down" autocomplete="off" maxlength="20"></div>
      <div><label for="sqAv">Attack Value</label><input id="sqAv" value="${esc(sq?.av || '')}" placeholder="e.g. +6" autocomplete="off" maxlength="20"></div>
      <div><label for="sqNotes">Notes</label><textarea id="sqNotes" rows="2" maxlength="400">${esc(sq?.notes || '')}</textarea></div>
      <div class="rule-note compact-rule">Hits and damage are worked out for you: HP is ships \u00d7 type, the dice fall as ships are lost, and the damage bonus always equals the number of dice. DV and AV are crew averages, so you enter those.</div>
    </div><div class="form-actions">
      <button class="button primary" onclick="Actions.saveFleetSquadron('${esc(id || '')}')">Save</button>
      ${sq && canDelete() ? `<button class="button danger" onclick="Actions.deleteFleetSquadron('${esc(sq.id)}')">Delete squadron</button>` : ''}
      <button class="button secondary" onclick="Modal.close()">Cancel</button>
    </div>`);
  };
  Actions.saveFleetSquadron = async function(id) {
    const fs = sheet();
    const val = k => String(document.getElementById(k)?.value || '').trim();
    const name = val('sqName').slice(0, 60);
    if (!name) return App.toast('Give the squadron a name.');
    const existing = id ? fs.squadrons.find(s => String(s.id) === String(id)) : null;
    const prevMax = existing ? Fleet.maxHp(existing) : 0;
    const prevHp = existing ? Fleet.hp(existing) : 0;
    const target = existing || {
      id: Utils.uid('sqd'), hp: null, specialShipIds: []
    };
    Object.assign(target, {
      name,
      shipType: SHIP_TYPES[val('sqType')] ? val('sqType') : 'moderate',
      shipCount: Math.max(2, Math.min(6, Number(val('sqCount')) || 4)),
      armament: ARMAMENTS[val('sqArm')] ? val('sqArm') : 'medium',
      commodoreLink: val('sqCommodore'),
      commodoreName: val('sqCommodoreName').slice(0, 60),
      movement: val('sqMove').slice(0, 30),
      dv: val('sqDv').slice(0, 20),
      av: val('sqAv').slice(0, 20),
      notes: val('sqNotes').slice(0, 400)
    });
    if (!Array.isArray(target.specialShipIds)) target.specialShipIds = [];
    const newMax = Fleet.maxHp(target);
    // Reconfiguring mid-battle: keep the damage already taken rather than
    // silently healing or killing the squadron.
    if (!existing) target.hp = newMax;
    else if (prevMax !== newMax) target.hp = Math.max(0, Math.min(newMax, newMax - (prevMax - prevHp)));
    if (!existing) fs.squadrons.push(target);
    Modal.close();
    await Actions.commit(existing ? 'Edited squadron' : 'Added squadron', { squadron: name });
    Render.fleet();
  };
  Actions.deleteFleetSquadron = async function(id) {
    if (!canDelete()) return App.toast('Only the DM can delete a squadron.');
    const fs = sheet();
    const sq = fs.squadrons.find(s => String(s.id) === String(id));
    if (!sq) return;
    fs.squadrons = fs.squadrons.filter(s => String(s.id) !== String(id));
    Modal.close();
    await Actions.commit('Deleted squadron', { squadron: sq.name });
    Render.fleet();
  };

  Forms.fleetSquadronShips = function(id) {
    const sq = sheet().squadrons.find(s => String(s.id) === String(id));
    if (!sq) return;
    const chosen = new Set((sq.specialShipIds || []).map(String));
    const ships = (state.ships || []).slice().sort((a, b) => String(a.name).localeCompare(String(b.name)));
    const rows = ships.map(s => `<label class="fleet-ship-option">
      <input type="checkbox" value="${esc(s.id)}"${chosen.has(String(s.id)) ? ' checked' : ''}>
      <span>${esc(s.name)}</span></label>`).join('');
    Modal.open('Notable ships', `<div class="form-grid">
      <div class="row-sub">Individual hulls are not tracked, but you can name the ships that matter and link them to the Codex.</div>
      <div class="fleet-ship-list">${rows || '<div class="empty">No ships in the Codex yet.</div>'}</div>
    </div><div class="form-actions">
      <button class="button primary" onclick="Actions.saveFleetSquadronShips('${esc(id)}')">Save</button>
      <button class="button secondary" onclick="Modal.close()">Cancel</button>
    </div>`);
  };
  Actions.saveFleetSquadronShips = async function(id) {
    const sq = sheet().squadrons.find(s => String(s.id) === String(id));
    if (!sq) return;
    sq.specialShipIds = [...document.querySelectorAll('.fleet-ship-list input:checked')].map(el => el.value);
    Modal.close();
    await Actions.commit('Set squadron ships', { squadron: sq.name });
    Render.fleet();
  };

  // --- pull Fleet out of Holdings -----------------------------------------
  // Render.holdings is defined in 23-bastions.js and redefined in
  // 24-bastion-ux.js. This wraps the winner and strips the Fleet tab, so
  // neither file had to be edited.
  if (typeof Render.holdings === 'function') {
    const holdingsInner = Render.holdings.bind(Render);
    Render.holdings = function(...args) {
      if (typeof C !== 'undefined' && C.setHoldingsPane) C.setHoldingsPane('bastions');
      const out = holdingsInner(...args);
      const host = document.getElementById('screen-holdings');
      if (!host) return out;
      host.querySelectorAll('.fchip').forEach(chip => {
        if (/fleet/i.test(chip.textContent || '')) chip.remove();
      });
      const tabs = host.querySelector('.holdings-tabs');
      // One remaining tab is not a choice, so the row goes too.
      if (tabs && tabs.querySelectorAll('.fchip').length <= 1) tabs.remove();
      host.querySelectorAll('.holding-section').forEach(sec => {
        const h3 = sec.querySelector('h3');
        if (h3 && h3.textContent.trim().toLowerCase() === 'fleet') sec.remove();
      });
      const intro = host.querySelector('.screen-intro');
      if (intro && /fleet/i.test(intro.textContent)) intro.textContent = 'The party\u2019s map-linked Bastions.';
      return out;
    };
  }
})();
