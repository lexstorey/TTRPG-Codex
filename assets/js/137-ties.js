/* web-v48.0: ties between people (the "Codex+ ties" canvas; Alex: "it's very clouded with a
   big bunch of things that aren't really being used", then "build part 1").

   One row per pair of people (npc, player, pc) in state.ties, and one more for what only the DM sees:
     { id: 'tie:<key>|<key>', a: {type,id}, b: {type,id},     a sorts before b, so one row per pair
       tags: { parent: 'a', rival: '=' },                     who holds the word: a, b, ab, or = both ways
       feel: { a: 'Hostile', b: '' },                         a's feeling about b, and b's about a
       line: '', secret: false, day, by, at, updatedAt, updatedBy }
   and the table's own words in state.tieTags:
     { id: 't-sworn-blade', label: 'Sworn blade', other: 'Liege' ('' = same both ways), group,
       tone: 'ok' | 'foe' | 'plain' (Friends and foes only; '' = nobody has said), by, at }

   A word always says what the OTHER person is: on Mira's sheet, "Ysolde · Rival".
   - 19 starter words in four groups; anyone can make another, which joins the list.
   - The 70-odd roles of 63/72/74/77 are read, not offered: legacy() turns codexRelations,
     familyLinks and romanceLinks into ties on the fly, and the first tie anyone saves moves
     them all into state.ties in that same commit (absorb). Nothing is written at load.
     A role with no starter word (guardian, cousin …) keeps its own (OLD), shown, not offered.
   - A secret tie is the DM's alone; a tie to a secret entry shows only to who can see it.
     v48.7: it has a row of its own (id + '|dm') beside the one everyone sees, so a player's tie
     for the same two never replaces it, and nothing a player does or reads says it is there.
     Before, a pair had one row: rows() and mergeStates read those as the DM's (slotted), and the
     next save writes them that way.
     v48.9: nor does it come back into the open by itself: from a sheet somebody had open when the DM
     hid it (save, since), or from a device that lost track of the cloud (mergeStates). And the
     summary of the DM's save, which every other device shows, doesn't mention it (cloudPayload).
     AskContext (133) reads Ties.sentences(), which leaves both out for everyone.
   - 63's CodexRelations stays for ships, organisations and quests. Between people its facts(),
     change(), open() and contradiction() are answered from here, so connections (16, 76, 102),
     Pending changes (135) and tools/ask-test-campaign.py read and write one place.
   - The two sheets that show people draw Components.tiesSection(ref); the Connections hub on
     those sheets no longer repeats the ties (the full connections view still lists them). */
