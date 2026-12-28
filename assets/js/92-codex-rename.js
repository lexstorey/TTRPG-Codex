/*
  92-codex-rename.js — v43.2  Renaming an entry renames its references

  Most Codex links are by id and survive a rename untouched: organisation
  members, followers, quest givers chosen from the picker, description links
  ([[codex:type:id]] tokens), handouts. But some are by NAME, and a rename
  used to cut them — rename an island and every NPC, quest, ship's home port,
  organisation seat, map pin and holding "at" it stopped being at it, and
  every description that mentioned it by name stopped mentioning it.

  So, like a spreadsheet renaming a sheet, saving a new name now rewrites
  every reference to the old one, inside the same save — one commit, one
  Undo for the lot:

    · a place or ship: the place-name fields that hold it (quest/NPC/holding
      location, ship home port, organisation seat), map pins labelled with
      it, and a chart named after it (that is how a place finds its chart)
    · an NPC: quest givers typed as that name
    · any entry: the old name, as a whole word, in every description, note
      and summary in the Codex

  If another entry is still called the old name, the references are
  ambiguous, so nothing else changes and a toast says why. Names shorter
  than three letters are not rewritten in prose.

  It wraps each save registered in CodexEditor.kinds (68, 88, 91), so it
  sees the record before and after without touching any form.
*/
(() => {
  'use strict';

  const TYPES = new Set(['npc', 'quest', 'location', 'ship', 'org', 'god', 'handout', 'loot', 'playerItem', 'pc', 'event', 'map']);
  // Where prose lives, per collection.
  const PROSE = {
    npcs: ['notes'], quests: ['notes'], ships: ['notes'], locations: ['summary'], orgs: ['notes'],
    gods: ['description'], handouts: ['notes'], loot: ['note'], playerItems: ['note'],
    pcs: ['reason', 'notes'], timeEvents: ['notes'], maps: ['notes'], roster: ['notes'],
    territories: ['notes'], ties: ['line']
  };
  // Fields that hold a place name (the location vocabulary 04 normalises).
  const PLACE_FIELDS = [['quests', 'location'], ['npcs', 'location'], ['fleet', 'location'], ['orgs', 'location'], ['ships', 'homePort']];

  const key = value => Utils.locationKey(value);
  const escapeRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const TOKEN = /\[\[codex:[^\]]+\]\]/g;

  // Replace whole-word occurrences outside description-link tokens.
  function rewriteProse(text, from, to) {
    if (typeof text !== 'string' || !text) return text;
    const word = new RegExp(`(^|[^\\p{L}\\p{N}_])(${escapeRe(from)})(?=$|[^\\p{L}\\p{N}_])`, 'giu');
    let out = '', at = 0;
    for (const m of text.matchAll(TOKEN)) {
      out += text.slice(at, m.index).replace(word, (_, lead) => lead + to) + m[0];
      at = m.index + m[0].length;
    }
    return out + text.slice(at).replace(word, (_, lead) => lead + to);
  }

  // Does another entry still answer to the old name? Charts named after a
  // place are its companions, not rivals.
  function stillNamed(type, id, from) {
    const k = key(from);
    return Object.keys(CodexEntries.types).some(t => CodexEntries.records(t).some(r =>
      !(t === type && String(r.id) === String(id)) && !(type === 'location' && t === 'map') &&
      key(CodexEntries.name(t, r)) === k));
  }

  function cascade(type, record, from, to) {
    if (stillNamed(type, record.id, from)) {
      return { total: 0, message: `Another entry is still called “${from}”, so references to it were left as they are.` };
    }
    const touched = new Set();
    const fromKey = key(from);
    const set = (rec, field, value) => { if (rec[field] !== value) { rec[field] = value; touched.add(rec); } };

    if (type === 'location' || type === 'ship') {
      for (const [collection, field] of PLACE_FIELDS) {
        (state[collection] || []).forEach(rec => { if (rec && rec !== record && key(rec[field]) === fromKey) set(rec, field, to); });
      }
      (state.maps || []).forEach(map => {
        if (type === 'location' && key(map.name) === fromKey) set(map, 'name', to);
        (map.pins || []).forEach(pin => { if (key(pin.label) === fromKey) { pin.label = to; touched.add(map); } });
      });
    }
    if (type === 'npc') {
      (state.quests || []).forEach(q => {
        const linked = q.giverRef && q.giverRef.type === 'npc' && String(q.giverRef.id) === String(record.id);
        if ((linked || (!q.giverRef && key(q.giver) === fromKey)) && q.giver) set(q, 'giver', to);
      });
    }
    let mentions = 0;
    if (from.trim().length >= 3) {
      for (const [collection, fields] of Object.entries(PROSE)) {
        (state[collection] || []).forEach(rec => {
          if (!rec) return;
          fields.forEach(field => {
            const next = rewriteProse(rec[field], from, to);
            if (next !== rec[field]) { rec[field] = next; touched.add(rec); mentions++; }
          });
        });
      }
    }
    touched.delete(record);
    Utils.invalidateDerivedCaches?.();
    Utils._codexOverviewCache = null;
    const n = touched.size;
    return {
      total: n, mentions,
      message: n ? `Renamed everywhere: ${n} other ${n === 1 ? 'entry' : 'entries'} now say${n === 1 ? 's' : ''} “${to}”.` : ''
    };
  }

  App.codexRenameCascade = cascade;   // for the check, and for anything that renames outside a form

  for (const [kind, c] of Object.entries(CodexEditor.kinds || {})) {
    if (!TYPES.has(kind) || !c?.save || !c.collection) continue;
    const inner = Actions[c.save];
    if (typeof inner !== 'function') continue;
    Actions[c.save] = async function(id, ...rest) {
      const find = () => (state[c.collection] || []).find(r => String(r?.id) === String(id));
      const before = id ? find() : null;
      const from = before ? CodexEntries.name(kind, before) : '';
      if (!from) return inner.call(this, id, ...rest);
      const commit = Actions.commit;
      let checked = false, message = '';
      Actions.commit = function(label, details = {}) {
        if (!checked) {
          checked = true;
          const now = find();
          const to = now ? CodexEntries.name(kind, now) : '';
          if (to && to !== from) {
            const result = cascade(kind, now, from, to);
            const out = commit.call(this, label, { ...details, renamed: `${from} → ${to}`, references: result.total });
            message = result.message;
            return out;
          }
        }
        return commit.apply(this, arguments);
      };
      try { return await inner.call(this, id, ...rest); }
      finally {
        if (Actions.commit !== commit) Actions.commit = commit;
        // After the editor's own "Saved." so it is the one left showing.
        if (message) setTimeout(() => App.toast(message, { actionLabel: 'Undo', onAction: App.quickUndo }), 0);
      }
    };
  }
})();
