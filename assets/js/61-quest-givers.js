/* Explicit quest-giver identity; free text remains a supported fallback. */
const QuestGivers={
 targets(){return ['npc','player','pc','org'].flatMap(type=>CodexEntries.records(type).filter(r=>CodexEntries.visible(type,r)).map(r=>({type,id:String(r.id),name:CodexEntries.name(type,r),kind:CodexEntries.types[type].singular,context:[r.status,r.location].filter(Boolean).join(' · ')}))).filter(t=>t.name);},
 editable(id){const q=CodexEntries.get('quest',id);return App.isDM()&&CodexEntries.visible('quest',q)?q:null;},
 target(q){const ref=q.giverRef;return ref&&['npc','player','pc','org'].includes(ref.type)?CodexEntries.get(ref.type,ref.id):null;},
 render(q){return '<div class="family-connection-editor"><p class="field-hint">Choose the intended giver by identity. This connection survives renaming. Free-text givers remain supported; clearing this selection returns to name matching.</p><label for="questGiverSearch">Find a character or organisation</label><input id="questGiverSearch" type="search" oninput="App.filterFamilyConnections(this)" placeholder="Search names…">'+(q.giverRef?'<button class="button secondary" data-quest="'+Utils.esc(q.id)+'" onclick="Actions.chooseQuestGiver(this.dataset.quest, null, null)">Clear selected giver</button>':'')+'<section class="family-connection-section">'+this.targets().map(t=>'<div class="family-connection-option" data-family-find="'+Utils.esc(Utils.codexMentionKey(t.name+' '+t.kind))+'"><div><b>'+Utils.esc(t.name)+'</b><small>'+Utils.esc([t.kind,t.context].filter(Boolean).join(' · '))+'</small></div><div class="family-connection-actions"><button class="button small secondary" data-type="'+t.type+'" data-id="'+Utils.esc(t.id)+'" onclick="CodexEntries.open(this.dataset.type,this.dataset.id)">View entry</button><button class="button small secondary" data-quest="'+Utils.esc(q.id)+'" data-type="'+t.type+'" data-id="'+Utils.esc(t.id)+'" onclick="Actions.chooseQuestGiver(this.dataset.quest,this.dataset.type,this.dataset.id)">'+(q.giverRef?.type===t.type&&String(q.giverRef.id)===t.id?'Selected':'Choose giver')+'</button></div></div>').join('')+'</section><p class="family-connection-empty" hidden>No visible entries match.</p></div>';}
};
Forms.questGiver=function(id){const q=QuestGivers.editable(id);if(!q)return App.toast('Only the DM can select quest-giver identities.');App.openSheet('Quest giver · '+q.title,QuestGivers.render(q));};
(() => {
 let saving=false;
 Actions.chooseQuestGiver=async function(id,type,targetId){if(saving)return;const q=QuestGivers.editable(id),t=type&&QuestGivers.targets().find(t=>t.type===type&&t.id===String(targetId));if(!q||(type&&!t))return App.toast('That giver is unavailable.');const before={giver:q.giver,ref:Utils.clone(q.giverRef||null)};saving=true;const buttons=[...document.querySelectorAll('.family-connection-editor button')];buttons.forEach(b=>b.disabled=true);try{q.giverRef=t?{type:t.type,id:t.id}:null;if(t)q.giver=t.name;await Actions.commit(q.secret?'Updated secret Quest':'Selected quest giver',q.secret?{type:'Quest'}:{title:q.title});Forms.questGiver(q.id);}catch(e){q.giver=before.giver;q.giverRef=before.ref;Utils.invalidateDerivedCaches();App.toast('Giver change could not be saved. Try again.');console.error(e);}finally{saving=false;buttons.forEach(b=>{if(b.isConnected)b.disabled=false;});}};
 const card=Components.questCard;Components.questCard=function(q,...args){const target=QuestGivers.target(q),display=q.giverRef?{...q,giver:target&&CodexEntries.visible(q.giverRef.type,target)?CodexEntries.name(q.giverRef.type,target):'Unavailable giver'}:q;let html=card.call(this,display,...args);if(QuestGivers.editable(q.id))html=html.replace('<div class="list-actions">','<div class="list-actions"><button class="button small secondary" data-quest="'+Utils.esc(q.id)+'" onclick="Forms.questGiver(this.dataset.quest)">Choose quest giver</button>');return html;};
})();