const Ties = (() => {
  'use strict';
  const esc = v => Utils.esc(v == null ? '' : String(v));
  const str = v => (v == null ? '' : String(v)).trim();
  const icon = (n, size = 16) => (Components.icon ? Components.icon(n, { size }) : '');
  const PEOPLE = ['npc', 'player', 'pc'];
  const LINE_MAX = 80;
  const SHOWN = 3;

  // --- words -------------------------------------------------------------------------------
  const GROUPS = [['family', 'Family'], ['heart', 'Heart'], ['friends', 'Friends and foes'], ['work', 'Work and debts']];
  // Where a word made at this table goes: a group, and good or bad within Friends and foes. These
  // are the picture's sides (138). A tag from before v48.4 was never asked, so it says neither.
  const PLACES = [['family', 'Family', 'family'], ['heart', 'Heart', 'heart'], ['good', 'Good terms', 'friends', 'ok'],
    ['bad', 'Bad terms', 'friends', 'foe'], ['work', 'Work and debts', 'work'], ['else', 'Something else', 'friends', 'plain']];
  const same = (id, label, group, tone) => ({ id, label, other: '', group, tone: tone || group });
  const pair = (id, label, otherId, other, group, more = {}) => ({ id, label, otherId, other, group, tone: group, ...more });
  const STARTERS = [
    pair('parent', 'Parent', 'child', 'Child', 'family'), same('sibling', 'Sibling', 'family'),
    same('spouse', 'Spouse', 'family'), same('relative', 'Relative', 'family'),
    same('lover', 'Lover', 'heart'), same('ex', 'Ex', 'heart'), pair('crush', 'Crush', 'admirer', 'Admirer', 'heart', { mutual: true }),
    same('friend', 'Friend', 'friends', 'ok'), same('ally', 'Ally', 'friends', 'ok'),
    same('rival', 'Rival', 'friends', 'foe'), same('enemy', 'Enemy', 'friends', 'foe'),
    pair('boss', 'Boss', 'worker', 'Worker', 'work'), pair('mentor', 'Mentor', 'student', 'Student', 'work'),
    pair('creditor', 'Creditor', 'debtor', 'Debtor', 'work')
  ];
  // Words an older role keeps because no starter word means the same. Shown, never offered.
  const OLD = [
    pair('stepparent', 'Step-parent', 'stepchild', 'Step-child', 'family'),
    pair('adoptiveparent', 'Adoptive parent', 'adoptedchild', 'Adopted child', 'family'),
    pair('grandparent', 'Grandparent', 'grandchild', 'Grandchild', 'family'),
    pair('aunt', 'Aunt', 'auntsnibling', 'Niece or nephew', 'family'), pair('uncle', 'Uncle', 'unclesnibling', 'Niece or nephew', 'family'),
    same('cousin', 'Cousin', 'family'), same('inlaw', 'In-law', 'family'), pair('guardian', 'Guardian', 'ward', 'Ward', 'family'),
    same('betrothed', 'Betrothed', 'heart'), same('businesspartner', 'Business partner', 'work'), same('crewmate', 'Crewmate', 'work'),
    pair('patron', 'Patron', 'protege', 'Protégé', 'work'), pair('rescuer', 'Rescuer', 'rescued', 'Rescued', 'friends', { tone: 'ok' })
  ].map(t => ({ ...t, old: true }));
  // An older role → [tag, who holds the word: s(ource), t(arget) or =].
  const LEGACY = {
    family: ['relative', '='], sibling: ['sibling', '='], parent: ['parent', 's'], child: ['parent', 't'],
    stepParent: ['stepparent', 's'], stepFather: ['stepparent', 's'], stepMother: ['stepparent', 's'],
    stepChild: ['stepparent', 't'], childOfStepFather: ['stepparent', 't'], childOfStepMother: ['stepparent', 't'],
    adoptiveParent: ['adoptiveparent', 's'], adoptedChild: ['adoptiveparent', 't'],
    grandparent: ['grandparent', 's'], grandchild: ['grandparent', 't'], aunt: ['aunt', 's'], nieceNephewOfAunt: ['aunt', 't'],
    uncle: ['uncle', 's'], nieceNephewOfUncle: ['uncle', 't'], cousin: ['cousin', '='], inLaw: ['inlaw', '='],
    guardian: ['guardian', 's'], ward: ['guardian', 't'],
    partner: ['lover', '='], loveInterest: ['lover', '='], dating: ['lover', '='], fwb: ['lover', '='], lover: ['lover', '='],
    affair: ['lover', '='], soulmate: ['lover', '='], sugarDaddy: ['lover', '='], sugarBaby: ['lover', '='],
    sugarMummy: ['lover', '='], sugarBabyOfMummy: ['lover', '='], fiance: ['betrothed', '='], spouse: ['spouse', '='],
    exPartner: ['ex', '='], separated: ['ex', '='], divorced: ['ex', '='],
    crush: ['crush', 't'], crushOf: ['crush', 's'], secretCrush: ['crush', 't'], secretCrushOf: ['crush', 's'],
    unrequitedLove: ['crush', 't'], unrequitedLoveOf: ['crush', 's'],
    friend: ['friend', '='], bestFriend: ['friend', '='], closeFriend: ['friend', '='], confidant: ['friend', '='],
    ally: ['ally', '='], swornAlly: ['ally', '='], rival: ['rival', '='], enemy: ['enemy', '='], nemesis: ['enemy', '='],
    mentor: ['mentor', 's'], student: ['mentor', 't'], boss: ['boss', 's'], employee: ['boss', 't'],
    patron: ['patron', 's'], protege: ['patron', 't'], creditor: ['creditor', 's'], debtor: ['creditor', 't'],
    rescuer: ['rescuer', 's'], rescuedBy: ['rescuer', 't'], businessPartner: ['businesspartner', '='], crewmate: ['crewmate', '=']
  };
  // v48.15: Afraid. "Pell is terrified of Ysolde" had nowhere to go but Hostile, which it isn't.
  const FEELINGS = ['Friendly', 'Helpful', 'Indifferent', 'Suspicious', 'Afraid', 'Hostile', 'Enemy', 'Romantic'];
  // Other words for them, from the Ask box's model ("Trusting", "Furious").
  const FEEL_LIKE = {
    Friendly: 'trust trusts trusting trustful warm fond loyal grateful thankful respectful respects respect admiring protective likes kind',
    Helpful: 'supportive obliging', Indifferent: 'neutral uninterested unconcerned',
    Suspicious: 'wary distrustful distrusting distrusts mistrustful mistrusting mistrusts doubtful uneasy cautious guarded',
    Afraid: 'scared terrified fearful frightened fears fear intimidated petrified',
    Hostile: 'angry furious hateful hates hate hating resentful bitter vengeful contemptuous enraged livid outraged',
    Romantic: 'loving loves love infatuated smitten'
  };
  function feelingOf(v) {
    const w = str(v).toLowerCase();
    return FEELINGS.find(f => f.toLowerCase() === w) || Object.keys(FEEL_LIKE).find(f => FEEL_LIKE[f].split(' ').includes(w)) || '';
  }
  const FEEL_TONE = { Friendly: 'ok', Helpful: 'ok', Indifferent: 'plain', Suspicious: 'warn', Afraid: 'warn', Hostile: 'foe', Enemy: 'foe', Romantic: 'heart' };
  const FEEL_SAY = {
    Friendly: (x, y) => `${x} is friendly to ${y}.`, Helpful: (x, y) => `${x} is helpful to ${y}.`,
    Indifferent: (x, y) => `${x} is indifferent to ${y}.`, Suspicious: (x, y) => `${x} is suspicious of ${y}.`,
    Afraid: (x, y) => `${x} is afraid of ${y}.`,
    Hostile: (x, y) => `${x} is hostile to ${y}.`, Enemy: (x, y) => `${x} sees ${y} as an enemy.`,
    Romantic: (x, y) => `${x} has romantic feelings for ${y}.`
  };
  const slug = s => str(s).toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
  const counterId = def => def.otherId || (def.other ? `${def.id}~` : '');
  // { group, tone, asked } for a stored or chosen place; asked is false until someone has said.
  function put(group, tone) {
    const g = GROUPS.some(([id]) => id === group) ? group : 'friends';
    const said = g !== 'friends' || ['ok', 'foe', 'plain'].includes(tone);
    return { group: g, tone: g !== 'friends' ? g : said ? tone : 'plain', asked: said };
  }
  // A place's id or name, or a group's from before places.
  const placed = v => { const l = str(v).toLowerCase(); const p = PLACES.find(([id, name]) => [id, name.toLowerCase()].includes(l)); return p ? put(p[2], p[3]) : put(GROUPS.find(([id, name]) => [id, name.toLowerCase()].includes(l))?.[0]); };
  const placeOf = def => (def.asked === false ? null : PLACES.find(p => p[2] === def.group && (def.group !== 'friends' || p[3] === def.tone)) || null);
  const customs = () => (Array.isArray(state?.tieTags) ? state.tieTags : []).filter(t => t && t.id && t.label)
    .map(t => ({ ...t, other: str(t.other), ...put(t.group, t.tone), custom: true }));
  const defs = () => [...STARTERS, ...customs(), ...OLD];
  const defOf = (id, extra = []) => [...extra, ...defs()].find(t => t.id === id) || null;
  const cap = w => { w = str(w); return w.charAt(0).toUpperCase() + w.slice(1); };
  const low = w => { w = str(w); return w.charAt(0).toLowerCase() + w.slice(1); };
  const and = list => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`);

  // --- people ------------------------------------------------------------------------------
  const keyOf = ref => `${ref.type}:${ref.id}`;
  const refOf = key => { const i = String(key).indexOf(':'); return { type: String(key).slice(0, i), id: String(key).slice(i + 1) }; };
  const isPerson = ref => !!ref && PEOPLE.includes(ref.type) && str(ref.id) !== '';
  const recOf = ref => (isPerson(ref) ? CodexEntries.get(ref.type, ref.id) : null);
  const canSee = ref => { const r = recOf(ref); return !!r && !(ref.type === 'player' && r.role === 'dm') && CodexEntries.visible(ref.type, r); };
  const nameOf = ref => { const r = recOf(ref); return (r && str(CodexEntries.name(ref.type, r))) || 'Someone'; };
  const TITLES = new Set(['the', 'captain', 'capt', 'lady', 'lord', 'sir', 'dame', 'don', 'dona', 'doctor', 'dr', 'mr', 'mrs', 'ms', 'miss', 'old', 'young', 'mama', 'papa', 'father', 'mother', 'brother', 'sister', 'wild', 'big', 'small', 'little', 'king', 'queen', 'prince', 'princess', 'master', 'mistress', 'first', 'admiral', 'commodore', 'baron', 'count', 'madam', 'madame', 'jaundiced']);
  // "Ysolde Vane" → "Ysolde"; "Old Tam", "Father Oswin" and "The Grey Widow" keep what makes them a name.
  function shortName(ref) {
    const name = nameOf(ref);
    // “Pip” Marrow → Pip: a nickname in quotes loses them once it stands alone.
    const words = name.split(/\s+/);
    const first = words[0].toLowerCase().replace(/[^a-z]/g, '');
    const bare = words[0].replace(/^["“”'‘’]+(.+?)["“”'‘’]+$/, '$1');
    if (words.length < 2) return bare;
    if (first === 'the') return name;
    if (TITLES.has(first)) return words.length === 2 ? name : `${words[0]} ${words[1]}`;
    return bare;
  }
  const s = name => `${name}’s`;
  const isDM = () => !!(App.isDM && App.isDM());
  const me = () => (App.currentRosterEntry && App.currentRosterEntry()) || null;
  // Two other players' characters are theirs (or the DM's) to tie; anything with a person from the
  // Codex, or your own character, is anyone's, as editing an NPC is.
  const mayTouch = ref => ref.type !== 'player' || isDM() || (!!recOf(ref) && App.canEditRosterProfile(recOf(ref)));
  const canEdit = (a, b) => canSee(a) && canSee(b) && (mayTouch(a) || mayTouch(b));

  function face(ref, size = 44, cls = '') {
    const r = recOf(ref);
    const src = r ? Utils.safeImageUrl(CodexEntries.image(ref.type, r, 'connection') || '') : '';
    const gone = r && (r.status === 'Dead' || (ref.type === 'pc' && !/^retired$/i.test(r.outcome || '')));
    const c = `tie-face${gone ? ' is-gone' : ''}${cls ? ` ${cls}` : ''}`;
    const box = `width:${size}px;height:${size}px;`;
    return src ? `<span class="${c}" aria-hidden="true" style="${box}background-image:url(&quot;${esc(src)}&quot;)"></span>`
      : `<span class="${c}" aria-hidden="true" style="${box}font-size:${Math.round(size * 0.38)}px">${esc(shortName(ref).charAt(0).toUpperCase())}</span>`;
  }

  // --- the rows ----------------------------------------------------------------------------
  function frame(x, y) {
    const [a, b] = [x, y].map(r => ({ type: r.type, id: String(r.id) })).sort((p, q) => (keyOf(p) < keyOf(q) ? -1 : 1));
    return { id: `tie:${keyOf(a)}|${keyOf(b)}`, a, b };
  }
  // The DM's own tie for a pair stands beside the one everyone sees.
  const slotId = (id, hidden) => String(id).replace(/\|dm$/, '') + (hidden ? '|dm' : '');
  const blank = (x, y) => ({ ...frame(x, y), tags: {}, feel: { a: '', b: '' }, line: '', secret: false });
  const sideOf = (t, ref) => (keyOf(t.a) === keyOf(ref) ? 'a' : keyOf(t.b) === keyOf(ref) ? 'b' : '');
  const flip = side => (side === 'a' ? 'b' : 'a');
  const good = t => !!t && typeof t === 'object' && isPerson(t.a) && isPerson(t.b) && keyOf(t.a) !== keyOf(t.b);
  // Every row under the id it should have; two that turn out to be the same tie become one.
  function slotted(list) {
    if (list.every(t => !good(t) || t.id === slotId(t.id, t.secret === true))) return list;
    const out = new Map();
    list.forEach((t, i) => {
      if (!good(t)) return out.set(t?.id ?? i, t);
      const id = slotId(t.id, t.secret === true), r = t.id === id ? t : { ...t, id };
      out.set(id, out.has(id) ? blend(out.get(id), r) : r);
    });
    return [...out.values()];
  }
  // Two ties for one pair as one: every word, feeling and line; `t` stands where they say otherwise.
  function blend(t, u) {
    const out = copy(t), x = str(t.line), y = str(u.line);
    Object.entries(u.tags || {}).forEach(([id, who]) => {
      const now = out.tags[id];
      if (who && !now) out.tags[id] = who;
      else if (who && now !== who && defOf(id)?.mutual) out.tags[id] = 'ab';
    });
    ['a', 'b'].forEach(side => { out.feel[side] = out.feel[side] || u.feel?.[side] || ''; });
    out.line = !y || x.includes(y) ? x : !x || y.includes(x) ? y : `${x.replace(/\.$/, '')}. ${y}`;
    return out;
  }
  // The older links, as [source, target, kind].
  function legacyEdges() {
    const out = [];
    PEOPLE.forEach(type => CodexEntries.records(type).forEach(r => {
      const from = { type, id: String(r.id) };
      const push = (to, kind) => { if (isPerson(to) && LEGACY[kind]) out.push([from, { type: to.type, id: String(to.id) }, kind]); };
      (Array.isArray(r.codexRelations) ? r.codexRelations : []).forEach(x => push(x?.target, x?.kind));
      if (type === 'player') {
        (Array.isArray(r.familyLinks) ? r.familyLinks : []).forEach(x => push(x, 'family'));
        (Array.isArray(r.romanceLinks) ? r.romanceLinks : []).forEach(x => push(x, 'partner'));
      }
    }));
    return out;
  }
  function hold(t, def, side) {   // give `side` the word; '=' for the same word both ways
    const now = t.tags[def.id];
    if (!def.other) { t.tags[def.id] = '='; return; }
    if (now && now !== side && def.mutual) t.tags[def.id] = 'ab';
    else t.tags[def.id] = side;
  }
  // Every tie as it reads today: state.ties, with whatever older links are still on the records.
  function rows() {
    const map = new Map();
    slotted(Array.isArray(state?.ties) ? state.ties : []).forEach(t => { if (good(t)) map.set(t.id, t); });
    legacyEdges().forEach(([from, to, kind]) => {
      if (keyOf(from) === keyOf(to)) return;
      const f = frame(from, to);
      const [tagId, who] = LEGACY[kind];
      const def = defOf(tagId);
      let t = map.get(f.id);
      if (t && t.tags && t.tags[tagId]) return;
      t = t ? { ...t, tags: { ...(t.tags || {}) } } : blank(from, to);
      hold(t, def, who === '=' ? '=' : sideOf(t, who === 's' ? from : to));
      map.set(f.id, t);
    });
    return [...map.values()];
  }
  const mayKnow = t => canSee(t.a) && canSee(t.b) && (t.secret !== true || isDM());
  const list = () => rows().filter(mayKnow);
  // Both ends' records gone from sight or not; used by AskContext, never by a screen.
  const isOpen = t => t.secret !== true && [t.a, t.b].every(ref => { const r = recOf(ref); return r && r.secret !== true && !(ref.type === 'player' && r.role === 'dm'); });
  const forRef = ref => list().filter(t => sideOf(t, ref));
  // The tie everyone sees, or with `hidden` the DM's own; nobody else is ever handed that one.
  const between = (x, y, hidden = false) => { if (hidden && !isDM()) return null; const id = slotId(frame(x, y).id, hidden); return rows().find(t => t.id === id) || null; };
  // The DM's own beside this one, for the DM: a person is one row and one face, whichever they have.
  const beside = t => (t.secret === true || !isDM() ? null : between(t.a, t.b, true));

  // What the person on `side` is to the other: [{ word, tagId, key, group, tone }]
  function words(t, side, extra = []) {
    const order = GROUPS.map(([g]) => g);
    const out = [];
    Object.entries(t.tags || {}).forEach(([id, who]) => {
      const def = defOf(id, extra);
      if (!def || !who) return;
      const base = { tagId: id, group: def.group, tone: def.tone || def.group };
      if (!def.other) out.push({ ...base, key: id, word: def.label });
      else {
        if (String(who).includes(side)) out.push({ ...base, key: id, word: def.label });
        if (String(who).includes(flip(side))) out.push({ ...base, key: counterId(def), word: def.other });
      }
    });
    return out.sort((x, y) => order.indexOf(x.group) - order.indexOf(y.group));
  }
  // Every word that can be picked, as options.
  function options(extra = []) {
    const known = [...STARTERS, ...extra, ...usedCustoms().filter(c => !extra.some(x => x.id === c.id))];
    return known.flatMap(d => [{ key: d.id, word: d.label, group: d.group, def: d, holds: d.other ? 'other' : '=' },
      ...(d.other ? [{ key: counterId(d), word: d.other, group: d.group, def: d, holds: 'me' }] : [])]);
  }
  // The table's own words, those on a tie this person can see: an unused one drops off the
  // list by itself, and a word used only on the DM's secret tie never shows to a player.
  function usedCustoms() {
    const used = new Set(list().flatMap(t => Object.keys(t.tags || {})));
    return customs().filter(t => used.has(t.id));
  }
  // The table's own words as this person knows them: to a player, one said only by ties they
  // can't see isn't there, so making it again is making it.
  function known() {
    if (isDM()) return customs();
    const seen = new Set(), not = new Set();
    rows().forEach(t => Object.keys(t.tags || {}).forEach(id => (mayKnow(t) ? seen : not).add(id)));
    return customs().filter(t => seen.has(t.id) || !not.has(t.id));
  }
  // "rival", "Sworn blade", "child of", or an older role's name → { def, who: s · t · = }
  function resolve(word) {
    const w = str(word).replace(/\s+of$/i, '');
    if (!w) return null;
    const l = w.toLowerCase();
    for (const d of [...STARTERS, ...known(), ...OLD]) {
      if ([d.id, d.label.toLowerCase()].includes(l) || slug(d.label) === slug(w)) return { def: d, who: d.other ? 's' : '=' };
      if (d.other && [counterId(d), d.other.toLowerCase()].includes(l)) return { def: d, who: 't' };
    }
    const old = LEGACY[w];
    return old ? { def: defOf(old[0]), who: old[1] } : null;
  }
  // A new word, checked; an existing one is reused rather than made twice.
  function makeTag({ label, other = '', group = 'friends' }) {
    label = cap(str(label).replace(/\s+/g, ' ').slice(0, 30));
    other = cap(str(other).replace(/\s+/g, ' ').slice(0, 30));
    if (!/^[\p{L}][\p{L}\p{N} '’\-]*$/u.test(label) || (other && !/^[\p{L}][\p{L}\p{N} '’\-]*$/u.test(other))) return null;
    if (other.toLowerCase() === label.toLowerCase()) other = '';
    const twin = [...STARTERS, ...known(), ...OLD].find(d => d.label.toLowerCase() === label.toLowerCase() && str(d.other).toLowerCase() === other.toLowerCase());
    if (twin) return twin;
    return { id: `t-${slug(label) || 'tag'}${other ? `--${slug(other)}` : ''}`, label, other, ...placed(group), custom: true, fresh: true };
  }
  const shortLine = v => { const t = str(v).replace(/\s+/g, ' '); return t.length <= LINE_MAX ? t : `${t.slice(0, LINE_MAX - 1).replace(/\s+\S*$/, '')}…`; };
  const isEmpty = t => !Object.values(t.tags || {}).some(Boolean) && !Object.values(t.feel || {}).some(Boolean) && !str(t.line);

  // "Ysolde is Mira's rival and creditor." and the same from the other end.
  function says(t, side, name = shortName, extra = []) {
    const other = flip(side);
    const out = [];
    [[other, side], [side, other]].forEach(([x, y]) => {
      const w = words(t, x, extra).map(o => low(o.word));
      if (w.length) out.push(`${name(t[x])} is ${s(name(t[y]))} ${and(w)}.`);
    });
    return out;
  }
  const feelings = (t, name = shortName) => ['a', 'b'].filter(x => FEEL_SAY[t.feel?.[x]]).map(x => FEEL_SAY[t.feel[x]](name(t[x]), name(t[flip(x)])));
  // v48.5: what a row's chips already say isn't said again under them: "Theodosha is friendly to
  // Gideon" beside Friend. Mama Dung's crush being hostile still is. `shown`: a feeling drawn as a chip.
  const inLove = (t, side) => ['lover', 'spouse', 'betrothed'].some(id => t.tags?.[id]) || String(t.tags?.crush || '').includes(flip(side));
  function unsaid(t, shown = '') {
    const tones = Object.keys(t.tags || {}).filter(id => t.tags[id]).map(id => defOf(id)?.tone).concat(shown ? FEEL_TONE[shown] : []);
    const known = x => { const f = t.feel[x], tone = FEEL_TONE[f]; return f === shown || (f === 'Romantic' ? inLove(t, x) : tones.includes(tone) && tone !== 'plain') || (tone === 'warn' && tones.includes('foe')); };
    return ['a', 'b'].filter(x => FEEL_SAY[t.feel?.[x]] && !known(x)).map(x => FEEL_SAY[t.feel[x]](shortName(t[x]), shortName(t[flip(x)])));
  }
  // For the Ask box: whole sentences, full names, no secrets, whoever is asking.
  function sentences(ref, scrub = v => v) {
    const mine = rows().filter(t => sideOf(t, ref) && isOpen(t));
    return [...mine.slice(0, 14).map(t => {
      const line = str(t.line);
      return scrub([...says(t, sideOf(t, ref), nameOf), ...feelings(t, nameOf), line ? (/[.!?…]$/.test(line) ? line : `${line}.`) : ''].filter(Boolean).join(' ')).replace(/’/g, "'");
    }), ...soft(ref).filter(([n, p]) => !mine.some(t => sideOf(t, n) && sideOf(t, p) && t.feel?.[sideOf(t, n)])).slice(0, 8)
      .map(([n, p]) => scrub(FEEL_SAY.Romantic(nameOf(n), nameOf(p))))].filter(Boolean);
  }
  // A Romantic attitude names one player (npc.romanticWith) and isn't a tie; [person, player] pairs.
  function soft(ref) {
    if (typeof Utils.romanticNpcsForRoster !== 'function' || !['npc', 'player'].includes(ref.type)) return [];
    const players = CodexEntries.records('player').filter(r => r.role !== 'dm' && (ref.type === 'npc' || String(r.id) === String(ref.id)));
    return players.flatMap(r => Utils.romanticNpcsForRoster(r).filter(n => n.secret !== true && (ref.type !== 'npc' || String(n.id) === String(ref.id)))
      .map(n => [{ type: 'npc', id: String(n.id) }, { type: 'player', id: String(r.id) }]));
  }

  // --- saving ------------------------------------------------------------------------------
  // Move every older link into state.ties and off the records, in the commit that follows.
  function absorb() {
    if (!Array.isArray(state.ties)) state.ties = [];
    if (!Array.isArray(state.tieTags)) state.tieTags = [];
    state.ties = slotted(state.ties);
    const edges = legacyEdges();
    if (!edges.length) return 0;
    const now = new Date().toISOString();
    const had = new Set(state.ties.map(t => t.id));
    // A link to someone deleted since is left where it is: there is nobody to show it to.
    const alive = edges.filter(([from, to]) => recOf(from) && recOf(to) && keyOf(from) !== keyOf(to));
    const ids = new Set(alive.map(([from, to]) => frame(from, to).id));
    const merged = rows().filter(t => ids.has(t.id)).map(t => (had.has(t.id) ? t : { ...t, day: 0, by: '', at: now, updatedAt: now }));
    const byId = new Map(merged.map(t => [t.id, t]));
    state.ties = [...state.ties.map(t => byId.get(t.id) || t), ...merged.filter(t => !had.has(t.id))];
    const gone = (from, to) => ids.has(frame(from, to).id);
    PEOPLE.forEach(type => CodexEntries.records(type).forEach(r => {
      const from = { type, id: String(r.id) };
      if (Array.isArray(r.codexRelations) && r.codexRelations.length) {
        const rest = r.codexRelations.filter(x => !(isPerson(x?.target) && LEGACY[x.kind] && gone(from, x.target)));
        if (rest.length) r.codexRelations = rest; else delete r.codexRelations;
      }
      if (type === 'player') ['familyLinks', 'romanceLinks'].forEach(f => { if (Array.isArray(r[f]) && r[f].length) r[f] = r[f].filter(x => !(isPerson(x) && gone(from, x))); });
    }));
    return alive.length;
  }
  // New words, and words whose place was changed on the sheet; the caller commits.
  function keepTags(list_, now = new Date().toISOString()) {
    list_.forEach(t => {
      const where = { group: t.group, ...(t.group === 'friends' && t.asked ? { tone: t.tone } : { tone: '' }) };
      if (!customs().some(c => c.id === t.id)) state.tieTags = [...state.tieTags, { id: t.id, label: t.label, other: t.other, ...where, by: str(me()?.id), at: now }];
      else if (t.moved || (t.fresh && t.asked)) state.tieTags = state.tieTags.map(x => (x.id === t.id ? { ...x, ...where, updatedAt: now, updatedBy: str(me()?.name) } : x));
    });
  }
  // Put one tie into state; the caller commits. `was`: the row it was opened from, which goes when
  // the DM has moved it between the one everyone sees and their own.
  function write(d, fresh = [], was = '') {
    absorb();
    const f = frame(d.a, d.b);
    f.id = slotId(f.id, d.secret === true);
    const left = was && was !== f.id ? state.ties.find(t => t.id === was) : null;
    if (left) state.ties = state.ties.filter(t => t !== left);
    const at = state.ties.findIndex(t => t.id === f.id);
    const old = at >= 0 ? state.ties[at] : left;
    const tags = {};
    Object.entries(d.tags || {}).forEach(([id, who]) => { if (who && defOf(id, fresh)) tags[id] = who; });
    const feel = { a: FEELINGS.includes(d.feel?.a) ? d.feel.a : '', b: FEELINGS.includes(d.feel?.b) ? d.feel.b : '' };
    const now = new Date().toISOString();
    const row = { ...(old || {}), ...f, tags, feel, line: shortLine(d.line), secret: d.secret === true,
      day: old?.day ?? Utils.int(state.campaign.currentDay), by: old?.by ?? str(me()?.id), at: old?.at || now, updatedAt: now, updatedBy: str(me()?.name) };
    keepTags(fresh.filter(t => tags[t.id]), now);
    if (isEmpty(row)) { state.ties = state.ties.filter(t => t.id !== f.id); return null; }
    state.ties = at >= 0 ? state.ties.map((t, i) => (i === at ? row : t)) : [...state.ties, row];
    Utils.invalidateDerivedCaches?.();
    return row;
  }
  const pairName = t => `${shortName(t.a)} and ${shortName(t.b)}`;
  const DM_TIE = 'a tie only the DM sees';
  const label = (verb, t) => (t.secret ? `${verb} ${DM_TIE}` : `${verb} the tie between ${pairName(t)}`);
  const copy = t => ({ ...t, tags: { ...(t.tags || {}) }, feel: { a: '', b: '', ...(t.feel || {}) } });
  // One word, feeling or line, from outside the sheet (Pending changes, CodexRelations.change).
  // { source, target, word | tag, line, feel }: "source is target's <word>", "source feels <feel> about target".
  // `on`: the tie to change, when it isn't the saved one (139 builds one up a sentence at a time).
  function plan({ source, target, word, tag, line = '', feel = '', on = null }) {
    if (!isPerson(source) || !isPerson(target) || keyOf(source) === keyOf(target) || !recOf(source) || !recOf(target)) return null;
    const t = copy(on || between(source, target) || blank(source, target));
    const before = JSON.stringify([t.tags, t.feel, t.line]);
    const side = sideOf(t, source);
    let fresh = [];
    if (word || tag) {
      const hit = tag ? { def: tag, who: tag.other ? 's' : '=' } : resolve(word);
      if (!hit || !hit.def) return null;
      const holder = hit.who === '=' ? '=' : hit.who === 's' ? side : flip(side);
      const now = t.tags[hit.def.id];
      if (now && hit.def.other && !hit.def.mutual && now !== holder) return { contradiction: true };
      if (!(now && (now === '=' || String(now).includes(holder)))) hold(t, hit.def, holder);
      if (hit.def.fresh) fresh = [hit.def];
    }
    if (feel) { const f = FEELINGS.find(x => x.toLowerCase() === str(feel).toLowerCase()); if (!f) return null; t.feel[side] = f; }
    if (str(line)) t.line = shortLine(line);
    if (JSON.stringify([t.tags, t.feel, t.line]) === before) return null;
    return { tie: t, fresh };
  }
  async function apply(change, words_, details) {
    const p = plan(change);
    if (!p || !p.tie || !canEdit(p.tie.a, p.tie.b)) return false;
    const had = !!between(p.tie.a, p.tie.b);
    write(p.tie, p.fresh);
    await Actions.commit(words_ || label(had ? 'Changed' : 'Added', p.tie), details);
    return true;
  }
  // --- a tie someone asks for (the Ask box, 134, and the DM's queue, 135) -------------------------
  // { source, target, word, other, group, feel, line }: "source is target's <word>" or "source feels
  // <feel> about target". A word nobody has yet needs its group, or the word the other way round, to
  // count as a new tag. → { change, before, say, sig, isNew } or { why }.
  function propose(x) {
    const { source, target } = x;
    if (![source, target].every(ref => isPerson(ref) && canSee(ref) && recOf(ref).secret !== true)) return { why: 'not two people who can be tied' };
    const word = str(x.word), feel = feelingOf(x.feel) || str(x.feel), line = shortLine(x.line);
    if (!canEdit(source, target)) return { why: "a tie between two other players' characters is theirs or the DM's" };
    if (feel && !mayTouch(source)) return { why: "how another player's character feels is theirs to say" };
    let hit = null;
    if (word) {
      hit = resolve(word);
      if (!hit) {
        if (!str(x.other) && !str(x.group)) return { why: `there is no tag called "${word}", and it came without a group for a new one` };
        const def = makeTag({ label: word, other: x.other, group: x.group });
        if (!def) return { why: `"${word}" can't be a tag` };
        hit = { def, who: def.other ? 's' : '=' };
      }
    } else if (!feel) return { why: 'no tag and no feeling' };
    const change = { source, target, feel, line, ...(hit ? (hit.def.fresh ? { tag: hit.def } : { word: hit.who === 't' ? hit.def.other : hit.def.label }) : {}) };
    const p = plan(change);
    if (!p) return { why: feel && !FEELINGS.some(f => f.toLowerCase() === feel.toLowerCase()) ? `"${feel}" is not a feeling` : 'already recorded' };
    if (p.contradiction) return { why: 'they already have the opposite tie' };
    const now = between(source, target);
    const side = sideOf(p.tie, source);
    const was = [feel && now?.feel?.[side], line && str(now?.line)].filter(Boolean).join(' · ');
    const said = sayings(change).map(o => o.text);
    return { change, before: was, say: said[0].replace(/\.$/, ''), sig: [...said].sort().join(' '), isNew: !!hit?.def.fresh };
  }
  // The change alone, as sentences: [{ text, html }], the word itself in the emphasis weight.
  function sayings({ source, target, word, tag, feel }) {
    const S = shortName(source), T = shortName(target);
    const out = [];
    const hit = tag ? { def: tag, who: tag.other ? 's' : '=' } : word ? resolve(word) : null;
    const one = (x, y, w) => out.push({ text: `${x} is ${s(y)} ${low(w)}.`, html: `${esc(x)} is ${esc(s(y))} <b>${esc(low(w))}</b>.` });
    if (hit) {
      const d = hit.def, back = d.other || d.label;
      one(S, T, hit.who === 't' ? d.other : d.label);
      one(T, S, hit.who === 't' ? d.label : back);
    }
    const f = FEELINGS.find(v => v.toLowerCase() === str(feel).toLowerCase());
    if (f) { const text = FEEL_SAY[f](S, T); out.push({ text, html: esc(text) }); }
    return out;
  }
  // Two faces, the line between them, and what it says: the card both places draw.
  function suggestionHtml(change, before = '') {
    const { source, target, tag, word, feel, line } = change;
    const def = tag || (word ? resolve(word)?.def : null);
    const tone = def ? def.tone || def.group : FEEL_TONE[FEELINGS.find(v => v.toLowerCase() === str(feel).toLowerCase())] || 'plain';
    const fresh = tag && !known().some(c => c.id === tag.id);
    return `<div class="tie-card"><div class="tie-pair is-${esc(tone)}">${face(source, 60)}<i aria-hidden="true"></i>${face(target, 60)}</div>
      <div class="tie-card-say">${sayings(change).map(o => `<p>${o.html}</p>`).join('')}${line ? `<p class="is-line">${esc(line)}</p>` : ''}${before ? `<p class="is-line">Before: ${esc(before)}</p>` : ''}</div>
      ${fresh ? `<span class="tie-chip is-${esc(tone)}">New tag, under ${esc((placeOf(def) || GROUPS.find(([g]) => g === def.group))[1])}</span>` : ''}</div>`;
  }
  // The words the model may use: the starters, and the table's own that are on an open tie.
  function openWords() {
    const used = new Set(rows().filter(isOpen).flatMap(t => Object.keys(t.tags || {})));
    const clean = t => typeof AskContext === 'undefined' || [t.label, t.other].every(w => AskContext.scrub(w) === w);
    return [...STARTERS, ...customs().filter(t => used.has(t.id) && clean(t))].flatMap(d => (d.other ? [d.label, d.other] : [d.label])).map(low);
  }
  // Deleting a person takes their ties along, in the same commit (10).
  function forget(type, id) {
    if (Array.isArray(state.ties)) state.ties = state.ties.filter(t => !sideOf(t, { type, id: String(id) }));
  }

  // --- two devices ---------------------------------------------------------------------------
  // A tag or a feeling changed here and another changed there both stay.
  const mergeRecord = Store.mergeRecord;
  Store.mergeRecord = function(base, local, remote) {
    const out = mergeRecord.call(this, base, local, remote);
    if (!String(out?.id || '').startsWith('tie:') || !local || !remote) return out;
    const newer = Store.newerOf(local, remote) === 'remote' ? remote : local;
    ['tags', 'feel'].forEach(f => {
      const B = base?.[f] || {}, L = local[f] || {}, Rm = remote[f] || {}, val = {};
      new Set([...Object.keys(L), ...Object.keys(Rm)]).forEach(k => {
        const v = (L[k] || '') === (B[k] || '') ? Rm[k] : (Rm[k] || '') === (B[k] || '') ? L[k] : newer[f]?.[k];
        if (v || f === 'feel') val[k] = v || '';
      });
      out[f] = val;
    });
    return out;
  };
  // v48.7: a tie one device moved to or from the DM's own is followed there by the other device's
  // copy, so what was hidden stays hidden and what the other changed still reaches it.
  const mergeStates = Store.mergeStates;
  Store.mergeStates = function(base, local, remote) {
    const [B, L, R] = [base, local, remote].map(s => (Array.isArray(s?.ties) ? { ...s, ties: slotted(s.ties) } : s));
    if ([B, L, R].every(s => Array.isArray(s?.ties))) [[L, R], [R, L]].forEach(([mover, still]) => {
      const has = (s, id) => s.ties.some(t => t.id === id);
      B.ties.filter(good).forEach(t => {
        const to = slotId(t.id, t.secret !== true);
        if (has(mover, t.id) || !has(mover, to) || has(B, to) || !has(still, t.id) || has(still, to)) return;
        [B, still].forEach(s => { s.ties = s.ties.map(x => (x.id === t.id ? { ...x, id: to, secret: t.secret !== true } : x)); });
      });
    });
    // v48.9: no base, on a device whose last save failed. The open copy of a tie that is the DM's own on
    // the other side (the same one: it keeps the moment it was made) was hidden since.
    else if ([L, R].every(s => Array.isArray(s?.ties))) [[L, R], [R, L]].forEach(([hid, still]) => {
      const has = (s, id) => s.ties.some(t => t.id === id);
      hid.ties.filter(t => good(t) && t.secret === true && t.at).forEach(t => {
        const open = slotId(t.id, false);
        if (!has(hid, open) && !has(still, t.id)) still.ties = still.ties.map(x => (x.id === open && x.at === t.at ? { ...x, id: t.id, secret: true } : x));
      });
    });
    return mergeStates.call(this, B, L, R);
  };
  // What `t` says that `base` didn't, alone.
  const since = (base, t) => Store.mergeRecord(base, t, { ...base, tags: {}, feel: { a: '', b: '' }, line: '' });
  // Every other device shows a save's summary as it arrives.
  const cloudPayload = Store.cloudPayload;
  Store.cloudPayload = function(...args) {
    const out = cloudPayload.apply(this, args);
    if (String(out.meta?.lastChangeSummary || '').includes(DM_TIE)) out.meta.lastChangeSummary = 'updated the campaign';
    return out;
  };

  // --- on a person's sheet ---------------------------------------------------------------------
  const chip = (word, tone, extra = '') => `<span class="tie-chip is-${esc(tone)}${extra}">${esc(word)}</span>`;
  const goneWord = ref => { const r = recOf(ref); if (!r) return ''; if (ref.type === 'pc') return /^retired$/i.test(r.outcome || '') ? 'Retired' : 'Dead'; return ['Dead', 'Missing'].includes(r.status) ? r.status : ''; };
  const DM_CHIP = '<span class="tie-chip is-secret">DM only</span>';
  const editCall = (t, ref) => `Ties.edit('${esc(keyOf(ref))}','${esc(keyOf(t[flip(sideOf(t, ref))]))}'${t.secret === true ? ',true' : ''})`;
  function row(t, ref) {
    const other = flip(sideOf(t, ref)), o = t[other];
    const tags = x => words(x, other).map(w => chip(w.word, w.tone)).join('');
    const under = x => [str(x.line), inBlock(x, ref) ? '' : unsaid(x).join(' ')].filter(Boolean).map(v => `<small>${esc(v)}</small>`).join('');
    const gone = goneWord(o), own = beside(t);
    return `<div class="tie-row"><button type="button" class="tie-row-face" aria-label="Open ${esc(nameOf(o))}" onclick="CodexEntries.open('${esc(o.type)}','${esc(o.id)}')">${face(o)}</button>
      <button type="button" class="tie-row-main" onclick="${editCall(t, ref)}"><span class="tie-row-text"><span class="tie-row-top"><b>${esc(nameOf(o))}</b>${tags(t)}${gone ? chip(gone, 'plain') : ''}${t.secret ? DM_CHIP : ''}</span>
      ${under(t)}${own && !onlyFelt(own, ref) ? `<span class="tie-row-top">${DM_CHIP}${tags(own)}</span>${under(own)}` : ''}</span><span class="tie-chev" aria-hidden="true">›</span></button></div>`;
  }
  // The feelings block: how this person feels about the players' characters, or, on a
  // character's own sheet, how people feel about them.
  function felt(ref) {
    const mine = forRef(ref);
    const out = [];
    if (ref.type === 'npc') {
      mine.forEach(t => { const side = sideOf(t, ref), o = t[flip(side)]; if (o.type === 'player' && t.feel?.[side]) out.push({ other: o, feel: t.feel[side], tie: t }); });
    } else {
      mine.forEach(t => { const side = sideOf(t, ref); if (t.feel?.[flip(side)]) out.push({ other: t[flip(side)], feel: t.feel[flip(side)], tie: t }); });
      if (ref.type === 'player') {
        const r = recOf(ref);
        (Utils.romanticNpcsForRoster?.(r) || []).forEach(n => { const o = { type: 'npc', id: String(n.id) }; if (canSee(o) && !out.some(x => keyOf(x.other) === keyOf(o))) out.push({ other: o, feel: 'Romantic', party: true }); });
      }
    }
    const order = ['Romantic', 'Friendly', 'Helpful', 'Indifferent', 'Suspicious', 'Afraid', 'Hostile', 'Enemy'];
    return out.filter(x => !x.tie?.secret || !out.some(y => y !== x && y.feel === x.feel && keyOf(y.other) === keyOf(x.other)))
      .sort((x, y) => order.indexOf(x.feel) - order.indexOf(y.feel) || nameOf(x.other).localeCompare(nameOf(y.other)));
  }
  // The block already says it, so the row needn't.
  const inBlock = (t, ref) => { const side = sideOf(t, ref); const f = ref.type === 'npc' ? side : flip(side); return !!t.feel?.[f] && !t.feel?.[flip(f)] && (ref.type !== 'npc' || t[flip(side)].type === 'player'); };
  const onlyFelt = (t, ref) => inBlock(t, ref) && !words(t, 'a').length && !str(t.line);
  function sorted(ref) {
    const order = GROUPS.map(([g]) => g);
    const rank = t => { const w = words(t, flip(sideOf(t, ref)))[0]; return w ? order.indexOf(w.group) : 9; };
    // The DM's own stands in the row of the tie everyone sees (row), when there is one.
    return forRef(ref).filter(t => !onlyFelt(t, ref)).filter((t, i, all) => t.secret !== true || !all.some(x => x.id === slotId(t.id, false))).sort((x, y) => rank(x) - rank(y) || nameOf(x[flip(sideOf(x, ref))]).localeCompare(nameOf(y[flip(sideOf(y, ref))])));
  }
  function feltBlock(ref, max = 6) {
    const people = felt(ref);
    if (!people.length) return '';
    const shown = people.length > max ? people.slice(0, max) : people;
    const head = ref.type === 'npc' ? 'Feels differently about' : `How people feel about ${shortName(ref)}`;
    const sub = ref.type === 'npc' ? '' : '<p class="tie-sub">Everyone else goes by how they feel about the party.</p>';
    return `<div class="tie-felt"><h3 class="tie-h">${esc(head)}</h3>${sub}<div class="tie-felt-grid${ref.type === 'npc' ? ' is-pairs' : ''}">${shown.map(x => {
      const open = x.party ? `CodexEntries.open('${esc(x.other.type)}','${esc(x.other.id)}')` : editCall(x.tie, ref);
      return `<button type="button" class="tie-felt-one is-${esc(FEEL_TONE[x.feel])}" onclick="${open}">${face(x.other, ref.type === 'npc' ? 46 : 58)}<span><b>${esc(shortName(x.other))}</b>${chip(x.feel, FEEL_TONE[x.feel])}${x.tie?.secret ? DM_CHIP : ''}</span></button>`;
    }).join('')}</div>${people.length > shown.length ? `<button type="button" class="tie-link" onclick="Ties.page('${esc(ref.type)}','${esc(ref.id)}')">See all ${people.length} ›</button>` : ''}</div>`;
  }
  Components.tiesSection = function(ref, { keep = false } = {}) {
    ref = { type: String(ref?.type || ''), id: String(ref?.id || '') };
    if (!canSee(ref)) return '';
    const all = sorted(ref);
    const shown = all.length > SHOWN + 1 ? all.slice(0, SHOWN) : all;
    const add = `<button type="button" class="tie-add" onclick="Ties.add('${esc(ref.type)}','${esc(ref.id)}')">Add a tie</button>`;
    const more = all.length > shown.length ? `<button type="button" class="tie-btn" onclick="Ties.page('${esc(ref.type)}','${esc(ref.id)}')">See all ${all.length}</button>` : '';
    // v48.3: from three people the same ties can be a picture (138): on a phone by choice, on a desktop always.
    const pic = typeof TiesPicture === 'undefined' ? null : TiesPicture.section(ref, add, keep);
    if (pic?.html) return `<div class="tie-block is-picture" data-ties-for="${esc(keyOf(ref))}">${pic.html}</div>`;
    return `<div class="tie-block" data-ties-for="${esc(keyOf(ref))}">${feltBlock(ref)}${pic?.head || '<h3 class="tie-h">Ties</h3>'}
      ${shown.length ? `<div class="tie-rows">${shown.map(t => row(t, ref)).join('')}</div>` : ''}<div class="tie-acts">${add}${more}</div></div>`;
  };
  // Read-only, in the two editors: ties are changed on the sheet, so there is one way to do it.
  Components.tiesInEditor = function(ref) {
    if (!ref?.id) return '<p class="field-hint">Save them first, then add ties on their sheet: family, friends, rivals and debts.</p>';
    const all = sorted(ref);
    const named = all.slice(0, 4).map(t => { const o = flip(sideOf(t, ref)); const w = words(t, o)[0]; return `${shortName(t[o])}${w ? ` (${low(w.word)})` : ''}`; });
    return `<p class="field-hint" data-ties-in-editor>${all.length ? `${esc(and(all.length > 4 ? [...named, `${all.length - 4} more`] : named))}. ` : ''}Ties to other people are added and changed on ${esc(s(shortName(ref)))} sheet, under the notes.</p>`;
  };

  // --- everyone they're tied to ------------------------------------------------------------------
  // side: only one side of the picture (138), when it holds too many to open in place.
  let find = '';
  function pageHtml(ref, side = '') {
    if (side) return TiesPicture.sideList(ref, side, find);
    const all = sorted(ref);
    const want = find.toLowerCase();
    const text = t => (t ? `${words(t, flip(sideOf(t, ref))).map(w => w.word).join(' ')} ${str(t.line)}` : '');
    const hit = t => !want || `${nameOf(t[flip(sideOf(t, ref))])} ${text(t)} ${text(beside(t))}`.toLowerCase().includes(want);
    const groups = [...GROUPS, ['', 'No tag yet']].map(([g, name]) => {
      const mine = all.filter(t => ((words(t, flip(sideOf(t, ref)))[0]?.group) || '') === g && hit(t));
      return mine.length ? `<section class="tie-group"><h4 class="tie-gh is-${g || 'plain'}"><i aria-hidden="true"></i>${esc(name)}</h4><div class="tie-rows">${mine.map(t => row(t, ref)).join('')}</div></section>` : '';
    }).join('');
    return `<div class="tie-page" data-ties-page="${esc(keyOf(ref))}">${feltBlock(ref, 60)}
      ${all.length > 8 ? `<input type="search" id="tieFind" class="tie-input" placeholder="Find a name or a tag" aria-label="Find a tie" value="${esc(find)}" oninput="Ties.filter(this.value)">` : ''}
      <div data-tie-groups>${groups || `<p class="tie-sub">${want ? 'Nobody matches.' : 'No ties yet.'}</p>`}</div>
      <div class="tie-acts"><button type="button" class="tie-add" onclick="Ties.add('${esc(ref.type)}','${esc(ref.id)}')">Add a tie</button></div></div>`;
  }
  function page(type, id, side = '') {
    const ref = { type, id: String(id) };
    if (!canSee(ref)) return App.toast('That entry is not available.');
    find = '';
    Modal.open(side ? TiesPicture.sideName(side) : `${s(nameOf(ref))} ties`, pageHtml(ref, side));
  }
  function filter(v) {
    find = String(v || '');
    const box = document.querySelector('#modal [data-ties-page]');
    if (!box) return;
    const next = document.createElement('div');
    next.innerHTML = pageHtml(refOf(box.dataset.tiesPage), box.dataset.tiesSide);
    box.querySelector('[data-tie-groups]').replaceWith(next.querySelector('[data-tie-groups]'));
  }
  // Whatever is on screen follows the campaign: a save, Undo, or someone else's change.
  function refresh() {
    document.querySelectorAll('[data-ties-for]').forEach(el => {
      const html = Components.tiesSection(refOf(el.dataset.tiesFor), { keep: true });
      const next = document.createElement('div');
      next.innerHTML = html;
      if (next.firstElementChild) el.className = next.firstElementChild.className;
      if (next.firstElementChild && next.firstElementChild.innerHTML !== el.innerHTML) el.innerHTML = next.firstElementChild.innerHTML;
      else if (!next.firstElementChild) el.replaceChildren();
    });
    document.querySelectorAll('#modal [data-ties-page]').forEach(el => {
      if (el.contains(document.activeElement) && document.activeElement.id === 'tieFind') return filter(find);
      const next = document.createElement('div');
      next.innerHTML = pageHtml(refOf(el.dataset.tiesPage), el.dataset.tiesSide);
      if (next.firstElementChild.innerHTML !== el.innerHTML) el.innerHTML = next.firstElementChild.innerHTML;
    });
  }
  const renderAll = Render.all;
  Render.all = function(...args) { const out = renderAll.apply(this, args); refresh(); return out; };

  // --- the sheet: pick a person · the tie · all tags · a new tag ---------------------------------
  // One dialog with its own views. Each open sheet keeps its draft by a token, so going to
  // someone's entry and Back again finds the right one.
  const drafts = new Map();
  let token = 0;
  const box = () => document.querySelector('#modal .tie-sheet');
  const cur = () => drafts.get(box()?.dataset.draft || '') || null;
  const other = d => d.tie[flip(d.side)];
  const mine = d => d.tie[d.side];

  function lineTone(d) {
    const w = words(d.tie, flip(d.side), d.fresh)[0];
    return w ? w.tone : FEEL_TONE[d.tie.feel[d.side] || d.tie.feel[flip(d.side)]] || 'plain';
  }
  function pairHead(d) {
    const one = ref => `<button type="button" class="tie-pair-face" aria-label="Open ${esc(nameOf(ref))}" onclick="CodexEntries.open('${esc(ref.type)}','${esc(ref.id)}')">${face(ref, 60)}</button>`;
    return `<div class="tie-pair is-${esc(lineTone(d))}">${one(mine(d))}<i aria-hidden="true"></i>${one(other(d))}</div>`;
  }
  const top = (left, title) => `<div class="tie-top"><button type="button" class="tie-btn is-small" data-k="back" onclick="Ties.back()">${left}</button><h3>${esc(title)}</h3><span></span></div>`;
  const isOn = (d, o) => { const w = d.tie.tags[o.def.id]; return !!w && (o.holds === '=' || String(w).includes(o.holds === 'other' ? flip(d.side) : d.side)); };
  const tagBtn = (d, o) => `<button type="button" class="tie-opt${isOn(d, o) ? ' is-on' : ''}" aria-pressed="${isOn(d, o)}" data-k="t-${esc(o.key)}" onclick="Ties.toggle('${esc(o.key)}')">${esc(o.word)}</button>`;

  // The words already on it, then the ones this table uses most.
  function shortlist(d) {
    const all = optionsFor(d);
    const on = all.filter(o => isOn(d, o));
    const count = {};
    list().forEach(t => ['a', 'b'].forEach(x => words(t, x).forEach(w => { count[w.key] = (count[w.key] || 0) + 1; })));
    const base = ['friend', 'rival', 'ally', 'enemy', 'sibling'];
    const rest = all.filter(o => !isOn(d, o) && !o.def.old && (count[o.key] || base.includes(o.key)))
      .sort((x, y) => (count[y.key] || 0) - (count[x.key] || 0) || (base.indexOf(x.key) + 99) % 99 - (base.indexOf(y.key) + 99) % 99);
    return [...(d.keep || []).map(k => all.find(o => o.key === k)).filter(Boolean), ...on, ...rest].filter((o, i, a) => a.findIndex(x => x.key === o.key) === i).slice(0, Math.max(5, on.length));
  }
  // The offered words, plus an older or unlisted one this tie already carries.
  function optionsFor(d) {
    const opts = options(d.fresh);
    Object.keys(d.tie.tags).forEach(id => { const def = defOf(id, d.fresh); if (def && !opts.some(o => o.def.id === id)) { opts.push({ key: def.id, word: def.label, group: def.group, def, holds: def.other ? 'other' : '=' }); if (def.other) opts.push({ key: counterId(def), word: def.other, group: def.group, def, holds: 'me' }); } });
    return opts;
  }
  const mayFeel = ref => ref.type !== 'player' || isDM() || (!!recOf(ref) && App.canEditRosterProfile(recOf(ref)));
  function feelRow(d, side) {
    const x = d.tie[side], y = d.tie[flip(side)];
    if (!mayFeel(x)) return '';
    const now = d.tie.feel[side] || '';
    const party = x.type === 'npc' && y.type === 'player';
    const none = party ? 'Same as the party' : 'Not set';
    const open = d.open === side;
    const pick = v => `<button type="button" role="radio" aria-checked="${now === v}" class="tie-opt${now === v ? ' is-on' : ''}" data-k="f-${side}-${esc(v || 'none')}" onclick="Ties.feel('${side}','${esc(v)}')">${esc(v || none)}</button>`;
    return `<div class="tie-feel"><button type="button" class="tie-feel-head" aria-expanded="${open}" data-k="feel-${side}" onclick="Ties.openFeel('${side}')"><span>How ${esc(shortName(x))} feels about ${esc(shortName(y))}</span><span class="tie-feel-now">${now ? chip(now, FEEL_TONE[now]) : esc(none)}<span class="tie-chev" aria-hidden="true">${open ? '⌃' : '›'}</span></span></button>
      ${open ? `<div class="tie-opts" role="radiogroup" aria-label="How ${esc(shortName(x))} feels about ${esc(shortName(y))}">${['', ...FEELINGS].map(pick).join('')}</div>${party && recOf(x)?.attitude ? `<p class="tie-sub">The party as a whole: ${esc(recOf(x).attitude)}.</p>` : ''}` : ''}</div>`;
  }
  const placeOpts = (now, call) => PLACES.map(([id, name]) => `<button type="button" role="radio" aria-checked="${now === id}" class="tie-opt${now === id ? ' is-on' : ''}" data-k="g-${id}" onclick="${call(id)}">${esc(name)}</button>`).join('');
  // Where a word this table made goes, on any tie that says it: the tag itself changes, on Save.
  function placeRow(d, def) {
    const key = `tag:${def.id}`, open = d.open === key, now = placeOf(def);
    return `<div class="tie-feel"><button type="button" class="tie-feel-head" aria-expanded="${open}" data-k="place-${esc(def.id)}" onclick="Ties.openFeel('${esc(key)}')"><span>${esc(def.label)} goes under</span><span class="tie-feel-now">${now ? chip(now[1], def.tone) : 'Not said'}<span class="tie-chev" aria-hidden="true">${open ? '⌃' : '›'}</span></span></button>
      ${open ? `<div class="tie-opts" role="radiogroup" aria-label="${esc(def.label)} goes under">${placeOpts(now?.[0], id => `Ties.place('${esc(def.id)}','${id}')`)}</div><p class="tie-sub">Changes the tag on every tie that says ${esc([def.label, def.other].filter(Boolean).join(' or '))}.</p>` : ''}</div>`;
  }
  // The DM has both kinds for these two: the way across to the other.
  const twinOf = d => (d.slot && !d.into && !d.apart ? between(d.tie.a, d.tie.b, d.slot === slotId(d.slot, false)) : null);
  function twinRow(d) {
    const t = twinOf(d);
    if (!t) return '';
    const f = t.feel?.[d.side] || t.feel?.[flip(d.side)];
    const now = words(t, flip(d.side)).slice(0, 2).map(w => chip(w.word, w.tone)).join('') || (f ? chip(f, FEEL_TONE[f]) : '');
    return `<div class="tie-feel"><button type="button" class="tie-feel-head" data-k="twin" onclick="Ties.across()"><span>${t.secret ? 'Only the DM sees' : 'Players see'}</span><span class="tie-feel-now">${now}<span class="tie-chev" aria-hidden="true">›</span></span></button></div>`;
  }
  const madeHere = d => Object.keys(d.tie.tags).filter(id => d.tie.tags[id]).map(id => defOf(id, d.fresh)).filter(def => def?.custom);
  function editHtml(d) {
    const said = says(d.tie, d.side, shortName, d.fresh);
    const n = str(d.tie.line).length;
    const me_ = shortName(mine(d)), them = shortName(other(d));
    return `${top('Cancel', d.isNew ? 'New tie' : `${me_} and ${them}`)}${pairHead(d)}
      <h4 class="tie-q">${esc(them)} is ${esc(s(me_))}…</h4>
      <div class="tie-opts" role="group" aria-label="What ${esc(them)} is to ${esc(me_)}">${shortlist(d).map(o => tagBtn(d, o)).join('')}<button type="button" class="tie-link" data-k="all" onclick="Ties.show('tags')">All tags ›</button></div>
      ${said.length ? `<div class="tie-say">${said.map(x => `<p>${esc(x)}</p>`).join('')}</div>` : ''}
      <div class="tie-feels">${twinRow(d)}${madeHere(d).map(def => placeRow(d, def)).join('')}${feelRow(d, d.side)}${feelRow(d, flip(d.side))}</div>
      <div class="tie-field"><label for="tieLine"><span>In one line</span><small id="tieCount">${n} of ${LINE_MAX}</small></label>
        <input id="tieLine" class="tie-input" maxlength="${LINE_MAX}" value="${esc(d.tie.line)}" placeholder="What’s between them" autocomplete="off" data-k="line" oninput="Ties.line(this.value)" onfocus="Modal.keepFocusVisible(this)"></div>
      ${isDM() ? `<div class="tie-dm"><span id="tieDmLabel"><b>Only the DM sees this</b><small>${!d.apart ? 'Kept from players and the Ask box.' : d.tie.secret ? 'Put together with the DM’s own tie.' : 'Put together with the tie players see.'}</small></span><button type="button" role="switch" class="tie-switch" aria-checked="${d.tie.secret === true}" aria-labelledby="tieDmLabel" data-k="dm" onclick="Ties.secret()"><i aria-hidden="true"></i></button></div>` : ''}
      <p class="tie-err" role="alert"${d.error ? '' : ' hidden'}>${esc(d.error || '')}</p>
      <button type="button" class="tie-save" data-k="save" onclick="Ties.save()">${d.into ? 'Use this' : d.isNew ? 'Save the tie' : 'Save'}</button>
      ${d.isNew || d.into ? '' : `<button type="button" class="tie-drop" data-k="drop" onclick="Ties.remove()">Remove this tie</button>${d.tie.day ? `<p class="tie-sub is-mid">Since day ${esc(d.tie.day)}</p>` : ''}`}`;
  }
  function tagsHtml(d) {
    const want = str(d.find).toLowerCase();
    const opts = optionsFor(d).filter(o => !o.def.old || d.tie.tags[o.def.id]);
    const hit = o => !want || o.word.toLowerCase().includes(want);
    const group = (cls, name, items) => (items.length ? `<section class="tie-group"><h4 class="tie-gh is-${cls}"><i aria-hidden="true"></i>${esc(name)}</h4><div class="tie-opts">${items.map(o => tagBtn(d, o)).join('')}</div></section>` : '');
    const body = GROUPS.map(([g, name]) => group(g, name, opts.filter(o => !o.def.custom && !o.def.old && o.group === g && hit(o)))).join('')
      + group('plain', 'Made at this table', opts.filter(o => (o.def.custom || o.def.old) && hit(o)));
    const exact = opts.some(o => o.word.toLowerCase() === want);
    return `${top('‹ Back', 'Tags')}<h4 class="tie-q">${esc(shortName(other(d)))} is ${esc(s(shortName(mine(d))))}…</h4>
      <input type="search" id="tieTagFind" class="tie-input" data-k="find" placeholder="Find a tag, or type a new one" aria-label="Find a tag" autocomplete="off" value="${esc(d.find || '')}" oninput="Ties.findTag(this.value)" onfocus="Modal.keepFocusVisible(this)">
      ${body}<button type="button" class="tie-add" data-k="new" onclick="Ties.show('new')">${want && !exact ? `New tag: ${esc(cap(d.find))}` : 'New tag'}</button>`;
  }
  function newHtml(d) {
    const n = d.make;
    const them = shortName(other(d)), me_ = shortName(mine(d));
    return `${top('‹ Tags', 'New tag')}${pairHead(d)}
      <div class="tie-field"><label for="tieNewWord"><span>${esc(them)} is ${esc(s(me_))}…</span></label><input id="tieNewWord" class="tie-input" maxlength="30" data-k="word" autocomplete="off" value="${esc(n.label)}" oninput="Ties.making('label', this.value)" onfocus="Modal.keepFocusVisible(this)"></div>
      <div class="tie-field"><label for="tieNewOther"><span>and ${esc(me_)} is ${esc(s(them))}…</span></label><input id="tieNewOther" class="tie-input" maxlength="30" data-k="other" autocomplete="off" value="${esc(n.other)}" oninput="Ties.making('other', this.value)" onfocus="Modal.keepFocusVisible(this)"><p class="tie-sub">Leave it empty if it’s the same word both ways, like Friend.</p></div>
      <h4 class="tie-q" id="tieUnder">Goes under</h4><div class="tie-opts" role="radiogroup" aria-labelledby="tieUnder">${placeOpts(n.group, id => `Ties.making('group','${id}')`)}</div>
      <p class="tie-sub">Joins this campaign’s list, for everyone.</p>
      <p class="tie-err" role="alert"${d.error ? '' : ' hidden'}>${esc(d.error || '')}</p>
      <button type="button" class="tie-save" data-k="make" onclick="Ties.make()">Make the tag</button>`;
  }
  function pickHtml(d) {
    const want = str(d.find).toLowerCase();
    const tied = new Set(forRef(d.from).map(t => keyOf(t[flip(sideOf(t, d.from))])));
    const all = PEOPLE.flatMap(type => CodexEntries.records(type).map(r => ({ type, id: String(r.id) })))
      .filter(ref => keyOf(ref) !== keyOf(d.from) && canSee(ref) && canEdit(d.from, ref));
    const one = ref => { const r = recOf(ref); const sub = ref.type === 'player' ? `Played by ${r.name}` : ref.type === 'pc' ? (goneWord(ref) || 'Character') : [r.job, Utils.tidyLocation(r.location)].filter(Boolean).join(' · ');
      return `<button type="button" class="tie-pick" onclick="Ties.choose('${esc(keyOf(ref))}')">${face(ref, 40)}<span class="tie-row-text"><b>${esc(nameOf(ref))}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</span>${tied.has(keyOf(ref)) ? '<span class="tie-sub">Tied</span>' : ''}</button>`; };
    const by = (x, y) => nameOf(x).localeCompare(nameOf(y), undefined, { sensitivity: 'base' });
    let first = [];
    if (!want) {
      const near = new Set();
      try { (Utils.codexConnectionData(d.from)?.categories || []).filter(c => ['reference', 'suggestion'].includes(c.group)).forEach(c => c.items.forEach(i => { if (PEOPLE.includes(i.type)) near.add(`${i.type}:${i.id}`); })); } catch (e) { /* only a shortcut */ }
      first = all.filter(ref => near.has(keyOf(ref)) && !tied.has(keyOf(ref))).sort(by).slice(0, 5);
    }
    const seen = new Set(first.map(keyOf));
    const hits = all.filter(ref => !seen.has(keyOf(ref)) && (!want || want.split(/\s+/).every(w => `${nameOf(ref)} ${(recOf(ref).aliases || []).join(' ')} ${recOf(ref).name || ''}`.toLowerCase().includes(w)))).sort(by);
    return `${top('Cancel', 'Add a tie')}<h4 class="tie-q">Who is ${esc(shortName(d.from))} tied to?</h4>
      <input type="search" id="tieWho" class="tie-input" data-k="who" placeholder="Find a person" aria-label="Find a person" autocomplete="off" value="${esc(d.find || '')}" oninput="Ties.findWho(this.value)" onfocus="Modal.keepFocusVisible(this)">
      ${first.length ? `<section class="tie-group"><h4 class="tie-gh is-plain">Named together in the notes</h4><div class="tie-picks">${first.map(one).join('')}</div></section>` : ''}
      ${hits.length ? `<section class="tie-group">${first.length ? '<h4 class="tie-gh is-plain">Everyone</h4>' : ''}<div class="tie-picks">${hits.slice(0, 40).map(one).join('')}</div></section>` : first.length ? '' : '<p class="tie-sub">Nobody you can see is called that.</p>'}
      ${hits.length > 40 ? `<p class="tie-sub">${hits.length - 40} more. Type a name to find them.</p>` : ''}`;
  }
  const VIEWS = { pick: pickHtml, edit: editHtml, tags: tagsHtml, new: newHtml };
  const html = d => `<div class="sh-sheet tie-sheet" data-draft="${esc(d.token)}" data-view="${d.view}">${VIEWS[d.view](d)}</div>`;
  function paint(focus) {
    const el = box(), d = cur();
    if (!el || !d) return;
    const was = focus || (el.contains(document.activeElement) ? document.activeElement.dataset.k : '');
    const at = document.activeElement?.selectionStart;
    const sameView = el.dataset.view === d.view;
    el.outerHTML = html(d);
    const modal = document.getElementById('modal');
    if (!sameView && modal) modal.scrollTop = 0;
    const title = document.getElementById('modalTitle');
    if (title) title.textContent = box().querySelector('.tie-top h3')?.textContent || title.textContent;
    const next = was && box().querySelector(`[data-k="${CSS.escape(was)}"]`);
    if (next) { next.focus({ preventScroll: sameView }); if (Number.isFinite(at) && next.setSelectionRange && next.type !== 'search') try { next.setSelectionRange(at, at); } catch (e) { /* not a text box */ } if (next.type === 'search' && next.value) try { next.setSelectionRange(next.value.length, next.value.length); } catch (e) { /* older browsers */ } }
  }
  function start(d) {
    d.token = String(++token);
    drafts.set(d.token, d);
    if (drafts.size > 12) drafts.delete(drafts.keys().next().value);
    Modal.open(d.view === 'pick' ? 'Add a tie' : d.isNew ? 'New tie' : pairName(d.tie), html(d));
  }
  // `dm`: the DM's own, rather than the one everyone sees.
  function load(d, from, to, dm = false) {
    const own = between(from, to, true), t = (dm && own) || between(from, to) || own;
    const seen = t && mayKnow(t);
    d.tie = copy(seen ? t : blank(from, to));
    d.isNew = !seen;
    d.slot = seen ? t.id : ''; d.apart = null; d.base = copy(d.tie);
    d.side = sideOf(d.tie, from);
    d.was = gist(d.tie);
    d.fresh = []; d.open = ''; d.error = ''; d.find = ''; d.view = 'edit';
    d.keep = words(d.tie, flip(d.side)).map(w => w.key);
    return d;
  }
  // `line`: words to start its line with, when it has none (the Ask box, 134).
  function edit(fromKey, toKey, dm = false, line = '') {
    const from = refOf(fromKey), to = refOf(toKey);
    if (!canSee(from) || !canSee(to)) return App.toast('That entry is not available.');
    if (!canEdit(from, to)) return App.toast('Only the DM and the two players can change that tie.');
    const d = load({}, from, to, dm);
    if (line && !str(d.tie.line)) d.tie.line = shortLine(line);
    start(d);
  }
  // A tie being worked out somewhere else (139): the same sheet, handed back instead of saved.
  function draft(fromKey, toKey, tie, fresh, into) {
    const d = load({ into }, refOf(fromKey), refOf(toKey));
    d.tie = copy(tie);
    d.slot = tie.id;
    d.fresh = [...fresh];
    d.keep = words(d.tie, flip(d.side), d.fresh).map(w => w.key);
    start(d);
  }
  function add(type, id) {
    const from = { type, id: String(id) };
    if (!canSee(from)) return App.toast('That entry is not available.');
    start({ view: 'pick', from, find: '' });
  }
  function choose(key) { const d = cur(); if (!d?.from) return; load(d, d.from, refOf(key)); paint('back'); }
  function show(view) {
    const d = cur(); if (!d?.tie) return;
    d.error = '';
    if (view === 'new') { const typed = str(d.find); d.make = { label: typed && !optionsFor(d).some(o => o.word.toLowerCase() === typed.toLowerCase()) ? cap(typed) : '', other: '', group: '' }; }
    d.view = view;
    paint(view === 'new' ? 'word' : view === 'tags' ? 'back' : 'all');
  }
  const PARENT = { tags: 'edit', new: 'tags' };
  // Cancel, ‹, Escape and the phone's Back all step one view, then leave.
  function back() { const d = cur(); if (d && PARENT[d.view]) return show(PARENT[d.view]); leave(); }
  function leave() { const d = cur(); if (d) drafts.delete(d.token); if (Modal._history.length) { d && (d.view = 'done'); baseBack(); } else Modal.close(); refresh(); }
  const baseBack = Modal.back.bind(Modal);
  const baseDismiss = Modal.dismiss.bind(Modal);
  const inside = () => { const d = cur(); return !!d && !!PARENT[d.view]; };
  Modal.back = function(...args) { return inside() ? back() : baseBack(...args); };
  Modal.dismiss = function(...args) { return inside() ? back() : baseDismiss(...args); };

  function toggle(key) {
    const d = cur(); if (!d?.tie) return;
    const o = optionsFor(d).find(x => x.key === key);
    if (!o) return;
    const side = o.holds === '=' ? '=' : o.holds === 'other' ? flip(d.side) : d.side;
    if (isOn(d, o)) {
      if (d.tie.tags[o.def.id] === 'ab') d.tie.tags[o.def.id] = flip(side);
      else delete d.tie.tags[o.def.id];
    } else hold(d.tie, o.def, side);
    d.keep = [...new Set([...(d.keep || []), ...(d.view === 'edit' ? shortlist(d).map(x => x.key) : [key])])].filter((k, i, a) => d.view === 'edit' ? i < Math.max(5, a.filter(z => optionsFor(d).some(x => x.key === z && isOn(d, x))).length) : true);
    d.error = '';
    Modal.markDirty();
    if (d.view === 'tags') { d.view = 'edit'; d.find = ''; return paint(`t-${key}`); }
    paint(`t-${key}`);
  }
  function openFeel(side) { const d = cur(); if (!d) return; d.open = d.open === side ? '' : side; paint(`feel-${side}`); }
  function feel(side, value) { const d = cur(); if (!d) return; d.tie.feel[side] = FEELINGS.includes(value) ? value : ''; d.open = ''; d.error = ''; Modal.markDirty(); paint(`feel-${side}`); }
  function line(v) { const d = cur(); if (!d) return; d.tie.line = String(v || ''); const c = document.getElementById('tieCount'); if (c) c.textContent = `${str(d.tie.line).length} of ${LINE_MAX}`; Modal.markDirty(); }
  // Put the pair's other tie into this one, to look at before it's saved. `apart`: as it was.
  function take(d, twin) {
    const tie = copy(d.tie);
    d.tie = { ...blend(d.tie, twin), secret: twin.secret === true };
    d.apart = { tie, gist: gist(d.tie) };
    d.keep = [...new Set([...(d.keep || []), ...words(d.tie, flip(d.side), d.fresh).map(w => w.key)])];
  }
  function secret() {
    const d = cur(); if (!d || !isDM()) return;
    const hidden = d.tie.secret !== true;
    if (d.apart && gist(d.tie) === d.apart.gist && (d.apart.tie.secret === true) === hidden) { d.tie = d.apart.tie; d.apart = null; }
    else {
      const twin = between(d.tie.a, d.tie.b, hidden);
      d.apart = null;
      if (twin && twin.id !== d.slot) take(d, twin); else d.tie.secret = hidden;
    }
    d.error = '';
    Modal.markDirty(); paint('dm');
  }
  function across() {
    const d = cur(); if (!d || !twinOf(d)) return;
    if (gist(d.tie) !== d.was || d.fresh.length) { d.error = 'Save this one first, or cancel it.'; return paint('save'); }
    load(d, mine(d), other(d), d.slot === slotId(d.slot, false));
    paint('twin');
  }
  function findTag(v) { const d = cur(); if (!d) return; d.find = v; paint('find'); }
  function findWho(v) { const d = cur(); if (!d) return; d.find = v; paint('who'); }
  function making(k, v) { const d = cur(); if (!d?.make) return; d.make[k] = v; if (k === 'group') { d.error = ''; paint(`g-${v}`); } }
  function make() {
    const d = cur(); if (!d?.make) return;
    if (!str(d.make.label)) { d.error = `Say what ${shortName(other(d))} is first.`; return paint('word'); }
    const def = makeTag(d.make);
    if (!def) { d.error = 'Use letters, numbers, spaces and hyphens.'; return paint('word'); }
    if (!d.make.group && def.fresh) { d.error = 'Say where it goes: good terms, bad terms or one of the others.'; return paint('g-family'); }
    if (def.fresh && !d.fresh.some(x => x.id === def.id)) d.fresh.push(def);
    // A word this table already has, made again to say where it goes.
    if (def.custom && !def.fresh && d.make.group) movePlace(d, def.id, d.make.group);
    d.view = 'edit'; d.find = ''; d.error = '';
    hold(d.tie, def, def.other ? flip(d.side) : '=');
    d.keep = [def.id, ...(d.keep || [])];
    Modal.markDirty();
    paint(`t-${def.id}`);
  }
  function movePlace(d, id, to) {
    const def = defOf(id, d.fresh);
    if (!def?.custom || placeOf(def)?.[0] === to) return;
    d.fresh = [...d.fresh.filter(x => x.id !== id), { ...def, ...placed(to), moved: true }];
  }
  function place(id, to) { const d = cur(); if (!d?.tie) return; movePlace(d, id, to); d.open = ''; d.error = ''; Modal.markDirty(); paint(`place-${id}`); }
  const gist = t => JSON.stringify([t.tags, t.feel, str(t.line), t.secret === true]);
  async function save() {
    const d = cur(); if (!d?.tie || d.busy) return;
    if (isEmpty(d.tie)) { d.error = d.isNew ? 'Pick a tag, or say how they feel.' : 'Pick a tag, or say how they feel. To clear it, remove the tie.'; return paint('save'); }
    if (!canEdit(d.tie.a, d.tie.b)) return App.toast('That tie can’t be changed from here.');
    if (str(d.tie.line).length > LINE_MAX) { d.error = `Shorten the line first: it has room for ${LINE_MAX} letters.`; return paint('line'); }
    if (d.into) {
      const { into, tie, fresh } = d;
      leave();
      return into(tie, fresh);
    }
    // The open tie went while this was open, hidden or removed: only what was changed here is kept.
    if (d.slot && d.base.secret !== true && d.tie.secret !== true && !rows().some(t => t.id === d.slot)) {
      d.tie = since(d.base, d.tie);
      if (isEmpty(d.tie)) { leave(); return App.toast('That tie was changed a moment ago. Have another look.'); }
    }
    // Somebody tied them while this was open: neither goes over the other.
    const twin = d.apart || slotId(d.tie.id, d.tie.secret === true) === d.slot ? null : between(d.tie.a, d.tie.b, d.tie.secret === true);
    if (twin) { take(d, twin); d.error = 'They were given a tie a moment ago. The two are together here: have a look, then save.'; return paint('save'); }
    d.busy = true;
    const t = d.tie, fresh = d.fresh, isNew = d.isNew;
    // Only the tag's place changed: the tie itself is left as it was.
    const moved = fresh.filter(x => x.moved && t.tags[x.id]);
    if (!isNew && moved.length && gist(t) === d.was) {
      absorb(); keepTags(moved); Utils.invalidateDerivedCaches?.();
      leave();
      return Actions.commit(t.secret ? label('Changed', t) : `Changed where the tag ${and(moved.map(x => x.label))} goes`);
    }
    write(t, fresh, d.slot);
    leave();
    await Actions.commit(label(isNew ? 'Added' : 'Changed', t));
  }
  async function remove() {
    const d = cur(); if (!d?.tie || d.isNew || d.busy) return;
    d.busy = true;
    const t = d.tie;
    absorb();
    state.ties = state.ties.filter(x => x.id !== d.slot);
    Utils.invalidateDerivedCaches?.();
    leave();
    await Actions.commit(label('Removed', t));
  }

  // --- the older code's questions, answered from here ----------------------------------------------
  const KIND = { family: 'Family', heart: 'Personal', friends: 'Social', work: 'Social' };
  const factDef = d => ({ label: d.other ? `${d.label} of` : d.label, inverse: d.other ? `${d.other} of` : d.label, targets: PEOPLE, symmetric: !d.other, group: KIND[d.group], tie: true });
  function facts() {
    return list().flatMap(t => Object.entries(t.tags || {}).flatMap(([id, who]) => {
      const d = defOf(id);
      if (!d || !who || (t.secret === true && between(t.a, t.b)?.tags?.[id] === who)) return [];
      const f = (from, to) => ({ source: { ...from }, target: { ...to }, role: id, definition: factDef(d) });
      return who === '=' || !d.other ? [f(t.a, t.b)] : [...(String(who).includes('a') ? [f(t.a, t.b)] : []), ...(String(who).includes('b') ? [f(t.b, t.a)] : [])];
    }));
  }
  if (typeof CodexRelations !== 'undefined') {
    const R = CodexRelations;
    const { ship, org, quest } = R.definitions;
    const rest = { ship, org, quest };
    const people = () => Object.fromEntries(options().map(o => [o.key, o.holds === 'me'
      ? { ...factDef(o.def), label: `${o.def.other} of`, inverse: `${o.def.label} of`, inverseRole: o.def.id } : factDef(o.def)]));
    PEOPLE.forEach(type => Object.defineProperty(R.definitions, type, { configurable: true, enumerable: true, get: people }));
    const both = (x, y) => isPerson(x) && isPerson(y);
    const baseFacts = R.facts, baseChange = R.change, baseOpen = R.open, baseNo = R.contradiction;
    R.facts = function() { return [...baseFacts.call(Object.create(this, { definitions: { value: rest } })), ...facts()]; };
    R.change = async function(source, role, target, mode) {
      if (!both(source, target)) return baseChange.call(this, source, role, target, mode);
      if (!canEdit(source, target)) return App.toast('That tie can’t be changed from here.');
      if (mode === 'add') {
        const p = plan({ source, target, word: role });
        if (!p) return App.toast('That tie is already there.');
        if (p.contradiction) return App.toast('They already have the opposite tie. Change that one first.');
        return apply({ source, target, word: role });
      }
      const hit = resolve(role), t = hit && [between(source, target), between(source, target, true)].find(x => x?.tags?.[hit.def.id]);
      if (!t) return;
      const d = copy(t);
      delete d.tags[hit.def.id];
      write(d);
      return Actions.commit(label(isEmpty(d) ? 'Removed' : 'Changed', d));
    };
    R.contradiction = function(source, role, target, ...more) {
      return both(source, target) ? !!plan({ source, target, word: role })?.contradiction : baseNo.call(this, source, role, target, ...more);
    };
    R.open = function(type, id) { return PEOPLE.includes(type) ? page(type, id) : baseOpen.call(this, type, id); };
    Forms.familyConnections = Forms.romanceConnections = id => page('player', id);
  }

  // The sheet's Connections: the ties have their own section above it, so they aren't said twice.
  {
    let hiding = false;
    const TIE_KEYS = new Set(['recorded-family', 'recorded-personal', 'recorded-social']);
    const data = Utils.codexConnectionData;
    const k = i => `${i.type}:${i.id}`;
    Utils.codexConnectionData = function(ref) {
      const d = data.call(this, ref);
      if (!hiding || !d || !Array.isArray(d.categories)) return d;
      // Someone tied and dead is listed under Dead NPCs too; the tie above already names them.
      const tied = new Set(forRef(d.ref || ref).map(t => keyOf(t[flip(sideOf(t, d.ref || ref))])));
      // v48.2: the quests they gave have their own block too (61).
      const own = d.ref || ref;
      const given = new Set((state.quests || []).filter(q => QuestGivers.gave(own, q)).map(q => `quest:${q.id}`));
      const categories = d.categories.filter(c => !PEOPLE.includes(own.type) || !TIE_KEYS.has(c.key))
        .map(c => ({ ...c, items: c.items.filter(i => !given.has(k(i)) && !(c.group === 'past' && tied.has(k(i)))) })).filter(c => c.items.length);
      const keys = cs => new Set(cs.flatMap(c => c.items.filter(i => !i.alias).map(k)));
      return { ...d, categories, totalRecords: keys(categories).size, totalCategories: categories.length,
        semanticCounts: Object.fromEntries(['recorded', 'context', 'reference', 'suggestion'].map(x => [x, keys(categories.filter(c => c.semantics === x)).size])),
        currentCount: keys(categories.filter(c => c.group !== 'past')).size, pastCount: keys(categories.filter(c => c.group === 'past')).size };
    };
    const hub = Components.codexConnectionsHub;
    Components.codexConnectionsHub = function(ref, ...rest) {
      if (![...PEOPLE, 'org'].includes(ref?.type)) return hub.call(this, ref, ...rest);
      hiding = true;
      try { return hub.call(this, ref, ...rest); } finally { hiding = false; }
    };
  }

  return { GROUPS, STARTERS, OLD, LEGACY, FEELINGS, feelingOf, list, rows, forRef, between, words, says, feelings, sentences, resolve, makeTag, PLACES, placeOf, plan, apply, propose, suggestionHtml, openWords, write, absorb, forget, empty: blank,
    parts: { keyOf, refOf, sideOf, flip, unsaid, inLove, chip, goneWord, inBlock, soft, canSee, canEdit, FEEL_TONE },   // for the picture (138)
    shortName, nameOf, isOpen, options, usedCustoms, facts, face, refresh, page, filter, edit, draft, add, choose, show, back, toggle, openFeel, place, feel, line, secret, across, findTag, findWho, making, make, save, remove };
})();
