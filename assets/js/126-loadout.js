/* web-v46.23: Ship › Loadout, redrawn (the "Ship battle" canvas: Loadout, Side,
   Weapon, Mods, Aboard, D-Loadout). Alex: the old Loadout "use[d] a lot of old
   screens", above all for choosing a weapon.

   The pane (117's loadout() is replaced; App.shipPane() === 'loadout'):
     main    what can fire, crew at the guns, broadside readiness; the four
             sides as rows (weapons grouped, damage, range, crew); ammunition
             tiles; modifications with their pictures; the hold and flags
     side    one side's slots (Port and Starboard by deck: Top · Level 1 ·
             Level 2 · Brig), an icon per weapon kind, a Manned switch per slot
     mods    Fitted · Stowed · To buy, each with its picture tile (v46.21)
     aboard  weapons in the hold and false flags
   The weapon picker is a sheet: search, kind chips, a row per weapon (icon,
   damage, range, crew, cost), Manned, "Fit a <weapon>" or "Empty the slot".

   Data and saves are the old ones: state.weaponSlots (weaponId, manned) with
   the same commit label as Actions.saveWeaponSlot; Actions.toggleModification;
   Forms.modPicture / viewModPicture / removeModification; Forms.ownedWeapon,
   falseFlag, weaponCatalogue for editing those records. */
