/* web-v43.3: ported from the territory prototype. v44.0 made its borders
   campaign data (97), v44.1 made it the chart viewer (98), and v44.3 removed
   what those replaced. */
/* Map presentation only: original pin records and normalized coordinates stay intact. */
(()=>{
 const P=MapPreview,oldMount=P.mount,oldClose=P.close;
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
 P.landmarkSymbol=function(kind){
  const path=kind==='quest'?'<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1 6.2-5.5-2.9-5.5 2.9 1-6.2L3 9.6l6.2-.9Z"/>':kind==='shop'?'<path d="M4 10v11h16V10M3 10l2-7h14l2 7ZM9 21v-7h6v7"/>':'<path d="M6 21V8h12v13M5 8V3h4v3h6V3h4v5ZM10 21v-5h4v5M10 10h4"/>';
  return `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round">${path}</svg>`;
 };
 P.paintPins=function(){
  if(!this.map)return;if(this.pinGroup)this.map.removeLayer(this.pinGroup);this.pinGroup=L.layerGroup();this.pinLabels=[];
  if(!this.pinsOn)return;
  // v44.6: a name shared by three or more markers of one kind (a plan's ballistae) is
  // shown as you zoom in, not on every one of them at once.
  const dup={};this.visiblePins().forEach(p=>{const k=this.markerGroupKey?this.markerGroupKey(p):p.label;dup[k]=(dup[k]||0)+1;});
  this.visiblePins().forEach(p=>{
   const repeated=(dup[this.markerGroupKey?this.markerGroupKey(p):p.label]||0)>=3;
   const kind=Utils.normalizeMapPinKind(p.kind,this.chart.chartType),category=this.categoryOf?this.categoryOf(p):(categories[kind]||'landmarks');if(!this.mapLayers?.has(category))return;
   const region=category==='islands',landmark=category==='landmarks',meta=MapEditor.kindMeta(kind);
   const glyph=region?'':landmark?`<span class="mp-landmark-symbol">${this.landmarkSymbol(kind)}</span>`:`<span class="map-pin-dot"></span>`;
   const icon=L.divIcon({className:'mp-feature-icon',iconSize:[44,44],iconAnchor:[22,22],html:`<div class="map-pin mp-feature ${meta.cls} ${region?'mp-island-feature':landmark?'mp-landmark-feature':''}">${glyph}<span class="map-pin-hold-ring" aria-hidden="true"><svg viewBox="0 0 28 28"><circle cx="14" cy="14" r="11"></circle></svg></span><span class="mp-feature-label">${this.esc(p.label)}</span></div>`});
   // v44.19: islands sit under everything else, so a tap that lands on an island and a
   // settlement, holding or landmark together picks the smaller marker.
   const marker=L.marker(this.toLeaflet(p.x,p.y,this.w,this.h),{icon,pmIgnore:true,zIndexOffset:region?-1000:0,title:p.label||'Location',alt:p.label||'Location'});
   this.bindPinHold(marker,p);marker.addTo(this.pinGroup);
   marker.bindTooltip(this.esc(p.label),{direction:'top',offset:[0,-16],className:'mp-feature-tooltip'});
   const select=()=>{this.activePin=p.id;this.refreshPinLabels();};
   marker.on('click',()=>{if(!this.draft){select();this.pinInfo(p);}});
   marker.on('mouseover',()=>{this.hoverPin=p.id;this.refreshPinLabels();});marker.on('mouseout',()=>{this.hoverPin=null;this.refreshPinLabels();});
   marker.on('add',()=>{const el=marker.getElement();el?.addEventListener('focus',select);});
   // v44.6: names show at any zoom (only collisions hide one). Measured against the zoom that fits the
   // chart, so a chart shown whole with a margin sat a fraction below 0 and hid every name.
   this.pinLabels.push({id:p.id,marker,category,priority:repeated?4:category==='settlements'?0:category==='holdings'?1:region?2:3,minZoom:repeated?1.5:-Infinity});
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
