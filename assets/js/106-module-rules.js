/* web-v45.3: module rules (design/structure step 6; PLAN D6, D7, D8, D19, D21, D33).

   Every rule here hides things; none deletes data. Turning a module, part or
   category back on brings everything back as it was.

   - Parts follow their module: Fleet and Captain's Favour need Ship, and
     Crafting needs Calendar (25's `requires`, which also greys the toggle in
     Settings and names what it waits for).
   - Codex categories: the DM switches each one in Campaign app settings ›
     Codex categories (state.campaign.codexCategories, read by 104's
     App.categoryOn). Ships also needs Ship; Events also needs Calendar;
     People, Quests and Places can't be hidden. A hidden category leaves the
     type rail, the All page and its counts, the filter sheet and Codex
     search, because they all read Utils.codexOverviewRecords. A record that
     is linked from somewhere else still opens from the link.
   - Party gold (D6) has existed since v41.7: with Ship off, Treasure shows
     one "Party gold" card and no plunder (90); App.treasury() pays into it.
   - The council (D7) lives in Codex › Organisations: a row at the top of
     the list opens the council board. Membership stays on the NPC
     (npc.council, 37), so no data moves. The separate Council button goes
     with the old bottom bar in step 4. */
(()=>{
 const need=(id,deps)=>{const d=App.featureDef?.(id);if(d)d.requires=Array.from(new Set([...(d.requires||[]),...deps]));};
 need('fleet',['ship']);need('favour',['ship']);need('crafting',['calendar']);

 // Record type → Codex category.
 const CAT={pc:'player',loot:'treasure',playerItem:'treasure'};
 const catOf=type=>CAT[type]||type;
 // The categories a DM can switch, in rail order, with their labels.
 const SWITCHABLE=[['org','Organisations'],['ship','Ships'],['treasure','Treasure'],['handout','Handouts'],['player','Characters'],['god','Gods'],['event','Events']];
 App.codexCategoryOf=catOf;

 const records=Utils.codexOverviewRecords;
 Utils.codexOverviewRecords=function(...args){
  return records.apply(this,args).filter(row=>App.categoryOn(catOf(row.type)));
 };

 // The type rail: a chip whose category is off goes; Other goes when both
 // Gods and Events are off. A category switched off while open falls back to All.
 const railTypes={other:['god','event']};
 const tidyRail=()=>{
  const root=document.getElementById('screen-codex');if(!root)return;
  root.querySelectorAll('.codex-type-chips .fchip').forEach(chip=>{
   const m=/setCodexOverviewType\('([\w]+)'\)/.exec(chip.getAttribute('onclick')||'');if(!m||m[1]==='all')return;
   const cats=railTypes[m[1]]||[m[1]];
   chip.hidden=!cats.some(c=>App.categoryOn(c));
  });
 };
 const leaveHidden=()=>{
  const t=App.currentCodexType?.();if(!t||t==='all')return false;
  const cats=railTypes[t]||[t];
  if(cats.some(c=>App.categoryOn(c)))return false;
  App.setCodexOverviewType('all');return true;
 };

 // The council, inside Organisations.
 const councilRow=()=>{
  const body=document.getElementById('codexOverviewBody');
  if(!body||App.currentCodexType?.()!=='org'||!App.categoryOn('org')||body.querySelector('.codex-council-row'))return;
  const lords=(state.npcs||[]).filter(n=>n&&n.council===true&&Utils.canViewSecret(n));
  if(!lords.length)return;
  const head=lords.find(n=>String(n.id)===String(state.councilHeadNpcId||''));
  const list=body.querySelector('.lrow-list, .codex-list, .card');
  const row=document.createElement('button');
  row.type='button';row.className='lrow codex-entry-row codex-council-row';
  row.setAttribute('onclick',"App.go('council')");
  row.innerHTML=`<span class="lrow-main lrow-open"><span class="lrow-text"><span class="lrow-title">The council</span><span class="lrow-sub">${lords.length} ${lords.length===1?'lord':'lords'}${head?` · head: ${Utils.esc(App.displayName?.(head.name)||head.name)}`:''}</span></span><span class="lrow-end"><span class="rs-faces" aria-hidden="true">${lords.slice(0,4).map(n=>{const src=ImageCache.resolve('npcs',n);return `<span class="rs-face">${src?`<img src="${Utils.esc(Utils.safeImageUrl(src))}" alt="" loading="lazy" decoding="async">`:`<span class="rs-face-blank">${Utils.esc((n.name||'?').trim().charAt(0))}</span>`}</span>`;}).join('')}${lords.length>4?`<span class="rs-face rs-face-more">+${lords.length-4}</span>`:''}</span><span class="lrow-chevron">›</span></span></span>`;
  if(list)list.prepend(row);else body.prepend(row);
 };

 const after=()=>{if(leaveHidden())return;tidyRail();councilRow();};
 const refresh=App.refreshCodexOverviewBody;
 App.refreshCodexOverviewBody=function(...a){const r=refresh.apply(this,a);after();return r;};
 const codex=Render.codex;
 Render.codex=function(...a){const r=codex.apply(this,a);after();return r;};

 // Settings: Campaign app settings › Codex categories (DM).
 Forms.codexCategories=function(){
  if(!App.isDM())return App.toast('Only the DM (or dev mode) can change the Codex categories.');
  const cats=state.campaign.codexCategories||{};
  const rows=SWITCHABLE.map(([id,label])=>{
   const blocked=id==='ship'&&!App.moduleOn('ship')?'Needs the Ship module':id==='event'&&!App.moduleOn('calendar')?'Needs the Calendar module':'';
   return `<label class="check-row"><input type="checkbox" data-codex-cat="${id}" ${cats[id]!==false?'checked':''} ${blocked?'disabled':''}>${Utils.esc(label)}${blocked?` <span class="row-sub">· ${blocked}</span>`:''}</label>`;
  }).join('');
  Modal.open('Codex categories',`<div class="form-grid">
   <div class="rule-note compact-rule">People, Quests and Places are always shown. A hidden category keeps its entries; switch it back on to see them again.</div>
   ${rows}</div><div class="form-actions"><button class="button primary" onclick="App.saveCodexCategories()">Save</button><button class="button secondary" onclick="Modal.close()">Cancel</button></div>`);
 };
 App.saveCodexCategories=async function(){
  if(!App.isDM())return App.toast('Only the DM (or dev mode) can change the Codex categories.');
  const next={...(state.campaign.codexCategories||{})};
  document.querySelectorAll('#modal [data-codex-cat]').forEach(b=>{if(b.disabled)return;if(b.checked)delete next[b.dataset.codexCat];else next[b.dataset.codexCat]=false;});
  state.campaign.codexCategories=next;
  Modal.close();
  Utils.invalidateDerivedCaches?.();
  await Actions.commit('Changed the Codex categories');
  const off=SWITCHABLE.filter(([id])=>next[id]===false).map(([,l])=>l);
  App.toast(off.length?`Hidden in the Codex: ${off.join(', ')}.`:'Every Codex category is shown.');
 };
})();
