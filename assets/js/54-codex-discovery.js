/* MiniSearch owns tokenization, fuzzy/prefix matching and relevance scoring.
   Only current-profile visible documents enter this in-memory index. */
const CodexSearch = (() => {
  let index = null;
  let fingerprint = '';
  const key = row => `${row.type}:${row.id}`;
  const normalize = text => Utils.codexMentionKey(String(text || '')).replace(/\s+/g,' ').trim();
  function clear() { index = null; fingerprint = ''; }
  function search(records, query, type='all') {
    // Resolve callers' references against fresh, authorized canonical records.
    // Never trust an old caller's notes, permissions or cached DM result rows.
    const visible = Utils.codexOverviewRecords().filter(row => Utils.canViewSecret(row.record));
    // v48.6: who they're tied to, the tags and the line, so words tidied out of a note still find them.
    const tied = new Map();
    if (typeof Ties !== 'undefined') Ties.list().forEach(t => ['a','b'].forEach(side => { const k = Ties.parts.keyOf(t[side]), o = t[side === 'a' ? 'b' : 'a']; tied.set(k, `${tied.get(k) || ''} ${Ties.nameOf(o)} ${['a','b'].flatMap(s => Ties.words(t,s).map(w => w.word)).join(' ')} ${t.line || ''}`); }));
    const documents = visible.map(row => ({id:key(row),name:row.name,aliases:(row.aliases||[]).join(' '),meta:row.meta,notes:row.notes,ties:tied.get(key(row))||''}));
    const next = JSON.stringify([App.isDM(),App.currentRosterEntry()?.id||'guest',documents]);
    if (!index || next !== fingerprint) {
      clear();
      index = new MiniSearch({fields:['name','aliases','meta','notes','ties'],processTerm:normalize,searchOptions:{combineWith:'AND',prefix:term=>term.length>=2,fuzzy:term=>term.length>=5?0.2:false,maxFuzzy:1,boost:{name:6,aliases:4,meta:2,notes:1,ties:0.5}}});
      index.addAll(documents);
      fingerprint = next;
    }
    const scope = new Set(records.filter(row=>type==='all'||row.type===type).map(key));
    const rows = new Map(visible.map(row=>[key(row),row]));
    if (!normalize(query)) return visible.filter(row=>scope.has(key(row)));
    return index.search(query).filter(hit=>scope.has(hit.id)).map(hit=>{
      const row=rows.get(hit.id);
      const fields=new Set(Object.values(hit.match).flat());
      const match=fields.has('name')?'Matched name':fields.has('aliases')?'Matched alias':fields.has('meta')?'Matched details':fields.has('notes')?'Matched notes':'Matched ties';
      return {...row,score:hit.score,match};
    });
  }
  return {search,clear};
})();
Utils.codexSearchRecords = CodexSearch.search;
const invalidateCodexSearch = Utils.invalidateDerivedCaches.bind(Utils);
Utils.invalidateDerivedCaches = function(...args) { CodexSearch.clear(); return invalidateCodexSearch(...args); };

Utils.codexSearchResultRow = row => `<div class="codex-search-hit">${Components.codexOverviewRow(row)}<p class="codex-match-context">${Utils.esc(row.match)}</p></div>`;

const CodexRecent = {
  key() { return Campaign.localKey(`shacklesRecentViewsV1:${encodeURIComponent(App.currentRosterEntry()?.id || state.settings.playerName || 'guest')}`); },
  read() { try { const rows=JSON.parse(sessionStorage.getItem(this.key())||'[]'); return Array.isArray(rows)?rows:[]; } catch(_){return [];} },
  remember(type,id) {
    if (!Utils.codexOverviewRecords().some(row=>row.type===type&&row.id===String(id))) return;
    const rows=[{type,id:String(id)},...this.read().filter(row=>row.type!==type||row.id!==String(id))].slice(0,12);
    try {sessionStorage.setItem(this.key(),JSON.stringify(rows));}catch(_){/* optional session history */}
  }
};
Components.codexRecentViews = function() {
  const records=Utils.codexOverviewRecords();
  const rows=CodexRecent.read().map(ref=>records.find(row=>row.type===ref.type&&row.id===ref.id)).filter(Boolean).slice(0,6);
  // v42.65 (All.html): a convenience, not a section — one row of chips.
  return rows.length ? `<section class="codex-recent-views"><div class="section-title"><h2>Jump back in</h2><span class="hint">this session</span></div><div class="codex-jump-strip">${rows.map(row=>`<button type="button" class="codex-jump-chip" data-ref-type="${Utils.esc(row.type)}" data-ref-id="${Utils.esc(row.id)}" onclick="App.openCodexReference(this.dataset.refType,this.dataset.refId)"><span class="codex-jump-kind">${Utils.esc(row.kind)}</span>${Utils.esc(row.name)}</button>`).join('')}</div></section>` : '';
};
for(const [method,type] of [['openNpc','npc'],['openQuest','quest'],['openShip','ship'],['openPc','pc'],['openTimeEvent','event'],['openHandout','handout'],['openOrg','org']]) {
  if(typeof App[method]!=='function')continue;
  const inner=App[method].bind(App);
  App[method]=function(id,...args){const out=inner(id,...args);CodexRecent.remember(type,id);return out;};
}
const codexReferenceInner=App.openCodexReference.bind(App);
App.openCodexReference=function(type,id,...args){const out=codexReferenceInner(type,id,...args);CodexRecent.remember(type,id);return out;};
