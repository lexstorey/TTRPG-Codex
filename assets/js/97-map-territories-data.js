/* web-v44.0: territories are campaign data.
   Borders, their history and faction colours live in state (territories,
   territoryEvents, factionColours) and every change goes through
   Actions.commit — one Undo, synced, logged. Anyone can draw and edit; a
   border marked DM only is hidden from players and their cuts never touch it.
   The old chart viewer gets a Territories button, and record sheets list the
   territories a person, organisation or place rules or holds. */
(()=>{
 const P=MapPreview,EVENT_CAP=500,PREFIX='Borders: ';
 const round=g=>g.map(poly=>poly.map(ring=>ring.map(([x,y])=>[Math.round(x*1e5)/1e5,Math.round(y*1e5)/1e5])));
 const tidy=t=>{const geometry=round(TerritoryGeometry.of(t));return {...t,geometry,vertices:geometry[0]?.[0]||[]};};
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);

 P.read=function(){
  this.items=Utils.clone(Array.isArray(state.territories)?state.territories:[]);
  this.ownerColours=Utils.clone(state.factionColours&&typeof state.factionColours==='object'?state.factionColours:{});
  this.events=Utils.clone(Array.isArray(state.territoryEvents)?state.territoryEvents:[]);
 };

 // Apply what changed between this.items and rows onto the latest state, so a
 // border another player saved while this one was being drawn is kept.
 P.commit=function(rows,message,colours=this.ownerColours){
  const before=new Map(this.items.map(t=>[t.id,t])),after=new Map(rows.map(t=>[t.id,t]));
  const events=this.changeEvents(this.items,rows);
  const current=new Map((state.territories||[]).map(t=>[t.id,t]));
  before.forEach((t,id)=>{if(!after.has(id))current.delete(id);});
  after.forEach((t,id)=>{if(!before.has(id)||!same(before.get(id),t))current.set(id,tidy(t));});
  const nextColours={...(state.factionColours||{})};
  const keys=new Set([...Object.keys(this.ownerColours||{}),...Object.keys(colours||{})]);
  keys.forEach(k=>{if((this.ownerColours||{})[k]===(colours||{})[k])return;if(colours&&k in colours)nextColours[k]=colours[k];else delete nextColours[k];});
  state.territories=[...current.values()];
  state.factionColours=nextColours;
  state.territoryEvents=(state.territoryEvents||[]).concat(events).slice(-EVENT_CAP);
  this.read();
  Actions.commit(PREFIX+message.replace(/\.$/,''),{chart:this.chart?.name||''});
  App.toast(message);
  this.paintTerritories();this.list?.();this.legend();this.busy(false);
  return true;
 };

 // The map's Undo is the app's Undo, offered only while the last change was a border.
 P.canUndoHere=function(){return UndoHistory.canUndo()&&UndoHistory.peekLabel().startsWith(PREFIX);};
 P.undo=async function(){
  if(this.draft||!this.canUndoHere())return;
  const label=await UndoHistory.undo();
  if(label)App.toast('Undid: '+label.slice(PREFIX.length));
 };
 const oldBusy=P.busy;
 P.busy=function(value){oldBusy.call(this,value);const b=document.getElementById('mpUndo');if(b)b.disabled=!!value||!this.canUndoHere();};

 // Everyone may edit; only the DM may hide a border from the table.
 const oldForm=P.form;
 P.form=function(){
  oldForm.call(this);
  const secret=document.getElementById('mpSecret');
  if(secret&&!App.isDM()){secret.checked=!!this.draft?.secret;secret.closest('label').hidden=true;}
 };

 // State changed underneath (Undo, another player's save, a pull): repaint.
 P.syncFromState=function(){
  if(!document.getElementById('mpShell')||!this.chart)return;
  this.read();if(!this.map)return;
  this.paintTerritories();this.legend();
  if(this.draft)return;this.busy(false);
  if(this.selectedId&&this.currentItems().some(t=>t.id===this.selectedId))this.inspect(this.selectedId);
  else{this.selectedId=null;this.list();}
 };
 const renderAll=Render.all;
 Render.all=function(...args){const out=renderAll.apply(this,args);try{P.syncFromState();}catch(e){console.warn('Territories repaint failed',e);}return out;};

 // The old chart viewer opens the territory viewer on the same chart and level.
 const render=MapEditor.render;
 MapEditor.render=function(...args){
  const out=render.apply(this,args);
  const tools=document.querySelector('#mapEditor .map-editor-tools'),id=this.mapId;
  if(tools&&id&&!tools.querySelector('.map-territories-tool')){
   const count=(state.territories||[]).filter(t=>String(t.chartId)===String(id)&&String(t.levelId)===String(this.levelId)&&(!t.secret||App.isDM())).length;
   const b=document.createElement('button');b.type='button';b.className='map-tool map-territories-tool';
   b.innerHTML=`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6l5-2 6 2 5-2v14l-5 2-6-2-5 2z"></path><path d="M9 4v14M15 6v14"></path></svg>Territories${count?` (${count})`:''}`;
   b.onclick=()=>{const levelId=MapEditor.levelId;MapEditor.close();P.open(id,{levelId});};
   const pins=[...tools.querySelectorAll('.map-tool')].find(x=>x.getAttribute('onclick')==='MapEditor.toggleList()');
   if(pins)pins.after(b);else tools.append(b);
  }
  return out;
 };

 // Record sheets: the territories this entry rules or holds, above Connections.
 P.attachTerritories=function(type,id){
  this.read();const ref=type+':'+id,rows=this.referenceTerritories(ref),host=document.querySelector('#modal .record-sheet');if(!host)return;
  host.querySelector('.mp-territories-section')?.remove();if(!rows.length)return;
  const ruled=rows.filter(t=>t.ruler===ref).length,held=rows.filter(t=>t.controller===ref).length;
  const section=document.createElement('section');section.className='rs-section mp-territories-section';
  section.innerHTML=`<h3 class="rs-section-title">Territories</h3><button type="button" class="rs-row mp-territory-row" data-reference="${this.esc(ref)}"><span>${rows.length} ${rows.length===1?'territory':'territories'}<small>${ruled} ruled · ${held} held</small></span><span class="rs-row-end" aria-hidden="true">›</span></button>`;
  section.querySelector('button').onclick=e=>this.openTerritoryDirectory(e.currentTarget.dataset.reference);
  // 83 moves Connections and the actions into place after the sheet opens, so re-anchor once it has.
  const place=()=>{if(!section.isConnected&&section.parentNode)return;const sheet=section.closest('.record-sheet')||host,anchor=sheet.querySelector(':scope > .codex-connections-wrap')||sheet.querySelector('.codex-connections-wrap')||sheet.querySelector('.rs-actions');if(anchor&&anchor!==section.nextElementSibling)anchor.before(section);else if(!anchor&&!section.parentNode)sheet.append(section);};
  host.append(section);place();setTimeout(place,0);requestAnimationFrame(()=>requestAnimationFrame(place));
 };
 [['openNpc','npc'],['openOrg','org'],['openPc','pc'],['openRosterProfile','player'],['openLocation','location']].forEach(([method,type])=>{
  const original=App[method];if(typeof original!=='function')return;
  App[method]=function(id,...args){const result=original.call(this,id,...args);try{P.attachTerritories(type,id);}catch(e){console.warn('Territories section failed',e);}return result;};
 });
})();
