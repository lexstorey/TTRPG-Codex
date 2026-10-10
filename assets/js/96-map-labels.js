/* web-v43.3 (Phase 0): ported from the territory prototype. Nothing in the
   app opens it yet; v44 gives it campaign data and a way in. */
/* Map presentation only: original pin records and normalized coordinates stay intact. */
(()=>{
 const P=MapPreview,oldOpen=P.open,oldMount=P.mount,oldClose=P.close;
 const categories={region:'islands',port:'settlements',holding:'holdings',poi:'landmarks',quest:'landmarks',shop:'landmarks',danger:'other'};
 P.labelChoices=function(candidates,zoom){
  const occupied=[],shown=new Set();
  candidates.slice().sort((a,b)=>(b.selected?1:0)-(a.selected?1:0)||a.priority-b.priority||String(a.id).localeCompare(String(b.id))).forEach(c=>{
   if(!c.selected&&zoom<c.minZoom)return;
   const r=c.rect;if(!r||!c.inView)return;
   if(!c.selected&&occupied.some(o=>r.left<o.right+6&&r.right>o.left-6&&r.top<o.bottom+4&&r.bottom>o.top-4))return;
   shown.add(c.id);occupied.push(r);
  });return shown;
 };
 P.pinFilters=function(){
  const host=document.getElementById('mpPinFilters');if(!host)return;
  const pins=this.visiblePins(),counts={};pins.forEach(p=>{const cat=categories[Utils.normalizeMapPinKind(p.kind,this.chart.chartType)]||'landmarks';counts[cat]=(counts[cat]||0)+1;});
  const options=[['islands','Island names'],['settlements','Settlements'],['holdings','Holdings'],['landmarks','Landmarks'],['other','Other markers']];
  host.innerHTML=options.map(([key,label])=>`<label class="mp-layer"><input type="checkbox" data-map-layer="${key}" ${this.mapLayers?.has(key)?'checked':''}>${label} <span class="mp-layer-count">${counts[key]||0}</span></label>`).join('')+'<label class="mp-layer"><input id="mpLayerBorders" type="checkbox" '+(this.territoriesOn?'checked':'')+'>Territories</label><button id="mpLayerClean">Settlements & holdings</button><button id="mpLayerAll">Show all layers</button><p class="mp-note">Names appear as you zoom in. Tap a feature to reveal its name; hold to open its location.</p>';
  host.querySelectorAll('[data-map-layer]').forEach(input=>input.onchange=()=>{if(input.checked)this.mapLayers.add(input.dataset.mapLayer);else this.mapLayers.delete(input.dataset.mapLayer);this.paintPins();});
  document.getElementById('mpLayerBorders').onchange=e=>{this.territoriesOn=e.target.checked;document.getElementById('mpTerritories').checked=e.target.checked;this.paintTerritories();};
  document.getElementById('mpLayerClean').onclick=()=>{this.mapLayers=new Set(['islands','settlements','holdings']);this.pinFilters();this.paintPins();};
  document.getElementById('mpLayerAll').onclick=()=>{this.mapLayers=new Set(options.map(([key])=>key));this.territoriesOn=true;document.getElementById('mpTerritories').checked=true;this.pinFilters();this.paintPins();this.paintTerritories();};
 };
 P.open=function(id,opts={}){
  this.mapLayers=new Set(['islands','settlements','holdings','landmarks']);this.activePin=null;
  oldOpen.call(this,id,opts);const host=document.getElementById('mpPinFilters');if(!host)return;
  host.closest('details').querySelector('summary').textContent='Layers';
  ['mpPins','mpTerritories'].forEach(id=>document.getElementById(id).closest('label').hidden=true);
  this.pinFilters();
 };
 P.landmarkSymbol=function(kind){
  const path=kind==='quest'?'<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1 6.2-5.5-2.9-5.5 2.9 1-6.2L3 9.6l6.2-.9Z"/>':kind==='shop'?'<path d="M4 10v11h16V10M3 10l2-7h14l2 7ZM9 21v-7h6v7"/>':'<path d="M6 21V8h12v13M5 8V3h4v3h6V3h4v5ZM10 21v-5h4v5M10 10h4"/>';
  return `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round">${path}</svg>`;
 };
 P.paintPins=function(){
  if(!this.map)return;if(this.pinGroup)this.map.removeLayer(this.pinGroup);this.pinGroup=L.layerGroup();this.pinLabels=[];
  if(!this.pinsOn)return;
  this.visiblePins().forEach(p=>{
   const kind=Utils.normalizeMapPinKind(p.kind,this.chart.chartType),category=categories[kind]||'landmarks';if(!this.mapLayers?.has(category))return;
   const region=category==='islands',landmark=category==='landmarks',meta=MapEditor.kindMeta(kind);
   const glyph=region?'':landmark?`<span class="mp-landmark-symbol">${this.landmarkSymbol(kind)}</span>`:`<span class="map-pin-dot"></span>`;
   const icon=L.divIcon({className:'mp-feature-icon',iconSize:[44,44],iconAnchor:[22,22],html:`<div class="map-pin mp-feature ${meta.cls} ${region?'mp-island-feature':landmark?'mp-landmark-feature':''}">${glyph}<span class="map-pin-hold-ring" aria-hidden="true"><svg viewBox="0 0 28 28"><circle cx="14" cy="14" r="11"></circle></svg></span><span class="mp-feature-label">${this.esc(p.label)}</span></div>`});
   const marker=L.marker(this.toLeaflet(p.x,p.y,this.w,this.h),{icon,pmIgnore:true,title:p.label||'Location',alt:p.label||'Location'});
   this.bindPinHold(marker,p);marker.addTo(this.pinGroup);
   marker.bindTooltip(this.esc(p.label),{direction:'top',offset:[0,-16],className:'mp-feature-tooltip'});
   const select=()=>{this.activePin=p.id;this.refreshPinLabels();};
   marker.on('click',()=>{if(!this.draft){select();this.pinInfo(p);}});
   marker.on('mouseover',()=>{this.hoverPin=p.id;this.refreshPinLabels();});marker.on('mouseout',()=>{this.hoverPin=null;this.refreshPinLabels();});
   marker.on('add',()=>{const el=marker.getElement();el?.addEventListener('focus',select);});
   this.pinLabels.push({id:p.id,marker,category,priority:category==='settlements'?0:category==='holdings'?1:region?2:3,minZoom:landmark?1:0});
  });this.pinGroup.addTo(this.map);this.refreshPinLabels();
 };
 P.refreshPinLabels=function(){
  if(!this.map||!this.pinLabels)return;
  const view=this.map.getContainer().getBoundingClientRect(),fit=this.map.getBoundsZoom(L.latLngBounds([[0,0],[this.h,this.w]])),zoom=this.map.getZoom()-fit;
  const candidates=this.pinLabels.map(row=>{const label=row.marker.getElement()?.querySelector('.mp-feature-label'),r=label?.getBoundingClientRect();return {...row,label,selected:row.id===this.activePin||row.id===this.hoverPin,rect:r,inView:!!r&&r.right>view.left&&r.left<view.right&&r.bottom>view.top&&r.top<view.bottom};});
  const shown=this.labelChoices(candidates,zoom);
  candidates.forEach(row=>{if(row.label){const visible=shown.has(row.id);row.label.style.visibility=visible?'visible':'hidden';row.marker.getElement().classList.toggle('mp-label-hidden',!visible);}});
 };
 P.queuePinLabels=function(){if(this.labelFrame!=null)return;this.labelFrame=requestAnimationFrame(()=>{this.labelFrame=null;this.refreshPinLabels();});};
 P.mount=async function(){await oldMount.call(this);if(!this.map)return;this.map.on('zoomend move resize',()=>this.queuePinLabels());this.queuePinLabels();};
 P.close=function(check=true){if(check&&this.draft)return oldClose.call(this,check);if(this.labelFrame!=null)cancelAnimationFrame(this.labelFrame);this.labelFrame=null;this.pinLabels=[];this.hoverPin=null;return oldClose.call(this,check);};
})();
