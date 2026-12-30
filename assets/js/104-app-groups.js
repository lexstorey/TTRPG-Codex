/* web-v45.0: groups, channels and switches in the data (design/structure).
   Nothing draws from this yet. It is the model the new header, bottom bar,
   Menu and sidebar (v45.2–v45.4) will read:

   - App.GROUPS: core groups (Codex, Maps, Table, Settings) and module groups
     (Ship, Holdings, Calendar), plus the DM group. Each has channels; a
     channel names the screen (and pane or Codex type) it opens today.
   - App.channelFor(key): any current NAV_DEFS key or screen id → {group,
     channel}, so old deep links, share links and saved sessions still land.
     Council folds into Codex › Organisations (PLAN D7).
   - App.moduleOn / partOn / categoryOn: the three switch levels, on top of
     25's App.featureEnabled — 25 still enforces what is hidden today.
   - state.campaign.codexCategories (category → boolean, absent = on) and
     featuresVersion 2. 25 already writes every feature flag out on upgrade,
     so the Shackles campaign keeps exactly what it has. */
(()=>{
 // Modules map onto 25's feature ids; Holdings is 25's `bastions`.
 const MODULE_FEATURE={ship:'ship',holdings:'bastions',calendar:'calendar'};
 const PART_FEATURE={'ship.fleet':'fleet','ship.favour':'favour','calendar.crafting':'crafting'};
 // People, Quests and Places can't be switched off; Ships follows Ship.
 const CORE_CATEGORIES=new Set(['npc','quest','location']);
 const CATEGORY_MODULE={ship:'ship',event:'calendar'};

 const ch=(id,label,screen,extra={})=>({id,label,screen,...extra});
 const GROUPS=Object.freeze([
  {id:'codex',label:'Codex',core:true,channels:[
   ch('all','All','codex',{codexType:'all'}),ch('npcs','People','codex',{codexType:'npc'}),ch('quests','Quests','codex',{codexType:'quest'}),
   ch('places','Places','codex',{codexType:'location'}),ch('orgs','Organisations','codex',{codexType:'org'}),ch('ships','Ships','codex',{codexType:'ship',category:'ship'}),
   ch('treasure','Treasure','codex',{codexType:'treasure'}),ch('handouts','Handouts','codex',{codexType:'handout'}),ch('characters','Characters','codex',{codexType:'player'}),
   ch('gods','Gods','codex',{codexType:'god',category:'god'}),ch('events','Events','codex',{codexType:'event',category:'event'})]},
  {id:'maps',label:'Maps',core:true,channels:[ch('charts','Charts','maps',{segment:'charts'}),ch('places','Places','maps',{segment:'places'})]},
  {id:'ship',label:'Ship',module:'ship',channels:[
   ch('helm','Helm','overview'),ch('stores','Stores','stores'),ch('loadout','Loadout','loadout'),ch('actions','Battle','actions'),
   ch('fleet','Fleet','fleet',{part:'fleet'}),ch('favour','Captain’s Favour','favour',{part:'favour'})]},
  {id:'holdings',label:'Holdings',module:'holdings',channels:[ch('bastions','Bastions','holdings')]},
  {id:'calendar',label:'Calendar',module:'calendar',channels:[ch('calendar','Calendar','calendar'),ch('events','Events','calendar',{view:'events'}),ch('crafting','Crafting','crafting',{part:'crafting'})]},
  {id:'table',label:'Table',core:true,channels:[ch('party','Party','admin',{view:'party'}),ch('nextgame','Next game','admin',{view:'nextgame'}),ch('logs','Logs','admin',{view:'logs'}),ch('dice','Dice ledger','admin',{view:'dice'}),ch('coins','Coins','admin',{view:'coins'}),ch('documents','Documents','admin',{view:'documents'})]},
  {id:'dm',label:'DM',dmOnly:true,channels:[ch('dmscreen','DM screen','dmscreen')]},
  {id:'settings',label:'Settings',core:true,channels:[ch('settings','Settings','more')]}
 ]);

 // Old keys that are not a channel's own screen.
 const ALIAS={codex:['codex','all'],quests:['codex','quests'],npcs:['codex','npcs'],ships:['codex','ships'],council:['codex','orgs'],
  treasure:['codex','treasure'],shiploot:['codex','treasure'],playeritems:['codex','treasure'],
  maps:['maps','charts'],overview:['ship','helm'],ship:['ship','stores'],admin:['table','party'],more:['settings','settings'],keyboard:['settings','settings']};

 const featureOn=id=>typeof App.featureEnabled==='function'?App.featureEnabled(id):true;
 const isDM=()=>!!(App.isDM?.()||(typeof devMode!=='undefined'&&devMode));

 App.GROUPS=GROUPS;
 App.group=id=>GROUPS.find(g=>g.id===id)||null;
 App.channelFor=function(key){
  const k=String(key||'');
  if(ALIAS[k]){const [g,c]=ALIAS[k];return {group:g,channel:c};}
  for(const g of GROUPS)for(const c of g.channels)if(c.screen===k&&!c.codexType&&!c.segment)return {group:g.id,channel:c.id};
  return null;
 };
 App.moduleOn=id=>MODULE_FEATURE[id]?featureOn(MODULE_FEATURE[id]):true;
 App.partOn=(module,part)=>App.moduleOn(module)&&(PART_FEATURE[`${module}.${part}`]?featureOn(PART_FEATURE[`${module}.${part}`]):true);
 App.categoryOn=function(id){
  const k=String(id||'');
  if(CATEGORY_MODULE[k]&&!App.moduleOn(CATEGORY_MODULE[k]))return false;
  if(CORE_CATEGORIES.has(k))return true;
  const cats=state?.campaign?.codexCategories;
  return !cats||cats[k]!==false;
 };
 App.groupOn=function(id){
  const g=App.group(id);if(!g)return false;
  if(g.dmOnly&&!isDM())return false;
  if(g.module&&!App.moduleOn(g.module))return false;
  return App.groupChannels(id).length>0;
 };
 App.groupChannels=function(id){
  const g=App.group(id);if(!g)return [];
  return g.channels.filter(c=>(!c.part||App.partOn(g.module,c.part))&&(!c.category||App.categoryOn(c.category)));
 };

 const upgrade=Store.upgradeState.bind(Store);
 Store.upgradeState=function(target){
  upgrade(target);
  const c=target.campaign||(target.campaign={});
  const cats=c.codexCategories&&typeof c.codexCategories==='object'&&!Array.isArray(c.codexCategories)?c.codexCategories:{};
  const next={};Object.keys(cats).forEach(k=>{if(typeof cats[k]==='boolean')next[k]=cats[k];});
  c.codexCategories=next;
  if(!(c.featuresVersion>=2))c.featuresVersion=2;
 };
})();
