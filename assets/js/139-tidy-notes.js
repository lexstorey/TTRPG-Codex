/* web-v48.6: the notes tidy-up, part 3 of the ties (the "Codex+ ties" canvas, boards Tidy and Notes).
   Alex: "I don't want the notes under a NPC … to be stupidly long … 2 to 3 lines or so."

   A note used to be the only place to say "Sister of Brin." Now a tie says it, so the note says it
   twice. This reads a person's note a sentence at a time and works out, for each one that names
   somebody, whether their tie says it already, or could.

   - Plain rules, no AI, nothing leaves the device: it works with Alex's PC asleep.
   - read(ref) → sentences; plan(reading, choice) → what each tie would become and what's left of
     the note. Neither writes. move() is the only writer here: ties and note in one commit.
   - A sentence goes whole or stays whole, and goes by default only when nothing would be lost:
     its tag, its feeling, or its words (80 letters at most) are on the tie afterwards. One that is
     too long, that names a place or a ship too, or that several people share waits to be tapped.
   - Never offered: a sentence about someone secret in a note that isn't; another player's own notes;
     ties you can't change. A tie only the DM sees is as if it weren't there, for the DM too: it
     never says a sentence already, and nothing is moved onto it (v48.7).
   - "Leave it" is remembered on the device until that note changes.
   - The editors' notes box says "Two or three lines is plenty", and past 240 letters offers to
     save and tidy. It never stops anyone typing. */
