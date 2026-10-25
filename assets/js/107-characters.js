/* web-v45.4: one Characters category (design/structure step 10, PLAN D22).

   Party characters (roster) and past characters (state.pcs, dead or retired)
   were already one Codex category with a status (14's characterMode, 80's
   characterState facet), but only "Active" showed and the rest sat behind
   the filter sheet, and the app still said "Fallen PCs". Now:
   - a status row on Characters: All · Alive · Dead · Retired, with counts,
     driving the same characterMode (App.setCodexSubcategory), so the filter
     sheet and the row always agree;
   - the words are Alive / Dead / Retired everywhere (80 relabels the facet;
     a past character's sheet, rows and connections say Dead or Retired from
     its outcome).
   No data moves: roster entries and state.pcs keep their shapes and ids, so
   every link to a character still opens. */
(()=>{
 const MODES=[['all','All'],['active','Alive'],['fallen','Dead'],['retired','Retired']];
 const row=()=>{
  const body=document.getElementById('codexOverviewBody');
  if(!body||App.currentCodexType?.()!=='player'||body.querySelector('.codex-character-status'))return;
  const rows=Utils.codexOverviewRecords().filter(r=>r.type==='player'||r.type==='pc');
  const count={all:rows.length,active:0,fallen:0,retired:0};
  rows.forEach(r=>{const s=App.codexCharacterStatus(r);if(count[s]!=null)count[s]++;});
  const mode=App.codexFacetContext?.().characterMode||'active';
  const el=document.createElement('div');
  el.className='status-chips codex-character-status';el.setAttribute('role','tablist');el.setAttribute('aria-label','Character status');
  el.innerHTML=MODES.map(([m,l])=>`<button type="button" class="fchip${m===mode?' active':''}" role="tab" aria-selected="${m===mode}" data-character-mode="${m}" onclick="App.setCodexSubcategory('${m}')">${l} <span class="fcount">${count[m]}</span></button>`).join('');
  body.prepend(el);
 };
 const refresh=App.refreshCodexOverviewBody;
 App.refreshCodexOverviewBody=function(...a){const r=refresh.apply(this,a);row();return r;};
 const codex=Render.codex;
 Render.codex=function(...a){const r=codex.apply(this,a);row();return r;};
})();
