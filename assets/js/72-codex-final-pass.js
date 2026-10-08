/* Mouse dragging complements native touch scrolling on Codex filter rails. */
(() => {
 let drag=null,suppressed=null;
 document.addEventListener('pointerdown',event=>{
  if(event.pointerType!=='mouse'||event.button!==0)return;
  suppressed=null;
  const rail=event.target.closest('#screen-codex .status-chips');
  if(!rail||rail.scrollWidth<=rail.clientWidth+1)return;
  drag={rail,id:event.pointerId,x:event.clientX,left:rail.scrollLeft,moved:false};
 });
 document.addEventListener('pointermove',event=>{
  if(!drag||event.pointerId!==drag.id)return;
  if(!(event.buttons&1)){finish();return;}
  const delta=event.clientX-drag.x;
  if(!drag.moved&&Math.abs(delta)<6)return;
  if(!drag.moved){drag.moved=true;drag.rail.classList.add('is-mouse-dragging');drag.rail.setPointerCapture(event.pointerId);}
  event.preventDefault();drag.rail.scrollLeft=drag.left-delta;
 },{passive:false});
 function finish(){if(!drag)return;const {rail,id,moved}=drag;drag=null;rail.classList.remove('is-mouse-dragging');if(moved){suppressed=rail;setTimeout(()=>{if(suppressed===rail)suppressed=null;},400);}if(rail.hasPointerCapture(id))rail.releasePointerCapture(id);}
 document.addEventListener('pointerup',event=>{if(drag?.id===event.pointerId)finish();});
 document.addEventListener('pointercancel',event=>{if(drag?.id===event.pointerId)finish();});
 window.addEventListener('blur',finish);
 document.addEventListener('click',event=>{if(suppressed&&event.detail>0&&suppressed.contains(event.target)){event.preventDefault();event.stopImmediatePropagation();suppressed=null;}},true);
})();

/* Shared identity rules and reader layout. Explicit ID links retain their targets. */
(() => {
  const roles=CodexRelations.definitions.npc;
  CodexRelations.definitions.player=Object.fromEntries(Object.entries(roles).map(([key,value])=>[key,{...value,targets:['npc','player','pc']}]));
  CodexRelations.definitions.pc=Object.fromEntries(Object.entries(roles).map(([key,value])=>[key,{...value,targets:['npc','player','pc']}]));
  Object.assign(CodexRelations.definitions.player.family,{field:'familyLinks',many:true,refs:true});
  Object.assign(CodexRelations.definitions.player.partner,{field:'romanceLinks',many:true,refs:true});

  // Cover older editors using the same event model and commit boundary.
  // Failed persistence removes only events created by this attempt.
  const track=(object,name)=>{const action=object[name];if(!action)return;object[name]=async function(...args){
    if(CodexRollout.pending)return action.apply(this,args);
    const collections=[...new Set(Object.keys(CodexRelations.definitions).map(t=>CodexEntries.types[t].collection))];
    const before=Object.fromEntries(collections.map(key=>[key,Utils.clone(state[key]||[])]));
    const commit=Actions.commit;let captured=false;
    Actions.commit=async function(...params){
      const added=[];
      if(!captured){for(const key of collections){const previous=new Map((state[key]||[]).map(r=>[r.id,new Set((r.codexRelationshipHistory||[]).map(e=>e.id))]));CodexHistory.captureCollection(key,before[key]);for(const r of state[key]||[])added.push({record:r,ids:new Set((r.codexRelationshipHistory||[]).filter(e=>!previous.get(r.id)?.has(e.id)).map(e=>e.id))});}captured=true;}
      try{return await commit.apply(this,params);}catch(error){for(const row of added)row.record.codexRelationshipHistory=(row.record.codexRelationshipHistory||[]).filter(e=>!row.ids.has(e.id));throw error;}
    };
    try{return await action.apply(this,args);}finally{Actions.commit=commit;}
  };};for(const name of ['changeFamilyConnection','changeRomanceConnection','chooseQuestGiver','saveQuest','saveNpc'])track(Actions,name);track(CodexRelations,'repair');

  const distinct=Utils.codexDistinctMentionRefs;
  Utils.codexDistinctMentionRefs=function(refs,label='') {
    let rows=distinct(refs,label),key=Utils.codexEntityNameKey||Utils.codexMentionKey;
    // A place and its own local/bastion chart are complementary views.
    rows=rows.filter(ref=>{
      if(ref.type!=='map')return true;
      const map=CodexEntries.get('map',ref.id);if(!map||map.chartType==='world')return true;
      const places=rows.filter(r=>r.type==='location'&&key(CodexEntries.name(r.type,CodexEntries.get(r.type,r.id)))===key(map.name));
      return places.length!==1;
    });
    // Only a unique full-name roster/history pair is treated as two views.
    // Same surnames, multiple roster matches and unrelated names remain ambiguous.
    return rows.filter(ref=>{
      if(ref.type!=='pc')return true;
      const pc=CodexEntries.get('pc',ref.id),name=key(pc?.name);if(!name)return true;
      const players=CodexEntries.records('player').filter(r=>CodexEntries.visible('player',r)&&key(r.character)===name);
      const past=CodexEntries.records('pc').filter(r=>CodexEntries.visible('pc',r)&&key(r.name)===name);
      return !(players.length===1&&past.length===1&&rows.some(r=>r.type==='player'&&String(r.id)===String(players[0].id)));
    });
  };

  const open=Modal.open;
  Modal.open=function(...args){const result=open.apply(this,args);CodexReaderLayout.refresh();return result;};
  const back=Modal.back;Modal.back=function(...args){const result=back.apply(this,args);CodexReaderLayout.refresh();return result;};
})();

