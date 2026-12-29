/* web-v47.1: the Ask box's safe view (AI-ASSISTANT.md phase 3; no visible change).

   What the model may read, for everyone, the DM included: the campaign as a player who
   knows no secrets would see it. Built here, proved by tools/v4701-check.py, before any
   question is asked (v47.2).

   AskContext.safeView()          every entry the model may read, as plain objects
   AskContext.gather(q, linked)   the ~20 entries for one question, linked chips first
   AskContext.parts()             who holds which part, by key (141 names them itself)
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
   6. Who holds which part (v48.13) is read as that same player, and checked again by (1).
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
  // v48.14: the names scrub() would take out, as they were typed. For this device only (a place
  // that isn't there and a secret one have to end up the same); never sent.
  const hiddenIn = text => { const re = secretRe(); return re ? [...str(text).matchAll(re)].map(m => m[2]) : []; };
  const short = (text, n = LIMIT_NOTES) => {
    const s = scrub(text).replace(/\s+/g, ' ').trim();
    return s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s;
  };

  // --- who holds which part ------------------------------------------------------------
  // v48.13: a ship's captain, crew and passengers, an organisation's leader and members, a god's
  // followers, a quest's people, each under its own word. They went as bare names among the
  // connections, so "who sails on the Patient Gull?" left out the passenger (Alex's log,
  // 2026-12-28). Read once a question, as a player told nothing; the owner's key → its people.
  const PARTS = {
    ship: { crew: 'Crew', passenger: 'Passengers' },
    org: { leader: 'Leader', member: 'Members', playerMember: 'Members', ship: 'Ships' },
    quest: { participant: 'Taking part', opponent: 'Against it', contact: 'Contacts' }
  };
  const PART_LABELS = ['Captain', 'Commodore', 'Crew', 'Passengers', 'Aboard', 'Leader', 'Members', 'Ships', 'Followers', 'Taking part', 'Against it', 'Contacts'];
  let parts = new Map();
  const partsOf = e => parts.get(`${e.type}:${e.id}`) || [];
  function readParts() {
    const out = new Map();
    const add = (owner, label, type, id) => {
      const r = CodexEntries.get(type, id);
      if (!r || isSecret(r) || (type === 'player' && r.role === 'dm')) return;
      const name = short(nameOf(type, r), 80), key = `${type}:${r.id}`;
      if (!name || name === SOMEONE) return;
      if (!out.has(owner)) out.set(owner, []);
      const rows = out.get(owner);
      // The captain is crew too, and lives aboard; once is enough.
      if (rows.some(x => x.key === key && (x.label === label || !['Captain', 'Commodore', 'Leader'].includes(label)))) return;
      const state = str(type === 'pc' ? r.outcome || 'Dead' : r.status).toLowerCase();
      rows.push({ key, label, name, state: type !== 'ship' && ['dead', 'missing', 'retired'].includes(state) ? state : '' });
    };
    if (typeof CodexEntries === 'undefined') return out;
    asNobody(() => {
      records('ship').forEach(r => ['captain', 'commodore'].forEach(role => {
        const o = Components.shipOfficerRef?.(r, role);
        if (o?.id && !o.hidden) add(`ship:${r.id}`, role === 'captain' ? 'Captain' : 'Commodore', o.type, o.id);
      }));
      const facts = typeof CodexRelations !== 'undefined' ? CodexRelations.facts() : [];
      Object.entries(PARTS).forEach(([type, roles]) => Object.keys(roles).forEach(role => facts
        .filter(f => f.source.type === type && f.role === role).forEach(f => add(`${type}:${f.source.id}`, roles[role], f.target.type, f.target.id))));
      const ships = new Map(records('ship').map(r => [Utils.locationKey(r.name), r]));
      records('npc').forEach(n => { const at = str(n.location) && ships.get(Utils.locationKey(n.location)); if (at) add(`ship:${at.id}`, 'Aboard', 'npc', n.id); });
      records('god').forEach(g => [['npc', g.followerNpcIds], ['player', g.followerPlayerIds]]
        .forEach(([type, ids]) => (ids || []).forEach(id => add(`god:${g.id}`, 'Followers', type, id))));
    });
    return out;
  }
  const partFacts = (e, most) => Object.fromEntries(PART_LABELS.map(label => {
    const rows = partsOf(e).filter(x => x.label === label);
    const names = rows.slice(0, most).map(x => x.name + (x.state ? ` (${x.state})` : ''));
    return [label, names.join(', ') + (rows.length > most ? `, and ${rows.length - most} more` : '')];
  }).filter(([, v]) => v));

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
  // v48.13: how each is connected, in a word or two. Only these: a reason nobody listed is left
  // off, so nothing new is said by accident. (Until now this read the wrong field and said none.)
  const HOW = {
    'Leads this organisation': 'leads it', 'Member of this organisation': 'member', 'Ship linked to this organisation': 'belongs to it',
    'Follows this god': 'follows', 'Captains this vessel': 'captain', 'Commands this vessel': 'commodore', 'Crew of': 'crew', 'Passenger on': 'passenger',
    'Gave this quest': 'gave it', 'Participates in': 'taking part', 'Opposes quest': 'against it', 'Contact for': 'contact',
    'Linked to this quest': 'linked', 'Quest uses this handout': 'linked', 'Organisation seat': 'based here', 'Shared surname': 'same surname',
    'Located here': 'here', 'Quest at this place': 'quest here', 'Based here': 'based here', 'Named in this record': 'in the notes'
  };
  // Already said by a field of the entry's own: Location, Home port, Given by.
  const SAID = { quest: ['Quest takes place here', 'Gave this quest', 'Named in the quest giver field'], ship: ['Home port'], org: ['Organisation seat'] };
  const howOf = reason => HOW[reason] || (/^Mentions .* in notes$/.test(reason) ? 'mentions this' : '');
  // What an entry's connections are written as. Who else lives in a quest's town is not a
  // connection of the quest; a place keeps the people and quests that are there.
  function written(e) {
    const held = new Set(partsOf(e).map(x => x.key));
    // Someone its notes name is in the notes, which go too; and who else mentions it matters only
    // for an entry the question is about. They cost more room than they told.
    const whole = e.notes && !e.notes.endsWith('…');
    const spare = c => (c.reason === 'Named in this record' ? whole : /^Mentions /.test(c.reason) && e.why !== 'linked');
    return connections(e.type, e.id, e.why === 'linked' ? 40 : 12)
      .filter(c => !(c.tie && e.Ties) && !(c.near && e.type !== 'location') && !held.has(`${c.type}:${c.id}`) && !(SAID[e.type] || []).includes(c.reason) && !spare(c))
      .map(c => (howOf(c.reason) ? `${c.name} (${howOf(c.reason)})` : c.name));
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
      out.push({ type: item.type, id: item.id == null ? '' : String(item.id), name, reason: str(item.reason), tie: TIE_KEYS.has(c.key), near: c.group === 'story', maybe: c.group === 'suggestion' });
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
      const held = records('playerItem').filter(x => x && !isSecret(x) && holds(x.owner, r.id)).map(x => short(nameOf('playerItem', x), 60));
      if (held.length) e.Carries = held.join(', ');
    }
    Object.assign(e, partFacts(e, 200));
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
  // v48.12: an item's owner is a roster id in one campaign and a player's name in another.
  const holder = owner => (str(owner) && typeof Utils.rosterForRomanticWith === 'function' ? Utils.rosterForRomanticWith(owner) : null)
    || records('player').find(x => String(x.id) === String(owner) && x.role !== 'dm') || null;
  const holds = (owner, id) => String(holder(owner)?.id ?? '') === String(id);
  function holderName(owner) {
    const p = holder(owner);
    if (!p) return str(owner).toLowerCase() === 'party' ? 'the party' : str(owner);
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

  // v48.13: who "us" is, and who "me" is, when the question says so. Without it "which of us does
  // Brin know?" was answered with half the town.
  const partyRows = () => records('player').filter(r => r && r.role !== 'dm' && !isSecret(r));
  const ASIDE = /\b(?:tell|give|show|remind|let)\s+(?:me|us)\b/gi;   // "tell me about" is not about me
  const saysUs = q => /\b(?:us|we|our|ours|ourselves|the party)\b/i.test(q.replace(ASIDE, ' '));
  const saysMe = q => /\b(?:i|me|my|mine|myself)\b/i.test(q.replace(ASIDE, ' '));
  const asking = () => { const r = App.currentRosterEntry?.(); return r && r.role !== 'dm' && !isSecret(r) && partyRows().some(x => String(x.id) === String(r.id)) ? r : null; };
  function whoIs(question) {
    const out = {}, mine = saysMe(question) && asking();
    // Only in a question: on "Mira trusts us now" three names would ask for three ties, where one
    // attitude is meant.
    if (saysUs(question) && (/\?\s*$/.test(question) || /^\W*(?:who|whom|whose|which|what|when|where|why|how|do|does|did|is|are|was|were|has|have|had|can|could|will|would|should|tell|list|name)\b/i.test(question))) out['We, us, the party'] = partyRows().map(r => short(nameOf('player', r), 80)).filter(n => n && n !== SOMEONE).join(', ');
    if (mine) out['I, me, my'] = short(nameOf('player', mine), 80);
    return Object.fromEntries(Object.entries(out).filter(([, v]) => v));
  }

  // v48.17: "What happens next session?" went with nothing but today's date, and the model made a
  // session up (Alex's log, 2026-12-29). What is written down: the next game, and what's coming.
  const AHEAD = /\b(?:next|upcoming|coming up|happens? soon|when (?:do|are|will) we (?:next )?(?:play|meet|playing|meeting))\b/i;
  function ahead(question, view) {
    if (!AHEAD.test(question)) return {};
    const next = typeof TableScreens !== 'undefined' && TableScreens.upcoming()[0], day = Number(state.campaign.currentDay);
    const soon = view.filter(e => e.type === 'event' && !e.Done && Number(e['Campaign day']) >= day).sort((a, b) => a['Campaign day'] - b['Campaign day']).slice(0, 4);
    return {
      'Next session': next ? `${TableScreens.longDate(next.iso)}, ${TableScreens.time(next.iso)}. What happens in it is not known` : 'no date set. What happens in it is not known',
      'Coming up': soon.map(e => `${e.name} (campaign day ${e['Campaign day']})`).join(', ') || 'nothing in the calendar'
    };
  }

  // --- the whole view -------------------------------------------------------------------
  function safeView() {
    const out = [];
    parts = readParts();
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
  const WORD = { quests: /^(quests?|jobs?|tasks?|missions?)$/, ships: /^(ships?|vessels?|boats?)$/, people: /^(who|whom|people|person|anyone|npcs?|characters?)$/ };
  // "Who killed the kraken?" asks who did it, not who is dead. "Still to finish" is still open.
  const DOING = /\bwho(?:\s+(?:has|had|have|could|would|might|can|will))?\s+(?:kill|sank\b|sunk\b|sink|captur)/;
  const NOT = /\b(?:not|never|yet to)\b|n['’]t\b/;
  const TO_DO = /\b(?:to|should we|can we|must we)\s+(?:finish|complete|solve)\b/;
  function wanted(question) {
    const q = scrub(question).toLowerCase();
    const want = new Set();
    wordsOf(question).forEach(w => STATES.forEach(([re, vals]) => { if (re.test(w)) vals.forEach(v => want.add(v)); }));
    if (DOING.test(q)) ['Dead', 'Sunk', 'Captured'].forEach(v => want.delete(v));
    if (want.has('Completed') && (NOT.test(q) || TO_DO.test(q))) { want.delete('Completed'); want.add('Active'); want.add('Lead'); }
    return want;
  }
  // `aboutOne`: a person is named, so "who hates the doctor" is about their ties. An Attitude is
  // about the party and would name everyone hostile to it.
  const PERSON = ['npc', 'pc', 'player'];
  const QUEST_STATES = ['Active', 'Lead', 'Rumour', 'Completed', 'Failed'];
  function byState(view, question, skip, aboutOne = false) {
    const words = wordsOf(question);
    const want = wanted(question);
    if (!want.size) return [];
    const asks = k => words.some(w => WORD[k].test(w));
    const asksQuests = asks('quests'), asksShips = asks('ships'), asksPeople = !asksShips && asks('people');
    return view.filter(e => !skip.has(`${e.type}:${e.id}`)
      && (!asksQuests || e.type === 'quest') && (!asksShips || asksQuests || e.type === 'ship') && (!asksPeople || PERSON.includes(e.type))
      && ['Status', ...(aboutOne ? [] : ['Attitude'])].some(k => want.has(stateOf(e, k))
        && (e.type === 'quest' || asksShips || !QUEST_STATES.includes(stateOf(e, k)))));   // "still open" is a quest, not a ship
  }
  // v48.11: twenty entries can't hold the 46 dead of a long campaign, and an answer that names
  // twenty reads as all of them. v48.12: nor can the model be trusted to pick two quests out of
  // eight that are "open" and "in Saltmere" (Alex's log, 2026-12-28), so whatever the question asks
  // for by state or place is worked out here, however few, and sent as one line of names.
  // `only`: the kinds whose other entries would only mislead, so they stay out.
  const LIST_FROM = 8;
  const KINDS = [
    ['people', 'person', PERSON, { Status: ['Dead', 'Missing', 'Retired'], Attitude: ['Hostile', 'Enemy', 'Friendly', 'Helpful', 'Romantic'] }],
    ['quests', 'quest', ['quest'], { Status: QUEST_STATES }],
    ['ships', 'ship', ['ship'], { Status: ['Sunk', 'Captured', 'Missing', 'Retired', 'Active'] }]
  ];
  const BEING_THERE = /\b(?:who(?:['’]?s|\s+(?:is|are|was|were|lives?|lived|works?|else|do we know|did we meet|have we met|can we (?:find|meet)))*(?:\s+(?:still|all|else|currently))*|everyone|everybody|anyone|people|npcs|characters|crew|passengers)\s+(?:in|at|on|aboard|of|from)\b/;
  // v48.13: "who sails on her", "the crew of", "who is in the Watch"; not "who leads" or "who
  // captains", which is one person and a field of the entry.
  const GROUP = { ship: 'is aboard', org: 'is in', god: 'follows' };
  const PART_SAY = { Captain: 'captain', Commodore: 'commodore', Crew: 'crew', Passengers: 'passenger', Leader: 'leader' };
  const IN_IT = [BEING_THERE, /\bwho(?:\s+(?:else|all|still))*\s+(?:sails?|serves?|works?|crews?|belongs?|travels?|joined|follows?|worships?|prays?)\b/, /\b(?:crew|members?|followers|worshippers|passengers)\b/];
  const ONE_PART = /\b(?:captain\w*|command\w*|commodore|lead(?:s|er|ing)?|led|heads?|boss|runs?|owns?|in charge)\b/i;
  const note = e => { const v = stateOf(e, 'Status'); return ['Dead', 'Missing', 'Retired'].includes(v) ? ` (${v.toLowerCase()})` : ''; };
  // A state word inside a name asked about is part of the name: "the drowned bell".
  const nameless = (question, linkedRows) => linkedRows.reduce((q, e) => q.replace(new RegExp(escRe(e.name.replace(/^the\s+/i, '')), 'gi'), ' '), scrub(question));
  function lists(view, asked, linkedRows) {
    const out = [], only = new Set(), listed = new Set();
    const done = () => ({ out, drop: e => only.has(e.type) && !listed.has(`${e.type}:${e.id}`) });
    // With a person named it is about them, and with one quest named, about that one ("the drowned
    // bell quest is finished" is news, not a question about finished quests).
    if (linkedRows.some(e => PERSON.includes(e.type) || (e.type === 'quest' && !/\bquests\b/i.test(asked)))) return done();
    const words = wordsOf(asked);
    const asks = { quests: words.some(w => WORD.quests.test(w)), ships: words.some(w => WORD.ships.test(w)) };
    asks.people = !asks.ships && !asks.quests && words.some(w => WORD.people.test(w));
    const any = asks.quests || asks.ships || asks.people;
    const spots = linkedRows.filter(e => e.type === 'location' || e.type === 'ship');
    const here = e => spots.some(at => sameName(e.Location, at.name) || sameName(e['Home port'], at.name));
    const where = spots.map(at => at.name).join(' or ');
    // v48.13: and the people of a ship, an organisation or a god.
    const groups = linkedRows.filter(e => GROUP[e.type]);
    const within = e => groups.some(g => partsOf(g).some(x => x.key === `${e.type}:${e.id}`));
    const among = [...(spots.some(at => at.type === 'location') ? [`whose Location is ${spots.filter(at => at.type === 'location').map(at => at.name).join(' or ')}`] : []),
      ...groups.map(g => `who ${GROUP[g.type]} ${g.name}`)].join(' or ');
    const add = (id, name, rows, say) => {
      if (out.length >= 3) return;
      rows.forEach(e => listed.add(`${e.type}:${e.id}`));
      out.push({ type: 'list', id, name, 'How many': String(rows.length), names: rows.slice(0, 90).map(say).join('; ') || 'none' });
    };
    const want = wanted(asked);
    const not = NOT.test(asked.toLowerCase()) && !want.has('Active');
    if (!not) KINDS.forEach(([id, one, types, fields]) => Object.entries(fields).forEach(([k, all]) => {
      const vals = all.filter(v => want.has(v));
      if (!vals.length || (any && !asks[id]) || (!any && id === 'ships' && vals.includes('Active'))) return;
      const people = id === 'people';
      const placed = id !== 'ships' && (spots.length || (people && groups.length));   // a ship's home port isn't where it sank
      const rows = view.filter(e => types.includes(e.type) && vals.includes(stateOf(e, k)) && (!placed || here(e) || (people && within(e))));
      if (!rows.length && !asks[id]) return;
      add(`${id}-${k.toLowerCase()}`, `Every ${one} whose ${k} is ${vals.filter(v => !rows.length || rows.some(e => stateOf(e, k) === v)).join(' or ')}${placed ? ` and ${people ? among : `whose Location is ${where}`}` : ''}`, rows,
        e => { const who = str(e[k]).split(', ').slice(1).join(', '); return who ? `${e.name} (${who})` : e.name; });
      if (asks[id] && id !== 'people') types.forEach(t => only.add(t));
    }));
    if (groups.length && !want.size && !asks.quests && IN_IT.some(re => re.test(asked.toLowerCase().replace(/\s+/g, ' '))) && !ONE_PART.test(asked)) {
      groups.forEach(g => {
        const rows = partsOf(g).filter(x => x.label !== 'Ships');
        if (rows.length) add(`people-of-${g.id}`, `Everyone who ${GROUP[g.type]} ${g.name}`, rows.map(x => ({ type: x.key.split(':')[0], id: x.key.slice(x.key.indexOf(':') + 1), x })),
          e => { const how = [PART_SAY[e.x.label], e.x.state].filter(Boolean).join(', '); return e.x.name + (how ? ` (${how})` : ''); });
      });
    }
    if (spots.length && !want.size) {
      const people = view.filter(e => PERSON.includes(e.type) && here(e));
      if (!out.length && !asks.quests && !asks.ships && people.length && (BEING_THERE.test(asked.toLowerCase().replace(/\s+/g, ' ')) || (!asks.people && people.length > LIST_FROM))) {
        add('people-here', `Every person whose Location is ${where}`, people, e => e.name + note(e));
      }
      KINDS.slice(1).forEach(([id, one, types]) => {
        const rows = asks[id] ? view.filter(e => types.includes(e.type) && here(e)) : [];
        if (rows.length) add(`${id}-here`, `Every ${one} whose ${id === 'ships' ? 'Home port' : 'Location'} is ${where}`, rows, e => (e.Status ? `${e.name} (${e.Status.toLowerCase()})` : e.name));
      });
    }
    return done();
  }
  // v48.12: two people are named and nothing here says what they are to each other. Said outright,
  // or the model turns "it doesn't say" into "they are not related". Only for a question: "Sorrel
  // and Kit are friends now" is news, and should get a suggestion.
  const ASKING = /\?|^\s*(?:is|are|was|were|do|does|did|has|have|how|what|who|why|tell)\b/i;
  function between(linkedRows, question) {
    const two = linkedRows.filter(e => PERSON.includes(e.type));
    if (two.length !== 2 || !ASKING.test(question)) return [];
    const says = (x, y) => (x.Ties || []).some(t => t.includes(y.name)) || connections(x.type, x.id, 40).some(c => !c.maybe && c.type === y.type && String(c.id) === y.id)
      || y.name.split(' ').some(w => w.length > 2 && !/^(?:the|old|captain)$/i.test(w) && new RegExp(`(^|[^\\p{L}])${escRe(w)}(?![\\p{L}])`, 'u').test(str(x.notes)));
    const [a, b] = two;
    return says(a, b) || says(b, a) ? [] : [{ type: 'list', id: 'between', name: `Ties between ${a.name} and ${b.name}`, names: 'none recorded, so the Codex does not say' }];
  }
  // "Which of us does Brin know?": the ones with a tie to the person named. Only for knowing them;
  // which of us somebody hates is in the ties themselves.
  const OF_US = /\b(?:of|among|amongst|in)\s+(?:us|the party)\b/i, KNOWING = /\b(?:knows?|knew|known|met|ties?|tied|connect\w*|relat\w*|close)\b/i;
  function ofUs(linkedRows, asked) {
    const one = linkedRows.filter(e => e.type === 'npc' || e.type === 'pc');
    if (one.length !== 1 || !OF_US.test(asked) || !KNOWING.test(asked)) return [];
    const names = partyRows().map(r => short(nameOf('player', r), 80)).filter(n => n && n !== SOMEONE && (one[0].Ties || []).some(t => t.includes(n)));
    return [{ type: 'list', id: 'people-of-us', name: `Everyone in the party with a tie to ${one[0].name}`, 'How many': String(names.length), names: names.join('; ') || 'none recorded' }];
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
    const linkedRows = (Array.isArray(linked) ? linked : []).map(l => byKey.get(`${l?.type}:${l?.id}`)).filter(Boolean);
    const asked = nameless(question, linkedRows);
    const made = lists(view, asked, linkedRows);
    const take = (e, why) => {
      if (!e || (why !== 'linked' && made.drop(e))) return;
      const k = `${e.type}:${e.id}`;
      if (have.has(k) || chosen.length >= LIMIT_ENTRIES) return;
      have.add(k);
      chosen.push(why ? { ...e, why } : e);
    };
    linkedRows.forEach(e => take(e, 'linked'));
    // v48.10: "open quests in Saltmere": the ones at the place asked about come straight after it.
    const places = linkedRows.filter(e => e.type === 'location').map(e => e.name);
    const states = byState(view, asked, have, linkedRows.some(e => PERSON.includes(e.type)));
    places.forEach(name => states.filter(e => sameName(e.Location, name)).forEach(e => take(e, `${e.Status || e.Attitude}, at ${name}`)));
    linkedRows.forEach(e => connections(e.type, e.id).forEach(c => { const x = byKey.get(`${c.type}:${c.id}`); if (x) take(x, `connected to ${e.name}`); }));
    linkedRows.filter(e => e.type === 'player').forEach(e => view
      .filter(x => x.type === 'playerItem' && records('playerItem').some(r => String(r.id) === x.id && holds(r.owner, e.id)))
      .forEach(x => take(x, `carried by ${e.name}`)));
    states.forEach(e => take(e, 'matches the question'));
    search(view, question, have).forEach(e => take(e));
    const mine = saysMe(question) && asking();
    if (mine) take(byKey.get(`player:${mine.id}`), 'the person asking');
    const now = today();
    if (now) Object.assign(now, whoIs(question), ahead(question, view), typeof AskTreasure !== 'undefined' ? AskTreasure.facts(question) : {});
    let entries = chosen.map(e => {
      const conns = written(e);
      return { ...e, ...(partsOf(e).length ? partFacts(e, e.why === 'linked' ? 60 : 12) : {}), ...(conns.length ? { connections: conns } : {}) };
    });
    entries = fit(entries, LIMIT_BYTES);
    const extra = [...made.out, ...between(mine ? [...linkedRows.filter(e => e.id !== String(mine.id)), byKey.get(`player:${mine.id}`)].filter(Boolean) : linkedRows, question), ...ofUs(linkedRows, asked), ...(now ? [now] : [])];   // last, so linked stay first
    entries = [...entries.slice(0, LIMIT_ENTRIES - extra.length), ...extra];
    return { question: scrub(question).slice(0, 1000), entries };
  }

  return { parts: readParts, safeView, gather, fit, size, scrub, hiddenIn, LIMIT_ENTRIES, LIMIT_BYTES, OLD_ROOM, _asNobody: asNobody };
})();
