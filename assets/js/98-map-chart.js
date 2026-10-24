/* web-v44.1: one chart viewer, built from design/map/.
   The territory viewer (94–97) becomes the chart viewer for every chart. This
   file replaces only its shell and its panels: one bar (back · chart and level ·
   ⋯), the chart, and one sheet with Markers · Territories · Factions · Layers
   (a side panel on a desktop). Drawing, cutting, claims, history and labels are
   the engine's, unchanged.

   The old viewer (10b) is no longer shown. Everything that opens a chart still
   calls MapEditor.open / openAtPin, which now land here, and the old viewer's
   dialogs (marker menu, marker form, location views, levels, bastion facilities)
   still run: MapEditor.mapId and levelId mirror this viewer, and MapEditor.render
   repaints it. #mapEditor is marked active (and kept hidden) so device Back and
   the screens that pause while a chart is open keep working. */
(()=>{
 const P=MapPreview,esc=v=>Utils.esc(String(v??''));
 const TAB_KEY='shackles-chart-tab',TABS=['markers','people','territories','factions','layers'];
 const CATS=[['settlements','Settlements'],['islands','Islands'],['holdings','Holdings'],['landmarks','Landmarks'],['other','Other markers']];
 const CAT_OF={region:'islands',port:'settlements',holding:'holdings',poi:'landmarks',quest:'landmarks',shop:'landmarks',danger:'other'};
 const TYPE_LABEL={world:'World chart',place:'Place chart',bastion:'Bastion plan'};
 const TONE={Independent:'ok',Owned:'ok',Allied:'ok',   // v44.6: Owned — the party's own land
 Occupied:'warn',Contested:'warn',Unknown:''};
 const narrow=()=>window.matchMedia('(max-width:899px)').matches;
 // v44.17 (Alex): each person's view of each chart is remembered on this device —
 // territories on or off, which marker layers, outlines, and where they were looking.
 const VIEW_KEY=()=>Campaign.localKey('shackles-chart-view:'+(App.currentRosterEntry?.()?.id||state.settings.playerName||'guest'));
 const views={all(){try{return JSON.parse(localStorage.getItem(VIEW_KEY())||'{}')||{};}catch{return {};}},
  get(id){return this.all()[String(id)]||null;},
  set(id,patch){try{const a=this.all();a[String(id)]={...(a[String(id)]||{}),...patch};localStorage.setItem(VIEW_KEY(),JSON.stringify(a));}catch{}}};
 P.saveViewSettings=function(){if(!this.chart)return;views.set(this.chart.id,{territoriesOn:!!this.territoriesOn,layers:[...this.mapLayers],outlines:!!this.individualBorders});};
 const store={get(){try{return localStorage.getItem(TAB_KEY);}catch{return null;}},set(v){try{localStorage.setItem(TAB_KEY,v);}catch{}}};
 // v44.4: a world chart groups its markers (Settlements, Islands…); a town plan or a bastion plan
 // lists its own marker kinds, so a fort's Gatehouse is a Defence, not a "Landmark".
 const KIND_PLURAL={poi:'Points of interest',port:'Settlements',region:'Regions',holding:'Holdings',quest:'Quests',danger:'Dangers',shop:'Shops and inns',
  basic:'Basic facilities',special:'Special facilities',defence:'Defences',passage:'Passages',feature:'Features'};
 P.categories=function(){
  if(!this.chart||this.chart.chartType==='world')return CATS;
  return MapEditor.kindsForMap(this.chart).map(k=>[k,KIND_PLURAL[k]||MapEditor.kindMeta(k).short]);
 };
 P.categoryOf=function(p){const kind=Utils.normalizeMapPinKind(p.kind,this.chart?.chartType);return this.chart?.chartType==='world'?(CAT_OF[kind]||'landmarks'):kind;};
 const catOf=p=>P.categoryOf(p);
 P.isPlan=function(){return this.chart?.chartType==='bastion';};
 P.tabs=function(){return this.isPlan()?['markers','layers']:TABS;};
 const initials=name=>(String(name).match(/[\p{L}\p{N}]+/gu)||[]).slice(0,2).map(w=>w[0]).join('').toUpperCase()||'?';
 const icon={
  back:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
  more:'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/></svg>',
  chev:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>',
  borders:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7l6-3 6 3 4-2v12l-4 2-6-3-6 3z"/><path d="M10 4v13M16 7v12"/></svg>',
  party:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 21V4"/><path d="M6 4h11l-2.5 4L17 12H6"/></svg>'
 };

 P.isOpen=function(){return !!document.getElementById('mpShell')&&!!this.chart;};
 // v44.3: the Codex lookup behind every name and avatar is built once per repaint, not once per row.
 const refs=P.refs;
 P.refs=function(){if(this.refsRev===this.rev&&this.refsCache)return this.refsCache;this.refsRev=this.rev;return this.refsCache=refs.call(this);};
 const renderAllRev=Render.all;
 Render.all=function(...args){P.rev=(P.rev||0)+1;return renderAllRev.apply(this,args);};
 // The old viewer let anyone add and move markers on any chart; its lock (a dev setting) guards
 // the chart's own settings and levels. v44.1 wrongly applied it to markers.
 P.canEditMarkers=function(){return !!this.chart;};
 P.canEditChart=function(){return !!this.chart&&(devMode||!this.chart.locked);};
 P.mirror=function(){
  if(!this.chart)return;
  MapEditor.mapId=this.chart.id;MapEditor.levelId=this.levelId;
  if(!(MapEditor.hidden instanceof Set))MapEditor.hidden=new Set();
  MapEditor.editMode=!!(this.editing&&this.editTarget==='markers');MapEditor.showList=false;
 };
 P.levels=function(){return this.chart?Utils.mapLevelList(this.chart):[];};
 P.level=function(){return this.levels().find(l=>String(l.id)===String(this.levelId))||null;};

 // ---------------------------------------------------------------- opening
 P.open=function(id,opts={}){
  const chart=(state.maps||[]).find(m=>String(m.id)===String(id));
  if(!chart||!this.visible(chart)){App.toast?.('That chart is not available.');return;}
  // v44.4: opening another chart from this one (a place's own chart, a chart link) remembers
  // where you were, so ‹ and Back return to it instead of to the app.
  const wasOpen=this.isOpen();
  if(wasOpen&&String(this.chart.id)!==String(id)&&!opts.fromTrail){
   const c=this.map?.getCenter();
   (this.trail=this.trail||[]).push({id:this.chart.id,name:this.chart.name,levelId:this.levelId,center:c?[c.lat,c.lng]:null,zoom:this.map?.getZoom()});
   this.trail=this.trail.slice(-10);
  }else if(!wasOpen)this.trail=[];
  const opener=this.opener;
  this.closing=true;this.close(false);this.closing=false;
  if(wasOpen)this.opener=opener;
  Utils.normalizeMapLevels(chart);
  const pin=opts.pinId?(chart.pins||[]).find(p=>String(p.id)===String(opts.pinId)):null;
  this.chart=chart;
  this.levelId=String((opts.levelId&&Utils.mapLevel(chart,opts.levelId)?opts.levelId:'')||(pin?Utils.pinLevelId(chart,pin):'')||Utils.mapPrimaryLevel(chart)?.id||chart.id);
  this.read();this.history=[];this.draft=null;this.draftLayer=null;this.pinsOn=true;this.territoriesOn=true;this.movingParty=false;document.getElementById('mpShell')?.classList.remove('mpc-moving-party');
  this.mapLayers=new Set(this.categories().map(c=>c[0]));this.pinKinds=new Set(MapEditor.kindOrder);this.regionNames=true;
  this.editing=false;this.editTarget=this.canEditMarkers()?'markers':'borders';this.highlightOwner=null;this.individualBorders=false;
  const kept=views.get(chart.id);
  if(kept){if(typeof kept.territoriesOn==='boolean')this.territoriesOn=kept.territoriesOn;if(typeof kept.outlines==='boolean')this.individualBorders=kept.outlines;
   if(Array.isArray(kept.layers)){const known=new Set(this.categories().map(c=>c[0]));this.mapLayers=new Set(kept.layers.filter(k=>known.has(k)));}}
  if(!opts.restore&&!pin&&kept?.view&&String(kept.view.level)===String(this.levelId))opts={...opts,restore:{center:kept.view.center,zoom:kept.view.zoom,saved:true}};
  this.selectedId=null;this.activePin=null;this.markerFilter='all';this.territoryQuery='';this.claimSource=null;
  const saved=store.get();this.tab=this.tabs().includes(saved)?saved:'markers';this.markerQuery='';
  this.view={kind:'tab'};this.sheet='peek';
  this.focus={pinId:pin?.id||null,openInfo:!!opts.openPinInfo};
  if(!wasOpen){const a=document.activeElement;this.opener=a&&a!==document.body?{el:a,id:a.id,onclick:a.getAttribute?.('onclick')}:null;}
  this.restore=opts.restore||null;
  this.rev=(this.rev||0)+1;
  this.mirror();
  const el=document.createElement('section');el.id='mpShell';el.className='mpc';el.setAttribute('aria-label','Chart');
  el.innerHTML=`<header class="mpc-bar" id="mpBar"></header>
   <div class="mp-body"><div id="mpMap" class="mp-map" aria-label="Chart: ${esc(chart.name)}"></div>
    <div id="mpCallout" class="mpc-callout" hidden></div>
    <div id="mpPartyEdge" class="mpc-party-edge" aria-hidden="true" hidden></div>
    <aside id="mpSheet" class="mpc-sheet" aria-label="Chart details">
     <button type="button" class="mpc-handle" id="mpHandle" aria-label="Show more"><span aria-hidden="true"></span></button>
     <div class="mpc-tabs" id="mpTabs" role="tablist" aria-label="Chart sections"></div>
     <button type="button" class="mpc-peek" id="mpPeek"></button>
     <div id="mpPanel" class="mpc-panel"></div>
    </aside>
    <button type="button" id="mpExitFull" class="mpc-exit-full">Exit full screen</button>
   </div>
   <div id="mpMenu" class="mpc-menu" role="menu" hidden></div>
   <input id="mpImportFile" type="file" accept=".json,application/json" hidden>
   <div id="mpStatus" class="mp-status" role="status" hidden></div>`;
  document.body.append(el);
  document.getElementById('mapEditor')?.classList.add('active');
  this.bodyOverflow=document.body.style.overflow;document.body.style.overflow='hidden';
  document.getElementById('mpHandle').onclick=()=>this.setSheet(this.sheet==='peek'?'half':this.sheet==='half'?'full':'peek');
  document.getElementById('mpPeek').onclick=()=>this.setSheet('half');
  document.getElementById('mpExitFull').onclick=()=>this.fullView(false);
  document.getElementById('mpImportFile').onchange=async e=>{const file=e.target.files?.[0];if(!file)return;const token=this.token;try{if(file.size>2*1024*1024)throw Error('Use a border file smaller than 2 MB.');const data=JSON.parse(await file.text());if(token!==this.token)return;this.view={kind:'engine'};this.reviewImport(this.planImport(data));}catch(error){if(token===this.token)this.status(error.message||'That border file could not be read.');}finally{e.target.value='';}};
  this.bindSheetDrag();
  this.renderBar();this.renderTabs();this.renderPanel();this.setSheet('peek');
  document.getElementById('mpClose')?.focus({preventScroll:true});
  this.mount();
 };

 // The engine fills the view on every mount with an animated zoom; when returning to a chart
 // that would finish after (and undo) the restored view, so it is skipped then.
 const fitView=P.fitView;
 P.fitView=function(fill){if(fill&&this.restore)return;return fitView.call(this,fill);};
 const mount=P.mount;
 P.mount=async function(){
  // v44.4: one mount at a time; a repaint while the image loads must not start a second one.
  this.mounting=(this.mounting||0)+1;this.triedSrc=Utils.mapLevelSrc(this.chart,this.level());
  try{await mount.call(this);}finally{this.mounting--;}
  if(!this.map)return;
  this.map.zoomControl?.setPosition('topright');
  // v44.3: panning stays near the chart instead of drifting into empty space. The margin
  // is a whole chart on each side so any edge can still be lifted above the sheet.
  this.map.setMaxBounds(L.latLngBounds([[0,0],[this.h,this.w]]).pad(1));
  this.map.on('click',e=>this.mapTap(e));
  this.map.on('moveend',()=>{clearTimeout(this.viewTimer);this.viewTimer=setTimeout(()=>{if(!this.map||!this.chart||this.mounting)return;const c=this.map.getCenter();views.set(this.chart.id,{view:{center:[c.lat,c.lng],zoom:this.map.getZoom(),level:String(this.levelId)}});},400);});
  this.map.on('pm:drawstart',()=>this.hideCallout());
  // Returning to a chart: put the view back (the engine's animated fill was skipped, below).
  const r=this.restore;this.restore=null;
  // v44.27: a remembered view further out than "fill the screen" is not brought back —
  // charts open filled, as before v44.17; a closer remembered view still is.
  const fillZoom=Math.min(4,this.map.getBoundsZoom(L.latLngBounds([[0,0],[this.h,this.w]]),true));
  if(r?.saved&&Number.isFinite(r.zoom)&&r.zoom<fillZoom-0.01)this.fitView(true);
  else if(r?.center&&Number.isFinite(r.zoom))this.map.setView(r.center,r.zoom,{reset:true});
  const f=this.focus;this.focus=null;
  if(f?.pinId){this.focusPin(f.pinId,false);if(f.openInfo)setTimeout(()=>{if(this.isOpen())MapEditor.openPinInfo(f.pinId);},150);}
 };

 // ---------------------------------------------------------------- the bar
 // Re-rendering a bar or tab row keeps focus on the same control.
 const keepFocus=(host,attr,draw)=>{const a=document.activeElement,had=a&&host.contains(a)?(a.id?'#'+a.id:a.getAttribute(attr)!=null?`[${attr}="${a.getAttribute(attr)}"]`:null):null;draw();if(had)host.querySelector(had)?.focus({preventScroll:true});};
 P.renderBar=function(){const bar=document.getElementById('mpBar');if(bar)keepFocus(bar,'data-target',()=>this.drawBar());};
 P.drawBar=function(){
  const bar=document.getElementById('mpBar');if(!bar||!this.chart)return;
  const levels=this.levels(),level=this.level(),type=TYPE_LABEL[this.chart.chartType]||'Chart';
  if(this.editing){
   const markersOk=this.canEditMarkers();
   bar.className='mpc-bar mpc-editbar';
   bar.innerHTML=`<span class="mpc-edittitle">Editing ${esc(this.chart.name)}</span>${this.isPlan()?'':`<div class="mpc-seg" role="group" aria-label="What to edit"><button type="button" aria-pressed="${this.editTarget==='markers'}" data-target="markers" ${markersOk?'':'disabled'}>Markers</button><button type="button" aria-pressed="${this.editTarget==='borders'}" data-target="borders">Borders</button></div>`}<button type="button" class="mpc-done" id="mpDone">Done</button>`;
   document.getElementById('mpDone').onclick=()=>this.setEditing(false);
   bar.querySelectorAll('[data-target]').forEach(b=>b.onclick=()=>this.setEditTarget(b.dataset.target));
   return;
  }
  bar.className='mpc-bar';
  const sub=`${type}${levels.length>1?` · ${esc(level?.name||'')} ⌄`:''}`;
  const prev=(this.trail||[]).at(-1);
  bar.innerHTML=`<button type="button" class="mpc-icon mpc-back" id="mpClose" aria-label="${prev?`Back to ${esc(prev.name)}`:'Close chart'}" title="${prev?`Back to ${esc(prev.name)}`:'Close chart'}">${icon.back}</button>
   <button type="button" class="mpc-title" id="mpLevelPick" ${levels.length>1?'aria-haspopup="menu"':'tabindex="-1"'}><span class="mpc-name">${esc(this.chart.name)}</span><span class="mpc-sub">${sub}</span></button>
   <button type="button" class="mpc-icon mpc-party-btn" id="mpParty" aria-pressed="${!!this.movingParty}" aria-label="${this.movingParty?'Stop moving the party':'Move the party marker'}" title="${this.movingParty?'Stop moving the party':'Move the party marker'}">${icon.party}</button>
   ${!this.isPlan()&&this.currentItems().length?`<button type="button" class="mpc-icon mpc-borders-btn" id="mpBordersToggle" aria-pressed="${!!this.territoriesOn}" aria-label="${this.territoriesOn?'Hide territories':'Show territories'}" title="${this.territoriesOn?'Hide territories':'Show territories'}">${icon.borders}</button>`:''}
   <button type="button" class="mpc-icon" id="mpMore" aria-haspopup="menu" aria-label="More chart actions">${icon.more}</button>`;
  document.getElementById('mpClose').onclick=()=>this.back();
  document.getElementById('mpParty').onclick=()=>this.toggleMoveParty();
  document.getElementById('mpBordersToggle')?.addEventListener('click',()=>this.toggleTerritories());
  document.getElementById('mpMore').onclick=e=>{e.stopPropagation();this.toggleMenu('more');};
  document.getElementById('mpLevelPick').onclick=e=>{if(levels.length<2)return;e.stopPropagation();this.toggleMenu('levels');};
 };

 P.toggleMenu=function(kind){
  const menu=document.getElementById('mpMenu');if(!menu)return;
  if(!menu.hidden&&menu.dataset.kind===kind){menu.hidden=true;return;}
  const items=[];
  if(kind==='levels'){
   this.levels().forEach(l=>{const n=(this.chart.pins||[]).filter(p=>Utils.pinLevelId(this.chart,p)===String(l.id)&&(!Utils.canViewMapPin||Utils.canViewMapPin(this.chart,p))).length;items.push([`<span class="mpc-tick" aria-hidden="true">${String(l.id)===String(this.levelId)?'✓':''}</span>${esc(l.name)} <small>${n}</small>`,()=>this.setLevel(l.id),String(l.id)===String(this.levelId)]);});
   if(this.canEditChart())items.push(['Manage levels',()=>Forms.mapLevels(this.chart.id)]);
  }else{
   const gallery=MapEditor.locationGalleryForMap?.();
   const conn=Utils.codexConnectionData?.({type:'map',id:this.chart.id});
   items.push([this.isPlan()?'Edit markers':'Edit markers and borders',()=>this.setEditing(true,this.isPlan()?'markers':this.editTarget)]);
   if(gallery)items.push([`Location views <small>${gallery.photos.length}</small>`,()=>MapEditor.openLocationViews()]);
   if(conn?.categories?.length)items.push(['Connections',()=>App.openCodexConnections('map',this.chart.id)]);
   if(!this.isPlan())items.push(['Territory history',()=>{this.view={kind:'engine'};this.showHistory();this.setSheet('half');}]);
   const party=this.partyHere();
   if(party)items.push(['Go to the party',()=>this.focusParty()]);
   if(party)items.push(['Remove the party marker',()=>this.saveParty(null)]);
   items.push(['Fit the chart',()=>this.fitView(false)]);
   items.push(['Full screen',()=>this.fullView(true)]);
   if(!this.isPlan())items.push(['Export borders',()=>this.export()]);
   if(this.canImport()&&!this.isPlan())items.push(['Import borders',()=>{if(this.draft)return this.status('Save or cancel your draft before importing.');document.getElementById('mpImportFile').click();}]);
   if(this.canEditChart())items.push(['Chart settings',()=>Forms.map(this.chart.id)]);
  }
  menu.dataset.kind=kind;
  menu.innerHTML=items.map(([label,,on],i)=>`<button type="button" role="menuitem" data-i="${i}"${on?' aria-current="true"':''}>${label}</button>`).join('');
  menu.querySelectorAll('[data-i]').forEach(b=>b.onclick=()=>{menu.hidden=true;items[+b.dataset.i][1]();});
  menu.classList.toggle('mpc-menu-levels',kind==='levels');
  menu.hidden=false;menu.querySelector('button')?.focus({preventScroll:true});
 };
 document.addEventListener('pointerdown',e=>{const menu=document.getElementById('mpMenu');if(menu&&!menu.hidden&&!e.target.closest('#mpMenu,#mpMore,#mpLevelPick'))menu.hidden=true;},true);
 document.addEventListener('keydown',e=>{if(e.key!=='Escape')return;const menu=document.getElementById('mpMenu');if(menu&&!menu.hidden){menu.hidden=true;e.stopPropagation();}},true);
 // v44.3: Escape steps out one layer (callout, draft, editing, record), like Back, but leaves the chart open.
 document.addEventListener('keydown',e=>{
  if(e.key!=='Escape'||!P.isOpen()||e.defaultPrevented)return;
  if(document.querySelector('#modalBackdrop.active, .modal-backdrop.active'))return;
  const callout=document.getElementById('mpCallout');
  if(callout&&!callout.hidden){P.hideCallout();return;}
  if(P.draft){P.cancel();return;}
  if(P.movingParty){P.toggleMoveParty(false);return;}
  if(P.editing){P.setEditing(false);return;}
  if(P.view.kind!=='tab'){P.view={kind:'tab'};P.selectedId=null;P.renderTabs();P.renderPanel();}
 });

 P.setLevel=function(levelId){
  if(!this.chart||String(levelId)===String(this.levelId))return;
  if(this.draft)return this.status('Save or cancel the border first.');
  this.levelId=String(levelId);this.mirror();this.hideCallout();this.selectedId=null;this.activePin=null;
  App.haptic?.('tick');
  this.view={kind:'tab'};this.renderBar();this.renderTabs();this.renderPanel();this.mount();
 };

 // ---------------------------------------------------------------- the sheet
 P.setSheet=function(state){
  this.sheet=['peek','half','full'].includes(state)?state:'peek';
  const shell=document.getElementById('mpShell');if(!shell)return;
  shell.dataset.sheet=this.sheet;
  const h=document.getElementById('mpHandle');if(h)h.setAttribute('aria-label',this.sheet==='full'?'Show less':'Show more');
  requestAnimationFrame(()=>this.map?.invalidateSize({pan:false}));
 };
 // How much of the chart the sheet covers on a phone (the marker sheet opens at half).
 P.sheetCover=function(){
  if(!narrow())return 0;const shell=document.getElementById('mpShell');if(!shell)return 0;
  return this.sheet==='peek'?(document.getElementById('mpSheet')?.offsetHeight||0):Math.round(shell.clientHeight*.52);
 };
 P.panel=function(show){if(show)this.setSheet(this.sheet==='full'?'full':'half');else if(narrow())this.setSheet('peek');};
 P.bindSheetDrag=function(){
  const handle=document.getElementById('mpHandle'),sheet=document.getElementById('mpSheet');if(!handle||!sheet)return;
  let start=null;
  handle.addEventListener('pointerdown',e=>{if(!narrow())return;start={y:e.clientY,h:sheet.getBoundingClientRect().height,moved:false};try{handle.setPointerCapture(e.pointerId);}catch{}});
  handle.addEventListener('pointermove',e=>{if(!start)return;const dy=start.y-e.clientY;if(Math.abs(dy)>6)start.moved=true;if(start.moved)sheet.style.height=Math.max(96,start.h+dy)+'px';});
  const end=e=>{if(!start)return;const moved=start.moved,dy=start.y-e.clientY;start=null;sheet.style.height='';if(!moved)return;
   const order=['peek','half','full'],i=order.indexOf(this.sheet);
   this.setSheet(dy>60?order[Math.min(2,i+1+(dy>260?1:0))]:dy<-60?order[Math.max(0,i-1-(dy<-260?1:0))]:this.sheet);
   handle.dataset.dragged='1';setTimeout(()=>delete handle.dataset.dragged,0);};
  handle.addEventListener('pointerup',end);handle.addEventListener('pointercancel',end);
  handle.addEventListener('click',e=>{if(handle.dataset.dragged){e.stopImmediatePropagation();}},true);
 };

 P.counts=function(){
  const items=this.currentItems(),owners=new Set(items.map(t=>this.owner(t)).filter(Boolean));
  return {markers:this.visiblePins().length,people:this.peopleCount(),territories:items.length,factions:owners.size,contested:items.filter(t=>t.status==='Contested').length};
 };
 P.renderTabs=function(){const host=document.getElementById('mpTabs');if(host)keepFocus(host,'data-tab',()=>this.drawTabs());};
 P.drawTabs=function(){
  const host=document.getElementById('mpTabs');if(!host||!this.chart)return;
  const c=this.counts(),label={markers:'Markers',people:'People',territories:'Territories',factions:'Factions',layers:'Layers'};
  host.hidden=!!this.editing;
  host.innerHTML=this.tabs().map(k=>`<button type="button" role="tab" id="mpTab-${k}" aria-selected="${this.tab===k&&this.view.kind==='tab'}" data-tab="${k}">${label[k]}${k==='layers'?'':` <span class="mpc-count">${c[k]}</span>`}</button>`).join('');
  host.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{
   if(this.draft)return this.status('Save or cancel the border first.');
   this.tab=b.dataset.tab;store.set(this.tab);this.view={kind:'tab'};this.renderTabs();this.renderPanel();if(this.sheet==='peek')this.setSheet('half');
  });
  const peek=document.getElementById('mpPeek');
  if(peek){
   const owners=[...new Set(this.currentItems().map(t=>this.owner(t)).filter(Boolean))].slice(0,3);
   const dots=owners.map(o=>`<span class="mpc-dot" style="background:${esc(this.colour({controller:o}))}"></span>`).join('');
   const bits=[`${c.markers} ${c.markers===1?'marker':'markers'}`];if(!this.isPlan())bits.push(`${c.territories} ${c.territories===1?'territory':'territories'}`);
   if(c.contested)bits.push(`${c.contested} contested`);
   peek.innerHTML=`<span class="mpc-dots">${dots}</span><span class="mpc-peek-text">${bits.join(' · ')}</span><span class="mpc-peek-more">Pull up ↑</span>`;
  }
 };

 // list() is what the engine calls to "go back": render the current tab.
 P.list=function(){
  if(!document.getElementById('mpPanel'))return;
  if(this.view?.kind!=='tab'&&this.view?.kind!=='edit')this.view={kind:'tab'};
  this.renderTabs();this.renderPanel();
 };
 P.renderPanel=function(){
  const panel=document.getElementById('mpPanel');if(!panel||!this.chart)return;
  if(this.view.kind!=='territory'&&this.highlightedTerritory)this.highlightTerritory(null);
  panel.classList.remove('mp-empty');
  if(this.editing&&!this.draft&&this.view.kind!=='territory'&&this.view.kind!=='engine'){panel.innerHTML=this.editPanel();this.bindEditPanel(panel);return;}
  if(this.view.kind==='territory')return this.inspect(this.view.id);
  if(this.view.kind==='marker')return this.markerSheet(this.view.id);
  if(this.view.kind==='engine')return;
  const html={markers:()=>this.markersTab(),people:()=>this.peopleTab(),territories:()=>this.territoriesTab(),factions:()=>this.factionsTab(),layers:()=>this.layersTab()}[this.tab]();
  panel.innerHTML=html;panel.setAttribute('role','tabpanel');panel.setAttribute('aria-labelledby','mpTab-'+this.tab);
  this.bindTab(panel);panel.scrollTop=0;
  if(this.tab==='people'&&this.peopleFocus){const g=[...panel.querySelectorAll('[data-people-place]')].find(x=>x.dataset.peoplePlace===this.peopleFocus);this.peopleFocus=null;if(g)panel.scrollTop=g.offsetTop-panel.offsetTop-8;}
 };

 // ---------------------------------------------------------------- the party
 // v44.14 (Alex): a red marker for where the party is, kept on the chart
 // (`chart.party = {x, y, levelId, at, by}`), unlike any other marker. The flag
 // in the bar starts moving it: tap the chart (or drag the marker) to put it
 // down. Anyone signed in can move it.
 P.chartRecord=function(){return (state.maps||[]).find(m=>String(m.id)===String(this.chart?.id));};
 P.partyHere=function(){
  const p=this.chartRecord()?.party;if(!p||!Number.isFinite(+p.x)||!Number.isFinite(+p.y))return null;
  const lv=String(p.levelId||this.chart.primaryLevelId||this.levels()[0]?.id||'');
  return this.levels().length>1&&lv&&lv!==String(this.levelId)?null:p;
 };
 P.paintParty=function(){
  this.partyMarker?.remove();this.partyMarker=null;
  const p=this.partyHere();if(!this.map||!p){const e=document.getElementById('mpPartyEdge');if(e)e.hidden=true;return;}
  const html=`<div class="mpc-party${this.movingParty?' is-moving':''}"><span class="mpc-party-ring" aria-hidden="true"></span><span class="mpc-party-flag">${icon.party}</span><span class="mpc-party-label">The party</span></div>`;
  const m=L.marker(this.toLeaflet(+p.x,+p.y,this.w,this.h),{icon:L.divIcon({className:'mpc-party-icon',iconSize:[44,44],iconAnchor:[22,22],html}),zIndexOffset:5000,draggable:false,interactive:false,keyboard:false,title:'The party',alt:'The party'});
  // v44.18: the marker never takes a touch; taps go through to what is beneath. Only the bar's flag moves it.
  m.addTo(this.map);this.partyMarker=m;
  // v44.15: off screen, a red half-disc peeks in from the edge on the party's side.
  // v44.22: a new map (another chart, a level, a picture reloading) needs binding too; binding only once is
  // why the mark sometimes never appeared until a refresh.
  if(this.partyEdgeBound!==this.map){const map=this.map;this.partyEdgeBound=map;map.on('move zoom resize',()=>{if(this.map===map)this.placePartyEdge();});}
  this.placePartyEdge();
 };
 // v44.21: two bars, one on the top or bottom edge and one on a side. Each is as long as
 // the party is far off that way, relative to the other, so straight above is one bar,
 // a corner is an L, and swinging round one bar shrinks as the other grows — no jump.
 P.placePartyEdge=function(){
  const edge=document.getElementById('mpPartyEdge'),p=this.partyHere();
  if(!edge)return;if(!this.map||!p||this.partyEdgeBound!==this.map){edge.hidden=true;return;}
  const size=this.map.getSize(),pt=this.map.latLngToContainerPoint(this.toLeaflet(+p.x,+p.y,this.w,this.h));
  const W=size.x,H=size.y-(narrow()?(document.getElementById('mpSheet')?.offsetHeight||0):0);
  const ox=pt.x<0?-pt.x:pt.x>W?pt.x-W:0,oy=pt.y<0?-pt.y:pt.y>H?pt.y-H:0;
  if(!ox&&!oy){edge.hidden=true;return;}
  if(!edge.firstChild)edge.innerHTML='<span class="mpc-edge-h"></span><span class="mpc-edge-v"></span>';
  const LEN=40,T=4,most=Math.max(ox,oy),cx=Math.min(W,Math.max(0,pt.x)),cy=Math.min(H,Math.max(0,pt.y));
  // along an edge, the bar is centred on the party but kept inside the view (so in a corner it starts at the corner)
  const span=(c,len,max)=>Math.min(max-len,Math.max(0,c-len/2));
  const h=edge.querySelector('.mpc-edge-h'),v=edge.querySelector('.mpc-edge-v');
  const lh=oy?LEN*Math.min(1,oy/most):0,lv=ox?LEN*Math.min(1,ox/most):0;
  edge.hidden=false;edge.dataset.side=ox>=oy?(pt.x<0?'left':'right'):(pt.y<0?'top':'bottom');
  Object.assign(h.style,{display:lh>1?'block':'none',width:lh+'px',height:T+'px',left:span(cx,lh,W)+'px',top:(pt.y<0?0:H-T)+'px'});
  Object.assign(v.style,{display:lv>1?'block':'none',width:T+'px',height:lv+'px',top:span(cy,lv,H)+'px',left:(pt.x<0?0:W-T)+'px'});
 };
 // The sheet covers part of the chart; when it moves, so does what counts as off screen.
 const setSheetParty=P.setSheet;
 P.setSheet=function(...a){const out=setSheetParty.apply(this,a);setTimeout(()=>this.placePartyEdge?.(),260);return out;};
 P.toggleMoveParty=function(on=!this.movingParty){
  if(this.draft)return this.status('Save or cancel the border first.');
  if(on&&!state.settings.playerName&&!App.isDM())return this.status('Choose who you are first.');
  this.movingParty=on;this.hideCallout();
  document.getElementById('mpShell')?.classList.toggle('mpc-moving-party',on);
  this.renderBar();this.paintParty();
  if(on){if(narrow())this.setSheet('peek');this.status('Tap the chart where the party is.');}
  else this.status('');
 };
 P.placeParty=function(latlng){
  const [x,y]=this.fromLeaflet(latlng,this.w,this.h);
  if(!(x>=0&&x<=1&&y>=0&&y<=1))return this.status('Put the party on the chart itself.');
  this.saveParty({x:Math.round(x*1e5)/1e5,y:Math.round(y*1e5)/1e5,levelId:String(this.levelId||''),at:new Date().toISOString(),by:state.settings.playerName||''});
 };
 P.saveParty=async function(next){
  const rec=this.chartRecord();if(!rec)return;
  if(next)rec.party=next;else delete rec.party;
  this.movingParty=false;document.getElementById('mpShell')?.classList.remove('mpc-moving-party');
  await Actions.commit(next?'Moved the party':'Removed the party marker',{chart:rec.name||''});
  this.status('');App.toast(next?'Party moved.':'Party marker removed.');
  if(this.isOpen()){this.renderBar();this.paintParty();}
 };
 P.focusParty=function(){
  const p=this.partyHere();if(!p||!this.map)return;
  const z=Math.max(this.map.getZoom(),this.map.getBoundsZoom(L.latLngBounds([[0,0],[this.h,this.w]]))+1.5);
  let target=L.latLng(this.toLeaflet(+p.x,+p.y,this.w,this.h));const cover=this.sheetCover();
  if(cover)target=this.map.unproject(this.map.project(target,z).add([0,cover/2]),z);
  this.map.setView(target,z,{animate:!window.matchMedia('(prefers-reduced-motion: reduce)').matches});
 };
 // While moving the party, a tap on a border or a marker puts the party there instead of opening it.
 // (the guards sit at the top of P.inspect and P.pinInfo, below, which replace earlier ones)
 P.toggleTerritories=function(){
  this.territoriesOn=!this.territoriesOn;this.paintTerritories();this.renderBar();this.saveViewSettings();
  if(this.view?.kind==='tab'&&this.tab==='layers')this.renderPanel();
  this.status(this.territoriesOn?'Territories shown.':'Territories hidden.');
 };

 // ---------------------------------------------------------------- people tab
 // v44.13 (Alex: "viewing the people who live at a place is pretty important
 // and it's hidden away"). Everyone whose location is this chart's own place,
 // then each marker's place, with faces; a marker's sheet shows them too.
 P.peopleOf=function(place){
  const key=place&&Utils.locationKey(place.name);if(!key)return [];
  const vis=r=>!Utils.canViewSecret||Utils.canViewSecret(r);
  return (state.npcs||[]).filter(n=>vis(n)&&Utils.locationKey(n.location)===key)
   .sort((a,b)=>((a.status==='Dead')-(b.status==='Dead'))||String(a.name||'').localeCompare(String(b.name||'')));
 };
 P.peopleGroups=function(){
  if(!this.chart)return [];
  const seen=new Set(),out=[];
  const add=(place,pin)=>{if(!place||seen.has(String(place.id)))return;seen.add(String(place.id));const people=this.peopleOf(place);if(people.length)out.push({place,pin,people});};
  add(this.placeFor({label:this.chart.name}),null);
  this.visiblePins().map(p=>({p,place:this.placeFor(p)})).filter(x=>x.place)
   .sort((a,b)=>a.place.name.localeCompare(b.place.name)).forEach(x=>add(x.place,x.p));
  return out;
 };
 P.peopleCount=function(){return new Set(this.peopleGroups().flatMap(g=>g.people.map(n=>String(n.id)))).size;};
 P.personFace=function(n,cls='mpc-face'){
  const src=Utils.safeImageUrl(ImageCache.resolve('npcs',n)||'');
  return `<span class="${cls}${n.status==='Dead'?' is-dead':''}" aria-hidden="true">${src?`<img src="${esc(src)}" alt="" loading="lazy" decoding="async">`:esc((n.name||'?').trim().charAt(0).toUpperCase())}</span>`;
 };
 P.personRow=function(n){
  const dead=n.status==='Dead',sub=[n.job,n.race].filter(Boolean).join(' · ');
  const tag=dead?'Dead':(n.attitude||'');
  const cls=tag?(Utils.attitudeChipClass?Utils.attitudeChipClass(n.attitude,dead):''):'';
  return `<button type="button" class="mpc-row mpc-person" data-npc="${esc(n.id)}">${this.personFace(n)}<span class="mpc-row-text"><span class="mpc-row-name">${esc(n.name||'Unnamed')}${n.secret===true?' <span class="mpc-secret">DM only</span>':''}</span>${sub?`<span class="mpc-row-sub">${esc(sub)}</span>`:''}</span>${tag?`<span class="chip mpc-tag ${esc(cls)}">${esc(tag)}</span>`:''}<span class="mpc-chev" aria-hidden="true">${icon.chev}</span></button>`;
 };
 P.peopleTab=function(){
  const groups=this.peopleGroups(),q=Utils.locationKey(this.peopleQuery||'');
  if(!groups.length)return '<p class="mpc-note">No one in the Codex lives at a place on this chart yet. Set a person\'s location to one of its places and they appear here.</p>';
  const total=this.peopleCount(),match=n=>!q||Utils.locationKey([n.name,n.job,n.race,n.attitude].join(' ')).includes(q);
  const find=total>=8?`<label class="mpc-search"><input type="search" id="mpPeopleFind" placeholder="Search ${total} people" aria-label="Search people" value="${esc(this.peopleQuery||'')}"></label>`:'';
  const body=groups.map(g=>{const list=g.people.filter(match);if(!list.length)return '';
   return `<section class="mpc-people-group" data-people-place="${esc(g.place.id)}"><h3 class="mpc-group-h"><button type="button" class="mpc-link" data-place="${esc(g.place.id)}">${esc(g.place.name)} ›</button><span class="mpc-count">${list.length}</span></h3><div class="mpc-list">${list.map(n=>this.personRow(n)).join('')}</div></section>`;}).join('');
  return find+(body||'<p class="mpc-note">No one matches.</p>');
 };
 P.showPeople=function(placeId){this.tab='people';this.peopleFocus=String(placeId||'');this.view={kind:'tab'};this.renderTabs();this.renderPanel();if(this.sheet!=='full')this.setSheet('half');};

 // ---------------------------------------------------------------- markers tab
 P.placeFor=function(p){const key=Utils.locationKey(Utils.tidyLocation(p.label||''));return key?(state.locations||[]).find(l=>Utils.locationKey(l.name)===key&&(!Utils.canViewSecret||Utils.canViewSecret(l))):null;};
 P.placeCounts=function(name){
  const key=Utils.locationKey(name);if(!key)return {npcs:0,quests:0};
  const vis=r=>!Utils.canViewSecret||Utils.canViewSecret(r);
  return {npcs:(state.npcs||[]).filter(n=>vis(n)&&Utils.locationKey(n.location)===key).length,quests:(state.quests||[]).filter(q=>vis(q)&&Utils.locationKey(q.location)===key&&!['Completed','Failed'].includes(q.status)).length};
 };
 P.markerSub=function(p){
  const kind=Utils.normalizeMapPinKind(p.kind,this.chart.chartType),meta=MapEditor.kindMeta(kind),place=this.placeFor(p),bits=[meta.label];
  if(place){const c=this.placeCounts(place.name);if(c.npcs)bits.push(`${c.npcs} ${c.npcs===1?'NPC':'NPCs'}`);if(c.quests)bits.push(`${c.quests} ${c.quests===1?'quest':'quests'}`);}
  else if(['port','region'].includes(kind))bits.push('no Codex entry');
  return bits.join(' · ').replace(/ · (\d)/,' · $1');
 };
 P.pinTile=function(p){
  const kind=Utils.normalizeMapPinKind(p.kind,this.chart.chartType),meta=MapEditor.kindMeta(kind),place=this.placeFor(p);
  const src=place?Utils.safeImageUrl(CodexEntries.image('location',place,'connection')||''):'';
  return `<span class="mpc-tile">${src?`<img src="${esc(src)}" alt="" loading="lazy" decoding="async" onerror="this.remove()">`:''}<span class="mpc-kind-dot" style="background:${esc(meta.color)}"></span></span>`;
 };
 P.markerGroupKey=function(p){return Utils.normalizeMapPinKind(p.kind,this.chart.chartType)+'|'+String(p.label||'').trim().toLocaleLowerCase();};
 P.markersTab=function(){
  const pins=this.visiblePins(),counts={};pins.forEach(p=>{const c=catOf(p);counts[c]=(counts[c]||0)+1;});
  const f=this.markerFilter in counts?this.markerFilter:'all';this.markerFilter=f;
  const q=(this.markerQuery||'').trim().toLocaleLowerCase();
  const shown=pins.filter(p=>(f==='all'||catOf(p)===f)&&(!q||[p.label,this.markerSub(p),p.note].join(' ').toLocaleLowerCase().includes(q))).sort((a,b)=>String(a.label||'').localeCompare(String(b.label||''),undefined,{sensitivity:'base'}));
  const chips=`<div class="mpc-chips" role="group" aria-label="Filter markers"><button type="button" class="mpc-chip" aria-pressed="${f==='all'}" data-filter="all">All <span>${pins.length}</span></button>${this.categories().filter(([k])=>counts[k]).map(([k,label])=>`<button type="button" class="mpc-chip" aria-pressed="${f===k}" data-filter="${k}">${label} <span>${counts[k]}</span></button>`).join('')}</div>`;
  const row=(p,child)=>`<button type="button" class="mpc-row${child?' is-child':''}" data-pin="${esc(p.id)}">${this.pinTile(p)}<span class="mpc-row-text"><span class="mpc-row-name">${esc(p.label||'Unnamed marker')}</span><span class="mpc-row-sub">${esc(this.markerSub(p))}</span></span><span class="mpc-chev" aria-hidden="true">${icon.chev}</span></button>`;
  // v44.6: markers that share a name and kind (twelve ballistae) are one row, opened to list them.
  const groups=new Map();shown.forEach(p=>{const k=this.markerGroupKey(p);groups.set(k,[...(groups.get(k)||[]),p]);});
  this.openGroups=this.openGroups||new Set();
  const rows=[...groups.entries()].map(([k,list])=>{
   if(list.length<2)return row(list[0]);
   const p=list[0],open=this.openGroups.has(k),meta=MapEditor.kindMeta(Utils.normalizeMapPinKind(p.kind,this.chart.chartType));
   return `<button type="button" class="mpc-row mpc-group" data-group="${esc(k)}" aria-expanded="${open}">${this.pinTile(p)}<span class="mpc-row-text"><span class="mpc-row-name">${esc(p.label||'Unnamed marker')} <span class="mpc-group-n">×${list.length}</span></span><span class="mpc-row-sub">${esc(meta.label)} · ${list.length} on this ${this.isPlan()?'plan':'chart'}</span></span><span class="mpc-chev mpc-group-chev" aria-hidden="true">${icon.chev}</span></button>`+(open?`<div class="mpc-group-list">${list.map(x=>row(x,true)).join('')}</div>`:'');
  }).join('');
  const empty=`<p class="mpc-empty">No markers on ${this.levels().length>1?esc(this.level()?.name||'this level'):'this chart'} yet.${this.canEditMarkers()?' Choose ⋯ › Edit, then tap the chart to add one.':''}</p>`;
  const search=pins.length>5?`<div class="mpc-search"><input id="mpMarkerFind" type="search" placeholder="Search markers" aria-label="Search markers" value="${esc(this.markerQuery||'')}"></div>`:'';
  return search+(pins.length>1?chips:'')+`<div class="mpc-list">${rows||(q?'<p class="mpc-empty">No markers match.</p>':empty)}</div>`;
 };

 // ---------------------------------------------------------------- territories tab
 P.ownerText=function(t){
  const bits=[];if(t.ruler)bits.push('Ruled by '+this.referenceLabel(t.ruler));
  if(t.controller&&t.controller!==t.ruler)bits.push((t.status==='Occupied'?'occupied by ':'held by ')+this.referenceLabel(t.controller));
  return bits.join(' · ')||'Unclaimed';
 };
 P.territoriesTab=function(){
  const all=this.currentItems(),q=this.territoryQuery.trim().toLocaleLowerCase();
  const rows=all.filter(t=>!q||[t.name,t.status,this.ownerText(t)].join(' ').toLocaleLowerCase().includes(q)).sort((a,b)=>a.name.localeCompare(b.name));
  const search=all.length>5?`<div class="mpc-search"><input id="mpTerritoryFind" type="search" placeholder="Search territories, rulers" aria-label="Search territories" value="${esc(this.territoryQuery)}"></div>`:'';
  const list=rows.map(t=>`<button type="button" class="mpc-row" data-territory="${esc(t.id)}"><span class="mpc-tile mpc-swatch" style="background:${esc(this.colour(t))}"></span><span class="mpc-row-text"><span class="mpc-row-name">${esc(t.name)}${t.secret?' <span class="mpc-secret">DM only</span>':''}</span><span class="mpc-row-sub">${esc(this.ownerText(t))}</span></span><span class="rs-chip mpc-tag${TONE[t.status]?` rs-chip-${TONE[t.status]}`:''}">${esc(t.status)}</span></button>`).join('');
  const empty=all.length?'<p class="mpc-empty">No territories match.</p>':`<p class="mpc-empty">No borders on this chart yet.</p><button type="button" class="mpc-primary" id="mpStartDraw">Draw a territory</button>`;
  return search+`<div class="mpc-list">${list||empty}</div>`;
 };

 // ---------------------------------------------------------------- factions tab
 P.avatar=function(value,size=''){
  const ref=this.refs().find(r=>r.value===value),name=this.referenceLabel(value);
  const record=ref?CodexEntries.get(ref.type,ref.id):null,src=record?Utils.safeImageUrl(CodexEntries.image(ref.type,record,'connection')||''):'';
  return `<span class="mpc-avatar${size?' mpc-avatar-'+size:''}" style="--owner:${esc(this.colour({controller:value}))}"><span aria-hidden="true">${esc(initials(name))}</span>${src?`<img src="${esc(src)}" alt="" loading="lazy" decoding="async" onerror="this.remove()">`:''}</span>`;
 };
 P.factionsTab=function(){
  const groups=new Map();this.currentItems().forEach(t=>{const o=this.owner(t);if(!o)return;if(!groups.has(o))groups.set(o,[]);groups.get(o).push(t);});
  const refs=this.refs();
  const sorted=[...groups].sort((a,b)=>b[1].length-a[1].length||this.referenceLabel(a[0]).localeCompare(this.referenceLabel(b[0])));
  this.factionKeys=sorted.map(([o])=>o);
  const rows=sorted.map(([o,rows],i)=>{
   const ref=refs.find(r=>r.value===o),on=this.highlightOwner===o;
   return `<div class="mpc-faction${on?' is-on':''}"><button type="button" class="mpc-row" data-owner="${i}" aria-pressed="${on}">${this.avatar(o)}<span class="mpc-row-text"><span class="mpc-row-name">${esc(this.referenceLabel(o))}</span><span class="mpc-row-sub">${esc(ref?.label||'Owner')} · ${rows.length} ${rows.length===1?'territory':'territories'}</span></span>${on?'<span class="rs-chip rs-chip-lead mpc-tag">Showing</span>':''}</button>${ref?`<label class="mpc-colour" title="Colour for ${esc(this.referenceLabel(o))}"><span class="mpc-colour-swatch" style="background:${esc(this.colour(rows[0]))}" aria-hidden="true"></span><input type="color" data-colour="${i}" value="${esc(this.colour(rows[0]))}" aria-label="Colour for ${esc(this.referenceLabel(o))}"></label>`:''}</div>`;
  }).join('');
  const unclaimed=this.currentItems().filter(t=>!this.owner(t)).length;
  return `<div class="mpc-list">${rows||'<p class="mpc-empty">No territory has a ruler or holder yet. Edit a territory to name one.</p>'}</div>${unclaimed?`<p class="mpc-note">${unclaimed} unclaimed ${unclaimed===1?'territory':'territories'}.</p>`:''}${rows?`<div class="mpc-actions"><button type="button" class="mpc-quiet" id="mpAllOwners" ${this.highlightOwner===null?'disabled':''}>Show all owners</button></div><p class="mpc-note">Tap an owner to pick out their lands. A colour applies on every chart.</p>`:''}`;
 };
 P.legend=function(){if(this.view?.kind==='tab'&&this.tab==='factions'&&!this.editing)this.renderPanel();this.renderTabs();};

 // ---------------------------------------------------------------- layers tab
 P.layersTab=function(){
  const pins=this.visiblePins(),counts={};pins.forEach(p=>{const c=catOf(p);counts[c]=(counts[c]||0)+1;});
  const chip=(key,label,on,count)=>`<button type="button" class="mpc-chip" aria-pressed="${on}" data-layer="${key}">${label}${count!=null?` <span>${count}</span>`:''}</button>`;
  const views=[['places','Places only'],['borders','Borders only'],['all','Everything']];
  const markerChips=this.categories().filter(([k])=>counts[k]).map(([k,label])=>chip(k,k==='islands'?'Island names':label,this.mapLayers.has(k),counts[k])).join('');
  if(this.isPlan())return `<h3 class="mpc-h">Show</h3><div class="mpc-chips mpc-wrap">${markerChips||'<p class="mpc-empty">No markers on this plan yet.</p>'}</div><p class="mpc-note">Repeated names (twelve ballistae) appear as you zoom in. Tap a marker to see what it is; hold it to open the facility.</p>`;
  return `<h3 class="mpc-h">Show</h3><div class="mpc-chips mpc-wrap">${chip('territories','Territories',this.territoriesOn,this.currentItems().length)}${markerChips}${chip('outlines','Outline each territory',this.individualBorders)}</div>
   <h3 class="mpc-h">Quick views</h3><div class="mpc-chips mpc-wrap">${views.map(([k,l])=>`<button type="button" class="mpc-chip" data-view="${k}">${l}</button>`).join('')}</div>
   <p class="mpc-note">Names that would overlap appear as you zoom in. Tap a marker to see what it is; hold it to open the place.</p>`;
 };
 P.pinFilters=function(){if(this.view?.kind==='tab'&&this.tab==='layers')this.renderPanel();};

 P.bindTab=function(panel){
  panel.querySelectorAll('[data-filter]').forEach(b=>b.onclick=()=>{this.markerFilter=b.dataset.filter;this.renderPanel();});
  panel.querySelectorAll('[data-group]').forEach(b=>b.onclick=()=>{const k=b.dataset.group,s=this.openGroups;if(s.has(k))s.delete(k);else s.add(k);this.renderPanel();[...document.querySelectorAll('#mpPanel [data-group]')].find(x=>x.dataset.group===k)?.focus({preventScroll:true});});
  panel.querySelectorAll('[data-pin]').forEach(b=>b.onclick=()=>{if(this.sheet==='full')this.setSheet('half');this.focusPin(b.dataset.pin);this.markerSheet(b.dataset.pin);});
  panel.querySelectorAll('[data-territory]').forEach(b=>b.onclick=()=>this.inspect(b.dataset.territory,true));
  panel.querySelectorAll('[data-npc]').forEach(b=>b.onclick=()=>App.openNpc(b.dataset.npc));
  panel.querySelectorAll('.mpc-people-group [data-place]').forEach(b=>b.onclick=()=>App.openLocation(b.dataset.place));
  const pfind=panel.querySelector('#mpPeopleFind');
  if(pfind)pfind.oninput=()=>{this.peopleQuery=pfind.value;const pos=pfind.selectionStart;this.renderPanel();const f=document.getElementById('mpPeopleFind');f?.focus();try{f?.setSelectionRange(pos,pos);}catch{}};
  const find=panel.querySelector('#mpTerritoryFind');
  if(find)find.oninput=()=>{this.territoryQuery=find.value;const pos=find.selectionStart;this.renderPanel();const f=document.getElementById('mpTerritoryFind');f?.focus();try{f?.setSelectionRange(pos,pos);}catch{}};
  const mfind=panel.querySelector('#mpMarkerFind');
  if(mfind)mfind.oninput=()=>{this.markerQuery=mfind.value;const pos=mfind.selectionStart;this.renderPanel();const f=document.getElementById('mpMarkerFind');f?.focus();try{f?.setSelectionRange(pos,pos);}catch{}};
  // A mouse wheel scrolls a chip row sideways (a trackpad already can).
  panel.querySelectorAll('.mpc-chips').forEach(row=>row.addEventListener('wheel',e=>{if(row.scrollWidth<=row.clientWidth||Math.abs(e.deltaX)>Math.abs(e.deltaY))return;row.scrollLeft+=e.deltaY;e.preventDefault();},{passive:false}));
  panel.querySelector('#mpStartDraw')?.addEventListener('click',()=>{this.setEditing(true,'borders');this.draw();});
  panel.querySelectorAll('[data-owner]').forEach(b=>b.onclick=()=>{const o=this.factionKeys[+b.dataset.owner];this.highlightOwner=this.highlightOwner===o?null:o;this.paintTerritories();this.renderPanel();});
  panel.querySelectorAll('[data-colour]').forEach(input=>input.onchange=()=>{if(this.draft)return;const o=this.factionKeys[+input.dataset.colour];this.commit(this.items,'Faction colour updated on every chart.',{...this.ownerColours,[o]:input.value});});
  panel.querySelector('#mpAllOwners')?.addEventListener('click',()=>{this.highlightOwner=null;this.paintTerritories();this.renderPanel();});
  panel.querySelectorAll('[data-layer]').forEach(b=>b.onclick=()=>{
   const k=b.dataset.layer;
   if(k==='territories'){this.territoriesOn=!this.territoriesOn;this.paintTerritories();this.renderBar();}
   else if(k==='outlines'){this.individualBorders=!this.individualBorders;this.paintTerritories();}
   else{if(this.mapLayers.has(k))this.mapLayers.delete(k);else this.mapLayers.add(k);this.paintPins();}
   this.saveViewSettings();this.renderPanel();
  });
  panel.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>{
   const v=b.dataset.view;
   const all=this.categories().map(c=>c[0]);
   if(v==='places'){this.mapLayers=new Set(this.chart.chartType==='world'?['islands','settlements','holdings']:all);this.territoriesOn=false;}
   else if(v==='borders'){this.mapLayers=new Set();this.territoriesOn=true;}
   else{this.mapLayers=new Set(all);this.territoriesOn=true;}
   this.paintPins();this.paintTerritories();this.renderPanel();this.renderBar();this.saveViewSettings();
  });
 };

 // ---------------------------------------------------------------- a marker
 P.territoryAt=function(x,y){
  const inRing=(r)=>{let inside=false;for(let i=0,j=r.length-1;i<r.length;j=i++){const [xi,yi]=r[i],[xj,yj]=r[j];if(((yi>y)!==(yj>y))&&(x<(xj-xi)*(y-yi)/((yj-yi)||1e-12)+xi))inside=!inside;}return inside;};
  const hits=this.currentItems().filter(t=>TerritoryGeometry.of(t).some(poly=>poly[0]&&inRing(poly[0])&&!poly.slice(1).some(inRing)));
  return hits.sort((a,b)=>TerritoryGeometry.area(TerritoryGeometry.of(a))-TerritoryGeometry.area(TerritoryGeometry.of(b)))[0]||null;
 };
 P.alsoOn=function(p){
  const key=Utils.locationKey(Utils.tidyLocation(p.label||''));if(!key)return [];
  return (state.maps||[]).filter(m=>m.id!==this.chart.id&&this.visible(m)).flatMap(m=>{
   const hit=(m.pins||[]).find(q=>Utils.locationKey(Utils.tidyLocation(q.label||''))===key&&(!Utils.canViewMapPin||Utils.canViewMapPin(m,q)));
   return hit?[{map:m,pin:hit}]:Utils.locationKey(m.name)===key?[{map:m,pin:null}]:[];
  }).slice(0,3);
 };
 P.pinInfo=function(p){
  if(this.movingParty&&p){this.placeParty(L.latLng(this.toLeaflet(+p.x,+p.y,this.w,this.h)));return;}
  if(this.editing){if(this.editTarget==='markers'&&this.canEditMarkers())Forms.mapPin(this.chart.id,p.id);return;}
  this.activePin=p.id;this.refreshPinLabels?.();this.showCallout(p);
 };
 P.showCallout=function(p){
  const box=document.getElementById('mpCallout');if(!box)return;
  const t=this.territoryAt(Number(p.x),Number(p.y)),kind=Utils.normalizeMapPinKind(p.kind,this.chart.chartType);
  box.innerHTML=`${this.pinTile(p)}<span class="mpc-row-text"><span class="mpc-row-name">${esc(p.label||'Unnamed marker')}</span><span class="mpc-row-sub">${esc(MapEditor.kindMeta(kind).label)}${t?` · in ${esc(t.name)}`:''}</span></span><button type="button" class="mpc-link" id="mpCalloutOpen">Open ›</button><button type="button" class="mpc-x" id="mpCalloutClose" aria-label="Dismiss">×</button>`;
  box.hidden=false;
  document.getElementById('mpCalloutOpen').onclick=()=>{this.markerSheet(p.id);this.hideCallout();};
  document.getElementById('mpCalloutClose').onclick=()=>this.hideCallout();
 };
 P.hideCallout=function(){const box=document.getElementById('mpCallout');if(box){box.hidden=true;box.innerHTML='';}};
 P.markerSheet=function(id){
  const p=this.visiblePins().find(x=>String(x.id)===String(id)),panel=document.getElementById('mpPanel');
  if(!p||!panel){this.view={kind:'tab'};return this.renderPanel();}
  this.view={kind:'marker',id:p.id};this.renderTabs();
  const kind=Utils.normalizeMapPinKind(p.kind,this.chart.chartType),meta=MapEditor.kindMeta(kind),place=this.placeFor(p),t=this.territoryAt(Number(p.x),Number(p.y)),also=this.alsoOn(p),levels=this.levels();
  const fact=(label,value)=>value?`<div class="rs-fact"><dt>${label}</dt><dd>${value}</dd></div>`:'';
  const link=(text,attrs)=>`<button type="button" class="mpc-link" ${attrs}>${esc(text)} ›</button>`;
  const editOk=this.canEditMarkers(),people=this.peopleOf(place);
  // v44.28: this sheet is the place's view on the chart, so it carries the place's
  // location views and its other charts (as icon tiles), and no "Open place" button.
  const photos=place?(place.gallery||[]).map(ph=>({ph,src:ImageCache.resolve('placeGallery',ph)})).filter(x=>x.src):[];
  const canAddView=place&&App.canEditPlaceViews?.(place);
  const views=place&&(photos.length||canAddView)?`<section class="mpc-views"><h3 class="mpc-group-h">Location views <span class="mpc-count">${photos.length||''}</span></h3><div class="mpc-view-strip">${photos.map(({ph,src})=>`<button type="button" class="mpc-view" data-view-photo="${esc(ph.id)}" aria-label="Open ${esc(ph.name||'location view')}"><img src="${esc(Utils.safeImageUrl(src))}" alt="" loading="lazy" decoding="async">${ph.name?`<span>${esc(ph.name)}</span>`:''}</button>`).join('')}${canAddView?'<button type="button" class="mpc-view mpc-view-add" id="mpViewAdd"><b>＋</b><span>Add view</span></button>':''}</div></section>`:'';
  const tileIcon='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7l6-3 6 3 4-2v12l-4 2-6-3-6 3z"/><path d="M10 4v13M16 7v12"/></svg>';
  const chartTiles=also.length?`<div class="mpc-chart-tiles">${also.map(a=>{const own=place&&Utils.locationKey(a.map.name)===Utils.locationKey(place.name);return `<button type="button" class="mpc-chart-tile" data-also="${esc(a.map.id)}" data-also-pin="${esc(a.pin?.id||'')}"><span class="mpc-chart-icon">${tileIcon}</span><span class="mpc-chart-name">${own?'Open chart':'Show on chart'}</span><span class="mpc-chart-sub">${esc(a.map.name||'Chart')}</span></button>`;}).join('')}</div>`:'';
  panel.innerHTML=`<button type="button" class="mpc-backlink" id="mpSheetBack">‹ Markers</button>
   <header class="rs-identity mpc-identity">${this.pinTile(p)}<div class="rs-identity-body"><h2 class="mpc-h2">${esc(p.label||'Unnamed marker')}</h2><div class="rs-chips"><span class="rs-chip rs-chip-lead">${esc(meta.label)}</span><span class="rs-chip">Marker</span></div></div></header>
   <dl class="rs-facts mpc-facts">${fact('Codex place',place?link(place.name,`data-place="${esc(place.id)}"`):'')}${fact('Territory',t?link(t.name,`data-territory="${esc(t.id)}"`):'')}${levels.length>1?fact('Level',esc(this.level()?.name||'')):''}</dl>
   ${p.note?`<p class="mpc-notes">${Utils.nl?Utils.nl(p.note):esc(p.note)}</p>`:''}
   ${people.length?`<section class="mpc-here"><h3 class="mpc-group-h">People here <span class="mpc-count">${people.length}</span></h3><div class="mpc-list">${people.slice(0,4).map(n=>this.personRow(n)).join('')}</div>${people.length>4?`<button type="button" class="mpc-link mpc-see-all" id="mpPeopleAll">See all ${people.length} ›</button>`:''}</section>`:''}
   ${views}${chartTiles}
   <div class="mpc-actions">${place?'':'<button type="button" class="mpc-primary" id="mpPinOpen">Open</button>'}${editOk?'<button type="button" class="mpc-quiet" id="mpPinEdit">Edit</button><button type="button" class="mpc-quiet mpc-danger" id="mpPinDelete">Delete</button>':''}</div>`;
  panel.scrollTop=0;if(this.sheet==='peek')this.setSheet('half');
  document.getElementById('mpSheetBack').onclick=()=>{this.tab='markers';this.view={kind:'tab'};this.renderTabs();this.renderPanel();};
  panel.querySelectorAll('[data-view-photo]').forEach(b=>b.onclick=()=>Forms.placeGalleryImage(place.id,b.dataset.viewPhoto,true,this.chart.id,p.id,true));
  document.getElementById('mpViewAdd')?.addEventListener('click',()=>Forms.placeGallery(place.id,place.name));
  const openBtn=document.getElementById('mpPinOpen');if(openBtn)openBtn.onclick=()=>{this.mirror();MapEditor.highlightContextPin?.(p.id);MapEditor.openPinMenu?MapEditor.openPinMenu(p):MapEditor.openPinInfo(p);};
  document.getElementById('mpPinEdit')?.addEventListener('click',()=>Forms.mapPin(this.chart.id,p.id));
  document.getElementById('mpPinDelete')?.addEventListener('click',()=>{this.view={kind:'tab'};this.hideCallout();Actions.deleteMapPin(this.chart.id,p.id);});
  panel.querySelector('[data-place]')?.addEventListener('click',e=>App.openLocation(e.currentTarget.dataset.place));
  panel.querySelector('[data-territory]')?.addEventListener('click',e=>this.inspect(e.currentTarget.dataset.territory,true));
  panel.querySelectorAll('[data-npc]').forEach(b=>b.onclick=()=>App.openNpc(b.dataset.npc));
  document.getElementById('mpPeopleAll')?.addEventListener('click',()=>this.showPeople(place.id));
  panel.querySelectorAll('[data-also]').forEach(b=>b.onclick=()=>this.open(b.dataset.also,b.dataset.alsoPin?{pinId:b.dataset.alsoPin}:{}));
 };
 // Long-press: the marker's own menu (place, location views, chart links, facility).
 P.openPinLocation=function(p){if(this.draft||this.editing)return;this.mirror();MapEditor.highlightContextPin?.(p.id);(MapEditor.openPinMenu||MapEditor.openPinInfo).call(MapEditor,p);};

 P.focusPin=function(id,flash=true){
  const p=(this.chart?.pins||[]).find(x=>String(x.id)===String(id));if(!p)return;
  const level=Utils.pinLevelId(this.chart,p);
  if(String(level)!==String(this.levelId)){this.focus={pinId:p.id,openInfo:false};this.levelId=String(level);this.mirror();this.renderBar();this.renderTabs();this.mount();return;}
  const cat=catOf(p);if(!this.mapLayers.has(cat)){this.mapLayers.add(cat);this.paintPins();}
  if(!this.map)return;
  const fit=this.map.getBoundsZoom(L.latLngBounds([[0,0],[this.h,this.w]])),z=Math.max(this.map.getZoom(),fit+1.5);
  // v44.4: centre the marker in the part of the chart the sheet leaves visible.
  let target=L.latLng(this.toLeaflet(p.x,p.y,this.w,this.h));
  const cover=this.sheetCover();
  if(cover)target=this.map.unproject(this.map.project(target,z).add([0,cover/2]),z);
  this.map.setView(target,z,{animate:!window.matchMedia('(prefers-reduced-motion: reduce)').matches});
  this.activePin=p.id;this.refreshPinLabels?.();
  if(flash){const row=this.pinLabels?.find(r=>String(r.id)===String(p.id));const el=row?.marker.getElement()?.querySelector('.map-pin');if(el){el.classList.add('pin-flash');setTimeout(()=>el.classList.remove('pin-flash'),1400);}}
 };

 // ---------------------------------------------------------------- a territory
 P.sinceText=function(t){
  const ev=(this.events||[]).filter(e=>e.territoryId===t.id&&['captured','ownership','created'].includes(e.type)).at(-1);
  if(!ev)return '';
  return `Day ${ev.day??'?'}${ev.type==='captured'?' · captured':ev.type==='ownership'?' · changed hands':''}`;
 };
 // v44.23 (Alex): a tapped territory is picked out on the chart itself — a bolder
 // outline, a light fill and a soft pulse in its own colour — instead of the browser's
 // focus rectangle and a tooltip box. It clears when the sheet leaves the territory.
 P.highlightTerritory=function(id){
  this.highlightedTerritory=id||null;
  (this.layers||new Map()).forEach((layer,key)=>{
   const el=layer.getElement?.();const on=key===id;
   if(on){const t=this.currentItems().find(x=>x.id===key);const c=this.colour(t);
    layer.setStyle({weight:4,opacity:1,fillOpacity:.14,fillColor:c});layer.bringToFront?.();
    if(el){el.classList.add('mpc-terr-selected');el.style.setProperty('--terr-glow',c);}}
   else if(el?.classList.contains('mpc-terr-selected')){el.classList.remove('mpc-terr-selected');
    const t=this.currentItems().find(x=>x.id===key);
    layer.setStyle({weight:this.individualBorders||this.editing||t?.status==='Contested'?2:0,opacity:.8,fillOpacity:0});}
  });
 };
 const paintTerritoriesSel=P.paintTerritories;
 P.paintTerritories=function(...a){
  const out=paintTerritoriesSel.apply(this,a);
  if(this.view?.kind==='territory'&&this.highlightedTerritory)this.highlightTerritory(this.highlightedTerritory);
  return out;
 };
 P.inspect=function(id,fromList=false){
  if(this.movingParty)return;
  const t=this.currentItems().find(x=>x.id===id),panel=document.getElementById('mpPanel');
  if(!t||!panel){this.view={kind:'tab'};return this.renderPanel();}
  this.highlightTerritory(id);
  if(this.editing&&this.editTarget==='markers')return;
  this.selectedId=id;this.view={kind:'territory',id};this.hideCallout();this.renderTabs();
  const refOk=v=>this.refs().some(r=>r.value===v);
  const person=v=>v?(refOk(v)?`<button type="button" class="mpc-person" data-reference="${esc(v)}">${this.avatar(v,'s')}<span>${esc(this.referenceLabel(v))}</span> ›</button>`:esc(this.referenceLabel(v))):'<span class="mpc-muted">Unassigned</span>';
  const events=this.visibleEvents().filter(e=>e.territoryId===id).slice().reverse();
  const inside=this.visiblePins().filter(p=>this.territoryAt(Number(p.x),Number(p.y))?.id===id);
  const last=events[0];
  panel.innerHTML=`<button type="button" class="mpc-backlink" id="mpSheetBack">‹ ${fromList||this.tab==='territories'?'Territories':'Chart'}</button>
   <header class="rs-identity mpc-identity"><span class="mpc-tile mpc-swatch" style="background:${esc(this.colour(t))}"></span><div class="rs-identity-body"><h2 class="mpc-h2">${esc(t.name)}</h2><div class="rs-chips"><span class="rs-chip rs-chip-lead">Territory</span><span class="rs-chip${TONE[t.status]?` rs-chip-${TONE[t.status]}`:''}">${esc(t.status)}</span>${t.secret?'<span class="rs-secret">DM only</span>':''}</div></div></header>
   <dl class="rs-facts mpc-facts"><div class="rs-fact"><dt>Ruled by</dt><dd>${person(t.ruler)}</dd></div><div class="rs-fact"><dt>${t.status==='Occupied'?'Occupied by':'Held by'}</dt><dd>${person(t.controller)}</dd></div>${this.sinceText(t)?`<div class="rs-fact"><dt>Since</dt><dd>${esc(this.sinceText(t))}</dd></div>`:''}</dl>
   ${t.notes?`<h3 class="mpc-h">Description</h3><p class="mpc-notes">${Utils.nl?Utils.nl(t.notes):esc(t.notes)}</p>`:''}
   ${inside.length?`<h3 class="mpc-h">Places inside</h3><div class="mpc-list mpc-list-tight">${inside.slice(0,4).map(p=>`<button type="button" class="mpc-row" data-pin="${esc(p.id)}">${this.pinTile(p)}<span class="mpc-row-text"><span class="mpc-row-name">${esc(p.label||'Unnamed marker')}</span><span class="mpc-row-sub">${esc(this.markerSub(p))}</span></span><span class="mpc-chev" aria-hidden="true">${icon.chev}</span></button>`).join('')}</div>`:''}
   ${events.length?`<h3 class="mpc-h">History</h3><div class="mpc-history">${events.slice(0,2).map(e=>this.historyRow(e)).join('')}${events.length>2?`<button type="button" class="mpc-link" id="mpSeeHistory">See all ${events.length} changes ›</button>`:''}</div>`:''}
   <div class="mpc-actions"><button type="button" class="mpc-primary" id="mpClaim">Claim land…</button><button type="button" class="mpc-quiet" id="mpEdit">Edit</button><button type="button" class="mpc-quiet mpc-danger" id="mpDelete">Delete</button></div>
   ${last?`<p class="rs-edited">Last edited Day ${esc(last.day??'?')}${last.by?` by ${esc(last.by)}`:''}</p>`:''}`;
  panel.scrollTop=0;if(this.sheet==='peek')this.setSheet('half');
  document.getElementById('mpSheetBack').onclick=()=>{this.selectedId=null;this.view={kind:'tab'};this.renderTabs();this.renderPanel();};
  panel.querySelectorAll('[data-reference]').forEach(b=>b.onclick=()=>this.openReference(b.dataset.reference));
  panel.querySelectorAll('[data-pin]').forEach(b=>b.onclick=()=>{this.focusPin(b.dataset.pin);this.markerSheet(b.dataset.pin);});
  document.getElementById('mpSeeHistory')?.addEventListener('click',()=>this.territoryHistory(t));
  document.getElementById('mpClaim').onclick=()=>{this.setEditing(true,'borders');this.view={kind:'engine'};this.draw(t);};
  document.getElementById('mpEdit').onclick=()=>{this.setEditing(true,'borders');this.view={kind:'engine'};this.edit(t);};
  document.getElementById('mpDelete').onclick=()=>{
   const b=document.getElementById('mpDelete');
   if(b.dataset.confirm==='yes'){this.view={kind:'tab'};this.selectedId=null;this.commit(this.items.filter(row=>row.id!==id),'Territory deleted.');}
   else{b.dataset.confirm='yes';b.textContent='Confirm delete';}
  };
  const layer=this.layers?.get(id);
  if(fromList&&layer&&this.map)this.map.fitBounds(layer.getBounds(),{padding:[32,32],maxZoom:Math.max(this.map.getZoom(),this.map.getBoundsZoom(L.latLngBounds([[0,0],[this.h,this.w]]))+1)});
 };
 P.territoryHistory=function(t){
  const panel=document.getElementById('mpPanel');if(!panel)return;this.view={kind:'engine'};
  const events=this.visibleEvents().filter(e=>e.territoryId===t.id).slice().reverse();
  panel.innerHTML=`<button type="button" class="mpc-backlink" id="mpSheetBack">‹ ${esc(t.name)}</button><h2 class="mpc-h2">History</h2><div class="mpc-history">${events.map(e=>this.historyRow(e)).join('')}</div>`;
  document.getElementById('mpSheetBack').onclick=()=>this.inspect(t.id);
 };
 P.showHistory=function(){
  const panel=document.getElementById('mpPanel');if(!panel)return;this.view={kind:'engine'};this.selectedId=null;
  const events=this.visibleEvents().slice().reverse();
  const canClear=App.isDM()&&events.length;
  panel.innerHTML=`<button type="button" class="mpc-backlink" id="mpSheetBack">‹ Chart</button><h2 class="mpc-h2">Territory history</h2><div class="mpc-history">${events.map(e=>this.historyRow(e)).join('')||'<p class="mpc-empty">No border changes on this chart yet.</p>'}</div>
   ${canClear?`<div class="mpc-actions mpc-history-clear" id="mpHistoryClear"><button type="button" class="mpc-quiet mpc-danger" id="mpClearHistory">Clear this chart's history</button></div>`:''}`;
  document.getElementById('mpSheetBack').onclick=()=>{this.view={kind:'tab'};this.renderTabs();this.renderPanel();};
  // v44.14: the DM (or dev) can clear it. Borders stay; only the list of changes goes.
  document.getElementById('mpClearHistory')?.addEventListener('click',()=>{
   const box=document.getElementById('mpHistoryClear');
   box.innerHTML=`<p class="mpc-note">Clear all ${events.length} ${events.length===1?'entry':'entries'} for this chart${this.levels().length>1?' level':''}? The borders themselves stay as they are.</p><button type="button" class="mpc-primary mpc-danger-fill" id="mpClearYes">Clear history</button><button type="button" class="mpc-quiet" id="mpClearNo">Keep it</button>`;
   document.getElementById('mpClearNo').onclick=()=>this.showHistory();
   document.getElementById('mpClearYes').onclick=()=>this.clearHistory();
  });
 };
 P.clearHistory=async function(){
  if(!App.isDM())return;
  const id=this.chart.id,lv=String(this.levelId);
  const before=(state.territoryEvents||[]).length;
  state.territoryEvents=(state.territoryEvents||[]).filter(e=>!(e.chartId===id&&String(e.levelId)===lv));
  const n=before-state.territoryEvents.length;this.read();
  await Actions.commit('Borders: cleared territory history',{chart:this.chart?.name||'',entries:n});
  App.toast(`Cleared ${n} history ${n===1?'entry':'entries'}.`);
  if(this.isOpen())this.showHistory();
 };
 P.historyRow=function(e){
  const what=e.type==='captured'?`${e.nextOwner} captured land from ${e.previousOwner}`:e.type==='ownership'?`${e.previousOwner} → ${e.nextOwner}`:e.type==='boundary'?'Border redrawn':e.type==='removed'?'Removed':e.type==='created'?`Drawn${e.nextOwner&&e.nextOwner!=='Unassigned'?' · '+e.nextOwner:''}`:'Details changed';
  return `<div class="mpc-history-row"><span><b>${esc(e.name)}</b> · ${esc(what)}</span><span class="mpc-muted">Day ${esc(e.day??'?')}</span></div>`;
 };
 // Events record who made them.
 const changeEvents=P.changeEvents;
 P.changeEvents=function(before,after){const by=state.settings?.playerName||'';return changeEvents.call(this,before,after).map(e=>({...e,by}));};

 // ---------------------------------------------------------------- editing
 P.setEditing=function(on,target){
  if(!on&&this.draft){this.status('Save or cancel the border first.');return;}
  this.editing=!!on;
  if(target)this.editTarget=target;
  if(this.editTarget==='markers'&&!this.canEditMarkers())this.editTarget='borders';
  if(this.isPlan())this.editTarget='markers';
  if(!on){this.view={kind:'tab'};}
  else{this.hideCallout();if(this.view.kind==='marker')this.view={kind:'tab'};}
  this.mirror();
  document.getElementById('mpShell')?.classList.toggle('mp-editing',this.editing);
  document.getElementById('mpShell')?.classList.toggle('mpc-edit-markers',this.editing&&this.editTarget==='markers');
  document.getElementById('mpMenu')?.setAttribute('hidden','');
  this.renderBar();this.renderTabs();
  if(this.map){this.paintPins();this.paintTerritories();}
  if(this.view.kind!=='engine')this.renderPanel();
  if(on&&this.sheet==='peek')this.setSheet('half');
 };
 P.setEditTarget=function(target){
  if(this.draft)return this.status('Save or cancel the border first.');
  if(target==='borders'&&this.isPlan())return;
  this.editTarget=target;this.view={kind:'tab'};this.selectedId=null;this.setEditing(true);
 };
 P.editPanel=function(){
  if(this.editTarget==='markers')return `<p class="mpc-note">Tap the chart to drop a marker, or add one at the centre. Drag a marker to move it; tap it to edit.</p>
   <div class="mpc-actions mpc-actions-grow"><button type="button" class="mpc-primary" id="mpAddMarker">+ Add marker here</button><button type="button" class="mpc-quiet" id="mpUndoAny" aria-label="Undo" ${UndoHistory.canUndo()?'':'disabled'}>↶</button></div>`;
  const items=this.currentItems().sort((a,b)=>a.name.localeCompare(b.name));
  return `<p class="mpc-note">Draw a new territory, or tap one to change its border, claim part of it or delete it.</p>
   <div class="mpc-actions mpc-actions-grow"><button type="button" class="mpc-primary" id="mpDraw">Draw a territory</button><button type="button" class="mpc-quiet" id="mpUndo" aria-label="Undo the last border change" ${this.canUndoHere()?'':'disabled'}>↶</button></div>
   ${items.length?`<div class="mpc-list">${items.map(t=>`<button type="button" class="mpc-row" data-territory="${esc(t.id)}"><span class="mpc-tile mpc-swatch" style="background:${esc(this.colour(t))}"></span><span class="mpc-row-text"><span class="mpc-row-name">${esc(t.name)}</span><span class="mpc-row-sub">${esc(this.ownerText(t))}</span></span><span class="mpc-chev" aria-hidden="true">${icon.chev}</span></button>`).join('')}</div>`:''}`;
 };
 P.bindEditPanel=function(panel){
  panel.querySelector('#mpAddMarker')?.addEventListener('click',()=>this.map&&this.dropAt(this.map.getCenter()));
  panel.querySelector('#mpUndoAny')?.addEventListener('click',()=>Actions.undoLast());
  panel.querySelector('#mpDraw')?.addEventListener('click',()=>{this.view={kind:'engine'};this.draw();});
  panel.querySelector('#mpUndo')?.addEventListener('click',()=>this.undo());
  panel.querySelectorAll('[data-territory]').forEach(b=>b.onclick=()=>this.inspect(b.dataset.territory,true));
 };
 const draw=P.draw;
 P.draw=function(source=null){if(!this.editing)this.setEditing(true,'borders');this.view={kind:'engine'};this.hideCallout();const out=draw.call(this,source);this.compact(!!this.draft);return out;};
 // While corners are being tapped the sheet is only the draw controls, so the chart stays clear.
 P.compact=function(on){document.getElementById('mpShell')?.classList.toggle('mpc-compact',!!on);requestAnimationFrame(()=>this.map?.invalidateSize({pan:false}));};
 const form=P.form;
 P.form=function(...args){this.compact(false);this.view={kind:'engine'};const out=form.apply(this,args);if(this.sheet==='peek')this.setSheet('half');return out;};
 const edit=P.edit;
 P.edit=function(t){this.view={kind:'engine'};return edit.call(this,t);};
 const cancel=P.cancel;
 P.cancel=function(announce=true){this.compact(false);const out=cancel.call(this,announce);if(this.view.kind==='engine')this.view={kind:'tab'};this.renderPanel();return out;};

 // A new marker through the old viewer's own drop (kind per chart type, level stamp, haptic, the form).
 P.dropAt=function(latlng){
  if(!this.canEditMarkers())return;
  const [x,y]=this.fromLeaflet(latlng,this.w,this.h);
  if(!(x>=0&&x<=1&&y>=0&&y<=1))return this.status('Drop the marker on the chart itself.');
  this.mirror();const frac={x:Math.min(1,Math.max(0,x)),y:Math.min(1,Math.max(0,y))};
  const fractionAt=MapEditor.fractionAt;MapEditor.fractionAt=()=>frac;
  try{MapEditor._dropAt(0,0);}finally{MapEditor.fractionAt=fractionAt;}
 };
 P.mapTap=function(e){
  document.getElementById('mpMenu')?.setAttribute('hidden','');
  if(this.draft)return;
  if(this.movingParty){this.placeParty(e.latlng);return;}
  if(this.editing&&this.editTarget==='markers'){this.dropAt(e.latlng);return;}
  if(!this.editing){this.hideCallout();if(this.activePin){this.activePin=null;this.refreshPinLabels?.();}}
 };

 // Markers: drag to move while editing markers.
 const paintPins=P.paintPins;
 P.paintPins=function(){
  paintPins.call(this);
  this.paintParty();
  // v44.3: when labels collide, the device's marker importance order (More › Marker order) decides, as it did on the old viewer.
  const order=(App.getMarkerOrder?.()||[]).map(String);
  if(order.length&&this.pinLabels){
   const kindOf=id=>Utils.normalizeMapPinKind((this.chart.pins||[]).find(p=>String(p.id)===String(id))?.kind,this.chart.chartType);
   this.pinLabels.forEach(row=>{const i=order.indexOf(kindOf(row.id));row.priority=i<0?order.length:i;});
   this.queuePinLabels?.();
  }
  if(!this.map||!this.editing||this.editTarget!=='markers'||!this.canEditMarkers())return;
  (this.pinLabels||[]).forEach(row=>{
   const m=row.marker;m.options.draggable=true;
   const enable=()=>{m.dragging?.enable();m.getElement()?.classList.add('mpc-draggable');};
   if(m.getElement())enable();else m.once('add',enable);
   // Arrow keys nudge a focused marker (Shift for a bigger step); a burst of nudges is one Undo.
   const keys=()=>m.getElement()?.addEventListener('keydown',e=>{
    const dir={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];if(!dir)return;
    e.preventDefault();e.stopPropagation();
    const pin=(this.chart.pins||[]).find(p=>String(p.id)===String(row.id));if(!pin)return;
    const step=e.shiftKey?.02:.004;
    pin.x=Math.min(1,Math.max(0,Number(pin.x||0)+dir[0]*step));pin.y=Math.min(1,Math.max(0,Number(pin.y||0)+dir[1]*step));
    m.setLatLng(this.toLeaflet(pin.x,pin.y,this.w,this.h));
    clearTimeout(this.nudgeTimer);
    this.nudgeTimer=setTimeout(()=>{const id=row.id;Actions.commit('Moved map marker',{chart:this.chart.name,marker:pin.label||'Marker'}).then?.(()=>{const r=this.pinLabels?.find(x=>String(x.id)===String(id));r?.marker.getElement()?.focus({preventScroll:true});});},650);
   });
   if(m.getElement())keys();else m.once('add',keys);
   m.on('dragend',()=>{
    const pin=(this.chart.pins||[]).find(p=>String(p.id)===String(row.id));if(!pin)return;
    const [x,y]=this.fromLeaflet(m.getLatLng(),this.w,this.h);
    pin.x=Math.min(1,Math.max(0,x));pin.y=Math.min(1,Math.max(0,y));
    App.haptic?.('tick');Actions.commit('Moved map marker',{chart:this.chart.name,marker:pin.label||'Marker'});
   });
  });
 };

 // Territories: dim them while placing markers so taps reach the chart.
 const paintTerritories=P.paintTerritories;
 P.paintTerritories=function(){
  paintTerritories.call(this);
  if(this.editing&&this.editTarget==='markers')this.layers?.forEach(l=>{l.setStyle({opacity:.35,fillOpacity:0});l.options.interactive=false;l.getElement?.()?.classList.remove('leaflet-interactive');l.getElement?.()?.setAttribute('pointer-events','none');});
 };

 // ---------------------------------------------------------------- state changes
 P.busy=function(v){
  const u=document.getElementById('mpUndo');if(u)u.disabled=!!v||!this.canUndoHere();
  ['mpDraw','mpAddMarker'].forEach(id=>{const b=document.getElementById(id);if(b)b.disabled=!!v;});
 };
 P.refresh=function(){
  if(!this.isOpen())return;
  const chart=(state.maps||[]).find(m=>String(m.id)===String(this.chart.id));
  if(!chart){this.close(false);return;}
  if(!this.visible(chart)){this.close(false);App.toast('That chart is no longer shared with you.');return;}
  this.chart=chart;Utils.normalizeMapLevels(chart);
  if(!Utils.mapLevel(chart,this.levelId)){this.levelId=String(Utils.mapPrimaryLevel(chart)?.id||chart.id);this.mirror();this.renderBar();this.mount();return;}
  if(String(MapEditor.levelId||'')&&String(MapEditor.levelId)!==String(this.levelId)&&Utils.mapLevel(chart,MapEditor.levelId)){this.setLevel(MapEditor.levelId);return;}
  this.read();this.renderBar();this.renderTabs();
  if(!this.map){
   if(this.mounting)return;
   // The image may have arrived since (cache hydration, back online): try once per new source.
   const src=Utils.mapLevelSrc(this.chart,this.level());
   if(src&&src!==this.triedSrc){this.triedSrc=src;this.mount();}
   else if(!this.draft&&this.view.kind!=='engine')this.renderPanel();
   return;
  }
  this.paintPins();this.paintTerritories();
  if(this.draft||this.view.kind==='engine')return;
  if(this.view.kind==='marker'&&!this.visiblePins().some(p=>String(p.id)===String(this.view.id)))this.view={kind:'tab'};
  if(this.view.kind==='territory'&&!this.currentItems().some(t=>t.id===this.view.id))this.view={kind:'tab'};
  this.renderPanel();
 };
 P.syncFromState=function(){if(this.isOpen())this.refresh();};

 // ‹ and device Back: to the chart this one was opened from, or out of charts.
 P.back=function(){
  if(this.draft){this.status('Save or cancel the border first.');return;}
  const prev=(this.trail||[]).pop();
  if(prev&&(state.maps||[]).some(m=>String(m.id)===String(prev.id))){this.open(prev.id,{levelId:prev.levelId,restore:prev,fromTrail:true});return;}
  this.close();
 };
 // ---------------------------------------------------------------- closing
 const close=P.close;
 P.close=function(confirmDraft=true){
  if(confirmDraft&&this.draft){this.status('Save or cancel the border first.');return false;}
  const wasOpen=!!document.getElementById('mpShell');
  if(wasOpen)MapEditor.flushSave?.();
  const out=close.call(this,confirmDraft);
  if(out!==false&&wasOpen){
   document.getElementById('mapEditor')?.classList.remove('active');
   MapEditor.mapId=null;MapEditor.editMode=false;this.chart=null;this.editing=false;
   if(this.closing)return out; // reopening another chart: no repaint, no focus hand-back
   this.trail=[];
   if(document.fullscreenElement)document.exitFullscreen?.().catch(()=>{});
   Render.all();
   // Focus goes back to what opened the chart; the screen may have been redrawn, so find its twin.
   const o=this.opener;this.opener=null;
   const back=o?(o.el.isConnected?o.el:o.id?document.getElementById(o.id):o.onclick?[...document.querySelectorAll('[onclick]')].find(e=>e.getAttribute('onclick')===o.onclick&&e.offsetParent):null):null;
   back?.focus?.({preventScroll:true});
  }
  return out;
 };

 // ---------------------------------------------------------------- the old viewer, routed here
 MapEditor.open=function(id,opts={}){return P.open(id,opts);};
 const edClose=MapEditor.close;
 MapEditor.close=function(){
  if(!P.isOpen())return edClose.call(this);
  // Device Back peels one layer: a draft, then editing, then a record, then the chart.
  if(P.draft){P.cancel();return;}
  if(P.movingParty){P.toggleMoveParty(false);return;}
  if(P.editing){P.setEditing(false);return;}
  if(document.getElementById('mpMenu')&&!document.getElementById('mpMenu').hidden){document.getElementById('mpMenu').hidden=true;return;}
  if(P.view.kind!=='tab'){P.view={kind:'tab'};P.selectedId=null;P.renderTabs();P.renderPanel();return;}
  P.back();
 };
 // A chart deleted or merged away closes outright.
 MapEditor.closeChart=function(){if(P.isOpen())P.close(false);else edClose.call(MapEditor);};
 const edRender=MapEditor.render;
 MapEditor.render=function(...args){
  if(P.isOpen()&&String(this.mapId)===String(P.chart.id)){P.refresh();return;}
  if(P.isOpen())return;
  return edRender.apply(this,args);
 };
 MapEditor.focusPin=function(pinId){if(P.isOpen())P.focusPin(pinId);};
 // v44.4: a marker menu whose only action is "Open Place" (or one other) skips the menu and does it.
 const pinMenu=MapEditor.openPinMenu;
 MapEditor.openPinMenu=function(...args){
  const out=pinMenu.apply(this,args);
  const modal=document.getElementById('modal'),acts=modal?[...modal.querySelectorAll('.marker-action-sheet .marker-primary-action')]:[];
  if(acts.length===1&&!modal.querySelector('.marker-manage-panel')){const btn=acts[0],run=btn.onclick;Modal.close();run?.call(btn);}
  return out;
 };
 MapEditor.setLevel=function(levelId){if(P.isOpen())P.setLevel(levelId);};
 MapEditor.toggleList=function(){if(P.isOpen()){P.tab='markers';P.view={kind:'tab'};P.renderTabs();P.renderPanel();P.setSheet('half');}};

 // ---------------------------------------------------------------- Maps › Charts (the Charts board)
 // v44.4: the Charts and Bastions segments are drawn as the Charts board: World, then Towns
 // and places (or Bastions), each card the chart's picture with its levels, name, kind and
 // counts. Same .map-card / .map-card-open / .map-card-name and the pin toggle (77) as before.
 const COUNT_ICON={markers:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7-5.6-7-11a7 7 0 0 1 14 0c0 5.4-7 11-7 11z"/><circle cx="12" cy="10" r="2.4"/></svg>',
  territories:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6l5-2 6 2 5-2v14l-5 2-6-2-5 2z"/><path d="M9 4v14M15 6v14"/></svg>'};
 const PIN_SVG='<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><path d="M9 4h6l-1 5 3 3v2h-4v6l-1 1-1-1v-6H7v-2l3-3z"/></svg>';
 const chartCard=(card,m)=>{
  const pins=(m.pins||[]).filter(p=>!Utils.canViewMapPin||Utils.canViewMapPin(m,p)).length;
  const terr=(state.territories||[]).filter(t=>String(t.chartId)===String(m.id)&&(!t.secret||App.isDM())).length;
  const levels=Utils.mapLevelList(m).length,src=ImageCache.resolve?.('maps',m)||'';
  const pin=card.querySelector(':scope > .codex-row-pin, :scope > .map-card-pin'),locked=m.locked?'<span class="map-card-lock" title="Locked" aria-label="Locked">🔒</span>':'';
  const kind=m.chartType==='world'?'World chart':m.chartType==='bastion'?'Bastion plan':'Place chart';
  // v44.6: the pin is the Codex's brass pin, not the 📌 emoji.
  if(pin&&!pin.querySelector('svg')){pin.innerHTML=PIN_SVG;pin.classList.add('row-pin-brass');}
  // v44.6: the counts share the kind's line (they sat on a line of their own), and a
  // territory count shows only when there is one.
  const counts=`<span class="mpc-chart-counts"><span title="${pins} ${pins===1?'marker':'markers'}" aria-label="${pins} ${pins===1?'marker':'markers'}">${pins}${COUNT_ICON.markers}</span>${m.chartType==='bastion'||!terr?'':`<span title="${terr} ${terr===1?'territory':'territories'}" aria-label="${terr} ${terr===1?'territory':'territories'}">${terr}${COUNT_ICON.territories}</span>`}</span>`;
  card.className=`map-card mpc-chart-card is-${esc(m.chartType||'place')}${m.secret?' secret-record-row':''}`;
  card.innerHTML=`<button type="button" class="map-card-open" onclick="MapEditor.open('${esc(m.id)}')" aria-label="Open ${esc(m.name)}">
    <span class="map-card-thumb mpc-chart-thumb"${src?` style="background-image:url(&quot;${esc(Utils.safeImageUrl(src))}&quot;)"`:''}>${levels>1?`<span class="mpc-levels">${levels} levels</span>`:''}${m.secret?'<span class="mpc-levels mpc-secret-badge">Secret</span>':''}</span>
    <span class="mpc-chart-body"><span class="mpc-chart-text"><span class="map-card-name">${esc(m.name)}${locked}</span><span class="map-card-sub"><span class="mpc-chart-kind">${kind}</span>${counts}</span></span>
     <span class="mpc-chev" aria-hidden="true">${icon.chev}</span></span></button>`;
  if(pin)card.append(pin);
 };
 const renderMaps=Render.maps;
 Render.maps=function(...args){
  const out=renderMaps.apply(this,args);
  try{
   const screen=document.getElementById('screen-maps');
   screen?.classList.add('mpc-maps');
   // v44.7: search, the section tabs and the region chips stay put while you scroll, like the Codex's.
   const rail=screen?.querySelector(':scope > .filter-rail'),tabs=screen?.querySelector(':scope > .status-chips[aria-label="Maps sections"]');
   if(rail&&tabs){const stick=document.createElement('div');stick.className='mpc-maps-sticky';rail.before(stick);stick.append(rail,tabs);
    const regions=screen.querySelector(':scope > .status-chips[aria-label="Region filter"]');if(regions)stick.append(regions);}
   let grid=screen?.querySelector('.map-grid');
   if(grid&&typeof mapsSegment!=='undefined'&&mapsSegment!=='places'){
    const idOf=c=>(c.querySelector('.map-card-open')?.getAttribute('onclick')||'').match(/open\('([^']+)'/)?.[1];
    // v44.6: 36 splits a DM's charts into "Pinned Charts" and "Other Charts", each its own grid;
    // only the first was being rebuilt, so the rest were lost or left in the old style. Gather
    // every card into one grid (pinned charts still come first in each section).
    const grids=[...screen.querySelectorAll('.map-grid')],cards=grids.flatMap(g=>[...g.querySelectorAll(':scope > .map-card')]);
    if(grids.length>1||grid.closest('.place-list-section')){
     const one=document.createElement('div');one.className='map-grid';
     const first=grid.closest('.place-list-section')||grid;first.before(one);
     grids.forEach(g=>(g.closest('.place-list-section')||g).remove());grid=one;
    }
    cards.forEach(card=>{const m=(state.maps||[]).find(x=>String(x.id)===String(idOf(card)));if(m){card.dataset.kind=m.chartType||'place';chartCard(card,m);}});
    // v44.6: pinned first, then A–Z, so a long list can be scanned.
    const meta=c=>(state.maps||[]).find(x=>String(x.id)===String(idOf(c)))||{};
    cards.sort((a,b)=>Number(Utils.isPinned(meta(b)))-Number(Utils.isPinned(meta(a)))||String(meta(a).name||'').localeCompare(String(meta(b).name||''),undefined,{sensitivity:'base',numeric:true}));
    const groups=[['world','World'],['place','Towns and places'],['bastion','Bastions']].map(([k,label])=>[k,label,cards.filter(c=>(c.dataset.kind||'place')===k)]).filter(([,,own])=>own.length);
    grid.textContent='';grid.classList.add('mpc-grouped');
    groups.forEach(([k,label,own])=>{
     const sec=document.createElement('section');sec.className=`mpc-chart-group is-${k}`;
     sec.innerHTML=`<h3 class="mpc-grid-head">${label}</h3><div class="mpc-chart-grid"></div>`;
     own.forEach(c=>sec.lastElementChild.append(c));grid.append(sec);
    });
    // The old help line ("turn on Edit inside a map…") described the old viewer.
    grid.nextElementSibling?.classList.contains('rule-note')&&grid.nextElementSibling.remove();
   }
   // v44.6: the Charts count leaves bastion plans out on every tab (it counted them on Places).
   const chartsChip=screen?.querySelector('.status-chips[aria-label="Maps sections"] .fchip[onclick*="\'charts\'"] .fcount');
   const q=String(typeof placeSearchFilter!=='undefined'?placeSearchFilter||'':'').trim().toLowerCase();
   if(chartsChip&&mapsSegment==='places')chartsChip.textContent=String((state.maps||[]).filter(m=>m.chartType!=='bastion'&&!m.bastionId&&m.orphanedBastionChart!==true&&(!q||String(m.name||'').toLowerCase().includes(q))).length);
   // Places rows get the Codex row pass (brass pins) as they are drawn, not on the next full render.
   App.restyleCodexRows?.();
  }catch(e){console.warn('Charts layout failed',e);}
  return out;
 };
})();
