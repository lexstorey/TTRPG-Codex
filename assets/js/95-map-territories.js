/* web-v43.3: ported from the territory prototype. v44.0 made its borders
   campaign data (97), v44.1 made it the chart viewer (98), and v44.3 removed
   what those replaced. */
/* Faction colours, history events, claims, full screen, import and export. Extends MapPreview. */
(()=>{
 const P=MapPreview,oldMount=P.mount,oldColour=P.colour,oldForm=P.form,oldCancel=P.cancel,oldClose=P.close;
 P.canImport=function(){return !!App.isDM();}; // App.isDM includes Dev mode.
 P.owner=t=>t.controller||t.ruler||'';
 P.bundle=function(rows=this.items,colours=this.ownerColours,events=this.events){return {format:'shackles-territory-preview-v2',territories:rows,ownerColours:colours||{},events:events||[]};};
 P.cleanTerritory=function(t){return {...t};};
 P.colour=function(t){const colour=this.ownerColours?.[this.owner(t)];return /^#[0-9a-f]{6}$/i.test(colour||'')?colour:oldColour.call(this,t);};
 P.changeEvents=function(before,after){
  const ids=new Set([...before,...after].map(t=>t.id));
  return [...ids].flatMap(id=>{
   const previous=before.find(t=>t.id===id),next=after.find(t=>t.id===id);
   if(JSON.stringify(previous)===JSON.stringify(next))return [];
   const source=!previous&&next?.claimFrom?before.find(t=>t.id===next.claimFrom):null;
   const type=source?'captured':!previous?'created':!next?'removed':this.owner(previous)!==this.owner(next)?'ownership':JSON.stringify(TerritoryGeometry.of(previous))!==JSON.stringify(TerritoryGeometry.of(next))?'boundary':'updated';
   return [{id:(crypto.randomUUID?.()||Utils.uid("ter")),at:new Date().toISOString(),day:typeof state!=='undefined'?state.campaign?.currentDay:null,type,territoryId:id,chartId:(next||previous).chartId,levelId:(next||previous).levelId,name:(next||previous).name,previous:previous?Utils.clone(previous):null,next:next?Utils.clone(next):null,previousOwner:previous||source?this.referenceLabel(this.owner(previous||source)):'Unassigned',nextOwner:next?this.referenceLabel(this.owner(next)):'Unassigned'}];
  });
 };
 P.mount=async function(){await oldMount.call(this);if(!this.map)return;this.panel(false);this.fitView(true);this.legend();this.setEditing(this.editing||false);};
 P.fitView=function(fill){if(!this.map)return;this.map.invalidateSize();const bounds=L.latLngBounds([[0,0],[this.h,this.w]]);if(fill)this.map.setView(bounds.getCenter(),Math.min(4,this.map.getBoundsZoom(bounds,true)));else this.map.fitBounds(bounds);};
 P.fullView=async function(on){
  const shell=document.getElementById('mpShell');shell.classList.toggle('mp-full-view',on);this.panel(false);
  if(on){try{await document.documentElement.requestFullscreen();}catch{ /* Focus view still works when fullscreen is unavailable. */ }}
  else if(document.fullscreenElement){try{await document.exitFullscreen();}catch{}}
  requestAnimationFrame(()=>this.fitView(true));
 };
 P.paintTerritories=function(){
  if(!this.map)return;if(this.territoryGroup)this.map.removeLayer(this.territoryGroup);this.territoryGroup=L.layerGroup();this.layers=new Map();
  if(!this.territoriesOn)return;
  const rows=this.currentItems().filter(t=>this.draft?.id!==t.id&&TerritoryGeometry.of(t).length),groups=new Map();
  rows.forEach(t=>{const key=this.owner(t)||'unassigned:'+t.id;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(t);});
  groups.forEach(group=>{
   let geometry;try{geometry=polygonClipping.union(...group.map(t=>TerritoryGeometry.of(t)));}catch{geometry=group.flatMap(t=>TerritoryGeometry.of(t));}
   const dim=this.highlightOwner!==null&&this.owner(group[0])!==this.highlightOwner;
   L.polygon(this.leafletGeometry({geometry}),{color:this.colour(group[0]),weight:2,opacity:dim?.15:.9,fillOpacity:dim?.035:.24,dashArray:group.every(t=>t.status==='Contested')?'7 5':null,interactive:false,pmIgnore:true,snapIgnore:true}).addTo(this.territoryGroup);
  });
  rows.forEach(t=>{
   const dim=this.highlightOwner!==null&&this.owner(t)!==this.highlightOwner;
   const polygon=L.polygon(this.leafletGeometry(t),{color:this.colour(t),weight:this.individualBorders||this.editing||t.status==='Contested'?2:0,opacity:dim?.15:.8,fillOpacity:0,pmIgnore:false,snapIgnore:false,allowEditing:false,allowRemoval:false,dashArray:t.status==='Contested'?'7 5':null}).addTo(this.territoryGroup);
   polygon.bindTooltip(this.esc(t.name)+'<br>♜ '+this.esc(this.politicalText(t)),{sticky:true});polygon.on('click',()=>{if(!this.draft)this.inspect(t.id);});this.layers.set(t.id,polygon);
  });this.territoryGroup.addTo(this.map);
 };
 P.politicalText=function(t){return 'Ruled by '+this.referenceLabel(t.ruler)+(t.controller?' · '+(t.status==='Occupied'?'Occupied by ':'Controlled by ')+this.referenceLabel(t.controller):'');};
 P.visibleEvents=function(){return (this.events||[]).filter(e=>e.chartId===this.chart.id&&String(e.levelId)===String(this.levelId)&&([e.previous,e.next].filter(Boolean).every(t=>!t.secret||App.isDM())));};
 P.draw=function(source=null){
  if(!this.map||this.draft)return;if(!this.editing)return this.status('Choose Edit borders first.');
  this.claimSource=source;this.draft={pending:true};this.legend();
  this.map.pm.enableDraw('Polygon',{allowSelfIntersection:false,continueDrawing:false,snappable:true,snapDistance:15,snapSegment:true,pathOptions:{color:'#b58d2c',fillOpacity:.18}});
  const panel=document.getElementById('mpPanel');panel.classList.add('mp-empty');panel.innerHTML=`<h2>${source?'Claim land':'Draw territory'}</h2><p>${source?'Draw the area being claimed from '+this.esc(source.name)+'.':'Tap corners around the territory.'} Finish after at least three corners.</p><div class="mp-actions"><button id="mpLastCorner">Undo last corner</button><button id="mpFinish" class="mp-primary">Finish</button><button id="mpCancelDraw">Cancel</button></div>`;
  // Small adapter for the pinned Geoman 2.20.2 toolbar actions.
  document.getElementById('mpLastCorner').onclick=()=>{const draw=this.map.pm.Draw.Polygon,count=draw._layer?.getLatLngs()?.length||0;if(!count)return;if(count===1){const source=this.claimSource;this.cancel(false);this.draw(source);}else draw._removeLastVertex();};
  document.getElementById('mpFinish').onclick=()=>{const draw=this.map.pm.Draw.Polygon;if((draw._layer?.getLatLngs()?.length||0)<3)return this.status('Add at least three corners before finishing.');draw._finishShape();};
  document.getElementById('mpCancelDraw').onclick=()=>this.cancel();this.busy(true);this.panel(true);
 };
 P.form=function(){
  if(this.claimSource&&!this.items.some(t=>t.id===this.draft.id)){
   this.draft.name='Claim · '+this.claimSource.name;this.draft.ruler=this.claimSource.ruler;this.draft.controller='';this.draft.status='Occupied';this.draft.claimFrom=this.claimSource.id;this.draft.secret=!!this.claimSource.secret;
  }
  oldForm.call(this);this.legend();
  if(this.claimSource)document.getElementById('mpPanel').querySelector('h2').textContent='Claim land';
 };
 const oldSave=P.save;
 P.save=function(){if(this.claimSource&&!document.getElementById('mpController').value)return this.status('Choose the faction or leader claiming this land.');oldSave.call(this);};
 P.cancel=function(announce=true){this.claimSource=null;oldCancel.call(this,announce);this.legend();};
 P.export=function(){const data=this.bundle(this.currentItems().map(t=>({...t,colour:this.colour(t)})),Object.fromEntries(Object.entries(this.ownerColours||{}).filter(([owner])=>this.currentItems().some(t=>this.owner(t)===owner))),this.visibleEvents());const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='borders.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
 P.planImport=function(data){
  if(!this.canImport())throw Error('Only the DM or a developer can import borders.');
  if(this.draft)throw Error('Save or Cancel your draft before importing.');
  if(!data||!['shackles-territory-preview-v1','shackles-territory-preview-v2','shackles-territories-v2'].includes(data.format)||!Array.isArray(data.territories)||!data.territories.length||data.territories.length>2000)throw Error('Choose a borders JSON export containing 1–2,000 territories.');
  const ids=new Set(),refs=new Set(this.refs().map(r=>r.value));
  // v44.9: a file made outside the app (Gazetteer borders) has no chart id; it is placed on the open chart and level.
  const onOpen=data.placeOnOpenChart===true;
  const incoming=data.territories.map(raw=>{
   if(onOpen&&raw&&typeof raw==='object')raw={...raw,chartId:this.chart.id,levelId:String(this.levelId)};
   if(!raw||typeof raw.id!=='string'||!raw.id||raw.id.length>200||ids.has(raw.id))throw Error('The file contains missing or duplicate territory IDs.');ids.add(raw.id);
   if(raw.chartId!==this.chart.id||String(raw.levelId)!==String(this.levelId))throw Error('Open the chart and level this file was exported from before importing.');
   if(raw.secret&&!App.isDM())throw Error('DM-only borders require DM access.');
   const existing=this.items.find(t=>t.id===raw.id);if(existing&&(existing.chartId!==this.chart.id||String(existing.levelId)!==String(this.levelId)||existing.secret&&!App.isDM()))throw Error('A territory ID belongs to another chart or a private border.');
   for(const key of ['ruler','controller'])if(raw[key]&&!refs.has(raw[key]))throw Error('A linked ruler or controller is missing from this campaign. Add the Codex entry first.');
   const geometry=TerritoryGeometry.of(raw);if(!TerritoryGeometry.valid(geometry))throw Error('The file contains an invalid border.');
   if(typeof raw.name!=='string'||!raw.name.trim()||raw.name.length>120||typeof raw.notes!=='undefined'&&typeof raw.notes!=='string'||(raw.notes||'').length>20000)throw Error('A territory name or note is invalid.');
   if(!['Independent','Owned','Allied','Occupied','Contested','Unknown'].includes(raw.status))throw Error('The file contains an unknown territory status.');
   if(!/^#[0-9a-f]{6}$/i.test(raw.colour||''))throw Error('The file contains an invalid colour.');
   return this.cleanTerritory({id:raw.id,chartId:raw.chartId,levelId:String(raw.levelId),name:raw.name.trim(),notes:raw.notes||'',status:raw.status,ruler:raw.ruler||'',controller:raw.controller||'',colour:raw.colour,secret:!!raw.secret,geometry:Utils.clone(geometry),vertices:Utils.clone(geometry[0][0])});
  });
  const colours={...this.ownerColours};for(const [owner,colour] of Object.entries(data.ownerColours||{})){if(incoming.some(t=>this.owner(t)===owner)&&refs.has(owner)&&/^#[0-9a-f]{6}$/i.test(colour))colours[owner]=colour;}
  const updated=incoming.filter(t=>this.items.some(old=>old.id===t.id)).length;
  return {rows:this.items.filter(t=>!ids.has(t.id)).concat(incoming),colours,incoming,updated,added:incoming.length-updated,before:JSON.stringify(this.bundle())};
 };
 P.reviewImport=function(plan){
  if(!this.canImport()){this.pendingImport=null;return this.status('Only the DM or a developer can import borders.');}
  this.pendingImport=plan;this.selectedId=null;const panel=document.getElementById('mpPanel');panel.classList.remove('mp-empty');
  panel.innerHTML=`<h2>Import borders</h2><p>${plan.added} new · ${plan.updated} existing borders to update</p><p>Other borders stay in place. Matching IDs are updated; shared faction colours in the file apply to that faction. Imported changes are recorded in your history. Undo restores the previous borders and colours.</p><ul>${plan.incoming.slice(0,12).map(t=>`<li>${this.esc(t.name)}</li>`).join('')}</ul>${plan.incoming.length>12?`<p>And ${plan.incoming.length-12} more</p>`:''}<div class="mp-actions"><button id="mpConfirmImport" class="mp-primary">Import ${plan.incoming.length} ${plan.incoming.length===1?'border':'borders'}</button><button id="mpCancelImport">Cancel</button></div>`;
  document.getElementById('mpConfirmImport').onclick=()=>{if(!this.canImport()){this.pendingImport=null;this.list();this.status('Only the DM or a developer can import borders. Nothing was imported.');return;}if(this.pendingImport!==plan)return;if(this.draft||plan.before!==JSON.stringify(this.bundle())){this.pendingImport=null;this.list();this.status('Borders changed during the review. Import the file again to review the latest changes.');return;}if(this.commit(plan.rows,'Borders imported. Undo restores the previous borders.',plan.colours)){this.pendingImport=null;this.list();}};
  document.getElementById('mpCancelImport').onclick=()=>{this.pendingImport=null;this.list();};this.panel(true);
 };
 P.endCodexPeek=function(){
  const peek=this.codexPeek;if(!peek)return;
  this.codexPeek=null;peek.observer?.disconnect();
  if(peek.next?.parentNode===peek.parent)peek.parent.insertBefore(peek.backdrop,peek.next);else peek.parent.append(peek.backdrop);
  peek.nodes.forEach(([node,wasInert])=>node.inert=wasInert);
  peek.backdrop.classList.remove('mp-codex-overlay');
  if(peek.focus?.isConnected)peek.focus.focus({preventScroll:true});
 };
 P.openReference=function(value){
  const ref=this.refs().find(r=>r.value===value),shell=document.getElementById('mpShell');if(!ref||!shell)return;
  this.endCodexPeek();
  const backdrop=document.getElementById('modalBackdrop');
  const peek={backdrop,parent:backdrop.parentNode,next:backdrop.nextSibling,focus:document.activeElement,nodes:[...shell.children].map(n=>[n,n.inert])};
  this.codexPeek=peek;peek.nodes.forEach(([node])=>node.inert=true);
  backdrop.classList.add('mp-codex-overlay');
  try{CodexEntries.open(ref.type,ref.id);}catch(error){this.endCodexPeek();throw error;}
  if(!backdrop.classList.contains('active')){this.endCodexPeek();return;}
  peek.observer=new MutationObserver(()=>{if(!backdrop.classList.contains('active'))this.endCodexPeek();});
  peek.observer.observe(backdrop,{attributes:true,attributeFilter:['class']});
 };
 P.close=function(check=true){if(check&&this.draft)return oldClose.call(this,check);this.endCodexPeek();if(document.fullscreenElement&&document.getElementById('mpShell')?.classList.contains('mp-full-view'))document.exitFullscreen().catch(()=>{});this.selectedId=null;this.claimSource=null;this.pendingImport=null;return oldClose.call(this,check);};
 document.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement)document.getElementById('mpShell')?.classList.remove('mp-full-view');P.map?.invalidateSize();});
})();
