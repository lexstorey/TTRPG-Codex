/* ItemsJS owns combined filtering and disjunctive facet counts.
   Canonical, authorized records are the only input; indexes stay in memory. */
const CodexFacets = (() => {
  const labels={characterState:'Character status',entryKind:'Entries',category:'Category',status:'Status',life:'Life status',attitude:'Relationship',relation:'Relationship',location:'Location',job:'Role',race:'Race',giver:'Quest giver',rarity:'Rarity',itemType:'Item type',owner:'Held by',region:'Region',kind:'Place type',chartType:'Chart type',eventState:'Event status',player:'Player',quest:'Associated quest'};
  const schemas={all:['location','attitude'],npc:['life','attitude','location','job','race'],ship:['status','relation','location'],quest:['status','location','giver'],items:['rarity','itemType','owner'],loot:['rarity','itemType','owner'],playerItem:['rarity','itemType','owner'],location:['region','kind'],map:['chartType'],event:['eventState'],player:['characterState','player'],pc:[],org:['location'],handout:['quest'],other:['entryKind','rarity','itemType','owner','eventState']};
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
    if(row.type==='quest')d.giver=clean(r.giver,'Unassigned');
    if(['loot','playerItem'].includes(row.type)){d.rarity=clean(r.rarity,'mundane').toLowerCase().replace(/\s+/g,'-');d.itemType=clean(r.type,'Other').toLowerCase();d.owner=row.type==='loot'?'Unassigned':clean(r.owner,'Unassigned');}
    if(row.type==='location'){d.region=Utils.tidyLocation(r.region)||'Untagged';d.kind=clean(r.kind,'Other');}
    if(row.type==='map')d.chartType=r.chartType==='world'?'World':'Place';
    if(row.type==='event')d.eventState=r.completed?'Completed':'Upcoming';
    if(row.type==='player')d.player=clean(r.name);
    if(row.type==='handout')d.quest=App.handoutQuests(r).filter(q=>Utils.canViewSecret(q)).map(q=>q.title||q.name).filter(Boolean);
    if(['player','pc'].includes(row.type))d.characterState=App.codexCharacterStatus(row).replace(/^./,c=>c.toUpperCase());
    if(['loot','playerItem','event'].includes(row.type))d.entryKind=row.type==='event'?'Events':'Items';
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
  function run(records,query='',type='all',extra={}) {
    const settings=prefs(type);
    const context=App.codexFacetContext();
    if(type==='map'&&context.chartKind!=='all')extra={...extra,chartType:[context.chartKind==='world'?'World':'Place']};
    if(type==='event'&&context.eventMode!=='all')extra={...extra,eventState:[context.eventMode==='completed'?'Completed':'Upcoming']};
    if(type==='player'&&context.characterMode!=='all')extra={...extra,characterState:[context.characterMode.replace(/^./,c=>c.toUpperCase())]};
    if(type==='other'&&context.otherMode==='event'&&context.eventMode!=='all')extra={...extra,eventState:[context.eventMode==='completed'?'Completed':'Upcoming']};
    if(type==='other'&&context.otherMode!=='all')extra={...extra,entryKind:[context.otherMode==='event'?'Events':'Items']};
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
    const selected={...filters(type),...extra};
    const matches=query.trim()?Utils.codexSearchRecords(authorized,query):authorized;
    const ids=matches.map(key);
    const result=entry.engine.search({ids,filters:selected,per_page:Math.max(1,docs.length)});
    const allowed=new Set(result.data.items.map(d=>d.id));
    const rows=matches.filter(row=>allowed.has(key(row)));
    if(!query.trim())rows.sort((a,b)=>Number(Utils.isPinned(b.record))-Number(Utils.isPinned(a.record))||(type==='location'?0:a.name.localeCompare(b.name,undefined,{sensitivity:'base'})));
    return {type,rows,selected,buckets:result.data.aggregations,total:result.pagination.total,allCount(field){const f={...selected};delete f[field];return entry.engine.search({ids,filters:f,per_page:0}).pagination.total;}};
  }
  const count=(view,field,value)=>view.buckets[field]?.buckets.find(b=>b.key===value)?.doc_count||0;
  const display=(field,value)=>['rarity','itemType'].includes(field)?value.replace(/-/g,' ').replace(/\b\w/g,c=>c.toUpperCase()):value;
  let panelOpen=false;
  function syncButton(){
    const button=document.getElementById('codexFilterToggle');
    if(button){button.setAttribute('aria-expanded',String(panelOpen));button.setAttribute('aria-label',panelOpen?'Hide Codex filters':'Show Codex filters');button.classList.toggle('active',panelOpen);}
  }
  function controls(view,type=view.type){
    const mode=App.codexFacetContext().otherMode;
    const available=type==='other'&&mode!=='all'?['entryKind',...(mode==='event'?schemas.event:schemas.items)]:(schemas[type]||[]);
    const fields=available.filter(f=>!(type==='other'&&mode==='items'&&f==='owner')).filter(f=>view.buckets[f]?.buckets.length||view.selected[f]);
    const fieldsHtml=fields.map(field=>{
      const selected=view.selected[field]?.[0]||'';
      if(type==='other'&&field==='entryKind'){
        const choices=[['','All'],['Items','Items'],['Events','Events']];
        return '<div class="codex-entry-kind"><div class="status-chips codex-entry-kind-rail" aria-label="Entry categories">'+choices.map(([value,label])=>`<button type="button" class="fchip${selected===value?' active':''}" aria-pressed="${selected===value}" data-entry-kind="${value}" onclick="App.setCodexFacet('other','entryKind',this.dataset.entryKind)">${label} <span class="fcount">${value?count(view,field,value):view.allCount(field)}</span></button>`).join('')+'</div></div>';
      }
      const options=(view.buckets[field]?.buckets||[]).map(b=>`<option value="${Utils.esc(b.key)}" ${selected===b.key?'selected':''}>${Utils.esc(display(field,b.key))} (${b.doc_count})</option>`).join('');
      return `<div><label for="codexFacet-${type}-${field}">${labels[field]}</label><select id="codexFacet-${type}-${field}" data-codex-facet="${field}" data-facet-type="${type}" onchange="App.setCodexFacet(this.dataset.facetType,this.dataset.codexFacet,this.value)"><option value="">All (${view.allCount(field)})</option>${options}</select></div>`;
    }).join('');
    queueMicrotask(syncButton);
    return `<section id="codexFilterPanel" class="codex-facet-controls" ${panelOpen?'':'hidden'} aria-label="Codex filters"><div class="codex-facet-grid">${fieldsHtml||'<p>No additional filters for this category.</p>'}</div></section>`;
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
    return {filters:controls(view,type),body:'<div class="lrow-list '+(type==='location'?'place-list':type==='quest'?'quest-list':type==='npc'?'npc-list':type==='event'?'codex-event-list':type==='map'?'map-grid':type==='ship'?'codex-ship-grid':type==='handout'?'handout-list codex-compact-grid':type==='org'?'codex-compact-grid':'')+'">'+(view.rows.map(Components.codexOverviewRow).join('')||'<div class="empty empty-centered">No entries match these filters.</div>')+'</div>'};
  }
  function set(type,field,value){if(!(schemas[type]||[]).includes(field))return;const bridge={life:()=>App.switchNpcSegment(value==='Dead'?'dead':value?'living':'all'),characterState:()=>App.setCodexSubcategory(value.toLowerCase()||'all'),entryKind:()=>App.setCodexSubcategory(value==='Events'?'event':value?'items':'all'),chartType:()=>App.setCodexChartKind(value.toLowerCase()||'all'),eventState:()=>App.setCodexEventMode(value.toLowerCase()||'all')};
    if(bridge[field]&&(field!=='eventState'||type==='event'||(type==='other'&&App.codexFacetContext().otherMode==='event')))return bridge[field]();
    if(type==='quest'&&field==='status')return App.setQuestStatusChip(value||'All');
    if(type==='ship'&&field==='status')return App.setShipStatus(value||'All');
    if(type==='ship'&&field==='relation')return App.setShipRelation(value||'All');
    if(type==='location'&&field==='region')return App.setPlaceRegion(value||'All');
    prefs(type).values[field]=value;App.refreshCodexOverviewBody();}
  function clear(){engines.clear();}
  function countTypes(records){const view=run(records,'','counts');return Object.fromEntries(view.buckets.category.buckets.map(b=>[b.key,b.doc_count]));}
  return {toggle(){panelOpen=!panelOpen;App.refreshCodexOverviewBody();},resetForVisit(type){prefs(type).values={};},value(type,field){return prefs(type).values[field]||'';},syncButton,run,controls,panel,set,countTypes,clear,setOpen(type,value){prefs(type).open=value;},active(type){return Object.values(prefs(type).values).some(Boolean);},reset(type){prefs(type).values={};App.resetCodexPrimary(type);App.refreshCodexOverviewBody();}};
})();
App.setCodexFacet=CodexFacets.set;
App.clearCodexFacets=CodexFacets.reset;
const invalidateCodexFacets=Utils.invalidateDerivedCaches.bind(Utils);
Utils.invalidateDerivedCaches=function(...args){CodexFacets.clear();return invalidateCodexFacets(...args);};

