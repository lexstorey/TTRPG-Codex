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
 const TAB_KEY='shackles-chart-tab',TABS=['markers','territories','factions','layers'];
 const CATS=[['settlements','Settlements'],['islands','Islands'],['holdings','Holdings'],['landmarks','Landmarks'],['other','Other markers']];
 const CAT_OF={region:'islands',port:'settlements',holding:'holdings',poi:'landmarks',quest:'landmarks',shop:'landmarks',danger:'other'};
 const TYPE_LABEL={world:'World chart',place:'Place chart',bastion:'Bastion plan'};
 const TONE={Independent:'ok',Allied:'ok',Occupied:'warn',Contested:'warn',Unknown:''};
 const narrow=()=>window.matchMedia('(max-width:899px)').matches;
 const store={get(){try{return localStorage.getItem(TAB_KEY);}catch{return null;}},set(v){try{localStorage.setItem(TAB_KEY,v);}catch{}}};
 const catOf=p=>CAT_OF[Utils.normalizeMapPinKind(p.kind,P.chart?.chartType)]||'landmarks';
 const initials=name=>(String(name).match(/[\p{L}\p{N}]+/gu)||[]).slice(0,2).map(w=>w[0]).join('').toUpperCase()||'?';
 const icon={
  back:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
  more:'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/></svg>',
  chev:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>'
 };

 P.isOpen=function(){return !!document.getElementById('mpShell')&&!!this.chart;};
 // v44.3: the Codex lookup behind every name and avatar is built once per repaint, not once per row.
 const refs=P.refs;
 P.refs=function(){if(this.refsRev===this.rev&&this.refsCache)return this.refsCache;this.refsRev=this.rev;return this.refsCache=refs.call(this);};
 const renderAllRev=Render.all;
 Render.all=function(...args){P.rev=(P.rev||0)+1;return renderAllRev.apply(this,args);};
 P.canEditMarkers=function(){return !!this.chart&&(devMode||!this.chart.locked);};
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
  this.close(false);
  Utils.normalizeMapLevels(chart);
  const pin=opts.pinId?(chart.pins||[]).find(p=>String(p.id)===String(opts.pinId)):null;
  this.chart=chart;
  this.levelId=String((opts.levelId&&Utils.mapLevel(chart,opts.levelId)?opts.levelId:'')||(pin?Utils.pinLevelId(chart,pin):'')||Utils.mapPrimaryLevel(chart)?.id||chart.id);
  this.read();this.history=[];this.draft=null;this.draftLayer=null;this.pinsOn=true;this.territoriesOn=true;
  this.mapLayers=new Set(CATS.map(c=>c[0]));this.pinKinds=new Set(MapEditor.kindOrder);this.regionNames=true;
  this.editing=false;this.editTarget=this.canEditMarkers()?'markers':'borders';this.highlightOwner=null;this.individualBorders=false;
  this.selectedId=null;this.activePin=null;this.markerFilter='all';this.territoryQuery='';this.claimSource=null;
  const saved=store.get();this.tab=TABS.includes(saved)?saved:'markers';
  this.view={kind:'tab'};this.sheet='peek';
  this.focus={pinId:pin?.id||null,openInfo:!!opts.openPinInfo};
  if(!document.getElementById('mpShell')){const a=document.activeElement;this.opener=a&&a!==document.body?{el:a,id:a.id,onclick:a.getAttribute?.('onclick')}:null;}
  this.rev=(this.rev||0)+1;
  this.mirror();
  const el=document.createElement('section');el.id='mpShell';el.className='mpc';el.setAttribute('aria-label','Chart');
  el.innerHTML=`<header class="mpc-bar" id="mpBar"></header>
   <div class="mp-body"><div id="mpMap" class="mp-map" aria-label="Chart: ${esc(chart.name)}"></div>
    <div id="mpCallout" class="mpc-callout" hidden></div>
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

 const mount=P.mount;
 P.mount=async function(){
  await mount.call(this);
  if(!this.map)return;
  this.map.zoomControl?.setPosition('topright');
  // v44.3: panning stays near the chart instead of drifting into empty space. The margin
  // is a whole chart on each side so any edge can still be lifted above the sheet.
  this.map.setMaxBounds(L.latLngBounds([[0,0],[this.h,this.w]]).pad(1));
  this.map.on('click',e=>this.mapTap(e));
  this.map.on('pm:drawstart',()=>this.hideCallout());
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
   bar.innerHTML=`<div class="mpc-editrow"><span class="mpc-edittitle">Editing ${esc(this.chart.name)}</span><button type="button" class="mpc-done" id="mpDone">Done</button></div>
    <div class="mpc-seg" role="group" aria-label="What to edit"><button type="button" aria-pressed="${this.editTarget==='markers'}" data-target="markers" ${markersOk?'':'disabled title="This chart is locked"'}>Markers</button><button type="button" aria-pressed="${this.editTarget==='borders'}" data-target="borders">Borders</button></div>`;
   document.getElementById('mpDone').onclick=()=>this.setEditing(false);
   bar.querySelectorAll('[data-target]').forEach(b=>b.onclick=()=>this.setEditTarget(b.dataset.target));
   return;
  }
  bar.className='mpc-bar';
  const sub=`${type}${levels.length>1?` · ${esc(level?.name||'')} ⌄`:''}`;
  bar.innerHTML=`<button type="button" class="mpc-icon mpc-back" id="mpClose" aria-label="Close chart">${icon.back}</button>
   <button type="button" class="mpc-title" id="mpLevelPick" ${levels.length>1?'aria-haspopup="menu"':'tabindex="-1"'}><span class="mpc-name">${esc(this.chart.name)}</span><span class="mpc-sub">${sub}</span></button>
   <button type="button" class="mpc-icon" id="mpMore" aria-haspopup="menu" aria-label="More chart actions">${icon.more}</button>`;
  document.getElementById('mpClose').onclick=()=>this.close();
  document.getElementById('mpMore').onclick=e=>{e.stopPropagation();this.toggleMenu('more');};
  document.getElementById('mpLevelPick').onclick=e=>{if(levels.length<2)return;e.stopPropagation();this.toggleMenu('levels');};
 };

 P.toggleMenu=function(kind){
  const menu=document.getElementById('mpMenu');if(!menu)return;
  if(!menu.hidden&&menu.dataset.kind===kind){menu.hidden=true;return;}
  const items=[];
  if(kind==='levels'){
   this.levels().forEach(l=>{const n=(this.chart.pins||[]).filter(p=>Utils.pinLevelId(this.chart,p)===String(l.id)&&(!Utils.canViewMapPin||Utils.canViewMapPin(this.chart,p))).length;items.push([`<span class="mpc-tick" aria-hidden="true">${String(l.id)===String(this.levelId)?'✓':''}</span>${esc(l.name)} <small>${n}</small>`,()=>this.setLevel(l.id),String(l.id)===String(this.levelId)]);});
   if(this.canEditMarkers())items.push(['Manage levels',()=>Forms.mapLevels(this.chart.id)]);
  }else{
   const gallery=MapEditor.locationGalleryForMap?.();
   const conn=Utils.codexConnectionData?.({type:'map',id:this.chart.id});
   items.push([this.canEditMarkers()?'Edit markers and borders':'Edit borders',()=>this.setEditing(true)]);
   if(gallery)items.push([`Location views <small>${gallery.photos.length}</small>`,()=>MapEditor.openLocationViews()]);
   if(conn?.categories?.length)items.push(['Connections',()=>App.openCodexConnections('map',this.chart.id)]);
   items.push(['Territory history',()=>{this.view={kind:'engine'};this.showHistory();this.setSheet('half');}]);
   items.push(['Fit the chart',()=>this.fitView(false)]);
   items.push(['Full screen',()=>this.fullView(true)]);
   items.push(['Export borders',()=>this.export()]);
   if(this.canImport())items.push(['Import borders',()=>{if(this.draft)return this.status('Save or cancel your draft before importing.');document.getElementById('mpImportFile').click();}]);
   if(this.canEditMarkers())items.push(['Chart settings',()=>Forms.map(this.chart.id)]);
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
  return {markers:this.visiblePins().length,territories:items.length,factions:owners.size,contested:items.filter(t=>t.status==='Contested').length};
 };
 P.renderTabs=function(){const host=document.getElementById('mpTabs');if(host)keepFocus(host,'data-tab',()=>this.drawTabs());};
 P.drawTabs=function(){
  const host=document.getElementById('mpTabs');if(!host||!this.chart)return;
  const c=this.counts(),label={markers:'Markers',territories:'Territories',factions:'Factions',layers:'Layers'};
  host.hidden=!!this.editing;
  host.innerHTML=TABS.map(k=>`<button type="button" role="tab" id="mpTab-${k}" aria-selected="${this.tab===k&&this.view.kind==='tab'}" data-tab="${k}">${label[k]}${k==='layers'?'':` <span class="mpc-count">${c[k]}</span>`}</button>`).join('');
  host.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{
   if(this.draft)return this.status('Save or cancel the border first.');
   this.tab=b.dataset.tab;store.set(this.tab);this.view={kind:'tab'};this.renderTabs();this.renderPanel();if(this.sheet==='peek')this.setSheet('half');
  });
  const peek=document.getElementById('mpPeek');
  if(peek){
   const owners=[...new Set(this.currentItems().map(t=>this.owner(t)).filter(Boolean))].slice(0,3);
   const dots=owners.map(o=>`<span class="mpc-dot" style="background:${esc(this.colour({controller:o}))}"></span>`).join('');
   const bits=[`${c.markers} ${c.markers===1?'marker':'markers'}`,`${c.territories} ${c.territories===1?'territory':'territories'}`];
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
  panel.classList.remove('mp-empty');
  if(this.editing&&!this.draft&&this.view.kind!=='territory'&&this.view.kind!=='engine'){panel.innerHTML=this.editPanel();this.bindEditPanel(panel);return;}
  if(this.view.kind==='territory')return this.inspect(this.view.id);
  if(this.view.kind==='marker')return this.markerSheet(this.view.id);
  if(this.view.kind==='engine')return;
  const html={markers:()=>this.markersTab(),territories:()=>this.territoriesTab(),factions:()=>this.factionsTab(),layers:()=>this.layersTab()}[this.tab]();
  panel.innerHTML=html;panel.setAttribute('role','tabpanel');panel.setAttribute('aria-labelledby','mpTab-'+this.tab);
  this.bindTab(panel);panel.scrollTop=0;
 };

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
 P.markersTab=function(){
  const pins=this.visiblePins(),counts={};pins.forEach(p=>{const c=catOf(p);counts[c]=(counts[c]||0)+1;});
  const f=this.markerFilter in counts?this.markerFilter:'all';this.markerFilter=f;
  const shown=pins.filter(p=>f==='all'||catOf(p)===f).sort((a,b)=>String(a.label||'').localeCompare(String(b.label||''),undefined,{sensitivity:'base'}));
  const chips=`<div class="mpc-chips" role="group" aria-label="Filter markers"><button type="button" class="mpc-chip" aria-pressed="${f==='all'}" data-filter="all">All <span>${pins.length}</span></button>${CATS.filter(([k])=>counts[k]).map(([k,label])=>`<button type="button" class="mpc-chip" aria-pressed="${f===k}" data-filter="${k}">${label} <span>${counts[k]}</span></button>`).join('')}</div>`;
  const rows=shown.map(p=>`<button type="button" class="mpc-row" data-pin="${esc(p.id)}">${this.pinTile(p)}<span class="mpc-row-text"><span class="mpc-row-name">${esc(p.label||'Unnamed marker')}</span><span class="mpc-row-sub">${esc(this.markerSub(p))}</span></span><span class="mpc-chev" aria-hidden="true">${icon.chev}</span></button>`).join('');
  const empty=`<p class="mpc-empty">No markers on ${this.levels().length>1?esc(this.level()?.name||'this level'):'this chart'} yet.${this.canEditMarkers()?' Choose ⋯ › Edit, then tap the chart to add one.':''}</p>`;
  return (pins.length>1?chips:'')+`<div class="mpc-list">${rows||empty}</div>`;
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
  return `<h3 class="mpc-h">Show</h3><div class="mpc-chips mpc-wrap">${chip('territories','Territories',this.territoriesOn,this.currentItems().length)}${CATS.filter(([k])=>counts[k]).map(([k,label])=>chip(k,k==='islands'?'Island names':label,this.mapLayers.has(k),counts[k])).join('')}${chip('outlines','Outline each territory',this.individualBorders)}</div>
   <h3 class="mpc-h">Quick views</h3><div class="mpc-chips mpc-wrap">${views.map(([k,l])=>`<button type="button" class="mpc-chip" data-view="${k}">${l}</button>`).join('')}</div>
   <p class="mpc-note">Names appear as you zoom in. Tap a marker to see what it is; hold it to open the place.</p>`;
 };
 P.pinFilters=function(){if(this.view?.kind==='tab'&&this.tab==='layers')this.renderPanel();};

 P.bindTab=function(panel){
  panel.querySelectorAll('[data-filter]').forEach(b=>b.onclick=()=>{this.markerFilter=b.dataset.filter;this.renderPanel();});
  panel.querySelectorAll('[data-pin]').forEach(b=>b.onclick=()=>{this.focusPin(b.dataset.pin);this.markerSheet(b.dataset.pin);});
  panel.querySelectorAll('[data-territory]').forEach(b=>b.onclick=()=>this.inspect(b.dataset.territory,true));
  const find=panel.querySelector('#mpTerritoryFind');
  if(find)find.oninput=()=>{this.territoryQuery=find.value;const pos=find.selectionStart;this.renderPanel();const f=document.getElementById('mpTerritoryFind');f?.focus();try{f?.setSelectionRange(pos,pos);}catch{}};
  panel.querySelector('#mpStartDraw')?.addEventListener('click',()=>{this.setEditing(true,'borders');this.draw();});
  panel.querySelectorAll('[data-owner]').forEach(b=>b.onclick=()=>{const o=this.factionKeys[+b.dataset.owner];this.highlightOwner=this.highlightOwner===o?null:o;this.paintTerritories();this.renderPanel();});
  panel.querySelectorAll('[data-colour]').forEach(input=>input.onchange=()=>{if(this.draft)return;const o=this.factionKeys[+input.dataset.colour];this.commit(this.items,'Faction colour updated on every chart.',{...this.ownerColours,[o]:input.value});});
  panel.querySelector('#mpAllOwners')?.addEventListener('click',()=>{this.highlightOwner=null;this.paintTerritories();this.renderPanel();});
  panel.querySelectorAll('[data-layer]').forEach(b=>b.onclick=()=>{
   const k=b.dataset.layer;
   if(k==='territories'){this.territoriesOn=!this.territoriesOn;this.paintTerritories();}
   else if(k==='outlines'){this.individualBorders=!this.individualBorders;this.paintTerritories();}
   else{if(this.mapLayers.has(k))this.mapLayers.delete(k);else this.mapLayers.add(k);this.paintPins();}
   this.renderPanel();
  });
  panel.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>{
   const v=b.dataset.view;
   if(v==='places'){this.mapLayers=new Set(['islands','settlements','holdings']);this.territoriesOn=false;}
   else if(v==='borders'){this.mapLayers=new Set();this.territoriesOn=true;}
   else{this.mapLayers=new Set(CATS.map(c=>c[0]));this.territoriesOn=true;}
   this.paintPins();this.paintTerritories();this.renderPanel();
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
  const editOk=this.canEditMarkers();
  panel.innerHTML=`<button type="button" class="mpc-backlink" id="mpSheetBack">‹ Markers</button>
   <header class="rs-identity mpc-identity">${this.pinTile(p)}<div class="rs-identity-body"><h2 class="mpc-h2">${esc(p.label||'Unnamed marker')}</h2><div class="rs-chips"><span class="rs-chip rs-chip-lead">${esc(meta.label)}</span><span class="rs-chip">Marker</span></div></div></header>
   <dl class="rs-facts mpc-facts">${fact('Codex place',place?link(place.name,`data-place="${esc(place.id)}"`):'')}${fact('Territory',t?link(t.name,`data-territory="${esc(t.id)}"`):'')}${levels.length>1?fact('Level',esc(this.level()?.name||'')):''}${also.map(a=>fact('Also on',link(a.map.name,`data-also="${esc(a.map.id)}" data-also-pin="${esc(a.pin?.id||'')}"`))).join('')}</dl>
   ${p.note?`<p class="mpc-notes">${Utils.nl?Utils.nl(p.note):esc(p.note)}</p>`:''}
   <div class="mpc-actions"><button type="button" class="mpc-primary" id="mpPinOpen">${place?'Open place':'Open'}</button>${editOk?'<button type="button" class="mpc-quiet" id="mpPinEdit">Edit</button><button type="button" class="mpc-quiet mpc-danger" id="mpPinDelete">Delete</button>':''}</div>`;
  panel.scrollTop=0;if(this.sheet==='peek')this.setSheet('half');
  document.getElementById('mpSheetBack').onclick=()=>{this.tab='markers';this.view={kind:'tab'};this.renderTabs();this.renderPanel();};
  document.getElementById('mpPinOpen').onclick=()=>{this.mirror();MapEditor.highlightContextPin?.(p.id);MapEditor.openPinMenu?MapEditor.openPinMenu(p):MapEditor.openPinInfo(p);};
  document.getElementById('mpPinEdit')?.addEventListener('click',()=>Forms.mapPin(this.chart.id,p.id));
  document.getElementById('mpPinDelete')?.addEventListener('click',()=>{this.view={kind:'tab'};this.hideCallout();Actions.deleteMapPin(this.chart.id,p.id);});
  panel.querySelector('[data-place]')?.addEventListener('click',e=>App.openLocation(e.currentTarget.dataset.place));
  panel.querySelector('[data-territory]')?.addEventListener('click',e=>this.inspect(e.currentTarget.dataset.territory,true));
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
  const fit=this.map.getBoundsZoom(L.latLngBounds([[0,0],[this.h,this.w]]));
  this.map.setView(this.toLeaflet(p.x,p.y,this.w,this.h),Math.max(this.map.getZoom(),fit+1.5),{animate:!window.matchMedia('(prefers-reduced-motion: reduce)').matches});
  this.activePin=p.id;this.refreshPinLabels?.();
  if(flash){const row=this.pinLabels?.find(r=>String(r.id)===String(p.id));const el=row?.marker.getElement()?.querySelector('.map-pin');if(el){el.classList.add('pin-flash');setTimeout(()=>el.classList.remove('pin-flash'),1400);}}
 };

 // ---------------------------------------------------------------- a territory
 P.sinceText=function(t){
  const ev=(this.events||[]).filter(e=>e.territoryId===t.id&&['captured','ownership','created'].includes(e.type)).at(-1);
  if(!ev)return '';
  return `Day ${ev.day??'?'}${ev.type==='captured'?' · captured':ev.type==='ownership'?' · changed hands':''}`;
 };
 P.inspect=function(id,fromList=false){
  const t=this.currentItems().find(x=>x.id===id),panel=document.getElementById('mpPanel');
  if(!t||!panel){this.view={kind:'tab'};return this.renderPanel();}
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
  panel.innerHTML=`<button type="button" class="mpc-backlink" id="mpSheetBack">‹ Chart</button><h2 class="mpc-h2">Territory history</h2><div class="mpc-history">${events.map(e=>this.historyRow(e)).join('')||'<p class="mpc-empty">No border changes on this chart yet.</p>'}</div>`;
  document.getElementById('mpSheetBack').onclick=()=>{this.view={kind:'tab'};this.renderTabs();this.renderPanel();};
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
  if(target==='markers'&&!this.canEditMarkers())return this.status('This chart is locked, so its markers stay where they are.');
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
  if(!this.canEditMarkers())return this.status('This chart is locked, so markers cannot be added.');
  const [x,y]=this.fromLeaflet(latlng,this.w,this.h);
  if(!(x>=0&&x<=1&&y>=0&&y<=1))return this.status('Drop the marker on the chart itself.');
  this.mirror();const frac={x:Math.min(1,Math.max(0,x)),y:Math.min(1,Math.max(0,y))};
  const fractionAt=MapEditor.fractionAt;MapEditor.fractionAt=()=>frac;
  try{MapEditor._dropAt(0,0);}finally{MapEditor.fractionAt=fractionAt;}
 };
 P.mapTap=function(e){
  document.getElementById('mpMenu')?.setAttribute('hidden','');
  if(this.draft)return;
  if(this.editing&&this.editTarget==='markers'){this.dropAt(e.latlng);return;}
  if(!this.editing){this.hideCallout();if(this.activePin){this.activePin=null;this.refreshPinLabels?.();}}
 };

 // Markers: drag to move while editing markers.
 const paintPins=P.paintPins;
 P.paintPins=function(){
  paintPins.call(this);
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
  if(P.editing){P.setEditing(false);return;}
  if(document.getElementById('mpMenu')&&!document.getElementById('mpMenu').hidden){document.getElementById('mpMenu').hidden=true;return;}
  if(P.view.kind!=='tab'){P.view={kind:'tab'};P.selectedId=null;P.renderTabs();P.renderPanel();return;}
  P.close(false);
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
 MapEditor.setLevel=function(levelId){if(P.isOpen())P.setLevel(levelId);};
 MapEditor.toggleList=function(){if(P.isOpen()){P.tab='markers';P.view={kind:'tab'};P.renderTabs();P.renderPanel();P.setSheet('half');}};

 // ---------------------------------------------------------------- Maps › Charts, by kind
 const renderMaps=Render.maps;
 Render.maps=function(...args){
  const out=renderMaps.apply(this,args);
  try{
   const grid=document.querySelector('#screen-maps .map-grid');
   if(grid&&typeof mapsSegment!=='undefined'&&mapsSegment==='charts'){
    const cards=[...grid.children].filter(c=>c.classList.contains('map-card'));
    const idOf=c=>(c.querySelector('.map-card-open')?.getAttribute('onclick')||'').match(/open\('([^']+)'/)?.[1];
    cards.forEach(card=>{
     const m=(state.maps||[]).find(x=>String(x.id)===String(idOf(card)));if(!m)return;
     card.dataset.kind=m.chartType||'place';
     const levels=Utils.mapLevelList(m).length,terr=(state.territories||[]).filter(t=>String(t.chartId)===String(m.id)&&(!t.secret||App.isDM())).length;
     const sub=card.querySelector('.map-card-sub');
     if(sub&&terr&&!sub.querySelector('.mpc-card-terr'))sub.insertAdjacentHTML('beforeend',`<span class="mpc-card-terr"> · ${terr} ${terr===1?'territory':'territories'}</span>`);
     const thumb=card.querySelector('.map-card-thumb');
     if(thumb&&levels>1&&!thumb.querySelector('.mpc-levels'))thumb.insertAdjacentHTML('beforeend',`<span class="mpc-levels">${levels} levels</span>`);
    });
    const kinds=[['world','World charts'],['place','Place charts'],['bastion','Bastion plans']];
    const present=kinds.filter(([k])=>cards.some(c=>(c.dataset.kind||'place')===k));
    if(present.length>1){
     const frag=document.createDocumentFragment();
     present.forEach(([k,label])=>{
      const own=cards.filter(c=>(c.dataset.kind||'place')===k);
      const h=document.createElement('h3');h.className='mpc-grid-head';h.textContent=`${label} · ${own.length}`;frag.append(h);
      own.forEach(c=>frag.append(c));
     });
     grid.prepend(frag);grid.classList.add('mpc-grouped');
    }
   }
  }catch(e){console.warn('Chart grouping failed',e);}
  return out;
 };
})();
