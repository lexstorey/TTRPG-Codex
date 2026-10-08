/* Focused romance editing keeps profile links and NPC partner fields distinct. */
const RomanceConnections = {
  key:FamilyConnections.key,
  targets(r){return Utils.romanceTargets().filter(t=>Utils.canViewSecret(t.record)&&this.key(t)!=='player:'+r.id);},
  render(r){
    const members=new Map(Utils.romanceMembersFor({type:'player',id:r.id}).map(m=>[this.key(m),m])),own=new Set((r.romanceLinks||[]).map(this.key)),groups={recorded:[],other:[]};
    this.targets(r).forEach(target=>{const key=this.key(target),member=members.get(key),recorded=!!(member?.manual||member?.automatic);
      const button=(label,action)=>`<button type="button" class="button small secondary" data-romance-player="${Utils.esc(r.id)}" data-romance-type="${Utils.esc(target.type)}" data-romance-id="${Utils.esc(target.id)}" data-romance-action="${action}" ${action==='add'&&FamilyConnections.atLimit(r,'romanceLinks')?'disabled':''} onclick="Actions.changeRomanceConnection(this.dataset.romancePlayer,this.dataset.romanceType,this.dataset.romanceId,this.dataset.romanceAction)">${label}</button>`;
      const controls=own.has(key)?button('Remove my link','remove'):recorded?'<span class="hint">'+(member.automatic?'Recorded on NPC partner field':'Recorded on another profile')+'</span>':button('Add relationship','add');
      const source=member?.automatic?' · NPC partner field'+(own.has(key)?' and this profile':''):own.has(key)?' · This profile':'';
      groups[recorded?'recorded':'other'].push(`<div class="family-connection-option" data-family-find="${Utils.esc(Utils.codexMentionKey(target.name+' '+target.kind))}"><div><b>${Utils.esc(target.name)}</b><small>${Utils.esc(target.kind+source)}</small>${member?.automatic&&own.has(key)?'<small>Removing your profile link leaves the NPC partner field unchanged.</small>':''}</div><div class="family-connection-actions">${controls}</div></div>`);
    });
    return `<div class="family-connection-editor romance-connection-editor" data-player-id="${Utils.esc(r.id)}"><p class="field-hint">Add a recorded romantic relationship, or remove a link saved on this profile. NPC partner fields are managed on the NPC entry; a relationship recorded there remains visible.</p>${FamilyConnections.capacity(r,'romanceLinks')}<label for="romanceConnectionSearch">Find a character or NPC</label><input id="romanceConnectionSearch" type="search" placeholder="Search names…" oninput="App.filterFamilyConnections(this)">${Object.entries(groups).map(([key,rows])=>rows.length?`<section class="family-connection-section"><h3>${key==='recorded'?'Recorded relationships':'Add a relationship'}</h3>${key==='other'?'<details><summary>Browse other characters</summary>':''}${rows.join('')}${key==='other'?'</details>':''}</section>`:'').join('')}<p class="family-connection-empty" hidden>No visible characters match.</p></div>`;
  }
};
(() => {
  Forms.romanceConnections=function(id){const r=FamilyConnections.editable(id);if(!r)return App.toast('You can manage your own character’s relationships.');App.openSheet('Relationships · '+(r.character||r.name),RomanceConnections.render(r));};
  let saving=false;
  Actions.changeRomanceConnection=async function(playerId,type,id,action){
    if(saving)return;
    const r=FamilyConnections.editable(playerId),target=r&&RomanceConnections.targets(r).find(t=>t.type===type&&t.id===String(id));if(!r||!target)return App.toast('That relationship is unavailable.');
    const ref={type,id:String(id)},key=RomanceConnections.key(ref),own=(r.romanceLinks||[]).some(x=>RomanceConnections.key(x)===key),member=Utils.romanceMembersFor({type:'player',id:r.id}).find(x=>RomanceConnections.key(x)===key);
    if(action==='add'){if(own||member?.manual||member?.automatic)return;if(FamilyConnections.atLimit(r,'romanceLinks'))return App.toast('Romance link limit reached. Remove a profile link first.');}else if(action==='remove'){if(!own)return;}else return;
    saving=true;const buttons=[...document.querySelectorAll('[data-romance-action]')];buttons.forEach(b=>b.disabled=true);const before=Utils.clone(r.romanceLinks||[]);
    try{
      r.romanceLinks=action==='add'?[...(r.romanceLinks||[]),ref]:(r.romanceLinks||[]).filter(x=>RomanceConnections.key(x)!==key);
      await Actions.commit(action==='add'?'Added romantic relationship':'Removed profile romance link',{character:r.character||r.name,target:target.name});
      const query=document.getElementById('romanceConnectionSearch')?.value||'';Forms.romanceConnections(r.id);const input=document.getElementById('romanceConnectionSearch');if(input){input.value=query;App.filterFamilyConnections(input);}
    }catch(error){r.romanceLinks=before;Utils.invalidateDerivedCaches();App.toast('Relationship change could not be saved. Try again.');console.error(error);}finally{saving=false;buttons.forEach(b=>{if(b.isConnected)b.disabled=false;});}
  };
})();
