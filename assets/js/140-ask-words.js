/* web-v48.10: capitals in what the Ask box says (Alex, 2026-12-28: "not starting with
   capitals, names, etc.").

   The model sometimes writes everything in lower case. AskWords puts the capitals back, on
   this device, whatever the model or the bridge's version does.

   AskWords.tidy(text, entries)      a capital at the start of each sentence, and names as the
                                     entries write them; the model's ** and # marks go (v48.11)
   AskWords.proposal(p, entries)     the same for the words of a suggested change
   AskWords.asksChange(q)            something to change, rather than a question (v48.14)
   AskWords.echoes(text, q, sent)    the answer only says back a number it was told (v48.20)
   AskWords.claims(text, q, names)   the answer only says the change over again, or that it is made
   AskWords.share(text, said)        how much of it was said, 0 to 1 (v48.15)

   - Names come only from the entries that were sent, so nothing new can appear here.
   - A letter is only ever raised. A capital the model wrote stays.
   - Whole names always. A first name or surname alone, and names learned from the notes
     ("Red Tide", "Sarenith", "AR"), only when the answer was written in lower case: in a
     properly written one, "covered in moss" is not Harlan Moss. */
const AskWords = (() => {
  'use strict';
  const PEOPLE = new Set(['npc', 'player', 'pc']);
  const SOLID = new Set(['npc', 'player', 'pc', 'location', 'ship', 'org', 'god', 'map', 'territory']);
  // Facts that hold a name, or a list of names.
  const NAMED = ['Location', 'Region', 'Home port', 'Given by', 'Held by', 'Character', 'Ruler', 'Controlled by', 'Chart'];
  const LISTED = ['Carries', 'Markers'];
  // v48.13: a ship's, organisation's, god's or quest's people, "Harlan Moss (dead), Brin Saltwind, and 3 more".
  const HOLDERS = ['Captain', 'Commodore', 'Crew', 'Passengers', 'Aboard', 'Leader', 'Members', 'Followers', 'Taking part', 'Against it', 'Contacts', 'We, us, the party', 'I, me, my'];
  const PROSE = ['notes', 'Date', 'Outcome', 'Reason', 'Reward', 'Relation'];
  // Capital inside a name, ordinary on their own.
  const ORDINARY = new Set(('a an the of and or in on at to for from with by is are was were be been it its he she they we you i his her their our '
    + 'this that these those there here who what where when why how which if then than so but not no yes as up out into over under after before '
    + 'again also very much many more most last next first day days night week month year day’s town city port island isle isles rock bay cove sea '
    + 'house hall inn tavern harbour harbor dock pier street road north south east west old new big little great red black white blue green gold '
    + 'silver king queen lord lady sir captain father mother brother sister son daughter uncle aunt cousin guild company crew party ship watch '
    + 'market tide bell light lighthouse lantern quest chapter session some all every each one two three').split(' '));
  // How a quest's title often opens: "Find Old Tam" is a name with something to do to it.
  const DO = 'find|help|save|rescue|kill|stop|escort|deliver|meet|hunt|steal|recover|return|bring|free|guard|protect|catch|capture|destroy|explore|investigate|defeat|raid|visit|get|take|sink|mend|follow|warn|convince|persuade';
  const DOING = new RegExp(`^(?:${DO}) (?=\\p{Lu})`, 'iu');
  // v48.15: a word a quest's title only opens with. "Find out who cracked it" isn't about Find Old Tam.
  const OPENS = new RegExp(`^(?:${DO}|search|look|retrieve|clear|repair|solve|learn|discover|avenge|win|earn|sell|make|break|reach|defend|pay|collect|open|close|lift|talk|speak)$`, 'i');
  const opens = w => OPENS.test(str(w));
  const TITLES = 'captain|commodore|admiral|lord|lady|sir|dame|mr|mrs|ms|miss|dr|doctor|professor|prince|princess|king|queen|governor|baron|baroness|count|countess|duke|duchess';
  const SMALL = /^(?:of|the|and|in|on|at|to|for|a|an|de|la|le|van|von|der|den|du|da|di|al|el|bin|ibn)$/;
  const W = '[\\p{L}\\p{N}]';
  // The character before a word, kept. A look back would be shorter, but Safari before iOS 16.4
  // can't read one, and refuses the whole file.
  const BEFORE = '(^|[^\\p{L}\\p{N}])';
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const str = v => (v == null ? '' : String(v)).trim();
  const isUp = w => /^\p{Lu}/u.test(w);

  // Raise only: a letter goes up where the name has a capital, and never comes down.
  function raise(text, name) {
    if (text.length !== name.length) return text;
    let out = '';
    for (let i = 0; i < text.length; i++) out += name[i] !== text[i] && name[i].toLowerCase() === text[i] ? name[i] : text[i];
    return out;
  }

  // --- what the entries teach -------------------------------------------------------------
  function learn(entries) {
    const phrases = new Map();   // "gull rock" → "Gull Rock"
    const parts = new Map();     // "tam" → "Tam": a person's first name or surname
    const seen = new Map();      // "saltmere" → "Saltmere": always a capital in the notes
    const low = new Set();       // words the notes write in lower case
    const solid = new Set();     // names of people, places, ships and groups, not titles
    const phrase = (raw, always, sure) => {
      let s = str(raw).replace(/\s+/g, ' ');
      if (!s || !/\p{Lu}/u.test(s)) return;
      // "The Red Tide" reads "the Red Tide" inside a sentence.
      s = s.replace(/^The (?=\p{Lu})/u, '');
      if (!always && !sure) s = s.replace(DOING, '');
      const words = s.split(' ');
      if (words.length === 1) { if (s.length > 1 && !ORDINARY.has(s.toLowerCase())) phrases.set(s.toLowerCase(), s); return; }
      // "Escort the salt barge", "The spring tide": written like a sentence, so it reads as one
      // ("you failed to escort the salt barge"). Only a name inside it counts.
      if (!always && words.slice(1).some(w => /^\p{Ll}/u.test(w) && !SMALL.test(w))) { prose(s); return; }
      phrases.set(s.toLowerCase(), s);
      if (sure) solid.add(s.toLowerCase());
    };
    const person = raw => str(raw).split(/\s+/).forEach(w => {
      w = w.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, '');
      if (w.length >= 3 && isUp(w) && !ORDINARY.has(w.toLowerCase()) && !new RegExp(`^(?:${TITLES})$`, 'i').test(w)) parts.set(w.toLowerCase(), w);
    });
    const prose = raw => {
      const s = str(raw);
      if (!s) return;
      const toks = [...s.matchAll(/[\p{L}\p{N}][\p{L}\p{N}’'-]*/gu)].map(m => {
        const before = s.slice(0, m.index);
        return { w: m[0].replace(/[’']s$/, ''), at: m.index, end: m.index + m[0].length, whole: m[0],
          start: /(^|[.!?…:;"“‘(\n])\s*$/.test(before) };
      });
      toks.forEach(t => { if (/^\p{Ll}/u.test(t.w)) low.add(t.w.toLowerCase()); });
      for (let i = 0; i < toks.length; i++) {
        if (!isUp(toks[i].w)) continue;
        let j = i;
        while (j + 1 < toks.length && isUp(toks[j + 1].w) && !toks[j + 1].start && toks[j].whole === toks[j].w && s.slice(toks[j].end, toks[j + 1].at) === ' ') j++;
        // The first word of a sentence may be any word, so a run there teaches only its tail.
        const from = toks[i].start ? i + 1 : i;
        if (j > from) phrase(toks.slice(from, j + 1).map(t => t.w).join(' '));
        else if (j === from && !toks[i].start && toks[i].w.length > 1 && !ORDINARY.has(toks[i].w.toLowerCase())) seen.set(toks[i].w.toLowerCase(), toks[i].w);
        i = j;
      }
    };
    (Array.isArray(entries) ? entries : []).forEach(e => {
      HOLDERS.forEach(k => str(e?.[k]).split(', ').filter(n => n && !/^and \d+ more$/.test(n)).forEach(n => { n = n.replace(/ \([^()]*\)$/, ''); phrase(n, true); person(n); }));
      if (!e || typeof e !== 'object' || e.type === 'today') { if (e && e.Date) prose(e.Date); return; }
      if (e.type === 'list') {   // v48.11
        if (e.names === 'none' || e.id === 'between') return;
        const who = /^people/.test(e.id);
        str(e.names).split('; ').forEach(n => { n = n.replace(who ? / \([^()]*\)$/ : / \((?:dead|missing|retired|with [^()]*)\)$/, ''); phrase(n, who); if (who) person(n); });
        return;
      }
      const names = [e.name, ...(Array.isArray(e.aliases) ? e.aliases : [])];
      names.forEach(n => { phrase(n, PEOPLE.has(e.type), SOLID.has(e.type)); if (PEOPLE.has(e.type)) person(n); });
      if (e.Character) person(e.Character);
      NAMED.forEach(k => phrase(e[k], false, true));
      LISTED.forEach(k => str(e[k]).split(',').forEach(phrase));
      (Array.isArray(e.connections) ? e.connections : []).forEach(c => phrase(str(c).replace(/\s*\([^()]*\)$/, '')));
      PROSE.forEach(k => prose(e[k]));
      (Array.isArray(e.Ties) ? e.Ties : []).forEach(prose);
    });
    low.forEach(w => { seen.delete(w); parts.delete(w); });
    // Any other title round a name ("Avenge Old Tam") gives way to the name.
    [...phrases.keys()].forEach(k => { if (!solid.has(k) && k.includes(' ') && phrases.has(k.slice(k.indexOf(' ') + 1))) phrases.delete(k); });
    return { phrases, parts, seen };
  }

  // --- putting them back -------------------------------------------------------------------
  // Not the end of a sentence: "e.g. ", "9 p.m. ", "Mr. ", or three dots.
  const NOT_END = /(?:\b(?:e\.g|i\.e|etc|vs|approx|no|st|mr|mrs|ms|dr|a\.m|p\.m)\.|\.\.\.|…)["”’)\]]*\s+$/i;
  const STARTS = /(^\s*|[.!?…]["”’)\]]*\s+|\n\s*)((?:[-*•]\s+|\d+[.)]\s+)?["“‘'(\[]*)(\p{Ll})/gu;
  const starts = (text, each) => text.replace(STARTS, (all, pre, open, ch, at) =>
    (NOT_END.test(text.slice(0, at) + pre) ? all : pre + open + each(ch)));
  function writtenLow(text) {
    let yes = false;
    starts(text, ch => { yes = true; return ch; });
    return yes;
  }

  // v48.11: the model's own marks for bold, headings and lists, which showed as they were.
  const plain = text => text.replace(/\*\*|`+/g, '').replace(/(^|[^\p{L}\p{N}_])__(?=\S)(.+?)__(?![\p{L}\p{N}_])/gu, '$1$2')
    .replace(/(^|[^\p{L}\p{N}*])\*(?=[^\s*])([^*\n]*[^\s*])\*(?![\p{L}\p{N}*])/gu, '$1$2')
    .replace(/^[ \t]*#{1,6}[ \t]+/gm, '').replace(/^([ \t]*)[-*][ \t]+(?=\S)/gm, '$1• ').replace(/[ \t]+$/gm, '');

  function tidy(text, entries) {
    let s = text == null ? '' : plain(String(text));
    if (!s.trim() || /\[\[codex:/.test(s)) return s;
    const { phrases, parts, seen } = learn(entries);
    const lowered = writtenLow(s);
    const list = [...phrases.keys()].filter(k => lowered || k.includes(' ')).sort((a, b) => b.length - a.length);
    if (list.length) {
      s = s.replace(new RegExp(`${BEFORE}(${list.map(esc).join('|')})(?!${W})`, 'giu'), (_m, b, m) => b + raise(m, phrases.get(m.toLowerCase()) || m));
    }
    if (lowered) {
      s = s.replace(/(^|[^\p{L}\p{N}’'-])(\p{Ll}[\p{L}\p{N}]*)(?![\p{L}\p{N}])/gu, (_m, b, w, at) => {
        const name = parts.get(w);
        // "the moss", "a reed": the thing, not the person.
        if (name && !/\b(?:a|an|the|some|this|that)\s+$/i.test(s.slice(0, at + b.length))) return b + name;
        return b + (seen.get(w) || w);
      });
      s = s.replace(new RegExp(`${BEFORE}(${TITLES})(?=\\.? \\p{Lu})`, 'gu'), (_m, b, m) => b + m[0].toUpperCase() + m.slice(1));
      s = s.replace(/(^|[^\p{L}\p{N}.’'-])i(?=$|[’'\s,;:!?)])/gu, '$1I');
    }
    return starts(s, ch => ch.toUpperCase());
  }

  // A suggested change's own words. Values that must match a list, a place or an entry are
  // spelled by 135 when it checks them, so they are left alone here.
  const first = v => v.replace(/^(\s*["“‘(]*)(\p{Ll})/u, (_m, pre, ch) => pre + ch.toUpperCase());
  const personName = (v, entries) => (/\p{Lu}/u.test(v) ? tidy(v, entries) : v.split(' ').map((w, i) => (i && SMALL.test(w) ? w : first(w))).join(' '));
  function proposal(p, entries) {
    if (!p || typeof p !== 'object') return p;
    const out = { ...p };
    const t = v => (typeof v === 'string' ? tidy(v, entries) : v);
    const field = str(p.field).toLowerCase();
    out.why = t(p.why);
    if (p.line != null) out.line = t(p.line);
    if (['notes', 'note', 'job', 'role'].includes(field)) out.value = t(p.value);
    if (p.fields && typeof p.fields === 'object') {
      out.fields = { ...p.fields };
      ['title', 'notes', 'job', 'race'].forEach(k => { if (k in out.fields) out.fields[k] = t(out.fields[k]); });
      ['name', 'giver'].forEach(k => { if (typeof out.fields[k] === 'string') out.fields[k] = personName(out.fields[k], entries); });
    }
    return out;
  }

  // --- a change asked for (v48.14) ------------------------------------------------------------
  // The model is told never to say a change was made, and says it anyway: "Pell the Fence has moved
  // to Atlantis." with nothing changed and no card. 134 leaves such an answer out.
  const ASKING = /^\W*(?:who|whom|whose|which|what|when|where|why|how|whats|whos|do|does|did|is|are|was|were|am|has|have|had|can|could|will|would|should|shall|may|might|any|anyone|anything|tell|list|name|describe|show|explain|summari[sz]e|remind|find|compare|count)\b/i;
  const ORDER = /^\W*(?:please\s+)?(?:(?:can|could|would|will)\s+you\s+(?:please\s+)?)?(?:make|do(?=\s+\d)|set|change|add|move|mark|record|update|rename|put|remove|delete|note|write|create|turn|switch|take|give|log|clear|repair|fix|patch)\b/i;
  const ordered = q => ORDER.test(str(q));
  const asksChange = q => ordered(q) || !(/\?["”’)\s]*$/.test(str(q)) || ASKING.test(str(q)));
  const words = s => str(s).toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) || [];
  const SAID = new Set(('about also been below campaign change changed check codex entries entry from have into listed location marked moved note noted notes '
    + 'party record recorded role said saved says states status suggested suggestion that their them there they this updated were will with would').split(' '));
  // "moved" and "move", "deleted" and "delete".
  const alike = (a, b) => { const [s, l] = a.length < b.length ? [a, b] : [b, a]; return l.startsWith(s.slice(0, Math.max(4, s.length - 2))); };
  // Nothing in it that the question, the names in it and the change itself don't say already.
  const NOT = /\b(?:not|never|cannot|unable)\b|n[’']t\b|\bno\b(?! longer)/i;   // "I can't delete an entry" is an answer
  const refuses = (text, q) => NOT.test(str(text)) && !NOT.test(q);
  // `anyway`: even when it says no ("not listed as siblings", beside the card that makes them so).
  function repeats(text, said, anyway = false) {
    if (!anyway && refuses(text, said.join(' '))) return false;
    const have = words(said.join(' '));
    return words(text).every(w => SAID.has(w) || have.some(h => alike(w, h)));
  }
  const DONE = /^\W*(?:done|added|noted|updated|recorded|changed|moved|saved)\b|\b(?:now|no longer|(?:has|have|had|is|are|was|were) (?:been |now )?(?:changed|updated|moved|added|marked|set|recorded|noted|saved|removed|deleted|joined|become|tagged|tied)|(?:has|have) been (?:made|given|paid|turned)|changed from|suggested)\b/i;
  const claims = (text, q, names = []) => repeats(text, [q, ...names]) || (DONE.test(str(text)) && !refuses(text, str(q)));

  // v48.20: "Hull hurt 20" → "The ship's hull has been damaged, reducing its integrity by 20
  // points." Told a number and saying it back, when nothing that was sent has it, is only an echo.
  function echoes(text, q, sent = []) {
    const nums = s => str(s).match(/\d[\d,]*/g)?.map(n => n.replace(/\D/g, '')) || [], known = nums(JSON.stringify(sent));
    return !refuses(text, str(q)) && nums(q).some(n => nums(text).includes(n) && !known.includes(n));
  }

  // v48.15: how much of `text` was said, 0 to 1: its telling words that are in `said` too. A new
  // entry came back with facts nobody gave ("known for her intricate glasswork").
  const LITTLE = new Set(('the and for with from was were are has have had who that this these those they them their his her its she him you your our '
    + 'not but into about been being also will would can could may might must than then there here very some any all one two').split(' '));
  const telling = s => (str(s).toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || []).filter(w => !LITTLE.has(w));
  const same = (a, b) => (Math.min(a.length, b.length) < 4 ? a === b || a === `${b}s` || b === `${a}s` : alike(a, b));
  function share(text, said) {
    const have = telling([].concat(said).join(' ')), t = telling(text);
    return t.length ? t.filter(w => have.some(h => same(w, h))).length / t.length : 0;
  }

  return { tidy, proposal, asksChange, ordered, repeats, claims, echoes, share, opens, _learn: learn };
})();
