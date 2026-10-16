/* web-v43.3: ported from the territory prototype. v44.0 made its borders
   campaign data (97), v44.1 made it the chart viewer (98), and v44.3 removed
   what those replaced. */
/* The chart engine: Leaflet mount, markers, borders, drawing and the border form.
   Storage is 97's (campaign state); the shell and panels are 98's. */
// Leaflet 1.9.4 normally refreshes SVG clipping only after a pan ends.
// Refresh once per animation frame while moving, without rebuilding territory geometry.
const TerritoryPanRenderer = L.SVG.extend({
  getEvents(){return {...L.SVG.prototype.getEvents.call(this),move:this.queuePanRefresh};},
  queuePanRefresh(){
    if(this.panFrame!=null)return;
    // v44.8: only while panning. A pinch also fires move; redrawing then reset the renderer's zoom,
    // so borders stopped scaling with the chart until the pinch ended and then jumped into place.
    this.panFrame=L.Util.requestAnimFrame(()=>{this.panFrame=null;const m=this._map;if(m&&!m._animatingZoom&&!m.touchZoom?._zooming&&m.getZoom()===this._zoom)this._update();});
  },
  onRemove(){if(this.panFrame!=null)L.Util.cancelAnimFrame(this.panFrame);this.panFrame=null;L.SVG.prototype.onRemove.call(this);}
});
const MapPreview = {
  standalone:false, map:null, chart:null, levelId:null, items:[], history:[], draft:null,
  toLeaflet(x,y,w,h) { return [(1-y)*h,x*w]; },
  fromLeaflet(latlng,w,h) { return [latlng.lng/w,1-latlng.lat/h]; },
  esc(value) { return Utils.esc(String(value ?? '')); },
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
  imageFailed(src) {
    this.list();
    const host=document.getElementById('mpMap');if(!host)return;
    host.innerHTML='<div class="mp-image-failed" role="alert"><p>The chart picture didn\'t load. Check the connection, then try again.</p><button type="button" class="mpc-quiet">Try again</button></div>';
    host.querySelector('button').onclick=()=>{this.triedSrc=null;this.mount();};
    this.triedSrc=src;
  },
  status(text) { const el=document.getElementById('mpStatus'); if(el){clearTimeout(this.statusTimer);el.textContent=text;el.hidden=!text;this.statusTimer=setTimeout(()=>{el.hidden=true;},6500);} },
  async mount() {
    const token=this.token=(this.token||0)+1;
    if(this.map)this.map.remove();this.map=null;this.pinGroup=null;this.territoryGroup=null;
    const levels=Utils.mapLevelList(this.chart),level=levels.find(l=>String(l.id)===this.levelId)||levels[0];
    const src=Utils.mapLevelSrc(this.chart,level);
    if(!src){this.status('This chart has no image yet.');this.list();return;}
    const img=new Image();img.src=src;
    // v44.8: decode() can reject a large picture that loads fine (Chrome), and a picture that
    // really fails used to leave the chart dark with an empty sheet. Fall back to the load event;
    // if that fails too, still draw the sheet and offer Retry.
    try{await img.decode();}catch{
      const ok=img.complete&&img.naturalWidth>0||await new Promise(res=>{if(img.complete)return res(img.naturalWidth>0);img.onload=()=>res(true);img.onerror=()=>res(false);});
      if(!ok){if(token===this.token)this.imageFailed(src);return;}
    }
    if(token!==this.token||!document.getElementById('mpMap'))return;
    document.querySelector('#mpMap .mp-image-failed')?.remove();
    this.w=img.naturalWidth;this.h=img.naturalHeight;
    const still=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.map=L.map('mpMap',{crs:L.CRS.Simple,renderer:new TerritoryPanRenderer({padding:.5}),minZoom:-5,maxZoom:4,zoomSnap:.1,zoomDelta:.5,attributionControl:true,zoomAnimation:!still,fadeAnimation:!still,markerZoomAnimation:!still,maxBoundsViscosity:.8});
    L.imageOverlay(src,[[0,0],[this.h,this.w]],{pmIgnore:true}).addTo(this.map);
    this.map.fitBounds([[0,0],[this.h,this.w]]);
    this.map.pm.setGlobalOptions({allowSelfIntersection:false,snappable:true,snapDistance:15});
    this.map.on('pm:create',e=>{
      if(e.shape!=='Polygon'){this.map.removeLayer(e.layer);return;}
      this.map.pm.disableDraw();this.draftLayer=e.layer;
      this.draftLayer.pm.enable({allowSelfIntersection:false,snappable:true});
      this.draft={id:(crypto.randomUUID?.()||Utils.uid("ter")),chartId:this.chart.id,levelId:this.levelId,name:'New territory',colour:'#b58d2c',status:'Independent',ruler:'',controller:'',notes:'',secret:false,vertices:this.vertices(e.layer)};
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
  visiblePins(){return Utils.pinsOnMapLevel(this.chart,this.levelId).filter(p=>!Utils.canViewMapPin||Utils.canViewMapPin(this.chart,p));},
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
  currentItems(){return this.items.filter(t=>t.chartId===this.chart.id&&String(t.levelId)===this.levelId&&(!t.secret||App.isDM()));},
  referenceLabel(value){const r=this.refs().find(r=>r.value===value);return r?r.name:value?'Unavailable or private entry':'Unassigned';},
  edit(t){
    this.draft=Utils.clone(t);this.paintTerritories();
    this.draftLayer=L.polygon(this.leafletGeometry(t),{color:this.colour(t),fillOpacity:.2,pmIgnore:false}).addTo(this.map);
    this.draftLayer.pm.enable({allowSelfIntersection:false,snappable:true});this.form();this.status('Drag border vertices. Changes remain a draft until Save.');
  },
  form(){
    const t=this.draft,panel=document.getElementById('mpPanel');panel.classList.remove('mp-empty');this.busy(true);this.panel(true);this.confirmedPlan=null;
    // v44.8: grouped by kind (Organisations, NPCs, Characters…) and searchable (78, data-app-search):
    // a flat list of every name in the campaign was a long scroll on a phone.
    const options=(types,value)=>'<option value="">Unassigned</option>'+types.map(type=>{const rows=this.refs().filter(r=>r.type===type).sort((a,b)=>a.name.localeCompare(b.name,undefined,{sensitivity:'base'}));return rows.length?`<optgroup label="${this.esc(rows[0].label.replace(/^./,c=>c.toUpperCase()))}${rows[0].label.endsWith('s')?'':'s'}">${rows.map(r=>`<option value="${this.esc(r.value)}" ${r.value===value?'selected':''}>${this.esc(r.name)}</option>`).join('')}</optgroup>`:'';}).join('')+(value&&!this.refs().some(r=>r.value===value)?`<option value="${this.esc(value)}" selected>Unavailable or private entry</option>`:'');
    panel.innerHTML=`<h2>${this.items.some(r=>r.id===t.id)?'Edit':'New'} territory</h2><label>Name<input id="mpName" maxlength="120" value="${this.esc(t.name)}"></label><label>Ruler<select id="mpRuler" data-app-search aria-label="Ruler">${options(['npc','player','pc'],t.ruler)}</select></label><label>Controlling faction or leader<select id="mpController" data-app-search aria-label="Controlling faction or leader">${options(['org','npc','player','pc'],t.controller)}</select></label><label>Status<select id="mpPoliticalStatus">${['Independent','Owned','Allied','Occupied','Contested','Unknown'].map(v=>`<option ${v===t.status?'selected':''}>${v}</option>`).join('')}</select></label><label>Border colour<input id="mpColour" type="color" value="${this.esc(t.colour)}"></label><p id="mpColourNote" class="mp-note"></p><label>Overlapping borders<select id="mpOverlap"><option value="cut">Cut this area out of existing territories</option><option value="keep">Keep both borders as overlapping claims</option></select></label><p class="mp-note">Cuts happen on Save after you review the affected territories. One Undo restores every border.</p><label>Notes<textarea id="mpNotes">${this.esc(t.notes)}</textarea></label>${App.isDM()?`<label class="mp-layer"><input id="mpSecret" type="checkbox" ${t.secret?'checked':''}>DM only</label>`:''}<div class="mp-actions"><button id="mpSave" class="mp-primary">Save</button><button id="mpCancel">Cancel</button></div>`;
    document.getElementById('mpSave').onclick=()=>this.save();document.getElementById('mpCancel').onclick=()=>this.cancel();
    const updateColour=()=>{
      const ruler=document.getElementById('mpRuler').value,controller=document.getElementById('mpController').value,input=document.getElementById('mpColour');
      const assigned=!!(controller||ruler);
      // v44.8: an owned border's colour is its owner's; it can be changed here too (it was disabled),
      // and saving recolours every border that owner holds, as the Factions tab does.
      this.ownerColourDraft=null;
      input.disabled=false;
      input.value=assigned?this.colour({ruler,controller}):t.colour||'#b58d2c';
      document.getElementById('mpColourNote').textContent=assigned?`Every territory held by ${this.referenceLabel(controller||ruler)} uses this colour, on every chart. Changing it recolours them all.`:'Pick any colour for a territory nobody holds.';
      this.draftLayer.setStyle({color:input.value});
    };
    document.getElementById('mpRuler').onchange=updateColour;
    document.getElementById('mpController').onchange=updateColour;
    document.getElementById('mpColour').oninput=e=>{
      const owner=document.getElementById('mpController').value||document.getElementById('mpRuler').value;
      if(owner)this.ownerColourDraft={owner,colour:e.target.value};else t.colour=e.target.value;
      this.draftLayer.setStyle({color:e.target.value});
    };
    updateColour();
    panel.scrollTop=0;
  },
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
    const d=this.ownerColourDraft,owner=item.controller||item.ruler,colours=d&&owner&&d.owner===owner?{...this.ownerColours,[owner]:d.colour}:this.ownerColours;
    if(this.commit(plan.rows,plan.changed.length?`Territory saved. Overlap cut from ${plan.changed.length} other ${plan.changed.length===1?'territory':'territories'}.`:'Territory saved.',colours))this.cancel(false);
  },
  cancel(announce=true){
    this.map?.pm.disableDraw();if(this.draftLayer){this.draftLayer.pm?.disable();this.map?.removeLayer(this.draftLayer);}this.draftLayer=null;this.draft=null;
    this.paintTerritories();this.list();this.busy(false);if(announce)this.status('Draft discarded. Saved borders are unchanged.');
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
