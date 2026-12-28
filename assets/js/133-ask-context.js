/* web-v47.1: the Ask box's safe view (AI-ASSISTANT.md phase 3; no visible change).

   What the model may read, for everyone, the DM included: the campaign as a player who
   knows no secrets would see it. Built here, proved by tools/v4701-check.py, before any
   question is asked (v47.2).

   AskContext.safeView()          every entry the model may read, as plain objects
   AskContext.gather(q, linked)   the ~20 entries for one question, linked chips first
   AskContext.scrub(text)         a text with secret names and secret links taken out

   How it keeps secrets out (belt and braces, each on its own enough for the common case):
   1. Whole entries: anything with `secret === true` is dropped (every Codex type, events,
      charts, borders); so are plot hooks, dossiers and the DM's own roster row. Markers go
      through 13's Utils.canViewMapPin as a player.
   2. Fields: only the names in FIELDS are read. A field nobody listed (a password, the
      known-by list, a future DM-only note) never leaves, so a new field is safe by default.
   3. Links: [[codex:type:id]] to a visible entry becomes its name, to anything else
      "someone"; 13/64 never resolve them for the model.
   4. Names: every secret entry's name and aliases, as whole words, become "someone" in
      every text, the question included.
   5. Connections come from 16's Utils.codexConnectionData run as that no-secrets player,
      then filtered again by (1).
   Nothing here is stored or sent; v47.2's Ask box sends gather()'s result to the bridge. */
