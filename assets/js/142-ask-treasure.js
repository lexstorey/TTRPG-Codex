/* web-v48.18: gold, stores and items in the Ask box.

   Alex: "why can't we add gold to the party/boat gold from the codex menu. or items or things
   like that I thought that's part of the codex". The model is never asked for this: the
   sentence is read here, so the sums are right, it is instant, and nothing about anyone's
   purse has to be sent.

     AskTreasure.read(q, marks)   { changes, why, whole } or null. `whole`: the sentence is about
                                  nothing else, so 134 answers without the PC.
     AskTreasure.card(c)          what a change does, for 134's Suggested change card
     AskTreasure.apply(c)         makes it, one commit with Undo; false when it can't be any more
     AskTreasure.facts(q)         what the today entry says when a question is about money or loot (133)
     AskTreasure.hint(q)          how to say it, when it is about money or loot and wasn't understood

   A change is { mode: 'treasure', ops }, and an op is one of
     { k: 'coin', purse, delta | set }          purse: { party } · { store: id } · { player, unit }
     { k: 'hp', id, delta | set }               a part of the ship repaired, one lumber a hit point (v48.19),
                                                damaged, or put at a number (v48.20)
     { k: 'new', item, qty, to }                to: a player's name, or '' for the ship's loot
     { k: 'move', type, id, qty, to }
     { k: 'drop', type, id, qty, how }          sold, used, given away, lost
   Secret items: one this person can't see reads as not there, and is never matched, counted or
   added to; one they can see is theirs to change on the item itself. */
