/* web-v46.23: Ship › Fleet, redrawn (the "Ship battle" canvas: Fleet,
   Fleet-squadron, Vessel, Doctrine, D-Fleet, D-Doctrine).

   39 still owns the data and the rules: state.fleetSheet (name, doctrine,
   flagship, squadrons), the Fleet helpers (hits, ships afloat, dice), the
   damage sheet and the person links. This file replaces what a person sees:
     - the screen: the fleet's name and totals, Doctrine and Flagship rows,
       squadrons as rows with their commodore's face, party vessels as rows;
     - the squadron editor (also the flagship's): segmented size and guns, a
       ship stepper, DV and AV, and the worked-out hits, damage and moves,
       live as they change; a bottom sheet on a phone, the right-hand panel on
       a desktop (the chosen squadron, `sel`);
     - the doctrine sheet: the ten doctrines as cards, Choose <name>.
   39's and 117's Render.fleet (and 44's reorder pass) are replaced outright;
   reordering moved into the editor (Move up · Move down, 44's
   Actions.moveFleetSquadron). Significant characters are no longer shown
   (Alex: only useful as a squadron's commodore, which the face now shows);
   the data stays. */
const FleetScreen = (() => {
  const esc = s => Utils.esc(s == null ? '' : String(s));
  const icon = (name, size = 18) => (Components.icon ? Components.icon(name, { size }) : '');
  const SIZES = [['light', 'Light', 10, 2], ['moderate', 'Medium', 15, 3], ['heavy', 'Heavy', 20, 2]];
  const GUNS = [['light', 'Light', 4], ['medium', 'Medium', 6], ['heavy', 'Heavy', 8]];
  const sizeOf = k => SIZES.find(s => s[0] === k) || SIZES[1];
  const gunsOf = k => GUNS.find(g => g[0] === k) || GUNS[1];
  let sel = '';          // the squadron shown in the desktop panel ('' = first, 'flagship')
  let draft = null;      // the editor's working copy
  const desk = () => window.matchMedia && window.matchMedia('(min-width: 900px)').matches;
  const fs = () => {
    if (!state.fleetSheet || typeof state.fleetSheet !== 'object') state.fleetSheet = Utils.clone(DefaultState.fleetSheet);
    const f = state.fleetSheet;
    if (!Array.isArray(f.squadrons)) f.squadrons = [];
    if (!f.flagship || typeof f.flagship !== 'object') f.flagship = Utils.clone(DefaultState.fleetSheet.flagship);
    if (!Array.isArray(f.characters)) f.characters = [];
    // 39's sheet() did this on every draw: an old hand-typed flagship becomes a one-ship squadron.
    if (Fleet.normalizeFlagship) Fleet.normalizeFlagship(f.flagship);
    return f;
  };

  // People: a link is npc:<id> or crew:<name> (39's format), else free text.
  function person(link, fallback) {
    const raw = String(link || '');
    if (raw.startsWith('npc:')) {
      const n = (state.npcs || []).find(x => String(x.id) === raw.slice(4));
      if (n) return { name: n.name, src: Utils.safeImageUrl ? Utils.safeImageUrl(ImageCache.resolve('npcs', n) || '') : ImageCache.resolve('npcs', n) || '', pc: false };
    }
    if (raw.startsWith('crew:')) {
      const name = raw.slice(5);
      const r = (state.roster || []).find(x => x && x.name === name);
      return { name: App.displayName ? App.displayName(name) || name : name, src: r && App.rosterPrimarySrc ? App.rosterPrimarySrc(r) : '', pc: true };
    }
    const t = String(fallback || '').trim();
    return t ? { name: t, src: '', pc: false } : null;
  }
  const initials = n => String(n || '?').split(/\s+/).filter(Boolean).map(w => w[0]).join('').slice(0, 2).toUpperCase();
  const face = (p, cls = '') => `<span class="fl-face${p && p.pc ? ' is-pc' : ''}${cls}" ${p ? `title="${esc(p.name)}"` : 'aria-hidden="true"'}>${p && p.src ? `<img src="${esc(p.src)}" alt="">` : p ? esc(initials(p.name)) : icon('user-round', 16)}</span>`;
  function personOptions(selected) {
    const sel = String(selected || '');
    const opt = (v, l) => `<option value="${esc(v)}"${sel === v ? ' selected' : ''}>${esc(l)}</option>`;
    const npcs = (state.npcs || []).filter(n => n && n.name).slice().sort((a, b) => a.name.localeCompare(b.name));
    const crew = (state.roster || []).filter(r => r && r.name && r.role !== 'dm' && (App.rosterIsActive ? App.rosterIsActive(r) : r.active !== false));
    return opt('', 'No one yet') + (crew.length ? `<optgroup label="The party">${crew.map(r => opt(`crew:${r.name}`, App.displayName ? App.displayName(r.name) || r.name : r.name)).join('')}</optgroup>` : '')
      + (npcs.length ? `<optgroup label="People in the Codex">${npcs.map(n => opt(`npc:${n.id}`, n.name)).join('')}</optgroup>` : '');
  }
  const config = s => `${Fleet.shipCount(s)} ${sizeOf(s.shipType)[1].toLowerCase()} · ${gunsOf(s.armament)[1].toLowerCase()} guns`;
  const unset = s => !String(s.dv || '').trim() || !String(s.av || '').trim();
  const doctrine = () => (Fleet.doctrines ? Fleet.doctrines() : []).find(d => d.id === fs().doctrine) || null;

  // --- the screen ----------------------------------------------------------
  function render() {
    const host = document.getElementById('screen-fleet');
    if (!host) return;
    const f = fs();
    const squads = f.squadrons;
    const ships = squads.reduce((n, s) => n + Fleet.shipsAfloat(s), 0) + (f.flagship.name ? 1 : 0);
    const hits = squads.reduce((n, s) => n + Fleet.hp(s), 0) + (f.flagship.name ? Fleet.hp(f.flagship) : 0);
    const d = doctrine();
    const adm = person(f.flagship.admiralNpcId, f.flagship.admiralName);
    const vessels = (state.fleet || []).filter(v => (v.kind || '').toLowerCase() === 'ship');
    if (sel && sel !== 'flagship' && !squads.some(s => s.id === sel)) sel = '';
    const chosen = sel || (squads[0] ? squads[0].id : 'flagship');
    const sqRow = s => {
      const p = person(s.commodoreLink, s.commodoreName);
      return `<button type="button" class="fl-row fl-squad${desk() && chosen === s.id ? ' is-on' : ''}${Fleet.destroyed(s) ? ' is-gone' : ''}" data-squad="${esc(s.id)}" onclick="FleetScreen.open('${esc(s.id)}')">
        ${face(p)}
        <span class="fl-text"><span class="fl-line"><b>${esc(s.name || 'Squadron')}</b><b class="fl-dice">${esc(Fleet.damageText(s))}</b></span>
          <span class="fl-line"><small>${esc(p ? p.name : 'No commodore')}<span class="fl-cfg"> · ${esc(config(s))}</span></small><small class="${unset(s) ? 'is-warn' : ''}">${unset(s) ? 'Set DV, AV' : `DV ${esc(s.dv)} · AV ${esc(s.av)}`}</small></span></span>
        <span class="fl-cells" aria-hidden="true"><span class="${unset(s) ? 'is-warn' : ''}">${unset(s) ? 'Set' : esc(s.av)}</span><span>${esc(Fleet.damageText(s))}</span><span class="${unset(s) ? 'is-warn' : ''}">${unset(s) ? 'Set' : esc(s.dv)}</span><span>${Fleet.hp(s)}${Fleet.hp(s) < Fleet.maxHp(s) ? `/${Fleet.maxHp(s)}` : ''}</span></span>
        ${icon('chevron-right', 16)}</button>`;
    };
    const vRow = v => {
      const hp = Utils.n(v.hp), max = Utils.n(v.maxHp);
      const status = String(v.status || '').trim();
      const sub = [status ? status.charAt(0) + status.slice(1).toLowerCase() : '', v.captain ? `Captain ${v.captain}` : '', max ? `hull ${hp}/${max}` : ''].filter(Boolean).join(' · ');
      return `<button type="button" class="fl-row fl-vessel" onclick="App.openHolding('${esc(v.id)}')">
        ${v.imageUrl ? `<img class="fl-pic" src="${esc(v.imageUrl)}" alt="">` : `<span class="fl-pic" aria-hidden="true">${icon('sailboat', 20)}</span>`}
        <span class="fl-text"><b>${esc(v.name || 'Ship')}</b><small>${esc(sub || 'Party vessel')}</small></span>${icon('chevron-right', 16)}</button>`;
    };
    host.innerHTML = `<div class="sh-screen fl-screen">
      <div class="fl-main">
        <div class="fl-head"><div class="fl-head-text"><h2>${esc(f.name || 'The fleet')}</h2><span>${squads.length} squadron${squads.length === 1 ? '' : 's'} · ${ships} ship${ships === 1 ? '' : 's'} · ${hits} hits</span></div>
          <button type="button" class="fl-icon-btn" aria-label="Fleet name and notes" onclick="Forms.fleetSheet()">${icon('pencil', 16)}</button></div>
        <div class="fl-top">
          <div class="fl-card"><button type="button" class="fl-row" onclick="FleetScreen.doctrines()">
            <span class="fl-text"><b>${d ? `Doctrine · ${esc(d.name)}` : 'Doctrine'}</b><small class="${d ? '' : 'is-warn'}">${d ? esc(d.text) : 'None yet · chosen once and kept'}</small></span>
            <span class="fl-pill">${d ? 'Change' : 'Choose'}</span></button></div>
          <div class="fl-card"><button type="button" class="fl-row${desk() && chosen === 'flagship' ? ' is-on' : ''}" onclick="FleetScreen.open('flagship')">
            ${face(adm)}
            <span class="fl-text"><b>Flagship${f.flagship.name ? ` · ${esc(f.flagship.name)}` : ''}</b>${f.flagship.name && Fleet.destroyed(f.flagship) ? `<small class="is-warn">Sunk: the fleet loses its doctrine</small>` : `<small>${f.flagship.name ? esc([adm ? `Admiral ${adm.name}` : 'No admiral', `${gunsOf(f.flagship.armament)[1].toLowerCase()} guns`, `${Fleet.hp(f.flagship)} hits`].join(' · ')) : 'A fleet has exactly one: set it'}</small>`}</span>${icon('chevron-right', 16)}</button></div>
        </div>
        <section class="fl-card" aria-labelledby="flSq">
          <div class="fl-card-head"><h3 id="flSq">Squadrons · ${squads.length}</h3><button type="button" class="fl-add" onclick="FleetScreen.open('new')">+ Add</button></div>
          <div class="fl-cols" aria-hidden="true"><span>Squadron</span><span>AV</span><span>Damage</span><span>DV</span><span>Hits</span></div>
          ${squads.map(sqRow).join('') || '<div class="fl-empty">No squadrons yet. A squadron is 2 to 6 ships of one kind.</div>'}
        </section>
        <section class="fl-card fl-vessels" aria-labelledby="flVs">
          <div class="fl-card-head"><h3 id="flVs">Party vessels · ${vessels.length}</h3><button type="button" class="fl-add" onclick="Forms.fleet('', 'Ship')">+ Add</button></div>
          <div class="fl-vgrid">${vessels.map(vRow).join('') || '<div class="fl-empty">No party vessels yet.</div>'}</div>
        </section>
        ${squads.some(s => Fleet.hp(s) < Fleet.maxHp(s)) && App.isDM && App.isDM() ? '<button type="button" class="fl-quiet" onclick="Fleet.resetBattle()">Restore every squadron after the battle</button>' : ''}
      </div>
      <aside class="fl-panel" aria-label="Edit">${desk() ? editorHtml(chosen, true) : ''}</aside>
    </div>`;
  }

  // --- the editor (squadron or flagship) -----------------------------------
  function start(id) {
    const f = fs();
    if (id === 'flagship') { const x = f.flagship; draft = { kind: 'flagship', id, name: x.name || '', link: x.admiralNpcId || '', free: x.admiralName || '', shipType: x.shipType || 'moderate', armament: x.armament || 'medium', shipCount: 1, dv: x.dv || '', av: x.av || '', notes: x.notes || '' }; return; }
    const s = f.squadrons.find(x => x.id === id);
    draft = s ? { kind: 'squadron', id, name: s.name || '', link: s.commodoreLink || '', free: s.commodoreName || '', shipType: s.shipType || 'moderate', armament: s.armament || 'medium', shipCount: Fleet.shipCount(s), dv: s.dv || '', av: s.av || '', notes: s.notes || '' }
      : { kind: 'squadron', id: '', name: '', link: '', free: '', shipType: 'moderate', armament: 'medium', shipCount: 3, dv: '', av: '', notes: '' };
  }
  function editorHtml(id, inline) {
    if (!draft || draft.id !== (id === 'new' ? '' : id) || (inline && draft._modal)) start(id);
    const d = draft, flag = d.kind === 'flagship';
    const s = flag ? fs().flagship : fs().squadrons.find(x => x.id === d.id);
    const probe = { shipType: d.shipType, armament: d.armament, shipCount: d.shipCount, hp: null };
    probe.hp = Fleet.maxHp(probe);
    const seg = (field, list) => `<div class="fl-seg" role="radiogroup" aria-label="${field === 'shipType' ? 'Ship size' : 'Guns'}">${list.map(([k, l]) => `<button type="button" role="radio" aria-checked="${d[field] === k}" class="${d[field] === k ? 'is-on' : ''}" onclick="FleetScreen.set('${field}', '${k}')">${l}</button>`).join('')}</div>`;
    const title = flag ? 'Edit flagship' : d.id ? 'Edit squadron' : 'Add a squadron';
    const i = d.id && !flag ? fs().squadrons.findIndex(x => x.id === d.id) : -1;
    return `<div class="fl-editor${inline ? ' is-inline' : ''}" id="flEditor">
      <div class="fl-ed-head">${inline ? '' : '<button type="button" class="fl-ed-cancel" onclick="Modal.close()">Cancel</button>'}<h3>${title}</h3><button type="button" class="fl-ed-save" onclick="FleetScreen.save()">Save</button></div>
      <label class="fl-field"><span>${flag ? 'Ship name' : 'Name'}</span><input id="flName" value="${esc(d.name)}" maxlength="60" autocomplete="off" oninput="FleetScreen.set('name', this.value, true)"></label>
      <label class="fl-field"><span>${flag ? 'Admiral' : 'Commodore'}</span><span class="fl-who">${face(person(d.link, d.free))}<select id="flWho" data-app-search onchange="FleetScreen.set('link', this.value)">${personOptions(d.link)}</select>${d.link && person(d.link) ? `<button type="button" class="fl-open" onclick="FleetScreen.openPerson()">Open</button>` : ''}</span></label>
      ${d.link ? '' : `<label class="fl-field"><span>Or a name not in the Codex</span><input id="flFree" value="${esc(d.free)}" maxlength="60" autocomplete="off" oninput="FleetScreen.set('free', this.value, true)"></label>`}
      <div class="fl-field"><span>Ship size</span>${seg('shipType', SIZES)}</div>
      <div class="fl-field"><span>Guns</span>${seg('armament', GUNS)}</div>
      ${flag ? '' : `<div class="fl-stepper"><span>Ships <small>2 to 6</small></span><span class="fl-step"><button type="button" aria-label="One fewer ship" onclick="FleetScreen.set('shipCount', ${d.shipCount - 1})" ${d.shipCount <= 2 ? 'disabled' : ''}>−</button><b>${d.shipCount}</b><button type="button" aria-label="One more ship" onclick="FleetScreen.set('shipCount', ${d.shipCount + 1})" ${d.shipCount >= 6 ? 'disabled' : ''}>+</button></span></div>`}
      <div class="fl-pair"><label class="fl-field"><span>Defence (DV)</span><input id="flDv" value="${esc(d.dv)}" inputmode="numeric" maxlength="20" oninput="FleetScreen.set('dv', this.value, true)"></label>
        <label class="fl-field"><span>Attack (AV)</span><input id="flAv" value="${esc(d.av)}" maxlength="20" placeholder="+6" oninput="FleetScreen.set('av', this.value, true)"></label></div>
      <div class="fl-worked" id="flWorked"><span><small>Hits</small><b>${Fleet.maxHp(probe)}</b></span><span><small>Damage</small><b>${esc(Fleet.damageText(probe))}</b></span><span><small>Moves</small><b>${esc(Fleet.movement(probe))}</b></span></div>
      <div class="fl-note">Worked out from size, guns${flag ? '' : ' and ships'}. DV and AV are the crew’s averages.${s && Fleet.hp(s) < Fleet.maxHp(s) ? ` Damage taken (${Fleet.maxHp(s) - Fleet.hp(s)}) carries over.` : ''}</div>
      ${s && (flag ? s.name : d.id) ? `<div class="fl-stepper fl-hits"><span>Hits now <small>${Fleet.hp(s)} of ${Fleet.maxHp(s)}${flag ? '' : ` · ${Fleet.shipsAfloat(s)} of ${Fleet.shipCount(s)} afloat`}</small></span><span class="fl-hit-btns"><button type="button" class="fl-quiet" onclick="FleetScreen.hit(1)" ${Fleet.hp(s) <= 0 ? 'disabled' : ''}>Take a hit</button><button type="button" class="fl-quiet" onclick="FleetScreen.hit(-1)" ${Fleet.hp(s) >= Fleet.maxHp(s) ? 'disabled' : ''}>Repair</button></span></div>` : ''}
      ${!flag && d.id ? `<div class="fl-field"><span>Notable ships</span><span class="fl-ships">${(s.specialShipIds || []).map(id => (state.ships || []).find(x => String(x.id) === String(id))).filter(Boolean).map(x => `<button type="button" class="fl-chip" onclick="Fleet.openShip('${esc(x.id)}')">${esc(x.name)}</button>`).join('')}<button type="button" class="fl-chip is-add" onclick="Forms.fleetSquadronShips('${esc(d.id)}')">${(s.specialShipIds || []).length ? 'Change' : 'Choose from the Codex'}</button></span></div>` : ''}
      <label class="fl-field"><span>Notes</span><textarea id="flNotes" rows="2" maxlength="400" oninput="FleetScreen.set('notes', this.value, true)">${esc(d.notes)}</textarea></label>
      ${i >= 0 ? `<div class="fl-ed-foot">${fs().squadrons.length > 1 ? `<button type="button" class="fl-quiet" onclick="FleetScreen.move(-1)" ${i === 0 ? 'disabled' : ''}>Move up</button><button type="button" class="fl-quiet" onclick="FleetScreen.move(1)" ${i === fs().squadrons.length - 1 ? 'disabled' : ''}>Move down</button>` : ''}${App.isDM && App.isDM() ? `<button type="button" class="fl-quiet is-danger" onclick="FleetScreen.remove()">Delete</button>` : ''}</div>` : ''}
    </div>`;
  }
  function repaint() {
    const el = document.getElementById('flEditor');
    if (!el) return;
    const inline = el.classList.contains('is-inline');
    const focus = document.activeElement && document.activeElement.id;
    const pos = document.activeElement && document.activeElement.selectionStart;
    el.outerHTML = editorHtml(draft.kind === 'flagship' ? 'flagship' : draft.id || 'new', inline);
    if (focus) { const f = document.getElementById(focus); if (f) { f.focus(); try { f.setSelectionRange(pos, pos); } catch (e) { /* select */ } } }
  }
  function set(field, value, typing) {
    if (!draft) return;
    if (field === 'shipCount') value = Math.max(2, Math.min(6, Utils.int(value, 3)));
    draft[field] = value;
    if (!typing) return repaint();
    if (field === 'name' || field === 'notes' || field === 'free' || field === 'dv' || field === 'av') return; // nothing derived
  }
  function open(id) {
    if (id === 'new') { draft = null; start('new'); draft._new = true; }
    else start(id);
    if (desk()) { sel = id === 'new' ? '' : id; render(); if (id === 'new') { start('new'); const p = document.querySelector('.fl-panel'); if (p) p.innerHTML = editorHtml('new', true); } document.getElementById('flName')?.focus(); return; }
    draft._modal = true;
    Modal.open(draft.kind === 'flagship' ? 'Edit flagship' : draft.id ? 'Edit squadron' : 'Add a squadron', `<div class="sh-sheet fl-sheet">${editorHtml(id, false)}</div>`);
  }
  async function save() {
    const d = draft;
    if (!d) return;
    const name = String(d.name || '').trim().slice(0, 60);
    const f = fs();
    if (d.kind === 'flagship') {
      const x = f.flagship, prevMax = Fleet.maxHp(x), prevHp = Fleet.hp(x);
      Object.assign(x, { name, shipType: d.shipType, armament: d.armament, admiralNpcId: d.link, admiralName: d.link ? '' : String(d.free || '').trim().slice(0, 60), dv: String(d.dv).trim().slice(0, 20), av: String(d.av).trim().slice(0, 20), notes: String(d.notes || '').trim().slice(0, 400) });
      const newMax = Fleet.maxHp(x);
      if (newMax !== prevMax) x.hp = Math.max(0, newMax - (prevMax - prevHp));
      if (document.getElementById('modal')?.querySelector('.fl-sheet')) Modal.close();
      draft = null;
      return Actions.commit('Edited flagship', { ship: name });
    }
    if (!name) return App.toast('Give the squadron a name.', { kind: 'warn' });
    const existing = d.id ? f.squadrons.find(s => s.id === d.id) : null;
    const prevMax = existing ? Fleet.maxHp(existing) : 0, prevHp = existing ? Fleet.hp(existing) : 0;
    const target = existing || { id: Utils.uid('sqd'), hp: null, specialShipIds: [], movement: '' };
    Object.assign(target, { name, shipType: d.shipType, shipCount: d.shipCount, armament: d.armament, commodoreLink: d.link, commodoreName: d.link ? '' : String(d.free || '').trim().slice(0, 60), dv: String(d.dv).trim().slice(0, 20), av: String(d.av).trim().slice(0, 20), notes: String(d.notes || '').trim().slice(0, 400) });
    const newMax = Fleet.maxHp(target);
    if (!existing) { target.hp = newMax; f.squadrons.push(target); }
    else if (prevMax !== newMax) target.hp = Math.max(0, Math.min(newMax, newMax - (prevMax - prevHp)));
    if (document.getElementById('modal')?.querySelector('.fl-sheet')) Modal.close();
    sel = target.id;
    draft = null;
    await Actions.commit(existing ? 'Edited squadron' : 'Added squadron', { squadron: name });
  }
  async function move(dir) {
    const f = fs();
    const i = f.squadrons.findIndex(s => s.id === draft?.id);
    if (i < 0) return;
    if (document.getElementById('modal')?.querySelector('.fl-sheet')) Modal.close();
    await Actions.moveFleetSquadron(i, i + dir);
  }
  function remove() {
    const id = draft?.id;
    if (!id) return;
    const s = fs().squadrons.find(x => x.id === id);
    App.confirmSheet({ title: `Delete ${s ? s.name : 'this squadron'}?`, body: 'Its hits, commodore and notes go with it.', confirmLabel: 'Delete', danger: true }).then(ok => {
      if (!ok) return;
      draft = null; sel = '';
      Actions.deleteFleetSquadron(id);
    });
  }

  // A linked commodore or admiral opens their own record (39's openers).
  function openPerson() {
    const raw = String(draft?.link || '');
    if (raw.startsWith('npc:')) return Fleet.openNpc(raw.slice(4));
    if (raw.startsWith('crew:')) {
      const r = (App.rosterEntries ? App.rosterEntries() : state.roster || []).find(x => x && x.name === raw.slice(5) && x.role !== 'dm');
      if (r) return Fleet.openCrew(r.id);
    }
  }

  // --- doctrine ------------------------------------------------------------
  let pick = '';
  function doctrines() {
    pick = fs().doctrine || 'line';
    Modal.open('Choose a doctrine', `<div class="sh-sheet fl-sheet" id="flDoctrine">${doctrineBody()}</div>`);
  }
  function doctrineBody() {
    const list = Fleet.doctrines ? Fleet.doctrines() : [];
    const now = fs().doctrine;
    const chosen = list.find(d => d.id === pick) || list[0];
    return `<div class="sh-sheet-head"><h3>Choose a doctrine</h3></div>
      <div class="fl-note">Chosen once and kept for the fleet. If the flagship is lost, so is the doctrine.</div>
      <div class="fl-doctrines" role="radiogroup" aria-label="Doctrine">${list.map(d => `<button type="button" role="radio" aria-checked="${d.id === pick}" class="fl-doc${d.id === pick ? ' is-on' : ''}" onclick="FleetScreen.pickDoctrine('${d.id}')"><b>${esc(d.name)}${d.id === now ? ' <small>now</small>' : ''}</b><span>${esc(d.text)}</span></button>`).join('')}</div>
      <button type="button" class="sh-save" onclick="FleetScreen.saveDoctrine()" ${chosen && chosen.id === now ? 'disabled' : ''}>Choose ${esc(chosen ? chosen.name : '')}</button>`;
  }
  function pickDoctrine(id) { pick = id; const el = document.getElementById('flDoctrine'); if (el) el.innerHTML = doctrineBody(); }
  async function saveDoctrine() {
    const d = (Fleet.doctrines ? Fleet.doctrines() : []).find(x => x.id === pick);
    if (!d) return;
    fs().doctrine = d.id;
    Modal.close();
    await Actions.commit('Set fleet doctrine', { doctrine: d.name });
  }

  // v46.36 (Dave): hits from the editor. The damage dialog is 39's; on a phone it
  // replaces the editor's sheet, so the editor (and anything typed) comes back after.
  let back = null;
  function hit(sign) {
    if (!draft) return;
    back = draft;
    if (draft.kind === 'flagship') Fleet.promptDamageFlagship(sign);
    else Fleet.promptDamage(draft.id, sign);
  }
  const apply = Actions.applyFleetDamage;
  Actions.applyFleetDamage = function(...args) {
    const was = back;
    const out = apply.apply(this, args);
    if (document.getElementById('fleetDmgAmount')) return out; // no amount yet: still asking
    back = null;
    if (was && !desk()) {
      draft = was;
      const id = was.kind === 'flagship' ? 'flagship' : was.id;
      Modal.open(was.kind === 'flagship' ? 'Edit flagship' : 'Edit squadron', `<div class="sh-sheet fl-sheet">${editorHtml(id, false)}</div>`);
    }
    return out;
  };

  Render.fleet = render;
  // a resize across 900px moves the editor between the sheet and the panel
  try { window.matchMedia('(min-width: 900px)').addEventListener('change', () => { if (typeof activeScreen !== 'undefined' && activeScreen === 'fleet') render(); }); } catch (e) { /* old Safari */ }

  return { render, open, set, save, move, remove, openPerson, hit, person, face, config, doctrines, pickDoctrine, saveDoctrine, draft: () => draft, sel: () => sel };
})();
