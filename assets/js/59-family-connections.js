/* Family relationship editing reuses roster familyLinks; surname suggestions remain unconfirmed. */
const FamilyConnections = {
  limit:80,
  atLimit(r,field){return new Set((r[field]||[]).map(this.key)).size>=this.limit;},
  capacity(r,field){const count=new Set((r[field]||[]).map(this.key)).size;return '<p class="field-hint" role="status">'+count+' of '+this.limit+' profile links used.'+(count>=this.limit?' Remove a profile link before adding another.':'')+'</p>';},
  key:ref=>ref.type+':'+ref.id,
  editable(id){const r=App.rosterEntries().find(r=>String(r.id)===String(id));return r&&r.role!=='dm'&&App.canEditRosterProfile(r)?r:null;},
  targets(r){return Utils.familyTargets().filter(t=>FamilyConnections.key(t)!=='player:'+r.id);},
  dismissed(r){return new Set((r.familySuggestionDismissals||[]).map(FamilyConnections.key));},
  render(r){
    const members=Utils.familyMembersFor({type:'player',id:r.id}),byKey=new Map(members.map(m=>[this.key(m),m])),dismissed=this.dismissed(r),own=new Set((r.familyLinks||[]).map(this.key));
    const sections={recorded:[],suggested:[],dismissed:[],other:[]};
    this.targets(r).forEach(target=>{const key=this.key(target),member=byKey.get(key),group=member?.manual?'recorded':dismissed.has(key)?'dismissed':member?.surnameMatch?'suggested':'other';
      const control=(label,action)=>`<button type="button" class="button small secondary" data-family-player="${Utils.esc(r.id)}" data-family-action="${action}" ${action==='confirm'&&this.atLimit(r,'familyLinks')?'disabled':''} data-family-type="${Utils.esc(target.type)}" data-family-id="${Utils.esc(target.id)}" onclick="Actions.changeFamilyConnection(this.dataset.familyPlayer,this.dataset.familyType,this.dataset.familyId,this.dataset.familyAction)">${label}</button>`;
      const controls=group==='recorded'?(own.has(key)?control('Remove my link','remove'):'<span class="hint">Recorded on another profile</span>'):group==='dismissed'?control('Restore suggestion','restore'):control(group==='suggested'?'Confirm family':'Add family','confirm')+(group==='suggested'?control('Dismiss','dismiss'):'');
      sections[group].push(`<div class="family-connection-option" data-family-find="${Utils.esc(Utils.codexMentionKey(target.name+' '+target.kind))}"><div><b>${Utils.esc(target.name)}</b><small>${Utils.esc(target.kind)}${group==='suggested'?' · Shared surname':''}</small></div><div class="family-connection-actions">${controls}</div></div>`);
    });
    const titles={recorded:'Recorded family',suggested:'Suggested family',dismissed:'Dismissed suggestions',other:'Add a family connection'};
    return `<div class="family-connection-editor" data-player-id="${Utils.esc(r.id)}"><p class="field-hint">Confirm family to record a relationship. Shared surnames alone remain suggestions. Dismiss hides a suggestion on this character and can be reversed.</p>${this.capacity(r,'familyLinks')}<label for="familyConnectionSearch">Find a character or NPC</label><input id="familyConnectionSearch" type="search" placeholder="Search names…" oninput="App.filterFamilyConnections(this)">${Object.entries(sections).map(([key,rows])=>rows.length?`<section class="family-connection-section"><h3>${titles[key]}</h3>${key==='other'?'<details><summary>Browse other characters</summary>':''}${rows.join('')}${key==='other'?'</details>':''}</section>`:'').join('')}<p class="family-connection-empty" hidden>No visible characters match.</p></div>`;
  }
};
(() => {
  Forms.familyConnections=function(id){const r=FamilyConnections.editable(id);if(!r)return App.toast('You can manage your own character’s family connections.');App.openSheet('Family · '+(r.character||r.name),FamilyConnections.render(r));};
  App.filterFamilyConnections=function(input){const editor=input.closest('.family-connection-editor'),query=Utils.codexMentionKey(input.value),tokens=query.split(/\s+/).filter(Boolean);let found=0;editor.querySelectorAll('.family-connection-section').forEach(section=>{let count=0;section.querySelectorAll('[data-family-find]').forEach(row=>{row.hidden=!tokens.every(token=>row.dataset.familyFind.includes(token));if(!row.hidden){count++;found++;}});section.hidden=!count;const details=section.querySelector('details');if(details&&query)details.open=true;});editor.querySelector('.family-connection-empty').hidden=found>0;};
  let saving=false;
  Actions.changeFamilyConnection=async function(playerId,type,id,action){
    if(saving)return;
    const r=FamilyConnections.editable(playerId),target=r&&FamilyConnections.targets(r).find(t=>t.type===type&&String(t.id)===String(id));if(!r||!target)return App.toast('That family connection is unavailable.');
    const ref={type,id:String(id)},key=FamilyConnections.key(ref),members=Utils.familyMembersFor({type:'player',id:r.id}),member=members.find(m=>FamilyConnections.key(m)===key),own=(r.familyLinks||[]).some(link=>FamilyConnections.key(link)===key);
    if(action==='confirm'){if(member?.manual)return;if(FamilyConnections.atLimit(r,'familyLinks'))return App.toast('Family link limit reached. Remove a profile link first.');}
    else if(action==='dismiss'){if(member?.manual||!member?.surnameMatch)return;}
    else if(action==='remove'){if(!own)return;}
    else if(action==='restore'){if(!FamilyConnections.dismissed(r).has(key))return;}
    else return;
    saving=true;
    const buttons=[...document.querySelectorAll('[data-family-action]')];buttons.forEach(b=>b.disabled=true);
    const beforeLinks=Utils.clone(r.familyLinks||[]),beforeDismissals=Utils.clone(r.familySuggestionDismissals||[]);
    try{
      r.familyLinks=r.familyLinks||[];r.familySuggestionDismissals=r.familySuggestionDismissals||[];
      if(action==='confirm'){r.familyLinks.push(ref);r.familySuggestionDismissals=r.familySuggestionDismissals.filter(x=>FamilyConnections.key(x)!==key);}
      if(action==='dismiss'&&!FamilyConnections.dismissed(r).has(key))r.familySuggestionDismissals.push(ref);
      if(action==='remove')r.familyLinks=r.familyLinks.filter(x=>FamilyConnections.key(x)!==key);
      if(action==='restore')r.familySuggestionDismissals=r.familySuggestionDismissals.filter(x=>FamilyConnections.key(x)!==key);
      await Actions.commit(action==='confirm'?'Confirmed family':action==='dismiss'?'Dismissed family suggestion':action==='remove'?'Removed family link':'Restored family suggestion',{character:r.character||r.name,target:target.name});
      const query=document.getElementById('familyConnectionSearch')?.value||'';Forms.familyConnections(r.id);const input=document.getElementById('familyConnectionSearch');if(input){input.value=query;App.filterFamilyConnections(input);}
    }catch(error){r.familyLinks=beforeLinks;r.familySuggestionDismissals=beforeDismissals;Utils.invalidateDerivedCaches();App.toast('Family change could not be saved. Try again.');console.error(error);}
    finally{saving=false;buttons.forEach(b=>{if(b.isConnected)b.disabled=false;});}
  };
})();