const CodexReaderLayout={
  refresh(){
    const modal=document.getElementById('modal');if(!modal)return;
    const reader=!modal.classList.contains('codex-editor')&&!!modal.querySelector('.record-sheet,.codex-connections-wrap,.quest-card,.ship-detail-card,.npc-detail,.npc-detail-card,.npc-card,.loot-card,.org-card,.handout-notes,.handout-figure');
    modal.classList.toggle('codex-reader',reader);modal.classList.toggle('codex-type-surface',!!modal.querySelector('.codex-relation-editor,.codex-mention-editor,.codex-passages,.codex-connection-explorer,.codex-health-group,.codex-health-row,.codex-add-row,.codex-reference-list'));if(!reader)return;
    modal.querySelectorAll('.npc-detail-notes,.ship-detail-notes,.org-notes,.quest-notes,.handout-notes,.loot-note').forEach(note=>{if(!note.textContent.trim()||note.textContent.trim()==='No notes recorded.')note.remove();});
    const quest=modal.querySelector('.quest-card'),share=modal.querySelector('.share-sheet-btn');
    if(quest&&share){const actions=quest.querySelector('.list-actions');if(actions&&!actions.contains(share)){const previous=share.parentElement;actions.append(share);if(previous!==quest&&!previous.children.length)previous.remove();}}
    // Consolidate secondary relationship tools rather than scattering large buttons.
    const sources=[...modal.querySelectorAll('.codex-source-actions')].filter(el=>[...el.querySelectorAll('button')].every(b=>/CodexRelations\.open|CodexMentions\.open/.test(b.getAttribute('onclick')||'')));
    if(sources.length){let tools=modal.querySelector('.codex-reader-tools');if(!tools){tools=document.createElement('details');tools.className='codex-reader-tools';tools.innerHTML='<summary>Connection tools</summary><div class="codex-reader-tool-buttons"></div>';
      // v42.59: inside Connections (opened with it), not a stray section after the actions.
      const home=modal.querySelector('.codex-connections-wrap .codex-connections-body');if(home)home.append(tools);else sources[0].before(tools);}
      for(const source of sources){tools.lastElementChild.append(...source.children);source.remove();}
    }
  }
};