const AskContext = (() => {
  'use strict';
  const LIMIT_ENTRIES = 20;
  const LIMIT_NOTES = 600;
  const LIMIT_BYTES = 60 * 1024;
  // v48.10: what the model can read at once, in characters of the whole question. The bridge says
  // so itself from 2.8.0 (AskBridge.room()). Before that Ollama read 4,096 tokens, rules
  // included, and cut the front off anything longer without a word: that is how two open quests
  // in Saltmere went missing from an answer.
  const OLD_ROOM = 8600;
  const SOMEONE = 'someone';
  // Field → label for the model. Anything not here is never read.
  const FIELDS = {
    title: 'Title', job: 'Role', role: 'Role', race: 'Race', status: 'Status', attitude: 'Attitude',
    location: 'Location', region: 'Region', kind: 'Kind', chartType: 'Kind', homePort: 'Home port',
    relation: 'Relation', giver: 'Given by', reward: 'Reward', outcome: 'Outcome', reason: 'Reason',
    rarity: 'Rarity', qty: 'Quantity', price: 'Price', type: 'Kind', owner: 'Held by',
    favour: 'Favour', domains: 'Domains', character: 'Character', pirateLord: 'Pirate lord',
    councilAllegiance: 'Council allegiance', ruler: 'Ruler', controller: 'Controlled by',
    completed: 'Done', day: 'Campaign day', createdDay: 'Started on day', completedDay: 'Finished on day'
  };
  const PROSE = ['notes', 'note', 'summary', 'description', 'text', 'body'];
  const TYPES = ['npc', 'quest', 'location', 'ship', 'org', 'god', 'loot', 'playerItem', 'handout', 'pc', 'event', 'player', 'map'];

  const TIED = new Set(['npc', 'player', 'pc']);
  const TIE_KEYS = new Set(['recorded-family', 'recorded-personal', 'recorded-social']);

  const str = v => (v == null ? '' : String(v)).trim();
  const isSecret = r => !!r && r.secret === true;
  const records = type => (typeof CodexEntries !== 'undefined' ? CodexEntries.records(type) : []);
  const nameOf = (type, r) => (typeof CodexEntries !== 'undefined' ? CodexEntries.name(type, r) : str(r?.name)) || str(r?.title) || 'Untitled';

  // --- as a player who knows nothing ------------------------------------------------------
  // 13's checks read App.isDM and App.currentRosterEntry; for the length of fn they say
  // "a player nobody has told anything".
  const NOBODY = Object.freeze({ id: '__ask-nobody__', role: 'player', name: '', character: '' });
  function asNobody(fn) {
    const isDM = App.isDM, cur = App.currentRosterEntry;
    App.isDM = () => false;
    App.currentRosterEntry = () => NOBODY;
    try { return fn(); } finally { App.isDM = isDM; App.currentRosterEntry = cur; }
  }

  // --- secret names --------------------------------------------------------------------
  const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  function secretNames() {
    const names = new Set();
    const add = n => { n = str(n); if (n.length >= 2) names.add(n); };
    TYPES.forEach(type => records(type).forEach(r => {
      if (!isSecret(r)) return;
      add(nameOf(type, r)); add(r.name); add(r.title);
      (Array.isArray(r.aliases) ? r.aliases : []).forEach(add);
    }));
    (state.territories || []).forEach(t => { if (isSecret(t)) add(t.name); });
    (state.plotHooks || []).forEach(h => { add(h.title); add(h.name); });
    // Longest first, so "Mara Vell" goes before "Mara".
    return [...names].sort((a, b) => b.length - a.length);
  }
  let cache = { key: '', re: null };
  function secretRe() {
    const names = secretNames();
    const key = names.join('\u0001');
    if (cache.key !== key) {
      cache = { key, re: names.length ? new RegExp(`(^|[^\\p{L}\\p{N}])(${names.map(escRe).join('|')})(?=$|[^\\p{L}\\p{N}])`, 'giu') : null };
    }
    return cache.re;
  }

  // --- text ----------------------------------------------------------------------------
  function linkName(type, id) {
    const r = typeof CodexEntries !== 'undefined' ? CodexEntries.get(type, decodeURIComponent(id)) : null;
    return r && !isSecret(r) ? nameOf(type, r) : SOMEONE;
  }
  function scrub(text) {
    let s = str(text);
    if (!s) return '';
    s = s.replace(/\[\[codex:([a-zA-Z]+):([^\]]*)\]\]/g, (_m, type, id) => linkName(type, id));
    const re = secretRe();
    if (re) s = s.replace(re, (_m, pre) => pre + SOMEONE);
    return s;
  }
  const short = (text, n = LIMIT_NOTES) => {
    const s = scrub(text).replace(/\s+/g, ' ').trim();
    return s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s;
  };

  // --- one entry -----------------------------------------------------------------------
  function facts(r) {
    const out = {};
    Object.entries(FIELDS).forEach(([key, label]) => {
      let v = r[key];
      if (Array.isArray(v)) v = v.filter(x => typeof x === 'string' || typeof x === 'number').join(', ');
      if (typeof v === 'boolean') v = v ? 'yes' : '';
      if (typeof v !== 'string' && typeof v !== 'number') return;
      // v48.10: everyone has an allegiance by default; it says something only about a lord.
      if (key === 'councilAllegiance' && r.council !== true) return;
      v = short(v, 160);
      if (v && !(label in out)) out[label] = v;
    });
    // v48.11: "Romantic" alone read as romantic about whoever asked.
    if (out.Attitude === 'Romantic' && typeof Utils.rosterForRomanticWith === 'function') {
      const p = Utils.rosterForRomanticWith(r.romanticWith);
      if (p) out.Attitude = `Romantic, with ${short(p.character || p.name, 80)}`;
    }
    return out;
  }
  function connections(type, id, most = 12) {
    if (typeof Utils.codexConnectionData !== 'function' || type === 'map' || type === 'territory') return [];
    let data;
    try { data = asNobody(() => Utils.codexConnectionData({ type, id })); } catch (e) { return []; }
    const seen = new Set();
    const out = [];
    (data?.categories || []).forEach(c => (c.items || []).forEach(item => {
      if (item.alias || !item.type) return;
      const rec = item.record || (typeof CodexEntries !== 'undefined' ? CodexEntries.get(item.type, item.id) : null);
      if (rec && isSecret(rec)) return;
      const name = short(item.name || (rec && nameOf(item.type, rec)) || '', 80);
      if (!name || name === SOMEONE) return;
      const k = `${item.type}:${item.id || name}`;
      if (seen.has(k)) return;
      seen.add(k);
      out.push({ type: item.type, id: item.id == null ? '' : String(item.id), name, how: str(c.label), tie: TIE_KEYS.has(c.key) });
    }));
    return out.slice(0, most);
  }
  function entry(type, r) {
    const e = { type, id: String(r.id), name: short(nameOf(type, r), 120) };
    const aliases = (Array.isArray(r.aliases) ? r.aliases : []).map(a => short(a, 60)).filter(a => a && a !== SOMEONE);
    if (aliases.length) e.aliases = aliases;
    Object.assign(e, facts(type === 'player' ? { character: r.character } : r));
    if (e.Title === e.name) delete e.Title;   // a quest's title is its name
    if (type === 'event' && typeof Calendar !== 'undefined' && Number.isFinite(Number(r.day))) {
      try { e.Date = Calendar.formatAR(Number(r.day)); } catch (err) { /* simple calendars */ }
    }
    if (type === 'event' && Number.isFinite(Number(r.hour)) && r.hour !== '' && r.hour != null) e.Time = clock(Number(r.hour));
    // v47.8: an item says whose it is by character, not by roster id.
    if ((type === 'playerItem' || type === 'loot') && str(r.owner)) e['Held by'] = short(holderName(r.owner), 80);
    if (type === 'player') {
      const held = records('playerItem').filter(x => x && !isSecret(x) && String(x.owner) === String(r.id)).map(x => short(nameOf('playerItem', x), 60));
      if (held.length) e.Carries = held.join(', ');
    }
    // v48.0: who they are to whom, as whole sentences; 137 leaves out a secret tie and one with a
    // secret person at either end, for everyone, and the lines go through scrub().
    if (TIED.has(type) && typeof Ties !== 'undefined') {
      const ties = Ties.sentences({ type, id: String(r.id) }, scrub);
      if (ties.length) e.Ties = ties;
    }
    if (type !== 'player') {
      const prose = PROSE.map(k => r[k]).filter(v => typeof v === 'string' && v.trim()).join('\n');
      const notes = short(prose);
      if (notes) e.notes = notes;
    }
    return e;
  }

  function clock(h) {
    const hh = ((Math.round(h) % 24) + 24) % 24;
    return hh === 0 ? 'midnight' : hh === 12 ? 'noon' : `${hh % 12} in the ${hh < 12 ? 'morning' : hh < 18 ? 'afternoon' : 'evening'}`;
  }
  function holderName(owner) {
    const p = records('player').find(x => String(x.id) === String(owner));
    if (!p || p.role === 'dm') return str(owner) === 'party' ? 'the party' : str(owner);
    return str(p.character) || str(p.name);
  }
  // Today (sent last), so "how long until" and "when" can be answered.
  function today() {
    const day = Number(state && state.campaign && state.campaign.currentDay);
    if (!Number.isFinite(day)) return null;
    const e = { type: 'today', id: 'today', name: 'Today', 'Campaign day': String(day) };
    try { if (typeof Calendar !== 'undefined') e.Date = Calendar.formatAR(day); } catch (err) { /* simple */ }
    return e;
  }

  // --- the whole view -------------------------------------------------------------------
  function safeView() {
    const out = [];
    TYPES.forEach(type => records(type).forEach(r => {
      if (!r || isSecret(r) || r.id == null) return;
      if (type === 'player' && r.role === 'dm') return;
      const e = entry(type, r);
      if (type === 'map') {
        const pins = asNobody(() => (r.pins || []).filter(p => p && p.secret !== true
          && (typeof Utils.canViewMapPin !== 'function' || Utils.canViewMapPin(r, p))));
        const labels = [...new Set(pins.map(p => short(p.label, 60)).filter(l => l && l !== SOMEONE))];
        if (labels.length) e.Markers = labels.slice(0, 40).join(', ');
      }
      out.push(e);
    }));
    const charts = new Map(records('map').map(m => [String(m.id), m]));
    (state.territories || []).forEach(t => {
      const chart = charts.get(String(t.chartId));
      if (!t || isSecret(t) || (chart && isSecret(chart))) return;
      const e = { type: 'territory', id: String(t.id), name: short(t.name || 'Territory', 120) };
      Object.assign(e, facts({ status: t.status, ruler: refName(t.ruler), controller: refName(t.controller) }));
      if (chart) e.Chart = short(chart.name, 80);
      const notes = short(t.notes);
      if (notes) e.notes = notes;
      out.push(e);
    });
    return out;
  }
  // A border's ruler/controller is a ref like "npc:id" or a name.
  function refName(ref) {
    const s = str(ref);
    if (!s) return '';
    const m = s.match(/^([a-zA-Z]+):(.+)$/);
    if (m && typeof CodexEntries !== 'undefined' && CodexEntries.types[m[1]]) return linkName(m[1], encodeURIComponent(m[2]));
    return s;
  }

  // --- one question ---------------------------------------------------------------------
  // Words that say nothing about which entry is meant.
  const STOP = new Set(('a an and are as at be by can could did do does for from had has have he her his how i if in into is it its '
    + 'me my of on or our she so tell than that the their them then there these they this to us was we were what when where which '
    + 'who whom whose why will with would you your about any anyone everything every all know knows').split(' '));
  function search(view, question, skip) {
    if (typeof MiniSearch === 'undefined' || !str(question)) return [];
    const ms = new MiniSearch({ fields: ['name', 'aliases', 'facts', 'notes'], idField: 'key',
      searchOptions: { prefix: t => t.length >= 3, fuzzy: t => t.length >= 5 ? 0.2 : false, boost: { name: 6, aliases: 4, facts: 2, notes: 1 }, combineWith: 'OR' } });
    const docs = view.filter(e => !skip.has(`${e.type}:${e.id}`)).map(e => ({
      key: `${e.type}:${e.id}`, name: e.name, aliases: (e.aliases || []).join(' '),
      facts: Object.entries(e).filter(([k]) => /^[A-Z]/.test(k)).map(([, v]) => v).join(' '), notes: e.notes || '' }));
    ms.addAll(docs);
    const byKey = new Map(view.map(e => [`${e.type}:${e.id}`, e]));
    const words = scrub(question).toLowerCase().split(/[^\p{L}\p{N}']+/u).filter(w => w.length >= 2 && !STOP.has(w));
    if (!words.length) return [];
    return ms.search(words.join(' ')).map(hit => byKey.get(hit.id)).filter(Boolean);
  }
  // v47.8: words that ask for a state rather than a name ("who has died", "what did we
  // fail"). Each maps to field values; every entry whose Status, Outcome or Attitude holds
  // one of them is sent, before the word search.
  const STATES = [
    [/^(die[ds]?|dead|death|deaths|killed|kill(ed)?|deceased|fallen|drowned)$/, ['Dead']],
    [/^(fail(ed|s|ure|ures)?)$/, ['Failed']],
    [/^(missing|vanish(ed)?|disappear(ed)?|gone)$/, ['Missing']],
    [/^(open|ongoing|current|active|unfinished|outstanding)$/, ['Active', 'Lead']],
    [/^(done|finish(ed)?|complete[ds]?|solved)$/, ['Completed']],
    [/^(leads?|rumou?rs?)$/, ['Lead', 'Rumour']],
    [/^(retired)$/, ['Retired']],
    [/^(sink|sinks|sank|sunk|sunken)$/, ['Sunk']],
    [/^(capture[ds]?)$/, ['Captured']],
    [/^(enem(y|ies)|hostile|hates?)$/, ['Hostile', 'Enemy']],
    [/^(friends?|friendly|allies|ally|helpful)$/, ['Friendly', 'Helpful']],
    [/^(romantic(ally)?|romances?|dating|lovers?|loves?)$/, ['Romantic']]
  ];
  // "Romantic, with Wren" is Romantic; a past character's Status is their Outcome.
  const stateOf = (e, k) => str(e[k] || (k === 'Status' ? e.Outcome : '')).split(',')[0];
  const sameName = (a, b) => str(a).toLowerCase() === str(b).toLowerCase() && !!str(a);
  const wordsOf = question => scrub(question).toLowerCase().split(/[^\p{L}\p{N}']+/u);
  function wanted(question) {
    const want = new Set();
    wordsOf(question).forEach(w => STATES.forEach(([re, vals]) => { if (re.test(w)) vals.forEach(v => want.add(v)); }));
    return want;
  }
  // `aboutOne`: a person is named, so "who hates the doctor" is about their ties. An Attitude is
  // about the party and would name everyone hostile to it.
  const PERSON = ['npc', 'pc', 'player'];
  function byState(view, question, skip, aboutOne = false) {
    const words = wordsOf(question);
    const want = wanted(question);
    if (!want.size) return [];
    const asksQuests = words.some(w => /^(quests?|jobs?|tasks?|missions?)$/.test(w));
    const asksShips = words.some(w => /^(ships?|vessels?|boats?)$/.test(w));
    const asksPeople = !asksShips && words.some(w => /^(who|whom|people|person|anyone|npcs?|characters?)$/.test(w));
    return view.filter(e => !skip.has(`${e.type}:${e.id}`)
      && (!asksQuests || e.type === 'quest') && (!asksShips || asksQuests || e.type === 'ship') && (!asksPeople || PERSON.includes(e.type))
      && ['Status', ...(aboutOne ? [] : ['Attitude'])].some(k => want.has(stateOf(e, k))));
  }
  // v48.11: twenty entries can't hold the 46 dead of a long campaign, and an answer that names
  // twenty reads as all of them. A state, or the people at a place asked about, that more than
  // LIST_FROM share is sent once more as one line of names.
  const LIST_FROM = 8;
  const KINDS = [['people', 'person', PERSON], ['quests', 'quest', ['quest']], ['ships', 'ship', ['ship']]];
  function lists(view, question, linkedRows) {
    const out = [];
    if (linkedRows.some(e => PERSON.includes(e.type))) return out;
    const spots = linkedRows.filter(e => e.type === 'location' || e.type === 'ship');
    const add = (id, name, rows, say = e => e.name) => {
      if (rows.length > LIST_FROM && out.length < 3) out.push({ type: 'list', id, name, 'How many': String(rows.length), names: rows.slice(0, 90).map(say).join('; ') });
    };
    if (!wordsOf(question).some(w => /^(quests?|ships?|vessels?|boats?|items?)$/.test(w))) spots.forEach(at => add(`people-at-${at.id}`, `Every person whose Location is ${at.name}`,
      view.filter(e => sameName(e.Location, at.name) && PERSON.includes(e.type)),
      e => (['Dead', 'Missing', 'Retired'].includes(stateOf(e, 'Status')) ? `${e.name} (${stateOf(e, 'Status').toLowerCase()})` : e.name)));
    const want = wanted(question);
    const states = byState(view, question, new Set()).filter(e => !spots.length || spots.some(at => sameName(e.Location, at.name)));
    KINDS.forEach(([id, one, types]) => ['Status', 'Attitude'].forEach(k => {
      const rows = states.filter(e => types.includes(e.type) && want.has(stateOf(e, k)));
      add(`${id}-${k.toLowerCase()}`, `Every ${one} whose ${k} is ${[...want].filter(v => rows.some(e => stateOf(e, k) === v)).join(' or ')}${spots.length ? `, at ${spots.map(at => at.name).join(' or ')}` : ''}`, rows,
        e => { const who = str(e[k]).split(', ').slice(1).join(', '); return who ? `${e.name} (${who})` : e.name; });
    }));
    return out;
  }
  // v48.10: drop entries from the end until the lot fits: never a linked one, nor today. Then
  // shorten notes.
  // The bridge writes the JSON with a space after each comma and colon; count those too.
  const size = v => { const s = JSON.stringify(v); return s.length + (s.match(/":|,"|,\{/g) || []).length; };
  function fit(entries, room) {
    const list = entries.slice();
    while (size(list) > room) {
      let i = list.length - 1;
      while (i >= 0 && (list[i].why === 'linked' || list[i].type === 'today' || list[i].type === 'list')) i--;
      if (i < 0) break;
      list.splice(i, 1);
    }
    while (size(list) > room && list.some(e => e.notes)) {
      const i = list.map(e => !!e.notes).lastIndexOf(true);
      const n = list[i].notes;
      list[i] = { ...list[i], notes: n.length > 80 ? n.slice(0, Math.floor(n.length / 2)) + '…' : '' };
      if (!list[i].notes) delete list[i].notes;
    }
    return list;
  }
  function gather(question, linked = []) {
    const view = safeView();
    const byKey = new Map(view.map(e => [`${e.type}:${e.id}`, e]));
    const chosen = [];
    const have = new Set();
    const take = (e, why) => {
      if (!e) return;
      const k = `${e.type}:${e.id}`;
      if (have.has(k) || chosen.length >= LIMIT_ENTRIES) return;
      have.add(k);
      chosen.push(why ? { ...e, why } : e);
    };
    const linkedRows = (Array.isArray(linked) ? linked : []).map(l => byKey.get(`${l?.type}:${l?.id}`)).filter(Boolean);
    linkedRows.forEach(e => take(e, 'linked'));
    // v48.10: "open quests in Saltmere": the ones at the place asked about come straight after it.
    const places = linkedRows.filter(e => e.type === 'location').map(e => e.name);
    const states = byState(view, question, have, linkedRows.some(e => PERSON.includes(e.type)));
    places.forEach(name => states.filter(e => sameName(e.Location, name)).forEach(e => take(e, `${e.Status || e.Attitude}, at ${name}`)));
    linkedRows.forEach(e => connections(e.type, e.id).forEach(c => { const x = byKey.get(`${c.type}:${c.id}`); if (x) take(x, `connected to ${e.name}`); }));
    linkedRows.filter(e => e.type === 'player').forEach(e => view
      .filter(x => x.type === 'playerItem' && records('playerItem').some(r => String(r.id) === x.id && String(r.owner) === e.id))
      .forEach(x => take(x, `carried by ${e.name}`)));
    states.forEach(e => take(e, 'matches the question'));
    search(view, question, have).forEach(e => take(e));
    const now = today();
    let entries = chosen.map(e => {
      const conns = connections(e.type, e.id, e.why === 'linked' ? 40 : 12).filter(c => !(c.tie && e.Ties)).map(c => c.how ? `${c.name} (${c.how.toLowerCase()})` : c.name);
      return conns.length ? { ...e, connections: conns } : e;
    });
    entries = fit(entries, LIMIT_BYTES);
    const extra = [...lists(view, question, linkedRows), ...(now ? [now] : [])];   // last, so linked stay first
    entries = [...entries.slice(0, LIMIT_ENTRIES - extra.length), ...extra];
    return { question: scrub(question).slice(0, 1000), entries };
  }

  return { safeView, gather, fit, size, scrub, LIMIT_ENTRIES, LIMIT_BYTES, OLD_ROOM, _asNobody: asNobody };
})();