/* In-editor selection stays in the parent draft until Save.
   v48.2: anyone who can edit the quest can pick its giver (it was the DM's; players could only type a
   name, which linked nothing). One field: type, tap the match. Leaving the field with one entry's
   exact name links it. A secret entry can only be picked on a secret quest: the giver's name is
   printed on the quest for everyone who sees it. */
QuestGivers.record=ref=>(ref&&['npc','player','pc','org'].includes(ref.type)?CodexEntries.get(ref.type,ref.id):null);
QuestGivers.blocked=function(ref,questIsSecret){return this.record(ref)?.secret===true&&!questIsSecret;};
QuestGivers.blockedText=ref=>CodexEntries.name(ref.type,QuestGivers.record(ref))+' is secret and this quest isn’t. Everyone would see the name.';
QuestGivers.find=function(text,limit=5){
  const key=Utils.codexMentionKey(text);
  if(!key)return [];
  return this.targets().map(t=>{
    const rec=this.record(t),names=CodexEntries.mentions(t.type,rec).map(n=>Utils.codexMentionKey(n)).filter(Boolean);
    const rank=names.includes(key)?0:names.some(n=>n.startsWith(key))?1:names.some(n=>n.split(' ').some(w=>w.startsWith(key)))?2:names.some(n=>n.includes(key))?3:9;
    return {...t,rank,rec,gone:t.type==='npc'&&rec.status==='Dead'?1:0};
  }).filter(t=>t.rank<9).sort((a,b)=>a.rank-b.rank||a.gone-b.gone||a.name.localeCompare(b.name)).slice(0,limit);
};
QuestGivers.pickDraft=function(type,id){
  const t=this.targets().find(t=>t.type===type&&t.id===String(id));
  const field=document.getElementById('qGiverRef'),name=document.getElementById('qGiver');
  if(!t)return App.toast('That entry isn’t available any more.');
  if(!field||!name)return;
  if(this.blocked(t,!!document.getElementById('qSecret')?.checked))return App.toast(this.blockedText(t));
  name.value=t.name;
  field.value=JSON.stringify({type:t.type,id:t.id});
  field.dispatchEvent(new Event('input',{bubbles:true}));
  name.dispatchEvent(new Event('change',{bubbles:true}));
};
(() => {
  const esc=v=>Utils.esc(v==null?'':String(v));
  const face=t=>{
    const src=Utils.safeImageUrl(CodexEntries.image(t.type,QuestGivers.record(t),'connection')||'');
    return `<span class="qg-face${t.type==='org'?' is-org':''}" aria-hidden="true">${src?`<img src="${esc(src)}" alt="" loading="lazy" decoding="async">`:esc(t.name.trim().charAt(0).toUpperCase())}</span>`;
  };
  QuestGivers.drawPicks=function(){
    const box=document.getElementById('qGiverPicks'),name=document.getElementById('qGiver'),field=document.getElementById('qGiverRef');
    if(!box||!name||!field)return;
    const secret=!!document.getElementById('qSecret')?.checked;
    const list=field.value||box.dataset.shut==='1'?[]:this.find(name.value);
    // Pressing a row must not take focus from the field first: leaving it can link an exact name.
    box.innerHTML=list.map(t=>`<button type="button" class="qg-pick" onmousedown="event.preventDefault()" onclick="QuestGivers.pickDraft('${esc(t.type)}','${esc(t.id)}')">${face(t)}<span class="qg-pick-text"><b>${esc(t.name)}</b><small>${esc([t.kind,t.rec.job,t.gone?'Dead':''].filter(Boolean).join(' · '))}</small></span>${this.blocked(t,secret)?'<span class="chip qg-tag">Secret</span>':''}</button>`).join('');
  };
  QuestGivers.refreshDraftSelection=function(){
    const field=document.getElementById('qGiverRef'),box=document.getElementById('qGiverSelection'),name=document.getElementById('qGiver');
    if(!field||!box)return;
    let ref=null;try{ref=field.value?JSON.parse(field.value):null;}catch(_){}
    const rec=this.record(ref),seen=rec&&CodexEntries.visible(ref.type,rec);
    box.innerHTML=ref
      ?`<span>Linked to ${seen?`${esc(CodexEntries.name(ref.type,rec))}’s entry`:'an entry you can’t see'}</span><button type="button" class="qg-unlink">Unlink</button>`
      :name?.value.trim()?'<span>A typed name, not linked to an entry.</span>':'';
    const unlink=box.querySelector('.qg-unlink');
    if(unlink)unlink.onclick=()=>{field.value='';field.dispatchEvent(new Event('input',{bubbles:true}));name?.focus();};
    this.drawPicks();
  };
  const form=Forms.quest;
  Forms.quest=function(id){
    form.call(this,id);
    const name=document.getElementById('qGiver');
    if(!name)return;
    const q=CodexEntries.get('quest',id),hidden=document.createElement('input');
    hidden.type='hidden';hidden.id='qGiverRef';hidden.value=q?.giverRef?JSON.stringify(q.giverRef):'';
    const wrap=document.createElement('div');
    wrap.id='questGiverDraftPicker';
    wrap.innerHTML='<div id="qGiverSelection" class="qg-state" role="status"></div><div id="qGiverPicks" class="qg-picks" role="group" aria-label="Matching entries" data-shut="1"></div>';
    name.autocomplete='off';
    name.placeholder='Type a name';
    name.after(hidden,wrap);
    const draw=()=>QuestGivers.refreshDraftSelection(),picks=wrap.querySelector('#qGiverPicks');
    name.addEventListener('focus',()=>{picks.dataset.shut='0';QuestGivers.drawPicks();});
    name.addEventListener('input',()=>{picks.dataset.shut='0';hidden.value='';hidden.dispatchEvent(new Event('change',{bubbles:true}));});
    name.addEventListener('change',()=>{
      if(hidden.value)return;
      const exact=QuestGivers.find(name.value,50).filter(t=>t.rank===0);
      if(exact.length===1&&!QuestGivers.blocked(exact[0],!!document.getElementById('qSecret')?.checked))QuestGivers.pickDraft(exact[0].type,exact[0].id);
    });
    hidden.addEventListener('input',draw);
    hidden.addEventListener('change',draw);
    draw();
  };
})();

