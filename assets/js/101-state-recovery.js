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
 // Lists that are rebuilt from the app's own catalogue, or are history. territoryEvents
 // went in v49.2 but stays here: an older copy still has it, and it isn't something lost.
 const SKIP=new Set(['log','territoryEvents','dayPasses','weaponSlots','weaponCatalogue','fittings','shipSystems','resources','roster','officers','dailyDuties','hiddenFestivals','pendingChanges','ties','tieTags','beyond']);
 const LABEL={npcs:'People',quests:'Quests',locations:'Places',ships:'Ships',orgs:'Organisations',gods:'Gods',loot:'Treasure',playerItems:'Treasure held',handouts:'Handouts',timeEvents:'Events',crafting:'Crafting projects',pcs:'Characters',maps:'Charts',territories:'Borders',fleet:'Fleet and holdings',sessions:'Sessions',plotHooks:'Plot hooks',documents:'Documents',gameDates:'Game dates',customFestivals:'Festivals',consumables:'Consumables',weaponInventory:'Weapons',falseFlags:'False flags'};
 const isIdArray=v=>Array.isArray(v)&&v.length>0&&v.every(x=>x&&typeof x==='object'&&!Array.isArray(x)&&'id' in x);
 const name=r=>String(r.name||r.title||r.label||r.id);

 // v46.35: an entry the campaign's log says was deleted after its last edit was
 // deleted on purpose, not lost. Dave deleted six people on 29 November; a device
 // of his with an older copy offered them back on 11 December, he put them back,
 // and their pictures, removed from Storage with the delete, were broken links.
 // v48.23: selling, giving and returning an item remove entries too, and their
 // lines don't start with Deleted. Alex gave a compass to a player, was offered
 // the ship's old one back, and had two. So every change now says which ids it
 // took out (`gone`, below) and which of those it put back (`back`); the names
 // are for lines written before that.
 const REMOVED=/^(Deleted|Sold loot|Removed loot|Player took loot|Returned item to ship loot)\b/i;
 const oldestFirst=log=>(Array.isArray(log)?log:[]).filter(Boolean).slice().sort((a,b)=>String(a.at||'')<String(b.at||'')?-1:1);
 const goneIds=(log,out=new Map(),whole=false)=>{
  oldestFirst(log).forEach(e=>{
   (Array.isArray(e.gone)&&!(whole&&e.part)?e.gone:[]).forEach(id=>out.set(String(id),String(e.at||'')));
   (Array.isArray(e.back)?e.back:[]).forEach(id=>out.delete(String(id)));
  });
  return out;
 };
 const deletions=log=>{
  const out=new Map();
  oldestFirst(log).forEach(e=>{
   if(Array.isArray(e.gone)||!REMOVED.test(String(e.action||'')))return;
   const at=String(e.at||''),d=e.details||{};
   [d.name,d.title,d.id].forEach(v=>{const key=String(v||'');if(key)out.set(key,at);});
  });
  return goneIds(log,out);
 };
 const wasDeleted=(r,del)=>{const at=del.get(String(r.id))||del.get(String(r.name||r.title||''));return !!at&&at>String(r.updatedAt||'');};
 // What a change took out, written on its log line by id. Never a tie's id: it
 // names both people, and the log is everyone's.
 const TRACK=k=>k==='beyond'||!SKIP.has(k);
 const idsOf=s=>{const m=new Map();Object.keys(s||{}).forEach(k=>{if(TRACK(k)&&isIdArray(s[k]))s[k].forEach(r=>m.set(String(r.id),k));});return m;};
 // Rows came and went and nothing else changed: a sale also adds gold, and taking
 // one more of what you have changes the row you had.
 const onlyRows=(a,b)=>Object.keys({...a,...b}).every(k=>{
  if(k==='log'||k==='meta'||k==='settings'||Store.deepEqual(a[k],b[k]))return true;
  if(!Array.isArray(a[k])||!Array.isArray(b[k])||![...a[k],...b[k]].every(r=>r&&typeof r==='object'&&'id' in r))return false;
  const was=new Map(a[k].map(r=>[String(r.id),r]));
  return b[k].every(r=>!was.has(String(r.id))||Store.deepEqual(was.get(String(r.id)),r));
 });
 let undoFrom=null;
 const oldLog=Store.log;
 Store.log=function(action,details){
  const top=UndoHistory.stack[0],before=undoFrom||(top&&top.label===String(action||'change')?top.snapshot:null),from=before&&idsOf(before);
  const taken=goneIds(state.log),out=oldLog.apply(this,arguments),entry=state.log[0];
  if(from&&entry){
   const now=idsOf(state),gone=[...from.keys()].filter(id=>!now.has(id)),back=[...now.keys()].filter(id=>!from.has(id)&&taken.has(id));
   if(gone.length){entry.gone=gone;if(!onlyRows(before,state))entry.part=true;}
   if(back.length)entry.back=back;
  }
  return out;
 };
 const oldUndo=UndoHistory.undo;
 UndoHistory.undo=function(){undoFrom=UndoHistory.snapshot();try{return oldUndo.apply(this,arguments);}finally{undoFrom=null;}};

 // A device that lost track of the cloud (no base) keeps what only one side
 // has, so an item given away on one of them came back. The log says it was taken
 // out. The cloud's log holds for this device's rows. This device's holds for the
 // cloud's only where that was the whole change: in a clash the cloud's gold wins,
 // and dropping the item as well would lose a sale's item and its gold.
 const oldMerge=Store.mergeStates;
 Store.mergeStates=function(base,local,remote){
  if(base||!local||!remote)return oldMerge.call(this,base,local,remote);
  const without=(mine,theirs,whole)=>{
   const del=goneIds(theirs.log,new Map(),whole);if(!del.size)return mine;
   const out={...mine};
   Object.keys(mine).forEach(k=>{
    if(!TRACK(k)||!isIdArray(mine[k]))return;
    const have=new Set((Array.isArray(theirs[k])?theirs[k]:[]).map(r=>String(r?.id)));
    out[k]=mine[k].filter(r=>have.has(String(r.id))||!((del.get(String(r.id))||'')>String(r.updatedAt||'')));
   });
   return out;
  };
  return oldMerge.call(this,base,without(local,remote),without(remote,local,true));
 };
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
  missing,read,deletions,wasDeleted,goneIds,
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
 // v49.6: the visit opened on the cloud's own copy. Nothing to compare, but what was kept for later is still offered.
 const oldSettle=Store.settleUpToDate;
 Store.settleUpToDate=function(){const out=oldSettle.call(this);offerOnce();return out;};
 const offerOnce=()=>{
  // Once a visit; "Not now" keeps them for the next one.
  // Another dialog open (a profile prompt, an editor): wait for it to close.
  if(!Recovery.offered&&count(read())){Recovery.offered=true;const tryOffer=()=>{if(syncState.modalOpen)setTimeout(tryOffer,1500);else Recovery.offer();};setTimeout(tryOffer,400);}
 };
})();
