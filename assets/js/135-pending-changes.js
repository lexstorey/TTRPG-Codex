/*
  135-pending-changes.js — v47.4, the DM's queue of requested changes; since v48.0 the checks and
  saves behind the Ask box's "Make the change"

  v48.0, Alex: "Don't need to send to dm. Whole point of this app is that the players and the DM
  can edit entries." The Ask box calls prepare() (is this change allowed and real?) and direct()
  (make it now, as the person asking, one Undo). Nothing new joins the queue; add() and the page
  below stay so that a request made before v48.0 can still be decided. The rest is as it was:
  (design/structure/AI-ASSISTANT.md phase 5; BUILD-PLAN A3; the "Pending changes" board
  on the Codex+ Ask box canvas).

  state.pendingChanges is an id array, merged by id like any other:
    { id, by, byName, at, request, status: pending · approved · declined,
      decidedBy, decidedAt, reason,
      changes: [{ type, id, field, before, after, mode }] }   mode 'append' for notes.
  v47.6 adds two modes (AI-ASSISTANT phase 7):
    relate  { field: 'relation:<role>', target: {type, id} } — approval calls
            CodexRelations.change(source, role, target, 'add'), the Manage relationships
            editor's own path; a god's followers (not in CodexRelations) are added as the
            god editor stores them (followerNpcIds / followerPlayerIds).
    create  { type: quest | npc, id: 'new', fields } — approval opens that type's own
            editor filled in; the DM's Save is the type's own save, and the request is
            marked approved inside that same commit (one Undo).
  A relate or create change is always alone in its request.

  Nothing here asks the model. PendingChanges.add() was the one way in (v47.5 to v47.8); only the DM (or dev mode) approves, edits then approves, or turns down.
  Approval writes through Actions.commit, so it has Undo and a line in What changed.
  If the field moved since the request, approval shows what it is now and asks again.
  A secret entry is never queued and never changed from here.
  Pending requests go after 30 days; decided ones a week after the decision.
*/
(() => {
  'use strict';
  if (typeof Actions === 'undefined' || typeof CodexEntries === 'undefined') return;
  const esc = s => Utils.esc(s == null ? '' : String(s));
  const str = v => (v == null ? '' : String(v));
  const icon = (n, size = 18) => (Components.icon ? Components.icon(n, { size }) : '');
  const DAY = 864e5;
  const PENDING_DAYS = 30, DECIDED_DAYS = 7;

  // What may be asked for, per type. Notes are added to the end, never replaced.
  const LISTS = {
    attitude: ['Friendly', 'Helpful', 'Indifferent', 'Suspicious', 'Hostile', 'Enemy', 'Romantic', 'Unknown'],
    npcStatus: ['Alive', 'Dead', 'Missing', 'Unknown'],
    questStatus: ['Active', 'Completed', 'Failed', 'Lead', 'Rumour', 'Hidden', 'On Hold']
  };
  const FIELDS = {
    npc: { attitude: ['Attitude', 'attitude'], status: ['Status', 'npcStatus'], job: ['Role'], location: ['Location', 'place'], notes: ['Notes', 'append'] },
    quest: { status: ['Status', 'questStatus'], location: ['Location', 'place'], notes: ['Notes', 'append'] },
    location: { notes: ['Notes', 'append'] },
    ship: { notes: ['Notes', 'append'] },
    org: { notes: ['Notes', 'append'] },
    god: { favour: ['Favour', 'favour'], notes: ['Notes', 'append'] }
  };
  const listFor = kind => kind === 'favour' ? (App.godFavours || []).map(f => (Array.isArray(f) ? f[0] : typeof f === 'string' ? f : f.label || f.id)) : LISTS[kind];
  const spec = (type, field) => FIELDS[type] && FIELDS[type][field] ? { label: FIELDS[type][field][0], kind: FIELDS[type][field][1] || 'text' } : null;

  const all = () => (Array.isArray(state.pendingChanges) ? state.pendingChanges : []);
  const ms = iso => { const t = Date.parse(iso || ''); return Number.isFinite(t) ? t : 0; };
  const alive = (p, now = Date.now()) => p && (p.status === 'pending'
    ? now - ms(p.at) < PENDING_DAYS * DAY
    : now - ms(p.decidedAt || p.at) < DECIDED_DAYS * DAY);
  const waiting = () => all().filter(p => p.status === 'pending' && alive(p)).sort((a, b) => ms(a.at) - ms(b.at));
  const prune = () => { state.pendingChanges = all().filter(p => alive(p)); };
  const canDecide = () => !!(App.isDM && App.isDM());

  const record = (type, id) => CodexEntries.get ? CodexEntries.get(type, id) : (CodexEntries.records(type) || []).find(r => String(r.id) === String(id));
  const nameOf = (type, r) => CodexEntries.name(type, r) || str(r && (r.name || r.title)) || 'Untitled';
  const me = () => (App.currentRosterEntry && App.currentRosterEntry()) || null;
  const myName = () => (me() && me().name) || state.settings.playerName || 'Someone';
  const firstName = s => str(s).trim().split(/\s+/)[0] || 'Someone';
  const placeName = v => {
    const want = str(v).trim().toLowerCase();
    const hit = (state.locations || []).find(l => !l.secret && [l.name, ...(l.aliases || [])].some(n => str(n).trim().toLowerCase() === want));
    return hit ? hit.name : '';
  };
  // Someone aboard has the ship's name as their location.
  const shipName = v => {
    const want = str(v).trim().toLowerCase().replace(/^the /, '');
    const hit = want && (state.ships || []).find(x => !x.secret && str(x.name).trim().toLowerCase().replace(/^the /, '') === want);
    return hit ? hit.name : '';
  };
  const whereabouts = (type, v) => placeName(v) || (type === 'npc' ? shipName(v) : '');
  // v48.14, Alex: "It should also ask to create a codex entry if it doesn't know where something is."
  // Can a place of this name be added with the change that names it? { name }, { why }, or null.
  // A secret with that name reads as not there, except to somebody who can see it anyway.
  function newPlace(name) {
    const n = str(name).trim().slice(0, 80), key = n.toLowerCase();
    if (n.length < 2) return null;
    // Not a chart, a quest or a handout: those share names with places.
    const rows = ['location', 'npc', 'player', 'pc', 'ship', 'org', 'god'].flatMap(t => (CodexEntries.records(t) || []).filter(r => [nameOf(t, r), ...(r.aliases || [])].some(x => str(x).trim().toLowerCase() === key)));
    if (rows.some(r => r.secret !== true)) return null;
    if (rows.some(r => Utils.canViewSecret(r))) return { why: `${n} is a secret entry, and the Ask box leaves those alone. Make that change on the entry itself.` };
    return { name: n };
  }
  const adding = c => (c && c.adds && !placeName(c.adds) ? c.adds : '');
  function addPlace(name) {
    if (!name || placeName(name)) return '';
    state.locations = state.locations || [];
    state.locations.push({ id: Utils.uid('loc'), name, kind: '', region: '', summary: '', imageUrl: '', imagePath: '', pinned: false, pinOnly: false, gallery: [], secret: false, visible: true, secretKnownBy: [], updatedAt: new Date().toISOString(), updatedBy: myName() });
    return name;
  }

  // --- relationships, memberships, new entries (v47.6) -----------------------------------
  const R = () => (typeof CodexRelations !== 'undefined' ? CodexRelations : null);
  const RELATE_TYPES = ['npc', 'ship', 'org', 'quest', 'god'];
  const GOD_FOLLOWER = { label: 'Follower', inverse: 'Follows', targets: ['npc', 'player'] };
  function roleDef(type, role) {
    if (type === 'god') return role === 'follower' ? GOD_FOLLOWER : null;
    const rel = R();
    return RELATE_TYPES.includes(type) && rel && rel.definitions[type] ? rel.definitions[type][role] || null : null;
  }
  const roleOf = field => (/^relation:/.test(str(field)) ? str(field).slice(9) : '');
  const isDmRow = (type, r) => type === 'player' && r && r.role === 'dm';
  const keyOf = ref => `${ref.type}:${ref.id}`;
  // "npc:n3", or a bare id that only one allowed type has.
  function targetRef(value, types) {
    const v = str(value).trim();
    const m = v.match(/^([a-zA-Z]+):(.+)$/);
    if (m && types.includes(m[1])) return { type: m[1], id: m[2] };
    const hits = types.map(t => (record(t, v) ? { type: t, id: v } : null)).filter(Boolean);
    return hits.length === 1 ? hits[0] : null;
  }
  // Who holds a single-holder role now (a ship's captain, an org's leader, a quest's giver).
  function holder(type, r, role) {
    const d = roleDef(type, role);
    if (!d || !d.field || d.many) return '';
    let ref = null;
    if (d.field === 'captain' || d.field === 'commodore') ref = r[`${d.field}NpcId`] ? { type: 'npc', id: r[`${d.field}NpcId`] } : r[`${d.field}PlayerId`] ? { type: 'player', id: r[`${d.field}PlayerId`] } : null;
    else if (d.field === 'giverRef') ref = r.giverRef || null;
    else if (r[d.field]) ref = { type: d.targets[0], id: r[d.field] };
    const t = ref && record(ref.type, ref.id);
    return t ? nameOf(ref.type, t) : (d.field === 'giverRef' ? str(r.giver) : '');
  }
  function alreadyRelated(src, role, target) {
    if (src.type === 'god') {
      const g = record('god', src.id);
      const key = target.type === 'player' ? 'followerPlayerIds' : 'followerNpcIds';
      return !!g && (g[key] || []).map(String).includes(String(target.id));
    }
    const rel = R();
    try { return rel.forRef(src).some(f => f.role === role && [keyOf(f.source), keyOf(f.target)].includes(keyOf(target)) && [keyOf(f.source), keyOf(f.target)].includes(keyOf(src))); } catch (e) { return false; }
  }
  // v48.0: between two people a relationship is a tie (137): "relation:<tag>" (the entry is that to
  // the other person) or "feels:<feeling>", with an optional line of its own. A tag nobody has
  // yet comes with its group and is made with the tie, in one commit. Kept as mode 'relate', so
  // the queue reads the same on a device still on the version before.
  const T = () => (typeof Ties !== 'undefined' ? Ties : null);
  const isPerson = type => ['npc', 'player', 'pc'].includes(type);
  const feelOf = field => (/^feels:/i.test(str(field)) ? str(field).slice(6).trim() : '');
  const PEOPLE = ['npc', 'player', 'pc'];
  const sourceOf = c => ({ type: c.type, id: String(c.id) });
  function prepareTie(ch, notes) {
    const no = why => { if (notes) notes.push(why); return null; };
    const extra = ch.tie || ch;
    const ref = targetRef(ch.target ? keyOf(ch.target) : (ch.value != null ? ch.value : ch.after), PEOPLE);
    const src = record(ch.type, ch.id);
    if (!src || !ref || !record(ref.type, ref.id)) return no('a tie is between two people');
    const source = sourceOf({ type: ch.type, id: src.id }), target = sourceOf(ref);
    const feel = feelOf(ch.field), word = feel ? '' : str(extra.word || roleOf(ch.field)).trim();
    const p = T().propose({ source, target, word, feel, other: extra.other, group: extra.group, line: extra.line });
    if (!p.change) return no(p.why);
    const { tag } = p.change;
    const felt = p.change.feel || '';   // "Trusting" is Friendly here
    return { type: source.type, id: source.id, field: feel ? `feels:${felt}` : `relation:${word}`, target, before: p.before, after: nameOf(target.type, record(target.type, target.id)), mode: 'relate',
      tie: { word: tag ? tag.label : p.change.word || '', other: tag ? tag.other : '', group: tag ? (T().placeOf(tag) || [tag.group])[0] : '', feel: felt, line: p.change.line || '', say: p.say, sig: p.sig } };
  }
  const isTie = c => !!(c && c.mode === 'relate' && c.tie && T());
  // The saved request, as 137 reads it now: a tag made by someone else since is used, not made twice.
  function tieChange(c) {
    const { word, other, group, feel, line } = c.tie;
    const base = { source: sourceOf(c), target: sourceOf(c.target), feel, line };
    if (!word) return base;
    return T().resolve(word) ? { ...base, word } : { ...base, tag: T().makeTag({ label: word, other, group }) };
  }
  function tieBefore(c) {
    const t = T().between(sourceOf(c), c.target);
    const side = t && (keyOf(t.a) === keyOf(sourceOf(c)) ? 'a' : 'b');
    return t ? [c.tie.feel && t.feel?.[side], c.tie.line && str(t.line)].filter(Boolean).join(' · ') : '';
  }

  function prepareRelate(ch, notes) {
    if (T() && isPerson(ch.type)) {
      // "Corvin is a member of the Harbour Watch", said from Corvin's side: it is kept on the Watch.
      const group = !feelOf(ch.field) && targetRef(ch.target ? keyOf(ch.target) : (ch.value != null ? ch.value : ch.after), ['org', 'ship', 'quest', 'god']);
      if (!group) return prepareTie(ch, notes);
      if (!record(group.type, group.id) || !CodexEntries.visible(group.type, record(group.type, group.id))) return null;
      return prepareRelate({ type: group.type, id: group.id, field: ch.field, value: `${ch.type}:${ch.id}` }, notes);
    }
    // An organisation keeps its members from the party apart from the rest.
    if (ch.type === 'org' && roleOf(ch.field) === 'member' && /^player:/.test(str(ch.target ? keyOf(ch.target) : ch.value))) ch = { ...ch, field: 'relation:playerMember' };
    const role = roleOf(ch.field);
    const d = roleDef(ch.type, role);
    const src = record(ch.type, ch.id);
    if (!d || !src || src.secret === true) return null;
    const ref = targetRef(ch.target ? keyOf(ch.target) : (ch.value != null ? ch.value : ch.after), d.targets);
    const t = ref && record(ref.type, ref.id);
    if (!t || t.secret === true || isDmRow(ref.type, t) || keyOf(ref) === keyOf({ type: ch.type, id: src.id })) return null;
    if (!CodexEntries.visible(ref.type, t)) return null;
    const source = { type: ch.type, id: String(src.id) }, target = { type: ref.type, id: String(t.id) };
    if (alreadyRelated(source, role, target)) { if (notes) notes.push('already recorded'); return null; }
    const rel = R();
    if (ch.type !== 'god' && rel && rel.contradiction && rel.contradiction(source, role, target)) return null;
    return { type: ch.type, id: source.id, field: `relation:${role}`, target, before: holder(ch.type, src, role), after: nameOf(ref.type, t), mode: 'relate' };
  }

  const NEW = {
    quest: { form: 'quest', name: 'title', noun: 'quest', fields: { title: ['Title', 'text', 'qTitle'], status: ['Status', 'questStatus', 'qStatus'], location: ['Location', 'place', 'qLocation'], giver: ['Given by', 'text', 'qGiver'], notes: ['Notes', 'text', 'qNotes'] } },
    npc: { form: 'npc', name: 'name', noun: 'person', fields: { name: ['Name', 'text', 'nName'], job: ['Role', 'text', 'nJob'], race: ['Race', 'text', 'nRace'], location: ['Location', 'place', 'nLocation'], attitude: ['Attitude', 'attitude', 'nAttitude'], notes: ['Notes', 'text', 'nNotes'] } }
  };
  // v48.15: why a new entry can't have this name, or ''. One that belongs to a secret this person
  // can't see is as free as any other: refusing it would say that there is one.
  function taken(type, name) {
    const key = str(name).trim().toLowerCase();
    const rows = (type === 'npc' ? PEOPLE : [type]).flatMap(t => (CodexEntries.records(t) || []).filter(r => !isDmRow(t, r) && [nameOf(t, r), ...(t === 'quest' ? [] : r.aliases || [])].some(n => str(n).trim().toLowerCase() === key)));
    if (rows.some(r => r.secret !== true)) return `${str(name).trim()} is already in the Codex.`;
    return rows.some(r => Utils.canViewSecret(r)) ? `${str(name).trim()} is a secret entry, and the Ask box leaves those alone. Make that change on the entry itself.` : '';
  }
  function prepareCreate(ch, notes) {
    const no = why => { if (notes) notes.push(why); return null; };
    const spec = NEW[ch.type];
    if (!spec || !ch.fields || typeof ch.fields !== 'object') return null;
    const fields = {};
    Object.keys(spec.fields).forEach(k => {
      const [, kind] = spec.fields[k];
      const v = str(ch.fields[k]).trim();
      if (!v) return;
      if (kind === 'text') fields[k] = v.slice(0, k === 'notes' ? 2000 : 120);
      else if (kind === 'place') { const pl = whereabouts(ch.type, v) || (ch.adds && newPlace(ch.adds)?.name) || ''; if (pl) fields[k] = pl; }
      else { const hit = (listFor(kind) || []).find(o => o.toLowerCase() === v.toLowerCase()); if (hit) fields[k] = hit; }
    });
    const name = fields[spec.name];
    if (!name) return no(ch.type === 'npc' ? 'Say what they’re called, then ask again.' : 'Say what it’s called, then ask again.');
    const why = taken(ch.type, name);
    if (why) return no(why);
    const adds = ch.adds && fields.location === ch.adds ? { adds: ch.adds } : {};
    return { type: ch.type, id: 'new', field: 'new', fields, before: '', after: name, mode: 'create', ...adds };
  }
  const labelOf = c => isTie(c) ? 'Tie' : c.mode === 'relate' ? (roleDef(c.type, roleOf(c.field))?.label || 'Relationship')
    : c.mode === 'create' ? `New ${NEW[c.type]?.noun || 'entry'}` : (spec(c.type, c.field)?.label || c.field);

  // A value checked against its field: the canonical spelling, or null when it can't be used.
  function valid(type, field, value) {
    const s = spec(type, field);
    if (!s) return null;
    const v = str(value).trim();
    if (!v) return null;
    if (s.kind === 'append' || s.kind === 'text') return v.slice(0, 2000);
    if (s.kind === 'place') return whereabouts(type, v) || null;
    const list = listFor(s.kind) || [], hit = list.find(o => o.toLowerCase() === v.toLowerCase());
    if (hit || s.kind !== 'attitude' || !T()) return hit || null;
    const like = T().feelingOf(v);   // "Furious" is Hostile
    return list.includes(like) ? like : null;
  }
  const current = (r, c) => isTie(c) ? tieBefore(c) : c.mode === 'relate' ? holder(c.type, r, roleOf(c.field)) : str(r ? r[c.field] : '');
  const isStale = (r, c) => current(r, c).trim() !== str(c.before).trim();
  const appended = (now, add) => (str(now).trim() ? `${str(now).replace(/\s+$/, '')}\n\n${add}` : add);

  // --- in --------------------------------------------------------------------------------
  // changes: [{type, id, field, value}]; whatever fails a check is dropped. Returns the request or null.
  // One change checked: the entry is there and not secret, the field is allowed, the value is
  // valid and not what it already is. Returns {type, id, field, before, after, mode} or null.
  function prepare(ch, notes) {
    if (!ch) return null;
    if (str(ch.id) === 'new' || ch.mode === 'create') return prepareCreate(ch, notes);
    if (roleOf(ch.field) || feelOf(ch.field) || ch.mode === 'relate') return prepareRelate(ch, notes);
    const r = record(ch.type, ch.id);
    if (!r || r.secret === true) return null;
    const s = spec(ch.type, ch.field);
    let v = valid(ch.type, ch.field, ch.value != null ? ch.value : ch.after), adds = '';
    if (s && s.kind === 'place' && v == null && ch.adds) v = adds = newPlace(ch.adds)?.name || null;
    if (!s || v == null) return null;
    if (s.kind === 'append' && !(v = unsaid(r[ch.field], v))) return null;
    const c = { type: ch.type, id: String(r.id), field: ch.field, before: current(r, { field: ch.field }), after: v, mode: s.kind === 'append' ? 'append' : 'set' };
    if (c.mode === 'set' && c.after === c.before) return null;
    if (adds) c.adds = adds;
    return c;
  }
  // v48.14: told to send one line, the model sends the whole notes with the line at the end, and
  // everything before it was added a second time. Only the sentences the notes don't have are kept.
  const flat = s => ` ${str(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `;
  function unsaid(now, add) {
    if (typeof TidyNotes === 'undefined') return add;
    const seen = typeof AskContext !== 'undefined' ? AskContext.scrub(now) : '';   // as the model read them
    const have = flat(now) + flat(seen);
    const parts = TidyNotes.split(add);
    const gone = new Set(parts.map((p, i) => (have.includes(flat(p.raw)) ? i : -1)).filter(i => i >= 0));
    return gone.size ? TidyNotes.without(parts, gone) : add;
  }
  // v48.14: why a change can't be made, for whoever asked; '' when there is nothing useful to say.
  // A name the model was not given reads the same whether it is a secret or not there at all.
  function whyNot(ch) {
    if (!ch) return '';
    if (str(ch.id) === 'new') { const notes = []; prepareCreate(ch, notes); return notes[0] || ''; }
    const r = record(ch.type, ch.id);
    if (!r || r.secret === true || prepare(ch)) return '';
    if (roleOf(ch.field) || feelOf(ch.field)) {
      const notes = [];
      prepareRelate(ch, notes);
      const why = notes[0] || '';
      return why === 'already recorded' ? 'That’s already recorded.'
        : /theirs/.test(why) ? `${why[0].toUpperCase()}${why.slice(1).replace(/'/g, '’')}.`
        : why === 'they already have the opposite tie' ? 'They already have the opposite tie.' : '';
    }
    const s = spec(ch.type, ch.field);
    if (!s) return '';
    const label = s.label.toLowerCase(), name = nameOf(ch.type, r);
    const its = isPerson(ch.type) ? `${name}’s ${label}` : `The ${label} of ${name}`;
    const v = valid(ch.type, ch.field, ch.value);
    if (s.kind === 'append') return v ? `${its} already say${label.endsWith('s') ? '' : 's'} that.` : '';
    if (v == null) {
      return s.kind === 'place' ? newPlace(ch.value)?.why || 'The Ask box doesn’t know that place. If it isn’t in the Codex yet, add it first, then ask again.'
        : listFor(s.kind) ? `${s.label} has to be one of these: ${listFor(s.kind).join(', ')}.` : '';
    }
    return v === current(r, { field: ch.field }) ? `${its} is already ${v}.` : '';
  }
  function prepareAll(changes) {
    const clean = [];
    (changes || []).forEach(ch => {
      const c = prepare(ch);
      if (c && !clean.some(x => x.type === c.type && x.id === c.id && x.field === c.field && keyOf(x.target || {}) === keyOf(c.target || {}))) clean.push(c);
    });
    // A relationship or a new entry is saved by its own path, so it stands alone.
    const own = clean.find(c => c.mode === 'relate' || c.mode === 'create');
    return own ? [own] : clean;
  }
  // What the model is told it may change on an entry (sent with the entry; the lists are public).
  function changeable(type) {
    const f = FIELDS[type] || (T() && isPerson(type) ? {} : null);
    if (!f) return null;
    const out = {};
    Object.keys(f).forEach(k => {
      const kind = f[k][1] || 'text';
      out[k] = kind === 'append' ? 'a line to add to the end' : kind === 'place' ? 'the name of a place' : kind === 'text' ? 'short text' : `${kind === 'attitude' ? 'how they feel about us, the party: ' : ''}one of ${(listFor(kind) || []).join(', ')}`;
    });
    if (T() && isPerson(type)) {
      out['relation:<role>'] = `what this person is to the sent npc, player or pc whose type:id is the value; <role> is one of: ${T().openWords().join(', ')}. If none fits, a new short word, with "other" (what they are back, empty if the same) and "group" (${T().PLACES.map(g => g[1]).join(', ')})`;
      out['feels:<feeling>'] = `how this person feels about the sent npc, player or pc whose type:id is the value; <feeling> is one of: ${T().FEELINGS.join(', ')}`;
      out.line = 'with relation: or feels:, one short line of what is between them, up to 80 characters';
      return out;
    }
    // v47.6: relationships and memberships, as "relation:<role>" with a sent entry's type:id.
    const rel = R();
    const roles = type === 'god' ? { follower: GOD_FOLLOWER } : (RELATE_TYPES.includes(type) && rel ? rel.definitions[type] || {} : {});
    // One compact line (an NPC has some 70 roles): roles grouped by what they may point to.
    const groups = {};
    Object.keys(roles).forEach(role => { const t = roles[role].targets.join(', '); (groups[t] = groups[t] || []).push(role); });
    const lines = Object.keys(groups).map(t => `${groups[t].join(', ')} → the type:id of a sent ${t.replace(/, ([^,]*)$/, ' or $1')}`);
    if (lines.length) out['relation:<role>'] = `<role> is one of: ${lines.join('; ')}`;
    return out;
  }
  async function add({ request = '', changes = [] } = {}) {
    const clean = prepareAll(changes);
    if (!clean.length) return null;
    const who = me();
    const p = { id: Utils.uid('pend'), by: who ? String(who.id) : '', byName: myName(), at: new Date().toISOString(), request: str(request).trim().slice(0, 600), status: 'pending', decidedBy: '', decidedAt: '', reason: '', changes: clean };
    prune();
    state.pendingChanges = [...all(), p];
    await Actions.commit(`Asked for a change: ${summary(p)}`, { request: p.request });
    return p;
  }

  // --- words ------------------------------------------------------------------------------
  function summary(p) {
    const c = p.changes[0];
    if (!c) return 'nothing';
    if (c.mode === 'create') return `New ${NEW[c.type]?.noun || 'entry'}: ${c.after}`;
    const r = record(c.type, c.id);
    if (isTie(c)) return c.tie.say || `${r ? nameOf(c.type, r) : 'Someone'} and ${c.after}`;
    if (c.mode === 'relate') return `${r ? nameOf(c.type, r) : 'an entry'} · ${labelOf(c)}: ${c.after}`;
    const s = spec(c.type, c.field);
    const head = `${r ? nameOf(c.type, r) : 'an entry'} · ${s ? s.label : c.field}`;
    return p.changes.length > 1 ? `${head} and ${p.changes.length - 1} more` : head;
  }
  function when(iso) {
    const t = ms(iso);
    if (!t) return '';
    const d = new Date(t), now = new Date();
    const days = Math.round((new Date(now.toDateString()) - new Date(d.toDateString())) / DAY);
    if (days <= 0) return 'today';
    if (days === 1) return 'yesterday';
    if (days < 7) return `${days} days ago`;
    return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  }
  function face(p) {
    const r = (App.rosterEntries ? App.rosterEntries() : []).find(x => String(x.id) === String(p.by));
    if (r && typeof Secrets !== 'undefined' && Secrets.face) return Secrets.face(r, 36);
    return `<span class="pq-face" aria-hidden="true">${esc(str(p.byName).slice(0, 1).toUpperCase() || '?')}</span>`;
  }
  function changeHtml(c, r, named = true) {
    if (c.mode === 'create') {
      const sp = NEW[c.type];
      return `<dl class="pq-new-fields">${Object.keys(sp.fields).filter(k => c.fields[k]).map(k => `<dt>${esc(sp.fields[k][0])}</dt><dd>${esc(c.fields[k])}</dd>`).join('')}</dl><small class="pq-hint">Approving opens the ${esc(sp.noun)} editor filled in, to check and save.</small>`;
    }
    if (isTie(c)) return r && record(c.target.type, c.target.id) ? T().suggestionHtml(tieChange(c), c.before) : '';
    if (c.mode === 'relate') {
      const head = !named ? '' : `<b class="pq-what">${esc(r ? nameOf(c.type, r) : 'An entry that is gone')} · ${esc(labelOf(c))}</b>`;
      return `${head}<div class="pq-swap">${c.before ? `<span class="pq-old">${esc(c.before)}</span><span class="pq-arrow" aria-label="becomes">→</span>` : '<span class="pq-plus" aria-label="adds">+</span>'}<span class="pq-new">${esc(c.after)}</span></div>`;
    }
    const s = spec(c.type, c.field) || { label: c.field };
    const head = !named ? '' : `<b class="pq-what">${esc(r ? nameOf(c.type, r) : 'An entry that is gone')} · ${esc(s.label)}</b>`;
    if (c.mode === 'append') return `${head}<p class="pq-add">${esc(c.after)}</p><small class="pq-hint">Added to the end of the notes.</small>`;
    return `${head}<div class="pq-swap"><span class="pq-old">${esc(c.before || 'not set')}</span><span class="pq-arrow" aria-label="becomes">→</span><span class="pq-new">${esc(c.after)}</span></div>`;
  }
  function card(p) {
    const rows = p.changes.map(c => `<div class="pq-change">${changeHtml(c, record(c.type, c.id), p.changes.length > 1)}</div>`).join('');
    const gone = p.changes.some(c => c.mode !== 'create' && (!record(c.type, c.id) || (c.target && !record(c.target.type, c.target.id))));
    const own = p.changes[0] && ['relate', 'create'].includes(p.changes[0].mode) ? p.changes[0].mode : '';
    return `<article class="pq-card" data-pending="${esc(p.id)}">
      <div class="pq-top">${face(p)}<span class="pq-who"><b>${esc(isTie(p.changes[0]) && !gone ? 'A tie' : summary(p))}</b><small>Asked by ${esc(firstName(p.byName))} · ${esc(when(p.at))}</small></span></div>
      ${rows}
      ${p.request ? `<p class="pq-why">${esc(p.request)}</p>` : ''}
      <div class="pq-actions">
        ${gone ? '' : own === 'create' ? `<button type="button" class="pq-btn is-primary" onclick="PendingChanges.approve('${esc(p.id)}')">Check and add</button>`
          : `<button type="button" class="pq-btn is-primary" onclick="PendingChanges.approve('${esc(p.id)}')">Approve</button>${own ? '' : `<button type="button" class="pq-btn" onclick="PendingChanges.edit('${esc(p.id)}')">Edit</button>`}`}
        <button type="button" class="pq-btn is-quiet" onclick="PendingChanges.decline('${esc(p.id)}')">Turn down</button>
      </div></article>`;
  }

  // --- the page --------------------------------------------------------------------------
  function page(opts = {}) {
    if (!canDecide()) return App.toast('Only the DM sees pending changes.');
    const list = waiting();
    const done = all().filter(p => p.status !== 'pending' && alive(p)).sort((a, b) => ms(b.decidedAt) - ms(a.decidedAt)).slice(0, 5);
    const doneRows = done.map(p => `<div class="pq-done"><span class="pq-tag is-${p.status === 'approved' ? 'ok' : 'no'}">${p.status === 'approved' ? 'Approved' : 'Turned down'}</span><span><b>${esc(summary(p))}</b><small>${esc(firstName(p.byName))} asked · ${esc(when(p.decidedAt))}${p.reason ? ` · ${esc(p.reason)}` : ''}</small></span></div>`).join('');
    Modal.open('Pending changes', `<div class="tb-page pq-page">
      <div class="tb-page-head"><button type="button" class="tb-link" onclick="Modal.close()">‹ Back</button><span>Pending changes</span><span></span></div>
      <p class="pq-sub">${list.length ? `${list.length} waiting` : 'Nothing waiting'} · only the DM sees this</p>
      <div class="pq-list">${list.map(card).join('') || '<p class="pq-empty">When someone asks for a change it waits here for you.</p>'}</div>
      ${doneRows ? `<h3 class="pq-h">Decided lately</h3><div class="pq-dones">${doneRows}</div>` : ''}
      <p class="pq-foot">An approved change is saved like any edit, with Undo, and the log says who asked for it.</p>
    </div>`, '', { replace: !!opts.replace });
  }

  const find = id => all().find(p => String(p.id) === String(id) && p.status === 'pending');

  async function apply(p, values) {
    const own = p.changes[0];
    if (own && own.mode === 'relate') return relate(p, own, `${firstName(myName())} approved ${firstName(p.byName)}'s change: ${summary(p)}`, true);
    if (own && own.mode === 'create') return create(p, own);
    const parts = [];
    p.changes.forEach((c, i) => {
      const r = record(c.type, c.id);
      if (!r || r.secret === true) return;
      const v = values && values[i] != null ? values[i] : c.after;
      r[c.field] = c.mode === 'append' ? appended(r[c.field], v) : v;
      if (c.type === 'quest' && c.field === 'status') r.completedDay = v === 'Completed' ? (r.completedDay || state.campaign.currentDay) : '';
      r.updatedAt = new Date().toISOString();
      r.updatedBy = myName();
      const s = spec(c.type, c.field);
      parts.push(c.mode === 'append' ? `${nameOf(c.type, r)} · ${s.label} added to` : `${nameOf(c.type, r)} · ${s.label} ${c.before || 'not set'} → ${v}`);
      if (values && values[i] != null) c.after = v;
    });
    if (!parts.length) return App.toast('That entry is gone, so there is nothing to change.');
    p.status = 'approved';
    p.decidedBy = myName();
    p.decidedAt = new Date().toISOString();
    prune();
    await Actions.commit(`${firstName(myName())} approved ${firstName(p.byName)}'s change: ${parts.join('; ')}`, { request: p.request });
    page({ replace: true });
  }

  // Status words set inside the commit that saves the change, so one Undo takes both back.
  function decide(p) { p.status = 'approved'; p.decidedBy = myName(); p.decidedAt = new Date().toISOString(); }
  function undecide(p) { p.status = 'pending'; p.decidedBy = ''; p.decidedAt = ''; }
  const top = () => (typeof UndoHistory !== 'undefined' && UndoHistory.stack ? UndoHistory.stack[0] : null);

  // A relationship or membership, through the editor's own path, under our log line.
  async function relate(p, c, label, reopen, request = p ? p.request : '') {
    const role = roleOf(c.field);
    const source = { type: c.type, id: c.id };
    if (c.type === 'god') {
      const g = record('god', c.id);
      const t = record(c.target.type, c.target.id);
      if (!g || !t) return App.toast('That entry is gone, so there is nothing to change.');
      const key = c.target.type === 'player' ? 'followerPlayerIds' : 'followerNpcIds';
      g[key] = [...new Set([...(g[key] || []).map(String), String(c.target.id)])];
      g.updatedAt = new Date().toISOString();
      if (p) decide(p);
      prune();
      await Actions.commit(label, { request });
      if (reopen) page({ replace: true });
      return true;
    }
    if (isTie(c)) {
      if (p) decide(p);
      prune();
      const saved = await T().apply(tieChange(c), label, { request });
      if (!saved) { if (p) undecide(p); App.toast('That tie is already there, or its opposite is.'); }
      if (reopen) page({ replace: true });
      return saved;
    }
    const rel = R();
    if (!rel) return false;
    const before = top();
    if (p) decide(p);
    const commit = Actions.commit;
    Actions.commit = function(_l, details, ...rest) { Actions.commit = commit; prune(); return commit.call(Actions, label, { ...(details || {}), request }, ...rest); };
    // A ship's crew and an organisation's members are anyone's to edit in their own editors; this
    // lets the same edit through 63's path, which otherwise asks for the DM. (A quest's
    // giver is anyone's to pick since v48.2.)
    rel.asked = keyOf(source);
    try { await rel.change(source, role, { ...c.target }, 'add'); }
    finally { rel.asked = ''; Actions.commit = commit; }
    const saved = top() !== before;
    if (!saved && p) undecide(p);
    if (reopen) page({ replace: true });
    return saved;
  }

  // A new entry: its own editor, filled in; the DM's Save is the type's own save.
  let creating = null;
  function create(p, c) {
    const sp = NEW[c.type];
    const form = sp && Forms[sp.form];
    if (!form) return App.toast('That kind of entry can’t be added from here.');
    const ids = new Set(CodexEntries.records(c.type).map(r => String(r.id)));
    form.call(Forms);
    // After the form's own open (which may close the page underneath, clearing a marker).
    setTimeout(() => {
      creating = { p, type: c.type, ids, adds: c.adds || '' };
      Object.keys(sp.fields).forEach(k => {
        const el = document.getElementById(sp.fields[k][2]);
        if (!el || !c.fields[k]) return;
        el.value = c.fields[k];
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
      });
    }, 0);
    return true;
  }
  // The save that follows: a new record in that collection marks the request approved in the
  // same commit. Closing the editor without saving forgets it (the save calls Modal.close
  // first, then commits in the same tick, so the forget runs after).
  {
    const commit = Actions.commit;
    Actions.commit = function(...args) {
      const c = creating;
      if (c && CodexEntries.records(c.type).some(r => !c.ids.has(String(r.id)))) {
        creating = null;
        const made = c.adds && CodexEntries.records(c.type).find(r => !c.ids.has(String(r.id)));
        if (made && Utils.locationKey(made.location) === Utils.locationKey(c.adds)) addPlace(c.adds);   // the same Undo takes both back
        if (c.p) { decide(c.p); prune(); }
        const out = commit.apply(this, args);
        if (c.p) Promise.resolve(out).then(() => setTimeout(() => page(), 0));
        return out;
      }
      return commit.apply(this, args);
    };
    const close = Modal.close.bind(Modal);
    Modal.close = function(...args) { if (creating) setTimeout(() => { creating = null; }, 0); return close(...args); };
  }

  function staleCheck(p, values) {
    const moved = p.changes.map((c, i) => ({ c, i, r: record(c.type, c.id) })).filter(x => x.c.mode !== 'create' && x.r && isStale(x.r, x.c));
    if (!moved.length) return apply(p, values);
    const rows = moved.map(({ c, r, i }) => {
      const s = { label: labelOf(c) };
      const v = values && values[i] != null ? values[i] : c.after;
      return c.mode === 'append'
        ? `<div class="pq-change"><b class="pq-what">${esc(nameOf(c.type, r))} · ${esc(s.label)}</b><small class="pq-hint">The notes were edited after ${esc(firstName(p.byName))} asked. The new line is still added to the end.</small></div>`
        : `<div class="pq-change"><b class="pq-what">${esc(nameOf(c.type, r))} · ${esc(s.label)}</b><div class="pq-stale"><span>When asked</span><b>${esc(c.before || 'not set')}</b><span>Now</span><b>${esc(current(r, c) || 'not set')}</b><span>Asked for</span><b>${esc(v)}</b></div></div>`;
    }).join('');
    Modal.open('This changed since', `<div class="sh-sheet pq-sheet" id="pqStale">
      <div class="sh-sheet-head"><h3>This changed since they asked</h3></div>
      ${rows}
      <div class="pq-actions"><button type="button" class="pq-btn is-primary" id="pqApproveAnyway" onclick="PendingChanges._approveAnyway()">Approve anyway</button><button type="button" class="pq-btn" onclick="PendingChanges.page({replace:true})">Leave it</button></div>
    </div>`, '', { replace: true });
    pendingAnyway = { p, values };
  }
  let pendingAnyway = null;

  function editSheet(p) {
    const fields = p.changes.map((c, i) => {
      const r = record(c.type, c.id);
      const s = spec(c.type, c.field);
      if (!r || !s) return '';
      const label = `${nameOf(c.type, r)} · ${s.label}`;
      const idAttr = `pqEdit${i}`;
      let input;
      if (s.kind === 'append') input = `<textarea id="${idAttr}" rows="3">${esc(c.after)}</textarea>`;
      else if (s.kind === 'text' || s.kind === 'place') input = `<input id="${idAttr}" value="${esc(c.after)}" autocomplete="off"${s.kind === 'place' ? ' data-free-suggest="locations"' : ''}>`;
      else input = `<select id="${idAttr}">${(listFor(s.kind) || []).map(o => `<option${o === c.after ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
      return `<label class="pq-field" for="${idAttr}"><span>${esc(label)}</span>${input}</label>`;
    }).join('');
    Modal.open('Edit then approve', `<div class="sh-sheet pq-sheet" id="pqEdit">
      <div class="sh-sheet-head"><h3>Edit then approve</h3></div>
      ${p.request ? `<p class="pq-why">${esc(p.request)}</p>` : ''}
      ${fields}
      <p class="pq-err" id="pqEditErr" role="alert" hidden></p>
      <div class="pq-actions"><button type="button" class="pq-btn is-primary" onclick="PendingChanges._saveEdit('${esc(p.id)}')">Approve</button><button type="button" class="pq-btn" onclick="PendingChanges.page({replace:true})">Cancel</button></div>
    </div>`);
  }

  function declineSheet(p) {
    Modal.open('Turn down', `<div class="sh-sheet pq-sheet" id="pqDecline">
      <div class="sh-sheet-head"><h3>Turn down ${esc(firstName(p.byName))}'s change</h3></div>
      <p class="pq-body">${esc(summary(p))}. Nothing in the Codex changes.</p>
      <label class="pq-field" for="pqReason"><span>Why, if you like</span><textarea id="pqReason" rows="2" placeholder="They can see this"></textarea></label>
      <div class="pq-actions"><button type="button" class="pq-btn is-danger" onclick="PendingChanges._declineNow('${esc(p.id)}')">Turn it down</button><button type="button" class="pq-btn" onclick="PendingChanges.page({replace:true})">Keep it waiting</button></div>
    </div>`);
  }

  // --- elsewhere: the DM Screen row, Things to watch, the Menu dot --------------------------
  function dmRow() {
    const n = canDecide() ? waiting().length : 0;
    if (!n) return '';   // v48.0: nothing new comes in; a request from before still shows until it's decided
    return `<div class="ch-card pq-dm"><button type="button" class="ch-row" onclick="PendingChanges.page()">
      <span class="pq-disc" aria-hidden="true">${icon('check', 18)}</span><span class="ch-text"><b>Pending changes</b><small>${n} waiting for you</small></span><span class="dm-pill is-hook">${n}</span><span class="ch-chev" aria-hidden="true">›</span></button></div>`;
  }
  if (App.watchList) {
    const baseWatch = App.watchList;
    App.watchList = function(...args) {
      const list = baseWatch.apply(this, args) || [];
      const n = canDecide() ? waiting().length : 0;
      if (n) list.unshift({ level: 'info', icon: 'check', head: `${n} change${n === 1 ? '' : 's'} waiting for you`, sub: waiting().slice(0, 2).map(summary).join(' · '), act: ['Review', 'Modal.close(); PendingChanges.page()'] });
      return list;
    };
  }

  // A device that loaded before this file existed still gets the list on its next merge.
  if (Store.upgradeState) {
    const up = Store.upgradeState.bind(Store);
    Store.upgradeState = function(target) {
      const out = up(target);
      if (target && !Array.isArray(target.pendingChanges)) target.pendingChanges = [];
      return out;
    };
  }

  // v48.0: a change from the Ask box is made by whoever asked, at once, and logged as theirs.
  async function direct({ request = '', changes = [] } = {}) {
    const clean = prepareAll(changes);
    if (!clean.length) return null;
    const p = { id: Utils.uid('pend'), by: me() ? String(me().id) : '', byName: myName(), at: new Date().toISOString(), request: str(request).trim().slice(0, 600), status: 'pending', decidedBy: '', decidedAt: '', reason: '', changes: clean };
    if (clean[0].mode === 'relate') return (await relate(null, clean[0], `${firstName(myName())} changed from the Ask box: ${summary(p)}`, false, p.request)) ? p : null;
    if (clean[0].mode === 'create') { create(null, clean[0]); return p; }
    const parts = [];
    clean.forEach(c => {
      const r = record(c.type, c.id);
      if (addPlace(c.adds)) parts.push(`${c.adds} added`);
      r[c.field] = c.mode === 'append' ? appended(r[c.field], c.after) : c.after;
      if (c.type === 'quest' && c.field === 'status') r.completedDay = c.after === 'Completed' ? (r.completedDay || state.campaign.currentDay) : '';
      r.updatedAt = new Date().toISOString();
      r.updatedBy = myName();
      parts.push(c.mode === 'append' ? `${nameOf(c.type, r)} · ${spec(c.type, c.field).label} added to` : `${nameOf(c.type, r)} · ${spec(c.type, c.field).label} ${c.before || 'not set'} → ${c.after}`);
    });
    await Actions.commit(`${firstName(myName())} changed from the Ask box: ${parts.join('; ')}`, { request: p.request });
    return p;
  }
  window.PendingChanges = {
    add, direct, prepare, whyNot, newPlace, adding, placeName, changeable, changeHtml: c => changeHtml(c, c.mode === 'create' ? null : record(c.type, c.id)), spec, labelOf, NEW, nameOf: (type, r) => nameOf(type, r), when, firstName,
    page, dmRow, waiting, all, valid, summary,
    count: () => (canDecide() ? waiting().length : 0),
    mine: () => { const r = me(); return r ? all().filter(p => String(p.by) === String(r.id) && alive(p)) : []; },
    approve(id) { if (!canDecide()) return; const p = find(id); if (p) staleCheck(p, null); },
    edit(id) { if (!canDecide()) return; const p = find(id); if (p) editSheet(p); },
    decline(id) { if (!canDecide()) return; const p = find(id); if (p) declineSheet(p); },
    _saveEdit(id) {
      const p = find(id);
      if (!p || !canDecide()) return;
      const values = [];
      for (let i = 0; i < p.changes.length; i++) {
        const c = p.changes[i];
        const el = document.getElementById(`pqEdit${i}`);
        if (!el) { values.push(null); continue; }
        const v = valid(c.type, c.field, el.value);
        if (v == null) {
          const err = document.getElementById('pqEditErr');
          const s = spec(c.type, c.field);
          if (err) { err.hidden = false; err.textContent = s.kind === 'place' ? `There's no place called "${str(el.value).trim()}". Pick one from the list, or add the place first.` : `${s.label} can't be empty.`; }
          el.setAttribute('aria-invalid', 'true');
          return;
        }
        values.push(v);
      }
      staleCheck(p, values);
    },
    _approveAnyway() { const x = pendingAnyway; pendingAnyway = null; if (x && find(x.p.id)) apply(x.p, x.values); },
    async _declineNow(id) {
      const p = find(id);
      if (!p || !canDecide()) return;
      p.status = 'declined';
      p.reason = str(document.getElementById('pqReason')?.value).trim().slice(0, 300);
      p.decidedBy = myName();
      p.decidedAt = new Date().toISOString();
      prune();
      await Actions.commit(`${firstName(myName())} turned down ${firstName(p.byName)}'s change: ${summary(p)}`, { reason: p.reason });
      page({ replace: true });
    },
    FIELDS
  };
})();