const AskTreasure = (() => {
  'use strict';
  const str = v => String(v ?? '');
  const esc = v => Utils.esc(str(v));
  const num = n => Number(n).toLocaleString('en-GB');
  const cap = s => str(s).charAt(0).toUpperCase() + str(s).slice(1);

  // --- numbers and units ----------------------------------------------------------------
  const ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
  const TENS = ['twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
  const small = w => { const [a, b] = w.split('-'), o = ONES.indexOf(w), t = TENS.indexOf(a); return o >= 0 ? o : t >= 0 && (!b || ONES.indexOf(b) > 0) ? (t + 2) * 10 + (b ? ONES.indexOf(b) : 0) : null; };
  const WORDS = [...ONES.slice(1), ...TENS].join('|');
  // "two hundred and fifty" → 250; "a thousand" → 1000. "a dagger" is left alone.
  const digits = s => s.replace(new RegExp(`\\b(?:a|an|(?:${WORDS})(?:[- ](?:${ONES.slice(1, 10).join('|')}))?|\\d+(?:\\.\\d+)?) (?:hundred|thousand|dozen)(?: (?:hundred|thousand))?(?: (?:and )?(?:${WORDS})(?:-\\w+)?(?: hundred)?)?\\b|\\b(?:${WORDS})(?:-(?:${ONES.slice(1, 10).join('|')}))?\\b`, 'gi'), m => {
    let total = 0, part = 0;
    for (const w of m.toLowerCase().replace(/(\w+ty) (one|two|three|four|five|six|seven|eight|nine)\b/g, '$1-$2').split(' ')) {
      if (w === 'and') continue;
      if (w === 'a' || w === 'an') part = 1;
      else if (w === 'hundred') part = (part || 1) * 100;
      else if (w === 'dozen') part = (part || 1) * 12;
      else if (w === 'thousand') { total += (part || 1) * 1000; part = 0; }
      else if (/^\d/.test(w)) part += Number(w);
      else { const n = small(w); if (n == null) return m; part += n; }
    }
    return String(total + part);
  });
  const UNITS = 'gold(?: (?:pieces?|coins?))?|gps?|silver(?: (?:pieces?|coins?))?|sp|plunder|(?:points?|loads?|units?) of (?:plunder|supplies|lumber)|supplies|supply|lumber|platinum(?: (?:pieces?|coins?))?|pp|copper(?: (?:pieces?|coins?))?|coppers|cp|electrum(?: (?:pieces?|coins?))?|ep';
  const unitOf = u => { const s = str(u).toLowerCase(); return /^(gold|gp)/.test(s) ? 'gold' : /^(silver|sp)/.test(s) ? 'silver' : /plunder/.test(s) ? 'plunder' : /suppl/.test(s) ? 'supplies' : /lumber/.test(s) ? 'lumber' : /^(plat|pp)/.test(s) ? 'platinum' : /^(copper|cp)/.test(s) ? 'copper' : /^(electrum|ep)/.test(s) ? 'electrum' : ''; };
  const NUM = '(\\d[\\d,]*(?:\\.\\d+)?)(k)?';
  const value = (n, k) => Math.round(Number(str(n).replace(/,/g, '')) * (k ? 1000 : 1));
  const SOFT = '(?:(?:about|around|roughly|another|an extra|a further|exactly|only|the|our|an?) )*';
  const COIN = new RegExp(`^${SOFT}${NUM} ?(?:more |extra |of )?(${UNITS})(?: (?:more|extra|each|apiece|left|now|back|total|in total|worth of loot))*$`, 'i');

  // --- one coin in another (v48.19) -------------------------------------------------------
  // 1 platinum is 10 gold; 2 electrum, 10 silver or 100 copper are 1 gold. The shared money is
  // whole gold; a player's is gold and silver. Anything else is turned into those, and the card says so.
  const COPPER = { platinum: 1000, gold: 100, electrum: 50, silver: 10, copper: 1 };
  const isMoney = t => !!t && (t.coin === 'mix' || t.coin in COPPER);
  // { gold, silver, copper } from [[unit, n], …]: gold and silver stay as they were said.
  function mix(list) {
    const has = u => list.reduce((t, [x, n]) => t + (x === u ? n : 0), 0), odd = has('electrum') * 50 + has('copper');
    return { gold: has('gold') + has('platinum') * 10 + Math.floor(odd / 100), silver: has('silver') + Math.floor(odd % 100 / 10), copper: odd % 10 };
  }
  const listed = a => (a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}` : a[0] || '');
  const spell = m => listed(['gold', 'silver', 'copper'].filter(u => m[u]).map(u => `${num(m[u])} ${u}`));
  const inCopper = m => m.gold * 100 + m.silver * 10 + m.copper;
  // A money thing from what was said: plain gold or silver stays that.
  function cashOf(said, each) {
    const m = mix(said), only = said.length === 1 && (said[0][0] === 'gold' || said[0][0] === 'silver');
    return only ? { coin: said[0][0], n: said[0][1], each, said } : { coin: 'mix', n: m.gold, mix: m, each, said };
  }
  const times = (t, k) => (t.said ? cashOf(t.said.map(([u, n]) => [u, n * k]), t.each) : { ...t, n: t.n * k });
  const mixOf = t => t.mix || mix(t.said || [[t.coin, t.n]]);
  const saidAs = t => listed((t.said || [[t.coin, t.n]]).map(([u, n]) => `${num(n)} ${u}`));

  // --- purses ---------------------------------------------------------------------------
  const shipOn = () => !App.moduleOn || App.moduleOn('ship');
  const treasury = () => (App.treasury ? App.treasury() : null);
  const partyLabel = () => (treasury()?.scope === 'ship' ? 'Ship gold' : 'Party gold');
  const coinsOf = name => (state.playerCoins && typeof state.playerCoins === 'object' && state.playerCoins[name]) || null;
  const purseLabel = p => p.party ? partyLabel() : p.store ? (Utils.getResource(p.store)?.name || cap(p.store)) : `${App.displayName(p.player)} · ${cap(p.unit)}`;
  const purseHas = p => p.party ? Utils.n(treasury().get()) : p.store ? Utils.n(Utils.getResource(p.store)?.qty) : Utils.n(coinsOf(p.player)?.[p.unit]);
  const recorded = p => (p.player ? !!coinsOf(p.player) : true);
  function purseSet(p, n) {
    if (p.party) return void treasury().add(n - purseHas(p));
    if (p.store) { Utils.getResource(p.store).qty = n; return; }
    if (!state.playerCoins || typeof state.playerCoins !== 'object') state.playerCoins = {};
    const by = typeof devMode !== 'undefined' && devMode ? 'Dev' : (state.settings.playerName || 'Unknown');
    state.playerCoins[p.player] = { gold: 0, silver: 0, inspiration: 0, ...(coinsOf(p.player) || {}), [p.unit]: n,
      updatedAt: new Date().toISOString(), updatedBy: by, updatedByRole: by === 'Dev' ? 'dev' : by === App.dmName() ? 'dm' : by === p.player ? 'self' : 'player' };
  }

  // --- items ----------------------------------------------------------------------------
  const KINDS = [
    ['Potion', 'potion|elixir|philtre|philter|antidote|draught'], ['Scroll', 'scroll'], ['Wand/Rod/Staff', 'wand|rod|staff|stave'], ['Ring', 'ring'],
    ['Armor', 'armou?r|shield|helm|helmet|chainmail|buckler|breastplate|gauntlets?|bracers?'],
    ['Weapon', 'sword|longsword|shortsword|greatsword|dagger|axe|handaxe|battleaxe|greataxe|bow|longbow|shortbow|crossbow|mace|spear|rapier|cutlass|scimitar|pistol|musket|blunderbuss|warhammer|flail|halberd|trident|knife|arrow|whip|glaive|morningstar|harpoon|javelin'],
    ['Wondrous', 'cloak|boots?|gloves?|amulet|necklace|belt|bag|orb|circlet|goggles|figurine|compass|spyglass|talisman|robe|brooch|medallion|pendant'],
    ['Gem', 'gem|gemstone|ruby|sapphire|emerald|diamond|pearl|opal|amethyst|topaz|garnet|jewel|jade'],
    ['Art Object', 'painting|statue|statuette|tapestry|chalice|goblet|idol|vase|crown|tiara|sculpture'],
    ['Trade Good', 'cask|barrel|crate|keg|rum|brandy|wine|silk|spice|salt|tobacco|ivory|cloth'],
    ['Other', 'rope|torch|tent|lantern|tome|spellbook|lockpick|kit|grapple']
  ].map(([t, w]) => [t, new RegExp(`\\b(?:${w})s?\\b`, 'i')]);
  // The thing itself comes before "of": a ring of the ram is a ring.
  const kindOf = name => { const head = name.split(/ (?:of|with|in|from) /i)[0]; return (KINDS.find(([, re]) => re.test(head)) || [''])[0]; };
  const MAGIC = new Set(['Potion', 'Scroll', 'Wand/Rod/Staff']);
  const one = w => /(?:ss|us|boots|gloves|goggles|bracers|gauntlets)$/i.test(w) ? w : w.replace(/ies$/i, 'y').replace(/(ch|sh|x|ss)es$/i, '$1').replace(/s$/i, '');
  const single = name => { const at = name.search(/ (?:of|with) /i), head = at < 0 ? name : name.slice(0, at); return head.replace(/\S+$/, one) + (at < 0 ? '' : name.slice(at)); };
  const flat = s => str(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’']/g, '').replace(/[^\p{L}\p{N}+]+/gu, ' ').trim();
  const key = s => flat(s).split(' ').filter(w => !/^(?:the|an?)$/.test(w)).map(one).join(' ');
  const rows = () => [...(state.loot || []).map(r => ({ type: 'loot', r })), ...(state.playerItems || []).map(r => ({ type: 'playerItem', r }))]
    .filter(x => x.r && Utils.canViewSecret(x.r));
  const ownerName = o => { const r = (App.rosterEntries ? App.rosterEntries() : []).find(x => String(x.id) === str(o) || x.name === o); return r ? r.name : str(o); };
  const holderOf = x => (x.type === 'loot' ? '' : ownerName(x.r.owner));
  const holderLabel = name => (name ? App.displayName(name) : (treasury()?.scope === 'ship' ? 'Ship loot' : 'Party loot'));
  const qtyOf = r => Math.max(1, Utils.n(r.qty) || 1);
  const listOf = type => (type === 'loot' ? 'loot' : 'playerItems');
  const get = op => (state[listOf(op.type)] || []).find(r => String(r.id) === op.id);
  const NOT_THINGS = /^(?:it|its|that|this|them|these|those|him|her|us|me|one|some|any|all|more|less|everything|something|nothing|anything|stuff|things?|time|a hand|hand|chance|break|way|word|money|gold|coins?|loot|treasure|rest|help|news|trouble|lead|clue|quest|job|information|nerve|patience|mind|hope|faith|trust|advantage|inspiration|xp|levels?|points?|damage|turn)$/i;
  const VERBS = /\b(?:give|gives|gave|found|spent|sold|bought|paid|got|lost|took|went|is|are|was|were|has|have|had|says?|said|told|that|which|who|him|them)\b/i;

  // --- who, and where to ----------------------------------------------------------------
  // Marks (134's boxes) become ⟦0⟧ for the party's own people, ⟦s⟧ for its ship, ⟦x3⟧ for anyone else.
  const party = { party: true };
  const US = '(?:the |our )?(?:ship|boat|party|crew|group)|⟦s⟧';
  const FUND = 'gold|silver|money|coins?|purse|pot|funds?|coffers?|treasury|treasure|stores?|hold|loot|pile|stash|plunder|supplies|lumber|items?|inventory|pack|bag|stuff|things|pockets?';
  const everyone = () => App.playerNames();
  const meName = () => { const r = App.currentRosterEntry && App.currentRosterEntry(); return r && r.role !== 'dm' ? r.name : ''; };
  function whoIs(s, ctx) {
    const t = str(s).trim().toLowerCase().replace(/ (?:both|each)$/, m => { ctx.each = true; return ''; });
    if (/^(?:we|us)$/.test(t) && ctx.each) return { players: everyone(), all: true };
    if (new RegExp(`^(?:we|us|${US})$`).test(t)) return party;
    if (/^(?:everyone|everybody|(?:we|us) all|(?:each|all|every one) of us|each player|every player|all the players|the players)$/.test(t)) return { players: everyone(), all: true };
    if (/^(?:i|me|myself)$/.test(t)) return meName() ? { players: [meName()] } : { why: 'The DM doesn’t have a purse or items here. Say who it’s for.' };
    const m = t.match(/^⟦([\d,]+)⟧$/);
    if (m) return { players: m[1].split(',').map(i => ctx.names[i]), all: ctx.each };
    if (/^⟦x\d+⟧$/.test(t)) return { out: ctx.out[t.slice(1, -1)] };
    if (/^(?:the|an?|some) [\p{L}’' -]{2,30}$/u.test(t) && t.split(' ').length <= 4 && !new RegExp(`\\b(?:${FUND})\\b`).test(t)) return { out: t };
    return null;
  }
  // "the ship's gold", "the loot", "Wren's purse", "my gold"
  function whereIs(s, ctx) {
    const t = str(s).trim().toLowerCase().replace(/[’]/g, "'").replace(/^(?:the )?rest of /, '');
    const unit = (t.match(/\b(gold|silver|plunder|supplies|lumber)\b/) || [])[1] || '';
    const own = who => (who ? { ...who, unit } : null);
    let m;
    if (new RegExp(`^(?:my|my own) (?:${FUND})$`).test(t)) return own(whoIs('me', ctx));
    if ((m = t.match(new RegExp(`^(⟦[\\d,]+⟧)'s (?:own )?(?:${FUND})$`)))) return own(whoIs(m[1], ctx));
    if (new RegExp(`^(?:${US})(?:'s)?(?: (?:${FUND}))?$`).test(t) || new RegExp(`^(?:the |our )?(?:${FUND})$`).test(t) || new RegExp(`^(?:the |our )(?:shared|party|ship) (?:${FUND})$`).test(t)) return own(party);
    const w = whoIs(t, ctx);
    return w && !w.out ? own(w) : null;
  }

  // --- the thing ------------------------------------------------------------------------
  const TAIL = / (?:for|from|on|at|in|as|by|after|during|because|when|while|since|under|near|off|inside|behind|today|yesterday|tonight|last|this|out)\b.*$/i;
  function thing(s, ctx) {
    let t = str(s).trim().replace(/[,\s]+$/, '');
    const m = t.match(COIN) || t.replace(TAIL, '').match(COIN);
    if (m) { const u = unitOf(m[3]), n = value(m[1], m[2]), each = / (?:each|apiece)\b/i.test(t) || ctx.each; return u in COPPER ? cashOf([[u, n]], each) : { coin: u, n, each }; }
    const each = / (?:each|apiece)$/i.test(t) || ctx.each;
    t = t.replace(/ (?:each|apiece)$/i, '');
    let price = 0;
    t = t.replace(new RegExp(`,? (?:that(?:'|’)?s |which is )?worth (?:about |around )?${NUM} ?(?:gold(?: pieces?)?|gp)\\b.*$`, 'i'), (_, n, k) => { price = value(n, k); return ''; });
    const guard = t.match(/\bof protection from [\p{L}]+(?: and [\p{L}]+)?/iu);
    if (!guard) t = t.replace(TAIL, '');
    const a = t.match(/^(?:(\d+)(?: ?x)? (?:of )?(?:the |our )?|(the|our|his|her|their|my|that|this|an?|some)(?: (\d+))? )?(.+)$/i);
    if (!a) return null;
    // A name inside it is only a word of it ("a cask of Red Tide brandy"), except whose it is.
    if (/^⟦[^⟧]+⟧(?!')/.test(a[4])) return null;
    const back = v => v.replace(/⟦([^⟧]+)⟧/g, (_, k) => ctx.typed[k] || '');
    const said = /^⟦\d+⟧'s /.test(a[4]) ? a[4].match(/^⟦\d+⟧'s /)[0] + back(a[4].replace(/^⟦\d+⟧'s /, '')) : back(a[4]);
    const qty = Number(a[1] || a[3] || 1), name = (qty > 1 ? single(said) : said).trim().replace(/[.,!?]+$/, '');
    if (!name || new RegExp(`\\b\\d+ (?:${UNITS})\\b`, 'i').test(name) || name.length > 60 || name.split(/\s+/).length > 8 || NOT_THINGS.test(name) || VERBS.test(name) || qty > 9999 || qty < 1) return null;
    if (/^\d/.test(name) || new RegExp(`^(?:${UNITS})$`, 'i').test(name)) return null;
    const own = name.match(/^⟦(\d+)⟧['’]s (.+)$/);   // "Sorrel's spyglass"
    const label = own ? own[2] : name;
    return { item: cap(label), qty, price, each, of: own ? ctx.names[own[1]] : '', the: !!own || /^(?:the|our|his|her|their|my|that|this)$/i.test(a[2] || ''), bare: !a[1] && !a[2] && !a[3] };
  }
  // Several of them: "200 gold, a wand of sleep and 2 rubies". All of them or none.
  function things(s, ctx) {
    const whole = thing(s, ctx);
    const parts = str(s).split(/,? and |, | & | plus /i).filter(Boolean);
    if (parts.length < 2) return whole ? [whole] : null;
    const all = parts.map(p => thing(p, ctx));
    if (!all.every(Boolean)) return null;
    // "12 platinum, 40 silver and 350 copper" is one sum of money.
    const money = all.filter(isMoney);
    if (money.length < 2) return all;
    const sum = cashOf(money.flatMap(t => t.said), money.some(t => t.each));
    return all.filter(t => !isMoney(t) || t === money[0]).map(t => (t === money[0] ? sum : t));
  }
  // The item meant, among those this person can see. { hit } · { why } · {} when there is none.
  // `ours`: one we must have already, so "brandy" is the cask of Red Tide brandy.
  function find(t, from, ours) {
    const want = key(t.item), words = want.split(' ');
    let pool = rows().filter(x => (from == null ? true : holderOf(x) === from));
    if (t.of) pool = pool.filter(x => holderOf(x) === t.of || key(x.r.name).startsWith(key(App.displayName(t.of)).split(' ')[0]));
    let hits = pool.filter(x => key(x.r.name) === want);
    if (!hits.length && (ours || t.the || t.qty > 1 || !kindOf(t.item))) hits = pool.filter(x => { const has = key(x.r.name).split(' '); return words.every(w => has.includes(w)); });
    if (!hits.length) return {};
    const best = hits.filter(x => x.type === 'loot').length === 1 && from == null ? hits.filter(x => x.type === 'loot') : hits;
    if (best.length > 1) return { why: `Which one: ${best.slice(0, 4).map(x => `${x.r.name} (${holderLabel(holderOf(x))})`).join(' or ')}?` };
    if (best[0].r.secret === true) return { why: `${best[0].r.name} is a secret entry, and the Ask box leaves those alone. Make that change on the entry itself.` };
    return { hit: best[0] };
  }

  // --- ops ------------------------------------------------------------------------------
  const STORE = ['plunder', 'supplies', 'lumber'];
  const fail = why => ({ why });
  // Where this much of this coin goes for this holder: a purse, or why not.
  function purse(who, unit) {
    if (unit in COPPER && unit !== 'gold' && unit !== 'silver') return fail(`Codex+ keeps gold and silver. Say the whole amount in ${who.party ? 'gold' : 'those'}: 1 ${unit} is ${{ platinum: '10 gold', electrum: '5 silver', copper: 'a hundredth of a gold' }[unit]}.`);
    if (STORE.includes(unit)) {
      if (!who.party) return fail(`${cap(unit)} ${unit === 'supplies' ? 'are' : 'is'} kept with the ship, not by one person.`);
      if (!shipOn() || !Utils.getResource(unit)) return fail(`${cap(unit)} ${unit === 'supplies' ? 'are' : 'is'} kept on the ship, and Ship is turned off in this campaign.`);
      return { store: unit };
    }
    if (who.party) return unit === 'silver' ? fail('The shared money is kept in gold. Say it in gold, or say whose silver it is.')
      : treasury() && (treasury().scope !== 'ship' || Utils.getResource('shipGold')) ? { party: true } : fail('This campaign has no shared gold to add to.');
    return { player: who.players[0], unit };
  }
  // --- repairs (v48.19): one lumber mends one hit point, as on Ship › Helm --------------------
  const PART = "(?:the |our |its )?(?:(?:ship|boat|⟦s⟧)(?:'s)? )?(hull|helm|wheel|rudder|sails?|sail|rigging|masts?|weapons|guns|ship|boat|⟦s⟧|repairs|damage)(?: (?:repairs?|damage|up))?";
  const parts = () => (state.shipSystems || []).filter(p => p && Utils.n(p.maxHp) > 0);
  const hurt = p => Math.max(0, Utils.n(p.maxHp) - Utils.n(p.hp));
  // The part meant. "The ship" and "repairs" are whichever is damaged, when only one is.
  function partOf(word) {
    const w = str(word).toLowerCase(), id = /^hull/.test(w) ? 'hull' : /^(?:helm|wheel|rudder)/.test(w) ? 'helm' : /^(?:sail|rigging|mast)/.test(w) ? 'sails' : /^(?:weapons|guns)/.test(w) ? 'weapons' : '';
    if (id) return { part: parts().find(p => p.id === id) || null };
    const bad = parts().filter(hurt);
    return bad.length > 1 ? fail(`Which part: ${bad.map(p => `${p.name} (${num(Utils.n(p.hp))} of ${num(Utils.n(p.maxHp))})`).join(' or ')}?`) : { part: bad[0] || null };
  }
  // `n` lumber on a part; null for as much as it needs. `used`: they said the lumber is spent.
  function repair(word, n, used) {
    const got = partOf(word), store = purse(party, 'lumber');
    if (got.why || store.why) return got.why ? got : store;
    const p = got.part, need = p ? hurt(p) : 0, has = purseHas(store);
    if (!p || !need) {
      if (!used) return p ? fail(`${p.name} is already at its full ${num(Utils.n(p.maxHp))}.`) : fail('Nothing on the ship needs repairing.');
      const spent = coin(party, { coin: 'lumber', n }, -1);
      if (spent.why) return spent;
      const ops = spent.ops; ops.note = p ? `${p.name} is already at its full ${num(Utils.n(p.maxHp))}, so only the lumber changes.` : 'Nothing on the ship needs repairing, so only the lumber changes.';
      return [ops];
    }
    if (has <= 0 || (n != null && has < Math.min(n, need))) return fail(has > 0 ? `There is only ${num(has)} lumber.` : 'There’s no lumber to repair with.');
    const put = Math.min(n == null ? need : n, need, has);
    if (!put) return null;
    const ops = [{ k: 'hp', id: String(p.id), delta: put }, { k: 'coin', purse: store, delta: -put }];
    if (n != null && n > put) ops.note = `${p.name} only needed ${num(put)}.`;
    else if (put < need && n == null) ops.note = `That’s all the lumber. ${p.name} needs ${num(need - put)} more.`;
    return [ops];
  }
  // --- damage (v48.20): "Hull hurt 20", "The sails are at 60". No lumber comes into it.
  // Alex typed "Hull hurt 20"; the model answered that it had been damaged, and nothing had changed.
  const whole = word => /^(?:ship|boat|⟦s⟧|damage)$/i.test(str(word));
  function struck(word, n) {
    const p = whole(word) ? parts().find(x => x.id === 'hull') : partOf(word).part;
    if (!p || !n) return null;
    const has = Utils.n(p.hp);
    if (has <= 0) return fail(`${p.name} is already at 0.`);
    const ops = [{ k: 'hp', id: String(p.id), delta: -Math.min(n, has) }];
    ops.note = n > has ? `${p.name} only had ${num(has)} left.` : whole(word) ? `Taken off the hull. If another part was hit, name it, like “The sails took ${num(n)} damage”.` : '';
    return [ops];
  }
  function stands(word, n) {
    const p = whole(word) ? null : partOf(word).part;
    if (!p) return null;
    if (n > Utils.n(p.maxHp)) return fail(`${p.name} has ${num(Utils.n(p.maxHp))} at most.`);
    if (n === Utils.n(p.hp)) return fail(`${p.name} is already at ${num(n)}.`);
    return [[{ k: 'hp', id: String(p.id), set: n }]];
  }
  // v48.21: any order. "Damage the hull 20" was missed for want of a "by". One part, one number, one
  // word for damage or repair, and nothing else but the small words: that can only mean one thing.
  const LITTLE = new Set("the our ship ships ship's its a an by for of on in to from off another about around roughly more extra some up please can could you just now has have had been was were got gets take takes took taken they it point points hp".split(' '));
  function loose(c) {
    const all = c.toLowerCase().replace(/⟦s⟧/g, 'ship').replace(/\b(?:hit|hull) points?\b/g, 'points').replace(/(^|\s)[-−]\s?(?=\d)/g, '$1minus ').match(/[\d,]*\d|[\p{L}']+|[^\s\p{L}\d]/gu) || [];
    const is = re => all.filter(w => re.test(w)), n = is(/\d/), part = is(/^(?:hull|helm|wheel|rudder|sails?|rigging|masts?|weapons|guns)$/);
    const mend = is(/^(?:repair|fix|patch|mend|heal|restore)(?:s|es|ed|d|ing)?$/), harm = is(/^(?:damage[ds]?|hurts?|hits?|struck|strikes?|shot|lose|loses|lost|suffer(?:s|ed)?|minus|down)$/), took = is(/^(?:take|takes|took|taken)$/);
    if (n.length !== 1 || part.length !== 1 || !(mend.length || harm.length || took.length)) return null;
    // "to 20" is a number to end at; "2 sails" is two of them.
    const at = all.indexOf(n[0]);
    if (/^(?:to|at|is)$/.test(all[at - 1] || '') || (all[at + 1] === part[0] && !/^(?:hull|helm|rudder)$/.test(part[0]))) return null;
    const known = w => LITTLE.has(w) || n.includes(w) || part.includes(w) || mend.includes(w) || harm.includes(w) || (w === 'we' && (mend.length || took.length || harm.some(x => /^(?:lose|lost|suffer)/.test(x))));
    if (!all.every(known)) return null;
    return mend.length ? repair(part[0], value(n[0]), false) : struck(part[0], value(n[0]));
  }
  const names = who => (who.players || []).length;
  // +n or −n of a coin for a holder; one op a person.
  function coin(who, t, sign, soft) {
    if (who.players && who.players.length > 1 && !t.each && !who.all) return fail(`Say how much each of them ${sign > 0 ? 'gets' : 'pays'}, like “50 gold each”.`);
    const each = who.players ? who.players.map(p => ({ players: [p] })) : [who];
    const ops = [];
    let list = [[t.coin, t.n]];
    if (isMoney(t)) {
      const m = mixOf(t);
      if (who.party && t.coin !== 'gold') {
        const cp = inCopper(m), left = mix([['copper', cp % 100]]), whole = Math.floor(cp / 100);
        if (!whole) return fail(`${cap(saidAs(t))} is less than 1 gold, and the shared money is kept in whole gold.`);
        if (cp % 100 && sign < 0) return fail(`The shared money is kept in whole gold, and ${saidAs(t)} is ${spell({ ...left, gold: whole })}. Say it in gold.`);
        list = [['gold', whole]];
        ops.note = `${cap(saidAs(t))} is ${num(whole)} gold${cp % 100 ? `. ${cap(spell(left))} left over, which isn’t counted` : ''}.`;
      } else if (t.coin === 'mix') {
        list = [['gold', m.gold], ['silver', m.silver]].filter(([, n]) => n);
        if (!list.length) return fail(`${cap(saidAs(t))} is less than 1 silver, and Codex+ keeps gold and silver.`);
        if (m.copper || t.said.some(([u]) => u !== 'gold' && u !== 'silver')) ops.note = `${cap(saidAs(t))} is ${spell({ ...m, copper: 0 })}${m.copper ? `. ${num(m.copper)} copper left over, which isn’t counted` : ''}.`;
      }
    }
    for (const w of each) for (const [unit, n] of list) {
      const p = purse(w, unit);
      if (p.why) return p;
      if (sign < 0) {
        const who1 = w.party ? '' : App.displayName(p.player);
        if (!recorded(p)) { if (soft) continue; return fail(`${who1}’s coins aren’t written down yet. Say what they have first, like “${who1} has 100 gold”.`); }
        if (purseHas(p) < n) return fail(w.party ? (p.store ? `There ${unit === 'supplies' ? 'are' : 'is'} only ${num(purseHas(p))} ${unit}.` : `There’s only ${num(purseHas(p))} gold in the ${partyLabel().toLowerCase()}.`) : `${who1} only has ${num(purseHas(p))} ${unit} written down.`);
      }
      if (n > 0) ops.push({ k: 'coin', purse: p, delta: sign * n });
    }
    return { ops };
  }
  function make(t, to, sure, ctx) {
    const kind = kindOf(t.item);
    if (!sure && !kind) return null;
    if (ctx.named.has(flat(t.item))) return null;   // "we found Old Tam" is not an item
    return { ops: [{ k: 'new', item: { name: t.item, type: kind || 'Other', rarity: MAGIC.has(kind) ? 'common' : 'mundane', price: t.price || 0 }, qty: t.qty, to }] };
  }
  const short = (r, n) => fail(`There ${qtyOf(r) === 1 ? 'is' : 'are'} only ${num(qtyOf(r))} ${r.name}, not ${num(n)}.`);
  const move = (x, qty, to) => qty > qtyOf(x.r) ? short(x.r, qty) : holderOf(x) === to ? fail(`${x.r.name} is already ${to ? `with ${App.displayName(to)}` : 'in the loot'}.`) : { ops: [{ k: 'move', type: x.type, id: String(x.r.id), qty, to }] };
  const drop = (x, qty, how) => qty > qtyOf(x.r) ? short(x.r, qty) : { ops: [{ k: 'drop', type: x.type, id: String(x.r.id), qty, how }] };
  const join = list => {
    const bad = list.find(r => !r || r.why);
    if (bad !== undefined) return bad || null;
    const ops = list.flatMap(r => r.ops), notes = [...new Set(list.map(r => r.ops.note).filter(Boolean))];
    // From one purse to another both sides say it; the fuller one is the player's.
    if (notes.length) ops.note = notes[notes.length - 1];
    return { ops };
  };
  // Every thing in the sentence, each its own change.
  const each = (list, fn) => { const got = list.map(fn); const bad = got.find(r => !r || r.why); return bad === undefined ? got.map(r => r.ops).filter(o => o.length) : bad || null; };

  // From somebody to somebody. `from`: null (nobody said), party, players or out.
  function hand(list, from, to, ctx, sure = true) {
    if (!to || to.why || (from && from.why)) return to && to.why ? to : from && from.why ? from : null;
    if (to.out && (!from || from.out)) return null;
    const got = each(list, t => {
      if (t.coin) {
        const plus = to.out ? { ops: [] } : coin(to, t, 1);
        const all = names(to) > 1 ? times(t, names(to)) : t;
        return join([from && !from.out ? coin(from, all, -1, !to.out) : { ops: [] }, plus]);
      }
      const targets = to.party ? [''] : to.players || [null];
      if (targets.length > 1 && !t.each && !to.all) return fail('Say what each of them gets, like “a potion of healing each”.');
      // One given by somebody outside the party is new; otherwise it is the one we have.
      const src = from && from.players ? from.players[0] : from && from.party ? '' : null;
      const f = src != null ? find(t, src) : {};
      const got = f.hit || f.why ? f : from && from.out ? {} : src == null ? (t.the || t.bare ? find(t) : find(t, '')) : {};
      if (got.why) return got;
      if (to.out) return got.hit ? drop(got.hit, t.qty, `Given to ${to.out.replace(/^(the|an?|some) /i, '$1 ')}`) : null;
      if (got.hit && targets.length > 1 && t.qty * targets.length > qtyOf(got.hit.r)) return short(got.hit.r, t.qty * targets.length);
      return join(targets.map(p => (got.hit ? move(got.hit, t.qty, p) : make(t, p, sure, ctx))));
    });
    // "Mira gave Wren 50 gold": somebody else's money, so the ship isn't offered (v48.22).
    if (Array.isArray(got) && from && from.out && from !== out) got.forEach(ops => { ops.theirs = true; });
    return got;
  }
  const out = { out: 'someone' };

  // --- the sentences --------------------------------------------------------------------
  const PRE = /^(?:please|can you|could you|will you|would you|ok(?:ay)?|so|also|now|then|and|but|hey|oh|today|yesterday|tonight|just|actually|we'?ll)[, ]+/i;
  const UNSURE = /\b(?:not|never|didn'?t|don'?t|doesn'?t|won'?t|can'?t|couldn'?t|wasn'?t|haven'?t|hasn'?t|if|should|could|might|would|may|will|want|wants|wanted|need|needs|needed|owes?|owed|wish|hopes?|promised?|promises|offers?|offered|tried|try|tries|going to|gonna|plans?|almost|nearly|reward|about to)\b/i;
  const WHO = `(?:we(?: each| all)?|us(?: each| all)?|i|me|myself|everyone|everybody|(?:each|all) of us|(?:each|every) player|the players|⟦[\\dsx,]+⟧(?: each| both)?|${US}|(?:the|an?|some) [\\p{L}’'-]+(?: [\\p{L}’'-]+)?)`;
  const re = s => new RegExp(`^${s}$`, 'iu');
  const S = `(?:(${WHO}) )`;
  const GIVE = '(?:give|gives|gave|hand|hands|handed|pay|pays|paid|send|sends|sent|lend|lends|lent|pass|passes|passed|award|awards|awarded|grant|grants|granted)(?: over| back)?';
  const PTS = '(?: ?(?:hp|hit points?|hull points?|points?|damage|points? of damage))?', FROM = '(?:from|in|during|after|by|off) [^\\d]+';
  const R = {
    split: re(`(?:split|share|divide) (.+?) (?:evenly |equally )?(?:between|among|amongst) (${WHO}|⟦[\\d,]+⟧)(?: evenly| equally)?`),
    sell: re(`${S}?(?:sell|sells|sold)(?: off)? (.+?)(?: to (.+?))? for (?:a total of )?(.+)`),
    sellBare: re(`${S}?(?:sell|sells|sold)(?: off)? (.+)`),
    buy: re(`${S}?(?:buy|buys|bought|purchased)(?: (?:us|me|ourselves|myself))? (.+?)(?: (?:from|off|at|in) (.+?))? for (.+)`),
    give: re(`${S}?${GIVE} (${WHO}) (.+)`),
    giveTo: re(`${S}?${GIVE} (.+) to (.+)`),
    from: re(`${S}?(?:take|takes|took|taken|remove|removes|removed|subtract|deduct|withdraw|withdraws|withdrew|grab|grabs|grabbed|use|uses|used|spend|spends|spent|borrow|borrowed) (.+) (?:from|out of|off) (.+)`),
    add: re(`${S}?(?:add|adds|added|put|puts|store|stored|stash|stashed|deposit|deposits|deposited|drop|dropped|move|moves|moved|return|returns|returned|log|record|chuck|throw|threw)(?: back)? (.+) (?:to|into|in|on|with) (.+)`),
    addBare: re('(?:add|\\+|plus|log|record) ?(.+)'),
    lessBare: re('(?:remove|subtract|deduct|minus|less|-|−) ?(.+)'),
    set: re(`(?:set|change|make|update|correct|fix) (.+?) (?:to|at|as|be) ${SOFT}${NUM}(?: ?(${UNITS}))?`),
    is: re(`(.+?) (?:is|are|=|should be|is now|are now|is at|are at|is down to|is up to) (?:now |only |at )?${NUM}(?: ?(${UNITS}))?(?: now| left)?`),
    has: re(`${S}(?:now )?(?:have|has|are at|is at|are down to|is down to|are up to|is up to|hold|holds) (?:now |only |exactly |got )*${NUM} ?(${UNITS})(?: left| now| total| in total| altogether| on (?:me|us|them|board))*`),
    cost: re(`(.+) costs? (us|me|⟦[\\d,]+⟧) (.+)`),
    gain: re(`${S}?(find|finds|found|get|gets|got|gain|gains|gained|receive|receives|received|earn|earns|earned|win|wins|won|loot|loots|looted|make|makes|made|take|takes|took|collect|collects|collected|pick up|picks up|picked up|steal|steals|stole|recover|recovers|recovered|claim|claims|claimed|keep|keeps|kept|grab|grabs|grabbed|pocketed|(?:were|was|been|is|are|got) (?:given|paid|awarded|handed|sent|gifted))(?: back)? (.+)`),
    mendWith: re(`${S}?(?:use|uses|used|spend|spends|spent|put) ${SOFT}${NUM} (?:units? of |points? of )?lumber (?:on|to|into|for|in|repairing|fixing|patching)(?: (?:repairing|fixing|patching|mending|repair|fix|patch|mend))?(?: up)? ${PART}`),
    mend: re(`${S}?(?:repair|repairs|repaired|fix|fixes|fixed|patch|patches|patched|mend|mends|mended|heal|heals|healed)(?: up)? ${PART}(?: (?:by|for|with|using) ${SOFT}${NUM}(?: (?:hp|hit points?|points?|lumber|points? of (?:damage|lumber)))?)?`),
    struck: re(`${PART} (?:(?:has|have|was|were|is|are|got|gets|just|been|also) )*(?:hurt|hurts|damaged|hit|hits|struck|shot|take|takes|took|taken|lose|loses|lost|suffer|suffers|suffered|down|dropped|minus|-) ?(?:(?:a )?(?:hit|damage|down) )?(?:(?:by|for|of) )?${SOFT}${NUM}${PTS}(?: ${FROM})?`),
    strike: re(`(?:(?:they|it|he|she|something|someone|⟦x\\d+⟧|please) )?(?:damage|damages|damaged|hit|hits|hurt|hurts|struck|shot) ${PART} (?:by|for|with) ${SOFT}${NUM}${PTS}(?: ${FROM})?`),
    hurtTo: re(`(?:(?:we|the ship|our ship|they|it|he|she|⟦s⟧|⟦x\\d+⟧) )?(?:(?:has|have|just) )*(?:(?:take|takes|took|taken|suffer|suffers|suffered|deal|do|did|dealt|add) )?${SOFT}${NUM} ?(?:(?:points?|hp|hit points?) of )?(?:damage|hp|hit points?|points?|off)?(?: (?:was )?(?:done|dealt))? (?:to|on|off|from) ${PART}(?: ${FROM})?`),
    hurtOf: re(`(?:(?:we|the ship|our ship|⟦s⟧) )?(?:take|takes|took|suffered|lost) ${SOFT}${NUM} (?:points? of )?(hull|helm|rudder|sails?|rigging|masts?|weapons)(?: (damage|hp|hit points?|points?))?(?: ${FROM})?`),
    stands: re(`(?:(?:set|put) )?${PART}(?:'s)?(?: (?:hp|hit points?))? ?(?:(?:is|are|'s|was|now|down|back|up|only|sits?|dropped|drops|fell|went|has|have) )*(?:(?:at|on|to|got|has|have|is|are|now) )(?:(?:about|only|now) )*${NUM}(?: (?:hp|hit points?|points?))?(?: (?:left|now|remaining|out of \\d+|of \\d+))*`),
    lose: re(`${S}?(spend|spends|spent|lose|loses|lost|pay|pays|paid|donate|donates|donated|burn|burned|burnt|waste|wasted|gambled away|gave away|give away|used up|use|uses|used|drink|drinks|drank|eat|eats|ate|read|consume|consumes|consumed|quaffs?|quaffed|break|broke) (.+)`)
  };
  const TAKING = /^(?:take|takes|took|claim|claims|claimed|keep|keeps|kept|grab|grabs|grabbed|get|gets|pick|picks|picked)/i;
  const PAST = /^(?:found|got|gained|received|earned|won|looted|made|collected|picked up|recovered|spent|lost|paid|used|stole|donated)/i;

  // One person's part of it: whole gold, and silver when it was more than gold that was said.
  const shareOf = (t, n) => {
    if (t.coin !== 'mix') return t.said ? cashOf([[t.coin, Math.floor(t.n / n)]], true) : { ...t, n: Math.floor(t.n / n), each: true };
    const m = mix([['copper', Math.floor(inCopper(mixOf(t)) / n)]]);
    return cashOf([['gold', m.gold], ['silver', m.silver]].filter(([, x]) => x), true);
  };
  const cash = (s, ctx) => { const l = things(s, ctx); return l && l.length === 1 && isMoney(l[0]) ? l[0] : null; };
  // One clause: an array of op lists (a change each), { why }, or null when it isn't about this.
  function clause(raw, ctx, who0) {
    let c = raw.trim().replace(/^[\s,–-]+(?=\D)/, '').replace(/[\s.,!?]+$/, ''), m, r;
    while (PRE.test(c)) c = c.replace(PRE, '');
    c = c.replace(/\b(we|i|⟦[\dsx,]+⟧) (?:have|has|had) (?=(?:just |now |also )*(?:found|got|gained|received|earned|won|looted|made|taken|collected|picked|recovered|spent|lost|paid|sold|bought|given|been|used|put|added)\b)/i, '$1 ').replace(/\b(we|i)[’']ve (?=got \d)/i, '$1 have ').replace(/\b(we|i)[’']ve /i, '$1 ')
      .replace(/^((?:we|i|⟦[\dsx,]+⟧)) (?:just|also|finally|already|then|now) (?!have|has|at)/i, '$1 ').replace(/\btaken\b/i, 'took');
    ctx.each = false;
    const who = (s, dflt) => (s ? whoIs(s, ctx) : dflt || null);
    const amount = (n, k) => value(n, k);
    // Set: "the ship's gold is 2,000", "Wren has 50 gold".
    const setTo = (w, unit, n) => {
      if (!w || w.out) return null;
      if (w.why) return w;
      if (w.players && w.players.length > 1 && !w.all) return null;
      const got = (w.players ? w.players.map(p => ({ players: [p] })) : [w]).map(x => purse(x, unit));
      const bad = got.find(p => p.why);
      if (bad) return bad;
      const same = got.every(p => recorded(p) && purseHas(p) === n);
      return same ? fail(`${purseLabel(got[0])} is already ${num(n)}.`) : [got.map(p => ({ k: 'coin', purse: p, set: n }))];
    };
    if ((m = c.match(R.set)) || (m = c.match(R.is))) {
      const w = whereIs(m[1], ctx), unit = unitOf(m[4]) || (w && w.unit);
      if (w && unit) return setTo(w, unit, amount(m[2], m[3]));
    }
    if (UNSURE.test(c)) return null;
    if (shipOn()) {
      if ((m = c.match(R.mendWith)) && !(m[1] && whoIs(m[1], ctx)?.out)) return repair(m[4], amount(m[2], m[3]), true);
      // "We did 20 damage to the hull" is as likely somebody else's hull, so only an order says "do".
      if ((m = c.match(R.struck)) || (m = c.match(R.strike))) return struck(m[1], amount(m[2], m[3]));
      if ((m = c.match(R.hurtTo)) && (/\bdamage\b/i.test(c) || (!whole(m[3]) && /\boff\b|^take\b.* from\b/i.test(c)))
        && (/\bour\b/i.test(c) || !/^(?:we|they|he|she|it|⟦x\d+⟧) (?:have |has |just )*(?:do|did|deal|dealt|add)\b/i.test(c))) return struck(m[3], amount(m[1], m[2]));
      // "We lost 2 sails" is two sails gone, not two points.
      if ((m = c.match(R.hurtOf)) && (m[4] || /^(?:hull|helm|rudder)$/i.test(m[3]))) return struck(m[3], amount(m[1], m[2]));
      // "Hull damage is 20" isn't a hull at 20.
      if (!/\bdamage\b/i.test(c) && (m = c.match(R.stands))) return stands(m[1], amount(m[2], m[3]));
      if ((m = c.match(R.mend)) && !(m[1] && whoIs(m[1], ctx)?.out)) return repair(m[2], m[3] ? amount(m[3], m[4]) : null, false);
      const free = loose(c);
      if (free) return free;
    }
    if ((m = c.match(R.has))) return setTo(whoIs(m[1], ctx), unitOf(m[4]), amount(m[2], m[3]));
    if ((m = c.match(R.split))) {
      const from = m[1].match(/^(.+?) (?:from|out of) (.+)$/i), src = from && whereIs(from[2], ctx);
      const list = things(from ? from[1] : m[1], ctx), w = whoIs(/^us$/i.test(m[2]) ? 'all of us' : m[2], ctx);
      if (!list || !w || !w.players || !w.players.length || list.some(t => !t.coin)) return null;
      const n = w.players.length;
      if (list.some(t => (isMoney(t) ? inCopper(mixOf(t)) < n * 10 : t.n < n) || (t.coin !== 'mix' && t.n < n))) return null;
      const done = each(list, t => { const share = shareOf(t, n); return join([src ? coin(src, times(share, n), -1) : { ops: [] }, coin(w, share, 1)]); });
      if (Array.isArray(done)) list.forEach((t, i) => { const left = t.coin === 'mix' ? spell(mix([['copper', inCopper(mixOf(t)) - inCopper(mixOf(shareOf(t, n))) * n]])) : t.n % n ? `${num(t.n % n)} ${t.coin}` : ''; if (t.coin === 'mix' || left) done[i].note = [t.coin === 'mix' ? `${cap(saidAs(t))} is ${spell(mixOf(t))}.` : '', left ? `${cap(left)} left over.` : ''].filter(Boolean).join(' '); });
      return done;
    }
    if ((m = c.match(R.sell))) {
      const t = thing(m[2], ctx), price = cash(m[4], ctx), w = who(m[1], who0 || party);
      if (!t || !t.item || !price || !w || w.out) return null;
      if (w.why) return w;
      const f = w.players ? find(t, w.players[0], true) : find(t, '', true), g = f.hit || f.why ? f : find(t, null, true);
      if (g.why) return g;
      if (!g.hit) return fail(`There’s no ${t.item} written down to sell. Add it first, or say “We got ${saidAs(price)}”.`);
      const holder = holderOf(g.hit);
      r = join([drop(g.hit, t.qty, 'Sold'), coin(w.players ? w : holder && !w.party ? { players: [holder] } : party, price, 1)]);
      return r && r.why ? r : r && [r.ops];
    }
    if (R.sellBare.test(c)) { const t = thing(c.match(R.sellBare)[2], ctx); return t && t.item && find(t, null, true).hit ? fail(`Say what it sold for, like “We sold the ${t.item} for 100 gold”.`) : null; }
    if ((m = c.match(R.buy))) {
      const list = things(m[2], ctx), price = cash(m[4], ctx), w = who(m[1], who0 || party);
      if (!list || !price || !w || w.out) return null;
      if (w.why) return w;
      const pay = coin(w, price, -1);
      const got = list.map(t => (t.coin ? coin(w, t, 1) : make(t, w.players ? w.players[0] : '', false, ctx) || { ops: [] }));
      r = join([pay, ...got]);
      return r && r.why ? r : r && [r.ops];
    }
    if ((m = c.match(R.give))) {
      const f = m[3].match(/^(.+) (?:from|out of) (.+)$/i), src = f && whereIs(f[2], ctx);
      const list = things(src ? f[1] : m[3], ctx), to = whoIs(m[2], ctx), by = who(m[1], null);
      if (list && to && (r = hand(list, src || by, to, ctx, !to.party && !(by && by.out)))) return r;
    }
    if ((m = c.match(R.giveTo))) {
      const list = things(m[2], ctx), to = whereIs(m[3], ctx) || whoIs(m[3].replace(TAIL, ''), ctx), by = who(m[1], null);
      if (list && to && (r = hand(list, by, to, ctx, !to.party && !(by && by.out)))) return r;
    }
    if ((m = c.match(R.from))) {
      const src = whereIs(m[3], ctx), list = src && things(m[2], ctx), by = who(m[1], null);
      if (list && !src.why && list.every(t => t.coin)) {
        if (by && by.why) return by;
        return each(list, t => join([coin(src, t, -1), by && by.players && !/^(?:.*?)\b(?:use|uses|used|spend|spends|spent)\b/i.test(c) ? coin(by, t, 1) : { ops: [] }]));
      }
      if (list && by && by.players && list.every(t => t.item)) return hand(list, src, by, ctx);
      if (src && src.why) return src;
    }
    if ((m = c.match(R.add))) {
      const to = whereIs(m[3], ctx), list = to && things(m[2], ctx), by = who(m[1], null);
      if (list) {
        // "Put 100 gold in the ship": Wren's own when Wren did it, the party's found money when we did.
        if ((r = hand(list, by && by.players ? by : null, to, ctx))) return r;
      }
    }
    if ((m = c.match(R.addBare))) { const list = things(m[1], ctx); if (list) return each(list, t => (t.coin ? coin(party, t, 1) : make(t, '', false, ctx))); }
    if ((m = c.match(R.lessBare))) { const list = things(m[1], ctx); if (list && list.every(t => t.coin)) return each(list, t => coin(party, t, -1)); }
    if ((m = c.match(R.cost))) { const t = thing(m[3], ctx), w = whoIs(m[2], ctx); if (t && t.coin && w) return w.why ? w : each([t], x => coin(w, x, -1)); }
    if ((m = c.match(R.gain)) && (m[1] || PAST.test(m[2]))) {
      const list = things(m[3], ctx), w = who(m[1], who0 || party);
      if (list && w && w.why) return w;
      if (list && w && !w.out) {
        // "Wren takes the compass" is the one in the loot; "Wren found a ring" is new.
        if (w.players && TAKING.test(m[2]) && list.every(t => t.item)) return hand(list, null, w, ctx, false);
        return hand(list, out, w, ctx, false);
      }
    }
    if ((m = c.match(R.lose)) && (m[1] || PAST.test(m[2]))) {
      const list = things(m[3], ctx), w = who(m[1], who0 || party);
      if (list && w && w.why) return w;
      if (list && w && !w.out) return each(list, t => {
        if (t.coin) return coin(w, t, -1);
        if (/^(?:spen|pa[iy]|donat)/i.test(m[2])) return null;
        const f = find(t, w.players ? w.players[0] : '', true), g = f.hit || f.why || w.players ? f : find(t, null, true);
        return g.why ? g : g.hit ? drop(g.hit, t.qty, /^(?:los|break|broke)/i.test(m[2]) ? (/^los/i.test(m[2]) ? 'Lost' : 'Broken') : 'Used') : null;
      });
    }
    return null;
  }
  // v48.22: "Give Wren 50 gold" doesn't say whose gold it is, so its card can take it from the shared
  // money. Words that do say (found, won, from Mira) leave the switch off the card altogether.
  const THEIRS = /⟦x|\b(?:from|by|f(?:ou|i)nds?|earn(?:s|ed)?|w[io]ns?|loot(?:s|ed)?|ma[dk]es?|steals?|stole|collect(?:s|ed)?|recover(?:s|ed)?|picks?(?:ed)? up|pocketed)\b/i;
  function told(s, ctx, who0) {
    const got = clause(s, ctx, who0);
    if (Array.isArray(got) && THEIRS.test(s)) got.forEach(ops => { ops.theirs = true; });
    return got;
  }
  // { n: whole gold it comes to, odd: what that is when it isn't whole, many } or null.
  function fundOf(ops) {
    if (ops.theirs || !ops.length || purse(party, 'gold').why || !ops.every(op => op.k === 'coin' && op.purse.player && op.delta > 0)) return null;
    const m = mix(ops.map(op => [op.purse.unit, op.delta])), cp = inCopper(m);
    return { n: Math.floor(cp / 100), odd: cp % 100 ? spell(mix([['copper', cp]])) : '', many: ops.length > 1 && new Set(ops.map(op => op.purse.player)).size > 1 };
  }
  // "We found 200 gold and spent 50 on ale": clauses, when the whole isn't one.
  function sentence(s, ctx, who0, depth = 0) {
    const got = told(s, ctx, who0);
    if (got || depth > 4) return got;
    const re2 = /,? (?:and|then|but) |, /gi;
    for (let m; (m = re2.exec(s));) {
      const left = told(s.slice(0, m.index), ctx, who0);
      if (!left) continue;
      const by = s.match(new RegExp(`^${WHO}(?= )`, 'iu'));
      const right = sentence(s.slice(m.index + m[0].length), ctx, by ? whoIs(by[0], ctx) || who0 : who0, depth + 1);
      if (!right) continue;
      return left.why ? left : right.why ? right : [...left, ...right];
    }
    return null;
  }

  // "How much is 30 platinum in gold?", "convert 350 copper to gold": answered here, exactly.
  const CONVERT = /^(?:please )?(?:(?:what(?:['’]?s| is| are)|how much(?: gold| money)?(?: is| are|['’]s)|convert|change|turn|work out|exchange) )(.+?)(?: worth)?(?: (?:in|into|to|as))?(?: (?:gold|gp|gold pieces))?[?.!\s]*$/i;
  function convert(q) {
    const m = digits(str(q).trim().replace(/[’]/g, "'")).match(CONVERT), t = m && cash(m[1], { names: [], out: {}, typed: {}, named: new Set(), each: false });
    if (!t || t.said.every(([u]) => u === 'gold')) return null;
    const cp = inCopper(mixOf(t)), g = { gold: Math.floor(cp / 100), silver: Math.floor(cp % 100 / 10), copper: cp % 10 };
    return `${cap(saidAs(t))} is ${spell(g)}.`;
  }
  // v50.1.3: "How much is all our plunder worth" is a sum the app has already done, and the model gave only the city's
  // price. Read whatever the order, as long as every word is one of these: any other could be asking something else.
  const SALE = new Set("how much many what whats is are does do would will could can we us i it our ours the that this all have got get for of in at a an each one per sell sells selling worth value price cost gold gp money ship ships party crew right now currently today total altogether village town city".split(' '));
  function sale(q) {
    const s = digits(str(q).toLowerCase().replace(/[‘’']/g, '')), words = s.match(/[\p{L}\d.,]*[\p{L}\d]/gu) || [];
    if (!/\bplunder\b/.test(s) || !/\b(?:worth|sells?|selling|value|price|cost|get)\b/.test(s) || !/\b(?:how|whats?)\b|^(?:the )?(?:value|price|worth)\b/.test(s) || /\bhow (?:much|many) plunder\b/.test(s)) return null;
    const m = s.match(/\b(\d[\d,]*) (?:of )?(?:(?:our|the) )?plunder\b/), nums = words.filter(w => /\d/.test(w));
    if (nums.length !== (m ? 1 : 0) || !words.every(w => w === 'plunder' || /\d/.test(w) || SALE.has(w)) || !shipOn() || !Components.plunderRates) return null;
    const rates = Components.plunderRates(), said = rates.filter(r => words.includes(r.name.toLowerCase())), at = said.length ? said : rates;
    const sells = n => { const l = at.map((r, i) => `${num(n * (r.each - r.cut))}${i ? '' : ' gold'} in a ${r.name.toLowerCase()}`); return l.length > 1 ? `${l.slice(0, -1).join(', ')} or ${l[l.length - 1]}` : l[0]; };
    const n = m ? Number(m[1].replace(/,/g, '')) : 0, have = Utils.n(Utils.getResource('plunder')?.qty), cut = 'after the crew’s cut';
    if (m && !n) return null;
    if (n) return `${num(n)} plunder would sell for ${sells(n)}, ${cut}.`;
    const one = `1 plunder sells for ${sells(1)}, ${cut}.`;
    if (/\b(?:a|an|each|one|per)\b(?: (?:of )?(?:our |the )?plunder)?/.test(s.replace(/\bin an? /g, 'in '))) return one;
    if (have <= 0) return `There’s no plunder to sell. ${one}`;
    return `${have === 1 ? 'Our 1 plunder' : `All ${num(have)} plunder`} would sell for ${sells(have)}, ${cut}.`;
  }

  function read(q, marks = []) {
    const same = convert(q) || sale(q);
    if (same) return { changes: [], why: same, whole: true };
    if (typeof AskWords === 'undefined' || !AskWords.asksChange(q)) return null;
    const ctx = { names: [], out: {}, typed: {}, named: new Set(), each: false };
    const shipName = flat(state.ship && state.ship.name);
    let text = '', at = 0;
    marks.slice().sort((a, b) => a.start - b.start).forEach((k, i) => {
      if (k.start < at) return;
      const typed = q.slice(k.start, k.end), own = (typed.match(/['’]s?$/) || [''])[0] ? "'s" : '';
      let put = '';
      if (k.ref.type === 'player') { const r = App.rosterEntries().find(x => String(x.id) === String(k.ref.id)); if (r && r.role !== 'dm') { ctx.names.push(r.name); ctx.typed[ctx.names.length - 1] = typed.replace(/['’]s?$/, ''); put = `⟦${ctx.names.length - 1}⟧`; } }
      else if (k.ref.type === 'npc' || k.ref.type === 'org' || k.ref.type === 'pc') { ctx.out[`x${i}`] = k.ref.name; ctx.typed[`x${i}`] = typed.replace(/['’]s?$/, ''); put = `⟦x${i}⟧`; }
      if (!['loot', 'playerItem'].includes(k.ref.type)) { ctx.named.add(flat(k.ref.name)); ctx.named.add(flat(typed).replace(/^(?:the|an?) /, '')); }
      text += q.slice(at, k.start) + (put ? put + own : typed);
      at = k.end;
    });
    text = (text + q.slice(at)).replace(/[‘’]/g, '’').replace(/\s+/g, ' ');
    // The words for one of us that weren't boxed: the ship by its own name.
    if (shipName) text = text.replace(new RegExp(`\\b(?:the )?${shipName.replace(/^the /, '').split(' ').join('[^\\p{L}\\p{N}]+')}\\b`, 'iu'), '⟦s⟧');
    text = digits(text.replace(/’/g, "'")).replace(/⟦(\d+)⟧(?:, ⟦(\d+)⟧)*,? and ⟦(\d+)⟧/g, m => `⟦${m.match(/\d+/g).join(',')}⟧`);
    const changes = [], why = [];
    let whole = true;
    text.split(/[.;!?\n]+(?:\s+|$)/).map(s => s.trim()).filter(s => /[\p{L}\d⟦]/u.test(s)).forEach(s => {
      const got = sentence(s, ctx, null);
      if (!got) { whole = false; return; }
      if (got.why) { why.push(got.why); return; }
      got.forEach(ops => { if (ops.length) changes.push({ mode: 'treasure', type: 'treasure', id: '', field: 'treasure', ops, note: ops.note || '', fund: fundOf(ops) }); });
    });
    if (!changes.length && !why.length) return null;
    changes.forEach(c => { c.after = say(c); c.before = ''; });
    return { changes, why: [...new Set(why)].join(' '), whole };
  }

  // --- what it does, in words and as a card -----------------------------------------------
  const partBy = op => parts().find(p => String(p.id) === op.id);
  function view(op) {
    if (op.k === 'coin') {
      const now = purseHas(op.purse), to = op.set != null ? op.set : now + op.delta;
      return { what: purseLabel(op.purse), old: recorded(op.purse) ? num(now) : 'not set', now: num(to), hint: op.set != null ? '' : `${op.delta > 0 ? '+' : '−'}${num(Math.abs(op.delta))}` };
    }
    if (op.k === 'hp') { const p = partBy(op); return p ? { what: p.name, old: num(Utils.n(p.hp)), now: num(op.set != null ? op.set : Utils.n(p.hp) + op.delta), hint: op.delta < 0 ? `−${num(-op.delta)}` : `${num(Utils.n(p.maxHp))} at most` } : null; }
    if (op.k === 'new') return { what: `New item: ${op.item.name}`, facts: [['Goes to', holderLabel(op.to)], ...(op.qty > 1 ? [['Quantity', num(op.qty)]] : []), ['Type', op.item.type], ['Magic tier', More.rarityMeta(op.item.rarity).label], ...(op.item.price ? [['Price', `${num(op.item.price)} gp${op.qty > 1 ? ' each' : ''}`]] : [])] };
    const r = get(op);
    if (!r) return null;
    const has = qtyOf(r), many = op.qty > 1 ? `${num(op.qty)} × ` : '';
    if (op.k === 'move') return { what: r.name, old: holderLabel(holderOf({ type: op.type, r })), now: holderLabel(op.to), keep: true, hint: has > 1 ? `${num(op.qty)} of ${num(has)}` : '' };
    return { what: `${many}${r.name}`, old: num(has), now: has > op.qty ? num(has - op.qty) : 'none left', hint: op.how };
  }
  function say(c) {
    return c.ops.map(op => {
      const v = view(op);
      if (!v) return '';
      return op.k === 'new' ? `${op.qty > 1 ? `${num(op.qty)} × ` : ''}${op.item.name} added to ${op.to ? `${App.displayName(op.to)}’s items` : holderLabel('').toLowerCase()}`
        : op.k === 'drop' ? `${v.what} ${op.how.charAt(0).toLowerCase()}${op.how.slice(1)}` : `${op.k === 'move' && op.qty > 1 ? `${num(op.qty)} × ` : ''}${v.what} ${v.old} → ${v.now}`;
    }).filter(Boolean).join('; ');
  }
  // The switch (v48.22). On, the change is the one "from the ship" makes: the same op, put first.
  const picked = c => c.ops.find(op => op.fund);
  const lacking = c => { const op = picked(c); return !!op && purseHas(op.purse) < -op.delta; };
  function fundRow(c) {
    const f = c.fund, has = purseHas(party), on = !!picked(c), low = has < f.n;
    if (has <= 0 && !on) return null;   // an empty pot isn't worth a line
    const sub = f.odd ? `It’s kept in whole gold, and this is ${f.odd}.`
      : low ? (f.many ? `This is ${num(f.n)} gold in all, and it only has ${num(has)}.` : has > 0 ? `It only has ${num(has)} gold.` : 'It has none left.')
      : f.many ? `${num(f.n)} gold in all. Leaves ${num(has - f.n)}.` : `Leaves ${num(has - f.n)} gold.`;
    const off = !on && (low || !!f.odd), pot = `the ${partyLabel() === 'Ship gold' ? 'ship' : 'party'}’s gold`;
    return { on, off, label: off ? `This can’t come from ${pot}` : `Take it from ${pot}`, sub };
  }
  function pick(c) {
    if (!c.fund || c.done) return null;
    if (picked(c)) c.ops = c.ops.filter(op => !op.fund);
    else if (fundRow(c) && !fundRow(c).off) c.ops = [{ k: 'coin', purse: party, delta: -c.fund.n, fund: true }, ...c.ops];
    c.after = say(c);
    return fundRow(c);
  }
  // The card's body is kept as it was when the change is made, so it still says what it did.
  // While it waits, the switch says what happens to the shared gold; once made, the card does.
  function card(c, waiting) {
    if (c.done && c.html) return c.html;
    c.html = c.ops.filter(op => !(waiting && op.fund)).map(op => {
      const v = view(op);
      if (!v) return '';
      return `<div class="ak-treasure"><b class="ak-change-what">${esc(v.what)}</b>${v.facts
        ? `<dl class="ak-new-fields">${v.facts.map(([k, x]) => `<dt>${esc(k)}</dt><dd>${esc(x)}</dd>`).join('')}</dl>`
        : `<div class="ak-swap"><span class="ak-old">${esc(v.old)}</span><span class="ak-arrow" aria-label="becomes">→</span><span class="ak-new">${esc(v.now)}</span>${v.hint ? `<span class="ak-by">${esc(v.hint)}</span>` : ''}</div>`}</div>`;
    }).join('') + (c.note ? `<p class="ak-hint">${esc(c.note)}</p>` : '');
    return c.html;
  }

  // --- making it ------------------------------------------------------------------------
  const PICS = ['imageUrl', 'imagePath', 'imageUploadedFrom', 'itemImageHash'];
  const alike = (a, b) => key(a.name) === key(b.name) && (a.rarity || 'mundane') === (b.rarity || 'mundane') && (a.type || 'Other') === (b.type || 'Other') && Utils.n(a.price) === Utils.n(b.price)
    && More.isConsumable(a) === More.isConsumable(b) && More.requiresAttunement(a) === More.requiresAttunement(b) && ItemPictures.same(a, b);
  // Rows that look the same join up, as they do from the forms. Never into a secret one.
  async function place(rec, to, qty, from) {
    const list = to ? 'playerItems' : 'loot';
    state[list] = state[list] || [];
    const stamp = { updatedAt: new Date().toISOString(), updatedBy: state.settings.playerName || '' };
    const row = { ...rec, id: Utils.uid(to ? 'pitem' : 'loot'), qty, ...stamp };
    if (to) row.owner = to; else delete row.owner;
    if (from && PICS.some(k => from.r[k])) await ItemPictures.copy(from.r, listOf(from.type), row, list);
    const twin = state[list].find(x => x.secret !== true && row.secret !== true && (!to || ownerName(x.owner) === to) && alike(x, row));
    if (twin) { Object.assign(twin, stamp, { qty: qtyOf(twin) + qty }); return String(twin.id); }
    state[list].push(row);
    return String(row.id);
  }
  function less(op, r) {
    if (qtyOf(r) > op.qty) { r.qty = qtyOf(r) - op.qty; r.updatedAt = new Date().toISOString(); r.updatedBy = state.settings.playerName || ''; }
    else state[listOf(op.type)] = state[listOf(op.type)].filter(x => x !== r);
  }
  // v48.19: the coins somebody has to put in, or take off, on their own sheet (143), and where from.
  function handed(ops) {
    const coins = ops.filter(op => op.k === 'coin' && op.delta);
    return coins.filter(op => op.purse.player).map(op => {
      const other = coins.find(x => Math.sign(x.delta) !== Math.sign(op.delta) && !x.purse.store), sold = ops.find(x => x.k === 'drop' && x.how === 'Sold'), got = ops.find(x => x.k === 'new');
      const from = other ? `${op.delta > 0 ? 'from' : 'to'} ${other.purse.party ? (partyLabel() === 'Ship gold' ? 'the ship' : 'the party’s gold') : App.displayName(other.purse.player)}`
        : sold && op.delta > 0 ? `for ${str(get(sold)?.name)}` : got && op.delta < 0 ? `for ${got.item.name}` : '';
      return { player: op.purse.player, unit: op.purse.unit, n: op.delta, from };
    });
  }
  async function apply(c, request = '') {
    // Somebody may have spent it, or taken it, since the card was drawn.
    const ok = c.ops.every(op => op.k === 'new' ? !op.to || everyone().includes(op.to)
      : op.k === 'hp' ? (p => !!p && (op.set != null ? op.set <= Utils.n(p.maxHp) : op.delta < 0 ? Utils.n(p.hp) >= -op.delta : hurt(p) >= op.delta))(partBy(op))
      : op.k === 'coin' ? op.set != null || op.delta > 0 || purseHas(op.purse) >= -op.delta
      : (r => r && r.secret !== true && qtyOf(r) >= op.qty)(get(op)));
    if (!ok) return false;
    c.html = ''; card(c);
    const label = say(c);
    c.made = [];
    if (typeof Beyond !== 'undefined') Beyond.note(handed(c.ops));
    for (const op of c.ops) {
      if (op.k === 'coin') purseSet(op.purse, op.set != null ? op.set : purseHas(op.purse) + op.delta);
      else if (op.k === 'hp') { const p = partBy(op); p.hp = op.set != null ? op.set : Math.max(0, Math.min(Utils.n(p.maxHp), Utils.n(p.hp) + op.delta)); }
      else if (op.k === 'new') c.made.push({ type: op.to ? 'playerItem' : 'loot', name: op.item.name, id: await place({ name: op.item.name, type: op.item.type, rarity: op.item.rarity, price: op.item.price, note: '' }, op.to, op.qty) });
      else {
        const r = get(op);
        if (op.k === 'move') { const { id, owner, ...rest } = r; await place(rest, op.to, op.qty, { type: op.type, r }); }
        less(op, r);
      }
    }
    c.done = true;
    const who = str(state.settings.playerName).trim().split(/\s+/)[0] || 'Someone';
    await Actions.commit(`${who} changed from the Ask box: ${label}`, { request: str(request).slice(0, 600) });
    return true;
  }

  // --- questions about it (133) -----------------------------------------------------------
  const MONEY = /\b(?:gold|gp|silver|platinum|electrum|copper|coins?|money|rich|wealth|afford|purse|treasury|funds|broke)\b/i;
  const STORES = /\b(?:plunder|supplies|lumber|stores)\b/i;
  // "Who sails on the Patient Gull?" isn't about the sails.
  const SHIP = /\b(?:hull|helm|rudder|(?:the|our|ship's) (?:sails?|rigging|masts?|weapons)|hp|hit points?|repairs?|repaired|repairing|damage[ds]?)\b/i;
  const LOOT = /\b(?:loot|treasure|hold|unclaimed)\b/i;
  function facts(q) {
    const f = {};
    if (/\b(?:platinum|electrum|silver|copper|convert|exchange|[pesc]p)\b/i.test(q)) f['Coins'] = '1 platinum is 10 gold; 2 electrum, 10 silver or 100 copper are 1 gold';
    if (MONEY.test(q) && treasury()) {
      f[partyLabel()] = `${num(treasury().get())} gold`;
      const list = everyone().filter(coinsOf).map(n => { const c = coinsOf(n); return `${App.displayName(n)} ${num(Utils.n(c.gold))} gold${Utils.n(c.silver) ? `, ${num(Utils.n(c.silver))} silver` : ''}`; });
      f['Players’ own coins'] = list.join('; ') || 'none written down';
      // The model added 1,910, 40, 30 and 10 up to 1,950 (v48.19).
      if (list.length) f['All of it together'] = `${num(everyone().reduce((t, n) => t + Utils.n(coinsOf(n)?.gold), Utils.n(treasury().get())))} gold`;
    }
    if ((STORES.test(q) || (MONEY.test(q) && /\bplunder\b/i.test(q))) && shipOn()) STORE.forEach(id => { const r = Utils.getResource(id); if (r) f[cap(id)] = Utils.n(r.qty) < 0 ? `none, and ${num(-Utils.n(r.qty))} owed` : num(Utils.n(r.qty)); });
    if (/\bplunder\b/i.test(q) && /\b(?:worth|sells?|selling|sold|value|price|cost|gold|gp)\b/i.test(q) && shipOn() && Components.plunderRates) {
      const rate = n => Components.plunderRates().map(s => `${num(n * (s.each - s.cut))} gold in a ${s.name.toLowerCase()}`).join(', '), have = Utils.n(Utils.getResource('plunder')?.qty);
      f['1 plunder sells for'] = `${rate(1)}, after the crew’s cut`;
      if (have > 1) f[`All ${num(have)} plunder would sell for`] = rate(have);
    }
    if (SHIP.test(q) && shipOn() && parts().length) f['Our ship’s hit points'] = parts().map(p => `${p.name} ${num(Utils.n(p.hp))} of ${num(Utils.n(p.maxHp))}`).join('; ');
    if (LOOT.test(q)) {
      const list = (state.loot || []).filter(r => r.secret !== true);
      f[holderLabel('')] = `${list.slice(0, 40).map(r => `${qtyOf(r) > 1 ? `${num(qtyOf(r))} × ` : ''}${AskContext.scrub(r.name)}`).join('; ') || 'nothing'}${list.length > 40 ? `; and ${list.length - 40} more` : ''}`;
    }
    return f;
  }
  function hint(q) {
    if (SHIP.test(q) && shipOn() && parts().length) return 'The Ask box couldn’t turn that into a change. For the ship, say it like “The hull took 20 damage” or “We used 20 lumber on the hull”.';
    if (!MONEY.test(q) && !STORES.test(q) && !LOOT.test(q) && !kindOf(str(q))) return '';
    const p = App.displayName(everyone()[0] || '').split(' ')[0];
    return `The Ask box couldn’t turn that into a change. For money and items, say it like “We found 200 gold”${p ? `, “Give ${p} 50 gold” or “Give ${p} a potion of healing”` : ' or “We found a potion of healing”'}.`;
  }
  return { read, card, say, apply, facts, hint, fundRow, pick, lacking, _digits: digits, _kind: kindOf, _single: single };
})();
