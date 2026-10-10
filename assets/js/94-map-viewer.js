/* web-v43.3 (Phase 0): ported from the territory prototype. Nothing in the
   app opens it yet; v44 gives it campaign data and a way in. */
/* Territory viewer. Since v44.0 its storage (read, commit, undo) is campaign state, in 97. */
// Leaflet 1.9.4 normally refreshes SVG clipping only after a pan ends.
// Refresh once per animation frame while moving, without rebuilding territory geometry.
const TerritoryPanRenderer = L.SVG.extend({
  getEvents(){return {...L.SVG.prototype.getEvents.call(this),move:this.queuePanRefresh};},
  queuePanRefresh(){
    if(this.panFrame!=null)return;
    this.panFrame=L.Util.requestAnimFrame(()=>{this.panFrame=null;if(this._map)this._update();});
  },
  onRemove(){if(this.panFrame!=null)L.Util.cancelAnimFrame(this.panFrame);this.panFrame=null;L.SVG.prototype.onRemove.call(this);}
});
const MapPreview = {
  standalone:false, map:null, chart:null, levelId:null, items:[], history:[], draft:null,
  toLeaflet(x,y,w,h) { return [(1-y)*h,x*w]; },
  fromLeaflet(latlng,w,h) { return [latlng.lng/w,1-latlng.lat/h]; },
  esc(value) { return Utils.esc(String(value ?? '')); },
  key() { return 'shackles-territories-draft:'+ (typeof Campaign !== 'undefined' ? Campaign.localKey('territories') : 'local'); },
  read() {
    try { const rows=JSON.parse(localStorage.getItem(this.key()) || '[]'); this.items=Array.isArray(rows)?rows:[]; }
    catch { this.items=[]; }
  },
  visible(record) { return !Utils.canViewSecret || Utils.canViewSecret(record); },
  refs() {
    const list=[];
    [['npc','NPC'],['player','Character'],['pc','Fallen character'],['org','Organisation'],['location','Place']].forEach(([type,label])=>{
      CodexEntries.records(type).filter(r=>CodexEntries.visible(type,r)).forEach(r=>list.push({value:type+':'+r.id,name:CodexEntries.name(type,r)||'Unnamed',label,type,id:r.id}));
    });
    return list;
  },
  colour(t) {
    // Stable Codex IDs keep faction colours consistent across charts and reloads.
    const owner=t.controller||t.ruler;
    if(!owner)return t.colour||'#b58d2c';
    let hash=2166136261;
    for(const c of owner)hash=Math.imul(hash^c.charCodeAt(0),16777619)>>>0;
    const hue=hash%360, saturation=.48, lightness=.42;
    const a=saturation*Math.min(lightness,1-lightness);
    const channel=n=>{const k=(n+hue/30)%12;return Math.round(255*(lightness-a*Math.max(-1,Math.min(k-3,9-k,1)))).toString(16).padStart(2,'0');};
    return '#'+channel(0)+channel(8)+channel(4);
  },
  status(text) { const el=document.getElementById('mpStatus'); if(el){clearTimeout(this.statusTimer);el.textContent=text;el.hidden=!text;this.statusTimer=setTimeout(()=>{el.hidden=true;},6500);} },
  open(id,opts={}) {
    const chart=(state.maps||[]).find(m=>String(m.id)===String(id));
    if(!chart || !this.visible(chart)) return;
    this.close(false); this.pinGroup=null;this.territoryGroup=null; this.chart=chart; this.levelId=String(opts.levelId || Utils.mapPrimaryLevel(chart)?.id || chart.id);
    this.read(); this.history=[]; this.draft=null; this.pinsOn=true; this.territoriesOn=true;this.pinKinds=new Set(MapEditor.kindOrder);this.regionNames=true;
    const el=document.createElement('section');el.id='mpShell';el.className='mp-shell';
    el.innerHTML=`<nav class="mp-bar mp-tools"><button id="mpClose" aria-label="Back to original map" title="Back to original map">← Map</button><label class="mp-layer"><input type="checkbox" id="mpPins" checked>Pins</label><label class="mp-layer"><input type="checkbox" id="mpTerritories" checked>Territories</label><details class="mp-more mp-pin-filters"><summary>Pin types</summary><div id="mpPinFilters"></div></details><button id="mpDraw" class="mp-primary" aria-label="Draw territory">Draw territory</button><button id="mpUndo" disabled>Undo</button><details class="mp-more"><summary>More</summary><div><button id="mpFit">Fit chart</button><button id="mpExport">Export borders</button></div></details></nav>
      <div class="mp-body"><div id="mpMap" class="mp-map" aria-label="Interactive campaign chart"></div><aside id="mpPanel" class="mp-panel mp-empty"></aside><button id="mpPanelToggle" class="mp-panel-toggle" aria-expanded="true">Hide details</button></div><div id="mpStatus" class="mp-status" role="status" hidden></div>`;
    document.body.append(el);
    this.bodyOverflow=document.body.style.overflow;document.body.style.overflow='hidden';
    const bind=(id,fn)=>document.getElementById(id).addEventListener('click',fn);
    bind('mpClose',()=>{if(this.draft)return this.status('Save or Cancel the draft before leaving.');const id=this.chart.id,levelId=this.levelId;this.close();MapEditor.open(id,{levelId});});
    bind('mpDraw',()=>this.draw());bind('mpUndo',()=>this.undo());
    bind('mpPanelToggle',()=>this.panel(!document.getElementById('mpShell').classList.contains('mp-panel-collapsed')?false:true));
    bind('mpFit',()=>this.map?.fitBounds([[0,0],[this.h,this.w]]));bind('mpExport',()=>this.export());
    document.getElementById('mpPins').onchange=e=>{this.pinsOn=e.target.checked;this.paintPins();};
    document.getElementById('mpTerritories').onchange=e=>{this.territoriesOn=e.target.checked;this.paintTerritories();};
    this.pinFilters();this.mount();
  },
  async mount() {
    const token=this.token=(this.token||0)+1;
    if(this.map)this.map.remove();this.map=null;this.pinGroup=null;this.territoryGroup=null;
    const levels=Utils.mapLevelList(this.chart),level=levels.find(l=>String(l.id)===this.levelId)||levels[0];
    const src=Utils.mapLevelSrc(this.chart,level);
    if(!src){this.status('This chart has no image yet.');this.list();return;}
    const img=new Image();img.src=src;
    try{await img.decode();}catch{this.status('Could not load this chart image.');return;}
    if(token!==this.token||!document.getElementById('mpMap'))return;
    this.w=img.naturalWidth;this.h=img.naturalHeight;
    this.map=L.map('mpMap',{crs:L.CRS.Simple,renderer:new TerritoryPanRenderer({padding:.5}),minZoom:-5,maxZoom:4,zoomSnap:.1,zoomDelta:.5,attributionControl:true});
    L.imageOverlay(src,[[0,0],[this.h,this.w]],{pmIgnore:true}).addTo(this.map);
    this.map.fitBounds([[0,0],[this.h,this.w]]);
    this.map.pm.setGlobalOptions({allowSelfIntersection:false,snappable:true,snapDistance:15});
    this.map.on('pm:create',e=>{
      if(e.shape!=='Polygon'){this.map.removeLayer(e.layer);return;}
      this.map.pm.disableDraw();this.draftLayer=e.layer;
      this.draftLayer.pm.enable({allowSelfIntersection:false,snappable:true});
      this.draft={id:crypto.randomUUID(),chartId:this.chart.id,levelId:this.levelId,name:'New territory',colour:'#b58d2c',status:'Independent',ruler:'',controller:'',notes:'',secret:false,vertices:this.vertices(e.layer)};
      this.form();this.status('Border finished. Name it and choose links, then Save.');
    });
    this.paintPins();this.paintTerritories();this.list();
    if(window.matchMedia('(max-width:650px)').matches)this.panel(false);
    this.status('');
  },
  geometryFromLayer(layer){
    const g=layer.toGeoJSON(false).geometry;
    const polygons=g.type==='Polygon'?[g.coordinates]:g.coordinates;
    return polygons.map(p=>p.map(r=>r.map(([x,y])=>[x/this.w,1-y/this.h])));
  },
  vertices(layer){return this.geometryFromLayer(layer)[0][0];},
  leafletGeometry(t){return TerritoryGeometry.of(t).map(p=>p.map(r=>r.map(([x,y])=>this.toLeaflet(x,y,this.w,this.h))));},
  panel(show){const shell=document.getElementById('mpShell'),b=document.getElementById('mpPanelToggle');if(!shell||!b)return;shell.classList.toggle('mp-panel-collapsed',!show);b.textContent=show?'Hide details':this.draft?'Show editor':'Territories';b.setAttribute('aria-expanded',String(show));},
  visiblePins(){return Utils.pinsOnMapLevel(this.chart,this.levelId).filter(p=>!Utils.canViewMapPin||Utils.canViewMapPin(this.chart,p));},
  pinFilters(){
    const el=document.getElementById('mpPinFilters');if(!el)return;
    const pins=this.visiblePins(),kind=p=>Utils.normalizeMapPinKind(p.kind,this.chart.chartType);
    el.innerHTML=MapEditor.kindsForMap(this.chart).map(k=>`<label class="mp-layer"><input type="checkbox" data-kind="${k}" ${this.pinKinds.has(k)?'checked':''}>${this.esc(MapEditor.kindMeta(k).short)} ${pins.filter(p=>kind(p)===k).length}</label>`).join('')+'<label class="mp-layer"><input id="mpRegionNames" type="checkbox" '+(this.regionNames?'checked':'')+'>Regions as names</label><button id="mpCleanPins">Settlements & holdings</button><button id="mpAllPins">Show all</button><button id="mpHidePins">Hide all</button>';
    el.querySelectorAll('[data-kind]').forEach(i=>i.onchange=()=>{if(i.checked)this.pinKinds.add(i.dataset.kind);else this.pinKinds.delete(i.dataset.kind);this.paintPins();});
    document.getElementById('mpRegionNames').onchange=e=>{this.regionNames=e.target.checked;this.paintPins();};
    const set=kinds=>{this.pinKinds=new Set(kinds);this.pinFilters();this.paintPins();};
    document.getElementById('mpCleanPins').onclick=()=>set(['port','holding']);
    document.getElementById('mpAllPins').onclick=()=>set(MapEditor.kindOrder);
    document.getElementById('mpHidePins').onclick=()=>{this.regionNames=false;set([]);};
  },
  openPinLocation(p){
    if(this.draft)return;
    const id=this.chart.id,levelId=this.levelId;this.close();
    MapEditor.open(id,{levelId,pinId:p.id,openPinInfo:true});
  },
  bindPinHold(pin,p){
    pin.on('add',()=>{
      const el=pin.getElement();if(!el)return;
      let timer=null,start=null,fired=false;
      const cancel=()=>{clearTimeout(timer);timer=null;el.querySelector('.map-pin')?.classList.remove('is-hold-pending');};
      el.addEventListener('pointerdown',e=>{
        cancel();if(this.draft||(e.pointerType==='mouse'&&e.button!==0))return;
        start={x:e.clientX,y:e.clientY,id:e.pointerId};fired=false;
        const marker=el.querySelector('.map-pin');marker?.style.setProperty('--marker-hold-ms',`${MapEditor.HOLD_MS}ms`);marker?.classList.add('is-hold-pending');
        timer=setTimeout(()=>{fired=true;cancel();this.openPinLocation(p);},MapEditor.HOLD_MS);
      });
      el.addEventListener('pointermove',e=>{if(start&&Math.hypot(e.clientX-start.x,e.clientY-start.y)>8)cancel();});
      ['pointerup','pointercancel','pointerleave'].forEach(event=>el.addEventListener(event,cancel));
      el.addEventListener('contextmenu',e=>e.preventDefault());
      el.addEventListener('click',e=>{if(fired){e.preventDefault();e.stopImmediatePropagation();fired=false;}},true);
      const container=this.map.getContainer(),otherPointer=e=>{if(start&&e.pointerId!==start.id)cancel();};
      container.addEventListener('pointerdown',otherPointer);
      pin.on('remove',()=>{cancel();container.removeEventListener('pointerdown',otherPointer);});
    });
  },
  paintPins(){
    if(!this.map)return;if(this.pinGroup)this.map.removeLayer(this.pinGroup);this.pinGroup=L.layerGroup();
    if(!this.pinsOn)return;
    this.visiblePins().forEach(p=>{
      const kind=Utils.normalizeMapPinKind(p.kind,this.chart.chartType),isRegion=kind==='region'&&this.regionNames;
      if(!this.pinKinds.has(kind)&&!isRegion)return;
      const meta=MapEditor.kindMeta(kind);
      const icon=L.divIcon({className:isRegion?'mp-region-icon':'mp-pin-icon',iconSize:[20,20],iconAnchor:[10,10],html:isRegion?`<span class="mp-region-name">${this.esc(p.label)}</span>`:`<div class="map-pin ${meta.cls}"><span class="map-pin-dot"></span><span class="map-pin-hold-ring" aria-hidden="true"><svg viewBox="0 0 28 28"><circle cx="14" cy="14" r="11"></circle></svg></span><span class="map-pin-label">${this.esc(p.label)}</span></div>`});
      const pin=L.marker(this.toLeaflet(p.x,p.y,this.w,this.h),{icon,pmIgnore:true,title:p.label||'Pin'});
      this.bindPinHold(pin,p);pin.addTo(this.pinGroup);
      pin.on('click',()=>{if(!this.draft)this.pinInfo(p);});
    });this.pinGroup.addTo(this.map);
  },
  currentItems(){return this.items.filter(t=>t.chartId===this.chart.id&&String(t.levelId)===this.levelId&&(!t.secret||App.isDM()));},
  paintTerritories(){
    if(!this.map)return;if(this.territoryGroup)this.map.removeLayer(this.territoryGroup);this.territoryGroup=L.layerGroup();this.layers=new Map();
    if(!this.territoriesOn)return;
    this.currentItems().forEach(t=>{
      if(this.draft?.id===t.id)return;
      if(!TerritoryGeometry.of(t).length)return;
      const polygon=L.polygon(this.leafletGeometry(t),{color:this.colour(t),weight:3,fillOpacity:.16,pmIgnore:true,dashArray:t.status==='Contested'?'7 5':null}).addTo(this.territoryGroup);
      polygon.bindTooltip(this.esc(t.name),{sticky:true});polygon.on('click',()=>{if(!this.draft)this.inspect(t.id);});this.layers.set(t.id,polygon);
    });this.territoryGroup.addTo(this.map);
  },
  list(){
    const panel=document.getElementById('mpPanel');if(!panel)return;panel.classList.add('mp-empty');
    panel.innerHTML=`<h2>${this.esc(this.chart.name)}</h2><p>Territories on this level</p>${this.currentItems().map(t=>`<button class="mp-territory" data-territory="${this.esc(t.id)}">${this.esc(t.name)}<br><small>${this.esc(t.status)}</small></button>`).join('')||'<p class="mp-note">No borders yet. Choose Edit borders to draw a territory.</p>'}`;
    panel.querySelectorAll('[data-territory]').forEach(b=>b.onclick=()=>this.inspect(b.dataset.territory));
    panel.scrollTop=0;
  },
  referenceLabel(value){const r=this.refs().find(r=>r.value===value);return r?r.name:value?'Unavailable or private entry':'Unassigned';},
  inspect(id){
    const t=this.currentItems().find(t=>t.id===id);if(!t)return;
    const panel=document.getElementById('mpPanel');panel.classList.remove('mp-empty');
    const fact=(label,value)=>`<div class="mp-fact"><dt>${label}</dt><dd>${this.refs().some(r=>r.value===value)?`<button class="mp-codex-link" data-reference="${this.esc(value)}">${this.esc(this.referenceLabel(value))}</button>`:this.esc(this.referenceLabel(value))}</dd></div>`;
    panel.innerHTML=`<h2>${this.esc(t.name)}</h2><span class="mp-chip">${this.esc(t.status)}</span><dl class="mp-facts">${fact('Ruler',t.ruler)}${fact('Controller',t.controller)}</dl><p style="white-space:pre-wrap">${this.esc(t.notes)}</p><div class="mp-actions"><button id="mpEdit">Edit border</button><button id="mpDelete" class="mp-danger">Delete</button><button id="mpBack">All territories</button></div>`;
    panel.querySelectorAll('[data-reference]').forEach(b=>b.onclick=()=>this.openReference(b.dataset.reference));this.panel(true);panel.scrollTop=0;
    document.getElementById('mpEdit').onclick=()=>this.edit(t);
    document.getElementById('mpDelete').onclick=()=>{
      const b=document.getElementById('mpDelete');
      if(b.dataset.confirm==='yes')this.commit(this.items.filter(row=>row.id!==id),'Territory deleted. Undo is available.');
      else {b.dataset.confirm='yes';b.textContent='Confirm delete';this.status('Press Confirm delete to remove this local border. Undo will restore it.');}
    };
    document.getElementById('mpBack').onclick=()=>this.list();
  },
  openReference(value){
    const r=this.refs().find(r=>r.value===value);if(!r)return;
    this.close();CodexEntries.open(r.type,r.id);
  },
  pinInfo(p){
    const panel=document.getElementById('mpPanel');panel.classList.remove('mp-empty');
    panel.innerHTML=`<h2>${this.esc(p.label)}</h2><p>${this.esc(p.note)}</p><p class="mp-note">Original position: ${Number(p.x).toFixed(6)}, ${Number(p.y).toFixed(6)}</p><div class="mp-actions"><button id="mpOpenPin">Open Codex / location</button><button id="mpPinBack">Back</button></div>`;
    document.getElementById('mpOpenPin').onclick=()=>this.openPinLocation(p);this.panel(true);panel.scrollTop=0;
    document.getElementById('mpPinBack').onclick=()=>this.list();
  },
  draw(){
    if(!this.map||this.draft)return;this.draft={pending:true};
    this.map.pm.enableDraw('Polygon',{allowSelfIntersection:false,continueDrawing:false,pathOptions:{color:'#b58d2c',fillOpacity:.18}});
    const panel=document.getElementById('mpPanel');panel.classList.add('mp-empty');panel.innerHTML='<h2>Draw territory</h2><p>Tap corners around the territory. Tap the first corner to close the border.</p><button id="mpCancelDraw">Cancel drawing</button>';
    document.getElementById('mpCancelDraw').onclick=()=>this.cancel();this.status('Tap corners; close at the first corner. Drag the map to pan.');this.busy(true);this.panel(true);
  },
  edit(t){
    this.draft=structuredClone(t);this.paintTerritories();
    this.draftLayer=L.polygon(this.leafletGeometry(t),{color:this.colour(t),fillOpacity:.2,pmIgnore:false}).addTo(this.map);
    this.draftLayer.pm.enable({allowSelfIntersection:false,snappable:true});this.form();this.status('Drag border vertices. Changes remain a draft until Save.');
  },
  form(){
    const t=this.draft,panel=document.getElementById('mpPanel');panel.classList.remove('mp-empty');this.busy(true);this.panel(true);this.confirmedPlan=null;
    const options=(types,value)=>'<option value="">Unassigned</option>'+this.refs().filter(r=>types.includes(r.type)).map(r=>`<option value="${this.esc(r.value)}" ${r.value===value?'selected':''}>${this.esc(r.name)} · ${r.label}</option>`).join('')+(value&&!this.refs().some(r=>r.value===value)?`<option value="${this.esc(value)}" selected>Unavailable or private entry</option>`:'');
    panel.innerHTML=`<h2>${this.items.some(r=>r.id===t.id)?'Edit':'New'} territory</h2><label>Name<input id="mpName" maxlength="120" value="${this.esc(t.name)}"></label><label>Ruler<select id="mpRuler">${options(['npc','player','pc'],t.ruler)}</select></label><label>Controlling faction or leader<select id="mpController">${options(['org','npc','player','pc'],t.controller)}</select></label><label>Status<select id="mpPoliticalStatus">${['Independent','Allied','Occupied','Contested','Unknown'].map(v=>`<option ${v===t.status?'selected':''}>${v}</option>`).join('')}</select></label><label>Border colour<input id="mpColour" type="color" value="${this.esc(t.colour)}"></label><p id="mpColourNote" class="mp-note"></p><label>Overlapping borders<select id="mpOverlap"><option value="cut">Cut this area out of existing territories</option><option value="keep">Keep both borders as overlapping claims</option></select></label><p class="mp-note">Cuts happen on Save after you review the affected territories. One Undo restores every border.</p><label>Notes<textarea id="mpNotes">${this.esc(t.notes)}</textarea></label>${App.isDM()?`<label class="mp-layer"><input id="mpSecret" type="checkbox" ${t.secret?'checked':''}>DM only</label>`:''}<div class="mp-actions"><button id="mpSave" class="mp-primary">Save</button><button id="mpCancel">Cancel</button></div><p class="mp-note">Borders are saved in this browser.</p>`;
    document.getElementById('mpSave').onclick=()=>this.save();document.getElementById('mpCancel').onclick=()=>this.cancel();
    const updateColour=()=>{
      const ruler=document.getElementById('mpRuler').value,controller=document.getElementById('mpController').value,input=document.getElementById('mpColour');
      const assigned=!!(controller||ruler);
      input.disabled=assigned;
      input.value=assigned?this.colour({ruler,controller}):t.colour||'#b58d2c';
      document.getElementById('mpColourNote').textContent=assigned?'Colour follows the controller, or the ruler when no controller is assigned. All territories with the same owner share this colour.':'Unassigned territories can use a custom colour.';
      this.draftLayer.setStyle({color:input.value});
    };
    document.getElementById('mpRuler').onchange=updateColour;
    document.getElementById('mpController').onchange=updateColour;
    document.getElementById('mpColour').oninput=e=>{t.colour=e.target.value;this.draftLayer.setStyle({color:e.target.value});};
    updateColour();
    panel.scrollTop=0;
  },
  busy(value){['mpDraw','mpUndo','mpExport'].forEach(id=>document.getElementById(id).disabled=value||(id==='mpUndo'&&!this.history.length));},
  save(){
    const name=document.getElementById('mpName').value.trim(),geometry=this.claimSource?polygonClipping.intersection(this.geometryFromLayer(this.draftLayer),TerritoryGeometry.of(this.claimSource)):this.geometryFromLayer(this.draftLayer);
    if(!name)return this.status('Give this territory a name.');
    if(!TerritoryGeometry.valid(geometry))return this.status('Draw a non-empty territory and keep every corner inside the chart image.');
    const item={...this.draft,name,geometry,vertices:geometry[0][0],ruler:document.getElementById('mpRuler').value,controller:document.getElementById('mpController').value,status:document.getElementById('mpPoliticalStatus').value,colour:document.getElementById('mpColour').value,notes:document.getElementById('mpNotes').value,secret:document.getElementById('mpSecret')?.checked||false};
    let plan;
    try {
      plan=document.getElementById('mpOverlap').value==='cut'
        ? TerritoryGeometry.plan(this.items,item,this.currentItems().map(t=>t.id))
        : {rows:this.items.filter(t=>t.id!==item.id).concat(item),changed:[]};
    } catch(error){this.status('Could not calculate that border cut. Nothing was saved. Adjust the corners and try again.');return;}
    const signature=JSON.stringify(plan.rows);
    if(plan.changed.length && this.confirmedPlan!==signature){
      this.confirmedPlan=signature;
      document.getElementById('mpReview')?.remove();
      const review=document.createElement('div');review.id='mpReview';review.className='mp-review';
      review.innerHTML='<p>This save also changes:</p><ul>'+plan.changed.map(t=>`<li>${this.esc(t.name)} — ${t.removed?'fully absorbed; removed from the list':'overlap cut away'}</li>`).join('')+'</ul><p>One Undo restores all of them.</p>';
      document.getElementById('mpSave').closest('.mp-actions').before(review);
      document.getElementById('mpSave').textContent='Confirm territory changes';review.scrollIntoView({block:'nearest'});
      this.status('Review the affected territories, then confirm. No borders have changed yet.');return;
    }
    if(this.commit(plan.rows,plan.changed.length?`Territory saved. Overlap cut from ${plan.changed.length} other ${plan.changed.length===1?'territory':'territories'}.`:'Territory saved.'))this.cancel(false);
  },
  commit(rows,message){
    try{localStorage.setItem(this.key(),JSON.stringify(rows));}catch{this.status('Browser storage is full or unavailable. Nothing was saved.');return false;}
    this.history.push(structuredClone(this.items));this.history=this.history.slice(-20);this.items=rows;this.paintTerritories();this.list();this.busy(false);this.status(message);return true;
  },
  cancel(announce=true){
    this.map?.pm.disableDraw();if(this.draftLayer){this.draftLayer.pm?.disable();this.map?.removeLayer(this.draftLayer);}this.draftLayer=null;this.draft=null;
    this.paintTerritories();this.list();this.busy(false);if(announce)this.status('Draft discarded. Saved borders are unchanged.');
  },
  undo(){
    if(this.draft||!this.history.length)return;const rows=this.history[this.history.length-1];
    try{localStorage.setItem(this.key(),JSON.stringify(rows));}catch{this.status('Undo could not be saved.');return;}
    this.history.pop();this.items=rows;this.paintTerritories();this.list();this.busy(false);this.status('Last territory change undone.');
  },
  export(){
    const blob=new Blob([JSON.stringify({format:'shackles-territory-preview-v1',territories:this.currentItems().map(t=>({...t,colour:this.colour(t)}))},null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='territory-preview.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  },
  close(confirmDraft=true){
    if(confirmDraft&&this.draft){this.status('Save or Cancel the draft before leaving.');return false;}
    clearTimeout(this.statusTimer);this.token=(this.token||0)+1;if(this.map)this.map.remove();this.map=null;this.draft=null;this.draftLayer=null;document.getElementById('mpShell')?.remove();if(this.bodyOverflow!==undefined){document.body.style.overflow=this.bodyOverflow;this.bodyOverflow=undefined;}return true;
  }
};
// Compact reverse links, with a bounded directory for large territory collections.
MapPreview.referenceTerritories=function(ref){return this.items.filter(t=>(t.ruler===ref||t.controller===ref)&&(!t.secret||App.isDM())&&(state.maps||[]).some(m=>m.id===t.chartId&&this.visible(m)));};
MapPreview.territoryPage=function(rows,ref,query,role,page){
 const q=query.trim().toLocaleLowerCase(),filtered=rows.filter(t=>(role==='all'||(role==='ruler'?t.ruler:t.controller)===ref)&&(!q||[t.name,t.status,(state.maps||[]).find(m=>m.id===t.chartId)?.name].join(' ').toLocaleLowerCase().includes(q))).sort((a,b)=>a.name.localeCompare(b.name));
 const pages=Math.max(1,Math.ceil(filtered.length/12));page=Math.max(0,Math.min(page,pages-1));return {rows:filtered.slice(page*12,(page+1)*12),total:filtered.length,pages,page};
};
MapPreview.attachTerritories=function(type,id){
 this.read();const ref=type+':'+id,rows=this.referenceTerritories(ref),host=document.querySelector('#modal .record-sheet');if(!host)return;
 host.querySelector('.mp-codex-territories')?.remove();if(!rows.length)return;host.querySelector('.codex-connections-empty')?.remove();
 const section=document.createElement('section');section.className='mp-codex-territories';
 section.innerHTML=`<h3>Territories</h3><button class="mp-territory-summary" data-reference="${this.esc(ref)}" onclick="MapPreview.openTerritoryDirectory(this.dataset.reference)"><span>${rows.length} ${rows.length===1?'territory':'territories'}<small>${rows.filter(t=>t.ruler===ref).length} ruled · ${rows.filter(t=>t.controller===ref).length} controlled</small></span><span class="mp-territory-action">View territories ›</span></button>`;
 const footer=host.querySelector('.rs-actions');if(footer)footer.before(section);else host.append(section);
};
MapPreview.openTerritoryDirectory=function(ref){
 this.directory={ref,page:0};Modal.open('Territories · '+this.referenceLabel(ref),`<div class="mp-territory-directory"><div class="mp-directory-filters"><input id="mpTerritorySearch" type="search" placeholder="Search territories or charts…" aria-label="Search territories" oninput="MapPreview.renderTerritoryDirectory(true)"><select id="mpTerritoryRole" aria-label="Territory role" onchange="MapPreview.renderTerritoryDirectory(true)"><option value="all">All roles</option><option value="ruler">Ruled territories</option><option value="controller">Controlled territories</option></select></div><div id="mpDirectoryResults" aria-live="polite"></div></div>`);this.renderTerritoryDirectory();
};
MapPreview.renderTerritoryDirectory=function(reset=false){
 const d=this.directory,host=document.getElementById('mpDirectoryResults');if(!d||!host)return;if(reset)d.page=0;
 const r=this.territoryPage(this.referenceTerritories(d.ref),d.ref,document.getElementById('mpTerritorySearch').value,document.getElementById('mpTerritoryRole').value,d.page);d.page=r.page;
 const groups=new Map();r.rows.forEach(t=>{if(!groups.has(t.chartId))groups.set(t.chartId,[]);groups.get(t.chartId).push(t);});
 host.innerHTML=`<p class="mp-directory-count">${r.total} ${r.total===1?'territory':'territories'}${r.pages>1?' · '+(d.page*12+1)+'–'+Math.min((d.page+1)*12,r.total):''}</p>`+Array.from(groups,([chartId,rows])=>{
 const chart=(state.maps||[]).find(m=>m.id===chartId);
 return `<section class="mp-directory-chart"><h3>${this.esc(chart?.name||'Chart')}</h3>`+rows.map(t=>`<button class="mp-territory-link" data-territory-id="${this.esc(t.id)}"><span>${this.esc(t.name)}</span><span aria-hidden="true">›</span></button>`).join('')+'</section>';
 }).join('')+(r.total?'':'<p>No territories match these filters.</p>')+(r.pages>1?`<div class="mp-directory-pages"><button id="mpDirectoryPrev" ${d.page===0?'disabled':''}>Previous</button><span>Page ${d.page+1} of ${r.pages}</span><button id="mpDirectoryNext" ${d.page+1===r.pages?'disabled':''}>Next</button></div>`:'');
 host.querySelectorAll('[data-territory-id]').forEach(b=>b.onclick=()=>this.focusTerritory(b.dataset.territoryId));const prev=document.getElementById('mpDirectoryPrev'),next=document.getElementById('mpDirectoryNext');if(prev)prev.onclick=()=>{d.page--;this.renderTerritoryDirectory();};if(next)next.onclick=()=>{d.page++;this.renderTerritoryDirectory();};
};
MapPreview.focusTerritory=function(id){
 const t=this.referenceTerritories(this.directory.ref).find(t=>t.id===id);if(!t)return;Modal.close();this.endCodexPeek?.();
 const focus=()=>{this.inspect(t.id);const layer=this.layers?.get(t.id);if(layer)this.map.fitBounds(layer.getBounds(),{padding:[32,32],maxZoom:2});};
 if(this.map&&this.chart.id===t.chartId&&this.levelId===t.levelId){focus();return;}
 this.open(t.chartId,{levelId:t.levelId});const token=this.token;const show=()=>{if(this.token!==token)return;if(this.map)focus();else setTimeout(show,50);};show();
};
// The record-sheet Territories section (attachTerritories) is installed in v44,
// once territories are campaign data. No floating launch button.
