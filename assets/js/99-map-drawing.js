/* web-v44.2: better border drawing, with Geoman's free features only.
   Plain-English drawing tips (setLang), brass lines, a live corner count, a
   clear message when a corner would make a border cross itself, a snapping
   switch, Enter to finish on a keyboard, moving a whole border, and cutting an
   area out of one territory (a lake, a free port) as a hole.
   Geoman Pro (auto-trace, union/split tools, freehand, measurement…) is not
   used; the geometry is polygon-clipping's (93). */
(()=>{
 const P=MapPreview,esc=v=>Utils.esc(String(v??''));
 const BRASS='#c18a2a';
 const LANG={
  tooltips:{
   firstVertex:'Tap to place the first corner',
   continueLine:'Tap to add the next corner',
   finishLine:'Tap the last corner to finish',
   finishPoly:'Tap the first corner to close the border',
   placeMarker:'Tap to place the marker'
  },
  actions:{finish:'Finish',cancel:'Cancel',removeLastVertex:'Undo last corner'}
 };
 P.snapOn=true;
 try{P.snapOn=localStorage.getItem('shackles-chart-snap')!=='off';}catch{}

 // ------------------------------------------------------------ every chart
 const mount=P.mount;
 P.mount=async function(){
  await mount.call(this);
  const map=this.map;if(!map||map.__mpcDrawing)return;
  map.__mpcDrawing=true;
  try{map.pm.setLang('shackles',LANG,'en');}catch(e){console.warn('Drawing tips unavailable',e);}
  map.pm.setGlobalOptions({...map.pm.getGlobalOptions(),allowSelfIntersection:false,snappable:this.snapOn,snapDistance:18,finishOnEnter:true,
   templineStyle:{color:BRASS,weight:3},hintlineStyle:{color:BRASS,weight:2,dashArray:[6,6]}});
  // The engine passes its own draw options; snapping and style follow this viewer's settings.
  const enableDraw=map.pm.enableDraw.bind(map.pm);
  map.pm.enableDraw=(shape,opts={})=>enableDraw(shape,{...opts,snappable:P.snapOn,finishOnEnter:true,
   templineStyle:{color:BRASS,weight:3},hintlineStyle:{color:BRASS,weight:2,dashArray:[6,6]},pathOptions:{color:BRASS,fillOpacity:.18,...(opts.pathOptions||{})}});
  map.on('pm:drawstart',e=>{
   const layer=e.workingLayer;if(!layer)return;
   layer.on('pm:vertexadded',()=>this.cornerCount());
   this.cornerCount();
  });
  map.on('pm:drawend',()=>this.cornerCount());
  // While drawing, Geoman reports a crossing on the map (as the guide line turns red, or as the tap is refused).
  map.on('pm:intersect',()=>{if(this.map?.pm.Draw.Polygon?._enabled)this.crossed();});
 };

 P.corners=function(){return this.map?.pm.Draw.Polygon?._layer?.getLatLngs?.()?.length||0;};
 P.cornerCount=function(){
  const el=document.getElementById('mpCorners');if(!el)return;
  const n=this.corners();
  el.textContent=n?`${n} ${n===1?'corner':'corners'} so far${n<3?` · ${3-n} more to finish`:''}`:'No corners yet';
  const finish=document.getElementById('mpFinish');if(finish)finish.disabled=n<3;
 };
 P.crossed=function(){App.haptic?.('warn');this.status('That corner would make the border cross itself. Tap somewhere else.');};

 // ------------------------------------------------------------ drawing
 const draw=P.draw;
 P.draw=function(source=null){
  const out=draw.call(this,source);
  if(!this.draft)return out;
  const panel=document.getElementById('mpPanel');
  if(this.cutTarget){
   panel.querySelector('h2').textContent='Cut out an area';
   const p=panel.querySelector('p');if(p)p.textContent=`Tap corners around the land to remove from ${this.cutTarget.name} — a lake, a bay, a free port. Finish after at least three corners.`;
  }
  panel.querySelector('h2')?.insertAdjacentHTML('afterend','<p class="mpc-corners" id="mpCorners" aria-live="polite"></p>');
  panel.querySelector('.mp-actions')?.insertAdjacentHTML('afterend',this.snapSwitch());
  this.bindSnapSwitch(panel);
  // The engine's Undo last corner and Finish read the draw layer directly; keep the count honest.
  ['mpLastCorner','mpFinish'].forEach(id=>document.getElementById(id)?.addEventListener('click',()=>setTimeout(()=>this.cornerCount(),0)));
  this.cornerCount();
  return out;
 };
 P.snapSwitch=function(){return `<label class="mp-layer mpc-snap"><input type="checkbox" id="mpSnap" ${this.snapOn?'checked':''}> Snap to nearby borders</label>`;};
 P.bindSnapSwitch=function(panel){
  const box=panel.querySelector('#mpSnap');if(!box)return;
  box.onchange=()=>this.setSnap(box.checked);
 };
 P.setSnap=function(on){
  this.snapOn=!!on;try{localStorage.setItem('shackles-chart-snap',on?'on':'off');}catch{}
  if(!this.map)return;
  this.map.pm.setGlobalOptions({...this.map.pm.getGlobalOptions(),snappable:this.snapOn});
  const d=this.map.pm.Draw.Polygon;if(d?._enabled){d.options.snappable=this.snapOn;}
  if(this.draftLayer?.pm?.enabled?.())this.draftLayer.pm.enable({...this.editOptions()});
 };
 P.editOptions=function(){return {allowSelfIntersection:false,snappable:this.snapOn,snapDistance:18,removeVertexOn:this.removingCorners?'click':'contextmenu',
  // v44.10: a ring keeps at least three corners (Geoman would otherwise empty it).
  removeVertexValidation:({layer,marker})=>{const ll=marker?.getLatLng?.(),walk=l=>Array.isArray(l[0])?l.flatMap(walk):[l];
   const ring=walk(layer.getLatLngs()).find(r=>r.some(p=>ll&&p.equals(ll)));const ok=!ring||ring.length>3;if(!ok)this.status('A border needs at least three corners.');return ok;}};};

 // ------------------------------------------------------------ editing a border
 const edit=P.edit;
 P.edit=function(t){
  const out=edit.call(this,t);
  if(!this.draftLayer)return out;
  this.draftLayer.pm.enable(this.editOptions());
  this.draftLayer.on('pm:intersect',()=>this.crossed());
  this.moving=false;
  const panel=document.getElementById('mpPanel');
  panel.querySelector('h2')?.insertAdjacentHTML('afterend',`<p class="mpc-note" id="mpEditHint">Drag a corner to move it. Tap the small dot between two corners to add one; hold a corner to remove it.</p>
   <div class="mpc-actions mpc-actions-grow mpc-edit-tools"><button type="button" class="mpc-quiet" id="mpMoveBorder" aria-pressed="false">Move the whole border</button>
    <button type="button" class="mpc-quiet" id="mpRemoveCorners" aria-pressed="false">Remove corners</button>
    <button type="button" class="mpc-quiet" id="mpFewerCorners">Fewer corners</button></div>
   <p class="mpc-note" id="mpCornerCount" aria-live="polite"></p>${this.snapSwitch()}`);
  this.bindSnapSwitch(panel);
  this.removingCorners=false;this.thinTolerance=0;
  document.getElementById('mpMoveBorder').onclick=()=>this.toggleMove();
  document.getElementById('mpRemoveCorners').onclick=()=>this.toggleRemoveCorners();
  document.getElementById('mpFewerCorners').onclick=()=>this.fewerCorners();
  this.draftLayer.on('pm:vertexremoved pm:vertexadded',()=>this.showCornerCount());
  this.showCornerCount();
  this.status('Drag the corners to change the border. Nothing is saved until you press Save.');
  // Keep the border in view above the sheet.
  if(this.sheet==='full'||this.sheet==='peek')this.setSheet('half');
  // (the sheet is still animating, so use its half height rather than measuring it)
  requestAnimationFrame(()=>{const shell=document.getElementById('mpShell'),narrow=window.matchMedia('(max-width:899px)').matches;
   const below=narrow?Math.round((shell?.clientHeight||0)*.52)+24:24,fit=this.map.getBoundsZoom(L.latLngBounds([[0,0],[this.h,this.w]]));
   try{this.map.fitBounds(this.draftLayer.getBounds(),{paddingTopLeft:[24,64],paddingBottomRight:[24,below],maxZoom:fit+3,animate:false});}catch{}});
  return out;
 };
 // ------------------------------------------------------------ v44.10: fewer corners
 // An imported border (or a careful hand) can have hundreds of corners. Remove corners turns a
 // tap on a corner into removing it; Fewer corners thins the whole outline a step at a time
 // (Leaflet's simplify, in chart pixels), keeping its shape. Nothing is saved until Save.
 const rings=ll=>Array.isArray(ll[0])?ll.flatMap(rings):[ll];
 P.cornerTotal=function(){return this.draftLayer?rings(this.draftLayer.getLatLngs()).reduce((n,r)=>n+r.length,0):0;};
 P.showCornerCount=function(before){const el=document.getElementById('mpCornerCount');if(!el)return;const n=this.cornerTotal();el.textContent=before&&before!==n?`${before} → ${n} corners`:`${n} corners`;};
 P.toggleRemoveCorners=function(){
  const layer=this.draftLayer,b=document.getElementById('mpRemoveCorners');if(!layer)return;
  if(!this.removingCorners&&this.moving)this.toggleMove();
  this.removingCorners=!this.removingCorners;
  layer.pm.disable();layer.pm.enable(this.editOptions());
  if(b){b.setAttribute('aria-pressed',String(this.removingCorners));b.textContent=this.removingCorners?'Done removing':'Remove corners';}
  this.status(this.removingCorners?'Tap a corner to remove it. A border keeps at least three.':'Drag corners to fine-tune, then Save.');
 };
 P.fewerCorners=function(){
  const layer=this.draftLayer;if(!layer)return;
  if(this.moving)this.toggleMove();
  const before=this.cornerTotal();
  this.thinTolerance=this.thinTolerance?this.thinTolerance*1.6:Math.max(1.5,Math.min(this.w,this.h)/700);
  const thin=ll=>{
   if(!Array.isArray(ll[0])){
    const pts=ll.map(p=>L.point(p.lng,p.lat)),out=L.LineUtil.simplify(pts,this.thinTolerance);
    return out.length>=3?out.map(p=>L.latLng(p.y,p.x)):ll;
   }
   return ll.map(thin);
  };
  layer.pm.disable();layer.setLatLngs(thin(layer.getLatLngs()));layer.pm.enable(this.editOptions());
  const after=this.cornerTotal();
  this.showCornerCount(before);
  this.status(after<before?'Fewer corners. Tap again for fewer still, or Cancel to keep the border as it was.':'This border is as simple as it gets without losing its shape.');
 };
 P.toggleMove=function(){
  const layer=this.draftLayer,b=document.getElementById('mpMoveBorder');if(!layer)return;
  this.moving=!this.moving;
  if(this.moving&&this.removingCorners)this.toggleRemoveCorners();
  if(this.moving){layer.pm.disable();layer.pm.enableLayerDrag();this.status('Drag the border to where it belongs, then tap Move the whole border again.');}
  else{layer.pm.disableLayerDrag();layer.pm.enable(this.editOptions());this.status('Border placed. Drag corners to fine-tune, then Save.');}
  if(b){b.setAttribute('aria-pressed',String(this.moving));b.textContent=this.moving?'Done moving':'Move the whole border';}
 };
 const save=P.save;
 P.save=function(...args){
  if(this.moving)this.toggleMove();
  return save.apply(this,args);
 };

 // ------------------------------------------------------------ cutting an area out
 P.cutOut=function(t){
  if(!t)return;
  if(!this.editing)this.setEditing(true,'borders');
  this.cutTarget=t;this.draw();
 };
 const form=P.form;
 P.form=function(...args){
  if(!this.cutTarget){const out=form.apply(this,args);this.suggestNames();return out;}
  const target=this.cutTarget;
  let shape;try{shape=this.geometryFromLayer(this.draftLayer);}catch{shape=[];}
  const before=TerritoryGeometry.of(target);
  let overlap=[],after=before;
  try{overlap=polygonClipping.intersection(before,shape);after=polygonClipping.difference(before,shape);}catch{overlap=[];}
  this.cutTarget=null;
  // The engine says "Border finished…" right after this returns; say what really happened after it.
  const say=text=>setTimeout(()=>this.status(text),0);
  if(TerritoryGeometry.area(overlap)<1e-10){this.cancel(false);say(`That area isn't inside ${target.name}, so nothing was cut.`);return;}
  if(!after.length||!TerritoryGeometry.valid(after)){this.cancel(false);say(`That would remove all of ${target.name}. Use Delete instead.`);return;}
  const rows=this.items.map(t=>t.id===target.id?{...t,geometry:after,vertices:after[0][0]}:t);
  this.cancel(false);
  this.commit(rows,`Cut an area out of ${target.name}.`);
  this.inspect(target.id);say('');
 };
 const cancel=P.cancel;
 P.cancel=function(...args){this.cutTarget=null;this.moving=false;return cancel.apply(this,args);};

 // ------------------------------------------------------------ v44.6: a name from the markers inside
 // A new border offers the names of the markers it encloses (islands first, then
 // settlements, holdings, the rest) and takes the first while it is still "New territory".
 const RANK={islands:0,settlements:1,holdings:2};
 P.pinsInside=function(geometry){
  const inRing=(r,x,y)=>{let inside=false;for(let i=0,j=r.length-1;i<r.length;j=i++){const [xi,yi]=r[i],[xj,yj]=r[j];if(((yi>y)!==(yj>y))&&(x<(xj-xi)*(y-yi)/((yj-yi)||1e-12)+xi))inside=!inside;}return inside;};
  const hit=(x,y)=>geometry.some(poly=>poly[0]&&inRing(poly[0],x,y)&&!poly.slice(1).some(r=>inRing(r,x,y)));
  const rank=p=>RANK[this.categoryOf?this.categoryOf(p):'']??3;
  return this.visiblePins().filter(p=>p.label&&hit(Number(p.x),Number(p.y))).sort((a,b)=>rank(a)-rank(b)||String(a.label).localeCompare(String(b.label)));
 };
 P.suggestNames=function(){
  if(!this.draft||!this.draftLayer||this.claimSource||this.items.some(r=>r.id===this.draft.id))return;
  let geometry;try{geometry=this.geometryFromLayer(this.draftLayer);}catch{return;}
  const names=[...new Set(this.pinsInside(geometry).map(p=>String(p.label).trim()))].slice(0,6);
  const input=document.getElementById('mpName');if(!input||!names.length)return;
  if(this.draft.name==='New territory'&&input.value==='New territory'){input.value=names[0];this.draft.name=names[0];}
  input.closest('label').insertAdjacentHTML('afterend',`<div class="mpc-name-ideas" role="group" aria-label="Markers inside this border"><span>Inside:</span>${names.map(n=>`<button type="button" class="mpc-chip mpc-name-idea${n===input.value?' active':''}" data-name="${esc(n)}" aria-pressed="${n===input.value}">${esc(n)}</button>`).join('')}</div>`);
  const box=input.closest('label').nextElementSibling;
  box.querySelectorAll('.mpc-name-idea').forEach(b=>b.onclick=()=>{input.value=b.dataset.name;this.draft.name=b.dataset.name;box.querySelectorAll('.mpc-name-idea').forEach(x=>{const on=x===b;x.classList.toggle('active',on);x.setAttribute('aria-pressed',String(on));});});
  input.addEventListener('input',()=>box.querySelectorAll('.mpc-name-idea').forEach(x=>{const on=x.dataset.name===input.value;x.classList.toggle('active',on);x.setAttribute('aria-pressed',String(on));}));
 };

 // The territory sheet gains "Cut out an area".
 const inspect=P.inspect;
 P.inspect=function(id,fromList){
  const out=inspect.call(this,id,fromList);
  const t=this.currentItems().find(x=>x.id===id),actions=document.querySelector('#mpPanel .mpc-actions');
  if(t&&actions&&this.view?.kind==='territory'&&!document.getElementById('mpCutOut')){
   actions.insertAdjacentHTML('afterend','<button type="button" class="mpc-link mpc-cut" id="mpCutOut">Cut out an area ›</button>');
   document.getElementById('mpCutOut').onclick=()=>{this.view={kind:'engine'};this.cutOut(t);};
  }
  return out;
 };
})();
