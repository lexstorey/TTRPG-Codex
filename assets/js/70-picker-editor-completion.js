/* Remaining record editors and picker recovery. Never draft credentials. */
const PickerCompletion={
 configs:{
  orgMembers:{collection:'orgs',form:'orgMembers',save:'saveOrgMembers',noName:true,sections:{}},
  orgShips:{collection:'orgs',form:'orgShips',save:'saveOrgShips',noName:true,sections:{}},
  markerLinks:{collection:'maps',form:'markerLocationLinks',save:'saveMarkerLocationLinks',noName:true,parentRecord:true,key:a=>a[0]+':'+a[1],sections:{}},
  markerView:{collection:'maps',related:['locations'],form:'newMarkerLocationView',save:'saveNewMarkerLocationView',nameField:'markerNewViewName',optionalName:true,parentRecord:true,key:a=>a[0]+':'+a[1],sections:{}},
  session:{collection:'sessions',form:'session',save:'saveSession',nameField:'sessNumber',sections:{sessNumber:'Session',sessOnes:'Roll statistics'}},
  document:{collection:'documents',form:'document',save:'saveDocument',nameField:'docTitle',sections:{docTitle:'Document',docUrl:'Link'}},
  festival:{collection:'customFestivals',form:'customFestival',save:'saveCustomFestival',nameField:'festName',sections:{festName:'Identity',festMonth:'Date',festDesc:'Description'}},
  resource:{collection:'resources',form:'resource',save:'saveResource',nameField:'resName',sections:{resName:'Resource',resQty:'Stock'}},
  fitting:{collection:'fittings',form:'fitting',save:'saveFitting',nameField:'fName',sections:{fName:'Fitting',fDescription:'Description'}},
  consumable:{collection:'consumables',form:'consumable',save:'saveConsumable',nameField:'cName',sections:{cName:'Consumable',cDescription:'Description'}},
  falseFlag:{collection:'falseFlags',form:'falseFlag',save:'saveFalseFlag',nameField:'ffName',sections:{ffName:'Flag',ffNotes:'Notes'}},
  weaponInventory:{collection:'weaponInventory',form:'ownedWeapon',save:'saveOwnedWeapon',nameField:'ownedWeaponId',sections:{ownedWeaponId:'Weapon'}}
 },
 restoreMarkerParent(mapId,pinId){Forms.markerLocationLinks(mapId,pinId);queueMicrotask(()=>{const button=[...document.querySelectorAll('.editor-draft-banner button')].find(b=>b.textContent==='Restore'&&!b.hidden);button?.click();});}
};
(()=>{
 for(const [kind,c] of Object.entries(PickerCompletion.configs))CodexRollout.install(kind,c);
 const validate=CodexRollout.validate;CodexRollout.validate=function(kind,id,args){if(!validate.call(this,kind,id,args))return false;
 if(kind==='markerView'&&!document.getElementById('markerNewViewImage')?.files.length)return this.fail('markerNewViewImage','Choose a location-view image. The heading is optional.');
 if(kind==='document'){const value=document.getElementById('docUrl').value.trim();try{const url=new URL(value);if(!['http:','https:'].includes(url.protocol))throw Error();}catch(_){return this.fail('docUrl','Enter a complete http or https link.');}}
 for(const field of kind==='session'?['sessNumber','sessOnes','sessTwenties']:kind==='festival'?['festDay']:kind==='consumable'?['cQty']:kind==='weaponInventory'?['ownedWeaponQty']:[]){const n=Number(document.getElementById(field).value);if(!Number.isInteger(n)||n<0)return this.fail(field,'Enter a non-negative whole number.');}
 if(kind==='festival'){const month=Number(document.getElementById('festMonth').value),day=Number(document.getElementById('festDay').value);const max=Calendar.maxMonthDays?Calendar.maxMonthDays(month):(month===1?29:(Calendar.MONTHS[month]?.days||31));if(day<1||day>max)return this.fail('festDay','Choose a valid day for this month.');}
 return true;
 };
 const giverRender=QuestGivers.render;QuestGivers.render=function(q){return giverRender.call(this,q).replace('class="family-connection-editor"','class="family-connection-editor" data-quest-giver-id="'+Utils.esc(q.id)+'"');};
 const mount=CodexCreate.mount;CodexCreate.mount=function(){mount.call(this);const host=document.querySelector('[data-quest-giver-id]');if(host)this.panel(host,{mode:'savedGiver',id:host.dataset.questGiverId,types:['npc','org','player','pc']},['npc','org']);};
 const apply=CodexCreate.apply;CodexCreate.apply=async function(panel,ref){const spec=JSON.parse(panel.dataset.spec);if(spec.mode==='savedGiver'){if(!App.isDM()||!panel.isConnected||!QuestGivers.editable(spec.id)||!QuestGivers.targets().some(t=>t.type===ref.type&&t.id===ref.id))return;await Actions.chooseQuestGiver(spec.id,ref.type,ref.id);return;}return apply.call(this,panel,ref);};
})();