/* v48.2: the quests someone has given out, on their sheet (people, past characters, organisations).
   Alex: finished quests from one person "could steal loads of screen space". Open quests are listed,
   four at most; finished ones are never more than one line, which opens the list. Connections no
   longer repeats them (137 drops them from the hub). */
(() => {
  const esc=v=>Utils.esc(v==null?'':String(v));
  const ORDER={Active:0,Lead:1,Rumour:2,'On Hold':3};
  QuestGivers.finished=q=>/^(completed|failed)$/i.test(String(q?.status||'').trim());
  QuestGivers.gave=(ref,q)=>!!q?.giverRef&&q.giverRef.type===ref?.type&&String(q.giverRef.id)===String(ref.id);
  QuestGivers.split=list=>{
    const open=list.filter(q=>!QuestGivers.finished(q)).sort((a,b)=>(ORDER[a.status]??4)-(ORDER[b.status]??4)||String(a.title||'').localeCompare(String(b.title||'')));
    const done=list.filter(q=>QuestGivers.finished(q)).sort((a,b)=>Utils.int(b.completedDay)-Utils.int(a.completedDay)||String(a.title||'').localeCompare(String(b.title||'')));
    return {open,done};
  };
  QuestGivers.given=ref=>QuestGivers.split((state.quests||[]).filter(q=>QuestGivers.gave(ref,q)&&CodexEntries.visible('quest',q)));
  const row=q=>`<button type="button" class="qg-row" onclick="App.openQuest('${esc(q.id)}')"><span class="qg-name">${esc(q.title||'Untitled quest')}</span>${q.status&&q.status!=='Active'?`<span class="chip qg-tag">${esc(q.status)}</span>`:''}<span class="qg-chev" aria-hidden="true">›</span></button>`;
  Components.questsGiven=function(ref,{heading=true}={}){   // an organisation's sheet heads its own sections
    ref={type:String(ref?.type||''),id:String(ref?.id||'')};
    const {open,done}=QuestGivers.given(ref),total=open.length+done.length;
    if(!total)return '';
    const shown=open.length>4?open.slice(0,3):open;
    const more=shown.length<open.length?`See all ${total}${done.length?` · ${done.length} finished`:''}`:done.length?`${done.length} finished`:'';
    return `<div class="qg-block" data-quests-for="${esc(ref.type)}:${esc(ref.id)}">${heading?'<h3 class="qg-h">Quests given</h3>':''}<div class="qg-rows">${shown.map(row).join('')}${more?`<button type="button" class="qg-row is-more" onclick="App.openQuestsGiven('${esc(ref.type)}','${esc(ref.id)}')"><span class="qg-name">${more}</span><span class="qg-chev" aria-hidden="true">›</span></button>`:''}</div></div>`;
  };
  // A list of quests in a dialog, the finished ones folded under one line. Also Quests at a place (08b).
  Components.questList=function(list,{from=false}={}){
    const {open,done}=QuestGivers.split(list);
    const line=q=>{
      const fin=QuestGivers.finished(q);
      const sub=[from&&CodexEntries.giverName(q)?`From ${CodexEntries.giverName(q)}`:'',!from?Utils.tidyLocation(q.location||''):'',fin&&q.completedDay&&!/failed/i.test(q.status)?`Day ${q.completedDay}`:''].filter(Boolean).join(' · ');
      return `<button type="button" class="place-list-row${fin?' is-finished':''}" onclick="App.openQuest('${esc(q.id)}')">
      <span class="place-list-text"><span class="place-list-name">${esc(q.title||q.name||'Untitled quest')}</span>${sub?`<span class="place-list-sub">${esc(sub)}</span>`:''}</span>
      ${q.status?`<span class="chip place-list-tag">${esc(q.status)}</span>`:''}<span class="place-list-chev" aria-hidden="true">›</span></button>`;
    };
    const fold=open.length>0&&done.length>1;
    return open.map(line).join('')+(fold?`<details class="qg-done"><summary><span class="qg-name">${done.length} finished</span><span class="qg-chev" aria-hidden="true">›</span></summary><div class="qg-done-rows">${done.map(line).join('')}</div></details>`:done.map(line).join(''));
  };
  const sheet=ref=>{const {open,done}=QuestGivers.given(ref);return Components.questList([...open,...done])||'<p class="field-hint">No quests here yet.</p>';};
  App.openQuestsGiven=function(type,id){
    const ref={type,id:String(id)},rec=CodexEntries.get(type,id);
    if(!rec||!CodexEntries.visible(type,rec))return App.toast('That entry isn’t available any more.');
    Modal.open(`Quests from ${CodexEntries.name(type,rec)}`,`<div class="place-list" data-quest-list-for="${esc(type)}:${esc(ref.id)}">${sheet(ref)}</div>`);
  };
  // An open sheet follows the campaign: a quest finished, Undo, or someone else's change.
  const refOf=key=>{const i=key.indexOf(':');return {type:key.slice(0,i),id:key.slice(i+1)};};
  QuestGivers.refreshSheets=function(){
    document.querySelectorAll('[data-quests-for]').forEach(el=>{
      const next=document.createElement('div');next.innerHTML=Components.questsGiven(refOf(el.dataset.questsFor),{heading:!!el.querySelector('.qg-h')});
      const html=next.firstElementChild?.innerHTML||'';
      if(html!==el.innerHTML)el.innerHTML=html;
    });
    document.querySelectorAll('#modal [data-quest-list-for]').forEach(el=>{
      const next=document.createElement('div');next.innerHTML=sheet(refOf(el.dataset.questListFor));
      const was=el.querySelector('.qg-done');
      if(was?.open)next.querySelector('.qg-done')?.setAttribute('open','');
      if(next.innerHTML!==el.innerHTML)el.innerHTML=next.innerHTML;
    });
  };
  const all=Render.all;
  Render.all=function(...args){const out=all.apply(this,args);QuestGivers.refreshSheets();return out;};
})();
