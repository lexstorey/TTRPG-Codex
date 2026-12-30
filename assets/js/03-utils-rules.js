/*
  03-utils-rules.js
  Pure helpers and game-rule calculations. Keep logic here rather than inside render functions.
*/

const Utils = {
  // structuredClone is materially faster for the app's growing plain-data
  // state on modern phones. Keep the JSON fallback for older WebViews.
  // v41.84: structuredClone THROWS on anything it cannot copy, where the JSON
  // route just drops it. A throw here left the sync merge without its base
  // snapshot, which is how an edit could be replaced by the cloud copy instead
  // of merged with it. Fall back on failure, not merely on absence.
  clone: (obj) => {
    if (typeof structuredClone === 'function') {
      try { return structuredClone(obj); }
      catch (e) { /* fall through to JSON */ }
    }
    return JSON.parse(JSON.stringify(obj));
  },
  _codexTargetsCache: null,
  _codexTargetsCacheKey: '',
  _familyTargetsCache: null,
  _romanceTargetsCache: null,
  _locationCanonicalCache: null,
  _locationIndexCache: null,
  invalidateDerivedCaches() {
    this._codexTargetsCache = null;
    this._codexTargetsCacheKey = '';
    this._familyTargetsCache = null;
    this._romanceTargetsCache = null;
    this._locationCanonicalCache = null;
    this._locationIndexCache = null;
  },
  // --- v41.44 chart levels -------------------------------------------------
  // A chart can hold several images of the same place — a fort's ground floor
  // and its upstairs, a cellar, a "before the fire" view. Each is a LEVEL.
  //
  // Model, and why it is shaped this way:
  //  - m.levels is an array of { id, name } (+ image fields for extra levels).
  //  - The FIRST level always carries the chart's own id. That level IS the map
  //    record's existing image: cache key maps:<mapId>, Storage path
  //    <campaign>/maps/<mapId>.webp. Nothing about existing charts moves, so no
  //    device re-downloads artwork and the bundled seed map keeps working.
  //  - Every OTHER level is its own little record with its own id, cached under
  //    mapLevels:<levelId> and stored at <campaign>/map-levels/<levelId>.webp.
  //  - m.primaryLevelId names the default level: the one a chart opens on and
  //    the one used for the chart's cover image everywhere else in the app.
  //  - A marker belongs to exactly one level via pin.levelId. Blank/missing
  //    means the base level, so every pre-v41.44 marker is already correct.
  MAP_BASE_LEVEL_NAME: 'Main',

  isBaseMapLevel(m, level) {
    return !!m && !!level && String(level.id) === String(m.id);
  },
  // Read-only and cheap — safe to call from render paths. Synthesises the base
  // level for charts that have not been normalised yet.
  mapLevelList(m) {
    if (!m || !m.id) return [];
    const list = (Array.isArray(m.levels) ? m.levels : []).filter(l => l && l.id);
    if (!list.some(l => String(l.id) === String(m.id))) {
      return [{ id: m.id, name: Utils.MAP_BASE_LEVEL_NAME }, ...list];
    }
    return list;
  },
  mapLevel(m, levelId) {
    return Utils.mapLevelList(m).find(l => String(l.id) === String(levelId)) || null;
  },
  mapPrimaryLevel(m) {
    const list = Utils.mapLevelList(m);
    if (!list.length) return null;
    return list.find(l => String(l.id) === String(m.primaryLevelId))
      || list.find(l => String(l.id) === String(m.id))
      || list[0];
  },
  // Image source for one level. The base level reads the map record's own
  // image; extra levels read their own.
  mapLevelSrc(m, level) {
    if (!m || !level || typeof ImageCache === 'undefined') return '';
    if (Utils.isBaseMapLevel(m, level)) {
      return ImageCache._urls.get(ImageCache.cacheKey('maps', m.id)) || m.imageUrl || '';
    }
    return ImageCache._urls.get(ImageCache.cacheKey('mapLevels', level.id)) || level.imageUrl || '';
  },
  // Which level a marker sits on. Blank levelId = the base level, which is what
  // every marker created before v41.44 has.
  pinLevelId(m, pin) {
    const raw = String(pin && pin.levelId || '');
    if (raw && Utils.mapLevel(m, raw)) return raw;
    return m ? String(m.id) : '';
  },
  pinsOnMapLevel(m, levelId) {
    const target = String(levelId || (m ? m.id : ''));
    return (m && m.pins || []).filter(p => Utils.pinLevelId(m, p) === target);
  },
  // Mutating normaliser. Called from mergeDefaults, upgradeState and the level
  // editor — NOT from render paths.
  normalizeMapLevels(m) {
    if (!m || !m.id) return [];
    const seen = new Set();
    let list = (Array.isArray(m.levels) ? m.levels : []).filter(l => {
      if (!l || !l.id) return false;
      const key = String(l.id);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    if (!list.some(l => String(l.id) === String(m.id))) {
      // Only ever prepended when migrating a chart that predates levels, so a
      // pre-v41.44 chart still gets its own image as the first level.
      list.unshift({ id: m.id, name: Utils.MAP_BASE_LEVEL_NAME });
    }
    // v41.46: the DM sets the order. Levels used to be force-sorted with the
    // base level pinned first, which meant a cellar could never be listed
    // below the ground floor. Array order IS the display order now; the base
    // level is still special in where its image lives (see mapLevelSrc), but
    // no longer special in where it sits.
    list.forEach(l => {
      l.name = String(l.name || '').trim().slice(0, 40) || 'Level';
      if (!Utils.isBaseMapLevel(m, l)) {
        l.imageUrl = String(l.imageUrl || '');
        l.imagePath = String(l.imagePath || '');
        l.imageUploadedFrom = String(l.imageUploadedFrom || '');
      }
    });
    m.levels = list;
    if (!list.some(l => String(l.id) === String(m.primaryLevelId))) m.primaryLevelId = String(m.id);
    const ids = new Set(list.map(l => String(l.id)));
    (m.pins || []).forEach(p => {
      if (!p) return;
      // A marker pointing at a level that no longer exists falls back to the
      // base level rather than becoming invisible on every level.
      if (!p.levelId || !ids.has(String(p.levelId))) p.levelId = '';
    });
    return list;
  },

  // v40.14: one canonical chart-marker taxonomy. Historical builds used
  // several user-facing names (Fort, Inn, Temple, Guild, Port / Settlement,
  // etc.) that no longer belong to either current chart type. Imports and old
  // cloud rows are normalised here before rendering or saving.
  normalizeMapPinKind(kind, chartType='place') {
    const raw = String(kind || '').trim().toLocaleLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ');
    const aliases = {
      '': 'poi', 'poi': 'poi', 'point of interest': 'poi', 'interest': 'poi',
      'landmark': 'poi', 'fort': 'poi', 'fortress': 'poi', 'dungeon': 'poi',
      'wilds': 'poi', 'wild': 'poi', 'other': 'poi', 'temple': 'poi',
      'guild': 'poi', 'faction': 'poi', 'guild / faction': 'poi',
      'port': 'port', 'settlement': 'port', 'port / settlement': 'port',
      'city': 'port', 'town': 'port', 'village': 'port',
      'region': 'region', 'island': 'region', 'territory': 'region', 'area': 'region',
      'holding': 'holding', 'quest': 'quest', 'danger': 'danger', 'hazard': 'danger',
      'shop': 'shop', 'inn': 'shop', 'tavern': 'shop', 'shop / inn': 'shop', 'shop/inn': 'shop'
    };
    let value = aliases[raw] || raw || 'poi';
    const world = chartType === 'world';
    if (world && value === 'shop') value = 'poi';
    if (!world && value === 'region') value = 'poi';
    const allowed = world
      ? ['poi','port','region','holding','quest','danger']
      : ['poi','port','holding','quest','danger','shop'];
    return allowed.includes(value) ? value : 'poi';
  },
  // Place type is descriptive Gazetteer metadata. It deliberately has a
  // different vocabulary from chart markers. Port/City/Town are folded into
  // Settlement so old records match the current Places interface.
  normalizePlaceKind(kind) {
    const raw = String(kind || '').trim().toLocaleLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ');
    if (!raw || raw === 'no kind' || raw === 'no place type') return '';
    const aliases = {
      'settlement':'Settlement', 'port':'Settlement', 'city':'Settlement', 'town':'Settlement', 'village':'Settlement',
      'island':'Island',
      'fort':'Fort', 'fortress':'Fort', 'castle':'Fort',
      'landmark':'Landmark', 'point of interest':'Landmark', 'interest':'Landmark', 'poi':'Landmark',
      'dungeon':'Dungeon',
      'wild':'Wilds', 'wilds':'Wilds',
      'other':'Other', 'region':'Other', 'shop':'Other', 'inn':'Other', 'tavern':'Other',
      'temple':'Other', 'guild':'Other', 'faction':'Other', 'guild / faction':'Other'
    };
    return aliases[raw] || 'Other';
  },
  uid: (prefix='id') => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
  n: (value, fallback=0) => {
    const raw = String(value ?? '').trim();
    if (!raw) return fallback;
    const normalized = raw.includes(',') && !raw.includes('.') ? raw.replace(',', '.') : raw.replace(/,/g, '');
    const num = Number(normalized);
    return Number.isFinite(num) ? num : fallback;
  },
  int: (value, fallback=0) => Math.trunc(Utils.n(value, fallback)),
  clamp: (value, min, max) => Math.min(max, Math.max(min, value)),
  esc: (value) => String(value ?? '').replace(/[&<>'"]/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[ch])),
  // v39.52 (security): sanitise a URL before it becomes a clickable href.
  // HTML-escaping alone does NOT stop a `javascript:` (or `data:`/`vbscript:`)
  // URI — the escaped string is still a valid, script-executing link. Any
  // link that arrives from shared campaign state (added on another device, or
  // written straight to the row if Supabase RLS is misconfigured) is untrusted,
  // so we allow only http/https/mailto and blank out anything else. Callers
  // still wrap the result in Utils.esc() for attribute-quoting.
  safeUrl: (value) => {
    const raw = String(value ?? '').trim();
    if (!raw) return '';
    // Strip control chars/whitespace that can hide a scheme (e.g. "java\tscript:").
    const collapsed = raw.replace(/[\u0000-\u001F\u007F-\u009F\s]+/g, '');
    if (/^(?:https?:|mailto:)/i.test(collapsed)) return raw;
    // Protocol-relative (//host) and site-relative (/path, ./, #) links are safe.
    if (/^(?:\/\/|\/|\.\/|\.\.\/|#|\?)/.test(collapsed)) return raw;
    // Anything with an explicit scheme we don't recognise (javascript:, data:,
    // vbscript:, file:, etc.) is rejected.
    if (/^[a-z][a-z0-9+.-]*:/i.test(collapsed)) return '';
    // No scheme at all → treat as an https web link.
    return 'https://' + raw;
  },
  // v39.54 (bugfix): image/CSS contexts need a different rule than hyperlinks.
  // In <img src> and CSS url("...") a `blob:` or `data:image/...` URL is
  // legitimate and cannot execute script — the only real risk is breaking out
  // of the quoting — but the strict safeUrl() above rejects every non-web
  // scheme, which blanked locally-cached (blob:) thumbnails in v39.52. This
  // permits the schemes images actually use (http/https, data:, blob:, and
  // relative paths), rejects script-bearing schemes (javascript:/vbscript:),
  // and strips the characters that could escape a url("...") wrapper or an
  // attribute. Callers still wrap the result in Utils.esc() / &quot; quoting.
  safeImageUrl: (value) => {
    const raw = String(value ?? '').trim();
    if (!raw) return '';
    const collapsed = raw.replace(/[\u0000-\u001F\u007F-\u009F\s]+/g, '');
    const stripBreakout = url => url.replace(/["'()\\]/g, '');
    if (/^(?:https?:|data:image\/|blob:|\/\/|\/|\.\/|\.\.\/)/i.test(collapsed)) return stripBreakout(raw);
    // Explicit but non-image scheme (javascript:, vbscript:, data:text, file:…)
    if (/^[a-z][a-z0-9+.-]*:/i.test(collapsed)) return '';
    // No scheme → relative path.
    return stripBreakout(raw);
  },
  // v49.3: an address that would run something instead of opening it (javascript:, vbscript:, a page
  // written inside a data: link). Web, mail, picture and relative addresses are fine.
  scriptAddress: (value) => {
    const bare = String(value ?? '').replace(/[\u0000-\u0020\u007F-\u009F]+/g, '');
    return /^[a-z][a-z0-9+.-]*:/i.test(bare) && !/^(?:https?:|mailto:|blob:|data:image\/)/i.test(bare);
  },
  nl: (value) => Utils.esc(value).replace(/\n/g, '<br>'),
  // v39.52 (security): safely embed an untrusted string as an argument to an
  // inline on* handler. HTML-entity-escaping alone is not enough there — the
  // HTML parser decodes entities in an attribute value *before* the JS runs, so
  // an escaped apostrophe (&#39;) turns back into ' and can break out of the JS
  // string literal. This wraps the value as a JS single-quoted string literal
  // whose contents are fully percent-encoded, including the characters
  // encodeURIComponent leaves alone by default ( ) ' ! * . — so the only
  // syntactically meaningful characters are the two wrapping quotes. The
  // handler decodes it at runtime: onclick="Fn(decodeURIComponent(<jsArg>))".
  // IMPORTANT: emit jsArg() directly into a DOUBLE-quoted attribute; do NOT run
  // it through Utils.esc() (that would entity-escape the delimiters and break
  // the decoding). The encoded body contains no HTML-special characters.
  jsArg: (value) => {
    const enc = encodeURIComponent(String(value ?? '')).replace(/[()'!*.~-]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase());
    return `'${enc}'`;
  },
  // v49.3 (security): ids go straight into buttons and lists all over the app. The app only
  // makes ids of letters, digits and - _ : | . so one with a quote, a tag or an ampersand was
  // written by hand to do harm. Every copy of a campaign that comes in (Store.mergeDefaults)
  // passes through here: such an id gets the same harmless form everywhere it is used, so what
  // pointed to it still does, a number that isn't one becomes 0, and a link or a picture that is
  // really a script is dropped. A normal campaign is only
  // read: nothing in it changes. Names and notes are never touched; those are escaped where shown.
  cleanState(root) {
    if (!root || typeof root !== 'object') return root;
    const BAD = /[<>"'`&\\\u0000-\u001f\u007f\u2028\u2029]/, ALL = new RegExp(BAD.source, 'g');
    const isId = k => k === 'id' || k === 'slug' || /(?:Id|Ids|Ref|Refs)$/.test(k);
    const isNumber = k => /^(?:hp|ac|day|hour|qty|price|crew|gold|silver|ones|twenties|number|morale|infamy|exhaustion|level|x|y|CHA|CON|DEX|INT|STR|WIS)$|[a-z](?:Day|Days|Hp|Hour|Crew|Qty|Count|Max|Level|Feet|Ft|Tons|Degrees|PerUnit|Required|Limit)$/.test(k);
    const isAddress = k => /^(?:url|href|src)$|(?:Url|Href|Src)$/.test(k);
    const bad = new Map();
    const note = v => { if (BAD.test(v)) bad.set(v, v.replace(ALL, c => '_' + c.charCodeAt(0).toString(16))); };
    const look = (v, k) => {
      if (Array.isArray(v)) {
        for (let i = 0; i < v.length; i++) { const x = v[i]; if (typeof x === 'string') { if (isId(k)) note(x); } else if (x && typeof x === 'object') look(x, k); }
        return;
      }
      const byName = k === 'userPrefs' || k === 'playerCoins';   // these two go by people's names
      for (const key of Object.keys(v)) {
        if (key === '__proto__') { delete v[key]; continue; }
        if (!byName && BAD.test(key)) note(key);
        let x = v[key];
        if (key === 'id' && x && typeof x === 'object') x = v[key] = String(x);
        if (typeof x === 'string') {
          if (isId(key)) note(x);
          else if (isNumber(key) && BAD.test(x)) v[key] = 0;
          else if (isAddress(key) && Utils.scriptAddress(x)) v[key] = '';
        } else if (x && typeof x === 'object') look(x, key);
      }
    };
    look(root, '');
    if (!bad.size) return root;
    // Whole, or after a type: "npc:<id>", "tie:npc:<id>|npc:<id>", "[[codex:npc:<id>]]".
    const swaps = [...bad].sort((a, b) => b[0].length - a[0].length);
    const fix = v => { if (bad.has(v)) return bad.get(v); for (const [from, to] of swaps) if (v.includes(':' + from)) v = v.split(':' + from).join(':' + to); return v; };
    const swap = v => {
      for (const key of Object.keys(v)) {
        const x = v[key], to = Array.isArray(v) ? key : fix(key);
        if (to !== key) delete v[key];
        if (typeof x === 'string') v[to] = fix(x);
        else { if (to !== key) v[to] = x; if (x && typeof x === 'object') swap(x); }
      }
    };
    swap(root);
    return root;
  },
  // v39.41: aliases are deliberately free-form, but normalised here so one
  // profile cannot accumulate duplicate spellings. Canonical real/character
  // names are removed because they are already indexed automatically.
  cleanAliases: (values, canonical=[]) => {
    const input = Array.isArray(values) ? values : String(values || '').split(/[\n,;]+/);
    const blocked = new Set((canonical || []).map(v => String(v || '').trim().toLocaleLowerCase()).filter(Boolean));
    const seen = new Set();
    const out = [];
    input.forEach(raw => {
      const value = String(raw || '').trim().replace(/\s+/g, ' ');
      const key = value.toLocaleLowerCase();
      if (value.length < 2 || value.length > 60 || blocked.has(key) || seen.has(key)) return;
      seen.add(key);
      if (out.length < 20) out.push(value);
    });
    return out;
  },
  // Relationship matching treats smart/straight apostrophes and dash styles
  // as equivalent. This matters for ship names copied between notes and the
  // Codex (for example Man's Promise vs Man’s Promise).
  codexMentionKey: (value) => String(value || '').toLocaleLowerCase()
    .replace(/[’‘`´]/g, "'")
    .replace(/[‐‑‒–—]/g, '-')
    .replace(/\u00a0/g, ' '),
  familySurname: (name) => {
    const clean = String(name || '').trim().replace(/\s+/g, ' ');
    const parts = clean.split(' ').filter(Boolean);
    if (parts.length < 2) return null;
    let display = parts[parts.length - 1].replace(/^[^\p{L}]+|[^\p{L}'’\-]+$/gu, '');
    if (!display || display.length < 2 || /^(jr|sr|ii|iii|iv|v)$/i.test(display)) return null;
    return { display, key: Utils.codexMentionKey(display) };
  },
  allFamilyTargets: () => {
    if (Utils._familyTargetsCache) return Utils._familyTargetsCache;
    const targets = [];
    const add = (type, id, name, kind) => {
      const display = String(name || '').trim().replace(/\s+/g, ' ');
      if (!display || !id) return;
      targets.push({ type, id:String(id), name:display, kind, surname:Utils.familySurname(display) });
    };
    (state.npcs || []).forEach(n => add('npc', n.id, n.name, n.status === 'Dead' ? 'Dead NPC' : 'NPC'));
    (state.pcs || []).forEach(pc => add('pc', pc.id, pc.name, 'Dead PC'));
    // v41.84: someone who left the campaign is no longer offered as a link.
    ((state.roster && Array.isArray(state.roster)) ? state.roster : [])
      .filter(r => r && r.role !== 'dm' && App.rosterIsActive(r))
      .forEach(r => add('player', r.id, String(r.character || '').trim() || r.name, 'Player character'));
    Utils._familyTargetsCache = targets;
    return targets;
  },
  familyTargets: () => Utils.allFamilyTargets(),
  familyReferenceFor: (type, id) => Utils.familyTargets().find(t => t.type === type && t.id === String(id)) || null,
  familyBySurname: (surname) => {
    const key = typeof surname === 'object' ? surname?.key : Utils.codexMentionKey(surname);
    if (!key) return [];
    return Utils.familyTargets().filter(t => t.surname?.key === key)
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity:'base' }));
  },
  familyMembersFor: (ref) => {
    if (!ref || !ref.type || !ref.id) return [];
    const currentKey = `${ref.type}:${ref.id}`;
    const current = Utils.familyReferenceFor(ref.type, ref.id);
    const found = new Map();
    const add = (target, source) => {
      if (!target || `${target.type}:${target.id}` === currentKey) return;
      const key = `${target.type}:${target.id}`;
      const row = found.get(key) || { ...target, manual:false, surnameMatch:false };
      if (source === 'manual') row.manual = true;
      if (source === 'surname') row.surnameMatch = true;
      found.set(key, row);
    };
    if (current?.surname) Utils.familyBySurname(current.surname).forEach(target => add(target, 'surname'));
    ((state.roster && Array.isArray(state.roster)) ? state.roster : []).forEach(r => {
      if (!r || r.role === 'dm') return;
      const source = Utils.familyReferenceFor('player', r.id);
      (Array.isArray(r.familyLinks) ? r.familyLinks : []).forEach(link => {
        const target = Utils.familyReferenceFor(link?.type, link?.id);
        if (!source || !target) return;
        if (`player:${r.id}` === currentKey) add(target, 'manual');
        if (`${target.type}:${target.id}` === currentKey) add(source, 'manual');
      });
    });
    return Array.from(found.values()).sort((a, b) => Number(b.manual) - Number(a.manual) || a.name.localeCompare(b.name, undefined, { sensitivity:'base' }));
  },
  rosterForRomanticWith: (value) => {
    const key = Utils.codexMentionKey(value).trim();
    if (!key) return null;
    return ((state.roster && Array.isArray(state.roster)) ? state.roster : []).find(r => {
      if (!r || r.role === 'dm') return false;
      return [r.id, r.name, r.character, ...(r.aliases || [])].some(v => Utils.codexMentionKey(v).trim() === key);
    }) || null;
  },
  romanticNpcsForRoster: (r) => {
    if (!r || r.role === 'dm') return [];
    const keys = new Set([r.id, r.name, r.character, ...(r.aliases || [])].map(v => Utils.codexMentionKey(v).trim()).filter(Boolean));
    return (state.npcs || []).filter(n => n.attitude === 'Romantic' && keys.has(Utils.codexMentionKey(n.romanticWith).trim()))
      .sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), undefined, { sensitivity:'base' }));
  },
  // v40.1: manual romance links use the same reciprocal graph model as
  // family links. The underlying target list is separated from the visible
  // list so profile saves can preserve relationships to Secret records that
  // the current viewer is not allowed to inspect.
  allRomanceTargets: () => {
    if (Utils._romanceTargetsCache) return Utils._romanceTargetsCache;
    const targets = [];
    const add = (type, id, name, kind, record) => {
      const display = String(name || '').trim().replace(/\s+/g, ' ');
      if (!display || !id) return;
      targets.push({ type, id:String(id), name:display, kind, record });
    };
    (state.npcs || []).forEach(n => add('npc', n.id, n.name, n.status === 'Dead' ? 'Dead NPC' : 'NPC', n));
    (state.pcs || []).forEach(pc => add('pc', pc.id, pc.name, /^retired$/i.test(pc.outcome || '') ? 'Retired character' : 'Dead character', pc));
    ((state.roster && Array.isArray(state.roster)) ? state.roster : [])
      .filter(r => r && r.role !== 'dm' && App.rosterIsActive(r))
      .forEach(r => add('player', r.id, String(r.character || '').trim() || r.name, 'Player character', r));
    Utils._romanceTargetsCache = targets;
    return targets;
  },
  romanceTargets: () => Utils.allRomanceTargets().filter(target=>Utils.canViewSecret(target.record)), 
  romanceReferenceFor: (type, id) => Utils.romanceTargets().find(t => t.type === type && t.id === String(id)) || null,
  romanceMembersFor: (ref) => {
    if (!ref || !ref.type || !ref.id) return [];
    const currentKey = `${ref.type}:${ref.id}`;
    const found = new Map();
    const add = (target, source) => {
      if (!target || `${target.type}:${target.id}` === currentKey) return;
      const key = `${target.type}:${target.id}`;
      const row = found.get(key) || { ...target, manual:false, automatic:false };
      if (source === 'manual') row.manual = true;
      if (source === 'automatic') row.automatic = true;
      found.set(key, row);
    };
    // Existing NPC attitude/"romantic with" data remains an automatic link.
    if (ref.type === 'player') {
      const player = ((state.roster && Array.isArray(state.roster)) ? state.roster : []).find(r => String(r.id) === String(ref.id));
      Utils.romanticNpcsForRoster(player).forEach(n => add(Utils.romanceReferenceFor('npc', n.id), 'automatic'));
    } else if (ref.type === 'npc') {
      const npc = (state.npcs || []).find(n => String(n.id) === String(ref.id));
      if (npc?.attitude === 'Romantic') {
        const player = Utils.rosterForRomanticWith(npc.romanticWith);
        if (player) add(Utils.romanceReferenceFor('player', player.id), 'automatic');
      }
    }
    // Manual links live on player profiles but display reciprocally on the
    // linked NPC, Fallen PC, or other player-character card.
    ((state.roster && Array.isArray(state.roster)) ? state.roster : []).forEach(r => {
      if (!r || r.role === 'dm') return;
      const source = Utils.romanceReferenceFor('player', r.id);
      (Array.isArray(r.romanceLinks) ? r.romanceLinks : []).forEach(link => {
        const target = Utils.romanceReferenceFor(link?.type, link?.id);
        if (!source || !target) return;
        if (`player:${r.id}` === currentKey) add(target, 'manual');
        if (`${target.type}:${target.id}` === currentKey) add(source, 'manual');
      });
    });
    return Array.from(found.values()).sort((a, b) => Number(b.automatic) - Number(a.automatic) || a.name.localeCompare(b.name, undefined, { sensitivity:'base' }));
  },
  // Every record that may be referenced from a Codex note. Each target can
  // expose several mention spellings; player profiles include their real
  // name, character name, and explicitly managed aliases.
  codexReferenceTargets: () => {
    // Rendering several Codex notes uses one shared index. The lightweight
    // signature also protects against a missed invalidation path, especially
    // after a ship is renamed or marked Squibbed.
    const cacheKey = [
      JSON.stringify(Object.keys(CodexEntries.types).map(type=>CodexEntries.records(type).map(r=>[r.id,CodexEntries.name(type,r),r.aliases,r.secret,r.secretKnownBy]))),
      App.isDM()?'dm':String(App.currentRosterEntry()?.id||state.settings.playerName||'guest'),
      [...(state.loot || []), ...(state.playerItems || [])].map(x=>`${x.id}:${x.name}`).join('|'),
      (state.npcs || []).map(n => `${n.id}:${n.name}`).join('|'),
      (state.quests || []).map(q => `${q.id}:${q.title}`).join('|'),
      (state.ships || []).map(ship => `${ship.id}:${ship.name}:${ship.status}:${ship.squibbedIntoShipId || ''}`).join('|'),
      (state.timeEvents || []).map(event => `${event.id}:${event.name}:${event.completed ? 1 : 0}`).join('|'),
      (state.locations || []).map(loc => `${loc.id}:${loc.name}`).join('|'),
      (state.maps || []).map(map => `${map.id}:${map.name}`).join('|'),
      (state.pcs || []).map(pc => `${pc.id}:${pc.name}:${(pc.aliases || []).join(',')}`).join('|'),
      ((state.roster && Array.isArray(state.roster)) ? state.roster : []).map(r => `${r.id}:${r.name}:${r.character}:${(r.aliases || []).join(',')}`).join('|')
    ].join('||');
    if (Utils._codexTargetsCache && Utils._codexTargetsCacheKey === cacheKey) return Utils._codexTargetsCache;
    const targets = [];
    const add = (type, id, name, kind, mentions=[]) => {
      const display = String(name || '').trim();
      if (!display || !id) return;
      const names = [];
      [display, ...(mentions || [])].forEach(raw => {
        const value = String(raw || '').trim().replace(/\s+/g, ' ');
        if (value.length < 2 || names.some(x => x.toLocaleLowerCase() === value.toLocaleLowerCase())) return;
        names.push(value);
      });
      targets.push({ type, id:String(id), name:display, kind, mentions:names });
    };
    Object.keys(CodexEntries.types).forEach(type=>CodexEntries.records(type).filter(r=>CodexEntries.visible(type,r)).forEach(r=>
      add(type,r.id,CodexEntries.name(type,r),CodexEntries.types[type].singular,CodexEntries.mentions(type,r))));
    // Places can exist as derived/ghost Gazetteer rows before a full location
    // record is created. They remain valid relationship targets and open the
    // same Place sheet by name.
    const savedPlaceKeys = new Set((state.locations || []).map(loc => Utils.locationKey(loc.name)));
    const shipNameKeys = new Set((state.ships || []).map(ship => Utils.locationKey(ship.name)));
    Array.from(Utils.locationCanonicalMap().values()).forEach(name => {
      const key = Utils.locationKey(name);
      if (key && !savedPlaceKeys.has(key) && !shipNameKeys.has(key)) add('placeName', name, name, 'Place');
    });
    Utils._codexTargetsCache = targets;
    Utils._codexTargetsCacheKey = cacheKey;
    return targets;
  },
  // A map marker is a contextual Codex reference rather than a global
  // record. Marker names such as "Docks" are only linked when the source
  // record is located on that marker's Place chart, preventing unrelated
  // same-name markers on other charts from becoming ambiguous blue links.
  mapPinReferenceId: (mapId, pinId) => `${String(mapId || '')}::${String(pinId || '')}`,
  mapPinReferenceFor: (id) => {
    const raw = String(id || '');
    const split = raw.indexOf('::');
    if (split < 1) return null;
    const mapId = raw.slice(0, split);
    const pinId = raw.slice(split + 2);
    const map = (state.maps || []).find(row => String(row.id) === mapId) || null;
    const pin = map ? (map.pins || []).find(row => String(row.id) === pinId) || null : null;
    if (!map || !pin || map.chartType === 'world') return null;
    if (typeof Utils.canViewSecret === 'function' && !Utils.canViewSecret(map)) return null;
    if (typeof Utils.canViewMapPin === 'function' && !Utils.canViewMapPin(map, pin)) return null;
    return {
      type:'mapPin', id:Utils.mapPinReferenceId(map.id, pin.id),
      name:Utils.tidyLocation(pin.label), kind:`Marker on ${map.name || 'chart'}`,
      mapId:String(map.id), pinId:String(pin.id), map, pin,
      mentions:[Utils.tidyLocation(pin.label)].filter(Boolean)
    };
  },
  mapPinReferenceTargetsForLocation: (locationName) => {
    const key = Utils.locationKey(locationName);
    if (!key) return [];
    const rows = [];
    (state.maps || []).forEach(map => {
      if (!map || map.chartType === 'world' || Utils.locationKey(map.name) !== key) return;
      if (typeof Utils.canViewSecret === 'function' && !Utils.canViewSecret(map)) return;
      (map.pins || []).forEach(pin => {
        if (!Utils.tidyLocation(pin?.label)) return;
        if (typeof Utils.canViewMapPin === 'function' && !Utils.canViewMapPin(map, pin)) return;
        const ref = Utils.mapPinReferenceFor(Utils.mapPinReferenceId(map.id, pin.id));
        if (ref) rows.push(ref);
      });
    });
    return rows;
  },
  codexTextHasMention: (text, mention) => {
    const haystack = Utils.codexMentionKey(String(text || ''));
    const needle = Utils.codexMentionKey(String(mention || '')).trim();
    if (!needle) return false;
    const isWord = ch => !!ch && /[\p{L}\p{N}]/u.test(ch);
    let at = haystack.indexOf(needle);
    while (at >= 0) {
      const before = at > 0 ? haystack[at - 1] : '';
      const after = at + needle.length < haystack.length ? haystack[at + needle.length] : '';
      if (!isWord(before) && !isWord(after)) return true;
      at = haystack.indexOf(needle, at + 1);
    }
    return false;
  },
  // Records that mention one marker while being located on that marker's
  // parent chart. This powers the compact "Mentioned in" panel beneath a
  // Location-view image and obeys the same Secret visibility rules as Codex.
  mapPinMentionSources: (mapId, pinId) => {
    const ref = Utils.mapPinReferenceFor(Utils.mapPinReferenceId(mapId, pinId));
    if (!ref) return [];
    const placeKey = Utils.locationKey(ref.map.name);
    const mention = ref.pin.label;
    const rows = [];
    const visible = record => !record || typeof Utils.canViewSecret !== 'function' || Utils.canViewSecret(record);
    const add = (type, record, name, kind, location, text) => {
      if (!record || !record.id || !visible(record)) return;
      if (Utils.locationKey(location) !== placeKey || !Utils.codexTextHasMention(text, mention)) return;
      rows.push({ type, id:String(record.id), name:String(name || '').trim(), kind });
    };
    (state.npcs || []).forEach(row => add('npc', row, row.name, row.status === 'Dead' ? 'Dead NPC' : 'NPC', row.location, row.notes));
    (state.quests || []).forEach(row => add('quest', row, row.title, 'Quest', row.location, row.notes));
    (state.ships || []).forEach(row => add('ship', row, row.name, row.status === 'Squibbed' ? 'Squibbed ship' : 'Ship', row.homePort, row.notes));
    (state.locations || []).forEach(row => add('location', row, row.name, 'Place', row.name, row.summary));
    (state.fleet || []).forEach(row => add('holding', row, row.name, row.kind === 'Ship' ? 'Fleet Ship' : 'Holding', row.location, row.notes));
    const seen = new Set();
    return rows.filter(row => {
      const key = `${row.type}:${row.id}`;
      if (seen.has(key)) return false;
      seen.add(key); return true;
    }).sort((a,b) => a.name.localeCompare(b.name, undefined, { sensitivity:'base' }));
  },
  codexReferenceFor: (type, id) => type === 'mapPin'
    ? Utils.mapPinReferenceFor(id)
    : Utils.codexReferenceTargets().find(t => t.type === type && t.id === String(id)) || null,
  // A Place and its same-name Place chart are two views of the same location,
  // so note links should open the Place rather than presenting a confusing
  // choice between duplicate-looking records. Other genuine name collisions
  // remain separate and still use the chooser.
  codexDistinctMentionRefs: (refs, label='') => {
    const valid = (Array.isArray(refs) ? refs : []).filter(ref => ref && Utils.codexReferenceFor(ref.type, ref.id));
    const unique = [];
    valid.forEach(ref => {
      if (!unique.some(item => item.type === ref.type && String(item.id) === String(ref.id))) unique.push({ type:ref.type, id:String(ref.id) });
    });
    const contextualPins = unique.filter(ref => ref.type === 'mapPin');
    if (contextualPins.length) {
      const unrelated = unique.filter(ref => !['mapPin','location','placeName','map'].includes(ref.type));
      return [...contextualPins, ...unrelated];
    }
    const places = unique.filter(ref => ref.type === 'location' || ref.type === 'placeName');
    if (places.length !== 1) return unique;
    const placeTarget = Utils.codexReferenceFor(places[0].type, places[0].id);
    const placeKey = Utils.locationKey(placeTarget?.name || label);
    if (!placeKey) return unique;
    const samePlaceCharts = unique.filter(ref => {
      if (ref.type !== 'map') return false;
      const map = (state.maps || []).find(row => String(row.id) === String(ref.id));
      return map && map.chartType !== 'world' && Utils.locationKey(map.name) === placeKey;
    });
    if (!samePlaceCharts.length) return unique;
    const unrelated = unique.filter(ref => ref !== places[0] && !samePlaceCharts.some(mapRef => mapRef.type === ref.type && mapRef.id === ref.id));
    return unrelated.length ? [places[0], ...unrelated] : [places[0]];
  },
  // Convert plain note text into safe HTML with exact, case-insensitive,
  // whole-name matches. Longer names win ("Dr Gideon" before "Dr"), and an
  // ambiguous spelling carries all matching targets for a small chooser.
  codexNote: (value, exclude=null) => {
    const text = String(value ?? '');
    if (!text) return '';
    const excluded = new Set();
    if (exclude && exclude.type && exclude.id) excluded.add(`${exclude.type}:${exclude.id}`);
    const byMention = new Map();
    const addTarget = target => {
      if (!target || excluded.has(`${target.type}:${target.id}`)) return;
      (target.mentions || []).forEach(mention => {
        const key = Utils.codexMentionKey(mention);
        if (!key) return;
        if (!byMention.has(key)) byMention.set(key, { mention, lower:key, refs:[] });
        const bucket = byMention.get(key);
        if (!bucket.refs.some(r => r.type === target.type && r.id === target.id)) bucket.refs.push({ type:target.type, id:target.id });
      });
    };
    Utils.codexReferenceTargets().forEach(addTarget);
    const contextualLocation = exclude && (exclude.location || exclude.placeName || exclude.homePort);
    Utils.mapPinReferenceTargetsForLocation(contextualLocation).forEach(addTarget);
    const candidates = Array.from(byMention.values()).sort((a, b) => b.mention.length - a.mention.length || a.lower.localeCompare(b.lower));
    if (!candidates.length) return Utils.nl(text);
    const lowerText = Utils.codexMentionKey(text);
    const isWord = ch => !!ch && /[\p{L}\p{N}]/u.test(ch);
    const escNl = chunk => Utils.esc(chunk).replace(/\n/g, '<br>');
    let out = '';
    let plainStart = 0;
    let i = 0;
    while (i < text.length) {
      let found = null;
      for (const candidate of candidates) {
        if (!lowerText.startsWith(candidate.lower, i)) continue;
        const before = i > 0 ? text[i - 1] : '';
        const afterIndex = i + candidate.mention.length;
        const after = afterIndex < text.length ? text[afterIndex] : '';
        if (isWord(before) || isWord(after)) continue;
        found = candidate;
        break;
      }
      if (!found) { i += 1; continue; }
      out += escNl(text.slice(plainStart, i));
      const visible = text.slice(i, i + found.mention.length);
      const distinctRefs = Utils.codexDistinctMentionRefs(found.refs, visible);
      const refs = encodeURIComponent(JSON.stringify(distinctRefs));
      out += `<button type="button" class="codex-note-link" data-codex-refs="${Utils.esc(refs)}" onclick="App.openCodexMention(this.dataset.codexRefs, this.textContent)">${Utils.esc(visible)}</button>`;
      i += found.mention.length;
      plainStart = i;
    }
    out += escNl(text.slice(plainStart));
    return out;
  },
  signed: (value) => value >= 0 ? `+${value}` : `${value}`,
  // Codex NPC attitude colours mirror the relationship colours used by ships.
  // Dead NPC rows intentionally stay neutral; their whole row is already muted
  // and greyscaled, so a coloured attitude badge would imply a current stance.
  attitudeChipClass: (attitude, dead=false) => {
    if (dead) return '';
    const key = String(attitude || '').trim().toLowerCase();
    if (key === 'romantic') return 'love';
    if (key === 'friendly' || key === 'helpful') return 'ok';
    if (key === 'suspicious') return 'warn';
    if (key === 'hostile' || key === 'enemy') return 'danger';
    return '';
  },
  fmtTons: (value) => `${Number(value).toFixed(1)}`,
  absHours: (day, hour) => (Utils.n(day) * 24) + Utils.n(hour),
  getResource: (id) => state.resources.find(r => r.id === id),
  getWeapon: (id) => state.weaponCatalogue.find(w => w.id === id) || state.weaponCatalogue[0],

  /* ---- Location consistency helpers ----
     Locations are free-text, so "Wormwood" and "wormwood" used to become two
     separate filter entries. These helpers keep one canonical spelling per
     place: matching is case-insensitive, and the preferred display spelling is
     the one that isn't all-lowercase (so "Wormwood" wins over "wormwood"),
     falling back to first-seen. Used for autofill, save-cleanup, and filters. */
  tidyLocation: (value) => String(value ?? '').trim().replace(/\s+/g, ' '),
  locationKey: (value) => Utils.tidyLocation(value).toLowerCase(),
  // Build canonical spelling per lowercase key from everything currently saved.
  locationCanonicalMap: () => {
    if (Utils._locationCanonicalCache) return Utils._locationCanonicalCache;
    const map = new Map(); // key -> chosen display spelling
    const consider = (raw) => {
      const disp = Utils.tidyLocation(raw);
      if (!disp) return;
      const key = disp.toLowerCase();
      const existing = map.get(key);
      if (existing === undefined) { map.set(key, disp); return; }
      // Prefer a spelling that has at least one uppercase letter over an
      // all-lowercase one; otherwise keep the first spelling we saw.
      const existingHasUpper = existing !== existing.toLowerCase();
      const newHasUpper = disp !== disp.toLowerCase();
      if (!existingHasUpper && newHasUpper) map.set(key, disp);
    };
    (state.quests || []).forEach(q => consider(q.location));
    (state.npcs || []).forEach(n => consider(n.location));
    (state.fleet || []).forEach(f => consider(f.location));
    // A Codex ship name is also a valid NPC location. Including it here makes
    // the NPC location datalist and case-normalisation line up with Crew links.
    (state.ships || []).forEach(ship => consider(ship.name));
    // v39.21: a Codex ship's home port is a place name too.
    (state.ships || []).forEach(ship => consider(ship.homePort));
    // v39.18: Gazetteer location records are first-class place names too, so a
    // promoted place shows in every location datalist even before anything is
    // tagged with it.
    (state.locations || []).forEach(loc => consider(loc.name));
    Utils._locationCanonicalCache = map;
    return map;
  },
  // Distinct canonical location names, alphabetically sorted (case-insensitive).
  knownLocations: () => Array.from(Utils.locationCanonicalMap().values())
    .sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase())),
  // Ship names remain valid NPC locations, but they should not be suggested as
  // Home Ports for other ships. A same-name entry is retained when it is also a
  // genuine Place record, so a settlement and ship sharing a name still works.
  knownHomePorts: () => {
    const shipNames = new Set((state.ships || []).map(ship => Utils.locationKey(ship && ship.name)).filter(Boolean));
    const placeNames = new Set((state.locations || []).map(loc => Utils.locationKey(loc && loc.name)).filter(Boolean));
    return Utils.knownLocations().filter(name => {
      const key = Utils.locationKey(name);
      return !shipNames.has(key) || placeNames.has(key);
    });
  },
  // Distinct canonical locations used by a specific set of records (so e.g. the
  // NPC filter only lists places NPCs are actually at, not every place in the
  // whole campaign). Canonicalised against the global map so spellings match.
  locationsForRecords: (records) => {
    const canon = Utils.locationCanonicalMap();
    const seen = new Map();
    (records || []).forEach(r => {
      const disp = Utils.tidyLocation(r.location);
      if (!disp) return;
      const key = disp.toLowerCase();
      const canonical = canon.get(key) || disp;
      seen.set(canonical.toLowerCase(), canonical);
    });
    return Array.from(seen.values()).sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()));
  },
  // Snap typed input to an existing location's spelling if one matches
  // case-insensitively; otherwise return the tidied text as-is (a new place).
  canonicalLocation: (input) => {
    const disp = Utils.tidyLocation(input);
    if (!disp) return '';
    return Utils.locationCanonicalMap().get(disp.toLowerCase()) || disp;
  },
  // <option> list for a shared <datalist> used by location inputs.
  locationDatalistOptions: () => Utils.knownLocations()
    .map(l => `<option value="${Utils.esc(l)}"></option>`).join(''),
  // Every distinct location with how many records use it (for the tidy tool).
  locationUsage: () => {
    const counts = new Map();
    const bump = (raw) => {
      const disp = Utils.tidyLocation(raw);
      if (!disp) return;
      counts.set(disp, (counts.get(disp) || 0) + 1);
    };
    (state.quests || []).forEach(q => bump(q.location));
    (state.npcs || []).forEach(n => bump(n.location));
    (state.fleet || []).forEach(f => bump(f.location));
    (state.ships || []).forEach(s2 => bump(s2.homePort)); // v39.21
    return Array.from(counts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()));
  },
  /* ---- Gazetteer (v39.18) -------------------------------------------------
     Location records enrich a place name; all cross-links below are DERIVED
     by case-insensitive name match, never stored, so they can't go stale. */
  // One derived index backs every Place row and Place sheet. Previously each
  // call scanned every NPC, quest, holding, ship, chart and marker again, which
  // became increasingly expensive as the campaign database grew.
  locationIndexes: () => {
    if (Utils._locationIndexCache) return Utils._locationIndexCache;
    const indexes = {
      records: new Map(), npcs: new Map(), quests: new Map(), holdings: new Map(),
      ships: new Map(), charts: new Map(), pins: new Map()
    };
    const add = (map, raw, value) => {
      const key = Utils.locationKey(raw);
      if (!key) return;
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(value);
    };
    (state.locations || []).forEach(loc => {
      const key = Utils.locationKey(loc.name);
      const had = key && indexes.records.get(key);
      if (key && (!had || (had.secret === true && loc.secret !== true))) indexes.records.set(key, loc);   // v48.14: an open one before a secret one of the same name
    });
    (state.npcs || []).forEach(row => add(indexes.npcs, row.location, row));
    (state.quests || []).forEach(row => add(indexes.quests, row.location, row));
    (state.fleet || []).forEach(row => add(indexes.holdings, row.location, row));
    (state.ships || []).forEach(row => add(indexes.ships, row.homePort, row));
    (state.maps || []).forEach(map => {
      add(indexes.charts, map.name, map);
      (map.pins || []).forEach(pin => add(indexes.pins, pin.label, { map, pin }));
    });
    Utils._locationIndexCache = indexes;
    return indexes;
  },
  locationRecordFor: (name) => {
    const key = Utils.locationKey(name);
    return key ? (Utils.locationIndexes().records.get(key) || null) : null;
  },
  // Everything tied to a place name: NPCs and quests located there, fleet
  // holdings there, and every map pin whose label matches (for "Show on map").
  locationLinks: (name) => {
    const key = Utils.locationKey(name);
    const idx = Utils.locationIndexes();
    return {
      npcs: idx.npcs.get(key) || [],
      quests: idx.quests.get(key) || [],
      holdings: idx.holdings.get(key) || [],
      ships: idx.ships.get(key) || [],
      charts: idx.charts.get(key) || [],
      pins: idx.pins.get(key) || []
    };
  },
  // Region tags are a second, flat vocabulary (deliberately NOT a hierarchy)
  // used by Gazetteer locations. Same canonicalisation trick as locations.
  knownRegions: () => {
    const map = new Map();
    (state.locations || []).forEach(l => {
      const disp = Utils.tidyLocation(l.region);
      if (!disp) return;
      const key = disp.toLowerCase();
      const existing = map.get(key);
      if (existing === undefined || (existing === existing.toLowerCase() && disp !== disp.toLowerCase())) map.set(key, disp);
    });
    return Array.from(map.values()).sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()));
  },
  regionDatalistOptions: () => Utils.knownRegions()
    .map(r => `<option value="${Utils.esc(r)}"></option>`).join('')
};

const Rules = {
  abilityMod(score) { return Math.floor((Utils.n(score) - 10) / 2); },
  moraleMod() { return Rules.abilityMod(state.ship.morale); },
  finalAbilityMod(score) { return Rules.abilityMod(score) + Rules.moraleMod(); },
  hasMod(id) { return !!state.fittings.find(f => f.id === id && f.equipped); },
  dailySupplyBurn() {
    const base = Math.round(Utils.n(state.ship.currentCrew) / 10);
    return Rules.hasMod('hold-endless-salt') ? Math.ceil(base / 2) : base;
  },
  daysSupplyLeft() {
    const supplies = Utils.n(Utils.getResource('supplies')?.qty);
    const burn = Rules.dailySupplyBurn();
    if (burn <= 0) return Infinity;
    return Math.ceil(supplies / burn);
  },
  cargoTons() { return state.resources.reduce((sum, r) => sum + Math.max(0, Utils.n(r.qty)) * Math.max(0, Utils.n(r.weightPerUnit)), 0); },
  cargoDisplay() { return `${Utils.fmtTons(Rules.cargoTons())}/${Utils.n(state.ship.maxCargoTons)} Tons`; },
  repairLimit(system, requestedAmount, lumberQty) {
    const requested = Math.max(0, Utils.int(requestedAmount));
    const missingHp = Math.max(0, Utils.n(system?.maxHp) - Utils.n(system?.hp));
    const availableLumber = Math.max(0, Utils.n(lumberQty));
    const actualRepair = Math.min(requested, missingHp, availableLumber);
    return { requested, missingHp, availableLumber, actualRepair };
  },
  weaponCrew() {
    return state.weaponSlots.reduce((sum, slot) => {
      if (!slot.manned) return sum;
      const weapon = Utils.getWeapon(slot.weaponId);
      return sum + Utils.n(weapon.crew);
    }, 0);
  },
  crewBalance() { return Utils.n(state.ship.currentCrew) - Utils.n(state.ship.operatingCrewRequired) - Rules.weaponCrew(); },
  infamy() { return Utils.n(state.ship.infamy); },
  impositionUsedToday() { return Utils.n(state.ship.impositionUsedDay, -1) === Utils.n(state.campaign.currentDay); },
  leviathanFangUsedToday() { return Utils.n(state.ship.leviathansFangUsedDay, -1) === Utils.n(state.campaign.currentDay); },
  // v36.6: Dead Man's Helm 1/day speed burst, same day-stamp pattern as the
  // Fang so it resets automatically when the campaign day advances.
  helmBurstUsedToday() { return Utils.n(state.ship.helmBurstUsedDay, -1) === Utils.n(state.campaign.currentDay); },
  usedImposition() {
    if (!Rules.impositionUsedToday()) return null;
    return ImpositionCatalogue.find(i => i.id === state.ship.impositionUsedId) || null;
  },
  availableImpositions() {
    const infamy = Rules.infamy();
    return ImpositionCatalogue.map(i => ({ ...i, unlocked: infamy >= Utils.n(i.threshold) }));
  },

  shipSystem(id) { return state.shipSystems.find(s => s.id === id) || null; },

  // Daily duties reset at dawn. Clear all `done` flags and record the day.
  resetDailyDuties() {
    (state.dailyDuties || []).forEach(d => { d.done = false; });
    state.dutiesResetDay = Utils.int(state.campaign.currentDay);
  },
  // Called on load: if the stored reset-day is behind the current day (e.g. the
  // browser was closed across a day change, or a cloud pull brought a newer
  // day), clear the checklist so stale ticks don't linger.
  resetDailyDutiesIfNewDay() {
    if (!Array.isArray(state.dailyDuties)) return;
    if (Utils.int(state.dutiesResetDay) !== Utils.int(state.campaign.currentDay)) {
      Rules.resetDailyDuties();
    }
  },
  dutiesDone() { return (state.dailyDuties || []).filter(d => d.done).length; },

  // Officer assigned to a given role name (or '' if unassigned).
  officerName(role) {
    const o = (state.officers || []).find(x => x.role === role);
    return o ? o.name : '';
  },
  speedText(feet) {
    const squareFeet = Utils.n(state.ship.squareFeet || 30) || 30;
    const squares = feet / squareFeet;
    const sqText = Number.isInteger(squares) ? String(squares) : squares.toFixed(1);
    return `${feet} ft (${sqText} sq)`;
  },
  effectiveSailSpeed(baseFeet) {
    const sails = Rules.shipSystem('sails');
    let speed = Utils.n(baseFeet);
    if (!sails || Utils.n(sails.maxHp) <= 0) return speed;
    if (Utils.n(sails.hp) <= 0) return 0;
    if (Utils.n(sails.hp) <= Utils.n(sails.maxHp) / 2) speed = Math.floor(speed / 2);
    return speed;
  },
  helmTurnDegrees() {
    const helm = Rules.shipSystem('helm');
    if (helm && Utils.n(helm.maxHp) > 0 && Utils.n(helm.hp) <= 0) return 0;
    let turn = Utils.n(state.ship.baseTurnDegrees || 45);
    if (Rules.hasMod('broad-rudder')) turn += 45;
    if (Rules.hasMod('dead-mans-helm')) turn += 45;
    return turn;
  },
  movementSummary() {
    const baseWater = Utils.n(state.ship.speedWaterFt || 60);
    const baseIntoWind = Utils.n(state.ship.speedIntoWindFt || 30);
    const baseWithWind = Utils.n(state.ship.speedWithWindFt || 90);
    const intoWindEffectiveBase = Rules.hasMod('everfull-sails') ? baseWithWind : baseIntoWind;
    const sails = Rules.shipSystem('sails');
    const sailNote = sails && sails.maxHp > 0 && sails.hp <= sails.maxHp / 2 && sails.hp > 0 ? 'sails at half HP: speed halved' : 'from sails';
    const effects = [];
    effects.push({ label:'Water Speed', value:Rules.speedText(Rules.effectiveSailSpeed(baseWater)), note:`base ${Rules.speedText(baseWater)}; ${sailNote}` });
    effects.push({ label:'With Wind', value:Rules.speedText(Rules.effectiveSailSpeed(baseWithWind)), note:`base ${Rules.speedText(baseWithWind)}; ${sailNote}` });
    effects.push({ label:'Into Wind / No Wind', value:Rules.speedText(Rules.effectiveSailSpeed(intoWindEffectiveBase)), note:Rules.hasMod('everfull-sails') ? 'Ever-full Sails uses with-wind speed' : `base ${Rules.speedText(baseIntoWind)}` });
    effects.push({ label:'Turning', value:Rules.helmTurnDegrees() > 0 ? `${Rules.helmTurnDegrees()}° per turn` : 'No turning', note:Rules.helmTurnDegrees() > 0 ? `base ${state.ship.baseTurnDegrees || 45}° from helm` : 'helm destroyed' });
    effects.push({ label:'Squares', value:`${state.ship.squareFeet || 30} ft = 1 square`, note:'used for ship movement' });
    if (Rules.hasMod('quick-release-sails')) effects.push({ label:'Sail Control', value:'Start/stop same turn', note:'Quick-Release Sails' });
    if (Rules.hasMod('clockwork-oars')) effects.push({ label:'Oars', value:'1 crew to operate', note:'Clockwork Oars' });
    if (Rules.hasMod('dead-mans-helm')) effects.push({ label:'Helm Burst', value: Rules.helmBurstUsedToday() ? 'Used today' : 'Double speed 1/day', note: Rules.helmBurstUsedToday() ? 'Dead Man’s Helm — resets on a new day' : 'Dead Man’s Helm' });
    return effects;
  },
  nextEvent() {
    const now = Utils.absHours(state.campaign.currentDay, state.campaign.currentHour);
    return state.timeEvents
      .filter(e => !e.completed && Utils.absHours(e.day, e.hour) >= now)
      .sort((a,b) => Utils.absHours(a.day,a.hour) - Utils.absHours(b.day,b.hour))[0] || null;
  },
  weaponPull() {
    const map = new Map();
    for (const slot of state.weaponSlots) {
      if (slot.weaponId === 'none') continue;
      const weapon = Utils.getWeapon(slot.weaponId);
      const key = weapon.name;
      const existing = map.get(key) || { name: weapon.name, count: 0, unmannedCount: 0, crew: 0, damage: weapon.damage, range: weapon.range, special: weapon.special || '' };
      existing.count += 1;
      if (slot.manned) {
        existing.crew += Utils.n(weapon.crew);
      } else {
        existing.unmannedCount += 1;
      }
      map.set(key, existing);
    }
    return [...map.values()].sort((a,b) => a.name.localeCompare(b.name));
  },
  unmannedWeaponsThatCanBeManned() {
    const spare = Rules.crewBalance();
    return state.weaponSlots
      .filter(slot => slot.weaponId !== 'none' && !slot.manned)
      .map(slot => ({ slot, weapon: Utils.getWeapon(slot.weaponId) }))
      .filter(x => Utils.n(x.weapon.crew) > 0 && spare >= Utils.n(x.weapon.crew));
  },
  warnings() {
    const warnings = [];
    const add = (type, text, cat) => warnings.push({ type, text, cat: cat || '' });
    const supplies = Utils.n(Utils.getResource('supplies')?.qty);
    const lumber = Utils.n(Utils.getResource('lumber')?.qty);
    const days = Rules.daysSupplyLeft();
    const cargo = Rules.cargoTons();
    const weaponCrew = Rules.weaponCrew();
    const crewBalance = Rules.crewBalance();
    const next = Rules.nextEvent();
    const quality = Utils.int(state.ship.morale);
    const qualityMod = Rules.moraleMod();

    // --- Morale (the 0-20 crew score) ---
    if (quality < 5) add('danger', `Morale is ${quality} (below 5): the captain must make a daily mutiny check or the crew may turn.`, 'Crew');
    if (quality <= 8) add('warn', `Morale is ${quality}, giving a modifier of ${Utils.signed(qualityMod)} to ship stats and crew checks.`, 'Crew');
    if (quality > 5 && quality <= 10) add('info', `Morale is ${quality} (10 or below): First Mate can Raise Morale, and shore leave restores it.`, 'Crew');
    if (state.ship.exhaustion > 0) add(state.ship.exhaustion >= 5 ? 'danger' : 'warn', state.ship.exhaustion >= 5 ? 'Crew exhaustion is at 5: the crew is incapacitated and a ship drops out of any chase.' : `Crew exhaustion is ${state.ship.exhaustion}/${state.ship.exhaustionMax}.`, 'Crew');

    // --- Crew sailing / weapon balance (Crew) ---
    if (state.ship.currentCrew > state.ship.maxCrew) add('warn', 'Crew is above max crew.', 'Crew');
    if (state.ship.currentCrew < state.ship.operatingCrewRequired) add('danger', `Crew is below operating requirement. Needs ${state.ship.operatingCrewRequired} to move (Undermanned: checks at disadvantage).`, 'Crew');
    if (state.ship.currentCrew < weaponCrew) add('danger', `Crew cannot fully man weapons. Weapons need ${weaponCrew} crew.`, 'Crew');
    if (crewBalance < 0) add('danger', `Cannot move and fire all manned weapons at once. Need ${state.ship.operatingCrewRequired + weaponCrew}, have ${state.ship.currentCrew}.`, 'Crew');
    const readyUnmanned = Rules.unmannedWeaponsThatCanBeManned();
    if (readyUnmanned.length) add('info', `Unmanned weapon ready: ${readyUnmanned[0].weapon.name} on ${readyUnmanned[0].slot.arc} ${readyUnmanned[0].slot.position}. ${readyUnmanned.length > 1 ? `${readyUnmanned.length} unmanned weapons could be crewed.` : 'You have enough spare crew to man it.'}`, 'Crew');

    // --- Supplies (Stores) ---
    if (supplies <= 0) add('danger', 'Supplies are empty. Each day adds 1 exhaustion and reduces morale by 4.', 'Stores');
    else if (Number.isFinite(days) && days <= 3) add('danger', `Supplies are critically low: about ${days} day(s) left at the current burn of ${Rules.dailySupplyBurn()}/day.`, 'Stores');
    else if (Number.isFinite(days) && days <= 7) add('warn', `Supplies are low: about ${days} day(s) left at ${Rules.dailySupplyBurn()}/day.`, 'Stores');

    // --- Lumber (Stores) ---
    if (lumber <= 0) add('danger', 'No lumber left for ship repairs.', 'Stores');
    else if (lumber <= 10) add('danger', `Lumber is critically low: ${lumber} left.`, 'Stores');
    else if (lumber <= 25) add('warn', `Lumber is low: ${lumber} left.`, 'Stores');

    // --- Cargo (Stores) ---
    if (cargo > state.ship.maxCargoTons) add('danger', `Cargo is over capacity: ${Rules.cargoDisplay()}.`, 'Stores');

    // --- Ship condition / components (Ship) ---
    const hull = Rules.shipSystem('hull');
    if (hull && hull.maxHp > 0) {
      if (hull.hp <= 0) add('danger', 'Hull is at 0 HP: the ship has the Sinking condition and will go down in 1 minute without magic.', 'Ship');
      else if (hull.hp <= hull.maxHp / 2) add('danger', `Hull below half (${hull.hp}/${hull.maxHp}): the ship is Broken — no full-wind speed and daily travel pace is halved.`, 'Ship');
    }
    const helm = Rules.shipSystem('helm');
    const sails = Rules.shipSystem('sails');
    if (helm && helm.maxHp > 0 && helm.hp <= 0) add('danger', 'Helm destroyed: the ship cannot turn.', 'Ship');
    if (sails && sails.maxHp > 0 && sails.hp <= 0) add('danger', 'Sails destroyed: the ship cannot move under sail.', 'Ship');
    else if (sails && sails.maxHp > 0 && sails.hp <= sails.maxHp / 2) add('warn', 'Sails are at half HP or lower: ship speed is halved.', 'Ship');
    const damaged = state.shipSystems.filter(s => s.maxHp > 0 && s.hp < s.maxHp);
    const critical = damaged.filter(s => (s.hp / s.maxHp) <= .25);
    // Components already called out specifically above (hull Broken/Sinking,
    // sails/helm destroyed or sails at half) shouldn't be repeated in the
    // generic damaged/critical lists.
    const calledOut = new Set();
    if (hull && hull.maxHp > 0 && hull.hp <= hull.maxHp / 2) calledOut.add(hull.id);
    if (helm && helm.maxHp > 0 && helm.hp <= 0) calledOut.add(helm.id);
    if (sails && sails.maxHp > 0 && sails.hp <= sails.maxHp / 2) calledOut.add(sails.id);
    const restCritical = critical.filter(s => !calledOut.has(s.id));
    const restDamaged = damaged.filter(s => !calledOut.has(s.id) && (s.hp / s.maxHp) > .25);
    if (restCritical.length) add('danger', `Critical ship damage: ${restCritical.map(s => `${s.name} ${s.hp}/${s.maxHp}`).join(', ')}.`, 'Ship');
    if (restDamaged.length) add('warn', `Damaged components: ${restDamaged.map(s => `${s.name} ${s.hp}/${s.maxHp}`).join(', ')}.`, 'Ship');

    // --- Schedule (Schedule) ---
    // v46.38 (Dave): say how many days to go.
    const until = next ? Math.max(0, Number(next.day) - Number(state.campaign.currentDay)) : 0;
    const when = until === 0 ? 'today' : until === 1 ? 'tomorrow' : `in ${until} days`;
    if (next) add('info', `Next event ${when}: ${Calendar.formatARShort(next.day)} (Day ${next.day}) — ${next.secret ? 'Secret event' : next.name}.`, 'Schedule');

    return warnings;
  }
};

/* Calendar: converts between the app's internal campaign day counter and the
   Golarion / Pathfinder "Absalom Reckoning" (AR) calendar so events can be
   entered and read either way. Pure functions, no UI. Leap day: every AR year
   divisible by 8 adds one day to Calistril (e.g. 4712 is a leap year). */
const Calendar = {
  MONTHS: [
    { name: 'Abadius', days: 31 },
    { name: 'Calistril', days: 28 },  // +1 in leap years
    { name: 'Pharast', days: 31 },
    { name: 'Gozran', days: 30 },
    { name: 'Desnus', days: 31 },
    { name: 'Sarenith', days: 30 },
    { name: 'Erastus', days: 31 },
    { name: 'Arodus', days: 31 },
    { name: 'Rova', days: 30 },
    { name: 'Lamashan', days: 31 },
    { name: 'Neth', days: 30 },
    { name: 'Kuthona', days: 31 }
  ],
  isLeapYear(year) { return year % 8 === 0; },
  monthDays(monthIndex, year) {
    const m = Calendar.MONTHS[monthIndex];
    return m.days + (monthIndex === 1 && Calendar.isLeapYear(year) ? 1 : 0);
  },
  daysInYear(year) { return Calendar.isLeapYear(year) ? 366 : 365; },

  // Absolute AR day number: count of days since a fixed origin (1 Abadius of
  // year 0). Lets us add/subtract whole days across year boundaries safely.
  arToAbsolute(day, monthIndex, year) {
    let total = 0;
    for (let y = 0; y < year; y++) total += Calendar.daysInYear(y);
    for (let i = 0; i < monthIndex; i++) total += Calendar.monthDays(i, year);
    return total + day; // day is 1-based
  },
  absoluteToAR(absolute) {
    let remaining = absolute;
    let year = 0;
    // Move forward year by year (years are small loops; campaigns span a few).
    while (remaining > Calendar.daysInYear(year)) { remaining -= Calendar.daysInYear(year); year++; }
    let monthIndex = 0;
    while (remaining > Calendar.monthDays(monthIndex, year)) { remaining -= Calendar.monthDays(monthIndex, year); monthIndex++; }
    return { day: remaining, monthIndex, monthName: Calendar.MONTHS[monthIndex].name, year };
  },

  // Campaign day 1 maps to the configured epoch AR date.
  epochAbsolute() {
    return Calendar.arToAbsolute(CAMPAIGN_EPOCH_MONTH_DAY, CAMPAIGN_EPOCH_MONTH_INDEX, CAMPAIGN_EPOCH_YEAR);
  },
  campaignDayToAR(campaignDay) {
    const abs = Calendar.epochAbsolute() + (Utils.int(campaignDay) - 1);
    return Calendar.absoluteToAR(abs);
  },
  arToCampaignDay(day, monthIndex, year) {
    const abs = Calendar.arToAbsolute(Utils.int(day), Utils.int(monthIndex), Utils.int(year));
    return abs - Calendar.epochAbsolute() + 1;
  },

  // Golarion's week is 7 days: Moonday → Sunday. Canonically 1 Abadius 4712 AR
  // is a Moonday, so we anchor the weekday cycle to 1 Abadius of the campaign's
  // epoch year. Index 0 = Moonday … 6 = Sunday.
  WEEKDAYS: [
    { name: 'Moonday', abbr: 'Mo' },
    { name: 'Toilday', abbr: 'To' },
    { name: 'Wealday', abbr: 'We' },
    { name: 'Oathday', abbr: 'Oa' },
    { name: 'Fireday', abbr: 'Fi' },
    { name: 'Starday', abbr: 'St' },
    { name: 'Sunday', abbr: 'Su' }
  ],
  // Absolute day number of 1 Abadius, epoch year — the Moonday we anchor to.
  weekdayAnchor() { return Calendar.arToAbsolute(1, 0, CAMPAIGN_EPOCH_YEAR); },
  // Weekday index (0=Moonday … 6=Sunday) for a campaign day.
  weekdayIndex(campaignDay) {
    const abs = Calendar.epochAbsolute() + (Utils.int(campaignDay) - 1);
    return ((abs - Calendar.weekdayAnchor()) % 7 + 7) % 7;
  },
  weekday(campaignDay) { return Calendar.WEEKDAYS[Calendar.weekdayIndex(campaignDay)]; },

  ordinal(n) {
    const s = ['th', 'st', 'nd', 'rd'], v = n % 100;
    return n + (s[(v - 20) % 10] || s[v] || s[0]);
  },
  // "14 Sarenith, 4712 AR"
  formatAR(campaignDay) {
    const d = Calendar.campaignDayToAR(campaignDay);
    return `${d.day} ${d.monthName}, ${d.year} AR`;
  },
  // Short form for tight spaces: "14 Sarenith"
  formatARShort(campaignDay) {
    const d = Calendar.campaignDayToAR(campaignDay);
    return `${d.day} ${d.monthName}`;
  }
};
