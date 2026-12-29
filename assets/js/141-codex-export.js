/* web-v48.17: the Codex as one text file (Settings › Backups and sync).

   For reading, printing, or giving to Claude beside the session logs, so its suggestions use the
   names and fields the Codex already has.

   CodexExport.text()       every entry, one line each, and who is what to whom
   CodexExport.names()      names, other names and roles only, to spell a transcript by
   CodexExport.download(k)  'all' or 'names', as a file

   Everyone gets the same file, the DM included: the Codex as a player who has been told nothing
   sees it. It is built inside AskContext._asNobody, and anything with secret === true is left out
   again here. Only the fields named below are read, so a field added later (a password, a DM's
   note) stays out until somebody lists it. Never list one that holds DM-only text.

   Text goes in as it was typed. AskContext.scrub() would put "someone" where a public note names a
   secret entry; in a file a player reads, that gap would say there is one. The app shows them the
   same words. */
const CodexExport = (() => {
  'use strict';

  const str = v => (v == null ? '' : String(v)).replace(/\s+/g, ' ').trim();
  const plain = v => str(typeof CodexMentions !== 'undefined' ? CodexMentions.plain(String(v || '')) : v);
  const nameOf = (type, r) => plain(CodexEntries.name(type, r)) || str(r.title) || 'Untitled';

  // Type, heading, [field, label] in order, and the fields its notes are kept in.
  const SECTIONS = [
    { type: 'player', head: 'Player characters', fields: [], prose: [] },
    { type: 'pc', head: 'Past characters (dead or retired)', fields: [['charClass', 'Class'], ['level', 'Level'], ['outcome', 'Outcome'], ['reason', 'Reason']], prose: ['notes'] },
    { type: 'npc', head: 'People', fields: [['job', 'Role'], ['race', 'Race'], ['status', 'Status'], ['attitude', 'Attitude'], ['location', 'Location']], prose: ['notes'], brief: 'job' },
    { type: 'location', head: 'Places', fields: [['kind', 'Kind'], ['region', 'Region']], prose: ['summary', 'notes'], brief: 'kind' },
    { type: 'ship', head: 'Ships', fields: [['status', 'Status'], ['relation', 'Relation'], ['homePort', 'Home port']], prose: ['notes'] },
    { type: 'org', head: 'Organisations', fields: [['location', 'Location']], prose: ['notes'] },
    { type: 'god', head: 'Gods', fields: [['domains', 'Domains'], ['favour', 'Favour']], prose: ['description', 'notes'] },
    { type: 'quest', head: 'Quests', fields: [['status', 'Status'], ['location', 'Location'], ['giver', 'Given by'], ['reward', 'Reward'], ['createdDay', 'Started on day'], ['completedDay', 'Finished on day']], prose: ['notes'] },
    { type: 'event', head: 'Events', fields: [['day', 'Campaign day'], ['completed', 'Done']], prose: ['notes'] },
    { type: 'playerItem', head: 'Items people carry', fields: [['type', 'Kind'], ['rarity', 'Rarity'], ['qty', 'Quantity'], ['owner', 'Held by']], prose: ['note'], unnamed: true },
    { type: 'loot', head: 'Ship loot', fields: [['type', 'Kind'], ['rarity', 'Rarity'], ['qty', 'Quantity']], prose: ['note'], unnamed: true },
    { type: 'handout', head: 'Handouts', fields: [], prose: ['notes'], unnamed: true }
  ];

  const open = (type, r) => !!r && r.id != null && r.secret !== true && !(type === 'player' && r.role === 'dm') && CodexEntries.visible(type, r);
  const rowsOf = type => CodexEntries.records(type).filter(r => open(type, r)).sort((a, b) => nameOf(type, a).localeCompare(nameOf(type, b)));
  const aliases = (type, r) => {
    const own = nameOf(type, r).toLowerCase();
    return [...new Set((Array.isArray(r.aliases) ? r.aliases : []).map(plain))].filter(a => a && a.toLowerCase() !== own);
  };
  const dateOf = day => { try { return Number.isFinite(Number(day)) && day !== '' && day != null ? Calendar.formatAR(Number(day)) : ''; } catch (e) { return ''; } };

  function holder(owner) {
    const p = Utils.rosterForRomanticWith(owner) || (state.roster || []).find(r => r && r.role !== 'dm' && String(r.id) === String(owner));
    if (p) return nameOf('player', p);
    return str(owner).toLowerCase() === 'party' ? 'the party' : str(owner);
  }
  function value(type, r, key) {
    const v = r[key];
    if (type === 'quest' && key === 'giver') return plain(CodexEntries.giverName(r));
    if (key === 'owner') return holder(v);
    if (key === 'completed') return v ? 'yes' : '';
    if (key === 'qty') return Number(v) > 1 ? String(v) : '';
    if (type === 'event' && key === 'day') return dateOf(v) && dateOf(v) !== `Day ${v}` ? `${v} (${dateOf(v)})` : str(v);
    if (type === 'npc' && key === 'attitude' && v === 'Romantic') {
      const p = Utils.rosterForRomanticWith(r.romanticWith);
      if (p) return `Romantic, with ${nameOf('player', p)}`;
    }
    const s = Array.isArray(v) ? v.map(plain).filter(Boolean).join(', ') : plain(v);
    return s === 'Unknown' ? '' : s;
  }

  // A ship's captain and crew, an organisation's leader and members and so on, by their own word.
  function partsOf(parts, key) {
    const out = new Map();
    (parts.get(key) || []).forEach(p => {
      const at = p.key.indexOf(':'), type = p.key.slice(0, at), r = CodexEntries.get(type, p.key.slice(at + 1));
      if (!open(type, r)) return;
      if (!out.has(p.label)) out.set(p.label, []);
      out.get(p.label).push(nameOf(type, r));
    });
    return [...out].map(([label, names]) => `${label}: ${names.join(', ')}`);
  }

  function line(section, r, parts) {
    const { type } = section;
    const also = aliases(type, r);
    const bits = [
      also.length ? `Also known as: ${also.join(', ')}` : '',
      ...section.fields.map(([key, label]) => { const v = value(type, r, key); return v ? `${label}: ${v}` : ''; }),
      type === 'npc' && r.pirateLord ? 'Pirate lord: yes' : '',
      type === 'npc' && r.council === true && r.councilAllegiance ? `Council allegiance: ${str(r.councilAllegiance)}` : '',
      ...partsOf(parts, `${type}:${r.id}`)
    ];
    const notes = section.prose.map(k => plain(r[k])).filter(Boolean).join(' ');
    return `- **${nameOf(type, r)}**${bits.concat(notes ? `Notes: ${notes}` : '').filter(Boolean).map(b => ` · ${b}`).join('')}`;
  }

  // One line a pair: "Mira Saltwind & Kit Saltwind: Mira Saltwind is the parent."
  function tieLines() {
    if (typeof Ties === 'undefined') return [];
    const known = new Map([...Ties.OLD, ...(state.tieTags || []), ...Ties.STARTERS].map(t => [t.id, t]));
    const who = ref => { const r = CodexEntries.get(ref.type, ref.id); return nameOf(ref.type, r) + (ref.type === 'pc' ? ' (past character)' : ''); };
    return Ties.list().filter(t => Ties.isOpen(t)).map(t => {
      const a = who(t.a), b = who(t.b);
      const words = Object.entries(t.tags || {}).map(([id, side]) => {
        const label = str(known.get(id)?.label).toLowerCase();
        return !label ? '' : side === '=' ? label : side === 'ab' ? `${label}, each to the other` : `${side === 'a' ? a : b} is the ${label}`;
      });
      const feels = [['a', a, b], ['b', b, a]].map(([side, from, to]) => (t.feel?.[side] ? `${from} feels ${str(t.feel[side]).toLowerCase()} towards ${to}` : ''));
      const said = [words.concat(feels).filter(Boolean).join('; '), plain(t.line) ? `"${plain(t.line)}"` : ''].filter(Boolean).join('. ');
      return `- ${a} & ${b}${said ? `: ${said}` : ''}`;
    }).sort((x, y) => x.localeCompare(y));
  }

  const asNobody = fn => AskContext._asNobody(fn);
  const heading = title => {
    const day = state.campaign?.currentDay, date = dateOf(day);
    return [`# ${title}`, '', `${Campaign.displayName()}, campaign day ${day}${date && date !== `Day ${day}` ? ` (${date})` : ''}.`];
  };

  function text() {
    return asNobody(() => {
      const parts = AskContext.parts();
      const out = [...heading('Codex export'),
        'Names are spelled as they are in Codex+. An empty field is left out.',
        'Nothing marked secret is ever in this file, so something missing from it may be in the Codex and hidden.', ''];
      SECTIONS.forEach(s => {
        const rows = rowsOf(s.type);
        if (rows.length) out.push(`## ${s.head} (${rows.length})`, '', ...rows.map(r => line(s, r, parts)), '');
      });
      const ties = tieLines();
      if (ties.length) out.push(`## Ties between people (${ties.length})`, '', ...ties, '');
      return out.join('\n');
    });
  }

  function names() {
    return asNobody(() => {
      const out = [...heading('Names in the Codex'), 'For spelling only. Being on this list doesn’t mean somebody was in a session.', ''];
      SECTIONS.filter(s => !s.unnamed).forEach(s => {
        const rows = rowsOf(s.type);
        if (!rows.length) return;
        out.push(`## ${s.head}`, '', ...rows.map(r => {
          const name = nameOf(s.type, r);
          // "Mira" beside Mira Saltwind tells nobody anything.
          const also = aliases(s.type, r).filter(a => !name.toLowerCase().includes(a.toLowerCase()));
          const brief = s.type === 'event' ? `day ${r.day}` : s.brief ? value(s.type, r, s.brief) : '';
          return `- ${name}${also.length ? ` (also ${also.join(', ')})` : ''}${brief ? `, ${brief}` : ''}`;
        }), '');
      });
      return out.join('\n');
    });
  }

  function download(kind) {
    const all = kind !== 'names';
    try {
      Actions._download(all ? 'codex-export.md' : 'codex-names.md', all ? text() : names(), 'text/markdown;charset=utf-8');
      App.toast(all ? 'Codex downloaded. Nothing marked secret is in it.' : 'Names downloaded. Nothing marked secret is in it.');
    } catch (e) {
      console.error(e);
      App.toast('The file couldn’t be made. Refresh Codex+ and try again.', { kind: 'error' });
    }
  }

  return { text, names, download };
})();
