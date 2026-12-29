/* web-v48.19: money handed to a player waits at the top of their treasure until it is in D&D Beyond.

   Alex: "it looks like we can give money to the players, can you make this a temp item at the top
   of each players treasure list that has a different colour, it prompts them to add this to their
   D&D Beyond and once added to click remove to remove it from the app".

   state.beyond: { id, to (roster id), unit gold | silver, n (minus: take it off), from, at, by }.
   142 writes one for each coin that goes to or from somebody, in the same commit as the coins, so
   one Undo takes both back. "Wren has 50 gold" writes none: that number came from the sheet.
   One row a person however many there are, added up; more than one person gets a heading (v48.20). Removing it leaves the coin count alone.
   Shown on Treasure (the person whose items are open, else your own; the DM sees everyone's) and,
   for your own, on Codex › All. */
const Beyond = (() => {
  'use strict';
  const esc = v => Utils.esc(String(v ?? ''));
  const num = n => Number(n).toLocaleString('en-GB');
  const UNITS = ['gold', 'silver'];
  const all = () => (Array.isArray(state.beyond) ? state.beyond : []);
  const people = () => (App.rosterEntries ? App.rosterEntries() : []).filter(r => r && r.role !== 'dm');
  const mine = () => { const r = App.currentRosterEntry && App.currentRosterEntry(); return r && r.role !== 'dm' ? r : null; };
  const runs = () => !!(App.isDM() || (typeof devMode !== 'undefined' && devMode));
  const forWhom = id => all().filter(x => x && String(x.to) === String(id) && UNITS.includes(x.unit) && Utils.n(x.n));
  const sum = (list, unit) => list.filter(x => x.unit === unit).reduce((t, x) => t + Utils.n(x.n), 0);

  // `coins`: [{ player (name), unit, n, from }]. Called before the commit that moves them.
  function note(coins) {
    if (!Array.isArray(state.beyond)) state.beyond = [];
    const at = new Date().toISOString(), by = state.settings.playerName || '';
    coins.forEach(c => {
      const r = people().find(x => x.name === c.player);
      if (!r || !c.n) return;
      state.beyond.push({ id: Utils.uid('beyond'), to: String(r.id), unit: c.unit, n: c.n, from: c.from || '', at, by });
      // Given and given back: nothing to type in.
      const rest = forWhom(r.id).filter(x => x.unit === c.unit);
      if (!sum(rest, c.unit)) state.beyond = state.beyond.filter(x => !rest.includes(x));
    });
  }

  const amounts = (list, sign) => UNITS.map(u => [sum(list, u) * sign, u]).filter(([n]) => n > 0).map(([n, u]) => `${num(n)} ${u}`).join(' and ');
  const cap = t => t.charAt(0).toUpperCase() + t.slice(1);
  function words(list) {
    const add = amounts(list, 1), off = amounts(list, -1);
    return add && off ? `add ${add} and take ${off} off in D&D Beyond` : add ? `add ${add} to D&D Beyond` : off ? `take ${off} off in D&D Beyond` : '';
  }
  // "From the ship" for one; "50 from the ship, 20 to Sorrel" for more, the last two of them.
  function whence(list) {
    if (list.length === 1) return cap(list[0].from || '');
    return cap(list.filter(x => x.from).slice(-2).map(x => `${num(Math.abs(Utils.n(x.n)))}${x.unit === 'silver' ? ' silver' : ''} ${x.from}`).join(', '));
  }
  function row(r, headed) {
    const list = forWhom(r.id);
    const full = words(list), what = headed ? full.replace(/ (to|in) D&D Beyond$/, '') : full;
    if (!what) return '';
    const own = mine() && String(mine().id) === String(r.id), name = App.displayName(r.name);
    const title = own ? cap(what) : `${name}: ${what}`;
    const from = whence(list), then = !headed && (own || runs()) ? 'Remove this once it’s in.' : '';
    return `<div class="bd-row" data-beyond-for="${esc(r.id)}"><span class="bd-disc" aria-hidden="true">${Components.icon('coins', { size: 20 })}</span>
      <span class="bd-text"><b>${esc(title)}</b>${from || then ? `<small>${esc([from && `${from}.`, then].filter(Boolean).join(' '))}</small>` : ''}</span>
      ${own || runs() ? `<button type="button" class="bd-remove" data-ids="${esc(list.map(x => x.id).join(' '))}" aria-label="${esc(`Remove: ${name}, ${full}`)}" onclick="Beyond.remove('${esc(r.id)}', this.dataset.ids)">Remove</button>` : ''}</div>`;
  }
  // Two or more people (the DM's view): a heading says it once, and each row is a name and an amount.
  function rows(list) {
    const waiting = list.filter(r => words(forWhom(r.id)));
    if (!waiting.length) return '';
    const headed = waiting.length > 1;
    return `${headed ? '<div class="section-title bd-head"><h2>For D&amp;D Beyond</h2><span class="hint">remove each once it’s in</span></div>' : ''}<div class="bd-list">${waiting.map(r => row(r, headed)).join('')}</div>`;
  }

  // Only what the row was showing: money that arrived since stays.
  async function remove(id, ids) {
    const r = people().find(x => String(x.id) === String(id)), gone = new Set(String(ids).split(' '));
    const list = forWhom(id).filter(x => gone.has(String(x.id)));
    if (!r || !list.length) return Render.all();
    const what = words(list);
    state.beyond = all().filter(x => !list.includes(x));
    await Actions.commit(`${App.displayName(r.name)}’s D&D Beyond is up to date`, { done: what });
  }

  const matrix = Components.codexInventoryMatrix;
  Components.codexInventoryMatrix = function(...args) {
    const owner = CodexFacets.value('treasure', 'owner');
    const who = owner ? people().filter(r => r.name === owner || String(r.id) === owner) : runs() ? people() : [mine()].filter(Boolean);
    return matrix.apply(this, args) + rows(who);
  };
  const home = Components.codexHome;
  if (home) Components.codexHome = function(...args) { return rows([mine()].filter(Boolean)) + home.apply(this, args); };

  return { note, remove, rows, forWhom };
})();