const Loadout = (() => {
  const esc = s => Utils.esc(s == null ? '' : String(s));
  const icon = (name, size = 16) => (Components.icon ? Components.icon(name, { size }) : '');
  const SIDES = [['Front', 'Bow'], ['Left', 'Port'], ['Right', 'Starboard'], ['Back', 'Stern']];
  const sideName = arc => (SIDES.find(s => s[0] === arc) || [arc, arc])[1];
  const DECKS = ['Top', 'Level 1', 'Level 2', 'Brig'];
  const deckOf = s => String(s.position || '').replace(/\s*\d+$/, '').trim();
  const numOf = s => Utils.n((String(s.position || '').match(/(\d+)\s*$/) || [])[1]) || 0;
  // Weapon kinds: the first word of the catalogue name; drakes and wyrms are fire.
  const KIND_ICON = {
    Ballista: 'M4 20L19 5 M14 4h6v6 M5 9l10 10 M3 15l6 6',
    Cannon: 'M3 14l13-6 2 4-13 6z M8 21a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z M17 9l3-1.5',
    Bombard: 'M3 13l12-5 3 6-12 5z M7 21a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z M18 11h3',
    Catapult: 'M3 19h18 M7 19l5-9 M12 10l6-5 M16 5a2 2 0 1 0 4 0 2 2 0 0 0-4 0',
    Trebuchet: 'M4 20h16 M8 20l4-12 4 12 M12 8l7-4 M5 6l7 2 M19 4v4',
    Springal: 'M4 20L18 6 M13 5h6v6 M8 20H4v-4',
    Fire: 'M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-3 2-4 2-6 1 1 2 2 3 2 0-2 0-4 0-6z',
    empty: 'M12 6v12 M6 12h12'
  };
  const kindOf = w => { const k = String(w?.name || '').split(',')[0].trim(); return /^Fire/.test(k) ? 'Fire' : k; };
  const KINDS = [['', 'All'], ['Ballista', 'Ballistae'], ['Cannon', 'Cannons'], ['Catapult', 'Catapults'], ['Bombard', 'Bombards'], ['Trebuchet', 'Trebuchets'], ['Springal', 'Springals'], ['Fire', 'Fire']];
  const kindIcon = (kind, cls = '') => `<span class="ld-kind${cls}" aria-hidden="true"><svg width="20" height="20" viewBox="0 0 24 24"><path d="${KIND_ICON[kind] || KIND_ICON.Fire}"></path></svg></span>`;
  const avg = w => Utils.n(String(w?.damage || '').match(/^\s*(\d+)/)?.[1]);
  const range = w => String(w?.range || '').replace(/\s*\(.*\)\s*$/, '').replace(/(\d)(\d{3})\b/g, '$1,$2').replace('/', ' / ') + (/\d/.test(String(w?.range || '')) ? ' ft' : '');
  const cost = w => (Utils.n(w?.cost) ? `${Utils.n(w.cost).toLocaleString()} gp` : '');
  const weapon = s => (s && s.weaponId !== 'none' ? Utils.getWeapon(s.weaponId) : null);
  const slots = arc => (state.weaponSlots || []).filter(s => s.arc === arc).sort((a, b) => (a.order || 0) - (b.order || 0));
  const fitted = arc => slots(arc).filter(s => s.weaponId !== 'none');
  const manned = arc => fitted(arc).filter(s => s.manned);
  let view = { kind: 'main', arc: 'Left', deck: 'Top' };
  let modsTab = 'fitted';

  // --- summaries -----------------------------------------------------------
  function sideSummary(arc) {
    const groups = new Map();
    fitted(arc).forEach(s => { const g = groups.get(s.weaponId) || { w: weapon(s), n: 0, m: 0 }; g.n += 1; if (s.manned) g.m += 1; groups.set(s.weaponId, g); });
    return [...groups.values()].sort((a, b) => b.n - a.n);
  }
  const plural = (w, n) => {
    const k = kindOf(w), base = String(w.name || '').split(',');
    const adj = base[1] ? base[1].trim() : '';
    const noun = n > 1 ? ({ Ballista: 'ballistae', Cannon: 'cannons', Catapult: 'catapults', Bombard: 'bombards', Trebuchet: 'trebuchets', Springal: 'springals' }[k] || `${base[0].toLowerCase()}s`) : base[0].toLowerCase();
    return `${n > 1 ? `${n} ` : ''}${adj ? `${adj} ` : ''}${noun}`.replace(/^./, c => c.toUpperCase());
  };
  const crewOn = arc => manned(arc).reduce((n, s) => n + Utils.n(weapon(s)?.crew), 0);
  const broadside = () => (typeof Battle !== 'undefined' && Battle.broadsideOptions ? Battle.broadsideOptions() : []);

  // --- v46.23: crew at a glance ---------------------------------------------
  // Crew needed is the crew to sail (operatingCrewRequired) plus each manned
  // weapon's crew (Rules.weaponCrew); spare is what is left, as Rules.crewBalance.
  function crewState(extra = 0) {
    const crew = Utils.n(state.ship.currentCrew), sail = Utils.n(state.ship.operatingCrewRequired);
    const guns = Rules.weaponCrew() + extra;
    return { crew, sail, guns, spare: crew - sail - guns };
  }
  let flash = null; // { text, up, at }: the "+3 at the guns" that follows a switch
  function crewBar() {
    const c = crewState();
    const total = Math.max(c.crew, c.sail + c.guns, 1);
    const pct = n => Math.max(0, Math.min(100, n / total * 100)).toFixed(2);
    const tone = c.spare < 0 ? ' is-short' : c.spare === 0 ? ' is-tight' : '';
    const said = c.spare < 0 ? `${-c.spare} short` : `${c.spare} spare`;
    const f = flash && Date.now() - flash.at < 1600 ? `<span class="ld-crew-flash${flash.up ? ' is-up' : ' is-down'}" aria-hidden="true">${esc(flash.text)}</span>` : '';
    return `<div class="ld-crew${tone}" role="status" aria-live="polite">
        <div class="ld-crew-line"><b>Crew ${c.crew}</b><span>sailing ${c.sail} · guns ${c.guns} · <b class="ld-crew-spare">${said}</b></span>${f}</div>
        <span class="ld-crew-bar" aria-hidden="true"><span class="is-sail" style="width:${pct(c.sail)}%"></span><span class="is-guns" style="width:${pct(c.guns)}%"></span>${c.spare < 0 ? `<i class="ld-crew-mark" style="left:${pct(c.crew)}%"></i>` : ''}</span>
        ${c.spare < 0 ? `<div class="ld-crew-note">Not enough hands to sail and fire everything that is manned.</div>` : ''}
      </div>`;
  }
  // How near a side is to a broadside: four manned of one kind.
  function readiness(arc) {
    if (arc !== 'Left' && arc !== 'Right') return '';
    const groups = sideSummary(arc);
    if (groups.some(g => g.m >= 4)) return 'broadside ready';
    const near = groups.filter(g => g.n >= 4).sort((a, b) => b.m - a.m)[0];
    if (!near) return '';
    const need = 4 - near.m;
    const what = need === 1 ? `1 more ${plural(near.w, 1).toLowerCase()}` : `${need} more ${plural(near.w, need).replace(/^\d+ /, '').toLowerCase()}`;
    return `${what} manned and ${sideName(arc).toLowerCase()} can broadside`;
  }
  const short = (extra, label) => App.confirmSheet({ title: `${label}?`, body: `That leaves you ${-crewState(extra).spare} short to sail and fire. You can still do it.`, confirmLabel: label, cancelLabel: 'Leave it' });

  // --- main ----------------------------------------------------------------
  function main() {
    const all = (state.weaponSlots || []).filter(s => s.weaponId !== 'none');
    const on = all.filter(s => s.manned);
    const atGuns = SIDES.reduce((n, [a]) => n + crewOn(a), 0);
    const crew = Utils.n(state.ship.currentCrew);
    const bs = [...new Set(broadside().map(o => o.side))];
    const bsText = bs.length === 2 ? 'broadside ready both sides' : bs.length ? `broadside ready to ${bs[0].toLowerCase()}` : 'no broadside ready';
    const sideRow = ([arc, name]) => {
      const groups = sideSummary(arc);
      const what = groups.length ? groups.map(g => plural(g.w, g.n)).join(' + ') : 'Nothing fitted';
      const line = groups.length ? groups.map(g => `${avg(g.w)}${g.n > 1 ? ' each' : ''}`).join(' · ') + ` · to ${range(groups.reduce((a, g) => (Utils.n(String(g.w.range).split('/')[1]) > Utils.n(String(a.range).split('/')[1]) ? g.w : a), groups[0].w)).split(' / ').pop()}` : `${slots(arc).length} empty slot${slots(arc).length === 1 ? '' : 's'}`;
      return `<button type="button" class="ld-row ld-side" onclick="Loadout.open('side', '${arc}')">
        ${kindIcon(groups.length ? kindOf(groups[0].w) : 'empty', groups.length ? '' : ' is-empty')}
        <span class="ld-text"><span class="ld-line"><b>${esc(name)}</b><small>${fitted(arc).length ? `${manned(arc).length} of ${fitted(arc).length} manned · ` : ''}${crewOn(arc)} crew</small></span><span class="ld-what">${esc(what)}</span><small>${esc(line)}</small>${readiness(arc) ? `<small class="ld-ready${readiness(arc) === 'broadside ready' ? ' is-ready' : ''}">${esc(readiness(arc).replace(/^./, c => c.toUpperCase()))}</small>` : ''}</span>${icon('chevron-right')}</button>`;
    };
    const table = () => SIDES.flatMap(([arc, name]) => {
      const groups = sideSummary(arc);
      if (!groups.length) return [`<button type="button" class="ld-trow" onclick="Loadout.open('side', '${arc}')"><b>${esc(name)}</b><span class="is-quiet">Nothing fitted</span><span></span><span></span><span></span></button>`];
      return groups.map((g, i) => `<button type="button" class="ld-trow" onclick="Loadout.open('side', '${arc}')"><b>${i ? '' : esc(name)}</b><span class="ld-tw">${kindIcon(kindOf(g.w))}<span><b>${esc(plural(g.w, g.n))}</b>${g.m < g.n ? `<small>${g.n - g.m} not manned</small>` : ''}</span></span><span>${esc(g.w.damage)}${g.n > 1 ? ' each' : ''}</span><span>${esc(range(g.w))}</span><span>${g.m * Utils.n(g.w.crew)}</span></button>`);
    }).join('');
    const ammo = (state.resources || []).filter(r => r.category === 'ammo' && Utils.n(r.qty) > 0 && !/^Ammo Slot/i.test(r.name));
    const mods = (state.fittings || []).filter(m => m.owned && m.equipped);
    const pic = m => {
      const src = typeof ImageCache !== 'undefined' ? ImageCache.resolve('fittings', m) : '';
      return src ? `<img class="ld-mod-pic" src="${esc(Utils.safeImageUrl ? Utils.safeImageUrl(src) : src)}" alt="">` : `<span class="ld-mod-pic is-empty" aria-hidden="true">${icon('image', 18)}</span>`;
    };
    const hold = (state.weaponInventory || []).reduce((n, i) => n + Math.max(0, Utils.n(i.qty)), 0);
    return `<div class="ld-head"><h2>${on.length === all.length && all.length ? `All ${all.length} can fire` : `${on.length} of ${all.length} weapons manned`}</h2>
        <span>${atGuns} of ${crew} crew at the guns · ${esc(bsText)}</span></div>
      ${crewBar()}
      <div class="ld-quick"><button type="button" class="ld-small is-dark" onclick="Loadout.manWhatWeCan()">Man what we can</button><span>Mans the hardest-hitting weapons first, until the hands run out.</span></div>
      <div class="ld-grid">
        <section class="ld-card ld-sides" aria-labelledby="ldSides"><h3 id="ldSides" class="ld-card-title">By side</h3>
          <div class="ld-phone">${SIDES.map(sideRow).join('')}</div>
          <div class="ld-table" role="table"><div class="ld-thead" role="row"><span>Side</span><span>Weapons</span><span>Damage</span><span>Range</span><span>Crew</span></div>${table()}</div>
        </section>
        <div class="ld-col">
          ${ammo.length ? `<div class="ld-ammo" role="group" aria-label="Ammunition">${ammo.slice(0, 4).map(r => `<button type="button" class="ld-tile" onclick="ShipScreens.adjust('${esc(r.id)}')"><b>${esc(r.qty)}</b><small title="${esc(r.name)}">${esc(String(r.name).replace(/\s*\(.*\)\s*$/, ''))}</small></button>`).join('')}</div>` : ''}
          <button type="button" class="ld-card ld-row ld-mods" onclick="Loadout.open('mods')">
            <span class="ld-text"><b>Modifications · ${mods.length} fitted</b><small>${esc(mods.map(m => m.name).join(', ') || 'None fitted yet')}</small>
              ${mods.length ? `<span class="ld-pics">${mods.slice(0, 5).map(pic).join('')}</span>` : ''}</span>${icon('chevron-right')}</button>
          <button type="button" class="ld-card ld-row" onclick="Loadout.open('aboard')"><span class="ld-text"><b>In the hold · ${hold} · false flags · ${(state.falseFlags || []).length}</b><small>Spare weapons, and the colours you can fly</small></span>${icon('chevron-right')}</button>
        </div>
      </div>`;
  }

  // --- a side ----------------------------------------------------------------
  function decksFor(arc) {
    const ks = [...new Set(slots(arc).map(deckOf))].filter(Boolean);
    return ks.sort((a, b) => ((DECKS.indexOf(a) + 1) || 99) - ((DECKS.indexOf(b) + 1) || 99) || a.localeCompare(b));
  }
  function side() {
    const arc = view.arc;
    const decks = (arc === 'Left' || arc === 'Right') ? decksFor(arc) : [];
    if (decks.length && !decks.includes(view.deck)) view.deck = decks[0];
    const list = (decks.length ? slots(arc).filter(s => deckOf(s) === view.deck) : slots(arc)).sort((a, b) => numOf(a) - numOf(b) || (a.order || 0) - (b.order || 0));
    const f = fitted(arc), m = manned(arc);
    const ready = readiness(arc);
    const here = list.filter(s => s.weaponId !== 'none');
    const row = s => {
      const w = weapon(s);
      const n = numOf(s) || (list.indexOf(s) + 1);
      return `<div class="ld-slot${w ? '' : ' is-empty'}">
        <span class="ld-n">${n}</span>
        <button type="button" class="ld-slot-main" onclick="Loadout.pick('${esc(s.id)}')">${kindIcon(w ? kindOf(w) : 'empty', w ? '' : ' is-empty')}
          <span class="ld-text"><b>${w ? esc(w.name) : 'Empty'}</b><small>${w ? `${esc(w.damage)} · ${esc(range(w))}${s.manned ? '' : ' · not manned'}` : 'Tap to fit a weapon'}</small></span></button>
        ${w ? `<label class="ld-switch${s.manned ? ' is-on' : ''}"><input type="checkbox" role="switch" ${s.manned ? 'checked' : ''} onchange="Loadout.man('${esc(s.id)}', this.checked)"><span>Manned<small>${Utils.n(w.crew)} crew</small></span></label>` : ''}
      </div>`;
    };
    return `<div class="ld-subhead"><button type="button" class="ld-back" onclick="Loadout.back()">‹ Loadout</button><h2>${esc(sideName(arc))}${arc === 'Left' || arc === 'Right' ? ' side' : ''}</h2></div>
      ${crewBar()}
      <div class="ld-band"><span>${f.length} weapon${f.length === 1 ? '' : 's'} · ${m.length} of ${f.length} manned · ${crewOn(arc)} crew${ready ? ` · <b class="ld-ready${ready === 'broadside ready' ? ' is-ready' : ''}">${esc(ready)}</b>` : ''}</span>
        ${decks.length ? `<div class="ld-decks" role="tablist" aria-label="Deck">${decks.map(d => { const c = slots(arc).filter(s => deckOf(s) === d && s.weaponId !== 'none').length; return `<button type="button" role="tab" aria-selected="${d === view.deck}" class="${d === view.deck ? 'is-on' : ''}" onclick="Loadout.deck('${esc(d)}')">${esc(d)}${c ? ` · ${c}` : ''}</button>`; }).join('')}</div>` : ''}</div>
      ${here.length ? `<div class="ld-quick"><span>${esc(decks.length ? view.deck : sideName(arc))}: ${here.filter(s => s.manned).length} of ${here.length} manned</span><button type="button" class="ld-small is-dark" onclick="Loadout.manAll(true)" ${here.every(s => s.manned) ? 'disabled' : ''}>Man all</button><button type="button" class="ld-small is-dark" onclick="Loadout.manAll(false)" ${here.some(s => s.manned) ? '' : 'disabled'}>Stand down</button></div>` : ''}
      <section class="ld-card ld-slots" aria-label="${esc(view.deck || sideName(arc))} slots">${list.map(row).join('') || '<div class="ld-empty">No slots on this side.</div>'}</section>`;
  }
  async function man(id, on) {
    const s = (state.weaponSlots || []).find(x => x.id === id);
    if (!s || s.manned === !!on) return;
    const n = Utils.n(weapon(s)?.crew);
    if (on && crewState(n).spare < 0 && !(await short(n, 'Man it anyway'))) return render();
    s.manned = !!on;
    flash = { text: `${on ? '+' : '−'}${n} at the guns`, up: !!on, at: Date.now() };
    await Actions.commit('Updated weapon slot', { slot: id, weapon: weapon(s)?.name || 'None', manned: s.manned });
  }
  // Man all · Stand down: the weapons on the side page as it stands (one deck).
  function shownSlots() {
    const arc = view.arc;
    const decks = (arc === 'Left' || arc === 'Right') ? decksFor(arc) : [];
    return (decks.length ? slots(arc).filter(s => deckOf(s) === view.deck) : slots(arc)).filter(s => s.weaponId !== 'none');
  }
  async function manAll(on) {
    const list = shownSlots().filter(s => !!s.manned !== !!on);
    if (!list.length) return;
    const n = list.reduce((t, s) => t + Utils.n(weapon(s)?.crew), 0);
    if (on && crewState(n).spare < 0 && !(await short(n, 'Man them anyway'))) return render();
    list.forEach(s => { s.manned = !!on; });
    const where = `${sideName(view.arc)}${['Left', 'Right'].includes(view.arc) ? `, ${view.deck.toLowerCase() === 'top' ? 'top deck' : view.deck.toLowerCase()}` : ''}`;
    flash = { text: `${on ? '+' : '−'}${n} at the guns`, up: !!on, at: Date.now() };
    await Actions.commit(on ? `Manned every weapon: ${where}` : `Stood down: ${where}`, { weapons: list.length, crew: n });
  }
  // Man what we can: the hardest-hitting weapons first, until the crew left
  // after sailing runs out; a broadside side is not favoured over damage.
  async function manWhatWeCan() {
    const c = crewState();
    let room = c.crew - c.sail;
    const all = (state.weaponSlots || []).filter(s => s.weaponId !== 'none');
    const order = all.slice().sort((a, b) => avg(weapon(b)) - avg(weapon(a)) || Utils.n(weapon(a)?.crew) - Utils.n(weapon(b)?.crew) || (a.order || 0) - (b.order || 0));
    const want = new Set();
    order.forEach(s => { const n = Utils.n(weapon(s)?.crew); if (n <= room) { want.add(s.id); room -= n; } });
    const changed = all.filter(s => !!s.manned !== want.has(s.id));
    if (!changed.length) return App.toast('Already manned as well as the crew allows.', { kind: 'info' });
    const before = Rules.weaponCrew();
    all.forEach(s => { s.manned = want.has(s.id); });
    const d = Rules.weaponCrew() - before;
    flash = { text: `${d >= 0 ? '+' : '−'}${Math.abs(d)} at the guns`, up: d >= 0, at: Date.now() };
    await Actions.commit('Manned what the crew can', { manned: want.size, of: all.length, crew: Rules.weaponCrew() });
  }

  // --- the weapon picker ---------------------------------------------------
  let wp = null;
  function pick(id) {
    const s = (state.weaponSlots || []).find(x => x.id === id);
    if (!s) return;
    wp = { id, weaponId: s.weaponId === 'none' ? '' : s.weaponId, manned: s.weaponId === 'none' ? true : !!s.manned, q: '', kind: '' };
    const deck = deckOf(s), n = numOf(s);
    const title = `${sideName(s.arc)}${deck && deck !== 'Slot' ? `, ${deck.toLowerCase() === 'top' ? 'top deck' : deck.toLowerCase()}` : ''}, slot ${n || 1}`;
    Modal.open(title, `<div class="sh-sheet ld-sheet" id="ldPick">${pickBody()}</div>`);
    setTimeout(() => document.getElementById('ldFind')?.focus({ preventScroll: true }), 50);
  }
  function pickList() {
    const q = wp.q.trim().toLowerCase();
    return (state.weaponCatalogue || []).filter(w => w.id !== 'none')
      .filter(w => !wp.kind || kindOf(w) === wp.kind)
      .filter(w => !q || `${w.name} ${w.damage} ${w.type} ${w.special || ''}`.toLowerCase().includes(q));
  }
  function rowsHtml() {
    const list = pickList();
    return list.map(w => `<button type="button" role="radio" aria-checked="${wp.weaponId === w.id}" class="ld-wrow${wp.weaponId === w.id ? ' is-on' : ''}" onclick="Loadout.choose('${esc(w.id)}')">
        ${kindIcon(kindOf(w))}<span class="ld-text"><span class="ld-line"><b>${esc(w.name)}</b><b>${esc(w.damage)}</b></span><span class="ld-line"><small>${esc(range(w))} · ${Utils.n(w.crew)} crew</small><small>${esc(cost(w))}</small></span></span></button>`).join('')
      || '<div class="ld-empty">No weapon matches.</div>';
  }
  function pickBody() {
    const s = (state.weaponSlots || []).find(x => x.id === wp.id);
    const cur = weapon(s);
    const chosen = wp.weaponId ? Utils.getWeapon(wp.weaponId) : null;
    const atGuns = SIDES.reduce((n, [a]) => n + crewOn(a), 0);
    const kinds = KINDS.filter(([k]) => !k || (state.weaponCatalogue || []).some(w => kindOf(w) === k));
    const changed = (wp.weaponId || 'none') !== s.weaponId || (wp.weaponId && wp.manned !== !!s.manned);
    return `<div class="sh-sheet-head"><h3>${esc(document.getElementById('modalTitle')?.textContent || 'Choose a weapon')}</h3></div>
      <div class="ld-sub">${cur ? `Now ${esc(cur.name)}` : 'Empty now'} · ${atGuns} of ${Utils.n(state.ship.currentCrew)} crew at the guns</div>
      <label class="ld-find">${icon('search')}<span class="sr-only">Search weapons</span><input id="ldFind" value="${esc(wp.q)}" placeholder="Search by name or damage" autocomplete="off" oninput="Loadout.find(this.value)"></label>
      <div class="ld-chips" role="group" aria-label="Kind">${kinds.map(([k, l]) => `<button type="button" aria-pressed="${wp.kind === k}" class="${wp.kind === k ? 'is-on' : ''}" onclick="Loadout.kind('${k}')">${l}</button>`).join('')}</div>
      <div class="ld-wlist" role="radiogroup" aria-label="Weapon" id="ldWList">${rowsHtml()}</div>
      ${(() => { const was = s.manned ? Utils.n(cur?.crew) : 0, will = chosen && wp.manned ? Utils.n(chosen.crew) : 0; const after = crewState(will - was).spare;
        return chosen ? `<div class="ld-pick-crew${after < 0 ? ' is-short' : after === 0 ? ' is-tight' : ''}">${wp.manned ? `Takes ${Utils.n(chosen.crew)} crew` : 'Not manned: takes no crew'} · leaves ${after < 0 ? `${-after} short` : `${after} spare`}</div>` : ''; })()}
      <div class="ld-pick-foot">
        <label class="ld-switch"><input type="checkbox" role="switch" ${wp.manned ? 'checked' : ''} onchange="Loadout.pickMan(this.checked)"><span>Manned</span></label>
        ${cur ? `<button type="button" class="ld-quiet" onclick="Loadout.fit(true)">Empty the slot</button>` : ''}
        <button type="button" class="sh-save" onclick="Loadout.fit()" ${changed && chosen ? '' : 'disabled'}>${chosen ? (cur && cur.id === chosen.id ? 'Save' : `Fit ${/^[aeiou]/i.test(plural(chosen, 1)) ? 'an' : 'a'} ${esc(plural(chosen, 1).toLowerCase())}`) : 'Choose a weapon'}</button>
      </div>`;
  }
  function repaintPick(listOnly) {
    if (listOnly) { const l = document.getElementById('ldWList'); if (l) l.innerHTML = rowsHtml(); return; }
    const el = document.getElementById('ldPick');
    if (!el) return;
    const keep = document.getElementById('ldWList')?.scrollTop || 0;
    el.innerHTML = pickBody();
    const l = document.getElementById('ldWList'); if (l) l.scrollTop = keep;
  }
  function find(v) { if (!wp) return; wp.q = String(v || ''); repaintPick(true); }
  function kind(k) { if (!wp) return; wp.kind = k; repaintPick(); }
  function choose(id) { if (!wp) return; wp.weaponId = id; repaintPick(); }
  function pickMan(on) { if (!wp) return; wp.manned = !!on; repaintPick(); }
  async function fit(empty) {
    const s = (state.weaponSlots || []).find(x => x.id === wp?.id);
    if (!s) return;
    const was = s.manned ? Utils.n(weapon(s)?.crew) : 0;
    const will = !empty && wp.manned && wp.weaponId ? Utils.n(Utils.getWeapon(wp.weaponId).crew) : 0;
    if (will > was && crewState(will - was).spare < 0 && !(await short(will - was, 'Fit and man it anyway'))) return;
    if (will !== was) flash = { text: `${will > was ? '+' : '−'}${Math.abs(will - was)} at the guns`, up: will > was, at: Date.now() };
    s.weaponId = empty ? 'none' : (wp.weaponId || 'none');
    s.manned = empty ? false : !!wp.manned;
    Modal.close();
    await Actions.commit('Updated weapon slot', { slot: s.id, weapon: Utils.getWeapon(s.weaponId).name, manned: s.manned });
  }

  // --- modifications -------------------------------------------------------
  function mods() {
    const all = state.fittings || [];
    const lists = { fitted: all.filter(m => m.owned && m.equipped), stowed: all.filter(m => m.owned && !m.equipped), buy: all.filter(m => !m.owned) };
    const list = lists[modsTab] || lists.fitted;
    const tile = m => {
      const src = typeof ImageCache !== 'undefined' ? ImageCache.resolve('fittings', m) : '';
      return src ? `<button type="button" class="ld-mod-pic" onclick="Forms.viewModPicture('${esc(m.id)}')" aria-label="View the ${esc(m.name)} picture"><img src="${esc(Utils.safeImageUrl ? Utils.safeImageUrl(src) : src)}" alt=""></button>`
        : `<button type="button" class="ld-mod-pic is-empty" onclick="Forms.modPicture('${esc(m.id)}')" aria-label="Add a picture of ${esc(m.name)}">${icon('image', 20)}</button>`;
    };
    const row = m => `<div class="ld-mod">
        ${tile(m)}
        <div class="ld-text"><b>${esc(m.name)}</b><small class="ld-wrap">${esc(m.effect || m.description || '')}</small>
          <span class="ld-meta">${esc([m.category, m.uses || 'passive', modsTab === 'buy' ? m.cost : ''].filter(Boolean).join(' · '))}</span></div>
        <div class="ld-mod-acts">
          <button type="button" class="ld-small${modsTab === 'stowed' || modsTab === 'buy' ? ' is-main' : ''}" onclick="Actions.toggleModification('${esc(m.id)}')">${modsTab === 'fitted' ? 'Stow' : modsTab === 'stowed' ? 'Fit' : 'Install'}</button>
          ${modsTab !== 'buy' && ImageCache.resolve('fittings', m) ? `<button type="button" class="ld-small" onclick="Forms.modPicture('${esc(m.id)}')">Picture</button>` : ''}
          ${modsTab === 'stowed' ? `<button type="button" class="ld-small is-danger" onclick="Forms.removeModification('${esc(m.id)}')">Remove</button>` : ''}
        </div></div>`;
    const tabs = [['fitted', 'Fitted'], ['stowed', 'Stowed'], ['buy', 'To buy']];
    return `<div class="ld-subhead"><button type="button" class="ld-back" onclick="Loadout.back()">‹ Loadout</button><h2>Modifications</h2></div>
      <div class="ld-seg" role="tablist" aria-label="Modifications">${tabs.map(([k, l]) => `<button type="button" role="tab" aria-selected="${modsTab === k}" class="${modsTab === k ? 'is-on' : ''}" onclick="Loadout.modsTab('${k}')">${l} · ${lists[k].length}</button>`).join('')}</div>
      <div class="ld-note">${modsTab === 'fitted' ? 'Only fitted modifications count in battle.' : modsTab === 'stowed' ? 'Owned, in the hold. Fit one to use it.' : 'Every modification in the book. Install marks it owned and fitted.'}</div>
      <section class="ld-card ld-mods-list">${list.map(row).join('') || `<div class="ld-empty">${modsTab === 'fitted' ? 'Nothing fitted.' : modsTab === 'stowed' ? 'Nothing stowed.' : 'You own them all.'}</div>`}</section>`;
  }

  // --- the hold and flags --------------------------------------------------
  function aboard() {
    const inv = (state.weaponInventory || []).filter(i => Utils.n(i.qty) > 0);
    const flags = state.falseFlags || [];
    return `<div class="ld-subhead"><button type="button" class="ld-back" onclick="Loadout.back()">‹ Loadout</button><h2>Hold and flags</h2></div>
      <section class="ld-card" aria-labelledby="ldHold"><div class="ld-card-head"><h3 id="ldHold" class="ld-card-title">Weapons in the hold · ${inv.reduce((n, i) => n + Utils.n(i.qty), 0)}</h3><button type="button" class="ld-add" onclick="Forms.ownedWeapon()">+ Add</button></div>
        ${inv.map(i => { const w = Utils.getWeapon(i.weaponId); return `<button type="button" class="ld-row" onclick="Forms.ownedWeapon('${esc(i.id)}')">${kindIcon(kindOf(w))}<span class="ld-text"><b>${esc(i.qty)} × ${esc(w.name)}</b><small>${esc(i.notes || `${w.damage} · ${range(w)}`)}</small></span>${icon('chevron-right')}</button>`; }).join('') || '<div class="ld-empty">Nothing spare in the hold.</div>'}
        <button type="button" class="ld-row ld-link" onclick="Forms.weaponCatalogue()"><span class="ld-text"><b>The weapon list</b><small>${(state.weaponCatalogue || []).length - 1} weapons · edit or add one</small></span>${icon('chevron-right')}</button>
      </section>
      <section class="ld-card" aria-labelledby="ldFlags"><div class="ld-card-head"><h3 id="ldFlags" class="ld-card-title">False flags · ${flags.length}</h3><button type="button" class="ld-add" onclick="Forms.falseFlag()">+ Add</button></div>
        <div class="ld-note ld-note-in">Deception check against DC 20 when raised, unless the disguise is obvious.</div>
        ${flags.map(f => `<button type="button" class="ld-row" onclick="Forms.falseFlag('${esc(f.id)}')"><span class="ld-flag${f.current ? ' is-up' : ''}" aria-hidden="true">${icon('flag', 18)}</span><span class="ld-text"><b>${esc(f.name)}${f.current ? ' · flying now' : ''}</b><small>${esc(f.notes || 'No notes')}</small></span>${icon('chevron-right')}</button>`).join('') || '<div class="ld-empty">No false flags yet.</div>'}
      </section>`;
  }

  // --- the pane ------------------------------------------------------------
  const BODY = { main, side, mods, aboard };
  function html() { return `<div class="sh-screen ld-screen" data-pane="loadout" data-view="${esc(view.kind)}">${(BODY[view.kind] || main)()}</div>`; }
  function render() { const host = document.getElementById('screen-overview'); if (host) host.innerHTML = html(); }
  function open(kind, arc) { view = { ...view, kind, arc: arc || view.arc }; render(); window.scrollTo({ top: 0 }); }
  function back() { view = { ...view, kind: 'main' }; render(); }
  function deck(d) { view.deck = d; render(); }
  function setModsTab(t) { modsTab = t; render(); }
  const inner = Render.overview;
  Render.overview = function(...args) {
    if ((App.shipPane ? App.shipPane() : 'helm') === 'loadout') return render();
    return inner.apply(this, args);
  };
  Render.stores = Render.loadout = Render.actions = Render.overview;
  // Leaving the pane forgets the sub-page; Escape peels it.
  const switchPane = App.switchShipPane;
  App.switchShipPane = function(pane, ...rest) { if (pane !== 'loadout' || App.shipPane() !== 'loadout') view = { ...view, kind: 'main' }; return switchPane.call(this, pane, ...rest); };
  App.switchArc = function(a) { open('side', a); };
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || view.kind === 'main' || typeof activeScreen === 'undefined' || activeScreen !== 'overview' || App.shipPane() !== 'loadout') return;
    if (document.getElementById('modalBackdrop')?.classList.contains('active')) return;
    back();
  });

  // Device Back: a Loadout page goes back to Loadout first (22's App.backSteps).
  if (Array.isArray(App.backSteps)) App.backSteps.push(() => {
    if (view.kind === 'main' || typeof activeScreen === 'undefined' || activeScreen !== 'overview' || App.shipPane() !== 'loadout') return false;
    back();
    return true;
  });

  return { render, html, open, back, deck, modsTab: setModsTab, man, manAll, manWhatWeCan, crewState, readiness, pick, find, kind, choose, pickMan, fit, view: () => view };
})();
