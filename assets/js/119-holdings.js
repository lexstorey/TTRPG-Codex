/* web-v46.3: Holdings, as the boards draw it (design/holdings Main, Bastion,
   Facility, Turn, Review, Desktop; IMPLEMENTATION step 14, icons pass I 3).

     Holdings   the turn banner (due · Take it, or the day it comes), a card
                per bastion (picture, its kind, three figures, a line of
                notes), Facility reference · Events table, Add a bastion.
     A bastion  a page: the picture with Open its chart, three figures, the
                special facilities with what each is doing this turn, the
                basic facilities as chips with their room icons, then the
                old boards (orders, construction, armaments, defenders,
                history) folded below, and Take this bastion's turn.
     A facility a sheet: hirelings, this turn, the last order, what it can
                do this turn, and its full rules.

   The turn itself is 24's wizard, its markup rebuilt there to the Turn and
   Review boards. Everything reads App.bastionCore (23) and writes through
   the Forms and Actions it already had. */
const HoldingsScreens = (() => {
  const esc = s => Utils.esc(s);
  const core = () => App.bastionCore;
  const icon = (name, size = 20) => (typeof Components !== 'undefined' && Components.icon ? Components.icon(name, { size }) : '');
  const today = () => Math.max(1, Utils.int(state.campaign?.currentDay || 1));

  // design/icons/Rooms: one icon a room, by its catalogue name.
  const ROOM = { bedroom: 'bed', 'dining room': 'utensils', parlour: 'sofa', parlor: 'sofa', courtyard: 'trees', kitchen: 'chef-hat', storage: 'package',
    'arcane study': 'wand-sparkles', armoury: 'shield', armory: 'shield', barrack: 'tent', garden: 'sprout', library: 'library', rookery: 'bird',
    sanctuary: 'church', 'séance parlour': 'ghost', 'seance parlour': 'ghost', smithy: 'anvil', storehouse: 'warehouse', workshop: 'hammer',
    'ancient altar': 'flame', 'cabinet of curiosities': 'gem', 'gaming hall': 'dices', greenhouse: 'flower-2', infirmary: 'heart-pulse',
    laboratory: 'flask-conical', sacristy: 'cross', scriptorium: 'feather', stable: 'horse', 'teleportation circle': 'orbit', theater: 'drama',
    theatre: 'drama', 'training area': 'swords', 'trophy room': 'trophy', archive: 'archive', 'lightning generator': 'zap',
    'meditation chamber': 'leaf', menagerie: 'paw-print', observatory: 'telescope', pub: 'beer', reliquary: 'lock', 'spirit vault': 'vault',
    demiplane: 'door-open', guildhall: 'landmark', 'liminal space': 'blend', sanctum: 'sparkles', 'war room': 'map' };
  const roomIcon = (name, size = 20) => {
    const key = String(name || '').toLowerCase().replace(/\s+\d+$/, '').trim();
    return icon(ROOM[key] || ROOM[key.replace(/s$/, '')] || 'castle', size);
  };
  const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
  const lower = s => String(s || '').charAt(0).toLowerCase() + String(s || '').slice(1);

  const list = () => { try { return core().bastions(); } catch (e) { return []; } };
  const find = id => list().find(b => String(b.id) === String(id)) || null;
  const special = b => { try { return core().liveSpecial(b); } catch (e) { return (b.specialFacilities || []).filter(f => !f.retired); } };
  const cap = () => App.bastionFacilityCap ? App.bastionFacilityCap(core().currentLevel()) : 2;
  const orderCap = () => App.bastionOrderCap ? App.bastionOrderCap(core().currentLevel()) : 1;
  const level = () => core().currentLevel();
  const hirelings = b => special(b).reduce((n, f) => n + Utils.int(f.hirelings), 0);
  const ordersFor = (b, f) => (b.orders || []).filter(o => String(o.facilityId) === String(f.id)).sort((x, y) => Utils.int(y.startDay) - Utils.int(x.startDay));
  const current = (b, f) => ordersFor(b, f).find(o => o.status === 'In Progress') || null;
  const last = (b, f) => ordersFor(b, f).find(o => o.status !== 'In Progress') || null;
  const picture = b => {
    let src = '';
    try {
      const chart = core().chartForBastion ? core().chartForBastion(b) : (state.maps || []).find(m => String(m.id) === String(b.bastionChartId));
      if (chart) src = ImageCache.resolve('maps', chart) || '';
      if (!src) {
        const loc = (state.locations || []).find(l => Utils.locationKey(l.name) === Utils.locationKey(b.location));
        if (loc) src = ImageCache.resolve('locations', loc) || '';
      }
    } catch (e) { src = ''; }
    return src;
  };
  const chartOf = b => { try { return core().chartForBastion ? core().chartForBastion(b) : null; } catch (e) { return null; } };
  const worldChart = b => {
    const id = b.linkedMapId || '';
    return id ? (state.maps || []).find(m => String(m.id) === String(id)) || null : null;
  };

  // --- Holdings -------------------------------------------------------------------
  function banner() {
    const t = App.bastionTurnTiming();
    const every = Utils.int(state.bastionTurnIntervalDays) || 7;
    const due = t.eventsDue || [];
    const event = due.length ? `<button type="button" class="hd-event" onclick="Forms.bastionEventsTable()">${icon('triangle-alert', 16)}A bastion event is due${due.length > 1 ? ` for ${due.length}` : ` at ${esc(due[0].name)}`} · Events table</button>` : '';
    if (t.available) return `<section class="hd-banner is-due"><div class="hd-banner-text"><b>The bastion turn is due</b><small>Day ${t.dueDay} · every ${every} days · a missed turn becomes Maintain</small></div>
        <button type="button" class="hd-take" onclick="Forms.bastionTurn()">Take it</button></section>${event}`;
    return `<section class="hd-banner"><div class="hd-banner-text"><b>Next bastion turn: day ${t.dueDay}</b><small>${plural(Utils.int(t.daysRemaining), 'day')} to go · every ${every} days</small></div>
        ${App.isDM() ? '<button type="button" class="hd-take is-quiet" onclick="Forms.bastionTurn(\'\', true)">Take it now</button>' : ''}</section>${event}`;
  }
  function card(b) {
    const src = picture(b);
    const chart = worldChart(b);
    const used = special(b).length;
    return `<article class="hd-card">
      <button type="button" class="hd-card-open" onclick="HoldingsScreens.open('${esc(b.id)}')" aria-label="Open ${esc(b.name)}">
        <span class="hd-pic">${src ? `<img src="${esc(src)}" alt="">` : ''}<span class="hd-pic-tag">${esc(b.status || 'Bastion')}</span></span>
        <span class="hd-card-body">
          <span class="hd-card-head"><b>${esc(b.name || 'Bastion')}</b>${chart ? `<small>On the ${esc(chart.name)} chart</small>` : ''}</span>
          <span class="hd-figs"><span><b>${used} / ${cap()}</b><small>Special</small></span><span><b>${Utils.int(b.defenders)}</b><small>Defenders</small></span><span><b>${Utils.int(b.crew)}</b><small>Crew here</small></span></span>
          ${b.notes ? `<span class="hd-card-notes">${esc(b.notes)}</span>` : ''}
        </span>
      </button></article>`;
  }
  // On a desktop the chosen bastion's page is the screen (design/holdings/Desktop).
  let chosen = '';
  const wide = () => typeof DesktopShell !== 'undefined' && DesktopShell.wide && DesktopShell.wide();
  const chosenBastion = () => find(chosen) || list()[0] || null;
  function choose(id) { chosen = String(id || ''); render(); if (typeof DesktopShell !== 'undefined') DesktopShell.render(); window.scrollTo({ top: 0 }); }
  function render() {
    const host = document.getElementById('screen-holdings');
    if (!host) return;
    const rows = list();
    if (wide() && rows.length) {
      host.innerHTML = `<div class="hd-screen hd-desk">${page(chosenBastion(), true)}</div>`;
      if (typeof Board !== 'undefined' && Board.bind) Board.bind();
      return;
    }
    host.innerHTML = `<div class="hd-screen">
      ${rows.length ? banner() : ''}
      ${rows.map(card).join('') || '<div class="hd-card hd-empty"><b>No bastions yet</b><span>A bastion is a place the party holds: an island, a fort, a house in town.</span></div>'}
      <div class="hd-links"><button type="button" class="hd-btn" onclick="App.openFacilityReference()">Facility reference</button><button type="button" class="hd-btn" onclick="Forms.bastionEventsTable()">Events table</button></div>
      ${App.isDM() ? '<button type="button" class="hd-btn hd-add" onclick="Forms.bastion()">Add a bastion</button>' : ''}
    </div>`;
  }

  // --- a bastion's page -------------------------------------------------------------
  function facilityRow(b, f) {
    const now = current(b, f);
    const lockedTag = Utils.int(f.level || 5) > level() ? 'Locked' : f.status === 'Planned' ? 'Planned' : '';
    const tag = lockedTag ? `<span class="hd-tag is-warn">${lockedTag}</span>` : now ? `<span class="hd-tag is-on">${esc(now.order || f.order)}</span>` : '<span class="hd-tag">No order yet</span>';
    const hire = Utils.int(f.hirelings);
    return `<button type="button" class="hd-fac" onclick="HoldingsScreens.facility('${esc(b.id)}', '${esc(f.id)}')">
      <span class="hd-room">${roomIcon(f.name, 20)}</span>
      <span class="hd-fac-text"><b>${esc(f.name)}</b><small>${esc([f.space, hire ? plural(hire, 'hireling') : ''].filter(Boolean).join(' · '))}${f.status && f.status !== 'Active' ? ` · ${esc(lower(f.status))}` : ''}</small></span>${tag}</button>`;
  }
  function boards(b) {
    const parts = [];
    const tryAdd = fn => { try { const html = fn(); if (html) parts.push(html); } catch (e) { /* a board that needs more than this bastion */ } };
    tryAdd(() => Components.bastionOrdersBoard && Components.bastionOrdersBoard(b));
    tryAdd(() => Components.bastionProjectsBoard && Components.bastionProjectsBoard(b));
    tryAdd(() => Components.bastionArmyBoard && Components.bastionArmyBoard(b));
    tryAdd(() => Components.bastionArmamentsBoard && Components.bastionArmamentsBoard(b));
    tryAdd(() => Components.bastionTurnHistory && Components.bastionTurnHistory(b));
    return parts.join('');
  }
  function page(b, inline) {
    const src = picture(b);
    const chart = chartOf(b);
    const lvl = level();
    // The DM also sees facilities above this level or still planned, marked.
    const sp = special(b).filter(f => App.isDM() || (Utils.int(f.level || 5) <= lvl && f.status !== 'Planned'));
    const basic = (b.basicFacilities || []);
    let geo = null; try { const ref = Components.holdingReference(b); geo = ref.geo || ref.world; } catch (e) { geo = null; }
    const heroBtns = [chart || App.isDM() ? `<button type="button" class="hd-hero-btn" onclick="Modal.close(); Forms.bastionChart('${esc(b.id)}')">${chart ? 'Open its chart' : 'Add its chart'}</button>` : '',
      geo ? `<button type="button" class="hd-hero-btn" onclick="Modal.close(); App.openHoldingWorldMap('${esc(b.id)}')">Show on the map</button>` : ''].join('');
    return `<div class="hd-page${inline ? ' is-inline' : ''}">
      <div class="hd-page-head"><button type="button" class="hd-link" onclick="Modal.close()">‹ Holdings</button><span>Bastion</span><button type="button" class="hd-link" onclick="Forms.bastion('${esc(b.id)}')">Edit</button></div>
      <div class="hd-hero">${src ? `<img src="${esc(src)}" alt="">` : ''}${heroBtns ? `<span class="hd-hero-btns">${heroBtns}</span>` : ''}</div>
      <div class="hd-page-body">
        <h3 class="hd-name">${esc(b.name || 'Bastion')}</h3>
        <p class="hd-sub">${esc([b.status || 'Bastion', 'held by the whole party'].join(' · '))}</p>
        <div class="hd-figs hd-figs-big"><span><b>${Utils.int(b.defenders)}</b><small>Defenders</small></span><span><b>${Utils.int(b.crew)}</b><small>Crew here</small></span><span><b>${hirelings(b)}</b><small>Hirelings</small></span></div>
        ${b.notes ? `<div class="hd-notes">${Utils.codexNote ? Utils.codexNote(b.notes, { type: 'holding', id: b.id, location: b.location }) : esc(b.notes)}</div>` : ''}
        <div class="hd-sec-head"><b>Special facilities · ${special(b).filter(f => Utils.int(f.level || 5) <= lvl && f.status !== 'Planned').length} of ${cap()}</b><span>Level ${lvl}</span></div>
        <div class="hd-facs">${sp.map(f => facilityRow(b, f)).join('') || '<div class="hd-none">No special facilities yet.</div>'}</div>
        ${Forms.manageBastionFacilities ? `<button type="button" class="hd-link hd-under" onclick="Forms.manageBastionFacilities('${esc(b.id)}')">Choose special facilities</button>` : ''}
        <div class="hd-sec-head"><b>Basic facilities</b>${Forms.basicFacility ? `<button type="button" class="hd-link" onclick="Forms.basicFacility('${esc(b.id)}')">Add one</button>` : ''}</div>
        <div class="hd-chips">${basic.map(r => `<button type="button" class="hd-chip" onclick="App.openBastionFacility('${esc(b.id)}', '${esc(r.id)}')">${roomIcon(r.name, 16)}${esc(r.name)}</button>`).join('') || '<span class="hd-none">None recorded.</span>'}</div>
        <div class="hd-more">${boards(b)}</div>
        ${Components.codexConnectionsHub ? Components.codexConnectionsHub({ type: 'holding', id: b.id }) : ''}
      </div>
      <div class="hd-page-foot"><button type="button" class="hd-take is-wide" onclick="Modal.close(); Forms.bastionTurn('${esc(b.id)}', ${App.isDM() ? 'true' : 'false'})">Take this bastion's turn</button></div>
    </div>`;
  }
  function open(id) {
    const b = find(id);
    if (!b) return App.toast('That bastion is not shared with this profile.');
    Modal.open(b.name || 'Bastion', page(b));
    if (typeof Board !== 'undefined' && Board.bind) Board.bind();
    if (App.pruneEmptyBastionBoards) requestAnimationFrame(() => App.pruneEmptyBastionBoards());
  }

  // --- a facility's sheet --------------------------------------------------------------
  const openFacilityInner = App.openBastionFacility;
  function facility(bastionId, facilityId) {
    const b = find(bastionId);
    const f = b && special(b).find(x => String(x.id) === String(facilityId));
    if (!f) {
      // A basic facility: its own small sheet (it takes no orders); edit opens 23's form.
      const r = b && (b.basicFacilities || []).find(x => String(x.id) === String(facilityId));
      if (!r) return openFacilityInner ? openFacilityInner(bastionId, facilityId) : undefined;
      return Modal.open(r.name, `<div class="sh-sheet hd-facility">
        <div class="hd-fac-title"><span class="hd-room is-big">${roomIcon(r.name, 24)}</span><span><h3>${esc(r.name)}</h3><small>${esc(['Basic facility', lower(r.space), lower(r.status || 'Active')].filter(Boolean).join(' · '))}</small></span></div>
        ${r.notes ? `<p class="hd-notes">${esc(r.notes)}</p>` : ''}
        <p class="bt-help">A basic facility takes no orders. It counts toward what the bastion has.</p>
        ${Forms.basicFacility ? `<button type="button" class="hd-link" onclick="Forms.basicFacility('${esc(b.id)}', '${esc(r.id)}')">Edit this facility</button>` : ''}
      </div>`);
    }
    const now = current(b, f), prev = last(b, f);
    const locked = Utils.int(f.level || 5) > level() || f.status === 'Planned';
    const opts = App.bastionOrderOptions ? App.bastionOrderOptions(f) : [];
    const fact = (l, v) => `<div class="hd-fact"><span>${esc(l)}</span><b>${esc(v)}</b></div>`;
    const days = o => o.daysText || (o.days == null ? '' : o.days === 0 ? 'immediate' : `${o.days} days`);
    Modal.open(f.name, `<div class="sh-sheet hd-facility">
      <div class="hd-fac-title"><span class="hd-room is-big">${roomIcon(f.name, 24)}</span><span><h3>${esc(f.name)}</h3><small>${esc(['Special facility', lower(f.space), `level ${Utils.int(f.level) || 5}`].filter(Boolean).join(' · '))}</small></span></div>
      <div class="hd-facts">${fact('Hirelings', String(Utils.int(f.hirelings)))}${fact('This turn', now ? [now.order, now.target].filter(Boolean).join(' · ').replace(/ — /g, ' · ') : 'No order yet')}${fact('Last order', prev ? `Day ${prev.startDay} · ${prev.order || 'Maintain'}` : 'None yet')}</div>
      ${locked ? `<p class="hd-locked">${f.status === 'Planned' ? 'Planned: not built yet.' : `Opens at bastion level ${Utils.int(f.level)}.`} It takes no orders until then.</p>` : ''}
      <div class="hd-sec-head"><b>What it can do this turn</b></div>
      <div class="hd-opts">${opts.map(o => `<div class="hd-opt"><span class="hd-opt-text"><b>${esc(o.label)}</b>${o.yields || days(o) ? `<small>${esc([o.yields, days(o)].filter(Boolean).join(' · '))}</small>` : ''}</span><span class="hd-tag">${esc(f.order || 'Order')}</span></div>`).join('')}
        <div class="hd-opt"><span class="hd-opt-text"><b>Maintain</b><small>Nothing made; the bastion holds steady</small></span><span class="hd-tag">Maintain</span></div></div>
      ${f.catalogueId && Forms.bastionFacilityInfo ? `<button type="button" class="hd-link hd-rules" onclick="Forms.bastionFacilityInfo('${esc(f.catalogueId)}')">Read the full rules for the ${esc(lower(f.name))}</button>` : ''}
    </div>`);
  }

  Render.holdings = render;
  // A bastion opens its page; a fleet ship still opens its holding card.
  const openHolding = App.openHolding;
  App.openHolding = function(id, ...rest) {
    const row = (state.fleet || []).find(item => String(item.id) === String(id));
    if (row && core().isBastion(row) && core().visible(row)) return open(id);
    return openHolding.call(this, id, ...rest);
  };
  App.openBastionFacility = facility;

  // On a desktop the turn sits in the page header (design/holdings/Desktop).
  if (typeof DesktopShell !== 'undefined' && DesktopShell.sideExtra) DesktopShell.sideExtra('holdings', () => {
    const rows = list();
    if (!rows.length) return null;
    const on = chosenBastion();
    return [{ label: 'Holdings', rows: rows.map(b => ({ title: b.name || 'Bastion', icon: 'castle', on: on && String(on.id) === String(b.id), call: `HoldingsScreens.choose('${esc(b.id)}')` }))
      .concat([{ title: 'Facility reference', icon: 'library', call: 'App.openFacilityReference()' }, { title: 'Events table', icon: 'dices', call: 'Forms.bastionEventsTable()' }])
      .concat(App.isDM() ? [{ title: 'Add a bastion', icon: 'plus', call: 'Forms.bastion()' }] : []) }];
  });
  if (typeof DesktopShell !== 'undefined' && DesktopShell.headExtra) DesktopShell.headExtra('holdings', () => {
    const t = App.bastionTurnTiming();
    if (!list().length) return {};
    const b = chosenBastion();
    return { title: b ? b.name : '', sub: esc(b ? `${lower(b.status || 'Bastion')} · bastion level ${level()}`.replace(/^./, c => c.toUpperCase()) : ''), aside: `<span class="hd-head-due">${t.available ? `Turn due day ${t.dueDay}` : `Next turn day ${t.dueDay}`}</span>${t.available ? '<button type="button" class="hd-take" onclick="Forms.bastionTurn()">Take the turn</button>' : ''}` };
  });

  let wasWide = null;
  window.addEventListener('resize', () => { const w = wide(); if (w !== wasWide) { wasWide = w; if (activeScreen === 'holdings') render(); } });
  return { render, open, facility, choose, roomIcon };
})();
