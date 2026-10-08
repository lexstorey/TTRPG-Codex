/*
  37-council.js — v41.64

  Pirate Council board.
  Council membership is stored directly on canonical Codex NPC records:
    npc.council            boolean  — membership; confers the Pirate Lord title
    npc.councilAllegiance  hostile|opposed|undecided|supportive|allied
    npc.pirateLord         boolean  — mirror of npc.council, kept for old saves

  Leadership is the one exception: state.councilHeadNpcId holds a single NPC id
  (or '') so two simultaneous Heads of Council are impossible by construction.

  This deliberately avoids a second NPC store. Portraits, names, secret access,
  edits and deletion therefore stay consistent everywhere in the app.
*/
(() => {
  'use strict';

  const LEVELS = Object.freeze([
    { id:'hostile',    label:'Hostile',    side:'against', hint:'Actively against the party' },
    { id:'opposed',    label:'Opposed',    side:'against', hint:'Leans against the party' },
    { id:'undecided',  label:'Undecided',  side:'centre',  hint:'Not committed either way' },
    { id:'supportive', label:'Supportive', side:'with',    hint:'Leans toward the party' },
    { id:'allied',     label:'Allied',     side:'with',    hint:'Firmly with the party' }
  ]);
  const LEVEL_IDS = new Set(LEVELS.map(x => x.id));
  const LEVEL_ORDER = new Map(LEVELS.map((l, i) => [l.id, i]));

  /*
    v41.64 seating geometry.

    Seats are no longer five vertical lists. Every member is placed on a
    concentric arc around a focal point at the bottom centre of the chamber
    (where "THE PARTY" stands), so the chamber's height is bounded by the
    outermost radius instead of growing with the largest faction.

    All sizes are CSS pixels and must stay in step with 20-council.css: the
    layout maths reserves space for the whole portrait-and-name footprint, not
    just the portrait circle.
  */
  /*
    v41.64 seat sizing.

    Seat size is a function of how many lords are seated. A twelve-seat council
    keeps full-size portraits and names; a forty-seat one trades size for a
    chamber that still fits a phone. Every size here is mirrored into CSS custom
    properties on the chamber by Render.council, so the layout maths and the
    stylesheet can never drift apart — these numbers are the only source.
  */
  // Each height must clear 8px of padding, the portrait, a 3px gap and one line
  // of name — and, for the head, a second line for the HEAD OF COUNCIL label.
  // Picking heights by eye clipped the names on the two smallest tiers.
  const SEAT_TIERS = [
    { upTo: 14,       w:78, h:74, portrait:42, ring:3, name:.66, role:.53, crest:22 },
    { upTo: 22,       w:68, h:66, portrait:38, ring:3, name:.60, role:.48, crest:20 },
    { upTo: 32,       w:60, h:58, portrait:34, ring:2, name:.55, role:.44, crest:18 },
    { upTo: Infinity, w:54, h:54, portrait:30, ring:2, name:.52, role:.42, crest:16 }
  ];

  const SEAT = Object.freeze({
    gapX: 6,                // clear air between neighbours in the same row
    gapY: 8,                // clear air between rows
    curve: .62,             // arc height as a fraction of the half-width
    minRise: 45,            // below this the rows stop reading as an arc
    minAspect: .3,          // and so does anything flatter than this
    // A very large council is allowed a wider chamber before it is forced into
    // extra rows: sideways is the scroll the wrapper is built for, and four
    // shallow rows read worse than one broad sweep.
    maxWidth: 720, wideWidth: 900, wideFrom: 33,
    // The usable band on a phone between the topbar and the nav is about 726px,
    // and the heading, summary chips and legend take roughly 200 of it. A
    // chamber over ~430 forces a vertical scroll, which is the one thing the
    // wrapper cannot absorb. Large councils get a little more room because they
    // genuinely need it.
    maxHeight: 430, tallHeight: 520, tallFrom: 25,
    maxRows: 6,
    padX: 20, padTop: 34, padBottom: 62,
    minWidth: 430
  });

  const tierFor = total => {
    const t = SEAT_TIERS.find(x => total <= x.upTo);
    return Object.assign({}, t, { headW:t.w + 18, headH:t.h + 26, headPortrait:t.portrait + 10 });
  };

  const Council = window.Council = {
    levels: LEVELS,
    seatMetrics: SEAT,

    head() {
      return (state.npcs || []).find(n => n && n.council === true && String(n.id) === state.councilHeadNpcId) || null;
    },

    // A single campaign reference makes appointments mutually exclusive.
    setHead(id) {
      if (id == null || id === '') { state.councilHeadNpcId = ''; return true; }
      const npc = (state.npcs || []).find(n => n && String(n.id) === String(id));
      if (!npc || npc.council !== true || !Council.canSee(npc)) return false;
      state.councilHeadNpcId = String(npc.id);
      return true;
    },

    normalise(value) {
      const v = String(value || '').toLowerCase();
      return LEVEL_IDS.has(v) ? v : 'undecided';
    },

    canSee(npc) {
      return !!npc && (typeof Utils.canViewSecret !== 'function' || Utils.canViewSecret(npc));
    },

    members() {
      return (state.npcs || [])
        .filter(n => n && n.council === true && Council.canSee(n))
        .slice()
        .sort((a,b) => (a.name || '').localeCompare(b.name || '', undefined, { sensitivity:'base' }));
    },

    // Seating order runs left to right across the arc: hostile, opposed,
    // undecided, supportive, allied. The head is seated separately, so it is
    // excluded here and can never appear twice.
    seated(members, head) {
      const headId = head ? String(head.id) : '';
      return (members || [])
        .filter(n => String(n.id) !== headId)
        .slice()
        .sort((a, b) =>
          (LEVEL_ORDER.get(Council.normalise(a.councilAllegiance)) - LEVEL_ORDER.get(Council.normalise(b.councilAllegiance)))
          || (a.name || '').localeCompare(b.name || '', undefined, { sensitivity:'base' }));
    },

    // Seat boxes are axis-aligned, so "far enough apart along the curve" is not
    // enough on its own: a diagonal neighbour can clear the spacing and still
    // overlap. Rather than trust the trigonometry, the layout below measures.
    clear(points) {
      for (let i = 0; i < points.length; i++) {
        for (let j = i + 1; j < points.length; j++) {
          const a = points[i], b = points[j];
          if (Math.abs(a.x - b.x) < (a.halfW + b.halfW) && Math.abs(a.y - b.y) < (a.halfH + b.halfH)) return false;
        }
      }
      return true;
    },

    /*
      Place `total` seats on `rows` curved rows, in a local frame whose origin is
      the focal point ("THE PARTY") and whose y runs up.

      Horizontal position comes only from a seat's place in the order, spread
      evenly across the chamber, so allegiance reads strictly left to right
      whatever row a seat lands on. Height comes from the row plus a shared arc
      that peaks at the centre, which is what curves the rows around the party.

      v41.64: the head takes the centre slot of the back row rather than a seat
      floating above it. Hovering the head above the arc cost about 90px of
      height — enough, with a head appointed, to push a twelve-lord council past
      the fold on a phone.
    */
    points(total, rows, halfWidth, rise, rowStep, tier, hasHead) {
      const arc = x => rise * (1 - (x / halfWidth) ** 2);

      // With a head, the centre of the chamber is claimed first: pick the
      // back-row position closest to the middle of the order, then hang the
      // whole spread off it so that position sits at exactly x = 0. Taking the
      // nearest back-row slot and leaving it where it fell put the head up to
      // 45px off centre, and at some counts left an ordinary lord sitting dead
      // centre underneath it.
      let centre = -1;
      if (hasHead && total) {
        const mid = (total - 1) / 2;
        for (let i = 0; i < total; i++) {
          if (i % rows !== rows - 1) continue;
          if (centre < 0 || Math.abs(i - mid) < Math.abs(centre - mid)) centre = i;
        }
        if (centre < 0) centre = Math.round(mid);
      }
      const span = centre >= 0 ? Math.max(centre, total - 1 - centre) : 0;
      const step = span > 0 ? halfWidth / span : 0;
      const xOf = i => centre >= 0
        ? (i - centre) * step
        : (total === 1 ? 0 : halfWidth * (2 * ((i + 0.5) / total) - 1));

      const slots = [];
      for (let i = 0; i < total; i++) {
        const x = xOf(i);
        const head = i === centre;
        slots.push({
          row:i % rows, x, y:(i % rows) * rowStep + arc(x), head,
          halfW:(head ? tier.headW : tier.w) / 2, halfH:(head ? tier.headH : tier.h) / 2
        });
      }
      // Members fill the remaining slots in order, so removing one from the
      // middle leaves the left-to-right reading intact.
      let n = 0;
      slots.forEach(sl => { sl.i = sl.head ? -1 : n++; });
      return slots;
    },

    /*
      Choose the row count.

      Height is the hard constraint, so `rise` is solved for rather than picked:
      given a row count, the tallest arc that still fits the budget is
      (budget - fixed) / (1 + A*B), where A is the extra rows and A*B*rise is
      what those rows cost once the arc's own climb is paid back in rowStep.

      Then take the NARROWEST layout that still reads as a council — an arc
      shallower than 1:3, or shorter than minRise, is a grid with a slope. More
      rows always means a narrower chamber, so the search runs downward and
      stops at the first arc worth looking at.
    */
    plan(total, hasHead) {
      const tier = tierFor(total);
      const budget = total >= SEAT.tallFrom ? SEAT.tallHeight : SEAT.maxHeight;
      const widest = total >= SEAT.wideFrom ? SEAT.wideWidth : SEAT.maxWidth;
      const build = rows => {
        const A = rows - 1;
        const B = 4 * A / Math.max(total, 1);
        const topHalf = (hasHead ? tier.headH : tier.h) / 2;
        const fixed = SEAT.padTop + SEAT.padBottom + topHalf + A * (tier.h + SEAT.gapY);
        const halfWidth = Math.max(SEAT.minWidth / 2 - SEAT.padX, (tier.w + SEAT.gapX) * total / (2 * rows));
        const step = r => tier.h + SEAT.gapY + Math.ceil(4 * r * A / Math.max(total, 1));
        // First pass estimates the arc, second pays for the rounding in rowStep.
        // Without it the real chamber lands a pixel or two over budget, every
        // sensible row count is rejected, and the fallback ships a flat grid.
        const first = Math.min(halfWidth * SEAT.curve, (budget - fixed) / (1 + A * B));
        if (!(first > 0)) return null;
        const rowStep = step(first);
        const rise = Math.min(halfWidth * SEAT.curve, budget - (SEAT.padTop + SEAT.padBottom + topHalf + A * rowStep));
        if (!(rise > 0)) return null;
        let scale = 1;
        for (let guard = 0; guard < 40 && !Council.clear(Council.points(total, rows, halfWidth * scale, rise, rowStep, tier, hasHead)); guard++) scale *= 1.03;
        const points = Council.points(total, rows, halfWidth * scale, rise, rowStep, tier, hasHead);
        const half = Math.max(...points.map(q => Math.abs(q.x) + q.halfW), SEAT.minWidth / 2 - SEAT.padX);
        const top = Math.max(...points.map(q => q.y + q.halfH), 0);
        return {
          rows, rowStep, rise, tier, points, halfWidth:halfWidth * scale,
          width:2 * (half + SEAT.padX), height:top + SEAT.padTop + SEAT.padBottom
        };
      };

      const options = [];
      for (let rows = SEAT.maxRows; rows >= 1; rows--) {
        const option = build(rows);
        if (!option) continue;
        options.push(option);
        if (option.rise >= SEAT.minRise && option.rise / option.halfWidth >= SEAT.minAspect
            && option.width <= widest && option.height <= budget + 1) return option;
      }
      // Nothing satisfied every rule — take the most compact, still weighted
      // against height, because sideways is the scroll the wrapper is built for.
      return options.reduce((best, o) => (o.width + 2 * o.height < best.width + 2 * best.height ? o : best));
    },

    // Pure function of the member list: no DOM measurement, so the chamber is
    // identical on every device and can never reflow-loop.
    layout(members, head) {
      const seatedMembers = Council.seated(members, head);
      const total = seatedMembers.length + (head ? 1 : 0);
      if (!total) return { width:SEAT.minWidth, height:220, cx:SEAT.minWidth / 2, baseline:158, seats:[], guides:[], rows:0, tier:tierFor(0) };

      const plan = Council.plan(total, !!head);
      const width = Math.round(Math.max(SEAT.minWidth, plan.width));
      const height = Math.round(plan.height);
      const cx = width / 2;
      const baseline = height - SEAT.padBottom;
      const seats = plan.points.map(q => ({
        npc: q.head ? head : seatedMembers[q.i],
        head: q.head,
        halfW: q.halfW, halfH: q.halfH,
        x: Math.round(cx + q.x),
        y: Math.round(baseline - q.y)
      }));
      // Head first: it leads the tab order and presides over the chamber.
      seats.sort((a, b) => (b.head ? 1 : 0) - (a.head ? 1 : 0));

      const guides = [];
      for (let r = 0; r < plan.rows; r++) guides.push(r * plan.rowStep);
      return { width, height, cx, baseline, halfWidth:plan.halfWidth, rise:plan.rise, tier:plan.tier, seats, guides, rows:plan.rows };
    },

    availableNpcs() {
      return (state.npcs || [])
        .filter(n => n && n.council !== true && Council.canSee(n))
        .slice()
        .sort((a,b) => (a.name || '').localeCompare(b.name || '', undefined, { sensitivity:'base' }));
    },

    level(id) {
      return LEVELS.find(x => x.id === Council.normalise(id)) || LEVELS[2];
    },

    portrait(npc, className='') {
      const src = ImageCache.resolve('npcs', npc);
      const initial = Utils.esc((npc?.name || '?').trim().charAt(0).toUpperCase() || '?');
      return src
        ? `<span class="council-portrait ${className}"><img src="${Utils.esc(src)}" alt="" loading="lazy" decoding="async"></span>`
        : `<span class="council-portrait council-portrait-fallback ${className}" aria-hidden="true">${initial}</span>`;
    },

    // `pos` comes from Council.layout(). Position lives in left/top only, so the
    // press and hover transforms below can never displace a seat.
    seat(pos) {
      const npc = pos.npc;
      const level = Council.level(npc.councilAllegiance);
      const dead = npc.status === 'Dead';
      const half = { w:pos.halfW, h:pos.halfH };
      const crest = pos.head ? '<span class="council-head-crest" title="Head of Council" aria-hidden="true">♛</span>' : '';
      const secret = npc.secret && App.isDM?.() ? '<span class="council-secret-badge" title="Secret NPC" aria-label="Secret NPC">◆</span>' : '';
      return `<button type="button" class="council-seat allegiance-${level.id}${dead ? ' is-dead' : ''}${pos.head ? ' is-head' : ''}" style="left:${pos.x - half.w}px;top:${pos.y - half.h}px" onclick="Council.openMember('${Utils.esc(npc.id)}')" aria-label="${Utils.esc(npc.name || 'Unnamed NPC')}, ${level.label}, Pirate Lord${pos.head ? ', Head of Council' : ''}${dead ? ', dead' : ''}">
        <span class="council-seat-portrait">${Council.portrait(npc)}${crest}${secret}</span>
        <span class="council-seat-name">${Utils.esc(npc.name || 'Unnamed NPC')}</span>
        ${pos.head ? '<span class="council-seat-role">Head of Council</span>' : ''}
      </button>`;
    },

    // A quadratic Bezier whose control point sits at twice the rise traces
    // exactly the parabola the seats are placed on, so the guide can never
    // drift away from the seating.
    // The one place seat sizing crosses into CSS. Everything the stylesheet
    // needs comes from the same tier the geometry was calculated with.
    seatVars(tier) {
      return `--seat-w:${tier.w}px;--seat-h:${tier.h}px;--seat-portrait:${tier.portrait}px;`
        + `--seat-ring:${tier.ring}px;--seat-name:${tier.name}rem;--seat-role:${tier.role}rem;`
        + `--seat-crest:${tier.crest}px;--seat-head-w:${tier.headW}px;--seat-head-h:${tier.headH}px;`
        + `--seat-head-portrait:${tier.headPortrait}px`;
    },

    guides(layout) {
      if (!layout.guides.length) return '';
      const x0 = Math.round(layout.cx - layout.halfWidth), x1 = Math.round(layout.cx + layout.halfWidth);
      const paths = layout.guides.map(lift => {
        const y = Math.round(layout.baseline - lift);
        return `<path d="M ${x0} ${y} Q ${Math.round(layout.cx)} ${Math.round(y - 2 * layout.rise)} ${x1} ${y}"/>`;
      }).join('');
      return `<svg class="council-guides" width="${layout.width}" height="${layout.height}" viewBox="0 0 ${layout.width} ${layout.height}" aria-hidden="true" focusable="false">${paths}</svg>`;
    },

    add() {
      const available = Council.availableNpcs();
      const options = available.map(n => `<option value="${Utils.esc(n.id)}">${Utils.esc(n.name || 'Unnamed NPC')}${n.status === 'Dead' ? ' — Dead' : ''}</option>`).join('');
      const picker = available.length
        ? `<div class="span-2"><label>Existing NPC</label><select id="councilNpcId">${options}</select></div>
           <div><label>Starting allegiance</label><select id="councilAddAllegiance">${LEVELS.map(l => `<option value="${l.id}" ${l.id === 'undecided' ? 'selected' : ''}>${l.label}</option>`).join('')}</select></div>
           <div>All Council members are Pirate Lords.</div>`
        : '<div class="span-2 empty empty-compact empty-centered">Every NPC you can see is already on the Council.</div>';
      Modal.open('Add to Council', `<div class="modal-form-grid council-add-form">${picker}</div>
        <div class="form-actions">${available.length ? '<button class="button primary" onclick="Actions.addCouncilNpc()">Add to Council</button>' : ''}<button class="button secondary" onclick="Council.createNpc()">Create New NPC</button><button class="button secondary" onclick="Modal.close()">Cancel</button></div>`);
    },

    createNpc() {
      Modal.close();
      Forms.npc('', { addToCouncil:true, allegiance:'undecided' });
    },

    openMember(id) {
      const npc = (state.npcs || []).find(n => String(n.id) === String(id));
      if (!npc || !npc.council) return;
      if (!Council.canSee(npc)) return App.toast('That secret is not shared with this profile.');
      const level = Council.level(npc.councilAllegiance);
      const radios = LEVELS.map(l => `<label class="council-allegiance-choice allegiance-${l.id}"><input type="radio" name="councilMemberAllegiance" value="${l.id}" ${l.id === level.id ? 'checked' : ''}><span><i aria-hidden="true"></i>${l.label}</span></label>`).join('');
      const secret = npc.secret && App.isDM?.() ? '<span class="chip secret-chip">◆ Secret</span>' : '';
      const status = npc.status && npc.status !== 'Alive' ? `<span class="chip ${npc.status === 'Dead' ? 'danger' : 'warn'}">${Utils.esc(npc.status)}</span>` : '';
      const head = Council.head();
      const isHead = !!head && String(head.id) === String(npc.id);
      const headChip = isHead ? '<span class="chip council-head-chip">♛ Head of Council</span>' : '';
      const headNote = isHead
        ? 'Seated at the head of the chamber. Untick to leave the seat vacant.'
        : head
          ? `Only one lord holds it. Ticking this replaces ${Utils.esc(head.name || 'Unnamed NPC')}.`
          : 'Only one lord holds it. The seat is currently vacant.';
      const headControl = `<label class="check-row council-head-check"><input id="councilMemberHead" type="checkbox" ${isHead ? 'checked' : ''}><span><b>Head of Council</b><small>${headNote}</small></span></label>`;
      Modal.open(npc.name || 'Council Member', `<div class="council-member-sheet">
        <div class="council-member-summary">${Council.portrait(npc, 'is-large')}<div><div class="council-member-meta">${Utils.esc([npc.job, npc.location].filter(Boolean).join(' · ') || 'Council member')}</div><div class="council-member-chips">${secret}${status}<span class="chip council-lord-chip">☠ Pirate Lord</span>${headChip}</div></div></div>
        <fieldset class="council-allegiance-fieldset"><legend>Allegiance to the party</legend><div class="council-allegiance-picker">${radios}</div></fieldset>
        ${headControl}
      </div><div class="form-actions council-member-actions"><button class="button primary" onclick="Actions.saveCouncilMember('${Utils.esc(npc.id)}')">Save</button><button class="button secondary" onclick="Council.viewNpc('${Utils.esc(npc.id)}')">View NPC</button><button class="button danger" onclick="Actions.removeCouncilNpc('${Utils.esc(npc.id)}')">Remove</button></div>`);
    },

    viewNpc(id) {
      Modal.close();
      if (typeof App.openNpc === 'function') App.openNpc(id);
      else Forms.npc(id);
    }
  };

  Actions.appointCouncilHead = async function(id) {
    if (id == null || id === '' || !Council.setHead(id)) return App.toast('Choose a visible Council member first.');
    await Actions.commit('Appointed Head of Council');
    return true;
  };

  Actions.clearCouncilHead = async function() {
    const head = Council.head();
    if (head && !Council.canSee(head)) return App.toast('That secret is not shared with this profile.');
    Council.setHead('');
    await Actions.commit('Cleared Head of Council');
    return true;
  };

  Actions.addCouncilNpc = async function() {
    const id = document.getElementById('councilNpcId')?.value || '';
    const npc = (state.npcs || []).find(n => String(n.id) === String(id));
    if (!npc) return App.toast('Choose an NPC first.');
    if (!Council.canSee(npc)) return App.toast('That secret is not shared with this profile.');
    npc.council = true;
    npc.councilAllegiance = Council.normalise(document.getElementById('councilAddAllegiance')?.value);
    npc.pirateLord = true;
    Modal.close();
    await Actions.commit('Added NPC to Council', { npc:npc.name || 'Unnamed NPC', allegiance:Council.level(npc.councilAllegiance).label, pirateLord:npc.pirateLord ? 'yes' : 'no' });
  };

  Actions.saveCouncilMember = async function(id) {
    const npc = (state.npcs || []).find(n => String(n.id) === String(id));
    if (!npc || !npc.council) return;
    if (!Council.canSee(npc)) return App.toast('That secret is not shared with this profile.');
    const before = Council.level(npc.councilAllegiance);
    const picked = document.querySelector('input[name="councilMemberAllegiance"]:checked')?.value || before.id;
    const after = Council.level(picked);
    npc.councilAllegiance = after.id;
    npc.pirateLord = true;

    // Leadership is applied in the same commit as allegiance, so a single Save
    // never loses one of the two edits. Setting a new head replaces the old one
    // by construction — there is only ever one reference to overwrite.
    const wasHead = !!Council.head() && String(Council.head().id) === String(npc.id);
    const wantsHead = !!document.getElementById('councilMemberHead')?.checked;
    let headChange = '';
    if (wantsHead && !wasHead) { const prior = Council.head(); Council.setHead(npc.id); headChange = prior ? `${prior.name || 'Unnamed NPC'} → ${npc.name || 'Unnamed NPC'}` : (npc.name || 'Unnamed NPC'); }
    else if (!wantsHead && wasHead) { Council.setHead(''); headChange = 'vacant'; }

    Modal.close();
    const changed = before.id !== after.id;
    await Actions.commit(changed ? 'Changed Council allegiance' : 'Updated Council member', {
      npc:npc.name || 'Unnamed NPC',
      allegiance:changed ? `${before.label} → ${after.label}` : after.label,
      pirateLord:'yes',
      ...(headChange ? { headOfCouncil:headChange } : {})
    });
  };

  Actions.removeCouncilNpc = async function(id) {
    const npc = (state.npcs || []).find(n => String(n.id) === String(id));
    if (!npc || !npc.council) return;
    if (!Council.canSee(npc)) return App.toast('That secret is not shared with this profile.');
    npc.council = false;
    npc.pirateLord = false;
    Store.normaliseCouncil(state);
    Modal.close();
    await Actions.commit('Removed NPC from Council', { npc:npc.name || 'Unnamed NPC', lastAllegiance:Council.level(npc.councilAllegiance).label });
  };

  Render.council = function() {
    const root = document.getElementById('screen-council');
    if (!root) return;
    const members = Council.members();
    const counts = Object.fromEntries(LEVELS.map(l => [l.id, members.filter(n => Council.normalise(n.councilAllegiance) === l.id).length]));
    const against = counts.hostile + counts.opposed;
    const withParty = counts.supportive + counts.allied;
    const head = Council.head();
    const layout = Council.layout(members, head);

    root.innerHTML = `<div class="screen-title council-title"><div><h2>Council</h2><div class="council-subtitle">Against the party on the left. With the party on the right.</div></div><button class="button small" onclick="Council.add()">Add NPC</button></div>
      <div class="council-summary" aria-label="Council summary"><span class="council-summary-side is-against"><b>${against}</b> against</span><span><b>${counts.undecided}</b> undecided</span><span class="council-summary-side is-with"><b>${withParty}</b> with us</span><span><b>${members.length}</b> Pirate Lord${members.length === 1 ? '' : 's'}</span><span class="council-summary-head">${head ? `♛ ${Utils.esc(head.name || 'Unnamed NPC')}` : '♛ No head appointed'}</span></div>
      ${members.length ? `<div class="council-chamber-wrap"><div class="council-chamber" role="group" aria-label="Council seating by allegiance" style="width:${layout.width}px;height:${layout.height}px;${Council.seatVars(layout.tier)}">
        ${Council.guides(layout)}
        <div class="council-seat-layer">${layout.seats.map(Council.seat).join('')}</div>
        <div class="council-centre-mark" aria-hidden="true"><span>THE PARTY</span></div>
      </div></div>
      <div class="council-legend" aria-label="Allegiance scale">${LEVELS.map(l => `<span class="council-legend-item allegiance-${l.id}"><i></i>${l.label}<b>${counts[l.id]}</b></span>`).join('')}</div>` : `<div class="council-empty"><div class="council-empty-mark" aria-hidden="true">☠</div><h3>No Council members yet</h3><p>Add an existing NPC or create one. Every Council member is a Pirate Lord, and you can appoint one of them Head of Council.</p><button class="button primary" onclick="Council.add()">Add First NPC</button></div>`}`;
  };
})();