const TidyNotes = (() => {
  'use strict';
  const esc = v => Utils.esc(v == null ? '' : String(v));
  const str = v => (v == null ? '' : String(v)).trim();
  const { keyOf, refOf, sideOf, flip, chip, canSee, canEdit, FEEL_TONE } = Ties.parts;
  const PEOPLE = ['npc', 'player', 'pc'];
  const FIELDS = { npc: ['notes'], player: ['notes'], pc: ['reason', 'notes'] };
  const LONG = 240;
  const LINE_MAX = 80;

  const recOf = ref => (PEOPLE.includes(ref?.type) ? CodexEntries.get(ref.type, ref.id) : null);
  const fieldOf = (ref, r) => FIELDS[ref.type].find(f => str(r?.[f])) || FIELDS[ref.type][0];
  const mayTidy = ref => { const r = recOf(ref); return canSee(ref) && (ref.type !== 'player' || App.canEditRosterProfile(r)); };

  // --- names ---------------------------------------------------------------------------------
  const TITLES = new Set('captain lady lord sir dame don dona doctor mr mrs ms miss old young mama papa father mother brother sister king queen prince princess master mistress admiral commodore baron count madam madame big little the'.split(' '));
  const CANON = { dr: 'doctor', capt: 'captain', cap: 'captain' };
  // Words that open a sentence with a capital and are also people's names.
  const COMMON = new Set('a an the and but or if so he she it they we you his her its their this that these those there here who what when where why how is was are were has had have does did do can could will would may might must not no yes now then once one two all any some most both each every after before since still also just only very old new young big little good bad grim grey gray black white red blue green gold silver hope grace faith joy sage rose lily ivy dawn hunter mark grant chance rich storm raven wolf fox hawk drake sky star sunny pearl ruby jade amber king queen prince widow captain doctor master mother father brother sister son daughter wife husband friend'.split(' '));
  const wordRe = /[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*['’]?/gu;
  const fold = w => { const t = w.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/’/g, "'"); return CANON[t] || t; };
  function tokens(text) {
    const out = [];
    for (const m of String(text).matchAll(wordRe)) {
      const raw = fold(m[0]), base = raw.replace(/'s?$/, '');
      out.push({ at: m.index, end: m.index + m[0].length, text: m[0], w: CANON[base] || base, own: base !== raw, cap: /^\p{Lu}/u.test(m[0]) });
    }
    return out;
  }
  let cache = null, cacheKey = '', counted = null;
  const between = (x, y) => names().ties.get(Ties.empty(x, y).id) || null;
  // Every name a note could mean: `people` by full name, alias, short name, first or last name;
  // `things` by full name. A name several people share is settled later, or not at all.
  function names() {
    const k = JSON.stringify([App.isDM(), App.currentRosterEntry()?.id || '']);
    if (cache && cacheKey === k) return cache;
    const people = new Map(), things = new Set();
    let most = 1;
    const add = (words, key, whole) => {
      if (!words.length) return;
      const w = words.join(' ');
      if (!people.has(w)) people.set(w, new Map());
      const now = people.get(w);
      now.set(key, now.get(key) || whole);
      most = Math.max(most, words.length);
    };
    PEOPLE.forEach(type => CodexEntries.records(type).forEach(r => {
      const ref = { type, id: String(r.id) };
      if (!canSee(ref)) return;
      const key = keyOf(ref);
      CodexEntries.mentions(type, r).forEach(n => add(tokens(n).map(t => t.w), key, true));
      add(tokens(Ties.shortName(ref)).map(t => t.w), key, true);
      const full = tokens(CodexEntries.name(type, r)).map(t => t.w);
      if (full.length < 2 || full[0] === 'the') return;
      if (TITLES.has(full[0]) && full.length > 2 && full[1].length > 2) add([full[1]], key, false);
      if (!TITLES.has(full[0]) && full[0].length > 2) add([full[0]], key, false);
      if (full[full.length - 1].length > 2 && full[full.length - 2] !== 'the') add([full[full.length - 1]], key, false);
    }));
    try {
      Utils.codexReferenceTargets().filter(t => !PEOPLE.includes(t.type)).forEach(t => (t.mentions || [t.name]).forEach(n => {
        const words = tokens(n).map(x => x.w);
        if (words.length && words.join('').length > 2) { things.add(words.join(' ')); most = Math.max(most, words.length); }
      }));
    } catch (e) { /* only makes it more careful */ }
    const firsts = new Set([...people.keys(), ...things].map(k => k.split(' ', 1)[0]));
    cache = { people, things, firsts, most: Math.min(most, 7), ties: new Map(Ties.rows().filter(t => t.secret !== true).map(t => [t.id, t])), own: tableWords() };
    cacheKey = k;
    return cache;
  }
  // Who and what one sentence names: [{ at, end, own, ref }] and whether it names a place or a thing.
  function spot(text, self, fixed = []) {
    const { people, things, firsts, most, own } = names();
    const list = tokens(text), found = [...fixed];
    const selfKey = self ? keyOf(self) : '';
    let other = fixed.some(f => !PEOPLE.includes(f.ref.type));
    for (let i = 0; i < list.length; i++) {
      if (!firsts.has(list[i].w) && !(list[i].w.endsWith('s') && firsts.has(list[i].w.slice(0, -1)))) continue;   // no name starts here
      if (fixed.some(f => list[i].at < f.end && list[i].end > f.at)) continue;
      let hit = null;
      for (let n = Math.min(most, list.length - i); n > 0 && !hit; n--) {
        const part = list.slice(i, i + n), last = part[n - 1];
        if (part.slice(0, -1).some(t => t.own)) continue;
        const tries = [[part.map(t => t.w).join(' '), last.own]];
        // "Eddas father", "Neds old boss": the apostrophe is often missing. Not "Fences whatever …".
        if (!last.own && last.w.length > 3 && last.w.endsWith('s') && list.slice(i + n, i + n + 3).some((t, j, a) => ROLES[t.w] || own.has(t.w) || ROLES[`${t.w} ${a[j + 1]?.w}`])) tries.push([`${part.map(t => t.w).join(' ').slice(0, -1)}`, true]);
        for (const [w, owns] of tries) {
          if (n === 1 && (!part[0].cap || (i === 0 && COMMON.has(w)))) continue;
          const who = people.get(w);
          if (who) {
            let keys = [...who].filter(([, whole]) => whole).map(([k]) => k);
            if (!keys.length) {
              // Half a name inside a bigger one is that thing's: "the Saltwind Arms".
              const near = (t, gap) => t && t.cap && !TITLES.has(t.w) && /^\s+$/.test(gap), before = list[i - 1], after = list[i + n];
              if ((!owns && near(after, text.slice(last.end, after?.at))) || (i > 1 && near(before, text.slice(before.end, part[0].at))) || before?.w === 'the') continue;
              keys = [...who.keys()];
            }
            if (keys.length > 1 && self) { const tied = keys.filter(k => k !== selfKey && between(self, refOf(k))); if (tied.length) keys = tied; }
            if (keys.length === 1) { hit = { at: part[0].at, end: last.end, own: owns, ref: refOf(keys[0]), n }; break; }
          }
          if (things.has(w) && (n > 1 || part[0].cap)) { other = true; hit = { n, thing: true }; break; }
        }
      }
      if (!hit) continue;
      if (!hit.thing) {
        const before = list[i - 1];   // "Doctor Low" where the entry says Low
        if (before && before.cap && TITLES.has(before.w) && /^\.?\s+$/.test(text.slice(before.end, hit.at)) && !found.some(f => f.end > before.at)) hit.at = before.at;
        found.push(hit);
      }
      i += hit.n - 1;
    }
    return { found: found.filter(f => PEOPLE.includes(f.ref.type)).sort((x, y) => x.at - y.at), other };
  }

  // --- sentences -------------------------------------------------------------------------------
  const SHORT = new Set('mr mrs ms dr st capt lt prof sr jr vs approx no ft'.split(' '));
  // [{ raw, gap }]: joined back together they are the note, letter for letter.
  function split(note) {
    const out = [];
    let from = 0, depth = 0, quote = false;
    const push = (end, next) => { const raw = note.slice(from, end); if (raw.trim() || out.length) out.push({ raw, gap: note.slice(end, next) }); from = next; };
    for (let i = 0; i < note.length; i++) {
      const c = note[i];
      if (c === '\n') { let j = i; while (j < note.length && /\s/.test(note[j])) j++; push(i, j); i = j - 1; depth = 0; quote = false; continue; }
      if (c === '(' || c === '“') depth++;
      else if (c === ')' || c === '”') depth = Math.max(0, depth - 1);
      else if (c === '"') quote = !quote;
      if (!/[.!?…]/.test(c)) continue;
      let end = i + 1;
      while (end < note.length && /[.!?…]/.test(note[end])) end++;
      const dots = note.slice(i, end);
      const closers = note.slice(end).match(/^[)”"’']+/)?.[0] || '';
      if (depth - (closers.match(/[)”]/g) || []).length > 0 || (quote && !closers.includes('"'))) { i = end - 1; continue; }
      const stop = end + closers.length;
      const gap = note.slice(stop).match(/^\s+/)?.[0] || '';
      if ((!gap && stop < note.length) || (/[”"’']/.test(closers) && /^\p{Ll}/u.test(note.slice(stop + gap.length)))) { i = end - 1; continue; }
      const word = note.slice(from, i).match(/([\p{L}]+)$/u)?.[1] || '';
      if (dots === '.' && (SHORT.has(word.toLowerCase()) || (word.length === 1 && /\p{Lu}/u.test(word)))) continue;
      if (/^(\.{2,}|…)/.test(dots) && /^\p{Ll}/u.test(note.slice(stop + gap.length))) { i = end - 1; continue; }
      push(stop, stop + gap.length);
      i = stop + gap.length - 1; depth = 0; quote = false;
    }
    if (from < note.length) push(note.length, note.length);
    return out.filter(p => p.raw.trim());
  }
  // Take sentences out: the bigger of the two gaps around one stays, so lines stay lines.
  function without(parts, gone) {
    const kept = [];
    const size = g => (g.match(/\n/g) || []).length;
    parts.forEach((p, i) => {
      if (!gone.has(i)) kept.push({ ...p });
      else if (kept.length && size(p.gap) > size(kept[kept.length - 1].gap)) kept[kept.length - 1].gap = p.gap;
    });
    return kept.map(p => p.raw + p.gap).join('').trim();
  }

  // --- what a sentence says ----------------------------------------------------------------------
  // What the note's own person is to the one named: a word → the tie's word.
  const ROLES = {};
  const role = (word, list, exact = true) => list.split(' ').forEach(w => { ROLES[w.replace(/_/g, ' ')] = { word, exact }; });
  role('Parent', 'parent father mother dad mum mom'); role('Child', 'child son daughter'); role('Sibling', 'sibling brother sister');
  role('Spouse', 'spouse wife husband'); role('Lover', 'lover girlfriend boyfriend partner sweetheart'); role('Ex', 'ex ex-wife ex-husband ex-lover ex-girlfriend ex-boyfriend ex-partner old_flame');
  role('Friend', 'friend pal'); role('Ally', 'ally'); role('Rival', 'rival'); role('Enemy', 'enemy foe nemesis archenemy');
  role('Boss', 'boss employer'); role('Worker', 'worker employee'); role('Mentor', 'mentor teacher tutor'); role('Student', 'student apprentice pupil');
  role('Creditor', 'creditor'); role('Debtor', 'debtor'); role('Relative', 'relative'); role('Business partner', 'business_partner');
  // The tag is near enough; the word itself is kept as the line.
  role('Cousin', 'cousin'); role('Uncle', 'uncle'); role('Aunt', 'aunt'); role('Grandparent', 'grandparent grandfather grandmother'); role('Grandchild', 'grandchild grandson granddaughter');
  role('Step-parent', 'step-parent stepfather stepmother'); role('Step-child', 'step-child stepson stepdaughter'); role('In-law', 'in-law father-in-law mother-in-law brother-in-law sister-in-law son-in-law daughter-in-law');
  role('Relative', 'nephew niece stepbrother stepsister half-brother half-sister kinsman', false);
  role('Worker', 'servant bodyguard henchman lackey bootlicker sycophant spy informant steward', false);
  const MUTUAL = new Set(['Friend', 'Ally', 'Rival', 'Enemy', 'Lover', 'Ex', 'Spouse', 'Sibling', 'Relative']);
  const FILLER = new Set('old good close great dear best longtime long-time true real sworn bitter'.split(' '));
  const PAST = new Set('former ex previous one-time onetime past'.split(' '));
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  // This table's own words ("Pact holder"), as this person can see them.
  const tableWords = () => { const m = new Map(); Ties.usedCustoms().forEach(d => { m.set(d.label.toLowerCase(), d.label); if (d.other) m.set(d.other.toLowerCase(), d.other); }); return m; };
  function roleOf(phrase, own) {
    const p = phrase.trim().replace(/^(?:(?:a|an|the|his|her|their|one of|some)\s+)+/, '').trim();
    if (!p || p.split(/\s+/).length > 4) return null;
    const words = p.split(/\s+/);
    for (let i = 0; i < words.length; i++) {
      const tail = words.slice(i).join(' ');
      const hit = own.has(tail) ? { word: own.get(tail), exact: true } : ROLES[tail];
      if (!hit) continue;
      const before = words.slice(0, i);
      if (!before.length) return hit;
      if (hit.word === 'Lover' && tail === 'partner') return null;
      if (before.some(w => PAST.has(w)) || (before.includes('old') && !['Friend', 'Ally', 'Rival', 'Enemy'].includes(hit.word))) return ['Spouse', 'Lover'].includes(hit.word) && before.length === 1 ? { word: 'Ex', exact: true } : { word: '', exact: false };
      if (before.some(w => /^(step|foster|adopted|adoptive|god|half)$/.test(w))) return { word: 'Relative', exact: false };
      return { word: hit.word, exact: hit.exact && ['Friend', 'Ally', 'Rival', 'Enemy'].includes(hit.word) && before.every(w => FILLER.has(w)) };
    }
    return null;
  }
  const ONE = "@\\d+(?:'s)?", MANY = `${ONE}(?:(?:\\s*,\\s*(?:and\\s+)?|\\s+and\\s+|\\s*&\\s*)${ONE})*`;
  // Verbs that say a tag or a feeling. me: the note's person holds the word; them: the one named does.
  const GREW = '(?:(?:has |have )?(?:come|grown|learned|learnt|begun|started) to |came to |grew to |learned to |began to )';
  const VERBS = [
    ['married to|married|wed to', { word: 'Spouse' }], ['engaged to|betrothed to', { word: 'Betrothed' }],
    ['divorced from|separated from', { word: 'Ex' }],
    ['(?:romantically )?involved with|dating|courting|sleeping with|in a relationship with', { word: 'Lover' }],
    ['in love with|has a crush on|has a thing for|has feelings for|fancies|smitten with|loves', { word: 'Crush', by: 'them' }],
    ['(?:killed|murdered|slain|executed|assassinated) by', { word: 'Killer', by: 'them' }],
    ['killed|murdered|slew|executed|assassinated', { word: 'Killer' }],
    ['works for|working for|employed by|reports to', { word: 'Worker' }], ['employs', { word: 'Boss' }],
    ['taught by|trained by|mentored by|apprenticed to', { word: 'Mentor', by: 'them' }], ['taught|trained|mentors|teaches', { word: 'Mentor' }],
    ['in debt to|owes money to', { word: 'Debtor' }], ['owes', { word: 'Debtor', tail: /^(?: (?:some |a lot of )?(?:money|gold|coin|\d[\d,]* ?(?:gp|gold|sp|silver)))/ }], ['related to', { word: 'Relative' }],
    ['friends with', { word: 'Friend' }], ['allied with|allied to', { word: 'Ally' }], ['rivals with', { word: 'Rival' }], ['enemies with', { word: 'Enemy' }],
    ["hates|loathes|despises|detests|can't stand|cannot stand", { feel: 'Hostile' }],
    ['afraid of|scared of|terrified of|frightened of|petrified of|fearful of|in fear of|lives in fear of|fears', { feel: 'Afraid' }],
    ["dislikes|distrusts|mistrusts|doesn't trust|does not trust|suspicious of|wary of", { feel: 'Suspicious' }],
    ['likes|fond of|friendly with|friendly to|friendly towards|adores', { feel: 'Friendly' }],
    // v48.15: near enough for the feeling; the words themselves are kept as the line.
    ['trusts|respects|looks up to', { feel: 'Friendly', near: true }], ['furious with|furious at|angry with|angry at|resents', { feel: 'Hostile', near: true }],
    [`${GREW}(?:trust|like|respect|admire)`, { feel: 'Friendly', near: true }], [`${GREW}(?:hate|loathe|despise|detest|resent)`, { feel: 'Hostile', near: true }],
    [`${GREW}(?:distrust|mistrust|suspect)`, { feel: 'Suspicious', near: true }], [`${GREW}fear`, { feel: 'Afraid', near: true }]
  ].map(([re, says]) => [new RegExp(`^(?:(?:really|truly|absolutely|utterly|very|deeply|also|still|now) )*(?:${re}) (${MANY})(.*)$`), says]);
  const TAIL = /^\s*(?:a lot|very much|so much|deeply|<3)?\s*$/;
  const HEDGE = /\s*(?:\((?:i think|\?+|maybe|probably|apparently|not sure)\)|[,…]?\s*\b(?:i think|maybe|probably|apparently)\b|\?+)\s*$/;
  const MAYBE = /^(?:might be|may be|possibly|probably|maybe|seems to be|apparently)\s+/;
  const DOUBT = /\b(?:not|never|no longer|isn't|wasn't|pretends?|pretending|claims?|claimed|rumou?red|supposedly|allegedly|used to|once|almost|nearly|wants?|wanted|tried|tries|if|says?|said)\b/;

  // One clause with its names as @1, @2 → { ids, word, by, feel, exact } or null.
  function clause(p, own) {
    const ids = s => [...s.matchAll(/@(\d+)/g)].map(m => Number(m[1]));
    const owned = s => /'s$/.test(s);
    for (const [re, says] of VERBS) {
      const m = p.match(re);
      if (m && says.tail && m[2].trim()) { if (says.tail.test(m[2])) return { ids: ids(m[1]), word: says.word, by: 'me', feel: '', exact: !m[2].replace(says.tail, '').trim() }; continue; }
      if (m && !owned(m[1])) return { ids: ids(m[1]), word: says.word || '', by: says.by || 'me', feel: says.feel || '', exact: !says.near && TAIL.test(m[2]) && !(says.feel && m[2].trim() === '<3') };
    }
    if (DOUBT.test(p)) return null;
    let m = p.match(new RegExp(`^(.+?) (?:of|to|for|with) (${MANY})(.*)$`));
    if (m && !owned(m[2])) { const r = roleOf(m[1], own); if (r) return { ids: ids(m[2]), word: r.word, by: 'me', feel: '', exact: r.exact && !m[3].trim() }; }
    m = p.match(new RegExp(`^(${MANY}) (.+)$`));
    if (m && owned(m[1])) {
      const all = m[2].split(/\s*(?:\/|&|\band\b)\s*/).map(x => roleOf(x, own));
      if (all.length && all[0]) return { ids: ids(m[1]), word: all[0].word, more: all.slice(1).filter(Boolean).map(r => r.word).filter(Boolean), by: 'me', feel: '', exact: all.every(r => r && r.exact) };
      const first = roleOf(m[2].split(/\s+(?:who|that|and|but|from|in|on|at|with)\b|[(]/)[0], own);
      if (first) return { ids: ids(m[1]), word: first.word, by: 'me', feel: '', exact: false };
    }
    m = p.match(new RegExp(`^(.+?)\\s*(?::|=|\\s[-–—]\\s|\\sis\\s)\\s*(${MANY})$`));
    if (m && !owned(m[2])) { const r = roleOf(m[1], own); if (r) return { ids: ids(m[2]), word: r.word, by: 'them', feel: '', exact: r.exact }; }
    m = p.match(new RegExp(`^(${MANY}) (?:is|are) (?:his|her|their) (.+)$`));
    if (m && !owned(m[1])) { const r = roleOf(m[2], own); if (r) return { ids: ids(m[1]), word: r.word, by: 'them', feel: '', exact: r.exact }; }
    return null;
  }
  const PLURAL = { siblings: 'Sibling', brothers: 'Sibling', sisters: 'Sibling', married: 'Spouse', lovers: 'Lover', friends: 'Friend', allies: 'Ally', rivals: 'Rival', enemies: 'Enemy', relatives: 'Relative',
    twins: 'Sibling', cousins: 'Cousin', related: 'Relative', 'brother and sister': 'Sibling', 'sister and brother': 'Sibling', 'husband and wife': 'Spouse', 'wife and husband': 'Spouse' };
  const LEAD = /^(?:(?:he|she|they|@0)(?:\s+(?:is|are)|'s|'re)?|is|are)\s+(?=\S)/;

  // One sentence → who it's about and what it says of each: [{ ref, word, by, feel, exact, doubt, line }]
  function understand(text, found, self) {
    const people = [];
    let shape = '', at = 0;
    const selfKey = self ? keyOf(self) : '';
    found.forEach(f => {
      const k = keyOf(f.ref);
      let n = 0;
      if (k !== selfKey) { n = people.findIndex(x => keyOf(x) === k) + 1; if (!n) n = people.push(f.ref); }
      shape += `${text.slice(at, f.at)}@${n}${f.own ? "'s" : ''}`;
      at = f.end;
    });
    shape += text.slice(at);
    if (!people.length) return { shape, facts: [] };
    const own = names().own;
    let p = shape.toLowerCase().replace(/[“”"]/g, '').replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim().replace(/@0's\b/g, 'their').replace(/[.!;,:]+$/, '').trim();
    let doubt = false;
    const hedge = () => { const q = p.replace(HEDGE, '').replace(/[.!…]+$/, '').trim(); if (q !== p) { doubt = doubt || HEDGE.test(p); p = q; } };
    hedge(); hedge();
    const said = new Map();
    const pair = p.replace(/ now$/, ''), what = 'are (?:\\w+ )?(\\w+(?: and \\w+)?)$';
    const both = pair.match(new RegExp(`^(?:@0|he|she|they) and (${MANY}) ${what}`)) || pair.match(new RegExp(`^(${MANY}) and @0 ${what}`));
    let whole = false;
    if (both && PLURAL[both[2]]) { [...both[1].matchAll(/@(\d+)/g)].forEach(m => said.set(Number(m[1]), { word: PLURAL[both[2]], by: 'me', feel: '', exact: true })); whole = true; }
    else {
      const bare = s => { let q = s.trim().replace(LEAD, ''); if (MAYBE.test(q)) { doubt = true; q = q.replace(MAYBE, ''); } return q.replace(/^and\s+/, ''); };
      const one = clause(bare(p), own);
      const parts = one && one.exact ? [[bare(p), one]] : p.split(/[;,]/).map(bare).filter(Boolean).map(c => [c, clause(c, own)]);
      whole = parts.every(([, c]) => c && c.exact);
      (whole || !one ? parts : [[p, one], ...parts]).forEach(([, c]) => { if (c) c.ids.forEach(id => { if (id && !said.has(id)) said.set(id, c); }); });
    }
    const facts = people.map((ref, i) => {
      const c = said.get(i + 1) || { word: '', by: 'me', feel: '', exact: false };
      const known = !c.word || Ties.resolve(c.word);
      return { ref, word: known ? c.word : '', more: c.more || [], by: c.by, feel: c.feel, exact: whole && c.exact && !!known && !!(c.word || c.feel), doubt, line: lineOf(text, shape, c) };
    });
    return { shape, facts };
  }
  // The sentence as a tie's line, read from both people's sheets: no "She is", and their name goes
  // only where the words are true both ways ("Grew up on the same boat as Brin").
  function lineOf(text, shape, c) {
    let line = str(text).replace(/^(?:(?:He|She|They)(?:\s+(?:is|are)|[’']s|[’']re)?|Is|Are)\s+(?=\S)/, '');
    const end = line.match(/[.!?…)]+$/)?.[0].replace(')', '') || '';
    if (/\bsame\b.*\s(?:as|with)\s@\d+[.!…]*$/i.test(shape)) line = line.replace(/\s(?:as|with)\s(?!.*\s(?:as|with)\s).*$/, '') + end;
    else if (MUTUAL.has(c.word) && /^(?:an?\s+)?[\w\s-]+?\s(?:of|to|with)\s@\d+[.!…]*$/i.test(shape) && !/\bto\b.*\bto\b/i.test(shape)) line = line.replace(/\s(?:of|to|with)\s.*$/, '').replace(/^an?\s+/i, '') + end;
    return cap(line);
  }

  // --- one note, read -------------------------------------------------------------------------
  function read(ref, draft) {
    const r = recOf(ref);
    const field = r ? fieldOf(ref, r) : FIELDS[ref.type]?.[0];
    const note = draft == null ? String(r?.[field] || '') : String(draft);
    const secret = !!r && r.secret === true;
    const parts = split(note).map(p => {
      // A linked name ([[codex:…]]) is that entry, whatever it is called now.
      let plain = '', from = 0, hidden = false;
      const fixed = [];
      CodexMentions.parse(p.raw).forEach(m => {
        plain += p.raw.slice(from, m.start);
        const name = CodexMentions.name(m), at = plain.length;
        plain += name;
        if (CodexMentions.visible(m)) fixed.push({ at, end: plain.length, own: /^['’]s?\b/.test(p.raw.slice(m.end)), ref: { type: m.type, id: String(m.id) } });
        else hidden = true;
        from = m.end;
      });
      plain += p.raw.slice(from);
      fixed.forEach(f => { if (f.own) f.end += plain.slice(f.end).match(/^['’]s?/)[0].length; });
      const { found, other } = spot(plain, r ? ref : null, fixed);
      const { shape, facts } = understand(plain, found, r ? ref : null);
      const barred = hidden || facts.some(f => {
        const them = recOf(f.ref);
        return !them || (them.secret === true && !secret) || (r && !canEdit(ref, f.ref));
      });
      return { ...p, plain, shape, facts: barred ? [] : facts, named: facts.length > 0, other };
    });
    return { ref, field, note, parts };
  }

  const STOP = new Set('a an the of to for with and or is was are were be been by in on at his her their he she they him them it its that this who as from has have had do does did so very really also just i think maybe probably apparently'.split(' '));
  const stem = w => (w.length > 4 ? w.replace(/(?:ing|ed|es|s)$/, '') : w);
  const ALSO = { related: 'relative', married: 'spouse', killed: 'killer', murdered: 'killer', executed: 'killer', assassinated: 'killer', hates: 'hostile', likes: 'friendly', fond: 'friendly', loves: 'crush', love: 'crush', owes: 'debtor', works: 'worker', spies: 'spy' };
  const bag = text => { const m = new Set(); tokens(text).forEach(t => { if (STOP.has(t.w) || /^\d+$/.test(t.w)) return; m.add(stem(t.w)); (ROLES[t.w]?.word || ALSO[t.w] || '').toLowerCase().split(' ').filter(Boolean).forEach(w => m.add(stem(w))); }); return m; };
  // How much of the sentence, names aside, the tie says already: 1 is every word of it.
  function saidBy(shape, texts) {
    const have = bag(texts.join(' '));
    const words = tokens(shape.replace(/@\d+(?:'s)?/g, ' ')).filter(x => !STOP.has(x.w)).map(x => x.w);
    const same = w => have.has(stem(w)) || (ROLES[w]?.exact && have.has(stem(ROLES[w].word.toLowerCase()))) || (ALSO[w] && have.has(stem(ALSO[w])));
    return words.length ? words.filter(same).length / words.length : 0;
  }
  const onTie = t => [str(t.line), ...['a', 'b'].flatMap(s => [...Ties.words(t, s).map(w => w.word), t.feel?.[s] || ''])];
  const toneOf = (t, side) => [FEEL_TONE[t.feel?.[side]], ...Ties.words(t, side).map(w => w.tone)].filter(Boolean);
  const join = (x, y) => (str(x) ? `${str(x).replace(/\.$/, '')}. ${str(y)}` : str(y));
  // Put one fact on one tie: { tie, state }. said: nothing to add · add · clash: it says otherwise ·
  // near: it says something close · long, full: the words don't fit its one line.
  function put(ref, f, t, shape) {
    const start = JSON.stringify([t.tags, t.feel, str(t.line)]);
    const me = sideOf(t, ref);
    let now = t, state = '';
    if (saidBy(shape, [str(t.line)]) === 1) return { tie: t, state: 'said' };
    const step = change => { const p = Ties.plan({ ...change, on: now }); if (p?.contradiction) state = 'clash'; else if (p) now = p.tie; return p; };
    let known = false;
    [f.word, ...f.more].filter(Boolean).forEach(word => {
      const [source, target] = f.by === 'them' ? [f.ref, ref] : [ref, f.ref];
      if (Ties.resolve(word)?.def.group === 'family') {   // two people are one kind of family
        const kin = [...Ties.words(now, 'a'), ...Ties.words(now, 'b')].filter(w => w.group === 'family').map(w => w.word);
        if (kin.length && !kin.includes(Ties.resolve(word).def.label)) { if (word === 'Relative') known = true; else state = 'clash'; return; }
      }
      if (word === 'Crush' && Ties.parts.inLove(now, me)) { known = true; return; }
      if (!step({ source, target, word })) known = true;
    });
    if (f.feel) {
      const tone = FEEL_TONE[f.feel], tones = toneOf(now, me), is = now.feel?.[me];
      if (tones.includes(tone) || (tone === 'ok' && tones.includes('heart')) || (tone === 'warn' && tones.includes('foe'))) known = true;
      else if (is && is !== 'Indifferent') state = 'clash';
      else step({ source: ref, target: f.ref, feel: f.feel });
    }
    if (!f.exact && !(f.doubt && known) && saidBy(shape, onTie(t)) < 1 && !state) {
      const line = join(now.line, f.line);
      if (saidBy(shape, onTie(t)) >= 0.4) state = 'near';
      else if (f.line.length > LINE_MAX) state = 'long';
      else if (line.length > LINE_MAX) state = 'full';
      now = { ...now, line: state ? (str(now.line) ? join(now.line, f.line) : f.line) : line };
    }
    return { tie: now, state: state || (JSON.stringify([now.tags, now.feel, str(now.line)]) === start ? 'said' : 'add') };
  }
  // "Sister of Brin. Hates him.": without the first, nobody knows who him is.
  const LEANS = /\b(?:him|them|her(?=\s*(?:[.,;:!?)]|$|(?:and|but|or|for|to|from|with|in|on|at|since|after|before|because|again|too|as|when|so|more|very)\b)))\b/i;
  // choice: sentence number → true or false, where someone has said. own: ties changed by hand.
  function plan(reading, choice = {}, own = new Map()) {
    const { ref, parts } = reading;
    const ties = new Map();   // key → { ref, tie, fresh, was, need }
    const gone = new Set();
    const units = parts.map((p, i) => {
      if (!p.facts.length) return { can: false, on: false, state: 'plain' };
      const tries = p.facts.map(f => {
        const k = keyOf(f.ref);
        const base = ties.get(k)?.tie || between(ref, f.ref) || Ties.empty(ref, f.ref);
        return { k, f, base, ...put(ref, f, base, p.shape) };
      });
      const state = ['clash', 'near', 'long', 'full'].find(s => tries.some(t => t.state === s)) || (tries.some(t => t.state === 'add') ? 'add' : 'said');
      const then = parts[i + 1], leans = !!then && !then.named && LEANS.test(then.plain);
      const free = !p.other && !leans && (state === 'said' || (state === 'add' && (tries.length === 1 || p.facts.every(f => f.exact))));
      const on = choice[i] == null ? free : choice[i];
      if (on) {
        gone.add(i);
        tries.forEach(t => {
          const had = ties.get(t.k), mine = own.get(t.k);
          ties.set(t.k, { ref: t.f.ref, was: had ? had.was : t.base, tie: mine ? mine.tie : t.tie, fresh: mine ? mine.fresh : [],
            need: mine ? '' : had?.need || (['clash', 'near', 'long', 'full'].includes(t.state) ? t.state : ''), said: (had ? had.said : true) && !mine && t.state === 'said' });
        });
      }
      return { can: true, on, free, state };
    });
    return { ...reading, units, ties: [...ties.values()], gone, left: without(parts, gone) };
  }

  // --- whose notes have something to tidy ------------------------------------------------------
  // "Leave it", by note as it was: { 'npc:n1': 'k3x9' }. On this device only.
  const LEFT = () => Campaign.localKey('codex-tidy-left');
  const mark = text => { let h = 5381; for (const c of str(text)) h = ((h * 33) ^ c.codePointAt(0)) >>> 0; return h.toString(36); };
  const leftAlone = () => { try { return JSON.parse(localStorage.getItem(LEFT()) || '{}') || {}; } catch (e) { return {}; } };
  const isLeft = (ref, note, all = leftAlone()) => all[keyOf(ref)] === mark(note);
  function leaveAlone(ref, note) { try { localStorage.setItem(LEFT(), JSON.stringify({ ...leftAlone(), [keyOf(ref)]: mark(note) })); } catch (e) { /* asked again next time */ } counted = null; later(); }
  // Everyone with a sentence that would go as it stands, those a tie already says first, by name: [{ ref, plan, said }]
  function todo() {
    if (counted && cache) return counted;
    names();
    const all = leftAlone();
    counted = PEOPLE.flatMap(type => CodexEntries.records(type).map(r => ({ type, id: String(r.id) })))
      .filter(ref => { const r = recOf(ref); return str(r[fieldOf(ref, r)]) && mayTidy(ref) && !isLeft(ref, r[fieldOf(ref, r)], all); })
      .map(ref => { const p = plan(read(ref)); return { ref, plan: p, said: p.units.filter(u => u.on && u.state === 'said').length }; })
      .filter(x => x.plan.gone.size)
      .sort((x, y) => (y.said ? 1 : 0) - (x.said ? 1 : 0) || Ties.nameOf(x.ref).localeCompare(Ties.nameOf(y.ref), undefined, { sensitivity: 'base' }));
    return counted;
  }
  const forget = () => { cache = null; counted = null; };

  // --- on a person's sheet ------------------------------------------------------------------------
  function noteInner(ref) {
    const r = recOf(ref);
    if (!r) return '';
    const text = FIELDS[ref.type].map(f => str(r[f])).filter(Boolean).join('\n\n');
    if (!text) return ref.type === 'npc' && !Ties.forRef(ref).length ? Utils.codexNote('No notes recorded.', { ...ref, location: r.location }) : '';
    return `${Utils.codexNote(text, { ...ref, location: r.location })}${link(ref)}`;
  }
  function link(ref) {
    if (!mayTidy(ref)) return '';
    const reading = read(ref);
    if (isLeft(ref, reading.note)) return '';
    const p = plan(reading);
    if (!p.gone.size && !(CodexMentions.plain(reading.note).length > LONG && p.units.some(u => u.can))) return '';
    return `<button type="button" class="tie-link tn-link" onclick="TidyNotes.open('${esc(ref.type)}','${esc(ref.id)}')">Tidy this note ›</button>`;
  }
  const noteHtml = ref => `<div class="tn-note" data-note-of="${esc(keyOf(ref))}">${noteInner(ref)}</div>`;

  // --- one note at a time ----------------------------------------------------------------------------
  const runs = new Map();
  let token = 0;
  const box = () => document.querySelector('#modal .tn-step');
  const cur = () => runs.get(box()?.dataset.run || '') || null;
  const stored = (ref, k) => JSON.stringify(between(ref, refOf(k)));
  // A tie changed by hand stands until somebody else changes the real one.
  function planOf(d) { d.own.forEach((o, k) => { if (o.was !== stored(d.reading.ref, k)) d.own.delete(k); }); return plan(d.reading, d.choice, d.own); }
  function load(d) { d.reading = read(refOf(d.queue[d.at])); d.choice = {}; d.own = new Map(); return d; }
  const NEED = { clash: 'Their tie says otherwise. Tap to sort it out.', near: 'Their tie says something close. Tap to put the two together.', long: 'Too long for one line. Tap to shorten it.', full: 'No room beside what’s there. Tap to shorten it.' };

  function sentences(p) {
    return p.parts.map((x, i) => {
      const u = p.units[i], text = esc(x.plain);
      const bit = u.can ? `<span role="button" tabindex="0" class="tn-bit${u.on ? ' is-on' : ''}" aria-pressed="${u.on}" data-k="s${i}" onclick="TidyNotes.tap(${i})" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();TidyNotes.tap(${i})}">${text}</span>` : text;
      return bit + (/\n/.test(x.gap) ? '<br>' : x.gap ? ' ' : '');
    }).join('');
  }
  function tieRow(t, mixed) {
    const them = sideOf(t.tie, t.ref);
    const words = Ties.words(t.tie, them, t.fresh).map(w => chip(w.word, w.tone)).join('');
    const feels = Ties.parts.unsaid(t.tie).join(' ');
    return `<button type="button" class="tn-row" data-k="t-${esc(keyOf(t.ref))}" onclick="TidyNotes.tie('${esc(keyOf(t.ref))}')">${Ties.face(t.ref, 44)}<span class="tie-row-text"><span class="tie-row-top"><b>${esc(Ties.nameOf(t.ref))}</b>${words}</span>
      ${t.need ? '' : [str(t.tie.line), feels].filter(Boolean).map(x => `<small>${esc(x)}</small>`).join('')}${t.need ? `<small class="tn-need">${esc(NEED[t.need])}</small>` : mixed && t.said ? '<small class="tn-same">No change: it’s there already.</small>' : ''}</span><span class="tie-chev" aria-hidden="true">›</span></button>`;
  }
  function heading(p) {
    const n = p.ties.length;
    if (p.ties.every(t => t.said)) return n > 1 ? 'Already on their ties' : 'Already on a tie';
    if (p.ties.every(t => !between(p.ref, t.ref))) return n > 1 ? 'Become ties' : 'Becomes a tie';
    return n > 1 ? 'Go on their ties' : 'Goes on their tie';
  }
  function stepHtml(d) {
    const p = planOf(d), ref = p.ref, r = recOf(ref), n = p.gone.size;
    const all = p.ties.length > 0 && p.ties.every(t => t.said), need = p.ties.some(t => t.need);
    const sub = d.queue.length > 1 ? `${d.at + 1} of ${d.queue.length}` : ref.type === 'npc' ? str(r?.job) : ref.type === 'pc' ? 'Character' : `Played by ${r?.name || ''}`;
    const more = p.units.some(u => u.can && !u.on);
    const go = need ? 'Look at the tie first' : `${all ? 'Take' : 'Move'} ${n > 1 ? 'them' : 'it'}${all ? ' out' : ''}`;
    return `<div class="sh-sheet tie-sheet tn-step" data-run="${esc(d.token)}">
      <div class="tie-top"><button type="button" class="tie-btn is-small" data-k="back" onclick="Modal.dismiss()">${Modal._history.length || d.nested ? '‹ Back' : 'Close'}</button><h3>Tidy the notes</h3><span></span></div>
      <div class="tn-who">${Ties.face(ref, 48)}<span><b>${esc(Ties.nameOf(ref))}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</span></div>
      <section class="tn-card"><h4>The note now</h4><p class="tn-text">${sentences(p)}</p>${more ? `<p class="tie-sub">Tap an underlined sentence to move it${n ? ' as well' : ' to a tie'}.</p>` : ''}</section>
      ${n ? `<section class="tn-card"><h4>${heading(p)}</h4><div class="tn-rows">${p.ties.map(t => tieRow(t, !all)).join('')}</div></section>
      <section class="tn-card"><h4>${p.left ? 'And the note is left as' : 'And the note'}</h4><p class="tn-text">${p.left ? esc(CodexMentions.plain(p.left)).replace(/\n+/g, '<br>') : '<span class="tn-none">Is left empty. The ties say it all.</span>'}</p></section>` : ''}
      <div class="tn-acts"><button type="button" class="tie-save" data-k="go"${n ? '' : ' disabled'} onclick="TidyNotes.move()">${n ? go : 'Move it'}</button><button type="button" class="tie-btn" data-k="leave" onclick="TidyNotes.leave()">Leave it</button></div>
      <p class="tie-sub">Nothing moves until you say so. One Undo puts it back.</p></div>`;
  }
  function paint(focus) {
    const el = box(), d = cur();
    if (!el || !d) return;
    const was = focus || (el.contains(document.activeElement) ? document.activeElement.dataset.k : '');
    el.outerHTML = stepHtml(d);
    const next = was && box().querySelector(`[data-k="${CSS.escape(was)}"]`);
    if (next) next.focus({ preventScroll: true });
  }
  function run(queue, at = 0) {
    const d = load({ token: String(++token), queue, at, nested: document.getElementById('modalBackdrop')?.classList.contains('active') });
    runs.set(d.token, d);
    if (runs.size > 8) runs.delete(runs.keys().next().value);
    Modal.open('Tidy the notes', stepHtml(d));
  }
  // Nobody given: the list. Somebody: their note alone.
  function open(type, id) {
    if (!type) return Modal.open('Tidy the notes', listHtml());
    const ref = { type, id: String(id) };
    if (!mayTidy(ref)) return App.toast('That note can’t be changed from here.');
    run([keyOf(ref)]);
  }
  const from = key => { const queue = todo().map(x => keyOf(x.ref)); run(queue, Math.max(0, queue.indexOf(key))); };
  function tap(i) {
    const d = cur(); if (!d) return;
    const u = planOf(d).units[i];
    if (!u?.can) return;
    d.choice = { ...d.choice, [i]: !u.on };
    d.reading.parts[i].facts.forEach(f => d.own.delete(keyOf(f.ref)));   // worked out again, or its words would be lost
    paint(`s${i}`);
  }
  // The tie a sentence makes, on the ties' own sheet: another tag, a shorter line. Nothing saves there.
  function tie(key) {
    const d = cur(); if (!d) return;
    const t = planOf(d).ties.find(x => keyOf(x.ref) === key);
    if (t) Ties.draft(d.queue[d.at], key, t.tie, t.fresh, (made, fresh) => { d.own.set(key, { tie: made, fresh, was: stored(refOf(d.queue[d.at]), key) }); paint(`t-${key}`); });
  }
  function next(d) {
    const ready = new Set(todo().map(x => keyOf(x.ref)));
    let i = d.at + 1;
    while (i < d.queue.length && !ready.has(d.queue[i])) i++;
    if (i < d.queue.length) { d.at = i; load(d); paint('go'); const m = document.getElementById('modal'); if (m) m.scrollTop = 0; return; }
    runs.delete(d.token);
    if (Modal._history.length) Modal.back(); else Modal.close();
  }
  function leave() {
    const d = cur(); if (!d) return;
    leaveAlone(d.reading.ref, d.reading.note);
    next(d);
  }
  const stamp = r => { r.updatedAt = new Date().toISOString(); r.updatedBy = str(App.currentRosterEntry()?.name) || str(state.settings?.playerName); };
  // The ties and the shorter note together; the caller commits.
  function apply(p) {
    p.ties.forEach(t => { if (!t.said) Ties.write(t.tie, t.fresh, t.was.id); });
    const r = recOf(p.ref);
    r[p.field] = p.left;
    stamp(r);
    Utils.invalidateDerivedCaches?.();
  }
  async function move() {
    const d = cur(); if (!d || d.busy) return;
    const p = planOf(d), r = recOf(p.ref);
    if (!p.gone.size) return;
    const stuck = p.ties.find(t => t.need);
    if (stuck) return tie(keyOf(stuck.ref));
    if (!mayTidy(p.ref)) return App.toast('That note can’t be changed from here.');
    if (String(r[p.field] || '') !== p.note) { load(d); paint('go'); return App.toast('That note was changed a moment ago. Have another look.'); }
    d.busy = true;
    apply(p);
    next(d);
    d.busy = false;
    await Actions.commit(r.secret === true ? 'Tidied the notes of a secret entry' : `Tidied ${Ties.nameOf(p.ref)}’s notes`, { sentences: p.gone.size });
  }

  // --- everyone's --------------------------------------------------------------------------------------
  function listHtml() {
    const all = todo();
    // What the button takes, or for the rest what would move.
    const words = x => [...x.plan.gone].filter(i => !x.said || x.plan.units[i].state === 'said').map(i => str(x.plan.parts[i].plain)).join(' ');
    const row = x => `<button type="button" class="tn-row" onclick="TidyNotes.from('${esc(keyOf(x.ref))}')">${Ties.face(x.ref, 40)}<span class="tie-row-text"><b>${esc(Ties.nameOf(x.ref))}</b><small>${esc(words(x))}</small></span><span class="tie-chev" aria-hidden="true">›</span></button>`;
    const said = all.filter(x => x.said), could = all.filter(x => !x.said);
    const n = said.reduce((sum, x) => sum + x.said, 0);
    return `<div class="tie-page tn-list">
      ${said.length ? `<section class="tn-group"><h4>Their tie says it already</h4><div class="tn-acts is-one"><button type="button" class="tie-save" onclick="TidyNotes.sweep()">${n > 1 ? `Take out all ${n} sentences` : 'Take it out'}</button></div><p class="tie-sub">Only what’s listed here goes. The rest of each note stays, and one Undo puts it back.</p><div class="tn-rows is-box">${said.map(row).join('')}</div></section>` : ''}
      ${could.length ? `<section class="tn-group"><h4>Could move to a tie</h4><p class="tie-sub">Tap one to see what it becomes.</p><div class="tn-rows is-box">${could.map(row).join('')}</div></section>` : ''}
      ${all.length ? '' : '<p class="tie-sub">Nothing to tidy. No note repeats what a tie says.</p>'}</div>`;
  }
  // Every sentence a tie already says, out of every note, as one change.
  async function sweep() {
    const jobs = todo().filter(x => x.said).map(x => plan(x.plan, Object.fromEntries(x.plan.units.map((u, i) => [i, u.free && u.state === 'said']))));
    if (!jobs.length) return;
    jobs.forEach(apply);
    const n = jobs.reduce((sum, p) => sum + p.gone.size, 0);
    refresh();
    await Actions.commit(`Tidied ${jobs.length} ${jobs.length === 1 ? 'note' : 'notes'}: took out what their ties already say`, { sentences: n });
  }

  // --- the Codex's front page ------------------------------------------------------------------------
  // Last in its column, so filling it in a moment later moves nothing.
  const idle = window.requestIdleCallback || (fn => setTimeout(fn, 60));
  let waiting = false, shown = 0;   // shown: what the row said last, so a repaint doesn't blink
  const homeInner = n => (n ? `<button type="button" class="ch-row" onclick="TidyNotes.open()"><span class="ch-tile" aria-hidden="true">${Components.icon?.('feather', { size: 20 }) || ''}</span><span class="ch-text"><b>Tidy the notes</b><small>${n === 1 ? '1 note could be shorter' : `${n} notes could be shorter`}</small></span><span class="ch-chev" aria-hidden="true">›</span></button>` : '');
  function fill() {
    waiting = false;
    const el = document.querySelector('[data-tidy-home]');
    if (!el) return;
    const n = todo().length;
    if (n !== shown) el.innerHTML = homeInner(n);
    el.hidden = !n;
    shown = n;
  }
  function later() { if (!waiting) { waiting = true; idle(fill, { timeout: 1500 }); } }
  function home() { later(); return `<div class="ch-card ch-tidy" data-tidy-home${shown ? '' : ' hidden'}>${homeInner(shown)}</div>`; }

  // --- the notes box in the three people's editors (board Notes) --------------------------------------------
  const BOXES = { nNotes: 'npc', rosterNotes: 'player', pcReason: 'pc' };
  const NUMBERS = ['No', 'One person is', 'Two people are', 'Three people are', 'Four people are', 'Five people are', 'Six people are', 'Seven people are', 'Eight people are', 'Nine people are'];
  const and = list => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`);
  const editing = () => { const m = document.querySelector('#modal.codex-editor'); return m ? { save: m.querySelector('.ed-footer .primary'), id: String(Modal._current?.opts?.editorRecordId || '') || (m.querySelector('.form-actions .primary, .ed-footer .primary')?.getAttribute('onclick') || '').match(/\.save\w*\('([^']*)'/)?.[1] || '' } : null; };
  function dress(source) {
    const type = BOXES[source.id], rich = source._codexRich;
    if (!type || !rich || rich.tidy) return;
    rich.tidy = true;   // on the box, not the page: Modal's Back brings the page back without its listeners
    const field = source.parentElement;
    field.querySelectorAll('.tn-hint, .tn-long').forEach(el => el.remove());
    const hint = document.createElement('span'), box = document.createElement('div');
    hint.className = 'tn-hint';
    box.className = 'tn-long';
    box.setAttribute('role', 'status');
    (field.querySelector('label') || rich.wrap).before(hint);
    rich.surface.after(box);
    let kept = false, last = null, timer = 0;
    const look = () => {
      if (!source.isConnected) return;
      const text = CodexMentions.plain(source.value).trim(), long = text.length > LONG;
      hint.textContent = long ? 'Getting long' : 'Two or three lines is plenty';
      hint.classList.toggle('is-long', long);
      rich.wrap.classList.toggle('is-long', long);
      const id = editing()?.id || '';
      const reading = long && !kept ? read({ type, id }, source.value) : null;
      const who = [...new Set((reading?.parts || []).flatMap(p => p.facts.map(f => keyOf(f.ref))))].map(k => Ties.shortName(refOf(k)));
      const say = who.length ? `${NUMBERS[who.length] || `${who.length} people are`} named here: ${and(who.length > 4 ? [...who.slice(0, 3), `${who.length - 3} more`] : who)}. Their part could sit on ${who.length > 1 ? 'ties' : 'a tie'}.` : '';
      if (say === last) return;
      last = say;
      box.hidden = !say;
      box.innerHTML = say ? `<p>${esc(say)}</p><div><button type="button" class="button secondary" data-tidy-save>Save and make ties</button><button type="button" class="button secondary" data-tidy-keep>Keep it</button></div>` : '';
    };
    box.addEventListener('click', e => {
      if (e.target.closest('[data-tidy-keep]')) { kept = true; look(); rich.surface.focus({ preventScroll: true }); }
      else if (e.target.closest('[data-tidy-save]')) {
        const ed = editing();
        if (!ed?.save) return;
        after = { type, id: ed.id, had: new Set(CodexEntries.records(type).map(r => String(r.id))) };
        ed.save.click();
      }
    });
    const soon = () => { clearTimeout(timer); timer = setTimeout(look, 180); };
    source.addEventListener('input', soon);
    source.addEventListener('change', soon);
    look();
  }
  const attach = CodexRich.attach;
  CodexRich.attach = function(source, ...rest) { const out = attach.call(this, source, ...rest); dress(source); return out; };
  // "Save and make ties": the form's own save, then this. A save that's refused leaves the form open
  // and asks for nothing.
  let after = null;
  ['npc', 'player', 'pc'].forEach(type => {
    const name = CodexEditor.kinds[type]?.save, inner = Actions[name];
    if (typeof inner !== 'function') return;
    Actions[name] = async function(...args) { try { return await inner.apply(this, args); } finally { if (after?.type === type) after = null; } };
    Actions[name]._edTracked = inner._edTracked;
  });
  const close = Modal.close;
  Modal.close = function(...args) {
    const ask = after, out = close.apply(this, args);
    if (!ask || document.querySelector('#modal.codex-editor')) return out;
    after = null;
    setTimeout(() => {
      forget();
      const r = ask.id ? CodexEntries.get(ask.type, ask.id) : CodexEntries.records(ask.type).find(x => !ask.had.has(String(x.id)));
      if (r) open(ask.type, r.id);
    }, 0);
    return out;
  };

  // --- it follows the campaign --------------------------------------------------------------------------------
  function refresh() {
    document.querySelectorAll('[data-note-of]').forEach(el => { const html = noteInner(refOf(el.dataset.noteOf)); const next_ = document.createElement('div'); next_.innerHTML = html; if (next_.innerHTML !== el.innerHTML) el.innerHTML = html; });
    const list = document.querySelector('#modal .tn-list');
    if (list) { const next_ = document.createElement('div'); next_.innerHTML = listHtml(); if (next_.firstElementChild.innerHTML !== list.innerHTML) list.innerHTML = next_.firstElementChild.innerHTML; }
    const d = cur();
    if (!d) return;
    const ref = refOf(d.queue[d.at]), r = recOf(ref);
    if (!r || !mayTidy(ref)) return next(d);
    if (String(r[d.reading.field] || '') !== d.reading.note) load(d);
    paint();
  }
  const invalidate = Utils.invalidateDerivedCaches;
  Utils.invalidateDerivedCaches = function(...args) { forget(); return invalidate.apply(this, args); };
  const back = Modal.back;
  Modal.back = function(...args) { const out = back.apply(this, args); refresh(); return out; };
  const renderAll = Render.all;
  Render.all = function(...args) { forget(); const out = renderAll.apply(this, args); refresh(); return out; };

  return { LONG, split, without, spot, understand, read, plan, todo, noteHtml, home, open, from, tap, tie, move, leave, sweep, refresh, forget };
})();
