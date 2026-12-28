/* web-v46.31: Codex › All, board A of "Codex › All" on the Ship battle canvas
   (Alex chose A over B, 2026-11-27), and the story-thread page redrawn to match.

   The All page (14's Render.codex, `all` with no search) now reads:
     1  the next game, today's date and where the party is (TableScreens.upcoming;
        the place nearest the newest party marker on a chart the viewer can see);
     2  Story threads by place: an icon, the place, "N quests · names", faces;
     3  Coming up: the next events and festivals (Calendar on), as 118's side list;
     4  Recently changed: "<who> edited <name>", from the records' updatedAt/updatedBy,
        so a player only sees records they can see; All changes opens App.openLog;
     5  Codex health (DM), with the first kinds of issue on its second line.
   From a 900px body, two columns: next game, threads and Open quests on the left;
   coming up, changes and health on the right. "Jump back in" (54) stays, last.

   The thread page (14's Components.codexStoryThreadDetail is replaced): ‹ Codex on its
   own line, the place's name allowed two lines, a count line instead of two chips,
   then Quests, In these quests, Also here (people) and Ships here as Codex rows (four
   each, then See all N), and the two actions. Alex: "fix up this screen". */
(() => {
  'use strict';
  if (typeof Components === 'undefined' || typeof Utils === 'undefined') return;
  const esc = s => Utils.esc(s == null ? '' : String(s));
  const icon = (name, size = 20) => (Components.icon ? Components.icon(name, { size }) : '');
  const plural = (n, w, p) => `${n} ${n === 1 ? w : (p || `${w}s`)}`;
  const today = () => Utils.int(state.campaign?.currentDay, 1);
  const simple = () => !!(typeof Calendar !== 'undefined' && Calendar.isSimple && Calendar.isSimple());
  const calendarOn = () => !App.moduleOn || App.moduleOn('calendar');

  const ago = iso => {
    const t = Date.parse(iso || '');
    if (!t) return '';
    const m = Math.round((Date.now() - t) / 60000);
    if (m < 1) return 'just now';
    if (m < 60) return `${m} min ago`;
    const h = Math.round(m / 60);
    if (h < 24) return `${h} h ago`;
    const d = Math.round(h / 24);
    if (d === 1) return 'yesterday';
    if (d < 7) return `${d} days ago`;
    return new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  };
  const until = d => { const n = d - today(); return n <= 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n} days`; };
  const tint = key => { let h = 0; for (const c of String(key || '')) h = (h * 31 + c.charCodeAt(0)) % 360; return `hsl(${h} 28% 72%)`; };
  const personFace = (name, size = 32) => {
    const r = name && App.rosterFor ? App.rosterFor(name) : null;
    const src = r && App.rosterPrimarySrc ? App.rosterPrimarySrc(r) : '';
    const label = (r && App.displayName ? App.displayName(r.name) : '') || name || '?';
    const st = `width:${size}px;height:${size}px`;
    return src
      ? `<span class="ch-face" aria-hidden="true" style="${st};background-image:url(&quot;${esc(Utils.safeImageUrl(src))}&quot;)"></span>`
      : `<span class="ch-face" aria-hidden="true" style="${st};background:${tint(label)}">${esc(label.trim().charAt(0).toUpperCase())}</span>`;
  };
  const tile = name => `<span class="ch-tile" aria-hidden="true">${icon(name)}</span>`;
  const row = ({ lead, title, sub, end = '', onclick, data = '', label = '' }) =>
    `<button type="button" class="ch-row" ${data} onclick="${onclick}"${label ? ` aria-label="${esc(label)}"` : ''}>${lead}<span class="ch-text"><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</span>${end}<span class="ch-chev" aria-hidden="true">›</span></button>`;
  const section = (title, link, body, cls = '') => body ? `<section class="ch-section ${cls}"><div class="ch-head"><h2>${esc(title)}</h2>${link || ''}</div>${body}</section>` : '';
  const card = rows => rows.length ? `<div class="ch-card">${rows.join('')}</div>` : '';

  // --- where the party is -------------------------------------------------------------
  // chart.party = {x, y, levelId, at} (98). The newest marker the viewer can see; its
  // place is the nearest place-like marker within 6% of the chart, or a place chart's own
  // name.
  function partyPlace() {
    const visible = m => !Utils.canViewMap || Utils.canViewMap(m);
    const charts = (state.maps || []).filter(m => m.party && visible(m))
      .sort((a, b) => String(b.party.at || '').localeCompare(String(a.party.at || '')));
    const chart = charts[0];
    if (!chart) return '';
    const p = chart.party, lvl = String(p.levelId || '');
    let best = null, bestD = 0.06;
    (chart.pins || []).forEach(pin => {
      if (!pin.label || (lvl && pin.levelId && String(pin.levelId) !== lvl)) return;
      if (Utils.canViewMapPin && !Utils.canViewMapPin(chart, pin)) return;
      const d = Math.hypot(Number(pin.x) - Number(p.x), Number(pin.y) - Number(p.y));
      if (Number.isFinite(d) && d < bestD) { best = pin; bestD = d; }
    });
    if (best) return Utils.tidyLocation(best.label);
    return chart.chartType === 'place' || chart.kind === 'place' ? (chart.name || '') : '';
  }

  // --- 1 the next game ------------------------------------------------------------------
  function nextGame() {
    const T = typeof TableScreens !== 'undefined' ? TableScreens : null;
    const nx = T ? T.upcoming()[0] : null;
    const where = partyPlace();
    const date = simple() ? '' : Calendar.formatARShort(today());
    const sub = [`Day ${today()}`, date, where ? `the party is at <b>${esc(where)}</b>` : ''].filter(Boolean).map((s, i) => i < 2 ? esc(s) : s).join(' · ');
    const tableOn = !App.groupOn || App.groupOn('table');
    if (nx) {
      const n = T.daysTo(nx.iso);
      const when = new Date(nx.iso);
      const wd = when.toLocaleDateString('en-GB', { weekday: 'long' });
      const box = n === 0 ? '<b>Today</b>' : `<b>${n}</b><small>${n === 1 ? 'day' : 'days'}</small>`;
      const go = tableOn ? "AppNav.pick('table','nextgame')" : '';
      return `<${go ? 'button type="button"' : 'div'} class="ch-next"${go ? ` onclick="${go}"` : ''}><span class="ch-next-box">${box}</span><span class="ch-text"><b>Next game · ${esc(wd)} ${esc(T.time(nx.iso))}</b><small>${sub}</small></span>${go ? '<span class="ch-chev" aria-hidden="true">›</span>' : ''}</${go ? 'button' : 'div'}>`;
    }
    const dm = App.isDM();
    const go = dm ? 'Forms.gameDates()' : (tableOn ? "AppNav.pick('table','nextgame')" : '');
    return `<${go ? 'button type="button"' : 'div'} class="ch-next is-unset"${go ? ` onclick="${go}"` : ''}><span class="ch-next-box">${icon('calendar-days', 22)}</span><span class="ch-text"><b>${dm ? 'Set the next game' : 'No game date yet'}</b><small>${sub}</small></span>${go ? '<span class="ch-chev" aria-hidden="true">›</span>' : ''}</${go ? 'button' : 'div'}>`;
  }

  // --- 3 coming up --------------------------------------------------------------------------
  function comingUp(max = 3) {
    if (!calendarOn()) return '';
    const t = today();
    const canSee = e => (Utils.canViewEventDetails ? Utils.canViewEventDetails(e) : !e.secret);
    const name = e => (Utils.eventDisplayName ? Utils.eventDisplayName(e) : (e.name || 'Untitled event'));
    const events = (state.timeEvents || []).filter(e => !e.completed && Utils.int(e.day, 0) >= t && canSee(e)).map(e => ({ day: Utils.int(e.day, 0), html: row({
      lead: tile('calendar-days'), title: esc(name(e)), sub: esc(`Day ${Utils.int(e.day, 0)} · ${until(Utils.int(e.day, 0))}`),
      end: e.secret ? '<span class="ch-tag">DM only</span>' : '', onclick: `App.openTimeEvent('${esc(e.id)}')` }) }));
    const fests = simple() || !App.upcomingHolidays ? [] : App.upcomingHolidays(t, 3).map(f => ({ day: f.day, html: row({
      lead: tile('calendar-days'), title: esc(f.h.name), sub: esc(`Day ${f.day} · ${until(f.day)}`),
      end: '<span class="ch-tag">Festival</span>', onclick: `App.openHoliday('${esc(f.h.id)}')` }) }));
    const list = events.concat(fests).sort((a, b) => a.day - b.day).slice(0, max).map(x => x.html);
    const link = (!App.groupOn || App.groupOn('calendar')) ? `<button type="button" class="ch-link" onclick="AppNav.pick('calendar','events')">Calendar ›</button>` : '';
    return section('Coming up', link, card(list), 'ch-coming');
  }

  // --- 4 recently changed -----------------------------------------------------------------
  function recentlyChanged(records, max = 3) {
    const ts = r => Date.parse(r.updatedAt || '') || 0;
    const list = records.filter(r => ts(r)).sort((a, b) => ts(b) - ts(a)).slice(0, max);
    const rows = list.map(r => {
      const by = String(r.record?.updatedBy || '').trim();
      const who = by ? (App.displayName ? App.displayName(by) : '') || by : '';
      return row({
        lead: who ? personFace(by) : tile('pencil'),
        title: who ? `${esc(who)} edited ${esc(r.name)}` : esc(r.name),
        sub: esc([r.kind, ago(r.updatedAt)].filter(Boolean).join(' · ')),
        onclick: 'App.openCodexReference(this.dataset.refType,this.dataset.refId)',
        data: `data-ref-type="${esc(r.type)}" data-ref-id="${esc(r.id)}"`
      });
    });
    const link = `<button type="button" class="ch-link" onclick="App.openLog()">All changes ›</button>`;
    return section('Recently changed', link, rows.length ? card(rows) : '<div class="ch-empty">New edits will appear here.</div>', 'ch-changed');
  }

  // --- 5 codex health ------------------------------------------------------------------------
  function healthRow(health) {
    if (!App.isDM()) return '';
    const groups = new Map();
    health.forEach(i => groups.set(i.group, (groups.get(i.group) || 0) + 1));
    const sub = health.length ? [...groups].slice(0, 2).map(([g, n]) => `${g || 'To review'} (${n})`).join(' · ') : 'Nothing to review';
    return `<div class="ch-card ch-health">${row({ lead: tile('pencil'), title: `Codex health · ${health.length ? `${health.length} to review` : 'all clear'}`, sub: esc(sub), onclick: 'App.openCodexHealth()' })}</div>`;
  }

  // --- open quests (desktop column) ---------------------------------------------------------
  function openQuests(records) {
    const live = records.filter(r => r.type === 'quest' && !['Completed', 'Failed'].includes(r.record.status)).slice(0, 5);
    if (!live.length) return '';
    const link = `<button type="button" class="ch-link" onclick="App.setCodexOverviewType('quest')">Quests ›</button>`;
    return section('Open quests', link, `<div class="lrow-list">${live.map(Components.codexOverviewRow).join('')}</div>`, 'ch-quests');
  }

  // 14 calls this for All (no search, no category).
  Components.codexHome = function({ records, storyThreads, health, privateRow }) {
    const threads = storyThreads.length
      ? `<div class="codex-story-list">${storyThreads.map(Components.codexStoryThreadRow).join('')}</div>`
      : '<div class="ch-empty">No active quests are linking the Codex together yet.</div>';
    const threadSec = section('Story threads', `<span class="ch-hint">by place · ${storyThreads.length}</span>`, threads, 'ch-threads codex-story-section');
    const left = `${nextGame()}${privateRow || ''}${threadSec}${openQuests(records)}`;
    const right = `${comingUp()}${recentlyChanged(records)}${healthRow(health)}`;
    return `<div class="ch-grid"><div class="ch-col">${left}</div><div class="ch-col">${right}${Components.codexRecentViews ? Components.codexRecentViews() : ''}${typeof TidyNotes !== 'undefined' ? TidyNotes.home() : ''}</div></div>`;
  };

  // --- the thread row on All ------------------------------------------------------------------
  const personName = r => r.character || r.name || 'Unnamed';
  const facePile = (people, max = 3) => {
    const shown = people.slice(0, max), rest = people.length - shown.length;
    return shown.map(r => {
      const src = ImageCache.resolve('npcs', r) || (r.role ? (App.rosterPrimarySrc?.(r) || '') : '');
      return `<span class="ctc-face">${src ? `<img src="${esc(Utils.safeImageUrl(src))}" alt="" loading="lazy" decoding="async">` : `<span aria-hidden="true">${esc(personName(r).trim().charAt(0))}</span>`}</span>`;
    }).join('') + (rest > 0 ? `<span class="ctc-face ctc-face-more">+${rest}</span>` : '');
  };
  Components.codexStoryThreadRow = thread => {
    const title = thread.location || 'Unplaced quests';
    const names = thread.quests.map(q => q.name).filter(Boolean);
    const sub = thread.location ? `${plural(thread.quests.length, 'quest')}${names.length ? ` · ${names.join(', ')}` : ''}` : `${plural(thread.quests.length, 'quest')} with no place yet`;
    return `<button type="button" class="ch-row codex-thread-card" data-thread-location="${esc(encodeURIComponent(thread.location || ''))}" aria-label="${esc(`${title}: ${sub}`)}" onclick="App.openCodexStoryThread(this.dataset.threadLocation)">
      ${tile(thread.location ? 'map-pin' : 'scroll-text')}<span class="ch-text"><b class="ctc-name">${esc(title)}</b><small>${esc(sub)}</small></span>
      ${thread.people.length ? `<span class="ctc-faces" aria-hidden="true">${facePile(thread.people)}</span>` : `<span class="ch-count">${thread.quests.length}</span>`}<span class="ch-chev" aria-hidden="true">›</span></button>`;
  };

  // --- the thread page --------------------------------------------------------------------------
  const SHOW = 4;
  Components.codexStoryThreadDetail = function(thread) {
    const title = thread.location || 'Unplaced quests';
    const loc = esc(encodeURIComponent(thread.location || ''));
    const counts = [plural(thread.quests.length, 'quest'), thread.people.length ? plural(thread.people.length, 'person', 'people') : '', thread.residents.length ? `${thread.residents.length} more here` : '', thread.ships.length ? plural(thread.ships.length, 'ship') : ''].filter(Boolean).join(' · ');
    const rowsOf = (people, which) => {
      const shown = people.slice(0, SHOW).map(r => CodexRows.entry(r.role ? 'player' : 'npc', r)).join('');
      const more = people.length > SHOW ? `<button type="button" class="ctp-more" data-location="${loc}" onclick="App.openThreadPeople(this.dataset.location,'${which}')">See all ${people.length}</button>` : '';
      return `<div class="lrow-list">${shown}</div>${more}`;
    };
    const sec = (label, body, extra = '') => body ? `<section class="ctp-section"><div class="ch-head"><h3 class="ctp-label">${esc(label)}</h3>${extra}</div>${body}</section>` : '';
    const addLink = `<button type="button" class="ch-link" data-location="${loc}" onclick="App.addQuestAt(this.dataset.location)">Add a quest</button>`;
    const quests = `<div class="lrow-list">${thread.quests.map(Components.codexOverviewRow).join('')}</div>`;
    const ships = thread.ships.length ? `<div class="lrow-list">${thread.ships.map(s => CodexRows.entry('ship', s)).join('')}</div>` : '';
    return `<div class="codex-thread-page ctp-v2">
      <button type="button" class="ctp-back" onclick="App.closeCodexStoryThread()" aria-label="Back to the Codex">‹ Codex</button>
      <div class="ctp-title">${tile(thread.location ? 'map-pin' : 'scroll-text')}<div class="ctp-title-text"><span class="ctp-kicker">Story thread</span><h2>${esc(title)}</h2><small>${esc(counts)}</small></div></div>
      ${sec('Quests', thread.quests.length ? quests : '<div class="ch-empty">No active quests remain in this thread.</div>', addLink)}
      ${sec('In these quests', thread.people.length ? rowsOf(thread.people, 'in') : '')}
      ${thread.location ? sec(`Also at ${title}`, thread.residents.length ? rowsOf(thread.residents, 'here') : '') : ''}
      ${thread.location ? sec('Ships based here', ships) : ''}
      <div class="ctp-actions">${thread.location
        ? `<button type="button" class="button primary" data-location="${loc}" onclick="App.openLocationByName(decodeURIComponent(this.dataset.location))">Open ${esc(title)}</button>`
        : `<button type="button" class="button primary" onclick="App.addQuestAt('')">Add a quest</button>`}</div>
    </div>`;
  };
})();
