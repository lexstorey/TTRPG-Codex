/* web-v44.11: entries only this device still has.
   A phone whose offline copy had stopped saving (localStorage full, see 04)
   opened that frozen copy on every visit, and a second later the cloud's copy
   replaced it: gods, handouts and crafting were there, then gone. Whatever
   took them out of the cloud, the frozen copy may be the last place they
   exist. So the first cloud copy a visit takes in is compared with what the
   device loaded; entries the cloud has not got are kept (localStorage, small)
   and offered back. Nothing is restored without asking, because an entry
   deleted on another device looks the same from here. */
(()=>{
 const KEY=()=>Campaign.localKey('shacklesRecoveryV1');
 // Lists that are rebuilt from the app's own catalogue, or are history.
 const SKIP=new Set(['log','territoryEvents','dayPasses','weaponSlots','weaponCatalogue','fittings','shipSystems','resources','roster','officers','dailyDuties','hiddenFestivals','pendingChanges','ties','tieTags','beyond']);
 const LABEL={npcs:'People',quests:'Quests',locations:'Places',ships:'Ships',orgs:'Organisations',gods:'Gods',loot:'Treasure',playerItems:'Treasure held',handouts:'Handouts',timeEvents:'Events',crafting:'Crafting projects',pcs:'Characters',maps:'Charts',territories:'Borders',fleet:'Fleet and holdings',sessions:'Sessions',plotHooks:'Plot hooks',documents:'Documents',gameDates:'Game dates',customFestivals:'Festivals',consumables:'Consumables',weaponInventory:'Weapons',falseFlags:'False flags'};
 const isIdArray=v=>Array.isArray(v)&&v.length>0&&v.every(x=>x&&typeof x==='object'&&!Array.isArray(x)&&'id' in x);
 const name=r=>String(r.name||r.title||r.label||r.id);

 // v46.35: an entry the campaign's log says was deleted after its last edit was
 // deleted on purpose, not lost. Dave deleted six people on 29 November; a device
 // of his with an older copy offered them back on 11 December, he put them back,
 // and their pictures, removed from Storage with the delete, were broken links.
 const deletions=log=>{
  const out=new Map();
  (Array.isArray(log)?log:[]).forEach(e=>{
   if(!e||!/^Deleted\b/i.test(String(e.action||'')))return;
   const at=String(e.at||''),d=e.details||{};
   [d.name,d.title,d.id].forEach(v=>{const key=String(v||'');if(key&&at>(out.get(key)||''))out.set(key,at);});
  });
  return out;
 };
 const wasDeleted=(r,del)=>{const at=del.get(String(r.id))||del.get(String(r.name||r.title||''));return !!at&&at>String(r.updatedAt||'');};
 // { key: [records] } in `from` whose id is not in `against`.
 const missing=(from,against)=>{
  const out={},del=deletions(against?.log);
  Object.keys(from||{}).forEach(k=>{
   if(SKIP.has(k)||!isIdArray(from[k]))return;
   const have=new Set((Array.isArray(against?.[k])?against[k]:[]).map(r=>String(r?.id)));
   const gone=from[k].filter(r=>!have.has(String(r.id))&&!wasDeleted(r,del));
   if(gone.length)out[k]=gone;
  });
  return out;
 };
 const merge=(a,b)=>{const out={...a};Object.keys(b||{}).forEach(k=>{const ids=new Set((out[k]||[]).map(r=>String(r.id)));out[k]=[...(out[k]||[]),...b[k].filter(r=>!ids.has(String(r.id)))];});return out;};
 const count=m=>Object.values(m).reduce((n,a)=>n+a.length,0);
 const read=()=>{try{const v=JSON.parse(localStorage.getItem(KEY())||'null');return v&&typeof v==='object'?v:{};}catch(e){return {};}};
 const write=m=>{try{count(m)?localStorage.setItem(KEY(),JSON.stringify(m)):localStorage.removeItem(KEY());return true;}catch(e){return false;}};

 const Recovery=window.StateRecovery={
  missing,read,deletions,wasDeleted,
  pending(){return missing(read(),state);},
  offer(){
   const m=this.pending();write(m);
   const n=count(m);if(!n||typeof Modal==='undefined')return false;
   const rows=Object.keys(m).map(k=>{
    const seen=m[k].filter(r=>Utils.canViewSecret?Utils.canViewSecret(r):true),hidden=m[k].length-seen.length;
    const names=seen.slice(0,8).map(r=>Utils.esc(name(r))).join(', ')+(seen.length>8?`, and ${seen.length-8} more`:'')+(hidden?`${seen.length?', and ':''}${hidden} hidden`:'');
    return `<div class="row"><div><div class="row-title">${Utils.esc(LABEL[k]||k)} · ${m[k].length}</div><div class="row-sub">${names}</div></div></div>`;
   }).join('');
   Modal.open('Entries only this device has',`<div class="form-grid recovery-list">
    <div class="rule-note">This device has ${n} ${n===1?'entry':'entries'} the cloud copy hasn't got. They may have been deleted on another device, or lost from the cloud. Putting them back adds them for everyone; nothing already in the cloud changes.</div>
    ${rows}</div>
    <div class="form-actions"><button class="button primary" id="recoverRestore" onclick="StateRecovery.restore()">Put them back</button><button class="button secondary" onclick="Modal.close()">Not now</button><button class="button secondary" onclick="StateRecovery.forget()">Leave them out</button></div>`);
   return true;
  },
  async restore(){
   const m=this.pending();let n=0;
   Object.keys(m).forEach(k=>{if(!Array.isArray(state[k]))state[k]=[];const ids=new Set(state[k].map(r=>String(r?.id)));m[k].forEach(r=>{if(!ids.has(String(r.id))){state[k].push(Utils.clone(r));n++;}});});
   write({});Modal.close();
   if(!n)return App.toast('Nothing to put back; the cloud already has them.');
   Utils.invalidateDerivedCaches?.();
   await Actions.commit(`Put back ${n} ${n===1?'entry':'entries'} from this device`);
   App.toast(`Put back ${n} ${n===1?'entry':'entries'}.`);
  },
  forget(){write({});Modal.close();App.toast('Left them out. The cloud copy is unchanged.');}
 };

 // The first cloud copy of a visit: note what the device had that it lacks
 // before the state is replaced, then offer whatever is still missing after.
 const oldApply=Store.applyCloudRow;
 Store.applyCloudRow=function(row,opts){
  const boot=Store._bootLocal;let found=null;
  if(boot&&row?.data){Store._bootLocal=null;found=missing(boot,row.data);}
  const applied=oldApply.call(this,row,opts);
  // Only a copy that was frozen (a refused save left a mirror) or knew it was
  // ahead is evidence. An ordinary device whose copy predates someone else's
  // delete would otherwise offer that entry back to every player. The DM is
  // always asked: putting back what was deleted is the DM's call, and the
  // DM's own devices may have frozen without leaving a mirror.
  if(found&&count(found)){const ahead=boot.meta?.localAhead===true;
   Promise.resolve(Store._bootMirror).then(frozen=>{if(frozen||ahead||App.isDM()){write(merge(read(),found));Recovery.offered=false;offerOnce();}});}
  offerOnce();
  return applied;
 };
 const offerOnce=()=>{
  // Once a visit; "Not now" keeps them for the next one.
  // Another dialog open (a profile prompt, an editor): wait for it to close.
  if(!Recovery.offered&&count(read())){Recovery.offered=true;const tryOffer=()=>{if(syncState.modalOpen)setTimeout(tryOffer,1500);else Recovery.offer();};setTimeout(tryOffer,400);}
 };
})();