/* NPC relationship tools stay inside the editor: no modal replacement or lost files. */
const CodexCharacterRelationships={
 syncProfileLinks(ref){const r=CodexEntries.get(ref.type,ref.id),adapter=document.querySelector('[data-profile-link-adapters]');if(!adapter||!r)return;for(const [field,name] of [['familyLinks','rosterFamilyLink'],['romanceLinks','rosterRomanceLink']]){const keys=new Set((r[field]||[]).map(FamilyConnections.key));for(const input of adapter.querySelectorAll('input[name="'+name+'"]'))input.checked=keys.has(input.value);for(const key of keys)if(![...adapter.querySelectorAll('input[name="'+name+'"]')].some(i=>i.value===key)){const input=document.createElement('input');input.type='checkbox';input.name=name;input.value=key;input.checked=true;adapter.append(input);}}CodexDrafts.active?.flush();},
 show(button){
  const ref={type:button.dataset.relationshipEditor,id:button.dataset.id};
  if(!CodexRelations.editable(ref))return;
  const section=button.closest('.character-editor-relationships');
  let host=section.querySelector('[data-inline-relationships]');
  if(!host){host=document.createElement('div');host.dataset.inlineRelationships=ref.type+':'+ref.id;section.append(host);}
  if(ref.type==='player')this.syncProfileLinks(ref);host.hidden=false;host.innerHTML=CodexRelations.render(ref);button.hidden=true;section.querySelector(':scope > .field-hint')?.remove();CodexRelations.search();
 }
};
(()=>{const open=CodexRelations.open;CodexRelations.open=function(type,id){
 const host=document.querySelector('[data-inline-relationships]');
 if(host&&host.dataset.inlineRelationships===type+':'+id&&document.getElementById('modal').classList.contains('codex-editor')){
  const ref={type,id:String(id)};if(!this.editable(ref))return;
  const role=host.querySelector('#relationRole')?.value,query=host.querySelector('#relationSearch')?.value||'';
  if(type==='player')CodexCharacterRelationships.syncProfileLinks(ref);host.innerHTML=this.render(ref);if(role&&this.definitions[type]?.[role])host.querySelector('#relationRole').value=role;host.querySelector('#relationSearch').value=query;this.search();return;
 }
 return open.call(this,type,id);
};})();
/* Keep the focused family/romance tools, including suggestions and dismissal,
   inside the profile editor without replacing its DOM or selected files. */
CodexCharacterRelationships.profile=function(id,kind){
 const modal=document.getElementById('modal'),r=FamilyConnections.editable(id);
 if(!r||!modal.classList.contains('codex-editor')||!document.getElementById('rosterCharacter')||String(Modal._current?.opts?.editorRecordId)!==String(id))return false;
 const details=modal.querySelector(kind==='family'?'.profile-family-editor':'.profile-romance-editor');if(!details)return false;
 const field=kind==='family'?'familyLinks':'romanceLinks',inputName=kind==='family'?'rosterFamilyLink':'rosterRomanceLink',body=details.querySelector(kind==='family'?'.family-picker-body':'.romance-picker-body');
 let host=details.querySelector('[data-inline-profile-relationships]');
 if(!host){host=document.createElement('div');host.dataset.inlineProfileRelationships=kind;host._links=new Set((r[field]||[]).map(FamilyConnections.key));for(const child of [...body.children])child.hidden=true;body.append(host);}
 if(!host._links)host._links=new Set((r[field]||[]).map(FamilyConnections.key));
 const next=new Set((r[field]||[]).map(FamilyConnections.key));
 for(const key of new Set([...host._links,...next]))if(host._links.has(key)!==next.has(key)){
  let input=[...details.querySelectorAll('input[name="'+inputName+'"]')].find(e=>e.value===key);
  if(!input){input=document.createElement('input');input.type='checkbox';input.name=inputName;input.value=key;input.hidden=true;body.append(input);}
  input.checked=next.has(key);input.dispatchEvent(new Event('change',{bubbles:true}));
 }
 host._links=next;const query=host.querySelector('input[type=search]')?.value||'';
 host.innerHTML='<p class="field-hint">Relationship changes save immediately. Use Save for your other character edits.</p>'+(kind==='family'?FamilyConnections:RomanceConnections).render(r);
 const search=host.querySelector('input[type=search]');if(search&&query){search.value=query;App.filterFamilyConnections(search);}
 details.open=true;CodexDrafts.active?.flush();return true;
};
(()=>{
 for(const [kind,name] of [['family','familyConnections'],['romance','romanceConnections']]){const original=Forms[name];Forms[name]=function(id){if(CodexCharacterRelationships.profile(id,kind))return;return original.call(this,id);};}
})();

