/* ItemsJS owns combined filtering and disjunctive facet counts.
   Canonical, authorized records are the only input; indexes stay in memory. */
const CodexFacets = (() => {
  const labels={characterState:'Character status',entryKind:'Entries',category:'Category',status:'Status',life:'Life status',attitude:'Relationship',relation:'Relationship',location:'Location',job:'Role',race:'Race',giver:'Quest giver',rarity:'Rarity',itemType:'Item type',owner:'Held by',region:'Region',kind:'Place type',chartType:'Chart type',eventState:'Event status',player:'Player',quest:'Associated quest',domain:'Domain',favour:'Favour'};
  const schemas={all:['location','attitude'],npc:['life','attitude','location','job','race'],ship:['status','relation','location'],quest:['status','location','giver'],items:['rarity','itemType','owner'],loot:['rarity','itemType','owner'],playerItem:['rarity','itemType','owner'],treasure:['rarity','itemType','owner'],location:['region','kind'],map:['chartType'],event:['eventState'],player:['characterState','player'],pc:[],org:['location'],handout:['quest'],other:['entryKind','rarity','itemType','owner','eventState','domain','favour'],god:['favour','domain']};
  let scope='',engines=new Map(),preferences=new Map();
  const key=row=>`${row.type}:${row.id}`;
  const clean=(value,fallback='Unknown')=>String(value||'').trim()||fallback;
  function sync() {
    const next=Campaign.localKey(`${App.isDM()?'dm':'player'}:${App.currentRosterEntry()?.id||'guest'}`);
    if(next!==scope){scope=next;engines.clear();preferences.clear();}
  }
  function prefs(type){sync();if(!preferences.has(type))preferences.set(type,{values:{},open:false});return preferences.get(type);}
  function facetDocument(row){
    const r=row.record,d={id:key(row),category:row.type};
    if(r.status)d.status=clean(r.status);
    if(row.type==='quest')d.status=['Completed','Failed'].includes(r.status)?[clean(r.status)]:[clean(r.status),'Ongoing'];
    if(row.type==='npc'){d.life=r.status==='Dead'?'Dead':'Living';d.attitude=clean(r.attitude);d.job=clean(r.job);d.race=clean(r.race);}
    if(row.type==='ship'){d.relation=clean(r.relation);d.attitude=d.relation;}
    if(['npc','quest','ship','org'].includes(row.type))d.location=Utils.tidyLocation(row.type==='ship'?r.homePort:r.location)||'Unplaced';
    if(row.type==='quest')d.giver=clean(CodexEntries.giverName(r),'Unassigned');
    if(['loot','playerItem'].includes(row.type)){d.rarity=clean(r.rarity,'mundane').toLowerCase().replace(/\s+/g,'-');d.itemType=clean(r.type,'Other').toLowerCase();d.owner=row.type==='loot'?'Unassigned':clean(r.owner,'Unassigned');}
    if(row.type==='location'){d.region=Utils.tidyLocation(r.region)||'Untagged';d.kind=clean(r.kind,'Other');}
    if(row.type==='map')d.chartType=r.chartType==='world'?'World':'Place';
    if(row.type==='event')d.eventState=r.completed?'Completed':'Upcoming';
    if(row.type==='player')d.player=clean(r.name);
    if(row.type==='handout')d.quest=App.handoutQuests(r).filter(q=>Utils.canViewSecret(q)).map(q=>q.title||q.name).filter(Boolean);
    if(['player','pc'].includes(row.type))d.characterState=App.codexCharacterStatus(row).replace(/^./,c=>c.toUpperCase());
    if(row.type==='god')d.favour=clean(r.favour,'Unknown');
    if(row.type==='god')d.domain=(r.domains||[]).length?r.domains.map(x=>clean(x)):['Untagged'];
    if(['loot','playerItem','event','god'].includes(row.type))d.entryKind=row.type==='event'?'Events':row.type==='god'?'Gods':'Items';
    return d;
  }
  function filters(type){
    const result=Object.fromEntries(Object.entries(prefs(type).values).filter(([,v])=>v).map(([f,v])=>[f,[v]]));
    if(type==='npc'&&npcSegment!=='all')result.life=[npcSegment==='dead'?'Dead':'Living'];
    if(type==='quest'&&questStatusFilter!=='All')result.status=[questStatusFilter];
    if(type==='ship'){if(shipStatusFilter!=='All')result.status=[shipStatusFilter];if(shipRelationFilter!=='All')result.relation=[shipRelationFilter];}
    if(type==='location'&&placeRegionFilter!=='All')result.region=[placeRegionFilter];
    return result;
  }
  // v42.59: `draft` replaces the applied filters entirely (the filter sheet
  // previews a selection before Show applies it); without it the call is the
  // normal render, which is remembered so the sheet can recount the same rows.
  const lastInput=new Map();
  function run(records,query='',type='all',extra={},draft=null) {
    const settings=prefs(type);
    if(!draft)lastInput.set(type,{records,query,extra});
    const context=App.codexFacetContext();
    if(type==='map'&&context.chartKind!=='all')extra={...extra,chartType:[context.chartKind==='world'?'World':'Place']};
    if(type==='event'&&context.eventMode!=='all')extra={...extra,eventState:[context.eventMode==='completed'?'Completed':'Upcoming']};
    if(type==='player'&&context.characterMode!=='all')extra={...extra,characterState:[context.characterMode.replace(/^./,c=>c.toUpperCase())]};
    if(type==='other'&&context.otherMode==='event'&&context.eventMode!=='all')extra={...extra,eventState:[context.eventMode==='completed'?'Completed':'Upcoming']};
    if(type==='other'&&context.otherMode!=='all')extra={...extra,entryKind:[context.otherMode==='event'?'Events':context.otherMode==='god'?'Gods':'Items']};
    // Resolve input references afresh, never index fields supplied by stale callers.
    const refs=new Set(records.map(key));
    const authorized=Utils.codexOverviewRecords().filter(row=>refs.has(key(row))&&Utils.canViewSecret(row.record));
    const docs=authorized.map(facetDocument),fields=[...new Set(['category',...(schemas[type]||[]),...Object.keys(extra)])];
    for(const [field,value] of Object.entries(settings.values))if(!docs.some(d=>(Array.isArray(d[field])?d[field]:[d[field]]).includes(value)))delete settings.values[field];
    const signature=JSON.stringify([fields,docs]);let entry=engines.get(type);
    if(!entry||entry.signature!==signature){
      const aggregations=Object.fromEntries(fields.map(field=>[field,{title:labels[field]||field,conjunction:false,size:Math.max(100,docs.length+1),sort:'key',order:'asc',hide_zero_doc_count:false}]));
      entry={signature,engine:ItemsJS(docs,{native_search_enabled:false,aggregations})};engines.set(type,entry);
    }
    const selected=draft?{...draft}:{...filters(type),...extra};
    const matches=query.trim()?Utils.codexSearchRecords(authorized,query):authorized;
    const ids=matches.map(key);
    const result=entry.engine.search({ids,filters:selected,per_page:Math.max(1,docs.length)});
    const allowed=new Set(result.data.items.map(d=>d.id));
    const rows=matches.filter(row=>allowed.has(key(row)));
    if(!query.trim())rows.sort((a,b)=>Number(Utils.isPinned(b.record))-Number(Utils.isPinned(a.record))||(type==='location'?0:a.name.localeCompare(b.name,undefined,{sensitivity:'base'})));
    return {type,rows,selected,buckets:result.data.aggregations,total:result.pagination.total,allCount(field){const f={...selected};delete f[field];return entry.engine.search({ids,filters:f,per_page:0}).pagination.total;},
      // v42.66: a sub-category's own size, ignoring filters that belong to another
      // (Events' Upcoming filter zeroed Treasure: 55 → 0).
      alone(field,value){return entry.engine.search({ids,filters:value?{[field]:[value]}:{},per_page:0}).pagination.total;}};
  }
  const count=(view,field,value)=>view.buckets[field]?.buckets.find(b=>b.key===value)?.doc_count||0;
  const display=(field,value)=>['rarity','itemType'].includes(field)?value.replace(/-/g,' ').replace(/\b\w/g,c=>c.toUpperCase()):field==='entryKind'&&value==='Items'?'Treasure':field==='characterState'?({Active:'Alive',Fallen:'Dead'}[value]||value):value;
  let panelOpen=false;
  const lastView=new Map();
  function syncButton(){
    const button=document.getElementById('codexFilterToggle');
    if(button){button.setAttribute('aria-expanded',String(panelOpen));button.setAttribute('aria-haspopup','dialog');button.setAttribute('aria-label','Filter and sort');button.classList.toggle('active',panelOpen);}
  }
  function controls(view,type=view.type){
    const mode=App.codexFacetContext().otherMode;
    const available=type==='other'&&mode!=='all'?['entryKind',...(mode==='event'?schemas.event:mode==='god'?schemas.god:schemas.items)]:(schemas[type]||[]);
    const fields=available.filter(f=>!(((type==='other'&&mode==='items')||type==='treasure')&&f==='owner')).filter(f=>view.buckets[f]?.buckets.length||view.selected[f]);
    lastView.set(type,view);
    // v42.59: the facets live in the filter sheet (Filters.html). Only Other's
    // Items/Events rail stays inline — it is a sub-category, not a filter.
    const fieldsHtml=fields.filter(field=>type==='other'&&field==='entryKind').map(field=>{
      const selected=view.selected[field]?.[0]||'';
      if(type==='other'&&field==='entryKind'){
        const choices=[['','All'],['Gods','Gods'],['Events','Events']];   // v44.5: Treasure is its own category now
        return '<div class="codex-entry-kind"><div class="status-chips codex-entry-kind-rail" aria-label="Entry categories">'+choices.map(([value,label])=>`<button type="button" class="fchip${selected===value?' active':''}" aria-pressed="${selected===value}" data-entry-kind="${value}" onclick="App.setCodexFacet('other','entryKind',this.dataset.entryKind)">${label} <span class="fcount">${view.alone(field,value)}</span></button>`).join('')+'</div></div>';
      }
      const options=(view.buckets[field]?.buckets||[]).map(b=>`<option value="${Utils.esc(b.key)}" ${selected===b.key?'selected':''}>${Utils.esc(display(field,b.key))} (${b.doc_count})</option>`).join('');
      return `<div><label for="codexFacet-${type}-${field}">${labels[field]}</label><select id="codexFacet-${type}-${field}" data-codex-facet="${field}" data-facet-type="${type}" onchange="App.setCodexFacet(this.dataset.facetType,this.dataset.codexFacet,this.value)"><option value="">All (${view.allCount(field)})</option>${options}</select></div>`;
    }).join('');
    queueMicrotask(syncButton);
    return fieldsHtml?`<section id="codexFilterPanel" class="codex-facet-controls codex-facet-inline" aria-label="Codex entry kinds"><div class="codex-facet-grid">${fieldsHtml}</div></section>`:'';
  }
  function panel(type,query){
    const records=Utils.codexOverviewRecords().filter(row=>type==='items'?['loot','playerItem'].includes(row.type):row.type===type);
    const extra=type==='map'&&App.codexFacetContext().chartKind!=='all'?{chartType:[App.codexFacetContext().chartKind==='world'?'World':'Place']}:type==='event'&&App.codexFacetContext().eventMode!=='all'?{eventState:[App.codexFacetContext().eventMode==='completed'?'Completed':'Upcoming']}:{};
    const view=run(records,query,type,extra);
    if(!String(query||'').trim()&&['quest','event','map'].includes(type))view.rows.sort((a,b)=>{
      const pin=Number(Utils.isPinned(b.record))-Number(Utils.isPinned(a.record));if(pin)return pin;
      if(type==='quest'){const order=['Active','In Progress','Lead','Rumour','Hidden','On Hold','Completed','Failed'];const rank=r=>order.includes(r.status)?order.indexOf(r.status):99;return rank(a.record)-rank(b.record)||a.name.localeCompare(b.name);}
      if(type==='event')return (App.codexFacetContext().eventMode==='completed'?-1:1)*(Number(a.record.day||0)-Number(b.record.day||0))||a.name.localeCompare(b.name);
      return Number(b.record.chartType==='world')-Number(a.record.chartType==='world')||a.name.localeCompare(b.name);
    });
    applySort(type,view.rows,query);
    return {filters:controls(view,type),body:'<div class="lrow-list '+(type==='location'?'place-list':type==='quest'?'quest-list':type==='npc'?'npc-list':type==='event'?'codex-event-list':type==='map'?'map-grid':type==='ship'?'codex-ship-grid':type==='handout'?'handout-list codex-compact-grid':type==='org'?'codex-compact-grid':'')+'">'+(view.rows.map(Components.codexOverviewRow).join('')||'<div class="empty empty-centered">No entries match these filters.</div>')+'</div>'};
  }
  function set(type,field,value){if(!(schemas[type]||[]).includes(field))return;const bridge={life:()=>App.switchNpcSegment(value==='Dead'?'dead':value?'living':'all'),characterState:()=>App.setCodexSubcategory(value.toLowerCase()||'all'),entryKind:()=>App.setCodexSubcategory(value==='Events'?'event':value==='Gods'?'god':value?'items':'all'),chartType:()=>App.setCodexChartKind(value.toLowerCase()||'all'),eventState:()=>App.setCodexEventMode(value.toLowerCase()||'all')};
    if(bridge[field]&&(field!=='eventState'||type==='event'||(type==='other'&&App.codexFacetContext().otherMode==='event')))return bridge[field]();
    if(type==='quest'&&field==='status')return App.setQuestStatusChip(value||'All');
    if(type==='ship'&&field==='status')return App.setShipStatus(value||'All');
    if(type==='ship'&&field==='relation')return App.setShipRelation(value||'All');
    if(type==='location'&&field==='region')return App.setPlaceRegion(value||'All');
    prefs(type).values[field]=value;App.refreshCodexOverviewBody();}
  function clear(){engines.clear();}

  /* ---------- v42.59: the filter sheet (design/codex-tabs/Filters.html) ----------
     A draft of the selection lives only while the sheet is open. Counts are
     recomputed from the draft on every tap (ItemsJS, disjunctive), Show applies
     it through the same setters the old inline dropdowns used, and Cancel,
     Escape or the backdrop throw it away. */
  const NOUN={all:['entry','entries'],npc:['NPC','NPCs'],quest:['quest','quests'],ship:['ship','ships'],location:['place','places'],org:['organisation','organisations'],god:['god','gods'],handout:['handout','handouts'],player:['character','characters'],other:['entry','entries'],treasure:['item','items'],map:['chart','charts'],event:['event','events'],items:['item','items']};
  const SHEET_LABEL={npc:{life:'Status',attitude:'Attitude'},quest:{status:'Status'},ship:{status:'Status'},player:{characterState:'Status'},other:{entryKind:'Show'}};
  const SORTS={name:'Name A–Z','name-desc':'Name Z–A',recent:'Recently edited'};
  const DEFAULT_SORT={quest:'Status, then name',event:'By date',map:'World charts first'};
  const sortOf=type=>prefs(type).sort||'';
  const edited=r=>Date.parse(r.updatedAt||'')||Number(r.updatedDay)||0;
  function applySort(type,rows,query){
    const mode=sortOf(type);
    if(!mode||String(query||'').trim())return rows;
    const pin=(a,b)=>Number(Utils.isPinned(b.record))-Number(Utils.isPinned(a.record));
    const by={name:(a,b)=>a.name.localeCompare(b.name,undefined,{sensitivity:'base'}),'name-desc':(a,b)=>b.name.localeCompare(a.name,undefined,{sensitivity:'base'}),recent:(a,b)=>edited(b.record)-edited(a.record)||a.name.localeCompare(b.name)}[mode];
    return by?rows.sort((a,b)=>pin(a,b)||by(a,b)):rows;
  }
  let sheet=null;   // {type, draft:{field:value}, sort, lock}
  const fieldsFor=(type,view)=>{
    const mode=App.codexFacetContext().otherMode;
    const available=type==='other'&&mode!=='all'?['entryKind',...(mode==='event'?schemas.event:mode==='god'?schemas.god:schemas.items)]:(schemas[type]||[]);
    // A field with one value offers no choice ("Role: Cook 10"); show it only
    // while it is selected, so it can be cleared.
    return available.filter(f=>!(((type==='other'&&mode==='items')||type==='treasure')&&f==='owner')).filter(f=>(view.buckets[f]?.buckets.length||0)>1||view.selected[f]);
  };
  const asFilters=draft=>Object.fromEntries(Object.entries(draft).filter(([,v])=>v).map(([f,v])=>[f,[v]]));
  function sheetView(){
    const input=lastInput.get(sheet.type)||{records:[],query:'',extra:{}};
    return run(input.records,input.query,sheet.type,input.extra,asFilters(sheet.draft));
  }
  function sheetBody(){
    const type=sheet.type,view=sheetView(),fields=fieldsFor(type,view);
    const label=f=>SHEET_LABEL[type]?.[f]||labels[f]||f;
    const chip=(field,value,text,n,on)=>`<button type="button" class="cf-chip${on?' active':''}" aria-pressed="${on}" data-field="${Utils.esc(field)}" data-value="${Utils.esc(value)}" onclick="CodexFacets.pick(this.dataset.field,this.dataset.value)">${Utils.esc(text)} <span class="cf-count">${n}</span></button>`;
    const groups=fields.map((field,i)=>{
      // v42.60: ItemsJS lists a selected value first, so tapping a chip moved
      // it to the top left. Keep one order however the selection changes:
      // alphabetical, with the catch-alls (Untagged, Unknown…) last.
      const catchAll=k=>/^(untagged|unknown|unplaced|unassigned|other)$/i.test(String(k));
      const sel=sheet.draft[field]||'',buckets=(view.buckets[field]?.buckets||[]).slice()
        .sort((a,b)=>catchAll(a.key)-catchAll(b.key)||String(display(field,a.key)).localeCompare(String(display(field,b.key)),undefined,{sensitivity:'base',numeric:true}));
      if(buckets.length<=8){
        const chips=buckets.map(b=>chip(field,b.key,display(field,b.key),b.doc_count,sel===b.key)).join('')+(i===0?chip(field,'','All',view.allCount(field),!sel):'');
        return `<fieldset class="cf-group"><legend>${Utils.esc(label(field))}</legend><div class="cf-chips">${chips}</div></fieldset>`;
      }
      const options=buckets.map(b=>`<option value="${Utils.esc(b.key)}" ${sel===b.key?'selected':''}>${Utils.esc(display(field,b.key))} (${b.doc_count})</option>`).join('');
      return `<div class="cf-group"><label for="cf-${field}">${Utils.esc(label(field))}</label><select id="cf-${field}" data-field="${Utils.esc(field)}" onchange="CodexFacets.pick(this.dataset.field,this.value,true)"><option value="">All (${view.allCount(field)})</option>${options}</select></div>`;
    }).join('');
    const sorts=[['',DEFAULT_SORT[type]||SORTS.name],...Object.entries(SORTS).filter(([k])=>DEFAULT_SORT[type]||k!=='name')];
    const sortHtml=`<div class="cf-group"><label for="cf-sort">Sort</label><select id="cf-sort" onchange="CodexFacets.pickSort(this.value)">${sorts.map(([k,l])=>`<option value="${k}" ${sheet.sort===k?'selected':''}>${Utils.esc(l)}</option>`).join('')}</select></div>`;
    const [one,many]=NOUN[type]||NOUN.all;
    return `${groups||'<p class="cf-empty">Nothing to filter in this category yet.</p>'}${sortHtml}
      <div class="form-actions cf-actions"><button type="button" class="button primary cf-show" onclick="CodexFacets.applySheet()">Show ${view.total} ${view.total===1?one:many}</button></div>`;
  }
  function renderSheet(focus){
    const host=document.getElementById('codexFilterSheetBody');
    if(!host||!sheet)return;
    host.innerHTML=sheetBody();
    if(focus)(host.querySelector(focus)||host.querySelector('.cf-show'))?.focus({preventScroll:true});
  }
  function openSheet(type){
    const view=lastView.get(type)||run([],'',type);
    sheet={type,draft:Object.fromEntries(Object.entries(view.selected).map(([f,v])=>[f,v?.[0]||''])),sort:sortOf(type),lock:null};
    const [,many]=NOUN[type]||NOUN.all;
    panelOpen=true;
    Modal.open(type==='all'?'Filter the Codex':`Filter ${many}`,`<div id="codexFilterSheetBody" class="cf-sheet"></div>`,'',{codexFilterSheet:true});
    document.getElementById('modal')?.classList.add('codex-filter-sheet');
    const head=document.querySelector('#modal .modal-head');
    if(head&&!head.querySelector('.cf-clear')){const b=document.createElement('button');b.type='button';b.className='cf-clear';b.textContent='Clear all';b.onclick=()=>CodexFacets.clearSheet();head.querySelector('.x')?.before(b);}
    // The page behind does not scroll while the sheet is up.
    sheet.lock={y:window.scrollY,css:document.body.style.cssText};
    Object.assign(document.body.style,{position:'fixed',top:`-${sheet.lock.y}px`,width:'100%',overflow:'hidden'});
    renderSheet();
    // Modal focuses the first control (Clear all) a tick after opening; start
    // instead on the current choice, so a keyboard or screen reader lands there.
    setTimeout(()=>document.querySelector('#codexFilterSheetBody .cf-chip.active, #codexFilterSheetBody .cf-chip, #codexFilterSheetBody select')?.focus({preventScroll:true}),0);
    syncButton();
  }
  function closeSheet(){
    if(!sheet)return;
    const lock=sheet.lock;sheet=null;panelOpen=false;
    document.getElementById('modal')?.classList.remove('codex-filter-sheet');
    if(lock){document.body.style.cssText=lock.css;window.scrollTo({top:lock.y,behavior:'instant'});}
    syncButton();
    // Modal returns focus to whatever opened it — the filter button.
  }
  const modalClose=Modal.close;
  Modal.close=function(...args){const was=sheet;const out=modalClose.apply(this,args);if(was)closeSheet();return out;};
  function pick(field,value,fromSelect){
    if(!sheet)return;
    sheet.draft[field]=!fromSelect&&sheet.draft[field]===value&&value?'':value;
    renderSheet(fromSelect?`select[data-field="${CSS.escape(field)}"]`:`.cf-chip[data-field="${CSS.escape(field)}"][data-value="${CSS.escape(value)}"]`);
  }
  function applySheet(){
    if(!sheet)return;
    const {type,draft,sort}=sheet,applied=lastView.get(type)?.selected||{};
    const now=f=>applied[f]?.[0]||'';
    const order=Object.keys(draft).sort((a,b)=>(b==='entryKind')-(a==='entryKind'));
    Modal.close();
    prefs(type).sort=sort;
    const bridged=new Set(['life','characterState','entryKind','chartType','eventState']);
    for(const field of order){
      if((draft[field]||'')===now(field))continue;
      if(bridged.has(field)||(type==='quest'&&field==='status')||(type==='ship'&&['status','relation'].includes(field))||(type==='location'&&field==='region'))set(type,field,draft[field]||'');
      else if((schemas[type]||[]).includes(field)||type==='other')prefs(type).values[field]=draft[field]||'';
    }
    App.refreshCodexOverviewBody();
  }
  // v49.6: counted, not put through the filter engine, which built an index of everything to do it.
  function countTypes(records){
    const refs=new Set(records.map(key)),out={};
    Utils.codexOverviewRecords().forEach(row=>{if(refs.has(key(row))&&Utils.canViewSecret(row.record))out[row.type]=(out[row.type]||0)+1;});
    return out;
  }
  return {toggle(){const t=App.codexCurrentType?.()||'all';if(sheet)Modal.close();else openSheet(t);},pick,pickSort(v){if(sheet)sheet.sort=v;},applySheet,clearSheet(){if(!sheet)return;sheet.draft=Object.fromEntries(Object.keys(sheet.draft).map(f=>[f,'']));sheet.sort='';renderSheet('.cf-show');},sorted:applySort,isSheetOpen:()=>!!sheet,resetForVisit(type){prefs(type).values={};},value(type,field){return prefs(type).values[field]||'';},syncButton,run,controls,panel,set,countTypes,clear,setOpen(type,value){prefs(type).open=value;},active(type){return Object.values(prefs(type).values).some(Boolean);},reset(type){prefs(type).values={};App.resetCodexPrimary(type);App.refreshCodexOverviewBody();}};
})();
App.setCodexFacet=CodexFacets.set;
App.clearCodexFacets=CodexFacets.reset;
const invalidateCodexFacets=Utils.invalidateDerivedCaches.bind(Utils);
Utils.invalidateDerivedCaches=function(...args){CodexFacets.clear();return invalidateCodexFacets(...args);};

