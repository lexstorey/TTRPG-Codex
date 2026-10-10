/* web-v43.3 (Phase 0): ported from the territory prototype. Nothing in the
   app opens it yet; v44 gives it campaign data and a way in. */
/* Factions, history, claims, import and export. Extends MapPreview; never touches campaign saves. */
(()=>{
 const P=MapPreview,oldOpen=P.open,oldMount=P.mount,oldColour=P.colour,oldInspect=P.inspect,oldForm=P.form,oldCancel=P.cancel,oldClose=P.close;
 P.canImport=function(){return !!App.isDM();}; // App.isDM includes Dev mode.
 P.owner=t=>t.controller||t.ruler||'';
 P.bundle=function(rows=this.items,colours=this.ownerColours,events=this.events){return {format:'shackles-territory-preview-v2',territories:rows,ownerColours:colours||{},events:events||[]};};
 P.read=function(){
  try{const data=JSON.parse(localStorage.getItem(this.key())||'[]');this.items=Array.isArray(data)?data:Array.isArray(data.territories)?data.territories:[];this.ownerColours=Array.isArray(data)?{}:data.ownerColours||{};this.events=Array.isArray(data)?[]:data.events||[];this.items=this.items.map(t=>this.cleanTerritory(t));}
  catch{this.items=[];this.ownerColours={};this.events=[];}
 };
 P.cleanTerritory=function(t){return {...t};};
 P.colour=function(t){const colour=this.ownerColours?.[this.owner(t)];return /^#[0-9a-f]{6}$/i.test(colour||'')?colour:oldColour.call(this,t);};
 P.changeEvents=function(before,after){
  const ids=new Set([...before,...after].map(t=>t.id));
  return [...ids].flatMap(id=>{
   const previous=before.find(t=>t.id===id),next=after.find(t=>t.id===id);
   if(JSON.stringify(previous)===JSON.stringify(next))return [];
   const source=!previous&&next?.claimFrom?before.find(t=>t.id===next.claimFrom):null;
   const type=source?'captured':!previous?'created':!next?'removed':this.owner(previous)!==this.owner(next)?'ownership':JSON.stringify(TerritoryGeometry.of(previous))!==JSON.stringify(TerritoryGeometry.of(next))?'boundary':'updated';
   return [{id:crypto.randomUUID(),at:new Date().toISOString(),day:typeof state!=='undefined'?state.campaign?.currentDay:null,type,territoryId:id,chartId:(next||previous).chartId,levelId:(next||previous).levelId,name:(next||previous).name,previous:previous?structuredClone(previous):null,next:next?structuredClone(next):null,previousOwner:previous||source?this.referenceLabel(this.owner(previous||source)):'Unassigned',nextOwner:next?this.referenceLabel(this.owner(next)):'Unassigned'}];
  });
 };
 P.commit=function(rows,message,colours=this.ownerColours){
  const events=(this.events||[]).concat(this.changeEvents(this.items,rows)),snapshot=structuredClone(this.bundle());
  try{localStorage.setItem(this.key(),JSON.stringify(this.bundle(rows,colours,events)));}catch{this.status('Browser storage is full or unavailable. Nothing was saved.');return false;}
  this.history.push(snapshot);this.history=this.history.slice(-20);this.items=rows;this.ownerColours=colours||{};this.events=events;this.paintTerritories();this.list();this.legend();this.busy(false);this.status(message);return true;
 };
 P.undo=function(){
  if(this.draft||!this.history.length)return;const snapshot=this.history.at(-1);
  try{localStorage.setItem(this.key(),JSON.stringify(snapshot));}catch{this.status('Undo could not be saved.');return;}
  this.history.pop();this.items=snapshot.territories;this.ownerColours=snapshot.ownerColours;this.events=snapshot.events;this.paintTerritories();this.list();this.legend();this.busy(false);this.status('Last territory change undone, including ownership history and colours.');
 };
 P.open=function(id,opts={}){
  oldOpen.call(this,id,opts);if(!this.chart||!document.getElementById('mpShell'))return;
  this.editing=false;this.highlightOwner=null;this.individualBorders=false;
  const tools=document.querySelector('.mp-tools');
  tools.insertAdjacentHTML('beforeend','<button id="mpMode" aria-pressed="false">Edit borders</button><details class="mp-more"><summary>Factions</summary><div id="mpLegend"></div></details><button id="mpFull">Full screen</button>');
  document.getElementById('mpFit').parentElement.insertAdjacentHTML('beforeend','<button id="mpFill">Fill view</button><label class="mp-layer"><input id="mpIndividual" type="checkbox">Individual borders</label><button id="mpHistory">Territory history</button>');
  const exit=document.createElement('button');exit.id='mpExitFull';exit.textContent='Exit full screen';document.getElementById('mpShell').append(exit);
  document.getElementById('mpMode').onclick=()=>this.setEditing(!this.editing);
  document.getElementById('mpFull').onclick=()=>this.fullView(true);
  exit.onclick=()=>this.fullView(false);
  document.getElementById('mpFill').onclick=()=>this.fitView(true);
  document.getElementById('mpFit').onclick=()=>this.fitView(false);
  document.getElementById('mpIndividual').onchange=e=>{this.individualBorders=e.target.checked;this.paintTerritories();};
  document.getElementById('mpHistory').onclick=()=>this.showHistory();
  document.getElementById('mpExport').insertAdjacentHTML('afterend','<button id="mpImport">Import borders</button><input id="mpImportFile" type="file" accept=".json,application/json" hidden>');
  document.getElementById('mpImport').hidden=!this.canImport();
  document.getElementById('mpImport').onclick=()=>{if(!this.canImport())return this.status('Only the DM or a developer can import borders.');if(this.draft)return this.status('Save or Cancel your draft before importing.');document.getElementById('mpImportFile').click();};
  document.getElementById('mpImportFile').onchange=async e=>{const file=e.target.files?.[0];if(!file)return;const token=this.token;try{if(file.size>2*1024*1024)throw Error('Use a border file smaller than 2 MB.');const data=JSON.parse(await file.text());if(token!==this.token)return;this.reviewImport(this.planImport(data));}catch(error){if(token===this.token)this.status(error.message||'That border file could not be read.');}finally{e.target.value='';}};
  this.legend();this.setEditing(false);
 };
 P.mount=async function(){await oldMount.call(this);if(!this.map)return;this.panel(false);this.fitView(true);this.legend();this.setEditing(this.editing||false);};
 P.fitView=function(fill){if(!this.map)return;this.map.invalidateSize();const bounds=L.latLngBounds([[0,0],[this.h,this.w]]);if(fill)this.map.setView(bounds.getCenter(),Math.min(4,this.map.getBoundsZoom(bounds,true)));else this.map.fitBounds(bounds);};
 const oldPanel=P.panel;
 P.panel=function(show){oldPanel.call(this,show);requestAnimationFrame(()=>this.map?.invalidateSize({pan:false}));};
 P.fullView=async function(on){
  const shell=document.getElementById('mpShell');shell.classList.toggle('mp-full-view',on);this.panel(false);
  if(on){try{await document.documentElement.requestFullscreen();}catch{ /* Focus view still works when fullscreen is unavailable. */ }}
  else if(document.fullscreenElement){try{await document.exitFullscreen();}catch{}}
  requestAnimationFrame(()=>this.fitView(true));
 };
 P.setEditing=function(on){
  if(this.draft&&!on)return this.status('Save or Cancel before leaving edit mode.');this.editing=on;
  document.getElementById('mpShell')?.classList.toggle('mp-editing',on);
  const button=document.getElementById('mpMode');if(button){button.textContent=on?'Done editing':'Edit borders';button.setAttribute('aria-pressed',String(on));}
  this.paintTerritories();if(this.selectedId)this.inspect(this.selectedId);
 };
 P.legend=function(){
  const host=document.getElementById('mpLegend');if(!host)return;
  const groups=new Map();this.currentItems().forEach(t=>{const owner=this.owner(t);if(!groups.has(owner))groups.set(owner,[]);groups.get(owner).push(t);});
  const visibleRefs=this.refs();
  host.innerHTML='<button id="mpClearFocus">Show all owners</button>'+[...groups].map(([owner,rows],i)=>`<div class="mp-legend-row"><button data-owner-index="${i}" aria-pressed="${this.highlightOwner===owner}"><span class="mp-swatch" style="background:${this.colour(rows[0])}"></span>${this.esc(owner?this.referenceLabel(owner):'Unassigned')} <small>${rows.length}</small></button>${owner&&visibleRefs.some(r=>r.value===owner)?`<input type="color" aria-label="Colour for ${this.esc(this.referenceLabel(owner))}" data-colour-index="${i}" value="${this.colour(rows[0])}">`:''}</div>`).join('')+'<p class="mp-note">Select an owner to highlight their lands. Colours apply across every local chart.</p>';
  const entries=[...groups.keys()];
  host.querySelectorAll('[data-owner-index]').forEach(b=>b.onclick=()=>{this.highlightOwner=entries[+b.dataset.ownerIndex];this.paintTerritories();this.legend();});
  host.querySelectorAll('[data-colour-index]').forEach(input=>{input.disabled=!!this.draft;input.onchange=()=>{if(this.draft)return;this.commit(this.items,'Owner colour updated on all local charts.',{...this.ownerColours,[entries[+input.dataset.colourIndex]]:input.value});};});
  document.getElementById('mpClearFocus').onclick=()=>{this.highlightOwner=null;this.paintTerritories();this.legend();};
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
 P.inspect=function(id){
  this.selectedId=id;oldInspect.call(this,id);const t=this.currentItems().find(t=>t.id===id);if(!t)return;
  const panel=document.getElementById('mpPanel');
  panel.querySelectorAll('.mp-fact').forEach((fact,i)=>{
   const value=i===0?t.ruler:t.controller,ref=this.refs().find(r=>r.value===value);if(!ref)return;
   const record=CodexEntries.get(ref.type,ref.id);if(!record)return;
   const name=this.referenceLabel(value),src=Utils.safeImageUrl(CodexEntries.image(ref.type,record,'connection')||'');
   const initials=(name.match(/[\p{L}\p{N}]+/gu)||[]).slice(0,2).map(w=>w[0]).join('').toUpperCase();
   fact.querySelector('dd').insertAdjacentHTML('afterbegin',`<span class="mp-avatar-stack"><button class="mp-owner-avatar" aria-label="Open ${this.esc(name)}" data-avatar-reference="${this.esc(value)}"><span aria-hidden="true">${this.esc(initials||'?')}</span>${src?`<img src="${this.esc(src)}" alt="" decoding="async">`:''}</button></span>`);
  });
  panel.querySelectorAll('[data-avatar-reference]').forEach(b=>b.onclick=()=>this.openReference(b.dataset.avatarReference));
  panel.querySelectorAll('.mp-owner-avatar img').forEach(img=>img.onerror=()=>img.remove());
  panel.querySelector('.mp-chip').insertAdjacentHTML('afterend',`<p class="mp-politics">♜ ${this.esc(this.politicalText(t))}</p>`);
  const actions=panel.querySelector('.mp-actions');actions.insertAdjacentHTML('afterbegin','<button id="mpClaim">Claim land</button>');
  document.getElementById('mpClaim').onclick=()=>{if(!this.editing)this.setEditing(true);this.draw(t);};
  ['mpEdit','mpDelete','mpClaim'].forEach(key=>document.getElementById(key).hidden=!this.editing);
  document.getElementById('mpBack').onclick=()=>{this.selectedId=null;this.list();};
  const log=this.visibleEvents().filter(e=>e.territoryId===id).slice(-5).reverse();
  if(log.length)panel.insertAdjacentHTML('beforeend','<details class="mp-record-history"><summary>Recent territory changes</summary>'+log.map(e=>this.historyRow(e)).join('')+'</details>');
 };
 P.historyRow=function(e){return `<p class="mp-history-row">Day ${this.esc(e.day??'?')} · ${this.esc(e.name)}<br>${this.esc(e.type==='captured'?e.nextOwner+' captured land from '+e.previousOwner:e.type==='ownership'?e.previousOwner+' → '+e.nextOwner:e.type==='boundary'?'Boundary changed':e.type==='removed'?'Fully removed':e.type==='created'?'Created · '+e.nextOwner:'Updated')}</p>`;};
 P.visibleEvents=function(){return (this.events||[]).filter(e=>e.chartId===this.chart.id&&String(e.levelId)===String(this.levelId)&&([e.previous,e.next].filter(Boolean).every(t=>!t.secret||App.isDM())));};
 P.showHistory=function(){
  this.selectedId=null;const panel=document.getElementById('mpPanel');panel.classList.remove('mp-empty');
  panel.innerHTML='<h2>Territory history</h2>'+this.visibleEvents().slice().reverse().map(e=>this.historyRow(e)).join('')+'<button id="mpHistoryBack">All territories</button>';
  document.getElementById('mpHistoryBack').onclick=()=>this.list();this.panel(true);panel.scrollTop=0;
 };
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
  const incoming=data.territories.map(raw=>{
   if(!raw||typeof raw.id!=='string'||!raw.id||raw.id.length>200||ids.has(raw.id))throw Error('The file contains missing or duplicate territory IDs.');ids.add(raw.id);
   if(raw.chartId!==this.chart.id||String(raw.levelId)!==String(this.levelId))throw Error('Open the chart and level this file was exported from before importing.');
   if(raw.secret&&!App.isDM())throw Error('DM-only borders require DM access.');
   const existing=this.items.find(t=>t.id===raw.id);if(existing&&(existing.chartId!==this.chart.id||String(existing.levelId)!==String(this.levelId)||existing.secret&&!App.isDM()))throw Error('A territory ID belongs to another chart or a private border.');
   for(const key of ['ruler','controller'])if(raw[key]&&!refs.has(raw[key]))throw Error('A linked ruler or controller is missing from this campaign. Add the Codex entry first.');
   const geometry=TerritoryGeometry.of(raw);if(!TerritoryGeometry.valid(geometry))throw Error('The file contains an invalid border.');
   if(typeof raw.name!=='string'||!raw.name.trim()||raw.name.length>120||typeof raw.notes!=='undefined'&&typeof raw.notes!=='string'||(raw.notes||'').length>20000)throw Error('A territory name or note is invalid.');
   if(!['Independent','Allied','Occupied','Contested','Unknown'].includes(raw.status))throw Error('The file contains an unknown territory status.');
   if(!/^#[0-9a-f]{6}$/i.test(raw.colour||''))throw Error('The file contains an invalid colour.');
   return this.cleanTerritory({id:raw.id,chartId:raw.chartId,levelId:String(raw.levelId),name:raw.name.trim(),notes:raw.notes||'',status:raw.status,ruler:raw.ruler||'',controller:raw.controller||'',colour:raw.colour,secret:!!raw.secret,geometry:structuredClone(geometry),vertices:structuredClone(geometry[0][0])});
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
 // One toolbar dropdown at a time; dismiss menus on outside clicks or Escape.
 document.addEventListener('pointerdown',e=>{const shell=document.getElementById('mpShell');if(!shell)return;const keep=e.target.closest('.mp-tools details');shell.querySelectorAll('.mp-tools details[open]').forEach(d=>{if(d!==keep)d.open=false;});});
 document.addEventListener('click',e=>{const summary=e.target.closest('.mp-tools summary');if(summary){const importer=document.getElementById('mpImport');if(importer)importer.hidden=!P.canImport();summary.parentElement.parentElement.querySelectorAll('details[open]').forEach(d=>{if(d!==summary.parentElement)d.open=false;});}else if(e.target.closest('.mp-tools button'))document.querySelectorAll('#mpShell .mp-tools details[open]').forEach(d=>d.open=false);});
 document.addEventListener('keydown',e=>{if(e.key==='Escape')document.querySelectorAll('#mpShell .mp-tools details[open]').forEach(d=>d.open=false);});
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
