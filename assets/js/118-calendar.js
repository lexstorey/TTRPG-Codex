/* web-v46.2: Calendar and Crafting, as the boards draw them (design/calendar
   Main, Harptos, Events, Event, Crafting, Project, Desktop; IMPLEMENTATION
   step 13).

     Calendar  a month card in the campaign's own calendar: a weekday grid
               (Golarion and Simple Calendar presets), rows per tenday
               (Harptos), and a festival day that stands outside the week as
               its own card. Simple days have no grid. Under it, This month.
     Events    a new channel: Coming up · Done, the festivals, + to add one.
               An event opens a sheet: its day, whether everyone sees it, the
               notes, what it connects to, Mark done · Edit · Delete.
     Crafting  on the go · ready · finished, a card per project with a day
               bar; a project opens its page: Worked a day · Undo a day, work
               every day, who, helpers, cost and tier, and Claim when ready.

   The data is the old screens': state.timeEvents (Forms.timeEvent and
   Actions.saveTimeEvent / deleteTimeEvent still add, edit and delete) and
   state.crafting through 49's App.craft* helpers and its Forms and Actions. */
const CalendarScreens = (() => {
  const esc = s => Utils.esc(s);
  const icon = (name, size = 20) => (typeof Components !== 'undefined' && Components.icon ? Components.icon(name, { size }) : '');
  const today = () => Utils.int(state.campaign.currentDay, 1);
  const until = d => { const n = d - today(); return n < 0 ? `${-n} day${n === -1 ? '' : 's'} ago` : n === 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n} days`; };
  const eventName = e => (Utils.eventDisplayName ? Utils.eventDisplayName(e) : (e.name || 'Untitled event'));
  const canSee = e => (Utils.canViewEventDetails ? Utils.canViewEventDetails(e) : !e.secret);
  const live = () => (state.timeEvents || []).filter(e => !e.completed);
  const done = () => (state.timeEvents || []).filter(e => e.completed);
  const simple = () => !!(Calendar.isSimple && Calendar.isSimple());
  let view = 'calendar';          // calendar | events
  let eventsTab = 'coming';       // coming | done
  let shown = null;               // { m, y } of the month on screen

  // --- the month ---------------------------------------------------------------
  const months = () => Calendar.MONTHS || [];
  const inYear = (mi, y) => Utils.int(Calendar.monthDays ? Calendar.monthDays(mi, y) : months()[mi]?.days, 0);
  // The month on screen follows today until someone steps away from it, and
  // goes back to today when the day or the calendar changes.
  let shownFor = '';
  function current() {
    const ar = Calendar.campaignDayToAR(today());
    const key = `${Calendar.preset ? Calendar.preset().id : ''}|${today()}`;
    if (key !== shownFor) { shownFor = key; shown = null; }
    if (!shown) shown = { m: ar.monthIndex, y: ar.year };
    if (months()[shown.m]?.festival) shown.m = Math.max(0, shown.m - 1);
    return shown;
  }
  function step(dir) {
    const list = months();
    let { m, y } = current();
    for (let i = 0; i < list.length * 2; i++) {
      m += dir;
      if (m < 0) { m = list.length - 1; y -= 1; }
      if (m >= list.length) { m = 0; y += 1; }
      if (!list[m].festival && inYear(m, y) > 0) break;
    }
    shown = { m, y };
    render();
  }
  // Which month of the year this is, as { n, of }. Festival days stand between
  // the months, and one a year hasn't got isn't counted.
  function place(mi, y) {
    const real = months().map((x, i) => i).filter(i => !months()[i].festival && inYear(i, y) > 0);
    return { n: real.indexOf(mi) + 1, of: real.length };
  }
  function goToday() { shown = null; render(); }
  // Events and festivals that fall in a month, keyed by day of the month.
  function marks(mi, y) {
    const first = Calendar.arToCampaignDay(1, mi, y);
    const n = inYear(mi, y);
    const out = {};
    const add = (d, item) => { (out[d] = out[d] || []).push(item); };
    (state.timeEvents || []).forEach(e => { const k = e.day - first + 1; if (k >= 1 && k <= n) add(k, { kind: 'event', e }); });
    (App.allFestivals ? App.allFestivals() : []).filter(h => h.m === mi && h.d >= 1 && h.d <= n).forEach(h => add(h.d, { kind: 'festival', h, day: first + h.d - 1 }));
    return { first, n, out };
  }
  const markDots = list => list && list.length ? `<span class="cl-marks" aria-hidden="true">${list.slice(0, 3).map(x => `<i class="is-${x.kind}"></i>`).join('')}</span>` : '';
  const cellLabel = list => (list || []).map(x => x.kind === 'festival' ? x.h.name : eventName(x.e)).join(', ');
  function grid(mi, y, wide) {
    const { first, n, out } = marks(mi, y);
    const wl = Calendar.weekLength ? Calendar.weekLength() : 7;
    const t = today();
    const cell = d => {
      const cd = first + d - 1;
      const list = out[d] || [];
      const label = cellLabel(list);
      return `<button type="button" class="cl-day${cd === t ? ' is-today' : ''}${cd < t ? ' is-past' : ''}${list.length ? ' has-marks' : ''}" aria-label="${esc(Calendar.formatMonthDay ? Calendar.formatMonthDay(d, mi) : `${d}`)}${cd === t ? ', today' : ''}${label ? `, ${esc(label)}` : ''}" onclick="CalendarScreens.day(${cd})">
        <span class="cl-num">${d}</span>${wide && label ? `<span class="cl-label">${esc(label)}</span>` : markDots(list)}</button>`;
    };
    if (wl >= 8) {
      // A tenday calendar restarts its week each month: rows, each labelled.
      const rows = [];
      for (let s = 1; s <= n; s += wl) rows.push(Array.from({ length: Math.min(wl, n - s + 1) }, (_, i) => s + i));
      const ORD = ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth'];
      return `<div class="cl-tendays">${rows.map((r, i) => `<div class="cl-tenday"><div class="cl-row-label">${ORD[i] || `${i + 1}th`} tenday</div><div class="cl-grid" style="--cols:${wl}">${r.map(cell).join('')}</div></div>`).join('')}</div>`;
    }
    const lead = Calendar.weekdayIndex(first);
    const heads = (Calendar.WEEKDAYS || []).map(w => `<span class="cl-wd">${esc(wide ? w.name : w.abbr)}</span>`).join('');
    return `<div class="cl-grid" style="--cols:${wl}">${heads}${'<span class="cl-blank" aria-hidden="true"></span>'.repeat(lead)}${Array.from({ length: n }, (_, i) => cell(i + 1)).join('')}</div>`;
  }
  // A festival day after this month that stands outside the week (Midsummer).
  function festivalDays(mi, y) {
    const list = months();
    const out = [];
    for (let k = mi + 1; k < list.length && list[k].festival; k++) {
      if (inYear(k, y) <= 0) continue;
      const cd = Calendar.arToCampaignDay(1, k, y);
      out.push(`<button type="button" class="cl-festival-day" onclick="CalendarScreens.day(${cd})"><b>${esc(list[k].name)}</b><span>A festival day, outside the ${(Calendar.weekLength ? Calendar.weekLength() : 7) >= 8 ? 'tenday' : 'week'}</span><small>${esc(until(cd))}</small></button>`);
    }
    return out.join('');
  }
  function monthCard(wide) {
    const { m, y } = current();
    const name = months()[m]?.name || '';
    const at = place(m, y);
    const nav = wide
      ? `<span class="cl-nav-wide"><button type="button" onclick="CalendarScreens.step(-1)">‹ ${esc(months()[(m + months().length - 1) % months().length]?.name || '')}</button> · <button type="button" onclick="CalendarScreens.step(1)">${esc(months()[(m + 1) % months().length]?.name || '')} ›</button></span>`
      : '';
    return `<section class="cl-month" aria-label="${esc(name)} ${y}">
      <div class="cl-month-head">${wide ? '' : `<button type="button" class="cl-arrow" aria-label="Previous month" onclick="CalendarScreens.step(-1)">‹</button>`}
        <button type="button" class="cl-month-name" onclick="CalendarScreens.goToday()" aria-label="${esc(name)} ${y}${at.n ? `, month ${at.n} of ${at.of}` : ''}, back to today"><span>${esc(name)} ${y}</span>${at.n ? ` <span class="cl-month-at">${at.n}/${at.of}</span>` : ''}</button>
        ${wide ? nav : `<button type="button" class="cl-arrow" aria-label="Next month" onclick="CalendarScreens.step(1)">›</button>`}</div>
      ${grid(m, y, wide)}
      ${wide ? '' : '<div class="cl-key"><span><i class="is-event"></i>Event</span><span><i class="is-festival"></i>Festival</span></div>'}
    </section>${festivalDays(m, y)}`;
  }
  const badge = d => {
    const ar = Calendar.campaignDayToAR(d);
    const wd = Calendar.weekday ? Calendar.weekday(d) : null;
    return `<span class="cl-badge"><b>${ar.day}</b><small>${esc(wd ? String(wd.abbr || '').slice(0, 2).toUpperCase() : '')}</small></span>`;
  };
  function thisMonth() {
    const { m, y } = current();
    const { out } = marks(m, y);
    const first = Calendar.arToCampaignDay(1, m, y);
    const t = today();
    const isNow = t >= first && t < first + inYear(m, y);
    // In today's month, what is still to come; another month shows it all.
    const rows = Object.keys(out).map(Number).sort((a, b) => a - b).flatMap(d => out[d].map(x => ({ d, x })))
      .filter(({ d, x }) => !isNow || first + d - 1 >= t || (x.kind === 'event' && !x.e.completed));
    if (!rows.length) return '<div class="cl-card"><div class="cl-empty">Nothing this month.</div></div>';
    return `<div class="cl-list">${rows.map(({ d, x }) => {
      const cd = first + d - 1;
      if (x.kind === 'festival') return `<button type="button" class="cl-row" onclick="App.openHoliday('${esc(x.h.id)}')">${badge(cd)}<span class="cl-row-text"><b>${esc(x.h.name)}</b><small>${esc([x.h.origin, until(cd)].filter(Boolean).join(' · '))}</small></span><span class="cl-tag">Festival</span></button>`;
      const e = x.e;
      return `<button type="button" class="cl-row${e.completed ? ' is-done' : ''}" onclick="CalendarScreens.event('${esc(e.id)}')">${badge(cd)}<span class="cl-row-text"><b>${esc(eventName(e))}</b><small>${esc(e.completed ? 'Done' : until(cd))}</small></span>${e.secret ? '<span class="cl-tag">DM only</span>' : ''}</button>`;
    }).join('')}</div>`;
  }
  function calendarView() {
    if (simple()) {
      return `<section class="cl-month cl-simple"><div class="cl-simple-day">Day ${today()}</div><p>This campaign counts days, so there is no month to show. Its events are below.</p></section>
        <h2 class="cl-heading">Coming up</h2>${eventRows(live().sort((a, b) => a.day - b.day))}`;
    }
    return `${monthCard(false)}<h2 class="cl-heading">This month</h2>${thisMonth()}`;
  }
  function day(cd) {
    const list = (state.timeEvents || []).filter(e => e.day === cd);
    if (list.length === 1) return event(list[0].id);
    const fest = (App.allFestivals ? App.allFestivals() : []).find(h => { const ar = Calendar.campaignDayToAR(cd); return h.m === ar.monthIndex && h.d === ar.day; });
    if (!list.length && fest) return App.openHoliday(fest.id);
    App.openSheet(Calendar.formatAR(cd), `${list.length ? eventRows(list) : '<p class="cl-empty">Nothing on this day.</p>'}
      <div class="form-actions"><button class="button primary" onclick="Modal.close(); CalendarScreens.add(${cd})">Add an event on this day</button></div>`);
  }

  // --- Events ------------------------------------------------------------------
  const eventRows = list => list.length ? `<div class="cl-list">${list.map(e => `<button type="button" class="cl-row${e.completed ? ' is-done' : ''}" onclick="CalendarScreens.event('${esc(e.id)}')">
      <span class="cl-badge cl-badge-day"><small>Day</small><b>${e.day}</b></span>
      <span class="cl-row-text"><b>${esc(eventName(e))}</b><small>${esc(simple() ? until(e.day) : `${Calendar.formatMonthDay ? Calendar.formatMonthDay(Calendar.campaignDayToAR(e.day).day, Calendar.campaignDayToAR(e.day).monthIndex) : Calendar.formatARShort(e.day)} · ${e.completed ? 'done' : until(e.day)}`)}</small></span>
      ${e.secret ? '<span class="cl-tag">DM only</span>' : ''}</button>`).join('')}</div>`
    : `<div class="cl-card"><div class="cl-empty">${eventsTab === 'done' ? 'Nothing done yet.' : 'Nothing coming up. Add the next port, deadline or ritual.'}</div></div>`;
  function eventsView() {
    const coming = live().sort((a, b) => a.day - b.day);
    const past = done().sort((a, b) => b.day - a.day);
    const fests = simple() ? [] : App.upcomingHolidays(today(), 3);
    const label = Calendar.preset ? (Calendar.preset().label || '') : '';
    return `<div class="cl-events-bar">
        <div class="cl-pills" role="tablist" aria-label="Events">${[['coming', 'Coming up', coming.length], ['done', 'Done', past.length]].map(([id, l, n]) => `<button type="button" role="tab" aria-selected="${eventsTab === id}" class="${eventsTab === id ? 'is-on' : ''}" onclick="CalendarScreens.tab('${id}')">${l} ${n}</button>`).join('')}</div>
        <button type="button" class="cl-add" aria-label="Add an event" onclick="CalendarScreens.add()">${icon('plus', 22)}</button></div>
      ${eventRows(eventsTab === 'done' ? past : coming)}
      ${fests.length ? `<div class="cl-heading-row"><h2 class="cl-heading">Festivals · ${esc(String(label).split(' (')[0])}</h2><button type="button" class="cl-link" onclick="App.openAllHolidays()">All ${App.allFestivals().length} ›</button></div>
        <div class="cl-card">${fests.map(f => `<button type="button" class="cl-fest" onclick="App.openHoliday('${esc(f.h.id)}')"><i aria-hidden="true"></i><span class="cl-row-text"><b>${esc(f.h.name)}</b><small>${esc([Calendar.formatMonthDay(f.h.d, f.h.m), f.h.origin].filter(Boolean).join(' · '))}</small></span><span class="cl-when">${esc(until(f.day))}</span></button>`).join('')}</div>` : ''}`;
  }
  function add(cd) {
    Forms.timeEvent();
    if (cd) { const f = document.getElementById('eDay'); if (f) { f.value = cd; if (Forms.syncEventFromCampaign) Forms.syncEventFromCampaign(); } }
  }

  // The event sheet (design/calendar/Event).
  function connections(e) {
    let data = null;
    try { data = Utils.codexConnectionData({ type: 'event', id: e.id }); } catch (err) { data = null; }
    const items = (data?.categories || []).flatMap(c => c.items || []).filter(i => i && i.name);
    const seen = new Set();
    const rows = items.filter(i => { const k = `${i.type}:${i.id}`; if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 6);
    if (!rows.length) return '';
    return `<div class="cl-connected"><div class="cl-connected-head">Connected</div>${rows.map(i => Components.codexConnectionItem(i)).join('')}</div>`;
  }
  function event(id) {
    const e = (state.timeEvents || []).find(x => String(x.id) === String(id));
    if (!e) return;
    if (!canSee(e)) return App.toast('This is a secret event.');
    const when = simple() ? `Day ${e.day}` : `Day ${e.day} · ${Calendar.formatAR(e.day)}`;
    const notes = String(e.notes || '').trim();
    Modal.open(eventName(e), `<div class="sh-sheet cl-event">
      <div class="cl-event-when">${esc(when)} · ${esc(e.completed ? 'done' : until(e.day))}</div>
      <h3 class="cl-event-title">${esc(eventName(e))}</h3>
      <div class="cl-chips">${e.secret ? '<span class="cl-chip is-dm">DM only</span>' : '<span class="cl-chip">Everyone can see it</span>'}${e.completed ? '<span class="cl-chip is-done">Done</span>' : ''}</div>
      ${notes ? `<div class="cl-event-notes">${Utils.codexNote ? Utils.codexNote(notes, { type: 'event', id: e.id }) : Utils.nl(notes)}</div>` : ''}
      ${connections(e)}
      <div class="cl-event-actions">
        <button type="button" class="cl-btn is-primary" onclick="CalendarScreens.toggleDone('${esc(e.id)}')">${e.completed ? 'Not done' : 'Mark done'}</button>
        <button type="button" class="cl-btn" onclick="Forms.timeEvent('${esc(e.id)}')">Edit</button>
        <button type="button" class="cl-btn is-danger" onclick="Actions.deleteTimeEvent('${esc(e.id)}')">Delete</button>
      </div></div>`);
  }
  async function toggleDone(id) {
    const e = (state.timeEvents || []).find(x => String(x.id) === String(id));
    if (!e) return;
    e.completed = !e.completed;
    Modal.close();
    await Actions.commit(e.completed ? 'Marked event done' : 'Marked event not done', { name: e.name, day: e.day });
  }

  // --- Crafting ------------------------------------------------------------------
  const tierChip = p => {
    const meta = More.rarityMeta(p.rarity || 'mundane');
    return `<span class="cl-tag">${esc(String(meta.label || '').replace(/^\w/, c => c.toUpperCase()))}</span>`;
  };
  function dayBar(worked, needed) {
    if (needed <= 40) return `<span class="cl-days" role="img" aria-label="${worked} of ${needed} days">${Array.from({ length: needed }, (_, i) => `<i class="${i < worked ? 'is-on' : ''}"></i>`).join('')}</span>`;
    return `<span class="cl-dayline" role="img" aria-label="${worked} of ${needed} days"><span style="width:${Math.round(worked / needed * 100)}%"></span></span>`;
  }
  const who = p => App.displayName(p.crafter) || p.crafter || 'Someone';
  function crafting() {
    const active = App.craftActive();
    const ready = active.filter(p => App.craftDone(p));
    const going = active.filter(p => !App.craftDone(p));
    const fin = App.craftFinished();
    const gp = n => `${Utils.n(n).toLocaleString()} gp`;
    const card = p => {
      const needed = App.craftDaysNeeded(p), worked = Math.min(needed, Utils.int(p.daysWorked, 0)), left = App.craftDaysLeft(p);
      const helpers = App.craftCrafters(p) - 1;
      if (App.craftDone(p)) return `<article class="cl-project is-ready"><button type="button" class="cl-project-open" onclick="CalendarScreens.project('${esc(p.id)}')"><span class="cl-project-head"><b>${esc(p.name || 'Project')}</b>${tierChip(p)}</span>
          <small>${esc(who(p))} · ${worked} of ${needed} days${p.cost ? ` · ${gp(p.cost)}` : ''}</small></button>
        <button type="button" class="cl-claim" onclick="Forms.claimCraft('${esc(p.id)}')">Ready · give it to someone</button></article>`;
      return `<article class="cl-project"><button type="button" class="cl-project-open" onclick="CalendarScreens.project('${esc(p.id)}')"><span class="cl-project-head"><b>${esc(p.name || 'Project')}</b>${tierChip(p)}</span>
          <small>${esc(who(p))}${helpers ? ` with ${helpers} helper${helpers === 1 ? '' : 's'}` : ''}${p.cost ? ` · ${gp(p.cost)}` : ''}</small>
          ${dayBar(worked, needed)}
          <span class="cl-project-foot"><span>${worked} of ${needed} days · ${left} to go</span><span>${p.auto ? 'Works every day' : 'Tick days by hand'}</span></span></button></article>`;
    };
    return `<div class="cl-craft-bar"><span class="cl-craft-sum"><span><b>${going.length}</b> on the go</span><span><b>${ready.length}</b> ready</span><button type="button" onclick="CalendarScreens.finished()"><b>${fin.length}</b> finished</button></span>
        <button type="button" class="cl-new" onclick="Forms.craftProject()">New project</button></div>
      ${ready.concat(going).map(card).join('') || '<div class="cl-card"><div class="cl-empty">Nothing on the go. Start a project and tick days off as you work.</div></div>'}`;
  }
  function finished() {
    const list = App.craftFinished().slice().reverse();
    App.openSheet('Finished', list.length ? `<div class="cl-list">${list.map(p => `<div class="cl-row is-static"><span class="cl-row-text"><b>${esc(p.name || 'Project')}</b><small>${esc([who(p), p.claimedBy ? `went to ${App.displayName(p.claimedBy) || p.claimedBy}` : 'went to ship loot', p.finishedDay ? `day ${p.finishedDay}` : ''].filter(Boolean).join(' · '))}</small></span>${tierChip(p)}</div>`).join('')}</div>` : '<p class="cl-empty">Nothing finished yet.</p>');
  }
  // The project page (design/calendar/Project): a full sheet with Back and Edit.
  function project(id, again) {
    const p = (state.crafting || []).find(x => String(x.id) === String(id));
    if (!p) return;
    const needed = App.craftDaysNeeded(p), worked = Math.min(needed, Utils.int(p.daysWorked, 0)), left = App.craftDaysLeft(p);
    const helpers = App.craftCrafters(p) - 1;
    const ready = App.craftDone(p);
    const started = p.createdDay ? `Started day ${p.createdDay}` : '';
    const pace = ready ? 'ready now' : `ready on day ${App.craftFinishDay(p)} at this pace`;
    const fact = (l, v) => v ? `<div class="cl-fact"><span>${esc(l)}</span><b>${esc(v)}</b></div>` : '';
    const meta = More.rarityMeta(p.rarity || 'mundane');
    Modal.open(p.name || 'Project', `<div class="cl-project-page">
      <div class="cl-page-head"><button type="button" class="cl-link" onclick="Modal.close()">Back</button><span>Project</span><button type="button" class="cl-link" onclick="Forms.craftProject('${esc(p.id)}')">Edit</button></div>
      <div class="cl-project-head"><h3>${esc(p.name || 'Project')}</h3>${tierChip(p)}</div>
      <p class="cl-project-sub">${esc([started, pace].filter(Boolean).join(' · '))}</p>
      <div class="cl-card cl-progress">
        <div class="cl-progress-head"><b>${worked} of ${needed} days</b><span>${left ? `${left} to go` : 'done'}</span></div>
        ${dayBar(worked, needed)}
        ${ready ? `<button type="button" class="cl-claim" onclick="Forms.claimCraft('${esc(p.id)}')">Ready · give it to someone</button><button type="button" class="cl-btn" onclick="Actions.craftToShipLoot('${esc(p.id)}')">Send it to ship loot</button>`
          : `<div class="cl-progress-btns"><button type="button" class="cl-btn is-primary" onclick="CalendarScreens.work('${esc(p.id)}', 1)">Worked a day</button><button type="button" class="cl-btn" onclick="CalendarScreens.work('${esc(p.id)}', -1)" ${worked ? '' : 'disabled'}>Undo a day</button></div>`}
        <label class="cl-auto"><input type="checkbox" ${p.auto ? 'checked' : ''} onchange="CalendarScreens.auto('${esc(p.id)}', this.checked)"><span>Work on it every day: days tick off as time passes</span></label>
      </div>
      <div class="cl-card">${fact('Crafter', who(p))}${fact('Helpers', helpers ? `${helpers} · splits the days` : 'None')}${fact('Cost', p.cost ? `${Utils.n(p.cost).toLocaleString()} gp` : '')}${fact('Magic tier', meta.label)}</div>
      ${p.notes ? `<p class="cl-project-notes">${esc(p.notes)}</p>` : ''}
      <p class="cl-project-help">When the last day is done, it moves to Ready and you choose who gets it. It lands in their items in the Codex.</p>
    </div>`, '', { replace: !!again });
  }
  async function work(id, delta) {
    const p = (state.crafting || []).find(x => String(x.id) === String(id));
    if (!p) return;
    const needed = App.craftDaysNeeded(p);
    const old = Utils.int(p.daysWorked, 0);
    p.daysWorked = Math.max(0, Math.min(needed, old + delta));
    if (p.daysWorked === old) return;
    await Actions.commit(delta > 0 ? 'Logged crafting days' : 'Took back a crafting day', { name: p.name, days: `${old} → ${p.daysWorked}` });
    project(id, true);
  }
  async function auto(id, on) {
    const p = (state.crafting || []).find(x => String(x.id) === String(id));
    if (!p) return;
    p.auto = !!on;
    await Actions.commit(on ? 'Crafting counts every day' : 'Crafting days by hand', { name: p.name });
    project(id, true);
  }

  // --- the desktop (design/calendar/Desktop) ----------------------------------
  function deskSide() {
    const t = today();
    const coming = live().filter(e => e.day >= t && canSee(e)).map(e => ({ day: e.day, html: `<button type="button" class="cl-side-row" onclick="CalendarScreens.event('${esc(e.id)}')"><b>${esc(eventName(e))}</b><small>${esc([simple() ? '' : Calendar.formatMonthDay(Calendar.campaignDayToAR(e.day).day, Calendar.campaignDayToAR(e.day).monthIndex), e.secret ? 'DM only' : '', until(e.day)].filter(Boolean).join(' · '))}</small></button>` }));
    const fests = simple() ? [] : App.upcomingHolidays(t, 3).map(f => ({ day: f.day, html: `<button type="button" class="cl-side-row" onclick="App.openHoliday('${esc(f.h.id)}')"><b>${esc(f.h.name)}</b><small>${esc([Calendar.formatMonthDay(f.h.d, f.h.m), 'festival', until(f.day)].join(' · '))}</small></button>` }));
    const list = coming.concat(fests).sort((a, b) => a.day - b.day).slice(0, 5);
    const ready = App.featureEnabled && App.featureEnabled('crafting') ? App.craftActive().filter(p => App.craftDone(p)) : [];
    return `<aside class="cl-side"><h2 class="cl-heading">Coming up</h2>${list.map(x => x.html).join('') || '<div class="cl-card"><div class="cl-empty">Nothing coming up.</div></div>'}
      ${ready.length ? `<h2 class="cl-heading">Crafting</h2>${ready.map(p => `<button type="button" class="cl-side-row is-ready" onclick="CalendarScreens.project('${esc(p.id)}')"><b>${esc(p.name)} is ready</b><small>${esc(who(p))} · give it to someone</small></button>`).join('')}` : ''}</aside>`;
  }

  // --- the screens -----------------------------------------------------------------
  function render() {
    const host = document.getElementById('screen-calendar');
    if (!host) return;
    const wide = typeof DesktopShell !== 'undefined' && DesktopShell.wide && DesktopShell.wide();
    if (view === 'events') host.innerHTML = `<div class="cl-screen">${eventsView()}</div>`;
    else if (wide && !simple()) host.innerHTML = `<div class="cl-screen cl-desk"><div class="cl-desk-main">${monthCard(true)}</div>${deskSide()}</div>`;
    else host.innerHTML = `<div class="cl-screen">${calendarView()}</div>`;
  }
  function renderCrafting() {
    const host = document.getElementById('screen-crafting');
    if (host) host.innerHTML = `<div class="cl-screen">${crafting()}</div>`;
  }
  Render.calendar = render;
  Render.crafting = renderCrafting;
  App.calendarView = () => view;
  App.setCalendarView = v => { view = v === 'events' ? 'events' : 'calendar'; };
  function tab(id) { eventsTab = id; render(); }
  App.openTimeEvent = event;
  // Resizing across the desktop width switches the month between its two looks.
  let wasWide = null;
  window.addEventListener('resize', () => {
    const w = typeof DesktopShell !== 'undefined' && DesktopShell.wide && DesktopShell.wide();
    if (w !== wasWide) { wasWide = w; if (activeScreen === 'calendar') render(); }
  });

  // On a desktop the date is the title; the weekday, day and moon beside it; Add an event at the right.
  if (typeof DesktopShell !== 'undefined' && DesktopShell.headExtra) DesktopShell.headExtra('calendar', here => {
    const t = today();
    if (here.channel === 'crafting') return { aside: '<button type="button" class="cl-head-btn" onclick="Forms.craftProject()">New project</button>' };
    const phase = Calendar.hasMoon && Calendar.hasMoon() ? Calendar.moonPhase(t) : null;
    const sub = simple() ? '' : [Calendar.weekday(t)?.name, `day ${t}`, phase ? phase.name.toLowerCase() : ''].filter(Boolean).join(' · ');
    return { title: simple() ? `Day ${t}` : Calendar.formatAR(t), sub: esc(sub), aside: '<button type="button" class="cl-head-btn" onclick="CalendarScreens.add()">Add an event</button>' };
  });

  return { render, step, goToday, day, event, toggleDone, add, tab, project, work, auto, finished, view: () => view, shown: () => current() };
})();
